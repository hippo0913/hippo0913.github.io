---
title: Python SDK による拡張開発と Claude Code からの完全移行対照
date: 2026-11-28 20:00:00
updated: 2026-11-28 20:00:00
tags:
  - Antigravity
  - Gemini
  - エンジニアリング実践
categories:
  - Antigravity 実践
series: antigravity
series_index: 15
description: google-antigravity Python SDK の非同期コンテキスト管理、CapabilitiesConfig による権限スイッチ、thoughts/tool_calls のストリーミング監視を徹底解説し、Claude Code・Cursor・Codex・Gemini CLI から AGY へスムーズに移行するための実践チェックリストをまとめます。
cover: /img/antigravity/15-sdk-migration-cover.webp
---

これまでの 14 回で、Google Antigravity（AGY）を CLI ツールおよびチーム向けプラットフォームとして使いこなす方法はひと通り解説し終えました。最終回となる本記事では、現場導入で必ず直面する 2 つの現実的なテーマを扱います。1 つ目は、シェルスクリプト内の `agy -p` だけでは物足りず、Agent を Python サービスや自動評価スイートへ直接組み込みたい場合の公式 Python SDK の使い方。2 つ目は、すでに Claude Code・Cursor・Codex・Gemini CLI に蓄積してきた大量の MCP・Skills・Subagents・ルールファイルを、元の環境を一切汚さず一気に移行し、いつでも痕跡ゼロでロールバックできるようにする手順です。

いずれの内容も、公式の `sdk.md` リファレンスドキュメントおよび組み込みの `migrate-agent-settings` スキルと 1 項目ずつ照合して検証済みです。さっそく実践的なポイントと踏みがちな境界条件に入っていきましょう。

<!-- more -->

## 1. `agy -p` ではなく Python SDK を使うべきタイミング

第 02 回では非対話モードの `agy -p --output-format stream-json` を紹介しました。日々の GitHub Actions に自動レビューのステップを 1 つ足したり、シェルのパイプラインでテキスト加工を行ったりする程度であれば、CLI だけで十分であり、わざわざ Python 依存を導入する必要はありません。

一方で、次のようなケースに入る場合は、`google-antigravity` Python SDK へ切り替えたほうが圧倒的に扱いやすくなります。

| 比較軸 | `agy -p --output-format stream-json` | `google-antigravity` Python SDK |
| --- | --- | --- |
| 典型的な用途 | シェルパイプライン、CI の単一ステップコマンド、簡易スクリプト | Python サービスへの組み込み、自動テスト・評価フレームワーク |
| イベント消費 | stdout に流れる JSONL テキストストリームを手動パース | 本文ストリーム、`thoughts`、強い型付きの `tool_calls` を直接イテレート |
| ポリシーと権限 | グローバル設定、リポジトリ設定、CLI 引数に依存 | コード内で `LocalAgentConfig` と `CapabilitiesConfig` により明示宣言 |
| 対話機能の再利用 | 単発のヘッドレス実行、または `--resume` による継続実行 | `run_interactive_loop` の 2 行でカスタム対話ターミナルを起動可能 |

一言で使い分けるなら、外部からのジョブ起動には `agy -p` を使い、既存の Python 業務コード・pytest のアサーション・非同期ロギング基盤と密接に連携させたいときは迷わず Python SDK を選ぶのが定石です。

![google-antigravity Python SDK の実行アーキテクチャと Claude Code など4つのエコシステムからの移行マッピング](/img/antigravity/15-sdk-migration-map.webp)

## 2. `google-antigravity` Python SDK 実践ガイド

### 2.1 インストール：必ず PyPI wheel から導入し、ソースコードの直接コピーは避ける

公式 SDK リポジトリは GitHub の `google-antigravity/antigravity-sdk-python` にあり、インストールコマンドは至ってシンプルです。

```bash
pip install google-antigravity
```

{% note warning %}
**インストール時の重要な注意点**：手間を省こうとして、ソースリポジトリから `.py` ファイルを直接プロジェクトへコピーして実行しないでください。この SDK はコンパイル済みのランタイムバイナリに依存しており、そのバイナリは PyPI 上の各プラットフォーム向け wheel（platform-specific wheel）に同梱されて配布されます。対応するランタイムバイナリを確実に取得するため、必ず `pip install google-antigravity` でインストールしてください。
{% endnote %}

