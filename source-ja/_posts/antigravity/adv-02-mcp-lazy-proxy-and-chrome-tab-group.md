---
title: "MCP 遅延起動プロキシと Chrome セッションタブグループ：ブラウザ・コンテナのオンデマンド起動とタブ自動整理の実践"
date: 2026-11-28 17:35:00
updated: 2026-11-28 17:35:00
tags:
  - Antigravity
  - Gemini
  - エンジニアリング実践
categories:
  - Antigravity 実践
series: antigravity-advanced
series_index: 2
description: "agy CLI に Chrome DevTools と Jira Docker MCP を設定した際の起動リソース浪費を解消：2種類の Python stdio 遅延起動プロキシでコールドスタート負荷をゼロに抑え、GetConversation RPC と自作 MV3 拡張機能でセッションタイトルごとのタブ自動グループ化を実現します。"
cover: /img/antigravity/adv-02-cover.webp
---

`agy` にグローバル MCP を一通り設定すると、すぐに現実的な 2 つの副作用へ直面します。

1. **セッションを開いただけで裏のリソースが一気に跳ね上がる**：`mcp_config.json` に `chrome-devtools-mcp` や `docker run ... mcp-atlassian` をそのまま登録しておくと、Go のユニットテストを 2 行直すだけでブラウザも Jira も触らないセッションなのに、起動のたびにデバッグ版 Chrome が立ち上がったり Docker コンテナが起動したりします。ペインを 4〜5 枚同時に開いた瞬間、メモリもコンテナ一覧も一気に膨れ上がります。
2. **マルチセッションで 1 つのデバッグ Chrome を共有すると、タブバーがカオスになる**：せっかく Chrome を単一インスタンス共有へ集約しても、並行する 3 つのセッションが同じウィンドウへ次々と `new_page` を開くため、十数枚の `localhost`・Swagger・エラー画面が入り混じり、どのタブがどのセッションのものか判別できず閉じることすら怖くなります。

本記事では、自分のマシンで実際に稼働させている解決策を丸ごと紹介します。サードパーティ依存ゼロの 2 本の Python stdio プロキシでコールドスタート負荷を根こそぎ消し、さらに 70 行の RPC スクリプトと極小の Chrome MV3 拡張機能を組み合わせて、各 AGY セッションが開いたタブを自動的にセッションタイトル名のタブグループへ振り分けます。

<!-- more -->

![MCP 遅延起動 stdio プロキシと Chrome セッションタブグループ連携アーキテクチャ](/img/antigravity/adv-02-lazy-mcp-architecture.webp)

---

## 1. 重い MCP サーバーの2つの遅延起動戦略を切り分ける

最初に混同しやすい点を整理しておきます。[基礎シリーズ第8回](/ja/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) で解説した Antigravity 標準の Lazy Loading は **Schema の遅延ロード**（プロンプトのトークン消費を抑える仕組みであり、MCP プロセス自体はセッション開始時に起動します）です。対して本記事で作るプロキシは **プロセス／コンテナ単位の遅延起動**（メモリ、デバッグ Chrome インスタンス、Docker コンテナの起動コストそのものを省く仕組み）です。

グローバルの `~/.gemini/config/mcp_config.json` には普段使う 4 つのサーバーを登録しています。このうち `context7` と `memory` は極めて軽量なローカル Node プロセスなのでそのまま直接起動し、本当にリソースを消費する `chrome-devtools` と `jira-internal` だけをプロキシ経由にします。

```json
{
  "mcpServers": {
    "chrome-devtools": {
      "command": "/home/user/.gemini/bin/chrome-devtools-mcp.sh"
    },
    "context7": {
      "command": "/home/user/.gemini/mcp-servers/context7/node_modules/.bin/context7-mcp"
    },
    "jira-internal": {
      "command": "/home/user/.gemini/bin/jira-mcp.sh"
    },
    "memory": {
      "command": "/home/user/.gemini/mcp-servers/memory/node_modules/.bin/mcp-server-memory",
      "env": {
        "MEMORY_FILE_PATH": "/home/user/.gemini/memory/knowledge-graph.jsonl"
      }
    }
  }
}
```

同じ遅延起動でも両者はボトルネックが異なるため、**2 種類の異なるプロキシ方式**を使い分けています。

