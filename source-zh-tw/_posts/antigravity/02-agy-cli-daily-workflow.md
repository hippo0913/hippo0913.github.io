---
title: agy CLI 日常工作流與高頻指令
date: 2026-11-28 17:10:00
updated: 2026-11-28 17:10:00
tags:
  - Antigravity
  - Gemini
  - 工作流與入門
categories:
  - Antigravity 實戰
series: antigravity
series_index: 2
description: 把 agy CLI 用成日常主力的實戰筆記：登入驗證與 settings.json 設定、@ 和 ! 快速輸入、高頻斜線指令與快捷鍵、--mode 與 --effort 組合，以及 -p 無頭模式串接腳本與踩坑紀錄。
cover: /img/antigravity/02-cli-workflow-cover.webp
---

裝好 `agy` 之後，很多人前幾週的用法都停留在「進目錄 → 輸入 `agy` → 打一段需求等它改」。真正把 `agy` 當作主力用起來，拖慢效率的通常不是模型能力，而是這幾件小事：

- 每次進工作階段都要重新切模式、選模型、關掉不想要的提示；
- 上下文給得太零散，模型滿儲存庫 grep 半天還改錯檔案；
- 工作階段聊長了變慢、變糊塗，不知道什麼時候該 `/compact`、什麼時候該 `/fork` 或 `/rewind`；
- 想把 `agy` 塞進 Shell 腳本或 CI，拿不到穩定的 JSON 輸出，甚至把整條管線卡死。

這篇依每天實際輸入指令的順序，把 `agy` CLI 的設定、互動操作與無頭模式梳理一遍。以下所有指令與輸出皆在本機 Linux 環境 `agy v1.5.19` 實測驗證過。

<!-- more -->

![agy CLI 日常工作流與高頻指令速查](/img/antigravity/02-cli-workflow-map.webp)

---

## 一、登入驗證與 `settings.json`

### 1. 四種驗證方式

第一次執行 `agy` 會引導登入，憑證預設存在系統 Keyring 裡。如果是在 SSH 遠端機器上沒有本機瀏覽器，它會自動給出一段 OOB 驗證連結，在本機瀏覽器開啟授權後把回呼碼貼回去即可。

實際支援的驗證類型有四種（對應 `auth.type`）：

| 驗證方式 | 適用情境 | 備註 |
| :--- | :--- | :--- |
| `oauth-personal` | 個人 Google 帳號（Free / Pro / Ultra） | 預設方式，互動式登入最省事 |
| `oauth-business` | Gemini Enterprise 企業帳號 | 需設定 `gcp.project` 與 `gcp.location` |
| `gemini-api-key` | 直接走 Gemini API Key | 可透過環境變數 `GEMINI_API_KEY` 注入 |
| `agent-platform` | Gemini Enterprise Agent Platform | 支援 API Key 或 ADC 憑證 |

要切換帳號直接在 TUI 裡輸入 `/logout`，下次啟動就會重新走登入流程。

### 2. 我本機真正在用的 `settings.json`

CLI 的持久化組態檔位於 `~/.gemini/antigravity-cli/settings.json`。可以在 TUI 裡輸入 `/config`（別名 `/settings`）開啟全螢幕選單修改，也可以直接編輯 JSON（開頭加上 `$schema` 後編輯器就會內建自動補齊與驗證）。

以下是我本機去識別化後的實際設定：

```json
{
  "$schema": "https://antigravity.google/schemas/v1/settings.json",
  "colorScheme": "tokyo night",
  "agentMode": "auto",
  "enableTerminalSandbox": true,
  "pickerGrouping": "grouped",
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh)",
      "read_file(/home/user/.gemini/secrets)",
      "command(rm -rf*)",
      "command(rm -fr*)",
      "command(git push --force*)",
      "command(git push -f*)",
      "command(sudo*)"
    ]
  },
  "statusLine": {
    "type": "command",
    "command": "'/usr/bin/node' '/home/user/.agy-powerline/statusline.js'",
    "stack_with_default": true,
    "enabled": true
  },
  "title": {
    "type": "command",
    "command": "~/.gemini/antigravity-cli/title.sh",
    "enabled": true
  },
  "trustedWorkspaces": [
    "/home/user/workspace/project-a",
    "/home/user/blog/hippo0913.github.io"
  ]
}
```

挑幾個容易忽略但很順手的欄位說明一下：

- **`statusLine` 與 `title`**：這兩個欄位都支援串接本機腳本。`agy` 會以節流頻率將目前工作階段的即時狀態 JSON（包含 `agent_state`、`tool_confirmation_pending`、`workspace`、`vcs.branch`、`conversation_title`、`subagents` 等）透過 `stdin` 傳給腳本。
  - `statusLine` 加上 `"stack_with_default": true` 可以保留官方預設那一行（顯示目前模式、模型、effort 檔位），同時在下方疊加一層自訂資訊。
  - `title` 用來動態修改終端機視窗標題。我設定了一個 `title.sh`，根據 `agent_state` 與 `tool_confirmation_pending` 在標題最前面亮不同顏色的圓點（🟢 閒置 / 🟣 執行任務 / 🟡 等待確認 / 🔴 發生錯誤），同時開四五個終端機視窗時一眼就能看出哪個卡在等待確認上。
