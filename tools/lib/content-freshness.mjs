/**
 * Pure functions for outbound link extraction, placeholder/internal URL filtering,
 * high-volatility stale content detection (90-day evergreen refresh checklist),
 * controlled-concurrency HTTP link probing, and Feishu report card formatting.
 *
 * Zero external dependencies — Node.js built-ins only.
 */

import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_STALE_DAYS = 90;
export const DEFAULT_CONCURRENCY = 6;
export const DEFAULT_TIMEOUT_MS = 10_000;
export const MAX_CONCURRENCY = 20;
export const MAX_REDIRECTS = 5;
export const MIN_TIMEOUT_MS = 500;
export const MAX_TIMEOUT_MS = 60_000;
export const DEFAULT_FRESHNESS_SNAPSHOT_REL_PATH = 'tools/content-freshness-snapshot.json';
export const MAX_SNAPSHOT_SOURCES_PER_URL = 20;
export const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (compatible; HippoBlogFreshnessBot/1.0; +https://hippo0913.com)';

export const DEFAULT_OWN_HOSTS = new Set([
  'hippo0913.com',
  'www.hippo0913.com',
  'hippo0913.github.io',
]);

const EXACT_PLACEHOLDER_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '[::1]',
  'example.com',
  'example.org',
  'example.net',
  'www.example.com',
  'www.example.org',
  'www.example.net',
  'test.com',
  'foo.com',
  'bar.com',
  'baz.com',
  'domain.com',
  'yourdomain.com',
  'your-domain.com',
  'mydomain.com',
  'my-domain.com',
  'yoursite.com',
  'your-site.com',
  'company.com',
  'corp.com',
  'placeholder.com',
  'xxx.com',
  'host.docker.internal',
  'metadata.google.internal',
]);

const RESERVED_TLD_SUFFIXES = [
  '.example',
  '.example.com',
  '.example.org',
  '.example.net',
  '.localhost',
  '.local',
  '.invalid',
  '.test',
  '.internal',
  '.lan',
  '.home.arpa',
];

const PLACEHOLDER_HOST_RE =
  /(?:^|\.)(?:your[-_](?:domain|site|host|server|app|api|blog|project|org|company)|my[-_](?:domain|site|server|app)|placeholder|xxx)(?:\.|$)/i;

const TEMPLATE_TOKEN_RE = /(?:\{[^}]*\}|<[^>]+>|%7[bB]|%7[dD]|%3[cC]|%3[eE]|\$\{[^}]+\}|\bYOUR_[A-Z0-9_]+\b|\bREPLACE_[A-Z0-9_]+\b)/;

const SENSITIVE_QUERY_KEY_RE =
  /(?:^|_|-)(?:token|key|apikey|api_key|secret|auth|password|passwd|sig|signature|access_token|session|credential)(?:$|_|-)/i;

const SHELL_LANGS = new Set([
  'bash',
  'sh',
  'zsh',
  'shell',
  'console',
  'fish',
  'powershell',
  'ps1',
  'cmd',
  'bat',
]);

const CONFIG_LANGS = new Set([
  'json',
  'jsonc',
  'json5',
  'yaml',
  'yml',
  'toml',
  'ini',
  'env',
  'dotenv',
  'conf',
  'nginx',
  'dockerfile',
  'hcl',
  'properties',
]);

const CLI_CMD_RE =
  /\b(?:claude|codex|gemini|agy|npx|npm|pnpm|yarn|node|python3?|pip3?|uv|uvx|cargo|go|docker|docker-compose|kubectl|helm|gh|git|curl|wget|brew|apt|apt-get|systemctl|journalctl|mcp-inspector|mcpdo|hexo|ssh|rsync|jq|rg|fd|fzf|tmux|vim|nvim)\s+(?:-[A-Za-z0-9-]+|[a-z0-9_./:@-]+)/i;

const CLI_FLAG_RE = /(?:^|\s)--[a-z][a-z0-9-]{1,30}(?:=|\s|$)/;

