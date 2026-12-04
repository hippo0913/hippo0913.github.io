---
title: Antigravity IDE、主流編輯器擴充功能與瀏覽器自動化
date: 2026-11-28 19:40:00
updated: 2026-11-28 19:40:00
tags:
  - Antigravity
  - Gemini
  - MCP 與工具整合
categories:
  - Antigravity 實戰
series: antigravity
series_index: 13
description: 拆解 Antigravity IDE 的 Tab/Inline/Agent 三模態互動、基於 agy acp 協定的 VS Code/JetBrains/Zed/Xcode 等主流編輯器接入方式，以及 /browser 與 Chrome DevTools MCP 瀏覽器閉環驗收實戰。
cover: /img/antigravity/13-ide-browser-cover.webp
---

寫程式碼這件事，光有命令列和獨立桌面端還是差了點意思。平時改業務程式碼時，絕大多數時間眼睛都盯在編輯器裡——一邊敲行內補全、一邊看行內紅綠 diff、順手把編譯器標紅的地方修掉；改完前端頁面或部落格文章，還得在瀏覽器裡點開看一眼排版、圖片和主控台有沒有報錯。

Antigravity 把編輯器和瀏覽器這兩段鏈路拆成了三塊可以自由組合的能力：

- **Antigravity IDE**：基於 VS Code 建構的獨立 AI-first IDE，直接把被動補全、局部指令和協作代理整合進同一個編輯畫布；
- **主流編輯器擴充功能 + `agy acp` 協定**：不想換掉手邊用了好幾年的 VS Code、JetBrains 或 Zed，直接透過 ACP 協定把同一套 Agent 能力掛進現有編輯器；
- **瀏覽器自動化驗收**：用內建 `/browser` 或 Chrome DevTools MCP 把「寫完建置 → 開啟真實瀏覽器核驗 DOM / 主控台 / 截圖 → 發現問題自動回修」接成一條真正的閉環。

這篇對照官方 `ide` 手冊與本機 `agy v1.5.19` 實測，把這三塊怎麼選、怎麼接、怎麼避坑一次寫透。

<!-- more -->

![Antigravity IDE 三模態、agy acp 編輯器生態與瀏覽器閉環架構](/img/antigravity/13-ide-extensions-browser-map.webp)

---

## 一、Antigravity IDE：與桌面端共存的三模態編輯體驗

Antigravity IDE 是一個基於 VS Code 建構的獨立 AI-first 整合開發環境。它和上一篇聊的 Antigravity 2.0 桌面端並不是替代關係，而是共存互補：

- **共用同一套專案與全域客製化**：同樣自動發現並載入 `<project-root>/.agents/` 下的規則、自訂 Skills 和 Plugins，也共享 `~/.gemini/config/` 裡的全域設定，不需要在 CLI、桌面端和 IDE 之間抄三份規則；
- **執行階段產物目錄彼此隔離**：Antigravity IDE 使用獨立的 `antigravity-ide/` 目錄存放自身產物和狀態，和 `agy` CLI 的 `antigravity-cli/` 以及桌面端的 `antigravity/` 互不打架。

在互動設計上，Antigravity IDE 沒有把所有工作都塞進一個聊天框，而是依任務粒度分成了三種完全不同的 AI 模態。

### 1. 模態 A（被動預測）：Antigravity Tab

這是你寫程式碼時最無感、也最高頻的一層。Antigravity Tab 會結合游標周邊程式碼、已開啟的分頁、終端機最新輸出，以及可選的剪貼簿內容，即時預測你的下一步編輯意圖，全部收束到一個 `Tab` 鍵上：

- **Autocomplete 與 Supercomplete**：Autocomplete 負責在游標處接著補全程式碼；Supercomplete 走得更遠，會直接彈出浮動視窗給出跨行的大塊 diff 建議，裡面既可以新增，也可以包含刪除和替換；
- **Tab to Jump**：改完結構體欄位或函式簽章後，它能預判你下一個要跳去修改的位置，按一下 `Tab` 游標直接飛過去；
- **Tab to Import**：程式碼裡順手寫了還沒引入的模組或符號，按 `Tab` 接受補全的同時自動在檔案頂部補齊 `import`；
- **順手的按鍵控制**：按 `Tab` 全量接受，按 `Esc` 取消；如果預測的後半段不合心意，按 `Cmd+Right`（macOS）或 `Ctrl+Right`（Linux）可以逐詞接受，不用刪一整行。

### 2. 模態 B（局部指令）：Inline Command

