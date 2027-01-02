---
title: Claude Code Hooks 實戰：任務完成自動通知
date: 2026-03-25 15:30:00
updated: 2027-01-02 20:45:00
tags:
  - Claude Code
  - Hooks 與自動化
categories:
  - AI 工具系列
series: claude-code
series_index: 30
description: 用 Claude Code Hooks 實現任務完成後的桌面通知與飛書通知，包含完整的設定程式碼與踩坑經驗。
cover: /img/covers/claude-extensions.webp
---

> 💬 hippo：這是我在設定 Claude Code Hooks 過程中的真實紀錄。從「能用」到「好用」，踩了不少坑，希望對你有幫助。

---

## 一、為什麼需要這個功能？

你有沒有遇過這樣的情境：

- 讓 Claude Code 跑一個耗時任務（例如重寫 28 篇部落格文章）
- 然後你就去摸魚了...
- 回來才發現任務早就完成了，但你卻不知道

**如果能自動通知我，該有多好？**

這就是 Hooks 的用武之地。

<!-- more -->

---

## 二、最終效果

### 桌面通知

![桌面通知效果](/img/claude-code/hooks-desktop-notify.webp)

顯示任務內容摘要與工具呼叫次數。

### 飛書通知

![飛書通知效果](/img/claude-code/hooks-feishu-card.webp)

卡片格式，包含：
- 完成時間
- 工具呼叫次數
- 任務內容摘要

---

## 三、實作步驟

### 3.1 建立通知腳本

**桌面通知腳本** `.claude/hooks/notify.sh`：

```bash
#!/bin/bash
# Claude Code 桌面通知 Hook

INPUT=$(cat)
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // ""')

# 從 transcript 中擷取最後一則使用者訊息
get_last_user_message() {
  if [ -f "$TRANSCRIPT_PATH" ]; then
    grep '"type":"user"' "$TRANSCRIPT_PATH" 2>/dev/null | \
      jq -c 'select(.message.content[0].tool_use_id == null) | select(.message.content[0].text | test("^<ide|system-reminder") | not)' 2>/dev/null | \
      tail -1 | \
      jq -r '.message.content[0].text' 2>/dev/null | \
      cut -c1-80
  fi
}

# 統計工具使用次數
get_tool_count() {
  if [ -f "$TRANSCRIPT_PATH" ]; then
    grep -c '"type":"tool_use"' "$TRANSCRIPT_PATH" 2>/dev/null || echo "0"
  else
    echo "0"
  fi
}

LAST_MESSAGE=$(get_last_user_message)
if [ -z "$LAST_MESSAGE" ] || [ "$LAST_MESSAGE" = "null" ]; then
  LAST_MESSAGE="任務完成"
fi

TOOL_COUNT=$(get_tool_count)

# macOS 通知
if command -v osascript &> /dev/null; then
  osascript -e "display notification \"$LAST_MESSAGE\n工具呼叫: $TOOL_COUNT 次\" with title \"✅ Claude Code 完成\"" 2>/dev/null
fi

# Linux 通知 (notify-send)
if command -v notify-send &> /dev/null; then
  notify-send "✅ Claude Code 完成" "$LAST_MESSAGE\n工具呼叫: $TOOL_COUNT 次" 2>/dev/null
fi

exit 0
```

**飛書通知腳本** `.claude/hooks/feishu-notify.sh`：

```bash
#!/bin/bash
# Claude Code 飛書通知 Hook

INPUT=$(cat)
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // ""')

# 從環境變數讀取 Webhook（避免硬編碼到儲存庫裡）
WEBHOOK_URL="${FEISHU_WEBHOOK_URL:-}"
[ -z "$WEBHOOK_URL" ] && exit 0

# 擷取使用者訊息與工具呼叫次數（複用 notify.sh 的函式）
TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')
LAST_MESSAGE="${LAST_MESSAGE:-任務完成}"
TOOL_COUNT="${TOOL_COUNT:-0}"

# 用 jq 建構 JSON，避免訊息中包含雙引號或換行導致請求失敗
PAYLOAD=$(jq -n \
  --arg ts "$TIMESTAMP" \
  --arg count "$TOOL_COUNT" \
  --arg msg "$LAST_MESSAGE" \
  '{
    msg_type: "interactive",
    card: {
      config: { wide_screen_mode: true },
      header: {
        title: { tag: "plain_text", content: "✅ Claude Code 任務完成" },
        template: "green"
      },
      elements: [
        {
          tag: "div",
          fields: [
            { is_short: true, text: { tag: "lark_md", content: ("**時間**\n" + $ts) } },
            { is_short: true, text: { tag: "lark_md", content: ("**工具呼叫**\n" + $count + " 次") } }
          ]
        },
        {
          tag: "div",
          text: { tag: "lark_md", content: ("**任務內容**\n" + $msg) }
        }
      ]
    }
  }')

curl -s -X POST "$WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD" > /dev/null 2>&1

exit 0
```

### 3.2 設定 Hook

在 `.claude/settings.json` 中加入：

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

### 3.3 取得飛書 Webhook 網址

