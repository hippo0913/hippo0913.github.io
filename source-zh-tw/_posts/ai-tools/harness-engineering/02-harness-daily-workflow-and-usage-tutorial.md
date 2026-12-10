---
title: Agent Harness 教學：跨會話與多 Agent
date: 2026-12-10 09:20:00
updated: 2026-12-10 16:25:00
tags:
  - 工作流與入門
  - 多 Agent 編排
  - Claude Code
  - Hooks 與自動化
categories:
  - AI 工具系列
series: harness-engineering
series_index: 2
description: 長任務與多分支並行實戰手冊：單會話 6 步交接、三角色 Sprint 協作、Git Worktree 並行、主流 CLI/SDK 設定速查與故障恢復。
cover: /img/harness-engineering/02-workflow-cover.webp
---

按 [Agent Harness 建置手冊](/zh-tw/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/) 配好目錄、規則與沙盒後，真正用 Coding Agent 推進跨天需求時，最常碰到四件事：新會話接不上昨天的上下文、對話快滿時不知道該壓縮還是重開、開兩個任務並行會互相覆寫檔案，以及程序崩潰或改亂了怎麼拉回現場。

這篇整理了日常跑任務最常用的幾套做法，前半部講單會話交接、三角色拆分與 Git Worktree 並行，後半部彙整了主流 CLI / SDK 的最小組態與常見故障恢復表，方便隨時翻查。

<!-- more -->

---

## 一、單會話 6 步循環：從冷啟動到交接

跨會話開發時，新視窗裡上下文是空的。如果上來只丟一句「接著做昨天的功能」，模型經常要嘛漏跑測試，要嘛一口氣改十幾個檔案留下一堆半成品。

Anthropic 在 2025 年 11 月的長任務實踐裡，直接複用上一篇的磁碟三件套（`init.sh`、`feature_list.json`、`claude-progress.txt`），把每次會話固定成 6 步，每次只推進一條功能：

| 步驟 | 做什麼 | 對應命令 / 檔案 | 完成標準 |
| :--- | :--- | :--- | :--- |
| 1. 定向（Orient） | 看目前目錄、最近提交與交接日誌 | `pwd`、`git log -n 5 --oneline`、讀 `claude-progress.txt` 與 `feature_list.json` | 搞清上次停在哪、還剩哪些 `passes: false` |
| 2. 驗基線（Verify） | 確認本機環境與主幹沒壞 | `./init.sh` + 最小健康檢查 | 基線正常才開工；基線已壞就先修基線 |
| 3. 領單條（Pick One） | 只選一條 `passes: false` 功能 | 鎖定單條 feature ID 與驗收步驟 | 一次只做一條，不貪多 |
| 4. 端到端驗證（E2E） | 跑型別檢查、單元測試與瀏覽器實測 | `typecheck` / `test` + `@playwright/mcp` | 頁面互動與斷言全過，再把 `passes` 改為 `true` |
| 5. 原子提交（Commit） | 只提交本次功能改動 | `git add <files> && git commit -m "..."` | 工作區乾淨，方便單獨回滾 |
| 6. 寫交接（Handoff） | 記下這輪改了什麼、留了什麼坑 | 追加寫入 `claude-progress.txt` | 下個會話讀完就能直接接手 |

第 4 步做前端驗證時，盡量用 `@playwright/mcp` 讀頁面的無障礙樹（Accessibility Tree），比反覆截全螢幕圖片餵模型省 Token，點擊與表單斷言也穩得多。

冷啟動前可以先在終端機跑一遍定向與基線檢查：

```bash
pwd && git status -s && git log -n 5 --oneline
tail -n 20 claude-progress.txt
./init.sh
```

接著把首輪指令交給 Agent，約束它按步驟推進：

```text
請嚴格按以下 6 步推進本次會話：
1. 執行 pwd、git status、git log -n 5 --oneline，讀取 claude-progress.txt 與 feature_list.json。
2. 執行 ./init.sh 檢查本機基線，如果已有回歸錯誤先修復。
3. 從 feature_list.json 只挑 1 條 passes: false 的高優先級功能實作。
4. 完成後跑型別檢查、單元測試，並用 @playwright/mcp 按 steps 做端到端驗證，全部通過後再把 passes 改為 true。
5. 提交一次清晰的原子 Git Commit。
6. 在 claude-progress.txt 末尾追加本輪變更、驗證結果與未決風險。
```

