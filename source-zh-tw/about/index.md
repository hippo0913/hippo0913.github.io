---
title: 關於
date: 2026-03-11 13:27:23
updated: 2026-12-03 19:15:00
---

## 關於我

一位在 Linux 下寫程式碼的軟體工程師，偏愛終端機工作流，喜歡把工具打磨順手，再把踩過的坑與最終跑通的方案完整記錄下來。

日常主要在 **Ubuntu / Zsh / Vim + Go / Python / K3s** 環境裡開發，主力 AI 程式設計工具鏈是 **Google Antigravity（`agy` CLI）** 與 **Claude Code**。相較於停留在「怎麼寫出一條好 Prompt」，我更關心**怎麼透過 Rules、Skills、Hooks、MCP、沙盒隔離與外圍守護腳本，讓多個 AI Agent 在真實業務儲存庫與日常桌面裡穩穩協同工作**。

## 關於本部落格

這裡記錄我使用技術工具的一手工程經驗——踩過的坑、拆解過的底層機制、自己寫的小腳本與實際跑通的工作流。所有文章盡量做到**設定可重現、指令經實測、問題有復盤**。

目前主要聚焦三個方向：

- **Google Antigravity（AGY）**：從架構全景、CLI 實戰到多工作階段並行隔離、延遲載入代理與客製化擴充
- **Claude Code 與 AI 程式設計工程化**：官方文件精讀、Agent Harness 設計、Hooks 護欄與真實專案工作流
- **Linux 開發環境與終端機工具**：Vim、GNOME 桌面與終端機日常效率設定

## 首次來訪必讀：5 篇代表作

如果第一次逛到這裡，可以先挑這幾篇最具代表性的文章看：

1. **[多工作階段並行操控 Chrome 不打架：分頁歸屬隔離、桌面輸入互斥與第六色狀態燈實戰](/zh-tw/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)**  
   多個 `agy` 工作階段同時操控瀏覽器與桌面時如何防止互關分頁、搶焦點？拆解基於 CDP `targetId` 的雙向 MCP 護欄代理、實體輸入租約鎖與六色終端機狀態燈。
2. **[專案級 `.agent/` 隔離、雙協定 Hooks 與唯讀 DB/Redis 外掛實戰](/zh-tw/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)**  
   面向多人、多 AI 工具共存的真實業務儲存庫：目錄零污染隔離、防 `bash -c`/`python -c` 逃逸的雙協定 Hooks，以及憑證不入庫不進 `ps aux` 的 K3s 唯讀查庫外掛。
3. **[Claude Code 的超能力引擎：深入理解 Agent Harness](/zh-tw/2026/03/31/ai-tools/claude-code-harness-engineering/)**  
   跳出單次對話技巧，從架構視角拆解包裹在 LLM 之外的 Harness 腳手架——為什麼它決定了 Agent 能否穩定跑完數小時的複雜任務。
4. **[Claude Code 寫部落格的完整工作流：我就是這麼管理 30+ 篇文章的](/zh-tw/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)**  
   本部落格自身的工程化生產流復盤：如何用 Skills、Hooks 護欄與 GitHub Actions 把寫作、驗證與上線串成一條自動化流水線。
5. **[上手 Google Antigravity（AGY）：四個入口、目錄結構與核心機制](/zh-tw/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)**  
   第一次接觸 AGY 時的全景地圖：釐清 CLI / 2.0 / IDE / SDK 四個入口怎麼選、設定目錄層級與沙盒權限判定，附 Claude Code 對照表。

## 專欄與導覽

### [Google Antigravity（AGY）工程化實戰 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-advanced-series-index/)

不講官方說明書，專門記錄把 `agy` CLI 落到日常多儲存庫、SSH、重型 MCP、多工作階段並行控制與跨機備份環境裡的工程化腳本、設定取捨與踩坑復盤。共 6 篇。

### [Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)

以 `agy` CLI 為主，系統梳理 Antigravity 2.0、IDE、Python SDK、客製化擴充與多 Agent 編排的實測經驗，配有架構圖、流程圖與終端機示範。已完結，共 15 篇。

### [Claude Code 實戰進階 · 目錄](/zh-tw/2026/04/07/ai-tools/claude-code-advanced-series-index/)

真實專案實戰、避坑復盤與日常使用心法。適合已經上手 Claude Code、希望把工具真正融入開發流並提升穩定性的開發者。已完結，共 10 篇。

### [Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)

官方文件精讀 + 實踐對照，從基礎操作到 Hooks、Skills、Subagents、MCP 與 Agent Harness 系統梳理。已完結，共 32 篇。

### Linux 開發環境

- **[Ubuntu vimplus 安裝設定指南](/zh-tw/2026/04/01/linux-tools/vimplus-setup/)**：快速打造順手的 Linux Vim 開發環境
- **[Ubuntu 22.04 GNOME 桌面環境設定指南](/zh-tw/2026/04/02/linux-tools/gnome-setup/)**：GNOME 桌面美化與日常效率設定

## 聯絡方式

- GitHub：[@hippo0913](https://github.com/hippo0913)
- 如果發現文章裡的設定過時、指令報錯或有更好的工程解法，歡迎直接在文末留言區或 GitHub 交流。
