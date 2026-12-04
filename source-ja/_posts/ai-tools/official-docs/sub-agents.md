---
title: "公式ドキュメント精読：Subagents（サブエージェント）"
date: 2026-03-19 23:00:00
updated: 2026-04-09 01:45:00
tags:
  - Claude Code
  - マルチ Agent オーケストレーション
categories: [AI ツールシリーズ]
series: claude-code
series_index: 11
description: "Subagents は独自のコンテキストウィンドウ内で動作する専用 AI アシスタントであり、独立した権限と特定のツールアクセスを備えています。本記事では設定フォーマット、ツール制御、フォアグラウンド／バックグラウンド実行モード、memory／skills／mcpServers の新機能、および代表的な利用パターンを詳しく解説します。"
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/ja/sub-agents
---

> 💬 hippo：本記事は Claude Code 公式ドキュメント精読シリーズの 1 本です。

---

## 1. Subagents とは

**Subagents（サブエージェント）** は、独自のコンテキストウィンドウ（context window）内で独立して動作する専用の AI アシスタントです。「専門家チーム」のようなイメージで捉えると分かりやすいでしょう。メイン会話がプロジェクトマネージャーにあたり、Subagent が各分野の専門家としてタスクを受け取り、自分の独立した作業空間で処理を進め、完了後に結果の要約だけを報告してくれます。

大きな特徴は、各 Subagent が独自のシステムプロンプト、特定のツールアクセス権限、および独立した権限制御を持つ点です。Claude は定義された `description` フィールドをもとに、どのタイミングでどの Subagent にタスクを委譲すべきかを自動で判断します。

**メイン会話ですべてを処理せず、Subagent を使う理由は何でしょうか？**

- **コンテキストの保護**：コードベースの探索やテスト実行などは大量の中間出力を生み出します。独立したコンテキストウィンドウで実行することで、メイン会話の汚染を防げます
- **制約の強制**：`tools` や `disallowedTools` で利用可能なツールを制限できます（例：コードレビュアーには読み取り専用権限のみ付与する）
- **プロジェクトを横断した再利用**：`~/.claude/agents/` に配置したユーザーレベルの Subagent は、すべてのプロジェクトで利用できます
- **専門特化した振る舞い**：データサイエンティストやデータベースアナリストなど、特定ドメイン向けにシステムプロンプトを最適化できます
- **コスト最適化**：`model` フィールドを使い、処理内容に応じて Haiku などのより低コストなモデルへタスクをルーティングできます

**組み込み Subagent 一覧：**

| エージェント | モデル | ツール制限 | 用途 |
|------|------|----------|------|
| **Explore** | Haiku | 読み取り専用（Write/Edit を拒否） | コードベースを高速に読み取り専用で探索（徹底度は quick / medium / very thorough の 3 段階） |
| **Plan** | 親会話から継承 | 読み取り専用（Write/Edit を拒否） | Plan モード時に自動呼び出しされ、計画立案に必要なコンテキストを収集 |
| **General-purpose** | 親会話から継承 | すべて | 複雑なマルチステップのタスクを処理 |
| **statusline-setup** | Sonnet | `/statusline` 実行時 | ステータスラインの設定 |
| **Claude Code Guide** | Haiku | Claude Code の機能に関する質問時 | Claude Code の機能についての質問に回答 |

<!-- more -->

---

## 2. 公式チュートリアル精読

### 2.1 クイックスタート：/agents コマンド

公式では対話型の管理コマンド `/agents` が追加されており、以下の操作を行えます。

- 利用可能なすべての Subagent（組み込み・ユーザー・プロジェクト・プラグイン）の一覧表示
- ガイドに沿った新規 Subagent の作成、または Claude による自動生成
- 既存 Subagent の設定およびツールアクセスの編集
- カスタム Subagent の削除
- 同名 Subagent における優先度の上書き状況の確認

また、非対話コマンドの `claude agents` を使えば、CLI 上で全 Subagent を取得元ごとにグループ化し、優先度の上書き状況とあわせて一覧表示できます。これらが公式推奨の作成・管理方法です。

