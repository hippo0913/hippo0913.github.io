---
title: "Google Antigravity (AGY) FAQ: agy install, /fork Chat, Browser Extensions & Troubleshooting"
date: 2026-12-07 19:30:00
updated: 2026-12-07 19:30:00
tags:
  - Antigravity
  - Gemini
  - Workflow
categories:
  - Antigravity
description: "Google Antigravity (AGY) FAQ covering the 6 most common practical questions: agy install and login checks, /fork chat vs /rewind, Antigravity browser extension and /browser automation, how to use extensions in Antigravity, Python SDK vs agy -p, and Antigravity vs Claude Code."
cover: /img/antigravity/faq-troubleshooting-cover.webp
---

Taking **Google Antigravity (AGY)** from a quick weekend trial to a daily coding driver tends to surface the same blockers over and over. Comparing my own notes with the questions engineers around me search for most often, almost everything clusters into six areas:

1. **What actually is AGY?** Between the CLI, 2.0 desktop app, IDE, and Python SDK, which surface should you install first?
2. **After `agy install` and first-time login**, how do you verify the CLI setup is healthy and find where sessions and permissions live?
3. **How does `/fork` (Fork Chat) work?** Where are the boundaries between `/fork`, `/rewind`, `/compact`, and `fork` inside `/swarm`?
4. **How do you use extensions and browser automation in Antigravity?** When should you use Antigravity IDE's built-in features, `agy acp` editor plugins, `/browser`, or Chrome DevTools MCP?
5. **When is it worth moving to the Python SDK** instead of scripting around `agy -p` in shell?
6. **If you already use Claude Code**, how does Antigravity compare, and can you bring your existing config over smoothly?

Rather than writing another long-form walkthrough, this FAQ follows a **"Question → One-Line Answer → Copy-Paste Command / Trade-off Table"** format. Every section links directly to the deep-dive guide in this series so you can grab what you need fast and drill down only when it matters.

<!-- more -->

---

## 1. What Is Google Antigravity (AGY), and Which Entry Point Should You Install First?

**One-line answer**: Google Antigravity is Google's AI-first engineering platform, and `agy` is its command-line entry point. The exact same underlying agent, Rules, Skills, Hooks, and MCP config run across four surfaces: **CLI, 2.0 desktop app, IDE, and Python SDK**.

You do not need to open all four on day one. Pick the single entry point that matches where you already work:

| Entry Point | Core Role | Best Fit / Primary Use Case | Deep Dive |
| :--- | :--- | :--- | :--- |
| **`agy` CLI** | Lightweight terminal TUI + headless `-p` scripting mode | Engineers who live in a terminal/tmux, want instant startup, or wire agents into CI and shell scripts | [agy CLI Installation & Daily Workflow](/en/2026/11/28/antigravity/02-agy-cli-daily-workflow/) |
| **Antigravity 2.0 Desktop** | Standalone Electron app with side-by-side sessions, Scheduled Tasks, and side panels | Supervising multiple agents at once, approving tasks from mobile via Remote Control, or managing recurring jobs | [Antigravity 2.0 Desktop & Remote Control](/en/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) |
| **Antigravity IDE** | Standalone AI-first editor built on VS Code | Multi-line Tab completions, `Cmd+I` / `Ctrl+I` inline edits, and tight sidebar agent integration | [Antigravity IDE, Extensions & Browser Automation](/en/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) |
| **Python SDK** | `google-antigravity` async programmatic interface | Embedding agents inside backend services, automated evaluation pipelines, or custom orchestrators | [Python SDK & Migrating from Claude Code](/en/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) |

If you want a complete overview of the directory layout and terminal sandbox mechanics first, start with [What Is Google Antigravity (AGY)? Architecture, Four Entry Points & Setup Guide](/en/2026/11/28/antigravity/01-antigravity-overview-and-architecture/).

---

## 2. `agy install`, First-Time Login & 30-Second Health Check

**One-line answer**: Right after installing `agy`, run `agy install` to wire up environment variables and shell integration, verify auth and quota with `agy models` / `agy usage`, and confirm `~/.gemini/antigravity-cli/settings.json` is active.

