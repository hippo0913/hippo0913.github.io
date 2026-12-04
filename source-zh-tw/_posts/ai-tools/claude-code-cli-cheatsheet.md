---
title: Claude Code CLI 實戰速查手冊
date: 2026-04-03 15:33:45
updated: 2026-04-03 15:33:45
tags:
  - Claude Code
  - 工作流與入門
categories:
  - AI 工具系列
series: claude-code
series_index: 29
description: 依 8 大情境整理的 Claude Code CLI 指令速查，日常開發、腳本自動化、CI/CD 整合都能直接複製套用。基於 2.1.91 版本。
cover: /img/covers/claude-core.webp
---

> 💬 hippo：這篇是依情境整理的 CLI 指令速查手冊。遇到具體需求，直接翻到對應情境複製指令即可。想有系統地了解每個參數的原理，請參考 [精讀官方文件：CLI 參考](/zh-tw/2026/03/04/ai-tools/official-docs/cli-reference/)。基於 Claude Code **2.1.91** 版本整理。

---

<!-- more -->

## 一、日常開發：五種啟動方式

開啟終端機寫程式碼時，依需求選擇合適的啟動方式：

```bash
# 1. 隨便聊聊，探索程式碼
claude

# 2. 帶著問題啟動，直奔主題
claude "分析這個專案的認證模組"

# 3. 接著上次聊
claude -c

# 4. 恢復特定會話（需要之前用 -n 命名過）
claude -r "auth-refactor" "繼續完成認證模組"

# 5. 快速提問就走
claude -p "這個函式在做什麼"
```

> **習慣建議**：幫重要的工作階段命名（`-n`），方便後續用 `-r` 還原。例如 `claude -n "auth-refactor"`。

---

## 二、控制思考深度與模型選擇

不同任務需要不同的「腦力投入」，簡單問題用較快的模型省 token，複雜決策用較強的模型保品質。

```bash
# 簡單查詢，快速回應
claude -p --effort low "這個變數名稱合理嗎"

# 日常開發（預設層級）
claude --effort medium

# 複雜重構，深度思考
claude --effort high "重構認證模組，確保向下相容"

# 最強推理，用 Opus 開滿
claude --model opus --effort max "分析這個微服務的拆分方案"
```

| effort 層級 | 適用情境 | 說明 |
|------------|---------|------|
| `low` | 快速問答、命名建議 | 快速且省 token |
| `medium` | 日常開發 | 預設值 |
| `high` | 重構、架構設計 | 深度思考 |
| `max` | 關鍵決策 | 僅 Opus 模型支援 |

---

## 三、權限控制：減少確認提示

本機開發時一直被權限確認提示打斷？依情境挑選對應策略。

```bash
# 預授權唯讀操作，日常開發基本不彈窗
claude --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" "Glob" "Grep"

# 唯讀審查模式，禁止編輯檔案
claude --disallowedTools "Edit" "Write" "Bash(npm publish *)"

# Plan 模式 —— 只看不改，先出方案
claude --permission-mode plan

# 全自動（僅限 Docker/CI 等受控環境！）
claude --permission-mode bypassPermissions -p "批次重新命名檔案"
```

> **安全提醒**：`bypassPermissions` 會略過所有安全確認，僅限於沙箱環境使用。

---

## 四、腳本整合：嵌入工具鏈

在 shell 腳本、Makefile、npm scripts 中呼叫 Claude，核心在於使用 `-p` 進行非互動式輸出。

```bash
# 管線輸入 + JSON 輸出，方便 jq 解析
cat error.log | claude -p "分析根因" --output-format json | jq '.result'

# 限制輪次與預算，防止失控
claude -p --max-turns 3 --max-budget-usd 1.00 "review 這段程式碼"

# 結構化輸出，用 JSON Schema 約束格式
claude -p --json-schema '{
  "type": "object",
  "properties": {
    "score": {"type": "number"},
    "issues": {"type": "array", "items": {"type": "string"}}
  },
  "required": ["score", "issues"]
}' "為程式碼品質打分"

# bare 模式 —— 跳過 hooks/plugins/MCP，啟動更快
claude --bare -p "產生 commit message"
```

| 輸出格式 | 用途 | 說明 |
|---------|------|------|
| `text` | 終端機顯示 | 預設，適合人類閱讀 |
| `json` | 程式解析 | 完整結果，可用 jq 擷取欄位 |
| `stream-json` | 即時串流 | 邊產生邊處理，適合長篇輸出 |

---

## 五、CI/CD：完整指令範本

