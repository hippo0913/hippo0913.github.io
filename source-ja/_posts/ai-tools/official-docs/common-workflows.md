---
title: "公式ドキュメント精読：よくあるワークフロー"
date: 2026-03-25 10:00:00
updated: 2026-04-09 01:30:00
tags:
  - Claude Code
  - ワークフローと入門
categories: [AI ツールシリーズ]
series: claude-code
series_index: 7
description: "Claude Code 公式ドキュメント「よくあるワークフロー（Common Workflows）」を精読し、新規コードベースの理解、Plan Mode、Thinking Mode、Git Worktrees による並列開発、カスタムスラッシュコマンドなど 12 種類の日常開発シナリオを実践的に解説します。"
cover: /img/covers/claude-workflow.webp
source_url: https://code.claude.com/docs/ja/common-workflows
---

> 💬 hippo：本記事は Claude Code 公式ドキュメント精読シリーズの 1 本です。Common Workflows は私が最も頻繁に参照するページであり、「Claude にこの作業をどう頼めばいいだろう？」と迷ったとき、答えはだいたいここに書かれています。

---

## 1. このドキュメントの内容

Common Workflows（よくあるワークフロー）は、Anthropic 公式がまとめた Claude Code の日常活用ガイドです。「初めて触るプロジェクトを引き継いだ直後」から「Claude を CI パイプラインに組み込む」まで、16 種類の開発シナリオを網羅しています。

端的に言えば、このドキュメントが解決する核心的な課題は**「実際の開発現場で、どうすれば Claude Code を効率よく使いこなせるか」**です。単に「質問を投げる」といった抽象論ではなく、シナリオごとに具体的なプロンプトと操作手順が示されています。

本記事では、16 個のシナリオから特に深掘りする価値の高い 5 つを厳選して詳しく解説し、残りのシナリオは表で手短に整理します。

<!-- more -->

---

## 2. 公式チュートリアルの精読

### 2.1 新しいコードベースを理解する

新しいプロジェクトに参画した直後、最も早く全体像をつかむ方法は Claude に「地図を描いてもらう」ことです。公式が推奨する質問の進め方は**「広く始めて徐々に絞る」**アプローチです。まず全体のアーキテクチャを尋ね、そのあと具体的なモジュールへと掘り下げていきます。

```bash
# ステップ 1：全体像を把握
claude
> give me an overview of this codebase
> explain the main architecture patterns used here

# ステップ 2：特定機能のコード箇所を特定
> find the files that handle user authentication
> how do these authentication files work together?
> trace the login process from front-end to database
```

さらに公式では、プロジェクト固有の用語集を Claude に生成させることも推奨しています。金融や医療など、業務ドメインに馴染みがないプロジェクトでは特に有効です。

### 2.2 Plan Mode：先に設計してから手を動かす

Plan Mode（プランモード）は、Claude を読み取り専用の状態にしてコードを先に分析させ、実装計画を立ててから作業に進むためのモードです。公式では次の 3 つの適用シナリオが明示されています。

- **マルチステップ実装**：多数のファイルに変更が及ぶ機能の実装
- **コード探索**：手を動かす前に既存コードを徹底的に調査したいとき
- **インタラクティブ開発**：Claude と対話しながら方向性を詰めていきたいとき

**起動方法は 3 通りあります：**

```bash
# 方法 1：起動時に直接指定
claude --permission-mode plan

# 方法 2：headless モード（スクリプト向け）
claude --permission-mode plan -p "Analyze the auth system and suggest improvements"

# 方法 3：セッション中に Shift+Tab を 2 回押す
# Normal Mode → Auto-Accept Mode → Plan Mode
```

**デフォルトモードとして設定する場合：**

```json
// .claude/settings.json
{
  "permissions": {
    "defaultMode": "plan"
  }
}
```

Plan Mode では、Claude が `AskUserQuestion` を使って積極的に質問を投げかけ、要件を確認してから計画を作成します。いきなり「計画を書いて」と頼むよりもはるかに精度が高く、こちらの本当の意図を汲み取ったうえで提案してくれます。

