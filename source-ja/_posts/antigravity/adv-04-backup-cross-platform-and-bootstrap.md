---
title: "ローカル AGY 環境のバックアップ、クロスプラットフォーム対応と新規マシンへのワンクリック構築実践"
date: 2026-11-28 19:25:00
updated: 2026-11-28 19:20:00
tags:
  - Antigravity
  - Gemini
  - エンジニアリング実践
categories:
  - Antigravity 実践
series: antigravity-advanced
series_index: 4
description: "前3回で作り込んだスクリプト、Hooks、Skills、拡張機能をどう管理するか？1.4 GB の ~/.gemini から 1.1 MB のプライベートバックアップリポジトリへ凝縮する手法を解説。ホワイトリスト型の sync.py、マルチホスト間の JSON フィールドマージ、シークレット漏洩ゲート、macOS/Windows 向けスクリプト改修、Chrome 拡張 ID の固定化、新規マシン向けワンクリック init.sh までを分解します。"
cover: /img/antigravity/adv-04-cover.webp
---

前 3 回のカスタマイズを経て、ローカル環境には手に馴染んだエンジニアリング設定が一通り揃いました。`agyr` ラッパー、ディレクトリ単位のセッションセレクター、5色タイトルバー、MCP 遅延起動プロキシ、エスケープ防止 Hooks、グローバル Skills、そして Chrome タブグループ拡張機能です。

環境が快適になるほど、別の不安も大きくなります。**もしディスクが壊れたり、明日 macOS や新しい開発マシンへ乗り換えたりしたら、メモを見ながらまた一から組み直すことになるのか？**

GitHub で既存の Antigravity バックアップツール（`antigravity-storage-manager` や `antigravity-sync` など）を一通り調べてみましたが、大半は IDE 本体やチャット履歴しか対象にしておらず、CLI 側で `~/.gemini/bin`、`~/.agents/skills`、`~/.agy-powerline`、`systemd`、`~/.zshrc` に分散している自作スクリプトをカバーできません。かといってディレクトリごと Git に放り込んだり GNU Stow でシンボリックリンクを張ったりすると、1.1 GB のセッションデータベース、244 MB の `node_modules`、ツールが随時書き出すキャッシュファイルで瞬く間にリポジトリが汚染されてしまいます。

本記事では、最終的に運用へ乗せた**サードパーティ依存ゼロのバックアップ＆新規マシン初期構築方式**を記録します。`manifest.json` + `sync.py` + `init.sh` の構成に、クロスプラットフォーム改修と `systemd --user` による毎日の定期プッシュを組み合わせ、「普段は意識せず自動バックアップされ、マシンを入れ替えても `./init.sh` 一発で復元できる」仕組みを実現しています。

<!-- more -->

![AGY 環境のホワイトリストバックアップ、クロスプラットフォーム対応と新規マシン初期構築](/img/antigravity/adv-04-backup-bootstrap-architecture.webp)

---

## 1. まず 1.4 GB のディレクトリから Git に入れるべきものを仕分ける

スクリプトを書き始める前に、まず `du -sh ~/.gemini/*` でローカルの実サイズを計測してみました。すると直感とは裏腹に、**1.4 GB のうち本当に唯一無二で、失うと一番痛い自作コードと設定は合計たった 1.1 MB しかない**ことが分かりました。

