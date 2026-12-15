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

import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const QUEUE_PATH = path.join(REPO_ROOT, 'republish', 'publish-queue.json');
const SNAPSHOT_PATH = path.join(REPO_ROOT, 'tools', 'analytics-snapshot.json');
const HISTORY_PATH = path.join(REPO_ROOT, 'tools', 'analytics-history.json');
const LOGS_DIR = path.join(REPO_ROOT, 'republish', 'automation', 'logs');
const OUT_PATH = path.join(REPO_ROOT, 'source', 'stats', 'data.json');

const SERIES_LABELS = {
  'antigravity': 'Antigravity 实战',
  'antigravity-advanced': 'AGY 进阶工程',
  'claude-code': 'Claude Code 入门',
  'claude-code-advanced': 'Claude Code 进阶',
  'claude-code-official': 'Claude 官方精读',
  'ubuntu-gnome': 'Ubuntu 工作站',
  'harness-engineering': 'Agent Harness 工程化',
  'linux-tools': 'Linux 工具',
  'ai-tools': 'AI 工具与架构',
};

const SERIES_PILLARS = [
  { id: 'antigravity', name: 'Antigravity 基础实战', desc: '15 篇手册 + FAQ + 对比目录' },
  { id: 'antigravity-advanced', name: 'AGY 进阶工程', desc: '6 篇硬核改造与多会话隔离' },
  { id: 'harness-engineering', name: 'Agent Harness 工程化', desc: '5 篇搭建、工作流、Evals 与避坑笔记' },
  { id: 'claude-code', name: 'Claude Code 与 AI 工具', desc: '入门实践、进阶避坑与官方精读' },
  { id: 'ubuntu-gnome', name: 'Ubuntu 开发工作站', desc: '暗色毛玻璃美化与全栈工具对齐' },
];

const LOCALE_META = [
  { code: 'zh-CN', label: '简体中文', short: '中文', prefix: '/' },
  { code: 'en', label: 'English', short: 'EN', prefix: '/en/' },
  { code: 'ja', label: '日本語', short: 'JA', prefix: '/ja/' },
  { code: 'ko', label: '한국어', short: 'KO', prefix: '/ko/' },
  { code: 'zh-TW', label: '繁體中文', short: '繁中', prefix: '/zh-tw/' },
  { code: 'es', label: 'Español', short: 'ES', prefix: '/es/' },
  { code: 'fr', label: 'Français', short: 'FR', prefix: '/fr/' },
  { code: 'ru', label: 'Русский', short: 'RU', prefix: '/ru/' },
];

const GITHUB_TRACKED_REPOS = [
  {
    owner: 'hippo0913',
    repo: 'hippo0913.github.io',
    label: '博客主站源码',
    role: 'Hexo 8 语种博客与自动部署仓库',
    isBlogSite: true,
  },
  {
    owner: 'hippo0913',
    repo: 'agy-multi-session-kit',
    label: 'AGY 多会话工具',
    role: 'Antigravity 并行会话隔离与安全拦截脚本',
  },
  {
    owner: 'hippo0913',
    repo: 'ubuntu-dev-workstation-kit',
    label: 'Ubuntu 工作站',
    role: 'GNOME 毛玻璃、字体输入法与 Vim 9 模块化配置',
  },
  {
    owner: 'hippo0913',
    repo: 'agent-harness-starter',
    label: 'Agent Harness 模板',
    role: '规则索引、OS 沙箱、Hooks 与防作弊最小脚手架',
  },
];

const AWESOME_TRACKED_PRS = [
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
];

