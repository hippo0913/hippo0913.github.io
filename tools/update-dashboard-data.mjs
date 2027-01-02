#!/usr/bin/env node
'use strict';

/**
 * Aggregate real multi-channel blog analytics into source/stats/data.json
 * and append daily snapshots to tools/analytics-history.json for WoW/daily deltas.
 *
 * Data sources:
 * - Local queue & indexing logs: republish/publish-queue.json, republish/automation/logs/indexing-*.log
 * - Public APIs (no secrets required): Dev.to, Qiita, Zenn
 * - Captured analytics snapshot (GSC, GA4, Zhihu, Juejin, CNBlogs): tools/analytics-snapshot.json
 *
 * Usage:
 *   node tools/update-dashboard-data.mjs
 *   node tools/update-dashboard-data.mjs --offline
 *   node tools/update-dashboard-data.mjs --no-history
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  LOCALE_META,
  SERIES_PILLARS,
  SITE_ORIGIN,
} from './lib/locales.mjs';
import { loadSecretFromEnvOrFile } from './lib/post-adapter.mjs';
import {
  DEFAULT_FRESHNESS_SNAPSHOT_REL_PATH,
  DEFAULT_STALE_DAYS,
  loadLinkCheckSnapshot,
  parsePostDate,
  parsePostMarkdown,
  scanPostsDirectory,
  walkMarkdownSafe,
} from './lib/content-freshness.mjs';
import {
  deriveCanonicalUrl,
  generateSocialSnippets,
  normalizePostRelPath,
} from './lib/social-snippets.mjs';
import {
  buildDeltaBlock,
  buildOpportunityAdvice,
  classifyGa4Source,
  detectLocale,
  extractSlugFromUrl,
  fetchAwesomePrsStatus,
  fetchAwesomeWatchListsStatus,
  fetchGithubReposStats,
  fetchHabrRssSafe,
  fetchIthomePublicSafe,
  fetchPaginatedJsonArraySafe,
  fetchVelogPostsSafe,
  fetchZennArticlesSafe,
  humanizeGa4Page,
  localeShortLabel,
  mergeGa4Channels,
  normalizeGa4Events,
  pillarIdForSeries,
  seriesLabel,
} from './lib/dashboard-fetchers.mjs';

export { loadLinkCheckSnapshot, mergeGa4Channels, normalizeGa4Events };

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const QUEUE_PATH = path.join(REPO_ROOT, 'republish', 'publish-queue.json');
const VELOG_QUEUE_PATH = path.join(REPO_ROOT, 'republish', 'velog-queue.json');
const DEFAULT_VELOG_PROFILE_URL = 'https://velog.io/@hippo0913/posts';
const ITHOME_QUEUE_PATH = path.join(REPO_ROOT, 'republish', 'ithome-queue.json');
const DEFAULT_ITHOME_PROFILE_URL = 'https://ithelp.ithome.com.tw/users/20185431/articles';
const SNAPSHOT_PATH = path.join(REPO_ROOT, 'tools', 'analytics-snapshot.json');
const FRESHNESS_SNAPSHOT_PATH = path.join(REPO_ROOT, DEFAULT_FRESHNESS_SNAPSHOT_REL_PATH);
const HISTORY_PATH = path.join(REPO_ROOT, 'tools', 'analytics-history.json');
const LOGS_DIR = path.join(REPO_ROOT, 'republish', 'automation', 'logs');
const POSTS_DIR = path.join(REPO_ROOT, 'source', '_posts');
const OUT_PATH = path.join(REPO_ROOT, 'source', 'stats', 'data.json');
export const CONTENT_HEALTH_TOP_LIMIT = 15;
export const SOCIAL_SNIPPETS_LIMIT = 8;

function readLatestIndexingLog() {
  if (!fs.existsSync(LOGS_DIR)) return null;
  const files = fs.readdirSync(LOGS_DIR)
    .filter(f => /^indexing-\d{4}-\d{2}-\d{2}\.log$/.test(f))
    .sort();
  if (!files.length) return null;
  const latest = files[files.length - 1];
  const txt = fs.readFileSync(path.join(LOGS_DIR, latest), 'utf8');
  const gscM = txt.match(/已编入索引[^0-9]*?(\d+)\s*页/);
  const bingHomeOk = /Indexed successfully|已成功编入索引|Bing Webmaster Tools\s*\|\s*已收录/i.test(txt) ? true : null;
  const bingSiteM = txt.match(/Indexed URLs[：:\s]*(\d+)/i) || txt.match(/Site Explorer[^0-9]*?(\d+)\s*页/);
  return {
    logFile: latest,
    gscIndexed: gscM ? Number(gscM[1]) : null,
    bingHomepageIndexed: bingHomeOk,
    bingSiteExplorerIndexed: bingSiteM ? Number(bingSiteM[1]) : null,
  };
}

function updateHistory(todayRec, skipWrite) {
  let history = [];
  if (fs.existsSync(HISTORY_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));
      if (Array.isArray(parsed)) history = parsed;
    } catch (_) {
      history = [];
    }
  }
  const idx = history.findIndex(r => r.date === todayRec.date);
  if (idx >= 0) {
    history[idx] = todayRec;
  } else {
    history.push(todayRec);
  }
  history.sort((a, b) => a.date.localeCompare(b.date));
  if (history.length > 90) {
    history = history.slice(history.length - 90);
  }
  if (!skipWrite) {
    fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2) + '\n', 'utf8');
  }
  return history;
}

function inferSeriesFromPostPath(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  if (norm.includes('harness-engineering/')) return 'harness-engineering';
  if (norm.includes('ubuntu-gnome/')) return 'ubuntu-gnome';
  if (norm.includes('official-docs/')) return 'claude-code-official';
  if (norm.includes('antigravity/')) {
    const base = path.basename(norm, '.md');
    if (base.startsWith('antigravity-advanced') || /^adv-/.test(base) || /^(16|17|18|19|20|21)-/.test(base)) {
      return 'antigravity-advanced';
    }
    return 'antigravity';
  }
  if (norm.includes('ai-tools/')) return 'ai-tools';
  if (norm.includes('linux-tools/')) return 'linux-tools';
  return 'claude-code';
}

function loadQueueItems(prevOutput, snapshot) {
  if (fs.existsSync(QUEUE_PATH)) {
    const queueObj = JSON.parse(fs.readFileSync(QUEUE_PATH, 'utf8'));
    return {
      items: Array.isArray(queueObj) ? queueObj : (queueObj.items || []),
      fromQueueFile: true,
    };
  }

  // Cloud CI fallback (republish/ is gitignored): synthesize index from source/_posts + prior snapshot/data.json
  const postsRoot = path.join(REPO_ROOT, 'source', '_posts');
  const prevArticlesBySlug = new Map(((prevOutput && prevOutput.articles) || []).map(a => [a.slug, a]));
  const zhihuBySlug = new Map(((snapshot && snapshot.zhihu) || []).map(z => [z.slug, z]));
  const juejinBySlug = new Map(((snapshot && snapshot.juejin) || []).map(j => [j.slug, j]));
  const items = [];

  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        const relFromPosts = path.relative(postsRoot, full).replace(/\\/g, '/');
        const slug = entry.name.replace(/\.md$/, '');
        const raw = fs.readFileSync(full, 'utf8');
        const fmM = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
        const fm = fmM ? fmM[1] : '';
        const titleM = fm.match(/^title:\s*(.+)$/m);
        const dateM = fm.match(/^date:\s*(\d{4})-(\d{2})-(\d{2})/m);
        const seriesM = fm.match(/^series:\s*(.+)$/m);
        const fmSeries = seriesM ? seriesM[1].trim().replace(/^(['"])(.*)\1$/, '$2') : '';
        let title = titleM ? titleM[1].trim().replace(/^(['"])(.*)\1$/, '$2') : slug;
        const prev = prevArticlesBySlug.get(slug);
        if (prev?.title) title = prev.title;
        const canonicalUrl = prev?.blogUrl || (dateM
          ? `https://hippo0913.com/${dateM[1]}/${dateM[2]}/${dateM[3]}/${relFromPosts.replace(/\.md$/, '')}/`
          : `https://hippo0913.com/${relFromPosts.replace(/\.md$/, '')}/`);
        const zh = zhihuBySlug.get(slug);
        const jj = juejinBySlug.get(slug);
        const zhUrl = zh?.url || prev?.zhihu?.url || '';
        const jjUrl = jj?.url || prev?.juejin?.url || '';
        items.push({
          source: `source/_posts/${relFromPosts}`,
          slug,
          title,
          series: fmSeries || inferSeriesFromPostPath(relFromPosts),
          canonical_url: canonicalUrl,
          status: (prev?.status === 'done' || zhUrl || jjUrl) ? 'done' : 'pending',
          published_at: prev?.publishedAt || '',
          zhihu_url: zhUrl || null,
          juejin_url: jjUrl || null,
        });
      }
    }
  }
  walk(postsRoot);
  return { items, fromQueueFile: false };
}

function parseGscPeriod(period) {
  const m = String(period || '').match(/(\d{4}-\d{2}-\d{2})\s*[~～至]\s*(\d{4}-\d{2}-\d{2})/);
  if (!m) return { startDate: null, endDate: null };
  return { startDate: m[1], endDate: m[2] };
}

function iterateUtcDateRange(startDate, endDate) {
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs > endMs) {
    return [];
  }
  const dayMs = 86400 * 1000;
  const spanDays = Math.round((endMs - startMs) / dayMs);
  if (spanDays > 366) return [];
  const days = [];
  for (let i = 0; i <= spanDays; i++) {
    days.push(new Date(startMs + i * dayMs).toISOString().slice(0, 10));
  }
  return days;
}

export function detectGscAnomaly(dates, options = {}) {
  if (!Array.isArray(dates) || dates.length === 0) return null;

  const byDate = new Map();
  for (const row of dates) {
    const date = String(row?.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const impressions = Number(row?.impressions);
    if (!Number.isFinite(impressions) || impressions < 0) continue;
    const clicksRaw = Number(row?.clicks || 0);
    byDate.set(date, {
      date,
      impressions,
      clicks: Number.isFinite(clicksRaw) && clicksRaw >= 0 ? clicksRaw : 0,
    });
  }

  const rawSorted = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  if (rawSorted.length === 0) return null;

  const parsedPeriod = parseGscPeriod(options.period);
  const endDateOpt = /^\d{4}-\d{2}-\d{2}$/.test(String(options.endDate || ''))
    ? String(options.endDate)
    : parsedPeriod.endDate;

  const minDate = rawSorted[0].date;
  const maxDate = rawSorted[rawSorted.length - 1].date;
  const rangeEnd = endDateOpt && endDateOpt > maxDate ? endDateOpt : maxDate;

  let sorted = rawSorted;
  const calendarDays = iterateUtcDateRange(minDate, rangeEnd);
  if (calendarDays.length > 0) {
    sorted = calendarDays.map(date => byDate.get(date) || { date, impressions: 0, clicks: 0 });
  }

  if (sorted.length < 4) return null;

  const recentWindow = sorted.slice(-3);
  const priorAll = sorted.slice(0, -3);
  const baselineWindow = priorAll.slice(-14);

  const recentTotal = recentWindow.reduce((sum, d) => sum + d.impressions, 0);
  const baselineTotal = baselineWindow.reduce((sum, d) => sum + d.impressions, 0);
  const priorTotal = priorAll.reduce((sum, d) => sum + d.impressions, 0);

  const recentAvgRaw = recentTotal / recentWindow.length;
  const baselineAvgRaw = baselineTotal / baselineWindow.length;
  const dropPctRaw = baselineAvgRaw > 0
    ? ((baselineAvgRaw - recentAvgRaw) / baselineAvgRaw) * 100
    : null;

  const sharpDrop = baselineAvgRaw >= 20 - 1e-9 && dropPctRaw !== null && dropPctRaw >= 70 - 1e-9;
  const lowStreak = recentWindow.every(d => d.impressions <= 5) && priorTotal > 0;

  if (!sharpDrop && !lowStreak) return null;

  const recentAvgImpressions = Number(recentAvgRaw.toFixed(1));
  const baselineAvgImpressions = Number(baselineAvgRaw.toFixed(1));
  const dropPct = dropPctRaw !== null ? Number(dropPctRaw.toFixed(1)) : null;
  const recentRange = `${recentWindow[0].date} ~ ${recentWindow[recentWindow.length - 1].date}`;
  const baselineRange = `${baselineWindow[0].date} ~ ${baselineWindow[baselineWindow.length - 1].date}`;
  const recentRangeZh = `${recentWindow[0].date} 至 ${recentWindow[recentWindow.length - 1].date}`;

  const triggers = [];
  if (sharpDrop) triggers.push('sharp_drop');
  if (lowStreak) triggers.push('low_streak');

  const severity = (sharpDrop && lowStreak) || (dropPct !== null && dropPct >= 85) || recentAvgRaw === 0
    ? 'critical'
    : 'warning';

  let summary;
  if (sharpDrop && lowStreak) {
    summary = `近 3 天（${recentRangeZh}）日均曝光 ${recentAvgImpressions}，较前 ${baselineWindow.length} 天日均 ${baselineAvgImpressions} 下跌 ${dropPct}%，且已连续 3 天 ≤ 5`;
  } else if (sharpDrop) {
    summary = `近 3 天（${recentRangeZh}）日均曝光 ${recentAvgImpressions}，较前 ${baselineWindow.length} 天日均 ${baselineAvgImpressions} 下跌 ${dropPct}%`;
  } else if (baselineAvgRaw > 0) {
    summary = `近 3 天（${recentRangeZh}）曝光连续 ≤ 5（日均 ${recentAvgImpressions}，前 ${baselineWindow.length} 天日均 ${baselineAvgImpressions}）`;
  } else {
    summary = `近 3 天（${recentRangeZh}）曝光连续 ≤ 5（日均 ${recentAvgImpressions}，此前曾有曝光）`;
  }

  return {
    detected: true,
    severity,
    triggers,
    recentDays: recentWindow.length,
    baselineDays: baselineWindow.length,
    recentRange,
    baselineRange,
    recentAvgImpressions,
    baselineAvgImpressions,
    recentTotalImpressions: recentTotal,
    baselineTotalImpressions: baselineTotal,
    dropPct,
    recentDailyImpressions: recentWindow.map(d => ({
      date: d.date,
      impressions: d.impressions,
      clicks: d.clicks,
    })),
    summary,
  };
}

export function loadIthomeQueueDoneItems(queuePath = ITHOME_QUEUE_PATH) {
  if (!queuePath || !fs.existsSync(queuePath)) return [];
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(queuePath, 'utf8'));
  } catch (_) {
    return [];
  }
  const items = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.items) ? parsed.items : []);
  return items
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => item && item.status === 'done')
    .map(({ item, idx }) => ({
      title: String(item.title || '').trim(),
      url: String(item.post_url || item.url || item.ithome_url || '').trim(),
      publishedAt: String(item.published_at || item.publishedAt || '').trim(),
      seq: Number(item.seq || 0),
      slug: String(item.slug || '').trim(),
      _idx: idx,
    }))
    .sort((a, b) => {
      if (b.publishedAt !== a.publishedAt) return b.publishedAt > a.publishedAt ? 1 : -1;
      if (b.seq !== a.seq) return b.seq - a.seq;
      return b._idx - a._idx;
    })
    .map(({ _idx, ...rest }) => rest);
}

export function resolveIthomePlatform({
  livePosts = null,
  snapshotIthome = null,
  queuePath = ITHOME_QUEUE_PATH,
  totalPosts = 0,
} = {}) {
  const snapshotPosts = Array.isArray(snapshotIthome?.posts) ? snapshotIthome.posts : [];
  const profileUrl = snapshotIthome?.profileUrl || DEFAULT_ITHOME_PROFILE_URL;
  let ithomeSource = 'snapshot';
  let ithomeList = snapshotPosts;

  if (Array.isArray(livePosts) && livePosts.length > 0) {
    const snapById = new Map(snapshotPosts.map(p => [String(p.id || p.url), p]));
    ithomeList = livePosts.map(p => {
      const old = snapById.get(String(p.id)) || snapById.get(String(p.url)) || {};
      return {
        ...old,
        ...p,
        views: p.views > 0 ? p.views : Number(old.views || 0),
        likes: p.likes > 0 ? p.likes : Number(old.likes || 0),
        publishedAt: p.publishedAt || old.publishedAt || '',
      };
    });
    ithomeSource = 'public';
  }

  const views = ithomeList.reduce((s, x) => s + Number(x.views || 0), 0);
  const likes = ithomeList.reduce((s, x) => s + Number(x.likes || 0), 0);
  let published = ithomeList.length;
  let latestTitle = ithomeList[0]?.title || '';
  let latestUrl = ithomeList[0]?.url || profileUrl;

  if (ithomeSource !== 'public') {
    const queueDone = loadIthomeQueueDoneItems(queuePath);
    if (queueDone.length > 0) {
      const queueLatest = queueDone.find(x => x.url) || queueDone[0];
      const snapLatestDate = String(snapshotPosts[0]?.publishedAt || '').trim();
      const useQueueLatest =
        snapshotPosts.length === 0 ||
        queueDone.length > snapshotPosts.length ||
        Boolean(queueLatest.publishedAt && (!snapLatestDate || queueLatest.publishedAt > snapLatestDate));

      if (queueDone.length > published) {
        published = queueDone.length;
      }
      if (useQueueLatest) {
        if (queueLatest.title) latestTitle = queueLatest.title;
        if (queueLatest.url) latestUrl = queueLatest.url;
        ithomeSource = 'queue';
      }
    }
  }

  const platform = {
    id: 'ithome',
    name: 'iT邦幫忙',
    lang: '繁體中文',
    published,
    total: totalPosts,
    views: views > 0 ? views : null,
    viewsSupported: views > 0,
    impressions: null,
    likes,
    collects: 0,
    comments: 0,
    collectRate: 0,
    schedule: published > 0
      ? (ithomeSource === 'public'
        ? '每日 2 篇独立队列（公开页实采）'
        : ithomeSource === 'queue'
          ? '每日 2 篇独立队列（本地队列兜底）'
          : '每日 2 篇独立队列（自动同步实采）')
      : '待完成 3 项新手任务解锁發文',
    statusNote: published === 0 ? (snapshotIthome?.statusNote || '首两篇繁中草稿已就绪，完成新手任务即可发布') : '',
    latestTitle,
    latestUrl,
    latestLabel: published > 0 ? '最新文章 ↗' : '个人主页 ↗',
    highlight: published > 0 ? '台湾技术社区繁中外链入口' : '账号 hippo0913 已激活，待完成新手任务后一键发表',
  };

  return {
    source: ithomeSource,
    views,
    likes,
    platform,
  };
}

export function loadVelogQueueDoneItems(queuePath = VELOG_QUEUE_PATH) {
  if (!queuePath || !fs.existsSync(queuePath)) return [];
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(queuePath, 'utf8'));
  } catch (_) {
    return [];
  }
  const items = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.items) ? parsed.items : []);
  return items
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => item && item.status === 'done')
    .map(({ item, idx }) => ({
      title: String(item.title || '').trim(),
      url: String(item.post_url || item.url || item.velog_url || '').trim(),
      publishedAt: String(item.published_at || item.publishedAt || '').trim(),
      seq: Number(item.seq || 0),
      slug: String(item.slug || '').trim(),
      _idx: idx,
    }))
    .sort((a, b) => {
      if (b.publishedAt !== a.publishedAt) return b.publishedAt > a.publishedAt ? 1 : -1;
      if (b.seq !== a.seq) return b.seq - a.seq;
      return b._idx - a._idx;
    })
    .map(({ _idx, ...rest }) => rest);
}

export function resolveVelogPlatform({
  livePosts = null,
  liveSource = null,
  prevVelog = null,
  queuePath = VELOG_QUEUE_PATH,
  totalPosts = 0,
} = {}) {
  const hasLiveArray = Array.isArray(livePosts);
  const isRss =
    liveSource === 'rss' ||
    livePosts?.source === 'rss' ||
    (hasLiveArray &&
      livePosts.length > 0 &&
      livePosts.every(p => p?.source === 'rss' || (p?.likes == null && p?.comments == null)));

  const prevPublished = Number(prevVelog?.published || 0);
  const prevLikes = Number(prevVelog?.likes || 0);
  const prevComments = Number(prevVelog?.comments || 0);

  let source;
  let published;
  let likes;
  let comments;
  let latestTitle;
  let latestUrl;
  let schedule;

  if (hasLiveArray && !isRss) {
    source = 'graphql';
    published = livePosts.length;
    likes = livePosts.reduce((s, x) => s + Number(x.likes || 0), 0);
    comments = livePosts.reduce((s, x) => s + Number(x.comments || 0), 0);
    latestTitle = livePosts[0]?.title || '';
    latestUrl = livePosts[0]?.url || DEFAULT_VELOG_PROFILE_URL;
    schedule = '每日 2 篇独立队列（云端 GraphQL 实采）';
  } else {
    const queueDone = loadVelogQueueDoneItems(queuePath);
    const queueLatest = queueDone.find(x => x.url) || queueDone[0] || null;
    likes = prevLikes;
    comments = prevComments;

    if (hasLiveArray && isRss) {
      published = Math.max(livePosts.length, queueDone.length, prevPublished);
      const rssTitle = livePosts[0]?.title || '';
      const rssUrl = livePosts[0]?.url || '';
      latestTitle = rssTitle || queueLatest?.title || prevVelog?.latestTitle || '';
      latestUrl = rssUrl || queueLatest?.url || prevVelog?.latestUrl || DEFAULT_VELOG_PROFILE_URL;
      const usedQueue = queueDone.length > livePosts.length || ((!rssTitle || !rssUrl) && Boolean(queueLatest));
      source = usedQueue ? 'rss+queue' : 'rss';
      schedule = usedQueue
        ? '每日 2 篇独立队列（公开 RSS + 本地队列兜底）'
        : '每日 2 篇独立队列（公开 RSS 实采）';
    } else {
      published = Math.max(0, queueDone.length, prevPublished);
      const useQueueLatest =
        queueDone.length > 0 &&
        (!prevVelog?.latestTitle || !prevVelog?.latestUrl || queueDone.length >= prevPublished);
      latestTitle = useQueueLatest
        ? (queueLatest?.title || prevVelog?.latestTitle || '')
        : (prevVelog?.latestTitle || '');
      latestUrl = useQueueLatest
        ? (queueLatest?.url || prevVelog?.latestUrl || DEFAULT_VELOG_PROFILE_URL)
        : (prevVelog?.latestUrl || DEFAULT_VELOG_PROFILE_URL);
      if (queueDone.length > 0 && (queueDone.length >= prevPublished || useQueueLatest)) {
        source = 'queue';
        schedule = '每日 2 篇独立队列（本地队列兜底）';
      } else if (prevVelog) {
        source = 'prev';
        schedule = prevVelog.schedule || '每日 2 篇独立队列（公开 RSS 实采）';
      } else {
        source = 'empty';
        schedule = '每日 2 篇独立队列（公开 RSS 实采）';
      }
    }
  }

  const platform = {
    id: 'velog',
    name: 'Velog',
    lang: '한국어',
    published,
    total: totalPosts,
    views: null,
    viewsSupported: false,
    impressions: null,
    likes,
    collects: 0,
    comments,
    collectRate: 0,
    schedule,
    latestTitle,
    latestUrl,
    highlight: '韩国主流开发者博客，已建立 Agent Harness 与 Google Antigravity 两大韩语系列',
  };

  return {
    source,
    likes,
    comments,
    platform,
  };
}

function extractYmd(rawDate) {
  const m = String(rawDate || '').trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}

function resolvePostCanonicalUrl({
  relPath,
  slug,
  absPath,
  fallbackDate,
  articleMap,
  siteOrigin = SITE_ORIGIN,
}) {
  const rec = articleMap?.get?.(slug);
  if (rec?.blogUrl && /^https?:\/\//i.test(rec.blogUrl)) {
    return rec.blogUrl;
  }
  if (absPath) {
    try {
      const raw = fs.readFileSync(absPath, 'utf8');
      const { fm } = parsePostMarkdown(raw);
      const fromPublished = deriveCanonicalUrl(fm?.date, relPath, siteOrigin);
      if (fromPublished) return fromPublished;
    } catch (_) {
      // Fall through to fallbackDate
    }
  }
  const fromFallback = deriveCanonicalUrl(fallbackDate, relPath, siteOrigin);
  if (fromFallback) return fromFallback;
  const origin = String(siteOrigin || SITE_ORIGIN).replace(/\/+$/, '');
  const cleanRel = normalizePostRelPath(relPath).replace(/\.md$/i, '');
  return cleanRel ? `${origin}/${cleanRel}/` : `${origin}/`;
}

/**
 * Offline 90-day high-volatility content health scan for source/stats/data.json.
 * Zero network I/O; outputs compact metrics + Top N stale posts without raw body or full URL lists.
 */
