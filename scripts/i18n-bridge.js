'use strict'

const fs = require('fs')
const path = require('path')

const SITE_ORIGIN = 'https://hippo0913.com'
const REPO_ROOT = process.cwd()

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

function parsePostUrlPath(filePath, relPath) {
  const raw = fs.readFileSync(filePath, 'utf8')
  const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!fm) return null
  const dm = fm[1].match(/^date:\s*["']?(\d{4})-(\d{2})-(\d{2})/m)
  if (!dm) return null
  const [, y, m, d] = dm
  const relNoExt = relPath.replace(/\.md$/, '')
  return `/${y}/${m}/${d}/${relNoExt}/`
}

function collectRouteSets() {
  const zhPostsDir = path.join(REPO_ROOT, 'source', '_posts')
  const enPostsDir = path.join(REPO_ROOT, 'source-en', '_posts')

  const zhSet = new Set(['/', '/about/', '/archives/', '/categories/', '/tags/'])
  const enSet = new Set(['/', '/about/', '/archives/', '/categories/', '/tags/'])

  for (const f of walkMarkdown(zhPostsDir, zhPostsDir)) {
    const p = parsePostUrlPath(f.full, f.rel)
    if (p) zhSet.add(p)
  }
  for (const f of walkMarkdown(enPostsDir, enPostsDir)) {
    const p = parsePostUrlPath(f.full, f.rel)
    if (p) enSet.add(p)
  }

  const paired = new Set()
  for (const p of enSet) {
    if (zhSet.has(p)) paired.add(p)
  }
  return { paired, enSet }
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

let cachedPaired = null
let cachedEnSet = null

hexo.extend.filter.register('after_init', () => {
  const sets = collectRouteSets()
  cachedPaired = sets.paired
  cachedEnSet = sets.enSet
})

// Butterfly 在 before_generate 阶段合并主题配置，此处以优先级 20 在其之后替换英文站纯英文导航，
// 避免与 _config.butterfly.yml 的中文 menu 键深度合并。
hexo.extend.filter.register('before_generate', () => {
  if (hexo.config.language === 'en' && hexo.theme && hexo.theme.config) {
    hexo.theme.config.menu = {
      Home: '/ || fas fa-home',
      'Series || fas fa-book-open': {
        'Antigravity Engineering (6)': '/2026/11/28/antigravity/antigravity-advanced-series-index/ || fas fa-wrench'
      },
      Archives: '/archives/ || fas fa-archive',
      Categories: '/categories/ || fas fa-folder',
      Tags: '/tags/ || fas fa-tags',
      About: '/about/ || fas fa-user',
      '中文': '/ || fas fa-globe'
    }
  }
}, 20)

/**
 * 双语站桥接过滤器（/ <-> /en/）：
 * 1. 英文站共享主站 /img/ 静态资源，不重复拷贝图片目录；
 * 2. 为已翻译成对页面自动注入 hreflang (zh-CN / en / x-default)；
 * 3. 让顶栏与侧栏的 EN / 中文 切换按钮智能直达对应语言同篇文章（未翻译时回退到对方语言首页）。
 */
hexo.extend.filter.register('after_render:html', function (html, data) {
  if (typeof html !== 'string' || !html) return html
  if (!cachedPaired || !cachedEnSet) {
    const sets = collectRouteSets()
    cachedPaired = sets.paired
    cachedEnSet = sets.enSet
  }

  const isEn = hexo.config.language === 'en'
  const relRoute = normalizePagePath(data && data.path)
  const isPaired = cachedPaired.has(relRoute)

  // 1. 英文站复用主站 /img/ 资源，避免双份拷贝；
  //    同时对尚未译完的站内 /en/YYYY/MM/DD/.../ 文章链接自动降级为纯文本，绝不产生 404 或串跳中文页。
  if (isEn) {
    html = html
      .replace(/(["'(])\/en\/img\//g, '$1/img/')
      .replace(/https:\/\/hippo0913\.com\/en\/img\//g, 'https://hippo0913.com/img/')
      .replace(
        /<a\b[^>]*\bhref="\/en(\/\d{4}\/\d{2}\/\d{2}\/[^"#?]+\/)"[^>]*>([\s\S]*?)<\/a>/gi,
        (match, targetRel, inner) => (cachedEnSet.has(targetRel) ? match : inner)
      )
  }

  // 2. 计算语言切换目标地址并标注 data-lang-switch
  const targetLang = isEn ? 'zh' : 'en'
  const targetHref = isEn
    ? (isPaired ? relRoute : '/')
    : (isPaired ? (relRoute === '/' ? '/en/' : `/en${relRoute}`) : '/en/')

  // 替换带 fa-globe 图标的语言切换链接（同时覆盖桌面顶栏和移动端侧栏）
  html = html.replace(
    /<a(\s+class="site-page[^"]*"\s+)href="[^"]*"([^>]*)>(\s*<i[^>]*fa-globe[^>]*><\/i>)/gi,
    `<a$1href="${targetHref}" data-lang-switch="${targetLang}"$2>$3`
  )

  // 3. 注入 hreflang alternate 声明（仅对已成对存在的双语页面）以及首次访问自动语言分流脚本
  if (html.includes('</head>')) {
    const headParts = []

    if (isPaired) {
      const zhUrl = `${SITE_ORIGIN}${relRoute}`
      const enUrl = relRoute === '/' ? `${SITE_ORIGIN}/en/` : `${SITE_ORIGIN}/en${relRoute}`
      headParts.push(
        `<link rel="alternate" hreflang="zh-CN" href="${zhUrl}">`,
        `<link rel="alternate" hreflang="en" href="${enUrl}">`,
        `<link rel="alternate" hreflang="x-default" href="${zhUrl}">`
      )
    }

    const autoRedirectBlock = (!isEn && isPaired)
      ? `if(!pref&&!/bot|crawl|spider|slurp|bingpreview|lighthouse|headless|facebookexternalhit|twitterbot|whatsapp|telegrambot|slackbot|duckduckbot|yandex|baiduspider|sogou|bytespider|gptbot|claudebot|google-inspectiontool/i.test(navigator.userAgent||'')){var l=(navigator.languages&&navigator.languages[0])||navigator.language||'';if(l&&!/^zh/i.test(l)){location.replace(${JSON.stringify(targetHref)}+location.search+location.hash);return;}}`
      : ''

    headParts.push(
      `<script>(function(){try{var k='hippo_lang_pref',pref=localStorage.getItem(k);${autoRedirectBlock}document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[data-lang-switch]');if(a){try{localStorage.setItem(k,a.getAttribute('data-lang-switch'));}catch(_){}}},true);}catch(_){}})();</script>`
    )

    html = html.replace('</head>', `${headParts.join('\n')}\n</head>`)
  }

  return html
}, 25)
