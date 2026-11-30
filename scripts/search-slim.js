'use strict'

/**
 * 精简站内搜索索引（search.json）：
 * 仅索引标题、摘要、标签、分类与正文 H2/H3 小标题，
 * 将 search.json 从 ~900 KB 全文压至 ~50 KB，兼顾首开速度与关键词命中率。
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
          const text = m[1].replace(/<[^>]+>/g, '').trim()
          if (text) headings.push(text)
        }
      }
      const tags = post.tags ? post.tags.map(t => t.name) : []
      const categories = post.categories ? post.categories.map(c => c.name) : []
      const parts = [
        post.description || '',
        tags.join(' '),
        categories.join(' '),
        headings.join(' / ')
      ].filter(Boolean)

      db.push({
        title: post.title || '',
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
