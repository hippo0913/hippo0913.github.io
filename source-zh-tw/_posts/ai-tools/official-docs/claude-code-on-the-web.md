---
title: 精讀官方文件：Claude Code 網頁版
date: 2026-03-11 23:00:00
updated: 2026-03-31 23:00:00
tags:
  - Claude Code
  - MCP 與工具整合
categories: [AI 工具系列]
series: claude-code
series_index: 18
description: Claude Code 網頁版讓你從瀏覽器直接驅動 AI 程式開發——在雲端 VM 中非同步執行任務、並行處理多個 bug 修復、用 diff 檢視審查變更。支援終端機與網頁工作階段切換。
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/zh-TW/claude-code-on-the-web
---

> hippo：不想開終端機？想讓 Claude 在雲端跑程式碼？想並行處理多個任務？Claude Code 網頁版就是答案——目前處於研究預覽階段，但已經很好用了。

---

## 一、這個功能是什麼

Claude Code 網頁版（claude.ai/code）讓你從瀏覽器或手機啟動程式開發任務，任務會在 Anthropic 管理的雲端虛擬機器中非同步執行。你不需要開終端機，不需要在本機安裝任何東西，甚至關掉電腦後任務依然在跑。

目前處於**研究預覽**階段，Pro、Max、Team、Enterprise 使用者皆可使用。iOS 和 Android 的 Claude 行動應用程式也可以啟動任務並監控進度。

**五大適用情境：**

| 情境 | 說明 |
|------|------|
| **回答問題** | 詢問程式碼架構與功能實作方式 |
| **錯誤修復** | 定義明確、不需要頻繁調整的任務 |
| **並行工作** | 同時處理多個 bug 修復，每個任務獨立執行 |
| **遠端儲存庫** | 處理本機尚未簽出的程式碼 |
| **後端變更** | Claude 先寫測試，再撰寫程式碼通過測試 |

<!-- more -->

---

## 二、官方教學精讀

### 2.1 快速上手與運作原理

**5 步上手**：前往 claude.ai/code → 連結 GitHub 帳號 → 在儲存庫中安裝 Claude GitHub App → 選擇預設環境 → 提交開發任務。完成後在 diff 檢視中審查變更，透過留言持續迭代，滿意後再建立 PR。

任務啟動後會經過 6 步管線：**複製儲存庫**（到 Anthropic 管理的 VM）→ **環境設定**（執行設定腳本）→ **網路設定**（依你的設定限制存取）→ **任務執行**（Claude 分析程式碼、修改程式碼、跑測試）→ **完成通知** → **結果推送**（將變更推送到分支）。

**Diff 檢視**是網頁版的一大亮點——Claude 修改檔案時會出現 `+12 -1` 指示器，點擊即可逐檔審查、留言回饋、多輪迭代，不用建立草稿 PR，也不必切換到 GitHub。

### 2.2 終端機與網頁工作階段切換

這是網頁版最核心的功能。工作階段切換是**單向的**：你可以用 `--remote` 從終端機建立新的網頁工作階段，用 `/teleport` 將網頁工作階段拉回終端機，但不能把現有的終端機工作階段推送到網頁。

**從終端機到網頁（--remote）：**

```bash
# 在雲端啟動新工作階段
claude --remote "Fix the authentication bug in src/auth/login.ts"
```

任務在雲端非同步執行，你可以繼續做其他事，並使用 `/tasks` 監控進度。

**並行執行多個任務**——每個指令都會建立獨立的網頁工作階段同時執行：

```bash
claude --remote "Fix the flaky test in auth.spec.ts"
claude --remote "Update the API documentation"
claude --remote "Refactor the logger to use structured output"
```

**進階技巧：先本機規劃，再遠端執行。**

```bash
# 第一步：本機進入規劃模式
claude --permission-mode plan
# 第二步：滿意後交給雲端執行
claude --remote "Execute the migration plan in docs/migration-plan.md"
```

**從網頁到終端機（/teleport）：** 網頁工作階段即使關掉電腦也還在執行，想接手時可以拉回終端機。共有四種方式：

```bash
# 方式一：Claude Code 內部（互動式選擇）
/teleport    # 或簡寫 /tp

# 方式二：命令列互動式選擇
claude --teleport

# 方式三：命令列直接恢復特定工作階段
claude --teleport <session-id>

# 方式四：/tasks 清單中按 t 傳送
```

**傳送的四個前提條件：**

| 要求 | 說明 |
|------|------|
| **乾淨的 git 狀態** | 工作目錄必須沒有未提交的變更 |
| **正確的儲存庫** | 必須從同一個儲存庫（而非 fork）執行 |
| **分支可用** | 網頁工作階段中的分支必須已推送到遠端 |
| **相同帳號** | 必須認證到相同的 claude.ai 帳號 |

### 2.3 雲端環境與網路設定

**預設映像檔預裝內容：**

| 類別 | 內容 |
|------|------|
| **語言** | Python 3.x、Node.js LTS、Ruby 3.1-3.3、Go、Rust、Java、PHP 8.4、C++ |
| **套件管理工具** | pip/poetry、npm/yarn/pnpm/bun、gem/bundler、cargo、Maven/Gradle |
| **資料庫** | PostgreSQL 16、Redis 7.0 |
| **工具** | GCC、Clang、常見 linters 與測試框架 |

在雲端環境中使用 `check-tools` 指令，可以檢視完整的預裝工具與語言版本清單。

