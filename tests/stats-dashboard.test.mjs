import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const STATS_HTML_PATH = path.join(REPO_ROOT, 'source', 'stats', 'index.html');
const require = createRequire(import.meta.url);
const { validateInlineScripts } = require('../tools/build-all.js');

const REQUIRED_EVENT_KEYS = [
  'read_depth_50',
  'read_depth_90',
  'code_copy',
  'github_cta_click',
  'rss_click',
  'newsletter_subscribe',
  'site_search',
];

function readStatsHtml() {
  return fs.readFileSync(STATS_HTML_PATH, 'utf8');
}

function extractInlineScript(html) {
  const match = html.match(/<script>([\s\S]*?)<\/script>/i);
  assert.ok(match, 'expected inline <script> block in source/stats/index.html');
  return match[1];
}

function stripTags(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractEventBlock(gridHtml, eventKey) {
  const escapedKey = eventKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(
    `<div class="conv-row" data-event="${escapedKey}">([\\s\\S]*?)<div class="conv-track">`,
    'i'
  );
  const m = String(gridHtml || '').match(re);
  assert.ok(m, `missing rendered conv-row for event "${eventKey}"`);
  const valM = m[1].match(/<div class="conv-val[^"]*">([\s\S]*?)<\/div>/i);
  assert.ok(valM, `missing rendered value for event "${eventKey}"`);
  return valM[1].trim();
}

function extractRoiKpiValue(kpiHtml, kpiKey) {
  const re = new RegExp(
    `data-roi-kpi="${kpiKey}"[\\s\\S]*?<div class="roi-kpi-v">([\\s\\S]*?)<\\/div>`,
    'i'
  );
  const m = String(kpiHtml || '').match(re);
  assert.ok(m, `missing rendered roi-kpi "${kpiKey}"`);
  return m[1].trim();
}

function extractRoiRow(listHtml, platform) {
  const escaped = platform.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(
    `<div class="roi-row" data-platform="${escaped}"[\\s\\S]*?(?=<div class="roi-row"|$)`,
    'i'
  );
  const m = String(listHtml || '').match(re);
  return m ? m[0] : null;
}

function createBaseSnapshot(overrides = {}) {
  return {
    updatedAt: '2027-01-02 18:30 CST',
    capturedAt: '2027-01-02T18:30:00+08:00',
    periodLabel: '2026-12-05 ~ 2027-01-01',
    overview: {
      basePosts: 89,
      localizedPages: 700,
      localePostCounts: { ko: 88, ru: 88 },
      totalViews: 12000,
      breakdownViews: { blog: 800, zhihu: 6000, juejin: 5200 },
      totalImpressions: 55000,
      breakdownImpressions: { gsc: 1500, juejin: 53500 },
      totalInteractions: 240,
      breakdownInteractions: { likes: 120, collects: 90, comments: 30 },
      gscIndexed: 600,
      gscClicks: 22,
      gscAvgCtr: 1.5,
      gscAvgPosition: 13.5,
      totalPublishedAcrossPlatforms: 250,
      activeUsers: 320,
      externalShare: 68.5,
    },
    deltas: { daily: {}, weekly: {} },
    history: [{ date: '2027-01-01', totalViews: 12000, zhihuViews: 6000, juejinViews: 5200, blogViews: 800 }],
    series: [],
    gsc: {
      dates: [{ date: '2027-01-01', impressions: 80, clicks: 2, position: 12.4 }],
      locales: [],
      countries: [],
      queries: [],
      opportunities: [],
    },
    searchEngines: {
      google: { impressions: 1500, clicks: 22, indexedPages: 600, avgPosition: 13.5 },
      bing: { impressions: 200, clicks: 10, indexedPages: 120, sitemapsDiscoveredUrls: 700, indexNowUrls: 700 },
      baidu: { ga4Sessions: 45 },
      naver: { status: 'indexnow', ga4Sessions: 2 },
      yandex: { status: 'indexnow', ga4Sessions: 1 },
    },
    platforms: [],
    github: { totals: { repos: 4, stars: 10, kitClones14d: 30, kitUniqueCloners14d: 12, kitViews14d: 90 }, repos: [] },
    articles: [],
    ops: { experiments: [], autoPosts: [], weeklyRuns: [] },
    ga4: {
      period: '过去 28 天（截止 2027-01-01）',
      sources: [
        {
          source: 'zhihu.com / referral',
          channel: '知乎引流',
          category: 'referral',
          platform: 'zhihu',
          sessions: 10,
          engagementRate: '80%',
          avgDuration: '1分00秒',
        },
      ],
      pagesHuman: [],
      events: {
        read_depth_50: 70,
        read_depth_90: 35,
        read_depth: 105,
        code_copy: 48,
        github_cta_click: 16,
        rss_click: 7,
        newsletter_subscribe: 3,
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
          platform: 'baidu',
          channel: '百度搜索',
          category: 'organic',
          sessions: 20,
          engagedSessions: 14,
          engagementRatePct: 70,
          engagementRate: '70%',
          avgDurationSec: 130,
          avgDuration: '2分10秒',
          events: 60,
          sources: ['baidu / organic'],
          sourceCount: 1,
        },
      ],
    },
    ...overrides,
  };
}

