---
title: 精讀官方文件：在 VS Code 中使用 Claude Code
date: 2026-03-14 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP 與工具整合
categories: [AI 工具系列]
series: claude-code
series_index: 15
description: VS Code 擴充功能是 Claude Code 官方推薦的圖形化介面，支援 inline diffs、@-mentions 引用檔案、Plan 模式審核計畫、checkpoints 回溯、內建 IDE MCP 伺服器等功能。
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/zh-TW/vs-code
---

> 💬 hippo：這是 Claude Code 官方文件精讀系列的其中一篇。

---

## 一、這個功能是什麼

Claude Code 的 VS Code 擴充功能是官方推薦的圖形化使用方式。它把 Claude Code 的完整能力直接整合到 IDE 裡，你不用切到終端機就能完成 AI 輔助程式開發。

和命令列版本相比，擴充功能有幾個核心優勢：

- **行內 Diff（Inline Diffs）**：程式碼改動直接在編輯器裡以 diff 形式呈現，改了哪裡一目了然
- **Plan 模式**：Claude 先擬定計畫，經你審核後再執行，改動範圍完全由你把關
- **@-Mentions 精準引用**：用 `@` 引用檔案、資料夾、終端機輸出，為 Claude 提供精確上下文
- **多會話並行**：同時開啟多個對話視窗，並行處理不同任務
- **Checkpoints 回溯**：隨時還原到對話中的任意節點，不怕改壞程式碼

擴充功能與 CLI 共用對話歷史和 `~/.claude/settings.json` 設定，兩者可以互相切換、互為補充。少數進階功能（如 `!` bash 快捷操作、Tab 自動補全）僅在 CLI 中提供，日常開發使用擴充功能就足夠了。

<!-- more -->

---

## 二、官方教學精讀

### 2.1 安裝與提示框操作

**前提條件：**

- VS Code 1.98.0 或更高版本
- 一個 Anthropic 帳號（首次開啟擴充功能時會要求登入）
- 支援 VS Code 和 Cursor 兩種編輯器

**安裝方式：**

```bash
# 方式一：擴充功能市集搜尋安裝
# Mac: Cmd+Shift+X → 搜尋 "Claude Code"
# Windows/Linux: Ctrl+Shift+X → 搜尋 "Claude Code"

# 方式二：直接點擊連結
# VS Code: https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code
# Cursor: https://marketplace.cursorapi.com/items?itemName=anthropic.claude-code
```

安裝完成後，VS Code 右側會出現 Claude 面板。提示框底部有一排功能入口：

**權限模式切換**（點擊底部模式指示器）：

| 模式 | 行為 | 適用情境 |
|---|---|---|
| **Normal**（預設） | 每次檔案操作前詢問確認 | 敏感專案、初次使用 |
| **Plan** | Claude 先描述計畫，經你審核後再改程式碼 | 複雜任務、需要把控改動範圍 |
| **Auto-accept** | Claude 直接修改程式碼，不另行詢問 | 熟練使用者、快速迭代 |
| **Bypass** | 在沙箱環境中略過所有權限檢查 | CI/CD 環境、安全容器內 |

> 注意：Auto-accept 和 Bypass 模式需要 Team 方案支援。在設定中開啟 `allowDangerouslySkipPermissions` 後，模式選擇器裡才會出現這兩個選項。

**提示框其他功能：**

- **指令選單**：輸入 `/` 開啟，支援 `/compact`（壓縮上下文）、`/usage`（用量統計）、`/model`（切換模型）、`/mcp`（管理 MCP 伺服器）、`/plugins`（管理外掛）等
- **上下文指示器**：顯示目前對話引用了哪些檔案和上下文
- **延伸思考（Extended Thinking）**：開啟後 Claude 會展示更詳細的推理過程
- **多行輸入**：`Shift+Enter` 換行不送出，適合撰寫較長的提示詞

### 2.2 @-Mentions 引用與終端機輸出

`@` 符號是為 Claude 提供精確上下文的核心方式，支援多種引用寫法：

```markdown
<!-- 模糊比對檔名 -->
> 解釋 @auth 的邏輯
<!-- 比對 auth.js, AuthService.ts, authentication.py 等 -->

<!-- 引用整個資料夾（末尾加斜線） -->
> @src/components/ 裡有什麼元件

<!-- 指定行號範圍 -->
> @app.ts#5-10 這幾行程式碼是什麼意思

<!-- 引用大型 PDF 並指定頁碼 -->
> @report.pdf#1-5 總結前 5 頁內容

<!-- 引用終端機輸出 -->
> @terminal:build 看看建置報了什麼錯
```

