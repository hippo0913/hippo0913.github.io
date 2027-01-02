'use strict'

const fs = require('fs')
const path = require('path')
const yaml = require('js-yaml')
const {
  SITE_ORIGIN,
  SERIES_ROUTES,
  ANNOUNCEMENT_SERIES_ORDER,
  START_HERE_SERIES_SLUGS,
  QUICK_GUIDE_ROUTES,
  OSS_KITS,
  FOLLOW_IT_ENDPOINTS,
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
  const routeMetas = {}
  const seriesPosts = {}
  for (const loc of LOCALES) {
    const set = new Set(BASE_STATIC_ROUTES)
    const counts = {}
    const indexes = {}
    const metas = {}
    const postsBySeries = {}
    const postsDir = path.join(REPO_ROOT, loc.sourceDir, '_posts')
    for (const f of walkMarkdown(postsDir, postsDir)) {
      const meta = parsePostMeta(f.full, f.rel)
      if (!meta) continue
      if (meta.route) {
        set.add(meta.route)
        metas[meta.route] = {
          title: meta.title,
          series: meta.series,
          seriesIndex: meta.seriesIndex,
          dateStr: meta.dateStr
        }
      }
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
          if (meta.route) {
            if (!postsBySeries[meta.series]) postsBySeries[meta.series] = []
            postsBySeries[meta.series].push({
              route: meta.route,
              title: meta.title,
              seriesIndex: meta.seriesIndex,
              dateStr: meta.dateStr
            })
          }
        }
      }
    }
    for (const slug of Object.keys(postsBySeries)) {
      postsBySeries[slug].sort((a, b) => {
        const ai = a.seriesIndex != null ? a.seriesIndex : 999999
        const bi = b.seriesIndex != null ? b.seriesIndex : 999999
        if (ai !== bi) return ai - bi
        return (a.dateStr || '').localeCompare(b.dateStr || '')
      })
    }
    routeSets[loc.code] = set
    seriesCounts[loc.code] = counts
    seriesIndexes[loc.code] = indexes
    routeMetas[loc.code] = metas
    seriesPosts[loc.code] = postsBySeries
  }
  return { routeSets, seriesCounts, seriesIndexes, routeMetas, seriesPosts }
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

function renderSubscribeBar(curLoc, slot) {
  const sub = curLoc.subscribe
  const ep = FOLLOW_IT_ENDPOINTS[curLoc.followItLang || 'en']
  if (!sub || !ep || !ep.action) return ''
  const rssHref = buildLocalizedHref(curLoc, '/atom.xml')
  return (
    `<div class="hippo-sub-bar hippo-sub-bar--${escapeHtml(slot)}">` +
      `<div class="hippo-sub-copy">` +
        `<div class="hippo-sub-title"><i class="fas fa-envelope-open-text fa-fw" aria-hidden="true"></i><span>${escapeHtml(sub.title)}</span></div>` +
        (sub.desc ? `<div class="hippo-sub-desc">${escapeHtml(sub.desc)}</div>` : '') +
      `</div>` +
      `<form class="hippo-sub-form" action="${escapeHtml(ep.action)}" method="post" target="_blank" rel="noopener" data-hippo-subscribe="${escapeHtml(slot)}" data-locale="${escapeHtml(curLoc.code)}">` +
        `<input class="hippo-sub-input" type="email" name="email" required autocomplete="email" aria-label="${escapeHtml(sub.placeholder)}" placeholder="${escapeHtml(sub.placeholder)}">` +
        `<button class="hippo-sub-submit" type="submit">${escapeHtml(sub.button)}</button>` +
        `<a class="hippo-sub-rss" href="${rssHref}" data-hippo-cta="rss" data-cta-slot="${escapeHtml(slot)}" aria-label="${escapeHtml(sub.rssLabel || 'RSS')}"><i class="fas fa-rss fa-fw" aria-hidden="true"></i><span>${escapeHtml(sub.rssLabel || 'RSS')}</span></a>` +
      `</form>` +
    `</div>`
  )
}