**計画承認時の自動命名**：提案された計画を承認すると、Claude は計画内容に基づいてセッション名を自動で付与します。この名前はプロンプトバーやセッション選択画面に表示されます。あらかじめ `--name` や `/rename` で名前を設定している場合は、計画を承認しても上書きされません。

### 2.3 Thinking Mode：Claude に深く思考させる

拡張思考（Extended Thinking）はデフォルトで有効になっており、Claude は回答を生成する前に内部で推論を行います。`Ctrl+O` を押して詳細表示モードに切り替えると、グレー表示の思考プロセスを確認できます。

**主な設定一覧：**

| 対象 | 設定方法 | 説明 |
|---|---|---|
| 推論の努力レベル（Effort） | `/effort` コマンド、`/model` メニュー、または環境変数 `CLAUDE_CODE_EFFORT_LEVEL` | Opus 4.6 / Sonnet 4.6 の思考の深さを制御 |
| `ultrathink` キーワード | プロンプトの任意の位置に含める | そのターンだけ最高の努力レベルを適用。単発の高度なタスクに最適 |
| 切り替えショートカット | `Option+T`（macOS）/ `Alt+T`（Linux） | 現在のセッションにおける思考機能のオン・オフを切り替え |
| グローバルのデフォルト値 | `/config` メニュー | `~/.claude/settings.json` の `alwaysThinkingEnabled` に保存 |
| トークン予算の上限 | 環境変数 `MAX_THINKING_TOKENS` | 思考トークン数を制限。`0` を指定すると完全に無効化 |

Opus 4.6 と Sonnet 4.6 は**適応型推論（Adaptive Thinking）**に対応しており、設定された努力レベルに応じてモデルが思考トークンを動的に割り当てるため、手動で上限を決める必要はありません。これら 2 つのモデルでは、`MAX_THINKING_TOKENS` は `0`（完全無効化）を設定した場合、または `CLAUDE_CODE_DISABLE_ADAPTIVE_THINKING=1`（固定予算へフォールバック）を設定した場合にのみ有効になります。

**旧モデル**では出力クォータから割り当てられる固定のトークン予算が使われ、モデルごとに上限が異なります。`MAX_THINKING_TOKENS` で制限したり、`/config` やショートカットで完全に無効化したりできます。

```bash
# ultrathink の使用例——プロンプト内の任意の位置にこの語を含めるだけ
> ultrathink analyze the security implications of this authentication refactor
```

### 2.4 Git Worktrees：干渉し合わない並列開発

Worktrees（ワークツリー）を使うと、同一リポジトリの別ブランチを異なるディレクトリにチェックアウトできます。各 Claude セッションが独立したファイル空間を持つため、変更が競合しません。

```bash
# --worktree / -w フラグで自動作成（推奨）
claude --worktree feature-auth    # .claude/worktrees/feature-auth/ を作成
claude -w bugfix-123              # -w は --worktree の短縮フラグ
claude --worktree                 # 名前を省略するとランダム名を自動生成

# 手動作成（より細かい制御が必要な場合）
git worktree add ../project-feature-a -b feature-a
git worktree add ../project-bugfix bugfix-123
cd ../project-feature-a && claude
```

**ベースブランチについて**：Worktree は `origin/HEAD` が指すリモートのデフォルトブランチから作成されます。`origin/HEAD` はクローン時に Git がローカルの `.git` に保存する参照であるため、後からリモートのデフォルトブランチが変更されてもローカル側は古いまま残ります。次のコマンドで同期できます。

```bash
git remote set-head origin -a    # リモートのデフォルトブランチを自動同期
```

**Worktree のクリーンアップ仕様：**

| 状況 | Claude の挙動 |
|---|---|
| 変更なし | worktree とそのブランチを自動削除 |
| 変更またはコミットあり | 保持するか削除するかをユーザーに確認 |
| 孤立した Subagent worktree（クラッシュ・中断による残留） | 起動時に自動クリーンアップ。`cleanupPeriodDays` を超え、かつ追跡対象ファイルへの変更や未プッシュのコミットがないものを削除 |