交接日誌不用寫長段落，固定四行就夠用：

```text
[2026-12-10 10:45] feature=AUTH-014 status=done commit=a3f91c2
verified: typecheck passed; vitest 42/42 passed; @playwright/mcp refresh flow passed
next: AUTH-015 (multi-device session kickout)
notes: 多端踢出邏輯依賴 Redis TTL，開工前先確認 init.sh 已拉起本機 Redis
```

### 對話快滿時：原地壓縮還是硬清空重開？

| 維度 | 原地壓縮（Compaction） | 硬清空 + 磁碟交接（Hard Reset） |
| :--- | :--- | :--- |
| 觸發方式 | Claude Code `/compact`、OpenCode `compaction.buffer`（如 `"20%"` 或 `20000`） | 先落盤 `claude-progress.txt` 與 Git 提交，再新開乾淨會話 |
| 好處 | 保留目前思路，不用重新預熱上下文 | 徹底清掉錯誤噪音與跑偏慣性 |
| 代價 | 反覆壓縮後會丟掉早期細節與約束 | 新會話冷啟動要重讀一遍磁碟檔案 |
| 什麼時候選 | 還在同一條功能裡、思路正常沒跑偏 | 切下一條獨立功能、已經改壞多輪，或模型開始急著收尾 |

日常有一條很直觀的判斷線：只要發現 Agent 開始跳過測試、急著宣布「已完成」，或者同一個報錯連修三輪沒進展，就別再 `/compact` 了。直接提交現狀（或還原髒改動），寫完 `claude-progress.txt` 開個新會話，比在舊對話裡反覆拉扯省事得多。

---

## 二、長任務三角色拆分：Planner / Generator / Evaluator

單會話跑一兩個小時的獨立需求很順手。但做跨天、多頁面或帶介面審美的完整應用時，單 Agent 常會遇到兩個問題：一是視窗快滿時草率收尾，二是自己寫完自己打分容易放水。

Anthropic Labs（2026 年 3 月）借用了對抗思路，把長任務拆成三個獨立角色：

- `Planner`：把 1~4 句粗需求擴寫成結構化規格，劃清產品範圍與階段目標，不過早鎖死實作細節。
- `Generator`：只盯目前 Sprint，專注寫程式碼、跑建置與基礎自測。
- `Evaluator`：開在獨立的新上下文裡，不看實作者的聊天紀錄，直接用 `@playwright/mcp` 點頁面並打分。

讓這三個角色對齊預期的辦法，是動工前落盤一份書面 **Sprint Contract（迭代契約）**。每個 Sprint 開始前，`Generator` 先寫一份可驗證行為清單，`Evaluator` 補充邊界檢查項，雙方敲定驗收標準後再動手寫程式碼。

狀態流轉如下：

{% mermaid %}
stateDiagram-v2
    [*] --> Planner: 輸入 1-4 句需求
    Planner --> SprintContract: 輸出結構化規格
    SprintContract --> Generator: 敲定 DoD 驗收契約
    Generator --> Evaluator: 提交可執行版本
    Evaluator --> Generator: 不達標 / 附缺陷清單
    Evaluator --> SprintContract: 本輪通過 / 切下一 Sprint
    Evaluator --> [*]: 全部里程碑通過
{% endmermaid %}

針對前端或互動密集的應用，Anthropic Labs 給 `Evaluator` 定了 4 項評分維度：設計品質（Design Quality）與原創性（Originality）權重最高，防千篇一律的範本感；工藝細節（Craft）與功能完整性（Functionality）用來抓版面錯位、死按鈕與主控台報錯。四項全過才算完成，任何一項不達標就帶現場紀錄打回重改。

這套拆法成本也不低，多角色來回驗證會明顯拉高 Token 消耗與耗時。修小 Bug、寫腳本或者還在試探需求階段，直接單會話推進就行；等需求邊界清楚、單輪開發超過半天且需要真實頁面回歸時，再切三角色更划算。

