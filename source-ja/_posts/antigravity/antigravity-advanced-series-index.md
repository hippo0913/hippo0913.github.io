---
title: "Google Antigravity (AGY) エンジニアリング実践 · 目次"
date: 2026-11-28 17:20:00
updated: 2026-12-09 13:30:00
tags:
  - Antigravity
  - Gemini
  - エンジニアリング実践
categories:
  - Antigravity 実践
series: antigravity-advanced
series_index: 0
sticky: 40
description: "Google Antigravity (AGY) のローカルおよびプロジェクト単位のエンジニアリング実践連載目次：agyr ラッパーとセッション分離、6色タイトルバーと非フォーカス通知、MCP 遅延起動プロキシと Chrome タブ自動整理、物理デスクトップ排他ロック、プロジェクト単位の超高速品質ゲート、3プラグイン構成とホスト別オンオフを網羅します。"
cover: /img/antigravity/adv-series-cover.webp
---

姉妹シリーズの [Google Antigravity (AGY) 実践ガイド](/ja/2026/11/28/antigravity/antigravity-series-index/) では公式機能と基本的な使い方を解説しています。しかし、実際に `agy` CLI を日々のマルチリポジトリ開発、SSH リモート環境、マルチペイン構成のターミナルで数週間使い続けると、デフォルト設定のままでは細かなストレスが次々と見えてきます。

- SSH で開発マシンに接続するたび、OOB ログインをやり直さなければならない；
- リポジトリを行き来するうち、うっかり隣プロジェクトの古いセッションを再開してしまう；
- Chrome DevTools や Jira MCP を設定しただけで、セッションを開くたびに裏でブラウザや Docker コンテナが自動起動してしまう；
- Terminator のペインを 3〜4 枚開いて並列作業し、ブラウザへ切り替えてドキュメントを見ている間に、どのペインが `ask_question` で判断待ちになっているのか分からなくなる；
- 同じリポジトリ内でチームメンバーが Cursor・Codex・Claude Code・AGY を混在して使うとき、設定を分離しつつ同じ基盤ガードレールスクリプトを共有したい。

この `antigravity-advanced` シリーズは公式マニュアルの解説ではなく、こうした現場の課題を解決するために自身のマシンと実プロジェクトへ組み込んだスクリプト、設定、設計上のトレードオフ、そして踏み抜いた落とし穴の記録です。

<!-- more -->

---

## コンパニオン OSS ツールキット

各記事からスクリプトを個別にコピーする代わりに、本シリーズ #1・#2・#5 の主要コンポーネント（`agyr` ラッパー、ディレクトリ単位のセッションピッカー、Chrome MCP 遅延起動・タブ保護プロキシ、物理デスクトップ入力排他ロック、6色ターミナル状態表示）を外部依存ゼロでまとめた **[`hippo0913/agy-multi-session-kit`](https://github.com/hippo0913/agy-multi-session-kit)**（MIT ライセンス・Python 3 標準ライブラリ + Zsh/Bash・自動テスト付き）を公開しています。

```bash
git clone https://github.com/hippo0913/agy-multi-session-kit.git
cd agy-multi-session-kit
./install.sh --dry-run   # 先にシンボリックリンク先を確認（既存設定は上書きしません）
./install.sh
```

---

## 連載ロードマップ

課題ドメインごとに全 6 回の実践テーマへ分割し、各回に機密情報をマスク済みの実行可能スクリプトとポストモーテムを添えています。

{% mermaid %}
flowchart LR
    P1["#1 ラッパーと5色通知<br/>agyr / agy-pick"] --> P2["#2 MCP 遅延起動とタブグループ<br/>stdio proxy / MV3"]
    P2 --> P3["#3 分離・両Hooks・読取専用<br/>AST Hook / K3s MCP"]
    P3 --> P4["#4 バックアップと初期構築<br/>sync.py / init.sh"]
    P4 --> P5["#5 マルチ Chrome 隔離<br/>targetId / 排他ロック / 🟠"]
    P5 --> P6["#6 超高速ゲートと3分割<br/>Stop Hook / strip_keys"]
{% endmermaid %}

---

## 記事一覧

