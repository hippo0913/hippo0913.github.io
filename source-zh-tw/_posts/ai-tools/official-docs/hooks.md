---
title: 精讀官方文件：Hooks 參考
date: 2026-03-27 11:00:00
updated: 2026-04-08 10:00:00
tags:
  - Claude Code
  - Hooks 與自動化
categories: [AI 工具系列]
series: claude-code
series_index: 10
description: Hooks 是 Claude Code 的守門員——在工具執行前後、會話啟停等關鍵時刻自動觸發你定義的 shell 指令，實現安全攔截、自動驗證與通知推送。
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/zh-TW/hooks
---

> 💬 hippo：這是 Claude Code 官方文件精讀系列的其中一篇。Hooks 是我用得最多、踩坑也最多的功能——因為它讓你對 Claude Code 擁有了確定性的控制力。

---

## 一、這個功能是什麼

Hooks 是 Claude Code 的**事件驅動自動守衛機制**。你可以把它理解成 Git Hooks 的「AI 版」——在 Claude Code 執行工具、提交 prompt、結束會話等關鍵節點，自動觸發你預設的 shell 指令、HTTP 請求或 LLM 提示。

Hooks 與 Skills 的本質差異在於**確定性**：
- **Skills**（技能）是機率性的——由 Claude 自行判斷是否使用，有可能會忘記
- **Hooks** 是確定性的——只要事件觸發且比對器（matcher）命中，**100% 執行**，無法繞過

Hooks 能做的事情涵蓋了整個 Claude Code 生命週期：
- **工具執行前攔截／放行**：阻擋危險指令、自動核准權限
- **工具執行後記錄／驗證**：執行測試、截圖驗證、日誌稽核
- **會話生命週期回呼**：啟動時注入上下文、結束時發送通知、壓縮前保存狀態

<!-- more -->

---

## 二、官方教學精讀

### 2.1 設定位置與結構

Hooks 定義在 JSON 設定檔中。設定包含三個巢狀層級：**選事件類型** -> **加比對器過濾** -> **定義處理常式**。

**設定檔位置決定了作用範圍：**

| 位置 | 範圍 | 可共用 |
|------|------|--------|
| `~/.claude/settings.json` | 你的所有專案 | 否，僅限本機 |
| `.claude/settings.json` | 單一專案 | 是，可提交至儲存庫 |
| `.claude/settings.local.json` | 單一專案 | 否，已被 gitignore |
| 受控原則設定 | 組織範圍 | 是，由管理員控制 |
| Plugin `hooks/hooks.json` | 啟用外掛時 | 是，隨外掛一起打包 |
| Skill 或代理 frontmatter | 元件運作期間 | 是，定義於元件檔案中 |

