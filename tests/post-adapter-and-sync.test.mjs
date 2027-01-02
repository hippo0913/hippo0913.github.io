import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  CHINESE_ONLY_POSTS,
  LOCALE_DIRS,
  LOCALE_META,
  SITE_ORIGIN,
} from '../tools/lib/locales.mjs';
import {
  FLAGSHIP_PRIORITY_SLUGS,
  buildCompanionKitNote,
  buildTrackedUrl,
  classifyPost,
  deriveSlugFromUrl,
  extractInlineImageUrls,
  loadSecretFromEnvOrFile,
  normalizeUrl,
  parseFrontMatter,
  resolveCompanionKit,
  unquoteYaml,
} from '../tools/lib/post-adapter.mjs';
import {
  LOCALE_CONFIG,
  convertBodyForDevto,
  fitDevtoTitle,
  validatePost as validateDevtoPost,
} from '../tools/sync-devto.mjs';
import { buildQiitaTags, convertBodyForQiita } from '../tools/sync-qiita.mjs';
import { buildZennMarkdown, buildZennSlug, buildZennTopics, inspectBacklogState, trimZennTitle } from '../tools/sync-zenn.mjs';
import { computeCanonicalUrl, convertMarkdownForCnblogs } from '../tools/sync-cnblogs.mjs';

test('locales single source of truth exposes all 8 locales and Chinese-only exclusions', () => {
  assert.equal(SITE_ORIGIN, 'https://hippo0913.com');
  assert.equal(LOCALE_DIRS.length, 8);
  assert.equal(LOCALE_META.length, 8);
  assert.deepEqual(
    LOCALE_META.map((l) => l.code),
    ['zh-CN', 'en', 'ja', 'ko', 'zh-TW', 'es', 'fr', 'ru']
  );
  assert.equal(
    CHINESE_ONLY_POSTS.has('linux-tools/ubuntu-gnome/08-fcitx5-chinese-ime-troubleshooting-cheatsheet.md'),
    true
  );
});

test('post-adapter: parseFrontMatter, unquoteYaml, classifyPost, extractInlineImageUrls, normalizeUrl', () => {
  assert.equal(unquoteYaml('"hello \\"world\\""'), 'hello "world"');
  assert.equal(unquoteYaml("'it''s ok'"), "it's ok");

  const sample = [
    '---',
    'title: "Test Post"',
    'date: 2026-12-16 10:00:00',
    'tags:',
    '  - Antigravity',
    '  - "MCP 与工具集成"',
    'categories: [Antigravity 实战]',
    '---',
    'Hello body',
  ].join('\n');
  const { fm, body } = parseFrontMatter(sample, 'test.md');
  assert.equal(fm.title, 'Test Post');
  assert.deepEqual(fm.tags, ['Antigravity', 'MCP 与工具集成']);
  assert.deepEqual(fm.categories, ['Antigravity 实战']);
  assert.equal(body, 'Hello body');

  assert.deepEqual(classifyPost('antigravity/adv-02-hooks.md'), { seriesKey: 'antigravity-advanced', order: 2 });
  assert.deepEqual(classifyPost('ai-tools/harness-engineering/01-harness.md'), { seriesKey: 'harness-engineering', order: 1 });

  const mdWithCode = [
    '![real](https://hippo0913.com/img/a.webp)',
    '```markdown',
    '![fake-in-code](https://hippo0913.com/img/fake.webp)',
    '```',
  ].join('\n');
  assert.deepEqual(extractInlineImageUrls(mdWithCode), ['https://hippo0913.com/img/a.webp']);
  assert.equal(normalizeUrl('https://Hippo0913.com/en/test/?utm_source=x#top'), 'https://hippo0913.com/en/test');
});

