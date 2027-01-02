---
title: "Claude Code Hooks in Practice: Automatic Task Completion Notifications"
date: 2026-03-25 15:30:00
updated: 2027-01-02 20:45:00
tags:
  - Claude Code
  - Hooks
categories:
  - AI Tools
series: claude-code
series_index: 30
description: "Build desktop and Feishu (Lark) task-completion notifications with Claude Code Hooks—complete scripts, configuration, and real-world pitfalls."
cover: /img/covers/claude-extensions.webp
---

> 💬 hippo: These are my real-world notes from setting up Claude Code Hooks. Getting from "it works" to "it's actually reliable" involved plenty of pitfalls—hopefully this saves you from hitting the same ones.

---

## 1. Why Automate Notifications?

Sound familiar?

- You kick off a long-running task in Claude Code (say, rewriting 28 blog posts)
- You step away to do something else...
- When you check back, the job finished ages ago—you just never knew

**Wouldn't it be great if it notified you automatically?**

That is exactly what Hooks are for.

<!-- more -->

---

## 2. Final Result

### Desktop Notification

![Desktop notification preview](/img/claude-code/hooks-desktop-notify.webp)

Displays a summary of the task and the total tool call count.

### Feishu Notification

![Feishu interactive card notification preview](/img/claude-code/hooks-feishu-card.webp)

Formatted as an interactive card showing:
- Completion timestamp
- Tool call count
- Task summary

---

## 3. Implementation

### 3.1 Create the Notification Scripts

**Desktop notification script** `.claude/hooks/notify.sh`:

```bash
#!/bin/bash
# Claude Code desktop notification Hook

INPUT=$(cat)
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // ""')

# Extract the last user message from the transcript
get_last_user_message() {
  if [ -f "$TRANSCRIPT_PATH" ]; then
    grep '"type":"user"' "$TRANSCRIPT_PATH" 2>/dev/null | \
      jq -c 'select(.message.content[0].tool_use_id == null) | select(.message.content[0].text | test("^<ide|system-reminder") | not)' 2>/dev/null | \
      tail -1 | \
      jq -r '.message.content[0].text' 2>/dev/null | \
      cut -c1-80
  fi
}

# Count tool invocations
get_tool_count() {
  if [ -f "$TRANSCRIPT_PATH" ]; then
    grep -c '"type":"tool_use"' "$TRANSCRIPT_PATH" 2>/dev/null || echo "0"
  else
    echo "0"
  fi
}

LAST_MESSAGE=$(get_last_user_message)
if [ -z "$LAST_MESSAGE" ] || [ "$LAST_MESSAGE" = "null" ]; then
  LAST_MESSAGE="Task complete"
fi

TOOL_COUNT=$(get_tool_count)

# macOS notification
if command -v osascript &> /dev/null; then
  osascript -e "display notification \"$LAST_MESSAGE\nTool calls: $TOOL_COUNT\" with title \"✅ Claude Code Complete\"" 2>/dev/null
fi

# Linux notification (notify-send)
if command -v notify-send &> /dev/null; then
  notify-send "✅ Claude Code Complete" "$LAST_MESSAGE\nTool calls: $TOOL_COUNT" 2>/dev/null
fi

exit 0
```

**Feishu notification script** `.claude/hooks/feishu-notify.sh`:

```bash
#!/bin/bash
# Claude Code Feishu notification Hook

INPUT=$(cat)
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // ""')

# Read webhook from environment variable (avoid hardcoding in the repo)
WEBHOOK_URL="${FEISHU_WEBHOOK_URL:-}"
[ -z "$WEBHOOK_URL" ] && exit 0

# Extract user message and tool call count (reusing functions from notify.sh)
TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')
LAST_MESSAGE="${LAST_MESSAGE:-Task complete}"
TOOL_COUNT="${TOOL_COUNT:-0}"

# Build JSON with jq to avoid request failures when messages contain quotes or newlines
PAYLOAD=$(jq -n \
  --arg ts "$TIMESTAMP" \
  --arg count "$TOOL_COUNT" \
  --arg msg "$LAST_MESSAGE" \
  '{
    msg_type: "interactive",
    card: {
      config: { wide_screen_mode: true },
      header: {
        title: { tag: "plain_text", content: "✅ Claude Code Task Complete" },
        template: "green"
      },
      elements: [
        {
          tag: "div",
          fields: [
            { is_short: true, text: { tag: "lark_md", content: ("**Time**\n" + $ts) } },
            { is_short: true, text: { tag: "lark_md", content: ("**Tool Calls**\n" + $count + " calls") } }
          ]
        },
        {
          tag: "div",
          text: { tag: "lark_md", content: ("**Task**\n" + $msg) }
        }
      ]
    }
  }')

curl -s -X POST "$WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD" > /dev/null 2>&1

exit 0
```

### 3.2 Configure the Hooks

Add the following to `.claude/settings.json`:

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

### 3.3 Get a Feishu Webhook URL

