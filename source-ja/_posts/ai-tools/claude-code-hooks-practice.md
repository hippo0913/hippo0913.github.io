---
title: "Claude Code Hooks 実践：タスク完了時の自動通知"
date: 2026-03-25 15:30:00
updated: 2027-01-02 20:45:00
tags:
  - Claude Code
  - Hooks と自動化
categories:
  - AI ツールシリーズ
series: claude-code
series_index: 30
description: "Claude Code Hooks を使ってタスク完了後のデスクトップ通知と Feishu（Lark）通知を実現する方法を、設定コード全文と実際に踏んだ落とし穴の知見つきで解説します。"
cover: /img/covers/claude-extensions.webp
---

> 💬 hippo：これは私が Claude Code Hooks を設定したときのリアルな記録です。「一応動く」状態から「実用的で使いやすい」レベルに仕上げるまでにいくつもの落とし穴を踏みました。同じ構成を試す方の参考になれば幸いです。

---

## 1. なぜこの機能が必要なのか？

こんな経験はありませんか？

- Claude Code に時間のかかるタスク（例：ブログ記事 28 本のリライト）を任せる
- 待ち時間のあいだ、ちょっと一息ついたり別の作業をしたりする...
- 戻ってみるとタスクはとっくに終わっていたのに、まったく気づかなかった

**完了したら自動で通知してくれたら、どれほど快適でしょうか？**

そこで出番となるのが Hooks です。

<!-- more -->

---

## 2. 最終的な仕上がり

### デスクトップ通知

![デスクトップ通知の表示例](/img/claude-code/hooks-desktop-notify.webp)

タスク内容のサマリーとツール呼び出し回数を表示します。

### Feishu（Lark）通知

![Feishu（Lark）通知の表示例](/img/claude-code/hooks-feishu-card.webp)

カード形式で、以下の情報を含みます。
- 完了時刻
- ツール呼び出し回数
- タスク内容のサマリー

---

## 3. 実装手順

### 3.1 通知スクリプトの作成

**デスクトップ通知スクリプト** `.claude/hooks/notify.sh`：

```bash
#!/bin/bash
# Claude Code デスクトップ通知 Hook

INPUT=$(cat)
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // ""')

# transcript から最後のユーザーメッセージを抽出
get_last_user_message() {
  if [ -f "$TRANSCRIPT_PATH" ]; then
    grep '"type":"user"' "$TRANSCRIPT_PATH" 2>/dev/null | \
      jq -c 'select(.message.content[0].tool_use_id == null) | select(.message.content[0].text | test("^<ide|system-reminder") | not)' 2>/dev/null | \
      tail -1 | \
      jq -r '.message.content[0].text' 2>/dev/null | \
      cut -c1-80
  fi
}

# ツール呼び出し回数を集計
get_tool_count() {
  if [ -f "$TRANSCRIPT_PATH" ]; then
    grep -c '"type":"tool_use"' "$TRANSCRIPT_PATH" 2>/dev/null || echo "0"
  else
    echo "0"
  fi
}

LAST_MESSAGE=$(get_last_user_message)
if [ -z "$LAST_MESSAGE" ] || [ "$LAST_MESSAGE" = "null" ]; then
  LAST_MESSAGE="タスク完了"
fi

TOOL_COUNT=$(get_tool_count)

# macOS 通知
if command -v osascript &> /dev/null; then
  osascript -e "display notification \"$LAST_MESSAGE\nツール呼び出し: $TOOL_COUNT 回\" with title \"✅ Claude Code 完了\"" 2>/dev/null
fi

# Linux 通知 (notify-send)
if command -v notify-send &> /dev/null; then
  notify-send "✅ Claude Code 完了" "$LAST_MESSAGE\nツール呼び出し: $TOOL_COUNT 回" 2>/dev/null
fi

exit 0
```

**Feishu 通知スクリプト** `.claude/hooks/feishu-notify.sh`：

