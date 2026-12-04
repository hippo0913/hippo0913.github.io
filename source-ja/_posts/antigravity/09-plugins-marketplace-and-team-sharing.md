---
title: Plugins とチーム共有：plugin.json、Marketplace と設定の継承
date: 2026-11-28 19:00:00
updated: 2026-11-28 19:00:00
tags:
  - Antigravity
  - Gemini
  - Skills と Plugins
categories:
  - Antigravity 実践
series: antigravity
series_index: 9
description: Google Antigravity Plugin のパッケージ化仕様（plugin.json のフィールドと制約）、agy plugin CLI による静的検証と他エコシステムからのインポート、skills.json / plugins.json による継承・フィルタリング機構、そしてチームリポジトリでの共有ベストプラクティスを解説します。
cover: /img/antigravity/09-plugins-sharing-cover.webp
---

これまでの 4 本の記事では、Rules、Skills、Hooks、MCP をそれぞれ解説してきました。個人で利用する分には、ルールは `AGENTS.md`、手順は `skills/`、外部ツールは `mcp_config.json` にそれぞれ配置して個別に管理すれば十分に快適です。

しかし、少し複雑な機能を継続的にメンテナンスし始めたり、その設定一式をチームの他メンバーに配布したくなったりした途端、ファイルが分散していることの痛みが一気に表面化します。

- 1 つの業務機能が **MCP Server + それを扱う Skill + 落とし穴回避の Rule + 安全インターセプト用 Hook + 専用 Subagent** に依存しており、4〜5 個のディレクトリに散らばってしまう。
- 一時的に無効化したくなっても、`mcp_config.json` の編集、Skill の退避、Rule のコメントアウト、Hook の削除をそれぞれ個別に行う必要がある。
- 新規メンバーに共有するたびに「以下の 5 つのパスに順番にコピーしてください」という手順書を配ることになり、2 週間後にアップデートする際もまた同じ作業を繰り返す羽目になる。

これに対する Antigravity の解決策が **Plugin** です。関連するコンポーネントを名前空間付きの独立したパッケージにまとめ、インストール・有効化・無効化・アンインストールをすべて**単一のスイッチ**に集約できます。さらに、チーム内のモノレポにある既存ディレクトリをそのまま共有し、各自の再インストールを省きたい場合は、`.agents/skills.json` と `.agents/plugins.json` を組み合わせて継承とフィルタリングを行うこともできます。

<!-- more -->

![Antigravity Plugin のディレクトリパッケージ規約とチーム継承・共有フロー](/img/antigravity/09-plugins-ecosystem-map.webp)

---

## 1. いつ Plugin としてパッケージ化すべきか、分割境界の決め方

すべてのカスタマイズを Plugin としてパッケージ化する必要はありません。リポジトリ固有のコーディング規約が 1 つあるだけなら `.agents/rules/` に直接置けば済みますし、独立したコミット手順やレビュー手順だけであれば `.agents/skills/<name>/SKILL.md` を 1 つ配置すれば十分です。

次の 2 つの条件のうち少なくとも 1 つに当てはまる場合に、Plugin へ昇格させる価値があります。

1. **複数コンポーネントの連動**：外部サービス連携や複雑なワークフローにおいて、MCP、Skill、Rule、Hook、Subagent のうち 2 つ以上が必要であり、それらのライフサイクルを一体として管理したい場合。
2. **複数リポジトリや複数メンバーへの配布**：チームメンバーが 1 本の `agy plugin install` コマンドや Marketplace カードからワンクリックで導入でき、アップデート時に細かなファイルを手動で同期しなくて済むようにしたい場合。

### 公式が推奨する 3 つの凝集境界

パッケージ設計で最も避けるべきなのは、「全社何でも入り詰め合わせ」にしてしまうことです。Jira、データベース、フロントエンド規約、コードレビューをすべて 1 つの `team-all-in-one` プラグインに詰め込むと、誰かが Jira の MCP だけをオフにしたくてもパッケージ全体を無効化せざるを得なくなり、スイッチの意味が失われます。

