---
title: "Agent Harness 実践：引継ぎと並列開発"
date: 2026-12-10 09:20:00
updated: 2026-12-10 16:25:00
tags:
  - ワークフローと入門
  - マルチ Agent オーケストレーション
  - Claude Code
  - Hooks と自動化
categories:
  - AI ツールシリーズ
series: harness-engineering
series_index: 2
description: "長期間タスクと並列開発の実践ガイド：6 ステップ引継ぎ、3 役割 Sprint 協業、Git Worktree 並列、主要 CLI/SDK 設定早見表と障害復旧ランブックを整理。"
cover: /img/harness-engineering/02-workflow-cover.webp
---

[Agent Harness 構築：規約・隔離・Hooks](/ja/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/) に沿ってディレクトリ・規約・サンドボックスを整えたあと、いざ複数日にわたる開発を Coding Agent で進めると、決まって次の 4 つの壁に当たります。新しいセッションが昨日の文脈を引き継げないこと、コンテキストが埋まりかけたときに圧縮すべきかリセットすべきか迷うこと、2 つのタスクを並列で動かすとファイルを上書きし合うこと、そしてプロセス異常終了や作業崩れのあとどう復旧するかです。

本記事では、日々のタスク運用でよく使う実践パターンを整理します。前半で単一セッションの引継ぎ、3 役割分割、Git Worktree による並列開発を解説し、後半に主要 CLI / SDK の最小設定と障害復旧ランブックをまとめました。

<!-- more -->

---

## 1. 単一セッションの 6 ステップループ：コールドスタートから引継ぎまで

セッションをまたぐ開発では、新しいウィンドウのコンテキストは空の状態から始まります。ここで「昨日の続きをやって」とだけ投げると、テストを飛ばしたり、一度に十数ファイルを触って中途半端な差分を残したりしがちです。

Anthropic は 2025 年 11 月の長期タスク実践で、前回のディスク 3 点セット（`init.sh`、`feature_list.json`、`claude-progress.txt`）をそのまま使い、毎回のセッションを次の 6 ステップに固定して 1 機能ずつ進める運用を採用しています。

| ステップ | やること | 対応コマンド / ファイル | 完了基準 |
| :--- | :--- | :--- | :--- |
| 1. 状況把握（Orient） | 作業ディレクトリ・直近コミット・引継ぎログを確認 | `pwd`、`git log -n 5 --oneline`、`claude-progress.txt` と `feature_list.json` を読む | 前回の到達点と残りの `passes: false` 項目を把握 |
| 2. ベースライン確認（Verify） | ローカル環境とメイン系統が壊れていないか検証 | `./init.sh` + 最小ヘルスチェック | ベースライン正常を確認してから着手（壊れていれば先に修復） |
| 3. 1 件だけ着手（Pick One） | `passes: false` から 1 項目だけ選ぶ | 対象の feature ID と検収手順を固定 | 一度に 1 機能へ集中し、欲張らない |
| 4. E2E 検証（E2E） | 型チェック・単体テスト・ブラウザ実機確認を実行 | `typecheck` / `test` + `@playwright/mcp` | 画面操作とアサーション全通過後に `passes` を `true` へ更新 |
| 5. アトミックコミット（Commit） | 今回分の変更だけをきれいにコミット | `git add <files> && git commit -m "..."` | 作業ツリーをクリーンにし、個別ロールバック可能に保つ |
| 6. 引継ぎ記録（Handoff） | 変更点・検証結果・残課題を書き残す | `claude-progress.txt` 末尾へ追記 | 次のセッションが読むだけで即再開できる状態にする |

ステップ 4 のフロントエンド検証では、フルページのスクリーンショットを何度もモデルへ渡すより、`@playwright/mcp` でページのアクセシビリティツリー（Accessibility Tree）を読む方が Token を大幅に節約でき、クリックやフォームのアサーションも安定します。

コールドスタート前に、まずターミナルで状況把握とベースライン確認を通しておきます。

```bash
pwd && git status -s && git log -n 5 --oneline
tail -n 20 claude-progress.txt
./init.sh
```

続いて、初回プロンプトで Agent に 6 ステップの進行を明示します。

