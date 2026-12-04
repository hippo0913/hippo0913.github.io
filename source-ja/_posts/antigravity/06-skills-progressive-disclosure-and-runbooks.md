---
title: Skills：SKILL.md の段階的読み込みとカスタムワークフローパッケージ
date: 2026-11-28 18:30:00
updated: 2026-11-28 18:30:00
tags:
  - Antigravity
  - Gemini
  - Skills と Plugins
categories:
  - Antigravity 実践
series: antigravity
series_index: 6
description: Google Antigravity Skills の段階的開示（Progressive Disclosure）メカニズム、ディレクトリ構造と優先度探索チェーンを解説。ローカル内蔵の 16 個の Skill と個人 Skill ディレクトリの実測をもとに、再利用可能なプロジェクト向けワークフローパッケージを実践的に構築します。
cover: /img/antigravity/06-skills-cover.webp
---

前回の記事で Rules について解説した際、1 つの明確な制約に触れました。常駐ルール全体で 20,000 トークンの予算を共有し、1 ファイルあたり 24 KB を超えると警告なしに切り詰められる、という点です。ルール設計において筆者が繰り返し強調しているのは、**リリース前チェック、データベースマイグレーション、障害切り分けといった多段階の SOP（標準作業手順）を `AGENTS.md` に詰め込んではいけない**、ということです。

理由はいたってシンプルです。普段ちょっとした画面の文言を修正するだけのときに、200 行ものデータベースロールバック手順はまったく不要です。それでも常駐ルールに置いたままにしておくと、新しいセッションを開くたびにそのまま丸ごとコンテキストに流し込まれてしまいます。トークン予算を無駄に消費するだけでなく、本当に重要なコーディング規約まで薄まってしまいます。

Antigravity では、こうした「普段は使わないが、いざというときは決まった手順一式を実行する」ノウハウを独立した仕組みとして切り出しています——それが **Skills** です。本記事では、公式の `skills` / `json_configs` ドキュメントと筆者ローカル環境の `agy v1.5.19` におけるディレクトリ実測をもとに、Skills がどのようにトークンを節約し、どう探索され、どう書けば実戦で機能するのか、そして実際に踏んだ落とし穴まで一挙に解説します。

<!-- more -->

![Skills の 3 層段階的開示と 5 段階探索優先度](/img/antigravity/06-skills-progressive-map.webp)

---

## 1. なぜ Rules だけでは足りず、Skills を切り出す必要があるのか

同じく Agent に向けて Markdown で指示を書く仕組みであるため、Antigravity を使い始めたばかりの方の多くは Rules、Skills、Plugins のどれを作るべきか迷いがちです。

3 つを同じ表に並べて比較すると、それぞれの境界は驚くほど明確になります。

| 種別 | 代表的なパス | 読み込み方式 | 適用シーン |
| :--- | :--- | :--- | :--- |
| **Rules** | `AGENTS.md` / `.agents/rules/*.md` | 常駐、またはパス・条件で発火。20k の Rules 予算を消費 | 常に逸脱を防ぎたい制約、コードスタイル、モジュール境界 |
| **Skills** | `skills/<name>/SKILL.md` | 3 層の段階的開示。普段は 1〜2 行のサマリーのみ露出し、必要時に読み込み | 多段階の運用手順書（Runbook）、障害調査・リリース・マイグレーション手順 |
| **Plugins** | `plugins/<name>/plugin.json` | プラグインパッケージ単位で一括有効化・無効化・配布 | 関連する Skills + Rules + Hooks + MCP を 1 パッケージにまとめて複数リポジトリで再利用 |

一言で Rule と Skill を区別するなら、次のようになります。
- **Rule は「規律（ルール）」**：どんな作業をしていても、そのディレクトリに入った瞬間、あるいは該当ファイルを触る限り常に守るべき決まりごとです（例：「過去のマイグレーションファイルを直接変更しない」「デフォルトで日本語で回答する」など）。
- **Skill は「手順書（Runbook）」**：普段は引き出しにしまっておき机の上を占有しません。ユーザーがリリース、PR レビュー、データベースマイグレーションを依頼したときにだけ Agent がこの手順書を開き、ステップに沿ってスクリプト実行・リファレンス参照・受け入れ検証を行います。

