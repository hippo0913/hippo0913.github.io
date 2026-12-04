---
title: "公式ドキュメント精読：Hooks リファレンス"
date: 2026-03-27 11:00:00
updated: 2026-04-08 10:00:00
tags:
  - Claude Code
  - Hooks と自動化
categories: [AI ツールシリーズ]
series: claude-code
series_index: 10
description: "Hooks は Claude Code のゲートキーパーです。ツール実行の前後やセッションの開始・終了といった重要なタイミングで定義済みのシェルコマンドを自動トリガーし、セキュリティ上のブロック、自動検証、通知配信を実現します。"
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/ja/hooks
---

> 💬 hippo：本記事は Claude Code 公式ドキュメント精読シリーズの 1 本です。Hooks は私が最もよく使っていて、最も多くの落とし穴を踏んだ機能でもあります。なぜなら、Claude Code に対して確定的な制御力を持たせてくれるからです。

---

## 1. Hooks とは

Hooks は、Claude Code における**イベント駆動の自動ガードレール機構**です。Git Hooks の「AI 版」と捉えるとわかりやすいでしょう。Claude Code がツールを実行するとき、プロンプトを送信するとき、セッションを終了するときといった重要なタイミングで、あらかじめ定義しておいたシェルコマンド、HTTP リクエスト、または LLM プロンプトを自動的にトリガーします。

Hooks と Skills の本質的な違いは**確定性**にあります。
- **Skills**（スキル）は確率的です。使うかどうかを Claude 自身が判断するため、忘れられる可能性があります。
- **Hooks** は確定的です。イベントが発生しマッチャーに一致すれば、**100% 実行**され、バイパスできません。

Hooks で実現できることは、Claude Code のライフサイクル全体をカバーしています。
- **ツール実行前のブロック／許可**：危険なコマンドの遮断、権限の自動承認
- **ツール実行後の記録／検証**：テストの実行、スクリーンショット検証、監査ログの記録
- **セッションライフサイクルのコールバック**：起動時のコンテキスト注入、終了時の通知送信、コンテキスト圧縮前の状態保存

<!-- more -->

---

## 2. 公式チュートリアル精読

### 2.1 設定ファイルの配置と構造

Hooks は JSON 形式の設定ファイルに定義します。設定は 3 つのネスト階層で構成されます。**イベント種別の選択** -> **マッチャーによるフィルタリング** -> **ハンドラーの定義**です。

**設定ファイルの配置場所によって適用範囲が決まります。**

| 配置場所 | 適用範囲 | 共有可否 |
|------|------|--------|
| `~/.claude/settings.json` | 自身の全プロジェクト | 不可（ローカルのみ） |
| `.claude/settings.json` | 単一プロジェクト | 可（リポジトリにコミット可能） |
| `.claude/settings.local.json` | 単一プロジェクト | 不可（gitignore 対象） |
| マネージドポリシー設定 | 組織全体 | 可（管理者が制御） |
| Plugin の `hooks/hooks.json` | プラグイン有効時 | 可（プラグインに同梱） |
| Skill またはエージェントの frontmatter | コンポーネントがアクティブな間 | 可（コンポーネントファイル内で定義） |

完全な `settings.json` の hooks 設定例は次のとおりです。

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

**設定パラメータの説明：**

共通フィールド（すべての hook 種別で利用可能）：

| フィールド | 型 | 必須 | 説明 |
|------|------|------|------|
| `type` | string | はい | ハンドラー種別：`command`、`http`、`prompt`、`agent` |
| `if` | string | いいえ | 権限ルール構文によるフィルタ。例：`"Bash(git *)"` で git コマンドのみ一致。ツール系イベントのみで有効 |
| `matcher` | string | いいえ | いつトリガーするかを絞る正規表現。`"*"` または空文字ですべてに一致 |
| `timeout` | number | いいえ | タイムアウト秒数。デフォルトは command が 600、prompt が 30、agent が 60 |
| `statusMessage` | string | いいえ | hook 実行中に表示するカスタム読み込みメッセージ |
| `once` | boolean | いいえ | `true` の場合、1 セッションにつき 1 回だけ実行（Skills のみ） |

コマンド hook 専用フィールド：