公式ドキュメントでは、次の 3 つの境界のいずれかに沿ってプラグインを分割し、**1 つのプラグインは 1 つの明確な目的にだけ奉仕する**設計を推奨しています。

| 分割軸 | 代表例 | 主に含めるコンポーネント |
| :--- | :--- | :--- |
| 外部サービス / データソース | GitHub、Jira、Strava、社内アラート基盤 | 対応する MCP Server + それを駆動する Skill + API の落とし穴回避 Rule |
| 特定のファイル / 成果物タイプ | Protobuf 編集、スプレッドシート処理、ログ調査 | 解析・検証スクリプト + Skill + ファイル形式 Rule + インターセプト Hook |
| 高頻度ロール / 定型ワークフロー | データ分析、リリース当番、ドキュメントレビュー | 複数データソースを横断するオーケストレーション Skill + 専用 Subagent + チェック用 Rule |

{% note warning %}
これまで `~/.gemini/config/mcp_config.json` に記述していた MCP Server をプラグイン内の `mcp_config.json` へ移行する場合は、事前に 1 点注意してください。**そのライフサイクルと制御権は完全に当該プラグインへ紐づきます。** 移行後は個人の `mcp_config.json` 側で個別管理する必要がなくなる一方、プラグインを無効化すると、その MCP Server が提供するツールもすべて連動して利用不可になります。
{% endnote %}

---

## 2. 標準ディレクトリ構造と `plugin.json` マニフェスト仕様

プラグインはワークスペース内の `.agents/plugins/<plugin_name>/` に配置することも、グローバルの `~/.gemini/config/plugins/<plugin_name>/` にインストールすることもできます。実際に使用するサブディレクトリだけを作成すればよく、空フォルダを残す必要はありません。

```text
plugins/<plugin_name>/
├── plugin.json               # 必須：プラグインマニフェスト（JSONC 形式、コメント・末尾カンマ可）
├── README.md                 # 任意：人間向けの説明ドキュメント（Agent は読み込まない）
├── mcp_config.json           # 任意：プラグインに連動して起動・停止する MCP Server 設定
├── hooks.json                # 任意：必ずプラグイン直下に配置！ネイティブプラグインは hooks/hooks.json を読まない
├── assets/
│   └── logo.svg              # 任意：プラグインアイコン（相対パスで参照）
├── rules/
│   └── AGENTS.md             # 任意：frontmatter なしの純粋な Markdown、プラグイン有効化時に常駐
├── skills/
│   └── <skill_name>/
│       └── SKILL.md          # 任意：プラグインが公開するスキル
└── agents/
    └── <agent_name>.md       # 任意：プラグイン同梱の Subagent 定義
```

ディレクトリ規約には、見落としやすい 3 つのポイントがあります。

1. **`README.md` はコンテキストに入らない**：人間が読むための利用ドキュメントやリポジトリトップページ用であり、Agent がルールとして読み込むことはありません。
2. **`rules/AGENTS.md` に frontmatter は書かない**：プラグインに同梱されたルールはプラグインが有効な間ずっと適用されます。公式では、細かなルールファイルに分割するのではなく、1 つの純粋な Markdown ファイル `rules/AGENTS.md`（または `GEMINI.md`）にまとめることを推奨しています。
3. **`hooks.json` は必ずプラグインのルートディレクトリに置く**：ランタイムローダーが認識するのは `<plugin_dir>/hooks.json` のみです。`agy plugin import`（または `install`）で純粋な Gemini CLI / Claude Code 拡張機能をインポートしたときだけ、CLI が `hooks/hooks.json` を自動的にルートディレクトリへステージングします。**ネイティブプラグイン（`plugin.json` を含むディレクトリ）では、この移動処理は一切行われません。**

### `plugin.json` の正当なトップレベルフィールド詳解

`plugin.json` は **JSONC** としてパースされるため、`//` や `/* */` のコメントおよび末尾カンマを利用できます。主要フィールドを網羅した標準例は次のとおりです。

