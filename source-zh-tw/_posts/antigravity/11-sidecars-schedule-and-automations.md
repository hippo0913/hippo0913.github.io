---
title: Sidecars 與排程任務：/schedule、/automation 與 sidecar.json
date: 2026-11-28 19:20:00
updated: 2026-11-28 19:20:00
tags:
  - Antigravity
  - Gemini
  - Hooks 與自動化
categories:
  - Antigravity 實戰
series: antigravity
series_index: 11
description: 拆解 Google Antigravity 工作階段內排程調度（/schedule）、持久化背景排程自動化（/automation 與 sidecar.json）、CRON_TZ 時區與 agent_permissions 最小授權機制，避開無人值守自動拒絕陷阱。
cover: /img/antigravity/11-sidecars-automation-cover.webp
---

日常用 Antigravity 跑工程任務，遲早會碰到兩類跟時間有關的需求：

1. 目前工作階段裡剛推了一個長耗時 CI 建置，或者啟動了一個背景子任務，你想讓 Agent 隔 5 分鐘看一眼進度，或者等 3 分鐘還沒回報就主動提醒自己；
2. 你想讓 Agent 在每個工作日早上 9 點自己醒過來，把 CI 失敗的 GitHub PR 和部落格巡檢結果整理成日報寫進本機目錄——而且那時候你電腦終端機根本沒開著對話視窗。

新手最容易把這兩件事混為一談：要嘛在 Bash 裡硬寫 `sleep 60` 無窮迴圈把指令通道卡死，要嘛在目前視窗敲了個 `/schedule` 滿心以為明早 9 點會自動執行，結果晚上關掉終端機任務就跟著沒了。

Antigravity 實際上把排程能力嚴格拆成了兩套機制：依附目前工作階段的 `/schedule`（底層是 `schedule` 工具），以及持久化到背景常駐管理的 `/automation`（底層是 `sidecar.json`）。搞清楚它們的邊界，再補上無人值守最關鍵的 `agent_permissions` 預先授權，排程任務才能真正穩穩跑起來。

<!-- more -->

![Antigravity /schedule 工作階段排程與 /automation 持久化 Sidecar 架構對照](/img/antigravity/11-sidecars-schedule-map.webp)

---

## 一、先把兩種「排程」徹底分清：`/schedule` vs `/automation`

兩套機制名字裡都帶 schedule，但執行載體、生命週期與適用情境完全不同。直接按下面這張表對號入座最快：

| 對照維度 | `/schedule`（工作階段內排程工具） | `/automation`（持久化 Sidecar） |
| :--- | :--- | :--- |
| 底層載體 | 目前工作階段的 `schedule` 背景任務 | `"builtin": "schedule"` 類型的 Sidecar 程序 |
| 持久化組態 | 無磁碟設定檔，隨工作階段動態建立 | `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json` |
| 生命週期 | 依附目前工作階段與程序，關閉工作階段或重新啟動即停止 | 背景常駐管理，不依賴目前終端機開著對話 |
| 觸發與上下文 | 向目前工作階段注入高優先級 Prompt，保留全部上下文 | 執行 `agentapi new-conversation -- <prompt>`，每次啟動全新無記憶工作階段 |
| 權限模式 | 沿用目前工作階段互動審批 | 無人值守模式，僅繼承全域權限與預設組態，其餘未授權操作一律自動拒絕 |
| 典型用途 | 等 CI、盯背景子任務、短時輪詢（取代 `shell sleep`） | 每日郵件彙整、工作日早 9 點 PR 巡檢、每週待辦產生 |

### 1. `/schedule`：目前工作階段的非同步鬧鐘與輪詢器

`/schedule` 對應內建的 `schedule` 工具，專門解決工作階段內的等待與週期檢查，用來徹底取代在終端機裡寫 `sleep` 指令。它支援兩種互斥模式：

- 一次性倒數計時（`DurationSeconds`）：設定秒數後背景計時，立刻返還控制權。最實用的是搭配 `TimerCondition` 參數——預設是 `never`（硬等時間到），也可以設成 `any`（收到任意訊息就提前取消計時並喚醒）或某個具體的 `sender ID`（指定子 Agent 或背景任務一旦回報結果，計時器立刻撤銷，不用空等剩餘時間）。
- 5 欄位 Cron 週期觸發（`CronExpression`）：支援 `*/5 * * * *` 這類標準表達式。配套有三個精細控制項：
  - `MaxIterations`：限制最多觸發幾次，防止忘了關一直洗版，不填則無限觸發；
  - `ExactTiming`：預設是 `false`，系統會自動加一點隨機抖動，避免在整點尖峰時段同時湧入；只有明確要求嚴格按鐘錶整點觸發時才需要設為 `true`；
  - `IsDaemon`：僅 Cron 模式可用，預設目前主任務結束就自動停掉，設為 `true` 才會作為獨立值守任務繼續觸發。