| レイヤー | パスと実測サイズ | バックアップ方針 |
| :--- | :--- | :--- |
| **コア設定とスクリプト（約 1.1 MB）** | `~/.gemini/bin/` (92K)<br/>`~/.gemini/config/` (544K、`node_modules` を除外)<br/>`~/.gemini/antigravity-cli/{settings.json,title.py}`<br/>`~/.gemini/chrome-tab-group-ext/` (20K)<br/>`~/.gemini/memory/knowledge-graph.jsonl` (108K)<br/>`~/.agents/skills/`（クラウド同期の `synced/` を除外）<br/>`~/.agy-powerline/{statusline.config.json,install.json,statusline.js}`<br/>`~/.config/systemd/user/antigravity-cli-daemon.service` | **厳格なホワイトリストでプライベート Git リポジトリへ格納** |
| **再構築可能な依存関係（244 MB）** | `~/.gemini/mcp-servers/*` | **`node_modules` はバックアップせず**、4 組の `package.json` + `package-lock.json` のみ保存し、新規マシンで `npm ci` により 10 秒ほどでバージョン固定復元 |
| **機密クレデンシャル（8 KB）** | `~/.gemini/secrets/jira.env` | **絶対にコミットしない**。リポジトリには `templates/jira.env.example` のみ配置 |
| **ランタイム大容量データ（1.1 GB）** | `~/.gemini/antigravity-cli/{conversations,brain,log,cache}` | **Git 管理外**。アーカイブが必要なら別途 `sqlite3.backup()` でコールドバックアップ |

作業中に気づいた「最もバックアップから漏れやすい 2 つの盲点」は次のとおりです。
- `~/.agents/skills/`：グローバルなカスタム Skills（`code-review`、`debug-root-cause`、`git-commit` など）は `~/.gemini/` ではなくこちらに置かれます。なお同ディレクトリ内の `synced/` はクラウド自動同期用なので除外が必要です。
- `~/.gemini/memory/knowledge-graph.jsonl`：セッション横断のナレッジグラフ記憶はプレーンテキストの JSONL なので、プライベート Git に入れておけば記憶の変更履歴まで副産物として手に入ります。

---

## 2. まず `~/.zshrc` から `agyr` 周りを切り離す

`~/.zshrc` を丸ごとバックアップ対象にしてはいけません。CUDA やプロキシ、社内固有パスなど、そのマシン限定のローカル設定が大量に混ざっているためです。

そこで第 1 回で `~/.zshrc` に書いていた約 80 行の D-Bus/Keyring 補完と `agyr()` を独立ファイル `~/.gemini/bin/agyr.zsh` へ切り出し（ついでに `/home/user/.local/bin` を `$HOME/.local/bin` へ変更）、`~/.zshrc` の末尾には開始・終了マーカー付きの 3 行ブロックだけを残すようにしました。

```zsh
# >>> ai-env agyr >>>
[[ -r "$HOME/.gemini/bin/agyr.zsh" ]] && source "$HOME/.gemini/bin/agyr.zsh"
# <<< ai-env agyr <<<
```

これにより、復元スクリプトはどの新規マシン上でもマーカーブロック単位でべき等に追記・更新でき、**移行先マシンの既存 `.zshrc` を上書きして壊す心配がなくなります**。

---

## 3. ホワイトリスト同期ツール：パス正規化、マルチホストのフィールドマージとシークレット漏洩ゲート

AGY のバックアップのためだけに `chezmoi` を入れて `.tmpl` 記法を覚えるのは避けたかったため、Python 標準ライブラリだけで `manifest.json` + `sync.py` を自作しました。トップレベルには `files/agy/`、`files/claude/`、`files/codex/` をあらかじめ用意し、今後ほかの AI ツールも同じ仕組みへ統合しやすくしています。

全体のデータフローは次のとおりです。

{% mermaid %}
flowchart LR
    LOC["ローカルファイル<br/>~/.gemini · ~/.agents · ~/.agy-powerline"] --> EXP["sync.py export"]
    EXP --> NORM["パス正規化<br/>$HOME → __HOME__<br/>node → __NODE__"]
    NORM --> STRIP["strip_keys でホスト固有キーを除去<br/>trustedWorkspaces / remoteControlHostname"]
    STRIP --> CHK{"sync.py check<br/>シークレット検出 / 2MB 上限 / 禁止ファイル名"}
    CHK -- "異常検知" --> BLOCK["コミット遮断 + デスクトップ警告"]
    CHK -- "通過" --> GIT["プライベート Git リポジトリ<br/>(ai-env-backup)"]
    GIT --> RES["sync.py restore"]
    RES --> MERGE["__HOME__/__NODE__ を展開<br/>移行先の既存ローカルキーを保持"]
    MERGE --> NEW["新規マシン / 別ホスト"]
{% endmermaid %}

