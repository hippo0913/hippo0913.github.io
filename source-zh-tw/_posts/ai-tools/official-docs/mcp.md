---
title: 精讀官方文件：透過 MCP 將 Claude Code 連接到工具
date: 2026-03-18 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP 與工具整合
categories: [AI 工具系列]
series: claude-code
series_index: 12
description: MCP（Model Context Protocol）是連接 Claude Code 與外部工具的開源標準協定。本文精讀官方文件，詳解三種傳輸方式、設定作用域、動態認證、工具搜尋與企業級管控。
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/zh-TW/mcp
---

> 💬 hippo：這是 Claude Code 官方文件精讀系列的其中一篇。MCP 是我最期待深挖的功能——它讓 Claude Code 從「程式碼助手」升級為「全能管家」。

---

## 一、這個功能是什麼

**MCP（Model Context Protocol，模型上下文協定）** 是一個開源標準協定，用於連接 AI 應用程式與外部工具。簡單來說，它讓 Claude Code 能直接呼叫你的資料庫、API、監控系統、專案管理工具等，無需複製貼上，Claude 透過協定即可直接與這些系統對話。

想像一下這些情境：

- 讓 Claude 讀取 JIRA 任務，寫完程式碼後自動建立 GitHub PR
- 讓 Claude 查詢 Sentry 錯誤日誌，分析正式環境問題
- 讓 Claude 連接 PostgreSQL，用自然語言查詢資料並產生報表
- 讓 Claude 回應 Telegram 訊息、Discord 聊天、webhook 事件——它不只是主動執行任務，還能被動回應外部事件

<!-- more -->

---

## 二、官方教學精讀

### 2.1 安裝與管理 MCP 伺服器

Claude Code 支援三種傳輸方式來連接 MCP 伺服器：

```bash
# HTTP 方式（推薦雲端服務，最廣泛支援）
claude mcp add --transport http notion https://mcp.notion.com/mcp

# 帶 Bearer Token 認證
claude mcp add --transport http secure-api https://api.example.com/mcp \
  --header "Authorization: Bearer your-token"

# Stdio 方式（本機程序，直接存取系統資源）
claude mcp add --transport stdio --env AIRTABLE_API_KEY=YOUR_KEY airtable \
  -- npx -y airtable-mcp-server
```

**三種傳輸方式比較：**

| 傳輸方式 | 適用情境 | 優點 | 缺點 |
|---|---|---|---|
| HTTP | 雲端服務、線上 API（Notion、Stripe） | 支援最廣泛，設定簡單 | 需要網路連線 |
| SSE | 需要伺服器主動推播的情境 | 伺服器可即時推播 | 相對小眾 |
| Stdio | 本機工具、資料庫 | 直接存取系統資源，無需網路 | 需要本機安裝相依套件 |

**日常管理指令：**

```bash
claude mcp list              # 列出所有已設定的伺服器
claude mcp get github        # 檢視特定伺服器詳情
claude mcp remove github     # 移除伺服器
claude mcp add-json <名稱> '<JSON設定>'        # 從 JSON 設定匯入
claude mcp add-from-claude-desktop             # 從 Claude Desktop 一鍵匯入
```

在 Claude Code 工作階段內，輸入 `/mcp` 可以檢視所有伺服器的連線狀態。

幾個值得注意的特性：

- **動態工具更新**：伺服器端新增工具後，會透過 `list_changed` 通知自動重新整理，不需要斷開重連
- **頻道推播**：伺服器宣告 `claude/channel` 能力，並於啟動時加上 `--channels` 旗標，Claude 就能被動回應外部事件（CI 結果、監控告警等）
- **Claude.ai 自動同步**：登入 Claude.ai 帳號後，你在 Claude.ai 中新增的 MCP 伺服器會自動可用，可使用 `ENABLE_CLAUDEAI_MCP_SERVERS=false` 停用

**外掛 MCP 伺服器**是官方新增的能力：外掛可以隨附自己的 MCP 伺服器，啟用外掛時自動啟動，無需手動設定。外掛根目錄的 `.mcp.json` 使用兩個特殊環境變數——`${CLAUDE_PLUGIN_ROOT}`（外掛安裝路徑）與 `${CLAUDE_PLUGIN_DATA}`（外掛持久化資料路徑）：

```json
{
  "mcpServers": {
    "database-tools": {
      "command": "${CLAUDE_PLUGIN_ROOT}/servers/db-server",
      "args": ["--config", "${CLAUDE_PLUGIN_ROOT}/config.json"],
      "env": { "DB_URL": "${DB_URL}" }
    }
  }
}
```

### 2.2 設定作用域與環境變數

MCP 伺服器可以設定在三個不同的作用域：

| 作用域 | 儲存位置 | 可見範圍 | 適用情境 |
|---|---|---|---|
| Local（預設） | `~/.claude.json`（專案路徑下） | 僅自己、僅目前專案 | 個人實驗、敏感憑證 |
| Project | 專案根目錄 `.mcp.json` | 所有團隊成員 | 團隊共用工具 |
| User | `~/.claude.json` | 本機所有專案 | 個人常用跨專案工具 |