- **`trustedWorkspaces`**：你首次在某個目錄確認信任後，CLI 會自動把路徑附加進這個陣列，不用每次重複跳出確認視窗。
- **`--settings` 單次暫時覆寫**：如果只想某一次啟動換個設定、又不想改動磁碟上的 `settings.json`，直接傳入 `--settings`：

```bash
# 暫時切換到唯讀規劃模式，離開後不儲存
agy --settings '{"agentMode":"plan"}'

# 也可以傳入一份獨立的 JSON 設定檔路徑
agy --settings ./ci-agy-settings.json -p "檢查目前分支變動"
```

{% note warning %}
**一個實測踩過的坑**：當 `enableTerminalSandbox` 為 `true` 時，`permissions.deny` 裡的 `read_file(...)` **不要寫 `**` 萬用字元**（例如 `read_file(/home/user/.ssh/**)`）。沙盒初始化驗證路徑規則時會直接報錯 `sandbox configuration error: deny ...: globs not supported.`，導致沙盒內所有指令都無法啟動。要封鎖整個敏感目錄，直接寫精確目錄路徑 `read_file(/home/user/.ssh)` 即可。
{% endnote %}

---

## 二、啟動、續聊與多儲存庫上下文

每天開終端機高頻輸入的啟動參數其實就這幾個：

| 指令 | 作用 | 什麼時候用 |
| :--- | :--- | :--- |
| `agy` | 在目前目錄開啟新工作階段 | 開始一個獨立新任務 |
| `agy -c` | 續聊目前目錄最近一次工作階段（`--continue`） | 關掉終端機或隔天接著昨天的進度繼續做 |
| `agy -r <id>` | 依工作階段 ID 還原（`--resume` / `--conversation`） | 切回更早的某筆紀錄，或續接 `-p` 跑完的工作階段 |
| `agy -i "任務"` | 帶著初始指令啟動並留在互動式 TUI（`--prompt-interactive`） | 寫進 Shell alias，一鍵開啟工作階段直接開工 |
| `agy --add-dir <path>` | 將額外目錄掛載進目前工作區（可重複傳入多個） | 前後端分開存放於不同儲存庫，或主專案相依於隔壁的 `shared-proto` |
| `agy conversations list` | 列出本機儲存的歷史工作階段與磁碟佔用 | 尋找歷史工作階段 ID，或搭配 `clean` 清理舊紀錄 |

有個細節值得養成習慣：`agy` 的工作階段歷史是**依啟動時的工作目錄隔離**的。如果你習慣在 Git 儲存庫根目錄執行，就固定在根目錄啟動；一會兒在根目錄輸入 `agy`，一會兒 `cd backend/` 輸入 `agy -c`，續接上來的會是兩條完全不同的工作階段線。

---

## 三、`--mode` 與 `--effort` 怎麼搭最順手

很多人裝完 `agy` 之後從不調整模式與推理檔位——結果改一行設定得等半分鐘思考，或者做跨模組重構時沒先出方案就直接把十幾個檔案改亂。

先釐清這兩個維度各自控管什麼：

- **`--mode`（控管權限與節奏）**：控制修改檔案與執行指令時要不要停下來詢問你。進到 TUI 裡之後，隨時按 **`Shift + Tab`** 就能循環切換，不需要重啟。
- **`--effort`（控管思考深度）**：控制模型每輪推理投入多少思考預算，共有 `low`、`medium`、`high`、`xhigh`、`max` 五個檔位（不同模型支援的檔位不同，輸入 `agy models` 可以看到帳號下所有可用模型與檔位）。在工作階段裡隨時輸入 `/effort medium` 或 `/effort high` 就能切換。

依以下路徑挑選組合，基本上不會踩空：

{% mermaid %}
flowchart TD
    T["接到一個開發任務"] --> Q1{"改動超過 3 個檔案<br/>或需求還沒完全對齊？"}
    Q1 -- "是" --> P["--mode plan + --effort high/xhigh<br/>先讀程式碼出方案，人工確認後再切執行"]
    Q1 -- "否" --> Q2{"需要排查複雜 Bug<br/>或釐清底層鏈路？"}
    Q2 -- "是" --> D["--mode auto + --effort high<br/>沙盒內自動執行指令重現並定位"]
    Q2 -- "否" --> Q3{"只想讓它改檔案<br/>指令由我把關？"}
    Q3 -- "是" --> E["--mode accept-edits + --effort low/medium<br/>寫檔免確認，Shell 指令逐條核准"]
    Q3 -- "否" --> F["--mode auto + --effort low/medium<br/>小需求直接於沙盒內跑完自我測試"]
{% endmermaid %}