所有正在跑的 `/schedule` 任務都歸 `manage_task` 工具管理：用 `list` 看清單，用 `kill` 隨時結束。

### 2. `/automation`：脫離終端機的持久化背景排程任務

只要任務需要跨天、跨重啟、無人值守執行，就必須用 `/automation`。它會在 `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json` 寫入一份宣告式組態檔，把排程調度權交給 Antigravity 的背景 Sidecar 管理器。

每當 Cron 到點，背景會按你寫好的參數呼叫 `agentapi new-conversation -- <prompt>`，重新啟動一條乾淨的獨立工作階段把事情做完。

### 3. 廣義 Sidecars 體系：不只是排程調度

在 Antigravity 裡，排程自動化只是 Sidecars 體系的一類特化形態。打開本機 `~/.gemini/config/` 目錄可以看到 `sidecars/` 早已預設建好，這個目錄實際能承載三類伴生服務：

1. **內建排程調度**（`"builtin": "schedule"`）：由 `/automation` 引導建立，固定搭配 `"restart_policy": "always"`；
2. **自訂背景指令**（`"command"` Sidecar）：跑你自己的常駐守護腳本或一次性背景工具。常駐守護同樣配 `"restart_policy": "always"`，一次性任務則配 `"on-failure"` 或 `"never"`；
3. **UI 側邊欄與外掛伴生服務**：回顧第 09 篇講外掛驗證時，`agy plugin validate` 的統計輸出裡就明確包含 `sidecars` 計數，外掛可以把自己的本機代理或伴生服務一併打包隨外掛啟停。

{% note info %}
官方內建的 `automation` 技能有明確邊界：`/automation` 只負責建立 Cron 排程自動化，不要拿它去產生通用 `"command"` 守護程序、UI 側邊欄 Sidecar，也不要拿它取代工作階段內短時計時器。
{% endnote %}

---

## 二、`sidecar.json` 規範與必須死守的 5 條硬規則

在本機實測檢視 `~/.gemini/config/sidecars/` 時，目錄預設已經就位，每個自動化佔據一個以 `kebab-case` 命名的獨立子目錄（例如 `daily-pr-check`），裡面放一份 `sidecar.json`：

```text
~/.gemini/config/sidecars/
└── daily-pr-check/
    └── sidecar.json
```

![sidecar.json 標準結構、CRON_TZ 時區與最小權限 access_grants 速查](/img/antigravity/11-sidecar-json-demo.webp)

下面是一份可直接參考的標準組態範本：

```json
{
  "builtin": "schedule",
  "args": [
    "CRON_TZ=Asia/Shanghai 0 9 * * 1-5",
    "agentapi",
    "new-conversation",
    "--",
    "Check open pull requests in /home/user/work/app using gh CLI. List any PR with failing CI checks or unresolved review comments, and save a Markdown digest to /home/user/digests/pr-daily.md."
  ],
  "restart_policy": "always",
  "display_name": "Daily PR Status Check",
  "description": "Every weekday at 9:00 AM (Asia/Shanghai), checks open pull requests and writes a summary of failing checks or review comments.",
  "agent_permissions": {
    "workspace_uris": [
      "file:///home/user/work/app"
    ],
    "access_grants": [
      "command(gh pr list)",
      "command(gh pr view)",
      "write_file(/home/user/digests)"
    ]
  }
}
```

寫這份檔案時，有 5 條硬規範只要錯一條就會靜默失效或行為不如預期：

1. **頂層與巢狀欄位名一律用 snake_case**
   包括 `restart_policy`、`display_name`、`agent_permissions`、`access_grants`、`workspace_uris`。如果你剛寫完第 09 篇的 `plugin.json`，順手寫成 `displayName` 這類 camelCase，欄位會直接對不上。
