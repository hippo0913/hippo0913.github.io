#!/usr/bin/env node
/**
 * Outbound broken-link & 90-day high-volatility content freshness auditor (zero external deps).
 *
 * Default (offline) mode:
 *   Scans source/_posts/**\/*.md, identifies posts published/updated > staleDays ago
 *   that contain high-volatility CLI / version / config content, and extracts deduplicated
 *   external outbound URLs (ignoring code blocks, inline code, and placeholder/internal hosts).
 *
 * Active link probe mode (--check-links):
 *   Probes extracted external URLs with controlled concurrency (HEAD -> GET fallback,
 *   timeout guard, 403/429 classified as blocked rather than broken, only 404/410/DNS marked broken).
 *
 * Usage:
 *   node tools/check-content-freshness.mjs [--stale-days 90] [--check-links] [--concurrency 6]
 *                                          [--timeout-ms 10000] [--dir source/_posts]
 *                                          [--write-snapshot [path]] [--json] [--feishu] [--dry-run]
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildFeishuFreshnessCard,
  buildLinkCheckSnapshot,
  checkLinksConcurrently,
  DEFAULT_CONCURRENCY,
  DEFAULT_FRESHNESS_SNAPSHOT_REL_PATH,
  DEFAULT_STALE_DAYS,
  DEFAULT_TIMEOUT_MS,
  MAX_CONCURRENCY,
  MAX_TIMEOUT_MS,
  MIN_TIMEOUT_MS,
  sanitizeUrlForDisplay,
  scanPostsDirectory,
  writeLinkCheckSnapshot,
} from './lib/content-freshness.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DEFAULT_POSTS_DIR = path.join(REPO_ROOT, 'source', '_posts');
export const DEFAULT_SNAPSHOT_PATH = path.join(REPO_ROOT, DEFAULT_FRESHNESS_SNAPSHOT_REL_PATH);

function parsePositiveInt(raw, flagName, min, max) {
  const s = String(raw ?? '').trim();
  if (!/^\d+$/.test(s)) {
    throw new Error(`Invalid ${flagName} value "${raw}": expected integer between ${min} and ${max}`);
  }
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n < min || n > max) {
    throw new Error(`Out-of-range ${flagName} value ${n}: expected integer between ${min} and ${max}`);
  }
  return n;
}

export function parseArgs(argv = process.argv.slice(2)) {
  const opts = {
    staleDays: DEFAULT_STALE_DAYS,
    checkLinks: false,
    concurrency: DEFAULT_CONCURRENCY,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    dir: DEFAULT_POSTS_DIR,
    writeSnapshot: null,
    json: false,
    feishu: false,
    dryRun: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--check-links') {
      opts.checkLinks = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--feishu') {
      opts.feishu = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--write-snapshot') {
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('-')) {
        if (!next || next.includes('\0')) {
          throw new Error('Invalid --write-snapshot value: path must be non-empty and contain no NUL bytes');
        }
        opts.writeSnapshot = path.resolve(next);
        i++;
      } else {
        opts.writeSnapshot = DEFAULT_SNAPSHOT_PATH;
      }
    } else if (arg.startsWith('--write-snapshot=')) {
      const val = arg.slice('--write-snapshot='.length);
      if (!val || val.includes('\0')) {
        throw new Error('Invalid --write-snapshot value: path must be non-empty and contain no NUL bytes');
      }
      opts.writeSnapshot = path.resolve(val);
    } else if (arg === '--stale-days' || arg.startsWith('--stale-days=')) {
      const val = arg === '--stale-days' ? argv[++i] : arg.slice('--stale-days='.length);
      opts.staleDays = parsePositiveInt(val, '--stale-days', 1, 3650);
    } else if (arg === '--concurrency' || arg.startsWith('--concurrency=')) {
      const val = arg === '--concurrency' ? argv[++i] : arg.slice('--concurrency='.length);
      opts.concurrency = parsePositiveInt(val, '--concurrency', 1, MAX_CONCURRENCY);
    } else if (arg === '--timeout-ms' || arg.startsWith('--timeout-ms=')) {
      const val = arg === '--timeout-ms' ? argv[++i] : arg.slice('--timeout-ms='.length);
      opts.timeoutMs = parsePositiveInt(val, '--timeout-ms', MIN_TIMEOUT_MS, MAX_TIMEOUT_MS);
    } else if (arg === '--dir' || arg.startsWith('--dir=')) {
      const val = arg === '--dir' ? argv[++i] : arg.slice('--dir='.length);
      if (!val || val.includes('\0')) {
        throw new Error('Invalid --dir value: path must be non-empty and contain no NUL bytes');
      }
      opts.dir = path.resolve(val);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return opts;
}

export function formatUsage() {
  return [
    'Usage: node tools/check-content-freshness.mjs [options]',
    '',
    'Options:',
    `  --stale-days <n>    Days since publish/update to flag high-volatility posts (default: ${DEFAULT_STALE_DAYS})`,
    '  --check-links       Actively probe external outbound URLs (HEAD -> GET fallback)',
    `  --concurrency <n>   Max concurrent link probes, 1-${MAX_CONCURRENCY} (default: ${DEFAULT_CONCURRENCY})`,
    `  --timeout-ms <n>    Per-request timeout in ms, ${MIN_TIMEOUT_MS}-${MAX_TIMEOUT_MS} (default: ${DEFAULT_TIMEOUT_MS})`,
    '  --dir <path>             Directory of Markdown posts to scan (default: source/_posts)',
    `  --write-snapshot [path]  With --check-links, write lightweight JSON snapshot (default: ${DEFAULT_FRESHNESS_SNAPSHOT_REL_PATH})`,
    '  --json                   Output structured JSON report',
    '  --feishu            Send summary card via tools/feishu-common.mjs',
    '  --dry-run           With --feishu, preview card without sending network request',
    '  -h, --help          Show this help message',
  ].join('\n');
}

export function formatHumanReport(report) {
  const lines = [];
  const s = report.summary;
  lines.push(`=== Content Freshness & Outbound Link Audit (stale > ${report.staleDays}d) ===`);
  lines.push(
    `Scanned posts: ${s.totalPosts} | High-volatility stale posts: ${s.staleHighVolatilityPosts} | Unique external URLs: ${s.uniqueExternalUrls} (${s.totalUrlOccurrences} refs)`
  );

  if (report.stalePosts.length > 0) {
    lines.push('');
    lines.push(`--- Stale High-Volatility Posts (${report.stalePosts.length}) ---`);
    for (const post of report.stalePosts) {
      lines.push(
        `  [${post.ageDays}d | ${post.signals.join(',')}] ${post.file} — ${post.title} (last ${post.effectiveField}: ${post.effectiveDate})`
      );
    }
  } else {
    lines.push('');
    lines.push('--- Stale High-Volatility Posts (0) ---');
    lines.push('  None.');
  }

  if (report.linkCheck?.checked) {
    const c = report.linkCheck.counts;
    lines.push('');
    lines.push(
      `--- Outbound Link Probe (concurrency=${report.linkCheck.concurrency}) ---`
    );
    lines.push(
      `  OK: ${c.ok} | Broken: ${c.broken} | Blocked (401/403/429): ${c.blocked} | Timeout: ${c.timeout} | Warn: ${c.warn}`
    );

    if (report.linkCheck.broken.length > 0) {
      lines.push('');
      lines.push(`  [BROKEN] (${report.linkCheck.broken.length}):`);
      for (const item of report.linkCheck.broken) {
        const locs = item.occurrences.map((o) => `${o.file}:${o.line}`).join(', ');
        lines.push(`    - (${item.reason}) ${sanitizeUrlForDisplay(item.url)} -> ${locs}`);
      }
    }

    if (report.linkCheck.blocked.length > 0) {
      lines.push('');
      lines.push(`  [BLOCKED / Anti-bot] (${report.linkCheck.blocked.length}):`);
      for (const item of report.linkCheck.blocked) {
        const locs = item.occurrences.map((o) => `${o.file}:${o.line}`).join(', ');
        lines.push(`    - (${item.reason}) ${sanitizeUrlForDisplay(item.url)} -> ${locs}`);
      }
    }

    if (report.linkCheck.timeout.length > 0) {
      lines.push('');
      lines.push(`  [TIMEOUT] (${report.linkCheck.timeout.length}):`);
      for (const item of report.linkCheck.timeout) {
        const locs = item.occurrences.map((o) => `${o.file}:${o.line}`).join(', ');
        lines.push(`    - (${item.reason}) ${sanitizeUrlForDisplay(item.url)} -> ${locs}`);
      }
    }
  } else {
    lines.push('');
    lines.push('--- Outbound Link Probe ---');
    lines.push('  Offline mode (pass --check-links to probe outbound URLs).');
  }

  return lines.join('\n');
}

export async function sendReportToFeishu(report, options = {}) {
  const card = buildFeishuFreshnessCard(report);
  if (options.dryRun) {
    return { sent: false, dryRun: true, card };
  }

  if (typeof options.feishuSender === 'function') {
    await options.feishuSender(card);
    return { sent: true, dryRun: false, card };
  }

  const {
    createFeishuClient,
    getEffectiveOwnerOpenId,
    sendFeishuCard,
  } = await import('./feishu-common.mjs');
  const ownerOpenId = getEffectiveOwnerOpenId();
  if (!ownerOpenId) {
    throw new Error('Missing FEISHU_BLOG_OWNER_OPEN_ID (configure ~/.env.secrets or bind owner first)');
  }
  const client = createFeishuClient();
  const res = await sendFeishuCard(client, ownerOpenId, card, 'open_id');
  if (res?.code && res.code !== 0) {
    throw new Error(`Feishu card send error code=${res.code}: ${res.msg || 'unknown'}`);
  }
  return { sent: true, dryRun: false, card };
}

export async function runFreshnessCheck(options = {}) {
  const postsDir = options.dir || DEFAULT_POSTS_DIR;
  const repoRoot = options.repoRoot || REPO_ROOT;
  const staleDays = options.staleDays ?? DEFAULT_STALE_DAYS;
  const now = options.now ?? new Date();

  const scan = scanPostsDirectory(postsDir, {
    staleDays,
    now,
    repoRoot,
    ownHosts: options.ownHosts,
  });

  let linkCheck = {
    checked: false,
    concurrency: options.concurrency ?? DEFAULT_CONCURRENCY,
    counts: {
      total: scan.links.length,
      ok: 0,
      broken: 0,
      blocked: 0,
      timeout: 0,
      warn: 0,
    },
    results: [],
    broken: [],
    blocked: [],
    timeout: [],
    warn: [],
  };

  if (options.checkLinks) {
    linkCheck = await checkLinksConcurrently(scan.links, {
      concurrency: options.concurrency ?? DEFAULT_CONCURRENCY,
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      fetchImpl: options.fetchImpl,
      ownHosts: options.ownHosts,
    });
  }

  const report = {
    ...scan,
    linkCheck,
  };

  const snapshotTarget =
    options.writeSnapshot === true
      ? path.join(repoRoot, DEFAULT_FRESHNESS_SNAPSHOT_REL_PATH)
      : typeof options.writeSnapshot === 'string' && options.writeSnapshot.trim()
        ? path.resolve(options.writeSnapshot)
        : null;

  let snapshot = null;
  let snapshotPath = null;
  if (snapshotTarget) {
    if (options.checkLinks) {
      snapshot = buildLinkCheckSnapshot(linkCheck, {
        checkedAt: scan.scannedAt,
      });
      snapshotPath = writeLinkCheckSnapshot(snapshot, snapshotTarget);
    } else {
      options.logger?.warn?.(
        '[check-content-freshness] Skipped --write-snapshot because --check-links was not enabled.'
      );
    }
  }

  let feishu = null;
  if (options.feishu) {
    feishu = await sendReportToFeishu(report, {
      dryRun: Boolean(options.dryRun),
      feishuSender: options.feishuSender,
    });
  }

  return { report, feishu, snapshot, snapshotPath };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(formatUsage());
    return;
  }

  const { report, feishu, snapshotPath } = await runFreshnessCheck({
    ...opts,
    logger: { warn: (msg) => console.error(msg) },
  });

  if (opts.json) {
    const output = feishu ? { ...report, feishu } : report;
    console.log(JSON.stringify(output, null, 2));
  } else {
    console.log(formatHumanReport(report));
    if (snapshotPath) {
      const displayPath = snapshotPath.startsWith(REPO_ROOT + path.sep)
        ? path.relative(REPO_ROOT, snapshotPath)
        : snapshotPath;
      console.log(`\n[check-content-freshness] Wrote link-check snapshot to ${displayPath}.`);
    }
    if (feishu?.dryRun) {
      console.log('\n--- Feishu Card Preview (--dry-run) ---');
      console.log(JSON.stringify(feishu.card, null, 2));
    } else if (feishu?.sent) {
      console.log('\n[check-content-freshness] Sent summary card to Feishu.');
    }
  }

  if (report.linkCheck.checked && report.linkCheck.counts.broken > 0) {
    process.exitCode = 1;
  }
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  main().catch((err) => {
    console.error(`[check-content-freshness] Error: ${err.message}`);
    process.exit(1);
  });
}
