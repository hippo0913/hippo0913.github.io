---
title: Claude Code 从入门到上手 · 目录
date: 2026-03-12 19:48:00
updated: 2026-04-07 10:00:00
tags:
  - Claude Code
  - 工作流与入门
categories: [AI 工具系列]
series: claude-code
series_index: 0
sticky: 10
description: 这个系列记录我使用 Claude Code 搭建个人博客过程中的实践心得，包含官方文档精读和真实踩坑经验。适合想用 AI 提效的开发者阅读。
cover: /img/covers/claude-core.webp
---

> 📌 本系列已完结，共收录 32 篇（1 篇核心总结 + 4 篇实战专题 + 27 篇官方文档精读）。

---

## 为什么写这个系列

我在搭建个人博客（Hexo + Butterfly 主题）的过程中，深度使用了 Claude Code 来辅助开发。

从最初的"比代码补全聪明一点的工具"，到后来让它：
- 读懂整个项目结构和逻辑
- 自己写脚本、执行命令、看结果
- 出错了自己调试、自己修复
- 在多个任务之间传递上下文、相互协作

这个过程里，我踩过不少坑，也总结出了一套行之有效的方法论。

**这个系列就是我这些实践的记录。**

<!-- more -->

---

## 这个系列适合谁

| 你 | 适合程度 |
|----|----------|
| 正在用或打算用 Claude Code | ⭐⭐⭐⭐⭐ 强烈推荐 |
| 用过但觉得"也就那样" | ⭐⭐⭐⭐ 建议重读 |
| 对 AI 辅助编程感兴趣 | ⭐⭐⭐⭐ 可以看看 |
| 完全新手，还没开始用 | ⭐⭐⭐⭐⭐ 从第一篇开始 |

---

## 文章目录

本系列已完结，完整文章目录如下：

### 核心篇

| # | 文章 | 简介 |
|---|------|------|
| 1 | [如何用好 Claude Code：我的最优实践总结](/2026/03/12/ai-tools/claude-code-best-practice/) | 结合官方最佳实践和真实踩坑经验，整理出的 Claude Code 使用方法。涵盖心智模型、六大工具的本质与决策树、完整项目结构和 SOP。 |

### 实战系列

| # | 文章 | 简介 |
|---|------|------|
| 29 | [Claude Code CLI 实战速查手册](/2026/04/03/ai-tools/claude-code-cli-cheatsheet/) | 按 8 大场景组织的 CLI 命令速查，日常开发、脚本自动化、CI/CD 直接抄命令。 |
| 30 | [Claude Code Hooks 实战：任务完成自动通知](/2026/03/25/ai-tools/claude-code-hooks-practice/) | 用 Hooks 实现任务完成后的桌面通知和飞书通知。 |
| 31 | [Claude Code Subagent 实战：并行重写 20 篇博客](/2026/03/25/ai-tools/claude-code-subagent-practice/) | 并行重写 20 篇博客文章的实践经验。 |
| 32 | [Claude Code 的超能力引擎：深入理解 Agent Harness](/2026/03/31/ai-tools/claude-code-harness-engineering/) | 深入理解 Agent Harness 架构。 |

### 官方文档精读系列

