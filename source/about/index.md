---
title: 关于
date: 2026-03-11 13:27:23
updated: 2026-12-09 15:30:00
---

## 关于我

一个在 Linux 下写代码的程序员，偏爱终端工作流，喜欢把工具折腾顺手，再把踩过的坑和最终跑通的方案记下来。

日常主要在 **Ubuntu / Zsh / Vim + Go / Python / K3s** 环境里开发，主力 AI 编程工具链是 **Google Antigravity（`agy` CLI）** 与 **Claude Code**。相比停留在“怎么写一条好 Prompt”，我更关心**怎么通过 Rules、Skills、Hooks、MCP、沙盒隔离与外围守护脚本，让多个 AI Agent 在真实业务仓库和日常桌面里稳稳协同干活**。

## 关于本博客

这里记录我使用技术工具的一手工程经验——踩过的坑、拆解过的底层机制、自己写的小脚本与实际跑通的工作流。所有文章尽量做到**配置可复现、命令经实测、问题有复盘**。

目前主要聚焦三个方向：

- **Google Antigravity（AGY）**：从架构全景、CLI 实战到多会话并发隔离、懒加载代理与定制化扩展
- **Claude Code 与 AI 编程工程化**：官方文档精读、Agent Harness 设计、Hooks 护栏与真实项目工作流
- **Linux 开发环境与终端工具**：Vim、GNOME 桌面与终端日常效率配置

## 首次来访必读：代表作精选

如果第一次来到这里，按你的需求直接从这几篇实测长文入手：

1. **[不迁 Neovim：零侵入把经典 Vim 9 + vimplus 改造成现代暗色毛玻璃编辑器](/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)**  
   不重构配置、不破坏 `vimplus` 原有习惯，直接完成终端真彩、暗色磨砂透明与启动性能优化，是本站读者收藏率最高的一篇改造实录。
2. **[多会话并行控 Chrome 不打架：标签归属隔离、桌面输入互斥与第六色状态灯实战](/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)**  
   多个 `agy` 会话同时控浏览器和桌面时如何防止互关标签页、抢焦点？拆解基于 CDP `targetId` 的双向 MCP 护栏代理、物理输入租约锁与六色终端状态灯。
3. **[项目级 `.agent/` 隔离、双协议 Hooks 与只读 DB/Redis 插件实战](/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)**  
   面向多人、多 AI 工具共存的真实业务仓库：目录零污染隔离、防 `bash -c`/`python -c` 逃逸的双协议 Hooks，以及凭据不入库不进 `ps aux` 的 K3s 只读查库插件。
4. **[Google Antigravity（AGY）vs Claude Code 实战选型与双工具协作指南](/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)**  
   纠结两个主力 AI 编程工具怎么选、怎么共存？从日常编码、长任务编排、权限沙盒到共享 `AGENTS.md` / Skills / MCP 给出可直接落地的分工方案。
5. **[Claude Code 的超能力引擎：深入理解 Agent Harness](/2026/03/31/ai-tools/claude-code-harness-engineering/)**  
   跳出单次对话技巧，从架构视角拆解包裹在 LLM 之外的 Harness 脚手架——为什么它决定了 Agent 能否稳定跑完数小时的复杂任务。
6. **[Claude Code 写博客的完整工作流：我就是这么管理 30+ 篇文章的](/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)**  
   本博客自身的工程化生产流复盘：如何用 Skills、Hooks 护栏与 GitHub Actions 把写作、校验和上线串成一条自动化流水线。

## 开源项目

把博客里经真实开发机长期验证的工程脚本整理成了独立开源套件，欢迎直接使用或提 Issue：

- **[`hippo0913/agy-multi-session-kit`](https://github.com/hippo0913/agy-multi-session-kit)**（MIT · 纯 Python 3 标准库 + Zsh/Bash，零第三方依赖）  
  面向 Google Antigravity（`agy` CLI）的多会话工程化套件：打包了 `agyr` 启动器、目录级会话选择器、Chrome MCP 双向护栏与懒加载代理、物理桌面输入互斥锁，以及六色终端状态灯与失焦提醒，附带一键软链安装脚本与自动化测试。对应原理拆解见 [Antigravity 工程化实战目录](/2026/11/28/antigravity/antigravity-advanced-series-index/)。
- **[`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)**（MIT · 模块化安装 + 自动快照与一键 `--restore`）  
  面向 Ubuntu 22.04 / 24.04 LTS 的暗色毛玻璃工作站与经典 Vim 9（`vimplus`）+ Catppuccin Mocha 全链路配置套件：拆分为 `gnome-blur`、`fonts-ime`、`vim9-frosted`、`dev-tools-theme` 四个独立模块，支持 `--dry-run` 预览与按需单选。对应实测长文见 [Ubuntu 开发工作站搭建实战目录](/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)。
- **[`hippo0913/agent-harness-starter`](https://github.com/hippo0913/agent-harness-starter)**（MIT · 零第三方依赖 · `bootstrap.sh` 一键接入）  
  面向任意现有 Git 仓库的 Agent Harness 最小护栏模板：打包精简 `AGENTS.md` / `ARCHITECTURE.md`、跨会话状态三件套（`init.sh` + `feature_list.json` + `claude-progress.txt`）、OS 沙箱与 `PreToolUse` / `Stop` Hooks、以及测试目录 SHA-256 防作弊脚本，支持 `--dry-run`、`--only`、`--verify` 与 `--restore` 回滚。对应 4 篇工程笔记见 [Agent Harness 工程化笔记目录](/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)。

## 专栏与资源导航

{% series_directory %}

### 更多入口

- **[学习资源与 AI Agent 一手工程资料汇总](/claude-code-resources/)**：整理官方文档、Anthropic Engineering / Research / Cookbook 等高质量一手资料

## 持续追踪与交流

- **GitHub**：[@hippo0913](https://github.com/hippo0913)（关注最新工具链脚本与工程实践）
- **RSS 订阅**：[Atom Feed](/atom.xml)（支持 7 语种独立订阅，无广告干扰）
- **高频速查入口**：[Antigravity 安装与避坑 FAQ](/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/) · [Claude Code 故障排查速查](/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/)
- 如果发现文章里的配置过时、命令报错或有更好的工程解法，欢迎直接在文末评论区或 GitHub 交流。
