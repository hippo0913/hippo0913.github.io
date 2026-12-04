---
title: "Hooks で Claude Code ワークフローを守る"
date: 2026-04-21 10:00:00
updated: 2026-04-21 10:00:00
tags:
  - Claude Code
  - Hooks と自動化
categories:
  - AI ツールシリーズ
series: claude-code-advanced
series_index: 10
description: "4 つの実践的な Claude Code Hooks 事例（Agent 乱用のインターセプト、C++ 自動フォーマット、ブログのスクリーンショット検証、hexo ビルドチェック）を、落とし穴の背景とコード全文付きで解説します。"
cover: /img/covers/claude-extensions.webp
---

Claude Code の Hooks 機構を使うと、ツール呼び出しの前後にカスタムロジックを差し込むことができます。以前の記事では Stop Hook を使ったタスク完了通知を紹介しましたが、今回はより実用的な 4 つのシナリオを取り上げます。**不適切な Agent 呼び出しのインターセプト、コードの自動フォーマット、記事修正後の自動スクリーンショット検証、そしてコミット前のビルドチェック**です。

これら 4 つの共通点は、どれも「実際に落とし穴を踏んでから追加した」ということです。

<!-- more -->

---

## Hooks の仕組みをざっとおさらい

Hooks は `~/.claude/settings.json` の `hooks` フィールドで設定し、次の 3 つのトリガータイミングに対応しています。

| タイミング | トリガー地点 | 代表的な用途 |
|-----------|------------|------------|
| `PreToolUse` | ツール呼び出し前 | インターセプト、バリデーション、前処理 |
| `PostToolUse` | ツール呼び出し後 | フォーマット、通知、検証 |
| `Stop` | セッション終了時 | 通知、後処理 |

各 Hook はスクリプトとして動作し、ツール呼び出し情報を標準入力（`stdin`）から JSON 形式で受け取ります。終了コード `0` で許可、`2` でインターセプト（ブロック）となります。

---

## 事例 1：Agent の乱用をインターセプトする

**踏み抜いた落とし穴**：Claude Code は時として、本来なら Read 1 回で済む「あのファイルを読んで」といった作業にまで、わざわざ Agent のサブ呼び出しを使うことがあります。Agent を 1 回呼ぶと新しいプロセスの起動とコンテキストの読み込みが走るため数秒かかりますが、直接 Read を使えば 0.1 秒で終わります。さらに厄介なのが Explore agent で、呼ばれるたびに大量のコード検索を行うため、ちょっとした探索には明らかにオーバースペックです。

**Hook スクリプト** `~/.claude/hooks/pre_tool_use_agent_guard.py`：

```python
#!/usr/bin/env python3
"""
PreToolUse hook: 拦截 Agent 工具被用于本地工具可直接完成的简单操作。
"""

import json
import sys

hook_input = json.load(sys.stdin)
tool = hook_input.get("tool_name", "")

if tool != "Agent":
    sys.exit(0)

tool_input = hook_input.get("tool_input", {})
prompt = tool_input.get("prompt", "").lower()
subagent_type = tool_input.get("subagent_type", "")

# Explore agent 一律拦截：本地代码探索用 Glob/Grep/Read 直接完成
if subagent_type == "Explore":
    print(
        "Explore agent 被拦截：本地代码探索应直接使用 Glob/Grep/Read 工具，"
        "禁止通过子 Agent 中转（CLAUDE.md 规则）。",
        file=sys.stderr,
    )
    sys.exit(2)

# 简单操作关键词（命中则拦截）
SIMPLE_PATTERNS = [
    "read the following", "read file", "return full content",
    "get the content", "fetch the file", "list files",
    "search for", "find files", "grep for",
    "读取以下", "读取文件", "列出文件",
    "搜索", "查找文件", "返回完整内容",
]

# 复杂操作关键词（命中则跳过拦截）
COMPLEX_PATTERNS = [
    "分析", "对比", "理解", "设计", "实现", "评估",
    "规划", "梳理", "报告",
    "analyze", "compare", "design", "implement", "evaluate", "report",
]

complex_matched = [p for p in COMPLEX_PATTERNS if p in prompt]
matched = [p for p in SIMPLE_PATTERNS if p in prompt]

if matched and not complex_matched:
    print(
        f"Agent 被拦截：匹配关键词「{matched[0]}」，"
        f"请直接用 Read/Glob/Grep 完成。",
        file=sys.stderr,
    )
    sys.exit(2)

sys.exit(0)
```

