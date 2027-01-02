#!/usr/bin/env node
'use strict'

const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const { spawnSync } = require('child_process')
const { SITE_ORIGIN, LOCALES } = require('../scripts/i18n-locales')
const { generateLlmsFiles } = require('./generate-llms')

const REPO_ROOT = path.resolve(__dirname, '..')
const HEXO_BIN = path.join(REPO_ROOT, 'node_modules', '.bin', 'hexo')

function cleanTemp() {
  for (const name of ['db.json', '_multiconfig.yml']) {
    const p = path.join(REPO_ROOT, name)
    if (fs.existsSync(p)) fs.unlinkSync(p)
  }
}

function parseArgs(argv) {
  let langs = null
  let cleanOnly = false
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--lang' && argv[i + 1]) {
      langs = argv[++i].split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
    } else if (argv[i] === '--clean') {
      cleanOnly = true
    }
  }
  return { langs, cleanOnly }
}

function runHexo(args) {
  const res = spawnSync(HEXO_BIN, args, {
    cwd: REPO_ROOT,
    stdio: 'inherit'
  })
  if (res.error) {
    console.error(`[build-all] Failed to spawn hexo: ${res.error.message}`)
    cleanTemp()
    process.exit(1)
  }
  if (res.signal) {
    console.error(`[build-all] hexo terminated by signal ${res.signal}`)
    cleanTemp()
    process.exit(1)
  }
  if (res.status !== 0) {
    cleanTemp()
    process.exit(res.status || 1)
  }
}

function normalizeLocaleSitemap(loc) {
  if (loc.isDefault || !loc.prefix) return
  const sitemapPath = path.join(REPO_ROOT, loc.publicDir, 'sitemap.xml')
  if (!fs.existsSync(sitemapPath)) return
  const raw = fs.readFileSync(sitemapPath, 'utf8')
  const bareLoc = `<loc>${SITE_ORIGIN}${loc.prefix}</loc>`
  const fixedLoc = `<loc>${SITE_ORIGIN}${loc.prefix}/</loc>`
  if (raw.includes(bareLoc)) {
    fs.writeFileSync(sitemapPath, raw.split(bareLoc).join(fixedLoc), 'utf8')
  }
}

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walkFiles(full, out)
    } else if (entry.isFile()) {
      out.push(full)
    }
  }
  return out
}

const JSON_SCRIPT_TYPES = new Set(['application/json', 'application/ld+json'])

function parseScriptAttrs(attrs) {
  let hasSrc = false
  let scriptType = ''
  const attrRe = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let m
  while ((m = attrRe.exec(attrs || '')) !== null) {
    const name = m[1].toLowerCase()
    const hasValue = m[2] !== undefined || m[3] !== undefined || m[4] !== undefined
    const value = m[2] ?? m[3] ?? m[4] ?? ''
    if (name === 'src' && hasValue) {
      hasSrc = true
    } else if (name === 'type' && hasValue) {
      scriptType = value.split(';')[0].trim().toLowerCase()
    }
  }
  return { hasSrc, scriptType }
}

function validateInlineScripts(html, fileLabel = '<inline>') {
  const inlineScriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi
  let sm
  while ((sm = inlineScriptRe.exec(html)) !== null) {
    const code = sm[2].trim()
    if (!code) continue
    const { hasSrc, scriptType } = parseScriptAttrs(sm[1])
    if (hasSrc) continue
    if (JSON_SCRIPT_TYPES.has(scriptType)) {
      try {
        JSON.parse(code)
      } catch (err) {
        throw new Error(`Invalid inline JSON (${scriptType}) in ${fileLabel}: ${err.message}`)
      }
      continue
    }
    try {
      new vm.Script(code)
    } catch (err) {
      throw new Error(`Invalid inline JS in ${fileLabel}: ${err.message}`)
    }
  }
}