**快捷操作：**

- `Option+K`（Mac）/ `Alt+K`（Windows）：自動插入目前檔案路徑與選取行號的引用
- `Shift+拖曳檔案`：從檔案總管將檔案拖到提示框，加入為附件
- 點擊引用旁邊的**選擇指示器**可以切換對 Claude 可見／隱藏

選取程式碼時，Claude 會自動看到編輯器中目前選取的內容，不需要手動引用。

### 2.3 自訂工作流程與多會話

**面板位置彈性調整：**

Claude 面板不限於右側邊欄，你可以把它拖曳到其他位置：

- **次要側邊欄**（右側第二欄）：寫程式時 Claude 保持可見，推薦版面配置
- **主要側邊欄**：和其他面板共用左側區域
- **編輯器區域**：和程式碼分頁並排顯示

拖曳方式和一般 VS Code 面板相同：按住面板標題列拖到目標區域即可。

**多對話並行：**

- `Cmd+Shift+Esc`（Mac）/ `Ctrl+Shift+Esc`（Windows）：在新分頁開啟新對話
- `Cmd+N`（Mac）/ `Ctrl+N`（Windows）：開始新對話（需聚焦於 Claude 面板，且須開啟 `enableNewConversationShortcut`）

**Spark 圖示狀態指示器：**

編輯器右上角的 Spark 圖示會顯示狀態圓點：

- **藍色圓點**：有權限請求待處理（Claude 正在等你確認）
- **橘色圓點**：背景任務已完成（Claude 正在等你檢視結果）

**從 Claude.ai 恢復遠端會話：**

如果你在 Claude.ai 網頁版有進行中的對話（需使用 Claude.ai Subscription 登入），可以在擴充功能中恢復繼續。點擊面板頂部的下拉選單，找到遠端會話即可。

**終端機模式：**

在設定中勾選 `useTerminal`，Claude 會在整合式終端機中以 CLI 模式運作，保留擴充功能的 UI 外殼，但改用終端機互動。

### 2.4 設定項目與 Plugins 管理

VS Code 擴充功能有兩類設定：

1. **擴充功能設定**：位於 VS Code 的 `settings.json` 中，以 `claudeCode.` 為前綴
2. **Claude Code 設定**（`~/.claude/settings.json`）：擴充功能與 CLI 共用，用於設定允許的指令、環境變數、Hooks 和 MCP 伺服器

**擴充功能設定完整列表：**

| 設定項目 | 預設值 | 說明 |
|---|---|---|
| `selectedModel` | `default` | 新對話使用的模型，可在對話中用 `/model` 暫時切換 |
| `useTerminal` | `false` | 用終端機模式替代圖形化面板 |
| `initialPermissionMode` | `default` | 新對話的權限模式：`default`/`plan`/`acceptEdits`/`auto`/`bypassPermissions` |
| `preferredLocation` | `panel` | Claude 開啟位置：`sidebar`（右側邊欄）或 `panel`（新分頁） |
| `autosave` | `true` | Claude 讀寫檔案前自動儲存 |
| `useCtrlEnterToSend` | `false` | 用 Ctrl/Cmd+Enter 送出而非 Enter |
| `enableNewConversationShortcut` | `false` | 啟用 `Cmd/Ctrl+N` 開始新對話 |
| `hideOnboarding` | `false` | 隱藏新手導覽 |
| `respectGitIgnore` | `true` | 搜尋檔案時排除 `.gitignore` 中的檔案 |
| `environmentVariables` | `{}` | 自訂環境變數，傳遞給 Claude 程序 |
| `disableLoginPrompt` | `false` | 略過登入提示（用於第三方供應商組態） |
| `allowDangerouslySkipPermissions` | `false` | 在模式選擇器中加入 Auto 和 Bypass 選項，需 Team 方案 |
| `claudeProcessWrapper` | - | 用於啟動 Claude 程序的執行檔路徑（企業自訂部署用） |

**推薦設定範例（`settings.json`）：**

```json
{
  "claudeCode.selectedModel": "claude-sonnet-4-6",
  "claudeCode.initialPermissionMode": "plan",
  "claudeCode.preferredLocation": "sidebar",
  "claudeCode.autosave": true,
  "claudeCode.enableNewConversationShortcut": true
}
```

**Plugins 管理：**

在提示框輸入 `/plugins` 開啟圖形化管理介面。安裝時可選擇套用範圍：

