---
title: "マルチセッション並行 Chrome 操作の衝突防止：タブ所有権の分離、デスクトップ入力の排他ロックと第6の状態色実践"
date: 2026-11-30 16:55:00
updated: 2026-11-30 16:55:00
tags:
  - Antigravity
  - Gemini
  - エンジニアリング実践
categories:
  - Antigravity 実践
series: antigravity-advanced
series_index: 5
description: "複数の agy セッションが共有 Chrome やデスクトップのキーボード・マウスを同時操作するとき、タブの誤終了・ウィンドウフォーカス奪取・入力衝突をどう防ぐか？CDP targetId ベースの双方向 MCP プロキシガードレール、物理デスクトップ入力のリース型排他ロック、そして 15 秒のフリッカー防止保持ウィンドウを備えた 🟠 第6のターミナルタイトル状態色を解説します。"
cover: /img/antigravity/adv-05-cover.webp
---

ここまでの記事で `agyr`、5色タイトルバー通知、Chrome MCP 遅延起動プロキシが一通り軌道に乗ると、すぐに新たな「嬉しい悩み」が出てきました。**今では日常的にターミナルを 3〜4 ペインに分割し、複数の `agy` セッションを並行稼働させています。**

各自が黙々とコードを編集しているうちは何の問題もありません。ところが、そのうち 2 つのセッションが同時にブラウザを操作し始めたり、どちらかが `xdotool` や `wmctrl` でデスクトップを動かし始めたりした瞬間、トラブルが立て続けに起きます。

1. **タブの踏み合い**：全セッションが同じデバッグ用 Chrome インスタンス（`127.0.0.1:9223`）を共有しているため、セッション B がうっかりセッション A のデバッグ中ページを誤ってクリック・遷移したり、閉じてしまったりすることがあります。
2. **ウィンドウフォーカスの強奪**：バックグラウンドのセッションが突然 `select_page(bringToFront=true)` を呼ぶと、Chrome ウィンドウがいきなり画面最前面に飛び出し、手元のタイピングが遮られます。
3. **誰が画面を操作しているか分からない**：ターミナルタイトルバーの 5 色ステータスインジケーター（🔴/🔵/🟡/🟣/🟢）では、コード実行も UI 操作もすべて `🟣` になるため、視界の端で見てもどのペインがブラウザやデスクトップを触っているのか区別できません。

本記事では、マルチセッション環境におけるブラウザ／デスクトップの並行制御を整備した全記録をまとめます。並行作業の効率を落とさず、**双方向 MCP プロキシによるタブ所有権の強制分離**、**字句解析ベースの Hook による物理キーボード／マウスのリース型排他ロック**、そして **15 秒のフリッカー防止保持ウィンドウ**を備えた第 6 の状態色 **`🟠`** をターミナルタイトルバーへ追加しました。

<!-- more -->

![マルチセッション Chrome タブ所有権分離、物理デスクトップ排他ロックおよび第6の状態色アーキテクチャ](/img/antigravity/adv-05-chrome-guard-architecture.webp)

---

## 1. まず境界を定める：なぜ Chrome にグローバル排他ロックを掛けないのか？

実装に入る前、3 つの候補アプローチの得失を比較しました。違いは明確です。

| 方式 | コア手法 | メリット | 致命的な弱点 |
| :--- | :--- | :--- | :--- |
| **グローバル Chrome 排他ロック** | Hook 側でファイルロックを取り、同時に 1 セッションしか Chrome MCP を呼べなくする | 実装が最もシンプル | セッション A が長い画面デバッグを走らせている間、セッション B が完全にブロックされ、Hook タイムアウトに引っかかりやすい |
| **セッションごとに独立 Chrome インスタンス** | セッションごとにデバッグポートと専用 Profile を動的割り当てする | 分離が最も徹底される | ログイン状態（Cookie）が毎回失われ、メモリ消費が何倍にも膨れ上がり、[第 2 回](/ja/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)のタブグループ拡張機能も意味を失う |
| **階層型並行ガード（最終採用）** | **Chrome は共有インスタンス＋プロキシ層のタブ所有権ガードレール＋フォーカス奪取抑止、物理キーボード／マウスはクロスセッションのリース型排他ロック** | 共有ログイン状態を維持しつつ真のマルチセッション並行動作、誤操作防止、追加メモリゼロ | 遅延起動スクリプトを双方向 JSON-RPC プロキシへ拡張する必要がある |

