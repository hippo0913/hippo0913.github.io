import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import * as cloudAnalytics from '../tools/fetch-cloud-analytics.mjs';
import * as dashboardFetchers from '../tools/lib/dashboard-fetchers.mjs';
import * as updateDashboard from '../tools/update-dashboard-data.mjs';
import { buildCard } from '../tools/notify-feishu-stats.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const ANALYTICS_JS_PATH = path.join(REPO_ROOT, 'source', 'js', 'analytics-enhance.js');

function createAnalyticsSandbox({
  pathname = '/2026/12/20/ai-tools/test-post/',
  articleTop = 0,
  articleHeight = 1000,
  innerHeight = 400,
  ownerIgnore = null,
  gaDisable = false,
} = {}) {
  const events = [];
  const docListeners = new Map();
  const winListeners = new Map();
  const pjaxCallbacks = [];
  let currentScrollY = 0;
  let currentPathname = pathname;
  let hasArticle = true;

  const storage = new Map();
  if (ownerIgnore !== null) storage.set('hippo_owner_ignore', ownerIgnore);

  const articleEl = {
    scrollHeight: articleHeight,
    getBoundingClientRect: () => ({ top: articleTop - currentScrollY }),
  };

  const documentObj = {
    documentElement: {
      lang: 'zh-CN',
      get scrollTop() {
        return currentScrollY;
      },
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    getElementById(id) {
      return id === 'article-container' && hasArticle ? articleEl : null;
    },
    querySelectorAll() {
      return [];
    },
  };

  const windowObj = {
    location: {
      get pathname() {
        return currentPathname;
      },
    },
    innerHeight,
    get scrollY() {
      return currentScrollY;
    },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    },
    gtag(cmd, name, params) {
      events.push({ cmd, name, params });
    },
    requestAnimationFrame(cb) {
      cb();
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    btf: {
      addGlobalFn(hook, fn) {
        if (hook === 'pjaxComplete') pjaxCallbacks.push(fn);
      },
    },
  };
  if (gaDisable) windowObj['ga-disable-G-C4BKVV2F90'] = true;

  const src = fs.readFileSync(ANALYTICS_JS_PATH, 'utf8');
  const context = vm.createContext({
    window: windowObj,
    document: documentObj,
    setTimeout,
    clearTimeout,
  });
  vm.runInContext(src, context, { filename: ANALYTICS_JS_PATH });

  return {
    events,
    scrollTo(y) {
      currentScrollY = y;
      for (const fn of winListeners.get('scroll') || []) fn();
    },
    triggerPjax(nextPath) {
      currentPathname = nextPath;
      currentScrollY = 0;
      for (const fn of pjaxCallbacks) fn();
    },
    setHasArticle(flag) {
      hasArticle = flag;
    },
  };
}

test('analytics-enhance: emits both read_depth and explicit read_depth_50 / read_depth_90 milestones once per page and resets on PJAX', () => {
  const sb = createAnalyticsSandbox({ articleTop: 0, articleHeight: 1000, innerHeight: 400 });

  // Scroll to 45% (viewportBottom = 450) -> below 50%, no events
  sb.scrollTo(50);
  assert.equal(sb.events.length, 0);

  // Scroll to 55% (viewportBottom = 550) -> triggers read_depth(50) AND read_depth_50
  sb.scrollTo(150);
  assert.deepEqual(
    sb.events.map(e => [e.name, e.params.percent_scrolled, e.params.post_path]),
    [
      ['read_depth', 50, '/2026/12/20/ai-tools/test-post/'],
      ['read_depth_50', 50, '/2026/12/20/ai-tools/test-post/'],
    ]
  );

  // Scrolling within 50..89% does not duplicate 50% events
  sb.scrollTo(300);
  assert.equal(sb.events.length, 2);

  // Scroll to 92% (viewportBottom = 920) -> triggers read_depth(90) AND read_depth_90
  sb.scrollTo(520);
  assert.deepEqual(
    sb.events.map(e => [e.name, e.params.percent_scrolled, e.params.post_path]),
    [
      ['read_depth', 50, '/2026/12/20/ai-tools/test-post/'],
      ['read_depth_50', 50, '/2026/12/20/ai-tools/test-post/'],
      ['read_depth', 90, '/2026/12/20/ai-tools/test-post/'],
      ['read_depth_90', 90, '/2026/12/20/ai-tools/test-post/'],
    ]
  );

  // Further scrolling does not duplicate 90% events
  sb.scrollTo(650);
  assert.equal(sb.events.length, 4);

  // PJAX navigation resets milestones for the new post path
  sb.triggerPjax('/2026/12/21/ai-tools/second-post/');
  sb.scrollTo(550); // viewportBottom = 950 -> >= 90%, fires both 50 and 90 on new page
  const pjaxEvents = sb.events.slice(4);
  assert.deepEqual(
    pjaxEvents.map(e => [e.name, e.params.percent_scrolled, e.params.post_path]),
    [
      ['read_depth', 50, '/2026/12/21/ai-tools/second-post/'],
      ['read_depth_50', 50, '/2026/12/21/ai-tools/second-post/'],
      ['read_depth', 90, '/2026/12/21/ai-tools/second-post/'],
      ['read_depth_90', 90, '/2026/12/21/ai-tools/second-post/'],
    ]
  );

  // Owner opt-out suppresses all read_depth milestones
  const ignored = createAnalyticsSandbox({ ownerIgnore: '1' });
  ignored.scrollTo(600);
  assert.equal(ignored.events.length, 0);
});

test('fetch-cloud-analytics: collectGa4 requests and aggregates all 8 custom events with safe 0 defaults for missing events', async () => {
  assert.equal(typeof cloudAnalytics.collectGa4, 'function', 'collectGa4 must be exported for offline unit testing');

  const expectedEvents = [
    'github_cta_click',
    'rss_click',
    'newsletter_subscribe',
    'code_copy',
    'read_depth',
    'read_depth_50',
    'read_depth_90',
    'site_search',
  ];

  const origFetch = globalThis.fetch;
  const capturedBodies = [];
  try {
    globalThis.fetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      capturedBodies.push(body);
      const dimName = body.dimensions?.[0]?.name || 'summary';
      if (dimName === 'summary') {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => JSON.stringify({
            rows: [{ metricValues: [{ value: '120' }, { value: '350' }, { value: '980' }, { value: '160' }] }],
          }),
        };
      }
      if (dimName === 'sessionSourceMedium') {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => JSON.stringify({
            rows: [
              {
                dimensionValues: [{ value: 'zhihu.com / referral' }],
                metricValues: [{ value: '10' }, { value: '8' }, { value: '0.8' }, { value: '120' }, { value: '50' }],
              },
            ],
          }),
        };
      }
      if (dimName === 'pagePath') {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => JSON.stringify({ rows: [] }),
        };
      }
      if (dimName === 'eventName') {
        // Deliberately omit rss_click, newsletter_subscribe, site_search, and inject an unexpected/prototype key
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => JSON.stringify({
            rows: [
              { dimensionValues: [{ value: 'github_cta_click' }], metricValues: [{ value: '14' }] },
              { dimensionValues: [{ value: 'code_copy' }], metricValues: [{ value: '42' }] },
              { dimensionValues: [{ value: 'read_depth' }], metricValues: [{ value: '80' }] },
              { dimensionValues: [{ value: 'read_depth_50' }], metricValues: [{ value: '55' }] },
              { dimensionValues: [{ value: 'read_depth_90' }], metricValues: [{ value: '25' }] },
              { dimensionValues: [{ value: '__proto__' }], metricValues: [{ value: '999' }] },
              { dimensionValues: [{ value: 'unknown_event' }], metricValues: [{ value: '7' }] },
            ],
          }),
        };
      }
      throw new Error(`Unexpected report body: ${dimName}`);
    };

    const res = await cloudAnalytics.collectGa4('fake-token', '567656511');

    // Verify API request filter includes all 8 required events
    const eventReq = capturedBodies.find(b => b.dimensions?.[0]?.name === 'eventName');
    assert.ok(eventReq, 'expected eventName GA4 runReport request');
    const filterVals = eventReq.dimensionFilter?.filter?.inListFilter?.values || [];
    for (const evName of expectedEvents) {
      assert.ok(filterVals.includes(evName), `GA4 eventName filter missing "${evName}"`);
    }

    // Verify aggregated counts and safe 0 defaults for omitted events
    assert.deepEqual(res.customEvents, {
      github_cta_click: 14,
      rss_click: 0,
      newsletter_subscribe: 0,
      code_copy: 42,
      read_depth: 80,
      read_depth_50: 55,
      read_depth_90: 25,
      site_search: 0,
    });
    assert.equal(Object.prototype.hasOwnProperty.call(res.customEvents, 'unknown_event'), false);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('update-dashboard-data: normalizeGa4Events exports all 8 events with safe 0 defaults and mergeGa4Channels merges same-platform referral & syndication with weighted ROI metrics', () => {
  assert.equal(typeof updateDashboard.normalizeGa4Events, 'function', 'normalizeGa4Events must be exported');
  assert.equal(typeof updateDashboard.mergeGa4Channels, 'function', 'mergeGa4Channels must be exported');

  // 1. Complete 8-event export with safe 0 defaults for missing/invalid values
  const normalized = updateDashboard.normalizeGa4Events({
    github_cta_click: 11,
    code_copy: '23',
    read_depth_50: 40,
    read_depth_90: 18,
    rss_click: null,
    newsletter_subscribe: -5,
    site_search: 'NaN',
  });
  assert.deepEqual(normalized, {
    github_cta_click: 11,
    rss_click: 0,
    newsletter_subscribe: 0,
    code_copy: 23,
    read_depth: 0,
    read_depth_50: 40,
    read_depth_90: 18,
    site_search: 0,
  });

  // 2. Merge same-platform referral + syndication across Zhihu, Juejin, iT邦幫忙, Qiita
  const merged = updateDashboard.mergeGa4Channels([
    // Zhihu: 10*80% + 30*40% = 20/40 = 50%; duration: (10*60 + 30*180)/40 = 150s (2分30秒)
    { source: 'zhihu.com / referral', sessions: 10, engagedSessions: 8, engagementRate: '80%', avgDuration: '1分00秒', events: 40 },
    { source: 'zhihu / syndication', sessions: 30, engagedSessions: 12, engagementRate: '40%', avgDuration: '3分00秒', events: 90 },
    // Juejin: missing engagedSessions on legacy row, fallback to sessions * engagementRate: 10*70% + 10*50% = 12/20 = 60%; duration: (10*40 + 10*80)/20 = 60s (1分00秒)
    { source: 'juejin.cn / referral', sessions: 10, engagementRate: '70%', avgDuration: '40秒', events: 30 },
    { source: 'juejin / syndication', sessions: 10, engagedSessions: 0, engagementRate: '50%', avgDuration: '1分20秒', events: 25 },
    // iT邦幫忙: 6*100% + 4*50% = 8/10 = 80%; duration: (6*200 + 4*50)/10 = 140s (2分20秒)
    { source: 'ithelp.ithome.com.tw / referral', sessions: 6, engagedSessions: 6, engagementRate: 100, avgDuration: '3分20秒', events: 32 },
    { source: 'ithome / syndication', sessions: 4, engagedSessions: 2, engagementRate: 50, avgDuration: '50秒', events: 14 },
    // Qiita: 5*80% + 5*60% = 7/10 = 70%; duration: (5*90 + 5*30)/10 = 60s (1分00秒)
    { source: 'qiita.com / referral', sessions: 5, engagedSessions: 4, engagementRate: '80%', avgDuration: '1分30秒', events: 18 },
    { source: 'qiita / syndication', sessions: 5, engagedSessions: 3, engagementRate: '60%', avgDuration: '30秒', events: 12 },
    // Distinct unrelated referral domains must NOT collapse into one generic 'other' bucket
    { source: 'v2ex.com / referral', sessions: 4, engagedSessions: 3, engagementRate: '75%', avgDuration: '1分10秒', events: 10 },
    { source: 'news.ycombinator.com / referral', sessions: 3, engagedSessions: 2, engagementRate: '66.7%', avgDuration: '2分00秒', events: 9 },
  ]);

  const byPlatform = new Map(merged.map(m => [m.platform, m]));

  const zhihu = byPlatform.get('zhihu');
  assert.ok(zhihu, 'expected merged zhihu channel');
  assert.equal(zhihu.channel, '知乎引流');
  assert.equal(zhihu.sessions, 40);
  assert.equal(zhihu.engagedSessions, 20);
  assert.equal(zhihu.engagementRatePct, 50);
  assert.equal(zhihu.engagementRate, '50%');
  assert.equal(zhihu.avgDurationSec, 150);
  assert.equal(zhihu.avgDuration, '2分30秒');
  assert.equal(zhihu.events, 130);
  assert.equal(zhihu.sourceCount, 2);
  assert.deepEqual(zhihu.sources, ['zhihu.com / referral', 'zhihu / syndication']);

  const juejin = byPlatform.get('juejin');
  assert.ok(juejin, 'expected merged juejin channel');
  assert.equal(juejin.sessions, 20);
  assert.equal(juejin.engagementRatePct, 60);
  assert.equal(juejin.engagementRate, '60%');
  assert.equal(juejin.avgDurationSec, 60);
  assert.equal(juejin.avgDuration, '1分00秒');
  assert.equal(juejin.sourceCount, 2);

  const ithome = byPlatform.get('ithome');
  assert.ok(ithome, 'expected merged ithome channel');
  assert.equal(ithome.channel, 'iT邦幫忙引流');
  assert.equal(ithome.sessions, 10);
  assert.equal(ithome.engagementRatePct, 80);
  assert.equal(ithome.avgDurationSec, 140);
  assert.equal(ithome.avgDuration, '2分20秒');

  const qiita = byPlatform.get('qiita');
  assert.ok(qiita, 'expected merged qiita channel');
  assert.equal(qiita.channel, 'Qiita 引流');
  assert.equal(qiita.sessions, 10);
  assert.equal(qiita.engagementRatePct, 70);
  assert.equal(qiita.avgDurationSec, 60);
  assert.equal(qiita.avgDuration, '1分00秒');

  // Unrelated 'other' domains remain separate
  const otherRows = merged.filter(m => m.platform === 'other');
  assert.equal(otherRows.length, 2);

  // Zero-session edge case produces honest 0s without NaN
  const zeroMerged = updateDashboard.mergeGa4Channels([
    { source: 'zhihu / syndication', sessions: 0, engagedSessions: 0, engagementRate: '0%', avgDuration: '0秒', events: 0 },
  ]);
  assert.equal(zeroMerged[0].engagementRatePct, 0);
  assert.equal(zeroMerged[0].avgDurationSec, 0);
  assert.equal(zeroMerged[0].avgDuration, '0秒');

  // parseDurationZhToSeconds supports seconds, minutes+seconds, and invalid inputs safely
  assert.equal(typeof dashboardFetchers.parseDurationZhToSeconds, 'function');
  assert.equal(dashboardFetchers.parseDurationZhToSeconds('45秒'), 45);
  assert.equal(dashboardFetchers.parseDurationZhToSeconds('2分05秒'), 125);
  assert.equal(dashboardFetchers.parseDurationZhToSeconds(''), 0);
});

