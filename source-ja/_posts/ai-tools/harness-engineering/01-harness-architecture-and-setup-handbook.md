---
title: "Agent Harness 構築：規約・隔離・Hooks"
date: 2026-12-10 09:10:00
updated: 2026-12-10 16:20:00
tags:
  - エンジニアリング実践
  - コンテキストとルール
  - Hooks と自動化
  - MCP とツール連携
categories:
  - AI ツールシリーズ
series: harness-engineering
series_index: 1
description: "既存 Git リポジトリへ最小 Agent Harness を導入：軽量 AGENTS.md、JSON タスク一覧、OS サンドボックス、MCP 最小権限、実行可能な Hooks を解説。"
cover: /img/harness-engineering/01-setup-cover.webp
---

リポジトリのルートに 500 行のプロンプトを置いても、Coding Agent が破壊的なコマンドを実行したり、モジュール境界をまたいでコードを書き換えたりするのは防げません。さらにありがちなのが、テストを最後まで走らせずに「修正完了しました」と宣言してしまうケースです。文章で何度言い聞かせても、モデルは少し文脈が進むと簡単に忘れてしまいます。

本記事では、既存の Git リポジトリへそのまま組み込める最小限のガードレールを 4 ステップで解説します。所要時間はおよそ 30 分です。構成要素は、軽量な規約インデックス、ディスクに永続化する JSON タスク一覧、OS サンドボックスと MCP の権限境界、そして自動ブロックと修正ヒントを返す Hooks スクリプトの 4 点です。

**前提環境**：ローカル環境に Git 2.30+、Python 3.10+、`jq`、および Claude Code または OpenAI Codex CLI が導入されていること。OS サンドボックスを有効にする場合、Linux / WSL2 では `bubblewrap`（`bwrap`）と `socat` が必要です（macOS は標準搭載の `sandbox-exec` をそのまま利用します）。

<!-- more -->

---

## 1. 全体構成：リポジトリに配置する 4 種類のファイル

Birgitta Böckeler は Martin Fowler のブログで、外周の制約を **行動前に方向を示す仕組み（Guides）** と **行動後に検証する仕組み（Sensors）** の 2 つに分けています。これをリポジトリへ落とし込む際は、責務ごとに 4 層へ整理し、ルート直下は業務コードと混ざらないよう最小限に留めます。

| レイヤー | 管理対象 | 対応ファイル | 業界の参考事例 |
| :--- | :--- | :--- | :--- |
| 規約ナビゲーション | 行動前の道案内（どこに何があるかを示す） | `AGENTS.md`、`ARCHITECTURE.md` | OpenAI の約 100 行索引、HumanLayer のルート `< 60` 行 |
| 状態とタスク | セッション横断の進捗記録、検収項目の改ざん防止 | `docs/`、`feature_list.json`、`claude-progress.txt`、`init.sh` | Anthropic の長期タスク引継ぎ 3 点セット |
| 実行と隔離 | 読み書き可能ディレクトリ、ネットワーク、ツール権限の制限 | `.claude/settings.json`（sandbox）、`config.toml`、Git Worktree、`.mcp.json` | Claude Code `bwrap`/`Seatbelt`、Codex のサンドボックスと承認分離 |
| 自動検証 | 実行前の危険コマンド遮断、終了前の品質ゲート検査 | `.claude/hooks/`、カスタム linter、CI | Claude `PreToolUse`/`Stop` の `exit 2`、OpenAI の 6 層依存 linter |

ディレクトリ構成のひな形は次の通りです。

```text
repo-root/
├── AGENTS.md                        # 唯一の入口インデックス（100 行未満）
├── CLAUDE.md                        # 任意の薄いラッパー：@AGENTS.md のみ記述
├── ARCHITECTURE.md                  # アーキテクチャ階層とモジュール境界の説明
├── init.sh                          # 環境起動とベースラインのスモークテスト
├── feature_list.json                # 構造化タスクと検収手順
├── claude-progress.txt              # セッション横断の引継ぎログ
├── docs/
│   ├── design-docs/                 # モジュール設計ドキュメント（オンデマンド参照）
│   └── exec-plans/                  # フェーズ計画と設計判断ログ
├── .mcp.json                        # プロジェクト単位の MCP サーバー定義
└── .claude/
    ├── settings.json                # サンドボックス・権限・Hooks 登録
    └── hooks/
        ├── pre_bash_guard.py        # 実行前に危険コマンドやリスト改ざんを遮断
        └── stop_quality_gate.py     # 終了前に高速な Schema / 型チェックを実行
```