export function buildContentHealth({
  postsDir = POSTS_DIR,
  repoRoot = REPO_ROOT,
  staleDays = DEFAULT_STALE_DAYS,
  topLimit = CONTENT_HEALTH_TOP_LIMIT,
  now = new Date(),
  articleMap = null,
  siteOrigin = SITE_ORIGIN,
  linkCheckSnapshotPath = undefined,
  logger = console,
} = {}) {
  const safeStaleDays =
    Number.isFinite(Number(staleDays)) && Number(staleDays) > 0
      ? Math.floor(Number(staleDays))
      : DEFAULT_STALE_DAYS;
  const safeTopLimit =
    Number.isFinite(Number(topLimit)) && Number(topLimit) >= 0
      ? Math.floor(Number(topLimit))
      : CONTENT_HEALTH_TOP_LIMIT;
  const resolvedSnapshotPath =
    linkCheckSnapshotPath !== undefined
      ? linkCheckSnapshotPath
      : (repoRoot ? path.join(repoRoot, DEFAULT_FRESHNESS_SNAPSHOT_REL_PATH) : FRESHNESS_SNAPSHOT_PATH);
  const linkCheck = loadLinkCheckSnapshot(resolvedSnapshotPath, { logger });

  try {
    const scan = scanPostsDirectory(postsDir, {
      staleDays: safeStaleDays,
      now,
      repoRoot,
    });

    const sortedStale = [...(scan.stalePosts || [])].sort((a, b) => {
      if (b.ageDays !== a.ageDays) return b.ageDays - a.ageDays;
      const sigDiff = (b.signals?.length || 0) - (a.signals?.length || 0);
      if (sigDiff !== 0) return sigDiff;
      return String(a.file || '').localeCompare(String(b.file || ''));
    });

    const realPostsDir = fs.realpathSync(path.resolve(postsDir));
    const realRepoRoot =
      repoRoot && fs.existsSync(path.resolve(repoRoot))
        ? fs.realpathSync(path.resolve(repoRoot))
        : null;
    const postsDirRelPrefix =
      realRepoRoot && realPostsDir.startsWith(realRepoRoot + path.sep)
        ? `${path.relative(realRepoRoot, realPostsDir).replace(/\\/g, '/')}/`
        : '';

    const topStale = sortedStale.slice(0, safeTopLimit).map(post => {
      const rawFile = String(post.file || '').replace(/\\/g, '/');
      const strippedFile =
        postsDirRelPrefix && rawFile.startsWith(postsDirRelPrefix)
          ? rawFile.slice(postsDirRelPrefix.length)
          : rawFile;
      const relPath = normalizePostRelPath(strippedFile);
      const slug = path.posix.basename(relPath, '.md');
      const absPath = relPath ? path.join(realPostsDir, relPath) : '';
      const url = resolvePostCanonicalUrl({
        relPath,
        slug,
        absPath,
        fallbackDate: post.effectiveDate,
        articleMap,
        siteOrigin,
      });
      return {
        slug,
        title: String(post.title || slug),
        url,
        effectiveDate: post.effectiveDate || '',
        ageDays: Number(post.ageDays || 0),
        signals: Array.isArray(post.signals) ? [...post.signals] : [],
      };
    });

    return {
      totalPosts: Number(scan.summary?.totalPosts || 0),
      staleDays: Number(scan.staleDays || safeStaleDays),
      staleCount: Number(scan.summary?.staleHighVolatilityPosts ?? sortedStale.length),
      uniqueExternalUrls: Number(scan.summary?.uniqueExternalUrls || 0),
      stalePosts: topStale,
      linkCheck,
    };
  } catch (err) {
    logger?.warn?.(`[stats] contentHealth offline scan failed: ${err?.message || err}`);
    return {
      totalPosts: 0,
      staleDays: safeStaleDays,
      staleCount: 0,
      uniqueExternalUrls: 0,
      stalePosts: [],
      linkCheck,
    };
  }
}