const VERSION_SEMVER_RE = /(?<![\d.])v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(?![\d.])/;
const VERSION_PKG_PIN_RE = /(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+@v?\d+\.\d+(?:\.\d+)?/i;
const VERSION_TOOL_RE =
  /\b(?:node(?:\.js)?|python|golang|rust|ubuntu|debian|docker|hexo|butterfly|claude\s*code|gemini|antigravity|mcp(?:\s+inspector)?|npm|pnpm|yarn|git|go)\s+v?\d+\.\d+(?:\.\d+)?\b/i;
const VERSION_VPREFIX_RE = /(?<![A-Za-z0-9._-])v\d+\.\d+(?:\.\d+)?(?![A-Za-z0-9._-])/;

const CONFIG_FILE_RE =
  /(?:^|[\s`'"(/])(?:settings\.json|mcp\.json|package\.json|tsconfig\.json|hooks\.json|composer\.json|_config(?:\.[a-z0-9_-]+)?\.ya?ml|docker-compose(?:\.[a-z0-9_-]+)?\.ya?ml|Dockerfile|pyproject\.toml|Cargo\.toml|CLAUDE\.md|AGENTS\.md|\.env(?:\.[a-z0-9_-]+)?|\.bashrc|\.zshrc|[a-z0-9_.-]+\.(?:ya?ml|toml|ini|conf|service|timer))(?=$|[\s`'")/,:;])/i;

function unquoteYaml(raw) {
  const s = String(raw ?? '').trim();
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

/**
 * Parse YAML front matter and return body plus exact 1-based bodyStartLine.
 */
export function parsePostMarkdown(raw) {
  const text = String(raw ?? '');
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') {
    return { fm: {}, body: text, bodyStartLine: 1, fmEndLine: 0 };
  }

  let endIdx = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') {
      endIdx = i;
      break;
    }
  }
  if (endIdx === -1) {
    return { fm: {}, body: text, bodyStartLine: 1, fmEndLine: 0 };
  }

  const fm = {};
  let currentListKey = null;
  for (let i = 1; i < endIdx; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const listM = line.match(/^\s+-\s+(.*)$/);
    if (listM && currentListKey) {
      fm[currentListKey].push(unquoteYaml(listM[1]));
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
      fm[key] = [];
      currentListKey = key;
    } else if (val.startsWith('[') && val.endsWith(']')) {
      currentListKey = null;
      fm[key] = val
        .slice(1, -1)
        .split(',')
        .map((item) => unquoteYaml(item))
        .filter(Boolean);
    } else {
      currentListKey = null;
      fm[key] = unquoteYaml(val);
    }
  }

  return {
    fm,
    body: lines.slice(endIdx + 1).join('\n'),
    bodyStartLine: endIdx + 2,
    fmEndLine: endIdx + 1,
  };
}

/**
 * Parse Hexo date/updated values reliably without host-timezone drift.
 * Naive timestamps (without explicit Z or offset) are interpreted in +08:00 (blog CST).
 */
export function parsePostDate(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const s = String(value ?? '').trim();
  if (!s) return null;

  // Date with explicit timezone offset or Z
  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // YYYY-MM-DD HH:mm(:ss)?
  const dtMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (dtMatch) {
    const [, y, m, d, hh = '00', mm = '00', ss = '00'] = dtMatch;
    const iso = `${y}-${m}-${d}T${hh}:${mm}:${ss}+08:00`;
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) {
      // Guard against calendar rollover such as 2026-02-31
      const check = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Shanghai',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(parsed);
      if (check === `${y}-${m}-${d}`) return parsed;
    }
    return null;
  }

  const fallback = new Date(s);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * Compute article age based on the newer of front matter `updated` and `date`.
 */
export function computeFreshnessAge(fm = {}, now = new Date(), staleDays = DEFAULT_STALE_DAYS) {
  const nowDate = now instanceof Date ? now : new Date(now);
  const publishedDate = parsePostDate(fm.date);
  const updatedDate = parsePostDate(fm.updated);

  let effectiveDate = null;
  let effectiveField = null;
  if (publishedDate && updatedDate) {
    if (updatedDate.getTime() >= publishedDate.getTime()) {
      effectiveDate = updatedDate;
      effectiveField = 'updated';
    } else {
      effectiveDate = publishedDate;
      effectiveField = 'date';
    }
  } else if (updatedDate) {
    effectiveDate = updatedDate;
    effectiveField = 'updated';
  } else if (publishedDate) {
    effectiveDate = publishedDate;
    effectiveField = 'date';
  }

  if (!effectiveDate || Number.isNaN(nowDate.getTime())) {
    return {
      publishedAt: publishedDate ? publishedDate.toISOString() : null,
      updatedAt: updatedDate ? updatedDate.toISOString() : null,
      effectiveDate: null,
      effectiveField: null,
      ageDays: null,
      isStale: false,
    };
  }

  const diffMs = nowDate.getTime() - effectiveDate.getTime();
  const ageDays = Math.max(0, Math.floor(diffMs / 86_400_000));
  return {
    publishedAt: publishedDate ? publishedDate.toISOString() : null,
    updatedAt: updatedDate ? updatedDate.toISOString() : null,
    effectiveDate: effectiveDate.toISOString().slice(0, 10),
    effectiveField,
    ageDays,
    isStale: ageDays > staleDays,
  };
}

/**
 * Check whether an IPv4 address string falls in private, loopback, link-local, or reserved space.
 */
export function isPrivateOrReservedIpv4(host) {
  const m = String(host || '').match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const parts = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (parts.some((n) => n < 0 || n > 255)) return true; // malformed dotted quad
  const [a, b, c] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 192 && b === 0 && c === 2) return true; // TEST-NET-1
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast & reserved
  return false;
}

/**
 * Check whether an IPv6 literal host (with or without brackets) is loopback/private/reserved.
 */
export function isPrivateOrReservedIpv6(host) {
  const raw = String(host || '').toLowerCase();
  const bare = raw.startsWith('[') && raw.endsWith(']') ? raw.slice(1, -1) : raw;
  if (!bare.includes(':')) return false;
  if (bare === '::1' || bare === '::' || bare === '0:0:0:0:0:0:0:1' || bare === '0:0:0:0:0:0:0:0') {
    return true;
  }
  // IPv4-mapped IPv6 ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (bare.startsWith('::ffff:')) {
    const tail = bare.slice('::ffff:'.length);
    if (isPrivateOrReservedIpv4(tail)) return true;
    const hexM = tail.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hexM) {
      const hi = parseInt(hexM[1], 16);
      const lo = parseInt(hexM[2], 16);
      const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      if (isPrivateOrReservedIpv4(ipv4)) return true;
    }
  }
  const firstHextet = bare.split(':')[0] || '';
  if (/^(?:fc|fd)[0-9a-f]{2}$/.test(firstHextet)) return true; // fc00::/7 ULA
  if (/^fe[89ab][0-9a-f]$/.test(firstHextet)) return true; // fe80::/10 link-local
  if (/^ff[0-9a-f]{2}$/.test(firstHextet)) return true; // multicast
  return false;
}

/**
 * Return true if the URL should be excluded from outbound external link checks
 * (invalid protocol, placeholder/example domain, private/loopback IP, own blog domain, or template token).
 */
export function isPlaceholderOrInternalUrl(rawUrl, options = {}) {
  const ownHosts = options.ownHosts instanceof Set ? options.ownHosts : DEFAULT_OWN_HOSTS;
  const raw = String(rawUrl || '').trim();
  if (!raw) return true;
  if (TEMPLATE_TOKEN_RE.test(raw)) return true;

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return true;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return true;
  }

  // Reject embedded credentials in URLs
  if (parsed.username || parsed.password) {
    return true;
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (!hostname) return true;

  if (ownHosts.has(hostname)) return true;
  if (EXACT_PLACEHOLDER_HOSTS.has(hostname)) return true;
  if (RESERVED_TLD_SUFFIXES.some((suffix) => hostname.endsWith(suffix))) return true;
  if (PLACEHOLDER_HOST_RE.test(hostname)) return true;

  // Reject bare IPv4 / IPv6 private/loopback/reserved addresses and numeric/octal IP encodings
  if (isPrivateOrReservedIpv4(hostname) || isPrivateOrReservedIpv6(hostname)) return true;
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(hostname)) return true;

  // Non-IP hostnames must have at least one dot and valid TLD-like tail
  if (!hostname.includes(':') && !hostname.includes('.')) return true;

  return false;
}

/**
 * Normalize an external URL for deduplication and probing (strip fragment, normalize origin).
 */
export function normalizeExternalUrl(rawUrl) {
  const parsed = new URL(String(rawUrl).trim());
  parsed.hash = '';
  // Strip default port implicitly handled by URL serialization
  return parsed.href;
}

/**
 * Redact potential sensitive query parameters before logging or sending to Feishu.
 */