### 2.2 コアオブジェクトと「デフォルト読み取り専用」の安全設計

SDK のエントリポイントは非常に洗練されており、中核となるクラスは `Agent`、`LocalAgentConfig`、`CapabilitiesConfig` の 3 つだけです。

- `Agent(config)` は非同期コンテキストマネージャであり、`async with Agent(config) as agent:` で起動と解放を行います。内部のバイナリ探索、ツールの組み込み、Hook 登録、デフォルトポリシーの読み込みはすべてこのクラスが担い、ブロックを抜けると自動的にクリーンアップされます。
- `LocalAgentConfig(system_instructions=..., capabilities=...)` はシステムプロンプトと権限境界を宣言します。**デフォルトでは読み取り専用モードで起動する**（read-only by default）設計になっており、`capabilities` を渡さなければモデルは読み取りしかできません。明示的に `capabilities=CapabilitiesConfig()` を渡したときだけ、`edit_file` や `run_command` といったファイル書き込み・コマンド実行機能が有効化されます。

まずは最小構成の読み書きサンプルで、初期化と本文のストリーミング出力を確認してみましょう。

```python
import asyncio
import sys
from google.antigravity import Agent, LocalAgentConfig, CapabilitiesConfig


async def main() -> None:
    # デフォルトは読み取り専用。CapabilitiesConfig() を明示的に渡した場合のみ edit_file / run_command 等の書き込みツールを有効化
    config = LocalAgentConfig(
        system_instructions="You are an expert assistant for codebase navigation.",
        capabilities=CapabilitiesConfig(),
    )

    async with Agent(config) as agent:
        # agent.chat() は即座にレスポンスオブジェクトを返し、現在のコルーチンをブロックしない
        response = await agent.chat("Write a short python script to list files.")

        async for token in response:
            sys.stdout.write(token)
            sys.stdout.flush()
        print()


if __name__ == "__main__":
    asyncio.run(main())
```

### 2.3 3つの非同期ストリームと CI 監査スクリプト

`await agent.chat(...)` が返す `response` オブジェクトは、次の 3 本の非同期ストリームを同時に公開しており、エンジニアリングにおける監視やテストアサーションに非常に向いています。

1. **本文トークンストリーム**：`async for token in response:` により、最終回答のテキストを逐次取得できます。
2. **思考プロセスストリーム**：`async for thought in response.thoughts:` により、モデルの推論 delta をリアルタイムに監視できます。本文出力を汚染することなく、評価ログやフロントエンドのデバッグパネルへ独立して書き出せます。
3. **強い型付きのツール呼び出しストリーム**：`async for call in response.tool_calls:` により、型付きのツール呼び出しイベントをリアルタイムに受け取り、`call.name` と `call.args` をそのまま参照できます。

以下は、そのまま CI のセキュリティ巡回や評価スクリプトへ転用できる完全な実装例です。ここではあえて `capabilities` を渡さずにデフォルトの読み取り専用モードで Agent を動かし、`asyncio.gather` で本文・思考ストリーム・ツール呼び出しストリームを並行消費したうえで、書き込み系ツールが一切呼ばれていないことをアサーションで検証しています。

```python
import asyncio
import json
import sys
from pathlib import Path
from google.antigravity import Agent, LocalAgentConfig


async def stream_answer(response) -> str:
    chunks: list[str] = []
    async for token in response:
        sys.stdout.write(token)
        sys.stdout.flush()
        chunks.append(token)
    print()
    return "".join(chunks)


async def collect_thoughts(response) -> list[str]:
    thoughts: list[str] = []
    async for thought in response.thoughts:
        thoughts.append(str(thought))
    return thoughts


async def audit_tool_calls(response) -> list[dict]:
    records: list[dict] = []
    async for call in response.tool_calls:
        print(f"[ToolCall] {call.name} args={call.args}", file=sys.stderr)
        records.append({"name": call.name, "args": call.args})
    return records


async def run_ci_audit() -> None:
    # capabilities を渡さない：デフォルトの読み取り専用モードを強制維持
    config = LocalAgentConfig(
        system_instructions=(
            "あなたは CI セキュリティ巡回アシスタントです。リポジトリ設定の読み取りとリスク一覧の出力のみ行い、ファイルの変更は厳禁です。"
        ),
    )

    async with Agent(config) as agent:
        response = await agent.chat(
            "現在のリポジトリの CI 設定とスクリプトを確認し、過剰な権限や認証情報漏洩リスクのある箇所を列挙してください。"
        )
        answer, thoughts, tool_calls = await asyncio.gather(
            stream_answer(response),
            collect_thoughts(response),
            audit_tool_calls(response),
        )

    # 評価時の追跡のため監査トレースを永続化
    Path("audit-trace.json").write_text(
        json.dumps(
            {
                "answer_length": len(answer),
                "thought_chunks": len(thoughts),
                "tool_calls": tool_calls,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    # テストスイート内で型付きの tool_calls を直接アサート
    write_tools = {"edit_file", "write_file", "run_command"}
    violated = [c["name"] for c in tool_calls if c["name"] in write_tools]
    assert not violated, f"読み取り専用巡回で想定外の書き込みツールが呼び出されました: {violated}"


if __name__ == "__main__":
    asyncio.run(run_ci_audit())
```

