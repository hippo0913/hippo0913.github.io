---
title: 模型選擇、Thinking Levels 與上下文 Token 管理
date: 2026-11-28 18:00:00
updated: 2026-11-28 18:00:00
tags:
  - Antigravity
  - Gemini
  - 上下文與規則
categories:
  - Antigravity 實戰
series: antigravity
series_index: 3
description: 對齊 Antigravity 官方 models 與 context-and-tokens 手冊：結合本機 agy v1.5.19 實測模型清單，講清楚 Gemini/Claude/Orchestrator 選型、Thinking Levels 思考檔位、上下文視窗組成、MCP 延遲載入，以及 /context 與 /compact 實戰習慣。
cover: /img/antigravity/03-models-context-cover.webp
---

用 `agy` 跑過兩週真實專案，很快就會遇到四類典型卡頓：

- 改兩行 YAML 也開著最高檔思考，等它內部推演三十秒才吐出五十字；
- 從架構設計到批次改測試全程硬扛一個重型模型，配額掉得飛快、回應越來越慢；
- 同一個工作階段聊了三四十輪，前面讀過的大型日誌與廢棄方案全堆在視窗裡，模型開始顧此失彼；
- 一口氣接了五六個 MCP 服務，還沒正式動工就懷疑上下文已經被工具定義吃滿。

這篇結合本機 `agy v1.5.19` 實測輸出的模型清單，對齊官方 `models` 與 `context-and-tokens` 手冊，把模型選型、Thinking Levels 思考檔位、上下文視窗組成，以及日常控管 Token 的幾個實作習慣攤開講清楚。

<!-- more -->

![Antigravity 模型選型、思考檔位與上下文預算](/img/antigravity/03-models-context-map.webp)

---

## 一、本機 `agy models` 實測：五類模型怎麼分

不同帳號權益（Free / Pro / Ultra / Gemini Enterprise）能看到的模型清單略有差異，最可靠的做法是直接在終端機輸入一次 `agy models`。以下是我本機 `agy v1.5.19` 實測回傳的完整可用模型：

![agy models 本機實測輸出](/img/antigravity/03-agy-models-demo.webp)

看起來有二十多項，其實拆開就是五大類，各自定位都很清楚：

| 分類 | 本機實測模型 ID | 定位與適用情境 |
| :--- | :--- | :--- |
| Gemini 4 主力線 | `gemini-4-neon-{low,medium,high,xhigh}`<br>`gemini-4-carbon-{low,medium,high}`<br>`gemini-4-argon-{low,medium,high}` | **Neon**：均衡主力，兼顧深度推理與回應速度，支援 `xhigh`<br>**Carbon**：偏重長鏈路複雜推理、大型重構與多 Agent 協同<br>**Argon**：早期推理版本，正逐步由 Neon 取代 |
| Gemini 4 輕量執行 | `gemini-4-hydrogen-{low,medium,high,xhigh}` | 高速執行主力，日常改小段程式碼、跑單元測試回饋極快，也擔任 Orchestrator 的底層執行引擎 |
| Orchestrator 編排 | `gemini-pro-orchestrator-neon`<br>`gemini-pro-orchestrator`（Carbon）<br>`gemini-pro-orchestrator-argon` | **多模型動態編排**：單輪內自動用高階模型探索程式碼與規劃，再交給 Hydrogen 快速修改檔案、執行驗證 |
| Flash 與開源模型 | `gemini-3.8-flash-{low,medium,high}`<br>`gpt-oss-120b-medium` | **Flash**：高吞吐、大視窗，適合 `-p` 腳本與 CI 巡檢<br>**GPT-OSS**：固定 `medium` 檔位的開源選項 |
| Claude 5.5 合作線 | `claude-opus-5-5-{low,medium,high}`<br>`claude-sonnet-5-5-{low,medium,high}` | 第三方模型整合，適合跨模型程式碼審查、覆核複雜設計，或依個人程式碼風格偏好切換 |