1. 在飛書群組中，點擊右上角「設定」→「群機器人」
2. 點擊「新增機器人」→ 選擇「自訂機器人」
3. 複製 Webhook 網址

---

## 四、踩坑紀錄

### 坑 1：Stop vs SessionEnd

一開始我用了 `SessionEnd`，結果：
- 通知只在會話結束時觸發（離開、`/clear`）
- 而不是每次任務完成時觸發

**正確做法**：用 `Stop` 事件，它會在 Claude 完成回應時觸發。

| 事件 | 觸發時機 | 用途 |
|------|---------|------|
| `Stop` | Claude 完成回應 | ✅ 任務完成通知 |
| `SessionEnd` | 會話結束 | 清理任務（逾時只有 1.5s）|

### 坑 2：Stop 事件沒有 reason 欄位

官方文件裡 `SessionEnd` 有 `reason` 欄位，但 `Stop` 沒有。

我一開始試圖從 `Stop` 事件讀取 `reason`，結果一直是 `unknown`。

**正確做法**：`Stop` 事件的輸入格式是：

```json
{
  "hook_event_name": "Stop",
  "session_id": "xxx",
  "transcript_path": "/path/to/transcript.jsonl",
  "stop_hook_active": false
}
```

要從 `transcript_path` 擷取任務內容，而不是讀取 `reason`。

### 坑 3：transcript 裡的使用者訊息不只是使用者輸入

transcript 檔案裡 `type: "user"` 的紀錄包含：
- 真正的使用者輸入
- 工具回傳結果（`tool_result`）
- IDE 自動訊息（例如 `<ide_opened_file>`）

**正確做法**：過濾掉非真實使用者輸入：

```bash
grep '"type":"user"' "$TRANSCRIPT_PATH" | \
  jq -c 'select(.message.content[0].tool_use_id == null) | select(.message.content[0].text | test("^<ide|system-reminder") | not)'
```

### 坑 4：飛書訊息格式

飛書機器人支援兩種訊息格式：
- `text`：純文字，簡單但醜
- `interactive`：卡片格式，好看但結構複雜

我一開始的卡片格式寫錯了，訊息發不出去。後來發現 `elements` 裡的 `fields` 需要用陣列格式。

**正確格式**：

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

### 坑 5：Hook 設定修改後需要重啟會話

這是官方的安全機制：
- 會話啟動時擷取 Hook 設定快照
- 期間使用快照版本
- 外部修改不會立即生效

**正確做法**：修改 Hook 設定後，重啟會話或執行 `/hooks` 確認。


### 坑 6：退出碼語義與 `stop_hook_active` 防死迴圈（2027-01 複核補充）

後來把 `Stop` 和 `PreToolUse` 從純通知升級成硬門禁時，有兩個細節必須寫進腳本模板：

1. **退出碼分工**：`exit 0` 表示放行；`exit 2` 表示**阻斷目前操作並將 `stderr` 輸出回傳給 Claude 讓它修正**；其他非零退出碼只作為非阻斷報錯記錄，不會真正攔住執行。
2. **`Stop` 攔截防死迴圈**：如果 `Stop` Hook 會依據測試結果返回 `exit 2` 要求 Claude 繼續修程式碼，腳本開頭必須判斷輸入 JSON 裡的 `stop_hook_active`——當它已經是 `true` 時直接 `exit 0` 放行，避免連續攔截造成死迴圈。
---

## 五、除錯技巧

### 手動測試腳本

```bash
# 模擬 Stop 事件輸入
echo '{"hook_event_name": "Stop", "transcript_path": "/path/to/transcript.jsonl"}' | \
  bash .claude/hooks/notify.sh
```

### 檢查飛書 Webhook

```bash
export FEISHU_WEBHOOK_URL="https://open.feishu.cn/open-apis/bot/v2/hook/你的webhook位址"
curl -X POST "$FEISHU_WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d '{"msg_type":"text","content":{"text":"測試訊息"}}'
```

回傳 `{"StatusCode":0}` 表示成功。

---

## 六、總結

透過這次實戰，我深刻體會到：

1. **Hooks 是強制執行的**：寫在 `CLAUDE.md` 裡的規則 Claude 可能會「忘記」，但 Hook 是 100% 執行的
2. **官方文件要精讀**：`Stop` 和 `SessionEnd` 的區別、輸入格式，都在文件裡寫得清清楚楚
3. **除錯要有耐心**：transcript 格式複雜，需要逐步驗證每一步的輸出

---

## 相關文章

- [精讀官方文件：Hooks 參考](/zh-tw/2026/03/27/ai-tools/official-docs/hooks/) - 完整的 Hooks 官方文件精讀
- [Claude Code 最佳實踐](/zh-tw/2026/03/12/ai-tools/claude-code-best-practice/) - 我的原創實踐經驗

---

*最後更新：2027-01-02*

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[Claude Code CLI 實戰速查手冊](/zh-tw/2026/04/03/ai-tools/claude-code-cli-cheatsheet/)
- 下一篇：[Claude Code Subagent 實戰：並行重寫 20 篇部落格文章](/zh-tw/2026/03/25/ai-tools/claude-code-subagent-practice/)
