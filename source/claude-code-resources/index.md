---
title: AI 工具学习资源导航
date: 2026-03-25 09:52:47
updated: 2026-11-30 14:00:00
type: "claude-code-resources"
description: 精选 Google Antigravity（AGY）与 Claude Code 官方文档、CLI/SDK、中文教程与工程化实战资源，按工具与学习阶段整理。
cover: /img/covers/claude-integrations.webp
---

> 📌 本页面收录 **Google Antigravity（AGY）** 与 **Claude Code** 的一手官方文档、本站完整专栏与高质量社区资料，持续维护。

---

## 本站四大完结专栏

| 专栏 | 篇数 | 适合人群 |
| --- | :-: | --- |
| [Google Antigravity（AGY）实战笔记](/2026/11/28/antigravity/antigravity-series-index/) | 15 篇 | 想系统掌握 `agy` CLI、Rules/Skills/Hooks/MCP/Plugins、多 Agent 与 Python SDK 的开发者 |
| [Google Antigravity（AGY）工程化实战](/2026/11/28/antigravity/antigravity-advanced-series-index/) | 5 篇 | 已用上 `agy`，想落地多仓库隔离、MCP 懒加载、Chrome 会话护栏与跨机一键备份的工程师 |
| [Claude Code 从入门到上手](/2026/03/12/ai-tools/claude-code-series-index/) | 32 篇 | 想结合官方文档精读快速上手 Claude Code 全家桶功能的开发者 |
| [Claude Code 实战进阶](/2026/04/07/ai-tools/claude-code-advanced-series-index/) | 10 篇 | 想看真实项目踩坑、上下文生存指南、自定义状态栏与 Hooks 守卫工作流的实战派 |

---

## Google Antigravity（AGY）资源

### 官方文档与核心入口