{% note info %}
**注意模型生命週期**：官方模型文件中已明確將 `gemini-3.8-flash`、`gemini-4-argon` 與 `gpt-oss-120b-medium` 這批舊代／過渡模型列為逐步下線計畫對象，由 Gemini 4 的 Neon、Carbon、Hydrogen 接棒。寫進團隊公共 CI 腳本時，建議把 `--model` 抽成環境變數，別把具體版本號寫死在十幾個腳本裡。
{% endnote %}

我自己日常定下來的選型非常單純：
- **日常主力開發**：`gemini-4-neon-medium` 或 `gemini-pro-orchestrator-neon`。
- **啃硬骨頭／跨模組重構**：`gemini-4-carbon-high` 或 `gemini-4-neon-xhigh`。
- **小修小補／批次修改樣板程式碼**：`gemini-4-hydrogen-low` 或 `medium`。
- **跨模型覆核**：主線用 Gemini 寫完，順手切一輪 `claude-opus-5-5-high` 或 `claude-sonnet-5-5-high` 做 diff 審查，換個視角往往能揪出盲點。

---

## 二、Thinking Levels（`--effort`）與 Orchestrator 模式

選對模型只是第一步，同樣一個 `gemini-4-neon`，開 `low` 還是開 `xhigh`，體感速度、輸出品質與 Token 帳單差得非常遠。

### 1. 四個檔位怎麼切

在 `agy` 裡既可以在啟動時透過 `--effort` 或模型名稱後綴指定，也可以在工作階段進行中直接輸入 `/effort <檔位>` 即時調整：

```bash
# 方式一：分開傳入 --model 與 --effort
agy --model gemini-4-neon --effort high

# 方式二：直接使用 agy models 中帶檔位後綴的完整 ID
agy --model gemini-4-neon-xhigh --mode plan
```

四個常用檔位的邊界可以這樣劃分：

| 檔位 | 適用任務 | 體感取捨 |
| :--- | :--- | :--- |
| `low` | 改文案、補單元測試、查設定項、格式化、簡單檔案尋找 | 幾乎秒回，思考 Token 極少 |
| `medium` | **預設主力檔**，常規功能開發、一般 Bug 修復、API 串接測試 | 速度與準確度平衡，80% 日常需求夠用 |
| `high` | 根因定位、並行／狀態機問題、多檔案重構、方案設計 | 先想清楚再動手，減少來回重工 |
| `xhigh` | 極難重現的疑難雜症、底層架構取捨（僅 Neon / Hydrogen 等部分模型支援） | 思考耗時明顯拉長，只在值回票價時開 |

順帶提一個官方手冊特別強調的細節：**Gemini 的 `thinking_level` 和 Claude 的 `effort` 縮放的對象不完全一樣**。Gemini 的思考檔位主要拉長內部隱式推理深度；Claude 系列的 `effort` 則會同時放大整體輸出預算與工具呼叫開銷。所以切到 Claude 5.5 跑簡單任務時，別順手掛著 `high` 不放。

### 2. 什麼時候直接上 Orchestrator

很多人以為 Orchestrator 只是個「依 Prompt 分類的靜態路由器」，其實不是。它會在**同一輪任務內部**來回調度兩類模型：

1. 先由高階規劃模型（Neon / Carbon / Argon）做唯讀探索、拆解步驟、訂定改法；
2. 規劃清楚後，把實際修改檔案、執行建置、跑單元測試的工作交給速度極快的 `gemini-4-hydrogen` 執行；
3. 如果單元測試失敗或建置報錯，控制權再交回規劃模型修正策略，重新驗證直到通過。

適合用 Orchestrator 的典型情境是**「中等以上複雜度，但伴隨大量機械式修改檔案與反覆跑測試」**的任務——例如把一個欄位改造同步到 15 個檔案並跑通全套單元測試。全用重型模型改這 15 個檔案又慢又貴，全用輕量模型又容易漏掉邊界條件，Orchestrator 剛好兩邊都兼顧到了。