2. **首項參數 args[0] 必須是帶 CRON_TZ 的完整 5 欄位 Cron 字串**
   當 `"builtin": "schedule"` 時，`args[0]` 固定放排程表達式，絕不能省掉或把執行檔放到第 0 位。時區必須用標準 IANA 名稱（如 `CRON_TZ=Asia/Shanghai`、`CRON_TZ=America/New_York`），禁止寫成 `PST`、`CST` 這類縮寫或 `+08:00` 偏移量。如果自訂 Cron 本身已經帶了 `CRON_TZ=` 或 `TZ=` 前綴，保持原樣即可，不要疊兩層前綴。
3. **Prompt 前必須加雙橫線分隔，本機腳本只寫穩定絕對路徑**
   `args` 陣列裡的 `"agentapi"`、`"new-conversation"`、`"--"`、`"<prompt>"` 中，`"--"` 用來把命令列參數和 prompt 徹底隔開，防止 prompt 開頭出現短橫線被誤解析成 flag。如果任務會呼叫本機腳本，路徑必須固定寫成長期穩定目錄下的絕對路徑，嚴禁把 `sidecar.json`、腳本檔案或 `~/.gemini/config/` 裡的符號連結指向 `/tmp` 或隨時會被清理的短期工作區。
4. **重啟策略 restart_policy 只能用小寫字面值**
   對於 `"builtin": "schedule"` 和常駐守護程序，必須填 `"always"`；`"on-failure"` 和 `"never"` 只給一次性 `"command"` Sidecar 用。千萬別寫成 proto 列舉名 `"SIDECAR_RESTART_POLICY_ALWAYS"`，也別按 Docker 習慣寫成 `"unless-stopped"`。
5. **Prompt 必須 100% 自包含**
   每次觸發啟動的都是空白新工作階段，不帶任何上一次執行的上下文。你必須在 prompt 裡一次把資料來源、呼叫工具、篩選條件、輸出格式與寫入路徑交代清楚。

{% note warning %}
寫組態時特別留意一個跨檔案習慣衝突：`plugin.json` 裡顯示名稱欄位叫 `displayName`（camelCase），而 `sidecar.json` 裡全部欄位強制用 snake_case，寫的是 `display_name`。手動新建或複製片段時最容易在這裡寫錯。
{% endnote %}

---

## 三、無人值守最大陷阱：`agent_permissions` 預先授權與「先試跑再啟用」

很多人第一次配好 `sidecar.json`，去面板打開開關，滿心期待隔天收日報，結果翻開新工作階段紀錄一看——工具呼叫全面報錯被拒。

原因不在 Cron，而在無人值守的權限模型。背景排程任務跑起來的時候，面前沒有真人點「允許執行」，這項背景任務在執行時**只會繼承全域權限與預設組態，其餘一切未提前核准的指令、檔案讀寫、網路請求與 MCP 呼叫都會被直接自動拒絕**（auto-denied）。

所以官方 `/automation` 的標準建立流程專門設計了 5 步，核心就是把「試跑採集真實依賴」嵌進啟用之前：

{% mermaid %}
flowchart TD
    T1["Turn 1-2: 確定頻率 / 具體時刻與 IANA 時區"] --> T3["Turn 3: 撰寫完全自包含的任務 Prompt"]
    T3 --> T4["Turn 4: 產生 sidecars/sidecar-id/sidecar.json"]
    T4 --> SAFE{"安全紅線: Agent 嚴禁自行啟用"}
    SAFE -->|"輸出 display_name 與 sidecar://dashboard"| T5["Turn 5: 目前工作階段執行一次 Test Run"]
    T5 --> CHECK["實測指令 / 檔案讀寫 / URL / MCP 是否就緒"]
    CHECK --> GRANT["將真實依賴最小化寫入 agent_permissions"]
    GRANT --> ENABLE["使用者在 Automations Dashboard 手動審核啟用"]
    ENABLE --> CRON["到點按 CRON_TZ 觸發 agentapi new-conversation"]
    CRON --> RUN["無人值守執行: 僅放行白名單, 其餘自動拒絕"]
{% endmermaid %}

按這套 5 步流程走一遍，最穩也最省心：