一個完整的 `settings.json` hooks 設定範例：

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh",
            "timeout": 30
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/notify.sh"
          }
        ]
      }
    ]
  }
}
```

**設定參數說明：**

通用欄位（所有 hook 類型皆支援）：

| 欄位 | 類型 | 必填 | 說明 |
|------|------|------|------|
| `type` | string | 是 | 處理常式類型：`command`、`http`、`prompt`、`agent` |
| `if` | string | 否 | 權限規則語法過濾，如 `"Bash(git *)"` 僅比對 git 指令。僅對工具事件有效 |
| `matcher` | string | 否 | 正規表示式，用來過濾何時觸發。`"*"` 或留空代表比對所有項目 |
| `timeout` | number | 否 | 逾時秒數。指令預設 600，提示預設 30，代理預設 60 |
| `statusMessage` | string | 否 | hook 執行時顯示的自訂載入訊息 |
| `once` | boolean | 否 | 設為 `true` 則每個會話只執行一次（僅限 Skills） |

指令型 hook 專用欄位：

| 欄位 | 類型 | 必填 | 說明 |
|------|------|------|------|
| `command` | string | 是 | 要執行的 shell 指令 |
| `async` | boolean | 否 | 設為 `true` 則在背景執行不阻塞 |
| `shell` | string | 否 | 指定 shell：`"bash"`（預設）或 `"powershell"` |

**matcher 比對規則：** matcher 是一個正規表示式字串。`"Bash"` 精確比對 Bash 工具，`"Edit|Write"` 比對編輯或寫入，`"mcp__.*"` 比對所有 MCP 工具，`"*"` 或留空則比對全部。

不同事件的 matcher 比對目標各有不同：

| 事件類型 | matcher 比對的內容 |
|---------|------------------|
| PreToolUse / PostToolUse / PostToolUseFailure | 工具名稱（如 `Bash`、`Edit`、`mcp__memory__create_entities`） |
| PermissionRequest / PermissionDenied | 工具名稱 |
| SubagentStart / SubagentStop | 代理類型名稱（如 `Explore`、自訂代理名稱） |
| Notification | 通知類型（如 `permission_prompt`、`idle_prompt`） |
| PreCompact / PostCompact | 觸發方式（`manual` 或 `auto`） |
| SessionStart | 啟動原因（`startup`、`resume`、`clear`、`compact`） |
| SessionEnd | 結束原因（`clear`、`resume`、`logout` 等） |
| ConfigChange | 設定來源（`user_settings`、`project_settings` 等） |
| FileChanged | 檔案名稱（如 `.envrc`） |
| StopFailure | 錯誤類型 |
| Stop / UserPromptSubmit / TaskCreated / TaskCompleted / TeammateIdle / WorktreeCreate / WorktreeRemove | 不支援 matcher |

使用 `$CLAUDE_PROJECT_DIR` 環境變數來引用專案根目錄下的腳本，這樣無論工作目錄怎麼切換，路徑都不會出錯。

### 2.2 Hook 事件詳解

Claude Code 支援 **26 種 Hook 事件**，涵蓋從會話啟動到結束的完整生命週期。以下依生命週期順序列出所有事件：

| 事件 | 觸發時機 | matcher 過濾內容 | 可阻擋 | 典型用途 |
|------|---------|-----------------|--------|---------|
| `SessionStart` | 會話開始或恢復 | startup/resume/clear/compact | 否 | 注入上下文、設定環境變數 |
| `InstructionsLoaded` | CLAUDE.md 或規則檔案載入時 | session_start/nested_traversal 等 | 否 | 稽核日誌、合規追蹤 |
| `UserPromptSubmit` | 使用者提交 prompt 前 | 不支援 matcher | 是 | 注入上下文、過濾敏感詞 |
| `PreToolUse` | 工具執行前 | 工具名稱 | 是 | 攔截危險指令、自動核准 |
| `PermissionRequest` | 權限對話方塊彈出時 | 工具名稱 | 是 | 自動核准／拒絕權限 |
| `PermissionDenied` | auto 模式拒絕工具時 | 工具名稱 | 否（可 retry） | 重試遭拒的工具呼叫 |
| `PostToolUse` | 工具成功執行後 | 工具名稱 | 否（可回饋） | 執行測試、日誌記錄 |
| `PostToolUseFailure` | 工具執行失敗後 | 工具名稱 | 否（可回饋） | 錯誤警報、糾正回饋 |
| `Notification` | 需要使用者注意時 | permission_prompt/idle_prompt 等 | 否 | 發送桌面／飛書通知 |
| `SubagentStart` | 子 agent 啟動時 | 代理類型名稱 | 否 | 注入上下文給子 agent |
| `SubagentStop` | 子 agent 完成時 | 代理類型名稱 | 是 | 子任務完成檢查 |
| `TaskCreated` | TaskCreate 建立任務時 | 不支援 matcher | 是 | 強制命名規範 |
| `TaskCompleted` | 任務標記為完成時 | 不支援 matcher | 是 | 強制通過測試才能關閉 |
| `Stop` | 主 agent 完成時 | 不支援 matcher | 是 | 任務完成通知、品質檢查 |
| `StopFailure` | API 錯誤導致回合結束 | 錯誤類型 | 否（忽略輸出） | 記錄失敗、發送警報 |
| `TeammateIdle` | agent 團隊隊友即將閒置 | 不支援 matcher | 是 | 強制品質門禁檢查 |
| `ConfigChange` | 設定檔變更時 | user_settings/project_settings 等 | 是 | 稽核設定變更 |
| `CwdChanged` | 工作目錄切換時 | 不支援 matcher | 否 | 自動載入 direnv 環境 |
| `FileChanged` | 監視檔案在磁碟變更時 | 檔案名稱（如 .envrc） | 否 | 環境變數熱重載 |
| `WorktreeCreate` | 建立 worktree 時 | 不支援 matcher | 是（路徑回傳） | 自訂 VCS 工作副本 |
| `WorktreeRemove` | 移除 worktree 時 | 不支援 matcher | 否 | 清理版本控制狀態 |
| `PreCompact` | 壓縮上下文前 | manual/auto | 否 | 保存重要上下文 |
| `PostCompact` | 壓縮完成後 | manual/auto | 否 | 記錄壓縮摘要 |
| `Elicitation` | MCP 伺服器請求使用者輸入時 | MCP 伺服器名稱 | 是 | 自動回應 MCP 表單 |
| `ElicitationResult` | 使用者回應 MCP 詢問後 | MCP 伺服器名稱 | 是 | 修改或阻擋回應 |
| `SessionEnd` | 會話結束時 | clear/resume/logout 等 | 否 | 清理、保存統計資料 |

不需要 matcher 的事件（如 Stop、SessionEnd）會在**每次發生時都觸發**。如果你替它們加上 matcher，會被靜默忽略。

### 2.3 Hook 輸入：從 stdin 讀取 JSON

所有指令型 Hook 都會透過 **stdin 接收 JSON 資料**。你的腳本需要從 stdin 讀取資料，再使用 `jq` 解析所需的欄位。

通用欄位包含：

| 欄位 | 說明 |
|------|------|
| `session_id` | 目前會話識別碼 |
| `transcript_path` | 對話 JSON 的檔案路徑 |
| `cwd` | 目前工作目錄 |
| `permission_mode` | 目前權限模式：`default`、`plan`、`acceptEdits`、`auto`、`dontAsk`、`bypassPermissions` |
| `hook_event_name` | 觸發的事件名稱 |
| `agent_id` | 子 agent 唯一識別碼（僅在子 agent 內觸發時存在） |
| `agent_type` | 代理名稱，如 `"Explore"` 或自訂代理名稱 |

不同事件還有各自的額外欄位。以 `PreToolUse` 為例：

```bash
#!/bin/bash
# .claude/hooks/block-rm.sh
# 從 stdin 讀取 JSON，擷取要執行的指令
COMMAND=$(jq -r '.tool_input.command')