{% note warning %}
**Orchestrator 的一個硬限制**：因為 Orchestrator 內部固定管理自己的多模型推理組態，手動設定的 `--effort` 與 `/effort` **不會對 Orchestrator 生效**。當你明確需要手動開滿 `high` 或 `xhigh` 深挖一個底層 Bug 時，直接切回獨立的 `gemini-4-neon-xhigh` 或 `gemini-4-carbon-high`。
{% endnote %}

### 3. 單輪暫時切模型：`/model <model> <prompt>`

很多時候主線一直用輕量或均衡模型跑得很順，只是中途突然卡在一個棘手的設計判斷上，或者想讓另一個模型幫忙審一下剛改完的 diff。

這時候沒必要切完主模型再切回來——直接在輸入框裡帶 Prompt 暫時呼叫一輪：

```text
/model claude-opus-5-5-high 審查目前未提交的改動，重點看交易邊界與並行競態有沒有隱患
```

這一輪會單獨用 `claude-opus-5-5-high` 執行，跑完後自動維持你原來的工作階段預設模型不變。

### 4. 一張圖決定怎麼選模型與檔位

{% mermaid %}
flowchart TD
    S["開始一個任務"] --> Q1{"是否需要複雜推理<br/>或跨多檔案改寫？"}
    Q1 -- "否：小修小補 / CI 腳本" --> L1["輕量模型 + low / medium<br/>如 gemini-4-hydrogen-low<br/>或 gemini-3.8-flash-low"]
    Q1 -- "是" --> Q2{"是否包含大量機械式編輯<br/>與反覆編譯測試？"}
    Q2 -- "是" --> O1["直接用 Orchestrator<br/>如 gemini-pro-orchestrator-neon<br/>（規劃與執行自動分工）"]
    Q2 -- "否" --> Q3{"需要手動開滿思考深度<br/>追查疑難根因或定架構？"}
    Q3 -- "是" --> H1["獨立主力模型 + high / xhigh<br/>如 gemini-4-neon-xhigh<br/>或 gemini-4-carbon-high"]
    Q3 -- "否" --> M1["獨立主力模型 + medium<br/>如 gemini-4-neon-medium"]
    O1 --> R1{"寫完需要換視角做<br/>關鍵 diff 覆核？"}
    H1 --> R1
    M1 --> R1
    R1 -- "是" --> C1["單輪暫時切模型<br/>/model claude-opus-5-5-high ..."]
    R1 -- "否" --> E1["維持原模型繼續，保住前綴快取"]
{% endmermaid %}

---

## 三、上下文視窗裡到底裝了什麼

官方 `context-and-tokens` 手冊裡有一句很貼切的類比：**把上下文視窗當記憶體（RAM）用，不要當硬碟用**。哪怕模型標稱 512K 甚至 1M 視窗，塞進一堆無關日誌與過時程式碼後，注意力照樣會被稀釋，延遲飆升、回答開始走偏。

一次常規工作階段送給模型的上下文，主要由以下五塊拼成：

| 組成部分 | 載入方式 | 預算與膨脹控制機制 |
| :--- | :--- | :--- |
| 系統提示與內建工具 | 每次請求常駐前綴 | 官方固定維護，位置最靠前，最利於快取命中 |
| Always-On Rules | 工作階段啟動自動注入 | 全域 + 專案規則共享 **20,000 Token 預算**（單檔上限 24,000 位元組） |
| Skills 索引 | 漸進式揭露（按需） | 常駐只放名稱與簡短觸發描述，命中任務才讀 `SKILL.md` 正文 |
| MCP 工具定義 | 預設延遲載入（Lazy-loading） | 完整參數 Schema 留在磁碟，僅在呼叫該工具時按需拉入 |
| 對話歷史與工具輸出 | 隨輪次持續累積 | 真正吃滿視窗的大宗，靠自動／手動 `/compact` 壓成 Checkpoint |

