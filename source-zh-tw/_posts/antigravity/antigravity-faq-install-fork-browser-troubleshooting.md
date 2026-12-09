---
title: Antigravity FAQ：安裝、/fork 避坑
date: 2026-12-07 19:30:00
updated: 2026-12-07 19:30:00
tags:
  - Antigravity
  - Gemini
  - 工作流與入門
categories:
  - Antigravity 實戰
description: Google Antigravity（AGY）FAQ：安裝登入、/fork 與 /rewind 差異、瀏覽器與編輯器擴充選型、Python SDK 邊界與 Claude Code 對照。
cover: /img/antigravity/faq-troubleshooting-cover.webp
---

把 **Google Antigravity（簡稱 AGY）** 從「嚐鮮裝一下」用到「每天當主力寫程式碼」，踩坑其實高度集中。我翻了翻自己和身邊工程師最常卡關、也最常去搜尋引擎查的問題，主要就落在六件事上：

1. **AGY 到底是什麼？** CLI、2.0 桌面端、IDE、Python SDK 四個工具該先裝哪一個？
2. **安裝與首次登入之後**，怎麼確認 CLI 環境沒設歪、歷史工作階段和權限存在哪？
3. **`/fork` 分岔對話（Fork Chat）到底怎麼用？** 和 `/rewind`、`/compact`、`/swarm` 裡的 `fork` 有什麼差別？
4. **IDE 擴充功能與瀏覽器自動化怎麼選？** Antigravity IDE 內建能力、`agy acp` 編輯器外掛、`/browser` 和 Chrome DevTools MCP 分別做什麼用？
5. **什麼時候該上 Python SDK**，而不是繼續用 `agy -p` 拼 Shell 腳本？
6. **手邊已經在用 Claude Code**，Antigravity 和它到底差在哪、設定能不能無痛搬過來？

這篇不寫長篇大論，直接依 **「問題 → 一句話結論 → 可複製指令 / 避坑表」** 的結構做一份高頻速查手冊；每個主題下面都掛好了本系列對應的深挖文章，查完即用、想展開隨時跳過去。

<!-- more -->

---

## 一、Google Antigravity（AGY）是什麼？四個入口該先裝哪個？

**一句話結論**：Google Antigravity 是 Google 推出的 AI-first 工程化開發平台，`agy` 是它的命令列入口；同一套底層 Agent、規則（Rules）、Skills、Hooks 和 MCP 組態，可以同時跑在 **CLI、2.0 桌面端、IDE、Python SDK** 四個介面上。

不知道第一天從哪下手時，直接依你的主戰場挑一個入口就好，不需要四個全開：

| 入口形態 | 核心定位 | 最適合誰 / 什麼場景 | 延伸深挖 |
| :--- | :--- | :--- | :--- |
| **`agy` CLI** | 輕量終端機互動式 TUI + 無頭 `-p` 腳本模式 | 習慣終端機/tmux、追求最快回應、需要串接 CI/Shell 腳本的工程師 | [agy CLI 安裝與日常工作流](/zh-tw/2026/11/28/antigravity/02-agy-cli-daily-workflow/) |
| **Antigravity 2.0 桌面端** | 獨立 Electron 應用程式，多工作階段並排 + 排程任務 + 輔助面板 | 需要同時盯多個 Agent、手機 Remote Control 遠端核准、管理排程任務 | [Antigravity 2.0 桌面端與遠端控制](/zh-tw/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) |
| **Antigravity IDE** | 基於 VS Code 的獨立 AI-first 編輯器 | 需要 Tab 多行補全、`Cmd+I`/`Ctrl+I` 行內改程式碼 + 側邊欄 Agent 聯動 | [Antigravity IDE 與瀏覽器自動化](/zh-tw/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) |
| **Python SDK** | `google-antigravity` 非同步程式介面 | 把 Agent 嵌進後端服務、自動化評測管線或自研編排器 | [Python SDK 與遷移指南](/zh-tw/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) |

如果你只是想先體驗完整目錄結構與沙盒機制，可以先看 [Google Antigravity（AGY）是什麼？上手架構、四個入口與安裝避坑](/zh-tw/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)。

---

## 二、`agy` 安裝、首次登入與環境健檢速查

**一句話結論**：安裝完 `agy` 後，先跑 `agy install` 對齊環境變數，再用 `agy models` / `agy usage` 確認認證和配額通暢，最後檢查 `~/.gemini/antigravity-cli/settings.json` 是否生效。

剛裝好 CLI 最常遇到的不是「裝不上」，而是認證狀態、模型清單和舊工作階段管理找不到入口。用下面這組實測指令 30 秒完成一次全量自檢：