---

## 2. 段階的開示（Progressive Disclosure）：数百行のマニュアルも普段はわずか 1〜2 行

Skills の最大の価値は、**段階的開示（Progressive Disclosure）**と呼ばれる設計にあります。1 回のスキル呼び出しを 3 層のオンデマンド読み込みに分割し、システムプロンプトへすべてを一気に流し込まないようにしています。

1. **第 1 層（常駐サマリー）**：セッション起動時、Antigravity はマウント済み各 Skill の `name`、`description`、`SKILL.md` の絶対パスだけを短いリストにまとめてプロンプトへ組み込み、**本文は一切読み込みません**。リファレンス資料込みで数百 KB ある Skill でも、普段コンテキスト内で消費するのは 1〜2 行（数十トークン程度）だけです。
2. **第 2 層（オンデマンド展開）**：入力欄で明示的に `/<skill-name>` を指定するか、モデルがユーザーの依頼内容と照合して特定の `description` が該当すると判断したときに初めて、`read_file` を能動的に呼び出して該当する `SKILL.md` の全文を読み込みます。
3. **第 3 層（深層のオンデマンド参照）**：長大なプロトコル仕様は `references/` へ、複雑なコマンド群は `scripts/` へ、テンプレートは `resources/` へ、サンプルコードは `examples/` へ分離しておきます。モデルは `SKILL.md` 内の特定ステップに到達したときにだけ、リンクを辿って必要なサブドキュメントを読んだりスクリプトを実行したりします。マニュアル全体のうち通らなかった分岐は、1 バイトたりともコンテキストに入りません。

筆者ローカルの `agy v1.5.19` に内蔵されている `agy-customizations` 自身を対象に、`wc -l -c` で実測したバイト数を見てみましょう。

- 通常の起動時に注入される `name` + `description` + パス：**約 280 バイト**
- 該当時に読み込まれるメイン入口の `SKILL.md`：**109 行 / 5,598 バイト**
- 付随する 6 本の詳細ドキュメント（`hooks.md` 15.5 KB、`json_configs.md` 4.9 KB、`plugins.md` 4.7 KB、`mcp_servers.md` 3.4 KB、`skills.md` 2.6 KB、`rules.md` 1.8 KB）の合計は実に **32,954 バイト**

たとえば「Skill の書き方を教えて」と尋ねただけなら、モデルは 5.6 KB の `SKILL.md` を読んだあと 2.6 KB の `skills.md` だけを取得し、15.5 KB の `hooks.md` には一切触れません。カスタマイズ機能の話題が出ない通常のセッションでは、この計 38 KB のドキュメント群が消費するのはわずか 280 バイトのメタデータだけです——コンテキスト消費を 99% 以上削減できています。

発火からオンデマンド展開までの全体フローは次のとおりです。

{% mermaid %}
flowchart TD
    U["ユーザーがタスク要件を入力、または /skill-name を直接実行"] --> L1["第 1 層：常駐 Skill サマリーをスキャン<br/>(name + description + SKILL.md のパスのみ)"]
    L1 --> M{"明示的な指定または description が一致したか？"}
    M -- "不一致" --> N["すべての Skill 本文をスキップし、通常どおり処理"]
    M -- "一致" --> L2["第 2 層：read_file で SKILL.md 全文を読み込み"]
    L2 --> S{"手順に外部資料やスクリプトが必要か？"}
    S -- "詳細の確認が必要" --> R["第 3 層：必要に応じて references/ や examples/ を読み込み"]
    S -- "チェック実行が必要" --> SC["第 3 層：scripts/ のカプセル化スクリプトを実行"]
    S -- "手順ガイドのみ" --> V
    R --> V["SKILL.md の受け入れ基準に沿って結果を検証"]
    SC --> V
    V --> O["根拠付きの結論または修正案を出力"]
{% endmermaid %}

---

## 3. 標準ディレクトリ構造と `SKILL.md` の Frontmatter 規約

規約に沿った Skill は、必ず `skills/` 配下に独立したディレクトリとして配置します。

