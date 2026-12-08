---
title: "Claude Code Complete Guide · Series Index"
date: 2026-03-12 19:48:00
updated: 2026-04-07 10:00:00
tags:
  - Claude Code
  - Workflow
categories:
  - AI Tools
series: claude-code
series_index: 0
sticky: 10
description: "Field notes from building a personal blog with Claude Code—combining official doc breakdowns with real-world pitfalls for developers looking to ship faster with AI."
cover: /img/covers/claude-core.webp
---

> 📌 This series is complete, covering 32 posts (1 core synthesis + 4 hands-on deep dives + 27 official doc breakdowns).

---

## Why I Wrote This Series

While building my personal blog (Hexo + Butterfly), I relied heavily on Claude Code across the entire workflow.

It started as "a slightly smarter autocomplete tool," and eventually evolved into an agent I trusted to:
- Read and reason about the entire repository structure and logic
- Write scripts, execute commands, and inspect the output directly
- Diagnose failures and fix its own bugs
- Pass context across tasks and coordinate multi-step work

Along the way, I hit plenty of pitfalls and distilled a repeatable methodology that actually holds up.

**This series documents everything I learned in practice.**

<!-- more -->

---

## Who This Series Is For

| Reader Profile | Fit |
|----|----------|
| Already using or planning to adopt Claude Code | ⭐⭐⭐⭐⭐ Strongly recommended |
| Tried it before and felt underwhelmed | ⭐⭐⭐⭐ Worth a fresh read |
| Curious about AI-assisted software engineering | ⭐⭐⭐⭐ Good overview |
| Brand new and haven't installed it yet | ⭐⭐⭐⭐⭐ Start with Post #1 |

---

## Table of Contents

This series is complete. Here is the full index:

### Core Guide

| # | Article | Summary |
|---|------|------|
| 1 | [Getting the Most Out of Claude Code: My Best Practices](/en/2026/03/12/ai-tools/claude-code-best-practice/) | A practical playbook combining official guidance with real-world lessons—covering mental models, the six core tools and a decision tree, full project layout, and daily SOPs. |

### Hands-On Guides

