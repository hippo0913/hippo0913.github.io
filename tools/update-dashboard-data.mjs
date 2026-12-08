#!/usr/bin/env node
'use strict';

/**
 * Aggregate real multi-channel blog analytics into source/stats/data.json
 * for the human-readable dashboard at https://hippo0913.com/stats/.
 *
 * Data sources:
 * - Local queue & indexing logs: republish/publish-queue.json, republish/automation/logs/indexing-*.log
 * - Public APIs (no secrets required): Dev.to, Qiita, Zenn
 * - Captured analytics snapshot (GSC, GA4, Zhihu, Juejin, CNBlogs): tools/analytics-snapshot.json
 *
 * Usage:
 *   node tools/update-dashboard-data.mjs
 *   node tools/update-dashboard-data.mjs --offline
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const QUEUE_PATH = path.join(REPO_ROOT, 'republish', 'publish-queue.json');
const SNAPSHOT_PATH = path.join(REPO_ROOT, 'tools', 'analytics-snapshot.json');
const LOGS_DIR = path.join(REPO_ROOT, 'republish', 'automation', 'logs');
const OUT_PATH = path.join(REPO_ROOT, 'source', 'stats', 'data.json');

const SERIES_LABELS = {
  'antigravity': 'Antigravity 实战',
  'antigravity-advanced': 'AGY 进阶工程',
  'claude-code': 'Claude Code 入门',
  'claude-code-advanced': 'Claude Code 进阶',
  'claude-code-official': 'Claude 官方精读',
  'ubuntu-gnome': 'Ubuntu 工作站',
  'linux-tools': 'Linux 工具',
  'ai-tools': 'AI 工具与架构',
};

const LOCALE_META = [
  { code: 'zh-CN', label: '简体中文', prefix: '/' },
  { code: 'en', label: 'English', prefix: '/en/' },
  { code: 'ja', label: '日本語', prefix: '/ja/' },
  { code: 'ko', label: '한국어', prefix: '/ko/' },
  { code: 'zh-TW', label: '繁體中文', prefix: '/zh-tw/' },
  { code: 'es', label: 'Español', prefix: '/es/' },
  { code: 'fr', label: 'Français', prefix: '/fr/' },
];

function detectLocale(urlOrPath) {
  const p = String(urlOrPath || '').replace(/^https?:\/\/[^/]+/, '');
  for (const loc of LOCALE_META) {
    if (loc.code !== 'zh-CN' && (p === loc.prefix.slice(0, -1) || p.startsWith(loc.prefix))) {
      return loc.code;
    }
  }
  return 'zh-CN';
}

function extractSlugFromUrl(urlOrPath) {
  const p = String(urlOrPath || '')
    .replace(/^https?:\/\/[^/]+/, '')
    .replace(/^\/(?:en|ja|ko|zh-tw|es|fr)\//, '/')
    .replace(/\/+$/, '');
  const m = p.match(/^\/\d{4}\/\d{2}\/\d{2}\/(?:[^/]+\/)*([^/]+)$/);
  return m ? m[1] : null;
}

function seriesLabel(seriesKey, sourcePath) {
  if (seriesKey && SERIES_LABELS[seriesKey]) return SERIES_LABELS[seriesKey];
  if (String(sourcePath || '').includes('official-docs/')) return 'Claude 官方精读';
  if (String(sourcePath || '').includes('ubuntu-gnome/')) return 'Ubuntu 工作站';
  if (String(sourcePath || '').includes('antigravity/')) return 'Antigravity 实战';
  if (String(sourcePath || '').includes('ai-tools/')) return 'AI 工具与架构';
  return '技术专栏';
}

async function fetchJsonSafe(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, {
      headers: { 'User-Agent': 'hippo0913-dashboard/1.0' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  }
}

function readLatestIndexingLog() {
  if (!fs.existsSync(LOGS_DIR)) return null;
  const files = fs.readdirSync(LOGS_DIR)
    .filter(f => /^indexing-\d{4}-\d{2}-\d{2}\.log$/.test(f))
    .sort();
  if (!files.length) return null;
  const latest = files[files.length - 1];
  const txt = fs.readFileSync(path.join(LOGS_DIR, latest), 'utf8');
  const gscM = txt.match(/已编入索引[^0-9]*?(\d+)\s*页/);
  const bingHomeOk = /Indexed successfully/i.test(txt);
  const bingSiteM = txt.match(/Site Explorer[^0-9]*?Indexed URLs[^0-9]*?(\d+)\s*页/);
  return {
    logFile: latest,
    gscIndexed: gscM ? Number(gscM[1]) : null,
    bingHomepageIndexed: bingHomeOk,
    bingSiteExplorerIndexed: bingSiteM ? Number(bingSiteM[1]) : 0,
  };
}

function buildOpportunityAdvice(page) {
  const pos = Number(page.position || 0);
  if (pos > 0 && pos <= 10) {
    return `已进第 1 页（平均第 ${pos.toFixed(1)} 位）但暂无点击，优先打磨标题吸引力与前 80 字摘要`;
  }
  if (pos > 10 && pos <= 20) {
    return `排在第 2 页边缘（第 ${pos.toFixed(1)} 位），补强首屏直答、FAQ 问答与站内互链冲刺首页`;
  }
  return `已有 ${page.impressions} 次曝光但排名偏后（第 ${pos.toFixed(1)} 位），适合补充高频长尾词与实操案例`;
}

async function main() {
  const offline = process.argv.includes('--offline');
  const queueObj = JSON.parse(fs.readFileSync(QUEUE_PATH, 'utf8'));
  const queueItems = Array.isArray(queueObj) ? queueObj : (queueObj.items || []);
  const snapshot = fs.existsSync(SNAPSHOT_PATH)
    ? JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'))
    : {};
  const idxLog = readLatestIndexingLog();

  // Fetch live public stats from Dev.to / Qiita / Zenn when online
  let devtoLive = [];
  let qiitaLive = [];
  let zennLive = [];
  if (!offline) {
    const [d, q, z] = await Promise.all([
      fetchJsonSafe('https://dev.to/api/articles?username=hippo0913&per_page=100'),
      fetchJsonSafe('https://qiita.com/api/v2/users/ohe009528/items?per_page=100'),
      fetchJsonSafe('https://zenn.dev/api/articles?username=hippo0913&order=latest&count=100'),
    ]);
    if (Array.isArray(d)) {
      devtoLive = d.map(a => ({
        title: a.title,
        url: a.url,
        publishedAt: (a.published_at || '').slice(0, 10),
        likes: Number(a.public_reactions_count || 0),
        comments: Number(a.comments_count || 0),
        views: 0,
      }));
    }
    if (Array.isArray(q)) {
      qiitaLive = q.map(a => ({
        title: a.title,
        url: a.url,
        publishedAt: (a.created_at || '').slice(0, 10),
        likes: Number(a.likes_count || 0),
        collects: Number(a.stocks_count || 0),
        comments: Number(a.comments_count || 0),
        views: 0,
      }));
    }
    if (z && Array.isArray(z.articles)) {
      zennLive = z.articles.map(a => ({
        title: a.title,
        url: `https://zenn.dev${a.path}`,
        publishedAt: (a.published_at || '').slice(0, 10),
        likes: Number(a.liked_count || 0),
        collects: Number(a.bookmarked_count || 0),
        comments: Number(a.comments_count || 0),
        views: 0,
      }));
    }
  }

  // Build article index keyed by slug
  const articleMap = new Map();
  for (const item of queueItems) {
    articleMap.set(item.slug, {
      slug: item.slug,
      title: item.title,
      series: seriesLabel(item.series, item.source),
      blogUrl: item.canonical_url,
      status: item.status,
      publishedAt: item.published_at || '',
      zhihu: { views: 0, likes: 0, collects: 0, comments: 0, url: item.zhihu_url || '' },
      juejin: { impressions: 0, views: 0, likes: 0, collects: 0, comments: 0, url: item.juejin_url || '' },
      ga4: { views: 0, users: 0, avgDuration: '' },
      gsc: { impressions: 0, clicks: 0, bestPosition: null, locales: [] },
    });
  }

  // Merge Zhihu stats
  for (const z of (snapshot.zhihu || [])) {
    const rec = articleMap.get(z.slug);
    if (!rec) continue;
    rec.zhihu = {
      views: Number(z.views || 0),
      likes: Number(z.likes || 0),
      collects: Number(z.collects || 0),
      comments: Number(z.comments || 0),
      url: z.url || rec.zhihu.url,
    };
  }

  // Merge Juejin stats
  for (const j of (snapshot.juejin || [])) {
    const rec = articleMap.get(j.slug);
    if (!rec) continue;
    rec.juejin = {
      impressions: Number(j.impressions || 0),
      views: Number(j.views || 0),
      likes: Number(j.likes || 0),
      collects: Number(j.collects || 0),
      comments: Number(j.comments || 0),
      url: j.url || rec.juejin.url,
    };
  }

  // Merge GA4 page views
  for (const p of (snapshot.ga4?.pages || [])) {
    const slug = extractSlugFromUrl(p.path);
    if (slug && articleMap.has(slug)) {
      const rec = articleMap.get(slug);
      rec.ga4.views += Number(p.views || 0);
      rec.ga4.users += Number(p.users || 0);
      if (p.avgDuration && p.avgDuration !== '0秒' && !rec.ga4.avgDuration) {
        rec.ga4.avgDuration = p.avgDuration;
      }
    }
  }

  // Merge GSC pages + compute 7-locale GSC rollup
  const localeRollup = new Map();
  for (const loc of LOCALE_META) {
    localeRollup.set(loc.code, {
      code: loc.code,
      label: loc.label,
      pages: 0,
      impressions: 0,
      clicks: 0,
      weightedPos: 0,
    });
  }

  const opportunities = [];
  for (const p of (snapshot.gsc?.pages || [])) {
    const loc = detectLocale(p.url);
    const bucket = localeRollup.get(loc);
    if (bucket) {
      bucket.pages += 1;
      bucket.impressions += Number(p.impressions || 0);
      bucket.clicks += Number(p.clicks || 0);
      bucket.weightedPos += Number(p.position || 0) * Math.max(1, Number(p.impressions || 1));
    }

    const slug = extractSlugFromUrl(p.url);
    if (slug && articleMap.has(slug)) {
      const rec = articleMap.get(slug);
      rec.gsc.impressions += Number(p.impressions || 0);
      rec.gsc.clicks += Number(p.clicks || 0);
      if (p.position > 0 && (rec.gsc.bestPosition === null || p.position < rec.gsc.bestPosition)) {
        rec.gsc.bestPosition = Number(p.position);
      }
      if (!rec.gsc.locales.includes(loc)) rec.gsc.locales.push(loc);
    }

    if (p.impressions >= 4 && p.clicks === 0 && slug) {
      const rec = articleMap.get(slug);
      opportunities.push({
        slug,
        title: rec ? rec.title : slug,
        locale: loc,
        url: p.url,
        impressions: p.impressions,
        position: p.position,
        advice: buildOpportunityAdvice(p),
      });
    }
  }

  opportunities.sort((a, b) => b.impressions - a.impressions || a.position - b.position);

  const localesSummary = Array.from(localeRollup.values())
    .map(b => ({
      code: b.code,
      label: b.label,
      pages: b.pages,
      impressions: b.impressions,
      clicks: b.clicks,
      avgPosition: b.impressions > 0 ? Number((b.weightedPos / b.impressions).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.impressions - a.impressions);

  // Compute totals per article
  const articles = Array.from(articleMap.values()).map(rec => {
    const totalViews = rec.zhihu.views + rec.juejin.views + rec.ga4.views;
    const totalInteractions =
      rec.zhihu.likes + rec.zhihu.collects + rec.zhihu.comments +
      rec.juejin.likes + rec.juejin.collects + rec.juejin.comments;
    const totalImpressions = rec.juejin.impressions + rec.gsc.impressions;
    return {
      ...rec,
      totalViews,
      totalInteractions,
      totalImpressions,
    };
  });

  // Only keep articles that have any activity (views/impressions/interactions) for ranking table
  const rankedArticles = articles
    .filter(a => a.totalViews > 0 || a.totalImpressions > 0 || a.totalInteractions > 0)
    .sort((a, b) => b.totalViews - a.totalViews || b.totalImpressions - a.totalImpressions);

  const zhihuViews = (snapshot.zhihu || []).reduce((s, x) => s + Number(x.views || 0), 0);
  const zhihuLikes = (snapshot.zhihu || []).reduce((s, x) => s + Number(x.likes || 0), 0);
  const zhihuCollects = (snapshot.zhihu || []).reduce((s, x) => s + Number(x.collects || 0), 0);
  const zhihuComments = (snapshot.zhihu || []).reduce((s, x) => s + Number(x.comments || 0), 0);

  const juejinImpressions = (snapshot.juejin || []).reduce((s, x) => s + Number(x.impressions || 0), 0);
  const juejinViews = (snapshot.juejin || []).reduce((s, x) => s + Number(x.views || 0), 0);
  const juejinLikes = (snapshot.juejin || []).reduce((s, x) => s + Number(x.likes || 0), 0);
  const juejinCollects = (snapshot.juejin || []).reduce((s, x) => s + Number(x.collects || 0), 0);
  const juejinComments = (snapshot.juejin || []).reduce((s, x) => s + Number(x.comments || 0), 0);

  const cnblogsList = snapshot.cnblogs || [];
  const cnblogsViews = cnblogsList.reduce((s, x) => s + Number(x.views || 0), 0);
  const cnblogsLikes = cnblogsList.reduce((s, x) => s + Number(x.likes || 0), 0);

  const devtoLikes = devtoLive.reduce((s, x) => s + x.likes, 0);
  const qiitaLikes = qiitaLive.reduce((s, x) => s + x.likes, 0);
  const qiitaCollects = qiitaLive.reduce((s, x) => s + (x.collects || 0), 0);
  const zennLikes = zennLive.reduce((s, x) => s + x.likes, 0);
  const zennCollects = zennLive.reduce((s, x) => s + (x.collects || 0), 0);

  const ga4Views = Number(snapshot.ga4?.pageViews || 0);
  const gscImpressions = Number(snapshot.gsc?.totalImpressions || 0);
  const gscClicks = Number(snapshot.gsc?.totalClicks || 0);
  const gscIndexed = idxLog?.gscIndexed ?? snapshot.gsc?.indexedPages ?? 559;

  const totalPosts = queueItems.length;
  const zhihuDone = queueItems.filter(i => i.status === 'done').length;

  const platforms = [
    {
      id: 'zhihu',
      name: '知乎专栏',
      lang: '中文',
      published: zhihuDone,
      total: totalPosts,
      views: zhihuViews,
      impressions: null,
      likes: zhihuLikes,
      collects: zhihuCollects,
      comments: zhihuComments,
      schedule: '每日 4 篇（09:30 / 12:30 / 15:30 / 18:30）',
      latestTitle: (snapshot.zhihu || [])[0]?.title || '',
      latestUrl: (snapshot.zhihu || [])[0]?.url || '',
      highlight: '深度收藏最高（单篇最高 775 阅读 / 18 收藏）',
    },
    {
      id: 'juejin',
      name: '掘金社区',
      lang: '中文',
      published: zhihuDone,
      total: totalPosts,
      views: juejinViews,
      impressions: juejinImpressions,
      likes: juejinLikes,
      collects: juejinCollects,
      comments: juejinComments,
      schedule: '每日 4 篇（与知乎同批发布）',
      latestTitle: (snapshot.juejin || [])[0]?.title || '',
      latestUrl: (snapshot.juejin || [])[0]?.url || '',
      highlight: '推荐曝光最高（2.68 万次），且已开始向主站引流',
    },
    {
      id: 'devto',
      name: 'Dev.to',
      lang: 'English',
      published: devtoLive.length,
      total: totalPosts,
      views: 0,
      impressions: null,
      likes: devtoLikes,
      collects: 0,
      comments: devtoLive.reduce((s, x) => s + x.comments, 0),
      schedule: '每日 1 篇自动同步（UTC 02:30）',
      latestTitle: devtoLive[0]?.title || '',
      latestUrl: devtoLive[0]?.url || 'https://dev.to/hippo0913',
      highlight: '冷启动第 2 天，英文旗舰文已置顶队列',
    },
    {
      id: 'qiita',
      name: 'Qiita',
      lang: '日本語',
      published: qiitaLive.length,
      total: totalPosts,
      views: 0,
      impressions: null,
      likes: qiitaLikes,
      collects: qiitaCollects,
      comments: qiitaLive.reduce((s, x) => s + x.comments, 0),
      schedule: '每日 1 篇自动同步（UTC 03:30）',
      latestTitle: qiitaLive[0]?.title || '',
      latestUrl: qiitaLive[0]?.url || 'https://qiita.com/ohe009528',
      highlight: '日文技术圈同步中，已开始积累外链',
    },
    {
      id: 'zenn',
      name: 'Zenn',
      lang: '日本語',
      published: zennLive.length,
      total: totalPosts,
      views: 0,
      impressions: null,
      likes: zennLikes,
      collects: zennCollects,
      comments: zennLive.reduce((s, x) => s + x.comments, 0),
      schedule: '每日 1 篇自动同步（Git 分支联动）',
      latestTitle: zennLive[0]?.title || '',
      latestUrl: zennLive[0]?.url || 'https://zenn.dev/hippo0913',
      highlight: '日文深度阅读平台，与主站日文版双向联动',
    },
    {
      id: 'cnblogs',
      name: '博客园',
      lang: '中文',
      published: cnblogsList.length,
      total: totalPosts,
      views: cnblogsViews,
      impressions: null,
      likes: cnblogsLikes,
      collects: 0,
      comments: 0,
      schedule: '每日 1 篇自动同步（UTC 02:00）',
      latestTitle: cnblogsList[0]?.title || '',
      latestUrl: cnblogsList[0]?.url || 'https://www.cnblogs.com/hippo0913/',
      highlight: '中文百度/必应高权重入口，刚完成首篇上线',
    },
  ];

  const totalPublishedAcrossPlatforms = platforms.reduce((s, p) => s + p.published, 0);
  const totalAllViews = ga4Views + zhihuViews + juejinViews + cnblogsViews;
  const totalAllImpressions = gscImpressions + juejinImpressions;
  const totalAllInteractions =
    zhihuLikes + zhihuCollects + zhihuComments +
    juejinLikes + juejinCollects + juejinComments +
    devtoLikes + qiitaLikes + qiitaCollects + zennLikes + zennCollects + cnblogsLikes;

  // Dynamic plain-Chinese takeaways based on real numbers
  const topByTotal = rankedArticles[0];
  const topJuejin = [...rankedArticles].sort((a, b) => b.juejin.views - a.juejin.views)[0];
  const topGsc = opportunities[0];
  const insights = [
    topByTotal
      ? `全网阅读冠军是《${topByTotal.title}》，累计 ${topByTotal.totalViews} 次阅读（知乎 ${topByTotal.zhihu.views} 读 / ${topByTotal.zhihu.collects} 收藏），说明“零侵入工程改造”题材在中文社区极受欢迎。`
      : null,
    topJuejin
      ? `掘金渠道最吃香的是 Antigravity 硬核实战篇：《${topJuejin.title}》单篇拿到 ${topJuejin.juejin.impressions.toLocaleString()} 次推荐曝光、${topJuejin.juejin.views} 次阅读，且掘金（link.juejin.cn）已率先向主站导流。`
      : null,
    `Google 新站上线 7 天已收录 ${gscIndexed} 页，近 7 天累计 ${gscImpressions} 次曝光、${gscClicks} 次点击（覆盖 ${(snapshot.gsc?.countries || []).length} 个国家/地区），7 语种策略已经起势。`,
    topGsc
      ? `最值得立刻优化的页面是《${topGsc.title}》（${topGsc.locale}）：已有 ${topGsc.impressions} 次 Google 曝光、平均排名第 ${topGsc.position} 位但点击为 0，改写标题与首段摘要最容易见效。`
      : null,
  ].filter(Boolean);

  const nowCst = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date()) + ' CST';

  const output = {
    updatedAt: nowCst,
    periodLabel: snapshot.periodLabel || '近 28 天',
    overview: {
      basePosts: totalPosts,
      localizedPages: totalPosts * 7,
      totalViews: totalAllViews,
      breakdownViews: {
        blog: ga4Views,
        zhihu: zhihuViews,
        juejin: juejinViews,
        cnblogs: cnblogsViews,
      },
      totalImpressions: totalAllImpressions,
      breakdownImpressions: {
        gsc: gscImpressions,
        juejin: juejinImpressions,
      },
      totalInteractions: totalAllInteractions,
      breakdownInteractions: {
        likes: zhihuLikes + juejinLikes + devtoLikes + qiitaLikes + zennLikes + cnblogsLikes,
        collects: zhihuCollects + juejinCollects + qiitaCollects + zennCollects,
        comments: zhihuComments + juejinComments,
      },
      gscIndexed,
      gscClicks,
      gscAvgCtr: Number(snapshot.gsc?.avgCtr || 0),
      gscAvgPosition: Number(snapshot.gsc?.avgPosition || 0),
      bingHomepageIndexed: idxLog?.bingHomepageIndexed ?? Boolean(snapshot.bing?.homepageIndexed),
      bingSiteExplorerIndexed: idxLog?.bingSiteExplorerIndexed ?? Number(snapshot.bing?.siteExplorerIndexed || 0),
      totalPublishedAcrossPlatforms,
      activeUsers: Number(snapshot.ga4?.activeUsers || 0),
      sessions: Number(snapshot.ga4?.sessions || 0),
    },
    insights,
    ga4: {
      period: snapshot.ga4?.period || '',
      sources: snapshot.ga4?.sources || [],
      pages: snapshot.ga4?.pages || [],
    },
    gsc: {
      period: snapshot.gsc?.period || '',
      dates: snapshot.gsc?.dates || [],
      locales: localesSummary,
      devices: snapshot.gsc?.devices || [],
      countries: (snapshot.gsc?.countries || []).slice(0, 15),
      queries: (snapshot.gsc?.queries || []).slice(0, 30),
      opportunities: opportunities.slice(0, 12),
    },
    platforms,
    articles: rankedArticles.slice(0, 35),
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`[stats] Generated ${path.relative(REPO_ROOT, OUT_PATH)} — views=${totalAllViews}, impressions=${totalAllImpressions}, interactions=${totalAllInteractions}, rankedArticles=${output.articles.length}, platformsSynced=${totalPublishedAcrossPlatforms}`);
}

main().catch(err => {
  console.error('[stats] Error:', err);
  process.exit(1);
});
