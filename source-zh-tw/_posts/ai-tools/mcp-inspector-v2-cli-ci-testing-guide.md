---
title: MCP Inspector v2：CLI 門禁與壓測實戰
date: 2026-12-27 23:25:00
updated: 2026-12-27 23:25:00
tags:
  - MCP 與工具整合
  - 工程化實戰
  - Hooks 與自動化
categories:
  - AI 工具系列
description: 實測 MCP Inspector v2.21.0：--cli 跑 stdio/HTTP 冒煙、--strict 檢核、--load 壓測與 mcpdo 複用，附結束碼表。
cover: /img/ai-tools/mcp-inspector-cli-ci-cover.webp
---

寫完一個 MCP Server 後，最磨人的環節往往是改完一行程式碼就得重啟 Claude Code 或 Antigravity，再靠人工敲幾輪對話確認工具沒掛。`@modelcontextprotocol/inspector` 的舊版 v1 將在 2027 年 1 月 1 日結束維護，2026 年 12 月底發布的 `v2.21.0` 已把 Web UI、無頭 `--cli`、終端機 `--tui` 和連線複用工具 `mcpdo` 合併進同一個套件，直接就能接入本機回歸測試和 CI 門禁。

這篇基於本機實測環境（Ubuntu Linux 6.8、Node `v22.24.0`、`@modelcontextprotocol/inspector@2.21.0`、`@modelcontextprotocol/server@2.6.0`、`@modelcontextprotocol/node@2.1.3`），整理 v1 遷移差異、stdio 與 Streamable HTTP 自動化冒煙、`--strict` 契約檢核、`--load` 延遲壓測以及 `mcpdo` 的真實邊界。

<!-- more -->

---

## 一、v1 停服在即，v2.21.0 改了哪些核心行為？

舊版 v1 拆成多個子套件，最後一條安全修補掛在 `v1-latest` 標籤上，2027 年 1 月 1 日後不再維護。如果你手裡還有 v1 時代的除錯指令或 CI 腳本，升級到 `v2.21.0` 先核對下面這幾項變化：

| 維度 | 舊版 v1 | 新版 v2.21.0（實測） |
| :--- | :--- | :--- |
| 安裝與入口 | 拆分子套件，以 Web UI 為主 | 單一套件 `@modelcontextprotocol/inspector`，統一提供 `--web` / `--cli` / `--tui` 和獨立指令 `mcpdo` |
| Node 版本要求 | 較寬鬆 | 硬要求 `^22.23.4 \|\| ^24.22.1 \|\| >=26.12.1` |
| 工具報錯結束碼 | 工具回傳 `isError: true` 常結束為 `0` | 明確按故障類型回傳非零結束碼（如工具錯退 `5`、驗證錯退 `3`） |
| 組態檔職責 | `--config` 混用讀寫 | `--config` 改為嚴格唯讀；可寫目錄改由 `--catalog` 管理（預設 `~/.mcp-inspector/mcp.json`） |
| 驗證環境變數 | `MCP_PROXY_AUTH_TOKEN` | 改名為 `MCP_INSPECTOR_API_TOKEN`（用於 Web/API 驗證，舊名僅作相容回退） |
| 自動化新增能力 | 僅基礎方法呼叫 | 新增 `--strict` Schema 可移植性門禁、`--load` 壓測引擎、`--server-card`（SEP-2127） |

這裡最容易把舊流水線跑掛的有兩處。第一是結束碼收緊：過去在 CI 裡呼叫一個回傳 `isError: true` 的工具，腳本如果不自己用 `jq` 拆 JSON 就會誤判通過，現在 v2 直接以結束碼 `5` 失敗。第二是 `--config` 和 `--catalog` 徹底拆開了——CI 裡想讀取儲存庫自帶的 `mcp.json` 時優先傳 `--config`，檔案不存在會立刻報錯，且永遠不會往裡回寫狀態，避免汙染工作區或 `~/.mcp-inspector/mcp.json`。

---

## 二、Stdio 與 Streamable HTTP 冒煙實測

把自研 MCP Server 接進用戶端之前，建議先用 `--cli` 把協定握手、參數型別和錯誤路徑過一遍。不管是參照 [Google Antigravity MCP 與 MCP Apps 實戰](/zh-tw/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) 還是 [精讀官方文件：透過 MCP 將 Claude Code 連接到工具](/zh-tw/2026/03/18/ai-tools/official-docs/mcp/)，先脫離用戶端自檢，排查效率都高得多。

