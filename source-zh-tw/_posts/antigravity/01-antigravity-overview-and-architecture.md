---
title: Google Antigravity（AGY）是什麼？
date: 2026-11-28 16:10:00
updated: 2026-11-28 16:15:00
tags:
  - Antigravity
  - Gemini
  - 工作流與入門
categories:
  - Antigravity 實戰
series: antigravity
series_index: 1
description: Google Antigravity（AGY）是 AI 程式開發 Agent：解析 CLI、桌面端、IDE 與 SDK 四入口選型、.agents 目錄與 Claude Code 對照。
cover: /img/antigravity/01-overview-cover.webp
---

**Google Antigravity（簡稱 AGY）**是 Google 推出的多形態 AI 程式開發 Agent 套件，提供 `agy` CLI、Antigravity 2.0 桌面端、Antigravity IDE 與 Python SDK 四個入口，底層共用同一套工具呼叫、沙箱權限與 `.agents/` 擴充體系。

剛開始上手 AGY，最容易讓人摸不著頭緒的通常不是「怎麼對話」，而是這四件事：

1. 官方一口氣給了四個產品形態（CLI、2.0 桌面端、IDE、Python SDK），日常到底該開哪個？
2. 設定檔為什麼分散在 `.agents/`、`~/.gemini/config/`、`~/.gemini/antigravity-cli/` 好幾個地方？
3. Rules、Skills、Hooks、MCP、Plugins 一大堆概念，第一天到底要先設定哪幾個？
4. 執行指令時動不動提到 Sandbox（沙箱）與核准規則，它到底會攔什麼、放行什麼？

這篇把這四個問題一次釐清。不堆砌概念，只講真正用得上的結構、取捨與實測指令。

<!-- more -->

---

## 一、四個入口，共用同一套底層

Antigravity 比較省心的一點在於，它的四個形態底下是同一套 Agent 執行核心（負責呼叫工具、管理上下文、執行沙箱、載入擴充），設定也是互通的。先看整體分層：

![Google Antigravity（AGY）四層結構總覽](/img/antigravity/01-ecosystem-architecture.webp)

具體到每天怎麼選這四個入口，其實分工非常明確：

| 入口 | 它的用途 | 什麼時候用它 |
| :--- | :--- | :--- |
| **`agy` CLI** | 終端機裡的命令列主力，支援互動式 TUI 與 `-p` 非互動模式 | **日常寫程式碼、SSH 連伺服器、寫 CI 腳本**。啟動最快，本系列以它為主 |
| **Antigravity 2.0** | 獨立 Electron 桌面端，內建多專案切換、排程任務與右側輔助面板 | **同時盯好幾個儲存庫**，或需要查看背景 Subagents、Artifacts、終端機清單時 |
| **Antigravity IDE** | 基於 VS Code 改造的 AI-First 編輯器 | 習慣邊寫邊用 **Tab 補全**（含跨行 diff 預測）與 **`Cmd+I` 選取局部改程式碼** |
| **Python SDK** | `pip install google-antigravity`，在程式碼裡啟動非同步 Agent | 批次執行程式碼審查、自動化評測，或需要在程式裡攔截 `thoughts` / `tool_calls` |

**我的建議**：第一天別四個全裝全學。平時習慣終端機和 Vim/VS Code 的，直接裝 `agy` CLI 跑起來就夠了；之後有並行多專案需求再開 Antigravity 2.0——專案裡的 `.agents/` 與全域 `~/.gemini/config/` 兩邊自動互通，不用重複設定。

---

## 二、怎麼用才不容易翻車：先 `/plan`，再改程式碼

用終端機 Agent 寫程式碼，最常見的翻車方式是：丟過去一句大需求，它二話不說改了十幾個檔案，跑完才發現思路從第一步就偏了，還得 `git reset` 重來。

Antigravity 把複雜任務拆成了 **探索 → 規劃 → 執行 → 驗證** 四步，核心機制就是內建的 `/plan` 模式與 **Artifacts（過程文件，例如方案書 `implementation_plan.md` 與驗收紀錄 `walkthrough.md`）**：

