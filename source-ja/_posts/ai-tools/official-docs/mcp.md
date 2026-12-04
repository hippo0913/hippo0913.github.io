---
title: "公式ドキュメント精読：MCP を通じて Claude Code をツールに接続する"
date: 2026-03-18 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP とツール連携
categories: [AI ツールシリーズ]
series: claude-code
series_index: 12
description: "MCP（Model Context Protocol）は、Claude Code と外部ツールを接続するためのオープンソース標準プロトコルです。本記事では公式ドキュメントを精読し、3 つのトランスポート方式、設定スコープ、動的認証、ツール検索、およびエンタープライズ向け管理制御を詳しく解説します。"
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/ja/mcp
---

> 💬 hippo：本記事は Claude Code 公式ドキュメント精読シリーズの 1 本です。MCP は私が最も深く掘り下げたかった機能であり、Claude Code を「コード支援ツール」から「万能な開発パートナー」へと進化させてくれます。

---

## 1. この機能は何か

**MCP（Model Context Protocol）** は、AI アプリケーションと外部ツールを接続するためのオープンソース標準プロトコルです。簡単に言えば、Claude Code がデータベース、API、監視システム、プロジェクト管理ツールなどを直接呼び出せるようにする仕組みであり、手動でコピー＆ペーストすることなく、Claude がプロトコル経由で各システムと直接やり取りできるようになります。

たとえば、次のようなシナリオが実現できます。

- Claude に Jira のチケットを読み取らせ、コードを実装したうえで GitHub PR を自動作成する
- Claude に Sentry のエラーログを照会させ、本番障害の原因を分析する
- Claude を PostgreSQL に接続し、自然言語でデータを検索してレポートを生成する
- Claude に Telegram のメッセージ、Discord のチャット、Webhook イベントへ応答させる——能動的にタスクを実行するだけでなく、外部イベントを受動的に処理することもできます

<!-- more -->

---

## 2. 公式チュートリアル精読

### 2.1 MCP サーバーのインストールと管理

Claude Code は、MCP サーバーとの接続に 3 つのトランスポート方式をサポートしています。

```bash
# HTTP 方式（クラウドサービス推奨・最も広くサポート）
claude mcp add --transport http notion https://mcp.notion.com/mcp

# Bearer Token 認証付き
claude mcp add --transport http secure-api https://api.example.com/mcp \
  --header "Authorization: Bearer your-token"

# Stdio 方式（ローカルプロセス・システムリソースへ直接アクセス）
claude mcp add --transport stdio --env AIRTABLE_API_KEY=YOUR_KEY airtable \
  -- npx -y airtable-mcp-server
```

**3 つのトランスポート方式の比較：**

| トランスポート方式 | 適用シーン | メリット | デメリット |
|---|---|---|---|
| HTTP | クラウドサービス、オンライン API（Notion、Stripe など） | 最も広くサポートされており、設定がシンプル | ネットワーク接続が必要 |
| SSE | サーバーからのプッシュ通知が必要なシーン | サーバーからリアルタイムにプッシュ可能 | 対応サービスが比較的少ない |
| Stdio | ローカルツール、データベース | システムリソースへ直接アクセスでき、ネットワーク不要 | ローカルに依存パッケージの導入が必要 |

**日常的な管理コマンド：**

```bash
claude mcp list              # 設定済みの全サーバーを一覧表示
claude mcp get github        # 特定サーバーの詳細を表示
claude mcp remove github     # サーバーを削除
claude mcp add-json <名前> '<JSON設定>'        # JSON 設定からインポート
claude mcp add-from-claude-desktop             # Claude Desktop からワンクリックでインポート
```

Claude Code のセッション内では、`/mcp` コマンドですべてのサーバーの接続状態を確認できます。

注目すべき機能もいくつか用意されています。

- **動的ツール更新**：サーバー側でツールが追加されると、`list_changed` 通知によって自動更新されるため、再接続は不要です
- **チャンネルプッシュ**：サーバーが `claude/channel` ケイパビリティを宣言し、起動時に `--channels` フラグを指定すると、Claude が外部イベント（CI の結果、監視アラートなど）に受動的に応答できるようになります
- **Claude.ai 自動同期**：Claude.ai アカウントにログインすると、Claude.ai 上で追加済みの MCP サーバーが自動的に利用可能になります。無効化したい場合は `ENABLE_CLAUDEAI_MCP_SERVERS=false` を設定します

