/**
 * Zero-dependency pure generator for multi-platform short-form social drafts
 * (Xiaohongshu, X/Twitter Thread, Reddit self-contained write-up, Zhihu Q&A).
 *
 * Parses Hexo Chinese Markdown posts (frontmatter, conclusions, key commands,
 * code snippets, Markdown tables, companion OSS kit) and produces community-native
 * drafts free of AI clichés, hard-sell templates, residual Hexo tags, and leaks.
 */

import path from 'node:path';
import { SITE_ORIGIN } from './locales.mjs';
import {
  buildTrackedUrl,
  classifyPost,
  parseFrontMatter,
  resolveCompanionKit,
} from './post-adapter.mjs';

export const X_MAX_WEIGHTED_CHARS = 280;
export const X_URL_WEIGHT = 23;

export const AI_CLICHE_PATTERNS = [
  /在当今快速发展的/,
  /随着.{0,16}(?:技术|时代|大模型|AI|人工智能)的(?:不断|飞速|快速)?(?:发展|演进|崛起|普及)/,
  /在现代软件(?:开发|工程)领域/,
  /赋能/,
  /重塑/,
  /颠覆性/,
  /划时代/,
  /终极指南/,
  /无缝集成/,
  /不可或缺的基石/,
  /总而言之/,
  /综上所述/,
  /值得注意的是/,
  /需要指出的是/,
  /一文彻底搞懂/,
  /一文读懂/,
  /降维打击/,
  /核心抓手/,
  /止血配方/,
  /核心止血/,
  /概率服从/,
  /工程复利/,
  /爆炸半径/,
  /毫不夸张地说/,
  /不可否认的是/,
  /让我们一起来看/,
  /话不多说/,
  /接下来我们将/,
];

export const HARD_AD_PATTERNS = [
  /关注不迷路/,
  /一键三连/,
  /点赞收藏转发/,
  /评论区扣\s*1/,
  /私信领取/,
  /点击主页链接/,
  /戳主页/,
  /全网最全/,
  /保姆级教程/,
  /冲就完了/,
  /绝绝子/,
  /家人们/,
  /谢邀/,
  /干货满满/,
  /强烈推荐关注/,
  /欢迎关注我的/,
];

