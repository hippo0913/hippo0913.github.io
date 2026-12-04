---
title: "Sidecars と定期タスク：/schedule、/automation と sidecar.json"
date: 2026-11-28 19:20:00
updated: 2026-11-28 19:20:00
tags:
  - Antigravity
  - Gemini
  - Hooks と自動化
categories:
  - Antigravity 実践
series: antigravity
series_index: 11
description: "Google Antigravity のセッション内定期スケジューリング（/schedule）、永続バックグラウンド定期自動化（/automation と sidecar.json）、CRON_TZ タイムゾーン指定、および agent_permissions による最小権限事前許可を解説し、無人実行時の自動拒否（auto-deny）の落とし穴を回避します。"
cover: /img/antigravity/11-sidecars-automation-cover.webp
---

普段 Antigravity でエンジニアリングタスクを回していると、遅かれ早かれ時間に関わる次の 2 種類のニーズに直面します。

1. 現在のセッションで長時間の CI ビルドをプッシュした、あるいはバックグラウンドでサブタスクを起動した直後に、Agent へ 5 分おきに進捗を確認させたい、または 3 分経っても応答がなければ通知させたいケース。
2. 毎営業日の朝 9 時に Agent が自動で起動し、CI が落ちている GitHub PR やブログ巡回の結果を日報としてローカルディレクトリへ出力してほしいケース——しかもその時間帯、PC のターミナルでは会話ウィンドウすら開いていない状態です。

初心者が最も混同しやすいのがこの 2 つです。Bash で `sleep 60` の無限ループを書いてコマンド実行チャネルを詰まらせてしまったり、現在のウィンドウで `/schedule` を打って「翌朝 9 時に自動で動くだろう」と思い込み、夜にターミナルを閉じた瞬間にタスクごと消えてしまったりします。

実際のところ、Antigravity は定期実行の仕組みを 2 系統に明確に分離しています。現在のセッションに紐づく `/schedule`（内部的には `schedule` ツール）と、バックグラウンド常駐管理へ永続化される `/automation`（内部的には `sidecar.json`）です。両者の境界を押さえたうえで、無人実行の要となる `agent_permissions` の事前許可を正しく設定して初めて、定期タスクは安定して稼働します。

<!-- more -->

![Antigravity の /schedule セッション定期実行と /automation 永続 Sidecar のアーキテクチャ比較](/img/antigravity/11-sidecars-schedule-map.webp)

---

## 1. まずは 2 種類の「定期実行」を明確に分ける：`/schedule` vs `/automation`

どちらの仕組みも名前に schedule が関わりますが、実行主体・ライフサイクル・適用シーンはまったく異なります。まずは以下の比較表で対応関係を整理してください。

| 比較項目 | `/schedule`（セッション内定期ツール） | `/automation`（永続 Sidecar） |
| :--- | :--- | :--- |
| 実行基盤 | 現在セッションの `schedule` バックグラウンドタスク | `"builtin": "schedule"` タイプの Sidecar プロセス |
| 永続化設定 | ディスク上の設定ファイルなし（セッション内で動的生成） | `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json` |
| ライフサイクル | 現在のセッション・プロセスに依存（終了や再起動で停止） | バックグラウンド常駐管理（ターミナルで会話を開いている必要なし） |
| トリガーとコンテキスト | 現在セッションへ高優先度プロンプトを注入し、全コンテキストを保持 | `agentapi new-conversation -- <prompt>` を実行し、毎回記憶のない新規セッションを起動 |
| 権限モード | 現在セッションの対話的承認をそのまま使用 | 無人実行モード。グローバル権限と事前設定のみ継承し、未許可の操作はすべて自動拒否 |
| 典型的な用途 | CI 完了待ち、バックグラウンド子タスク監視、短期ポーリング（`shell sleep` の代替） | 毎日のメール要約、平日朝 9 時の PR 巡回、週次 ToDo 生成 |

### 1. `/schedule`：現在セッション専用の非同期アラーム兼ポーラー

`/schedule` は組み込みの `schedule` ツールに対応しており、セッション内での待機や定期チェック専用に設計されています。ターミナルで `sleep` コマンドを打つ運用を完全に置き換えるためのもので、排他的な 2 つのモードを備えています。

