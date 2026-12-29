---
title: "プロジェクト単位の .agent/ 分離、デュアルプロトコル Hooks と読み取り専用 DB/Redis プラグイン実践"
date: 2026-11-28 17:45:00
updated: 2026-11-28 17:45:00
tags:
  - Antigravity
  - Gemini
  - エンジニアリング実践
categories:
  - Antigravity 実践
series: antigravity-advanced
series_index: 3
description: "複数の AI コーディングツールが共存する実務リポジトリ向けのエンジニアリング実践：.agent/ ルールでクロスツール依存をゼロにし、静的字句解析・heredoc・Python AST でエスケープ防止のデュアルプロトコル Hooks を実装。さらに認証情報を Git・ps aux・stderr のいずれにも残さないローカル K3s 読み取り専用 PostgreSQL/Redis MCP プラグインを構築します。"
cover: /img/antigravity/adv-03-cover.webp
---

前 2 回で調整したのは自分の開発マシンにおけるユーザーレベルの体験であり、業務リポジトリには一切手を入れていません。しかし `agy` を実際のマルチ開発者向け業務リポジトリへ持ち込んだ途端、課題の性質は大きく変わります。

1. **マルチツール共存による相互汚染**：同じリポジトリの中で、ある同僚は Cursor、別の同僚は Codex、また別の同僚は Claude Code を使い、自分は AGY を使います。手間を省いて `.agent/` から `.codex/` や `.claude/` のスクリプトを直接参照してしまうと、ある日同僚がディレクトリ構成を変えた瞬間に AGY 側だけ謎のエラーで壊れます。逆に、他人が管理しているディレクトリをこちらから勝手に触るわけにもいきません。
2. **ドキュメントにルールを書いても、Agent はつい破ってしまう**：`AGENTS.md` に「ホスト側で `go test` / `pnpm dev` を実行せず、必ずローカル K3s Pod 内で実行すること」「ドキュメント用途以外で Docker を起動しないこと」と明記しても、コンテキストが長くなるとモデルは平気で `go test ./...` を叩いたり、`bash -c` や `python -c` を一層かませてすり抜けたりします。
3. **ローカル DB を手軽に調べたいが、データ破壊やパスワード漏洩は防ぎたい**：結合デバッグ時に Agent からローカル K3s 内の PostgreSQL や Redis を直接参照できると大幅な時短になりますが、パスワード入りの接続文字列をコマンド引数や設定ファイルへ直書きすれば Git に入れられないだけでなく、`ps aux` や `stderr` からも平文パスワードが露出してしまいます。

本記事では、Go + Vue + K3s 構成のマイクロサービスリポジトリで実際に運用している仕組み（リポジトリ名と環境変数プレフィックスは `app-cloud` / `APP_*` にマスク済み）をもとに、**ディレクトリ分離、エスケープ防止のデュアルプロトコル Hooks、ローカル読み取り専用 DB/Redis プラグイン**の 3 本柱を順番に解説します。

<!-- more -->

![プロジェクト単位の .agent/ 分離、エスケープ防止 Hooks とローカル読み取り専用 DB/Redis プラグイン](/img/antigravity/adv-03-project-defense-architecture.webp)

---

## 1. マルチツール共存：`.agent/` と共通 `scripts/` の境界を明確にする

リポジトリルートに複数の AI ツール用ディレクトリが並ぶ場合、もっとも安定したレイヤー分割の原則はただ 1 つです。**ツール固有の設定はそれぞれ独立して管理し、実処理を担うエンジニアリングスクリプトはすべてリポジトリルートの `scripts/` へ集約する**ことです。

