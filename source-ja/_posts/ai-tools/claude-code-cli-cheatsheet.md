---
title: "Claude Code CLI 実践チートシート"
date: 2026-04-03 15:33:45
updated: 2026-04-03 15:33:45
tags:
  - Claude Code
  - ワークフローと入門
categories:
  - AI ツールシリーズ
series: claude-code
series_index: 29
description: "8 つのシーン別に整理した Claude Code CLI コマンドのクイックリファレンスです。日常開発、スクリプト自動化、CI/CD 連携ですぐに使えるコマンドをまとめています（2.1.91 準拠）。"
cover: /img/covers/claude-core.webp
---

> 💬 hippo：本記事はシーン別に整理した CLI コマンドのチートシートです。具体的な用途に応じて該当セクションを開き、そのままコマンドをコピーして使えます。各オプションの仕組みを体系的に理解したい場合は、[公式ドキュメント精読：CLI リファレンス](/ja/2026/03/04/ai-tools/official-docs/cli-reference/) をご覧ください。Claude Code **2.1.91** をもとに整理しています。

---

<!-- more -->

## 1. 日常開発：5 つの起動方法

ターミナルで開発を始めるときは、目的に応じて起動方法を使い分けます。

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

> **運用のおすすめ**：重要なセッションには `-n` で名前を付けておくと、あとから `-r` で簡単に復元できます。例：`claude -n "auth-refactor"`。

---

## 2. 思考の深さとモデルの選択

タスクの難易度に応じて適切な推論レベルを使い分けることが重要です。単純な質問には軽量設定でトークンを節約し、複雑な意思決定には強力なモデルと深い推論で品質を確保します。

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

| effort レベル | 適用シーン | 説明 |
|------------|---------|------|
| `low` | クイック質問、命名の相談 | 高速でトークンを節約 |
| `medium` | 日常開発 | デフォルト値 |
| `high` | リファクタリング、アーキテクチャ設計 | 深い思考 |
| `max` | 重要な意思決定 | Opus モデルのみ対応 |

---

## 3. 権限管理：確認プロンプトを減らす

ローカル開発中に何度も権限確認で手を止められていませんか？シーンに合わせてポリシーを選びましょう。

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

> **セキュリティ上の注意**：`bypassPermissions` はすべての安全確認をスキップするため、必ずサンドボックス環境内のみで使用してください。

---

## 4. スクリプト連携：ツールチェーンへの組み込み

シェルスクリプトや Makefile、npm scripts から Claude を呼び出す際の基本は、`-p` を使って非対話形式で出力を取得することです。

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

| 出力フォーマット | 用途 | 説明 |
|---------|------|------|
| `text` | ターミナル表示 | デフォルト。人間が読みやすい形式 |
| `json` | プログラムでのパース | 構造化された完全な結果。`jq` で抽出可能 |
| `stream-json` | リアルタイムストリーミング | 生成しながら逐次処理でき、長い出力に最適 |

---

## 5. CI/CD：そのまま使えるコマンドテンプレート

GitHub Actions や GitLab CI で Claude を実行する際の要点は、完全非対話であること、安全策（上限・フォールバック）を備えること、そしてリトライ可能であることです。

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

各オプションの解説：
- `-p`：非対話モードで実行し、完了後に終了します
- `--output-format json`：構造化 JSON で出力し、CI 上でパースしやすくします
- `--max-turns 5`：ツール呼び出しを最大 5 ターンに制限し、無限ループを防ぎます
- `--max-budget-usd 5.00`：コスト上限を 5 ドルに設定し、予期せぬ消費を防ぎます
- `--allowedTools`：読み取り専用ツールを事前許可し、確認プロンプトを抑止します
- `--fallback-model sonnet`：Opus が過負荷のときに自動で Sonnet へフォールバックします

**事前チェック**：

```bash
# 确认登录状态（退出码 0 = 已登录）
claude auth status

# 健康检查
claude doctor

# CI 环境注入 MCP 配置（严格模式，只加载指定配置）
claude -p --mcp-config ./ci-mcp.json --strict-mcp-config "query"
```

---

## 6. 並列開発：Worktree

機能開発と緊急バグ修正など複数のタスクを同時並行で進めるには、互いに干渉しない分離環境が必要です。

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

> **注意**：worktree は独立したディレクトリとして作成されるため、プロジェクトの依存パッケージは再インストールが必要です。

---

## 7. 動作のカスタマイズ：システムプロンプトと MCP

Claude を特定のコーディング規約に沿って動かしたり、外部ツールと連携させたりするためのオプションです。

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

> **追記と置換の違い**：`--append-system-prompt` は Claude Code の組み込み機能を維持できるため推奨されます。一方、`--system-prompt` はシステムプロンプト全体を置き換えるため、慎重に使用してください。

---

## 8. デバッグとトラブルシューティング

コマンドが動かない、出力がおかしい、内部の動作詳細を追いたいといったときに使うコマンド群です。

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

| コマンド / フラグ | 確認できる内容 |
|------|--------|
| `--verbose` | Claude の思考プロセスとツール呼び出しの全容 |
| `--debug` | 低レベルの API リクエスト・レスポンス、Hooks の発火状況 |
| `claude doctor` | 自動アップデーターや MCP サーバーのヘルス状態 |
| `claude auth status` | ログイン状態と認証方式 |

---

## まとめ

全シーンを 1 枚の表で振り返ります。

| シーン | 主要コマンド / フラグ |
|------|---------|
| 日常開発 | `claude` / `claude -c` / `claude -p` |
| 思考の深さ制御 | `--effort` / `--model` |
| 権限管理 | `--allowedTools` / `--permission-mode` |
| スクリプト連携 | `-p` + `--output-format json` |
| CI/CD | テンプレートコマンド + `--fallback-model` |
| 並列開発 | `--worktree` |
| 動作カスタマイズ | `--append-system-prompt` / `--mcp-config` |
| デバッグ・障害対応 | `--verbose` / `--debug` / `claude doctor` |

各オプションの仕組みと完全な一覧については、[公式ドキュメント精読：CLI リファレンス](/ja/2026/03/04/ai-tools/official-docs/cli-reference/) を参照してください。

---

*Claude Code 2.1.91 をもとに整理しています。*

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：Scheduled Tasks - スケジュールに従ってプロンプトを実行する](/ja/2026/03/27/ai-tools/official-docs/scheduled-tasks/)
- 次の記事：[Claude Code Hooks 実践：タスク完了時の自動通知](/ja/2026/03/25/ai-tools/claude-code-hooks-practice/)
