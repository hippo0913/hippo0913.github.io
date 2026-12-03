'use strict'

const { SITE_ORIGIN, getLocaleByLanguage, buildLocalizedHref } = require('./i18n-locales')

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

/**
 * 构建期 SEO、LCP 与无障碍增强（零修改 node_modules，全面支持 7 语种）：
 * 1. 移除非首页/非文章页遗留的空 JSON-LD 标签；
 * 2. 为文章页 BlogPosting 补全 description/inLanguage/mainEntityOfPage/publisher，并注入 BreadcrumbList；
 * 3. 为首页前 2 张首屏封面解除 loading='lazy' 并标记 fetchpriority="high"；
 * 4. 补齐分页箭头、站内搜索输入框/关闭按钮及 Mermaid 按钮的 aria-label 与 id/name；
 * 5. 对分页与年月归档薄内容页注入 noindex, follow 并在 <title> 追加本地化页码去重。
 */
hexo.extend.filter.register('after_render:html', function (html, data) {
  if (typeof html !== 'string' || !html) return html

  const curLoc = getLocaleByLanguage(hexo.config.language)
  const a11y = curLoc.a11y
  const homeUrl = `${SITE_ORIGIN}${buildLocalizedHref(curLoc, '/')}`

  // 1. 移除空的 JSON-LD script 标签
  html = html.replace(/<script\s+type="application\/ld\+json">\s*<\/script>/gi, '')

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

          return `<script type="application/ld+json">${safeJsonLd(ld)}</script><script type="application/ld+json">${safeJsonLd(breadcrumb)}</script>`
        } catch (err) {
          return match
        }
      }
    )
  }

  // 3. 列表页（含首页）首屏前 2 张封面图解除懒加载，加速 LCP
  if (html.includes('id="recent-posts"')) {
    let coverIdx = 0
    html = html.replace(/<img\s+class="post-bg"[^>]*>/gi, tag => {
      coverIdx += 1
      if (coverIdx === 1) {
        return tag.replace(/\s+loading=['"]lazy['"]/i, ' loading="eager" fetchpriority="high"')
      }
      if (coverIdx === 2) {
        return tag.replace(/\s+loading=['"]lazy['"]/i, ' loading="eager"')
      }
      return tag
    })
  }

  // 4. 分页箭头、站内搜索框与 Mermaid 按钮的无障碍标签补齐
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
  const openDiagramJs = JSON.stringify(a11y.openDiagram).replace(/<\//g, '<\\/')
  html = html.replace(
    /btn\.className\s*=\s*'mermaid-open-btn'/g,
    `btn.className = 'mermaid-open-btn'; btn.setAttribute('aria-label', ${openDiagramJs}); btn.title = ${openDiagramJs}`
  )

  // 5. 分页页（/page/N/）与年月归档页（/archives/YYYY/）注入 noindex, follow + 分页标题去重
  const rawPath = String((data && data.path) || '').replace(/\\/g, '/').replace(/^\/+/, '')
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