if echo "$COMMAND" | grep -q 'rm -rf'; then
  # 輸出到 stderr 的內容會作為錯誤訊息回饋給 Claude
  echo "Blocked: rm -rf commands are not allowed" >&2
  exit 2  # 結束代碼 2 = 阻止
fi

exit 0  # 結束代碼 0 = 放行
```

這段腳本在每次執行 Bash 工具前都會被呼叫。stdin 收到的 JSON 大致長這樣：

```json
{
  "session_id": "abc123",
  "transcript_path": "/home/user/.claude/projects/.../transcript.jsonl",
  "cwd": "/home/user/my-project",
  "hook_event_name": "PreToolUse",
  "tool_name": "Bash",
  "tool_input": {
    "command": "rm -rf /tmp/build"
  }
}
```

`PostToolUse` 會額外包含 `tool_response`（工具回傳的結果），`Stop` 則包含 `stop_hook_active`（防止無窮迴圈的旗標）與 `last_assistant_message`（Claude 最後的回覆文字）。

### 2.4 兩種輸出方式：結束碼與 JSON

Hook 的輸出方式決定了你能以多細緻的粒度控制 Claude Code 的行為。

**簡單方式：結束碼（Exit Code）**

| 結束碼 | 意義 | 效果 |
|--------|------|------|
| 0 | 成功 | 正常繼續。若 stdout 為 JSON 則進行解析 |
| 2 | 阻擋 | 將 stderr 回饋給 Claude。不同事件的阻擋效果各有不同 |
| 其他 | 非阻塞錯誤 | stderr 僅在詳細模式中顯示，流程繼續執行 |

結束碼 2 在不同事件中的行為差異非常關鍵，務必先搞清楚：

| Hook 事件 | 可阻擋？ | 結束碼為 2 時會發生什麼 |
|-----------|---------|----------------|
| `PreToolUse` | 是 | 阻擋工具呼叫 |
| `PermissionRequest` | 是 | 拒絕權限 |
| `UserPromptSubmit` | 是 | 阻擋 prompt 並從上下文中移除 |
| `Stop` | 是 | 阻擋停止，讓 Claude 繼續工作 |
| `SubagentStop` | 是 | 阻擋子 agent 停止 |
| `TeammateIdle` | 是 | 阻擋隊友進入閒置，繼續工作 |
| `TaskCreated` | 是 | 回滾任務建立 |
| `TaskCompleted` | 是 | 阻擋任務標記為完成 |
| `ConfigChange` | 是 | 阻擋設定變更生效（`policy_settings` 除外） |
| `Elicitation` | 是 | 拒絕 MCP 詢問 |
| `ElicitationResult` | 是 | 阻擋回應（操作轉為 decline） |
| `WorktreeCreate` | 是 | 任何非零結束碼皆會導致建立失敗 |
| `PostToolUse` | 否 | 向 Claude 顯示 stderr |
| `PostToolUseFailure` | 否 | 向 Claude 顯示 stderr |
| `PermissionDenied` | 否 | 結束碼與 stderr 會被忽略（改用 JSON `retry: true` 重試） |
| `Notification` | 否 | 僅向使用者顯示 stderr |
| `SubagentStart` | 否 | 僅向使用者顯示 stderr |
| `SessionStart` | 否 | 僅向使用者顯示 stderr |
| `SessionEnd` | 否 | 僅向使用者顯示 stderr |
| `CwdChanged` / `FileChanged` | 否 | 僅向使用者顯示 stderr |
| `PreCompact` / `PostCompact` | 否 | 僅向使用者顯示 stderr |
| `StopFailure` | 否 | 輸出與結束碼皆被忽略 |
| `WorktreeRemove` | 否 | 失敗僅於除錯模式下記錄 |
| `InstructionsLoaded` | 否 | 結束碼會被忽略 |

**進階方式：JSON 輸出**

回傳結束碼 0 並將 JSON 輸出到 stdout，即可實現更精細的控制：

```bash
#!/bin/bash
# 用 JSON 輸出精細控制 PreToolUse
COMMAND=$(jq -r '.tool_input.command')

