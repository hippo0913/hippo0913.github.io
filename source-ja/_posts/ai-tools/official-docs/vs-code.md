---
title: "公式ドキュメント精読：VS Code で Claude Code を使う"
date: 2026-03-14 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP とツール連携
categories: [AI ツールシリーズ]
series: claude-code
series_index: 15
description: "VS Code 拡張機能は Claude Code 公式推奨のグラフィカルインターフェースです。インライン Diff、@-mentions によるファイル参照、Plan モードでの計画承認、Checkpoints によるロールバック、内蔵 IDE MCP サーバーなどの主要機能を詳しく解説します。"
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/ja/vs-code
---

> 💬 hippo：本記事は Claude Code 公式ドキュメント精読シリーズの 1 本です。

---

## 1. この機能は何か

Claude Code の VS Code 拡張機能は、公式が推奨するグラフィカルな利用方法です。Claude Code の全機能を IDE に直接統合しており、ターミナルへ切り替えることなく AI 支援プログラミングを完結できます。

コマンドライン版（CLI）と比べ、拡張機能には次のような主なメリットがあります。

- **インライン Diff（Inline Diffs）**：コードの変更点がエディター上に diff 形式で直接表示されるため、どこが変わったかをひと目で把握できます
- **Plan モード**：Claude が先に計画を作成し、開発者が承認してから実行するため、変更内容をしっかりコントロールできます
- **@-Mentions による精密な参照**：`@` を使ってファイル、フォルダ、ターミナル出力を参照し、Claude に的確なコンテキストを渡せます
- **マルチセッション並列実行**：複数の対話ウィンドウを同時に開き、異なるタスクを並行して進められます
- **Checkpoints ロールバック**：対話内の任意の時点へいつでも巻き戻せるため、コードを壊してしまっても安心です

拡張機能と CLI は対話履歴および `~/.claude/settings.json` の設定を共有しており、両者を自由に切り替えながら補完的に使い分けられます。一部の高度な機能（`!` による bash ショートカットや Tab 補完など）は CLI のみで利用可能ですが、日常的な開発であれば拡張機能だけで十分に対応できます。

<!-- more -->

---

## 2. 公式チュートリアル精読

### 2.1 インストールとプロンプト入力欄の操作

**前提条件：**

- VS Code 1.98.0 以上
- Anthropic アカウント（拡張機能を初めて開く際にログインが求められます）
- VS Code と Cursor の両エディターに対応

**インストール方法：**

```bash
# 方法 1：拡張機能マーケットプレイスから検索してインストール
# Mac: Cmd+Shift+X → "Claude Code" を検索
# Windows/Linux: Ctrl+Shift+X → "Claude Code" を検索

# 方法 2：リンクを直接クリック
# VS Code: https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code
# Cursor: https://marketplace.cursorapi.com/items?itemName=anthropic.claude-code
```

インストールが完了すると、VS Code の右側に Claude パネルが表示されます。プロンプト入力欄の下部には、各機能への入り口が並んでいます。

**権限モードの切り替え**（下部のモードインジケーターをクリック）：

| モード | 動作 | 適用シーン |
|---|---|---|
| **Normal**（デフォルト） | ファイル操作を行うたびに確認を求める | 機密性の高いプロジェクト、初回利用時 |
| **Plan** | Claude が先に計画を説明し、承認後にコードを変更する | 複雑なタスク、変更範囲を管理したい場合 |
| **Auto-accept** | 確認を求めず Claude が直接コードを修正する | 慣れたユーザー、高速なイテレーション |
| **Bypass** | サンドボックス環境ですべての権限チェックをスキップする | CI/CD 環境、隔離された安全なコンテナ内 |

> 注意：Auto-accept モードおよび Bypass モードを利用するには Team プランが必要です。設定で `allowDangerouslySkipPermissions` を有効にすると、モード選択メニューにこれら 2 つの選択肢が表示されます。

**プロンプト入力欄のその他の機能：**

