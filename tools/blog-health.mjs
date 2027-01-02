#!/usr/bin/env node
/**
 * One-stop blog operations health check CLI (zero external dependencies).
 *
 * Aggregates:
 *  1. Repository content & 8-language translation parity (source/_posts vs source-<lang>/_posts)
 *  2. Local Zhihu + Juejin (+ Velog / iT邦幫忙) publish queue progress & next scheduled items
 *  3. Local systemd user timers & services (graceful fallback to .last-run-* logs if DBus unavailable)
 *  4. Cloud GitHub Actions 5 workflows status (CNBlogs / Dev.to / Qiita / Zenn / Stats)
 *  5. Latest GSC / Bing indexing log summary
 *
 * Usage:
 *   node tools/blog-health.mjs [--json] [--offline]
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CHINESE_ONLY_POSTS, LOCALE_DIRS } from './lib/locales.mjs';
import { getHealthWorkflowConfigs } from './lib/schedules.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const REPO_SLUG = 'hippo0913/hippo0913.github.io';
const TZ = 'Asia/Shanghai';

const AS_JSON = process.argv.includes('--json');
const OFFLINE = process.argv.includes('--offline');

const CLOUD_WORKFLOWS = getHealthWorkflowConfigs();
const REPO_SLUG_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const WORKFLOW_FILE_RE = /^[A-Za-z0-9_.-]+\.ya?ml$/;
const GH_UNAVAILABLE_RE = /\bENOENT\b|not found|not logged into|gh auth login|authentication/i;
const SECRET_TOKEN_RE = /(?:Bearer\s+[A-Za-z0-9._-]+|gh[pousr]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+)/gi;

const SYSTEMD_TIMERS = [
  { unit: 'hippo-blog-republish.timer', lastRunFile: '.last-run-republish.txt' },
  { unit: 'hippo-blog-velog.timer', lastRunFile: '.last-run-velog.txt' },
  { unit: 'hippo-blog-ithome.timer', lastRunFile: '.last-run-ithome.txt' },
  { unit: 'hippo-blog-comments.timer', lastRunFile: '.last-run-comments.txt' },
  { unit: 'hippo-blog-stats.timer', lastRunFile: '.last-run-stats.txt' },
];

const CLOUD_HOSTED_UNITS = [
  'hippo-blog-feishu-bot.service',
  'hippo-blog-scheduler.timer',
  'hippo-blog-comments.timer',
  'hippo-blog-translate.timer',
  'hippo-blog-optimize.timer',
];

const LOCAL_QUEUES = [
  { key: 'zhihuJuejin', label: 'Zhihu + Juejin', file: 'republish/publish-queue.json' },
  { key: 'velog', label: 'Velog (KO)', file: 'republish/velog-queue.json' },
  { key: 'ithome', label: 'iT邦幫忙 (zh-TW)', file: 'republish/ithome-queue.json' },
];

export function getCstParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const map = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const hour = Number(map.hour === '24' ? '0' : map.hour);
  const minute = Number(map.minute);
  return {
    dateStr: `${map.year}-${map.month}-${map.day}`,
    hourFloat: hour + minute / 60,
    isoLike: `${map.year}-${map.month}-${map.day} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} CST`,
  };
}

function walkMd(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkMd(full, base, out);
    else if (entry.isFile() && entry.name.endsWith('.md')) {
      out.push(path.relative(base, full).replace(/\\/g, '/'));
    }
  }
  return out.sort();
}

function tryExec(bin, args, timeout = 15_000) {
  try {
    const stdout = execFileSync(bin, args, {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout,
    });
    return { ok: true, stdout };
  } catch (err) {
    const detail = (err?.stderr && String(err.stderr).trim()) || (err?.stdout && String(err.stdout).trim()) || err.message;
    return {
      ok: false,
      error: detail,
    };
  }
}

function checkContentParity() {
  const zhPosts = walkMd(path.join(REPO_ROOT, 'source/_posts'));
  const zhSet = new Set(zhPosts);
  const locales = [];
  let totalMissing = 0;

  for (const loc of LOCALE_DIRS) {
    const files = walkMd(path.join(REPO_ROOT, loc.dir));
    const fileSet = new Set(files);
    const expectedPosts =
      loc.code === 'zh-CN' || loc.code === 'zh-TW'
        ? zhPosts
        : zhPosts.filter((p) => !CHINESE_ONLY_POSTS.has(p));
    const missing = loc.code === 'zh-CN' ? [] : expectedPosts.filter((p) => !fileSet.has(p));
    const extra = loc.code === 'zh-CN' ? [] : files.filter((p) => !zhSet.has(p));
    totalMissing += missing.length;
    locales.push({
      code: loc.code,
      count: files.length,
      missing: missing.length,
      extra: extra.length,
    });
  }

  // Check image & title hygiene quickly
  const imgDir = path.join(REPO_ROOT, 'source/img');
  let nonWebpImages = 0;
  function walkImg(d) {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walkImg(f);
      else if (/\.(png|jpe?g)$/i.test(e.name)) nonWebpImages += 1;
    }
  }
  walkImg(imgDir);

  return {
    basePosts: zhPosts.length,
    totalLocalizedPages: locales.reduce((s, l) => s + l.count, 0),
    totalMissing,
    nonWebpImages,
    llmsTxtExists: fs.existsSync(path.join(REPO_ROOT, 'source/llms.txt')),
    llmsFullTxtExists: fs.existsSync(path.join(REPO_ROOT, 'source/llms-full.txt')),
    locales,
  };
}

function checkQueueFile(relFile, todayStr) {
  const qPath = path.join(REPO_ROOT, relFile);
  if (!fs.existsSync(qPath)) return { available: false };
  const q = JSON.parse(fs.readFileSync(qPath, 'utf8'));
  const items = q.items || [];
  const done = items.filter((i) => i.status === 'done');
  const pending = items.filter((i) => i.status === 'pending');
  const partial = items.filter((i) => i.status === 'partial');
  const todayDone = done.filter((i) => i.published_at === todayStr);
  return {
    available: true,
    total: items.length,
    done: done.length,
    pending: pending.length,
    partial: partial.length,
    todayDoneCount: todayDone.length,
    todayDoneSlugs: todayDone.map((i) => i.slug),
    nextPending: pending.slice(0, 3).map((i) => ({ seq: i.seq, slug: i.slug, title: i.title })),
  };
}

function checkLocalQueues(todayStr) {
  const queues = {};
  for (const cfg of LOCAL_QUEUES) {
    queues[cfg.key] = {
      label: cfg.label,
      ...checkQueueFile(cfg.file, todayStr),
    };
  }
  return queues;
}

function checkLocalTimers() {
  const autoDir = path.join(REPO_ROOT, 'republish/automation');
  const sysRes = tryExec('systemctl', [
    '--user',
    'list-timers',
    'hippo-blog-*',
    '--all',
    '--no-pager',
    '--no-legend',
  ]);
  const systemdAvailable = sysRes.ok;
  const timerLines = systemdAvailable ? sysRes.stdout.trim().split(/\r?\n/).filter(Boolean) : [];

  const timers = SYSTEMD_TIMERS.map((t) => {
    const matchedLine = timerLines.find((l) => l.includes(t.unit)) || null;
    let lastMarker = null;
    if (t.lastRunFile) {
      const p = path.join(autoDir, t.lastRunFile);
      if (fs.existsSync(p)) lastMarker = fs.readFileSync(p, 'utf8').trim();
    }
    return {
      unit: t.unit,
      systemdLine: matchedLine,
      lastMarker,
    };
  });

  return { systemdAvailable, timers, cloudHosted: CLOUD_HOSTED_UNITS };
}

function sanitizeErrorMessage(raw) {
  const firstLine = String(raw || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  if (!firstLine) return 'unknown error';
  return firstLine.replace(SECRET_TOKEN_RE, '[REDACTED]');
}

function isGhUnavailableError(errText) {
  return GH_UNAVAILABLE_RE.test(String(errText || ''));
}

export function normalizeWorkflowRuns(rawRuns) {
  if (!Array.isArray(rawRuns)) return [];
  return rawRuns
    .map((r) => ({
      id: r?.databaseId ?? r?.id ?? null,
      status: r?.status || null,
      conclusion: r?.conclusion ?? null,
      createdAt: r?.createdAt || r?.created_at || null,
      event: r?.event || null,
    }))
    .filter((r) => r.createdAt && Number.isFinite(Date.parse(r.createdAt)))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function summarizeWorkflowRuns(wf, runs, now, source) {
  const expectedToday = wf.deadlinesCst.filter((h) => now.hourFloat >= h).length;
  const totalSuccess = runs.filter((r) => r.conclusion === 'success').length;
  const todayActive = runs.filter((r) => {
    const d = getCstParts(new Date(r.createdAt)).dateStr;
    return d === now.dateStr && (r.conclusion === 'success' || r.status === 'in_progress' || r.status === 'queued');
  });
  const latest = runs[0] || null;
  return {
    label: wf.label,
    workflow: wf.file,
    source,
    todayCount: todayActive.length,
    expectedToday,
    okToday: todayActive.length >= expectedToday,
    recentSuccessSample: totalSuccess,
    latestRunAt: latest ? getCstParts(new Date(latest.createdAt)).isoLike : null,
    latestConclusion: latest ? latest.conclusion || latest.status : null,
  };
}

function isValidRepoSlug(repoSlug) {
  const value = String(repoSlug || '');
  if (!REPO_SLUG_RE.test(value)) return false;
  const [owner, repo] = value.split('/');
  return owner !== '.' && owner !== '..' && repo !== '.' && repo !== '..';
}

function isValidWorkflowFile(wfFile) {
  const value = String(wfFile || '');
  return WORKFLOW_FILE_RE.test(value) && value !== '.yml' && value !== '.yaml' && !value.includes('..');
}

export function fetchWorkflowRunsViaGh(wfFile, { repoSlug = REPO_SLUG, execFn = tryExec } = {}) {
  if (!isValidRepoSlug(repoSlug) || !isValidWorkflowFile(wfFile)) {
    return { ok: false, error: 'invalid repo or workflow identifier' };
  }
  const res = execFn('gh', [
    'run',
    'list',
    '--repo',
    repoSlug,
    '--workflow',
    wfFile,
    '--limit',
    '20',
    '--json',
    'databaseId,status,conclusion,createdAt,event',
  ]);
  if (!res || !res.ok) {
    return { ok: false, error: sanitizeErrorMessage(res?.error) };
  }
  try {
    const parsed = JSON.parse(res.stdout);
    if (!Array.isArray(parsed)) {
      return { ok: false, error: 'invalid JSON array from gh CLI' };
    }
    return { ok: true, runs: normalizeWorkflowRuns(parsed) };
  } catch (err) {
    return { ok: false, error: `invalid JSON from gh CLI (${sanitizeErrorMessage(err?.message)})` };
  }
}

export async function fetchWorkflowRunsViaRest(
  wfFile,
  { repoSlug = REPO_SLUG, fetchFn = globalThis.fetch, env = process.env, timeoutMs = 15_000 } = {},
) {
  if (!isValidRepoSlug(repoSlug) || !isValidWorkflowFile(wfFile)) {
    return { ok: false, error: 'invalid repo or workflow identifier' };
  }
  if (typeof fetchFn !== 'function') {
    return { ok: false, error: 'fetch unavailable' };
  }
  const [owner, repo] = String(repoSlug).split('/');
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${encodeURIComponent(wfFile)}/runs?per_page=20`;
  const baseHeaders = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'hippo0913-blog-health',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = String(env?.GH_TOKEN || env?.GITHUB_TOKEN || '').trim();

  try {
    let res = await fetchFn(url, {
      headers: token ? { ...baseHeaders, Authorization: `Bearer ${token}` } : baseHeaders,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (token && res?.status === 401) {
      res = await fetchFn(url, {
        headers: baseHeaders,
        signal: AbortSignal.timeout(timeoutMs),
      });
    }
    if (!res?.ok) {
      const remaining = typeof res?.headers?.get === 'function' ? res.headers.get('x-ratelimit-remaining') : null;
      const suffix = remaining === '0' ? ' (rate limited)' : '';
      return { ok: false, error: `HTTP ${res?.status ?? 'unknown'}${suffix}` };
    }
    const payload = await res.json();
    if (!Array.isArray(payload?.workflow_runs)) {
      return { ok: false, error: 'invalid REST API payload' };
    }
    return { ok: true, runs: normalizeWorkflowRuns(payload.workflow_runs) };
  } catch (err) {
    return { ok: false, error: sanitizeErrorMessage(err?.message || err) };
  }
}

export async function checkCloudSync(
  now,
  {
    offline = OFFLINE,
    workflows = CLOUD_WORKFLOWS,
    repoSlug = REPO_SLUG,
    execFn = tryExec,
    fetchFn = globalThis.fetch,
    env = process.env,
    timeoutMs = 15_000,
  } = {},
) {
  if (offline) {
    return { mode: 'offline', workflows: [] };
  }
  const results = [];
  let ghSkipReason = null;
  let usedRest = false;
  let hasUnavailable = false;

  for (const wf of workflows) {
    let ghErr = ghSkipReason;
    if (!ghSkipReason) {
      const ghRes = fetchWorkflowRunsViaGh(wf.file, { repoSlug, execFn });
      if (ghRes.ok) {
        results.push(summarizeWorkflowRuns(wf, ghRes.runs, now, 'gh'));
        continue;
      }
      ghErr = ghRes.error;
      if (isGhUnavailableError(ghErr)) {
        ghSkipReason = ghErr;
      }
    }

    const restRes = await fetchWorkflowRunsViaRest(wf.file, { repoSlug, fetchFn, env, timeoutMs });
    if (restRes.ok) {
      usedRest = true;
      results.push(summarizeWorkflowRuns(wf, restRes.runs, now, 'rest'));
      continue;
    }

    hasUnavailable = true;
    results.push({
      label: wf.label,
      workflow: wf.file,
      status: 'unavailable',
      error: `gh: ${ghErr}; rest: ${restRes.error}`,
    });
  }

  const mode = hasUnavailable ? 'offline-fallback' : usedRest ? 'rest-fallback' : 'live';
  return { mode, workflows: results };
}

function checkLatestIndexingLog() {
  const logDir = path.join(REPO_ROOT, 'republish/automation/logs');
  if (!fs.existsSync(logDir)) return { available: false };
  const logs = fs.readdirSync(logDir).filter((f) => /^indexing-\d{4}-\d{2}-\d{2}\.log$/.test(f)).sort();
  if (!logs.length) return { available: false };
  const latestFile = logs[logs.length - 1];
  const content = fs.readFileSync(path.join(logDir, latestFile), 'utf8');
  const gscIndexed = content.match(/(?:已编入索引|Indexed)[^\d]{0,15}(\d+)/i)?.[1] || null;
  const bingOk = /Indexed successfully|已成功编入索引|Bing Webmaster Tools\s*\|\s*已收录|Indexed URLs[：:\s]*[1-9]\d*/i.test(content);
  const finishedOk = /exit code 0/i.test(content);
  return {
    available: true,
    file: latestFile,
    finishedOk,
    gscIndexed: gscIndexed ? Number(gscIndexed) : null,
    bingHomepageIndexed: bingOk,
  };
}

