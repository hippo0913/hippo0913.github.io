---
title: "公式ドキュメント精読：Agent Skills（スキル拡張）"
date: 2026-03-21 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - Skills と Plugins
categories: [AI ツールシリーズ]
series: claude-code
series_index: 9
description: "Skills は Claude Code のモジュール式機能拡張メカニズムです。SKILL.md ファイルで定義し、Claude が自動認識するかユーザーが手動で呼び出します。本記事では作成フロー、Frontmatter 設定、引数の受け渡し、動的コンテキスト注入、Subagent による分離実行を詳しく解説します。"
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/ja/skills
---

> 💬 hippo：本記事は Claude Code 公式ドキュメント精読シリーズの 1 本です。

---

## 1. Skills とは

Skills（スキル）は、Claude Code におけるモジュール式の機能拡張メカニズムです。考え方はとてもシンプルで、`SKILL.md` ファイルに特定ドメインの知識や操作手順をまとめておくと、Claude が関連する場面で自動的に読み込んで適用してくれます。また、`/skill-name` で手動トリガーすることも可能です。

押さえておきたいポイントは以下の 3 点です。

- **`SKILL.md` 駆動**：各 Skill の実体は Markdown ファイル 1 つです。Claude がそれを自身のツールボックスに取り込み、必要なタイミングで自動的に読み込みます。
- **カスタムコマンドの統合**：旧来のカスタムコマンド（`.claude/commands/`）は Skills に統合されました。既存ファイルは引き続き動作しますが、Skills では複数ファイル構成、呼び出し制御、自動検出など、より豊富な機能が利用できます。
- **オープン標準**：Skills は Agent Skills オープン標準に準拠しています。つまり、同じ Skill ファイルを Claude Code に限らず互換性のある複数の AI ツール間で再利用できます。

<!-- more -->

---

## 2. 公式チュートリアル精読

### 2.1 組み込み Skills と保存場所

Claude Code には 5 つの組み込み（bundled）Skills が標準搭載されており、どのセッションでも利用できます。いずれもプロンプトベース（prompt-based）で実装されており、Claude に詳細な実行手順（プレイブック）を提供します。

| Skill | 用途 | 使用例 |
|-------|------|------|
| `/batch` | 大規模な変更を並列オーケストレーションし、独立した単位に分解してそれぞれ PR を作成する | `/batch migrate src/ from Solid to React` |
| `/claude-api` | Claude API のリファレンス資料を読み込む（Python、TS、Java、Go など） | `anthropic` パッケージのインポート時に自動起動 |
| `/debug` | デバッグログを有効にしてトラブルシューティングを行う | `/debug connection timeout` |
| `/loop` | 指定した間隔でプロンプトを繰り返し実行する | `/loop 5m check if the deploy finished` |
| `/simplify` | 直近で変更したファイルをレビューし、コード品質上の問題を洗い出す | `/simplify focus on memory efficiency` |

**保存場所と優先順位**

Skills は保存場所によって 4 つのレベルに分かれており、優先度の高いレベルが低いレベルを上書きします。

| レベル | パス | 適用範囲 |
|------|------|---------|
| エンタープライズ | マネージド設定で構成 | 組織内の全ユーザー |
| 個人 | `~/.claude/skills/<skill-name>/SKILL.md` | 自分の全プロジェクト |
| プロジェクト | `.claude/skills/<skill-name>/SKILL.md` | このプロジェクトのみ |
| プラグイン | `<plugin>/skills/<skill-name>/SKILL.md` | プラグインを有効化した場所 |

プラグイン由来の Skills は `plugin-name:skill-name` の名前空間を持つため、他レベルの同名 Skill と衝突しません。

**Monorepo での自動検出**

Monorepo 環境では、ネストされた `.claude/skills/` ディレクトリから Claude Code が自動的に Skills を検出します。