ここから上から順に、4 つのステップで最小ループを組み上げていきます。

---

## 2. Step 1 入口インデックスを書く：`AGENTS.md` は百科事典ではなく目次にする

リポジトリの規約を書くときに最も陥りやすいのが、コーディング規約・業務背景・デプロイ手順まで全部をルートファイルへ詰め込んでしまうパターンです。HumanLayer の実測によれば、最先端モデルが安定して守れる個別指示はおよそ **150〜200 件** 程度で、そのうち Claude Code 自身のシステムプロンプトがすでに約 **50 件** を消費しています。ルートファイルが数百行に膨らむと注意力が薄まり、本当に重要な禁止事項がかえって抜け落ちます。

OpenAI が Codex で 5 か月間に約 100 万行のコードと 1,500 件の PR を出荷した際も、ルートの `AGENTS.md` は **100 行以内** に抑えていました（HumanLayer は `< 60` 行を推奨しています）。ルートはあくまで目次に徹し、詳細は `ARCHITECTURE.md`、`docs/design-docs/`、`docs/exec-plans/` に切り出して必要なときだけ読ませます。

そのままリポジトリへ入れて調整できる約 35 行の最小テンプレートを載せておきます。

```markdown
# AGENTS.md

作業開始前に本ページの目次を確認し、現在のタスクに応じて必要なサブドキュメントだけを参照すること。

## 1. コアコマンド
- ベースライン確認：`bash ./init.sh`
- 高速チェック：`npm run typecheck && npm run lint`
- 単体テスト回帰：`npm test -- <path>`

## 2. ドキュメント索引（オンデマンド参照）
- アーキテクチャ階層と依存方向：`ARCHITECTURE.md`
- モジュール設計規約：`docs/design-docs/`
- 現在のフェーズ計画：`docs/exec-plans/`
- 機能検収チェックリスト：`feature_list.json`
- 前回の引継ぎログ：`claude-progress.txt`

## 3. ハード境界（Hooks と Linter と併用）
- 1 セッションにつき `feature_list.json` の `passes: false` 項目を 1 件だけ担当すること。
- `feature_list.json` の既存フィールド変更やテストアサーション削除は禁止。全検証の通過後にのみ `passes` を `true` へ更新する。
- レイヤーをまたぐ不正インポートは禁止。linter が依存方向エラーを出したら指示に従って配置を修正する。
- 終了前にベースライン確認を通し、アトミックな Git コミットと引継ぎログ更新を済ませること。

## 4. 作業開始手順
1. `git status` を実行し、`claude-progress.txt` を読む。
2. `bash ./init.sh` を走らせてベースラインが正常であることを確認する。
3. 単一機能の実装と検証を完了させてから状態を更新して終了する。
```

`AGENTS.md` に入れてはいけない内容が 2 種類あります。1 つ目はインデント・クォート・import 順といったフォーマット規約で、これは `ruff`、`eslint`、`prettier` に任せるべきです。自然言語で書いてもコンテキストを浪費するだけで徹底できません。2 つ目は古くなった一度限りのトラブルシュートメモで、残しておくと後続セッションの判断を誤らせます。規約ファイルのスリム化や複数ツールでの共通化については、[CLAUDE.md を書くときに避けたい 7 つのアンチパターン](/ja/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) および [単一規約で両ツールを駆動](/ja/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) で詳しく扱っています。

---

## 3. Step 2 状態とタスク一覧をディスクに落とす：`init.sh`・JSON・引継ぎログ

コンテキストウィンドウはいずれ上限に達し、新しいセッションを開いた時点で Agent は前回の作業内容を覚えていません。Anthropic は 2025 年 11 月の長期タスク実践で、初期構築（Initializer）と逐次実装（Coding）を分離し、ディスク上の 3 ファイルで状態を引き継ぐ構成を採用しました。

### タスク一覧に Markdown ではなく JSON を使う理由

`TODO.md` に `- [ ]` のチェックボックスを書くと、長期タスクの途中でモデルが検収条件を書き換えたり、実装の難しい項目をそっと消して完了扱いにしたりすることがあります。Anthropic の実測では、固定スキーマの `feature_list.json` に切り替えると構造破壊や勝手な項目削除が大幅に減りました。さらに、外側の Hook スクリプトから `jq` で必須フィールドの欠落を機械的に検査できるのも大きな利点です。

