'use strict'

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
      const key = item.series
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