### 2.2 設定ファイル形式とツール制御

#### ファイル形式

各 Subagent は YAML Frontmatter 付きの Markdown ファイルとして定義します。Frontmatter に設定を記述し、本文にシステムプロンプトを書きます。

```yaml
---
name: code-reviewer
description: Expert code review specialist. Proactively reviews code for quality, security, and maintainability. Use immediately after writing or modifying code.
tools: Read, Grep, Glob, Bash
model: inherit
memory: project
---

You are a senior code reviewer ensuring high standards.
As you review code, update your agent memory with patterns,
conventions, and recurring issues you discover.
```

必須フィールドは `name` と `description` のみで、その他はすべて任意です。ファイルの配置場所によって適用スコープと優先度が決まります。

| 配置場所 | 適用スコープ | 優先度 | 説明 |
|------|----------|--------|------|
| Managed settings | 組織レベル | 1（最高） | 組織管理者が managed settings 経由でデプロイ |
| CLI `--agents` フラグ | 現在のセッション | 2 | JSON 形式で起動時に指定 |
| プロジェクト `.claude/agents/` | 現在のプロジェクト | 3 | バージョン管理に含めてチーム共有することを推奨 |
| ユーザー `~/.claude/agents/` | 全プロジェクト | 4 | 個人設定としてプロジェクト横断で適用 |
| Plugin の `agents/` ディレクトリ | Plugin 有効化プロジェクト | 5（最低） | Plugin とともにインストール |

#### ツール制御の 3 つの方法

Subagent のツールアクセスには 3 つの制御手段があり、組み合わせて使用できます。

**1. `tools`（許可リスト）**——必要なツールだけを付与します。

```yaml
---
name: safe-researcher
description: 読み取り専用のリサーチエージェント
tools: Read, Grep, Glob, Bash
---
```

この設定では Read、Grep、Glob、Bash のみが許可され、ファイルの編集や書き込みは行えません。

**2. `disallowedTools`（拒否リスト）**——すべてのツールを継承しつつ、一部だけを除外します。

```yaml
---
name: no-writes
description: ファイル書き込みを除くすべてのツールを継承
disallowedTools: Write, Edit
---
```

**3. PreToolUse hooks（条件ルール）**——最もきめ細かい制御であり、条件に応じて動的に可否を判定します。

```yaml
---
name: db-reader
description: Execute read-only database queries
tools: Bash
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/validate-readonly-query.sh"
---

You are a database analyst with read-only access.
```

ここでは Bash ツール自体は許可しつつ、Hook スクリプトで各コマンドを検証して SELECT クエリのみを通すようにしており、単純なツール単位の制限よりも細かい粒度で制御できます。

なお、`tools` と `disallowedTools` を同時に設定した場合の評価順序は、先に `disallowedTools` で除外を適用し、残ったツールプールから `tools` を解決します。

#### 高度な設定フィールド

| フィールド | 必須 | 説明 |
|------|------|------|
| `name` | はい | 一意な識別子（小文字とハイフン） |
| `description` | はい | Claude がいつ委譲すべきかを判断する自然言語の説明。トリガー条件を明確にするため "Use proactively" の記述を推奨 |
| `tools` | いいえ | 許可リスト。`Agent(agent_type)` 構文で生成可能な Subagent の種類も制限可能 |
| `disallowedTools` | いいえ | 拒否リスト。`tools` と併用時は先に `disallowedTools` を適用してから `tools` を解決 |
| `model` | いいえ | モデル指定：`sonnet` / `opus` / `haiku` / 完全なモデル ID / `inherit`（デフォルトは `inherit`） |
| `memory` | いいえ | 永続メモリのスコープ：`user` / `project` / `local`。有効化すると `MEMORY.md` の先頭 200 行を自動読み込み |
| `skills` | いいえ | 起動時に完全なスキル内容を注入（Subagent は親会話の Skills を継承しないため明示的な列挙が必要） |
| `mcpServers` | いいえ | MCP サーバー一覧。インライン定義（この Subagent 限定）と文字列参照（親接続を共有）の両方に対応 |
| `permissionMode` | いいえ | 権限モード：`default` / `acceptEdits` / `auto` / `dontAsk` / `bypassPermissions` / `plan` |
| `maxTurns` | いいえ | Subagent が停止するまでの最大エージェントターン数 |
| `effort` | いいえ | 推論エフォートレベル：`low` / `medium` / `high` / `max`（`max` は Opus 4.6 のみ対応） |
| `isolation` | いいえ | `worktree` を指定すると一時的な git worktree 内で実行し、変更がなければ自動クリーンアップ |
| `background` | いいえ | `true` に設定すると常にバックグラウンドで実行 |
| `initialPrompt` | いいえ | メインセッションのエージェント（`--agent`）として起動した際に自動送信される最初のユーザーターン |
| `color` | いいえ | タスク一覧やトランスクリプトでの表示色：`red` / `blue` / `green` / `yellow` / `purple` / `orange` / `pink` / `cyan` |
| `hooks` | いいえ | この Subagent に限定されたライフサイクル Hooks（`PreToolUse` / `PostToolUse` / `Stop`） |

