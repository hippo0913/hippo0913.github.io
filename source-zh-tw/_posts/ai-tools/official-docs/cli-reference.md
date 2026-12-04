---
title: 精讀官方文件：CLI 參考
date: 2026-03-04 23:00:00
updated: 2026-04-09 01:00:00
tags:
  - Claude Code
  - Skills 與 Plugins
categories: [AI 工具系列]
series: claude-code
series_index: 25
description: Claude Code 命令列工具完整參考，涵蓋所有指令、40+ 參數旗標的用法，以及 CI/CD 整合、列印模式、工具權限控制的實戰經驗。
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/zh-TW/cli-reference
---

> 💬 hippo：這是 Claude Code 官方文件精讀系列的其中一篇。

---

## 一、這個功能是什麼

CLI（Command Line Interface，命令列介面）是 Claude Code 的核心入口。無論是啟動對話、執行單次查詢、整合進 CI/CD 腳本，還是管理帳號驗證，全都靠它完成。

簡單來說：CLI 參考就是 Claude Code 的「指令字典」。按下 `claude` 進入聊天靠它，在腳本裡透過 `claude -p "query"` 呼叫也是它，用 `claude auth login` 登入帳號同樣是它。這篇精讀把官方文件裡的 16 個指令與 40+ 個參數旗標梳理清楚，協助你快速找到需要的指令。

<!-- more -->

---

## 二、官方教學精讀

### 2.1 核心指令一覽

官方提供 16 個指令，涵蓋工作階段管理、驗證、外掛、遠端控制等情境：

| 指令 | 說明 | 範例 |
| --- | --- | --- |
| `claude` | 啟動互動式工作階段 | `claude` |
| `claude "query"` | 附帶初始提示詞啟動互動式工作階段 | `claude "explain this project"` |
| `claude -p "query"` | 非互動式查詢，執行完成後立即結束 | `claude -p "explain this function"` |
| `cat file \| claude -p "query"` | 管線輸入，處理檔案內容 | `cat logs.txt \| claude -p "explain"` |
| `claude -c` | 繼續目前目錄最近一次的對話 | `claude -c` |
| `claude -c -p "query"` | 透過 SDK 方式繼續對話 | `claude -c -p "Check for type errors"` |
| `claude -r "<session>" "query"` | 依 ID 或名稱還原工作階段 | `claude -r "auth-refactor" "Finish this PR"` |
| `claude update` | 更新至最新版本 | `claude update` |
| `claude auth login` | 登入帳號。`--email` 預填電子郵件，`--sso` 強制 SSO 驗證，`--console` 透過 Anthropic Console 按 API 用量計費 | `claude auth login --console` |
| `claude auth logout` | 登出帳號 | `claude auth logout` |
| `claude auth status` | 顯示驗證狀態（JSON），已登入結束代碼為 0，未登入為 1 | `claude auth status` |
| `claude agents` | 列出已設定的 subagents（子代理） | `claude agents` |
| `claude auto-mode defaults` | 列印內建 auto mode 分類器規則（JSON）。使用 `claude auto-mode config` 可檢視套用 settings 後的有效設定 | `claude auto-mode defaults > rules.json` |
| `claude mcp` | 設定 MCP 伺服器 | 詳見 MCP 文件 |
| `claude plugin` | 管理外掛（別名 `plugins`） | `claude plugin install xxx@marketplace` |
| `claude remote-control` | 啟動遠端控制伺服器，從 claude.ai 進行控制 | `claude remote-control --name "My Project"` |

**最常用的五種啟動方式：**

```bash
# 1. 直接互動
claude

# 2. 帶問題啟動，直奔主題
claude "幫我分析專案架構"

# 3. 非互動式，腳本用
claude -p "列出所有 TypeScript 檔案"

# 4. 繼續上次對話
claude -c

# 5. 按名稱恢復特定工作階段
claude -r "auth-refactor" "繼續完成認證模組"
```

### 2.2 列印模式（Print Mode）

`-p` / `--print` 透過 SDK 執行查詢後即結束，是非互動模式的核心旗標，特別適合腳本與 CI/CD：

```bash
# 純文字輸出
claude -p "解釋這個函式"

# JSON 輸出，方便 jq 解析
claude -p "分析程式碼結構" --output-format json

# 串流 JSON，適合即時處理
claude -p "產生程式碼" --output-format stream-json

# 限制輪次防止失控
claude -p --max-turns 5 "重構這個模組"

# 設定預算上限（美元）
claude -p --max-budget-usd 2.00 "review this code"
```

