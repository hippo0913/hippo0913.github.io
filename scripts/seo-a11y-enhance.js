'use strict'

const fs = require('fs')
const path = require('path')
const { SITE_ORIGIN, LOCALES, getLocaleByLanguage, buildLocalizedHref } = require('./i18n-locales')

const REPO_ROOT = fs.existsSync(path.join(process.cwd(), 'source', 'img'))
  ? process.cwd()
  : path.resolve(__dirname, '..')
const DEFAULT_AVATAR_IMG = '/img/xx.webp'
const DEFAULT_BRAND_OG_IMG = '/img/covers/claude-workflow.webp'
const DEFAULT_BRAND_OG_URL = `${SITE_ORIGIN}${DEFAULT_BRAND_OG_IMG}`
const DEFAULT_BRAND_OG_DIMS = { width: 1376, height: 768 }
const POST_PATH_RE = /^(?:(?:en|ja|ko|zh-tw|es|fr|ru)\/)?\d{4}\/\d{2}\/\d{2}\/.+/
const OG_LOCALE_BY_CODE = {
  'zh-CN': 'zh_CN',
  en: 'en_US',
  ja: 'ja_JP',
  ko: 'ko_KR',
  'zh-TW': 'zh_TW',
  es: 'es_ES',
  fr: 'fr_FR',
  ru: 'ru_RU'
}

