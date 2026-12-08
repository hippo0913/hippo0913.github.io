---
title: "Claude Code 入門ガイド · 目次"
date: 2026-03-12 19:48:00
updated: 2026-04-07 10:00:00
tags:
  - Claude Code
  - ワークフローと入門
categories:
  - AI ツールシリーズ
series: claude-code
series_index: 0
sticky: 10
description: "Claude Code を使って個人ブログを構築した過程での実践ノウハウをまとめた連載です。公式ドキュメントの精読から現場での落とし穴まで網羅しており、AI で開発効率を高めたい開発者におすすめです。"
cover: /img/covers/claude-core.webp
---

> 📌 本連載は完結済みで、全 32 記事を収録しています（コアまとめ 1 記事 + 実践特集 4 記事 + 公式ドキュメント精読 27 記事）。

---

## この連載を書いた理由

私は個人ブログ（Hexo + Butterfly テーマ）を構築する過程で、開発支援として Claude Code を徹底的に使い込みました。

最初は「コード補完より少し賢いツール」程度の認識でしたが、次第に次のようなことまで任せられるようになりました。

- プロジェクト全体の構造とロジックを読み解く
- 自らスクリプトを書き、コマンドを実行して結果を確認する
- エラーが起きたら自分でデバッグし、修正する
- 複数のタスク間でコンテキストを引き継ぎながら連携する

その過程で数多くの落とし穴を踏みつつも、再現性のある実践的な方法論を体系化できました。

**本連載は、そうした実践の記録です。**

<!-- more -->

---

## この連載の対象読者

| あなたの状況 | おすすめ度 |
|----|----------|
| Claude Code を使っている、または導入を検討している | ⭐⭐⭐⭐⭐ 強くおすすめ |
| 使ってみたものの「思ったほどではない」と感じている | ⭐⭐⭐⭐ 再読をおすすめ |
| AI 支援プログラミングに興味がある | ⭐⭐⭐⭐ ぜひご一読を |
| 完全な初心者で、まだ使い始めていない | ⭐⭐⭐⭐⭐ 第 1 記事からどうぞ |

---

## 記事一覧

本連載は完結済みです。全記事の目次は次のとおりです。

### コア編

| # | 記事 | 概要 |
|---|------|------|
| 1 | [Claude Code を使いこなす：私のベストプラクティス総まとめ](/ja/2026/03/12/ai-tools/claude-code-best-practice/) | 公式ベストプラクティスと現場での落とし穴の経験をもとにまとめた Claude Code の活用ガイドです。メンタルモデル、6 大ツールの本質と判断ツリー、実践的なプロジェクト構成と SOP を網羅しています。 |

### 実践シリーズ

| # | 記事 | 概要 |
|---|------|------|
| 29 | [Claude Code CLI 実践チートシート](/ja/2026/04/03/ai-tools/claude-code-cli-cheatsheet/) | 8 つの主要シーン別に整理した CLI コマンド早見表です。日常開発、スクリプト自動化、CI/CD ですぐにそのまま流用できます。 |
| 30 | [Claude Code Hooks 実践：タスク完了時の自動通知](/ja/2026/03/25/ai-tools/claude-code-hooks-practice/) | Hooks を活用し、タスク完了時にデスクトップ通知および Feishu（Lark）通知を自動送信する仕組みを実装します。 |
| 31 | [Claude Code Subagent 実践：ブログ記事 20 本を並列リライト](/ja/2026/03/25/ai-tools/claude-code-subagent-practice/) | Subagent を活用して 20 本のブログ記事を並列リライトした実践記録です。 |
| 32 | [Claude Code の超能力エンジン：Agent Harness を深く理解する](/ja/2026/03/31/ai-tools/claude-code-harness-engineering/) | Claude Code を支える Agent Harness アーキテクチャを深く掘り下げて解説します。 |

### 公式ドキュメント精読シリーズ

