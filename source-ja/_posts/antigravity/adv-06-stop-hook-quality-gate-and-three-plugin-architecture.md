---
title: "ローカル設定からマルチホスト運用へ：超高速 Stop ゲート、3プラグイン分割とホスト別オンオフ実践"
date: 2026-12-01 10:45:00
updated: 2026-12-01 11:22:00
tags:
  - Antigravity
  - Gemini
  - エンジニアリング実践
categories:
  - Antigravity 実践
series: antigravity-advanced
series_index: 6
description: "Antigravity CLI をローカル開発マシン、デスクトップなしのクラウドホスト、複数の業務リポジトリで同時運用する際のエンジニアリング実践。1秒未満の差分 Stop ゲートと transcriptPath による無限ループ防止、3つのネイティブプラグイン分割と strip_keys 1行によるホスト別オンオフ、さらにクォータ監視ツール agy-usage と読み取り専用 Sidecar の実測評価と取捨選択を解説します。"
cover: /img/antigravity/adv-06-cover.webp
---

前 5 回で、`agyr` ラッパー、MCP の遅延起動プロキシ、Chrome マルチセッションのタブガードレール、そしてプライベート環境バックアップリポジトリまで一通り軌道に乗せることができました。しかし、この仕組みを「**日常の開発マシン＋デスクトップなしの Linux クラウドホスト＋並列で動く複数の業務リポジトリ**」へ本格展開した途端、チーム運用やマルチホスト管理に踏み込んだ 4 つの新しい課題が浮かび上がってきました。

1. **規約を「言葉で伝える」だけでは必ず抜け漏れが出る**：`AGENTS.md` に「ブログでは `git add .` 禁止、ローカルパスや社内 IP の露出禁止、Go コードのコミット前にアーキテクチャ検査と `gofmt` を実行」と明記しても、複数セッションで急いで作業していると、Agent が不備のある変更を残したままターンを終えてしまい、結局次のターンで人間が尻拭いする場面が時折起きます。
2. **肥大化したグローバル設定がホスト間同期で衝突する**：開発マシンには Chrome DevTools MCP や社内 Jira MCP が必要ですが、デスクトップなしのクラウドホストにはブラウザも社内 VPN もありません。従来はすべての Hook・Skill・MCP がグローバルの `~/.gemini/config/hooks.json` と `mcp_config.json` に詰め込まれていたため、同期するたびに丸ごと上書きされ、クラウドホストへ復元するたびに手動でコメントアウトする羽目になっていました。
3. **重いタスクを回すときにクォータ消費の肌感がつかめない**：`/usage` で瞬間的な残量を見るだけでは、現在のタスクがどれくらいのペースでクォータを消費しているのか、あとどれくらいで上限に達するのか判断しにくいのが実情です。かといって出所不明のクローズドソース監視ツールや、バックグラウンドでトークンを消費し続ける Agent は絶対に入れたくありません。
4. **公式 Sidecar の仕組みを把握したいが、常駐プロセスの空転は避けたい**：Sidecar を使えばバックグラウンドでセッションを監視できますが、そもそも CLI 主体の運用に向いているのか、トークン消費ゼロで動かせるのかは、憶測ではなく最小限の検証サンプルで実測して判断する必要があります。

本記事では、AGY 環境全体を「**プロジェクト単位の超高速品質ゲート＋ネイティブ 3 プラグイン分割＋ホスト別オンオフ**」へアップグレードし、さらに**クォータ観測と Sidecar 機構を実測評価して取捨選択した**全記録と、実際に踏み抜いた落とし穴をまとめます。

<!-- more -->

![プロジェクト単位の品質ゲート、3プラグイン構成とホスト別オンオフの全体像](/img/antigravity/adv-06-plugin-gate-architecture.webp)

---

## 1. プロジェクト単位の超高速品質ゲート：差分だけを見てターンを遅延させない

プロジェクト内に `.agents/hooks.json` を導入する際の鉄則は**実行時間を徹底的に抑えること**です。`Stop` Hook は Agent が応答を終了しようとするたびに発火します。ここに全量ユニットテストや `hexo generate` を詰め込んで毎回十数秒も待たされるようになると、3 日も経たずに自分で消したくなってしまいます。

そこで、頻繁に作業する 2 つのリポジトリに対して絶対基準を設けました。**検査対象は `git status` に現れる差分ファイルのみに絞り、合計実行時間を 1 秒未満に収める**ことです。

