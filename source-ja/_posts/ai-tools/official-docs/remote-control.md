---
title: "公式ドキュメント精読：Remote Control リモートコントロール"
date: 2026-03-10 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP とツール連携
categories: [AI ツールシリーズ]
series: claude-code
series_index: 19
description: "Remote Control を使うと、スマートフォンやブラウザから PC 上で実行中の Claude Code セッションを引き継いで操作できます。セッション自体はローカルで実行され続け、リモート端末はあくまで「リモコン」として機能します。"
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/ja/remote-control
---

> 💬 hippo：本記事は Claude Code 公式ドキュメント精読シリーズの 1 本です。

---

## 1. この機能は何か

PC 上で Claude Code を使ってコードを書いていて、途中でソファに横になって休みたくなった場面を想像してみてください。そんなとき、スマートフォンを取り出して Claude アプリを開くだけで、直前までの会話をそのまま続けられる――これが **Remote Control（リモートコントロール）** です。

**中核となる仕組み**：Claude Code のセッション自体は常にローカル PC 上で実行されており、スマートフォンやブラウザはあくまでリモートウィンドウとして機能します。そのため、ローカルのファイルシステム、MCP サーバー（AI が外部ツールと接続するための標準プロトコル）、プロジェクト設定がすべてそのまま利用でき、PC の前に座って操作しているときと変わりません。

Remote Control の 3 つのメリット：
- **完全な環境をそのまま利用可能**：ローカルファイル、ツールチェーン、MCP 設定がすべて維持される
- **マルチデバイスでリアルタイム同期**：ターミナル、ブラウザ、スマートフォンの 3 端末間でメッセージが同期される
- **切断時の自動再接続**：PC のスリープやネットワークの一時的な途切れから復帰すると自動で再接続される

**Claude Code Web 版との違い**：どちらも `claude.ai/code` のインターフェースを使用しますが、仕組みは本質的に異なります。Remote Control はローカル PC 上で実行されるため完全な開発環境を維持できます。一方、Web 版は Anthropic のクラウド上で動作するため、GitHub からリポジトリをクローンする必要があり、MCP やプロジェクト設定も改めて構成しなければなりません。

<!-- more -->

---

## 2. 公式チュートリアル精読

### 2.1 利用前の準備

利用を始める前に、お使いの環境が以下の条件を満たしているか確認してください。

| 要件 | 説明 |
|------|------|
| サブスクリプションプラン | Pro、Max、Team、Enterprise で利用可能。**API Key は非対応** |
| 認証方式 | claude.ai アカウントでのログインが必須。`claude` を起動して `/login` を実行する |
| ワークスペースの信頼 | 対象プロジェクトのディレクトリで少なくとも 1 回は `claude` を実行し、信頼ダイアログを承認しておく |
| Team / Enterprise | 管理者が管理画面で Remote Control のスイッチを有効化する必要がある |

### 2.2 3 つの起動方法

**方法 1：サーバーモード（長時間の運用におすすめ）**

プロジェクトディレクトリで `claude remote-control` を実行すると、プロセスが常駐してリモート接続を待機します。ターミナルにセッション URL が表示され、スペースキーを押すと QR コードを表示できます。

```bash
# サーバーモード：プロセスを起動したままリモート接続を待機
claude remote-control

# カスタムセッション名を指定
claude remote-control --name "My Project"

# worktree を使用して並行セッションを分離
claude remote-control --spawn worktree
```

サーバーモードの主なオプション：

| オプション | 説明 |
|------|------|
| `--name` | セッションタイトルを任意に指定。`claude.ai/code` のセッション一覧に表示される |
| `--spawn` | 並列セッションの作成方式：`same-dir`（デフォルト、同一ディレクトリを共有）または `worktree`（独立した git worktree を作成） |
| `--capacity` | 最大同時セッション数（デフォルトは 32） |
| `--verbose` | 接続およびセッションの詳細ログを表示する |
| `--sandbox` / `--no-sandbox` | サンドボックス分離の有効化／無効化（デフォルトは無効） |

**方法 2：対話セッション＋リモートコントロール**

通常の対話セッションを起動しつつ、同時にリモートコントロールも有効にします。ターミナルから通常どおり対話しながら、スマートフォンやブラウザからも接続できます。