- **コマンドメニュー**：`/` を入力して開き、`/compact`（コンテキスト圧縮）、`/usage`（使用量の確認）、`/model`（モデル切り替え）、`/mcp`（MCP サーバー管理）、`/plugins`（プラグイン管理）などを実行できます
- **コンテキストインジケーター**：現在の対話で参照しているファイルやコンテキストを表示します
- **拡張思考（Extended Thinking）**：有効にすると、Claude がより詳細な推論プロセスを提示します
- **複数行入力**：`Shift+Enter` で送信せずに改行でき、長いプロンプトの記述に便利です

### 2.2 @-Mentions 参照とターミナル出力

`@` 記号は Claude に正確なコンテキストを渡すための基本手段であり、さまざまな参照方式に対応しています。

```markdown
<!-- ファイル名のあいまい検索 -->
> @auth のロジックを説明して
<!-- auth.js, AuthService.ts, authentication.py などにマッチ -->

<!-- フォルダ全体を参照（末尾にスラッシュ） -->
> @src/components/ にはどんなコンポーネントがある？

<!-- 行番号の範囲を指定 -->
> @app.ts#5-10 この数行のコードはどういう意味？

<!-- 大容量 PDF のページ範囲を指定して参照 -->
> @report.pdf#1-5 最初の 5 ページを要約して

<!-- ターミナル出力を参照 -->
> @terminal:build ビルドでどんなエラーが出ているか確認して
```

**ショートカット操作：**

- `Option+K`（Mac）/ `Alt+K`（Windows）：現在のファイルパスと選択中の行番号の参照を自動挿入
- `Shift+ファイルのドラッグ`：エクスプローラーからプロンプト入力欄へファイルをドラッグして添付
- 参照の横にある**選択インジケーター**をクリックすると、Claude からの可視／非表示を切り替えられます

エディター上でコードを選択している場合、Claude はその選択範囲を自動的に認識するため、手動で参照を追加する必要はありません。

### 2.3 カスタムワークフローとマルチセッション

**パネル配置の柔軟な調整：**

Claude パネルは右サイドバーに固定されているわけではなく、ドラッグ操作で好みの場所へ移動できます。

- **セカンダリサイドバー**（右側の第 2 サイドバー）：コーディング中も Claude を常時表示でき、おすすめのレイアウトです
- **プライマリサイドバー**：他のパネルと左側の領域を共有します
- **エディター領域**：コードのタブと並べて表示します

ドラッグ方法は通常の VS Code パネルと同じで、パネルのタイトルバーをつかんで移動先の領域へドロップするだけです。

**複数セッションの並列実行：**

- `Cmd+Shift+Esc`（Mac）/ `Ctrl+Shift+Esc`（Windows）：新しいタブで新規対話を開く
- `Cmd+N`（Mac）/ `Ctrl+N`（Windows）：新規対話を開始（Claude パネルにフォーカスがあり、`enableNewConversationShortcut` が有効な場合に動作）

**Spark アイコンのステータスインジケーター：**

エディター右上の Spark アイコンには、状態を示すドットが表示されます。

- **青いドット**：対応待ちの権限リクエストあり（Claude が確認を待機中）
- **オレンジのドット**：バックグラウンドタスクが完了（Claude が結果の確認を待機中）

**Claude.ai からのリモートセッション復元：**

Claude.ai の Web 版で進行中の対話がある場合（Claude.ai Subscription でのログインが必要）、拡張機能側から引き継いで再開できます。パネル上部のドロップダウンメニューを開き、該当するリモートセッションを選択してください。

**ターミナルモード：**

設定で `useTerminal` にチェックを入れると、Claude が統合ターミナル内で CLI モードとして起動し、拡張機能の UI 外枠を保ったままターミナルベースで対話できます。

### 2.4 設定項目と Plugins 管理

VS Code 拡張機能の設定には 2 種類あります。

1. **拡張機能設定**：VS Code の `settings.json` に、`claudeCode.` プレフィックス付きで記述します
2. **Claude Code 設定**（`~/.claude/settings.json`）：拡張機能と CLI で共有され、許可コマンド、環境変数、Hooks、MCP サーバーなどを管理します

**拡張機能設定の一覧：**