if echo "$COMMAND" | grep -q 'rm -rf'; then
  # 輸出 JSON，用 hookSpecificOutput 控制 PreToolUse 行為
  jq -n '{
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: "Destructive command blocked by hook"
    }
  }'
else
  exit 0  # 無輸出 = 放行
fi
```

JSON 輸出的通用欄位：

| 欄位 | 預設值 | 說明 |
|------|------|------|
| `continue` | true | 設為 `false` 則 Claude 在 hook 後完全停止處理 |
| `stopReason` | 無 | `continue` 為 false 時顯示給使用者的訊息 |
| `suppressOutput` | false | 設為 `true` 則在詳細模式輸出中隱藏 stdout |
| `systemMessage` | 無 | 顯示給使用者的警告訊息 |

不同事件採用不同的決策欄位。`PreToolUse` 使用 `hookSpecificOutput.permissionDecision`（`allow`／`deny`／`ask`／`defer`），`Stop` 使用頂層 `decision: "block"`，`PostToolUse` 則使用頂層 `decision: "block"` 搭配 `reason`。

**輸出字元上限**：Hook 輸出注入到上下文中（`additionalContext`、`systemMessage` 或純 stdout）的上限為 **10,000 字元**。超過此限制的輸出會被存成檔案，並替換為預覽內容與檔案路徑。

### 2.5 if 欄位：權限規則語法過濾

除了用 `matcher` 依工具名稱過濾外，還可以使用 `if` 欄位進行更細緻的二次過濾。`if` 採用**權限規則語法**來比對工具名稱與參數：

- `"Bash(git *)"` 僅比對 git 指令
- `"Edit(*.ts)"` 僅比對 TypeScript 檔案編輯
- `"Bash(rm *)"` 僅比對以 rm 開頭的指令

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "if": "Bash(rm *)",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-rm.sh"
          }
        ]
      }
    ]
  }
}
```

`if` 僅在工具事件上有效（`PreToolUse`、`PostToolUse`、`PostToolUseFailure`、`PermissionRequest`、`PermissionDenied`），在其他事件上設定了 `if` 的 hook 永遠不會執行。

