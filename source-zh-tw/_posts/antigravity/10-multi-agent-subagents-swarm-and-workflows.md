---
title: 多 Agent 編排：Subagents、/swarm 與 Python Workflows
date: 2026-11-28 19:10:00
updated: 2026-11-28 19:10:00
tags:
  - Antigravity
  - Gemini
  - 多 Agent 編排
categories:
  - Antigravity 實戰
series: antigravity
series_index: 10
description: 比較 Google Antigravity 三種多 Agent 編排機制（Subagents、/swarm 共享訊息板協作與 run_workflow Python 動態工作流），拆解 inherit/share/branch 工作區隔離、配額切換與扇出彙整實戰。
cover: /img/antigravity/10-multi-agent-cover.webp
---

單 Agent 寫程式碼在大多數日常任務裡都夠用，但只要任務規模一拉大，瓶頸就會很快浮現：

- **上下文污染**：為了改兩處邏輯先掃完整個儲存庫的檔案，十幾輪 grep 和大段原始碼直接把主對話塞滿，模型越往後越容易忘掉最初的限制條件；
- **循序耗時**：同時撰寫幾篇互不干擾的文件或修改幾個獨立模組，單 Agent 只能一個接一個處理；
- **自查盲區**：在同一個上下文裡剛寫完的程式碼立刻讓它自己 Review，往往順著剛才的思路一路放行；
- **迴圈漂移**：讓大模型靠自然語言反覆呼叫二三十次工具做批次處理，既燒 Token 又容易半路漏項。

寫這套 Antigravity 系列文章的時候我自己就深有體會：單篇細磨時主 Agent 很順手，但遇到要並行寫多篇文章、同步配圖、再做交叉校對時，單靠一條主工作階段硬撐，效率掉得非常明顯。

Google Antigravity 針對不同規模的任務，準備了三套遞進的多 Agent 編排機制：Subagents、`/swarm` 與 `run_workflow` Python 動態工作流。它們不是互相取代的關係，而是分別對應輕量委派、多角色協作與程式碼化管線三種情境。

<!-- more -->

![Antigravity 三種多 Agent 編排模式與工作區隔離對比](/img/antigravity/10-multi-agent-compare-map.webp)

---

## 一、三種多 Agent 編排機制比較

先用一張表把三套機制的定位、通訊方式與適用邊界拉開，後面再逐一拆解細節：

| 比較維度 | Subagents | `/swarm` | `run_workflow` |
| :--- | :--- | :--- | :--- |
| 核心工具 | `define_subagent` / `invoke_subagent` / `send_message` / `manage_subagents` | `swarm` / `post_message` / `read_board` / `swarm_wait` | `run_workflow`（Python 非同步腳本） |
| 協作方式 | 主 Agent 派發、背景非同步執行、完成後回呼喚醒 | Coordinator + 命名 Worker + Verifier 共享訊息板互通 | 腳本明確控制 `parallel` / `pipeline` 與結構化資料流 |
| 適用情境 | 1~4 個分工明確的獨立子任務（研究調查、並行寫不同檔案、生圖） | 大型任務拆分多角色並行開發、依賴交接與對抗式審查 | 編排邏輯本身就是程式碼：發現 N 個目標後扇出、管線化、JSON 彙整 |
| 成本與限制 | 輕量靈活，依需求挑選模型檔位 | Preview & Quota Heavy，訊息板廣播成本高 | 確定性強、省編排 Token，強制 JSON Schema 驗證回傳 |

### 輕量首選：Subagents 的機制與內建角色

如果你只需要把 1~4 件邊界清楚的事情丟出去並行執行，Subagents 是最順手的入口。主 Agent 透過 `invoke_subagent` 啟動子代理，子代理在背景獨立對話裡做事，結束後系統自動發回回呼通知——主 Agent **不需要寫輪詢迴圈去查狀態**，該做別的事就做別的事，或者直接結束回合等喚醒即可。

Antigravity 預設提供三個開箱即用的內建類型，也支援用 `define_subagent` 在目前工作階段動態定義自訂子代理（可個別開關 `EnableWriteTools`、`EnableMCPTools`、`EnableSubagentTools`）：

