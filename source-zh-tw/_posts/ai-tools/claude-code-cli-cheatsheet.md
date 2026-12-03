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
# 1. 随便聊聊，探索代码
claude

# 2. 带着问题启动，直奔主题
claude "分析这个项目的认证模块"

# 3. 接着上次聊
claude -c

# 4. 恢复特定会话（需要之前用 -n 命名过）
claude -r "auth-refactor" "继续完成认证模块"

# 5. 快速提问就走
claude -p "这个函数干嘛的"
```

> **習慣建議**：幫重要的工作階段命名（`-n`），方便後續用 `-r` 還原。例如 `claude -n "auth-refactor"`。

---

## 二、控制思考深度與模型選擇

不同任務需要不同的「腦力投入」，簡單問題用較快的模型省 token，複雜決策用較強的模型保品質。

```bash
# 简单查询，快速响应
claude -p --effort low "这个变量名合理吗"

# 日常开发（默认级别）
claude --effort medium

# 复杂重构，深度思考
claude --effort high "重构认证模块，确保向后兼容"

# 最强推理，用 Opus 开满
claude --model opus --effort max "分析这个微服务的拆分方案"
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
# 预授权只读操作，日常开发基本不弹窗
claude --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" "Glob" "Grep"

# 只读审查模式，禁止编辑文件
claude --disallowedTools "Edit" "Write" "Bash(npm publish *)"

# Plan 模式 —— 只看不动，先出方案
claude --permission-mode plan

# 全自动（仅限 Docker/CI 等受控环境！）
claude --permission-mode bypassPermissions -p "批量重命名文件"
```

> **安全提醒**：`bypassPermissions` 會略過所有安全確認，僅限於沙箱環境使用。

---

## 四、腳本整合：嵌入工具鏈

在 shell 腳本、Makefile、npm scripts 中呼叫 Claude，核心在於使用 `-p` 進行非互動式輸出。

```bash
# 管道输入 + JSON 输出，方便 jq 解析
cat error.log | claude -p "分析根因" --output-format json | jq '.result'

# 限制轮次和预算，防止跑飞
claude -p --max-turns 3 --max-budget-usd 1.00 "review 这段代码"

# 结构化输出，用 JSON Schema 约束格式
claude -p --json-schema '{
  "type": "object",
  "properties": {
    "score": {"type": "number"},
    "issues": {"type": "array", "items": {"type": "string"}}
  },
  "required": ["score", "issues"]
}' "给代码质量打分"

# bare 模式 —— 跳过 hooks/plugins/MCP，启动更快
claude --bare -p "生成 commit message"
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
# CI 专用命令模板（直接抄）
claude -p \
  --output-format json \
  --max-turns 5 \
  --max-budget-usd 5.00 \
  --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" \
  --fallback-model sonnet \
  "检查代码质量，输出 JSON 报告"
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
# 确认登录状态（退出码 0 = 已登录）
claude auth status

# 健康检查
claude doctor

# CI 环境注入 MCP 配置（严格模式，只加载指定配置）
claude -p --mcp-config ./ci-mcp.json --strict-mcp-config "query"
```

---

## 六、並行開發：Worktree

同時處理多項任務（功能開發 + 緊急修復）時，需要互不干擾的隔離環境。

```bash
# 开一个隔离 worktree 做新功能
claude --worktree feature-auth

# 另开一个修 bug
claude --worktree hotfix-123

# 不指定名称，自动生成
claude --worktree

# 加额外目录上下文（比如共享库）
claude --worktree feature-auth --add-dir ../shared-libs
```

> **注意**：worktree 是獨立目錄，專案相依套件需要重新安裝。

---

## 七、自訂行為：系統提示詞與 MCP

讓 Claude 依照特定風格運作，或是連接外部工具。

```bash
# 追加编码规范（推荐，保留内置能力）
claude --append-system-prompt "Always use TypeScript strict mode"

# 从文件加载团队规范
claude --append-system-prompt-file ./team-conventions.md

# 指定 MCP 配置文件
claude --mcp-config ./mcp-servers.json

# 严格模式：只用指定的 MCP，忽略其他配置
claude --mcp-config ./mcp.json --strict-mcp-config "query"

# 加载本地插件测试
claude --plugin-dir ./my-plugin
```

> **附加 vs 取代**：`--append-system-prompt` 會保留 Claude Code 內建能力，建議優先使用。`--system-prompt` 會取代整個系統提示詞，請謹慎使用。

---

## 八、除錯與問題排查

指令無效、輸出異常，或是需要檢視內部細節時使用。

```bash
# 看完整思考过程
claude --verbose

# 调试模式，看底层 API 通信（可按类别过滤）
claude --debug -p "test"
claude --debug "api,hooks" -p "test"

# 调试日志写入文件
claude --debug-file ./claude-debug.log -p "test"

# 健康检查（检查自动更新、MCP 服务器等）
claude doctor

# 查看认证状态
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
