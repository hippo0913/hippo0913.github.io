---
title: "Antigravity MCP 與 MCP Apps"
date: 2026-11-28 18:50:00
updated: 2026-11-28 18:50:00
tags:
  - Antigravity
  - Gemini
  - MCP 與工具整合
categories:
  - Antigravity 實戰
series: antigravity
series_index: 8
description: 實測 Antigravity MCP 設定：Stdio/Streamable HTTP（避開 /sse 坑）、agy mcp 指令、延遲載入省 Token 與 ui:// 內嵌介面偵錯。
cover: /img/antigravity/08-mcp-apps-cover.webp
---

**Google Antigravity MCP（`mcp_config.json`）**負責將 Jira、資料庫、文件檢索與本機瀏覽器偵錯等外部工具，透過 Stdio 或 Streamable HTTP 整合進 Agent；**MCP Apps（`ui://`）**則允許伺服器端直接在隔離 iframe 中渲染可點擊互動的看板與表單介面。

把 MCP 真正用進日常研發流程，通常會卡在三個地方：

1. **遠端服務連不上**：拿了舊文件裡的 `/sse` 位址填進設定，交握直接失敗；
2. **上下文突然變貴**：剛掛上 `chrome-devtools`、`memory`、`context7` 等三四個服務，還沒開始寫程式碼，上下文就先吃掉一兩萬 Token；
3. **純文字輸出互動太差**：工單清單、任務看板、資料庫資料表結構全印成幾百行 Markdown，改個狀態還得再打字讓模型重跑一遍。