```bash
# 新增不同作用域的伺服器
claude mcp add --transport http stripe https://mcp.stripe.com              # 預設 Local
claude mcp add --transport http github --scope project https://api.githubcopilot.com/mcp/
claude mcp add --transport http hubspot --scope user https://mcp.hubspot.com/anthropic
```

Project scope 首次使用時會跳出確認提示，防止惡意儲存庫悄悄注入 MCP 伺服器。可以用 `claude mcp reset-project-choices` 重設確認紀錄。

**環境變數展開**讓 `.mcp.json` 可以安全提交到 Git——設定檔大家共用，憑證各自管理：

```json
{
  "mcpServers": {
    "api-server": {
      "type": "http",
      "url": "${API_BASE_URL:-https://api.example.com}/mcp",
      "headers": {
        "Authorization": "Bearer ${API_KEY}"
      }
    }
  }
}
```

`${VAR}` 直接參照環境變數，`${VAR:-default}` 在變數未設定時使用預設值。這五個欄位都支援：`command`、`args`、`env`、`url`、`headers`。

還有幾個實用的參照與互動機制：

- **MCP 資源參照**：`@server-name:resource-path`，像引用本機檔案一樣參照 MCP 伺服器暴露的資源
- **MCP 提示作為指令**：伺服器公開的提示（Prompt）可以直接當作 Claude Code 的斜線指令使用
- **Elicitation（引發請求）**：伺服器在執行過程中可以中途請求使用者輸入，支援表單模式與 URL 模式，讓互動式工作流程成為可能

### 2.3 認證與進階功能

許多雲端 MCP 伺服器需要身分驗證，Claude Code 內建 OAuth 2.0 支援。三種常見情境：

```bash
# 固定回呼連接埠（比對預先註冊的重新導向 URI）
claude mcp add --transport http --callback-port 8080 my-server https://mcp.example.com/mcp

# 預先設定用戶端 ID（伺服器不支援動態用戶端註冊時）
claude mcp add --transport http --client-id <YOUR_CLIENT_ID> --callback-port 8080 \
  my-server https://mcp.example.com/mcp
```

如果標準 OAuth 中繼資料端點回傳錯誤，可以在 `.mcp.json` 中覆寫探索端點（需 v2.1.64+，URL 必須使用 `https://`）：

```json
{
  "mcpServers": {
    "my-server": {
      "type": "http",
      "url": "https://mcp.example.com/mcp",
      "oauth": {
        "authServerMetadataUrl": "https://auth.example.com/.well-known/openid-configuration"
      }
    }
  }
}
```

**headersHelper 動態認證**用來解決非 OAuth 情境（Kerberos、短期權杖、內部 SSO 等），每次連線時執行腳本產生請求標頭：

```json
{
  "mcpServers": {
    "internal-api": {
      "type": "http",
      "url": "https://mcp.internal.example.com",
      "headersHelper": "/opt/bin/get-mcp-auth-headers.sh"
    }
  }
}
```

也支援行內指令：`"headersHelper": "echo '{\"Authorization\": \"Bearer '\"$(get-token)\"'\"}'"`。

**headersHelper 要求：**

| 要求 | 說明 |
|---|---|
| 輸出格式 | 必須輸出字串鍵值對的 JSON 物件 |
| 執行環境 | 在 shell 中執行，10 秒逾時 |
| 優先權 | 動態標頭會覆寫同名的靜態 `headers` |
| 執行時機 | 每次連線時執行（工作階段啟動與重新連線） |

注意它沒有快取機制，腳本需要自行處理權杖重用。

MCP 輸出預設限制為 25,000 tokens，超過 10,000 會發出警告。可以透過 `MAX_MCP_OUTPUT_TOKENS` 環境變數調整。此外，`claude mcp serve` 指令可以把 Claude Code 本身作為 MCP 伺服器，供其他應用程式呼叫。

### 2.4 工具搜尋與企業管控

**工具搜尋**用來解決多 MCP 伺服器情境下的上下文溢位問題。當工具描述超過上下文視窗的 10% 時，會自動啟用按需載入——只有實際需要的工具才會載入上下文。

**ENABLE_TOOL_SEARCH 設定值：**

| 值 | 行為 |
|---|---|
| （未設定） | 預設啟用；`ANTHROPIC_BASE_URL` 指向非官方主機時停用 |
| `true` | 始終啟用 |
| `auto` | 工具超過 10% 上下文時觸發 |
| `auto:5` | 在自訂閾值（5%）時觸發 |
| `false` | 停用，所有工具預先載入 |

```bash
ENABLE_TOOL_SEARCH=auto:5 claude  # 自訂 5% 閾值
ENABLE_TOOL_SEARCH=false claude   # 完全停用
```

工具搜尋需要 Sonnet 4+ 或 Opus 4+ 模型，Haiku 不支援。

**企業管控**透過 `managed-mcp.json` 實現集中控制，部署到系統目錄後使用者無法修改：