ルートに `feature_list.json` を配置します。

```json
[
  {
    "id": "AUTH-001",
    "category": "functional",
    "description": "正しいメールアドレスとパスワードでログインすると有効なセッション Cookie を返す",
    "steps": [
      "ローカルサーバーを起動し /login ページへアクセスする",
      "テストアカウントを入力してフォームを送信する",
      "API が 200 を返し Set-Cookie に HttpOnly 属性が付与されていることを確認する",
      "/dashboard をリロードしてもログイン状態が維持されることを確認する"
    ],
    "passes": false
  },
  {
    "id": "AUTH-002",
    "category": "security",
    "description": "パスワードを 5 回連続で誤入力すると一時的なレート制限が発動し 429 を返す",
    "steps": [
      "誤ったパスワードで POST /api/login を 5 回連続送信する",
      "6 回目のリクエストでステータス 429 と Retry-After ヘッダーが返ることを確認する"
    ],
    "passes": false
  }
]
```

運用ルールは 1 つだけです。初期化時にすべての `passes` を `false` にしておき、記載された `steps` をすべて実機・テストで通し終えた項目だけ `passes` を `true` に書き換えます。

### `init.sh` でベースラインを確認し、ログで文脈をつなぐ

新しいセッションで最も怖いのは、すでに壊れているブランチの上からそのまま編集を始めてしまうことです。べき等でフェイルファストな `init.sh` を用意し、依存チェック・型チェック・残タスク集計を 1 コマンドにまとめます。

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "[init] 1/3 ワークスペースと必須依存を確認中..."
command -v jq >/dev/null || { echo "jq が見つかりません。先にインストールしてください"; exit 1; }
jq -e 'type == "array" and length > 0' feature_list.json >/dev/null

echo "[init] 2/3 型チェックと静的解析を実行中..."
if [ -f package.json ]; then
  npm run --silent typecheck
fi

echo "[init] 3/3 未完了タスクを集計中..."
PENDING=$(jq '[.[] | select(.passes == false)] | length' feature_list.json)
echo "[init] ベースライン正常。現在の未完了項目数: ${PENDING}"
```

実行権限（`chmod +x init.sh`）を付与したら、ルートに `claude-progress.txt` を作り、毎回のセッション終了時に 4〜5 行の定型ログを追記します。

```text
[2026-12-10 10:15] feature=AUTH-001 status=done commit=a1b2c3d
verified: init.sh passed; auth e2e suite (4/4) passed
next: AUTH-002 (login rate-limit middleware)
notes: レート制限カウンタはインメモリ保持のため、単体テストでは毎回状態をリセットすること
```

次のセッションでは引継ぎログを読み、`bash ./init.sh` を 1 回走らせるだけで、30 秒以内に前回の到達点とブランチの健全性を把握できます。

---

## 4. Step 3 実行隔離を整える：OS サンドボックス・Worktree・MCP 権限

アプリケーション層の正規表現ブラックリストだけでは迂回を防げません。base64 エンコードしたシェルコマンドや一時スクリプト 1 本で簡単にすり抜けられてしまいます。信頼できる隔離を実現するには、OS レベルのサンドボックス、Git Worktree、ツールホワイトリストまで落とし込む必要があります。

### 1. OS レベルのファイルシステム・ネットワークサンドボックス

Claude Code は `.claude/settings.json` から OS サンドボックスを直接有効化できます。Linux / WSL2 では内部的に `bubblewrap`（`bwrap`）でファイルシステムを、`socat` でネットワークを隔離し、macOS では標準の `sandbox-exec` を使用します。サンドボックスなしへのフォールバック経路は確実に塞いでおきましょう。

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  }
}
```

3 つのキーの役割は明快です。`enabled` でサンドボックスを有効化し、`allowUnsandboxedCommands: false` でブロックされたコマンドのホスト側再実行を禁止します。`failIfUnavailable: true` を入れておけば、`bwrap` や `socat` が欠けている環境でも黙って素通しせずエラーで停止します。

OpenAI Codex CLI を併用する場合は、`~/.codex/config.toml` でサンドボックス範囲と承認ポリシーを分離して設定します。