**`model` 解決の 4 段階の優先順位チェーン**：`CLAUDE_CODE_SUBAGENT_MODEL` 環境変数 > 呼び出しごとの `model` パラメータ > Frontmatter の `model` フィールド > メイン会話のモデル。

**`permissionMode` の優先ルール**：親側で `bypassPermissions` が設定されている場合、Subagent 側から上書きすることはできません。また、親側が `auto` モードを使用している場合、Subagent は `auto` モードを継承し、自身の `permissionMode` フィールドは無視されます。その際、分類器は親セッションと同一の block/allow ルールで Subagent のツール呼び出しを評価します。

**`memory` の 3 段階スコープ**：

| レベル | 保存先 | 特徴 |
|------|----------|------|
| `user` | `~/.claude/agent-memory/<name>/` | グローバル設定として全プロジェクトで共有 |
| `project` | `.claude/agent-memory/<name>/` | バージョン管理でき、チームで共有可能 |
| `local` | `.claude/agent-memory-local/<name>/` | Git にコミットせず、個人のローカル環境のみで使用 |

`memory` を有効化すると、Subagent には自動的に Read / Write / Edit ツールが付与され、`MEMORY.md` の先頭 200 行または 25KB（先に到達した方）がコンテキストとして自動読み込みされます。あわせて上限超過時に `MEMORY.md` を整理するよう指示が付与されるため、Subagent は複数セッションにわたって知識を蓄積できます。公式ではバージョン管理で共有しやすい `project` スコープをデフォルトとして推奨しています。

**`mcpServers` の 2 つの記述形式**：

```yaml
# インライン定義：この subagent に限定し、起動時に接続・完了時に切断
mcpServers:
  - playwright:
      type: stdio
      command: npx
      args: ["-y", "@playwright/mcp@latest"]

# 文字列参照：親セッション既存の MCP 接続を共有
mcpServers:
  - github
```

インライン定義は特定の Subagent だけで使いたい MCP サーバーに適しており、メイン会話のコンテキスト消費を抑えられます。一方、文字列参照は親セッションで既に確立済みの接続をそのまま共有します。

### 2.3 呼び出し方法・実行モード・代表的なパターン

#### 3 つの呼び出し方法

**1. 自然言語（Claude が委譲の要否を判断）**：プロンプト内で Subagent に言及すると、Claude が `description` フィールドをもとに委譲すべきかを判断します。

```text
Use the test-runner subagent to fix failing tests
```

**2. @-mention（実行を保証）**：`@` を入力してオートコンプリートから Subagent を選択することで、指定した Subagent を確実に実行できます。

```text
@"code-reviewer (agent)" look at the auth changes
```

手動で入力することも可能で、ローカルの Subagent は `@agent-<name>`、プラグインの Subagent は `@agent-<plugin-name>:<agent-name>` で指定します。プラグインの Subagent はオートコンプリート上で `<plugin-name>:<agent-name>` と表示されます。