```jsonc
{
  "name": "release-guard",
  "displayName": "Release Guard",
  "description": "リリース前の変更チェック、チケット状態確認、ロールバックスクリプト生成。バックエンドおよび SRE チーム向け。",
  "version": "1.2.0",
  "logo": "assets/logo.svg",
  "suggestedPrompts": [
    "現在のブランチの main に対する DB 変更と破壊的 API 変更を確認",
    "今回のリリース一覧に紐づく全 Jira チケットのテスト合格状況を確認",
    "現在のリリースバージョン向けにワンクリックのロールバック手順と検証コマンドを生成"
  ],
  "author": {
    "name": "Platform Team",
    "url": "https://internal.example.com/platform"
  },
  "homepage": "https://internal.example.com/docs/release-guard",
  "repository": {
    "type": "git",
    "url": "https://github.com/example-org/release-guard"
  },
  "disabled": false
}
```

公式で許可されている全 10 個のトップレベルフィールドとその制約は以下のとおりです。

| フィールド | 型 | 主な制約と動作仕様 |
| :--- | :--- | :--- |
| `name` | `string` | 小文字の kebab-case。省略時はディレクトリ名にフォールバックします。**グローバル一意の主キー**であり、2 つのプラグインで `name` が衝突した場合は先に検出された方が有効になり、後者は**サイレントに破棄**されます。インストールディレクトリ識別子 `dir` とは別物である点に注意してください |
| `displayName` | `string` | UI タイトル、カード、スラッシュメニューに表示される人間向けの名称 |
| `description` | `string` | 用途と対象読者を 1〜2 文で簡潔に記述します。**Marketplace の検索はこのフィールドに直接マッチします** |
| `version` | `string` | セマンティックバージョン（例：`"1.0.0"`）。ローカル利用では省略可能ですが、**欠けていると Marketplace への掲載が拒否されます** |
| `logo` | `string` | プラグインルートからの相対パスのみ有効で、対応形式は `.png` / `.svg` / `.jpg` / `.jpeg` / `.webp`。URL や絶対パスを書くと**サイレントに無視**されます。128×128 以上・透過背景・高コントラストの正方形画像が推奨され、画像内に約 10% の余白を持たせてください（カード枠側に追加 padding はなく、正方形以外は中央クロップされます） |
| `suggestedPrompts` | `string[]` | カードや詳細画面に表示される開始プロンプト候補。**最大 3 件まで有効**（レイアウトに合うようちょうど 3 件書くのが推奨）。空文字列は自動スキップされ、4 件目以降はサイレントに無視されます |
| `author` | `string` / `object` | 作者名・チーム名の文字列、または `{"name": "...", "url": "https://..."}` |
| `homepage` | `string` | 外部ドキュメントやホームページ（`https://` URL が必須） |
| `repository` | `string` / `object` | ソースリポジトリの `https://` URL、または `{"type": "git", "url": "https://..."}` |
| `disabled` | `boolean` | `true` にすると「デフォルト無効」で出荷されます。ただしユーザーのローカル `config.json` に保存された設定が**常に優先**されるため、再インストールやアップデートでユーザーのオン／オフ状態が上書きされることはありません |

{% note danger %}
**独自のトップレベルフィールドは厳禁です**：上記 10 個以外のトップレベルフィールド（たとえば `"tags"` を独自に追加したり、`"suggestedPrompts"` を `"prompts"` と誤記したりした場合）は、ローダーによって**サイレントに破棄**されます。機能しないだけでなく、実行時エラーも出ません。リリース前には必ず `agy plugin validate --strict` を実行して、スペルミスや必須項目の漏れをすべて洗い出してください。
{% endnote %}

---

## 3. `agy plugin` CLI コマンド一覧とローカル実測

`agy` にはプラグイン管理用のサブコマンド群が標準搭載されています（以下はローカル環境の `agy v1.5.19` による実測結果です）。