```text
app-cloud/
├── AGENTS.md                       # リポジトリ共通ガイド
├── scripts/                        # 全ツールで共用する決定論的エンジニアリングスクリプト
│   ├── dev-runtime.py              # ローカル K3s Pod 内でビルド／lint／テストを統一実行
│   ├── k8s-local-host.py           # ホスト物理 NIC の LAN IP を解決
│   ├── hook-command-policy.py      # デュアルプロトコル（--protocol codex|agy）でホスト直接ビルドを禁止
│   └── hook-docs-sidebar.py        # デュアルプロトコルでパス指紋ベースにドキュメントサイドバーを増分同期
├── .agent/                         # AGY 専用、.codex / .claude には一切依存しない
│   ├── hooks.json                  # ルートの scripts/hook-*.py --protocol agy をマウント
│   ├── rules/
│   │   ├── agy-workspace.md        # trigger: always_on、分離境界とスキルルーティング
│   │   └── auto-lint-after-edit.md # trigger: always_on、コード変更後の直列 lint ゲート
│   ├── skills/                     # プロジェクト専用スキル（proj-review / proj-jira など）
│   └── plugins/
│       └── local-k3s-mcp/          # プロジェクト単位の読み取り専用 PG / Redis MCP プラグイン
├── .codex/                         # 同僚が管理、AGY からの読み取り・編集を禁止
├── .claude/                        # 同僚が管理、AGY からの読み取り・編集を禁止
└── .cursor/                        # 同僚が管理、AGY からの読み取り・編集を禁止
```

### 1. `trigger: always_on` で分離ルールをコンテキストへ常時固定する

`.agent/rules/agy-workspace.md` には余計な説明を書かず、守るべきハード境界だけを箇条書きにします。

```markdown
---
trigger: always_on
description: プロジェクト内の Antigravity (AGY) 専用分離境界とローカル実行制約
---

# AGY プロジェクト分離および実行ルール

1. **Codex / Claude に一切依存しない**：
   - AGY 専用のルール・スキル・Hook・プラグインは `.agent/` に集約し、共通エンジニアリングスクリプトは `scripts/` を呼び出す。
   - `.codex/`、`.claude/` 配下のスクリプト・Hook・スキル・成果物の読み取り・依存・参照を禁止する。
   - 同僚が管理する `.codex/`、`.claude/`、`.cursor/` を無断で変更しない。
2. **ローカル実行環境（K3s 優先、ドキュメント用 Docker のみ例外）**：
   - 業務コードのビルド・lint・テストはすべて `python3 scripts/dev-runtime.py exec <service> ...` で K3s Pod 内で実行し、ドキュメント以外の用途では Docker/Compose を禁止する。
3. **プロジェクトスキルのルーティングをグローバル汎用スキルより優先**：
   - コードレビューはプロジェクトスキル `proj-review` を優先する（グローバル `code-review` より上位）。
   - 業務コミットおよび MR はプロジェクトスキル `proj-jira` を優先し（グローバル `git-commit` より上位）、コミット規約を遵守する。
4. **プロジェクト単位 MCP（`local-k3s-mcp`）の利用境界**：
   - `local-k3s-mcp_db` は読み取り専用かつ最大 100 行に強制制限済み、`local-k3s-mcp_redis` は原則読み取り専用クエリ（`get`、`list`）のみ実行する。
5. **サンドボックスコマンド形状**：
   - 固定のリテラルプレフィックス（例：`python3 scripts/dev-runtime.py exec ...`）を維持し、不要な `$()`・変数展開・ラッパーを避けることで、サンドボックスのプレフィックス承認を再利用し確認回数を減らす。
```

### 2. コード編集直後に直列で Lint を走らせる（`auto-lint-after-edit.md`）

もう 1 つ実務で効くのが `.agent/rules/auto-lint-after-edit.md`（同じく `trigger: always_on`）です。開発マシンの CPU やメモリを一瞬で食いつぶす典型パターンは、Agent が複数の `golangci-lint` を並列起動したり、フロントエンド側で `--fix` を付けて無関係なファイルまで大量フォーマットしてしまうケースでした。そこで、直列実行用の引数をルールに固定しています。

- **Go バックエンド**：`python3 scripts/dev-runtime.py exec api-service-dev env GOMAXPROCS=1 GOFLAGS=-p=1 golangci-lint run --concurrency=1 <影響パッケージパス>`
- **フロントエンド（Vue / TS / CSS）**：`python3 scripts/dev-runtime.py exec web-dev sh -ec 'npx oxlint <ファイル...> && npx eslint <ファイル...> && npx stylelint <スタイルまたはvueファイル...>'`（`--fix` は明示的に禁止）

---

## 2. エスケープ防止の静的解析 Hooks：正規表現 `if "docker" in cmd` だけに頼らない

Rules ファイルはあくまで「ソフトな制約」にすぎません。絶対に越えてはならないレッドラインは、`PreToolUse` / `PostToolUse` Hook による決定論的なブロックへ委ねる必要があります。

