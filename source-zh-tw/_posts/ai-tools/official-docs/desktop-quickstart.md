---
title: 精讀官方文件：Desktop 快速開始
date: 2026-03-15 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - MCP 與工具整合
categories: [AI 工具系列]
series: claude-code
series_index: 14
description: Claude Code Desktop 是命令列版本的圖形介面強化版，支援視覺化 diff 審查、內嵌應用程式預覽、PR 自動修復與合併、並行工作階段（Git worktree 隔離）與排程任務，本文精讀官方快速開始指南並補充實戰踩坑經驗。
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/zh-TW/desktop-quickstart
---

> hippo：這是 Claude Code 官方文件精讀系列的其中一篇。這篇介紹 Desktop 應用程式——一個將 CLI 版本包裝成圖形介面的桌面用戶端，特別適合不想在終端機裡看 diff 的開發者。

---

## 一、這個功能是什麼

Claude Code Desktop 是 Anthropic 推出的桌面應用程式，內建了 Claude Code 引擎，不需單獨安裝 Node.js 也能直接使用。它與 CLI 版本共享所有設定（CLAUDE.md、MCP servers、hooks、skills、settings），兩者可以同時執行，彼此並非替代關係。

Desktop 在 CLI 的基礎上增加了幾項圖形化能力：視覺化 diff 審查（逐檔檢視修改內容，還能加上行內評論）、內嵌應用程式預覽（啟動 dev server 讓 Claude 直接檢視介面）、PR 狀態監控（CI 失敗自動修復、通過後自動合併）、並行工作階段（多個任務各自在獨立的 Git worktree 中執行）。一句話定位：CLI 的圖形強化版，核心引擎完全相同。

<!-- more -->

---

## 二、官方教學精讀

### 2.1 三大分頁與安裝

Desktop 應用程式共有三個分頁，分工各有不同：

| 分頁 | 功能 | 適用情境 | 檔案存取權限 |
|---|---|---|---|
| **Chat** | 純對話，與 claude.ai 體驗一致 | 日常問答、知識查詢 | 無 |
| **Cowork** | 雲端自主 Agent，在遠端 VM 執行 | 長時間任務，關閉應用程式後仍會持續執行 | 獨立雲端環境 |
| **Code** | 本機互動式程式碼助手 | 修改程式碼、重構、除錯 | 本機專案檔案 |

本文重點聚焦在 **Code** 分頁，這也是 Claude Code 的核心使用情境。

**安裝方式**：Desktop 應用程式已內建 Claude Code，下載安裝即可使用。如果你也想在終端機裡使用 CLI，可以額外安裝：

```bash
# macOS / Linux
npm install -g @anthropic-ai/claude-code

# macOS 也可以用 Homebrew
brew install claude-code
```

兩個版本安裝完成後會共享同一套設定，不需要額外組態。

### 2.2 核心功能速覽

打開 Code 分頁、選擇一個專案資料夾，就可以開始對話了。以下是日常最常用的幾項功能：

| 功能 | 觸發方式 | 說明 |
|---|---|---|
| 中斷糾正 | 點擊停止按鈕，直接輸入修正指令 | 不用等 Claude 跑完，隨時介入調整方向 |
| 加入上下文 | 輸入框輸入 `@filename` 或拖曳檔案 | 讓 Claude 看到更多相關程式碼 |
| Skills 重複使用 | 輸入 `/` 或點擊 + → Slash commands | 呼叫專案中預先定義的命令範本 |
| diff 審查 | 點擊 `+12 -1` 變更指示器 | 逐檔查看修改內容，支援行內評論與 AI 自我審查 |
| 權限模式 | 切換 Ask / Auto accept / Plan | 控制每次操作需要你核准的粒度 |

權限模式決定了 Claude 在執行操作前需要你確認的程度：

| 模式 | 行為 | 推薦情境 |
|---|---|---|
| **Ask permissions** | 每次編輯與命令都需要你核准 | 新手使用者、重要專案 |
| **Auto accept edits** | 自動接受檔案編輯，命令仍需確認 | 快速迭代開發 |
| **Plan Mode** | 只分析並提出方案，不修改程式碼也不執行命令 | 大型重構前先進行規劃 |
| **Auto** | 背景安全檢查自動驗證，減少彈出視窗 | Team 方案使用者 |
| **Bypass permissions** | 不顯示任何提示 | 僅限沙盒或虛擬機器環境 |

> Cowork（遠端工作階段）支援 Auto accept edits 與 Plan Mode，不支援 Ask permissions。

### 2.3 預覽、PR 監控與並行工作階段

這三項是 Desktop 相對於 CLI 的差異化功能，值得單獨展開介紹。

**Preview（應用程式預覽）**