### 2.6 MCP 工具的 Hook 設定

MCP（讓 AI 連接外部工具的標準協定）伺服器的工具在 Hook 中會被視為一般工具，命名格式為 `mcp__<server>__<tool>`。

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "mcp__memory__.*",
        "hooks": [
          {
            "type": "command",
            "command": "echo 'Memory operation: '$(jq -r '.tool_name') >> ~/mcp-operations.log"
          }
        ]
      },
      {
        "matcher": "mcp__.*__write.*",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/validate-mcp-write.sh"
          }
        ]
      }
    ]
  }
}
```

- `mcp__memory__.*` 比對 Memory 伺服器的所有工具
- `mcp__.*__write.*` 比對任何伺服器中包含 `"write"` 的工具
- 設定方式與內建工具完全一致，`matcher` 同樣支援正規表示式

### 2.7 Elicitation：MCP 伺服器主動詢問使用者

當 MCP 伺服器在工具執行中途需要使用者輸入時（例如填寫表單、確認身分驗證），Claude Code 預設會彈出互動式對話方塊。透過 `Elicitation` 與 `ElicitationResult` 兩個事件，你的 hook 可以**以程式化方式自動回應**，完全略過對話方塊。

- `Elicitation` 事件：MCP 伺服器發起詢問時觸發，hook 可回傳 `accept`／`decline`／`cancel`
- `ElicitationResult` 事件：使用者回應後、結果送回 MCP 伺服器前觸發，hook 可修改或阻擋回應

`matcher` 比對的是 MCP 伺服器名稱。在 form 模式下，`requested_schema` 欄位包含表單結構；在 URL 模式下，則會提供 `url` 欄位用於瀏覽器驗證。

### 2.8 Skills 與代理中的 Hooks

除了在 `settings.json` 中定義 hooks，也可以**直接在 Skills 與 subagents 的 frontmatter 中定義 hooks**。這些 hooks 的作用範圍僅限於該元件的生命週期——元件啟用時運作，結束後自動清理。

對於 subagents，`Stop` hooks 會自動轉換為 `SubagentStop`，因為那才是子代理完成時實際觸發的事件。

```yaml
---
name: secure-operations
description: Perform operations with security checks
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/security-check.sh"
---
```

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我實際在用的 Hook 設定與踩坑經驗。

### 3.1 為什麼我喜歡 Hooks

把安全規則寫在 CLAUDE.md 裡，Claude 可能會忘記；但用 Hook 攔截，是 100% 執行的。

舉個例子：我想阻擋 `rm -rf`。
- 寫在 CLAUDE.md：遵守率約 70%（Claude 可能會「忘記」）
- 用 Hook 攔截：100%（硬性防線）

**對於安全規則，確定性遠勝機率性。**

### 3.2 我實際在用的 Hook 設定

以下是我部落格專案 `.claude/settings.json` 中的真實設定（已簡化）：

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh"
          }
        ]
      },
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "if": "Bash(git commit *)",
            "command": "cd $CLAUDE_PROJECT_DIR && hexo clean && hexo generate 2>&1 | tail -5 || { echo 'Hexo 建置失敗，禁止提交' >&2; exit 2; }"
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/notify.sh"
          },
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/feishu-notify.sh"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit|MultiEdit",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/screenshot-hook.sh"
          }
        ]
      }
    ]
  }
}
```

說明一下每個 Hook 的作用：
- **PreToolUse Bash**：攔截 `rm -rf`、`git push --force` 等危險指令
- **PreToolUse git commit**：提交前自動執行 `hexo generate`，建置失敗就阻擋提交
- **Stop**：任務完成後發送桌面通知＋飛書通知（兩個 Hook 並行執行）
- **PostToolUse Write|Edit**：檔案寫入後自動截圖驗證部落格渲染效果

**Hook 與 Skill 的選用時機：**

| 情境 | 用 Hook | 用 Skill |
|------|---------|---------|
| 安全規則（不可繞過） | 是 | 否 |
| 提交前強制測試 | 是 | 否 |
| 寫作規範檢查 | 否 | 是 |
| 發布流程定義 | 否 | 是（觸發點可搭配 Hook） |

