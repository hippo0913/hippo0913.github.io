#!/usr/bin/env node
/**
 * Deterministic local platform stats collector (Zhihu / Juejin / optional iThome).
 *
 * Reads session cookies directly via local Chrome DevTools Protocol (`Storage.getCookies`)
 * without opening tabs, stealing focus, or invoking an LLM, then queries creator JSON APIs
 * directly and merges successful results into `tools/analytics-snapshot.json`.
 *
 * On auth expiry / captcha / unreachable Chrome, preserves existing platform snapshots & timestamps
 * and optionally pushes a Feishu alert card so the owner can refresh login in 30 seconds.
 *
 * Usage:
 *   node tools/fetch-local-platform-stats.mjs [--dry-run] [--no-alert] [--cdp-url http://127.0.0.1:9223]
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildCookieHeader,
  buildSlugResolver,
  DEFAULT_CDP_CANDIDATES,
  discoverCdpWsUrl,
  fetchCdpCookies,
  fetchIthomeArticlesOptional,
  fetchJuejinCreatorArticles,
  fetchZhihuCreatorArticles,
  loadLocalPostIndex,
  mergeLocalSnapshot,
  nowCstIso,
} from './lib/local-stats.mjs';
import { loadSecret } from './lib/secrets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SNAPSHOT_PATH = path.join(REPO_ROOT, 'tools', 'analytics-snapshot.json');
const QUEUE_PATH = path.join(REPO_ROOT, 'republish', 'publish-queue.json');

export const DEFAULT_CDP_RETRY_DELAYS_MS = [2000, 4000, 8000];
export const DEFAULT_FETCH_RETRY_DELAYS_MS = [1000, 2500];

const TRANSIENT_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ENOTFOUND',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_SOCKET',
]);

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isTransientNetworkError(err) {
  if (!err) return false;
  const combined = `${err?.message || ''} ${err?.cause?.message || ''}`.trim();
  if (/session expired|blocked|logged out|missing .* cookies|err_no=|http 401|http 403|cloudflare/i.test(combined)) {
    return false;
  }
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') return true;
  const code = String(err?.code || err?.cause?.code || '').toUpperCase();
  if (code && TRANSIENT_ERROR_CODES.has(code)) return true;
  return /fetch failed|network|socket|timed?\s*out|timeout|econnrefused|econnreset|etimedout|eai_again|enotfound|enetunreach|ehostunreach|cdp websocket error|cdp storage\.getcookies timeout|http 50[234]/i.test(
    combined,
  );
}

export async function retryWithBackoff(
  fn,
  { delaysMs = DEFAULT_FETCH_RETRY_DELAYS_MS, shouldRetry = isTransientNetworkError, sleep = defaultSleep, onRetry } = {},
) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= delaysMs.length || !shouldRetry(err)) {
        throw err;
      }
      const delayMs = delaysMs[attempt];
      if (onRetry) onRetry(err, attempt + 1, delaysMs.length, delayMs);
      await sleep(delayMs);
    }
  }
}

export async function discoverCdpWithRetry(
  candidates,
  {
    discoverCdp = discoverCdpWsUrl,
    delaysMs = DEFAULT_CDP_RETRY_DELAYS_MS,
    sleep = defaultSleep,
    logger = console,
  } = {},
) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const cdp = await discoverCdp(candidates);
      if (cdp) return cdp;
    } catch (err) {
      if (!isTransientNetworkError(err)) throw err;
    }
    if (attempt >= delaysMs.length) return null;
    const delayMs = delaysMs[attempt];
    logger.warn(
      `[local-stats] CDP unreachable (attempt ${attempt + 1}/${delaysMs.length + 1}), retrying in ${delayMs}ms...`,
    );
    await sleep(delayMs);
  }
}

function parseArgs(argv) {
  const args = { dryRun: false, noAlert: false, cdpUrl: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--no-alert') args.noAlert = true;
    else if (a === '--cdp-url' && argv[i + 1]) args.cdpUrl = argv[++i];
    else if (a.startsWith('--cdp-url=')) args.cdpUrl = a.slice('--cdp-url='.length);
  }
  return args;
}

function readJsonSafe(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function sendFeishuAuthAlert(failures, summary) {
  const webhookUrl = loadSecret('FEISHU_WEBHOOK_URL', '');
  const webhookSecret = loadSecret('FEISHU_WEBHOOK_SECRET', '');
  if (!webhookUrl) return false;

  const lines = [
    `**巡检时间**：${nowCstIso()}`,
    '**模式**：本机确定性 API 采集（零 LLM / 零弹窗）',
    '',
    '**需要刷新登录态或人工关注的平台**：',
    ...failures.map((f) => `- **${f.platform}**：${f.error}`),
    '',
    `本次正常更新：${summary.succeeded.length ? summary.succeeded.join('、') : '无'}（失败平台已自动保留旧快照与旧时间戳，未覆盖）。`,
  ];

  const card = {
    config: { wide_screen_mode: true, enable_forward: true },
    header: {
      template: 'orange',
      title: { tag: 'plain_text', content: '⚠️ 本机看板采集提醒 · 部分平台登录态需刷新' },
    },
    elements: [{ tag: 'markdown', content: lines.join('\n') }],
  };

  const payload = { msg_type: 'interactive', card };
  if (webhookSecret) {
    const ts = String(Math.floor(Date.now() / 1000));
    payload.timestamp = ts;
    payload.sign = crypto.createHmac('sha256', `${ts}\n${webhookSecret}`).digest('base64');
  }
  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });
  return res.ok;
}

export async function runLocalPlatformStats({
  args = { dryRun: false, noAlert: false, cdpUrl: '' },
  repoRoot = REPO_ROOT,
  snapshotPath = SNAPSHOT_PATH,
  queuePath = QUEUE_PATH,
  cdpRetryDelaysMs = DEFAULT_CDP_RETRY_DELAYS_MS,
  fetchRetryDelaysMs = DEFAULT_FETCH_RETRY_DELAYS_MS,
  sleep = defaultSleep,
  discoverCdp = discoverCdpWsUrl,
  fetchCookies = fetchCdpCookies,
  fetchZhihu = fetchZhihuCreatorArticles,
  fetchJuejin = fetchJuejinCreatorArticles,
  fetchIthome = fetchIthomeArticlesOptional,
  sendAlert = sendFeishuAuthAlert,
  logger = console,
} = {}) {
  const snapshot = readJsonSafe(snapshotPath, {});
  const publishQueue = readJsonSafe(queuePath, []);
  const postIndex = loadLocalPostIndex(repoRoot);
  const resolveSlug = buildSlugResolver({ publishQueue, existingSnapshot: snapshot, postIndex });

  const candidates = args.cdpUrl ? [args.cdpUrl] : DEFAULT_CDP_CANDIDATES;
  const cdp = await discoverCdpWithRetry(candidates, {
    discoverCdp,
    delaysMs: cdpRetryDelaysMs,
    sleep,
    logger,
  });
  if (!cdp) {
    const msg = `无法连接本机 Chrome CDP 端口（已探测 ${candidates.join(', ')}），保留旧快照。`;
    logger.error(`[local-stats] ERROR: ${msg}`);
    if (!args.dryRun && !args.noAlert) {
      await sendAlert([{ platform: '本机 Chrome CDP', error: msg }], { succeeded: [] }).catch(() => {});
    }
    return {
      ok: false,
      reason: 'cdp-unreachable',
      succeeded: [],
      criticalFailures: [{ platform: '本机 Chrome CDP', error: msg }],
      optionalWarnings: [],
    };
  }

  let cookies;
  try {
    cookies = await retryWithBackoff(() => fetchCookies(cdp.wsUrl), {
      delaysMs: fetchRetryDelaysMs,
      shouldRetry: isTransientNetworkError,
      sleep,
      onRetry: (err, retryNo, maxRetries, delayMs) => {
        logger.warn(
          `[local-stats] CDP cookies transient error (${err.message}), retrying ${retryNo}/${maxRetries} in ${delayMs}ms...`,
        );
      },
    });
  } catch (err) {
    const msg = `读取本机 Chrome CDP Cookie 失败（${err.message}），保留旧快照。`;
    logger.error(`[local-stats] ERROR: ${msg}`);
    if (!args.dryRun && !args.noAlert) {
      await sendAlert([{ platform: '本机 Chrome CDP', error: msg }], { succeeded: [] }).catch(() => {});
    }
    return {
      ok: false,
      reason: 'cdp-cookies-failed',
      succeeded: [],
      criticalFailures: [{ platform: '本机 Chrome CDP', error: msg }],
      optionalWarnings: [],
    };
  }

  const updates = {};
  const succeeded = [];
  const criticalFailures = [];
  const optionalWarnings = [];

  try {
    const zh = await retryWithBackoff(
      () => fetchZhihu(buildCookieHeader(cookies, 'zhihu.com'), resolveSlug),
      {
        delaysMs: fetchRetryDelaysMs,
        shouldRetry: isTransientNetworkError,
        sleep,
        onRetry: (err, retryNo, maxRetries, delayMs) => {
          logger.warn(
            `[local-stats] Zhihu transient error (${err.message}), retrying ${retryNo}/${maxRetries} in ${delayMs}ms...`,
          );
        },
      },
    );
    updates.zhihu = zh;
    succeeded.push(`知乎(${zh.length}篇)`);
    const totalViews = zh.reduce((s, x) => s + (x.views || 0), 0);
    logger.log(`[local-stats] Zhihu OK: ${zh.length} articles, totalViews=${totalViews}`);
  } catch (err) {
    criticalFailures.push({ platform: '知乎', error: err.message });
    logger.warn(`[local-stats] Zhihu FAILED (preserving old snapshot): ${err.message}`);
  }

  try {
    const jj = await retryWithBackoff(
      () => fetchJuejin(buildCookieHeader(cookies, 'juejin.cn'), resolveSlug),
      {
        delaysMs: fetchRetryDelaysMs,
        shouldRetry: isTransientNetworkError,
        sleep,
        onRetry: (err, retryNo, maxRetries, delayMs) => {
          logger.warn(
            `[local-stats] Juejin transient error (${err.message}), retrying ${retryNo}/${maxRetries} in ${delayMs}ms...`,
          );
        },
      },
    );
    updates.juejin = jj;
    succeeded.push(`掘金(${jj.length}篇)`);
    const totalViews = jj.reduce((s, x) => s + (x.views || 0), 0);
    logger.log(`[local-stats] Juejin OK: ${jj.length} articles, totalViews=${totalViews}`);
  } catch (err) {
    criticalFailures.push({ platform: '掘金', error: err.message });
    logger.warn(`[local-stats] Juejin FAILED (preserving old snapshot): ${err.message}`);
  }

  try {
    const it = await retryWithBackoff(
      () => fetchIthome(buildCookieHeader(cookies, 'ithome.com.tw'), resolveSlug),
      {
        delaysMs: fetchRetryDelaysMs,
        shouldRetry: isTransientNetworkError,
        sleep,
        onRetry: (err, retryNo, maxRetries, delayMs) => {
          logger.warn(
            `[local-stats] iThome transient error (${err.message}), retrying ${retryNo}/${maxRetries} in ${delayMs}ms...`,
          );
        },
      },
    );
    updates.ithome = it;
    succeeded.push(`iT邦幫忙(${it.length}篇)`);
    logger.log(`[local-stats] iThome OK: ${it.length} articles`);
  } catch (err) {
    optionalWarnings.push({ platform: 'iT邦幫忙', error: err.message });
    logger.log(`[local-stats] iThome skipped (non-fatal, preserving old snapshot): ${err.message}`);
  }

  const stamp = nowCstIso();
  const merged = mergeLocalSnapshot(snapshot, updates, stamp);

  if (args.dryRun) {
    logger.log(
      JSON.stringify(
        {
          dryRun: true,
          cdpBase: cdp.baseUrl,
          succeeded,
          criticalFailures,
          optionalWarnings,
          localSources: merged.localSources,
        },
        null,
        2,
      ),
    );
    return {
      ok: true,
      dryRun: true,
      cdpBase: cdp.baseUrl,
      succeeded,
      criticalFailures,
      optionalWarnings,
      merged,
    };
  }

  if (succeeded.length > 0) {
    fs.mkdirSync(path.dirname(snapshotPath), { recursive: true });
    const tmpPath = `${snapshotPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(merged, null, 2) + '\n', 'utf8');
    fs.renameSync(tmpPath, snapshotPath);
    logger.log(`[local-stats] Updated ${snapshotPath} (${succeeded.join(', ')})`);
  }

  if (criticalFailures.length > 0 && !args.noAlert) {
    await sendAlert(criticalFailures, { succeeded }).catch((e) => {
      logger.warn(`[local-stats] Feishu alert failed: ${e.message}`);
    });
  }

  const ok = !(succeeded.length === 0 && criticalFailures.length > 0);
  return { ok, succeeded, criticalFailures, optionalWarnings, merged };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = await runLocalPlatformStats({ args });
  if (!result.ok) {
    process.exit(1);
  }
}

const isMainModule =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  main().catch((err) => {
    console.error('[local-stats] Fatal:', err.message);
    process.exit(1);
  });
}