function optimizePublicOutput(targets) {
  const publicRoot = path.join(REPO_ROOT, 'public')
  const hasRootAssets = fs.existsSync(path.join(publicRoot, 'css', 'index.css')) &&
    fs.existsSync(path.join(publicRoot, 'js', 'main.js'))

  // 0. 计算 custom-polish.css 与 analytics-enhance.js 内容哈希，构建期自动刷新 ?v=<hash> 彻底杜绝浏览器旧缓存
  const customPolishPath = path.join(publicRoot, 'css', 'custom-polish.css')
  const customPolishHash = fs.existsSync(customPolishPath)
    ? crypto.createHash('sha256').update(fs.readFileSync(customPolishPath)).digest('hex').slice(0, 10)
    : null
  const customPolishRe = /\/css\/custom-polish\.css(?:\?v=[^"']+)?/g
  let stampedCssPages = 0

  const analyticsJsPath = path.join(publicRoot, 'js', 'analytics-enhance.js')
  const analyticsJsHash = fs.existsSync(analyticsJsPath)
    ? crypto.createHash('sha256').update(fs.readFileSync(analyticsJsPath)).digest('hex').slice(0, 10)
    : null
  const analyticsJsRe = /\/js\/analytics-enhance\.js(?:\?v=[^"']+)?/g
  let stampedJsPages = 0

  // 1. 剔除不含 Mermaid 图表页面中的 11.7KB 冗余内联 Mermaid 脚本（PJAX 跳入含图页时会自动执行目标页 .js-pjax）
  const mermaidScriptRe = /<script>\(\(\) => \{\s*const parseViewBox = viewBox =>[\s\S]*?document\.addEventListener\('DOMContentLoaded', loadMermaid\)\s*\}\)\(\)<\/script>/g
  let strippedMermaidPages = 0
  let savedMermaidBytes = 0

  for (const loc of targets) {
    const locDir = path.join(REPO_ROOT, loc.publicDir)
    const files = walkFiles(locDir).filter(f => f.endsWith('.html'))
    // 仅处理属于当前语种的 HTML（避免处理主站时二次扫描子语种目录）
    const ownFiles = loc.isDefault
      ? files.filter(f => !/^\/?(?:en|ja|ko|zh-tw|es|fr|ru)\//.test(path.relative(publicRoot, f).replace(/\\/g, '/')))
      : files

    const escapedPrefix = loc.prefix ? loc.prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : ''
    const sharedAssetRe = !loc.isDefault && hasRootAssets && escapedPrefix
      ? new RegExp(`((?:href|src)=["'])${escapedPrefix}(\\/(?:css\\/index\\.css|js\\/(?:main|utils|search\\/local-search)\\.js))`, 'g')
      : null

    for (const f of ownFiles) {
      let html = fs.readFileSync(f, 'utf8')
      let changed = false

      if (!html.includes('<div class="mermaid-wrap">') && html.includes('const parseViewBox = viewBox =>')) {
        const next = html.replace(mermaidScriptRe, '')
        if (next.length < html.length) {
          savedMermaidBytes += Buffer.byteLength(html, 'utf8') - Buffer.byteLength(next, 'utf8')
          strippedMermaidPages += 1
          html = next
          changed = true
        }
      }

      if (sharedAssetRe) {
        const next = html.replace(sharedAssetRe, '$1$2')
        if (next !== html) {
          html = next
          changed = true
        }
      }

      if (customPolishHash && html.includes('/css/custom-polish.css')) {
        const next = html.replace(customPolishRe, `/css/custom-polish.css?v=${customPolishHash}`)
        if (next !== html) {
          html = next
          stampedCssPages += 1
          changed = true
        }
      }

      if (analyticsJsHash && html.includes('/js/analytics-enhance.js')) {
        const next = html.replace(analyticsJsRe, `/js/analytics-enhance.js?v=${analyticsJsHash}`)
        if (next !== html) {
          html = next
          stampedJsPages += 1
          changed = true
        }
      }

      if (changed) {
        fs.writeFileSync(f, html, 'utf8')
      }

      // 校验每个 HTML 的内联 <script> 语法，避免 i18n 单引号等转义问题导致整站 JS 崩溃
      validateInlineScripts(html, path.relative(REPO_ROOT, f))
    }

    // 2. 删除 6 个外语子站重复拷贝的 css/ js/ img/ 目录（复用根路径共享资源以提升跨语种 HTTP 缓存）
    if (!loc.isDefault && hasRootAssets) {
      for (const sub of ['css', 'js', 'img']) {
        const p = path.join(locDir, sub)
        if (fs.existsSync(p)) {
          fs.rmSync(p, { recursive: true, force: true })
        }
      }
    }
  }

  // 3. 清理根 public/ 中未启用功能的 Butterfly 死资源
  const deadAssets = [
    'css/var.css',
    'js/tw_cn.js',
    'js/search/algolia.js',
    'img/butterfly-icon.png',
    'img/friend_404.gif',
    'img/error-page.png',
    'img/404.jpg',
    'img/favicon.ico'
  ]
  for (const rel of deadAssets) {
    const p = path.join(publicRoot, rel)
    if (fs.existsSync(p)) fs.unlinkSync(p)
  }

  // 4. 生成根目录 sitemap_index.xml 汇总全部 7 语种 sitemap.xml
  const today = new Date().toISOString().slice(0, 10)
  const sitemapEntries = LOCALES
    .filter(loc => fs.existsSync(path.join(REPO_ROOT, loc.publicDir, 'sitemap.xml')))
    .map(loc => {
      const locUrl = loc.isDefault ? `${SITE_ORIGIN}/sitemap.xml` : `${SITE_ORIGIN}${loc.prefix}/sitemap.xml`
      return `  <sitemap>\n    <loc>${locUrl}</loc>\n    <lastmod>${today}</lastmod>\n  </sitemap>`
    })
  if (sitemapEntries.length > 0) {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries.join('\n')}\n</sitemapindex>\n`
    fs.writeFileSync(path.join(publicRoot, 'sitemap_index.xml'), xml, 'utf8')
  }

  // 5. 全量 7 语种构建时，执行全站站内链接 (<a href="/...">) 与本地图片 (<img src="/...">) 零死链门禁
  if (targets.length === LOCALES.length) {
    const brokenInternal = []
    const resolvePublic = rawUrl => {
      if (!rawUrl || !rawUrl.startsWith('/') || rawUrl.startsWith('//')) return true
      let clean
      try {
        clean = decodeURIComponent(rawUrl.split('#')[0].split('?')[0])
      } catch (_) {
        clean = rawUrl.split('#')[0].split('?')[0]
      }
      const rel = clean.replace(/^\/+/, '')
      if (!rel) return fs.existsSync(path.join(publicRoot, 'index.html'))
      const p = path.join(publicRoot, rel)
      return fs.existsSync(p) && fs.statSync(p).isFile() || fs.existsSync(path.join(p, 'index.html'))
    }
    const allHtml = walkFiles(publicRoot).filter(f => f.endsWith('.html'))
    const hrefRe = /<a\b[^>]*\bhref="(\/[^"#?][^"]*)"/gi
    const imgRe = /<img\b[^>]*\bsrc="(\/[^"#?][^"]*)"/gi
    for (const f of allHtml) {
      const html = fs.readFileSync(f, 'utf8')
      const relFile = path.relative(publicRoot, f).replace(/\\/g, '/')
      let m
      while ((m = hrefRe.exec(html)) !== null) {
        if (!resolvePublic(m[1])) brokenInternal.push(`LINK ${relFile} -> ${m[1]}`)
      }
      while ((m = imgRe.exec(html)) !== null) {
        if (!resolvePublic(m[1])) brokenInternal.push(`IMG ${relFile} -> ${m[1]}`)
      }
    }
    if (brokenInternal.length > 0) {
      throw new Error(`Broken internal links/images detected (${brokenInternal.length}):\n  ${brokenInternal.slice(0, 10).join('\n  ')}`)
    }
    // 校验本地化图片目录 source/img/<lang>/ 中无孤儿文件（每个本地化文件必须在 source/img/ 下有同名原图）
    const imgSrcRoot = path.join(REPO_ROOT, 'source', 'img')
    const orphanLocalized = []
    let localizedAssetCount = 0
    for (const loc of LOCALES) {
      if (loc.isDefault) continue
      const locImgDir = path.join(imgSrcRoot, loc.slug)
      if (!fs.existsSync(locImgDir)) continue
      for (const f of walkFiles(locImgDir)) {
        localizedAssetCount += 1
        const rel = path.relative(locImgDir, f)
        if (!fs.existsSync(path.join(imgSrcRoot, rel))) {
          orphanLocalized.push(`source/img/${loc.slug}/${rel.replace(/\\/g, '/')}`)
        }
      }
    }
    if (orphanLocalized.length > 0) {
      throw new Error(`Orphan localized images without base asset (${orphanLocalized.length}):\n  ${orphanLocalized.join('\n  ')}`)
    }
    console.log(`[build-all] Verified ${allHtml.length} HTML pages: 0 inline JS syntax errors, 0 broken internal links/images, ${localizedAssetCount} localized image asset(s) validated.`)
  }

  console.log(`[build-all] Post-optimized: stripped Mermaid from ${strippedMermaidPages} pages (-${(savedMermaidBytes / 1024 / 1024).toFixed(2)} MB), stamped custom-polish.css?v=${customPolishHash || 'none'} (${stampedCssPages}p) & analytics-enhance.js?v=${analyticsJsHash || 'none'} (${stampedJsPages}p), deduplicated shared assets, generated sitemap_index.xml.`)
}

function main() {
  const { langs, cleanOnly } = parseArgs(process.argv.slice(2))
  if (langs) {
    const unknown = langs.filter(
      token => !LOCALES.some(l => l.slug.toLowerCase() === token || l.code.toLowerCase() === token)
    )
    if (unknown.length > 0) {
      console.error(`[build-all] Unknown locale(s) in --lang: ${unknown.join(', ')}`)
      process.exit(2)
    }
  }
  const targets = langs
    ? LOCALES.filter(l => langs.includes(l.slug.toLowerCase()) || langs.includes(l.code.toLowerCase()))
    : LOCALES

  if (targets.length === 0) {
    console.error(`[build-all] No matching locales for --lang=${langs.join(',')}`)
    process.exit(2)
  }

  const startAll = Date.now()
  if (cleanOnly && !langs) {
    cleanTemp()
    const publicDir = path.join(REPO_ROOT, 'public')
    if (fs.existsSync(publicDir)) fs.rmSync(publicDir, { recursive: true, force: true })
    const totalSec = ((Date.now() - startAll) / 1000).toFixed(2)
    console.log(`\n[build-all] Cleaned public/ and temp db in ${totalSec}s.`)
    return
  }

  if (!cleanOnly) {
    if (!langs) {
      // Remove stale build artifacts before full build so zero-broken-link checks cannot hit old files
      const publicDir = path.join(REPO_ROOT, 'public')
      if (fs.existsSync(publicDir)) fs.rmSync(publicDir, { recursive: true, force: true })
    }
    if (!langs || targets.some(t => t.isDefault)) {
      const llmsRes = generateLlmsFiles()
      console.log(`[build-all] Synced source/llms.txt & source/llms-full.txt (${llmsRes.postCount} posts/locale, ${llmsRes.totalPages} pages).`)
    }
  }
  for (const loc of targets) {
    cleanTemp()
    const cmd = cleanOnly ? 'clean' : 'generate'
    const args = loc.configFile ? [cmd, '--config', `_config.yml,${loc.configFile}`] : [cmd]
    const t0 = Date.now()
    console.log(`\n=== [${loc.code}] hexo ${args.join(' ')} ===`)
    runHexo(args)
    if (!cleanOnly) {
      normalizeLocaleSitemap(loc)
    }
    const sec = ((Date.now() - t0) / 1000).toFixed(2)
    console.log(`=== [${loc.code}] done in ${sec}s ===`)
  }
  if (!cleanOnly) {
    optimizePublicOutput(targets)
  }
  cleanTemp()
  const totalSec = ((Date.now() - startAll) / 1000).toFixed(2)
  console.log(`\n[build-all] ${targets.length} locale(s) ${cleanOnly ? 'cleaned' : 'built'} in ${totalSec}s.`)
}

if (require.main === module) {
  main()
}

module.exports = { validateInlineScripts }