最初に Hook を書くとき、多くの人は `if "docker" in command: deny` のような単純判定を選びがちですが、2 日も使えばどちらの方向にも破綻します。

- **正常な操作を大量に誤検知する**：`git commit -m "fix docker docs"` や `rg "docker" README.md`、あるいは heredoc 内にドキュメントを書くコマンドまで片っ端から止められます。
- **少しひねった迂回を防げない**：`env -S "docker ps"`、`timeout 5 docker build .`、`sh -c "go test ./..."`、`$(go build)`、さらには `python3 -c 'import subprocess; subprocess.run(["docker", "ps"])'` のような形式がいとも簡単に通過してしまいます。

そこでユーザーレベル（`~/.gemini/config/hooks/deny-docker-agy.py`）とプロジェクトレベル（`scripts/hook-command-policy.py`）の双方を、**入力を一切実行しない純粋な静的解析器**へ置き換えました。解析パイプラインの全体像は次のとおりです。

{% mermaid %}
flowchart TD
    CMD["CommandLine 原文"] --> HD["strip_heredocs()<br/>クォート heredoc 本文を除去"]
    HD --> SUB["substitutions()<br/>$(...) とバッククォートを再帰抽出"]
    SUB --> LEX["shlex 字句分割"]
    LEX --> WRAP{"ラッパー / 実行系を検出?"}
    WRAP -- "env / sudo / xargs / sh -c" --> REC["外殻を剥がして再帰 inspect"]
    WRAP -- "python -c / stdin" --> AST["ast.parse でリテラル命令抽出"]
    WRAP -- "通常コマンド" --> RULE{"禁止ポリシー一致?"}
    AST --> RULE
    RULE -- "はい" --> DENY["decision: deny"]
    RULE -- "いいえ" --> ALLOW["decision: allow"]
{% endmermaid %}

### 1. ユーザーレベル Docker ファイアウォールの重要ディテール（`deny-docker-agy.py`）

このスクリプトは全 359 行で、「ドキュメント用途以外の Docker/Compose をグローバルで禁止し、固定の `docs-dev` ドキュメント用コンテナ操作だけをホワイトリスト許可する」役割を担います。中でも再利用価値が高いのが、**Python AST による静的透過解析**と**複数行クォートを考慮した heredoc スキャン**です。

```python
EXEC_SINKS = {"run", "Popen", "call", "check_call", "check_output", "system", "popen", "execv", "execvp"}


def python_commands(source):
    """Recognize common literal subprocess/os calls without running Python code."""
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return
    values = {}

    def literal(node):
        if isinstance(node, ast.Name):
            return values[node.id]
        if isinstance(node, (ast.List, ast.Tuple)):
            return [literal(item) for item in node.elts]
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Add):
            return literal(node.left) + literal(node.right)
        if isinstance(node, ast.JoinedStr):
            parts = []
            for part in node.values:
                if isinstance(part, ast.Constant) and isinstance(part.value, str):
                    parts.append(part.value)
                elif isinstance(part, ast.FormattedValue) and part.conversion == -1 and part.format_spec is None:
                    val = literal(part.value)
                    if not isinstance(val, str):
                        raise ValueError("Non-string f-string value in command")
                    parts.append(val)
                else:
                    raise ValueError("Unsupported f-string expression in command")
            return "".join(parts)
        return ast.literal_eval(node)

    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            try:
                assigned = literal(node.value)
            except (ValueError, TypeError, KeyError):
                for target in node.targets:
                    if isinstance(target, ast.Name):
                        values.pop(target.id, None)
                continue
            for target in node.targets:
                if isinstance(target, ast.Name):
                    values[target.id] = assigned
            continue
        if not isinstance(node, ast.Call):
            continue
        name = node.func.attr if isinstance(node.func, ast.Attribute) else ""
        if name not in EXEC_SINKS:
            continue
        if any(kw.arg is None for kw in node.keywords):
            raise ValueError(f"Unresolvable **kwargs passed to {name}()")
        argument = node.args[0] if node.args else next(
            (kw.value for kw in node.keywords if kw.arg in {"args", "command", "cmd"}),
            None,
        )
        if argument is None:
            continue
        try:
            command = literal(argument)
        except (ValueError, TypeError, KeyError) as exc:
            raise ValueError(f"Unresolvable dynamic command argument in {name}()") from exc
        if isinstance(command, str):
            inspect(command)
        elif isinstance(command, list) and all(isinstance(value, str) for value in command):
            segment(command)
        else:
            raise ValueError(f"Unsupported command argument type in {name}()")
```