根底にある原則はシンプルです。**リソース単位で分離できるもの（ブラウザタブ）は徹底して並行分離し、本来的にマシン全体で一意な物理リソース（マウス、キーボード、ウィンドウフォーカス）だけを素直に直列ロックします。**

---

## 2. `chrome-devtools-mcp` のソースコードを読み、`pageId` 最大の落とし穴を回避する

最初、私は少し手を抜こうとしていました。`chrome-devtools-mcp` の `click`、`navigate_page`、`close_page` はいずれも明示的に `pageId` を受け取り、`--backgroundNewPages` も有効化済みです。ならば、その `pageId` を共有ロックファイルに記録しておけば済むのではないかと考えたのです。

念のため `chrome-devtools-mcp`（v1.14.0）の `McpContext.js` のソースコードを確認した瞬間、背筋が凍りました。**`pageId` はグローバル ID ではなく、各 MCP サブプロセスが 1 から独立してインクリメントするローカルカウンター（`let nextPageId = 1`）だったのです。**

つまり、こういう事態が起きます。
- セッション A とセッション B は、それぞれ別個の `chrome-devtools-mcp` サブプロセスを起動します。
- セッション A にとっての `pageId: 2` が管理画面でも、セッション B にとっての `pageId: 2` はドキュメントページかもしれません。
- ローカルな `pageId` をそのままプロセス横断の所有権登録に使うと、防御にならないばかりか関係ないタブをピンポイントで誤ブロックしてしまいます。

プロセスをまたいで一意かつ安定している識別子は、Chrome の **CDP**（Chrome DevTools Protocol、Chrome の低レベルデバッグプロトコル）の `GET http://127.0.0.1:9223/json/list` が返す **`targetId`** です。したがってマルチセッション分離では一段マッピングを挟む必要があります。**各プロキシプロセスがメモリ上で `local_page_id ↔ targetId` を管理し、ディスク上の共有ロックファイルにはグローバルな `targetId → owner_pid` だけを記録します。**

---

## 3. 遅延起動スクリプトを双方向 MCP プロキシへアップグレードする

[第 2 回](/ja/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)で作った `~/.gemini/bin/chrome-devtools-mcp-lazy.py` は、もともと単方向の stdin フォワーダーでした（初回の `tools/call` を検知して Chrome を起動し、stdout はそのまま継承パススルー）。MCP レスポンス内のページ一覧を読み取り、権限外操作を遮断できるようにするため、これを**双方向 JSON-RPC stdio プロキシ**へ拡張しました（メインスレッドが stdin を読み込み、バックグラウンドスレッド `pump_stdout` がサブプロセスの stdout を読み取る構成）。

マルチセッション並行ガードレールの全体シーケンスは次のとおりです。

{% mermaid %}
sequenceDiagram
    participant A as AGY セッション A (プロキシ PID 101)
    participant B as AGY セッション B (プロキシ PID 202)
    participant REG as .tab-owners.json (flock)
    participant CDP as Chrome CDP /json/list

    A->>CDP: new_page 呼び出し前にスナップショット before_ids を取得
    A->>CDP: 新規タブ作成後に差分を抽出 → targetId=T1
    A->>REG: ファイルロックを取得し T1 を登録 → owner_pid=101
    B->>CDP: list_pages でページ取得し local_id ↔ targetId をマッピング
    B->>REG: 所有権を照会し終了済み PID / 閉じたタブを自動クリーンアップ
    Note over B: レスポンスに注釈を付与：<br/>T1 [owned by another active session - DO NOT TOUCH]
    B->>B: モデルが T1 に click/close を試行 → プロキシが即座に isError: true で遮断
    Note over B: 下層の Chrome MCP に届く越権呼び出しは 0 件
{% endmermaid %}

