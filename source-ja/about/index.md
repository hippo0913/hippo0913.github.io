---
title: プロフィール
date: 2026-03-11 13:27:23
updated: 2026-12-03 19:15:00
---

## 自己紹介

Linux ファーストでターミナルを主戦場とするソフトウェアエンジニアです。日々の開発ツールを徹底的にチューニングし、現場で踏んだ落とし穴と実際に動いた解決策を記録しています。

普段の技術スタックは **Ubuntu / Zsh / Vim + Go / Python / K3s** で、メインの AI コーディングエージェントは **Google Antigravity（`agy` CLI）** と **Claude Code** です。「良いプロンプトの書き方」にとどまらず、Rules・Skills・Hooks・MCP プロキシ・サンドボックス分離・軽量ガードレールを組み合わせて、**複数の AI エージェントを実リポジトリとデスクトップ環境で安定稼働させるエンジニアリング**に注力しています。

## このブログについて

開発ツールの実践エンジニアリング知見――実機で踏んだ罠、内部メカニズム、そのまま動かせるスクリプト、本番運用ワークフロー――を発信しています。すべての記事で**再現可能性・実機検証済み・トレードオフの明示**を心がけています。

主なテーマ：

- **Google Antigravity (AGY)**：アーキテクチャ全体像、CLI 実践からマルチセッション並行分離、遅延起動 MCP プロキシ、カスタマイズ拡張まで
- **Claude Code と AI コーディング工学**：公式ドキュメント精読、Agent Harness 設計、Hooks ガードレール、実プロジェクトのワークフロー
- **Linux 開発環境とターミナルツール**：Vim、GNOME デスクトップ環境構築、ターミナルの日々の効率化設定

## 初めての方におすすめの代表記事 5 選

初めてお越しいただいた方は、まずこのブログを象徴する以下の 5 本から読んでみてください。

1. **[マルチセッション並行 Chrome 操作の衝突防止：タブ所有権の分離、デスクトップ入力の排他ロックと第6の状態色実践](/ja/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)**  
   複数の `agy` セッションが同時にブラウザやデスクトップを操作するとき、タブの誤クローズやフォーカス奪い合いをどう防ぐか？CDP `targetId` ベースの双方向 MCP ガードプロキシ、物理入力リースロック、6 色ターミナル状態ランプを詳しく解説します。
2. **[プロジェクト単位の .agent/ 分離、デュアルプロトコル Hooks と読み取り専用 DB/Redis プラグイン実践](/ja/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)**  
   複数メンバー・複数 AI ツールが共存する業務リポジトリ向けの実践構成。ディレクトリ無汚染の分離設計、`bash -c` / `python -c` によるすり抜けを防ぐデュアルプロトコル Hooks、認証情報をリポジトリにも `ps aux` にも残さない K3s 読み取り専用 DB/Redis プラグインを紹介します。
3. **[Claude Code の超能力エンジン：Agent Harness を深く理解する](/ja/2026/03/31/ai-tools/claude-code-harness-engineering/)**  
   単発のプロンプト技巧から一歩離れ、LLM の外側を包む Harness（足場・実行環境）をアーキテクチャ視点で分解。なぜ Harness が数時間に及ぶ複雑なタスクを安定完走させる鍵になるのかを紐解きます。
4. **[Claude Code でブログを執筆・運用する完全ワークフロー：30 本以上の記事を管理する仕組み](/ja/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)**  
   このブログ自身のエンジニアリング生産ラインを振り返る実践記録。Skills、Hooks ガードレール、GitHub Actions を組み合わせて、執筆・検証・公開を一本の自動パイプラインにつなぐ仕組みを解説しています。
5. **[Google Antigravity (AGY) 入門：4つのエントリポイント、ディレクトリ構造とコアメカニズム](/ja/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)**  
   AGY に初めて触れる際の全体マップ。CLI / 2.0 / IDE / SDK の 4 つの入口の選び方、設定ディレクトリの階層、サンドボックス権限判定の仕組みを Claude Code との対照表付きで整理しています。

## 全 4 シリーズ目次

### [Google Antigravity (AGY) エンジニアリング実践 · 目次](/ja/2026/11/28/antigravity/antigravity-advanced-series-index/)

公式マニュアルの解説ではなく、`agy` CLI を日々のマルチリポジトリ・SSH・重量級 MCP・マルチセッション並行制御・複数マシン間バックアップ環境へ落とし込むための実践スクリプト、設計の取捨選択、トラブル振り返りをまとめています。全 6 回。

### [Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)

`agy` CLI を軸に、Antigravity 2.0、IDE、Python SDK、カスタマイズ拡張、マルチ Agent オーケストレーションまでの実機検証知見を体系的に整理しています。アーキテクチャ図・フローチャート・ターミナル例付き。完結・全 15 回。

### [Claude Code 実践応用 · 目次](/ja/2026/04/07/ai-tools/claude-code-advanced-series-index/)

実プロジェクトでの実践例、落とし穴の振り返り、日々の運用ノウハウを収録。すでに Claude Code を使い始めていて、開発フローへの本格的な組み込みと安定性向上を目指す方向けのシリーズです。完結・全 10 回。

### [Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)

公式ドキュメントの精読と実践の対照を通じて、基本操作から Hooks・Skills・Subagents・MCP・Agent Harness までを体系的に解説しています。完結・全 32 回。

## Linux 開発環境

- **[Ubuntu vimplus インストール・設定ガイド](/ja/2026/04/01/linux-tools/vimplus-setup/)**：Ubuntu 環境での Vim 開発環境セットアップ手順
- **[Ubuntu 22.04 GNOME デスクトップ環境構築・設定ガイド](/ja/2026/04/02/linux-tools/gnome-setup/)**：Ubuntu GNOME デスクトップのカスタマイズと効率化設定

## 連絡先

- GitHub：[@hippo0913](https://github.com/hippo0913)
- 記事内の設定が古くなっていたり、コマンドエラーやより良いエンジニアリング解法を見つけたりした場合は、記事下のコメント欄や GitHub でお気軽にご連絡ください。
