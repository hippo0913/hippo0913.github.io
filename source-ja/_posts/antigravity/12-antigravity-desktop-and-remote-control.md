---
title: "Antigravity 2.0とagyリモート制御実践"
date: 2026-11-28 19:30:00
updated: 2026-11-28 19:30:00
tags:
  - Antigravity
  - Gemini
  - MCP とツール連携
categories:
  - Antigravity 実践
series: antigravity
series_index: 12
description: "Google Antigravity 2.0デスクトップ版とagy remote-control実践：プロジェクト権限上書き、VPN不要の遠隔操作、Linux systemdエラー対処。"
cover: /img/antigravity/12-desktop-remote-cover.webp
---

**Antigravity 2.0 デスクトップ版**は `agy` CLI と `~/.gemini/config/` 設定を共有するマルチプロジェクト向け GUI ワークベンチであり、**Remote Control** は Google の暗号化アウトバウンドトンネルを介して、スマートフォンや外出先ブラウザからローカルで稼働中の Agent セッションを VPN・ポート開放なしで直接引き継ぎ・承認できる仕組みです。

ターミナルで `agy` CLI を操作することに慣れていても、Agent を日々のマルチリポジトリ開発へ本格導入すると、純粋なターミナルだけでは扱いにくい 2 つの場面にすぐ突き当たります。

- **3〜4 個のリポジトリで長時間タスクを同時並行で監視したい**：プロジェクト A で単体テストの修正を走らせつつ、プロジェクト B でリファクタリング調査を進め、さらにプロジェクト C の定期巡回レポートを待つ状況です。tmux ペインを大量に並べて行ったり来たりしながら diff を確認し、承認をクリックするのはかなりの負担になります。
- **席を離れている間も、ローカルマシン上でタスクが動き続けている**：下に降りてコーヒーを買いに行ったとき、電車で通勤しているとき、あるいは帰宅後にオフィスの PC で走らせたマイグレーションスクリプトが承認待ちで止まっていると思い出したとき、「実行を許可」を 1 回押すためだけに VPN をつないでリモートデスクトップを開くのはあまりに大げさです。

本記事では、公式の Antigravity 2.0 ドキュメントとローカル Linux 環境の `agy v1.5.19` における実測記録を突き合わせながら、デスクトップ版の画面構成、5 項目のプロジェクト単位権限上書き、`agy remote-control start/status/stop` の運用、さらに `systemd` D-Bus エラーの切り分けまで一気通貫で解説します（インストール、`/fork`、ブラウザ拡張などのよくあるトラブルは [Antigravity FAQ：導入・/fork・拡張](/ja/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/) を参照してください）。

<!-- more -->

![Antigravity 2.0 デスクトップ版のモジュール配置、プロジェクト単位の上書き設定、Remote Control のリモート経路](/img/antigravity/12-desktop-remote-map.webp)

---

## 1. `agy` CLI があるのに、なぜ Antigravity 2.0 デスクトップ版も必要なのか

Antigravity 2.0 は IDE から独立した Electron ベースのデスクトップアプリケーションです。その位置づけは単なる「CLI に GUI の皮をかぶせたもの」ではなく、**マルチプロジェクトのセッションオーケストレーション、ビジュアルな権限承認、定期タスクのスケジューリング、カスタム拡張機能の管理、MCP Apps のサイドビュー、マルチモーダル入力**を 1 つのワークベンチへ統合する点にあります。

`agy` CLI と二者択一の関係にあるわけではなく、同一の設定基盤の上に載った 2 つのフロントエンド形態です。

- **カスタマイズ設定を完全共有**：どちらも `~/.gemini/config/` 配下の `AGENTS.md`、Rules、Skills、Plugins、MCP Server、Sidecars を共通で読み込みます。CLI 側で整えたルールやツールは、デスクトップ版を開いた瞬間にそのまま有効になります。
- **成果物とセッション履歴ディレクトリは独立**：永続化パスのプレフィックスは分かれており、`agy` CLI のランタイムディレクトリは `~/.gemini/antigravity-cli/`、デスクトップ版は `~/.gemini/antigravity/` を使用するため、互いの状態を踏み荒らすことはありません。

