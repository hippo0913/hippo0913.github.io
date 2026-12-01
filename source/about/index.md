---
title: 关于
date: 2026-03-11 13:27:23
updated: 2026-11-30 21:30:00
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

## 首次来访必读：5 篇代表作

如果第一次逛到这里，可以先挑这几篇最有代表性的文章看：

1. **[多会话并行控 Chrome 不打架：标签归属隔离、桌面输入互斥与第六色状态灯实战](/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)**  
   多个 `agy` 会话同时控浏览器和桌面时如何防止互关标签页、抢焦点？拆解基于 CDP `targetId` 的双向 MCP 护栏代理、物理输入租约锁与六色终端状态灯。
2. **[项目级 `.agent/` 隔离、双协议 Hooks 与只读 DB/Redis 插件实战](/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)**  
   面向多人、多 AI 工具共存的真实业务仓库：目录零污染隔离、防 `bash -c`/`python -c` 逃逸的双协议 Hooks，以及凭据不入库不进 `ps aux` 的 K3s 只读查库插件。
3. **[Claude Code 的超能力引擎：深入理解 Agent Harness](/2026/03/31/ai-tools/claude-code-harness-engineering/)**  
   跳出单次对话技巧，从架构视角拆解包裹在 LLM 之外的 Harness 脚手架——为什么它决定了 Agent 能否稳定跑完数小时的复杂任务。
4. **[Claude Code 写博客的完整工作流：我就是这么管理 30+ 篇文章的](/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)**  
   本博客自身的工程化生产流复盘：如何用 Skills、Hooks 护栏与 GitHub Actions 把写作、校验和上线串成一条自动化流水线。
5. **[上手 Google Antigravity（AGY）：四个入口、目录结构与核心机制](/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)**  
   第一次接触 AGY 时的全景地图：理清 CLI / 2.0 / IDE / SDK 四个入口怎么选、配置目录层级与沙盒权限判定，附 Claude Code 对照表。

## 专栏与资源导航

### [Google Antigravity（AGY）工程化实战 · 目录](/2026/11/28/antigravity/antigravity-advanced-series-index/)

不讲官方说明书，专门记录把 `agy` CLI 落到日常多仓库、SSH、重型 MCP、多会话并发控制与跨机备份环境里的工程化脚本、配置取舍与踩坑复盘。共 6 篇。

### [Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)

以 `agy` CLI 为主，系统梳理 Antigravity 2.0、IDE、Python SDK、定制化扩展与多 Agent 编排的实测经验，配有架构图、流程图与终端演示。已完结，共 15 篇。

### [Claude Code 实战进阶 · 目录](/2026/04/07/ai-tools/claude-code-advanced-series-index/)

真实项目实战、避坑复盘与日常使用心法。适合已经上手 Claude Code、希望把工具真正融入开发流并提升稳定性的开发者。已完结，共 10 篇。

### [Claude Code 从入门到上手 · 目录](/2026/03/12/ai-tools/claude-code-series-index/)

官方文档精读 + 实践对照，从基础操作到 Hooks、Skills、Subagents、MCP 与 Agent Harness 系统梳理。已完结，共 32 篇。

### 更多入口

- **[学习资源与 AI Agent 一手工程资料汇总](/claude-code-resources/)**：整理官方文档、Anthropic Engineering / Research / Cookbook 等高质量一手资料
- **Linux 开发环境配置**：[Vim 开发环境配置指南（vimplus）](/2026/04/01/linux-tools/vimplus-setup/) · [Ubuntu GNOME 桌面美化与效率配置](/2026/04/02/linux-tools/gnome-setup/)

## 联系方式

- GitHub：[@hippo0913](https://github.com/hippo0913)
- 如果发现文章里的配置过时、命令报错或有更好的工程解法，欢迎直接在文末评论区或 GitHub 交流。