**プラグイン MCP サーバー**も公式に追加された機能です。プラグイン自身が MCP サーバーを同梱でき、プラグインを有効化すると自動起動するため、手動設定は不要です。プラグインのルートディレクトリにある `.mcp.json` では、`${CLAUDE_PLUGIN_ROOT}`（プラグインのインストールパス）と `${CLAUDE_PLUGIN_DATA}`（プラグインの永続データパス）という 2 つの特殊な環境変数が利用できます。

```json
{
  "mcpServers": {
    "database-tools": {
      "command": "${CLAUDE_PLUGIN_ROOT}/servers/db-server",
      "args": ["--config", "${CLAUDE_PLUGIN_ROOT}/config.json"],
      "env": { "DB_URL": "${DB_URL}" }
    }
  }
}
```

### 2.2 設定スコープと環境変数

MCP サーバーは 3 つの異なるスコープで設定できます。

| スコープ | 保存場所 | 適用範囲 | 適用シーン |
|---|---|---|---|
| Local（デフォルト） | `~/.claude.json`（プロジェクトパス配下） | 自分のみ、現在のプロジェクトのみ | 個人の検証、機密性の高い認証情報 |
| Project | プロジェクトルートの `.mcp.json` | チームメンバー全員 | チーム共有ツール |
| User | `~/.claude.json` | ローカルマシンの全プロジェクト | 個人がプロジェクト横断でよく使うツール |

```bash
# 異なるスコープのサーバーを追加
claude mcp add --transport http stripe https://mcp.stripe.com              # デフォルトは Local
claude mcp add --transport http github --scope project https://api.githubcopilot.com/mcp/
claude mcp add --transport http hubspot --scope user https://mcp.hubspot.com/anthropic
```

Project スコープは初回利用時に確認プロンプトが表示され、悪意あるリポジトリによる MCP サーバーの不正注入を防ぎます。確認履歴をリセットしたい場合は `claude mcp reset-project-choices` を実行します。

**環境変数展開**を使えば、`.mcp.json` を安全に Git へコミットできます。設定自体はチームで共有しつつ、認証情報は各自で管理する運用が可能です。

```json
{
  "mcpServers": {
    "api-server": {
      "type": "http",
      "url": "${API_BASE_URL:-https://api.example.com}/mcp",
      "headers": {
        "Authorization": "Bearer ${API_KEY}"
      }
    }
  }
}
```

`${VAR}` は環境変数をそのまま展開し、`${VAR:-default}` は変数が未設定の場合にデフォルト値を使用します。`command`、`args`、`env`、`url`、`headers` の 5 つのフィールドすべてで利用できます。

そのほかにも実用的な参照・対話メカニズムが備わっています。

- **MCP リソース参照**：`@server-name:resource-path` の形式で、ローカルファイルを参照するのと同じように MCP サーバーが公開するリソースを参照できます
- **MCP プロンプトのコマンド化**：サーバーが公開しているプロンプト（Prompt）を、Claude Code のスラッシュコマンドとしてそのまま呼び出せます
- **Elicitation（入力要求）**：サーバーが処理の途中でユーザー入力を求められる仕組みです。フォームモードと URL モードに対応しており、対話型のワークフローを実現できます

### 2.3 認証と高度な機能

多くのクラウド MCP サーバーでは認証が必要であり、Claude Code には OAuth 2.0 サポートが組み込まれています。よく使われる 3 つの設定パターンを見てみましょう。

```bash
# コールバックポートを固定（事前登録済みリダイレクト URI に一致させる）
claude mcp add --transport http --callback-port 8080 my-server https://mcp.example.com/mcp

# クライアント ID を事前設定（サーバーが動的クライアント登録に非対応の場合）
claude mcp add --transport http --client-id <YOUR_CLIENT_ID> --callback-port 8080 \
  my-server https://mcp.example.com/mcp
```

標準の OAuth メタデータエンドポイントがエラーを返す場合は、`.mcp.json` でディスカバリーエンドポイントを上書きできます（v2.1.64 以降が必要で、URL には `https://` の指定が必須です）。

```json
{
  "mcpServers": {
    "my-server": {
      "type": "http",
      "url": "https://mcp.example.com/mcp",
      "oauth": {
        "authServerMetadataUrl": "https://auth.example.com/.well-known/openid-configuration"
      }
    }
  }
}
```

