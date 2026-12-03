---
title: "公式ドキュメント精読：Claude Code の設定"
date: 2026-03-17 23:00:00
updated: 2026-04-09 01:15:00
tags:
  - Claude Code
  - Skills と Plugins
categories: [AI ツールシリーズ]
series: claude-code
series_index: 13
description: "Claude Code の設定システムは、5 層の優先順位によって企業統制・チーム協業・個人カスタマイズのバランスを実現します。本記事では設定スコープ、権限ルール、サンドボックス分離、プラグインシステムなどのコアメカニズムを詳しく解説します。"
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/zh-CN/settings
---

> 💬 hippo：本記事は Claude Code 公式ドキュメント精読シリーズの 1 本です。

---

## 1. この機能とは

Claude Code の設定システムは、UI テーマから権限サンドボックスまですべての挙動を制御する階層型の設定メカニズムです。中核となるのは「スコープ」という概念で、企業レベルの設定が最も高い優先順位を持ち、その下にコマンドライン引数、ローカル設定、プロジェクト設定、ユーザー設定が続きます。より具体的なスコープが常により広範なスコープを上書きするため、企業のセキュリティポリシーが個人設定でバイパスされることなく、チームや個人による柔軟なカスタマイズも両立できます。

この仕組みでは役割の異なる 2 つの設定ファイルを扱います。`settings.json` は権限・サンドボックス・Hooks などのランタイム挙動を管理し、`~/.claude.json` はエディタモードや IDE 連携といった個人設定を保持する独立したグローバル設定ファイルです。この 2 つのファイルの役割分担を把握することが、Claude Code の設定を使いこなす第一歩になります。

<!-- more -->

---

## 2. 公式チュートリアル精読

### 2.1 設定スコープとファイル配置

Claude Code は 4 つのスコープを用いて、設定の適用範囲と共有ポリシーを決定します。

| スコープ | 配置場所 | 影響範囲 | チームと共有するか？ |
|--------|------|----------|--------------|
| **Managed** | サーバー管理、MDM／レジストリ、またはシステムレベルの `managed-settings.json` | マシン上の全ユーザー | はい（IT 部門がデプロイ） |
| **User** | `~/.claude/` ディレクトリ | 自分のみ（全プロジェクト横断） | いいえ |
| **Project** | リポジトリ内の `.claude/` | このリポジトリの全コラボレーター | はい（Git にコミット） |
| **Local** | `.claude/settings.local.json` | 自分のみ（このリポジトリ限定） | いいえ（自動で gitignore） |

**優先順位（高 → 低）：** Managed > コマンドライン引数 > Local > Project > User。Managed 設定はいかなる設定でも上書きできません。

> 💡 ヒント：`.claude/settings.local.json` は作成後に自動で `.gitignore` へ追加されるため、個人の実験的な設定を置くのに適しています。

**各スコープの代表的なユースケース：**

- **Managed**：企業のセキュリティポリシー、コンプライアンス要件、IT 部門による統一デプロイ設定
- **User**：個人の好み（テーマ、エディタ設定）、プロジェクト横断で使う共通ツールやプラグイン
- **Project**：チーム共有設定（権限ルール、Hooks、MCP サーバー）、チーム標準化ツール
- **Local**：特定プロジェクトに対する個人的な上書き設定、検証中の設定、マシン固有の設定

**スコープ別の適用機能一覧：**

| 機能 | User の配置場所 | Project の配置場所 | Local の配置場所 |
|------|----------|-------------|------------|
| **Settings** | `~/.claude/settings.json` | `.claude/settings.json` | `.claude/settings.local.json` |
| **Subagents** | `~/.claude/agents/` | `.claude/agents/` | なし |
| **MCP サーバー** | `~/.claude.json` | `.mcp.json` | `~/.claude.json`（プロジェクト別） |
| **Plugins** | `~/.claude/settings.json` | `.claude/settings.json` | `.claude/settings.local.json` |
| **CLAUDE.md** | `~/.claude/CLAUDE.md` | `CLAUDE.md` または `.claude/CLAUDE.md` | `CLAUDE.local.md` |

