'use strict'

function decodeEntities(str) {
  return String(str || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
}

function extractSlugTokens(postPath) {
  const stop = new Set(['ai', 'tools', 'official', 'docs', 'index', 'html', 'and', 'the', 'for', 'with', 'in', 'on', 'to', 'of'])
  const raw = String(postPath || '').replace(/\/index\.html$/i, '')
  const out = []
  const seen = new Set()
  for (const seg of raw.split(/[\/_-]+/)) {
    const clean = seg.trim()
    if (!clean || /^\d+$/.test(clean) || clean.length < 2) continue
    const key = clean.toLowerCase()
    if (stop.has(key) || seen.has(key)) continue
    seen.add(key)
    out.push(clean)
  }
  return out
}

function extractInlineCodeTokens(html) {
  if (!html) return []
  const stripped = String(html)
    .replace(/<figure\b[^>]*class="[^"]*highlight[^"]*"[^>]*>[\s\S]*?<\/figure>/gi, ' ')
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, ' ')

  const out = []
  const seen = new Set()
  const re = /<code[^>]*>([\s\S]*?)<\/code>/gi
  let m
  while ((m = re.exec(stripped)) !== null) {
    const token = decodeEntities(m[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()
    if (!token || token.length < 2 || token.length > 48) continue
    if (/^[\d\s.,:;!?()[\]{}<>'"/\\+-]+$/.test(token)) continue
    const key = token.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(token)
    if (out.length >= 60) break
  }
  return out
}

/**
 * 精简站内搜索索引（search.json）：
 * 索引标题、摘要、标签、分类、H2/H3 小标题、URL slug 词元与正文行内代码标识（CLI 命令/配置键/Hook 名），
 * 并解码 HTML 实体，兼顾轻量体积与高频工程关键词命中率。
 */
hexo.extend.filter.register('after_init', () => {
  hexo.extend.generator.register('json', function (locals) {
    const config = this.config
    const root = config.root || '/'
    const db = []

    locals.posts.sort('-date').forEach(post => {
      const headings = []
      if (post.content) {
        const re = /<h[23][^>]*>(.*?)<\/h[23]>/gi
        let m
        while ((m = re.exec(post.content)) !== null) {
          const text = decodeEntities(m[1].replace(/<[^>]+>/g, '')).trim()
          if (text) headings.push(text)
        }
      }
      const tags = post.tags ? post.tags.map(t => decodeEntities(t.name)) : []
      const categories = post.categories ? post.categories.map(c => decodeEntities(c.name)) : []
      const slugTokens = extractSlugTokens(post.path)
      const codeTokens = extractInlineCodeTokens(post.content)
      const parts = [
        decodeEntities(post.description || ''),
        tags.join(' '),
        categories.join(' '),
        headings.join(' / '),
        slugTokens.join(' '),
        codeTokens.join(' ')
      ].filter(Boolean)

      db.push({
        title: decodeEntities(post.title || ''),
        url: encodeURI(root + post.path),
        content: parts.join(' | '),
        categories,
        tags
      })
    })

    return {
      path: (config.search && config.search.path) || 'search.json',
      data: JSON.stringify(db)
    }
  })
})