export function sanitizeUrlForDisplay(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl));
    for (const [k] of parsed.searchParams) {
      if (SENSITIVE_QUERY_KEY_RE.test(k)) {
        parsed.searchParams.set(k, '<redacted>');
      }
    }
    return parsed.href;
  } catch {
    return String(rawUrl || '');
  }
}

/**
 * Replace inline code spans (`...`, ``...``) with spaces of equal length so URLs inside inline code are ignored.
 */
function maskInlineCode(line) {
  let out = '';
  let i = 0;
  while (i < line.length) {
    if (line[i] === '`') {
      let ticks = 0;
      while (i + ticks < line.length && line[i + ticks] === '`') ticks++;
      const delimiter = '`'.repeat(ticks);
      const closeIdx = line.indexOf(delimiter, i + ticks);
      if (closeIdx !== -1) {
        const spanLen = closeIdx + ticks - i;
        out += ' '.repeat(spanLen);
        i = closeIdx + ticks;
        continue;
      }
      out += delimiter;
      i += ticks;
      continue;
    }
    out += line[i];
    i++;
  }
  return out;
}

/**
 * Trim trailing punctuation from a bare URL while preserving balanced parentheses (e.g. Wikipedia URLs).
 */
function trimTrailingUrlPunctuation(raw) {
  let url = String(raw || '').trim();
  // Strip wrapping angle brackets if present
  if (url.startsWith('<') && url.endsWith('>')) {
    url = url.slice(1, -1).trim();
  }

  const trailingSimple = /(?:[.,;:!?'"""''》〉】」』）、，。；：！？>*~|]+|__+)$/;
  while (url.length > 0) {
    const prev = url;
    url = url.replace(trailingSimple, '');
    // Handle unbalanced closing parentheses or brackets
    if (url.endsWith(')')) {
      const openCount = (url.match(/\(/g) || []).length;
      const closeCount = (url.match(/\)/g) || []).length;
      if (closeCount > openCount) {
        url = url.slice(0, -1);
      }
    }
    if (url.endsWith(']')) {
      const openCount = (url.match(/\[/g) || []).length;
      const closeCount = (url.match(/\]/g) || []).length;
      if (closeCount > openCount) {
        url = url.slice(0, -1);
      }
    }
    if (url === prev) break;
  }
  return url;
}

/**
 * Extract Markdown inline link targets `[text](target)` supporting balanced parens in target.
 */
function extractMarkdownInlineLinks(line) {
  const matches = [];
  let i = 0;
  while (i < line.length) {
    const open = line.indexOf('](', i);
    if (open === -1) break;
    let j = open + 2;
    while (j < line.length && /\s/.test(line[j])) j++;

    let rawTarget = '';
    if (line[j] === '<') {
      const gt = line.indexOf('>', j + 1);
      if (gt !== -1) {
        rawTarget = line.slice(j + 1, gt).trim();
        const closeParen = line.indexOf(')', gt + 1);
        i = closeParen !== -1 ? closeParen + 1 : gt + 1;
        matches.push({ raw: rawTarget, start: open, end: i });
        continue;
      }
    }

    let depth = 1;
    const startTarget = j;
    while (j < line.length && depth > 0) {
      const ch = line[j];
      if (ch === '\\' && j + 1 < line.length) {
        j += 2;
        continue;
      }
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      if (depth > 0) j++;
    }
    if (depth === 0) {
      const inner = line.slice(startTarget, j).trim();
      // Separate optional title: url "title" or url 'title'
      const firstToken = inner.split(/\s+/)[0] || '';
      matches.push({ raw: firstToken, start: open, end: j + 1 });
      i = j + 1;
    } else {
      i = open + 2;
    }
  }
  return matches;
}

/**
 * Extract external outbound URLs from a single Markdown document with exact 1-based line numbers.
 * Ignores front matter, fenced code blocks, inline code spans, HTML comments,
 * placeholder/internal domains, and the blog's own domain.
 */
export function extractOutboundUrls(rawMarkdown, options = {}) {
  const ownHosts = options.ownHosts instanceof Set ? options.ownHosts : DEFAULT_OWN_HOSTS;
  const lines = String(rawMarkdown ?? '').split(/\r?\n/);
  const { fmEndLine } = parsePostMarkdown(rawMarkdown);

  const results = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let inHtmlComment = false;

  for (let idx = fmEndLine; idx < lines.length; idx++) {
    const lineNumber = idx + 1;
    const rawLine = lines[idx];

    // Track fenced code blocks (``` or ~~~)
    if (!inFence) {
      const openFence = rawLine.match(/^\s{0,3}(`{3,}|~{3,})/);
      if (openFence) {
        inFence = true;
        fenceChar = openFence[1][0];
        fenceLen = openFence[1].length;
        continue;
      }
    } else {
      const closeRe = new RegExp(`^\\s{0,3}${fenceChar}{${fenceLen},}\\s*$`);
      if (closeRe.test(rawLine)) {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
      }
      continue;
    }

    // Strip HTML comments (single-line and multi-line)
    let working = rawLine;
    if (inHtmlComment) {
      const closeComment = working.indexOf('-->');
      if (closeComment === -1) continue;
      working = working.slice(closeComment + 3);
      inHtmlComment = false;
    }
    while (true) {
      const openComment = working.indexOf('<!--');
      if (openComment === -1) break;
      const closeComment = working.indexOf('-->', openComment + 4);
      if (closeComment === -1) {
        working = working.slice(0, openComment);
        inHtmlComment = true;
        break;
      }
      working = working.slice(0, openComment) + ' '.repeat(closeComment + 3 - openComment) + working.slice(closeComment + 3);
    }

    // Ignore inline code spans
    const cleaned = maskInlineCode(working);
    if (!/https?:\/\//i.test(cleaned)) continue;

    const lineCandidates = [];
    const consumedRanges = [];
    const recordCandidate = (rawUrl, start, end) => {
      if (start !== undefined && end !== undefined) {
        consumedRanges.push([start, end]);
      }
      const trimmed = trimTrailingUrlPunctuation(rawUrl);
      if (!/^https?:\/\//i.test(trimmed)) return;
      if (isPlaceholderOrInternalUrl(trimmed, { ownHosts })) return;
      let normalized;
      try {
        normalized = normalizeExternalUrl(trimmed);
      } catch {
        return;
      }
      lineCandidates.push(normalized);
    };

    // 1. Reference link definitions: [id]: https://...
    const refDef = cleaned.match(/^\s*\[[^\]]+\]:\s*<?(https?:\/\/\S+)>?/i);
    if (refDef) {
      const start = cleaned.indexOf(refDef[1]);
      recordCandidate(refDef[1], start, start + refDef[1].length);
    }

    // 2. Markdown inline links/images: [text](https://...)
    for (const m of extractMarkdownInlineLinks(cleaned)) {
      recordCandidate(m.raw, m.start, m.end);
    }

    // 3. HTML attributes: href="..." / src="..."
    for (const m of cleaned.matchAll(/\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      const attrVal = m[1] ?? m[2] ?? '';
      recordCandidate(attrVal, m.index, m.index + m[0].length);
    }

    // 4. Bare URLs not already consumed by structured link syntax (ASCII URL chars stop cleanly at CJK prose/punctuation)
    for (const m of cleaned.matchAll(
      /https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'*+,;=%]+(?:\([A-Za-z0-9\-._~:/?#[\]@!$&'*+,;=%]*\)[A-Za-z0-9\-._~:/?#[\]@!$&'*+,;=%]*)*/gi
    )) {
      const start = m.index;
      const end = start + m[0].length;
      const overlaps = consumedRanges.some(([s, e]) => start < e && end > s);
      if (!overlaps) {
        recordCandidate(m[0], start, end);
      }
    }

    // Deduplicate same URL occurring multiple times on the exact same line
    const seenOnLine = new Set();
    for (const url of lineCandidates) {
      if (seenOnLine.has(url)) continue;
      seenOnLine.add(url);
      results.push({ url, line: lineNumber });
    }
  }

  return results;
}

/**
 * Detect high-volatility evergreen content signals: CLI usage, explicit versions, and config snippets/files.
 */
export function detectVolatileSignals(rawBody, fm = {}) {
  const lines = String(rawBody ?? '').split(/\r?\n/);
  const evidence = { cli: [], version: [], config: [] };
  const addEvidence = (bucket, sample) => {
    const clean = String(sample || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!clean) return;
    if (!evidence[bucket].includes(clean) && evidence[bucket].length < 3) {
      evidence[bucket].push(clean);
    }
  };

  // Check front matter title & description
  const metaText = `${fm.title || ''} ${fm.description || ''}`;
  if (/\bCLI\b|命令行/i.test(metaText)) {
    addEvidence('cli', fm.title || 'CLI');
  }
  const metaVer =
    metaText.match(VERSION_PKG_PIN_RE) ||
    metaText.match(VERSION_TOOL_RE) ||
    metaText.match(VERSION_SEMVER_RE) ||
    metaText.match(VERSION_VPREFIX_RE);
  if (metaVer) {
    addEvidence('version', metaVer[0]);
  }
  const metaCfg = metaText.match(CONFIG_FILE_RE);
  if (metaCfg) {
    addEvidence('config', metaCfg[0].trim());
  }

  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let fenceLang = '';

  for (const rawLine of lines) {
    if (!inFence) {
      const openFence = rawLine.match(/^\s{0,3}(`{3,}|~{3,})\s*([A-Za-z0-9_+.-]*)/);
      if (openFence) {
        inFence = true;
        fenceChar = openFence[1][0];
        fenceLen = openFence[1].length;
        fenceLang = (openFence[2] || '').toLowerCase();
        if (CONFIG_LANGS.has(fenceLang)) {
          addEvidence('config', `fence:${fenceLang}`);
        }
        continue;
      }
    } else {
      const closeRe = new RegExp(`^\\s{0,3}${fenceChar}{${fenceLen},}\\s*$`);
      if (closeRe.test(rawLine)) {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
        fenceLang = '';
        continue;
      }

      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) continue;

      if (SHELL_LANGS.has(fenceLang)) {
        const cliM = trimmed.match(CLI_CMD_RE) || (CLI_FLAG_RE.test(trimmed) ? [trimmed] : null);
        if (cliM) addEvidence('cli', cliM[0]);
      }

      // Version pins inside code blocks (exclude IP addresses)
      const pkgM = trimmed.match(VERSION_PKG_PIN_RE);
      if (pkgM) addEvidence('version', pkgM[0]);
      else {
        const semM = trimmed.match(VERSION_SEMVER_RE);
        if (semM && !isPrivateOrReservedIpv4(semM[1])) {
          addEvidence('version', semM[0]);
        }
      }

      const cfgM = trimmed.match(CONFIG_FILE_RE);
      if (cfgM) addEvidence('config', cfgM[0].trim());
      continue;
    }

    // Outside fenced code blocks: inspect inline code spans & prose
    for (const inlineM of rawLine.matchAll(/`([^`]+)`/g)) {
      const code = inlineM[1].trim();
      if (CLI_CMD_RE.test(code) || /^--[a-z][a-z0-9-]+/i.test(code)) {
        addEvidence('cli', code);
      }
      const pkgM = code.match(VERSION_PKG_PIN_RE);
      const semM = code.match(VERSION_SEMVER_RE);
      const vM = code.match(VERSION_VPREFIX_RE);
      if (pkgM) addEvidence('version', pkgM[0]);
      else if (semM && !isPrivateOrReservedIpv4(semM[1])) addEvidence('version', semM[0]);
      else if (vM) addEvidence('version', vM[0]);

      const cfgM = code.match(CONFIG_FILE_RE);
      if (cfgM) addEvidence('config', cfgM[0].trim());
    }

    const toolVer = rawLine.match(VERSION_TOOL_RE);
    if (toolVer) addEvidence('version', toolVer[0]);
    const proseCfg = rawLine.match(CONFIG_FILE_RE);
    if (proseCfg) addEvidence('config', proseCfg[0].trim());
  }

  const signals = [];
  if (evidence.cli.length > 0) signals.push('cli');
  if (evidence.version.length > 0) signals.push('version');
  if (evidence.config.length > 0) signals.push('config');

  return {
    signals,
    isHighVolatility: signals.length > 0,
    evidence,
  };
}

/**
 * Analyze a single post document (pure function).
 */
export function analyzePostContent(rawMarkdown, filePath, options = {}) {
  const staleDays = options.staleDays ?? DEFAULT_STALE_DAYS;
  const now = options.now ?? new Date();
  const ownHosts = options.ownHosts instanceof Set ? options.ownHosts : DEFAULT_OWN_HOSTS;

  const { fm, body } = parsePostMarkdown(rawMarkdown);
  const age = computeFreshnessAge(fm, now, staleDays);
  const volatility = detectVolatileSignals(body, fm);
  const outboundUrls = extractOutboundUrls(rawMarkdown, { ownHosts });

  return {
    file: String(filePath).replace(/\\/g, '/'),
    title: String(fm.title || path.basename(String(filePath), '.md')),
    date: age.publishedAt,
    updated: age.updatedAt,
    effectiveDate: age.effectiveDate,
    effectiveField: age.effectiveField,
    ageDays: age.ageDays,
    isStale: age.isStale,
    signals: volatility.signals,
    isHighVolatility: volatility.isHighVolatility,
    evidence: volatility.evidence,
    needsRefresh: age.isStale && volatility.isHighVolatility,
    outboundUrls,
  };
}

/**
 * Safely walk Markdown files under postsDir, ignoring symlinks that escape the root boundary
 * and guarding against cyclic directory symlinks.
 */
export function walkMarkdownSafe(postsDir) {
  const resolvedRoot = fs.realpathSync(path.resolve(postsDir));
  const out = [];
  const visitedDirs = new Set();

  function walk(currentDir) {
    if (visitedDirs.has(currentDir)) return;
    visitedDirs.add(currentDir);

    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(currentDir, entry.name);
      // Guard against symlink escape outside postsDir
      if (entry.isSymbolicLink()) {
        let target;
        try {
          target = fs.realpathSync(full);
        } catch {
          continue;
        }
        if (target !== resolvedRoot && !target.startsWith(resolvedRoot + path.sep)) {
          continue;
        }
        const st = fs.statSync(target);
        if (st.isDirectory()) walk(target);
        else if (st.isFile() && entry.name.endsWith('.md')) out.push(target);
        continue;
      }

      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        out.push(full);
      }
    }
  }

  walk(resolvedRoot);
  return out.sort();
}

/**
 * Scan all Markdown posts in postsDir and build offline freshness + deduplicated outbound URL inventory.
 */
export function scanPostsDirectory(postsDir, options = {}) {
  const staleDays = options.staleDays ?? DEFAULT_STALE_DAYS;
  const now = options.now ?? new Date();
  const ownHosts = options.ownHosts instanceof Set ? options.ownHosts : DEFAULT_OWN_HOSTS;
  const repoRoot = options.repoRoot ? path.resolve(options.repoRoot) : null;

  const resolvedDir = path.resolve(postsDir);
  if (!fs.existsSync(resolvedDir) || !fs.statSync(resolvedDir).isDirectory()) {
    throw new Error(`Posts directory not found: ${postsDir}`);
  }

  const realRoot = fs.realpathSync(resolvedDir);
  const realRepoRoot = repoRoot && fs.existsSync(repoRoot) ? fs.realpathSync(repoRoot) : null;
  const files = walkMarkdownSafe(realRoot);

  const posts = [];
  const urlMap = new Map(); // normalizedUrl -> { url, occurrences: [{ file, line, title }] }

  for (const absFile of files) {
    const raw = fs.readFileSync(absFile, 'utf8');
    const relPath =
      realRepoRoot && absFile.startsWith(realRepoRoot + path.sep)
        ? path.relative(realRepoRoot, absFile).replace(/\\/g, '/')
        : path.relative(realRoot, absFile).replace(/\\/g, '/');

    const post = analyzePostContent(raw, relPath, { staleDays, now, ownHosts });
    posts.push(post);

    for (const hit of post.outboundUrls) {
      let entry = urlMap.get(hit.url);
      if (!entry) {
        entry = { url: hit.url, occurrences: [] };
        urlMap.set(hit.url, entry);
      }
      entry.occurrences.push({
        file: post.file,
        line: hit.line,
        title: post.title,
      });
    }
  }

  const stalePosts = posts
    .filter((p) => p.needsRefresh)
    .sort((a, b) => {
      if (b.ageDays !== a.ageDays) return b.ageDays - a.ageDays;
      if (b.signals.length !== a.signals.length) return b.signals.length - a.signals.length;
      return a.file.localeCompare(b.file);
    })
    .map((p) => ({
      file: p.file,
      title: p.title,
      effectiveDate: p.effectiveDate,
      effectiveField: p.effectiveField,
      ageDays: p.ageDays,
      signals: p.signals,
      evidence: p.evidence,
    }));

  const links = Array.from(urlMap.values())
    .sort((a, b) => a.url.localeCompare(b.url))
    .map((entry) => ({
      url: entry.url,
      occurrences: entry.occurrences.sort((a, b) =>
        a.file === b.file ? a.line - b.line : a.file.localeCompare(b.file)
      ),
    }));

  return {
    scannedAt: (now instanceof Date ? now : new Date(now)).toISOString(),
    staleDays,
    summary: {
      totalPosts: posts.length,
      staleHighVolatilityPosts: stalePosts.length,
      uniqueExternalUrls: links.length,
      totalUrlOccurrences: links.reduce((sum, item) => sum + item.occurrences.length, 0),
    },
    stalePosts,
    links,
  };
}

/**
 * Classify an HTTP status code into ok / broken / blocked / warn.
 * 403 & 429 (anti-bot / rate-limit) and 401 are classified as 'blocked', never false-positive 'broken'.
 * Only true 404 & 410 are marked 'broken'.
 */
export function classifyHttpStatus(status) {
  const code = Number(status);
  if (!Number.isFinite(code) || code <= 0) {
    return { status: 'warn', reason: 'invalid_http_status' };
  }
  if (code >= 200 && code < 300) {
    return { status: 'ok', reason: `http_${code}` };
  }
  if (code === 404 || code === 410) {
    return { status: 'broken', reason: `http_${code}` };
  }
  if (code === 401 || code === 403 || code === 429) {
    return { status: 'blocked', reason: `http_${code}` };
  }
  if (code >= 300 && code < 400) {
    return { status: 'warn', reason: `http_${code}_redirect` };
  }
  return { status: 'warn', reason: `http_${code}` };
}

/**
 * Classify a fetch network/transport error into broken (DNS failure), timeout, or warn.
 */
export function classifyNetworkError(err) {
  const name = String(err?.name || '');
  const code = String(err?.code || err?.cause?.code || '').toUpperCase();
  const message = String(err?.message || '') + ' ' + String(err?.cause?.message || '');

  if (
    code === 'ENOTFOUND' ||
    code === 'EAI_NONAME' ||
    code === 'ERR_DNS_LOOKUP_FAILED' ||
    /\b(?:ENOTFOUND|EAI_NONAME|getaddrinfo\s+ENOTFOUND)\b/i.test(message)
  ) {
    return { status: 'broken', reason: 'dns_error', detail: code || 'ENOTFOUND' };
  }

  if (
    name === 'TimeoutError' ||
    name === 'AbortError' ||
    code === 'ETIMEDOUT' ||
    code === 'UND_ERR_CONNECT_TIMEOUT' ||
    code === 'UND_ERR_HEADERS_TIMEOUT' ||
    code === 'UND_ERR_BODY_TIMEOUT' ||
    /\b(?:timed?\s*out|aborted|timeout)\b/i.test(message)
  ) {
    return { status: 'timeout', reason: 'timeout', detail: code || name || 'timeout' };
  }

  return {
    status: 'warn',
    reason: 'network_error',
    detail: code || name || 'fetch_failed',
  };
}

function cancelResponseBody(res) {
  try {
    if (res?.body && typeof res.body.cancel === 'function') {
      res.body.cancel().catch(() => {});
    }
  } catch {
    // Ignore body cancellation failure
  }
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/**
 * Probe a single external URL: HEAD first, falling back to GET when HEAD fails or returns non-2xx.
 * Handles redirects manually with per-hop SSRF validation and redirect loop cap.
 */
export async function probeUrl(url, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const userAgent = options.userAgent || DEFAULT_USER_AGENT;
  const ownHosts = options.ownHosts instanceof Set ? options.ownHosts : DEFAULT_OWN_HOSTS;
  const maxRedirects = options.maxRedirects ?? MAX_REDIRECTS;

  // Defense-in-depth SSRF/placeholder guard before any network call
  if (isPlaceholderOrInternalUrl(url, { ownHosts })) {
    return {
      url,
      status: 'warn',
      httpStatus: null,
      method: null,
      reason: 'unsafe_or_placeholder_url',
    };
  }

  const makeRequest = async (initialMethod) => {
    let currentUrl = url;
    let method = initialMethod;

    for (let hop = 0; hop <= maxRedirects; hop++) {
      const controller = new AbortController();
      const timer = setTimeout(
        () => controller.abort(new DOMException('Request timeout', 'TimeoutError')),
        timeoutMs
      );
      let res;
      try {
        res = await fetchImpl(currentUrl, {
          method,
          redirect: 'manual',
          headers: {
            'user-agent': userAgent,
            accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          },
          signal: controller.signal,
        });
        cancelResponseBody(res);
      } catch (err) {
        return { ok: false, err };
      } finally {
        clearTimeout(timer);
      }

      if (REDIRECT_STATUSES.has(res.status)) {
        const location = res.headers?.get?.('location') || '';
        if (!location) {
          return { ok: true, httpStatus: res.status };
        }
        if (hop === maxRedirects) {
          return { ok: false, specialStatus: 'warn', specialReason: 'too_many_redirects' };
        }
        let nextUrl;
        try {
          nextUrl = new URL(location, currentUrl).href;
        } catch {
          return { ok: false, specialStatus: 'warn', specialReason: 'invalid_redirect_location' };
        }
        // Validate every redirect hop against private/loopback/non-http(s) targets (allow ownHosts on redirect)
        if (isPlaceholderOrInternalUrl(nextUrl, { ownHosts: new Set() })) {
          return { ok: false, specialStatus: 'warn', specialReason: 'unsafe_redirect_target' };
        }
        currentUrl = nextUrl;
        if (res.status === 303 && method === 'HEAD') {
          method = 'GET';
        }
        continue;
      }

      return { ok: true, httpStatus: res.status };
    }

    return { ok: false, specialStatus: 'warn', specialReason: 'too_many_redirects' };
  };

  // Step 1: Try HEAD
  const headRes = await makeRequest('HEAD');
  if (headRes.ok && headRes.httpStatus >= 200 && headRes.httpStatus < 300) {
    return {
      url,
      status: 'ok',
      httpStatus: headRes.httpStatus,
      method: 'HEAD',
      reason: `http_${headRes.httpStatus}`,
    };
  }

  if (!headRes.ok && headRes.specialReason) {
    return {
      url,
      status: headRes.specialStatus,
      httpStatus: null,
      method: 'HEAD',
      reason: headRes.specialReason,
    };
  }

  // If HEAD hit a hard DNS failure, avoid burning a second DNS lookup
  if (!headRes.ok) {
    const headErrClass = classifyNetworkError(headRes.err);
    if (headErrClass.reason === 'dns_error') {
      return {
        url,
        status: headErrClass.status,
        httpStatus: null,
        method: 'HEAD',
        reason: headErrClass.reason,
        detail: headErrClass.detail,
      };
    }
  }

  // Step 2: Fallback to GET
  const getRes = await makeRequest('GET');
  if (getRes.ok) {
    const classified = classifyHttpStatus(getRes.httpStatus);
    return {
      url,
      status: classified.status,
      httpStatus: getRes.httpStatus,
      method: 'GET',
      reason: classified.reason,
      fallbackFromHead: true,
    };
  }

  if (getRes.specialReason) {
    return {
      url,
      status: getRes.specialStatus,
      httpStatus: null,
      method: 'GET',
      reason: getRes.specialReason,
      fallbackFromHead: true,
    };
  }

  const errClass = classifyNetworkError(getRes.err);
  return {
    url,
    status: errClass.status,
    httpStatus: null,
    method: 'GET',
    reason: errClass.reason,
    detail: errClass.detail,
    fallbackFromHead: true,
  };
}

/**
 * Probe deduplicated outbound links with controlled concurrency.
 */
export async function checkLinksConcurrently(links, options = {}) {
  const list = Array.isArray(links) ? links : [];
  const rawConcurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const concurrency = Math.max(1, Math.min(MAX_CONCURRENCY, Math.floor(Number(rawConcurrency) || DEFAULT_CONCURRENCY)));

  const results = new Array(list.length);
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= list.length) break;
      const item = list[idx];
      const probe = await probeUrl(item.url, options);
      results[idx] = {
        ...probe,
        occurrences: item.occurrences || [],
      };
    }
  }

  const workerCount = Math.min(concurrency, list.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  const counts = {
    total: results.length,
    ok: 0,
    broken: 0,
    blocked: 0,
    timeout: 0,
    warn: 0,
  };
  for (const r of results) {
    if (r.status === 'ok') counts.ok++;
    else if (r.status === 'broken') counts.broken++;
    else if (r.status === 'blocked') counts.blocked++;
    else if (r.status === 'timeout') counts.timeout++;
    else counts.warn++;
  }

  return {
    checked: true,
    concurrency,
    counts,
    results,
    broken: results.filter((r) => r.status === 'broken'),
    blocked: results.filter((r) => r.status === 'blocked'),
    timeout: results.filter((r) => r.status === 'timeout'),
    warn: results.filter((r) => r.status === 'warn'),
  };
}

function escapeFeishuMd(str) {
  return String(str || '').replace(/([\[\]()*`])/g, '\\$1');
}