Early CLI friction rarely comes from installation failing outright—it usually comes from not knowing where auth state, available models, or old sessions live. Run these verified commands for a full 30-second health check:

```bash
# 1. Initialize or repair environment variables and shell integration
agy install

# 2. Check the current version, flags, and subcommands
agy --help

# 3. Verify authentication and inspect available models and quota
agy models
agy usage

# 4. List installed MCP servers and plugin status
agy mcp list
agy plugin list

# 5. Inspect or clean local session history (supports list / compact / clean)
agy conversations list
```

{% note info %}
**Where do config files live? You only need to remember two directories**:
- **Global config**: `~/.gemini/antigravity-cli/settings.json` (CLI defaults, model selection, approval mode) and `~/.gemini/config/` (cross-project `AGENTS.md`, Skills, MCP, and Plugins).
- **Project-level config**: `<repo-root>/.agents/` (repository-scoped Rules, Skills, and Hooks that you can commit directly to Git for the whole team).
{% endnote %}

If you do not want to toggle modes or reasoning effort manually on every launch, bake the flags straight into your startup command:

```bash
# Start in plan mode with high reasoning effort and terminal sandbox enabled
agy --mode plan --effort high --sandbox

# Resume the most recent conversation in the current directory (-c equals --continue)
agy -c

# Resume a specific historical conversation by ID (-r equals --conversation / --resume)
agy -r <conversation-id>
```

---

## 3. How to Use `/fork` (Fork Chat) vs `/rewind` and `/compact`

**One-line answer**: Use **`/fork`** when you want to keep your full context intact while safely testing "Plan B"; use **`/rewind`** when the last few turns went off track and you want to roll back; use **`/compact`** when the direction is right but the context window is filling up.

Most developers searching for `antigravity fork chat` hit the exact same bottleneck: you are 20 turns into a session, the agent finally has the full architecture, stack traces, and constraints loaded, and now two mutually exclusive approaches appear. Editing in place risks polluting a clean context; opening a fresh session forces you to replay all 20 turns of background.

That is what `/fork` (alias `/branch`) solves, and it works at **two levels** in Antigravity:

1. **Single-session `/fork` (TUI / Desktop)**: Clones an independent branch conversation from the current turn, carrying over the entire message history and file-read state. Test an aggressive refactor (Plan B) freely on the branch—if Plan A turns out better, run `/resume` to switch back to the original thread with zero pollution.
2. **`fork:"<member>"` inside multi-agent `/swarm`**: In `/swarm` mode, newly added workers start cold with none of the coordinator's research context. Passing `fork:"coordinator"` or `fork:"<existing-member>"` to `add` hands the new worker that member's warm context immediately, saving both tokens and redundant repo reads.

Here is the decision boundary across the core session-control commands:

{% mermaid %}
flowchart TD
    A["Long session hits a fork in the road"] --> B{"Is the current direction right?"}
    B -- "Right direction, but context is nearly full" --> C["/compact with key constraints<br/>Compress history to free context budget"]
    B -- "Recent turns went off track, undo and retry" --> D["/rewind (/undo)<br/>Roll back to an earlier checkpoint"]
    B -- "Keep the main thread and test Plan B safely" --> E["/fork (/branch)<br/>Clone an isolated branch to experiment"]
    E --> F{"How did Plan B perform?"}
    F -- "Better" --> G["Keep iterating on the branch and merge"]
    F -- "Worse" --> H["/resume back to the main thread, zero pollution"]
{% endmermaid %}

| Command | Alias | Mutates Original Session? | When to Use It |
| :--- | :--- | :--- | :--- |
| `/fork` | `/branch` | **No** (creates a new branch) | Comparing two refactor/SQL/architecture options, or spinning off a new line of work from warm research context |
| `/rewind` | `/undo` | Yes (rolls back the active timeline) | The agent misunderstood requirements or produced two turns of bad diffs—jump back before the divergence |
| `/compact [focus]` | — | Yes (folds earlier turns) | `/context` shows token usage near the ceiling; summarize old turns while pinning critical constraints |
| `/resume` | `/switch` | No (switches sessions) | Switching back and forth between the main thread and a `/fork` branch |

