#!/usr/bin/env node
/**
 * Stateless, idempotent Dev.to publisher for Hippo's Tech Blog (source-en/_posts).
 *
 * - Discovers all English posts under source-en/_posts/ in deterministic series priority order.
 * - Deduplicates against live Dev.to articles via GET /api/articles/me/all (canonical_url + title).
 * - Converts Hexo/Butterfly syntax ({% note %}, {% mermaid %}, root-relative links/images) to Dev.to Markdown.
 * - Verifies canonical_url, cover image, and inline images return HTTP 200 before publishing.
 * - Requires zero npm dependencies (Node.js 22 built-in fetch & fs).
 *
 * Usage:
 *   node tools/sync-devto.mjs --validate-all [--check-urls]
 *   node tools/sync-devto.mjs --dry-run [--limit 1] [--slug <substr>]
 *   DEVTO_API_KEY=... node tools/sync-devto.mjs [--limit 1] [--draft] [--slug <substr>]
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const EN_POSTS_DIR = path.join(REPO_ROOT, 'source-en', '_posts');
const SITE_ORIGIN = 'https://hippo0913.com';
const EN_BASE = `${SITE_ORIGIN}/en`;
const DEVTO_API = 'https://dev.to/api';
const USER_AGENT = 'hippo-blog-devto-sync/1.0 (+https://hippo0913.com/en/)';

const FLAGSHIP_PRIORITY_SLUGS = [
  'antigravity-vs-claude-code-selection-and-coexistence',
  'antigravity-faq-install-fork-browser-troubleshooting',
  'claude-code-faq-troubleshooting-cheatsheet',
  'dual-agent-ssot-agents-md-skills-mcp-architecture',
  '05-vim9-vimplus-frosted-glass-and-performance',
  'claude-code-harness-engineering',
  'what-is-rag',
];

const SERIES_META = {
  'ubuntu-gnome': {
    priority: 0,
    title: 'Ubuntu Workstation Setup & Visual Unification',
    defaultTags: ['ubuntu', 'linux', 'productivity', 'dotfiles'],
  },
  'antigravity-advanced': {
    priority: 1,
    title: 'Google Antigravity (AGY) Production Engineering',
    defaultTags: ['ai', 'gemini', 'devops', 'productivity'],
  },
  antigravity: {
    priority: 2,
    title: 'Google Antigravity (AGY) Deep Dive',
    defaultTags: ['ai', 'gemini', 'productivity', 'devtools'],
  },
  'claude-code-advanced': {
    priority: 3,
    title: 'Claude Code Production Engineering',
    defaultTags: ['ai', 'claudecode', 'devops', 'productivity'],
  },
  'claude-code': {
    priority: 4,
    title: 'Claude Code Complete Guide',
    defaultTags: ['ai', 'claudecode', 'programming', 'productivity'],
  },
  other: {
    priority: 5,
    title: null,
    defaultTags: ['programming', 'devtools', 'productivity'],
  },
};

const TAG_MAP = {
  'claude code': 'claudecode',
  antigravity: 'antigravity',
  gemini: 'gemini',
  engineering: 'devops',
  workflow: 'productivity',
  mcp: 'mcp',
  linux: 'linux',
  ubuntu: 'ubuntu',
  hooks: 'automation',
  'context & rules': 'ai',
  'skills & plugins': 'devtools',
  'multi-agent': 'ai',
};

const NOTE_LABELS = {
  info: 'Note',
  primary: 'Note',
  default: 'Note',
  success: 'Tip',
  tip: 'Tip',
  warning: 'Warning',
  danger: 'Caution',
};

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    validateAll: false,
    draft: false,
    checkUrls: true,
    limit: 1,
    slug: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--validate-all') opts.validateAll = true;
    else if (a === '--draft') opts.draft = true;
    else if (a === '--no-check-urls') opts.checkUrls = false;
    else if (a === '--check-urls') opts.checkUrls = true;
    else if (a === '--limit' && argv[i + 1]) opts.limit = Math.max(1, parseInt(argv[++i], 10) || 1);
    else if (a === '--slug' && argv[i + 1]) opts.slug = argv[++i].trim();
    else throw new Error(`Unknown argument: ${a}`);
  }
  return opts;
}

function loadApiKey() {
  if (process.env.DEVTO_API_KEY && process.env.DEVTO_API_KEY.trim()) {
    return process.env.DEVTO_API_KEY.trim();
  }
  // Local convenience fallback: read ~/.env.secrets if present (never printed)
  const secretsPath = path.join(os.homedir(), '.env.secrets');
  if (fs.existsSync(secretsPath)) {
    const lines = fs.readFileSync(secretsPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const m = line.trim().match(/^(?:export\s+)?DEVTO_API_KEY=(.*)$/);
      if (m) {
        let val = m[1].trim();
        if (val.length >= 2 && val[0] === val[val.length - 1] && (val[0] === '"' || val[0] === "'")) {
          val = val.slice(1, -1);
        }
        if (val) return val;
      }
    }
  }
  return '';
}

function walkMarkdown(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkMarkdown(full));
    else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full);
  }
  return out.sort();
}

function unquoteYaml(raw) {
  const s = raw.trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    try {
      return JSON.parse(s);
    } catch {
      return s.slice(1, -1);
    }
  }
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  return s;
}

function parseFrontMatter(content, filePath) {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) throw new Error(`Missing YAML front-matter in ${filePath}`);
  const fmText = m[1];
  const body = m[2];
  const fm = { tags: [], categories: [] };
  const lines = fmText.split(/\r?\n/);
  let currentListKey = null;

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const listItem = line.match(/^\s+-\s+(.*)$/);
    if (listItem && currentListKey) {
      fm[currentListKey].push(unquoteYaml(listItem[1]));
      continue;
    }
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) {
      currentListKey = null;
      continue;
    }
    const key = kv[1];
    const val = kv[2].trim();
    if (val === '') {
      if (!Array.isArray(fm[key])) fm[key] = [];
      currentListKey = key;
    } else if (val.startsWith('[') && val.endsWith(']')) {
      currentListKey = null;
      fm[key] = val
        .slice(1, -1)
        .split(',')
        .map((x) => unquoteYaml(x))
        .filter(Boolean);
    } else {
      currentListKey = null;
      fm[key] = unquoteYaml(val);
    }
  }
  return { fm, body };
}

function classifyPost(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  const slug = path.basename(norm, '.md');
  if (norm.startsWith('linux-tools/')) {
    let order = 50;
    if (slug === 'ubuntu-gnome-series-index') order = 0;
    else if (slug.startsWith('01-')) order = 1;
    else if (slug.startsWith('02-')) order = 2;
    else if (slug.startsWith('03-')) order = 3;
    else if (slug.startsWith('04-')) order = 4;
    else if (slug.startsWith('05-')) order = 5;
    else if (slug.startsWith('06-')) order = 6;
    else if (slug === 'gnome-setup') order = 7;
    else if (slug === 'vimplus-setup') order = 8;
    return { seriesKey: 'ubuntu-gnome', order };
  }
  if (norm.startsWith('antigravity/')) {
    if (slug === 'antigravity-advanced-series-index') return { seriesKey: 'antigravity-advanced', order: 0 };
    const advM = slug.match(/^adv-(\d+)-/);
    if (advM) return { seriesKey: 'antigravity-advanced', order: parseInt(advM[1], 10) };
    if (slug === 'antigravity-series-index') return { seriesKey: 'antigravity', order: 0 };
    const agyM = slug.match(/^(\d+)-/);
    if (agyM) return { seriesKey: 'antigravity', order: parseInt(agyM[1], 10) };
    return { seriesKey: 'antigravity', order: 99 };
  }
  if (norm.startsWith('ai-tools/')) {
    const advOrder = {
      'claude-code-advanced-series-index': 0,
      'claude-code-pitfalls-common-mistakes': 1,
      'claude-code-pitfalls-context-management': 2,
      'claude-code-pitfalls-claude-md-antipatterns': 3,
      'claude-code-mindset-prompting': 4,
      'claude-code-mindset-trust': 5,
      'claude-code-mindset-daily-sop': 6,
      'claude-code-real-project-go-backend': 7,
      'claude-code-real-project-blog-workflow': 8,
      'claude-code-custom-statusline': 9,
      'claude-code-hooks-guard-workflow': 10,
      'what-is-rag': 11,
    };
    if (slug in advOrder) return { seriesKey: 'claude-code-advanced', order: advOrder[slug] };
    if (slug === 'claude-code-series-index') return { seriesKey: 'claude-code', order: 0 };
    if (slug === 'claude-code-best-practice') return { seriesKey: 'claude-code', order: 1 };
    if (norm.startsWith('ai-tools/official-docs/')) return { seriesKey: 'claude-code', order: 10 };
    return { seriesKey: 'claude-code', order: 50 };
  }
  return { seriesKey: 'other', order: 99 };
}

function buildDevtoTags(fmTags, seriesKey) {
  const tags = [];
  const add = (raw) => {
    const mapped = TAG_MAP[raw.toLowerCase()] || raw.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!mapped || mapped.length > 30) return;
    if (!tags.includes(mapped) && tags.length < 4) tags.push(mapped);
  };

  if (seriesKey === 'ubuntu-gnome') add('ubuntu');
  for (const t of fmTags || []) add(String(t));
  for (const fallback of SERIES_META[seriesKey].defaultTags) add(fallback);
  return tags.slice(0, 4);
}

function convertBodyForDevto(rawBody, canonicalUrl) {
  let text = rawBody.replace(/\r\n/g, '\n');

  // 1. Strip Hexo excerpt divider
  text = text.replace(/^\s*<!--\s*more\s*-->\s*$/gm, '');

  // 2. Convert {% note <type> %}...{% endnote %} to Markdown blockquotes
  text = text.replace(/\{%\s*note(?:\s+([^%]+))?\s*%\}([\s\S]*?)\{%\s*endnote\s*%\}/g, (_m, rawType, inner) => {
    const typeKey = (rawType || 'info').trim().split(/\s+/)[0].toLowerCase();
    const label = NOTE_LABELS[typeKey] || 'Note';
    const cleaned = inner.trim();
    const lines = cleaned.split('\n');
    const quoted = lines.map((l, idx) => {
      if (idx === 0 && !/^\*\*[^*]+\*\*/.test(l.trim())) {
        return `> **${label}:** ${l}`;
      }
      return l.trim() === '' ? '>' : `> ${l}`;
    });
    return `\n${quoted.join('\n')}\n`;
  });

  const trackedUrl = `${canonicalUrl}?utm_source=devto&utm_medium=syndication`;
  const trackedHomeUrl = `${EN_BASE}/?utm_source=devto&utm_medium=syndication`;

  // 3. Convert {% mermaid %}...{% endmermaid %} to fenced mermaid + interactive link
  text = text.replace(/\{%\s*mermaid[^%]*%\}([\s\S]*?)\{%\s*endmermaid\s*%\}/g, (_m, inner) => {
    const code = inner.trim();
    return [
      '',
      `> **Architecture / Flow Diagram** — View the interactive rendered diagram in the [original post on hippo0913.com](${trackedUrl}).`,
      '',
      '```mermaid',
      code,
      '```',
      '',
    ].join('\n');
  });

  // 4. Rewrite root-relative /en/ and /img/ links outside fenced code blocks
  const parts = text.split(/(```[\s\S]*?```)/g);
  for (let i = 0; i < parts.length; i += 2) {
    let seg = parts[i];
    // Markdown images & links: ![alt](/img/...) and [label](/en/...) (including nested brackets in alt text)
    seg = seg.replace(/(\]\()\/(en|img)\//g, `$1${SITE_ORIGIN}/$2/`);
    // HTML src/href attributes if any
    seg = seg.replace(/((?:src|href)=["'])\/(en|img)\//g, `$1${SITE_ORIGIN}/$2/`);
    parts[i] = seg;
  }
  text = parts.join('');

  // 5. Collapse excessive blank lines and append attribution footer
  text = text.replace(/\n{3,}/g, '\n\n').trim();
  const footer = `\n\n---\n\n> **Full guide & companion assets**: Read the continuously updated original post on [Hippo's Tech Blog](${trackedUrl}) — includes full series navigation, troubleshooting cheatsheets, and 7-language editions (EN / ZH / JA / KO / ES / FR) at [hippo0913.com/en/](${trackedHomeUrl}).\n`;
  return text + footer;
}

function extractInlineImageUrls(markdown) {
  const urls = new Set();
  const parts = markdown.split(/(```[\s\S]*?```)/g);
  for (let i = 0; i < parts.length; i += 2) {
    for (const m of parts[i].matchAll(/!\[[^\n]*\]\((https?:\/\/[^)\s]+)\)/g)) {
      urls.add(m[1]);
    }
  }
  return [...urls];
}

function loadAllPosts() {
  const files = walkMarkdown(EN_POSTS_DIR);
  const posts = [];
  for (const filePath of files) {
    const relPath = path.relative(EN_POSTS_DIR, filePath).replace(/\\/g, '/');
    const relNoExt = relPath.slice(0, -3);
    const raw = fs.readFileSync(filePath, 'utf8');
    const { fm, body } = parseFrontMatter(raw, relPath);

    const dateStr = String(fm.date || '');
    const dm = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!dm) throw new Error(`Invalid or missing date in ${relPath}: ${dateStr}`);

    const canonicalUrl = `${EN_BASE}/${dm[1]}/${dm[2]}/${dm[3]}/${relNoExt}/`;
    const coverPath = String(fm.cover || '').trim();
    const coverUrl = coverPath.startsWith('http')
      ? coverPath
      : coverPath.startsWith('/')
        ? `${SITE_ORIGIN}${coverPath}`
        : '';

    const { seriesKey, order } = classifyPost(relPath);
    const seriesTitle = SERIES_META[seriesKey].title;
    const title = String(fm.title || '').trim();
    const description = String(fm.description || '').trim().slice(0, 160);
    const tags = buildDevtoTags(fm.tags, seriesKey);
    const bodyMarkdown = convertBodyForDevto(body, canonicalUrl);
    const inlineImages = extractInlineImageUrls(bodyMarkdown);

    const slug = path.basename(relNoExt);
    const flagshipIdx = FLAGSHIP_PRIORITY_SLUGS.indexOf(slug);
    posts.push({
      relPath,
      slug,
      date: dateStr,
      seriesKey,
      seriesPriority: flagshipIdx !== -1 ? -1 : SERIES_META[seriesKey].priority,
      seriesOrder: flagshipIdx !== -1 ? flagshipIdx : order,
      seriesTitle,
      title,
      description,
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

function validatePost(post) {
  const errors = [];
  if (!post.title) errors.push('missing title');
  if (post.title.length > 128) errors.push(`title too long (${post.title.length} > 128)`);
  if (!post.canonicalUrl.startsWith(`${EN_BASE}/`)) errors.push(`invalid canonicalUrl: ${post.canonicalUrl}`);
  if (!post.coverUrl.startsWith('https://')) errors.push(`missing/invalid coverUrl: ${post.coverUrl}`);
  if (post.tags.length < 1 || post.tags.length > 4) errors.push(`invalid tag count: ${post.tags.length}`);
  for (const t of post.tags) {
    if (!/^[a-z0-9]{1,30}$/.test(t)) errors.push(`invalid Dev.to tag: ${t}`);
  }

  // Strip fenced code blocks and inline code, then check for residual Hexo tags or relative links
  const prose = post.bodyMarkdown
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]+`/g, '');
  if (/\{%/.test(prose)) errors.push('residual {% Hexo/Liquid tag in prose');
  if (/<!--\s*more\s*-->/.test(prose)) errors.push('residual <!-- more -->');
  if (/\]\(\/(?:en|img)\//.test(prose)) errors.push('unrewritten root-relative /en/ or /img/ link');
  if (/hippo0913\.github\.io/.test(prose)) errors.push('legacy hippo0913.github.io domain found');
  return errors;
}

async function checkUrl200(url) {
  const tryReq = async (method) => {
    const res = await fetch(url, {
      method,
      redirect: 'follow',
      headers: { 'User-Agent': USER_AGENT },
    });
    return res.status;
  };
  let status = await tryReq('HEAD');
  if (status === 405 || status === 403) status = await tryReq('GET');
  return status;
}

async function verifyPostLiveUrls(post) {
  const urls = [post.canonicalUrl, post.coverUrl, ...post.inlineImages].filter(Boolean);
  const failures = [];
  for (const u of urls) {
    try {
      const status = await checkUrl200(u);
      if (status !== 200) failures.push(`${status} ${u}`);
    } catch (err) {
      failures.push(`ERR(${err.message}) ${u}`);
    }
  }
  return failures;
}

function normUrl(u) {
  return String(u || '').trim().replace(/\/+$/, '').toLowerCase();
}

async function fetchExistingDevtoArticles(apiKey) {
  const all = [];
  let page = 1;
  while (true) {
    const res = await fetch(`${DEVTO_API}/articles/me/all?per_page=1000&page=${page}`, {
      headers: {
        'api-key': apiKey,
        Accept: 'application/vnd.forem.api-v1+json',
        'User-Agent': USER_AGENT,
      },
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Dev.to GET /articles/me/all failed (${res.status}): ${text.slice(0, 300)}`);
    }
    const batch = await res.json();
    all.push(...batch);
    if (batch.length < 1000) break;
    page += 1;
  }
  return all;
}

async function publishToDevto(apiKey, post, published) {
  const payload = {
    article: {
      title: post.title,
      body_markdown: post.bodyMarkdown,
      published,
      canonical_url: post.canonicalUrl,
      main_image: post.coverUrl,
      description: post.description,
      tags: post.tags,
      ...(post.seriesTitle ? { series: post.seriesTitle } : {}),
    },
  };

  const res = await fetch(`${DEVTO_API}/articles`, {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/vnd.forem.api-v1+json',
      'User-Agent': USER_AGENT,
    },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Dev.to POST /articles failed (${res.status}): ${text.slice(0, 500)}`);
  }
  return JSON.parse(text);
}

function appendStepSummary(lines) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  fs.appendFileSync(summaryPath, lines.join('\n') + '\n', 'utf8');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const posts = loadAllPosts();
  console.log(`Loaded ${posts.length} English posts from source-en/_posts/`);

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

  const apiKey = loadApiKey();
  if (!apiKey) {
    throw new Error('DEVTO_API_KEY is not set (expected env DEVTO_API_KEY or ~/.env.secrets).');
  }

  const existing = await fetchExistingDevtoArticles(apiKey);
  const existingCanonicals = new Set(existing.map((a) => normUrl(a.canonical_url)).filter(Boolean));
  const existingTitles = new Set(existing.map((a) => String(a.title || '').trim().toLowerCase()).filter(Boolean));

  const pending = posts.filter((p) => {
    if (existingCanonicals.has(normUrl(p.canonicalUrl))) return false;
    if (existingTitles.has(p.title.toLowerCase())) return false;
    if (opts.slug && !p.relPath.toLowerCase().includes(opts.slug.toLowerCase())) return false;
    return true;
  });

  const syncedCount = posts.length - posts.filter((p) => !existingCanonicals.has(normUrl(p.canonicalUrl)) && !existingTitles.has(p.title.toLowerCase())).length;
  console.log(`Dev.to live articles: ${existing.length} | Matched in repo: ${syncedCount}/${posts.length} | Pending candidates: ${pending.length}`);

  if (pending.length === 0) {
    console.log('Nothing pending to publish.');
    appendStepSummary([
      '### Dev.to Sync Summary',
      `- Synced: **${syncedCount} / ${posts.length}**`,
      '- Action: No pending English posts to publish.',
    ]);
    return;
  }

  const selected = pending.slice(0, opts.limit);
  const summaryLines = [
    '### Dev.to Sync Summary',
    `- Mode: \`${opts.dryRun ? 'dry-run' : opts.draft ? 'draft' : 'publish'}\``,
    `- Progress before run: **${syncedCount} / ${posts.length}**`,
    '',
  ];

  let publishedNow = 0;
  for (const post of selected) {
    const errs = validatePost(post);
    if (errs.length > 0) {
      throw new Error(`Validation failed for ${post.relPath}: ${errs.join('; ')}`);
    }

    if (opts.checkUrls) {
      const urlFailures = await verifyPostLiveUrls(post);
      if (urlFailures.length > 0) {
        throw new Error(`Live URL check failed for ${post.relPath}:\n  - ${urlFailures.join('\n  - ')}`);
      }
    }

    console.log(`\nNext post: ${post.relPath}`);
    console.log(`  Title     : ${post.title}`);
    console.log(`  Series    : ${post.seriesTitle || '(none)'}`);
    console.log(`  Tags      : ${post.tags.join(', ')}`);
    console.log(`  Canonical : ${post.canonicalUrl}`);
    console.log(`  Cover     : ${post.coverUrl}`);
    console.log(`  InlineImg : ${post.inlineImages.length} checked`);
    console.log(`  BodyChars : ${post.bodyMarkdown.length}`);

    if (opts.dryRun) {
      console.log('  [DRY-RUN] Skipped POST /api/articles.');
      summaryLines.push(`- **[DRY-RUN]** \`${post.slug}\` — ${post.title}`);
      summaryLines.push(`  - Canonical: ${post.canonicalUrl}`);
      summaryLines.push(`  - Tags: \`${post.tags.join(', ')}\` | Series: \`${post.seriesTitle || 'none'}\``);
      continue;
    }

    const created = await publishToDevto(apiKey, post, !opts.draft);
    publishedNow += 1;
    console.log(`  [PUBLISHED] id=${created.id} url=${created.url}`);
    summaryLines.push(`- **Published** [${post.title}](${created.url}) (ID: \`${created.id}\`)`);
    summaryLines.push(`  - Canonical: ${post.canonicalUrl}`);
    summaryLines.push(`  - Tags: \`${post.tags.join(', ')}\` | Series: \`${post.seriesTitle || 'none'}\``);

    if (selected.length > 1) {
      await new Promise((r) => setTimeout(r, 3000));
    }
  }

  summaryLines.push('', `- Progress after run: **${syncedCount + publishedNow} / ${posts.length}**`);
  appendStepSummary(summaryLines);
}

main().catch((err) => {
  console.error(`[ERROR] ${err.message}`);
  process.exit(1);
});