### 1. 本機 Stdio：自動型別推斷與結束碼驗證

注意一個硬性語法約定：模式旗標（`--cli`、`--web`、`--tui`）必須緊跟在 `mcp-inspector` 之後，後面再接目標指令和參數。

實測中我們用 `@modelcontextprotocol/server@2.6.0` 搭了一個最小 stdio Server，暴露兩個工具：`lookup_zip`（接收字串 `zip` 和布林 `includeMeta`）和 `divide`（除數為 `0` 時回傳 `isError: true`）。落地時把指令裡的 `./stdio-server.mjs` 換成你自己的入口腳本即可：

```bash
# 1. 拉取工具清單（--quiet 抑制橫幅與伺服器 stderr，便於管線解析）
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/list --format json --quiet

# 2. 按 inputSchema 自動保留型別：00501 不會被誤轉成數字 501，true 會解析為布林
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=00501 --tool-arg includeMeta=true \
  --format json --quiet

# 3. 若需要跳過 key=value 推斷直接傳原樣 JSON，用 --tool-args-json（與 --tool-arg 互斥）
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-args-json '{"zip":"00501","includeMeta":false}' \
  --format json --quiet
```

第 2 條指令在本機回傳的真實輸出如下，可以看到帶前導零的郵遞區號完整保留成了字串，布林欄位也正確落成 `boolean`：

```json
{"result":{"content":[{"type":"text","text":"{\"zip\":\"00501\",\"zipType\":\"string\",\"includeMeta\":true,\"includeMetaType\":\"boolean\"}"}]}}
```

再測一次 `divide(10, 0)`，stdout 會照常輸出伺服器回應體，stderr 列印結構化錯誤信封，程序結束碼直接變成 `5`：

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name divide \
  --tool-arg a=10 --tool-arg b=0 --format json --quiet
echo "EXIT=$?"
```

```text
{"result":{"content":[{"type":"text","text":"Division by zero is not allowed"}],"isError":true}}
{"error":{"code":"tool_is_error","message":"Tool 'divide' returned isError:true."}}
EXIT=5
```

如果不想把啟動指令寫死在腳本裡，可以準備一份唯讀 `ci-mcp.json`（標準 `mcpServers` 結構），再用 `--config ./ci-mcp.json --server local-stdio` 指向對應條目，實測同樣乾淨回傳 `EXIT=0`：

```json
{
  "mcpServers": {
    "local-stdio": {
      "command": "node",
      "args": ["stdio-server.mjs"]
    }
  }
}
```

### 2. 遠端 Streamable HTTP：自動識別傳輸與非互動驗證

`v2.21.0` 會根據 URL 路徑自動判斷傳輸協定：路徑以 `/mcp` 結尾自動走 `http`（Streamable HTTP），`/sse` 走 `sse`，普通指令走 `stdio`；只有非標準路徑才需要明確傳 `--transport http`。

用 `@modelcontextprotocol/node@2.1.3` 的 `NodeStreamableHTTPServerTransport`（設 `sessionIdGenerator: undefined` 開啟無狀態模式）在 `http://127.0.0.1:18765/mcp` 啟一個要求 `X-API-Key` 的測試服務，分別測試無憑證和帶 Header 呼叫：

```bash
# 1. 不帶憑證 + --stored-auth-only（禁止 CI 卡在互動式 OAuth 登入）
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --method tools/list --stored-auth-only --format json --quiet
echo "EXIT=$?"

# 2. 傳入 --header 驗證呼叫工具
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=10001 --tool-arg includeMeta=true \
  --format json --quiet
echo "EXIT=$?"
```

漏傳 `X-API-Key` 時立即回傳 `{"error":{"code":"auth_required","message":"Error POSTing to endpoint: {\"error\":\"Unauthorized\"}"}}` 且結束碼為 `3`；補上 `--header` 後結束碼 `0`。順手測了一下指向未監聽連接埠 `http://127.0.0.1:19999/mcp`（加 `--connect-timeout 1500`），回傳 `{"error":{"code":"unreachable","message":"fetch failed","cause":"connect ECONNREFUSED 127.0.0.1:19999"}}`，結束碼為 `4`。

---

## 三、用 `--strict` 攔住跨用戶端 Schema 相容性坑