実際に運用してみると、以下の表のように役割分担するのが最も快適です。

| 利用シーン | `agy` CLI を優先 | Antigravity 2.0 デスクトップ版を優先 | 主な理由 |
| :--- | :--- | :--- | :--- |
| 単一リポジトリでの高頻度コーディング・小規模修正 | 推奨 | 利用可 | ターミナルから切り替えずに `git` / `pytest` / パイプラインと即連携できる |
| ヘッドレス Linux サーバー / SSH リモート開発 | 必須 | 非適用 | サーバーに GUI がなく、CLI と常駐デーモンが前提となる |
| マルチプロジェクト並列セッションと集中承認 | やや煩雑 | 推奨 | 左側の Projects 一覧からワンクリック切替、通知により承認漏れを防げる |
| スクリーンショット貼り付け、UI / MCP Apps ビューの確認 | 不便 | 推奨 | 画像・ファイルのドラッグ＆ドロップや貼り付けに対応し、右側の補助パネルでリアルタイム描画できる |
| Cron 定期タスクと権限ポリシーの管理 | JSON 編集 | 推奨 | Scheduled Tasks、Skills パネル、プロジェクト単位の上書きをすべて視覚的に管理できる |

私自身の運用ルールもかなり固定化されています。現在のリポジトリでコードを書いたり、小さな修正を回したり、シェルパイプを組んだりする作業はすべてターミナルで `agy` を使います。一方で、複数リポジトリを並列で進める場合や、エラー画面のスクリーンショット・デザインカンプをまとめて渡したい場合、長期稼働する定期巡回や Remote Control を組む場合は、迷わずデスクトップ版を開きます。

---

## 2. Antigravity 2.0 の画面構成：左サイドバー + チャットキャンバス + 補助パネル

デスクトップ版の UI は非常に引き算が効いており、従来の IDE のようにツールバーのボタンが何十個も並ぶことはありません。構成は大きく左サイドバー、中央のチャットキャンバス、右側の補助パネルの 3 エリアに分かれています。

### 1. 左サイドバー（Left-hand Sidebar）の 5 大モジュール

左サイドバーはグローバルな入口とアセット管理を担い、固定で 5 つのブロックに分かれています。

| モジュール名 | 主な役割 | 対応する基盤機能 |
| :--- | :--- | :--- |
| New Conversation | ワンクリックで新しい Agent 会話を開始 | 現在選択中のワークスペースとデフォルトモデルをバインド |
| Projects | 複数のローカルリポジトリとワークスペースを管理・切替 | 各プロジェクトが独立したプロジェクト単位の権限上書きを保持 |
| Scheduled Tasks | 定期タスクとワンショットタイマーの作成・監視・手動実行 | Cron 定期タスク、遅延トリガー、Sidecar 自動化と連携 |
| Skills & Customizations | Skills、Rules、Plugins、MCP Server の閲覧と有効/無効切替 | 内蔵の `customization://<dir>` 設定ビューに対応 |
| Settings | グローバル設定、モデル、サンドボックス、承認ポリシー、リモート制御を構成 | グローバルのデフォルトポリシーと単一プロジェクト単位の細かな上書きに対応 |

CLI 単体と比べると、「特定のルールやプラグインが実際に読み込まれているか」を切り分ける際に Skills & Customizations パネルが圧倒的に分かりやすく、毎回ディレクトリを掘って JSON や Markdown を確認する手間が省けます。

### 2. チャットキャンバス（Chat Canvas）の 3 大入力ショートカット

中央のメインキャンバスは会話、計画の確認、実行プロセスの表示を担います。日常的に最もよく使うのは次の 3 つの入力ショートカットです。