**輸出格式比較：**

| 格式 | 用途 | 特點 |
| --- | --- | --- |
| `text` | 終端機直接顯示 | 易於閱讀 |
| `json` | 程式解析 | 結構化輸出，可用 jq 擷取欄位 |
| `stream-json` | 即時串流處理 | 邊產生邊處理，適合長篇輸出 |
| `--json-schema` | 依 JSON Schema 約束輸出 | 確保輸出格式嚴格符合 schema（僅限 print mode） |

### 2.3 系統提示詞旗標

四個旗標用來控制 Claude 的系統提示詞，分為「替換」與「附加」兩大類：

| 旗標 | 行為 |
| --- | --- |
| `--system-prompt` | 替換整個預設系統提示詞 |
| `--system-prompt-file` | 從檔案載入，替換預設系統提示詞 |
| `--append-system-prompt` | 附加至預設系統提示詞尾端 |
| `--append-system-prompt-file` | 從檔案載入附加內容 |

**關鍵規則：** 這四個旗標在互動式與非互動模式下皆可使用。`--system-prompt` 與 `--system-prompt-file` 互斥；附加旗標則可與替換旗標組合使用。大多數情境採用附加即可——它能完整保留 Claude Code 的內建能力；只有在需要完全掌控系統提示詞時才使用替換。

```bash
# 附加自訂規則（推薦）
claude --append-system-prompt "Always use TypeScript strict mode"

# 從檔案載入額外規則
claude --append-system-prompt-file ./coding-style.txt

# 完全取代（慎用，會遺失內建功能）
claude --system-prompt "You are a Python expert"
```

### 2.4 工具權限控制

透過 `--allowedTools` 與 `--disallowedTools` 精細控管 Claude 能夠使用的工具：

```bash
# 預先授權 git 操作，免確認
claude --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read"

# 禁止編輯檔案（唯讀審查情境）
claude --disallowedTools "Edit" "Write"
```

工具名稱支援模式比對：`"Bash(git log *)"` 會比對所有以 `git log` 開頭的指令。

**與 `--tools` 的差異：**

| 旗標 | 效果 |
| --- | --- |
| `--allowedTools` | 預先授權工具，不跳出確認提示，但其他工具依然可用 |
| `--disallowedTools` | 從模型上下文中移除工具，完全不可使用 |
| `--tools` | 限制可用工具範圍，`""` 停用全部，`"default"` 啟用全部 |

### 2.5 新增實用旗標

官方近期新增了一批相當實用的旗標，值得重點關注：