開發自研 MCP Server 時有個常見暗坑：工具在 Claude Code 裡註冊正常，換到 Gemini 這類按 OpenAPI 子集做函式宣告的用戶端，卻可能直接被拒收或丟掉約束。

`v2.21.0` 在 `--method tools/list` 上內建了 `--strict` 開關，專門掃描所有工具的 `inputSchema` 可移植性問題。往測試服務裡塞了兩種寫法，跑下來一個報 Warning、一個直接阻斷：

1. **陣列聯合型別（Warning，不阻斷）**：在 Zod 裡寫 `z.union([z.string(), z.number()])`，序列化後變成 `"type": ["string", "number"]`。跑 `--strict` 後 stderr 給出明確提示：

```text
Warning: tool "bad_filter"
  Path: inputSchema.properties.filter
  Issue: `type` is an array (["string","number"]). This is legal JSON Schema, and some model providers recommend it for nullable fields, but it is less portable: a client that maps tool schemas onto a single-`type` dialect (such as the OpenAPI subset used for Gemini function declarations) may reject the tool or drop the constraint.
  Suggestion: Split it into `anyOf` branches, each with a single `type` — `{"anyOf": [{"type": "string"}, {"type": "number"}]}`.

0 errors, 1 warning across 1 tool.
```

2. **裸布林 Schema（Error，直接結束為 `6`）**：某些手寫或透傳的 JSON Schema 會把任意屬性寫成 `"payload": true`。用 `fromJsonSchema` 註冊到伺服器後執行：

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./bad-schema-server.mjs \
  --method tools/list --strict --format json --quiet
echo "STRICT_EXIT=$?"
```

實測不僅在 stdout 的 JSON 裡附帶了 `schemaFindings` 陣列，stderr 也會輸出完整路徑與改寫建議，並以**結束碼 `6`** 直接攔停：

```text
Error: tool "broken_payload"
  Path: inputSchema.properties.payload
  Issue: Bare `true` used where a schema object is expected.
  Suggestion: Declare what the value actually is — e.g. `{"type": "object", "additionalProperties": true}` for a free-form object. That is a deliberate change of contract, not an equivalent rewrite: `true` accepts any JSON value at all.

1 error, 0 warnings across 1 tool.
{"error":{"code":"schema_unportable","message":"1 tool schema portability error found (--strict)."}}
STRICT_EXIT=6
```

把 `--method tools/list --strict` 放進 PR 檢查，就能在程式碼合併前攔掉這類「本機用戶端能跑、換個模型用戶端就崩」的 Schema 隱患。

---

## 四、一行 `--load` 做並行壓測與基準回歸門禁

很多團隊給 MCP Server 上線前根本沒測過並行承載能力，等十幾個 Agent 工作階段同時打過來才發現連線池打滿或回應抖動。以前得自己用 k6 或腳本模擬 JSON-RPC 握手，現在 `v2.21.0` 的 `--cli` 直接內建了壓測器。

對剛才的本機無狀態 Streamable HTTP 服務跑一輪 8 並行、200 次請求的壓測，順便把結果存成 `./baseline.json`，並設定 `p99 <= 200ms`、錯誤率為 `0` 的紅線：

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 \
  --format json --quiet > ./baseline.json
```

本機實測拿到的真實指標如下（`EXIT=0`，節選核心指標）：

```json
{
  "result": {
    "tool": "lookup_zip",
    "concurrency": 8,
    "requestLimit": 200,
    "requests": 200,
    "ok": 200,
    "toolErrors": 0,
    "errors": 0,
    "errorRate": 0,
    "elapsedMs": 490.27,
    "throughput": 407.94,
    "okThroughput": 407.94,
    "latencyMs": {
      "min": 12.48,
      "mean": 19.18,
      "p50": 16.82,
      "p90": 29.25,
      "p95": 30.92,
      "p99": 49.79,
      "p999": 51.98,
      "max": 51.98
    }
  }
}
```

接著驗證兩個門禁動作。先把 `--load-max-p99` 故意壓低到 `0.01`，stderr 立即報錯並以 `10` 結束：

```text
{"error":{"code":"load_p99_exceeded","message":"Load threshold exceeded: p99 latency 27.53ms is above --load-max-p99 0.01ms."}}
EXIT=10
```

再測試 `--load-baseline ./baseline.json --load-max-regression 50`（要求本次執行的工具、並行數、請求數等形狀與基準一致，否則結束碼 `1`），stderr 會直接印出逐項回歸差值：