**3. `--agent` フラグ（セッション全体を置き換え）**：Subagent のシステムプロンプトがデフォルトの Claude Code システムプロンプトを完全に置き換え、セッション全体がその Subagent のコンテキストで動作します。

```bash
claude --agent code-reviewer
```

`.claude/settings.json` でデフォルトとして設定することも可能です。

```json
{
  "agent": "code-reviewer"
}
```

#### フォアグラウンド vs バックグラウンド

| 特性 | フォアグラウンド Subagent | バックグラウンド Subagent |
|------|--------------|---------------|
| 実行方式 | 完了までメインセッションをブロック | 並列実行し、メインセッションをブロックしない |
| 権限の対話 | 権限プロンプトや確認事項がユーザーに届く | 事前承認済みの権限を継承し、未承認操作は自動拒否 |
| 確認事項への対応 | ユーザーと対話可能 | ツール呼び出しは失敗するが Subagent 自体は継続 |
| トリガー方法 | デフォルト動作、または "run in foreground" を指示 | "run in background" を指示、または Frontmatter で `background: true` を設定 |
| 切り替え | 実行中に Ctrl+B を押してバックグラウンドへ移行 | — |

バックグラウンドタスクを無効化するには、以下の環境変数を設定します。

```bash
export CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1
```

#### 代表的なパターン

**1. 出力ボリュームの大きい処理の分離**：テストランナーを独立したコンテキストで動かし、要約だけをメイン会話へ返すことで、大量のテスト出力によるメインコンテキストの汚染を防ぎます。

**2. 並列リサーチ**：複数の Subagent を同時に起動してコードベースの異なるモジュールをそれぞれ独立して調査させ、最後に結果を集約します。

**3. Subagent のチェーン連携**：coordinator 役の Subagent が複数の専用 Subagent を順番に呼び出し、マルチステップのワークフローを完遂させます。

```yaml
---
name: coordinator
description: Coordinates work across specialized agents
tools: Agent(worker, researcher), Read, Bash
---
```

ここでの `Agent(worker, researcher)` という構文により、coordinator が生成できる Subagent を `worker` と `researcher` の 2 種類だけに制限しています。括弧なしで `Agent` と書いた場合はあらゆる種類の Subagent を生成できます。逆に `tools` から `Agent` を完全に省略すると、そのエージェントは一切の Subagent を生成できません。なお、この制限が有効なのは `claude --agent` でメインスレッドとして実行されるエージェントのみです。Subagent 自身はさらに子 Subagent を生成できないため、Subagent 定義内で `Agent(agent_type)` を指定しても無効となります。

#### Hooks 設定

Subagent の Hooks には 2 つのレイヤーがあります。

**Frontmatter 内**（この Subagent のみに適用）：

| イベント | トリガーのタイミング |
|------|----------|
| `PreToolUse` | Subagent がツールを使用する直前 |
| `PostToolUse` | Subagent がツールを使用した直後 |
| `Stop` | Subagent の完了時（自動的に `SubagentStop` へ変換） |

**`settings.json` プロジェクトレベル**（グローバル適用）：

| イベント | Matcher | トリガーのタイミング |
|------|---------|----------|
| `SubagentStart` | Agent type name | 任意の Subagent が実行を開始したとき |
| `SubagentStop` | Agent type name | 任意の Subagent が実行を完了したとき |

```json
{
  "hooks": {
    "SubagentStart": [
      {
        "matcher": "db-agent",
        "hooks": [
          { "type": "command", "command": "./scripts/setup-db-connection.sh" }
        ]
      }
    ]
  }
}
```

特定の Subagent を無効化したい場合は、`settings.json` で `permissions.deny` と `Agent(name)` を組み合わせるか、CLI フラグで指定します。

```json
{
  "permissions": {
    "deny": ["Agent(Explore)", "Agent(my-custom-agent)"]
  }
}
```

```bash
claude --disallowedTools "Agent(Explore)"
```

#### Skills や /btw との違い