| 設定項目 | デフォルト値 | 説明 |
|---|---|---|
| `selectedModel` | `default` | 新規対話で使用するモデル。対話中に `/model` で一時変更も可能 |
| `useTerminal` | `false` | グラフィカルパネルの代わりにターミナルモードを使用 |
| `initialPermissionMode` | `default` | 新規対話の権限モード：`default` / `plan` / `acceptEdits` / `auto` / `bypassPermissions` |
| `preferredLocation` | `panel` | Claude を開く位置：`sidebar`（右サイドバー）または `panel`（新規タブ） |
| `autosave` | `true` | Claude がファイルを読み書きする前に自動保存する |
| `useCtrlEnterToSend` | `false` | Enter ではなく Ctrl/Cmd+Enter で送信する |
| `enableNewConversationShortcut` | `false` | `Cmd/Ctrl+N` による新規対話の開始を有効にする |
| `hideOnboarding` | `false` | オンボーディングガイドを非表示にする |
| `respectGitIgnore` | `true` | ファイル検索時に `.gitignore` の対象ファイルを除外する |
| `environmentVariables` | `{}` | Claude プロセスへ渡すカスタム環境変数 |
| `disableLoginPrompt` | `false` | ログインプロンプトをスキップ（サードパーティプロバイダー利用向け） |
| `allowDangerouslySkipPermissions` | `false` | モード選択に Auto と Bypass を追加（Team プランが必要） |
| `claudeProcessWrapper` | - | Claude プロセスの起動に使う実行ファイルのパス（エンタープライズのカスタム構成向け） |

**おすすめの設定例（`settings.json`）：**

```json
{
  "claudeCode.selectedModel": "claude-sonnet-4-6",
  "claudeCode.initialPermissionMode": "plan",
  "claudeCode.preferredLocation": "sidebar",
  "claudeCode.autosave": true,
  "claudeCode.enableNewConversationShortcut": true
}
```

**Plugins 管理：**

プロンプト入力欄で `/plugins` と入力すると、グラフィカルな管理画面が開きます。インストール時には適用スコープを選択できます。

| スコープ | 説明 |
|---|---|
| ユーザースコープ（自分用にインストール） | すべてのプロジェクトで利用可能 |
| プロジェクトスコープ（このプロジェクト用にインストール） | 共同作業者と共有 |
| ローカルスコープ（ローカルにインストール） | 自分のみ可視、このリポジトリ限定 |

**Marketplaces** タブへ切り替えると、GitHub リポジトリ、URL、またはローカルパスを入力してカスタムプラグインソースを追加できます。

### 2.5 Git 連携と高度な機能

**Git 連携：**

対話の中で Claude に直接コミット、PR 作成、ブランチをまたいだ作業を指示できます。Claude は現在の Git ステータスとブランチを自動的に検出します。

**Worktree による並列タスク：**

`--worktree`（`-w`）を使うと、隔離された環境で Claude を起動でき、複数インスタンスが互いに干渉せずに作業を進められます。

```bash
# 独立した worktree で認証機能を開発
claude --worktree feature-auth
# または省略形
claude -w feature-auth

# ターミナル 1：メインブランチでバグ修正
claude

# ターミナル 2：新しい worktree で決済機能を開発
claude -w feature-payment
```

**Chrome ブラウザ連携：**

Claude in Chrome 拡張機能（1.0.36 以上）をインストールすると、対話内で `@browser` を使ってブラウザを参照できます。

```markdown
> @browser go to localhost:3000 and check the console for errors
```

Claude はログイン状態を共有したままブラウザタブを開けるため、認証が必要な Web サイトにアクセスしてテストを行うことも可能です。

**URI ハンドラー：**

拡張機能には `vscode://anthropic.claude-code/open` プロトコルが登録されており、外部ツールから Claude Code のタブを直接開けます。

```bash
# macOS
open "vscode://anthropic.claude-code/open"

# Linux
xdg-open "vscode://anthropic.claude-code/open"

# Windows
start "vscode://anthropic.claude-code/open"

# prompt パラメータ付き（URL エンコード）
vscode://anthropic.claude-code/open?prompt=review%20my%20changes

# 指定セッションを再開
vscode://anthropic.claude-code/open?session=abc123
```

**内蔵 IDE MCP サーバー：**

拡張機能が動作している間、ローカルの MCP サーバーが自動起動し、次の 2 つのツールを提供します。