| フィールド | 型 | 必須 | 説明 |
|------|------|------|------|
| `command` | string | はい | 実行するシェルコマンド |
| `async` | boolean | いいえ | `true` の場合、ブロックせずにバックグラウンドで実行 |
| `shell` | string | いいえ | 使用するシェルを指定：`"bash"`（デフォルト）または `"powershell"` |

**matcher の一致ルール：** matcher は正規表現文字列です。`"Bash"` は Bash ツールに完全一致し、`"Edit|Write"` は編集または書き込みに一致します。`"mcp__.*"` はすべての MCP ツールに一致し、`"*"` または空文字はすべてに一致します。

イベント種別ごとに matcher が照合する対象は異なります。

| イベント種別 | matcher の照合対象 |
|---------|------------------|
| PreToolUse / PostToolUse / PostToolUseFailure | ツール名（例：`Bash`、`Edit`、`mcp__memory__create_entities`） |
| PermissionRequest / PermissionDenied | ツール名 |
| SubagentStart / SubagentStop | エージェント種別名（例：`Explore`、カスタムエージェント名） |
| Notification | 通知種別（例：`permission_prompt`、`idle_prompt`） |
| PreCompact / PostCompact | トリガー方式（`manual` または `auto`） |
| SessionStart | 開始理由（`startup`、`resume`、`clear`、`compact`） |
| SessionEnd | 終了理由（`clear`、`resume`、`logout` など） |
| ConfigChange | 設定ソース（`user_settings`、`project_settings` など） |
| FileChanged | ファイル名（例：`.envrc`） |
| StopFailure | エラー種別 |
| Stop / UserPromptSubmit / TaskCreated / TaskCompleted / TeammateIdle / WorktreeCreate / WorktreeRemove | matcher 非対応 |

プロジェクトルート配下のスクリプトを参照する際は `$CLAUDE_PROJECT_DIR` 環境変数を使用してください。作業ディレクトリが変わってもパスが壊れなくなります。

### 2.2 Hook イベントの詳細

Claude Code は **26 種類の Hook イベント**をサポートしており、セッション開始から終了までの全ライフサイクルを網羅しています。以下にライフサイクル順で全イベントを一覧化します。

| イベント | トリガータイミング | matcher のフィルタ対象 | ブロック可否 | 代表的な用途 |
|------|---------|-----------------|--------|---------|
| `SessionStart` | セッションの開始または再開時 | startup/resume/clear/compact | 不可 | コンテキスト注入、環境変数の設定 |
| `InstructionsLoaded` | CLAUDE.md またはルールファイルの読み込み時 | session_start/nested_traversal など | 不可 | 監査ログ、コンプライアンス追跡 |
| `UserPromptSubmit` | ユーザーがプロンプトを送信する前 | matcher 非対応 | 可 | コンテキスト注入、機密語句のフィルタリング |
| `PreToolUse` | ツール実行前 | ツール名 | 可 | 危険なコマンドのブロック、自動承認 |
| `PermissionRequest` | 権限ダイアログの表示時 | ツール名 | 可 | 権限の自動許可／拒否 |
| `PermissionDenied` | auto モードでツールが拒否されたとき | ツール名 | 不可（retry 可） | 拒否されたツール呼び出しのリトライ |
| `PostToolUse` | ツール実行が成功した直後 | ツール名 | 不可（フィードバック可） | テスト実行、ログ記録 |
| `PostToolUseFailure` | ツール実行が失敗した直後 | ツール名 | 不可（フィードバック可） | エラーアラート、是正フィードバック |
| `Notification` | ユーザーの注意が必要なとき | permission_prompt/idle_prompt など | 不可 | デスクトップ／Feishu（Lark）通知の送信 |
| `SubagentStart` | サブエージェント起動時 | エージェント種別名 | 不可 | サブエージェントへのコンテキスト注入 |
| `SubagentStop` | サブエージェント完了時 | エージェント種別名 | 可 | サブタスクの完了チェック |
| `TaskCreated` | TaskCreate によるタスク作成時 | matcher 非対応 | 可 | 命名規約の強制 |
| `TaskCompleted` | タスクの完了マーク時 | matcher 非対応 | 可 | テスト通過を完了条件として強制 |
| `Stop` | メインエージェント完了時 | matcher 非対応 | 可 | タスク完了通知、品質チェック |
| `StopFailure` | API エラーによるターン終了時 | エラー種別 | 不可（出力は無視） | 失敗の記録、アラート送信 |
| `TeammateIdle` | エージェントチームのチームメイトがアイドルになる直前 | matcher 非対応 | 可 | 品質ゲートの強制チェック |
| `ConfigChange` | 設定ファイルの変更時 | user_settings/project_settings など | 可 | 設定変更の監査 |
| `CwdChanged` | 作業ディレクトリの切り替え時 | matcher 非対応 | 不可 | direnv 環境の自動読み込み |
| `FileChanged` | 監視対象ファイルがディスク上で変更されたとき | ファイル名（例：.envrc） | 不可 | 環境変数のホットリロード |
| `WorktreeCreate` | worktree 作成時 | matcher 非対応 | 可（パスを返却） | カスタム VCS ワークツリーの作成 |
| `WorktreeRemove` | worktree 削除時 | matcher 非対応 | 不可 | バージョン管理状態のクリーンアップ |
| `PreCompact` | コンテキスト圧縮前 | manual/auto | 不可 | 重要コンテキストの退避保存 |
| `PostCompact` | コンテキスト圧縮完了後 | manual/auto | 不可 | 圧縮サマリーの記録 |
| `Elicitation` | MCP サーバーがユーザー入力を要求したとき | MCP サーバー名 | 可 | MCP フォームへの自動応答 |
| `ElicitationResult` | ユーザーが MCP の問い合わせに応答した後 | MCP サーバー名 | 可 | 応答内容の変更またはブロック |
| `SessionEnd` | セッション終了時 | clear/resume/logout など | 不可 | クリーンアップ、統計情報の保存 |

