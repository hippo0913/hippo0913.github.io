---
title: "Google Antigravity(AGY)とは？入門"
date: 2026-11-28 16:10:00
updated: 2026-11-28 16:15:00
tags:
  - Antigravity
  - Gemini
  - ワークフローと入門
categories:
  - Antigravity 実践
series: antigravity
series_index: 1
description: "Google Antigravity(AGY)はGoogleのAIコーディングAgent。CLI/2.0/IDE/SDKの選び方、.agents構成、Claude Code対照を解説。"
cover: /img/antigravity/01-overview-cover.webp
---

**Google Antigravity（略称 AGY）** は、Google が提供するマルチフォームの AI コーディング Agent スイートです。`agy` CLI、Antigravity 2.0 デスクトップ版、Antigravity IDE、Python SDK の 4 つのエントリポイントを備え、基盤層では共通のツール呼び出し、サンドボックス権限、`.agents/` 拡張システムを共有しています。

AGY を使い始めたばかりの頃、もっとも戸惑いやすいのは「どう会話するか」ではなく、たいてい次の 4 点です。

1. 公式から一気に 4 つのプロダクト（CLI、2.0 デスクトップ版、IDE、Python SDK）が提供されているが、普段はどれを開けばよいのか？
2. 設定ファイルが `.agents/`、`~/.gemini/config/`、`~/.gemini/antigravity-cli/` のあちこちに分かれているのはなぜか？
3. Rules、Skills、Hooks、MCP、Plugins と概念が多いが、初日にまず設定すべきものはどれか？
4. コマンドを実行すると頻繁に Sandbox（サンドボックス）や承認ルールが出てくるが、結局何をブロックし、何を自動許可しているのか？

本記事では、この 4 つの疑問を一度に整理します。概念を並べ立てるのではなく、実務で使える構造、取捨選択の基準、実測コマンドに絞って解説します。

<!-- more -->

---

## 1. 4つのエントリポイント、共通の実行基盤

Antigravity の扱いやすい点は、4 つのプロダクト形態のすべてが同一の Agent 実行カーネル（ツール呼び出し、コンテキスト管理、サンドボックス実行、拡張機能の読み込みを担当）を共有しており、設定も共通で使えることです。まずは全体のレイヤー構成を見てみましょう。

![Google Antigravity (AGY) の4層アーキテクチャ全体像](/img/antigravity/01-ecosystem-architecture.webp)

日々の業務で 4 つのエントリポイントをどう選ぶかについては、役割分担がはっきりしています。

| エントリポイント | 役割 | 使う場面 |
| :--- | :--- | :--- |
| **`agy` CLI** | ターミナル上の主力コマンドラインツール。対話 TUI と `-p` 非対話モードに対応 | **日常のコーディング、SSH でのサーバー作業、CI スクリプト作成**。起動が最速で、本連載でもここを軸にします |
| **Antigravity 2.0** | 独立した Electron デスクトップアプリ。マルチプロジェクト切替、定期タスク、右側の補助パネルを搭載 | **複数リポジトリを同時に監視したいとき**、またはバックグラウンドの Subagents、Artifacts、ターミナル一覧を確認したいとき |
| **Antigravity IDE** | VS Code ベースの AI-First エディタ | 書きながら **Tab 補完**（複数行の diff 予測を含む）や **`Cmd+I` による選択範囲の部分修正**を使いたいとき |
| **Python SDK** | `pip install google-antigravity` で導入し、コードから非同期 Agent を起動 | コードレビューの一括実行、自動評価、またはプログラム内で `thoughts` / `tool_calls` をフックしたいとき |

**おすすめの始め方**：初日から 4 つすべてを入れて覚えようとする必要はありません。普段ターミナルや Vim / VS Code を使っているなら、まずは `agy` CLI だけ導入して動かしてみれば十分です。あとから複数プロジェクトを並列で扱いたくなったら Antigravity 2.0 を開けばよく、プロジェクト内の `.agents/` とグローバルの `~/.gemini/config/` は両方で自動共有されるため、設定をやり直す手間はありません。

