#!/usr/bin/env node
/**
 * Full compiled-site technical SEO & integrity auditor for public/.
 * Checks every HTML page, internal link, image, canonical, reciprocal hreflang,
 * JSON-LD schema, and sitemap <loc> with zero external dependencies.
 *
 * Usage:
 *   node tools/audit-site.mjs [--dir public] [--max-image-kb 500] [--json]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditSite, DEFAULT_IMAGE_WARN_BYTES } from './lib/site-audit.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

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

const opts = parseArgs(process.argv.slice(2));
const report = auditSite(opts.dir, { imageWarnBytes: opts.imageWarnBytes });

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
      `largeImgs=${report.oversizedImages.length})`
  );

  printSection('ERROR: Broken internal links', report.brokenLinks, (x) => `${x.page} -> ${x.href} (${x.resolved})`, opts.limit);
  printSection('ERROR: Broken internal images', report.brokenImages, (x) => `${x.page} -> ${x.src} (${x.resolved})`, opts.limit);
  printSection('ERROR: Canonical issues', report.canonicalIssues, (x) => `${x.page}: ${x.reason}`, opts.limit);
  printSection('ERROR: hreflang issues', report.hreflangIssues, (x) => `${x.page}: ${x.reason}`, opts.limit);
  printSection('ERROR: JSON-LD issues', report.jsonLdIssues, (x) => `${x.page}: ${x.reason}`, opts.limit);
  printSection('ERROR: Sitemap issues', report.sitemapIssues, (x) => `${x.file}: ${x.reason}`, opts.limit);
  printSection(
    `WARN: Images > ${Math.round(opts.imageWarnBytes / 1024)}KB`,
    report.oversizedImages,
    (x) => `${x.file} (${(x.bytes / 1024).toFixed(0)} KB)`,
    opts.limit
  );
}

process.exit(report.errorCount > 0 ? 1 : 0);