function decodeEntities(str) {
  return String(str || '')
    .replace(/&#x2F;/gi, '/')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/<\//g, '<\\/')
}

function escapeAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function getTagAttr(tag, attrName) {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s/>]+))`, 'i')
  const m = tag.match(re)
  if (!m) return null
  return (m[1] ?? m[2] ?? m[3] ?? '').trim()
}

function setMetaContent(tag, newContent) {
  const safeVal = escapeAttr(newContent)
  if (/\bcontent\s*=/i.test(tag)) {
    return tag.replace(
      /(\bcontent\s*=\s*)(?:"[^"]*"|'[^']*'|[^\s/>]+)/i,
      `$1"${safeVal}"`
    )
  }
  return tag.replace(/\s*\/?>$/, m => ` content="${safeVal}"${m}`)
}

function normalizeLocalImgPath(rawUrl) {
  return String(rawUrl || '')
    .trim()
    .replace(/^https?:\/\/hippo0913\.com/i, '')
    .replace(/^\/(?:en|ja|ko|zh-tw|es|fr|ru)\/img\//i, '/img/')
    .split(/[?#]/)[0]
}

function isPostHtmlPage(rawPath, headHtml, fullHtml, data) {
  if (data && data.layout === 'post') return true
  if (POST_PATH_RE.test(rawPath)) return true
  for (const m of fullHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const type = (getTagAttr(`<script ${m[1] || ''}>`, 'type') || '').toLowerCase().split(';')[0].trim()
    if (type === 'application/ld+json' && /"@type"\s*:\s*"(?:BlogPosting|Article|TechArticle)"/i.test(m[2] || '')) {
      return true
    }
  }
  for (const m of headHtml.matchAll(/<meta\b[^>]*>/gi)) {
    const prop = (getTagAttr(m[0], 'property') || '').toLowerCase()
    if (prop === 'og:type' && (getTagAttr(m[0], 'content') || '').toLowerCase() === 'article') {
      return true
    }
  }
  return false
}

function stripHtmlText(str) {
  return decodeEntities(String(str || '').replace(/<[^>]+>/g, ' '))
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractFaqEntities(html) {
  const containerMatch = html.match(/<article\b[^>]*id="article-container"[^>]*>([\s\S]*?)<\/article>/i)
  const body = containerMatch ? containerMatch[1] : html
  const entities = []
  const h2Re = /<h2\b[^>]*>([\s\S]*?)<\/h2>([\s\S]*?)(?=<h2\b|$)/gi
  const answerLeadRe = /^(?:一句话结论|一句話結論|TL;DR|One-line|Short answer|Bottom line|一言(?:で|結論)|結論|한\s*줄\s*결론|결론|Respuesta en una frase|Conclusión en una frase|En una frase|En resumen|Respuesta rápida|En une phrase|En bref|En résumé|Réponse courte|Короткий ответ|Краткий ответ|В одной фразе|Коротко|Итог)/i
  const sectionPrefixRe = /^(?:[一二三四五六七八九十]+[、.．]\s*|\d+[.、)）]\s*|Q\d+\s*[:：.\-]\s*)/i

  let m
  while ((m = h2Re.exec(body)) !== null) {
    const rawHeading = stripHtmlText(m[1])
    if (!rawHeading) continue
    const sectionHtml = m[2]
    const pMatches = [...sectionHtml.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map(pm => stripHtmlText(pm[1]))
      .filter(text => text.length >= 20)
    if (!pMatches.length) continue

    const isQuestion = /[?？]/.test(rawHeading) || answerLeadRe.test(pMatches[0])
    if (!isQuestion) continue

    const question = rawHeading.replace(sectionPrefixRe, '').trim()
    let answer = pMatches[0]
    if (answer.length < 90 && pMatches[1]) {
      answer = `${answer} ${pMatches[1]}`
    }
    if (answer.length > 480) {
      answer = `${answer.slice(0, 477).trim()}...`
    }
    if (question.length >= 6 && answer.length >= 25) {
      entities.push({
        '@type': 'Question',
        name: question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: answer
        }
      })
    }
    if (entities.length >= 12) break
  }
  return entities
}

function readImageDimensions(filePath) {
  try {
    const ext = path.extname(filePath).toLowerCase()
    if (ext === '.svg') {
      const svg = fs.readFileSync(filePath, 'utf8')
      const vb = svg.match(/viewBox=["'][\d.\s-]+[\s,]+([\d.]+)[\s,]+([\d.]+)["']/i)
      if (vb) return { width: Math.round(Number(vb[1])), height: Math.round(Number(vb[2])) }
      const wm = svg.match(/\bwidth=["']([\d.]+)/i)
      const hm = svg.match(/\bheight=["']([\d.]+)/i)
      if (wm && hm) return { width: Math.round(Number(wm[1])), height: Math.round(Number(hm[1])) }
      return null
    }
    const buf = fs.readFileSync(filePath)
    if (ext === '.png' && buf.length >= 24 && buf.toString('ascii', 1, 4) === 'PNG') {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
    }
    if (ext === '.webp' && buf.length >= 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
      const chunk = buf.toString('ascii', 12, 16)
      if (chunk === 'VP8X') {
        const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16))
        const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16))
        return { width: w, height: h }
      }
      if (chunk === 'VP8L' && buf.length >= 25) {
        const bits = buf.readUInt32LE(21)
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
      }
      if (chunk === 'VP8 ' && buf.length >= 30) {
        return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff }
      }
    }
    if ((ext === '.jpg' || ext === '.jpeg') && buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
      let off = 2
      while (off + 9 < buf.length) {
        if (buf[off] !== 0xff) break
        const marker = buf[off + 1]
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          return { width: buf.readUInt16BE(off + 7), height: buf.readUInt16BE(off + 5) }
        }
        const segLen = buf.readUInt16BE(off + 2)
        if (segLen < 2) break
        off += 2 + segLen
      }
    }
  } catch (_) {
    return null
  }
  return null
}

let cachedImgDims = null
function getImageDimensionMap() {
  if (cachedImgDims) return cachedImgDims
  const map = new Map()
  const imgRoot = path.join(REPO_ROOT, 'source', 'img')
  function walk(dir) {
    if (!fs.existsSync(dir)) return
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
      } else if (entry.isFile()) {
        const dims = readImageDimensions(full)
        if (dims && dims.width > 0 && dims.height > 0) {
          const webPath = '/img/' + path.relative(imgRoot, full).replace(/\\/g, '/')
          map.set(webPath, dims)
        }
      }
    }
  }
  walk(imgRoot)
  cachedImgDims = map
  return map
}

/**
 * 构建期 SEO、LCP、CLS 与无障碍增强（零修改 node_modules，全面支持 7 语种）：
 * 1. 移除非首页/非文章页遗留的空 JSON-LD 标签，并为 6 个外语子站首页补齐 WebSite JSON-LD；
 * 2. 为文章页 BlogPosting 补全 description/inLanguage/mainEntityOfPage/publisher，并注入 BreadcrumbList；
 * 3. 为首页前 2 张首屏封面解除 loading='lazy' 并标记 fetchpriority="high"；
 * 4. 自动为本地 /img/ 图片注入 width/height/decoding="async" 消除 CLS；
 * 5. 补齐 OG/Twitter 元数据、sitemap_index 链接、target="_blank" rel="noopener noreferrer" 与键盘无障碍属性；
 * 6. 对分页与年月归档薄内容页注入 noindex, follow 并在 <title> 追加本地化页码去重。
 */
hexo.extend.filter.register('after_render:html', function (html, data) {
  if (typeof html !== 'string' || !html) return html

  const curLoc = getLocaleByLanguage(hexo.config.language)
  const a11y = curLoc.a11y
  const homeUrl = `${SITE_ORIGIN}${buildLocalizedHref(curLoc, '/')}`
  const imgDims = getImageDimensionMap()
  const rawPath = String((data && data.path) || '').replace(/\\/g, '/').replace(/^\/+/, '')

  // 1. 移除空的 JSON-LD script 标签
  html = html.replace(/<script\s+type="application\/ld\+json">\s*<\/script>/gi, '')

  // 1a. 在 GA4 gtag 脚本加载前同步执行站长自访屏蔽开关（支持 ?owner_ignore=1/0 与 /stats/ 一键切换）
  if (html.includes('googletagmanager.com/gtag/js?id=G-C4BKVV2F90') && !html.includes('hippo_owner_ignore')) {
    const ownerGuard = '<script>(function(){try{var p=new URLSearchParams(location.search);if(p.get(\'owner_ignore\')===\'1\')localStorage.setItem(\'hippo_owner_ignore\',\'1\');else if(p.get(\'owner_ignore\')===\'0\')localStorage.removeItem(\'hippo_owner_ignore\');if(localStorage.getItem(\'hippo_owner_ignore\')===\'1\')window[\'ga-disable-G-C4BKVV2F90\']=true}catch(e){}})()</script>'
    html = html.replace(
      /<script\s+async="async"\s+src="https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-C4BKVV2F90"><\/script>/i,
      match => `${ownerGuard}${match}`
    )
  }

  // 1b. 为全部 7 语种首页补齐 / 增强 WebSite JSON-LD（修复 6 外语子站首页缺失 WebSite schema）
  if (rawPath === 'index.html' && html.includes('</head>')) {
    const hasWebsiteLd = /"@type"\s*:\s*"WebSite"/i.test(html)
    if (!hasWebsiteLd) {
      const websiteLd = {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: hexo.config.title || '',
        url: homeUrl,
        inLanguage: curLoc.hreflang,
        description: hexo.config.description || '',
        publisher: {
          '@type': 'Person',
          name: 'hippo0913',
          url: 'https://github.com/hippo0913'
        }
      }
      html = html.replace('</head>', `<script type="application/ld+json">${safeJsonLd(websiteLd)}</script>\n</head>`)
    } else {
      html = html.replace(
        /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/i,
        (match, rawJson) => {
          try {
            const ld = JSON.parse(rawJson.trim())
            if (ld['@type'] !== 'WebSite') return match
            ld.inLanguage = curLoc.hreflang
            if (!ld.description && hexo.config.description) ld.description = hexo.config.description
            return `<script type="application/ld+json">${safeJsonLd(ld)}</script>`
          } catch (_) {
            return match
          }
        }
      )
    }
  }

  // 2. 增强文章页 BlogPosting 并补充 BreadcrumbList
  if (html.includes('"@type": "BlogPosting"') || html.includes('"@type":"BlogPosting"')) {
    const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i)
    const description = descMatch ? decodeEntities(descMatch[1]).trim() : ''
    const catMatch = html.match(/<a\s+class="post-meta-categories"\s+href="([^"]+)"[^>]*>([^<]+)<\/a>/i)

    html = html.replace(
      /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/i,
      (match, rawJson) => {
        try {
          const ld = JSON.parse(rawJson.trim())
          if (ld['@type'] !== 'BlogPosting') return match

          if (description && !ld.description) ld.description = description
          if (!ld.keywords) {
            const tagMatches = [...html.matchAll(/<a\s+class="post-meta__tags"[^>]*>([^<]+)<\/a>/gi)]
              .map(m => decodeEntities(m[1]).trim())
              .filter(Boolean)
            if (tagMatches.length) ld.keywords = tagMatches.join(', ')
          }
          ld.inLanguage = curLoc.hreflang
          if (ld.url) {
            ld.mainEntityOfPage = { '@type': 'WebPage', '@id': ld.url }
          }
          if (!ld.publisher) {
            ld.publisher = {
              '@type': 'Person',
              name: 'hippo0913',
              url: 'https://github.com/hippo0913'
            }
          }

          const items = [
            { '@type': 'ListItem', position: 1, name: a11y.home, item: homeUrl }
          ]
          if (catMatch) {
            const catPath = catMatch[1].startsWith('http') ? catMatch[1] : `${SITE_ORIGIN}${catMatch[1]}`
            items.push({
              '@type': 'ListItem',
              position: 2,
              name: decodeEntities(catMatch[2]).trim(),
              item: catPath
            })
          }
          if (ld.headline && ld.url) {
            items.push({
              '@type': 'ListItem',
              position: items.length + 1,
              name: ld.headline,
              item: ld.url
            })
          }

          const breadcrumb = {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: items
          }

          let out = `<script type="application/ld+json">${safeJsonLd(ld)}</script><script type="application/ld+json">${safeJsonLd(breadcrumb)}</script>`

          // 2b. 对 FAQ 类文章自动注入 FAQPage JSON-LD 结构化数据（覆盖全 7 语种）
          if (/\bfaq\b|[-/]faq[-/]/i.test(rawPath) && !/"@type"\s*:\s*"FAQPage"/i.test(html)) {
            const faqEntities = extractFaqEntities(html)
            if (faqEntities.length >= 2) {
              const faqLd = {
                '@context': 'https://schema.org',
                '@type': 'FAQPage',
                inLanguage: curLoc.hreflang,
                mainEntity: faqEntities
              }
              out += `<script type="application/ld+json">${safeJsonLd(faqLd)}</script>`
            }
          }

          return out
        } catch (err) {
          return match
        }
      }
    )
  }

  // 3. 列表页（含首页）首屏前 2 张封面图解除懒加载，加速 LCP，并提取首屏 LCP 封面用于 <head> preload
  let lcpCoverHref = null
  if (html.includes('id="recent-posts"')) {
    let coverIdx = 0
    html = html.replace(/<img\s+class="post-bg"[^>]*>/gi, tag => {
      coverIdx += 1
      if (coverIdx === 1) {
        const sm = tag.match(/\bsrc=["']([^"']+)["']/i)
        if (sm) lcpCoverHref = sm[1]
        return tag.replace(/\s+loading=['"]lazy['"]/i, ' loading="eager" fetchpriority="high"')
      }
      if (coverIdx === 2) {
        return tag.replace(/\s+loading=['"]lazy['"]/i, ' loading="eager"')
      }
      return tag
    })
  }
  if (!lcpCoverHref) {
    const headerBgM = html.match(/<header\b[^>]*id="page-header"[^>]*style="[^"]*background-image:\s*url\((['"]?)([^)'"]+)\1\)/i)
    if (headerBgM && headerBgM[2] && headerBgM[2].startsWith('/img/')) {
      lcpCoverHref = headerBgM[2]
    }
  }

  // 3a. FontAwesome 图标表改异步加载消除首屏渲染阻塞 + 覆盖 font-display:swap + snackbar.min.js 延迟加载
  let faFontBase = null
  html = html.replace(
    /<link\s+rel="stylesheet"\s+href="(https:\/\/cdn\.jsdelivr\.net\/npm\/@fortawesome\/fontawesome-free[^"]+)\/css\/all\.min\.css"\s*\/?>/i,
    (_, baseUrl) => {
      faFontBase = baseUrl
      const href = `${baseUrl}/css/all.min.css`
      return `<link rel="stylesheet" href="${href}" media="print" onload="this.media='all'"><noscript><link rel="stylesheet" href="${href}"></noscript>`
    }
  )
  html = html.replace(
    /<script\s+src="(https:\/\/cdn\.jsdelivr\.net\/npm\/node-snackbar[^"]+)"><\/script>/i,
    '<script defer src="$1"></script>'
  )

  // 3b. 自动为本地 /img/ 图片注入 width/height/decoding="async" 消除 CLS
  html = html.replace(/<img\b[^>]*>/gi, tag => {
    const srcMatch = tag.match(/\bsrc=["']([^"']+)["']/i)
    if (!srcMatch) return tag
    const normalizedSrc = srcMatch[1]
      .replace(/^https:\/\/hippo0913\.com/, '')
      .replace(/^\/(?:en|ja|ko|zh-tw|es|fr|ru)\/img\//, '/img/')
      .split(/[?#]/)[0]
    const dims = imgDims.get(normalizedSrc)
    let extra = ''
    if (dims && !/\bwidth=/i.test(tag) && !/\bheight=/i.test(tag)) {
      extra += ` width="${dims.width}" height="${dims.height}"`
    }
    if (!/\bdecoding=/i.test(tag)) {
      extra += ' decoding="async"'
    }
    if (!extra) return tag
    return tag.replace(/\s*\/?>$/, m => `${extra}${m}`)
  })

  // 4. 分页箭头、站内搜索框、顶栏交互元素与 Mermaid 按钮的无障碍标签补齐 + 补全 target="_blank" rel
  html = html.replace(
    /<a\s+class="extend next"(?![^>]*aria-label=)/gi,
    `<a class="extend next" aria-label="${escapeAttr(a11y.nextPage)}"`
  )
  html = html.replace(
    /<a\s+class="extend prev"(?![^>]*aria-label=)/gi,
    `<a class="extend prev" aria-label="${escapeAttr(a11y.prevPage)}"`
  )
  html = html.replace(
    /<input\s+placeholder="([^"]+)"\s+type="text"\s*\/?>/gi,
    '<input id="local-search-input" name="q" aria-label="$1" placeholder="$1" type="text"/>'
  )
  html = html.replace(
    /<button\s+class="search-close-button"(?![^>]*aria-label=)/gi,
    `<button class="search-close-button" aria-label="${escapeAttr(a11y.closeSearch)}"`
  )
  html = html.replace(
    /<span class="site-page group"(?![^>]*tabindex=)/gi,
    '<span class="site-page group" tabindex="0" role="button"'
  )
  html = html.replace(
    /<span class="site-page social-icon search"(?![^>]*tabindex=)/gi,
    `<span class="site-page social-icon search" tabindex="0" role="button" aria-label="${escapeAttr(a11y.search || 'Search')}"`
  )
  // 补齐版权区等遗漏 rel="noopener" 的外部 target="_blank" 链接
  html = html.replace(/<a\b([^>]*\btarget="_blank"[^>]*)>/gi, (match, attrs) => {
    if (/\brel=/i.test(attrs)) return match
    return `<a${attrs} rel="noopener noreferrer">`
  })

  const openDiagramJs = JSON.stringify(a11y.openDiagram).replace(/<\//g, '<\\/')
  html = html.replace(
    /btn\.className\s*=\s*'mermaid-open-btn'/g,
    `btn.className = 'mermaid-open-btn'; btn.setAttribute('aria-label', ${openDiagramJs}); btn.title = ${openDiagramJs}`
  )

  // 4a. 全站 Mermaid 11 升级为 Excalidraw 手绘白板风（look: handDrawn + 深浅双主题粉彩配色）
  if (html.includes('mermaidSrc.dataset.config')) {
    const mermaidPresetSnippet = [
      'const isDarkMode = document.documentElement.getAttribute(\'data-theme\') === \'dark\'',
      '      const basePreset = isDarkMode ? {',
      '        theme: \'base\',',
      '        look: \'handDrawn\',',
      '        flowchart: { curve: \'basis\', padding: 18, nodeSpacing: 44, rankSpacing: 52 },',
      '        sequence: { actorMargin: 60, messageMargin: 38, useMaxWidth: true },',
      '        themeVariables: {',
      '          fontFamily: \'-apple-system, BlinkMacSystemFont, "Inter", "HarmonyOS Sans SC", "PingFang SC", sans-serif\',',
      '          fontSize: \'14px\',',
      '          background: \'transparent\',',
      '          primaryColor: \'#1e1b4b\',',
      '          primaryTextColor: \'#e0e7ff\',',
      '          primaryBorderColor: \'#818cf8\',',
      '          secondaryColor: \'#292014\',',
      '          secondaryTextColor: \'#fde68a\',',
      '          secondaryBorderColor: \'#f59e0b\',',
      '          tertiaryColor: \'#064e3b\',',
      '          tertiaryTextColor: \'#d1fae5\',',
      '          tertiaryBorderColor: \'#34d399\',',
      '          lineColor: \'#a8a29e\',',
      '          textColor: \'#f5f5f4\',',
      '          mainBkg: \'#1e1b4b\',',
      '          nodeBorder: \'#818cf8\',',
      '          clusterBkg: \'#1c1917\',',
      '          clusterBorder: \'#44403c\',',
      '          edgeLabelBackground: \'#141312\',',
      '          actorBkg: \'#1e1b4b\',',
      '          actorBorder: \'#818cf8\',',
      '          actorTextColor: \'#eef2ff\',',
      '          actorLineColor: \'#57534e\',',
      '          signalColor: \'#d6d3d1\',',
      '          signalTextColor: \'#f5f5f4\',',
      '          noteBkgColor: \'#2d2210\',',
      '          noteBorderColor: \'#f59e0b\',',
      '          noteTextColor: \'#fde68a\'',
      '        }',
      '      } : {',
      '        theme: \'base\',',
      '        look: \'handDrawn\',',
      '        flowchart: { curve: \'basis\', padding: 18, nodeSpacing: 44, rankSpacing: 52 },',
      '        sequence: { actorMargin: 60, messageMargin: 38, useMaxWidth: true },',
      '        themeVariables: {',
      '          fontFamily: \'-apple-system, BlinkMacSystemFont, "Inter", "HarmonyOS Sans SC", "PingFang SC", sans-serif\',',
      '          fontSize: \'14px\',',
      '          background: \'transparent\',',
      '          primaryColor: \'#eef2ff\',',
      '          primaryTextColor: \'#1e1b4b\',',
      '          primaryBorderColor: \'#6366f1\',',
      '          secondaryColor: \'#fef3c7\',',
      '          secondaryTextColor: \'#78350f\',',
      '          secondaryBorderColor: \'#d97706\',',
      '          tertiaryColor: \'#ecfdf5\',',
      '          tertiaryTextColor: \'#065f46\',',
      '          tertiaryBorderColor: \'#10b981\',',
      '          lineColor: \'#57534e\',',
      '          textColor: \'#1c1917\',',
      '          mainBkg: \'#eef2ff\',',
      '          nodeBorder: \'#6366f1\',',
      '          clusterBkg: \'#faf7f2\',',
      '          clusterBorder: \'#d6d3d1\',',
      '          edgeLabelBackground: \'#fffdf9\',',
      '          actorBkg: \'#e0e7ff\',',
      '          actorBorder: \'#4f46e5\',',
      '          actorTextColor: \'#1e1b4b\',',
      '          actorLineColor: \'#a8a29e\',',
      '          signalColor: \'#44403c\',',
      '          signalTextColor: \'#1c1917\',',
      '          noteBkgColor: \'#fef3c7\',',
      '          noteBorderColor: \'#d97706\',',
      '          noteTextColor: \'#78350f\'',
      '        }',
      '      }',
      '      const customCfg = mermaidSrc.dataset.config ? JSON.parse(mermaidSrc.dataset.config) : {}',
      '      const config = Object.assign({}, basePreset, customCfg, { themeVariables: Object.assign({}, basePreset.themeVariables, customCfg.themeVariables || {}) })'
    ].join('\n')

    html = html.replace(
      /const config = mermaidSrc\.dataset\.config \? JSON\.parse\(mermaidSrc\.dataset\.config\) : \{\}\s*if \(!config\.theme\) \{\s*config\.theme = theme\s*\}/,
      mermaidPresetSnippet
    )
  }

  // 4b. 升级非文章页默认头像社交分享图为宽屏品牌卡，补齐 OG 图像尺寸、多语种 og:locale:alternate、Twitter 标题摘要、LCP 预加载与 sitemap_index 声明
  const headEndMatch = html.match(/<\/head>/i)
  if (headEndMatch) {
    let headHtml = html.slice(0, headEndMatch.index)
    const restHtml = html.slice(headEndMatch.index)
    const metaAdditions = [
      '<link rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap_index.xml">'
    ]
    if (lcpCoverHref) {
      metaAdditions.unshift(`<link rel="preload" as="image" href="${escapeAttr(lcpCoverHref)}" fetchpriority="high">`)
    }

    const isPost = isPostHtmlPage(rawPath, headHtml, html, data)
    let ogUsesAvatar = false
    let twitterUsesAvatar = false
    let hasOgImage = false
    let hasTwitterImage = false

    for (const m of headHtml.matchAll(/<meta\b[^>]*>/gi)) {
      const tag = m[0]
      const prop = (getTagAttr(tag, 'property') || '').toLowerCase()
      const name = (getTagAttr(tag, 'name') || '').toLowerCase()
      const content = getTagAttr(tag, 'content') || ''
      if (prop === 'og:image') {
        hasOgImage = true
        if (normalizeLocalImgPath(content) === DEFAULT_AVATAR_IMG) ogUsesAvatar = true
      }
      if (name === 'twitter:image' || prop === 'twitter:image') {
        hasTwitterImage = true
        if (normalizeLocalImgPath(content) === DEFAULT_AVATAR_IMG) twitterUsesAvatar = true
      }
    }

    let effectiveOgImgUrl = null
    if (!isPost && (ogUsesAvatar || twitterUsesAvatar)) {
      const brandDims = imgDims.get(DEFAULT_BRAND_OG_IMG) || DEFAULT_BRAND_OG_DIMS
      const shouldSyncOg = ogUsesAvatar || !hasOgImage
      headHtml = headHtml.replace(/<meta\b[^>]*>/gi, tag => {
        const prop = (getTagAttr(tag, 'property') || '').toLowerCase()
        const name = (getTagAttr(tag, 'name') || '').toLowerCase()
        const content = getTagAttr(tag, 'content') || ''
        if (prop === 'og:image' && normalizeLocalImgPath(content) === DEFAULT_AVATAR_IMG) {
          return setMetaContent(tag, DEFAULT_BRAND_OG_URL)
        }
        if ((name === 'twitter:image' || prop === 'twitter:image') && (ogUsesAvatar || normalizeLocalImgPath(content) === DEFAULT_AVATAR_IMG)) {
          return setMetaContent(tag, DEFAULT_BRAND_OG_URL)
        }
        if (prop === 'og:image:width' && shouldSyncOg) {
          return setMetaContent(tag, String(brandDims.width))
        }
        if (prop === 'og:image:height' && shouldSyncOg) {
          return setMetaContent(tag, String(brandDims.height))
        }
        return tag
      })
      if (ogUsesAvatar && !hasTwitterImage) {
        metaAdditions.push(`<meta name="twitter:image" content="${DEFAULT_BRAND_OG_URL}">`)
      }
      if (twitterUsesAvatar && !hasOgImage) {
        metaAdditions.push(`<meta property="og:image" content="${DEFAULT_BRAND_OG_URL}">`)
        effectiveOgImgUrl = DEFAULT_BRAND_OG_URL
      }
    }

    let ogTitleVal = null
    let ogDescVal = null
    let hasOgWidth = false
    let hasOgHeight = false
    let hasOgAlt = false
    let hasTwitterTitle = false
    let hasTwitterDesc = false

    for (const m of headHtml.matchAll(/<meta\b[^>]*>/gi)) {
      const tag = m[0]
      const prop = (getTagAttr(tag, 'property') || '').toLowerCase()
      const name = (getTagAttr(tag, 'name') || '').toLowerCase()
      const content = getTagAttr(tag, 'content')
      if (prop === 'og:title' && content !== null && ogTitleVal === null) ogTitleVal = content
      if (prop === 'og:description' && content !== null && ogDescVal === null) ogDescVal = content
      if (prop === 'og:image' && content !== null && effectiveOgImgUrl === null) effectiveOgImgUrl = content
      if (prop === 'og:image:width') hasOgWidth = true
      if (prop === 'og:image:height') hasOgHeight = true
      if (prop === 'og:image:alt') hasOgAlt = true
      if (name === 'twitter:title') hasTwitterTitle = true
      if (name === 'twitter:description') hasTwitterDesc = true
    }

    if (effectiveOgImgUrl) {
      const ogImgPath = normalizeLocalImgPath(effectiveOgImgUrl)
      const dims = imgDims.get(ogImgPath) || (ogImgPath === DEFAULT_BRAND_OG_IMG ? DEFAULT_BRAND_OG_DIMS : null)
      if (dims) {
        if (!hasOgWidth) metaAdditions.push(`<meta property="og:image:width" content="${dims.width}">`)
        if (!hasOgHeight) metaAdditions.push(`<meta property="og:image:height" content="${dims.height}">`)
      }
      if (ogTitleVal !== null && !hasOgAlt) {
        metaAdditions.push(`<meta property="og:image:alt" content="${escapeAttr(decodeEntities(ogTitleVal))}">`)
      }
    }
    if (ogTitleVal !== null && !hasTwitterTitle) {
      metaAdditions.push(`<meta name="twitter:title" content="${escapeAttr(decodeEntities(ogTitleVal))}">`)
    }
    if (ogDescVal !== null && !hasTwitterDesc) {
      metaAdditions.push(`<meta name="twitter:description" content="${escapeAttr(decodeEntities(ogDescVal))}">`)
    }
    if (faFontBase) {
      metaAdditions.push(
        `<style>@font-face{font-family:"Font Awesome 7 Brands";font-style:normal;font-weight:400;font-display:swap;src:url(${faFontBase}/webfonts/fa-brands-400.woff2) format("woff2")}@font-face{font-family:"Font Awesome 7 Free";font-style:normal;font-weight:400;font-display:swap;src:url(${faFontBase}/webfonts/fa-regular-400.woff2) format("woff2")}@font-face{font-family:"Font Awesome 7 Free";font-style:normal;font-weight:900;font-display:swap;src:url(${faFontBase}/webfonts/fa-solid-900.woff2) format("woff2")}</style>`
      )
    }
    html = `${headHtml}${metaAdditions.join('\n')}\n${restHtml}`
  }

  // 5. 分页页（/page/N/）与年月归档页（/archives/YYYY/）注入 noindex, follow + 分页标题去重
  const pageMatch = rawPath.match(/(?:^|\/)page\/(\d+)\//)
  const isPaginated = Boolean(pageMatch && Number(pageMatch[1]) > 1)
  const isDateArchive = /^archives\/\d{4}\//.test(rawPath)

  if ((isPaginated || isDateArchive) && html.includes('</head>') && !/<meta\s+name="robots"/i.test(html)) {
    html = html.replace('</head>', '<meta name="robots" content="noindex, follow">\n</head>')
  }

  if (isPaginated && curLoc.pageLabel) {
    const pageSuffix = curLoc.pageLabel.replace('{n}', pageMatch[1])
    html = html.replace(/<title>([\s\S]*?)<\/title>/i, (match, titleText) => {
      if (titleText.includes(pageSuffix)) return match
      const sepIdx = titleText.lastIndexOf(' | ')
      if (sepIdx > 0) {
        return `<title>${titleText.slice(0, sepIdx)} - ${pageSuffix}${titleText.slice(sepIdx)}</title>`
      }
      return `<title>${titleText} - ${pageSuffix}</title>`
    })
  }

  return html
}, 20)