| # | Article | Summary |
|---|------|------|
| 29 | [Claude Code CLI Cheatsheet](/en/2026/04/03/ai-tools/claude-code-cli-cheatsheet/) | Copy-ready CLI commands organized across 8 workflows—daily dev, shell automation, and CI/CD. |
| 30 | [Claude Code Hooks in Action: Automated Task-Completion Notifications](/en/2026/03/25/ai-tools/claude-code-hooks-practice/) | Using Hooks to send desktop and Feishu notifications automatically when a task finishes. |
| 31 | [Claude Code Subagents in Action: Rewriting 20 Blog Posts in Parallel](/en/2026/03/25/ai-tools/claude-code-subagent-practice/) | Lessons from parallelizing a 20-post blog rewrite with Subagents. |
| 32 | [Inside Claude Code's Engine: Understanding the Agent Harness](/en/2026/03/31/ai-tools/claude-code-harness-engineering/) | A deep dive into the Agent Harness architecture. |

### Official Docs Breakdown

| # | Article | Summary |
|---|------|------|
| 2 | [Claude Code Overview](/en/2026/03/29/ai-tools/official-docs/claude-overview/) | Positioning, core capabilities, and supported surfaces. |
| 3 | [Quickstart](/en/2026/03/28/ai-tools/official-docs/claude-quickstart/) | Install, configure, and complete your first task from scratch. |
| 4 | [Set Up Claude Code](/en/2026/03/27/ai-tools/official-docs/claude-setup/) | Configuration files, model selection, MCP servers, and core setup options. |
| 5 | [How Claude Code Works](/en/2026/03/25/ai-tools/official-docs/how-claude-code-works/) | Under-the-hood mechanics of the Claude Code agent loop. |
| 6 | [Best Practices for Claude Code](/en/2026/03/24/ai-tools/official-docs/best-practices/) | Official recommendations and high-leverage tips. |
| 7 | [Common Workflows](/en/2026/03/25/ai-tools/official-docs/common-workflows/) | Everyday usage patterns and concrete workflow examples. |
| 8 | [How Claude Remembers Your Project](/en/2026/03/22/ai-tools/official-docs/memory/) | Project memory, `CLAUDE.md`, and context management. |
| 9 | [Extend Claude with Skills](/en/2026/03/21/ai-tools/official-docs/skills/) | Authoring and loading Skills to extend Claude's capabilities. |
| 10 | [Hooks Reference](/en/2026/03/27/ai-tools/official-docs/hooks/) | Hook configuration and security guardrails. |
| 11 | [Create Custom Subagents](/en/2026/03/19/ai-tools/official-docs/sub-agents/) | Designing and running custom subagents. |
| 12 | [Connect Claude Code to Tools via MCP](/en/2026/03/18/ai-tools/official-docs/mcp/) | Configuring MCP servers and external tool integrations. |
| 13 | [Claude Code Settings](/en/2026/03/17/ai-tools/official-docs/settings/) | Complete reference of configuration options. |
| 14 | [Desktop Quickstart](/en/2026/03/15/ai-tools/official-docs/desktop-quickstart/) | Installing and getting started with the Desktop app. |
| 15 | [Use Claude Code in VS Code](/en/2026/03/14/ai-tools/official-docs/vs-code/) | Integrating Claude Code into VS Code. |
| 16 | [Use Claude Code in Chrome (Beta)](/en/2026/03/25/ai-tools/official-docs/browser-control/) | Guide to the Chrome browser extension. |
| 17 | [JetBrains IDEs](/en/2026/03/12/ai-tools/official-docs/jetbrains/) | Integration across the JetBrains IDE suite. |
| 18 | [Claude Code on the Web](/en/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/) | Using Claude Code directly in the browser. |
| 19 | [Continue Local Sessions from Any Device with Remote Control](/en/2026/03/10/ai-tools/official-docs/remote-control/) | Setting up Remote Control for local sessions. |
| 20 | [Claude Code GitHub Actions](/en/2026/03/09/ai-tools/official-docs/github-actions/) | Automating workflows with GitHub Actions. |
| 21 | [Claude Code GitLab CI/CD](/en/2026/03/08/ai-tools/official-docs/gitlab-ci-cd/) | Integrating Claude Code into GitLab CI/CD pipelines. |
| 22 | [Claude Code in Slack](/en/2026/03/07/ai-tools/official-docs/slack/) | Triggering and using Claude Code from Slack. |
| 23 | [Enterprise Deployment Overview](/en/2026/03/06/ai-tools/official-docs/third-party-integrations/) | Enterprise deployment options. |
| 24 | [Troubleshooting](/en/2026/03/05/ai-tools/official-docs/troubleshooting/) | Common issues and how to resolve them. |
| 25 | [CLI Reference](/en/2026/03/04/ai-tools/official-docs/cli-reference/) | Complete command-line flags and options reference. |
| 26 | [Extend Claude Code](/en/2026/03/03/ai-tools/official-docs/features-overview/) | High-level map of extension mechanisms. |
| 27 | [Legal and Compliance](/en/2026/03/02/ai-tools/official-docs/legal-and-compliance/) | Legal terms and compliance details. |
| 28 | [Scheduled Tasks: Run Prompts on a Schedule](/en/2026/03/27/ai-tools/official-docs/scheduled-tasks/) | Recurring `/loop` runs, one-off reminders, and cron scheduling. |

---

## Further Reading

Once you've finished this series, continue with:

👉 [Claude Code in Practice](/en/2026/04/07/ai-tools/claude-code-advanced-series-index/) — Real-world projects, common pitfalls, and daily habits. Built for developers already using Claude Code who want to level up their workflow.

👉 [Google Antigravity (AGY) vs Claude Code: Selection & Dual-Tool Coexistence Guide](/en/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) — Also evaluating Google Antigravity (AGY)? Compare both across 8 engineering dimensions and see how to run them side by side in one repo without config drift.

---

*Last updated: 2026-04-07*
