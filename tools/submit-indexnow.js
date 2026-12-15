#!/usr/bin/env node
'use strict'

/**
 * Notify IndexNow (Bing, Yandex, Naver, Seznam, etc.) with URLs from the live
 * sitemap_index.xml (or local public/ sitemaps when --local is passed).
 *
 * Usage:
 *   node tools/submit-indexnow.js           # fetch live sitemaps & submit
 *   node tools/submit-indexnow.js --dry-run # collect URLs without submitting
 */

const fs = require('fs')
const path = require('path')

const HOST = 'hippo0913.com'
const SITE_ORIGIN = `https://${HOST}`
const INDEXNOW_KEY = 'e4a9c72f8b1d40e39a6f52c8d1b704e9'
const KEY_LOCATION = `${SITE_ORIGIN}/${INDEXNOW_KEY}.txt`
const ENDPOINT = 'https://api.indexnow.org/indexnow'
const MAX_URLS_PER_BATCH = 10000

function extractLocs(xml) {
  const out = []
  const re = /<loc>([^<]+)<\/loc>/gi
  let m
  while ((m = re.exec(xml)) !== null) {
    const url = m[1].trim()
    if (url.startsWith(SITE_ORIGIN)) out.push(url)
  }
  return out
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'hippo0913-indexnow/1.0' },
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) {
    throw new Error(`GET ${url} failed: HTTP ${res.status}`)
  }
  return res.text()
}

function collectLocalUrls(publicRoot) {
  const indexXmlPath = path.join(publicRoot, 'sitemap_index.xml')
  const urls = new Set()
  const sitemaps = []
  if (fs.existsSync(indexXmlPath)) {
    for (const loc of extractLocs(fs.readFileSync(indexXmlPath, 'utf8'))) {
      const rel = loc.replace(SITE_ORIGIN, '').replace(/^\/+/, '')
      sitemaps.push(path.join(publicRoot, rel))
    }
  } else {
    sitemaps.push(path.join(publicRoot, 'sitemap.xml'))
  }
  for (const sm of sitemaps) {
    if (!fs.existsSync(sm)) continue
    for (const loc of extractLocs(fs.readFileSync(sm, 'utf8'))) {
      urls.add(loc)
    }
  }
  return Array.from(urls)
}

async function collectLiveUrls() {
  const indexXml = await fetchText(`${SITE_ORIGIN}/sitemap_index.xml`)
  const sitemapUrls = extractLocs(indexXml)
  const urls = new Set()
  for (const smUrl of sitemapUrls) {
    const smXml = await fetchText(smUrl)
    for (const loc of extractLocs(smXml)) {
      urls.add(loc)
    }
  }
  return Array.from(urls)
}

async function main() {
  const args = new Set(process.argv.slice(2))
  const dryRun = args.has('--dry-run')
  const useLocal = args.has('--local')

  const publicRoot = path.resolve(__dirname, '..', 'public')
  const urlList = useLocal ? collectLocalUrls(publicRoot) : await collectLiveUrls()
  console.log(`[indexnow] Collected ${urlList.length} unique URLs (${useLocal ? 'local' : 'live'}).`)

  if (urlList.length === 0) {
    console.warn('[indexnow] No URLs found; skipping submission.')
    return
  }

  if (dryRun) {
    console.log(`[indexnow] Dry run: keyLocation=${KEY_LOCATION}, sample:`, urlList.slice(0, 5))
    return
  }

  // Verify key file is reachable on live host before submitting
  const keyText = (await fetchText(KEY_LOCATION)).trim()
  if (keyText !== INDEXNOW_KEY) {
    throw new Error(`Key verification mismatch at ${KEY_LOCATION}`)
  }

  for (let i = 0; i < urlList.length; i += MAX_URLS_PER_BATCH) {
    const batch = urlList.slice(i, i + MAX_URLS_PER_BATCH)
    const payload = {
      host: HOST,
      key: INDEXNOW_KEY,
      keyLocation: KEY_LOCATION,
      urlList: batch
    }
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
    })
    const body = await res.text().catch(() => '')
    console.log(`[indexnow] Batch ${Math.floor(i / MAX_URLS_PER_BATCH) + 1}: HTTP ${res.status} (${batch.length} URLs)${body ? ' - ' + body.slice(0, 200) : ''}`)
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`IndexNow submission failed with HTTP ${res.status}`)
    }
  }
}

main().catch(err => {
  console.error(`[indexnow] Error: ${err.message}`)
  process.exit(1)
})