### 1.1 ブログリポジトリの二層防御（実測 36ms）

ブログリポジトリ（Hexo + Butterfly）では、`PreToolUse` と `Stop` の 2 つの軽量ゲートを単一スクリプト `.agents/hooks/blog-guard.py` から振り分けています。

- **`PreToolUse`（`run_command`）**：Python の `shlex` でコマンドラインを `;` / `&&` / `|` ごとに独立したコマンドセグメントへ分解し、実際に実行されるコマンド名と引数だけを検査します。これにより、`git add .` / `-A` / `--all`（下書きや無関係な未追跡ファイルをまとめてステージングしてしまう事故の防止）と `hexo server` / `npm run server` をピンポイントで遮断しつつ、`git commit -m "ban git add ."` のような文字列リテラルを誤検知しないようにしています。
- **`Stop`（差分コンテンツ品質検査）**：変更または新規追加された `source/_posts/**/*.md` だけをスキャンします。以下の 4 項目をすべて実行して実測 **36ms** です。
  1. 必須フロントマター（`title`、`date`、`categories`）が揃っているか
  2. 現在のテーマと非互換なショートコードタグを誤用していないか
  3. 機密情報マスキング検査（ローカルの実ホームディレクトリパス、プライベートネットワーク IP、平文トークン／秘密鍵ブロック）
  4. 本文および `cover:` が参照するローカル `/img/...` ファイルが `source/` 配下に実在するか

### 1.2 業務コードリポジトリの差分ルーティング（4項目全実行 < 0.9s）

Go + TypeScript + Protobuf が混在するリポジトリでは、`.agents/hooks/opc-quality-gate.py` がまず `git status --porcelain=v1 -uall` で変更ファイルを種類別に分類し、**変更があったファイル種別に対応する検査だけを実行**します。

| 変更ファイル種別 | トリガーされる検査 | 実測時間 |
| :--- | :--- | :---: |
| `*.go`（自動生成物を除外） | `scripts/check-architecture.py` + `gofmt -l` | ~30ms |
| `frontend/**/*.{ts,tsx}`（自動生成物を除外） | `pnpm --dir frontend typecheck` | ~390ms |
| `proto/**`、`buf*.yaml` | プロトコル生成物の整合性チェック `check-generated` | ~430ms |

### 1.3 踏み抜いた最大の落とし穴：`Stop` Hook がなぜ 10 回連続の無限ループに陥ったのか？

ゲートスクリプトを書き上げて単体テストを通したあと、新規の `agy -p` セッションを起動して意図的にルール違反を起こす E2E テストを行いました。すると、いきなり想定外の挙動が起きました。**`Stop` Hook が `{"decision": "continue", "reason": "..."}` を返したあと、コード側で `payload.get("continuationActive")` を判定していたにもかかわらず、現行バージョンの CLI では Agent が 10 回連続でブロックされ続け、`MAX_FORCED_INVOCATIONS` に達するまで強制終了しなかったのです。**

同時に、実運用上のもう 1 つの問題も露呈しました。複数ターミナルで並列開発していると、リポジトリ内に別セッションの未コミット変更が残っていることがよくあります。その状態で現在のセッションが単なる読み取り専用の質問（ファイル編集ゼロ）をしているだけなのに、`Stop` Hook が `git status` にある他セッションの作業中ファイルを拾って現在セッションを止めてしまうと、開発体験が著しく悪化します。

**根本解決策：`transcriptPath` の末尾を読み取ることで、「無限ループ」と「読み取り専用時の誤ブロック」を一挙に解消する。**

`Stop` Hook が受け取る stdin payload には、現在セッションの JSONL 会話ログを指す `transcriptPath` が含まれています。このファイルの末尾 256 KB だけを読み込み、直近の `USER_INPUT`（現在のターンの起点）まで逆順に走査します。

1. 現在のターン内に `"Stop hook blocked termination:"` を含む `SYSTEM_MESSAGE` がすでにあれば、このターンではすでに 1 回ブロックして通知済みと判断してそのまま通過させます。これにより**1 ターンあたりのブロック回数を最大 1 回に厳格制限し、無限ループを根絶**できます。
2. 現在のターン内のすべての `PLANNER_RESPONSE.tool_calls` に書き込み系ツール（`write_file`、`edit_file`、`run_command` など）が 1 つも含まれていなければ、純粋な読み取り専用ターンと判断します。ワークツリーに別セッションの変更が残っていても無条件で通過させ、誤ブロックをゼロにできます。