| サービス | 本当にリソースを消費する箇所 | プロキシ戦略 |
| :--- | :--- | :--- |
| `chrome-devtools` | `chrome-devtools-mcp` 本体は軽く、重いのは接続先の **Chrome インスタンス** | **透過パススルー型プロキシ**：先に `chrome-devtools-mcp --browserUrl=...` だけを起動し、ハンドシェイクと `tools/list` はそのまま透過；`tools/call` を検知した瞬間にだけ独立デバッグ Chrome の稼働を確認し、必要ならオンデマンド起動する |
| `jira-internal` | サーバー全体が **Docker コンテナ**上で動くため、`tools/list` に 1 回答えるだけでも `docker run` が走ってしまう | **ローカルハンドシェイク型プロキシ**：`initialize`・`ping`・`tools/list`・`notifications/*` を純 Python のプロキシ自身で即答；最初の `tools/call` を受け取った時点で初めてコンテナを起動し、ハンドシェイクを透過リプレイする |

2 つの方式のリクエスト経路を比較すると次のようになります。

{% mermaid %}
flowchart LR
    CLI["agy CLI"] --> P1["chrome-devtools-mcp-lazy.py"]
    P1 -- "initialize / tools/list" --> MCP1["chrome-devtools-mcp<br/>(Chrome 未接続)"]
    P1 -- "初回 tools/call" --> LOCK["flock .launch.lock + 9223 番ポート確認"]
    LOCK --> CHR["systemd-run で独立 Chrome を起動<br/>(マルチセッション共有)"]
    CHR -.-> MCP1

    CLI --> P2["jira-mcp-lazy.py"]
    P2 -- "initialize / ping / tools/list" --> MEM["Python がローカルで即答<br/>(Docker プロセスゼロ)"]
    P2 -- "初回 tools/call" --> DKR["docker run --rm -i<br/>initialize をリプレイ後はそのまま透過"]
{% endmermaid %}

---

## 2. Chrome DevTools 遅延起動プロキシ（`chrome-devtools-mcp-lazy.py`）

まず薄いシェルのエントリポイント `~/.gemini/bin/chrome-devtools-mcp.sh` を挟みます（パス固定と引数転送をしやすくするためです）。

```bash
#!/usr/bin/env bash
set -euo pipefail
exec python3 /home/user/.gemini/bin/chrome-devtools-mcp-lazy.py "$@"
```

本体ロジックは `~/.gemini/bin/chrome-devtools-mcp-lazy.py` です。この 170 行を書く過程で典型的な 4 つの落とし穴を踏んでおり、すべてコード側でガードしています。

1. **ローカルポート疎通確認では必ずプロキシ環境変数を迂回する**：開発マシンでは `HTTP_PROXY` / `ALL_PROXY` が設定されているのが普通です。`urllib.request` で `http://127.0.0.1:9223/json/version` を叩くとプロキシへ誤転送されて 502 が返り、Chrome が起動していないと誤認して多重起動ループに陥ります。低レベルの `http.client.HTTPConnection("127.0.0.1", 9223)` を使えばプロキシ設定を完全に無視できます。
2. **ファイルロックで並行二重起動を防ぐ**：2 つのセッションが同時にブラウザ操作を始めると、ロックなしでは同じ `--user-data-dir` を奪い合って片方の Chrome がクラッシュします。`fcntl.flock` で `<PROFILE_DIR>/.launch.lock` をロック（15 秒タイムアウト）し、ロック取得後にもう一度 `is_ready()` で二重チェックします。
3. **`systemd-run --user --collect` で CLI のライフサイクルから切り離す**：プロキシの通常の子プロセスとして Chrome を起動すると、あるターミナルを閉じた際にプロセスグループごと `SIGHUP` で巻き込まれ、別セッションのデバッグ接続が切れてしまいます。ユーザー領域の `systemd-run --user --unit=agy-debug-chrome --collect` へ委譲するのを優先し、`systemd-run` がない環境でのみ `start_new_session=True` へフォールバックします。
4. **専用の `--user-data-dir` を必ず分離する**：普段使いのブラウザのデフォルト Profile を流用してはいけません。既存インスタンスが起動中だと Chrome は `--remote-debugging-port` を無視してしまいます。

