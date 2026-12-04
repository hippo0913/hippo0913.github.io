---
title: 精讀官方文件：JetBrains IDEs
date: 2026-03-12 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP 與工具整合
categories: [AI 工具系列]
series: claude-code
series_index: 17
description: Claude Code 透過專用 JetBrains 外掛實現 IDE 深度整合，提供互動式差異檢視、選取上下文共享、診斷資訊同步。本文詳解安裝設定、遠端開發注意事項與安全風險。
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/zh-TW/jetbrains
---

> 💬 hippo：這是 Claude Code 官方文件精讀系列的其中一篇。如果你使用 JetBrains 系列 IDE 寫程式，這篇能幫你把 Claude Code 變成 IDE 的一部分，而不是一個獨立的外部工具。

---

## 一、這個功能是什麼

Claude Code 是終端機優先的 AI 程式開發助手，但它和 JetBrains IDE 搭配使用時體驗最佳。官方提供了一個專用外掛，讓 Claude 的程式碼變更直接在 IDE 的 Diff 檢視器（一種視覺化比對工具，左邊顯示原始程式碼、右邊顯示修改後的程式碼）中預覽，你選取的程式碼與 IDE 裡的錯誤資訊也會自動共享給 Claude。

核心價值就一句話：**不用在終端機和 IDE 之間來回切換**。

目前支援的 IDE 涵蓋了 JetBrains 家族的主力產品：

| IDE | 適用情境 |
|-----|---------|
| IntelliJ IDEA | Java / Kotlin 開發 |
| PyCharm | Python 開發 |
| Android Studio | Android 應用程式開發 |
| WebStorm | 前端 / Node.js 開發 |
| PhpStorm | PHP 開發 |
| GoLand | Go 語言開發 |

> 所有 IDE 的外掛設定入口一致：`Settings` → `Tools` → `Claude Code [Beta]`

<!-- more -->

---

## 二、官方教學精讀

### 2.1 五大核心功能

外掛啟用後，你會獲得以下能力：

| 功能 | 快捷鍵（Mac） | 快捷鍵（Win/Linux） | 說明 |
|------|--------------|-------------------|------|
| 快速啟動 | `Cmd + Esc` | `Ctrl + Esc` | 從編輯器直接開啟 Claude Code |
| 差異檢視 | 自動觸發 | 自動觸發 | 程式碼變更在 IDE 原生 Diff 檢視器中顯示 |
| 選取上下文 | 自動觸發 | 自動觸發 | 目前選取程式碼 / 分頁自動共享給 Claude |
| 檔案引用 | `Cmd + Option + K` | `Alt + Ctrl + K` | 插入 `@File#L1-99` 格式引用 |
| 診斷同步 | 自動觸發 | 自動觸發 | lint 錯誤、語法錯誤自動同步給 Claude |

其中 **差異檢視** 是最值得關注的。沒有外掛時，Claude 建議的程式碼修改只會在終端機裡以純文字顯示，閱讀體驗很差。整合進 IDE 後，變更會以標準的 Diff 檢視呈現，接受或拒絕都很直覺。

**選取上下文** 也省了不少事——選取一段程式碼後叫出 Claude，外掛會自動把檔案路徑和選取範圍傳過去，不需要你手動說明「我在看 `UserService.java` 的第 50-75 行」。

### 2.2 安裝與使用

**前置條件**：先安裝好 Claude Code CLI。

```bash
# 安裝 Claude Code CLI
npm install -g @anthropic-ai/claude-code
```

**外掛安裝**：在 IDE 中進入 `Settings` → `Plugins` → `Marketplace`，搜尋 "Claude Code [Beta]"，點擊 Install 後重新啟動 IDE。

啟動方式有兩種，推薦第一種：

```bash
# 方式一：從 IDE 內建終端機啟動（推薦）
# 開啟 IDE 的內建終端機，確保在專案根目錄，然後執行：
claude

# 方式二：從外部終端機連線 IDE
claude
> /ide
```

方式一是首選，因為所有整合功能會自動啟用。方式二需要額外執行 `/ide` 指令手動連線，而且必須確保 Claude 執行的目錄和 IDE 開啟的專案根目錄一致。

### 2.3 設定與特殊情境

**Claude Code 端設定**

要讓 Diff 檢視器生效，需要把 diff tool 設為 `auto`，這樣 Claude 會自動偵測 IDE 環境：

```bash
claude
> /config
# 將 diff tool 設定為 auto
```

**外掛端設定**

路徑：`Settings` → `Tools` → `Claude Code [Beta]`

| 設定項目 | 說明 | 平台限制 |
|--------|------|---------|
| Claude command | 自訂 Claude 指令路徑，支援 `claude`、`/usr/local/bin/claude` 或 `npx @anthropic/claude` | 無 |
| Suppress notification for Claude command not found | 勾選後不再彈出「找不到 claude 指令」的通知 | 無 |
| Enable using Option+Enter for multi-line prompts | 啟用後 Option+Enter 可在提示詞中換行；如 Option 鍵被意外攔截則停用（需重新啟動終端機） | 僅 macOS |
| Enable automatic updates | 自動檢查並安裝外掛更新，重新啟動時套用 | 無 |

**ESC 鍵衝突修復**

