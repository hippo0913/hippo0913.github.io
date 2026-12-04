---
title: "公式ドキュメント精読：JetBrains IDEs"
date: 2026-03-12 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP とツール連携
categories: [AI ツールシリーズ]
series: claude-code
series_index: 17
description: "Claude Code は専用の JetBrains プラグインを通じて IDE と深く統合され、インタラクティブな Diff ビューア、選択範囲のコンテキスト共有、診断情報の同期を提供します。本記事ではインストールと設定、リモート開発時の注意点、セキュリティリスクを詳しく解説します。"
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/ja/jetbrains
---

> 💬 hippo：本記事は Claude Code 公式ドキュメント精読シリーズの 1 本です。JetBrains 製 IDE でコードを書いている方に向けて、Claude Code を独立した外部ツールとしてではなく、IDE の一部として自然に統合する方法を解説します。

---

## 1. この機能は何か

Claude Code はターミナルファーストの AI コーディングアシスタントですが、JetBrains IDE と組み合わせて使うことでその体験は大きく向上します。公式の専用プラグインを導入すると、Claude が提案するコード変更を IDE 標準の Diff ビューア（左側に変更前、右側に変更後のコードを並べて視覚的に比較できるツール）上で直接プレビューでき、選択中のコードや IDE 内のエラー情報も Claude へ自動的に共有されます。

最大のメリットは一言に尽きます。**ターミナルと IDE の間を行き来する必要がなくなる**ことです。

現在サポートされている IDE は、JetBrains ファミリーの主力製品を幅広くカバーしています。

| IDE | 主な用途 |
|-----|---------|
| IntelliJ IDEA | Java / Kotlin 開発 |
| PyCharm | Python 開発 |
| Android Studio | Android アプリ開発 |
| WebStorm | フロントエンド / Node.js 開発 |
| PhpStorm | PHP 開発 |
| GoLand | Go 言語開発 |

> どの IDE でもプラグインの設定画面の場所は共通です：`Settings` → `Tools` → `Claude Code [Beta]`

<!-- more -->

---

## 2. 公式チュートリアル精読

### 2.1 5 つの主要機能

プラグインを有効にすると、次の機能が利用できるようになります。

| 機能 | ショートカット（Mac） | ショートカット（Win/Linux） | 説明 |
|------|--------------|-------------------|------|
| クイック起動 | `Cmd + Esc` | `Ctrl + Esc` | エディターから直接 Claude Code を開く |
| Diff 表示 | 自動トリガー | 自動トリガー | コードの変更を IDE 標準の Diff ビューアで表示する |
| 選択コンテキスト | 自動トリガー | 自動トリガー | 現在選択中のコードやタブを Claude へ自動共有する |
| ファイル参照 | `Cmd + Option + K` | `Alt + Ctrl + K` | `@File#L1-99` 形式の参照を挿入する |
| 診断情報の同期 | 自動トリガー | 自動トリガー | lint エラーや構文エラーを Claude へ自動同期する |

なかでも注目すべきは **Diff 表示** です。プラグインがない状態では、Claude が提案するコード修正はターミナル上にプレーンテキストで出力されるため、確認しづらい面があります。IDE と連携すれば標準の Diff ビューで確認でき、変更の承認・却下も直感的に行えます。

**選択コンテキスト** も手間を大きく減らしてくれます。コードの一部を選択した状態で Claude を呼び出せば、ファイルパスと選択範囲が自動的に渡されるため、「`UserService.java` の 50〜75 行目を見ています」と毎回手動で伝える必要がありません。

### 2.2 インストールと使い方

**前提条件**：あらかじめ Claude Code CLI をインストールしておきます。

```bash
# Claude Code CLI をインストール
npm install -g @anthropic-ai/claude-code
```

**プラグインのインストール**：IDE で `Settings` → `Plugins` → `Marketplace` を開き、「Claude Code [Beta]」を検索して Install をクリックしたあと、IDE を再起動します。

起動方法は 2 通りありますが、1 つ目の方法がおすすめです。