コアロジックは 45 行未満で、そのまま再利用できます。

```python
MUTATING_TOOLS = {
    "write_file", "edit_file", "run_command",
    "write_to_file", "replace_file_content",
    "multi_replace_file_content", "multi_edit",
}

def inspect_current_turn(payload: dict) -> tuple[bool, bool, bool]:
    """(has_transcript, already_blocked_this_turn, has_mutating_tool) を返す。"""
    raw = str(payload.get("transcriptPath") or payload.get("transcript_path") or "").strip()
    tp = Path(raw) if raw else None
    if not tp or not tp.is_file():
        return False, False, True

    size = tp.stat().st_size
    with tp.open("rb") as f:
        if size > 262144:
            f.seek(size - 262144)
            f.readline()  # 次の完全な JSON 行の先頭へ位置合わせ
        chunk = f.read().decode("utf-8", errors="ignore")

    already_blocked = False
    has_mutating = False
    saw_user_input = False
    for line in reversed(chunk.splitlines()):
        try:
            rec = json.loads(line)
        except ValueError:
            continue
        rec_type = rec.get("type")
        if rec_type == "USER_INPUT":
            saw_user_input = True
            break
        if rec_type == "SYSTEM_MESSAGE":
            if "Stop hook blocked termination:" in str(rec.get("content") or ""):
                already_blocked = True
        elif rec_type == "PLANNER_RESPONSE":
            for tc in rec.get("tool_calls") or []:
                if isinstance(tc, dict) and tc.get("name") in MUTATING_TOOLS:
                    has_mutating = True

    return True, already_blocked, (has_mutating if saw_user_input else True)
```

修正後、改めて新規セッションで E2E 検証を実施しました。
- 意図的にルール違反の記事を書き込む → 正確に **1 回だけ**ブロックされ、ループに陥らない
- リポジトリに並列作業中の未コミット変更がある状態で読み取り専用の質問を行う → 5 秒でそのまま完了、誤ブロック 0 件

---

## 2. まず 5 秒のプローブ実験を行い、グローバル設定を 3 つのネイティブプラグインへ分割する

プロジェクト単位のゲートを整えた次の課題は、グローバル `~/.gemini/config/` の「ごちゃ混ぜ状態」です。Hook・Skill・MCP がトップレベルの設定ファイルにすべて混在しているため、デスクトップなしのクラウドホストで Chrome や Jira を切りたいときは手動で JSON を編集するしかなく、次回の同期で再び上書きされてしまいます。

AGY はディレクトリ形式のネイティブプラグイン（`~/.gemini/config/plugins/<plugin-name>/`）をサポートしています。各プラグインは独自の `plugin.json`、`hooks.json`、`mcp_config.json`、`skills/` を持つことができ、`agy plugin enable/disable <name>` で一発切り替えが可能です。

### 2.1 分割に着手する前に、一時プローブで 2 つの隠れた挙動を確認する

リファクタリングを始める前に、一時的な最小プローブプラグインを作成し、実際の `agy -p` セッションで次の 2 点を実測確認しました（検証後は即削除）。これだけで後のトラブルシュートを少なくとも 2 時間は節約できました。

1. **プラグイン MCP 起動時のカレントディレクトリはプラグインのルートディレクトリになる**：`mcp_config.json` にそのまま `"args": ["./bin/mcp-lazy-proxy.py", ...]` と書くだけで動作するため、`/home/<user>` をハードコードしたり、バックアップスクリプトでプレースホルダー置換したりする必要がなくなります。あわせて `mcp-lazy-proxy.py` に `os.path.expanduser` を追加し（コマンド・引数・`MEMORY_FILE_PATH` 内の `~` を展開）、プラグインディレクトリ全体で **ハードコードパス 0・テンプレート置換 0** を達成しました。
2. **プラグイン MCP のサーバー名には自動で `<plugin>_` 名前空間プレフィックスが付くが、ツール名には付かない**：たとえば `hippo-desktop-chrome` プラグイン内で宣言した `chrome-devtools` は、セッションへロードされると `hippo-desktop-chrome_chrome-devtools` になります（一方、`click` や `new_page` などのツール名は変わりません）。