| 作業系統 | 部署路徑 |
|---|---|
| macOS | `/Library/Application Support/ClaudeCode/` |
| Linux/WSL | `/etc/claude-code/` |
| Windows | `C:\Program Files\ClaudeCode\` |

```json
{
  "mcpServers": {
    "github": { "type": "http", "url": "https://api.githubcopilot.com/mcp/" },
    "company-internal": {
      "type": "stdio",
      "command": "/usr/local/bin/company-mcp-server",
      "args": ["--config", "/etc/company/mcp-config.json"],
      "env": { "COMPANY_API_URL": "https://internal.company.com" }
    }
  }
}
```

搭配 **Allowlist/Denylist** 進行細粒度策略控制：

```json
{
  "allowedMcpServers": [
    { "serverName": "github" },
    { "serverCommand": ["npx", "-y", "@modelcontextprotocol/server-filesystem"] },
    { "serverUrl": "https://mcp.company.com/*" }
  ],
  "deniedMcpServers": [
    { "serverName": "dangerous-server" },
    { "serverUrl": "https://*.untrusted.com/*" }
  ]
}
```

**限制規則類型：**

| 規則類型 | 比對方式 | 適用伺服器 |
|---|---|---|
| `serverName` | 依設定的伺服器名稱比對 | 所有類型 |
| `serverCommand` | 依指令與參數精確比對（順序必須一致） | 僅 Stdio |
| `serverUrl` | 依 URL 萬用字元比對 | 僅遠端（HTTP/SSE） |

關鍵規則：指令比對是精確比對——參數順序與個數必須完全一致；Denylist 優先權最高，Allowlist 中的伺服器只要符合 Denylist 就會被阻擋。

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我實際使用 MCP 過程中的經驗：

### 情境一：團隊專案使用 Project scope + 環境變數

團隊專案最推薦的做法是在 `.mcp.json` 中使用環境變數，安全提交到 Git，每個人再設定自己的環境變數：

```bash
# 每人在 .zshrc 中設定
export NOTION_API_KEY="secret_xxx"
export SENTRY_AUTH_TOKEN="xxx"
```

```json
{
  "mcpServers": {
    "notion": {
      "type": "http",
      "url": "https://mcp.notion.com/mcp",
      "headers": { "Authorization": "Bearer ${NOTION_API_KEY}" }
    }
  }
}
```

新成員 clone 專案後，只需設定環境變數就能直接使用，零設定成本。

### 情境二：連接 PostgreSQL 進行自然語言查詢

```bash
claude mcp add --transport stdio db -- npx -y @bytebase/dbhub \
  --dsn "postgresql://readonly:password@localhost:5432/analytics"
```

新增後就可以用自然語言查詢資料：`"本月總收入是多少？"`、`"找出 90 天內未購買的客戶"`。建議使用唯讀帳號，避免 Claude 意外修改資料。

### 情境三：headersHelper 搭配內部 SSO

公司內部 MCP 伺服器走 SSO 認證，token 每小時過期。用 headersHelper 寫一支腳本自動取得短期權杖，每次連線時執行，10 秒逾時完全夠用。注意腳本裡要自己處理 token 快取，否則每次都重跑一遍 SSO 流程會很慢。

### 情境四：工具搜尋解決上下文溢位

專案裡設定了 8 個 MCP 伺服器，工具描述撐爆了上下文視窗。設定 `ENABLE_TOOL_SEARCH=auto:5` 將閾值降到 5%，按需載入後上下文佔用明顯下降。不過 Haiku 模型不支援這項功能，必須使用 Sonnet 4+ 以上。

---

## 四、常見問題

**Q: HTTP、SSE、Stdio 三種方式怎麼選？**

A: 雲端服務（Notion、GitHub、Sentry）選 HTTP，需要即時推播選 SSE，本機工具（資料庫、檔案系統）選 Stdio。不確定就選 HTTP，它的支援度最廣泛。

**Q: MCP 伺服器連線失敗怎麼排查？**

A: 三步驟排查：先用 `curl -I <URL>` 測試端點是否可達，再用 `claude mcp get <名稱>` 檢視設定詳情，最後查看 `~/.claude/logs/` 下的日誌。

**Q: 如何把 Claude Code 本身作為 MCP 伺服器？**

A: 執行 `claude mcp serve`，接著在呼叫端的設定中新增 stdio 類型並指向 `claude mcp serve` 即可。

---

## 五、小結

MCP 是 Claude Code 的「超能力擴充槽」，透過標準協定連接外部工具。核心重點：三種傳輸方式選 HTTP 不會錯、團隊專案用 Project scope + 環境變數、企業管控靠 managed-mcp.json + Allowlist/Denylist。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：Subagents（子代理）](/zh-tw/2026/03/19/ai-tools/official-docs/sub-agents/)
- 下一篇：[精讀官方文件：Claude Code 設定](/zh-tw/2026/03/17/ai-tools/official-docs/settings/)

---

*本文精讀自 [透過 MCP 將 Claude Code 連接到工具](https://code.claude.com/docs/zh-TW/mcp)*

*最後更新：2026-03-31*
