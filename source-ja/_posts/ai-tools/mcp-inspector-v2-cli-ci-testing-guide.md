---
title: "MCP Inspector v2：CLI 検証と負荷"
date: 2026-12-27 23:25:00
updated: 2026-12-27 23:25:00
tags:
  - MCP とツール連携
  - エンジニアリング実践
  - Hooks と自動化
categories:
  - AI ツールシリーズ
description: "MCP Inspector v2.21.0 実測：--cli で stdio/HTTP 疎通、--strict 検証、--load 負荷テスト、mcpdo 接続再利用と終了コード一覧を解説。"
cover: /img/ai-tools/mcp-inspector-cli-ci-cover.webp
---

MCP Server を実装したあと一番手間がかかるのは、1 行修正するたびに Claude Code や Antigravity を再起動し、手動の対話でツールが壊れていないか確認する作業です。`@modelcontextprotocol/inspector` の旧 v1 系は 2027 年 1 月 1 日にサポート終了（EOL）を迎えます。2026 年 12 月末リリースの `v2.21.0` では Web UI・ヘッドレス `--cli`・端末 `--tui`・接続再利用ツール `mcpdo` が単一パッケージに統合され、ローカル検証や CI ゲートにそのまま組み込めるようになりました。

本記事では実機環境（Ubuntu Linux 6.8、Node `v22.24.0`、`@modelcontextprotocol/inspector@2.21.0`、`@modelcontextprotocol/server@2.6.0`、`@modelcontextprotocol/node@2.1.3`）での検証結果をもとに、v1 からの移行差分、stdio / Streamable HTTP 疎通テスト、`--strict` スキーマ検証、`--load` 負荷テスト、`mcpdo` の実測上の制約を整理します。

<!-- more -->

---

## 1. v1 の EOL 目前、v2.21.0 で何が変わったか

旧 v1 系は複数サブパッケージに分かれており、最終セキュリティ修正は `v1-latest` タグで 2027 年 1 月 1 日まで提供されます。v1 時代のデバッグ手順や CI スクリプトを `v2.21.0` へ移行する前に、以下の差分を確認してください。

| 項目 | 旧 v1 系 | 新 v2.21.0（実測） |
| :--- | :--- | :--- |
| パッケージと入口 | サブパッケージ分割・Web UI 中心 | 単一 `@modelcontextprotocol/inspector` に `--web` / `--cli` / `--tui` と `mcpdo` を統合 |
| Node バージョン要件 | 緩め | `^22.23.4 \|\| ^24.22.1 \|\| >=26.12.1` を厳格要求 |
| ツール失敗時の終了コード | `isError: true` でも `0` で終了しがち | 障害種別ごとに非ゼロ終了（ツール失敗 `5`、認証エラー `3` など） |
| 設定ファイルの責務 | `--config` で読み書き混在 | `--config` は読み取り専用、書き込み可能なカタログは `--catalog`（デフォルト `~/.mcp-inspector/mcp.json`） |
| 認証用環境変数 | `MCP_PROXY_AUTH_TOKEN` | `MCP_INSPECTOR_API_TOKEN` へ改称（Web/API 認証向け、旧名は互換フォールバックのみ） |
| 自動化向け新機能 | 基本的な RPC 呼び出しのみ | `--strict` スキーマ互換検証、`--load` 負荷テスト、`--server-card`（SEP-2127） |

既存の CI パイプラインで特に引っかかりやすいのは 2 点です。1 つ目は終了コードの厳格化で、従来 `jq` で JSON を分解しないと検知できなかった `isError: true` が v2 では終了コード `5` で即座に失敗扱いになります。2 つ目は `--config` と `--catalog` の分離です。CI でリポジトリ管理の `mcp.json` を読むときは `--config` を指定すれば、ファイル欠損時に即エラーとなり、ローカル設定へ書き戻される心配もありません。

---

## 2. Stdio と Streamable HTTP のスモークテスト実測

自作 MCP Server をクライアントへ接続する前に（[Google Antigravity MCP と MCP Apps 実践](/ja/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) や [公式ドキュメント精読：MCP で Claude Code をツール連携](/ja/2026/03/18/ai-tools/official-docs/mcp/) の手順に進む前段階として）、まず `--cli` でハンドシェイク・引数の型・エラー経路を通しておくと切り分けが格段に速くなります。

