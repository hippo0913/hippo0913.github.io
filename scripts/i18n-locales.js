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
  },
  {
    slug: 'harness-engineering',
    route: '/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/',
    icon: 'fas fa-shield-halved'
  }
]

const ANNOUNCEMENT_SERIES_ORDER = [
  'harness-engineering',
  'ubuntu-gnome',
  'antigravity-advanced',
  'antigravity',
  'claude-code-advanced',
  'claude-code'
]

const START_HERE_SERIES_SLUGS = [
  'ubuntu-gnome',
  'antigravity-advanced',
  'claude-code-advanced',
  'harness-engineering'
]

const QUICK_GUIDE_ROUTES = [
  {
    key: 'vs',
    route: '/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/',
    icon: 'fas fa-scale-balanced'
  },
  {
    key: 'agyFaq',
    route: '/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/',
    icon: 'fas fa-circle-question'
  },
  {
    key: 'ccFaq',
    route: '/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/',
    icon: 'fas fa-screwdriver-wrench'
  }
]

const OSS_KITS = [
  {
    key: 'ubuntuKit',
    repo: 'ubuntu-dev-workstation-kit',
    href: 'https://github.com/hippo0913/ubuntu-dev-workstation-kit',
    icon: 'fas fa-desktop',
    series: ['ubuntu-gnome'],
    pathMatch: /\/linux-tools\//
  },
  {
    key: 'agyKit',
    repo: 'agy-multi-session-kit',
    href: 'https://github.com/hippo0913/agy-multi-session-kit',
    icon: 'fas fa-rocket',
    series: ['antigravity', 'antigravity-advanced'],
    pathMatch: /\/antigravity\//
  },
  {
    key: 'harnessKit',
    repo: 'agent-harness-starter',
    href: 'https://github.com/hippo0913/agent-harness-starter',
    icon: 'fas fa-shield-halved',
    series: ['harness-engineering', 'claude-code', 'claude-code-advanced'],
    pathMatch: /\/ai-tools\//
  }
]