/**
 * Offline pre-generation of 4-platform copyable social snippets for Top N popular/latest ZH posts.
 * Zero network I/O; omits raw post body & extracted intermediates to keep data.json compact.
 */
export function buildSocialSnippets({
  postsDir = POSTS_DIR,
  rankedArticles = [],
  articleMap = null,
  limit = SOCIAL_SNIPPETS_LIMIT,
  hotQuota = null,
  siteOrigin = SITE_ORIGIN,
  logger = console,
} = {}) {
  const safeLimit =
    Number.isFinite(Number(limit)) && Number(limit) >= 0
      ? Math.floor(Number(limit))
      : SOCIAL_SNIPPETS_LIMIT;
  if (safeLimit === 0) return [];

  const defaultHotQuota = Math.ceil(safeLimit / 2);
  const safeHotQuota = Math.max(
    0,
    Math.min(
      safeLimit,
      hotQuota !== null && Number.isFinite(Number(hotQuota))
        ? Math.floor(Number(hotQuota))
        : defaultHotQuota
    )
  );

  try {
    const resolvedDir = path.resolve(postsDir);
    if (!fs.existsSync(resolvedDir) || !fs.statSync(resolvedDir).isDirectory()) {
      logger?.warn?.(`[stats] socialSnippets skipped: posts directory not found (${postsDir})`);
      return [];
    }

    const realRoot = fs.realpathSync(resolvedDir);
    const files = walkMarkdownSafe(realRoot);
    const postIndexBySlug = new Map();
    const allIndexed = [];

    for (const absPath of files) {
      const relPath = path.relative(realRoot, absPath).replace(/\\/g, '/');
      const slug = path.posix.basename(relPath, '.md');
      if (!slug || postIndexBySlug.has(slug)) continue;

      let fm = {};
      try {
        const raw = fs.readFileSync(absPath, 'utf8');
        fm = parsePostMarkdown(raw).fm || {};
      } catch (err) {
        logger?.warn?.(`[stats] socialSnippets skipped unreadable post ${relPath}: ${err?.message || err}`);
        continue;
      }

      const published = parsePostDate(fm.date);
      const updated = parsePostDate(fm.updated);
      const sortTs = published ? published.getTime() : (updated ? updated.getTime() : 0);
      const entry = {
        slug,
        relPath,
        absPath,
        dateYmd: extractYmd(fm.date) || extractYmd(fm.updated),
        sortTs,
      };
      postIndexBySlug.set(slug, entry);
      allIndexed.push(entry);
    }

    const hotCandidates = [];
    const seenHot = new Set();
    for (const article of Array.isArray(rankedArticles) ? rankedArticles : []) {
      const slug = String(article?.slug || '').trim();
      if (!slug || seenHot.has(slug)) continue;
      const entry = postIndexBySlug.get(slug);
      if (!entry) continue;
      seenHot.add(slug);
      hotCandidates.push(entry);
    }

    const latestCandidates = [...allIndexed].sort((a, b) => {
      if (b.sortTs !== a.sortTs) return b.sortTs - a.sortTs;
      return a.relPath.localeCompare(b.relPath);
    });

    const attempted = new Set();
    const results = [];
    const origin = String(siteOrigin || SITE_ORIGIN).replace(/\/+$/, '');

    const tryGenerate = (entry, reason) => {
      attempted.add(entry.slug);
      try {
        const raw = fs.readFileSync(entry.absPath, 'utf8');
        const bundle = generateSocialSnippets(raw, { relPath: entry.relPath, siteOrigin });
        if (!bundle?.validation?.ok) {
          logger?.warn?.(
            `[stats] socialSnippets validation failed for ${entry.relPath}: ${(bundle?.validation?.errors || []).join('; ')}`
          );
          return null;
        }
        const url =
          bundle.meta.canonicalUrl ||
          articleMap?.get?.(entry.slug)?.blogUrl ||
          `${origin}/${entry.relPath.replace(/\.md$/i, '')}/`;
        return {
          slug: bundle.meta.slug,
          title: bundle.meta.title,
          url,
          date: entry.dateYmd || '',
          reason,
          xiaohongshu: bundle.drafts.xiaohongshu.markdown.trim(),
          xThread: bundle.drafts.x.markdown.trim(),
          reddit: bundle.drafts.reddit.markdown.trim(),
          zhihu: bundle.drafts.zhihu.markdown.trim(),
        };
      } catch (err) {
        logger?.warn?.(`[stats] socialSnippets generation failed for ${entry.relPath}: ${err?.message || err}`);
        return null;
      }
    };

    // Phase 1: Popular articles (up to safeHotQuota)
    let popularCount = 0;
    for (const entry of hotCandidates) {
      if (popularCount >= safeHotQuota || results.length >= safeLimit) break;
      if (attempted.has(entry.slug)) continue;
      const snippet = tryGenerate(entry, 'popular');
      if (snippet) {
        results.push(snippet);
        popularCount += 1;
      }
    }

    // Phase 2: Fill remaining slots with newest ZH posts (deduplicated)
    for (const entry of latestCandidates) {
      if (results.length >= safeLimit) break;
      if (attempted.has(entry.slug)) continue;
      const snippet = tryGenerate(entry, 'latest');
      if (snippet) {
        results.push(snippet);
      }
    }

    return results;
  } catch (err) {
    logger?.warn?.(`[stats] socialSnippets offline generation failed: ${err?.message || err}`);
    return [];
  }
}