```bash
# 1. 初始化或修復環境變數與 Shell 整合
agy install

# 2. 核對目前版本、可用參數與子指令
agy --help

# 3. 確認登入狀態有效，並檢視目前帳號可用模型與配額
agy models
agy usage

# 4. 檢視已安裝的 MCP Server 與外掛狀態
agy mcp list
agy plugin list

# 5. 檢視或清理本機歷史工作階段（支援 list / compact / clean）
agy conversations list
```

{% note info %}
**設定檔在哪？記住兩個目錄就夠了**：
- **全域設定**：`~/.gemini/antigravity-cli/settings.json`（CLI 預設行為、模型、核准模式）與 `~/.gemini/config/`（跨專案共用的 `AGENTS.md`、Skills、MCP、Plugins）；
- **專案層級設定**：`<儲存庫根目錄>/.agents/`（只對目前儲存庫生效的 Rules、Skills 和 Hooks，適合直接提交進 Git 讓全團隊共用）。
{% endnote %}

日常啟動時如果不想每次進工作階段都手動切換模式或推理深度，可以直接把參數固定寫在啟動指令裡：

```bash
# 以規劃模式 + 高推理深度啟動，並啟用終端機沙盒
agy --mode plan --effort high --sandbox

# 續接目前目錄最近一次對話（-c 等同 --continue）
agy -c

# 依工作階段 ID 恢復指定歷史對話（-r 等同 --conversation / --resume）
agy -r <conversation-id>
```

---

## 三、`/fork` 分岔對話（Fork Chat）怎麼用？與 `/rewind`、`/compact` 的邊界

**一句話結論**：想保留目前完整上下文、同時安全試探「方案 B」時用 **`/fork`**；單純走偏了想退回幾輪前重來用 **`/rewind`**；上下文快滿但方向正確時用 **`/compact`**。

很多人在搜尋 `antigravity fork chat` 時，其實都遇到了同一個痛點。和 Agent 聊了 20 輪，好不容易把架構背景、錯誤日誌和限制條件全餵進去了，結果前面出現兩條互斥的技術路線。直接改怕把目前好好的上下文弄髒，新開空白工作階段又得把剛才 20 輪背景重新貼一遍。

這就是 `/fork`（別名 `/branch`）存在的意義，它在 Antigravity 裡有**兩層用法**：

1. **單一工作階段內的 `/fork`（TUI / 桌面端）**：從目前輪次原地複製出一條獨立的分支對話，繼承之前全部上下文與已讀檔案紀錄。你在新分支裡大膽嘗試重構方案 B，如果試完發現不如方案 A，直接 `/resume` 切回原工作階段繼續，原主線乾乾淨淨零汙染。
2. **多 Agent `/swarm` 裡的 `fork:"<member>"`**：在 `/swarm` 協作模式下，預設新加的 Worker 是冷啟動的、看不到協調者前面的研究上下文；如果在 `add` 時傳入 `fork:"coordinator"` 或 `fork:"<已有成員名>"`，新 Worker 會直接繼承那個成員的熱上下文繼續並行推進，省掉重複讀儲存庫的 Token 和時間。

三組高頻工作階段控制指令的選型邊界一眼看清：

{% mermaid %}
flowchart TD
    A["長對話遇到分岔口"] --> B{"目前方向對不對？"}
    B -- "方向對了，只是上下文快滿" --> C["/compact 保留重點約束<br/>壓縮歷史騰出 Token 預算"]
    B -- "剛才幾輪改歪了，想撤回重來" --> D["/rewind (/undo)<br/>回退到指定歷史檢查點"]
    B -- "想保留主線，同時試探方案 B" --> E["/fork (/branch)<br/>複製獨立分支並行試錯"]
    E --> F{"方案 B 驗證結果？"}
    F -- "更優" --> G["繼續在分支推進並合併程式碼"]
    F -- "不行" --> H["/resume 切回原主線，零汙染"]
{% endmermaid %}

| 指令 | 別名 | 會不會改寫原工作階段？ | 典型使用時機 |
| :--- | :--- | :--- | :--- |
| `/fork` | `/branch` | **不會**（產生新分支） | 重構二選一、比較兩種 SQL/架構方案、保留研究熱上下文開新線 |
| `/rewind` | `/undo` | 會（回退目前時間線） | Agent 理解偏了、連續兩輪改出無用 diff，直接退回分歧前 |
| `/compact [保留重點]` | — | 會（摺疊早期輪次） | `/context` 顯示上下文接近上限，壓縮舊紀錄但保留關鍵限制 |
| `/resume` | `/switch` | 不會（切換工作階段） | 在原主線和 `/fork` 出來的分支工作階段之間來回切換 |

