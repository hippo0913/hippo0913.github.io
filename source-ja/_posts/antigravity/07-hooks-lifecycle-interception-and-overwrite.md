---
title: Hooks：hooks.json によるライフサイクルインターセプトとパラメータ書き換え
date: 2026-11-28 18:40:00
updated: 2026-11-28 18:40:00
tags:
  - Antigravity
  - Gemini
  - Hooks と自動化
categories:
  - Antigravity 実践
series: antigravity
series_index: 7
description: Google Antigravity の hooks.json が提供する 6 つのライフサイクルイベント、camelCase の stdio プロトコル、PreToolUse による遮断と shallow overwrite でのパラメータ書き換え、Stop フックの continuationActive による無限ループ防止および実践スクリプトを詳しく解説します。
cover: /img/antigravity/07-hooks-cover.webp
---

`#05 Rules` の最後の落とし穴を書き終えたところで、次に避けて通れないのが `hooks.json` です。

Rules をどれほど厳格に書いても、本質的にはプロンプトに差し込む**ソフト制約**に過ぎません。コンテキストが長くなりツール呼び出しが増えると、モデルは末尾の「`git push --force` は絶対禁止」をあっさり忘れたり、引数なしの素の `pytest` をそのまま実行して数千行のエラー出力でコンテキストを埋め尽くしたりします。

Antigravity の **Lifecycle Hooks** は、こうした「モデルの自主性に任せられない処理」を確実に担保するための仕組みです。モデルに相談するのではなく、Agent の実行ループ上の固定チェックポイントへ直接組み込まれます。特定のフェーズに到達するたび、ランタイムは**同期ブロッキング**のまま `stdin` 経由で外部スクリプトへコンテキストを渡し、スクリプトが `stdout` に返した JSON に基づいて許可・強制遮断・パラメータ書き換えを行ったり、終了しようとしている Agent を引き戻してテスト修正を続けさせたりできます。

<!-- more -->

---

## 1. 設定ファイルはどこに置き、どう構成するか？

Hooks はすべて単一の `hooks.json` ファイルにまとめて記述します。適用スコープに応じて、次の 3 か所に配置できます。

| 配置場所 | 適用スコープ | 主な用途 |
| :--- | :--- | :--- |
| `.agents/hooks.json` | 現在のプロジェクト（Git 管理可能） | チーム共有の危険コマンド遮断、自動 Lint、コミット前検証ゲート |
| `~/.gemini/config/hooks.json` | ローカルの全ワークスペース | 個人向けのグローバル監査ログ、プロジェクト横断の安全ガードレール |
| `plugins/<name>/hooks.json` | 対象プラグイン有効化中 | プラグインに同梱配布する自動ガードおよび検証スクリプト |

{% note warning %}
**プラグインディレクトリに関する重要な落とし穴**：ランタイムによるプラグイン検出では、プラグインルート直下の `<plugin_dir>/hooks.json` のみを厳密に読み込みます。`agy plugin import`（または `install`）で純粋な Gemini CLI（`gemini-extension.json`）や Claude Code（`.claude-plugin/plugin.json`）の拡張機能をインポートする場合は、インストーラが `hooks/hooks.json` をプラグインルートへ自動的に移動してくれます。しかし **Antigravity ネイティブプラグイン**（`plugin.json`、`.antigravity-plugin/plugin.json`、`.gemini-plugin/plugin.json` を含むもの、または `plugins.json` 経由で読み込むディレクトリ）ではこの移動処理が行われないため、`hooks.json` を必ずプラグインルート直下に配置する必要があります。
{% endnote %}

### 1. ファイル構造とマージルール

`hooks.json` のトップレベルは JSON オブジェクトで、**各トップレベルキーが任意に命名した Hook 名**になります。その配下にイベント名ごとのハンドラを定義します。

```json
{
  "safety-gate": {
    "enabled": true,
    "PreToolUse": [
      {
        "matcher": "run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ./scripts/pre-tool-guard.py",
            "timeout": 10
          }
        ]
      }
    ]
  },
  "post-lint": {
    "PostToolUse": [
      {
        "matcher": "edit_file|write_file",
        "hooks": [
          {
            "command": "./scripts/post-tool-lint.sh",
            "timeout": 15
          }
        ]
      }
    ]
  },
  "stop-test-gate": {
    "enabled": false,
    "Stop": [
      {
        "type": "command",
        "command": "./scripts/stop-test-gate.sh",
        "timeout": 25
      }
    ]
  }
}
```

