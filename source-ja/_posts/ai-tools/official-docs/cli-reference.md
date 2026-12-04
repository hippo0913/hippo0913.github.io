---
title: "公式ドキュメント精読：CLI リファレンス"
date: 2026-03-04 23:00:00
updated: 2026-04-09 01:00:00
tags:
  - Claude Code
  - Skills と Plugins
categories: [AI ツールシリーズ]
series: claude-code
series_index: 25
description: "Claude Code コマンドラインツールの完全リファレンスです。全コマンドと 40 以上のフラグの使い方に加え、CI/CD 連携、プリントモード、ツール権限管理の実践ノウハウを解説します。"
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/ja/cli-reference
---

> 💬 hippo：本記事は Claude Code 公式ドキュメント精読シリーズの 1 本です。

---

## 1. この機能とは

CLI（Command Line Interface、コマンドラインインターフェース）は Claude Code の中核となるエントリーポイントです。対話セッションの開始、単発クエリの実行、CI/CD スクリプトへの組み込み、アカウント認証の管理まで、すべて CLI から行います。

端的に言えば、CLI リファレンスは Claude Code の「コマンド辞典」です。`claude` と入力してチャットを始めるのも、`claude -p "query"` でスクリプトから呼び出すのも、`claude auth login` でアカウントにログインするのも、すべて CLI の機能です。本記事では公式ドキュメントに記載されている 16 のコマンドと 40 以上のフラグを体系的に整理し、目的に合うコマンドを素早く見つけられるようにします。

<!-- more -->

---

## 2. 公式チュートリアル精読

### 2.1 コアコマンド一覧

公式では、セッション管理・認証・プラグイン・リモートコントロールなどの用途を網羅する 16 のコマンドが提供されています。

| コマンド | 説明 | 使用例 |
| --- | --- | --- |
| `claude` | 対話型セッションを開始する | `claude` |
| `claude "query"` | 初期プロンプト付きで対話型セッションを開始する | `claude "explain this project"` |
| `claude -p "query"` | 非対話型クエリを実行し、完了後に終了する | `claude -p "explain this function"` |
| `cat file \| claude -p "query"` | パイプ入力でファイル内容を処理する | `cat logs.txt \| claude -p "explain"` |
| `claude -c` | カレントディレクトリの直近の会話を再開する | `claude -c` |
| `claude -c -p "query"` | SDK 経由で非対話的に会話を再開する | `claude -c -p "Check for type errors"` |
| `claude -r "<session>" "query"` | ID または名前を指定してセッションを復元する | `claude -r "auth-refactor" "Finish this PR"` |
| `claude update` | 最新バージョンへ更新する | `claude update` |
| `claude auth login` | アカウントにログインする。`--email` でメールアドレス事前入力、`--sso` で SSO 認証強制、`--console` で Anthropic Console 経由の API 従量課金ログイン | `claude auth login --console` |
| `claude auth logout` | アカウントからログアウトする | `claude auth logout` |
| `claude auth status` | 認証状態を JSON で表示する。ログイン済みなら終了コード 0、未ログインなら 1 | `claude auth status` |
| `claude agents` | 設定済みの Subagent（サブエージェント）一覧を表示する | `claude agents` |
| `claude auto-mode defaults` | 組み込みの auto mode 分類器ルールを JSON で出力する。`claude auto-mode config` で settings 適用後の有効設定を確認可能 | `claude auto-mode defaults > rules.json` |
| `claude mcp` | MCP サーバーを設定する | MCP ドキュメントを参照 |
| `claude plugin` | プラグインを管理する（エイリアス：`plugins`） | `claude plugin install xxx@marketplace` |
| `claude remote-control` | claude.ai から操作できるリモートコントロールサーバーを起動する | `claude remote-control --name "My Project"` |

**特によく使う 5 つの起動方法：**