test('notify-feishu-stats: buildCard surfaces conversion funnel and high-value merged channels without leaking internal keys', () => {
  const freshTs = new Date().toISOString();
  const data = {
    updatedAt: '2027-01-02 18:30 CST',
    periodLabel: '2026-12-05 ~ 2027-01-01',
    overview: {
      basePosts: 89,
      localizedPages: 700,
      totalViews: 12000,
      totalImpressions: 55000,
      activeUsers: 320,
      totalInteractions: 240,
      totalPublishedAcrossPlatforms: 250,
      gscIndexed: 600,
      gscClicks: 22,
      gscAvgPosition: 13.5,
      breakdownViews: { blog: 800, zhihu: 6000, juejin: 5200 },
      breakdownImpressions: { gsc: 1500, juejin: 53500 },
      breakdownInteractions: { likes: 120, collects: 90, comments: 30 },
    },
    deltas: { daily: {}, weekly: {} },
    searchEngines: {
      google: { indexedPages: 600, indexedPagesUpdatedAt: freshTs, indexedPagesReused: false },
      bing: { impressions: 200, clicks: 10, sitemapsDiscoveredUrls: 700, avgPosition: 9.5, queries: [] },
    },
    freshness: {
      zhihuCapturedAt: freshTs,
      juejinCapturedAt: freshTs,
    },
    ga4: {
      period: '过去 28 天（截止 2027-01-01）',
      events: {
        github_cta_click: 16,
        rss_click: 7,
        newsletter_subscribe: 3,
        code_copy: 48,
        read_depth: 105,
        read_depth_50: 70,
        read_depth_90: 35,
        site_search: 12,
      },
      channelsMerged: [
        {
          platform: 'direct',
          channel: '直接访问 / 书签',
          category: 'direct',
          sessions: 90,
          engagedSessions: 50,
          engagementRatePct: 55.6,
          engagementRate: '55.6%',
          avgDurationSec: 95,
          avgDuration: '1分35秒',
          events: 300,
          sources: ['(direct) / (none)'],
          sourceCount: 1,
        },
        {
          platform: 'zhihu',
          channel: '知乎引流',
          category: 'referral',
          sessions: 40,
          engagedSessions: 30,
          engagementRatePct: 75,
          engagementRate: '75%',
          avgDurationSec: 150,
          avgDuration: '2分30秒',
          events: 180,
          sources: ['zhihu.com / referral', 'zhihu / syndication'],
          sourceCount: 2,
        },
        {
          platform: 'ithome',
          channel: 'iT邦幫忙引流',
          category: 'referral',
          sessions: 15,
          engagedSessions: 12,
          engagementRatePct: 80,
          engagementRate: '80%',
          avgDurationSec: 185,
          avgDuration: '3分05秒',
          events: 70,
          sources: ['ithelp.ithome.com.tw / referral', 'ithome / syndication'],
          sourceCount: 2,
        },
        {
          platform: 'juejin',
          channel: '掘金引流',
          category: 'referral',
          sessions: 25,
          engagedSessions: 15,
          engagementRatePct: 60,
          engagementRate: '60%',
          avgDurationSec: 110,
          avgDuration: '1分50秒',
          events: 95,
          sources: ['juejin.cn / referral', 'juejin / syndication'],
          sourceCount: 2,
        },
        {
          platform: 'qiita',
          channel: 'Qiita 引流',
          category: 'referral',
          sessions: 5,
          engagedSessions: 4,
          engagementRatePct: 80,
          engagementRate: '80%',
          avgDurationSec: 120,
          avgDuration: '2分00秒',
          events: 20,
          sources: ['qiita.com / referral', 'qiita / syndication'],
          sourceCount: 2,
        },
      ],
    },
    platforms: [],
    articles: [],
  };

  const card = buildCard(data, null);
  const funnelBlock = card.elements.find(
    e => e.tag === 'markdown' && String(e.content || '').includes('转化漏斗')
  );
  assert.ok(funnelBlock, 'expected Feishu card to include conversion funnel and high-value channels markdown block');

  const content = funnelBlock.content;
  // Funnel metrics present
  assert.ok(content.includes('50% 完读 **70**'), `missing 50% read depth in: ${content}`);
  assert.ok(content.includes('90% 完读 **35**'), `missing 90% read depth in: ${content}`);
  assert.ok(content.includes('50%'), `missing 90%/50% completion ratio in: ${content}`);
  assert.ok(content.includes('代码复制 **48**'), `missing code copy in: ${content}`);
  assert.ok(content.includes('站内搜索 **12**'), `missing site search in: ${content}`);
  assert.ok(content.includes('GitHub 入口 **16**'), `missing GitHub CTA clicks in: ${content}`);
  assert.ok(content.includes('RSS 订阅 **7**'), `missing RSS clicks in: ${content}`);
  assert.ok(content.includes('邮件订阅 **3**'), `missing newsletter subscribes in: ${content}`);

  // High-value external channels ranked by engagedSessions (excludes direct when external channels exist):
  // 1. 知乎引流 (30 engaged), 2. 掘金引流 (15 engaged), 3. iT邦幫忙引流 (12 engaged)
  const zhIdx = content.indexOf('知乎引流');
  const jjIdx = content.indexOf('掘金引流');
  const itIdx = content.indexOf('iT邦幫忙引流');
  assert.ok(zhIdx > 0 && jjIdx > zhIdx && itIdx > jjIdx, `expected 知乎 > 掘金 > iT邦幫忙 order in: ${content}`);
  assert.ok(content.includes('40 会话 · 参与率 75% · 均停 2分30秒'));
  assert.ok(content.includes('25 会话 · 参与率 60% · 均停 1分50秒'));
  assert.ok(content.includes('15 会话 · 参与率 80% · 均停 3分05秒'));
  assert.ok(!content.includes('直接访问 / 书签'), 'direct traffic should not crowd out external high-value channels');

  // Ensure internal engineering field names never leak into user-facing card copy
  const serialized = JSON.stringify(card);
  for (const internalKey of [
    'channelsMerged',
    'github_cta_click',
    'rss_click',
    'newsletter_subscribe',
    'read_depth_50',
    'read_depth_90',
    'code_copy',
    'site_search',
  ]) {
    assert.ok(!serialized.includes(internalKey), `internal key "${internalKey}" leaked into Feishu card`);
  }
});

