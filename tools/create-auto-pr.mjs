#!/usr/bin/env node
/**
 * Create or update a GitOps PR for cloud AI tasks (`translate` / `optimize`)
 * using GitHub REST API directly (zero `gh` CLI dependency).
 *
 * Usage:
 *   node tools/create-auto-pr.mjs --branch auto/translate-2026-12-16 --kind translate [--title "..."] [--notify-feishu] [--dry-run]
 */

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildPrFeishuCard,
  buildPrMetadata,
  createOrUpdatePullRequest,
  DEFAULT_BASE,
  DEFAULT_REPO,
  notifyFeishuWebhook,
} from './lib/auto-pr.mjs';
import { loadSecret } from './lib/secrets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {
    branch: '',
    kind: '',
    base: DEFAULT_BASE,
    repo: process.env.GITHUB_REPOSITORY || DEFAULT_REPO,
    title: '',
    body: '',
    notifyFeishu: false,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--branch' && argv[i + 1]) args.branch = argv[++i];
    else if (a.startsWith('--branch=')) args.branch = a.slice('--branch='.length);
    else if (a === '--kind' && argv[i + 1]) args.kind = argv[++i];
    else if (a.startsWith('--kind=')) args.kind = a.slice('--kind='.length);
    else if (a === '--base' && argv[i + 1]) args.base = argv[++i];
    else if (a.startsWith('--base=')) args.base = a.slice('--base='.length);
    else if (a === '--title' && argv[i + 1]) args.title = argv[++i];
    else if (a.startsWith('--title=')) args.title = a.slice('--title='.length);
    else if (a === '--body' && argv[i + 1]) args.body = argv[++i];
    else if (a.startsWith('--body=')) args.body = a.slice('--body='.length);
    else if (a === '--notify-feishu') args.notifyFeishu = true;
    else if (a === '--dry-run') args.dryRun = true;
  }
  return args;
}

function getCommitSummary(base, branch) {
  try {
    return execFileSync('git', ['log', '--oneline', `origin/${base}..${branch}`], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.branch || !args.kind) {
    console.error('Usage: node tools/create-auto-pr.mjs --branch <name> --kind <translate|optimize> [--notify-feishu] [--dry-run]');
    process.exit(2);
  }

  const commitsSummary = getCommitSummary(args.base, args.branch);
  if (args.dryRun) {
    const meta = buildPrMetadata({
      kind: args.kind,
      branch: args.branch,
      title: args.title,
      body: args.body,
      commitsSummary,
    });
    console.log(JSON.stringify({ dryRun: true, ...meta }, null, 2));
    return;
  }

  const token = loadSecret('GH_BLOG_DISPATCH_TOKEN', '') || loadSecret('GITHUB_TOKEN', '');
  const pr = await createOrUpdatePullRequest({
    repo: args.repo,
    base: args.base,
    branch: args.branch,
    kind: args.kind,
    title: args.title,
    body: args.body,
    commitsSummary,
    token,
  });
  console.log(`[auto-pr] ${pr.created ? 'Created' : 'Updated'} PR #${pr.number} (${pr.label}): ${pr.url}`);

  if (args.notifyFeishu) {
    const webhookUrl = loadSecret('FEISHU_WEBHOOK_URL', '');
    const webhookSecret = loadSecret('FEISHU_WEBHOOK_SECRET', '');
    const card = buildPrFeishuCard(pr, { branch: args.branch, commitsSummary });
    await notifyFeishuWebhook(webhookUrl, webhookSecret, card).catch((e) => {
      console.warn(`[auto-pr] Feishu notify failed: ${e.message}`);
    });
  }
}

main().catch((err) => {
  console.error('[auto-pr] Fatal:', err.message);
  process.exit(1);
});