```text
Baseline ./baseline.json: p50 16.82ms -> 18.77ms (+11.59% worse), p99 49.79ms -> 47.01ms (-5.58% worse), error rate 0% -> 0% (0 pts worse), ok throughput 407.94/s -> 377.68/s (+7.42% worse)
EXIT=0
```

如果服務有多個介面，還可以用 `--load-scenario <file>` 按權重混合壓測 `tools/call`、`resources/read` 和 `prompts/get`，或者加 `--load-churn` 專門測頻繁建連斷連場景下的握手開銷。

---

## 五、CI 結束碼速查與一段可直接落地的門禁腳本

為了寫腳本時不用翻原始碼，這裡把 `v2.21.0` 內建的 CLI 結束碼完整核對整理出來（標註「已實測」的均已在上面跑通驗證）：

| 結束碼 | 列舉名 | 觸發條件 |
| :--- | :--- | :--- |
| `0` | `OK` | 呼叫、檢核或壓測全部通過（已實測） |
| `1` | `USAGE` | 參數寫錯、未知選項、基準組態不符或未預期錯誤（已實測） |
| `2` | `NO_APP` | `--app-info` 探測發現該工具未掛載 MCP App UI |
| `3` | `AUTH_REQUIRED` | 伺服器回傳 401/需要登入且啟用了 `--stored-auth-only`（已實測） |
| `4` | `UNREACHABLE` | DNS 解析失敗、連線被拒或超過 `--connect-timeout`（已實測） |
| `5` | `TOOL_ERROR` | 工具回傳 `isError: true` 或工具名不存在（已實測） |
| `6` | `SCHEMA_UNPORTABLE` | `--method tools/list --strict` 發現 Error 級 Schema 相容性問題（已實測） |
| `7` / `8` / `9` / `13` | `SKILL_*` | SEP-2640 `--verify` 檢查 Skill 失敗、未讀完、缺摘要（`9` 需配合 `--require-digests`）或目錄為空 |
| `10` | `LOAD_THRESHOLD_EXCEEDED` | `--load` 觸發 p50/p95/p99、錯誤率、吞吐或回歸門檻超標（已實測） |
| `11` | `RATE_LIMITED` | 伺服器限流 |
| `12` | `FETCH_REFUSED` | 內建 SSRF 護欄（`fetch_refused`）攔截了內網或特殊 IPv6 位址 |
| `14` | `SERVER_EXITED` | stdio 子程序異常結束 |
| `15` | `SERVER_CARD_CHECK_FAILED` | `--server-card`（SEP-2127）檢核失敗 |

可以參考 [一套規範驅動雙工具：AGENTS.md、Skills 與 MCP 跨工具複用架構](/zh-tw/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) 的 CI 防漂移思路。把下面這段腳本掛進 GitHub Actions，就能把工具清單、契約檢查、冒煙和延遲紅線收成一道自動門禁：

```bash
#!/usr/bin/env bash
set -euo pipefail

# 面向帶驗證的 Streamable HTTP 服務；若測 stdio 服務請去掉 --header 並改用 TARGET=("$@")
TARGET="${1:?Usage: $0 <mcp-http-url>}"
: "${MCP_API_KEY:?MCP_API_KEY is required}"

export MCP_INSPECTOR_SECRET_STORE=memory
INSPECTOR=(npx --yes @modelcontextprotocol/inspector@2.21.0 --cli)

# 1. Schema 跨用戶端相容性門禁（Error 級結束碼 6）
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/list --strict --format json --quiet >/dev/null

# 2. 核心工具冒煙（工具回傳 isError:true 直接結束碼 5）
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=00501 --format json --quiet >/dev/null

# 3. 輕量並行壓測門禁（超 p99 或有失敗直接結束碼 10）
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 --format json --quiet
```

---

## 六、實驗性連線複用 CLI `mcpdo` 與 4 個實測踩坑邊界

除了單次執行的 `--cli`，`v2.21.0` 套件裡還附帶了一個實驗性指令 `mcpdo`。它透過背景本機常駐程序保持連線，讓你先 `connect` 一次，後續連續執行多條指令就不用反覆拉起伺服器程序。