- `self`：繼承主 Agent 完整工具集、系統提示詞與模型設定，適合並行寫不同檔案或執行獨立操作；
- `research`：執行於**唯讀、無網路沙盒**裡，專門用來做大範圍程式碼庫排查與資料通讀，把髒上下文隔在子工作階段裡，只把乾淨結論帶回主工作階段；
- `image-generator`：依 brief 生圖或修圖，直接回傳儲存好的本機檔案路徑。

派工時可以透過 `Model` 參數依任務難度降低成本並提升速度，支援四個檔位：`inherit`（預設繼承主模型）、`flash_lite`、`flash`、`pro`。另外要注意一個容易忽略的習慣：如果後續任務是同一個子代理工作的延續，優先用 `send_message` 依 `conversationId` 接著聊，**不要反覆重新冷啟動**；收尾或異常卡死時則用 `manage_subagents`（`list` / `kill` / `kill_all`）統一管理。

---

## 二、共用隔離機制：`inherit` / `share` / `branch`

不管你用的是 Subagents、`/swarm` 還是 `run_workflow`，只要涉及多個 Agent 操作同一個程式碼儲存庫，都會遇到同一個核心參數：`workspace`。它決定了子代理在什麼檔案系統視圖裡工作：

| 模式 | 底層行為 | 適用角色 | 銷毀與清理注意 |
| :--- | :--- | :--- | :--- |
| `inherit`（預設） | 直接共用父 Agent 目前的工作區 | 唯讀研究、`verifier` 審查、明確互不碰同一檔案的寫入任務 | 不建立新目錄，無額外清理動作 |
| `share` | 類似 `git worktree` / `hg share`，獨立工作副本但共享底層儲存庫儲存空間 | 並行改程式碼、並行跑編譯與單元測試的多個寫作者 | `kill` 會直接刪除該工作副本，清理前必須先合併改動 |
| `branch` | 完整獨立複製一份儲存庫，徹底實體隔離 | 高風險大重構、需要更動獨立儲存庫組態或依賴樹的實驗 | 佔用磁碟空間最多，`kill` 同樣直接刪除整個複製目錄 |

工程上最實用的規律很直白：唯讀與審查留在 `inherit`，**只要有兩個以上 Agent 會同時改程式碼或跑建置**，一律切到 `share`。在 `inherit` 下並行修改儲存庫，哪怕各自改的是不同原始碼檔案，也經常撞在 `package-lock.json`、建置產物目錄或 `.git/index.lock` 上。

{% note warning %}
**銷毀前先把改動落地**：當你對一個使用 `share` 或 `branch` 的 Subagent 或 Swarm Worker 執行 `kill` 時，系統會**永久刪除它對應的獨立工作區**（Subagent 還會連帶終止所有子孫代理，只保留日誌與 artifacts）。務必先讓寫作者在各自工作區 commit，再由主控 merge 或 cherry-pick 回主工作區（或上傳程式碼審查），確認入庫後再清理。
{% endnote %}

---

## 三、`/swarm` 共享訊息板協作：角色、狀態與避坑細節

當任務大到需要五六個以上角色互相配合、存在上下游依賴、而且需要獨立審查者盯住程式碼品質時，單靠主 Agent 用 `send_message` 一來一回傳話很快就會成為瓶頸。

`/swarm`（目前標記為 **Preview & Quota Heavy**）的解法是把所有 Worker 拉到同一塊**共享訊息板**上：使用者只和 Coordinator 對話，Worker 之間直接在訊息板上交接、回報 bug、發送完成訊號，不需要主 Agent 居中來回複製貼上。

### Coordinator 鐵律：只拆任務、看訊息板、做裁決

開啟 `/swarm` 後，你目前所在的工作階段就是 **Coordinator**。官方規範給 Coordinator 定了第一條鐵律：**不要自己下場寫程式碼**——不只是寫程式碼，連研究調查、跑編譯測試、修 Review 意見都應該派給 Worker。

原因很現實：Coordinator 一旦自己埋頭做長任務，就沒人盯著訊息板與回應使用者，整個叢集很容易在某個交接點安靜地卡死。Coordinator 唯一該做的是把任務拆乾淨、讀取訊息板上的回饋、做取捨決策，每輪保持簡短，派完任務就放手。

