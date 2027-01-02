import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createRequire } from 'node:module';

import {
  buildDeltaBlock,
  buildOpportunityAdvice,
  calcDelta,
  classifyGa4Source,
  detectLocale,
  extractSlugFromUrl,
  fetchGithubReposStats,
  fetchIthomePublicSafe,
  fetchVelogPostsSafe,
  humanizeGa4Page,
  parseIthomeArticlesHtml,
} from '../tools/lib/dashboard-fetchers.mjs';
import { lintZhPost } from '../tools/lint-content.mjs';
import {
  detectGscAnomaly,
  resolveIthomePlatform,
  resolveVelogPlatform,
} from '../tools/update-dashboard-data.mjs';
import {
  collectGsc,
  fillMissingGscDates,
  resolveGscIndexedPages,
} from '../tools/fetch-cloud-analytics.mjs';
import {
  buildCard,
} from '../tools/notify-feishu-stats.mjs';

const require = createRequire(import.meta.url);

test('dashboard-fetchers: locale detection, slug extraction, and GA4 page humanization', () => {
  assert.equal(detectLocale('https://hippo0913.com/ru/2026/12/10/test/'), 'ru');
  assert.equal(detectLocale('/zh-tw/archives/'), 'zh-TW');
  assert.equal(detectLocale('/2026/12/10/test/'), 'zh-CN');

  assert.equal(
    extractSlugFromUrl('https://hippo0913.com/en/2026/12/10/ai-tools/01-harness/?utm_source=devto'),
    '01-harness'
  );

  const map = new Map([['01-harness', { title: 'Agent Harness 搭建手册' }]]);
  const postHit = humanizeGa4Page('/ja/2026/12/10/ai-tools/01-harness/', map);
  assert.equal(postHit.title, 'Agent Harness 搭建手册');
  assert.equal(postHit.locale, 'ja');
  assert.equal(postHit.isPost, true);

  const staticHit = humanizeGa4Page('/en/about', map);
  assert.equal(staticHit.title, '关于作者（EN）');
  assert.equal(staticHit.isPost, false);
});

test('dashboard-fetchers: classifyGa4Source recognizes 9 platforms, search engines, and AI referrals', () => {
  assert.equal(classifyGa4Source('zhihu.com / referral').platform, 'zhihu');
  assert.equal(classifyGa4Source('juejin.cn / referral').platform, 'juejin');
  assert.equal(classifyGa4Source('velog.io / referral').platform, 'velog');
  assert.equal(classifyGa4Source('ithelp.ithome.com.tw / referral').platform, 'ithome');
  assert.equal(classifyGa4Source('google / organic').platform, 'google');
  assert.equal(classifyGa4Source('perplexity.ai / referral').category, 'ai');
  assert.equal(classifyGa4Source('(direct) / (none)').category, 'direct');
});

test('dashboard-fetchers: parseIthomeArticlesHtml parses valid HTML and safely returns null on Cloudflare challenge', () => {
  assert.equal(parseIthomeArticlesHtml('<html><title>Just a moment...</title><script>_cf_chl_opt</script></html>'), null);

  const html = `
    <div class="qa-list">
      <a href="https://ithelp.ithome.com.tw/articles/10399999">Agent Harness &amp; 實戰筆記</a>
      <span>2026-12-15</span>
      <span class="qa-condition__count">128</span> 瀏覽
      <span class="qa-condition__count">5</span> Like
    </div>
  `;
  const parsed = parseIthomeArticlesHtml(html);
  assert.equal(parsed?.length, 1);
  assert.equal(parsed[0].id, '10399999');
  assert.equal(parsed[0].title, 'Agent Harness & 實戰筆記');
  assert.equal(parsed[0].views, 128);
  assert.equal(parsed[0].likes, 5);
});

test('dashboard-fetchers: calcDelta, buildDeltaBlock, and buildOpportunityAdvice', () => {
  assert.deepEqual(calcDelta(150, 100), { diff: 50, pct: 50 });
  assert.deepEqual(calcDelta(10, 0), { diff: 10, pct: null });
  assert.equal(calcDelta(10, null), null);

  const delta = buildDeltaBlock(
    { date: '2026-12-16', totalViews: 8000, blogViews: 300, activeUsers: 200, gscIndexed: 600, gscImpressions: 1200, gscClicks: 12, totalImpressions: 40000, totalInteractions: 100, totalPublished: 190 },
    { date: '2026-12-15', totalViews: 7500, blogViews: 280, activeUsers: 180, gscIndexed: 589, gscImpressions: 1100, gscClicks: 10, totalImpressions: 38000, totalInteractions: 90, totalPublished: 180 },
    '较昨日'
  );
  assert.equal(delta.totalViews.diff, 500);
  assert.ok(buildOpportunityAdvice({ position: 6.5, impressions: 50 }).includes('第 1 页'));
  assert.ok(buildOpportunityAdvice({ position: 15.2, impressions: 30 }).includes('第 2 页'));
});