特に注意すべき点として、`settings.json` と `~/.claude.json` は独立した別ファイルです。前者がランタイム挙動（権限、サンドボックス、Hooks など）を管理し、後者がグローバルな個人設定を保存します。

| `~/.claude.json` の設定キー | 説明 |
|---|---|
| `autoConnectIde` | 検出された IDE へ自動接続する |
| `autoInstallIdeExtension` | IDE 拡張機能を自動インストールする |
| `editorMode` | エディタモードの設定 |
| `showTurnDuration` | 各ターンの所要時間を表示する |
| `terminalProgressBarEnabled` | ターミナルのプログレスバーを有効化する |
| `teammateMode` | Agent チームメンバーの表示モード：`auto`（tmux／iTerm2 の分割ペインまたは in-process）、`in-process`、`tmux` |

### 2.2 settings.json の主要設定項目

プロジェクトレベルの `settings.json` の完全な設定例は以下の通りです。

```json
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "permissions": {
    "allow": ["Bash(npm run lint)", "Bash(npm run test *)"],
    "deny": ["Bash(curl *)", "Read(./.env)", "Read(./.env.*)", "Read(./secrets/**)"]
  },
  "env": {
    "CLAUDE_CODE_ENABLE_TELEMETRY": "1"
  },
  "companyAnnouncements": ["Welcome to Acme Corp!"]
}
```

`$schema` フィールドは特筆すべき存在です。これを追加しておくと、VS Code や Cursor などのエディタが利用可能なフィールド、型、サンプル値を自動補完してくれるため、設定の記述ミスを大幅に減らせます。

**`settings.json` で利用可能な設定項目一覧：**

| キー | 説明 | 例 |
|---|---|---|
| `permissions` | allow／ask／deny を含む権限制御 | 2.3 節を参照 |
| `env` | 各セッションに注入する環境変数 | `{"FOO": "bar"}` |
| `sandbox` | Bash コマンドを分離するサンドボックス設定 | 2.3 節を参照 |
| `attribution` | Git コミットおよび PR の帰属情報 | `{"commit": "", "pr": ""}` |
| `hooks` | ツール実行前後に呼び出すカスタムコマンド | Hooks ドキュメントを参照 |
| `model` | デフォルトで使用するモデルを上書き | `"claude-sonnet-4-6"` |
| `availableModels` | ユーザーが選択可能なモデル一覧を制限 | `["sonnet", "haiku"]` |
| `modelOverrides` | モデル ID からプロバイダー固有 ID へのマッピング | `{"sonnet": "bedrock-id"}` |
| `effortLevel` | 永続化する推論努力レベル（エフォートレベル） | `"low"` / `"medium"` / `"high"` |
| `language` | 優先する応答言語 | `"japanese"` |
| `cleanupPeriodDays` | セッションの保持日数（デフォルト 30 日、最小 1 日、`0` はバリデーションエラー） | `30` |
| `autoUpdatesChannel` | アップデートチャネル | `"stable"` または `"latest"` |
| `disableAllHooks` | すべての Hooks を無効化 | `false` |
| `companyAnnouncements` | 起動時に表示する企業アナウンス | `["Welcome!"]` |
| `enabledPlugins` | プラグインの有効／無効を制御 | 2.4 節を参照 |
| `worktree.symlinkDirectories` | worktree 内でシンボリックリンクを作成するディレクトリ | `["node_modules"]` |
| `worktree.sparsePaths` | sparse-checkout でチェックアウトするディレクトリ | `["src/core"]` |
| `autoMode` | 自動モード分類器ルールのカスタマイズ | — |
| `fileSuggestion` | `@` ファイル自動補完コマンドのカスタマイズ | — |
| `statusLine` | カスタムステータスライン設定 | — |
| `agent` | 指定した Subagent としてメインスレッドを実行 | `"code-reviewer"` |
| `apiKeyHelper` | カスタム認証スクリプト（標準出力を API キーとして使用） | `/bin/generate_temp_api_key.sh` |
| `autoMemoryDirectory` | 自動メモリの保存先ディレクトリをカスタマイズ（policy／local／user のみ） | `"~/my-memory-dir"` |
| `alwaysThinkingEnabled` | デフォルトで拡張思考を有効化 | `true` |
| `channelsEnabled` | （Managed）Team／Enterprise ユーザーに channels の利用を許可 | `true` |
| `defaultShell` | デフォルトシェル（`"bash"` または `"powershell"`） | `"powershell"` |
| `disableAutoMode` | `"disable"` を設定すると自動モードを禁止 | `"disable"` |
| `disableDeepLinkRegistration` | `claude-cli://` プロトコルハンドラーの登録を禁止 | `"disable"` |
| `disableSkillShellExecution` | Skill 内でのシェルコマンド実行を無効化 | `true` |
| `enableAllProjectMcpServers` | プロジェクト内のすべての MCP サーバーを自動承認 | `true` |
| `fastModePerSessionOptIn` | 高速モードをセッション間で永続化しない | `true` |
| `feedbackSurveyRate` | 品質アンケートの表示確率（0〜1） | `0.05` |
| `forceLoginMethod` | ログイン方式を制限（`claudeai` または `console`） | `"claudeai"` |
| `forceRemoteSettingsRefresh` | （Managed）起動時にリモート設定を強制取得 | `true` |
| `includeGitInstructions` | システムプロンプトに Git ワークフローの指示を含める | `false` |
| `outputStyle` | 出力スタイルを設定 | `"Explanatory"` |
| `plansDirectory` | プランファイルの保存先ディレクトリをカスタマイズ | `"./plans"` |
| `showThinkingSummaries` | 拡張思考のサマリーを表示 | `true` |
| `voiceEnabled` | 音声入力を有効化 | `true` |