| メカニズム | 実行場所 | ツールアクセス | 適用シーン |
|------|----------|----------|----------|
| **Subagent** | 独立したコンテキストウィンドウ | 制限可能 | 大量出力の処理、ツール制限、コスト制御 |
| **Skills** | メインセッションのコンテキスト内 | 親セッションから継承 | メインコンテキスト上で使う再利用可能なプロンプト |
| **/btw** | 既存のコンテキストを参照 | ツールアクセスなし | 新たな操作を伴わない既存内容の素早い確認 |

Subagent は親会話の Skills を継承しないため、必要な Skills は Frontmatter に明示的に列挙する必要があります。

#### 再開可能な Subagent

通常、実行のたびに新しいインスタンスとまっさらなコンテキストが作成されますが、ゼロからやり直すのではなく既存の Subagent の作業を続けたい場合は、Claude に再開を指示できます。再開された Subagent はそれまでの会話履歴をすべて保持したまま、前回の停止地点から処理を継続します。

Subagent が完了すると、Claude は agent ID を取得します。`SendMessage` ツール（`CLAUDE_CODE_SUBAGENT_MODEL` 環境変数と agent teams の有効化が必要）の `to` フィールドにこの agent ID を指定することで再開できます。停止済みの Subagent が `SendMessage` を受け取るとバックグラウンドで自動的に再開されるため、新たな `Agent` 呼び出しは不要です。

トランスクリプト（transcript）はメインセッションとは独立して永続化されます。メイン側がコンパクション（圧縮）されても Subagent には影響せず、セッション再起動後も同じセッションを再開すれば作業を継続できます。自動クリーンアップ周期は `cleanupPeriodDays` 設定で制御されます（デフォルトは 30 日）。トランスクリプトファイルのパスは `~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl` です。

自動コンパクションはデフォルトで約 95% の容量に達すると発火します。`CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` 環境変数に低い値（例：`50`）を設定すれば、より早い段階でトリガーできます。コンパクションのイベントはトランスクリプトファイルに記録され、`preTokens` フィールドに圧縮前のトークン使用量が残ります。

### 2.4 公式サンプル詳細解説

#### コードレビュアー：読み取り専用 + 構造化出力

```yaml
---
name: code-reviewer
description: Expert code review specialist. Proactively reviews code for quality, security, and maintainability. Use immediately after writing or modifying code.
tools: Read, Grep, Glob, Bash
model: inherit
memory: project
---

You are a senior code reviewer ensuring high standards.
As you review code, update your agent memory with patterns,
conventions, and recurring issues you discover.

When invoked:
1. Run git diff to see recent changes
2. Focus on modified files
3. Begin review immediately

Provide feedback organized by priority:
- Critical issues (must fix)
- Warnings (should fix)
- Suggestions (consider improving)
```

このサンプルにはいくつかの設計ポイントが詰まっています。`tools` に読み取り系ツール（Read / Grep / Glob / Bash）だけを与えて Edit / Write を外しているため、コードを読むだけで改変はできません。`memory: project` によりレビューを重ねるごとにコードベースのパターンや規約を蓄積でき、出力も Critical / Warnings / Suggestions の 3 段階で構造化されています。

#### デバッガー：編集可能 + 一貫したワークフロー

```yaml
---
name: debugger
description: Debugging specialist for errors, test failures, and unexpected behavior. Use proactively when encountering any issues.
tools: Read, Edit, Bash, Grep, Glob
---

You are an expert debugger specializing in root cause analysis.

When invoked:
1. Capture error message and stack trace
2. Identify reproduction steps
3. Isolate the failure location
4. Implement minimal fix
5. Verify solution works

Focus on fixing the underlying issue, not the symptoms.
```

`code-reviewer` と比べると、`debugger` には `Edit` ツールが追加されています。バグ修正のためにコードを書き換える必要があるためです。ワークフローも「診断 → 原因特定 → 修正 → 検証」と一貫した流れになっています。

#### データサイエンティスト：ドメイン特化 + model ルーティング

```yaml
---
name: data-scientist
description: Data analysis expert for SQL queries, BigQuery operations, and data insights. Use proactively for data analysis tasks and queries.
tools: Bash, Read, Write
model: sonnet
---

You are a data scientist specializing in SQL and BigQuery analysis.

When invoked:
1. Understand the data analysis requirement
2. Write efficient SQL queries
3. Use BigQuery command line tools (bq) when appropriate
4. Analyze and summarize results
5. Present findings clearly
```