### 1. ローカル Stdio：型推論と終了コードの検証

CLI 構文の必須ルールとして、モードフラグ（`--cli`、`--web`、`--tui`）は `mcp-inspector` の直後に置き、その後にターゲットコマンドやオプションを並べます。

検証では `@modelcontextprotocol/server@2.6.0` で最小の stdio Server を組み、文字列 `zip` と真偽値 `includeMeta` を受け取る `lookup_zip` と、ゼロ除算で `isError: true` を返す `divide` を公開しました。実運用では `./stdio-server.mjs` を自分のサーバー起動スクリプトに置き換えてください。

```bash
# 1. ツール一覧を取得（--quiet でバナーとサーバー stderr を抑制しパイプ処理を安定化）
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/list --format json --quiet

# 2. inputSchema に応じて型保持：00501 は文字列のまま、true は boolean として解釈
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=00501 --tool-arg includeMeta=true \
  --format json --quiet

# 3. key=value の変換を避け JSON をそのまま渡す場合は --tool-args-json（--tool-arg と排他）
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-args-json '{"zip":"00501","includeMeta":false}' \
  --format json --quiet
```

2 つ目のコマンドの実機出力は次のとおりです。先頭ゼロ付きの郵便番号が文字列として維持され、真偽値も正しく `boolean` に変換されています。

```json
{"result":{"content":[{"type":"text","text":"{\"zip\":\"00501\",\"zipType\":\"string\",\"includeMeta\":true,\"includeMetaType\":\"boolean\"}"}]}}
```

続けて `divide(10, 0)` を呼ぶと、stdout にツール応答がそのまま出力され、stderr に構造化エラーが出て終了コード `5` で終了します。

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name divide \
  --tool-arg a=10 --tool-arg b=0 --format json --quiet
echo "EXIT=$?"
```

```text
{"result":{"content":[{"type":"text","text":"Division by zero is not allowed"}],"isError":true}}
{"error":{"code":"tool_is_error","message":"Tool 'divide' returned isError:true."}}
EXIT=5
```

起動コマンドをスクリプトへ直書きしたくない場合は、読み取り専用の `ci-mcp.json`（標準の `mcpServers` 形式）を用意し、`--config ./ci-mcp.json --server local-stdio` で指定できます（実測 `EXIT=0`）。

```json
{
  "mcpServers": {
    "local-stdio": {
      "command": "node",
      "args": ["stdio-server.mjs"]
    }
  }
}
```

### 2. リモート Streamable HTTP：トランスポート自動判定と非対話認証

`v2.21.0` は URL パスからトランスポートを自動判定します。末尾 `/mcp` は `http`（Streamable HTTP）、`/sse` は `sse`、コマンド指定は `stdio` として扱われ、非標準パスのときだけ `--transport http` を明示します。

`@modelcontextprotocol/node@2.1.3` の `NodeStreamableHTTPServerTransport`（`sessionIdGenerator: undefined` でステートレス設定）を使い、`X-API-Key` を必須とするテストサーバーを `http://127.0.0.1:18765/mcp` で起動して認証有無を検証しました。

```bash
# 1. 認証ヘッダーなし + --stored-auth-only（CI で対話 OAuth 待ちになるのを防止）
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --method tools/list --stored-auth-only --format json --quiet
echo "EXIT=$?"

# 2. --header で認証キーを渡してツールを実行
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=10001 --tool-arg includeMeta=true \
  --format json --quiet
echo "EXIT=$?"
```

`X-API-Key` を付けないと `{"error":{"code":"auth_required","message":"Error POSTing to endpoint: {\"error\":\"Unauthorized\"}"}}` を返して終了コード `3` となり、`--header` を補うと `0` で通過します。未待受ポート `http://127.0.0.1:19999/mcp` に `--connect-timeout 1500` で当てた場合は `{"error":{"code":"unreachable","message":"fetch failed","cause":"connect ECONNREFUSED 127.0.0.1:19999"}}` となり終了コード `4` を返しました。

---

## 3. `--strict` でクライアント間のスキーマ非互換を遮断する