```text
my-monorepo/
├── .claude/skills/           # ルートディレクトリの skills
├── packages/
│   ├── frontend/
│   │   └── .claude/skills/   # frontend 専用の skills
│   └── backend/
│       └── .claude/skills/   # backend 専用の skills
```

`packages/frontend/` 配下のファイルを編集しているときは、ルートディレクトリと `frontend` ディレクトリの双方にある Skills が読み込まれます。`--add-dir` で追加したディレクトリ内の Skills も自動読み込みされ、リアルタイム変更検知にも対応しているため、Skill ファイルを編集しても Claude Code を再起動する必要はありません。

### 2.2 Skill の作成と Frontmatter 設定

**作成フローの 3 ステップ：**

```bash
# ステップ 1：Skill ディレクトリを作成
mkdir -p .claude/skills/my-skill

# ステップ 2：SKILL.md を作成（frontmatter + markdown 本文）
# ステップ 3：テスト（自動呼び出し、または /my-skill で手動実行）
```

本番環境へのデプロイを定義した、完全な Skill の例を見てみましょう。

```markdown
---
name: deploy
description: Deploy the application to production
disable-model-invocation: true
---

Deploy $ARGUMENTS to production:

1. Run the test suite
2. Build the application
3. Push to the deployment target
4. Verify the deployment succeeded
```

この例では `disable-model-invocation: true` を指定しているため、Claude が自動でデプロイを実行することはありません。ユーザーが手動で `/deploy` を入力したときだけ実行されるため、誤操作を確実に防げます。

**Frontmatter 全フィールド一覧：**

| フィールド | 必須 | 説明 |
|------|------|------|
| `name` | いいえ | 表示名。小文字英数字とハイフンのみ、最大 64 文字。省略時はディレクトリ名を使用 |
| `description` | 推奨 | 機能と使用タイミングの説明。Claude が自動読み込みを判断する基準になるため必ず記述する |
| `argument-hint` | いいえ | オートコンプリート用のヒント（例：`[issue-number]` や `[filename] [format]`） |
| `disable-model-invocation` | いいえ | `true` にすると Claude による自動呼び出しを禁止し、手動 `/skill-name` のみでトリガーする |
| `user-invocable` | いいえ | `false` にすると `/` メニューから非表示にする。背景知識系の Skill 向け |
| `allowed-tools` | いいえ | Skill 実行中に承認不要で利用できるツール一覧。`Bash(gh *)` のようなワイルドカードに対応 |
| `model` | いいえ | Skill 実行時に使用するモデル |
| `effort` | いいえ | 作業量レベル（`low` / `medium` / `high` / `max`）。セッション設定を上書き |
| `context` | いいえ | `fork` を指定すると、分岐した Subagent の分離コンテキスト内で実行 |
| `agent` | いいえ | `context: fork` 時に使用する Subagent 種別（`Explore` / `Plan` / `general-purpose` / カスタム） |
| `hooks` | いいえ | この Skill のライフサイクルに限定して適用する Hooks 設定 |

**呼び出し制御マトリクス**

2 つの主要な Frontmatter フィールドの組み合わせで、3 通りの呼び出しモードを使い分けられます。

| 設定 | ユーザーから呼び出し可 | Claude から呼び出し可 | 典型的なユースケース |
|------|----------|-------------|---------|
| （デフォルト） | はい | はい | 汎用ツール（自動・手動どちらでも使用） |
| `disable-model-invocation: true` | はい | いいえ | デプロイや削除など危険な操作 |
| `user-invocable: false` | いいえ | はい | 背景知識、コーディング規約 |

**コンテンツ種別の選び方**

Skill に記述する内容は大きく 2 種類に分かれます。**リファレンス型コンテンツ**はコーディング規約や API 設計ルールなどの知識ベースで、インライン実行され現在の対話に直接取り込まれます。一方、**タスク型コンテンツ**はデプロイやコード生成などのステップ実行を伴う作業で、メインセッションのコンテキストを汚さないよう `context: fork` と組み合わせて分離環境で実行するのが一般的です。