按 `Cmd+I`（macOS）或 `Ctrl+I`（Linux）喚起行內指令框，專門處理指哪打哪的小範圍改動：

- **選取程式碼區塊再喚起**：讓它重構、加例外處理、解釋邏輯或改寫法，AI 會嚴格把修改限制在選取區塊內，不碰選取範圍之外的程式碼；
- **不選程式碼直接喚起**：直接在目前游標位置產生全新程式碼；
- **最順手的情境**：幫既有函式補 docstring、寫一段清晰的中文註解、做單一函式的可讀性改造，幾秒鐘原地搞定，不用切去側邊欄開一輪長對話。

### 3. 模態 C（協作代理）：Sidebar Chat、Agent Mode 與 Planning Mode

一旦任務跨了多個檔案、需要跑指令驗證，就該切到側邊欄的協作模態：

- **Sidebar Chat**：提問、查上下文、和模型討論方案的主面板；
- **Agent Mode**：多步驟協作代理，能自己讀程式碼、改多個檔案、跑建置和測試指令、搜尋網頁以及呼叫各種 MCP 工具；
- **Planning Mode**：遇到拿不準的改動先走規劃模式，在它真正動檔案之前先審閱和微調分步計畫，避免一頓狂改最後全數回滾。

### 4. 三大編輯器 UI 深度整合

除了上面三種模態，Antigravity IDE 還把 Agent 能力直接嵌進了編輯器的三個原生位置：

| UI 整合點 | 出現位置 | 實際能省什麼事 |
| :--- | :--- | :--- |
| Inline Code Lenses | 類別、函式定義的正上方 | 一鍵觸發 Refactor、Write Tests、Explain Code，不用手動框選 |
| Visual Diff Overlays | 編輯器程式碼畫布行內 | 直接用紅綠高亮展示建議修改，支援按區塊原地 Accept 或 Reject |
| Diagnostic Auto-Fix | 編譯報錯波浪線、lint 警告、Problems 面板 | 報錯出來直接一鍵交給 Agent 產生並套用修復，不用複製錯誤訊息貼聊天框 |

日常寫程式碼時，把三種模態的邊界劃清楚效率最高：順手補全和跳點全靠 Tab，單函式局部微調用 `Cmd+I` / `Ctrl+I`，跨檔案改介面和跑測試驗證交給 Agent Mode。

---

## 二、不想換編輯器？用主流擴充功能與 `agy acp` 協定無縫接入

很多團隊或資深工程師根本不想換主編輯器——Java/Go 寫慣了 JetBrains 的重構和偵錯器，前端離不開調校多年的 VS Code 外掛鏈，或者平時就是 Zed、Xcode、Android Studio 的重度使用者。

Antigravity 沒逼著大家全遷到自家 IDE，底層把 Agent 能力抽成了一套統一的 **ACP（Agent Client Protocol）stdio 伺服器**。只要編輯器裝了對應擴充功能或原生支援 ACP，後端啟動一個 `agy acp` 程序，就能透過標準輸入輸出跑 JSON-RPC 協定，把同一套模型、規則、Skills、MCP 和沙盒能力接進你熟悉的編輯器裡。

### 1. 本機實測 `agy acp --help` 關鍵參數

在我的 Linux 機器上跑了一遍 `agy --version`（實測 `1.5.19`）和 `agy acp --help`，這幾個核心參數在實際掛接編輯器時最常用：

```bash
agy acp \
  --stdio \
  --sandbox \
  --process-per-session \
  --ide-mcp-port 41234 \
  --add-dir ../shared-proto
```

逐個拆解一下這些參數的真實作用：

| 參數 | 作用說明 | 實測注意事項 |
| :--- | :--- | :--- |
| `--stdio` | 使用 stdio JSON-RPC 傳輸（預設模式） | 大多數編輯器掛載 ACP 程序都走這條通道 |
| `--ide-mcp-port` | 連線宿主 IDE 暴露的工具 MCP 服務連接埠 | 官方明確要求本機 `$PATH` 裡有 `nc`（本機實測 `/usr/bin/nc`） |
| `--sandbox` | 啟用終端機沙盒限制 | 強烈建議幫擴充功能掛載加上，防止指令越界 |
| `--process-per-session` | 每個工作階段拉起獨立 worker 程序 | 多視窗並行時隔離上下文和執行階段狀態，防止互相干擾 |
| `--login` | 在終端機裡互動式登入 Google 帳號後退出 | 首次接入或 Token 過期時用來完成 ACP 終端機驗證 |
| `--add-dir` | 追加額外工作區目錄（可重複傳參） | 跨儲存庫聯調（例如前端儲存庫掛載共用 proto 目錄）非常方便 |