- **ワンショットタイマー（`DurationSeconds`）**：指定秒数のカウントダウンをバックグラウンドで開始し、即座に制御を返します。特に便利なのが `TimerCondition` パラメータとの組み合わせです。デフォルトは `never`（時間満了までそのまま待機）ですが、`any`（何らかのメッセージを受信した時点でタイマーを早期キャンセルして起動）や特定の `sender ID`（指定したサブ Agent またはバックグラウンドタスクから結果が返った瞬間にタイマーを解除し、残り時間を無駄に待たない）を指定できます。
- **5 フィールド Cron 定期トリガー（`CronExpression`）**：`*/5 * * * *` のような標準 Cron 式をサポートします。さらに 3 つの細かい制御オプションがあります。
  - `MaxIterations`：最大トリガー回数を制限し、止め忘れによる無限通知を防ぎます（未指定時は無制限）。
  - `ExactTiming`：デフォルトは `false` で、正時の負荷集中を避けるためシステムがランダムなジッターを自動付与します。厳密に時計の時刻どおり発火させる必要がある場合のみ `true` を指定します。
  - `IsDaemon`：Cron モード専用です。デフォルトでは現在のメインタスク完了と同時に自動停止しますが、`true` にすると独立した常駐監視タスクとして継続実行されます。

実行中の `/schedule` タスクはすべて `manage_task` ツールで管理します。`list` で一覧を確認し、不要になったら `kill` でいつでも停止できます。

### 2. `/automation`：ターミナルから独立した永続バックグラウンド定期タスク

日をまたぐ処理、再起動をまたぐ処理、あるいは無人環境で動かす必要があるタスクには必ず `/automation` を使用します。実行すると `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json` に宣言的な設定ファイルが書き出され、スケジューリングの責務が Antigravity のバックグラウンド Sidecar マネージャーへ委譲されます。

Cron の指定時刻になると、バックグラウンドマネージャーは定義済みの引数で `agentapi new-conversation -- <prompt>` を呼び出し、クリーンな独立セッションを毎回立ち上げて処理を実行します。

### 3. 広義の Sidecars 体系：定期スケジューリングだけではない

Antigravity において、定期自動化は Sidecars アーキテクチャの一形態に過ぎません。ローカルの `~/.gemini/config/` ディレクトリを開くと `sidecars/` があらかじめ作成されており、このディレクトリでは次の 3 種類のコンパニオンサービスを管理できます。

1. **組み込み定期スケジューラ（`"builtin": "schedule"`）**：`/automation` のガイドに沿って作成され、`"restart_policy": "always"` を固定で組み合わせます。
2. **カスタムバックグラウンドコマンド（`"command"` Sidecar）**：独自の常駐デーモンスクリプトやワンショットのバックグラウンドツールを実行します。常駐デーモンには同様に `"restart_policy": "always"` を、単発タスクには `"on-failure"` または `"never"` を設定します。
3. **UI サイドバーおよびプラグインのコンパニオンサービス**：第 09 回でプラグイン検証を取り上げた際、`agy plugin validate` の集計出力に `sidecars` のカウントが含まれていたのを思い出してください。プラグインは自身のローカルプロキシや付随サービスを同梱し、プラグインの起動・停止と連動させることができます。

{% note info %}
公式組み込みの `automation` Skill には明確な境界が定められています。`/automation` が担うのは Cron による定期自動化の作成のみであり、汎用の `"command"` デーモンや UI サイドバー用 Sidecar の生成、あるいはセッション内の短期タイマーの代替として使ってはいけません。
{% endnote %}

---

## 2. `sidecar.json` の仕様と厳守すべき 5 つの必須ルール

ローカル環境で `~/.gemini/config/sidecars/` を確認するとディレクトリ自体はデフォルトで用意されています。各自動化タスクは `kebab-case` で命名した独立サブディレクトリ（例：`daily-pr-check`）を 1 つ持ち、その中に `sidecar.json` を配置します。

```text
~/.gemini/config/sidecars/
└── daily-pr-check/
    └── sidecar.json
```

![sidecar.json の標準構造、CRON_TZ タイムゾーン指定、最小権限 access_grants 早見表](/img/antigravity/11-sidecar-json-demo.webp)

そのまま参考にできる標準テンプレートは次のとおりです。