{% note warning %}
**A subtle pitfall to watch for**: `/fork` clones **conversation context (message history and agent state)**, not your Git working tree. If Branch A has already modified files on disk and you want to jump back to the original session to test Plan B, pair `/fork` with `git stash` or `git worktree`—or in `/swarm`, assign `workspace:"share"` or `workspace:"branch"` to workers that edit code concurrently.
{% endnote %}

For a deeper look at `/swarm`, Subagents, and multi-session orchestration, see [Multi-Agent Collaboration: Subagents, /swarm & Workflow Scripts](/en/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/).

---

## 4. How to Use Extensions in Antigravity & Choose Browser Automation (Browser Extension / `/browser` / Chrome DevTools MCP)

**One-line answer**: Extensions in the Antigravity ecosystem fall into two buckets—on the **editor side**, use Antigravity IDE or connect VS Code / JetBrains / Zed via `agy acp`; on the **browser side**, use built-in `/browser` + Browser Allowlist for quick lookups, and **Chrome DevTools MCP** for repeatable DOM assertions, screenshots, and Lighthouse checks.

Queries like `antigravity ide browser`, `antigravity browser extension`, and `how to use extensions in antigravity` often mix these two layers together. Splitting them makes the choice obvious:

### 1. Editor Extensions (Keeping VS Code, JetBrains, or Zed)

- **Use Antigravity IDE directly**: Ships out of the box with Tab completion, `Cmd+I` / `Ctrl+I` inline instructions, and a sidebar agent that automatically picks up `.agents/` in your repo.
- **Keep your existing editor**: Attach the exact same Antigravity engine to VS Code, JetBrains, or Zed over **`agy acp`** (the standard stdio Agent Client Protocol). Your existing `~/.gemini/config/AGENTS.md`, Skills, and MCP config carry over automatically—no duplicating setup per editor.

### 2. Browser Automation & Browser Extensions

| Option | Best For | Isolation & Security Boundary |
| :--- | :--- | :--- |
| **Built-in `/browser` command** | Opening docs on the fly, checking a local dev page, or inspecting a quick UI error | Pair with **Browser Allowlist** in Antigravity 2.0 settings to restrict allowed domains |
| **Chrome DevTools MCP** | Repeatable frontend verification: DOM assertions (`evaluate_script`), console errors, HTTP 4xx/5xx traces, Lighthouse / Performance Traces | Pass `isolatedContext` to `new_page` whenever you need a clean, logged-out browser context |
| **Session tab-group extension (`browser-tab-group`)** | Keeping agent-opened debug tabs separate from your personal Chrome tabs | A lightweight local extension groups tabs by conversation title so you can close the whole group in one click |

