/**
 * Dashboard external platform fetchers and pure analytics helper functions,
 * extracted from tools/update-dashboard-data.mjs for modularity and unit testing.
 */

import { execFileSync } from 'node:child_process';
import {
  GITHUB_TRACKED_REPOS,
  LOCALE_META,
  SERIES_LABELS,
  SITE_ORIGIN,
} from './locales.mjs';
import { loadSecretFromEnvOrFile } from './post-adapter.mjs';

export const AWESOME_TRACKED_PRS = [
  {
    id: 'biTQ-m#116',
    owner: 'biTQ-m',
    repo: 'awesome-antigravity-plugins',
    number: 116,
    kit: 'agy-multi-session-kit',
    listLabel: 'awesome-antigravity-plugins',
  },
  {
    id: 'webpro#111',
    owner: 'webpro',
    repo: 'awesome-dotfiles',
    number: 111,
    kit: 'ubuntu-dev-workstation-kit',
    listLabel: 'awesome-dotfiles',
  },
  {
    id: 'slavakurilyak#1328',
    owner: 'slavakurilyak',
    repo: 'awesome-ai-agents',
    number: 1328,
    kit: 'agent-harness-starter',
    listLabel: 'awesome-ai-agents',
  },
  {
    id: 'ai-boost#1063',
    owner: 'ai-boost',
    repo: 'awesome-harness-engineering',
    number: 1063,
    kit: 'agent-harness-starter',
    listLabel: 'awesome-harness-engineering',
  },
];

export const AWESOME_WATCH_LISTS = [
  {
    id: 'hesreallyhim/awesome-claude-code',
    owner: 'hesreallyhim',
    repo: 'awesome-claude-code',
    kit: 'agent-harness-starter',
    listLabel: 'awesome-claude-code',
    submitUrl: 'https://github.com/hesreallyhim/awesome-claude-code/issues/new/choose',
    baselineIssueNumber: 4247,
    baselineCreatedAt: '2026-12-31T00:20:05Z',
  },
];

export const STATIC_PAGE_TITLES = {
  '/': '博客首页',
  '/en/': '英文站首页',
  '/ja/': '日文站首页',
  '/ko/': '韩文站首页',
  '/zh-tw/': '繁体中文首页',
  '/es/': '西班牙语首页',
  '/fr/': '法语首页',
  '/ru/': '俄语站首页',
  '/about/': '关于作者',
  '/archives/': '文章归档',
  '/categories/': '分类目录',
  '/tags/': '标签目录',
  '/claude-code-resources/': 'Claude Code 资源导航',
};