test('post-adapter: loadSecretFromEnvOrFile reads quoted entries from custom secrets file', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-secret-test-'));
  const secFile = path.join(tmpDir, '.env.secrets');
  fs.writeFileSync(secFile, 'export TEST_BLOG_DUMMY_KEY="dummy_value_123"\n', 'utf8');
  try {
    assert.equal(loadSecretFromEnvOrFile('TEST_BLOG_DUMMY_KEY', '', secFile), 'dummy_value_123');
    assert.equal(loadSecretFromEnvOrFile('NON_EXISTENT_KEY', 'fb', secFile), 'fb');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sync-devto: converts Hexo note, relative image/link, strips more, and validates cleanly', () => {
  const raw = [
    'Intro paragraph.',
    '',
    '<!-- more -->',
    '',
    '{% note info %}',
    'Important tip with [local](/en/about/) and ![img](/img/demo.webp)',
    '{% endnote %}',
  ].join('\n');
  const out = convertBodyForDevto(raw, 'https://hippo0913.com/en/2026/12/16/demo/', LOCALE_CONFIG.en);
  assert.ok(!out.includes('<!-- more -->'));
  assert.ok(!out.includes('{% note'));
  assert.ok(out.includes('https://hippo0913.com/en/about/'));
  assert.ok(out.includes('https://hippo0913.com/img/demo.webp'));
  assert.ok(out.includes('utm_source=devto'));
  assert.ok(fitDevtoTitle('A'.repeat(150), 128).length <= 128);

  const errs = validateDevtoPost(
    {
      title: 'Demo Title',
      canonicalUrl: 'https://hippo0913.com/en/2026/12/16/demo/',
      coverUrl: 'https://hippo0913.com/img/demo.webp',
      tags: ['ai', 'claude'],
      bodyMarkdown: out,
    },
    LOCALE_CONFIG.en
  );
  assert.deepEqual(errs, []);
});

test('sync-qiita & sync-zenn & sync-cnblogs: produce platform-compliant output without residual Hexo tags', () => {
  const jaBody = '{% note warning %}\n注意 [link](/ja/about/) ![c](/img/x.webp)\n{% endnote %}';
  const qiitaOut = convertBodyForQiita(jaBody, 'https://hippo0913.com/ja/2026/12/16/x/', 'https://hippo0913.com/img/x.webp');
  assert.ok(qiitaOut.includes(':::note warn'));
  assert.ok(qiitaOut.includes('https://hippo0913.com/ja/about/'));
  assert.ok(buildQiitaTags(['Claude Code'], 'claude-code').length >= 1);

  const zennSlug = buildZennSlug('antigravity/01-antigravity-overview-and-architecture.md', 'antigravity');
  assert.match(zennSlug, /^[a-z0-9_-]{12,50}$/);
  assert.ok([...trimZennTitle('あ'.repeat(90)).title].length <= 70);
  const zennTopics = buildZennTopics(['Claude Code'], 'claude-code');
  assert.ok(zennTopics.length >= 1 && zennTopics.length <= 5);
  const zennMd = buildZennMarkdown(
    {
      zennTitle: 'テスト記事',
      emoji: '🚀',
      topics: zennTopics,
      canonicalUrl: 'https://hippo0913.com/ja/2026/12/16/x/',
      coverUrl: 'https://hippo0913.com/img/x.webp',
      rawBody: jaBody,
    },
    true
  );
  assert.ok(zennMd.includes(':::message alert'));
  assert.ok(!zennMd.includes('{% note'));

  assert.equal(
    computeCanonicalUrl('2026-12-16 10:00:00', 'ai-tools/demo.md'),
    'https://hippo0913.com/2026/12/16/ai-tools/demo/'
  );
  const cnblogs = convertMarkdownForCnblogs('{% note info %}\n正文 ![图](/img/a.webp)\n{% endnote %}', {
    title: '测试文章',
    canonicalUrl: 'https://hippo0913.com/2026/12/16/ai-tools/demo/',
    cover: '/img/a.webp',
    slug: 'demo',
    seriesKey: 'harness-engineering',
    relPath: 'ai-tools/harness-engineering/demo.md',
  });
  assert.ok(!cnblogs.bodyMarkdown.includes('{% note'));
  assert.ok(cnblogs.bodyMarkdown.includes('https://hippo0913.com/img/a.webp'));
  assert.ok(cnblogs.inlineImageUrls.includes('https://hippo0913.com/img/a.webp'));
  assert.ok(cnblogs.bodyMarkdown.includes('utm_source=cnblogs&utm_medium=syndication&utm_campaign=demo'));
  assert.ok(cnblogs.bodyMarkdown.includes('https://github.com/hippo0913/agent-harness-starter?utm_source=cnblogs&utm_medium=syndication&utm_campaign=demo'));
});