function makeMockElement(id, extraDataset = {}) {
  const listeners = new Map();
  const classes = new Set();
  const attrs = new Map();
  return {
    id,
    tagName: 'DIV',
    innerHTML: '',
    textContent: '',
    title: '',
    value: '',
    className: '',
    style: {},
    dataset: { ...extraDataset },
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) {
          classes.add(c);
        } else {
          classes.delete(c);
        }
      },
      contains(c) { return classes.has(c); },
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    click() {
      for (const fn of listeners.get('click') || []) fn({ target: this });
    },
    scrollIntoView() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
}

async function runDashboardInSandbox(snapshot, { initialThemePref = null, prefersLight = false } = {}) {
  const html = readStatsHtml();
  const scriptSrc = extractInlineScript(html);

  const elementsById = new Map();
  for (const m of html.matchAll(/\bid="([^"]+)"/g)) {
    const id = m[1];
    if (!elementsById.has(id)) {
      elementsById.set(id, makeMockElement(id));
    }
  }

  const roiFilterBtns = [
    makeMockElement('roi-btn-all', { roifilter: 'all' }),
    makeMockElement('roi-btn-external', { roifilter: 'external' }),
    makeMockElement('roi-btn-referral', { roifilter: 'referral' }),
  ];
  roiFilterBtns[0].classList.add('active');

  const tabBtns = ['today', 'search', 'channels', 'posts', 'ops'].map(t => {
    const btn = makeMockElement(`tab-${t}`, { tab: t });
    if (t === 'today') btn.classList.add('active');
    return btn;
  });

  const panels = ['today', 'search', 'channels', 'posts', 'ops'].map(t => {
    const p = elementsById.get(`panel-${t}`) || makeMockElement(`panel-${t}`);
    if (t === 'today') p.classList.add('active');
    return p;
  });

  const storage = new Map();
  if (initialThemePref) storage.set('hippo_stats_theme', initialThemePref);

  const documentElement = { dataset: {} };
  const docListeners = new Map();

  const documentObj = {
    documentElement,
    getElementById(id) {
      if (!elementsById.has(id)) elementsById.set(id, makeMockElement(id));
      return elementsById.get(id);
    },
    querySelectorAll(selector) {
      if (selector === '#roi-filter-switch .seg-btn') return roiFilterBtns;
      if (selector === '.tab-btn') return tabBtns;
      if (selector === '.panel') return panels;
      return [];
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    createElement() {
      return makeMockElement('dynamic');
    },
    body: {
      appendChild() {},
    },
  };

  const windowObj = {
    scrollTo() {},
    matchMedia(query) {
      return { matches: query.includes('light') && prefersLight };
    },
  };

  const localStorageObj = {
    getItem: k => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => { storage.set(k, String(v)); },
  };

  const fetchMock = async () => ({
    ok: true,
    status: 200,
    json: async () => snapshot,
  });

  const context = vm.createContext({
    window: windowObj,
    document: documentObj,
    localStorage: localStorageObj,
    navigator: {},
    fetch: fetchMock,
    AbortController,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Map,
    Set,
    Promise,
    Error,
    RegExp,
    JSON,
    console,
  });

  vm.runInContext(scriptSrc, context, { filename: STATS_HTML_PATH });
  // Flush Promise.allSettled microtask queue
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));

  return {
    elementsById,
    roiFilterBtns,
    tabBtns,
    documentElement,
    storage,
  };
}

