---
title: "Official Docs Breakdown: Use Claude Code in Chrome (Beta)"
date: 2026-03-25 10:05:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP
categories: [AI Tools]
series: claude-code
series_index: 16
description: "Claude Code integrates with Chrome via a browser extension to automate web tasks—sharing existing login sessions without API keys while executing visibly in real time. Here is a breakdown of setup, key workflows, and troubleshooting."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/en/chrome
---

> 💬 hippo: This post is part of the Claude Code Official Docs Breakdown series.

---

## 1. What Is This Feature?

Claude Code integrates with Chrome through the **Claude in Chrome browser extension**, letting you control the browser directly from your Claude Code session—navigating pages, filling out forms, clicking buttons, and reading console logs. Under the hood, it relies on a **Native Messaging Host** (the standard protocol for desktop apps to communicate with browser extensions): Claude Code installs a host manifest file so the Chrome extension can discover and talk to it.

Two standout advantages make this genuinely useful. First, it **shares your browser's existing login sessions**—if you are already signed into Google Docs, Gmail, or Notion, Claude can interact with them immediately without any API keys. Second, **every action runs live in a visible Chrome window**, so you can watch exactly what Claude is doing. When it hits a CAPTCHA or login prompt, Claude pauses and waits for you to handle it manually rather than guessing.

<!-- more -->

---

## 2. Official Docs Breakdown

### 2.1 Prerequisites and Quick Start

Check your versions first—if you are below the minimums, Claude Code will not even detect the extension:

| Requirement | Minimum Version |
| :--- | :--- |
| Chrome Extension (Claude in Chrome) | 1.0.36 |
| Claude Code | 2.0.73 |
| Plan | Pro / Max / Team / Enterprise (direct Anthropic plan) |