{% note warning %}
**一個容易踩的小坑**：`/fork` 複製的是**對話上下文（歷史訊息與認知狀態）**，不是 Git 工作區檔案！如果在分支 A 裡已經改了一半磁碟檔案、又想切回原工作階段試方案 B，記得搭配 `git stash` / `git worktree`，或在 `/swarm` 裡給並行寫程式碼的 Worker 指定 `workspace:"share"` / `workspace:"branch"` 隔離工作副本。
{% endnote %}

想進一步看 `/swarm`、Subagents 與多工作階段編排細節，可以看 [多 Agent 協作：Subagents、/swarm 與 Workflow 腳本](/zh-tw/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)。

---

## 四、IDE 擴充功能與瀏覽器自動化怎麼選？（Browser Extension / `/browser` / Chrome DevTools MCP）

**一句話結論**：在 Antigravity 生態裡，「擴充功能」分兩類——**編輯器端**用 Antigravity IDE 或 `agy acp` 接進 VS Code / JetBrains / Zed；**瀏覽器端**輕度查閱用內建 `/browser` + Browser Allowlist，自動化斷言/截圖/Lighthouse 驗收用 **Chrome DevTools MCP**。

這是英文和中文搜尋裡最容易混為一談的區域（例如搜尋 `antigravity ide browser`、`antigravity browser extension`、`how to use extensions in antigravity`）。把兩條線拆開，馬上就不會搞混：

### 1. 編輯器外掛怎麼接？（不想換掉 VS Code / JetBrains / Zed）

- **直接用 Antigravity IDE**：開箱內建 Tab 補全、`Cmd+I` / `Ctrl+I` 行內指令和側邊欄 Agent，自動讀取專案裡的 `.agents/` 設定。
- **保留自己原有的編輯器**：透過 **`agy acp`**（Agent Client Protocol 標準 stdio 協定）把同一套 Antigravity 引擎掛進 VS Code、JetBrains、Zed 等主流編輯器；之前設好的 `~/.gemini/config/AGENTS.md`、Skills 和 MCP 全都能直接沿用，不用在每個編輯器裡重設一遍。

### 2. 瀏覽器自動化與擴充功能怎麼選？

| 方案 | 適合做什麼 | 隔離與安全邊界 |
| :--- | :--- | :--- |
| **內建 `/browser` 指令** | 臨時開啟文件頁、快速檢視本機頁面或錯誤訊息 | 搭配 Antigravity 2.0 設定裡的 **Browser Allowlist** 限制可存取網域 |
| **Chrome DevTools MCP** | 可重複的前端驗收：DOM 斷言（`evaluate_script`）、主控台錯誤、網路 4xx/5xx、Lighthouse / Performance Trace | 需要乾淨無登入狀態環境時，給 `new_page` 傳 `isolatedContext` 參數 |
| **工作階段分頁群組擴充功能（`browser-tab-group`）** | 防止 Agent 開啟的除錯頁和自己日常 Chrome 分頁混在一起 | 透過本機輕量擴充功能自動依工作階段標題歸入獨立 Tab Group，驗完統一關閉 |

