---
title: "Google Antigravity (AGY) 実践ガイド · 目次"
date: 2026-11-28 16:00:00
updated: 2026-11-28 20:05:00
tags:
  - Antigravity
  - Gemini
  - ワークフローと入門
categories:
  - Antigravity 実践
series: antigravity
series_index: 0
sticky: 30
description: "Google Antigravity (AGY) 全15回の単層構成・実践ガイド連載目次：公式ドキュメントのモジュールに完全対応し、agy CLI を軸にモデルとコンテキスト予算、主要スラッシュコマンド、Rules/Skills/Hooks/MCP/Plugins のカスタマイズ、マルチ Agent と Sidecars、デスクトップ版/IDE/ブラウザ連携、セキュリティサンドボックス、Python SDK までを網羅します。"
cover: /img/antigravity/series-cover.webp
---

本連載は独立した **Google Antigravity (AGY)** シリーズであり、当サイトの既存 Claude Code シリーズとは完全に分けて構成しています。

普段は `agy` CLI をメインに使い、必要に応じて Antigravity 2.0 デスクトップ版、IDE、Python SDK も併用しています。シリーズ全体は**単層 15 回構成**で、`antigravity.google/docs/` の公式ドキュメントにおける 5 つの主要モジュールと 1 対 1 で対応させています。各記事ではローカル環境での実測出力、設定の書き方、実際に踏んだ落とし穴を交え、アーキテクチャ図やフローチャート、実際のターミナル画面をできる限り掲載し、日々の日本語リファレンスとしてすぐ参照できるようまとめています。

<!-- more -->

---

## 連載ロードマップ

全 15 回を 5 つのフェーズに分けて解説します。まずは入門、CLI、モデルとコンテキスト管理、組み込みワークフローコマンドを押さえ、中盤で 5 つのカスタマイズ・拡張機能を徹底解説し、続いてマルチ Agent 自動化、マルチクライアントとブラウザ統合へ進み、最後に権限・サンドボックスと Python SDK で締めくくります。

{% mermaid %}
flowchart TD
    S0["#0 シリーズ目次（現在のページ）"] --> S1["#1 AGY 入門：4つのエントリポイントとディレクトリ構造"]
    S1 --> S2["#2 agy CLI の日常ワークフローとよく使うコマンド"]
    S2 --> S3["#3 モデル選択、Thinking Levels とコンテキスト管理"]
    S3 --> S4["#4 コアワークフローコマンド：/plan /learn /goal /grill-me /boost"]

    subgraph CUSTOM["カスタマイズと拡張エコシステム"]
        S5["#5 Rules：AGENTS.md / GEMINI.md と予算管理"]
        S6["#6 Skills：SKILL.md の段階的読み込み"]
        S7["#7 Hooks：hooks.json によるインターセプトと書き換え"]
        S8["#8 MCP と MCP Apps"]
        S9["#9 Plugins とチーム設定の共有"]
    end

    S4 --> S5
    S5 --> S6
    S6 --> S7
    S7 --> S8
    S8 --> S9

    subgraph AUTO["マルチ Agent とバックグラウンド自動化"]
        S10["#10 Subagents / Swarm / Python Workflows"]
        S11["#11 Sidecars と /schedule 定期タスク"]
    end

    subgraph SURFACE["マルチクライアントとブラウザ"]
        S12["#12 Antigravity 2.0 と Remote Control"]
        S13["#13 IDE・主要エディタ拡張とブラウザ自動化"]
    end

    S9 --> S10
    S10 --> S11
    S1 --> S12
    S12 --> S13

    S11 --> S14["#14 権限エンジン、ターミナルサンドボックスと企業ポリシーガバナンス"]
    S13 --> S14
    S14 --> S15["#15 Python SDK と Claude Code からの完全移行対照"]
{% endmermaid %}

---

## 記事一覧

### 1. 入門とコアメカニズム