### 2.4 わずか2行で立ち上げるカスタム対話ターミナル

無人のバッチ処理ではなく、固定のシステムプロンプトと権限セットを備えたチーム内向けの対話型 CLI アシスタントをパッケージ化したい場合は、`input()` ループを自前で組む必要はありません。SDK 組み込みの `run_interactive_loop` をそのまま再利用できます。

```python
import asyncio
from google.antigravity import Agent, LocalAgentConfig, CapabilitiesConfig
from google.antigravity.utils.interactive import run_interactive_loop


async def main() -> None:
    config = LocalAgentConfig(
        system_instructions="あなたはこのリポジトリのリリース当番アシスタントです。すべての変更前に影響範囲を要約してください。",
        capabilities=CapabilitiesConfig(),
    )
    async with Agent(config) as agent:
        await run_interactive_loop(agent)


if __name__ == "__main__":
    asyncio.run(main())
```

これを実行するだけで、すぐに使えるマルチターン対話ターミナルが立ち上がります。業務コード側で会話状態を手書き管理する手間を大幅に省けます。

![Python SDK による thoughts/tool_calls のストリーミング消費と可逆移行プラグインの実践チートシート](/img/antigravity/15-sdk-stream-demo.webp)

## 3. Claude Code / Cursor / Codex / Gemini CLI からのスムーズな移行

既存のヘビーユーザーが AGY を試そうとして二の足を踏みがちな最大の理由は、Claude Code や Cursor 上で長年育ててきた MCP・コマンド・Subagents・ルールファイル一式を作り直すのが面倒なうえ、移行作業で元のツール環境を壊してしまうのではないかという不安にあります。

### 3.1 公式推奨アプローチ：可逆な単一プラグインによる4ステップ移行

AGY には `migrate-agent-settings` スキルが標準搭載されており、チャットで「ローカルにある Claude Code / Cursor / Codex の設定を Antigravity へ移行してほしい」と伝えるだけで起動します。設計は非常に堅実で、核心となる方針はただ 1 つ——**移行対象をすべて 1 つの独立したプラグインディレクトリにまとめて格納し**（デフォルト推奨は `~/.gemini/config/plugins/migrated-settings/`）、**元ツールのファイルには一切触れない**ことです。

移行フローは必ず次の 4 ステップで進みます。

1. **Discover（読み取り専用の棚卸し）**：ローカルにある 4 つのエコシステムの設定パスをスキャンし、同時に `~/.gemini/config/` 内の既存 AGY 設定（MCP・Skills・Plugins）および現在ロード済みのルールと突合します（たとえば `~/.gemini/GEMINI.md` がすでに有効であれば自動スキップし、重複注入を防ぎます）。
2. **Confirm（計画の確認）**：移行元ごとに件数と名前を一覧化し、スキップ対象を明示したうえで提示します。チャット欄にトークンや API キーの平文が出力されることは一切ありません。**ユーザーが明示的に承認するまでディスクへの書き込みは 1 バイトも行われません**。また、現在のワークスペース配下に `.mcp.json` や `.cursor/rules/` が見つかった場合は、「グローバルプラグインへ入れると全ワークスペースに適用される」旨を事前に警告してくれるため、含めるかどうかを判断できます。
3. **Write（単一プラグインへの書き出し）**：`plugin.json`（有効フィールドは `name`・`displayName`・`version`・`description` の 4 つのみ）、`mcp_config.json`、`skills/`、`agents/`、`rules/` を生成します。
4. **Hand back（検証と引き渡し）**：書き出した `plugin.json` と `mcp_config.json` を再読み込みして JSON として正しくパースできるか検証し、プラグイン設定ページへのリンク `customization://migrated-settings` を提示します。