這裡面有三個設計是 Antigravity 專門用來替你防膨脹的，搞懂它們就不用白擔心：

### 1. Rules 的 20,000 Token 獨立預算與自動降級

你在全域或專案裡寫的 `AGENTS.md`、`GEMINI.md` 以及 `.agents/rules/*.md`（標記為常駐的規則），並不是無上限往裡塞的——它們共享一條 **20,000 Token 的硬預算**，且單一規則檔案上限為 **24,000 位元組**。

萬一團隊往儲存庫裡塞了一本幾萬字的編碼規範導致超限，Antigravity 不會直接把視窗撐爆，而是自動把體積最大的規則檔案**降級為按需指標（on-demand pointer）**，只在觸發條件命中時才讀取正文。即便如此，還是建議把「每次必守的鐵律」留在 Rules 裡，把具體流程與長篇參考手冊移進 Skills。

### 2. Skills 的漸進式揭露

每個 Skill（`.agents/skills/<name>/SKILL.md`）平時佔用的上下文極小，系統只把它的 `name` 與 `description` 放進目錄索引。只有當你提的需求觸發了對應技能，Agent 才會去 `read_file` 讀取完整的 `SKILL.md` 與 `references/`。所以本機裝十幾個 Skill 基本不會拖慢日常對話。

### 3. MCP 工具的預設延遲載入（Lazy-loading）

以前用某些 Agent 客戶端最頭疼的事，就是設定了 GitHub、Jira、Chrome DevTools、資料庫四五個 MCP Server，光幾十個工具的 JSON Schema 定義就能在第一輪直接吃掉兩三萬 Token。

Antigravity 預設開啟了 **MCP 延遲載入**：
- 啟動時只把各 MCP Server 下的工具名稱清單放進輕量索引；
- 完整的工具參數 Schema 留在本機磁碟（`<appDataDir>/mcp/<serverName>/<toolName>.json`），不佔用活躍上下文；
- 只有當 Agent 決定使用某個 MCP 工具時，才會按需讀取對應的 Schema 並發起呼叫。

這也是為什麼你可以放心掛好幾個常用 MCP，而不必每做一件工作就手動開關設定。

---

## 四、控制 Token 消耗的 4 個實作習慣

系統幫你把關了 Rules、Skills 與 MCP 的底線，但真正能把視窗吃穿的，還是日常互動裡不斷滾雪球的**檔案讀取、指令輸出與長對話歷史**。下面四個習慣堅持下來，長工作階段的穩定度會明顯上升一個檔次。

### 習慣 1：盯住 `/context` 水位，按里程碑帶重點 `/compact`

別等到模型開始忘事、答非所問才想起來清理上下文。

- 隨時輸入 **`/context`**：它會畫出目前工作階段的 Token 佔比檢視，能直接看到總容量、各類目分佈（對話、工具輸出、Rules、Skills、MCP）以及已產生的 Checkpoint 數量。
- **按階段手動 `/compact`**：每當你剛做完一件相對獨立的事（例如「剛追查完根因準備動刀改程式碼」，或是「模組 A 改完單元測試全綠，準備改模組 B」），主動壓縮一次。
- **壓縮一定要帶保留重點**：直接輸入光禿禿的 `/compact` 容易把你最在意的約束壓掉，養成順手補一句的習慣：

```text
/compact 保留 users 資料表新增欄位的遷移約束、已確認的 API 回應格式，以及尚未修復的 2 個整合測試路徑
```

- **支線小問題用 `/btw`**：做到一半突然想順口問一句「順便幫我看一下 `package.json` 裡 Node 版本需求是多少」，別直接插進主線來回拉扯，用 `/btw` 走旁支問答，避免把無關上下文留在主對話歷史裡。

### 習慣 2：用 `@` 精準餵檔案，別放任模型滿儲存庫 grep

