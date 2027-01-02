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

function extractHealthKpiValue(kpiHtml, kpiKey) {
  const re = new RegExp(
    `data-health-kpi="${kpiKey}"[\\s\\S]*?<div class="health-kpi-v">([\\s\\S]*?)<\\/div>`,
    'i'
  );
  const m = String(kpiHtml || '').match(re);
  assert.ok(m, `missing rendered health-kpi "${kpiKey}"`);
  return m[1].trim();
}

function extractLinkKpiValue(kpiHtml, kpiKey) {
  const re = new RegExp(
    `data-link-kpi="${kpiKey}"[\\s\\S]*?<div class="link-check-kpi-v[^"]*">([\\s\\S]*?)<\\/div>`,
    'i'
  );
  const m = String(kpiHtml || '').match(re);
  assert.ok(m, `missing rendered link-check-kpi "${kpiKey}"`);
  return m[1].trim();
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
    href: '',
    disabled: false,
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
    dispatchEvent(type, extra = {}) {
      for (const fn of listeners.get(type) || []) fn({ target: this, ...extra });
    },
    click() {
      this.dispatchEvent('click');
    },
    scrollIntoView() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
}

async function runDashboardInSandbox(
  snapshot,
  { initialThemePref = null, prefersLight = false, clipboardFail = false } = {}
) {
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

  const snippetPlatformBtns = [
    makeMockElement('plat-btn-xhs', { splatform: 'xiaohongshu' }),
    makeMockElement('plat-btn-x', { splatform: 'xThread' }),
    makeMockElement('plat-btn-reddit', { splatform: 'reddit' }),
    makeMockElement('plat-btn-zhihu', { splatform: 'zhihu' }),
  ];
  snippetPlatformBtns[0].classList.add('active');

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
  const copiedTexts = [];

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
      if (selector === '#snippet-platform-tabs .seg-btn') return snippetPlatformBtns;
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

  const navigatorObj = clipboardFail
    ? {
        clipboard: {
          async writeText() {
            throw new Error('clipboard denied');
          },
        },
      }
    : {
        clipboard: {
          async writeText(text) {
            copiedTexts.push(String(text));
          },
        },
      };

  const safeSetTimeout = (fn, ms) => {
    const t = setTimeout(fn, ms);
    if (t && typeof t.unref === 'function') t.unref();
    return t;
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
    navigator: navigatorObj,
    fetch: fetchMock,
    AbortController,
    setTimeout: safeSetTimeout,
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
    snippetPlatformBtns,
    tabBtns,
    documentElement,
    storage,
    copiedTexts,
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

test('stats dashboard template: declares SVG favicon and defines content health & social snippets cards', () => {
  const html = readStatsHtml();
  const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  assert.ok(headMatch, 'missing <head> block in source/stats/index.html');
  assert.ok(
    headMatch[1].includes('<link rel="icon" type="image/svg+xml" href="/img/favicon.svg">'),
    'missing SVG favicon link tag in <head> to prevent /favicon.ico 404'
  );
  assert.ok(
    fs.existsSync(path.join(REPO_ROOT, 'source', 'img', 'favicon.svg')),
    'referenced /img/favicon.svg asset must exist under source/img/'
  );

  for (const id of [
    'content-health-card',
    'content-health-kpis',
    'content-health-list',
    'social-snippets-card',
    'snippet-article-select',
    'snippet-platform-tabs',
    'snippet-preview',
    'snippet-copy-btn',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `missing new card container id="${id}"`);
  }

  for (const platformKey of ['xiaohongshu', 'xThread', 'reddit', 'zhihu']) {
    assert.ok(
      html.includes(`data-splatform="${platformKey}"`),
      `missing social platform tab data-splatform="${platformKey}"`
    );
  }
});

test('stats dashboard runtime: renders contentHealth card, handles all-fresh and missing states, and blocks unsafe URLs/XSS', async () => {
  const fullSnap = createBaseSnapshot({
    contentHealth: {
      totalPosts: 80,
      staleDays: 90,
      staleCount: 16,
      uniqueExternalUrls: 215,
      stalePosts: [
        {
          slug: 'stale-alpha',
          title: 'Ubuntu 终端配置实战',
          url: 'https://hippo0913.com/2026/05/01/ubuntu-gnome/stale-alpha/',
          effectiveDate: '2026-05-01',
          ageDays: 246,
          signals: ['cli', 'version', 'config'],
        },
        {
          slug: 'stale-beta',
          title: 'Claude Code 规则配置',
          url: 'https://hippo0913.com/2026/08/10/ai-tools/stale-beta/',
          effectiveDate: '2026-08-10',
          ageDays: 145,
          signals: ['config'],
        },
      ],
    },
  });

  const fullRun = await runDashboardInSandbox(fullSnap);
  const kpiHtml = fullRun.elementsById.get('content-health-kpis').innerHTML;
  const listHtml = fullRun.elementsById.get('content-health-list').innerHTML;
  const footEl = fullRun.elementsById.get('content-health-foot');

  assert.equal(extractHealthKpiValue(kpiHtml, 'staleCount'), '16');
  assert.equal(extractHealthKpiValue(kpiHtml, 'uniqueExternalUrls'), '215');
  assert.equal(extractHealthKpiValue(kpiHtml, 'freshRate'), '80%');

  const visibleText = `${stripTags(kpiHtml)} ${stripTags(listHtml)}`;
  assert.ok(visibleText.includes('Ubuntu 终端配置实战'));
  assert.ok(visibleText.includes('含命令行'));
  assert.ok(visibleText.includes('含版本号'));
  assert.ok(visibleText.includes('含配置片段'));
  assert.ok(visibleText.includes('已过 246 天'));
  assert.ok(listHtml.includes('href="https://hippo0913.com/2026/05/01/ubuntu-gnome/stale-alpha/"'));
  assert.equal(footEl.style.display, 'block');
  assert.ok(footEl.textContent.includes('Top 2'));

  // No raw engineering field names or raw signal keys in visible text
  for (const leak of ['contentHealth', 'uniqueExternalUrls', 'stalePosts', 'cli', 'version', 'config']) {
    assert.ok(!visibleText.includes(leak), `internal key "${leak}" leaked into visible content health copy`);
  }

  // All-fresh state: honest 0 count + real external link count
  const freshSnap = createBaseSnapshot({
    contentHealth: {
      totalPosts: 80,
      staleDays: 90,
      staleCount: 0,
      uniqueExternalUrls: 198,
      stalePosts: [],
    },
  });
  const freshRun = await runDashboardInSandbox(freshSnap);
  assert.equal(extractHealthKpiValue(freshRun.elementsById.get('content-health-kpis').innerHTML, 'staleCount'), '0');
  assert.equal(extractHealthKpiValue(freshRun.elementsById.get('content-health-kpis').innerHTML, 'uniqueExternalUrls'), '198');
  assert.equal(extractHealthKpiValue(freshRun.elementsById.get('content-health-kpis').innerHTML, 'freshRate'), '100%');
  assert.ok(freshRun.elementsById.get('content-health-list').innerHTML.includes('暂无需刷新'));

  // Legacy snapshot without contentHealth -> honest -- and empty notice
  const legacyRun = await runDashboardInSandbox(createBaseSnapshot());
  assert.equal(extractHealthKpiValue(legacyRun.elementsById.get('content-health-kpis').innerHTML, 'staleCount'), '--');
  assert.equal(extractHealthKpiValue(legacyRun.elementsById.get('content-health-kpis').innerHTML, 'uniqueExternalUrls'), '--');
  assert.ok(legacyRun.elementsById.get('content-health-list').innerHTML.includes('roi-empty'));

  // Unsafe URL (javascript:) and XSS payload in title must be neutralized
  const evilHealthSnap = createBaseSnapshot({
    contentHealth: {
      totalPosts: 10,
      staleDays: 90,
      staleCount: 1,
      uniqueExternalUrls: 12,
      stalePosts: [
        {
          slug: 'evil-post',
          title: '<img src=x onerror=alert(1)>',
          url: 'javascript:alert(1)',
          effectiveDate: '2026-01-01',
          ageDays: 365,
          signals: ['cli'],
        },
      ],
    },
  });
  const evilRun = await runDashboardInSandbox(evilHealthSnap);
  const evilListHtml = evilRun.elementsById.get('content-health-list').innerHTML;
  assert.ok(!evilListHtml.includes('<img '), 'raw <img> must be escaped in health list');
  assert.ok(!evilListHtml.includes('javascript:'), 'javascript: href must be blocked in health list');
  assert.ok(evilListHtml.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('stats dashboard runtime: social snippets box switches articles & 4 platform tabs, copies draft, and handles empty/XSS safely', async () => {
  const snippets = [
    {
      slug: 'post-popular-1',
      title: 'Agent Harness 工程化指南',
      url: 'https://hippo0913.com/2026/12/01/harness-engineering/post-popular-1/',
      date: '2026-12-01',
      reason: 'popular',
      xiaohongshu: '### 图 1｜Agent Harness 核心结论\n本地实测对比',
      xThread: '1/5 Why Agent Harness beats ad-hoc prompts\n\n5/5 Read more',
      reddit: '## Context & Problem\nWe tested harness guards offline.',
      zhihu: '## 建议匹配的问题\n如何避免 Agent 改坏测试？\n\n先说结论：加物理护栏。',
    },
    {
      slug: 'post-latest-2',
      title: 'MCP 懒加载代理实测',
      url: 'https://hippo0913.com/2026/12/28/ai-tools/post-latest-2/',
      date: '2026-12-28',
      reason: 'latest',
      xiaohongshu: '### 图 1｜MCP 懒加载省上下文\n实测省 70% token',
      xThread: '1/5 MCP lazy loading cut prompt bloat\n\n5/5 Full benchmarks',
      reddit: '',
      zhihu: '## 建议匹配的问题\nMCP 工具太多上下文爆炸怎么办？\n\n先说结论：按需懒加载。',
    },
  ];

  const run = await runDashboardInSandbox(createBaseSnapshot({ socialSnippets: snippets }));
  const selectEl = run.elementsById.get('snippet-article-select');
  const previewEl = run.elementsById.get('snippet-preview');
  const emptyEl = run.elementsById.get('snippet-empty');
  const copyBtn = run.elementsById.get('snippet-copy-btn');
  const metaInfo = run.elementsById.get('snippet-meta-info');
  const originLink = run.elementsById.get('snippet-origin-link');

  // Initial state: first article + xiaohongshu tab
  assert.equal(selectEl.value, 'post-popular-1');
  assert.ok(selectEl.innerHTML.includes('[热门] Agent Harness 工程化指南'));
  assert.ok(selectEl.innerHTML.includes('[最新] MCP 懒加载代理实测'));
  assert.equal(previewEl.textContent, snippets[0].xiaohongshu);
  assert.equal(previewEl.style.display, 'block');
  assert.equal(originLink.href, snippets[0].url);
  assert.equal(copyBtn.disabled, false);

  // Visible metadata does not leak raw internal keys
  const metaText = stripTags(metaInfo.innerHTML);
  assert.ok(metaText.includes('热门精选'));
  for (const leak of ['socialSnippets', 'xThread', 'popular', 'latest']) {
    assert.ok(!metaText.includes(leak), `internal key "${leak}" leaked into snippet meta copy`);
  }

  // Switch across all 4 platform tabs
  run.snippetPlatformBtns[1].click(); // X / Twitter
  assert.equal(previewEl.textContent, snippets[0].xThread);
  assert.equal(run.snippetPlatformBtns[1].classList.contains('active'), true);
  assert.equal(run.snippetPlatformBtns[0].classList.contains('active'), false);

  run.snippetPlatformBtns[2].click(); // Reddit
  assert.equal(previewEl.textContent, snippets[0].reddit);

  run.snippetPlatformBtns[3].click(); // Zhihu
  assert.equal(previewEl.textContent, snippets[0].zhihu);

  // Copy active draft to clipboard
  copyBtn.click();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(run.copiedTexts, [snippets[0].zhihu]);
  assert.ok(copyBtn.textContent.includes('已复制'));

  // Switch dropdown to second article (keeps zhihu tab)
  selectEl.value = 'post-latest-2';
  selectEl.dispatchEvent('change');
  assert.equal(previewEl.textContent, snippets[1].zhihu);
  assert.equal(originLink.href, snippets[1].url);

  // Switch to Reddit on second article where draft is empty -> honest empty state + disabled copy
  run.snippetPlatformBtns[2].click();
  assert.equal(previewEl.style.display, 'none');
  assert.equal(emptyEl.style.display, 'block');
  assert.ok(emptyEl.textContent.includes('Reddit'));
  assert.equal(copyBtn.disabled, true);

  // Missing socialSnippets -> honest empty state without fabricating drafts
  const emptyRun = await runDashboardInSandbox(createBaseSnapshot());
  assert.equal(emptyRun.elementsById.get('snippet-toolbar').style.display, 'none');
  assert.equal(emptyRun.elementsById.get('snippet-empty').style.display, 'block');
  assert.equal(emptyRun.elementsById.get('snippet-copy-btn').disabled, true);

  // Untrusted HTML in snippet title and draft body stays escaped / textContent-only
  const xssRun = await runDashboardInSandbox(
    createBaseSnapshot({
      socialSnippets: [
        {
          slug: 'xss-slug',
          title: '<script>alert(1)</script>',
          url: 'javascript:alert(2)',
          reason: 'popular',
          xiaohongshu: '正文 </pre><img src=x onerror=alert(3)>',
        },
      ],
    })
  );
  assert.ok(!xssRun.elementsById.get('snippet-article-select').innerHTML.includes('<script>'));
  assert.equal(xssRun.elementsById.get('snippet-origin-link').style.display, 'none');
  assert.equal(xssRun.elementsById.get('snippet-preview').innerHTML, '');
  assert.equal(
    xssRun.elementsById.get('snippet-preview').textContent,
    '正文 </pre><img src=x onerror=alert(3)>'
  );
});

test('stats dashboard runtime: falls back to merging ga4.sources by platform when ga4.channelsMerged is absent or empty', async () => {
  const legacySources = [
    {
      source: 'zhihu.com / referral',
      channel: '知乎引流',
      category: 'referral',
      platform: 'zhihu',
      sessions: 30,
      engagementRate: '80%',
      avgDuration: '2分00秒',
    },
    {
      source: 'zhihu / syndication',
      sessions: 10,
      engagementRate: '60%',
      avgDuration: '1分00秒',
    },
    {
      source: 'juejin.cn / referral',
      sessions: 20,
      engagementRate: '70%',
      avgDuration: '1分30秒',
    },
    {
      source: '(direct) / (none)',
      sessions: 40,
      engagementRate: '50%',
      avgDuration: '1分00秒',
    },
  ];

  // Case 1: channelsMerged completely missing on old snapshot, but sources populated
  const missingMergedSnap = createBaseSnapshot({
    ga4: {
      period: '旧快照近 28 天',
      sources: legacySources,
      pagesHuman: [],
    },
  });
  const run1 = await runDashboardInSandbox(missingMergedSnap);
  const kpi1 = run1.elementsById.get('roi-kpi-strip').innerHTML;
  const list1 = run1.elementsById.get('channels-merged-roi').innerHTML;

  assert.ok(!list1.includes('roi-empty'), 'ROI card must not show empty state when ga4.sources has data');
  assert.equal(extractRoiKpiValue(kpi1, 'channels'), '3');
  assert.equal(extractRoiKpiValue(kpi1, 'sessions'), '100');
  // Weighted rate: (30*0.8 + 10*0.6 + 20*0.7 + 40*0.5) / 100 = (24+6+14+20)/100 = 64%
  assert.equal(extractRoiKpiValue(kpi1, 'engagementRate'), '64%');
  // Weighted duration: (40*105 + 20*90 + 40*60)/100 = (4200+1800+2400)/100 = 84s = 1分24秒
  assert.equal(extractRoiKpiValue(kpi1, 'avgDuration'), '1分24秒');

  const zhihuRow = extractRoiRow(list1, 'zhihu');
  assert.ok(zhihuRow, 'expected zhihu sources merged into single zhihu platform row');
  const zhihuText = stripTags(zhihuRow);
  assert.ok(zhihuText.includes('知乎引流'));
  assert.ok(zhihuText.includes('合并 2 路'));
  assert.ok(zhihuText.includes('40'));
  assert.ok(zhihuText.includes('75%'));
  assert.ok(zhihuText.includes('1分45秒'));

  // External filter excludes direct and recalculates cleanly
  run1.roiFilterBtns[1].click();
  const extKpi1 = run1.elementsById.get('roi-kpi-strip').innerHTML;
  const extList1 = run1.elementsById.get('channels-merged-roi').innerHTML;
  assert.equal(extractRoiKpiValue(extKpi1, 'channels'), '2');
  assert.equal(extractRoiKpiValue(extKpi1, 'sessions'), '60');
  assert.equal(extractRoiRow(extList1, 'direct'), null);

  // Case 2: channelsMerged is empty array [] while sources is non-empty -> still merges fallback
  const emptyMergedSnap = createBaseSnapshot({
    ga4: {
      period: '旧快照空数组',
      channelsMerged: [],
      sources: [
        { source: 'juejin.cn / referral', sessions: 15, engagementRate: '60%', avgDuration: '1分20秒' },
        { source: 'juejin / syndication', sessions: 5, engagementRate: '100%', avgDuration: '2分00秒' },
      ],
      pagesHuman: [],
    },
  });
  const run2 = await runDashboardInSandbox(emptyMergedSnap);
  const kpi2 = run2.elementsById.get('roi-kpi-strip').innerHTML;
  const list2 = run2.elementsById.get('channels-merged-roi').innerHTML;
  assert.equal(extractRoiKpiValue(kpi2, 'channels'), '1');
  assert.equal(extractRoiKpiValue(kpi2, 'sessions'), '20');
  assert.equal(extractRoiKpiValue(kpi2, 'engagementRate'), '70%');
  assert.equal(extractRoiKpiValue(kpi2, 'avgDuration'), '1分30秒');
  assert.ok(stripTags(extractRoiRow(list2, 'juejin')).includes('合并 2 路'));
});

test('stats dashboard template: defines linkCheck containers, light/dark rose theme tokens, and responsive breakpoints', () => {
  const html = readStatsHtml();
  assert.doesNotThrow(() => validateInlineScripts(html, 'source/stats/index.html'));

  for (const id of [
    'link-check-section',
    'link-check-sub',
    'link-check-badge',
    'link-check-kpis',
    'link-check-body',
    'stale-posts-head',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `missing link-check container id="${id}"`);
  }

  // Rose danger tokens must exist across dark :root, explicit light theme, and system light media query
  const roseOccurrences = html.match(/--rose:/g) || [];
  assert.equal(roseOccurrences.length, 3, 'expected --rose CSS variable defined in dark, explicit light, and prefers-color-scheme light');
  assert.ok(html.includes('.tag.rose'), 'missing .tag.rose badge style');
  assert.ok(html.includes('.link-check-kpis'), 'missing .link-check-kpis responsive grid style');
});

test('stats dashboard runtime: renders contentHealth.linkCheck broken details, 0-broken healthy state, and missing pending state', async () => {
  // 1. broken > 0: renders timestamp, counts, broken rows, and clickable article links (blog URL + GitHub fallback)
  const brokenSnap = createBaseSnapshot({
    articles: [
      {
        slug: 'claude-code-mcp',
        title: 'Claude Code MCP 实战排坑',
        blogUrl: 'https://hippo0913.com/2026/09/12/ai-tools/claude-code-mcp/',
        series: 'Claude Code',
        pillarId: 'claude-code',
        totalViews: 1000,
        totalCollects: 50,
        collectRate: 5,
        zhihu: { views: 500 },
        juejin: { views: 300 },
        ga4: { views: 200 },
        gsc: { impressions: 100, bestPosition: 8 },
      },
    ],
    contentHealth: {
      totalPosts: 89,
      staleDays: 90,
      staleCount: 1,
      uniqueExternalUrls: 215,
      stalePosts: [
        {
          slug: 'stale-alpha',
          title: 'Ubuntu 终端配置实战',
          url: 'https://hippo0913.com/2026/05/01/ubuntu-gnome/stale-alpha/',
          effectiveDate: '2026-05-01',
          ageDays: 246,
          signals: ['cli'],
        },
      ],
      linkCheck: {
        checkedAt: '2027-01-02T04:15:00.000Z',
        summary: { total: 215, ok: 200, broken: 2, blocked: 12, warn: 1 },
        broken: [
          {
            url: 'https://dead.example.org/removed-guide',
            status: 404,
            error: 'http_404',
            sources: [
              'source/_posts/ubuntu-gnome/stale-alpha.md:42',
              'source/_posts/ai-tools/claude-code-mcp.md:108',
            ],
          },
          {
            url: 'https://nxdomain.invalid-host.org/docs',
            status: null,
            error: 'dns_not_found',
            sources: [
              'source/_posts/ai-tools/unindexed-post.md:88',
              'source-en/_posts/ai-tools/claude-code-mcp.md:15',
            ],
          },
        ],
      },
    },
  });

  const brokenRun = await runDashboardInSandbox(brokenSnap);
  const brokenKpiHtml = brokenRun.elementsById.get('link-check-kpis').innerHTML;
  const brokenBodyHtml = brokenRun.elementsById.get('link-check-body').innerHTML;
  const brokenBadge = brokenRun.elementsById.get('link-check-badge');
  const cardBadge = brokenRun.elementsById.get('content-health-badge');

  assert.equal(extractLinkKpiValue(brokenKpiHtml, 'checkedAt'), '2027-01-02 12:15 CST');
  assert.equal(extractLinkKpiValue(brokenKpiHtml, 'ok'), '200');
  assert.equal(extractLinkKpiValue(brokenKpiHtml, 'broken'), '2');
  assert.equal(extractLinkKpiValue(brokenKpiHtml, 'blocked'), '12');
  assert.ok(brokenBadge.className.includes('rose'));
  assert.ok(stripTags(brokenBadge.innerHTML).includes('发现 2 条死链'));
  assert.ok(cardBadge.className.includes('rose'));
  assert.ok(cardBadge.textContent.includes('2 条死链'));

  // Verify broken link details: HTTP status, error reason, target URL, and clickable source links
  assert.ok(brokenBodyHtml.includes('data-link-state="broken"'));
  assert.ok(brokenBodyHtml.includes('HTTP 404'));
  assert.ok(brokenBodyHtml.includes('目标页面不存在 (404)'));
  assert.ok(brokenBodyHtml.includes('域名不可达'));
  assert.ok(brokenBodyHtml.includes('dns_not_found'));
  assert.ok(brokenBodyHtml.includes('href="https://dead.example.org/removed-guide"'));
  assert.ok(brokenBodyHtml.includes('href="https://nxdomain.invalid-host.org/docs"'));
  // Matches stalePosts URL for stale-alpha
  assert.ok(
    brokenBodyHtml.includes(
      'href="https://hippo0913.com/2026/05/01/ubuntu-gnome/stale-alpha/"'
    ) && brokenBodyHtml.includes('source/_posts/ubuntu-gnome/stale-alpha.md:42')
  );
  // Matches articles blogUrl for claude-code-mcp
  assert.ok(
    brokenBodyHtml.includes(
      'href="https://hippo0913.com/2026/09/12/ai-tools/claude-code-mcp/"'
    ) && brokenBodyHtml.includes('source/_posts/ai-tools/claude-code-mcp.md:108')
  );
  // Falls back to GitHub source blob with line anchor for posts not in articles/stalePosts
  assert.ok(
    brokenBodyHtml.includes(
      'href="https://github.com/hippo0913/hippo0913.github.io/blob/master/source/_posts/ai-tools/unindexed-post.md#L88"'
    )
  );
  // Non-ZH locale post does NOT mismatch ZH blogUrl; links to GitHub locale file #L15
  assert.ok(
    brokenBodyHtml.includes(
      'href="https://github.com/hippo0913/hippo0913.github.io/blob/master/source-en/_posts/ai-tools/claude-code-mcp.md#L15"'
    )
  );

  // Visible text must not leak raw internal object keys
  const visibleBrokenText = `${stripTags(brokenKpiHtml)} ${stripTags(brokenBodyHtml)}`;
  for (const leak of ['linkCheck', 'contentHealth', 'checkedAt', 'data.json']) {
    assert.ok(!visibleBrokenText.includes(leak), `internal key "${leak}" leaked into visible linkCheck UI`);
  }

  // 2. broken === 0: renders green "0 死链" healthy banner & accurate counts
  const healthySnap = createBaseSnapshot({
    contentHealth: {
      totalPosts: 89,
      staleDays: 90,
      staleCount: 0,
      uniqueExternalUrls: 215,
      stalePosts: [],
      linkCheck: {
        checkedAt: '2027-01-02T06:00:00.000Z',
        summary: { total: 215, ok: 205, broken: 0, blocked: 8, warn: 2 },
        broken: [],
      },
    },
  });
  const healthyRun = await runDashboardInSandbox(healthySnap);
  const healthyKpiHtml = healthyRun.elementsById.get('link-check-kpis').innerHTML;
  const healthyBodyHtml = healthyRun.elementsById.get('link-check-body').innerHTML;
  const healthyBadge = healthyRun.elementsById.get('link-check-badge');

  assert.equal(extractLinkKpiValue(healthyKpiHtml, 'checkedAt'), '2027-01-02 14:00 CST');
  assert.equal(extractLinkKpiValue(healthyKpiHtml, 'ok'), '205');
  assert.equal(extractLinkKpiValue(healthyKpiHtml, 'broken'), '0');
  assert.equal(extractLinkKpiValue(healthyKpiHtml, 'blocked'), '8');
  assert.ok(healthyBadge.className.includes('green'));
  assert.ok(stripTags(healthyBadge.innerHTML).includes('0 死链'));
  assert.ok(healthyBodyHtml.includes('data-link-state="healthy"'));
  assert.ok(healthyBodyHtml.includes('link-status-banner healthy'));
  assert.ok(stripTags(healthyBodyHtml).includes('0 死链'));
  assert.ok(stripTags(healthyBodyHtml).includes('另有 2 条超时或临时告警'));
  assert.ok(!healthyBodyHtml.includes('broken-link-list'));

  // 3. linkCheck === null (missing / before first online check): honest "待首次在线巡检" without fabricating 0
  const pendingSnap = createBaseSnapshot({
    contentHealth: {
      totalPosts: 89,
      staleDays: 90,
      staleCount: 0,
      uniqueExternalUrls: 215,
      stalePosts: [],
      linkCheck: null,
    },
  });
  const pendingRun = await runDashboardInSandbox(pendingSnap);
  const pendingKpiHtml = pendingRun.elementsById.get('link-check-kpis').innerHTML;
  const pendingBodyHtml = pendingRun.elementsById.get('link-check-body').innerHTML;
  const pendingBadge = pendingRun.elementsById.get('link-check-badge');

  assert.equal(extractLinkKpiValue(pendingKpiHtml, 'checkedAt'), '--');
  assert.equal(extractLinkKpiValue(pendingKpiHtml, 'ok'), '--');
  assert.equal(extractLinkKpiValue(pendingKpiHtml, 'broken'), '--');
  assert.equal(extractLinkKpiValue(pendingKpiHtml, 'blocked'), '--');
  assert.equal(pendingBadge.textContent, '待首次在线巡检');
  assert.ok(pendingBodyHtml.includes('data-link-state="pending"'));
  assert.ok(stripTags(pendingBodyHtml).includes('待首次在线巡检'));

  // Also works when entire contentHealth is absent (legacy snapshot)
  const noHealthRun = await runDashboardInSandbox(createBaseSnapshot());
  assert.equal(noHealthRun.elementsById.get('link-check-badge').textContent, '待首次在线巡检');
  assert.equal(extractLinkKpiValue(noHealthRun.elementsById.get('link-check-kpis').innerHTML, 'broken'), '--');
});

test('stats dashboard security: sanitizes linkCheck XSS, blocks unsafe URLs/path traversal, and rejects prototype pollution', async () => {
  // 1. Prototype-inherited linkCheck / summary must be rejected as missing
  const protoLinkCheck = Object.create({
    checkedAt: '2027-01-02T04:00:00.000Z',
    summary: { total: 50, ok: 49, broken: 1, blocked: 0, warn: 0 },
    broken: [],
  });
  const protoRun = await runDashboardInSandbox(
    createBaseSnapshot({
      contentHealth: {
        totalPosts: 10,
        staleDays: 90,
        staleCount: 0,
        uniqueExternalUrls: 10,
        stalePosts: [],
        linkCheck: protoLinkCheck,
      },
    })
  );
  assert.equal(protoRun.elementsById.get('link-check-badge').textContent, '待首次在线巡检');
  assert.equal(extractLinkKpiValue(protoRun.elementsById.get('link-check-kpis').innerHTML, 'broken'), '--');

  // 2. Untrusted broken link payloads: XSS tags, javascript:/data: URLs, path traversal in sources, bad numbers
  const evilLinkSnap = createBaseSnapshot({
    contentHealth: {
      totalPosts: 10,
      staleDays: 90,
      staleCount: 0,
      uniqueExternalUrls: 10,
      stalePosts: [],
      linkCheck: {
        checkedAt: 'not-a-valid-date',
        summary: { total: 10, ok: 8, broken: 2, blocked: -3, warn: 'NaN' },
        broken: [
          {
            url: 'javascript:alert(1)',
            status: 404,
            error: '<img src=x onerror=alert(2)>',
            sources: [
              '../../../etc/passwd:1',
              'source/_posts/../.env:2',
              'javascript:alert(3):4',
              'https://evil.example.com/phish.md:5',
            ],
          },
          {
            url: 'https://broken.example.org/q="><script>alert(4)</script>',
            status: 410,
            error: 'http_410',
            sources: ['source/_posts/ai-tools/safe-post.md:12'],
          },
        ],
      },
    },
  });

  const evilRun = await runDashboardInSandbox(evilLinkSnap);
  const evilKpiHtml = evilRun.elementsById.get('link-check-kpis').innerHTML;
  const evilBodyHtml = evilRun.elementsById.get('link-check-body').innerHTML;

  // Invalid date & negative/NaN numbers must degrade to -- without NaN/Invalid Date
  assert.equal(extractLinkKpiValue(evilKpiHtml, 'checkedAt'), '--');
  assert.equal(extractLinkKpiValue(evilKpiHtml, 'ok'), '8');
  assert.equal(extractLinkKpiValue(evilKpiHtml, 'broken'), '2');
  assert.equal(extractLinkKpiValue(evilKpiHtml, 'blocked'), '--');
  assert.ok(!evilKpiHtml.includes('NaN') && !evilKpiHtml.includes('Invalid Date'));

  // XSS payloads escaped; dangerous protocols and path traversal sources must NOT become href links
  assert.ok(!evilBodyHtml.includes('<img '), 'raw <img> must be escaped in broken link error');
  assert.ok(!evilBodyHtml.includes('<script>'), 'raw <script> must be escaped in broken link URL');
  assert.ok(!evilBodyHtml.includes('href="javascript:'), 'javascript: URL must not render as href');
  assert.ok(!evilBodyHtml.includes('etc/passwd"'), 'path traversal must not become href');
  assert.ok(!evilBodyHtml.includes('.env"'), 'parent traversal inside source/_posts must not become href');
  assert.ok(!evilBodyHtml.includes('href="https://evil.example.com/phish.md'), 'external URL in sources must not become article href');
  assert.ok(evilBodyHtml.includes('&lt;img src=x onerror=alert(2)&gt;'));
  assert.ok(evilBodyHtml.includes('&lt;script&gt;alert(4)&lt;/script&gt;'));
  // Valid source path still produces safe GitHub blob link
  assert.ok(
    evilBodyHtml.includes(
      'href="https://github.com/hippo0913/hippo0913.github.io/blob/master/source/_posts/ai-tools/safe-post.md#L12"'
    )
  );

  // 3. summary.broken > 0 with empty broken array degrades honestly without crashing
  const summaryOnlyBrokenRun = await runDashboardInSandbox(
    createBaseSnapshot({
      contentHealth: {
        totalPosts: 10,
        staleDays: 90,
        staleCount: 0,
        uniqueExternalUrls: 10,
        stalePosts: [],
        linkCheck: {
          checkedAt: '2027-01-02T05:00:00.000Z',
          summary: { total: 10, ok: 9, broken: 1, blocked: 0, warn: 0 },
          broken: [],
        },
      },
    })
  );
  const summaryOnlyBody = summaryOnlyBrokenRun.elementsById.get('link-check-body').innerHTML;
  assert.ok(summaryOnlyBody.includes('data-link-state="broken-empty"'));
  assert.ok(stripTags(summaryOnlyBody).includes('检测到 1 条真实死链'));
});

test('stats dashboard template: defines Awesome ecosystem watch & PR tracking subsection inside GitHub card with responsive rules', () => {
  const html = readStatsHtml();
  assert.doesNotThrow(() => validateInlineScripts(html, 'source/stats/index.html'));

  const ghCardMatch = html.match(
    /<div class="card section-gap" id="github-ecosystem-card">([\s\S]*?)<div class="card section-gap" id="channels-roi-card">/i
  );
  assert.ok(ghCardMatch, 'expected #github-ecosystem-card before #channels-roi-card');
  const ghCardHtml = ghCardMatch[1];
  assert.ok(ghCardHtml.includes('id="gh-grid"'), 'GitHub card must retain #gh-grid');
  assert.ok(ghCardHtml.includes('生态榜单投稿巡检'), 'GitHub card must include「生态榜单投稿巡检」subsection heading');

  for (const id of [
    'awesome-eco-section',
    'awesome-eco-badge',
    'awesome-watch-group',
    'awesome-watch-count',
    'awesome-watch-list',
    'awesome-prs-group',
    'awesome-prs-count',
    'awesome-prs-list',
  ]) {
    assert.ok(ghCardHtml.includes(`id="${id}"`), `missing Awesome ecosystem container id="${id}" inside GitHub card`);
  }

  // Responsive layout hooks for narrow screens
  assert.ok(html.includes('.awesome-pr-grid'), 'missing .awesome-pr-grid layout style');
  assert.ok(html.includes('.awesome-watch-row.is-open'), 'missing .awesome-watch-row.is-open highlight style');
  assert.ok(
    /@media \(max-width: 720px\)[\s\S]*?\.awesome-pr-grid\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\);/i.test(html),
    'missing mobile single-column rule for .awesome-pr-grid'
  );
  assert.ok(
    /@media \(max-width: 640px\)[\s\S]*?\.awesome-watch-row\s*\{[^}]*flex-direction:\s*column/i.test(html),
    'missing mobile stack rule for .awesome-watch-row'
  );
});

test('stats dashboard runtime: renders ecosystem.awesomeWatchLists (open/restricted/unknown/empty) and ecosystem.awesomePrs (4 states + ai-boost#1063)', async () => {
  // 1. Open watch list + all 4 PR states including ai-boost#1063
  const fullEcoSnap = createBaseSnapshot({
    ecosystem: {
      awesomeWatchLists: [
        {
          id: 'hesreallyhim/awesome-claude-code',
          owner: 'hesreallyhim',
          repo: 'awesome-claude-code',
          kit: 'agent-harness-starter',
          listLabel: 'awesome-claude-code',
          url: 'https://github.com/hesreallyhim/awesome-claude-code',
          submitUrl: 'https://github.com/hesreallyhim/awesome-claude-code/issues/new/choose',
          status: 'open',
          limit: 'NO_LIMIT',
          origin: 'REPOSITORY',
          expiresAt: null,
          source: 'graphql',
          checkedAt: '2027-01-02T10:30:00Z',
        },
        {
          id: 'demo/restricted-with-expiry',
          owner: 'demo',
          repo: 'restricted-with-expiry',
          kit: 'ubuntu-dev-workstation-kit',
          url: 'https://github.com/demo/restricted-with-expiry',
          submitUrl: 'https://github.com/demo/restricted-with-expiry/issues/new/choose',
          status: 'restricted',
          limit: 'COLLABORATORS_ONLY',
          expiresAt: '2027-01-07T00:20:05Z',
          source: 'graphql',
        },
        {
          id: 'demo/restricted-no-expiry',
          owner: 'demo',
          repo: 'restricted-no-expiry',
          kit: 'agy-multi-session-kit',
          url: 'https://github.com/demo/restricted-no-expiry',
          status: 'restricted',
          expiresAt: null,
          source: 'rest',
        },
        {
          id: 'demo/unknown-list',
          owner: 'demo',
          repo: 'unknown-list',
          kit: 'agent-harness-starter',
          url: 'https://github.com/demo/unknown-list',
          status: 'unknown',
          expiresAt: null,
          source: 'offline',
        },
      ],
      awesomePrs: [
        {
          id: 'ai-boost#1063',
          kit: 'agent-harness-starter',
          listLabel: 'awesome-harness-engineering',
          number: 1063,
          url: 'https://github.com/ai-boost/awesome-harness-engineering/pull/1063',
          state: 'open',
          merged: false,
          comments: 0,
          reviewComments: 0,
          totalDiscussion: 0,
          updatedAt: '2027-01-02',
          mergedAt: null,
        },
        {
          id: 'biTQ-m#116',
          kit: 'agy-multi-session-kit',
          listLabel: 'awesome-antigravity-plugins',
          number: 116,
          url: 'https://github.com/biTQ-m/awesome-antigravity-plugins/pull/116',
          state: 'merged',
          merged: true,
          comments: 1,
          reviewComments: 0,
          totalDiscussion: 1,
          updatedAt: '2027-01-01',
          mergedAt: '2027-01-01',
        },
        {
          id: 'webpro#111',
          kit: 'ubuntu-dev-workstation-kit',
          listLabel: 'awesome-dotfiles',
          number: 111,
          url: 'https://github.com/webpro/awesome-dotfiles/pull/111',
          state: 'open',
          merged: false,
          comments: 2,
          reviewComments: 1,
          totalDiscussion: 3,
          updatedAt: '2026-12-30',
          mergedAt: null,
        },
        {
          id: 'slavakurilyak#1328',
          kit: 'agent-harness-starter',
          listLabel: 'awesome-ai-agents',
          number: 1328,
          url: 'https://github.com/slavakurilyak/awesome-ai-agents/pull/1328',
          state: 'closed',
          merged: false,
          comments: 2,
          reviewComments: 0,
          totalDiscussion: 2,
          updatedAt: '2026-12-28',
          mergedAt: null,
        },
      ],
    },
  });

  const run = await runDashboardInSandbox(fullEcoSnap);
  const badgeEl = run.elementsById.get('awesome-eco-badge');
  const watchHtml = run.elementsById.get('awesome-watch-list').innerHTML;
  const prsHtml = run.elementsById.get('awesome-prs-list').innerHTML;

  // Top badge highlights open watch list
  assert.ok(badgeEl.className.includes('green'));
  assert.ok(stripTags(badgeEl.innerHTML).includes('1 个榜单已开放投稿'));

  // Watch list: open state shows green badge + direct submit button
  const openWatchMatch = watchHtml.match(
    /<div class="awesome-watch-row is-open" data-watch-id="hesreallyhim\/awesome-claude-code" data-watch-status="open">([\s\S]*?)(?=<div class="awesome-watch-row|$)/
  );
  assert.ok(openWatchMatch, 'expected open watch row with is-open highlight');
  const openRowHtml = openWatchMatch[1];
  assert.ok(openRowHtml.includes('hesreallyhim/awesome-claude-code'));
  assert.ok(openRowHtml.includes('agent-harness-starter'));
  assert.ok(openRowHtml.includes('tag green') && openRowHtml.includes('已开放投稿'));
  assert.ok(
    openRowHtml.includes('href="https://github.com/hesreallyhim/awesome-claude-code/issues/new/choose"'),
    'open watch row must provide direct submit form button'
  );

  // Watch list: restricted with expiresAt displays CST expiry without submit button
  const restrictedExpMatch = watchHtml.match(
    /<div class="awesome-watch-row " data-watch-id="demo\/restricted-with-expiry" data-watch-status="restricted">([\s\S]*?)(?=<div class="awesome-watch-row|$)/
  );
  assert.ok(restrictedExpMatch, 'expected restricted-with-expiry watch row');
  const restrictedExpHtml = restrictedExpMatch[1];
  assert.ok(restrictedExpHtml.includes('协作者限流中'));
  assert.ok(restrictedExpHtml.includes('2027-01-07 08:20 CST'));
  assert.ok(!restrictedExpHtml.includes('一键提交投稿'), 'restricted watch row must not show submit button');

  // Watch list: restricted without expiresAt displays honest ongoing notice
  const restrictedNoExpMatch = watchHtml.match(
    /<div class="awesome-watch-row " data-watch-id="demo\/restricted-no-expiry" data-watch-status="restricted">([\s\S]*?)(?=<div class="awesome-watch-row|$)/
  );
  assert.ok(restrictedNoExpMatch, 'expected restricted-no-expiry watch row');
  assert.ok(restrictedNoExpMatch[1].includes('协作者限流中'));
  assert.ok(restrictedNoExpMatch[1].includes('持续巡检中'));
  assert.ok(!restrictedNoExpMatch[1].includes('Invalid Date'));

  // Watch list: unknown displays honest 待巡检 without fabricating open/restricted
  const unknownWatchMatch = watchHtml.match(
    /<div class="awesome-watch-row " data-watch-id="demo\/unknown-list" data-watch-status="unknown">([\s\S]*?)(?=<div class="awesome-watch-row|$)/
  );
  assert.ok(unknownWatchMatch, 'expected unknown watch row');
  assert.ok(unknownWatchMatch[1].includes('待巡检'));
  assert.ok(!unknownWatchMatch[1].includes('已开放投稿'));
  assert.ok(!unknownWatchMatch[1].includes('协作者限流中'));

  // PRs: verify all 4 status badges, ai-boost#1063 details, updated dates, and direct links
  const prCard = (id) => {
    const escId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = prsHtml.match(
      new RegExp(`<div class="awesome-pr-card" data-pr-id="${escId}" data-pr-status="([^"]+)">([\\s\\S]*?)(?=<div class="awesome-pr-card"|$)`)
    );
    assert.ok(m, `missing rendered PR card for ${id}`);
    return { status: m[1], html: m[2] };
  };

  const aiBoost = prCard('ai-boost#1063');
  assert.equal(aiBoost.status, 'pending');
  assert.ok(aiBoost.html.includes('awesome-harness-engineering'));
  assert.ok(aiBoost.html.includes('agent-harness-starter'));
  assert.ok(aiBoost.html.includes('待审'));
  assert.ok(aiBoost.html.includes('更新 2027-01-02'));
  assert.ok(aiBoost.html.includes('href="https://github.com/ai-boost/awesome-harness-engineering/pull/1063"'));

  const mergedPr = prCard('biTQ-m#116');
  assert.equal(mergedPr.status, 'merged');
  assert.ok(mergedPr.html.includes('awesome-antigravity-plugins'));
  assert.ok(mergedPr.html.includes('tag green') && mergedPr.html.includes('已合并'));
  assert.ok(mergedPr.html.includes('更新 2027-01-01'));

  const commentedPr = prCard('webpro#111');
  assert.equal(commentedPr.status, 'commented');
  assert.ok(commentedPr.html.includes('awesome-dotfiles'));
  assert.ok(commentedPr.html.includes('tag amber') && commentedPr.html.includes('有评论 (3)'));
  assert.ok(commentedPr.html.includes('更新 2026-12-30'));

  const closedPr = prCard('slavakurilyak#1328');
  assert.equal(closedPr.status, 'closed');
  assert.ok(closedPr.html.includes('awesome-ai-agents'));
  assert.ok(closedPr.html.includes('tag rose') && closedPr.html.includes('已关闭'));
  assert.ok(closedPr.html.includes('2 条讨论'));
  assert.ok(closedPr.html.includes('更新 2026-12-28'));

  // Zero internal field / engineering jargon leakage in visible text
  const visibleEcoText = `${stripTags(badgeEl.innerHTML)} ${stripTags(watchHtml)} ${stripTags(prsHtml)}`;
  for (const leak of [
    'awesomeWatchLists',
    'awesomePrs',
    'COLLABORATORS_ONLY',
    'NO_LIMIT',
    'interactionAbility',
    'graphql',
    'totalDiscussion',
    'expiresAt',
    'submitUrl',
    'data.json',
  ]) {
    assert.ok(!visibleEcoText.includes(leak), `internal key "${leak}" leaked into visible Awesome ecosystem UI`);
  }

  // 2. Empty / missing ecosystem snapshot -> honest 待巡检 and empty notice without fabricating items
  const emptyRun = await runDashboardInSandbox(createBaseSnapshot());
  assert.equal(emptyRun.elementsById.get('awesome-eco-badge').textContent, '待巡检');
  assert.ok(emptyRun.elementsById.get('awesome-watch-list').innerHTML.includes('data-awesome-watch-state="empty"'));
  assert.ok(emptyRun.elementsById.get('awesome-watch-list').innerHTML.includes('待巡检'));
  assert.ok(emptyRun.elementsById.get('awesome-prs-list').innerHTML.includes('data-awesome-prs-state="empty"'));
  assert.ok(!emptyRun.elementsById.get('awesome-watch-list').innerHTML.includes('hesreallyhim'));
  assert.ok(!emptyRun.elementsById.get('awesome-prs-list').innerHTML.includes('ai-boost#1063'));
});

test('stats dashboard security: escapes Awesome ecosystem XSS, enforces http/https URL allowlist, and blocks prototype pollution', async () => {
  // 1. Prototype-inherited ecosystem / awesomeWatchLists / awesomePrs must be ignored
  const protoEco = Object.create({
    awesomeWatchLists: [
      {
        id: 'proto/list',
        status: 'open',
        url: 'https://github.com/proto/list',
        submitUrl: 'https://github.com/proto/list/issues/new/choose',
      },
    ],
    awesomePrs: [
      {
        id: 'proto#1',
        listLabel: 'proto-list',
        state: 'merged',
        merged: true,
        url: 'https://github.com/proto/list/pull/1',
      },
    ],
  });
  const protoRun = await runDashboardInSandbox(createBaseSnapshot({ ecosystem: protoEco }));
  assert.equal(protoRun.elementsById.get('awesome-eco-badge').textContent, '待巡检');
  assert.ok(protoRun.elementsById.get('awesome-watch-list').innerHTML.includes('data-awesome-watch-state="empty"'));
  assert.ok(protoRun.elementsById.get('awesome-prs-list').innerHTML.includes('data-awesome-prs-state="empty"'));

  // 2. Malicious XSS payloads, non-http(s) URLs, invalid dates, and negative discussion counts
  const evilEcoSnap = createBaseSnapshot({
    ecosystem: {
      awesomeWatchLists: [
        {
          id: '<img src=x onerror=alert(1)>',
          owner: 'evil',
          repo: 'repo',
          kit: '"><script>alert(2)</script>',
          url: 'javascript:alert(3)',
          submitUrl: 'javascript:alert(4)',
          status: 'open',
          checkedAt: 'not-a-date',
        },
        {
          id: 'safe-http/list',
          kit: 'kit-a',
          url: 'http://example.com/list',
          submitUrl: 'data:text/html,<script>alert(5)</script>',
          status: 'restricted',
          expiresAt: 'invalid-expiry',
        },
      ],
      awesomePrs: [
        {
          id: 'evil#"><script>alert(6)</script>',
          listLabel: '<svg onload=alert(7)>',
          kit: '<b>kit</b>',
          url: 'javascript:alert(8)',
          state: 'open',
          merged: false,
          totalDiscussion: -9,
          updatedAt: 'not-a-valid-date',
        },
        {
          id: 'relative#2',
          listLabel: 'relative-list',
          kit: 'kit-b',
          url: '/relative/path/not-allowed',
          state: 'open',
          merged: false,
          comments: 1,
          reviewComments: 1,
          updatedAt: '2027-01-02T03:04:05Z',
        },
        {
          id: 'http-ok#3',
          listLabel: 'http-list',
          kit: 'kit-c',
          url: 'http://example.org/pull/3',
          state: 'open',
          merged: false,
          totalDiscussion: 0,
          updatedAt: '2027-01-01',
        },
      ],
    },
  });

  const evilRun = await runDashboardInSandbox(evilEcoSnap);
  const watchHtml = evilRun.elementsById.get('awesome-watch-list').innerHTML;
  const prsHtml = evilRun.elementsById.get('awesome-prs-list').innerHTML;

  // XSS must be strictly escaped
  assert.ok(!watchHtml.includes('<img '), 'raw <img> must be escaped in watch list');
  assert.ok(!watchHtml.includes('<script>'), 'raw <script> must be escaped in watch list');
  assert.ok(watchHtml.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(watchHtml.includes('&quot;&gt;&lt;script&gt;alert(2)&lt;/script&gt;'));

  assert.ok(!prsHtml.includes('<svg '), 'raw <svg> must be escaped in PR list');
  assert.ok(!prsHtml.includes('<script>'), 'raw <script> must be escaped in PR list');
  assert.ok(!prsHtml.includes('<b>kit</b>'), 'raw <b> must be escaped in PR list');
  assert.ok(prsHtml.includes('&lt;svg onload=alert(7)&gt;'));

  // Non-http(s) URLs must be blocked; explicit unsafe submitUrl must NOT fall back to owner/repo submit button
  assert.ok(!watchHtml.includes('href="javascript:'), 'javascript: URL must not render in watch list');
  assert.ok(!watchHtml.includes('href="data:'), 'data: URL must not render in watch list');
  assert.ok(!watchHtml.includes('一键提交投稿'), 'malicious submitUrl must suppress submit button instead of falling back');
  assert.ok(watchHtml.includes('href="http://example.com/list"'), 'valid http:// URL should be allowed');

  assert.ok(!prsHtml.includes('href="javascript:'), 'javascript: URL must not render in PR list');
  assert.ok(!prsHtml.includes('href="/relative/'), 'relative URL must not be allowed in external PR link');
  assert.ok(prsHtml.includes('href="http://example.org/pull/3"'), 'valid http:// PR URL should be allowed');

  // Invalid dates and negative counts degrade cleanly without NaN / Invalid Date
  assert.ok(!watchHtml.includes('Invalid Date') && !watchHtml.includes('NaN'));
  assert.ok(!prsHtml.includes('Invalid Date') && !prsHtml.includes('NaN'));
  assert.ok(prsHtml.includes('更新日期 --'), 'invalid PR updatedAt must degrade to --');
  assert.ok(prsHtml.includes('更新 2027-01-02'), 'ISO updatedAt should normalize to YYYY-MM-DD');
  assert.ok(prsHtml.includes('有评论 (2)'), 'comments + reviewComments fallback should sum to 2');
});