---

## 2. 失敗しない使い方：まず `/plan` で計画してからコードを変更する

ターミナル Agent でコードを書くとき、もっとも多い失敗パターンは「大きな要件をひとこと投げた結果、いきなり十数ファイルを書き換えられ、最初の前提からズレていて `git reset` でやり直す羽目になる」というケースです。

Antigravity は複雑なタスクを **探索 → 計画 → 実行 → 検証** の 4 ステップに分解します。その中核となるのが組み込みの `/plan` モードと **Artifacts（計画書 `implementation_plan.md` や検証レポート `walkthrough.md` といった中間成果物ドキュメント）** です。

{% mermaid %}
flowchart TD
    U["1. 要件を伝える"] --> E["2. 探索：まずコードと設定を読み、ファイルは直接編集しない"]
    E --> P["3. /plan で計画：Implementation Plan ドキュメントを出力"]
    P --> R{"4. 人が計画をレビュー"}
    R -- "方向が違う / 制約を追加" --> P
    R -- "問題なければ承認" --> X["5. 実行：コード編集 + サンドボックス内でコマンド実行"]
    X --> V{"6. ローカル検証：単体テスト / ビルド / 画面確認"}
    V -- "エラーあり、修正を続行" --> X
    V -- "検証通過" --> W["7. Walkthrough サマリーを出力"]
{% endmermaid %}

実際に使ってみると、長いプロンプトを書くよりも、次の 2 つの習慣のほうがはるかに効果的です。

1. **変更が 3 ファイルを超えるなら、まず `/plan` を打つ**：どのファイルをどう変更し、どう検証するかを先に書き出させます。計画書の 1 行を直すほうが、大量のコードを巻き戻すより 10 倍楽です。
2. **「何のコマンドが通れば合格か」を明示する**：たとえば「修正後に `pytest tests/api/` を実行する」「`yarn build` でエラーが出ないことを確認する」といった形です。ローカルで実行可能な検証コマンドを渡しておけば、基本的な構文ミスやリグレッションの大半は Agent が自律的に修正してクローズできます。

---

## 3. カスタマイズ用ディレクトリの分け方と初日に設定すべき項目

初めて Antigravity のドキュメントを読むと、設定ディレクトリの配置で混乱しがちです。まずは次の 3 種類のパスを押さえておけば迷いません。

- **プロジェクト単位（Git にコミットしてチームで共有）**：リポジトリ内の `AGENTS.md` / `GEMINI.md` および `.agents/` ディレクトリ（`.agent/`、`_agents/`、`_agent/` とも互換）。Agent は現在の作業ディレクトリから Git ルートまで遡って探索し、途中のルールを自動でマージ・重複排除します。
- **マシン全体のグローバル設定（全プロジェクト共通）**：`~/.gemini/config/`（グローバルな Rules、Skills、Hooks、MCP、Plugins を配置）。
- **CLI 本体の設定**：`~/.gemini/antigravity-cli/settings.json`（モデル、権限、ターミナル挙動など）。

同名の設定が競合した場合の優先順位は、**現在のプロジェクトディレクトリ > プロジェクトの `skills.json` / `plugins.json` による明示宣言 > マシングローバル `~/.gemini/config/` > 組み込みデフォルト** です。

### 6種類の拡張メカニズムは最初から全部入れなくてよい