同一件事，兩種問法的 Token 消耗能差十倍：

- 模糊問法：「幫我查一下登入 API 為什麼偶爾回傳 401」 → Agent 往往得先 `grep` 全儲存庫、讀七八個中介層與設定檔、翻一遍路由表，一輪還沒開始改程式碼就燒掉三四萬輸入 Token。
- 精準問法：「`@src/auth/jwt.ts` `@src/middleware/session.ts` 更新 Token 時偶發 401，重點看過期時間判斷與並行更新鎖」 → 直接鎖定兩個核心檔案，兩步定位根因。

遇到錯誤日誌也一樣：**只貼關鍵堆疊與前後 30 行**，或是把完整日誌寫入檔案讓 Agent 用指令過濾關鍵字，千萬別把兩千行建置日誌直接整段貼進輸入框。

### 習慣 3：把跨目錄探索丟給唯讀 Subagent

做大型儲存庫研究、查某個設定在幾十個服務裡的引用，或是順藤摸瓜追一條跨模組呼叫鏈時，中途必然會讀大量檔案、執行十幾次搜尋——這些中間過程**90% 都是探索雜訊**，如果全跑在主工作階段裡，研究還沒結束，主視窗就已經半滿了。

更乾淨的做法是直接把探索任務交給內建的唯讀 Subagent（如 `research`）：
- Subagent 在自己獨立的上下文視窗裡隨便搜、隨便讀幾十個檔案；
- 跑完只把精煉後的**檔案清單、行號與結論**回報給主工作階段；
- 主工作階段乾乾淨淨，只花幾百 Token 拿到結論，立刻進入修改階段。

### 習慣 4：別隨便擊穿 Prompt Caching 前綴快取

很多開發者盯著單次輸出 Token 省，卻沒注意真正佔帳單大宗的是**每輪重複送進去的輸入前綴**。

翻一下上一篇在 `agy v1.5.19` 上實測 `agy -p ... --output-format json` 拿到的真實 `usage` 資料：

```json
{
  "usage": {
    "input_tokens": 14195,
    "output_tokens": 51,
    "thinking_tokens": 0,
    "cache_read_tokens": 9987,
    "total_tokens": 14246
  }
}
```

哪怕是一次只跑了兩步的小任務，14,195 個輸入 Token 裡也有 **9,987 個直接走了 `cache_read_tokens`（快取命中率約 70%）**。後端引擎會把「系統提示 + 工具定義 + Rules + 前置對話歷史」這一整段穩定前綴快取在 KV Cache 裡，下一輪只要前綴逐字一致，就直接重用，既快又省配額。

反過來，有三種常見誤操作會**瞬間擊穿前綴快取**，讓下一輪把幾萬 Token 從頭重新計算一遍：

1. **在同一個長工作階段裡頻繁來回切換主模型**：不同模型家族的快取完全不互通；真想讓別的模型暫時看一眼，用前面提到的 `/model <model> <prompt>` 單輪呼叫，別把主線切來切去。
2. **工作階段跑一半反覆修改常駐 Rules 檔案**：Rules 位於整個請求的最前端，前綴開頭只要改動一個位元組，後面的歷史快取就會全部失效。改完 Rules 最好直接開新工作階段生效。
3. **聊兩輪就強迫症式地 `/compact`**：壓縮會重寫前置歷史，等價於主動清空舊快取。視窗水位還很健康（例如剛聊幾輪、沒堆大型日誌）時根本不需要壓，留著前綴快取連續命中反而更快更省。

---

## 系列導覽

- 目錄：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[`agy` CLI 日常工作流與高頻指令](/zh-tw/2026/11/28/antigravity/02-agy-cli-daily-workflow/)
- 下一篇：[核心工作流指令：`/plan`、`/learn`、`/goal`、`/grill-me` 與 `/boost`](/zh-tw/2026/11/28/antigravity/04-core-workflow-slash-commands/)