---

## 三、Git Worktree 多任務並行

同時開兩個 Agent 推進不同需求，最先遇到的往往是目錄衝突：互相覆寫未提交改動、觸發 `git index.lock` 報錯，或者搶同一個本機開發埠。

穩妥的做法是用 **Git Worktree** 給每個任務分獨立工作目錄與分支，啟動本機服務時配不同埠號（如 `PORT=3001`、`PORT=3002`）。三款常見工具的設定方式如下。

### 1. Claude Code

Claude Code 原生支援 `--worktree`（簡寫 `-w`），預設在 `.claude/worktrees/<name>/` 建隔離工作樹：

```bash
# 為登入重構與帳單匯出分別拉起獨立 worktree 會話
claude --worktree feature-auth
claude -w feature-billing-export
```

放進腳本或夜間批次處理時用 `-p` 非互動模式，同時鎖死最大輪次與預算上限（`--max-turns` 與 `--max-budget-usd` 均在 `-p/--print` 模式下生效）：

```bash
claude -p \
  --permission-mode acceptEdits \
  --max-turns 8 \
  --max-budget-usd 2.00 \
  "在目前 worktree 補齊 auth 模組單元測試並執行 npm test 驗證"
```

Claude Code 目前有 6 種權限模式（以 `claude --help` 為準），按風險選：

| 權限模式 | 行為說明 | 適用情境 |
| :--- | :--- | :--- |
| `plan` | 唯讀探索並輸出方案，不寫檔案不改狀態 | 摸清陌生儲存庫、高風險重構前出方案 |
| `manual`（舊版稱 `default`） | 寫檔案與執行命令前逐項確認 | 改核心邏輯或剛接手新儲存庫 |
| `acceptEdits` | 自動放行檔案編輯，高危 Shell 命令仍需確認 | 日常主力開發 |
| `auto` | 由安全分類器自動判斷並攔截高危操作 | 中低風險半自動迭代 |
| `dontAsk` | 只放行 `allow` 白名單裡的工具，其餘一律拒絕 | CI 流水線、嚴格白名單腳本 |
| `bypassPermissions` | 跳過全部權限確認 | 只限斷網容器或一次性沙盒，嚴禁在宿主機用 |

### 2. OpenAI Codex CLI

Codex CLI 把「沙盒邊界」與「審批策略」拆成了兩個獨立參數，日常並行開發可以直接鎖死在工作區可寫模式：

```bash
# 僅允許寫入目前 worktree 目錄，關閉互動確認
codex --sandbox workspace-write --ask-for-approval never

# 非互動單次執行，記下回傳的 SESSION_ID
codex exec --sandbox workspace-write "修復訂單匯出 CSV 編碼問題並補充單元測試"

# 中斷或二輪返工時按 SESSION_ID 續跑，並把結果摘要寫到檔案
codex exec resume <SESSION_ID> -o /tmp/codex-export-summary.md "根據最新 CI 報錯補全邊界用例"
```

建議把預設邊界直接寫進 `~/.codex/config.toml`，省得每次手敲漏參數：

```toml
# ~/.codex/config.toml
sandbox_mode = "workspace-write"      # 可選：read-only | workspace-write | danger-full-access
approval_policy = "on-request"        # 常用字串：on-request | never；細粒度規則使用 [approval_policy.granular] 子表設定
```

### 3. Cursor

在 Cursor 裡並行跑多 Agent，主要處理兩件事：新建 worktree 時補齊環境變數與依賴，以及防止安全鉤子逾時後預設放行。

在儲存庫裡加一份 `.cursor/worktrees.json`，用 `$ROOT_WORKTREE_PATH` 從主目錄同步 `.env.local` 並裝依賴：

```json
{
  "setup-worktree": [
    "cp \"$ROOT_WORKTREE_PATH/.env.local\" .env.local || true",
    "npm ci --prefer-offline"
  ]
}
```

再配 `.cursor/hooks.json`，重點是在 `beforeShellExecution` 裡打開 `failClosed: true` 並設 `timeout`。這樣校驗腳本真崩潰或逾時了，預設會攔截命令，不會悄悄放行：

