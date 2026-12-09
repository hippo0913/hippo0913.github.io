---
title: Google Antigravity（AGY）工程化实战 · 目录
date: 2026-11-28 17:20:00
updated: 2026-12-09 13:30:00
tags:
  - Antigravity
  - Gemini
  - 工程化实战
categories:
  - Antigravity 实战
series: antigravity-advanced
series_index: 0
sticky: 40
description: Google Antigravity（AGY）工程化实战目录：覆盖 agyr 会话隔离、六色状态通知、MCP 懒加载、Chrome 护栏、物理桌面互斥锁、极速质量门禁与三插件按需启停。
cover: /img/antigravity/adv-series-cover.webp
---

另一个系列 [Google Antigravity（AGY）实战笔记](/2026/11/28/antigravity/antigravity-series-index/) 讲的是官方功能和基础用法。但真正把 `agy` CLI 放进日常多仓库、SSH 远程开发、多终端分屏的环境里跑上几周，默认配置很快就会露出一堆顺手与否的小毛刺：

- SSH 连开发机每次都要重新走 OOB 登录；
- 多个仓库来回切，一不小心恢复了隔壁目录的会话；
- 配了 Chrome DevTools 和 Jira MCP 后，每次开会话后台就自动弹浏览器、拉 Docker 容器；
- 开着三四个 Terminator 分屏跑任务，切去浏览器查资料，根本不知道哪个窗口已经卡在 `ask_question` 等人拍板；
- 同一个仓库里同事分别用 Cursor、Codex、Claude Code 和 AGY，配置怎么隔离开、又能复用同一套底层防线脚本。

这个 `antigravity-advanced` 系列不讲说明书，专门记录我本机和真实项目里为了解决这些问题写下来的脚本、配置、取舍和踩过的坑。

<!-- more -->

---

## 配套开源套件

如果你不想从各篇文章里逐段复制脚本，本系列 #1、#2、#5 中的核心工具（`agyr` 启动器、目录级会话选择器、Chrome MCP 懒加载与双向护栏代理、物理桌面输入互斥锁、六色终端状态灯）已经打包成零第三方依赖的开源仓库 **[`hippo0913/agy-multi-session-kit`](https://github.com/hippo0913/agy-multi-session-kit)**（MIT 协议，纯 Python 3 标准库 + Zsh/Bash，含一键软链安装与自测脚本）：

```bash
git clone https://github.com/hippo0913/agy-multi-session-kit.git
cd agy-multi-session-kit
./install.sh --dry-run   # 先预览所有软链路径，绝不覆盖已有配置
./install.sh
```

---

## 连载路线

按问题域拆成 6 篇专题实战，每篇都附脱敏后的可运行脚本与踩坑复盘：

{% mermaid %}
flowchart LR
    P1["#1 启动器与五色通知<br/>agyr / agy-pick"] --> P2["#2 MCP 懒加载与标签组<br/>stdio proxy / MV3"]
    P2 --> P3["#3 隔离、双协议与只读插件<br/>AST Hook / K3s MCP"]
    P3 --> P4["#4 备份、跨平台与初始化<br/>sync.py / init.sh"]
    P4 --> P5["#5 多会话 Chrome 隔离<br/>targetId / 互斥锁 / 🟠"]
    P5 --> P6["#6 极速门禁与三插件拆分<br/>Stop Hook / strip_keys"]
{% endmermaid %}

---

## 文章目录

| # | 文章 | 解决的具体问题 | 状态 |
| :-: | :--- | :--- | :-: |
| 01 | [改造 `agy` 启动体验：`agyr` 启动器、目录级会话隔离与终端五色通知](/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/) | SSH 复用本机 Keyring、防跨仓库误开会话、免硬编码自动派生 Project、`systemd` 托管远程控制、五色标题栏与失焦桌面提醒、`agy-powerline` 双行状态栏 | ✅ 已发布 |
| 02 | [MCP 懒加载代理与 Chrome 会话标签组：按需拉起浏览器、容器与标签归组实战](/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) | 解决“每开会话就弹 Chrome / 起 Jira 容器”的资源浪费；调 `GetConversation` + 自写 MV3 扩展按 AGY 会话标题自动归组标签页 | ✅ 已发布 |
| 03 | [项目级 `.agent/` 隔离、双协议 Hooks 与只读 DB/Redis 插件实战](/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) | 多工具目录解耦、静态 AST/heredoc 防逃逸拦截、`--protocol agy` 复用仓库统一脚本、K3s 本地只读 PG/Redis 插件凭据脱敏 | ✅ 已发布 |
| 04 | [本机 AGY 环境备份、跨平台改造与新机一键初始化实战](/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/) | 从 1.4 GB 目录筛出 1.1 MB 白名单备份、`__HOME__`/`__NODE__` 与 `strip_keys` 多机合并、防泄密门禁、跨 macOS/Windows 脚本改造、Chrome 扩展固定 ID 与 `init.sh` 一键初始化 | ✅ 已发布 |
| 05 | [多会话并行控 Chrome 不打架：标签归属隔离、桌面输入互斥与第六色状态灯实战](/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) | 避开局部 `pageId` 陷阱，基于 CDP `targetId` + 文件锁实现双向代理标签归属硬拦截与防抢焦点；词法级识别物理键鼠租约互斥锁；新增带 15s 防闪烁保持窗的 `🟠` 第六色状态灯 | ✅ 已发布 |
| 06 | [从单机配置到跨机工程化：项目级极速门禁、三插件拆分与按需启停实战](/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) | `<1s` 增量 `Stop` 门禁 + `transcriptPath` 根治死循环与只读误拦；探针摸清 MCP 命名空间后拆分三套原生插件；`strip_keys` 实现云主机持久化 `disable`；`agy-usage` 与只读 Sidecar 实测评估与克制取舍 | ✅ 已发布 |

---

## 前置阅读

如果你刚接触 `agy` CLI，建议先看主线前两篇：
- [上手 Google Antigravity（AGY）：四个入口、目录结构与核心机制](/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)
- [`agy` CLI 日常工作流与高频命令](/2026/11/28/antigravity/02-agy-cli-daily-workflow/)

👉 实战第 1 篇：[改造 `agy` 启动体验：`agyr` 启动器、目录级会话隔离与终端五色通知](/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)

---

*更新记录：2026-12-09 补充配套开源仓库 `hippo0913/agy-multi-session-kit` 一键安装入口；2026-12-01 补充工程化实战 #6（项目级极速质量门禁、三插件架构拆分、跨机按需启停与后台组件克制评估）；2026-11-30 补充工程化实战 #5（多会话并行控 Chrome 标签归属隔离、物理桌面输入互斥与第六色状态灯）；2026-11-28 完成目录与前 4 篇连载（#1 启动器与通知、#2 MCP 懒加载与标签组、#3 项目级防线与只读插件、#4 本机备份与跨平台初始化）。*
