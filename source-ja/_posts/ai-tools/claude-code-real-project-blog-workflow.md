---
title: "Claude Code でブログを執筆・運用する完全ワークフロー：30 本以上の記事を管理する仕組み"
date: 2026-04-07 13:30:00
updated: 2026-04-07 13:30:00
tags:
  - Claude Code
  - エンジニアリング実践
categories:
  - AI ツールシリーズ
series: claude-code-advanced
series_index: 8
description: "1 本の記事執筆からブログ全体の運用管理まで、30 本以上の記事、Skills、Hooks、自動デプロイを組み合わせた Claude Code ブログ運用ワークフローの全体像を紹介します。"
cover: /img/covers/claude-practice.webp
---

「Hooks に関する記事を書いてほしい」——ターミナルでこう入力して 15 分後には、記事が自動で公開されます。アウトラインの確認、本文の執筆、ビルド検証、`git push`、GitHub Actions によるデプロイまで、すべて Claude Code が完結させてくれます。

このブログには 30 本以上の記事がありますが、手動でファイルを作成することも、`hexo generate` を叩くことも、`git push` を実行することもありません。Claude Code に一連の Skills と Hooks の設定を組み合わせることで、執筆から公開までの手順を極限まで短縮しています。

本記事では、私のワークフローを 4 つのレイヤーに分けて解説します。単一記事の執筆手順、品質を担保する仕組み、20 本の記事を一括リライトした方法、そして設定がどのように段階的に進化してきたのかを、そのままコピーして使える設定例とともに紹介します。

<!-- more -->

---

## 技術スタック概覧

まずは全体像を確認してから、各レイヤーを順番に掘り下げていきます。

| レイヤー | ツール | 役割 |
|------|------|------|
| ブログフレームワーク | Hexo 7.3.0 + Butterfly 5.5.4 | Markdown から静的サイトを生成 |
| デプロイ | GitHub Actions | `git push` 後に自動でビルド・公開 |
| 執筆ガイドライン | CLAUDE.md | 文体、タグ付けルール、公開手順を定義 |
| 自動化操作 | 4 つの Skills | 記事の新規作成、シリーズ作成、公開、記事リライト |
| 安全ガードレール | 4 組の Hooks | 危険コマンドのブロック、ビルド検証、スクリーンショット検証、完了通知 |
| 一括処理 | Subagent オーケストレーション | planner → executor → scorer による自動イテレーション |
| 品質評価 | スコアリング設定 + スクリプト | 定量 30% + 定性 70%、70 点未満は自動リライト |

---

## 日常ワークフロー：新しい記事を書く

### 記事の作成：1 つの Skill で骨組みを完成させる

手動で `hexo new` を実行する代わりに、カスタム Skill の `/blog-new-post` を使っています。この Skill の定義ファイルは `.claude/commands/blog-new-post.md` に置いており、コアロジックは次の 4 ステップだけです。

1. タイトルをもとにアウトラインを生成し、**私の確認を待ってから次へ進む**
2. `yarn hexo new "文章标题"` を実行してファイルを作成する
3. CLAUDE.md の執筆スタイルに従って本文と Front Matter を記入する
4. ローカルで `hexo server` による検証を行い、私が「公開」と指示するまで待機する

その中でも Front Matter のテンプレートは固定しており、すべての記事に以下を必須としています。

```yaml
---
title: 記事タイトル
date: 2026-04-07 13:30:00
updated: 2026-04-07 13:30:00
tags:
  - タグ1
categories:
  - カテゴリ名
description: 100 文字以内の記事要約（トップページのカードや SEO の description に表示されます）
cover: /img/covers/カバー画像.webp
---
```

初期は `picsum.photos` でランダムなカバー画像を生成していましたが、外部リンクの不安定さを避けつつテイストの統一と表示速度の向上を図るため、現在はすべてローカルの `/img/covers/*.webp` に移行しています（本記事の Front Matter を参照してください）。このテンプレートを CLAUDE.md に明記しておくことで、Claude は記事作成のたびに厳密に準拠してくれます。

### 本文の執筆：アウトライン先行