1. **Turn 1 · 確認頻率**：選定 `Hourly`、`Daily`、`Weekly` 或 `Custom cron schedule`；
2. **Turn 2 · 確認時刻與時區**：確定具體小時／星期幾；如果你沒報時區，Agent 會優先偵測主機時區並對應成標準 IANA 名稱；
3. **Turn 3 · 打磨自包含 Prompt**：把目標資料來源、判斷標準、輸出格式一次寫清楚；
4. **Turn 4 · 寫入設定但不自動啟用**：產生 `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json`。這裡有一條很硬的安全紅線——**Agent 嚴禁自行啟用任何自動化**，絕不能修改 `user_config.json` 寫 `"enabled": true`，也不能呼叫任何指令或 RPC 偷偷啟動 Sidecar。它只會把確切的 `display_name` 和操作入口 `[Open Automations Dashboard](sidecar://dashboard)` 交給你，由你人工確認後再點開關；
5. **Turn 5 · 立即做一次 Test Run**：在目前互動工作階段裡先按 prompt 實跑一遍。這麼做有三個直接好處：缺少 CLI 工具或登入狀態過期當場就能發現；實跑用到的每個指令、目錄、網域、MCP 都能如實回填進 `agent_permissions`；如果試跑發現某些 CLI 參數或技能路徑更好用，還能順手反寫進 `args` 裡的 prompt 提升穩定性。

### `agent_permissions` 細粒度授權語法速查

試跑結束後，所有真實需要的權限按下面這組最小粒度語法沉澱進 `agent_permissions`：

| 欄位 / 授權語法 | 合法最小範例 | 適用範圍與寫法要求 |
| :--- | :--- | :--- |
| `workspace_uris` | `["file:///home/user/work/app"]` | 授予某個穩定工作區目錄的讀寫存取權限，需用 `file://` 絕對 URI |
| `command(<prefix>)` | `command(gh pr list)` | 只放行驗證存在的具體二進位檔與子指令前綴，不盲目放行整條工具鏈 |
| `read_file(<path>)` / `write_file(<path>)` | `read_file(/home/user/notes)` | 精確到實際讀寫的絕對目錄或檔案，寫入權限單獨收窄到輸出目錄 |
| `mcp(<server>/<tool>)` | `mcp(github/list_issues)` | 僅限目前環境實際存在的 MCP Server 與具體工具名 |
| `read_url(<domain>)` / `execute_url(<domain>)` | `read_url(github.com)` | 按目標網域放行唯讀抓取或執行類請求 |

{% note danger %}
設定 `agent_permissions` 有兩條絕對不能碰的紅線：第一，嚴禁使用寬泛萬用字元——包括 `command(*)`、`read_file(*)`、`read_file(/)`、`write_file(*)`、`write_file(/)`、`mcp(*)`、`read_url(*)`，以及並不存在的 `allow(*)` 包裝語法；第二，嚴禁憑空編造本機沒安裝或沒設定過的 MCP Server 和指令前綴，一切以實測驗證過的工具為準。
{% endnote %}

---

## 四、兩個真實情境組態對照

把理論落回每天都會遇到的兩個具體任務，感受一下 `/schedule` 和 `sidecar.json` 各自最順手的用法。

### 情境 A：正在等一個 CI 建置或背景子任務（用 `/schedule`）

假設你在目前工作階段剛把分支推上去跑 GitHub Actions，或者剛派了一個子 Agent 去跑全量回歸測試。這時候千萬別讓模型在終端機裡敲 `sleep 180`。

**做法 1：事件驅動 + 倒數計時保底**
給 `schedule` 工具配一個 180 秒一次性計時器，同時把 `TimerCondition` 指向該背景任務或子 Agent 的傳送者 ID（或者設 `any`）：

```json
{
  "DurationSeconds": 180,
  "TimerCondition": "<background-task-or-subagent-id>",
  "Prompt": "后端回归任务已超过 3 分钟未返回，请检查它的最新日志并向我汇报卡点。"
}
```

如果任務 45 秒就跑完了，完成訊息一到達就會提前取消這個 180 秒的計時器並立刻喚醒 Agent；只有真卡住逾時了，第 180 秒的提醒才會觸發。

**做法 2：有限次週期輪詢外部建置狀態**
如果你在等一個外部 CI，沒有內部任務訊息可以觸發取消，就改用 Cron 輪詢並加上上限保底：

```json
{
  "CronExpression": "*/5 * * * *",
  "MaxIterations": 6,
  "ExactTiming": false,
  "IsDaemon": false,
  "Prompt": "检查当前分支最新的 GitHub Actions 状态：如果已通过或失败，汇报结论并用 manage_task 取消本轮询；仍在运行则等待下次检查。"
}
```

最多查 6 次（30 分鐘）自動收尾，預設帶抖動不撞整點，提前出結果就透過 `manage_task` 立刻 `kill` 掉。