JetBrains 終端機有個預設行為：按 ESC 會把焦點從終端機切回編輯器。這在 Claude Code 裡是個大問題——你想按 ESC 中斷 Claude 的輸出，結果焦點跑掉了，Claude 還在繼續執行。

修復方法：

1. 進入 `Settings` → `Tools` → `Terminal`
2. 二選一：
   - 取消勾選 "Move focus to the editor with Escape"
   - 或點擊 "Configure terminal keybindings"，刪除 "Switch focus to Editor" 快捷鍵

**遠端開發**

使用 JetBrains 的遠端開發功能（例如透過 SSH 連到伺服器寫程式）時，**外掛必須安裝在遠端主機上**，而不是本機用戶端。這是最常見的設定錯誤。

安裝路徑：`Settings` → `Plugin (Host)`

**WSL 環境**

Windows Subsystem for Linux 環境可能需要額外設定終端機、網路模式與防火牆規則，詳細步驟請參考官方 [WSL 疑難排解指南](https://code.claude.com/docs/zh-TW/setup)。

**安全風險：auto-edit 模式**

官方文件明確提醒：開啟 auto-edit 模式後，Claude 可能會修改 IDE 設定檔，而這些檔案會在 IDE 啟動時自動執行。建議始終保持手動確認模式（manual approve），僅對高度信任的提示詞情境開啟自動編輯。

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我實際使用中的踩坑經驗：

### 3.1 外掛裝好了但 Diff 檢視不生效

第一次用的時候，我在 PyCharm 裡裝好外掛，然後在外部終端機（iTerm2）執行 `claude`。結果程式碼變更只在終端機裡以純文字顯示，Diff 檢視器完全沒有彈出。

原因很簡單：從外部終端機啟動時，Claude 偵測不到 IDE 環境。解決方法是改用 IDE 內建終端機啟動，或者每次啟動後手動執行 `/ide` 連線。後來我養成了習慣——只要用 JetBrains，就在內建終端機裡執行 Claude。

### 3.2 ESC 鍵被 IDE 攔截

這個問題困擾了我一陣子。在終端機裡按 ESC 想中斷 Claude 的輸出，結果焦點直接跳回編輯器，Claude 的輸出還在繼續洗版。後來查到是 JetBrains Terminal 的預設快捷鍵衝突，按照 2.3 節的方法取消 ESC 的焦點切換後就解決了。

### 3.3 遠端開發時找不到外掛

用 IntelliJ 的 SSH 遠端開發連到伺服器，本機裝了外掛但功能沒有運作。折騰了半天才發現：遠端開發情境下，外掛要裝在遠端主機上，而不是本機。在 `Settings` → `Plugin (Host)` 裡安裝後一切正常。這個坑官方文件寫得很清楚，但第一次用很容易忽略。

### 3.4 auto-edit 的安全建議

我之前為了方便開啟了 auto-edit 模式，後來發現 Claude 確實會修改 `.idea/` 目錄下的設定檔。雖然沒出過實際問題，但想想設定檔會在 IDE 啟動時自動執行，還是有點風險。現在的做法是：日常使用手動確認模式，只有批次重構這種需要大量操作的情境才暫時開啟 auto-edit，操作完立刻關掉。

---

## 四、常見問題

### 外掛沒有運作 / IDE 未偵測到

依以下順序逐一檢查：

1. 確認從 IDE 內建終端機執行 `claude`，並且目前目錄是專案根目錄
2. 檢查外掛在 IDE 設定中是否已啟用（`Settings` → `Plugins` → `Installed`）
3. 完全重新啟動 IDE（有時需要重新啟動兩次才會生效）
4. 遠端開發情境：確認外掛安裝在遠端主機（`Settings` → `Plugin (Host)`）
5. WSL 使用者：參考 [WSL 疑難排解指南](https://code.claude.com/docs/zh-TW/setup)

### 找不到指令

點擊 Claude 圖示時提示 "command not found"，說明 CLI 沒裝好或不在 PATH 中：

```bash
# 驗證 CLI 是否已安裝
npm list -g @anthropic-ai/claude-code
```

如果已安裝但 IDE 還是找不到，請在外掛設定（`Settings` → `Tools` → `Claude Code [Beta]`）中手動設定 Claude 指令的完整路徑，例如 `/usr/local/bin/claude`。WSL 使用者需要使用對應的 WSL 指令格式。

---

## 五、小結

JetBrains 外掛的核心價值是 **Diff 檢視器整合** 和 **自動上下文共享**——這兩個功能把 Claude Code 從「終端機裡的獨立工具」變成了「IDE 的一部分」。目前外掛還在 Beta 階段，偶爾會有終端機輸出閃爍、焦點搶佔等小問題，但核心功能穩定可用。

幾點提醒：從內建終端機啟動是關鍵，ESC 鍵衝突記得修復，遠端開發要裝對位置，auto-edit 模式請謹慎使用。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：在 Chrome 中使用 Claude Code（測試版）](/zh-tw/2026/03/25/ai-tools/official-docs/browser-control/)
- 下一篇：[精讀官方文件：Claude Code 網頁版](/zh-tw/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/)

---

*本文精讀自 [JetBrains IDEs - Claude Code Docs](https://code.claude.com/docs/zh-TW/jetbrains)*

*最後更新：2026-03-31*
