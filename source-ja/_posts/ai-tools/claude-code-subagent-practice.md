---
title: "Claude Code Subagent 実践：20 本のブログ記事を並列リライト"
date: 2026-03-25 16:30:00
updated: 2027-01-02 20:45:00
tags:
  - Claude Code
  - マルチ Agent オーケストレーション
categories:
  - AI ツールシリーズ
series: claude-code
series_index: 31
description: "Claude Code の Subagent 機能を使って 20 本のブログ記事を並列リライトした実践記録です。完全な設定コード、レート制限の落とし穴、効率比較の分析までまとめています。"
cover: /img/covers/claude-extensions.webp
---

> 💬 hippo：Subagent を使ってブログのリライト作業を並列処理した際の実録です。「直列で 1 本ずつ書く」方式から「20 本を同時に並列執筆する」方式へ切り替えたことで効率は大きく向上しましたが、レート制限の落とし穴もしっかり踏みました。

---

## 1. 背景：なぜ Subagent を使うのか？

Claude Code 公式ドキュメント精読記事のうち、27 本をリライトする必要がありました。元の記事は品質があまりにも低かったためです。
- ほぼすべてがテンプレート頼りの中身のない記述だった
- 公式チュートリアルのコード例や設定フォーマットが欠けていた
- ありきたりな決まり文句ばかりで、実質的な概念解説がなかった

**直列で書く場合の問題点**：1 本書くたびにコンテキストが肥大化します。10 本目あたりになると Claude がテンプレートの要件を「忘れ」始め、品質が低下してしまいます。

**Subagent のメリット**：
- 各 Subagent が独立したコンテキストウィンドウを持つ
- 互いに干渉せず並列実行できる
- メインスレッドは結果を待つだけでよい

<!-- more -->

---

## 2. Subagent の設定

### 2.1 記事テンプレートを作成する

`.claude/templates/doc-rewrite-template.md` にリライト基準を定義します。

```markdown
# Claude Code 公式ドキュメント精読テンプレート

## 記事構成

各記事には必ず以下のセクションを含めること：

### Front Matter

\`\`\`yaml
---
title: 公式ドキュメント精読：{テーマ名}
date: {YYYY-MM-DD HH:mm:ss}
tags: [Claude Code, AI ツール, 公式ドキュメント精読]
categories: [AI ツールシリーズ]
series: claude-code
series_index: {連番}
description: {主要概念を含む 50〜100 文字の要約}
source_url: {公式ドキュメントの原文 URL}
---
\`\`\`

## 検収基準

| 要素 | 要件 | 最低数 |
|------|------|---------|
| コードブロック | 言語指定を必須とする | 2 個以上 |
| 設定例 | JSON/YAML/Bash でコピー実行可能 | 1 個以上 |
| 表 | パラメータ説明表・見出し行あり | 1 個以上 |
| 公式概念の解説 | 定型句ではなく具体的な中身がある | 各節すべて |
| 実体験 | 実際の落とし穴やアドバイス | 1 件以上 |
| 文字数 | Front Matter を除く | 1000 文字以上 |

## 禁止する中身の薄い表現

❌ 以下の表現は不合格とみなす：
- 「この機能は Claude Code の機能体系において重要な構成要素です」
- 「百聞は一見に如かず、まずは自分で試してみましょう」
- 「シナリオ駆動で学び、困ったときにドキュメントを参照しましょう」
```

### 2.2 Subagent 定義を作成する

`.claude/agents/doc-writer.md` にカスタム Subagent を定義します（必ず YAML Front Matter を含める必要があります。`name` と `description` は Claude Code が Agent を認識するための必須フィールドです）。

```markdown
---
name: doc-writer
description: テンプレートに沿って Claude Code 公式ドキュメント精読記事をリライトする。メインスレッドから official-docs 記事を並列一括リライトする際に呼び出す。
tools: Read, Write, WebFetch, WebSearch
---

# Claude Code 公式ドキュメント精読記事リライト Agent

あなたは Claude Code 公式ドキュメント精読記事のリライトを専門とする Agent です。

## タスク目標

品質の低い公式ドキュメント精読記事を、内容が充実した高品質な記事へリライトする。

## 作業フロー

1. **テンプレート確認**：まず `.claude/templates/doc-rewrite-template.md` を読む
2. **既存記事の確認**：指定された既存記事を読む
3. **公式ドキュメント取得**：WebFetch で公式ドキュメント原文を取得する
4. **テンプレートに沿って執筆**：テンプレート構成に従って記事をリライトする
5. **セルフ検収**：コードブロック 2 個以上、設定例 1 個以上、表 1 個以上を確認する

## 出力形式

完了後に簡潔なサマリー（記事パス、コードブロック数、設定例数、表の数）を出力する。
```