自作 MCP Server でありがちな落とし穴が、Claude Code では問題なく登録できるツールでも、単一 `type` の OpenAPI サブセットを使うクライアント（Gemini の関数宣言など）では拒否されたり制約が落ちたりする現象です。

`v2.21.0` の `--method tools/list --strict` は、全ツールの `inputSchema` を走査して移植性の問題を検出します。意図的に非互換な 2 パターンを入れて実行したところ、1 つは Warning、1 つは即座にエラー遮断されました。

1. **配列型のユニオン（Warning・終了コード `0`）**：Zod で `z.union([z.string(), z.number()])` と書くと `"type": ["string", "number"]` が出力されます。`--strict` 実行時の stderr は次のとおりです。

```text
Warning: tool "bad_filter"
  Path: inputSchema.properties.filter
  Issue: `type` is an array (["string","number"]). This is legal JSON Schema, and some model providers recommend it for nullable fields, but it is less portable: a client that maps tool schemas onto a single-`type` dialect (such as the OpenAPI subset used for Gemini function declarations) may reject the tool or drop the constraint.
  Suggestion: Split it into `anyOf` branches, each with a single `type` — `{"anyOf": [{"type": "string"}, {"type": "number"}]}`.

0 errors, 1 warning across 1 tool.
```

2. **裸のブール値スキーマ（Error・終了コード `6`）**：手書きの JSON Schema で `"payload": true` のように定義してしまうケースです。`fromJsonSchema` で登録して実行します。

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./bad-schema-server.mjs \
  --method tools/list --strict --format json --quiet
echo "STRICT_EXIT=$?"
```

実測では stdout の JSON に `schemaFindings` 配列が付与され、stderr にも該当パスと修正案が出力された上で**終了コード `6`** で停止します。

```text
Error: tool "broken_payload"
  Path: inputSchema.properties.payload
  Issue: Bare `true` used where a schema object is expected.
  Suggestion: Declare what the value actually is — e.g. `{"type": "object", "additionalProperties": true}` for a free-form object. That is a deliberate change of contract, not an equivalent rewrite: `true` accepts any JSON value at all.

1 error, 0 warnings across 1 tool.
{"error":{"code":"schema_unportable","message":"1 tool schema portability error found (--strict)."}}
STRICT_EXIT=6
```

PR チェックに `--method tools/list --strict` を入れておけば、特定クライアントだけで壊れるスキーマをマージ前に止められます。

---

## 4. `--load` 1 行で並列負荷テストとベースライン回帰ゲートを回す

MCP Server を公開する前に並列耐性を測っておらず、複数の Agent セッションから同時呼び出しされて初めてコネクション枯渇や遅延悪化に気づくケースは少なくありません。k6 などで JSON-RPC のハンドシェイクを自前実装しなくても、`v2.21.0` の `--cli` には負荷テスト機能が組み込まれています。

先ほどのステートレス Streamable HTTP サーバーへ 8 並列・200 リクエストを流し、結果を `./baseline.json` に保存しつつ `p99 <= 200ms`・エラー率 `0` を検証します。

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 \
  --format json --quiet > ./baseline.json
```

実機で得られた指標は次のとおりです（`EXIT=0`、主要項目を抜粋）。

```json
{
  "result": {
    "tool": "lookup_zip",
    "concurrency": 8,
    "requestLimit": 200,
    "requests": 200,
    "ok": 200,
    "toolErrors": 0,
    "errors": 0,
    "errorRate": 0,
    "elapsedMs": 490.27,
    "throughput": 407.94,
    "okThroughput": 407.94,
    "latencyMs": {
      "min": 12.48,
      "mean": 19.18,
      "p50": 16.82,
      "p90": 29.25,
      "p95": 30.92,
      "p99": 49.79,
      "p999": 51.98,
      "max": 51.98
    }
  }
}
```

続いて 2 種類のゲート動作を確認しました。`--load-max-p99` を意図的に `0.01` まで絞ると、即座にエラーを出力して終了コード `10` で落ちます。

```text
{"error":{"code":"load_p99_exceeded","message":"Load threshold exceeded: p99 latency 27.53ms is above --load-max-p99 0.01ms."}}
EXIT=10
```