After installing the extension from the [Chrome Web Store](https://chromewebstore.google.com/detail/claude/), you can connect in two ways:

```bash
# Option 1: Pass the flag at startup
claude --chrome

# Option 2: Connect anytime inside a session
/chrome
# Options: Check connection status | Manage site permissions | Reconnect extension | Enable by default
```

If you do not want to pass `--chrome` every time, run `/chrome` and select "Enable by default." Site permissions are inherited from the Chrome extension settings and control which websites Claude can browse, click, and type into—it pays to configure your frequent sites up front.

### 2.2 Three Most Practical Workflows

The official docs list seven workflows. Here are the three highest-value ones, with ready-to-use prompt templates.

**Workflow 1: Testing Local Web Apps**

Once you finish writing code, let Claude verify it directly instead of manually clicking through the browser:

```text
Open localhost:3000, submit the form without entering any data, and verify that the error messages display properly.
Then enter an invalid email format and submit again to check if validation kicks in.
```

Claude navigates to your local server, interacts with the form, and reports back what it sees. If the console throws errors, it can read the logs directly to help pinpoint the root cause.

**Workflow 2: Debugging Console Logs**

One important tip: **always tell Claude what pattern to look for**. Never just say "check the console"—logs can easily run into thousands of lines. Give it explicit filters so it pulls out actionable signal:

```text
Open the dashboard page and check the console for any errors related to "Auth" during page load.
Focus only on red error-level logs and ignore warnings.
```

Claude reads the console output and filters by your criteria, which is far faster than scanning logs by hand.

**Workflow 3: Operating Authenticated Web Apps**

This is the feature that surprised me most—drafting directly inside Google Docs or updating pages in Notion with zero API setup:

```text
Based on recent git commits, write a weekly project report and add it to my Google Doc:
docs.google.com/document/d/abc123
```

Claude opens the document, clicks the editor area, and types the content while you watch. Gmail, Notion, and Google Sheets all work the same way, as long as you are already signed into them in Chrome.

### 2.3 Differences in VS Code

Using this in VS Code is even simpler: **just install the Chrome extension—no `--chrome` flag required**. The VS Code extension automatically detects the Chrome extension and connects. To inspect all available browser tools, run `/mcp` and select `claude-in-chrome`.

---

## 3. Hippo's Hands-On Notes

> 💬 hippo: Here are the pitfalls I ran into during real-world usage:

### 3.1 Troubleshooting Connection Issues

Connection failures are the single most common snag. Here is my diagnostic checklist:

1. **Extension not detected on first enable**: Claude Code installs the Native Messaging Host manifest on its first connection attempt, but Chrome only reads these manifests at startup. After installing the extension, **quit Chrome completely and relaunch it** (`Cmd+Q` on macOS, not just closing the window).
2. **Disconnects after long sessions**: The Chrome extension's Service Worker goes idle and suspends after periods of inactivity. Before invoking browser tasks, run `/chrome` to verify the status and choose "Reconnect extension" if it has dropped.

Verify that the Native Messaging Host manifest file exists:

```bash
# macOS
ls ~/Library/Application\ Support/Google/Chrome/NativeMessagingHosts/com.anthropic.claude_code_browser_extension.json

# Linux
ls ~/.config/google-chrome/NativeMessagingHosts/com.anthropic.claude_code_browser_extension.json
```

If the file is missing, the Claude Code setup step did not complete cleanly—run `claude --chrome` once more to regenerate it.

### 3.2 JavaScript Dialog Freezes

If Claude triggers an `alert()`, `confirm()`, or `prompt()` dialog while driving a page, the entire workflow stalls. Those three methods are **synchronously blocking**: they pause the browser's event loop, preventing Claude's subsequent commands from reaching the page.

Workaround: dismiss the dialog manually, then tell Claude to "continue." If your app relies heavily on native dialogs, consider commenting them out temporarily while testing and restoring them afterward.

### 3.3 Practical Tips

1. **Pre-configure site permissions**: Add your frequently used domains to the allowlist in the Chrome extension settings so you are not approving prompts on every action.
2. **Filter console logs explicitly**: Don't ask Claude to "look at the console"—ask for "only error-level logs containing `Auth`."
3. **Break complex forms into steps**: For forms with many fields, ask Claude to fill them in stages (basic info first, then address, then notes). Doing everything in one shot is much more error-prone.

---

## 4. Troubleshooting Quick Reference

| Error Message | Cause | Fix |
| :--- | :--- | :--- |
| "Browser extension is not connected" | Native Messaging Host cannot reach the extension | Restart Chrome and Claude Code, then run `/chrome` to reconnect |
| "Extension not detected" | Extension not installed/enabled, or Chrome was not restarted after first setup | Verify it is enabled at `chrome://extensions`; restart Chrome after initial install |
| "No tab available" | Claude attempted an action before a tab was ready | Ask Claude to open a new tab and retry |
| "Receiving end does not exist" | Extension Service Worker went idle | Run `/chrome` and select "Reconnect extension" |
| Named pipe conflict (`EADDRINUSE`) | Another process holds the named pipe (Windows only) | Restart Claude Code and close other Claude Code sessions using Chrome |
| Native Messaging Host crash | Corrupted host configuration (Windows only) | Reinstall Claude Code to regenerate the host configuration |

---

## 5. FAQ

**Q: Can Claude interact with websites I'm already logged into?**

A: Yes. Claude shares your browser's existing login state—Google Docs, Gmail, Notion, and internal company apps all work as long as you are signed in.

**Q: What happens when it hits a CAPTCHA?**

A: Claude pauses and waits for you to complete the CAPTCHA or login screen manually. Once you are past it, tell Claude to continue.

**Q: Are browser actions visible in real time?**

A: Yes. Everything executes live inside a visible Chrome window so you can watch every step as it happens.

**Q: How do I see which browser tools are available?**

A: Run `/mcp` and select `claude-in-chrome` to view the full list of tools—navigation, clicking, typing, screenshots, recording, and more.

---

## 6. Summary

Chrome integration turns Claude Code from a terminal-bound coding assistant into a full-stack assistant that can see and drive the browser—closing the "code → test → fix" loop for web development inside a single conversation. The keys to a smooth experience are meeting the minimum versions, restarting Chrome after first-time setup, and reconnecting after long idle periods.

---

## Series Navigation

- Index: [Claude Code Complete Guide · Series Index](/en/2026/03/12/ai-tools/claude-code-series-index/)
- Previous: [Official Docs Breakdown: Use Claude Code in VS Code](/en/2026/03/14/ai-tools/official-docs/vs-code/)
- Next: [Official Docs Breakdown: JetBrains IDEs](/en/2026/03/12/ai-tools/official-docs/jetbrains/)

---

*Based on the official [Use Claude Code in Chrome (Beta)](https://code.claude.com/docs/en/chrome) documentation.*

*Last updated: 2026-03-31*