test('security & edge cases: collectGa4 empty events, malformed engagedSessions clamp, Markdown escaping, and end-to-end pipeline', async () => {
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (_url, opts) => {
      const body = JSON.parse(opts.body);
      const dimName = body.dimensions?.[0]?.name || 'summary';
      if (dimName === 'summary') {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => JSON.stringify({
            rows: [{ metricValues: [{ value: '50' }, { value: '120' }, { value: '300' }, { value: '60' }] }],
          }),
        };
      }
      if (dimName === 'sessionSourceMedium') {
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () => JSON.stringify({
            rows: [
              {
                dimensionValues: [{ value: 'ithelp.ithome.com.tw / referral' }],
                metricValues: [{ value: '4' }, { value: '3' }, { value: '0.75' }, { value: '90' }, { value: '20' }],
              },
              {
                dimensionValues: [{ value: 'ithome / syndication' }],
                metricValues: [{ value: '6' }, { value: '6' }, { value: '1.0' }, { value: '150' }, { value: '35' }],
              },
            ],
          }),
        };
      }
      // Both pagePath and eventName return no rows (cold-start empty state)
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () => JSON.stringify({}),
      };
    };

    const ga4Snap = await cloudAnalytics.collectGa4('fake-token', '567656511');
    assert.deepEqual(ga4Snap.customEvents, {
      github_cta_click: 0,
      rss_click: 0,
      newsletter_subscribe: 0,
      code_copy: 0,
      read_depth: 0,
      read_depth_50: 0,
      read_depth_90: 0,
      site_search: 0,
    });

    // End-to-end: collectGa4 -> normalizeGa4Events & mergeGa4Channels -> buildCard
    const events = updateDashboard.normalizeGa4Events({ ...ga4Snap.customEvents, read_depth: 12 });
    const channelsMerged = updateDashboard.mergeGa4Channels([
      ...ga4Snap.sources,
      // Malformed row with engagedSessions > sessions gets clamped safely
      { source: 'evil_[md]*\n.example / referral', sessions: 2, engagedSessions: 99, engagementRate: '100%', avgDuration: '30秒', events: 4 },
    ]);

    const ithome = channelsMerged.find(c => c.platform === 'ithome');
    assert.equal(ithome.sessions, 10);
    assert.equal(ithome.engagementRatePct, 90);
    assert.equal(ithome.avgDurationSec, 126);
    assert.equal(ithome.avgDuration, '2分06秒');

    const evil = channelsMerged.find(c => c.platform === 'other');
    assert.equal(evil.engagedSessions, 2);
    assert.equal(evil.engagementRatePct, 100);

    const freshTs = new Date().toISOString();
    const card = buildCard({
      updatedAt: '2027-01-02 18:30 CST',
      periodLabel: '2026-12-05 ~ 2027-01-01',
      overview: { breakdownViews: {}, breakdownImpressions: {}, breakdownInteractions: {} },
      deltas: { daily: {}, weekly: {} },
      searchEngines: { google: {}, bing: { queries: [] } },
      freshness: { zhihuCapturedAt: freshTs, juejinCapturedAt: freshTs },
      ga4: { events, channelsMerged },
      platforms: [],
      articles: [],
    }, null);

    const funnelBlock = card.elements.find(
      e => e.tag === 'markdown' && String(e.content || '').includes('转化漏斗')
    );
    assert.ok(funnelBlock);
    // Transition period fallback shows historical read_depth total honestly
    assert.ok(funnelBlock.content.includes('完读累计 12 次'));
    // Untrusted channel name has Markdown chars escaped and newline stripped
    assert.ok(!funnelBlock.content.includes('evil_[md]*\n'));
    assert.ok(funnelBlock.content.includes('evil\\_\\[md\\]\\*'));
  } finally {
    globalThis.fetch = origFetch;
  }
});
