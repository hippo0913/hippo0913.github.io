---
name: blog-translate
description: 小河马博客（hippo0913.com）8 语种静态站（zh-CN / en / ja / ko / zh-tw / es / fr / ru）的增量自动翻译、独立审校、机械门禁校验与构建发布标准流程。凡是将 source/_posts/ 博文同步翻译到任意目标语种（source-en / source-ja / source-ko / source-zh-tw / source-es / source-fr / source-ru）时激活本技能。
---

# 小河马博客 8 语种增量翻译与质量门禁规范

## 架构概览

- **主站（简体中文）**：`source/_posts/<rel>.md` → `/`
- **7 个静态多语种子站**：
  - `en` → `source-en/_posts/<rel>.md` → `/en/`
  - `ja` → `source-ja/_posts/<rel>.md` → `/ja/`
  - `ko` → `source-ko/_posts/<rel>.md` → `/ko/`
  - `zh-tw` → `source-zh-tw/_posts/<rel>.md` → `/zh-tw/`
  - `es` → `source-es/_posts/<rel>.md` → `/es/`
  - `fr` → `source-fr/_posts/<rel>.md` → `/fr/`
  - `ru` → `source-ru/_posts/<rel>.md` → `/ru/`
- **单一事实源**：`scripts/i18n-locales.js` 统一驱动导航菜单、专栏名、SEO、8 语下拉切换、`hreflang` 矩阵与首次访问语言分流。
- **单语链接严格隔离**：任何语种正文内只写**同语种前缀**的站内文章链接（`/<lang>/YYYY/MM/DD/.../`），绝不跨跳中文或其他语种，也不加 `(ZH)`/`(Chinese)` 标签。未翻译目标由 `scripts/i18n-bridge.js` 在构建期自动降级为纯文本，译完后自动亮起可点。

## 三道质量关（缺一不可）

1. **第一关：专业工程化翻译**
   - 严格遵循 `.agents/skills/blog-translate/multilingual-glossary.md`（英文另参考 `en-glossary.md`）。
   - 保留 `date`、`updated`、`series`、`series_index`、`sticky`、`cover` 原值，翻译 `title`、`description`、`categories`、`tags`。
   - **SERP 长度防截断护栏**：翻译 `title` 与 `description` 时必须把核心搜索词前置并严格控制长度，避免 Google 搜索结果截断——拉丁/西里尔语系（`en` / `es` / `fr` / `ru`）`title <= 58` 字符、`description <= 155` 字符；中日韩与繁中（`ja` / `ko` / `zh-tw`）`title <= 28` 字、`description <= 95` 字。
   - **代码块严格分层处理**：语法、CLI 命令、参数、配置键名、变量名、路径、URL 与行数必须 100% 原样保留；但代码块内的**注释**（`#`、`//`、`/* ... */`、`<!-- ... -->`、Vim `"`）、文档字符串及纯人类可读提示/示例文案必须同步本土化翻译成目标语种（绝不在外语站代码块里残留简体中文注释）。
   - 图片 URL `/img/...` 100% 原样保留；`{% mermaid %}` 与 `{% note %}` 标签成对平衡，Mermaid 节点保持精简（英文 `≤ 28` 字符，含特殊符号用双引号包裹）。
   - **去 AI 译文味**：英文等外语译文严禁堆砌 `delve into / testament to / seamlessly / game-changer / revolutionize / supercharge` 等典型 LLM 腔调；保持一线工程师直白、克制、主动语态表达。
2. **第二关：独立审校**
   - 对长文或非 `zh-tw` 语种，由独立审校视角检查：无漏译、无翻译腔、无简体中文残留（含代码块注释）、技术术语准确、链接前缀正确。
3. **第三关：机械门禁校验**
   - 执行 `python3 .agents/skills/blog-translate/scripts/verify_translation.py --lang <lang> <source_post>`，必须全部 `PASS`。
   - 记录同步哈希：`python3 .agents/skills/blog-translate/scripts/translation_status.py --lang <lang> --mark-synced <source_post>`。

## 常用命令

```bash
# 查看全 6 个目标语种总进度（共 420 篇）
python3 .agents/skills/blog-translate/scripts/translation_status.py --all-langs

# 获取下一批最高优先级的跨语种待译任务
python3 .agents/skills/blog-translate/scripts/translation_status.py --next-tasks 12

# 校验全 6 语种全部已译文章
python3 .agents/skills/blog-translate/scripts/verify_translation.py --all-langs

# 全量构建全部 7 语种（约 18-25s）
npm run build
```