設定を書くうえで見落としやすいポイントがいくつかあります。
- **一時的なオン・オフ切り替え**：名前付き Hook の階層に `"enabled": false` を入れるだけで、そのグループ全体のハンドラを一括無効化できます。デバッグ時に設定を削除する必要はありません。
- **複数ソースのマージ**：プロジェクト・グローバル・複数プラグインにまたがる名前付き Hook が同じイベントを監視している場合、それらはマージされ**順番に逐次実行**されます。
- **実行方式とタイムアウト**：ハンドラは現在 `"type": "command"` のみをサポートしています（省略可能で、デフォルトが `"command"` です）。Unix 環境では `sh -c`、Windows 環境では `cmd /c` 経由で実行され、`~` は自動的にホームディレクトリへ展開されます。`timeout` のデフォルトは **30 秒**です。

### 2. 作業ディレクトリとプラグイン環境変数（よくある落とし穴）

各 Hook サブプロセスが起動するときの**カレント作業ディレクトリは `hooks.json` が置かれているディレクトリ**（例：`.agents/` や `plugins/<name>/`）であり、Agent が現在操作しているプロジェクトディレクトリではありません。だからこそ上記の例では `./scripts/pre-tool-guard.py` のように同ディレクトリ配下のスクリプトを相対パスで指定できます。一方で、スクリプト内部からリポジトリのファイルを操作したり `git` や `pytest` を実行したりする場合は、必ず `stdin` の JSON に含まれる `cwd` フィールドを参照する必要があります。

Hook をプラグインとして配布する場合、ランタイムはサブプロセスに次の 2 つの環境変数も注入します。
- `PLUGIN_ROOT`：プラグインのルートディレクトリパス
- `PLUGIN_DATA`：インストール済みプラグインの永続データディレクトリ（プラグイン内の MCP サーバーに渡されるパスと同一）

なお、これらは **`command` 文字列内でテンプレート展開されるわけではなく**、通常のサブプロセス環境変数として渡されます。プラグイン同梱のスクリプトは相対パスで呼び出し、永続キャッシュディレクトリを参照したい場合はシェル側で環境変数を読み取るように記述します。

```json
{
  "command": "./hooks/check.sh --cache \"$PLUGIN_DATA\""
}
```

---

## 2. 6 大ライフサイクルイベントと実行パイプライン

Antigravity は合計 **6 つのライフサイクルイベント**を公開しています。構造上は 2 種類に分かれており、**ツールレベルのイベント**（`PreToolUse` / `PostToolUse`）は Grouped 構造として `matcher` と `hooks` 配列でラップする必要があります。残りの **4 つのループレベルイベント**は Flat 構造で、ハンドラオブジェクトの配列を直接記述します。

![Antigravity Hooks の 6 大ライフサイクルイベントと意思決定・インターセプトパイプライン](/img/antigravity/07-hooks-lifecycle-map.webp)

まずは設定時のチートシートとして使える対照表を確認しましょう。

| イベント名 | 発火タイミング | 構造と Matcher | 主な入力 / 出力による制御能力 |
| :--- | :--- | :--- | :--- |
| `SessionStart` | 新規セッション初回起動時に 1 回だけ発火 | Flat（matcher なし） | 共通メタデータのみ → `injectSteps` を出力して起動時プロンプトを注入 |
| `PreInvocation` | モデルへの各リクエスト直前 | Flat（matcher なし） | `invocationNum` / `initialNumSteps` を含む → `injectSteps`、`terminationBehavior: "terminate"` |
| `PreToolUse` | 個別のツール実行直前 | Grouped（`matcher` 正規表現） | `toolCall` / `stepIdx` を含む → `decision`（`allow` / `deny` / `ask` / `force_ask`）、`reason`、`permissionOverrides`、`overwrite` |
| `PostToolUse` | 個別のツール実行完了後 | Grouped（`matcher` 正規表現） | 同一の `toolCall.id` と失敗時の `error` を含む → 空オブジェクト `{}` を出力 |
| `PostInvocation` | 該当ターンのツール呼び出し終了後 | Flat（matcher なし） | `PreInvocation` と同様 → `injectSteps`、`terminationBehavior`（`"force_continue"` / `"terminate"`） |
| `Stop` | 実行ループが終了する直前 | Flat（matcher なし） | `executionNum` / `terminationReason` / `fullyIdle` / `continuationActive` を含む → `decision: "continue"` + `reason` |