```json
{
  "builtin": "schedule",
  "args": [
    "CRON_TZ=Asia/Shanghai 0 9 * * 1-5",
    "agentapi",
    "new-conversation",
    "--",
    "Check open pull requests in /home/user/work/app using gh CLI. List any PR with failing CI checks or unresolved review comments, and save a Markdown digest to /home/user/digests/pr-daily.md."
  ],
  "restart_policy": "always",
  "display_name": "Daily PR Status Check",
  "description": "Every weekday at 9:00 AM (Asia/Shanghai), checks open pull requests and writes a summary of failing checks or review comments.",
  "agent_permissions": {
    "workspace_uris": [
      "file:///home/user/work/app"
    ],
    "access_grants": [
      "command(gh pr list)",
      "command(gh pr view)",
      "write_file(/home/user/digests)"
    ]
  }
}
```

このファイルを記述する際、次の 5 つの必須ルールを 1 つでも破ると、エラーが出ないまま動かなくなったり意図しない挙動になったりします。

1. **トップレベルおよびネストされたフィールド名はすべて `snake_case` で統一する**
   `restart_policy`、`display_name`、`agent_permissions`、`access_grants`、`workspace_uris` などが該当します。第 09 回で `plugin.json` を書いた直後だと、つい `displayName` のように camelCase で書いてしまいがちですが、フィールドが一致せず認識されません。
2. **先頭引数 `args[0]` には `CRON_TZ` 付きの完全な 5 フィールド Cron 文字列を指定する**
   `"builtin": "schedule"` の場合、`args[0]` は必ずスケジュール式であり、省略したり実行コマンドを 0 番目に詰めてはいけません。タイムゾーンは標準 IANA 名（例：`CRON_TZ=Asia/Shanghai`、`CRON_TZ=America/New_York`）を使い、`PST` や `CST` などの略称や `+08:00` のようなオフセット表記は禁止です。なお、カスタム Cron 式にすでに `CRON_TZ=` や `TZ=` プレフィックスが含まれている場合はそのまま維持し、二重に付与しないでください。
3. **プロンプトの直前に `--` 区切りを入れ、ローカルスクリプトは永続的な絶対パスで書く**
   `args` 配列の `"agentapi"`、`"new-conversation"`、`"--"`、`"<prompt>"` において、`"--"` はコマンドラインフラグとプロンプト本文を明確に分離する役割を持ちます。これにより、プロンプト先頭にハイフンが含まれてもフラグと誤解釈されるのを防ぎます。また、ローカルスクリプトを呼び出す場合は長期的に維持されるディレクトリの絶対パスを明記し、`sidecar.json` やスクリプト、あるいは `~/.gemini/config/` 配下のシンボリックリンクが `/tmp` や削除されやすい一時ワークスペースを指さないようにしてください。
4. **再起動ポリシー `restart_policy` は小文字リテラルのみ使用する**
   `"builtin": "schedule"` や常駐デーモンでは `"always"` を指定します。`"on-failure"` と `"never"` は単発実行の `"command"` Sidecar 専用です。Proto 列挙子名の `"SIDECAR_RESTART_POLICY_ALWAYS"` や、Docker の習慣で `"unless-stopped"` と書かないよう注意してください。
5. **プロンプトは 100% 自己完結させる**
   トリガーごとに立ち上がるのは真っさらな新規セッションであり、前回実行時のコンテキストは一切引き継がれません。データソース、使用するツール、抽出条件、出力フォーマット、保存先パスをすべてプロンプト内に完結して記述する必要があります。

{% note warning %}
設定ファイル間の命名規約の違いに特に注意してください。`plugin.json` の表示名フィールドは `displayName`（camelCase）ですが、`sidecar.json` では全フィールドが `snake_case` 強制のため `display_name` になります。手作業で新規作成したりスニペットを流用したりする際に最もミスが起きやすいポイントです。
{% endnote %}

---

## 3. 無人実行最大の落とし穴：`agent_permissions` の事前許可と「テスト実行してから有効化」

初めて `sidecar.json` を書き上げてダッシュボードでスイッチをオンにし、翌朝の日報を楽しみにしていたのに、新規セッションの履歴を開くとツール呼び出しがことごとく権限エラーで拒否されていた——というのは非常によくあるケースです。