| ツール名 | 機能 | ファイル書き込み |
|---|---|---|
| `getDiagnostics` | VS Code の Problems パネルに表示されているエラーや警告を取得 | なし |
| `executeCode` | Jupyter notebook カーネル上でコードを実行（毎回確認あり） | あり |

セキュリティ設計の細部として、サーバーは外部からアクセスできない `127.0.0.1` のランダムな上位ポートにバインドされます。さらに、起動のたびに新しいランダムな認証トークンが生成され、トークンファイルの権限は `0600`（現在のユーザーのみ読み取り可能）に設定されます。

**CLI と拡張機能の機能比較：**

| 機能 | CLI | VS Code 拡張機能 |
|---|---|---|
| コマンドと Skills | すべて対応 | サブセット（`/` を入力して確認） |
| MCP サーバー設定 | フル対応 | 一部対応（CLI で追加し、`/mcp` で管理） |
| Checkpoints | 対応 | 対応 |
| `!` bash ショートカット | 対応 | 非対応 |
| Tab 補完 | 対応 | 非対応 |
| グラフィカル Diff 表示 | 非対応 | 対応 |
| @-mentions のビジュアル表示 | 非対応 | 対応 |

**アンインストール後のクリーンアップ：**

拡張機能をアンインストールした後、ローカルデータを完全に削除したい場合は次を実行します。

```bash
rm -rf ~/.vscode/globalStorage/anthropic.claude-code
```

---

## 3. hippo の実践経験

> 💬 hippo：実際に使ってみて踏んだ落とし穴と、その対処ノウハウをまとめました。

### 3.1 遭遇した問題

**問題 1：Spark アイコンが表示されない**

拡張機能をインストールした直後、エディター右上に Claude の Spark アイコンが見当たらず、最初はインストールに失敗したのかと思いました。

**原因**：Spark アイコンは**ファイルを 1 つ開いて初めて**エディターツールバーに表示されます。フォルダを開いただけでは表示されず、具体的なコードファイルを開く必要があります。

**問題 2：Plan モードでどこから承認すればよいか分からない**

初めて Plan モードを使ったとき、Claude が計画を作成してくれたものの、どこをクリックして承認すればよいのか迷いました。

**原因**：VS Code は計画を 1 つの完全な Markdown ドキュメントとして自動的に開きます。そのドキュメント内にインラインコメントを追記してフィードバックを返したうえで、承認ボタンを押して実行へ進める仕組みです。

### 3.2 私の解決策

**Spark アイコンが表示されないときの 5 ステップ切り分け手順：**

1. フォルダだけでなく、具体的なコードファイルを 1 つ開く
2. それでも表示されない場合、VS Code のバージョンが 1.98.0 以上か確認する
3. `Developer: Reload Window` コマンドを実行してウィンドウを再読み込みする
4. 他の拡張機能との競合を確認する（他の AI 系拡張機能を一時的に無効化して検証）
5. ワークスペースが「信頼されていない」状態（Restricted Mode）になっていないか確認する（制限モードでは拡張機能の動作が制限されます）

**おすすめのパネルレイアウト：**

私は Claude パネルをセカンダリサイドバー（右側の第 2 サイドバー）にドラッグして配置し、コーディング中も常時見える状態にしています。さらに `Cmd+Shift+Esc` で新しいタブに 2 つ目の対話を開き、片方で実装、もう片方でレビューを並行して進めると、互いに干渉せず快適です。

**権限モードの使い分け方針：**

- **導入初期**：Plan モードを使い、Claude の作業内容を確認してから承認する
- **慣れてきたら**：Auto-accept へ切り替え、承認ステップを減らしてテンポを上げる
- **機密性の高いプロジェクト**：Normal モードを使い、すべてのステップを逐一確認する

**CLI と拡張機能の連携運用：**

高度な設定の一部は CLI でのみ実行できます。私の場合は、統合ターミナル上で `claude mcp add` を実行して MCP サーバーを追加し、その後の確認や管理は拡張機能内の `/mcp` から行う運用にしています。

```bash
# ターミナルから MCP サーバーを追加
claude mcp add --transport http github https://api.githubcopilot.com/mcp/

# その後、拡張機能内で /mcp を実行して確認
```