四種模式的具體邊界放在一張表裡對比：

| 模式 | 修改 / 新增檔案 | 終端機指令執行 | 適合情境 |
| :--- | :--- | :--- | :--- |
| 預設（空值） | 跳出 diff 確認 | 依權限規則 + 沙盒 | 剛上手，或動到敏感核心程式碼時 |
| `accept-edits` | 自動放行 | 仍依權限規則審核 | 信任修改程式碼，但不想讓它自己亂跑腳本 |
| `auto` | 自動放行 | 沙盒內自動執行，超出沙盒時跳出確認 | **日常主力**，搭配單元測試閉環最流暢 |
| `plan` | 禁止直接修改業務程式碼 | 唯讀探索，先產出方案文件 | 大規模改動、跨模組重構、不熟悉的老舊儲存庫 |

實際用下來最舒服的節奏是：`settings.json` 裡預設設定 `"agentMode": "auto"`，遇到稍微大一點的改動，進工作階段順手按一下 `Shift + Tab` 切到 `plan`（或直接輸入 `/plan`），方案確認完再切回 `auto` 讓它跑完改程式碼與單元測試。

---

## 四、進 TUI 之後：`@`、`!`、斜線指令與快捷鍵

### 1. `@` 和 `!`：比多打兩百字管用

- **`@`（精準掛載上下文）**：輸入 `@` 會跳出自動補齊清單，支援檔案路徑、目錄、歷史工作階段、規則以及已連線的 MCP 資源。
  - 別說「幫我看看部落格表格樣式為什麼會斷行」，直接寫 `@source/css/table-polish.css 表格裡第一欄為什麼被拆行了`。直接定位檔案能省掉好幾輪搜尋檔案的呼叫，回應快、省 Token，也更不容易找錯位置。
- **`!`（不切視窗跑本機指令）**：行首加上 `!` 直接在本機終端機執行 Shell 指令，例如 `!git status`、`!git diff --stat`、`!yarn build`。結果會直接印在目前輸出串流中，不用為了看一眼分支狀態特地切 tmux pane。

### 2. 每天真正會輸入的高頻斜線指令

輸入 `/` 可以拉出完整自動補齊清單，或者輸入 `/help`（快捷鍵 `?`）查看目前版本支援的所有指令。日常最高頻的是以下這些：

| 指令 | 別名 | 它解決什麼問題 |
| :--- | :--- | :--- |
| `/plan [任務]` | — | 先探索程式碼、對齊限制條件、產生可審閱的方案書，再動手改程式碼 |
| `/diff` | — | 開啟互動式 diff 檢視，依輪次或依未提交改動審查它改了什麼 |
| `/compact [說明]` | — | 把前面長對話壓成一個摘要檢查點，騰出上下文視窗空間 |
| `/rewind` | `/undo` | 對話走偏了直接回退到之前某一輪，不用從頭解釋背景 |
| `/fork` | `/branch` | 從目前節點複製出一條新工作階段，用來安全試探第二種實作方案 |
| `/resume` | `/switch` | 開啟歷史工作階段選擇器，在目前儲存庫的歷史對話裡快速切換 |
| `/context` | — | 查看目前上下文視窗的 Token 消耗組成，判斷是否該壓縮了 |
| `/model` | — | 切換模型（支援 `/model <模型名稱> <單條指令>` 暫時切一輪） |
| `/effort [檔位]` | — | 查看或暫時調整推理深度 |
| `/config` | `/settings` | 開啟互動式設定面板修改 `settings.json` |
| `/clear` | `/new` | 清空目前上下文，原地開啟一條新對話 |

長工作階段有兩個非常實用的習慣：
1. **帶著重點去 `/compact`**：不要只輸入光禿禿的 `/compact`，最好補一句保留重點，例如 `/compact 保留介面 schema 約定和未通過的兩個單元測試`，壓縮後比較不容易遺失關鍵限制條件。
2. **動大刀前先 `/fork`**：重構到一半發現有兩種路線拿不定主意，先 `/fork` 一條分支出去試方案 B，行不通就直接切回原工作階段繼續，完全不污染主上下文。

### 3. 快捷鍵與自訂 `keybindings.json`

預設快捷鍵記住這六個就夠用：