| メカニズム | 配置先 / ファイル名 | 読み込みタイミング | 主な用途 |
| :--- | :--- | :--- | :--- |
| **Rules** | `AGENTS.md` / `GEMINI.md` | 自動検出。1 ファイル上限 `24 KB`、共有予算 `20,000 tokens`（超過時はパス参照へ自動フォールバックしオンデマンド読み込み） | プロジェクト構成の説明、コーディング規約、応答言語、禁止事項の明記 |
| **Skills** | `.agents/skills/<name>/SKILL.md` | **オンデマンド読み込み**（通常は名前と 1 行説明のみ読み込み、該当タスクでのみ全文と `scripts/` を参照） | リリースチェック、単体テスト作成、PR 作成など定型 SOP のカプセル化 |
| **Hooks** | `.agents/hooks.json` | 6 つのライフサイクル時点でコードにより強制実行（`SessionStart` / `PreToolUse` / `PostToolUse` / `PreInvocation` / `PostInvocation` / `Stop`） | 危険コマンドの遮断、編集後の自動 lint 実行、ツール引数の書き換え（`overwrite`） |
| **MCP** | `mcp_config.json` | セッション起動時に接続。ローカル **Stdio** とリモート **Streamable HTTP** に対応 | データベース、Jira、Chrome DevTools、社内 API との連携 |
| **Plugins** | `.agents/plugins/<name>/plugin.json` | プラグイン有効化時に一括読み込み | 上記 4 つを 1 つのパッケージにまとめ、プロジェクト間・チーム間で配布 |
| **マルチ Agent** | Subagents / `/swarm` / `run_workflow` | 調査タスクや大規模な分割作業時に手動または自動で起動 | コンテキスト分離や複数モジュールの並列編集。`inherit` / `branch` / `share` のワークスペースモードに対応 |

具体的な要件をどこに配置すべきか迷ったら、次のフローチャートに沿って判断できます。

{% mermaid %}
flowchart LR
    Q0["カスタマイズ要件"] --> Q1{"強制ブロック必須?"}
    Q1 -- "はい" --> A_HOOK["Hooks<br/>hooks.json"]
    Q1 -- "いいえ" --> Q2{"全セッション常駐?"}
    Q2 -- "はい" --> A_RULE["Rules<br/>AGENTS.md"]
    Q2 -- "いいえ" --> Q3{"特定手順 / 外部ツール?"}
    Q3 -- "手順 SOP" --> A_SKILL["Skills<br/>SKILL.md"]
    Q3 -- "外部サービス" --> A_MCP["MCP<br/>mcp_config.json"]
    Q3 -- "並列分離" --> A_MULTI["Subagents / Swarm"]
    Q3 -- "単発タスク" --> A_BASE["通常対話 + /plan"]

    A_HOOK -.->|"チーム配布"| A_PLUGIN["Plugin"]
    A_RULE -.-> A_PLUGIN
    A_SKILL -.-> A_PLUGIN
    A_MCP -.-> A_PLUGIN
{% endmermaid %}

**導入時の優先順位**：最初の 1 週間は **Rules（簡潔な `AGENTS.md` を 1 つ書くだけ）** で十分です。3 回以上繰り返した定型手順が出てきたら **Skill** として切り出し、モデルがどうしても見落としがちな制約や、DB 削除・push 禁止のようなハードなガードレールが必要になってから **Hooks** を導入してください。初日から Plugins やマルチ Agent まで作り込む必要はありません。

---

## 4. サンドボックスと権限：誤操作を防ぎつつ確認の手間を減らす

Agent にシェルコマンドを自律実行させるとき、悩ましいのは次の 2 点です。

- すべて自動許可にすると、うっかり `rm -rf` を叩かれたりプロジェクト外の設定を書き換えられたりしないか不安です。
- すべて確認ダイアログにすると、`ls` や `git status` のたびに Enter を押す羽目になり、煩わしくて使わなくなってしまいます。

Antigravity はこれを 3 層で解決しています。まず `PreToolUse` Hook（設定している場合）を通過し、次に権限ルールエンジン（優先順位は厳密に **`Deny > Ask > Allow`**）で判定し、最後に OS ネイティブの **Terminal Sandbox**（Linux は Kernel Namespaces、macOS は Seatbelt `sandbox-exec`）内でコマンドを実行します。サンドボックス内では現在のワークスペースと一時キャッシュしか触れないうえ、デフォルトでネットワークが遮断されているため、安全なコマンドは確認なしで自動完了します。ネットワーク経由の依存関係インストール、SSH push、ワークスペース外ファイルの編集など、サンドボックス外へのアクセスが必要なときだけ承認ダイアログが表示されます。