| # | 記事 | 対応する公式モジュールと主な内容 | ステータス |
| :-: | :--- | :--- | :-: |
| 01 | [Google Antigravity (AGY) 入門：4つのエントリポイント、ディレクトリ構造とコアメカニズム](/ja/2026/11/28/antigravity/01-antigravity-overview-and-architecture/) | `overview` / `getting-started`：4つのプロダクト形態の選定、`/plan` ワークフロー、ディレクトリ構造、サンドボックス判定と Claude Code との比較 | ✅ 公開済み |
| 02 | [`agy` CLI の日常ワークフローとよく使うコマンド](/ja/2026/11/28/antigravity/02-agy-cli-daily-workflow/) | `cli/reference` / `cli/best-practices`：認証と `settings.json`、`@`/`!` 記法、モードとレベル設定、`-p` ヘッドレスモードと JSON Schema | ✅ 公開済み |
| 03 | [モデル選択、Thinking Levels とコンテキストトークン管理](/ja/2026/11/28/antigravity/03-models-thinking-and-context-budget/) | `models` / `learn/context-and-tokens`：`agy models`、思考深度レベル、Orchestrator マルチモデル、`/context` と `/compact`、MCP 遅延ローディング | ✅ 公開済み |
| 04 | [コアワークフローコマンド：`/plan`、`/learn`、`/goal`、`/grill-me`、`/boost`](/ja/2026/11/28/antigravity/04-core-workflow-slash-commands/) | `commands/*` / `commands/learn`：実用性の高いスラッシュコマンドの使い分け境界、`/learn` によるルールと Skill の自動定着、長時間タスクとディープレビュー実践 | ✅ 公開済み |

### 2. カスタマイズと拡張エコシステム

| # | 記事 | 対応する公式モジュールと主な内容 | ステータス |
| :-: | :--- | :--- | :-: |
| 05 | [Rules：`AGENTS.md` / `GEMINI.md` の階層探索とコンテキスト予算](/ja/2026/11/28/antigravity/05-rules-agents-md-and-budget/) | `rules`：Git ルートまでの上位探索、`.agents/rules/`、1ファイル 24 KB 上限、20,000 トークン予算とフォールバック機構、記述時の落とし穴回避 | ✅ 公開済み |
| 06 | [Skills：`SKILL.md` の段階的読み込みとカスタムワークフローパッケージ](/ja/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) | `skills`：段階的開示（Progressive Disclosure）の仕組み、`SKILL.md` + `scripts/` + `references/` のディレクトリ規約、ゼロからのプロジェクト Skill 設計 | ✅ 公開済み |
| 07 | [Hooks：`hooks.json` によるライフサイクルインターセプトとパラメータ書き換え](/ja/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/) | `hooks`：ライフサイクルイベント、`PreToolUse` による遮断と `overwrite` 書き換え、`Stop` フックと `continuationActive` による無限ループ防止 | ✅ 公開済み |
| 08 | [MCP と MCP Apps：外部ツール連携と `ui://` 埋め込みインターフェース](/ja/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) | `mcp` + MCP Apps：Stdio / Streamable HTTP、`mcp_config.json` 設定、ツールの遅延ローディングと `ui://` インタラクティブ埋め込みビュー | ✅ 公開済み |
| 09 | [Plugins とチーム共有：`plugin.json`、Marketplace と設定の継承](/ja/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/) | `plugins` + `json_configs`：`plugin.json` マニフェスト、`agy plugin install`、`skills.json`/`plugins.json` の継承フィルタリングと外部インポート | ✅ 公開済み |

### 3. マルチ Agent とバックグラウンド自動化

| # | 記事 | 対応する公式モジュールと主な内容 | ステータス |
| :-: | :--- | :--- | :-: |
| 10 | [マルチ Agent オーケストレーション：Subagents、`/swarm`、Python Workflows](/ja/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/) | `subagents` / `/swarm` / `run_workflow`：3つのオーケストレーション方式の使い分け、`inherit`/`branch`/`share` ワークスペース分離、ファンアウトスクリプト実践 | ✅ 公開済み |
| 11 | [Sidecars と定期タスク：`/schedule`、`/automation` と `sidecar.json`](/ja/2026/11/28/antigravity/11-sidecars-schedule-and-automations/) | `sidecars` / `/schedule` / `/automation`：Cron とワンショットタイマー、バックグラウンド常駐サービスの設定とライフサイクル管理 | ✅ 公開済み |

