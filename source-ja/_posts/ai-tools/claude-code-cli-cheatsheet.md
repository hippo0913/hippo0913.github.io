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
# 1. 気軽にチャットしながらコードを探索する
claude

# 2. 質問を持って起動し、本題に直行する
claude "このプロジェクトの認証モジュールを分析して"

# 3. 前回のセッションの続きから再開する
claude -c

# 4. 特定のセッションを復元する（事前に -n で命名しておく必要あり）
claude -r "auth-refactor" "認証モジュールの実装を続けて"

# 5. クイック質問してすぐ終了する
claude -p "この関数は何をしているの"
```

> **運用のおすすめ**：重要なセッションには `-n` で名前を付けておくと、あとから `-r` で簡単に復元できます。例：`claude -n "auth-refactor"`。

---

## 2. 思考の深さとモデルの選択

タスクの難易度に応じて適切な推論レベルを使い分けることが重要です。単純な質問には軽量設定でトークンを節約し、複雑な意思決定には強力なモデルと深い推論で品質を確保します。

```bash
# 単純な問い合わせ、高速レスポンス
claude -p --effort low "この変数名は適切？"

# 日常開発（デフォルトレベル）
claude --effort medium

# 複雑なリファクタリング、深い思考
claude --effort high "後方互換性を保ちつつ認証モジュールをリファクタリングして"

# 最強の推論、Opus を最大設定で使う
claude --model opus --effort max "このマイクロサービスの分割案を分析して"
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
# 読み取り専用操作を事前許可し、日常開発の確認ポップアップをほぼ無くす
claude --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" "Glob" "Grep"

# 読み取り専用レビューモード、ファイル編集を禁止
claude --disallowedTools "Edit" "Write" "Bash(npm publish *)"

# Plan モード —— 閲覧のみ・変更なしで先に計画を作成
claude --permission-mode plan

# 全自動（Docker/CI など制御された環境限定！）
claude --permission-mode bypassPermissions -p "ファイル名を一括リネームして"
```

> **セキュリティ上の注意**：`bypassPermissions` はすべての安全確認をスキップするため、必ずサンドボックス環境内のみで使用してください。

---

## 4. スクリプト連携：ツールチェーンへの組み込み

シェルスクリプトや Makefile、npm scripts から Claude を呼び出す際の基本は、`-p` を使って非対話形式で出力を取得することです。

```bash
# パイプ入力 + JSON 出力、jq でのパースに便利
cat error.log | claude -p "根本原因を分析して" --output-format json | jq '.result'

# ターン数と予算を制限し、暴走を防止
claude -p --max-turns 3 --max-budget-usd 1.00 "このコードをレビューして"

# 構造化出力、JSON Schema でフォーマットを制約
claude -p --json-schema '{
  "type": "object",
  "properties": {
    "score": {"type": "number"},
    "issues": {"type": "array", "items": {"type": "string"}}
  },
  "required": ["score", "issues"]
}' "コード品質を採点して"

# bare モード —— hooks/plugins/MCP をスキップして高速起動
claude --bare -p "commit message を生成して"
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
# CI 専用コマンドテンプレート（そのまま利用可能）
claude -p \
  --output-format json \
  --max-turns 5 \
  --max-budget-usd 5.00 \
  --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" \
  --fallback-model sonnet \
  "コード品質をチェックし、JSON レポートを出力して"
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
# ログイン状態を確認（終了コード 0 = ログイン済み）
claude auth status

# ヘルスチェック
claude doctor

# CI 環境に MCP 設定を注入（厳格モード、指定した設定のみロード）
claude -p --mcp-config ./ci-mcp.json --strict-mcp-config "query"
```

---

## 6. 並列開発：Worktree

機能開発と緊急バグ修正など複数のタスクを同時並行で進めるには、互いに干渉しない分離環境が必要です。

```bash
# 隔離された worktree を開いて新機能を開発
claude --worktree feature-auth

# 別の worktree を開いてバグ修正
claude --worktree hotfix-123

# 名前を指定せず自動生成
claude --worktree

# 追加のディレクトリコンテキストを付与（共有ライブラリなど）
claude --worktree feature-auth --add-dir ../shared-libs
```

> **注意**：worktree は独立したディレクトリとして作成されるため、プロジェクトの依存パッケージは再インストールが必要です。

---

## 7. 動作のカスタマイズ：システムプロンプトと MCP

Claude を特定のコーディング規約に沿って動かしたり、外部ツールと連携させたりするためのオプションです。

```bash
# コーディング規約を追記（推奨、組み込み能力を維持）
claude --append-system-prompt "Always use TypeScript strict mode"

# ファイルからチーム規約をロード
claude --append-system-prompt-file ./team-conventions.md

# MCP 設定ファイルを指定
claude --mcp-config ./mcp-servers.json

# 厳格モード：指定した MCP のみ使用し、他の設定を無視
claude --mcp-config ./mcp.json --strict-mcp-config "query"

# ローカルプラグインをロードしてテスト
claude --plugin-dir ./my-plugin
```

> **追記と置換の違い**：`--append-system-prompt` は Claude Code の組み込み機能を維持できるため推奨されます。一方、`--system-prompt` はシステムプロンプト全体を置き換えるため、慎重に使用してください。

---

## 8. デバッグとトラブルシューティング

コマンドが動かない、出力がおかしい、内部の動作詳細を追いたいといったときに使うコマンド群です。

```bash
# 思考プロセスの全文を表示
claude --verbose

# デバッグモードで低レイヤーの API 通信を確認（カテゴリでフィルタ可能）
claude --debug -p "test"
claude --debug "api,hooks" -p "test"

# デバッグログをファイルに書き出す
claude --debug-file ./claude-debug.log -p "test"

# ヘルスチェック（自動更新、MCP サーバーなどを確認）
claude doctor

# 認証状態を確認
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
