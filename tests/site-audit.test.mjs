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
  auditSocialCardImages,
  auditStealthRedirects,
  runSiteAudit,
} from '../tools/audit-site.mjs';

const require = createRequire(import.meta.url);
const { validateInlineScripts } = require('../tools/build-all.js');
const { LOCALES } = require('../scripts/i18n-locales.js');

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const AUDIT_CLI_PATH = path.resolve(REPO_ROOT, 'tools', 'audit-site.mjs');
const SEO_ENHANCE_PATH = require.resolve('../scripts/seo-a11y-enhance.js');

function loadSeoEnhanceFilter(language = 'zh-CN') {
  const filters = [];
  const origHexo = globalThis.hexo;
  const mockHexo = {
    config: {
      language,
      title: 'Test Blog',
      description: 'Test Description',
    },
    extend: {
      filter: {
        register(name, fn, priority = 10) {
          filters.push({ name, fn, priority });
        },
      },
    },
  };

  globalThis.hexo = mockHexo;
  try {
    delete require.cache[SEO_ENHANCE_PATH];
    require(SEO_ENHANCE_PATH);
    const afterRender = filters.find(
      (f) => f.name === 'after_render:html' && f.priority === 20
    );
    assert.ok(afterRender, 'expected priority-20 after_render:html filter');
    return (html, data) => {
      const prevHexo = globalThis.hexo;
      globalThis.hexo = mockHexo;
      try {
        return afterRender.fn(html, data);
      } finally {
        globalThis.hexo = prevHexo;
      }
    };
  } finally {
    globalThis.hexo = origHexo;
  }
}

