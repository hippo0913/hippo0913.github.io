#!/usr/bin/env node
/**
 * Safe, lint-gated cloud comment reply poster for Qiita / Giscus / GitHub Issues.
 *
 * Enforces anti-AI-tone mechanical lint (tools/lib/comments-core.mjs) before sending,
 * optionally records state into ~/.config/hippo-blog/comment-state.json.
 *
 * Usage:
 *   node tools/post-cloud-comment.mjs --platform=qiita --item=<id> --body-file=<file> [--mark-state=<key>] [--thread-key=<key>] [--dry-run]
 *   node tools/post-cloud-comment.mjs --platform=giscus --discussion-id=<nodeId> [--reply-to-id=<nodeId>] --body-file=<file> [--dry-run]
 *   node tools/post-cloud-comment.mjs --platform=github --repo=hippo0913/<repo> --issue=<num> --body-file=<file> [--dry-run]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadSecretsEnv } from './lib/secrets.mjs';
import { lintReplyText, recordThreadReply } from './lib/comments-core.mjs';

const DEFAULT_STATE_PATH = path.join(os.homedir(), '.config', 'hippo-blog', 'comment-state.json');

function parseArgs(argv) {
  const opts = {
    platform: '',
    item: '',
    discussionId: '',
    replyToId: '',
    repo: '',
    issue: '',
    bodyFile: '',
    body: '',
    markState: '',
    threadKey: '',
    statePath: DEFAULT_STATE_PATH,
    dryRun: argv.includes('--dry-run'),
  };
  for (const arg of argv) {
    if (arg.startsWith('--platform=')) opts.platform = arg.slice('--platform='.length).toLowerCase();
    else if (arg.startsWith('--item=')) opts.item = arg.slice('--item='.length);
    else if (arg.startsWith('--discussion-id=')) opts.discussionId = arg.slice('--discussion-id='.length);
    else if (arg.startsWith('--reply-to-id=')) opts.replyToId = arg.slice('--reply-to-id='.length);
    else if (arg.startsWith('--repo=')) opts.repo = arg.slice('--repo='.length);
    else if (arg.startsWith('--issue=')) opts.issue = arg.slice('--issue='.length);
    else if (arg.startsWith('--body-file=')) opts.bodyFile = arg.slice('--body-file='.length);
    else if (arg.startsWith('--body=')) opts.body = arg.slice('--body='.length);
    else if (arg.startsWith('--mark-state=')) opts.markState = arg.slice('--mark-state='.length);
    else if (arg.startsWith('--thread-key=')) opts.threadKey = arg.slice('--thread-key='.length);
    else if (arg.startsWith('--state=')) opts.statePath = arg.slice('--state='.length);
  }
  return opts;
}

function getSecret(name, fileEnv) {
  return String(process.env[name] || fileEnv[name] || '').trim();
}

function updateState(statePath, threadKey, commentKey) {
  let state = { schemaVersion: 1, updatedAt: null, seen: {}, threadReplies: {} };
  try {
    if (fs.existsSync(statePath)) {
      state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    }
  } catch {
    // Re-init if corrupt
  }
  recordThreadReply(state, threadKey || commentKey, commentKey);
  fs.mkdirSync(path.dirname(statePath), { recursive: true, mode: 0o700 });
  const tmp = `${statePath}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, statePath);
}

async function postQiita(itemId, body, fileEnv) {
  const token = getSecret('QIITA_API_TOKEN', fileEnv);
  if (!token) throw new Error('Missing QIITA_API_TOKEN');
  const res = await fetch(`https://qiita.com/api/v2/items/${encodeURIComponent(itemId)}/comments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'hippo0913-comment-poster',
    },
    body: JSON.stringify({ body }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Qiita HTTP ${res.status}: ${text.slice(0, 200)}`);
  const data = JSON.parse(text);
  return {
    id: data.id,
    url: `https://qiita.com/ohe009528/items/${itemId}#comment-${data.id}`,
    createdAt: data.created_at,
  };
}

async function postGiscus(discussionId, replyToId, body, fileEnv) {
  const token = getSecret('GH_BLOG_DISPATCH_TOKEN', fileEnv) || getSecret('GITHUB_TOKEN', fileEnv);
  if (!token) throw new Error('Missing GH_BLOG_DISPATCH_TOKEN / GITHUB_TOKEN');

  const mutation = `
    mutation($discussionId: ID!, $body: String!, $replyToId: ID) {
      addDiscussionComment(input: { discussionId: $discussionId, body: $body, replyToId: $replyToId }) {
        comment { id url createdAt }
      }
    }
  `;
  const variables = { discussionId, body };
  if (replyToId) variables.replyToId = replyToId;

  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'hippo0913-comment-poster',
    },
    body: JSON.stringify({ query: mutation, variables }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`GitHub GraphQL HTTP ${res.status}: ${text.slice(0, 200)}`);
  const data = JSON.parse(text);
  if (data?.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${data.errors.map((e) => e.message).join('; ')}`);
  }
  const c = data?.data?.addDiscussionComment?.comment;
  return { id: c?.id || '', url: c?.url || '', createdAt: c?.createdAt || '' };
}

async function postGithubIssue(repo, issue, body, fileEnv) {
  const token = getSecret('GH_BLOG_DISPATCH_TOKEN', fileEnv) || getSecret('GITHUB_TOKEN', fileEnv);
  if (!token) throw new Error('Missing GH_BLOG_DISPATCH_TOKEN / GITHUB_TOKEN');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error(`Invalid repo slug: ${repo}`);

  const res = await fetch(`https://api.github.com/repos/${repo}/issues/${encodeURIComponent(issue)}/comments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'hippo0913-comment-poster',
    },
    body: JSON.stringify({ body }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`GitHub REST HTTP ${res.status}: ${text.slice(0, 200)}`);
  const data = JSON.parse(text);
  return { id: String(data.id || ''), url: data.html_url || '', createdAt: data.created_at || '' };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const body = (opts.bodyFile ? fs.readFileSync(opts.bodyFile, 'utf8') : opts.body).trim();

  const lint = lintReplyText(body);
  if (!lint.ok) {
    console.error('[post-cloud-comment] REJECTED by anti-AI-tone lint:');
    for (const issue of lint.issues) {
      console.error(`  - ${issue}`);
    }
    process.exit(2);
  }

  if (!['qiita', 'giscus', 'github'].includes(opts.platform)) {
    console.error('[post-cloud-comment] --platform must be qiita, giscus, or github');
    process.exit(2);
  }

  if (opts.dryRun) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          platform: opts.platform,
          lint: 'PASS',
          chars: body.length,
        },
        null,
        2
      )
    );
    return;
  }

  const fileEnv = loadSecretsEnv();
  let posted;
  if (opts.platform === 'qiita') {
    if (!opts.item) throw new Error('Missing --item=<qiita_item_id>');
    posted = await postQiita(opts.item, body, fileEnv);
  } else if (opts.platform === 'giscus') {
    if (!opts.discussionId) throw new Error('Missing --discussion-id=<node_id>');
    posted = await postGiscus(opts.discussionId, opts.replyToId, body, fileEnv);
  } else {
    if (!opts.repo || !opts.issue) throw new Error('Missing --repo=<owner/repo> --issue=<num>');
    posted = await postGithubIssue(opts.repo, opts.issue, body, fileEnv);
  }

  if (opts.markState) {
    updateState(opts.statePath, opts.threadKey, opts.markState);
  }

  console.log(JSON.stringify({ ok: true, platform: opts.platform, ...posted }, null, 2));
}

main().catch((err) => {
  console.error('[post-cloud-comment] failed:', err.message);
  process.exit(1);
});
