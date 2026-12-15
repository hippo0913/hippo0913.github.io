#!/usr/bin/env node
'use strict'

/**
 * Push Chinese-site URLs from hippo0913.com/sitemap.xml to Baidu Search Resource
 * Platform (普通收录 API 主动推送).
 *
 * Requires env: BAIDU_PUSH_TOKEN (set as GitHub Actions Secret).
 * Never logs the token value.
 *
 * Usage:
 *   node tools/submit-baidu.js                # push newest zh-CN URLs (auto-adapts to daily quota)
 *   node tools/submit-baidu.js --rotate       # push today's rotating slice to cover all zh-CN URLs
 *   node tools/submit-baidu.js --dry-run      # list prioritized URLs without pushing
 *   node tools/submit-baidu.js --local        # read local public/sitemap.xml
 *   node tools/submit-baidu.js --limit 10     # cap submitted URLs
 */

const fs = require('fs')
const path = require('path')

const SITE_ORIGIN = 'https://hippo0913.com'
const SITEMAP_URL = `${SITE_ORIGIN}/sitemap.xml`
const BAIDU_ENDPOINT_BASE = 'http://data.zz.baidu.com/urls'
const NON_ZH_PREFIXES = ['/en/', '/ja/', '/ko/', '/zh-tw/', '/es/', '/fr/', '/ru/']
const EXCLUDE_PATH_PREFIXES = ['/tags/', '/categories/', '/stats/', '/archives/', '/page/']
const INITIAL_BATCH_SIZE = 10
const MAX_BATCH_SIZE = 50
const DEFAULT_LIMIT = 100

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    local: false,
    rotate: false,
    limit: Number(process.env.BAIDU_PUSH_LIMIT) || DEFAULT_LIMIT
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--dry-run') opts.dryRun = true
    else if (a === '--local') opts.local = true
    else if (a === '--rotate') opts.rotate = true
    else if (a === '--limit' && argv[i + 1]) {
      const n = Number(argv[++i])
      if (Number.isFinite(n) && n > 0) opts.limit = Math.floor(n)
    }
  }
  return opts
}

function extractUrlEntries(xml) {
  const entries = []
  const blockRe = /<url>([\s\S]*?)<\/url>/gi
  let m
  while ((m = blockRe.exec(xml)) !== null) {
    const block = m[1]
    const locMatch = block.match(/<loc>([^<]+)<\/loc>/i)
    if (!locMatch) continue
    const loc = locMatch[1].trim()
    if (!loc.startsWith(SITE_ORIGIN)) continue
    const lastmodMatch = block.match(/<lastmod>([^<]+)<\/lastmod>/i)
    const lastmod = lastmodMatch ? lastmodMatch[1].trim() : ''
    entries.push({ loc, lastmod })
  }
  return entries
}

function isEligibleChineseUrl(loc) {
  const pathname = loc.slice(SITE_ORIGIN.length) || '/'
  if (NON_ZH_PREFIXES.some(p => pathname.startsWith(p))) return false
  if (EXCLUDE_PATH_PREFIXES.some(p => pathname.startsWith(p))) return false
  if (pathname === '/' || pathname === '/index.html') return true
  return /^\/\d{4}\/\d{2}\/\d{2}\//.test(pathname)
}

function prioritizeUrls(entries) {
  const seen = new Set()
  const filtered = []
  for (const item of entries) {
    if (!isEligibleChineseUrl(item.loc)) continue
    if (seen.has(item.loc)) continue
    seen.add(item.loc)
    filtered.push(item)
  }

  if (filtered.length === 0) return []
  const homepage = `${SITE_ORIGIN}/`
  const rest = filtered.filter(x => x.loc !== homepage)

  rest.sort((a, b) => {
    const cmpDate = (b.lastmod || '').localeCompare(a.lastmod || '')
    if (cmpDate !== 0) return cmpDate
    const aIdx = a.loc.includes('series-index') ? 0 : 1
    const bIdx = b.loc.includes('series-index') ? 0 : 1
    if (aIdx !== bIdx) return aIdx - bIdx
    return a.loc.localeCompare(b.loc)
  })

  return [homepage, ...rest.map(x => x.loc)]
}