実装の要点は 4 つに分かれ、すべて Python 標準ライブラリのみで完結させています（Linux/macOS は `fcntl.flock`、Windows は自動で `msvcrt.locking` へ切り替え）。

### 1. ファイルロック付き所有権テーブル＋ゾンビロックの自動クリーンアップ

共有の所有権テーブルはデバッグ用 Profile ディレクトリ（`~/.local/share/chrome-mcp-profile/.tab-owners.json`）に置き、`.tab-owners.lock` を組み合わせます。読み書きのたびに自動で 2 段階のクリーンアップを走らせます。
- `os.kill(pid, 0)` で所有プロセスの生存確認を行い、終了済みセッションのレコードを即時回収する。
- 現在の CDP `/json/list` のアクティブ一覧と突き合わせ、すでに閉じられたタブのエントリも同時に削除する。

### 2. `new_page` 差分登録＋`list_pages` のソフト＆ハード二段防御

- **所有権の登録**：`new_page` リクエストを受け取ったら実行前に `/json/list` を取得して `before_ids` を控えておき、成功レスポンスを受け取った後にもう一度取得して差分を取り、新規作成された `targetId` を正確に所有登録して自プロセスの `local_page_id` と紐付けます。
- **ソフト通知**：`pump_stdout` が `## Pages` を含むレスポンス本文を捕捉し、自セッションのタブには `[yours]`、他のアクティブセッションのタブには `[owned by another active session - DO NOT TOUCH]` を付与して、まずモデル自身が判別できるようにします。
- **ハード遮断**：もしモデルが注釈を無視して他セッション所有の `pageId` に対し `click`、`fill`、`navigate_page`、`close_page` などのツールを呼び出しても、プロキシ層がリクエストを短絡遮断して MCP エラーを返します。

```python
# chrome-devtools-mcp-lazy.py の中核インターセプト処理（マスク済み抜粋）
page_id = arguments.get("pageId")
if isinstance(page_id, int) and tool_name not in {"new_page", "list_pages"}:
    blocking_pid = registry.check_blocking_owner(page_id)
    if blocking_pid is not None:
        write_client(
            {
                "jsonrpc": "2.0",
                "id": msg.get("id"),
                "result": {
                    "isError": True,
                    "content": [
                        {
                            "type": "text",
                            "text": (
                                f"Blocked: pageId {page_id} is owned by another active AGY session "
                                f"(pid {blocking_pid}). Use one of your own tabs or call new_page to open a separate tab."
                            ),
                        }
                    ],
                },
            }
        )
        continue
```

{% note info %}
**「所有者なしタブ」はあえて許可する**：デバッグ用 Chrome で人間が手動で開いたタブ（先に手動ログインや認証コード／CAPTCHA 通過を済ませてから AGY に引き継ぐケースなど）は `.tab-owners.json` に所有 PID が登録されていないため、どのセッションからでも通常どおり操作できます。人間とエージェントの協調作業を妨げないための設計です。
{% endnote %}

### 3. `select_page` によるフォーカス奪取を抑止

`--backgroundNewPages` を有効にしていても、モデルがタブ切り替え時に `select_page` へ `bringToFront: true` を渡し、Chrome ウィンドウ全体を画面最前面へ引きずり出すことがあります。プロキシ層でこの引数を一律 `false` に書き換えます。

```python
allow_focus = os.environ.get("AGY_CHROME_ALLOW_FOCUS", "0") == "1"
if tool_name == "select_page" and not allow_focus and arguments.get("bringToFront"):
    arguments["bringToFront"] = False
    modified = True
```

どうしてもブラウザを強制的に最前面へ出したい特殊な場面では、一時的に環境変数 `AGY_CHROME_ALLOW_FOCUS=1` を設定すればそのまま通せます。

---

## 4. 物理デスクトップ入力の排他ロック：字句解析ベースの識別＋リース待機キュー