モデルがコマンドを発行してから実行されるまでの流れは次のとおりです。

{% mermaid %}
sequenceDiagram
    participant M as Gemini Agent
    participant H as PreToolUse Hook
    participant P as 権限エンジン<br/>(Deny > Ask > Allow)
    participant S as Terminal Sandbox<br/>(Namespace / Seatbelt)
    participant U as ユーザー

    M->>H: run_command の実行を要求
    alt Hook が deny を返す
        H-->>M: 理由を添えて即座にブロック
    else Hook が許可、または overwrite でパラメータを書き換え
        H->>P: コマンド・パス・ネットワークポリシーを検証
        alt Deny に一致
            P-->>M: 実行を拒否
        else Allow に一致、またはサンドボックス内で自動許可
            P->>S: 隔離されたサンドボックス内でコマンドを実行
            S-->>M: 出力と終了コードを返却
        else Ask に一致、またはサンドボックス外の権限が必要
            P->>U: 承認ダイアログを表示（コマンドプレフィックス単位で Always Allow 可）
            U-->>P: 承認 / 拒否
            P-->>M: 実行または拒否を返却
        end
    end
{% endmermaid %}

プリセットモードは 4 段階用意されています。**Default**（推奨のデフォルト：サンドボックス内は自動実行、サンドボックス外は確認）、**Auto**（一般的な可逆コマンドはサンドボックス外でも自動許可）、**Request Review**（サンドボックスを無効化し 1 件ずつ確認）、**Turbo**（すべて自動許可）です。グローバル設定を Default にしておき、信頼できるリポジトリだけ個別に上書きする運用がもっとも快適です。

---

## 5. `agy` CLI 実測：日常でよく使うコマンド

以下はローカルの Linux 環境で `agy v1.5.18` を実測した際の `agy --version` および `agy --help` の出力です。

![ローカル環境の agy v1.5.18 における実際のターミナル出力](/img/antigravity/01-agy-cli-help.webp)

オプションは多く見えますが、日常的に高頻度で使うのは次の 4 グループだけです。

### 1. 日常の起動とセッション再開

```bash
# プロジェクトルートで起動
agy

# 前回の対話を再開（--continue の省略形）
agy -c

# セッション ID を指定して過去の対話を再開
agy -r <conversation-id>

# 起動と同時にプランモードへ入り、推論レベルを引き上げる
agy --mode plan --effort high

# ついでに関連リポジトリもコンテキストに追加（複数指定可能）
agy --add-dir ../shared-proto
```

### 2. スクリプト作成や CI 組み込み（非対話モード）

```bash
# 1 回実行して結果を直接出力し、対話画面には入らない
agy -p "現在のブランチの main に対する変更を確認し、考えられるリグレッションリスクを列挙してください"

# jq やスクリプトで後続解析しやすいよう、JSON Schema での返却を強制
agy -p "package.json の依存リスクを確認してください" \
  --output-format json \
  --json-schema ./audit-schema.json
```

### 3. TUI 内で重宝するキー操作・スラッシュコマンド

- `@`：ファイルパス、ディレクトリ、過去セッション、ルール、MCP ツールを補完します。コピー＆ペーストするより `@src/router.ts` と直接指定するほうがトークンも節約でき正確です。
- `!`：先頭に `!` を付けるとローカルコマンドを直接実行できます（例：`!git status`）。別ウィンドウへ切り替える必要がありません。
- `/plan`：先に計画ドキュメントを作成し、内容を確認して承認してからコード変更に入ります。
- `/diff`：ターミナル上でそのまま変更差分を確認できます。
- `/compact`：会話が長くなってきたタイミングで手動でコンテキストを圧縮します。
- `/rewind` / `/fork`：方向を誤ったら即座に巻き戻し、あるいは現在の地点から別セッションを分岐して別案を試せます。

### 4. 拡張機能を管理するサブコマンド

```bash
agy mcp list        # 現在接続中の MCP サーバー一覧を確認
agy plugin list     # インストール済みプラグインと有効/無効状態を確認
agy models          # 利用可能なモデル一覧を確認
agy agents          # カスタム Agent 一覧を確認
```

