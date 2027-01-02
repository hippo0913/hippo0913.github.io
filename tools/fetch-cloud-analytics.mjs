#!/usr/bin/env node
'use strict';

/**
 * Cloud-ready, zero-dependency analytics collector for hippo0913.com.
 *
 * Fetches official API data directly (suitable for GitHub Actions 24x7 or local runs)
 * and merges into tools/analytics-snapshot.json WITHOUT clobbering locally-scraped
 * login-gated platforms (Zhihu / Juejin) or any unconfigured/unavailable sources.
 *
 * Supported credentials (via env vars or ~/.env.secrets):
 * - GOOGLE_SERVICE_ACCOUNT_JSON : Google Cloud Service Account JSON (raw, base64, or file path)
 *                                 Used for both Search Console API and GA4 Data API.
 * - GA4_PROPERTY_ID             : Optional override (default: 567656511)
 * - GSC_SITE_URL                : Optional override (default: sc-domain:hippo0913.com)
 * - BING_WEBMASTER_API_KEY      : Bing Webmaster Tools API key
 * - BING_SITE_URL               : Optional override (default: https://hippo0913.com/)
 * - CNBLOGS_TOKEN               : CNBlogs MetaWeblog token (for live post list sync)
 * - YANDEX_WEBMASTER_TOKEN      : Yandex Webmaster API v4 OAuth token
 * - YANDEX_HOST_DOMAIN          : Optional override (default: hippo0913.com)
 *
 * Usage:
 *   node tools/fetch-cloud-analytics.mjs
 *   node tools/fetch-cloud-analytics.mjs --dry-run
 *   node tools/fetch-cloud-analytics.mjs --strict
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSecret } from './lib/secrets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SNAPSHOT_PATH = path.join(REPO_ROOT, 'tools', 'analytics-snapshot.json');

const DEFAULT_GA4_PROPERTY_ID = '567656511';
const DEFAULT_GSC_SITE_URL = 'sc-domain:hippo0913.com';
const DEFAULT_BING_SITE_URL = 'https://hippo0913.com/';
const DEFAULT_CNBLOGS_RPC = 'https://rpc.cnblogs.com/metaweblog/hippo0913';
const DEFAULT_CNBLOGS_USER = 'hippo0913';
const DEFAULT_YANDEX_DOMAIN = 'hippo0913.com';
const YANDEX_API_BASE = 'https://api.webmaster.yandex.net/v4';
const USER_AGENT = 'hippo0913-cloud-analytics/1.0 (+https://hippo0913.com/)';

const DEVICE_LABELS = {
  DESKTOP: '桌面',
  MOBILE: '移动设备',
  TABLET: '平板电脑',
};

const ISO3_COUNTRY_LABELS = {
  twn: '台湾',
  chn: '中国大陆',
  hkg: '香港',
  mac: '澳门',
  usa: '美国',
  jpn: '日本',
  kor: '韩国',
  esp: '西班牙',
  fra: '法国',
  rus: '俄罗斯',
  deu: '德国',
  gbr: '英国',
  sgp: '新加坡',
  can: '加拿大',
  aus: '澳大利亚',
  bra: '巴西',
  mex: '墨西哥',
  ind: '印度',
  nld: '荷兰',
  ita: '意大利',
  pol: '波兰',
  vnm: '越南',
  tha: '泰国',
  idn: '印度尼西亚',
  mys: '马来西亚',
  phl: '菲律宾',
  arg: '阿根廷',
  col: '哥伦比亚',
  chl: '智利',
  per: '秘鲁',
  ukr: '乌克兰',
  tur: '土耳其',
  swe: '瑞典',
  che: '瑞士',
  bel: '比利时',
  prt: '葡萄牙',
  aut: '奥地利',
  nor: '挪威',
  dnk: '丹麦',
  fin: '芬兰',
  cze: '捷克',
  irl: '爱尔兰',
  isr: '以色列',
  nzl: '新西兰',
  zaf: '南非',
  rou: '罗马尼亚',
  hun: '匈牙利',
  sau: '沙特阿拉伯',
  are: '阿联酋',
  egy: '埃及',
  pak: '巴基斯坦',
  bgd: '孟加拉国',
  kaz: '哈萨克斯坦',
  blr: '白俄罗斯',
};

function readSecret(name) {
  return loadSecret(name, '');
}

function nowCstIso() {
  const d = new Date();
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
  return `${parts.replace(' ', 'T')}+08:00`;
}

function cstDateOffset(daysOffset) {
  const ms = Date.now() + daysOffset * 86400 * 1000;
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

function formatDurationZh(seconds) {
  const sec = Math.max(0, Math.round(Number(seconds || 0)));
  if (sec < 60) return `${sec}秒`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}分${String(s).padStart(2, '0')}秒`;
}

function classifyGa4Channel(sourceMedium) {
  const raw = String(sourceMedium || '').trim();
  const s = raw.toLowerCase();
  if (s.includes('juejin')) return '掘金引流';
  if (s.includes('zhihu')) return '知乎引流';
  if (s.includes('dev.to') || s.includes('devto')) return 'Dev.to 引流';
  if (s.includes('qiita')) return 'Qiita 引流';
  if (s.includes('zenn')) return 'Zenn 引流';
  if (s.includes('cnblogs')) return '博客园引流';
  if (s.includes('velog')) return 'Velog 引流';
  if (s.includes('habr')) return 'Habr 引流';
  if (s.includes('ithome') || s.includes('ithelp')) return 'iT邦幫忙引流';
  if (s.includes('github')) return 'GitHub 引流';
  if (s.includes('google') && s.includes('organic')) return 'Google 自然搜索';
  if (s.includes('bing') && s.includes('organic')) return 'Bing 自然搜索';
  if (s.includes('baidu')) return '百度搜索';
  if (s.includes('naver')) return 'Naver 搜索';
  if (s.includes('yandex')) return 'Yandex 搜索';
  if (s.includes('duckduckgo')) return 'DuckDuckGo 搜索';
  if (s.includes('yahoo')) return 'Yahoo 搜索';
  if (s.includes('(direct)')) return '直接访问 / 书签';
  if (s.includes('organic')) return '搜索引擎自然流量';
  if (s.includes('referral')) return raw.replace(/\s*\/\s*referral/i, ' 外链引流');
  return raw || '其他来源';
}

function parseServiceAccount(rawVal) {
  if (!rawVal) return null;
  let text = rawVal.trim();
  if (!text.startsWith('{')) {
    if (fs.existsSync(text)) {
      text = fs.readFileSync(text, 'utf8').trim();
    } else {
      try {
        const decoded = Buffer.from(text, 'base64').toString('utf8').trim();
        if (decoded.startsWith('{')) text = decoded;
      } catch (_) {
        // Ignore decode failure; JSON.parse below will throw a clear message
      }
    }
  }
  const parsed = JSON.parse(text);
  if (!parsed.client_email || !parsed.private_key) {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON missing client_email or private_key');
  }
  return parsed;
}

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs || 20000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        'User-Agent': USER_AGENT,
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch (_) {
      json = null;
    }
    if (!res.ok) {
      const detail = json?.error?.message || json?.Message || text.slice(0, 300);
      throw new Error(`HTTP ${res.status} ${res.statusText}: ${detail}`);
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

async function getGoogleAccessToken(sa, scopes) {
  const now = Math.floor(Date.now() / 1000);
  const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64Url(JSON.stringify({
    iss: sa.client_email,
    scope: scopes.join(' '),
    aud: tokenUri,
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const signature = signer
    .sign(sa.private_key)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: `${unsigned}.${signature}`,
  });
  const data = await fetchJson(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!data?.access_token) {
    throw new Error('Google OAuth token response missing access_token');
  }
  return data.access_token;
}

export function resolveGscIndexedPages(sitemapsRes, prevGsc, nowStamp = nowCstIso()) {
  let indexedFromSitemaps = 0;
  for (const sm of (sitemapsRes?.sitemap || [])) {
    for (const c of (sm?.contents || [])) {
      const idx = Number(c?.indexed || 0);
      if (Number.isFinite(idx) && idx > indexedFromSitemaps) {
        indexedFromSitemaps = idx;
      }
    }
  }

  if (indexedFromSitemaps > 0) {
    return {
      indexedPages: indexedFromSitemaps,
      indexedPagesUpdatedAt: nowStamp,
      indexedPagesReused: false,
      indexedPagesSource: 'sitemaps_api',
    };
  }

  const prevIndexedRaw = Number(prevGsc?.indexedPages || 0);
  const prevIndexed = Number.isFinite(prevIndexedRaw) && prevIndexedRaw > 0 ? prevIndexedRaw : 0;
  if (prevIndexed > 0) {
    return {
      indexedPages: prevIndexed,
      indexedPagesUpdatedAt: prevGsc?.indexedPagesUpdatedAt ? String(prevGsc.indexedPagesUpdatedAt) : null,
      indexedPagesReused: true,
      indexedPagesSource: 'previous_snapshot',
    };
  }

  return {
    indexedPages: 0,
    indexedPagesUpdatedAt: null,
    indexedPagesReused: false,
    indexedPagesSource: 'unavailable',
  };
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

export function fillMissingGscDates(rows, startDate, endDate) {
  const byDate = new Map();
  for (const r of (Array.isArray(rows) ? rows : [])) {
    const date = String(r?.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    byDate.set(date, {
      date,
      clicks: Number(r.clicks || 0),
      impressions: Number(r.impressions || 0),
      ctr: Number(r.ctr || 0),
      position: Number(r.position || 0),
    });
  }

  const calendarDays = iterateUtcDateRange(startDate, endDate);
  if (calendarDays.length === 0) {
    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  }

  return calendarDays.map(date => byDate.get(date) || {
    date,
    clicks: 0,
    impressions: 0,
    ctr: 0,
    position: 0,
  });
}

export async function collectGsc(accessToken, siteUrl, prevGsc, options = {}) {
  const nowStamp = options.nowStamp || nowCstIso();
  const endDate = options.endDate || cstDateOffset(-2);
  const startDate = options.startDate || cstDateOffset(-29);
  const encodedSite = encodeURIComponent(siteUrl);
  const queryUrl = `https://www.googleapis.com/webmasters/v3/sites/${encodedSite}/searchAnalytics/query`;
  const sitemapsUrl = `https://www.googleapis.com/webmasters/v3/sites/${encodedSite}/sitemaps`;
  const authHeaders = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  const runQuery = (dimensions, rowLimit) =>
    fetchJson(queryUrl, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        startDate,
        endDate,
        dimensions,
        rowLimit,
        dataState: 'all',
      }),
    });

  const [totalsRes, queriesRes, pagesRes, countriesRes, devicesRes, datesRes, sitemapsRes] = await Promise.all([
    runQuery([], 1),
    runQuery(['query'], 100),
    runQuery(['page'], 500),
    runQuery(['country'], 50),
    runQuery(['device'], 10),
    runQuery(['date'], 35),
    fetchJson(sitemapsUrl, { headers: { Authorization: `Bearer ${accessToken}` } }).catch(() => null),
  ]);

  const toPct = (v) => Number((Number(v || 0) * 100).toFixed(1));
  const toPos = (v) => Number(Number(v || 0).toFixed(1));

  const tRow = (totalsRes?.rows || [])[0] || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
  const indexedMeta = resolveGscIndexedPages(sitemapsRes, prevGsc, nowStamp);

  const queries = (queriesRes?.rows || []).map(r => ({
    query: r.keys[0],
    clicks: Number(r.clicks || 0),
    impressions: Number(r.impressions || 0),
    ctr: toPct(r.ctr),
    position: toPos(r.position),
  }));

  const pages = (pagesRes?.rows || []).map(r => ({
    url: r.keys[0],
    clicks: Number(r.clicks || 0),
    impressions: Number(r.impressions || 0),
    ctr: toPct(r.ctr),
    position: toPos(r.position),
  }));

  const countries = (countriesRes?.rows || []).map(r => {
    const code = String(r.keys[0] || '').toLowerCase();
    return {
      country: ISO3_COUNTRY_LABELS[code] || code.toUpperCase(),
      clicks: Number(r.clicks || 0),
      impressions: Number(r.impressions || 0),
      ctr: toPct(r.ctr),
      position: toPos(r.position),
    };
  });

  const devices = (devicesRes?.rows || []).map(r => {
    const raw = String(r.keys[0] || '').toUpperCase();
    return {
      device: DEVICE_LABELS[raw] || raw,
      clicks: Number(r.clicks || 0),
      impressions: Number(r.impressions || 0),
      ctr: toPct(r.ctr),
      position: toPos(r.position),
    };
  });

  const rawDates = (datesRes?.rows || [])
    .map(r => ({
      date: r.keys[0],
      clicks: Number(r.clicks || 0),
      impressions: Number(r.impressions || 0),
      ctr: toPct(r.ctr),
      position: toPos(r.position),
    }));
  const dates = fillMissingGscDates(rawDates, startDate, endDate);

  return {
    period: `${startDate} ~ ${endDate}`,
    indexedPages: indexedMeta.indexedPages,
    indexedPagesUpdatedAt: indexedMeta.indexedPagesUpdatedAt,
    indexedPagesReused: indexedMeta.indexedPagesReused,
    indexedPagesSource: indexedMeta.indexedPagesSource,
    totalClicks: Number(tRow.clicks || 0),
    totalImpressions: Number(tRow.impressions || 0),
    avgCtr: toPct(tRow.ctr),
    avgPosition: toPos(tRow.position),
    queries,
    pages,
    countries,
    devices,
    dates,
  };
}

export const GA4_CUSTOM_EVENT_NAMES = [
  'github_cta_click',
  'rss_click',
  'newsletter_subscribe',
  'code_copy',
  'read_depth',
  'read_depth_50',
  'read_depth_90',
  'site_search',
];

export async function collectGa4(accessToken, propertyId) {
  const endpoint = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`;
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
  const dateRanges = [{ startDate: '28daysAgo', endDate: 'yesterday' }];

  const runReport = (body) =>
    fetchJson(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ dateRanges, ...body }),
    });

  const [summaryRes, sourcesRes, pagesRes, eventsRes] = await Promise.all([
    runReport({
      metrics: [
        { name: 'activeUsers' },
        { name: 'screenPageViews' },
        { name: 'eventCount' },
        { name: 'sessions' },
      ],
    }),
    runReport({
      dimensions: [{ name: 'sessionSourceMedium' }],
      metrics: [
        { name: 'sessions' },
        { name: 'engagedSessions' },
        { name: 'engagementRate' },
        { name: 'averageSessionDuration' },
        { name: 'eventCount' },
      ],
      orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      limit: 50,
    }),
    runReport({
      dimensions: [{ name: 'pagePath' }],
      metrics: [
        { name: 'screenPageViews' },
        { name: 'activeUsers' },
        { name: 'userEngagementDuration' },
        { name: 'eventCount' },
      ],
      orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
      limit: 100,
    }),
    runReport({
      dimensions: [{ name: 'eventName' }],
      metrics: [{ name: 'eventCount' }],
      dimensionFilter: {
        filter: {
          fieldName: 'eventName',
          inListFilter: {
            values: GA4_CUSTOM_EVENT_NAMES,
          },
        },
      },
      limit: 20,
    }),
  ]);

  const mVal = (row, idx) => {
    const n = Number(row?.metricValues?.[idx]?.value || 0);
    return Number.isFinite(n) ? n : 0;
  };
  const sumRow = (summaryRes?.rows || [])[0];

  const sources = (sourcesRes?.rows || []).map(r => {
    const sourceMedium = r.dimensionValues?.[0]?.value || '(direct) / (none)';
    const avgDurationSec = Math.max(0, Math.round(mVal(r, 3)));
    return {
      channel: classifyGa4Channel(sourceMedium),
      sourceMedium,
      sessions: mVal(r, 0),
      engagedSessions: mVal(r, 1),
      engagementRate: Number((mVal(r, 2) * 100).toFixed(2)),
      avgDuration: formatDurationZh(avgDurationSec),
      avgDurationSec,
      events: mVal(r, 4),
    };
  });

  const pages = (pagesRes?.rows || []).map(r => {
    const pagePath = r.dimensionValues?.[0]?.value || '/';
    const views = mVal(r, 0);
    const users = mVal(r, 1);
    const totalEngageSec = mVal(r, 2);
    const events = mVal(r, 3);
    return {
      path: pagePath,
      views,
      users,
      avgDuration: formatDurationZh(users > 0 ? totalEngageSec / users : 0),
      events,
    };
  });

  const customEvents = Object.fromEntries(GA4_CUSTOM_EVENT_NAMES.map(name => [name, 0]));
  for (const r of (eventsRes?.rows || [])) {
    const name = r.dimensionValues?.[0]?.value;
    if (name && Object.prototype.hasOwnProperty.call(customEvents, name)) {
      customEvents[name] += Math.max(0, Math.round(mVal(r, 0)));
    }
  }

  return {
    period: `过去 28 天（截止 ${cstDateOffset(-1)}）`,
    activeUsers: mVal(sumRow, 0),
    pageViews: mVal(sumRow, 1),
    events: mVal(sumRow, 2),
    sessions: mVal(sumRow, 3),
    sources,
    pages,
    customEvents,
  };
}

function parseBingDate(raw) {
  if (!raw) return '';
  const m = String(raw).match(/\/Date\((-?\d+)/);
  if (m) {
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(Number(m[1])));
  }
  return String(raw).slice(0, 10);
}

async function collectBing(apiKey, siteUrl, prevBing) {
  const base = 'https://ssl.bing.com/webmaster/api.svc/json';
  const qs = `apikey=${encodeURIComponent(apiKey)}&siteUrl=${encodeURIComponent(siteUrl)}`;
  const [trafficRes, queryRes, feedsRes] = await Promise.all([
    fetchJson(`${base}/GetRankAndTrafficStats?${qs}`),
    fetchJson(`${base}/GetQueryStats?${qs}`).catch(() => null),
    fetchJson(`${base}/GetFeeds?${qs}`).catch(() => null),
  ]);

  const cutoff = cstDateOffset(-28);
  const rawDates = Array.isArray(trafficRes?.d) ? trafficRes.d : [];
  const dates = rawDates
    .map(r => ({
      date: parseBingDate(r.Date),
      clicks: Number(r.Clicks || 0),
      impressions: Number(r.Impressions || 0),
    }))
    .filter(r => r.date && r.date >= cutoff)
    .sort((a, b) => a.date.localeCompare(b.date));

  const impressions = dates.reduce((s, r) => s + r.impressions, 0);
  const clicks = dates.reduce((s, r) => s + r.clicks, 0);
  const avgCtr = impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(1)) : 0;

  let queries = Array.isArray(prevBing?.queries) ? prevBing.queries : [];
  let avgPosition = prevBing?.avgPosition ?? null;

  if (queryRes && Array.isArray(queryRes.d)) {
    const rawQueries = queryRes.d;
    const queryAgg = new Map();
    for (const r of rawQueries) {
      const q = String(r.Query || '').trim();
      if (!q) continue;
      // Filter to recent 28-day window matching GetRankAndTrafficStats when Date is present
      if (r.Date) {
        const qDate = parseBingDate(r.Date);
        if (qDate && qDate < cutoff) continue;
      }
      const imp = Number(r.Impressions || 0);
      const clk = Number(r.Clicks || 0);
      const pos = Number(r.AvgImpressionPosition || 0);
      const cur = queryAgg.get(q) || { query: q, clicks: 0, impressions: 0, weightedPos: 0, weightedImp: 0 };
      cur.clicks += clk;
      cur.impressions += imp;
      if (pos > 0 && imp > 0) {
        cur.weightedPos += pos * imp;
        cur.weightedImp += imp;
      }
      queryAgg.set(q, cur);
    }
    queries = Array.from(queryAgg.values())
      .map(x => ({
        query: x.query,
        clicks: x.clicks,
        impressions: x.impressions,
        avgPosition: x.weightedImp > 0 ? Number((x.weightedPos / x.weightedImp).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks)
      .slice(0, 30);

    let weightedPosSum = 0;
    let weightedImpSum = 0;
    for (const q of queries) {
      if (q.avgPosition > 0 && q.impressions > 0) {
        weightedPosSum += q.avgPosition * q.impressions;
        weightedImpSum += q.impressions;
      }
    }
    avgPosition = weightedImpSum > 0 ? Number((weightedPosSum / weightedImpSum).toFixed(1)) : null;
  }

  const feeds = Array.isArray(feedsRes?.d) ? feedsRes.d : [];
  const sitemapsSubmitted = feeds.length
    ? feeds.map(f => f.Url).filter(Boolean)
    : (prevBing?.sitemapsSubmitted || []);
  const sitemapsDiscoveredUrls = feeds.length
    ? feeds.reduce((max, f) => Math.max(max, Number(f.UrlCount || 0)), 0)
    : Number(prevBing?.sitemapsDiscoveredUrls || 0);

  return {
    ...(prevBing || {}),
    homepageIndexed: Boolean(prevBing?.homepageIndexed) || impressions > 0 || sitemapsDiscoveredUrls > 0,
    siteExplorerIndexed: Number(prevBing?.siteExplorerIndexed || 0),
    sitemapsSubmitted,
    sitemapsDiscoveredUrls: Math.max(sitemapsDiscoveredUrls, Number(prevBing?.sitemapsDiscoveredUrls || 0)),
    indexNowUrls: Number(prevBing?.indexNowUrls || 0),
    urlSubmissionCount: Number(prevBing?.urlSubmissionCount || 0),
    impressions,
    clicks,
    avgCtr,
    avgPosition,
    queries,
    dates,
  };
}

function decodeXmlEntities(s) {
  return String(s || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function xmlEscape(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function collectCnblogs(token, prevList) {
  const xmlBody = `<?xml version="1.0" encoding="utf-8"?>
<methodCall>
  <methodName>metaWeblog.getRecentPosts</methodName>
  <params>
    <param><value><string>${xmlEscape(DEFAULT_CNBLOGS_USER)}</string></value></param>
    <param><value><string>${xmlEscape(DEFAULT_CNBLOGS_USER)}</string></value></param>
    <param><value><string>${xmlEscape(token)}</string></value></param>
    <param><value><int>500</int></value></param>
  </params>
</methodCall>`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let xmlText = '';
  try {
    const res = await fetch(DEFAULT_CNBLOGS_RPC, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/xml; charset=utf-8',
        'User-Agent': USER_AGENT,
      },
      body: xmlBody,
      signal: controller.signal,
    });
    xmlText = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (/<fault>/i.test(xmlText)) {
      const faultM = xmlText.match(/<string>([\s\S]*?)<\/string>/i);
      throw new Error(`MetaWeblog fault: ${decodeXmlEntities(faultM?.[1] || 'unknown')}`);
    }
  } finally {
    clearTimeout(timer);
  }

  const prevByUrl = new Map();
  for (const item of (prevList || [])) {
    if (item.url) prevByUrl.set(item.url.replace(/\.html$/i, ''), item);
  }

  const structs = xmlText.match(/<struct>[\s\S]*?<\/struct>/gi) || [];
  const posts = [];
  for (const st of structs) {
    const field = (name) => {
      const re = new RegExp(`<name>${name}</name>\\s*<value>\\s*(?:<string>([\\s\\S]*?)</string>|([^<]*))\\s*</value>`, 'i');
      const m = st.match(re);
      return m ? decodeXmlEntities((m[1] ?? m[2] ?? '').trim()) : '';
    };
    const title = field('title');
    const rawUrl = field('permalink') || field('link');
    const desc = field('description');
    if (!title || !rawUrl) continue;
    const normUrl = rawUrl.replace(/\.html$/i, '');
    const prev = prevByUrl.get(normUrl);
    let slug = prev?.slug || '';
    if (!slug) {
      const canonM = desc.match(/https:\/\/hippo0913\.com\/\d{4}\/\d{2}\/\d{2}\/(?:[^/\s)"?#]+\/)*([^/\s)"?#]+)\/?/i);
      if (canonM) slug = canonM[1];
    }
    posts.push({
      slug,
      title,
      url: rawUrl,
      views: Number(prev?.views || 0),
      likes: Number(prev?.likes || 0),
      comments: Number(prev?.comments || 0),
    });
  }
  return posts;
}

// ---------- Yandex Webmaster API v4 ----------

async function collectYandex(token, domain, prevYandex) {
  const headers = { Authorization: `OAuth ${token}` };
  const userInfo = await fetchJson(`${YANDEX_API_BASE}/user`, { headers });
  const userId = userInfo?.user_id;
  if (!userId) throw new Error('Failed to resolve Yandex user_id');

  const hostsRes = await fetchJson(`${YANDEX_API_BASE}/user/${userId}/hosts`, { headers });
  const hosts = Array.isArray(hostsRes?.hosts) ? hostsRes.hosts : [];
  const normDomain = String(domain || DEFAULT_YANDEX_DOMAIN).toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const matched =
    hosts.find(h => String(h.ascii_host_url || h.unicode_host_url || '').toLowerCase().includes(normDomain) && h.verified) ||
    hosts.find(h => String(h.ascii_host_url || h.unicode_host_url || '').toLowerCase().includes(normDomain));
  if (!matched?.host_id) {
    throw new Error(`Host matching "${normDomain}" not found in Yandex Webmaster (${hosts.length} hosts)`);
  }

  const hostIdEnc = encodeURIComponent(matched.host_id);
  let summary = null;
  try {
    summary = await fetchJson(`${YANDEX_API_BASE}/user/${userId}/hosts/${hostIdEnc}/summary`, { headers });
  } catch (err) {
    if (/HOST_NOT_LOADED/i.test(err.message)) {
      console.log(`[cloud-stats] INFO yandex host ${matched.host_id} verified & connected, waiting for initial indexing load (HOST_NOT_LOADED)`);
      return {
        ...(prevYandex || {}),
        connected: true,
        apiConnected: true,
        hostLoaded: false,
        verifiedAt: prevYandex?.verifiedAt || cstDateOffset(0),
        hostId: matched.host_id,
        sitemapsViaRobots: true,
        updatedAt: nowCstIso(),
      };
    }
    throw err;
  }

  const dateFrom = cstDateOffset(-28);
  const dateTo = cstDateOffset(-1);
  let historyOk = false;
  let impressions = 0;
  let clicks = 0;
  let avgPosition = null;
  const datesMap = new Map();

  try {
    const qs = new URLSearchParams();
    qs.append('query_indicator', 'TOTAL_SHOWS');
    qs.append('query_indicator', 'TOTAL_CLICKS');
    qs.append('query_indicator', 'AVG_SHOW_POSITION');
    qs.set('device_type_indicator', 'ALL');
    qs.set('date_from', dateFrom);
    qs.set('date_to', dateTo);

    const hist = await fetchJson(
      `${YANDEX_API_BASE}/user/${userId}/hosts/${hostIdEnc}/search-queries/all/history?${qs.toString()}`,
      { headers }
    );
    const ind = hist?.indicators || {};
    const showsArr = Array.isArray(ind.TOTAL_SHOWS) ? ind.TOTAL_SHOWS : [];
    const clicksArr = Array.isArray(ind.TOTAL_CLICKS) ? ind.TOTAL_CLICKS : [];
    const posArr = Array.isArray(ind.AVG_SHOW_POSITION) ? ind.AVG_SHOW_POSITION : [];

    for (const p of showsArr) {
      const d = String(p.date || '').slice(0, 10);
      const val = Number(p.value || 0);
      impressions += val;
      if (d) {
        const cur = datesMap.get(d) || { date: d, impressions: 0, clicks: 0 };
        cur.impressions += val;
        datesMap.set(d, cur);
      }
    }
    for (const p of clicksArr) {
      const d = String(p.date || '').slice(0, 10);
      const val = Number(p.value || 0);
      clicks += val;
      if (d) {
        const cur = datesMap.get(d) || { date: d, impressions: 0, clicks: 0 };
        cur.clicks += val;
        datesMap.set(d, cur);
      }
    }
    const validPos = posArr.map(p => Number(p.value)).filter(v => Number.isFinite(v) && v > 0);
    if (validPos.length > 0) {
      avgPosition = Math.round((validPos.reduce((a, b) => a + b, 0) / validPos.length) * 10) / 10;
    }
    historyOk = true;
  } catch (err) {
    console.warn(`[cloud-stats] WARN yandex search-queries history unavailable: ${err.message}`);
  }

  const indexedPages =
    typeof summary?.searchable_pages_count === 'number'
      ? summary.searchable_pages_count
      : (prevYandex?.indexedPages ?? null);
  const excludedPages =
    typeof summary?.excluded_pages_count === 'number'
      ? summary.excluded_pages_count
      : (prevYandex?.excludedPages ?? null);
  const sqi = typeof summary?.sqi === 'number' ? summary.sqi : (prevYandex?.sqi ?? null);

  return {
    ...(prevYandex || {}),
    connected: true,
    apiConnected: true,
    hostLoaded: true,
    verifiedAt: prevYandex?.verifiedAt || cstDateOffset(0),
    hostId: matched.host_id,
    sitemapsViaRobots: true,
    indexedPages,
    excludedPages,
    sqi,
    impressions: historyOk ? Math.round(impressions) : (prevYandex?.impressions ?? null),
    clicks: historyOk ? Math.round(clicks) : (prevYandex?.clicks ?? null),
    avgPosition: historyOk ? avgPosition : (prevYandex?.avgPosition ?? null),
    dates: historyOk
      ? Array.from(datesMap.values()).sort((a, b) => a.date.localeCompare(b.date))
      : (prevYandex?.dates || []),
    updatedAt: nowCstIso(),
  };
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const strict = process.argv.includes('--strict');

  const snapshot = fs.existsSync(SNAPSHOT_PATH)
    ? JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'))
    : {};
  const cloudSources = { ...(snapshot.cloudSources || {}) };

  const googleOauthToken = readSecret('GOOGLE_OAUTH_ACCESS_TOKEN');
  const googleSaRaw = readSecret('GOOGLE_SERVICE_ACCOUNT_JSON');
  const ga4PropertyId = readSecret('GA4_PROPERTY_ID') || DEFAULT_GA4_PROPERTY_ID;
  const gscSiteUrl = readSecret('GSC_SITE_URL') || DEFAULT_GSC_SITE_URL;
  const bingApiKey = readSecret('BING_WEBMASTER_API_KEY');
  const bingSiteUrl = readSecret('BING_SITE_URL') || DEFAULT_BING_SITE_URL;
  const cnblogsToken = readSecret('CNBLOGS_TOKEN');
  const yandexToken = readSecret('YANDEX_WEBMASTER_TOKEN');
  const yandexDomain = readSecret('YANDEX_HOST_DOMAIN') || DEFAULT_YANDEX_DOMAIN;

  const summary = { updated: [], skipped: [], failed: [] };
  const stamp = nowCstIso();

  if (dryRun) {
    console.log('[cloud-stats] DRY RUN — credential availability:');
    console.log(`  GOOGLE_OAUTH_ACCESS_TOKEN   : ${googleOauthToken ? 'SET (OIDC keyless)' : 'MISSING'}`);
    console.log(`  GOOGLE_SERVICE_ACCOUNT_JSON : ${googleSaRaw ? 'SET (legacy fallback)' : 'MISSING'} (GSC=${gscSiteUrl}, GA4=${ga4PropertyId})`);
    console.log(`  BING_WEBMASTER_API_KEY      : ${bingApiKey ? 'SET' : 'MISSING'} (site=${bingSiteUrl})`);
    console.log(`  CNBLOGS_TOKEN               : ${cnblogsToken ? 'SET' : 'MISSING'}`);
    console.log(`  YANDEX_WEBMASTER_TOKEN      : ${yandexToken ? 'SET' : 'MISSING'} (domain=${yandexDomain})`);
    return;
  }

  // 1. Google Search Console + GA4 (prefer keyless OIDC access token, fall back to SA JSON)
  if (googleOauthToken || googleSaRaw) {
    let sa = null;
    let token = googleOauthToken || '';
    if (!token && googleSaRaw) {
      try {
        sa = parseServiceAccount(googleSaRaw);
        token = await getGoogleAccessToken(sa, [
          'https://www.googleapis.com/auth/webmasters.readonly',
          'https://www.googleapis.com/auth/analytics.readonly',
        ]);
      } catch (err) {
        console.error(`[cloud-stats] FAIL google-auth: ${err.message}`);
        summary.failed.push(`google-auth: ${err.message}`);
      }
    }

    if (token) {
      try {
        let gsc;
        try {
          gsc = await collectGsc(token, gscSiteUrl, snapshot.gsc, { nowStamp: stamp });
        } catch (firstErr) {
          if (sa && /HTTP 403\b/.test(firstErr.message)) {
            const writeToken = await getGoogleAccessToken(sa, ['https://www.googleapis.com/auth/webmasters']);
            await fetchJson(
              `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(gscSiteUrl)}`,
              { method: 'PUT', headers: { Authorization: `Bearer ${writeToken}` } }
            );
            console.log(`[cloud-stats] Registered verified GSC property for service account: ${gscSiteUrl}`);
            gsc = await collectGsc(token, gscSiteUrl, snapshot.gsc, { nowStamp: stamp });
          } else {
            throw firstErr;
          }
        }
        snapshot.gsc = gsc;
        cloudSources.gsc = stamp;
        summary.updated.push(`gsc(imp=${gsc.totalImpressions},clk=${gsc.totalClicks},idx=${gsc.indexedPages}${gsc.indexedPagesReused ? '(reused)' : ''})`);
      } catch (err) {
        console.error(`[cloud-stats] FAIL gsc: ${err.message}`);
        summary.failed.push(`gsc: ${err.message}`);
      }

      try {
        const ga4 = await collectGa4(token, ga4PropertyId);
        snapshot.ga4 = ga4;
        cloudSources.ga4 = stamp;
        summary.updated.push(`ga4(users=${ga4.activeUsers},views=${ga4.pageViews},sessions=${ga4.sessions})`);
      } catch (err) {
        console.error(`[cloud-stats] FAIL ga4: ${err.message}`);
        summary.failed.push(`ga4: ${err.message}`);
      }
    }
  } else {
    console.log('[cloud-stats] SKIP gsc & ga4: GOOGLE_SERVICE_ACCOUNT_JSON not configured');
    summary.skipped.push('gsc', 'ga4');
  }

  // 2. Bing Webmaster API
  if (bingApiKey) {
    try {
      const bing = await collectBing(bingApiKey, bingSiteUrl, snapshot.bing);
      snapshot.bing = bing;
      cloudSources.bing = stamp;
      summary.updated.push(`bing(imp=${bing.impressions},clk=${bing.clicks},urls=${bing.sitemapsDiscoveredUrls})`);
    } catch (err) {
      console.error(`[cloud-stats] FAIL bing: ${err.message}`);
      summary.failed.push(`bing: ${err.message}`);
    }
  } else {
    console.log('[cloud-stats] SKIP bing: BING_WEBMASTER_API_KEY not configured');
    summary.skipped.push('bing');
  }

  // 3. CNBlogs MetaWeblog
  if (cnblogsToken) {
    try {
      const posts = await collectCnblogs(cnblogsToken, snapshot.cnblogs);
      if (posts.length > 0) {
        snapshot.cnblogs = posts;
        cloudSources.cnblogs = stamp;
        summary.updated.push(`cnblogs(posts=${posts.length})`);
      } else {
        console.warn('[cloud-stats] WARN cnblogs returned 0 posts; keeping previous list');
      }
    } catch (err) {
      console.error(`[cloud-stats] FAIL cnblogs: ${err.message}`);
      summary.failed.push(`cnblogs: ${err.message}`);
    }
  } else {
    console.log('[cloud-stats] SKIP cnblogs: CNBLOGS_TOKEN not configured');
    summary.skipped.push('cnblogs');
  }

  // 4. Yandex Webmaster API v4
  if (yandexToken) {
    try {
      const yandex = await collectYandex(yandexToken, yandexDomain, snapshot.yandex);
      snapshot.yandex = yandex;
      cloudSources.yandex = stamp;
      summary.updated.push(`yandex(idx=${yandex.indexedPages ?? '-'},imp=${yandex.impressions},clk=${yandex.clicks},sqi=${yandex.sqi ?? '-'})`);
    } catch (err) {
      console.error(`[cloud-stats] FAIL yandex: ${err.message}`);
      summary.failed.push(`yandex: ${err.message}`);
    }
  } else {
    console.log('[cloud-stats] SKIP yandex: YANDEX_WEBMASTER_TOKEN not configured');
    summary.skipped.push('yandex');
  }

  // Only advance capturedAt / periodLabel when core search/behavior sources refreshed
  const coreRefreshed = summary.updated.some(u => u.startsWith('gsc(') || u.startsWith('ga4(') || u.startsWith('bing('));
  if (coreRefreshed) {
    snapshot.capturedAt = stamp;
    snapshot.periodLabel = `${cstDateOffset(-28)} ~ ${cstDateOffset(-1)}`;
  }
  snapshot.cloudSources = cloudSources;

  if (summary.updated.length > 0) {
    fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
    console.log(`[cloud-stats] Updated ${path.relative(REPO_ROOT, SNAPSHOT_PATH)}: ${summary.updated.join(', ')}`);
  } else {
    console.log(`[cloud-stats] No cloud sources updated (skipped=${summary.skipped.join(',') || 'none'}, failed=${summary.failed.length})`);
  }

  const summaryOut = process.env.CLOUD_SUMMARY_PATH;
  if (summaryOut) {
    fs.writeFileSync(summaryOut, JSON.stringify({ ...summary, capturedAt: snapshot.capturedAt }, null, 2) + '\n', 'utf8');
  }

  if (strict && summary.failed.length > 0) {
    process.exit(1);
  }
}

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  main().catch(err => {
    console.error('[cloud-stats] Fatal error:', err);
    process.exit(1);
  });
}
