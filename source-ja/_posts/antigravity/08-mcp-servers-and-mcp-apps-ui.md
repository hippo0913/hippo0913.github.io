---
title: "MCP と MCP Apps：外部ツール連携と ui:// 埋め込みインターフェース"
date: 2026-11-28 18:50:00
updated: 2026-11-28 18:50:00
tags:
  - Antigravity
  - Gemini
  - MCP とツール連携
categories:
  - Antigravity 実践
series: antigravity
series_index: 8
description: "Google Antigravity の MCP 連携（Stdio / Streamable HTTP）、agy mcp コマンドと遅延ローディングによるトークン節約メカニズムを解説し、さらに SEP-1865 ベースの MCP Apps（ui:// 隔離 iframe、サイドバーエントリ、CSP、ホットリロードデバッグ）まで掘り下げます。"
cover: /img/antigravity/08-mcp-apps-cover.webp
---

これまでの記事で解説してきた Rules、Skills、Hooks は、いずれも「Agent がローカルでどう考え、どの手順で作業し、実行前にどうインターセプトするか」を解決する仕組みでした。しかし、実際に Antigravity を日々の開発ワークフローへ組み込むと、すぐに別の必須要件にぶつかります。社内の Jira チケットを検索する、サードパーティ製ライブラリの最新ドキュメントを読む、ローカルのブラウザを操作して画面をデバッグする、あるいは調査結果をそのままクリック・編集できるボードとして描画する——といったニーズです。

こうした外部連携を担うのが **MCP（Model Context Protocol）** です。ただし、MCP を本当に使いこなそうとすると、多くの人が次の 3 点でつまずきます。

1. **リモートサービスに接続できない**：古いドキュメントに載っていた `/sse` の URL をそのまま設定に書いてしまい、何度試してもハンドシェイクに失敗する。
2. **コンテキスト消費が急に跳ね上がる**：`chrome-devtools`、`memory`、`context7` など 3〜4 個のサーバーをつないだだけで、コードを 1 行も書き始める前から 10,000〜20,000 トークンがコンテキストから削られる。
3. **プレーンテキスト出力では操作性が悪すぎる**：チケット一覧やタスクボード、DB テーブル構造のプレビューが数百行の Markdown で出力され、ステータスを 1 つ変更するだけでも再度プロンプトを打ってモデルに実行し直させる羽目になる。

本記事では、ローカル環境の `agy v1.5.19` による実測と、公式の `mcp_servers.md` および `mcp-app-development` 仕様に基づき、Antigravity の MCP トランスポート設定、CLI 管理、Lazy Loading によるトークン節約メカニズム、そしてまだ活用している人が少ない **MCP Apps（`ui://` 埋め込みインタラクティブ UI）** まで順を追って詳しく解説します。

<!-- more -->

