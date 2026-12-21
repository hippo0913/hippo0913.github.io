#!/usr/bin/env node
/**
 * Zero-LLM deterministic cloud comment scanner for hippo0913.com.
 *
 * Scans 4 cloud-accessible channels:
 *   1. Qiita (JA) via QIITA_API_TOKEN (fallback public user API)
 *   2. Main blog Giscus comments (GitHub Discussions on hippo0913/hippo0913.github.io)
 *   3. GitHub 3 OSS kit repos (Issues + issue comments)
 *   4. Dev.to (EN/FR/ES) via public/Forem API (discovered comments queued for local browser reply)
 *
 * Also checks tools/comment-feedback-queue.json for open / newly unlocked / pending-followup bugs.
 *
 * Usage:
 *   node tools/scan-cloud-comments.mjs [--json] [--state=/path/to/comment-state.json] [--seed-existing]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSecretsEnv } from './lib/secrets.mjs';
import {
  hasReachedThreadCap,
  isSelfOrBotAuthor,
  makeCommentKey,
  makeThreadKey,
  summarizeFeedbackQueue,
} from './lib/comments-core.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const FEEDBACK_QUEUE_PATH = path.join(REPO_ROOT, 'tools', 'comment-feedback-queue.json');
const DEFAULT_STATE_PATH = path.join(os.homedir(), '.config', 'hippo-blog', 'comment-state.json');

const GITHUB_OWNER = 'hippo0913';
const BLOG_REPO = 'hippo0913.github.io';
const OSS_REPOS = [
  'ubuntu-dev-workstation-kit',
  'agy-multi-session-kit',
  'agent-harness-starter',
];
const QIITA_USER = 'ohe009528';
const DEVTO_USER = 'hippo0913';

function parseArgs(argv) {
  const opts = {
    json: argv.includes('--json'),
    seedExisting: argv.includes('--seed-existing'),
    statePath: DEFAULT_STATE_PATH,
  };
  for (const arg of argv) {
    if (arg.startsWith('--state=')) {
      opts.statePath = arg.slice('--state='.length);
    }
  }
  return opts;
}

function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch {
    // Ignore corrupt file
  }
  return fallback;
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  const tmp = `${filePath}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, filePath);
}

async function fetchJson(url, options = {}, timeoutMs = 15_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${url}: ${text.slice(0, 200)}`);
    }
    return text ? JSON.parse(text) : null;
  } finally {
    clearTimeout(timer);
  }
}

function getSecret(name, fileEnv) {
  return String(process.env[name] || fileEnv[name] || '').trim();
}

async function scanQiita(fileEnv, state, errors) {
  const token = getSecret('QIITA_API_TOKEN', fileEnv);
  const headers = { 'User-Agent': 'hippo0913-comment-scanner' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const itemsUrl = token
    ? 'https://qiita.com/api/v2/authenticated_user/items?per_page=100'
    : `https://qiita.com/api/v2/users/${QIITA_USER}/items?per_page=100`;

  const found = [];
  try {
    const items = await fetchJson(itemsUrl, { headers });
    const withComments = (Array.isArray(items) ? items : []).filter((it) => (it.comments_count || 0) > 0);
    for (const item of withComments) {
      const comments = await fetchJson(
        `https://qiita.com/api/v2/items/${encodeURIComponent(item.id)}/comments?per_page=100`,
        { headers }
      );
      if (!Array.isArray(comments) || comments.length === 0) continue;

      // Sort chronologically oldest -> newest
      const sorted = [...comments].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
      const lastSelfTime = sorted.reduce((acc, c) => {
        if (isSelfOrBotAuthor('qiita', c.user?.id)) {
          return Math.max(acc, Date.parse(c.created_at) || 0);
        }
        return acc;
      }, 0);

      for (const c of sorted) {
        const author = c.user?.id || '';
        if (isSelfOrBotAuthor('qiita', author)) continue;
        const createdMs = Date.parse(c.created_at) || 0;
        const commentKey = makeCommentKey('qiita', item.id, c.id);
        if (state.seen?.[commentKey]) continue;
        // Already answered by us later in the same thread
        if (lastSelfTime > createdMs) continue;
        const threadKey = makeThreadKey('qiita', item.id, author);
        if (hasReachedThreadCap(state, threadKey)) continue;

        found.push({
          platform: 'qiita',
          replyMode: 'api',
          commentKey,
          threadKey,
          itemId: item.id,
          commentId: c.id,
          articleTitle: item.title || '',
          articleUrl: item.url || '',
          commentUrl: `${item.url}#comment-${c.id}`,
          author,
          authorBio: String(c.user?.description || '').slice(0, 140),
          createdAt: c.created_at || '',
          body: String(c.body || '').trim(),
          langHint: 'ja',
        });
      }
    }
  } catch (err) {
    errors.push(`qiita: ${err.message}`);
  }
  return found;
}

async function scanGiscus(ghToken, state, errors) {
  if (!ghToken) {
    errors.push('giscus: missing GH_BLOG_DISPATCH_TOKEN / GITHUB_TOKEN');
    return [];
  }
  const found = [];
  const query = `
    query($owner: String!, $name: String!) {
      repository(owner: $owner, name: $name) {
        discussions(first: 25, orderBy: { field: UPDATED_AT, direction: DESC }) {
          nodes {
            id
            number
            title
            url
            comments(last: 30) {
              nodes {
                id
                url
                body
                createdAt
                author { login }
                replies(last: 20) {
                  nodes {
                    id
                    url
                    body
                    createdAt
                    author { login }
                  }
                }
              }
            }
          }
        }
      }
    }
  `;

  try {
    const res = await fetchJson('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ghToken}`,
        'Content-Type': 'application/json',
        'User-Agent': 'hippo0913-comment-scanner',
      },
      body: JSON.stringify({ query, variables: { owner: GITHUB_OWNER, name: BLOG_REPO } }),
    });
    if (res?.errors?.length) {
      throw new Error(res.errors.map((e) => e.message).join('; '));
    }
    const discussions = res?.data?.repository?.discussions?.nodes || [];
    for (const d of discussions) {
      const topComments = d.comments?.nodes || [];

      for (const c of topComments) {
        const replies = c.replies?.nodes || [];
        const allInSubthread = [c, ...replies].sort(
          (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)
        );
        const lastSelfTime = allInSubthread.reduce((acc, item) => {
          if (isSelfOrBotAuthor('giscus', item.author?.login)) {
            return Math.max(acc, Date.parse(item.createdAt) || 0);
          }
          return acc;
        }, 0);

        for (const msg of allInSubthread) {
          const author = msg.author?.login || '';
          if (isSelfOrBotAuthor('giscus', author)) continue;
          const createdMs = Date.parse(msg.createdAt) || 0;
          const commentKey = makeCommentKey('giscus', d.number, msg.id);
          if (state.seen?.[commentKey]) continue;
          if (lastSelfTime > createdMs) continue;
          const threadKey = makeThreadKey('giscus', d.id, author);
          if (hasReachedThreadCap(state, threadKey)) continue;

          found.push({
            platform: 'giscus',
            replyMode: 'api',
            commentKey,
            threadKey,
            discussionId: d.id,
            discussionNumber: d.number,
            replyToId: c.id,
            commentId: msg.id,
            articleTitle: d.title || '',
            articleUrl: d.url || '',
            commentUrl: msg.url || d.url || '',
            author,
            createdAt: msg.createdAt || '',
            body: String(msg.body || '').trim(),
            langHint: 'auto',
          });
        }
      }
    }
  } catch (err) {
    errors.push(`giscus: ${err.message}`);
  }
  return found;
}

async function scanGithubOssRepos(ghToken, state, errors) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'hippo0913-comment-scanner',
  };
  if (ghToken) headers.Authorization = `Bearer ${ghToken}`;

  const found = [];
  for (const repo of OSS_REPOS) {
    try {
      const issues = await fetchJson(
        `https://api.github.com/repos/${GITHUB_OWNER}/${repo}/issues?state=open&per_page=30&sort=updated&direction=desc`,
        { headers }
      );
      if (!Array.isArray(issues)) continue;

      for (const issue of issues) {
        const comments = issue.comments > 0
          ? await fetchJson(
              `https://api.github.com/repos/${GITHUB_OWNER}/${repo}/issues/${issue.number}/comments?per_page=50`,
              { headers }
            )
          : [];
        const timeline = [
          {
            id: `issue-${issue.id}`,
            author: issue.user?.login || '',
            body: `${issue.title || ''}\n\n${issue.body || ''}`.trim(),
            createdAt: issue.created_at || '',
            url: issue.html_url || '',
          },
          ...(Array.isArray(comments) ? comments : []).map((c) => ({
            id: String(c.id),
            author: c.user?.login || '',
            body: String(c.body || '').trim(),
            createdAt: c.created_at || '',
            url: c.html_url || issue.html_url || '',
          })),
        ].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

        const lastSelfTime = timeline.reduce((acc, m) => {
          if (isSelfOrBotAuthor('github', m.author)) {
            return Math.max(acc, Date.parse(m.createdAt) || 0);
          }
          return acc;
        }, 0);

        for (const msg of timeline) {
          if (isSelfOrBotAuthor('github', msg.author)) continue;
          const createdMs = Date.parse(msg.createdAt) || 0;
          const commentKey = makeCommentKey('github', `${repo}#${issue.number}`, msg.id);
          if (state.seen?.[commentKey]) continue;
          if (lastSelfTime > createdMs) continue;
          const threadKey = makeThreadKey('github', `${repo}#${issue.number}`, msg.author);
          if (hasReachedThreadCap(state, threadKey)) continue;

          found.push({
            platform: 'github',
            replyMode: 'api',
            commentKey,
            threadKey,
            repo: `${GITHUB_OWNER}/${repo}`,
            issueNumber: issue.number,
            isPullRequest: Boolean(issue.pull_request),
            commentId: msg.id,
            articleTitle: `[${repo}] #${issue.number} ${issue.title || ''}`,
            articleUrl: issue.html_url || '',
            commentUrl: msg.url || issue.html_url || '',
            author: msg.author,
            createdAt: msg.createdAt,
            body: msg.body,
            langHint: 'auto',
          });
        }
      }
    } catch (err) {
      errors.push(`github(${repo}): ${err.message}`);
    }
  }
  return found;
}

function flattenDevtoComments(nodes, out = []) {
  for (const node of Array.isArray(nodes) ? nodes : []) {
    out.push(node);
    if (Array.isArray(node.children) && node.children.length > 0) {
      flattenDevtoComments(node.children, out);
    }
  }
  return out;
}

async function scanDevto(fileEnv, state, errors) {
  const apiKey = getSecret('DEVTO_API_KEY', fileEnv);
  const headers = { 'User-Agent': 'hippo0913-comment-scanner' };
  if (apiKey) headers['api-key'] = apiKey;

  const found = [];
  try {
    const articles = await fetchJson(
      `https://dev.to/api/articles?username=${DEVTO_USER}&per_page=100`,
      { headers }
    );
    const withComments = (Array.isArray(articles) ? articles : []).filter(
      (a) => (a.comments_count || 0) > 0
    );
    for (const art of withComments) {
      const tree = await fetchJson(
        `https://dev.to/api/comments?a_id=${encodeURIComponent(art.id)}`,
        { headers }
      );
      const flat = flattenDevtoComments(tree).sort(
        (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)
      );
      const lastSelfTime = flat.reduce((acc, c) => {
        if (isSelfOrBotAuthor('devto', c.user?.username)) {
          return Math.max(acc, Date.parse(c.created_at) || 0);
        }
        return acc;
      }, 0);

      for (const c of flat) {
        const author = c.user?.username || '';
        if (isSelfOrBotAuthor('devto', author)) continue;
        const createdMs = Date.parse(c.created_at) || 0;
        const commentKey = makeCommentKey('devto', art.id, c.id_code);
        if (state.seen?.[commentKey]) continue;
        if (lastSelfTime > createdMs) continue;
        const threadKey = makeThreadKey('devto', art.id, author);
        if (hasReachedThreadCap(state, threadKey)) continue;

        const plainBody = String(c.body_html || '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

        found.push({
          platform: 'devto',
          replyMode: 'browser',
          commentKey,
          threadKey,
          articleId: art.id,
          commentId: c.id_code,
          articleTitle: art.title || '',
          articleUrl: art.url || '',
          commentUrl: `${art.url}#comment-${c.id_code}`,
          author,
          createdAt: c.created_at || '',
          body: plainBody,
          langHint: 'auto',
        });
      }
    }
  } catch (err) {
    errors.push(`devto: ${err.message}`);
  }
  return found;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const fileEnv = loadSecretsEnv();
  const ghToken =
    getSecret('GH_BLOG_DISPATCH_TOKEN', fileEnv) ||
    getSecret('GITHUB_TOKEN', fileEnv);

  const state = readJsonSafe(opts.statePath, {
    schemaVersion: 1,
    updatedAt: null,
    seen: {},
    threadReplies: {},
  });
  const queue = readJsonSafe(FEEDBACK_QUEUE_PATH, { schemaVersion: 1, items: [], pendingBrowserReplies: [] });
  const queuedBrowserKeys = new Set(
    (Array.isArray(queue.pendingBrowserReplies) ? queue.pendingBrowserReplies : [])
      .map((r) => r && r.commentKey)
      .filter(Boolean)
  );

  const errors = [];
  const [qiita, giscus, github, devtoRaw] = await Promise.all([
    scanQiita(fileEnv, state, errors),
    scanGiscus(ghToken, state, errors),
    scanGithubOssRepos(ghToken, state, errors),
    scanDevto(fileEnv, state, errors),
  ]);
  const devto = devtoRaw.filter((c) => !queuedBrowserKeys.has(c.commentKey));

  const newComments = [...qiita, ...giscus, ...github, ...devto];

  if (opts.seedExisting) {
    const nowIso = new Date().toISOString();
    if (!state.seen || typeof state.seen !== 'object') state.seen = {};
    for (const c of newComments) {
      state.seen[c.commentKey] = {
        handledAt: nowIso,
        replied: false,
        seeded: true,
      };
    }
    state.updatedAt = nowIso;
    writeJsonAtomic(opts.statePath, state);
  }

  const todayYmd = new Date().toISOString().slice(0, 10);
  const queueSummary = summarizeFeedbackQueue(queue, todayYmd);

  const apiComments = newComments.filter((c) => c.replyMode === 'api');
  const browserComments = newComments.filter((c) => c.replyMode === 'browser');

  const result = {
    scannedAt: new Date().toISOString(),
    seeded: opts.seedExisting,
    counts: {
      qiita: qiita.length,
      giscus: giscus.length,
      github: github.length,
      devto: devto.length,
      newApiComments: apiComments.length,
      newBrowserComments: browserComments.length,
      feedbackOpen: queueSummary.open.length,
      feedbackUnlockedReady: queueSummary.unlockedReady.length,
      feedbackPendingFollowup: queueSummary.pendingFollowup.length,
      feedbackWaitingCooldown: queueSummary.waitingCooldown.length,
      feedbackNeedsReview: queueSummary.needsReview.length,
    },
    totalActionable: opts.seedExisting
      ? 0
      : apiComments.length + browserComments.length + queueSummary.actionableCount,
    newComments: opts.seedExisting ? [] : newComments,
    actionableFeedback: [
      ...queueSummary.open,
      ...queueSummary.unlockedReady,
      ...queueSummary.pendingFollowup,
    ],
    errors,
  };

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(
      `[scan-cloud-comments] actionable=${result.totalActionable} ` +
        `(qiita=${qiita.length}, giscus=${giscus.length}, github=${github.length}, devto=${devto.length}, ` +
        `bugs_open=${queueSummary.open.length}, bugs_unlocked=${queueSummary.unlockedReady.length}, followup=${queueSummary.pendingFollowup.length})`
    );
    if (errors.length > 0) {
      console.error('[scan-cloud-comments] warnings:', errors.join(' | '));
    }
  }
}

main().catch((err) => {
  console.error('[scan-cloud-comments] fatal:', err.message);
  process.exit(1);
});