function resolveOutPathFromArgv(argv = process.argv.slice(2)) {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') {
      const val = argv[i + 1];
      if (!val || val.startsWith('-')) {
        throw new Error('Missing value for --out');
      }
      return path.resolve(val);
    }
    if (argv[i].startsWith('--out=')) {
      const val = argv[i].slice('--out='.length);
      if (!val) throw new Error('Missing value for --out=');
      return path.resolve(val);
    }
  }
  return OUT_PATH;
}

async function main() {
  const offline = process.argv.includes('--offline');
  const noHistory = process.argv.includes('--no-history');
  const outPath = resolveOutPathFromArgv(process.argv.slice(2));
  const snapshot = fs.existsSync(SNAPSHOT_PATH)
    ? JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'))
    : {};
  const prevOutput = fs.existsSync(outPath)
    ? (() => { try { return JSON.parse(fs.readFileSync(outPath, 'utf8')); } catch (_) { return {}; } })()
    : {};
  const { items: queueItems, fromQueueFile } = loadQueueItems(prevOutput, snapshot);
  const idxLog = readLatestIndexingLog();
  const [githubStats, awesomePrs, awesomeWatchLists] = await Promise.all([
    fetchGithubReposStats(offline, prevOutput.github),
    fetchAwesomePrsStatus(offline, prevOutput.ecosystem?.awesomePrs),
    fetchAwesomeWatchListsStatus(offline, prevOutput.ecosystem?.awesomeWatchLists),
  ]);

  // Fetch live public stats from Dev.to / Qiita / Zenn / Velog / Habr / iT邦幫忙 when online
  // Track fetch success per platform so transient API errors or --offline fall back to prevOutput.platforms instead of zeroing out.
  let devtoLive = null;
  let qiitaLive = null;
  let zennLive = null;
  let velogLive = null;
  let habrLive = null;
  let ithomeRawLive = null;
  if (!offline) {
    const devtoKey = loadSecretFromEnvOrFile('DEVTO_API_KEY');
    const devtoReq = devtoKey
      ? fetchPaginatedJsonArraySafe(
          (page) => `https://dev.to/api/articles/me/published?per_page=100&page=${page}`,
          { 'api-key': devtoKey, Accept: 'application/vnd.forem.api-v1+json' }
        )
      : fetchPaginatedJsonArraySafe(
          (page) => `https://dev.to/api/articles?username=hippo0913&per_page=100&page=${page}&_=${Date.now()}`
        );
    const ithomeUid = snapshot.ithome?.uid || '20185431';
    const [d, q, z, v, h, it] = await Promise.all([
      devtoReq,
      fetchPaginatedJsonArraySafe((page) => `https://qiita.com/api/v2/users/ohe009528/items?per_page=100&page=${page}`),
      fetchZennArticlesSafe('hippo0913'),
      fetchVelogPostsSafe('hippo0913'),
      fetchHabrRssSafe('hippo0913'),
      fetchIthomePublicSafe(ithomeUid),
    ]);
    if (Array.isArray(d)) {
      devtoLive = d.map(a => ({
        title: a.title,
        url: a.url,
        canonicalUrl: a.canonical_url || '',
        publishedAt: (a.published_at || '').slice(0, 10),
        likes: Number(a.public_reactions_count || 0),
        comments: Number(a.comments_count || 0),
        views: Number(a.page_views_count || 0),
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
    if (Array.isArray(z)) {
      zennLive = z.map(a => ({
        title: a.title,
        url: `https://zenn.dev${a.path}`,
        publishedAt: (a.published_at || '').slice(0, 10),
        likes: Number(a.liked_count || 0),
        collects: Number(a.bookmarked_count || 0),
        comments: Number(a.comments_count || 0),
        views: 0,
      }));
    }
    velogLive = Array.isArray(v) ? v : (Array.isArray(snapshot.velog) ? snapshot.velog : null);
    habrLive = Array.isArray(h) ? h : (Array.isArray(snapshot.habr?.posts) ? snapshot.habr.posts : null);
    ithomeRawLive = Array.isArray(it) && it.length > 0 ? it : null;
  } else {
    // Fallback to snapshot cached lists if present, otherwise null triggers prevOutput.platforms preservation
    devtoLive = Array.isArray(snapshot.devto) ? snapshot.devto : null;
    qiitaLive = Array.isArray(snapshot.qiita) ? snapshot.qiita : null;
    zennLive = Array.isArray(snapshot.zenn) ? snapshot.zenn : null;
    velogLive = Array.isArray(snapshot.velog) ? snapshot.velog : null;
    habrLive = Array.isArray(snapshot.habr?.posts) ? snapshot.habr.posts : null;
  }

function normalizeJuejinUrl(url) {
  return String(url || '').replace(/^(https?:\/\/juejin\.cn)\/spost\//i, '$1/post/');
}

// Build article index keyed by slug
  const articleMap = new Map();
  for (const item of queueItems) {
    const pillarId = pillarIdForSeries(item.series, item.source);
    articleMap.set(item.slug, {
      slug: item.slug,
      title: item.title,
      series: seriesLabel(item.series, item.source),
      pillarId,
      blogUrl: item.canonical_url,
      status: item.status,
      publishedAt: item.published_at || '',
      zhihu: { views: 0, likes: 0, collects: 0, comments: 0, url: item.zhihu_url || '' },
      juejin: { impressions: 0, views: 0, likes: 0, collects: 0, comments: 0, url: normalizeJuejinUrl(item.juejin_url) },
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
      url: normalizeJuejinUrl(j.url || rec.juejin.url),
    };
  }

  // Merge GA4 page views & build humanized page list (excluding /stats/)
  const ga4PagesHuman = [];
  for (const p of (snapshot.ga4?.pages || [])) {
    const rawPath = String(p.path || '/');
    if (rawPath === '/stats' || rawPath.startsWith('/stats/')) continue;

    const slug = extractSlugFromUrl(rawPath);
    if (slug && articleMap.has(slug)) {
      const rec = articleMap.get(slug);
      rec.ga4.views += Number(p.views || 0);
      rec.ga4.users += Number(p.users || 0);
      if (p.avgDuration && p.avgDuration !== '0秒' && !rec.ga4.avgDuration) {
        rec.ga4.avgDuration = p.avgDuration;
      }
    }

    const human = humanizeGa4Page(rawPath, articleMap);
    ga4PagesHuman.push({
      path: rawPath,
      title: human.title,
      locale: human.locale,
      localeShort: human.localeShort,
      url: human.url,
      isPost: human.isPost,
      views: Number(p.views || 0),
      users: Number(p.users || 0),
      avgDuration: p.avgDuration || '0秒',
      events: Number(p.events || 0),
    });
  }
  ga4PagesHuman.sort((a, b) => b.views - a.views || b.users - a.users);

  // Classify GA4 traffic sources & compute external referral share
  const rawSources = snapshot.ga4?.sources || [];
  let totalSessionsFromSources = 0;
  let directSessions = 0;
  let organicSessions = 0;
  let referralSessions = 0;
  let aiSessions = 0;
  const ga4Sources = rawSources.map(s => {
    const sourceLabel = s.source || s.sourceMedium || '';
    const cls = classifyGa4Source(sourceLabel);
    const sessions = Number(s.sessions || 0);
    totalSessionsFromSources += sessions;
    if (cls.category === 'direct') directSessions += sessions;
    else if (cls.category === 'organic') organicSessions += sessions;
    else if (cls.category === 'referral') referralSessions += sessions;
    else if (cls.category === 'ai') aiSessions += sessions;
    const engagementRate = typeof s.engagementRate === 'number'
      ? `${s.engagementRate}%`
      : (s.engagementRate || '0%');
    return {
      source: sourceLabel,
      channel: cls.channel,
      category: cls.category,
      platform: cls.platform,
      sessions,
      engagedSessions: Number(s.engagedSessions || 0),
      engagementRate,
      avgDuration: s.avgDuration || '0秒',
      ...(typeof s.avgDurationSec === 'number' && Number.isFinite(s.avgDurationSec)
        ? { avgDurationSec: s.avgDurationSec }
        : {}),
      events: Number(s.events || 0),
    };
  });
  const ga4ChannelsMerged = mergeGa4Channels(ga4Sources);
  const totalSessions = Number(snapshot.ga4?.sessions || totalSessionsFromSources || 0);
  const externalSessions = organicSessions + referralSessions + aiSessions;
  const externalShare = totalSessions > 0 ? Number(((externalSessions / totalSessions) * 100).toFixed(1)) : 0;
  const referralShare = totalSessions > 0 ? Number(((referralSessions / totalSessions) * 100).toFixed(1)) : 0;

  // Custom GA4 technical engagement & conversion events
  const customEvents = normalizeGa4Events(snapshot.ga4?.customEvents);

  // Merge GSC pages + compute 7-locale GSC rollup
  const localeRollup = new Map();
  for (const loc of LOCALE_META) {
    localeRollup.set(loc.code, {
      code: loc.code,
      label: loc.label,
      short: loc.short,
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
        localeShort: localeShortLabel(loc),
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
      short: b.short,
      pages: b.pages,
      impressions: b.impressions,
      clicks: b.clicks,
      avgPosition: b.impressions > 0 ? Number((b.weightedPos / b.impressions).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.impressions - a.impressions);

  // Compute totals & collectRate per article
  const articles = Array.from(articleMap.values()).map(rec => {
    const totalViews = rec.zhihu.views + rec.juejin.views + rec.ga4.views;
    const totalCollects = rec.zhihu.collects + rec.juejin.collects;
    const totalLikes = rec.zhihu.likes + rec.juejin.likes;
    const totalComments = rec.zhihu.comments + rec.juejin.comments;
    const totalInteractions = totalCollects + totalLikes + totalComments;
    const totalImpressions = rec.juejin.impressions + rec.gsc.impressions;
    const collectRate = totalViews > 0 ? Number(((totalCollects / totalViews) * 100).toFixed(1)) : 0;
    return {
      ...rec,
      totalViews,
      totalCollects,
      totalLikes,
      totalComments,
      totalInteractions,
      totalImpressions,
      collectRate,
    };
  });

  const rankedArticles = articles
    .filter(a => a.totalViews > 0 || a.totalImpressions > 0 || a.totalInteractions > 0)
    .sort((a, b) => b.totalViews - a.totalViews || b.totalImpressions - a.totalImpressions);

  // 4-Series Content ROI Rollup
  const seriesRollupMap = new Map();
  for (const pillar of SERIES_PILLARS) {
    seriesRollupMap.set(pillar.id, {
      id: pillar.id,
      name: pillar.name,
      desc: pillar.desc,
      postCount: 0,
      publishedCount: 0,
      totalViews: 0,
      zhihuViews: 0,
      juejinViews: 0,
      blogViews: 0,
      juejinImpressions: 0,
      gscImpressions: 0,
      gscClicks: 0,
      collects: 0,
      likes: 0,
      topArticleTitle: '',
      topArticleViews: 0,
    });
  }
  for (const a of articles) {
    const s = seriesRollupMap.get(a.pillarId);
    if (!s) continue;
    s.postCount += 1;
    if (a.status === 'done') s.publishedCount += 1;
    s.totalViews += a.totalViews;
    s.zhihuViews += a.zhihu.views;
    s.juejinViews += a.juejin.views;
    s.blogViews += a.ga4.views;
    s.juejinImpressions += a.juejin.impressions;
    s.gscImpressions += a.gsc.impressions;
    s.gscClicks += a.gsc.clicks;
    s.collects += a.totalCollects;
    s.likes += a.totalLikes;
    if (a.totalViews > s.topArticleViews) {
      s.topArticleViews = a.totalViews;
      s.topArticleTitle = a.title;
    }
  }
  const seriesSummary = Array.from(seriesRollupMap.values())
    .map(s => ({
      ...s,
      avgViewsPerPublished: s.publishedCount > 0 ? Math.round(s.totalViews / s.publishedCount) : 0,
      collectRate: s.totalViews > 0 ? Number(((s.collects / s.totalViews) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.totalViews - a.totalViews || b.gscImpressions - a.gscImpressions);

  // Platform aggregates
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

  const prevPlatformById = new Map(((prevOutput && prevOutput.platforms) || []).map(p => [p.id, p]));
  const prevDevto = prevPlatformById.get('devto');
  const prevQiita = prevPlatformById.get('qiita');
  const prevZenn = prevPlatformById.get('zenn');
  const prevVelog = prevPlatformById.get('velog');
  const prevHabr = prevPlatformById.get('habr');

  const devtoPublished = devtoLive ? devtoLive.length : Number(prevDevto?.published || 0);
  const devtoLikes = devtoLive ? devtoLive.reduce((s, x) => s + Number(x.likes || 0), 0) : Number(prevDevto?.likes || 0);
  const devtoComments = devtoLive ? devtoLive.reduce((s, x) => s + Number(x.comments || 0), 0) : Number(prevDevto?.comments || 0);
  const devtoByLocale = { en: 0, es: 0, fr: 0 };
  for (const a of devtoLive || []) {
    const cu = String(a.canonicalUrl || '').toLowerCase();
    if (cu.includes('/es/')) devtoByLocale.es += 1;
    else if (cu.includes('/fr/')) devtoByLocale.fr += 1;
    else devtoByLocale.en += 1;
  }

  const qiitaPublished = qiitaLive ? qiitaLive.length : Number(prevQiita?.published || 0);
  const qiitaLikes = qiitaLive ? qiitaLive.reduce((s, x) => s + Number(x.likes || 0), 0) : Number(prevQiita?.likes || 0);
  const qiitaCollects = qiitaLive ? qiitaLive.reduce((s, x) => s + Number(x.collects || 0), 0) : Number(prevQiita?.collects || 0);
  const qiitaComments = qiitaLive ? qiitaLive.reduce((s, x) => s + Number(x.comments || 0), 0) : Number(prevQiita?.comments || 0);

  const zennPublished = zennLive ? zennLive.length : Number(prevZenn?.published || 0);
  const zennLikes = zennLive ? zennLive.reduce((s, x) => s + Number(x.likes || 0), 0) : Number(prevZenn?.likes || 0);
  const zennCollects = zennLive ? zennLive.reduce((s, x) => s + Number(x.collects || 0), 0) : Number(prevZenn?.collects || 0);
  const zennComments = zennLive ? zennLive.reduce((s, x) => s + Number(x.comments || 0), 0) : Number(prevZenn?.comments || 0);

  const habrPublished = habrLive ? habrLive.length : Number(prevHabr?.published || 0);
  const cnblogsComments = cnblogsList.reduce((s, x) => s + Number(x.comments || 0), 0);

  const totalPosts = queueItems.length;
  const velogResolved = resolveVelogPlatform({
    livePosts: velogLive,
    prevVelog,
    queuePath: VELOG_QUEUE_PATH,
    totalPosts,
  });
  const velogLikes = velogResolved.likes;
  const velogComments = velogResolved.comments;

  const ithomeResolved = resolveIthomePlatform({
    livePosts: ithomeRawLive,
    snapshotIthome: snapshot.ithome,
    queuePath: ITHOME_QUEUE_PATH,
    totalPosts,
  });
  const ithomeSource = ithomeResolved.source;
  const ithomeViews = ithomeResolved.views;
  const ithomeLikes = ithomeResolved.likes;

  const ga4Views = Number(snapshot.ga4?.pageViews || 0);
  const gscImpressions = Number(snapshot.gsc?.totalImpressions || 0);
  const gscClicks = Number(snapshot.gsc?.totalClicks || 0);
  const hasSnapshotGscIndexed = snapshot.gsc?.indexedPages != null;
  const gscIndexed = snapshot.gsc?.indexedPages ?? idxLog?.gscIndexed ?? prevOutput?.overview?.gscIndexed ?? 0;
  const gscIndexedReused = hasSnapshotGscIndexed
    ? Boolean(snapshot.gsc?.indexedPagesReused)
    : (idxLog?.gscIndexed == null && prevOutput?.overview?.gscIndexed != null);
  const gscIndexedUpdatedAt = hasSnapshotGscIndexed
    ? (snapshot.gsc?.indexedPagesUpdatedAt || null)
    : (idxLog?.gscIndexed != null ? null : (prevOutput?.searchEngines?.google?.indexedPagesUpdatedAt || null));
  const gscIndexedSource = hasSnapshotGscIndexed
    ? (snapshot.gsc?.indexedPagesSource || (gscIndexedReused ? 'previous_snapshot' : (gscIndexed > 0 ? 'sitemaps_api' : 'unavailable')))
    : (idxLog?.gscIndexed != null ? 'indexing_log' : (prevOutput?.overview?.gscIndexed != null ? 'previous_output' : 'unavailable'));
  const gscAnomaly = detectGscAnomaly(snapshot.gsc?.dates || [], {
    period: snapshot.gsc?.period,
  });

  const zhihuDone = queueItems.filter(i => i.status === 'done' || Boolean(i.zhihu_url)).length;
  const juejinDone = queueItems.filter(i => i.status === 'done' || Boolean(i.juejin_url)).length;
  const prevZhihuPublished = Number((prevOutput.platforms || []).find(p => p.id === 'zhihu')?.published || 0);
  const prevJuejinPublished = Number((prevOutput.platforms || []).find(p => p.id === 'juejin')?.published || 0);

  const topZhihuPost = [...(snapshot.zhihu || [])].sort((a, b) => Number(b.views || 0) - Number(a.views || 0))[0];
  const platforms = [
    {
      id: 'zhihu',
      name: '知乎专栏',
      lang: '中文',
      published: Math.max(zhihuDone, (snapshot.zhihu || []).length, fromQueueFile ? 0 : prevZhihuPublished),
      total: totalPosts,
      views: zhihuViews,
      viewsSupported: true,
      impressions: null,
      likes: zhihuLikes,
      collects: zhihuCollects,
      comments: zhihuComments,
      collectRate: zhihuViews > 0 ? Number(((zhihuCollects / zhihuViews) * 100).toFixed(1)) : 0,
      schedule: '每日 5 篇（09:30 / 12:30 / 15:30 / 18:30 / 21:30）',
      latestTitle: (snapshot.zhihu || [])[0]?.title || '',
      latestUrl: (snapshot.zhihu || [])[0]?.url || '',
      highlight: topZhihuPost
        ? `深度收藏最高（单篇最高 ${topZhihuPost.views} 阅读 / ${topZhihuPost.collects} 收藏）`
        : '知乎专栏持续更新中',
    },
    {
      id: 'juejin',
      name: '掘金社区',
      lang: '中文',
      published: Math.max(juejinDone, (snapshot.juejin || []).length, fromQueueFile ? 0 : prevJuejinPublished),
      total: totalPosts,
      views: juejinViews,
      viewsSupported: true,
      impressions: juejinImpressions,
      likes: juejinLikes,
      collects: juejinCollects,
      comments: juejinComments,
      collectRate: juejinViews > 0 ? Number(((juejinCollects / juejinViews) * 100).toFixed(1)) : 0,
      schedule: '每日 5 篇（与知乎同批发布）',
      latestTitle: (snapshot.juejin || [])[0]?.title || '',
      latestUrl: normalizeJuejinUrl((snapshot.juejin || [])[0]?.url),
      highlight: `推荐曝光最高（${(juejinImpressions / 10000).toFixed(2)} 万次），已开始向主站回流`,
    },
    {
      id: 'devto',
      name: 'Dev.to',
      lang: 'EN / ES / FR',
      published: devtoPublished,
      total: totalPosts,
      views: null,
      viewsSupported: false,
      impressions: null,
      likes: devtoLikes,
      collects: 0,
      comments: devtoComments,
      collectRate: 0,
      schedule: devtoLive
        ? `每日自动同步（EN ${devtoByLocale.en} · ES ${devtoByLocale.es} · FR ${devtoByLocale.fr}）`
        : (prevDevto?.schedule || '每日自动同步（EN / ES / FR）'),
      latestTitle: devtoLive ? (devtoLive[0]?.title || '') : (prevDevto?.latestTitle || ''),
      latestUrl: devtoLive ? (devtoLive[0]?.url || 'https://dev.to/hippo0913') : (prevDevto?.latestUrl || 'https://dev.to/hippo0913'),
      highlight: devtoLive
        ? `英/西/法三语种自动同步（EN ${devtoByLocale.en} / ES ${devtoByLocale.es} / FR ${devtoByLocale.fr}），带 UTM 与 canonical 回链主站`
        : (prevDevto?.highlight || '英/西/法三语种自动同步，带 UTM 与 canonical 回链主站'),
    },
    {
      id: 'qiita',
      name: 'Qiita',
      lang: '日本語',
      published: qiitaPublished,
      total: totalPosts,
      views: null,
      viewsSupported: false,
      impressions: null,
      likes: qiitaLikes,
      collects: qiitaCollects,
      comments: qiitaComments,
      collectRate: 0,
      schedule: '每日 2 篇自动同步',
      latestTitle: qiitaLive ? (qiitaLive[0]?.title || '') : (prevQiita?.latestTitle || ''),
      latestUrl: qiitaLive ? (qiitaLive[0]?.url || 'https://qiita.com/ohe009528') : (prevQiita?.latestUrl || 'https://qiita.com/ohe009528'),
      highlight: '日文技术圈稳定同步中，持续积累日文外链',
    },
    {
      id: 'zenn',
      name: 'Zenn',
      lang: '日本語',
      published: zennPublished,
      total: totalPosts,
      views: null,
      viewsSupported: false,
      impressions: null,
      likes: zennLikes,
      collects: zennCollects,
      comments: zennComments,
      collectRate: 0,
      schedule: '每日 1 篇自动同步（Git 分支联动）',
      latestTitle: zennLive ? (zennLive[0]?.title || '') : (prevZenn?.latestTitle || ''),
      latestUrl: zennLive ? (zennLive[0]?.url || 'https://zenn.dev/hippo0913') : (prevZenn?.latestUrl || 'https://zenn.dev/hippo0913'),
      highlight: '日文深度阅读阵地，与主站日文版双向联动',
    },
    {
      id: 'cnblogs',
      name: '博客园',
      lang: '中文',
      published: cnblogsList.length,
      total: totalPosts,
      views: cnblogsViews > 0 ? cnblogsViews : null,
      viewsSupported: cnblogsViews > 0,
      impressions: null,
      likes: cnblogsLikes,
      collects: 0,
      comments: cnblogsComments,
      collectRate: 0,
      schedule: '每日 2 篇自动同步',
      latestTitle: cnblogsList[0]?.title || '',
      latestUrl: cnblogsList[0]?.url || 'https://www.cnblogs.com/hippo0913/',
      highlight: '中文百度/必应高权重入口，稳步收录中',
    },
    velogResolved.platform,
    {
      id: 'habr',
      name: 'Habr',
      lang: 'Русский',
      published: habrPublished,
      total: totalPosts,
      views: null,
      viewsSupported: false,
      impressions: null,
      likes: 0,
      collects: 0,
      comments: 0,
      collectRate: 0,
      schedule: habrPublished > 0 ? '原创/深度译文同步（RSS 实采）' : 'Sandbox 审核中（过审后开放常态发文）',
      statusNote: habrPublished === 0 ? (snapshot.habr?.statusNote || '原创首篇 Sandbox #320162 审核中') : '',
      latestTitle: habrLive ? (habrLive[0]?.title || snapshot.habr?.sandboxTitle || '') : (prevHabr?.latestTitle || snapshot.habr?.sandboxTitle || ''),
      latestUrl: habrLive ? (habrLive[0]?.url || snapshot.habr?.sandboxUrl || 'https://habr.com/ru/sandbox/320162/') : (prevHabr?.latestUrl || snapshot.habr?.sandboxUrl || 'https://habr.com/ru/sandbox/320162/'),
      latestLabel: habrPublished > 0 ? '最新文章 ↗' : '审核进度 ↗',
      highlight: habrPublished > 0 ? '俄语核心技术社区已获正式作者权限' : '100% 原创俄语教程已提交 Habr Sandbox #320162 审核',
    },
    ithomeResolved.platform,
  ];

  const totalPublishedAcrossPlatforms = platforms.reduce((s, p) => s + p.published, 0);
  const totalAllViews = ga4Views + zhihuViews + juejinViews + cnblogsViews + ithomeViews;
  const totalAllImpressions = gscImpressions + juejinImpressions;
  const totalLikes = zhihuLikes + juejinLikes + devtoLikes + qiitaLikes + zennLikes + cnblogsLikes + velogLikes + ithomeLikes;
  const totalCollects = zhihuCollects + juejinCollects + qiitaCollects + zennCollects;
  const totalComments =
    zhihuComments + juejinComments + devtoComments + qiitaComments + zennComments + cnblogsComments + velogComments;
  const totalAllInteractions = totalLikes + totalCollects + totalComments + customEvents.code_copy;

  const now = new Date();
  const todayCst = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const nowCst = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now) + ' CST';

  const todayHistoryRec = {
    date: todayCst,
    capturedAt: snapshot.capturedAt || nowCst,
    totalViews: totalAllViews,
    blogViews: ga4Views,
    zhihuViews,
    juejinViews,
    cnblogsViews,
    ithomeViews,
    activeUsers: Number(snapshot.ga4?.activeUsers || 0),
    sessions: totalSessions,
    referralSessions,
    gscIndexed,
    gscImpressions,
    gscClicks,
    gscAvgPosition: Number(snapshot.gsc?.avgPosition || 0),
    totalImpressions: totalAllImpressions,
    juejinImpressions,
    totalInteractions: totalAllInteractions,
    collects: totalCollects,
    likes: totalLikes,
    comments: totalComments,
    codeCopies: customEvents.code_copy,
    totalPublished: totalPublishedAcrossPlatforms,
    githubStars: githubStats.totals.stars,
  };

  const history = updateHistory(todayHistoryRec, noHistory);
  const priorRecords = history.filter(r => r.date < todayCst);
  const prevDayRec = priorRecords.length ? priorRecords[priorRecords.length - 1] : null;
  let weeklyBaseRec = null;
  if (priorRecords.length) {
    const targetMs = new Date(`${todayCst}T00:00:00+08:00`).getTime() - 7 * 86400 * 1000;
    weeklyBaseRec = priorRecords.reduce((best, r) => {
      const d1 = Math.abs(new Date(`${r.date}T00:00:00+08:00`).getTime() - targetMs);
      const d2 = Math.abs(new Date(`${best.date}T00:00:00+08:00`).getTime() - targetMs);
      return d1 < d2 ? r : best;
    }, priorRecords[0]);
  }
  const deltas = {
    daily: buildDeltaBlock(todayHistoryRec, prevDayRec, prevDayRec ? `较 ${prevDayRec.date}` : ''),
    weekly: buildDeltaBlock(todayHistoryRec, weeklyBaseRec, weeklyBaseRec ? `较 ${weeklyBaseRec.date}` : ''),
    historyDays: history.length,
  };

  // Dynamic plain-Chinese takeaways based on real numbers
  const topByTotal = rankedArticles[0];
  const topJuejin = [...rankedArticles].sort((a, b) => b.juejin.views - a.juejin.views)[0];
  const topGsc = opportunities[0];
  const topSeries = seriesSummary[0];
  const insights = [
    topByTotal
      ? `全网阅读冠军是《${topByTotal.title}》，累计 ${topByTotal.totalViews.toLocaleString()} 次阅读（知乎 ${topByTotal.zhihu.views} 读 / ${topByTotal.zhihu.collects} 收藏），说明“零侵入工程改造”题材收藏率最高。`
      : null,
    topJuejin
      ? `掘金最吃香的是硬核工程实战：《${topJuejin.title}》拿到 ${topJuejin.juejin.impressions.toLocaleString()} 次推荐曝光、${topJuejin.juejin.views} 次阅读，且掘金已率先向主站产生外链回流。`
      : null,
    topSeries
      ? `${seriesSummary.length} 大专栏中「${topSeries.name}」领跑全网阅读（${topSeries.totalViews.toLocaleString()} 读，收藏率 ${topSeries.collectRate}%），篇均表现最优。`
      : null,
    topGsc
      ? `Google 搜索当前最值得优化的是《${topGsc.title}》（${topGsc.localeShort}）：已有 ${topGsc.impressions} 次曝光、平均第 ${topGsc.position} 位但点击为 0，改写标题与前 80 字摘要最易转化。`
      : null,
  ].filter(Boolean);

  const expPath = path.join(REPO_ROOT, 'tools/optimization-experiments.json');
  let opsLedger = {
    updatedAt: nowCst,
    schedule: { cron: '每周日 23:10', cooldownDays: 21, maxExistingPerWeek: 3, maxNewPostsPerWeek: 1 },
    weeklyRuns: [],
    experiments: [],
    autoPosts: [],
  };
  if (fs.existsSync(expPath)) {
    try {
      opsLedger = JSON.parse(fs.readFileSync(expPath, 'utf8'));
    } catch {
      // Keep default empty ledger if malformed
    }
  }

function countLocalizedMarkdownPages() {
  const map = [
    ['zh-CN', 'source'],
    ['en', 'source-en'],
    ['ja', 'source-ja'],
    ['ko', 'source-ko'],
    ['zh-tw', 'source-zh-tw'],
    ['es', 'source-es'],
    ['fr', 'source-fr'],
    ['ru', 'source-ru'],
  ];
  const byLocale = {};
  let total = 0;
  function countDir(dir) {
    if (!fs.existsSync(dir)) return 0;
    let n = 0;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) n += countDir(full);
      else if (entry.isFile() && entry.name.endsWith('.md')) n += 1;
    }
    return n;
  }
  for (const [code, d] of map) {
    const n = countDir(path.join(REPO_ROOT, d, '_posts'));
    byLocale[code] = n;
    total += n;
  }
  return { total, byLocale };
}

  const localizedStats = countLocalizedMarkdownPages();

  const ga4SessionsByPlatform = (plat) => ga4Sources
    .filter(s => s.platform === plat)
    .reduce((sum, s) => sum + Number(s.sessions || 0), 0);

  const bingSnap = snapshot.bing || {};
  const bingHomeIdx = Boolean(bingSnap.homepageIndexed) || Boolean(idxLog?.bingHomepageIndexed);
  const bingSiteIdx = Math.max(Number(bingSnap.siteExplorerIndexed || 0), Number(idxLog?.bingSiteExplorerIndexed || 0));
  const bingImpressions = bingSnap.impressions != null ? Number(bingSnap.impressions) : null;
  const bingClicks = bingSnap.clicks != null ? Number(bingSnap.clicks) : null;

  const searchEngines = {
    google: {
      id: 'google',
      name: 'Google',
      status: 'connected',
      statusLabel: '已接入站长',
      indexedPages: gscIndexed,
      indexedPagesUpdatedAt: gscIndexedUpdatedAt,
      indexedPagesReused: gscIndexedReused,
      indexedPagesSource: gscIndexedSource,
      impressions: gscImpressions,
      clicks: gscClicks,
      ctr: Number(snapshot.gsc?.avgCtr || 0),
      avgPosition: Number(snapshot.gsc?.avgPosition || 0),
      ga4Sessions: ga4SessionsByPlatform('google'),
      note: `覆盖 ${(snapshot.gsc?.countries || []).length} 个国家/地区 · 多语种已编入索引`,
      consoleUrl: 'https://search.google.com/search-console?resource_id=sc-domain%3Ahippo0913.com',
    },
    bing: {
      id: 'bing',
      name: 'Bing',
      status: bingImpressions !== null && bingImpressions > 0 ? 'connected' : 'ramping',
      statusLabel: bingImpressions !== null && bingImpressions > 0 ? '已接入站长' : '索引爬坡中',
      homepageIndexed: bingHomeIdx,
      indexedPages: bingSiteIdx,
      sitemapsDiscoveredUrls: Number(bingSnap.sitemapsDiscoveredUrls || 0),
      indexNowUrls: Number(bingSnap.indexNowUrls || 0),
      urlSubmissionCount: Number(bingSnap.urlSubmissionCount || 0),
      sitemapsSubmitted: bingSnap.sitemapsSubmitted || [],
      impressions: bingImpressions,
      clicks: bingClicks,
      avgCtr: bingSnap.avgCtr != null ? Number(bingSnap.avgCtr) : null,
      avgPosition: bingSnap.avgPosition != null ? Number(bingSnap.avgPosition) : null,
      queries: bingSnap.queries || [],
      dates: bingSnap.dates || [],
      ga4Sessions: ga4SessionsByPlatform('bing'),
      note: bingImpressions !== null && bingImpressions > 0
        ? `已收录 ${bingSiteIdx || (bingHomeIdx ? '首页' : '爬坡中')} · 近 28 天 ${bingImpressions} 曝光`
        : `${bingHomeIdx ? '首页已收录' : '索引建立中'} · Sitemap 与 IndexNow 正常，等待曝光数据出数`,
      consoleUrl: 'https://www.bing.com/webmasters/searchperformance?siteUrl=https%3A%2F%2Fhippo0913.com%2F',
    },
    baidu: {
      id: 'baidu',
      name: '百度搜索',
      status: snapshot.baidu?.connected ? 'connected' : 'ga4_only',
      statusLabel: snapshot.baidu?.connected ? '已接入站长' : 'GA4 实到',
      indexedPages: snapshot.baidu?.indexedPages ?? null,
      impressions: snapshot.baidu?.impressions ?? null,
      clicks: snapshot.baidu?.clicks ?? null,
      ga4Sessions: ga4SessionsByPlatform('baidu'),
      note: snapshot.baidu?.connected
        ? (snapshot.baidu?.apiPushEnabled
          ? `已接入站长 + API 自动推送（日配额 ${snapshot.baidu?.dailyQuota || 10} 条，发版即时推 + 每日轮推全站中文页）`
          : '已完成所有权验证（无备案海外站 Sitemap 配额为 0，已开启普通收录主动推送）')
        : '已带来站内搜索访客 · 暂未接入百度站长曝光',
      consoleUrl: snapshot.baidu?.connected
        ? 'https://ziyuan.baidu.com/dashboard/index?site=https://hippo0913.com/'
        : 'https://ziyuan.baidu.com/',
    },
    naver: {
      id: 'naver',
      name: 'Naver',
      status: snapshot.naver?.connected ? 'connected' : 'indexnow',
      statusLabel: snapshot.naver?.connected ? '已接入站长' : 'IndexNow 已推',
      indexedPages: snapshot.naver?.indexedPages ?? null,
      impressions: snapshot.naver?.impressions ?? null,
      clicks: snapshot.naver?.clicks ?? null,
      ga4Sessions: ga4SessionsByPlatform('naver'),
      note: snapshot.naver?.connected
        ? (snapshot.naver?.indexedPages != null
          ? `已收录 ${snapshot.naver.indexedPages} 页 · 每周自动巡检 Naver Search Advisor`
          : '已完成所有权验证并提交 sitemap_index.xml · 每周自动巡检出数')
        : '面向 /ko/ 韩语站 · 已通过 IndexNow 覆盖，接入站长可看收录诊断',
      consoleUrl: 'https://searchadvisor.naver.com/console/site/summary?site=https%3A%2F%2Fhippo0913.com',
    },
    yandex: {
      id: 'yandex',
      name: 'Yandex',
      status: snapshot.yandex?.connected ? 'connected' : 'indexnow',
      statusLabel: snapshot.yandex?.connected ? '已接入站长' : 'IndexNow 已推',
      indexedPages: snapshot.yandex?.indexedPages ?? null,
      excludedPages: snapshot.yandex?.excludedPages ?? null,
      sqi: snapshot.yandex?.sqi ?? null,
      impressions: snapshot.yandex?.impressions ?? null,
      clicks: snapshot.yandex?.clicks ?? null,
      avgPosition: snapshot.yandex?.avgPosition ?? null,
      ga4Sessions: ga4SessionsByPlatform('yandex'),
      note: snapshot.yandex?.connected
        ? (snapshot.yandex?.indexedPages != null || snapshot.yandex?.impressions != null
          ? `API 实采：已索引 ${snapshot.yandex.indexedPages ?? 0} 页 · 近 28 天 ${snapshot.yandex.impressions ?? 0} 曝光 / ${snapshot.yandex.clicks ?? 0} 点击${snapshot.yandex.sqi != null ? ` · SQI ${snapshot.yandex.sqi}` : ''}`
          : snapshot.yandex?.apiConnected
            ? `API v4 已连通（${snapshot.yandex.hostId || 'hippo0913.com'}），新站等待 Yandex 首批索引加载出数`
            : '已完成所有权验证 · 已接入 Yandex Webmaster API v4，待配置 OAuth Token 出数')
        : '面向 /ru/ 俄语与英文站 · 已通过 IndexNow 覆盖，接入站长可看曝光与词表',
      consoleUrl: 'https://webmaster.yandex.com/site/https:hippo0913.com:443/dashboard/',
    },
  };

  const localSources = snapshot.localSources || {};
  const freshness = {
    zhihuCapturedAt: localSources.zhihu || null,
    juejinCapturedAt: localSources.juejin || null,
    ithomeCapturedAt: ithomeSource === 'public' ? nowCst : (localSources.ithome || snapshot.ithome?.updatedAt || null),
    baiduCapturedAt: localSources.baidu || snapshot.baidu?.updatedAt || null,
    naverCapturedAt: localSources.naver || snapshot.naver?.updatedAt || null,
    gscIndexedPagesUpdatedAt: gscIndexedUpdatedAt,
    gscIndexedPagesReused: gscIndexedReused,
    cloudSources: snapshot.cloudSources || {},
  };

  const contentHealth = buildContentHealth({
    postsDir: POSTS_DIR,
    repoRoot: REPO_ROOT,
    staleDays: DEFAULT_STALE_DAYS,
    topLimit: CONTENT_HEALTH_TOP_LIMIT,
    now,
    articleMap,
    linkCheckSnapshotPath: FRESHNESS_SNAPSHOT_PATH,
  });

  const socialSnippets = buildSocialSnippets({
    postsDir: POSTS_DIR,
    rankedArticles,
    articleMap,
    limit: SOCIAL_SNIPPETS_LIMIT,
  });

  const output = {
    updatedAt: nowCst,
    capturedAt: snapshot.capturedAt || nowCst,
    periodLabel: snapshot.periodLabel || '近 28 天',
    overview: {
      basePosts: totalPosts,
      localizedPages: localizedStats.total,
      localePostCounts: localizedStats.byLocale,
      totalViews: totalAllViews,
      breakdownViews: {
        blog: ga4Views,
        zhihu: zhihuViews,
        juejin: juejinViews,
        cnblogs: cnblogsViews,
        ithome: ithomeViews,
      },
      totalImpressions: totalAllImpressions,
      breakdownImpressions: {
        gsc: gscImpressions,
        juejin: juejinImpressions,
      },
      totalInteractions: totalAllInteractions,
      breakdownInteractions: {
        likes: totalLikes,
        collects: totalCollects,
        comments: totalComments,
        codeCopies: customEvents.code_copy,
      },
      gscIndexed,
      gscClicks,
      gscAvgCtr: Number(snapshot.gsc?.avgCtr || 0),
      gscAvgPosition: Number(snapshot.gsc?.avgPosition || 0),
      bingHomepageIndexed: bingHomeIdx,
      bingSiteExplorerIndexed: bingSiteIdx,
      totalPublishedAcrossPlatforms,
      activeUsers: Number(snapshot.ga4?.activeUsers || 0),
      sessions: totalSessions,
      externalSessions,
      referralSessions,
      organicSessions,
      aiSessions,
      directSessions,
      externalShare,
      referralShare,
    },
    deltas,
    history: history.slice(-30),
    insights,
    series: seriesSummary,
    ga4: {
      period: snapshot.ga4?.period || '',
      sources: ga4Sources,
      channelsMerged: ga4ChannelsMerged,
      pagesHuman: ga4PagesHuman,
      events: customEvents,
    },
    gsc: {
      period: snapshot.gsc?.period || '',
      dates: snapshot.gsc?.dates || [],
      locales: localesSummary,
      devices: snapshot.gsc?.devices || [],
      countries: (snapshot.gsc?.countries || []).slice(0, 15),
      queries: (snapshot.gsc?.queries || []).slice(0, 30),
      opportunities: opportunities.slice(0, 15),
    },
    gscAnomaly,
    searchEngines,
    platforms,
    github: {
      updatedAt: nowCst,
      ...githubStats,
    },
    ecosystem: {
      awesomePrs,
      awesomeWatchLists,
      habrApproved: habrPublished > 0,
      habrPublishedCount: habrPublished,
      habrSandboxUrl: snapshot.habr?.sandboxUrl || 'https://habr.com/ru/sandbox/320162/',
    },
    freshness,
    contentHealth,
    socialSnippets,
    articles: rankedArticles,
    ops: opsLedger,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`[stats] Generated ${path.relative(REPO_ROOT, outPath)} — views=${totalAllViews}, impressions=${totalAllImpressions}, interactions=${totalAllInteractions}, rankedArticles=${output.articles.length}, platformsSynced=${totalPublishedAcrossPlatforms}, githubStars=${githubStats.totals.stars}, githubViews14d=${githubStats.totals.views14d}, historyDays=${history.length}, stalePosts=${contentHealth.staleCount}/${contentHealth.totalPosts}, socialSnippets=${socialSnippets.length}`);
}

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  main().catch(err => {
    console.error('[stats] Error:', err);
    process.exit(1);
  });
}