test('stats dashboard template: passes inline script validation and defines funnel, ROI, theme, and responsive hooks', () => {
  const html = readStatsHtml();
  assert.doesNotThrow(() => validateInlineScripts(html, 'source/stats/index.html'));

  // Required structural containers
  for (const id of [
    'conversion-funnel-card',
    'conv-summary-strip',
    'conv-funnel-grid',
    'channels-roi-card',
    'roi-filter-switch',
    'roi-kpi-strip',
    'channels-merged-roi',
    'theme-toggle',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `missing container id="${id}" in source/stats/index.html`);
  }

  // All 7 GA4 event keys and channelsMerged bound in script
  const scriptSrc = extractInlineScript(html);
  for (const key of REQUIRED_EVENT_KEYS) {
    assert.ok(scriptSrc.includes(`'${key}'`), `script missing GA4 event binding "${key}"`);
  }
  assert.ok(scriptSrc.includes('channelsMerged'), 'script missing ga4.channelsMerged binding');

  // Light/dark theme and mobile responsive rules
  assert.ok(html.includes(':root[data-theme="light"]'), 'missing explicit light theme variables');
  assert.ok(html.includes('@media (prefers-color-scheme: light)'), 'missing system light theme media query');
  assert.ok(html.includes('@media (max-width: 980px)'), 'missing tablet responsive breakpoint');
  assert.ok(html.includes('@media (max-width: 720px)'), 'missing narrow ROI card responsive breakpoint');
  assert.ok(html.includes('@media (max-width: 640px)'), 'missing mobile responsive breakpoint');
});

test('stats dashboard runtime: renders ga4.events funnel and ga4.channelsMerged ROI accurately without leaking internal keys', async () => {
  const snapshot = createBaseSnapshot();
  const { elementsById, roiFilterBtns } = await runDashboardInSandbox(snapshot);

  const convGridHtml = elementsById.get('conv-funnel-grid').innerHTML;
  const convSumHtml = elementsById.get('conv-summary-strip').innerHTML;

  // All 7 events rendered with exact counts
  assert.equal(extractEventBlock(convGridHtml, 'read_depth_50'), '70');
  assert.equal(extractEventBlock(convGridHtml, 'read_depth_90'), '35');
  assert.equal(extractEventBlock(convGridHtml, 'code_copy'), '48');
  assert.equal(extractEventBlock(convGridHtml, 'site_search'), '12');
  assert.equal(extractEventBlock(convGridHtml, 'github_cta_click'), '16');
  assert.equal(extractEventBlock(convGridHtml, 'rss_click'), '7');
  assert.equal(extractEventBlock(convGridHtml, 'newsletter_subscribe'), '3');

  // Derived funnel summary metrics
  const sumText = stripTags(convSumHtml);
  assert.ok(sumText.includes('50%'), `expected 50% retention in summary: ${sumText}`);
  assert.ok(sumText.includes('60'), `expected 60 engagement total in summary: ${sumText}`);
  assert.ok(sumText.includes('26'), `expected 26 conversion total in summary: ${sumText}`);

  // No raw engineering field names in visible text
  const visibleFunnelText = `${sumText} ${stripTags(convGridHtml)}`;
  for (const rawKey of [...REQUIRED_EVENT_KEYS, 'channelsMerged', 'ga4.events']) {
    assert.ok(!visibleFunnelText.includes(rawKey), `internal key "${rawKey}" leaked into visible funnel copy`);
  }

  // Merged channels ROI: all 4 channels rendered initially
  const roiKpiHtml = elementsById.get('roi-kpi-strip').innerHTML;
  const roiListHtml = elementsById.get('channels-merged-roi').innerHTML;
  assert.equal(extractRoiKpiValue(roiKpiHtml, 'channels'), '4');
  assert.equal(extractRoiKpiValue(roiKpiHtml, 'sessions'), '175');
  // Weighted rate: (50 + 30 + 15 + 14) / 175 = 109/175 = 62.3%
  assert.equal(extractRoiKpiValue(roiKpiHtml, 'engagementRate'), '62.3%');
  // Weighted duration: (90*95 + 40*150 + 25*110 + 20*130)/175 = 19900/175 = 114s = 1分54秒
  assert.equal(extractRoiKpiValue(roiKpiHtml, 'avgDuration'), '1分54秒');

  const zhihuRow = extractRoiRow(roiListHtml, 'zhihu');
  assert.ok(zhihuRow, 'expected merged zhihu row');
  const zhihuText = stripTags(zhihuRow);
  assert.ok(zhihuText.includes('知乎引流'));
  assert.ok(zhihuText.includes('合并 2 路'));
  assert.ok(zhihuText.includes('40'));
  assert.ok(zhihuText.includes('75%'));
  assert.ok(zhihuText.includes('2分30秒'));

  // Clicking "外部回流" excludes direct traffic and recalculates KPIs honestly
  roiFilterBtns[1].click();
  const extKpiHtml = elementsById.get('roi-kpi-strip').innerHTML;
  const extListHtml = elementsById.get('channels-merged-roi').innerHTML;
  assert.equal(extractRoiKpiValue(extKpiHtml, 'channels'), '3');
  assert.equal(extractRoiKpiValue(extKpiHtml, 'sessions'), '85');
  // External weighted rate: (30 + 15 + 14) / 85 = 59/85 = 69.4%
  assert.equal(extractRoiKpiValue(extKpiHtml, 'engagementRate'), '69.4%');
  // External weighted duration: (40*150 + 25*110 + 20*130)/85 = 11350/85 = 134s = 2分14秒
  assert.equal(extractRoiKpiValue(extKpiHtml, 'avgDuration'), '2分14秒');
  assert.equal(extractRoiRow(extListHtml, 'direct'), null, 'direct channel should be filtered out under external mode');
  assert.ok(extractRoiRow(extListHtml, 'baidu'), 'organic search channel should remain under external mode');

  // Clicking "社区外链" keeps only referral channels (zhihu + juejin)
  roiFilterBtns[2].click();
  const refKpiHtml = elementsById.get('roi-kpi-strip').innerHTML;
  const refListHtml = elementsById.get('channels-merged-roi').innerHTML;
  assert.equal(extractRoiKpiValue(refKpiHtml, 'channels'), '2');
  assert.equal(extractRoiKpiValue(refKpiHtml, 'sessions'), '65');
  assert.equal(extractRoiRow(refListHtml, 'baidu'), null, 'organic channel should be filtered out under referral mode');
});