| サブコマンド | 使用例 | 機能説明 |
| :--- | :--- | :--- |
| `list` | `agy plugin list [--json]` | インストール済みプラグイン、有効状態、バージョン、内包コンポーネント数を一覧表示 |
| `install` | `agy plugin install <target>` | ローカルディレクトリ、`.zip`、GitHub リポジトリ／サブディレクトリ URL、`plugin[@marketplace]` に対応 |
| `uninstall` | `agy plugin uninstall <name>` | ユーザーまたは Marketplace プラグインをアンインストール（組み込みプラグインは削除不可） |
| `enable` / `disable` | `agy plugin disable abc` | プラグインの有効／無効をホット切替し、システムが `config.json` へアトミックに書き込み |
| `import` | `agy plugin import [source]` | Gemini CLI（`gemini-extension.json`）や Claude Code（`.claude-plugin/plugin.json`）からインポートし、`hooks/hooks.json` を自動ステージング |
| `validate` | `agy plugin validate [target] [--strict] [--json]` | ローダーと同一ロジックで静的チェックを実行。ディレクトリ、`.zip`、GitHub URL、`marketplace.json` 全体に対応 |
| `link` | `agy plugin link <mp> <target>` | 指定した Marketplace を指すプラグインリンクを生成 |

### ローカル環境での実測出力

ローカルのグローバルディレクトリ `~/.gemini/config/plugins/` に `abc` というプラグインが導入されている状態で、`list`、`validate`、`validate --strict` をそれぞれ実行した出力がこちらです。

```text
$ agy plugin list
Installed plugins:
- abc (enabled, 1.0.4)
    Components: 4 skills

$ agy plugin validate ~/.gemini/config/plugins/abc
Validating abc (/home/user/.gemini/config/plugins/abc/plugin.json)

  ⚠ plugin.json: no version: the plugin marketplace in Antigravity doesn't list a plugin without one. Add a "version", such as "1.0.0"
  · plugin.json: no logo: the plugin shows a generic icon. Add "logo": "assets/logo.svg" (a .png, .svg, .jpg, .jpeg or .webp file inside the plugin)

  skills 4 · agents 0 · rules 0 · hooks 0 · mcpServers 0 · sidecars 0

✔ Validation passed with 1 warning

$ agy plugin validate ~/.gemini/config/plugins/abc --strict
Validating abc (/home/user/.gemini/config/plugins/abc/plugin.json)

  ⚠ plugin.json: no version: the plugin marketplace in Antigravity doesn't list a plugin without one. Add a "version", such as "1.0.0"
  · plugin.json: no logo: the plugin shows a generic icon. Add "logo": "assets/logo.svg" (a .png, .svg, .jpg, .jpeg or .webp file inside the plugin)

  skills 4 · agents 0 · rules 0 · hooks 0 · mcpServers 0 · sidecars 0

Error: validation failed in strict mode: 1 warning
```

![ローカル環境での agy plugin list と validate 静的チェックの実測出力](/img/antigravity/09-plugin-validate-demo.webp)

ここに、実運用でも見落としやすいリアルなポイントが隠れています。なぜ `agy plugin list` では `1.0.4` と表示されているのに、`validate` では `plugin.json: no version` と警告されたのでしょうか。

実際に `~/.gemini/config/plugins/abc/` の中身を確認したところ、2 つのマニフェストファイルが同居していました。`gemini-extension.json` には `"version": "1.0.4"` が書かれていた一方、ネイティブの `plugin.json` は `{"name": "abc"}` の 1 行だけだったのです。`list` は互換読み込みでバージョンを拾っていましたが、`validate` は Antigravity ネイティブプラグインのロード・公開規約に従って `plugin.json` を厳密に検査するため、`version` 欠落というリスクを一発で検知してくれました。

`validate` の診断レベルは次の 3 段階に分かれています。

- **Error**：ローダーがそのファイルまたはプラグイン全体をスキップする重大な誤り。プロセスは非ゼロ終了コードを返します。
- **Warning（`⚠`）**：フィールドの無視、デフォルト値へのフォールバック、または Marketplace でのビルド／公開不可を意味します。`--strict` を付けると非ゼロ終了コードになるため、CI や pre-push のゲートとしてそのまま組み込めます。
- **Note（`·`）**：`logo` 未設定による汎用アイコンへのフォールバックなど、情報提供のみの通知です。