ここでは `model: sonnet` を指定してタスクを Sonnet モデルへルーティングしています。最上位の推論能力までは不要なデータ分析タスクでコストを抑えるのに有効です。公式の更新版では description もより具体的になっており、SQL と BigQuery のユースケースに絞り込んでクエリ効率とコスト管理を強調しています。

#### データベースクエリ検証：Hook による条件制御

```yaml
---
name: db-reader
description: Execute read-only database queries
tools: Bash
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/validate-readonly-query.sh"
---

You are a database analyst with read-only access.
Execute SELECT queries to answer questions about the data.
```

検証スクリプト `validate-readonly-query.sh` は以下のとおりです。

```bash
#!/bin/bash
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

if [ -z "$COMMAND" ]; then
  exit 0
fi

if echo "$COMMAND" | grep -iE '\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE)\b' > /dev/null; then
  echo "Blocked: Write operations not allowed. Use SELECT queries only." >&2
  exit 2
fi

exit 0
```

このサンプルは単純な `tools` 制限よりはるかに強力です。Bash ツール自体は開放しつつ、`PreToolUse` Hook で実行直前にコマンド内容を検査し、SELECT クエリのみを許可しています。`tools` / `disallowedTools` が制御できるのは「Bash を使えるかどうか」までですが、Hook を使えば「Bash の中で何を実行してよいか」まで踏み込んで制御できます。

---

## 3. hippo の実践ノウハウ

> 💬 hippo：以下は、実際に運用する中で踏んだ落とし穴と実践ノウハウです。

### 単一責任が第一原則

Subagent を使い始めた頃、コードレビューもテスト実行もドキュメント作成もこなす「オールインワン型」の設定をいくつか作っていました。ところがその結果、Claude がどのタイミングでどれを呼び出すべきか迷うようになり、呼び出しタイミングがぶれ、出力品質も不安定になってしまいました。

そこで単一責任の原則に沿って、`test-runner`（テスト実行専用）、`changelog-writer`（チェンジログ更新専用）、`code-reviewer`（コードレビュー専用）へと分割しました。肝になるのは `description` に "Use proactively after code changes" のような表現でトリガー条件を明記することです。これだけで Claude の判断精度がぐっと上がります。

### memory によるセッション横断の知識蓄積

`code-reviewer` に `memory: project` を設定すると、レビューのたびにコードベースのパターンやチーム規約、頻出する問題点を `MEMORY.md` へ書き溜めてくれます。数回のイテレーションを経るだけで、プロジェクト特有のスタイルやアンチパターンを「記憶」してくれるようになり、レビュー品質が目に見えて向上しました。

この機能は、繰り返し実行され、かつドメイン知識を蓄積する価値が高い Subagent に特によく合います。一方、`changelog-writer` のような単発処理に近いタスクには `memory` は不要です。

### 使い分け戦略：メイン会話 vs Subagent vs Skill

| シーン | 選択 | 理由 |
|------|------|------|
| 手早くバグを 1 件直す | メイン会話 | 頻繁なやり取りが必要で、コンテキストを共有したい |
| テストスイート全体を実行する | Subagent | 大量の出力が発生し、欲しいのは要約だけ |
| 再利用可能なレビューチェックリスト | Skill | メインコンテキスト上で動作し、ツールとコンテキストを共有できる |
| 以前の議論をさっと振り返る | /btw | ツール不要で、既存内容の確認だけで済む |

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：Hooks リファレンス](/ja/2026/03/27/ai-tools/official-docs/hooks/)
- 次の記事：[公式ドキュメント精読：MCP を通じて Claude Code をツールに接続する](/ja/2026/03/18/ai-tools/official-docs/mcp/)

---

*本記事は [Subagents - Claude Code Docs](https://code.claude.com/docs/ja/sub-agents) の精読をもとにまとめています*

*最終更新：2026-04-09*
