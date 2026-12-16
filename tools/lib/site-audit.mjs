import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_SITE_ORIGIN = 'https://hippo0913.com';
export const DEFAULT_IMAGE_WARN_BYTES = 500 * 1024;

const IGNORE_CANONICAL_FILES = new Set([
  '404.html',
  'stats/index.html',
]);

const VERIFICATION_HTML_RE = /^(?:google[0-9a-f]+|baidu_verify_[^/]+|sogousiteverification|360_verify_[^/]+|follow\.it-verification-code)\.html$/i;
const POST_URL_RE = /^\/(?:(?:en|ja|ko|zh-tw|es|fr|ru)\/)?\d{4}\/\d{2}\/\d{2}\/.+\/$/;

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

export function htmlFileToUrlPath(relPath) {
  const norm = relPath.split(path.sep).join('/').replace(/^\/+/, '');
  if (norm === 'index.html') return '/';
  if (norm.endsWith('/index.html')) {
    return '/' + norm.slice(0, -'index.html'.length);
  }
  return '/' + norm;
}

export function normalizeInternalPath(rawHref, currentUrlPath, siteOrigin = DEFAULT_SITE_ORIGIN) {
  if (!rawHref || typeof rawHref !== 'string') return null;
  const trimmed = rawHref.trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('data:')
  ) {
    return null;
  }

  let pathname = '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch {
      return null;
    }
    const originHost = new URL(siteOrigin).host;
    if (parsed.host !== originHost) return null;
    pathname = parsed.pathname;
  } else if (trimmed.startsWith('//')) {
    return null;
  } else {
    try {
      const resolved = new URL(trimmed, `${siteOrigin}${currentUrlPath}`);
      pathname = resolved.pathname;
    } catch {
      return null;
    }
  }

  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    // Keep raw pathname if percent-encoding is malformed; existence check will catch it
  }
  return pathname;
}

export function internalPathExists(publicDir, urlPath) {
  if (!urlPath || !urlPath.startsWith('/')) return false;
  const clean = urlPath.replace(/^\/+/, '');
  const resolvedRoot = path.resolve(publicDir);
  const direct = path.resolve(resolvedRoot, clean);
  if (direct !== resolvedRoot && !direct.startsWith(resolvedRoot + path.sep)) {
    return false;
  }
  if (fs.existsSync(direct)) {
    const stat = fs.statSync(direct);
    if (stat.isFile()) return true;
    if (stat.isDirectory() && fs.existsSync(path.join(direct, 'index.html'))) return true;
  }
  if (!clean.endsWith('/') && fs.existsSync(path.join(direct, 'index.html'))) {
    return true;
  }
  return false;
}

function stripScriptAndStyle(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
}

function extractAttr(tag, attrName) {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(re);
  if (!m) return null;
  return (m[1] ?? m[2] ?? m[3] ?? '').trim();
}

export function extractHtmlAuditData(html) {
  const canonicals = [];
  const hreflangs = [];
  const jsonLdBlocks = [];

  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const rel = (extractAttr(tag, 'rel') || '').toLowerCase().split(/\s+/);
    const href = extractAttr(tag, 'href');
    if (rel.includes('canonical') && href !== null) {
      canonicals.push(href);
    }
    const hreflang = extractAttr(tag, 'hreflang');
    if (rel.includes('alternate') && hreflang && href !== null) {
      hreflangs.push({ hreflang, href });
    }
  }

  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[1] || '';
    const type = (extractAttr(`<script ${attrs}>`, 'type') || '').toLowerCase();
    if (type === 'application/ld+json') {
      jsonLdBlocks.push((m[2] || '').trim());
    }
  }

  const bodyStripped = stripScriptAndStyle(html);
  const hrefs = [];
  for (const m of bodyStripped.matchAll(/<a\b[^>]*>/gi)) {
    const href = extractAttr(m[0], 'href');
    if (href !== null) hrefs.push(href);
  }

  const imgSrcs = [];
  for (const m of bodyStripped.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const lazy = extractAttr(tag, 'data-lazy-src');
    const src = extractAttr(tag, 'src');
    if (lazy) imgSrcs.push(lazy);
    if (src) imgSrcs.push(src);
  }
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const prop = (extractAttr(tag, 'property') || '').toLowerCase();
    const name = (extractAttr(tag, 'name') || '').toLowerCase();
    if (prop === 'og:image' || name === 'twitter:image') {
      const content = extractAttr(tag, 'content');
      if (content) imgSrcs.push(content);
    }
  }

  return { canonicals, hreflangs, jsonLdBlocks, hrefs, imgSrcs };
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

