---
title: 精讀官方文件：Remote Control 遠端控制
date: 2026-03-10 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP 與工具整合
categories: [AI 工具系列]
series: claude-code
series_index: 19
description: Remote Control 讓你用手機或瀏覽器繼續電腦上正在執行的 Claude Code 工作階段。工作階段仍在本機執行，遠端裝置只是一個「遙控器」。
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/zh-TW/remote-control
---

> 💬 hippo：這是 Claude Code 官方文件精讀系列的其中一篇。

---

## 一、這個功能是什麼

想像一下：你在電腦上用 Claude Code 寫程式碼，寫到一半想躺沙發上休息。這時候掏出手機打開 Claude App，就能繼續剛才的對話——這就是 Remote Control（遠端控制）。

**核心原理**：Claude Code 工作階段始終在你的本機電腦上執行，手機或瀏覽器只是一個遠端視窗。這代表本機的檔案系統、MCP 伺服器（一種讓 AI 連接外部工具的標準協定）、專案設定全部可用，跟坐在電腦前操作沒有差別。

Remote Control 的三大優勢：
- **完整環境可用**：本機檔案、工具鏈、MCP 設定，一個不少
- **多端即時同步**：終端機、瀏覽器、手機三端訊息同步
- **斷線自動重連**：電腦休眠或網路不穩後恢復上線自動續接

**和 Claude Code 網頁版的差別**：兩者都使用 claude.ai/code 介面，但本質不同。Remote Control 在你的本機電腦執行，保留完整環境；網頁版執行在 Anthropic 雲端，需要從 GitHub 複製（clone）程式碼，MCP 和專案組態都需要重新設定。

<!-- more -->

---

## 二、官方教學精讀

### 2.1 使用前的準備工作

開始之前，確認你的環境滿足以下條件：

| 需求 | 說明 |
|------|------|
| 訂閱方案 | Pro、Max、Team、Enterprise 可用。**不支援 API Key** |
| 驗證方式 | 必須用 claude.ai 帳號登入，執行 `claude` 後輸入 `/login` |
| 工作區信任 | 至少在專案目錄執行過一次 `claude`，並接受信任對話方塊 |
| Team/Enterprise | 管理員需在後台開啟 Remote Control 開關 |

### 2.2 三種啟動方式

**方式一：伺服器模式（推薦用於長期執行）**

在專案目錄下執行 `claude remote-control`，程序會保持執行並等待遠端連線，終端機會顯示工作階段 URL，按空白鍵可以顯示 QR Code。

```bash
# 伺服器模式：程序保持執行等待遠端連線
claude remote-control

# 自訂工作階段名稱
claude remote-control --name "My Project"

# 使用 worktree 隔離並行工作階段
claude remote-control --spawn worktree
```

伺服器模式參數說明：

| 參數 | 說明 |
|------|------|
| `--name` | 自訂工作階段標題，顯示在 claude.ai/code 的工作階段清單中 |
| `--spawn` | 並行工作階段建立模式：`same-dir`（預設，共享目錄）或 `worktree`（獨立 git worktree） |
| `--capacity` | 最大並行工作階段數，預設 32 |
| `--verbose` | 顯示詳細連線與工作階段日誌 |
| `--sandbox` / `--no-sandbox` | 啟用／停用沙箱隔離，預設關閉 |

**方式二：互動式工作階段 + 遠端控制**

啟動一個正常的互動式工作階段，同時開啟遠端控制。你可以在終端機裡正常對話，也能從手機或瀏覽器接入。

```bash
# 互動式工作階段 + 遠端控制
claude --remote-control
# 或指定名稱
claude --remote-control "My Project"
# 簡寫
claude --rc
```

**方式三：從現有工作階段開啟**

已經在 Claude Code 工作階段中了，想臨時開啟遠端控制，直接輸入指令即可，會繼承目前的對話紀錄。

```bash
# 從現有工作階段中開啟遠端控制
/remote-control
# 簡寫
/rc
# 指定名稱
/remote-control My Project
```

### 2.3 連線、安全與疑難排解

**三種連線方式**：

1. **URL 直連**：終端機顯示的工作階段 URL，在任意瀏覽器開啟
2. **掃描 QR Code**：手機掃描後直接開啟 Claude App
3. **從工作階段清單尋找**：在 claude.ai/code 或 Claude App 中依名稱尋找，線上的遠端工作階段會顯示電腦圖示與綠點

還沒安裝 Claude App？在 Claude Code 中執行 `/mobile` 即可顯示下載 QR Code。

**網路與安全**：Remote Control 採用對外連線模式——本機 Claude Code 只發起對外的 HTTPS 請求，不開放任何連入連接埠。所有流量透過 TLS 加密傳輸，並使用多個短期憑證相互隔離，每個憑證僅供單一用途且獨立過期。

**全域啟用**：如果希望每次互動式工作階段都自動註冊遠端控制，執行 `/config`，找到「Enable Remote Control for all sessions」並設為 `true`。

**Remote Control vs Claude Code 網頁版**：

| 比較項目 | Remote Control | Claude Code 網頁版 |
|----------|----------------|-------------------|
| 執行位置 | 你的本機電腦 | Anthropic 雲端伺服器 |
| 檔案系統 | 本機完整可用 | 需要從 GitHub 複製（clone） |
| MCP 伺服器 | 本機設定可用 | 雲端需重新設定 |
| 工具與專案組態 | 全部繼承 | 需要重新設定 |
| 適用情境 | 繼續本機進行中的任務 | 不需本機環境的快速任務 |

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我實際使用中的踩坑經驗：

