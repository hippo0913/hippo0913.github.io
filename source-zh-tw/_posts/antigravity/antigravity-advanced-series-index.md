---
title: Google Antigravity（AGY）工程化實戰 · 目錄
date: 2026-11-28 17:20:00
updated: 2026-12-09 13:30:00
tags:
  - Antigravity
  - Gemini
  - 工程化實戰
categories:
  - Antigravity 實戰
series: antigravity-advanced
series_index: 0
sticky: 40
description: Google Antigravity（AGY）本機與專案級工程化實戰連載目錄：涵蓋 agyr 啟動器與工作階段隔離、六色標題列與失焦通知、MCP 延遲載入與 Chrome 分頁歸屬隔離、實體桌面互斥鎖、專案級極速品質門禁、三外掛架構與跨機按需啟停。
cover: /img/antigravity/adv-series-cover.webp
---

另一個系列 [Google Antigravity（AGY）實戰筆記](/zh-tw/2026/11/28/antigravity/antigravity-series-index/) 介紹的是官方功能與基礎用法。但當你真正把 `agy` CLI 放進日常多儲存庫、SSH 遠端開發、多終端機分割視窗的環境裡跑上幾週，預設設定很快就會浮現一堆順手與否的小毛病：

- SSH 連進開發機每次都要重新走 OOB 登入；
- 多個專案儲存庫來回切換，一不小心就恢復成隔壁目錄的舊工作階段；
- 設定好 Chrome DevTools 與 Jira MCP 後，每次開工作階段背景就自動跳出瀏覽器、啟動 Docker 容器；
- 開著三四個 Terminator 分割視窗跑任務，切換去瀏覽器查資料，根本不知道哪個視窗已經卡在 `ask_question` 等人拍板；
- 同一個儲存庫裡同事分別用 Cursor、Codex、Claude Code 與 AGY，設定要怎麼隔離、又能共用同一套底層防線腳本。

這個 `antigravity-advanced` 系列不寫說明書，專門記錄我在本機與真實專案裡，為了解決這些問題所寫下的腳本、組態、取捨與踩過的坑。

<!-- more -->

---

## 配套開源套件

如果你不想從各篇文章逐段複製腳本，本系列 #1、#2、#5 中的核心工具（`agyr` 啟動器、目錄級工作階段選擇器、Chrome MCP 延遲載入與雙向護欄代理、實體桌面輸入互斥鎖、六色終端機狀態燈）已經打包成零第三方相依的開源儲存庫 **[`hippo0913/agy-multi-session-kit`](https://github.com/hippo0913/agy-multi-session-kit)**（MIT 授權，純 Python 3 標準函式庫 + Zsh/Bash，含一鍵符號連結安裝與自測腳本）：

```bash
git clone https://github.com/hippo0913/agy-multi-session-kit.git
cd agy-multi-session-kit
./install.sh --dry-run   # 先預覽所有符號連結路徑，絕不覆蓋既有組態
./install.sh
```

---

## 連載路線

依問題領域拆成 6 篇專題實戰，每篇皆附上隱去敏感資訊後的可執行腳本與踩坑覆盤：

{% mermaid %}
flowchart LR
    P1["#1 啟動器與五色通知<br/>agyr / agy-pick"] --> P2["#2 MCP 延遲載入與分頁組<br/>stdio proxy / MV3"]
    P2 --> P3["#3 隔離、雙協定與唯讀外掛<br/>AST Hook / K3s MCP"]
    P3 --> P4["#4 備份、跨平台與初始化<br/>sync.py / init.sh"]
    P4 --> P5["#5 多工作階段 Chrome 隔離<br/>targetId / 互斥鎖 / 🟠"]
    P5 --> P6["#6 極速門禁與三外掛拆分<br/>Stop Hook / strip_keys"]
{% endmermaid %}

---

## 文章目錄