- `/` **スラッシュコマンドメニュー**：`/` を入力すると組み込みワークフローとカスタムコマンドの一覧がポップアップ表示され、各コマンドに短い説明が付きます。`/plan`、`/grill-me`、`/boost`、`/schedule` の綴りを丸暗記する必要がなく、選択するだけで対応フローや専用 Subagent をすぐ起動できます。
- `@` **コンテキスト参照**：`@` を入力すると参照メニューが開き、5 種類のコンテキストをピンポイントで添付できます。対象はローカルのファイルやディレクトリ、過去の会話履歴、現在のターミナルセッション出力、特定の Rule ファイル（特に `trigger: manual` の手動ルール）、および特定の MCP Server やツールです。
- **メディアのドラッグ＆ドロップと貼り付け**（Media Uploads）：エラー画面のスクリーンショット、デザインカンプ、ログテキスト、PDF などを入力欄へ直接ドラッグ＆ドロップするか、スクリーンショット直後に `Ctrl+V` で貼り付けるだけで、そのターンのマルチモーダルコンテキストとして即座に添付されます。

### 3. 補助パネル（Side Pane / Aux Pane）

右側の補助パネルは、デスクトップ版と純粋なターミナルとの体験差を決定づけるもう 1 つの領域です。第 8 回の MCP Apps 解説でも触れた `aux_pane` がここに該当し、MCP ツールが描画するインタラクティブフォーム、アーキテクチャプレビュー、図表、Artifact ドキュメント、コードファイルプレビューがすべて右側にドッキング展開されます。

これにより、「左で指示を出してステップを追い、右で描画結果やコードの diff を突き合わせてレビューする」というワークフローが成立します。ターミナル出力と外部ブラウザのタブを何度も行き来する必要はありません。

---

## 3. グローバル設定 vs プロジェクト単位の上書き（Project-Level Override）

デスクトップ版の Settings パネルは、権限と実行パラメータを 2 層に分離しています。**グローバル設定をベースライン（受け皿）とし、プロジェクト単位の設定でリポジトリごとに精密に上書きする**構造です。あるプロジェクトに独自の上書き設定が存在する場合、そのプロジェクト配下で開始されたセッションは常にプロジェクト単位のルールが優先されます。

### 1. グローバル 11 項目の設定一覧

Antigravity 2.0 の公式仕様では、グローバル設定に 11 個の主要スイッチが用意されています。

| グループ | 設定項目 | 主な選択肢と説明 |
| :--- | :--- | :--- |
| モデルと実行 | Model Selection | デフォルトの Gemini モデルを選択（Gemini Flash、Gemini Pro、Gemini Next など） |
| モデルと実行 | Tool Execution Policy | ターミナルコマンドの承認ポリシー。`always-proceed`、`request-review`、`strict`、`proceed-in-sandbox` の 4 段階 |
| 分離と境界 | Terminal Sandbox | Agent のターミナルコマンドを制限付きサンドボックス内で実行するか |
| 分離と境界 | Non-Workspace File Access | 現在のワークスペースルート外のファイル読み書きを許可するか（`allow` / `ask` / `deny`） |
| 分離と境界 | Internet Access Policy | Agent による外部ネットワークリクエストを許可するか（`allow` / `ask` / `deny`） |
| きめ細かなルール | Permission Grants | 特定のファイルパス、コマンド、URL をグローバルに許可または拒否 |
| きめ細かなルール | Command Allowlist / Denylist | 常に許可または常に遮断するターミナルコマンドのホワイトリスト / ブラックリスト |
| きめ細かなルール | Browser Allowlist | ブラウザ自動化ツールがアクセスできるドメイン範囲を制限 |
| 体験とバックグラウンド | Notifications | タスク完了時や承認待ちで停止した際にシステム通知を送信 |
| 体験とバックグラウンド | Appearance | ライト/ダークテーマとチャットキャンバスの表示幅 |
| 体験とバックグラウンド | App Settings | スリープ防止（Keep computer awake）、バックグラウンド実行（Run in background）、自動アップデート確認 |