這篇基於本機 `agy v1.5.19` 實測與官方 `mcp_servers.md` / `mcp-app-development` 規範，完整拆解 `agy mcp` 指令參數紅線、Lazy Loading 省 Token 機制與 `ui://` 內嵌介面排錯（重型 MCP 代理封裝見 [工程化實戰 #2：MCP 延遲載入代理](/zh-tw/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)，安裝與全域常見故障見 [Antigravity 實戰 FAQ](/zh-tw/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)）。

<!-- more -->

![MCP 傳輸架構與 MCP Apps ui:// 隔離 iframe 通訊機制](/img/antigravity/08-mcp-and-apps-map.webp)

---

## 一、MCP 設定位置、兩種傳輸與 `/sse` 大坑

在 Antigravity 裡，MCP Server 統一寫在 `mcp_config.json` 中，依生效範圍分兩個位置：

| 設定位置 | 生效範圍 | 命名空間與變數支援 | 適用場景 |
| :--- | :--- | :--- | :--- |
| `~/.gemini/config/mcp_config.json` | 全域，所有工作階段自動生效 | 原樣使用設定的 server 名稱 | 個人常用基礎工具（文件查詢、記憶庫、瀏覽器偵錯） |
| `plugins/<name>/mcp_config.json` | 隨所屬外掛啟用/停用 | 自動加前綴 `<plugin>_<server>`；支援 `${PLUGIN_ROOT}` 與 `${PLUGIN_DATA}` | 團隊共享工具、附帶獨立前端介面的 MCP Apps |

### 1. 僅支援兩種傳輸：Stdio 與 Streamable HTTP

一份標準的 `mcp_config.json` 長這樣：

```json
{
  "mcpServers": {
    "sqlite-helper": {
      "command": "sqlite-mcp-server",
      "args": ["/path/to/database.db"],
      "env": {
        "DB_READONLY": "true"
      }
    },
    "remote-service": {
      "url": "https://mcp.mycompany.com/mcp"
    }
  }
}
```

兩種傳輸的欄位非常乾淨：

- Stdio（本機程序）由 Language Server 直接啟動本機執行檔或腳本，透過標準輸入輸出通訊。必填 `command`，選填 `args`（字串陣列）和 `env`（注入程序的環境變數鍵值物件）。
- Streamable HTTP（遠端服務）遵循 MCP 2025-03-26 規範，只需填 `url`（為了相容早期設定，舊鍵名 `serverUrl` 也能識別）。

{% note warning %}
**常見大坑：不支援舊版 HTTP+SSE（MCP spec 2024-11-05）**
很多早期開源 MCP 服務預設開放的是 `/sse` 端點。Antigravity **不支援**舊版 HTTP+SSE 傳輸，把 `url` 指向 `/sse` 會直接連線失敗。遠端服務必須填它的 Streamable HTTP 端點（通常是 `/mcp`）；如果上游服務確實只支援舊版 SSE 且短期內無法升級，只能退一步，用 `mcp-remote` 這類 Stdio 橋接器包一層，在 `mcp_config.json` 裡以 Stdio 方式設定：
```json
{
  "mcpServers": {
    "legacy-sse-bridge": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://legacy.example.com/sse"]
    }
  }
}
```
{% endnote %}

### 2. 用 `agy mcp` 管理服務：記住參數順序紅線

不想手動改 JSON 時，直接用 `agy mcp` 的 5 個子指令就行：`add`、`remove`、`list`、`enable`、`disable`。

我在本機跑 `agy mcp add --help` 時，裡面有一條必須特別畫重點的規則：**所有 flags（`-e`/`--env`、`-H`/`--header`、`-t`/`--type`）必須寫在 `<name>` 前面**，一旦把 `-e` 或 `-H` 順手敲在 server 名稱後面，指令會直接拒絕執行。

另外兩個順手的小規律：
- 目標參數以 `http://` 或 `https://` 開頭時，CLI 會自動判定為 `http` 類型，一般不用額外加 `-t http`；
- 如果 Stdio 啟動指令或它的參數本身以 `-` 開頭，在 `<name>` 和指令之間插一個 `--` 做分隔，避免被 CLI 當成自身的 flag 解析。

看三條最常用的真實寫法：

```bash
# 1. 本機 Stdio：用 npx 啟動檔案系統 MCP
agy mcp add fs npx -y @modelcontextprotocol/server-filesystem /work

# 2. 遠端 Streamable HTTP：-H 必須寫在 <name> 前面，https 自動識別為 http 類型
agy mcp add -H "Authorization: Bearer YOUR_TOKEN" api https://example.com/mcp

# 3. 帶環境變數的容器化 Stdio：-e 在前，指令參數含 -i 時用 -- 隔離
agy mcp add -e GITHUB_TOKEN=ghp_xxx gh -- docker run -i ghcr.io/github/mcp
```

加完之後用 `agy mcp list` 查看狀態，暫時不用某套服務直接 `agy mcp disable <name>` 關掉，不用來回刪設定再重新貼上。在圖形介面裡，也可以從右上角 **Additional Options (...) > MCP Servers** 查看已連線的服務和工具清單。

---

## 二、延遲載入（Lazy Loading）：別讓工具 Schema 吃光上下文

在第 3 篇聊上下文預算時提過一個現實問題：MCP 掛得越多，System Prompt 越容易爆炸。

拿我這台機器上目前掛著的 4 個常見 MCP Server 實測一下，直接統計 `<appDataDir>/mcp/` 目錄裡寫入磁碟的工具 Schema 檔案大小：

| MCP Server | 磁碟檔案數 | Schema 目錄總位元組 | 典型工具 |
| :--- | :--- | :--- | :--- |
| `chrome-devtools` | 38 個 JSON | 38,281 B | `new_page`、`take_snapshot`、`list_network_requests`、`evaluate_script` 等 |
| `context7` | 3 個（含 `instructions.md`） | 10,047 B | `resolve-library-id`、`query-docs` |
| `memory` | 9 個 JSON | 8,237 B | `create_entities`、`search_nodes`、`read_graph` 等 |
| `jira-internal` | 2 個 JSON | 8,209 B | `jira_get_issue`、`jira_search` |

僅僅 4 個常用服務，光工具定義 JSON 加起來就已經 **64,774 位元組**（換算成 Token 大約 1.6 萬到 2 萬）。如果每個工作階段開場都把這些完整 JSON Schema 全部塞進 System Prompt（Eager 模式），哪怕我只是想讓 Agent 改一行 Shell 腳本，第一輪送出去就得先白白背上近兩萬 Token 的工具說明書；掛到十幾個服務時，上下文視窗直接被工具定義佔去一大截。

Antigravity 預設用 **Lazy Loading（延遲載入）** 化解了這個問題：

1. 首輪只提供名錄——System Prompt 裡只列出每個已連線 MCP Server 的名稱和工具名稱清單，幾百 Token 就夠了，不塞詳細參數 Schema；
2. Schema 寫入磁碟按需讀取——每個工具的完整 JSON 定義（以及選填的 `instructions.md` 最佳實踐說明）被快取到 `<appDataDir>/mcp/<serverName>/<toolName>.json`；
3. 呼叫前讀定義、統一路由執行——只有當模型判斷某一步真的需要用某個 MCP 工具時，才會先 `read_file` 讀對應的 `<toolName>.json` 確認輸入參數格式。隨後再透過內建的 `call_mcp_tool`（MCP 資源則用 `list_resources` / `read_resource`）路由給 Language Server 執行。

實作裡再搭配一條收納習慣效果更好：**常用基礎工具放全域，低頻或專案專屬 MCP 封裝進外掛**。外掛裡的 MCP 會自動帶上 `<plugin>_<server>` 命名空間防撞名。不用的時候一鍵停用外掛，連名錄都不會出現在提示詞裡，比把十幾個服務全堆在全域 `~/.gemini/config/mcp_config.json` 裡清爽得多。

{% note info %}
**延伸區分：Schema 延遲載入 ≠ 程序/容器延遲載入**
這裡講的內建 Lazy Loading 解決的是**上下文 Token 膨脹**（延遲載入工具 JSON Schema），但 `mcp_config.json` 裡設定的本機程序或 Docker 容器預設仍會隨工作階段一起啟動。如果你掛了 Chrome DevTools 或 Docker 化的 Jira 這類重型 MCP、希望在真正 `tools/call` 時才按需啟動瀏覽器或容器，可以看進階實戰篇 [MCP 延遲載入代理與 Chrome 工作階段分頁群組](/zh-tw/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)。
{% endnote %}

![agy mcp 指令實測與外掛化 MCP 熱重整排錯速查](/img/antigravity/08-mcp-cli-demo.webp)

---

## 三、MCP Apps（SEP-1865）：給 MCP 工具裝上 `ui://` 互動介面

一般 MCP 工具只能回傳文字或 JSON，模型讀完再總結成文字貼進對話框。遇到看板、視覺化 Diff、日誌過濾器、參數表單這類需要「看一眼並點幾下」的場景，純對話互動效率很低。

Antigravity 實作了 **MCP Apps（SEP-1865，`@modelcontextprotocol/ext-apps`）** 並補充了幾項宿主擴充，讓一個 MCP Server 不只能吐資料，還能直接內建互動介面。

### 1. 整體運作機制

一個 MCP App 由伺服器端和前端兩部分拼起來：

- **伺服器端**在同一個 MCP Server 上註冊一個 `ui://` 協定的資源，MIME 類型必須嚴格寫成 `text/html;profile=mcp-app`；
- **工具宣告**在 `_meta.ui.resourceUri` 裡指向這個 `ui://` 位址（舊版扁平寫法 `_meta["ui/resourceUri"]` 仍相容；但只要 URI 不是以 `ui://` 開頭，宿主就會直接丟棄整個 UI 中繼資料）；
- 宿主渲染方面，每當工具執行（或使用者從入口主動開啟），Antigravity 會**即時拉取**該 `ui://` HTML 文件（上限 **10 MiB**，**絕不寫入對話軌跡**）。隨後將它放進擁有獨立 origin 的隔離 `iframe` 裡，並透過 `postMessage` 上的 JSON-RPC 雙向通訊。

完整互動閉環如下：

{% mermaid %}
sequenceDiagram
    autonumber
    participant M as 模型 / 使用者入口
    participant H as Antigravity 宿主 (LS + UI)
    participant S as MCP Server
    participant F as 隔離 iframe (ui:// App)

    M->>H: 呼叫帶 _meta.ui.resourceUri 的工具（或點擊入口傳 {}）
    H->>S: tools/call（執行工具）
    H->>S: resources/read（即時拉取 ui:// HTML，<= 10 MiB，不存軌跡）
    S-->>H: 回傳 content + structuredContent 與 HTML 文件
    H->>F: 獨立 origin 渲染 iframe
    F->>H: app.connect()（ui/initialize + initialized）
    H-->>F: 回傳 hostCapabilities 與 hostContext（主題/CSS 變數）
    H-->>F: 推送 ontoolinput（輸入參數）與 ontoolresult（結果 <= 1 MiB）
    Note over F: 使用者在介面上編輯狀態 / 點擊查詢大資料
    F->>H: app.callServerTool()（並行 <= 4，呼叫 app-only 工具）
    H->>S: 轉發 tools/call 至同一 Server
    S-->>F: 回傳最新資料或持久化確認
    F->>H: app.updateModelContext() / sendMessage()
    H-->>M: 掛上下文膠囊到下一則訊息 / 觸發模型繼續處理
{% endmermaid %}

### 2. 伺服器端寫法與三種宿主展示入口

以 Python FastMCP 風格的寫法為例，把對話內嵌、側邊面板、全域整頁和前端專用回呼工具放在一起看最直覺：

```python
APP_URI = "ui://tasks/app.html"

# 1. 僅在對話流中內嵌渲染
INLINE = {"ui": {"resourceUri": APP_URI}}

# 2. 同時掛載到側邊欄 "+" 選單與左側全域導覽
PANE = {
    "ui": {"resourceUri": APP_URI},
    "com.google.antigravity/ui": {
        "entrypoints": [
            {"type": "aux_pane", "title": "Tasks"},
            {"type": "global", "title": "Tasks"},
        ]
    },
}

# 3. 僅允許前端 UI 回呼，對模型完全隱藏
APP_ONLY = {"ui": {"visibility": ["app"]}}

mcp.tool(title="Create a task board", meta=INLINE)(create_board)
mcp.tool(name="open_tasks", title="Tasks", meta=PANE)(open_tasks)
mcp.tool(meta=APP_ONLY)(app_save_board)

mcp.resource(
    APP_URI,
    name="Tasks app",
    mime_type="text/html;profile=mcp-app",
    meta={"ui": {"prefersBorder": False}},
)(app_html)
```

三種展示入口的差異很關鍵，直接決定了前端要怎麼寫防錯：

| 入口類型 | 設定方式 | 尺寸與行為 | 易踩坑點 |
| :--- | :--- | :--- | :--- |
| **對話內嵌（inline）** | 僅設 `_meta.ui.resourceUri` | 預設開啟 auto-resize，起始 `150px`，隨內容最高撐到 `800px` | 適合單次結果卡片，不適合放複雜多欄工作台 |
| **側邊輔助面板（`aux_pane`）** | `com.google.antigravity/ui.entrypoints` 設 `aux_pane` | 可從側邊欄 `+` 選單開啟，鋪滿容器；對話中模型再次呼叫同一工具會**直接重整已開啟面板** | 很適合做「Agent 驅動 UI」；入口必須掛在有 `resourceUri` 的工具上否則會被丟棄 |
| **左側全域整頁（`global`）** | `com.google.antigravity/ui.entrypoints` 設 `global` | 從左側邊欄開啟獨立整頁，鋪滿容器 | **無目前工作階段上下文**，宿主不提供 `message` 和 `updateModelContext`，必須依能力隱藏對應按鈕 |

{% note info %}
**入口啟動的隱形規則**：使用者從 `+` 選單或左側邊欄直接點開 MCP App 時，宿主會用**空物件 `{}`** 呼叫對應的工具。所以掛了 `entrypoints` 的工具，**所有參數都必須做成選填**，並在收到 `{}` 時回傳一個可用的預設畫面，不要一開始就因為缺參數拋出驗證錯誤。
{% endnote %}

### 3. `visibility` 權限、1 MiB 軌跡上限與回傳拆分

寫 MCP App 工具時，有三道資料邊界必須提前設計好：

1. 工具可見性（`visibility`）可選 `["model"]`、`["app"]` 或兩者（省略或留空預設兩者都有）。把儲存狀態、分頁查詢、拉取完整明細這類純 UI 互動 API 標成 `["app"]`，既不會污染模型的工具清單，又能防止模型誤呼叫；反過來，如果某個工具 `visibility` 裡不含 `"app"`，前端呼叫它會被宿主直接攔下。
2. 回傳內容一分為二——工具回傳時同時填 `content`（給模型讀的精簡文字摘要）和 `structuredContent`（給前端渲染的結構化資料）。記住邊界：**模型只看 `content`，App 會看到完整的 `CallToolResult` 物件**，不要把不想讓模型讀到的金鑰或內部原始欄位塞進回傳結果。
3. 1 MiB 軌跡結果上限——Antigravity 存入對話軌跡的單次 `CallToolResult` 上限是 **1 MiB**。一旦超出，前端只會收到 `ontoolinput`（輸入參數），收不到結果本體。所以碰到大表格、長日誌、大圖中繼資料，主工具只回傳輕量摘要和查詢 ID，完整資料交給前端啟動後呼叫一個 `visibility: ["app"]` 的工具非同步拉取。

### 4. 前端 SDK、宿主能力與 AGY 專屬擴充

前端不要自己手刻 `window.postMessage` 協定——官方 SDK `@modelcontextprotocol/ext-apps`（Vanilla 用 `App`，React 用 `@modelcontextprotocol/ext-apps/react` 的 `useApp` 和 `useHostStyles`）已經把交握、版本協商、`ping`、自動撐高和訊息驗證都封裝好了。

因為預設 CSP 會攔截所有外部腳本和樣式表，前端必須打包成**單一自包含 HTML 檔案**（推薦 Vite + `vite-plugin-singlefile`，或者用 `esbuild --bundle` 內嵌進 HTML）。初始化程式碼記住一條鐵律：**先掛好回呼，再去呼叫 `connect()` 交握**：

```ts
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'Tasks', version: '1.0.0' }, {});

// 必須在 connect() 之前註冊，否則交握完成後瞬間推送的輸入參數與結果會漏接
app.ontoolinput = ({ arguments: args }) => renderLoading(args);
app.ontoolresult = (result) => render(result.structuredContent);
app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

await app.connect();
const ctx = app.getHostContext();
if (ctx?.theme) applyDocumentTheme(ctx.theme);
if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
```

配色方面，宿主透過 `hostContext.styles.variables` 注入標準 CSS 變數（`--color-background-*`、`--color-text-*`、`--color-border-*`、`--color-ring-*`、`--font-sans`）。寫樣式時**一定要給 `var(...)` 帶 fallback**（因為缺少的 token 不會被送出），並在 `onhostcontextchanged` 裡重新呼叫 `applyHostStyleVariables`，否則使用者切換深淺主題時介面會跑版。

交握完成後，先查 `app.getHostCapabilities()` 再決定顯示哪些互動按鈕。宿主提供的能力清單如下：

| SDK / 擴充方法 | 依賴能力 | Antigravity 實際行為與限制 |
| :--- | :--- | :--- |
| `app.callServerTool()` | `serverTools` | 只能呼叫所屬 Server 自己已啟用且含 `"app"` 可見性的工具；**每個 App 最多 4 個並行請求**，關閉頁面或重新載入時自動 abort |
| `app.sendMessage()` | `message` | 僅支援文字；預設發往目前工作階段；帶 `_meta: {"com.google.antigravity/message": {"target": "new"}}` 可在同專案新開背景工作階段並回傳 `conversationId` |
| `app.updateModelContext()` | `updateModelContext` | 用 `text` / `resource_link` 替換待附加上下文（空 `content` 清空），在使用者下一則訊息上顯示為**上下文膠囊**；僅應在使用者點擊操作後觸發 |
| `app.openLink()` | `openLinks` | 僅允許 `http` / `https`，在外部開啟連結 |
| `com.google.antigravity/toggle-aux-pane` | 未宣告（AGY 擴充） | 透過 `app.request()` 呼叫，傳 `{"tabType": "fileView", "uri": "file:///..."}` 在側邊欄新開工作區檔案分頁；無側邊欄或 URI 無效回傳 `{"isError": true}`，非 AGY 宿主回傳 `-32601` |

呼叫 `toggle-aux-pane` 時因為 SDK 會丟棄未知的 capability key，直接走通用 `app.request()` 並做好 `-32601` 降級即可：

```ts
const result = await app.request(
  {
    method: 'com.google.antigravity/toggle-aux-pane',
    params: { tabType: 'fileView', uri: 'file:///path/to/file.ts' },
  },
  z.object({ isError: z.boolean().optional() }).passthrough(),
);
```

### 5. 安全隔離、沒有 Teardown 事件與 CSP 管控

寫過瀏覽器擴充功能或 WebView 的人，最容易在 MCP App 上踩三個安全與生命週期的坑：

1. 別指望瀏覽器本機儲存。每個檢視都執行在獨立新分配 origin 的隔離 iframe 裡，`localStorage`、`IndexedDB` 和 Cookie 不是直接不可用，就是在關閉／重新載入時被清空；而且跨檢視互不共享。
2. AGY 不發送 `ui/resource-teardown`。iframe 被關閉、切走或重新載入前**不會給前端任何提前通知**，進行中的 `tools/call` 也會被直接中斷。千萬別等「關閉前再儲存」，使用者每次改動狀態都必須立刻透過 `app.callServerTool()` 呼叫 app-only 工具持久化到伺服器端。
3. 預設 CSP 是 `default-src 'none'`。只放行行內 `<script>`/`<style>` 和 `data:`/`blob:` 類型的圖片、字型、媒體，直接 `fetch`、WebSocket、巢狀 iframe 和表單送出全都會被擋下。如果確實需要外部資源，必須在 `ui://` 資源的 `_meta.ui.csp` 裡依分類宣告**裸 origin**（支援 `*.` 萬用子網域和連接埠；只要混進路徑、引號或關鍵字，整條會被靜默丟棄）：
   - `resourceDomains`：外部腳本、樣式、圖片、字型、媒體
   - `connectDomains`：`fetch`、XHR、WebSocket
   - `frameDomains`：巢狀 iframe
   - `baseUriDomains`：`<base href>`

   即便如此，能走 `app.callServerTool()` 呼叫自家伺服器端完成的請求，就**不要**開 `connectDomains`——伺服器端本來就握有驗證憑證，而且所有動作都留在 MCP 呼叫鏈裡可稽核。

---

## 四、外掛化打包、單服務熱重整與排錯速查

把自行開發的 MCP Server 或 MCP App 封裝成外掛，是本機偵錯和團隊分發最省心的方式。直接把目錄放到 `~/.gemini/config/plugins/<name>/`，Antigravity 會自動偵測，不需要額外跑安裝或註冊指令：

```text
~/.gemini/config/plugins/tasks/
├── plugin.json       # 必填：{"name": "tasks", "description": "..."}
├── mcp_config.json   # 該外掛攜帶的 MCP Server 設定
├── bin/tasks-server  # 伺服器端執行檔或啟動腳本
└── assets/logo.svg   # 選填圖示
```

`mcp_config.json` 裡用內建預留位置 `${PLUGIN_ROOT}`（展開為外掛目錄）和 `${PLUGIN_DATA}`（展開為該外掛專屬持久化資料目錄），徹底告別寫死絕對路徑：

```json
{
  "mcpServers": {
    "tasks": {
      "command": "bash",
      "args": ["${PLUGIN_ROOT}/bin/tasks-server", "--data_dir=${PLUGIN_DATA}"]
    }
  }
}
```

注意命名空間規則：上面外掛叫 `tasks`、裡面的 server 鍵名也叫 `tasks`，執行期它的實際註冊名稱是 `tasks_tasks`（`<plugin>_<server>`）。查日誌、呼叫 RPC 都要用這個全名。

### 1. 改程式碼不用重啟整個用戶端：單服務熱重整 + 前端零編譯迭代

新放進去的外掛會被自動識別，但已經在跑的舊 Server 程序還拿著舊程式碼。除了去 UI 裡的 **MCP Servers** 設定手動點重啟，我在開發偵錯時更習慣直接在 Antigravity 終端機裡呼叫本機 Language Server 的 `RefreshMcpServers` RPC，只精準重啟這一個服務：

```bash
curl -sf -H "Content-Type: application/json" \
  -H "x-codeium-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" \
  -d '{"serverName": "tasks_tasks"}' \
  "http://${ANTIGRAVITY_LS_ADDRESS:-localhost:5387}/exa.language_server_pb.LanguageServerService/RefreshMcpServers"
```

至於前端 UI 偵錯，因為 `ui://` HTML 每次開啟都會即時向伺服器端拉取，只要讓伺服器端優先從一個環境變數（例如 `TASKS_APP_HTML`）讀取本機打包好的 HTML 路徑即可。改完頁面程式碼後重新建置單一檔案、關掉再重開檢視，就能立刻看到最新介面，完全不用反覆重啟 MCP 程序。

### 2. MCP Apps 常見故障速查

把開發 MCP App 時最常遇到的幾種現象和定位路徑收在一張表裡，真的撞上了按行對照就行：

| 現象 | 常見根因 | 排查重點 | 對應解法 |
| :--- | :--- | :--- | :--- |
| 開啟後直接報錯、不顯示介面 | 資源 MIME 不符、體積超限或未宣告能力 | 確認資源回傳 `text/html;profile=mcp-app`、非空文字且小於 `10 MiB`，伺服器端已宣告 `resources` 能力 | 修正 MIME 與能力宣告，精簡內嵌資源體積 |
| 介面一片白畫面 | `app.connect()` 未執行/拋例外，或腳本被 CSP 攔掉 | 看主控台是否報 CSP 攔截或未打包外部 JS/CSS | 用 `vite-plugin-singlefile` 打成單一檔案 HTML，或給外部資源補裸 origin `resourceDomains` |
| 有輸入參數展示，但沒有渲染資料 | 回傳超過 `1 MiB` 上限，或回呼註冊晚於 `connect()` | 檢查 `CallToolResult` 體積；核對 `ontoolresult` 註冊順序 | 先註冊所有 `on*` 回呼再 `await app.connect()`；大資料改由 `["app"]` 工具非同步拉取 |
| 前端 `tools/call` 失敗或按鈕無反應 | 缺 `"app"` 權限、跨 Server 呼叫、超 4 並行或處於 `global` 頁 | 檢查 `visibility`、是否同 Server、進行中並行數及 `app.getHostCapabilities()` | 補齊 `"app"` 可見性，限制並行 ≤ 4，`global` 頁隱藏 `message`/`updateModelContext` 按鈕 |
| 切換深淺主題後顏色錯亂 | 只在首次掛載套用了主題變數，未監聽變化 | 檢查是否繫結 `onhostcontextchanged` 與 CSS 變數 fallback | 在 `onhostcontextchanged` 裡重跑 `applyHostStyleVariables`（React 用 `useHostStyles`） |

關於怎麼把 MCP Server、Rules、Skills 和 Hooks 一起打成一個標準的 `plugin.json` 團隊外掛包，以及多儲存庫 Marketplace 和組態繼承機制，下一篇接著展開。

---

## 系列導覽

- 目錄：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[Hooks：用 `hooks.json` 做生命週期攔截與參數改寫](/zh-tw/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)
- 下一篇：[Plugins 與團隊共享：`plugin.json`、Marketplace 與組態繼承](/zh-tw/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/)