### 2.3 権限ルールと Sandbox 設定

権限は `settings.json` の中で最も重要なパートです。ルールは `Tool` または `Tool(specifier)` の形式で記述し、評価順序は **deny > ask > allow** で、最初に一致したルールが適用されます。

```json
{
  "permissions": {
    "allow": ["Bash(git status *)", "Bash(git diff *)", "Bash(git log *)"],
    "ask": ["Bash(git push *)", "Bash(rm *)"],
    "deny": ["WebFetch", "Bash(curl *)", "Read(./.env)", "Read(./secrets/**)"],
    "additionalDirectories": ["../docs/"],
    "defaultMode": "acceptEdits"
  }
}
```

| ルール | 効果 |
|---|---|
| `Bash` | すべての Bash コマンドに一致 |
| `Bash(npm run *)` | `npm run` で始まるコマンドに一致 |
| `Read(./.env)` | `.env` ファイルの読み込みに一致 |
| `WebFetch(domain:example.com)` | `example.com` へのリクエストに一致 |

> ⚠️ Bash の権限ルールは正規表現ではなく前方一致（プレフィックスマッチ）を使用します。ファイルパス（Read／Write）では glob パターンがサポートされています。

**権限に関する追加設定：**

| キー | 説明 | 例 |
|---|---|---|
| `disableBypassPermissionsMode` | `"disable"` を設定すると `--dangerously-skip-permissions` を無効化（Managed 設定向け） | `"disable"` |
| `skipDangerousModePermissionPrompt` | bypass モードに入る際の確認プロンプトをスキップ（プロジェクトレベル設定では無視されます） | `true` |

Sandbox（サンドボックス）は Bash コマンドをファイルシステムやネットワークから分離し、追加のセキュリティレイヤーを提供します。

```json
{
  "sandbox": {
    "enabled": true,
    "autoAllowBashIfSandboxed": true,
    "excludedCommands": ["docker"],
    "filesystem": {
      "allowWrite": ["/tmp/build", "~/.kube"],
      "denyRead": ["~/.aws/credentials"]
    },
    "network": {
      "allowedDomains": ["github.com", "*.npmjs.org"],
      "allowUnixSockets": ["/var/run/docker.sock"],
      "allowLocalBinding": true
    }
  }
}
```