**設計のポイント**：

- **Explore agent を一律インターセプト** — 割り切ったルールですが効果抜群です。ローカルのコード探索にサブプロセスは不要です
- **ホワイトリストの仕組み** — 「ファイルを読み込んでアーキテクチャを分析する」のような複雑なタスクでは `分析` キーワードに一致するため、誤ってブロックされません
- **中国語・英語のバイリンガルキーワード** — 普段の指示が中国語でも英語でも取りこぼしません

**設定**：

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Agent",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.claude/hooks/pre_tool_use_agent_guard.py"
          }
        ]
      }
    ]
  }
}
```

`matcher: "Agent"` を指定することで、この Hook は Agent ツール呼び出し時のみ発火し、他のツールには影響しません。

---

## 事例 2：C++ ファイルの自動フォーマット

**踏み抜いた落とし穴**：Claude Code に C++ コードを書かせると、プロジェクトのコードスタイルと合わない出力になることがあります。毎回手動で `clang-format` を走らせたり、「書き終わったらフォーマットして」と念押ししたりするのは手間です。PostToolUse Hook を入れておけば、編集後に自動でフォーマットされるため、もう気にする必要がありません。

**Hook スクリプト** `~/.claude/hooks/clang-format.sh`：

```bash
#!/bin/bash
# PostToolUse hook: C++ 文件修改后自动运行 clang-format

INPUT=$(cat)

FILE_PATH=$(echo "$INPUT" | python3 -c "
import json, sys
try:
    data = json.load(sys.stdin)
    print(data.get('tool_input', {}).get('file_path', ''))
except Exception:
    print('')
" 2>/dev/null)

# 没拿到路径就退出
[ -z "$FILE_PATH" ] && exit 0

# 只处理 C++ 文件
case "$FILE_PATH" in
    *.cpp|*.cc|*.cxx|*.c|*.h|*.hpp|*.hh)
        [ ! -f "$FILE_PATH" ] && exit 0
        clang-format -i "$FILE_PATH" 2>/dev/null
        if [ $? -eq 0 ]; then
            echo "已自动格式化：$FILE_PATH"
        fi
        ;;
esac

exit 0
```

**設計のポイント**：

- **`stdin` の JSON から `.tool_input.file_path` を取得** — Claude Code はツール引数を標準入力経由で Hook スクリプトに渡します
- **`clang-format -i` でその場書き換え** — フォーマット結果が静かに適用され、ワークフローを止めません
- **フォーマット失敗時は静かに終了** — `.clang-format` 設定ファイルが存在しない場合でも、通常の作業をブロックしません

---

## 事例 3：ブログ記事のスクリーンショット検証

**踏み抜いた落とし穴**：Claude Code にブログ記事を編集させ、そのまま push して公開してから、コードブロックのはみ出し・画像未表示・テーブルの幅超過といったレイアウト崩れに気づくことがありました。編集のたびに自動でスクリーンショットを撮って一目で確認できれば、push 前に問題を見つけられます。

**Hook スクリプト** `<プロジェクト>/.claude/hooks/screenshot-hook.sh`：

```bash
#!/bin/bash
# PostToolUse Hook: 文章/配置修改后自动截图验证

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"
INPUT=$(cat)

# 提取 file_path（多种 fallback 方式）
FILE_PATH=""
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty' 2>/dev/null)
[ -z "$FILE_PATH" ] && FILE_PATH=$(echo "$INPUT" | jq -r '.. | objects | select(has("file_path")) | .file_path' 2>/dev/null | head -1)

[ -z "$FILE_PATH" ] && exit 0