```toml
# 書き込み先を現在のワークスペース配下のみに制限
sandbox_mode = "workspace-write"
# サンドボックス外へのアクセスや高リスク操作のときだけ承認を求める
approval_policy = "on-request"
```

複数ブランチの作業を並列で進める場合は、さらに Git Worktree を重ねてディレクトリ自体を分けます。`claude --worktree feature-auth`（あるいは手動で `git worktree add ../wt-auth -b feat/auth`）を使えば、各 Agent が独立した作業ツリーで動くため、万が一大きく壊しても worktree ごと削除すればメインブランチへ影響しません。

### 2. MCP 権限：公開面（Exposure）と実行許可（Approval）を分けて考える

MCP（Model Context Protocol）サーバーを接続する際は、権限管理を次の 2 軸に分けて設計します。

- **公開するツール範囲（Exposure）**：コンテキストへ読み込むツール Schema が増えるほど Token を消費し、誤呼び出しも増えます。そのタスクで本当に使うサーバーだけをマウントします。
- **実行を許可するツール（Approval）**：`permissions.allow` / `deny` や SDK の `allowed_tools` ホワイトリストで実行権限を絞ります。

ここで見落としがちな点として、MCP ツール定義にある `readOnlyHint` はサーバー側の自己申告にすぎず、**あくまで参考ヒント（advisory only）** でありセキュリティ境界ではありません。サーバー実装のバグや暗黙の書き込み副作用があれば、`readOnlyHint: true` でも外部状態は書き換わります。承認スキップの根拠にしてはいけません。

ルールを設計する際は、Claude Code の評価優先順位（高い順）を押さえておくと混乱しません。

```text
PreToolUse hooks  ──▶  deny rules  ──▶  ask rules  ──▶  permission modes  ──▶  allow rules
  (最優先ブロック)      (ハード拒否)      (手動承認)       (plan/acceptEdits 等)    (ホワイトリスト許可)
```

遮断と許可は非対称に動きます。`PreToolUse` の拒否（または `exit 2`）は最優先で効くため `bypassPermissions` を有効にしていても止められますが、逆に Hook が `allow` を返しても `settings.json` の静的 `permissions.deny` は**突破できません**。両者が重層的に適用されます。

---

## 5. Step 4 Hooks と修正ヒント付き Linter を組み込む

即時フィードバックがないと、Agent は誤った前提のまま最後まで突き進み、エラーだらけの差分を提出しがちです。よくある違反を Hooks に組み込み、問題が出た瞬間に理由と修正方法を戻してあげれば、次のターンで自律的に軌道修正してくれます。

### 1. `.claude/settings.json` に `PreToolUse` と `Stop` を登録する

先ほどのサンドボックス設定、静的拒否ルール、2 種類の Hook を 1 つの `.claude/settings.json` にまとめます。シェル実行前に `PreToolUse`、セッション終了直前に `Stop` を通します。

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  },
  "permissions": {
    "deny": [
      "Read(.env)",
      "Read(.env.*)",
      "Bash(rm -rf *)",
      "Bash(git push --force*)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/pre_bash_guard.py"
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/stop_quality_gate.py"
          }
        ]
      }
    ]
  }
}
```

Claude Code は Hook 起動時に `tool_name` と `tool_input` を含む JSON を `stdin` へ渡します。プロトコルは単純で、`exit 0` なら通過、`exit 2` なら強制ブロックとなり、`stderr` に出力したメッセージがそのままモデルへフィードバックされます。

### 2. `PreToolUse` ガードスクリプト（`.claude/hooks/pre_bash_guard.py`）

高リスクなシェルコマンドを遮断しつつ、リダイレクトや `sed -i` で `feature_list.json` を丸ごと上書きする操作も止めます。

```python
#!/usr/bin/env python3
"""PreToolUse guard: block destructive shell commands and contract tampering."""
import json
import re
import sys