### 四個核心工具與「晚到一輪」的細節

Coordinator 手上有四個協作工具：

| 工具 | 核心動作與用途 |
| :--- | :--- |
| `swarm` | 管理叢集生命週期：`add`、`status`、`models`、`model`、`kill`、`title`、`channel` |
| `post_message` | 往訊息板發送訊息，用 `@name` 派發任務或做點對點移交 |
| `read_board` | 依 `since` 序號或 `channel` 讀取歷史訊息（訊息板持久保留，`since: 0` 可從頭回溯） |
| `swarm_wait` | 在訊息板上阻塞休眠等待新訊息，**休眠期間零 Token 消耗**（不要輪詢 `read_board`） |

這裡有一個新手幾乎必踩的小坑：`post_message`、`read_board`、`swarm_wait` 這三個訊息板工具，**要到首次加人之後的下一輪才會出現**（也就是首次呼叫 `swarm{action:"add"}` 之後）。所以建立叢集的那一輪，一次性把 `title` 定好、把初始 Worker 全部 `add` 完，然後直接結束回合即可，不要在同一輪裡到處找訊息板工具。

### Worker 四種狀態：千萬別把 `kill` 當暫停用

執行 `swarm{action:"status"}` 可以看到每個 Worker 的即時狀態，一共只有四種：

| 狀態 | 含義與執行行為 | 正確處置方式 |
| :--- | :--- | :--- |
| `waiting` | 在訊息板上休眠，**不消耗任何 Token** | 只有被 `@name`、`@<prefix>` 或 `@all` 點名才會醒；直接發訊息派工即可 |
| `working` | 正在思考、呼叫工具或等待模型回傳 | 可以提前發訊息，它會在本輪結束後讀到，不必急著催促 |
| `stopped` | 服務重啟後尚未載入到記憶體 | 在訊息板 `@name` 點名即自動復活，和 `waiting` 一樣正常派工 |
| `killed` | 永久銷毀，同時刪除其 `share` / `branch` 工作區 | 不可復活且同名不可重複使用；未完任務只能 `add` 一個新 Worker 接手 |

記住一條原則：`waiting` 狀態**本身就是免費暫停**。沒事做的 Worker 留在板上什麼都不會消耗，只有確定徹底不再需要它、或者它陷入無窮迴圈時才去 `kill`。

### 六個進階提升效率與保命細節

真正把 `/swarm` 跑順，往往靠下面這六個文件裡寫得很細、但平時容易漏掉的操作習慣：

1. **用序號引用前文，不要複製貼上摘要**：訊息板上每條發言都有遞增 `#seq` 序號。給審查者或下游派工時直接寫 `@verifier check #4 and #6` 或 `@parser match the signature in #8`，別自己重述一遍前人的報告，既省上下文又避免轉述失真。
2. **點名是喚醒門鈴，不是電子郵件副本（CC）**：每多 `@` 一個人，就多喚醒一個 Agent 燒一輪 Token。點對點交接（如 `author <-> verifier`）時要求 Worker 只 `@` 下一個要動手的夥伴，只有在最終交付（約定格式 `@coordinator [done] <summary>`）或遇阻需要拍板時才 `@coordinator`；`@all` 只留給全員必知的規則或介面變更。
3. **超過 8 個 Worker 或多領域時開 Channels**：當 `swarm` 支援 `channel` 動作時，用 `swarm{action:"channel", op:"create", channel:"parser", topic:"lexer and parser"}` 依領域建頻道，加人時帶上 `channels:["parser"]`。所有成員預設都在 `main` 頻道裡，所以頻道發揮作用的前提是**領域內溝通留在各自頻道**，把 `#parser`、`#ui` 的細節隔開，保持 `main` 安靜只發跨區決策與定稿。跨頻道發問用 `@#parser` 而不是 `@all`，區域完工後用 `op:"archive"` 封存。
4. **熱上下文直接用 fork 繼承**：新 `add` 的 Worker 預設冷啟動，看不到主對話和先前的調查過程。如果一條排查路徑要分叉並行，或者需要頂替一個已經讀完核心程式碼的 Worker，傳入 `fork:"<member>"`（或 `"coordinator"`）就能帶著已熱身的上下文接著做。
5. **配額打滿原地切模型，不要銷毀重建**：跑大型叢集時常會遇到某個 Worker 配額耗盡（發生錯誤後 `status` 仍顯示 `waiting`，不會自己重啟）。這時先用 `swarm{action:"models"}` 查看各模型即時 `quota_remaining` 與 `quota_resets`，等目標成員處於 `waiting` 狀態時執行 `swarm{action:"model", name:"parser", model:"<新模型>"}`（Coordinator 也可以省略 `name` 或填 `"coordinator"` 幫自己切換）。**它會保留全部對話歷史，直接在新模型上接著做**，完全不用 `kill` 後推倒重來。
6. **對抗式 Verifier 按 1:2~4 比例配置，且只報問題不改檔案**：每 2~4 個寫作者配 1 個 `verifier`，專職讀 diff、跑測試、挑邊界漏洞，並直接 `@作者` 回饋。鐵律是**審查者只報問題不改程式碼**——一旦審查者親自改檔案，就會和原作者撞在同一份原始碼上。

