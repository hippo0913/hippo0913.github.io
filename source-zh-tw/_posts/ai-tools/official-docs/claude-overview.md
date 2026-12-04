---
title: 精讀官方文件：Claude Code 概述
date: 2026-03-29 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - 工作流與入門
categories: [AI 工具系列]
series: claude-code
series_index: 2
description: Claude Code 是 Anthropic 推出的代理式程式開發工具，支援終端機、VS Code、JetBrains 等五種環境，可透過 curl 一行指令安裝。本文精讀官方 Overview 文件，帶你快速了解它的定位與整合能力。
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/zh-TW/overview
---

> 💬 hippo：這是 Claude Code 官方文件精讀系列的第一篇。我從 Overview 開始，因為先搞懂工具的定位與能力邊界，比直接跳進具體功能更重要。

---

## 一、這個功能是什麼

Claude Code 是 Anthropic 官方推出的 **代理式程式開發工具（Agentic Coding Tool）**。

注意，它不是程式碼補全外掛。程式碼補全外掛是「你打字它接話」，而 Claude Code 是「你描述需求，它自己拆解任務、編輯檔案、執行指令、驗證結果」。關鍵差異在於**代理式**——它能理解你的整個程式碼庫，獨立完成多步驟工作流程，不需要你一步步指揮。

你可以把它想像成一個住在你終端機裡的 AI 協作者：你用自然語言說「幫這個專案加上使用者登入功能」，它就會讀程式碼、擬定方案、寫程式碼、跑測試，全程自己完成。

<!-- more -->

---

## 二、官方教學精讀

### 2.1 五種使用環境

Claude Code 支援五種執行環境，涵蓋從終端機、IDE 到瀏覽器的完整情境：

| 環境 | 特點 | 適合族群 |
|------|------|----------|
| Terminal | 功能完整，直接操作檔案系統與命令列 | 命令列愛好者、CI/CD 整合 |
| VS Code | 行內 diff（差異比對）、@-引用、Plan 模式 | VS Code 日常使用者 |
| Desktop app | 桌面應用程式，支援排程任務（定時執行） | 偏好圖形介面 |
| Web | 無需本機安裝，支援行動裝置 | 臨時使用、遠端協作 |
| JetBrains | IntelliJ / PyCharm / WebStorm 整合 | JetBrains 生態系使用者 |

> 💬 hippo：所有環境共用同一套底層引擎。換句話說，你的 CLAUDE.md 檔案（專案級 AI 指令）、權限設定與 MCP 伺服器（讓 AI 連接外部工具的標準協定）在任何環境中都能通用，切換環境不必重新設定。

### 2.2 安裝方式

官方推薦使用**原生安裝腳本**，不建議使用 npm 安裝。

**macOS / Linux / WSL：**

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

**Windows PowerShell：**

```powershell
irm https://claude.ai/install.ps1 | iex
```

**備選安裝方式：**

```bash
# macOS Homebrew
brew install --cask claude-code

# Windows WinGet
winget install Anthropic.ClaudeCode
```

安裝完成後，進入專案目錄啟動即可：

```bash
cd your-project
claude
```

首次執行會提示登入。

**前置需求彙整：**