{% mermaid %}
flowchart TD
    U["1. 提需求"] --> E["2. 探索：先讀程式碼與設定，不直接改檔案"]
    E --> P["3. /plan 規劃：輸出 Implementation Plan 文件"]
    P --> R{"4. 人工審閱方案"}
    R -- "方向不對 / 補約束" --> P
    R -- "確認沒問題" --> X["5. 執行：改程式碼 + 沙箱裡跑指令"]
    X --> V{"6. 本機驗證：跑單元測試 / 建置 / 看頁面"}
    V -- "有錯誤，繼續修" --> X
    V -- "驗證通過" --> W["7. 輸出 Walkthrough 總結"]
{% endmermaid %}

實際用下來，有兩個習慣比寫長 Prompt 管用得多：

1. **改動超過 3 個檔案，先輸入 `/plan`**：讓它把打算動哪些檔案、怎麼改、怎麼驗證先寫出來。方案裡改一句話，比還原一大堆程式碼省事十倍。
2. **明確告訴它「跑什麼指令算過」**：例如「改完跑 `pytest tests/api/`」或「跑 `yarn build` 確認沒出錯」。只要有本機可執行的驗證指令，Agent 自己就能把大部分常見語法錯誤與回歸問題自行修到好。

---

## 三、客製化目錄怎麼分？第一天該設哪些？

第一次翻 Antigravity 文件，最容易頭暈的就是目錄位置。先把路徑記熟，後面就不會亂：

- **專案層級（提交進 Git，團隊共用）**：儲存庫裡的 `AGENTS.md` / `GEMINI.md`，以及 `.agents/` 目錄（也相容 `.agent/`、`_agents/`、`_agent/`）。Agent 會從目前工作目錄一路往上找到 Git 根目錄，沿途規則自動合併去重。
- **本機全域（所有專案共用）**：`~/.gemini/config/`（放全域 Rules、Skills、Hooks、MCP、Plugins）。
- **CLI 自身設定**：`~/.gemini/antigravity-cli/settings.json`（模型、權限、終端機行為等）。

同名設定發生衝突時，優先順序是：**目前專案目錄 > 專案 `skills.json`/`plugins.json` 明確宣告 > 本機全域 `~/.gemini/config/` > 內建預設**。

### 六種擴充機制，不用一開始全設定

| 機制 | 放哪 / 檔名 | 什麼時候載入 | 實際用途 |
| :--- | :--- | :--- | :--- |
| **Rules** | `AGENTS.md` / `GEMINI.md` | 自動探索；單檔上限 `24 KB`，共享 `20,000 tokens` 預算（超限自動降級成路徑指標依需求讀取） | 寫專案目錄說明、程式碼風格、溝通語言、禁止踩的紅線 |
| **Skills** | `.agents/skills/<name>/SKILL.md` | **依需求載入**（平時只放名稱與一句簡介，命中場景才讀全文與 `scripts/`） | 封裝固定 SOP，例如發版檢查、寫單元測試、提 PR |
| **Hooks** | `.agents/hooks.json` | 在 6 個生命週期節點由程式碼強制執行（`SessionStart` / `PreToolUse` / `PostToolUse` / `PreInvocation` / `PostInvocation` / `Stop`） | 攔截危險指令、改完程式碼自動跑 lint、改寫工具參數（`overwrite`） |
| **MCP** | `mcp_config.json` | 工作階段啟動時連線服務，支援本機 **Stdio** 與遠端 **Streamable HTTP** | 串接資料庫、Jira、Chrome DevTools、內部 API |
| **Plugins** | `.agents/plugins/<name>/plugin.json` | 啟用外掛時整包載入 | 把上面四樣打成一個套件，跨專案 / 跨團隊分發 |
| **多 Agent** | Subagents / `/swarm` / `run_workflow` | 遇到研究調查或大型拆解任務時手動或自動觸發 | 隔離上下文、並行改多模組，支援 `inherit`/`branch`/`share` 工作區模式 |

面對一個具體需求不知道該放哪，照這張圖走一遍就行：

{% mermaid %}
flowchart LR
    Q0["客製化需求"] --> Q1{"必須硬攔截?"}
    Q1 -- "是" --> A_HOOK["Hooks<br/>hooks.json"]
    Q1 -- "否" --> Q2{"全工作階段常駐?"}
    Q2 -- "是" --> A_RULE["Rules<br/>AGENTS.md"]
    Q2 -- "否" --> Q3{"特定流程 / 外部工具?"}
    Q3 -- "流程 SOP" --> A_SKILL["Skills<br/>SKILL.md"]
    Q3 -- "外部服務" --> A_MCP["MCP<br/>mcp_config.json"]
    Q3 -- "並行隔離" --> A_MULTI["Subagents / Swarm"]
    Q3 -- "臨時任務" --> A_BASE["直接對話 + /plan"]

    A_HOOK -.->|"團隊打包"| A_PLUGIN["Plugin"]
    A_RULE -.-> A_PLUGIN
    A_SKILL -.-> A_PLUGIN
    A_MCP -.-> A_PLUGIN
{% endmermaid %}