matcher を使わないイベント（`Stop`、`SessionEnd` など）は、**発生するたびに毎回トリガー**されます。これらに matcher を指定してもサイレントに無視されます。

### 2.3 Hook の入力：stdin から JSON を読み取る

すべてのコマンド Hook は **stdin 経由で JSON データを受け取ります**。スクリプト側で stdin を読み取り、`jq` を使って必要なフィールドを取り出します。

共通フィールドは次のとおりです。

| フィールド | 説明 |
|------|------|
| `session_id` | 現在のセッション識別子 |
| `transcript_path` | 会話ログ JSON のパス |
| `cwd` | 現在の作業ディレクトリ |
| `permission_mode` | 現在の権限モード：`default`、`plan`、`acceptEdits`、`auto`、`dontAsk`、`bypassPermissions` |
| `hook_event_name` | トリガーされたイベント名 |
| `agent_id` | サブエージェントの一意識別子（サブエージェント内で発火した場合のみ付与） |
| `agent_type` | エージェント名（`"Explore"` やカスタムエージェント名など） |

さらにイベントごとに固有の追加フィールドが含まれます。`PreToolUse` を例に見てみましょう。

```bash
#!/bin/bash
# .claude/hooks/block-rm.sh
# stdin から JSON を読み込み、実行予定のコマンドを抽出
COMMAND=$(jq -r '.tool_input.command')

if echo "$COMMAND" | grep -q 'rm -rf'; then
  # stderr への出力内容はエラーメッセージとして Claude にフィードバックされる
  echo "Blocked: rm -rf commands are not allowed" >&2
  exit 2  # 終了コード 2 = ブロック
fi

exit 0  # 終了コード 0 = 許可
```

このスクリプトは Bash ツールを実行するたびに直前で呼び出されます。stdin に渡される JSON はおおよそ次の形式です。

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

`PostToolUse` には追加で `tool_response`（ツールの実行結果）が含まれ、`Stop` には `stop_hook_active`（無限ループ防止フラグ）と `last_assistant_message`（Claude の最後の応答テキスト）が含まれます。

### 2.4 2 種類の出力方式：終了コードと JSON

Hook の出力方式によって、Claude Code の挙動をどこまで細かく制御できるかが決まります。

**シンプルな方式：終了コード**

| 終了コード | 意味 | 効果 |
|--------|------|------|
| 0 | 成功 | そのまま続行。stdout が JSON であれば解析される |
| 2 | ブロック | stderr が Claude にフィードバックされる。イベントごとにブロック時の挙動が異なる |
| その他 | 非ブロッキングエラー | stderr が詳細モードで表示され、処理はそのまま続行 |

終了コード 2 を返したときの挙動はイベントによって異なるため、しっかり把握しておく必要があります。