原因は Cron ではなく、無人実行時の権限モデルにあります。バックグラウンドの定期タスクが動くとき、画面の前で「実行を許可」をクリックする人間はいません。そのため実行対象のプロジェクトは**グローバル権限と事前設定のみを継承し、それ以外の事前許可されていないコマンド実行・ファイル読み書き・ネットワークアクセス・MCP 呼び出しはすべて自動拒否（auto-denied）されます**。

この問題を防ぐため、公式の `/automation` 標準作成フローは全 5 ステップで構成されており、「有効化前にテスト実行で実際の依存関係を洗い出す」工程が組み込まれています。

{% mermaid %}
flowchart TD
    T1["Turn 1-2: 頻度・実行時刻と IANA タイムゾーンを確定"] --> T3["Turn 3: 完全に自己完結したタスク Prompt を作成"]
    T3 --> T4["Turn 4: sidecars/sidecar-id/sidecar.json を生成"]
    T4 --> SAFE{"セキュリティ境界: Agent による自動有効化は厳禁"}
    SAFE -->|"display_name と sidecar://dashboard を提示"| T5["Turn 5: 現在セッションで Test Run を 1 回実行"]
    T5 --> CHECK["コマンド / ファイル読み書き / URL / MCP の実動作を確認"]
    CHECK --> GRANT["実測した最小限の依存権限を agent_permissions へ追記"]
    GRANT --> ENABLE["ユーザーが Automations Dashboard で確認し手動有効化"]
    ENABLE --> CRON["指定時刻に CRON_TZ 基準で agentapi new-conversation を起動"]
    CRON --> RUN["無人実行: ホワイトリストのみ許可、それ以外は自動拒否"]
{% endmermaid %}

この 5 ステップどおりに進めるのが最も安全かつ確実です。

1. **Turn 1 · 頻度の確定**：`Hourly`、`Daily`、`Weekly`、または `Custom cron schedule` を選びます。
2. **Turn 2 · 時刻とタイムゾーンの確定**：具体的な時刻や曜日を決めます。タイムゾーンを指定しなかった場合、Agent はホストマシンのタイムゾーンを検出して標準 IANA 名へマッピングします。
3. **Turn 3 · 自己完結プロンプトの磨き込み**：参照データソース、判定条件、出力形式を漏れなく具体的に言語化します。
4. **Turn 4 · 設定の書き出し（ただし自動有効化はしない）**：`~/.gemini/config/sidecars/<sidecar-id>/sidecar.json` を生成します。ここには厳格なセキュリティ境界があり、**Agent はいかなる自動化タスクも自律的に有効化してはなりません**。`user_config.json` を書き換えて `"enabled": true` を入れたり、コマンドや RPC でこっそり Sidecar を起動したりすることは禁止されています。Agent が行うのは正確な `display_name` と操作リンク `[Open Automations Dashboard](sidecar://dashboard)` を提示することだけで、最終的な有効化はユーザーが内容を確認したうえで手動で行います。
5. **Turn 5 · 即座に Test Run を 1 回実施**：現在の対話セッション上で、そのプロンプトを実際に 1 回通して実行します。これには 3 つの明確なメリットがあります。CLI ツールの不足やログインセッション切れをその場で発見できること、実際に呼ばれたコマンド・ディレクトリ・ドメイン・MCP を過不足なく `agent_permissions` へ反映できること、そしてテスト実行中に判明したより安定した CLI オプションや Skill パスを `args` 内のプロンプトへフィードバックできることです。

### `agent_permissions` のきめ細かな許可構文早見表

Test Run が終わったら、実際に必要だった権限だけを以下の最小粒度構文で `agent_permissions` に記述します。