test('lint-content: detects secret leaks and AI opening clichés in temporary ZH post', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-lint-test-'));
  const badPost = path.join(tmpDir, 'bad-sample.md');
  fs.writeFileSync(
    badPost,
    [
      '---',
      'title: 测试文章标题',
      'date: 2026-12-16 10:00:00',
      'categories:',
      '  - AI 工具系列',
      'tags:',
      '  - Claude Code',
      'description: 这是一段简短测试摘要。',
      '---',
      '',
      '在当今快速发展的 AI 时代，我们在 /home/yy/secret 发现了一个测试 token sk-1234567890abcdefghij1234。',
      '',
      '## 正文小节',
      '普通内容。',
    ].join('\n'),
    'utf8'
  );
  try {
    const res = lintZhPost(badPost);
    const rules = res.issues.map((i) => i.rule);
    assert.ok(rules.includes('security.leak'), `expected security.leak, got: ${rules}`);
    assert.ok(rules.includes('ai_voice.opening'), `expected ai_voice.opening, got: ${rules}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('i18n-locales: all 8 locales define 4-pillar startHere, 3 OSS kits, and Follow.it subscribe config', () => {
  const {
    LOCALES,
    OSS_KITS,
    FOLLOW_IT_ENDPOINTS,
    START_HERE_SERIES_SLUGS,
  } = require('../scripts/i18n-locales.js');

  assert.equal(LOCALES.length, 8);
  assert.equal(START_HERE_SERIES_SLUGS.length, 4);
  assert.equal(OSS_KITS.length, 3);
  assert.match(FOLLOW_IT_ENDPOINTS.zh.action, /^https:\/\/api\.follow\.it\/subscription-form\//);
  assert.match(FOLLOW_IT_ENDPOINTS.en.action, /^https:\/\/api\.follow\.it\/subscription-form\//);

  for (const loc of LOCALES) {
    assert.ok(FOLLOW_IT_ENDPOINTS[loc.followItLang], `invalid followItLang for ${loc.code}`);
    assert.ok(loc.ossKits && loc.ossKits.sectionLabel && loc.ossKits.postCtaLabel, `missing ossKits copy for ${loc.code}`);
    for (const kit of OSS_KITS) {
      assert.ok(loc.ossKits.items[kit.key], `missing ossKits.items.${kit.key} for ${loc.code}`);
    }
    for (const slug of START_HERE_SERIES_SLUGS) {
      assert.ok(loc.startHere.seriesBlurbs[slug], `missing startHere blurb ${slug} for ${loc.code}`);
    }
    assert.ok(loc.subscribe && loc.subscribe.title && loc.subscribe.placeholder && loc.subscribe.button, `missing subscribe copy for ${loc.code}`);
  }
});

test('dashboard-fetchers: fetchGithubReposStats excludes blog site repo from kitViews14d and kitClones14d', async () => {
  const prevGithub = {
    repos: [
      { name: 'hippo0913.github.io', stars: 0, forks: 0, views14d: 200, uniqueVisitors14d: 30, clones14d: 1400, uniqueCloners14d: 60 },
      { name: 'ubuntu-dev-workstation-kit', stars: 2, forks: 1, views14d: 80, uniqueVisitors14d: 25, clones14d: 45, uniqueCloners14d: 12 },
      { name: 'agy-multi-session-kit', stars: 1, forks: 0, views14d: 40, uniqueVisitors14d: 15, clones14d: 20, uniqueCloners14d: 8 },
      { name: 'agent-harness-starter', stars: 3, forks: 0, views14d: 50, uniqueVisitors14d: 20, clones14d: 30, uniqueCloners14d: 10 },
    ],
  };
  const res = await fetchGithubReposStats(true, prevGithub);
  assert.equal(res.totals.kitRepos, 3);
  assert.equal(res.totals.stars, 6);
  assert.equal(res.totals.kitViews14d, 170);
  assert.equal(res.totals.kitUniqueVisitors14d, 60);
  assert.equal(res.totals.kitClones14d, 95);
  assert.equal(res.totals.kitUniqueCloners14d, 30);
  assert.equal(res.totals.clones14d, 1495);
});

test('dashboard-fetchers: fetchVelogPostsSafe paginates past 20 posts when server caps page size and stops on empty page or duplicate id', async () => {
  const makePost = (n) => ({
    id: `velog-id-${n}`,
    title: `Velog Post ${n}`,
    url_slug: `velog-post-${n}`,
    likes: n % 3,
    comments_count: n % 2,
    released_at: `2026-12-${String((n % 28) + 1).padStart(2, '0')}T10:00:00.000Z`,
  });

  const origFetch = globalThis.fetch;
  try {
    // 1. Server caps each page at 20 (< requested limit 100), total 25 posts followed by empty page
    const seenCursors = [];
    const page1 = Array.from({ length: 20 }, (_, i) => makePost(i + 1));
    const page2 = Array.from({ length: 5 }, (_, i) => makePost(i + 21));
    globalThis.fetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      seenCursors.push(body.variables.cursor);
      let posts = [];
      if (body.variables.cursor === null) posts = page1;
      else if (body.variables.cursor === 'velog-id-20') posts = page2;
      else if (body.variables.cursor === 'velog-id-25') posts = [];
      return { ok: true, status: 200, json: async () => ({ data: { posts } }) };
    };

    const allPosts = await fetchVelogPostsSafe('hippo0913');
    assert.equal(allPosts?.length, 25);
    assert.deepEqual(seenCursors, [null, 'velog-id-20', 'velog-id-25']);
    assert.equal(allPosts[0].title, 'Velog Post 1');
    assert.equal(allPosts[24].title, 'Velog Post 25');
    assert.equal(allPosts[24].url, 'https://velog.io/@hippo0913/velog-post-25');

    // 2. Server repeats an already-seen id on subsequent page -> deduplicates and terminates cleanly
    let dupCalls = 0;
    globalThis.fetch = async (_url, opts) => {
      dupCalls += 1;
      const body = JSON.parse(opts.body);
      if (body.variables.cursor === null) {
        return { ok: true, status: 200, json: async () => ({ data: { posts: page1 } }) };
      }
      // Returns 2 new posts plus a duplicate id from page 1
      return {
        ok: true,
        status: 200,
        json: async () => ({ data: { posts: [makePost(21), makePost(22), makePost(20)] } }),
      };
    };

    const dedupPosts = await fetchVelogPostsSafe('hippo0913');
    assert.equal(dupCalls, 2);
    assert.equal(dedupPosts?.length, 22);
    assert.equal(dedupPosts[21].title, 'Velog Post 22');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('update-dashboard-data: falls back to republish/ithome-queue.json done records on 403 without fabricating views or likes', async () => {
  const origFetch = globalThis.fetch;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-ithome-queue-test-'));
  const queuePath = path.join(tmpDir, 'ithome-queue.json');

  fs.writeFileSync(
    queuePath,
    JSON.stringify({
      items: [
        {
          seq: 1,
          slug: '01-harness-zh-tw',
          title: '第一篇繁中實戰',
          status: 'done',
          post_url: 'https://ithelp.ithome.com.tw/articles/10426001',
          published_at: '2026-12-20',
        },
        {
          seq: 2,
          slug: '02-workflow-zh-tw',
          title: '第二篇繁中實戰',
          status: 'done',
          post_url: 'https://ithelp.ithome.com.tw/articles/10426002',
          published_at: '2026-12-21',
        },
        {
          seq: 3,
          slug: '03-mcp-zh-tw',
          title: '第三篇繁中實戰',
          status: 'done',
          post_url: 'https://ithelp.ithome.com.tw/articles/10426003',
          published_at: '2026-12-21',
        },
        {
          seq: 4,
          slug: '04-pending-zh-tw',
          title: '第四篇待發草稿',
          status: 'pending',
          post_url: '',
          published_at: '',
        },
      ],
    }),
    'utf8'
  );

  try {
    // Verify 403 from iT邦幫忙 causes fetchIthomePublicSafe to return null
    globalThis.fetch = async () => ({ ok: false, status: 403, text: async () => 'Forbidden' });
    const livePosts = await fetchIthomePublicSafe('20185431');
    assert.equal(livePosts, null);

    // 1. Empty snapshot + 403 -> queue done fallback updates published & latestTitle/latestUrl without fabricating views/likes
    const emptySnapRes = resolveIthomePlatform({
      livePosts,
      snapshotIthome: {},
      queuePath,
      totalPosts: 89,
    });
    assert.equal(emptySnapRes.source, 'queue');
    assert.equal(emptySnapRes.views, 0);
    assert.equal(emptySnapRes.likes, 0);
    assert.equal(emptySnapRes.platform.published, 3);
    assert.equal(emptySnapRes.platform.latestTitle, '第三篇繁中實戰');
    assert.equal(emptySnapRes.platform.latestUrl, 'https://ithelp.ithome.com.tw/articles/10426003');
    assert.equal(emptySnapRes.platform.views, null);
    assert.equal(emptySnapRes.platform.viewsSupported, false);
    assert.equal(emptySnapRes.platform.likes, 0);
    assert.equal(emptySnapRes.platform.statusNote, '');
    assert.equal(emptySnapRes.platform.latestLabel, '最新文章 ↗');

    // 2. Stale snapshot with real views/likes + 403 -> preserves real snapshot views/likes, updates published & latest from queue
    const staleSnapRes = resolveIthomePlatform({
      livePosts,
      snapshotIthome: {
        posts: [
          {
            id: '10426001',
            title: '第一篇繁中實戰',
            url: 'https://ithelp.ithome.com.tw/articles/10426001',
            publishedAt: '2026-12-20',
            views: 120,
            likes: 4,
          },
        ],
      },
      queuePath,
      totalPosts: 89,
    });
    assert.equal(staleSnapRes.source, 'queue');
    assert.equal(staleSnapRes.views, 120);
    assert.equal(staleSnapRes.likes, 4);
    assert.equal(staleSnapRes.platform.published, 3);
    assert.equal(staleSnapRes.platform.latestTitle, '第三篇繁中實戰');
    assert.equal(staleSnapRes.platform.latestUrl, 'https://ithelp.ithome.com.tw/articles/10426003');
    assert.equal(staleSnapRes.platform.views, 120);
    assert.equal(staleSnapRes.platform.viewsSupported, true);
    assert.equal(staleSnapRes.platform.likes, 4);

    // 3. Missing queue file + empty snapshot + 403 -> keeps honest 0 published state
    const missingQueueRes = resolveIthomePlatform({
      livePosts,
      snapshotIthome: {},
      queuePath: path.join(tmpDir, 'nonexistent-ithome-queue.json'),
      totalPosts: 89,
    });
    assert.equal(missingQueueRes.platform.published, 0);
    assert.equal(missingQueueRes.platform.views, null);
    assert.equal(missingQueueRes.platform.viewsSupported, false);
    assert.equal(missingQueueRes.platform.likes, 0);
    assert.equal(missingQueueRes.platform.latestTitle, '');
    assert.equal(missingQueueRes.platform.latestUrl, 'https://ithelp.ithome.com.tw/users/20185431/articles');
  } finally {
    globalThis.fetch = origFetch;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('dashboard-fetchers: fetchVelogPostsSafe degrades to public RSS on GraphQL 410/non-2xx and parses title/url/publishedAt', async () => {
  const sampleRss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title><![CDATA[hippo0913.log]]></title>
    <link>https://velog.io/@hippo0913</link>
    <item>
      <title><![CDATA[Agent Harness 실전 가이드 <v2> & 팁]]></title>
      <link>https://velog.io/@hippo0913/agent-harness-guide</link>
      <pubDate>Fri, 01 Jan 2027 12:34:56 GMT</pubDate>
    </item>
    <item>
      <title>Claude Code &amp; MCP 워크플로우</title>
      <guid isPermaLink="true">https://velog.io/@hippo0913/claude-code-mcp</guid>
      <pubDate>Thu, 31 Dec 2026 08:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>`;

  // 1. GraphQL 410 Gone -> falls back to https://v2.velog.io/rss/{username}
  const calledUrls410 = [];
  const rssPosts = await fetchVelogPostsSafe('hippo0913', async (url) => {
    calledUrls410.push(url);
    if (url === 'https://v2.velog.io/graphql') {
      return { ok: false, status: 410, json: async () => ({ error: 'Gone' }) };
    }
    if (url === 'https://v2.velog.io/rss/hippo0913') {
      return { ok: true, status: 200, text: async () => sampleRss };
    }
    throw new Error(`Unexpected URL: ${url}`);
  });

  assert.deepEqual(calledUrls410, [
    'https://v2.velog.io/graphql',
    'https://v2.velog.io/rss/hippo0913',
  ]);
  assert.equal(rssPosts?.length, 2);
  assert.equal(rssPosts.source, 'rss');
  assert.equal(rssPosts[0].title, 'Agent Harness 실전 가이드 <v2> & 팁');
  assert.equal(rssPosts[0].url, 'https://velog.io/@hippo0913/agent-harness-guide');
  assert.equal(rssPosts[0].publishedAt, '2027-01-01');
  assert.equal(rssPosts[0].likes, 0);
  assert.equal(rssPosts[0].comments, 0);
  assert.equal(rssPosts[1].title, 'Claude Code & MCP 워크플로우');
  assert.equal(rssPosts[1].url, 'https://velog.io/@hippo0913/claude-code-mcp');
  assert.equal(rssPosts[1].publishedAt, '2026-12-31');

  // 2. GraphQL 503 (non-2xx) -> also degrades to public RSS
  const rssFrom503 = await fetchVelogPostsSafe('hippo0913', async (url) => {
    if (url === 'https://v2.velog.io/graphql') {
      return { ok: false, status: 503, json: async () => ({}) };
    }
    return { ok: true, status: 200, text: async () => sampleRss };
  });
  assert.equal(rssFrom503?.length, 2);
  assert.equal(rssFrom503[0].url, 'https://velog.io/@hippo0913/agent-harness-guide');

  // 3. Both GraphQL 410 and RSS failure/invalid HTML -> returns null cleanly
  const bothFailed = await fetchVelogPostsSafe('hippo0913', async (url) => {
    if (url === 'https://v2.velog.io/graphql') {
      return { ok: false, status: 410, json: async () => ({}) };
    }
    return { ok: false, status: 502, text: async () => 'Bad Gateway' };
  });
  assert.equal(bothFailed, null);

  const nonRssHtml = await fetchVelogPostsSafe('hippo0913', async (url) => {
    if (url === 'https://v2.velog.io/graphql') {
      return { ok: false, status: 410, json: async () => ({}) };
    }
    return { ok: true, status: 200, text: async () => '<html><body>Maintenance</body></html>' };
  });
  assert.equal(nonRssHtml, null);
});

test('update-dashboard-data: resolveVelogPlatform supplements truncated RSS and fetch failure with republish/velog-queue.json without fabricating likes or comments', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hippo-velog-queue-test-'));
  const queuePath = path.join(tmpDir, 'velog-queue.json');
  const queueItems = [
    ...Array.from({ length: 23 }, (_, i) => ({
      seq: i + 1,
      slug: `post-${i + 1}-ko`,
      title: `Velog 포스트 ${i + 1}`,
      status: 'done',
      post_url: `https://velog.io/@hippo0913/post-${i + 1}`,
      published_at: `2026-12-${String((i % 20) + 1).padStart(2, '0')}`,
    })),
    {
      seq: 24,
      slug: 'post-24-ko',
      title: 'Velog 포스트 24',
      status: 'done',
      post_url: 'https://velog.io/@hippo0913/post-24',
      published_at: '2027-01-01',
    },
    {
      seq: 25,
      slug: 'post-25-ko',
      title: 'Velog 최신 포스트 25',
      status: 'done',
      post_url: 'https://velog.io/@hippo0913/post-25',
      published_at: '2027-01-01',
    },
    {
      seq: 26,
      slug: 'post-26-pending',
      title: '대기 중인 초안 26',
      status: 'pending',
      post_url: '',
      published_at: '',
    },
  ];
  fs.writeFileSync(queuePath, JSON.stringify({ items: queueItems }), 'utf8');

  const smallQueuePath = path.join(tmpDir, 'velog-queue-small.json');
  fs.writeFileSync(
    smallQueuePath,
    JSON.stringify({ items: queueItems.slice(0, 12) }),
    'utf8'
  );

  try {
    // Generate 20-item RSS payload via fetchVelogPostsSafe (GraphQL 410 -> RSS)
    const rssXml20 = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>${
      Array.from({ length: 20 }, (_, i) => {
        const n = 25 - i;
        return `<item><title><![CDATA[RSS 포스트 ${n}]]></title><link>https://velog.io/@hippo0913/rss-post-${n}</link><pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate></item>`;
      }).join('')
    }</channel></rss>`;

    const rssLive20 = await fetchVelogPostsSafe('hippo0913', async (url) => {
      if (url === 'https://v2.velog.io/graphql') return { ok: false, status: 410, json: async () => ({}) };
      return { ok: true, status: 200, text: async () => rssXml20 };
    });

    // 1. RSS truncated at 20 + queue has 25 done -> Math.max(20, 25) = 25, keeps RSS latest, zero fabricated likes/comments
    const rssWithLargerQueue = resolveVelogPlatform({
      livePosts: rssLive20,
      prevVelog: null,
      queuePath,
      totalPosts: 89,
    });
    assert.equal(rssWithLargerQueue.platform.published, 25);
    assert.equal(rssWithLargerQueue.platform.latestTitle, 'RSS 포스트 25');
    assert.equal(rssWithLargerQueue.platform.latestUrl, 'https://velog.io/@hippo0913/rss-post-25');
    assert.equal(rssWithLargerQueue.likes, 0);
    assert.equal(rssWithLargerQueue.comments, 0);
    assert.equal(rssWithLargerQueue.platform.likes, 0);
    assert.equal(rssWithLargerQueue.platform.comments, 0);

    // 2. RSS has 20 + queue only has 12 done -> Math.max(20, 12) = 20
    const rssWithSmallerQueue = resolveVelogPlatform({
      livePosts: rssLive20,
      prevVelog: null,
      queuePath: smallQueuePath,
      totalPosts: 89,
    });
    assert.equal(rssWithSmallerQueue.platform.published, 20);
    assert.equal(rssWithSmallerQueue.platform.latestTitle, 'RSS 포스트 25');
    assert.equal(rssWithSmallerQueue.platform.likes, 0);
    assert.equal(rssWithSmallerQueue.platform.comments, 0);

    // 3. Complete fetch failure (livePosts = null) + queue has 25 done -> uses queue done count & latest done record, no fabricated likes/comments
    const failedWithQueue = resolveVelogPlatform({
      livePosts: null,
      prevVelog: null,
      queuePath,
      totalPosts: 89,
    });
    assert.equal(failedWithQueue.source, 'queue');
    assert.equal(failedWithQueue.platform.published, 25);
    assert.equal(failedWithQueue.platform.latestTitle, 'Velog 최신 포스트 25');
    assert.equal(failedWithQueue.platform.latestUrl, 'https://velog.io/@hippo0913/post-25');
    assert.equal(failedWithQueue.likes, 0);
    assert.equal(failedWithQueue.comments, 0);
    assert.equal(failedWithQueue.platform.likes, 0);
    assert.equal(failedWithQueue.platform.comments, 0);

    // 4. RSS returned empty list (missing latest article) + queue has 25 done -> falls back to queue latest done record
    const emptyRss = [];
    Object.defineProperty(emptyRss, 'source', { value: 'rss', enumerable: false });
    const emptyRssWithQueue = resolveVelogPlatform({
      livePosts: emptyRss,
      prevVelog: null,
      queuePath,
      totalPosts: 89,
    });
    assert.equal(emptyRssWithQueue.platform.published, 25);
    assert.equal(emptyRssWithQueue.platform.latestTitle, 'Velog 최신 포스트 25');
    assert.equal(emptyRssWithQueue.platform.latestUrl, 'https://velog.io/@hippo0913/post-25');
    assert.equal(emptyRssWithQueue.platform.likes, 0);
    assert.equal(emptyRssWithQueue.platform.comments, 0);

    // 5. RSS truncated at 20 + prevVelog has real prior likes/comments -> preserves real prior likes/comments without fabricating
    const rssWithPrev = resolveVelogPlatform({
      livePosts: rssLive20,
      prevVelog: { published: 22, likes: 7, comments: 3, latestTitle: 'Old', latestUrl: 'https://velog.io/@hippo0913/old' },
      queuePath,
      totalPosts: 89,
    });
    assert.equal(rssWithPrev.platform.published, 25);
    assert.equal(rssWithPrev.platform.latestTitle, 'RSS 포스트 25');
    assert.equal(rssWithPrev.likes, 7);
    assert.equal(rssWithPrev.comments, 3);
    assert.equal(rssWithPrev.platform.likes, 7);
    assert.equal(rssWithPrev.platform.comments, 3);

    // 6. Complete fetch failure + missing queue + no prevVelog -> honest empty state
    const missingQueue = resolveVelogPlatform({
      livePosts: null,
      prevVelog: null,
      queuePath: path.join(tmpDir, 'nonexistent-velog-queue.json'),
      totalPosts: 89,
    });
    assert.equal(missingQueue.platform.published, 0);
    assert.equal(missingQueue.platform.likes, 0);
    assert.equal(missingQueue.platform.comments, 0);
    assert.equal(missingQueue.platform.latestTitle, '');
    assert.equal(missingQueue.platform.latestUrl, 'https://velog.io/@hippo0913/posts');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

function makeDailySeries(impressionsList, startDate = '2026-12-01') {
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  return impressionsList.map((impressions, i) => {
    const d = new Date(startMs + i * 86400 * 1000).toISOString().slice(0, 10);
    return { date: d, impressions, clicks: impressions > 0 ? 1 : 0, ctr: 0, position: 12 };
  });
}

test('update-dashboard-data: detectGscAnomaly detects >=70% sharp drop (baseline>=20) and 3-day <=5 streak accurately', () => {
  // 1. Healthy steady traffic -> null
  const healthy = makeDailySeries([
    ...Array(14).fill(50),
    42, 48, 39,
  ]);
  assert.equal(detectGscAnomaly(healthy), null);

  // 2. Exact boundary sharp drop: baseline avg 20, recent 3 avg 6 -> 70.0% drop triggers sharp_drop
  const exactDrop = makeDailySeries([
    ...Array(14).fill(20),
    6, 6, 6,
  ]);
  const exactRes = detectGscAnomaly(exactDrop);
  assert.ok(exactRes);
  assert.equal(exactRes.detected, true);
  assert.deepEqual(exactRes.triggers, ['sharp_drop']);
  assert.equal(exactRes.severity, 'warning');
  assert.equal(exactRes.baselineAvgImpressions, 20);
  assert.equal(exactRes.recentAvgImpressions, 6);
  assert.equal(exactRes.dropPct, 70);
  assert.equal(exactRes.recentDays, 3);
  assert.equal(exactRes.baselineDays, 14);
  assert.equal(exactRes.recentDailyImpressions.length, 3);

  // 3. Just below 70% drop (68.3%) and recent > 5 -> null
  const belowDrop = makeDailySeries([
    ...Array(14).fill(20),
    7, 6, 6,
  ]);
  assert.equal(detectGscAnomaly(belowDrop), null);

  // 4. >=70% drop but baseline avg < 20 (19) and not all recent <= 5 -> null
  const lowBaselineDrop = makeDailySeries([
    ...Array(14).fill(19),
    6, 5, 6,
  ]);
  assert.equal(detectGscAnomaly(lowBaselineDrop), null);

  // 5. Low streak only: baseline avg 10 (<20) with prior impressions, recent 3 days all <= 5 -> triggers low_streak
  const lowStreakOnly = makeDailySeries([
    ...Array(14).fill(10),
    5, 4, 3,
  ]);
  const lowStreakRes = detectGscAnomaly(lowStreakOnly);
  assert.ok(lowStreakRes);
  assert.deepEqual(lowStreakRes.triggers, ['low_streak']);
  assert.equal(lowStreakRes.severity, 'warning');
  assert.equal(lowStreakRes.recentAvgImpressions, 4);
  assert.equal(lowStreakRes.baselineAvgImpressions, 10);

  // 6. One day > 5 breaks low streak when drop < 70% -> null
  const brokenStreak = makeDailySeries([
    ...Array(14).fill(10),
    6, 4, 3,
  ]);
  assert.equal(detectGscAnomaly(brokenStreak), null);

  // 7. Combined cliff: baseline 60 -> recent [5, 2, 0] -> both triggers & critical severity, unsorted input supported
  const cliff = makeDailySeries([
    ...Array(14).fill(60),
    5, 2, 0,
  ]);
  const shuffledCliff = [...cliff].reverse();
  const cliffRes = detectGscAnomaly(shuffledCliff);
  assert.ok(cliffRes);
  assert.deepEqual(cliffRes.triggers, ['sharp_drop', 'low_streak']);
  assert.equal(cliffRes.severity, 'critical');
  assert.equal(cliffRes.recentRange, '2026-12-15 ~ 2026-12-17');
  assert.equal(cliffRes.baselineRange, '2026-12-01 ~ 2026-12-14');
  assert.equal(cliffRes.recentAvgImpressions, 2.3);
  assert.equal(cliffRes.baselineAvgImpressions, 60);
  assert.equal(cliffRes.dropPct, 96.1);
  assert.ok(cliffRes.summary.includes('下跌 96.1%'));

  // 8. Cold start / all-zero prior history / too few days -> null (no false alarm)
  assert.equal(detectGscAnomaly([]), null);
  assert.equal(detectGscAnomaly(null), null);
  assert.equal(detectGscAnomaly(makeDailySeries([0, 0, 0])), null);
  assert.equal(detectGscAnomaly(makeDailySeries(Array(17).fill(0))), null);
  assert.equal(detectGscAnomaly([], { period: '2026-12-01 ~ 2026-12-17' }), null);

  // 9. Omitted trailing 0-impression dates (GSC API omits 0-impression days) caught via period endDate
  const trailingOmitted = makeDailySeries(Array(14).fill(50), '2026-12-01');
  const trailingRes = detectGscAnomaly(trailingOmitted, { period: '2026-12-01 ~ 2026-12-17' });
  assert.ok(trailingRes);
  assert.deepEqual(trailingRes.triggers, ['sharp_drop', 'low_streak']);
  assert.equal(trailingRes.severity, 'critical');
  assert.equal(trailingRes.recentRange, '2026-12-15 ~ 2026-12-17');
  assert.equal(trailingRes.baselineRange, '2026-12-01 ~ 2026-12-14');
  assert.equal(trailingRes.recentAvgImpressions, 0);
  assert.equal(trailingRes.baselineAvgImpressions, 50);
  assert.equal(trailingRes.dropPct, 100);
  assert.deepEqual(
    trailingRes.recentDailyImpressions.map(d => [d.date, d.impressions]),
    [['2026-12-15', 0], ['2026-12-16', 0], ['2026-12-17', 0]]
  );

  // 10. Omitted internal 0-impression dates within recent 3-day window caught even without period option
  const internalGap = [
    ...makeDailySeries(Array(14).fill(50), '2026-12-01'),
    // 2026-12-15 and 2026-12-16 omitted by GSC API (0 impressions)
    { date: '2026-12-17', impressions: 2, clicks: 0, ctr: 0, position: 15 },
  ];
  const internalGapRes = detectGscAnomaly(internalGap);
  assert.ok(internalGapRes);
  assert.deepEqual(internalGapRes.triggers, ['sharp_drop', 'low_streak']);
  assert.equal(internalGapRes.severity, 'critical');
  assert.equal(internalGapRes.recentRange, '2026-12-15 ~ 2026-12-17');
  assert.equal(internalGapRes.recentAvgImpressions, 0.7);
  assert.deepEqual(
    internalGapRes.recentDailyImpressions.map(d => [d.date, d.impressions]),
    [['2026-12-15', 0], ['2026-12-16', 0], ['2026-12-17', 2]]
  );
});

test('fetch-cloud-analytics: resolveGscIndexedPages and collectGsc track indexedPagesUpdatedAt and reuse flag honestly', async () => {
  const stamp = '2027-01-02T18:00:00+08:00';
  const prevStamp = '2026-12-20T08:00:00+08:00';

  // 1. Fresh value from sitemaps API -> picks max, updates timestamp, reused=false
  const fresh = resolveGscIndexedPages(
    {
      sitemap: [
        { contents: [{ type: 'web', submitted: '300', indexed: '210' }] },
        { contents: [{ type: 'web', submitted: '700', indexed: '615' }] },
      ],
    },
    { indexedPages: 589, indexedPagesUpdatedAt: prevStamp },
    stamp
  );
  assert.deepEqual(fresh, {
    indexedPages: 615,
    indexedPagesUpdatedAt: stamp,
    indexedPagesReused: false,
    indexedPagesSource: 'sitemaps_api',
  });

  // 2. Sitemaps API missing/0 + previous positive value -> reuses old value & keeps original timestamp
  const reused = resolveGscIndexedPages(
    { sitemap: [{ contents: [{ type: 'web', submitted: '700', indexed: '0' }] }] },
    { indexedPages: 589, indexedPagesUpdatedAt: prevStamp },
    stamp
  );
  assert.deepEqual(reused, {
    indexedPages: 589,
    indexedPagesUpdatedAt: prevStamp,
    indexedPagesReused: true,
    indexedPagesSource: 'previous_snapshot',
  });

  // 3. Legacy prevGsc without indexedPagesUpdatedAt -> reuses value with honest null timestamp
  const reusedLegacy = resolveGscIndexedPages(
    null,
    { indexedPages: 589 },
    stamp
  );
  assert.deepEqual(reusedLegacy, {
    indexedPages: 589,
    indexedPagesUpdatedAt: null,
    indexedPagesReused: true,
    indexedPagesSource: 'previous_snapshot',
  });

  // 4. Cold start (no sitemap data, no previous value) -> 0, reused=false, unavailable
  const coldStart = resolveGscIndexedPages(null, null, stamp);
  assert.deepEqual(coldStart, {
    indexedPages: 0,
    indexedPagesUpdatedAt: null,
    indexedPagesReused: false,
    indexedPagesSource: 'unavailable',
  });

  // 5. Full collectGsc integration with mocked fetch (sitemaps failure -> reuses previous indexedPages)
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => {
      if (String(url).includes('/sitemaps')) {
        return { ok: false, status: 500, statusText: 'Internal Server Error', text: async () => 'fail' };
      }
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () => JSON.stringify({
          rows: [{ keys: ['2026-12-30'], clicks: 2, impressions: 40, ctr: 0.05, position: 10.2 }],
        }),
      };
    };

    const gscFallback = await collectGsc(
      'fake-token',
      'sc-domain:hippo0913.com',
      { indexedPages: 589, indexedPagesUpdatedAt: prevStamp },
      { nowStamp: stamp }
    );
    assert.equal(gscFallback.indexedPages, 589);
    assert.equal(gscFallback.indexedPagesUpdatedAt, prevStamp);
    assert.equal(gscFallback.indexedPagesReused, true);
    assert.equal(gscFallback.indexedPagesSource, 'previous_snapshot');

    // Now sitemaps endpoint succeeds -> updates indexedPages and timestamp
    globalThis.fetch = async (url) => {
      if (String(url).includes('/sitemaps')) {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => JSON.stringify({
            sitemap: [{ contents: [{ type: 'web', submitted: '720', indexed: '640' }] }],
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () => JSON.stringify({ rows: [] }),
      };
    };

    const gscFresh = await collectGsc(
      'fake-token',
      'sc-domain:hippo0913.com',
      { indexedPages: 589, indexedPagesUpdatedAt: prevStamp },
      { nowStamp: stamp, startDate: '2026-12-28', endDate: '2027-01-01' }
    );
    assert.equal(gscFresh.indexedPages, 640);
    assert.equal(gscFresh.indexedPagesUpdatedAt, stamp);
    assert.equal(gscFresh.indexedPagesReused, false);
    assert.equal(gscFresh.indexedPagesSource, 'sitemaps_api');
    // collectGsc fills missing 0-impression calendar days across startDate..endDate
    assert.equal(gscFresh.period, '2026-12-28 ~ 2027-01-01');
    assert.deepEqual(
      gscFresh.dates.map(d => [d.date, d.impressions]),
      [
        ['2026-12-28', 0],
        ['2026-12-29', 0],
        ['2026-12-30', 0],
        ['2026-12-31', 0],
        ['2027-01-01', 0],
      ]
    );
  } finally {
    globalThis.fetch = origFetch;
  }

  // 6. fillMissingGscDates preserves existing days and zero-fills omitted gaps across year boundary
  const filled = fillMissingGscDates(
    [
      { date: '2026-12-30', clicks: 2, impressions: 40, ctr: 5, position: 8.5 },
      { date: '2027-01-01', clicks: 0, impressions: 3, ctr: 0, position: 12 },
    ],
    '2026-12-29',
    '2027-01-02'
  );
  assert.deepEqual(
    filled.map(d => [d.date, d.impressions, d.clicks]),
    [
      ['2026-12-29', 0, 0],
      ['2026-12-30', 40, 2],
      ['2026-12-31', 0, 0],
      ['2027-01-01', 3, 0],
      ['2027-01-02', 0, 0],
    ]
  );
});

test('notify-feishu-stats: buildCard highlights Google exposure cliff alert at top when gscAnomaly is present and omits it when healthy', () => {
  const freshTs = new Date().toISOString();
  const baseData = {
    updatedAt: '2027-01-02 18:00 CST',
    periodLabel: '2026-12-05 ~ 2027-01-01',
    overview: {
      basePosts: 89,
      localizedPages: 700,
      totalViews: 10000,
      totalImpressions: 50000,
      activeUsers: 300,
      totalInteractions: 200,
      totalPublishedAcrossPlatforms: 240,
      gscIndexed: 589,
      gscClicks: 18,
      gscAvgPosition: 14.2,
      breakdownViews: { blog: 600, zhihu: 5000, juejin: 4400 },
      breakdownImpressions: { gsc: 1200, juejin: 48800 },
      breakdownInteractions: { likes: 100, collects: 80, comments: 20 },
    },
    deltas: { daily: {}, weekly: {} },
    searchEngines: {
      google: {
        indexedPages: 589,
        indexedPagesUpdatedAt: '2026-12-20T08:00:00+08:00',
        indexedPagesReused: true,
      },
      bing: { impressions: 200, clicks: 10, sitemapsDiscoveredUrls: 700, avgPosition: 9.5, queries: [] },
    },
    freshness: {
      zhihuCapturedAt: freshTs,
      juejinCapturedAt: freshTs,
    },
    platforms: [],
    articles: [],
  };

  // 1. Healthy card (no gscAnomaly)
  const healthyCard = buildCard({ ...baseData, gscAnomaly: null }, null);
  assert.equal(healthyCard.header.template, 'blue');
  assert.ok(!healthyCard.header.title.content.includes('曝光断崖'));
  assert.ok(!String(healthyCard.elements[0]?.content || '').includes('Google 搜索曝光断崖告警'));
  // Google search line surfaces reused freshness hint without exposing internal field names
  const healthySearchBlock = healthyCard.elements.find(
    e => e.tag === 'markdown' && String(e.content || '').includes('搜索与仓库动态')
  );
  assert.ok(healthySearchBlock?.content.includes('收录 589 页（沿用 2026-12-20）'));

  // 2. Anomaly card (with gscAnomaly generated by detectGscAnomaly)
  const anomaly = detectGscAnomaly(makeDailySeries([...Array(14).fill(60), 5, 2, 0]));
  const alertCard = buildCard({ ...baseData, gscAnomaly: anomaly }, null);
  assert.equal(alertCard.header.template, 'red');
  assert.ok(alertCard.header.title.content.includes('Google 曝光断崖告警'));
  assert.equal(alertCard.elements[0].tag, 'markdown');
  const topBanner = alertCard.elements[0].content;
  assert.ok(topBanner.includes('Google 搜索曝光断崖告警'));
  assert.ok(topBanner.includes('下跌 96.1%'));
  assert.ok(topBanner.includes('12-15: 5'));
  assert.ok(topBanner.includes('12-17: 0'));
  assert.equal(alertCard.elements[1].tag, 'hr');
  // Ensure no internal engineering field names leak into user-facing card copy
  const serializedCard = JSON.stringify(alertCard);
  assert.ok(!serializedCard.includes('gscAnomaly'));
  assert.ok(!serializedCard.includes('sharp_drop'));
  assert.ok(!serializedCard.includes('low_streak'));
  assert.ok(!serializedCard.includes('indexedPagesReused'));

  // 3. Fresh indexedPages (reused=false) omits reuse tag cleanly
  const freshIdxCard = buildCard({
    ...baseData,
    gscAnomaly: null,
    searchEngines: {
      ...baseData.searchEngines,
      google: { indexedPages: 640, indexedPagesUpdatedAt: '2027-01-02T18:00:00+08:00', indexedPagesReused: false },
    },
    overview: { ...baseData.overview, gscIndexed: 640 },
  }, null);
  const freshSearchBlock = freshIdxCard.elements.find(
    e => e.tag === 'markdown' && String(e.content || '').includes('搜索与仓库动态')
  );
  assert.ok(freshSearchBlock?.content.includes('收录 640 页 ｜'));
  assert.ok(!freshSearchBlock?.content.includes('沿用'));
});