これら 6 つのイベントを Agent の 1 ターン実行ループに当てはめると、インターセプトから継続実行までの流れが一目で把握できます。

{% mermaid %}
flowchart TD
    S["SessionStart (新規セッション起動)"] --> PRE_INV["PreInvocation (モデル呼び出し前)"]
    PRE_INV -->|"terminationBehavior: terminate"| STOP
    PRE_INV -->|"継続 (injectSteps 付与可)"| MODEL["モデル推論による応答・ツール呼び出し生成"]
    MODEL -->|"ツール呼び出しなし (NO_TOOL_CALL)"| STOP["Stop (終了前チェック)"]
    MODEL -->|"ツール呼び出しを発行"| PRE_TOOL["PreToolUse (matcher で照合)"]
    PRE_TOOL -->|"deny"| FEEDBACK["遮断結果をモデルへ返却"]
    PRE_TOOL -->|"allow / ask / force_ask + 任意の overwrite"| TOOL["ツール実行 (書き換え後パラメータ適用)"]
    TOOL --> POST_TOOL["PostToolUse (同一 toolCall.id + error)"]
    FEEDBACK --> POST_INV["PostInvocation (ツール実行ラウンド終了)"]
    POST_TOOL --> POST_INV
    POST_INV -->|"terminate"| STOP
    POST_INV -->|"継続 / force_continue"| PRE_INV
    STOP -->|"continuationActive == true または NO_TOOL_CALL 以外"| END["本ターンを終了しユーザーへ返却"]
    STOP -->|"decision: continue + reason"| PRE_INV
{% endmermaid %}

普段はあまり使いませんが、ここぞという場面で非常に役立つイベントフィールドもいくつか押さえておきましょう。
- **`PreInvocation` の `injectSteps` は 3 種類の有効な形式をサポート**（`ephemeralMessage` は非推奨のため使用を避けてください）：
  1. `{"systemMessage": {"systemMessage": "...", "metadata": {...}}}`：会話トレースへ永続化されます。値はプレーンな文字列ではなくネストされたオブジェクトである点に注意してください。もし Markdown を**モデルには送らずユーザー画面へ直接インライン表示**したいだけの場合は、本文を `metadata.user_markdown` に入れ、`systemMessage` は `""` のままにします。
  2. `{"userMessage": "..."}`：ユーザーメッセージを 1 件注入します（プレーンな文字列）。
  3. `{"errorMessage": {"userMessage": "..."}}`：モデルへ送信せずにユーザーへエラーを表示します。`-p` の非対話モードでは非ゼロの終了コードでそのターンを失敗扱いとしますが、これ単体ではループを**停止しません**。即座に打ち切りたい場合は `"terminationBehavior": "terminate"` を併せて返す必要があります。
- **`Stop` の `terminationReason` 列挙値**：`ExecutorTerminationReason` から `EXECUTOR_TERMINATION_REASON_` プレフィックスを除いた値で、`NO_TOOL_CALL`、`MAX_INVOCATIONS`、`MAX_FORCED_INVOCATIONS`、`MAX_TOKEN_BUDGET_EXCEEDED`、`ERROR`、`USER_CANCELED`、`TERMINAL_STEP_TYPE`、`TERMINAL_CUSTOM_HOOK`、`INJECTED_RESPONSE` が含まれます。ゲートスクリプトを書く際は必ずこのフィールドを判定し、ユーザーによる手動 `Ctrl+C`（`USER_CANCELED`）や上流エラー（`ERROR`）を強制的に継続実行へ引き戻さないようにしてください。

---