{% note info %}
**Tool Execution Policy の 4 段階はどう選ぶべきか**：日常のローカル開発で最もバランスが良いのは `proceed-in-sandbox` です。サンドボックス内の通常ファイルの読み書き、ビルド、単体テストは自動承認されて思考を妨げず、外部通信やワークスペース外へのアクセス、高リスクコマンドなどサンドボックス境界を越える操作だけ確認ダイアログが開きます。
{% endnote %}

### 2. プロジェクト単位で上書きできる 5 項目

「個人用の実験リポジトリの権限を緩めたら、うっかり会社の本番リポジトリまで緩んでしまった」という事故を防ぐため、Antigravity 2.0 では各 Project ごとに次の 5 つのセキュリティ中核設定を個別に上書きできます（グローバル設定より優先）。

1. **File Access Policy**：グローバルのワークスペース外ファイルアクセス方針を上書きします。
2. **Internet Access Policy**：グローバルの外部ネットワーク接続方針を上書きします。
3. **Sandbox Mode**：プロジェクトごとにターミナルサンドボックスの有効/無効を個別に切り替えます。
4. **Auto-Execution Policy**：グローバルの Tool Execution Policy の承認段階を上書きします。
5. **Permission Grants**：そのプロジェクトのワークスペース内でのみ有効な専用許可/拒否リストを設定します。

実務に落とし込みやすい階層ポリシーの例を見てみましょう。グローバルのデフォルトを `request-review` + サンドボックス有効にしておき、代表的な 2 種類のリポジトリを次のように上書きします。

| プロジェクト種別 | Sandbox と実行ポリシー | ファイル・通信ポリシー | 追加の Permission Grants |
| :--- | :--- | :--- | :--- |
| 個人実験 / ブログ用リポジトリ | サンドボックス有効、`proceed-in-sandbox` | ワークスペース外 `ask` / 通信 `allow` | `npm run build`、`pytest` など定番コマンドを許可 |
| 会社の基幹・本番リポジトリ | 強制有効、`strict` | ワークスペース外 `deny` / 通信 `deny` | `.env*`、`~/.ssh`、本番デプロイスクリプトの読み取りを明示的に拒否 |

この境界をプロジェクト単位で固めておけば、次章で解説する Remote Control による遠隔承認も安心して運用できます。スマートフォンの小さな画面から承認ボタンを押しても、Agent がワークスペース外の機密ファイルに触れたり、未許可の外部通信を行ったりする心配はありません。

---

## 4. Remote Control リモート制御：離席中でもローカルの Agent を遠隔操作する

「リモートから Coding Agent を操作する」と聞くと、多くの開発者はまずクラウドサンドボックス（リポジトリをリモートコンテナへ push し、依存関係や環境変数を再構築して実行する仕組み）を思い浮かべます。しかし、**Remote Control の仕組みはクラウドサンドボックスとはまったく別物**です。

コードをクラウドへ移して環境を作り直すのではなく、**Google アカウントで認証された暗号化リレートンネル**を介して接続を確立します。スマートフォンや外出先 PC のブラウザから `antigravity.google.com` を開けば、**オフィスの作業 PC や開発サーバー上で稼働中のローカル Antigravity セッションをそのまま閲覧・指示・承認**できます。

接続経路の全体像は次のとおりです。

{% mermaid %}
flowchart LR
    M["スマホ / ブラウザ<br/>antigravity.google.com"] <-->|"OAuth + 暗号化トンネル"| R["Google 暗号化リレー<br/>VPN・ポート開放不要"]
    R <-->|"アウトバウンド常時接続"| H["ホスト実行環境<br/>2.0 App / cli-daemon"]
    H --> F["ローカルコードと Git ブランチ"]
    H --> E["ローカル .env と依存キャッシュ"]
    H --> I["社内サービス / DB"]
    H --> P["127.0.0.1 ローカルポート"]
{% endmermaid %}

