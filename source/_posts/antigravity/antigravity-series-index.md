---
title: Google Antigravity（AGY）实战笔记 · 目录
date: 2026-11-28 16:00:00
updated: 2026-11-28 20:05:00
tags:
  - Antigravity
  - Gemini
  - 工作流与入门
categories:
  - Antigravity 实战
series: antigravity
series_index: 0
sticky: 30
description: Google Antigravity（AGY）15 篇单层实战连载目录：完整对齐官网手册模块，以 agy CLI 为主线，覆盖模型与上下文预算、核心斜杠命令、Rules/Skills/Hooks/MCP/Plugins 定制化、多 Agent 与 Sidecars、桌面端/IDE/浏览器、安全沙盒及 Python SDK。
cover: /img/antigravity/series-cover.webp
---

这是一个单独开的 **Google Antigravity（AGY）** 系列，和站里之前的 Claude Code 系列完全分开。

平时主力用 `agy` CLI，也会配合 Antigravity 2.0 桌面端、IDE 和 Python SDK。整个系列采用**单层 15 篇结构**，按 `antigravity.google/docs/` 官网手册的 5 大模块逐一对齐，每篇结合本机实测输出、配置写法和踩过的坑，尽量配上架构图、流程图或真实终端图，方便平时当中文手册随时翻查。

<!-- more -->

---

## 连载路线

15 篇拆成 5 个阶段：先打通上手、CLI、模型上下文与内置工作流命令，中间集中拆解 5 大定制化扩展，再往下展开多 Agent 自动化、多端与浏览器集成，最后落到权限沙盒和 Python SDK：

{% mermaid %}
flowchart TD
    S0["#0 系列目录（当前页）"] --> S1["#1 上手 AGY：四个入口与目录结构"]
    S1 --> S2["#2 agy CLI 日常工作流与高频命令"]
    S2 --> S3["#3 模型选择、Thinking Levels 与上下文管理"]
    S3 --> S4["#4 核心工作流命令：/plan /learn /goal /grill-me /boost"]

    subgraph CUSTOM["定制化与扩展体系"]
        S5["#5 Rules：AGENTS.md / GEMINI.md 与预算"]
        S6["#6 Skills：SKILL.md 渐进加载"]
        S7["#7 Hooks：hooks.json 拦截与改写"]
        S8["#8 MCP 与 MCP Apps"]
        S9["#9 Plugins 与团队配置共享"]
    end

    S4 --> S5
    S5 --> S6
    S6 --> S7
    S7 --> S8
    S8 --> S9

    subgraph AUTO["多 Agent 与后台自动化"]
        S10["#10 Subagents / Swarm / Python Workflows"]
        S11["#11 Sidecars 与 /schedule 定时任务"]
    end

    subgraph SURFACE["多端与浏览器"]
        S12["#12 Antigravity 2.0 与 Remote Control"]
        S13["#13 IDE、主流编辑器扩展与浏览器自动化"]
    end

    S9 --> S10
    S10 --> S11
    S1 --> S12
    S12 --> S13

    S11 --> S14["#14 权限引擎、终端沙盒与企业策略治理"]
    S13 --> S14
    S14 --> S15["#15 Python SDK 与 Claude Code 完整迁移对照"]
{% endmermaid %}

---

## 文章目录

### 一、上手与核心机制

| # | 文章 | 对齐官网模块与主要内容 | 状态 |
| :-: | :--- | :--- | :-: |
| 01 | [上手 Google Antigravity（AGY）：四个入口、目录结构与核心机制](/2026/11/28/antigravity/01-antigravity-overview-and-architecture/) | `overview` / `getting-started`：四个产品形态选型、`/plan` 工作流、目录结构、沙盒判定与 Claude Code 对照 | ✅ 已发布 |
| 02 | [`agy` CLI 日常工作流与高频命令](/2026/11/28/antigravity/02-agy-cli-daily-workflow/) | `cli/reference` / `cli/best-practices`：认证与 `settings.json`、`@`/`!`、模式与档位、`-p` 无头模式与 JSON Schema | ✅ 已发布 |
| 03 | [模型选择、Thinking Levels 与上下文 Token 管理](/2026/11/28/antigravity/03-models-thinking-and-context-budget/) | `models` / `learn/context-and-tokens`：`agy models`、思考深度档位、Orchestrator 多模型、`/context` 与 `/compact`、MCP 懒加载 | ✅ 已发布 |
| 04 | [核心工作流命令：`/plan`、`/learn`、`/goal`、`/grill-me` 与 `/boost`](/2026/11/28/antigravity/04-core-workflow-slash-commands/) | `commands/*` / `commands/learn`：高价值斜杠命令触发边界、`/learn` 自动沉淀规则与 Skill、长时任务与深度审查实战 | ✅ 已发布 |

### 二、定制化与扩展体系