**上手取捨**：第一週其實只要管 **Rules（寫個簡短的 `AGENTS.md`）** 就夠了；重複執行過三次以上的流程再抽成 **Skill**；真的遇到模型老是忘記，或涉及刪資料庫 / 推送程式碼的硬性限制，再上 **Hooks**。沒必要第一天就急著研究 Plugins 與多 Agent。

---

## 四、沙箱與權限：怎麼防止它亂搞，又不至於天天點確認

讓 Agent 自己跑 Shell 指令，最容易讓人兩難的是兩件事：
- 全部放行，怕它順手 `rm -rf` 或改了專案外的設定；
- 每次都跳出視窗確認，它每跑一句 `ls`、`git status` 都要你按 Enter，煩到不想用。

Antigravity 的解法分三層：先過 `PreToolUse` Hook（如果有設定），再過權限規則引擎（優先順序嚴格為 **`Deny > Ask > Allow`**），最後把指令丟進作業系統原生的 **Terminal Sandbox**（Linux 用 Kernel Namespaces，macOS 用 Seatbelt `sandbox-exec`）——沙箱裡只能動目前工作區和暫存快取，預設斷網，所以安全指令可以直接自動跑完，不打擾你；只有需要出沙箱（例如連網安裝套件、SSH 推送、改工作區外檔案）時才跳出視窗問你。

一次指令從模型發起到執行，走的執行流程如下：

{% mermaid %}
sequenceDiagram
    participant M as Gemini Agent
    participant H as PreToolUse Hook
    participant P as 權限引擎<br/>(Deny > Ask > Allow)
    participant S as Terminal Sandbox<br/>(Namespace / Seatbelt)
    participant U as 你

    M->>H: 請求執行 run_command
    alt Hook 回傳 deny
        H-->>M: 直接攔下並附原因
    else Hook 放行或 overwrite 改寫參數
        H->>P: 驗證指令、路徑與網路策略
        alt 命中 Deny
            P-->>M: 拒絕執行
        else 命中 Allow 或沙箱內自動放行
            P->>S: 在隔離沙箱裡執行指令
            S-->>M: 回傳輸出與結束代碼
        else 命中 Ask 或需要沙箱外權限
            P->>U: 跳出核准提示（可依指令前綴 Always Allow）
            U-->>P: 核准 / 拒絕
            P-->>M: 執行或回傳拒絕
        end
    end
{% endmermaid %}

預設模式有四種：**Default**（預設推薦：沙箱內自動跑，出沙箱詢問）、**Auto**（常見可逆指令沙箱外也自動放行）、**Request Review**（關沙箱、逐條確認）、**Turbo**（全放行）。全域設成 Default，再針對個別信任儲存庫單獨覆寫，用起來最順手。

---

## 五、`agy` CLI 實測：日常真正會用的指令

下面是本機 Linux 環境實測 `agy v1.5.18` 的完整 `agy --version` 與 `agy --help` 輸出：

![本機 agy v1.5.18 真實終端機輸出](/img/antigravity/01-agy-cli-help.webp)

參數看著不少，但日常真正高頻用到的就下面這幾組：

### 1. 日常啟動與接續對話

```bash
# 在專案根目錄啟動
agy

# 繼續上一次對話（--continue 的縮寫）
agy -c

# 依工作階段 ID 恢復歷史對話
agy -r <conversation-id>

# 啟動直接進入規劃模式，把推理層級調高
agy --mode plan --effort high

# 順手把關聯儲存庫也掛進上下文（可以寫多個）
agy --add-dir ../shared-proto
```

### 2. 寫腳本或接進 CI（非互動模式）

```bash
# 單次跑完直接輸出結果，不進入互動介面
agy -p "檢查目前分支相對於 main 的改動，列出可能的回歸風險"

# 強制依 JSON Schema 回傳，方便後面用 jq 或腳本解析
agy -p "檢查 package.json 相依套件風險" \
  --output-format json \
  --json-schema ./audit-schema.json
```