```text
今回のセッションは以下の 6 ステップを厳守して進めてください：
1. pwd、git status、git log -n 5 --oneline を実行し、claude-progress.txt と feature_list.json を読む。
2. ./init.sh を実行してローカルベースラインを確認し、既存の回帰エラーがあれば先に修正する。
3. feature_list.json から passes: false の高優先度機能を 1 件だけ選んで実装する。
4. 実装後に型チェック・単体テストを走らせ、@playwright/mcp で steps に沿った E2E 検証を全通過させてから passes を true に更新する。
5. 明確な粒度でアトミックな Git コミットを 1 件作成する。
6. claude-progress.txt 末尾に今回の変更、検証結果、未解決リスクを追記する。
```

引継ぎログは長文にする必要はなく、次の 4 行フォーマットで十分機能します。

```text
[2026-12-10 10:45] feature=AUTH-014 status=done commit=a3f91c2
verified: typecheck passed; vitest 42/42 passed; @playwright/mcp refresh flow passed
next: AUTH-015 (multi-device session kickout)
notes: マルチデバイス強制ログアウトは Redis TTL に依存するため、着手前に init.sh でローカル Redis が起動済みか確認すること
```

### コンテキストが埋まりかけたとき：その場圧縮か、ハードリセットか？

| 観点 | その場圧縮（Compaction） | ハードリセット＋ディスク引継ぎ（Hard Reset） |
| :--- | :--- | :--- |
| 実行方法 | Claude Code の `/compact`、OpenCode の `compaction.buffer`（例：`"20%"` や `20000`） | `claude-progress.txt` と Git コミットを確定し、新規セッションを開く |
| メリット | 現在の思考の流れを保ったまま続行でき、再ウォームアップ不要 | エラーのノイズや迷走した慣性を完全に断ち切れる |
| コスト | 圧縮を繰り返すと序盤の細部や制約が抜け落ちる | 新規セッション立ち上げ時にディスクファイルを読み直す必要がある |
| 選ぶタイミング | 同じ機能の実装中で、方向性もぶれていないとき | 次の独立機能へ移るとき、複数回修正に失敗したとき、モデルが雑に終わらせ始めたとき |

日々の運用で分かりやすい判断基準が 1 つあります。Agent がテストを省略し始めたり、急いで「完了」を宣言したり、同じエラーを 3 ラウンド連続で直しきれなかったりしたら、もう `/compact` は使いません。現状をコミット（または不要な差分を破棄）して `claude-progress.txt` を書き、新しいセッションへ切り替える方が圧倒的に早く片付きます。

---

## 2. 長期タスクの 3 役割分割：Planner / Generator / Evaluator

1〜2 時間で終わる独立した機能であれば単一セッションで十分です。しかし、複数日にまたがる開発や複数画面・UI の完成度が問われるアプリでは、単体 Agent だと「ウィンドウ上限が近づくと雑に切り上げる」「自分で実装して自分で採点すると甘くなる」という 2 つの問題が出やすくなります。

Anthropic Labs（2026 年 3 月）は敵対的な検証構造を取り入れ、長期タスクを 3 つの独立した役割に分割しました。

- `Planner`：1〜4 文のラフな要件を構造化された仕様へ広げ、プロダクト範囲とマイルストーンを整理する（実装の細部までは早期に固定しない）。
- `Generator`：現在の Sprint だけに集中し、実装・ビルド・基本的なセルフチェックを行う。
- `Evaluator`：完全に独立した新しいコンテキストで起動し、実装側の会話履歴は見ずに `@playwright/mcp` で実画面を操作して採点する。

3 役割の期待値を揃える要が、着手前に書き出す **Sprint Contract（スプリント契約）** です。各 Sprint の開始時に `Generator` が検証可能な振る舞い一覧を作成し、`Evaluator` が境界ケースの検査項目を補強して、双方が合意した検収基準のもとで実装に入ります。

状態遷移は次の通りです。

{% mermaid %}
stateDiagram-v2
    [*] --> Planner: 1-4 文の要件を入力
    Planner --> SprintContract: 構造化仕様を出力
    SprintContract --> Generator: DoD 検収契約を合意
    Generator --> Evaluator: 動作するビルドを提出
    Evaluator --> Generator: 不合格 / 欠陥リスト返却
    Evaluator --> SprintContract: 合格 / 次 Sprint へ移行
    Evaluator --> [*]: 全マイルストーン完了
{% endmermaid %}