| 资源 | 说明 |
| --- | --- |
| [Antigravity 官方文档首页](https://antigravity.google/docs) | 覆盖 CLI、IDE、Antigravity 2.0 桌面端、Remote Control 与企业治理的一手文档 |
| [Antigravity LLM 索引（llms.txt）](https://antigravity.google/llms.txt) | 完整文档站点地图，方便直接检索或喂给 Agent 查阅最新特性 |
| [MCP（Model Context Protocol）官方规范](https://modelcontextprotocol.io/) | 理解 Stdio / Streamable HTTP 与 MCP Apps（`ui://`）协议标准的权威参考 |
| [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp) | 配合 Antigravity 实现浏览器调试、截图验收与性能追踪的官方 MCP Server |

### 按主题速查（本站对应精读）

| 主题 | 推荐入口 |
| --- | --- |
| **CLI 与日常效率** | [#01 架构与入口](/2026/11/28/antigravity/01-antigravity-overview-and-architecture/) → [#02 CLI 工作流](/2026/11/28/antigravity/02-agy-cli-daily-workflow/) → [#04 核心命令](/2026/11/28/antigravity/04-core-workflow-slash-commands/) |
| **定制化扩展体系** | [#05 Rules](/2026/11/28/antigravity/05-rules-agents-md-and-budget/) → [#06 Skills](/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) → [#07 Hooks](/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/) → [#08 MCP](/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) → [#09 Plugins](/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/) |
| **多 Agent 与自动化** | [#10 Subagents / Swarm / Workflows](/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/) → [#11 Sidecars 与定时任务](/2026/11/28/antigravity/11-sidecars-schedule-and-automations/) |
| **安全治理与二次开发** | [#14 权限引擎与终端沙盒](/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/) → [#15 Python SDK 与迁移对照](/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) |

---

## Claude Code 资源

### 官方资源

| 资源 | 说明 |
| --- | --- |
| [Anthropic 官方培训中心](https://anthropic.skilljar.com/) | Anthropic 官方提供的系统化培训课程 |
| [Claude Code 官方文档](https://docs.anthropic.com/en/docs/claude-code) | 最权威的一手资料，功能更新第一时间发布 |

### 中文教程与仓库

| 资源 | 说明 |
| --- | --- |
| [最全面的 Claude Code 中文教程](https://github.com/xianyu110/claudecode-tutorial) | 212+ 篇文章，25 个结构化章节，从零基础到企业级应用 |
| [Claude Code 超详细完整指南（2026最新版）](https://zhuanlan.zhihu.com/p/1971872808159141982) | 知乎专栏，包含视频教程、MCP 配置详解 |
| [菜鸟教程 - Claude Code 教程](https://www.runoob.com/claude-code/claude-code-tutorial.html) | 适合新手入门，步骤清晰 |
| [2026 安装到 API 配置一站式攻略](https://poloapi.com/poloapi-blog/Latest-2026-Tutorial-Claude-Code) | 国内 API 配置优化，中文交互增强 |
| [Claude Code 2026 保姆级安装指南](https://cloud.tencent.com/developer/article/2626713) | 腾讯云社区，覆盖多平台安装 |
| [claude-code-chinese/claude-code-guide](https://github.com/claude-code-chinese/claude-code-guide) | 面向国内用户的中文指南 |
| [shareAI-lab/learn-claude-code](https://github.com/shareAI-lab/learn-claude-code) | Agent Harness 工程架构深度讲解 |
| [linjh1118/claude-code-tutorial](https://github.com/linjh1118/claude-code-tutorial) | 两周掌握计划，涵盖高级特性 |
| [博客园 - Claude Code 实践分享](https://www.cnblogs.com/knqiufan/p/19449849) | 实战经验总结 |
| [10 个让您生产力翻倍的技巧（2026版）](https://vibecodecheap.com/zh/blog/10-claude-code-tips-productivity-2026) | Anthropic 工程师的高级技巧 |

### 视频与英文资料

| 资源 | 说明 |
| --- | --- |
| [B站：从入门到精通（2026最新版）](https://www.bilibili.com/video/BV1aWqZBkEYR/) | 中文视频，涵盖安装、命令、会话管理等 |
| [YouTube：Full Tutorial 2025](https://www.youtube.com/watch?v=P-5bWpUbO60) | 英文完整教程，包含实战项目 |
| [YouTube：5 Useful Tips](https://www.youtube.com/watch?v=ISk-rcDJYso) | Jon Meyers 分享的实用技巧 |
| [20 Tips in 35 Minutes](https://creatoreconomy.so/p/20-tips-to-master-claude-code-in-35-min-build-an-app) | 35 分钟掌握 20 个技巧并构建应用 |
| [DataCamp: Claude Code Best Practices](https://www.datacamp.com/tutorial/claude-code-best-practices) | 生产团队的最佳实践总结 |
| [eesel AI: 7 Best Practices](https://www.eesel.ai/blog/claude-code-best-practices) | 实用技巧，包括 CLAUDE.md 配置 |
| [GitHub Pages: Best Practices Guide](https://rosmur.github.io/claudecode-best-practices/) | 精炼的最佳实践汇总 |
| [Medium: Mastering the Vibe](https://dinanjana.medium.com/mastering-the-vibe-claude-code-best-practices-that-actually-work-823371daf64c) | 规划优先的工作方式 |
| [Reddit: Anthropic's Guide to Best Practices](https://www.reddit.com/r/ClaudeAI/comments/1k5slll/anthropics_guide_to_claude_code_best_practices/) | 社区讨论 repo 结构设计 |
| [Medium: Top Tips from First 20 Hours](https://waleedk.medium.com/claude-code-top-tips-lessons-from-the-first-20-hours-246032b943b4) | 20 小时实战经验总结 |

---

## 贡献资源

发现好用的 Antigravity 或 Claude Code 学习资料？欢迎在 [GitHub 仓库](https://github.com/hippo0913/hippo0913.github.io) 提交 Issue 或 PR 一起补充。

---

*最后更新：2026-11-30*