### 3. 進到 TUI 裡最順手的幾個按鍵 / 斜線指令

- `@`：補全檔案路徑、目錄、歷史工作階段、規則或 MCP 工具。直接 `@src/router.ts` 比複製貼上省 Token 也準確得多。
- `!`：開頭加 `!` 直接跑本機指令（例如 `!git status`），不用切換視窗。
- `/plan`：先出方案文件，你看完點選核准再動手改程式碼。
- `/diff`：在終端機裡直接看改動差異。
- `/compact`：工作階段聊長了主動壓縮一下上下文。
- `/rewind` / `/fork`：走偏了直接回退，或從目前節點分叉出新工作階段試另一種方案。

### 4. 管理擴充的子指令

```bash
agy mcp list        # 查看目前連線了哪些 MCP 服務
agy plugin list     # 查看已安裝外掛與啟停狀態
agy models          # 查看可用模型
agy agents          # 查看自訂 Agent 清單
```

---

## 六、如果你用過 Claude Code，直接看這張對照表

之前用過 Claude Code 的話，概念基本都能一一對應上，不用從頭記：

| 項目 | Claude Code | Antigravity（AGY） | 實際用起來的差別 |
| :--- | :--- | :--- | :--- |
| 專案規則 | `CLAUDE.md` | `AGENTS.md` / `GEMINI.md` | AGY 從目前目錄一路向上合併，且規則有獨立 20k Token 預算 |
| 專案客製化目錄 | `.claude/` | `.agents/`（相容 `.agent/`） | Rules / Skills / Hooks / Plugins 全放裡面 |
| 全域設定 | `~/.claude/` | `~/.gemini/config/`（擴充）<br/>`~/.gemini/antigravity-cli/`（CLI） | 擴充目錄在 CLI / 2.0 / IDE 之間共用 |
| Skills | `.claude/skills/*/SKILL.md` | `.agents/skills/*/SKILL.md` | 寫法幾乎一致，都是漸進式依需求載入 |
| Hooks | 在 `.claude/settings.json` 裡設定 | `.agents/hooks.json` | AGY 多了 `PreInvocation` / `PostInvocation` 與參數 `overwrite` |
| MCP 設定 | `.mcp.json` / `settings.json` | `~/.gemini/config/mcp_config.json` 或放外掛裡 | 支援 Stdio 與 Streamable HTTP（不支援舊版獨立 SSE） |
| 外掛相容 | `.claude-plugin/plugin.json` | `plugins/<name>/plugin.json` | **`agy plugin import`（本機遷移）與 `install`（市集 / 儲存庫安裝）支援匯入 Claude Code 擴充** |
| 多 Agent | Subagents / Teams | Subagents + `/swarm` + `run_workflow` | 原生支援 `inherit`/`branch`/`share` 工作區與 Python 編排腳本 |

有兩個剛切過來最容易踩的坑先提一下：
1. AGY 的 Hook 輸入輸出 JSON 鍵名全是 **camelCase**（例如 `conversationId`、`transcriptPath`、`toolCall`），別依 snake_case 去取欄位；
2. 原生 Antigravity 外掛的 `hooks.json` 必須直接放在外掛根目錄（`<plugin>/hooks.json`），放 `hooks/` 子目錄裡執行期不會掃描到。

### 新手最常問的 3 個問題

- **Google Antigravity（AGY）到底是什麼？** 它是 Google 官方推出的 AI 程式開發 Agent 套件，將終端機 CLI、2.0 桌面端、AI-First IDE 與 Python SDK 統一在 `.agents/` 與 `~/.gemini/config/` 同一套規則與擴充機制下，支援沙箱執行、MCP、Hooks 與多 Agent 編排。
- **四個入口第一天該裝哪一個？** 日常寫程式碼、連 SSH 或跑腳本直接裝 `agy` CLI 即可；需要同時管理多個儲存庫與背景任務時再開 Antigravity 2.0 桌面端，兩邊設定完全互通，不用重複折騰。
- **從 Claude Code 切過來要重寫所有設定嗎？** 不用。Rules、Skills 與 Hooks 概念一一對應，且 `agy plugin import` 支援直接匯入現成的 Claude Code 外掛與擴充。

---

## 系列導覽

- 目錄：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
- 下一篇：[agy CLI 日常工作流與高頻指令](/zh-tw/2026/11/28/antigravity/02-agy-cli-daily-workflow/)