また `validate` は、リモートの `.zip`、GitHub サブディレクトリ URL（`https://github.com/<owner>/<repo>/tree/<branch>/<path>`）、さらには `marketplace.json` を直接渡してカタログ内の全プラグインを一括検証することもできます。一時ディレクトリへ取得して静的解析を行うだけなので、**インストールもコード実行も一切行われません**。

### 状態の保存先と UI 操作：`config.json` を手動編集してはいけない理由

プラグインの有効／無効状態は `~/.gemini/config/config.json` の `plugins` マップに記録されます。このときキーに使われるのは `plugin.json` の `name` ではなく、**プラグインのインストールディレクトリ名（`dir`）**です。

```json
{
  "plugins": {
    "abc": { "enabled": false }
  }
}
```

日常的なオン／オフ切替のために、**エディタで `~/.gemini/config/config.json` を直接編集することは絶対に避けてください**。理由は 2 つあります。

1. このファイルは `0600` 権限でアトミックに書き込まれ、`userSettings` や各種ツールの権限許可情報も同居しています。手動編集すると稼働中の Language Server との間で同時書き込み競合が起き、他の設定状態が上書き消失する危険があります。
2. クライアントを経由せず直接書き換えるとホットリロードが発火しません。正しくは `agy plugin enable/disable <name>` を使うか、UI で `customization://<dir>` の詳細ページを開いてトグルを切り替えてください（再起動不要で即座に反映されます）。

あわせて、次の 2 つの境界仕様にも留意してください。

- **組み込みプラグインはアンインストール不可**：クライアントの `/builtin/plugins/` 配下に同梱されている組み込みプラグインはバージョンと一体で配布されるため、`uninstall` できません。不要な場合はパネルまたは CLI で無効化してください。
- **UI リンクは `customization://<dir>` スキームのみ有効**：`plugin://` や `plugins://` と書いてもクライアントが認識せず、クリックできないプレーンテキストとして描画されます。また `<dir>` には必ずインストールディレクトリ名を指定してください。旧バージョンで Marketplace から導入したプラグインのディレクトリ名は数値のカタログ ID（例：`-1870732469773246571`）になっている場合もあり、`name` で組み立てるとリンクが開きません。

---

## 4. チームリポジトリ共有：`skills.json` と `plugins.json` の継承・フィルタリング

チーム内での共有は、必ずしも「パッケージ化してリリース → 全員が `agy plugin install`」という手順を踏む必要はありません。すでに 1 つの大きなモノレポで協業していたり、社内ネットワークに共通の読み取り専用共有ディレクトリが存在したりする場合は、Skill や Plugin をそのまま Git リポジトリに収めて設定ファイルで宣言しておけば、新規メンバーも `git clone` するだけで追加手順なしに自動適用されます。

Antigravity はこうしたユースケース向けに、同じ構造を持つ 2 つの JSON 設定ファイルをプロジェクトの `.agents/`（またはグローバルの `~/.gemini/config/`）に用意しています。

- `.agents/skills.json`：外部ディレクトリにある Skills を明示的にマウント・継承する。
- `.agents/plugins.json`：外部ディレクトリにある Plugins を明示的にマウント・継承する。

### 上位探索とパス解決ルール

`AGENTS.md` と同様に、リポジトリ内でセッションを開始すると、システムは**現在の作業ディレクトリ（CWD）から Git ルートまで上位ディレクトリを順に探索**し、経路上の各階層にある `.agents/skills.json` と `.agents/plugins.json` をすべて適用します。そのため、リポジトリルートの `.agents/` にマニフェストをコミットしておけば、メンバーがどのサブサービスのディレクトリで `agy` を起動しても共有設定が自動的に読み込まれます。

マニフェスト内の各 `path` は、次の 3 つのルールで解決されます。