```bash
# 1. そのまま対話モードで起動
claude

# 2. 質問付きで起動し、すぐに本題へ
claude "プロジェクトのアーキテクチャを分析してください"

# 3. 非対話モード（スクリプト向け）
claude -p "すべての TypeScript ファイルを一覧表示してください"

# 4. 前回の対話を再開
claude -c

# 5. 名前を指定して特定のセッションを再開
claude -r "auth-refactor" "認証モジュールの実装を続けて"
```

### 2.2 プリントモード（Print Mode）

`-p` / `--print` は SDK 経由でクエリを実行してそのまま終了する、非対話モードの中核フラグです。スクリプト自動化や CI/CD に最適です。

```bash
# プレーンテキスト出力
claude -p "この関数を解説してください"

# jq で解析しやすい JSON 出力
claude -p "コード構造を分析してください" --output-format json

# リアルタイム処理に適したストリーミング JSON
claude -p "コードを生成してください" --output-format stream-json

# 暴走を防ぐためターン数を制限
claude -p --max-turns 5 "このモジュールをリファクタリングしてください"

# 予算上限を設定（米ドル）
claude -p --max-budget-usd 2.00 "review this code"
```

**出力フォーマットの比較：**

| フォーマット | 用途 | 特徴 |
| --- | --- | --- |
| `text` | ターミナルへの直接表示 | 人間が読みやすいプレーンテキスト |
| `json` | プログラムでのパース | 構造化されており `jq` 等で抽出可能 |
| `stream-json` | リアルタイムのストリーミング処理 | 生成しながら逐次処理でき、長文出力に好適 |
| `--json-schema` | JSON Schema に準拠した出力制約 | スキーマに厳密一致する出力を保証（print mode 限定） |

### 2.3 システムプロンプト用フラグ

Claude のシステムプロンプトを制御するフラグは 4 つあり、「置換」系と「追記」系に分かれます。

| フラグ | 挙動 |
| --- | --- |
| `--system-prompt` | デフォルトのシステムプロンプト全体を置き換える |
| `--system-prompt-file` | ファイルから読み込み、デフォルトプロンプトを置き換える |
| `--append-system-prompt` | デフォルトプロンプトの末尾に追記する |
| `--append-system-prompt-file` | ファイルから読み込んだ内容を末尾に追記する |

**重要なルール：** これら 4 つのフラグは対話モード・非対話モードのどちらでも使用できます。`--system-prompt` と `--system-prompt-file` は排他ですが、追記フラグは置換フラグと併用できます。大半のケースでは追記フラグを使うのが推奨されます（Claude Code の組み込み機能を維持できるため）。システムプロンプトを完全に自前で制御したい場合のみ置換を使ってください。

```bash
# カスタムルールを追加（推奨）
claude --append-system-prompt "Always use TypeScript strict mode"

# ファイルから追加ルールを読み込む
claude --append-system-prompt-file ./coding-style.txt

# 完全に置き換え（組み込み機能が失われるため注意）
claude --system-prompt "You are a Python expert"
```

### 2.4 ツール権限の制御

`--allowedTools` と `--disallowedTools` を使うと、Claude が利用できるツールをきめ細かく制御できます。

```bash
# git 操作を事前許可し、確認プロンプトを省略
claude --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read"

# ファイル編集を禁止（読み取り専用レビュー向け）
claude --disallowedTools "Edit" "Write"
```

ツール名にはパターンマッチングが使えます。たとえば `"Bash(git log *)"` は `git log` で始まるすべてのコマンドに一致します。

**`--tools` との違い：**

| フラグ | 効果 |
| --- | --- |
| `--allowedTools` | ツールを事前許可して確認ダイアログをスキップする（他のツールも利用可能） |
| `--disallowedTools` | モデルのコンテキストからツールを除外し、完全に利用不可にする |
| `--tools` | 利用可能なツール範囲を限定する。`""` ですべて無効、`"default"` ですべて有効 |

### 2.5 新規追加された実用フラグ

最近追加された実用的なフラグも押さえておきましょう。

