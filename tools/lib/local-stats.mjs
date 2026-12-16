import fs from 'node:fs';
import path from 'node:path';
import { parseIthomeArticlesHtml } from './dashboard-fetchers.mjs';

export const DEFAULT_CDP_CANDIDATES = ['http://127.0.0.1:9223', 'http://127.0.0.1:9222'];
export const ITHOME_PROFILE_URL = 'https://ithelp.ithome.com.tw/users/20185431/articles';

const DEFAULT_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function nowCstIso(date = new Date()) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}:${map.second}+08:00`;
}

export function formatUnixToCstMinute(unixSeconds) {
  const sec = Number(unixSeconds);
  if (!Number.isFinite(sec) || sec <= 0) return '';
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(sec * 1000));
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}`;
}

export function normalizePlatformUrl(url) {
  if (!url || typeof url !== 'string') return '';
  return url
    .trim()
    .replace(/\/spost\//g, '/post/')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '');
}

export function normalizeTitleKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '');
}

function titleBigrams(str) {
  const clean = normalizeTitleKey(str);
  const set = new Set();
  for (let i = 0; i < clean.length - 1; i += 1) {
    set.add(clean.slice(i, i + 2));
  }
  return set;
}

function diceSimilarity(a, b) {
  const setA = titleBigrams(a);
  const setB = titleBigrams(b);
  if (!setA.size || !setB.size) return 0;
  let overlap = 0;
  for (const bg of setA) {
    if (setB.has(bg)) overlap += 1;
  }
  return (2 * overlap) / (setA.size + setB.size);
}

/**
 * Build URL -> slug and title -> slug lookup tables from publish-queue.json and existing snapshot.
 */
export function buildSlugResolver({ publishQueue = [], existingSnapshot = {}, postIndex = [] } = {}) {
  const urlToSlug = new Map();
  const titleToSlug = new Map();
  const candidates = [];

  const register = (slug, url, title) => {
    if (!slug) return;
    const normUrl = normalizePlatformUrl(url);
    if (normUrl && !urlToSlug.has(normUrl)) urlToSlug.set(normUrl, slug);
    const normTitle = normalizeTitleKey(title);
    if (normTitle && !titleToSlug.has(normTitle)) titleToSlug.set(normTitle, slug);
    if (title) candidates.push({ slug, title });
  };

  for (const entry of existingSnapshot?.zhihu || []) register(entry.slug, entry.url, entry.title);
  for (const entry of existingSnapshot?.juejin || []) register(entry.slug, entry.url, entry.title);
  for (const entry of existingSnapshot?.ithome?.posts || []) register(entry.slug, entry.url, entry.title);

  const queueItems = Array.isArray(publishQueue)
    ? publishQueue
    : Array.isArray(publishQueue?.items)
      ? publishQueue.items
      : [];
  for (const item of queueItems) {
    const slug = item?.slug || '';
    if (!slug) continue;
    register(slug, item?.zhihu?.url || item?.zhihuUrl, item?.zhihu?.title || item?.title);
    register(slug, item?.juejin?.url || item?.juejinUrl, item?.juejin?.title || item?.title);
    register(slug, item?.ithome?.url || item?.ithomeUrl, item?.ithome?.title || item?.title);
    register(slug, '', item?.title);
  }

  for (const p of postIndex) {
    register(p.slug, '', p.title);
  }

  return function resolveSlug(url, title) {
    const normUrl = normalizePlatformUrl(url);
    if (normUrl && urlToSlug.has(normUrl)) return urlToSlug.get(normUrl);
    const normTitle = normalizeTitleKey(title);
    if (normTitle && titleToSlug.has(normTitle)) return titleToSlug.get(normTitle);

    let bestSlug = '';
    let bestScore = 0;
    for (const c of candidates) {
      const score = diceSimilarity(title, c.title);
      if (score > bestScore) {
        bestScore = score;
        bestSlug = c.slug;
      }
    }
    return bestScore >= 0.55 ? bestSlug : '';
  };
}