フロントエンドや操作性の高いアプリに対して、Anthropic Labs は `Evaluator` に 4 つの採点軸を設けました。テンプレート感を避けるためデザイン品質（Design Quality）と独創性（Originality）に高い重みを置き、作り込み（Craft）と機能完全性（Functionality）でレイアウト崩れ・反応しないボタン・コンソールエラーを検出します。4 軸すべてを通過して初めて合格とし、1 つでも未達なら再現記録付きで差し戻します。

ただし、この分割方式は相応のコストがかかります。役割間の往復で Token 消費と所要時間が大きく増えるため、小規模なバグ修正やスクリプト作成、要件を探っている段階では単一セッションのままで構いません。要件境界が固まり、1 ラウンドの開発が半日以上かかり、実画面での回帰確認が必要な段階になってから 3 役割へ切り替えるのが現実的です。

---

## 3. Git Worktree によるマルチタスク並列実行

2 つの Agent を同時に走らせて別々の要件を進めると、たいてい最初にディレクトリ競合を踏みます。未コミット変更の上書き、`git index.lock` エラー、ローカル開発サーバーのポート衝突などが頻発します。

確実な対策は、**Git Worktree** でタスクごとに独立した作業ディレクトリとブランチを切り、ローカルサーバーのポートも分けること（例：`PORT=3001`、`PORT=3002`）です。主要 3 ツールでの設定方法は次の通りです。

### 1. Claude Code

Claude Code は `--worktree`（短縮 `-w`）をネイティブサポートしており、デフォルトで `.claude/worktrees/<name>/` に隔離されたワークツリーを作成します。

```bash
# ログインリファクタと請求エクスポートそれぞれに独立 worktree セッションを起動
claude --worktree feature-auth
claude -w feature-billing-export
```

スクリプトや夜間バッチに組み込む場合は `-p` 非対話モードを使い、最大ターン数と予算上限を必ず固定します（`--max-turns` と `--max-budget-usd` はいずれも `-p/--print` モードで有効です）。

```bash
claude -p \
  --permission-mode acceptEdits \
  --max-turns 8 \
  --max-budget-usd 2.00 \
  "現在の worktree で auth モジュールの単体テストを補完し npm test で検証すること"
```

Claude Code には現在 6 つの権限モードがあります（最新一覧は `claude --help` を参照）。リスク水準に応じて選びます。

| 権限モード | 動作概要 | 適したシーン |
| :--- | :--- | :--- |
| `plan` | 読み取り専用で調査と設計案のみ出力し、ファイルや状態は変更しない | 初めてのコードベース調査、高リスクなリファクタ前の設計確認 |
| `manual`（旧称 `default`） | ファイル書き込みやコマンド実行のたびに人間が確認 | コアロジック変更、引き継いだばかりのリポジトリ |
| `acceptEdits` | ファイル編集は自動許可し、危険なシェルコマンドのみ確認 | 日常のメイン開発 |
| `auto` | セーフティ分類器が高リスク操作を自動判定して遮断 | 中〜低リスクの半自動イテレーション |
| `dontAsk` | `allow` ホワイトリスト内のツールのみ許可し、それ以外は一律拒否 | CI パイプライン、厳格なホワイトリスト運用 |
| `bypassPermissions` | すべての権限確認をスキップ | オフラインコンテナや使い捨てサンドボックス限定（ホスト環境では厳禁） |

### 2. OpenAI Codex CLI

Codex CLI は「サンドボックス境界」と「承認ポリシー」を別オプションとして提供しており、日常の並列開発ではワークスペース書き込み限定モードへ簡単に固定できます。

```bash
# 現在の worktree 内のみ書き込み許可し、対話確認を無効化
codex --sandbox workspace-write --ask-for-approval never

# 非対話の単発実行を行い、出力された SESSION_ID を控える
codex exec --sandbox workspace-write "注文 CSV エクスポートの文字コード不具合を修正し単体テストを追加"

# 中断後や 2 ラウンド目の修正では SESSION_ID で再開し、要約をファイルへ出力
codex exec resume <SESSION_ID> -o /tmp/codex-export-summary.md "最新の CI エラーをもとに境界ケースを補完"
```