### 1. なぜ JSON のフィールド単位マージ（`strip_keys`）が必須なのか

開発マシンが 1 台だけならファイル丸ごとのコピーでも問題は表面化しません。しかし会社の Linux と自宅の macOS の両方で同期を回し始めると、次の 2 つのファイルが確実に衝突を繰り返します。
- `settings.json` の `trustedWorkspaces`（マシンごとにリポジトリパスがまったく異なる）
- `config.json` の `userSettings.cliRemoteControlHostname` と `remoteControlHostname`（マシンごとにリモート制御インスタンス名が異なる）

`manifest.json` で `strip_keys` を宣言しておけば、こうしたホスト固有フィールドをきれいに切り離せます。

```json
{
  "version": 2,
  "placeholder": "__HOME__",
  "node_placeholder": "__NODE__",
  "max_file_bytes": 2097152,
  "items": [
    {
      "id": "gemini-config-json",
      "type": "file",
      "source": ".gemini/config/config.json",
      "repo": "files/agy/gemini/config/config.json",
      "templated": true,
      "mode": "0600",
      "strip_keys": [
        "userSettings.cliRemoteControlHostname",
        "userSettings.remoteControlHostname"
      ]
    },
    {
      "id": "gemini-cli-settings",
      "type": "file",
      "source": ".gemini/antigravity-cli/settings.json",
      "repo": "files/agy/gemini/antigravity-cli/settings.json",
      "templated": true,
      "mode": "0600",
      "strip_keys": ["trustedWorkspaces"]
    }
  ]
}
```

`sync.py` はエクスポート時にこれらのキーを自動削除し、同時にローカルの `shutil.which("node")`（例：`/usr/bin/node`）を `__NODE__` へ置換します。復元時に対象マシンへ同名の JSON が既に存在する場合は、対象マシン側のローカルフィールドをマージして維持しつつ、`__NODE__` をその環境の実 Node パス（Apple Silicon macOS なら `/opt/homebrew/bin/node` など）へ展開します。

```python
def restore_file(src: Path, dest: Path, *, templated: bool, replacements: list[tuple[str, str]],
                 strip_keys: list[str] | None = None, mode: int | None = None) -> None:
    raw = src.read_bytes()
    if templated and is_text_bytes(raw):
        text = apply_replacements(raw.decode("utf-8"), replacements)
        raw = text.encode("utf-8")

    if strip_keys and dest.is_file() and is_text_bytes(raw):
        incoming = json.loads(raw.decode("utf-8"))
        existing = json.loads(dest.read_text(encoding="utf-8"))
        if isinstance(incoming, dict) and isinstance(existing, dict):
            for key_path in strip_keys:
                found, val = get_nested(existing, key_path)
                if found:
                    set_nested(incoming, key_path, val)
            raw = (json.dumps(incoming, ensure_ascii=False, indent=2) + "\n").encode("utf-8")

    write_file_atomic(dest, raw, mode=mode)
```

### 2. コミット前の 4 重シークレット漏洩ゲート（`sync.py check`）

プライベートリポジトリであっても無防備にしておくべきではありません。`sync.py push` は `git commit` の直前に必ず 4 つのチェックを実行し、1 つでも引っかかれば即座に中断してデスクトップ通知を出します。

- **禁止ディレクトリ／ファイル名**：`secrets/`、`node_modules/`、`.git/`、`*.env`（`*.env.example` のみ許可）、`*.key`、`*.pem`、`*.db` をすべて拒否
- **単一ファイル上限 2 MB**：ホワイトリスト配下にうっかり SQLite データベースやバイナリを混入させる事故を防止
- **機密パターンの正規表現スキャン**：`ghp_`/`gho_`、`sk-`、`AKIA...`、`PRIVATE KEY`、`JIRA_PERSONAL_TOKEN=<非空値>` を検出
- **未正規化パスのチェック**：`templated` 対象ファイルに元のローカル `$HOME` が残っていないことを検証

---

## 4. 「macOS / Windows で動くか」を決める 4 つのクロスプラットフォーム改修