```json
{
  "version": 1,
  "hooks": {
    "beforeShellExecution": [
      {
        "command": "python3 scripts/guard_shell.py",
        "timeout": 5,
        "failClosed": true
      }
    ],
    "stop": [
      {
        "command": "python3 scripts/verify_clean_state.py",
        "timeout": 15
      }
    ]
  }
}
```

---

## 四、常見開源與程式化 Harness 速查

如果需要把 Agent 接進 CI/CD 機器人、支援跨天暫停等人工審批，或者自己掌控全部工具與系統提示詞，就需要用到程式化 SDK 或開源執行時。四款常見方案的對照如下：

| 方案 | 定位 | 步數 / 費用限制 | 審批與安全機制 | 適用情境 |
| :--- | :--- | :--- | :--- | :--- |
| **Claude Agent SDK** | 官方程式化執行時 | `max_turns` + `max_budget_usd` | `allowed_tools`、`permission_mode`、`PreToolUse`（`allow`/`deny`/`ask`/`defer`） | 內部自動化流水線、PR 機器人 |
| **LangChain DeepAgents** | 基於 LangGraph 的狀態機 Harness | `recursion_limit` | `interrupt_on` 人工暫停 + `Command(resume=...)` + Checkpointer 持久化 | 需要長時間暫停審批、跨程序斷點續跑 |
| **OpenCode** | 開源終端機 Coding Harness | `agents.build.steps` + `compaction.buffer` | `opencode.json` 有序 `permissions` 陣列 + 內建 `doom_loop` 防護 | 自託管、多模型切換、團隊宣告式設定 |
| **Pi Coding Agent** | 極簡高擴展核心（`pi.dev`） | 外掛自訂 | 僅 4 個內建工具 + `< 1,000` token 系統提示 + TS 擴展鉤子 | 想避開內建提示詞膨脹、按需裁剪工具鏈 |

下面附四份最小可參考片段：

### 1. Claude Agent SDK（Python）

```python
import asyncio
from claude_agent_sdk import ClaudeAgentOptions, query

async def run_task(session_id: str | None = None) -> None:
    options = ClaudeAgentOptions(
        max_turns=15,
        max_budget_usd=1.00,
        allowed_tools=["Read", "Edit", "Bash"],
        permission_mode="acceptEdits",
        resume=session_id,
    )
    async for message in query(
        prompt="檢查 src/billing/ 下的未覆蓋分支並補齊單元測試",
        options=options,
    ):
        print(message)

asyncio.run(run_task())
```

要做細粒度命令攔截時，在 `PreToolUse` 鉤子裡按內容回傳 `allow`、`deny`、`ask` 或 `defer`，把高危動作轉給業務系統審批。

### 2. LangChain DeepAgents（Python）

開發期用 `MemorySaver()` 跑通暫停與恢復，上線換成 `SqliteSaver` 或 `PostgresSaver`：

```python
from deepagents import create_deep_agent
from langgraph.checkpoint.memory import MemorySaver
from langgraph.types import Command

agent = create_deep_agent(
    tools=[...],
    interrupt_on={"remove_file": True},
    checkpointer=MemorySaver(),
)

config = {
    "configurable": {"thread_id": "sprint-auth-04"},
    "recursion_limit": 50,
}

# 命中 remove_file 時自動暫停並保存檢查點
result = agent.invoke({"messages": [("user", "清理廢棄的舊驗證腳本")]}, config=config)

# 人工確認後，帶相同 thread_id 恢復執行
final_result = agent.invoke(
    Command(resume={"decisions": [{"type": "approve"}]}),
    config=config,
)
```

### 3. OpenCode（`opencode.json`）

按目前 `https://opencode.ai/config.json` 最新 Schema（有序 `permissions` 規則陣列 + `agents`；舊版 `permission` 物件寫法已標記 deprecated）設定：