```bash
# 方法 1：IDE 内蔵ターミナルから起動（推奨）
# IDE の内蔵ターミナルを開き、プロジェクトルートにいることを確認して実行：
claude

# 方法 2：外部ターミナルから IDE に接続
claude
> /ide
```

方法 1 を推奨する理由は、すべての連携機能が自動的に有効化されるためです。方法 2 では起動後に `/ide` コマンドで手動接続する必要があり、さらに Claude を実行するディレクトリと IDE で開いているプロジェクトのルートディレクトリを一致させておく必要があります。

### 2.3 設定と特殊なケース

**Claude Code 側の設定**

Diff ビューアを有効にするには、diff tool を `auto` に設定して Claude が IDE 環境を自動検出できるようにします。

```bash
claude
> /config
# diff tool を auto に設定
```

**プラグイン側の設定**

設定パス：`Settings` → `Tools` → `Claude Code [Beta]`

| 設定項目 | 説明 | プラットフォーム制限 |
|--------|------|---------|
| Claude command | Claude コマンドのパスをカスタム指定（`claude`、`/usr/local/bin/claude`、`npx @anthropic/claude` などに対応） | なし |
| Suppress notification for Claude command not found | チェックすると「claude コマンドが見つからない」という通知を表示しなくなる | なし |
| Enable using Option+Enter for multi-line prompts | 有効にすると Option+Enter でプロンプト内に改行を入力可能。Option キーが意図せず奪われる場合は無効化（ターミナルの再起動が必要） | macOS のみ |
| Enable automatic updates | プラグインの更新を自動で確認・インストールし、再起動時に適用する | なし |

**ESC キー競合の解消**

JetBrains の組み込みターミナルには、デフォルトで ESC キーを押すとフォーカスがターミナルからエディターへ移る挙動があります。これは Claude Code を使う上で大きな支障になります。ESC を押して Claude の出力を中断したいのに、フォーカスだけがエディターへ移動してしまい、Claude の処理は止まらないためです。

対処手順は次のとおりです。

1. `Settings` → `Tools` → `Terminal` を開く
2. 次のいずれかを設定する
   - 「Move focus to the editor with Escape」のチェックを外す
   - または「Configure terminal keybindings」をクリックし、「Switch focus to Editor」のショートカットを削除する

**リモート開発**

JetBrains のリモート開発機能（SSH でサーバーに接続して開発する構成など）を使う場合、**プラグインはローカルクライアントではなくリモートホスト側にインストールする必要があります**。これは非常に起こりやすい設定ミスです。

インストール先：`Settings` → `Plugin (Host)`

**WSL 環境**