### 2.3 引数の受け渡しと動的コンテキスト注入

**文字列置換変数**

| 変数 | 説明 |
|------|------|
| `$ARGUMENTS` | 呼び出し時に渡されたすべての引数 |
| `$ARGUMENTS[N]` または `$N` | インデックス指定で個別の引数を参照（`$0` が 1 番目、`$1` が 2 番目） |
| `${CLAUDE_SESSION_ID}` | 現在のセッション ID。一意な識別子の生成などに利用 |
| `${CLAUDE_SKILL_DIR}` | Skill が置かれているディレクトリパス。同梱スクリプトやファイルの参照に利用 |

たとえば `/migrate-component SearchBar React Vue` を実行した場合、`$0` → `SearchBar`、`$1` → `React`、`$2` → `Vue` に展開されます。

**動的コンテキスト注入**

`` !`command` `` 構文は Skills のキラー機能です。Claude が本文を受け取る**前**にシェルコマンドを実行し、その出力結果でプレースホルダーを置換することで、リアルタイムのデータをプロンプトに注入できます。

```markdown
---
name: pr-summary
description: Summarize changes in a pull request
context: fork
agent: Explore
allowed-tools: Bash(gh *)
---

## Pull request context
- PR diff: !`gh pr diff`
- PR comments: !`gh pr view --comments`
- Changed files: !`gh pr diff --name-only`

## Your task
Summarize this pull request, focusing on:
1. What changed and why
2. Potential risks or issues
3. Suggested improvements
```

実行の流れはこうなります。各 `` !`command` `` が即座に実行される → 標準出力が Skill 本文内のプレースホルダーを置き換える → Claude は実際の PR データを含んだ完全なプロンプトを受け取る。さらに `context: fork` と `agent: Explore` を組み合わせることで、分析全体が分離された読み取り専用 Subagent 内で完結します。

**Skills と Subagents の連携・比較**

| 観点 | Skills | Subagents |
|------|--------|-----------|
| 定義方法 | `SKILL.md` + Frontmatter | `.claude/agents/` 配下の `.md` ファイル |
| 呼び出し方法 | 自動読み込み、または `/name` で手動トリガー | `context: fork` + `agent` フィールドで参照 |
| コンテキスト | デフォルトはインライン、`fork` による分離も可能 | 常に分離コンテキスト内で実行 |
| 適用シーン | 知識注入 ＋ タスクオーケストレーション | 複雑で独立性の高いタスク実行 |
| 権限管理 | `allowed-tools` フィールド | Agent 定義内で指定 |

両者は入れ子で連携させることもできます。Skill から `context: fork` + `agent` で Subagent を呼び出し、その Subagent 側でさらに必要な Skills を読み込むといった構成が可能です。

**権限管理**

`/permissions` を使えば、実行を許可する Skills を細かく制御できます。

```yaml
# すべての Skills を無効化
Skill

# 特定の Skills のみ許可
Skill(commit)
Skill(review-pr *)

# 特定の Skills を拒否
Skill(deploy *)
```

`Skill(name)` は完全一致、`Skill(name *)` は引数付きの前方一致です。Skill のトリガーが多すぎたり、説明文の読み込みが文字数予算を超えたりする場合は、環境変数で上限を引き上げられます。

```bash
export SLASH_COMMAND_TOOL_CHAR_BUDGET=20000
```

---

## 3. hippo の実践ノウハウ

> 💬 hippo：実際のプロジェクトで使ってみて得られた知見を共有します。

### 3.1 プロジェクト単位での Skills 整理

私のブログプロジェクトでは、`.claude/skills/` 配下に `doc-writer`（ドキュメントリライト実行用）、`evaluator`（記事スコアリング用）、`planner`（執筆計画用）など複数の Skill を配置しています。運用を通じて実感したのは保存場所の選び方の重要性です。これらはプロジェクト固有の構造に強く依存しているため、個人レベル（`~/.claude/skills/`）ではなくプロジェクトレベル（`.claude/skills/`）に置いています。こうしておけば、チームで協業する際も他のメンバーがそのまま利用できます。