test('post-adapter: UTM builder, Value-Ladder companion kit mapping, and flagship order', () => {
  assert.equal(FLAGSHIP_PRIORITY_SLUGS[0], '05-vim9-vimplus-frosted-glass-and-performance');
  assert.equal(deriveSlugFromUrl('https://hippo0913.com/en/2026/12/03/linux-tools/ubuntu-gnome/05-vim9/'), '05-vim9');
  assert.equal(
    buildTrackedUrl('https://hippo0913.com/en/demo/', { source: 'devto', campaign: 'demo' }),
    'https://hippo0913.com/en/demo/?utm_source=devto&utm_medium=syndication&utm_campaign=demo'
  );
  assert.equal(
    buildTrackedUrl('https://hippo0913.com/en/demo/?ref=1#sec', { source: 'qiita', campaign: 'demo' }),
    'https://hippo0913.com/en/demo/?ref=1&utm_source=qiita&utm_medium=syndication&utm_campaign=demo#sec'
  );

  assert.equal(resolveCompanionKit('ubuntu-gnome', '')?.repo, 'ubuntu-dev-workstation-kit');
  assert.equal(resolveCompanionKit('antigravity-advanced', '')?.repo, 'agy-multi-session-kit');
  assert.equal(resolveCompanionKit('harness-engineering', '')?.repo, 'agent-harness-starter');
  assert.equal(resolveCompanionKit('other', 'misc/hello.md'), null);

  const noteJa = buildCompanionKitNote({
    seriesKey: 'ubuntu-gnome',
    locale: 'ja',
    source: 'qiita',
    campaign: '05-vim9',
  });
  assert.ok(noteJa.includes('hippo0913/ubuntu-dev-workstation-kit'));
  assert.ok(noteJa.includes('utm_source=qiita&utm_medium=syndication&utm_campaign=05-vim9'));

  const devtoOut = convertBodyForDevto('Body text', 'https://hippo0913.com/en/2026/12/03/linux-tools/05-vim9/', LOCALE_CONFIG.en, {
    slug: '05-vim9',
    seriesKey: 'ubuntu-gnome',
    relPath: 'linux-tools/ubuntu-gnome/05-vim9.md',
  });
  assert.ok(devtoOut.includes('utm_source=devto&utm_medium=syndication&utm_campaign=05-vim9'));
  assert.ok(devtoOut.includes('https://github.com/hippo0913/ubuntu-dev-workstation-kit?utm_source=devto&utm_medium=syndication&utm_campaign=05-vim9'));

  const qiitaOut = convertBodyForQiita('本文', 'https://hippo0913.com/ja/2026/12/03/antigravity/adv-01/', '', {
    slug: 'adv-01',
    seriesKey: 'antigravity-advanced',
    relPath: 'antigravity/adv-01.md',
  });
  assert.ok(qiitaOut.includes('utm_source=qiita&utm_medium=syndication&utm_campaign=adv-01'));
  assert.ok(qiitaOut.includes('https://github.com/hippo0913/agy-multi-session-kit?utm_source=qiita&utm_medium=syndication&utm_campaign=adv-01'));

  const zennMd = buildZennMarkdown(
    {
      rawSlug: '01-harness',
      seriesKey: 'harness-engineering',
      relPath: 'ai-tools/harness-engineering/01-harness.md',
      fullTitle: 'Agent Harness 設計ガイド',
      zennTitle: 'テスト',
      emoji: '⚙️',
      topics: ['ai'],
      canonicalUrl: 'https://hippo0913.com/ja/2026/12/10/ai-tools/harness-engineering/01-harness/',
      coverUrl: '',
      rawBody: '本文',
    },
    true
  );
  assert.ok(
    zennMd.includes(
      '[Agent Harness 設計ガイド](https://hippo0913.com/ja/2026/12/10/ai-tools/harness-engineering/01-harness/?utm_source=zenn&utm_medium=syndication&utm_campaign=01-harness)'
    )
  );
  assert.ok(!zennMd.includes('[hippo0913.com/ja/]'));
  assert.ok(!zennMd.includes('8 言語アーカイブ'));
  assert.ok(zennMd.includes('utm_source=zenn&utm_medium=syndication&utm_campaign=01-harness'));
  assert.ok(zennMd.includes('https://github.com/hippo0913/agent-harness-starter?utm_source=zenn&utm_medium=syndication&utm_campaign=01-harness'));
});