```text
skills/<skill_name>/
├── SKILL.md          # 必須：メイン指示と YAML frontmatter
├── scripts/          # 任意：実行可能な補助スクリプト（Shell / Python など）
├── references/       # 任意：詳細なリファレンス、エラーコード表、チェックリスト
├── examples/         # 任意：設定例やリファレンス実装
└── resources/        # 任意：テンプレートファイル、静的素材
```

`SKILL.md` の先頭には必ず YAML frontmatter を記述します。コアフィールドは非常にシンプルに抑えられています。

```markdown
---
name: release-preflight
description: >-
  Run pre-release checks before cutting a production tag or deploying a service.
  Use when the user asks to prepare a release, verify changelog/version bumps,
  or run pre-deploy verification. Do not use for routine local commits or draft PRs.
metadata:
  icon: verified
---

# Release Preflight Runbook

1. 環境とワークスペースの検証スクリプトを実行：[verify.sh](./scripts/verify.sh)
2. 環境変数やデータベース変更がある場合は、必要に応じて [checklist.md](./references/checklist.md) を確認する
```

特に書き間違いやすい 3 つのポイントを押さえておきましょう。

1. **`name`（必須）**：グローバルに一意な識別子です。小文字英数字とハイフン（kebab-case）で統一し、ディレクトリ名と一致させておくことを推奨します。スラッシュコマンドを実行するときや競合を調査するときに一目で対応関係が分かります。
2. **`description`（必須・最重要フィールド）**：モデルがこの手順書を開くべきかどうかを判断する材料は、**すべてこの説明文にかかっています**。公式では**三人称**で記述し、**「何をするか＋いつ発火するか＋いつ使ってはいけないか」**の 3 点を明確に書き切ることを推奨しています。「とても便利なリリース支援ツール」といった曖昧な表現は避け、具体的な発火条件と境界を明記しましょう。
3. **`metadata`（任意）と相対パスリンク**：UI 表示を想定した一部の Skill には `metadata` ブロックが含まれます。たとえばローカル内蔵の `mcp-app-development/SKILL.md` では `metadata.icon: handyman` が宣言されています。本文から同梱スクリプトやリファレンスを参照する際は、標準の相対パス Markdown リンク（例：`[prepare.sh](./scripts/prepare.sh)`）をそのまま使えば十分です。モデルは `SKILL.md` の絶対パスをすでに把握しているため、スクリプトの位置を正確に解決できます。

---

## 4. 探索パス、5 段階の優先度とローカルディレクトリ実測

Antigravity の Skill 探索ロジックは Rules と同じ系譜にありますが、内蔵 Skill に関して「明示的マウント」という制約が 1 つ加わっています。同名 Skill が競合した場合（たとえばプロジェクト側とグローバル側の両方に `code-review` がある場合）は、**高優先度が低優先度をそのまま上書き**します。

公式の `agy-customizations` ドキュメントに基づく、高優先度から低優先度への 5 段階は次のとおりです。

| 優先度 | ソース階層 | 探索パス / 設定方式 | 説明 |
| :--- | :--- | :--- | :--- |
| **P1** | ワークスペース上位探索 | `CWD → ... → .git` 経路上の `.agents/skills/*/SKILL.md` | CWD に近いほど高優先度。`.agent/`、`_agents/`、`_agent/` とも互換 |
| **P2** | ワークスペース宣言型設定 | `.agents/skills.json` | デフォルト外ディレクトリを明示的にマウント。`entries` + `inherits` + フィルタに対応 |
| **P3** | グローバルディレクトリ探索 | `~/.gemini/config/skills/`（および互換の `~/.agents/skills/`） | ローカル全ワークスペースで共通利用。有効化済みプラグイン内の `skills/` も同時読み込み |
| **P4** | 内蔵 Skills | `~/.gemini/antigravity-cli/builtin/skills/` | クライアント同梱。**ディレクトリ全件スキャンではなく、Agent 設定に応じて明示的にマウント** |
| **P5** | グローバル宣言型設定 | `~/.gemini/config/skills.json` | ローカル独自の共有ディレクトリを接続。優先度は最も低い |