const FOLLOW_IT_ENDPOINTS = {
  zh: {
    action: 'https://api.follow.it/subscription-form/cjIxeWtsNTZvZVp0b0pTMEkweThNdmJBbXlkVDhpR3BXWEpieHlWV1FrTC9FMFFIVUNlY2lHOGJKOXdYcEg3dW80QjY5Zk1JYlpEelBVQ0c4WXlkUzR3eUZSNlJzajYzSmhvV1pvSGdpeUR0c3B6anp5cWtkWXc0VUR5SkJKZW58WXdPVjE1QVVkSzNELzBUazFGV0VFazZBWlVhR25udkxoMlB0eXZ3dG9zTT0=/8',
    page: 'https://follow.it/bg8skz?leanpub',
    verificationCode: 'ljPnjgCYZSTq0Hm0XAG7'
  },
  en: {
    action: 'https://api.follow.it/subscription-form/TjMxb0k4U3dFL1RqbENFQ3NZOU9DZGwzWEZldDRJSjN1dHp1a2NPTXpXOFNBdVhJTTF5THFMTGh5SUdZV1FCRXdjMHE1TjFINThCQk9RdGVndFU1ZWFOUmlXYVZ0eXM4UzdMVU5EQUwwb04rQkFGNEZxQlhNVE9VeGpVbWx0SFJ8MDNoRk80OGV3eFJoN2dIN1JROXpUWHlOM29nc2pyZjRJR2FHbWVhQUthWT0=/8',
    page: 'https://follow.it/hippo-s-tech-blog?leanpub',
    verificationCode: '5nAcqHQmdXgTXFKLHmsv'
  }
}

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
      'ubuntu-gnome': 'Ubuntu 工作站搭建',
      'harness-engineering': 'Agent Harness 工程'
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
      'ubuntu-gnome': 'Ubuntu 开发工作站搭建',
      'harness-engineering': 'Agent Harness 工程化笔记'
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
    },
    startHere: {
      eyebrow: '从这里开始',
      heading: '可复现的 AI Agent 工程实战与 Linux 工作站改造笔记',
      aboutLink: '关于作者与代表作',
      seriesBlurbs: {
        'ubuntu-gnome': '暗色毛玻璃、Vim 9 零侵入改造与全栈工具视觉统一',
        'antigravity-advanced': '多会话隔离、Chrome 防冲突护栏与 MCP 懒加载实战',
        'claude-code-advanced': '翻车复盘、上下文治理、Hooks 护栏与真实项目 SOP',
        'harness-engineering': '用门禁、状态外置与确定性防线把 Agent 改造成工程系统'
      },
      quickLabel: '高频速查',
      quickTitles: {
        vs: 'AGY vs Claude Code 选型对比',
        agyFaq: 'Antigravity 安装与避坑 FAQ',
        ccFaq: 'Claude Code 高频报错速查'
      }
    },
    followItLang: 'zh',
    ossKits: {
      sectionLabel: '可直接克隆的开源工具箱',
      starLabel: 'GitHub · Star',
      postKicker: '配套开源工具箱',
      postCtaLabel: '查看仓库 & Star',
      items: {
        ubuntuKit: 'Ubuntu GNOME 暗色开发工作站、Vim 9 与字体配置一键脚本',
        agyKit: 'Antigravity 多会话 Chrome 标签组隔离与工作流护栏套件',
        harnessKit: 'Agent Harness 最小起步模板：Hooks 门禁、契约测试与上下文治理'
      }
    },
    subscribe: {
      title: '邮件追踪新文章与开源更新',
      desc: '发新文自动推送，随时一键退订，绝不发垃圾邮件',
      placeholder: '输入常用邮箱地址',
      button: '免费订阅',
      rssLabel: 'RSS'
    },
    postCta: {
      title: '继续深入或追踪更新',
      nextLabel: '下一篇',
      seriesIndexLabel: '本专栏完整目录',
      allSeriesLabel: '浏览代表作与全部专栏',
      githubLabel: 'GitHub',
      rssLabel: 'RSS 订阅',
      aboutLabel: '关于作者'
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
      'ubuntu-gnome': 'Ubuntu Workstation Setup',
      'harness-engineering': 'Agent Harness Engineering'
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
      'ubuntu-gnome': 'Ubuntu Workstation Setup',
      'harness-engineering': 'Agent Harness Engineering Notes'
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
    },
    startHere: {
      eyebrow: 'Start Here',
      heading: 'Reproducible AI Agent engineering workflows & Linux workstation builds',
      aboutLink: 'About & Must-Reads',
      seriesBlurbs: {
        'ubuntu-gnome': 'Dark frosted GNOME desktop, Vim 9 upgrades & unified dev tools',
        'antigravity-advanced': 'Multi-session isolation, Chrome guardrails & lazy MCP proxies',
        'claude-code-advanced': 'Real pitfalls, context hygiene, Hook guardrails & project SOPs',
        'harness-engineering': 'Deterministic guardrails, externalized state & pass^k evals for agents'
      },
      quickLabel: 'Quick Guides',
      quickTitles: {
        vs: 'AGY vs Claude Code',
        agyFaq: 'Antigravity FAQ',
        ccFaq: 'Claude Code Troubleshooting'
      }
    },
    followItLang: 'en',
    ossKits: {
      sectionLabel: 'Cloneable Open-Source Kits',
      starLabel: 'GitHub · Star',
      postKicker: 'Companion Open-Source Kit',
      postCtaLabel: 'View Repo & Star',
      items: {
        ubuntuKit: 'Reproducible Ubuntu GNOME dark workstation, Vim 9 & terminal setup',
        agyKit: 'Multi-session Chrome tab-group isolation & workflow guardrails for AGY',
        harnessKit: 'Minimal Agent Harness starter: Hook gates, eval checks & context hygiene'
      }
    },
    subscribe: {
      title: 'Get new posts & open-source releases by email',
      desc: 'Automatic updates when new engineering notes drop. Unsubscribe anytime.',
      placeholder: 'you@example.com',
      button: 'Subscribe',
      rssLabel: 'RSS'
    },
    postCta: {
      title: 'Keep reading or follow updates',
      nextLabel: 'Next in series',
      seriesIndexLabel: 'Full series index',
      allSeriesLabel: 'Browse must-reads & all series',
      githubLabel: 'GitHub',
      rssLabel: 'RSS Feed',
      aboutLabel: 'About'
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
      'ubuntu-gnome': 'Ubuntu 開発環境構築',
      'harness-engineering': 'Agent Harness 設計'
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
      'ubuntu-gnome': 'Ubuntu 開発ワークステーション構築',
      'harness-engineering': 'Agent Harness エンジニアリングノート'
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
    },
    startHere: {
      eyebrow: 'はじめての方へ',
      heading: '再現できる AI Agent エンジニアリング実践 & Linux 開発環境構築ノート',
      aboutLink: 'プロフィール・代表記事',
      seriesBlurbs: {
        'ubuntu-gnome': 'すりガラス調 GNOME、Vim 9 改善、開発ツールの見た目統一',
        'antigravity-advanced': 'マルチセッション分離、Chrome 衝突防止、MCP 遅延起動',
        'claude-code-advanced': '失敗事例、コンテキスト管理、Hooks ガードと実践 SOP',
        'harness-engineering': 'ガードレール・状態外出し・自動評価で Agent を安定運用'
      },
      quickLabel: '定番リファレンス',
      quickTitles: {
        vs: 'AGY vs Claude Code 比較',
        agyFaq: 'Antigravity FAQ',
        ccFaq: 'Claude Code トラブル対処'
      }
    },
    followItLang: 'en',
    ossKits: {
      sectionLabel: 'そのまま使える OSS スターターキット',
      starLabel: 'GitHub · Star',
      postKicker: '関連オープンソースキット',
      postCtaLabel: 'GitHub で見る & Star',
      items: {
        ubuntuKit: 'Ubuntu GNOME ダーク開発環境・Vim 9・ターミナル再現スクリプト',
        agyKit: 'Antigravity マルチセッション Chrome タブ分離＆安全ガードキット',
        harnessKit: 'Agent Harness 最小構成テンプレート：Hooks ゲート・評価・状態管理'
      }
    },
    subscribe: {
      title: '新着記事と OSS 更新をメールで受け取る',
      desc: '新記事公開時のみ自動配信（英語フィード）。いつでも解除できます。',
      placeholder: 'メールアドレスを入力',
      button: '無料購読',
      rssLabel: 'RSS'
    },
    postCta: {
      title: '続けて読む・更新を受け取る',
      nextLabel: '次の記事',
      seriesIndexLabel: 'シリーズ目次を見る',
      allSeriesLabel: '代表記事と全シリーズを見る',
      githubLabel: 'GitHub',
      rssLabel: 'RSS 購読',
      aboutLabel: 'プロフィール'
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
      'ubuntu-gnome': 'Ubuntu 개발 환경 구축',
      'harness-engineering': 'Agent Harness 엔지니어링'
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
      'ubuntu-gnome': 'Ubuntu 개발 워크스테이션 구축',
      'harness-engineering': 'Agent Harness 엔지니어링 노트'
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
    },
    startHere: {
      eyebrow: '여기서 시작하기',
      heading: '재현 가능한 AI Agent 엔지니어링 실전 & Linux 개발 환경 구축 노트',
      aboutLink: '소개 및 대표 글',
      seriesBlurbs: {
        'ubuntu-gnome': '다크 반투명 GNOME, Vim 9 개선, 개발 도구 테마 통일',
        'antigravity-advanced': '멀티 세션 격리, Chrome 충돌 가드레일, 지연 로딩 MCP',
        'claude-code-advanced': '실전 함정 복기, 컨텍스트 관리, Hooks 가드와 운영 SOP',
        'harness-engineering': '결정적 가드레일·상태 외부화·자동 평가로 에이전트 안정화'
      },
      quickLabel: '핵심 치트시트',
      quickTitles: {
        vs: 'AGY vs Claude Code 비교',
        agyFaq: 'Antigravity FAQ',
        ccFaq: 'Claude Code 오류 해결'
      }
    },
    followItLang: 'en',
    ossKits: {
      sectionLabel: '바로 복제해 쓰는 오픈소스 키트',
      starLabel: 'GitHub · Star',
      postKicker: '연관 오픈소스 키트',
      postCtaLabel: '저장소 보기 & Star',
      items: {
        ubuntuKit: 'Ubuntu GNOME 다크 개발 환경, Vim 9 및 터미널 자동 설정 키트',
        agyKit: 'Antigravity 멀티 세션 Chrome 탭 그룹 격리 및 워크플로 가드레일',
        harnessKit: 'Agent Harness 스타터 템플릿: Hooks 게이트, 평가 스크립트, 컨텍스트 관리'
      }
    },
    subscribe: {
      title: '새 글과 오픈소스 업데이트를 이메일로 받아보세요',
      desc: '새 글이 올라올 때만 자동 발송(영문 피드). 언제든 구독 취소 가능합니다.',
      placeholder: '이메일 주소 입력',
      button: '무료 구독',
      rssLabel: 'RSS'
    },
    postCta: {
      title: '이어 읽기 및 업데이트 구독',
      nextLabel: '다음 글',
      seriesIndexLabel: '시리즈 전체 목차',
      allSeriesLabel: '대표 글 및 전체 시리즈 보기',
      githubLabel: 'GitHub',
      rssLabel: 'RSS 구독',
      aboutLabel: '소개'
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
      'ubuntu-gnome': 'Ubuntu 工作站建置',
      'harness-engineering': 'Agent Harness 工程'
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
      'ubuntu-gnome': 'Ubuntu 開發工作站建置',
      'harness-engineering': 'Agent Harness 工程化筆記'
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
    },
    startHere: {
      eyebrow: '從這裡開始',
      heading: '可復現的 AI Agent 工程實戰與 Linux 工作站改造筆記',
      aboutLink: '關於作者與代表作',
      seriesBlurbs: {
        'ubuntu-gnome': '暗色毛玻璃、Vim 9 零侵入改造與全棧工具視覺統一',
        'antigravity-advanced': '多會話隔離、Chrome 防衝突護欄與 MCP 懶加載實戰',
        'claude-code-advanced': '踩坑復盤、上下文治理、Hooks 護欄與真實專案 SOP',
        'harness-engineering': '用門禁、狀態外置與確定性防線打造可靠的 Agent 工程系統'
      },
      quickLabel: '高頻速查',
      quickTitles: {
        vs: 'AGY vs Claude Code 選型對比',
        agyFaq: 'Antigravity 安裝與避坑 FAQ',
        ccFaq: 'Claude Code 高頻報錯速查'
      }
    },
    followItLang: 'zh',
    ossKits: {
      sectionLabel: '可直接 Clone 的開源工具箱',
      starLabel: 'GitHub · Star',
      postKicker: '配套開源工具箱',
      postCtaLabel: '查看倉庫 & Star',
      items: {
        ubuntuKit: 'Ubuntu GNOME 暗色開發工作站、Vim 9 與字體配置一鍵腳本',
        agyKit: 'Antigravity 多會話 Chrome 分頁群組隔離與工作流護欄套件',
        harnessKit: 'Agent Harness 最小起步模板：Hooks 門禁、契約測試與上下文治理'
      }
    },
    subscribe: {
      title: '透過 Email 追蹤新文章與開源更新',
      desc: '發表新文自動推送，隨時一鍵退訂，絕不發垃圾郵件',
      placeholder: '輸入常用 Email 地址',
      button: '免費訂閱',
      rssLabel: 'RSS'
    },
    postCta: {
      title: '繼續深入或追蹤更新',
      nextLabel: '下一篇',
      seriesIndexLabel: '本專欄完整目錄',
      allSeriesLabel: '瀏覽代表作與全部專欄',
      githubLabel: 'GitHub',
      rssLabel: 'RSS 訂閱',
      aboutLabel: '關於作者'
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
      'ubuntu-gnome': 'Estación Ubuntu',
      'harness-engineering': 'Ingeniería Agent Harness'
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
      'ubuntu-gnome': 'Configuración de Estación Ubuntu',
      'harness-engineering': 'Notas de Ingeniería Agent Harness'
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
    },
    startHere: {
      eyebrow: 'Empieza aquí',
      heading: 'Flujos reproducibles de ingeniería con AI Agents y estaciones Linux',
      aboutLink: 'Acerca de y destacados',
      seriesBlurbs: {
        'ubuntu-gnome': 'GNOME oscuro translúcido, Vim 9 y herramientas unificadas',
        'antigravity-advanced': 'Aislamiento multisesión, protección de Chrome y proxy MCP',
        'claude-code-advanced': 'Errores reales, control de contexto, Hooks y SOPs en producción',
        'harness-engineering': 'Reglas deterministas, estado externo y evaluaciones para agentes'
      },
      quickLabel: 'Guías rápidas',
      quickTitles: {
        vs: 'AGY vs Claude Code',
        agyFaq: 'FAQ de Antigravity',
        ccFaq: 'Solución de fallos Claude Code'
      }
    },
    followItLang: 'en',
    ossKits: {
      sectionLabel: 'Kits Open-Source listos para clonar',
      starLabel: 'GitHub · Star',
      postKicker: 'Kit Open-Source complementario',
      postCtaLabel: 'Ver repo y Star',
      items: {
        ubuntuKit: 'Estación Ubuntu GNOME oscura reproducible, Vim 9 y terminal unificada',
        agyKit: 'Aislamiento de pestañas Chrome multisesión y guardrails para Antigravity',
        harnessKit: 'Plantilla inicial Agent Harness: Hooks, validaciones y control de contexto'
      }
    },
    subscribe: {
      title: 'Recibe nuevos artículos y lanzamientos por correo',
      desc: 'Aviso automático al publicar (feed en inglés). Cancela cuando quieras.',
      placeholder: 'tu@correo.com',
      button: 'Suscribirme',
      rssLabel: 'RSS'
    },
    postCta: {
      title: 'Sigue leyendo o recibe novedades',
      nextLabel: 'Siguiente entrega',
      seriesIndexLabel: 'Índice completo de la serie',
      allSeriesLabel: 'Ver destacados y todas las series',
      githubLabel: 'GitHub',
      rssLabel: 'RSS',
      aboutLabel: 'Acerca de'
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
      'ubuntu-gnome': 'Poste Ubuntu',
      'harness-engineering': 'Ingénierie Agent Harness'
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
      'ubuntu-gnome': 'Configuration Poste Ubuntu',
      'harness-engineering': "Notes d'Ingénierie Agent Harness"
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
    },
    startHere: {
      eyebrow: 'Commencer ici',
      heading: "Notes d'ingénierie reproductibles sur les agents IA et postes Linux",
      aboutLink: 'À propos et sélections',
      seriesBlurbs: {
        'ubuntu-gnome': 'GNOME sombre dépoli, Vim 9 et outils unifiés',
        'antigravity-advanced': 'Isolation multi-session, garde-fous Chrome et proxy MCP',
        'claude-code-advanced': 'Pièges réels, gestion du contexte, Hooks et SOP de projet',
        'harness-engineering': 'Garde-fous déterministes, état externalisé et évaluations d’agents'
      },
      quickLabel: 'Guides rapides',
      quickTitles: {
        vs: 'AGY vs Claude Code',
        agyFaq: 'FAQ Antigravity',
        ccFaq: 'Dépannage Claude Code'
      }
    },
    followItLang: 'en',
    ossKits: {
      sectionLabel: 'Kits Open-Source prêts à cloner',
      starLabel: 'GitHub · Star',
      postKicker: 'Kit Open-Source associé',
      postCtaLabel: 'Voir le dépôt & Star',
      items: {
        ubuntuKit: 'Poste Ubuntu GNOME sombre reproductible, Vim 9 et terminal unifié',
        agyKit: 'Isolation multi-session par groupes d’onglets Chrome pour Antigravity',
        harnessKit: 'Starter Agent Harness : Hooks, garde-fous et hygiène du contexte'
      }
    },
    subscribe: {
      title: 'Recevoir les nouveaux articles et sorties par e-mail',
      desc: 'Envoi automatique à chaque publication (flux anglais). Désinscription en un clic.',
      placeholder: 'vous@exemple.com',
      button: "S'abonner",
      rssLabel: 'RSS'
    },
    postCta: {
      title: 'Poursuivre la lecture ou suivre les mises à jour',
      nextLabel: 'Article suivant',
      seriesIndexLabel: 'Sommaire complet de la série',
      allSeriesLabel: 'Voir les sélections et séries',
      githubLabel: 'GitHub',
      rssLabel: 'Flux RSS',
      aboutLabel: 'À propos'
    }
  },
  {
    code: 'ru',
    slug: 'ru',
    isDefault: false,
    prefix: '/ru',
    sourceDir: 'source-ru',
    publicDir: 'public/ru',
    configFile: '_config.ru.yml',
    hreflang: 'ru',
    archiveDateFormat: 'YYYY-MM',
    shortLabel: 'RU',
    nativeLabel: 'Русский',
    customThemeLangFile: 'i18n/theme-languages/ru.yml',
    nav: {
      home: 'Главная',
      series: 'Серии',
      archives: 'Архив',
      categories: 'Категории',
      tags: 'Теги',
      about: 'О блоге'
    },
    seriesMenuLabels: {
      'antigravity': 'Гид Antigravity',
      'antigravity-advanced': 'Инженерия Antigravity',
      'claude-code': 'Гид Claude Code',
      'claude-code-advanced': 'Claude Code Про',
      'ubuntu-gnome': 'Станция Ubuntu',
      'harness-engineering': 'Инженерия Agent Harness'
    },
    seriesCountFormat: '({n})',
    aboutSeriesCountFormat: '{n} ст.',
    announcement: {
      intro: 'Практические инженерные заметки о <strong>Google Antigravity (AGY)</strong>, <strong>Claude Code</strong> и <strong>рабочих станциях Linux</strong> ({count} серий):',
      countFormat: ' ({n} ст.)'
    },
    seriesTitles: {
      'antigravity': 'Практическое руководство Antigravity',
      'antigravity-advanced': 'Инженерия Antigravity',
      'claude-code': 'Полное руководство Claude Code',
      'claude-code-advanced': 'Claude Code в продакшене',
      'ubuntu-gnome': 'Настройка рабочей станции Ubuntu',
      'harness-engineering': 'Заметки по инженерии Agent Harness'
    },
    a11y: {
      home: 'Главная',
      search: 'Поиск',
      nextPage: 'Следующая страница',
      prevPage: 'Предыдущая страница',
      closeSearch: 'Закрыть поиск',
      openDiagram: 'Открыть схему в новой вкладке'
    },
    pageLabel: 'Страница {n}',
    error404: {
      title: '404 - Страница не найдена | Технический блог Hippo',
      subtitle: 'Страница не найдена. Вернитесь на главную, чтобы перейти к техническим заметкам.',
      backHome: 'На главную'
    },
    startHere: {
      eyebrow: 'Начать здесь',
      heading: 'Воспроизводимые инженерные заметки об ИИ-агентах и Linux',
      aboutLink: 'О блоге и подборки',
      seriesBlurbs: {
        'ubuntu-gnome': 'Тёмный матовый GNOME, Vim 9 и единый стиль инструментов',
        'antigravity-advanced': 'Изоляция мультисессий, защита Chrome и MCP-прокси',
        'claude-code-advanced': 'Реальные грабли, управление контекстом, Hooks и SOP',
        'harness-engineering': 'Детерминированные проверки, внешнее состояние и тесты для агентов'
      },
      quickLabel: 'Быстрый старт',
      quickTitles: {
        vs: 'AGY vs Claude Code',
        agyFaq: 'FAQ по Antigravity',
        ccFaq: 'Устранение сбоев Claude Code'
      }
    },
    followItLang: 'en',
    ossKits: {
      sectionLabel: 'Готовые Open-Source наборы',
      starLabel: 'GitHub · Star',
      postKicker: 'Связанный Open-Source репозиторий',
      postCtaLabel: 'Открыть на GitHub & Star',
      items: {
        ubuntuKit: 'Воспроизводимая рабочая станция Ubuntu GNOME, Vim 9 и терминал',
        agyKit: 'Изоляция вкладок Chrome для мультисессий Antigravity и защитные скрипты',
        harnessKit: 'Стартовый шаблон Agent Harness: Hooks, проверки и контроль контекста'
      }
    },
    subscribe: {
      title: 'Новые статьи и релизы на почту',
      desc: 'Авторассылка при выходе статей (англоязычный фид). Отписка в один клик.',
      placeholder: 'you@example.com',
      button: 'Подписаться',
      rssLabel: 'RSS'
    },
    postCta: {
      title: 'Продолжить чтение или следить за обновлениями',
      nextLabel: 'Следующая статья',
      seriesIndexLabel: 'Полное оглавление серии',
      allSeriesLabel: 'Все серии и подборки',
      githubLabel: 'GitHub',
      rssLabel: 'RSS-лента',
      aboutLabel: 'О блоге'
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
  START_HERE_SERIES_SLUGS,
  QUICK_GUIDE_ROUTES,
  OSS_KITS,
  FOLLOW_IT_ENDPOINTS,
  LOCALES,
  LOCALE_BY_CODE,
  LOCALE_BY_SLUG,
  getLocaleByLanguage,
  buildLocalizedHref
}