ブラウザタブは並行分離できますが、**物理マウス、キーボード、クリップボード、デスクトップウィンドウ制御コマンド**（`xdotool`、`ydotool`、`wmctrl`、`xclip`、`scrot`、`osascript`、`pyautogui`/`pynput` など）はマシン全体に 1 組しかありません。2 つのセッションが同時に送れば、カーソルも入力もめちゃくちゃになります。

そこで独立した Hook スクリプト `~/.gemini/config/hooks/ui-action-state.py` を新設し、「UI 操作の識別＋物理デスクトップ排他ロック＋タイトルバー状態の更新」を 1 本の軽量スクリプトに集約しました（1 回の呼び出し実測は約 **25 ms**）。

### 1. 字句解析によるコマンドヘッド判定で `grep xdotool` の誤検知を根絶

`CommandLine` に対して単純な部分文字列正規表現でマッチさせるのは厳禁です。さもないと、エージェントに `grep -n xdotool title.py` や `echo "xdotool"` を実行させただけで「デスクトップを操作中」と誤判定されてしまいます。

スクリプトでは `shlex.shlex(..., punctuation_chars=";&|(){}\n")` を使って文区切りごとにサブコマンドを切り出し、`env`、`sudo`、`timeout`、`nice` などのラッパー接頭辞を剥がした上で、**実際に実行される実行ファイル名だけ**を検査します（`bash -c "..."` や `python3 -c "import pyautogui; ..."` も再帰的に展開して判定します）。

```python
# 一致する例：
#   xdotool mousemove 100 200
#   env DISPLAY=:0 timeout 5 wmctrl -a Chrome
#   python3 -c "import pyautogui; pyautogui.click()"
#
# 誤検知ゼロで通過する例：
#   grep -n xdotool ~/.gemini/config/hooks/ui-action-state.py
#   echo "don't run xdotool"
```

### 2. 物理キーボード／マウスのリース型排他ロック（Chrome 呼び出しは待機なし）

- `chrome` / `browser` に該当：セッション単位の UI 状態ファイルだけを更新し、**ロックは取らず**マルチセッションでフルスピード並行実行。
- `desktop` に該当：`/tmp/agy-ui-action/desktop-input.lease` のリース（`.lock` ファイルロックで保護）を取得します。
  - ロックが空き／自セッションの再入／リースが 60 秒の TTL を超過（クラッシュ時のデッドロック防止）：即座に取得して実行を許可する。
  - 別セッションが使用中：バックオフしながら最大 **20 秒**待機し、取得できれば許可、タイムアウトした場合は `{"decision": "deny", "reason": "..."}` を返して少し後に再試行するよう促す。
  - `PostToolUse` と `Stop` の両 Hook でリースを自動解放する。

### 3. `hooks.json` に独立ブロックとして疎結合マウント

既存の `deny-docker` や `title-waiting-choice` には手を加えず、独立した `"title-ui-action"` ブロックを 1 つ追加するだけです。

```json
{
  "title-ui-action": {
    "PreToolUse": [
      {
        "matcher": ".*mcp.*|browser_.*|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ui-action-state.py start",
            "timeout": 25
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": ".*mcp.*|browser_.*|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ui-action-state.py end",
            "timeout": 5
          }
        ]
      }
    ],
    "Stop": [
      {
        "type": "command",
        "command": "python3 ~/.gemini/config/hooks/ui-action-state.py clear",
        "timeout": 5
      }
    ]
  }
}
```

ここでは意図的に `.*` での全ツールマッチを避け、高頻度な `read_file`、`edit_file`、`write_file` を対象外としています。`chrome-devtools` の `call_mcp_tool` を確実に捕捉しつつ、通常のコード編集テンポを落とさないためです。

---

## 5. 第6の状態色 `🟠` と 15 秒のフリッカー防止保持ウィンドウ

[第 1 回](/ja/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)で作った `~/.gemini/antigravity-cli/title.py` の 5 色ステータス表示を、今回正式に **6 色ステートマシン**へ拡張しました。