この設計の最大の強みは**完全な可逆性**です。動作を比較検証したあとで元に戻したくなったら、プラグイン画面から無効化するか、`~/.gemini/config/plugins/migrated-settings/` ディレクトリを丸ごと削除するだけで一瞬でクリーンな状態へ戻せます。元の Claude Code や Cursor の環境は一切無傷のまま保たれます。

{% mermaid %}
flowchart TD
    A["Step 1: 既存ツールの資産を読み取り専用で棚卸し<br/>Claude Code / Codex / Cursor / Gemini CLI"] --> B{"Step 2: 資産タイプ別に振り分け"}
    B -->|"MCP / Skills / Commands<br/>Subagents / Rules"| C["Step 3: 可逆な単一プラグインへ書き出し<br/>~/.gemini/config/plugins/migrated-settings/"]
    B -->|"Claude plugins/<br/>Gemini extensions/"| D["ネイティブコマンドで直接インポート<br/>agy plugin import claude / gemini"]
    B -->|"Hooks / Permissions<br/>Cursor DB ルール / 旧 SSE"| E["新仕様に沿って手動対応<br/>ルール書き換えまたは mcp-remote ブリッジ"]
    C --> F["Step 4: JSON 構文を検証<br/>customization://migrated-settings を引き渡し"]
    F --> G{"MCP variables の宣言あり?"}
    G -->|"はい: プラグインはデフォルト無効"| H["プラグイン画面で変数を入力後に手動で有効化"]
    G -->|"いいえ: 自動ロード"| I["次の対話ターンから即座に有効化"]
{% endmermaid %}

### 3.2 4つのエコシステムの設定ファイル対応一覧

自分で設定を照合したり手動で整理したりしたい場合は、以下の 4 列の対応表が `migrate-agent-settings` のスキャン対象パスすべてと一致しています。

| 移行元ツール | MCP 設定の場所 | Skills / Commands / Subagents | Rules / 指示ファイル |
| --- | --- | --- | --- |
| Claude Code | `~/.claude.json`（トップレベルの `mcpServers`）、`<workspace>/.mcp.json` | `~/.claude/skills/*/SKILL.md`、`~/.claude/commands/*.md`、`~/.claude/agents/*.md` | `~/.claude/CLAUDE.md` |
| Codex | `~/.codex/config.toml` の `[mcp_servers.<name>]` | `~/.codex/skills/*/SKILL.md`、`~/.codex/prompts/*.md` | `~/.codex/AGENTS.md` |
| Cursor | `~/.cursor/mcp.json`、`<workspace>/.cursor/mcp.json` | — | `<workspace>/.cursor/rules/*.mdc` |
| Gemini CLI | `~/.gemini/settings.json` の `mcpServers` | `~/.gemini/commands/**/*.toml` | `~/.gemini/GEMINI.md` |

### 3.3 移行時にもっとも踏みがちな5つの変換ルールと落とし穴

自動移行ツールを使ったあとや手動で調整する際、「実際にそのまま動くかどうか」を分けるのは次の 5 つの細かな仕様差です。

#### 1. Claude Code Subagent のツール名マッピングと必須フィールド

Claude Code の `~/.claude/agents/*.md` をプラグインの `agents/<name>.md` へ移行する場合、本文はそのまま system prompt として引き継げますが、YAML frontmatter には次の 4 箇所の書き換えが必須です。

- **役割の明示宣言**：メイン Agent として扱われてしまうのを防ぐため、`subagent: true` と `mainAgent: false` を必ず記述します。
- **ツール一覧の明示宣言**：AGY では `tools` を省略すると最小限の読み取り専用セットしか付与されません。そのため、移行元の Claude agent で `tools` が未指定（＝全ツール許可）だった場合は、移行時に `[read_file, edit_file, write_file, run_command, manage_task, search_web]` を明示的に補完します。
- **対応表に沿ったツール名の変換**：`Read`・`Glob`・`Grep` はすべて `read_file` に、`Edit`・`MultiEdit` は `edit_file` に、`Write` は `write_file` に、`Bash` は `run_command` と `manage_task` に、`WebSearch`・`WebFetch` は `search_web` にマッピングします。対応先が存在しない権限は削除し、ログとして記録しておきます。
- **独自フィールドの削除と名前衝突の回避**：`model` と `color` は削除します。また、Agent 名が組み込みまたは既存の Agent（`self`、`browser`、`research`、`deepagent`、`review-agent`）と衝突する場合は、`claude-reviewer` のように移行元プレフィックスを付けて回避します。