另外，如果需要一次性起一組同質或分片 Worker，可以在 `swarm{action:"add"}` 裡傳入 `n` 或 `tasks` 清單，自動產生 `<name>-1` 到 `<name>-<k>`（用 `@<name>` 點名整組，`@<name>-1` 點名單一成員）；單一 Worker 也能自己 `add` helper 分擔子任務，並由它自己負責整合與 `kill` 自己的 helper。

---

## 四、`run_workflow` Python 動態工作流：把編排寫成程式碼

前兩種模式都由大模型自己在對話迴圈裡決定下一步要呼叫誰。但有些任務的控制流本來就是清晰確定的程式碼邏輯：先掃出 15 個改動檔案，再並行啟動 15 個輕量模型按固定維度審查，把結構化 JSON 收集起來過濾出高風險項目，最後彙整給主審覆核。

讓大模型靠自然語言呼叫 15 次工具又慢又貴，還可能中途漏掉某個檔案。Antigravity 給出的第三種解法是 `run_workflow`：**直接寫一段短小的 Python 非同步腳本，把編排邏輯程式碼化**（需要 `PATH` 上有 Python 3.8+，支援頂層 `await`）。

執行時可以把程式碼直接塞進 `Script`，但實戰中更建議存成檔案放到 scratch 目錄再傳絕對路徑 `ScriptPath`——發生錯誤時會精確提示行號，改完重跑非常省事。外部輸入透過 `Args` 以 `args` 字典注入腳本；腳本預設以 `WORKSPACES[0]` 作為工作目錄，快速腳本（例如純工具扇出）可設定 `WaitMsBeforeAsync`（最高 `10000` 毫秒）在同一輪直接拿到結果，長腳本則在背景跑完後回呼通知。

### 6 個核心原語與 `call_tool`

腳本執行期預設內建 6 個編排原語，外加直接呼叫工具的 `call_tool`：

| 原語 | 行為與關鍵細節 |
| :--- | :--- |
| `phase(name)` | 開啟命名階段，後續的日誌輸出與 Agent 卡片在 UI 裡按階段分組展示 |
| `log(*args)` | 寫入工作流結果的 `Logs:` 區域並同步展示在 UI（`print()` 則歸入 `Output:`） |
| `agent(...)` | 宣告工作流 Agent，參數含 `prompt`、`schema`、`role`、`type_name`、`workspace`、`model`；惰性定義，未 `await` 或呼叫不會執行 |
| `parallel(items, fn)` | 並行執行 `fn(item)` 並依原輸入順序回傳結果；**任一項目失敗會立即取消同批其餘任務** |
| `pipeline(items, fn)` | 逐項循序執行 `fn(item)`，依順序回傳結果 |
| `trajectory(...)` | 讀取本次 `run_workflow` 啟動前的歷史工作階段步驟，支援依 `tools`、`types`、`last`、`min_index`、`max_index` 過濾；已被記憶體清理的舊步驟狀態為 `CLEARED` 且 `output` 為 `None`，需改為讀取 `transcript.jsonl` / `transcript_full.jsonl` |
| `call_tool(name, **args)` | 直接呼叫已開放的工具並回傳 `str`；工作流內**不能彈出視窗向使用者申請授權**，未預先授權或被 Hook 攔截時拋出 `ToolError`（`.denied == True`） |