export function detectLocale(urlOrPath) {
  const p = String(urlOrPath || '').replace(/^https?:\/\/[^/]+/, '').split(/[?#]/)[0];
  for (const loc of LOCALE_META) {
    if (loc.code !== 'zh-CN' && (p === loc.prefix.slice(0, -1) || p.startsWith(loc.prefix))) {
      return loc.code;
    }
  }
  return 'zh-CN';
}

export function localeShortLabel(code) {
  const found = LOCALE_META.find((l) => l.code === code);
  return found ? found.short : code;
}

export function extractSlugFromUrl(urlOrPath) {
  const p = String(urlOrPath || '')
    .replace(/^https?:\/\/[^/]+/, '')
    .split(/[?#]/)[0]
    .replace(/^\/(?:en|ja|ko|zh-tw|es|fr|ru)\//, '/')
    .replace(/\/+$/, '');
  const m = p.match(/^\/\d{4}\/\d{2}\/\d{2}\/(?:[^/]+\/)*([^/]+)$/);
  return m ? m[1] : null;
}

export function seriesLabel(seriesKey, sourcePath) {
  if (seriesKey && SERIES_LABELS[seriesKey]) return SERIES_LABELS[seriesKey];
  if (String(sourcePath || '').includes('harness-engineering/')) return 'Agent Harness 工程化';
  if (String(sourcePath || '').includes('official-docs/')) return 'Claude 官方精读';
  if (String(sourcePath || '').includes('ubuntu-gnome/')) return 'Ubuntu 工作站';
  if (String(sourcePath || '').includes('antigravity/')) return 'Antigravity 实战';
  if (String(sourcePath || '').includes('ai-tools/')) return 'AI 工具与架构';
  return '技术专栏';
}

export function pillarIdForSeries(seriesKey, sourcePath) {
  if (seriesKey === 'antigravity-advanced') return 'antigravity-advanced';
  if (seriesKey === 'antigravity') return 'antigravity';
  if (seriesKey === 'harness-engineering' || String(sourcePath || '').includes('harness-engineering/')) {
    return 'harness-engineering';
  }
  if (seriesKey === 'ubuntu-gnome' || seriesKey === 'linux-tools' || String(sourcePath || '').includes('ubuntu-gnome/')) {
    return 'ubuntu-gnome';
  }
  return 'claude-code';
}

export function humanizeGa4Page(rawPath, articleMap) {
  const clean = String(rawPath || '/').split(/[?#]/)[0];
  const withSlash = clean.endsWith('/') ? clean : `${clean}/`;
  const loc = detectLocale(withSlash);
  const slug = extractSlugFromUrl(withSlash);
  if (slug && articleMap.has(slug)) {
    const rec = articleMap.get(slug);
    return {
      title: rec.title,
      locale: loc,
      localeShort: localeShortLabel(loc),
      slug,
      url: `${SITE_ORIGIN}${withSlash}`,
      isPost: true,
    };
  }
  if (STATIC_PAGE_TITLES[withSlash]) {
    return {
      title: STATIC_PAGE_TITLES[withSlash],
      locale: loc,
      localeShort: localeShortLabel(loc),
      slug: null,
      url: `${SITE_ORIGIN}${withSlash}`,
      isPost: false,
    };
  }
  const strippedLoc = withSlash.replace(/^\/(?:en|ja|ko|zh-tw|es|fr|ru)\//, '/');
  if (STATIC_PAGE_TITLES[strippedLoc]) {
    return {
      title: `${STATIC_PAGE_TITLES[strippedLoc]}（${localeShortLabel(loc)}）`,
      locale: loc,
      localeShort: localeShortLabel(loc),
      slug: null,
      url: `${SITE_ORIGIN}${withSlash}`,
      isPost: false,
    };
  }
  return {
    title: withSlash,
    locale: loc,
    localeShort: localeShortLabel(loc),
    slug,
    url: `${SITE_ORIGIN}${withSlash}`,
    isPost: Boolean(slug),
  };
}

export function classifyGa4Source(sourceStr) {
  const raw = String(sourceStr || '').trim();
  const s = raw.toLowerCase();
  if (s.includes('juejin')) return { channel: '掘金引流', category: 'referral', platform: 'juejin' };
  if (s.includes('zhihu')) return { channel: '知乎引流', category: 'referral', platform: 'zhihu' };
  if (s.includes('dev.to') || s.includes('devto')) return { channel: 'Dev.to 引流', category: 'referral', platform: 'devto' };
  if (s.includes('qiita')) return { channel: 'Qiita 引流', category: 'referral', platform: 'qiita' };
  if (s.includes('zenn')) return { channel: 'Zenn 引流', category: 'referral', platform: 'zenn' };
  if (s.includes('cnblogs')) return { channel: '博客园引流', category: 'referral', platform: 'cnblogs' };
  if (s.includes('velog')) return { channel: 'Velog 引流', category: 'referral', platform: 'velog' };
  if (s.includes('habr')) return { channel: 'Habr 引流', category: 'referral', platform: 'habr' };
  if (s.includes('ithome') || s.includes('ithelp')) return { channel: 'iT邦幫忙引流', category: 'referral', platform: 'ithome' };
  if (s.includes('github')) return { channel: 'GitHub 引流', category: 'referral', platform: 'github' };
  if (s.includes('google') && s.includes('organic')) return { channel: 'Google 自然搜索', category: 'organic', platform: 'google' };
  if (s.includes('bing') && s.includes('organic')) return { channel: 'Bing 自然搜索', category: 'organic', platform: 'bing' };
  if (s.includes('baidu')) return { channel: '百度搜索', category: 'organic', platform: 'baidu' };
  if (s.includes('naver')) return { channel: 'Naver 搜索', category: 'organic', platform: 'naver' };
  if (s.includes('yandex')) return { channel: 'Yandex 搜索', category: 'organic', platform: 'yandex' };
  if (s.includes('duckduckgo')) return { channel: 'DuckDuckGo 搜索', category: 'organic', platform: 'duckduckgo' };
  if (s.includes('yahoo')) return { channel: 'Yahoo 搜索', category: 'organic', platform: 'yahoo' };
  if (/(chatgpt|openai|perplexity|claude\.ai|kimi|moonshot|metaso|doubao|deepseek)/.test(s)) {
    return { channel: raw.replace(/\s*\/\s*referral/i, ' AI 搜索'), category: 'ai', platform: 'ai' };
  }
  if (s.includes('organic')) return { channel: '搜索引擎自然流量', category: 'organic', platform: 'search' };
  if (s.includes('syndication') || s.includes('referral')) {
    return { channel: raw.replace(/\s*\/\s*(?:referral|syndication)/i, ' 外链引流'), category: 'referral', platform: 'other' };
  }
  if (s.includes('(direct)')) return { channel: '直接访问 / 书签', category: 'direct', platform: 'direct' };
  return { channel: raw || '其他来源', category: 'other', platform: 'other' };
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

export function formatDurationZh(seconds) {
  const sec = Math.max(0, Math.round(Number(seconds || 0)));
  if (sec < 60) return `${sec}秒`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}分${String(s).padStart(2, '0')}秒`;
}

export function parseDurationZhToSeconds(val) {
  if (typeof val === 'number') {
    return Number.isFinite(val) && val > 0 ? val : 0;
  }
  const str = String(val || '').trim();
  if (!str) return 0;
  if (/^\d+(?:\.\d+)?$/.test(str)) {
    const n = Number(str);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  const zhMatch = str.match(/^(?:(\d+)\s*(?:小时|小時|时|時))?\s*(?:(\d+)\s*分)?\s*(?:(\d+(?:\.\d+)?)\s*秒)?$/);
  if (zhMatch && (zhMatch[1] || zhMatch[2] || zhMatch[3])) {
    const h = Number(zhMatch[1] || 0);
    const m = Number(zhMatch[2] || 0);
    const s = Number(zhMatch[3] || 0);
    return Math.max(0, h * 3600 + m * 60 + s);
  }
  const colonMatch = str.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (colonMatch) {
    if (colonMatch[3] !== undefined) {
      return Number(colonMatch[1]) * 3600 + Number(colonMatch[2]) * 60 + Number(colonMatch[3]);
    }
    return Number(colonMatch[1]) * 60 + Number(colonMatch[2]);
  }
  return 0;
}

function parsePercentNumber(val) {
  if (typeof val === 'number') {
    return Number.isFinite(val) && val > 0 ? Math.min(100, val) : 0;
  }
  const cleaned = String(val || '').trim().replace(/%$/, '').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? Math.min(100, n) : 0;
}

export function normalizeGa4Events(rawEvents) {
  const src = rawEvents && typeof rawEvents === 'object' ? rawEvents : {};
  const result = {};
  for (const name of GA4_CUSTOM_EVENT_NAMES) {
    const n = Number(src[name] || 0);
    result[name] = Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  }
  return result;
}

export function mergeGa4Channels(sources) {
  if (!Array.isArray(sources) || sources.length === 0) return [];
  const groups = new Map();

  for (const row of sources) {
    if (!row || typeof row !== 'object') continue;
    const sourceLabel = String(row.source || row.sourceMedium || '').trim();
    const cls = classifyGa4Source(sourceLabel);
    const platform = row.platform || cls.platform;
    const channel = row.channel || cls.channel;
    const category = row.category || cls.category;

    const groupKey =
      platform === 'other' || platform === 'ai' || platform === 'search'
        ? `${platform}:${String(channel || sourceLabel).toLowerCase()}`
        : `platform:${platform}`;

    const rawSessions = Number(row.sessions || 0);
    const sessions = Number.isFinite(rawSessions) && rawSessions > 0 ? rawSessions : 0;
    const ratePct = parsePercentNumber(row.engagementRate);
    const rawEngaged = row.engagedSessions != null ? Number(row.engagedSessions) : NaN;
    const effectiveEngaged = Number.isFinite(rawEngaged) && (rawEngaged > 0 || ratePct === 0)
      ? Math.min(sessions, Math.max(0, rawEngaged))
      : (sessions * ratePct) / 100;
    const durSec =
      typeof row.avgDurationSec === 'number' && Number.isFinite(row.avgDurationSec) && row.avgDurationSec >= 0
        ? row.avgDurationSec
        : parseDurationZhToSeconds(row.avgDuration);
    const rawEvents = Number(row.events || 0);
    const events = Number.isFinite(rawEvents) && rawEvents > 0 ? rawEvents : 0;

    let acc = groups.get(groupKey);
    if (!acc) {
      acc = {
        platform,
        channel,
        category,
        sessions: 0,
        engagedSessions: 0,
        weightedDurationSum: 0,
        events: 0,
        sources: [],
      };
      groups.set(groupKey, acc);
    }

    acc.sessions += sessions;
    acc.engagedSessions += effectiveEngaged;
    acc.weightedDurationSum += durSec * sessions;
    acc.events += events;
    if (sourceLabel && !acc.sources.includes(sourceLabel)) {
      acc.sources.push(sourceLabel);
    }
  }

  return Array.from(groups.values())
    .map(g => {
      const engagementRatePct = g.sessions > 0
        ? Number(Math.min(100, (g.engagedSessions / g.sessions) * 100).toFixed(1))
        : 0;
      const avgDurationSec = g.sessions > 0
        ? Math.round(g.weightedDurationSum / g.sessions)
        : 0;
      return {
        platform: g.platform,
        channel: g.channel,
        category: g.category,
        sessions: g.sessions,
        engagedSessions: Math.round(g.engagedSessions),
        engagementRatePct,
        engagementRate: `${engagementRatePct}%`,
        avgDurationSec,
        avgDuration: formatDurationZh(avgDurationSec),
        events: g.events,
        sources: g.sources,
        sourceCount: g.sources.length,
      };
    })
    .sort((a, b) => (
      b.sessions - a.sessions ||
      b.engagementRatePct - a.engagementRatePct ||
      b.avgDurationSec - a.avgDurationSec ||
      a.channel.localeCompare(b.channel)
    ));
}

export function decodeHtmlEntitiesSimple(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseIthomeArticlesHtml(html) {
  if (!html || /Just a moment\.\.\.|_cf_chl_opt|challenge-platform/i.test(html)) {
    return null;
  }
  const items = [];
  const seen = new Set();
  const cardRe = /<div[^>]*class="[^"]*qa-list[^"]*"[^>]*>([\s\S]*?)(?=<div[^>]*class="[^"]*qa-list\b|<\/section>|<ul[^>]*class="[^"]*pagination|$)/gi;
  for (const m of html.matchAll(cardRe)) {
    const block = m[1];
    const linkM = block.match(/<a[^>]*href="(https:\/\/ithelp\.ithome\.com\.tw\/articles\/(\d+))"[^>]*>([\s\S]*?)<\/a>/i);
    if (!linkM) continue;
    const url = linkM[1].trim();
    const id = linkM[2].trim();
    if (seen.has(id)) continue;
    seen.add(id);
    const title = decodeHtmlEntitiesSimple(linkM[3].replace(/<[^>]+>/g, ''));
    if (!title) continue;
    const dateM = block.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
    const viewsM =
      block.match(/(\d[\d,]*)\s*(?:瀏覽|views?)/i) ||
      block.match(/qa-condition__count[^>]*>\s*(\d[\d,]*)\s*<\/[^>]+>\s*(?:<[^>]+>\s*)*(?:瀏覽|views?)/i);
    const likesM =
      block.match(/(\d[\d,]*)\s*(?:Like|讚)/i) ||
      block.match(/qa-condition__count[^>]*>\s*(\d[\d,]*)\s*<\/[^>]+>\s*(?:<[^>]+>\s*)*(?:Like|讚)/i);
    items.push({
      id,
      title,
      url,
      publishedAt: dateM ? dateM[1] : '',
      views: viewsM ? Number(viewsM[1].replace(/,/g, '')) : 0,
      likes: likesM ? Number(likesM[1].replace(/,/g, '')) : 0,
    });
  }
  if (items.length === 0) {
    for (const m of html.matchAll(/<a[^>]*href="(https:\/\/ithelp\.ithome\.com\.tw\/articles\/(\d+))"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const url = m[1].trim();
      const id = m[2].trim();
      if (seen.has(id)) continue;
      const title = decodeHtmlEntitiesSimple(m[3].replace(/<[^>]+>/g, ''));
      if (!title || title.length < 4) continue;
      seen.add(id);
      items.push({ id, title, url, publishedAt: '', views: 0, likes: 0 });
    }
  }
  return items.length > 0 ? items : null;
}

function extractRssXmlText(raw) {
  const str = String(raw || '').trim();
  if (!str) return '';
  const cdataM = str.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  if (cdataM) return cdataM[1].replace(/\s+/g, ' ').trim();
  return decodeHtmlEntitiesSimple(str.replace(/&apos;/g, "'"));
}

export function parseVelogRssXml(xml) {
  if (!xml || typeof xml !== 'string' || !/<(?:rss|channel|item)\b/i.test(xml)) {
    return null;
  }
  const items = [];
  const seenUrls = new Set();
  for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const block = m[1];
    const titleM = block.match(/<title>([\s\S]*?)<\/title>/i);
    const linkM = block.match(/<link>([\s\S]*?)<\/link>/i);
    const guidM = block.match(/<guid\b[^>]*>([\s\S]*?)<\/guid>/i);
    const pubM =
      block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) ||
      block.match(/<dc:date>([\s\S]*?)<\/dc:date>/i);

    const title = extractRssXmlText(titleM?.[1] || '');
    let url = extractRssXmlText(linkM?.[1] || '');
    if (!url) {
      const guidVal = extractRssXmlText(guidM?.[1] || '');
      if (/^https?:\/\//i.test(guidVal)) url = guidVal;
    }
    if (!title || !url || seenUrls.has(url)) continue;
    seenUrls.add(url);

    let publishedAt = '';
    const rawDate = extractRssXmlText(pubM?.[1] || '');
    if (rawDate) {
      const dt = new Date(rawDate);
      if (Number.isFinite(dt.getTime())) publishedAt = dt.toISOString().slice(0, 10);
    }
    items.push({ title, url, publishedAt, likes: 0, comments: 0, source: 'rss' });
  }
  Object.defineProperty(items, 'source', { value: 'rss', enumerable: false });
  return items;
}

export async function fetchVelogRssSafe(username, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetchImpl(`https://v2.velog.io/rss/${encodeURIComponent(username)}`, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'hippo0913-dashboard/1.0',
        Accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
    });
    if (!res.ok) return null;
    const xml = await res.text();
    return parseVelogRssXml(xml);
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchVelogPostsSafe(username, fetchImpl = fetch) {
  const all = [];
  const seenIds = new Set();
  let cursor = null;
  let graphqlFailedOnFirstPage = false;
  try {
    for (let page = 0; page < 50; page += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      let posts;
      try {
        const res = await fetchImpl('https://v2.velog.io/graphql', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'hippo0913-dashboard/1.0',
          },
          body: JSON.stringify({
            query: 'query($username:String!, $cursor:ID){ posts(username:$username, cursor:$cursor, limit:100){ id title url_slug likes comments_count released_at } }',
            variables: { username, cursor },
          }),
        });
        if (!res.ok) {
          if (page > 0) {
            Object.defineProperty(all, 'source', { value: 'graphql', enumerable: false });
            return all;
          }
          graphqlFailedOnFirstPage = true;
          break;
        }
        const json = await res.json();
        posts = json?.data?.posts;
      } finally {
        clearTimeout(timer);
      }
      if (!Array.isArray(posts)) {
        if (page > 0) {
          Object.defineProperty(all, 'source', { value: 'graphql', enumerable: false });
          return all;
        }
        graphqlFailedOnFirstPage = true;
        break;
      }
      if (posts.length === 0) break;

      const lastId = posts[posts.length - 1]?.id != null ? String(posts[posts.length - 1].id).trim() : '';
      let sawDuplicateId = false;
      let added = 0;
      for (const a of posts) {
        const id = a?.id != null ? String(a.id).trim() : '';
        if (id) {
          if (seenIds.has(id)) {
            sawDuplicateId = true;
            continue;
          }
          seenIds.add(id);
        }
        all.push({
          title: String(a.title || '').trim(),
          url: `https://velog.io/@${username}/${encodeURIComponent(a.url_slug || '')}`,
          publishedAt: String(a.released_at || '').slice(0, 10),
          likes: Number(a.likes || 0),
          comments: Number(a.comments_count || 0),
        });
        added += 1;
      }
      if (added === 0 || sawDuplicateId || !lastId || lastId === cursor) break;
      cursor = lastId;
    }
  } catch (_) {
    if (all.length > 0) {
      Object.defineProperty(all, 'source', { value: 'graphql', enumerable: false });
      return all;
    }
    graphqlFailedOnFirstPage = true;
  }
  if (graphqlFailedOnFirstPage) {
    return fetchVelogRssSafe(username, fetchImpl);
  }
  Object.defineProperty(all, 'source', { value: 'graphql', enumerable: false });
  return all;
}

export async function fetchHabrRssSafe(username) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(`https://habr.com/ru/rss/users/${username}/publications/articles/?fl=ru`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'hippo0913-dashboard/1.0' },
    });
    if (!res.ok) return null;
    const xml = await res.text();
    const items = [];
    for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
      const block = m[1];
      const titleM = block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
      const linkM = block.match(/<link>([\s\S]*?)<\/link>/i);
      const pubM = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
      const title = (titleM?.[1] || '').trim();
      const url = (linkM?.[1] || '').trim();
      if (!title || !url) continue;
      let publishedAt = '';
      if (pubM?.[1]) {
        const dt = new Date(pubM[1]);
        if (Number.isFinite(dt.getTime())) publishedAt = dt.toISOString().slice(0, 10);
      }
      items.push({ title, url, publishedAt, likes: 0, comments: 0 });
    }
    return items;
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchIthomePublicSafe(uid) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(`https://ithelp.ithome.com.tw/users/${uid}/articles`, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    if (!res.ok) return null;
    const html = await res.text();
    return parseIthomeArticlesHtml(html);
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJsonSafe(url, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'hippo0913-dashboard/2.0', ...extraHeaders },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPaginatedJsonArraySafe(urlForPage, extraHeaders = {}, maxPages = 10, pageSize = 100) {
  const all = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const batch = await fetchJsonSafe(urlForPage(page), extraHeaders);
    if (!Array.isArray(batch)) {
      return page > 1 ? all : null;
    }
    all.push(...batch);
    if (batch.length < pageSize) break;
  }
  return all;
}

export async function fetchZennArticlesSafe(username, maxPages = 10) {
  const all = [];
  let page = 1;
  for (let i = 0; i < maxPages; i += 1) {
    const data = await fetchJsonSafe(
      `https://zenn.dev/api/articles?username=${encodeURIComponent(username)}&order=latest&count=100&page=${page}`
    );
    if (!data || !Array.isArray(data.articles)) {
      return i > 0 ? all : null;
    }
    all.push(...data.articles);
    if (!data.next_page || data.articles.length === 0) break;
    page = data.next_page;
  }
  return all;
}

export function resolveGithubToken() {
  const fromEnv =
    loadSecretFromEnvOrFile('GH_STATS_TOKEN') ||
    loadSecretFromEnvOrFile('GH_TOKEN') ||
    loadSecretFromEnvOrFile('GITHUB_TOKEN');
  if (fromEnv) return fromEnv;
  try {
    return execFileSync('gh', ['auth', 'token'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    }).trim();
  } catch (_) {
    return '';
  }
}

export async function fetchAwesomePrsStatus(offline, prevPrs) {
  const prevById = new Map((Array.isArray(prevPrs) ? prevPrs : []).map((p) => [p.id, p]));
  const token = offline ? '' : resolveGithubToken();
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const results = [];
  for (const cfg of AWESOME_TRACKED_PRS) {
    const prev = prevById.get(cfg.id) || null;
    const url = `https://github.com/${cfg.owner}/${cfg.repo}/pull/${cfg.number}`;
    let data = null;
    if (!offline) {
      data = await fetchJsonSafe(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}/pulls/${cfg.number}`, headers);
    }
    if (data && typeof data.state === 'string') {
      const merged = Boolean(data.merged || data.merged_at);
      results.push({
        id: cfg.id,
        kit: cfg.kit,
        listLabel: cfg.listLabel,
        number: cfg.number,
        url: data.html_url || url,
        state: merged ? 'merged' : data.state,
        merged,
        comments: Number(data.comments || 0),
        reviewComments: Number(data.review_comments || 0),
        totalDiscussion: Number(data.comments || 0) + Number(data.review_comments || 0),
        updatedAt: data.updated_at ? String(data.updated_at).slice(0, 10) : (prev?.updatedAt || ''),
        mergedAt: data.merged_at ? String(data.merged_at).slice(0, 10) : null,
      });
    } else if (prev) {
      results.push(prev);
    } else {
      results.push({
        id: cfg.id,
        kit: cfg.kit,
        listLabel: cfg.listLabel,
        number: cfg.number,
        url,
        state: 'open',
        merged: false,
        comments: 0,
        reviewComments: 0,
        totalDiscussion: 0,
        updatedAt: '',
        mergedAt: null,
      });
    }
  }
  return results;
}

const AWESOME_WATCH_GRAPHQL_QUERY =
  'query($owner:String!, $name:String!){ repository(owner:$owner, name:$name){ interactionAbility { limit origin expiresAt } } }';

async function fetchGithubGraphqlInteractionAbility(owner, repo, token, fetchFn, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn('https://api.github.com/graphql', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'User-Agent': 'hippo0913-dashboard/2.0',
        'Content-Type': 'application/json',
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        query: AWESOME_WATCH_GRAPHQL_QUERY,
        variables: { owner, name: repo },
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json || typeof json !== 'object') return null;
    if (Array.isArray(json.errors) && json.errors.length > 0) return null;
    const repoObj = json.data?.repository;
    if (!repoObj || typeof repoObj !== 'object' || !('interactionAbility' in repoObj)) {
      return null;
    }
    const ia = repoObj.interactionAbility;
    if (ia !== null && typeof ia !== 'object') return null;
    const limit = ia && typeof ia.limit === 'string' && ia.limit.trim()
      ? ia.limit.trim()
      : 'NO_LIMIT';
    return {
      status: limit === 'COLLABORATORS_ONLY' ? 'restricted' : 'open',
      limit,
      origin: ia?.origin || null,
      expiresAt: ia?.expiresAt || null,
    };
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchGithubPublicIssuesSafe(owner, repo, fetchFn, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues?state=all&per_page=10`,
      {
        signal: controller.signal,
        headers: {
          'User-Agent': 'hippo0913-dashboard/2.0',
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      }
    );
    if (!res.ok) return null;
    const json = await res.json();
    return Array.isArray(json) ? json : null;
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function findExternalIssueAfterBaseline(issues, baselineIssueNumber, baselineCreatedAt) {
  const baseNum = Number(baselineIssueNumber || 0);
  const baseMs = Date.parse(String(baselineCreatedAt || ''));
  if (!Number.isFinite(baseNum) || !Number.isFinite(baseMs)) return null;

  let matched = null;
  for (const issue of issues) {
    if (!issue || typeof issue !== 'object') continue;
    if (issue.pull_request) continue;
    if (issue.author_association !== 'NONE') continue;
    const num = Number(issue.number);
    if (!Number.isFinite(num) || num <= baseNum) continue;
    const createdMs = Date.parse(String(issue.created_at || ''));
    if (!Number.isFinite(createdMs) || createdMs <= baseMs) continue;
    if (!matched || num > Number(matched.number)) {
      matched = issue;
    }
  }
  return matched;
}

export async function fetchAwesomeWatchListsStatus(offline, prevWatchLists, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const prevById = new Map(
    (Array.isArray(prevWatchLists) ? prevWatchLists : [])
      .filter((item) => item && typeof item === 'object' && item.id)
      .map((item) => [item.id, item])
  );
  const fetchFn = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : globalThis.fetch;
  const lists = Array.isArray(opts.lists) ? opts.lists : AWESOME_WATCH_LISTS;
  const timeoutMs =
    Number.isFinite(Number(opts.timeoutMs)) && Number(opts.timeoutMs) > 0
      ? Number(opts.timeoutMs)
      : 9000;
  const nowDate = opts.now instanceof Date ? opts.now : (opts.now ? new Date(opts.now) : new Date());
  const checkedAt = Number.isFinite(nowDate.getTime()) ? nowDate.toISOString() : new Date().toISOString();
  const token = offline
    ? ''
    : (opts.token !== undefined ? String(opts.token || '').trim() : resolveGithubToken());

  const results = [];
  for (const cfg of lists) {
    const prev = prevById.get(cfg.id) || null;
    const url = `https://github.com/${cfg.owner}/${cfg.repo}`;
    const submitUrl = cfg.submitUrl || `${url}/issues/new/choose`;
    const baseFields = {
      id: cfg.id,
      owner: cfg.owner,
      repo: cfg.repo,
      kit: cfg.kit,
      listLabel: cfg.listLabel,
      url,
      submitUrl,
    };

    let resolved = null;
    if (!offline && typeof fetchFn === 'function') {
      if (token) {
        const gql = await fetchGithubGraphqlInteractionAbility(cfg.owner, cfg.repo, token, fetchFn, timeoutMs);
        if (gql) {
          resolved = {
            ...baseFields,
            status: gql.status,
            limit: gql.limit,
            origin: gql.origin,
            expiresAt: gql.expiresAt,
            source: 'graphql',
            checkedAt,
            evidenceIssue: null,
          };
        }
      }
      if (!resolved) {
        const issues = await fetchGithubPublicIssuesSafe(cfg.owner, cfg.repo, fetchFn, timeoutMs);
        if (Array.isArray(issues)) {
          const hit = findExternalIssueAfterBaseline(
            issues,
            cfg.baselineIssueNumber,
            cfg.baselineCreatedAt
          );
          resolved = {
            ...baseFields,
            status: hit ? 'open' : 'restricted',
            limit: null,
            origin: null,
            expiresAt: null,
            source: 'rest',
            checkedAt,
            evidenceIssue: hit
              ? {
                  number: Number(hit.number),
                  createdAt: String(hit.created_at || ''),
                  url: hit.html_url || `${url}/issues/${hit.number}`,
                }
              : null,
          };
        }
      }
    }

    if (resolved) {
      results.push(resolved);
    } else if (prev) {
      results.push({
        ...baseFields,
        ...prev,
      });
    } else {
      results.push({
        ...baseFields,
        status: 'unknown',
        limit: null,
        origin: null,
        expiresAt: null,
        source: offline ? 'offline' : 'unavailable',
        checkedAt: '',
        evidenceIssue: null,
      });
    }
  }
  return results;
}

export async function fetchGithubReposStats(offline, prevGithub) {
  const prevByName = new Map(((prevGithub && prevGithub.repos) || []).map((r) => [r.name, r]));
  const token = offline ? '' : resolveGithubToken();
  const baseHeaders = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) baseHeaders.Authorization = `Bearer ${token}`;

  const repos = [];
  for (const cfg of GITHUB_TRACKED_REPOS) {
    const fullName = `${cfg.owner}/${cfg.repo}`;
    const prev = prevByName.get(cfg.repo) || null;
    const baseUrl = `https://github.com/${fullName}`;
    let meta = null;
    let views = null;
    let clones = null;

    if (!offline) {
      const reqs = [fetchJsonSafe(`https://api.github.com/repos/${fullName}`, baseHeaders)];
      if (token) {
        reqs.push(fetchJsonSafe(`https://api.github.com/repos/${fullName}/traffic/views`, baseHeaders));
        reqs.push(fetchJsonSafe(`https://api.github.com/repos/${fullName}/traffic/clones`, baseHeaders));
      }
      const res = await Promise.all(reqs);
      meta = res[0] || null;
      views = res[1] || null;
      clones = res[2] || null;
    }

    const stars = meta && typeof meta.stargazers_count === 'number' ? meta.stargazers_count : Number(prev?.stars || 0);
    const forks = meta && typeof meta.forks_count === 'number' ? meta.forks_count : Number(prev?.forks || 0);
    const openIssues = meta && typeof meta.open_issues_count === 'number' ? meta.open_issues_count : Number(prev?.openIssues || 0);
    const pushedAt = meta?.pushed_at ? String(meta.pushed_at).slice(0, 10) : (prev?.pushedAt || '');
    const views14d = views && typeof views.count === 'number' ? views.count : Number(prev?.views14d || 0);
    const uniqueVisitors14d = views && typeof views.uniques === 'number' ? views.uniques : Number(prev?.uniqueVisitors14d || 0);
    const clones14d = clones && typeof clones.count === 'number' ? clones.count : Number(prev?.clones14d || 0);
    const uniqueCloners14d = clones && typeof clones.uniques === 'number' ? clones.uniques : Number(prev?.uniqueCloners14d || 0);

    repos.push({
      fullName,
      name: cfg.repo,
      label: cfg.label,
      role: cfg.role,
      url: meta?.html_url || baseUrl,
      stargazersUrl: `${baseUrl}/stargazers`,
      trafficUrl: `${baseUrl}/graphs/traffic`,
      stars,
      forks,
      openIssues,
      views14d,
      uniqueVisitors14d,
      clones14d,
      uniqueCloners14d,
      isBlogSite: Boolean(cfg.isBlogSite),
      pushedAt,
      trafficAvailable: Boolean(views) || Boolean(prev?.trafficAvailable),
    });
  }

  const kitRepos = repos.filter((r) => !r.isBlogSite);
  const totals = {
    repos: repos.length,
    kitRepos: kitRepos.length,
    stars: repos.reduce((s, r) => s + r.stars, 0),
    forks: repos.reduce((s, r) => s + r.forks, 0),
    views14d: repos.reduce((s, r) => s + r.views14d, 0),
    uniqueVisitors14d: repos.reduce((s, r) => s + r.uniqueVisitors14d, 0),
    kitViews14d: kitRepos.reduce((s, r) => s + r.views14d, 0),
    kitUniqueVisitors14d: kitRepos.reduce((s, r) => s + r.uniqueVisitors14d, 0),
    clones14d: repos.reduce((s, r) => s + r.clones14d, 0),
    uniqueCloners14d: repos.reduce((s, r) => s + r.uniqueCloners14d, 0),
    kitClones14d: kitRepos.reduce((s, r) => s + r.clones14d, 0),
    kitUniqueCloners14d: kitRepos.reduce((s, r) => s + r.uniqueCloners14d, 0),
  };

  return { totals, repos };
}

export function buildOpportunityAdvice(page) {
  const pos = Number(page.position || 0);
  if (pos > 0 && pos <= 10) {
    return `已进第 1 页（平均第 ${pos.toFixed(1)} 位）但暂无点击，优先打磨标题吸引力与前 80 字摘要`;
  }
  if (pos > 10 && pos <= 20) {
    return `排在第 2 页边缘（第 ${pos.toFixed(1)} 位），补强首屏直答、FAQ 问答与站内互链冲刺首页`;
  }
  return `已有 ${page.impressions} 次曝光但排名偏后（第 ${pos.toFixed(1)} 位），适合补充高频长尾词与实操案例`;
}

export function calcDelta(current, baseline) {
  if (baseline === null || baseline === undefined) return null;
  const diff = Number(current || 0) - Number(baseline || 0);
  const pct = baseline > 0 ? Number(((diff / baseline) * 100).toFixed(1)) : null;
  return { diff, pct };
}

export function buildDeltaBlock(todayRec, baseRec, label) {
  if (!baseRec) return null;
  return {
    baseDate: baseRec.date,
    label,
    totalViews: calcDelta(todayRec.totalViews, baseRec.totalViews),
    blogViews: calcDelta(todayRec.blogViews, baseRec.blogViews),
    activeUsers: calcDelta(todayRec.activeUsers, baseRec.activeUsers),
    gscIndexed: calcDelta(todayRec.gscIndexed, baseRec.gscIndexed),
    gscImpressions: calcDelta(todayRec.gscImpressions, baseRec.gscImpressions),
    gscClicks: calcDelta(todayRec.gscClicks, baseRec.gscClicks),
    totalImpressions: calcDelta(todayRec.totalImpressions, baseRec.totalImpressions),
    totalInteractions: calcDelta(todayRec.totalInteractions, baseRec.totalInteractions),
    totalPublished: calcDelta(todayRec.totalPublished, baseRec.totalPublished),
  };
}