---

## 6. Claude Code 経験者向けの概念対照表

これまで Claude Code を使ったことがあるなら、概念の多くが 1 対 1 で対応するため、ゼロから覚え直す必要はありません。

| 項目 | Claude Code | Antigravity (AGY) | 実用上の違い |
| :--- | :--- | :--- | :--- |
| プロジェクトルール | `CLAUDE.md` | `AGENTS.md` / `GEMINI.md` | AGY は現在のディレクトリから上位へ遡ってマージし、ルール専用の 20k トークン予算を持つ |
| プロジェクト設定ディレクトリ | `.claude/` | `.agents/`（`.agent/` と互換） | Rules / Skills / Hooks / Plugins をすべてここに集約 |
| グローバル設定 | `~/.claude/` | `~/.gemini/config/`（拡張）<br/>`~/.gemini/antigravity-cli/`（CLI） | 拡張ディレクトリは CLI / 2.0 / IDE 間で共有される |
| Skills | `.claude/skills/*/SKILL.md` | `.agents/skills/*/SKILL.md` | 記法はほぼ同じで、どちらも段階的・オンデマンド読み込み |
| Hooks | `.claude/settings.json` 内に記述 | `.agents/hooks.json` | AGY は `PreInvocation` / `PostInvocation` とパラメータ `overwrite` を追加サポート |
| MCP 設定 | `.mcp.json` / `settings.json` | `~/.gemini/config/mcp_config.json` またはプラグイン内 | Stdio と Streamable HTTP に対応（旧式の独立 SSE は非対応） |
| プラグイン互換 | `.claude-plugin/plugin.json` | `plugins/<name>/plugin.json` | **`agy plugin import`（ローカル移行）および `install`（マーケットプレイス / リポジトリ導入）で Claude Code 拡張をインポート可能** |
| マルチ Agent | Subagents / Teams | Subagents + `/swarm` + `run_workflow` | `inherit` / `branch` / `share` ワークスペースと Python オーケストレーションスクリプトをネイティブサポート |

移行直後にもっとも踏みやすい落とし穴を 2 つだけ先に挙げておきます。

1. AGY の Hook 入出力 JSON のキー名はすべて **camelCase**（例：`conversationId`、`transcriptPath`、`toolCall`）です。snake_case でフィールドを取り出さないよう注意してください。
2. ネイティブの Antigravity プラグインでは、`hooks.json` をプラグインのルートディレクトリ直下（`<plugin>/hooks.json`）に配置する必要があります。`hooks/` サブディレクトリに入れると実行時にスキャンされません。

### 初めて使う際によくある 3 つの質問

- **Google Antigravity（AGY）とは何ですか？** Google 公式の AI コーディング Agent スイートです。ターミナル CLI、2.0 デスクトップ版、AI-First IDE、Python SDK を `.agents/` と `~/.gemini/config/` の共通ルールおよび拡張メカニズムの下に統合しており、サンドボックス実行、MCP、Hooks、マルチ Agent オーケストレーションに対応しています。
- **4 つのエントリポイントのうち、初日はどれを導入すべきですか？** 日常のコーディング、SSH 作業、スクリプト実行が中心なら `agy` CLI だけで十分です。複数リポジトリやバックグラウンドタスクを同時に管理したくなった段階で Antigravity 2.0 デスクトップ版を追加すればよく、両者の設定は完全に共有されるため再設定の手間はかかりません。
- **Claude Code から移行する場合、設定をすべて書き直す必要がありますか？** いいえ、不要です。Rules、Skills、Hooks の概念は 1 対 1 で対応しており、`agy plugin import` を使えば既存の Claude Code プラグインや拡張機能をそのままインポートできます。

---

## シリーズナビゲーション

- 目次：[Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)
- 次の記事：[`agy` CLI の日常ワークフローとよく使うコマンド](/ja/2026/11/28/antigravity/02-agy-cli-daily-workflow/)