バックアップリポジトリを整えたあと、第 1・2 回のスクリプトを macOS と Windows 前提で 1 行ずつ見直したところ、非 Linux 環境で**確実に落ちる 4 つの地雷**が見つかったため、まとめて改修しました。

| 元の実装 | 別 OS に移すと起きるエラー | クロスプラットフォーム改修 |
| :--- | :--- | :--- |
| `title.sh`（bash 4 の `mapfile` + `jq` + `sha256sum`） | macOS 標準の bash 3.2 には **`mapfile` が存在せず**、`sha256sum` もない（macOS は `shasum -a 256`） | 80 行・依存ゼロの `title.py` へ書き換え、`settings.json` を `python3 ~/.gemini/antigravity-cli/title.py` に切り替え |
| `ask-question-state.py` が `xdotool` / `notify-send` 専用 | macOS で無音になり通知が出ず、`/tmp` もハードコード | `tempfile.gettempdir()` へ変更し、`sys.platform == "darwin"` 分岐を追加して `osascript` で前面ターミナル判定と通知送信を実装 |
| `chrome-devtools-mcp-lazy.py` が `/usr/bin/google-chrome` と `import fcntl` を固定 | macOS のパスは `/Applications/Google Chrome.app/...`、ネイティブ Windows の Python では即 `ImportError: fcntl` | `sys.platform` ごとに Chrome / Docker パスを自動検出。POSIX は `fcntl`、Windows は `msvcrt` を使用し、`mcp_config.json` は `.sh` ラッパーを廃して `python3` 直接起動に変更 |
| `chrome-tab-group-ext` に `"key"` がない | Chrome はローカル絶対パスのハッシュから拡張 ID を算出するため、ユーザー名や OS が変わると ID が変動し毎回手作業でコピーが必要 | `manifest.json` に固定の RSA 公開鍵 `"key"` を埋め込み、全マシン共通の Extension ID を恒久的に固定 |

### 1. Chrome のパッケージ化されていない拡張機能の ID を恒久固定する

Chrome がパッケージ化されていない拡張機能の ID をどう決めているかは意外と知られていません。`manifest.json` に `"key"` がない場合、Chrome はディレクトリ絶対パスのハッシュを使います。しかし **DER 形式の RSA 公開鍵を Base64 エンコードして `"key"` へ書き込んでおくと、Chrome は公開鍵の SHA-256 先頭 16 バイト（`a-p` へマッピング）のみを参照する**ようになり、どの OS・どのディレクトリから読み込んでも常に同一の 32 文字 ID が生成されます。

```python
import base64, hashlib, subprocess

# 公開鍵のみを抽出して manifest.json に書き込み、秘密鍵はディスクに保存せず即破棄
priv = subprocess.check_output(["openssl", "genrsa", "2048"], stderr=subprocess.DEVNULL)
pub_der = subprocess.check_output(["openssl", "rsa", "-pubout", "-outform", "DER"], input=priv, stderr=subprocess.DEVNULL)
b64_key = base64.b64encode(pub_der).decode("ascii")
digest = hashlib.sha256(pub_der).hexdigest()[:32]
ext_id = "".join(chr(ord("a") + int(c, 16)) for c in digest)
print("EXT_ID =", ext_id)
print("PUB_KEY =", b64_key)
```

生成した `PUB_KEY` を `~/.gemini/chrome-tab-group-ext/manifest.json` の `"key"` フィールドへ貼り付け、`EXT_ID` も同ディレクトリの `extension_id` ファイルに保存してバックアップリポジトリへ含めます。これにより新しいマシンではディレクトリを 1 回読み込むだけで済み、拡張 ID を手でコピー＆ペーストする手間がなくなります。

### 2. macOS ネイティブ通知のインジェクション対策（`ask-question-state.py`）

細かいポイントですが、Python から `osascript` を呼んで macOS 通知を送る際、**タイトルや本文を f-string で AppleScript 文字列へ直接埋め込んではいけません**（プロジェクト名に引用符が入るだけで構文エラーやコマンドインジェクションの原因になります）。以下のように `on run argv` を使ってコマンドライン引数として渡すのが最も安全です。

