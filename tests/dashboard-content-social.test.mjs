import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildContentHealth,
  buildSocialSnippets,
  CONTENT_HEALTH_TOP_LIMIT,
  loadLinkCheckSnapshot,
  SOCIAL_SNIPPETS_LIMIT,
} from '../tools/update-dashboard-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function makeRichPost({
  title,
  date,
  updated = '',
  category = 'AI 工具系列',
  tags = ['Claude Code', 'MCP'],
  description = '结合本地实测配置，拆解常见排查步骤与边界取舍。',
  cli = false,
  version = false,
  config = false,
  externalUrls = [],
  extraBody = '',
} = {}) {
  const fmLines = [
    '---',
    `title: "${title}"`,
    `date: ${date}`,
    ...(updated ? [`updated: ${updated}`] : []),
    'categories:',
    `  - ${category}`,
    'tags:',
    ...tags.map(t => `  - ${t}`),
    `description: "${description}"`,
    '---',
    '',
  ];

  const bodyLines = [
    '日常自动化流水线里，配置散落和版本漂移最容易导致线上任务静默失败。',
    '',
    '<!-- more -->',
    '',
    '## 核心结论与实测对比',
    '',
    '| 检查项 | 优化前 | 优化后 |',
    '| --- | --- | --- |',
    '| 单次校验耗时 | 12 秒 | 0.8 秒 |',
    '| 失败可回滚性 | 手动排查 | 一键回退 |',
    '',
    '- 将高频校验收口到单一脚本，避免多处复制粘贴造成规则漂移。',
    '- 输出字段只保留必要摘要，控制数据文件体积与前端加载开销。',
  ];

  if (cli) {
    bodyLines.push(
      '',
      '## 关键命令',
      '',
      '```bash',
      'npm test -- --test-concurrency=4',
      'git status --short',
      '```'
    );
  }

  if (version) {
    bodyLines.push('', '本机实测环境为 Node.js v22.12.0 与 Hexo 7.3.0。');
  }

  if (config) {
    bodyLines.push(
      '',
      '## 最小配置',
      '',
      '在 `settings.json` 中写入最小开关：',
      '',
      '```json',
      '{ "strictMode": true, "timeoutMs": 10000 }',
      '```'
    );
  }

  if (externalUrls.length > 0) {
    bodyLines.push('', '## 参考资料', '');
    for (const u of externalUrls) {
      bodyLines.push(`- [参考文档](${u})`);
    }
  }

  bodyLines.push(
    '',
    '## 边界与踩坑提醒',
    '',
    '- 改动前先保留旧快照备份，避免在未验证的目录里覆盖生产配置。',
    '- 遇到外部接口不可用时必须打印明确告警日志，禁止静默吞错。'
  );

  if (extraBody) {
    bodyLines.push('', extraBody);
  }

  return fmLines.concat(bodyLines).join('\n') + '\n';
}