さらに `--load-baseline ./baseline.json --load-max-regression 50` を付けて実行すると（ツール名・並列数・リクエスト数など実行条件がベースラインと一致していない場合は終了コード `1`）、stderr に前回比の差分が表示されます。

```text
Baseline ./baseline.json: p50 16.82ms -> 18.77ms (+11.59% worse), p99 49.79ms -> 47.01ms (-5.58% worse), error rate 0% -> 0% (0 pts worse), ok throughput 407.94/s -> 377.68/s (+7.42% worse)
EXIT=0
```

複数エンドポイントを持つサーバーなら `--load-scenario <file>` で `tools/call`・`resources/read`・`prompts/get` を重み付き混合実行でき、`--load-churn` で頻繁な接続・切断時のオーバーヘッドも測れます。

---

## 5. CI 終了コード早見表とすぐ使えるゲートスクリプト

`v2.21.0` の CLI 実装から直接照合した終了コード一覧です（「実測済」は上記で実際に発動を確認しています）。

| 終了コード | 定数名 | 発生条件 |
| :--- | :--- | :--- |
| `0` | `OK` | 呼び出し・検証・負荷テストがすべて成功（実測済） |
| `1` | `USAGE` | 引数誤り、未知オプション、ベースライン不一致、想定外エラー（実測済） |
| `2` | `NO_APP` | `--app-info` で対象ツールに MCP App UI が見つからない |
| `3` | `AUTH_REQUIRED` | `--stored-auth-only` 指定下で 401 または認証が必要（実測済） |
| `4` | `UNREACHABLE` | DNS 解決失敗、接続拒否、`--connect-timeout` 超過（実測済） |
| `5` | `TOOL_ERROR` | ツールが `isError: true` を返却、またはツール名が存在しない（実測済） |
| `6` | `SCHEMA_UNPORTABLE` | `--method tools/list --strict` で Error 級のスキーマ非互換を検出（実測済） |
| `7` / `8` / `9` / `13` | `SKILL_*` | SEP-2640 `--verify` の失敗・未完・ダイジェスト欠損（`9` は `--require-digests` 併用時）・空カタログ |
| `10` | `LOAD_THRESHOLD_EXCEEDED` | `--load` で p50/p95/p99・エラー率・スループット・回帰しきい値を超過（実測済） |
| `11` | `RATE_LIMITED` | サーバー側のレート制限 |
| `12` | `FETCH_REFUSED` | 内蔵 SSRF ガード（`fetch_refused`）がプライベート IP や特殊 IPv6 を遮断 |
| `14` | `SERVER_EXITED` | stdio 子プロセスが予期せず終了 |
| `15` | `SERVER_CARD_CHECK_FAILED` | `--server-card`（SEP-2127）の検証に失敗 |

[単一規約で両ツールを駆動：AGENTS.md・Skills・MCP 共通化アーキテクチャ](/ja/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) の CI ドリフト防止と同じ考え方で、以下のスクリプトを GitHub Actions に組み込めば、スキーマ検証・スモークテスト・レイテンシ基準をまとめて自動化できます。

```bash
#!/usr/bin/env bash
set -euo pipefail

# 認証付き Streamable HTTP 向け。stdio サーバーの場合は --header を外し TARGET=("$@") に変更
TARGET="${1:?Usage: $0 <mcp-http-url>}"
: "${MCP_API_KEY:?MCP_API_KEY is required}"

export MCP_INSPECTOR_SECRET_STORE=memory
INSPECTOR=(npx --yes @modelcontextprotocol/inspector@2.21.0 --cli)

# 1. クライアント間スキーマ互換ゲート（Error 検出時は終了コード 6）
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/list --strict --format json --quiet >/dev/null

# 2. 主要ツールのスモークテスト（isError:true 返却時は終了コード 5）
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=00501 --format json --quiet >/dev/null

# 3. 軽量並列負荷テストゲート（p99 超過や失敗発生時は終了コード 10）
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 --format json --quiet
```

---

## 6. 実験的接続再利用 CLI `mcpdo` と実測で見えた 4 つの境界

単発実行の `--cli` に加え、`v2.21.0` には実験的コマンド `mcpdo` も同梱されています。ローカルの常駐デーモンで接続を保持するため、一度 `connect` すれば後続コマンドごとにサーバーを再起動せずに済みます。