export function auditSite(publicDir, options = {}) {
  const siteOrigin = (options.siteOrigin || DEFAULT_SITE_ORIGIN).replace(/\/+$/, '');
  const imageWarnBytes = options.imageWarnBytes ?? DEFAULT_IMAGE_WARN_BYTES;
  const resolvedPublic = path.resolve(publicDir);

  if (!fs.existsSync(resolvedPublic)) {
    throw new Error(`Public directory not found: ${resolvedPublic}`);
  }

  const allFiles = walkFiles(resolvedPublic);
  const htmlFiles = allFiles.filter((f) => f.endsWith('.html'));
  const imageExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif']);

  const brokenLinks = [];
  const brokenImages = [];
  const canonicalIssues = [];
  const hreflangIssues = [];
  const jsonLdIssues = [];
  const sitemapIssues = [];
  const oversizedImages = [];

  // 1. Check oversized images across public/
  for (const rel of allFiles) {
    const ext = path.extname(rel).toLowerCase();
    if (!imageExts.has(ext)) continue;
    const size = fs.statSync(path.join(resolvedPublic, rel)).size;
    if (size > imageWarnBytes) {
      oversizedImages.push({ file: `/${rel}`, bytes: size });
    }
  }
  oversizedImages.sort((a, b) => b.bytes - a.bytes);

  // 2. Scan every HTML file
  const pageHreflangMap = new Map(); // normalized page URL -> Set(normalized alternate URLs)
  let checkedPosts = 0;

  for (const rel of htmlFiles) {
    const baseName = path.basename(rel);
    if (VERIFICATION_HTML_RE.test(baseName)) continue;

    const fullPath = path.join(resolvedPublic, rel);
    const html = fs.readFileSync(fullPath, 'utf8');
    const urlPath = htmlFileToUrlPath(rel);
    const fullUrl = `${siteOrigin}${urlPath}`;
    const isPost = POST_URL_RE.test(urlPath);
    if (isPost) checkedPosts += 1;

    const { canonicals, hreflangs, jsonLdBlocks, hrefs, imgSrcs } = extractHtmlAuditData(html);

    // 2a. Internal links
    const seenBrokenHref = new Set();
    for (const rawHref of hrefs) {
      const targetPath = normalizeInternalPath(rawHref, urlPath, siteOrigin);
      if (!targetPath) continue;
      if (!internalPathExists(resolvedPublic, targetPath)) {
        if (!seenBrokenHref.has(targetPath)) {
          seenBrokenHref.add(targetPath);
          brokenLinks.push({ page: urlPath, href: rawHref, resolved: targetPath });
        }
      }
    }

    // 2b. Internal images
    const seenBrokenImg = new Set();
    for (const rawSrc of imgSrcs) {
      const targetPath = normalizeInternalPath(rawSrc, urlPath, siteOrigin);
      if (!targetPath) continue;
      if (!internalPathExists(resolvedPublic, targetPath)) {
        if (!seenBrokenImg.has(targetPath)) {
          seenBrokenImg.add(targetPath);
          brokenImages.push({ page: urlPath, src: rawSrc, resolved: targetPath });
        }
      }
    }

    // 2c. Canonical
    if (!IGNORE_CANONICAL_FILES.has(rel)) {
      if (canonicals.length === 0) {
        canonicalIssues.push({ page: urlPath, reason: 'missing canonical' });
      } else if (canonicals.length > 1) {
        canonicalIssues.push({ page: urlPath, reason: `multiple canonicals (${canonicals.length})` });
      } else {
        const expected = normalizeUrlForCompare(fullUrl, siteOrigin);
        const actual = normalizeUrlForCompare(canonicals[0], siteOrigin);
        if (actual !== expected) {
          canonicalIssues.push({ page: urlPath, reason: `canonical mismatch: got ${canonicals[0]}, expected ${fullUrl}` });
        }
      }
    }

    // 2d. hreflang collection & target existence
    if (hreflangs.length > 0) {
      const selfNorm = normalizeUrlForCompare(fullUrl, siteOrigin);
      const targets = new Set();
      let hasSelf = false;
      let hasXDefault = false;
      const seenCodes = new Set();

      for (const { hreflang, href } of hreflangs) {
        if (seenCodes.has(hreflang)) {
          hreflangIssues.push({ page: urlPath, reason: `duplicate hreflang="${hreflang}"` });
        }
        seenCodes.add(hreflang);
        if (hreflang === 'x-default') hasXDefault = true;

        const targetPath = normalizeInternalPath(href, urlPath, siteOrigin);
        if (!targetPath || !internalPathExists(resolvedPublic, targetPath)) {
          hreflangIssues.push({ page: urlPath, reason: `hreflang="${hreflang}" points to missing target ${href}` });
          continue;
        }
        const normTarget = normalizeUrlForCompare(href, siteOrigin);
        targets.add(normTarget);
        if (normTarget === selfNorm && hreflang !== 'x-default') {
          hasSelf = true;
        }
      }

      if (!hasSelf) {
        hreflangIssues.push({ page: urlPath, reason: 'hreflang set missing self-referencing entry' });
      }
      if (!hasXDefault) {
        hreflangIssues.push({ page: urlPath, reason: 'hreflang set missing x-default entry' });
      }
      pageHreflangMap.set(selfNorm, targets);
    }

    // 2e. JSON-LD
    let hasArticleSchema = false;
    for (let i = 0; i < jsonLdBlocks.length; i += 1) {
      try {
        const parsed = JSON.parse(jsonLdBlocks[i]);
        const items = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.['@graph'])
            ? parsed['@graph']
            : [parsed];
        for (const item of items) {
          const t = item?.['@type'];
          const types = Array.isArray(t) ? t : [t];
          if (types.some((x) => x === 'BlogPosting' || x === 'Article' || x === 'TechArticle')) {
            hasArticleSchema = true;
          }
        }
      } catch (err) {
        jsonLdIssues.push({ page: urlPath, reason: `invalid JSON-LD block #${i + 1}: ${err.message}` });
      }
    }
    if (isPost && !hasArticleSchema) {
      jsonLdIssues.push({ page: urlPath, reason: 'post missing BlogPosting/Article JSON-LD' });
    }
  }

  // 3. hreflang reciprocal symmetry check
  for (const [pageUrl, targets] of pageHreflangMap.entries()) {
    for (const targetUrl of targets) {
      if (targetUrl === pageUrl) continue;
      const reciprocal = pageHreflangMap.get(targetUrl);
      if (!reciprocal || !reciprocal.has(pageUrl)) {
        hreflangIssues.push({
          page: pageUrl.replace(siteOrigin, '') || '/',
          reason: `non-reciprocal hreflang to ${targetUrl}`,
        });
      }
    }
  }

  // 4. Sitemap checks
  const sitemapIndexPath = path.join(resolvedPublic, 'sitemap_index.xml');
  const sitemapFilesToCheck = [];
  if (fs.existsSync(sitemapIndexPath)) {
    const indexLocs = parseXmlLocs(fs.readFileSync(sitemapIndexPath, 'utf8'));
    if (indexLocs.length === 0) {
      sitemapIssues.push({ file: '/sitemap_index.xml', reason: 'sitemap_index.xml has 0 <loc> entries' });
    }
    for (const loc of indexLocs) {
      const smPath = normalizeInternalPath(loc, '/', siteOrigin);
      if (!smPath || !internalPathExists(resolvedPublic, smPath)) {
        sitemapIssues.push({ file: '/sitemap_index.xml', reason: `references missing sitemap ${loc}` });
      } else {
        sitemapFilesToCheck.push(smPath.replace(/^\/+/, ''));
      }
    }
  } else if (fs.existsSync(path.join(resolvedPublic, 'sitemap.xml'))) {
    sitemapFilesToCheck.push('sitemap.xml');
  } else {
    sitemapIssues.push({ file: '/sitemap_index.xml', reason: 'no sitemap_index.xml or sitemap.xml found' });
  }

  let totalSitemapUrls = 0;
  for (const smRel of sitemapFilesToCheck) {
    const xml = fs.readFileSync(path.join(resolvedPublic, smRel), 'utf8');
    const locs = parseXmlLocs(xml);
    totalSitemapUrls += locs.length;
    if (locs.length === 0) {
      sitemapIssues.push({ file: `/${smRel}`, reason: 'empty sitemap' });
      continue;
    }
    const seenLocs = new Set();
    for (const loc of locs) {
      const norm = normalizeUrlForCompare(loc, siteOrigin);
      if (seenLocs.has(norm)) {
        sitemapIssues.push({ file: `/${smRel}`, reason: `duplicate <loc> ${loc}` });
        continue;
      }
      seenLocs.add(norm);
      const targetPath = normalizeInternalPath(loc, '/', siteOrigin);
      if (!targetPath || !internalPathExists(resolvedPublic, targetPath)) {
        sitemapIssues.push({ file: `/${smRel}`, reason: `points to missing page ${loc}` });
      }
    }
  }

  const errorCount =
    brokenLinks.length +
    brokenImages.length +
    canonicalIssues.length +
    hreflangIssues.length +
    jsonLdIssues.length +
    sitemapIssues.length;

  return {
    stats: {
      htmlPages: htmlFiles.length,
      postPages: checkedPosts,
      sitemapFiles: sitemapFilesToCheck.length,
      sitemapUrls: totalSitemapUrls,
      hreflangPages: pageHreflangMap.size,
    },
    brokenLinks,
    brokenImages,
    canonicalIssues,
    hreflangIssues,
    jsonLdIssues,
    sitemapIssues,
    oversizedImages,
    errorCount,
    warnCount: oversizedImages.length,
  };
}
