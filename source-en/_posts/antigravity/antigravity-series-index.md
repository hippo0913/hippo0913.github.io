---
title: "Google Antigravity (AGY) Field Guide · Series Index"
date: 2026-11-28 16:00:00
updated: 2026-11-28 20:05:00
tags:
  - Antigravity
  - Gemini
  - Workflow
categories:
  - Antigravity
series: antigravity
series_index: 0
sticky: 30
description: "A 15-part flat field guide to Google Antigravity (AGY), aligned with the official docs and centered on agy CLI: models and context budgets, core slash commands, Rules/Skills/Hooks/MCP/Plugins customization, multi-agent workflows and Sidecars, desktop/IDE/browser integration, security sandboxes, and the Python SDK."
cover: /img/antigravity/series-cover.webp
---

This is a standalone **Google Antigravity (AGY)** series, completely separate from the Claude Code series on this blog.

My daily driver is `agy` CLI, paired with the Antigravity 2.0 desktop app, IDE, and Python SDK. The series uses a **flat 15-part structure** mapped directly to the five modules of the official docs at `antigravity.google/docs/`. Every article combines verified local outputs, working configuration snippets, and real-world pitfalls—complete with architecture diagrams, flowcharts, or terminal captures—so it serves as a practical reference you can jump straight into.

<!-- more -->

---

## Series Roadmap

The 15 articles are organized into five stages: first covering onboarding, CLI workflows, model/context mechanics, and built-in workflow commands; next breaking down all five customization pillars; then expanding into multi-agent automation, multi-surface clients, and browser integration; and finally closing with permissions, sandboxing, and the Python SDK:

{% mermaid %}
flowchart TD
    S0["#0 Series Index (You Are Here)"] --> S1["#1 Getting Started with AGY: Four Entry Points & Layout"]
    S1 --> S2["#2 agy CLI Daily Workflow & High-Frequency Commands"]
    S2 --> S3["#3 Model Selection, Thinking Levels & Context Management"]
    S3 --> S4["#4 Core Workflow Commands: /plan /learn /goal /grill-me /boost"]

    subgraph CUSTOM["Customization & Extension System"]
        S5["#5 Rules: AGENTS.md / GEMINI.md & Budgets"]
        S6["#6 Skills: SKILL.md Progressive Disclosure"]
        S7["#7 Hooks: hooks.json Interception & Overwrite"]
        S8["#8 MCP & MCP Apps"]
        S9["#9 Plugins & Team Config Sharing"]
    end

    S4 --> S5
    S5 --> S6
    S6 --> S7
    S7 --> S8
    S8 --> S9

    subgraph AUTO["Multi-Agent & Background Automation"]
        S10["#10 Subagents / Swarm / Python Workflows"]
        S11["#11 Sidecars & /schedule Timers"]
    end

    subgraph SURFACE["Multi-Surface & Browser"]
        S12["#12 Antigravity 2.0 & Remote Control"]
        S13["#13 IDE, Editor Extensions & Browser Automation"]
    end

    S9 --> S10
    S10 --> S11
    S1 --> S12
    S12 --> S13

    S11 --> S14["#14 Permissions Engine, Terminal Sandbox & Enterprise Policy"]
    S13 --> S14
    S14 --> S15["#15 Python SDK & Complete Claude Code Migration Map"]
{% endmermaid %}

---

## Table of Contents

### Part I: Getting Started & Core Mechanics

| # | Article | Official Docs Module & Key Topics | Status |
| :-: | :--- | :--- | :-: |
| 01 | [Getting Started with Google Antigravity (AGY): Four Entry Points, Directory Layout & Core Mechanics](/en/2026/11/28/antigravity/01-antigravity-overview-and-architecture/) | `overview` / `getting-started`: Choosing among the four surfaces, `/plan` workflow, directory layout, sandbox detection, and Claude Code comparison | ✅ Published |
| 02 | [`agy` CLI Daily Workflow & High-Frequency Commands](/en/2026/11/28/antigravity/02-agy-cli-daily-workflow/) | `cli/reference` / `cli/best-practices`: Authentication and `settings.json`, `@`/`!`, modes and presets, headless `-p` mode, and JSON Schema | ✅ Published |
| 03 | [Model Selection, Thinking Levels & Context Token Management](/en/2026/11/28/antigravity/03-models-thinking-and-context-budget/) | `models` / `learn/context-and-tokens`: `agy models`, thinking depth tiers, Orchestrator multi-model routing, `/context` and `/compact`, and MCP lazy loading | ✅ Published |
| 04 | [Core Workflow Commands: `/plan`, `/learn`, `/goal`, `/grill-me` & `/boost`](/en/2026/11/28/antigravity/04-core-workflow-slash-commands/) | `commands/*` / `commands/learn`: Trigger boundaries for high-value slash commands, capturing rules and Skills via `/learn`, long-running goals, and deep reviews | ✅ Published |

### Part II: Customization & Extension System