### 強約束結構化輸出與兩種呼叫姿態

`run_workflow` 和一般 Subagent 最大的差異在於**強契約回傳值**：

- 每個 `agent(...)` 都必須傳入 `schema`（JSON Schema 字典或字串；純文字回覆傳 `{"type": "string"}`）。工作流子 Agent 必須明確呼叫內建的 `finish` 工具提交結果，通過 Schema 驗證後才會被解析回傳給 Python 腳本；如果 Agent 沒呼叫 `finish` 就直接結束，工作流會直接判定失敗。
- `agent(...)` 支援兩種截然不同的呼叫姿態（同一個物件只能擇一，不能混用）：
  1. **一次性呼叫**：直接 `res = await agent(prompt, schema=...)`，做完即結束（對同一物件 `await` 兩次只會跑一次並回傳快取結果）。
  2. **多輪保持上下文**：先宣告 `reviewer = agent("常駐指令", role="Reviewer")`，再多次 `await reviewer(prompt, schema)`，所有輪次在同一個對話上下文裡循序執行；用完明確 `del reviewer` 釋放（工作流結束時也會自動清理全部 Agent）。

### 實戰範本：Discover → 扇出審查 → 有狀態彙整

下面是一份可直接改改就用的 Python Workflow 腳本。它先從主工作階段歷史裡擷取失敗指令線索並發現本次變更的核心檔案，再用 `flash` 檔位並行審查每個檔案，最後由帶上下文的 `reviewer` 產生結構化 JSON 報告並做一次二次覆核：

```python
import json

# 1. 先檢查本次工作流啟動前主對話裡是否有報錯的命令，省得重複執行
phase("Discover")
failed_steps = await trajectory(tools=["run_command"], last=15)
recent_errors = [
    s.output[:1500] for s in failed_steps
    if s.status == "ERROR" and s.output
]
log(f"Captured {len(recent_errors)} failed command output(s) from trajectory")

target_dir = args.get("dir", "src/")
files = await agent(
    f"列出 {target_dir} 下與目前變動直接相關的核心原始碼檔案路徑，最多 12 個，僅回傳路徑陣列。",
    schema={"type": "array", "items": {"type": "string"}},
    role="Discover changed files",
    type_name="research",
    model="flash",
)
log(f"Discovered {len(files)} file(s): {files}")

# 2. 依檔案並行扇出審查：用 flash 控制成本，強制結構化 JSON 輸出
phase("Review")
review_schema = {
    "type": "object",
    "properties": {
        "file": {"type": "string"},
        "severity": {"type": "string", "enum": ["none", "low", "high"]},
        "issues": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["file", "severity", "issues"],
}

reviews = await parallel(
    files,
    lambda f: agent(
        f"審查檔案 {f} 的並行安全、錯誤處理與邊界條件。沒有問題時 severity 填 none、issues 填空陣列。",
        schema=review_schema,
        role=f"Review {f}",
        type_name="research",
        model="flash",
    ),
)

high_risk = [r for r in reviews if r["severity"] == "high"]
log(f"High-severity files: {len(high_risk)} / {len(reviews)}")

# 3. 有狀態主審：同一上下文中先彙整高風險項目，再結合報錯日誌給出修復優先順序
phase("Verify")
reviewer = agent(
    "你是資深程式碼審查負責人，只關注可重現的真實缺陷，不對風格吹毛求疵。",
    role="Lead Reviewer",
    type_name="research",
)

summary = await reviewer(
    f"以下是各檔案審查結果：{json.dumps(high_risk, ensure_ascii=False)}\n"
    f"請去重合併真正阻斷發布的缺陷清單。",
    schema={
        "type": "object",
        "properties": {
            "blockers": {"type": "array", "items": {"type": "string"}},
            "pass_gate": {"type": "boolean"},
        },
        "required": ["blockers", "pass_gate"],
    },
)

if not summary["pass_gate"] and recent_errors:
    plan = await reviewer(
        f"結合主對話最近的命令報錯日誌：{recent_errors}\n"
        "給出依優先順序排序的最小修復步驟。",
        schema={"type": "array", "items": {"type": "string"}},
    )
    log("Recommended fix order:", json.dumps(plan, ensure_ascii=False))

del reviewer
print(json.dumps(summary, ensure_ascii=False, indent=2))
```