test('buildContentHealth: computes 90-day stale metrics, sorts by ageDays & signals, caps Top 15, and resolves canonical URLs', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-content-health-'));
  const postsDir = path.join(tmpDir, 'source', '_posts');
  fs.mkdirSync(path.join(postsDir, 'ai-tools'), { recursive: true });

  const now = new Date('2027-01-02T12:00:00+08:00');
  try {
    // 18 stale high-volatility posts (so Top 15 cap is exercised)
    for (let i = 1; i <= 18; i++) {
      // Make posts #1 and #2 share exact same effective date so signal-count tie-breaker is verified
      const isTieA = i === 1;
      const isTieB = i === 2;
      const dayOffset = isTieA || isTieB ? 200 : 95 + i * 5;
      const effMs = now.getTime() - dayOffset * 86_400_000;
      const effYmd = new Date(effMs).toISOString().slice(0, 10);

      // Post #18 (185 days old, guaranteed in Top 15) has older publish `date` than `updated`
      // to verify URL uses `date`, not `updated`
      const pubYmd = i === 18 ? '2026-01-15' : effYmd;
      const updatedStr = i === 18 ? `${effYmd} 10:00:00` : '';

      const slug = `stale-${String(i).padStart(2, '0')}`;
      const content = makeRichPost({
        title: `过期实战文章 ${i}`,
        date: `${pubYmd} 10:00:00`,
        updated: updatedStr,
        cli: true,
        version: isTieB || i % 2 === 0,
        config: isTieB || i % 3 === 0,
        externalUrls:
          i === 1
            ? [
                'https://docs.anthropic.com/en/docs/claude-code',
                'https://docs.anthropic.com/en/docs/claude-code#duplicate-hash',
                'https://hippo0913.com/2026/01/01/self/',
                'https://example.com/placeholder',
                'http://127.0.0.1:8080/local',
              ]
            : i === 2
              ? ['https://github.com/hexojs/hexo']
              : [],
      });
      fs.writeFileSync(path.join(postsDir, 'ai-tools', `${slug}.md`), content, 'utf8');
    }

    // 1 fresh high-volatility post (10 days old -> not stale)
    fs.writeFileSync(
      path.join(postsDir, 'ai-tools', 'fresh-01.md'),
      makeRichPost({
        title: '近期新文章',
        date: '2026-12-23 10:00:00',
        cli: true,
        version: true,
        config: true,
      }),
      'utf8'
    );

    // 1 stale low-volatility post (no cli/version/config signals -> not flagged)
    fs.writeFileSync(
      path.join(postsDir, 'ai-tools', 'stale-essay.md'),
      [
        '---',
        'title: "思考随笔：写作习惯复盘"',
        'date: 2026-01-01 10:00:00',
        '---',
        '',
        '这是一篇纯理念复盘文章，没有命令行或版本号细节。',
      ].join('\n'),
      'utf8'
    );

    const articleMap = new Map([
      ['stale-02', { blogUrl: 'https://hippo0913.com/custom-from-map/stale-02/' }],
    ]);

    const health = buildContentHealth({
      postsDir,
      repoRoot: tmpDir,
      staleDays: 90,
      now,
      articleMap,
    });

    assert.equal(health.totalPosts, 20);
    assert.equal(health.staleDays, 90);
    assert.equal(health.staleCount, 18);
    // Only docs.anthropic.com + github.com/hexojs/hexo survive deduplication & placeholder/own-host filtering
    assert.equal(health.uniqueExternalUrls, 2);
    assert.equal(health.stalePosts.length, CONTENT_HEALTH_TOP_LIMIT);

    // Verify sorting: ageDays DESC, then signals.length DESC
    for (let idx = 1; idx < health.stalePosts.length; idx++) {
      const prev = health.stalePosts[idx - 1];
      const curr = health.stalePosts[idx];
      assert.ok(
        prev.ageDays > curr.ageDays ||
          (prev.ageDays === curr.ageDays && prev.signals.length >= curr.signals.length),
        `unsorted stalePosts at ${idx - 1} -> ${idx}`
      );
    }

    // Tie-breaker check: stale-02 (3 signals) ranks ahead of stale-01 (1 signal) at ageDays=200
    assert.equal(health.stalePosts[0].slug, 'stale-02');
    assert.equal(health.stalePosts[0].signals.length, 3);
    assert.equal(health.stalePosts[0].url, 'https://hippo0913.com/custom-from-map/stale-02/');
    assert.equal(health.stalePosts[1].slug, 'stale-01');
    assert.equal(health.stalePosts[1].signals.length, 1);

    // Verify URL derives from published `date` (2026/01/15) rather than `updated` for stale-18
    const stale18 = health.stalePosts.find(p => p.slug === 'stale-18');
    assert.ok(stale18, 'expected stale-18 in top 15');
    assert.equal(stale18.url, 'https://hippo0913.com/2026/01/15/ai-tools/stale-18/');

    // Verify compact schema (no evidence, no links, no raw body)
    for (const item of health.stalePosts) {
      assert.equal(typeof item.title, 'string');
      assert.match(item.url, /^https:\/\/hippo0913\.com\//);
      assert.match(item.effectiveDate, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(typeof item.ageDays, 'number');
      assert.ok(item.ageDays > 90);
      assert.ok(Array.isArray(item.signals) && item.signals.length > 0);
      assert.equal('evidence' in item, false);
      assert.equal('body' in item, false);
    }
    assert.equal('links' in health, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('buildSocialSnippets: blends Top popular + latest posts into Top 8 deduplicated copyable drafts without raw body bloat', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-social-snippets-'));
  const postsDir = path.join(tmpDir, 'source', '_posts');
  fs.mkdirSync(path.join(postsDir, 'ai-tools'), { recursive: true });

  try {
    // Create 12 posts dated 2026-12-01 .. 2026-12-12
    for (let i = 1; i <= 12; i++) {
      const day = String(i).padStart(2, '0');
      const slug = `post-${day}`;
      fs.writeFileSync(
        path.join(postsDir, 'ai-tools', `${slug}.md`),
        makeRichPost({
          title: `工程实战笔记第 ${i} 篇`,
          date: `2026-12-${day} 10:00:00`,
          cli: true,
          config: true,
          extraBody: [
            '## 详细日志附录',
            '',
            '这是第一段附录摘要说明。',
            '',
            `RAW_BODY_SENTINEL_${day}_` + '长正文详述段落'.repeat(300),
          ].join('\n'),
        }),
        'utf8'
      );
    }

    // Ranked popular articles include post-12 (also newest -> must deduplicate!) + non-existent slug (must skip safely)
    const rankedArticles = [
      { slug: 'nonexistent-slug', totalViews: 9999 },
      { slug: 'post-02', totalViews: 1200 },
      { slug: 'post-12', totalViews: 950 },
      { slug: 'post-05', totalViews: 800 },
      { slug: 'post-01', totalViews: 600 },
      { slug: 'post-03', totalViews: 500 },
    ];

    const snippets = buildSocialSnippets({
      postsDir,
      rankedArticles,
      limit: SOCIAL_SNIPPETS_LIMIT,
    });

    assert.equal(snippets.length, 8);

    // First 4 are popular, remaining 4 are newest non-duplicates (post-11, post-10, post-09, post-08)
    assert.deepEqual(
      snippets.map(s => [s.slug, s.reason]),
      [
        ['post-02', 'popular'],
        ['post-12', 'popular'],
        ['post-05', 'popular'],
        ['post-01', 'popular'],
        ['post-11', 'latest'],
        ['post-10', 'latest'],
        ['post-09', 'latest'],
        ['post-08', 'latest'],
      ]
    );

    const uniqueSlugs = new Set(snippets.map(s => s.slug));
    assert.equal(uniqueSlugs.size, 8);

    for (const item of snippets) {
      assert.ok(item.slug && item.title);
      assert.match(item.url, /^https:\/\/hippo0913\.com\/2026\/12\/\d{2}\/ai-tools\/post-\d{2}\/$/);
      assert.equal(typeof item.xiaohongshu, 'string');
      assert.equal(typeof item.xThread, 'string');
      assert.equal(typeof item.reddit, 'string');
      assert.equal(typeof item.zhihu, 'string');

      // Validate platform format invariants on copyable drafts
      assert.ok(!/https?:\/\//i.test(item.xiaohongshu), `xiaohongshu must not contain bare URLs (${item.slug})`);
      assert.ok(item.xiaohongshu.includes('### 图 1｜') && item.xiaohongshu.includes('### 图 4｜'));
      assert.ok(item.xThread.includes('1/5') && item.xThread.includes('5/5'));
      assert.ok(!/https?:\/\//i.test(item.reddit), `reddit must not contain bare URLs (${item.slug})`);
      assert.ok(item.reddit.includes('## Context & Problem') && item.reddit.includes('## Setup & Key Findings'));
      assert.ok(item.zhihu.includes('## 建议匹配的问题') && item.zhihu.includes('先说结论：'));

      // Ensure no redundant raw body or extracted intermediates are attached
      assert.equal('extracted' in item, false);
      assert.equal('rawContent' in item, false);
      assert.equal('drafts' in item, false);
      assert.ok(!JSON.stringify(item).includes('RAW_BODY_SENTINEL_'));
    }

    // Cold-start empty rankedArticles -> fills Top 8 newest posts cleanly
    const coldStart = buildSocialSnippets({
      postsDir,
      rankedArticles: [],
      limit: 8,
    });
    assert.equal(coldStart.length, 8);
    assert.deepEqual(
      coldStart.map(s => s.slug),
      ['post-12', 'post-11', 'post-10', 'post-09', 'post-08', 'post-07', 'post-06', 'post-05']
    );
    assert.ok(coldStart.every(s => s.reason === 'latest'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('offline fault tolerance: missing directory, malformed posts, and symlink escapes degrade gracefully with warnings', () => {
  const warnings = [];
  const logger = { warn: msg => warnings.push(String(msg)) };

  // 1. Missing postsDir returns honest empty structures without throwing
  const missingDir = path.join(os.tmpdir(), `hippo-nonexistent-${Date.now()}`);
  const emptyHealth = buildContentHealth({
    postsDir: missingDir,
    repoRoot: missingDir,
    logger,
  });
  assert.deepEqual(emptyHealth, {
    totalPosts: 0,
    staleDays: 90,
    staleCount: 0,
    uniqueExternalUrls: 0,
    stalePosts: [],
    linkCheck: null,
  });
  const emptySnippets = buildSocialSnippets({ postsDir: missingDir, logger });
  assert.deepEqual(emptySnippets, []);
  assert.ok(warnings.length >= 2, 'expected warnings to be logged instead of silent swallowing');

  // 2. Malformed post (no YAML frontmatter) is skipped while remaining valid posts backfill quota,
  //    and symlink escaping postsDir is ignored safely
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-fault-tol-'));
  const postsDir = path.join(tmpDir, 'posts');
  const outsideFile = path.join(tmpDir, 'outside-secret.md');
  fs.mkdirSync(postsDir, { recursive: true });
  fs.writeFileSync(
    outsideFile,
    makeRichPost({ title: '越界文件不应被读取', date: '2027-01-01 10:00:00', cli: true }),
    'utf8'
  );
  fs.symlinkSync(outsideFile, path.join(postsDir, 'escape-link.md'));
  fs.writeFileSync(path.join(postsDir, 'broken-no-fm.md'), '没有 YAML frontmatter 的损坏文件\n', 'utf8');
  fs.writeFileSync(
    path.join(postsDir, 'valid-a.md'),
    makeRichPost({ title: '正常文章 A', date: '2026-12-20 10:00:00', cli: true }),
    'utf8'
  );
  fs.writeFileSync(
    path.join(postsDir, 'valid-b.md'),
    makeRichPost({ title: '正常文章 B', date: '2026-12-19 10:00:00', cli: true }),
    'utf8'
  );

  try {
    const postWarnings = [];
    const res = buildSocialSnippets({
      postsDir,
      rankedArticles: [{ slug: 'broken-no-fm', totalViews: 500 }, { slug: 'valid-b', totalViews: 100 }],
      limit: 2,
      logger: { warn: msg => postWarnings.push(String(msg)) },
    });
    assert.deepEqual(
      res.map(s => s.slug),
      ['valid-b', 'valid-a']
    );
    assert.ok(
      postWarnings.some(w => w.includes('broken-no-fm')),
      'expected warning for malformed post'
    );
    assert.ok(!res.some(s => s.slug === 'escape-link'), 'symlink escape must be blocked');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('update-dashboard-data CLI (--offline --no-history --out): generates data.json with bounded contentHealth and socialSnippets', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-dashboard-cli-'));
  const outFile = path.join(tmpDir, 'data.json');

  try {
    execFileSync(
      process.execPath,
      [path.join(REPO_ROOT, 'tools', 'update-dashboard-data.mjs'), '--offline', '--no-history', '--out', outFile],
      { cwd: REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );

    assert.ok(fs.existsSync(outFile), 'expected --out data.json to be written');
    const raw = fs.readFileSync(outFile, 'utf8');
    const data = JSON.parse(raw);

    // 1. Validate contentHealth
    assert.ok(data.contentHealth && typeof data.contentHealth === 'object');
    assert.ok(data.contentHealth.totalPosts >= 80, `expected >=80 posts, got ${data.contentHealth.totalPosts}`);
    assert.equal(data.contentHealth.staleDays, 90);
    assert.equal(typeof data.contentHealth.staleCount, 'number');
    assert.ok(data.contentHealth.uniqueExternalUrls > 0);
    assert.ok(Array.isArray(data.contentHealth.stalePosts));
    assert.ok(data.contentHealth.stalePosts.length <= CONTENT_HEALTH_TOP_LIMIT);
    assert.ok(data.contentHealth.staleCount >= data.contentHealth.stalePosts.length);
    assert.equal('linkCheck' in data.contentHealth, true);
    const repoLinkSnapPath = path.join(REPO_ROOT, 'tools', 'content-freshness-snapshot.json');
    if (!fs.existsSync(repoLinkSnapPath)) {
      assert.equal(data.contentHealth.linkCheck, null);
    } else if (data.contentHealth.linkCheck !== null) {
      assert.equal(typeof data.contentHealth.linkCheck.checkedAt, 'string');
      assert.equal(typeof data.contentHealth.linkCheck.summary.total, 'number');
      assert.ok(Array.isArray(data.contentHealth.linkCheck.broken));
    }

    for (const post of data.contentHealth.stalePosts) {
      assert.ok(post.title && typeof post.title === 'string');
      assert.match(post.url, /^https:\/\/hippo0913\.com\//);
      assert.ok(!post.url.replace(/^https?:\/\//, '').includes('//'), `double slash in URL: ${post.url}`);
      assert.match(post.effectiveDate, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(post.ageDays > 90);
      assert.ok(Array.isArray(post.signals) && post.signals.length > 0);
    }

    // 2. Validate socialSnippets
    assert.ok(Array.isArray(data.socialSnippets));
    assert.equal(data.socialSnippets.length, SOCIAL_SNIPPETS_LIMIT);
    const seenSlugs = new Set();
    for (const item of data.socialSnippets) {
      assert.ok(item.slug && !seenSlugs.has(item.slug), `duplicate or empty slug: ${item.slug}`);
      seenSlugs.add(item.slug);
      assert.ok(item.title && typeof item.title === 'string');
      assert.match(item.url, /^https:\/\/hippo0913\.com\//);
      assert.ok(!item.url.replace(/^https?:\/\//, '').includes('//'), `double slash in URL: ${item.url}`);
      for (const key of ['xiaohongshu', 'xThread', 'reddit', 'zhihu']) {
        assert.ok(typeof item[key] === 'string' && item[key].length > 80, `invalid ${key} draft for ${item.slug}`);
        assert.ok(!/<!--\s*more\s*-->|\{%\s*(?:end)?(?:mermaid|note)/i.test(item[key]));
      }
      assert.ok(!/https?:\/\//i.test(item.xiaohongshu));
      assert.ok(!/https?:\/\//i.test(item.reddit));
      assert.ok(item.xThread.includes('1/5') && item.xThread.includes('5/5'));
    }

    // 3. Size budget checks (no raw post body bloat)
    const contentHealthBytes = Buffer.byteLength(JSON.stringify(data.contentHealth));
    const socialSnippetsBytes = Buffer.byteLength(JSON.stringify(data.socialSnippets));
    assert.ok(contentHealthBytes < 16 * 1024, `contentHealth too large: ${contentHealthBytes} bytes`);
    assert.ok(socialSnippetsBytes < 160 * 1024, `socialSnippets too large: ${socialSnippetsBytes} bytes`);
    assert.ok(!raw.includes('/spost/'), 'no unnormalized /spost/ URLs allowed');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('buildContentHealth & loadLinkCheckSnapshot merge valid linkCheck snapshot and degrade safely to null with warn on bad files', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-link-check-merge-'));
  const postsDir = path.join(tmpDir, 'source', '_posts');
  const snapPath = path.join(tmpDir, 'tools', 'content-freshness-snapshot.json');
  fs.mkdirSync(postsDir, { recursive: true });
  fs.writeFileSync(
    path.join(postsDir, 'demo.md'),
    makeRichPost({
      title: '外链巡检合并测试',
      date: '2026-12-20 10:00:00',
      cli: true,
      externalUrls: ['https://docs.anthropic.com/en/docs'],
    }),
    'utf8'
  );

  try {
    // 1. Missing snapshot -> linkCheck === null without emitting a warning
    const missingWarnings = [];
    const noSnapHealth = buildContentHealth({
      postsDir,
      repoRoot: tmpDir,
      now: new Date('2027-01-02T12:00:00+08:00'),
      logger: { warn: (msg) => missingWarnings.push(String(msg)) },
    });
    assert.equal(noSnapHealth.linkCheck, null);
    assert.equal(missingWarnings.length, 0);

    // 2. Valid snapshot (including extra redundant `ok` array that must be stripped & secret query param to redact)
    fs.mkdirSync(path.dirname(snapPath), { recursive: true });
    fs.writeFileSync(
      snapPath,
      JSON.stringify(
        {
          checkedAt: '2027-01-02T04:00:00.000Z',
          summary: { total: 20, ok: 17, broken: 1, blocked: 1, warn: 1 },
          broken: [
            {
              url: 'https://dead.real-domain.org/404?token=leakme',
              status: 404,
              error: 'http_404',
              sources: ['source/_posts/demo.md:10', 'source/_posts/demo.md:10'],
            },
          ],
          ok: ['https://should-be-stripped.example.org/'],
        },
        null,
        2
      ) + '\n',
      'utf8'
    );

    const validWarnings = [];
    const validHealth = buildContentHealth({
      postsDir,
      repoRoot: tmpDir,
      now: new Date('2027-01-02T12:00:00+08:00'),
      logger: { warn: (msg) => validWarnings.push(String(msg)) },
    });
    assert.equal(validWarnings.length, 0);
    assert.deepEqual(validHealth.linkCheck, {
      checkedAt: '2027-01-02T04:00:00.000Z',
      summary: { total: 20, ok: 17, broken: 1, blocked: 1, warn: 1 },
      broken: [
        {
          url: 'https://dead.real-domain.org/404?token=%3Credacted%3E',
          status: 404,
          error: 'http_404',
          sources: ['source/_posts/demo.md:10'],
        },
      ],
    });
    assert.equal('ok' in validHealth.linkCheck, false);

    // 3. Invalid JSON -> linkCheck === null AND emits warn
    fs.writeFileSync(snapPath, '{ broken json', 'utf8');
    const parseWarnings = [];
    const badJsonHealth = buildContentHealth({
      postsDir,
      repoRoot: tmpDir,
      logger: { warn: (msg) => parseWarnings.push(String(msg)) },
    });
    assert.equal(badJsonHealth.linkCheck, null);
    assert.ok(parseWarnings.some((w) => w.includes('Failed to parse link-check snapshot JSON')));

    // 4. Schema-invalid snapshots -> null AND warn
    const badPayloads = [
      JSON.stringify([]),
      JSON.stringify({ checkedAt: 'not-a-date', summary: { total: 0, ok: 0, broken: 0, blocked: 0, warn: 0 }, broken: [] }),
      JSON.stringify({ checkedAt: '2027-01-02T04:00:00.000Z', summary: { total: -1, ok: 0, broken: 0, blocked: 0, warn: 0 }, broken: [] }),
      JSON.stringify({ checkedAt: '2027-01-02T04:00:00.000Z', summary: { total: 1, ok: 0, broken: 1, blocked: 0, warn: 0 }, broken: 'not-array' }),
      JSON.stringify({
        checkedAt: '2027-01-02T04:00:00.000Z',
        summary: { total: 1, ok: 0, broken: 1, blocked: 0, warn: 0 },
        broken: [{ url: 'javascript:alert(1)', status: 404, error: 'xss', sources: [] }],
      }),
    ];
    for (const payload of badPayloads) {
      fs.writeFileSync(snapPath, payload, 'utf8');
      const schemaWarnings = [];
      const loaded = loadLinkCheckSnapshot(snapPath, {
        logger: { warn: (msg) => schemaWarnings.push(String(msg)) },
      });
      assert.equal(loaded, null, `expected null for invalid payload: ${payload}`);
      assert.ok(
        schemaWarnings.some((w) => w.includes('Invalid link-check snapshot format')),
        `expected warn for invalid payload: ${payload}`
      );
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