**`headersHelper` による動的認証**は、OAuth 以外の認証方式（Kerberos、短期トークン、社内 SSO など）に対応する仕組みです。接続のたびにスクリプトを実行してリクエストヘッダーを生成します。

```json
{
  "mcpServers": {
    "internal-api": {
      "type": "http",
      "url": "https://mcp.internal.example.com",
      "headersHelper": "/opt/bin/get-mcp-auth-headers.sh"
    }
  }
}
```

インラインコマンドも指定できます：`"headersHelper": "echo '{\"Authorization\": \"Bearer '\"$(get-token)\"'\"}'"`。

**`headersHelper` の要件：**

| 要件 | 説明 |
|---|---|
| 出力形式 | 文字列のキーと値のペアからなる JSON オブジェクトを出力すること |
| 実行環境 | シェル上で実行され、タイムアウトは 10 秒 |
| 優先順位 | 動的ヘッダーが同名の静的 `headers` を上書きする |
| 実行タイミング | 接続ごとに実行（セッション開始時および再接続時） |

キャッシュ機構は備わっていないため、トークンの再利用はスクリプト側で実装する必要があります。

MCP の出力はデフォルトで 25,000 トークンに制限されており、10,000 トークンを超えると警告が表示されます。上限は環境変数 `MAX_MCP_OUTPUT_TOKENS` で調整できます。また、`claude mcp serve` コマンドを使えば、Claude Code 自体を MCP サーバーとして他のアプリケーションから呼び出すことも可能です。

### 2.4 ツール検索とエンタープライズ制御

**ツール検索**は、複数の MCP サーバーを併用した際に発生するコンテキストあふれを解消する機能です。ツール定義がコンテキストウィンドウの 10% を超えると、オンデマンド読み込みが自動的に有効化され、実際に必要なツールだけがコンテキストへ読み込まれます。

**`ENABLE_TOOL_SEARCH` の設定値：**

| 値 | 挙動 |
|---|---|
| （未設定） | デフォルトで有効。`ANTHROPIC_BASE_URL` が公式以外のホストを指している場合は無効 |
| `true` | 常に有効 |
| `auto` | ツール定義がコンテキストの 10% を超えたときに有効化 |
| `auto:5` | カスタム閾値（5%）で有効化 |
| `false` | 無効（すべてのツールを事前読み込み） |

```bash
ENABLE_TOOL_SEARCH=auto:5 claude  # 5% のカスタムしきい値
ENABLE_TOOL_SEARCH=false claude   # 完全に無効化
```

ツール検索には Sonnet 4+ または Opus 4+ モデルが必要であり、Haiku ではサポートされていません。

**エンタープライズ制御**では、`managed-mcp.json` による一元管理が可能です。システムディレクトリへ配置することで、一般ユーザーによる変更を防げます。

| OS | 配置パス |
|---|---|
| macOS | `/Library/Application Support/ClaudeCode/` |
| Linux/WSL | `/etc/claude-code/` |
| Windows | `C:\Program Files\ClaudeCode\` |

```json
{
  "mcpServers": {
    "github": { "type": "http", "url": "https://api.githubcopilot.com/mcp/" },
    "company-internal": {
      "type": "stdio",
      "command": "/usr/local/bin/company-mcp-server",
      "args": ["--config", "/etc/company/mcp-config.json"],
      "env": { "COMPANY_API_URL": "https://internal.company.com" }
    }
  }
}
```

さらに **Allowlist / Denylist** を組み合わせることで、きめ細かいポリシー制御が行えます。

```json
{
  "allowedMcpServers": [
    { "serverName": "github" },
    { "serverCommand": ["npx", "-y", "@modelcontextprotocol/server-filesystem"] },
    { "serverUrl": "https://mcp.company.com/*" }
  ],
  "deniedMcpServers": [
    { "serverName": "dangerous-server" },
    { "serverUrl": "https://*.untrusted.com/*" }
  ]
}
```

**制限ルールの種類：**

| ルール種別 | マッチング方式 | 対象サーバー |
|---|---|---|
| `serverName` | 設定されたサーバー名で一致判定 | すべての種類 |
| `serverCommand` | コマンドおよび引数の完全一致（順序も一致が必須） | Stdio のみ |
| `serverUrl` | URL のワイルドカードによる一致判定 | リモート（HTTP/SSE）のみ |

重要なルールとして、コマンド一致は完全一致であり、引数の順序や個数まで完全に一致している必要があります。また、Denylist が最優先されるため、Allowlist に含まれているサーバーであっても Denylist に一致した場合はブロックされます。

---

## 3. hippo の実践ノウハウ

> 💬 hippo：以下は、実際に MCP を運用する中で得られた実践ノウハウです。

### シナリオ 1：チーム開発では Project スコープ + 環境変数を使う

チームプロジェクトで最もおすすめなのは、`.mcp.json` 内で環境変数を参照し、安全に Git へコミットしたうえで各自が自分の環境変数を設定する運用です。

```bash
# 各メンバーの .zshrc に設定
export NOTION_API_KEY="secret_xxx"
export SENTRY_AUTH_TOKEN="xxx"
```

```json
{
  "mcpServers": {
    "notion": {
      "type": "http",
      "url": "https://mcp.notion.com/mcp",
      "headers": { "Authorization": "Bearer ${NOTION_API_KEY}" }
    }
  }
}
```

新しく参加したメンバーも、リポジトリを clone したあとに環境変数を設定するだけでそのまま使い始められ、初期設定のコストをほぼゼロにできます。

### シナリオ 2：PostgreSQL に接続して自然言語でクエリを実行する

```bash
claude mcp add --transport stdio db -- npx -y @bytebase/dbhub \
  --dsn "postgresql://readonly:password@localhost:5432/analytics"