`--worktree` で作成した worktree は自動では削除されません。Claude セッションの外から手動で片付ける場合は、`git worktree list` と `git worktree remove` コマンドを使用します。

**Subagent でも Worktree による分離が可能**：Claude に「use worktrees for your agents」と指示するか、カスタム Subagent の Front Matter に `isolation: worktree` を追記します。各 Subagent に専用の worktree が割り当てられ、変更がないまま完了すると自動で削除されます。

Git 以外のバージョン管理システム（SVN、Perforce、Mercurial）にも対応しています。`WorktreeCreate` と `WorktreeRemove` の Hooks を設定して独自ロジックを組み込めます。これらの Hook を設定するとデフォルトの Git 処理が置き換わるため、`.worktreeinclude` は処理されなくなります。

並列セッション間での自動連携（タスクやメッセージの共有）が必要な場合は、公式の Agent Teams ドキュメントを参照してください。

#### gitignore 対象ファイルを Worktree へ自動コピーする

Worktree は新規チェックアウトとなるため、`.env` などの未追跡ファイルは含まれません。プロジェクトルートに `.worktreeinclude` ファイルを作成し、`.gitignore` と同じ書式でコピーしたいファイルを列挙します。

```text
# .worktreeinclude
.env
.env.local
config/secrets.json
```

**gitignore の対象になっており、かつ `.worktreeinclude` のパターンにも一致するファイル**のみがコピーされます。`--worktree`、Subagent worktree、デスクトップ版の並列セッションのいずれにも適用されます。

> **注意**：`WorktreeCreate` hook を設定している場合、デフォルト処理が置き換わるため `.worktreeinclude` は無効になります。ファイルコピーは hook スクリプト側で独自に実装してください。

### 2.5 Claude を Unix ツールとして使う

Claude Code はパイプ処理に対応しており、スクリプトや CI にそのまま組み込めます。

```json
// package.json - linter として利用
{
  "scripts": {
    "lint:claude": "claude -p 'you are a linter. please look at the changes vs. main and report any issues related to typos. report the filename and line number on one line, and a description of the issue on the second line. do not return any other text.'"
  }
}
```

```bash
# パイプ操作
cat build-error.txt | claude -p 'concisely explain the root cause' > output.txt
cat data.txt | claude -p 'summarize' --output-format text > summary.txt
```

### 2.6 その他のワークフロー早見表

公式ドキュメントにはほかにも以下のシナリオが掲載されています。表でまとめて確認しましょう。

### 2.7 スケジュールタスク

公式ドキュメントにスケジュールタスク（Scheduled Tasks）の章が新たに追加され、Claude に定期タスクを自動実行させる 4 つの方法が提供されています。

| 方法 | 実行環境 | 適用シナリオ |
|---|---|---|
| クラウドスケジュールタスク | Anthropic マネージドインフラ | PC の電源を落としていても動かしたいタスク。`claude.ai/code` で設定 |
| デスクトップスケジュールタスク | ローカルマシン（デスクトップアプリ経由） | ローカルファイル、ツール、未コミットの変更にアクセスしたい場合 |
| GitHub Actions | CI パイプライン | リポジトリイベントや cron スケジュールと連携させたい場合 |
| `/loop` | 現在の CLI セッション | セッション内での手軽なポーリング。終了すると自動キャンセル |

選び方の指針はシンプルです。永続実行したいならクラウド、ローカルファイルが必要ならデスクトップ、リポジトリ連携なら GitHub Actions、一時的な監視なら `/loop` を選びます。

> 💬 hippo：スケジュールタスクの詳しい使い方は専用の記事にまとめています。[公式ドキュメント精読：スケジュールタスク](/ja/2026/03/27/ai-tools/official-docs/scheduled-tasks/) を参照してください。