### 3.2 `context: fork` による分離実行

評価システムの `evaluator` Skill では、`context: fork` とカスタムエージェントを組み合わせて、採点ロジックを分離環境で実行しています。こうすることで、採点処理に伴う大量のファイル読み込みや中間計算がメインの対話コンテキストを汚染せず、メイン側には最終的なスコアと改善提案だけが返ってきます。`context: fork` を導入する前は 1 回採点するたびにメインセッションのトークン消費量が急増していましたが、分離後はこの問題が完全に解消しました。

### 3.3 `allowed-tools` による権限ロック

`doc-writer` Skill には `allowed-tools: Bash(gh *)` を設定してツール権限を絞り込み、Skill が Git 関連の操作しか実行できないようにしています。これにより、評価設定や他のプロジェクトファイルを誤って書き換えるリスクを防いでいます。`/permissions` でのグローバル設定よりもきめ細かく、その Skill がアクティブな間だけ権限が付与され、終了と同時に自動で回収される点が非常に扱いやすいです。

---

## 4. よくある質問（FAQ）

**Q: Skill が自動的にトリガーされない場合はどうすればよいですか？**

`description` フィールドに、ユーザーが普段自然に発話するキーワードが含まれているか確認してください。`What skills are available?` と尋ねれば、Skill が正しく認識されているか確認できます。あるいは、プロンプトの言い回しを `description` の表現に近づけて試すのも有効です。確実に手動制御したい場合は、`disable-model-invocation: true` を付けたうえで `/skill-name` から直接呼び出してください。

**Q: Skills と従来の `.claude/commands/` にはどのような関係がありますか？**

カスタムコマンドは Skills に統合されました。既存の `.claude/commands/` ファイルはそのまま動作しますが、Skills の方が複数ファイル構成、Frontmatter による呼び出し制御、自動検出といった追加機能を備えています。新規プロジェクトでは最初から Skills を使うことをおすすめします。

**Q: Claude がすべての Skills を認識していないようです**

コンテキストに読み込まれる Skill 説明文の文字数予算は動的に決まります（コンテキストウィンドウの 2%、フォールバック時は 16,000 文字）。`/context` を実行し、除外された Skills に関する警告が出ていないか確認してください。上限は環境変数 `export SLASH_COMMAND_TOOL_CHAR_BUDGET=20000` で上書きできます。

---

## 5. まとめ

Skills は Claude Code の中核となる拡張メカニズムです。まずは次の 3 つのポイントを押さえておけば十分に活用できます。

1. **`SKILL.md` + Frontmatter**：1 つのファイルで知識と振る舞いを定義し、Frontmatter で呼び出し方と権限を制御する
2. **動的コンテキスト注入 `` !`command` ``**：プロンプト送信前にシェルコマンドを実行してリアルタイムデータを取り込み、Skill を静的なテキスト以上の存在にする
3. **`context: fork` による分離**：複雑なタスクを Subagent 内で実行し、メイン会話のコンテキストをクリーンに保つ

最初はチームのコーディング規約のようなシンプルなリファレンス型 Skill から始め、慣れてきたら自動デプロイなどのタスク型 Skill へステップアップするのがおすすめです。Skill の出来を左右する最大の要素は `description` の精度です。ここに書く説明が、Claude がいつ Skill を自動読み込みするかを直接決定します。

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：Claude がプロジェクトを記憶する仕組み](/ja/2026/03/22/ai-tools/official-docs/memory/)
- 次の記事：[公式ドキュメント精読：Hooks リファレンス](/ja/2026/03/27/ai-tools/official-docs/hooks/)

---

*本記事は [Agent Skills - Claude Code Docs](https://code.claude.com/docs/ja/skills) の精読をもとにまとめています*

*最終更新：2026-03-31*