### 3.1 DISABLE_TELEMETRY 踩坑

第一次用 Remote Control 時，直接回報「Remote Control is not yet enabled for your account」。查了半天才發現是因為我之前設定了 `DISABLE_TELEMETRY` 環境變數。這個變數會阻止 Claude Code 與 Anthropic 伺服器通訊，導致遠端控制功能無法註冊。

```bash
# 檢查是否有這些環境變數
env | grep -E "CLAUDE_CODE_DISABLE|DISABLE_TELEMETRY|CLAUDE_CODE_USE_BEDROCK"

# 取消設定後重試
unset DISABLE_TELEMETRY
unset CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC

# 使用 verbose 模式除錯
claude remote-control --verbose
```

### 3.2 組織政策停用的排查

Team 或 Enterprise 使用者如果看到「disabled by your organization's policy」，請依序排查：

1. 執行 `/status` 確認登入方式與訂閱方案
2. 確認不是使用 API Key 驗證（Remote Control 必須使用 claude.ai OAuth）
3. 聯絡管理員在 `claude.ai/admin-settings/claude-code` 開啟 Remote Control 開關

如果管理員看到開關呈現反灰狀態，表示組織設定了資料保留或合規政策，與 Remote Control 不相容，需要聯絡 Anthropic 技術支援。

### 3.3 伺服器模式 vs 互動模式的選擇

- **長期任務用伺服器模式**：`claude remote-control` 程序獨立執行，更穩定，搭配 `--spawn worktree` 在多人協作時可避免檔案衝突
- **邊用邊控用互動模式**：`claude --rc` 可以同時本機輸入與遠端操控，彈性高但終端機不能關

兩個實際限制需要注意：終端機關閉工作階段就會結束；網路中斷超過約 10 分鐘工作階段會逾時。

---

## 四、常見問題

**Q: Remote Control 支援 API Key 驗證嗎？**

A: 不支援。必須使用 claude.ai 帳號登入（OAuth）。如果設定了 `ANTHROPIC_API_KEY` 環境變數，需要先取消設定。

**Q: 可以同時開多個遠端工作階段嗎？**

A: 互動模式每個 Claude Code 執行個體只支援一個遠端工作階段。需要多個並行工作階段時，請使用伺服器模式搭配 `--spawn` 參數。

**Q: 電腦休眠後工作階段會斷嗎？**

A: 恢復上線會自動重連。但網路中斷超過約 10 分鐘工作階段會逾時結束，需要重新啟動。

**Q: Remote Control 和 Dispatch 有什麼差別？**

A: Dispatch 是從手機傳訊息觸發新任務，Remote Control 則是直接操控正在執行的工作階段。簡單來說：Dispatch 是「派發任務」，Remote Control 是「遠端駕駛」。

---

## 五、選擇正確的方法

Claude Code 提供了多種在離開終端機時繼續工作的方式，可視需求選擇：

| 方式 | 觸發方式 | Claude 執行位置 | 設定複雜度 | 適用情境 |
|------|----------|-----------------|------------|----------|
| **Dispatch** | 從 Claude 手機應用程式傳送任務訊息 | 你的電腦（Desktop） | 需要配對手機應用程式與 Desktop | 離開時委託任務，設定最簡單 |
| **Remote Control** | 從 claude.ai/code 或 Claude 手機應用程式驅動正在執行的工作階段 | 你的電腦（CLI 或 VS Code） | 執行 `claude remote-control` | 從其他裝置操控進行中的工作 |
| **Channels** | 從 Telegram、Discord 等聊天應用程式或自己的伺服器推送事件 | 你的電腦（CLI） | 安裝 channel 外掛或自行開發 | 回應外部事件，如 CI 失敗或聊天訊息 |
| **Slack** | 在團隊頻道中 @Claude | Anthropic 雲端 | 安裝 Slack 應用程式並啟用 Claude Code on the web | 從團隊聊天進行 PR 與程式碼審查 |
| **Scheduled tasks** | 設定排程計畫 | CLI、Desktop 或雲端 | 選擇頻率 | 日常自動化，如每日程式碼審查 |

**快速選擇指南**：
- 想從手機繼續目前的工作階段 → Remote Control
- 想離開時派發新任務 → Dispatch
- 想回應外部事件（如 CI 失敗）→ Channels
- 想在 Slack 裡使用 → Slack 整合
- 想排程自動執行 → Scheduled tasks

---

## 六、小結

Remote Control 讓你用手機或瀏覽器「遙控」本機 Claude Code 工作階段，工作階段始終在本機執行，完整保留你的檔案系統、MCP 組態與專案設定。推薦伺服器模式用於長期任務，互動模式用於邊用邊控。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：Claude Code 網頁版](/zh-tw/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/)
- 下一篇：[精讀官方文件：Claude Code GitHub Actions](/zh-tw/2026/03/09/ai-tools/official-docs/github-actions/)

---

*本文精讀自 [使用 Remote Control 從任何裝置繼續本機工作階段](https://code.claude.com/docs/zh-TW/remote-control)*

*最後更新：2026-03-31*
