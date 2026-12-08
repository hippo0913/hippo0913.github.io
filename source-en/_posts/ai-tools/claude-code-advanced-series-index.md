---
title: "Claude Code in Practice · Series Index"
date: 2026-04-07 10:00:00
updated: 2026-12-08 14:00:00
tags:
  - Claude Code
  - Engineering
categories:
  - AI Tools
series: claude-code-advanced
series_index: 0
sticky: 20
description: "Real-world projects, common pitfalls, and daily workflows for developers who already use Claude Code and want to get more out of it."
cover: /img/covers/claude-practice.webp
---

> You've read the official docs—now what? This series covers real-world lessons, common pitfalls, and daily habits from production use.

---

## Prerequisites

This series assumes you have already:

- Read the core articles in the [Claude Code Complete Guide](/en/2026/03/12/ai-tools/claude-code-series-index/) series
- Used Claude Code hands-on for at least a week
- Learned the basics of `CLAUDE.md`, Skills, and Hooks

<!-- more -->

---

## Table of Contents

### Pitfalls & Lessons Learned

| # | Article | Summary |
|---|------|------|
| 1 | [Claude Code Meltdowns: Moments That Drove Me Crazy](/en/2026/04/07/ai-tools/claude-code-pitfalls-common-mistakes/) | Six real-world failure modes, each with a root-cause breakdown and concrete safeguards. |
| 2 | [When Context Overflows: A Survival Guide for Long Claude Code Tasks](/en/2026/04/07/ai-tools/claude-code-pitfalls-context-management/) | Early warning signs of context exhaustion and three strategies to recover cleanly. |
| 3 | [7 Anti-Patterns That Ruin Your `CLAUDE.md`](/en/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) | Common `CLAUDE.md` mistakes that quietly slow Claude Code down—and how to fix them. |

### Daily Habits & Mindset

| # | Article | Summary |
|---|------|------|
| 4 | [How to Direct Claude Code: Practical Prompting Techniques](/en/2026/04/07/ai-tools/claude-code-mindset-prompting/) | Four core principles plus before-and-after comparisons across six real scenarios. |
| 5 | [When to Trust Claude Code—and When to Take the Wheel](/en/2026/04/07/ai-tools/claude-code-mindset-trust/) | A traffic-light trust framework to calibrate how much autonomy each task deserves. |
| 6 | [My Daily Claude Code SOP: A Repeatable Standard Workflow](/en/2026/04/07/ai-tools/claude-code-mindset-daily-sop/) | A step-by-step routine from task kickoff to final commit that you can adopt directly. |

### Real-World Projects

| # | Article | Summary |
|---|------|------|
| 7 | [Building a Go Backend from Scratch with Claude Code](/en/2026/04/07/ai-tools/claude-code-real-project-go-backend/) | An end-to-end walkthrough from writing `CLAUDE.md` to shipping working API endpoints. |
| 8 | [My Complete Blogging Workflow with Claude Code](/en/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/) | 30+ posts, Skills, Hooks, and automated deploys—how I run this entire blog. |
| 9 | [Building Your Own Claude Code Status Line](/en/2026/04/17/ai-tools/claude-code-custom-statusline/) | A custom status line script showing live Git status, context usage, token throughput, and more—with a full code walkthrough. |
| 10 | [Guarding Your Claude Code Workflow with Hooks](/en/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) | Four production Hooks in action: agent interception, auto-formatting, screenshot verification, and build checks. |

### Architecture & Concepts

| # | Article | Summary |
|---|------|------|
| 11 | [Understanding RAG: How Retrieval-Augmented Generation Gives AI External Memory](/en/2026/04/07/ai-tools/what-is-rag/) | Breaks down RAG fundamentals and Contextual Retrieval, and compares why Claude Code favors `grep`/`glob` plus context engineering over traditional vector RAG. |

### Quick-Reference FAQ & Cross-Tool Architecture

| Topic | Article | Summary |
|---|------|------|
| FAQ | [Claude Code Troubleshooting FAQ: Auth, MCP, Hooks & Context Cheatsheet](/en/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/) | Covers the 6 highest-frequency errors in a "Symptom → One-Line Answer → Command" format for 30-second triage. |
| Cross-Tool | [One Spec Driving Two Agents: Cross-Tool SSOT Architecture for AGENTS.md, Skills & MCP](/en/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) | A Single Source of Truth (SSOT) architecture driving both Claude Code and Antigravity from one set of rules, Skills, dual-protocol Hooks, and MCP configs. |
| Selection | [Google Antigravity (AGY) vs Claude Code: Practical Selection & Dual-Tool Coexistence Guide](/en/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) | An 8-dimension engineering comparison, decision tree, and 3 high-leverage dual-tool workflows. |

---

*Last updated: 2026-12-08*