![MCP トランスポートアーキテクチャと MCP Apps ui:// 隔離 iframe の通信メカニズム](/img/antigravity/08-mcp-and-apps-map.webp)

---

## 1. MCP 設定の配置場所、2 種類のトランスポートと `/sse` の落とし穴

Antigravity では、MCP Server の定義はすべて `mcp_config.json` に記述します。適用スコープに応じて配置場所は 2 か所に分かれます。

| 設定ファイルの場所 | 適用スコープ | 名前空間と変数サポート | 適した用途 |
| :--- | :--- | :--- | :--- |
| `~/.gemini/config/mcp_config.json` | グローバル（全セッションで自動有効） | 設定した server 名をそのまま使用 | 個人で常用する基礎ツール（ドキュメント検索、メモリ、ブラウザデバッグ） |
| `plugins/<name>/mcp_config.json` | 所属プラグインの有効／無効に連動 | 自動で `<plugin>_<server>` プレフィックスを付与；`${PLUGIN_ROOT}` と `${PLUGIN_DATA}` をサポート | チーム共有ツール、独自フロントエンド UI を持つ MCP Apps |

### 1. サポートされるトランスポートは 2 種類のみ：Stdio と Streamable HTTP

標準的な `mcp_config.json` の構成は次のとおりです。

```json
{
  "mcpServers": {
    "sqlite-helper": {
      "command": "sqlite-mcp-server",
      "args": ["/path/to/database.db"],
      "env": {
        "DB_READONLY": "true"
      }
    },
    "remote-service": {
      "url": "https://mcp.mycompany.com/mcp"
    }
  }
}
```

2 種類のトランスポートで指定するフィールドは非常にシンプルです。

- **Stdio（ローカルプロセス）**：Language Server がローカルの実行ファイルやスクリプトを直接起動し、標準入出力で通信します。`command` が必須で、`args`（文字列配列）と `env`（プロセスへ注入する環境変数のキー・バリューオブジェクト）は任意です。
- **Streamable HTTP（リモートサービス）**：MCP 2025-03-26 仕様に準拠しており、`url` を指定するだけで動作します（初期設定との互換性のため、旧キー名の `serverUrl` も認識されます）。

{% note warning %}
**頻出の落とし穴：旧版 HTTP+SSE（MCP spec 2024-11-05）は非対応**
初期のオープンソース MCP サーバーの多くは、デフォルトで `/sse` エンドポイントを公開しています。しかし Antigravity は旧版 HTTP+SSE トランスポートに**対応していない**ため、`url` に `/sse` を指定すると即座に接続エラーになります。リモートサービスには必ず Streamable HTTP エンドポイント（通常は `/mcp`）を指定してください。どうしても上流サービスが旧 SSE にしか対応しておらず当面アップグレードできない場合は、次善策として `mcp-remote` のような Stdio ブリッジでラップし、`mcp_config.json` には Stdio 方式で記述します。
```json
{
  "mcpServers": {
    "legacy-sse-bridge": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://legacy.example.com/sse"]
    }
  }
}
```
{% endnote %}

### 2. `agy mcp` によるサーバー管理：引数順序の厳守ルール

JSON を手編集したくない場合は、`agy mcp` の 5 つのサブコマンド（`add`、`remove`、`list`、`enable`、`disable`）を使えます。

手元の環境で `agy mcp add --help` を実行すると、必ず押さえておくべき重要なルールが記載されています。**すべてのフラグ（`-e`/`--env`、`-H`/`--header`、`-t`/`--type`）は `<name>` より前に書かなければならない**という点です。うっかりサーバー名の後ろに `-e` や `-H` を付けると、コマンドは即座に実行を拒否します。

あわせて覚えておくと便利な挙動が 2 つあります。
- ターゲット引数が `http://` または `https://` で始まる場合、CLI が自動的に `http` タイプと判定するため、通常は `-t http` を明示する必要はありません。
- Stdio の起動コマンドやその引数自体が `-` で始まる場合は、`<name>` とコマンドの間に `--` を挟んで区切り、CLI 自身のフラグとして誤解釈されるのを防ぎます。

よく使う 3 パターンの実例は次のとおりです。

```bash
# 1. ローカル Stdio：npx でファイルシステム MCP を起動
agy mcp add fs npx -y @modelcontextprotocol/server-filesystem /work

# 2. リモート Streamable HTTP：-H は <name> の前に記述し、https は自動で http 型として認識
agy mcp add -H "Authorization: Bearer YOUR_TOKEN" api https://example.com/mcp

# 3. 環境変数付きコンテナ化 Stdio：-e を前に置き、コマンド引数に -i を含む場合は -- で区切る
agy mcp add -e GITHUB_TOKEN=ghp_xxx gh -- docker run -i ghcr.io/github/mcp
```

追加後は `agy mcp list` で状態を確認でき、一時的に使わないサービスは設定を削除して貼り直す代わりに `agy mcp disable <name>` で無効化できます。GUI 上でも、右上の **Additional Options (...) > MCP Servers** から接続中のサーバーとツール一覧を確認できます。

---

## 2. 遅延ローディング（Lazy Loading）：ツール Schema にコンテキストを食い尽くさせない

第 3 回でコンテキスト予算について扱った際にも触れましたが、MCP を増やせば増やすほど System Prompt が肥大化しやすいという現実的な課題があります。

試しに手元のマシンで現在接続している代表的な 4 つの MCP Server について、`<appDataDir>/mcp/` ディレクトリに保存されているツール Schema ファイルの合計サイズを実測してみました。

| MCP Server | 保存ファイル数 | Schema ディレクトリ合計バイト数 | 主なツール |
| :--- | :--- | :--- | :--- |
| `chrome-devtools` | JSON 38 個 | 38,281 B | `new_page`、`take_snapshot`、`list_network_requests`、`evaluate_script` など |
| `context7` | 3 個（`instructions.md` 含む） | 10,047 B | `resolve-library-id`、`query-docs` |
| `memory` | JSON 9 個 | 8,237 B | `create_entities`、`search_nodes`、`read_graph` など |
| `jira-internal` | JSON 2 個 | 8,209 B | `jira_get_issue`、`jira_search` |

よく使うサーバーをたった 4 つ接続しただけで、ツール定義 JSON だけで合計 **64,774 バイト**（トークン換算で約 16,000〜20,000 トークン）に達します。もし毎回のセッション開始時にこれら完全な JSON Schema をすべて System Prompt へ流し込む（Eager モード）と、シェルスクリプトを 1 行直したいだけのやり取りであっても、最初の 1 ターン目から約 20,000 トークンものツール説明書を背負うことになります。十数個のサーバーをつなげば、コンテキストウィンドウの大半がツール定義だけで埋まってしまいます。

Antigravity はデフォルトで **Lazy Loading（遅延ローディング）** を採用し、この問題を解決しています。

1. **初回ターンは目録のみを公開**：System Prompt には接続済み各 MCP Server の名前とツール名一覧だけを載せ、詳細なパラメータ Schema は含めません（わずか数百トークンで収まります）。
2. **Schema をディスクにキャッシュしオンデマンド読み込み**：各ツールの完全な JSON 定義（および任意の `instructions.md` ベストプラクティス説明）は、`<appDataDir>/mcp/<serverName>/<toolName>.json` に保存されます。
3. **呼び出し前に定義を読み込み、統一ルート経由で実行**：モデルがあるステップで特定の MCP ツールが本当に必要だと判断したときに限り、まず `read_file` で対象の `<toolName>.json` を読んで正確な引数形式を確認し、そのうえで組み込みの `call_mcp_tool`（MCP リソースの場合は `list_resources` / `read_resource`）を通じて Language Server へ実行をルーティングします。

実運用ではさらに整理のルールを組み合わせると効果的です。**使用頻度の高い基礎ツールはグローバルに置き、低頻度またはプロジェクト固有の MCP はプラグインに閉じ込める**ようにしましょう。プラグイン内の MCP には `<plugin>_<server>` 名前空間が自動付与されるため名前衝突を防げるうえ、使わないときはプラグインを無効化するだけでプロンプト上の目録からも完全に消せます。十数個のサーバーをグローバルの `~/.gemini/config/mcp_config.json` に詰め込むよりはるかにすっきりします。

{% note info %}
**補足：Schema の遅延ローディング ≠ プロセス／コンテナの遅延起動**
ここで説明している標準の Lazy Loading が解決するのは**コンテキストトークンの膨張**（ツール JSON Schema の遅延読み込み）であり、`mcp_config.json` に設定されたローカルプロセスや Docker コンテナ自体はデフォルトでセッションと同時に起動します。Chrome DevTools や Docker 化された Jira のような重量級 MCP を接続しており、実際に `tools/call` が走ったタイミングで初めてブラウザやコンテナを起動したい場合は、応用実践編の [MCP 遅延起動プロキシと Chrome セッションタブグループ](/ja/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) をご覧ください。
{% endnote %}

![agy mcp コマンド実測とプラグイン化 MCP ホットリフレッシュ・トラブルシューティング早見表](/img/antigravity/08-mcp-cli-demo.webp)

---

## 3. MCP Apps（SEP-1865）：MCP ツールに `ui://` インタラクティブ画面を組み込む

通常の MCP ツールはテキストや JSON を返すことしかできず、モデルがそれを読んで文章に要約しチャット欄へ出力する流れになります。カンバンボード、ビジュアル Diff、ログフィルター、パラメータフォームのように「ひと目で確認して数回クリックしたい」場面では、テキスト対話だけの操作はどうしても効率が落ちます。

Antigravity は **MCP Apps（SEP-1865、`@modelcontextprotocol/ext-apps`）** を実装し、さらにいくつかのホスト独自拡張を加えることで、1 つの MCP Server がデータだけでなくインタラクティブな画面そのものを提供できるようにしています。

### 1. 全体の動作メカニズム

MCP App はサーバー側とフロントエンド側の 2 つのパーツで構成されます。

- **サーバー側**：同じ MCP Server 上に `ui://` スキームのリソースを登録し、MIME タイプを厳密に `text/html;profile=mcp-app` として宣言します。
- **ツール宣言**：`_meta.ui.resourceUri` でその `ui://` アドレスを指定します（旧フラット記法の `_meta["ui/resourceUri"]` との互換性も維持されていますが、URI が `ui://` で始まらない場合、ホストは UI メタデータ全体をそのまま破棄します）。
- **ホストによる描画**：ツールが実行されるたび（またはユーザーがエントリから直接開くたび）に、Antigravity は該当の `ui://` HTML ドキュメントを**リアルタイムに取得**し（上限 **10 MiB**、**会話履歴には一切保存しません**）、独立した origin を持つ隔離 `iframe` 内に描画して、`postMessage` 上の JSON-RPC で双方向通信します。

一連のインタラクションの流れは次のとおりです。

{% mermaid %}
sequenceDiagram
    autonumber
    participant M as モデル / ユーザーエントリ
    participant H as Antigravity ホスト (LS + UI)
    participant S as MCP Server
    participant F as 隔離 iframe (ui:// App)

    M->>H: _meta.ui.resourceUri 付きツールを呼び出し（またはエントリ押下で {} を送信）
    H->>S: tools/call（ツール実行）
    H->>S: resources/read（ui:// HTML をリアルタイム取得、<= 10 MiB、履歴非保存）
    S-->>H: content + structuredContent と HTML ドキュメントを返却
    H->>F: 独立 origin で iframe を描画
    F->>H: app.connect()（ui/initialize + initialized）
    H-->>F: hostCapabilities と hostContext（テーマ／CSS 変数）を返却
    H-->>F: ontoolinput（入力引数）と ontoolresult（結果 <= 1 MiB）をプッシュ
    Note over F: ユーザーが画面上で状態を編集／大容量データを取得
    F->>H: app.callServerTool()（同時実行 <= 4、app-only ツール呼び出し）
    H->>S: 同一 Server へ tools/call を転送
    S-->>F: 最新データまたは永続化完了を返却
    F->>H: app.updateModelContext() / sendMessage()
    H-->>M: 次メッセージへコンテキストカプセル添付／モデルへ続行指示
{% endmermaid %}

### 2. サーバー側の記述方法と 3 種類のホスト表示エントリ

Python の FastMCP スタイルを例に、会話インライン埋め込み、サイドパネル、グローバル全画面、そしてフロントエンド専用コールバックツールを並べて見ると構造が一目で分かります。

```python
APP_URI = "ui://tasks/app.html"

# 1. チャットストリーム内への埋め込み描画のみ
INLINE = {"ui": {"resourceUri": APP_URI}}

# 2. サイドバーの "+" メニューと左側のグローバルナビゲーションの両方にマウント
PANE = {
    "ui": {"resourceUri": APP_URI},
    "com.google.antigravity/ui": {
        "entrypoints": [
            {"type": "aux_pane", "title": "Tasks"},
            {"type": "global", "title": "Tasks"},
        ]
    },
}

# 3. フロントエンド UI コールバックのみ許可し、モデルからは完全に非表示
APP_ONLY = {"ui": {"visibility": ["app"]}}

mcp.tool(title="Create a task board", meta=INLINE)(create_board)
mcp.tool(name="open_tasks", title="Tasks", meta=PANE)(open_tasks)
mcp.tool(meta=APP_ONLY)(app_save_board)

mcp.resource(
    APP_URI,
    name="Tasks app",
    mime_type="text/html;profile=mcp-app",
    meta={"ui": {"prefersBorder": False}},
)(app_html)
```

3 種類の表示エントリの違いは非常に重要で、フロントエンド側の防御実装に直結します。

| エントリ種別 | 設定方法 | サイズと挙動 | はまりやすいポイント |
| :--- | :--- | :--- | :--- |
| **会話インライン（inline）** | `_meta.ui.resourceUri` のみ設定 | デフォルトで auto-resize が有効。初期高さ `150px`、内容に応じて最大 `800px` まで伸長 | 単発の結果カード向け。複雑なマルチカラム作業画面には不向き |
| **サイド補助パネル（`aux_pane`）** | `com.google.antigravity/ui.entrypoints` に `aux_pane` を設定 | サイドバーの `+` メニューから開きコンテナ全体に表示。会話中にモデルが同じツールを再実行すると**開いているパネルを直接更新** | 「Agent 駆動 UI」に最適。`resourceUri` を持たないツールにエントリを付けても破棄される |
| **グローバル全画面（`global`）** | `com.google.antigravity/ui.entrypoints` に `global` を設定 | 左サイドバーから独立した全画面ページとして開きコンテナ全体に表示 | **現在の会話コンテキストが存在しない**ため、ホストは `message` と `updateModelContext` を提供しない。対応ボタンは capability に応じて非表示にする必要がある |

{% note info %}
**エントリ起動時の暗黙ルール**：ユーザーが `+` メニューや左サイドバーから直接 MCP App を開くと、ホストは**空オブジェクト `{}`** を渡して該当ツールを呼び出します。そのため `entrypoints` を設定したツールでは、**すべての引数を任意パラメータにしておき**、`{}` を受け取ったときにそのまま使えるデフォルトビューを返すように設計してください。必須引数不足でいきなりバリデーションエラーを出してはいけません。
{% endnote %}

### 3. `visibility` 権限、1 MiB の履歴上限と返却データの分離

MCP App 向けツールを実装する際は、あらかじめ次の 3 つのデータ境界を設計しておく必要があります。

1. **ツールの可視性（`visibility`）**：`["model"]`、`["app"]`、またはその両方を指定できます（省略・空指定の場合はデフォルトで両方）。状態保存、ページネーション検索、全件明細の取得といった純粋な UI 操作用 API には `["app"]` を付けておくと、モデルのツール一覧を汚さず誤呼び出しも防げます。逆に `visibility` に `"app"` が含まれないツールをフロントエンドから呼び出すと、ホストに即座にブロックされます。
2. **レスポンスの二層分離**：ツールの戻り値には `content`（モデルが読む簡潔なテキスト要約）と `structuredContent`（フロントエンドが描画する構造化データ）を両方返します。**モデルが参照するのは `content` のみで、App には完全な `CallToolResult` オブジェクトが渡る**という境界を意識し、モデルに見せたくないシークレットや内部の生フィールドをレスポンスに含めないよう注意してください。
3. **1 MiB のトランスクリプト結果上限**：Antigravity が会話履歴に保存する単一 `CallToolResult` の上限は **1 MiB** です。これを超えると、フロントエンドには `ontoolinput`（入力引数）しか届かず、結果本体が渡りません。大きなテーブル、長大なログ、大容量の画像メタデータなどを扱う場合は、メインツールは軽量なサマリーとクエリ ID だけを返し、完全なデータはフロントエンド起動後に `visibility: ["app"]` のツールを非同期呼び出しして取得する設計にしてください。

### 4. フロントエンド SDK、ホスト機能と AGY 独自拡張

フロントエンド側で `window.postMessage` プロトコルを自前実装する必要はありません。公式 SDK の `@modelcontextprotocol/ext-apps`（Vanilla JS なら `App`、React なら `@modelcontextprotocol/ext-apps/react` の `useApp` と `useHostStyles`）が、ハンドシェイク、バージョンネゴシエーション、`ping`、自動リサイズ、メッセージ検証まで一式をラップしています。

デフォルトの CSP がすべての外部スクリプトとスタイルシートを遮断するため、フロントエンドは**単一の自己完結型 HTML ファイル**としてバンドルする必要があります（Vite + `vite-plugin-singlefile`、あるいは `esbuild --bundle` で HTML へインライン化する構成がおすすめです）。初期化コードでは、**必ず先にコールバックを登録してから `connect()` でハンドシェイクする**という鉄則を守ってください。

```ts
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'Tasks', version: '1.0.0' }, {});

// 必ず connect() の前に登録する。そうしないとハンドシェイク直後にプッシュされる引数と結果を取りこぼす
app.ontoolinput = ({ arguments: args }) => renderLoading(args);
app.ontoolresult = (result) => render(result.structuredContent);
app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

await app.connect();
const ctx = app.getHostContext();
if (ctx?.theme) applyDocumentTheme(ctx.theme);
if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
```

配色については、ホストが `hostContext.styles.variables` を通じて標準 CSS 変数（`--color-background-*`、`--color-text-*`、`--color-border-*`、`--color-ring-*`、`--font-sans`）を注入します。スタイルを書く際は**必ず `var(...)` にフォールバック値を指定**し（存在しないトークンは配信されないため）、`onhostcontextchanged` で再度 `applyHostStyleVariables` を呼び出してください。これを怠ると、ユーザーがライト／ダークテーマを切り替えた際に画面の配色が崩れます。

ハンドシェイク完了後は、まず `app.getHostCapabilities()` を確認してからどの操作ボタンを表示するか判断します。ホストが提供する機能一覧は次のとおりです。

| SDK / 拡張メソッド | 依存する capability | Antigravity での実際の挙動と制約 |
| :--- | :--- | :--- |
| `app.callServerTool()` | `serverTools` | 所属 Server 自身の有効かつ `"app"` 可視性を持つツールのみ呼び出し可能。**1 App あたり同時実行リクエストは最大 4 件**、ページを閉じるかリロードすると自動中断（abort） |
| `app.sendMessage()` | `message` | テキストのみ対応。デフォルトは現在のセッションへ送信。`_meta: {"com.google.antigravity/message": {"target": "new"}}` を付けると同一プロジェクトで新しいバックグラウンドセッションを開き `conversationId` を返却 |
| `app.updateModelContext()` | `updateModelContext` | `text` / `resource_link` で添付予定コンテキストを置換（空の `content` でクリア）。ユーザーの次のメッセージに**コンテキストカプセル**として表示。必ずユーザーのクリック操作を契機に呼び出すこと |
| `app.openLink()` | `openLinks` | `http` / `https` のみ許可し、外部ブラウザでリンクを開く |
| `com.google.antigravity/toggle-aux-pane` | 非宣言（AGY 拡張） | `app.request()` 経由で呼び出し、`{"tabType": "fileView", "uri": "file:///..."}` を渡すとサイドバーにワークスペースファイルのタブを新規表示。サイドバーがない・URI が無効な場合は `{"isError": true}`、AGY 以外のホストでは `-32601` を返却 |

`toggle-aux-pane` を呼び出す際は、SDK が未知の capability キーを破棄する仕様のため、汎用メソッド `app.request()` を直接呼び出し、`-32601` が返ったときのフォールバックを用意しておけば十分です。

```ts
const result = await app.request(
  {
    method: 'com.google.antigravity/toggle-aux-pane',
    params: { tabType: 'fileView', uri: 'file:///path/to/file.ts' },
  },
  z.object({ isError: z.boolean().optional() }).passthrough(),
);
```

### 5. セキュリティ分離、Teardown イベント非送信と CSP の引き締め

ブラウザ拡張機能や WebView の開発経験がある人ほど、MCP App では次の 3 つのセキュリティ・ライフサイクル上の落とし穴にはまりがちです。

1. **ブラウザのローカルストレージを当てにしない**：各ビューは毎回新しく割り当てられる独立 origin の隔離 iframe 内で動くため、`localStorage`、`IndexedDB`、Cookie はそもそも利用できないか、クローズ／リロード時に消去され、さらにビュー間でも共有されません。
2. **AGY は `ui/resource-teardown` を送信しない**：iframe が閉じられる・切り替えられる・リロードされる直前に**フロントエンドへ事前通知は一切届かず**、実行中の `tools/call` もそのまま中断されます。「閉じる前にまとめて保存する」設計は絶対に避け、ユーザーが状態を変更するたびに即座に `app.callServerTool()` で app-only ツールを呼び出してサーバー側へ永続化してください。
3. **デフォルト CSP は `default-src 'none'`**：許可されているのはインライン `<script>`/`<style>` と `data:`/`blob:` スキームの画像・フォント・メディアだけです。直接の `fetch`、WebSocket、入れ子の iframe、フォーム送信はすべてブロックされます。どうしても外部リソースが必要な場合は、`ui://` リソースの `_meta.ui.csp` に用途別で**オリジン単体（bare origin）**を宣言します（`*.` によるサブドメインワイルドカードとポート番号は指定可能。パス・引用符・キーワードが混入するとエントリ全体が警告なしに破棄されます）。
   - `resourceDomains`：外部スクリプト、スタイル、画像、フォント、メディア
   - `connectDomains`：`fetch`、XHR、WebSocket
   - `frameDomains`：入れ子の iframe
   - `baseUriDomains`：`<base href>`

   それでも、`app.callServerTool()` 経由で自前の MCP Server を通じて完結できるリクエストについては、`connectDomains` は**開かない**のが原則です。サーバー側にはすでに認証情報が揃っており、すべての処理が MCP の呼び出しチェーン内に監査ログとして残るからです。

---

## 4. プラグインとしてのパッケージ化、単一サーバーのホットリフレッシュとトラブルシューティング早見表

自作の MCP Server や MCP App をプラグインとしてまとめておく方法は、ローカルデバッグにもチーム配布にも最も手間がかかりません。ディレクトリをそのまま `~/.gemini/config/plugins/<name>/` に置くだけで Antigravity が自動検出するため、別途インストールや登録コマンドを実行する必要はありません。

```text
~/.gemini/config/plugins/tasks/
├── plugin.json       # 必須：{"name": "tasks", "description": "..."}
├── mcp_config.json   # このプラグインに同梱する MCP Server 設定
├── bin/tasks-server  # サーバー実行バイナリまたは起動スクリプト
└── assets/logo.svg   # 任意アイコン
```

`mcp_config.json` では組み込みプレースホルダーの `${PLUGIN_ROOT}`（プラグインディレクトリへ展開）と `${PLUGIN_DATA}`（そのプラグイン専用の永続データディレクトリへ展開）が使えるため、絶対パスのハードコードから完全に解放されます。

```json
{
  "mcpServers": {
    "tasks": {
      "command": "bash",
      "args": ["${PLUGIN_ROOT}/bin/tasks-server", "--data_dir=${PLUGIN_DATA}"]
    }
  }
}
```

名前空間のルールにも注意してください。上の例ではプラグイン名が `tasks`、内部の server キー名も `tasks` なので、実行時の実際の登録名は `tasks_tasks`（`<plugin>_<server>`）になります。ログを確認するときや RPC を叩くときは、このフルネームを指定します。

### 1. コード修正のたびにクライアント全体を再起動しない：単一サーバーのホットリフレッシュ＋フロントエンドの高速イテレーション

新しく配置したプラグインは自動認識されますが、すでに起動している古い Server プロセスは変更前のコードのまま動き続けます。UI 上の **MCP Servers** 設定から手動で再起動する以外に、開発デバッグ時は Antigravity ターミナルからローカルの Language Server が公開している `RefreshMcpServers` RPC を直接叩き、該当サーバー 1 つだけをピンポイントで再起動するのが快適です。

```bash
curl -sf -H "Content-Type: application/json" \
  -H "x-codeium-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" \
  -d '{"serverName": "tasks_tasks"}' \
  "http://${ANTIGRAVITY_LS_ADDRESS:-localhost:5387}/exa.language_server_pb.LanguageServerService/RefreshMcpServers"
```

フロントエンド UI のデバッグもさらに手軽です。`ui://` HTML はビューを開くたびにサーバーからリアルタイム取得されるため、サーバー側で環境変数（例：`TASKS_APP_HTML`）に指定されたローカルのビルド済み HTML パスを優先的に読み込む実装にしておけば、画面コードを修正したあと単一ファイルを再ビルドしてビューを閉じて開き直すだけで即座に最新画面を確認できます。MCP プロセス自体を何度も再起動する必要はありません。

### 2. MCP Apps トラブルシューティング早見表

MCP App 開発時によく遭遇する症状と原因の切り分けポイントを一覧にまとめました。問題が起きたら行ごとに照合してみてください。

| 症状 | 主な根本原因 | 確認ポイント | 対処法 |
| :--- | :--- | :--- | :--- |
| 開いた直後にエラーになり画面が表示されない | リソースの MIME 不一致、サイズ超過、または capability 未宣言 | リソースが `text/html;profile=mcp-app` かつ空でないテキストで `10 MiB` 未満か、サーバーが `resources` capability を宣言しているか確認 | MIME と capability 宣言を修正し、インラインリソースのサイズを削減 |
| 画面が真っ白になる | `app.connect()` が未実行／例外送出、またはスクリプトが CSP で遮断 | コンソールに CSP ブロックや未バンドルの外部 JS/CSS エラーが出ていないか確認 | `vite-plugin-singlefile` で単一 HTML にまとめるか、外部 URL のオリジン単体を `resourceDomains` に追加 |
| 入力パラメータは出るが描画データが表示されない | 戻り値が `1 MiB` 上限を超過、またはコールバック登録が `connect()` より後 | `CallToolResult` のサイズと `ontoolresult` の登録順序を確認 | すべての `on*` コールバックを先に登録してから `await app.connect()` を呼び出し、大容量データは `["app"]` ツールで非同期取得に変更 |
| フロントエンドの `tools/call` が失敗する・ボタンが反応しない | `"app"` 権限不足、別サーバー呼び出し、4 並列超過、または `global` ページ表示中 | `visibility`、同一 Server かどうか、同時実行数、`app.getHostCapabilities()` を確認 | `"app"` 可視性を付与し、同時実行数を 4 以下に制限、`global` ページでは `message`/`updateModelContext` ボタンを非表示化 |
| ライト／ダークテーマ切替後に配色が崩れる | 初回マウント時のみテーマ変数を適用し、変更イベントを購読していない | `onhostcontextchanged` の登録と CSS 変数のフォールバック値を確認 | `onhostcontextchanged` 内で `applyHostStyleVariables` を再実行（React の場合は `useHostStyles` を使用） |

MCP Server、Rules、Skills、Hooks をまとめて標準の `plugin.json` チームプラグインパッケージとして構成する方法や、マルチリポジトリ Marketplace と設定継承の仕組みについては、次の記事で詳しく解説します。

---

## シリーズナビゲーション

- 目次：[Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)
- 前の記事：[Hooks：`hooks.json` によるライフサイクルインターセプトとパラメータ書き換え](/ja/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)
- 次の記事：[Plugins とチーム共有：`plugin.json`、Marketplace と設定の継承](/ja/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/)