## 3. Stdin / Stdout プロトコルの 3 つの重要ポイント

すべての Hook の通信方式は極めてシンプルです。ランタイムが `stdin` へ JSON を 1 つ書き込み、スクリプトが `stdout` へ JSON を 1 つ返します。ただし実際にスクリプトを書き始めると、次の 3 つのプロトコル仕様でつまずきがちです。

### 1. すべてのキーが camelCase（protojson エンコード）

どのイベントでも、`stdin` には以下の共通フィールドが含まれます。

```json
{
  "conversationId": "ec33ebf9-0cba-4100-8142-c61503f6c587",
  "workspacePaths": ["/home/user/demo-app"],
  "transcriptPath": "/home/user/.gemini/antigravity-cli/brain/ec33ebf9-0cba-4100-8142-c61503f6c587/.system_generated/logs/transcript.jsonl",
  "artifactDirectoryPath": "/home/user/.gemini/antigravity-cli/brain/ec33ebf9-0cba-4100-8142-c61503f6c587",
  "modelName": "auto",
  "lastUserInput": "Fix the failing unit test",
  "hookEventName": "PreToolUse",
  "cwd": "/home/user/demo-app"
}
```

Claude Code の Hook を書いた経験がある方は、つい `.tool_name`、`.hook_event_name`、`.session_id` と書いてしまいがちですが、それでは `null` しか取れません。Antigravity のペイロードは protojson でエンコードされているため、**すべてのキー名が camelCase**（`conversationId`、`stepIdx`、`toolCall`、`hookEventName` など）になっています。唯一の例外は一部ツール固有の `args` 内部（例：`run_command` の `CommandLine`）で、そこはツール自身のスキーマの大文字・小文字がそのまま保持されます。

### 2. `transcriptPath` と `artifactDirectoryPath` は起動エントリによって変わる

同じプロジェクトであっても、どのクライアントから Agent を起動したかによって、これら 2 つのパスに含まれるプロダクトディレクトリ名が異なります。

| 起動エントリ | パス内のプロダクトディレクトリ名 |
| :--- | :--- |
| `agy` CLI | `antigravity-cli/` |
| Antigravity 2.0 デスクトップ版 | `antigravity/` |
| Antigravity IDE | `antigravity-ide/` |

したがって、スクリプトから現在のセッションの `transcript.jsonl` を読んだり成果物ディレクトリへレポートを書き出したりする際は、`~/.gemini/antigravity/...` をハードコードせず、必ず `stdin` で渡される `transcriptPath` や `artifactDirectoryPath` を使用してください。

### 3. `matcher` の照合ルールとツール名の決まり方

`PreToolUse` と `PostToolUse` の `matcher` は正規表現であり、ツール名（内部のステップタイプから `CORTEX_STEP_TYPE_` プレフィックスを除去して小文字化した名称）に対して照合されます。

- `"*"` または `""`：すべてのツールに一致
- `"run_command"`：ターミナル実行ツールに完全一致
- `"run_command|read_file"`：いずれかのツールに一致（OR 条件）
- `"browser_.*"`：正規表現によるプレフィックス一致ですべてのブラウザツールを対象化

---

## 4. よく使う 3 つの実践スクリプト（ローカル実測出力付き）

Hook スクリプトを効率よくデバッグするコツは、毎回わざわざ実際の会話を 1 ターン回して試すのではなく、`echo '{...}' | ./script` で模擬ペイロードを直接流し込むことです。`stdout` が正しい JSON になっているか、`stderr` のログが想定どおりに出ているかをローカルで確認してから `.agents/hooks.json` へ組み込みましょう。

![PreToolUse による遮断・書き換えと Stop 無限ループ防止の stdin/stdout 実測結果](/img/antigravity/07-hooks-protocol-demo.webp)

### 実践 1：`PreToolUse` による高リスクコマンド遮断 + `overwrite` パラメータ書き換え