**三種網路存取層級：**

| 層級 | 說明 |
|------|------|
| **受限（預設）** | 僅允許白名單網域，涵蓋 npm/PyPI/RubyGems/crates.io 等主流套件登錄庫、AWS/GCP/Azure 等雲端平台、Docker/GHCR 等容器登錄檔，合計 200+ 網域 |
| **無網際網路** | 完全停用網路存取（但仍可連線至 Anthropic API） |
| **完全開放** | 允許所有網際網路存取 |

**設定腳本 vs SessionStart Hooks：**

這是設定雲端環境的兩條路徑，差異很重要：

| | 設定腳本 | SessionStart Hooks |
|---|---------|-------------------|
| **附加到** | 雲端環境設定 | 儲存庫的 `.claude/settings.json` |
| **設定位置** | 雲端環境 UI | 程式碼儲存庫中 |
| **執行時機** | Claude Code 啟動**之前**，僅限新工作階段 | Claude Code 啟動**之後**，每個工作階段（包含恢復的） |
| **作用範圍** | 僅雲端環境 | 本機與雲端皆會觸發 |

**設定腳本範例**（在 Claude Code 啟動前執行）：

```bash
#!/bin/bash
# 安裝 gh CLI —— 注意非關鍵指令加 || true
apt update && apt install -y gh
```

**SessionStart Hook 設定**（在 `.claude/settings.json` 中）：

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/scripts/install_pkgs.sh"
          }
        ]
      }
    ]
  }
}
```

對應的安裝腳本使用 `CLAUDE_CODE_REMOTE` 區分本機與遠端，並檢查相依套件是否已存在：

```bash
#!/bin/bash
# scripts/install_pkgs.sh
if [ "$CLAUDE_CODE_REMOTE" != "true" ]; then exit 0; fi
if [ ! -d "node_modules" ]; then npm install; fi
if [ ! -d ".venv" ]; then pip install -r requirements.txt; fi
exit 0
```

**持久化環境變數（CLAUDE_ENV_FILE）：** 在 SessionStart hook 中向 `$CLAUDE_ENV_FILE` 寫入 `KEY=value` 格式的內容，後續所有 Bash 指令就會自動載入這些變數。

**相依套件管理有四項限制：** ① Hooks 在本機與遠端都會觸發，需使用 `CLAUDE_CODE_REMOTE` 過濾；②「無網際網路」模式下安裝指令會失敗；③ 遠端對外流量會經過安全代理伺服器，Bun 是已知的不相容案例；④ 每次工作階段（包含恢復）都會執行，因此腳本必須檢查相依套件是否已存在。

---

## 三、hippo 的實戰經驗

> hippo：以下是我實際使用時的踩雷經驗：

### 3.1 並行任務的速率限制

`--remote` 可以並行執行多個任務，但它們會共享你的速率限制，並不是真正的「無限並行」——我試過同時開 5 個任務，後面的任務明顯在排隊。**建議**：同時跑 2-3 個並行任務是最佳平衡點。

### 3.2 設定腳本踩雷經驗

兩個關鍵教訓：

**第一**，設定腳本中**任何指令失敗都會阻止整個工作階段啟動**。非關鍵指令務必加上 `|| true`：

```bash
#!/bin/bash
apt update
apt install -y gh || true        # 即使安裝失敗也繼續
npm install                       # 關鍵指令，不加 || true
```

**第二**，`CLAUDE_CODE_REMOTE` 這個變數非常關鍵。我一開始沒加判斷，結果每次在本機啟動 Claude Code 也會觸發相依套件安裝。一定要在腳本開頭檢查 `if [ "$CLAUDE_CODE_REMOTE" != "true" ]; then exit 0; fi`。

---

## 四、常見問題

**Q: 並行跑多個任務會不會更貴？**
A: 共享速率限制會按比例消耗，並非線性累加收費。並行 3 個任務時，每個任務分到三分之一的速率額度。

**Q: --remote 和 /teleport 有什麼差別？**
A: 方向相反。`--remote` 建立新的網頁工作階段（終端機→網頁），`/teleport` 恢復既有的工作階段（網頁→終端機）。只能拉回，不能推送上去。

**Q: 網頁版只支援 GitHub 嗎？**
A: 目前是的，GitLab 等平台暫不支援。

**Q: 恢復工作階段時設定腳本會重新執行嗎？**
A: 不會，設定腳本僅在新建工作階段時執行。但 SessionStart Hooks 每次都會執行——這也是兩者的重要差異。

---

## 五、小結

**Claude Code 網頁版 = 雲端 VM 非同步執行 + 終端機與網頁無縫切換 + 並行多任務。** 非常適合明確的 bug 修復、文件更新、撰寫測試這類「放手交給 Claude 處理」的情境。

安全隔離要點：每個工作階段都在獨立 VM 中執行，敏感憑證不會進入沙箱，GitHub 操作會透過專用代理伺服器搭配限定範圍的憑證處理，`git push` 僅限於目前的工作分支。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：JetBrains IDEs](/zh-tw/2026/03/12/ai-tools/official-docs/jetbrains/)
- 下一篇：[精讀官方文件：Remote Control 遠端控制](/zh-tw/2026/03/10/ai-tools/official-docs/remote-control/)

---

*本文精讀自 [Claude Code on the web](https://code.claude.com/docs/zh-TW/claude-code-on-the-web)*

*最後更新：2026-03-31*
