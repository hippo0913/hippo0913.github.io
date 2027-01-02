#!/usr/bin/env node
/**
 * Stateless, idempotent Qiita publisher for Hippo's Tech Blog (source-ja/_posts).
 *
 * - Discovers all Japanese posts under source-ja/_posts/ in deterministic series priority order.
 * - Deduplicates against live Qiita articles via GET /api/v2/authenticated_user/items
 *   (matches canonical blog URL in body or normalized title).
 * - Converts Hexo/Butterfly syntax ({% note %}, {% mermaid %}, root-relative /ja/ & /img/ links)
 *   to Qiita-native Markdown (:::note, ```mermaid, absolute URLs).
 * - Verifies original blog URL, cover image, and inline images return HTTP 200 before publishing.
 * - Zero npm dependencies (Node.js 22 built-in fetch & fs).
 *
 * Usage:
 *   node tools/sync-qiita.mjs --validate-all
 *   node tools/sync-qiita.mjs --dry-run [--limit 1] [--slug <substr>]
 *   QIITA_API_TOKEN=... node tools/sync-qiita.mjs [--limit 1] [--private] [--slug <substr>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_ORIGIN } from './lib/locales.mjs';
import {
  FLAGSHIP_PRIORITY_SLUGS,
  appendStepSummary,
  buildCompanionKitNote,
  buildTrackedUrl,
  classifyPost,
  deriveSlugFromUrl,
  extractInlineImageUrls,
  loadSecretFromEnvOrFile,
  parseFrontMatter,
  verifyPostLiveUrls as verifyPostLiveUrlsShared,
  walkMarkdown,
} from './lib/post-adapter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const JA_POSTS_DIR = path.join(REPO_ROOT, 'source-ja', '_posts');
const JA_BASE = `${SITE_ORIGIN}/ja`;
const QIITA_API = 'https://qiita.com/api/v2';
const USER_AGENT = 'hippo-blog-qiita-sync/1.0 (+https://hippo0913.com/ja/)';

const SERIES_META = {
  'harness-engineering': {
    priority: 0,
    defaultTags: ['AIエージェント', 'ClaudeCode', 'LLM', '開発効率化'],
  },
  'ubuntu-gnome': {
    priority: 1,
    defaultTags: ['Ubuntu', 'Linux', 'GNOME', 'dotfiles'],
  },
  'antigravity-advanced': {
    priority: 2,
    defaultTags: ['AI', 'Gemini', 'Antigravity', 'DevOps'],
  },
  antigravity: {
    priority: 3,
    defaultTags: ['AI', 'Gemini', 'Antigravity', 'CLI'],
  },
  'claude-code-advanced': {
    priority: 4,
    defaultTags: ['ClaudeCode', 'AI', 'LLM', '開発効率化'],
  },
  'claude-code': {
    priority: 5,
    defaultTags: ['ClaudeCode', 'AI', 'CLI', '開発効率化'],
  },
  other: {
    priority: 6,
    defaultTags: ['AI', '開発効率化', 'Linux'],
  },
};

const TAG_MAP = {
  'claude code': 'ClaudeCode',
  antigravity: 'Antigravity',
  gemini: 'Gemini',
  'エンジニアリング実践': '開発効率化',
  'ワークフローと入門': 'ワークフロー',
  'mcp とツール連携': 'MCP',
  'linux 環境': 'Linux',
  'hooks と自動化': '自動化',
  'コンテキストとルール': 'AI',
  'skills と plugins': 'AIエージェント',
  'マルチ agent オーケストレーション': 'AIエージェント',
};

const QIITA_NOTE_TYPE = {
  info: 'info',
  primary: 'info',
  default: 'info',
  success: 'info',
  tip: 'info',
  warning: 'warn',
  danger: 'alert',
};

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    validateAll: false,
    isPrivate: false,
    checkUrls: true,
    limit: 1,
    slug: '',
    updateItem: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--validate-all') opts.validateAll = true;
    else if (a === '--private') opts.isPrivate = true;
    else if (a === '--no-check-urls') opts.checkUrls = false;
    else if (a === '--check-urls') opts.checkUrls = true;
    else if (a === '--limit' && argv[i + 1]) opts.limit = Math.max(1, parseInt(argv[++i], 10) || 1);
    else if (a === '--slug' && argv[i + 1]) opts.slug = argv[++i].trim();
    else if (a === '--update-item' && argv[i + 1]) opts.updateItem = argv[++i].trim();
    else throw new Error(`Unknown argument: ${a}`);
  }
  return opts;
}

function loadApiToken() {
  return loadSecretFromEnvOrFile('QIITA_API_TOKEN');
}

export function buildQiitaTags(fmTags, seriesKey) {
  const tags = [];
  const seen = new Set();
  const add = (raw) => {
    const key = raw.trim().toLowerCase();
    const mapped = (TAG_MAP[key] || raw.trim()).replace(/\s+/g, '');
    if (!mapped || mapped.length > 30) return;
    const lk = mapped.toLowerCase();
    if (!seen.has(lk) && tags.length < 5) {
      seen.add(lk);
      tags.push(mapped);
    }
  };
  if (seriesKey === 'ubuntu-gnome') add('Ubuntu');
  for (const t of fmTags || []) add(String(t));
  for (const fb of SERIES_META[seriesKey].defaultTags) add(fb);
  return tags.slice(0, 5);
}

function sanitizeMarkdownLinkText(raw) {
  return String(raw || '')
    .trim()
    .replace(/[\r\n]+/g, ' ')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]');
}

export function convertBodyForQiita(rawBody, canonicalUrl, coverUrl, opts = {}) {
  let text = rawBody.replace(/\r\n/g, '\n');

  // 1. Strip Hexo excerpt divider
  text = text.replace(/^\s*<!--\s*more\s*-->\s*$/gm, '');

  // 2. Convert {% note <type> %}...{% endnote %} to Qiita native :::note blocks
  text = text.replace(/\{%\s*note(?:\s+([^%]+))?\s*%\}([\s\S]*?)\{%\s*endnote\s*%\}/g, (_m, rawType, inner) => {
    const typeKey = (rawType || 'info').trim().split(/\s+/)[0].toLowerCase();
    const qType = QIITA_NOTE_TYPE[typeKey] || 'info';
    return `\n:::note ${qType}\n${inner.trim()}\n:::\n`;
  });

  // 3. Convert {% mermaid %}...{% endmermaid %} to Qiita-native ```mermaid fenced blocks
  text = text.replace(/\{%\s*mermaid[^%]*%\}([\s\S]*?)\{%\s*endmermaid\s*%\}/g, (_m, inner) => {
    return `\n\`\`\`mermaid\n${inner.trim()}\n\`\`\`\n`;
  });

  // 4. Rewrite root-relative /ja/ and /img/ links outside fenced code blocks
  const parts = text.split(/(```[\s\S]*?```)/g);
  for (let i = 0; i < parts.length; i += 2) {
    let seg = parts[i];
    seg = seg.replace(/(\]\()\/(ja|img)\//g, `$1${SITE_ORIGIN}/$2/`);
    seg = seg.replace(/((?:src|href)=["'])\/(ja|img)\//g, `$1${SITE_ORIGIN}/$2/`);
    parts[i] = seg;
  }
  text = parts.join('');
  text = text.replace(/\n{3,}/g, '\n\n').trim();

  const campaign = opts.slug || deriveSlugFromUrl(canonicalUrl);
  const trackedUrl = buildTrackedUrl(canonicalUrl, { source: 'qiita', medium: 'syndication', campaign });

  const headerLines = [
    `:::note info`,
    `この記事は筆者の技術ブログ [Hippo's Tech Blog](${trackedUrl}) の日本語版クロスポストです。全シリーズの最新アップデート・トラブルシューティング早見表はオリジナルブログで公開しています。`,
    `:::`,
  ];
  if (coverUrl) {
    headerLines.push('', `![cover](${coverUrl})`);
  }

  const kitNote = buildCompanionKitNote({
    seriesKey: opts.seriesKey,
    relPath: opts.relPath,
    locale: 'ja',
    source: 'qiita',
    campaign,
  });
  const safeTitle = sanitizeMarkdownLinkText(opts.title);
  const footerLink = safeTitle
    ? `[${safeTitle}](${trackedUrl})`
    : `[オリジナル記事を Hippo's Tech Blog で読む](${trackedUrl})`;
  const footerLines = [
    '',
    '---',
    '',
    `最新版の元記事（シリーズ目次・多言語版あり）：${footerLink}`,
  ];
  if (kitNote) footerLines.push('', kitNote);
  const footer = `\n${footerLines.join('\n')}\n`;
  return `${headerLines.join('\n')}\n\n${text}${footer}`;
}

function loadAllPosts() {
  const files = walkMarkdown(JA_POSTS_DIR);
  const posts = [];
  for (const filePath of files) {
    const relPath = path.relative(JA_POSTS_DIR, filePath).replace(/\\/g, '/');
    const relNoExt = relPath.slice(0, -3);
    const raw = fs.readFileSync(filePath, 'utf8');
    const { fm, body } = parseFrontMatter(raw, relPath);

    const dateStr = String(fm.date || '');
    const dm = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!dm) throw new Error(`Invalid or missing date in ${relPath}: ${dateStr}`);

    const canonicalUrl = `${JA_BASE}/${dm[1]}/${dm[2]}/${dm[3]}/${relNoExt}/`;
    const coverPath = String(fm.cover || '').trim();
    const coverUrl = coverPath.startsWith('http')
      ? coverPath
      : coverPath.startsWith('/')
        ? `${SITE_ORIGIN}${coverPath}`
        : '';

    const { seriesKey, order } = classifyPost(relPath);
    const title = String(fm.title || '').trim();
    const tags = buildQiitaTags(fm.tags, seriesKey);
    const slug = path.basename(relNoExt);
    const bodyMarkdown = convertBodyForQiita(body, canonicalUrl, coverUrl, { title, slug, seriesKey, relPath });
    const inlineImages = extractInlineImageUrls(bodyMarkdown);

    const flagshipIdx = FLAGSHIP_PRIORITY_SLUGS.indexOf(slug);
    posts.push({
      relPath,
      slug,
      date: dateStr,
      seriesKey,
      seriesPriority: flagshipIdx !== -1 ? -1 : SERIES_META[seriesKey].priority,
      seriesOrder: flagshipIdx !== -1 ? flagshipIdx : order,
      title,
      canonicalUrl,
      coverUrl,
      tags,
      bodyMarkdown,
      inlineImages,
    });
  }

  posts.sort((a, b) => {
    if (a.seriesPriority !== b.seriesPriority) return a.seriesPriority - b.seriesPriority;
    if (a.seriesOrder !== b.seriesOrder) return a.seriesOrder - b.seriesOrder;
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.relPath.localeCompare(b.relPath);
  });
  return posts;
}

export function validatePost(post) {
  const errors = [];
  if (!post.title) errors.push('missing title');
  if (post.title.length > 255) errors.push(`title too long (${post.title.length} > 255)`);
  if (!post.canonicalUrl.startsWith(`${JA_BASE}/`)) errors.push(`invalid canonicalUrl: ${post.canonicalUrl}`);
  if (post.tags.length < 1 || post.tags.length > 5) errors.push(`invalid tag count: ${post.tags.length}`);
  const prose = post.bodyMarkdown.replace(/```[\s\S]*?```/g, '').replace(/`[^`]+`/g, '');
  if (/\{%/.test(prose)) errors.push('residual {% Hexo tag in prose');
  if (/<!--\s*more\s*-->/.test(prose)) errors.push('residual <!-- more -->');
  if (/\]\(\/(?:ja|img)\//.test(prose)) errors.push('unrewritten root-relative /ja/ or /img/ link');
  if (/hippo0913\.github\.io/.test(prose)) errors.push('legacy hippo0913.github.io domain found');
  return errors;
}

async function verifyPostLiveUrls(post) {
  return verifyPostLiveUrlsShared(post, USER_AGENT);
}

async function fetchExistingQiitaItems(token) {
  const all = [];
  let page = 1;
  while (true) {
    const res = await fetch(`${QIITA_API}/authenticated_user/items?page=${page}&per_page=100`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'User-Agent': USER_AGENT,
      },
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Qiita GET /authenticated_user/items failed (${res.status}): ${text.slice(0, 300)}`);
    }
    const batch = await res.json();
    all.push(...batch);
    if (batch.length < 100) break;
    page += 1;
  }
  return all;
}

async function publishToQiita(token, post, isPrivate) {
  const payload = {
    title: post.title,
    body: post.bodyMarkdown,
    private: isPrivate,
    tweet: false,
    tags: post.tags.map((name) => ({ name })),
  };
  const res = await fetch(`${QIITA_API}/items`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': USER_AGENT,
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Qiita POST /items failed (${res.status}): ${text.slice(0, 500)}`);
  }
  return JSON.parse(text);
}

async function updateQiitaItem(token, itemId, post, isPrivate) {
  const payload = {
    title: post.title,
    body: post.bodyMarkdown,
    private: isPrivate,
    tags: post.tags.map((name) => ({ name })),
  };
  const res = await fetch(`${QIITA_API}/items/${encodeURIComponent(itemId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': USER_AGENT,
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Qiita PATCH /items/${itemId} failed (${res.status}): ${text.slice(0, 500)}`);
  }
  return JSON.parse(text);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const posts = loadAllPosts();
  console.log(`Loaded ${posts.length} Japanese posts from source-ja/_posts/`);

  if (opts.validateAll) {
    let failed = 0;
    for (const post of posts) {
      const errs = validatePost(post);
      if (errs.length > 0) {
        failed += 1;
        console.error(`[FAIL] ${post.relPath}: ${errs.join('; ')}`);
      }
    }
    console.log(`Static validation complete: ${posts.length - failed}/${posts.length} passed.`);
    if (failed > 0) process.exit(1);
    return;
  }

  if (opts.updateItem) {
    if (!opts.slug) throw new Error('--update-item requires --slug <relPath-or-slug>');
    const matched = posts.filter((p) => p.relPath.toLowerCase().includes(opts.slug.toLowerCase()));
    if (matched.length !== 1) {
      throw new Error(`--slug "${opts.slug}" matched ${matched.length} post(s); please be more specific.`);
    }
    const post = matched[0];
    const errs = validatePost(post);
    if (errs.length > 0) throw new Error(`Validation failed for ${post.relPath}: ${errs.join('; ')}`);
    if (opts.dryRun) {
      console.log(`[DRY-RUN] Would PATCH Qiita item ${opts.updateItem} with ${post.relPath} (${post.bodyMarkdown.length} chars)`);
      return;
    }
    const token = loadApiToken();
    if (!token) throw new Error('QIITA_API_TOKEN is required for --update-item');
    const updated = await updateQiitaItem(token, opts.updateItem, post, opts.isPrivate);
    console.log(`[UPDATED] id=${updated.id} url=${updated.url}`);
    return;
  }

  const token = loadApiToken();
  if (!token) {
    throw new Error('QIITA_API_TOKEN is not set (expected env QIITA_API_TOKEN or ~/.env.secrets).');
  }

  const existing = await fetchExistingQiitaItems(token);
  const existingTitles = new Set(existing.map((it) => String(it.title || '').trim().toLowerCase()));
  const normalizeQiitaUrl = (u) => String(u || '').split(/[?#]/)[0].replace(/\/+$/, '').toLowerCase();
  const existingCanonicals = new Set();
  for (const it of existing) {
    const body = String(it.body || '');
    const utmMatches = body.match(/https:\/\/hippo0913\.com\/ja\/\d{4}\/\d{2}\/\d{2}\/[^\s)"'>]*utm_source=qiita[^\s)"'>]*/g) || [];
    if (utmMatches.length > 0) {
      for (const u of utmMatches) existingCanonicals.add(normalizeQiitaUrl(u));
      continue;
    }
    // Fallback for legacy posts without UTM: scan attribution regions only, never body cross-links
    const regions = [body.slice(0, 450)];
    const lastHr = body.lastIndexOf('\n---');
    if (lastHr !== -1) regions.push(body.slice(lastHr));
    for (const seg of regions) {
      const matches = seg.match(/https:\/\/hippo0913\.com\/ja\/\d{4}\/\d{2}\/\d{2}\/[^\s)"'>]+/g) || [];
      for (const u of matches) existingCanonicals.add(normalizeQiitaUrl(u));
    }
  }

  const isSynced = (p) => {
    if (existingTitles.has(p.title.toLowerCase())) return true;
    return existingCanonicals.has(normalizeQiitaUrl(p.canonicalUrl));
  };

  const syncedCount = posts.filter(isSynced).length;
  const pending = posts.filter((p) => {
    if (isSynced(p)) return false;
    if (opts.slug && !p.relPath.toLowerCase().includes(opts.slug.toLowerCase())) return false;
    return true;
  });

  console.log(`Qiita live articles: ${existing.length} | Matched in repo: ${syncedCount}/${posts.length} | Pending candidates: ${pending.length}`);

  if (pending.length === 0) {
    console.log('Nothing pending to publish.');
    appendStepSummary([
      '### Qiita Sync Summary',
      `- Synced: **${syncedCount} / ${posts.length}**`,
      '- Action: No pending Japanese posts to publish.',
    ]);
    return;
  }

  const selected = pending.slice(0, opts.limit);
  const summaryLines = [
    '### Qiita Sync Summary',
    `- Mode: \`${opts.dryRun ? 'dry-run' : opts.isPrivate ? 'private' : 'publish'}\``,
    `- Progress before run: **${syncedCount} / ${posts.length}**`,
    '',
  ];

  let publishedNow = 0;
  for (const post of selected) {
    const errs = validatePost(post);
    if (errs.length > 0) throw new Error(`Validation failed for ${post.relPath}: ${errs.join('; ')}`);

    if (opts.checkUrls) {
      const urlFailures = await verifyPostLiveUrls(post);
      if (urlFailures.length > 0) {
        throw new Error(`Live URL check failed for ${post.relPath}:\n  - ${urlFailures.join('\n  - ')}`);
      }
    }

    console.log(`\nNext post: ${post.relPath}`);
    console.log(`  Title     : ${post.title}`);
    console.log(`  Tags      : ${post.tags.join(', ')}`);
    console.log(`  Canonical : ${post.canonicalUrl}`);
    console.log(`  Images    : ${post.inlineImages.length} checked`);
    console.log(`  BodyChars : ${post.bodyMarkdown.length}`);

    if (opts.dryRun) {
      console.log('  [DRY-RUN] Skipped POST /api/v2/items.');
      summaryLines.push(`- **[DRY-RUN]** \`${post.slug}\` — ${post.title}`);
      summaryLines.push(`  - Original: ${post.canonicalUrl}`);
      summaryLines.push(`  - Tags: \`${post.tags.join(', ')}\``);
      continue;
    }

    const created = await publishToQiita(token, post, opts.isPrivate);
    publishedNow += 1;
    console.log(`  [PUBLISHED] id=${created.id} url=${created.url}`);
    summaryLines.push(`- **Published** [${post.title}](${created.url}) (ID: \`${created.id}\`)`);
    summaryLines.push(`  - Original: ${post.canonicalUrl}`);
    summaryLines.push(`  - Tags: \`${post.tags.join(', ')}\``);

    if (selected.length > 1) await new Promise((r) => setTimeout(r, 3000));
  }

  summaryLines.push('', `- Progress after run: **${syncedCount + publishedNow} / ${posts.length}**`);
  appendStepSummary(summaryLines);
}

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  main().catch((err) => {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  });
}