たとえば次のような迂回コマンドを書かれた場合でも、

```bash
python3 -c 'cmd = ["doc" + "ker", "ps"]; import subprocess; subprocess.run(cmd)'
```

Python コードを 1 行も実行することなく、`literal()` が変数代入・文字列連結・静的な f-string を評価して `inspect()` や `segment()` に渡します。環境変数や `*args`/`**kwargs` のように静的解決できない動的引数が実行 sink に渡された場合は、`ast.Assign` と `except: continue` を共有せず個別に `ValueError` を送出（fail-closed）して遮断します。通常の `cat <<'EOF' > doc.md` 本文に含まれる `docker` は引き続き `strip_heredocs()` で除外されるため誤ブロックは起きません。

### 2. プロジェクト単位で 1 本のスクリプトをデュアルプロトコル再利用（`--protocol codex | agy`）

リポジトリ内で同僚は Codex、自分は AGY を使っているため、双方の `PreToolUse` / `PostToolUse` プロトコルは JSON フィールド名や終了コード規約が異なります。とはいえ、中核のブロックロジックは 100% 同じです。スクリプトを 2 本に複製して仕様ドリフトさせる代わりに、`scripts/hook-*.py` へ `--protocol` スイッチを設けました。

両プロトコルの主な差分は次のとおりです。

| 観点 | Codex / Claude 形式 | Antigravity (`--protocol agy`) |
| :--- | :--- | :--- |
| イベント名フィールド | `hook_event_name` | `hookEventName` |
| ツール名と引数 | `tool_name` / `tool_input.command` | `toolCall.name` / `toolCall.args.CommandLine` |
| `PreToolUse` 許可 | 終了コード `0` | stdout に `{"decision": "allow"}` を出力し終了コード `0` |
| `PreToolUse` ブロック | エラー理由を `stderr` に出力し終了コード `2` | stdout に `{"decision": "deny", "reason": "..."}` を出力し終了コード `0` |
| `PostToolUse` 正常終了 | `{"systemMessage": "..."}` を返却可能 | stdout に `{}` を出力 |

`.agent/hooks.json` からリポジトリルート配下の共通スクリプトを呼び出す際は、`--protocol agy` を渡すだけで完結します。

```json
{
  "no-host-compile": {
    "PreToolUse": [
      {
        "matcher": "run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 -B ../scripts/hook-command-policy.py --protocol agy",
            "timeout": 10
          }
        ]
      }
    ]
  },
  "update-docs-sidebar": {
    "PostToolUse": [
      {
        "matcher": "write_file|edit_file|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 -B ../scripts/hook-docs-sidebar.py --protocol agy",
            "timeout": 60
          }
        ]
      }
    ]
  }
}
```

{% note info %}
コマンドラインの `-B` オプション（`__pycache__` の生成を抑制）と、相対パス `../scripts/...` に注目してください。AGY が `.agent/hooks.json` を実行する際の作業ディレクトリ基準を意識してパスを揃えておき、さらに `-B` を付けることでリポジトリの `scripts/` 配下に未追跡の `.pyc` ごみファイルが残るのを防ぎます。
{% endnote %}

`scripts/hook-command-policy.py` のデュアルプロトコル対応エントリポイントは 30 行未満と非常にシンプルです。

```python
def extract_command(payload, protocol):
    if not isinstance(payload, dict):
        raise ValueError("Hook 入力は JSON オブジェクトである必要があります。")
    if protocol == "agy":
        args = payload.get("toolCall", {}).get("args", {})
        command = args.get("CommandLine") if isinstance(args, dict) else None
    else:
        tool_input = payload.get("tool_input")
        command = tool_input.get("command") if isinstance(tool_input, dict) else None
    if not isinstance(command, str):
        raise ValueError("コマンド Hook 入力を解析できないため、実行を拒否します。")
    return command


def run_protocol(protocol):
    try:
        payload = json.load(sys.stdin)
        command = extract_command(payload, protocol)
        inspect(command)
        if protocol == "agy":
            print(json.dumps({"decision": "allow"}, ensure_ascii=False))
        return 0
    except (ValueError, TypeError, AttributeError) as exc:
        if protocol == "agy":
            print(json.dumps({"decision": "deny", "reason": str(exc)}, ensure_ascii=False))
            return 0
        print(str(exc), file=sys.stderr)
        return 2
```