| 範圍 | 說明 |
|---|---|
| 使用者範圍（為您安裝） | 所有專案皆可使用 |
| 專案範圍（為此專案安裝） | 與協作者共用 |
| 本機範圍（本機安裝） | 僅自己可見，僅限此儲存庫 |

切換到 **Marketplaces** 分頁可以新增自訂外掛來源：輸入 GitHub 儲存庫、URL 或本機路徑。

### 2.5 Git 整合與進階功能

**Git 整合：**

直接在對話中讓 Claude 提交程式碼、建立 PR、跨分支作業。Claude 會自動偵測目前的 Git 狀態與分支。

**Worktree 並行任務：**

使用 `--worktree`（`-w`）在隔離環境中啟動 Claude，多個執行個體互不干擾：

```bash
# 在獨立 worktree 中開發認證功能
claude --worktree feature-auth
# 或簡寫
claude -w feature-auth

# 終端機 1：主分支修復 bug
claude

# 終端機 2：新 worktree 開發支付功能
claude -w feature-payment
```

**Chrome 瀏覽器整合：**

安裝 Claude in Chrome 擴充功能（1.0.36+）後，在對話中使用 `@browser` 引用瀏覽器：

```markdown
> @browser go to localhost:3000 and check the console for errors
```

Claude 會開啟瀏覽器分頁，共用你的登入狀態，可直接造訪已登入的網站進行測試。

**URI 處理常式：**

擴充功能註冊了 `vscode://anthropic.claude-code/open` 協定，可以從外部工具開啟 Claude Code 分頁：

```bash
# macOS
open "vscode://anthropic.claude-code/open"

# Linux
xdg-open "vscode://anthropic.claude-code/open"

# Windows
start "vscode://anthropic.claude-code/open"

# 帶 prompt 參數（URL 編碼）
vscode://anthropic.claude-code/open?prompt=review%20my%20changes

# 恢復指定工作階段
vscode://anthropic.claude-code/open?session=abc123
```

**內建 IDE MCP 伺服器：**

擴充功能運作時會自動啟動一個本機 MCP 伺服器，提供兩個工具：

| 工具名稱 | 功能 | 會寫入檔案 |
|---|---|---|
| `getDiagnostics` | 讀取 VS Code Problems 面板中的錯誤與警告 | 否 |
| `executeCode` | 在 Jupyter Notebook 核心中執行程式碼（每次需確認） | 是 |

安全性設計細節：伺服器綁定到 `127.0.0.1` 的隨機高位連接埠，外部無法存取；每次啟用都會產生新的隨機驗證權杖；權杖檔案權限為 `0600`，僅目前使用者可讀取。

**CLI vs 擴充功能對比：**

| 功能 | CLI | VS Code 擴充功能 |
|---|---|---|
| 指令與技能 | 全部 | 子集（輸入 `/` 查看） |
| MCP 伺服器設定 | 完整 | 部分（用 CLI 新增，用 `/mcp` 管理） |
| Checkpoints | 支援 | 支援 |
| `!` bash 快捷操作 | 支援 | 不支援 |
| Tab 自動補全 | 支援 | 不支援 |
| 圖形化 Diff 檢視 | 不支援 | 支援 |
| @-mentions 視覺化 | 不支援 | 支援 |

**解除安裝清理：**

解除安裝擴充功能後，如果想徹底清理本機資料：

```bash
rm -rf ~/.vscode/globalStorage/anthropic.claude-code
```

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我實際使用中的踩坑經驗：

### 3.1 我遇到的問題

**問題一：Spark 圖示沒有顯示**

安裝完擴充功能後，編輯器右上角找不到 Claude 的 Spark 圖示。一開始還以為安裝失敗了。

**原因**：Spark 圖示需要**開啟一個檔案**才會出現在編輯器工具列。只開啟資料夾不夠，必須開啟一個具體的程式碼檔案。

**問題二：Plan 模式下不知道怎麼審核**

第一次用 Plan 模式時，Claude 寫好了計畫，但我不知道該在哪裡點選核准。

**原因**：VS Code 會自動將計畫以完整的 Markdown 文件開啟，你可以在文件中加入行內註解提供回饋，然後點擊核准執行。

### 3.2 我的解決方案

**Spark 圖示完整排查路徑（5 步）：**

1. 先開啟一個程式碼檔案（不只是資料夾）
2. 如果還是沒有，檢查 VS Code 版本是否 >= 1.98.0
3. 嘗試執行 `Developer: Reload Window` 指令重新載入視窗
4. 檢查是否有其他擴充功能衝突（暫時停用其他 AI 擴充功能試試）
5. 確認工作區未被標記為「不受信任」（Restricted Mode），不受信任的工作區會限制擴充功能運作