| `path` の書き方 | 解決の基準 | 例 |
| :--- | :--- | :--- |
| `/` 始まり | ローカルファイルシステムの絶対パス | `"/opt/company-agents/base-plugins.json"` |
| `~/` 始まり | 現在のユーザーのホームディレクトリ | `"~/team-shared/skills"` |
| 相対パス | 配置元 `.agents/` の親ディレクトリ基準を優先し、存在しない場合はリポジトリルートへフォールバック | `"tools/agents/plugins"` |

### スキーマ：`inherits` 継承と `entries` の第 1 階層スキャン

`skills.json` と `plugins.json` は完全に同一のスキーマを共有しており、トップレベル配列は次の 2 つだけです。

- `inherits`：別の `skills.json` / `plugins.json` を継承し、宣言順にマージする。
- `entries`：スキャン対象のディレクトリを直接宣言する。**各ディレクトリは厳密に第 1 階層のサブディレクトリのみをスキャン**します（深い再帰スキャンは行いません）。

どちらの配列の要素オブジェクトも、共通して `path`（必須）、`include_only`（任意：ホワイトリストパターンの配列）、`exclude`（任意：ディレクトリ名にマッチさせる正規表現の除外配列）の 3 フィールドをサポートします。

### 複数人チーム向け VCS 共有パターン

たとえば社内の共通リポジトリでベースとなる Skill と Plugin を管理しつつ、業務モノレポの `tools/agents/` 配下にプロジェクト固有のカスタマイズを置き、検証途中のディレクトリには `experimental-*` の名前を付けているとします。この場合、リポジトリルートに次の 2 ファイルをコミットするだけで完結します。

`.agents/plugins.json`：

```json
{
  "inherits": [
    {
      "path": "~/company-ai-kit/plugins.json",
      "exclude": ["legacy-deploy"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/plugins",
      "exclude": ["experimental-.*"]
    }
  ]
}
```

`.agents/skills.json`：

```json
{
  "inherits": [
    {
      "path": "~/company-ai-kit/skills.json",
      "include_only": ["code-review", "sql-audit", "incident-triage"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/skills",
      "exclude": ["draft-.*"]
    }
  ]
}
```

`tools/agents/` と `.agents/*.json` をまとめて Git にコミットしておけば、チーム全体の導入ルートは次の意思決定ツリーに沿って迷わず選定できます。

{% mermaid %}
flowchart TD
    S["チームで Agent カスタマイズを共有したい"] --> Q1{"既存の Claude Code または<br/>Gemini CLI 拡張機能があるか？"}
    Q1 -- "はい" --> IMP["agy plugin import を実行<br/>マニフェスト自動移行と hooks/hooks.json のステージング"]
    Q1 -- "いいえ" --> Q2{"MCP / Hook など複数コンポーネントを<br/>単一スイッチで束ねる必要があるか？"}
    Q2 -- "いいえ：ルールと Skill のみ" --> VCS["リポジトリの tools/agents/ と .agents/rules/ に配置<br/>.agents/skills.json で継承とフィルタリングを設定"]
    VCS --> VCS_END["Git にコミット：新規メンバーは clone で即自動適用"]
    Q2 -- "はい：複数コンポーネントの完結パッケージ" --> PKG["単一境界でディレクトリを整理<br/>plugin.json を記述（name/version/description 必須）"]
    PKG --> VAL["agy plugin validate --strict を実行<br/>すべての Error と Warning をゼロにする"]
    VAL --> Q3{"配布範囲は？"}
    Q3 -- "単一リポジトリ内のチーム共有" --> MP1["リポジトリへ配置し .agents/plugins.json でマウント"]
    Q3 -- "複数リポジトリ横断 / 公開配布" --> MP2["Git リポジトリまたは Marketplace へ公開<br/>メンバーは agy plugin install でワンクリック導入"]
{% endmermaid %}

---

## 5. パッケージ化・共有で陥りやすい 5 つの落とし穴