### 2. 主流編輯器接入清單

不同編輯器的接法略有差異，但底層跑的都是同一套 Antigravity 引擎和規則體系：

| 編輯器 | 最低版本要求 | 接入方式 | 典型整合特性 |
| :--- | :--- | :--- | :--- |
| VS Code | v1.90+ | Marketplace 安裝官方擴充功能 | `Cmd+L` / `Ctrl+L` 側邊欄對話、已開檔案感知、行內 diff、自動同步主題 |
| JetBrains 全系列 | 2026.2.1+ | JetBrains AI > Settings > Agents 掛載 | 涵蓋 IDEA、PyCharm、WebStorm、GoLand、CLion、Rider |
| Zed | 0.140.0+ | 原生 ACP 整合設定 | 輕量低延遲，直連 `agy acp` stdio 程序 |
| 其他主流 IDE | 視宿主支援 | 擴充功能或通用 ACP 設定 | 支援 Xcode、Android Studio、Visual Studio、Eclipse 及任意通用 ACP 用戶端 |

{% note info %}
如果你已經在 `agy` CLI 或桌面端裡設好了 `~/.gemini/config/AGENTS.md`、`.agents/rules/` 和 MCP Servers，切到 VS Code / JetBrains / Zed 透過 ACP 接入後，這些組態全部自動重用，不需要依編輯器重複維護。
{% endnote %}

---

## 三、瀏覽器自動化：`/browser` 與 Chrome DevTools MCP 閉環驗收

寫前端、做全端，甚至像我現在寫技術部落格，最容易掉進一個假綠燈陷阱：本機 `npm run build` 零報錯、單元測試全過、`hexo generate` 順暢跑完，看起來一切正常，結果一部署上線點開瀏覽器，全是肉眼才看得出來的事故——

- 圖片開了延遲載入或路徑拼錯，頁面上掛著一塊破圖佔位符；
- Mermaid 流程圖節點裡多了沒加引號的括號或冒號，建置階段完全不報錯，到瀏覽器裡渲染出一大塊紅字 `Syntax error in text`；
- 某張寬表格把行動端或正文容器撐爆，出現難看的橫向捲軸；
- 頁面能正常輸出 HTML，但主控台裡靜悄悄飄著一行 JS Runtime Error，或者某個靜態資源回傳 404。

所以只要改動涉及頁面展示，就必須把真實瀏覽器接進開發閉環。在 Antigravity 裡，有兩種非常互補的玩法。

### 1. 玩法一：內建 `/browser` 指令 + Browser Allowlist

如果只是想讓 Agent 快速開啟本機預覽網址（例如 `http://127.0.0.1:4000`）、查一份線上 API 文件，或者順手看一眼頁面主控台報錯，直接在對話裡用內建 `/browser` 指令最快。

為了防止 Agent 在自動檢索或點連結時亂逛到不該碰的網域，Antigravity 2.0 桌面端設定裡專門提供了 **Browser Allowlist**（網域白名單）開關。把允許存取的網域範圍（例如 `localhost`、`127.0.0.1` 和幾個常用文件站）設好，既不影響本機驗收，又能把導覽邊界鎖死。

### 2. 玩法二：Chrome DevTools MCP 精細化驗收

當你需要做可重複、能寫斷言、能留截圖證據的自動化驗收時，接上 **Chrome DevTools MCP**（`chrome-devtools`）會順手得多。本機接入後，日常驗收最常串聯的是這一組工具：

- **頁面生命週期**：`new_page` 開新分頁、`navigate_page` 重用跳轉、`close_page` 驗收完順手關頁；
- **結構與狀態讀取**：`take_snapshot` 抓無障礙樹定位元素、`evaluate_script` 注入 JS 腳本跑批次 DOM 與樣式斷言；
- **執行階段稽核**：`list_console_messages` 查前端報錯和警告、`list_network_requests` 查 4xx/5xx 失敗請求；
- **視覺與效能把關**：`take_screenshot` 截全頁或首屏圖做肉眼複核、`lighthouse_audit` 順手跑一次效能與無障礙體檢。

把「寫程式碼 + 選模態 + 建置 + 瀏覽器閉環驗收」串成一條完整鏈路，大概長這樣：