test('sync footers: use natural original article links without bare domain locale homepage templates', () => {
  const bareLocaleAnchorRe = /\[hippo0913\.com\/(?:en|es|fr|ja|ko|ru|zh-tw)?\/?\]/i;

  // 1. Dev.to across en / es / fr (with title, with brackets in title, and title-less fallback)
  for (const [lang, sampleTitle] of [
    ['en', 'Ubuntu GNOME [24.04] Visual Unification Guide'],
    ['es', 'Guía de unificación visual en Ubuntu GNOME'],
    ['fr', 'Guide complet pour Ubuntu GNOME'],
  ]) {
    const locale = LOCALE_CONFIG[lang];
    const canonical = `${locale.baseUrl}/2026/12/03/linux-tools/05-vim9/`;
    const tracked = `${canonical}?utm_source=devto&utm_medium=syndication&utm_campaign=05-vim9`;
    const outWithTitle = convertBodyForDevto('Body text', canonical, locale, {
      title: sampleTitle,
      slug: '05-vim9',
      seriesKey: 'ubuntu-gnome',
      relPath: 'linux-tools/ubuntu-gnome/05-vim9.md',
    });
    const expectedAnchor = sampleTitle.replace(/\[/g, '\\[').replace(/\]/g, '\\]');
    assert.ok(outWithTitle.includes(`[${expectedAnchor}](${tracked})`), `devto(${lang}) should link article title with UTM`);
    assert.doesNotMatch(outWithTitle, bareLocaleAnchorRe, `devto(${lang}) must not include bare domain anchor`);
    assert.ok(!outWithTitle.includes(`${locale.baseUrl}/?utm_source=devto`), `devto(${lang}) must not append locale homepage link`);
    assert.deepEqual(
      validateDevtoPost(
        {
          title: sampleTitle,
          canonicalUrl: canonical,
          coverUrl: 'https://hippo0913.com/img/demo.webp',
          tags: locale.langTag ? [locale.langTag, 'ubuntu'] : ['ubuntu'],
          bodyMarkdown: outWithTitle,
        },
        locale
      ),
      []
    );

    const outFallback = convertBodyForDevto('Body text', canonical, locale, { slug: '05-vim9' });
    assert.ok(outFallback.includes(`(${tracked})`), `devto(${lang}) fallback should keep tracked original URL`);
    assert.doesNotMatch(outFallback, bareLocaleAnchorRe);
    assert.ok(!outFallback.includes(`${locale.baseUrl}/?utm_source=devto`));
  }

  // 2. Qiita (with title & fallback)
  const jaCanonical = 'https://hippo0913.com/ja/2026/12/03/antigravity/adv-01/';
  const qiitaTracked = `${jaCanonical}?utm_source=qiita&utm_medium=syndication&utm_campaign=adv-01`;
  const qiitaWithTitle = convertBodyForQiita('本文', jaCanonical, '', {
    title: 'Antigravity マルチセッション実践ガイド',
    slug: 'adv-01',
    seriesKey: 'antigravity-advanced',
    relPath: 'antigravity/adv-01.md',
  });
  assert.ok(qiitaWithTitle.includes(`[Antigravity マルチセッション実践ガイド](${qiitaTracked})`));
  assert.doesNotMatch(qiitaWithTitle, bareLocaleAnchorRe);
  assert.ok(!qiitaWithTitle.includes('8 言語アーカイブ'));
  assert.ok(!qiitaWithTitle.includes('https://hippo0913.com/ja/?utm_source=qiita'));

  const qiitaFallback = convertBodyForQiita('本文', jaCanonical, '', { slug: 'adv-01' });
  assert.ok(qiitaFallback.includes(`[オリジナル記事を Hippo's Tech Blog で読む](${qiitaTracked})`));
  assert.doesNotMatch(qiitaFallback, bareLocaleAnchorRe);
  assert.ok(!qiitaFallback.includes('https://hippo0913.com/ja/?utm_source=qiita'));

  // 3. Zenn (fullTitle, zennTitle fallback, empty title fallback)
  const zennTracked = `${jaCanonical}?utm_source=zenn&utm_medium=syndication&utm_campaign=adv-01`;
  const zennFallbackTitle = buildZennMarkdown(
    {
      rawSlug: 'adv-01',
      zennTitle: 'Zenn タイトル',
      emoji: '🚀',
      topics: ['ai'],
      canonicalUrl: jaCanonical,
      coverUrl: '',
      rawBody: '本文',
    },
    true
  );
  assert.ok(zennFallbackTitle.includes(`[Zenn タイトル](${zennTracked})`));
  assert.doesNotMatch(zennFallbackTitle, bareLocaleAnchorRe);
  assert.ok(!zennFallbackTitle.includes('https://hippo0913.com/ja/?utm_source=zenn'));

  const zennEmptyTitle = buildZennMarkdown(
    {
      rawSlug: 'adv-01',
      zennTitle: '',
      emoji: '🚀',
      topics: ['ai'],
      canonicalUrl: jaCanonical,
      coverUrl: '',
      rawBody: '本文',
    },
    true
  );
  assert.ok(zennEmptyTitle.includes(`[オリジナル記事を Hippo's Tech Blog で読む](${zennTracked})`));
  assert.doesNotMatch(zennEmptyTitle, bareLocaleAnchorRe);

  // 4. CNBlogs (with title & fallback, no redundant homepage link)
  const zhCanonical = 'https://hippo0913.com/2026/12/16/ai-tools/demo/';
  const cnblogsTracked = `${zhCanonical}?utm_source=cnblogs&utm_medium=syndication&utm_campaign=demo`;
  const cnblogsWithTitle = convertMarkdownForCnblogs('正文内容', {
    title: 'Agent Harness 工程化实践',
    canonicalUrl: zhCanonical,
    cover: '',
    slug: 'demo',
    seriesKey: 'harness-engineering',
    relPath: 'ai-tools/harness-engineering/demo.md',
  });
  assert.ok(cnblogsWithTitle.bodyMarkdown.includes(`\n\n---\n\n> **原文链接**：[Agent Harness 工程化实践](${cnblogsTracked})`));
  assert.doesNotMatch(cnblogsWithTitle.bodyMarkdown, bareLocaleAnchorRe);
  assert.ok(!cnblogsWithTitle.bodyMarkdown.includes('专题导航'));
  assert.ok(!cnblogsWithTitle.bodyMarkdown.includes('https://hippo0913.com/?utm_source=cnblogs'));

  const cnblogsFallback = convertMarkdownForCnblogs('正文内容', {
    title: '',
    canonicalUrl: zhCanonical,
    cover: '',
    slug: 'demo',
  });
  assert.ok(cnblogsFallback.bodyMarkdown.includes(`[查看持续更新版原文](${cnblogsTracked})`));
  assert.ok(!cnblogsFallback.bodyMarkdown.includes('https://hippo0913.com/?utm_source=cnblogs'));
});

test('sync-zenn: inspectBacklogState computes stuck duration without mutating files', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-zenn-backlog-'));
  try {
    const readme = [
      '# Zenn',
      'Backlog signature: slug-a,slug-b',
      'Backlog stuck since: 2026-12-16T00:00:00.000Z',
      '',
    ].join('\n');
    const readmePath = path.join(tmpDir, 'README.md');
    fs.writeFileSync(readmePath, readme, 'utf8');

    const nowMs = Date.parse('2026-12-18T12:00:00.000Z');
    const state = inspectBacklogState(tmpDir, ['slug-a', 'slug-b'], nowMs);
    assert.equal(state.stuckSinceIso, '2026-12-16T00:00:00.000Z');
    assert.equal(state.stuckHours, 60);
    assert.equal(fs.readFileSync(readmePath, 'utf8'), readme);

    const changed = inspectBacklogState(tmpDir, ['slug-b'], nowMs);
    assert.equal(changed.stuckHours, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