1. **ネイティブプラグインの `hooks.json` を `hooks/hooks.json` に置いてしまう**
   Claude Code プラグインから移行した人の多くは、習慣で `hooks/` サブディレクトリを作ってしまいがちです。CLI が `hooks/hooks.json` をルートディレクトリへ移動してくれるのは、`agy plugin import`（または `install`）で純粋な Claude / Gemini 拡張機能をインポートした場合に限られます。**ディレクトリ内に `plugin.json` が存在する（あるいは `plugins.json` で直接マウントしている）場合、ランタイムローダーはルート直下の `hooks.json` しか読み込まない**ため、サブディレクトリに置いた Hook は何の警告もなくすべて無効化されます。

2. **`plugin.json` の `name` とインストールディレクトリ名 `dir` を混同する、またはグローバル `name` を衝突させる**
   `name` はグローバルに一意な名前空間を占有するため、別々のディレクトリにある 2 つのプラグインが同じ `name` を宣言すると、後から読み込まれた方が**サイレントに破棄**されます。一方で `config.json` のオン／オフ記録や UI リンク `customization://<dir>` が参照するのはインストールディレクトリ名 `dir` です。手動作成したディレクトリ名が `team-kit-v2` なのに `plugin.json` に `"name": "team-kit"` と書くと、`team-kit` でリンクを組み立てたり設定状態を確認したりしても一致しません。最もトラブルが少ないのは、ディレクトリ名と `name` を厳密に一致させておくことです。

3. **ユーザーレベルの MCP 命名ルールとプラグインレベルの名前空間を混同する、または名前が汎用的すぎる**
   Antigravity はプラグイン内の MCP Server に対して自動的に `<plugin>_<server>` プレフィックス（例：`local-k3s-mcp_db`）を付与して他プラグインとの衝突を防ぎますが、**ユーザーレベルの `~/.gemini/config/mcp_config.json` は依然としてフラットなグローバル名前空間**です。そこに `db` や `api` のような汎用名を付けると既存のローカルサーバーを上書きしやすくなります。またプラグイン内で自動プレフィックスが付く場合でも、複数環境で似たプラグイン名を併用しているなら、`readonly-db` や `release-jira` のように意味が明確な名前にしておくと、モデルがツールを取り違える確率を大きく下げられます。

4. **`agy plugin validate --strict` を省いてそのままチーム配布や Marketplace 申請を行う**
   ローダーの `plugin.json` に対するフォールトトレランスは極めてサイレントです。未知のトップレベルフィールドは警告なしで破棄され、不正な `logo` URL はサイレントに非表示になり、4 件目以降の `suggestedPrompts` は自動的に切り捨てられ、`version` が欠けていれば Marketplace 掲載で弾かれます。こうしたミスは目視で JSON を眺めても見落としやすいため、`agy plugin validate . --strict` をリポジトリの CI に組み込むのが最もコストの低い安全策です。

5. **`skills.json` / `plugins.json` のスキャン深度と `exclude` の適用範囲を誤解する**
   落とし穴は 2 つあります。1 つ目は `entries` が深い階層まで再帰スキャンしてくれると思い込むことです。実際には**第 1 階層のサブディレクトリしかスキャンしない**ため、Skill をドメイン別にもう 1 段ネストして `tools/agents/skills/backend/sql-audit/SKILL.md` のように配置すると、親ディレクトリ `tools/agents/skills` を指定しただけでは検出されず、グループごとに `entries` へ列挙する必要があります。2 つ目は、リポジトリの `skills.json` トップレベルに `exclude` を書けば、同僚が `~/.gemini/config/` に個人導入しているグローバル Skill まで無効化できると思い込むことです。公式ドキュメントでも明記されているとおり、**トップレベルの `exclude` が作用するのは明示的に設定されたマニフェストパスのみであり、ユーザー自身の環境から継承されたカスタマイズをフィルタリングすることはありません**。

---

## シリーズナビゲーション

- 目次：[Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)
- 前の記事：[MCP と MCP Apps：外部ツール連携と `ui://` 埋め込みインターフェース](/ja/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)
- 次の記事：[マルチ Agent オーケストレーション：Subagents、`/swarm`、Python Workflows](/ja/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)