筆者自身のプロジェクトで必ず組み込んでいる強制ゲートです。1 つのスクリプトで次の 3 つを同時に処理します。
1. `rm -rf /` や `git push --force` に一致：`deny` を返して即座に遮断します。
2. `git push` / `kubectl apply` / `npm publish` に一致：`force_ask` を返し、過去にクリックした「Always Allow」キャッシュを**無視**して毎回必ず手動確認を求めます。
3. `--tb=` オプションなしの素の `pytest` を実行：`allow` + `overwrite` を返し、`--tb=short -q` を自動付与して長大なトレースバックによるコンテキスト圧迫を防ぎます。

`.agents/scripts/pre-tool-guard.py` として保存します。

```python
#!/usr/bin/env python3
import json
import re
import sys

payload = json.load(sys.stdin)
tool = payload.get("toolCall", {})
args = tool.get("args", {})
cmd = args.get("CommandLine", "")
cwd = payload.get("cwd", "")

# 1. 高リスクコマンドを即時ブロック
DENY_PATTERNS = [
    (r"(^|[;&|]\s*)rm\s+-rf\s+(/|~|\$HOME|\*)(\s|$)", "ルートディレクトリ、ホームディレクトリ、またはワイルドカードに対する rm -rf は禁止されています"),
    (r"\bgit\s+push\b.*(--force|-f\b)", "直接の git push --force は禁止されています。先にブランチ保護ポリシーを確認してください"),
]
for pattern, reason in DENY_PATTERNS:
    if re.search(pattern, cmd):
        print(f"[pre-tool-guard] DENY step={payload.get('stepIdx')} cwd={cwd} cmd={cmd}", file=sys.stderr)
        print(json.dumps({"decision": "deny", "reason": reason}, ensure_ascii=False))
        sys.exit(0)

# 2. 高影響な操作は手動確認を強制（Always Allow キャッシュを無視）
if re.search(r"\b(git\s+push|kubectl\s+apply|npm\s+publish)\b", cmd):
    print(json.dumps({
        "decision": "force_ask",
        "reason": f"外部へ副作用を与えるコマンドを検出しました。毎回手動確認が必要です：{cmd}"
    }, ensure_ascii=False))
    sys.exit(0)

# 3. 安全なパラメータへの書き換え（shallow top-level overwrite）
if re.match(r"^\s*pytest(\s|$)", cmd) and "--tb=" not in cmd:
    rewritten = f"{cmd.strip()} --tb=short -q"
    print(f"[pre-tool-guard] OVERWRITE: {cmd!r} -> {rewritten!r}", file=sys.stderr)
    print(json.dumps({
        "decision": "allow",
        "overwrite": {"CommandLine": rewritten}
    }, ensure_ascii=False))
    sys.exit(0)

print(json.dumps({"decision": "allow"}))
```

ローカルで 3 パターンの `stdin` を直接渡して検証した結果は以下のとおりです。

```bash
# 1) 高リスクな強制プッシュに一致 -> deny
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":12,"toolCall":{"id":"toolu_01","name":"run_command","args":{"CommandLine":"git push origin main --force"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
[pre-tool-guard] DENY step=12 cwd=/home/user/demo-app cmd=git push origin main --force
{"decision": "deny", "reason": "直接の git push --force は禁止されています。先にブランチ保護ポリシーを確認してください"}

# 2) 素の pytest に一致 -> allow + overwrite
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":15,"toolCall":{"id":"toolu_02","name":"run_command","args":{"CommandLine":"pytest tests/api"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
[pre-tool-guard] OVERWRITE: 'pytest tests/api' -> 'pytest tests/api --tb=short -q'
{"decision": "allow", "overwrite": {"CommandLine": "pytest tests/api --tb=short -q"}}

# 3) 通常の push -> force_ask
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":18,"toolCall":{"id":"toolu_03","name":"run_command","args":{"CommandLine":"git push origin feat/hooks"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
{"decision": "force_ask", "reason": "外部へ副作用を与えるコマンドを検出しました。毎回手動確認が必要です：git push origin feat/hooks"}
```