```bash
#!/bin/bash
# Claude Code Feishu（飛書）通知 Hook

INPUT=$(cat)
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // ""')

# 環境変数から Webhook を読み込む（リポジトリへのハードコードを回避）
WEBHOOK_URL="${FEISHU_WEBHOOK_URL:-}"
[ -z "$WEBHOOK_URL" ] && exit 0

# ユーザーメッセージとツール呼び出し回数を抽出（notify.sh の関数を再利用）
TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')
LAST_MESSAGE="${LAST_MESSAGE:-タスク完了}"
TOOL_COUNT="${TOOL_COUNT:-0}"

# jq で JSON を構築し、メッセージ内のダブルクォートや改行によるリクエスト失敗を防止
PAYLOAD=$(jq -n \
  --arg ts "$TIMESTAMP" \
  --arg count "$TOOL_COUNT" \
  --arg msg "$LAST_MESSAGE" \
  '{
    msg_type: "interactive",
    card: {
      config: { wide_screen_mode: true },
      header: {
        title: { tag: "plain_text", content: "✅ Claude Code タスク完了" },
        template: "green"
      },
      elements: [
        {
          tag: "div",
          fields: [
            { is_short: true, text: { tag: "lark_md", content: ("**時刻**\n" + $ts) } },
            { is_short: true, text: { tag: "lark_md", content: ("**ツール呼び出し**\n" + $count + " 回") } }
          ]
        },
        {
          tag: "div",
          text: { tag: "lark_md", content: ("**タスク内容**\n" + $msg) }
        }
      ]
    }
  }')

curl -s -X POST "$WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD" > /dev/null 2>&1

exit 0
```

### 3.2 Hook の設定

`.claude/settings.json` に以下を追加します。

```json
{
  "hooks": {
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/notify.sh"
          },
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/feishu-notify.sh"
          }
        ]
      }
    ]
  }
}
```

### 3.3 Feishu の Webhook URL を取得する

1. Feishu のグループチャットで、右上の「設定」→「グループボット」をクリック
2. 「ボットを追加」をクリックし、「カスタムボット」を選択
3. 発行された Webhook URL をコピー

---

## 4. 落とし穴の記録

### 落とし穴 1：Stop と SessionEnd の違い

最初は `SessionEnd` を使っていましたが、次のような挙動になってしまいました。
- セッション終了時（終了や `/clear` の実行時）にしか通知が飛ばない
- 各タスクの完了ごとにはトリガーされない

**正しいアプローチ**：`Stop` イベントを使います。Claude が応答を完了したタイミングで毎回トリガーされます。

| イベント | トリガーのタイミング | 用途 |
|------|---------|------|
| `Stop` | Claude が応答を完了したとき | ✅ タスク完了通知 |
| `SessionEnd` | セッション終了時 | クリーンアップ処理（タイムアウトは 1.5 秒のみ） |

### 落とし穴 2：Stop イベントには reason フィールドがない

公式ドキュメント上、`SessionEnd` には `reason` フィールドがありますが、`Stop` にはありません。

最初、`Stop` イベントから `reason` を読み取ろうとしたところ、常に `unknown` が返ってきてしまいました。

**正しいアプローチ**：`Stop` イベントの入力フォーマットは以下の通りです。

```json
{
  "hook_event_name": "Stop",
  "session_id": "xxx",
  "transcript_path": "/path/to/transcript.jsonl",
  "stop_hook_active": false
}
```

`reason` を読むのではなく、`transcript_path` からタスク内容を抽出する必要があります。

### 落とし穴 3：transcript 内のユーザーメッセージはユーザー入力だけではない

transcript ファイルに含まれる `type: "user"` のレコードには、以下の 3 種類が混在しています。
- 本来のユーザー入力
- ツールの実行結果（`tool_result`）
- IDE が自動挿入するメッセージ（`<ide_opened_file>` など）

**正しいアプローチ**：本来のユーザー入力以外のメッセージをフィルタリングして除外します。

```bash
grep '"type":"user"' "$TRANSCRIPT_PATH" | \
  jq -c 'select(.message.content[0].tool_use_id == null) | select(.message.content[0].text | test("^<ide|system-reminder") | not)'
```

