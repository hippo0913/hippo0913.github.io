---
title: Google Antigravity（AGY）深度实战指南 · 系列总览
date: 2026-11-28 16:00:00
updated: 2026-11-28 16:00:00
tags:
  - Antigravity
  - Gemini
categories:
  - Antigravity 实战
series: antigravity
series_index: 0
description: 从零系统掌握 Google Antigravity（AGY）：以 agy CLI 为主线，覆盖 2.0 桌面端、IDE、Python SDK、定制化六件套与多 Agent 编排，附架构图、流程图与实测截图。
cover: /img/antigravity/series-cover.jpg
---

{% note info flat %}
这是一个**完全独立的 Gemini / Google Antigravity（AGY）技术连载系列**。建议收藏本页作为学习导航，每发布新篇都会第一时间更新目录链接。
{% endnote %}

---

## 为什么单独开一个 Antigravity（AGY）系列？

过去一年，AI 辅助编程已经从「行内代码补全」全面演进到 **Agentic Engineering（代理式工程）**——AI 不再只是被动回答问题的聊天框，而是能自主读代码、定方案、跑命令、看报错、修 Bug、写测试，甚至拉起多 Agent 协作完成整块工程任务的“开发搭档”。

**Google Antigravity（简称 AGY）** 是 Google 围绕 Gemini 能力打造的 AI-First 开发平台。它和市面上很多单一形态的终端工具不同，底层用同一套 **Agent Harness（代理执行内核与配置规范）**，同时驱动了四条完整产品线：

- **Antigravity CLI（`agy`）**：轻量、极速、可脚本化的终端主力工具；
- **Antigravity 2.0**：面向多项目并行调度与可视化监控的独立桌面应用；
- **Antigravity IDE**：内置 Tab 预测、内联编辑与 Agent 模式的 AI-First 编辑器；
- **Antigravity Python SDK**：可嵌入自动化流水线与测试框架的编程式编排接口。

更重要的是，Antigravity 在**定制化工程体系**（`AGENTS.md`/`GEMINI.md` 分层规则、渐进式 Skills、6 大生命周期 Hooks、MCP、Plugins 打包与团队 VCS 共享）和**操作系统级安全沙盒**（Linux Namespace / macOS Seatbelt + `Deny > Ask > Allow` 权限引擎）上有一套非常清晰、自成一派的架构设计。

因此，我决定单独开辟这个系列，用**架构图 + Mermaid 流程图 + 真实 CLI 输出截图 + 可直接落地的配置示例**，把 Antigravity 从底层心智到高阶实战讲透。

<!-- more -->

---

## 这个系列适合谁？

| 读者画像 | 推荐阅读方式 | 预期收获 |
| :--- | :--- | :--- |
| **第一次接触 Antigravity（AGY）的开发者** | 按顺序从 `#1` → `#2` → `#3` 稳步推进 | 建立完整平台认知，10 分钟跑通日常开发闭环 |
| **已经在用 `agy` 但停留在“当聊天框用”** | 重点精读 `#3`～`#8`（定制化 + 沙盒 + 多 Agent） | 把团队规范固化到 Rules/Skills/Hooks，效率成倍提升 |
| **Claude Code 老用户想平滑体验/迁移 AGY** | 从 `#1`（含概念对照表）切入，直奔 `#5`/`#6`/`#10` | 快速理清 `.agents/` vs `.claude/` 差异，甚至直接兼容复用插件 |
| **技术负责人 / 工程效能团队** | 重点看 `#6`、`#7`、`#8`、`#10` | 掌握团队级配置分发、安全沙盒治理与 Python SDK 自动化编排 |

---

## 学习路线图

整个系列共规划 **10 篇深度文章**，以 `agy` CLI 为核心主线，逐步向定制化工程、安全沙盒、多 Agent 编排以及全平台生态展开：

{% mermaid %}
flowchart TD
    S0["#0 系列总览索引（当前页）"] --> S1["#1 架构全景、四大形态与核心心智"]
    S1 --> S2["#2 agy CLI 实战入门与日常 SOP"]

    subgraph CUSTOM["核心定制化六件套"]
        S3["#3 Rules 与上下文预算管理"]
        S4["#4 Skills 渐进式能力扩展"]
        S5["#5 Hooks 生命周期守卫"]
        S6["#6 MCP 与 Plugins 团队共享"]
    end

    S2 --> S3
    S2 --> S4
    S2 --> S5
    S3 --> S6
    S4 --> S6
    S5 --> S6

    S6 --> S7["#7 Terminal Sandbox 与权限安全边界"]
    S7 --> S8["#8 多 Agent: Subagents / Swarm / Workflows"]

    S1 --> S9["#9 超越终端: Antigravity 2.0 / IDE / Sidecars"]
    S8 --> S10["#10 Python SDK 与 Claude Code 迁移手册"]
    S9 --> S10
{% endmermaid %}

---

## 四大形态速览

在正式进入正文前，先用一张表对 Antigravity 的四个入口建立直觉：

