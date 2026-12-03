---
title: "Official Docs Breakdown: Remote Control"
date: 2026-03-10 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP
categories: [AI Tools]
series: claude-code
series_index: 19
description: "Remote Control lets you continue a running local Claude Code session from your phone or browser. Execution stays on your local machine—the remote device acts strictly as a remote controller."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/en/remote-control
---

> 💬 hippo: This post is part of the Claude Code Official Docs Breakdown series.

---

## 1. What Is This Feature?

Picture this: you are coding with Claude Code at your desk and decide to step away to the couch. You pull out your phone, open the Claude app, and pick up the exact same conversation—that is Remote Control.

**How it works**: The Claude Code session never leaves your local machine; your phone or browser is just a remote window into it. Your local filesystem, MCP servers (the standard protocol connecting AI to external tools), and project configuration all stay intact, exactly as if you were sitting at your desk.

Three key advantages of Remote Control:
- **Full local environment**: Local files, toolchains, and MCP servers remain fully accessible
- **Real-time multi-device sync**: Messages stay synchronized across your terminal, browser, and phone
- **Automatic reconnection**: Resumes seamlessly after your machine wakes from sleep or recovers from a network hiccup

**How it differs from Claude Code on the web**: Both use the `claude.ai/code` interface, but they run in completely different places. Remote Control executes on your local machine with your full environment intact. Claude Code on the web runs in Anthropic's cloud, requires cloning your repository from GitHub, and requires reconfiguring MCP servers and project settings.

<!-- more -->

---

## 2. Official Docs Breakdown

### 2.1 Prerequisites

Before getting started, verify that your environment meets these requirements:

| Requirement | Details |
|------|------|
| Plan | Pro, Max, Team, or Enterprise. **API keys are not supported** |
| Authentication | Must sign in with a claude.ai account: run `claude`, then `/login` |
| Workspace trust | Run `claude` in the project directory at least once and accept the workspace trust dialog |
| Team/Enterprise | An organization admin must enable Remote Control in admin settings |

### 2.2 Three Ways to Start

**Option 1: Server mode (recommended for long-running sessions)**

Run `claude remote-control` inside your project directory. The process stays active waiting for remote connections and prints a session URL in the terminal—press `Space` to display a QR code.

```bash
# Server mode: keep the process running and wait for remote connections
claude remote-control

# Custom session name
claude remote-control --name "My Project"

# Isolate concurrent sessions with git worktrees
claude remote-control --spawn worktree
```

Server mode flags:

| Flag | Description |
|------|------|
| `--name` | Custom session title shown in the `claude.ai/code` session list |
| `--spawn` | Concurrent session mode: `same-dir` (default, shared directory) or `worktree` (isolated git worktree) |
| `--capacity` | Maximum concurrent sessions (default: `32`) |
| `--verbose` | Print detailed connection and session logs |
| `--sandbox` / `--no-sandbox` | Enable or disable sandbox isolation (off by default) |

**Option 2: Interactive session with Remote Control**

Launch a regular interactive session with Remote Control attached. You can chat normally in the terminal while also connecting from your phone or browser.

```bash
# Interactive session + Remote Control
claude --remote-control
# Or specify a custom name
claude --remote-control "My Project"
# Shorthand
claude --rc
```

**Option 3: Enable from an existing session**

If you are already inside a Claude Code session and want to enable Remote Control on the fly, run the slash command—it carries over your current conversation history.

```bash
# Enable Remote Control from an active session
/remote-control
# Shorthand
/rc
# With a custom name
/remote-control My Project
```

### 2.3 Connecting, Security, and Troubleshooting

**Three ways to connect**:

1. **Direct URL**: Open the session URL printed in your terminal in any browser
2. **QR code**: Scan the QR code with your phone to jump straight into the Claude app
3. **Session list**: Find the session by name in `claude.ai/code` or the Claude app—online remote sessions show a computer icon with a green status dot

Don't have the Claude app installed yet? Run `/mobile` inside Claude Code to display a download QR code.

**Networking and security**: Remote Control is outbound-only—local Claude Code initiates outbound HTTPS requests and never opens an inbound port. All traffic is encrypted over TLS and isolated with multiple short-lived, single-purpose credentials that expire independently.

**Enable globally**: To register Remote Control automatically for every interactive session, run `/config` and set **Enable Remote Control for all sessions** to `true`.

**Remote Control vs. Claude Code on the web**:

| Comparison | Remote Control | Claude Code on the web |
|--------|----------------|-------------------|
| Execution host | Your local machine | Anthropic cloud servers |
| Filesystem | Full local filesystem access | Must clone from GitHub |
| MCP servers | Local configuration works out of the box | Must be reconfigured in the cloud |
| Tooling & project config | Fully inherited | Must be set up again |
| Best for | Continuing active local work | Quick tasks that do not need a local environment |

---

## 3. Hands-On Notes & Pitfalls

