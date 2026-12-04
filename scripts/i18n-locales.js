'use strict'

const SITE_ORIGIN = 'https://hippo0913.com'

const SERIES_ROUTES = [
  {
    slug: 'antigravity',
    route: '/2026/11/28/antigravity/antigravity-series-index/',
    icon: 'fas fa-rocket'
  },
  {
    slug: 'antigravity-advanced',
    route: '/2026/11/28/antigravity/antigravity-advanced-series-index/',
    icon: 'fas fa-wrench'
  },
  {
    slug: 'claude-code',
    route: '/2026/03/12/ai-tools/claude-code-series-index/',
    icon: 'fas fa-terminal'
  },
  {
    slug: 'claude-code-advanced',
    route: '/2026/04/07/ai-tools/claude-code-advanced-series-index/',
    icon: 'fas fa-bolt'
  },
  {
    slug: 'ubuntu-gnome',
    route: '/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/',
    icon: 'fas fa-desktop'
  }
]

const ANNOUNCEMENT_SERIES_ORDER = [
  'ubuntu-gnome',
  'antigravity-advanced',
  'antigravity',
  'claude-code-advanced',
  'claude-code'
]

const LOCALES = [
  {
    code: 'zh-CN',
    slug: 'zh',
    isDefault: true,
    prefix: '',
    sourceDir: 'source',
    publicDir: 'public',
    configFile: null,
    hreflang: 'zh-CN',
    archiveDateFormat: 'YYYY年MM月',
    shortLabel: '中文',
    nativeLabel: '简体中文',
    nav: {
      home: '首页',
      series: '专栏',
      archives: '归档',
      categories: '分类',
      tags: '标签',
      resources: '资源',
      about: '关于'
    },
    seriesMenuLabels: {
      'antigravity': 'Antigravity 实战',
      'antigravity-advanced': 'Antigravity 工程化',
      'claude-code': 'Claude Code 入门',
      'claude-code-advanced': 'Claude Code 进阶',
      'ubuntu-gnome': 'Ubuntu 工作站搭建'
    },
    seriesCountFormat: '({n}篇)',
    aboutSeriesCountFormat: '共 {n} 篇',
    announcement: {
      intro: '专注 <strong>Antigravity</strong>、<strong>Claude Code</strong> 与 <strong>Linux 开发工作站</strong>真实工程沉淀，{count} 大专栏持续更新：',
      countFormat: '（{n} 篇）'
    },
    seriesTitles: {
      'antigravity': 'Antigravity 实战笔记',
      'antigravity-advanced': 'Antigravity 工程化实战',
      'claude-code': 'Claude Code 入门到上手',
      'claude-code-advanced': 'Claude Code 实战进阶',
      'ubuntu-gnome': 'Ubuntu 开发工作站搭建'
    },
    a11y: {
      home: '首页',
      search: '搜索',
      nextPage: '下一页',
      prevPage: '上一页',
      closeSearch: '关闭搜索',
      openDiagram: '在新标签页打开图表'
    },
    pageLabel: '第 {n} 页',
    error404: {
      title: '404 - 页面未找到 | 小河马的博客',
      subtitle: '页面走丢了，回首页看看技术笔记吧',
      backHome: '返回首页'
    }
  },
  {
    code: 'en',
    slug: 'en',
    isDefault: false,
    prefix: '/en',
    sourceDir: 'source-en',
    publicDir: 'public/en',
    configFile: '_config.en.yml',
    hreflang: 'en',
    archiveDateFormat: 'YYYY-MM',
    shortLabel: 'EN',
    nativeLabel: 'English',
    nav: {
      home: 'Home',
      series: 'Series',
      archives: 'Archives',
      categories: 'Categories',
      tags: 'Tags',
      about: 'About'
    },
    seriesMenuLabels: {
      'antigravity': 'Antigravity Field Guide',
      'antigravity-advanced': 'Antigravity Engineering',
      'claude-code': 'Claude Code Guide',
      'claude-code-advanced': 'Claude Code in Practice',
      'ubuntu-gnome': 'Ubuntu Workstation Setup'
    },
    seriesCountFormat: '({n})',
    aboutSeriesCountFormat: '{n} posts',
    announcement: {
      intro: 'Real-world engineering notes on <strong>Google Antigravity (AGY)</strong>, <strong>Claude Code</strong>, and <strong>Linux Workstations</strong> ({count} series):',
      countFormat: ' ({n}-Part Series)'
    },
    seriesTitles: {
      'antigravity': 'Antigravity Field Guide',
      'antigravity-advanced': 'Antigravity Engineering',
      'claude-code': 'Claude Code Complete Guide',
      'claude-code-advanced': 'Claude Code in Practice',
      'ubuntu-gnome': 'Ubuntu Workstation Setup'
    },
    a11y: {
      home: 'Home',
      search: 'Search',
      nextPage: 'Next page',
      prevPage: 'Previous page',
      closeSearch: 'Close search',
      openDiagram: 'Open diagram in new tab'
    },
    pageLabel: 'Page {n}',
    error404: {
      title: "404 - Page Not Found | Hippo's Tech Blog",
      subtitle: 'This page could not be found. Return to the homepage to explore engineering notes.',
      backHome: 'Back to Home'
    }
  },
  {
    code: 'ja',
    slug: 'ja',
    isDefault: false,
    prefix: '/ja',
    sourceDir: 'source-ja',
    publicDir: 'public/ja',
    configFile: '_config.ja.yml',
    hreflang: 'ja',
    archiveDateFormat: 'YYYY年MM月',
    shortLabel: '日本語',
    nativeLabel: '日本語',
    nav: {
      home: 'ホーム',
      series: 'シリーズ',
      archives: 'アーカイブ',
      categories: 'カテゴリ',
      tags: 'タグ',
      about: 'プロフィール'
    },
    seriesMenuLabels: {
      'antigravity': 'Antigravity 実践ガイド',
      'antigravity-advanced': 'Antigravity エンジニアリング',
      'claude-code': 'Claude Code 入門ガイド',
      'claude-code-advanced': 'Claude Code 実践応用',
      'ubuntu-gnome': 'Ubuntu 開発環境構築'
    },
    seriesCountFormat: '({n})',
    aboutSeriesCountFormat: '全 {n} 回',
    announcement: {
      intro: '<strong>Google Antigravity (AGY)</strong>・<strong>Claude Code</strong>・<strong>Linux 開発環境</strong>の実践エンジニアリング記事（全 {count} シリーズ）：',
      countFormat: '（全{n}回）'
    },
    seriesTitles: {
      'antigravity': 'Antigravity 実践ガイド',
      'antigravity-advanced': 'Antigravity エンジニアリング実践',
      'claude-code': 'Claude Code 入門ガイド',
      'claude-code-advanced': 'Claude Code 実践応用',
      'ubuntu-gnome': 'Ubuntu 開発ワークステーション構築'
    },
    a11y: {
      home: 'ホーム',
      search: '検索',
      nextPage: '次のページ',
      prevPage: '前のページ',
      closeSearch: '検索を閉じる',
      openDiagram: '新しいタブで図を開く'
    },
    pageLabel: '{n}ページ',
    error404: {
      title: '404 - ページが見つかりません | Hippoの技術ブログ',
      subtitle: 'お探しのページは見つかりませんでした。ホームから技術記事をご覧ください。',
      backHome: 'ホームに戻る'
    }
  },
  {
    code: 'ko',
    slug: 'ko',
    isDefault: false,
    prefix: '/ko',
    sourceDir: 'source-ko',
    publicDir: 'public/ko',
    configFile: '_config.ko.yml',
    hreflang: 'ko',
    archiveDateFormat: 'YYYY년 MM월',
    shortLabel: '한국어',
    nativeLabel: '한국어',
    nav: {
      home: '홈',
      series: '시리즈',
      archives: '아카이브',
      categories: '카테고리',
      tags: '태그',
      about: '소개'
    },
    seriesMenuLabels: {
      'antigravity': 'Antigravity 실전 가이드',
      'antigravity-advanced': 'Antigravity 엔지니어링',
      'claude-code': 'Claude Code 입문 가이드',
      'claude-code-advanced': 'Claude Code 실전 심화',
      'ubuntu-gnome': 'Ubuntu 개발 환경 구축'
    },
    seriesCountFormat: '({n})',
    aboutSeriesCountFormat: '총 {n}편',
    announcement: {
      intro: '<strong>Google Antigravity (AGY)</strong>, <strong>Claude Code</strong> 및 <strong>Linux 개발 환경</strong> 실전 엔지니어링 노트 ({count}개 시리즈):',
      countFormat: ' ({n}부작)'
    },
    seriesTitles: {
      'antigravity': 'Antigravity 실전 가이드',
      'antigravity-advanced': 'Antigravity 엔지니어링 실전',
      'claude-code': 'Claude Code 입문 가이드',
      'claude-code-advanced': 'Claude Code 실전 심화',
      'ubuntu-gnome': 'Ubuntu 개발 워크스테이션 구축'
    },
    a11y: {
      home: '홈',
      search: '검색',
      nextPage: '다음 페이지',
      prevPage: '이전 페이지',
      closeSearch: '검색 닫기',
      openDiagram: '새 탭에서 다이어그램 열기'
    },
    pageLabel: '{n}페이지',
    error404: {
      title: '404 - 페이지를 찾을 수 없습니다 | Hippo의 기술 블로그',
      subtitle: '요청하신 페이지를 찾을 수 없습니다. 홈으로 돌아가 기술 글을 확인해 보세요.',
      backHome: '홈으로 돌아가기'
    }
  },
  {
    code: 'zh-TW',
    slug: 'zh-tw',
    isDefault: false,
    prefix: '/zh-tw',
    sourceDir: 'source-zh-tw',
    publicDir: 'public/zh-tw',
    configFile: '_config.zh-tw.yml',
    hreflang: 'zh-TW',
    archiveDateFormat: 'YYYY年MM月',
    shortLabel: '繁體',
    nativeLabel: '繁體中文',
    nav: {
      home: '首頁',
      series: '專欄',
      archives: '歸檔',
      categories: '分類',
      tags: '標籤',
      about: '關於'
    },
    seriesMenuLabels: {
      'antigravity': 'Antigravity 實戰',
      'antigravity-advanced': 'Antigravity 工程化',
      'claude-code': 'Claude Code 入門',
      'claude-code-advanced': 'Claude Code 進階',
      'ubuntu-gnome': 'Ubuntu 工作站建置'
    },
    seriesCountFormat: '({n}篇)',
    aboutSeriesCountFormat: '共 {n} 篇',
    announcement: {
      intro: '聚焦 <strong>Google Antigravity (AGY)</strong>、<strong>Claude Code</strong> 與 <strong>Linux 開發工作站</strong>一線工程實戰（共 {count} 大專欄）：',
      countFormat: '（{n} 篇）'
    },
    seriesTitles: {
      'antigravity': 'Antigravity 實戰筆記',
      'antigravity-advanced': 'Antigravity 工程化實戰',
      'claude-code': 'Claude Code 從入門到上手',
      'claude-code-advanced': 'Claude Code 實戰進階',
      'ubuntu-gnome': 'Ubuntu 開發工作站建置'
    },
    a11y: {
      home: '首頁',
      search: '搜尋',
      nextPage: '下一頁',
      prevPage: '上一頁',
      closeSearch: '關閉搜尋',
      openDiagram: '在新分頁開啟圖表'
    },
    pageLabel: '第 {n} 頁',
    error404: {
      title: '404 - 找不到頁面 | 小河馬的部落格',
      subtitle: '頁面走丟了，回首頁看看技術筆記吧',
      backHome: '返回首頁'
    }
  },
  {
    code: 'es',
    slug: 'es',
    isDefault: false,
    prefix: '/es',
    sourceDir: 'source-es',
    publicDir: 'public/es',
    configFile: '_config.es.yml',
    hreflang: 'es',
    archiveDateFormat: 'YYYY-MM',
    shortLabel: 'ES',
    nativeLabel: 'Español',
    customThemeLangFile: 'i18n/theme-languages/es.yml',
    nav: {
      home: 'Inicio',
      series: 'Series',
      archives: 'Archivo',
      categories: 'Categorías',
      tags: 'Etiquetas',
      about: 'Acerca de'
    },
    seriesMenuLabels: {
      'antigravity': 'Guía de Antigravity',
      'antigravity-advanced': 'Ingeniería Antigravity',
      'claude-code': 'Guía de Claude Code',
      'claude-code-advanced': 'Claude Code Avanzado',
      'ubuntu-gnome': 'Estación Ubuntu'
    },
    seriesCountFormat: '({n})',
    aboutSeriesCountFormat: '{n} entregas',
    announcement: {
      intro: 'Notas prácticas de ingeniería sobre <strong>Google Antigravity (AGY)</strong>, <strong>Claude Code</strong> y <strong>estaciones Linux</strong> ({count} series):',
      countFormat: ' ({n} partes)'
    },
    seriesTitles: {
      'antigravity': 'Guía Práctica de Antigravity',
      'antigravity-advanced': 'Ingeniería con Antigravity',
      'claude-code': 'Guía Completa de Claude Code',
      'claude-code-advanced': 'Claude Code en Producción',
      'ubuntu-gnome': 'Configuración de Estación Ubuntu'
    },
    a11y: {
      home: 'Inicio',
      search: 'Buscar',
      nextPage: 'Página siguiente',
      prevPage: 'Página anterior',
      closeSearch: 'Cerrar búsqueda',
      openDiagram: 'Abrir diagrama en una nueva pestaña'
    },
    pageLabel: 'Página {n}',
    error404: {
      title: '404 - Página no encontrada | Blog Técnico de Hippo',
      subtitle: 'No se pudo encontrar esta página. Vuelve al inicio para explorar las notas técnicas.',
      backHome: 'Volver al inicio'
    }
  },
  {
    code: 'fr',
    slug: 'fr',
    isDefault: false,
    prefix: '/fr',
    sourceDir: 'source-fr',
    publicDir: 'public/fr',
    configFile: '_config.fr.yml',
    hreflang: 'fr',
    archiveDateFormat: 'YYYY-MM',
    shortLabel: 'FR',
    nativeLabel: 'Français',
    customThemeLangFile: 'i18n/theme-languages/fr.yml',
    nav: {
      home: 'Accueil',
      series: 'Séries',
      archives: 'Archives',
      categories: 'Catégories',
      tags: 'Tags',
      about: 'À propos'
    },
    seriesMenuLabels: {
      'antigravity': 'Guide Antigravity',
      'antigravity-advanced': 'Ingénierie Antigravity',
      'claude-code': 'Guide Claude Code',
      'claude-code-advanced': 'Claude Code Avancé',
      'ubuntu-gnome': 'Poste Ubuntu'
    },
    seriesCountFormat: '({n})',
    aboutSeriesCountFormat: '{n} articles',
    announcement: {
      intro: "Notes d'ingénierie concrètes sur <strong>Google Antigravity (AGY)</strong>, <strong>Claude Code</strong> et les <strong>postes Linux</strong> ({count} séries) :",
      countFormat: ' ({n} volets)'
    },
    seriesTitles: {
      'antigravity': 'Guide Pratique Antigravity',
      'antigravity-advanced': 'Ingénierie Antigravity',
      'claude-code': 'Guide Complet Claude Code',
      'claude-code-advanced': 'Claude Code en Production',
      'ubuntu-gnome': 'Configuration Poste Ubuntu'
    },
    a11y: {
      home: 'Accueil',
      search: 'Rechercher',
      nextPage: 'Page suivante',
      prevPage: 'Page précédente',
      closeSearch: 'Fermer la recherche',
      openDiagram: 'Ouvrir le diagramme dans un nouvel onglet'
    },
    pageLabel: 'Page {n}',
    error404: {
      title: "404 - Page introuvable | Blog Technique d'Hippo",
      subtitle: "Cette page est introuvable. Retournez à l'accueil pour parcourir les articles techniques.",
      backHome: "Retour à l'accueil"
    }
  }
]

const LOCALE_BY_CODE = Object.fromEntries(LOCALES.map(loc => [loc.code, loc]))
const LOCALE_BY_SLUG = Object.fromEntries(LOCALES.map(loc => [loc.slug, loc]))

function getLocaleByLanguage(lang) {
  const raw = Array.isArray(lang) ? lang[0] : lang
  if (!raw) return LOCALE_BY_CODE['zh-CN']
  return LOCALE_BY_CODE[raw] || LOCALE_BY_SLUG[String(raw).toLowerCase()] || LOCALE_BY_CODE['zh-CN']
}

function buildLocalizedHref(locale, relRoute) {
  const route = !relRoute || relRoute === '/' ? '/' : relRoute
  if (!locale.prefix) return route
  return route === '/' ? `${locale.prefix}/` : `${locale.prefix}${route}`
}

module.exports = {
  SITE_ORIGIN,
  SERIES_ROUTES,
  ANNOUNCEMENT_SERIES_ORDER,
  LOCALES,
  LOCALE_BY_CODE,
  LOCALE_BY_SLUG,
  getLocaleByLanguage,
  buildLocalizedHref
}