| 产品形态 | 核心定位 | 典型使用场景 | 配置/安装入口 |
| :--- | :--- | :--- | :--- |
| **`agy` CLI**（本系列主线） | 终端内极速交互与自动化 | 日常编码、`/plan` 方案评审、`/diff` 审查、`-p` CI 脚本 | `~/.gemini/antigravity-cli/settings.json` |
| **Antigravity 2.0** | 独立桌面端 Agent 调度台 | 同时盯多个仓库、Auxiliary Pane 查看 Subagents/Artifacts、定时任务 | 桌面端 Settings 面板 |
| **Antigravity IDE** | AI-First 独立编辑器 | 边写边补全（Tab/Supercomplete）、`Cmd+I` 局部重构、行内 Diff | 自动发现 `.agents/` |
| **Python SDK** | 编程式 Agent 编排库 | 批量代码审查、自动化评测、流式拦截思考与工具调用 | `pip install google-antigravity` |

---

## 完整连载目录（共 10 篇）

| # | 文章 | 核心内容与视觉看点 | 状态 |
| :-: | :--- | :--- | :-: |
| 01 | [初识 Google Antigravity（AGY）：架构全景、四大形态与核心心智](/2026/11/28/antigravity/01-antigravity-overview-and-architecture/) | 四层架构全景图、四大形态对比、Reason-and-Act 闭环流程图、定制化选型决策树、`agy` CLI 实测截图与 Claude Code 概念对照表 | ✅ 已发布 |
| 02 | `agy` CLI 实战入门：配置体系、斜杠命令与日常开发 SOP | 安装认证、`settings.json`、`@` / `!` / `/plan` / `/diff` / `/compact` / `/rewind` / `/fork`、`--mode` 与 `--effort` 参数实战 | 🚧 计划中 |
| 03 | Rules 工程化：用 `AGENTS.md` 与 `GEMINI.md` 构建可靠项目记忆 | 目录层级向上发现流程图、24 KB 单文件上限与 20,000 Token 规则预算降级机制、团队编写模板与反模式 | 🚧 计划中 |
| 04 | Skills 渐进式能力扩展：把团队 SOP 封装成按需技能包 | Progressive Disclosure 加载时序图、`SKILL.md` + `scripts/` + `references/` 目录规范、从零构建实战 Skill | 🚧 计划中 |
| 05 | Hooks 生命周期全解：用 `hooks.json` 打造确定性守卫 | 6 大事件时序图、`PreToolUse` 拦截与参数 `overwrite`、`Stop` 钩子与 `continuationActive` 防死循环实战 | 🚧 计划中 |
| 06 | MCP 与 Plugins 生态：外部工具集成与团队 VCS 共享 | Stdio vs Streamable HTTP、`plugin.json` 打包规范、`skills.json`/`plugins.json` 继承机制、兼容导入 Claude/Gemini 扩展 | 🚧 计划中 |
| 07 | 安全边界实战：Terminal Sandbox 与权限规则引擎 | `Deny > Ask > Allow` 判定树、Linux Namespace / macOS Seatbelt 沙盒原理、四大预设模式与项目级覆写 | 🚧 计划中 |
| 08 | 多 Agent 编排实战：Subagents、`/swarm` 协作与 Dynamic Workflows | 三种多 Agent 范式选型决策树、`inherit`/`branch`/`share` 工作区隔离、`/swarm` 留言板协作、Python `run_workflow` | 🚧 计划中 |
| 09 | 超越终端：Antigravity 2.0 桌面端、IDE 模态与 Sidecars 自动化 | 桌面端 Auxiliary Pane、IDE 三大交互模态、Scheduled Tasks & Sidecars 定时巡检自动化 | 🚧 计划中 |
| 10 | 编程化编排与迁移指南：`google-antigravity` SDK + Claude Code 迁移手册 | Python SDK 异步流式消费 `thoughts` 与 `tool_calls`、Claude Code → Antigravity 配置与工作流完整迁移清单 | 🚧 计划中 |

---

## 本系列的写作约定

为了让每一篇文章都真正耐读、能直接抄作业，本系列坚持四条标准：

1. **有图必画**：复杂架构用定制信息图，执行路径与决策树用原生 Mermaid 图（支持点击新标签放大、缩放拖拽与暗黑模式适配）；
2. **命令必实测**：涉及 `agy` CLI 的命令参数、子命令与输出，全部基于本地真实环境验证并附高清终端截图；
3. **术语必解释**：首次出现的核心工程术语都会给出一句话直白解释，不堆砌黑话；
4. **独立且开放**：知识体系完全围绕 Google Antigravity 原生架构展开，同时为有其他 AI 编码工具经验的读者留好迁移路标。

---

## 开始阅读

👉 直接进入第一篇：[初识 Google Antigravity（AGY）：架构全景、四大形态与核心心智](/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)

---

*更新日志：*
- *2026-11-28：系列正式启动，发布系列总览页与第 1 篇架构全景文章。*