`overwrite` については、次の 2 つのランタイム挙動を必ず押さえておきましょう。
1. **トップレベルの浅いマージ（shallow top-level merge）である**：`overwrite` 内の各キーは、ツール `args` の対応するトップレベルキーをそのまま上書きします。あるトップレベルフィールド自体がネストされたオブジェクトの場合、deep merge は行われず**丸ごと置換**されます。そのため、ネストオブジェクトの一部を書き換える際は、まず `stdin` から元のオブジェクト全体を読み出してマージし直してから `overwrite` に詰める必要があります。
2. **書き換えの事実がモデルへ自動通知される**：実際に実行・トレース記録されるのは書き換え後のツール呼び出しですが、モデル自身が覚えているのは最初に発行した引数です。そこで Antigravity は、モデルへ返すツール実行結果の先頭に**プレフィックス通知を自動付与**し、どのパラメータキーが Hook によって書き換えられたかを明示することで、モデルが出力形式を誤認するハルシネーションを防ぎます。

### 実践 2：`PostToolUse` によるファイル書き込み後の自動 Lint / Format

`PostToolUse` の入力には、`PreToolUse` と完全に一致する `toolCall.id` が渡されるため、実行時間の計測や呼び出しペアの監査が容易に行えます。また、ツール実行が失敗した場合は `error` フィールドも付与されます。

以下のスクリプトは `edit_file|write_file` にフックする例です。ツール自体がエラーだった場合はログだけ残してスキップし、成功時はペイロードの `cwd` へ移動して `.py` ファイルに対し自動チェック・フォーマットを実行します。**コマンドの出力はすべて stderr（`>&2`）へリダイレクト**し、最後に `stdout` へ素直に `{}` を返します。

`.agents/scripts/post-tool-lint.sh` として保存します（`chmod +x` を忘れずに実行してください）。

```bash
#!/usr/bin/env bash
set -euo pipefail

PAYLOAD="$(cat)"
TOOL_ID="$(jq -r '.toolCall.id // ""' <<<"$PAYLOAD")"
TOOL_NAME="$(jq -r '.toolCall.name // ""' <<<"$PAYLOAD")"
TOOL_ERR="$(jq -r '.error // ""' <<<"$PAYLOAD")"
CWD="$(jq -r '.cwd // ""' <<<"$PAYLOAD")"
TARGET="$(jq -r '.toolCall.args.Path // ""' <<<"$PAYLOAD")"

# 1. ツール自体が失敗した場合はログ記録のみ行い、無闇に lint を実行しない
if [[ -n "$TOOL_ERR" ]]; then
  echo "[post-lint] skip failed call id=$TOOL_ID tool=$TOOL_NAME err=$TOOL_ERR" >&2
  printf '{}\n'
  exit 0
fi

# 2. hooks.json の配置先ではなく payload の cwd へ移動し、すべての出力を stderr に送る
if [[ -n "$CWD" && -d "$CWD" && "$TARGET" == *.py ]]; then
  echo "[post-lint] checking $TARGET in $CWD (id=$TOOL_ID)" >&2
  (cd "$CWD" && ruff check --fix "$TARGET" >&2) || true
fi

# 3. PostToolUse プロトコル要件に従い、stdout には厳密に空の JSON オブジェクトを返す
printf '{}\n'
```

ローカルで 2 件のテストイベントを流し、`stdout` に余計な文字列が混ざらないことを検証します。

```bash
# ツールが正常終了した場合
$ echo '{"hookEventName":"PostToolUse","cwd":"/home/user/demo-app","stepIdx":6,"toolCall":{"id":"toolu_04","name":"edit_file","args":{"Path":"src/app.py"}}}' \
  | .agents/scripts/post-tool-lint.sh
[post-lint] checking src/app.py in /home/user/demo-app (id=toolu_04)
{}

# ツールがエラーを返した場合（error フィールドあり）
$ echo '{"hookEventName":"PostToolUse","cwd":"/home/user/demo-app","stepIdx":7,"error":"exit status 1","toolCall":{"id":"toolu_05","name":"run_command","args":{"CommandLine":"npm test"}}}' \
  | .agents/scripts/post-tool-lint.sh
[post-lint] skip failed call id=toolu_05 tool=run_command err=exit status 1
{}
```

### 実践 3：`Stop` 完了ゲート + `continuationActive` による無限ループ防止