#### 2. Slash Commands / Prompts の Skill 変換と frontmatter 欠落による破棄の落とし穴

- `~/.claude/commands/*.md`、`~/.codex/prompts/*.md`、および Gemini CLI の `~/.gemini/commands/**/*.toml` は、いずれも `skills/<name>/SKILL.md` に変換されます。Gemini CLI のネストされたサブディレクトリパスは `-` で連結してスキル名にします（たとえば `git/commit.toml` は `git-commit`）。本文にはコマンド本体（TOML の場合は `prompt` フィールド）を使用します。
- コマンド内の `$ARGUMENTS`、`$1`、`{{args}}` は、「上記の手順をユーザーの現在のリクエストに対して適用する」といった自然言語の指示へ書き換える必要があります。
- **頻出の落とし穴**：Claude Code では `SKILL.md` の frontmatter 省略や `name` 欠落が許容されますが、AGY はそのようなファイルをそのまま破棄します。移行時はすべての `SKILL.md` に完全な YAML frontmatter を記述し、`name` をフォルダ名と厳密に一致させ、`description` を空にしないでください。元ディレクトリ配下の `scripts/` や `references/` はそのまま丸ごとコピーすれば動作します。

#### 3. Cursor `.mdc` から AGY Rules へのトリガーと glob 仕様

Cursor の `<workspace>/.cursor/rules/*.mdc` を個別の `rules/<name>.md` へ変換する際、トリガー条件は以下の優先順位でマッピングします。

1. `alwaysApply: true` → `trigger: always_on`
2. 空でない `globs` がある → `trigger: glob`
3. 空でない `description` がある → `trigger: model_decision`
4. 両方とも空 → `trigger: manual`

加えて、事前に押さえておくべきハード制約が 2 つあります。AGY の `globs` は単一のカンマ区切り文字列で記述する必要があり、絶対パスとファイル名の両方にマッチします。そのため、YAML リストはフラット化し、ブレース展開（`**/*.{ts,tsx}`）は `**/*.ts, **/*.tsx` へ展開し、相対パスには `**/` プレフィックスを補います（`src/**/*.ts` → `**/src/**/*.ts`）。また、ルールファイル 1 本あたりの上限は 24 KB です。元のファイルが上限を超える場合は黙って切り詰めるのではなく、パス単位で複数のルールへ分割し、ついでに「Bash ツールを使う」といった旧ツール固有の表現も取り除いておきましょう。

#### 4. MCP 環境変数と `variables` の直感に反する挙動

移行後の MCP エラーでもっとも多発するのがこの部分です。AGY プラグイン内の `mcp_config.json` は、**OS の環境変数を自動展開しません**。

- 有効なフィールドとして認識されるのは `command`、`args`、`env`、`cwd`、`url`、`headers`、`disabled`、`variables` のみです（`type`、`timeout`、`trust`、`alwaysAllow` は無視されます。Gemini CLI の `httpUrl` と Codex の `url` はともに `url` へマッピングし、Codex の `http_headers` は `headers` へ、`env_http_headers` と `bearer_token_env_var` は `headers` 内の `${X}` と `variables` 宣言へ変換します）。
- **単なるパススルー用の環境変数エントリは削除する**：元の stdio 設定の `env` に `"GITHUB_TOKEN": "${GITHUB_TOKEN}"`、`"GITHUB_TOKEN": "$GITHUB_TOKEN"`、あるいは Cursor 形式の `"${env:GITHUB_TOKEN}"` を書いていた場合、プラグイン側ではむしろこの行を削除します。削除すれば子プロセスが現在のシェル環境の同名変数をそのまま継承しますが、残したまま `variables` を設定しないと、リテラル文字列 `"${GITHUB_TOKEN}"` がそのまま渡ってしまいます。
- **実際に補間が必要なプレースホルダーには変数宣言を必須とする**：リモート MCP の `"Authorization": "Bearer ${API_KEY}"` のようなケースでは、`$X`・`${env:X}`・`${X:-default}` をすべて `${X}` に統一し（デフォルト値は説明文へ記載）、対象 server 配下に `variables` 配列（`name`・`title`・`description` を含む）を宣言します。注意点として、プラグイン内に `variables` を宣言した server が 1 つでもあると、そのプラグインはデフォルトで**無効状態**のまま読み込まれるため、プラグイン設定ページで値を入力してから手動で有効化する必要があります。
- **すべてのパスを事前に絶対パスへ展開する**：`cwd` は変数展開に対応しておらず、相対パスはプラグインディレクトリ自身を基準に解決されます。したがって `${workspaceFolder}`、`$HOME`、`~`、相対パス、`${CLAUDE_PLUGIN_ROOT}` は書き出し前にすべて実在する絶対パスへ展開しておきます。また、server 名が既存の AGY 設定と衝突する場合は、`claude-github` のように移行元プレフィックスを付与します。