| Hook イベント | ブロック可能？ | 終了コード 2 時の挙動 |
|-----------|---------|----------------|
| `PreToolUse` | はい | ツール呼び出しをブロック |
| `PermissionRequest` | はい | 権限を拒否 |
| `UserPromptSubmit` | はい | プロンプトをブロックしコンテキストから削除 |
| `Stop` | はい | 停止をブロックし、Claude に作業を継続させる |
| `SubagentStop` | はい | サブエージェントの停止をブロック |
| `TeammateIdle` | はい | チームメイトのアイドル移行をブロックし、作業を継続させる |
| `TaskCreated` | はい | タスク作成をロールバック |
| `TaskCompleted` | はい | タスクの完了マークをブロック |
| `ConfigChange` | はい | 設定変更の適用をブロック（`policy_settings` を除く） |
| `Elicitation` | はい | MCP からの問い合わせを拒否 |
| `ElicitationResult` | はい | 応答をブロック（操作が `decline` 扱いになる） |
| `WorktreeCreate` | はい | 0 以外の任意の終了コードで作成失敗 |
| `PostToolUse` | いいえ | Claude に stderr を表示 |
| `PostToolUseFailure` | いいえ | Claude に stderr を表示 |
| `PermissionDenied` | いいえ | 終了コードと stderr は無視（JSON の `retry: true` でリトライ） |
| `Notification` | いいえ | ユーザーにのみ stderr を表示 |
| `SubagentStart` | いいえ | ユーザーにのみ stderr を表示 |
| `SessionStart` | いいえ | ユーザーにのみ stderr を表示 |
| `SessionEnd` | いいえ | ユーザーにのみ stderr を表示 |
| `CwdChanged` / `FileChanged` | いいえ | ユーザーにのみ stderr を表示 |
| `PreCompact` / `PostCompact` | いいえ | ユーザーにのみ stderr を表示 |
| `StopFailure` | いいえ | 出力と終了コードは無視 |
| `WorktreeRemove` | いいえ | 失敗はデバッグモードでのみ記録 |
| `InstructionsLoaded` | いいえ | 終了コードは無視 |

**高度な方式：JSON 出力**

終了コード 0 で終了しつつ stdout に JSON を出力すると、よりきめ細かい制御が可能になります。

```bash
#!/bin/bash
# JSON 出力で PreToolUse をきめ細かく制御
COMMAND=$(jq -r '.tool_input.command')

if echo "$COMMAND" | grep -q 'rm -rf'; then
  # JSON を出力し、hookSpecificOutput で PreToolUse の挙動を制御
  jq -n '{
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: "Destructive command blocked by hook"
    }
  }'
else
  exit 0  # 出力なし = 許可
fi
```

JSON 出力の共通フィールドは次のとおりです。

| フィールド | デフォルト | 説明 |
|------|------|------|
| `continue` | true | `false` を返すと、hook 実行後に Claude の処理を完全に停止 |
| `stopReason` | なし | `continue` が `false` の際にユーザーへ表示するメッセージ |
| `suppressOutput` | false | `true` の場合、詳細モードの出力から stdout を非表示にする |
| `systemMessage` | なし | ユーザーへ表示する警告メッセージ |

判定に使うフィールドはイベントごとに異なります。`PreToolUse` は `hookSpecificOutput.permissionDecision`（`allow` / `deny` / `ask` / `defer`）、`Stop` はトップレベルの `decision: "block"`、`PostToolUse` はトップレベルの `decision: "block"` と `reason` を使用します。

**出力文字数の上限**：Hook の出力のうちコンテキストへ注入される内容（`additionalContext`、`systemMessage`、または通常の stdout）の上限は **10,000 文字**です。上限を超えた出力はファイルに保存され、プレビューとファイルパスに置き換えられます。

### 2.5 if フィールド：権限ルール構文によるフィルタリング

`matcher` でツール名を絞るだけでなく、`if` フィールドを使うとさらに細かい二次フィルタリングができます。`if` には**権限ルール構文**を使い、ツール名と引数を組み合わせて一致判定します。

- `"Bash(git *)"`：git コマンドのみに一致
- `"Edit(*.ts)"`：TypeScript ファイルの編集のみに一致
- `"Bash(rm *)"`：`rm` で始まるコマンドのみに一致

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

`if` はツール系イベント（`PreToolUse`、`PostToolUse`、`PostToolUseFailure`、`PermissionRequest`、`PermissionDenied`）でのみ有効です。それ以外のイベントに `if` を設定しても、その hook は一切実行されません。