BLOCKED_PATTERNS = [
    (
        re.compile(r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*f\b|\brm\s+-[a-zA-Z]*f[a-zA-Z]*r\b"),
        "rm -rf の実行は禁止されています。git clean -n で確認するか、個別の不要ファイルのみ削除してください。",
    ),
    (
        re.compile(r"\bgit\s+push\b.*(?:--force|-f\b)"),
        "リモートブランチへの force push は禁止されています。同期が必要な場合は人間へ確認してください。",
    ),
    (
        re.compile(r"\bgit\s+reset\s+--hard\b"),
        "git reset --hard による変更破棄は禁止されています。git checkout -- <file> で対象ファイルのみ戻してください。",
    ),
    (
        re.compile(r"(?:>|tee\s+|sed\s+-i).*feature_list\.json"),
        "シェル経由での feature_list.json 上書きは禁止されています。Edit ツールで検証済み項目の passes のみ更新してください。",
    ),
]


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError as exc:
        print(f"[guard] Hook JSON 入力の解析に失敗しました: {exc}", file=sys.stderr)
        return 2

    cmd = str(payload.get("tool_input", {}).get("command", ""))
    for pattern, remediation in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            print(f"[guard BLOCKED] コマンドがガードに抵触しました: {cmd}", file=sys.stderr)
            print(f"[remediation] {remediation}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

> 補足：`rm -rf` と `git push --force` を `permissions.deny` とスクリプトの両方に書いているのは意図的な多層化です。前者がハード拒否を担い、後者が遮断時の `[remediation]` で安全な代替コマンドをモデルへ教えます。正規表現だけでは意図的な回避を防ぎきれないため、前段の OS サンドボックスと後段の `Stop` 検証を必ず併用します。

### 3. `Stop` 終了ゲートスクリプト（`.claude/hooks/stop_quality_gate.py`）

モデルが作業完了を宣言する直前に、`feature_list.json` のスキーマと必須キーが壊れていないかを検証し、10 秒以内で終わる高速な型チェックを実行します。冒頭で `stop_hook_active` を判定しているのは、修正が通らないときに無限ループへ陥るのを防ぐためです。

```python
#!/usr/bin/env python3
"""Stop hook quality gate: validate contract schema and run fast lint."""
import json
import subprocess
import sys
from pathlib import Path

REQUIRED_KEYS = {"id", "category", "description", "steps", "passes"}


def check_feature_contract(path: Path) -> str | None:
    if not path.exists():
        return "feature_list.json が見つかりません。ワークスペースのファイルを確認してください。"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return f"feature_list.json の JSON 構文が破損しています: {exc}"
    if not isinstance(data, list) or not data:
        return "feature_list.json は空でない配列である必要があります。"
    for idx, item in enumerate(data):
        if not isinstance(item, dict) or not REQUIRED_KEYS.issubset(item):
            return f"feature_list.json の {idx} 番目に必須キーが不足しています: {sorted(REQUIRED_KEYS)}"
        if not isinstance(item.get("passes"), bool):
            return f"feature_list.json の {idx} 番目の passes は真偽値である必要があります。"
    return None


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError:
        payload = {}

    # Stop ゲートの連続ブロックによる無限ループを防止
    if payload.get("stop_hook_active"):
        return 0

    err = check_feature_contract(Path("feature_list.json"))
    if err:
        print(f"[stop-gate BLOCKED] {err}", file=sys.stderr)
        return 2

    if Path("package.json").exists():
        res = subprocess.run(
            ["npm", "run", "--silent", "typecheck"],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if res.returncode != 0:
            msg = (res.stderr or res.stdout).strip()[-600:]
            print(f"[stop-gate BLOCKED] typecheck が失敗しました:\n{msg}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

2 つの Hook が連携する一連のやり取りは次の図の通りです。

{% mermaid %}
sequenceDiagram
    participant Agent as Coding Agent
    participant Gate as Hook Gate
    participant Env as Sandbox / Linter
    participant Repo as Git Repo

    Agent->>Gate: PreToolUse (stdin JSON)
    alt 危険パターンに一致
        Gate-->>Agent: exit 2 + stderr 修正ヒント
        Agent->>Agent: 安全なコマンドへ書き換えて再試行
    else 検証通過
        Gate->>Env: exit 0 実行許可
        Env->>Repo: サンドボックス内で編集・テスト実行
        Env-->>Agent: 実行結果を返却
    end

    Agent->>Gate: Stop セッション終了要求
    Gate->>Env: JSON 契約検証 + 高速 Lint
    alt 検証失敗
        Gate-->>Agent: exit 2 + stderr エラー箇所
        Agent->>Agent: 残存エラーを修正
    else 全チェック通過
        Gate-->>Agent: exit 0 完了を許可
    end
{% endmermaid %}

### 4. カスタム Linter のエラー文に修正方針を埋め込む

一般的な linter のように `Import forbidden` とだけ出力すると、モデルは正解にたどり着くまで 2〜3 ターン試行錯誤しがちです。OpenAI が Codex で紹介した工夫は実践的で、各ドメインを次の 6 層単方向依存に固定しています。

```text
Types ──▶ Config ──▶ Repo ──▶ Service ──▶ Runtime ──▶ UI
```

ログや認証といった横断的関心事はすべて `Providers` 経由で注入します。逆方向のインポート（例：`Repo` から `Service` を参照）を検知した際は、エラーメッセージ自体に直し方まで含めます。

```text
[ARCH-001] 依存方向違反: src/repo/user_repo.ts が src/service/auth.ts をインポートしています
許可される順序: Types -> Config -> Repo -> Service -> Runtime -> UI
修正ガイド: 共通型は src/types/ へ移すか、Providers インターフェース経由で Service へ依存注入してください。
```

この案内が入っていれば、モデルは設計ドキュメントを読み直さなくてもほぼ 1 ターンで正しく修正できます。Hooks 設計のさらなる詳細は、[Hooks で Claude Code ワークフローを守る](/ja/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) と [超高速 Stop ゲートと 3 プラグイン分割実践](/ja/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) もあわせてご覧ください。

---

## 6. 導入直後のセルフチェックと、よくある 3 つの落とし穴

ファイルを配置したら、いきなり実タスクを投げる前に次の 5 コマンドで動作を確認しておきましょう。

```bash
# 1) feature_list.json の構造と必須キーを検証（期待値: 終了コード 0、件数出力）
jq -e 'select(type == "array" and all(.[]; has("id") and has("category") and has("description") and has("steps") and (.passes | type == "boolean"))) | length' feature_list.json

# 2) 危険コマンドで PreToolUse 遮断を模擬（期待値: 終了コード 2、stderr に [guard BLOCKED]）
printf '{"tool_name":"Bash","tool_input":{"command":"rm -rf build/"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 3) 安全なコマンドの通過を確認（期待値: 終了コード 0、stderr 出力なし）
printf '{"tool_name":"Bash","tool_input":{"command":"git status --short"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 4) Stop 終了ゲートの単体テスト（期待値: 終了コード 0）
printf '{"stop_hook_active":false}' \
  | python3 .claude/hooks/stop_quality_gate.py; echo "exit=$?"

# 5) ベースラインスクリプトと OS サンドボックス依存を確認（期待値: 終了コード 0）
bash ./init.sh && ((command -v bwrap && command -v socat) || command -v sandbox-exec)
```

期待される出力は次の通りです。1 番目は正の整数（例：`2`）を出力し、2 番目は `[guard BLOCKED]`、`[remediation]`、`exit=2` を表示します。3・4 番目はエラーなしで `exit=0` となり、5 番目は `[init] ベースライン正常` とサンドボックスバイナリのパスを出力します。

最後に、環境構築時によく踏みがちな 3 つの落とし穴を挙げておきます。

- **数分かかるフルテストを `Stop` Hook に入れない**：モデルが手を止めようとするたびに `Stop` が走るため、十数秒を超えたりタイムアウトしたりすると対話が滞り、最悪の場合はループに陥ります。`Stop` には 10 秒以内で終わる契約チェック・型チェック・差分 Lint だけを入れ、全量テストや E2E は明示的な検収ステップや CI に任せます。
- **`readOnlyHint` や「本番 DB を消さないこと」といったプロンプトだけに頼らない**：外部への書き込み、機密ディレクトリ、本番クレデンシャルは、必ず OS サンドボックス、`permissions.deny`、`PreToolUse` の組み合わせで物理的に遮断します。
- **`AGENTS.md` をパッチ置き場にして追記し続けない**：ミスのたびに 10 行ずつ書き足していくと 2 週間で 200 行を超え、肝心の制約が埋もれてしまいます。機械的な検査は linter へ、危険操作の遮断は Hook へ、詳しい説明は `docs/` へ逃がし、ルートは常に軽く保ちます。

---

**関連記事**

- [Agent Harness エンジニアリング・目次](/ja/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness 実践：引継ぎと並列開発](/ja/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/)
- [Agent Harness 落とし穴：現場の実践知まとめ](/ja/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)