點擊 Preview 下拉式選單，Desktop 會在內建瀏覽器中啟動你的 dev server。Claude 可以直接檢視應用程式介面、測試 API、檢查日誌、截圖比對，不需要你手動描述「頁面長什麼樣子」。

Preview 的伺服器組態存放在 `.claude/launch.json`：

```json
{
  "version": "0.0.1",
  "configurations": [
    {
      "name": "web",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "dev"],
      "port": 3000,
      "autoPort": true
    }
  ]
}
```

如果你的專案是 monorepo 架構，可以設定多個伺服器，並透過 `cwd` 欄位指定子目錄：

```json
{
  "version": "0.0.1",
  "configurations": [
    {
      "name": "frontend",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "dev"],
      "cwd": "apps/web",
      "port": 3000,
      "autoPort": true
    },
    {
      "name": "api",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "start"],
      "cwd": "server",
      "port": 8080,
      "autoPort": false
    }
  ]
}
```

launch.json 的關鍵欄位如下：

| 欄位 | 必填 | 說明 |
|---|---|---|
| `name` | 是 | 伺服器的唯一識別碼 |
| `runtimeExecutable` | 是 | 要執行的命令，如 `npm`、`yarn`、`node` |
| `runtimeArgs` | 是 | 傳給命令的參數陣列，如 `["run", "dev"]` |
| `port` | 否 | 監聽連接埠，預設 3000 |
| `cwd` | 否 | 相對於專案根目錄的工作目錄，monorepo 適用 |
| `autoPort` | 否 | 連接埠衝突時自動尋找閒置連接埠，預設 true |

**PR 監控**

開啟 PR 後，工作階段中會出現 CI 狀態列。Claude 會透過 GitHub CLI 輪詢檢查結果：

| 功能 | 觸發條件 | 說明 |
|---|---|---|
| **Auto-fix** | CI 檢查失敗 | Claude 自動讀取錯誤日誌並迭代修復 |
| **Auto-merge** | 所有檢查通過 | 自動以壓縮合併（Squash Merge）方式併入 PR |

啟用方式：在 CI 狀態列中開啟 Auto-fix 與 Auto-merge 的開關。注意 Auto-merge 需先在 GitHub 儲存庫設定中開啟「Allow auto-merge」。

**並行工作階段**

側邊欄可以開啟新的 Code 工作階段，每個工作階段都在獨立的 Git worktree 中執行，程式碼彼此互不干擾。這很適合同時處理多項獨立任務（例如一邊修 bug 一邊開發新功能）。搭配排程任務（scheduled tasks），還可以設定每天自動執行程式碼審查、每週檢查相依套件版本等。

### 2.4 CLI 與 Desktop 功能對照

Desktop 與 CLI 執行同一套引擎，大部分操作都有對應的等效方式：

| 功能 | CLI 方式 | Desktop 方式 |
|---|---|---|
| 啟動工作階段 | `claude` | 開啟應用程式 → Code 分頁 |
| 指定目錄 | `claude /path/to/project` | 選擇專案資料夾 |
| 自動接受編輯 | `claude --auto` | 權限模式選擇 Auto accept edits |
| Plan 模式 | `claude --plan` | 權限模式選擇 Plan |
| 加入檔案 | 命令列參數或 `@file` | 輸入 `@filename` 或拖曳檔案 |
| 使用 Skills | `/skill-name` | 輸入 `/` 或點擊 + → Slash commands |
| 查看差異 | 終端機 diff 輸出 | 視覺化差異檢視（逐檔 + 行內評論） |
| 背景任務 | 無 | Cowork 分頁 |

Desktop 目前暫不支援的功能包括：`--print`（非互動式輸出）、`--output-format json`（JSON 格式）、`--resume`（恢復上次工作階段）。這些屬於 CI／腳本情境的 CLI 專屬能力。

---

## 三、hippo 的實戰經驗

> hippo：以下是我使用 Desktop 版本的真實踩坑紀錄。

### 3.1 踩坑紀錄與解決方案

**Preview 設定踩坑**

我的部落格專案使用 Hexo 框架，啟動命令是 `yarn dev` 而非常見的 `npm run dev`。Desktop 無法自動偵測正確的啟動命令，導致 Preview 一直無法運作。後來發現可以改用 `settings.json` 作為替代設定：

```json
{
  "preview": {
    "command": "yarn dev",
    "port": 4000,
    "readyPattern": "Hexo is running"
  }
}
```

這段設定的意義是：執行 `yarn dev`、監聽 4000 連接埠，並在終端機輸出包含 `Hexo is running` 時視為服務就緒。如果你的 `launch.json` 方式沒有生效，不妨試試這個 `settings.json` 替代方案。

**並行工作階段的理解成本**