### 2.6 MCP ツールの Hook 設定

MCP（AI を外部ツールに接続するための標準プロトコル）サーバーが提供するツールも、Hook では通常のツールと同様に扱われます。命名形式は `mcp__<server>__<tool>` です。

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

- `mcp__memory__.*`：Memory サーバーの全ツールに一致
- `mcp__.*__write.*`：任意のサーバーのツール名のうち `write` を含むものに一致
- 設定方法は組み込みツールと完全に同じで、matcher も同様に正規表現として解釈されます

### 2.7 Elicitation：MCP サーバーからの対話的な問い合わせ

MCP サーバーがツール実行の途中でユーザー入力を必要とする場合（フォーム入力や認証確認など）、Claude Code はデフォルトで対話ダイアログを表示します。`Elicitation` と `ElicitationResult` の 2 つのイベントを使えば、hook から**プログラム的に自動応答**してダイアログを完全にスキップできます。

- `Elicitation` イベント：MCP サーバーが問い合わせを開始したときに発火し、hook は `accept` / `decline` / `cancel` を返せる
- `ElicitationResult` イベント：ユーザーの応答後、結果を MCP サーバーへ送り返す前に発火し、hook は応答内容を変更またはブロックできる

matcher は MCP サーバー名に一致します。form モードでは `requested_schema` フィールドにフォーム構造が渡され、URL モードではブラウザ認証用の `url` フィールドが提供されます。

### 2.8 Skills とエージェント内の Hooks

`settings.json` で定義する以外に、**Skills や Subagent の frontmatter 内に直接 hooks を定義**することもできます。これらの hooks のスコープはそのコンポーネントのライフサイクルに限定され、コンポーネントがアクティブな間だけ動作し、完了すると自動的にクリーンアップされます。

Subagent 内では、`Stop` hooks が自動的に `SubagentStop` へ変換されます。サブエージェント完了時に発火するのは `SubagentStop` だからです。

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

## 3. hippo の実践経験

> 💬 hippo：ここからは私が実際に運用している Hook 設定と、現場で踏んだ落とし穴の経験を紹介します。

### 3.1 私が Hooks を好む理由

セキュリティルールを `CLAUDE.md` に書いても、Claude が忘れてしまうことがあります。しかし Hook でインターセプトすれば、100% 確実に実行されます。

たとえば、`rm -rf` をブロックしたい場合を比べてみましょう。
- `CLAUDE.md` に記述した場合：遵守率は約 70%（Claude が「忘れる」ことがある）
- Hook でブロックした場合：100%（物理的なガードレール）

**セキュリティルールに関しては、確率性よりも確定性が圧倒的に重要です。**

### 3.2 実際に使っている Hook 設定

以下は、私のブログプロジェクトの `.claude/settings.json` で実際に使っている設定です（簡略化しています）。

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
            "command": "cd $CLAUDE_PROJECT_DIR && hexo clean && hexo generate 2>&1 | tail -5 || { echo 'Hexo ビルドに失敗したため、コミットを禁止します' >&2; exit 2; }"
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

各 Hook の役割は次のとおりです。
- **PreToolUse Bash**：`rm -rf` や `git push --force` などの危険なコマンドをブロック
- **PreToolUse git commit**：コミット前に自動で `hexo generate` を実行し、ビルドに失敗したらコミットを阻止
- **Stop**：タスク完了時にデスクトップ通知と Feishu（Lark）通知を送信（2 つの Hook を並列実行）
- **PostToolUse Write|Edit**：ファイル書き込み後に自動でスクリーンショットを撮影し、ブログのレンダリング結果を検証

**Hook と Skill の使い分け：**

| シナリオ | Hook を使う | Skill を使う |
|------|---------|---------|
| セキュリティルール（バイパス不可） | はい | いいえ |
| コミット前の必須テスト | はい | いいえ |
| 執筆規約のチェック | いいえ | はい |
| 公開フローの定義 | いいえ | はい（トリガー点には Hook を使える） |

### 3.3 重要な原則：Block-at-submit, not block-at-write

Claude にはまず計画どおりに作業を完了させ、`git commit` という最終ゲートでまとめて検証すべきです。ファイルを 1 回編集するたびに中断させてはいけません。

