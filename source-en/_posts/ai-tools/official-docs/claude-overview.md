---
title: "Official Docs Breakdown: Claude Code Overview"
date: 2026-03-29 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - Workflow
categories:
  - AI Tools
series: claude-code
series_index: 2
description: "Claude Code is Anthropic's agentic coding tool, running across five surfaces—terminal, VS Code, JetBrains, Desktop, and Web—and installing with a single curl command. This breakdown walks through the official Overview docs, covering positioning, setup, and integrations."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/en/overview
---

> 💬 hippo: This is the first post in the Claude Code Official Docs Breakdown series. I'm starting with the Overview because understanding where a tool fits—and where its boundaries lie—matters more than jumping straight into individual features.

---

## 1. What Is Claude Code?

Claude Code is Anthropic's official **agentic coding tool**.

Note that it is not an autocomplete plugin. With autocomplete, you type and the editor finishes your line; with Claude Code, you describe the goal, and it breaks down the task, edits files, runs commands, and verifies the result on its own. The key difference is **agency**—it understands your entire codebase and executes multi-step workflows independently without needing step-by-step steering.

Think of it as an AI collaborator living in your terminal: tell it in plain English to "add user authentication to this project," and it reads the codebase, designs a plan, writes the code, and runs the tests end to end.

<!-- more -->

---

## 2. Official Documentation Breakdown

### 2.1 Five Supported Surfaces

Claude Code runs across five surfaces, spanning the terminal, IDEs, desktop, and browser:

| Surface | Highlights | Best For |
|---------|------------|----------|
| Terminal | Full feature set with direct filesystem and CLI access | Command-line power users, CI/CD integration |
| VS Code | Inline diffs, `@`-mentions, and Plan mode | Daily VS Code users |
| Desktop app | Standalone desktop client with scheduled tasks | Developers who prefer a GUI |
| Web | Zero local setup, mobile-friendly | Ad-hoc sessions, remote collaboration |
| JetBrains | Native IntelliJ / PyCharm / WebStorm integration | JetBrains ecosystem users |

> 💬 hippo: Every surface runs on the same underlying engine. Your `CLAUDE.md` file (project-level AI instructions), permission rules, and MCP servers (the open standard for connecting AI to external tools) carry over seamlessly. Switching surfaces requires zero reconfiguration.

### 2.2 Installation

Anthropic recommends the **native install script** rather than npm.

**macOS / Linux / WSL:**

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

**Windows PowerShell:**

```powershell
irm https://claude.ai/install.ps1 | iex
```

**Alternative install methods:**

```bash
# macOS Homebrew
brew install --cask claude-code

# Windows WinGet
winget install Anthropic.ClaudeCode
```

Once installed, navigate to your project directory and launch it:

```bash
cd your-project
claude
```

You'll be prompted to sign in on first run.

**Prerequisites:**