{% note info %}
**P4 内蔵 Skills に関する実測の裏付け**：筆者ローカルの `agy v1.5.19` 環境で `ls ~/.gemini/antigravity-cli/builtin/skills/` を実行すると、全部で **16 個**の内蔵 Skill（`agy-customizations`、`antigravity_guide`、`automation`、`conversations`、`generative_ui`、`mcp-app-development`、`migrate-agent-settings`、`migrate-workflows`、`native_swarm`、`permissioned-github`、`plugin`、`run-workflow`、`swarm_monitor`、`swarm_narrator`、`swarm_pane`、`ui-plugin-navigation`）が確認できます。しかし通常のターミナルセッションでは、16 個すべてがシステムプロンプトへ詰め込まれるわけではなく、現在の Agent 設定で必要なサブセット（`agy-customizations`、`antigravity-guide`、`conversations`、`run-workflow` など）だけがマウントされます。これがドキュメントで強調されている「ディレクトリ全件スキャンではなく名前指定マウント」の実態です。
{% endnote %}

以下は、筆者の Linux 開発マシン上で実際に有効化されている Skills ディレクトリ構成の実測結果です。

![ローカル内蔵・カスタム Skills ディレクトリと SKILL.md 構造の実測](/img/antigravity/06-skills-layout-demo.webp)

4 種類のソースがそれぞれ綺麗に棲み分け、互いに干渉していないことが分かります。
- **ローカル内蔵（16 個）**：`~/.gemini/antigravity-cli/builtin/skills/` に配置され、カスタマイズガイド、ワークフローオーケストレーション、MCP App 開発、マルチ Agent の Swarm 協調などをカバーします。
- **個人グローバルカスタム**：`~/.gemini/config/skills/browser-tab-group/` にあり、`SKILL.md` はわずか 34 行（2,642 バイト）。セッションタイトルを取得してブラウザ拡張のリダイレクト URL を組み立てる処理は `scripts/session-tab-url.py` にカプセル化されており、典型的な「薄い手順書＋厚いスクリプト」構成です。
- **ツール横断の互換ディレクトリ**：`~/.agents/skills/` 配下の `code-review`（29 行）、`debug-root-cause`（30 行）、`git-commit`（25 行）はいずれも 1.2〜1.7 KB 以内に収まっており、普段の負荷はほぼゼロです。
- **プラグイン同梱 Skills**：ローカルの `abc` プラグインをインストールして有効化すると、`~/.gemini/config/plugins/abc/skills/` 配下の `accept`、`config`、`connect`、`copy` の 4 つのスキルが自動的に利用可能リストへ統合され、手動コピーは不要です。

---

## 5. プロジェクト Skill をゼロから構築する（モノレポ共有と `/learn` による定着を含む）

規約を読むだけでは実務に落とし込みにくいので、ここからは業務リポジトリへそのままコピーして使える **`db-migration-check`** Skill を実際に作ってみましょう。データベース変更のコミット前やリリース前に、自動チェックを行うための Skill です。

### 1. ディレクトリ構成

```text
.agents/skills/db-migration-check/
├── SKILL.md
├── scripts/
│   └── verify.sh
└── references/
    └── checklist.md
```

### 2. メインファイル `SKILL.md`（軽量な入口＋明示的な受け入れ基準）

```markdown
---
name: db-migration-check
description: >-
  Review and verify SQL database migration files before merging or deploying.
  Use when the user creates, edits, or audits files under migrations/, asks to
  check schema changes, or prepares a release involving DB changes. Do not use
  for read-only SQL queries or ORM model refactors with no migration diff.
---

# Database Migration Check

## Steps

1. Run the static checker against changed migration files:
   [verify.sh](./scripts/verify.sh)
   - If the script exits non-zero, stop and inspect every reported file and line.
2. Check rollback safety and lock impact:
   - For high-risk operations (`ALTER TABLE` on core tables, index builds, column drops),
     read [checklist.md](./references/checklist.md) before approving.
3. Verify locally:
   - Run the project's migration dry-run / up-and-down test against a local test DB,
     confirming zero errors and clean `git status`.

## Done Criteria

- Report exact command output from `verify.sh` and the local dry-run.
- Classify findings as Blocker / Warning with `file:line` references.
- Never claim safe if `verify.sh` or dry-run was skipped.
```

### 3. カプセル化スクリプト `scripts/verify.sh`（カレントディレクトリ依存を排除）