> 2 つ目の発見は、確実に踏むはずだった落とし穴を事前に潰してくれました。[第 5 回](/ja/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) で `🟠` ステータスライトを点灯させる `ui-action-state.py` は、もともと完全一致 `server == "chrome-devtools"` で判定していました。プラグインへ移行した際に部分一致 `"chrome-devtools" in server or "chrome_devtools" in server` へ書き換えていなければ、オレンジ色の状態表示が完全に機能しなくなるところでした。

### 2.2 「実行環境の境界」で 3 つに分割する

プラグイン分割でやってはいけないのは、「ファイル種別」で分けること（すべての Hook を 1 つのパッケージに、すべての MCP を別パッケージにまとめるなど）です。それではマルチホスト運用時に環境単位で切り替えられません。正しい設計は**実行環境の境界で分割し、各プラグインに自身の Hook + MCP + Skill を凝集させる**ことです。

| プラグイン名 | 対象環境 | 凝集する機能 | クラウドホストでの状態 |
| :--- | :--- | :--- | :---: |
| **`hippo-core`** | 全プラットフォーム共通 | `deny-docker`、`title-waiting-choice`、`session-context-snapshot`、`context7` & `memory` 遅延起動 MCP、`sub` Skill | ✅ 有効 |
| **`hippo-desktop-chrome`** | デスクトップ開発マシン専用 | `chrome-devtools` 双方向越権防止・遅延起動プロキシ、`browser-tab-group` Skill + 補助スクリプト、`title-ui-action`（`🟠` 状態ライト Hook） | ⛔ `disable` |
| **`hippo-work-jira`** | 社内ネットワーク端末専用 | `jira-internal` 遅延起動 MCP プロキシ | ⛔ `disable` |

移行が完了したら、旧グローバル設定の `~/.gemini/config/hooks.json` を `{}`、`~/.gemini/config/mcp_config.json` を `{"mcpServers": {}}` へ空にし、公式の厳格バリデーションで 1 つずつ検証します。

```bash
agy plugin validate --strict ~/.gemini/config/plugins/hippo-core
agy plugin validate --strict ~/.gemini/config/plugins/hippo-desktop-chrome
agy plugin validate --strict ~/.gemini/config/plugins/hippo-work-jira
```

（補足：`--strict` モードでは `plugin.json` の `name` が kebab-case であることと、`version` フィールドの明示が求められます。3 プラグインすべて 0 error / 0 warning を達成しました。）

### 2.3 スムーズ移行のコツ：既存ターミナル向けに過渡的な shim を残す

実際の移行作業でもう 1 つ現実的な落とし穴を踏みました。**すでに起動済みの古い `agy` ターミナルは、起動時に読み込んだ旧 `hooks.json` の絶対パスをメモリにキャッシュしている**のです。移行直後に旧 `~/.gemini/config/hooks/deny-docker-agy.py` をうっかり削除すると、開きっぱなしの既存ターミナルが次の瞬間に `run_command` を実行した途端、Hook スクリプトが見つからずエラーになってしまいます。

対処法はシンプルです。ローカルの `~/.gemini/config/hooks/` に 10 行未満の `os.execv` 転送スクリプトを 3 つだけ一時配置し（**バックアップの `manifest.json` には含めない**）、古いセッションからの呼び出しを静かに新しいプラグインディレクトリへ転送します。すべての既存ターミナルが自然終了して再起動されたあとで、このローカル shim 3 つを削除すれば完了です。

---

## 3. ホスト別オンオフ：`strip_keys` 1 行でクラウドホストに `disable` を永続記憶させる

3 プラグインへ分割できたあとは、プライベート環境バックアップリポジトリ（[第 4 回](/ja/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/) を参照）の設定を**たった 1 行**追加するだけで、ホスト別の有効／無効管理がつながります。

AGY で `agy plugin disable <name>` を実行すると、各プラグインのオンオフ状態は `~/.gemini/config/config.json` のトップレベルにある `plugins` フィールドへ保存されます。そこでバックアップツールの `manifest.json` において、`config.json` の `strip_keys` に `"plugins"` を追加します（ホスト固有の `cliRemoteControlHostname` と並列で指定）。

```json
{
  "id": "gemini-config-json",
  "type": "file",
  "source": ".gemini/config/config.json",
  "repo": "files/agy/gemini/config/config.json",
  "templated": true,
  "mode": "0600",
  "strip_keys": [
    "plugins",
    "userSettings.cliRemoteControlHostname",
    "userSettings.remoteControlHostname"
  ]
}
```