export async function discoverCdpWsUrl(candidates = DEFAULT_CDP_CANDIDATES) {
  const list = process.env.CHROME_CDP_URL
    ? [process.env.CHROME_CDP_URL.replace(/\/+$/, ''), ...candidates]
    : [...candidates];
  const seen = new Set();
  for (const base of list) {
    if (!base || seen.has(base)) continue;
    seen.add(base);
    try {
      const res = await fetch(`${base}/json/version`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) continue;
      const data = await res.json();
      if (data?.webSocketDebuggerUrl) {
        return { baseUrl: base, wsUrl: data.webSocketDebuggerUrl };
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

export async function fetchCdpCookies(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const timer = setTimeout(() => {
      try {
        ws.close();
      } catch {}
      reject(new Error('CDP Storage.getCookies timeout'));
    }, 8000);

    const id = Math.floor(Math.random() * 1e9);
    ws.addEventListener('open', () => {
      ws.send(JSON.stringify({ id, method: 'Storage.getCookies', params: {} }));
    });
    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.id !== id) return;
        clearTimeout(timer);
        ws.close();
        if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
        else resolve(msg.result?.cookies || []);
      } catch (err) {
        clearTimeout(timer);
        try {
          ws.close();
        } catch {}
        reject(err);
      }
    });
    ws.addEventListener('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`CDP WebSocket error: ${err?.message || 'connection failed'}`));
    });
  });
}

export function buildCookieHeader(cookies, domainSubstring) {
  return (cookies || [])
    .filter((c) => String(c.domain || '').includes(domainSubstring))
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');
}

export function mapZhihuArticle(rawItem, resolveSlug) {
  const info = rawItem?.data || {};
  const reaction = rawItem?.reaction || {};
  const token = String(info.url_token || info.id || '').trim();
  const url = token ? `https://zhuanlan.zhihu.com/p/${token}` : '';
  const title = String(info.title || '').trim();
  if (!url || !title) return null;
  const slug = resolveSlug(url, title);
  const entry = {
    title,
    url,
    views: Number(reaction.read_count ?? 0) || 0,
    likes: Number(reaction.vote_up_count ?? 0) || 0,
    collects: Number(reaction.collect_count ?? 0) || 0,
    comments: Number(reaction.comment_count ?? 0) || 0,
  };
  if (slug) return { slug, ...entry };
  return entry;
}