在 GitHub Actions、GitLab CI 中執行 Claude，核心要求是：零互動、有備援機制、可重試。

```bash
# CI 專用指令範本（直接套用）
claude -p \
  --output-format json \
  --max-turns 5 \
  --max-budget-usd 5.00 \
  --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" \
  --fallback-model sonnet \
  "檢查程式碼品質，輸出 JSON 報告"
```

逐行說明：
- `-p`：非互動模式，執行完成後自動結束
- `--output-format json`：結構化輸出，方便 CI 解析
- `--max-turns 5`：最多 5 輪工具呼叫，避免無窮迴圈
- `--max-budget-usd 5.00`：預算上限 5 美元，防止失控耗費
- `--allowedTools`：預先授權唯讀工具，免去確認提示
- `--fallback-model sonnet`：Opus 過載時自動降級至 Sonnet

**前置檢查**：

```bash
# 確認登入狀態（結束碼 0 = 已登入）
claude auth status

# 健康檢查
claude doctor

# CI 環境注入 MCP 設定（嚴格模式，只載入指定設定）
claude -p --mcp-config ./ci-mcp.json --strict-mcp-config "query"
```

---

## 六、並行開發：Worktree

同時處理多項任務（功能開發 + 緊急修復）時，需要互不干擾的隔離環境。

```bash
# 開一個隔離 worktree 做新功能
claude --worktree feature-auth

# 另開一個修 bug
claude --worktree hotfix-123

# 不指定名稱，自動產生
claude --worktree

# 加入額外目錄上下文（例如共享函式庫）
claude --worktree feature-auth --add-dir ../shared-libs
```

> **注意**：worktree 是獨立目錄，專案相依套件需要重新安裝。

---

## 七、自訂行為：系統提示詞與 MCP

讓 Claude 依照特定風格運作，或是連接外部工具。

```bash
# 追加編碼規範（推薦，保留內建能力）
claude --append-system-prompt "Always use TypeScript strict mode"

# 從檔案載入團隊規範
claude --append-system-prompt-file ./team-conventions.md

# 指定 MCP 設定檔
claude --mcp-config ./mcp-servers.json

# 嚴格模式：只用指定的 MCP，忽略其他設定
claude --mcp-config ./mcp.json --strict-mcp-config "query"

# 載入本機外掛測試
claude --plugin-dir ./my-plugin
```

> **附加 vs 取代**：`--append-system-prompt` 會保留 Claude Code 內建能力，建議優先使用。`--system-prompt` 會取代整個系統提示詞，請謹慎使用。

---

## 八、除錯與問題排查

指令無效、輸出異常，或是需要檢視內部細節時使用。

```bash
# 查看完整思考過程
claude --verbose

# 除錯模式，查看底層 API 通訊（可依類別過濾）
claude --debug -p "test"
claude --debug "api,hooks" -p "test"

# 除錯日誌寫入檔案
claude --debug-file ./claude-debug.log -p "test"

# 健康檢查（檢查自動更新、MCP 伺服器等）
claude doctor

# 查看認證狀態
claude auth status
```

| 指令 | 檢視內容 |
|------|--------|
| `--verbose` | Claude 的完整思考與工具呼叫過程 |
| `--debug` | 底層 API 請求/回應、hooks 觸發狀況 |
| `claude doctor` | 自動更新程式、MCP 伺服器健康狀態 |
| `claude auth status` | 登入狀態與驗證方式 |

---

## 小結

一張表速查所有情境：

| 情境 | 核心指令 |
|------|---------|
| 日常開發 | `claude` / `claude -c` / `claude -p` |
| 控制深度 | `--effort` / `--model` |
| 權限控制 | `--allowedTools` / `--permission-mode` |
| 腳本整合 | `-p` + `--output-format json` |
| CI/CD | 範本指令 + `--fallback-model` |
| 並行開發 | `--worktree` |
| 自訂行為 | `--append-system-prompt` / `--mcp-config` |
| 除錯排查 | `--verbose` / `--debug` / `claude doctor` |

參數原理與完整清單，請參閱 [精讀官方文件：CLI 參考](/zh-tw/2026/03/04/ai-tools/official-docs/cli-reference/)。

---

*基於 Claude Code 2.1.91 版本整理。*

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：Scheduled Tasks - 依排程執行提示詞](/zh-tw/2026/03/27/ai-tools/official-docs/scheduled-tasks/)
- 下一篇：[Claude Code Hooks 實戰：任務完成自動通知](/zh-tw/2026/03/25/ai-tools/claude-code-hooks-practice/)