function resolvePostOssKit(meta, relRoute) {
  const series = meta && meta.series ? String(meta.series) : ''
  if (series) {
    const bySeries = OSS_KITS.find(k => Array.isArray(k.series) && k.series.includes(series))
    if (bySeries) return bySeries
  }
  const route = String(relRoute || '')
  const byPath = OSS_KITS.find(k => k.pathMatch && k.pathMatch.test(route))
  return byPath || null
}

function renderStartHereBlock(curLoc, localeIndex) {
  const cfg = curLoc.startHere
  if (!cfg) return ''
  const curRoutes = localeIndex.routeSets[curLoc.code] || new Set(BASE_STATIC_ROUTES)
  const curCounts = localeIndex.seriesCounts[curLoc.code] || {}
  const knownBySlug = Object.fromEntries(SERIES_ROUTES.map(s => [s.slug, s]))
  const curIndexes = localeIndex.seriesIndexes[curLoc.code] || {}

  const cards = []
  for (const slug of START_HERE_SERIES_SLUGS) {
    const known = knownBySlug[slug]
    const idxMeta = curIndexes[slug]
    const route = (idxMeta && idxMeta.route) || (known && known.route)
    if (!route || !curRoutes.has(route)) continue
    const title = (curLoc.seriesTitles && curLoc.seriesTitles[slug]) || (idxMeta && idxMeta.title) || slug
    const blurb = (cfg.seriesBlurbs && cfg.seriesBlurbs[slug]) || ''
    const count = curCounts[slug] || 0
    const countLabel = count > 0 && curLoc.aboutSeriesCountFormat
      ? curLoc.aboutSeriesCountFormat.replace('{n}', count)
      : ''
    const href = buildLocalizedHref(curLoc, route)
    const icon = (known && known.icon) || 'fas fa-book'
    cards.push(
      `<a class="hippo-sh-card" href="${href}">` +
        `<div class="hippo-sh-card-top">` +
          `<span class="hippo-sh-icon"><i class="${escapeHtml(icon)} fa-fw" aria-hidden="true"></i></span>` +
          (countLabel ? `<span class="hippo-sh-count">${escapeHtml(countLabel)}</span>` : '') +
        `</div>` +
        `<div class="hippo-sh-card-title">${escapeHtml(title)}</div>` +
        (blurb ? `<div class="hippo-sh-card-desc">${escapeHtml(blurb)}</div>` : '') +
      `</a>`
    )
  }
  if (!cards.length) return ''

  const ossCfg = curLoc.ossKits
  let ossHtml = ''
  if (ossCfg && ossCfg.items) {
    const kitCards = OSS_KITS.map(kit => {
      const desc = ossCfg.items[kit.key] || ''
      return (
        `<a class="hippo-oss-card" href="${escapeHtml(kit.href)}" target="_blank" rel="noopener noreferrer" data-hippo-cta="github-kit" data-kit="${escapeHtml(kit.repo)}" data-cta-slot="home">` +
          `<div class="hippo-oss-top">` +
            `<span class="hippo-oss-repo"><i class="fab fa-github fa-fw" aria-hidden="true"></i><span>${escapeHtml(kit.repo)}</span></span>` +
            `<span class="hippo-oss-badge">${escapeHtml(ossCfg.starLabel || 'Star')}</span>` +
          `</div>` +
          (desc ? `<div class="hippo-oss-desc">${escapeHtml(desc)}</div>` : '') +
        `</a>`
      )
    })
    if (kitCards.length) {
      ossHtml =
        `<div class="hippo-oss-section">` +
          `<div class="hippo-oss-label"><i class="fab fa-github fa-fw" aria-hidden="true"></i><span>${escapeHtml(ossCfg.sectionLabel)}</span></div>` +
          `<div class="hippo-oss-grid">${kitCards.join('')}</div>` +
        `</div>`
    }
  }

  const quickLinks = []
  for (const qg of QUICK_GUIDE_ROUTES) {
    const label = cfg.quickTitles && cfg.quickTitles[qg.key]
    if (!label) continue
    let href = ''
    let extraAttrs = ''
    if (qg.href) {
      href = qg.href
      if (qg.external) extraAttrs = ' target="_blank" rel="noopener noreferrer"'
    } else {
      if (!curRoutes.has(qg.route)) continue
      href = buildLocalizedHref(curLoc, qg.route)
    }
    quickLinks.push(
      `<a class="hippo-sh-pill" href="${escapeHtml(href)}"${extraAttrs}><i class="${escapeHtml(qg.icon)} fa-fw" aria-hidden="true"></i><span>${escapeHtml(label)}</span></a>`
    )
  }

  const aboutHref = buildLocalizedHref(curLoc, '/about/')
  const quickHtml = quickLinks.length
    ? `<div class="hippo-sh-quick"><span class="hippo-sh-quick-label">${escapeHtml(cfg.quickLabel)}</span><div class="hippo-sh-pills">${quickLinks.join('')}</div></div>`
    : ''
  const subHtml = renderSubscribeBar(curLoc, 'home')

  return (
    `<section class="hippo-start-here" aria-label="${escapeHtml(cfg.eyebrow)}">` +
      `<div class="hippo-sh-head">` +
        `<div class="hippo-sh-head-main">` +
          `<span class="hippo-sh-eyebrow">${escapeHtml(cfg.eyebrow)}</span>` +
          `<div class="hippo-sh-heading">${escapeHtml(cfg.heading)}</div>` +
        `</div>` +
        `<a class="hippo-sh-about" href="${aboutHref}">${escapeHtml(cfg.aboutLink)} <i class="fas fa-arrow-right fa-fw" aria-hidden="true"></i></a>` +
      `</div>` +
      `<div class="hippo-sh-grid">${cards.join('')}</div>` +
      ossHtml +
      quickHtml +
      subHtml +
    `</section>`
  )
}