| フラグ | 説明 | 主なユースケース |
| --- | --- | --- |
| `--from-pr <PR>` | 指定した GitHub PR に紐づくセッションを復元する | PR レビュー時のコンテキスト復元 |
| `--worktree`, `-w` | 分離された git worktree 内で起動する | メインブランチを汚さない並行開発 |
| `--fallback-model` | デフォルトモデル過負荷時に自動フォールバックする | CI における単一障害点の回避 |
| `--init` | 初期化 Hooks を実行してから対話モードに入る | プロジェクト初回セットアップ |
| `--init-only` | 初期化 Hooks のみ実行して終了する | CI の事前準備ステップ |
| `--maintenance` | メンテナンス用 Hooks を実行して終了する | 定期クリーンアップ処理 |
| `--session-id` | セッションの UUID を明示的に指定する | セッション追跡の厳密な制御 |
| `--mcp-config` | JSON ファイルから MCP 設定を読み込む | CI 環境での MCP サーバー注入 |
| `--strict-mcp-config` | `--mcp-config` で指定した MCP のみ使用し、他の設定を無視する | セキュリティ分離環境 |
| `--enable-auto-mode` | auto mode を有効化する（Team プラン以上が必要） | 複雑なタスクの自動実行 |
| `--teammate-mode` | agent team の表示方式を設定する | マルチエージェント協調作業 |
| `--plugin-dir` | 指定ディレクトリからプラグインを読み込む | ローカル開発中プラグインのテスト |
| `--permission-prompt-tool` | 権限確認プロンプトを処理する MCP ツールを指定する | 非対話モードでの権限管理 |
| `--no-session-persistence` | セッションの永続化を無効にする | 機密作業で履歴を残さない運用 |
| `--bare` | 最小モード：Hooks・Skills・プラグイン・MCP・auto memory・CLAUDE.md をスキップし、Bash／ファイル読み書きのみ保持して `CLAUDE_CODE_SIMPLE` 環境変数を設定する | スクリプトからの高速呼び出し |
| `--effort` | 推論の作業量レベルを設定する（low / medium / high / max） | 思考の深さの調整 |
| `--model` | 使用するモデルを指定する。エイリアス（`sonnet` / `opus`）またはフルネームに対応 | モデルの切り替え |
| `--agent` | 実行するエージェントを指定する（settings の agent 設定を上書き） | カスタムエージェントの利用 |
| `--agents` | JSON で Subagent を動的に定義する | 一時的な Subagent の作成 |
| `--remote` | claude.ai 上にリモート Web セッションを作成する | リモート協業 |
| `--teleport` | claude.ai 上の Web セッションをローカルターミナルに復元する | リモート作業のローカル引き継ぎ |
| `--fork-session` | セッション復元時に新しいセッション ID を発行する（`--resume` / `--continue` と併用） | セッションの分岐 |
| `--debug` | デバッグモードを有効化する。カテゴリフィルタ指定可（例：`"api,mcp"`） | トラブルシューティング |
| `--debug-file <path>` | デバッグログを指定ファイルへ書き出す | ログ収集 |
| `--chrome` / `--no-chrome` | Chrome ブラウザ連携の有効化／無効化 | Web 自動化 |
| `--json-schema` | 出力形式を制約する JSON Schema を指定する（print mode 限定） | 構造化出力 |
| `--tmux` | worktree 用の tmux セッションを作成する（`--worktree` と併用） | 並行開発 |
| `--settings` | 追加の settings JSON ファイルまたは JSON 文字列を読み込む | 一時的な設定適用 |
| `--setting-sources` | 読み込む settings の取得元を指定する（user / project / local） | 設定スコープの分離 |
| `--input-format` | 入力形式を指定する（text / stream-json、print mode 限定） | プログラム連携 |
| `--include-hook-events` | ストリーミング出力に Hook のライフサイクルイベントを含める | Hook のデバッグ |
| `--disable-slash-commands` | すべての Skills とスラッシュコマンドを無効化する | 最小構成環境 |
| `--permission-mode` | 起動時の権限モードを指定する（default / acceptEdits / plan / auto / dontAsk / bypassPermissions） | きめ細かい権限運用 |
| `--allow-dangerously-skip-permissions` | デフォルトでは有効にせず、Shift+Tab の切り替え候補に bypassPermissions を追加する | 安全なフォールバック運用 |
| `--betas` | API リクエストに付与する beta ヘッダーを指定する（API キー利用者限定） | 実験的機能の検証 |
| `--channels` | 購読する MCP チャネル通知を指定する（リサーチプレビュー） | プラグイン通知の受信 |
| `--ide` | 起動時に IDE へ自動接続する | IDE 連携 |

