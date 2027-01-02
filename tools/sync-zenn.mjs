#!/usr/bin/env node
/**
 * Stateless, idempotent Zenn.dev publisher for Hippo's Tech Blog (source-ja/_posts).
 *
 * - Discovers all Japanese posts under source-ja/_posts/ in deterministic series priority order.
 * - Generates strict Zenn-compliant articles/<slug>.md (slug 12-50 chars [a-z0-9_-],
 *   title <= 70 chars, 1-5 lowercase alphanumeric topics, native :::message & ```mermaid).
 * - Deduplicates against existing articles/*.md in --target-dir (the dedicated `zenn` git branch).
 * - Verifies original blog URL, cover image, and inline images return HTTP 200 before writing.
 * - Zero npm dependencies (Node.js 22 built-in fetch, fs, crypto).
 *
 * Usage:
 *   node tools/sync-zenn.mjs --validate-all
 *   node tools/sync-zenn.mjs --target-dir <dir> --dry-run [--limit 1] [--slug <substr>]
 *   node tools/sync-zenn.mjs --target-dir <dir> [--limit 1] [--draft] [--slug <substr>]
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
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
  parseFrontMatter,
  verifyPostLiveUrls as verifyPostLiveUrlsShared,
  walkMarkdown,
} from './lib/post-adapter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const JA_POSTS_DIR = path.join(REPO_ROOT, 'source-ja', '_posts');
const JA_BASE = `${SITE_ORIGIN}/ja`;
const ZENN_USERNAME = 'hippo0913';
const USER_AGENT = 'hippo-blog-zenn-sync/1.0 (+https://hippo0913.com/ja/)';

const SERIES_META = {
  'harness-engineering': {
    priority: 0,
    short: 'harness',
    emoji: '⚙️',
    defaultTopics: ['aiagent', 'claudecode', 'llm', 'devops'],
  },
  'ubuntu-gnome': {
    priority: 1,
    short: 'ubuntu',
    emoji: '🐧',
    defaultTopics: ['ubuntu', 'linux', 'gnome', 'dotfiles'],
  },
  'antigravity-advanced': {
    priority: 2,
    short: 'agyadv',
    emoji: '🚀',
    defaultTopics: ['ai', 'gemini', 'antigravity', 'devops'],
  },
  antigravity: {
    priority: 3,
    short: 'agy',
    emoji: '✨',
    defaultTopics: ['ai', 'gemini', 'antigravity', 'cli'],
  },
  'claude-code-advanced': {
    priority: 4,
    short: 'ccadv',
    emoji: '🤖',
    defaultTopics: ['claudecode', 'ai', 'llm', 'devops'],
  },
  'claude-code': {
    priority: 5,
    short: 'cc',
    emoji: '📘',
    defaultTopics: ['claudecode', 'ai', 'cli', 'productivity'],
  },
  other: {
    priority: 6,
    short: 'tech',
    emoji: '💻',
    defaultTopics: ['ai', 'linux', 'cli'],
  },
};

const TOPIC_MAP = {
  'claude code': 'claudecode',
  antigravity: 'antigravity',
  gemini: 'gemini',
  'エンジニアリング実践': 'devops',
  'ワークフローと入門': 'productivity',
  'mcp とツール連携': 'mcp',
  'linux 環境': 'linux',
  'hooks と自動化': 'automation',
  'コンテキストとルール': 'ai',
  'skills と plugins': 'devtools',
  'マルチ agent オーケストレーション': 'aiagent',
};

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    validateAll: false,
    draft: false,
    checkUrls: true,
    checkLive: true,
    limit: 1,
    slug: '',
    targetDir: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--validate-all') opts.validateAll = true;
    else if (a === '--draft') opts.draft = true;
    else if (a === '--no-check-urls') opts.checkUrls = false;
    else if (a === '--check-urls') opts.checkUrls = true;
    else if (a === '--no-live-check') opts.checkLive = false;
    else if (a === '--limit' && argv[i + 1]) opts.limit = Math.max(1, parseInt(argv[++i], 10) || 1);
    else if (a === '--slug' && argv[i + 1]) opts.slug = argv[++i].trim();
    else if (a === '--target-dir' && argv[i + 1]) opts.targetDir = path.resolve(argv[++i]);
    else throw new Error(`Unknown argument: ${a}`);
  }
  return opts;
}

export function buildZennSlug(relPath, seriesKey) {
  const base = path.basename(relPath, '.md').toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  const hash = crypto.createHash('sha1').update(relPath).digest('hex').slice(0, 6);
  let slug = base;
  if (slug.length < 12) {
    slug = `hippo-${SERIES_META[seriesKey].short}-${slug}`;
  }
  if (slug.length < 12) {
    slug = `${slug}-${hash}`;
  }
  if (slug.length > 50) {
    slug = `${slug.slice(0, 43).replace(/[-_]+$/, '')}-${hash}`;
  }
  return slug;
}

export function trimZennTitle(fullTitle) {
  const chars = [...fullTitle.trim()];
  if (chars.length <= 70) return { title: fullTitle.trim(), truncated: false };
  return { title: `${chars.slice(0, 69).join('')}…`, truncated: true };
}

export function buildZennTopics(fmTags, seriesKey) {
  const topics = [];
  const add = (raw) => {
    const key = raw.trim().toLowerCase();
    const mapped = (TOPIC_MAP[key] || key.replace(/[^a-z0-9]/g, '')).toLowerCase();
    if (!mapped || !/^[a-z0-9]{1,20}$/.test(mapped)) return;
    if (!topics.includes(mapped) && topics.length < 5) topics.push(mapped);
  };
  if (seriesKey === 'ubuntu-gnome') add('ubuntu');
  for (const t of fmTags || []) add(String(t));
  for (const fb of SERIES_META[seriesKey].defaultTopics) add(fb);
  return topics.slice(0, 5);
}

function sanitizeMarkdownLinkText(raw) {
  return String(raw || '')
    .trim()
    .replace(/[\r\n]+/g, ' ')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]');
}

export function buildZennMarkdown(post, published) {
  let text = post.rawBody.replace(/\r\n/g, '\n');

  // 1. Strip Hexo excerpt divider
  text = text.replace(/^\s*<!--\s*more\s*-->\s*$/gm, '');

  // 2. Convert {% note <type> %}...{% endnote %} to Zenn :::message / :::message alert
  text = text.replace(/\{%\s*note(?:\s+([^%]+))?\s*%\}([\s\S]*?)\{%\s*endnote\s*%\}/g, (_m, rawType, inner) => {
    const typeKey = (rawType || 'info').trim().split(/\s+/)[0].toLowerCase();
    const directive = typeKey === 'warning' || typeKey === 'danger' ? ':::message alert' : ':::message';
    return `\n${directive}\n${inner.trim()}\n:::\n`;
  });

  // 3. Convert {% mermaid %}...{% endmermaid %} to Zenn-native ```mermaid blocks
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
  text = parts.join('').replace(/\n{3,}/g, '\n\n').trim();

  const campaign = post.rawSlug || deriveSlugFromUrl(post.canonicalUrl);
  const trackedUrl = buildTrackedUrl(post.canonicalUrl, { source: 'zenn', medium: 'syndication', campaign });

  const introLines = [
    ':::message',
    `この記事は筆者の技術ブログ [Hippo's Tech Blog](${trackedUrl}) の日本語版クロスポストです。`,
  ];
  if (post.titleTruncated) {
    introLines.push(`完全タイトル：${post.fullTitle}`);
  }
  introLines.push(':::');
  if (post.coverUrl) {
    introLines.push('', `![](${post.coverUrl})`);
  }

  const kitNote = buildCompanionKitNote({
    seriesKey: post.seriesKey,
    relPath: post.relPath,
    locale: 'ja',
    source: 'zenn',
    campaign,
  });
  const safeTitle = sanitizeMarkdownLinkText(post.fullTitle || post.zennTitle);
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
  const topicsYaml = `[${post.topics.map((t) => JSON.stringify(t)).join(', ')}]`;
  const fm = [
    '---',
    `title: ${JSON.stringify(post.zennTitle)}`,
    `emoji: ${JSON.stringify(post.emoji)}`,
    'type: "tech"',
    `topics: ${topicsYaml}`,
    `published: ${published ? 'true' : 'false'}`,
    '---',
  ].join('\n');

  return `${fm}\n\n${introLines.join('\n')}\n\n${text}${footer}`;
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
    const fullTitle = String(fm.title || '').trim();
    const { title: zennTitle, truncated: titleTruncated } = trimZennTitle(fullTitle);
    const zennSlug = buildZennSlug(relPath, seriesKey);
    const topics = buildZennTopics(fm.tags, seriesKey);
    const emoji = SERIES_META[seriesKey].emoji;

    const rawSlug = path.basename(relNoExt);
    const flagshipIdx = FLAGSHIP_PRIORITY_SLUGS.indexOf(rawSlug);
    const post = {
      relPath,
      rawSlug,
      zennSlug,
      date: dateStr,
      seriesKey,
      seriesPriority: flagshipIdx !== -1 ? -1 : SERIES_META[seriesKey].priority,
      seriesOrder: flagshipIdx !== -1 ? flagshipIdx : order,
      fullTitle,
      zennTitle,
      titleTruncated,
      emoji,
      topics,
      canonicalUrl,
      coverUrl,
      rawBody: body,
    };
    post.zennMarkdown = buildZennMarkdown(post, true);
    post.inlineImages = extractInlineImageUrls(post.zennMarkdown);
    posts.push(post);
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
  if (!/^[a-z0-9_-]{12,50}$/.test(post.zennSlug)) errors.push(`invalid zenn slug: ${post.zennSlug}`);
  if (!post.zennTitle || [...post.zennTitle].length > 70) errors.push(`invalid zenn title len: ${[...post.zennTitle].length}`);
  if (post.topics.length < 1 || post.topics.length > 5) errors.push(`invalid topic count: ${post.topics.length}`);
  for (const t of post.topics) {
    if (!/^[a-z0-9]{1,20}$/.test(t)) errors.push(`invalid zenn topic: ${t}`);
  }
  const prose = post.zennMarkdown.replace(/```[\s\S]*?```/g, '').replace(/`[^`]+`/g, '');
  if (/\{%/.test(prose)) errors.push('residual {% Hexo tag in prose');
  if (/<!--\s*more\s*-->/.test(prose)) errors.push('residual <!-- more -->');
  if (/\]\(\/(?:ja|img)\//.test(prose)) errors.push('unrewritten root-relative /ja/ or /img/ link');
  if (/hippo0913\.github\.io/.test(prose)) errors.push('legacy hippo0913.github.io domain found');
  return errors;
}

async function verifyPostLiveUrls(post) {
  return verifyPostLiveUrlsShared(post, USER_AGENT);
}

async function fetchLiveZennSlugs() {
  try {
    const slugs = new Set();
    let page = 1;
    while (page <= 10) {
      const url = `https://zenn.dev/api/articles?username=${ZENN_USERNAME}&count=100&page=${page}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const list = Array.isArray(data.articles) ? data.articles : [];
      for (const item of list) {
        if (item?.slug) slugs.add(String(item.slug));
      }
      if (!data.next_page || list.length === 0) break;
      page = data.next_page;
    }
    return slugs;
  } catch (err) {
    console.warn(`[WARN] Failed to query live Zenn API (${err.message}); skipping backlog guard.`);
    return null;
  }
}

function isPublishedZennFile(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!fm) return true;
    const pub = fm[1].match(/^published:\s*(true|false)\s*$/mi);
    if (pub && pub[1].toLowerCase() === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function inspectBacklogState(targetDir, backlogSlugs, nowMs = Date.now()) {
  const readmePath = path.join(targetDir, 'README.md');
  const prevRaw = fs.existsSync(readmePath) ? fs.readFileSync(readmePath, 'utf8').replace(/\r\n/g, '\n') : '';
  const prevLines = prevRaw ? prevRaw.split('\n') : [];
  const prevKeyLine = prevLines.find((l) => l.startsWith('Backlog signature:'));
  const prevSinceLine = prevLines.find((l) => l.startsWith('Backlog stuck since:'));

  const signature = backlogSlugs.join(',');
  const nowIso = new Date(nowMs).toISOString();
  let stuckSinceIso = nowIso;
  if (prevKeyLine && prevKeyLine.slice('Backlog signature:'.length).trim() === signature && prevSinceLine) {
    const parsedSince = prevSinceLine.slice('Backlog stuck since:'.length).trim();
    if (!Number.isNaN(Date.parse(parsedSince))) {
      stuckSinceIso = parsedSince;
    }
  }
  const stuckHours = Math.max(0, (nowMs - Date.parse(stuckSinceIso)) / 3_600_000);
  return { readmePath, prevRaw, prevLines, signature, nowIso, stuckSinceIso, stuckHours };
}

function touchBacklogTrigger(targetDir, backlogSlugs, nowMs = Date.now()) {
  const { readmePath, prevRaw, prevLines, signature, nowIso, stuckSinceIso, stuckHours } =
    inspectBacklogState(targetDir, backlogSlugs, nowMs);

  const baseLines = prevRaw
    ? prevLines.filter(
        (l) =>
          !l.startsWith('Last backlog retry:') &&
          !l.startsWith('Backlog signature:') &&
          !l.startsWith('Backlog stuck since:')
      )
    : [
        '# Hippo Tech Blog — Zenn Deploy Branch',
        '',
        'Automated Japanese article deployment branch synced from `master:source-ja/_posts/` via `.github/workflows/sync-zenn.yml`.',
        'Original multilingual blog: https://hippo0913.com/ja/',
      ];
  while (baseLines.length > 0 && baseLines[baseLines.length - 1] === '') baseLines.pop();
  baseLines.push(
    '',
    `Last backlog retry: ${nowIso} (pending Zenn rate-limit: ${backlogSlugs.length})`,
    `Backlog signature: ${signature}`,
    `Backlog stuck since: ${stuckSinceIso}`,
    ''
  );
  fs.writeFileSync(readmePath, baseLines.join('\n'), 'utf8');

  // Touch the oldest single backlog article file so Zenn's GitHub integration sees an actual diff under articles/
  const retrySlug = backlogSlugs[0];
  let touchedArticle = null;
  if (retrySlug) {
    const artPath = path.join(targetDir, 'articles', `${retrySlug}.md`);
    if (fs.existsSync(artPath)) {
      const artRaw = fs.readFileSync(artPath, 'utf8').replace(/\r\n/g, '\n');
      const cleaned = artRaw.replace(/\n?<!-- zenn-retry: [^>]+ -->\s*$/, '').trimEnd();
      fs.writeFileSync(artPath, `${cleaned}\n<!-- zenn-retry: ${nowIso} -->\n`, 'utf8');
      touchedArticle = `articles/${retrySlug}.md`;
    }
  }

  return { stuckSinceIso, stuckHours, touchedArticle };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const posts = loadAllPosts();
  console.log(`Loaded ${posts.length} Japanese posts from source-ja/_posts/`);

  if (opts.validateAll) {
    let failed = 0;
    const seenSlugs = new Set();
    for (const post of posts) {
      const errs = validatePost(post);
      if (seenSlugs.has(post.zennSlug)) errs.push(`duplicate zenn slug: ${post.zennSlug}`);
      seenSlugs.add(post.zennSlug);
      if (errs.length > 0) {
        failed += 1;
        console.error(`[FAIL] ${post.relPath}: ${errs.join('; ')}`);
      }
    }
    const truncated = posts.filter((p) => p.titleTruncated).length;
    console.log(`Static validation complete: ${posts.length - failed}/${posts.length} passed (${truncated} titles trimmed to <=70 chars for Zenn).`);
    if (failed > 0) process.exit(1);
    return;
  }

  if (!opts.targetDir) {
    throw new Error('--target-dir <path-to-zenn-branch-worktree> is required unless --validate-all is set.');
  }
  const articlesDir = path.join(opts.targetDir, 'articles');
  fs.mkdirSync(articlesDir, { recursive: true });

  const allMdFiles = fs.readdirSync(articlesDir).filter((f) => f.endsWith('.md'));
  const existingFiles = new Set(allMdFiles.map((f) => f.slice(0, -3)));
  const existingPublishedFiles = new Set(
    allMdFiles
      .filter((f) => isPublishedZennFile(path.join(articlesDir, f)))
      .map((f) => f.slice(0, -3))
  );
  const syncedCount = posts.filter((p) => existingFiles.has(p.zennSlug)).length;
  const pending = posts.filter((p) => {
    if (existingFiles.has(p.zennSlug)) return false;
    if (opts.slug && !p.relPath.toLowerCase().includes(opts.slug.toLowerCase()) && !p.zennSlug.includes(opts.slug.toLowerCase())) {
      return false;
    }
    return true;
  });

  console.log(`Zenn articles in branch: ${existingFiles.size} (published: ${existingPublishedFiles.size}) | Matched in repo: ${syncedCount}/${posts.length} | Pending: ${pending.length}`);

  if (opts.checkLive && !opts.draft) {
    const liveSlugs = await fetchLiveZennSlugs();
    if (liveSlugs) {
      const backlog = [...existingPublishedFiles].filter((s) => !liveSlugs.has(s)).sort();
      console.log(`Zenn live articles: ${liveSlugs.size} | Rate-limit backlog in branch: ${backlog.length}`);
      if (backlog.length > 0) {
        console.log(`Backlog slugs awaiting Zenn rate-limit/manual confirmation: ${backlog.join(', ')}`);
        const preState = inspectBacklogState(opts.targetDir, backlog);
        const pausedAutoRetry = preState.stuckHours >= 48;
        let retryMeta = {
          stuckSinceIso: preState.stuckSinceIso,
          stuckHours: preState.stuckHours,
          touchedArticle: null,
        };
        if (pausedAutoRetry) {
          console.log(
            `Skipped touching zenn branch (stuck ${preState.stuckHours.toFixed(1)}h >= 48h) to avoid aggravating Zenn anti-bot checks.`
          );
        } else if (!opts.dryRun) {
          retryMeta = touchBacklogTrigger(opts.targetDir, backlog);
          console.log(
            `Skipped adding new articles; touched ${retryMeta.touchedArticle || 'README.md'} to trigger Zenn deploy retry (stuck ${retryMeta.stuckHours.toFixed(1)}h).`
          );
        } else {
          console.log('[DRY-RUN] Would skip adding new articles and touch oldest backlog article to trigger retry.');
        }
        appendStepSummary([
          '### Zenn Sync Summary (Backlog Cooldown Guard)',
          `- Live on Zenn: **${liveSlugs.size}** | Published in \`zenn\` branch: **${existingPublishedFiles.size}** | Backlog: **${backlog.length}**`,
          `- Backlog slugs: ${backlog.map((s) => `\`${s}\``).join(', ')}`,
          `- Action: ${
            pausedAutoRetry
              ? `Paused auto-retry commits (stuck ${retryMeta.stuckHours.toFixed(1)}h since ${retryMeta.stuckSinceIso}); open https://zenn.dev/dashboard/deploys and click「確認して公開する」if manual confirmation is pending.`
              : retryMeta.touchedArticle
                ? `Retried \`${retryMeta.touchedArticle}\` (stuck ${retryMeta.stuckHours.toFixed(1)}h since ${retryMeta.stuckSinceIso})`
                : 'dry-run'
          }`,
        ]);
        if (!opts.dryRun && pausedAutoRetry) {
          throw new Error(
            `Zenn backlog has remained unchanged for ${retryMeta.stuckHours.toFixed(1)}h (${backlog.length} articles: ${backlog.join(', ')}). Open https://zenn.dev/dashboard/deploys and click "確認して公開する" if Zenn requires human confirmation.`
          );
        }
        return;
      }
    }
  }

  if (pending.length === 0) {
    console.log('Nothing pending to publish.');
    appendStepSummary([
      '### Zenn Sync Summary',
      `- Synced: **${syncedCount} / ${posts.length}**`,
      '- Action: No pending Japanese posts to add.',
    ]);
    return;
  }

  const selected = pending.slice(0, opts.limit);
  const summaryLines = [
    '### Zenn Sync Summary',
    `- Mode: \`${opts.dryRun ? 'dry-run' : opts.draft ? 'draft' : 'publish'}\``,
    `- Progress before run: **${syncedCount} / ${posts.length}**`,
    '',
  ];

  let writtenNow = 0;
  for (const post of selected) {
    const errs = validatePost(post);
    if (errs.length > 0) throw new Error(`Validation failed for ${post.relPath}: ${errs.join('; ')}`);

    if (opts.checkUrls) {
      const urlFailures = await verifyPostLiveUrls(post);
      if (urlFailures.length > 0) {
        throw new Error(`Live URL check failed for ${post.relPath}:\n  - ${urlFailures.join('\n  - ')}`);
      }
    }

    const outPath = path.join(articlesDir, `${post.zennSlug}.md`);
    console.log(`\nNext Zenn article: articles/${post.zennSlug}.md (from ${post.relPath})`);
    console.log(`  Title     : ${post.zennTitle}${post.titleTruncated ? ' [trimmed<=70]' : ''}`);
    console.log(`  Topics    : ${post.topics.join(', ')}`);
    console.log(`  Original  : ${post.canonicalUrl}`);
    console.log(`  Images    : ${post.inlineImages.length} checked`);

    if (opts.dryRun) {
      console.log('  [DRY-RUN] Skipped writing file.');
      summaryLines.push(`- **[DRY-RUN]** \`articles/${post.zennSlug}.md\` — ${post.zennTitle}`);
      summaryLines.push(`  - Topics: \`${post.topics.join(', ')}\` | Original: ${post.canonicalUrl}`);
      continue;
    }

    const md = buildZennMarkdown(post, !opts.draft);
    fs.writeFileSync(outPath, md, 'utf8');
    writtenNow += 1;
    console.log(`  [WRITTEN] ${outPath}`);
    summaryLines.push(`- **Synced** \`articles/${post.zennSlug}.md\` — ${post.zennTitle}`);
    summaryLines.push(`  - Topics: \`${post.topics.join(', ')}\` | Original: ${post.canonicalUrl}`);
  }

  summaryLines.push('', `- Progress after run: **${syncedCount + writtenNow} / ${posts.length}**`);
  appendStepSummary(summaryLines);
}

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  main().catch((err) => {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  });
}
