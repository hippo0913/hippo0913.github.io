---
title: "Google Antigravity (AGY) Engineering in Practice · Series Index"
date: 2026-11-28 17:20:00
updated: 2026-12-09 13:30:00
tags:
  - Antigravity
  - Gemini
  - Engineering
categories:
  - Antigravity
series: antigravity-advanced
series_index: 0
sticky: 40
description: "A 6-part engineering series on hardening Google Antigravity (AGY) CLI for daily multi-repo, SSH, and parallel-session workflows: agyr launcher, lazy MCP proxies, Chrome tab isolation, desktop mutex locks, sub-second Stop quality gates, and cross-machine sync."
cover: /img/antigravity/adv-series-cover.webp
---

The sister series [Google Antigravity (AGY) Field Guide](/en/2026/11/28/antigravity/antigravity-series-index/) covers official features and fundamentals. Once you run `agy` CLI across multiple repositories, remote SSH devboxes, and split terminal panes for a few weeks, however, default settings quickly expose concrete engineering friction:

- Re-running OOB login over SSH every time you reconnect to a devbox;
- Accidentally resuming another repository's conversation when switching projects;
- Launching Chrome and Docker Jira containers unconditionally on every new session just because MCP servers are configured;
- Running 3–4 parallel terminal splits and losing track of which pane is blocked on `ask_question` waiting for your decision;
- Two concurrent sessions controlling Chrome at once, stealing window focus, switching each other's tabs, or colliding on desktop keyboard/mouse automation;
- Keeping team tool configs decoupled when teammates mix Cursor, Codex, Claude Code, and AGY in the same repo—while sharing a single security guardrail script.

This **`antigravity-advanced`** series skips the product manual and documents the exact scripts, architecture trade-offs, and debugging postmortems built to solve all six problems in production.

<!-- more -->

---

## Companion Open-Source Toolkit

If you prefer installing the scripts directly instead of copy-pasting from individual posts, the core utilities from Parts #1, #2, and #5 (`agyr` launcher, repo-scoped session picker, lazy-loading Chrome MCP guardrail proxy, desktop input lease mutex, and 6-color terminal status alerts) are packaged in **[`hippo0913/agy-multi-session-kit`](https://github.com/hippo0913/agy-multi-session-kit)** (MIT license, pure Python 3 stdlib + Zsh/Bash, zero external dependencies, with a dry-run symlink installer and automated tests):

```bash
git clone https://github.com/hippo0913/agy-multi-session-kit.git
cd agy-multi-session-kit
./install.sh --dry-run   # Preview all symlinks first; never overwrites existing configs
./install.sh
```

---

## Series Roadmap

Six focused engineering deep-dives, each backed by sanitized runnable scripts and real postmortems:

{% mermaid %}
flowchart LR
    P1["#1 Launcher & 5-Color Bar<br/>agyr / agy-pick"] --> P2["#2 Lazy MCP & Tab Groups<br/>stdio proxy / MV3"]
    P2 --> P3["#3 Isolation & Dual Hooks<br/>AST Hook / K3s MCP"]
    P3 --> P4["#4 Backup & Bootstrap<br/>sync.py / init.sh"]
    P4 --> P5["#5 Chrome Guard & Mutex<br/>targetId / flock / 🟠"]
    P5 --> P6["#6 Stop Gate & 3 Plugins<br/>Stop Hook / strip_keys"]
{% endmermaid %}

---

## Table of Contents (All 6 Parts Published)

| # | Article | Core Engineering Problems Solved | Status |
| :-: | :--- | :--- | :-: |
| 01 | [Upgrading the `agy` Launch Experience: `agyr`, Directory Session Isolation & 5-Color Terminal Alerts](/en/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/) | Reusing local Keyring over SSH, blocking cross-repo session leaks, auto-deriving native Projects, `systemd`-managed remote control, 5-color terminal titles & unfocused desktop notifications, `agy-powerline` status bar | ✅ Published |
| 02 | [Lazy-Loading MCP Proxy & Chrome Session Tab Groups](/en/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) | Eliminating eager Chrome & Jira Docker startup with a lazy Stdio MCP proxy; calling `GetConversation` + a custom MV3 extension to group Chrome tabs by conversation title | ✅ Published |
| 03 | [Project-Level `.agent/` Isolation, Dual-Protocol Hooks & Read-Only DB/Redis Plugins](/en/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) | Decoupling multi-tool configs, static AST/heredoc escape blocking, `--protocol agy` shared repo hooks, and credential-redacted K3s read-only PostgreSQL/Redis plugins | ✅ Published |
| 04 | [Backing Up, Cross-Platform Adapting & One-Click Bootstrapping Local AGY Environments](/en/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/) | Trimming 1.4 GB down to a 1.1 MB allowlist backup, `__HOME__`/`__NODE__` & `strip_keys` multi-host merging, secret-leak guardrails, macOS/Windows porting, pinned Chrome extension ID, and `init.sh` bootstrap | ✅ Published |
| 05 | [Preventing Multi-Session Chrome Collisions: Tab Ownership, Desktop Input Mutex & the 6th Status Color](/en/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) | Avoiding process-local `pageId` traps via CDP `targetId` + flock bidirectional proxy hard isolation; lexical desktop-input lease locks; 6th status color `🟠` with a 15s anti-flicker hold window | ✅ Published |
| 06 | [From Single-Machine Tweaks to Cross-Host Engineering: Sub-Second Stop Gates, 3-Plugin Split & Per-Host Toggles](/en/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) | `<1s` incremental `Stop` quality gate + `transcriptPath` to eliminate infinite loops and read-only false positives; 3 native plugins after probing MCP namespaces; persistent cloud disable via `strip_keys`; honest evaluation of `agy-usage` & read-only Sidecars | ✅ Published |

---

## Prerequisites

If you are brand new to `agy` CLI, start with the first two guides from the fundamentals series:

- [Getting Started with Google Antigravity (AGY): Four Entry Points, Directory Layout & Core Mechanics](/en/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)
- [`agy` CLI Daily Workflow & High-Frequency Commands](/en/2026/11/28/antigravity/02-agy-cli-daily-workflow/)

---

*Changelog: 2026-12-09 linked the companion open-source repository `hippo0913/agy-multi-session-kit`; 2026-12-01 added Part #6 (sub-second Stop gate, 3-plugin split, cross-host disable); 2026-11-30 added Part #5 (multi-session Chrome isolation, desktop mutex & orange UI state); 2026-11-28 published series index and Parts #1–#4.*