**worktree 分離開発の例：**

```bash
# 分離された worktree 内で起動し、現在の作業ツリーに影響を与えない
claude -w feature-auth

# worktree は <repo>/.claude/worktrees/feature-auth に作成される
```

---

## 3. hippo の実践ノウハウ

> 💬 hippo：実際に現場で使って踏んだ落とし穴と対処法をまとめます。

### 3.1 CI/CD で踏んだ 3 つの落とし穴

GitHub Actions に Claude Code を組み込んだ際、私は次の 3 つの落とし穴に遭遇しました。

**落とし穴 1：対話モードでハングする。** スクリプト内でそのまま `claude "query"` を実行すると対話モードに入ってしまい、CI が応答待ちのまま最終的にタイムアウトで失敗します。

**落とし穴 2：権限確認プロンプトで止まる。** 操作のたびに確認ダイアログが表示されますが、CI 環境には承認を押す人間がいないためそのままフリーズします。

**落とし穴 3：出力のパースが不安定。** デフォルト出力は人間向けのプレーンテキストなので、`grep` などで無理やり抽出すると壊れやすく保守性も低くなります。

### 3.2 CI 向けコマンドテンプレート

これらの課題を踏まえて、私は次のような CI 専用テンプレートをまとめています。

```bash
# CI/CD 専用テンプレート
claude -p \
  --output-format json \
  --max-turns 3 \
  --max-budget-usd 5.00 \
  --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" \
  "コード品質をチェックし、JSON レポートを出力して"
```

各オプションの狙いは以下のとおりです。
- `-p`：非対話モードで実行し、処理完了後に自動で終了させる（ハング防止）
- `--output-format json`：JSON 形式で出力し、`jq` で確実にパースできるようにする
- `--max-turns 3`：最大 3 ターンに制限し、AI が暴走してトークンを浪費するのを防ぐ
- `--max-budget-usd 5.00`：上限 5 ドルの予算ガードレールを設ける
- `--allowedTools`：読み取り専用操作のみ事前許可し、確認プロンプトをスキップする

**より厳密に分離したい場合は bare mode を使います：**

```bash
# bare mode：hooks、skills、plugins、MCP、auto memory、CLAUDE.md をスキップし、Bash・ファイル読込・書込のみ有効化
claude --bare -p --max-turns 1 "commit message を生成してください"
```

### 3.3 スクリプトでの `auth status` の活用

`claude auth status` の終了コードは、スクリプト冒頭の事前チェックに非常に便利です。

```bash
#!/bin/bash
# CI スクリプトの先頭でログイン状態を確認
if ! claude auth status --text; then
  echo "ERROR: Claude Code に未ログインです。API Key を設定してください"
  exit 1
fi

# ログイン確認済み、処理を続行
claude -p "review this PR" --output-format json
```

### 3.4 実運用でのアドバイス

1. **`--dangerously-skip-permissions` は Docker / CI 環境のみで使用する。** ローカル開発環境では絶対に付けないでください。誤ってファイルを削除しても取り返しがつきません。確認ダイアログを減らしたいだけなら、`--allowedTools` で事前許可するほうがはるかに安全です。
2. **`--bare` でスクリプト実行を高速化する。** 自動化用途では Hooks・プラグイン・MCP が不要なケースが多く、`--bare` でそれらの読み込みを省くことで起動が速くなります。
3. **`--verbose` はデバッグの強い味方。** 開発・検証時に付与すると、思考プロセスやツール呼び出しの詳細をすべて確認できます。
4. **`-n` でセッションに名前を付ける習慣をつける。** `claude -n "feature-auth-work"` のように命名しておけば、後から `claude -r "feature-auth-work"` ですぐに再開できます。

