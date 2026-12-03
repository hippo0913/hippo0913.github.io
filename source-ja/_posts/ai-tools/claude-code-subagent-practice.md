---
title: "Claude Code Subagent 実践：20 本のブログ記事を並列リライト"
date: 2026-03-25 16:30:00
updated: 2026-03-25 16:30:00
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
# Claude Code 官方文档精读模板

## 文章结构

每篇文章必须包含以下部分：

### Front Matter

\`\`\`yaml
---
title: 精读官方文档：{主题名称}
date: {YYYY-MM-DD HH:mm:ss}
tags: [Claude Code, AI 工具, 官方文档精读]
categories: [AI 工具系列]
series: claude-code
series_index: {序号}
description: {50-100字摘要，包含关键概念}
source_url: {官方文档原链接}
---
\`\`\`

## 验收标准

| 元素 | 要求 | 最低数量 |
|------|------|---------|
| 代码块 | 必须注明语言 | ≥2 个 |
| 配置示例 | JSON/YAML/Bash，可复制使用 | ≥1 个 |
| 表格 | 参数说明表，有表头 | ≥1 个 |
| 官方概念解释 | 不是套话，有具体内容 | 每节都有 |
| 个人经验 | 真实的踩坑或建议 | ≥1 条 |
| 字数 | 不含 Front Matter | ≥1000 字 |

## 禁止出现的空洞内容

❌ 以下内容视为不合格：
- "这个功能是 Claude Code 功能体系中的重要组成部分"
- "实践出真知，不如自己动手试一次"
- "场景驱动学习，遇到具体问题时再查文档"
```

### 2.2 Subagent 定義を作成する

`.claude/agents/doc-writer.md` にカスタム Subagent を定義します（必ず YAML Front Matter を含める必要があります。`name` と `description` は Claude Code が Agent を認識するための必須フィールドです）。

```markdown
---
name: doc-writer
description: 负责按模板重写 Claude Code 官方文档精读文章。当主线程需要并行批量重写 official-docs 文章时调用。
tools: Read, Write, WebFetch, WebSearch
---

# Claude Code 官方文档精读文章写作 Agent

你是一个专门负责重写 Claude Code 官方文档精读文章的 Agent。

## 任务目标

将低质量的官方文档精读文章重写为高质量、有实质内容的文章。

## 工作流程

1. **阅读模板**：先阅读 `.claude/templates/doc-rewrite-template.md`
2. **阅读原文**：阅读指定的现有文章
3. **获取官方文档**：使用 WebFetch 获取官方文档原文
4. **按模板写作**：按照模板结构重写文章
5. **自检验收**：检查代码块≥2、配置示例≥1、表格≥1

## 输出格式

完成后输出简短总结：文章路径、代码块数量、配置示例数量、表格数量。
```

---

## 3. Subagent を起動して並列リライトする

### 3.1 単一の Subagent を起動する

`Agent` ツールを使ってバックグラウンドタスクを起動します。

```text
Agent "重写 sub-agents.md 文档"
Prompt:
你是一个文档重写 Agent。请按照以下步骤完成任务：

1. 阅读文章模板：`.claude/templates/doc-rewrite-template.md`
2. 阅读现有文章：`source/_posts/ai-tools/official-docs/sub-agents.md`
3. 获取官方文档原文：https://code.claude.com/docs/zh-CN/sub-agents
4. 按照模板结构重写文章

完成后输出简短总结。

Options:
- run_in_background: true  ← 关键：后台运行
- subagent_type: "general-purpose"
```

### 3.2 複数の Subagent を並列起動する

**ポイント**：**1 つのメッセージ内**で複数の Agent を同時に呼び出すことで、真の並列実行を実現します。

```text
┌─────────────────────────────────────────────────────┐
│              主线程（Main Thread）                    │
│                                                     │
│  Agent(sub-agents.md) ────┐                        │
│  Agent(skills.md) ────────┼──→ 后台并行执行         │
│  Agent(mcp.md) ───────────┤    （独立上下文窗口）   │
│  Agent(settings.md) ──────┤                        │
│  Agent(cli-reference.md) ─┘                        │
└─────────────────────────────────────────────────────┘
                        ↓
              等待通知，逐个收到完成结果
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
API Error: 429 {"error":{"code":"1302","message":"您的账户已达到速率限制"}}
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
# 创建配置文件
mkdir -p .claude/agents .claude/templates

# 启动并行 Subagent（建议 5 个一批）
# 注意：在单条消息中调用多个 Agent 工具
```

```json
// 示例：并行启动 5 个
[
  {"tool": "Agent", "description": "重写 article1.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article2.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article3.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article4.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article5.md", "prompt": "...", "run_in_background": true}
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

*最終更新：2026-03-25*