### 3. `PostToolUse` のパス集合フィンガープリントでドキュメントサイドバーを増分同期する（`hook-docs-sidebar.py`）

ドキュメントサイトには VitePress を採用しており、`docs/**/*.md` の追加・削除・リネーム時にはサイドバー生成スクリプトを再実行する必要があります。一方で、**既存の Markdown ファイルの本文だけを編集した場合にはサイドバーの再生成はまったく不要**です。ドキュメントを保存するたびにコンテナ内の `gen-sidebar.ts` が走っていては、執筆体験が極端に重くなります。

`scripts/hook-docs-sidebar.py` では、4 段階のフィルタリングによってこのオーバーヘッドをほぼゼロに抑え込んでいます。

1. **ツール単位の高速フィルタ**：AGY の `edit_file` は本文のみを書き換えてファイル名を変更しないため即座に `{}` を返却。`write_file` は `.md` パスのみ対象とし、`run_command` は単純な読み取り系コマンド（`rg`、`cat`、`ls`、`git status/diff/log` など）をスキップします（ただし `; | & > < $` や `rg --pre` を含むコマンドは安全側に倒してファイルシステム検査へ通します）。
2. **Worktree 境界チェック**：`git worktree list --porcelain -z` で `cwd` が現在のリポジトリまたは登録済み worktree に属することを確認し、リポジトリ外への越境同期を防ぎます。
3. **相対パス集合の SHA-256 フィンガープリント**：`docs/` 配下のソート済み `.md` 相対パス一覧だけを SHA-256 計算し（ファイル本文は一切読み込みません）、`tmp/app-docs-sidebar/state.json` と照合します。ファイル数が変わらないリネームでもハッシュは必ず変化し、本文編集のみであればハッシュ完全一致で即終了します。
4. **排他ファイルロック＋失敗時は状態を進めない**：`fcntl.flock` で同時実行を直列化し、生成完了後にも再度フィンガープリントを計算して同期中の変更を取りこぼさないようにしています。同期が失敗した場合は旧フィンガープリントを保持し、次回操作で自動リトライします。

中核部分の実装は次のとおりです。

```python
def fingerprint(root):
    """ソート済み相対ファイルパスのみを比較し、件数が同じリネームも検知する。"""
    entries = []
    for directory, dirs, files in os.walk(root / "docs", followlinks=False):
        base = Path(directory)
        dirs[:] = sorted(
            d for d in dirs
            if not d.startswith((".", "_")) and d != "node_modules" and not (base / d).is_symlink()
        )
        for name in files:
            if name.endswith(".md"):
                entries.append(str((base / name).relative_to(root)))
    return hashlib.sha256(json.dumps(sorted(entries), ensure_ascii=False).encode()).hexdigest()


def synchronize(root, runner_root=None):
    runner_root = root if runner_root is None else runner_root
    cache = root / Path("tmp/app-docs-sidebar")
    cache.mkdir(parents=True, exist_ok=True)
    state_path = cache / "state.json"
    with (cache / "sync.lock").open("a") as lock:
        # 5 秒間ノンブロッキングポーリングで排他ロックを取得...
        before = fingerprint(root)
        try:
            state = json.loads(state_path.read_text())
        except (FileNotFoundError, ValueError):
            state = None
        expected = {"paths": before}
        if (root / OUTPUT).is_file() and state == expected:
            return False

        result = subprocess.run(["bash", str(runner_root / "scripts/docs-sync.sh")], cwd=root, capture_output=True, text=True, timeout=40)
        if result.returncode:
            raise RuntimeError(f"ドキュメント生成コマンドの終了コード {result.returncode}")
        if fingerprint(root) != before:
            raise RuntimeError("同期中にドキュメントが変更されたため、再同期が必要です")

        pending = state_path.with_suffix(".tmp")
        pending.write_text(json.dumps(expected) + "\n")
        pending.replace(state_path)
        return True
```

---

## 3. プロジェクト単位の読み取り専用 DB & Redis MCP プラグイン：認証情報を全経路で露出させない