| # | Article | Official Docs Module & Key Topics | Status |
| :-: | :--- | :--- | :-: |
| 05 | [Rules: `AGENTS.md` / `GEMINI.md` Hierarchical Discovery & Context Budgets](/en/2026/11/28/antigravity/05-rules-agents-md-and-budget/) | `rules`: Upward traversal to the Git root, `.agents/rules/`, 24 KB per-file cap, 20,000-token budget and fallback behavior, and authoring pitfalls | ✅ Published |
| 06 | [Skills: `SKILL.md` Progressive Disclosure & Custom Runbooks](/en/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) | `skills`: Progressive disclosure mechanics, `SKILL.md` + `scripts/` + `references/` layout conventions, and building a project Skill from scratch | ✅ Published |
| 07 | [Hooks: Lifecycle Interception & Argument Rewriting with `hooks.json`](/en/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/) | `hooks`: Lifecycle events, `PreToolUse` blocking and `overwrite` rewriting, `Stop` hooks, and preventing infinite loops with `continuationActive` | ✅ Published |
| 08 | [MCP & MCP Apps: External Tool Integration & `ui://` Embedded Interfaces](/en/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) | `mcp` + MCP Apps: Stdio / Streamable HTTP, `mcp_config.json` setup, tool lazy loading, and interactive `ui://` embedded views | ✅ Published |
| 09 | [Plugins & Team Sharing: `plugin.json`, Marketplaces & Config Inheritance](/en/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/) | `plugins` + `json_configs`: `plugin.json` manifests, `agy plugin install`, `skills.json`/`plugins.json` inheritance and filtering, and external imports | ✅ Published |

### Part III: Multi-Agent & Background Automation

| # | Article | Official Docs Module & Key Topics | Status |
| :-: | :--- | :--- | :-: |
| 10 | [Multi-Agent Orchestration: Subagents, `/swarm` & Python Workflows](/en/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/) | `subagents` / `/swarm` / `run_workflow`: Choosing among the three orchestration patterns, `inherit`/`branch`/`share` workspace isolation, and fan-out workflow scripts | ✅ Published |
| 11 | [Sidecars & Scheduled Tasks: `/schedule`, `/automation` & `sidecar.json`](/en/2026/11/28/antigravity/11-sidecars-schedule-and-automations/) | `sidecars` / `/schedule` / `/automation`: Cron schedules and one-shot timers, persistent background service definitions, and lifecycle management | ✅ Published |

### Part IV: Multi-Surface Clients & Browser Integration

| # | Article | Official Docs Module & Key Topics | Status |
| :-: | :--- | :--- | :-: |
| 12 | [Antigravity 2.0 Desktop App & Remote Control](/en/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) | Antigravity App + Remote Control: Sidebar and auxiliary panels, parallel session management, and taking over local sessions from mobile or web browsers | ✅ Published |
| 13 | [Antigravity IDE, Editor Extensions & Browser Automation](/en/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) | `ide/*` / `ide/extensions` / `ide/browser`: Tab/Inline/Agent tri-modal editing, VS Code/JetBrains/Zed/Xcode extensions, built-in browser, and Chrome DevTools MCP | ✅ Published |

### Part V: Security Isolation & SDK Development

| # | Article | Official Docs Module & Key Topics | Status |
| :-: | :--- | :--- | :-: |
| 14 | [Permissions Engine, OS Terminal Sandbox & Enterprise Policy Governance](/en/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/) | `permissions` / `sandbox` + Enterprise: `Deny > Ask > Allow` rule hierarchy, Linux/macOS/Windows sandboxing, Gemini Enterprise, and `admin_settings.json` | ✅ Published |
| 15 | [Python SDK Development & Complete Claude Code Migration Guide](/en/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) | Antigravity SDK + `getting-started` migration: Async streaming of `thoughts`/`tool_calls` with `google-antigravity`, and a frictionless Claude Code migration checklist | ✅ Published |

---

## Recommended Reading Paths

- **Just installed `agy`**: Start with `#1` → `#2` → `#3` → `#4` to get comfortable with daily interactions, token efficiency, and core commands.
- **Rolling out to a team repository**: Focus on `#5` (Rules), `#6` (Skills), `#7` (Hooks), `#9` (Plugins sharing), and `#14` (Permissions & Sandbox).
- **Frontend / full-stack automation**: Read `#8` (MCP Apps), `#10` (Multi-Agent), and `#13` (Browser Automation).
- **Migrating from Claude Code**: Check the concept comparison table in `#1`, then focus on `#5`, `#7`, `#9`, and the migration checklist in `#15`.

---

## Sister Series · Engineering in Practice

If you want to skip the fundamentals and jump straight into real scripts and postmortems covering `agy` CLI multi-repo isolation, SSH workflows, lazy-loading proxies for heavy MCP servers, Chrome session tab groups, and cross-machine backups, continue with the completed sister series:

- 👉 [Google Antigravity (AGY) Engineering in Practice · Series Index](/en/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 👉 [Google Antigravity (AGY) Practical FAQ: Install, /fork Chat, Browser Extensions & Troubleshooting](/en/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 👉 [Google Antigravity (AGY) vs Claude Code: Selection & Dual-Tool Coexistence Guide](/en/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)

👉 Part 1: [Getting Started with Google Antigravity (AGY): Four Entry Points, Directory Layout & Core Mechanics](/en/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)

---

*Changelog: 2026-11-28 launched the series index along with #1 and #2; expanded to a flat 15-part roadmap aligned with the official Antigravity docs—now complete (#1–#15 all published).*
