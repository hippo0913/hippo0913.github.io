---
title: Google Antigravity（AGY）實戰筆記 · 目錄
date: 2026-11-28 16:00:00
updated: 2026-11-28 20:05:00
tags:
  - Antigravity
  - Gemini
  - 工作流與入門
categories:
  - Antigravity 實戰
series: antigravity
series_index: 0
sticky: 30
description: Google Antigravity（AGY）15 篇單層實戰連載目錄：完整對齊官網手冊模組，以 agy CLI 為主線，涵蓋模型與上下文預算、核心斜線指令、Rules/Skills/Hooks/MCP/Plugins 客製化、多 Agent 與 Sidecars、桌面端/IDE/瀏覽器、安全沙盒及 Python SDK。
cover: /img/antigravity/series-cover.webp
---

這是一個單獨開的 **Google Antigravity（AGY）** 系列，和站內之前的 Claude Code 系列完全分開。

平時主力用 `agy` CLI，也會搭配 Antigravity 2.0 桌面端、IDE 與 Python SDK。整個系列採用**單層 15 篇結構**，依 `antigravity.google/docs/` 官網手冊的 5 大模組逐一對齊，每篇結合本機實測輸出、設定寫法與踩過的坑，盡量配上架構圖、流程圖或真實終端機圖，方便平時當作中文手冊隨時翻查。

<!-- more -->

---

## 連載路線

15 篇拆成 5 個階段：先打通上手、CLI、模型上下文與內建工作流指令，中間集中拆解 5 大客製化擴充，再往下展開多 Agent 自動化、多端與瀏覽器整合，最後落到權限沙盒與 Python SDK：

{% mermaid %}
flowchart TD
    S0["#0 系列目錄（目前頁面）"] --> S1["#1 上手 AGY：四個入口與目錄結構"]
    S1 --> S2["#2 agy CLI 日常工作流與高頻指令"]
    S2 --> S3["#3 模型選擇、Thinking Levels 與上下文管理"]
    S3 --> S4["#4 核心工作流指令：/plan /learn /goal /grill-me /boost"]

    subgraph CUSTOM["客製化與擴充體系"]
        S5["#5 Rules：AGENTS.md / GEMINI.md 與預算"]
        S6["#6 Skills：SKILL.md 漸進載入"]
        S7["#7 Hooks：hooks.json 攔截與改寫"]
        S8["#8 MCP 與 MCP Apps"]
        S9["#9 Plugins 與團隊組態共享"]
    end

    S4 --> S5
    S5 --> S6
    S6 --> S7
    S7 --> S8
    S8 --> S9

    subgraph AUTO["多 Agent 與背景自動化"]
        S10["#10 Subagents / Swarm / Python Workflows"]
        S11["#11 Sidecars 與 /schedule 排程任務"]
    end

    subgraph SURFACE["多端與瀏覽器"]
        S12["#12 Antigravity 2.0 與 Remote Control"]
        S13["#13 IDE、主流編輯器擴充功能與瀏覽器自動化"]
    end

    S9 --> S10
    S10 --> S11
    S1 --> S12
    S12 --> S13

    S11 --> S14["#14 權限引擎、終端機沙盒與企業策略治理"]
    S13 --> S14
    S14 --> S15["#15 Python SDK 與 Claude Code 完整遷移對照"]
{% endmermaid %}

---

## 文章目錄

### 一、上手與核心機制

| # | 文章 | 對齊官網模組與主要內容 | 狀態 |
| :-: | :--- | :--- | :-: |
| 01 | [上手 Google Antigravity（AGY）：四個入口、目錄結構與核心機制](/zh-tw/2026/11/28/antigravity/01-antigravity-overview-and-architecture/) | `overview` / `getting-started`：四個產品形態選型、`/plan` 工作流、目錄結構、沙盒判定與 Claude Code 對照 | ✅ 已發佈 |
| 02 | [`agy` CLI 日常工作流與高頻指令](/zh-tw/2026/11/28/antigravity/02-agy-cli-daily-workflow/) | `cli/reference` / `cli/best-practices`：驗證與 `settings.json`、`@`/`!`、模式與檔位、`-p` 無頭模式與 JSON Schema | ✅ 已發佈 |
| 03 | [模型選擇、Thinking Levels 與上下文 Token 管理](/zh-tw/2026/11/28/antigravity/03-models-thinking-and-context-budget/) | `models` / `learn/context-and-tokens`：`agy models`、思考深度檔位、Orchestrator 多模型、`/context` 與 `/compact`、MCP 延遲載入 | ✅ 已發佈 |
| 04 | [核心工作流指令：`/plan`、`/learn`、`/goal`、`/grill-me` 與 `/boost`](/zh-tw/2026/11/28/antigravity/04-core-workflow-slash-commands/) | `commands/*` / `commands/learn`：高價值斜線指令觸發邊界、`/learn` 自動沉澱規則與 Skill、長時任務與深度審查實戰 | ✅ 已發佈 |

### 二、客製化與擴充體系

