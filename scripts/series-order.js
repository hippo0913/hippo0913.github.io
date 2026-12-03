'use strict'

const { getLocaleByLanguage } = require('./i18n-locales')

function getSeriesTitles() {
  return getLocaleByLanguage(hexo.config.language).seriesTitles
}

function normalizeSeriesName(raw) {
  const map = getSeriesTitles()
  return map[raw] || raw
}

/**
 * 在文章渲染前将英文 series slug 映射为可读专栏名（按 7 语种自适应），
 * 让 Butterfly 侧边栏 card_post_series 标题与分组键自动对齐。
 */
hexo.extend.filter.register('before_post_render', data => {
  const map = getSeriesTitles()
  if (data && data.series && map[data.series]) {
    data.series = map[data.series]
  }
  return data
})

function sortSeriesPosts(list) {
  return list.sort((a, b) => {
    const idxA = typeof a.series_index === 'number' ? a.series_index : Number.MAX_SAFE_INTEGER
    const idxB = typeof b.series_index === 'number' ? b.series_index : Number.MAX_SAFE_INTEGER
    if (idxA !== idxB) return idxA - idxB
    return (a.date ? a.date.valueOf() : 0) - (b.date ? b.date.valueOf() : 0)
  })
}

function getPrimaryCategoryName(post) {
  if (!post || !post.categories) return ''
  const arr = typeof post.categories.toArray === 'function' ? post.categories.toArray() : []
  return arr.length > 0 && arr[0] && arr[0].name ? arr[0].name : ''
}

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
      sortSeriesPosts(groups[key])
    })

    return groups
  })
})

/**
 * 重绑定文章底部上一篇 / 下一篇（配合 post_pagination: 2，左上一篇、右下一篇）：
 * - 系列文章严格按同系列 series_index 正序衔接（#0 目录 -> #1 -> #2 -> ... -> #N），绝不反向或跨系列乱跳；
 * - 非系列独立文章仅在同分类的独立文章内按发布时间正序衔接，避免乱跳进无关专栏。
 */
hexo.extend.filter.register('template_locals', locals => {
  const page = locals && locals.page
  if (!page || !page.__post || !locals.site || !locals.site.posts) return locals

  const curSeries = normalizeSeriesName(page.series)
  let ordered = []

  if (curSeries) {
    locals.site.posts.forEach(item => {
      if (normalizeSeriesName(item.series) === curSeries) {
        ordered.push(item)
      }
    })
    sortSeriesPosts(ordered)
  } else {
    const curCat = getPrimaryCategoryName(page)
    if (curCat) {
      locals.site.posts.forEach(item => {
        if (!normalizeSeriesName(item.series) && getPrimaryCategoryName(item) === curCat) {
          ordered.push(item)
        }
      })
      ordered.sort((a, b) => (a.date ? a.date.valueOf() : 0) - (b.date ? b.date.valueOf() : 0))
    }
  }

  const idx = ordered.findIndex(item => item.path === page.path)
  if (idx !== -1) {
    page.prev = idx > 0 ? ordered[idx - 1] : null
    page.next = idx < ordered.length - 1 ? ordered[idx + 1] : null
  } else {
    page.prev = null
    page.next = null
  }

  return locals
})