これにより、バックアップと復元のデータフローが自然と分岐します。

{% mermaid %}
flowchart LR
    REPO["プライベートバックアップリポジトリ (3プラグインを同一ソースで同期)<br/>manifest.json: strip_keys += plugins"] --> DEV["開発マシン (Desktop)<br/>すべての plugins を有効維持"]
    REPO --> CLOUD["デスクトップなしクラウドホスト (Linux)<br/>agy plugin disable chrome & jira"]
    CLOUD --> PULL["毎晩の sync.py pull で自動復元<br/>ローカルの plugins と hostname を保持"]
    PULL --> VERIFY["新規セッションは hippo-core のみロード<br/>不要な MCP / デスクトップ Hook エラーなし"]
{% endmermaid %}

デスクトップなしのクラウドホスト上で、一連のループを実測検証しました。
1. 3 プラグインをプルし、`agy plugin validate --strict` がすべて通ることを確認する。
2. `agy plugin disable hippo-desktop-chrome` と `agy plugin disable hippo-work-jira` を実行する。
3. 再度 `sync.py restore` を実行し（夜間の定期プルを模擬）、`config.json` 内の `plugins` 無効化設定とクラウドホストの `cliRemoteControlHostname` が一切上書きされないことを確認する。
4. 新規 `agy` セッションを起動して実測したところ、`hippo-core_context7`、`hippo-core_memory`、`sub` Skill のみがロードされ、`docker ps` は `deny-docker` で正常ブロック、`memory` MCP の検索も正常動作し、Chrome と Jira は一切読み込まれませんでした。

---

## 4. クォータ観測と Sidecar の実測評価：引き際を見極める

ゲートとプラグインを整理した流れで、コミュニティや公式で注目されている 2 つのトピック——**クォータ消費監視（`agy-usage`）**と **Sidecar バックグラウンド常駐プロセス**——も実機で検証してみました。この領域は最も遠回りしやすい部分ですが、最後まで動かして検証した結論はむしろ極めて抑制的なものでした。**どちらもバックグラウンド常駐には残さない**、という判断です。

### 4.1 `agy-usage`：ソース監査と定期サンプリング完走の末、なぜアンインストールしたのか？

コミュニティ製オープンソース Rust ツールの `agy-usage` は、各モデルバケットのクォータ残量を追跡し、消費レート（`Rate/h`）の算出や完全ローカルの HTML ダッシュボード生成ができます。導入前にまずソースコードと `Cargo.toml` を 1 行ずつ監査しました。
- **余計なネットワークライブラリなし**：外部への HTTP リクエストは一切行わず、ローカルの `agy -p /usage --output-format json` を呼び出すだけ。
- **完全ローカル保存**：サンプリングデータは `~/.local/share/agy-usage/samples.jsonl` に JSONL で記録され、生成される HTML ダッシュボードもオフライン用のグラフスクリプトを内蔵。

リリースパッケージの SHA-256 を検証してインストールしたあと、`agy-usage install-timer`（5 分おきに動作するユーザー単位の `systemd` タイマー）、TUI パネル（`agy-usage show --once`）、オフラインレポート（`agy-usage html`）まで一通り完走させました。

> **Ubuntu 22.04 での小さな落とし穴**：公式プリビルドバイナリを GLIBC 2.35 環境で実行すると、stderr に `weak version 'GLIBC_2.39' not found` が 1 行出力されます。これは無害な弱シンボル警告であり、すべてのサブコマンドと `agy-usage.service` は exit 0 で正常終了し、データも問題なく記録されました（実測 `collected 4 buckets`）。

しかし実際に動かしてみたうえで、冷静に自分へ問い直しました。
- `agy-usage` は現在のターミナル画面に常駐するわけではなく、バックグラウンドで 5 分ごとに `agy -p /usage`（1 回あたり約 1.9s CPU）を起動する唯一の価値は、時系列グラフと `Rate/h` による枯渇予測を蓄積することにあります。
- 一方、自分の日常で知りたいのは「今どれだけ残っているか」だけであり、セッション内でネイティブの `/usage` を直接打つほうがむしろ速く、履歴レポートを溜めるためだけにバックグラウンドポーリングを回し続ける必要はありません。