function truncateText(str, max = 60) {
  const clean = String(str || '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/**
 * Build a concise Feishu interactive card summarizing stale high-volatility posts and link check status.
 */
export function buildFeishuFreshnessCard(report) {
  const summary = report?.summary || {};
  const stalePosts = Array.isArray(report?.stalePosts) ? report.stalePosts : [];
  const linkCheck = report?.linkCheck || null;
  const broken = Array.isArray(linkCheck?.broken) ? linkCheck.broken : [];
  const blocked = Array.isArray(linkCheck?.blocked) ? linkCheck.blocked : [];
  const timeout = Array.isArray(linkCheck?.timeout) ? linkCheck.timeout : [];

  const hasBroken = broken.length > 0;
  const hasAttention = stalePosts.length > 0 || blocked.length > 0 || timeout.length > 0;
  const template = hasBroken ? 'red' : hasAttention ? 'orange' : 'green';

  const title = hasBroken
    ? `🚨 内容腐烂与外链巡检 · 发现 ${broken.length} 条死链`
    : hasAttention
      ? `🗓️ 内容腐烂与外链巡检 · ${stalePosts.length} 篇高时效待刷新`
      : '✅ 内容腐烂与外链巡检 · 全部健康';

  const overviewLines = [
    `**扫描文章**：${summary.totalPosts ?? 0} 篇 ｜ **超 ${report?.staleDays ?? DEFAULT_STALE_DAYS} 天高时效文章**：${stalePosts.length} 篇`,
    `**外部出站链接**：${summary.uniqueExternalUrls ?? 0} 条（去重，共 ${summary.totalUrlOccurrences ?? 0} 处引用）`,
  ];

  if (linkCheck?.checked) {
    const c = linkCheck.counts || {};
    overviewLines.push(
      `**外链探测**：正常 ${c.ok ?? 0} ｜ 死链(broken) ${c.broken ?? 0} ｜ 反爬拦截(blocked) ${c.blocked ?? 0} ｜ 超时 ${c.timeout ?? 0} ｜ 其他告警 ${c.warn ?? 0}`
    );
  } else {
    overviewLines.push('**外链探测**：离线模式（未启用 `--check-links`）');
  }

  const elements = [{ tag: 'markdown', content: overviewLines.join('\n') }];

  if (broken.length > 0) {
    elements.push({ tag: 'hr' });
    const lines = ['**❌ 真实死链清单（404 / 410 / DNS 失败）**'];
    for (const item of broken.slice(0, 10)) {
      const safeUrl = sanitizeUrlForDisplay(item.url);
      const locs = (item.occurrences || [])
        .slice(0, 3)
        .map((o) => `\`${o.file}:${o.line}\``)
        .join(', ');
      const extra = (item.occurrences || []).length > 3 ? ` 等 ${item.occurrences.length} 处` : '';
      lines.push(`• \`${item.reason}\` ${escapeFeishuMd(truncateText(safeUrl, 80))} → ${locs}${extra}`);
    }
    if (broken.length > 10) {
      lines.push(`… 其余 ${broken.length - 10} 条请查看完整日志`);
    }
    elements.push({ tag: 'markdown', content: lines.join('\n') });
  }

  if (stalePosts.length > 0) {
    elements.push({ tag: 'hr' });
    const lines = [`**⏳ 超 ${report?.staleDays ?? DEFAULT_STALE_DAYS} 天高时效常青刷新清单（CLI/版本/配置）**`];
    for (const post of stalePosts.slice(0, 10)) {
      const sigLabel = (post.signals || []).join('/');
      lines.push(
        `• **${post.ageDays} 天** [${sigLabel}] ${escapeFeishuMd(truncateText(post.title, 44))}（\`${post.file}\`）`
      );
    }
    if (stalePosts.length > 10) {
      lines.push(`… 其余 ${stalePosts.length - 10} 篇请查看完整报告`);
    }
    elements.push({ tag: 'markdown', content: lines.join('\n') });
  }

  elements.push({
    tag: 'note',
    elements: [
      {
        tag: 'plain_text',
        content: `扫描时间：${report?.scannedAt || new Date().toISOString()} · 403/429 反爬已自动归类为 blocked 不计入死链`,
      },
    ],
  });

  return {
    config: { wide_screen_mode: true, enable_forward: true },
    header: {
      template,
      title: { tag: 'plain_text', content: title },
    },
    elements,
  };
}

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function isNonNegativeSafeInt(val) {
  return typeof val === 'number' && Number.isSafeInteger(val) && val >= 0;
}

/**
 * Build a lightweight JSON snapshot from an active --check-links result.
 * Intentionally excludes the redundant `ok` URL list and redacts sensitive URL query parameters.
 */
export function buildLinkCheckSnapshot(linkCheck, options = {}) {
  if (!linkCheck || linkCheck.checked !== true) {
    throw new Error('Cannot build link-check snapshot without active link probe results (--check-links)');
  }

  const rawCheckedAt = options.checkedAt ?? new Date();
  const checkedDate = rawCheckedAt instanceof Date ? rawCheckedAt : new Date(rawCheckedAt);
  if (Number.isNaN(checkedDate.getTime())) {
    throw new Error(`Invalid checkedAt timestamp: ${options.checkedAt}`);
  }

  const maxSourcesRaw = options.maxSourcesPerUrl ?? MAX_SNAPSHOT_SOURCES_PER_URL;
  const maxSources =
    Number.isSafeInteger(Number(maxSourcesRaw)) && Number(maxSourcesRaw) > 0
      ? Number(maxSourcesRaw)
      : MAX_SNAPSHOT_SOURCES_PER_URL;

  const counts = linkCheck.counts || {};
  const ok = Math.max(0, Math.floor(Number(counts.ok || 0)));
  const brokenCount = Math.max(0, Math.floor(Number(counts.broken || 0)));
  const blocked = Math.max(0, Math.floor(Number(counts.blocked || 0)));
  const warn =
    Math.max(0, Math.floor(Number(counts.warn || 0))) +
    Math.max(0, Math.floor(Number(counts.timeout || 0)));
  const total = Math.max(
    0,
    Math.floor(Number(counts.total ?? ok + brokenCount + blocked + warn))
  );

  const brokenList = Array.isArray(linkCheck.broken) ? linkCheck.broken : [];
  const broken = brokenList.map((item) => {
    const httpStatus =
      Number.isSafeInteger(item?.httpStatus) && item.httpStatus > 0 ? item.httpStatus : null;
    const reason = String(item?.reason || '').trim();
    const detail = String(item?.detail || '').trim();
    const error =
      detail && reason && !reason.includes(detail)
        ? `${reason}: ${detail}`
        : reason || detail || (httpStatus ? `http_${httpStatus}` : 'broken');

    const rawOccurrences = Array.isArray(item?.occurrences) ? item.occurrences : [];
    const seen = new Set();
    const sources = [];
    for (const occ of rawOccurrences) {
      const file = String(occ?.file || '').replace(/\\/g, '/').trim();
      if (!file) continue;
      const line = Number.isSafeInteger(occ?.line) && occ.line > 0 ? occ.line : null;
      const ref = line ? `${file}:${line}` : file;
      if (seen.has(ref)) continue;
      seen.add(ref);
      sources.push(ref);
      if (sources.length >= maxSources) break;
    }

    return {
      url: sanitizeUrlForDisplay(String(item?.url || '').trim()),
      status: httpStatus,
      error,
      sources,
    };
  });

  return {
    checkedAt: checkedDate.toISOString(),
    summary: {
      total,
      ok,
      broken: brokenCount,
      blocked,
      warn,
    },
    broken,
  };
}

/**
 * Validate and normalize a link-check snapshot object.
 * Strips any unexpected/redundant keys (such as an `ok` list) and rejects malformed shapes.
 */
export function validateLinkCheckSnapshot(raw) {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'snapshot root must be a JSON object' };
  }

  if (typeof raw.checkedAt !== 'string' || !raw.checkedAt.trim() || !Number.isFinite(Date.parse(raw.checkedAt))) {
    return { ok: false, error: 'checkedAt must be a valid ISO timestamp string' };
  }

  if (!isPlainObject(raw.summary)) {
    return { ok: false, error: 'summary must be an object' };
  }

  const summaryKeys = ['total', 'ok', 'broken', 'blocked', 'warn'];
  const summary = {};
  for (const key of summaryKeys) {
    const val = raw.summary[key];
    if (!isNonNegativeSafeInt(val)) {
      return { ok: false, error: `summary.${key} must be a non-negative integer` };
    }
    summary[key] = val;
  }

  if (!Array.isArray(raw.broken)) {
    return { ok: false, error: 'broken must be an array' };
  }

  const broken = [];
  for (let idx = 0; idx < raw.broken.length; idx++) {
    const item = raw.broken[idx];
    if (!isPlainObject(item)) {
      return { ok: false, error: `broken[${idx}] must be an object` };
    }
    const rawUrl = typeof item.url === 'string' ? item.url.trim() : '';
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
      return { ok: false, error: `broken[${idx}].url must be a valid http(s) URL string` };
    }
    let status = null;
    if (item.status !== null && item.status !== undefined) {
      if (typeof item.status !== 'number' || !Number.isSafeInteger(item.status) || item.status <= 0) {
        return { ok: false, error: `broken[${idx}].status must be a positive integer or null` };
      }
      status = item.status;
    }
    let error = null;
    if (item.error !== null && item.error !== undefined) {
      if (typeof item.error !== 'string') {
        return { ok: false, error: `broken[${idx}].error must be a string or null` };
      }
      error = item.error.trim();
    }
    if (!Array.isArray(item.sources)) {
      return { ok: false, error: `broken[${idx}].sources must be an array of strings` };
    }
    const seenSources = new Set();
    const sources = [];
    for (let sIdx = 0; sIdx < item.sources.length; sIdx++) {
      const s = item.sources[sIdx];
      if (typeof s !== 'string' || !s.trim()) {
        return { ok: false, error: `broken[${idx}].sources[${sIdx}] must be a non-empty string` };
      }
      const clean = s.trim();
      if (!seenSources.has(clean)) {
        seenSources.add(clean);
        sources.push(clean);
      }
    }
    broken.push({
      url: sanitizeUrlForDisplay(rawUrl),
      status,
      error,
      sources,
    });
  }

  return {
    ok: true,
    value: {
      checkedAt: raw.checkedAt.trim(),
      summary,
      broken,
    },
  };
}