test('stats dashboard runtime: honestly renders 0 for zero-value events and -- for missing legacy snapshot fields', async () => {
  // 1. Cold-start all-zero snapshot (with legacy read_depth=12 fallback note)
  const zeroSnap = createBaseSnapshot({
    ga4: {
      period: '近 28 天',
      sources: [],
      pagesHuman: [],
      events: {
        read_depth_50: 0,
        read_depth_90: 0,
        read_depth: 12,
        code_copy: 0,
        github_cta_click: 0,
        rss_click: 0,
        newsletter_subscribe: 0,
        site_search: 0,
      },
      channelsMerged: [
        {
          platform: 'zhihu',
          channel: '知乎引流',
          category: 'referral',
          sessions: 0,
          engagedSessions: 0,
          engagementRatePct: 0,
          engagementRate: '0%',
          avgDurationSec: 0,
          avgDuration: '0秒',
          sources: ['zhihu / syndication'],
          sourceCount: 1,
        },
      ],
    },
  });

  const zeroRun = await runDashboardInSandbox(zeroSnap);
  const zeroGrid = zeroRun.elementsById.get('conv-funnel-grid').innerHTML;
  const zeroSum = stripTags(zeroRun.elementsById.get('conv-summary-strip').innerHTML);
  for (const key of REQUIRED_EVENT_KEYS) {
    assert.equal(extractEventBlock(zeroGrid, key), '0', `zero snapshot should display 0 for ${key}`);
  }
  assert.ok(zeroSum.includes('--'), 'zero denominator retention ratio must display --');
  assert.ok(zeroSum.includes('完读累计 12 次'), 'should show honest legacy read_depth transition note');
  assert.ok(!zeroSum.includes('NaN') && !zeroSum.includes('Infinity'));

  const zeroKpis = zeroRun.elementsById.get('roi-kpi-strip').innerHTML;
  assert.equal(extractRoiKpiValue(zeroKpis, 'sessions'), '0');
  assert.equal(extractRoiKpiValue(zeroKpis, 'engagementRate'), '--');
  assert.equal(extractRoiKpiValue(zeroKpis, 'avgDuration'), '--');

  // 2. Old snapshot completely missing ga4.events and ga4.channelsMerged
  const legacySnap = createBaseSnapshot({
    ga4: {
      period: '旧快照周期',
      sources: [],
      pagesHuman: [],
    },
  });
  const legacyRun = await runDashboardInSandbox(legacySnap);
  const legacyGrid = legacyRun.elementsById.get('conv-funnel-grid').innerHTML;
  for (const key of REQUIRED_EVENT_KEYS) {
    assert.equal(extractEventBlock(legacyGrid, key), '--', `missing legacy field ${key} must display --`);
  }
  assert.ok(legacyRun.elementsById.get('channels-merged-roi').innerHTML.includes('roi-empty'));
  assert.ok(stripTags(legacyRun.elementsById.get('roi-kpi-strip').innerHTML).includes('--'));

  // 3. Partial events snapshot: distinguishes explicit 0 from omitted fields
  const partialSnap = createBaseSnapshot({
    ga4: {
      period: '部分字段快照',
      sources: [],
      pagesHuman: [],
      events: {
        read_depth_50: 0,
        code_copy: 5,
      },
      channelsMerged: [],
    },
  });
  const partialRun = await runDashboardInSandbox(partialSnap);
  const partialGrid = partialRun.elementsById.get('conv-funnel-grid').innerHTML;
  assert.equal(extractEventBlock(partialGrid, 'read_depth_50'), '0');
  assert.equal(extractEventBlock(partialGrid, 'code_copy'), '5');
  assert.equal(extractEventBlock(partialGrid, 'read_depth_90'), '--');
  assert.equal(extractEventBlock(partialGrid, 'github_cta_click'), '--');
  assert.equal(extractEventBlock(partialGrid, 'rss_click'), '--');
  assert.equal(extractEventBlock(partialGrid, 'newsletter_subscribe'), '--');
  assert.equal(extractEventBlock(partialGrid, 'site_search'), '--');
});