| キー | 説明 | デフォルト値 |
|---|---|---|
| `enabled` | Bash サンドボックスを有効化 | `false` |
| `autoAllowBashIfSandboxed` | サンドボックス内での Bash コマンドを自動承認 | `true` |
| `excludedCommands` | サンドボックス外で実行するコマンド | `[]` |
| `filesystem.allowWrite` | 書き込みを許可する追加パス | `[]` |
| `filesystem.denyRead` | 読み込みを禁止するパス | `[]` |
| `filesystem.denyWrite` | 書き込みを禁止するパス（例：`["/etc"]`） | `[]` |
| `filesystem.allowRead` | `denyRead` 領域内で読み込みを再許可するパス（例：`["."]`） | `[]` |
| `filesystem.allowManagedReadPathsOnly` | （Managed）Managed 設定の `allowRead` のみを使用 | `false` |
| `network.allowedDomains` | アウトバウンド通信を許可するドメイン（ワイルドカード対応） | `[]` |
| `network.allowLocalBinding` | localhost ポートのバインドを許可（macOS のみ） | `false` |
| `network.allowAllUnixSockets` | すべての Unix ソケット接続を許可 | `false` |
| `network.httpProxyPort` | カスタム HTTP プロキシポート（例：`8080`） | 未設定 |
| `network.socksProxyPort` | カスタム SOCKS5 プロキシポート（例：`8081`） | 未設定 |
| `network.allowManagedDomainsOnly` | （Managed）Managed 設定の `allowedDomains` のみを使用 | `false` |
| `failIfUnavailable` | サンドボックスが利用不可の場合、非サンドボックス実行へフォールバックせず即座にエラーにする | `false` |
| `allowUnsandboxedCommands` | コマンドのサンドボックス外実行へのフォールバックを許可（`false` でサンドボックス外実行を完全禁止） | `true` |
| `enableWeakerNestedSandbox` | 非特権 Docker 環境で弱いサンドボックスを使用（⚠️ セキュリティが低下するため、必要な場合のみ明示的に有効化） | `false` |
| `enableWeakerNetworkIsolation` | （macOS）システムの TLS サービスへのアクセスを許可（⚠️ セキュリティが低下するため、必要な場合のみ明示的に有効化） | `false` |

パスプレフィックスには 3 種類あります。`/` は絶対パス、`~/` はホームディレクトリ、`./` またはプレフィックスなしはプロジェクトルートディレクトリを表します。ファイルシステム制限と権限ルールの 2 つの仕組みはマージされて適用されます。

### 2.4 Managed 企業設定とプラグインシステム

**Managed 設定には 3 つの配信方式があります。**

| 方式 | 説明 |
|---|---|
| サーバー管理 | Claude.ai の管理コンソールを通じて、Anthropic サーバーから直接配信 |
| MDM／OS ポリシー | macOS plist（Jamf／Kandji）、Windows レジストリ（`HKLM\SOFTWARE\Policies\ClaudeCode`、ユーザー単位は `HKCU\SOFTWARE\Policies\ClaudeCode`） |
| ファイルベース | システムディレクトリ配下の `managed-settings.json`（`managed-settings.d/` によるフラグメントマージに対応） |

フラグメントマージでは、`managed-settings.json` をベースとし、`managed-settings.d/` 内のすべての `*.json` がアルファベット順に重ね合わされます。スカラー値は上書き、配列は連結して重複排除、オブジェクトはディープマージされます。`.` で始まる隠しファイルは無視されます。`10-telemetry.json` を `20-security.json` より先に適用するなど、数字プレフィックスで順序を制御できます。また、`managed-settings.json` に加えて、マネージド MCP サーバー設定用の `managed-mcp.json` もサポートされています。

**プラグインシステム**では `enabledPlugins` で有効／無効を制御し、`extraKnownMarketplaces` で追加のマーケットプレイスを登録します。

```json
{
  "enabledPlugins": {
    "formatter@acme-tools": true,
    "deployer@acme-tools": true,
    "analyzer@security-plugins": false
  },
  "extraKnownMarketplaces": {
    "acme-tools": {
      "source": "github",
      "repo": "acme-corp/claude-plugins"
    },
    "security-plugins": {
      "source": "git",
      "url": "https://git.example.com/security/plugins.git"
    }
  }
}
```

