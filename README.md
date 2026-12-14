# 小河马的博客 · Technical Blog

> 线上地址：**[https://hippo0913.com/](https://hippo0913.com/)**（8 语种 · 88 篇原创 / 698 页） · **[RSS 订阅](https://hippo0913.com/atom.xml)** · **[Sitemap](https://hippo0913.com/sitemap.xml)**

记录在 Linux 终端环境下折腾 AI 编程工具链与开发机的实操笔记，主要围绕 **Google Antigravity（`agy` CLI）**、**Claude Code**、**MCP / Hooks / Skills** 与 **Ubuntu + Vim 9 开发工作站**。所有配置、命令与脚本均在本机实测后整理，并尽量保留复现步骤和回滚入口。

---

## 配套开源工具箱

博客里的实测配置已经拆成三个零第三方依赖的 MIT 开源仓库，可以直接按需试用：

| 仓库 | 解决什么问题 | 配套专栏 |
| :--- | :--- | :--- |
| **[`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)** | Ubuntu 22.04 / 24.04 暗色毛玻璃工作站模块化套件（GNOME、fontconfig / Fcitx5、经典 Vim 9 + `vimplus`、`tmux` / Qt5 / Chrome），支持 `--dry-run`、`--only` 与 `--restore` 回滚 | [Ubuntu 工作站目录 →](https://hippo0913.com/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) |
| **[`hippo0913/agy-multi-session-kit`](https://github.com/hippo0913/agy-multi-session-kit)** | 多开 Google Antigravity（`agy` CLI）会话时的目录隔离启动器 `agyr`、Chrome MCP 标签归属护栏、物理键鼠租约锁与 6 色终端状态灯 | [AGY 工程化目录 →](https://hippo0913.com/2026/11/28/antigravity/antigravity-advanced-series-index/) |
| **[`hippo0913/agent-harness-starter`](https://github.com/hippo0913/agent-harness-starter)** | 面向现有 Git 仓库的 Agent Harness 最小护栏模板：精简 `AGENTS.md`、`feature_list.json`、OS 沙箱、`PreToolUse` / `Stop` Hooks 与 SHA-256 防作弊脚本，附 `bootstrap.sh` 一键接入与回滚 | [Agent Harness 目录 →](https://hippo0913.com/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/) |

---

## 核心专栏导航

| 专栏 | 内容聚焦 | 规模 | 入口 |
| :--- | :--- | :---: | :--- |
| **Ubuntu 开发工作站搭建实战** | Ubuntu 22.04/24.04 GNOME 暗色毛玻璃、字体与 Fcitx5 排坑、GRUB/GDM 锁屏、经典 Vim 9 + `vimplus` 改造与排坑、VS Code / `tmux` / `delta` 视觉统一 | 10 篇 | [查看目录 →](https://hippo0913.com/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) |
| **Agent Harness 工程化笔记** | 精简 `AGENTS.md`、JSON 任务清单、OS 沙箱与 Hooks 最小闭环、Worktree 多 Agent 并行、`pass^k` Evals 调优、防奖励作弊与大厂避坑 | 5 篇 | [查看目录 →](https://hippo0913.com/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/) |
| **Google Antigravity（AGY）工程化实战** | `agyr` 启动隔离、懒加载 MCP 代理、多会话 Chrome 护栏、双协议 Hooks、项目级质量门禁与跨机同步 | 6 篇 | [查看目录 →](https://hippo0913.com/2026/11/28/antigravity/antigravity-advanced-series-index/) |
| **Google Antigravity（AGY）实战笔记** | CLI / 2.0 / IDE / SDK 结构拆解、沙盒权限、Rules/Skills/Hooks、MCP、Sidecars 与多 Agent 编排 | 15 篇 | [查看目录 →](https://hippo0913.com/2026/11/28/antigravity/antigravity-series-index/) |
| **Claude Code 实战进阶** | 真实项目工作流、常见陷阱复盘、安全边界与上下文管理 | 10 篇 | [查看目录 →](https://hippo0913.com/2026/04/07/ai-tools/claude-code-advanced-series-index/) |
| **Claude Code 从入门到上手** | 官方文档系统精读与实践对照，覆盖 Hooks、Skills、Subagents、MCP 与 Agent Harness | 32 篇 | [查看目录 →](https://hippo0913.com/2026/03/12/ai-tools/claude-code-series-index/) |

更多入口：[关于作者](https://hippo0913.com/about/) · [AI Agent 一手学习资源汇总](https://hippo0913.com/claude-code-resources/) · [Linux 工具分类](https://hippo0913.com/categories/Linux-%E5%B7%A5%E5%85%B7/)

---

## 代表作推荐

- **[不迁 Neovim：零侵入把经典 Vim 9 + vimplus 改造成现代暗色毛玻璃编辑器](https://hippo0913.com/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)** — 只改 3 个用户文件，为经典 Vim 9 补齐 Catppuccin Mocha 透底、圆角实底浮窗、130ms 冷启动与大文件保护。
- **[Vim 9 + vimplus 升级与排坑速查：真彩失真、启动卡顿、CoC 与毛玻璃透明问题全解](https://hippo0913.com/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/)** — 基于 Ubuntu 22.04/24.04 实测整理的高频故障速查表，按现象、根因与最小修复命令对照检索。
- **[多会话并行控 Chrome 不打架：标签归属隔离、桌面输入互斥与第六色状态灯实战](https://hippo0913.com/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)** — 用 CDP `targetId` 护栏代理与物理键鼠租约锁解决多会话抢标签、抢焦点的问题。
- **[从单机配置到跨机工程化：项目级极速门禁、三插件拆分与按需启停实战](https://hippo0913.com/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)** — 把单机脚本拆成可跨机复用的三插件结构与低延迟项目级门禁。
- **[Claude Code 的超能力引擎：深入理解 Agent Harness](https://hippo0913.com/2026/03/31/ai-tools/claude-code-harness-engineering/)** — 拆解包在 LLM 外层的脚手架机制，看清长程 Agent 稳定执行的关键部件。
- **[Claude Code 写博客的完整工作流：我就是这么管理 30+ 篇文章的](https://hippo0913.com/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)** — 本站基于 Skills、Hooks 与 GitHub Actions 运转的写作、多语种翻译与发布流程。

---

## 站点架构

- **构建与主题**：Hexo 7.3 + Butterfly 5.5，支持 `zh-CN / en / ja / ko / zh-tw / es / fr / ru` 8 语种静态生成、构建期 JSON-LD / hreflang 注入与多语种一致性校验
- **质量门禁**：`npm run lint:content` 风格与结构检查、`verify_translation.py` 翻译一致性校验与上线前自动化浏览器巡检
- **交互与订阅**：Giscus（GitHub Discussions 评论）· Vercount 访问统计 · Atom RSS · Sitemap · `llms.txt`
- **自动部署**：GitHub Actions（`.github/workflows/pages.yml`）构建并发布至 GitHub Pages