```bash
#!/usr/bin/env bash
set -euo pipefail

# リポジトリルート基準で指定し、異なるサブディレクトリからの呼び出し時のパス不整合を防ぐ
REPO_ROOT="$(git rev-parse --show-toplevel)"
MIG_DIR="${REPO_ROOT}/migrations"

if [ ! -d "$MIG_DIR" ]; then
  echo "ERROR: migrations/ directory not found at ${MIG_DIR}" >&2
  exit 2
fi

CHANGED="$(git -C "$REPO_ROOT" diff --name-only -- migrations/ || true)"
if [ -z "$CHANGED" ]; then
  echo "OK: no modified migration files in working tree."
  exit 0
fi

FAIL=0
while IFS= read -r relpath; do
  [ -f "${REPO_ROOT}/${relpath}" ] || continue
  if grep -Ein 'DROP[[:space:]]+(TABLE|COLUMN)|TRUNCATE[[:space:]]+TABLE' "${REPO_ROOT}/${relpath}"; then
    echo "BLOCKER: destructive DDL detected in ${relpath}" >&2
    FAIL=1
  fi
done <<< "$CHANGED"

exit "$FAIL"
```

### 4. 長大な詳細ルールは `references/checklist.md` に逃がす

テーブルロックの影響度ランク表、大規模テーブルへのカラム追加時のデュアルライト手順、各データベースバージョンごとのオンライン DDL 互換性メモなどは、すべて `references/checklist.md` にまとめておきます。通常の新規テーブル追加や小規模な変更であれば、モデルは `verify.sh` を走らせるだけで完了でき、この数百行のリファレンス表を読む必要は一切ありません。高リスクな DDL に遭遇したときだけ、ステップ 2 に従ってコンテキストへ取り込みます。

公式ガイドが示す 4 つのベストプラクティスと照らし合わせると、この例はすべて的確に押さえています。
- **段階的開示**：メインファイルは 35 行未満に抑え、大きな資料は `references/` へ分離しています。
- **複雑なコマンドのスクリプト化**：チェックロジックを `scripts/verify.sh` に固定することで、モデルがその場でエスケープ漏れしやすい正規表現パイプラインを手書きせずに済みます。
- **明示的な検証ステップ**：終了コードによる判定、ローカルでの dry-run、そして「未実行のまま安全と報告してはならない」という報告ルールまで明文化しています。
- **一般常識を書かない**：SQL の基礎や `git diff` の使い方をモデルに教えるのではなく、自分たちのチーム固有のチェックゲートだけを書いています。

### 5. `.agents/skills.json` によるチーム・モノレポ共有

大規模なモノレポでは、各サブサービスごとにコピーを持つのではなく、共通スキルをリポジトリ上位の `tools/agents/skills/` に集約するのが一般的です。そのような場合はリポジトリの `.agents/skills.json` で宣言するだけで済みます。

```json
{
  "inherits": [
    {
      "path": "../platform-standards/skills.json",
      "include_only": ["db-migration-check", "release-preflight"],
      "exclude": ["legacy-deploy"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/skills",
      "exclude": ["experimental-.*"]
    }
  ]
}
```

実測で確認しておきたいパス解決ルール（`docs/json_configs.md` より）をいくつか挙げます。
- `entries` に指定したディレクトリはデフォルトで**1 階層のみスキャン**され（`<entry>/<skill_name>/SKILL.md`）、無制限に再帰探索はされません。
- `path` は絶対パス（`/` 始まり）、ホームディレクトリパス（`~/` 始まり）、相対パス（まず宣言元のドットディレクトリ配置先を基準に解決し、見つからなければリポジトリルートへフォールバック）に対応しています。
- サブディレクトリからセッションを起動した場合、CWD からリポジトリルートまでの経路上にあるすべての `.agents/skills.json` が有効になるため、チームメンバーは `git pull` するだけですぐ利用できます。

### 6. ゼロから手書きしたくない？ `/learn` で後から抽出・定着させる

Skill を最も効率よく作るコツは、机上でゼロからひねり出すことではなく、**まず複雑なタスクを一度通しで成功させてから、`/learn` で逆算して Skill に抽出する**ことです。

