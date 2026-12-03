'use strict'

const SERIES_TITLES_ZH = {
  'antigravity': 'Antigravity 实战笔记',
  'antigravity-advanced': 'Antigravity 工程化实战',
  'claude-code': 'Claude Code 入门到上手',
  'claude-code-advanced': 'Claude Code 实战进阶'
}

const SERIES_TITLES_EN = {
  'antigravity': 'Antigravity Field Guide',
  'antigravity-advanced': 'Antigravity Engineering',
  'claude-code': 'Claude Code Complete Guide',
  'claude-code-advanced': 'Claude Code in Practice'
}

function getSeriesTitles() {
  return hexo.config.language === 'en' ? SERIES_TITLES_EN : SERIES_TITLES_ZH
}

function normalizeSeriesName(raw) {
  const map = getSeriesTitles()
  return map[raw] || raw
}

/**
 * 在文章渲染前将英文 series slug 映射为可读专栏名（按站点语言自适应），
 * 让 Butterfly 侧边栏 card_post_series 标题与分组键自动对齐。
 */
hexo.extend.filter.register('before_post_render', data => {
  const map = getSeriesTitles()
  if (data && data.series && map[data.series]) {
    data.series = map[data.series]
  }
  return data
})

/**
 * 在 after_init 阶段覆盖 Butterfly 默认的 groupPosts 辅助函数
 * （Hexo 会先加载根目录 scripts/ 再加载主题 scripts/，延迟到 after_init 才能确保覆盖生效）：
 * 同一 series 内按 front-matter 的 series_index 正序排列（目录页 #0 置顶，#1 -> #N 递增），
 * 缺少 series_index 时回退到发布日期正序。
 */
hexo.extend.filter.register('after_init', () => {
  hexo.extend.helper.register('groupPosts', function () {
    const groups = {}

    this.site.posts.forEach(item => {
      const key = normalizeSeriesName(item.series)
      if (!key) return
      if (!groups[key]) groups[key] = []
      groups[key].push(item)
    })

    Object.keys(groups).forEach(key => {
      groups[key].sort((a, b) => {
        const idxA = typeof a.series_index === 'number' ? a.series_index : Number.MAX_SAFE_INTEGER
        const idxB = typeof b.series_index === 'number' ? b.series_index : Number.MAX_SAFE_INTEGER
        if (idxA !== idxB) return idxA - idxB
        return (a.date ? a.date.valueOf() : 0) - (b.date ? b.date.valueOf() : 0)
      })
    })

    return groups
  })
})