| Requirement | Details |
|-------------|---------|
| Account | Claude.ai subscription (recommended) or Anthropic Console account |
| Third-party APIs | Terminal and VS Code support configuring third-party API providers |
| Windows users | Requires [Git for Windows](https://gitforwindows.org/) installed first |

In VS Code, search for "Claude Code" in the Extensions Marketplace. After installing, press `Cmd+Shift+P` (macOS) or `Ctrl+Shift+P` (Windows/Linux), type "Claude Code", and select "Open in New Tab" to get started.

### 2.3 Integrated Workflows

Beyond local development, Claude Code plugs into a wide range of engineering workflows. The official docs highlight nine typical scenarios:

| I want to... | Best Option |
|--------------|-------------|
| Continue a local session from my phone or another device | Remote Control |
| Push events from Telegram, Discord, or webhooks into a session | Channels |
| Run tasks automatically on a recurring schedule | Cloud Scheduled Tasks / Desktop Scheduled Tasks |
| Automate PR reviews and issue triage | GitHub Actions / GitLab CI/CD |
| Get automated code reviews on every PR | GitHub Code Review |
| Route bug reports from Slack straight to code fixes | Slack Integration |
| Debug a live web application | Chrome Extension |
| Build custom agent workflows | Agent SDK |
| Use Claude Code with zero local setup | Web (`claude.ai/code`) |

After installation, Anthropic recommends learning in this order: **Quickstart → `CLAUDE.md` Memory → Workflow Best Practices → Customizing Settings → Troubleshooting**.

---

## 3. Hippo's Field Notes

> 💬 hippo: Here are a few lessons from using Claude Code day to day:

### 3.1 Choosing Your Surface

I run a **Terminal + VS Code** dual setup, with a clear split between the two:

- **Terminal**: Best for batch operations and CI/CD pipelines. For example, I run headless tasks like `claude -p "Fix all ESLint warnings"` or wire Claude Code into GitHub Actions for PR reviews. Its real strength is composability—it pipes cleanly with standard Unix utilities like building blocks.
- **VS Code**: Best for interactive coding. Its inline diff view is far easier to scan than terminal text output, letting you accept or reject edits directly in the editor. Plan mode (drafting a plan before touching code) is especially useful when refactoring complex logic.

Both surfaces share the exact same `CLAUDE.md` and settings, so switching between them is completely frictionless.

### 3.2 Installation Pitfalls

A few concrete issues I ran into during setup:

**Issue 1: `curl` installation timeouts**

Direct connections to the install script frequently time out in restrictive network environments (such as mainland China). Route through a proxy or download the script manually and run it locally:

```bash
# Via proxy (if you have one)
export https_proxy=http://127.0.0.1:7890
curl -fsSL https://claude.ai/install.sh | bash

# Or download install.sh in your browser and run it locally
bash ~/Downloads/install.sh
```

**Issue 2: Known issues with global npm installs**

Anthropic no longer recommends installing via npm (`npm install -g @anthropic-ai/claude-code`), even though many older tutorials still show it. Global npm installs are prone to `PATH` conflicts and permission errors—stick with the native `curl` installer instead.

**Issue 3: Configuring permissions early**

Set up permission rules right after installation so Claude Code cannot execute destructive commands unchecked:

```json
{
  "permissions": {
    "allow": [
      "Read(**)",
      "Glob(**)",
      "Grep(**)",
      "Bash(hexo *)",
      "Bash(npm *)",
      "Bash(yarn)"
    ],
    "deny": [
      "Bash(rm -rf *)",
      "Bash(git push --force)"
    ]
  }
}
```

This is my `.claude/settings.json` setup: it allows read/write operations and routine build commands while explicitly blocking recursive deletions and force pushes. Adjust the lists to fit your project.

---

## 4. FAQ

**Q: How does Claude Code differ from Cursor?**

A: Cursor is a VS Code-based AI editor focused on inline completions and in-editor assistance. Claude Code is agentic—it runs multi-step tasks autonomously (reading files, executing commands, and iterating through debug loops on its own) and works in pure terminal and CI/CD environments. They aren't mutually exclusive; you can install Claude Code right inside Cursor as a VS Code extension.

**Q: Can free users use Claude Code?**

A: You need a Claude.ai subscription (Pro, Max, or Team) or an Anthropic Console account. The Terminal CLI and VS Code extension also support third-party API providers, though the official subscription gives the smoothest experience.

**Q: Which programming languages are supported?**

A: Practically all mainstream languages. Because it reasons about code semantics rather than relying on template matching, Python, TypeScript, Go, Rust, and Java all work well. In practice, languages with larger ecosystems tend to produce the strongest results.

**Q: What should I check if installation fails?**

A: The three most common culprits are network timeouts (use a proxy or download the script manually), an incompatible Node.js version (18+ required), or missing Git for Windows on Windows machines. Checking those three resolves almost every install issue.

---

## 5. Summary

At its core, Claude Code is an **agentic coding tool**—you describe what you need, and it reads the codebase and executes the work end to end.

Four takeaways to keep in mind:
- **Agentic**: Plans, executes, and verifies tasks autonomously rather than waiting for you to type and autocompleting lines
- **Multi-surface**: Runs across Terminal, VS Code, Desktop, Web, and JetBrains with shared configuration
- **Integrable**: Connects to nine workflow surfaces, including GitHub Actions, Slack, Chrome, and the Agent SDK
- **Enterprise-ready**: Supports self-hosted deployments with security and compliance controls

---

## Series Navigation

- Index: [Claude Code Complete Guide · Series Index](/en/2026/03/12/ai-tools/claude-code-series-index/)
- Previous: [Getting the Most Out of Claude Code: My Best Practices](/en/2026/03/12/ai-tools/claude-code-best-practice/)
- Next: [Official Docs Breakdown: Quickstart](/en/2026/03/28/ai-tools/official-docs/claude-quickstart/)

---

*Based on the official [Claude Code Overview](https://code.claude.com/docs/en/overview) documentation.*

*Last updated: 2026-03-31*