{% mermaid %}
flowchart TD
    A["開始編碼任務"] --> B{"改動範圍評估"}
    B -- "補全 / 順手跳點" --> C["Antigravity Tab"]
    B -- "單函式 / 局部註解" --> D["Inline Command (Cmd+I / Ctrl+I)"]
    B -- "跨檔案重構 / 新功能" --> E["Agent Mode / agy acp 擴充功能"]
    C --> F["本機建置並啟動預覽服務"]
    D --> F
    E --> F
    F --> G["/browser 或 Chrome DevTools MCP 開啟預覽頁"]
    G --> H["逐張捲動觸發延遲載入 + evaluate_script 斷言<br/>核驗圖片 / Mermaid SVG / 表格溢位"]
    H --> I["list_console_messages + list_network_requests<br/>+ take_screenshot 視覺複核"]
    I --> J{"驗收全部通過？"}
    J -- "發現異常" --> K["定位原始碼並自動回修"]
    K --> F
    J -- "全部通過" --> L["close_page 關閉暫時分頁 + 停止本機服務"]
{% endmermaid %}

---

## 四、本機實測累積下來的三條瀏覽器驗收實戰心得

下面這三條不是看文件抄的，全是我在這套部落格和日常前端專案裡用 Chrome DevTools MCP 踩完坑才磨出來的做法。

![agy acp 實測參數與 Chrome DevTools MCP 瀏覽器自動驗收流程](/img/antigravity/13-ide-browser-workflow-demo.webp)

### 1. 用 `browser-tab-group` 幫工作階段自動歸組，別把日常 Chrome 弄亂

把 Chrome DevTools MCP 連到自己平時在用的 Chrome 上，很快就會遇到一件極其煩人的事：Agent 跑一輪驗收順手開五六個本機預覽頁，和你自己查資料、看郵件的分頁混在一排，測完根本分不清哪個是 Agent 開的、哪個是自己留著的。

我本機落地的方案是寫了一個輕量 Skill（放在 `~/.gemini/config/skills/browser-tab-group/`），搭配本機小擴充功能和 `session-tab-url.py` 腳本：

```bash
# 1. 先解析目前 Antigravity 對話標題，產生帶群組參數的本機擴充功能跳轉 URL
python3 ~/.gemini/config/skills/browser-tab-group/scripts/session-tab-url.py \
  --url "http://127.0.0.1:4000/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/"
```

輸出會是一條類似 `chrome-extension://<ext_id>/group.html?group=<工作階段標題>&url=<目標網址>` 的網址。把這個 URL 傳給 `new_page` 後，本機擴充功能會自動檢查目前 Chrome 視窗裡有沒有同名的 Tab Group：沒有就新建一個以目前工作階段標題命名的分頁群組，有就直接併進去，然後自動跳到目標頁面。

後面如果還要連著驗同一批頁面，直接對群組內既有分頁呼叫 `navigate_page` 重用，不再平白多開新頁；全部驗完呼叫 `close_page` 關掉，日常瀏覽器的分頁列乾乾淨淨。