一開始同時開了兩個並行工作階段，發現兩邊看到的程式碼不一樣，還以為遇到 bug 了。其實這是因為 Desktop 透過 Git worktree 實作隔離——每個工作階段都在各自的 worktree 裡作業：

```bash
# 檢視目前 worktree 清單
git worktree list

# 輸出範例：
# /home/user/project                  abc123 [master]
# /home/user/project/.claude/worktrees/xyz789  xyz789-feature
# /home/user/project/.claude/worktrees/def456  def456-bugfix
```

每個 worktree 都是一份完整的工作目錄副本，修改程式碼互不影響。不過它們共享同一個遠端儲存庫，推送程式碼時要注意分支名稱不要衝突。用完後也記得清理不再使用的 worktree，否則會持續佔用磁碟空間。

**CLI 到 Desktop 的工作階段遷移**

在終端機裡用到一半想切到 Desktop 查看視覺化 diff 時，可以直接在 CLI 中輸入 `/desktop`，目前的工作階段就會遷移到 Desktop 開啟。這項功能僅限 macOS 與 Windows。

### 3.2 實用建議

- **CLI + Desktop 同時開啟**：設定完全共享，終端機負責快速命令操作，Desktop 負責視覺化審查，各取所長
- **大型改動前先切 Plan 模式**：讓 Claude 先輸出完整方案，確認沒問題再切回 Ask 或 Auto accept 執行
- **發現方向偏了立刻中斷**：不用等 Claude 跑完才修改，點擊停止按鈕直接輸入修正指令，省 token 也省時間
- **用 Preview 驗證前端改動**：讓 Claude 自己啟動 dev server 檢視畫面效果，比用文字描述「按鈕偏左了」有效率得多

---

## 四、常見問題

**Q: Desktop 與 CLI 可以同時使用嗎？**

A: 可以。兩者執行同一套引擎，共享所有設定。你的 CLAUDE.md、MCP servers、hooks、skills 在兩邊都會生效，甚至在同一個專案上同時開啟 CLI 與 Desktop 也完全沒問題。

**Q: Preview 無法運作該怎麼排除問題？**

A: 可以依照這份清單逐項檢查：
1. dev server 命令是否正確（是 `npm run dev` 還是 `yarn dev`？）
2. 連接埠是否已被其他程式佔用
3. 若使用 `settings.json` 設定，`readyPattern` 是否符合你的 dev server 輸出
4. 是否在正確的專案目錄下開啟工作階段
5. 若 `launch.json` 未生效，請試試上一節提到的 `settings.json` 替代方案

**Q: Cowork 與 Code 有什麼差別？**

A: Cowork 會將任務送至雲端 VM 執行，關閉應用程式後任務仍會持續運作，適合長時間、不需要你即時介入的工作。Code 則在本機執行，每項操作都需要你核准（除非開啟了 Auto accept），適合需要精細控制的程式碼開發任務。

**Q: 從 CLI 遷移到 Desktop 需要做什麼設定？**

A: 不需要任何遷移操作。兩邊共享同一套設定檔：

| 設定檔 | 位置 | 說明 |
|---|---|---|
| `CLAUDE.md` | 專案根目錄 | 專案層級上下文與規則 |
| `~/.claude.json` | 使用者目錄 | 全域 MCP 伺服器設定 |
| `.mcp.json` | 專案根目錄 | 專案層級 MCP 伺服器設定 |
| `~/.claude/settings.json` | 使用者目錄 | 全域設定（權限規則、允許工具） |
| `.claude/settings.json` | 專案目錄 | 專案層級設定 |
| `.claude/skills/` | 專案目錄 | 專案層級 Skills |

**Q: 並行工作階段之間會互相影響嗎？**

A: 不會。每個工作階段都在獨立的 Git worktree 中運作，程式碼完全隔離。不過它們共享同一個遠端儲存庫，推送到遠端時要注意分支管理，避免彼此覆寫。

---

## 五、小結

Desktop 是 CLI 的圖形強化版——相同的引擎、相同的設定，額外提供視覺化 diff、內嵌預覽、PR 監控與並行工作階段。如果你不習慣終端機操作、需要直覺地審查程式碼改動，或是想同時推進多項任務，Desktop 很值得一試。已經在使用 CLI 的開發者也不用糾結二選一，兩個同時開著各取所長就好。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：Claude Code 設定](/zh-tw/2026/03/17/ai-tools/official-docs/settings/)
- 下一篇：[精讀官方文件：在 VS Code 中使用 Claude Code](/zh-tw/2026/03/14/ai-tools/official-docs/vs-code/)

---

*本文精讀自 [開始使用桌面應用程式](https://code.claude.com/docs/zh-TW/desktop-quickstart)*

*最後更新：2026-03-31*