| # | 記事 | 概要 |
|---|------|------|
| 2 | [Claude Code 概要](/ja/2026/03/29/ai-tools/official-docs/claude-overview/) | Claude Code の位置づけ、主要機能、マルチプラットフォームでの利用方法を把握します。 |
| 3 | [クイックスタート](/ja/2026/03/28/ai-tools/official-docs/claude-quickstart/) | ゼロからインストールと初期設定を行い、最初のタスクを完了させます。 |
| 4 | [Claude Code のセットアップ](/ja/2026/03/27/ai-tools/official-docs/claude-setup/) | 設定ファイル、モデル選択、MCP サーバーなどの主要設定項目を解説します。 |
| 5 | [Claude Code の動作原理](/ja/2026/03/25/ai-tools/official-docs/how-claude-code-works/) | Claude Code の内部アーキテクチャと基本的な動作メカニズムを理解します。 |
| 6 | [Claude Code ベストプラクティス](/ja/2026/03/24/ai-tools/official-docs/best-practices/) | 公式が推奨するベストプラクティスと実践的な活用テクニックを紹介します。 |
| 7 | [一般的なワークフロー](/ja/2026/03/25/ai-tools/official-docs/common-workflows/) | 代表的なユースケースとワークフローの実例を解説します。 |
| 8 | [Claude がプロジェクトを記憶する仕組み](/ja/2026/03/22/ai-tools/official-docs/memory/) | プロジェクトメモリ、CLAUDE.md、コンテキスト管理の仕組みを解説します。 |
| 9 | [Skills で Claude を拡張する](/ja/2026/03/21/ai-tools/official-docs/skills/) | Skills を作成・活用して Claude の能力を拡張する方法を解説します。 |
| 10 | [Hooks リファレンス](/ja/2026/03/27/ai-tools/official-docs/hooks/) | Hooks の設定方法とセキュリティ上のインターセプト制御を解説します。 |
| 11 | [カスタム Subagent の作成](/ja/2026/03/19/ai-tools/official-docs/sub-agents/) | カスタム Subagent を定義して活用する手順を解説します。 |
| 12 | [MCP を通じて Claude Code をツールに接続する](/ja/2026/03/18/ai-tools/official-docs/mcp/) | MCP サーバーの設定と外部サービスとの連携方法を解説します。 |
| 13 | [Claude Code の設定](/ja/2026/03/17/ai-tools/official-docs/settings/) | 全設定オプションを網羅した完全リファレンスです。 |
| 14 | [Desktop クイックスタート](/ja/2026/03/15/ai-tools/official-docs/desktop-quickstart/) | デスクトップアプリのインストールから初期活用までを解説します。 |
| 15 | [VS Code で Claude Code を使う](/ja/2026/03/14/ai-tools/official-docs/vs-code/) | VS Code との統合・活用チュートリアルです。 |
| 16 | [Chrome で Claude Code を使う（ベータ版）](/ja/2026/03/25/ai-tools/official-docs/browser-control/) | Chrome 拡張機能を使ったブラウザ操作ガイドです。 |
| 17 | [JetBrains IDE 連携](/ja/2026/03/12/ai-tools/official-docs/jetbrains/) | JetBrains 製 IDE 各種との統合方法を解説します。 |
| 18 | [Claude Code Web 版](/ja/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/) | ブラウザから直接利用できる Web 版の活用ガイドです。 |
| 19 | [リモートコントロールで任意のデバイスからローカルセッションを継続する](/ja/2026/03/10/ai-tools/official-docs/remote-control/) | リモートコントロール機能の設定と使い方を解説します。 |
| 20 | [Claude Code GitHub Actions](/ja/2026/03/09/ai-tools/official-docs/github-actions/) | GitHub Actions との連携方法を解説します。 |
| 21 | [Claude Code GitLab CI/CD](/ja/2026/03/08/ai-tools/official-docs/gitlab-ci-cd/) | GitLab CI/CD との連携方法を解説します。 |
| 22 | [Slack での Claude Code 活用](/ja/2026/03/07/ai-tools/official-docs/slack/) | Slack との統合・運用方法を解説します。 |
| 23 | [エンタープライズ導入の概要](/ja/2026/03/06/ai-tools/official-docs/third-party-integrations/) | 企業環境向けのデプロイ構成と導入アプローチを解説します。 |
| 24 | [トラブルシューティング](/ja/2026/03/05/ai-tools/official-docs/troubleshooting/) | よくある問題と具体的な解決策をまとめています。 |
| 25 | [CLI リファレンス](/ja/2026/03/04/ai-tools/official-docs/cli-reference/) | コマンドラインオプションの完全リファレンスです。 |
| 26 | [Claude Code の機能拡張](/ja/2026/03/03/ai-tools/official-docs/features-overview/) | Claude Code の拡張機能群を俯瞰して解説します。 |
| 27 | [法務とコンプライアンス](/ja/2026/03/02/ai-tools/official-docs/legal-and-compliance/) | 利用規約、法的事項、コンプライアンスに関する説明です。 |
| 28 | [Scheduled Tasks - スケジュール実行でプロンプトを自動実行する](/ja/2026/03/27/ai-tools/official-docs/scheduled-tasks/) | `/loop` による繰り返し実行、ワンショットリマインダー、cron スケジューリングを解説します。 |

---

## ステップアップ編

本連載を読み終えた方には、次の連載もおすすめです。

👉 [Claude Code 実践応用](/ja/2026/04/07/ai-tools/claude-code-advanced-series-index/) — 実プロジェクトでの実践、落とし穴の回避策、日々の活用ノウハウ。すでに Claude Code を使い始めており、さらに開発効率を高めたい開発者向けの連載です。

👉 [Google Antigravity (AGY) vs Claude Code 実践選定・併用ガイド](/ja/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) — Google Antigravity (AGY) もあわせて比較検討している方向けに、8つのエンジニアリング観点での実測比較と単一リポジトリでの競合ゼロ併用構成を解説しています。

---

*最終更新：2026-04-07*
