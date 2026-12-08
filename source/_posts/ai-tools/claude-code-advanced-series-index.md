---
title: Claude Code 实战进阶 · 目录
date: 2026-04-07 10:00:00
updated: 2026-12-08 14:00:00
tags:
  - Claude Code
  - 工程化实战
categories:
  - AI 工具系列
series: claude-code-advanced
series_index: 0
sticky: 20
description: 真实项目实战、踩坑避坑、日常使用心法。适合已经上手 Claude Code、想进一步提高效率的开发者。
cover: /img/covers/claude-practice.webp
---

> 读完官方文档，然后呢？这个系列讲的是真实使用中的经验、踩坑和心法。

---

## 前置阅读

本系列假设你已经：

- 读完 [Claude Code 从入门到上手](/2026/03/12/ai-tools/claude-code-series-index/) 系列的核心篇
- 至少实际使用过 Claude Code 一周
- 了解 CLAUDE.md、Skills、Hooks 的基本概念

<!-- more -->

---

## 文章目录

### 踩坑与避坑

| # | 文章 | 简介 |
|---|------|------|
| 1 | [Claude Code 翻车现场：那些让我抓狂的时刻](/2026/04/07/ai-tools/claude-code-pitfalls-common-mistakes/) | 6 个真实翻车场景，每个都有原因分析和防范措施。 |
| 2 | [上下文爆了怎么办：Claude Code 长任务生存指南](/2026/04/07/ai-tools/claude-code-pitfalls-context-management/) | 上下文溢出的预警信号和 3 个应对策略。 |
| 3 | [写好 CLAUDE.md 的 7 个反模式](/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) | 哪些写法会让 CLAUDE.md 反而拖后腿，以及怎么改。 |

### 日常使用心法

| # | 文章 | 简介 |
|---|------|------|
| 4 | [怎么给 Claude Code 下指令：Prompt 技巧实战](/2026/04/07/ai-tools/claude-code-mindset-prompting/) | 4 个原则 + 6 个场景的 before/after 对比。 |
| 5 | [什么时候该信任 Claude Code，什么时候自己来](/2026/04/07/ai-tools/claude-code-mindset-trust/) | 红黄绿灯信任框架，帮你判断每个任务的放手程度。 |
| 6 | [Claude Code 日常 SOP：我的标准操作流程](/2026/04/07/ai-tools/claude-code-mindset-daily-sop/) | 从开始任务到完成提交的固定流程，直接拿来用。 |

### 真实项目实战

| # | 文章 | 简介 |
|---|------|------|
| 7 | [用 Claude Code 从零搭建一个 Go 后端项目](/2026/04/07/ai-tools/claude-code-real-project-go-backend/) | 完整的项目搭建过程：从 CLAUDE.md 到 API 端点上线。 |
| 8 | [Claude Code 写博客的完整工作流](/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/) | 30+ 篇文章、Skills、Hooks、自动部署——我是怎么管理这个博客的。 |
| 9 | [打造你的 Claude Code 状态栏](/2026/04/17/ai-tools/claude-code-custom-statusline/) | 自定义状态栏脚本，实时显示 Git 状态、上下文用量、Token 速度等信息，附完整代码解读。 |
| 10 | [用 Hooks 保卫你的 Claude Code 工作流](/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) | 四个真实 Hook 案例：Agent 拦截、自动格式化、截图验证、构建检查。 |

### 原理与架构延伸

| # | 文章 | 简介 |
|---|------|------|
| 11 | [一文搞懂 RAG：让 AI 拥有"记忆外挂"的技术原理](/2026/04/07/ai-tools/what-is-rag/) | 拆解 RAG 原理与 Contextual Retrieval，深入对比为什么 Claude Code 更偏向 `grep`/`glob` + 上下文工程而非传统向量 RAG。 |

### 高频速查与跨工具架构

| 专题 | 文章 | 简介 |
|---|------|------|
| FAQ | [Claude Code 高频故障排查 FAQ：认证、MCP、Hooks 与上下文速查](/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/) | 按“症状 → 一句话结论 → 排查命令”覆盖 6 大高频报错，30 秒定位止血。 |
| 跨工具 | [一套规范驱动双工具：AGENTS.md、Skills 与 MCP 跨工具复用架构](/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) | 用单源真相（SSOT）架构让同一份规则、Skills、双协议 Hooks 与 MCP 同时驱动 Claude Code 与 Antigravity。 |
| 选型 | [Google Antigravity（AGY）vs Claude Code 实战选型与双工具协作指南](/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) | 8 维对比、决策树与 3 套双工具协同高收益打法。 |

---

*最后更新：2026-12-08*
