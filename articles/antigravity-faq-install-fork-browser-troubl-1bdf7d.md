---
title: "Google Antigravity (AGY) 実践 FAQ：導入・/fork・ブラウザ拡張の早見表"
emoji: "✨"
type: "tech"
topics: ["antigravity", "gemini", "productivity", "ai", "cli"]
published: true
---

:::message
この記事は筆者の技術ブログ [Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/?utm_source=zenn&utm_medium=syndication) の日本語版クロスポストです。
:::

![](https://hippo0913.com/img/antigravity/faq-troubleshooting-cover.webp)

**Google Antigravity（略称 AGY）** を「ちょっと試してみる」段階から「毎日の主力コーディング環境」として使い込むまでに、自分自身や周囲のエンジニアがもっともつまずきやすく、検索エンジンで繰り返し調べる疑問は、実は次の 6 つに集中しています。

1. **そもそも AGY とは何か？** CLI、2.0 デスクトップ版、IDE、Python SDK の 4 つのうち、最初にどれを入れるべきか？
2. **インストールと初回ログインの後**、CLI 環境が正しく構成されているか、履歴セッションや権限設定がどこに保存されるのかをどう確認するか？
3. **`/fork` セッション分岐（Fork Chat）はどう使うのか？** `/rewind`、`/compact`、`/swarm` 内の `fork` とは何が違うのか？
4. **IDE 拡張とブラウザ自動化はどう使い分けるのか？** Antigravity IDE の組み込み機能、`agy acp` エディタ連携、`/browser`、Chrome DevTools MCP はそれぞれ何に使うのか？
5. **`agy -p` のシェルスクリプトではなく、いつ Python SDK へ切り替えるべきか？**
6. **すでに Claude Code を使っている場合**、Antigravity との違いはどこにあり、設定はスムーズに移行・併用できるのか？

本記事では長い前置きを省き、**「疑問 → 一言での結論 → そのまま使えるコマンド / 落とし穴対照表」** の構成で実践 FAQ を整理しました。各トピックの末尾には本シリーズの深掘り記事へのリンクを添えているので、手早く確認しつつ、必要に応じて詳細へ進めます。

---

## 1. Google Antigravity (AGY) とは？4 つのエントリポイントはどれから入れるべきか？

**一言での結論**：Google Antigravity は Google が提供する AI-first のエンジニアリング開発プラットフォームであり、`agy` はそのコマンドライン入口です。共通の基盤 Agent、Rules、Skills、Hooks、MCP 設定を、**CLI・2.0 デスクトップ版・IDE・Python SDK** の 4 つのインターフェースでそのまま再利用できます。

初日にどこから手をつけるか迷ったら、4 つすべてを開く必要はありません。普段の主戦場に合わせて 1 つだけ選べば十分です。

| エントリポイント | コアな位置づけ | 向いている人 / 利用シーン | 深掘り記事 |
| :--- | :--- | :--- | :--- |
| **`agy` CLI** | 軽量なターミナル対話 TUI ＋ ヘッドレス `-p` スクリプト実行 | ターミナル / tmux 派で、最速レスポンスや CI・シェルスクリプト連携を重視するエンジニア | [agy CLI インストールと日常ワークフロー](https://hippo0913.com/ja/2026/11/28/antigravity/02-agy-cli-daily-workflow/) |
| **Antigravity 2.0 デスクトップ版** | 独立した Electron アプリ。マルチセッション並列表示 ＋ スケジュール実行 ＋ 補助パネル | 複数 Agent を同時に見守りたい、スマホからの Remote Control 承認や定期タスク管理を行いたい | [Antigravity 2.0 デスクトップ版とリモート制御](https://hippo0913.com/ja/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) |
| **Antigravity IDE** | VS Code ベースの独立した AI-first エディタ | Tab 複数行補完、`Cmd+I` / `Ctrl+I` インライン編集とサイドバー Agent を連動させたい | [Antigravity IDE とブラウザ自動化](https://hippo0913.com/ja/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) |
| **Python SDK** | `google-antigravity` 非同期プログラミングインターフェース | Agent をバックエンドサービス、自動評価パイプライン、独自オーケストレータへ組み込みたい | [Python SDK と移行ガイド](https://hippo0913.com/ja/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) |

全体のディレクトリ構造やサンドボックスの仕組みを先に把握したい場合は、[Google Antigravity (AGY) 入門：4つのエントリポイント、ディレクトリ構造とコアメカニズム](https://hippo0913.com/ja/2026/11/28/antigravity/01-antigravity-overview-and-architecture/) を参照してください。

---

## 2. `agy` のインストール・初回ログインと環境ヘルスチェック早見表

**一言での結論**：`agy` をインストールしたら、まず `agy install` で環境変数とシェル統合を整え、次に `agy models` / `agy usage` で認証とクォータ疎通を確認し、最後に `~/.gemini/antigravity-cli/settings.json` が有効になっているかを点検します。

CLI 導入直後に起こりやすいのは「インストールできない」こと自体ではなく、認証状態・利用可能モデル・過去セッション管理の確認手順が分からない点です。以下の実測コマンド一式を実行すれば、30 秒で環境全体をチェックできます。

```bash
# 1. 環境変数とシェル統合を初期化・修復する
agy install

# 2. 現在のバージョン、利用可能なオプションとサブコマンドを確認する
agy --help

# 3. ログイン状態を確認し、アカウントで利用可能なモデルとクォータを表示する
agy models
agy usage

# 4. インストール済みの MCP Server とプラグインの状態を確認する
agy mcp list
agy plugin list

# 5. ローカルの履歴セッションを確認・整理する（list / compact / clean に対応）
agy conversations list
```

:::message
**設定ファイルはどこにある？覚えるディレクトリは 2 つだけです**：
- **グローバル設定**：`~/.gemini/antigravity-cli/settings.json`（CLI のデフォルト動作、モデル、承認モード）と `~/.gemini/config/`（プロジェクト横断で共有する `AGENTS.md`、Skills、MCP、Plugins）。
- **プロジェクト単位の設定**：`<リポジトリルート>/.agents/`（現在のリポジトリだけに適用する Rules、Skills、Hooks。Git にコミットしてチーム全体で共有するのに適しています）。
:::

毎回セッションに入ってから手動でモードや推論の深さを切り替えるのが手間な場合は、起動コマンドのフラグに固定しておくと便利です。

```bash
# プランモード + 高い推論レベルで起動し、ターミナルサンドボックスを有効化する
agy --mode plan --effort high --sandbox

# 現在のディレクトリで直近のセッションを再開する（-c は --continue と同等）
agy -c

# セッション ID を指定して過去のセッションを復元する（-r は --conversation / --resume と同等）
agy -r <conversation-id>
```

---

## 3. `/fork` セッション分岐（Fork Chat）の使い方と `/rewind`・`/compact` の境界

**一言での結論**：現在のコンテキストを丸ごと残したまま安全に「案 B」を試したいときは **`/fork`**、直近の方向がズレて数ターン前からやり直したいときは **`/rewind`**、方向は合っているがコンテキスト上限が近いときは **`/compact`** を使います。

`antigravity fork chat` を調べる人の多くは、まったく同じ悩みに直面しています。Agent と 20 ターンほどやり取りしてアーキテクチャの前提やエラーログ、制約条件をようやく共有し終えたところで、互いに排他的な 2 つの技術案が出てきた――このまま進めると整ったコンテキストが汚れてしまうし、新規セッションを開き直すと 20 ターン分の背景を貼り直す羽目になる、という状況です。

そのために用意されているのが `/fork`（エイリアス `/branch`）であり、Antigravity では **2 つのレイヤー** で活用できます。

1. **単一セッション内の `/fork`（TUI / デスクトップ版）**：現在のターンからその場で独立した分岐セッションを複製し、これまでの会話履歴と読み込んだファイル情報をすべて引き継ぎます。新しい分岐側でリファクタリング案 B を大胆に試し、案 A より劣るなら `/resume` で元のセッションへ戻るだけで、元の本線は一切汚れません。
2. **マルチ Agent `/swarm` での `fork:"<member>"`**：`/swarm` 協調モードでは、新しく追加した Worker はデフォルトでコールドスタートとなり、コーディネータが先行して行った調査コンテキストを参照しません。`add` 時に `fork:"coordinator"` または `fork:"<既存メンバー名>"` を指定すると、そのメンバーのホットなコンテキストを引き継いだ状態で並列作業へ入れるため、リポジトリ再読込のトークンと時間を大幅に節約できます。

よく使う 3 系統のセッション制御コマンドの使い分けは、次のフローで一目で判断できます。

```mermaid
flowchart TD
    A["長いセッションで分岐点に到達"] --> B{"現在の方向性は合っているか？"}
    B -- "方向は正しいがコンテキスト残量が少ない" --> C["/compact で重要制約を残し<br/>履歴を圧縮してトークン枠を確保"]
    B -- "直近の数ターンがズレたのでやり直したい" --> D["/rewind (/undo)<br/>指定した過去のチェックポイントへ戻す"]
    B -- "本線を保ったまま案 B を試したい" --> E["/fork (/branch)<br/>独立ブランチを複製して並列検証"]
    E --> F{"案 B の検証結果は？"}
    F -- "優れている" --> G["そのまま分岐側で実装・マージ"]
    F -- "不採用" --> H["/resume で元の本線へ戻る（汚染ゼロ）"]
```

| コマンド | エイリアス | 元のセッションを書き換えるか？ | 主な使いどころ |
| :--- | :--- | :--- | :--- |
| `/fork` | `/branch` | **書き換えない**（新規分岐を作成） | リファクタリングの二択検証、SQL・設計案の比較、調査済みホットコンテキストからの別タスク展開 |
| `/rewind` | `/undo` | 書き換える（現在のタイムラインを巻き戻す） | Agent の解釈がズレた、2 ターン連続で不要な diff が出たので分岐前へ戻す |
| `/compact [残したい要点]` | — | 書き換える（古いターンを要約圧縮） | `/context` で上限が近いと分かったとき、重要な制約を維持したまま古い履歴を圧縮する |
| `/resume` | `/switch` | 書き換えない（セッション切替） | 元の本線と `/fork` で作った分岐セッションを行き来する |

:::message alert
**見落としやすい落とし穴**：`/fork` が複製するのは **会話コンテキスト（履歴メッセージと認識状態）** であり、Git の作業ツリー上のファイルではありません。分岐 A でディスク上のファイルを途中まで変更した後に元のセッションへ戻って案 B を試す場合は、`git stash` や `git worktree` を併用するか、`/swarm` で同時編集する Worker に `workspace:"share"` / `workspace:"branch"` を指定して作業コピーを分離してください。
:::

`/swarm`、Subagents、マルチセッションのオーケストレーション詳細は、[マルチ Agent 協調：Subagents・/swarm・Workflow スクリプト](https://hippo0913.com/ja/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/) をご覧ください。

---

## 4. IDE 拡張とブラウザ自動化はどう選ぶ？（Browser Extension / `/browser` / Chrome DevTools MCP）

**一言での結論**：Antigravity エコシステムの「拡張」は 2 系統に分かれます。**エディタ側** は Antigravity IDE または `agy acp` で VS Code / JetBrains / Zed へ接続し、**ブラウザ側** は軽い参照なら組み込みの `/browser` ＋ Browser Allowlist、再現可能な DOM アサーション・スクリーンショット・Lighthouse 検証なら **Chrome DevTools MCP** を使います。

英語・日本語を問わず、`antigravity ide browser`、`antigravity browser extension`、`how to use extensions in antigravity` のように検索すると情報が混ざりやすい領域です。次の 2 本の軸に分けて整理すると迷わなくなります。

### 1. エディタ拡張はどう繋ぐ？（VS Code / JetBrains / Zed を手放したくない場合）

- **Antigravity IDE をそのまま使う**：標準で Tab 補完、`Cmd+I` / `Ctrl+I` のインライン指示、サイドバー Agent を備え、プロジェクト内の `.agents/` 設定を自動で読み込みます。
- **既存のエディタを使い続ける**：**`agy acp`**（Agent Client Protocol の標準 stdio プロトコル）経由で、同じ Antigravity エンジンを VS Code、JetBrains、Zed などの主要エディタに接続できます。すでに整えた `~/.gemini/config/AGENTS.md`、Skills、MCP もそのまま再利用でき、エディタごとに設定を作り直す必要はありません。

### 2. ブラウザ自動化と拡張の選び方

| 方式 | 向いている用途 | 分離とセキュリティ境界 |
| :--- | :--- | :--- |
| **組み込み `/browser` コマンド** | ドキュメントページの一時閲覧、ローカル画面やエラー表示の素早い確認 | Antigravity 2.0 設定の **Browser Allowlist** でアクセス可能ドメインを制限 |
| **Chrome DevTools MCP** | 再現可能なフロントエンド検証：DOM アサーション（`evaluate_script`）、コンソールエラー、ネットワーク 4xx/5xx、Lighthouse / Performance Trace | ログイン状態の残らないクリーンな環境が必要なら `new_page` に `isolatedContext` を指定 |
| **セッションタブグループ拡張（`browser-tab-group`）** | Agent が開いたデバッグ用タブと普段使いの Chrome タブが混ざるのを防ぐ | ローカル軽量拡張で会話タイトルごとに独立した Tab Group へ自動分類し、検証後にまとめて閉じる |

複数の `agy` セッションから同時にブラウザを操作するケースや、遅延読み込み画像の誤検知・タブの競合に悩んだことがある場合は、次の 2 本の実践記事が参考になります。
- [Antigravity IDE、ブラウザ拡張と主要エディタプラグインガイド](https://hippo0913.com/ja/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
- [マルチセッション並列 Chrome 制御で競合させない：タブ帰属分離とデスクトップ入力排他](https://hippo0913.com/ja/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)

---

## 5. ヘッドレス実行 `agy -p` と Python SDK の使い分け（手戻りを防ぐ判断軸）

**一言での結論**：CI パイプライン、単発コードレビュー、Git Hook ゲートにはまず **`agy -p --output-format json`**（依存ゼロ・5 分で導入可能）を優先してください。`google-antigravity` Python SDK へ移行すべきなのは、Python バックエンドサービス内で **長期セッション管理、ストリームイベントの逐次処理、インメモリ独自ツールの動的登録** が必要になったときだけです。

CI や定期実行スクリプトでそのまま使える安定した `agy -p` テンプレートは次のとおりです（無限ハングを防ぐため、`--output-format json` と `--print-timeout` を必ず組み合わせます）。

```bash
# ヘッドレス単発実行：JSON 出力を強制 + 120 秒タイムアウト保護 + スラッシュコマンド展開を無効化
agy -p "git diff 内の潜在的なヌルポインタ参照リスクを検査し、リスク一覧を返してください" \
  --output-format json \
  --print-timeout 120s \
  --disable-slash-commands
```

Python SDK へ切り替える判断基準は、以下のいずれかに当てはまるかどうかです。
1. Agent を FastAPI や定期スケジューラサービスに組み込み、毎回プロセスをコールドスタートさせず会話コンテキストを持続的に再利用したい。
2. `CapabilitiesConfig` の権限境界をコードで厳密に制御しつつ、`thoughts` や `tool_calls` をリアルタイムにストリーム処理したい。
3. Python プロセス内のメモリオブジェクトや DB コネクションプールを直接 Agent ツールとして公開したい（別立ての MCP プロセスを保守したくない）。

非同期ライフサイクルの完全な実装コードと落とし穴の詳細は、[Python SDK 開発と Claude Code からの移行ガイド](https://hippo0913.com/ja/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) にまとめています。

---

## 6. すでに Claude Code に慣れている場合、Google Antigravity (AGY) とはどう対応づくか？

**一言での結論**：両者のエンジニアリング設計思想は非常によく共通しています（いずれも Rules + Skills + Hooks + MCP + Subagents が核）。どちらか一方を捨てて一から作り直す必要はなく、下の概念マッピング表を押さえておけば 10 分ほどで併用・移行できます。

| 機能軸 | Claude Code | Google Antigravity (AGY) | 移行・併用時のポイント |
| :--- | :--- | :--- | :--- |
| **プロジェクト指示ファイル** | `CLAUDE.md` | `AGENTS.md` / `GEMINI.md` / `.agents/rules/` | 共通のアーキテクチャ規約を `AGENTS.md` へ集約すれば両方から読める |
| **段階的ロード機能パック** | `.claude/skills/` | `.agents/skills/` および `~/.gemini/config/skills/` | `SKILL.md` の構造はほぼ同じ。ツール名の差分だけ確認すればよい |
| **ライフサイクルフック** | `.claude/settings.json` (`hooks`) | `hooks.json`（イベントのインターセプトと上書きに対応） | 詳細は [デュアルプロトコル Hooks のエンジニアリング分離実践](https://hippo0913.com/ja/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) を参照 |
| **ヘッドレスバッチ実行** | `claude -p --output-format json` | `agy -p --output-format json` | どちらも `stream-json` と `--json-schema` の構造化出力に対応 |
| **マルチ Agent オーケストレーション** | Subagents / Agent Teams | Subagents + `/swarm` + `run_workflow`（Python 制御） | 大規模な並列ファンアウト処理は `run_workflow` のコード制御が安定 |
| **定期実行とリモート制御** | Scheduled Tasks / Remote Control | 2.0 Scheduled Tasks + `agy remote-control` | Linux 環境では `systemd` ユーザーサービスとして常駐運用可能 |

両ツールの選定基準やクォータ分担、単一リポジトリでの `AGENTS.md` + `CLAUDE.md` 競合ゼロ共存を詳しく知りたい場合は、[Google Antigravity (AGY) vs Claude Code 実践選定とデュアルツール併用ガイド](https://hippo0913.com/ja/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) と [単一規約で両ツールを駆動：AGENTS.md・Skills・MCP 共通化アーキテクチャ](https://hippo0913.com/ja/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) をあわせてご覧ください。Claude Code 側の頻出エラーを素早く確認したい場合は対になる [Claude Code 頻出トラブル FAQ](https://hippo0913.com/ja/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/) を、体系的に学びたい場合は当ブログの [Claude Code 完全ガイドシリーズ（全 32 本）](https://hippo0913.com/ja/2026/03/12/ai-tools/claude-code-series-index/) と [Google Antigravity 実践シリーズ（全 15 本）](https://hippo0913.com/ja/2026/11/28/antigravity/antigravity-series-index/) も参照できます。

---

## 7. トラブルシューティング自己点検チェックリスト（問題が起きたらまずこの 4 ステップ）

Agent が急にルールに従わなくなった、MCP に接続できない、権限ダイアログの挙動がおかしいといったときは、次の 4 ステップを順に確認すれば 9 割の原因を特定できます。

1. **コンテキストと読み込み状態を確認する**：TUI 上で `/context` を実行し、ルールが本当に読み込まれているか、トークン使用量が上限に近づいていないかを確認します（逼迫していれば要点を残して `/compact` または `/fork`）。
2. **権限とサンドボックスによるブロックを点検する**：ターミナルサンドボックスによって外部ネットワークやディレクトリ外への書き込みが遮断されていないかを確認します。最初から `--dangerously-skip-permissions` を有効にするのではなく、本当に許可が必要な単一コマンドだけを承認するのが安全です。
3. **プラグインと MCP の健全性を確認する**：ターミナルで `agy mcp list` と `agy plugin list` を実行し、対象サーバーが無効化されていたり起動エラーを起こしたりしていないかを確認します。
4. **バージョンと変更履歴を確認する**：新しいコマンドや挙動の変化に遭遇したら、まず `agy changelog` で直近の変更点を確認し、必要に応じて `agy update` で最新の安定版へ更新します。

この FAQ は `agy` のバージョンアップに合わせて継続的に更新していきます。これから Antigravity を本格導入する場合は、[Google Antigravity (AGY) 入門からエンジニアリング実践まで 全 15 本インデックス](https://hippo0913.com/ja/2026/11/28/antigravity/antigravity-series-index/) から必要なトピックを順に辿るのがおすすめです。

---

元記事：[Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/?utm_source=zenn&utm_medium=syndication)（7 言語アーカイブ：[hippo0913.com/ja/](https://hippo0913.com/ja/?utm_source=zenn&utm_medium=syndication)）
<!-- zenn-retry: 2026-12-17T02:43:26.049Z -->