理由は単純です。Claude が 1 つのタスクを仕上げるのに 5〜10 個のファイルを編集することは珍しくありません。`Write` や `Edit` のたびにフルビルド検証を走らせると遅くなるだけでなく、作業フロー自体が寸断されてしまいます。すべての修正が終わったあと、`git commit` のタイミングで一度に検証する方がずっと効率的です。

---

## 4. よくある質問

**Q: Hook スクリプトはどこに置けばよいですか？**
A: `.claude/hooks/` ディレクトリに配置し、`"$CLAUDE_PROJECT_DIR"/.claude/hooks/xxx.sh` のように参照するのがおすすめです。パスにスペースが含まれても壊れないよう、必ずダブルクォートで囲んでください。

**Q: 複数の Hook はどの順番で実行されますか？**
A: 一致したすべての Hook は**並列実行**され、同一コマンドは自動的に重複排除されます（コマンド文字列ベースで重複判定）。

**Q: Hook がタイムアウトしたらどうなりますか？**
A: コマンド Hook のデフォルトタイムアウトは 600 秒です。設定でより短い `timeout` を指定することもできます。

```json
{
  "type": "command",
  "command": "long-running-script.sh",
  "timeout": 120
}
```

タイムアウトすると Hook はキャンセルされ、非ブロッキングエラー扱いとなって Claude の実行は継続されます。

**Q: Hook をデバッグするにはどうすればよいですか？**
A: `claude --debug` で起動すると、Hook の実行ログ（一致した Hook、終了コード、出力内容）を確認できます。また、`Ctrl+O` で詳細モードに切り替えるとリアルタイムの進捗も見られます。

**Q: 設定を変更しても反映されない場合は？**
A: Claude Code は起動時に設定のスナップショットを取得します。`settings.json` を直接編集すれば通常はファイルウォッチャーが自動的に変更を検出しますが、反映されない場合は Claude Code 内で `/hooks` を入力して Hook ブラウザを開き、現在の設定状態を確認してください。

---

## 5. セキュリティ上の注意点

Hooks は任意のシェルコマンドを実行できるため、利用は自己責任となります。公式ドキュメントでは以下の 5 つのセキュリティベストプラクティスが示されています。

1. **入力の検証とサニタイズ**：stdin から渡される JSON データを決して無条件に信用しない
2. **シェル変数は必ずクォートする**：`$VAR` ではなく `"$VAR"` を使う
3. **パストラバーサルを防止する**：ファイルパスに `..` が含まれていないか検証する
4. **絶対パスを使う**：プロジェクト内のスクリプトは `"$CLAUDE_PROJECT_DIR"` 経由で参照する
5. **機密ファイルをスキップする**：`.env`、`.git/`、シークレット鍵などを Hook で処理しない

すべての Hook を一時的に無効化したい場合は、設定ファイルに `"disableAllHooks": true` を追加します。エンタープライズ管理者は `allowManagedHooksOnly` を使って、ユーザーレベルおよびプロジェクトレベルの Hook を禁止できます。

---

## 6. まとめ

Hooks は Claude Code の確定的なガードレール機構です。`CLAUDE.md` に書いたルールは Claude が忘れることがありますが、Hook は 100% 実行されます。26 種類のイベント、4 種類の hook 種別（`command` / `http` / `prompt` / `agent`）、2 種類の出力方式（終了コードと JSON）、`if` フィールドによる二次フィルタリング、そして設定構造を押さえておけば、Claude Code を「賢くて安全」に使いこなせるようになります。

**次の記事**：[カスタム Subagent の作成](/ja/2026/03/19/ai-tools/official-docs/sub-agents/) -- 独立したコンテキストを持つサブエージェントの作成方法。

---

## 実践事例

[Claude Code Hooks 実践：タスク完了時の自動通知](/ja/2026/03/25/ai-tools/claude-code-hooks-practice/) -- Stop Hook を使ってデスクトップ通知と Feishu（Lark）通知を実現する実践記事。落とし穴の記録も網羅しています。

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：Agent Skills（スキル拡張）](/ja/2026/03/21/ai-tools/official-docs/skills/)
- 次の記事：[公式ドキュメント精読：Subagents（サブエージェント）](/ja/2026/03/19/ai-tools/official-docs/sub-agents/)

---

*本記事は [Hooks リファレンス - Claude Code Docs](https://code.claude.com/docs/ja/hooks) の精読をもとにまとめています*

*最終更新：2026-04-08*