完全な実装は次のとおりです（パスのみマスク済み）。

```python
#!/usr/bin/env python3
"""Lazy-launch stdio proxy for chrome-devtools-mcp."""
import errno, fcntl, http.client, json, os, shutil, signal, subprocess, sys, time

HOST = "127.0.0.1"
PORT = int(os.environ.get("AGY_CHROME_DEBUG_PORT", "9223"))
URL = f"http://{HOST}:{PORT}"
PROFILE_DIR = os.environ.get(
    "AGY_CHROME_PROFILE_DIR",
    os.path.join(os.path.expanduser("~"), ".local", "share", "chrome-mcp-profile"),
)
LOCK_FILE = os.path.join(PROFILE_DIR, ".launch.lock")
CHROME_BIN = os.environ.get("AGY_CHROME_BIN", "/usr/bin/google-chrome")
MCP_BIN = os.environ.get(
    "AGY_CHROME_MCP_BIN",
    os.path.expanduser("~/.gemini/mcp-servers/chrome-devtools/node_modules/.bin/chrome-devtools-mcp"),
)


def is_ready() -> bool:
    """Directly probe local CDP endpoint, bypassing any proxy env vars."""
    conn = None
    try:
        conn = http.client.HTTPConnection(HOST, PORT, timeout=1.0)
        conn.request("GET", "/json/version")
        resp = conn.getresponse()
        resp.read()
        return resp.status == 200
    except OSError:
        return False
    finally:
        if conn is not None:
            conn.close()


def acquire_lock(fd: int, timeout_s: float = 15.0) -> bool:
    deadline = time.monotonic() + timeout_s
    while True:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return True
        except OSError as exc:
            if exc.errno not in (errno.EACCES, errno.EAGAIN) or time.monotonic() >= deadline:
                return False
            time.sleep(0.1)


def launch_chrome() -> None:
    chrome_args = [
        CHROME_BIN,
        f"--remote-debugging-address={HOST}",
        f"--remote-debugging-port={PORT}",
        f"--user-data-dir={PROFILE_DIR}",
        "--no-first-run",
        "--no-default-browser-check",
    ]
    launched = False
    if shutil.which("systemd-run") and (
        os.environ.get("DBUS_SESSION_BUS_ADDRESS") or os.environ.get("XDG_RUNTIME_DIR")
    ):
        res = subprocess.run(
            ["systemd-run", "--user", "--unit=agy-debug-chrome", "--collect", *chrome_args],
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            close_fds=True, check=False,
        )
        launched = res.returncode == 0
    if not launched:
        subprocess.Popen(
            chrome_args,
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            start_new_session=True, close_fds=True,
        )


def ensure_chrome() -> None:
    if os.environ.get("AGY_NO_AUTO_CHROME", "0") == "1" or is_ready():
        return
    os.makedirs(PROFILE_DIR, exist_ok=True)
    lock_fd = os.open(LOCK_FILE, os.O_CREAT | os.O_RDWR, 0o600)
    try:
        if not acquire_lock(lock_fd, timeout_s=15.0):
            return
        if not is_ready():
            launch_chrome()
            for _ in range(40):
                if is_ready():
                    break
                time.sleep(0.25)
    finally:
        try:
            fcntl.flock(lock_fd, fcntl.LOCK_UN)
        except OSError:
            pass
        os.close(lock_fd)


def needs_browser(raw_line: bytes) -> bool:
    if b"tools/call" not in raw_line:
        return False
    try:
        msg = json.loads(raw_line)
    except (ValueError, UnicodeDecodeError):
        return False
    if isinstance(msg, dict):
        return msg.get("method") == "tools/call"
    if isinstance(msg, list):
        return any(isinstance(item, dict) and item.get("method") == "tools/call" for item in msg)
    return False


def main() -> int:
    cmd = [
        MCP_BIN,
        f"--browserUrl={URL}",
        "--categoryExtensions",
        "--backgroundNewPages",
        "--no-usage-statistics",
        "--no-performance-crux",
        *sys.argv[1:],
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    def forward_signal(signum: int, _frame: object) -> None:
        if proc.poll() is None:
            try:
                proc.send_signal(signum)
            except ProcessLookupError:
                pass
        raise SystemExit(128 + signum)

    for sig in (signal.SIGTERM, signal.SIGINT, signal.SIGHUP):
        signal.signal(sig, forward_signal)

    assert proc.stdin is not None
    try:
        while True:
            line = sys.stdin.buffer.readline()
            if not line:
                break
            if needs_browser(line):
                ensure_chrome()
            try:
                proc.stdin.write(line)
                proc.stdin.flush()
            except BrokenPipeError:
                break
    finally:
        try:
            proc.stdin.close()
        except OSError:
            pass
    return proc.wait()


if __name__ == "__main__":
    raise SystemExit(main())
```