`Stop` フックの最も実用的な用途は「完了前の品質ゲート」です。モデルが修正を終えたと判断して作業を終了しようとしたタイミングで、`Stop` から軽量なユニットテストを一通り走らせます。もしテストが落ちれば `{"decision": "continue", "reason": "..."}` を返し、その理由を system message として会話へ注入することで、Agent をループへ引き戻して修正を続行させます。

**しかし、ここには致命的な落とし穴があります。**テスト環境自体に問題があったり、モデルが 1 回で直しきれなかったりした場合、サーキットブレーカー条件のない `Stop` フックは Agent を際限なくループへ引き戻し、`MAX_FORCED_INVOCATIONS` に達するまでトークンを浪費し続けてしまいます。

正しい実装では、必ず次の 2 段階のブレーカー判定を先頭に入れます。
1. `terminationReason != "NO_TOOL_CALL"` なら即座に終了を許可します（ユーザーキャンセル、エラー、上限到達、他 Hook による打ち切りを妨げません）。
2. `continuationActive == true` なら即座に終了を許可します。`continuationActive` は同一ターン内で既に `Stop` フックによる継続実行が行われた場合に `true` となり、ユーザーが次の新しいメッセージを送るまで `false` にリセットされません。

`.agents/scripts/stop-test-gate.sh` として保存します（`chmod +x` を忘れずに実行してください）。

```bash
#!/usr/bin/env bash
set -euo pipefail

PAYLOAD="$(cat)"
REASON="$(jq -r '.terminationReason // ""' <<<"$PAYLOAD")"
CONT="$(jq -r '.continuationActive // false' <<<"$PAYLOAD")"
EXEC_NUM="$(jq -r '.executionNum // 0' <<<"$PAYLOAD")"
CWD="$(jq -r '.cwd // ""' <<<"$PAYLOAD")"

# 1. 非正常終了（ユーザーキャンセル、エラー、上限超過、他フックによる終了）はそのまま通過
if [[ "$REASON" != "NO_TOOL_CALL" ]]; then
  echo "[stop-gate] skip: terminationReason=$REASON" >&2
  jq -nc '{"decision":"stop"}'
  exit 0
fi

# 2. 無限ループ防止：このターンですでに Stop フックにより継続実行済みなら即座に通過
if [[ "$CONT" == "true" ]]; then
  echo "[stop-gate] skip: continuationActive=true (executionNum=$EXEC_NUM)" >&2
  jq -nc '{"decision":"stop"}'
  exit 0
fi

# 3. Agent の cwd に移動して高速ユニットテストを実行（出力はすべて stderr へリダイレクト）
if [[ -n "$CWD" && -d "$CWD" ]]; then
  if ! (cd "$CWD" && pytest -q --tb=short >&2); then
    echo "[stop-gate] test check failed in $CWD" >&2
    jq -nc --arg r "受け入れゲート失敗：ユニットテストが通っていません。失敗ケースを特定・修正してからこのターンを終了してください。" \
      '{"decision":"continue","reason":$r}'
    exit 0
  fi
fi

jq -nc '{"decision":"stop"}'
```

3 つの状態（初回テスト失敗による遮断・継続後のブレーカー解除・ユーザーキャンセル時の通過）を実測した結果です。

```bash
# 1) 初回の正常終了時にテストが失敗 -> ブロックして reason を注入し継続実行
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":0,"terminationReason":"NO_TOOL_CALL","fullyIdle":true,"continuationActive":false}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] test check failed in /tmp/demo
{"decision":"continue","reason":"受け入れゲート失敗：ユニットテストが通っていません。失敗ケースを特定・修正してからこのターンを終了してください。"}

# 2) 1 ターン継続後に再び Stop 到達（continuationActive: true）-> サーキットブレーカーで通過
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":1,"terminationReason":"NO_TOOL_CALL","fullyIdle":true,"continuationActive":true}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] skip: continuationActive=true (executionNum=1)
{"decision":"stop"}

# 3) ユーザーによる手動中断（USER_CANCELED）-> 決して強制継続しない
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":0,"terminationReason":"USER_CANCELED","fullyIdle":true,"continuationActive":false}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] skip: terminationReason=USER_CANCELED
{"decision":"stop"}
```

---

## 5. 落とし穴・現在の制約・Claude Code との違い