#### 5. 自動移行できない4種類の明確な対象外アセット

以下の 4 種類はスクリプトで無理やり変換しようとせず、最初から境界を切り分けて適切な手段で対応したほうが確実かつ短時間で済みます。

| 自動移行できないアセット | 理由 | 正しい対処方法 |
| --- | --- | --- |
| Claude Code `settings.json` 内の `hooks` と `permissions` | ツール名（`Bash`/`Edit`）および protojson／ルール構文が異なるため | 本シリーズの #07（Hooks）および #14（権限エンジン）に沿って手動で書き換える |
| `~/.claude/plugins/` と `~/.gemini/extensions/` | 散在するユーザー設定ではなく、完結したプラグイン／拡張パッケージであるため | `agy plugin import claude` または `agy plugin import gemini` を直接実行する |
| Cursor クライアント内蔵 DB 内の個人ユーザールール | ファイルシステム上の設定ファイルではなく、アプリ内蔵ローカル DB に保存されているため | Cursor の設定画面から本文をコピーし、`~/.gemini/config/rules/` へ配置する |
| 旧版 SSE プロトコルの MCP（`"type": "sse"` または `/sse`） | AGY のリモート MCP は Streamable HTTP を前提としているため | まずは `/mcp` エンドポイントへの切り替えを優先し、非対応の場合は stdio ブリッジ `npx -y mcp-remote <url>` を使う |

## 4. 全15回を今日から実戦投入するための最小構成

本シリーズもこれで全 15 回が完結しました。あらゆる機能を一度にすべて導入する必要はありません。ご自身の立場でもっとも課題の大きい領域から小さく始めるのが近道です。

- **個人のメイン環境として切り替える**：まず `migrate-agent-settings` を一度実行して既存ツールの MCP と Skills を可逆プラグイン `migrated-settings` に収め、続けて `~/.gemini/config/AGENTS.md` と手に馴染むショートカット・`/plan` を整えれば、その日のうちに違和感なく実務へ移行できます。
- **チームのリポジトリ標準化を進める**：プロジェクトルートに簡潔な `AGENTS.md` とパス別に分割した `.agents/rules/*.md`（各 24 KB 以内）をコミットし、`hooks.json` と権限の `deny` ルールで機密ファイルと危険なコマンドを確実にロックしておけば、メンバー全員が `git pull` するだけで即座に適用されます。
- **エンジニアリング自動化と自動評価へ展開する**：シンプルな CI パイプラインはまず `agy -p --output-format stream-json` で組み込み、Python のテストスイートへ Agent を埋め込んで推論ストリームの監視や `tool_calls` の厳密なアサーションを行いたくなった段階で `google-antigravity` Python SDK を導入しましょう。デフォルトの読み取り専用モードから始め、必要な範囲だけ `CapabilitiesConfig` を開放するのが最も安全です。

---

## シリーズナビゲーション

- 目次：[Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)
- 前の記事：[権限エンジン、OS ターミナルサンドボックスと企業ポリシーガバナンス](/ja/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/)
- 関連シリーズ：[Google Antigravity (AGY) エンジニアリング実践 · 目次（全6回）](/ja/2026/11/28/antigravity/antigravity-advanced-series-index/) — マルチリポジトリのセッション分離、MCP 遅延起動プロキシ、デュアルプロトコル Hooks、マシン間のワンクリックバックアップを実践。
