---
title: 精讀官方文件：快速開始
date: 2026-03-28 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - 工作流與入門
categories: [AI 工具系列]
series: claude-code
series_index: 3
description: 精讀 Claude Code 快速開始文件：三種安裝方式對比、五種帳號類型選擇、互動模式與一次性指令的差異，以及從安裝到跑通第一個任務的最短路徑。
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/zh-TW/quickstart
---

> 💬 hippo：這是《Claude Code 官方文件精讀》系列的第二篇。快速開始是安裝完成後第一個該看的頁面——目標只有一個：在 5-10 分鐘內跑通一個真實任務，建立手感。

---

## 一、這個功能是什麼

快速開始跟安裝指南不是一回事。安裝指南解決「能不能裝得起來」，快速開始解決「裝好之後怎麼用」。它帶你從安裝、登入、提問、改程式碼，一路走到 Git 提交，是一條精心設計的最短路徑。

為什麼要重視這一頁？因為很多人裝好工具後，要嘛直接跳進深水區（「幫我重構整個專案」），結果翻車；要嘛只執行了 `claude` 看個兩眼就關掉，覺得「也就那樣」。官方的 8 步驟流程，就是幫你避開這兩個極端。

<!-- more -->

---

## 二、官方教學精讀

### 2.1 安裝與登入

**三種安裝方式對比：**

| 方式 | 適用平台 | 推薦度 | 說明 |
|------|----------|--------|------|
| 原生安裝 | macOS / Linux / WSL / Windows | 首推 | 官方首推，更新最快，一行指令搞定 |
| Homebrew | macOS | 可選 | `brew install --cask claude-code`，比原生版本晚幾天 |
| WinGet | Windows | 可選 | `winget install Anthropic.ClaudeCode`，與系統整合度高 |

原生安裝的指令：

```bash
# macOS / Linux / WSL
curl -fsSL https://claude.ai/install.sh | bash

# Windows PowerShell
irm https://claude.ai/install.ps1 | iex
```

裝完驗證一下：

```bash
claude --version
# 輸出類似: claude version 1.x.x
```

