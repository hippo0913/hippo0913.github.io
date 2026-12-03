# Multilingual Technical Glossary & Style Guide (en / ja / ko / zh-tw / es / fr)

## 1. Universal Locked Terms (NEVER Translate)

Keep verbatim across **all 6 target languages**:
- Brand & tool names: `Google Antigravity`, `AGY`, `agy`, `agyr`, `Claude Code`, `Gemini`, `MCP`, `Model Context Protocol`, `Hooks`, `Skills`, `Rules`, `Agent Harness`, `Subagent`, `Swarm`, `Hexo`, `Butterfly`, `Chrome DevTools`, `Docker`, `K3s`, `Ubuntu`, `Zsh`, `Vim`, `GNOME`, `systemd`, `GitHub Actions`, `GitHub Pages`, `Giscus`, `Redis`, `PostgreSQL`, `Jira`
- Code blocks, CLI commands, flags, file paths, JSON/YAML keys, env vars, error messages, image URLs (`/img/...`)
- Front Matter locked fields: `date`, `updated`, `series`, `series_index`, `sticky`, `cover`

## 2. Strict Single-Language Link Isolation

- In `source-<lang>/_posts/`, internal blog post links MUST use `/<lang>/YYYY/MM/DD/.../` (e.g., `/ja/2026/.../`, `/ko/2026/.../`, `/zh-tw/2026/.../`, `/es/2026/.../`, `/fr/2026/.../`).
- NEVER link to Chinese post URLs (`/\d{4}/\d{2}/\d{2}/.../`) or other foreign prefixes.
- NEVER add `(ZH)`, `(Chinese)`, `(中文)`, `(中国語)`, `(중국어)` labels. Untranslated targets are auto-degraded to plain text by `scripts/i18n-bridge.js` at build time and automatically become clickable once translated.

## 3. Target-Language Engineering Style & Terminology

### English (`en`)
- Refer to `.agents/skills/blog-translate/en-glossary.md` (concise, idiomatic senior-engineer prose; Stripe/Vercel/Cloudflare docs register).

### Japanese (`ja`)
- Tone: Polite technical documentation style (`です・ます`调), natural Japanese engineering prose (Qiita / Zenn / official Japanese dev docs).
- Terms:
  - 工程化实战 → エンジニアリング実践
  - 会话隔离 → セッション分離
  - 懒加载代理 → 遅延起動プロキシ / 遅延ローディングプロキシ
  - 护栏 / 门禁 → ガードレール / ゲート
  - 互斥锁 → ミューテックス / 排他ロック
  - 踩坑 / 复盘 → 落とし穴 / ポストモーテム
  - 配置 → 設定, 变量 → 変数, 权限 → 権限, 日志 → ログ, 默认 → デフォルト
- Keep technical acronyms & code identifiers with clean spacing; zero Simplified Chinese character leaks.

### Korean (`ko`)
- Tone: Polite technical blog style (`합니다/해요` consistent `합니다` style preferred for guides), natural Korean engineering prose (Velog / Toss Tech / Kakao Tech).
- Terms:
  - 工程化实战 → 엔지니어링 실전
  - 会话隔离 → 세션 격리
  - 懒加载代理 → 지연 로딩 프록시
  - 护栏 / 门禁 → 가드레일 / 게이트
  - 互斥锁 → 뮤텍스 / 상호 배제 락
  - 踩坑 / 复盘 → 시행착오(함정) / 포스트모텀
  - 配置 → 설정, 目录 → 디렉터리, 权限 → 권한, 日志 → 로그, 默认 → 기본값
- Zero Chinese character leaks outside code blocks.

### Traditional Chinese (`zh-tw`, Taiwan Engineering Standard)
- Tone: Natural Taiwanese software engineering prose (iThome / TechBridge / Taiwan dev docs), **strictly Traditional Chinese characters** with Taiwanese technical vocabulary:
  - 项目 → 專案, 默认 → 預設, 配置 → 組態 / 設定, 内存 → 記憶體
  - 变量 → 變數, 文件 → 檔案, 文件夹 → 資料夾, 代码 → 程式碼
  - 软件 → 軟體, 硬件 → 硬體, 网络 → 網路, 服务器 → 伺服器, 数据库 → 資料庫
  - 博客 → 部落格, 链接 → 連結, 标签页 → 分頁, 截图 → 截圖, 视频 → 影片
  - 进程 → 程序, 线程 → 執行緒, 并发 → 並行, 异步 → 非同步, 回调 → 回呼
  - 缓存 → 快取, 镜像 → 映像檔, 插件 → 外掛, 脚本 → 腳本, 终端 → 終端機
  - 信息 → 資訊, 数据 → 資料, 队列 → 佇列, 栈 → 堆疊, 句柄 → 控制代碼
- Zero Simplified Chinese characters outside literal CLI/code snippets.

### Spanish (`es`)
- Tone: Neutral international technical Spanish (clear, direct developer documentation style, avoiding overly regional slang).
- Terms:
  - 会话隔离 → aislamiento de sesiones
  - 懒加载代理 → proxy de carga diferida (lazy-loading)
  - 护栏 / 门禁 → guardrails / puertas de verificación
  - 互斥锁 → exclusión mutua (mutex)
  - 踩坑 / 复盘 → problemas reales / análisis post-mortem
  - 配置 → configuración, 目录 → directorio, 权限 → permisos, 日志 → registros (logs)

### French (`fr`)
- Tone: Clean, idiomatic French technical prose (modern French developer docs; standard anglicisms like `proxy`, `workflow`, `sandbox`, `mutex`, `CLI`, `tag` are natural and expected).
- Follow French typography spacing (` :`, ` ;`, ` ?`, ` !` with non-breaking or standard space before punctuation where natural, without breaking Markdown syntax).
- Terms:
  - 会话隔离 → isolation de session
  - 懒加载代理 → proxy à chargement différé
  - 护栏 / 门禁 → garde-fous / portes de contrôle
  - 互斥锁 → verrou d'exclusion mutuelle (mutex)
  - 踩坑 / 复盘 → pièges rencontrés / post-mortem
  - 配置 → configuration, 目录 → répertoire, 权限 → permissions, 日志 → journaux (logs)