たとえば今日 30 分かけて Agent と一緒に「Docker イメージのビルド → テストレジストリへプッシュ → K8s Pod ログの確認 → ヘルスチェックエンドポイントの検証」という一連の流れを通し、その途中で環境変数の罠を 2 つ踏み、起動引数も 1 回修正したとします。問題が解決したらセッションをすぐ閉じずに、そのまま `/learn` を実行してみてください。直前に検証を通過した有効な手順と落とし穴の境界を、そのまま `.agents/skills/<name>/SKILL.md` に整理してくれます（必要に応じてコマンドも `scripts/` に切り出してくれます）。あとは生成された `description` と受け入れ基準を少し微調整するだけで、次にチームの誰かが同じリリース調査に当たったとき、一言で手順一式を再利用できるようになります。

---

## 6. Skill 作成で踏みやすい 5 つの落とし穴

1. **`description` が広すぎる、または曖昧すぎる**
   「開発者が良いコードを書きバグを修正するのを支援する」といった書き方をすると、通常の会話ターンごとに誤発火して本文を無駄に読んでしまいます。逆に専門用語ばかりでユーザーが実際に使う頻出ワード（PR、diff、migration、リリースなど）が入っていないと、モデルがいつまで経ってもマッチできません。**対処法**：三人称で具体的な発火フレーズを 2〜3 個明記し、さらに `Do not use for ...` の一文を添えて非対象（ネガティブ境界）をはっきり切り分けましょう。
2. **あらゆるドキュメントを 1 つの巨大な `SKILL.md` に詰め込む**
   書き足していくうちにエラーコード一覧、過去事例、API フィールド表までメインファイルに貼り込んでしまい、600 行級に膨れ上がると段階的開示のメリットが完全に失われます。**対処法**：`SKILL.md` は「目次＋手順の骨格」（100 行以内を推奨）に徹し、半画面を超えるリファレンス資料はすべて `references/` に切り出してオンデマンドリンクにしましょう。
3. **スクリプト内でカレントワーキングディレクトリ基準の相対パスをハードコードする**
   リポジトリルートでは問題なく動いた `./migrations` や `./scripts/helper.py` も、ユーザーが `services/order/` サブディレクトリで `agy` を起動した途端に `No such file or directory` で失敗します。**対処法**：同梱リソースの参照にはスクリプト内で `SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"` を使い、リポジトリルートの取得には `git rev-parse --show-toplevel` を使いましょう。
4. **「やり方」だけ書いて「検証方法」と「失敗時の扱い」を書かない**
   1-2-3 の実行手順しかなく検証シグナルが定義されていないと、モデルが途中でエラーに遭遇しても「たぶん大丈夫そう」と自己判断してそのまま作業を切り上げがちです。**対処法**：重要な各ステップの後ろに、機械的に判定できる検証アクション（非ゼロ終了コードで即停止、特定ログキーワードの確認、dry-run 実行）と明確なロールバック・中断条件を必ず付けましょう。
5. **MCP や Hooks もセットで複数リポジトリへ配布したいのに、Skill ディレクトリだけをバラバラにコピーし続ける**
   手順を教える Skill に加えて、外部 API を叩く専用 MCP Server や、誤操作を防ぐ `PreToolUse` Hook まで一体で必要なワークフローは、`.agents/skills/` だけではチーム全員の環境をワンクリックで揃えにくくなります。このような複合要件が出てきたら、1 つの完全な **Plugin** としてパッケージ化し配布すべきタイミングです。この仕組みについては本シリーズ第 9 回で詳しく解説します。

{% note warning %}
**権限境界に関する注意**：Rules と同様、Skill もあくまでプロンプト層のガイドラインであり、権限ファイアウォールではありません。スクリプト内にリソース削除、本番ブランチへのプッシュ、本番 DB 変更といった高リスク操作が含まれる場合、`SKILL.md` に「事前にユーザーへ確認すること」と書くだけでは不十分です。ツール実行前に強制的にインターセプトするには、次回解説する `hooks.json` が必要になります。
{% endnote %}

---

## シリーズナビゲーション

- 目次：[Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)
- 前の記事：[Rules：`AGENTS.md` / `GEMINI.md` の階層探索とコンテキスト予算](/ja/2026/11/28/antigravity/05-rules-agents-md-and-budget/)
- 次の記事：[Hooks：`hooks.json` によるライフサイクルインターセプトとパラメータ書き換え](/ja/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)