1. Open your Feishu group chat and click **Settings** (top right) → **Bots**
2. Click **Add Bot** → select **Custom Bot**
3. Copy the generated Webhook URL

---

## 4. Pitfalls Encountered

### Pitfall 1: `Stop` vs `SessionEnd`

I started with `SessionEnd`, which caused an unexpected problem:
- Notifications only fired when the session ended (on exit or `/clear`)
- Not after each completed task

**The fix**: Use the `Stop` event, which fires whenever Claude finishes a response.

| Event | Trigger Timing | Use Case |
|-------|----------------|----------|
| `Stop` | When Claude finishes responding | ✅ Task completion notifications |
| `SessionEnd` | When the session exits | Cleanup tasks (1.5s timeout limit) |

### Pitfall 2: The `Stop` Event Has No `reason` Field

The official docs show a `reason` field on `SessionEnd`, but `Stop` does not include one.

At first I tried reading `reason` from the `Stop` payload and kept getting `unknown`.

**The fix**: The actual `Stop` event payload looks like this:

```json
{
  "hook_event_name": "Stop",
  "session_id": "xxx",
  "transcript_path": "/path/to/transcript.jsonl",
  "stop_hook_active": false
}
```

Extract the task summary from `transcript_path` instead of looking for `reason`.

### Pitfall 3: `type: "user"` Entries Aren't All User Prompts

Records with `type: "user"` in the transcript JSONL include:
- Actual user prompts
- Tool outputs (`tool_result`)
- IDE-injected messages (such as `<ide_opened_file>`)

**The fix**: Filter out non-prompt entries:

```bash
grep '"type":"user"' "$TRANSCRIPT_PATH" | \
  jq -c 'select(.message.content[0].tool_use_id == null) | select(.message.content[0].text | test("^<ide|system-reminder") | not)'
```

### Pitfall 4: Feishu Interactive Card Schema

Feishu custom bots support two message formats:
- `text`: plain text—simple, but bare-bones
- `interactive`: rich card—clean layout, but stricter schema

My first card payload failed to deliver because `fields` inside `elements` must be an array of objects.

**Correct schema**:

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

### Pitfall 5: Hook Changes Require a Session Restart

This is an intentional security mechanism in Claude Code:
- A snapshot of your Hook config is captured at session startup
- The running session executes against that snapshot
- External edits do not take effect immediately

**The fix**: Restart your session after modifying Hook config, or run `/hooks` to verify the active setup.


### Pitfall 6: Exit-Code Semantics and `stop_hook_active` Loop Guard (2027-01 Review)

When upgrading `Stop` and `PreToolUse` from plain notifications to hard gates, two contract details matter:

1. **Exit codes**: `exit 0` allows the action; `exit 2` **blocks execution and feeds `stderr` back to Claude** so it can fix the issue; any other non-zero exit is logged as a non-blocking error.
2. **Preventing `Stop` loops**: If a `Stop` hook returns `exit 2` when tests fail, check `stop_hook_active` in the stdin JSON first—when it is already `true`, exit `0` immediately so the hook does not trap Claude in an infinite retry loop.
---

## 5. Debugging Tips

### Test the Script Manually

```bash
# Simulate Stop event input
echo '{"hook_event_name": "Stop", "transcript_path": "/path/to/transcript.jsonl"}' | \
  bash .claude/hooks/notify.sh
```

### Verify the Feishu Webhook

```bash
export FEISHU_WEBHOOK_URL="https://open.feishu.cn/open-apis/bot/v2/hook/your-webhook-token"
curl -X POST "$FEISHU_WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d '{"msg_type":"text","content":{"text":"Test message"}}'
```

A response of `{"StatusCode":0}` confirms the webhook is working.

---

## 6. Key Takeaways

Three lessons stood out from building this:

1. **Hooks are deterministic**: Claude can "forget" instructions written in `CLAUDE.md`, whereas a Hook runs 100% of the time
2. **Read the official docs closely**: The difference between `Stop` and `SessionEnd`, along with their exact payload schemas, is documented right there
3. **Debug incrementally**: The transcript format is complex—verify the output of each step one at a time

---

## Related Posts

- [Official Docs Breakdown: Hooks Reference](/en/2026/03/27/ai-tools/official-docs/hooks/) - A complete walkthrough of the official Hooks documentation
- [Getting the Most Out of Claude Code: My Best Practices](/en/2026/03/12/ai-tools/claude-code-best-practice/) - Original field-tested workflow patterns

---

*Last updated: 2027-01-02*

## Series Navigation

- Index: [Claude Code Complete Guide · Series Index](/en/2026/03/12/ai-tools/claude-code-series-index/)
- Previous: [Claude Code CLI Cheatsheet](/en/2026/04/03/ai-tools/claude-code-cli-cheatsheet/)
- Next: [Claude Code Subagents in Practice: Rewriting 20 Blog Posts in Parallel](/en/2026/03/25/ai-tools/claude-code-subagent-practice/)
