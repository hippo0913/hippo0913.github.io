#!/usr/bin/env node
/**
 * Stateless, idempotent CNBlogs (博客园) MetaWeblog XML-RPC publisher
 * for Hippo's Tech Blog (source/_posts).
 *
 * - Discovers all Simplified Chinese posts under source/_posts/ in deterministic priority order.
 * - Deduplicates against live CNBlogs posts via metaWeblog.getRecentPosts
 *   (matches canonical blog URL in body or normalized title).
 * - Converts Hexo/Butterfly syntax ({% note %}, {% mermaid %}, root-relative links/images)
 *   to CNBlogs-native Markdown (published with `[Markdown]` category).
 * - Verifies original blog URL, cover image, and inline images return HTTP 200 before publishing.
 * - Zero npm dependencies (Node.js 22 built-in fetch & fs).
 *
 * Usage:
 *   node tools/sync-cnblogs.mjs --validate-all
 *   node tools/sync-cnblogs.mjs --dry-run [--limit 1] [--slug <substr>]
 *   CNBLOGS_TOKEN=... node tools/sync-cnblogs.mjs [--limit 1] [--draft] [--slug <substr>]
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const ZH_POSTS_DIR = path.join(REPO_ROOT, 'source', '_posts');
const SITE_ORIGIN = 'https://hippo0913.com';
const DEFAULT_METAWEBLOG_URL = 'https://rpc.cnblogs.com/metaweblog/hippo0913';
const DEFAULT_USERNAME = 'hippo0913';
const USER_AGENT = 'hippo-blog-cnblogs-sync/1.0 (+https://hippo0913.com/)';

const FLAGSHIP_PRIORITY_SLUGS = [
  '13-ide-editor-extensions-and-browser-automation',
  '01-antigravity-overview-and-architecture',
  '02-agy-cli-daily-workflow',
  '01-harness-architecture-and-setup-handbook',
  'antigravity-vs-claude-code-selection-and-coexistence',
  'antigravity-faq-install-fork-browser-troubleshooting',
  'claude-code-faq-troubleshooting-cheatsheet',
  'dual-agent-ssot-agents-md-skills-mcp-architecture',
  '05-vim9-vimplus-frosted-glass-and-performance',
  'claude-code-harness-engineering',
  'what-is-rag',
];

const SERIES_META = {
  'harness-engineering': { priority: 0, defaultTags: ['AI Agent', 'Harness', 'Claude Code', '工程实践'] },
  'ubuntu-gnome': { priority: 1, defaultTags: ['Ubuntu', 'Linux', 'GNOME', '开发环境'] },
  'antigravity-advanced': { priority: 2, defaultTags: ['Antigravity', 'AI Agent', 'MCP', '工程实践'] },
  antigravity: { priority: 3, defaultTags: ['Antigravity', 'Gemini', 'AI Agent', 'CLI'] },
  'claude-code-advanced': { priority: 4, defaultTags: ['Claude Code', 'AI Agent', '工程实践'] },
  'claude-code': { priority: 5, defaultTags: ['Claude Code', 'AI Agent', 'CLI'] },
  other: { priority: 6, defaultTags: ['技术笔记', 'AI', 'Linux'] },
};

const NOTE_LABEL = {
  info: '提示',
  primary: '说明',
  default: '说明',
  success: '要点',
  tip: '技巧',
  warning: '注意',
  danger: '警告',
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

function loadEnvValue(key, fallback = '') {
  if (process.env[key] && process.env[key].trim()) {
    return process.env[key].trim();
  }
  const secretsPath = path.join(os.homedir(), '.env.secrets');
  if (fs.existsSync(secretsPath)) {
    const lines = fs.readFileSync(secretsPath, 'utf8').split(/\r?\n/);
    const re = new RegExp(`^(?:export\\s+)?${key}=(.*)$`);
    for (const line of lines) {
      const m = line.trim().match(re);
      if (m) {
        let val = m[1].trim();
        if (val.length >= 2 && val[0] === val[val.length - 1] && (val[0] === '"' || val[0] === "'")) {
          val = val.slice(1, -1);
        }
        if (val) return val;
      }
    }
  }
  return fallback;
}

function unquoteYaml(val) {
  const s = val.trim();
  if (s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"') {
    try { return JSON.parse(s); } catch { return s.slice(1, -1); }
  }
  if (s.length >= 2 && s[0] === "'" && s[s.length - 1] === "'") {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  return s;
}

function parseFrontMatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) throw new Error('Missing YAML front matter');
  const yamlBlock = m[1];
  const body = m[2];
  const data = {};
  const lines = yamlBlock.split(/\r?\n/);
  let currentListKey = null;
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const listItem = line.match(/^\s+-\s+(.*)$/);
    if (listItem && currentListKey) {
      data[currentListKey].push(unquoteYaml(listItem[1]));
      continue;
    }
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    const rest = kv[2].trim();
    if (rest === '') {
      data[key] = [];
      currentListKey = key;
    } else if (rest.startsWith('[') && rest.endsWith(']')) {
      data[key] = rest
        .slice(1, -1)
        .split(',')
        .map((x) => unquoteYaml(x))
        .filter(Boolean);
      currentListKey = null;
    } else {
      data[key] = unquoteYaml(rest);
      currentListKey = null;
    }
  }
  return { data, body };
}

function walkMarkdownFiles(dir, baseDir = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkMarkdownFiles(full, baseDir));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      results.push({
        fullPath: full,
        relPath: path.relative(baseDir, full).replace(/\\/g, '/'),
      });
    }
  }
  return results;
}

function computeCanonicalUrl(dateStr, relPath) {
  const dm = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!dm) throw new Error(`Invalid date in front matter: ${dateStr}`);
  const [, yyyy, mm, dd] = dm;
  const slugPath = relPath.replace(/\.md$/, '');
  return `${SITE_ORIGIN}/${yyyy}/${mm}/${dd}/${slugPath}/`;
}

function normalizeUrl(u) {
  return String(u || '').trim().split(/[?#]/)[0].replace(/\/+$/, '').toLowerCase();
}

function normalizeTitle(t) {
  return String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXml(str) {
  return String(str ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function resolveInlineImageUrl(imgPath) {
  const trimmed = imgPath.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (!trimmed.startsWith('/img/')) {
    return trimmed.startsWith('/') ? `${SITE_ORIGIN}${trimmed}` : trimmed;
  }
  return `${SITE_ORIGIN}${trimmed}`;
}

function transformLineOutsideInlineCode(line, fn) {
  const parts = line.split(/(`[^`]*`)/g);
  for (let i = 0; i < parts.length; i += 2) {
    parts[i] = fn(parts[i]);
  }
  return parts.join('');
}

function convertMarkdownForCnblogs(rawBody, { title, canonicalUrl, cover }) {
  const lines = rawBody.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  const inlineImageUrls = new Set();

  let inFence = false;
  let fenceMarker = '';
  let inMermaid = false;
  let mermaidLines = [];
  let inNote = false;
  let noteLabel = '提示';
  let noteLines = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!inMermaid && !inNote) {
      const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);
      if (fenceMatch) {
        if (!inFence) {
          inFence = true;
          fenceMarker = fenceMatch[1][0];
        } else if (trimmed.startsWith(fenceMarker.repeat(3)) && trimmed.replace(new RegExp(fenceMarker, 'g'), '').trim() === '') {
          inFence = false;
          fenceMarker = '';
        }
        out.push(rawLine);
        continue;
      }
      if (inFence) {
        out.push(rawLine);
        continue;
      }
    }

    if (trimmed === '<!-- more -->') continue;

    if (!inNote && /^\{%\s*mermaid\b[^%]*%\}$/.test(trimmed)) {
      inMermaid = true;
      mermaidLines = [];
      continue;
    }
    if (inMermaid) {
      if (/^\{%\s*endmermaid\s*%\}$/.test(trimmed)) {
        out.push('```mermaid');
        out.push(...mermaidLines);
        out.push('```');
        inMermaid = false;
        mermaidLines = [];
      } else {
        mermaidLines.push(rawLine);
      }
      continue;
    }

    const noteStart = trimmed.match(/^\{%\s*note\s+([a-zA-Z0-9_-]+)?[^%]*%\}$/);
    if (noteStart && !inNote) {
      inNote = true;
      noteLabel = NOTE_LABEL[(noteStart[1] || 'info').toLowerCase()] || '提示';
      noteLines = [];
      continue;
    }
    if (inNote) {
      if (/^\{%\s*endnote\s*%\}$/.test(trimmed)) {
        const cleaned = noteLines.map((l) => rewriteLinksAndImages(l, inlineImageUrls));
        out.push(`> **${noteLabel}**`);
        for (const nl of cleaned) {
          out.push(nl.trim() ? `> ${nl}` : '>');
        }
        out.push('');
        inNote = false;
        noteLines = [];
      } else {
        noteLines.push(rawLine);
      }
      continue;
    }

    out.push(rewriteLinksAndImages(rawLine, inlineImageUrls));
  }

  if (inMermaid) throw new Error('Unclosed {% mermaid %} block');
  if (inNote) throw new Error('Unclosed {% note %} block');
  if (inFence) throw new Error('Unclosed fenced code block');

  const bodyCore = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();

  const headerLines = [];
  let coverUrl = null;
  if (cover && cover.trim()) {
    coverUrl = resolveInlineImageUrl(cover.trim());
    headerLines.push(`![${title}](${coverUrl})`, '');
  }
  const trackedUrl = `${canonicalUrl}?utm_source=cnblogs&utm_medium=syndication`;
  const trackedHomeUrl = `${SITE_ORIGIN}/?utm_source=cnblogs&utm_medium=syndication`;

  headerLines.push(
    `> 本文首发于 [小河马的博客](${trackedUrl})，完整系列目录与 8 语种版本请访问主站。`,
    '',
  );

  const footer = [
    '',
    '---',
    '',
    `> **持续更新版原文与完整目录**：[${title}](${trackedUrl})`,
    `> 主站持续维护本系列完整脚本配置、高频排坑速查与 8 语种对照，直达入口：[小河马的博客 · 专题导航](${trackedHomeUrl})。`,
    '',
  ].join('\n');

  const finalBody = `${headerLines.join('\n')}${bodyCore}${footer}`;

  const prose = finalBody
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]+`/g, '');

  const leftoverHexo = prose.match(/\{%\s*(?:note|endnote|mermaid|endmermaid)\b/);
  if (leftoverHexo) throw new Error(`Leftover Hexo tag found: ${leftoverHexo[0]}`);

  const leftoverRelLink = prose.match(/\]\(\/(?:20\d{2}|img|categories|tags|about|archives)\//);
  if (leftoverRelLink) throw new Error(`Leftover root-relative link found: ${leftoverRelLink[0]}`);

  return {
    bodyMarkdown: finalBody,
    coverUrl,
    inlineImageUrls: [...inlineImageUrls],
  };
}

function rewriteLinksAndImages(line, inlineImageUrls) {
  return transformLineOutsideInlineCode(line, (segment) => {
    let s = segment.replace(/(!\[[^\]]*\]\()(\/img\/[^)\s]+)(\))/g, (_, pre, imgPath, post) => {
      const resolved = resolveInlineImageUrl(imgPath);
      inlineImageUrls.add(resolved);
      return `${pre}${resolved}${post}`;
    });
    s = s.replace(/(\]\()(\/img\/[^)\s]+)(\))/g, (_, pre, imgPath, post) => {
      const resolved = resolveInlineImageUrl(imgPath);
      inlineImageUrls.add(resolved);
      return `${pre}${resolved}${post}`;
    });
    s = s.replace(/(\]\()(\/(?:20\d{2}\/[^)\s]*|categories\/[^)\s]*|tags\/[^)\s]*|about\/?|archives\/?|claude-code-resources\/?))(\))/g, (_, pre, p, post) => {
      return `${pre}${SITE_ORIGIN}${p}${post}`;
    });
    return s;
  });
}

function buildKeywords(frontMatter, seriesKey) {
  const seen = new Set();
  const tags = [];
  const add = (t) => {
    const clean = String(t || '').trim();
    if (!clean) return;
    const k = clean.toLowerCase();
    if (seen.has(k) || tags.length >= 6) return;
    seen.add(k);
    tags.push(clean);
  };
  for (const t of Array.isArray(frontMatter.tags) ? frontMatter.tags : []) add(t);
  for (const t of (SERIES_META[seriesKey] || SERIES_META.other).defaultTags) add(t);
  return tags.join(',');
}

function loadAllPosts() {
  const files = walkMarkdownFiles(ZH_POSTS_DIR);
  const posts = [];
  for (const { fullPath, relPath } of files) {
    const raw = fs.readFileSync(fullPath, 'utf8');
    const { data, body } = parseFrontMatter(raw);
    if (!data.title) throw new Error(`Missing title in ${relPath}`);
    const canonicalUrl = computeCanonicalUrl(data.date, relPath);
    const seriesKey = data.series && SERIES_META[data.series] ? data.series : 'other';
    const slug = path.basename(relPath, '.md');
    const flagshipIdx = FLAGSHIP_PRIORITY_SLUGS.indexOf(slug);
    const seriesPriority = flagshipIdx !== -1 ? -1 : (SERIES_META[seriesKey] || SERIES_META.other).priority;
    const seriesIndex = flagshipIdx !== -1
      ? flagshipIdx
      : Number.isFinite(Number(data.series_index)) ? Number(data.series_index) : 9999;
    const converted = convertMarkdownForCnblogs(body, {
      title: data.title,
      canonicalUrl,
      cover: data.cover,
    });
    posts.push({
      relPath,
      slug: path.basename(relPath, '.md'),
      title: data.title,
      description: String(data.description || '').trim(),
      date: String(data.date || ''),
      seriesKey,
      seriesPriority,
      seriesIndex,
      canonicalUrl,
      keywords: buildKeywords(data, seriesKey),
      coverUrl: converted.coverUrl,
      inlineImageUrls: converted.inlineImageUrls,
      bodyMarkdown: converted.bodyMarkdown,
    });
  }

  posts.sort((a, b) => {
    if (a.seriesPriority !== b.seriesPriority) return a.seriesPriority - b.seriesPriority;
    if (a.seriesIndex !== b.seriesIndex) return a.seriesIndex - b.seriesIndex;
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return a.relPath.localeCompare(b.relPath);
  });
  return posts;
}

async function xmlRpcCall(endpoint, methodName, paramsXml) {
  const payload = `<?xml version="1.0" encoding="utf-8"?>
<methodCall>
  <methodName>${escapeXml(methodName)}</methodName>
  <params>
    ${paramsXml}
  </params>
</methodCall>`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/xml; charset=utf-8',
      'User-Agent': USER_AGENT,
    },
    body: payload,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`MetaWeblog ${methodName} HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  const faultMatch = text.match(/<name>faultString<\/name>\s*<value>\s*(?:<string>)?([\s\S]*?)(?:<\/string>)?\s*<\/value>/i);
  if (faultMatch) {
    throw new Error(`MetaWeblog ${methodName} fault: ${unescapeXml(faultMatch[1]).trim()}`);
  }
  return text;
}

async function getBlogId(endpoint, username, token) {
  const xml = await xmlRpcCall(
    endpoint,
    'blogger.getUsersBlogs',
    `<param><value><string>hippo</string></value></param>
     <param><value><string>${escapeXml(username)}</string></value></param>
     <param><value><string>${escapeXml(token)}</string></value></param>`
  );
  const m = xml.match(/<name>blogid<\/name>\s*<value>\s*(?:<string>)?([^<]+)(?:<\/string>)?\s*<\/value>/i);
  if (!m) throw new Error(`Unable to parse blogid from blogger.getUsersBlogs response`);
  return unescapeXml(m[1]).trim();
}

async function fetchRecentPosts(endpoint, blogId, username, token, count = 200) {
  const xml = await xmlRpcCall(
    endpoint,
    'metaWeblog.getRecentPosts',
    `<param><value><string>${escapeXml(blogId)}</string></value></param>
     <param><value><string>${escapeXml(username)}</string></value></param>
     <param><value><string>${escapeXml(token)}</string></value></param>
     <param><value><int>${count}</int></value></param>`
  );
  const posts = [];
  const structMatches = xml.matchAll(/<struct>([\s\S]*?)<\/struct>/gi);
  for (const sm of structMatches) {
    const block = sm[1];
    const readField = (name) => {
      const re = new RegExp(`<name>${name}</name>\\s*<value>\\s*(?:<string>|<i4>|<int>)?([\\s\\S]*?)(?:</string>|</i4>|</int>)?\\s*</value>`, 'i');
      const m = block.match(re);
      return m ? unescapeXml(m[1]).trim() : '';
    };
    const title = readField('title');
    const description = readField('description');
    const postid = readField('postid');
    const link = readField('link') || readField('permaLink');
    if (title || postid) {
      posts.push({ title, description, postid, link });
    }
  }
  return posts;
}

async function publishPost(endpoint, blogId, username, token, post, isDraft) {
  const categoriesXml = `<member>
    <name>categories</name>
    <value><array><data>
      <value><string>[Markdown]</string></value>
    </data></array></value>
  </member>`;

  const structXml = `<struct>
    <member><name>title</name><value><string>${escapeXml(post.title)}</string></value></member>
    <member><name>description</name><value><string>${escapeXml(post.bodyMarkdown)}</string></value></member>
    <member><name>mt_excerpt</name><value><string>${escapeXml(post.description)}</string></value></member>
    <member><name>mt_keywords</name><value><string>${escapeXml(post.keywords)}</string></value></member>
    ${categoriesXml}
  </struct>`;

  const xml = await xmlRpcCall(
    endpoint,
    'metaWeblog.newPost',
    `<param><value><string>${escapeXml(blogId)}</string></value></param>
     <param><value><string>${escapeXml(username)}</string></value></param>
     <param><value><string>${escapeXml(token)}</string></value></param>
     <param><value>${structXml}</value></param>
     <param><value><boolean>${isDraft ? 0 : 1}</boolean></value></param>`
  );
  const idMatch = xml.match(/<params>\s*<param>\s*<value>\s*(?:<string>|<int>|<i4>)?([^<]+)(?:<\/string>|<\/int>|<\/i4>)?\s*<\/value>/i);
  const postId = idMatch ? unescapeXml(idMatch[1]).trim() : '';
  const url = postId ? `https://www.cnblogs.com/${username}/p/${postId}.html` : `https://www.cnblogs.com/${username}/`;
  return { postId, url };
}

async function verifyUrlOk(url) {
  let res = await fetch(url, { method: 'HEAD', headers: { 'User-Agent': USER_AGENT }, redirect: 'follow' });
  if (res.status === 405 || res.status === 501) {
    res = await fetch(url, { method: 'GET', headers: { 'User-Agent': USER_AGENT }, redirect: 'follow' });
  }
  if (!res.ok) throw new Error(`Asset/URL check failed (${res.status}): ${url}`);
}

async function verifyPostAssets(post) {
  const urls = [post.canonicalUrl];
  if (post.coverUrl) urls.push(post.coverUrl);
  for (const u of post.inlineImageUrls) urls.push(u);
  const unique = [...new Set(urls)];
  for (const u of unique) {
    await verifyUrlOk(u);
  }
  return unique.length;
}

function writeJobSummary(lines) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  fs.appendFileSync(summaryPath, lines.join('\n') + '\n', 'utf8');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const posts = loadAllPosts();
  console.log(`Loaded ${posts.length} Chinese posts from source/_posts/`);

  if (opts.validateAll) {
    const seenCanonical = new Set();
    for (const p of posts) {
      if (seenCanonical.has(p.canonicalUrl)) throw new Error(`Duplicate canonical URL: ${p.canonicalUrl}`);
      seenCanonical.add(p.canonicalUrl);
      if (!p.bodyMarkdown || p.bodyMarkdown.length < 100) throw new Error(`Body too short: ${p.relPath}`);
    }
    console.log(`Static validation complete: ${posts.length}/${posts.length} passed.`);
    return;
  }

  const endpoint = loadEnvValue('CNBLOGS_METAWEBLOG_URL', DEFAULT_METAWEBLOG_URL);
  const username = loadEnvValue('CNBLOGS_USERNAME', DEFAULT_USERNAME);
  const token = loadEnvValue('CNBLOGS_TOKEN', '');
  if (!token) {
    throw new Error('Missing CNBLOGS_TOKEN (set env var or ~/.env.secrets)');
  }

  const blogId = await getBlogId(endpoint, username, token);
  const remotePosts = await fetchRecentPosts(endpoint, blogId, username, token, 200);
  const existingTitles = new Set();
  const existingCanonicals = new Set();

  const extractOwnCanonicalUrls = (body) => {
    const out = [];
    const text = String(body || '');
    // 1. Prefer URLs explicitly tagged with utm_source=cnblogs (only attached to the post's own canonical link)
    const utmMatches = text.match(/https:\/\/hippo0913\.com\/\d{4}\/\d{2}\/\d{2}\/[^\s)"'>]*utm_source=cnblogs[^\s)"'>]*/g) || [];
    if (utmMatches.length > 0) {
      for (const u of utmMatches) out.push(normalizeUrl(u));
      return out;
    }
    // 2. Fallback for legacy posts without UTM: check only attribution header/footer regions, never body cross-links
    const regions = [text.slice(0, 400)];
    const lastHr = text.lastIndexOf('\n---');
    if (lastHr !== -1) regions.push(text.slice(lastHr));
    for (const seg of regions) {
      const matches = seg.match(/https:\/\/hippo0913\.com\/\d{4}\/\d{2}\/\d{2}\/[^\s)"'>]+/g) || [];
      for (const u of matches) out.push(normalizeUrl(u));
    }
    return out;
  };

  for (const rp of remotePosts) {
    if (rp.title) existingTitles.add(normalizeTitle(rp.title));
    if (rp.description) {
      for (const u of extractOwnCanonicalUrls(rp.description)) existingCanonicals.add(u);
    }
  }

  const synced = [];
  const pending = [];
  for (const p of posts) {
    if (existingCanonicals.has(normalizeUrl(p.canonicalUrl)) || existingTitles.has(normalizeTitle(p.title))) {
      synced.push(p);
    } else {
      pending.push(p);
    }
  }

  let candidates = pending;
  if (opts.slug) {
    const needle = opts.slug.toLowerCase();
    candidates = pending.filter(
      (p) => p.relPath.toLowerCase().includes(needle) || p.slug.toLowerCase().includes(needle)
    );
  }

  console.log(
    `CNBlogs live posts: ${remotePosts.length} (blogId=${blogId}) | Matched in repo: ${synced.length}/${posts.length} | Pending candidates: ${candidates.length}`
  );

  if (candidates.length === 0) {
    console.log('All matching posts are already synced to CNBlogs. Nothing to do.');
    writeJobSummary([
      '### CNBlogs Sync Summary',
      `- Synced: **${synced.length}/${posts.length}**`,
      '- Published this run: **0** (queue complete)',
    ]);
    return;
  }

  const batch = candidates.slice(0, opts.limit);
  const summaryLines = [
    '### CNBlogs Sync Summary',
    `- Mode: **${opts.dryRun ? 'dry-run' : opts.draft ? 'draft' : 'publish'}**`,
    `- Progress before run: **${synced.length}/${posts.length}**`,
    '',
  ];

  for (const post of batch) {
    console.log(`\nPreparing: ${post.relPath}`);
    console.log(`  Title: ${post.title}`);
    console.log(`  Canonical: ${post.canonicalUrl}`);
    console.log(`  Keywords: ${post.keywords}`);

    if (opts.checkUrls) {
      const checked = await verifyPostAssets(post);
      console.log(`  Verified ${checked} live URL(s) returned HTTP 200.`);
    }

    if (opts.dryRun) {
      console.log('  [DRY-RUN] Skipping metaWeblog.newPost.');
      summaryLines.push(`- [DRY-RUN] \`${post.slug}\` — ${post.title}`);
      continue;
    }

    const res = await publishPost(endpoint, blogId, username, token, post, opts.draft);
    console.log(`  [PUBLISHED] postId=${res.postId} url=${res.url}`);
    summaryLines.push(`- [${opts.draft ? 'DRAFT' : 'PUBLISHED'}] [${post.title}](${res.url}) (\`${post.slug}\`)`);
  }

  writeJobSummary(summaryLines);
}

main().catch((err) => {
  console.error(`\n[ERROR] ${err.message}`);
  process.exit(1);
});