> Windows 使用者注意：Claude Code 相依於 Git，需先安裝 [Git for Windows](https://git-scm.com/download/win)。

**五種帳號類型：**

| 帳號類型 | 適合誰 | 說明 |
|----------|--------|------|
| Pro / Max / Teams / Enterprise | 個人開發者、團隊 | 推薦，功能最完整 |
| Console | 依量計費使用者 | API 預付額度，首次登入自動建立工作區 |
| Amazon Bedrock | 企業 AWS 使用者 | 沿用既有 AWS 基礎設施 |
| Google Vertex AI | 企業 GCP 使用者 | 沿用既有 GCP 基礎設施 |
| Microsoft Foundry | 企業 Azure 使用者 | 沿用既有 Azure 基礎設施 |

登入後憑證會儲存在 `~/.claude/config.json`，無需重複登入。切換帳號可使用 `/login` 指令。

### 2.2 第一次對話與程式碼修改

進入專案目錄，啟動 Claude Code：

```bash
cd /path/to/your/project
claude
```

你會看到歡迎介面，包含工作階段資訊與最近的對話紀錄。從這裡開始，你面對的就是一個互動式對話環境。

**核心指令速查：**

| 指令 | 用途 | 典型情境 |
|------|------|----------|
| `claude` | 啟動互動模式 | 日常開發，需要反覆溝通 |
| `claude "task"` | 一次性任務，執行完自動結束 | `claude "fix the build error"` |
| `claude -p "query"` | print 模式，輸出結果後結束 | 適合腳本與管線呼叫 |
| `claude -c` | 繼續目前目錄最近的對話 | 接著剛才的工作繼續 |
| `claude -r` | 從歷史對話清單中選擇恢復 | 找回幾天前的對話 |
| `claude commit` | 快速建立 Git 提交 | 自動分析 diff 並產生 commit message |

讓 Claude 改程式碼的流程是：你用自然語言描述需求 → 它分析專案結構 → 展示建議的修改 → 經你確認後才執行編輯。每一步都會徵求你的同意，不會偷偷更動你的程式碼。

### 2.3 Git 操作與工作流程

Claude Code 最讓我驚喜的功能之一就是對話式 Git。你不用再背 `git add`、`git commit -m` 那套指令了：

```bash
"建立一個提交"           # 它自動分析 diff，產生 commit message
"建立分支 feature/xxx"   # 等同於 git checkout -b
"檢視最近 5 次提交"      # 等同於 git log --oneline -5
"復原上次提交"           # 等同於 git reset --soft HEAD~1
```

**常見工作流程速查：**

| 情境 | 你說什麼 | 它做什麼 |
|------|----------|----------|
| 理解程式碼 | 「這個函式是做什麼的？」 | 程式碼解說 + 呼叫關係分析 |
| 修 bug | 「修復這個 TypeError」 | 定位問題 + 產生修復程式碼 |
| 加功能 | 「新增分頁功能」 | 設計方案 + 程式碼實作 |
| 重構 | 「把回呼改成 async/await」 | 批次替換，維持功能不變 |
| 寫測試 | 「為 utils 目錄寫單元測試」 | 產生測試檔案，指定覆蓋率 |
| 程式碼審查 | 「審查最近的變更」 | 檢查風格、bug、效能、安全性 |

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我實際使用過程中踩過的坑與累積的經驗。

### 3.1 中國大陸網路環境安裝踩坑

在中國大陸網路環境安裝時，最常見的問題是 `curl` 下載 `install.sh` 失敗，回報 `Connection refused` 或連線逾時。根本原因是 `claude.ai` 網域在當地連線不穩定。

**解決方案（依推薦度排序）：**

1. **設定終端機代理**：這是最穩定的方式。如果你有代理工具，可以在終端機裡設定環境變數：

```bash
export https_proxy=http://127.0.0.1:7890
export http_proxy=http://127.0.0.1:7890
curl -fsSL https://claude.ai/install.sh | bash
```

2. **手動下載安裝腳本**：在瀏覽器中開啟 `https://claude.ai/install.sh`，儲存為本機檔案後執行：

```bash
bash ~/Downloads/install.sh
```

3. **權限問題**：如果出現 `Permission denied`，macOS/Linux 使用者別盲目加上 `sudo`。先檢查安裝目錄是否有寫入權限，或是用 `sudo chown -R $(whoami) /usr/local/bin` 修正目錄權限。

安裝完成後，登入步驟也可能卡住。請確認代理能順利連線至 `claude.ai`，驗證 token 會儲存在 `~/.claude/config.json`，該檔案權限應為 600。

### 3.2 我的第一天使用心得

第一天我最推薦的練手任務不是「寫個 hello world」，而是找一個你熟悉的小專案，讓 Claude Code 做**程式碼審查**或**補寫測試**。這兩個任務的好處在於：你有能力判斷輸出品質，而且不會弄壞既有程式碼。

`claude -p` 在 CI 腳本裡特別好用：

```bash
# 在 CI 中自動檢查程式碼品質
claude -p "審查最近一次提交的程式碼品質，只輸出問題清單"
```

`-p` 模式不會進入互動介面，直接輸出純文字，很適合和其他指令透過管線組合使用。

`claude commit` 是另一個驚喜。它會讀取 `git diff`，分析改了什麼，然後產生符合 Conventional Commits 規範的提交訊息，例如 `feat: 新增使用者個人資料頁面` 或 `fix: 修復登入逾時問題`，比手動寫 commit message 規範多了。

### 3.3 給新手的建議

1. **從小任務開始**：先讓 Claude 改一個函式、修一個 lint 錯誤、補一段註解，別一開始就讓它「重構整個驗證模組」。
2. **用熟悉的專案練手**：只有熟悉這個專案，你才能判斷 Claude 的建議對不對。要是它改了一個你不認識的檔案，你根本分不清是好是壞。
3. **善用 `/help`**：遇到不確定的功能，直接在互動模式裡輸入 `/help`，比翻文件快多了。

---

## 四、常見問題

**Q: 安裝腳本出現 `Connection refused` 錯誤怎麼辦？**
A: 這是網路問題。設定好終端機代理後重試，或是透過瀏覽器手動下載安裝腳本再於本機執行。

**Q: 登入後提示「未驗證」？**
A: 檢查 `~/.claude/config.json` 是否存在，權限是否為 600。如果檔案存在但仍然出現錯誤，請用 `/login` 重新登入。

**Q: Claude 回應很慢？**
A: 可能是網路延遲或伺服器負載過高。先用簡單任務（例如 `claude -p "1+1"`）測試基礎回應速度，藉此排除網路問題。

**Q: 中文回答品質如何？**
A: 中文理解能力很強，不過技術術語建議使用英文提示詞。例如「refactor the auth module」會比「重構驗證模組」得到更精準的輸出。

**Q: 可以用企業雲端帳號嗎？**
A: 可以。支援 Amazon Bedrock、Google Vertex AI 與 Microsoft Foundry，在登入時選擇對應方式即可。

---

## 五、小結

快速開始的核心就是：裝好、登入、跑通一個小任務。別急著一開始就做大功能，先透過小任務建立對工具的手感與直覺——這點投入會在後續替你省下大量時間。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：Claude Code 概述](/zh-tw/2026/03/29/ai-tools/official-docs/claude-overview/)
- 下一篇：[精讀官方文件：安裝與設定 Claude Code](/zh-tw/2026/03/27/ai-tools/official-docs/claude-setup/)

---

*本文精讀自 [Claude Code 官方文件 - 快速開始](https://code.claude.com/docs/zh-TW/quickstart)*

*最後更新：2026-03-31*