| 優先度 | ドット | 発火条件 | 意味（ひと目で介入要否が分かる） |
| :-: | :-: | :--- | :--- |
| 1 | `🔴` | `agent_state == "error"` | エラー発生、介入が必要 |
| 2 | `🔵` | `ask_question` フラグが存在し `idle` ではない | 選択式の意思決定待ち |
| 3 | `🟡` | `tool_confirmation_pending == true` | コマンド／ツールの承認待ち |
| 4 | **`🟠`** | **実行中かつ UI 操作ヒット（15 秒保持ウィンドウ含む）** | **このセッションがブラウザまたはデスクトップ画面を操作中** |
| 5 | `🟣` | `is_busy`（実行中／Subagent／バックグラウンドタスク） | 通常の思考・コード編集・コマンド実行 |
| 6 | `🟢` | `idle` | アイドル待機中 |

### なぜ 15 秒のフリッカー防止保持ウィンドウが必要なのか？

実際のブラウザ操作は「離散的なパルス状」になります。`click` 1 回の所要時間は 200 ms ほどで、そのあとモデルが 4 秒ほどスナップショットを読んで思考し、次に `fill` を 300 ms 実行する、といった具合です。

もし `PostToolUse` の終了と同時に状態ファイルを消してしまうと、タイトルバーが `🟠` と `🟣` の間で激しく点滅し、かえって視覚ノイズになってしまいます。

そこで状態遷移を 3 段階に分けました。
1. **`PreToolUse` (`start`)**：`{"active": true, "ts": now, "kind": "chrome"}` をアトミック書き込みし、即座に `🟠` へ切り替えます。
2. **`PostToolUse` (`end`)**：**ファイルは削除せず**、`{"active": false, "ts": now, "kind": "chrome"}` へアトミック更新します。`title.py` は `active: false` の状態でも **15 秒間** `🟠` を維持するため、連続したブラウザ操作中は安定したオレンジ色のまま点灯し、操作が止まって 15 秒経つと滑らかに `🟣` へ戻ります。
3. **スタック防止の二重セーフティネット**：
   - `active: true` が **180 秒**を超えた場合は異常滞留とみなして自動的に `🟣` へフォールバックします。
   - `Stop` Hook で状態ファイルを即時削除し、さらに `title.py` 側でも `idle`（`not is_busy`）を検知した時点で強制的に `🟢` を点灯させるため、「タスクが終わったのにオレンジ色のまま残る」事態は起きません。

```python
# title.py の中核判定ロジック
UI_HOLD_SECONDS = 15.0
UI_ACTIVE_STALE_SECONDS = 180.0

def is_ui_action_active(state_key: str) -> bool:
    state_file = UI_STATE_DIR / f"{state_key}.json"
    if not state_file.is_file():
        return False
    info = json.loads(state_file.read_text(encoding="utf-8"))
    age = time.time() - float(info["ts"])
    if age < -5.0:
        return False
    if info.get("active") is True:
        return age < UI_ACTIVE_STALE_SECONDS
    return age < UI_HOLD_SECONDS
```

---

## 6. 本番投入前に踏み抜いた 2 つの実地トラブル

コードを書き終えて「ぱっと見よさそう」で切り上げてはいけません。今回は 2 プロセス並行自動テストと実機での `agy -p` エンドツーエンド検証を用意したところ、見事に根の深い 2 つのバグをその場であぶり出せました。

### 落とし穴 1：`SIGTERM` 受信時にプロキシプロセスがハングし、ゾンビタブ所有権が残りかけた

2 プロセス自動テストでセッション A・B それぞれの実プロセス `chrome-devtools-mcp-lazy.py` を立ち上げた後、セッション B に `terminate()`（`SIGTERM` 送信）を呼んだところ、`subprocess.TimeoutExpired` でそのまま固まってしまいました。

