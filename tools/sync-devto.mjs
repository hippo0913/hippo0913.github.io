#!/usr/bin/env node
/**
 * Stateless, idempotent Dev.to publisher for Hippo's Tech Blog (source-{en,es,fr}/_posts).
 *
 * - Discovers posts under source-{lang}/_posts/ in deterministic series priority order.
 * - Deduplicates against live Dev.to articles via GET /api/articles/me/all (canonical_url + title).
 * - Converts Hexo/Butterfly syntax ({% note %}, {% mermaid %}, root-relative links/images) to Dev.to Markdown.
 * - Verifies canonical_url, cover image, and inline images return HTTP 200 before publishing.
 * - Requires zero npm dependencies (Node.js 22 built-in fetch & fs).
 *
 * Usage:
 *   node tools/sync-devto.mjs [--lang en|es|fr] --validate-all [--check-urls]
 *   node tools/sync-devto.mjs [--lang en|es|fr] --dry-run [--limit 1] [--slug <substr>]
 *   DEVTO_API_KEY=... node tools/sync-devto.mjs [--lang en|es|fr] [--limit 1] [--draft] [--slug <substr>]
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
  normalizeUrl as normUrl,
  parseFrontMatter,
  verifyPostLiveUrls as verifyPostLiveUrlsShared,
  walkMarkdown,
} from './lib/post-adapter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DEVTO_API = 'https://dev.to/api';
const USER_AGENT = 'hippo-blog-devto-sync/1.1 (+https://hippo0913.com/)';

function sanitizeMarkdownLinkText(raw) {
  return String(raw || '')
    .trim()
    .replace(/[\r\n]+/g, ' ')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]');
}

const LOCALE_CONFIG = {
  en: {
    code: 'en',
    label: 'English',
    postsDir: path.join(REPO_ROOT, 'source-en', '_posts'),
    baseUrl: `${SITE_ORIGIN}/en`,
    langTag: null,
    noteLabels: {
      info: 'Note',
      primary: 'Note',
      default: 'Note',
      success: 'Tip',
      tip: 'Tip',
      warning: 'Warning',
      danger: 'Caution',
    },
    mermaidNotice: (url) =>
      `> **Architecture / Flow Diagram** — View the interactive rendered diagram in the [original post on hippo0913.com](${url}).`,
    footer: (postUrl, title = '') => {
      const safeTitle = sanitizeMarkdownLinkText(title);
      const link = safeTitle
        ? `[${safeTitle}](${postUrl}) on Hippo's Tech Blog`
        : `[continuously updated original post on Hippo's Tech Blog](${postUrl})`;
      const prefix = safeTitle ? 'Read the continuously updated original post:' : 'Read the';
      return `\n\n---\n\n> ${prefix} ${link} (with full series navigation, troubleshooting cheatsheets, and multilingual editions).\n`;
    },
    seriesTitles: {
      'harness-engineering': 'Agent Harness Engineering Handbook',
      'ubuntu-gnome': 'Ubuntu Workstation Setup & Visual Unification',
      'antigravity-advanced': 'Google Antigravity (AGY) Production Engineering',
      antigravity: 'Google Antigravity (AGY) Deep Dive',
      'claude-code-advanced': 'Claude Code Production Engineering',
      'claude-code': 'Claude Code Complete Guide',
      other: null,
    },
  },
  es: {
    code: 'es',
    label: 'Spanish',
    postsDir: path.join(REPO_ROOT, 'source-es', '_posts'),
    baseUrl: `${SITE_ORIGIN}/es`,
    langTag: 'spanish',
    noteLabels: {
      info: 'Nota',
      primary: 'Nota',
      default: 'Nota',
      success: 'Consejo',
      tip: 'Consejo',
      warning: 'Advertencia',
      danger: 'Precaución',
    },
    mermaidNotice: (url) =>
      `> **Diagrama de arquitectura / flujo** — Consulta el diagrama interactivo renderizado en el [artículo original en hippo0913.com](${url}).`,
    footer: (postUrl, title = '') => {
      const safeTitle = sanitizeMarkdownLinkText(title);
      const link = safeTitle
        ? `[${safeTitle}](${postUrl}) en Hippo's Tech Blog`
        : `[artículo original actualizado en Hippo's Tech Blog](${postUrl})`;
      const prefix = safeTitle ? 'Lee el artículo original actualizado:' : 'Lee el';
      return `\n\n---\n\n> ${prefix} ${link} (con navegación completa de la serie, guías de resolución de problemas y ediciones multilingües).\n`;
    },
    seriesTitles: {
      'harness-engineering': 'Ingeniería de Agent Harness (Guía Práctica)',
      'ubuntu-gnome': 'Configuración y Unificación Visual de Ubuntu',
      'antigravity-advanced': 'Ingeniería en Producción con Google Antigravity (AGY)',
      antigravity: 'Guía Completa de Google Antigravity (AGY)',
      'claude-code-advanced': 'Ingeniería en Producción con Claude Code',
      'claude-code': 'Guía Completa de Claude Code',
      other: null,
    },
  },
  fr: {
    code: 'fr',
    label: 'French',
    postsDir: path.join(REPO_ROOT, 'source-fr', '_posts'),
    baseUrl: `${SITE_ORIGIN}/fr`,
    langTag: 'french',
    noteLabels: {
      info: 'Note',
      primary: 'Note',
      default: 'Note',
      success: 'Astuce',
      tip: 'Astuce',
      warning: 'Avertissement',
      danger: 'Attention',
    },
    mermaidNotice: (url) =>
      `> **Schéma d'architecture / flux** — Consultez le diagramme interactif rendu dans [l'article original sur hippo0913.com](${url}).`,
    footer: (postUrl, title = '') => {
      const safeTitle = sanitizeMarkdownLinkText(title);
      const link = safeTitle
        ? `[${safeTitle}](${postUrl}) sur Hippo's Tech Blog`
        : `[l'article original mis à jour sur Hippo's Tech Blog](${postUrl})`;
      const prefix = safeTitle ? "Retrouvez l'article original mis à jour :" : 'Retrouvez';
      return `\n\n---\n\n> ${prefix} ${link} (avec navigation complète de la série, fiches de dépannage et éditions multilingües).\n`;
    },
    seriesTitles: {
      'harness-engineering': "Ingénierie d'Agent Harness (Guide Pratique)",
      'ubuntu-gnome': 'Configuration et Unification Visuelle Ubuntu',
      'antigravity-advanced': 'Ingénierie en Production avec Google Antigravity (AGY)',
      antigravity: 'Guide Complet de Google Antigravity (AGY)',
      'claude-code-advanced': 'Ingénierie en Production avec Claude Code',
      'claude-code': 'Guide Complet de Claude Code',
      other: null,
    },
  },
};

const SERIES_META = {
  'harness-engineering': {
    priority: 0,
    defaultTags: ['ai', 'devops', 'automation', 'productivity'],
  },
  'ubuntu-gnome': {
    priority: 1,
    defaultTags: ['ubuntu', 'linux', 'productivity', 'dotfiles'],
  },
  'antigravity-advanced': {
    priority: 2,
    defaultTags: ['ai', 'gemini', 'devops', 'productivity'],
  },
  antigravity: {
    priority: 3,
    defaultTags: ['ai', 'gemini', 'productivity', 'devtools'],
  },
  'claude-code-advanced': {
    priority: 4,
    defaultTags: ['ai', 'claudecode', 'devops', 'productivity'],
  },
  'claude-code': {
    priority: 5,
    defaultTags: ['ai', 'claudecode', 'programming', 'productivity'],
  },
  other: {
    priority: 6,
    defaultTags: ['programming', 'devtools', 'productivity'],
  },
};

const TAG_MAP = {
  'claude code': 'claudecode',
  antigravity: 'antigravity',
  gemini: 'gemini',
  engineering: 'devops',
  'ingeniería práctica': 'devops',
  'ingénierie': 'devops',
  workflow: 'productivity',
  'flujo de trabajo e introducción': 'productivity',
  'workflow et prise en main': 'productivity',
  mcp: 'mcp',
  'mcp e integración de herramientas': 'mcp',
  "mcp et intégration d'outils": 'mcp',
  linux: 'linux',
  'entorno linux': 'linux',
  'environnement linux': 'linux',
  ubuntu: 'ubuntu',
  hooks: 'automation',
  'hooks y automatización': 'automation',
  'hooks et automatisation': 'automation',
  'context & rules': 'ai',
  'contexto y reglas': 'ai',
  'contexte et règles': 'ai',
  'skills & plugins': 'devtools',
  'skills y plugins': 'devtools',
  'skills et plugins': 'devtools',
  'multi-agent': 'ai',
  'orquestación multiagente': 'ai',
  'orchestration multi-agents': 'ai',
};

function parseArgs(argv) {
  const opts = {
    lang: 'en',
    dryRun: false,
    validateAll: false,
    draft: false,
    checkUrls: true,
    limit: 1,
    slug: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--lang' && argv[i + 1]) opts.lang = argv[++i].trim().toLowerCase();
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--validate-all') opts.validateAll = true;
    else if (a === '--draft') opts.draft = true;
    else if (a === '--no-check-urls') opts.checkUrls = false;
    else if (a === '--check-urls') opts.checkUrls = true;
    else if (a === '--limit' && argv[i + 1]) opts.limit = Math.max(1, parseInt(argv[++i], 10) || 1);
    else if (a === '--slug' && argv[i + 1]) opts.slug = argv[++i].trim();
    else throw new Error(`Unknown argument: ${a}`);
  }
  if (!LOCALE_CONFIG[opts.lang]) {
    throw new Error(`Unsupported --lang "${opts.lang}" (expected one of: ${Object.keys(LOCALE_CONFIG).join(', ')})`);
  }
  return opts;
}

function loadApiKey() {
  return loadSecretFromEnvOrFile('DEVTO_API_KEY');
}

export function fitDevtoTitle(rawTitle, maxLen = 128) {
  const clean = String(rawTitle || '').trim();
  if (clean.length <= maxLen) return clean;
  // Prefer keeping the main clause before colon if still descriptive
  const colonIdx = clean.indexOf(':');
  if (colonIdx > 28 && colonIdx <= maxLen) {
    const prefix = clean.slice(0, colonIdx).trim();
    if (prefix.length >= 28 && prefix.length <= maxLen) return prefix;
  }
  // Word-boundary trim with ellipsis
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const base = lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  return `${base.replace(/[\s,:;—–-]+$/, '')}…`;
}

function buildDevtoTags(fmTags, seriesKey, locale) {
  const tags = [];
  const add = (raw) => {
    const key = String(raw || '').trim().toLowerCase();
    const mapped =
      TAG_MAP[key] ||
      key
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '');
    if (!mapped || mapped.length > 30) return;
    if (!tags.includes(mapped) && tags.length < 4) tags.push(mapped);
  };

  if (locale.langTag) add(locale.langTag);
  if (seriesKey === 'ubuntu-gnome') add('ubuntu');
  for (const t of fmTags || []) add(String(t));
  for (const fallback of SERIES_META[seriesKey].defaultTags) add(fallback);
  return tags.slice(0, 4);
}

export function convertBodyForDevto(rawBody, canonicalUrl, locale, opts = {}) {
  let text = rawBody.replace(/\r\n/g, '\n');

  // 1. Strip Hexo excerpt divider
  text = text.replace(/^\s*<!--\s*more\s*-->\s*$/gm, '');

  // 2. Convert {% note <type> %}...{% endnote %} to Markdown blockquotes
  text = text.replace(/\{%\s*note(?:\s+([^%]+))?\s*%\}([\s\S]*?)\{%\s*endnote\s*%\}/g, (_m, rawType, inner) => {
    const typeKey = (rawType || 'info').trim().split(/\s+/)[0].toLowerCase();
    const label = locale.noteLabels[typeKey] || locale.noteLabels.info;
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

  const campaign = opts.slug || deriveSlugFromUrl(canonicalUrl);
  const trackedUrl = buildTrackedUrl(canonicalUrl, { source: 'devto', medium: 'syndication', campaign });

  // 3. Convert {% mermaid %}...{% endmermaid %} to fenced mermaid + interactive link
  text = text.replace(/\{%\s*mermaid[^%]*%\}([\s\S]*?)\{%\s*endmermaid\s*%\}/g, (_m, inner) => {
    const code = inner.trim();
    return [
      '',
      locale.mermaidNotice(trackedUrl),
      '',
      '```mermaid',
      code,
      '```',
      '',
    ].join('\n');
  });

  // 4. Rewrite root-relative /<locale>/ and /img/ links outside fenced code blocks
  const parts = text.split(/(```[\s\S]*?```)/g);
  const relLinkRe = new RegExp(`(\\]\\()\\/(${locale.code}|en|es|fr|ja|ko|ru|zh-tw|img)\\/`, 'g');
  const htmlAttrRe = new RegExp(`((?:src|href)=["'])\\/(${locale.code}|en|es|fr|ja|ko|ru|zh-tw|img)\\/`, 'g');
  for (let i = 0; i < parts.length; i += 2) {
    let seg = parts[i];
    seg = seg.replace(relLinkRe, `$1${SITE_ORIGIN}/$2/`);
    seg = seg.replace(htmlAttrRe, `$1${SITE_ORIGIN}/$2/`);
    parts[i] = seg;
  }
  text = parts.join('');

  // 5. Collapse excessive blank lines and append attribution + Value-Ladder footer
  text = text.replace(/\n{3,}/g, '\n\n').trim();
  const kitNote = buildCompanionKitNote({
    seriesKey: opts.seriesKey,
    relPath: opts.relPath,
    locale: locale.code || 'en',
    source: 'devto',
    campaign,
  });
  const baseFooter = locale.footer(trackedUrl, opts.title || '');
  const footer = kitNote ? `${baseFooter.trimEnd()}\n>\n> ${kitNote}\n` : baseFooter;
  return text + footer;
}

function loadAllPosts(locale) {
  const files = walkMarkdown(locale.postsDir);
  const posts = [];
  for (const filePath of files) {
    const relPath = path.relative(locale.postsDir, filePath).replace(/\\/g, '/');
    const relNoExt = relPath.slice(0, -3);
    const raw = fs.readFileSync(filePath, 'utf8');
    const { fm, body } = parseFrontMatter(raw, relPath);

    const dateStr = String(fm.date || '');
    const dm = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!dm) throw new Error(`Invalid or missing date in ${relPath}: ${dateStr}`);

    const canonicalUrl = `${locale.baseUrl}/${dm[1]}/${dm[2]}/${dm[3]}/${relNoExt}/`;
    const coverPath = String(fm.cover || '').trim();
    const coverUrl = coverPath.startsWith('http')
      ? coverPath
      : coverPath.startsWith('/')
        ? `${SITE_ORIGIN}${coverPath}`
        : '';

    const { seriesKey, order } = classifyPost(relPath);
    const seriesTitle = locale.seriesTitles[seriesKey] ?? null;
    const rawTitle = String(fm.title || '').trim();
    const title = fitDevtoTitle(rawTitle, 128);
    const description = String(fm.description || '').trim().slice(0, 160);
    const tags = buildDevtoTags(fm.tags, seriesKey, locale);
    const slug = path.basename(relNoExt);
    const bodyMarkdown = convertBodyForDevto(body, canonicalUrl, locale, {
      title: rawTitle || title,
      slug,
      seriesKey,
      relPath,
    });
    const inlineImages = extractInlineImageUrls(bodyMarkdown);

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

export function validatePost(post, locale) {
  const errors = [];
  if (!post.title) errors.push('missing title');
  if (post.title.length > 128) errors.push(`title too long (${post.title.length} > 128)`);
  if (!post.canonicalUrl.startsWith(`${locale.baseUrl}/`)) errors.push(`invalid canonicalUrl: ${post.canonicalUrl}`);
  if (!post.coverUrl.startsWith('https://')) errors.push(`missing/invalid coverUrl: ${post.coverUrl}`);
  if (post.tags.length < 1 || post.tags.length > 4) errors.push(`invalid tag count: ${post.tags.length}`);
  if (locale.langTag && !post.tags.includes(locale.langTag)) {
    errors.push(`missing required language tag: ${locale.langTag}`);
  }
  for (const t of post.tags) {
    if (!/^[a-z0-9]{1,30}$/.test(t)) errors.push(`invalid Dev.to tag: ${t}`);
  }

  // Strip fenced code blocks and inline code, then check for residual Hexo tags or relative links
  const prose = post.bodyMarkdown
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]+`/g, '');
  if (/\{%/.test(prose)) errors.push('residual {% Hexo/Liquid tag in prose');
  if (/<!--\s*more\s*-->/.test(prose)) errors.push('residual <!-- more -->');
  if (/\]\(\/(?:en|es|fr|ja|ko|ru|zh-tw|img)\//.test(prose)) errors.push('unrewritten root-relative locale or /img/ link');
  if (/hippo0913\.github\.io/.test(prose)) errors.push('legacy hippo0913.github.io domain found');
  return errors;
}

async function verifyPostLiveUrls(post) {
  return verifyPostLiveUrlsShared(post, USER_AGENT);
}

async function fetchExistingDevtoArticles(apiKey) {
  const all = [];
  let page = 1;
  while (page <= 50) {
    const res = await fetch(`${DEVTO_API}/articles/me/all?per_page=1000&page=${page}`, {
      headers: {
        'api-key': apiKey,
        Accept: 'application/vnd.forem.api-v1+json',
        'User-Agent': USER_AGENT,
      },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Dev.to GET /articles/me/all failed (${res.status}): ${text.slice(0, 300)}`);
    }
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    all.push(...batch);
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

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const locale = LOCALE_CONFIG[opts.lang];
  const posts = loadAllPosts(locale);
  console.log(`Loaded ${posts.length} ${locale.label} posts from source-${locale.code}/_posts/`);

  if (opts.validateAll) {
    let failed = 0;
    for (const post of posts) {
      const errs = validatePost(post, locale);
      if (errs.length > 0) {
        failed += 1;
        console.error(`[FAIL] ${post.relPath}: ${errs.join('; ')}`);
      }
    }
    console.log(`Static validation (${locale.code}) complete: ${posts.length - failed}/${posts.length} passed.`);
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
  console.log(`Dev.to live articles (all locales): ${existing.length} | Matched in ${locale.code}: ${syncedCount}/${posts.length} | Pending candidates: ${pending.length}`);

  if (pending.length === 0) {
    console.log('Nothing pending to publish.');
    appendStepSummary([
      `### Dev.to Sync Summary (${locale.label})`,
      `- Synced: **${syncedCount} / ${posts.length}**`,
      `- Action: No pending ${locale.label} posts to publish.`,
    ]);
    return;
  }

  const selected = pending.slice(0, opts.limit);
  const summaryLines = [
    `### Dev.to Sync Summary (${locale.label})`,
    `- Mode: \`${opts.dryRun ? 'dry-run' : opts.draft ? 'draft' : 'publish'}\``,
    `- Progress before run: **${syncedCount} / ${posts.length}**`,
    '',
  ];

  let publishedNow = 0;
  for (const post of selected) {
    const errs = validatePost(post, locale);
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

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  main().catch((err) => {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  });
}

export { LOCALE_CONFIG, buildDevtoTags };