{% note info %}
**進階原始碼與多工作階段隔離**：`browser-tab-group` 的完整 Chrome MV3 擴充功能原始碼、`session-tab-url.py` 以及按需拉起偵錯 Chrome 的 stdio 延遲載入代理，詳見 [工程化實戰 #2：MCP 延遲載入代理與 Chrome 工作階段分頁群組](/zh-tw/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)；如果你經常同時開多個工作階段並行操作瀏覽器，還可以繼續看 [#5 多工作階段 Chrome 護欄與分頁歸屬隔離](/zh-tw/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)。
{% endnote %}

### 2. 延遲載入圖片驗收：千萬別瞬間捲到底部，要逐張 `scrollIntoView`

現代前端和 Hexo 主題（例如 Butterfly）預設都會幫文章圖片開延遲載入（Lazy-load），圖片在進入檢視區（Viewport）前只有一個 `1x1` 的佔位像素。

我一開始寫驗收腳本圖省事，直接 `window.scrollTo(0, document.body.scrollHeight)` 一腳油門拉到底，結果腳本瘋狂跳警告說中間幾張配圖 `naturalWidth === 1` 破圖了——其實圖片好好的，只是瞬間捲動跨度太大，瀏覽器壓根沒來得及觸發中間那幾張圖的 `IntersectionObserver` 或 `scroll` 回呼。

改成下面這種在 `evaluate_script` 裡逐張捲到檢視區中央、主動派發 `scroll` 事件並等載入完成的寫法後，誤報立刻歸零：

```javascript
async () => {
  const imgs = Array.from(document.querySelectorAll('article img'));
  for (const img of imgs) {
    img.scrollIntoView({ block: 'center', behavior: 'instant' });
    window.dispatchEvent(new Event('scroll'));
    await new Promise((r) => setTimeout(r, 250));
  }
  const broken = imgs
    .filter((img) => !img.complete || img.naturalWidth <= 1)
    .map((img) => ({ src: img.currentSrc || img.src, w: img.naturalWidth }));
  const overflowTables = Array.from(document.querySelectorAll('table'))
    .filter((t) => t.scrollWidth > t.parentElement.clientWidth + 2)
    .length;
  return { totalImgs: imgs.length, broken, overflowTables };
}
```

一段不到 20 行的腳本，一次就把全頁圖片延遲載入狀態和表格橫向溢位全驗出來了。

### 3. 別把正式環境登入狀態的瀏覽器裸連給全自動 Agent

日常瀏覽器裡往往掛著公司內網 SSO、雲端主控台、GitHub、信箱和金流後台的登入 Cookie。如果讓一個高權限的自動任務直接操作這套帶登入狀態的預設上下文，哪怕 Agent 只是誤點了一個危險按鈕，後果也很難收場。

穩妥的隔離習慣有兩條：

- **白名單把關**：在桌面端設定好 **Browser Allowlist**，只放行目前偵錯必須存取的本機網域和測試環境網域；
- **乾淨上下文測試**：用 Chrome DevTools MCP 的 `new_page` 時，對需要乾淨環境或涉及敏感登入狀態的頁面明確傳入 `isolatedContext` 參數（例如 `isolatedContext: "audit"`），建立一個完全獨立、不共享預設 Cookie 與本機儲存空間的隔離瀏覽器上下文。需要注意一點：`chrome-extension://` 分組跳轉 URL 不能和 `isolatedContext` 混用，走隔離上下文時直接把目標 URL 傳給 `new_page` 即可。

---

## 五、IDE、擴充功能與瀏覽器自動化最容易踩的 5 個坑

把上面這些環節跑通以後，實際落地時最常絆腳的其實是下面這 5 個細節：

1. **拿 `Cmd+I` Inline Command 硬做跨檔案大改**
   Inline Command 的設計前提就是嚴格鎖在選取區塊內，絕不越界碰別處。如果你選取一個函式把輸入參數改了，它不會順手去改另外 6 個檔案裡的呼叫端，最後編譯一片紅。記住邊界：單區塊局部改用 Inline，只要牽扯呼叫鏈或跨檔案，直接切 Agent Mode。
2. **編輯器掛 `agy acp` 漏配 `--ide-mcp-port` 或缺少 `nc` 依賴**
   不少人在 Linux 極簡映像檔或容器裡設定好了 `agy acp`，聊天能回話，但 Agent 死活感知不到你目前開啟了哪個檔案、Problems 面板裡有什麼編譯報錯。十有八九是沒傳 `--ide-mcp-port`，或者系統裡沒裝 `netcat`（`nc` 不在 `$PATH` 中），導致 IDE 工具側 MCP 橋接壓根沒通。
3. **第三方編輯器掛 `agy acp` 時忘了開啟 `--sandbox` 沙盒**
   在 CLI 或桌面端裡大家往往記得開終端機沙盒，可一換到第三方編輯器自己寫 ACP 啟動指令，順手就只填了一個 `agy acp --stdio`。如果同時又在用戶端裡放寬了自動執行核准，等於直接裸奔。把 `--sandbox` 和 `--process-per-session` 寫進預設啟動參數裡，省得事後提心吊膽。
4. **瀏覽器驗收只查 DOM 存在，不看主控台和真實截圖**
   只寫腳本斷言「文章節點渲染出來了」很容易放過隱蔽毛病：例如 CommonMark 標點符號緊貼粗體導致頁面上露出原始 `**` 字元、CSS 表格把版面撐歪、或者某段腳本在主控台悄悄拋了例外。必須把 `list_console_messages`、`list_network_requests` 和 `take_screenshot` 綁在一起，腳本斷言加視覺抽檢雙保險。
5. **驗收完忘了關暫時分頁和本機預覽連接埠**
   讓 Agent 跑完一輪驗收就急著提交程式碼，結果瀏覽器裡掛著十幾個 `127.0.0.1:4000` 殭屍分頁，背景的 `python3 -m http.server` 或 `hexo server` 還在佔著連接埠，下一輪再啟服務直接報 `Address already in use`。把 `close_page` 和清理暫時預覽程序寫進驗收收尾動作，養成順手清場的習慣。

---

## 系列導覽

- 目錄：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[Antigravity 2.0 桌面端與 Remote Control 遠端控制](/zh-tw/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)
- 下一篇：[權限引擎、OS 終端機沙盒與企業策略治理](/zh-tw/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/)