そこまで見極めたところで、迷わず `agy-usage uninstall-timer` を実行してバイナリとデータディレクトリをきれいに削除し、ネイティブの `/usage` へ戻しました。**週次・月次のクォータ推移グラフを描きたい方や Waybar / tmux ステータスバーに組み込みたい方には、クリーンで安全な優れたツールです。ただし「たまに今の残量を見たいだけ」なら、バックグラウンドの定期ポーリングを残す必要はありません。**

### 4.2 読み取り専用 Sidecar サンプル：全経路の疎通確認後、デフォルト無効を維持

AGY 公式の Sidecar 仕様を把握するため、ローカルに最小限の読み取り専用サンプル `~/.gemini/config/sidecars/<demo>/sidecar.json` を作成しました。環境変数 `ANTIGRAVITY_AGENTAPI_EXE` 経由で `agy agentapi get-conversation-metadata` を呼び出し、ローカル Language Server のセッションメタデータを取得する構成です。実行全体で **LLM トークン消費は 0**、単発テストで `agentapi_ok: true` を確認できました。

同時に、明確な適用境界も実測で判明しました。**`agy -p` のコマンドライン非対話モードではバックグラウンド Sidecar は自動起動されず、常駐 Sidecar の主戦場は Antigravity 2.0 デスクトップ版**です。そのため、疎通確認を終えたあとは同様に `config.json` から有効化を外し、プライベートバックアップリポジトリにも入れず、クラウドホストへも展開しませんでした。明確な常駐要件が生まれるまでは、空転するバックグラウンドプロセスを 1 つも増やさない方針です。

---

## 5. 本番適用チェックリスト

一連のアップグレード完了後、コマンド実行の実測結果をもとに全項目をチェックしました。

- [x] **プロジェクト単位の品質ゲート**：ブログリポジトリの `PreToolUse` で `git add .` をピンポイント遮断し、`Stop` の差分品質検査は 36ms。業務コードリポジトリの 4 項目差分検査は 0.9s 未満で、`transcriptPath` 走査によりブロック上限を 1 ターン 1 回に固定し、読み取り専用質問の誤ブロックは 0 件。
- [x] **3 プラグイン再構築**：`hippo-core`、`hippo-desktop-chrome`、`hippo-work-jira` がすべて `agy plugin validate --strict` を通過（警告 0 件）。旧グローバルの `hooks.json` と `mcp_config.json` を空にし、新規セッションでの重複ロードは 0 件。
- [x] **ホスト別オンオフ**：`manifest.json` の `strip_keys` に `"plugins"` を追加後、クラウドホスト側でデスクトップ向けと社内向けの 2 プラグインを `disable` し、`sync.py pull/restore` を再実行しても無効化設定が巻き戻らないことを確認。
- [x] **抑制的な評価と空転ゼロ**：`agy-usage` はソース監査と全経路検証のうえ必須ではないと判断して完全アンインストール。読み取り専用 Sidecar サンプルも疎通確認後にデフォルト無効かつクラウドホスト非展開とし、不要なバックグラウンドポーリングはゼロ。

---

## まとめ

第 1 回の小さな起動ラッパーから第 6 回まで積み上げてきたことで、この Antigravity エンジニアリング基盤はようやく「1 台のマシンで使いやすい」段階から「マルチリポジトリ・マルチホストで統制できる」段階へ進化しました。

- **リポジトリ固有の規約は 1 秒未満の `.agents/hooks.json` に委ね**、`transcriptPath` で無限ループと読み取り専用時の誤ブロックを防ぐ。
- **個人共通の機能は実行環境の境界ごとに独立したネイティブプラグインへ分割し**、モノリシックな設定ファイルとホームパスのハードコードから脱却する。
- **マシンごとの差分は `strip_keys` と `agy plugin disable` に集約し**、1 つのバックアップリポジトリでデスクトップ開発マシンとデスクトップなしのクラウドホストを両立させる。
- **すべてのバックグラウンド常駐コンポーネントに対して節度を保つ**：まずソースを監査して適用境界を実測し、本当に高頻度の必須要件がなければ潔く無効化・アンインストールする。「全部入り」を自己満足で作って無意味な常駐タスクをマシンに詰め込まないことが肝心です。

---

## シリーズナビゲーション

- 前の記事：[マルチセッション並行 Chrome 操作の衝突防止：タブ所有権の分離、デスクトップ入力の排他ロックと第6の状態色実践](/ja/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)
- 目次：[Google Antigravity (AGY) エンジニアリング実践 · 目次](/ja/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 基礎シリーズ：[Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)