```

登録すれば、「今月の総売上はいくらですか？」「90 日以内に購入履歴のない顧客を抽出して」といった自然言語でデータを照会できます。なお、Claude による意図しないデータ変更を防ぐため、読み取り専用アカウントの使用をおすすめします。

### シナリオ 3：`headersHelper` と社内 SSO の連携

社内の MCP サーバーで SSO 認証を利用しており、トークンが 1 時間ごとに失効する構成でした。`headersHelper` で短期トークンを自動取得するスクリプトを用意すれば、接続のたびに実行され、10 秒のタイムアウト内でも十分間に合います。ただし、毎回 SSO フローを走らせると遅くなるため、スクリプト側でトークンのキャッシュを実装しておくのがポイントです。

### シナリオ 4：ツール検索でコンテキストあふれを防ぐ

プロジェクトに 8 個の MCP サーバーを設定したところ、ツール定義だけでコンテキストウィンドウが大きく圧迫されてしまいました。そこで `ENABLE_TOOL_SEARCH=auto:5` を指定して閾値を 5% まで引き下げたところ、オンデマンド読み込みによりコンテキスト消費量を大幅に削減できました。ただし Haiku モデルでは利用できないため、Sonnet 4+ を使う必要があります。

---

## 4. よくある質問

**Q: HTTP、SSE、Stdio の 3 方式はどう使い分ければよいですか？**

A: クラウドサービス（Notion、GitHub、Sentry など）には HTTP、サーバーからのリアルタイムプッシュが必要な場合は SSE、ローカルツール（データベースやファイルシステム）には Stdio を選びます。迷った場合は、最も広くサポートされている HTTP を選んでおけば間違いありません。

**Q: MCP サーバーへの接続が失敗したときはどう調査すればよいですか？**

A: 次の 3 ステップで確認します。まず `curl -I <URL>` でエンドポイントへ到達できるかテストし、次に `claude mcp get <名称>` で設定詳細を確認し、最後に `~/.claude/logs/` 配下のログをチェックします。

**Q: Claude Code 自体を MCP サーバーとして公開するにはどうすればよいですか？**

A: `claude mcp serve` を実行し、呼び出し側の設定で Stdio タイプとして `claude mcp serve` を指定するだけで連携できます。

---

## 5. まとめ

MCP は Claude Code の機能を外部へ広げる「拡張スロット」であり、標準プロトコルを通じてあらゆる外部ツールと連携できます。押さえておきたいポイントは、3 つのトランスポート方式で迷ったら HTTP を選ぶこと、チーム開発では Project スコープ + 環境変数で運用すること、そしてエンタープライズ環境では `managed-mcp.json` と Allowlist / Denylist を組み合わせて管理することの 3 点です。

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：Subagents（サブエージェント）](/ja/2026/03/19/ai-tools/official-docs/sub-agents/)
- 次の記事：[公式ドキュメント精読：Claude Code の設定](/ja/2026/03/17/ai-tools/official-docs/settings/)

---

*本記事は [MCP を通じて Claude Code をツールに接続する](https://code.claude.com/docs/ja/mcp) の精読をもとにまとめています*

*最終更新：2026-03-31*