```python
if sys.platform == "darwin":
    osascript = shutil.which("osascript")
    if osascript:
        script = "on run argv\ndisplay notification (item 2 of argv) with title (item 1 of argv)\nend run"
        subprocess.Popen(
            [osascript, "-e", script, title, body],
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            start_new_session=True, close_fds=True,
        )
```

---

## 5. 新規マシンのワンクリック初期構築（`init.sh`）と毎日の自動プッシュ

`sync.py restore` だけではまだ不十分です。新しいマシンをセットアップするときは、`git clone` のあと `./init.sh` を 1 回実行するだけで自動化できる工程をすべて終わらせたいところです。

{% mermaid %}
sequenceDiagram
    participant U as 開発者（新規マシン）
    participant I as ./init.sh
    participant S as sync.py restore
    participant N as npm ci (mcp-servers)
    participant D as systemd --user

    U->>I: ./init.sh
    I->>I: [1/5] python3/git/node/npm/jq/xdotool の環境チェック
    I->>S: [2/5] 設定復元、__HOME__/__NODE__ 展開、.zshrc 注入
    I->>I: [3/5] 0700 の secrets/ 作成と jira.env.example 配置
    I->>N: [4/5] 4 つの MCP ディレクトリで npm ci によるバージョン固定復元
    I->>D: [5/5] remote-control デーモンと毎日バックアップ timer を有効化
    I-->>U: 手動仕上げチェックリストを表示（agy ログイン / jira.env 記入 / 拡張機能読込）
{% endmermaid %}

`init.sh` は `--target DIR` と `--skip-npm` オプションを備えており、`/tmp` 配下の空ディレクトリで繰り返し復元リハーサルができるようにしています（**復元訓練をしていないバックアップは、バックアップしていないのと同じ**です）。

```bash
# 既存のローカルワークスペースとホスト名を持つ macOS マシンでの復元をシミュレート
python3 sync.py restore --target /tmp/test-cross-machine --node-bin /opt/homebrew/bin/node

# init.sh を 2 回実行して冪等性を確認（.zshrc に重複追記されず、権限 700/600/755 が正確であること）
./init.sh --target /tmp/test-restore --skip-npm
./init.sh --target /tmp/test-restore --skip-npm
```

仕上げとして、「2 週間も経つと手動プッシュを忘れる」という人間の弱点を `systemd --user` タイマーで仕組み化します。

```ini
# ~/.config/systemd/user/ai-env-backup.timer
[Unit]
Description=Daily backup of local AI/AGY environment

[Timer]
OnCalendar=*-*-* 20:30:00
RandomizedDelaySec=10m
Persistent=true

[Install]
WantedBy=timers.target
```

`Persistent=true` を付けておけば 20:30 にマシンの電源が落ちていても次回起動時に自動で補完実行されます。対になる `service` ユニットから `python3 .../sync.py push --quiet` を呼び出し、変更がなければ静かに終了コード 0 で終了し、ナレッジグラフやスクリプトに更新があり、かつセキュリティチェックを通過した場合のみ自動コミットして SSH でプッシュします。

{% note info %}
`systemd --user` の定期タスクを設定したら、**必ず一度 `systemctl --user start <service>` を手動実行して実地テストしてください**。`timer` 一覧に表示されただけで安心するのは禁物です。`systemd` のバックグラウンド環境変数は非常にクリーンなため、実際に 1 回通して初めて SSH 鍵、Git の author 情報、プッシュ経路がバックグラウンドでも正常に機能することを確認できます。
{% endnote %}

---

## シリーズナビゲーション

- 前の記事：[プロジェクト単位の `.agent/` 分離、デュアルプロトコル Hooks と読み取り専用 DB/Redis プラグイン実践](/ja/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)
- 次の記事：[マルチセッション並行 Chrome 操作の衝突防止：タブ所有権の分離、デスクトップ入力の排他ロックと第6の状態色実践](/ja/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)
- 目次：[Google Antigravity (AGY) エンジニアリング実践 · 目次](/ja/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 基礎シリーズ：[Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)