> 💬 hippo: Here are the pitfalls I ran into while using Remote Control in practice:

### 3.1 The `DISABLE_TELEMETRY` Pitfall

The first time I tried Remote Control, it immediately failed with `Remote Control is not yet enabled for your account`. After digging around, I realized I had previously exported `DISABLE_TELEMETRY`. That environment variable blocks Claude Code from talking to Anthropic's servers, which prevents Remote Control from registering.

```bash
# Check whether any of these environment variables are set
env | grep -E "CLAUDE_CODE_DISABLE|DISABLE_TELEMETRY|CLAUDE_CODE_USE_BEDROCK"

# Unset them and retry
unset DISABLE_TELEMETRY
unset CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC

# Debug with verbose logging
claude remote-control --verbose
```

### 3.2 Troubleshooting Organization Policy Blocks

If you are on Team or Enterprise and see `disabled by your organization's policy`, walk through these checks in order:

1. Run `/status` to verify your authentication method and plan type
2. Confirm you are not authenticating with an API key (Remote Control requires claude.ai OAuth)
3. Ask your admin to enable the Remote Control toggle at `claude.ai/admin-settings/claude-code`

If the toggle appears grayed out for your admin, your organization has data retention or compliance policies that are incompatible with Remote Control—contact Anthropic support to resolve it.

### 3.3 Choosing Between Server Mode and Interactive Mode

- **Use server mode for long-running work**: `claude remote-control` runs as a standalone process with better stability, and pairing it with `--spawn worktree` prevents file conflicts during concurrent sessions
- **Use interactive mode for hybrid local/remote control**: `claude --rc` lets you type locally and steer remotely at the same time, though you have to keep the terminal open

Keep two practical limits in mind: closing the terminal ends the session, and a network outage lasting longer than roughly 10 minutes times out the session.

---

## 4. FAQ

**Q: Does Remote Control support API key authentication?**

A: No. You must sign in with a claude.ai account via OAuth. If `ANTHROPIC_API_KEY` is set in your environment, unset it first.

**Q: Can I run multiple remote sessions at the same time?**

A: In interactive mode, each Claude Code instance supports only one remote session. For multiple concurrent sessions, use server mode with the `--spawn` flag.

**Q: Does my session drop if my computer goes to sleep?**

A: It reconnects automatically once your machine wakes up. However, if the network stays disconnected for more than about 10 minutes, the session times out and must be restarted.

**Q: What is the difference between Remote Control and Dispatch?**

A: Dispatch lets you send a message from your phone to kick off a new task, whereas Remote Control lets you steer a session that is already running. Put simply: Dispatch is delegating a job; Remote Control is taking the wheel remotely.

---

## 5. Choosing the Right Approach

Claude Code offers several ways to keep working when you step away from your terminal. Pick the one that fits your workflow:

| Approach | Trigger | Where Claude Runs | Setup Complexity | Best For |
|------|----------|-----------------|------------|----------|
| **Dispatch** | Send a task message from the Claude mobile app | Your computer (Desktop) | Pair the mobile app with Desktop | Delegating tasks while away with minimal setup |
| **Remote Control** | Drive a running session from `claude.ai/code` or the Claude mobile app | Your computer (CLI or VS Code) | Run `claude remote-control` | Controlling work already in progress from another device |
| **Channels** | Push events from Telegram, Discord, or your own server | Your computer (CLI) | Install or build a channel plugin | Reacting to external events like CI failures or chat messages |
| **Slack** | `@Claude` in a team channel | Anthropic cloud | Install the Slack app and enable Claude Code on the web | PRs and code reviews directly from team chat |
| **Scheduled tasks** | Recurring schedule | CLI, Desktop, or cloud | Pick a cadence | Routine automation such as daily code reviews |

**Quick decision guide**:
- Continue an active session from your phone → Remote Control
- Delegate a new task while away from your desk → Dispatch
- React to external events (such as CI failures) → Channels
- Collaborate inside Slack → Slack integration
- Run tasks on a recurring schedule → Scheduled tasks

---

## 6. Summary

Remote Control lets you steer a local Claude Code session from your phone or browser while keeping execution strictly on your own machine—preserving your filesystem, MCP servers, and project setup. Use server mode for long-running or concurrent work, and interactive mode when you want to switch effortlessly between your terminal and mobile devices.

---

## Series Navigation

- Index: [Claude Code Complete Guide · Series Index](/en/2026/03/12/ai-tools/claude-code-series-index/)
- Previous: [Official Docs Breakdown: Claude Code on the Web](/en/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/)
- Next: [Official Docs Breakdown: Claude Code GitHub Actions](/en/2026/03/09/ai-tools/official-docs/github-actions/)

---

*Based on the official [Continue local sessions from any device with Remote Control](https://code.claude.com/docs/en/remote-control).*

*Last updated: 2026-03-31*
