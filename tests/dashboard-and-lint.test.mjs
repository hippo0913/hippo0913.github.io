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
  humanizeGa4Page,
  parseIthomeArticlesHtml,
} from '../tools/lib/dashboard-fetchers.mjs';
import { lintZhPost } from '../tools/lint-content.mjs';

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