export async function fetchZhihuCreatorArticles(cookieHeader, resolveSlug, fetchImpl = fetch) {
  if (!cookieHeader) throw new Error('Missing Zhihu cookies in Chrome session');
  const rows = [];
  let offset = 0;
  const limit = 20;

  for (let page = 0; page < 30; page += 1) {
    const url =
      `https://www.zhihu.com/api/v4/creators/creations/v2/article?start=0&end=0` +
      `&limit=${limit}&offset=${offset}&need_co_creation=1&sort_type=created`;
    const res = await fetchImpl(url, {
      headers: {
        Cookie: cookieHeader,
        'User-Agent': DEFAULT_UA,
        Referer: 'https://www.zhihu.com/creator',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error(`Zhihu session expired or blocked (HTTP ${res.status})`);
    }
    if (!res.ok) {
      throw new Error(`Zhihu API HTTP ${res.status}`);
    }
    const payload = await res.json();
    if (payload?.error) {
      throw new Error(`Zhihu API error ${payload.error.code || ''}: ${payload.error.message || 'unknown'}`);
    }
    const items = Array.isArray(payload?.data) ? payload.data : [];
    for (const item of items) {
      const mapped = mapZhihuArticle(item, resolveSlug);
      if (mapped) rows.push(mapped);
    }
    const totals = Number(payload?.paging?.totals ?? 0);
    if (payload?.paging?.is_end || items.length === 0 || (totals > 0 && rows.length >= totals)) break;
    offset += items.length;
  }

  if (rows.length === 0) {
    throw new Error('Zhihu API returned 0 articles (likely logged out)');
  }
  return rows;
}

export function mapJuejinArticle(rawItem, resolveSlug) {
  const info = rawItem?.article_info || {};
  const articleId = String(info.article_id || '').trim();
  const title = String(info.title || '').trim();
  if (!articleId || !title) return null;
  const url = normalizePlatformUrl(`https://juejin.cn/post/${articleId}`);
  const slug = resolveSlug(url, title);
  const entry = {
    title,
    url,
    date: formatUnixToCstMinute(info.ctime),
    impressions: Number(info.display_count ?? 0) || 0,
    views: Number(info.view_count ?? 0) || 0,
    likes: Number(info.digg_count ?? 0) || 0,
    comments: Number(info.comment_count ?? 0) || 0,
    collects: Number(info.collect_count ?? 0) || 0,
  };
  if (slug) return { slug, ...entry };
  return entry;
}

export async function fetchJuejinCreatorArticles(cookieHeader, resolveSlug, fetchImpl = fetch) {
  if (!cookieHeader) throw new Error('Missing Juejin cookies in Chrome session');
  const rows = [];
  const pageSize = 50;

  for (let pageNo = 1; pageNo <= 20; pageNo += 1) {
    const res = await fetchImpl('https://api.juejin.cn/content_api/v1/article/list_by_user', {
      method: 'POST',
      headers: {
        Cookie: cookieHeader,
        'Content-Type': 'application/json',
        'User-Agent': DEFAULT_UA,
        Referer: 'https://juejin.cn/creator/content/article/essays?status=all',
      },
      body: JSON.stringify({ keyword: '', page_size: pageSize, page_no: pageNo, audit_status: null }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error(`Juejin session expired or blocked (HTTP ${res.status})`);
    }
    if (!res.ok) {
      throw new Error(`Juejin API HTTP ${res.status}`);
    }
    const payload = await res.json();
    if (payload?.err_no !== 0) {
      throw new Error(`Juejin API err_no=${payload?.err_no}: ${payload?.err_msg || 'session expired'}`);
    }
    const items = Array.isArray(payload?.data) ? payload.data : [];
    for (const item of items) {
      const mapped = mapJuejinArticle(item, resolveSlug);
      if (mapped) rows.push(mapped);
    }
    const total = Number(payload?.count ?? 0);
    if (items.length < pageSize || (total > 0 && rows.length >= total)) break;
  }

  if (rows.length === 0) {
    throw new Error('Juejin API returned 0 articles (likely logged out)');
  }
  return rows;
}

export async function fetchIthomeArticlesOptional(cookieHeader, resolveSlug, fetchImpl = fetch) {
  const res = await fetchImpl(ITHOME_PROFILE_URL, {
    headers: {
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      'User-Agent': DEFAULT_UA,
      Accept: 'text/html,application/xhtml+xml',
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`iThome HTTP ${res.status} (Cloudflare/rate-limit)`);
  }
  const html = await res.text();
  const parsed = parseIthomeArticlesHtml(html);
  if (!parsed || !parsed.length) {
    throw new Error('iThome HTML did not contain article list (likely Cloudflare challenge)');
  }
  return parsed.map((p) => {
    const slug = resolveSlug(p.url, p.title);
    return slug ? { ...p, slug } : p;
  });
}

/**
 * Safely merge per-platform results into snapshot without clobbering failed platforms' old data or timestamps.
 */
export function mergeLocalSnapshot(existingSnapshot, updates, stampIso = nowCstIso()) {
  const next = structuredClone(existingSnapshot || {});
  next.localSources = { ...(next.localSources || {}) };

  if (Array.isArray(updates.zhihu) && updates.zhihu.length > 0) {
    next.zhihu = updates.zhihu;
    next.localSources.zhihu = stampIso;
  }
  if (Array.isArray(updates.juejin) && updates.juejin.length > 0) {
    next.juejin = updates.juejin;
    next.localSources.juejin = stampIso;
  }
  if (Array.isArray(updates.ithome) && updates.ithome.length > 0) {
    next.ithome = {
      uid: next.ithome?.uid || '20185431',
      profileUrl: next.ithome?.profileUrl || ITHOME_PROFILE_URL,
      posts: updates.ithome,
    };
    next.localSources.ithome = stampIso;
  }
  return next;
}

export function loadLocalPostIndex(repoRoot) {
  const postsRoot = path.join(repoRoot, 'source', '_posts');
  const results = [];
  if (!fs.existsSync(postsRoot)) return results;

  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.md')) {
        const slug = entry.name.replace(/\.md$/, '');
        const head = fs.readFileSync(full, 'utf8').slice(0, 800);
        const m = head.match(/^title:\s*(.+)$/m);
        const title = m ? m[1].trim().replace(/^["']|["']$/g, '') : slug;
        results.push({ slug, title });
      }
    }
  };
  walk(postsRoot);
  return results;
}