毎回の指定漏れを防ぐため、デフォルト境界は `~/.codex/config.toml` に書いておくのが安全です。

```toml
# ~/.codex/config.toml
sandbox_mode = "workspace-write"      # 選択肢: read-only | workspace-write | danger-full-access
approval_policy = "on-request"        # 主な指定: on-request | never（詳細制御は [approval_policy.granular] を使用）
```

### 3. Cursor

Cursor で複数 Agent を並列運用する際のポイントは 2 つあります。新規 worktree 作成時の環境変数・依存パッケージ同期と、セキュリティ Hook がタイムアウトした際に素通しさせない設定です。

リポジトリに `.cursor/worktrees.json` を置き、`$ROOT_WORKTREE_PATH` 経由で `.env.local` のコピーと依存インストールを自動化します。

```json
{
  "setup-worktree": [
    "cp \"$ROOT_WORKTREE_PATH/.env.local\" .env.local || true",
    "npm ci --prefer-offline"
  ]
}
```

あわせて `.cursor/hooks.json` を用意し、`beforeShellExecution` で `failClosed: true` と `timeout` を指定します。これにより、ガードスクリプト自体が異常終了・タイムアウトしても既定でコマンドを遮断できます。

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

## 4. 主要オープンソース・プログラマブル Harness 早見表

Agent を CI/CD ボットに組み込んだり、人間承認のために日をまたいで一時停止させたり、ツール群やシステムプロンプトを自前で完全制御したい場合は、プログラマブル SDK やオープンソースランタイムを使います。代表的な 4 方式の比較は次の通りです。

| 方式 | 位置づけ | ステップ数 / コスト制限 | 承認・安全機構 | 向いている用途 |
| :--- | :--- | :--- | :--- | :--- |
| **Claude Agent SDK** | 公式プログラマブルランタイム | `max_turns` + `max_budget_usd` | `allowed_tools`、`permission_mode`、`PreToolUse`（`allow`/`deny`/`ask`/`defer`） | 社内自動化パイプライン、PR 自動化ボット |
| **LangChain DeepAgents** | LangGraph ベースの状態機械 Harness | `recursion_limit` | `interrupt_on` による一時停止 + `Command(resume=...)` + Checkpointer 永続化 | 長時間の承認待ち、プロセス再起動をまたぐ再開 |
| **OpenCode** | オープンソース端末 Coding Harness | `agents.build.steps` + `compaction.buffer` | `opencode.json` の順序付き `permissions` 配列 + 組込み `doom_loop` 検知 | セルフホスト、マルチモデル切替、宣言的なチーム設定 |
| **Pi Coding Agent** | 超軽量・高拡張カーネル（`pi.dev`） | プラグインで独自定義 | 組込みツール 4 種のみ + `< 1,000` token プロンプト + TS 拡張フック | 肥大化した組込みプロンプトを避け、必要最小限で組みたい場合 |

それぞれの最小構成スニペットを掲載します。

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
        prompt="src/billing/ 配下の未カバー分岐を確認し単体テストを追加してください",
        options=options,
    ):
        print(message)

asyncio.run(run_task())
```

細粒度のコマンド制御を行いたい場合は、`PreToolUse` フック内で内容に応じて `allow`・`deny`・`ask`・`defer` を返し、高リスク操作を業務側の承認フローへ委譲できます。

### 2. LangChain DeepAgents（Python）

開発時は `MemorySaver()` で一時停止と再開の動作を確認し、本番運用では `SqliteSaver` または `PostgresSaver` へ切り替えます。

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

# remove_file 呼び出し時に自動一時停止してチェックポイントを保存
result = agent.invoke({"messages": [("user", "廃止済みの旧認証スクリプトを削除してください")]}, config=config)

# 人間の承認後、同じ thread_id を指定して処理を再開
final_result = agent.invoke(
    Command(resume={"decisions": [{"type": "approve"}]}),
    config=config,
)
```

### 3. OpenCode（`opencode.json`）

