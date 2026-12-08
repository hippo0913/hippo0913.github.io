---
title: Claude Code 實戰進階 · 目錄
date: 2026-04-07 10:00:00
updated: 2026-12-08 14:00:00
tags:
  - Claude Code
  - 工程化實戰
categories:
  - AI 工具系列
series: claude-code-advanced
series_index: 0
sticky: 20
description: 真實專案實戰、踩坑避坑、日常使用心法。適合已經上手 Claude Code、想進一步提升效率的開發者。
cover: /img/covers/claude-practice.webp
---

> 讀完官方文件，然後呢？這個系列談的是真實使用中的經驗、踩坑與心法。

---

## 前置閱讀

本系列假設你已經：

- 讀完 [Claude Code 從入門到上手](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/) 系列的核心篇
- 至少實際使用過 Claude Code 一週
- 了解 CLAUDE.md、Skills、Hooks 的基本概念

<!-- more -->

---

## 文章目錄

### 踩坑與避坑

| # | 文章 | 簡介 |
|---|------|------|
| 1 | [Claude Code 翻車現場：那些讓我抓狂的時刻](/zh-tw/2026/04/07/ai-tools/claude-code-pitfalls-common-mistakes/) | 6 個真實翻車情境，每個都有原因分析與防範措施。 |
| 2 | [上下文爆了怎麼辦：Claude Code 長任務生存指南](/zh-tw/2026/04/07/ai-tools/claude-code-pitfalls-context-management/) | 上下文溢位的預警訊號與 3 個因應策略。 |
| 3 | [寫好 CLAUDE.md 的 7 個反模式](/zh-tw/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) | 哪些寫法會讓 CLAUDE.md 反而拖後腿，以及怎麼改。 |

### 日常使用心法

| # | 文章 | 簡介 |
|---|------|------|
| 4 | [怎麼給 Claude Code 下指令：Prompt 技巧實戰](/zh-tw/2026/04/07/ai-tools/claude-code-mindset-prompting/) | 4 個原則 + 6 個情境的 before/after 對照。 |
| 5 | [什麼時候該信任 Claude Code，什麼時候自己來](/zh-tw/2026/04/07/ai-tools/claude-code-mindset-trust/) | 紅黃綠燈信任框架，幫你判斷每個任務的放手程度。 |
| 6 | [Claude Code 日常 SOP：我的標準作業流程](/zh-tw/2026/04/07/ai-tools/claude-code-mindset-daily-sop/) | 從開始任務到完成提交的固定流程，直接拿來用。 |

### 真實專案實戰

| # | 文章 | 簡介 |
|---|------|------|
| 7 | [用 Claude Code 從零建置一個 Go 後端專案](/zh-tw/2026/04/07/ai-tools/claude-code-real-project-go-backend/) | 完整的專案建置過程：從 CLAUDE.md 到 API 端點上線。 |
| 8 | [Claude Code 寫部落格的完整工作流](/zh-tw/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/) | 30+ 篇文章、Skills、Hooks、自動部署——我是怎麼管理這個部落格的。 |
| 9 | [打造你的 Claude Code 狀態列](/zh-tw/2026/04/17/ai-tools/claude-code-custom-statusline/) | 自訂狀態列腳本，即時顯示 Git 狀態、上下文用量、Token 速度等資訊，附完整程式碼解讀。 |
| 10 | [用 Hooks 守護你的 Claude Code 工作流](/zh-tw/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) | 四個真實 Hook 案例：Agent 攔截、自動格式化、截圖驗證、建置檢查。 |

### 原理與架構延伸

| # | 文章 | 簡介 |
|---|------|------|
| 11 | [一文搞懂 RAG：讓 AI 擁有「記憶外掛」的技術原理](/zh-tw/2026/04/07/ai-tools/what-is-rag/) | 拆解 RAG 原理與 Contextual Retrieval，深入對比為什麼 Claude Code 更偏向 `grep`/`glob` + 上下文工程而非傳統向量 RAG。 |

### 高頻速查與跨工具架構

| 主題 | 文章 | 簡介 |
|---|------|------|
| FAQ | [Claude Code 高頻故障排除 FAQ：認證、MCP、Hooks 與上下文速查](/zh-tw/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/) | 按「症狀 → 一句話結論 → 排查指令」涵蓋 6 大高頻報錯，30 秒定位止血。 |
| 跨工具 | [一套規範驅動雙工具：AGENTS.md、Skills 與 MCP 跨工具複用架構](/zh-tw/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) | 用單一事實源（SSOT）架構讓同一份規則、Skills、雙協定 Hooks 與 MCP 同時驅動 Claude Code 與 Antigravity。 |
| 選型 | [Google Antigravity（AGY）vs Claude Code 實戰選型與雙工具協作指南](/zh-tw/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) | 8 維對比、決策樹與 3 套雙工具協同高收益打法。 |

---

*最後更新：2026-12-08*