| # | 文章 | 解決的具體問題 | 狀態 |
| :-: | :--- | :--- | :-: |
| 01 | [改造 `agy` 啟動體驗：`agyr` 啟動器、目錄級工作階段隔離與終端機五色通知](/zh-tw/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/) | SSH 共用本機 Keyring、防止跨儲存庫誤開工作階段、免硬編碼自動推導 Project、`systemd` 託管遠端控制、五色標題列與未聚焦桌面提醒、`agy-powerline` 雙行狀態列 | ✅ 已發佈 |
| 02 | [MCP 延遲載入代理與 Chrome 工作階段分頁群組：按需啟動瀏覽器、容器與分頁歸組實戰](/zh-tw/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) | 解決「每開工作階段就跳 Chrome / 啟 Jira 容器」的資源浪費；呼叫 `GetConversation` 搭配自寫 MV3 擴充功能，依 AGY 工作階段標題自動歸組瀏覽器分頁 | ✅ 已發佈 |
| 03 | [專案級 `.agent/` 隔離、雙協定 Hooks 與唯讀 DB/Redis 外掛實戰](/zh-tw/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) | 多工具目錄解耦、靜態 AST/heredoc 防逃逸攔截、`--protocol agy` 共用儲存庫統一腳本、K3s 本機唯讀 PG/Redis 外掛憑證去識別化 | ✅ 已發佈 |
| 04 | [本機 AGY 環境備份、跨平台改造與新機一鍵初始化實戰](/zh-tw/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/) | 從 1.4 GB 目錄篩出 1.1 MB 白名單備份、`__HOME__`/`__NODE__` 與 `strip_keys` 多機合併、防洩密門禁、跨 macOS/Windows 腳本改造、Chrome 擴充功能固定 ID 與 `init.sh` 一鍵初始化 | ✅ 已發佈 |
| 05 | [多工作階段並行操控 Chrome 不打架：分頁歸屬隔離、桌面輸入互斥與第六色狀態燈實戰](/zh-tw/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) | 避開局部 `pageId` 陷阱，基於 CDP `targetId` 與檔案鎖實作雙向代理分頁歸屬硬攔截與防搶焦點；詞法級辨識實體鍵鼠租約互斥鎖；新增具 15 秒防閃爍保持視窗的 `🟠` 第六色狀態燈 | ✅ 已發佈 |
| 06 | [從單機組態到跨機工程化：專案級極速門禁、三外掛拆分與按需啟停實戰](/zh-tw/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) | `<1s` 增量 `Stop` 門禁加上 `transcriptPath` 根治無窮迴圈與唯讀誤攔；探針摸清 MCP 命名空間後拆分三套原生外掛；`strip_keys` 實作雲端主機持久化 `disable`；`agy-usage` 與唯讀 Sidecar 實測評估與克制取捨 | ✅ 已發佈 |

---

## 前置閱讀

如果你剛接觸 `agy` CLI，建議先閱讀主線前兩篇：
- [上手 Google Antigravity（AGY）：四個入口、目錄結構與核心機制](/zh-tw/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)
- [`agy` CLI 日常工作流與高頻指令](/zh-tw/2026/11/28/antigravity/02-agy-cli-daily-workflow/)

👉 實戰第 1 篇：[改造 `agy` 啟動體驗：`agyr` 啟動器、目錄級工作階段隔離與終端機五色通知](/zh-tw/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)

---

*更新紀錄：2026-12-09 補充配套開源儲存庫 `hippo0913/agy-multi-session-kit` 一鍵安裝入口；2026-12-01 補充工程化實戰 #6（專案級極速品質門禁、三外掛架構拆分、跨機按需啟停與背景元件克制評估）；2026-11-30 補充工程化實戰 #5（多工作階段並行操控 Chrome 分頁歸屬隔離、實體桌面輸入互斥與第六色狀態燈）；2026-11-28 完成目錄與前 4 篇連載（#1 啟動器與通知、#2 MCP 延遲載入與分頁群組、#3 專案級防線與唯讀外掛、#4 本機備份與跨平台初始化）。*
