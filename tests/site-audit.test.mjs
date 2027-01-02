import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { auditSite } from '../tools/lib/site-audit.mjs';
import {
  auditSitemapCoverageAndRobots,
  auditStealthRedirects,
  runSiteAudit,
} from '../tools/audit-site.mjs';

const require = createRequire(import.meta.url);
const { validateInlineScripts } = require('../tools/build-all.js');

const AUDIT_CLI_PATH = path.resolve(import.meta.dirname, '..', 'tools', 'audit-site.mjs');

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

function buildFullMultilingualSite(dir) {
  buildMinimalSite(dir);
  writeFile(
    dir,
    'en/sitemap.xml',
    `<urlset><url><loc>https://hippo0913.com/en/</loc></url><url><loc>https://hippo0913.com/en/2026/12/01/demo/</loc></url></urlset>`
  );
  writeFile(
    dir,
    'ja/index.html',
    `<!doctype html><html><head>
      <link rel="canonical" href="https://hippo0913.com/ja/">
    </head><body><a href="/ja/">Home JA</a></body></html>`
  );
  writeFile(
    dir,
    'ja/sitemap.xml',
    `<urlset><url><loc>https://hippo0913.com/ja/</loc></url></urlset>`
  );
  writeFile(
    dir,
    'sitemap_index.xml',
    `<sitemapindex>
      <sitemap><loc>https://hippo0913.com/sitemap.xml</loc></sitemap>
      <sitemap><loc>https://hippo0913.com/en/sitemap.xml</loc></sitemap>
      <sitemap><loc>https://hippo0913.com/ja/sitemap.xml</loc></sitemap>
    </sitemapindex>`
  );
  writeFile(
    dir,
    'robots.txt',
    [
      'User-agent: *',
      'Allow: /',
      '',
      'Sitemap: https://hippo0913.com/sitemap_index.xml',
      'Sitemap: https://hippo0913.com/sitemap.xml',
      'Sitemap: https://hippo0913.com/en/sitemap.xml',
      'Sitemap: https://hippo0913.com/ja/sitemap.xml',
    ].join('\n')
  );
}

