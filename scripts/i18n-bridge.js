'use strict'

const fs = require('fs')
const path = require('path')
const yaml = require('js-yaml')
const {
  SITE_ORIGIN,
  SERIES_ROUTES,
  ANNOUNCEMENT_SERIES_ORDER,
  LOCALES,
  LOCALE_BY_CODE,
  getLocaleByLanguage,
  buildLocalizedHref
} = require('./i18n-locales')

const REPO_ROOT = process.cwd()
const BASE_STATIC_ROUTES = ['/', '/about/', '/archives/', '/categories/', '/tags/']

function walkMarkdown(dir, baseDir, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walkMarkdown(full, baseDir, out)
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      out.push({ full, rel: path.relative(baseDir, full).replace(/\\/g, '/') })
    }
  }
  return out
}

function parsePostMeta(filePath, relPath) {
  const raw = fs.readFileSync(filePath, 'utf8')
  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!fmMatch) return null
  const fmText = fmMatch[1]
  let fm = {}
  try {
    const parsed = yaml.load(fmText)
    if (parsed && typeof parsed === 'object') fm = parsed
  } catch (_) {}
  const dm = fmText.match(/^date:\s*["']?(\d{4})-(\d{2})-(\d{2})/m)
  const route = dm ? `/${dm[1]}/${dm[2]}/${dm[3]}/${relPath.replace(/\.md$/, '')}/` : null
  const sm = fmText.match(/^series:\s*["']?([^\s"'\r\n]+)["']?/m)
  const im = fmText.match(/^series_index:\s*["']?(\d+)["']?/m)
  return {
    route,
    dateStr: dm ? `${dm[1]}-${dm[2]}-${dm[3]}` : '',
    title: typeof fm.title === 'string' ? fm.title.trim() : '',
    description: typeof fm.description === 'string' ? fm.description.trim() : '',
    series: sm ? sm[1] : null,
    seriesIndex: im ? Number(im[1]) : null
  }
}

function collectLocaleIndex() {
  const routeSets = {}
  const seriesCounts = {}
  const seriesIndexes = {}
  for (const loc of LOCALES) {
    const set = new Set(BASE_STATIC_ROUTES)
    const counts = {}
    const indexes = {}
    const postsDir = path.join(REPO_ROOT, loc.sourceDir, '_posts')
    for (const f of walkMarkdown(postsDir, postsDir)) {
      const meta = parsePostMeta(f.full, f.rel)
      if (!meta) continue
      if (meta.route) set.add(meta.route)
      if (meta.series) {
        if (meta.seriesIndex === 0 && meta.route) {
          indexes[meta.series] = {
            slug: meta.series,
            route: meta.route,
            title: meta.title,
            description: meta.description,
            dateStr: meta.dateStr
          }
        } else {
          counts[meta.series] = (counts[meta.series] || 0) + 1
        }
      }
    }
    routeSets[loc.code] = set
    seriesCounts[loc.code] = counts
    seriesIndexes[loc.code] = indexes
  }
  return { routeSets, seriesCounts, seriesIndexes }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function getOrderedSeries(curLoc, localeIndex, orderSlugs) {
  const curRoutes = localeIndex.routeSets[curLoc.code] || new Set(BASE_STATIC_ROUTES)
  const curIndexes = localeIndex.seriesIndexes[curLoc.code] || {}
  const knownBySlug = Object.fromEntries(SERIES_ROUTES.map(s => [s.slug, s]))
  const seen = new Set()
  const result = []

  // 自动发现尚未写入 SERIES_ROUTES 的新专栏（按目录页日期倒序排前，免改代码即可同步全站 7 语种）
  const extraSlugs = Object.keys(curIndexes)
    .filter(slug => !knownBySlug[slug])
    .sort((a, b) => (curIndexes[b].dateStr || '').localeCompare(curIndexes[a].dateStr || ''))

  for (const slug of [...extraSlugs, ...orderSlugs]) {
    if (seen.has(slug)) continue
    seen.add(slug)
    const known = knownBySlug[slug]
    const idxMeta = curIndexes[slug]
    const route = (idxMeta && idxMeta.route) || (known && known.route)
    if (!route || !curRoutes.has(route)) continue
    result.push({
      slug,
      route,
      icon: (known && known.icon) || 'fas fa-book',
      title: (idxMeta && idxMeta.title) || (curLoc.seriesTitles && curLoc.seriesTitles[slug]) || slug,
      description: (idxMeta && idxMeta.description) || ''
    })
  }
  return result
}

function normalizePagePath(rawPath) {
  let p = String(rawPath || '').replace(/\\/g, '/')
  p = p.replace(/^\/+/, '')
  p = p.replace(/(^|\/)index\.html$/, '$1')
  if (!p) return '/'
  if (!p.startsWith('/')) p = '/' + p
  if (!p.endsWith('/') && !path.extname(p)) p += '/'
  return p
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

let cachedLocaleIndex = null
let cachedLocalizedImgIndex = null
const LOCALE_IMG_PREFIXES = new Set(LOCALES.filter(l => !l.isDefault).map(l => l.slug))

function collectLocalizedImgIndex() {
  const bySlug = {}
  const imgRoot = path.join(REPO_ROOT, 'source', 'img')
  for (const slug of LOCALE_IMG_PREFIXES) {
    const set = new Set()
    const baseDir = path.join(imgRoot, slug)
    const walk = dir => {
      if (!fs.existsSync(dir)) return
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          walk(full)
        } else if (entry.isFile()) {
          set.add(path.relative(baseDir, full).replace(/\\/g, '/'))
        }
      }
    }
    walk(baseDir)
    bySlug[slug] = set
  }
  return bySlug
}

function getLocalizedImgIndex() {
  if (!cachedLocalizedImgIndex) {
    cachedLocalizedImgIndex = collectLocalizedImgIndex()
  }
  return cachedLocalizedImgIndex
}

function resolveLocalizedImgRel(curLoc, relPath) {
  if (!curLoc || curLoc.isDefault || !relPath) return relPath
  const firstSeg = relPath.split('/')[0]
  if (LOCALE_IMG_PREFIXES.has(firstSeg)) return relPath
  const idx = getLocalizedImgIndex()
  if (idx[curLoc.slug] && idx[curLoc.slug].has(relPath)) {
    return `${curLoc.slug}/${relPath}`
  }
  if (curLoc.slug !== 'zh-tw' && idx.en && idx.en.has(relPath)) {
    return `en/${relPath}`
  }
  return relPath
}

function getLocaleIndex() {
  if (!cachedLocaleIndex) {
    cachedLocaleIndex = collectLocaleIndex()
  }
  return cachedLocaleIndex
}

function getRouteSets() {
  return getLocaleIndex().routeSets
}

hexo.extend.filter.register('after_init', () => {
  cachedLocaleIndex = collectLocaleIndex()
  cachedLocalizedImgIndex = collectLocalizedImgIndex()
})

// 优先于 seo-a11y-enhance（priority 20）执行：统一归一化外语站 /img/ 路径，并按
// /img/<lang>/<rel> -> /img/en/<rel>（zh-tw 除外）-> /img/<rel> 自动分流本地化图片，
// 确保后续 CLS 宽高注入直接读取本地化图片的真实尺寸。
hexo.extend.filter.register('after_render:html', function (html) {
  if (typeof html !== 'string' || !html) return html
  const curLoc = getLocaleByLanguage(hexo.config.language)
  if (curLoc.isDefault) return html

  if (curLoc.prefix) {
    const escapedPrefix = escapeRegExp(curLoc.prefix)
    const imgPrefixRe = new RegExp(`(["'(])${escapedPrefix}\\/img\\/`, 'g')
    const absImgPrefixRe = new RegExp(`${escapeRegExp(SITE_ORIGIN)}${escapedPrefix}\\/img\\/`, 'g')
    html = html
      .replace(imgPrefixRe, '$1/img/')
      .replace(absImgPrefixRe, `${SITE_ORIGIN}/img/`)
  }

  const originRe = new RegExp(`(${escapeRegExp(SITE_ORIGIN)}\\/img\\/)([^"'()\\s?#]+)`, 'g')
  html = html
    .replace(/(["'(])\/img\/([^"'()\s?#]+)/g, (match, quote, rel) => {
      const resolved = resolveLocalizedImgRel(curLoc, rel)
      return resolved === rel ? match : `${quote}/img/${resolved}`
    })
    .replace(originRe, (match, prefix, rel) => {
      const resolved = resolveLocalizedImgRel(curLoc, rel)
      return resolved === rel ? match : `${prefix}${resolved}`
    })

  return html
}, 15)

// 全 7 语种 About 页动态专栏清单标签：构建期直接读取各语种 series_index: 0 目录页标题、摘要与实时篇数（零硬编码、永不漂移）
hexo.extend.tag.register('series_directory', function () {
  const curLoc = getLocaleByLanguage(hexo.config.language)
  const localeIndex = getLocaleIndex()
  const curCounts = localeIndex.seriesCounts[curLoc.code] || {}
  const availSeries = getOrderedSeries(curLoc, localeIndex, ANNOUNCEMENT_SERIES_ORDER)
  if (!availSeries.length) return ''

  const blocks = availSeries.map(s => {
    const href = buildLocalizedHref(curLoc, s.route)
    const count = curCounts[s.slug] || 0
    const countBadge = count > 0 && curLoc.aboutSeriesCountFormat
      ? ` <span class="series-dir-count">${escapeHtml(curLoc.aboutSeriesCountFormat.replace('{n}', count))}</span>`
      : ''
    const descHtml = s.description ? `\n<p>${escapeHtml(s.description)}</p>` : ''
    return `<h3 id="series-${escapeHtml(s.slug)}"><a href="${href}">${escapeHtml(s.title)}</a>${countBadge}</h3>${descHtml}`
  })

  return `<div class="series-directory-auto">\n${blocks.join('\n')}\n</div>`
})

// 注册自定义主题语言包（es / fr），无需修改 node_modules，CI 环境下 100% 生效
hexo.extend.filter.register('before_generate', () => {
  if (!hexo.theme || !hexo.theme.i18n) return
  for (const loc of LOCALES) {
    if (!loc.customThemeLangFile) continue
    const langPath = path.join(REPO_ROOT, loc.customThemeLangFile)
    if (!fs.existsSync(langPath)) continue
    try {
      const data = yaml.load(fs.readFileSync(langPath, 'utf8'))
      if (data && typeof data === 'object') {
        hexo.theme.i18n.set(loc.code, data)
      }
    } catch (err) {
      hexo.log.warn(`[i18n-bridge] Failed to load theme language ${loc.code}: ${err.message}`)
    }
  }
}, 15)

// Butterfly 在 before_generate 阶段（priority 10）合并主题配置，
// 此处以 priority 20 为全部 7 个语种生成统一导航菜单 + 多语种下拉切换器。
hexo.extend.filter.register('before_generate', () => {
  if (!hexo.theme || !hexo.theme.config) return
  const curLoc = getLocaleByLanguage(hexo.config.language)
  const localeIndex = getLocaleIndex()
  const curCounts = localeIndex.seriesCounts[curLoc.code] || {}

  const menu = {}
  menu[curLoc.nav.home] = '/ || fas fa-home'

  const seriesSub = {}
  const menuSeries = getOrderedSeries(curLoc, localeIndex, SERIES_ROUTES.map(s => s.slug))
  for (const s of menuSeries) {
    const baseLabel = (curLoc.seriesMenuLabels && curLoc.seriesMenuLabels[s.slug]) || s.title
    if (baseLabel) {
      const count = curCounts[s.slug] || 0
      const countTag = count > 0 && curLoc.seriesCountFormat
        ? ` ${curLoc.seriesCountFormat.replace('{n}', count)}`
        : ''
      seriesSub[`${baseLabel}${countTag}`] = `${s.route} || ${s.icon}`
    }
  }
  if (Object.keys(seriesSub).length > 0) {
    menu[`${curLoc.nav.series} || fas fa-book-open`] = seriesSub
  }

  // 动态构建侧边栏公告专栏导流列表，篇数与新增专栏均由构建期真实扫描得出（零硬编码）
  if (curLoc.announcement && hexo.theme.config.aside && hexo.theme.config.aside.card_announcement) {
    const availSeries = getOrderedSeries(curLoc, localeIndex, ANNOUNCEMENT_SERIES_ORDER)
    if (availSeries.length > 0) {
      const introHtml = curLoc.announcement.intro.replace('{count}', availSeries.length)
      const itemsHtml = availSeries.map(s => {
        const title = (curLoc.seriesTitles && curLoc.seriesTitles[s.slug]) || s.title
        const count = curCounts[s.slug] || 0
        const countSuffix = count > 0 && curLoc.announcement.countFormat
          ? curLoc.announcement.countFormat.replace('{n}', count)
          : ''
        const href = buildLocalizedHref(curLoc, s.route)
        return `<li><a href="${href}">${escapeHtml(title)}${escapeHtml(countSuffix)}</a></li>`
      }).join('\n')
      hexo.theme.config.aside.card_announcement.content =
        `<div class="announcement-intro">${introHtml}</div>\n<ul class="announcement-links">\n${itemsHtml}\n</ul>`
    }
  }

  menu[curLoc.nav.archives] = '/archives/ || fas fa-archive'
  menu[curLoc.nav.categories] = '/categories/ || fas fa-folder'
  menu[curLoc.nav.tags] = '/tags/ || fas fa-tags'
  if (curLoc.isDefault && curLoc.nav.resources) {
    menu[curLoc.nav.resources] = '/claude-code-resources/ || fas fa-compass'
  }
  menu[curLoc.nav.about] = '/about/ || fas fa-user'

  const langSub = {}
  for (const loc of LOCALES) {
    const icon = loc.code === curLoc.code ? 'fas fa-check' : 'fas fa-globe'
    langSub[loc.nativeLabel] = `/#lang-${loc.code} || ${icon}`
  }
  menu[`${curLoc.shortLabel} || fas fa-globe`] = langSub

  hexo.theme.config.menu = menu

  // 按语种覆盖归档月度日期格式，避免非中文站点归档标题出现“YYYY年MM月”
  if (curLoc.archiveDateFormat && hexo.theme.config.aside && hexo.theme.config.aside.card_archives) {
    hexo.theme.config.aside.card_archives.format = curLoc.archiveDateFormat
  }
}, 20)

/**
 * 7 语种桥接过滤器（/ <-> /en/ /ja/ /ko/ /zh-tw/ /es/ /fr/）：
 * 1. 非默认语种共享主站 /img/ 静态资源，且同语种尚未翻译的站内文章链接自动降级为纯文本（零 404、零跨语种串跳）；
 * 2. 下拉语言菜单直达对应语种同篇文章（未翻译时自动回退目标语种首页），并标注 data-lang-switch；
 * 3. 为已翻译成对页面输出完整 N 向 hreflang 互指矩阵与 x-default；
 * 4. 在默认中文主站注入首次访问浏览器语言自动分流（母语优先 -> 非中文英语兜底 -> 手动偏好永久记忆，跳过爬虫）。
 */
hexo.extend.filter.register('after_render:html', function (html, data) {
  if (typeof html !== 'string' || !html) return html
  const routeSets = getRouteSets()
  const curLoc = getLocaleByLanguage(hexo.config.language)
  const curRoutes = routeSets[curLoc.code] || new Set(BASE_STATIC_ROUTES)
  const relRoute = normalizePagePath(data && data.path)

  // 1. 非默认语种：未译站内同语种文章链接自动降级为纯文本（/img/ 归一化与多语种图片分流已在 priority 15 完成）
  if (!curLoc.isDefault && curLoc.prefix) {
    const escapedPrefix = escapeRegExp(curLoc.prefix)
    const postLinkRe = new RegExp(
      `<a\\b[^>]*\\bhref="${escapedPrefix}(\\/\\d{4}\\/\\d{2}\\/\\d{2}\\/[^"#?]+\\/)"[^>]*>([\\s\\S]*?)<\\/a>`,
      'gi'
    )

    html = html.replace(postLinkRe, (match, targetRel, inner) => (curRoutes.has(targetRel) ? match : inner))
  }

  // 1b. 全 7 语种识别文末“系列导航”标题，自动打标卡片样式 class 并隐藏右侧 TOC 条目
  const seriesNavHeadingRe = /<h2(\s+id="([^"]+)")([^>]*)>([\s\S]*?)<\/h2>/gi
  let seriesNavId = null
  html = html.replace(seriesNavHeadingRe, (match, idAttr, idVal, restAttrs, inner) => {
    const plain = inner.replace(/<[^>]+>/g, '').trim()
    if (/^(系列导航|系列導覽|系列導航|Series Navigation|シリーズナビゲーション|連載ナビゲーション|シリーズ案内|シリーズ一覧|시리즈 내비게이션|시리즈 탐색|시리즈 안내|Navegación (?:de|en) la serie|Navigation (?:de|dans) la série)$/i.test(plain)) {
      seriesNavId = idVal
      if (/class="/i.test(restAttrs)) {
        return `<h2${idAttr}${restAttrs.replace(/class="/i, 'class="series-nav-heading ')}>${inner}</h2>`
      }
      return `<h2${idAttr} class="series-nav-heading"${restAttrs}>${inner}</h2>`
    }
    return match
  })
  if (seriesNavId) {
    const escapedId = escapeRegExp(seriesNavId)
    const encodedId = escapeRegExp(encodeURIComponent(seriesNavId))
    const tocItemRe = new RegExp(
      `<li class="toc-item([^"]*)">(\\s*<a class="toc-link" href="#(?:${escapedId}|${encodedId})")`,
      'gi'
    )
    html = html.replace(tocItemRe, '<li class="toc-item$1 toc-series-nav-hidden">$2')
  }

  // 2. 替换下拉语言菜单里的 /#lang-<code> 占位锚点（同时覆盖桌面顶栏和移动端侧栏）
  html = html.replace(
    /href="[^"]*#lang-([A-Za-z-]+)"/g,
    (match, code) => {
      const targetLoc = LOCALE_BY_CODE[code]
      if (!targetLoc) return match
      const targetSet = routeSets[targetLoc.code]
      const targetHref = (targetSet && targetSet.has(relRoute))
        ? buildLocalizedHref(targetLoc, relRoute)
        : buildLocalizedHref(targetLoc, '/')
      return `href="${targetHref}" data-lang-switch="${targetLoc.code}"`
    }
  )

  // 3. 注入 N 向 hreflang 矩阵 + 首次访问浏览器语言自动分流与偏好记忆脚本
  if (html.includes('</head>')) {
    const headParts = []
    const availLocales = LOCALES.filter(loc => routeSets[loc.code] && routeSets[loc.code].has(relRoute))

    if (availLocales.length >= 2) {
      for (const loc of availLocales) {
        const absUrl = `${SITE_ORIGIN}${buildLocalizedHref(loc, relRoute)}`
        headParts.push(`<link rel="alternate" hreflang="${loc.hreflang}" href="${absUrl}">`)
      }
      const xDefaultLoc = LOCALE_BY_CODE['zh-CN']
      headParts.push(`<link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}${buildLocalizedHref(xDefaultLoc, relRoute)}">`)
    }

    let autoRedirectBlock = ''
    if (curLoc.isDefault) {
      const targetMap = {}
      for (const loc of availLocales) {
        if (!loc.isDefault) {
          targetMap[loc.code] = buildLocalizedHref(loc, relRoute)
        }
      }
      if (Object.keys(targetMap).length > 0) {
        const safeTargetMap = JSON.stringify(targetMap).replace(/<\//g, '<\\/')
        autoRedirectBlock =
          `if(!pref&&!/bot|crawl|spider|slurp|bingpreview|lighthouse|headless|facebookexternalhit|twitterbot|whatsapp|telegrambot|slackbot|duckduckbot|yandex|baiduspider|sogou|bytespider|gptbot|claudebot|google-inspectiontool|yeti|daum|line|kakao|micromessenger|wechat|pinterest|discordbot|embedly|oai-searchbot|perplexitybot|amazonbot/i.test(navigator.userAgent||'')){` +
          `var M=${safeTargetMap},ls=(navigator.languages&&navigator.languages.length)?navigator.languages:[navigator.language||''],nonZh=false,dst='';` +
          `for(var i=0;i<ls.length;i++){var l=String(ls[i]||'').toLowerCase();if(!l)continue;` +
          `if(/^zh-(tw|hk|mo|hant)/.test(l)){if(M['zh-TW']){dst=M['zh-TW'];}break;}` +
          `if(/^zh\\b|^zh-/.test(l)){nonZh=false;break;}` +
          `nonZh=true;` +
          `var p=l.split('-')[0];` +
          `if(M[p]){dst=M[p];break;}` +
          `}` +
          `if(!dst&&nonZh&&M.en){dst=M.en;}` +
          `if(dst){location.replace(dst+location.search+location.hash);return;}` +
          `}`
      }
    }

    // 跨语种切换必须绕过 PJAX 强制整页跳转，确保 <html lang>、#local-search、#sidebar 与 GLOBAL_CONFIG 完整切换
    headParts.push(
      `<script>(function(){try{var k='hippo_lang_pref',pref=localStorage.getItem(k);${autoRedirectBlock}document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[data-lang-switch]');if(!a)return;try{localStorage.setItem(k,a.getAttribute('data-lang-switch'));}catch(_){}if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&e.button===0&&a.href){e.preventDefault();e.stopImmediatePropagation();location.assign(a.href);}},true);}catch(_){}})();</script>`
    )

    // 4. 根目录 404.html 多语种 SEO 修正 + 按访问路径前缀客户端本地化
    if (curLoc.isDefault && relRoute === '/404.html') {
      html = html
        .replace(/<title>[\s\S]*?<\/title>/i, `<title>${curLoc.error404.title}</title>`)
        .replace(/<link\s+rel="canonical"[^>]*>\s*/i, '')
      headParts.push('<meta name="robots" content="noindex">')

      const errMap = {}
      for (const loc of LOCALES) {
        errMap[loc.code] = {
          prefix: loc.prefix,
          home: buildLocalizedHref(loc, '/'),
          title: loc.error404.title,
          subtitle: loc.error404.subtitle,
          backHome: loc.error404.backHome
        }
      }
      const safeErrMap = JSON.stringify(errMap).replace(/<\//g, '<\\/')
      html = html.replace(
        /(<div class="error_subtitle">[\s\S]*?<\/div>)/i,
        `$1<a class="error-home-btn" href="/">${curLoc.error404.backHome}</a>`
      )
      html = html.replace(
        '</body>',
        `<script>(function(){try{var E=${safeErrMap},p=location.pathname||'',code='zh-CN';for(var c in E){if(E[c].prefix&&(p===E[c].prefix||p.indexOf(E[c].prefix+'/')===0)){code=c;break;}}if(code==='zh-CN'){var pref=localStorage.getItem('hippo_lang_pref');if(pref&&E[pref]&&p.indexOf('/20')!==0)code=pref;}var cfg=E[code];if(!cfg)return;document.documentElement.lang=code;document.title=cfg.title;var sub=document.querySelector('.error_subtitle');if(sub)sub.textContent=cfg.subtitle;var btn=document.querySelector('.error-home-btn');if(btn){btn.textContent=cfg.backHome;btn.setAttribute('href',cfg.home);}}catch(_){}})();</script>\n</body>`
      )
    }

    html = html.replace('</head>', `${headParts.join('\n')}\n</head>`)
  }

  return html
}, 25)
