---
title: Claude Code 從入門到上手 · 目錄
date: 2026-03-12 19:48:00
updated: 2026-04-07 10:00:00
tags:
  - Claude Code
  - 工作流與入門
categories: [AI 工具系列]
series: claude-code
series_index: 0
sticky: 10
description: 這個系列記錄我使用 Claude Code 建置個人部落格過程中的實踐心得，包含官方文件精讀與真實踩坑經驗。適合想用 AI 提升效率的開發者閱讀。
cover: /img/covers/claude-core.webp
---

> 📌 本系列已完結，共收錄 32 篇（1 篇核心總結 + 4 篇實戰專題 + 27 篇官方文件精讀）。

---

## 為什麼寫這個系列

我在建置個人部落格（Hexo + Butterfly 主題）的過程中，深度使用了 Claude Code 來輔助開發。

從最初的「比程式碼補全聰明一點的工具」，到後來讓它：
- 讀懂整個專案結構與邏輯
- 自己寫腳本、執行指令、看結果
- 出錯了自己除錯、自己修復
- 在多個任務之間傳遞上下文、相互協作

這個過程中，我踩過不少坑，也歸納出了一套行之有效的方法論。

**這個系列就是我這些實踐的記錄。**

<!-- more -->

---

## 這個系列適合誰

| 你 | 適合程度 |
|----|----------|
| 正在用或打算用 Claude Code | ⭐⭐⭐⭐⭐ 強烈推薦 |
| 用過但覺得「也就那樣」 | ⭐⭐⭐⭐ 建議重讀 |
| 對 AI 輔助程式開發感興趣 | ⭐⭐⭐⭐ 可以看看 |
| 完全新手，還沒開始用 | ⭐⭐⭐⭐⭐ 從第一篇開始 |

---

## 文章目錄

本系列已完結，完整文章目錄如下：

### 核心篇

| # | 文章 | 簡介 |
|---|------|------|
| 1 | [如何用好 Claude Code：我的最佳實踐總結](/zh-tw/2026/03/12/ai-tools/claude-code-best-practice/) | 結合官方最佳實踐與真實踩坑經驗，整理出的 Claude Code 使用方法。涵蓋心智模型、六大工具的本質與決策樹、完整專案結構與 SOP。 |

### 實戰系列

| # | 文章 | 簡介 |
|---|------|------|
| 29 | [Claude Code CLI 實戰速查手冊](/zh-tw/2026/04/03/ai-tools/claude-code-cli-cheatsheet/) | 按 8 大情境整理的 CLI 指令速查，日常開發、腳本自動化、CI/CD 直接套用指令。 |
| 30 | [Claude Code Hooks 實戰：任務完成自動通知](/zh-tw/2026/03/25/ai-tools/claude-code-hooks-practice/) | 用 Hooks 實作任務完成後的桌面通知與飛書通知。 |
| 31 | [Claude Code Subagent 實戰：並行重寫 20 篇部落格文章](/zh-tw/2026/03/25/ai-tools/claude-code-subagent-practice/) | 並行重寫 20 篇部落格文章的實踐經驗。 |
| 32 | [Claude Code 的超能力引擎：深入理解 Agent Harness](/zh-tw/2026/03/31/ai-tools/claude-code-harness-engineering/) | 深入理解 Agent Harness 架構。 |

### 官方文件精讀系列