const STATIC_PAGE_TITLES = {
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

function detectLocale(urlOrPath) {
  const p = String(urlOrPath || '').replace(/^https?:\/\/[^/]+/, '').split(/[?#]/)[0];
  for (const loc of LOCALE_META) {
    if (loc.code !== 'zh-CN' && (p === loc.prefix.slice(0, -1) || p.startsWith(loc.prefix))) {
      return loc.code;
    }
  }
  return 'zh-CN';
}

function localeShortLabel(code) {
  const found = LOCALE_META.find(l => l.code === code);
  return found ? found.short : code;
}

function extractSlugFromUrl(urlOrPath) {
  const p = String(urlOrPath || '')
    .replace(/^https?:\/\/[^/]+/, '')
    .split(/[?#]/)[0]
    .replace(/^\/(?:en|ja|ko|zh-tw|es|fr|ru)\//, '/')
    .replace(/\/+$/, '');
  const m = p.match(/^\/\d{4}\/\d{2}\/\d{2}\/(?:[^/]+\/)*([^/]+)$/);
  return m ? m[1] : null;
}

function seriesLabel(seriesKey, sourcePath) {
  if (seriesKey && SERIES_LABELS[seriesKey]) return SERIES_LABELS[seriesKey];
  if (String(sourcePath || '').includes('harness-engineering/')) return 'Agent Harness 工程化';
  if (String(sourcePath || '').includes('official-docs/')) return 'Claude 官方精读';
  if (String(sourcePath || '').includes('ubuntu-gnome/')) return 'Ubuntu 工作站';
  if (String(sourcePath || '').includes('antigravity/')) return 'Antigravity 实战';
  if (String(sourcePath || '').includes('ai-tools/')) return 'AI 工具与架构';
  return '技术专栏';
}

function pillarIdForSeries(seriesKey, sourcePath) {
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

function humanizeGa4Page(rawPath, articleMap) {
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
      url: `https://hippo0913.com${withSlash}`,
      isPost: true,
    };
  }
  if (STATIC_PAGE_TITLES[withSlash]) {
    return {
      title: STATIC_PAGE_TITLES[withSlash],
      locale: loc,
      localeShort: localeShortLabel(loc),
      slug: null,
      url: `https://hippo0913.com${withSlash}`,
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
      url: `https://hippo0913.com${withSlash}`,
      isPost: false,
    };
  }
  return {
    title: withSlash,
    locale: loc,
    localeShort: localeShortLabel(loc),
    slug,
    url: `https://hippo0913.com${withSlash}`,
    isPost: Boolean(slug),
  };
}

function classifyGa4Source(sourceStr) {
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
  if (s.includes('syndication') || s.includes('referral')) return { channel: raw.replace(/\s*\/\s*referral/i, ' 外链引流'), category: 'referral', platform: 'other' };
  if (s.includes('(direct)')) return { channel: '直接访问 / 书签', category: 'direct', platform: 'direct' };
  return { channel: raw || '其他来源', category: 'other', platform: 'other' };
}

async function fetchVelogPostsSafe(username) {
  const all = [];
  let cursor = null;
  try {
    for (let page = 0; page < 10; page += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      let posts;
      try {
        const res = await fetch('https://v2.velog.io/graphql', {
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
        if (!res.ok) return page > 0 ? all : null;
        const json = await res.json();
        posts = json?.data?.posts;
      } finally {
        clearTimeout(timer);
      }
      if (!Array.isArray(posts)) return page > 0 ? all : null;
      for (const a of posts) {
        all.push({
          title: String(a.title || '').trim(),
          url: `https://velog.io/@${username}/${encodeURIComponent(a.url_slug || '')}`,
          publishedAt: String(a.released_at || '').slice(0, 10),
          likes: Number(a.likes || 0),
          comments: Number(a.comments_count || 0),
        });
      }
      if (posts.length < 100 || !posts[posts.length - 1]?.id) break;
      cursor = posts[posts.length - 1].id;
    }
    return all;
  } catch (_) {
    return all.length > 0 ? all : null;
  }
}

async function fetchHabrRssSafe(username) {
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

function decodeHtmlEntitiesSimple(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchIthomePublicSafe(uid) {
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
    // Respect Cloudflare challenge gracefully without bypassing
    if (/Just a moment\.\.\.|_cf_chl_opt|challenge-platform/i.test(html)) {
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
      const viewsM = block.match(/(\d[\d,]*)\s*(?:瀏覽|views?)/i) || block.match(/qa-condition__count[^>]*>\s*(\d[\d,]*)\s*<[\s\S]{0,80}?瀏覽/i);
      const likesM = block.match(/(\d[\d,]*)\s*(?:Like|讚)/i) || block.match(/qa-condition__count[^>]*>\s*(\d[\d,]*)\s*<[\s\S]{0,80}?Like/i);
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
      // Fallback looser anchor scan on non-challenge profile HTML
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
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAwesomePrsStatus(offline, prevPrs) {
  const prevById = new Map((Array.isArray(prevPrs) ? prevPrs : []).map(p => [p.id, p]));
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

async function fetchJsonSafe(url, extraHeaders = {}) {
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

async function fetchPaginatedJsonArraySafe(urlForPage, extraHeaders = {}, maxPages = 10, pageSize = 100) {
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

async function fetchZennArticlesSafe(username, maxPages = 10) {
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

function readSecretFromEnvOrFile(name) {
  if (process.env[name]) return process.env[name].trim();
  const secretsPath = path.join(os.homedir(), '.env.secrets');
  if (!fs.existsSync(secretsPath)) return '';
  for (const rawLine of fs.readFileSync(secretsPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^export\s+/, '');
    if (!line || line.startsWith('#') || !line.startsWith(`${name}=`)) continue;
    return line.slice(name.length + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return '';
}

function resolveGithubToken() {
  const fromEnv = readSecretFromEnvOrFile('GH_STATS_TOKEN')
    || readSecretFromEnvOrFile('GH_TOKEN')
    || readSecretFromEnvOrFile('GITHUB_TOKEN');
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

async function fetchGithubReposStats(offline, prevGithub) {
  const prevByName = new Map(((prevGithub && prevGithub.repos) || []).map(r => [r.name, r]));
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

    const stars = meta && typeof meta.stargazers_count === 'number'
      ? meta.stargazers_count
      : Number(prev?.stars || 0);
    const forks = meta && typeof meta.forks_count === 'number'
      ? meta.forks_count
      : Number(prev?.forks || 0);
    const openIssues = meta && typeof meta.open_issues_count === 'number'
      ? meta.open_issues_count
      : Number(prev?.openIssues || 0);
    const pushedAt = meta?.pushed_at
      ? String(meta.pushed_at).slice(0, 10)
      : (prev?.pushedAt || '');
    const views14d = views && typeof views.count === 'number'
      ? views.count
      : Number(prev?.views14d || 0);
    const uniqueVisitors14d = views && typeof views.uniques === 'number'
      ? views.uniques
      : Number(prev?.uniqueVisitors14d || 0);
    const clones14d = clones && typeof clones.count === 'number'
      ? clones.count
      : Number(prev?.clones14d || 0);
    const uniqueCloners14d = clones && typeof clones.uniques === 'number'
      ? clones.uniques
      : Number(prev?.uniqueCloners14d || 0);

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

  const kitRepos = repos.filter(r => !r.isBlogSite);
  const totals = {
    repos: repos.length,
    kitRepos: kitRepos.length,
    stars: repos.reduce((s, r) => s + r.stars, 0),
    forks: repos.reduce((s, r) => s + r.forks, 0),
    views14d: repos.reduce((s, r) => s + r.views14d, 0),
    uniqueVisitors14d: repos.reduce((s, r) => s + r.uniqueVisitors14d, 0),
    clones14d: repos.reduce((s, r) => s + r.clones14d, 0),
    uniqueCloners14d: repos.reduce((s, r) => s + r.uniqueCloners14d, 0),
    kitClones14d: kitRepos.reduce((s, r) => s + r.clones14d, 0),
    kitUniqueCloners14d: kitRepos.reduce((s, r) => s + r.uniqueCloners14d, 0),
  };

  return { totals, repos };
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
  const bingHomeOk = /Indexed successfully|已成功编入索引|Bing Webmaster Tools\s*\|\s*已收录/i.test(txt) ? true : null;
  const bingSiteM = txt.match(/Indexed URLs[：:\s]*(\d+)/i) || txt.match(/Site Explorer[^0-9]*?(\d+)\s*页/);
  return {
    logFile: latest,
    gscIndexed: gscM ? Number(gscM[1]) : null,
    bingHomepageIndexed: bingHomeOk,
    bingSiteExplorerIndexed: bingSiteM ? Number(bingSiteM[1]) : null,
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

function calcDelta(current, baseline) {
  if (baseline === null || baseline === undefined) return null;
  const diff = Number(current || 0) - Number(baseline || 0);
  const pct = baseline > 0 ? Number(((diff / baseline) * 100).toFixed(1)) : null;
  return { diff, pct };
}

function buildDeltaBlock(todayRec, baseRec, label) {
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

async function main() {
  const offline = process.argv.includes('--offline');
  const noHistory = process.argv.includes('--no-history');
  const snapshot = fs.existsSync(SNAPSHOT_PATH)
    ? JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'))
    : {};
  const prevOutput = fs.existsSync(OUT_PATH)
    ? (() => { try { return JSON.parse(fs.readFileSync(OUT_PATH, 'utf8')); } catch (_) { return {}; } })()
    : {};
  const { items: queueItems, fromQueueFile } = loadQueueItems(prevOutput, snapshot);
  const idxLog = readLatestIndexingLog();
  const [githubStats, awesomePrs] = await Promise.all([
    fetchGithubReposStats(offline, prevOutput.github),
    fetchAwesomePrsStatus(offline, prevOutput.ecosystem?.awesomePrs),
  ]);

  // Fetch live public stats from Dev.to / Qiita / Zenn / Velog / Habr / iT邦幫忙 when online
  // Track fetch success per platform so transient API errors or --offline fall back to prevOutput.platforms instead of zeroing out.
  let devtoLive = null;
  let qiitaLive = null;
  let zennLive = null;
  let velogLive = null;
  let habrLive = null;
  let ithomeLive = [];
  let ithomeSource = 'snapshot';
  if (!offline) {
    const devtoKey = readSecretFromEnvOrFile('DEVTO_API_KEY');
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
    if (Array.isArray(it) && it.length > 0) {
      const snapById = new Map((snapshot.ithome?.posts || []).map(p => [String(p.id || p.url), p]));
      ithomeLive = it.map(p => {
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
    } else {
      ithomeLive = Array.isArray(snapshot.ithome?.posts) ? snapshot.ithome.posts : [];
    }
  } else {
    // Fallback to snapshot cached lists if present, otherwise null triggers prevOutput.platforms preservation
    devtoLive = Array.isArray(snapshot.devto) ? snapshot.devto : null;
    qiitaLive = Array.isArray(snapshot.qiita) ? snapshot.qiita : null;
    zennLive = Array.isArray(snapshot.zenn) ? snapshot.zenn : null;
    velogLive = Array.isArray(snapshot.velog) ? snapshot.velog : null;
    habrLive = Array.isArray(snapshot.habr?.posts) ? snapshot.habr.posts : null;
    ithomeLive = Array.isArray(snapshot.ithome?.posts) ? snapshot.ithome.posts : [];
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
      events: Number(s.events || 0),
    };
  });
  const totalSessions = Number(snapshot.ga4?.sessions || totalSessionsFromSources || 0);
  const externalSessions = organicSessions + referralSessions + aiSessions;
  const externalShare = totalSessions > 0 ? Number(((externalSessions / totalSessions) * 100).toFixed(1)) : 0;
  const referralShare = totalSessions > 0 ? Number(((referralSessions / totalSessions) * 100).toFixed(1)) : 0;

  // Custom GA4 technical engagement events
  const customEvents = {
    code_copy: Number(snapshot.ga4?.customEvents?.code_copy || 0),
    read_depth: Number(snapshot.ga4?.customEvents?.read_depth || 0),
    read_depth_50: Number(snapshot.ga4?.customEvents?.read_depth_50 || 0),
    read_depth_90: Number(snapshot.ga4?.customEvents?.read_depth_90 || 0),
    site_search: Number(snapshot.ga4?.customEvents?.site_search || 0),
  };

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

  const velogPublished = velogLive ? velogLive.length : Number(prevVelog?.published || 0);
  const velogLikes = velogLive ? velogLive.reduce((s, x) => s + Number(x.likes || 0), 0) : Number(prevVelog?.likes || 0);
  const velogComments = velogLive ? velogLive.reduce((s, x) => s + Number(x.comments || 0), 0) : Number(prevVelog?.comments || 0);

  const habrPublished = habrLive ? habrLive.length : Number(prevHabr?.published || 0);
  const cnblogsComments = cnblogsList.reduce((s, x) => s + Number(x.comments || 0), 0);

  const ithomeList = ithomeLive;
  const ithomeViews = ithomeList.reduce((s, x) => s + Number(x.views || 0), 0);
  const ithomeLikes = ithomeList.reduce((s, x) => s + Number(x.likes || 0), 0);

  const ga4Views = Number(snapshot.ga4?.pageViews || 0);
  const gscImpressions = Number(snapshot.gsc?.totalImpressions || 0);
  const gscClicks = Number(snapshot.gsc?.totalClicks || 0);
  const gscIndexed = snapshot.gsc?.indexedPages ?? idxLog?.gscIndexed ?? prevOutput?.overview?.gscIndexed ?? 0;

  const totalPosts = queueItems.length;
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
    {
      id: 'velog',
      name: 'Velog',
      lang: '한국어',
      published: velogPublished,
      total: totalPosts,
      views: null,
      viewsSupported: false,
      impressions: null,
      likes: velogLikes,
      collects: 0,
      comments: velogComments,
      collectRate: 0,
      schedule: '每日 2 篇独立队列（云端 GraphQL 实采）',
      latestTitle: velogLive ? (velogLive[0]?.title || '') : (prevVelog?.latestTitle || ''),
      latestUrl: velogLive ? (velogLive[0]?.url || 'https://velog.io/@hippo0913/posts') : (prevVelog?.latestUrl || 'https://velog.io/@hippo0913/posts'),
      highlight: '韩国主流开发者博客，已建立 Agent Harness 与 Google Antigravity 两大韩语系列',
    },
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
    {
      id: 'ithome',
      name: 'iT邦幫忙',
      lang: '繁體中文',
      published: ithomeList.length,
      total: totalPosts,
      views: ithomeViews > 0 ? ithomeViews : null,
      viewsSupported: ithomeViews > 0,
      impressions: null,
      likes: ithomeLikes,
      collects: 0,
      comments: 0,
      collectRate: 0,
      schedule: ithomeList.length > 0
        ? (ithomeSource === 'public' ? '每日 2 篇独立队列（公开页实采）' : '每日 2 篇独立队列（自动同步实采）')
        : '待完成 3 项新手任务解锁發文',
      statusNote: ithomeList.length === 0 ? (snapshot.ithome?.statusNote || '首两篇繁中草稿已就绪，完成新手任务即可发布') : '',
      latestTitle: ithomeList[0]?.title || '',
      latestUrl: ithomeList[0]?.url || 'https://ithelp.ithome.com.tw/users/20185431/articles',
      latestLabel: ithomeList.length > 0 ? '最新文章 ↗' : '个人主页 ↗',
      highlight: ithomeList.length > 0 ? '台湾技术社区繁中外链入口' : '账号 hippo0913 已激活，待完成新手任务后一键发表',
    },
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
    cloudSources: snapshot.cloudSources || {},
  };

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
    searchEngines,
    platforms,
    github: {
      updatedAt: nowCst,
      ...githubStats,
    },
    ecosystem: {
      awesomePrs,
      habrApproved: habrPublished > 0,
      habrPublishedCount: habrPublished,
      habrSandboxUrl: snapshot.habr?.sandboxUrl || 'https://habr.com/ru/sandbox/320162/',
    },
    freshness,
    articles: rankedArticles,
    ops: opsLedger,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`[stats] Generated ${path.relative(REPO_ROOT, OUT_PATH)} — views=${totalAllViews}, impressions=${totalAllImpressions}, interactions=${totalAllInteractions}, rankedArticles=${output.articles.length}, platformsSynced=${totalPublishedAcrossPlatforms}, githubStars=${githubStats.totals.stars}, githubViews14d=${githubStats.totals.views14d}, historyDays=${history.length}`);
}

main().catch(err => {
  console.error('[stats] Error:', err);
  process.exit(1);
});
