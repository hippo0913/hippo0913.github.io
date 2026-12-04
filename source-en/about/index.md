---
title: About
date: 2026-03-11 13:27:23
updated: 2026-12-04 10:15:00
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

## Start Here: 5 Must-Read Posts

If you are visiting for the first time, these five posts are the best representation of what this blog is about:

1. **[Preventing Multi-Session Chrome Collisions: Tab Ownership Isolation, Desktop Input Mutex, and the 6th Status Color](/en/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)**  
   How to stop multiple concurrent `agy` sessions from closing each other's browser tabs or fighting over desktop focus—covering a bidirectional CDP `targetId` MCP guardrail proxy, a physical input lease lock, and a 6-color terminal status indicator.
2. **[Project-Level .agent/ Isolation, Dual-Protocol Hooks & Read-Only DB/Redis Plugins](/en/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)**  
   Built for shared, multi-agent production repositories: zero-pollution directory isolation, dual-protocol Hooks that block `bash -c` / `python -c` escapes, and a read-only K3s DB/Redis plugin that keeps credentials out of Git and `ps aux`.
3. **[Inside Claude Code's Engine: Understanding the Agent Harness](/en/2026/03/31/ai-tools/claude-code-harness-engineering/)**  
   Moving beyond single-turn prompting to dissect the Harness scaffolding wrapped around the LLM—and why it determines whether an agent can reliably sustain hours-long engineering tasks.
4. **[My Complete Blogging Workflow with Claude Code: How I Manage 30+ Posts](/en/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)**  
   A behind-the-scenes postmortem of this blog's own production pipeline: wiring Skills, Hook guardrails, and GitHub Actions into an automated drafting, validation, and publishing loop.
5. **[Getting Started with Google Antigravity (AGY): Four Entry Points, Directory Layout & Core Mechanics](/en/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)**  
   A complete architectural map for newcomers to AGY: choosing among the CLI, 2.0, IDE, and Python SDK entry points, understanding config hierarchy and sandbox permissions, plus a side-by-side comparison with Claude Code.

## Series & Guides

{% series_directory %}

## Contact

- GitHub: [@hippo0913](https://github.com/hippo0913)
- Spotted an outdated flag, broken config, or cleaner approach? Drop a comment below any post or open a discussion on GitHub.