実行主体が常に自分のホストマシン上に留まるため、クラウドコンテナでは代替しにくい 3 つの大きな利点が生まれます。

- **環境同期コストがゼロ**：書きかけでまだ `git commit` していない変更、ローカルの `.env` 設定、ビルド済みキャッシュ、社内 DB やプライベートアーティファクトリポジトリへのアクセス権がそのまま現場に揃っています。
- **面倒なネットワーク越え設定が不要**：ホスト側から暗号化アウトバウンドトンネルを張るため、社内 VPN の申請やルーターのポートフォワーディング、Tailscale / Frp の構築がいりません。
- **ローカルデバッグへそのまま戻れる**：Agent が自分のマシン上で `127.0.0.1` のテストサーバーを立ち上げて検証を終えたあと、席に戻って PC を開けば同じ作業現場・同じ会話履歴をそのまま引き継げます。

Remote Control を有効にする経路は 2 つあります。デスクトップ版の GUI スイッチを使う方法と、Linux / サーバーでよく使う `agy` CLI デーモンを使う方法です。

### ルート A：Antigravity 2.0 デスクトップ版からワンクリックで有効化

普段 macOS、Windows、またはデスクトップ環境付きの Linux で Antigravity 2.0 を使っている場合は、次の手順で完了します。

1. 左側の **Settings → Application**（App Settings）を開き、**Remote Control** スイッチをオンにします。
2. 同じ画面で **Prevent Sleep**（Keep computer awake：スリープ防止）と **Run in background**（バックグラウンド実行）を必ず有効にし、フタを閉じたり画面ロックしたりした際にマシンごとスリープして切断されるのを防ぎます。
3. **Notifications** 通知スイッチをオンにし、長時間タスクの完了時やコマンド承認待ちのタイミングで即座に通知を受け取れるようにします。

設定後、スマートフォンや別の PC のブラウザで同じ Google アカウントにログインして `antigravity.google.com` にアクセスすると、インスタンス一覧にこのホストマシンが表示されます。クリックして入れば、そのままメッセージ送信、リアルタイムのストリーミング出力確認、Approve / Deny の承認操作を行えます。

### ルート B：ローカル Linux の `agy v1.5.19` CLI デーモン実測

GUI のない Linux 開発機やリモートクラウドサーバーでは、`agy remote-control` コマンドを使って OS のユーザー空間デーモンを直接登録できます。

![ローカル Linux での agy remote-control デーモンコマンドと systemd トラブルシューティング実測](/img/antigravity/12-remote-daemon-demo.webp)

まず、ローカル環境の `agy v1.5.19` で実測確認した 3 つのサブコマンドとオプションは次のとおりです。

```bash
# サブコマンド一覧を表示
agy remote-control --help
# Available subcommands:
#   start    Register and start the remote-control daemon
#   status   Show the daemon's status
#   stop     Stop the daemon and unregister it

# デーモンを登録して起動（複数マシン環境で判別しやすいよう常に --name 指定を推奨）
agy remote-control start --name office-linux-box

# 現在のログインセッション中のみ有効で、ログアウト時に停止（一時的な端末や短期テスト向け）
agy remote-control start --name temp-dev-box --session

# デーモンの稼働状態とインスタンス名を確認
agy remote-control status

# デーモンを停止して登録解除
agy remote-control stop
```

押さえておきたい実用オプションは 2 点です。

- `--name <instance-name>`：Remote Control の Web UI 上に表示されるこのマシンのインスタンス名を指定します（例：`office-linux-box`、`home-mac`）。省略すると初回起動時にデフォルト名が自動生成されますが、台数が増えると見分けにくくなります。
- **デフォルトの自動起動と一時セッション**：`--session` を付けずに `start` を実行すると、システム起動に追従する常駐サービスとして登録されます。`--session` を付けると現在のログインセッションにのみ紐づき、ログアウトと同時に自動停止します。