如果你常同時開多個 `agy` 工作階段操控瀏覽器、或踩過延遲載入圖片誤報、分頁被搶佔干擾的坑，可以直接看這兩篇實戰拆解：
- [Antigravity IDE、瀏覽器擴充功能與主流編輯器外掛指南](/zh-tw/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
- [多工作階段並行控 Chrome 不打架：分頁歸屬隔離與桌面輸入互斥](/zh-tw/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)

---

## 五、無頭腳本 `agy -p` 還是 Python SDK？怎麼選不重工

**一句話結論**：CI 管線、單步程式碼審查、Git Hook 門禁優先用 **`agy -p --output-format json`**（零相依、5 分鐘上線）；只有當你需要在 Python 後端服務裡**長生命週期託管工作階段、按步消費串流事件或動態註冊記憶體層級自訂工具**時，再上 `google-antigravity` Python SDK。

下面是一條在 CI 或排程腳本裡最穩的 `agy -p` 範本（搭配 `--output-format json` 和 `--print-timeout`，避免腳本無限掛住）：

```bash
# 無頭單次執行：強制 JSON 輸出 + 120 秒逾時保底 + 停用斜線指令展開
agy -p "檢查 git diff 中的潛在空指標風險，回傳風險清單" \
  --output-format json \
  --print-timeout 120s \
  --disable-slash-commands
```

什麼時候才需要切到 Python SDK？滿足下面任一條再切換：
1. 要把 Agent 嵌入 FastAPI / 排程調度服務，持續沿用工作階段上下文而不是每次冷啟動程序；
2. 需要用程式碼精確控制 `CapabilitiesConfig` 權限邊界，並即時串流處理 `thoughts` 與 `tool_calls`；
3. 需要把 Python 程序裡的記憶體物件、資料庫連線池直接暴露成 Agent 工具，不想再多維護一個獨立 MCP 程序。

完整非同步生命週期程式碼與避坑細節見 [Python SDK 開發與從 Claude Code 遷移指南](/zh-tw/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)。

---

## 六、已經習慣了 Claude Code，和 Google Antigravity（AGY）怎麼對照？

**一句話結論**：兩者的核心工程理念高度相通（都是 Rules + Skills + Hooks + MCP + Subagents），不需要二選一打掉重練；記住下面這張概念對照表，10 分鐘就能流暢雙開並用或遷移。

| 能力維度 | Claude Code | Google Antigravity（AGY） | 遷移注意事項 |
| :--- | :--- | :--- | :--- |
| **專案層級指令檔** | `CLAUDE.md` | `AGENTS.md` / `GEMINI.md` / `.agents/rules/` | 把通用架構約定抽到 `AGENTS.md`，兩套工具都能直接讀 |
| **漸進載入能力包** | `.claude/skills/` | `.agents/skills/` 與 `~/.gemini/config/skills/` | `SKILL.md` 結構幾乎一致，只需核對工具名稱差異 |
| **生命週期鉤子** | `.claude/settings.json` (`hooks`) | `hooks.json`（支援事件攔截與覆寫） | 詳見 [雙協定 Hooks 工程化隔離實戰](/zh-tw/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) |
| **無頭批次處理** | `claude -p --output-format json` | `agy -p --output-format json` | 均支援 `stream-json` 與 `--json-schema` 結構化輸出 |
| **多 Agent 編排** | Subagents / Agent Teams | Subagents + `/swarm` + `run_workflow`（Python 編排） | 複雜批次扇出任務直接用 `run_workflow` 程式碼編排更穩 |
| **排程與遠端控制** | Scheduled Tasks / Remote Control | 2.0 Scheduled Tasks + `agy remote-control` | Linux 下可託管為 `systemd` 使用者服務常駐 |

如果你正在評估兩套工具的深度選型、配額分工以及同儲存庫下 `AGENTS.md` + `CLAUDE.md` 共存，可以看這兩篇配套專題。[Google Antigravity（AGY）vs Claude Code 實戰選型與雙工具協作指南](/zh-tw/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) 與 [一套規範驅動雙工具：AGENTS.md、Skills 與 MCP 跨工具複用架構](/zh-tw/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) 已寫全方案；想速查 Claude Code 錯誤可直接看 [Claude Code 高頻故障排除 FAQ](/zh-tw/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/)，或翻閱本站的 [Claude Code 完整指南系列（32 篇）](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/) 與 [Google Antigravity 實戰系列（15 篇）](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)。

---

## 七、排錯自查清單（出問題時先依順序跑這 4 步）

遇到 Agent 突然不按規則走、MCP 連不上、或權限彈窗異常時，依下面 4 步排查能解決 90% 的問題：

1. **看上下文與載入狀態**：在 TUI 裡輸入 `/context` 核對規則是否真的被載入、Token 是否接近上限（超載了先帶重點 `/compact` 或 `/fork`）。
2. **查權限與沙盒攔截**：確認是不是被終端機沙盒擋掉了外網或目錄外寫入操作；只對確實需要放行的單條指令授權，不要一上來就開 `--dangerously-skip-permissions`。
3. **查外掛與 MCP 健康度**：在終端機跑 `agy mcp list` 和 `agy plugin list`，確認目標服務沒有被停用或啟動錯誤。
4. **先看版本與變更日誌**：遇到新指令或行為變化，直接跑 `agy changelog` 檢視最新變動，必要時執行 `agy update` 升級到最新穩定版。

這篇 FAQ 會隨著 `agy` 版本演進持續維護。如果還沒釐清 CLI、2.0 桌面端、IDE 和 Python SDK 四入口怎麼選，可以先看 [Google Antigravity（AGY）是什麼？四入口選型與目錄架構](/zh-tw/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)，再順著 [Google Antigravity（AGY）入門到工程化 15 篇完整目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/) 依需求查漏補缺。