利用前にグローバルインストールするか `./node_modules/.bin` を `PATH` へ通しておき（グローバル導入を避けたい場合は `npx` を包むシェル関数を定義）、`eval "$(mcpdo private)"` でシェル単位に分離されたデーモンを起動します。消し忘れ防止に `--idle-timeout` も付けておくと安心です。

```bash
# 方法 A：グローバル導入（ローカル導入なら export PATH="./node_modules/.bin:$PATH"）
npm install -g @modelcontextprotocol/inspector@2.21.0

# 現在のシェル専用の分離デーモンを起動（MCPDO_DAEMON_DIR と MCPDO_DAEMON_TOKEN のみ export）
eval "$(mcpdo private)"

# 接続名の指定はグローバルオプション --connection（短縮 --conn。--name や --as は不可）
mcpdo --connection demo-http connect \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --idle-timeout 60s --format json

# 接続を再利用して連続実行（key:=value も inputSchema に基づいて型推論）
mcpdo @demo-http tools/list --format json
mcpdo @demo-http tools/call lookup_zip zip:=00501 includeMeta:=true --format json

# 接続解除とプライベートデーモン停止
mcpdo disconnect demo-http --plain
mcpdo daemon stop --plain
```

ヘッドレスの Ubuntu 環境で一通り試して見えた制約・落とし穴を 4 点まとめておきます。

1. **`mcpdo` をミリ秒単位の高速 RPC と過信しない**：ローカル導入バイナリを直接呼び出して（`npx` の起動負荷なし）軽量 Node HTTP サーバーへ当てた実測では、`mcpdo @demo-http tools/call` が約 `510ms`、コールドスタートの `--cli` が約 `771ms` でした。コマンドごとに Node CLI プロセスを起動してデーモンと通信するため、軽量サーバー相手では差が小さくなります。効果が出るのは、Python・Docker・DB コネクションプール初期化に 2〜5 秒かかる重量級 stdio Server（[MCP 遅延起動プロキシと Chrome タブグループ実践](/ja/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) で扱う類のサーバー）や、リソース購読・Elicitation を維持する対話デバッグです。
2. **ヘッドレス Linux では `memory` ストアと `mcpdo` の OAuth が衝突する**：`libsecret` や GNOME Keyring がない SSH サーバーやコンテナでは、既定で OAuth トークンと stdio の `env` が平文の `~/.mcp-inspector/secrets.json`（権限 `0600`）へ保存されます。単発 `--cli` の CI なら `MCP_INSPECTOR_SECRET_STORE=memory` が最もクリーンですが、`mcpdo` で `memory` を指定すると警告が出ます。バックグラウンドのデーモンと OAuth ログイン処理が別プロセスのため、メモリ上のトークンが共有できず更新に失敗します。ヘッドレス環境で OAuth を永続化する場合は `file` モード＋`MCP_INSPECTOR_SECRET_KEY_FILE`（AES-256-GCM 暗号化）または `keyring` の導入が必要です。
3. **静的ヘッダーはシークレットストアへ移動されない**：OAuth トークンや stdio の `env` は分離保管されますが、`mcp.json` に直書きした静的 `headers`（明文の `X-API-Key` など）はファイル上にそのまま残ります。CI では必ず環境変数から `--header` で渡し、実トークン入りの設定ファイルをリポジトリへコミットしないでください。
4. **Node バージョン下限と `mcpdo connect` のオプション名**：`v2.21.0` の `engines.node` は `^22.23.4 || ^24.22.1 || >=26.12.1` を要求するため、Ubuntu 標準の古い Node では起動できません。また接続名の指定は `--connection <name>`（短縮 `--conn`）のみで、`--name` や `--as` は `unknown option` になります。stdio サーバーへ `--` で引数を渡す場合は、`--connection` を必ず `--` より前に置いてください。

ちょっとした動作確認だけなら Web UI で十分ですが、チームで継続開発する MCP Server なら、`--cli` の `--strict`・スモーク・`--load` を CI に組み込んでおくほうが、修正のたびに Agent と手動チャットで確認するよりはるかに確実です。