#### ローカル Linux のヘッドレス / SSH 環境における実測エラーと切り分け

非ログインシェル、最小構成の SSH セッション、コンテナ、あるいはサンドボックス端末からそのまま `agy remote-control status` を実行すると、Linux 環境では次のような実エラーに遭遇しがちです（ローカル実測の生出力）。

```text
$ agy remote-control status
Daemon status: Failed to connect to bus: $DBUS_SESSION_BUS_ADDRESS and $XDG_RUNTIME_DIR not defined (consider using --machine=<user>@.host --user to connect to bus of other user)
Check logs with: journalctl --user -u antigravity-cli-daemon.service -n 50
Instance name: not assigned yet; the daemon generates one on its first start.
```

このエラー出力自体が内部実装を明確に語っています。Linux における `agy remote-control` の実体は **systemd ユーザーサービス** `antigravity-cli-daemon.service` であり、現在のユーザーの D-Bus セッションバスと `XDG_RUNTIME_DIR` に依存しています。

Linux サーバー上でこのデーモンを安定稼働させるには、以下の 3 ステップで確認・設定すれば解決します。

```bash
# 1. 現在ユーザーの systemd / D-Bus 環境変数を補完（軽量 SSH や su 切り替え後のセッションでよく必要）
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export DBUS_SESSION_BUS_ADDRESS="unix:path=${XDG_RUNTIME_DIR}/bus"

# 2. systemd linger を有効化し、SSH 切断後にユーザーデーモンが自動終了されないようにする
loginctl enable-linger "$USER"

# 3. デーモンを起動して systemd ログを確認
agy remote-control start --name office-linux-box
agy remote-control status
journalctl --user -u antigravity-cli-daemon.service -n 50
```

{% note warning %}
最小構成の Docker コンテナや、`systemd` が動いていない（PID 1 が systemd ではない）WSL1 / 古い環境では、ユーザーレベルの systemd バス自体が存在しないため `antigravity-cli-daemon.service` をホストできません。WSL2 で `systemd=true` を有効にするか、ホスト OS 側で直接起動してください。
{% endnote %}