> ⚠️ 注意：`extraKnownMarketplaces` の形式は配列からオブジェクト形式へ変更されました。各キーがマーケットプレイス名となり、値に `source` フィールドを含めます。サポートされている source タイプは `github`（`repo` を指定）、`git`（`url` を指定）、`directory`（ローカル開発用）、`hostPattern`（正規表現マッチ）、`settings`（インライン宣言）です。

さらに Managed 設定では、`strictKnownMarketplaces` を使ってユーザーが利用できるマーケットプレイスを指定のものだけに制限できます（`github`、`git`、`url`、`npm`、`file`、`directory`、`hostPattern` の 7 種類の source タイプに対応）。加えて、`allowManagedHooksOnly`、`allowedHttpHookUrls`、`httpHookAllowedEnvVars` と組み合わせることで、Hooks のセキュリティ境界も厳密に制御できます。

### 2.5 ファイル候補と Subagent 設定

**ファイル候補**（File Suggestion）を使うと、`@` によるファイルパス自動補完のロジックをカスタマイズできます。事前構築済みインデックスを活用したい大規模なモノレポで特に有効です。

```json
{
  "fileSuggestion": {
    "type": "command",
    "command": "~/.claude/file-suggestion.sh"
  }
}
```

スクリプトは標準入力（stdin）から `query` フィールドを含む JSON を受け取り、標準出力（stdout）に改行区切りでファイルパス（最大 15 件）を出力します。

**Subagent 設定**は Markdown ファイルとして `agents` ディレクトリに保存し、ユーザーレベルとプロジェクトレベルの双方に対応しています。

- ユーザーレベル：`~/.claude/agents/` — すべてのプロジェクトで利用可能
- プロジェクトレベル：`.claude/agents/` — プロジェクト専用で、チームと共有可能

Subagent ファイルでは YAML フロントマターを使ってカスタムのシステムプロンプトやツール権限を定義できます。詳しい使い方は Subagent ドキュメントを参照してください。

### 2.6 インタラクティブ設定コマンドと帰属設定

日常的な設定の確認と調整には、現在公式から次の 2 つの方法が推奨されています。

- **インタラクティブコマンド**：セッション内で `/config` を実行してインタラクティブ設定画面を開く、`/permissions` で権限ルールを管理する、`/status` で有効なすべての設定ソースと競合状況を確認する
- **`settings.json` の直接編集**：前述の `$schema` による自動補完と組み合わせるか、`claude --settings ./custom.json` で単一セッションのみ設定を一時的に上書きする

> 💡 **バージョン変更に関する補足**：初期バージョンでは `claude config list/set/add` サブコマンドが提供されていましたが、新しい Claude Code CLI では段階的に非推奨・縮小されており、メインの操作方法ではなくなっています。旧バージョンの CLI を使用している場合の参考コマンドは以下の通りです。
>
> ```bash
> # 旧版 CLI 参考（新版请改用 /config、/status 或直接编辑 settings.json）
> claude config list
> claude config set permissions.allow '["Bash(git *)"]'
> claude config set -g theme dark
> claude config add permissions.allow "Bash(npm *)"
> ```

帰属設定（Attribution）は、Git コミットや PR に付与する Claude の署名情報を制御します。コミットではデフォルトで Git trailer 形式（`Co-Authored-By` など）が使われ、PR の説明文はプレーンテキストになります。

```json
{
  "attribution": {
    "commit": "Generated with AI\n\nCo-Authored-By: AI <noreply@anthropic.com>",
    "pr": ""
  }
}
```

| キー | 説明 |
|---|---|
| `commit` | Git コミットの帰属情報（Git trailer 形式に対応）、空文字列で非表示 |
| `pr` | PR 説明文の帰属情報（プレーンテキスト）、空文字列で非表示 |

> 💡 `includeCoAuthoredBy` は非推奨となりました。代わりに `attribution` を使用してください。

---

## 3. hippo の実践経験

> 💬 hippo：ここからは実際に使ってみて踏んだ落とし穴と実践ノウハウを共有します。

### 3.1 設定階層の落とし穴