現行の `https://opencode.ai/config.json` スキーマ（順序付き `permissions` ルール配列＋`agents`。旧式の `permission` オブジェクト記法は deprecated）に沿った設定例です。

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

> 注記：`compaction.buffer` にはパーセント文字列（例：`"20%"`）と整数トークン数（例：`20000`）のどちらも指定できます。旧バージョンの OpenCode を使っている場合は旧式の `permission` オブジェクト形式へ戻してください。

### 4. Pi Coding Agent（TypeScript 拡張）

Mario Zechner による Pi Coding Agent（`pi.dev`）は組込みツールを 4 つ（`read`・`write`・`edit`・`bash`）に絞り、システムプロンプトを `1,000` tokens 未満に抑えた上で、拡張機能や安全ガードをすべて TypeScript 拡張で差し込む設計です。

```typescript
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "run_filtered_test",
    description: "モジュール名を指定して単体テストを実行し失敗要約のみ返す",
    parameters: { type: "object", properties: { target: { type: "string" } }, required: ["target"] },
    async execute(_id, params) {
      // プロジェクトのテストを実行し、コンテキスト節約のため失敗アサーションのみ返却
      return { content: [{ type: "text", text: `Tested ${params.target}` }] };
    },
  });

  pi.on("tool_call", async (event) => {
    if (event.toolName === "bash" && /rm\s+-rf\s+\//.test(String(event.input.command))) {
      return { block: true, reason: "危険な再帰削除コマンドの実行は禁止されています" };
    }
  });
}
```

---

## 5. 障害と復旧の早見ランブック（Runbook）

方向が崩れたり接続が切れたり Hook が異常終了したりしたときは、荒れた現場へ指示を積み増さず、症状ごとに次の手順で切り戻します。

| 症状 | 主な原因 | 対処手順 | 注意点 |
| :--- | :--- | :--- | :--- |
| ファイル破損やコンテキスト汚染 | 試行錯誤のゴミ差分が溜まり、ノイズが初期制約を上書き | 軽微なら該当差分を巻き戻し。汚染が深い場合は作業ツリーを掃除してハードリセット | Claude Code の `/rewind`（`Esc` 2 回押し）は**組込み `Write`/`Edit` の変更のみ巻き戻し、Bash の副作用は戻さない**。Bash でファイルや DB を触った場合は `git reset` / `git checkout` か worktree ごと作り直す |
| プロセス異常終了や API タイムアウト | マシンのスリープ、レート制限、ネットワーク瞬断 | Codex は `codex exec resume <SESSION_ID>`、DeepAgents は `SqliteSaver`/`PostgresSaver`＋同一 `thread_id`、Claude Agent SDK は `resume` / `resume_session_at`（TS SDK は `resumeSessionAt`）で再開 | 再開前に必ず `git status` を確認し、クラッシュ瞬間に書きかけで残ったファイルがないか調べる |
| 無限ループ（Doom Loop） | 同じ箇所を 3 ラウンド連続で編集して同じエラーを繰り返す | `LoopDetectionMiddleware` や OpenCode の `doom_loop`（`effect: "ask"`）で停止させ、現状をメモしてハードリセット | 「もっとよく考えて」と追い打ちしても改善しない。同一会話で粘るほど泥沼化する |
| ステップ数や費用の暴走 | 無人実行タスクに上限がなく、フルビルドを繰り返す | まずプロセスを停止し、`--max-turns`、`--max-budget-usd`、`recursion_limit`、`agents.build.steps` を設定 | `-p` や `exec` でバックグラウンド実行するスクリプトには必ず予算上限を付ける |
| 安全 Hook のタイムアウト素通し | ガードスクリプトのハング、依存不足、終了コードの誤り | `failClosed: true` と `timeout` を設定し、遮断規約（Claude Code は `exit 2`＋`stderr` 出力）を再確認 | `failClosed: true` 未設定だと、タイムアウト時にそのまま通過させるツールがある |

---

**関連記事**

- [Agent Harness エンジニアリング・目次](/ja/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness 最適化：Evals・不正対策](/ja/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/)
- [Claude Code の超能力エンジン：Agent Harness を深く理解する](/ja/2026/03/31/ai-tools/claude-code-harness-engineering/)