| 旗標 | 說明 | 典型情境 |
| --- | --- | --- |
| `--from-pr <PR>` | 還原關聯至指定 GitHub PR 的工作階段 | PR review 時還原上下文 |
| `--worktree`, `-w` | 在隔離的 git worktree 中啟動 | 並行開發，不汙染主分支 |
| `--fallback-model` | 預設模型過載時自動降級 | CI 中避免單點故障 |
| `--init` | 執行初始化 hooks 後進入互動模式 | 專案首次設定 |
| `--init-only` | 僅執行初始化 hooks 後結束 | CI 前置準備階段 |
| `--maintenance` | 執行維護 hooks 後結束 | 定期清理任務 |
| `--session-id` | 指定工作階段 UUID | 精確控制工作階段追蹤 |
| `--mcp-config` | 從 JSON 檔案載入 MCP 組態 | 在 CI 中注入 MCP 伺服器 |
| `--strict-mcp-config` | 僅使用 `--mcp-config` 指定的 MCP，忽略其他設定 | 安全隔離環境 |
| `--enable-auto-mode` | 解鎖 auto mode（需 Team 方案） | 自動執行複雜任務 |
| `--teammate-mode` | 設定 agent team 顯示方式 | 多 agent 協作 |
| `--plugin-dir` | 從指定目錄載入外掛 | 測試本機開發中的外掛 |
| `--permission-prompt-tool` | 指定 MCP 工具處理權限提示 | 非互動模式的權限管理 |
| `--no-session-persistence` | 停用工作階段持久化 | 敏感情境不留痕跡 |
| `--bare` | 最小模式：略過 hooks、skills、plugins、MCP、auto memory 與 CLAUDE.md，僅保留 Bash／檔案讀取／檔案寫入工具，並設定 `CLAUDE_CODE_SIMPLE` 環境變數 | 快速腳本呼叫 |
| `--effort` | 設定思考投入等級：low/medium/high/max | 控制思考深度 |
| `--model` | 指定模型，支援別名（`sonnet`/`opus`）或完整名稱 | 切換模型 |
| `--agent` | 指定執行的 agent（覆寫 settings 中的 agent 設定） | 自訂 agent |
| `--agents` | 透過 JSON 動態定義子代理 | 臨時建立 subagent |
| `--remote` | 在 claude.ai 上建立遠端 Web 工作階段 | 遠端協作 |
| `--teleport` | 將 claude.ai 的 Web 工作階段還原至本機終端機 | 遠端接續開發 |
| `--fork-session` | 還原工作階段時建立新的工作階段 ID（搭配 `--resume`/`--continue`） | 分叉工作階段 |
| `--debug` | 啟用除錯模式，支援分類過濾（如 `"api,mcp"`） | 問題排查 |
| `--debug-file <path>` | 將除錯日誌寫入指定檔案 | 日誌收集 |
| `--chrome` / `--no-chrome` | 啟用／停用 Chrome 瀏覽器整合 | Web 自動化 |
| `--json-schema` | 指定 JSON Schema 約束輸出格式（僅限 print mode） | 結構化輸出 |
| `--tmux` | 為 worktree 建立 tmux 工作階段（須搭配 `--worktree`） | 並行開發 |
| `--settings` | 載入額外的 settings JSON 檔案或字串 | 臨時組態 |
| `--setting-sources` | 指定載入的 settings 來源（user/project/local） | 設定隔離 |
| `--input-format` | 指定輸入格式（text/stream-json），僅限 print mode | 程式整合 |
| `--include-hook-events` | 在串流輸出中包含 hook 生命週期事件 | Hook 除錯 |
| `--disable-slash-commands` | 停用所有技能與斜線指令 | 最小化環境 |
| `--permission-mode` | 指定權限模式啟動（default/acceptEdits/plan/auto/dontAsk/bypassPermissions） | 精細權限控管 |
| `--allow-dangerously-skip-permissions` | 將 bypassPermissions 加入 Shift+Tab 循環但不預設啟用 | 安全降級 |
| `--betas` | 指定 API 請求的 beta headers（僅限 API key 使用者） | 實驗性功能 |
| `--channels` | 指定監聽的 MCP 通道通知（研究預覽） | 外掛通知 |
| `--ide` | 啟動時自動連線至 IDE | IDE 整合 |

**worktree 隔離開發範例：**

```bash
# 在隔離的 worktree 中啟動，不影響目前工作區
claude -w feature-auth

# worktree 位於 <repo>/.claude/worktrees/feature-auth
```

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我在實際使用過程中踩過的坑：

### 3.1 CI/CD 中的三個坑

在 GitHub Actions 裡整合 Claude Code 時，我遇過三個常見地雷：

**坑一：互動模式卡住。** 在腳本裡直接呼叫 `claude "query"` 會進入互動模式，CI 等不到回傳結果，最後逾時失敗。

**坑二：權限確認卡死。** 每次執行都跳出權限確認，CI 環境裡沒人能點確認，流程直接卡死。

**坑三：輸出難以解析。** 預設輸出是人類可讀的純文字，腳本用 `grep` 去解析既脆弱又容易失效。

### 3.2 我的 CI 友善指令範本

針對上述問題，我整理出一套 CI 專用範本：

```bash
# CI/CD 專用範本
claude -p \
  --output-format json \
  --max-turns 3 \
  --max-budget-usd 5.00 \
  --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" \
  "檢查程式碼品質，輸出 JSON 報告"
```

逐行說明：
- `-p`：非互動模式，執行完成即結束，不會卡住
- `--output-format json`：輸出 JSON，方便搭配 `jq` 解析
- `--max-turns 3`：最多執行 3 輪，避免 AI 越跑越偏浪費 token
- `--max-budget-usd 5.00`：預算上限 5 美元，作為最後防線
- `--allowedTools`：預先授權唯讀操作，略過確認視窗

**更嚴格的隔離情境建議改用 bare mode：**

```bash
# bare mode：跳過 hooks、skills、plugins、MCP、auto memory、CLAUDE.md，只保留 Bash/檔案讀取/檔案寫入
claude --bare -p --max-turns 1 "產生 commit message"
```

### 3.3 auth status 在腳本中的妙用

`claude auth status` 的結束代碼非常適合拿來做前置檢查：