**面板版面配置推薦：**

我習慣把 Claude 拖到次要側邊欄（右側第二欄），寫程式時 Claude 保持可見。再用 `Cmd+Shift+Esc` 在新分頁開第二個對話，一個寫程式碼、一個做 review，互不干擾。

**權限模式選擇策略：**

- **新手階段**：用 Plan 模式，看清楚 Claude 要做什麼再核准
- **熟練之後**：切到 Auto-accept，減少重複確認的步驟
- **敏感專案**：用 Normal 模式，每一步都親自把關

**CLI 與擴充功能搭配：**

有些進階功能只能透過 CLI 完成。我的做法是：在整合式終端機裡執行 `claude mcp add` 新增 MCP 伺服器，再到擴充功能裡用 `/mcp` 檢視與管理。

```bash
# 終端機新增 MCP 伺服器
claude mcp add --transport http github https://api.githubcopilot.com/mcp/

# 然後在擴充功能裡 /mcp 檢視
```

### 3.3 我的建議

1. **安全與隱私**：Auto 模式下 Claude 可以修改 `settings.json` 等設定檔。如果工作區處於受限模式（Restricted Mode），建議維持 Normal 或 Plan 模式，避免 Claude 修改敏感設定。

2. **善用 @-mentions 聚焦上下文**：讓 Claude 聚焦在特定檔案或程式碼片段，比讓它「全域搜尋」更有效率。使用 `Option+K` / `Alt+K` 快捷鍵快速插入引用。

3. **善用對話歷史搜尋**：面板頂部下拉選單支援以關鍵字搜尋歷史對話，比從頭重新描述需求快得多。

---

## 四、常見問題

**Q: Spark 圖示不顯示怎麼辦？**

A: 依序排查：1) 開啟一個檔案；2) 檢查 VS Code 版本 >= 1.98.0；3) 執行 `Developer: Reload Window`；4) 停用可能衝突的其他 AI 擴充功能；5) 檢查工作區是否處於不受信任狀態。或者直接點擊狀態列右下角的「✱ Claude Code」。

**Q: Claude Code 沒有回應了怎麼辦？**

A: 三步排查：1) 檢查網路連線，確認能正常存取 API；2) 開啟一個新對話試試；3) 在終端機中執行 `claude` 看能否正常運作。如果 CLI 正常但擴充功能不行，可能是擴充功能版本問題，建議嘗試更新或重新安裝。

**Q: 擴充功能和 CLI 的對話歷史互通嗎？**

A: 是的，兩者共用同一份歷史紀錄。在終端機執行 `claude --resume` 可以接續擴充功能中的對話；反過來，擴充功能面板頂部的下拉選單也能看到 CLI 建立的對話。

**Q: 擴充功能能自動修改程式碼嗎？**

A: 可以。將 `initialPermissionMode` 設為 `acceptEdits` 或 `auto`，Claude 就會直接修改程式碼而不再詢問。不過要注意 auto 模式下 Claude 可以修改 `settings.json` 等設定檔，建議先在非敏感專案上測試。

**Q: 如何在擴充功能裡設定 MCP？**

A: 用 CLI 新增：`claude mcp add --transport http github https://api.githubcopilot.com/mcp/`，接著在擴充功能裡用 `/mcp` 檢視與管理已設定的伺服器。

**Q: 解除安裝擴充功能後資料還在嗎？**

A: 擴充功能的本機儲存位置在 `~/.vscode/globalStorage/anthropic.claude-code`，解除安裝不會自動刪除。如果想徹底清理，手動刪除該資料夾即可。

---

## 五、小結

VS Code 擴充功能是 Claude Code 推薦的使用方式：視覺化 diff 讓改動一目了然，Plan 模式讓 AI 輔助開發更可控，@-mentions 讓上下文傳遞更精準。記住幾個核心快捷鍵：`Cmd+Esc` 切換焦點、`Option+K` 插入檔案引用、`Cmd+Shift+Esc` 開啟新分頁。CLI 與擴充功能互為補充——進階功能用 CLI，日常開發用擴充功能。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：Desktop 快速開始](/zh-tw/2026/03/15/ai-tools/official-docs/desktop-quickstart/)
- 下一篇：[精讀官方文件：在 Chrome 中使用 Claude Code（測試版）](/zh-tw/2026/03/25/ai-tools/official-docs/browser-control/)

---

*本文精讀自 [在 VS Code 中使用 Claude Code](https://code.claude.com/docs/zh-TW/vs-code)*

*最後更新：2026-03-31*