使い始めた当初、私はすべての設定を `~/.claude/settings.json` に詰め込んでいました。その結果、PC を買い替えた際に設定を失ったり、チーム協業時に権限ルールが揃わなくなったりする問題に直面しました。そこで現在は次のように運用方針を整理しています。

- **プロジェクトレベル** `.claude/settings.json`：チームで共有する権限ルールや Hooks 設定を配置し、Git にコミットする
- **ユーザーレベル** `~/.claude/settings.json`：`cleanupPeriodDays` や `autoUpdatesChannel` などの個人設定のみを配置する
- **影響の大きい操作は `deny` ではなく `ask` にする**：たとえば `git push` の場合、完全に禁止するのではなく都度確認する設定にしています。実際にプッシュが必要になる場面も確実にあるためです

### 3.2 `$schema` の実用的な価値

`"$schema": "https://json.schemastore.org/claude-code-settings.json"` を 1 行追加するだけで、エディタが利用可能なすべてのフィールドを自動補完してくれるようになります。地味に見えるかもしれませんが、実際の体感として設定ミスが「よくある」状態から「ほぼゼロ」まで激減しました。Claude Code の設定項目は 50 以上あるため、手打ちではどうしてもタイプミスが起きやすいのです。

### 3.3 私からのおすすめ

1. **権限設定はプロジェクトレベルを優先する**：チーム全員が同じルールで動作するようにしておけば、「自分のローカルでは動くのに CI で落ちる」といった事態を防げます
2. **`/config` と `$schema` で手書きミスを減らす**：`settings.json` を編集した後はセッション内で即座に確認できるため、旧バージョンの `claude config` サブコマンドに頼る必要はありません
3. **設定トラブルの調査には `/status` を使う**：特定の権限が効かないとき、`/status` を実行すれば有効なすべての設定ソースと競合状況を一目で確認できます

---

## 4. よくある質問（FAQ）

**Q: `settings.json` と `settings.local.json` の違いは何ですか？**

A: `settings.json` は Git にコミットしてチームで共有するファイルで、`settings.local.json` は Git の無視対象（gitignore）となり個人の実験的な設定に使います。両者がマージされる際、同名の設定項目は local 側が shared 側を上書きします。

**Q: 権限ルールは正規表現でマッチしますか？**

A: いいえ。Bash の権限ルールは前方一致（プレフィックスマッチ）を使用します。たとえば `Bash(git *)` は `git` で始まるすべてのコマンドに一致します。一方、ファイルパス（Read／Write）では `Read(./secrets/**)` のような glob パターンがサポートされています。

**Q: 現在有効になっている設定全体をどうやって確認できますか？**

A: Claude Code 内で `/status` を実行すると、現在アクティブなすべての設定ソース、参照元のファイル、および競合やエラーの有無を確認できます。

**Q: Git コミットに含まれる Claude の署名を無効にするにはどうすればよいですか？**

A: `attribution.commit` に空文字列を設定するだけで無効化できます。

```json
{
  "attribution": {
    "commit": "",
    "pr": ""
  }
}
```

---

## 5. まとめ

Claude Code の設定システムは、5 層の優先順位によって「企業統制 + チーム協業 + 個人カスタマイズ」のバランスを実現しています。押さえておくべきポイントは以下の 3 つです。

1. **スコープの優先順位**：Managed > コマンドライン > Local > Project > User の順で、より具体的な設定が常に優先される
2. **`$schema` を活用する**：たった 1 行の設定でエディタの自動補完が手に入り、費用対効果が非常に高い
3. **権限の評価順序**：deny → ask → allow の順に評価され、最初に一致したルールが適用される

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：MCP 経由で Claude Code をツールに接続する](/ja/2026/03/18/ai-tools/official-docs/mcp/)
- 次の記事：[公式ドキュメント精読：Desktop クイックスタート](/ja/2026/03/15/ai-tools/official-docs/desktop-quickstart/)

---

*本記事は [Claude Code 設定 - Claude Code 公式ドキュメント](https://code.claude.com/docs/zh-CN/settings) の精読をもとにまとめています*

*最終更新：2026-04-09*