{% note info %}
**発展的な実践例**：Linux ターミナルで複数ウィンドウを開いて `agy` CLI を運用しつつ、`antigravity-cli-daemon.service` の常駐管理、SSH でのデスクトップ Keyring 再利用、マルチセッションのデスクトップ通知やウィンドウタイトル状態表示まで一括で連携させたい場合は、[エンジニアリング実践 #1：`agyr` ラッパー、ディレクトリ単位のセッション分離と5色ターミナル通知](/ja/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/) を参照してください。
{% endnote %}

---

## 5. バックグラウンド常駐とリモートセッション運用後のローカルディスク整理

デスクトップ版と Remote Control が手になじんでくると、セッションを立ち上げる頻度が目に見えて増えてきます。定期巡回が毎日ログを出力し、外出先からも気軽に新しい調査スレッドを開くようになるため、数週間も経つとローカルディスクに大量の履歴データやツールログが溜まります。

`agy` にはこの用途専用の `conversations` サブコマンドが組み込まれているため、1〜2 週間おきに軽く掃除しておくのがおすすめです。

```bash
# ローカル保存済みセッションを占有サイズ降順で一覧表示（デフォルト上位 20 件、--limit 0 で全件表示）
agy conversations list --sort size --limit 10

# 先に --dry-run で試行：30 日より前で直近 10 件を残して削除した結果をプレビュー
agy conversations clean --older-than 30d --keep-recent 10 --dry-run

# 問題なければ削除を実行（--min-size 50MB のようにサイズ条件での絞り込みも可能）
agy conversations clean --older-than 30d --keep-recent 10 --yes
```

自動化スクリプトや Sidecar を書いている場合は、CLI での削除以外にも、稼働中の Antigravity Language Server がローカルの Connect HTTP+JSON 経由で公開している `ConversationService`（`CreateConversation`、`ListConversations`、アーカイブやスター付与を行う `UpdateConversation` などをサポート）を利用できるため、後続の自動化パイプラインと組み合わせて一括アーカイブすることも容易です。

---

## 6. デスクトップ版とリモート制御で踏みやすい 5 つの落とし穴

実測とよくあるトラブル事例をもとに、特に踏みやすい 5 つの落とし穴をまとめました。運用開始前に一通りチェックしておけば、トラブルの 9 割は未然に防げます。

1. **Prevent Sleep（スリープ防止）を有効にし忘れ、離席した途端に切断される**
   ノート PC ユーザーが最も踏みやすい落とし穴です。Remote Control はホストマシンがオンラインでアウトバウンドトンネルを維持していることが前提になるため、フタを閉じる、画面消灯後にスリープへ入る、あるいは OS の電源管理で自動サスペンドされると、Web 側のインスタンスは即座にオフラインになります。デスクトップ版では必ず Settings → App Settings のスリープ防止とバックグラウンド実行にチェックを入れ、あわせて OS 側のカバー閉鎖時スリープ設定も確認してください。
2. **Linux サーバーで SSH から起動したあとすぐ切断し、ユーザー常駐（linger）を有効にしていない**
   多くの Linux ディストリビューションでは、「そのユーザーのログインセッションがすべて終了した瞬間に `systemd --user` インスタンスを破棄する」動作がデフォルトです。SSH ログインして `agy remote-control start` を叩いたのに `loginctl enable-linger $USER` を実行し忘れると、ターミナルを閉じて数秒後に `antigravity-cli-daemon.service` ごと道連れで停止され、外に出てスマートフォンを開いてもまったく繋がりません。
3. **スマートフォンや外出先ブラウザで別の Google アカウントにログインしている**
   Remote Control のデバイス検出は Google アカウントの認証情報に完全に紐づけられています。会社の PC では業務用アカウントを使っているのに、スマートフォンのブラウザが個人用 Gmail に切り替わったまま `antigravity.google.com` を開くと、インスタンス一覧は必ず空になります。接続できないときは、まずホスト側とリモート Web 右上のログインメールアドレスが完全に一致しているか確認してください。
4. **複数の開発機にインスタンス名を付けず、Web 一覧でどれがどのマシンか分からなくなる**
   会社の Linux デスクトップ、自宅の Mac、検証用サーバーを併用している場合、`--name` を省略して自動生成されたデフォルト名では物理マシンと即座に結びつけにくくなります。`office-linux-dev` や `home-mac-m3` のように「場所-OS-用途」で命名規則を統一し、誤ったマシンへデバッグコマンドを飛ばす事故を防ぎましょう。
5. **離席して遠隔承認する前にプロジェクト単位のポリシーを締め忘れていた**
   スマートフォンの小さな画面では、PC の大画面ほど丁寧にコマンドの diff を確認できず、うっかり許可すべきでない操作を承認してしまうリスクが高まります。正しい運用は、席を離れる前に高リスクなリポジトリの **Project-Level Settings** をあらかじめ厳格化しておくことです。サンドボックスを強制有効にし、ワークスペース外アクセスと外部通信を `deny` に設定し、機密ディレクトリを拒否リストへ登録しておけば、下層のガードレールが確実に効いた状態で安心してスマートフォンから承認できます。

---

## シリーズナビゲーション

- 目次：[Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)
- 前の記事：[Sidecars と定期タスク：`/schedule`、`/automation` と `sidecar.json`](/ja/2026/11/28/antigravity/11-sidecars-schedule-and-automations/)
- 次の記事：[Antigravity IDE、主要エディタ拡張機能とブラウザ自動化](/ja/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