![run_workflow Python 扇出編排腳本與 /swarm 訊息板協作實測](/img/antigravity/10-workflow-swarm-demo.webp)

---

## 五、怎麼選型，以及實戰裡最容易踩的 4 個坑

如果不確定目前手邊的工作該用哪一種，照下面這棵決策樹走一遍基本上就能決定：

{% mermaid %}
flowchart TD
    S["單 Agent 遇到上下文/耗時/審查瓶頸"] --> Q1{"任務數是否小於等於 4 且彼此獨立？"}
    Q1 -->|是| A1["invoke_subagent：依需求選 research / self / image-generator"]
    Q1 -->|否| Q2{"編排邏輯能否寫成確定性程式碼（迴圈/扇出/管線/JSON 彙整）？"}
    Q2 -->|是| A2["run_workflow：Python 非同步腳本 + parallel/pipeline + schema"]
    Q2 -->|否| A3["/swarm：Coordinator 拆解 + 命名 Worker（workspace: share）+ Verifier"]
    A2 --> N2["寫程式碼類任務記得給 agent 配 workspace: share"]
    A3 --> N3["超過 8 人拆 Channels，配額打滿原地 action: model 續跑"]
{% endmermaid %}

最後整理四個我自己在多 Agent 實戰中最容易踩、也最浪費配額的坑：

### 坑 1：拿 `/swarm` 做 1 個檔案的工作

`/swarm` 明確標示著 Quota Heavy。除了每個 Worker 獨立維護自己的上下文視窗之外，訊息板上的公共 brief 和 `main` 頻道廣播都會被相關成員讀進上下文。如果只是改一個模組、寫一篇文章或跑一次定點排查，直接由主 Agent 上，或者起 1~2 個 `invoke_subagent` 就夠了，千萬別殺雞用牛刀。

### 坑 2：寫 brief 時預設對方看過主工作階段

無論是 `invoke_subagent`、`swarm add` 還是 `run_workflow` 裡的 `agent()`，新啟動的代理預設都是**完全冷啟動**——它沒看過使用者最初的話，沒看過你前面查出來的結論，也看不到腳本裡其他代理的對話。如果 brief 只寫一句「照我們剛才聊的把 parser 改了」，新代理八成只能用猜的。

寫清三件事就能省掉八成重工：**負責哪幾個檔案、絕對不能碰什麼、做到什麼標準算完成**。確實需要繼承長上下文時，`/swarm` 裡直接用 `fork:"<member>"` 解決。

### 坑 3：把 `run_workflow` 裡的 `parallel` 當容錯池

`parallel(items, fn)` 是嚴格的 fail-fast 機制：只要同批裡有一個子 Agent 拋出例外、或忘記呼叫 `finish` 工具，**其餘正在並行執行的 Agent 會立刻全部被取消**，前面燒的 Token 跟著白白浪費。如果你的情境允許單一檔案失敗、希望收集其餘成功項目，可以在傳給 `parallel` 的 `async def` 包裝函式裡自己用 `try / except` 捕捉例外並回傳錯誤佔位字典，或是改用 `pipeline` 逐項推進。

### 坑 4：並行寫同一個儲存庫忘了配 `workspace: "share"`

預設 `workspace` 是 `inherit`。只要有兩個寫作者同時在同一儲存庫裡改檔案、跑 `npm run build` 或執行 `git` 操作，輕則後寫的把先寫的覆蓋掉，重則直接撞上鎖定檔案錯誤。記住一條肌肉記憶：並行寫作者配 `share`，唯讀研究與 `verifier` 留 `inherit`，**清理前務必先把改動合併回主工作區**。

---

## 系列導覽

- 目錄：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[Plugins 與團隊共享：`plugin.json`、Marketplace 與組態繼承](/zh-tw/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/)
- 下一篇：[Sidecars 與排程任務：`/schedule`、`/automation` 與 `sidecar.json`](/zh-tw/2026/11/28/antigravity/11-sidecars-schedule-and-automations/)