| ワークフロー | 主な使い方 | 一言メモ |
|---|---|---|
| バグ修正 | エラーメッセージと再現手順をそのまま Claude に渡す | 情報が具体的であるほど修正が速い |
| リファクタリング | 目標とするパターンと対象範囲を指定する | プロジェクト既存のコードスタイルに合わせてくれる |
| テスト作成 | 検証したい振る舞いを明示し、境界ケースの追加も依頼する | 既存のテストフレームワークに自動で合わせる |
| PR 作成 | 「create a pr」と伝えるか `gh pr create` を使う | セッションが PR に自動で紐づく |
| ドキュメント整備 | 更新したいドキュメントの範囲を指定する | コードコメントと外部ドキュメントの両方に対応 |
| 画像の活用 | スクリーンショットを直接貼り付けて分析させる | UI デバッグに最適 |
| ファイル参照 | `@ファイルパス` で素早くコンテキストに含める | Claude が自力で探す待ち時間を省ける |
| 会話の再開 | `--continue` / `--resume` / `--from-pr <番号>` | `/resume` は検索フィルタ、ショートカットキー、ブランチフィルタに対応 |
| デスクトップ通知 | 長時間タスクの完了時にシステム通知を出す | `Notification` hook で実装可能 |
| Claude の機能を尋ねる | 「can Claude Code create PRs?」のように直接聞く | 内蔵ドキュメントをもとにその場で回答 |
| スケジュールタスク | クラウド / デスクトップ / GitHub Actions / `/loop` の 4 種類 | 用途に応じて選択（クラウドは PC 停止中も稼働、ローカルはファイル参照可） |

---

## 3. hippo の実践ノウハウ

> 💬 hippo：ここからは、私がこれらのワークフローを実際に使って踏んだ落とし穴と実践記録です。

### 3.1 Plan Mode で方向違いの手戻りを防ぐ

以前は複雑な要件でもそのまま Claude に実装させてしまい、8 ファイルも書き換えた後で方針のズレに気づき、ロールバックする羽目になったことがありました。

**現在の運用ルール**：3 ファイル以上にまたがる変更は、一律でまず Plan Mode を開くようにしています。

```bash
claude --permission-mode plan
> I need to add a dark mode toggle. Analyze the current theming system and create a plan.
> What about the third-party chart library components?
```

Plan Mode 上で方向性をしっかりすり合わせてから抜けて実装に移ります。

### 3.2 Worktree で緊急の割り込み対応をさばく

新機能を開発している最中に緊急バグが飛び込んでくることはよくあります。以前は `git stash` → ブランチ切り替え → 修正 → 元のブランチへ戻る → `stash pop` という手順を踏み、たびたびコンフリクトに悩まされていました。

**現在のやり方**：

```bash
# 別ターミナルを開いて完全分離
claude --worktree hotfix-123
> fix the login timeout issue described in ticket #123
```

2 つの Claude インスタンスが完全に独立して動作するため、互いの作業を邪魔しません。

### 3.3 ultrathink でアーキテクチャ意思決定を進める

マイクロサービス分割やデータベース選定のように、複数の観点をトレードオフ評価する必要がある場面では、プロンプトに `ultrathink` を入れています。

```bash
> ultrathink ユーザーシステムをモノリスから独立サービスへ分割する設計案を分析してください。データ整合性、移行コスト、運用の複雑さを考慮すること
```

Claude が最高の努力レベルで推論するため、より網羅的な分析が返ってきます。たとえばキャッシュ選定を行った際は、読み書き性能・メモリ効率・高可用性・運用コストの 4 つの軸で Redis Cluster と Memcached を比較してくれ、自力で資料を調べ回るよりはるかに速く結論を出せました。

### 3.4 スラッシュコマンドでチーム手順を標準化する

プロジェクト内に、チーム共通で使える 2 つのカスタムコマンドを配置しています。

```bash
# .claude/commands/review.md
Review my staged changes:
1. Check for potential bugs
2. Verify error handling
3. Suggest improvements with specific code examples

# .claude/commands/test.md
Write tests for: $ARGUMENTS
Match the existing test patterns in this project.
Focus on edge cases and error conditions.
```

チームメンバーはリポジトリを clone するだけで `/review` や `/test auth.js` をすぐ使えるため、毎回同じプロンプトを打ち直す手間が省けます。

### 3.5 パイプ処理で CI に組み込む

GitHub Actions に自動コードレビューのステップを追加しています。