# 只匹配博客文章和配置文件
case "$FILE_PATH" in
  *source/_posts/*|*_config*.yml)
    echo "📸 正在生成预览截图..."
    node "$PROJECT_DIR/.claude/hooks/screenshot-verify.js" "$FILE_PATH" 2>&1
    ;;
esac
```

`screenshot-verify.js` は Puppeteer を使ってスクリーンショットを撮影し、`hexo server` の起動状態も自動判定して立ち上げます。スクリプト全体はやや長いため、コアとなる処理フローをまとめます。

1. `hexo server` が稼働しているか確認する（`curl localhost:4000`）
2. 未起動であれば `hexo clean && hexo server` で起動する
3. Puppeteer で該当の記事ページを開き、フルページのスクリーンショットを撮影する
4. スクリーンショットを `.claude-output/screenshots/` に保存し、そのパスをセッションに出力する

**設計のポイント**：

- **パスの一致によるフィルタリング** — `source/_posts/*` と `_config*.yml` に対してのみ発火するため、他のファイルを編集してもスクリーンショットは走りません
- **`hexo server` の自動管理** — 動いていなければ自動で起動し、二重起動は避けます
- **`.claude-output/` を `.gitignore` に追加** — スクリーンショットは一時的な検証成果物なので、バージョン管理には含めません

---

## 事例 4：コミット前の hexo ビルドチェック

**踏み抜いた落とし穴**：記事の Front Matter の YAML インデントを 1 つ書き間違えたまま push してしまい、GitHub Actions のビルドが落ちて初めて気づくことがありました。PreToolUse Hook を追加し、`git commit` の前に `hexo generate` を一度走らせ、ビルドが通らなければコミットを止めるようにしました。

**Hook スクリプト** `~/.claude/hooks/pre-tool-use-bash-guard.sh`：

```bash
#!/bin/bash
# PreToolUse hook: git commit 前检查 hexo 构建

INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // ""' 2>/dev/null)

# 只拦截 git commit
echo "$COMMAND" | grep -q 'git commit' || exit 0

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"

# 跑 hexo generate 检查构建
cd "$PROJECT_DIR"
hexo generate > /dev/null 2>&1

if [ $? -ne 0 ]; then
    echo "hexo generate 失败，请检查文章格式后再提交。" >&2
    exit 2
fi

exit 0
```

**設計のポイント**：

- **`git commit` のみをインターセプト** — `git add` や `git status` などには影響しません
- **ビルド失敗時は即座にブロック** — `stderr` にメッセージを出力し、終了コード `2` でコミットを阻止します（`exit 2` プロトコルでは、Claude は `stderr` をブロック理由として読み取り、`stdout` は無視します）
- **`hexo generate` の出力を抑制** — ビルド成功時は何も出力せず、通常フローの邪魔をしません

---

## 4 つの Hook 設定まとめ

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Agent",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.claude/hooks/pre_tool_use_agent_guard.py"
          }
        ]
      },
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "bash ~/.claude/hooks/pre-tool-use-bash-guard.sh"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "bash 项目路径/.claude/hooks/screenshot-hook.sh"
          }
        ]
      },
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "bash ~/.claude/hooks/clang-format.sh"
          }
        ]
      }
    ]
  }
}
```

| Hook | タイミング | matcher | 役割 |
|------|-----------|---------|------|
| Agent インターセプト | PreToolUse | `Agent` | ローカルツールで済む処理への Agent 使用を防ぐ |
| hexo ビルドチェック | PreToolUse | `Bash` | `git commit` 前にビルドを検証する |
| スクリーンショット検証 | PostToolUse | `Write\|Edit` | 記事の修正後に自動でスクリーンショットを撮影する |
| clang-format | PostToolUse | `Write\|Edit` | C++ ファイルを自動フォーマットする |

---

## まとめ

Hooks の本質的な価値は、**一度踏んだ落とし穴を自動化された防衛線（ガードレール）に変えられること**にあります。今回紹介した各 Hook は、Agent の乱用による時間ロス、コードスタイルの不一致、記事のレイアウト崩れ、公開後のビルド失敗といった実体験に根ざしています。毎回手動で確認するより、スクリプトに自動で守ってもらうほうがずっと確実です。

Hook を書く際に意識しておきたいポイントは次の 3 つです。

- **インターセプト条件は精密に** — `matcher` やパスの一致条件を絞るほど、誤ブロックが減ります
- **失敗時は静かに流す** — ブロック自体が目的でない限り、Hook のエラーで通常のワークフローを止めるべきではありません
- **フィードバックは明確に** — ブロックするときは「なぜ止めたのか」「どう対処すべきか」をはっきり伝えましょう

---

## シリーズナビゲーション

- 目次：[Claude Code 実践応用 · 目次](/ja/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 前の記事：[Claude Code のカスタムステータスバーを作る：1 本のシェルスクリプトができるまで](/ja/2026/04/17/ai-tools/claude-code-custom-statusline/)
- 次の記事：[1 本でわかる RAG：AI に「外部記憶」を持たせる技術原理](/ja/2026/04/07/ai-tools/what-is-rag/)
- 関連記事：[Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)