私の習慣として、まず Claude にアウトラインを出させ、確認してから本文を書かせるようにしています。信頼していないわけではなく、2,000 文字書き終わった後で方向性のズレに気づくと、修正する方が一から書き直すよりつらいからです。実際の操作はたった 2 文です。

```text
XXX についての記事を書きたいです。まず構成案を出してください。
```

アウトラインを確認した後は、次のように続けます。

```text
この構成案に沿って本文を執筆してください。CLAUDE.md の執筆スタイル規約に従うこと。
```

すると Claude は CLAUDE.md に記載されたスタイルルール（親しみやすいトーン、専門用語の解説、コードブロックの言語指定、導入文の直後に `<!-- more -->` を配置することなど）を自動で参照してくれます。毎回同じ要件を指示し直す必要はありません。

### 公開：コマンド 1 つでリリース

```bash
/blog-publish
```

この Skill の実行フローも非常に明快です。

1. `git status` + `git diff --stat` で変更内容を一覧表示する
2. `yarn hexo clean && yarn hexo generate` でローカルビルド検証を行う
3. 確認後、`git add` → `git commit` → `git push` を実行する

プッシュから約 1 分で GitHub Actions の自動ビルドが完了し、記事が公開されます。

**アイデアから公開まで、全体の所要時間は 15〜30 分**（記事のボリューム次第）です。その間に私が介在するのは、アウトラインの確認と公開の確認という 2 ステップだけです。

---

## 品質保証：Hooks によるセーフティネット

執筆フロー自体はシンプルに見えますが、事故が起きやすいポイントがいくつかあります。そこで活躍するのが Hooks の設定で、大半のトラブルを未然に防いでくれます。まずは `.claude/settings.json` の Hooks 設定全体を見てみましょう。

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{ "type": "command", "command": ".claude/hooks/block-dangerous.sh" }]
      },
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "hexo clean && hexo generate 2>&1 | tail -5 || { echo 'ビルドに失敗したため、コミットを禁止します' >&2; exit 2; }"
        }]
      },
      {
        "matcher": "Edit|Write|MultiEdit",
        "hooks": [{ "type": "command", "command": ".claude/hooks/protect-files.sh" }]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit|MultiEdit",
        "hooks": [{ "type": "command", "command": ".claude/hooks/screenshot-hook.sh" }]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          { "type": "command", "command": ".claude/hooks/notify.sh" },
          { "type": "command", "command": ".claude/hooks/feishu-notify.sh" }
        ]
      }
    ]
  }
}
```

### Hook 1：危険コマンドのブロック

以前、Claude がキャッシュを消そうとして `rm -rf node_modules` を実行しようとしたことがありました。コマンド自体は妥当でも、AI にプロジェクト内で再帰削除を自由に実行させたくはありません。そこで `block-dangerous.sh` ではブラックリストを管理しています。

```bash
DANGEROUS_LIST="
rm -rf|再帰的な強制削除
git push --force|強制プッシュ
git reset --hard|ハードリセット
git clean -fd|未追跡ファイルの削除
DROP TABLE|テーブルの削除
mkfs|ファイルシステムのフォーマット
"

while IFS='|' read -r pattern desc; do
  if echo "$COMMAND" | grep -qE "(^|;|&&|\|\|)\s*${pattern}"; then
    echo "危険なコマンドをブロックしました: $desc — 実行が必要な場合は手動で操作してください"
    exit 2  # exit 2 = ブロック
  fi