test('runSiteAudit passes cleanly when all built locale sitemaps match sitemap_index & robots.txt and no stealth UA redirect exists', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-audit-gates-ok-'));
  try {
    buildFullMultilingualSite(tmp);
    // Benign scripts & escaped code samples must NOT trigger false positives
    writeFile(
      tmp,
      'ja/index.html',
      `<!doctype html><html><head>
        <link rel="canonical" href="https://hippo0913.com/ja/">
        <script>const ua = navigator.userAgent || ''; console.debug(ua.length);</script>
        <script>function go(u){ if (u === '#ok') location.replace(u); }</script>
        <script type="application/json">{"note":"navigator.userAgent + location.replace('/en/')"}</script>
      </head><body>
        <pre><code>if (!/bot/i.test(navigator.userAgent)) location.replace('/en/');</code></pre>
        <a href="/ja/">Home JA</a>
      </body></html>`
    );

    const report = runSiteAudit(tmp);
    assert.equal(report.stealthRedirectIssues.length, 0);
    assert.equal(report.sitemapIssues.length, 0);
    assert.equal(report.errorCount, 0);

    // Also allow minimal robots.txt declaring only sitemap_index.xml
    writeFile(
      tmp,
      'robots.txt',
      'User-agent: *\nAllow: /\n\nSitemap: https://hippo0913.com/sitemap_index.xml\n'
    );
    const minimalRobotsIssues = auditSitemapCoverageAndRobots(tmp);
    assert.equal(minimalRobotsIssues.length, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('auditStealthRedirects blocks inline scripts combining navigator.userAgent and location.replace', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-audit-redirect-err-'));
  try {
    buildFullMultilingualSite(tmp);
    writeFile(
      tmp,
      'index.html',
      `<!doctype html><html><head>
        <link rel="canonical" href="https://hippo0913.com/">
        <script>(function(){if(!/bot|crawl/i.test(navigator.userAgent||'')){location.replace('/en/');}})();</script>
      </head><body><a href="/2026/12/01/demo/">Demo</a></body></html>`
    );
    writeFile(
      tmp,
      'en/index.html',
      `<!doctype html><html><head>
        <link rel="canonical" href="https://hippo0913.com/en/">
        <script>if(navigator['userAgent'].includes('Mobile')){window.location['replace']('/m/');}</script>
      </head><body><a href="/en/2026/12/01/demo/">Demo EN</a></body></html>`
    );

    const issues = auditStealthRedirects(tmp);
    assert.equal(issues.length, 2);
    assert.ok(issues.some((x) => x.page === '/' && x.reason.includes('navigator.userAgent')));
    assert.ok(issues.some((x) => x.page === '/en/' && x.reason.includes('location.replace')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('auditSitemapCoverageAndRobots catches missing locale sitemap in sitemap_index.xml, missing built sitemap file, and robots.txt drift', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-audit-sitemap-err-'));
  try {
    buildFullMultilingualSite(tmp);
    // Built ko/ locale without ko/sitemap.xml
    writeFile(
      tmp,
      'ko/index.html',
      `<!doctype html><html><head><link rel="canonical" href="https://hippo0913.com/ko/"></head><body>KO</body></html>`
    );
    // sitemap_index.xml omits built ja/sitemap.xml and ko/sitemap.xml
    writeFile(
      tmp,
      'sitemap_index.xml',
      `<sitemapindex>
        <sitemap><loc>https://hippo0913.com/sitemap.xml</loc></sitemap>
        <sitemap><loc>https://hippo0913.com/en/sitemap.xml</loc></sitemap>
      </sitemapindex>`
    );
    // robots.txt omits sitemap_index.xml, omits en/sitemap.xml, and declares undeclared fr/sitemap.xml
    writeFile(
      tmp,
      'robots.txt',
      [
        'User-agent: *',
        'Allow: /',
        'Sitemap: https://hippo0913.com/sitemap.xml',
        'Sitemap: https://hippo0913.com/fr/sitemap.xml',
      ].join('\n')
    );

    const issues = auditSitemapCoverageAndRobots(tmp);
    assert.ok(issues.some((x) => x.file === '/ko/sitemap.xml' && x.reason.includes('missing ko/sitemap.xml')));
    assert.ok(issues.some((x) => x.file === '/sitemap_index.xml' && x.reason.includes('https://hippo0913.com/ja/sitemap.xml')));
    assert.ok(issues.some((x) => x.file === '/robots.txt' && x.reason.includes('sitemap_index.xml')));
    assert.ok(issues.some((x) => x.file === '/robots.txt' && x.reason.includes('https://hippo0913.com/fr/sitemap.xml')));
    assert.ok(issues.some((x) => x.file === '/robots.txt' && x.reason.includes('https://hippo0913.com/en/sitemap.xml')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('tools/audit-site.mjs CLI exits 0 on clean site and exits 1 with structured JSON on gate violations', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-audit-cli-'));
  try {
    buildFullMultilingualSite(tmp);

    const okRes = spawnSync(process.execPath, [AUDIT_CLI_PATH, '--dir', tmp, '--json'], {
      encoding: 'utf8',
    });
    assert.equal(okRes.status, 0, okRes.stderr || okRes.stdout);
    const okJson = JSON.parse(okRes.stdout);
    assert.equal(okJson.errorCount, 0);
    assert.equal(okJson.stealthRedirectIssues.length, 0);

    // Inject both a stealth UA redirect and a sitemap_index omission
    writeFile(
      tmp,
      'index.html',
      `<!doctype html><html><head>
        <link rel="canonical" href="https://hippo0913.com/">
        <link rel="alternate" hreflang="zh-CN" href="https://hippo0913.com/">
        <link rel="alternate" hreflang="en" href="https://hippo0913.com/en/">
        <link rel="alternate" hreflang="x-default" href="https://hippo0913.com/">
        <script>if (!/googlebot/i.test(navigator.userAgent)) window.location.replace('/en/');</script>
      </head><body><a href="/2026/12/01/demo/">Demo</a><img src="/img/ok.webp"></body></html>`
    );
    writeFile(
      tmp,
      'sitemap_index.xml',
      `<sitemapindex><sitemap><loc>https://hippo0913.com/sitemap.xml</loc></sitemap></sitemapindex>`
    );

    const failRes = spawnSync(process.execPath, [AUDIT_CLI_PATH, '--dir', tmp, '--json'], {
      encoding: 'utf8',
    });
    assert.equal(failRes.status, 1);
    const failJson = JSON.parse(failRes.stdout);
    assert.equal(failJson.stealthRedirectIssues.length, 1);
    assert.ok(failJson.sitemapIssues.some((x) => x.file === '/sitemap_index.xml' && x.reason.includes('/en/sitemap.xml')));
    assert.ok(failJson.errorCount >= 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('validateInlineScripts validates application/json and application/ld+json via JSON.parse while keeping JS validation intact', () => {
  const validHtml = `<!doctype html><html><head>
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"hippo0913"}</script>
    <script type='APPLICATION/LD+JSON; charset=utf-8'>{"@context":"https://schema.org","@type":"BreadcrumbList"}</script>
    <script src="/js/main.js">not-executed-inline {</script>
    <script></script>
    <script>const ok = 1 + 2; (() => ok)();</script>
    <script type="text/javascript">function greet(name) { return 'hi ' + name; }</script>
  </head><body>
    <script id="hippo-lang-targets" type="application/json">{"en":"/en/","ja":"/ja/","note":"<\\/script>"}</script>
    <script type=application/json>["a", 1, true]</script>
  </body></html>`;

  assert.doesNotThrow(() => validateInlineScripts(validHtml, 'index.html'));
});

test('validateInlineScripts rejects invalid JSON in application/json and application/ld+json script blocks', () => {
  const badJsonHtml = `<html><body><script id="hippo-lang-targets" type="application/json">{"en": "/en/",}</script></body></html>`;
  assert.throws(
    () => validateInlineScripts(badJsonHtml, 'public/index.html'),
    (err) => err instanceof Error && /Invalid inline JSON \(application\/json\) in public\/index\.html/.test(err.message)
  );

  const badLdJsonHtml = `<html><head><script type="application/ld+json">{invalid json-ld</script></head></html>`;
  assert.throws(
    () => validateInlineScripts(badLdJsonHtml, 'public/2026/12/01/demo/index.html'),
    (err) => err instanceof Error && /Invalid inline JSON \(application\/ld\+json\) in public\/2026\/12\/01\/demo\/index\.html/.test(err.message)
  );
});

test('validateInlineScripts rejects invalid inline JS and is not bypassed by data-type or data-src attributes', () => {
  const badJsHtml = `<html><body><script>const x = 'unterminated;</script></body></html>`;
  assert.throws(
    () => validateInlineScripts(badJsHtml, 'public/en/index.html'),
    (err) => err instanceof Error && /Invalid inline JS in public\/en\/index\.html/.test(err.message)
  );

  const fakeTypeHtml = `<html><body><script data-type="application/json">{"en":"/en/"}</script></body></html>`;
  assert.throws(
    () => validateInlineScripts(fakeTypeHtml, 'public/fake-type.html'),
    (err) => err instanceof Error && /Invalid inline JS in public\/fake-type\.html/.test(err.message)
  );

  const fakeSrcHtml = `<html><body><script data-src="/js/app.js">const broken = (;</script></body></html>`;
  assert.throws(
    () => validateInlineScripts(fakeSrcHtml, 'public/fake-src.html'),
    (err) => err instanceof Error && /Invalid inline JS in public\/fake-src\.html/.test(err.message)
  );
});