---

## 3. Subagent を起動して並列リライトする

### 3.1 単一の Subagent を起動する

`Agent` ツールを使ってバックグラウンドタスクを起動します。

```text
Agent "sub-agents.md ドキュメントをリライト"
Prompt:
あなたはドキュメントリライト Agent です。以下の手順でタスクを完了してください：

1. 記事テンプレートを読む：`.claude/templates/doc-rewrite-template.md`
2. 既存記事を読む：`source/_posts/ai-tools/official-docs/sub-agents.md`
3. 公式ドキュメント原文を取得：https://code.claude.com/docs/ja/sub-agents
4. テンプレート構成に沿って記事をリライトする

完了後に簡潔なサマリーを出力してください。

Options:
- run_in_background: true  ← ポイント：バックグラウンド実行
- subagent_type: "general-purpose"
```

### 3.2 複数の Subagent を並列起動する

**ポイント**：**1 つのメッセージ内**で複数の Agent を同時に呼び出すことで、真の並列実行を実現します。

```text
┌─────────────────────────────────────────────────────┐
│             メインスレッド（Main Thread）              │
│                                                     │
│  Agent(sub-agents.md) ────┐                        │
│  Agent(skills.md) ────────┼──→ バックグラウンド並列実行 │
│  Agent(mcp.md) ───────────┤    （独立コンテキスト）   │
│  Agent(settings.md) ──────┤                        │
│  Agent(cli-reference.md) ─┘                        │
└─────────────────────────────────────────────────────┘
                        ↓
           完了通知を待ち、結果を順次受け取る
```

27 本の公式ドキュメント精読記事のうち、まずは 4 本（`claude-quickstart`、`claude-setup`、`how-claude-code-works`、`hooks`）を手動で仕上げてお手本とし、残りの **23 本**に対して一度に **23 個の Subagent** を並列起動しました。

---

## 4. 結果の集計

### 4.1 初回並列実行の結果（23 本）

| ステータス | 本数 | 記事 |
|-----------|------|------|
| ✅ 初回成功 | **17 本** | `sub-agents`, `skills`, `mcp`, `cli-reference`, `settings`, `best-practices`, `desktop-quickstart`, `github-actions`, `claude-overview`, `vs-code`, `jetbrains`, `legal-and-compliance`, `slack`, `claude-code-on-the-web`, `third-party-integrations`, `remote-control`, `browser-control` |
| ❌ レート制限に到達（後から分割して再実行） | **6 本** | `troubleshooting`, `memory`, `common-workflows`, `gitlab-ci-cd`, `features-overview`, `scheduled-tasks` |

### 4.2 単一記事の品質

`sub-agents.md` を例に見てみます。

| 指標 | 要件 | 実績 |
|------|------|------|
| コードブロック | ≥2 | **6 個**（YAML、Bash、CLI JSON） |
| 設定例 | ≥1 | **3 個**（完全な subagent 設定） |
| テーブル | ≥1 | **3 個**（ファイル配置場所、設定フィールド、組み込み比較） |
| 文字数 | ≥1000 | **約 2000+ 文字** |

---

## 5. 落とし穴の記録

### 落とし穴 1：API レート制限

**事象**：20 個以上の Subagent を同時に起動したところ、API レート制限（429 エラー）に引っかかりました。

```text
API Error: 429 {"error":{"code":"1302","message":"アカウントがレート制限に達しました"}}
```

**原因**：各 Subagent は独立した API 呼び出しとして実行されるため、並列数が多すぎるとレート制限に抵触します。

**解決策**：
1. 並列数を抑える（1 バッチあたり 3〜5 個を推奨）
2. バッチ間にインターバル（待機時間）を設ける
3. 一部の失敗を許容し、後からリトライする

### 落とし穴 2：Stop Hook がすべての Subagent で発火する

**事象**：Feishu（Lark）通知を送る Stop Hook を設定していたところ、一度に 20 件以上の通知が届いてしまいました。