### 3.3 一個重要原則：Block-at-submit, not block-at-write

讓 Claude 把計畫做完，在 `git commit` 這個最終關卡統一驗收，而不是每次編輯檔案都打斷它。

原因很單純：Claude 完成一項任務可能需要編輯 5–10 個檔案，如果在每次 `Write` 或 `Edit` 之後都跑一次完整建置驗證，不僅拖慢速度，還會不斷打斷它的工作流程。不如讓 Claude 先改完所有檔案，等到 `git commit` 時再一次統一驗證。

---

## 四、常見問題

**Q: Hook 腳本應該放在哪裡？**
A: 建議放在 `.claude/hooks/` 目錄下，並以 `"$CLAUDE_PROJECT_DIR"/.claude/hooks/xxx.sh` 引用。請務必為路徑加上引號，避免路徑中包含空格導致出錯。

**Q: 多個 Hook 會依什麼順序執行？**
A: 所有命中的 Hook 會**並行執行**，重複的指令則會自動去重（依指令字串判斷）。

**Q: Hook 執行逾時怎麼辦？**
A: 指令型 Hook 預設逾時為 600 秒，可在設定中指定較短的 `timeout`：

```json
{
  "type": "command",
  "command": "long-running-script.sh",
  "timeout": 120
}
```

逾時後 Hook 會被取消並視為非阻塞錯誤，Claude 會繼續往下執行。

**Q: 如何除錯 Hook？**
A: 使用 `claude --debug` 啟動，即可查看 Hook 執行日誌（包含命中了哪些 Hook、結束碼與輸出內容）。也可以按 `Ctrl+O` 切換至詳細模式查看即時進度。

**Q: 設定修改後沒有生效？**
A: Claude Code 啟動時會對設定建立快照。直接編輯 `settings.json` 後，通常會由檔案監視器自動偵測載入。若仍未生效，可在 Claude Code 中輸入 `/hooks` 開啟 Hook 檢視介面確認設定狀態。

---

## 五、安全注意事項

Hooks 會執行任意 shell 指令，使用時須自負風險。官方文件整理了 5 條安全最佳實踐：

1. **驗證與清理輸入**：絕不要盲目信任從 stdin 傳入的 JSON 資料
2. **始終為 shell 變數加引號**：使用 `"$VAR"` 而非 `$VAR`
3. **阻擋路徑遍歷**：檢查檔案路徑中是否包含 `..`
4. **使用絕對路徑**：透過 `"$CLAUDE_PROJECT_DIR"` 引用專案內的腳本
5. **略過敏感檔案**：避免在 Hook 中處理 `.env`、`.git/`、金鑰等敏感檔案

若要暫時停用所有 Hook，可在設定檔中加入 `"disableAllHooks": true`。企業管理員亦可使用 `allowManagedHooksOnly` 來停用使用者層級與專案層級的 Hook。

---

## 六、小結

Hooks 是 Claude Code 的確定性守衛機制——寫在 CLAUDE.md 裡的規則 Claude 可能會忘記，但 Hook 是 100% 執行的。掌握 26 種事件類型、4 種 hook 類型（`command`／`http`／`prompt`／`agent`）、2 種輸出方式（結束碼與 JSON）、`if` 欄位的二次過濾，以及整體設定結構，你就擁有了讓 Claude Code「聰明又安全」的能力。

**下一篇**：[建立自訂 subagents](/zh-tw/2026/03/19/ai-tools/official-docs/sub-agents/) -- 如何建立獨立上下文的子代理。

---

## 實戰案例

[Claude Code Hooks 實戰：任務完成自動通知](/zh-tw/2026/03/25/ai-tools/claude-code-hooks-practice/) -- 用 Stop Hook 實作桌面通知與飛書通知，包含完整的踩坑記錄。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：Agent Skills（技能擴充）](/zh-tw/2026/03/21/ai-tools/official-docs/skills/)
- 下一篇：[精讀官方文件：Subagents（子代理）](/zh-tw/2026/03/19/ai-tools/official-docs/sub-agents/)

---

*本文精讀自 [Hooks 參考 - Claude Code Docs](https://code.claude.com/docs/zh-TW/hooks)*

*最後更新：2026-04-08*