| フィールド / 許可構文 | 妥当な最小記述例 | 適用範囲と記述ルール |
| :--- | :--- | :--- |
| `workspace_uris` | `["file:///home/user/work/app"]` | 永続的なワークスペースディレクトリに対する読み書き権限を付与（`file://` 絶対 URI 形式） |
| `command(<prefix>)` | `command(gh pr list)` | 存在を確認済みの具体的なバイナリとサブコマンドプレフィックスのみ許可（ツール全体を無制限に開けない） |
| `read_file(<path>)` / `write_file(<path>)` | `read_file(/home/user/notes)` | 実際に読み書きする絶対ディレクトリまたはファイルを指定。書き込み権限は出力先ディレクトリだけに限定 |
| `mcp(<server>/<tool>)` | `mcp(github/list_issues)` | 現在の環境に実在する MCP サーバーと具体的なツール名のみ指定 |
| `read_url(<domain>)` / `execute_url(<domain>)` | `read_url(github.com)` | 対象ドメイン単位で読み取り専用取得または実行系リクエストを許可 |

{% note danger %}
`agent_permissions` を設定するうえで絶対に越えてはならないレッドラインが 2 つあります。1 つ目は広範なワイルドカードの使用禁止です。`command(*)`、`read_file(*)`、`read_file(/)`、`write_file(*)`、`write_file(/)`、`mcp(*)`、`read_url(*)`、さらには存在しない `allow(*)` ラッパー構文などは一切使ってはいけません。2 つ目は、ローカル環境に未インストール・未設定の MCP サーバーやコマンドプレフィックスを想像で書かないことです。必ず実測で動作確認できたツールだけを記載してください。
{% endnote %}

---

## 4. 2 つの実践シナリオによる設定比較

ここまでの仕様を日々の業務で頻出する 2 つのシナリオに落とし込み、`/schedule` と `sidecar.json` それぞれの自然な使い分けを確認しましょう。

### シナリオ A：CI ビルドやバックグラウンド子タスクの完了を待つ（`/schedule` を使用）

現在のセッションでブランチをプッシュして GitHub Actions を回した直後、あるいはサブ Agent に全量リグレッションテストを投げた直後を想定します。このとき、モデルにターミナルで `sleep 180` を実行させてはいけません。

**パターン 1：イベント駆動 + カウントダウンによるフォールバック**
`schedule` ツールに 180 秒のワンショットタイマーを設定し、`TimerCondition` に対象のバックグラウンドタスクまたはサブ Agent の送信元 ID（あるいは `any`）を指定します。

```json
{
  "DurationSeconds": 180,
  "TimerCondition": "<background-task-or-subagent-id>",
  "Prompt": "バックエンドのリグレッションタスクが 3 分以上返答していません。最新ログを確認し、詰まっている箇所を報告してください。"
}
```

もしタスクが 45 秒で完了すれば、完了メッセージが届いた瞬間に 180 秒タイマーは早期キャンセルされ、即座に Agent が再開します。本当に詰まってタイムアウトした場合だけ、180 秒目のアラートが発火する仕組みです。

**パターン 2：回数上限付きの外部ビルド状態ポーリング**
外部 CI の完了を待つ場合など、内部タスクメッセージでタイマーをキャンセルできないときは、回数上限付きの Cron ポーリングに切り替えます。

```json
{
  "CronExpression": "*/5 * * * *",
  "MaxIterations": 6,
  "ExactTiming": false,
  "IsDaemon": false,
  "Prompt": "現在のブランチの最新 GitHub Actions 状態を確認してください。成功または失敗していれば結果を報告し manage_task でこのポーリングを解除し、実行中なら次回チェックまで待機してください。"
}
```

最大 6 回（30 分）で自動終了し、デフォルトのジッターによって正時集中も回避されます。途中で結果が確定すれば、`manage_task` で即座に `kill` して終了できます。

### シナリオ B：平日朝 9 時に PR とブログのリンク切れを自動巡回し日報を出力する（`sidecar.json` を使用）

毎日決まった時刻に、ターミナルを閉じていても動かしたい定期巡回タスクは、`~/.gemini/config/sidecars/weekday-pr-blog-digest/sidecar.json` に配置します。