上記 3 種類のスクリプトを実際に運用してみて、あらかじめ避けておくべき 4 つの制約と落とし穴をまとめました。

1. **すべての Hook は同期ブロッキング実行であり、非同期モードはない**
   Hook スクリプトの実行時間だけ Agent ループ全体が停止し、デフォルトのタイムアウトは 30 秒です。`PostToolUse` にフルビルド（`npm run build`）や数十秒かかる結合テストをぶら下げるのは厳禁です。単一ファイルのフォーマット（`ruff` / `prettier`）など 1〜3 秒で終わる処理に絞り、重い検証は `Stop` フックや独立したタスクへ逃がしましょう。
2. **プロセスの作業ディレクトリ ≠ Agent の作業ディレクトリ**
   Hook プロセスは `hooks.json` の配置ディレクトリ（通常は `.agents/`）で起動します。スクリプト内で相対パスのまま `package.json` を読んだり `git status` を叩いたりすると空振りするため、必ず `stdin` から `.cwd` を取り出して `cd` してから操作してください。
3. **`stdout` に非 JSON テキストが 1 行でも混入するとパースエラーになる**
   デバッグ用の `echo` や、`ruff` / `pytest` / `git` の標準出力リダイレクト漏れが 1 行でも `stdout` に出ると、Antigravity 側の JSON パースが即座に失敗します。鉄則として、**最後に JSON を出力する 1 行を除き、スクリプト内のすべてのコマンド出力とログは `>&2`（stderr）へリダイレクト**しましょう。
4. **現時点でサポートされるのは `type: "command"` のみ**
   公式ドキュメントにも現在の制限として明記されているとおり、HTTP Webhook 型の Hook や、小型モデルに二次判定させる prompt-based Hook にはまだ対応していません。外部 HTTP API や別モデルを呼び出したい場合は、`command` 型のシェル／Python スクリプトでラップしてリクエストを送り、`timeout` を厳密に管理する必要があります。

最後に、これまで Claude Code の Hooks を書いてきた方が Antigravity へ移行する際、手癖でそのまま移植するとハマりやすい 3 つの違いを整理しておきます。

| 比較項目 | Antigravity (AGY) | Claude Code |
| :--- | :--- | :--- |
| **設定ファイルの場所** | 独立した `hooks.json`（`.agents/`、`~/.gemini/config/`、またはプラグインルート直下）。トップレベルを任意名でグループ化し `enabled` スイッチをサポート | `settings.json` / `settings.local.json` の `hooks` フィールド配下に記述 |
| **ペイロードのキー命名** | 一貫して **camelCase**（protojson：`conversationId`、`hookEventName`、`toolCall`、`stepIdx`） | **snake_case** が中心（`session_id`、`hook_event_name`、`tool_name`、`tool_input`） |
| **固有イベントと書き換え機能** | きめ細かい `PreInvocation` / `PostInvocation`（`injectSteps`、`metadata.user_markdown`、`force_continue` 対応）と、`PreToolUse` の浅いマージによる `overwrite` パラメータ書き換えを提供 | `PreToolUse` / `PostToolUse` / `UserPromptSubmit` / `Stop` などのイベントが中心で、パラメータ書き換えのフィールド構造とプロトコル命名が異なる |

次回はカスタマイズ・拡張の話題をさらに進め、MCP による外部ツール連携、遅延ローディング、そして MCP Apps の `ui://` 埋め込みインタラクティブ UI を徹底解説します。もし複数人開発の業務リポジトリへ Hooks を本格導入する応用例（字句解析・heredoc・Python AST で `bash -c` / `python -c` によるすり抜けを防ぐデュアルプロトコルインターセプタ）を先に読みたい場合は、[エンジニアリング実践 #3：プロジェクト単位の `.agent/` 分離、デュアルプロトコル Hooks と読み取り専用 DB/Redis プラグイン](/ja/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) もあわせてご覧ください。

---

## シリーズナビゲーション

- 目次：[Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)
- 前の記事：[Skills：`SKILL.md` の段階的読み込みとカスタムワークフローパッケージ](/ja/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/)
- 次の記事：[MCP と MCP Apps：外部ツール連携と `ui://` 埋め込みインターフェース](/ja/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)