export const SECRET_PATTERNS = [
  { name: 'openai-or-sk-key', re: /\bsk-[A-Za-z0-9_-]{20,}\b/g },
  { name: 'github-token', re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
  { name: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{20,}\b/g },
  { name: 'aws-access-key', re: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'slack-token', re: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g },
  { name: 'feishu-webhook', re: /https:\/\/open\.feishu\.cn\/open-apis\/bot\/v2\/hook\/[A-Za-z0-9_-]+/g },
  { name: 'private-key', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g },
  { name: 'private-key-header', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g },
];

const LOCAL_HOME_LINUX_RE = /\/home\/(?!user(?:\/|\b)|ubuntu(?:\/|\b)|username(?:\/|\b)|yourname(?:\/|\b)|<)[a-zA-Z0-9._-]+(?=\/|\b)/g;
const LOCAL_HOME_MAC_RE = /\/Users\/(?!user(?:\/|\b)|username(?:\/|\b)|yourname(?:\/|\b)|<)[a-zA-Z0-9._-]+(?=\/|\b)/g;

const SHELL_LANGS = new Set(['bash', 'sh', 'zsh', 'shell', 'console']);

const KIT_SHORT_SUMMARY = {
  ubuntuKit: 'Ubuntu GNOME / Vim 9 / tmux 可回滚配置脚本（支持 --dry-run 与 --restore）',
  agyKit: 'agyr 多会话隔离启动器、MCP 懒加载代理与 Chrome Tab Group 扩展',
  harnessKit: '零依赖 Hooks 防逃逸护栏、SHA-256 测试完整性校验与 --verify 自检脚本',
};

const REDDIT_SUBREDDIT_MAP = {
  'ubuntu-gnome': ['r/linux', 'r/ubuntu', 'r/vim'],
  antigravity: ['r/LocalLLaMA', 'r/commandline', 'r/ExperiencedDevs'],
  'antigravity-advanced': ['r/LocalLLaMA', 'r/commandline', 'r/ExperiencedDevs'],
  'harness-engineering': ['r/ClaudeAI', 'r/ExperiencedDevs', 'r/LocalLLaMA'],
  'claude-code': ['r/ClaudeAI', 'r/ExperiencedDevs', 'r/LocalLLaMA'],
  'claude-code-advanced': ['r/ClaudeAI', 'r/ExperiencedDevs', 'r/LocalLLaMA'],
  other: ['r/programming', 'r/ExperiencedDevs'],
};

const PITFALL_KEYWORD_RE = /(?:踩坑|避坑|坑|注意|边界|局限|前提|限制|不要|避免|别|回滚|失败|报错|排查|取舍|降级|拦截|冲突|误|警告|演进)/;

/**
 * Redacts hardcoded secrets, tokens, webhooks, private keys, and local personal home paths.
 */
export function sanitizeSensitiveText(input) {
  let text = String(input ?? '');
  for (const rule of SECRET_PATTERNS) {
    text = text.replace(rule.re, '<REDACTED>');
  }
  text = text.replace(LOCAL_HOME_LINUX_RE, '~');
  text = text.replace(LOCAL_HOME_MAC_RE, '~');
  return text;
}

/**
 * Neutralizes AI clichés and hard-sell filler if present in extracted source lines.
 */
export function sanitizeAiVoice(input) {
  let text = String(input ?? '');
  const replacements = [
    [/在当今快速发展的[^，。！？\n]*[，,]?/g, ''],
    [/随着.{0,16}(?:技术|时代|大模型|AI|人工智能)的(?:不断|飞速|快速)?(?:发展|演进|崛起|普及)[，,]?/g, ''],
    [/在现代软件(?:开发|工程)领域[，,]?/g, ''],
    [/^(?:本文(?:将|主要)?介绍|这篇文章(?:将|主要)?介绍|本文聚焦.{0,12}问题[，：:]?)/g, ''],
    [/(?:总而言之|综上所述|值得注意的是|需要指出的是|毫不夸张地说|不可否认的是|话不多说|让我们一起来看|接下来我们将)[，：:]?/g, ''],
    [/终极指南/g, '实战手册'],
    [/无缝集成/g, '直接接入'],
    [/不可或缺的基石/g, '基础组件'],
    [/赋能/g, '支持'],
    [/重塑/g, '改进'],
    [/颠覆性/g, '明显'],
    [/划时代/g, '关键'],
    [/一文彻底搞懂|一文读懂/g, '拆解'],
    [/降维打击/g, '明显提效'],
    [/核心抓手/g, '关键入口'],
    [/止血配方|核心止血/g, '修复方案'],
    [/概率服从/g, '稳定性'],
    [/工程复利/g, '长期收益'],
    [/爆炸半径/g, '影响范围'],
    [/保姆级教程/g, '实操步骤'],
    [/全网最全/g, '完整整理'],
    [/关注不迷路|一键三连|点赞收藏转发|评论区扣\s*1|私信领取|点击主页链接|戳主页|冲就完了|绝绝子|家人们|谢邀|干货满满|强烈推荐关注|欢迎关注我的/g, ''],
  ];
  for (const [re, rep] of replacements) {
    text = text.replace(re, rep);
  }
  return text.replace(/\s{2,}/g, ' ').replace(/^[，、；：:,.\s]+/, '').trim();
}

function cleanSentenceEnding(text) {
  return String(text ?? '')
    .trim()
    .replace(/[；;：:]+\s*$/, '')
    .trim();
}

function ensurePeriod(text) {
  const s = cleanSentenceEnding(text);
  if (!s) return '';
  return /[。！？!?]$/.test(s) ? s : `${s}。`;
}

function redactUrlsInCode(text) {
  return String(text ?? '')
    .replace(/https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?[^\s'"`)\]}>]*/gi, '<local-endpoint>')
    .replace(/https?:\/\/github\.com\/[^\s'"`)\]}>]+/gi, '<github-repo-url>')
    .replace(/https?:\/\/[^\s'"`)\]}>]+/gi, '<url>');
}

/**
 * Strips inline Markdown links, formatting syntax, Hexo tags, and HTML tags into clean prose.
 */
export function cleanInlineMarkdown(input, { keepInlineCode = true, stripUrls = false } = {}) {
  let text = sanitizeSensitiveText(String(input ?? ''));
  // Remove Hexo tags and HTML comments
  text = text.replace(/<!--[\s\S]*?-->/g, ' ');
  text = text.replace(/\{%[\s\S]*?%\}/g, ' ');
  // Remove inline images completely
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, '');
  // Convert markdown links [label](url) -> label
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1');
  // Strip bare URLs if requested
  if (stripUrls) {
    text = text.replace(/https?:\/\/[^\s)>"'）]+/gi, '');
  }
  // Strip bold/italic/strike
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/__([^_]+)__/g, '$1');
  text = text.replace(/~~([^~]+)~~/g, '$1');
  if (!keepInlineCode) {
    text = text.replace(/`([^`]+)`/g, '$1');
  }
  // Strip simple HTML tags
  text = text.replace(/<[^>]+>/g, '');
  text = text.replace(/\s+/g, ' ').trim();
  return sanitizeAiVoice(text);
}

/**
 * Safely truncates text by Unicode code points without leaving dangling backticks.
 */
export function truncateByChars(text, maxChars, suffix = '…') {
  const chars = [...String(text ?? '').trim()];
  if (chars.length <= maxChars) return chars.join('');
  const suffixChars = [...suffix];
  const keep = Math.max(1, maxChars - suffixChars.length);
  let cut = chars.slice(0, keep).join('').replace(/[，、；：:,.\s-]+$/, '');
  // Fix unbalanced inline backtick
  const ticks = (cut.match(/`/g) || []).length;
  if (ticks % 2 === 1) {
    const lastIdx = cut.lastIndexOf('`');
    if (lastIdx > 0) cut = cut.slice(0, lastIdx).trimEnd();
  }
  return `${cut}${suffix}`;
}

/**
 * Computes X/Twitter weighted character length:
 * - Each http(s) URL counts as 23 weighted chars
 * - Non-ASCII (CJK, fullwidth punctuation, emoji) counts as 2 weighted chars
 * - Standard ASCII counts as 1 weighted char
 */
export function measureXWeightedLength(text) {
  const raw = String(text ?? '');
  const urlRe = /https?:\/\/[^\s]+/gi;
  let total = 0;
  let lastIndex = 0;
  for (const m of raw.matchAll(urlRe)) {
    const chunk = raw.slice(lastIndex, m.index);
    total += countNonUrlWeight(chunk) + X_URL_WEIGHT;
    lastIndex = m.index + m[0].length;
  }
  total += countNonUrlWeight(raw.slice(lastIndex));
  return total;
}

function countNonUrlWeight(str) {
  let w = 0;
  for (const ch of str) {
    const cp = ch.codePointAt(0);
    w += cp <= 0x007f ? 1 : 2;
  }
  return w;
}

/**
 * Fits a tweet body (plus optional preserved suffix such as URLs/tags) strictly within maxWeighted,
 * measuring every candidate with measureXWeightedLength so short URLs (weighted as 23) never overflow.
 */
export function fitTweetText(prefixBody, { tail = '', maxWeighted = X_MAX_WEIGHTED_CHARS } = {}) {
  const cleanBody = String(prefixBody || '').trim();
  let tailLines = String(tail || '').trim().split('\n').map((s) => s.trim()).filter(Boolean);

  // Drop trailing tail lines if tail alone leaves insufficient room for the tweet body
  while (tailLines.length > 0 && measureXWeightedLength(`\n${tailLines.join('\n')}`) > maxWeighted - 24) {
    tailLines.pop();
  }
  const cleanTail = tailLines.join('\n');
  const full = cleanTail ? `${cleanBody}\n${cleanTail}` : cleanBody;
  if (measureXWeightedLength(full) <= maxWeighted) return full;

  const tailWithSep = cleanTail ? `\n${cleanTail}` : '';
  const chars = [...cleanBody];

  const formatPrefix = (len) => {
    let acc = chars.slice(0, len).join('');
    // Avoid leaving a half-cut URL token at the end of the truncated prefix
    if (len < chars.length) {
      const nextChar = chars[len];
      if (nextChar && !/\s/.test(nextChar)) {
        const trailingUrl = acc.match(/(?:^|\s)(https?:\/\/[^\s]*)$/i);
        if (trailingUrl) {
          acc = acc.slice(0, acc.length - trailingUrl[1].length);
        }
      }
    }
    acc = acc.replace(/[，、；：:,.\s-]+$/, '');
    const ticks = (acc.match(/`/g) || []).length;
    if (ticks % 2 === 1) {
      const lastIdx = acc.lastIndexOf('`');
      if (lastIdx > 0) acc = acc.slice(0, lastIdx).trimEnd();
    }
    return `${acc}…${tailWithSep}`.trim();
  };

  // Binary search for the longest prefix whose true X weighted length fits within maxWeighted
  let lo = 0;
  let hi = chars.length;
  let best = `${tailWithSep}`.trim();
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const candidate = formatPrefix(mid);
    if (measureXWeightedLength(candidate) <= maxWeighted) {
      best = candidate;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  // Defensive convergence if maxWeighted is tiny or best still overflows
  if (measureXWeightedLength(best) > maxWeighted) {
    let cut = [...best];
    while (cut.length > 0 && measureXWeightedLength(cut.join('')) > maxWeighted) {
      cut.pop();
    }
    return cut.join('');
  }
  return best;
}

/**
 * Normalizes a post's relative path inside source/_posts/ and derives canonical URL.
 */
export function deriveCanonicalUrl(dateStr, relPath, siteOrigin = SITE_ORIGIN) {
  const dm = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!dm) return '';
  const norm = normalizePostRelPath(relPath);
  if (!norm) return '';
  const withoutExt = norm.replace(/\.md$/i, '');
  const origin = String(siteOrigin || SITE_ORIGIN).replace(/\/+$/, '');
  return `${origin}/${dm[1]}/${dm[2]}/${dm[3]}/${withoutExt}/`;
}

export function normalizePostRelPath(relPath) {
  let norm = String(relPath || '').replace(/\\/g, '/').trim();
  norm = norm.replace(/^\.\/+/, '');
  const marker = 'source/_posts/';
  const idx = norm.indexOf(marker);
  if (idx >= 0) {
    norm = norm.slice(idx + marker.length);
  }
  return norm.replace(/^\/+/, '');
}

export function deriveSafeSlug(relPath, fallbackTitle = 'post') {
  const norm = normalizePostRelPath(relPath);
  const base = norm ? path.posix.basename(norm, '.md') : '';
  const cleaned = base.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  if (cleaned) return cleaned.slice(0, 80);
  const fallback = String(fallbackTitle || 'post')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (fallback || 'post').slice(0, 80);
}

function splitMarkdownTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells = [];
  let current = '';
  let inCode = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '`') {
      inCode = !inCode;
      current += ch;
    } else if (ch === '|' && !inCode && trimmed[i - 1] !== '\\') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function isTableSeparatorRow(line) {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = splitMarkdownTableRow(trimmed);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c.replace(/\s+/g, '')));
}

function isTableDataRow(line) {
  const trimmed = line.trim();
  return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length >= 5;
}

function extractShellCommands(code) {
  const lines = String(code || '').split(/\r?\n/);
  const cmds = [];
  let buffer = '';

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (buffer) {
        cmds.push(buffer);
        buffer = '';
      }
      continue;
    }
    if (trimmed.startsWith('#') || trimmed.startsWith('//')) continue;
    // Skip shell control/function scaffolding lines that aren't standalone commands
    if (/^(?:if|elif|else|fi|for|do|done|case|esac|then|local|return|function|\}|\{)\b/.test(trimmed)) {
      buffer = '';
      continue;
    }
    if (/^[a-zA-Z_][a-zA-Z0-9_]*\s*\(\)\s*\{?$/.test(trimmed)) {
      buffer = '';
      continue;
    }
    if (trimmed.endsWith('\\')) {
      buffer = buffer ? `${buffer} ${trimmed.slice(0, -1).trim()}` : trimmed.slice(0, -1).trim();
      continue;
    }
    const candidate = buffer ? `${buffer} ${trimmed}` : trimmed;
    buffer = '';

    // Filter out indented function-body fragments or assignment-only clutter unless export
    if (/^\s{4,}/.test(rawLine) && !trimmed.startsWith('export ')) continue;
    if (candidate.length < 6 || candidate.length > 140) continue;
    if (/^(?:git|npm|npx|node|python3?|pip|uv|curl|docker|kubectl|agy|agyr|claude|vim|tmux|sudo|apt|brew|chmod|mkdir|cp|ln|jq|rg|fd|fzf|export|source|hexo|systemctl|gsettings|dconf|fc-cache)\b/.test(candidate)) {
      cmds.push(candidate);
    }
  }
  if (buffer && buffer.length >= 6 && buffer.length <= 140) {
    cmds.push(buffer);
  }
  return cmds;
}

function buildCompactCodePreview(code, maxLines = 10, maxChars = 420) {
  const lines = String(code || '').replace(/\r\n/g, '\n').trim().split('\n');
  const sliced = [];
  let charCount = 0;
  for (const line of lines) {
    if (sliced.length >= maxLines) break;
    const nextLen = charCount + line.length + 1;
    if (sliced.length >= 3 && nextLen > maxChars) break;
    sliced.push(line);
    charCount = nextLen;
  }
  const truncated = sliced.length < lines.length;
  return {
    preview: truncated ? `${sliced.join('\n')}\n# ...` : sliced.join('\n'),
    totalLines: lines.length,
    truncated,
  };
}

function dedupeStrings(items, limit = 10) {
  const out = [];
  const seen = new Set();
  for (const raw of items) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const norm = clean.toLowerCase().replace(/[\s`'".,，。！？!?：:;；-]+/g, '');
    if (norm.length < 4 || seen.has(norm)) continue;
    seen.add(norm);
    out.push(cleanSentenceEnding(clean));
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Parses a Hexo Chinese Markdown post into structured metadata, conclusions,
 * pitfalls, commands, code snippets, tables, and companion OSS kit info.
 */
export function parsePostForSocial(rawContent, { relPath = '', siteOrigin = SITE_ORIGIN } = {}) {
  const normRelPath = normalizePostRelPath(relPath);
  const { fm, body } = parseFrontMatter(rawContent, normRelPath || '<input>');

  const title = sanitizeAiVoice(sanitizeSensitiveText(String(fm.title || '').trim()));
  const description = cleanInlineMarkdown(fm.description || '', { keepInlineCode: true, stripUrls: true });
  const date = String(fm.date || '').trim();
  const updated = String(fm.updated || '').trim();
  const categories = (Array.isArray(fm.categories)
    ? fm.categories
    : fm.categories ? [fm.categories] : [])
    .map((x) => sanitizeAiVoice(sanitizeSensitiveText(String(x).trim())))
    .filter(Boolean);
  const tags = (Array.isArray(fm.tags)
    ? fm.tags
    : fm.tags ? [fm.tags] : [])
    .map((x) => sanitizeAiVoice(sanitizeSensitiveText(String(x).trim())))
    .filter(Boolean);

  const slug = deriveSafeSlug(normRelPath, title);
  const classified = classifyPost(normRelPath);
  const seriesKey = classified.seriesKey !== 'other'
    ? classified.seriesKey
    : String(fm.series || 'other').trim() || 'other';
  const canonicalUrl = deriveCanonicalUrl(date, normRelPath, siteOrigin);
  const rawCover = String(fm.cover || '').trim();
  const coverUrl = rawCover.startsWith('/')
    ? `${String(siteOrigin || SITE_ORIGIN).replace(/\/+$/, '')}${rawCover}`
    : rawCover;

  const matchedKit = resolveCompanionKit(seriesKey, normRelPath);
  const companionKit = matchedKit
    ? {
        key: matchedKit.key,
        repo: matchedKit.repo,
        fullName: matchedKit.fullName,
        url: matchedKit.url,
        summary: KIT_SHORT_SUMMARY[matchedKit.key] || matchedKit.copy['zh-CN'] || matchedKit.copy.en,
        trackedUrls: {
          x: buildTrackedUrl(matchedKit.url, { source: 'x', medium: 'social', campaign: slug }),
          zhihu: buildTrackedUrl(matchedKit.url, { source: 'zhihu', medium: 'social', campaign: slug }),
        },
      }
    : null;

  // Single-pass structural parser over body
  const lines = String(body || '').split(/\r?\n/);
  let inFence = false;
  let fenceLang = '';
  let fenceLines = [];
  let inMermaid = false;
  let inNote = false;
  let seenMore = false;

  const leadParagraphs = [];
  const leadBullets = [];
  const sections = [];
  const noteTexts = [];
  const tables = [];
  const rawCodeBlocks = [];

  let currentSection = null;
  let paragraphBuf = [];

  const flushParagraph = () => {
    if (paragraphBuf.length === 0) return;
    const joined = cleanInlineMarkdown(paragraphBuf.join(' '), { keepInlineCode: true, stripUrls: true });
    paragraphBuf = [];
    if (!joined || joined.length < 10) return;
    if (inNote) {
      noteTexts.push(joined);
      return;
    }
    if (!seenMore && !currentSection) {
      leadParagraphs.push(joined);
    } else if (currentSection && !currentSection.summary) {
      currentSection.summary = joined;
    } else if (currentSection) {
      currentSection.paragraphs.push(joined);
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^\{%\s*mermaid\b/.test(trimmed)) {
      flushParagraph();
      inMermaid = true;
      continue;
    }
    if (/^\{%\s*endmermaid\s*%\}/.test(trimmed)) {
      inMermaid = false;
      continue;
    }
    if (inMermaid) continue;

    const fenceOpen = !inFence && trimmed.match(/^```([A-Za-z0-9_+-]*)/);
    if (fenceOpen) {
      flushParagraph();
      inFence = true;
      fenceLang = (fenceOpen[1] || 'text').toLowerCase();
      fenceLines = [];
      continue;
    }
    if (inFence && /^```\s*$/.test(trimmed)) {
      inFence = false;
      if (fenceLang !== 'mermaid') {
        const sanitizedCode = sanitizeSensitiveText(fenceLines.join('\n')).trim();
        if (sanitizedCode) {
          rawCodeBlocks.push({
            lang: fenceLang || 'text',
            sectionTitle: currentSection?.title || '',
            code: sanitizedCode,
          });
        }
      }
      fenceLang = '';
      fenceLines = [];
      continue;
    }
    if (inFence) {
      fenceLines.push(line);
      continue;
    }

    if (/^<!--\s*more\s*-->$/.test(trimmed)) {
      flushParagraph();
      seenMore = true;
      continue;
    }
    if (/^\{%\s*note\b/.test(trimmed)) {
      flushParagraph();
      inNote = true;
      continue;
    }
    if (/^\{%\s*endnote\s*%\}/.test(trimmed)) {
      flushParagraph();
      inNote = false;
      continue;
    }
    if (/^\{%/.test(trimmed) || /^<!--/.test(trimmed)) {
      continue;
    }
    if (/^---+$/.test(trimmed) || /^!\[/.test(trimmed)) {
      flushParagraph();
      continue;
    }

    // Headings
    const hm = trimmed.match(/^(#{2,3})\s+(.+)$/);
    if (hm) {
      flushParagraph();
      const level = hm[1].length;
      const headingTitle = cleanInlineMarkdown(hm[2], { keepInlineCode: true, stripUrls: true })
        .replace(/^[一二三四五六七八九十0-9]+[、.．]\s*/, '')
        .trim();
      if (headingTitle) {
        currentSection = {
          level,
          title: headingTitle,
          summary: '',
          bullets: [],
          paragraphs: [],
        };
        sections.push(currentSection);
      }
      continue;
    }

    // Markdown Table detection: current line is header row & next line is separator row
    if (isTableDataRow(trimmed) && i + 1 < lines.length && isTableSeparatorRow(lines[i + 1])) {
      flushParagraph();
      const headers = splitMarkdownTableRow(trimmed).map((c) => cleanInlineMarkdown(c, { keepInlineCode: true, stripUrls: true }));
      const rows = [];
      i += 2; // skip header & separator
      while (i < lines.length && isTableDataRow(lines[i])) {
        const cells = splitMarkdownTableRow(lines[i]).map((c) => cleanInlineMarkdown(c, { keepInlineCode: true, stripUrls: true }));
        if (cells.some(Boolean)) rows.push(cells);
        i += 1;
      }
      i -= 1; // compensate outer for-loop increment
      if (headers.length >= 2 && rows.length >= 1) {
        const highlights = rows.slice(0, 6).map((r) => {
          const left = r[0] || '';
          const right = r.slice(1).filter(Boolean).join(' · ');
          return left && right ? `${left}：${right}` : (left || right);
        }).filter(Boolean);
        tables.push({
          caption: currentSection?.title || title,
          headers,
          rows,
          highlights,
        });
      }
      continue;
    }

    // List items
    const lm = trimmed.match(/^(?:[-*]|\d+\.)\s+(.+)$/);
    if (lm) {
      flushParagraph();
      const itemText = cleanInlineMarkdown(lm[1], { keepInlineCode: true, stripUrls: true });
      if (itemText && itemText.length >= 8) {
        if (inNote) {
          noteTexts.push(itemText);
        } else if (!seenMore && !currentSection) {
          leadBullets.push(itemText);
        } else if (currentSection) {
          currentSection.bullets.push(itemText);
        }
      }
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const q = cleanInlineMarkdown(trimmed.replace(/^>+\s*/, ''), { keepInlineCode: true, stripUrls: true });
      if (q && q.length >= 10) {
        if (inNote) noteTexts.push(q);
        else if (currentSection) currentSection.bullets.push(q);
        else leadParagraphs.push(q);
      }
      continue;
    }

    if (!trimmed) {
      flushParagraph();
      continue;
    }
    paragraphBuf.push(trimmed);
  }
  flushParagraph();

  // Extract commands and representative code snippets
  const allCommands = [];
  const codeSnippets = [];
  for (const blk of rawCodeBlocks) {
    const isShell = SHELL_LANGS.has(blk.lang);
    if (isShell) {
      allCommands.push(...extractShellCommands(blk.code));
    }
    const { preview, totalLines, truncated } = buildCompactCodePreview(blk.code);
    codeSnippets.push({
      lang: blk.lang,
      sectionTitle: blk.sectionTitle,
      isShell,
      totalLines,
      truncated,
      preview,
    });
  }
  const commands = dedupeStrings(allCommands, 6);
  // Rank snippets: prefer concise shell/json/yaml/python/vim blocks with moderate length
  const rankedSnippets = [...codeSnippets]
    .sort((a, b) => {
      const score = (s) => {
        let sc = 0;
        if (s.isShell) sc += 3;
        if (['json', 'yaml', 'yml', 'toml', 'python', 'vim', 'js', 'ts'].includes(s.lang)) sc += 2;
        if (s.totalLines >= 2 && s.totalLines <= 18) sc += 3;
        else if (s.totalLines <= 35) sc += 1;
        return sc;
      };
      return score(b) - score(a);
    })
    .slice(0, 3);

  // Build conclusions
  const conclusionCandidates = [];
  if (description) conclusionCandidates.push(description);
  for (const b of leadBullets.slice(0, 4)) conclusionCandidates.push(b);
  for (const p of leadParagraphs.slice(0, 2)) {
    const firstSentence = p.split(/[。！？]/)[0]?.trim();
    if (firstSentence && firstSentence.length >= 12) conclusionCandidates.push(`${firstSentence}。`);
  }
  for (const sec of sections) {
    if (sec.bullets.length > 0) {
      conclusionCandidates.push(sec.bullets[0]);
    } else if (sec.summary) {
      const first = sec.summary.split(/[。！？]/)[0]?.trim();
      if (first && first.length >= 12) conclusionCandidates.push(`${first}。`);
    }
  }
  const conclusions = dedupeStrings(conclusionCandidates, 7);

  // Build pitfalls / trade-offs
  const pitfallCandidates = [];
  for (const nt of noteTexts) {
    const first = nt.split(/[。！？]/).slice(0, 2).join('。').trim();
    if (first.length >= 12) pitfallCandidates.push(first.endsWith('。') ? first : `${first}。`);
  }
  for (const sec of sections) {
    const isPitfallSec = PITFALL_KEYWORD_RE.test(sec.title);
    for (const b of sec.bullets) {
      if (isPitfallSec || PITFALL_KEYWORD_RE.test(b)) {
        pitfallCandidates.push(b);
      }
    }
    if (isPitfallSec && sec.summary) {
      const first = sec.summary.split(/[。！？]/)[0]?.trim();
      if (first && first.length >= 10) pitfallCandidates.push(`${first}。`);
    }
  }
  // Fallback: pull later section bullets if no explicit pitfall section exists
  if (pitfallCandidates.length < 2) {
    for (const sec of [...sections].reverse()) {
      for (const b of sec.bullets) pitfallCandidates.push(b);
      if (sec.summary) {
        const first = sec.summary.split(/[。！？]/)[0]?.trim();
        if (first && first.length >= 12) pitfallCandidates.push(`${first}。`);
      }
    }
  }
  const pitfalls = dedupeStrings(pitfallCandidates, 4);

  const painPoint = cleanSentenceEnding(
    leadBullets[0]
      || leadParagraphs.find((p) => !/[：:]$/.test(p))
      || leadParagraphs[0]
      || description
      || conclusions[0]
      || title
  );

  return {
    meta: {
      slug,
      title,
      date,
      updated,
      description,
      categories,
      tags,
      seriesKey,
      relPath: normRelPath,
      canonicalUrl,
      coverUrl,
      companionKit,
    },
    extracted: {
      painPoint: truncateByChars(painPoint, 90),
      leadParagraphs: leadParagraphs.slice(0, 3),
      conclusions,
      pitfalls,
      commands,
      codeSnippets: rankedSnippets,
      tables: tables.slice(0, 3),
      sections: sections.slice(0, 12).map((s) => ({
        level: s.level,
        title: s.title,
        summary: truncateByChars(s.summary, 110),
        bullets: s.bullets.slice(0, 3).map((b) => truncateByChars(b, 95)),
      })),
    },
  };
}

function buildShortTitleBase(title) {
  const clean = String(title || '').trim();
  const parts = clean.split(/[：:|｜—-]/).map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2 && [...parts[0]].length >= 6 && [...parts[0]].length <= 20) {
    return parts[0];
  }
  return truncateByChars(clean, 20, '');
}

function deriveHashtags(meta, maxCount = 5) {
  const rawTags = [...(meta.tags || []), ...(meta.categories || [])];
  const mapped = [];
  for (const t of rawTags) {
    const clean = stripAllBareUrls(sanitizeSensitiveText(String(t || '')))
      .replace(/\s+/g, '')
      .replace(/[#/]/g, '');
    if (clean) mapped.push(`#${clean}`);
  }
  if (meta.seriesKey === 'ubuntu-gnome') mapped.push('#Ubuntu', '#Vim');
  if (meta.seriesKey.startsWith('antigravity')) mapped.push('#AIAgent', '#终端效率');
  if (meta.seriesKey.startsWith('claude') || meta.seriesKey === 'harness-engineering') {
    mapped.push('#ClaudeCode', '#AI编程');
  }
  mapped.push('#开发工具', '#工程实录');
  return [...new Set(mapped)].slice(0, maxCount);
}

function buildXiaohongshuTitles(metaTitle, shortBase) {
  const candidates = [];
  const baseLen = [...shortBase].length;
  candidates.push(shortBase);
  if (baseLen + 8 <= 22) {
    candidates.push(`${shortBase}：实测配置与避坑`);
  } else {
    candidates.push(`${truncateByChars(shortBase, 14, '')}：实测配置`);
  }
  if (baseLen + 7 <= 22) {
    candidates.push(`把 ${shortBase} 跑顺的关键细节`);
  } else {
    candidates.push(`${truncateByChars(shortBase, 13, '')}的避坑清单`);
  }
  if ([...metaTitle].length <= 22) {
    candidates.unshift(metaTitle);
  }
  return dedupeStrings(candidates, 3);
}

/**
 * 1) Xiaohongshu (小红书): 4-5图文卡片结构文案（无外链、无硬广、短句易扫读）
 */
export function buildXiaohongshuDraft(parsed) {
  const { meta, extracted } = parsed;
  const safeTitle = cleanSentenceEnding(stripAllBareUrls(meta.title)) || meta.slug;
  const shortBase = buildShortTitleBase(safeTitle);

  const titles = buildXiaohongshuTitles(safeTitle, shortBase);

  const table0 = extracted.tables[0];
  const card2Bullets = table0 && table0.highlights.length >= 2
    ? table0.highlights.slice(0, 4).map((h) => truncateByChars(stripAllBareUrls(h), 52))
    : extracted.conclusions.slice(0, 4).map((c) => truncateByChars(stripAllBareUrls(c), 52));
  if (card2Bullets.length === 0) {
    card2Bullets.push(truncateByChars(stripAllBareUrls(meta.description || meta.title), 52));
  }

  const card3Bullets = [];
  if (extracted.commands.length > 0) {
    for (const cmd of extracted.commands.slice(0, 3)) {
      const safeCmd = redactUrlsInCode(cmd);
      card3Bullets.push(`命令：\`${truncateByChars(safeCmd, 62)}\``);
    }
  }
  for (const sec of extracted.sections) {
    if (card3Bullets.length >= 4) break;
    if (sec.title && !card3Bullets.some((x) => x.includes(sec.title))) {
      const hint = sec.summary ? ` — ${truncateByChars(stripAllBareUrls(sec.summary), 32)}` : '';
      card3Bullets.push(`${truncateByChars(stripAllBareUrls(sec.title), 20)}${hint}`);
    }
  }
  if (card3Bullets.length === 0 && extracted.codeSnippets[0]) {
    card3Bullets.push(`核心配置语言：${extracted.codeSnippets[0].lang}（约 ${extracted.codeSnippets[0].totalLines} 行）`);
  }
  if (card3Bullets.length === 0) {
    card3Bullets.push(...extracted.conclusions.slice(0, 3).map((c) => truncateByChars(stripAllBareUrls(c), 52)));
  }

  const card4Bullets = (extracted.pitfalls.length > 0 ? extracted.pitfalls : extracted.conclusions.slice(1))
    .slice(0, 3)
    .map((p) => truncateByChars(stripAllBareUrls(p), 56));
  if (card4Bullets.length === 0) {
    card4Bullets.push('先在测试目录或分支小范围验证，确认可回滚后再切到主力环境。');
  }

  const cards = [
    {
      index: 1,
      role: 'cover',
      heading: truncateByChars(safeTitle, 28),
      visualHint: '深色终端/架构对比截图做背景，居中大字主标题 + 底部 1 行实测收益标签',
      bullets: [
        `解决痛点：${truncateByChars(stripAllBareUrls(extracted.painPoint), 48)}`,
        `核心结果：${truncateByChars(stripAllBareUrls(meta.description || extracted.conclusions[0] || safeTitle), 48)}`,
      ],
    },
    {
      index: 2,
      role: 'findings',
      heading: table0 ? `核心对比：${truncateByChars(stripAllBareUrls(table0.caption), 18)}` : '先看核心结论',
      visualHint: '浅色网格卡片，3-4 行对比条目，左侧关键词加底色，右侧放实测值/结论',
      bullets: card2Bullets,
    },
    {
      index: 3,
      role: 'steps',
      heading: extracted.commands.length > 0 ? '关键命令与落地步骤' : '核心拆解步骤',
      visualHint: '等宽字体代码块卡片，突出 1-3 条可直接复用的命令或步骤',
      bullets: card3Bullets.slice(0, 4),
    },
    {
      index: 4,
      role: 'pitfalls',
      heading: '容易踩坑的边界与取舍',
      visualHint: '双色对比条（避坑提醒 vs 推荐做法），保持留白不堆文字',
      bullets: card4Bullets,
    },
  ];

  // Add 5th card when companion kit or extra table/section adds concrete reusable value
  if (meta.companionKit || extracted.tables.length >= 2) {
    const card5Bullets = [];
    if (meta.companionKit) {
      card5Bullets.push(`配套开源仓：GitHub 搜索 \`${meta.companionKit.fullName}\``);
      card5Bullets.push(`包含内容：${truncateByChars(meta.companionKit.summary, 48)}`);
    }
    if (extracted.tables[1]) {
      for (const h of extracted.tables[1].highlights.slice(0, 2)) {
        card5Bullets.push(truncateByChars(stripAllBareUrls(h), 52));
      }
    }
    card5Bullets.push(`检索关键词：${truncateByChars(shortBase, 24)} / ${meta.slug}`);
    cards.push({
      index: 5,
      role: 'resources',
      heading: '可复用脚本与自查清单',
      visualHint: '底部索引卡：仓库名 + 检索关键词，不放裸外链，方便读者截图保存',
      bullets: card5Bullets.slice(0, 4),
    });
  }

  const hashtags = deriveHashtags(meta, 5);
  const captionLines = [
    truncateByChars(stripAllBareUrls(extracted.painPoint), 70),
    `把最近在跑的一套做法整理成了 ${cards.length} 张图卡，重点看：${truncateByChars(stripAllBareUrls(meta.description || card2Bullets[0]), 68)}`,
    meta.companionKit
      ? `涉及到的脚本和配置都开源在 GitHub 的 \`${meta.companionKit.fullName}\`，直接搜仓库名就能看源码，支持先做演练再应用。`
      : `核心命令和踩坑边界都在第 3、4 张图里，按自己环境改下路径就能直接跑。`,
    `你们平时在同类场景下是怎么收口配置的？欢迎在评论区交流踩过的坑。`,
    hashtags.join(' '),
  ];
  const caption = captionLines.join('\n\n').trim();

  const mdLines = [
    `# 小红书图文草稿（${cards.length} 张图卡）`,
    '',
    `> 来源文章：${safeTitle}`,
    `> 卡片数：${cards.length} 张（适配 3:4 竖版图文，正文无裸外链）`,
    '',
    '## 候选标题',
    ...titles.map((t, idx) => `${idx + 1}. ${t}`),
    '',
    '## 图文卡片结构',
  ];
  for (const c of cards) {
    mdLines.push(
      '',
      `### 图 ${c.index}｜${c.heading}`,
      `- 视觉建议：${c.visualHint}`,
      ...c.bullets.map((b) => `- ${b}`)
    );
  }
  mdLines.push('', '## 笔记配文', '', caption, '');

  return {
    platform: 'xiaohongshu',
    titles,
    cards,
    caption,
    tags: hashtags,
    markdown: mdLines.join('\n'),
  };
}

/**
 * 2) X / Twitter: 严格 5 条连发技术 Thread（每条 ≤ 280 X 加权字符）
 */
export function buildXThreadDraft(parsed) {
  const { meta, extracted } = parsed;
  const xCanonical = meta.canonicalUrl
    ? buildTrackedUrl(meta.canonicalUrl, { source: 'x', medium: 'social', campaign: meta.slug })
    : '';
  const xKitUrl = meta.companionKit?.trackedUrls?.x || '';

  const t1Body = `1/5 ${meta.title}\n\n痛点：${truncateByChars(extracted.painPoint, 72)}`;

  const table0 = extracted.tables[0];
  const findingLines = (table0 && table0.highlights.length >= 2
    ? table0.highlights.slice(0, 2)
    : extracted.conclusions.slice(0, 2)
  ).map((x) => `- ${truncateByChars(x, 48)}`);
  const t2Body = `2/5 实测与关键结论：\n${findingLines.join('\n') || `- ${truncateByChars(meta.description || meta.title, 75)}`}`;

  let t3Core = '';
  if (extracted.commands.length > 0) {
    const cmds = extracted.commands.slice(0, 2).map((c) => `$ ${truncateByChars(c, 58)}`).join('\n');
    t3Core = `核心命令：\n${cmds}`;
  } else if (extracted.codeSnippets[0]) {
    const firstLines = extracted.codeSnippets[0].preview.split('\n').slice(0, 3).join('\n');
    t3Core = `关键片段（${extracted.codeSnippets[0].lang}）：\n${truncateByChars(firstLines, 85)}`;
  } else {
    const steps = extracted.sections.slice(0, 3).map((s, i) => `${i + 1}. ${truncateByChars(s.title, 28)}`).join('\n');
    t3Core = `关键步骤：\n${steps || truncateByChars(extracted.conclusions[1] || meta.description, 85)}`;
  }
  const t3Body = `3/5 ${t3Core}`;

  const pitfallItems = (extracted.pitfalls.length > 0 ? extracted.pitfalls : extracted.conclusions.slice(1))
    .slice(0, 2)
    .map((p) => `- ${truncateByChars(p, 50)}`);
  const t4Body = `4/5 边界与避坑：\n${pitfallItems.join('\n') || '- 先在小范围目录验证，再切主力环境。'}`;

  const tailParts = [];
  if (xCanonical) tailParts.push(`完整笔记：${xCanonical}`);
  if (xKitUrl) tailParts.push(`开源脚本：${xKitUrl}`);
  const xTags = deriveHashtags(meta, 2).join(' ');
  if (xTags) tailParts.push(xTags);
  const t5Head = meta.companionKit
    ? `5/5 完整配置拆解和开源仓库（${meta.companionKit.repo}）都整理好了，按需自取：`
    : `5/5 完整配置细节、排查记录和边界说明放在原文里了，按需参考：`;

  const rawTweets = [
    { index: 1, role: 'hook', text: fitTweetText(t1Body) },
    { index: 2, role: 'findings', text: fitTweetText(t2Body) },
    { index: 3, role: 'command', text: fitTweetText(t3Body) },
    { index: 4, role: 'pitfalls', text: fitTweetText(t4Body) },
    { index: 5, role: 'reference', text: fitTweetText(t5Head, { tail: tailParts.join('\n') }) },
  ];

  const tweets = rawTweets.map((t) => ({
    ...t,
    label: `${t.index}/5`,
    weightedLength: measureXWeightedLength(t.text),
  }));

  const mdLines = [
    '# X (Twitter) 5 连发技术 Thread 草稿',
    '',
    `> 来源文章：${meta.title}`,
    `> 约束：严格 5 条，每条 ≤ ${X_MAX_WEIGHTED_CHARS} X 加权字符（CJK=2, ASCII=1, URL=23）`,
    '',
  ];
  for (const t of tweets) {
    mdLines.push(
      `## Tweet ${t.label}（${t.role} · ${t.weightedLength}/${X_MAX_WEIGHTED_CHARS}）`,
      '',
      t.text,
      ''
    );
  }

  return {
    platform: 'x',
    tweets,
    markdown: mdLines.join('\n'),
  };
}

function renderCompactMarkdownTable(table, maxRows = 6) {
  if (!table || !table.headers?.length || !table.rows?.length) return '';
  const colCount = table.headers.length;
  const headerLine = `| ${table.headers.join(' | ')} |`;
  const sepLine = `| ${table.headers.map(() => '---').join(' | ')} |`;
  const bodyLines = table.rows.slice(0, maxRows).map((row) => {
    const padded = Array.from({ length: colCount }, (_, idx) => String(row[idx] || '—').replace(/\|/g, '\\|'));
    return `| ${padded.join(' | ')} |`;
  });
  return [headerLine, sepLine, ...bodyLines].join('\n');
}

function stripAllBareUrls(text) {
  return String(text || '')
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/gi, '$1')
    .replace(/https?:\/\/[^\s)>"'）]+/gi, '')
    .replace(/[ \t]{2,}/g, ' ');
}

/**
 * 3) Reddit: 无裸链自包含工程复盘帖（Zero bare URLs, self-contained engineering write-up）
 */
export function buildRedditDraft(parsed) {
  const { meta, extracted } = parsed;
  const suggestedSubreddits = REDDIT_SUBREDDIT_MAP[meta.seriesKey] || REDDIT_SUBREDDIT_MAP.other;
  const title = stripAllBareUrls(meta.title).replace(/[!！]+/g, '').trim();

  const bodyLines = [
    '## Context & Problem',
    '',
    stripAllBareUrls(extracted.leadParagraphs[0] || extracted.painPoint || meta.description || meta.title),
    '',
    '## Setup & Key Findings',
    '',
    ...extracted.conclusions.slice(0, 5).map((c) => `- ${stripAllBareUrls(c)}`),
  ];

  if (extracted.tables[0]) {
    bodyLines.push('', `### ${stripAllBareUrls(extracted.tables[0].caption)}`, '', stripAllBareUrls(renderCompactMarkdownTable(extracted.tables[0], 6)));
  }

  if (extracted.commands.length > 0 || extracted.codeSnippets[0]) {
    bodyLines.push('', '## Key Commands / Minimal Config', '');
    if (extracted.commands.length > 0) {
      bodyLines.push('```bash', ...extracted.commands.slice(0, 5).map((c) => redactUrlsInCode(c)), '```');
    } else if (extracted.codeSnippets[0]) {
      const snip = extracted.codeSnippets[0];
      bodyLines.push(`\`\`\`${snip.lang}`, redactUrlsInCode(snip.preview), '```');
    }
  }

  bodyLines.push('', '## Trade-offs & Caveats', '');
  const caveats = extracted.pitfalls.length > 0
    ? extracted.pitfalls
    : ['先在独立测试目录验证配置，确认可回滚后再应用到日常工作环境。'];
  for (const c of caveats.slice(0, 4)) {
    bodyLines.push(`- ${stripAllBareUrls(c)}`);
  }

  bodyLines.push('', '## Discussion', '');
  if (meta.companionKit) {
    bodyLines.push(
      `相关脚本与最小配置整理在 GitHub 仓库 \`${meta.companionKit.fullName}\`（${stripAllBareUrls(meta.companionKit.summary)}），正文不附外链，需要具体细节可以在评论区展开聊。`,
      ''
    );
  }
  bodyLines.push('大家在同类工作流里有没有更轻量的替代方案，或者遇到过哪些隐蔽的兼容性边界？欢迎直接拍砖交流。');

  const body = bodyLines.join('\n').trim();
  const markdown = [
    '# Reddit 自包含工程复盘草稿（无裸链）',
    '',
    `- 推荐社区：${suggestedSubreddits.join(' / ')}`,
    `- 建议标题：${title}`,
    '- 规范说明：正文已去除全部外部裸链，读者无需跳转即可完整复现与讨论。',
    '',
    '---',
    '',
    body,
    '',
  ].join('\n');

  return {
    platform: 'reddit',
    suggestedSubreddits,
    title,
    body,
    markdown,
  };
}

/**
 * 4) Zhihu Q&A (知乎问答): 问答式直答草稿（先给结论、表格/命令落地、克制延伸）
 */
export function buildZhihuQaDraft(parsed) {
  const { meta, extracted } = parsed;
  const shortTopic = buildShortTitleBase(meta.title);
  const zhihuCanonical = meta.canonicalUrl
    ? buildTrackedUrl(meta.canonicalUrl, { source: 'zhihu', medium: 'social', campaign: meta.slug })
    : '';
  const zhihuKitUrl = meta.companionKit?.trackedUrls?.zhihu || '';

  const suggestedQuestions = dedupeStrings([
    `${shortTopic} 怎么落地更稳？有哪些容易踩的坑？`,
    `日常开发里如何解决「${truncateByChars(extracted.painPoint, 26, '')}」？`,
    meta.tags[0] ? `使用 ${meta.tags[0]} 时，${shortTopic} 有哪些实测有效的配置？` : '',
  ], 3);

  const openingSummary = cleanSentenceEnding(meta.description || extracted.conclusions[0] || meta.title);
  const openingLead = extracted.leadParagraphs.find(
    (p) => p && p !== meta.description && !/[：:]$/.test(p.trim())
  );
  const zhConclusions = extracted.conclusions
    .filter((c) => cleanSentenceEnding(c) !== openingSummary)
    .slice(0, 4);
  if (zhConclusions.length === 0) {
    zhConclusions.push(openingSummary);
  }

  const bodyLines = [
    `先说结论：${ensurePeriod(openingSummary)}`,
    '',
    openingLead ? ensurePeriod(openingLead) : `核心思路是把高频痛点收口成可复现的规则与脚本：${ensurePeriod(extracted.painPoint)}`,
    '',
    '### 一、关键结论与实测对比',
    '',
    ...zhConclusions.map((c) => `- ${c}`),
  ];

  if (extracted.tables[0]) {
    bodyLines.push('', renderCompactMarkdownTable(extracted.tables[0], 6));
  }

  if (extracted.commands.length > 0 || extracted.codeSnippets[0]) {
    bodyLines.push('', '### 二、核心命令与最小配置', '');
    if (extracted.commands.length > 0) {
      bodyLines.push('最常用的核心命令如下：', '', '```bash', ...extracted.commands.slice(0, 4), '```');
    } else if (extracted.codeSnippets[0]) {
      const snip = extracted.codeSnippets[0];
      bodyLines.push(`最小参考配置（${snip.lang}）：`, '', `\`\`\`${snip.lang}`, snip.preview, '```');
    }
  }

  bodyLines.push('', '### 三、适用前提与避坑边界', '');
  const zhPitfalls = extracted.pitfalls.length > 0
    ? extracted.pitfalls
    : ['动手前先保留一份旧配置备份，确保出问题能一键回退。'];
  for (const p of zhPitfalls.slice(0, 3)) {
    bodyLines.push(`- ${p}`);
  }

  const refLines = [];
  if (meta.companionKit) {
    refLines.push(`- 配套开源配置仓库：\`${meta.companionKit.fullName}\`（${meta.companionKit.summary}）${zhihuKitUrl ? `：${zhihuKitUrl}` : ''}`);
  }
  if (zhihuCanonical) {
    refLines.push(`- 完整图文与排查记录：${zhihuCanonical}`);
  }
  if (refLines.length > 0) {
    bodyLines.push('', '### 参考资料', '', ...refLines);
  }

  const body = bodyLines.join('\n').trim();
  const markdown = [
    '# 知乎问答直答草稿',
    '',
    '## 建议匹配的问题',
    ...suggestedQuestions.map((q, i) => `${i + 1}. ${q}`),
    '',
    '---',
    '',
    body,
    '',
  ].join('\n');

  return {
    platform: 'zhihu',
    suggestedQuestions,
    body,
    markdown,
  };
}

/**
 * Validates all 4 platform drafts against structural, anti-AI, anti-ad, and security rules.
 */
export function validateSocialBundle(bundle) {
  const errors = [];
  if (!bundle || typeof bundle !== 'object' || !bundle.drafts) {
    return { ok: false, errors: ['Invalid bundle structure'] };
  }
  const { xiaohongshu, x, reddit, zhihu } = bundle.drafts;

  // 1. Xiaohongshu: 4-5 cards, no bare URLs
  if (!xiaohongshu || !Array.isArray(xiaohongshu.cards)) {
    errors.push('xiaohongshu: missing cards array');
  } else {
    if (xiaohongshu.cards.length < 4 || xiaohongshu.cards.length > 5) {
      errors.push(`xiaohongshu: expected 4-5 cards, got ${xiaohongshu.cards.length}`);
    }
    for (const c of xiaohongshu.cards) {
      if (!c.heading || !Array.isArray(c.bullets) || c.bullets.length === 0) {
        errors.push(`xiaohongshu: card #${c.index} missing heading or bullets`);
      }
    }
    if (/https?:\/\//i.test(xiaohongshu.markdown || '')) {
      errors.push('xiaohongshu: must not contain bare http(s) URLs');
    }
  }

  // 2. X Thread: strictly 5 tweets, each <= 280 weighted chars
  if (!x || !Array.isArray(x.tweets)) {
    errors.push('x: missing tweets array');
  } else {
    if (x.tweets.length !== 5) {
      errors.push(`x: expected strictly 5 tweets, got ${x.tweets.length}`);
    }
    for (let i = 0; i < x.tweets.length; i++) {
      const tw = x.tweets[i];
      const expectedLabel = `${i + 1}/5`;
      if (!String(tw.text || '').startsWith(expectedLabel)) {
        errors.push(`x: tweet ${i + 1} missing leading "${expectedLabel}"`);
      }
      const actualWeight = measureXWeightedLength(tw.text);
      if (actualWeight > X_MAX_WEIGHTED_CHARS) {
        errors.push(`x: tweet ${expectedLabel} exceeds ${X_MAX_WEIGHTED_CHARS} weighted chars (${actualWeight})`);
      }
    }
  }

  // 3. Reddit: zero bare URLs, self-contained sections
  if (!reddit || !reddit.body) {
    errors.push('reddit: missing body');
  } else {
    if (/https?:\/\//i.test(reddit.body) || /https?:\/\//i.test(reddit.markdown || '')) {
      errors.push('reddit: must not contain bare http(s) URLs');
    }
    if (!reddit.body.includes('## Context & Problem') || !reddit.body.includes('## Setup & Key Findings')) {
      errors.push('reddit: missing self-contained engineering write-up sections');
    }
  }

  // 4. Zhihu Q&A: questions + direct answer, no Mermaid source
  if (!zhihu || !zhihu.body) {
    errors.push('zhihu: missing body');
  } else {
    if (!Array.isArray(zhihu.suggestedQuestions) || zhihu.suggestedQuestions.length === 0) {
      errors.push('zhihu: missing suggestedQuestions');
    }
    if (/```mermaid|\{%\s*mermaid/i.test(zhihu.markdown || '')) {
      errors.push('zhihu: must not contain raw Mermaid blocks');
    }
  }

  // 5. Cross-platform quality & security checks
  const checkTexts = [
    ['xiaohongshu', xiaohongshu?.markdown || ''],
    ['x', x?.markdown || ''],
    ['reddit', reddit?.markdown || ''],
    ['zhihu', zhihu?.markdown || ''],
  ];

  for (const [name, content] of checkTexts) {
    if (/<!--\s*more\s*-->|\{%\s*(?:end)?(?:mermaid|note|tabs)/i.test(content)) {
      errors.push(`${name}: residual Hexo tag detected`);
    }
    if (/\]\(\/(?:20\d{2}|img)\//.test(content)) {
      errors.push(`${name}: unexpanded relative site path detected`);
    }
    // Strip code blocks before checking prose for AI clichés & hard-ad templates
    const prose = content.replace(/```[\s\S]*?```/g, '');
    for (const re of AI_CLICHE_PATTERNS) {
      if (re.test(prose)) {
        errors.push(`${name}: AI cliché detected (${re.source})`);
      }
    }
    for (const re of HARD_AD_PATTERNS) {
      if (re.test(prose)) {
        errors.push(`${name}: hard-sell template detected (${re.source})`);
      }
    }
    for (const rule of SECRET_PATTERNS) {
      rule.re.lastIndex = 0;
      if (rule.re.test(content)) {
        errors.push(`${name}: secret leak detected (${rule.name})`);
      }
    }
    LOCAL_HOME_LINUX_RE.lastIndex = 0;
    LOCAL_HOME_MAC_RE.lastIndex = 0;
    if (LOCAL_HOME_LINUX_RE.test(content) || LOCAL_HOME_MAC_RE.test(content)) {
      errors.push(`${name}: local personal home path detected`);
    }
  }

  return { ok: errors.length === 0, errors };
}

/**
 * End-to-end pure function: parses post content and returns all 4 platform drafts + validation.
 */
export function generateSocialSnippets(rawContent, options = {}) {
  const parsed = parsePostForSocial(rawContent, options);
  const drafts = {
    xiaohongshu: buildXiaohongshuDraft(parsed),
    x: buildXThreadDraft(parsed),
    reddit: buildRedditDraft(parsed),
    zhihu: buildZhihuQaDraft(parsed),
  };
  const bundle = {
    meta: parsed.meta,
    extracted: parsed.extracted,
    drafts,
    validation: { ok: true, errors: [] },
  };
  bundle.validation = validateSocialBundle(bundle);
  return bundle;
}