function renderPostCtaBlock(curLoc, localeIndex, relRoute) {
  const cfg = curLoc.postCta
  if (!cfg) return ''
  const curRoutes = localeIndex.routeSets[curLoc.code] || new Set(BASE_STATIC_ROUTES)
  const curMetas = localeIndex.routeMetas[curLoc.code] || {}
  const curIndexes = localeIndex.seriesIndexes[curLoc.code] || {}
  const curSeriesPosts = localeIndex.seriesPosts[curLoc.code] || {}
  const curCounts = localeIndex.seriesCounts[curLoc.code] || {}
  const knownBySlug = Object.fromEntries(SERIES_ROUTES.map(s => [s.slug, s]))
  const meta = curMetas[relRoute]

  const navLinks = []
  if (meta && meta.series) {
    const list = curSeriesPosts[meta.series] || []
    let nextPost = null
    if (meta.seriesIndex === 0) {
      nextPost = list[0] || null
    } else {
      const idx = list.findIndex(p => p.route === relRoute)
      if (idx >= 0 && idx + 1 < list.length) {
        nextPost = list[idx + 1]
      }
    }
    if (nextPost && curRoutes.has(nextPost.route)) {
      navLinks.push(
        `<a class="hippo-cta-primary" href="${buildLocalizedHref(curLoc, nextPost.route)}">` +
          `<span class="hippo-cta-kicker">${escapeHtml(cfg.nextLabel)}</span>` +
          `<span class="hippo-cta-text">${escapeHtml(nextPost.title)}</span>` +
          `<i class="fas fa-arrow-right fa-fw" aria-hidden="true"></i>` +
        `</a>`
      )
    }
    const idxMeta = curIndexes[meta.series]
    const known = knownBySlug[meta.series]
    const seriesRoute = (idxMeta && idxMeta.route) || (known && known.route)
    if (seriesRoute && seriesRoute !== relRoute && curRoutes.has(seriesRoute)) {
      const seriesTitle = (curLoc.seriesTitles && curLoc.seriesTitles[meta.series]) || (idxMeta && idxMeta.title) || meta.series
      const count = curCounts[meta.series] || 0
      const countSuffix = count > 0 && curLoc.seriesCountFormat
        ? ` ${curLoc.seriesCountFormat.replace('{n}', count)}`
        : ''
      navLinks.push(
        `<a class="hippo-cta-secondary" href="${buildLocalizedHref(curLoc, seriesRoute)}">` +
          `<i class="fas fa-book-open fa-fw" aria-hidden="true"></i>` +
          `<span>${escapeHtml(cfg.seriesIndexLabel)} · ${escapeHtml(seriesTitle)}${escapeHtml(countSuffix)}</span>` +
        `</a>`
      )
    }
  }

  if (!navLinks.length) {
    navLinks.push(
      `<a class="hippo-cta-secondary" href="${buildLocalizedHref(curLoc, '/about/')}">` +
        `<i class="fas fa-compass fa-fw" aria-hidden="true"></i>` +
        `<span>${escapeHtml(cfg.allSeriesLabel)}</span>` +
      `</a>`
    )
  }

  const matchedKit = resolvePostOssKit(meta, relRoute)
  const ossCfg = curLoc.ossKits
  let kitHtml = ''
  if (matchedKit && ossCfg && ossCfg.items) {
    const kitDesc = ossCfg.items[matchedKit.key] || ''
    kitHtml =
      `<div class="hippo-cta-kit">` +
        `<div class="hippo-cta-kit-info">` +
          `<div class="hippo-cta-kit-kicker"><i class="fab fa-github fa-fw" aria-hidden="true"></i><span>${escapeHtml(ossCfg.postKicker)}</span></div>` +
          `<div class="hippo-cta-kit-repo">${escapeHtml(matchedKit.repo)}</div>` +
          (kitDesc ? `<div class="hippo-cta-kit-desc">${escapeHtml(kitDesc)}</div>` : '') +
        `</div>` +
        `<a class="hippo-cta-kit-btn" href="${escapeHtml(matchedKit.href)}" target="_blank" rel="noopener noreferrer" data-hippo-cta="github-kit" data-kit="${escapeHtml(matchedKit.repo)}" data-cta-slot="post">` +
          `<i class="fab fa-github fa-fw" aria-hidden="true"></i><span>${escapeHtml(ossCfg.postCtaLabel)}</span><i class="fas fa-arrow-up-right-from-square fa-fw" aria-hidden="true"></i>` +
        `</a>` +
      `</div>`
  }

  const rssHref = buildLocalizedHref(curLoc, '/atom.xml')
  const aboutHref = buildLocalizedHref(curLoc, '/about/')
  const subHtml = renderSubscribeBar(curLoc, 'post')

  return (
    `<aside class="hippo-post-cta" aria-label="${escapeHtml(cfg.title)}">` +
      kitHtml +
      `<div class="hippo-cta-row">` +
        `<div class="hippo-cta-main">` +
          `<div class="hippo-cta-title">${escapeHtml(cfg.title)}</div>` +
          `<div class="hippo-cta-nav">${navLinks.join('')}</div>` +
        `</div>` +
        `<div class="hippo-cta-actions">` +
          `<a class="hippo-cta-btn" href="https://github.com/hippo0913" target="_blank" rel="noopener" data-hippo-cta="github-profile" data-cta-slot="post"><i class="fab fa-github fa-fw" aria-hidden="true"></i><span>${escapeHtml(cfg.githubLabel)}</span></a>` +
          `<a class="hippo-cta-btn" href="${rssHref}" data-hippo-cta="rss" data-cta-slot="post"><i class="fas fa-rss fa-fw" aria-hidden="true"></i><span>${escapeHtml(cfg.rssLabel)}</span></a>` +
          `<a class="hippo-cta-btn" href="${aboutHref}"><i class="fas fa-user fa-fw" aria-hidden="true"></i><span>${escapeHtml(cfg.aboutLabel)}</span></a>` +
        `</div>` +
      `</div>` +
      subHtml +
    `</aside>`
  )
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

const LANG_BANNER_COPY = {
  en: { msg: 'Read this page in English?', btn: 'Switch to English', close: 'Dismiss language suggestion' },
  ja: { msg: 'このページを日本語で読みますか？', btn: '日本語に切り替え', close: '言語の提案を閉じる' },
  ko: { msg: '이 페이지를 한국어로 읽으시겠습니까?', btn: '한국어로 전환', close: '언어 제안 닫기' },
  'zh-TW': { msg: '要以繁體中文閱讀此頁面嗎？', btn: '切換至繁體中文', close: '關閉語言建議' },
  es: { msg: '¿Prefieres leer esta página en español?', btn: 'Cambiar a Español', close: 'Cerrar sugerencia de idioma' },
  fr: { msg: 'Lire cette page en français ?', btn: 'Passer en Français', close: 'Fermer la suggestion de langue' },
  ru: { msg: 'Читать эту страницу на русском?', btn: 'Перейти на русский', close: 'Закрыть предложение языка' }
}

function matchSuggestedLocale(languages, targetMap) {
  if (!targetMap || typeof targetMap !== 'object') return null
  const list = Array.isArray(languages) ? languages : [languages || '']
  let nonZh = false
  let code = ''
  for (let i = 0; i < list.length; i++) {
    const l = String(list[i] || '').trim().toLowerCase().replace(/_/g, '-')
    if (!l) continue
    if (/^zh-(?:tw|hk|mo|hant)(?:-|$)|^zh-[a-z]+-hant(?:-|$)/.test(l)) {
      if (targetMap['zh-TW']) code = 'zh-TW'
      break
    }
    if (/^zh(?:-|$)/.test(l)) {
      nonZh = false
      break
    }
    nonZh = true
    const primary = l.split('-')[0]
    if (targetMap[primary]) {
      code = primary
      break
    }
  }
  if (!code && nonZh && targetMap.en) code = 'en'
  return code || null
}

function buildLangBridgeScript(hrefMap, enableBanner) {
  const shouldEnable = typeof enableBanner === 'boolean'
    ? enableBanner
    : Boolean(hrefMap && Object.keys(hrefMap).length > 0)
  let bannerBlock = ''
  if (shouldEnable) {
    const safeHrefMap = JSON.stringify(hrefMap || {}).replace(/<\//g, '<\\/')
    const safeCopyMap = JSON.stringify(LANG_BANNER_COPY).replace(/<\//g, '<\\/')
    bannerBlock =
      `var M0=${safeHrefMap},C=${safeCopyMap};` +
      `var rmBar=function(){var b=document.getElementById('hippo-lang-banner');if(b&&b.parentNode)b.parentNode.removeChild(b);};` +
      `var syncBanner=function(fromPjax){` +
      `var curPref=null;try{curPref=localStorage.getItem(k);}catch(_){}` +
      `if(dismissed||curPref){rmBar();return;}` +
      `if(!document.body)return;` +
      `var M=fromPjax?{}:M0,el=document.getElementById('hippo-lang-targets');` +
      `if(el){try{M=JSON.parse(el.textContent||'{}')||{};}catch(_){M={};}}` +
      `var ls=(navigator.languages&&navigator.languages.length)?navigator.languages:[navigator.language||''],nonZh=false,code='';` +
      `for(var i=0;i<ls.length;i++){var l=String(ls[i]||'').trim().toLowerCase().replace(/_/g,'-');if(!l)continue;` +
      `if(/^zh-(?:tw|hk|mo|hant)(?:-|$)|^zh-[a-z]+-hant(?:-|$)/.test(l)){if(M['zh-TW']){code='zh-TW';}break;}` +
      `if(/^zh(?:-|$)/.test(l)){nonZh=false;break;}` +
      `nonZh=true;` +
      `var p=l.split('-')[0];` +
      `if(M[p]){code=p;break;}` +
      `}` +
      `if(!code&&nonZh&&M.en){code='en';}` +
      `var href=code?M[code]:'';` +
      `if(!href){rmBar();return;}` +
      `var copy=C[code]||C.en,fullHref=href+(location.search||'')+(location.hash||'');` +
      `var bar=document.getElementById('hippo-lang-banner');` +
      `if(bar){` +
      `bar.setAttribute('aria-label',copy.msg);bar.setAttribute('lang',code);` +
      `var mEl=bar.querySelector('.hippo-lang-banner-msg'),lEl=bar.querySelector('a[data-lang-switch]'),cEl=bar.querySelector('button[data-lang-banner-close]');` +
      `if(mEl)mEl.textContent=copy.msg;` +
      `if(lEl){lEl.setAttribute('data-lang-switch',code);lEl.setAttribute('href',fullHref);lEl.textContent=copy.btn;}` +
      `if(cEl)cEl.setAttribute('aria-label',copy.close);` +
      `return;` +
      `}` +
      `bar=document.createElement('div');bar.id='hippo-lang-banner';bar.className='hippo-lang-banner';bar.setAttribute('role','region');bar.setAttribute('aria-label',copy.msg);bar.setAttribute('lang',code);` +
      `var inner=document.createElement('div');inner.className='hippo-lang-banner-inner';` +
      `var msg=document.createElement('span');msg.className='hippo-lang-banner-msg';msg.textContent=copy.msg;` +
      `var actions=document.createElement('div');actions.className='hippo-lang-banner-actions';` +
      `var link=document.createElement('a');link.className='hippo-lang-banner-link';link.setAttribute('data-lang-switch',code);link.setAttribute('href',fullHref);link.textContent=copy.btn;` +
      `var closeBtn=document.createElement('button');closeBtn.type='button';closeBtn.className='hippo-lang-banner-close';closeBtn.setAttribute('data-lang-banner-close','1');closeBtn.setAttribute('aria-label',copy.close);closeBtn.textContent='\\u00d7';` +
      `closeBtn.addEventListener('click',function(){dismissed=true;try{localStorage.setItem(k,'zh-CN');}catch(_){}rmBar();});` +
      `actions.appendChild(link);actions.appendChild(closeBtn);inner.appendChild(msg);inner.appendChild(actions);bar.appendChild(inner);document.body.appendChild(bar);` +
      `};` +
      `if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',function(){syncBanner(false);},{once:true});}else{syncBanner(false);}` +
      `document.addEventListener('pjax:complete',function(){syncBanner(true);});`
  }

  return (
    `<script>(function(){try{var k='hippo_lang_pref',dismissed=false;${bannerBlock}` +
    `document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[data-lang-switch]');if(!a)return;dismissed=true;try{localStorage.setItem(k,a.getAttribute('data-lang-switch'));}catch(_){}var bar=document.getElementById('hippo-lang-banner');if(bar&&bar.parentNode)bar.parentNode.removeChild(bar);if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&e.button===0&&a.href){e.preventDefault();e.stopImmediatePropagation();location.assign(a.href);}},true);` +
    `}catch(_){}})();</script>`
  )
}

/**
 * 8 语种桥接过滤器（/ <-> /en/ /ja/ /ko/ /zh-tw/ /es/ /fr/ /ru/）：
 * 1. 非默认语种共享主站 /img/ 静态资源，且同语种尚未翻译的站内文章链接自动降级为纯文本（零 404、零跨语种串跳）；
 * 2. 下拉语言菜单直达对应语种同篇文章（未翻译时自动回退目标语种首页），并标注 data-lang-switch；
 * 3. 为已翻译成对页面输出完整 N 向 hreflang 互指矩阵与 x-default；
 * 4. 在默认中文主站首次访问且无偏好时，为非中文浏览器渲染可关闭的顶部轻量语言建议条（不按 UA 强制重定向，点击切换或关闭均记住偏好）。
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

  // 1b. 全 8 语种识别文末“系列导航”标题，自动打标卡片样式 class 并隐藏右侧 TOC 条目
  const seriesNavHeadingRe = /<h2(\s+id="([^"]+)")([^>]*)>([\s\S]*?)<\/h2>/gi
  let seriesNavId = null
  html = html.replace(seriesNavHeadingRe, (match, idAttr, idVal, restAttrs, inner) => {
    const plain = inner.replace(/<[^>]+>/g, '').trim()
    if (/^(系列导航|系列導覽|系列導航|Series Navigation|シリーズナビゲーション|連載ナビゲーション|シリーズ案内|シリーズ一覧|시리즈 내비게이션|시리즈 탐색|시리즈 안내|Navegación (?:de|en) la serie|Navigation (?:de|dans) la série|Навигация по серии|Оглавление серии)$/i.test(plain)) {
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

  // 1c. 首页第 1 页注入紧凑“从这里开始”专栏精选入口；文章页文末注入“继续深入/订阅追踪”收口卡（7 语种自动适配、零硬编码）
  const localeIndex = getLocaleIndex()
  if (relRoute === '/' && !html.includes('class="hippo-start-here"') && html.includes('<div class="recent-post-items">')) {
    const startHereHtml = renderStartHereBlock(curLoc, localeIndex)
    if (startHereHtml) {
      html = html.replace('<div class="recent-post-items">', `${startHereHtml}<div class="recent-post-items">`)
    }
  } else if (
    /^\/\d{4}\/\d{2}\/\d{2}\//.test(relRoute) &&
    !html.includes('class="hippo-post-cta"') &&
    html.includes('</article><div class="post-copyright">')
  ) {
    const postCtaHtml = renderPostCtaBlock(curLoc, localeIndex, relRoute)
    if (postCtaHtml) {
      html = html.replace('</article><div class="post-copyright">', `</article>${postCtaHtml}<div class="post-copyright">`)
    }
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

  // 3. 注入 Follow.it 所有权验证标签（首页）+ N 向 hreflang 矩阵 + 首次访问浏览器语言自动分流与偏好记忆脚本
  if (html.includes('</head>')) {
    const headParts = []
    const followEp = FOLLOW_IT_ENDPOINTS[curLoc.slug]
    if (relRoute === '/' && followEp && followEp.verificationCode && !html.includes('name="follow.it-verification-code"')) {
      headParts.push(`<meta name="follow.it-verification-code" content="${escapeHtml(followEp.verificationCode)}">`)
    }
    const availLocales = LOCALES.filter(loc => routeSets[loc.code] && routeSets[loc.code].has(relRoute))

    if (availLocales.length >= 2) {
      const ogLocaleByCode = {
        'zh-CN': 'zh_CN',
        en: 'en_US',
        ja: 'ja_JP',
        ko: 'ko_KR',
        'zh-TW': 'zh_TW',
        es: 'es_ES',
        fr: 'fr_FR',
        ru: 'ru_RU',
      }
      for (const loc of availLocales) {
        const absUrl = `${SITE_ORIGIN}${buildLocalizedHref(loc, relRoute)}`
        headParts.push(`<link rel="alternate" hreflang="${loc.hreflang}" href="${absUrl}">`)
        if (loc.code !== curLoc.code && ogLocaleByCode[loc.code]) {
          headParts.push(`<meta property="og:locale:alternate" content="${ogLocaleByCode[loc.code]}">`)
        }
      }
      const xDefaultLoc = LOCALE_BY_CODE['zh-CN']
      headParts.push(`<link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}${buildLocalizedHref(xDefaultLoc, relRoute)}">`)
    }

    const hrefMap = {}
    if (curLoc.isDefault) {
      for (const loc of availLocales) {
        if (!loc.isDefault) {
          hrefMap[loc.code] = buildLocalizedHref(loc, relRoute)
        }
      }
      const targetsTag = `<script id="hippo-lang-targets" type="application/json">${JSON.stringify(hrefMap).replace(/<\//g, '<\\/')}</script>`
      if (/<div\b[^>]*\bid="body-wrap"[^>]*>/i.test(html)) {
        html = html.replace(/(<div\b[^>]*\bid="body-wrap"[^>]*>)/i, `$1${targetsTag}`)
      } else if (html.includes('</body>')) {
        html = html.replace('</body>', `${targetsTag}\n</body>`)
      }
    }

    // 跨语种切换必须绕过 PJAX 强制整页跳转，确保 <html lang>、#local-search、#sidebar 与 GLOBAL_CONFIG 完整切换
    headParts.push(buildLangBridgeScript(curLoc.isDefault ? hrefMap : null, curLoc.isDefault))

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

module.exports = {
  LANG_BANNER_COPY,
  matchSuggestedLocale,
  buildLangBridgeScript
}