| # | 文章 | 對齊官網模組與主要內容 | 狀態 |
| :-: | :--- | :--- | :-: |
| 05 | [Rules：`AGENTS.md` / `GEMINI.md` 分層發現與上下文預算](/zh-tw/2026/11/28/antigravity/05-rules-agents-md-and-budget/) | `rules`：向上走訪至 Git 根目錄、`.agents/rules/`、24 KB 單檔上限、20,000 Token 預算與降級機制、寫法避坑 | ✅ 已發佈 |
| 06 | [Skills：`SKILL.md` 漸進載入與自訂流程包](/zh-tw/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) | `skills`：漸進式揭露原理、`SKILL.md` + `scripts/` + `references/` 目錄規範、從零封裝專案 Skill | ✅ 已發佈 |
| 07 | [Hooks：用 `hooks.json` 做生命週期攔截與參數改寫](/zh-tw/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/) | `hooks`：生命週期事件、`PreToolUse` 阻斷與 `overwrite` 改寫、`Stop` 鉤子與 `continuationActive` 防無窮迴圈 | ✅ 已發佈 |
| 08 | [MCP 與 MCP Apps：外部工具整合與 `ui://` 內嵌介面](/zh-tw/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) | `mcp` + MCP Apps：Stdio / Streamable HTTP、`mcp_config.json` 設定、工具延遲載入與 `ui://` 互動式內嵌檢視 | ✅ 已發佈 |
| 09 | [Plugins 與團隊共享：`plugin.json`、Marketplace 與組態繼承](/zh-tw/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/) | `plugins` + `json_configs`：`plugin.json` 清單、`agy plugin install`、`skills.json`/`plugins.json` 繼承過濾與外部匯入 | ✅ 已發佈 |

### 三、多 Agent 與背景自動化

| # | 文章 | 對齊官網模組與主要內容 | 狀態 |
| :-: | :--- | :--- | :-: |
| 10 | [多 Agent 編排：Subagents、`/swarm` 與 Python Workflows](/zh-tw/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/) | `subagents` / `/swarm` / `run_workflow`：三種編排模式取捨、`inherit`/`branch`/`share` 工作區隔離、扇出腳本實戰 | ✅ 已發佈 |
| 11 | [Sidecars 與排程任務：`/schedule`、`/automation` 與 `sidecar.json`](/zh-tw/2026/11/28/antigravity/11-sidecars-schedule-and-automations/) | `sidecars` / `/schedule` / `/automation`：Cron 與一次性計時器、背景常駐服務組態與生命週期管理 | ✅ 已發佈 |

### 四、多端介面與瀏覽器整合

| # | 文章 | 對齊官網模組與主要內容 | 狀態 |
| :-: | :--- | :--- | :-: |
| 12 | [Antigravity 2.0 桌面端與 Remote Control 遠端控制](/zh-tw/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) | Antigravity App + Remote Control：側邊欄與輔助面板、並行工作階段管理、行動端與瀏覽器遠端接管本機工作階段 | ✅ 已發佈 |
| 13 | [Antigravity IDE、主流編輯器擴充功能與瀏覽器自動化](/zh-tw/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) | `ide/*` / `ide/extensions` / `ide/browser`：Tab/Inline/Agent 三模態、VS Code/JetBrains/Zed/Xcode 擴充功能、內建瀏覽器與 Chrome DevTools MCP | ✅ 已發佈 |

### 五、安全隔離與二次開發

| # | 文章 | 對齊官網模組與主要內容 | 狀態 |
| :-: | :--- | :--- | :-: |
| 14 | [權限引擎、OS 終端機沙盒與企業策略治理](/zh-tw/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/) | `permissions` / `sandbox` + Enterprise：`Deny > Ask > Allow` 規則樹、Linux/macOS/Windows 沙盒、Gemini Enterprise 與 `admin_settings.json` | ✅ 已發佈 |
| 15 | [Python SDK 二次開發與 Claude Code 完整遷移對照](/zh-tw/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) | Antigravity SDK + `getting-started` 遷移：`google-antigravity` 非同步串流讀取 `thoughts`/`tool_calls`、從 Claude Code 無痛遷移清單 | ✅ 已發佈 |

---

## 怎麼讀比較省時間

- **剛裝好 `agy`**：先看 `#1` → `#2` → `#3` → `#4`，日常互動、省 Token 與核心指令都能用順。
- **想接進團隊儲存庫**：重點看 `#5`（Rules）、`#6`（Skills）、`#7`（Hooks）、`#9`（Plugins 共享）與 `#14`（權限與沙盒）。
- **做前端 / 全端自動化**：看 `#8`（MCP Apps）、`#10`（多 Agent）與 `#13`（瀏覽器自動化）。
- **從 Claude Code 轉過來**：先翻 `#1` 的概念對照表，再重點看 `#5`、`#7`、`#9` 與 `#15` 遷移清單。

---

## 姊妹專欄 · 工程化實戰

如果你想跳過基礎概念，直接看 `agy` CLI 在多儲存庫隔離、SSH、重型 MCP 延遲載入、Chrome 工作階段分頁群組與跨機備份裡的真實腳本與踩坑覆盤，可以繼續閱讀已完結的姊妹系列：

- 👉 [Google Antigravity（AGY）工程化實戰 · 目錄（共 6 篇）](/zh-tw/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 👉 [Google Antigravity（AGY）高頻實戰 FAQ：安裝登入、/fork、Browser Extension 與多工作階段避坑](/zh-tw/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 👉 [Google Antigravity（AGY）vs Claude Code 實戰選型與雙工具協作指南](/zh-tw/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)

👉 第一篇：[上手 Google Antigravity（AGY）：四個入口、目錄結構與核心機制](/zh-tw/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)

---

*更新紀錄：2026-11-28 開坑發佈目錄與 #1、#2；對齊 Antigravity 官網手冊擴展為 15 篇單層路線，現已全部完結（#1~#15 全部已發佈）。*