function printHuman(report) {
  console.log(`=== Hippo Blog Health Report (${report.timestamp}) ===\n`);

  const c = report.content;
  console.log(`[1] Content & 8-Locale Parity`);
  console.log(`    Base posts: ${c.basePosts} | Localized pages: ${c.totalLocalizedPages} | Missing translations: ${c.totalMissing}`);
  console.log(`    Assets: non-WebP raster images=${c.nonWebpImages} | llms.txt=${c.llmsTxtExists ? 'OK' : 'MISSING'} | llms-full.txt=${c.llmsFullTxtExists ? 'OK' : 'MISSING'}`);
  console.log(`    Locales: ${c.locales.map((l) => `${l.code}:${l.count}${l.missing ? `(-${l.missing})` : ''}`).join('  ')}\n`);

  console.log(`[2] Local Browser Publish Queues`);
  for (const cfg of LOCAL_QUEUES) {
    const q = report.localQueues[cfg.key];
    if (!q || !q.available) {
      console.log(`    - ${cfg.label}: queue file not found`);
    } else {
      const nextStr = q.nextPending.length ? q.nextPending.map((n) => `#${n.seq} ${n.slug}`).join(' -> ') : 'none';
      console.log(`    - ${cfg.label}: ${q.done}/${q.total} done | ${q.pending} pending | ${q.partial} partial | Today: ${q.todayDoneCount}`);
      console.log(`      Next: ${nextStr}`);
    }
  }
  console.log('');

  const t = report.localTimers;
  console.log(`[3] Local Browser Timers (${t.systemdAvailable ? 'DBus live' : 'log fallback'})`);
  for (const item of t.timers) {
    const status = item.systemdLine ? item.systemdLine : `last=${item.lastMarker || 'n/a'}`;
    console.log(`    - ${item.unit}: ${status}`);
  }
  console.log(`    Hosted 24x7 on hippo-stock: ${t.cloudHosted.join(', ')}`);
  console.log('');

  const cl = report.cloudSync;
  console.log(`[4] Cloud 5-Workflow Sync (${cl.mode})`);
  for (const w of cl.workflows) {
    if (w.status === 'unavailable') {
      console.log(`    - ${w.label.padEnd(18)} : unavailable (${w.error})`);
    } else {
      const flag = w.okToday ? 'OK' : 'LAG';
      console.log(`    - ${w.label.padEnd(18)} : [${flag}] today ${w.todayCount}/${w.expectedToday} | latest=${w.latestRunAt || 'n/a'} (${w.latestConclusion || 'n/a'})`);
    }
  }
  console.log('');

  const ix = report.indexing;
  console.log(`[5] Latest Indexing Audit`);
  if (!ix.available) {
    console.log(`    No indexing log found.`);
  } else {
    console.log(`    Log: ${ix.file} | exitOk=${ix.finishedOk} | GSC indexed=${ix.gscIndexed ?? 'n/a'} | Bing homepage=${ix.bingHomepageIndexed ? 'Indexed' : 'Check log'}`);
  }
}

async function main() {
  const now = getCstParts();
  const localQueues = checkLocalQueues(now.dateStr);
  const report = {
    timestamp: now.isoLike,
    content: checkContentParity(),
    localQueues,
    republishQueue: localQueues.zhihuJuejin,
    localTimers: checkLocalTimers(),
    cloudSync: await checkCloudSync(now),
    indexing: checkLatestIndexingLog(),
  };

  if (AS_JSON) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printHuman(report);
  }
}

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  main().catch((err) => {
    console.error(sanitizeErrorMessage(err?.message || err));
    process.exitCode = 1;
  });
}