```bash
# 対話セッション + リモートコントロール
claude --remote-control
# または名前を指定
claude --remote-control "My Project"
# 省略形
claude --rc
```

**方法 3：既存のセッションから有効化する**

すでに Claude Code のセッションを開始している状態から一時的にリモートコントロールを有効にしたい場合は、コマンドを入力するだけで現在の会話履歴をそのまま引き継げます。

```bash
# 既存のセッションからリモートコントロールを有効化
/remote-control
# 省略形
/rc
# 名前を指定
/remote-control My Project
```

### 2.3 接続方法・セキュリティ・トラブルシューティング

**3 つの接続方法**：

1. **URL で直接接続**：ターミナルに表示されたセッション URL を任意のブラウザで開く
2. **QR コードをスキャン**：スマートフォンで読み取ると Claude アプリへ直接遷移する
3. **セッション一覧から探す**：`claude.ai/code` または Claude アプリ上で名前から検索する。オンライン状態のリモートセッションには PC アイコンと緑色のドットが表示される

まだ Claude アプリをインストールしていない場合は、Claude Code 内で `/mobile` を実行するとダウンロード用の QR コードが表示されます。

**ネットワークとセキュリティ**：Remote Control はアウトバウンド接続方式を採用しており、ローカルの Claude Code は HTTPS のアウトバウンドリクエストのみを送信し、インバウンドポートは一切開放しません。すべての通信は TLS で暗号化され、用途ごとに分離された複数の短期クレデンシャルがそれぞれ独立して有効期限切れになる仕組みです。

**グローバル有効化**：毎回すべての対話セッションで自動的にリモートコントロールを登録したい場合は、`/config` を実行して「Enable Remote Control for all sessions」を `true` に設定してください。

**Remote Control と Claude Code Web 版の比較**：

| 比較項目 | Remote Control | Claude Code Web 版 |
|--------|----------------|-------------------|
| 実行場所 | ローカル PC | Anthropic のクラウドサーバー |
| ファイルシステム | ローカル環境をそのまま利用可能 | GitHub からのクローンが必要 |
| MCP サーバー | ローカル設定をそのまま利用可能 | クラウド側で再設定が必要 |
| ツール・プロジェクト設定 | すべて継承 | 改めて設定が必要 |
| 適した用途 | ローカルで進行中の作業をそのまま継続したい場合 | ローカル環境不要の手軽なタスク |

---

## 3. hippo の実践ノウハウ

> 💬 hippo：以下は私が実際に使ってみて踏んだ落とし穴と対処法です。

### 3.1 `DISABLE_TELEMETRY` の落とし穴

初めて Remote Control を使おうとしたとき、いきなり「Remote Control is not yet enabled for your account」というエラーが出ました。しばらく調べて分かった原因は、以前設定していた `DISABLE_TELEMETRY` 環境変数でした。この変数が有効になっていると Claude Code と Anthropic サーバー間の通信が遮断され、リモートコントロール機能を登録できなくなります。

```bash
# これらの環境変数が設定されているか確認
env | grep -E "CLAUDE_CODE_DISABLE|DISABLE_TELEMETRY|CLAUDE_CODE_USE_BEDROCK"

# 設定を解除してから再試行
unset DISABLE_TELEMETRY
unset CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC

# verbose モードでデバッグ
claude remote-control --verbose
```

### 3.2 組織ポリシーによる無効化の切り分け

Team または Enterprise ユーザーで「disabled by your organization's policy」と表示された場合は、次の順序で確認してください。

1. `/status` を実行し、ログイン方式とサブスクリプションプランを確認する
2. API Key 認証になっていないか確認する（Remote Control には claude.ai の OAuth ログインが必須）
3. 管理者に連絡し、`claude.ai/admin-settings/claude-code` で Remote Control のスイッチを有効化してもらう

管理画面でスイッチがグレーアウトしている場合は、組織で設定されているデータ保持ポリシーやコンプライアンスポリシーが Remote Control と競合しているため、Anthropic サポートへの問い合わせが必要です。

### 3.3 サーバーモードと対話モードの使い分け