done <<< "$DANGEROUS_LIST"
```

この Hook が発火すると、Claude は危険コマンドがブロックされた旨の通知を受け取り、自動的に安全な代替手段へ切り替えます。これまでに少なくとも 3 回の `rm -rf` と 1 回の `git reset --hard` を防いでくれました。

### Hook 2：ビルド検証

毎回 `git commit` を実行する直前に、Hook が自動で `hexo generate` を走らせます。ビルドに失敗すれば、コミットはブロックされます。

実際に踏んだ落とし穴として、ある記事の Front Matter で `tags` フィールドのインデントが 1 段抜けていたことがありました。ローカルでは気づかずそのままプッシュしてしまい、トップページが 404 になったのです。ビルド検証を導入してからは、この種のミスはコミット前に必ず検知されるようになり、少なくとも 5 回は本番障害を未然に防いでいます。

### Hook 3：ファイル保護

`protect-files.sh` は保護対象ファイルのリストを管理し、`.env`、`settings.json`、ロックファイルなどの機密・重要設定を Claude が変更するのを防ぎます。以前 Claude が `yarn.lock` を「最適化」しようとした際も、この Hook がしっかり止めてくれました。

### Hook 4：スクリーンショット検証 + 完了通知

記事を編集すると Puppeteer で自動的にスクリーンショットを撮影し、コミット前にレンダリング結果を目視確認できるようにしています。また、タスク完了時にはデスクトップ通知と Feishu 通知を飛ばすようにしているため、Claude にバックグラウンドで記事を書かせたまま、ターミナルに張り付かずに別の作業を進められます。

### Hooks まとめ

| Hook | 発火タイミング | ブロック対象 | 実際のブロック回数 |
|------|----------|----------|-------------|
| block-dangerous.sh | PreToolUse Bash | `rm -rf`、`git push --force` など | 3 回以上 |
| hexo generate | PreToolUse git commit | ビルドに失敗するコミット | 5 回以上 |
| protect-files.sh | PreToolUse Edit/Write | `.env`、`settings.json` など | 2 回以上 |
| screenshot-hook.sh | PostToolUse Edit/Write | なし（検証専用） | 記事編集のたび |
| notify.sh | Stop（タスク完了時） | なし（通知専用） | タスク完了のたび |

---

## 一括処理：Subagent で 27 本の記事をリライトする

ブログの運用中、最も規模が大きかった作業は 27 本の公式ドキュメント解説記事を一括で精読・リライトするタスクでした。すべて手作業で 1 本ずつ直せば最低でも 2 日はかかりますが、Subagent 構成を使うことで約 2 時間で完了できました。

### オーケストレーションの流れ

`/doc-rewrite` Skill によって、3 層の Agent が連携して動作します。

```text
planner（プランナー）→ executor（実行者）→ scorer（採点者）
```

1. **プランナー（planner）**：対象記事を読み込み、公式ドキュメントの URL から原文を取得して執筆計画を立てる
2. **エグゼキューター（executor）**：計画に従って記事をリライトする（各 Subagent は 1 本だけを担当し、互いに干渉しない）
3. **スコアラー（scorer）**：定量評価（コードブロック数、文字数、設定例の数など）と定性評価（LLM による内容の深さ・コード実用性の審査）を実施する

70 点未満の記事は自動的に次のイテレーションへ進み、最大 3 回まで再実行されます。進捗ファイルには各記事のステータスとスコアが記録されます。

### スコアリング設定

評価基準は `.claude/scoring/profiles/official-doc.yaml` に定義しています。

```yaml
quantitative:
  weight: 0.3
  checks:
    - id: codeBlocks      # コードブロック >= 2 個、20 点
      threshold: 2
      score: 20
    - id: configExamples  # 設定例 >= 1 個、15 点
      threshold: 1
      score: 15
    - id: tables          # テーブル >= 1 個、15 点
      threshold: 1
      score: 15
    - id: wordCount       # 文字数 >= 1000、20 点
      threshold: 1000
      score: 20
    - id: platitudes      # 空疎な表現 <= 0、15 点
      patterns: ['定型表現パターンA', '定型表現パターンB']  # 例：実際の使用時は検出したい空疎な表現パターンに置き換える
      score: 15
qualitative:
  weight: 0.7
  dimensions:
    - id: contentDepth      # コンテンツの充実度、25 点
    - id: codeUsability     # コードの実用性、25 点
    - id: personalExperience # 実体験のリアリティ、20 点
pass:
  threshold: 70
  maxIterations: 3