If you run multiple `agy` sessions driving Chrome in parallel—or have run into lazy-loaded image false positives and tab-stealing collisions—check out these two deep dives:
- [Antigravity IDE, Browser Extensions & Mainstream Editor Plugins](/en/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
- [Preventing Multi-Session Chrome Collisions: Tab Ownership Isolation & Desktop Input Mutex](/en/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)

---

## 5. Headless `agy -p` vs Python SDK: Picking the Right Layer Without Rework

**One-line answer**: Default to **`agy -p --output-format json`** for CI pipelines, single-step code reviews, and Git hook quality gates (zero extra dependencies, live in five minutes). Reach for the `google-antigravity` Python SDK only when a Python backend needs **long-lived managed sessions, real-time streaming event handling, or in-process custom tools**.

Here is a battle-tested `agy -p` template for CI or cron jobs—combining `--output-format json` with `--print-timeout` ensures scripts never hang indefinitely:

```bash
# Headless single-turn run: enforce JSON output, 120s timeout, and no slash-command expansion
agy -p "Check git diff for potential null-pointer risks and return a list of findings" \
  --output-format json \
  --print-timeout 120s \
  --disable-slash-commands
```

Switch to the Python SDK only when at least one of these holds:
1. You need to embed the agent inside a FastAPI service or scheduler and reuse session state across turns instead of cold-starting a CLI process every time.
2. You need programmatic control over `CapabilitiesConfig` permission boundaries while consuming `thoughts` and `tool_calls` as a live stream.
3. You want to expose in-memory Python objects or database connection pools directly as agent tools without maintaining a separate MCP server process.

For complete async lifecycle examples and migration details, see [Python SDK Development & Migrating from Claude Code](/en/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/).

---

## 6. Antigravity vs Claude Code: Side-by-Side Map for Dual-Tooling or Migration

**One-line answer**: Both platforms share the same engineering backbone (Rules + Skills + Hooks + MCP + Subagents), so you do not have to abandon one to adopt the other. Use the mapping below to run both side by side—or migrate cleanly—in under 10 minutes.

| Capability | Claude Code | Google Antigravity (AGY) | Migration Tip |
| :--- | :--- | :--- | :--- |
| **Project instruction files** | `CLAUDE.md` | `AGENTS.md` / `GEMINI.md` / `.agents/rules/` | Put shared architecture conventions in `AGENTS.md` so both tools read the same source of truth |
| **Progressive-disclosure skills** | `.claude/skills/` | `.agents/skills/` and `~/.gemini/config/skills/` | `SKILL.md` structure is nearly identical; just verify tool name differences |
| **Lifecycle Hooks** | `.claude/settings.json` (`hooks`) | `hooks.json` (event interception & overrides) | See [Dual-Protocol Hooks & Read-Only MCP Isolation in Practice](/en/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) |
| **Headless batch runs** | `claude -p --output-format json` | `agy -p --output-format json` | Both support `stream-json` and `--json-schema` structured output |
| **Multi-agent orchestration** | Subagents / Agent Teams | Subagents + `/swarm` + `run_workflow` (Python orchestration) | For heavy parallel fan-out tasks, scripted `run_workflow` pipelines are significantly more reliable |
| **Scheduled jobs & remote control** | Scheduled Tasks / Remote Control | 2.0 Scheduled Tasks + `agy remote-control` | On Linux, run it persistently as a `systemd` user service |

If you are evaluating both platforms in depth, planning quota division, or building a zero-drift `AGENTS.md` + `CLAUDE.md` coexistence setup, read these two companion guides: [Google Antigravity (AGY) vs Claude Code: Practical Selection & Dual-Tool Coexistence Guide](/en/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) and [One Spec Driving Two Agents: Cross-Tool SSOT Architecture for AGENTS.md, Skills & MCP](/en/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/). For fast troubleshooting on the Claude Code side, see the companion [Claude Code Troubleshooting FAQ](/en/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/), or browse our [Claude Code Complete Guide Series (32 Posts)](/en/2026/03/12/ai-tools/claude-code-series-index/) alongside the [Google Antigravity Field Guide Series (15 Posts)](/en/2026/11/28/antigravity/antigravity-series-index/).

---

## 7. 4-Step Troubleshooting Checklist (Run These in Order First)

When an agent stops following your rules, an MCP server refuses to connect, or permission prompts behave unexpectedly, running these four checks in order resolves 90% of issues:

1. **Inspect context and loaded rules**: Run `/context` inside the TUI to verify your rules actually loaded and check whether tokens are near the limit (if overloaded, run `/compact` with pinned constraints or `/fork`).
2. **Check terminal sandbox and permission blocks**: Verify whether the sandbox blocked outbound network calls or out-of-workspace writes. Approve only the specific command that needs elevated access—avoid reaching for `--dangerously-skip-permissions` as a reflex.
3. **Check plugin and MCP server health**: Run `agy mcp list` and `agy plugin list` in your terminal to confirm the target server is neither disabled nor failing on startup.
4. **Check your CLI version and changelog**: When a flag or command behaves differently from memory, run `agy changelog` to review recent changes and `agy update` to upgrade to the latest stable release if needed.

This FAQ will be updated as `agy` evolves. If you are just getting started with Antigravity, browse the [Google Antigravity (AGY) 15-Part Series Index](/en/2026/11/28/antigravity/antigravity-series-index/) to fill in any gaps on demand.