### 落とし穴 4：Feishu メッセージのフォーマット

Feishu ボットは 2 種類のメッセージ形式をサポートしています。
- `text`：プレーンテキスト。シンプルですが見た目が味気ない
- `interactive`：カード形式。見栄えは良いものの構造が複雑

最初はカード形式の記述を間違えてしまい、メッセージが送信できませんでした。調べた結果、`elements` 内の `fields` は配列形式で指定する必要があることがわかりました。

**正しいフォーマット**：

```json
{
  "msg_type": "interactive",
  "card": {
    "header": { ... },
    "elements": [
      {
        "tag": "div",
        "fields": [
          { "is_short": true, "text": { "tag": "lark_md", "content": "..." } }
        ]
      }
    ]
  }
}
```

### 落とし穴 5：Hook 設定の変更後はセッションの再起動が必要

これは公式のセキュリティ機構による仕様です。
- セッション開始時に Hook 設定のスナップショットを取得する
- セッション実行中はそのスナップショット版が使われ続ける
- 外部から設定ファイルを書き換えても即座には反映されない

**正しいアプローチ**：Hook 設定を変更したら、セッションを再起動するか `/hooks` を実行して反映状態を確認します。


### 落とし穴 6：終了コードの意味と `stop_hook_active` 無限ループ防止（2027-01 確認追記）

`Stop` や `PreToolUse` を単なる通知から強制ゲートへ拡張する際は、次の 2 点をスクリプト雛形に入れておく必要があります。

1. **終了コードの役割**：`exit 0` は許可、`exit 2` は**実行をブロックして `stderr` の内容を Claude へ差し戻す**動作になります。その他の非 0 終了コードは非ブロッキングエラー扱いです。
2. **`Stop` の無限ループ防止**：テスト失敗時に `exit 2` で修正を促す `Stop` Hook では、入力 JSON の `stop_hook_active` がすでに `true` なら即座に `exit 0` で抜けるガードを入れ、連続ブロックによるループを防ぎます。
---

## 5. デバッグのコツ

### スクリプトの手動テスト

```bash
# Stop イベント入力をシミュレート
echo '{"hook_event_name": "Stop", "transcript_path": "/path/to/transcript.jsonl"}' | \
  bash .claude/hooks/notify.sh
```

### Feishu Webhook の疎通確認

```bash
export FEISHU_WEBHOOK_URL="https://open.feishu.cn/open-apis/bot/v2/hook/あなたのwebhookアドレス"
curl -X POST "$FEISHU_WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d '{"msg_type":"text","content":{"text":"テストメッセージ"}}'
```

`{"StatusCode":0}` が返ってくれば送信成功です。

---

## 6. まとめ

今回の実践を通じて、次の 3 点を強く実感しました。

1. **Hooks は強制実行される**：`CLAUDE.md` に書いたルールは Claude が「忘れる」ことがありますが、Hook は 100% 確実に実行されます
2. **公式ドキュメントの精読が大切**：`Stop` と `SessionEnd` の違いや入力フォーマットは、すべてドキュメントに明記されています
3. **デバッグは焦らず一歩ずつ**：transcript の構造は複雑なため、各ステップの出力を順番に検証していくことが重要です

---

## 関連記事

- [公式ドキュメント精読：Hooks リファレンス](/ja/2026/03/27/ai-tools/official-docs/hooks/) - Hooks 公式ドキュメントの徹底解説
- [Claude Code を使いこなす：私のベストプラクティス総まとめ](/ja/2026/03/12/ai-tools/claude-code-best-practice/) - オリジナルの実践ノウハウまとめ

---

*最終更新：2027-01-02*

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[Claude Code CLI 実践チートシート](/ja/2026/04/03/ai-tools/claude-code-cli-cheatsheet/)
- 次の記事：[Claude Code Subagent 実践：20 本のブログ記事を並列リライト](/ja/2026/03/25/ai-tools/claude-code-subagent-practice/)