```json
{
  "builtin": "schedule",
  "args": [
    "CRON_TZ=Asia/Shanghai 0 9 * * 1-5",
    "agentapi",
    "new-conversation",
    "--",
    "Run two morning checks: (1) Use gh CLI in /home/user/work/app to list open pull requests with failing CI checks or pending review comments; (2) Check recent Markdown posts under /home/user/hippo/blog/hippo0913.github.io/source/_posts for broken external links or missing cover paths. Write a concise Chinese Markdown report named YYYY-MM-DD-morning-digest.md to /home/user/digests/."
  ],
  "restart_policy": "always",
  "display_name": "Weekday PR & Blog Morning Digest",
  "description": "Every weekday at 9:00 AM (Asia/Shanghai), inspects failing PRs and recent blog post links, then writes a daily Markdown report.",
  "agent_permissions": {
    "workspace_uris": [
      "file:///home/user/work/app"
    ],
    "access_grants": [
      "command(gh pr list)",
      "command(gh pr view)",
      "read_file(/home/user/hippo/blog/hippo0913.github.io/source/_posts)",
      "write_file(/home/user/digests)",
      "read_url(github.com)"
    ]
  }
}
```

ファイルを書き出したら、まず現在セッションで Test Run を 1 回実行します。`gh auth status` が有効か、`/home/user/digests` へ書き込めるか、想定外のサブコマンドが呼ばれていないかを確認します（たとえば `gh pr checks` も必要だと分かったら、その場で `command(gh pr checks)` を 1 行追加します）。検証に通ったら `[Open Automations Dashboard](sidecar://dashboard)` を開き、`Weekday PR & Blog Morning Digest` のスイッチを手動でオンにして完了です。

---

## 5. 実運用で特に踏みやすい 5 つの落とし穴

1. **権限ホワイトリストの登録漏れで、昼間は動くのに深夜は全滅する**
   日中にターミナルを見ながらテストしていると、権限確認プロンプトが出るたびに無意識に「許可」をクリックしてしまい、正常に動いたと錯覚しがちです。しかし深夜の無人実行で新規セッションが立ち上がると、確認ダイアログも承認する人もいないため、`agent_permissions.access_grants` に書き漏らしたコマンドやディレクトリ書き込みはすべて auto-deny されます。`/automation` を作成したら、有効化前に必ず Turn 5 の Test Run を実施する習慣をつけましょう。
2. **`CRON_TZ` プレフィックスを付け忘れ、朝 9 時の日報が夕方 5 時に届く**
   Cron 式にタイムゾーンプレフィックスを省略すると UTC 基準にフォールバックしやすく、UTC+8 圏ではそのまま 8 時間（日本時間 UTC+9 なら 9 時間）ずれてしまいます。また、`CRON_TZ=+08:00` や `CRON_TZ=CST` と書いてしまうミスも頻発します。必ず `CRON_TZ=Asia/Shanghai` や `CRON_TZ=Asia/Tokyo` のような標準 IANA タイムゾーン名で統一してください。
3. **スクリプトやシンボリックリンクが一時ディレクトリを指しており、数日後に静かに壊れる**
   手軽さから検証スクリプトを `/tmp` や一時的に clone した feature ワークスペースに置いたり、`~/.gemini/config/` 配下に短期ワークスペースへのシンボリックリンクを張ったりするケースです。数日後に一時ディレクトリが掃除された瞬間、次回の Sidecar トリガーでファイルが見つからず即失敗します。
4. **プロンプトが日をまたいだ記憶を暗黙に前提としており、毎回新規セッションである点を見落とす**
   プロンプトに「昨日のリストを引き継いで、今日新しく増えた異常だけ報告して」と書いておきながら、昨日のレポートの保存ディレクトリやファイル命名規則を明示していないパターンです。新規起動された `agentapi new-conversation` には前日のコンテキストが一切ないため、過去データと比較したい場合は履歴ファイルの絶対パスと読み込み手順をプロンプトに明記する必要があります。
5. **シェルで `sleep` のポーリングを回し、ターミナルを塞いだうえにタイムアウトを消費する**
   セッション内で長時間タスクを待つ際、Agent に `run_command` で `sleep 60` を実行させるのは厳禁です。コマンド実行チャネルを占有してタイムアウト上限に当たりやすくなるうえ、子タスクが早めに終わったときの即時再開の恩恵も失われます。待機と監視は迷わず `/schedule`（`TimerCondition` または `CronExpression`）へ任せ、完了後は `manage_task` で速やかに停止してください。

---

## シリーズナビゲーション

- 目次：[Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)
- 前の記事：[マルチ Agent オーケストレーション：Subagents、`/swarm` と Python Workflows](/ja/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)
- 次の記事：[Antigravity 2.0 デスクトップ版と Remote Control リモート制御](/ja/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)