| 需求 | 說明 |
|------|------|
| 帳戶 | Claude.ai 訂閱（推薦）或 Anthropic Console 帳戶 |
| 第三方 API | Terminal 與 VS Code 支援設定第三方 API 供應商 |
| Windows 使用者 | 必須先安裝 [Git for Windows](https://gitforwindows.org/) |

VS Code 使用者可以直接在擴充功能市集搜尋「Claude Code」安裝，裝好後按 `Cmd+Shift+P`（Mac）或 `Ctrl+Shift+P`（Windows/Linux），輸入「Claude Code」並選擇「在新分頁中開啟」即可開始使用。

### 2.3 整合工作流程

除了在本機使用，Claude Code 還提供豐富的整合情境。官方列出了 9 種典型工作流程：

| 我想要…… | 最佳選項 |
|----------|----------|
| 從手機或另一台裝置繼續本機會話 | 遠端控制 |
| 從 Telegram、Discord 或 webhook 推送事件到會話 | Channels |
| 依固定週期自動執行任務 | 雲端排程任務 / 桌面排程任務 |
| 自動化 PR 審查與 Issue 分類 | GitHub Actions / GitLab CI/CD |
| 在每個 PR 上取得自動程式碼審查 | GitHub Code Review |
| 將 Slack 中的錯誤回報導向程式碼修復 | Slack 整合 |
| 除錯線上執行的 Web 應用程式 | Chrome 擴充功能 |
| 建構自訂 Agent 工作流程 | Agent SDK |
| 無需本機環境就使用 Claude Code | 網頁版（claude.ai/code） |

安裝完成後，官方推薦依循這個順序學習：**快速入門 → CLAUDE.md 記憶 → 工作流程最佳實踐 → 設定自訂 → 疑難排解**。

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我實際使用過程中的經驗分享：

### 3.1 環境選擇建議

我日常採用 **Terminal + VS Code 雙環境**，各有分工：

- **Terminal**：適合批次操作與 CI/CD 情境。例如我會用 `claude -p "修復所有 ESLint 警告"` 執行自動化任務，或是把 Claude Code 整合到 GitHub Actions 中進行 PR 審查。終端機環境的優勢在於可以跟其他 Unix 指令透過管線組合，像搭積木一樣靈活。
- **VS Code**：適合寫程式碼時的即時互動。它的行內 diff 檢視比終端機的文字輸出直覺許多，可以直接在編輯器中接受或拒絕變更。Plan 模式（先列出計畫再執行）在修改複雜邏輯時特別實用。

兩個環境共用同一套 CLAUDE.md 與設定檔，切換毫無額外成本。

### 3.2 安裝踩坑

安裝過程中我遇過幾個具體問題：

**問題一：curl 安裝逾時**

在受限的網路環境中直接執行官方腳本經常會逾時，解決方法是透過代理伺服器，或手動下載腳本後再執行：

```bash
# 代理方式（如果有代理伺服器）
export https_proxy=http://127.0.0.1:7890
curl -fsSL https://claude.ai/install.sh | bash

# 或者直接用瀏覽器下載 install.sh，然後在本機執行
bash ~/Downloads/install.sh
```

**問題二：npm 全域安裝的已知問題**

官方早已不建議用 npm 安裝（`npm install -g @anthropic-ai/claude-code`），但網路上仍有許多舊教學維持這種寫法。透過 npm 安裝的版本容易發生路徑衝突與權限問題，建議直接使用 curl 原生腳本。

**問題三：權限設定**

裝好後建議第一時間設定好權限，避免 Claude Code 執行危險操作：

```json
{
  "permissions": {
    "allow": [
      "Read(**)",
      "Glob(**)",
      "Grep(**)",
      "Bash(hexo *)",
      "Bash(npm *)",
      "Bash(yarn)"
    ],
    "deny": [
      "Bash(rm -rf *)",
      "Bash(git push --force)"
    ]
  }
}
```

這是我的 `.claude/settings.json` 設定，放行檔案讀寫與常用建置指令，並禁止強制推送與遞迴刪除。你可以依自己的專案需求自行調整。

---

## 四、常見問題

**Q: Claude Code 和 Cursor 有什麼差別？**

A: Cursor 是基於 VS Code 的 AI 編輯器，側重程式碼補全與編輯器內互動。Claude Code 則是代理式的——它能獨立執行多步驟任務（閱讀程式碼、執行指令、自行除錯迴圈），而且能在純終端機與 CI/CD 環境中運作。兩者並非互相取代的關係，事實上 Claude Code 也可以作為 VS Code 擴充功能安裝到 Cursor 裡使用。

**Q: 免費使用者能用嗎？**

A: 需要 Claude.ai 訂閱（Max/Pro/Team 皆可）或 Anthropic Console 帳戶。Terminal CLI 與 VS Code 支援設定第三方 API 供應商，但官方訂閱的整體體驗最佳。

**Q: 支援哪些程式語言？**

A: 理論上所有主流語言都支援。它是理解程式碼邏輯而非套用範本比對，因此 Python、TypeScript、Go、Rust、Java 都沒問題。以實際體驗來說，使用族群越龐大的語言，效果通常越好。

**Q: 安裝失敗怎麼辦？**

A: 最常見的三個原因：網路逾時（改用代理或手動下載腳本）、Node.js 版本不相符（需要 18+）、Windows 未安裝 Git for Windows。逐一排查基本上都能解決。

---

## 五、小結

Claude Code 的核心定位是**代理式程式開發工具**——你描述需求，它理解整個程式碼庫，自己動手完成。

用四個關鍵字記住它：
- **代理式**：自行拆解任務、執行、驗證，而不是你打字它補全
- **多平台**：終端機、VS Code、桌面應用程式、瀏覽器、JetBrains，設定完全通用
- **可整合**：GitHub Actions、Slack、Chrome、Agent SDK 等 9 種工作流程
- **企業就緒**：支援自託管部署，具備安全合規能力

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[如何用好 Claude Code：我的最佳實踐總結](/zh-tw/2026/03/12/ai-tools/claude-code-best-practice/)
- 下一篇：[精讀官方文件：快速開始](/zh-tw/2026/03/28/ai-tools/official-docs/claude-quickstart/)

---

*本文精讀自 [Claude Code 概述](https://code.claude.com/docs/zh-TW/overview)*

*最後更新：2026-03-31*