原因は非常に典型的でした。
- プロキシ内の `forward_signal()` が `SIGTERM` をサブプロセスの `chrome-devtools-mcp` に転送しただけで、**メインスレッド自身は `sys.stdin.buffer.readline()` でブロッキング待機したまま**になっていました。
- テスト側の親プロセスがまだ stdin パイプを閉じていなかったためメインスレッドがいつまでも起きず、`finally:` 内の `registry.release_all_mine()` やサブプロセス回収処理にまったく到達できなかったのです。

修正はシンプルかつ明快です。`forward_signal` の末尾に `raise SystemExit(128 + signum)` を 1 行足してメインスレッドのブロッキング読み込みを強制中断させ、`finally` ブロックで所有権解放とサブプロセスの `wait(timeout=2.0)`＋`kill()` フォールバックを確実に実行させます。

```python
def forward_signal(signum: int, _frame: object) -> None:
    if proc.poll() is None:
        try:
            proc.send_signal(signum)
        except ProcessLookupError:
            pass
    raise SystemExit(128 + signum)
```

修正後に 2 プロセス並行テストを再実行すると、終了時間は一気にミリ秒単位まで縮み、`.tab-owners.json` の所有権レコードも瞬時に消えるようになりました。

### 落とし穴 2：`hooks.json` を更新した直後に同じセッションで自己テストしたら、状態色がまったく変わらない

4 つのファイルを修正し終え、そのまま**作業中だった現在のセッション**から `chrome-devtools` の `list_pages` を呼んでタイトルバーがオレンジになるのを待ったのですが、ピクリとも動かず `/tmp/agy-ui-action/` ディレクトリすら作られませんでした。

切り分けの結果、AGY CLI の重要な仕様を確認できました。**`hooks.json` と MCP プロキシプロセスは `agy` の起動時に読み込まれるため、すでに稼働中の古いセッションへ新しい Hook はホットリロードされません。**

検証方法は明快です。一時的な `AGY_UI_STATE_DIR` を指定して新規に `agy -p` セッションを立ち上げ、`list_pages` を 1 回呼び出したところ、以下の遷移を即座に観測できました。
- `PreToolUse` → `conv-<hash>.json` を書き込み（`active: true`）
- `PostToolUse` → `{"active": false, "ts": ..., "kind": "chrome"}` へ更新
- `Stop` → セッション終了時にファイルを自動削除、残留ゼロ

最後に一連の変更を[第 4 回](/ja/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)で構築した `sync.py push` でプライベート環境バックアップリポジトリへ同期しました。これでマシン移行や再構築を行っても、`./init.sh` 一発で丸ごと復元できます。

---

## まとめ

ここまで整備したことで、マルチペイン環境で `agy` CLI を並行稼働させる最後の弱点も埋まりました。

- **Chrome の真のマルチセッション並行動作**：共有ログイン状態を保ったまま、CDP `targetId`＋ファイルロックでタブ単位の所有権分離とハード遮断を実現しました。`bringToFront` によるフォーカス奪取を抑止しつつ、人間が手動で開いた所有者なしタブはそのまま操作できます。
- **物理デスクトップ入力の衝突防止**：字句解析ベースの判定で `grep` などの誤検知を排除し、クロスセッションのリース型排他ロックで自動待機・タイムアウト拒否・デッドロック防止 TTL を実装しました。
- **ターミナルタイトルでひと目識別**：第 6 の状態色 **`🟠`** と 15 秒のフリッカー防止保持ウィンドウを追加し、分割ペインの中で誰が思考中（`🟣`）で、誰が判断待ち（`🔵`）で、誰がブラウザやデスクトップを動かしているのか（`🟠`）を視界の端だけで把握できるようになりました。

---

## シリーズナビゲーション

- 前の記事：[ローカル AGY 環境のバックアップ、クロスプラットフォーム対応と新規マシンへのワンクリック構築実践](/ja/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
- 次の記事：[ローカル設定からマルチホスト運用へ：超高速 Stop ゲート、3プラグイン分割とホスト別オンオフ実践](/ja/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)
- 目次：[Google Antigravity (AGY) エンジニアリング実践 · 目次](/ja/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 基礎シリーズ：[Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)