{% note info %}
**発展に関する補足**：上記のシグナルハンドラにはすでに `raise SystemExit(128 + signum)` を補完済みで、`SIGTERM` 受信後にブロッキング中の `sys.stdin.buffer.readline()` で固まる問題を回避しています。マルチターミナルで同じデバッグ Chrome を並行利用する場合は、続けて [#5 マルチセッション Chrome ガードレールとオレンジ UI 状態](/ja/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) もご覧ください。このプロキシを CDP `targetId` ベースの双方向誤操作防止ガードレールへ拡張する手順を解説しています。
{% endnote %}

あわせて起動フラグの便利なオプションを 2 つ補足しておきます。
- `--backgroundNewPages`：Agent が裏で新しいタブを開いても、デスクトップのフォーカスを毎回強制的に奪わなくなります；
- `--categoryExtensions`：拡張機能管理系ツールを有効化し、デバッグ Chrome 上で自作のローカル拡張機能をリロードしやすくします。

---

## 3. Jira Docker MCP のローカルハンドシェイク型プロキシ（`jira-mcp-lazy.py`）

Jira MCP には `ghcr.io/sooperset/mcp-atlassian` イメージを使っています（`@sha256` ダイジェストを固定し、`READ_ONLY_MODE=true` と `ENABLED_TOOLS=jira_get_issue,jira_search` の 2 つのハード境界を設定して、Agent が本番チケットを絶対に書き換えられないようにしています）。

課題は、これを `mcp_config.json` に置いただけで `agy` 起動直後に MCP ディスカバリ（`initialize` → `notifications/initialized` → `tools/list`）が走り、セッション終了までコンテナが常駐してしまう点でした。

解決策として、ディスカバリ段階のプロトコル応答をすべて Python プロキシ内でローカル完結させます。

- クライアントから届いた `initialize.params`（`protocolVersion` や `capabilities` を含む）を保持しつつ、ローカルで組み立てた `initialize` 応答を即座に返す；
- `tools/list` には事前に記録しておいた `jira_get_issue` と `jira_search` の JSON Schema を即答し、`resources/list` や `prompts/list` には空配列を返す；
- 実際の業務呼び出し（`tools/call` など）が初めて届いたタイミングで `ensure_backend()` を呼び出して Docker コンテナを起動し、**保持していた `initialize` を内部 ID `__agy_jira_lazy_init__` でコンテナへリプレイ**、応答を確認してから `notifications/initialized` を送る；
- ハンドシェイク完了後はデーモンスレッド `_pump_stdout` を起動してコンテナ出力を継続的に `agy` へ流し、メインループは以降バイト列をそのままパススルーするため、毎行 `json.loads` を回すオーバーヘッドもなくなります；
- 終了時はコンテナの `stdin` を閉じて `wait(5)` → `terminate()` → `kill()` の順で停止し、`docker run --rm` と組み合わせてゾンビコンテナを残さず確実に回収します。

コア実装の抜粋です（100 行近くある `TOOLS` の静的 Schema 定義は省略しています。実際に使う際はコンテナへ 1 度 `tools/list` を投げてそのままコピーすれば済みます）。

```python
#!/usr/bin/env python3
"""Lazy-launch stdio MCP proxy for jira-internal (mcp-atlassian Docker container)."""
import json, os, shlex, signal, subprocess, sys, threading

JIRA_ENV_PATH = os.environ.get(
    "AGY_JIRA_ENV_FILE",
    os.path.join(os.path.expanduser("~"), ".gemini", "secrets", "jira.env"),
)
JIRA_IMAGE = os.environ.get(
    "AGY_JIRA_IMAGE",
    "ghcr.io/sooperset/mcp-atlassian@sha256:5b7c9b64d4eb3210cab74be8bf3e6aeea9ed14f3042dc59ba5c5287bd4dbe466",
)
DOCKER_BIN = os.environ.get("AGY_DOCKER_BIN", "/usr/bin/docker")
INIT_INTERNAL_ID = "__agy_jira_lazy_init__"

# 読み取り専用ツール Schema（jira_get_issue / jira_search）を事前定義し、コンテナのコールドスタートを回避
TOOLS = [
    {"name": "jira_get_issue", "description": "Get details of a specific Jira issue.", "inputSchema": {"type": "object", "required": ["issue_key"], "properties": {"issue_key": {"type": "string"}}}},
    {"name": "jira_search", "description": "Search Jira issues using JQL.", "inputSchema": {"type": "object", "required": ["jql"], "properties": {"jql": {"type": "string"}}}},
]

WRITE_LOCK = threading.Lock()


def write_client(raw_line: bytes) -> None:
    with WRITE_LOCK:
        sys.stdout.buffer.write(raw_line)
        sys.stdout.buffer.flush()


def send_json(obj: dict) -> None:
    write_client((json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8"))


def backend_command() -> list[str]:
    if not os.access(JIRA_ENV_PATH, os.R_OK):
        raise RuntimeError(f"Jira credentials file is missing or unreadable: {JIRA_ENV_PATH}")
    return [
        DOCKER_BIN, "run", "--rm", "-i",
        "--env-file", JIRA_ENV_PATH,
        "-e", "READ_ONLY_MODE=true",
        "-e", "ENABLED_TOOLS=jira_get_issue,jira_search",
        JIRA_IMAGE,
    ]


class LazyJiraProxy:
    def __init__(self) -> None:
        self.proc: subprocess.Popen[bytes] | None = None
        self.reader_thread: threading.Thread | None = None
        self.init_params: dict = {
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": {"name": "antigravity-lazy-proxy", "version": "1.0.0"},
        }

    def handle_local(self, msg: dict) -> bool:
        method, req_id = msg.get("method"), msg.get("id")
        if method == "initialize":
            if isinstance(msg.get("params"), dict):
                self.init_params = msg["params"]
            proto = self.init_params.get("protocolVersion") or "2024-11-05"
            if req_id is not None:
                send_json({
                    "jsonrpc": "2.0", "id": req_id,
                    "result": {
                        "protocolVersion": proto,
                        "capabilities": {"tools": {}},
                        "serverInfo": {"name": "jira-internal-lazy", "version": "1.0.0"},
                    },
                })
            return True
        if method == "ping":
            if req_id is not None:
                send_json({"jsonrpc": "2.0", "id": req_id, "result": {}})
            return True
        if method == "tools/list":
            if req_id is not None:
                send_json({"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}})
            return True
        if method in ("resources/list", "resources/templates/list", "prompts/list"):
            key = {"resources/list": "resources", "resources/templates/list": "resourceTemplates", "prompts/list": "prompts"}[method]
            if req_id is not None:
                send_json({"jsonrpc": "2.0", "id": req_id, "result": {key: []}})
            return True
        return isinstance(method, str) and method.startswith("notifications/") and req_id is None

    def ensure_backend(self) -> None:
        if self.proc is not None and self.proc.poll() is None:
            return
        proc = subprocess.Popen(backend_command(), stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        assert proc.stdin is not None and proc.stdout is not None

        # 内部 ID で initialize をリプレイし、コンテナの応答を消化してから notifications/initialized を送信
        init_req = {"jsonrpc": "2.0", "id": INIT_INTERNAL_ID, "method": "initialize", "params": self.init_params}
        proc.stdin.write((json.dumps(init_req, separators=(",", ":")) + "\n").encode("utf-8"))
        proc.stdin.flush()

        while True:
            line = proc.stdout.readline()
            if not line:
                raise RuntimeError(f"jira-internal backend exited during initialize (rc={proc.wait()})")
            try:
                resp = json.loads(line)
            except (ValueError, UnicodeDecodeError):
                continue
            if isinstance(resp, dict) and resp.get("id") == INIT_INTERNAL_ID:
                if "error" in resp:
                    raise RuntimeError(f"jira-internal initialize failed: {resp['error']}")
                break

        inited = {"jsonrpc": "2.0", "method": "notifications/initialized"}
        proc.stdin.write((json.dumps(inited, separators=(",", ":")) + "\n").encode("utf-8"))
        proc.stdin.flush()

        self.proc = proc
        self.reader_thread = threading.Thread(target=self._pump_stdout, args=(proc,), daemon=True)
        self.reader_thread.start()

    @staticmethod
    def _pump_stdout(proc: subprocess.Popen[bytes]) -> None:
        assert proc.stdout is not None
        try:
            for line in iter(proc.stdout.readline, b""):
                write_client(line)
        except OSError:
            pass
```

このプロキシを入れてからは、コードを書くだけの `agy` セッションを 10 個開いてもホストの `docker ps` に Jira コンテナは 1 つも現れません。チケットを調べたいときだけ初回の `jira_get_issue` で約 1.5 秒かけてコンテナが立ち上がり、同一セッション内の 2 回目以降は常駐接続のまま瞬時に応答が返ります。

{% note info %}
MCP イメージのアップグレードに伴いツール引数が変わった場合は、プロキシ側の `TOOLS` 定義も同期してください。もっとも、読み取り専用の検索ツールを 2 つだけ公開している Jira サービスであれば、Schema は何か月も変わらないためメンテナンスコストはほぼゼロです。
{% endnote %}

---

## 4. マルチセッション共有 Chrome：AGY セッションタイトルによるタブ自動グループ化

Chrome を 9223 番ポートの単一インスタンスへ集約すると、次に解決すべきなのが「マルチセッション間でタブがごちゃ混ぜになる」問題です。

Chrome 標準の `chrome.tabGroups` API はブラウザ拡張機能からしか呼べず、CDP プロトコル単体ではタブグループを作成できません。この制約を踏まえて次の 3 パーツへ分解したところ、驚くほどすっきり収まりました。

1. **現在の AGY セッションタイトルを取得するスクリプト**（`session-tab-url.py`）
2. **デバッグ Chrome に入れる 50 行 JS の MV3 拡張機能**（`~/.gemini/chrome-tab-group-ext/`）
3. **Agent がタブを開く前に必ずラッパースクリプトを通すグローバル Skill**（`~/.gemini/config/skills/browser-tab-group/SKILL.md`）

全体のインタラクションシーケンスは次のとおりです。

{% mermaid %}
sequenceDiagram
    participant A as Antigravity セッション
    participant S as session-tab-url.py
    participant LS as ローカル LS (GetConversation)
    participant MCP as chrome-devtools MCP
    participant EXT as MV3 拡張機能 (group.html)

    A->>S: --url "https://example.com"
    S->>LS: POST /product.v1.ConversationService/GetConversation
    LS-->>S: annotations.title (フォールバック: state.summary)
    S-->>A: chrome-extension://<ext_id>/group.html?group=<title>&url=<target>
    A->>MCP: new_page(url="chrome-extension://...")
    MCP->>EXT: 拡張機能の中継ページを開く
    EXT->>EXT: chrome.tabGroups.query(title) で既存グループを再利用または新規作成・色分け
    EXT->>EXT: ^https?:// を検証したうえで chrome.tabs.update で目的ページへ遷移
{% endmermaid %}

### 1. 現在のセッションタイトルを取得して中継 URL を組み立てる（`session-tab-url.py`）

`agy` はコマンド実行時に `ANTIGRAVITY_LS_ADDRESS`・`ANTIGRAVITY_CSRF_TOKEN`・`ANTIGRAVITY_CONVERSATION_ID` の 3 つの環境変数を注入します。これらを使ってローカルの Connect-RPC エンドポイント `ConversationService/GetConversation` を叩き、優先して `annotations.title` を取得、空であれば `state.summary` にフォールバックします。

```python
#!/usr/bin/env python3
"""Print the current Antigravity conversation title (or a tab-grouper redirect URL)."""
import json, os, sys, urllib.parse, urllib.request


def get_session_title():
    addr = os.environ.get("ANTIGRAVITY_LS_ADDRESS", "").strip()
    csrf = os.environ.get("ANTIGRAVITY_CSRF_TOKEN", "").strip()
    conv_id = os.environ.get("ANTIGRAVITY_CONVERSATION_ID", "").strip()
    if not (addr and csrf and conv_id):
        raise RuntimeError(
            "Missing Antigravity conversation env vars "
            "(ANTIGRAVITY_LS_ADDRESS / ANTIGRAVITY_CSRF_TOKEN / ANTIGRAVITY_CONVERSATION_ID)."
        )
    req = urllib.request.Request(
        f"http://{addr}/product.v1.ConversationService/GetConversation",
        data=json.dumps({"conversationId": conv_id}).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Connect-Protocol-Version": "1",
            "x-antigravity-csrf-token": csrf,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=3) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        raise RuntimeError(
            f"Failed to resolve conversation title via GetConversation ({exc}). "
            "If blocked by sandbox (e.g., HTTP 403 / connection refused), "
            "rerun this command outside the sandbox."
        ) from exc
    title = (data.get("annotations") or {}).get("title") or ""
    summary = (data.get("state") or {}).get("summary") or ""
    picked = title.strip() or summary.strip()
    if not picked:
        raise RuntimeError(f"Conversation {conv_id} has neither annotations.title nor state.summary.")
    return picked


def main():
    try:
        title = get_session_title()
    except RuntimeError as exc:
        print(str(exc), file=sys.stderr)
        return 1
    if len(sys.argv) >= 3 and sys.argv[1] == "--url":
        ext_id = os.environ.get("AGY_TAB_GROUP_EXT_ID", "").strip()
        if not ext_id:
            cfg = os.path.expanduser("~/.gemini/chrome-tab-group-ext/extension_id")
            if os.path.isfile(cfg):
                with open(cfg, encoding="utf-8") as f:
                    ext_id = f.read().strip()
        if not ext_id:
            print("Missing extension_id", file=sys.stderr)
            return 1
        query = urllib.parse.urlencode({"group": title, "url": sys.argv[2]})
        print(f"chrome-extension://{ext_id}/group.html?{query}")
        return 0
    print(title)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

### 2. 極小 MV3 拡張機能（`manifest.json` + `group.html` + `group.js`）

拡張機能一式を `~/.gemini/chrome-tab-group-ext/` に配置し、デバッグ Chrome の `chrome://extensions` でデベロッパーモードをオンにして 1 度読み込み、生成された拡張機能 ID を同じディレクトリの `extension_id` ファイルに保存しておきます。

{% note info %}
同じパッケージ化していない拡張機能を別マシンでも完全に同一の拡張機能 ID で維持したい（マシンごとに `extension_id` を控える手間を省きたい）場合は、`manifest.json` に `"key"` フィールドを固定できます。生成手順は [#4 クロスプラットフォーム環境バックアップとワンクリック構築](/ja/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/) で解説しています。
{% endnote %}

`manifest.json` に必要な権限は最小限の 2 つだけです。

```json
{
  "manifest_version": 3,
  "name": "Antigravity Session Tab Grouper",
  "version": "1.0.0",
  "description": "Group tabs opened by Antigravity CLI sessions using the current conversation title.",
  "permissions": ["tabs", "tabGroups"]
}
```

`group.html` は中継ページとしてステータス要素を 1 つ置き、`group.js` を読み込みます（MV3 ではインラインスクリプトが禁止されています）。

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Grouping Tab...</title>
  </head>
  <body>
    <p id="status">Grouping tab...</p>
    <script src="group.js"></script>
  </body>
</html>
```

`group.js` の処理は 4 ステップです。タイトルから決定的なハッシュで色を選び → 現在のウィンドウ内に同名タブグループがあるか検索し → あれば合流・なければ新規作成 → `^https?://` のみリダイレクトを許可します（`javascript:` や `file://` への不正遷移を防止するためです）。

```javascript
const COLORS = ["blue", "cyan", "green", "yellow", "orange", "pink", "purple", "red", "grey"];

function pickColor(name, explicit) {
  if (explicit && COLORS.includes(explicit)) return explicit;
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return COLORS[hash % COLORS.length];
}

async function run() {
  const statusEl = document.getElementById("status");
  const params = new URLSearchParams(window.location.search);
  const groupName = (params.get("group") || "Antigravity").trim().slice(0, 80);
  const targetUrl = (params.get("url") || "").trim();
  const color = pickColor(groupName, (params.get("color") || "").trim());

  const tab = await chrome.tabs.getCurrent();
  if (!tab || typeof tab.id !== "number") throw new Error("Cannot resolve current tab.");

  const existing = await chrome.tabGroups.query({ windowId: tab.windowId, title: groupName });
  if (existing.length > 0) {
    await chrome.tabs.group({ groupId: existing[0].id, tabIds: [tab.id] });
  } else {
    const groupId = await chrome.tabs.group({ tabIds: [tab.id] });
    await chrome.tabGroups.update(groupId, { title: groupName, color });
  }

  if (/^https?:\/\//i.test(targetUrl)) {
    statusEl.textContent = `Grouped into "${groupName}", redirecting...`;
    await chrome.tabs.update(tab.id, { url: targetUrl });
  } else {
    statusEl.textContent = `Grouped into "${groupName}".`;
  }
}

run().catch((err) => {
  const statusEl = document.getElementById("status");
  if (statusEl) statusEl.textContent = `Tab group error: ${err?.message || err}`;
});
```

### 3. グローバル Skill で運用ルールとエッジケースを固定する（`SKILL.md`）

スクリプトと拡張機能を用意しただけでは Agent が自発的に使ってくれないため、グローバル Skill `~/.gemini/config/skills/browser-tab-group/SKILL.md` を配置し、実戦で踏んだエッジケースをルールとして明文化しています。

```markdown
---
name: browser-tab-group
description: >-
  Use this skill whenever opening a new browser tab with the chrome-devtools
  MCP (new_page) or starting browser automation/debugging in Chrome. Ensures
  every tab opened by this Antigravity session is placed into a single Chrome
  tab group named after the current Antigravity conversation title.
---

# Browser Session Tab Grouping

1. **Always wrap `new_page` URLs through the local tab-grouper helper**:
   python3 ~/.gemini/config/skills/browser-tab-group/scripts/session-tab-url.py --url "<target-url>"
   - If the terminal sandbox blocks `GetConversation`, rerun **only** that helper command outside the sandbox.
   - Never fall back to the workspace directory name or pass `<target-url>` directly to `new_page`.

2. **One tab group per conversation**:
   - First tab creates and names the group; subsequent tabs join the same group automatically.
   - Reuse an existing tab in this session's group via `navigate_page` when a new tab is unnecessary.

3. **Wait for redirect before interacting**:
   - Verify via `list_pages` or `take_snapshot` that the tab has left `group.html` before clicking or filling.

4. **Edge cases**:
   - Do not combine `chrome-extension://` URLs with `isolatedContext`; isolated browser contexts cannot run the local extension.
```

実際に運用して踏んだ 3 つの落とし穴は、特に意識しておく価値があります。

- **サンドボックスによるローカルループバック遮断**：ターミナルサンドボックスを有効にするとローカルポートへのアクセスがデフォルトで拒否されるため、`session-tab-url.py` の `GetConversation` 呼び出しが弾かれます。スクリプトのエラーメッセージに「この補助コマンドだけをサンドボックス外で再実行すること」と明記し、**Agent が手抜きしてワークスペースディレクトリ名へフォールバックするのを厳禁**にしています――それを許すと、同じリポジトリで 3 セッション開いたときにタブが再び 1 つのグループへ押し込まれてしまうためです。
- **リダイレクトの競合**：`new_page` が返った時点ではまだ `group.html` 上で `chrome.tabs.update` が走っている最中のことがあり、直後に `click` や `take_snapshot` を打つと空振りします。そのため Skill の項目 3 で、目的 URL へ遷移し終えたことを確認してから操作するよう明記しています。
- **`isolatedContext` は拡張ページと非互換**：シークレット／分離コンテキストでは `chrome-extension://` が動作しません。未ログイン状態での検証が明確に求められるケースだけは、そのまま目的 URL を直接渡します。

---

## シリーズナビゲーション

- 前の記事：[`agy` 起動環境を改造する：`agyr` ラッパー、ディレクトリ単位のセッション分離と5色ターミナル通知](/ja/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)
- 目次：[Google Antigravity (AGY) エンジニアリング実践 · 目次](/ja/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 次の記事：[プロジェクト単位の `.agent/` 分離、デュアルプロトコル Hooks と読み取り専用 DB/Redis プラグイン実践](/ja/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)
