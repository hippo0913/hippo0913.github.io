---
title: "単一規約で両ツールを駆動：AGENTS.md・Skills・MCP 共通化アーキテクチャ"
emoji: "📘"
type: "tech"
topics: ["claudecode", "antigravity", "mcp", "ai", "cli"]
published: true
---

:::message
この記事は筆者の技術ブログ [Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/?utm_source=zenn&utm_medium=syndication) の日本語版クロスポストです。
:::

![](https://hippo0913.com/img/ai-tools/dual-agent-ssot-cover.webp)

チーム内に **Claude Code** を使う人もいれば **Google Antigravity（AGY）** を使う人もおり、自分自身も頻繁に両方を行き来する――そんな環境では 2 週間も経たないうちに設定の二重管理が崩壊します。`CLAUDE.md` と `AGENTS.md` の内容が食い違い、Hook は 2 系統に増殖し、Skills は片方だけ更新されて乖離し、MCP の認証情報も複数の JSON に散らばっていきます。

前回の [Google Antigravity (AGY) vs Claude Code 実践選定とデュアルツール併用ガイド](https://hippo0913.com/ja/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) で「いつどちらを使うか」を整理しました。本記事では実践編として、**単一情報源（SSOT）共通化アーキテクチャ** を落とし込みます。保守対象を「1 つのルール正本・1 組の Skills・1 つの Hook コア・1 つのマスキング済み MCP テンプレート」だけに絞り、両ツールを同時に駆動しながら 30 行の CI スクリプトでドリフトを機械的に封じます。

---

## 1. デュアルツール構成リポジトリの 4 つの崩壊ポイントと基本原則

レイヤーを分けずに 2 系統の設定をリポジトリへ同居させると、不具合は決まって次の 4 箇所から噴き出します。

| 崩壊ポイント | 典型的な乖離・事故 | SSOT による収束策 |
| :--- | :--- | :--- |
| ルール層 | `CLAUDE.md` に書いた禁止事項を AGY が読まず、`.agents/rules/` の更新は CC に届かない | ルートの `AGENTS.md` を唯一の正本とし、`CLAUDE.md` は `@AGENTS.md` の薄い参照にする |
| スキル層 | 両者の `SKILL.md` 形式はほぼ同じなのに、物理コピーを 2 箇所に置いた瞬間に分岐する | `ai/skills/` に一元集約し、両ツールからシンボリックリンクまたは CI ハッシュ同期で参照 |
| フック層 | イベント名やブロック返却形式が異なり、正規表現を 1 本追加するたびに 2 箇所を修正 | 業務ルールを `guard_core.py` へ集約し、両側は `--protocol claude/agy` の薄い入口のみ配置 |
| MCP 層 | 平文シークレットが JSON に散乱し、並列セッションごとに重い Docker/Chrome が重複起動 | リポジトリにはマスキング済みテンプレートのみ置き、鍵は `~/.env.secrets`（`0600`）＋遅延起動プロキシへ |

設計全体を貫く原則は 1 つだけです。**業務ロジックは単一ソースに集約し、プロトコル差分だけを薄いアダプターで吸収する**（Core Once, Thin Adapters Everywhere）。

---

## 2. SSOT ディレクトリ構成：コア資産と薄いアダプターの分離

まず物理ディレクトリを明確に切り分けます。人間が保守するすべての資産を共有コアに集め、各ツールの専用ディレクトリは最小限のプロトコル入口だけを持ちます。

```mermaid
flowchart LR
    subgraph SSOT["共有コア (Git)"]
        R["AGENTS.md"]
        S["ai/skills/"]
        H["guard_core.py"]
        M["servers.template.json"]
    end

    subgraph CC["Claude Code 適合層"]
        C1["CLAUDE.md (@AGENTS.md)"]
        C2[".claude/settings.json"]
        C3[".claude/skills -> ai/skills"]
        C4[".mcp.json"]
    end

    subgraph AGY["Antigravity 適合層"]
        A1[".agents/skills -> ai/skills"]
        A2[".agents/hooks.json"]
        A3[".agents/plugins/*/mcp_config.json"]
    end

    R --> C1
    S --> C3
    S --> A1
    H --> C2
    H --> A2
    M --> C4
    M --> A3
```

リポジトリルートへ展開したツリーも非常にスリムで、プロダクトコードの見通しを邪魔しません。

```text
repo-root/
├── AGENTS.md                        # 唯一の共有ルール正本（10〜16KB に収める）
├── CLAUDE.md                        # 薄いラッパー：@AGENTS.md + CC 固有の制約
├── .mcp.json                        # Claude Code のプロジェクト単位 MCP 宣言
├── .claude/
│   ├── settings.json                # 権限許可リスト + Hooks (--protocol claude)
│   └── skills -> ../ai/skills       # 共通スキルディレクトリへのリンク
├── .agents/
│   ├── hooks.json                   # Hooks (--protocol agy)
│   ├── plugins/
│   │   └── repo-tools/
│   │       └── mcp_config.json      # AGY のプロジェクト単位 MCP 宣言（プラグイン配下に配置）
│   └── skills -> ../ai/skills       # 共通スキルディレクトリへのリンク
├── ai/
│   ├── skills/                      # 共通 SKILL.md と付属の検証スクリプト
│   └── mcp/
│       └── servers.template.json    # マスキング済み MCP テンプレート（平文鍵は厳禁）
└── scripts/
    └── agent-hooks/
        ├── guard_core.py            # 唯一の防御コア（コマンド遮断・シークレット検査）
        └── check_ssot_drift.py      # CI 向けのドリフト・予算チェックスクリプト
```

---

## 3. ルール層：`AGENTS.md` を正本にし、`CLAUDE.md` は薄い参照にする

ルール層で最も避けるべきことは 2 つ――二重記述と肥大化です。

Antigravity はディレクトリツリーを上位へ辿って `AGENTS.md` をネイティブ検出し、単一ファイルと総バイト数の上限を設けています（[Rules：AGENTS.md / GEMINI.md の階層探索とコンテキスト予算](https://hippo0913.com/ja/2026/11/28/antigravity/05-rules-agents-md-and-budget/) を参照）。Claude Code は `CLAUDE.md` をネイティブ読み込みしつつ、`@path/to/file` 記法で外部 Markdown を取り込めます（[公式ドキュメント精読：Claude がプロジェクトを記憶する仕組み](https://hippo0913.com/ja/2026/03/22/ai-tools/official-docs/memory/) を参照）。

この交点を使えばコピーゼロで共有できます。ビルドコマンド、コーディング禁止事項、コミット規約、ディレクトリ案内をルートの `AGENTS.md` にまとめ、サイズを **150 行／10KB 以内** に収めます。そのうえで `CLAUDE.md` は 5〜10 行の薄いエントリだけを残します。

```markdown
# Project Rules for Claude Code

@AGENTS.md

## Claude Code Specific
- 並列編集を実行する Subagents に、同一のロックファイルや設定ファイルを同時編集させない。
- コンテキスト使用率が 70% を超える前に、検証済みファイル一覧を残して `/compact` を実行する。
```

:::message
開発者モード未設定の Windows 環境がチームに含まれていてシンボリックリンクを使いにくい場合でも、`AGENTS.md` + `@AGENTS.md` はプレーンテキスト参照なので全 OS でそのまま動きます。`skills/` については 15 行ほどの同期スクリプトで symlink を置き換え、`.claude/skills/` と `.agents/skills/` のファイルハッシュが `ai/skills/` と一致することを CI で検証してください。
:::

---

## 4. Skills 層：1 つの `SKILL.md` で両ツールの段階的読み込みに対応

両ツールの Skills はどちらも **段階的開示（Progressive Disclosure）** を採用しています。起動時は短い `name` と `description` だけを読み込み、該当タスクに入った時点で初めて `SKILL.md` 本文と付属スクリプトを読み込みます。

同じスキルパックを両ツールで安定発火させるには、次の 3 つの互換規約を守るだけで十分です。

| 観点 | クロスツール互換の書き方 | 避けるべき落とし穴 |
| :--- | :--- | :--- |
| Front Matter | 共通の `name` と `description` フィールドのみに依存する | 片側専用の上級オプションを必須前提として書かない |
| 手順の記述 | 意図 ＋ CLI コマンドで動作を書く（例：`npm run build` を実行） | 特定ツール固有の内部ツール名を直書きせず、マッピングは Agent に委ねる |
| 決定論的な検証 | 複雑な集計・検証は同ディレクトリの `scripts/*.py` や `*.mjs` へ切り出す | 自然言語だけでモデルに数十ファイルを目視カウントさせない |

両ツールそれぞれの仕様詳細は、[Skills：SKILL.md の段階的読み込みとカスタムワークフローパッケージ](https://hippo0913.com/ja/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) と [公式ドキュメント精読：Agent Skills（スキル拡張）](https://hippo0913.com/ja/2026/03/21/ai-tools/official-docs/skills/) を参照してください。

---

## 5. Hooks 層：共通コア ＋ `--protocol` デュアルプロトコル実行フロー

Hooks は最も二重実装になりやすい層です。**プロトコルの入出力変換** と **業務ルール判定** を分離すると、実行時のやり取りは次のようにスッキリ整理できます。

```mermaid
sequenceDiagram
    participant CC as Claude Code
    participant AGY as Antigravity
    participant G as guard_core.py

    CC->>G: stdin JSON (--protocol claude)
    Note over G: command を統一抽出 + 正規表現/AST 検証
    G-->>CC: exit 2 + stderr ブロック理由

    AGY->>G: stdin protojson (--protocol agy)
    Note over G: 同じルールエンジンを再利用
    G-->>AGY: exit 0 + stdout {"decision":"allow|deny"}
```

以下はそのままカスタマイズして使えるデュアルプロトコル防御の最小骨格（`scripts/agent-hooks/guard_core.py`）です。

```python
#!/usr/bin/env python3
"""Claude Code と Antigravity 兼用のデュアルプロトコル・コマンドガード。"""
import argparse
import json
import re
import sys

BLOCKED_PATTERNS = [
    (re.compile(r"\bgit\s+push\s+.*--force\b"), "Force push is blocked by repo guard."),
    (re.compile(r"\brm\s+-rf\s+/(?:\s|$)"), "Root recursive deletion is strictly forbidden."),
    (re.compile(r"\b(?:cat|less|head|tail)\s+.*\.env\.secrets\b"), "Reading secret vault directly is blocked."),
]

def extract_command(payload: dict, protocol: str) -> str:
    """Claude Code と AGY のペイロードから実行コマンド文字列を正規化して抽出する。"""
    if protocol == "claude":
        tool_input = payload.get("tool_input") or {}
        return str(tool_input.get("command") or "")
    # AGY の PreToolUse protojson では toolCall.args.CommandLine にコマンドが入る
    tool_call = payload.get("toolCall") or {}
    args_obj = tool_call.get("args") or {}
    return str(args_obj.get("CommandLine") or args_obj.get("command") or "")

def evaluate_command(cmd: str) -> str | None:
    """ポリシー違反があればブロック理由を返し、問題なければ None を返す。"""
    for pattern, reason in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            return reason
    return None

def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--protocol", choices=["claude", "agy"], required=True)
    args = parser.parse_args()

    raw = sys.stdin.read().strip()
    if not raw:
        if args.protocol == "agy":
            print(json.dumps({"decision": "allow"}))
        return 0
    payload = json.loads(raw)
    cmd = extract_command(payload, args.protocol)
    reason = evaluate_command(cmd)
    if not reason:
        if args.protocol == "agy":
            print(json.dumps({"decision": "allow"}))
        return 0

    if args.protocol == "claude":
        # Claude Code: exit 2 で実行をブロックし stderr の内容をモデルへ返す
        print(f"[repo-guard] {reason}", file=sys.stderr)
        return 2

    # Antigravity: stdout に構造化 JSON の deny レスポンスを返す
    print(json.dumps({"decision": "deny", "reason": f"[repo-guard] {reason}"}))
    return 0

if __name__ == "__main__":
    sys.exit(main())
```

両ツールの設定では 1 行の薄い転送入口を置くだけです（**作業ディレクトリの違い**に注意してください）。
- `.claude/settings.json`：`python3 -B "$CLAUDE_PROJECT_DIR/scripts/agent-hooks/guard_core.py" --protocol claude`
- `.agents/hooks.json`：`python3 -B ../scripts/agent-hooks/guard_core.py --protocol agy`（AGY がプロジェクト単位の Hook を実行する際の CWD は `.agents/` ディレクトリ）

これ以降はガードの追加・変更も 1 ファイルだけで両ツールに即時反映されます。より高度な AST/heredoc バイパス対策や 1 秒未満の差分 `Stop` 品質ゲートは、[プロジェクト単位の .agent/ 分離、デュアルプロトコル Hooks と読み取り専用 DB/Redis プラグイン実践](https://hippo0913.com/ja/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) と [ローカル設定からマルチホスト運用へ：超高速 Stop ゲート、3プラグイン分割とホスト別オンオフ実践](https://hippo0913.com/ja/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) を参照してください。

---

## 6. MCP 分離と 30 行の CI ドリフト防止ゲート

MCP 側で守るべき境界は 3 つです。リポジトリにはマスキング済みテンプレート（`ai/mcp/servers.template.json`）だけを置いてトークンをすべて環境変数プレースホルダ化し、ローカルの実キーは `~/.env.secrets`（`chmod 600`）へ一元化してラッパーから該当プロセスへだけ注入します。さらに Chrome DevTools や Jira のような重いサービスには遅延起動 stdio プロキシを挟み、セッション開始時の不要なコンテナ起動やブラウザ表示を防ぎます。

プロジェクト単位 MCP の配置パスは両ツールで異なる点に留意してください。Claude Code はルートの `.mcp.json` を読み込みますが、Antigravity のプロジェクト単位 MCP は `.agents/plugins/<plugin>/mcp_config.json` に配置します（グローバル設定は `~/.gemini/config/mcp_config.json`。詳細は [MCP と MCP Apps：外部ツール連携と ui:// 埋め込みインターフェース](https://hippo0913.com/ja/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) を参照）。

構成を整えたら、次の 30 行の `scripts/agent-hooks/check_ssot_drift.py` を PR チェックまたは pre-commit へ組み込み、ルール肥大化とシークレット誤コミットを機械的にブロックします。

```python
#!/usr/bin/env python3
"""Claude Code と Antigravity 間で SSOT 不変条件が守られているか検証する。"""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
errors: list[str] = []

agents_md = ROOT / "AGENTS.md"
claude_md = ROOT / "CLAUDE.md"

# 1. ルートの AGENTS.md が存在し、クロスツール共通の安全予算（16 KB）以内であること
if not agents_md.is_file():
    errors.append("Missing root AGENTS.md")
elif agents_md.stat().st_size > 16 * 1024:
    errors.append(f"AGENTS.md exceeds 16KB budget ({agents_md.stat().st_size} bytes)")

# 2. CLAUDE.md は @AGENTS.md を参照する薄いラッパーにとどめること
if claude_md.is_file():
    cc_text = claude_md.read_text(encoding="utf-8")
    if "@AGENTS.md" not in cc_text:
        errors.append("CLAUDE.md does not include @AGENTS.md reference")
    if len(cc_text.encode("utf-8")) > 4 * 1024:
        errors.append("CLAUDE.md is too large; move shared rules into AGENTS.md")

# 3. コミット対象の MCP / settings ファイルにハードコードされたシークレットが混入していないこと
SECRET_RE = re.compile(r"(?:sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,})")
scan_targets = [
    ROOT / ".mcp.json",
    ROOT / ".claude/settings.json",
    ROOT / ".agents/hooks.json",
    *ROOT.glob(".agents/plugins/*/mcp_config.json"),
]
for p in scan_targets:
    if p.is_file() and SECRET_RE.search(p.read_text(encoding="utf-8")):
        errors.append(f"Potential hardcoded secret detected in {p.relative_to(ROOT)}")

if errors:
    print("SSOT drift check FAILED:\n - " + "\n - ".join(errors), file=sys.stderr)
    sys.exit(1)
print("SSOT drift check PASSED.")
```

---

## 7. 適用境界：どんなケースではこの構成を**採用すべきでないか**？

どんな抽象化にも保守コストが伴います。次の 3 つのケースでは、単一ツールのネイティブ設定をそのまま使う方が合理的です。

1. 個人の一時的なデモや単一ツールしか使わないリポジトリ：`ai/` 層やプロトコル適合層を挟むのは過剰設計であり、`AGENTS.md` か `CLAUDE.md` のどちらか 1 つで十分です。
2. 片側の固有機能に深く依存するプロジェクト（AGY の `ui://` MCP Apps や Claude Code 専用プラグイン機構など）：「統一」のために固有機能を最小公約数へ削ぎ落とすのではなく、専用設定はそれぞれのディレクトリへ素直に残してください。
3. CI がまだ整っておらず、ルール変更をレビューする体制もない初期リポジトリ：`check_ssot_drift.py` による歯止めがない状態でディレクトリだけ増やすと、かえって新規参加者の学習コストが上がります。

---

## まとめ：15 分で導入する 5 ステップ手順

チームで確実に両ツールを併用する前提が固まったら、次の 5 ステップで移行するのが最も安定します。

1. 共通のエンジニアリング禁止事項をルートの `AGENTS.md`（10〜16KB 以内）へ集約し、`CLAUDE.md` を `@AGENTS.md` の薄い参照へ変更する。
2. 再利用ワークフローを `ai/skills/` へ移し、両ツールからシンボリックリンクまたは同期検証スクリプトで共有する。
3. 誤削除防止や差分ゲートを `scripts/agent-hooks/guard_core.py` へ切り出し、両側の設定は `--protocol` 転送のみにする。
4. リポジトリにはマスキング済み MCP 宣言だけを残し、ローカル鍵は `~/.env.secrets`（`0600`）へ統一、重いサービスには遅延起動プロキシを挟む。
5. `check_ssot_drift.py` を PR ゲートへ組み込み、マージ前にルール肥大化と認証情報の誤コミットを自動で遮断する。

関連ガイド：
- 選定と併用パターン：[Google Antigravity (AGY) vs Claude Code 実践選定とデュアルツール併用ガイド](https://hippo0913.com/ja/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- 両ツールのトラブル早見表：[Claude Code 頻出トラブル FAQ](https://hippo0913.com/ja/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/) ｜ [Google Antigravity (AGY) 実践 FAQ](https://hippo0913.com/ja/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 別マシンへのワンクリック同期：[ローカル AGY 環境のバックアップ、クロスプラットフォーム対応と新規マシンへのワンクリック構築実践](https://hippo0913.com/ja/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)

---

元記事：[Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/?utm_source=zenn&utm_medium=syndication)（7 言語アーカイブ：[hippo0913.com/ja/](https://hippo0913.com/ja/?utm_source=zenn&utm_medium=syndication)）
<!-- zenn-retry: 2026-12-26T02:43:23.723Z -->
