---
title: About
date: 2026-03-11 13:27:23
updated: 2026-12-09 15:30:00
---

## About Me

I'm a Linux-first software engineer who lives in the terminal, enjoys sharpening daily developer tooling, and documents every real pitfall and working solution along the way.

My daily stack is **Ubuntu / Zsh / Vim + Go / Python / K3s**, and my primary AI coding agents are **Google Antigravity (`agy` CLI)** and **Claude Code**. Rather than stopping at "how to write a better prompt", I focus on **making multiple AI agents work reliably inside real repositories and desktop environments** through Rules, Skills, Hooks, MCP proxies, sandbox isolation, and lightweight guardrails.

## About This Blog

This blog documents hands-on engineering experience with developer tools—real pitfalls, underlying mechanics, runnable scripts, and production-tested workflows. Every article aims to be **reproducible, tested on real machines, and honest about trade-offs**.

Core topics covered here:

- **Google Antigravity (AGY)**: Architecture, CLI workflows, lazy-loading MCP proxies, multi-session Chrome isolation, Hooks, Plugins, and cross-machine sync
- **Claude Code & AI Coding Engineering**: Official documentation deep-dives, Agent Harness design, Hooks guardrails, and production workflows
- **Linux & Terminal Tooling**: Vim, GNOME desktop setup, and terminal productivity

## Start Here: Must-Read Posts

If you are visiting for the first time, start with these hands-on engineering guides:

1. **[No Neovim Required: Non-Invasively Turn Classic Vim 9 + vimplus into a Modern Dark Frosted-Glass Editor](/en/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)**  
   Upgrade classic Vim 9 + `vimplus` with truecolor, translucent frosted-glass styling, and startup tuning without rewriting your existing config—our most bookmarked workstation build.
2. **[Preventing Multi-Session Chrome Collisions: Tab Ownership Isolation, Desktop Input Mutex, and the 6th Status Color](/en/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)**  
   How to stop multiple concurrent `agy` sessions from closing each other's browser tabs or fighting over desktop focus—covering a bidirectional CDP `targetId` MCP guardrail proxy, a physical input lease lock, and a 6-color terminal status indicator.
3. **[Project-Level .agent/ Isolation, Dual-Protocol Hooks & Read-Only DB/Redis Plugins](/en/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)**  
   Built for shared, multi-agent production repositories: zero-pollution directory isolation, dual-protocol Hooks that block `bash -c` / `python -c` escapes, and a read-only K3s DB/Redis plugin that keeps credentials out of Git and `ps aux`.
4. **[Google Antigravity (AGY) vs Claude Code: Practical Selection & Dual-Tool Coexistence Guide](/en/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)**  
   How to choose between AGY and Claude Code—or run both cleanly in one repo sharing a single `AGENTS.md`, Skills, and MCP stack.
5. **[Inside Claude Code's Engine: Understanding the Agent Harness](/en/2026/03/31/ai-tools/claude-code-harness-engineering/)**  
   Moving beyond single-turn prompting to dissect the Harness scaffolding wrapped around the LLM—and why it determines whether an agent can reliably sustain hours-long engineering tasks.
6. **[My Complete Blogging Workflow with Claude Code: How I Manage 30+ Posts](/en/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)**  
   A behind-the-scenes postmortem of this blog's own production pipeline: wiring Skills, Hook guardrails, and GitHub Actions into an automated drafting, validation, and publishing loop.

## Open-Source Projects

Hands-on scripts proven on daily dev machines, packaged into standalone MIT-licensed repositories:

- **[`hippo0913/agy-multi-session-kit`](https://github.com/hippo0913/agy-multi-session-kit)** (MIT · Pure Python 3 stdlib + Zsh/Bash, zero external dependencies)  
  A multi-session engineering toolkit for Google Antigravity (`agy` CLI): bundles the `agyr` launcher, repo-scoped session picker, lazy-loading Chrome MCP guardrail proxy, lexical desktop-input lease mutex, and 6-color terminal status alerts—complete with a dry-run installer and automated test suite. Read the architecture deep-dives in the [Antigravity Engineering Series](/en/2026/11/28/antigravity/antigravity-advanced-series-index/).
- **[`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)** (MIT · Modular installer with `--dry-run` & `--restore`)  
  A dark frosted-glass GNOME workstation & classic Vim 9 (`vimplus`) + Catppuccin Mocha toolkit for Ubuntu 22.04 / 24.04 LTS, split into 4 opt-in modules (`gnome-blur`, `fonts-ime`, `vim9-frosted`, `dev-tools-theme`) with automatic snapshots and stdlib tests. Read the full walkthroughs in the [Ubuntu Workstation Setup Series](/en/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/).
- **[`hippo0913/agent-harness-starter`](https://github.com/hippo0913/agent-harness-starter)** (MIT · Zero third-party deps · Safe `bootstrap.sh` installer)  
  A drop-in Agent Harness starter kit for existing Git repositories: bundles concise `AGENTS.md` / `ARCHITECTURE.md` templates, cross-session handoff files (`init.sh`, `feature_list.json`, `claude-progress.txt`), fail-closed OS sandbox + `PreToolUse`/`Stop` hooks, and a SHA-256 test-integrity anti-reward-hacking guard—with `--dry-run`, `--only`, `--verify`, and `--restore`. Read the 4-part guide in the [Agent Harness Engineering Series](/en/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/).

## Series & Guides

{% series_directory %}

## Follow Updates & Connect

- **GitHub**: [@hippo0913](https://github.com/hippo0913)
- **RSS Feed**: [English Atom Feed](/en/atom.xml)
- **Quick Troubleshooting**: [Antigravity FAQ](/en/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/) · [Claude Code Troubleshooting Cheatsheet](/en/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/)
- Spotted an outdated flag, broken config, or cleaner approach? Drop a comment below any post or open a discussion on GitHub.