在終端機或腳本裡試用前，先全域安裝或把本機 `./node_modules/.bin` 加入 `PATH`（不裝全域也可以用 shell 函式包一層 `npx`）。接著用 `eval "$(mcpdo private)"` 起一個目前 Shell 隔離的私有常駐程序，再加 `--idle-timeout` 防止測完忘關留下殘留程序：

```bash
# 方式 A：先安裝到全域（或本機安裝後 export PATH="./node_modules/.bin:$PATH"）
npm install -g @modelcontextprotocol/inspector@2.21.0

# 開啟目前 Shell 隔離的私有常駐程序（僅匯出 MCPDO_DAEMON_DIR 與 MCPDO_DAEMON_TOKEN）
eval "$(mcpdo private)"

# 給連線取別名用全域選項 --connection（簡寫 --conn；沒有 --name 或 --as）
mcpdo --connection demo-http connect \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --idle-timeout 60s --format json

# 複用連線連續呼叫（參數用 key:=value，同樣按 inputSchema 自動推斷型別）
mcpdo @demo-http tools/list --format json
mcpdo @demo-http tools/call lookup_zip zip:=00501 includeMeta:=true --format json

# 清理連線與私有常駐程序
mcpdo disconnect demo-http --plain
mcpdo daemon stop --plain
```

實際把整套流程在無頭 Ubuntu 機器上跑完後，有 4 個坑和適用邊界得提前說清：

1. **別把 `mcpdo` 當成毫秒級 RPC 用戶端**：本機直呼已安裝的本機二進位檔（不含 `npx` 開銷）連輕量 Node HTTP 服務時，`mcpdo @demo-http tools/call` 單次耗時約 `510ms`，冷啟動 `--cli` 約 `771ms`。每次執行仍要起一次 Node CLI 程序與常駐程序通訊，差距並不懸殊。`mcpdo` 真正划算的是面對 Python、Docker 或連線池預熱要 2–5 秒的重型 stdio Server，或者需要保持資源訂閱與人工 Elicitation 互動的工作階段；重型服務的按需拉起思路也可以對照 [MCP 懶載入代理與 Chrome 工作階段分頁群組](/zh-tw/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)。
2. **無頭 Linux 下 `memory` 金鑰庫會和 `mcpdo` 的 OAuth 衝突**：在沒有 `libsecret` / GNOME Keyring 的 SSH 伺服器或容器裡，Inspector 預設會把 OAuth Token 和 stdio `env` 回落寫到明文 `~/.mcp-inspector/secrets.json`（權限 `0600`）。跑一次性 `--cli` 門禁時設 `MCP_INSPECTOR_SECRET_STORE=memory` 最乾淨，但實測在 `mcpdo` 下設 `memory` 會直接告警。原因是 `mcpdo` 的背景常駐程序和 OAuth 登入助手是兩個獨立程序，記憶體裡的 Token 無法跨程序共享，登入完會報憑證重新整理失敗。需要持久化 OAuth 的無頭環境應改用 `file` 模式並配 `MCP_INSPECTOR_SECRET_KEY_FILE` 開啟 AES-256-GCM 加密，或者裝好 `keyring` 服務。
3. **靜態 Header 不會自動進金鑰庫**：官方文件和原始碼行為一致——OAuth Token 和 stdio `env` 會抽離到金鑰庫，但 `mcp.json` 裡直接寫死的靜態 `headers`（例如明文 `X-API-Key`）會原樣留在組態檔裡。CI 場景一律透過指令列 `--header` 注入金鑰環境變數，不要把帶真實 Token 的組態檔提交進儲存庫。
4. **注意 Node 引擎底線與 `mcpdo connect` 參數命名**：`v2.21.0` 的 `engines.node` 要求 `^22.23.4 || ^24.22.1 || >=26.12.1`，Ubuntu 22.04/24.04 自帶的舊版 Node 會直接失敗。另外 `mcpdo` 給連線取別名只能用全域選項 `--connection <name>`（簡寫 `--conn`），沒有 `--name` 或 `--as`（傳後者會直接報 `unknown option`）；連接帶 `--` 透傳參數的 stdio 目標時，記得把 `--connection` 放在 `--` 之前。

如果只是偶爾看一眼工具回傳，開 Web UI 點幾下夠用；一旦 MCP Server 進入團隊協作和持續迭代，把 `--cli` 的 `--strict`、冒煙和 `--load` 接進 CI，比每次改完程式碼靠人工跟 Agent 對話排查省心得多。