test('stats dashboard security & theme: escapes untrusted payloads, blocks prototype pollution, clamps bad numbers, and toggles theme', async () => {
  const protoEvents = Object.create({ read_depth_50: 999, code_copy: 888 });
  protoEvents.read_depth_90 = -10;
  protoEvents.github_cta_click = 'NaN';
  protoEvents.rss_click = Infinity;
  protoEvents.site_search = 4;

  const evilSnap = createBaseSnapshot({
    ga4: {
      period: '<svg onload=alert(1)>',
      sources: [],
      pagesHuman: [],
      events: protoEvents,
      channelsMerged: [
        {
          platform: 'evil" onclick="alert(1)',
          channel: '<img src=x onerror=alert(1)>',
          category: 'referral',
          sessions: 12,
          engagedSessions: 999,
          engagementRatePct: 150,
          avgDurationSec: 90,
          sources: ['a"><script>alert(1)</script>', 'b\'s / referral'],
          sourceCount: 2,
        },
        {
          platform: 'malformed',
          channel: '异常数据渠道',
          category: 'other',
          sessions: -5,
          engagementRatePct: 'not-a-number',
          avgDuration: '',
          sourceCount: 1,
        },
      ],
    },
  });

  const { elementsById, documentElement, storage } = await runDashboardInSandbox(evilSnap);
  const convGrid = elementsById.get('conv-funnel-grid').innerHTML;
  const roiList = elementsById.get('channels-merged-roi').innerHTML;
  const roiKpis = elementsById.get('roi-kpi-strip').innerHTML;

  // Prototype-inherited properties and invalid numbers must NOT leak into UI
  assert.equal(extractEventBlock(convGrid, 'read_depth_50'), '--');
  assert.equal(extractEventBlock(convGrid, 'code_copy'), '--');
  assert.equal(extractEventBlock(convGrid, 'read_depth_90'), '--');
  assert.equal(extractEventBlock(convGrid, 'github_cta_click'), '--');
  assert.equal(extractEventBlock(convGrid, 'rss_click'), '--');
  assert.equal(extractEventBlock(convGrid, 'site_search'), '4');

  // Strict HTML escaping prevents XSS injection in tags and attributes
  assert.ok(!roiList.includes('<img '), 'raw <img> tag must be escaped');
  assert.ok(!roiList.includes('<script>'), 'raw <script> tag must be escaped');
  assert.ok(roiList.includes('&lt;img src=x onerror=alert(1)&gt;'), 'escaped channel payload expected');
  assert.ok(roiList.includes('&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;'), 'escaped sources tooltip expected');
  assert.ok(!roiList.includes('NaN') && !roiList.includes('Infinity'));
  assert.ok(!roiKpis.includes('NaN') && !roiKpis.includes('Infinity'));

  // Clamped engagement rate never exceeds 100%
  assert.equal(extractRoiKpiValue(roiKpis, 'engagementRate'), '100%');

  // Theme toggle switches dark <-> light and persists preference
  assert.equal(documentElement.dataset.theme, 'dark');
  const themeBtn = elementsById.get('theme-toggle');
  themeBtn.click();
  assert.equal(documentElement.dataset.theme, 'light');
  assert.equal(storage.get('hippo_stats_theme'), 'light');
  themeBtn.click();
  assert.equal(documentElement.dataset.theme, 'dark');
  assert.equal(storage.get('hippo_stats_theme'), 'dark');
});