```yaml
# .github/workflows/review.yml
- name: Claude Code Review
  run: |
    git diff origin/main...HEAD | claude -p '
      Review this diff for security, logic errors, and missing error handling.
      Output a brief summary with file:line references.
    ' --output-format text >> $GITHUB_STEP_SUMMARY
```

PR を出すたびにレビューサマリーが自動で生成されます。

---

## 4. よくある質問

**Q: Plan Mode、Normal Mode、Auto-Accept Mode の違いは何ですか？**

A: これら 3 つのモードは権限レベルが段階的に上がっていきます。

| モード | ファイル読み取り | ファイル変更 | 適用シナリオ |
|---|---|---|---|
| Plan Mode | 可 | 不可 | コード分析、実装計画の作成 |
| Normal Mode | 可 | 確認が必要 | 日常的な開発 |
| Auto-Accept Mode | 可 | 自動実行 | 一括処理、CI 連携 |

`Shift+Tab` でこれら 3 つのモードを順番に切り替えられます。

**Q: Worktree を作成したあと、依存関係の再インストールは必要ですか？**

A: はい、必要です。Worktree は独立したディレクトリとして作られるため `node_modules` などは共有されず、改めて `npm install` を実行する必要があります。

**Q: `ultrathink` と通常の思考モードにはどんな違いがありますか？**

A: `ultrathink` はキーワードであり、プロンプトに含めるとそのターンだけ最高の努力レベルが適用され、Opus 4.6 / Sonnet 4.6 がより多くの思考トークンを割り当てます。通常の思考モードではデフォルトのレベルが使用されます。

**Q: `--continue`、`--resume`、`--from-pr` はどう使い分けますか？**

A: 3 つの再開オプションにはそれぞれ異なる用途があります。

| コマンド | 挙動 |
|---|---|
| `--continue` | 直前の会話をそのまま再開 |
| `--resume` | インタラクティブな選択画面を開く。検索（`/`）、プレビュー（`P`）、名前変更（`R`）、ブランチフィルタ（`B`）に対応 |
| `--from-pr <番号>` | 指定した PR に紐づくセッションを再開 |

セッションはプロジェクトディレクトリ単位で保存されます。`/resume` の選択画面には、同一 Git リポジトリ（worktree を含む）のインタラクティブセッションが表示されます。`claude -p` や SDK 経由で作成されたセッションは一覧に表示されませんが、`claude --resume <session-id>` と指定すれば再開できます。

**ヒント**：複数タスクを並行する場合は、`--name` や `/rename` で分かりやすいセッション名を付けておくと後から探しやすくなります。

**Q: パイプモードの入力に長さ制限はありますか？**

A: 通常の用途であれば十分です。非常に長い入力を扱う場合は、内容を丸ごとパイプで渡すのではなく、プロンプトにファイルパスを書いて Claude 自身に読み込ませることをおすすめします。

---

## 5. まとめ

Common Workflows は Claude Code の中でも特に参照頻度が高いドキュメントの 1 つです。17 種類のワークフローが日常開発の大半のシーンをカバーしており、その中でも優先して身につけるべき 5 つは次のとおりです。

1. **Plan Mode**：複雑な変更の前に計画を立て、方向性の誤りによる大きな手戻りを防ぐ
2. **Thinking Mode + ultrathink**：アーキテクチャ判断や複雑なバグ調査で Claude に深く推論させる
3. **Git Worktrees**：競合しない並列開発を実現し、自動作成・自動クリーンアップも活用する
4. **Unix パイプ連携**：Claude を CI スクリプトに組み込み、自動レビューを実現する
5. **スケジュールタスク**：クラウド実行からセッション内ポーリングまで、4 つの方式を用途別に使い分ける

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：Claude Code ベストプラクティス](/ja/2026/03/24/ai-tools/official-docs/best-practices/)
- 次の記事：[公式ドキュメント精読：Claude がプロジェクトを記憶する仕組み](/ja/2026/03/22/ai-tools/official-docs/memory/)

---

*本記事は [Common Workflows - Claude Code Docs](https://code.claude.com/docs/ja/common-workflows) の精読をもとにまとめています*

*最終更新：2026-04-09*