| # | 文章 | 简介 |
|---|------|------|
| 2 | [Claude Code 概述](/2026/03/29/ai-tools/official-docs/claude-overview/) | 了解 Claude Code 的定位、核心功能和多平台使用方式。 |
| 3 | [快速开始](/2026/03/28/ai-tools/official-docs/claude-quickstart/) | 从零开始安装配置，跑通第一个任务。 |
| 4 | [设置 Claude Code](/2026/03/27/ai-tools/official-docs/claude-setup/) | 配置文件、模型选择、MCP 服务器等核心配置项。 |
| 5 | [Claude Code 如何工作](/2026/03/25/ai-tools/official-docs/how-claude-code-works/) | 理解 Claude Code 的底层工作原理。 |
| 6 | [Claude Code 最佳实践](/2026/03/24/ai-tools/official-docs/best-practices/) | 官方推荐的最佳实践和使用技巧。 |
| 7 | [常见工作流程](/2026/03/25/ai-tools/official-docs/common-workflows/) | 典型使用场景和工作流程示例。 |
| 8 | [Claude 如何记住你的项目](/2026/03/22/ai-tools/official-docs/memory/) | 项目记忆、CLAUDE.md 和上下文管理。 |
| 9 | [使用 skills 扩展 Claude](/2026/03/21/ai-tools/official-docs/skills/) | 创建和使用 Skills 扩展 Claude 的能力。 |
| 10 | [Hooks 参考](/2026/03/27/ai-tools/official-docs/hooks/) | Hooks 配置和安全性拦截。 |
| 11 | [创建自定义 subagents](/2026/03/19/ai-tools/official-docs/sub-agents/) | 如何创建和使用自定义子代理。 |
| 12 | [通过 MCP 将 Claude Code 连接到工具](/2026/03/18/ai-tools/official-docs/mcp/) | MCP 服务器配置和外部服务集成。 |
| 13 | [Claude Code 设置](/2026/03/17/ai-tools/official-docs/settings/) | 完整设置选项参考。 |
| 14 | [Desktop 快速开始](/2026/03/15/ai-tools/official-docs/desktop-quickstart/) | Desktop 应用安装与快速上手。 |
| 15 | [在 VS Code 中使用 Claude Code](/2026/03/14/ai-tools/official-docs/vs-code/) | VS Code 集成使用教程。 |
| 16 | [在 Chrome 中使用 Claude Code（测试版）](/2026/03/25/ai-tools/official-docs/browser-control/) | Chrome 扩展使用指南。 |
| 17 | [JetBrains IDEs](/2026/03/12/ai-tools/official-docs/jetbrains/) | JetBrains 全家桶集成。 |
| 18 | [Claude Code 网页版](/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/) | 浏览器版本使用指南。 |
| 19 | [使用远程控制从任何设备继续本地会话](/2026/03/10/ai-tools/official-docs/remote-control/) | 远程控制功能配置。 |
| 20 | [Claude Code GitHub Actions](/2026/03/09/ai-tools/official-docs/github-actions/) | GitHub Actions 集成。 |
| 21 | [Claude Code GitLab CI/CD](/2026/03/08/ai-tools/official-docs/gitlab-ci-cd/) | GitLab CI/CD 集成。 |
| 22 | [Slack 中的 Claude Code](/2026/03/07/ai-tools/official-docs/slack/) | Slack 集成使用。 |
| 23 | [企业部署概述](/2026/03/06/ai-tools/official-docs/third-party-integrations/) | 企业级部署方案。 |
| 24 | [故障排除](/2026/03/05/ai-tools/official-docs/troubleshooting/) | 常见问题和解决方案。 |
| 25 | [CLI 参考](/2026/03/04/ai-tools/official-docs/cli-reference/) | 命令行完整参考。 |
| 26 | [扩展 Claude Code](/2026/03/03/ai-tools/official-docs/features-overview/) | 功能扩展概览。 |
| 27 | [法律和合规](/2026/03/02/ai-tools/official-docs/legal-and-compliance/) | 法律条款和合规说明。 |
| 28 | [Scheduled Tasks - 按计划运行提示词](/2026/03/27/ai-tools/official-docs/scheduled-tasks/) | `/loop` 循环执行、一次性提醒与 cron 调度。 |

---

## 进阶阅读

如果你已经读完了本系列，推荐继续阅读：

👉 [Claude Code 实战进阶](/2026/04/07/ai-tools/claude-code-advanced-series-index/) — 真实项目实战、踩坑避坑、日常使用心法。适合已经上手 Claude Code、想进一步提高效率的开发者。

👉 [Google Antigravity（AGY）vs Claude Code 实战选型与双工具协作指南](/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) — 如果你同时在评估 Google Antigravity（AGY），这篇拆解了两者的 8 维度工程差异与单仓库零冲突共存方案。

---

*最后更新：2026-04-07*