```

定量スコアが 30%、定性スコアが 70% の重み付けです。定量部分はスクリプトで自動チェックし、定性部分は LLM が各観点ごとに採点します。加重合計が 70 点に満たない場合は自動でリライトが走ります。

### 実績データ

27 本の記事すべてが合格し、平均スコアは 88.6 点でした。

| 指標 | 数値 |
|------|------|
| 対象記事数 | 27 本 |
| 初回合格率 | 100%（27/27） |
| 平均スコア | 88.6 |
| 最高スコア | 93（cli-reference、common-workflows、claude-overview） |
| 最低スコア | 78.3（claude-quickstart） |
| 平均所要時間 | 約 4 分/本 |
| 合計所要時間 | 約 2 時間（手作業なら最低 2 日） |

---

## 設定の進化プロセス

これらの設定は最初からすべて用意していたわけではありません。どの設定も、実際に直面した課題に突き動かされて追加してきたものです。

| フェーズ | きっかけ | 追加した設定 | 解決した課題 |
|------|----------|----------|------------|
| フェーズ 1：最小構成 | ブログ執筆の開始 | CLAUDE.md（10 行） | Claude が文体やプロジェクト構成を把握できない |
| フェーズ 2：自動化 | 4 本書いて面倒になった | 3 つの Skills | ファイル作成・テンプレート記入・コミット＆プッシュの繰り返しが煩雑 |
| フェーズ 3：ガードレール追加 | ビルド失敗コードを 2 回プッシュ | 3 組の Hooks | ビルド失敗による本番 404、Claude が `rm -rf` を実行しかけた事故 |
| フェーズ 4：スケール化 | 20 本以上の記事リライトが必要に | Subagent オーケストレーション + スコアリングシステム | 手作業では遅すぎ、品質もばらつく |

重要な原則は、**最初からフルセットを構築しないこと**です。まずは最小限の CLAUDE.md から始め、課題にぶつかったタイミングで必要な自動化を足していきましょう。フェーズ 1 の 10 行の設定だけでも記事は十分書けますし、それ以降の仕組みはすべて「実際に困ったから」追加したものです。

---

## そのまま流用できるパターン

お使いの静的サイトジェネレーターが Hexo、Hugo、Jekyll のいずれであっても、コアとなるパターンはそのまま流用できます。

### 最小スタート：CLAUDE.md

必須となる設定ファイルはこれだけです。最小テンプレートを載せておきます。

```markdown
# CLAUDE.md

## プロジェクト情報
- フレームワーク：Hexo/Hugo/Jekyll（利用中のもの）
- デプロイ：git push → 自動ビルド

## 執筆規約
- トーン：気さくでわかりやすく、友人に説明するような語り口
- コードブロックには必ず言語を明記する
- Front Matter には title/date/tags/description を必須とする

## 公開フロー
git add source/_posts/対象ファイル
git commit -m "post: 記事タイトル"
git push
```

### Skill の構造

繰り返しの作業は Skill として定義し、`.claude/commands/` 配下に配置します。ファイル名がそのままコマンド名になります。基本構造は次の 3 パートだけです。

```markdown
# Skill 名

## 使い方
/blog-xxx

## 実行フロー
1. ステップ 1 で行うこと
2. ステップ 2 で行うこと
...

## 注意事項
- 境界条件
```

Skill の本質は構造化されたプロンプトであり、そのコマンドが呼ばれた際にどの手順で処理を進めるべきかを Claude に伝える役割を担います。

### Hook の最小設定

最も実用的な Hook は「ビルド検証」です。`git commit` の直前に自動でチェックを走らせます。

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "cd \"$CLAUDE_PROJECT_DIR\" && your-build-command 2>&1 || { echo 'ビルドに失敗したため、コミットを禁止します' >&2; exit 2; }"
        }]
      }
    ]
  }
}
```

`your-build-command` の部分を自分のビルドコマンド（`hexo generate`、`hugo`、`jekyll build` など）に置き換えるだけで、最低限のセーフティネットが完成します。

---

## シリーズナビゲーション

- 目次：[Claude Code 実践応用 · 目次](/ja/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 前の記事：[Claude Code でゼロから Go バックエンドプロジェクトを構築する](/ja/2026/04/07/ai-tools/claude-code-real-project-go-backend/)
- 次の記事：[Claude Code のカスタムステータスバーを作る：ある Shell スクリプトの誕生](/ja/2026/04/17/ai-tools/claude-code-custom-statusline/)