### 4. マルチクライアントとブラウザ統合

| # | 記事 | 対応する公式モジュールと主な内容 | ステータス |
| :-: | :--- | :--- | :-: |
| 12 | [Antigravity 2.0 デスクトップ版と Remote Control リモート制御](/ja/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) | Antigravity App + Remote Control：サイドバーと補助パネル、並列セッション管理、モバイル・ブラウザからのローカルセッション遠隔引き継ぎ | ✅ 公開済み |
| 13 | [Antigravity IDE、主要エディタ拡張機能とブラウザ自動化](/ja/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) | `ide/*` / `ide/extensions` / `ide/browser`：Tab/Inline/Agent の3モード、VS Code/JetBrains/Zed/Xcode 拡張、内蔵ブラウザと Chrome DevTools MCP | ✅ 公開済み |

### 5. セキュリティ分離と拡張開発

| # | 記事 | 対応する公式モジュールと主な内容 | ステータス |
| :-: | :--- | :--- | :-: |
| 14 | [権限エンジン、OS ターミナルサンドボックスと企業ポリシーガバナンス](/ja/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/) | `permissions` / `sandbox` + Enterprise：`Deny > Ask > Allow` ルールツリー、Linux/macOS/Windows サンドボックス、Gemini Enterprise と `admin_settings.json` | ✅ 公開済み |
| 15 | [Python SDK による拡張開発と Claude Code からの完全移行対照](/ja/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) | Antigravity SDK + `getting-started` 移行：`google-antigravity` による `thoughts`/`tool_calls` の非同期ストリーム読み取り、Claude Code からのスムーズな移行チェックリスト | ✅ 公開済み |

---

## 効率的な読み進め方

- **`agy` をインストールしたばかりの方**：まず `#1` → `#2` → `#3` → `#4` の順に読むと、日常的な操作、トークン節約、コアコマンドまで一通りスムーズに使いこなせます。
- **チームのリポジトリに導入したい方**：`#5`（Rules）、`#6`（Skills）、`#7`（Hooks）、`#9`（Plugins 共有）、`#14`（権限とサンドボックス）を重点的に確認してください。
- **フロントエンド / フルスタック自動化に取り組みたい方**：`#8`（MCP Apps）、`#10`（マルチ Agent）、`#13`（ブラウザ自動化）が役立ちます。
- **Claude Code から移行する方**：まず `#1` の概念対照表に目を通し、続けて `#5`、`#7`、`#9`、そして `#15` の移行チェックリストを確認するのがおすすめです。

---

## 姉妹シリーズ · エンジニアリング実践

基礎概念をスキップして、マルチリポジトリ分離、SSH 環境、重量級 MCP の遅延起動、Chrome セッションタブグループ、複数マシン間のバックアップにおける実践スクリプトやポストモーテムを直接見たい方は、完結済みの姉妹シリーズもあわせてご覧ください。

- 👉 [Google Antigravity (AGY) エンジニアリング実践 · 目次（全6回）](/ja/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 👉 [Google Antigravity (AGY) 実践 FAQ：インストール、/fork、Browser Extension・トラブルシューティング](/ja/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 👉 [Google Antigravity (AGY) vs Claude Code 実践選定・併用ガイド](/ja/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)

👉 第 1 回：[Google Antigravity (AGY) 入門：4つのエントリポイント、ディレクトリ構造とコアメカニズム](/ja/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)

---

*更新履歴：2026-11-28 目次および #1・#2 を公開；Antigravity 公式ドキュメントに合わせて単層 15 回の構成へ拡張し、現在すべて完結しています（#1〜#15 全記事公開済み）。*