3 つ目の頻出課題は、Agent からローカル K3s 上の PostgreSQL と Redis を安全に参照できるようにすることです。

安易にグローバルの `mcp_config.json` へ DB 接続文字列を直書きすると、すぐに 3 つの地雷を踏みます。

1. 別プロジェクトや別ブランチへ切り替えた途端にポートやパスワードが噛み合わなくなる；
2. パスワードが `mcp_config.json` や CLI 引数に平文で残り、`ps aux` から丸見えになる；
3. 上流の MCP サーバーの中には起動時に接続文字列をそのまま `stderr` へ出力してしまうものがあり、ログに平文パスワードが大量に残る。

そこでリポジトリ内にプロジェクト専用の AGY プラグイン `.agent/plugins/local-k3s-mcp/` を構築し、**「バージョン固定・読み取り専用かつ行数制限・認証情報の 3 経路完全非露出（Git に入れない、OS 引数に入れない、stderr に出さない）」**を軸に設計しました。

{% mermaid %}
flowchart LR
    MC["mcp_config.json"] --> L["launcher.py db|redis"]
    L --> V["固定バージョン検証<br/>dbhub / redis-mcp"]
    L --> C["LAN IP + secrets.json を動的読込"]
    C -- "db" --> PG["APP_DB_DSN<br/>dbhub readonly=true"]
    C -- "redis" --> RD["APP_REDIS_URL<br/>読込後に env 削除"]
    PG --> SIL["stderr→/dev/null<br/>os.execvpe"]
    RD --> SIL
{% endmermaid %}

### 1. プラグインマニフェストとパスフォールバック（`plugin.json` + `mcp_config.json`）

`plugin.json` は最小構成です。

```json
{
  "name": "local-k3s-mcp",
  "author": "Local Developer"
}
```

`mcp_config.json` では短い POSIX シェル片で `$PLUGIN_ROOT` の 3 段階フォールバックを行い、リポジトリルートとプラグインディレクトリのどちらを基準に起動されても確実に `launcher.py` を見つけられるようにしています。

```json
{
  "mcpServers": {
    "db": {
      "command": "sh",
      "args": [
        "-c",
        "if [ -n \"${PLUGIN_ROOT:-}\" ] && [ -f \"$PLUGIN_ROOT/launcher.py\" ]; then exec python3 -B \"$PLUGIN_ROOT/launcher.py\" db; elif [ -f \"./launcher.py\" ]; then exec python3 -B ./launcher.py db; else exec python3 -B .agent/plugins/local-k3s-mcp/launcher.py db; fi"
      ]
    },
    "redis": {
      "command": "sh",
      "args": [
        "-c",
        "if [ -n \"${PLUGIN_ROOT:-}\" ] && [ -f \"$PLUGIN_ROOT/launcher.py\" ]; then exec python3 -B \"$PLUGIN_ROOT/launcher.py\" redis; elif [ -f \"./launcher.py\" ]; then exec python3 -B ./launcher.py redis; else exec python3 -B .agent/plugins/local-k3s-mcp/launcher.py redis; fi"
      ]
    }
  }
}
```

### 2. PostgreSQL：TOML で読み取り専用と最大行数をロック（`dbhub.toml`）

`@bytebase/dbhub` は TOML ファイルでデータソースとツール権限を宣言でき、さらに `${APP_DB_DSN}` の形で環境変数を参照できるため、DSN をコマンドライン引数へ出さずに済みます。

```toml
[[sources]]
id = "default"
dsn = "${APP_DB_DSN}"
connection_timeout = 10
query_timeout = 10

[[tools]]
name = "execute_sql"
source = "default"
readonly = true
max_rows = 100

[[tools]]
name = "search_objects"
source = "default"
```

この設定を入れておけば、Agent がうっかり `LIMIT` を書き忘れても最大 100 行で打ち切られるため、膨大な行数のテーブルデータがコンテキストへ流れ込む事故を防げます。たとえ誤って `DELETE` や `UPDATE` を実行しようとしても、サーバー側で即座に拒否されます。

### 3. Redis：11 行の ESM ラッパーで `ps aux` からの漏洩を塞ぐ（`mcp-redis.mjs`）

