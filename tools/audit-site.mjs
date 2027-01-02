#!/usr/bin/env node
/**
 * Full compiled-site technical SEO & integrity auditor for public/.
 * Checks every HTML page, internal link, image, canonical, reciprocal hreflang,
 * JSON-LD schema, stealth UA redirect scripts, sitemap_index locale coverage,
 * robots.txt Sitemap consistency, and sitemap <loc> with zero external dependencies.
 *
 * Usage:
 *   node tools/audit-site.mjs [--dir public] [--max-image-kb 500] [--json]
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  auditSite,
  DEFAULT_IMAGE_WARN_BYTES,
  DEFAULT_SITE_ORIGIN,
  htmlFileToUrlPath,
  internalPathExists,
  normalizeInternalPath,
} from './lib/site-audit.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const { LOCALES } = require('../scripts/i18n-locales.js');

const VERIFICATION_HTML_RE = /^(?:google[0-9a-f]+|baidu_verify_[^/]+|sogousiteverification|360_verify_[^/]+|follow\.it-verification-code)\.html$/i;
const JS_SCRIPT_TYPES = new Set([
  '',
  'text/javascript',
  'application/javascript',
  'text/ecmascript',
  'application/ecmascript',
  'module',
]);
const NAVIGATOR_UA_RE = /\bnavigator\s*(?:\.\s*userAgent\b|\[\s*['"]userAgent['"]\s*\])/;
const LOCATION_REPLACE_RE = /\b(?:(?:window|document|self|top|globalThis)\s*\.\s*)?location\s*(?:\.\s*replace|\[\s*['"]replace['"]\s*\])\s*\(/;
export const MIN_LARGE_CARD_OG_WIDTH = 600;
export const MIN_LARGE_CARD_OG_HEIGHT = 315;

function walkFiles(dir, baseDir = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, baseDir, out);
    } else if (entry.isFile()) {
      out.push(path.relative(baseDir, full).split(path.sep).join('/'));
    }
  }
  return out;
}

function extractAttr(tag, attrName) {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(re);
  if (!m) return null;
  return (m[1] ?? m[2] ?? m[3] ?? '').trim();
}

function parseXmlLocs(xml) {
  const locs = [];
  for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)) {
    locs.push(m[1].trim());
  }
  return locs;
}

function normalizeUrlForCompare(url, siteOrigin) {
  try {
    const u = new URL(url);
    if (u.origin !== siteOrigin) return url;
    return `${u.origin}${decodeURIComponent(u.pathname)}`;
  } catch {
    return url;
  }
}

export function readImageDimensions(filePath) {
  try {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.svg') {
      const svg = fs.readFileSync(filePath, 'utf8');
      const vb = svg.match(/viewBox=["']\s*-?[\d.]+[\s,]+-?[\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i);
      if (vb) return { width: Math.round(Number(vb[1])), height: Math.round(Number(vb[2])) };
      const wm = svg.match(/\bwidth=["']([\d.]+)/i);
      const hm = svg.match(/\bheight=["']([\d.]+)/i);
      if (wm && hm) return { width: Math.round(Number(wm[1])), height: Math.round(Number(hm[1])) };
      return null;
    }

    const buf = fs.readFileSync(filePath);
    if (ext === '.png' && buf.length >= 24 && buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if (
      ext === '.webp' &&
      buf.length >= 30 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    ) {
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8X') {
        const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
        const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
        return { width: w, height: h };
      }
      if (chunk === 'VP8L' && buf.length >= 25 && buf[20] === 0x2f) {
        const bits = buf.readUInt32LE(21);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
      if (chunk === 'VP8 ' && buf.length >= 30 && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
        return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
      }
    }
    if (ext === '.gif' && buf.length >= 10) {
      const hdr = buf.toString('ascii', 0, 6);
      if (hdr === 'GIF87a' || hdr === 'GIF89a') {
        return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
      }
    }
    if ((ext === '.jpg' || ext === '.jpeg') && buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
      let off = 2;
      while (off + 9 < buf.length) {
        while (off < buf.length && buf[off] !== 0xff) off += 1;
        while (off < buf.length && buf[off] === 0xff) off += 1;
        if (off >= buf.length) break;
        const marker = buf[off];
        off += 1;
        if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
          continue;
        }
        if (off + 2 > buf.length) break;
        const segLen = buf.readUInt16BE(off);
        if (segLen < 2 || off + segLen > buf.length) break;
        if (
          marker >= 0xc0 &&
          marker <= 0xcf &&
          marker !== 0xc4 &&
          marker !== 0xc8 &&
          marker !== 0xcc
        ) {
          if (off + 7 > buf.length) break;
          return { width: buf.readUInt16BE(off + 5), height: buf.readUInt16BE(off + 3) };
        }
        off += segLen;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function resolveSafePublicFile(resolvedRoot, urlPath) {
  if (!urlPath || !urlPath.startsWith('/')) return null;
  const clean = urlPath.replace(/^\/+/, '');
  if (!clean || clean.includes('\0')) return null;
  const candidate = path.resolve(resolvedRoot, clean);
  if (candidate !== resolvedRoot && !candidate.startsWith(resolvedRoot + path.sep)) {
    return { escaped: true, filePath: null };
  }
  if (!fs.existsSync(candidate)) return null;
  let real;
  let stat;
  try {
    real = fs.realpathSync(candidate);
    if (real !== resolvedRoot && !real.startsWith(resolvedRoot + path.sep)) {
      return { escaped: true, filePath: null };
    }
    stat = fs.statSync(real);
  } catch {
    return null;
  }
  if (!stat.isFile()) return null;
  return { escaped: false, filePath: real };
}

export function auditSocialCardImages(publicDir, options = {}) {
  const siteOrigin = (options.siteOrigin || DEFAULT_SITE_ORIGIN).replace(/\/+$/, '');
  const minWidth = options.minWidth ?? MIN_LARGE_CARD_OG_WIDTH;
  const minHeight = options.minHeight ?? MIN_LARGE_CARD_OG_HEIGHT;
  const resolvedPublic = path.resolve(publicDir);
  if (!fs.existsSync(resolvedPublic)) {
    throw new Error(`Public directory not found: ${resolvedPublic}`);
  }

  const resolvedRoot = fs.realpathSync(resolvedPublic);
  const issues = [];
  const dimCache = new Map();
  const htmlFiles = walkFiles(resolvedPublic).filter((f) => f.endsWith('.html'));

  for (const rel of htmlFiles) {
    if (VERIFICATION_HTML_RE.test(path.basename(rel))) continue;
    const html = fs.readFileSync(path.join(resolvedPublic, rel), 'utf8');
    const urlPath = htmlFileToUrlPath(rel);

    const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
    const metaScope = headMatch
      ? headMatch[1]
      : html
          .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
          .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');

    let isLargeCard = false;
    const ogImages = [];
    for (const m of metaScope.matchAll(/<meta\b[^>]*>/gi)) {
      const tag = m[0];
      const name = (extractAttr(tag, 'name') || '').toLowerCase();
      const prop = (extractAttr(tag, 'property') || '').toLowerCase();
      const content = extractAttr(tag, 'content');
      if (!content) continue;
      if ((name === 'twitter:card' || prop === 'twitter:card') && content.toLowerCase() === 'summary_large_image') {
        isLargeCard = true;
      }
      if (prop === 'og:image' || name === 'og:image') {
        ogImages.push(content);
      }
    }

    if (!isLargeCard || ogImages.length === 0) continue;

    const seenResolved = new Set();
    for (const rawOgImage of ogImages) {
      const targetPath = normalizeInternalPath(rawOgImage, urlPath, siteOrigin);
      if (!targetPath) continue;
      if (seenResolved.has(targetPath)) continue;
      seenResolved.add(targetPath);

      const safeFile = resolveSafePublicFile(resolvedRoot, targetPath);
      if (!safeFile) continue;
      if (safeFile.escaped) {
        issues.push({
          page: urlPath,
          image: rawOgImage,
          resolved: targetPath,
          width: null,
          height: null,
          reason: `local og:image ${targetPath} resolves outside public directory (symlink escape)`,
        });
        continue;
      }

      let dims = dimCache.get(safeFile.filePath);
      if (dims === undefined) {
        dims = readImageDimensions(safeFile.filePath);
        dimCache.set(safeFile.filePath, dims);
      }

      if (!dims || !Number.isFinite(dims.width) || !Number.isFinite(dims.height) || dims.width <= 0 || dims.height <= 0) {
        issues.push({
          page: urlPath,
          image: rawOgImage,
          resolved: targetPath,
          width: null,
          height: null,
          reason: `unable to read pixel dimensions of local og:image ${targetPath} for twitter:card=summary_large_image`,
        });
        continue;
      }

      if (dims.width < minWidth || dims.height < minHeight) {
        issues.push({
          page: urlPath,
          image: rawOgImage,
          resolved: targetPath,
          width: dims.width,
          height: dims.height,
          reason: `local og:image ${targetPath} is ${dims.width}x${dims.height}, below minimum ${minWidth}x${minHeight} for twitter:card=summary_large_image`,
        });
      }
    }
  }

  return issues;
}

export function auditStealthRedirects(publicDir) {
  const resolvedPublic = path.resolve(publicDir);
  if (!fs.existsSync(resolvedPublic)) {
    throw new Error(`Public directory not found: ${resolvedPublic}`);
  }

  const issues = [];
  const htmlFiles = walkFiles(resolvedPublic).filter((f) => f.endsWith('.html'));

  for (const rel of htmlFiles) {
    if (VERIFICATION_HTML_RE.test(path.basename(rel))) continue;
    const html = fs.readFileSync(path.join(resolvedPublic, rel), 'utf8');
    const urlPath = htmlFileToUrlPath(rel);

    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      const attrs = m[1] || '';
      const openTag = `<script ${attrs}>`;
      if (extractAttr(openTag, 'src') !== null) continue;
      const type = (extractAttr(openTag, 'type') || '').toLowerCase().split(';')[0].trim();
      if (!JS_SCRIPT_TYPES.has(type)) continue;

      const body = m[2] || '';
      if (NAVIGATOR_UA_RE.test(body) && LOCATION_REPLACE_RE.test(body)) {
        issues.push({
          page: urlPath,
          reason: 'inline script combines navigator.userAgent with location.replace() (stealth redirect / cloaking risk)',
        });
        break;
      }
    }
  }

  return issues;
}

export function auditSitemapCoverageAndRobots(publicDir, options = {}) {
  const siteOrigin = (options.siteOrigin || DEFAULT_SITE_ORIGIN).replace(/\/+$/, '');
  const resolvedPublic = path.resolve(publicDir);
  if (!fs.existsSync(resolvedPublic)) {
    throw new Error(`Public directory not found: ${resolvedPublic}`);
  }

  const issues = [];
  const expectedByUrl = new Map(); // normalizedUrl -> { relFile, localeLabel }

  const registerExpected = (relFile, localeLabel) => {
    const url = normalizeUrlForCompare(`${siteOrigin}/${relFile}`, siteOrigin);
    if (!expectedByUrl.has(url)) {
      expectedByUrl.set(url, { relFile, localeLabel });
    }
  };

  // 1. Discover built locales (default root + configured LOCALES + any top-level <dir>/sitemap.xml)
  if (
    fs.existsSync(path.join(resolvedPublic, 'index.html')) ||
    fs.existsSync(path.join(resolvedPublic, 'sitemap.xml'))
  ) {
    registerExpected('sitemap.xml', '/');
  }

  for (const loc of LOCALES) {
    if (loc.isDefault) continue;
    const slug = loc.slug;
    if (
      fs.existsSync(path.join(resolvedPublic, slug, 'index.html')) ||
      fs.existsSync(path.join(resolvedPublic, slug, 'sitemap.xml'))
    ) {
      registerExpected(`${slug}/sitemap.xml`, `/${slug}/`);
    }
  }

  for (const entry of fs.readdirSync(resolvedPublic, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(resolvedPublic, entry.name, 'sitemap.xml');
    if (fs.existsSync(candidate)) {
      registerExpected(`${entry.name}/sitemap.xml`, `/${entry.name}/`);
    }
  }

  for (const { relFile, localeLabel } of expectedByUrl.values()) {
    if (!fs.existsSync(path.join(resolvedPublic, relFile))) {
      issues.push({
        file: `/${relFile}`,
        reason: `built locale ${localeLabel} is missing ${relFile}`,
      });
    }
  }

  // 2. Verify sitemap_index.xml exists and covers every built locale sitemap
  const sitemapIndexPath = path.join(resolvedPublic, 'sitemap_index.xml');
  const indexLocSet = new Set();
  const hasSitemapIndex = fs.existsSync(sitemapIndexPath);

  if (hasSitemapIndex) {
    const indexLocs = parseXmlLocs(fs.readFileSync(sitemapIndexPath, 'utf8'));
    for (const loc of indexLocs) {
      const norm = normalizeUrlForCompare(loc, siteOrigin);
      if (indexLocSet.has(norm)) {
        issues.push({ file: '/sitemap_index.xml', reason: `duplicate <loc> ${loc}` });
      }
      indexLocSet.add(norm);
    }
    for (const expectedUrl of expectedByUrl.keys()) {
      if (!indexLocSet.has(expectedUrl)) {
        issues.push({
          file: '/sitemap_index.xml',
          reason: `missing built locale sitemap ${expectedUrl}`,
        });
      }
    }
  } else if (fs.existsSync(path.join(resolvedPublic, 'sitemap.xml'))) {
    // When neither sitemap_index.xml nor sitemap.xml exists, base auditSite already reports it.
    issues.push({ file: '/sitemap_index.xml', reason: 'missing sitemap_index.xml' });
  }

  // 3. Verify robots.txt Sitemap declarations stay consistent with sitemap_index.xml
  const robotsPath = path.join(resolvedPublic, 'robots.txt');
  const indexUrl = normalizeUrlForCompare(`${siteOrigin}/sitemap_index.xml`, siteOrigin);

  if (!fs.existsSync(robotsPath)) {
    issues.push({ file: '/robots.txt', reason: 'missing robots.txt' });
  } else {
    const lines = fs.readFileSync(robotsPath, 'utf8').split(/\r?\n/);
    const robotsLocSet = new Set();
    for (const rawLine of lines) {
      const line = rawLine.replace(/#.*$/, '').trim();
      const m = line.match(/^sitemap:\s*(\S+)$/i);
      if (!m) continue;
      const rawUrl = m[1].trim();
      const norm = normalizeUrlForCompare(rawUrl, siteOrigin);
      if (robotsLocSet.has(norm)) {
        issues.push({ file: '/robots.txt', reason: `duplicate Sitemap declaration ${rawUrl}` });
      }
      robotsLocSet.add(norm);
    }

    if (!robotsLocSet.has(indexUrl)) {
      issues.push({
        file: '/robots.txt',
        reason: `missing Sitemap declaration for ${indexUrl}`,
      });
    }

    const robotsChildLocs = new Set([...robotsLocSet].filter((u) => u !== indexUrl));
    for (const url of robotsChildLocs) {
      if (hasSitemapIndex && !indexLocSet.has(url)) {
        issues.push({
          file: '/robots.txt',
          reason: `declares sitemap ${url} not listed in sitemap_index.xml`,
        });
      } else if (!hasSitemapIndex) {
        const smPath = normalizeInternalPath(url, '/', siteOrigin);
        if (!smPath || !internalPathExists(resolvedPublic, smPath)) {
          issues.push({
            file: '/robots.txt',
            reason: `declares missing sitemap ${url}`,
          });
        }
      }
    }

    if (hasSitemapIndex && robotsChildLocs.size > 0) {
      for (const url of indexLocSet) {
        if (!robotsChildLocs.has(url)) {
          issues.push({
            file: '/robots.txt',
            reason: `missing Sitemap declaration for ${url} listed in sitemap_index.xml`,
          });
        }
      }
    }
  }

  return issues;
}

export function runSiteAudit(publicDir, options = {}) {
  const baseReport = auditSite(publicDir, options);
  const stealthRedirectIssues = auditStealthRedirects(publicDir);
  const socialImageIssues = auditSocialCardImages(publicDir, options);
  const extraSitemapIssues = auditSitemapCoverageAndRobots(publicDir, options);

  const sitemapIssues = [...baseReport.sitemapIssues, ...extraSitemapIssues];
  const errorCount =
    baseReport.errorCount +
    stealthRedirectIssues.length +
    socialImageIssues.length +
    extraSitemapIssues.length;

  return {
    ...baseReport,
    stealthRedirectIssues,
    socialImageIssues,
    sitemapIssues,
    errorCount,
  };
}

function parseArgs(argv) {
  const opts = {
    dir: path.join(REPO_ROOT, 'public'),
    imageWarnBytes: DEFAULT_IMAGE_WARN_BYTES,
    json: false,
    limit: 25,
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--dir' && argv[i + 1]) {
      opts.dir = path.resolve(argv[++i]);
    } else if (argv[i] === '--max-image-kb' && argv[i + 1]) {
      opts.imageWarnBytes = Number(argv[++i]) * 1024;
    } else if (argv[i] === '--limit' && argv[i + 1]) {
      opts.limit = Number(argv[++i]);
    } else if (argv[i] === '--json') {
      opts.json = true;
    }
  }
  return opts;
}

function printSection(title, items, formatItem, limit) {
  if (!items.length) return;
  console.log(`\n${title} (${items.length}):`);
  for (const item of items.slice(0, limit)) {
    console.log(`  - ${formatItem(item)}`);
  }
  if (items.length > limit) {
    console.log(`  ... and ${items.length - limit} more`);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  const report = runSiteAudit(opts.dir, { imageWarnBytes: opts.imageWarnBytes });

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    const s = report.stats;
    console.log(
      `[site-audit] Scanned ${s.htmlPages} HTML pages (${s.postPages} posts), ${s.hreflangPages} hreflang pages, ${s.sitemapFiles} sitemaps (${s.sitemapUrls} URLs)`
    );
    console.log(
      `[site-audit] Summary: ${report.errorCount} ERROR(s), ${report.warnCount} WARN(s) ` +
        `(links=${report.brokenLinks.length}, imgs=${report.brokenImages.length}, canonical=${report.canonicalIssues.length}, ` +
        `hreflang=${report.hreflangIssues.length}, jsonld=${report.jsonLdIssues.length}, sitemap=${report.sitemapIssues.length}, ` +
        `redirects=${report.stealthRedirectIssues.length}, ogImg=${report.socialImageIssues.length}, largeImgs=${report.oversizedImages.length})`
    );

    printSection('ERROR: Broken internal links', report.brokenLinks, (x) => `${x.page} -> ${x.href} (${x.resolved})`, opts.limit);
    printSection('ERROR: Broken internal images', report.brokenImages, (x) => `${x.page} -> ${x.src} (${x.resolved})`, opts.limit);
    printSection('ERROR: Canonical issues', report.canonicalIssues, (x) => `${x.page}: ${x.reason}`, opts.limit);
    printSection('ERROR: hreflang issues', report.hreflangIssues, (x) => `${x.page}: ${x.reason}`, opts.limit);
    printSection('ERROR: JSON-LD issues', report.jsonLdIssues, (x) => `${x.page}: ${x.reason}`, opts.limit);
    printSection('ERROR: Sitemap issues', report.sitemapIssues, (x) => `${x.file}: ${x.reason}`, opts.limit);
    printSection('ERROR: Stealth UA redirect issues', report.stealthRedirectIssues, (x) => `${x.page}: ${x.reason}`, opts.limit);
    printSection('ERROR: Social card OG image issues', report.socialImageIssues, (x) => `${x.page}: ${x.reason}`, opts.limit);
    printSection(
      `WARN: Images > ${Math.round(opts.imageWarnBytes / 1024)}KB`,
      report.oversizedImages,
      (x) => `${x.file} (${(x.bytes / 1024).toFixed(0)} KB)`,
      opts.limit
    );
  }

  process.exit(report.errorCount > 0 ? 1 : 0);
}