### 情境 B：工作日早 9 點自動巡檢 PR 與部落格失效連結並輸出日報（用 `sidecar.json`）

這類每天定時、關著終端機也要跑的固定巡檢，就放進 `~/.gemini/config/sidecars/weekday-pr-blog-digest/sidecar.json`：

```json
{
  "builtin": "schedule",
  "args": [
    "CRON_TZ=Asia/Shanghai 0 9 * * 1-5",
    "agentapi",
    "new-conversation",
    "--",
    "Run two morning checks: (1) Use gh CLI in /home/user/work/app to list open pull requests with failing CI checks or pending review comments; (2) Check recent Markdown posts under /home/user/hippo/blog/hippo0913.github.io/source/_posts for broken external links or missing cover paths. Write a concise Chinese Markdown report named YYYY-MM-DD-morning-digest.md to /home/user/digests/."
  ],
  "restart_policy": "always",
  "display_name": "Weekday PR & Blog Morning Digest",
  "description": "Every weekday at 9:00 AM (Asia/Shanghai), inspects failing PRs and recent blog post links, then writes a daily Markdown report.",
  "agent_permissions": {
    "workspace_uris": [
      "file:///home/user/work/app"
    ],
    "access_grants": [
      "command(gh pr list)",
      "command(gh pr view)",
      "read_file(/home/user/hippo/blog/hippo0913.github.io/source/_posts)",
      "write_file(/home/user/digests)",
      "read_url(github.com)"
    ]
  }
}
```

寫入磁碟之後，先在目前工作階段裡做一次 Test Run：確認 `gh auth status` 有效、`/home/user/digests` 可寫、實際有沒有多呼叫別的子指令（例如如果發現還需要 `gh pr checks`，就立刻補一條 `command(gh pr checks)` 進去）。驗證通過後，再點開 `[Open Automations Dashboard](sidecar://dashboard)`，找到 `Weekday PR & Blog Morning Digest` 手動打開開關。

---

## 五、實作最容易踩的 5 個坑

1. **漏配權限白名單，白天能跑、半夜全被拒**
   白天自己盯著終端機測試，碰到權限提示隨手就點了允許，以為任務已經能順利運作。結果凌晨無人值守啟動新工作階段，既不會跳出視窗也沒人點確認，沒寫進 `agent_permissions.access_grants` 的指令和目錄寫入全被 auto-deny。養成習慣：每建一個 `/automation`，必跑一次 Turn 5 的 Test Run 再啟用。
2. **忘了加 CRON_TZ 時區前綴，早 9 點日報變成下午 5 點產出**
   Cron 預設不加時區前綴時很容易落回 UTC，東八區時間直接慢 8 小時；另一個常見失誤是順手寫了 `CRON_TZ=+08:00` 或 `CRON_TZ=CST`，必須統一寫成標準 IANA 名稱 `CRON_TZ=Asia/Shanghai`。
3. **腳本或符號連結指向暫存目錄，過幾天任務靜默掛掉**
   圖省事把驗證腳本丟在 `/tmp` 或某個臨時 clone 的 feature 工作區裡，又或者在 `~/.gemini/config/` 裡建了指向短期工作區的符號連結。只要過幾天清理暫存目錄，Sidecar 下次觸發找不到檔案就會直接失敗。
4. **Prompt 隱含了跨天記憶，忘了每次觸發都是空白新工作階段**
   在 prompt 裡寫「接著昨天的清單，只回報今天新增的異常」，但完全沒寫明昨天報告存在哪個目錄、按什麼檔名找。新啟動的 `agentapi new-conversation` 沒有任何前序上下文，需要對照歷史就必須把歷史檔案的絕對路徑和讀取步驟明確寫進 prompt。
5. **在 Shell 裡寫 sleep 硬輪詢，白白卡死終端機還燒逾時**
   工作階段內等待長任務時，千萬別讓 Agent 呼叫 `run_command` 跑 `sleep 60`。既佔住指令執行通道、容易撞上逾時上限，又錯過了子任務提前完成時的即時喚醒——直接交由 `/schedule` 配合 `TimerCondition` 或 `CronExpression` 處理，用完順手透過 `manage_task` 取消。

---

## 系列導覽

- 目錄：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[多 Agent 編排：Subagents、`/swarm` 與 Python Workflows](/zh-tw/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)
- 下一篇：[Antigravity 2.0 桌面端與 Remote Control 遠端控制](/zh-tw/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)