| # | 文章 | 簡介 |
|---|------|------|
| 2 | [Claude Code 概述](/zh-tw/2026/03/29/ai-tools/official-docs/claude-overview/) | 了解 Claude Code 的定位、核心功能與多平台使用方式。 |
| 3 | [快速開始](/zh-tw/2026/03/28/ai-tools/official-docs/claude-quickstart/) | 從零開始安裝設定，跑通第一個任務。 |
| 4 | [設定 Claude Code](/zh-tw/2026/03/27/ai-tools/official-docs/claude-setup/) | 設定檔、模型選擇、MCP 伺服器等核心設定項目。 |
| 5 | [Claude Code 如何運作](/zh-tw/2026/03/25/ai-tools/official-docs/how-claude-code-works/) | 理解 Claude Code 的底層運作原理。 |
| 6 | [Claude Code 最佳實踐](/zh-tw/2026/03/24/ai-tools/official-docs/best-practices/) | 官方推薦的最佳實踐與使用技巧。 |
| 7 | [常見工作流程](/zh-tw/2026/03/25/ai-tools/official-docs/common-workflows/) | 典型使用情境與工作流程範例。 |
| 8 | [Claude 如何記住你的專案](/zh-tw/2026/03/22/ai-tools/official-docs/memory/) | 專案記憶、CLAUDE.md 與上下文管理。 |
| 9 | [使用 Skills 擴充 Claude](/zh-tw/2026/03/21/ai-tools/official-docs/skills/) | 建立與使用 Skills 擴充 Claude 的能力。 |
| 10 | [Hooks 參考](/zh-tw/2026/03/27/ai-tools/official-docs/hooks/) | Hooks 設定與安全性攔截。 |
| 11 | [建立自訂 Subagents](/zh-tw/2026/03/19/ai-tools/official-docs/sub-agents/) | 如何建立與使用自訂子代理。 |
| 12 | [透過 MCP 將 Claude Code 連接到工具](/zh-tw/2026/03/18/ai-tools/official-docs/mcp/) | MCP 伺服器設定與外部服務整合。 |
| 13 | [Claude Code 設定](/zh-tw/2026/03/17/ai-tools/official-docs/settings/) | 完整設定選項參考。 |
| 14 | [Desktop 快速開始](/zh-tw/2026/03/15/ai-tools/official-docs/desktop-quickstart/) | Desktop 應用程式安裝與快速上手。 |
| 15 | [在 VS Code 中使用 Claude Code](/zh-tw/2026/03/14/ai-tools/official-docs/vs-code/) | VS Code 整合使用教學。 |
| 16 | [在 Chrome 中使用 Claude Code（測試版）](/zh-tw/2026/03/25/ai-tools/official-docs/browser-control/) | Chrome 擴充功能使用指南。 |
| 17 | [JetBrains IDEs](/zh-tw/2026/03/12/ai-tools/official-docs/jetbrains/) | JetBrains 全系列 IDE 整合。 |
| 18 | [Claude Code 網頁版](/zh-tw/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/) | 瀏覽器版本使用指南。 |
| 19 | [使用遠端控制從任何裝置繼續本機會話](/zh-tw/2026/03/10/ai-tools/official-docs/remote-control/) | 遠端控制功能設定。 |
| 20 | [Claude Code GitHub Actions](/zh-tw/2026/03/09/ai-tools/official-docs/github-actions/) | GitHub Actions 整合。 |
| 21 | [Claude Code GitLab CI/CD](/zh-tw/2026/03/08/ai-tools/official-docs/gitlab-ci-cd/) | GitLab CI/CD 整合。 |
| 22 | [Slack 中的 Claude Code](/zh-tw/2026/03/07/ai-tools/official-docs/slack/) | Slack 整合使用。 |
| 23 | [企業部署概述](/zh-tw/2026/03/06/ai-tools/official-docs/third-party-integrations/) | 企業級部署方案。 |
| 24 | [疑難排解](/zh-tw/2026/03/05/ai-tools/official-docs/troubleshooting/) | 常見問題與解決方案。 |
| 25 | [CLI 參考](/zh-tw/2026/03/04/ai-tools/official-docs/cli-reference/) | 命令列完整參考。 |
| 26 | [擴充 Claude Code](/zh-tw/2026/03/03/ai-tools/official-docs/features-overview/) | 功能擴充概覽。 |
| 27 | [法律與合規](/zh-tw/2026/03/02/ai-tools/official-docs/legal-and-compliance/) | 法律條款與合規說明。 |
| 28 | [Scheduled Tasks - 排程執行提示詞](/zh-tw/2026/03/27/ai-tools/official-docs/scheduled-tasks/) | `/loop` 迴圈執行、一次性提醒與 cron 排程。 |

---

## 進階閱讀

如果你已經讀完了本系列，推薦繼續閱讀：

👉 [Claude Code 實戰進階](/zh-tw/2026/04/07/ai-tools/claude-code-advanced-series-index/) — 真實專案實戰、踩坑避坑、日常使用心法。適合已經上手 Claude Code、想進一步提升效率的開發者。

👉 [Google Antigravity（AGY）vs Claude Code 實戰選型與雙工具協作指南](/zh-tw/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) — 如果你同時在評估 Google Antigravity（AGY），這篇拆解了兩者的 8 維度工程差異與單一儲存庫零衝突共存方案。

---

*最後更新：2026-04-07*