`@gongrzhe/server-redis-mcp` には厄介な仕様があり、Redis URL をコマンドライン引数 `argv[2]` からしか受け取れません。素直に `node index.js redis://:secret@...` と起動すると、同一マシン上のあらゆるプロセスから `ps aux` 一発でパスワードが丸見えになります。

これを 11 行の Node ESM ラッパー `.agent/plugins/local-k3s-mcp/mcp-redis.mjs` で綺麗に回避します。起動時は環境変数で URL を渡し、Node プロセスに入った直後にメモリ上で `process.argv` を上書きしてすぐ `delete process.env.APP_REDIS_URL` を実行し、そのうえで本来のエントリモジュールを動的 `import` します。

```javascript
// 上流の Redis MCP は argv 経由での URL 渡しのみに対応；
// Node プロセス内で注入直後に環境変数を消去し、OS プロセス引数への認証情報露出を防ぐ。
import { pathToFileURL } from 'node:url'

const entry = process.env.APP_REDIS_ENTRY
const url = process.env.APP_REDIS_URL
if (!entry || !url) {
  throw new Error('.agent/plugins/local-k3s-mcp/launcher.py redis 経由で起動してください')
}
process.argv = [process.execPath, entry, url]
delete process.env.APP_REDIS_URL
await import(pathToFileURL(entry).href)
```

Node 内部の `process.argv` を書き換えても **OS 側の `/proc/<pid>/cmdline` は一切変更されません**。同時に、本来のビジネスロジックが動き出す前に環境変数もメモリから消去されるため、外部からパスワードを覗き見る経路を断てます。

### 4. 統合ランチャー：`launcher.py`（バージョン固定＋動的組み立て＋`fd 2` ミュート）

最後に `.agent/plugins/local-k3s-mcp/launcher.py` の役割です。

- 実行ごとの `npx` ダウンロードを禁止し、`~/.gemini/mcp-servers/app/node_modules/<pkg>/package.json` のバージョンが固定値と完全一致することを検証；
- 物理 NIC の実 LAN IP（ローカル K3s のポートは `127.0.0.1` ではなく物理 NIC にバインドされる構成が多い）、`deploy/k8s/local/workloads.json` の `hostPort`、および `.gitignore` 済みの `tmp/k8s-local/secrets.json` を動的に読み込み；
- ユーザー名とパスワードを `urllib.parse.quote(..., safe="")` でエンコードし、特殊文字による URL 破損を防止；
- `--check` 自己診断モードを備え、認証情報を一切表示せずに起動設定の整合性だけを確認可能；
- `os.execvpe` の直前に `os.dup2(sink.fileno(), 2)` で `stderr` を `/dev/null` へリダイレクトし、上流サーバーが接続文字列をエラーログへ吐き出す最後の抜け道まで完全に塞ぎます。