```bash
#!/bin/bash
# CI 腳本開頭檢查登入狀態
if ! claude auth status --text; then
  echo "ERROR: 尚未登入 Claude Code，請設定 API Key"
  exit 1
fi

# 登入正常，繼續執行
claude -p "review this PR" --output-format json
```

### 3.4 我的建議

1. **`--dangerously-skip-permissions` 只在 Docker／CI 中使用。** 本機開發千萬別加，誤刪檔案救不回來。若只是想減少確認提示，用 `--allowedTools` 預先授權更安全
2. **用 `--bare` 加速腳本呼叫。** 自動化情境不需要 hooks、plugins、MCP，`--bare` 可略過這些載入流程，啟動更快
3. **`--verbose` 是除錯神器。** 開發階段加上它，即可檢視完整的思考過程與工具呼叫細節
4. **用 `-n` 命名工作階段。** 養成命名習慣，例如 `claude -n "feature-auth-work"`，之後就能用 `claude -r "feature-auth-work"` 快速還原

---

## 四、常見問題

**Q: `claude -c` 和 `claude --continue` 有什麼差別？**
A: 沒有差別，`-c` 是 `--continue` 的簡寫，兩者都是載入目前目錄最近一次的對話。

**Q: 在腳本裡要如何取得結構化輸出？**
A: 使用 `--output-format json` 搭配 `jq`：

```bash
claude -p "分析程式碼" --output-format json | jq '.result'
```

**Q: `--dangerously-skip-permissions` 和 `--allowedTools` 該選哪一個？**
A: 優先選擇 `--allowedTools`。它僅預先授權你指定的工具，其餘操作仍需確認。`--dangerously-skip-permissions` 會略過所有權限檢查，僅建議在完全隔離的環境（Docker 容器、CI runner）中使用。

**Q: 如何在 CI 中注入 MCP 組態？**
A: 使用 `--mcp-config` 指定 JSON 檔案，並搭配 `--strict-mcp-config` 忽略其他 MCP 組態：

```bash
claude -p --mcp-config ./ci-mcp.json --strict-mcp-config "query"
```

**Q: 模型過載導致 CI 失敗怎麼辦？**
A: 使用 `--fallback-model` 指定降級備援模型：

```bash
claude -p --fallback-model sonnet "review this code"
```

**Q: `--effort` 旗標有什麼限制？**
A: `max` 等級僅限 Opus 4.6 模型使用。此旗標僅於目前工作階段生效，不會持久化。

**Q: `--enable-auto-mode` 需要什麼前置條件？**
A: 需要 Team、Enterprise 或 API 方案，且必須使用 Claude Sonnet 4.6 或 Opus 4.6 模型。

**Q: `--remote` 和 `--teleport` 是什麼？**
A: `--remote` 會在 claude.ai 上建立一個遠端 Web 工作階段，適合遠端協作。`--teleport` 則恰好相反——將 claude.ai 上的 Web 工作階段拉回本機終端機繼續操作。

**Q: 如何取得結構化的 JSON 輸出？**
A: 使用 `--json-schema` 指定 JSON Schema，確保輸出嚴格符合格式要求（僅限 print mode）：

```bash
claude -p --json-schema '{"type":"object","properties":{"summary":{"type":"string"}}}' "總結這段程式碼"
```

---

## 五、小結

CLI 是 Claude Code 的萬能入口。熟悉核心指令與旗標後，你可以：
- 高效管理工作階段（`-c` 繼續、`-r` 還原、`-n` 命名、`--fork-session` 分叉）
- 整合自動化腳本（`-p` 列印模式、`--bare` 最小模式、`--output-format json`、`--json-schema` 結構化輸出）
- 精細控管權限（`--allowedTools` 預先授權、`--disallowedTools` 停用、`--permission-mode` 權限模式）
- 在 CI 中穩定運作（`--max-turns` 限制輪次、`--max-budget-usd` 限制預算、`--fallback-model` 自動降級、`--model` 指定模型）
- 隔離開發（`-w` worktree、`--tmux` tmux 工作階段、`--strict-mcp-config`）
- 遠端協作（`--remote` 遠端工作階段、`--teleport` 接續本機、`--remote-control` 遠端控制）

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：疑難排解](/zh-tw/2026/03/05/ai-tools/official-docs/troubleshooting/)
- 下一篇：[精讀官方文件：擴充 Claude Code](/zh-tw/2026/03/03/ai-tools/official-docs/features-overview/)

---

*本文精讀自 [CLI 參考 - Claude Code Docs](https://code.claude.com/docs/zh-TW/cli-reference)*

*最後更新：2026-04-09*
