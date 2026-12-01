# 小河马的博客 · Technical Blog

> 🌐 线上地址：**[https://hippo0913.github.io/](https://hippo0913.github.io/)** · 📡 **[RSS 订阅](https://hippo0913.github.io/atom.xml)** · 🗺️ **[Sitemap](https://hippo0913.github.io/sitemap.xml)**

记录在 Linux 终端环境下使用 AI 编程工具链与工程自动化的一手实战笔记——聚焦 **Google Antigravity（`agy` CLI）**、**Claude Code**、**Agent Harness / Hooks / MCP 工程化** 与 **Linux 开发环境**。所有文章坚持配置可复现、命令经实测、踩坑有复盘。

---

## 核心专栏导航

| 专栏 | 内容聚焦 | 规模 | 入口 |
| :--- | :--- | :---: | :--- |
| **Google Antigravity（AGY）工程化实战** | `agyr` 启动隔离、懒加载 MCP 代理、多会话 Chrome 护栏、双协议 Hooks、项目级极速门禁与跨机同步 | 6 篇 | [查看目录 →](https://hippo0913.github.io/2026/11/28/antigravity/antigravity-advanced-series-index/) |
| **Google Antigravity（AGY）实战笔记** | CLI / 2.0 / IDE / SDK 全景拆解、沙盒权限、Rules/Skills/Hooks、MCP、Sidecars 与多 Agent 编排 | 15 篇 | [查看目录 →](https://hippo0913.github.io/2026/11/28/antigravity/antigravity-series-index/) |
| **Claude Code 实战进阶** | 真实项目工作流、常见陷阱复盘、安全边界与效率心法 | 10 篇 | [查看目录 →](https://hippo0913.github.io/2026/04/07/ai-tools/claude-code-advanced-series-index/) |
| **Claude Code 从入门到上手** | 官方文档系统精读 + 实践对照，覆盖 Hooks、Skills、Subagents、MCP 与 Agent Harness | 32 篇 | [查看目录 →](https://hippo0913.github.io/2026/03/12/ai-tools/claude-code-series-index/) |

更多入口：[关于作者](https://hippo0913.github.io/about/) · [AI Agent 一手学习资源汇总](https://hippo0913.github.io/claude-code-resources/) · [Linux 开发环境配置](https://hippo0913.github.io/categories/Linux-%E5%B7%A5%E5%85%B7/)

---

## 代表作推荐

- **[从单机配置到跨机工程化：项目级极速门禁、三插件拆分与按需启停实战](https://hippo0913.github.io/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)** — 把单机脚本升级为跨机可复用的三插件架构与低延迟项目级门禁。
- **[多会话并行控 Chrome 不打架：标签归属隔离、桌面输入互斥与第六色状态灯实战](https://hippo0913.github.io/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)** — 基于 CDP `targetId` 的双向 MCP 护栏代理与物理输入租约锁。
- **[项目级 `.agent/` 隔离、双协议 Hooks 与只读 DB/Redis 插件实战](https://hippo0913.github.io/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)** — 真实多人业务仓库下的零污染隔离、防逃逸 Hooks 与 K3s 只读查库插件。
- **[Claude Code 的超能力引擎：深入理解 Agent Harness](https://hippo0913.github.io/2026/03/31/ai-tools/claude-code-harness-engineering/)** — 从架构视角拆解包裹在 LLM 之外的 Harness 脚手架设计。
- **[Claude Code 写博客的完整工作流：我就是这么管理 30+ 篇文章的](https://hippo0913.github.io/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)** — 本博客自身基于 Skills、Hooks 护栏与 GitHub Actions 的自动化发布流。

---

## 站点架构

- **构建与主题**：Hexo 7.3 + Butterfly 5.5（定制极简工程双色样式、自定义宽屏/表格/目录排版与构建期 JSON-LD / A11y 增强脚本）
- **交互与订阅**：Giscus（GitHub Discussions 评论）· Vercount 访问统计 · Atom RSS · Sitemap
- **自动部署**：GitHub Actions（`.github/workflows/pages.yml`）自动构建并发布至 GitHub Pages