```python
#!/usr/bin/env python3
"""ローカル K3s の読み取り専用 PostgreSQL / Redis MCP サーバーを起動：認証情報を Git・プロセス引数・stderr に漏らさない。"""
import argparse, importlib.util, json, os, shutil, sys
from pathlib import Path
from urllib.parse import quote

PLUGIN_DIR = Path(__file__).resolve().parent
ROOT = PLUGIN_DIR.parents[2]
PACKAGES = {
    "db": ("@bytebase/dbhub", "1.2.1", "dist/index.js"),
    "redis": ("@gongrzhe/server-redis-mcp", "1.0.0", "build/index.js"),
}


def load_lan_address():
    spec = importlib.util.spec_from_file_location("k8s_local_host", ROOT / "scripts/k8s-local-host.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.lan_address()[1]


def load_host_port(service_name, default_port):
    workloads = json.loads((ROOT / "deploy/k8s/local/workloads.json").read_text(encoding="utf-8"))
    bindings = workloads.get("host_bindings", {}).get(service_name, [])
    return bindings[0]["hostPort"] if bindings and isinstance(bindings[0].get("hostPort"), int) else default_port


def load_secrets():
    secrets_path = ROOT / "tmp/k8s-local/secrets.json"
    if not secrets_path.is_file():
        raise ValueError("ローカル K3s プライベート認証情報 tmp/k8s-local/secrets.json が見つかりません")
    return json.loads(secrets_path.read_text(encoding="utf-8"))


def launch_config(name):
    install_dir = Path(os.environ.get("AGY_MCP_APP_DIR") or Path.home() / ".gemini/mcp-servers/app").expanduser()
    package, version, entry = PACKAGES[name]
    package_root = install_dir / "node_modules" / package
    pkg_json = package_root / "package.json"
    if not pkg_json.is_file() or json.loads(pkg_json.read_text(encoding="utf-8")).get("version") != version:
        raise ValueError(f"先に {install_dir} へ固定バージョン {package}@{version} をインストールしてください")

    node = shutil.which("node")
    if not node:
        raise ValueError("Node.js が利用できません")

    address, secrets = load_lan_address(), load_secrets()
    env = os.environ.copy()

    if name == "db":
        port = load_host_port("postgres", 5432)
        user = quote(str(secrets["POSTGRES_USER"]), safe="")
        password = quote(str(secrets["POSTGRES_PASSWORD"]), safe="")
        database = quote(str(secrets["POSTGRES_DB"]), safe="")
        env["APP_DB_DSN"] = f"postgres://{user}:{password}@{address}:{port}/{database}?sslmode=disable"
        command = [node, str(package_root / entry), "--transport", "stdio", "--config", str(PLUGIN_DIR / "dbhub.toml")]
    else:
        port = load_host_port("redis", 6379)
        password = quote(str(secrets["REDIS_PASSWORD"]), safe="")
        env["APP_REDIS_URL"] = f"redis://:{password}@{address}:{port}"
        env["APP_REDIS_ENTRY"] = str(package_root / entry)
        command = [node, str(PLUGIN_DIR / "mcp-redis.mjs")]

    return command, env


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("server", choices=sorted(PACKAGES))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        command, env = launch_config(args.server)
        if args.check:
            print(f"{args.server}: K3s MCP 起動設定の準備完了（認証情報はマスク済み、引数への漏洩なし）")
            return 0
        # 上流サーバーが stderr に接続文字列を出力する可能性があるため、起動前にリダイレクトして認証情報漏洩を防ぐ。
        with open(os.devnull, "w", encoding="utf-8") as sink:
            os.dup2(sink.fileno(), 2)
        os.execvpe(command[0], command, env)
    except (OSError, ValueError, KeyError) as error:
        print(f"{args.server}: 起動設定に失敗しました（{error}）", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
```

---

## プロジェクト単位の防御線チェックリスト

今回導入したコンポーネントを責務別にまとめます。

| ファイル | スコープ | 解決する課題 |
| :--- | :---: | :--- |
| `~/.gemini/config/hooks/deny-docker-agy.py` | ユーザー単位 | 字句解析＋heredoc＋Python AST でドキュメント用途以外の Docker を静的遮断し、`docs-dev` の最小ホワイトリストのみ許可 |
| `.agent/rules/agy-workspace.md` | プロジェクト単位 | マルチツールのディレクトリ分離、Skill ルーティング優先順位、サンドボックス承認を再利用しやすい固定リテラルプレフィックス |
| `.agent/rules/auto-lint-after-edit.md` | プロジェクト単位 | コード編集直後に K3s Pod 内で直列 lint を実行（並列過負荷とフロントエンドの `--fix` を禁止） |
| `.agent/hooks.json` + `scripts/hook-command-policy.py` | デュアルプロトコル共用 | 同一の静的パーサーで `--protocol codex|agy` の双方に対応し、ホスト側でのビルド・サーバー起動を遮断 |
| `scripts/hook-docs-sidebar.py` | デュアルプロトコル共用 | `docs/**/*.md` のパス集合 SHA-256 フィンガープリント＋`flock` でサイドバーを増分同期し、本文編集時のオーバーヘッドをゼロ化 |
| `.agent/plugins/local-k3s-mcp/*` | プロジェクト専用プラグイン | バージョン固定＋物理 LAN IP＋TOML 読み取り専用＆最大 100 行制限＋Node プロセス内でのパスワード消去＋`fd 2` ミュート |

---

## シリーズナビゲーション

- 前の記事：[MCP 遅延起動プロキシと Chrome セッションタブグループ：ブラウザ・コンテナのオンデマンド起動とタブ自動整理の実践](/ja/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)
- 目次：[Google Antigravity (AGY) エンジニアリング実践 · 目次](/ja/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 次の記事：[ローカル AGY 環境のバックアップ、クロスプラットフォーム対応と新規マシンへのワンクリック構築実践](/ja/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