| # | 記事 | 解決する課題 | ステータス |
| :-: | :--- | :--- | :-: |
| 01 | [`agy` 起動環境を改造する：`agyr` ラッパー、ディレクトリ単位のセッション分離と5色ターミナル通知](/ja/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/) | SSH 経由でのローカル Keyring 再利用、別リポジトリのセッション誤再開防止、ハードコード不要の Project 自動導出、`systemd` によるリモート制御常駐、5色タイトルバーと非フォーカス通知、`agy-powerline` 2行ステータスバー | ✅ 公開済み |
| 02 | [MCP 遅延起動プロキシと Chrome セッションタブグループ：ブラウザ・コンテナのオンデマンド起動とタブ自動整理の実践](/ja/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) | 「セッションを開くたびに Chrome や Jira コンテナが起動する」リソース浪費を解消；`GetConversation` RPC と自作 MV3 拡張機能で AGY セッションタイトルごとにタブを自動グループ化 | ✅ 公開済み |
| 03 | [プロジェクト単位の `.agent/` 分離、デュアルプロトコル Hooks と読み取り専用 DB/Redis プラグイン実践](/ja/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) | マルチツールの設定ディレクトリ分離、静的 AST/heredoc によるエスケープ遮断、`--protocol agy` による共通ガードレール再利用、K3s ローカル読み取り専用 PG/Redis プラグインの認証情報マスク | ✅ 公開済み |
| 04 | [ローカル AGY 環境のバックアップ、クロスプラットフォーム対応と新規マシンへのワンクリック構築実践](/ja/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/) | 1.4 GB のディレクトリから 1.1 MB のホワイトリスト構成を抽出、`__HOME__`/`__NODE__` と `strip_keys` によるマルチホスト統合、シークレット漏洩ゲート、macOS/Windows 対応、Chrome 拡張 ID 固定と `init.sh` による初期構築 | ✅ 公開済み |
| 05 | [マルチセッション並行 Chrome 操作の衝突防止：タブ所有権の分離、デスクトップ入力の排他ロックと第6の状態色実践](/ja/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) | ローカル `pageId` の落とし穴を回避し、CDP `targetId` とファイルロックで双方向プロキシによるタブ所有権を強制分離・フォーカス奪取を防止；字句解析ベースの物理キーボード／マウス排他ロック；15 秒のフリッカー防止保持ウィンドウ付き `🟠` 第6の状態色を追加 | ✅ 公開済み |
| 06 | [ローカル設定からマルチホスト運用へ：超高速 Stop ゲート、3プラグイン分割とホスト別オンオフ実践](/ja/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) | `<1s` 差分 `Stop` ゲートと `transcriptPath` で無限ループと読み取り専用時の誤ブロックを根絶；プローブで MCP 名前空間を解明してネイティブ3プラグインへ分割；`strip_keys` でクラウドホスト側の `disable` を永続化；`agy-usage` と読み取り専用 Sidecar の実測評価と取捨選択 | ✅ 公開済み |

---

## 前提知識

`agy` CLI を初めて触る方は、先に基礎シリーズの最初の 2 本を読むことをおすすめします。

- [Google Antigravity (AGY) 入門：4つのエントリポイント、ディレクトリ構造とコアメカニズム](/ja/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)
- [`agy` CLI の日常ワークフローとよく使うコマンド](/ja/2026/11/28/antigravity/02-agy-cli-daily-workflow/)

👉 実践第 1 回：[`agy` 起動環境を改造する：`agyr` ラッパー、ディレクトリ単位のセッション分離と5色ターミナル通知](/ja/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)

---

*更新履歴：2026-12-09 コンパニオン OSS リポジトリ `hippo0913/agy-multi-session-kit` の導入セクションを追加；2026-12-01 エンジニアリング実践 #6（プロジェクト単位の超高速品質ゲート、3プラグイン構成、ホスト別オンオフとバックグラウンドコンポーネントの検証評価）を追加；2026-11-30 エンジニアリング実践 #5（マルチセッション並行 Chrome タブ分離、物理デスクトップ入力排他ロック、第6の状態色）を追加；2026-11-28 目次および第 1〜4 回（#1 ラッパーと通知、#2 MCP 遅延起動とタブグループ、#3 プロジェクト単位の防御線と読み取り専用プラグイン、#4 ローカル環境バックアップとクロスプラットフォーム初期構築）を公開。*
