---
title: Google Antigravity（AGY）实战笔记 · 目录
date: 2026-11-28 16:00:00
updated: 2026-11-28 17:15:00
tags:
  - Antigravity
  - Gemini
categories:
  - Antigravity 实战
series: antigravity
series_index: 0
description: Google Antigravity（AGY）独立连载目录：以 agy CLI 为主，覆盖 2.0 桌面端、IDE、Python SDK、Rules/Skills/Hooks/MCP/Plugins 定制化、沙盒权限与多 Agent 编排。
cover: /img/antigravity/series-cover.jpg
---

这是一个单独开的 **Google Antigravity（AGY）** 系列，和站里之前的 Claude Code 系列完全分开。

平时主力用 `agy` CLI，也会配合 Antigravity 2.0 桌面端、IDE 和 Python SDK。这个系列记录我的实际配置、常用工作流、定制化写法（Rules、Skills、Hooks、MCP、Plugins）以及踩过的坑，尽量每篇配上架构图、流程图和本机实测截图，方便随时翻查。

<!-- more -->

---

## 连载路线

整个系列计划写 10 篇，从上手和机制讲起，中间重点拆解定制化扩展和安全沙盒，最后补上多 Agent 编排、桌面端/IDE 和 Python SDK：

{% mermaid %}
flowchart TD
    S0["#0 系列目录（当前页）"] --> S1["#1 上手 AGY：四个入口、目录结构与核心机制"]
    S1 --> S2["#2 agy CLI 日常工作流与高频命令"]

    subgraph CUSTOM["定制化扩展"]
        S3["#3 Rules：AGENTS.md 与上下文预算"]
        S4["#4 Skills：按需加载的流程包"]
        S5["#5 Hooks：hooks.json 拦截与改写"]
        S6["#6 MCP 与 Plugins 团队共享"]
    end

    S2 --> S3
    S2 --> S4
    S2 --> S5
    S3 --> S6
    S4 --> S6
    S5 --> S6

    S6 --> S7["#7 Sandbox 与权限规则配置"]
    S7 --> S8["#8 多 Agent：Subagents / Swarm / Workflows"]

    S1 --> S9["#9 Antigravity 2.0、IDE 与 Sidecars 定时任务"]
    S8 --> S10["#10 Python SDK 与 Claude Code 迁移对照"]
    S9 --> S10
{% endmermaid %}

---

## 文章目录

| # | 文章 | 主要内容 | 状态 |
| :-: | :--- | :--- | :-: |
| 01 | [上手 Google Antigravity（AGY）：四个入口、目录结构与核心机制](/2026/11/28/antigravity/01-antigravity-overview-and-architecture/) | 四个产品形态怎么选、`/plan` 工作流、定制化目录与取舍、沙盒权限判定、`agy` 实测命令与 Claude Code 对照表 | ✅ 已发布 |
| 02 | [`agy` CLI 日常工作流与高频命令](/2026/11/28/antigravity/02-agy-cli-daily-workflow/) | 登录与 `settings.json`、`@`/`!`/斜杠命令、`--mode` 与 `--effort` 组合、`-p` 无头模式与踩坑记录 | ✅ 已发布 |
| 03 | Rules：`AGENTS.md` / `GEMINI.md` 与上下文预算 | 目录向上发现规则、24 KB 单文件上限、20,000 Token 预算与降级机制、写法避坑 | 🚧 计划中 |
| 04 | Skills：按需加载的流程包 | 渐进式加载原理、`SKILL.md` + `scripts/` + `references/` 目录规范、自定义 Skill 实战 | 🚧 计划中 |
| 05 | Hooks：用 `hooks.json` 做强制拦截与参数改写 | 6 个生命周期事件、`PreToolUse` 拦截与 `overwrite`、`Stop` 钩子与 `continuationActive` 防死循环 | 🚧 计划中 |
| 06 | MCP 与 Plugins：接入外部工具与团队共享 | Stdio / Streamable HTTP、`plugin.json`、`skills.json`/`plugins.json` 继承过滤、兼容导入外部扩展 | 🚧 计划中 |
| 07 | Sandbox 与权限规则配置 | `Deny > Ask > Allow` 规则树、Linux Namespace / macOS Seatbelt 沙盒、四种安全预设 | 🚧 计划中 |
| 08 | 多 Agent 编排：Subagents、`/swarm` 与 Workflows | 三种方式怎么选、`inherit`/`branch`/`share` 工作区隔离、`/swarm` 协作、Python `run_workflow` | 🚧 计划中 |
| 09 | Antigravity 2.0、IDE 与 Sidecars 定时任务 | 桌面端辅助面板、IDE 三种交互模式、Sidecars 与 Cron 定时自动化 | 🚧 计划中 |
| 10 | Python SDK 与 Claude Code 迁移对照 | `google-antigravity` 异步流式读取 `thoughts` / `tool_calls`、Claude Code 迁移清单 | 🚧 计划中 |

---

## 怎么读比较省时间

- **刚装好 `agy`**：看 `#1` → `#2` → `#3`，足够应付 80% 日常开发。
- **想接进团队项目**：重点看 `#3`（Rules）、`#5`（Hooks）、`#6`（Plugins/共享配置）和 `#7`（权限沙盒）。
- **从 Claude Code 转过来**：直接翻 `#1` 的对照表，再挑 `#5`、`#6` 看差异就行。

👉 第一篇：[上手 Google Antigravity（AGY）：四个入口、目录结构与核心机制](/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)

---

*更新记录：2026-11-28 开坑，发布目录、第 1 篇与第 2 篇。*