export function normalizeLinkCheckSnapshot(raw) {
  const res = validateLinkCheckSnapshot(raw);
  return res.ok ? res.value : null;
}

/**
 * Atomically write a validated link-check snapshot to disk (temp file + rename).
 */
export function writeLinkCheckSnapshot(snapshot, snapshotPath) {
  if (typeof snapshotPath !== 'string' || !snapshotPath.trim() || snapshotPath.includes('\0')) {
    throw new Error('Invalid snapshot output path: must be non-empty and contain no NUL bytes');
  }
  const validated = validateLinkCheckSnapshot(snapshot);
  if (!validated.ok) {
    throw new Error(`Invalid link-check snapshot payload: ${validated.error}`);
  }
  const resolved = path.resolve(snapshotPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  const tmpPath = `${resolved}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2, 8)}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(validated.value, null, 2) + '\n', 'utf8');
    fs.renameSync(tmpPath, resolved);
  } catch (err) {
    try {
      fs.rmSync(tmpPath, { force: true });
    } catch {
      // Ignore temp cleanup failure
    }
    throw err;
  }
  return resolved;
}

/**
 * Read and validate a persisted link-check snapshot from disk.
 * Returns null silently when the file does not exist; logs a warning and returns null on read/parse/schema errors.
 */
export function loadLinkCheckSnapshot(snapshotPath, { logger = console } = {}) {
  if (typeof snapshotPath !== 'string' || !snapshotPath.trim()) {
    return null;
  }
  if (!fs.existsSync(snapshotPath)) {
    return null;
  }

  let rawText;
  try {
    rawText = fs.readFileSync(snapshotPath, 'utf8');
  } catch (err) {
    logger?.warn?.(`[stats] Failed to read link-check snapshot (${snapshotPath}): ${err?.message || err}`);
    return null;
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    logger?.warn?.(`[stats] Failed to parse link-check snapshot JSON (${snapshotPath}): ${err?.message || err}`);
    return null;
  }

  const validated = validateLinkCheckSnapshot(parsed);
  if (!validated.ok) {
    logger?.warn?.(`[stats] Invalid link-check snapshot format (${snapshotPath}): ${validated.error}`);
    return null;
  }

  return validated.value;
}
