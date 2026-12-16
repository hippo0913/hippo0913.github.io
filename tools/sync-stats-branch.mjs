#!/usr/bin/env node
/**
 * Sync high-frequency stats JSON files with the dedicated orphan `stats-data` branch
 * without touching the `master` working tree or triggering full 8-locale site builds.
 *
 * Usage:
 *   node tools/sync-stats-branch.mjs pull [--optional] [--branch stats-data] [--remote origin]
 *   node tools/sync-stats-branch.mjs push [--message "..."] [--dry-run] [--branch stats-data] [--remote origin]
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_REMOTE,
  DEFAULT_STATS_BRANCH,
  pullStatsFromBranch,
  pushStatsToBranch,
} from './lib/stats-branch.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {
    cmd: argv[0] || '',
    branch: DEFAULT_STATS_BRANCH,
    remote: DEFAULT_REMOTE,
    optional: false,
    dryRun: false,
    message: '',
  };
  for (let i = 1; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--optional') args.optional = true;
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--branch' && argv[i + 1]) args.branch = argv[++i];
    else if (a.startsWith('--branch=')) args.branch = a.slice('--branch='.length);
    else if (a === '--remote' && argv[i + 1]) args.remote = argv[++i];
    else if (a.startsWith('--remote=')) args.remote = a.slice('--remote='.length);
    else if (a === '--message' && argv[i + 1]) args.message = argv[++i];
    else if (a.startsWith('--message=')) args.message = a.slice('--message='.length);
    else if (a === '-h' || a === '--help') args.cmd = 'help';
  }
  return args;
}

function todayCst() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

const args = parseArgs(process.argv.slice(2));

if (args.cmd === 'pull') {
  const res = pullStatsFromBranch(REPO_ROOT, {
    remote: args.remote,
    branch: args.branch,
    optional: args.optional,
  });
  if (res.pulled) {
    console.log(`[stats-branch] Pulled ${res.files.length} file(s) from ${args.remote}/${args.branch} (${res.tip.slice(0, 7)})`);
  } else {
    console.log(`[stats-branch] Remote branch ${args.remote}/${args.branch} unavailable; skipped (--optional).`);
  }
} else if (args.cmd === 'push') {
  const msg = args.message || `chore(stats): 刷新博客运营看板数据 (${todayCst()})`;
  const res = pushStatsToBranch(REPO_ROOT, {
    remote: args.remote,
    branch: args.branch,
    message: msg,
    dryRun: args.dryRun,
  });
  if (res.dryRun) {
    console.log(`[stats-branch] [dry-run] Would push tree ${res.treeSha.slice(0, 7)} (${res.files.join(', ')}) to ${args.remote}/${args.branch}`);
  } else if (res.skipped) {
    console.log(`[stats-branch] No changes in ${args.remote}/${args.branch} (${res.tip.slice(0, 7)}); skipped push.`);
  } else {
    console.log(`[stats-branch] Pushed ${res.commitSha.slice(0, 7)} -> ${args.remote}/${args.branch} (${res.files.join(', ')})`);
  }
} else {
  console.log('Usage: node tools/sync-stats-branch.mjs <pull|push> [--optional] [--dry-run] [--message "..."]');
  process.exit(args.cmd === 'help' ? 0 : 1);
}
