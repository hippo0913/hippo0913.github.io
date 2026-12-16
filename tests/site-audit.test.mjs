import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { auditSite } from '../tools/lib/site-audit.mjs';

function writeFile(root, rel, content) {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

function buildMinimalSite(dir) {
  writeFile(dir, 'img/ok.webp', Buffer.alloc(1024, 1));
  writeFile(
    dir,
    'index.html',
    `<!doctype html><html><head>
      <link rel="canonical" href="https://hippo0913.com/">
      <link rel="alternate" hreflang="zh-CN" href="https://hippo0913.com/">
      <link rel="alternate" hreflang="en" href="https://hippo0913.com/en/">
      <link rel="alternate" hreflang="x-default" href="https://hippo0913.com/">
    </head><body><a href="/2026/12/01/demo/">Demo</a><img src="/img/ok.webp"></body></html>`
  );
  writeFile(
    dir,
    'en/index.html',
    `<!doctype html><html><head>
      <link rel="canonical" href="https://hippo0913.com/en/">
      <link rel="alternate" hreflang="zh-CN" href="https://hippo0913.com/">
      <link rel="alternate" hreflang="en" href="https://hippo0913.com/en/">
      <link rel="alternate" hreflang="x-default" href="https://hippo0913.com/">
    </head><body><a href="/en/2026/12/01/demo/">Demo EN</a></body></html>`
  );
  writeFile(
    dir,
    '2026/12/01/demo/index.html',
    `<!doctype html><html><head>
      <link rel="canonical" href="https://hippo0913.com/2026/12/01/demo/">
      <link rel="alternate" hreflang="zh-CN" href="https://hippo0913.com/2026/12/01/demo/">
      <link rel="alternate" hreflang="en" href="https://hippo0913.com/en/2026/12/01/demo/">
      <link rel="alternate" hreflang="x-default" href="https://hippo0913.com/2026/12/01/demo/">
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"BlogPosting","headline":"Demo"}</script>
    </head><body><a href="/">Home</a></body></html>`
  );
  writeFile(
    dir,
    'en/2026/12/01/demo/index.html',
    `<!doctype html><html><head>
      <link rel="canonical" href="https://hippo0913.com/en/2026/12/01/demo/">
      <link rel="alternate" hreflang="zh-CN" href="https://hippo0913.com/2026/12/01/demo/">
      <link rel="alternate" hreflang="en" href="https://hippo0913.com/en/2026/12/01/demo/">
      <link rel="alternate" hreflang="x-default" href="https://hippo0913.com/2026/12/01/demo/">
      <script type="application/ld+json">{"@context":"https://schema.org","@type":"BlogPosting","headline":"Demo EN"}</script>
    </head><body><a href="/en/">Home</a></body></html>`
  );
  writeFile(
    dir,
    'sitemap_index.xml',
    `<sitemapindex><sitemap><loc>https://hippo0913.com/sitemap.xml</loc></sitemap></sitemapindex>`
  );
  writeFile(
    dir,
    'sitemap.xml',
    `<urlset><url><loc>https://hippo0913.com/</loc></url><url><loc>https://hippo0913.com/2026/12/01/demo/</loc></url></urlset>`
  );
}

test('auditSite passes cleanly on valid bilingual site', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-audit-ok-'));
  try {
    buildMinimalSite(tmp);
    const report = auditSite(tmp);
    assert.equal(report.errorCount, 0);
    assert.equal(report.warnCount, 0);
    assert.equal(report.stats.htmlPages, 4);
    assert.equal(report.stats.postPages, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('auditSite catches broken links, broken images, bad canonical, non-reciprocal hreflang, bad JSON-LD, bad sitemap, and large images', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-audit-err-'));
  try {
    buildMinimalSite(tmp);
    writeFile(tmp, 'img/huge.png', Buffer.alloc(600 * 1024, 2));
    writeFile(
      tmp,
      '2026/12/01/demo/index.html',
      `<!doctype html><html><head>
        <link rel="canonical" href="https://hippo0913.com/wrong/">
        <link rel="alternate" hreflang="zh-CN" href="https://hippo0913.com/2026/12/01/demo/">
        <link rel="alternate" hreflang="x-default" href="https://hippo0913.com/2026/12/01/demo/">
        <meta property="og:image" content="https://hippo0913.com/img/missing-og.webp">
        <script type="application/ld+json">{invalid json</script>
      </head><body>
        <a href="/does-not-exist/">Broken</a>
        <img data-lazy-src="/img/missing.webp" src="/img/ok.webp">
      </body></html>`
    );
    writeFile(
      tmp,
      'sitemap.xml',
      `<urlset><url><loc>https://hippo0913.com/ghost/</loc></url></urlset>`
    );

    const report = auditSite(tmp);
    assert.equal(report.brokenLinks.length, 1);
    assert.equal(report.brokenImages.length, 2);
    assert.equal(report.canonicalIssues.length, 1);
    assert.ok(report.hreflangIssues.some((x) => x.reason.includes('non-reciprocal')));
    assert.ok(report.jsonLdIssues.some((x) => x.reason.includes('invalid JSON-LD')));
    assert.ok(report.jsonLdIssues.some((x) => x.reason.includes('missing BlogPosting')));
    assert.equal(report.sitemapIssues.length, 1);
    assert.equal(report.oversizedImages.length, 1);
    assert.ok(report.errorCount >= 6);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