**原因**：**各 Subagent が完了するたびに Stop Hook が発火する**仕様であり、その `transcript_path` はサブセッションの記録を指します。

**影響**：通知内容にはメインセッションのユーザー入力ではなく、「xxx.md のリライト」のようなタスク説明が表示されます。

**解決策**：
- 大量の通知を避けたい場合は、並列タスクの実行中だけ Stop Hook を一時的に無効化する
- もしくは、これは正常な挙動として受け入れる

### 落とし穴 3：起動済みの Subagent を「取り消せ」ない

**事象**：すべての Subagent を停止したかったのですが、バックグラウンドで実行中のタスクをこちらから能動的にキャンセルできませんでした。

**原因**：Subagent は起動するとバックグラウンドで独立して動作するため、自然終了を待つしかありません。

**解決策**：
1. 自然に完了するのを待つ（失敗するものはすぐ終了します）
2. 現在のセッションを閉じる（新しいセッションには Subagent が引き継がれません）


### 落とし穴 4：コンテキスト完全分離と最小ツール権限（2027-01 確認追記）

継続運用で Subagent が意図から外れる最大の原因は並列数よりも境界設計の不足です。

1. **メイン会話の履歴は共有されない**：Subagent は親セッションの経緯を見られないため、「さっきの方針で」と書かず、対象ファイル・制約・返却形式（固定列の Markdown テーブルなど）をプロンプト内で完結させます。
2. **最小権限のツール指定**：調査や監査専用の Subagent は `.claude/agents/*.md` の `tools` を `Read, Glob, Grep` のみに絞り、探索中に作業ツリーを誤って書き換えないようにします。
---

## 6. 効率の比較

| 方式 | 27 本の記事 | 説明 |
|------|------------|------|
| 直列（1 本ごとに `/clear`） | 約 27 セッション | 毎回テンプレートを読み直す必要があり、効率が低い |
| Subagent 並列（5 個／バッチ） | 約 6 セッション | メインスレッドは待機するだけでよく、効率が 4〜5 倍向上 |
| Subagent 並列（20 個以上） | 1 セッション | ただしレート制限に抵触し、成功率が低下する |

**ベストプラクティス**：**1 バッチ 3〜5 本、バッチ間隔 2〜3 分**に抑えることで、レート制限を回避しながら 3〜5 倍の効率向上を得られます。

---

## 7. 完全なコード

### 起動スクリプト（メインスレッド）

```bash
# 設定ファイルを作成
mkdir -p .claude/agents .claude/templates

# 並列 Subagent を起動（5 件ずつのバッチ実行を推奨）
# 注意：1 回のメッセージで複数の Agent ツールを呼び出す
```

```json
// 例：5 件を並列起動
[
  {"tool": "Agent", "description": "article1.md をリライト", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "article2.md を書き直す", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "article3.md を書き直す", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "article4.md を書き直す", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "article5.md を書き直す", "prompt": "...", "run_in_background": true}
]
```

---

## 8. まとめ

**Subagent に向いているシナリオ**：
- ✅ 類似タスクの一括処理（複数記事のリライトなど）
- ✅ 干渉を防ぐために独立したコンテキストが必要な場合
- ✅ タスク同士を完全に独立して実行できる場合

**Subagent に向いていないシナリオ**：
- ❌ タスク間に依存関係がある場合
- ❌ 頻繁な対話や確認が必要なタスク
- ❌ API クォータに余裕がない場合（レート制限に抵触しやすい）

**コアとなるメリット**：1 セッション分の待ち時間で、3〜5 倍のタスクスループットを得られます。

---

## 関連記事

- [公式ドキュメント精読：Subagents（サブエージェント）](/ja/2026/03/19/ai-tools/official-docs/sub-agents/) - Subagent の公式ドキュメント精読ガイド
- [Claude Code Hooks 実践](/ja/2026/03/25/ai-tools/claude-code-hooks-practice/) - タスク完了通知を行う Hook の設定方法

---

*最終更新：2027-01-02*

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[Claude Code Hooks 実践：タスク完了時の自動通知](/ja/2026/03/25/ai-tools/claude-code-hooks-practice/)
- 次の記事：[Claude Code の超能力エンジン：Agent Harness を深く理解する](/ja/2026/03/31/ai-tools/claude-code-harness-engineering/)