- **長期タスクはサーバーモード**：`claude remote-control` は独立したプロセスとして動作するため安定性が高く、`--spawn worktree` を組み合わせれば複数人での作業時にもファイル競合を防げます
- **ローカル操作と併用するなら対話モード**：`claude --rc` ならローカル入力とリモート操作を同時に行えて柔軟ですが、ターミナルを閉じると終了してしまいます

実運用上、気をつけたい制約が 2 つあります。ターミナルを閉じるとセッションはその時点で終了すること、そしてネットワークが約 10 分以上切断されるとセッションがタイムアウトすることです。

---

## 4. よくある質問

**Q: Remote Control は API Key 認証に対応していますか？**

A: 非対応です。claude.ai アカウントでのログイン（OAuth）が必須になります。環境変数 `ANTHROPIC_API_KEY` を設定している場合は、事前に解除（`unset`）してください。

**Q: 複数のリモートセッションを同時に開けますか？**

A: 対話モードでは、1 つの Claude Code インスタンスにつき 1 つのリモートセッションのみ対応しています。複数のセッションを並列実行したい場合は、サーバーモードで `--spawn` オプションを使用してください。

**Q: PC がスリープするとセッションは切れますか？**

A: オンラインに復帰すれば自動で再接続されます。ただし、ネットワークの切断が約 10 分を超えるとセッションがタイムアウトして終了するため、その場合は再起動が必要です。

**Q: Remote Control と Dispatch の違いは何ですか？**

A: Dispatch はスマートフォンからメッセージを送信して新しいタスクを起動する機能であるのに対し、Remote Control はすでに実行中のセッションを直接操作する機能です。一言で言えば、Dispatch は「タスクの依頼」、Remote Control は「遠隔運転」にあたります。

---

## 5. 適切な方法の選び方

Claude Code には、ターミナルの前から離れていても作業を継続できる仕組みが複数用意されています。目的に応じて使い分けましょう。

| 方式 | トリガー方法 | Claude の実行場所 | セットアップの手間 | 適した用途 |
|------|----------|-----------------|------------|----------|
| **Dispatch** | Claude モバイルアプリからタスクメッセージを送信 | ローカル PC（Desktop） | モバイルアプリと Desktop のペアリングが必要 | 離席中にタスクを委任したい場合。最も手軽に導入可能 |
| **Remote Control** | `claude.ai/code` または Claude モバイルアプリから実行中のセッションを操作 | ローカル PC（CLI または VS Code） | `claude remote-control` を実行 | 別の端末から進行中の作業をそのまま操作したい場合 |
| **Channels** | Telegram・Discord などのチャットアプリや自前サーバーからイベントをプッシュ | ローカル PC（CLI） | channel プラグインの導入または独自開発 | CI 失敗やチャットメッセージなど外部イベントへの応答 |
| **Slack** | チームチャンネルで `@Claude` にメンション | Anthropic クラウド | Slack アプリの導入と Claude Code on the web の有効化 | チームチャット上での PR 作成やコードレビュー |
| **Scheduled tasks** | スケジュールを設定して定期実行 | CLI、Desktop、またはクラウド | 実行頻度を選択 | 毎日のコードレビューなど定型作業の自動化 |

**クイック選択ガイド**：
- スマートフォンから現在のセッションを続けたい → **Remote Control**
- 離席中に新しいタスクを依頼したい → **Dispatch**
- 外部イベント（CI 失敗など）に反応させたい → **Channels**
- Slack 上で使いたい → **Slack 連携**
- 定期的に自動実行したい → **Scheduled tasks**

---

## 6. まとめ

Remote Control を使えば、スマートフォンやブラウザからローカルの Claude Code セッションを「リモコン操作」できます。セッション自体は常にローカル PC 上で実行されるため、ファイルシステム、MCP 設定、プロジェクト構成をすべてそのまま維持できるのが大きな強みです。長時間のタスクにはサーバーモード、ローカル操作と併用したい場面では対話モードを選ぶのがおすすめです。

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：Claude Code Web 版](/ja/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/)
- 次の記事：[公式ドキュメント精読：Claude Code GitHub Actions](/ja/2026/03/09/ai-tools/official-docs/github-actions/)

---

*本記事は [Remote Control を使って任意のデバイスからローカルセッションを継続する](https://code.claude.com/docs/ja/remote-control) の精読をもとにまとめています*

*最終更新：2026-03-31*