### 3.3 実践上のアドバイス

1. **セキュリティとプライバシー**：Auto モードでは、Claude が `settings.json` などの設定ファイルを変更できます。ワークスペースが制限モード（Restricted Mode）にある場合は、機密設定の意図しない変更を防ぐため、Normal または Plan モードのままにしておくことをおすすめします。

2. **@-mentions でコンテキストを絞り込む**：プロジェクト全体を探索させるよりも、特定のファイルやコード範囲へフォーカスさせたほうがはるかに効率的です。`Option+K` / `Alt+K` のショートカットを使って素早く参照を挿入しましょう。

3. **対話履歴の検索を活用する**：パネル上部のドロップダウンメニューでは、キーワードによる過去の対話検索が可能です。要件を一から説明し直すよりもずっと手早く作業を再開できます。

---

## 4. よくある質問

**Q: Spark アイコンが表示されないときはどうすればよいですか？**

A: 次の順に確認してください。1) コードファイルを 1 つ開く、2) VS Code のバージョンが 1.98.0 以上か確認する、3) `Developer: Reload Window` を実行する、4) 競合しそうな他の AI 拡張機能を無効化する、5) ワークスペースが制限モードになっていないか確認する。あるいは、ステータスバー右下にある「✱ Claude Code」を直接クリックすることでも開けます。

**Q: Claude Code が応答しなくなった場合はどうすればよいですか？**

A: 次の 3 ステップで切り分けます。1) ネットワーク接続を確認し、API へ到達できるかチェックする、2) 新しい対話を開いて動作を試す、3) ターミナルで `claude` を実行して正常に動くか確認する。CLI は正常なのに拡張機能だけ動かない場合は拡張機能のバージョンに起因する可能性があるため、アップデートまたは再インストールを試してください。

**Q: 拡張機能と CLI の対話履歴は共通ですか？**

A: はい、同一の履歴を共有します。ターミナルで `claude --resume` を実行すれば拡張機能で始めた対話を引き継げますし、逆に拡張機能パネル上部のドロップダウンメニューからも CLI で作成した対話を参照できます。

**Q: 拡張機能でコードを自動修正させることはできますか？**

A: 可能です。`initialPermissionMode` を `acceptEdits` または `auto` に設定すると、確認なしで Claude が直接コードを修正します。ただし、`auto` モードでは `settings.json` などの設定ファイルも変更対象になり得るため、まずは機密性の低いプロジェクトで試すことをおすすめします。

**Q: 拡張機能で MCP を設定するにはどうすればよいですか？**

A: CLI から `claude mcp add --transport http github https://api.githubcopilot.com/mcp/` のように追加したあと、拡張機能側で `/mcp` を実行して設定済みサーバーを確認・管理します。

**Q: 拡張機能をアンインストールするとデータも消えますか？**

A: 拡張機能のローカルデータは `~/.vscode/globalStorage/anthropic.claude-code` に保存されており、アンインストールだけでは自動削除されません。完全にクリーンアップしたい場合は、このディレクトリを手動で削除してください。

---

## 5. まとめ

VS Code 拡張機能は Claude Code の利用方法として特におすすめです。ビジュアルな Diff で変更点がひと目で分かり、Plan モードで AI 支援プログラミングを安全にコントロールでき、@-mentions で的確なコンテキストを共有できます。基本のショートカットとして、`Cmd+Esc`（フォーカス切り替え）、`Option+K`（ファイル参照の挿入）、`Cmd+Shift+Esc`（新規タブを開く）の 3 つを押さえておくと便利です。高度な操作は CLI、日常のコーディングは拡張機能というように、両者をうまく使い分けて活用しましょう。

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：Desktop クイックスタート](/ja/2026/03/15/ai-tools/official-docs/desktop-quickstart/)
- 次の記事：[公式ドキュメント精読：Chrome で Claude Code を使う（ベータ版）](/ja/2026/03/25/ai-tools/official-docs/browser-control/)

---

*本記事は [VS Code で Claude Code を使う](https://code.claude.com/docs/ja/vs-code) の精読をもとにまとめています*

*最終更新：2026-03-31*