| 快捷鍵 | 作用 |
| :--- | :--- |
| `Shift + Tab` | 循環切換執行模式（`default` → `accept-edits` → `auto` → `plan`） |
| `Esc` | 中斷正在串流輸出的內容，或關閉目前彈出視窗／面板 |
| `Esc` × 2 | 輸入框非串流狀態下快速清空已輸入文字 |
| `Ctrl + G` | 呼叫外部 `$EDITOR`（Vim / VS Code）編輯多行長 Prompt |
| `Ctrl + L` | 清空畫面並重新整理終端機顯示 |
| `Ctrl + D` × 2 | 退出 `agy`（輸入框為空時，等同 `/exit`） |

如果需要改鍵位，新增 `~/.gemini/antigravity-cli/keybindings.json`（想恢復預設直接刪掉這個檔案就行）：

```json
{
  "cli.clear_screen": ["ctrl+l"],
  "prompt.insert_newline": ["shift+enter", "ctrl+j"],
  "edit.open_editor": ["ctrl+g"]
}
```

注意三個保護鍵不能停用或重新綁定：`cli.exit`（`Ctrl + D`）、`cli.escape`（`Esc` / `Ctrl + C`）與 `cli.enter`（`Enter`），避免設錯把自己鎖死在 TUI 裡退不出來。

---

## 五、無頭模式（`-p`）：把 `agy` 串接進腳本與 CI

除了開 TUI 互動，`agy` 加上 `-p`（`--print` / `--prompt`）可以直接當作一條普通 Unix 指令放進管線、Git Hook 或 CI 流程裡跑。

它有一個很貼心的輸出分離設計：**最終答案走 `stdout`，進度資訊、警告與診斷日誌走 `stderr`**。所以你可以放心地把 `stdout` 直接餵給 `jq` 或重新導向到檔案，不用擔心混進一堆進度條字元。

> 無頭模式沿用本機已登入憑證，在一台新機器或容器裡跑腳本前，需先完成一次互動式驗證或設定好 `GEMINI_API_KEY`。

### 1. 三種 `--output-format` 怎麼選

| 格式 | `stdout` 輸出內容 | 典型用法 |
| :--- | :--- | :--- |
| `text`（預設） | 純文字回覆 | 寫進 commit 摘要、PR 留言、簡單 Shell 變數指派 |
| `json` | 結束後印出單一完整 JSON 物件 | 下游腳本用 `jq` 取欄位、統計 Token 與耗時 |
| `stream-json` | 逐行輸出 NDJSON 事件串流 | 即時監控工具呼叫與進度，或搭配 `--input-format stream-json` 做多輪程式驅動 |

### 2. 實測：`--output-format json` + `--json-schema`

寫自動化腳本最怕模型「話太多」——明明讓它只輸出 JSON，它偏要在前後包一層 Markdown 程式碼區塊或加一句「好的，以下是結果」。用 `--json-schema` 可以把最終結構鎖死，以下是在本機 `agy v1.5.19` 上實測的真實輸出：

![agy CLI 無頭模式與 JSON Schema 實測輸出](/img/antigravity/02-agy-print-json-demo.webp)

看回傳內容裡兩個特別實用的欄位：
1. **`structured_output`**：只要傳了 `--json-schema`，驗證通過後的純物件會直接掛在 `.structured_output` 下，下游直接 `jq -r '.structured_output.xxx'` 取值，完全不用對 `.response` 做正規表達式清洗。
2. **`conversation_id`**：無頭模式跑完同樣會把工作階段紀錄寫入磁碟。如果 CI 裡的審查腳本回報了一個奇怪的結論，直接把日誌裡的 `conversation_id` 複製下來，在本機輸入 `agy -r <conversation_id>` 就能無縫接上那次上下文繼續追問。

### 3. 放進 CI 時必加的三個保險參數

```bash
# 範例：在 CI 中自動檢查目前分支變動並輸出結構化風險報告
git diff origin/main...HEAD | agy -p "審查 stdin 中的程式碼變動，列出潛在 Bug 與回歸風險" \
  --model gemini-3.8-flash-medium \
  --output-format json \
  --json-schema ./scripts/review-schema.json \
  --print-timeout 90s \
  --disable-slash-commands \
  > review-report.json
```

這三個參數建議直接寫進腳本範本裡：
- **`--print-timeout 90s`**：預設是 `0s`（無限等待），CI 裡不設逾時一旦網路波動或模型陷入無窮迴圈，就會白白耗光 runner 時長。
- **`--disable-slash-commands`**：防止傳進去的 diff、日誌或 PR 描述裡恰好出現 `/xxx` 開頭的內容，被誤當成斜線指令或 Skill 展開。
- **`--model` 明確指定輕量模型**：批次處理與 CI 例行檢查使用 Flash 或低 effort 檔位，速度與成本都更可控。

---

## 系列導覽

- 目錄：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[上手 Google Antigravity（AGY）：四個入口、目錄結構與核心機制](/zh-tw/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)
- 下一篇：[模型選擇、Thinking Levels 與上下文 Token 管理](/zh-tw/2026/11/28/antigravity/03-models-thinking-and-context-budget/)