function applyDailyRotation(urls, sliceSize) {
  if (urls.length <= sliceSize) return urls
  // Deterministic UTC day index so each day rotates across the full zh-CN URL list
  const dayNumber = Math.floor(Date.now() / 86400000)
  const totalSlices = Math.ceil(urls.length / sliceSize)
  const offset = (dayNumber % totalSlices) * sliceSize
  return [...urls.slice(offset), ...urls.slice(0, offset)]
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'hippo0913-baidu-push/1.0' },
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) {
    throw new Error(`GET ${url} failed: HTTP ${res.status}`)
  }
  return res.text()
}

async function loadSitemapXml(useLocal) {
  if (useLocal) {
    const localPath = path.resolve(__dirname, '..', 'public', 'sitemap.xml')
    if (!fs.existsSync(localPath)) {
      throw new Error(`Local sitemap not found: ${localPath}`)
    }
    return fs.readFileSync(localPath, 'utf8')
  }
  return fetchText(SITEMAP_URL)
}

function maskToken(text) {
  return String(text || '').replace(/token=[A-Za-z0-9%_-]+/gi, 'token=***')
}

async function pushBatch(endpoint, batch) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    body: batch.join('\n'),
    signal: AbortSignal.timeout(20_000),
  })
  const rawBody = await res.text().catch(() => '')
  let parsed = null
  try {
    parsed = JSON.parse(rawBody)
  } catch {
    parsed = null
  }
  return { ok: res.ok, status: res.status, parsed, rawBody }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const token = (process.env.BAIDU_PUSH_TOKEN || '').trim()

  const xml = await loadSitemapXml(opts.local)
  const ordered = prioritizeUrls(extractUrlEntries(xml))
  const rotated = opts.rotate ? applyDailyRotation(ordered, INITIAL_BATCH_SIZE) : ordered
  const urls = rotated.slice(0, opts.limit)

  console.log(
    `[baidu] Collected ${ordered.length} eligible zh-CN URLs (${opts.local ? 'local' : 'live'}, mode=${opts.rotate ? 'rotate' : 'latest'}), queued ${urls.length} (limit=${opts.limit}).`
  )

  if (urls.length === 0) {
    console.warn('[baidu] No eligible URLs found; skipping.')
    return
  }

  if (opts.dryRun) {
    console.log('[baidu] Dry run sample (top 10):')
    for (const u of urls.slice(0, 10)) console.log('  -', u)
    return
  }

  if (!token) {
    console.log('[baidu] BAIDU_PUSH_TOKEN is not set; skipping Baidu API push.')
    return
  }

  const endpoint = `${BAIDU_ENDPOINT_BASE}?site=${SITE_ORIGIN}&token=${encodeURIComponent(token)}`

  // Push in quota-safe batches: probe with 10 URLs first, then continue up to `remain`.
  let cursor = 0
  let nextBatchSize = INITIAL_BATCH_SIZE
  let totalSuccess = 0
  let lastRemain = null

  while (cursor < urls.length) {
    const batch = urls.slice(cursor, cursor + nextBatchSize)
    const { ok, status, parsed, rawBody } = await pushBatch(endpoint, batch)

    if (ok && parsed) {
      const okCount = Number(parsed.success || 0)
      const remain = Number.isFinite(Number(parsed.remain)) ? Number(parsed.remain) : 0
      const invalidCount = Array.isArray(parsed.not_valid) ? parsed.not_valid.length : 0
      const notSameCount = Array.isArray(parsed.not_same_site) ? parsed.not_same_site.length : 0
      totalSuccess += okCount
      lastRemain = remain
      cursor += batch.length
      console.log(
        `[baidu] Batch OK (${batch.length} sent): success=${okCount}, remain=${remain}, not_valid=${invalidCount}, not_same_site=${notSameCount}`
      )
      if (remain <= 0) break
      nextBatchSize = Math.min(remain, MAX_BATCH_SIZE)
      continue
    }

    if (parsed && /over quota/i.test(String(parsed.message || ''))) {
      console.warn(
        `[baidu] Daily quota exhausted (HTTP ${status}: ${parsed.message}); pushed ${totalSuccess} URLs in this run.`
      )
      return
    }

    throw new Error(`Baidu push failed: HTTP ${status} - ${maskToken(rawBody).slice(0, 300)}`)
  }

  console.log(`[baidu] Done: totalSuccess=${totalSuccess}, remainingQuota=${lastRemain ?? '?'}`)
}

main().catch(err => {
  console.error(`[baidu] Error: ${maskToken(err && err.message ? err.message : err)}`)
  process.exit(1)
})