function makePngBuffer(width, height) {
  const buf = Buffer.alloc(24, 0);
  buf[0] = 0x89;
  buf.write('PNG\r\n\x1a\n', 1, 'latin1');
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

function makeWebpVp8xBuffer(width, height) {
  const buf = Buffer.alloc(30, 0);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(22, 4);
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8X', 12, 'ascii');
  buf.writeUInt32LE(10, 16);
  const w = width - 1;
  const h = height - 1;
  buf[24] = w & 0xff;
  buf[25] = (w >> 8) & 0xff;
  buf[26] = (w >> 16) & 0xff;
  buf[27] = h & 0xff;
  buf[28] = (h >> 8) & 0xff;
  buf[29] = (h >> 16) & 0xff;
  return buf;
}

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

test('seo-a11y-enhance upgrades /img/xx.webp social image to 1376x768 brand card on non-post pages across all 8 locales', () => {
  const brandUrl = 'https://hippo0913.com/img/covers/claude-workflow.webp';
  const nonPostPaths = [
    'index.html',
    'categories/index.html',
    'categories/AI-Tools/index.html',
    'tags/index.html',
    'tags/Claude-Code/index.html',
    'archives/index.html',
    'archives/2026/12/index.html',
    'about/index.html',
    'page/2/index.html',
  ];

  for (const loc of LOCALES) {
    const filter = loadSeoEnhanceFilter(loc.code);
    const localizedAvatar = loc.isDefault
      ? 'https://hippo0913.com/img/xx.webp'
      : `https://hippo0913.com${loc.prefix}/img/xx.webp`;

    for (const pagePath of nonPostPaths) {
      const inputHtml = `<!doctype html><html><head>
        <title>Page</title>
        <meta property="og:type" content="website">
        <meta property="og:title" content="Test Page">
        <meta property="og:description" content="Test Desc">
        <meta property="og:image" content="${localizedAvatar}">
        <meta name="twitter:card" content="summary_large_image">
        <meta name="twitter:image" content="${localizedAvatar}">
      </head><body><img class="avatar-img" src="/img/xx.webp" alt="avatar"></body></html>`;

      const out = filter(inputHtml, { path: pagePath });
      assert.match(
        out,
        new RegExp(`<meta\\s+property="og:image"\\s+content="${brandUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`),
        `${loc.code} ${pagePath} should upgrade og:image`
      );
      assert.match(
        out,
        new RegExp(`<meta\\s+name="twitter:image"\\s+content="${brandUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`),
        `${loc.code} ${pagePath} should upgrade twitter:image`
      );
      assert.match(
        out,
        /<meta\s+property="og:image:width"\s+content="1376">/,
        `${loc.code} ${pagePath} should set og:image:width=1376`
      );
      assert.match(
        out,
        /<meta\s+property="og:image:height"\s+content="768">/,
        `${loc.code} ${pagePath} should set og:image:height=768`
      );
      // Body avatar <img> must stay untouched
      assert.ok(
        out.includes('<img class="avatar-img" src="/img/xx.webp"'),
        `${loc.code} ${pagePath} should not rewrite body avatar <img>`
      );
    }
  }
});

test('seo-a11y-enhance updates existing stale og:image:width/height, syncs missing twitter:image, handles twitter-only avatar, and preserves posts & custom covers', () => {
  const filter = loadSeoEnhanceFilter('zh-CN');
  const brandUrl = 'https://hippo0913.com/img/covers/claude-workflow.webp';

  // 1. Existing stale 220x220 width/height + missing twitter:image
  const staleHtml = `<!doctype html><html><head>
    <meta property="og:title" content="About">
    <meta content="https://hippo0913.com/img/xx.webp" property="og:image">
    <meta property="og:image:width" content="220">
    <meta property="og:image:height" content="220">
    <meta name="twitter:card" content="summary_large_image">
  </head><body></body></html>`;
  const staleOut = filter(staleHtml, { path: 'about/index.html' });
  assert.ok(staleOut.includes(`content="${brandUrl}" property="og:image"`));
  assert.equal((staleOut.match(/property="og:image:width"/gi) || []).length, 1);
  assert.equal((staleOut.match(/property="og:image:height"/gi) || []).length, 1);
  assert.match(staleOut, /<meta\s+property="og:image:width"\s+content="1376">/);
  assert.match(staleOut, /<meta\s+property="og:image:height"\s+content="768">/);
  assert.ok(staleOut.includes(`<meta name="twitter:image" content="${brandUrl}">`));

  // 2. Non-post page with only twitter:image=/img/xx.webp
  const twitterOnlyHtml = `<!doctype html><html><head>
    <meta property="og:title" content="Tags">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:image" content="/img/xx.webp">
  </head><body></body></html>`;
  const twitterOnlyOut = filter(twitterOnlyHtml, { path: 'tags/index.html' });
  assert.ok(twitterOnlyOut.includes(`<meta name="twitter:image" content="${brandUrl}">`));
  assert.ok(twitterOnlyOut.includes(`<meta property="og:image" content="${brandUrl}">`));
  assert.match(twitterOnlyOut, /<meta\s+property="og:image:width"\s+content="1376">/);
  assert.match(twitterOnlyOut, /<meta\s+property="og:image:height"\s+content="768">/);

  // 3. Non-post page with explicit custom cover stays untouched
  const customCoverHtml = `<!doctype html><html><head>
    <meta property="og:title" content="Resources">
    <meta property="og:image" content="https://hippo0913.com/img/covers/claude-integrations.webp">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:image" content="https://hippo0913.com/img/covers/claude-integrations.webp">
  </head><body></body></html>`;
  const customCoverOut = filter(customCoverHtml, { path: 'claude-code-resources/index.html' });
  assert.ok(customCoverOut.includes('https://hippo0913.com/img/covers/claude-integrations.webp'));
  assert.ok(!customCoverOut.includes(brandUrl));

  // 4. Post page must NOT be auto-upgraded
  const postHtml = `<!doctype html><html><head>
    <meta property="og:type" content="article">
    <meta property="og:title" content="Demo Post">
    <meta property="og:image" content="https://hippo0913.com/img/xx.webp">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:image" content="https://hippo0913.com/img/xx.webp">
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"BlogPosting","headline":"Demo"}</script>
  </head><body></body></html>`;
  const postOut = filter(postHtml, { path: '2026/12/01/demo/index.html' });
  assert.ok(postOut.includes('<meta property="og:image" content="https://hippo0913.com/img/xx.webp">'));
  assert.ok(postOut.includes('<meta name="twitter:image" content="https://hippo0913.com/img/xx.webp">'));
  assert.ok(!postOut.includes(brandUrl));
});

test('auditSocialCardImages blocks local og:image smaller than 600x315 on summary_large_image pages and enforces boundaries', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-audit-og-size-'));
  try {
    buildFullMultilingualSite(tmp);
    writeFile(tmp, 'img/avatar-220.webp', makeWebpVp8xBuffer(220, 220));
    writeFile(tmp, 'img/too-narrow.png', makePngBuffer(599, 315));
    writeFile(tmp, 'img/too-short.png', makePngBuffer(600, 314));
    writeFile(tmp, 'img/exact-min.png', makePngBuffer(600, 315));
    writeFile(tmp, 'img/brand-wide.webp', makeWebpVp8xBuffer(1376, 768));
    writeFile(tmp, 'img/corrupt.webp', Buffer.from('not-a-valid-image'));

    // Failing: 220x220 avatar with summary_large_image
    writeFile(
      tmp,
      'index.html',
      `<!doctype html><html><head>
        <link rel="canonical" href="https://hippo0913.com/">
        <link rel="alternate" hreflang="zh-CN" href="https://hippo0913.com/">
        <link rel="alternate" hreflang="en" href="https://hippo0913.com/en/">
        <link rel="alternate" hreflang="x-default" href="https://hippo0913.com/">
        <meta name="twitter:card" content="summary_large_image">
        <meta property="og:image" content="https://hippo0913.com/img/avatar-220.webp">
      </head><body><a href="/2026/12/01/demo/">Demo</a></body></html>`
    );
    // Failing: 599x315
    writeFile(
      tmp,
      'en/index.html',
      `<!doctype html><html><head>
        <link rel="canonical" href="https://hippo0913.com/en/">
        <link rel="alternate" hreflang="zh-CN" href="https://hippo0913.com/">
        <link rel="alternate" hreflang="en" href="https://hippo0913.com/en/">
        <link rel="alternate" hreflang="x-default" href="https://hippo0913.com/">
        <meta content="summary_large_image" name="twitter:card">
        <meta content="/img/too-narrow.png" property="og:image">
      </head><body><a href="/en/2026/12/01/demo/">Demo EN</a></body></html>`
    );
    // Failing: 600x314
    writeFile(
      tmp,
      'ja/index.html',
      `<!doctype html><html><head>
        <link rel="canonical" href="https://hippo0913.com/ja/">
        <meta name="twitter:card" content="summary_large_image">
        <meta property="og:image" content="https://hippo0913.com/img/too-short.png">
      </head><body><a href="/ja/">Home JA</a></body></html>`
    );
    // Failing: corrupt local og:image cannot bypass gate
    writeFile(
      tmp,
      'about/index.html',
      `<!doctype html><html><head>
        <link rel="canonical" href="https://hippo0913.com/about/">
        <meta name="twitter:card" content="summary_large_image">
        <meta property="og:image" content="https://hippo0913.com/img/corrupt.webp">
      </head><body>About</body></html>`
    );
    // Passing: exact 600x315
    writeFile(
      tmp,
      'tags/index.html',
      `<!doctype html><html><head>
        <link rel="canonical" href="https://hippo0913.com/tags/">
        <meta name="twitter:card" content="summary_large_image">
        <meta property="og:image" content="https://hippo0913.com/img/exact-min.png">
      </head><body>Tags</body></html>`
    );
    // Passing: 1376x768 brand card
    writeFile(
      tmp,
      'categories/index.html',
      `<!doctype html><html><head>
        <link rel="canonical" href="https://hippo0913.com/categories/">
        <meta name="twitter:card" content="summary_large_image">
        <meta property="og:image" content="https://hippo0913.com/img/brand-wide.webp">
      </head><body>Categories</body></html>`
    );
    // Passing: twitter:card=summary allows small 220x220 image
    writeFile(
      tmp,
      'archives/index.html',
      `<!doctype html><html><head>
        <link rel="canonical" href="https://hippo0913.com/archives/">
        <meta name="twitter:card" content="summary">
        <meta property="og:image" content="https://hippo0913.com/img/avatar-220.webp">
      </head><body>Archives</body></html>`
    );
    // Passing: external og:image is ignored by local dimension gate
    writeFile(
      tmp,
      'external/index.html',
      `<!doctype html><html><head>
        <link rel="canonical" href="https://hippo0913.com/external/">
        <meta name="twitter:card" content="summary_large_image">
        <meta property="og:image" content="https://cdn.example.com/small.png">
      </head><body>External</body></html>`
    );

    const issues = auditSocialCardImages(tmp);
    assert.equal(issues.length, 4);
    assert.ok(issues.some((x) => x.page === '/' && x.width === 220 && x.height === 220));
    assert.ok(issues.some((x) => x.page === '/en/' && x.width === 599 && x.height === 315));
    assert.ok(issues.some((x) => x.page === '/ja/' && x.width === 600 && x.height === 314));
    assert.ok(issues.some((x) => x.page === '/about/' && /dimensions/i.test(x.reason)));

    // Verify runSiteAudit & CLI report socialImageIssues and exit 1
    const cliRes = spawnSync(process.execPath, [AUDIT_CLI_PATH, '--dir', tmp, '--json'], {
      encoding: 'utf8',
    });
    assert.equal(cliRes.status, 1);
    const cliJson = JSON.parse(cliRes.stdout);
    assert.equal(cliJson.socialImageIssues.length, 4);
    assert.ok(cliJson.errorCount >= 4);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('auditSocialCardImages blocks symlink escape outside publicDir and end-to-end seo-a11y-enhance clears real xx.webp gate', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-audit-og-e2e-'));
  const outsideTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-audit-outside-'));
  try {
    buildFullMultilingualSite(tmp);
    // Copy real source/img/xx.webp (220x220) and source/img/covers/claude-workflow.webp (1376x768)
    fs.mkdirSync(path.join(tmp, 'img', 'covers'), { recursive: true });
    fs.copyFileSync(
      path.join(REPO_ROOT, 'source', 'img', 'xx.webp'),
      path.join(tmp, 'img', 'xx.webp')
    );
    fs.copyFileSync(
      path.join(REPO_ROOT, 'source', 'img', 'covers', 'claude-workflow.webp'),
      path.join(tmp, 'img', 'covers', 'claude-workflow.webp')
    );

    // 1. Symlink escape test: public/img/escape.png -> outside file
    const outsideImg = path.join(outsideTmp, 'secret.png');
    fs.writeFileSync(outsideImg, makePngBuffer(1376, 768));
    fs.symlinkSync(outsideImg, path.join(tmp, 'img', 'escape.png'));
    writeFile(
      tmp,
      'escape/index.html',
      `<!doctype html><html><head>
        <link rel="canonical" href="https://hippo0913.com/escape/">
        <meta name="twitter:card" content="summary_large_image">
        <meta property="og:image" content="https://hippo0913.com/img/escape.png">
      </head><body>Escape</body></html>`
    );
    const escapeIssues = auditSocialCardImages(tmp);
    assert.ok(escapeIssues.some((x) => x.page === '/escape/' && /outside|symlink/i.test(x.reason)));
    fs.rmSync(path.join(tmp, 'escape'), { recursive: true, force: true });
    fs.unlinkSync(path.join(tmp, 'img', 'escape.png'));

    // 2. End-to-end: unenhanced non-post homepage with real 220x220 xx.webp fails gate
    const rawHomeHtml = `<!doctype html><html><head>
      <link rel="canonical" href="https://hippo0913.com/">
      <link rel="alternate" hreflang="zh-CN" href="https://hippo0913.com/">
      <link rel="alternate" hreflang="en" href="https://hippo0913.com/en/">
      <link rel="alternate" hreflang="x-default" href="https://hippo0913.com/">
      <meta property="og:type" content="website">
      <meta property="og:title" content="小河马的博客">
      <meta property="og:image" content="https://hippo0913.com/img/xx.webp">
      <meta name="twitter:card" content="summary_large_image">
      <meta name="twitter:image" content="https://hippo0913.com/img/xx.webp">
    </head><body><a href="/2026/12/01/demo/">Demo</a></body></html>`;

    writeFile(tmp, 'index.html', rawHomeHtml);
    const beforeReport = runSiteAudit(tmp);
    assert.equal(beforeReport.socialImageIssues.length, 1);
    assert.equal(beforeReport.socialImageIssues[0].width, 220);
    assert.equal(beforeReport.socialImageIssues[0].height, 220);

    // After seo-a11y-enhance upgrades it to real 1376x768 claude-workflow.webp, gate passes cleanly
    const filter = loadSeoEnhanceFilter('zh-CN');
    const enhancedHomeHtml = filter(rawHomeHtml, { path: 'index.html' });
    writeFile(tmp, 'index.html', enhancedHomeHtml);
    const afterReport = runSiteAudit(tmp);
    assert.equal(afterReport.socialImageIssues.length, 0);
    assert.equal(afterReport.errorCount, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.rmSync(outsideTmp, { recursive: true, force: true });
  }
});
