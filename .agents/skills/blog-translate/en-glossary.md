# Hippo Tech Blog · English Technical Glossary & Style Guide

All English posts in `source-en/_posts/` MUST follow this glossary and editorial style to guarantee consistent, native-sounding developer prose across all 70 articles.

## 1. Editorial Style Rules
- **Tone**: Senior Linux / infrastructure engineer writing directly to peer developers (think Stripe Engineering, Cloudflare Blog, Simon Willison). Clear, concise, active voice, zero fluff or translated-Chinese filler ("Through this way we can...", "In this article, we will thoroughly introduce...").
- **Sentence structure**: Break long Chinese compound sentences into crisp, idiomatic English sentences. Prefer concrete verbs over nominalizations.
- **Exact technical fidelity**: Never alter CLI flags, file paths, JSON/YAML keys, environment variable names, error strings, version numbers, benchmarks, or command syntax.
- **Code blocks**: Preserve every fenced code block verbatim. Only translate Chinese inline comments inside code blocks into concise English comments; never alter code logic, string literals required by tests/commands, or command outputs unless purely descriptive Chinese comments.
- **Hexo & Butterfly syntax**:
  - Preserve `<!-- more -->`, `{% mermaid %} ... {% endmermaid %}`, and `{% note info/warning/tip/danger %} ... {% endnote %}` tags intact.
  - Inside `{% mermaid %}`, translate Chinese node labels into short, clean English labels; keep node IDs and edge syntax untouched.
  - Keep Front Matter `date`, `updated`, `series`, `series_index`, `sticky`, and `cover` **100% identical** to the Chinese source so `scripts/i18n-bridge.js` pairs URLs and `hreflang` cleanly.
  - Keep every `/img/...` image URL identical; translate only the Markdown alt text (`![English alt](/img/...)`) and any caption beneath the image.
- **Internal cross-links (strict language isolation)**:
  - ALWAYS write internal post links as `/en/YYYY/MM/DD/.../`.
  - NEVER link an English post to a Chinese post URL (`https://hippo0913.com/YYYY/MM/DD/.../` or `/YYYY/MM/DD/.../`), and NEVER append `(ZH)` or `(Chinese)` patch labels.
  - `scripts/i18n-bridge.js` automatically keeps links clickable once the target exists in `source-en/_posts/` and renders yet-untranslated targets cleanly as plain text (zero 404s, zero cross-language jumps).

## 2. Canonical Terminology Map

| Chinese Source Term | Canonical English Term | Notes |
| :--- | :--- | :--- |
| 工程化实战 | Engineering in Practice | Series & headings |
| 实战笔记 | Field Guide | Base AGY series |
| 实战进阶 | in Practice / Advanced | Claude Code advanced series |
| 从入门到上手 | Complete Guide | Claude Code main series |
| 踩坑复盘 / 避坑 | postmortem / pitfalls | Concrete engineering phrasing |
| 质量门禁 / 极速门禁 | quality gate / sub-second quality gate | Not "access control" |
| 护栏 / 防线 | guardrails / defense-in-depth | Security & Hook rules |
| 懒加载代理 | lazy-loading proxy (or lazy MCP proxy) | Stdio proxy pattern |
| 按需拉起 / 按需启停 | on-demand startup / per-host toggle | Resource lifecycle |
| 目录级会话隔离 | directory-scoped session isolation | `agy-pick` / `agyr` |
| 标签归属隔离 / 硬隔离 | tab ownership isolation / hard isolation | CDP `targetId` guard |
| 防打架 / 撞车 | collision prevention / preventing collisions | Parallel Chrome/desktop sessions |
| 防抢焦点 | focus-stealing prevention | `bringToFront` guard |
| 物理键鼠租约互斥锁 | physical desktop input lease mutex | `flock` lease lock |
| 五色标题栏 / 第六色状态灯 | 5-color terminal title / 6th status color (`🟠`) | `title.py` |
| 失焦桌面提醒 | unfocused desktop notification | `notify-send` / `osascript` |
| 防闪烁保持窗 | anti-flicker hold window | 15s hold window |
| 双协议 Hooks | dual-protocol Hooks | `--protocol agy` / Claude Code |
| AST / heredoc 防逃逸拦截 | static AST / heredoc escape blocking | Security hook |
| 白名单备份 | allowlist backup | `hippo-ai-env` `manifest.json` |
| 防泄密门禁 | secret-leak guard | Pre-push check |
| 一键初始化 | one-click bootstrap | `init.sh` |
| 渐进式披露 / 渐进加载 | progressive disclosure | Skills architecture |
| 上下文预算 | context budget | Token/file limits |
| 分层发现 | hierarchical discovery | `AGENTS.md` / `GEMINI.md` |
| 增量 Stop 门禁 | incremental `Stop` gate | `transcriptPath` inspection |
| 死循环 | infinite loop | `Stop` hook guard |
| 只读误拦 | read-only false positives | Skipping pure read turns |
| 原生插件 | native plugins | `~/.gemini/config/plugins/` |
| 脱敏 | sanitized / redacted | Credentials & host paths |
| 实测取舍 / 克制取舍 | hands-on evaluation & disciplined trade-offs | Engineering judgment |
| 个人博客 / 独立博客 | personal blog / independent blog | `hippo0913.com` |
| 小河马的博客 | Hippo's Tech Blog | Site title |

## 3. Canonical Categories & Tags (English)
- Categories:
  - `Antigravity 实战` -> `Antigravity` (or `Antigravity Engineering` for `antigravity-advanced`)
  - `AI 工具系列` -> `AI Tools`
  - `Linux 工具` -> `Linux Tools`
- Tags (keep concise & cross-series):
  - `Antigravity`, `Claude Code`, `Gemini`, `AI Agents`, `MCP`, `Hooks`, `Skills & Plugins`, `Multi-Agent`, `Context & Rules`, `Engineering`, `Workflow`, `Linux`