```json
{
  "$schema": "https://opencode.ai/config.json",
  "permissions": [
    { "action": "bash", "resource": "git status *", "effect": "allow" },
    { "action": "bash", "resource": "git diff *", "effect": "allow" },
    { "action": "bash", "resource": "git commit *", "effect": "deny" },
    { "action": "read", "resource": "*.env", "effect": "deny" },
    { "action": "read", "resource": "*.env.*", "effect": "deny" },
    { "action": "doom_loop", "resource": "*", "effect": "ask" }
  ],
  "compaction": {
    "auto": true,
    "buffer": "20%"
  },
  "agents": {
    "build": {
      "steps": 15
    }
  }
}
```

> 註：`compaction.buffer` 同時支援百分比字串（如 `"20%"`）與整數 token 數（如 `20000`）；如果還在用舊版 OpenCode，可以切回舊式 `permission` 物件結構。

### 4. Pi Coding Agent（TypeScript 擴展）

Mario Zechner 寫的 Pi Coding Agent（`pi.dev`）只內建 4 個基礎工具（`read`、`write`、`edit`、`bash`），系統提示詞壓在 `1,000` tokens 以內，其餘能力與安全攔截全透過 TypeScript 擴展掛接：

```typescript
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "run_filtered_test",
    description: "按模組名執行定向單元測試並回傳精簡失敗摘要",
    parameters: { type: "object", properties: { target: { type: "string" } }, required: ["target"] },
    async execute(_id, params) {
      // 呼叫專案測試腳本，只回傳失敗斷言以節省上下文
      return { content: [{ type: "text", text: `Tested ${params.target}` }] };
    },
  });

  pi.on("tool_call", async (event) => {
    if (event.toolName === "bash" && /rm\s+-rf\s+\//.test(String(event.input.command))) {
      return { block: true, reason: "禁止執行高危遞迴刪除命令" };
    }
  });
}
```

---

## 五、常見故障與恢復速查（Runbook）

碰到跑偏、斷線或鉤子異常時，別在已經亂掉的現場裡繼續疊指令，直接按下面幾種情況處理：

| 現象 | 常見原因 | 處理步驟 | 注意事項 |
| :--- | :--- | :--- | :--- |
| 改壞檔案或上下文汙染 | 多輪試錯塞滿廢改動，噪音蓋過早期約束 | 小範圍改壞直接還原；汙染嚴重就清理工作區後硬清空重開 | Claude Code `/rewind`（雙擊 `Esc`）**只撤回內建 `Write`/`Edit` 改動，不撤回 Bash 副作用**；凡是 Bash 改過檔案或資料庫，必須用 `git reset` / `git checkout` 或直接刪 worktree 重建 |
| 程序崩潰或 API 逾時 | 機器休眠、觸發限流或網路抖動 | Codex 跑 `codex exec resume <SESSION_ID>`；DeepAgents 用 `SqliteSaver`/`PostgresSaver` + 原 `thread_id`；Claude Agent SDK 傳 `resume` / `resume_session_at`（TS SDK 為 `resumeSessionAt`） | 續跑前先跑 `git status`，防止崩潰瞬間留下寫了一半的檔案 |
| 陷入無窮迴圈（Doom Loop） | 連續 3 輪改同一行並報同一個錯 | 靠 `LoopDetectionMiddleware` 或 OpenCode `doom_loop`（`effect: "ask"`）叫停；記完現狀後硬清空重開 | 別發「再仔細想想」繼續催，原地追問只會越陷越深 |
| 步數或費用失控 | 無人值守任務沒設上限，反覆跑全量建置 | 先殺程序，補齊 `--max-turns`、`--max-budget-usd`、`recursion_limit` 或 `agents.build.steps` | 所有 `-p` / `exec` 背景腳本必須帶預算上限 |
| 安全 Hook 逾時失效 | 校驗腳本卡死、缺依賴或退出碼寫錯 | 加上 `failClosed: true` 與 `timeout`，核對阻斷約定（Claude Code 要求 `exit 2` 且原因寫到 `stderr`） | 沒配 `failClosed: true` 時，有些工具在鉤子逾時後會直接放行 |

---

**相關閱讀**

- [Agent Harness 工程化筆記 · 目錄](/zh-tw/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness 優化：Evals 與防作弊](/zh-tw/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/)
- [Claude Code 的超能力引擎：深入理解 Agent Harness](/zh-tw/2026/03/31/ai-tools/claude-code-harness-engineering/)