---

## 4. よくある質問

**Q: `claude -c` と `claude --continue` に違いはありますか？**
A: 違いはありません。`-c` は `--continue` の短縮形であり、どちらもカレントディレクトリの直近の会話を読み込みます。

**Q: スクリプトから構造化された出力を取得するにはどうすればよいですか？**
A: `--output-format json` と `jq` を組み合わせて使います。

```bash
claude -p "コードを分析してください" --output-format json | jq '.result'
```

**Q: `--dangerously-skip-permissions` と `--allowedTools` はどちらを使うべきですか？**
A: 原則として `--allowedTools` を優先してください。指定したツールだけを事前許可し、それ以外の操作には引き続き確認が求められます。`--dangerously-skip-permissions` はすべての権限チェックをバイパスするため、完全に隔離された環境（Docker コンテナや CI ランナー）のみで使用してください。

**Q: CI 環境で MCP 設定を注入するにはどうすればよいですか？**
A: `--mcp-config` で JSON ファイルを指定し、`--strict-mcp-config` を併用して他の MCP 設定を無視させます。

```bash
claude -p --mcp-config ./ci-mcp.json --strict-mcp-config "query"
```

**Q: モデルの過負荷で CI が失敗する場合はどう対処すればよいですか？**
A: `--fallback-model` でフォールバック先のモデルを指定しておきます。

```bash
claude -p --fallback-model sonnet "review this code"
```

**Q: `--effort` フラグにはどのような制限がありますか？**
A: `max` レベルは Opus 4.6 モデルでのみ利用可能です。また、このフラグはそのセッション中のみ有効で、永続化されません。

**Q: `--enable-auto-mode` を利用するための前提条件は何ですか？**
A: Team、Enterprise、または API プランが必要であり、かつ Claude Sonnet 4.6 または Opus 4.6 モデルを使用している必要があります。

**Q: `--remote` と `--teleport` とは何ですか？**
A: `--remote` は claude.ai 上にリモート Web セッションを作成する機能で、リモートでの協業に適しています。`--teleport` はその逆で、claude.ai 上の Web セッションをローカルターミナルへ引き戻して作業を継続できます。

**Q: 厳密な構造化 JSON 出力を得るにはどうすればよいですか？**
A: `--json-schema` で JSON Schema を指定すると、フォーマット要件に厳密に準拠した出力を得られます（print mode 限定）。

```bash
claude -p --json-schema '{"type":"object","properties":{"summary":{"type":"string"}}}' "このコードを要約してください"
```

---

## 5. まとめ

CLI は Claude Code のあらゆる機能を呼び出せる万能の入り口です。主要なコマンドとフラグを押さえておけば、次のワークフローを自在に組み立てられます。
- 効率的なセッション管理（`-c` で継続、`-r` で復元、`-n` で命名、`--fork-session` で分岐）
- 自動化スクリプトへの組み込み（`-p` プリントモード、`--bare` 最小モード、`--output-format json`、`--json-schema` による構造化出力）
- きめ細かい権限管理（`--allowedTools` で事前許可、`--disallowedTools` で無効化、`--permission-mode` で権限モード指定）
- CI 環境での安定稼働（`--max-turns` でターン数制限、`--max-budget-usd` で予算上限、`--fallback-model` でフォールバック、`--model` でモデル指定）
- 分離環境での開発（`-w` で worktree、`--tmux` で tmux セッション、`--strict-mcp-config` で MCP 分離）
- リモート協業（`--remote` でリモートセッション、`--teleport` でローカル引き継ぎ、`--remote-control` でリモート操作）

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：トラブルシューティング](/ja/2026/03/05/ai-tools/official-docs/troubleshooting/)
- 次の記事：[公式ドキュメント精読：Claude Code の拡張](/ja/2026/03/03/ai-tools/official-docs/features-overview/)

---

*本記事は [CLI リファレンス - Claude Code Docs](https://code.claude.com/docs/ja/cli-reference) の精読をもとにまとめています*

*最終更新：2026-04-09*