Windows Subsystem for Linux 環境では、ターミナル設定、ネットワークモード、ファイアウォールルールの追加設定が必要になる場合があります。詳しい手順は公式の [WSL トラブルシューティングガイド](https://code.claude.com/docs/ja/setup) を参照してください。

**セキュリティリスク：auto-edit モード**

公式ドキュメントでも明確に注意喚起されていますが、auto-edit モードを有効にすると、Claude が IDE の設定ファイルを変更する可能性があり、それらのファイルは IDE の起動時に自動的に実行されます。基本は手動承認モード（manual approve）を維持し、十分に信頼できるプロンプトの場面に限って自動編集を有効にすることが推奨されます。

---

## 3. hippo の実践ノウハウ

> 💬 hippo：ここからは実際に使ってみて遭遇した落とし穴と対処法です。

### 3.1 プラグインを入れたのに Diff 表示が効かない

初めて試したとき、PyCharm にプラグインをインストールしたあと、外部ターミナル（iTerm2）から `claude` を起動しました。その結果、コードの変更がターミナル上にプレーンテキストで表示されるだけで、Diff ビューアがまったく開きませんでした。

原因はシンプルで、外部ターミナルから起動すると Claude が IDE 環境を認識できないためです。IDE の組み込みターミナルから起動するか、毎回起動後に `/ide` を実行して手動接続すれば解決します。それ以降は、JetBrains を使うときは必ず組み込みターミナルから Claude を起動する習慣がつきました。

### 3.2 ESC キーが IDE に奪われる

この問題にはしばらく悩まされました。ターミナルで ESC を押して Claude の出力を止めようとしても、フォーカスがそのままエディターへ戻ってしまい、Claude の出力が止まらず流れ続けてしまいます。調べてみると JetBrains Terminal のデフォルトショートカットとの競合が原因で、2.3 節の手順どおり ESC によるフォーカス移動を無効化したところ解決しました。

### 3.3 リモート開発でプラグインが認識されない

IntelliJ の SSH リモート開発でサーバーに接続した際、ローカル側にプラグインをインストールしたものの機能が動きませんでした。試行錯誤の末に分かったのは、リモート開発ではプラグインをローカルではなくリモートホスト側にインストールする必要があるという点です。`Settings` → `Plugin (Host)` からインストールしたところ正常に動作しました。公式ドキュメントにも明記されているポイントですが、初回は見落としやすい落とし穴です。

### 3.4 auto-edit を使う際のセキュリティ上の工夫

以前は手間を省くために auto-edit モードを有効にしていましたが、実際に Claude が `.idea/` 配下の設定ファイルを編集する場面を確認しました。実害は出なかったものの、設定ファイルは IDE 起動時に自動実行される仕組み上、やはりリスクがあります。現在は、普段は手動承認モードで運用し、大規模な一括リファクタリングのように変更回数が多い作業のときだけ一時的に auto-edit をオンにして、作業完了後すぐにオフへ戻す運用にしています。

---

## 4. よくある質問

### プラグインが動作しない / IDE が検出されない

次の順番で切り分けてみてください。

1. IDE の組み込みターミナルから `claude` を実行しており、カレントディレクトリがプロジェクトのルートディレクトリになっているか確認する
2. IDE の設定でプラグインが有効になっているか確認する（`Settings` → `Plugins` → `Installed`）
3. IDE を完全に再起動する（反映までに 2 回再起動が必要なケースもあります）
4. リモート開発環境の場合：プラグインがリモートホスト側にインストールされているか確認する（`Settings` → `Plugin (Host)`）
5. WSL ユーザーの場合：[WSL トラブルシューティングガイド](https://code.claude.com/docs/ja/setup) を確認する

### コマンドが見つからない（command not found）

Claude アイコンをクリックした際に「command not found」と表示される場合は、CLI が正しくインストールされていないか、PATH が通っていません。

```bash
# CLI がインストール済みか確認
npm list -g @anthropic-ai/claude-code
```

インストール済みなのに IDE から見つからない場合は、プラグイン設定（`Settings` → `Tools` → `Claude Code [Beta]`）で Claude コマンドのフルパス（例：`/usr/local/bin/claude`）を手動指定してください。WSL 環境では、対応する WSL コマンド形式で指定する必要があります。

---

## 5. まとめ

JetBrains プラグインの最大の価値は、**Diff ビューアとの統合** と **自動コンテキスト共有** にあります。この 2 つの機能によって、Claude Code は「ターミナル上の独立したツール」から「IDE の一部」へと進化します。現時点ではまだ Beta 版のため、まれにターミナル出力のちらつきやフォーカス奪取といった細かな挙動が見られることもありますが、主要機能は安定して実用レベルに達しています。

押さえておきたいポイントは 4 つです。組み込みターミナルから起動すること、ESC キーの競合を解消すること、リモート開発ではホスト側へインストールすること、そして auto-edit モードは慎重に扱うことです。

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：Chrome で Claude Code を使う（ベータ版）](/ja/2026/03/25/ai-tools/official-docs/browser-control/)
- 次の記事：[公式ドキュメント精読：Claude Code Web 版](/ja/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/)

---

*本記事は [JetBrains IDEs - Claude Code Docs](https://code.claude.com/docs/ja/jetbrains) の精読をもとにまとめています*

*最終更新：2026-03-31*