| # | 文章 | 对齐官网模块与主要内容 | 状态 |
| :-: | :--- | :--- | :-: |
| 05 | [Rules：`AGENTS.md` / `GEMINI.md` 分层发现与上下文预算](/2026/11/28/antigravity/05-rules-agents-md-and-budget/) | `rules`：向上遍历到 Git 根、`.agents/rules/`、24 KB 单文件上限、20,000 Token 预算与降级机制、写法避坑 | ✅ 已发布 |
| 06 | [Skills：`SKILL.md` 渐进加载与自定义流程包](/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) | `skills`：渐进式披露原理、`SKILL.md` + `scripts/` + `references/` 目录规范、从零封装项目 Skill | ✅ 已发布 |
| 07 | [Hooks：用 `hooks.json` 做生命周期拦截与参数改写](/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/) | `hooks`：生命周期事件、`PreToolUse` 阻断与 `overwrite` 改写、`Stop` 钩子与 `continuationActive` 防死循环 | ✅ 已发布 |
| 08 | [MCP 与 MCP Apps：外部工具接入与 `ui://` 内嵌界面](/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) | `mcp` + MCP Apps：Stdio / Streamable HTTP、`mcp_config.json` 配置、工具懒加载与 `ui://` 交互式内嵌视图 | ✅ 已发布 |
| 09 | [Plugins 与团队共享：`plugin.json`、Marketplace 与配置继承](/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/) | `plugins` + `json_configs`：`plugin.json` 清单、`agy plugin install`、`skills.json`/`plugins.json` 继承过滤与外部导入 | ✅ 已发布 |

### 三、多 Agent 与后台自动化

| # | 文章 | 对齐官网模块与主要内容 | 状态 |
| :-: | :--- | :--- | :-: |
| 10 | [多 Agent 编排：Subagents、`/swarm` 与 Python Workflows](/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/) | `subagents` / `/swarm` / `run_workflow`：三种编排模式取舍、`inherit`/`branch`/`share` 工作区隔离、扇出脚本实战 | ✅ 已发布 |
| 11 | [Sidecars 与定时任务：`/schedule`、`/automation` 与 `sidecar.json`](/2026/11/28/antigravity/11-sidecars-schedule-and-automations/) | `sidecars` / `/schedule` / `/automation`：Cron 与一次性定时器、后台常驻服务配置与生命周期管理 | ✅ 已发布 |

### 四、多端界面与浏览器集成

| # | 文章 | 对齐官网模块与主要内容 | 状态 |
| :-: | :--- | :--- | :-: |
| 12 | [Antigravity 2.0 桌面端与 Remote Control 远程控制](/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) | Antigravity App + Remote Control：侧边栏与辅助面板、并行会话管理、移动端与浏览器远程接管本地会话 | ✅ 已发布 |
| 13 | [Antigravity IDE、主流编辑器扩展与浏览器自动化](/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) | `ide/*` / `ide/extensions` / `ide/browser`：Tab/Inline/Agent 三模态、VS Code/JetBrains/Zed/Xcode 扩展、内置浏览器与 Chrome DevTools MCP | ✅ 已发布 |

### 五、安全隔离与二次开发

| # | 文章 | 对齐官网模块与主要内容 | 状态 |
| :-: | :--- | :--- | :-: |
| 14 | [权限引擎、OS 终端沙盒与企业策略治理](/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/) | `permissions` / `sandbox` + Enterprise：`Deny > Ask > Allow` 规则树、Linux/macOS/Windows 沙盒、Gemini Enterprise 与 `admin_settings.json` | ✅ 已发布 |
| 15 | [Python SDK 二次开发与 Claude Code 完整迁移对照](/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) | Antigravity SDK + `getting-started` 迁移：`google-antigravity` 异步流式读取 `thoughts`/`tool_calls`、从 Claude Code 无痛迁移清单 | ✅ 已发布 |

---

## 怎么读比较省时间

- **刚装好 `agy`**：先看 `#1` → `#2` → `#3` → `#4`，日常交互、省 Token 和核心命令都能用顺。
- **想接进团队仓库**：重点看 `#5`（Rules）、`#6`（Skills）、`#7`（Hooks）、`#9`（Plugins 共享）和 `#14`（权限与沙盒）。
- **做前端 / 全栈自动化**：看 `#8`（MCP Apps）、`#10`（多 Agent）和 `#13`（浏览器自动化）。
- **从 Claude Code 转过来**：先翻 `#1` 的概念对照表，再重点看 `#5`、`#7`、`#9` 和 `#15` 迁移清单。

---

## 姊妹专栏 · 工程化实战

如果你想跳过基础概念，直接看 `agy` CLI 在多仓库隔离、SSH、重型 MCP 懒加载、Chrome 会话标签组与跨机备份里的真实脚本和踩坑复盘，可以继续阅读已完结的姊妹系列：

- 👉 [Google Antigravity（AGY）工程化实战 · 目录（共 6 篇）](/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 👉 [Google Antigravity（AGY）高频实战 FAQ：安装登录、/fork、Browser Extension 与多会话避坑](/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 👉 [Google Antigravity（AGY）vs Claude Code 实战选型与双工具协作指南](/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)

👉 第一篇：[上手 Google Antigravity（AGY）：四个入口、目录结构与核心机制](/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)

---

*更新记录：2026-11-28 开坑发布目录与 #1、#2；对齐 Antigravity 官网手册扩展为 15 篇单层路线，现已全部完结（#1~#15 全部已发布）。*
