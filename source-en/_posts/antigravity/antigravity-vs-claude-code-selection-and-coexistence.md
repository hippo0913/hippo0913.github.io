---
title: "Google Antigravity (AGY) vs Claude Code: Practical Selection & Dual-Tool Coexistence Guide"
date: 2026-12-08 12:15:00
updated: 2026-12-08 12:15:00
tags:
  - Antigravity
  - Claude Code
  - Engineering
  - Workflow
categories:
  - Antigravity
description: "A hands-on engineering comparison of Google Antigravity (AGY) and Claude Code across 8 core dimensions—surfaces, Rules/Skills budgets, Hooks interception and parameter rewriting, multi-agent orchestration, and OS sandboxes—with a selection decision tree and a zero-conflict single-repo coexistence architecture."
cover: /img/antigravity/agy-vs-claude-code-cover.webp
---

This blog now carries two full-scale field-guide series of similar depth: 43 posts on **Claude Code** (complete guide + production pitfalls) and 21 posts on **Google Antigravity (AGY)** (official module breakdowns + local engineering). Because I have run both tools as daily drivers on real repositories for months, the question readers ask most often has shifted from "how do I install it?" to something far more practical:

> **Should I pick Google Antigravity or Claude Code? If I already have one dialed in, is it worth switching—or should I just run both?**

This post skips vendor marketing decks and "X destroys Y" tribalism. Grounded in daily coding, repo maintenance, and long-running automation, it breaks down three concrete decisions:

1. **An 8-dimension engineering comparison** (exposing the architectural trade-offs hidden behind feature checklists);
2. **A selection decision tree** (when AGY wins, when Claude Code is steadier, and when running both delivers the highest return);
3. **A zero-conflict single-repo coexistence architecture** (collapsing `AGENTS.md` + `CLAUDE.md`, Skills, MCP, and Hooks into a single source of truth so two configs never drift apart).

<!-- more -->

---

## 1. An 8-Dimension Engineering Comparison

On paper, both tools look remarkably similar: terminal CLIs, MCP support, Rules/Skills/Hooks, and multi-agent execution. Put them through weeks of multi-repo work, CI automation, and long-context sessions, however, and their underlying design philosophies diverge sharply:

| Dimension | Google Antigravity (AGY) | Claude Code | Real-World Feel |
| :--- | :--- | :--- | :--- |
| **Surfaces & Entry Points** | Four unified surfaces: `agy` CLI + Antigravity 2.0 desktop app + standalone IDE + Python SDK, all sharing one config | Centered on `claude` CLI, paired with VS Code / JetBrains extensions, Desktop, Web, and Remote Control | AGY feels tighter when supervising parallel desktop sessions or working inside its built-in IDE; Claude Code shines in pure-terminal speed and broad editor ecosystem reach |
| **Rule Discovery & Context Budget** | Supports `AGENTS.md` / `GEMINI.md` and `.agents/rules/`, with a **24 KB** per-file cap and an explicit **20,000-token budget & degradation policy** | Centered on `CLAUDE.md` (global/project/subdirectory) + `.claude/rules/`, supporting `@path` imports and auto-memory | AGY enforces hard guardrails against bloated rule files blowing up context; Claude Code gives you more freedom, though oversized rules quickly dilute model attention |
| **Skills & Command Loading** | `SKILL.md` enforces full YAML frontmatter (entries missing `name` are dropped), with native progressive disclosure | Supports `.claude/skills/` and `.claude/commands/`, accepts frontmatter-free files, and has a huge community skill ecosystem | Claude Code is more forgiving out of the gate; AGY's stricter validation pushes teams to write cleaner trigger descriptions |
| **Hooks Interception & Rewriting** | `hooks.json` covers `PreToolUse` / `PostToolUse` / `Stop` and more, with in-place **`overwrite` tool-argument rewriting** and `continuationActive` infinite-loop protection | Command hooks in `settings.json` use exit codes and JSON output for blocking, context injection, and post-turn checks | AGY's in-place parameter rewriting (such as injecting safety flags automatically) is clean and practical; Claude Code's hook contract is concise with the widest set of community templates |
| **Multi-Agent Orchestration** | Three-tier ladder: `Subagents` (lightweight delegation) + `/swarm` (shared-board multi-role collaboration) + `run_workflow` (Python orchestration scripts), with `inherit`/`branch`/`share` workspace isolation | Built-in `Agent` / custom `.claude/agents/` subagents with `isolation: "worktree"` and background execution | Both excel at standard parallel task splitting; for **code-driven orchestration** (fan-out, fan-in, multi-stage pipelines), AGY's `run_workflow` and `/swarm` hold a clear edge |
| **Scheduling & Background Automation** | Built-in `/schedule` (one-shot timers + Cron), persistent `sidecar.json` background daemons, and headless `agy -p` | Built-in `/loop`, Scheduled Tasks, headless `claude -p`, plus official GitHub Actions / GitLab CI templates | AGY excels at attaching async waits and Sidecars mid-session; Claude Code's official CI/CD templates drop straight into pipelines with minimal setup |
| **Security Sandbox & Permissions** | `Deny > Ask > Allow` policy tree + native OS terminal sandbox (blocks network and out-of-workspace writes by default, with per-command `BypassSandbox` elevation) | Granular allow/deny permission rules + multi-mode approvals (Default / Plan / AcceptEdits / Bypass) + sandbox mode | AGY's "auto-run sandboxed by default, elevate only single commands" cuts confirmation fatigue during unattended runs; Claude Code's permission granularity reads very cleanly in team audits |
| **Extensibility & Programmatic SDK** | Official `google-antigravity` async Python SDK streaming `thoughts` and strongly typed `tool_calls` for assertions | Claude Agent SDK + `claude -p --output-format stream-json` | When embedding an agent into internal evals or orchestration services, AGY's strongly typed `tool_calls` stream saves a lot of glue code |

{% note info %}
**Do not conflate migration with selection**: If you have already decided on a one-way move from Claude Code or Cursor to AGY, the exact file mapping table, tool-name translation pitfalls, and reversible 4-step `migrate-agent-settings` flow are documented in full in [Google Antigravity Python SDK & Complete Claude Code Migration Guide](/en/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/). This guide focuses on how to choose—and how to run both side by side.
{% endnote %}

---

## 2. Selection Decision Tree: Which Tool Fits Which Job?

Instead of debating which tool has a higher aggregate score, slice the decision by the heaviest workflow on your plate this week:

{% mermaid %}
flowchart TD
    START["Identify your primary workload"] --> Q1{"Need multi-session concurrency /<br/>Python workflow orchestration / long sandboxed runs?"}
    Q1 -->|"Yes"| AGY["Primary: Google Antigravity (AGY)<br/>Use /swarm · run_workflow · 2.0 Desktop"]
    Q1 -->|"No"| Q2{"Need deep single-repo refactoring /<br/>snappy CLI loops / turnkey GitHub Actions CI?"}
    Q2 -->|"Yes"| CC["Primary: Claude Code<br/>Use CLAUDE.md · Worktree Subagents · CI Templates"]
    Q2 -->|"No"| Q3{"Mixed team preferences, or need<br/>cross-model review / quota redundancy?"}
    Q3 -->|"Yes"| DUAL["Single-repo dual-tool coexistence<br/>Shared core spec + thin adapters + cross-review"]
    Q3 -->|"No"| TRIAL["Run 3 days of real tasks per tool in one repo<br/>Decide by first-pass accuracy & prompt interruptions"]
{% endmermaid %}

### 1. Four Scenarios Where Google Antigravity (AGY) Should Lead

- **Long, unattended end-to-end loops**: Building locally after edits, pushing to remote, setting `/schedule` to track GitHub Actions, and verifying the live site with Chrome DevTools once deployed. AGY's default OS terminal sandbox auto-approves 90% of read-only and local build commands without prompts, so you do not have to babysit confirmation dialogs.
- **Heavy multi-agent and pipeline orchestration**: Translating a long post into 6 languages in parallel with a unified quality gate, or using `run_workflow` to fan out audits across dozens of modules and aggregate the report.
- **Monitoring multiple projects across surfaces**: Antigravity 2.0 Desktop + Remote Control + standalone IDE all share `~/.gemini/config/`, making it effortless to switch from a terminal session to a desktop overview of parallel runs.
- **Embedding agents into Python evaluation suites**: Asserting `tool_calls` boundaries directly via the `google-antigravity` SDK is far more reliable than scraping CLI `stdout`.

### 2. Four Scenarios Where Claude Code Should Lead

- **Deep reasoning and large refactors in legacy codebases**: Tracing tangled business logic across dozens of files, hunting subtle concurrency bugs, or executing sweeping architectural rewrites—Claude models remain top-tier for edge-case discipline and careful code changes.
- **Pure-terminal minimalism with an established ecosystem**: If your team already runs battle-tested `CLAUDE.md` rules, community Skills, and official `claude-code-action` workflows (automated GitHub PR review and fixes), there is zero reason to tear down working pipelines.
- **Tight, interactive iteration cadence**: If you prefer short terminal loops—frequently stepping into Plan Mode to align on design before executing—Claude Code's pacing feels razor-sharp.
- **Turnkey CI/CD integrations**: First-party GitHub Actions, GitLab CI, and Slack docs minimize rollout friction for engineering orgs.

### 3. When Is Running Both Tools Together the Highest-ROI Choice?

Once your daily workflow leans heavily on AI coding, any single tool hits two ceilings: **rate/quota limits** and **single-model blind spots**. Using one tool as the primary builder and the other as an independent reviewer plus quota fallback routinely yields far higher returns than squeezing the last 5% out of tuning a single setup.

---

## 3. Zero-Conflict Single-Repo Coexistence (Single Source of Truth)

Most teams who abandon a dual-tool setup after two weeks hit the exact same snag: **the repository ends up carrying `AGENTS.md`, `CLAUDE.md`, `.agents/skills/`, `.claude/skills/`, and two separate Hook configs. Someone updates one side, forgets the other, and the rules quietly diverge.**

Preventing config drift comes down to one rule: **write business conventions and guardrail scripts once (Single Source of Truth), and keep tool-specific directories as thin adapters.**

{% mermaid %}
flowchart LR
    SSOT["Repo Single Source of Truth<br/>docs/ai-conventions.md<br/>scripts/guard-check.py"] --> AGY_ADAPT["AGY Adapter Layer<br/>AGENTS.md (pointer)<br/>.agents/hooks.json<br/>.agents/skills/"]
    SSOT --> CC_ADAPT["Claude Code Adapter Layer<br/>CLAUDE.md (@docs/ai-conventions.md)<br/>.claude/settings.json<br/>.claude/skills/"]
    AGY_ADAPT --> RUNTIME_A["agy CLI / 2.0 / IDE"]
    CC_ADAPT --> RUNTIME_C["claude CLI / VS Code / CI"]
{% endmermaid %}

### 1. Recommended Repository Layout

Structure the repository root so every shared convention and check lives in tool-agnostic paths:

```text
your-repo/
├── docs/
│   └── ai-conventions.md          # Single source of truth: architecture boundaries, test commands, commit rules, guardrails
├── scripts/
│   └── ai-guard.py                # Tool-agnostic validator (handles dual-protocol stdin JSON)
├── AGENTS.md                      # AGY entry point (keep to 2–4 KB, pointing to core conventions)
├── CLAUDE.md                      # Claude Code entry point (imports @docs/ai-conventions.md)
├── .agents/
│   ├── rules/                     # Path-globbed fine-grained rules for AGY
│   ├── skills/                    # Shared Skill source directory with strict YAML frontmatter
│   └── hooks.json                 # AGY lifecycle hooks invoking scripts/ai-guard.py
└── .claude/
    ├── skills -> ../.agents/skills  # Or CI-verified sync to avoid maintaining two SKILL.md copies
    └── settings.json              # Claude Code hooks & permissions, also invoking scripts/ai-guard.py
```

### 2. Thin Adapter Pattern for `AGENTS.md` and `CLAUDE.md`

**Never copy-paste 300 lines of guidelines into both files.** Put all shared engineering rules into `docs/ai-conventions.md`, and keep each entry file to 15–30 lines of runtime-specific instructions:

- **`CLAUDE.md` example** (leveraging Claude Code's native `@` file expansion):

```markdown
# Project Instructions (Claude Code)

@docs/ai-conventions.md

## Claude Code Specific
- Switch into Plan Mode to align on blast radius before editing core modules.
- Use `isolation: "worktree"` subagents for parallel research or isolated refactoring subtasks.
```

- **`AGENTS.md` example** (respecting AGY's 24 KB per-file cap and tight context budget):

```markdown
# Project Instructions (Antigravity)

All architecture constraints, test commands, and release guardrails live in `docs/ai-conventions.md`.
Read that file before making any code changes or running release tasks, and treat it as authoritative.

## Antigravity Specific
- Run builds and tests inside the default terminal sandbox; request elevation only for single commands needing network or auth.
- Prefer Subagents or `run_workflow` for multi-file fan-out audits or batch refactors.
```

{% note warning %}
**A common hidden pitfall**: Never hardcode one tool's internal tool names inside shared rules (for example, "you must call the `Bash` tool" or "you must call `run_command`"). Describe **engineering intent and verification commands** instead (e.g., "run `pytest tests/unit` before committing and verify exit code 0"), leaving tool dispatch to each runtime.
{% endnote %}

### 3. Sharing Skills and Preventing MCP Context Bloat

- **Maintain one copy of Skills using the stricter schema**: AGY requires every `SKILL.md` to include complete YAML frontmatter (with `name` matching the directory name and a non-empty `description`), and Claude Code is backward-compatible with that exact format. Author every `SKILL.md` to AGY's spec inside `.agents/skills/`, then expose it to `.claude/skills/` via symlink or a sync script so a single source serves both tools.
- **Load MCP servers on demand—never keep everything resident**: Both tools suffer when a dozen MCP servers dump hundreds of tool schemas into turn-one context. Keep only the 1–2 general-purpose MCP servers you use daily in global config, and place project-specific database, monitoring, or browser MCP servers in repo-level configs or behind a lazy-loading proxy (see [Lazy MCP Proxies and Chrome Session Tab Groups: On-Demand Browsers, Containers, and Automatic Tab Grouping](/en/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)).

### 4. Dual-Protocol Hooks: One Script Guarding Both Tools

Both AGY and Claude Code pass Hook payloads as JSON over `stdin`, with slight differences in field and tool naming (e.g., `run_command` vs `Bash`). A 10-line adapter at the top of `scripts/ai-guard.py` lets a single policy script enforce guardrails across both runtimes:

```python
import json
import sys

def normalize_hook_event(raw: dict) -> tuple[str, str]:
    """Extract a unified (action_kind, command_or_path) tuple for both AGY and Claude Code."""
    tool = raw.get("tool_name") or raw.get("tool") or ""
    tool_input = raw.get("tool_input") or raw.get("input") or {}

    if tool in ("run_command", "Bash"):
        cmd = tool_input.get("CommandLine") or tool_input.get("command") or ""
        return "shell", cmd
    if tool in ("edit_file", "write_file", "Edit", "Write", "MultiEdit"):
        target = tool_input.get("Path") or tool_input.get("file_path") or ""
        return "file_write", target
    return "other", ""

if __name__ == "__main__":
    payload = json.load(sys.stdin)
    kind, value = normalize_hook_event(payload)
    # Shared blocking rules: e.g., forbid direct push --force or editing .env secrets
    if kind == "shell" and "git push" in value and "--force" in value:
        print("Blocked: force-push is forbidden by project policy.", file=sys.stderr)
        sys.exit(2)
```

This dual-protocol pattern pays off fast in production repositories. For a full walkthrough—including static AST/heredoc escape blocking and read-only database guardrails—see [Project-Level .agent/ Isolation, Dual-Protocol Hooks & Read-Only DB/Redis Plugins](/en/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/).

---

## 4. Three High-Leverage Daily Collaboration Patterns

Getting `1 + 1 > 2` does not come from randomly alternating between Tool A and Tool B. It comes from assigning each tool a distinct role along the same delivery pipeline:

### Pattern 1: Cross-Model Code Review (Eliminating Blind Spots)

When the same model writes code and immediately reviews it, momentum makes it skim right past its own edge-case bugs. A simple alternative works far better in practice:
- **Builder** (either AGY or Claude Code) implements the feature and unit tests on a dedicated branch;
- **Reviewer** (the other tool, running in read-only mode or with a review Skill) inspects `git diff master...HEAD` specifically for logic bugs, race conditions, rollback risks, and over-engineering;
- Review findings go straight back to the builder for targeted fixes.

This takes 2–3 minutes and consistently catches edge cases where every unit test passes yet production would break.

### Pattern 2: Long Delivery Pipelines on AGY, High-Density Core Refactors on Claude Code

- **Delegate the delivery chain to AGY**: Local build → batch rewrites or multilingual translation → commit & push → `/schedule` CI tracking → live Chrome DevTools verification. Default sandboxing plus multi-agent concurrency turns tedious, time-consuming steps into hands-off automation.
- **Delegate dense design work to Claude Code**: Ambiguous requirements trade-offs, incremental refactoring of tangled legacy modules, and core algorithm or data-structure redesigns.

### Pattern 3: Quota Staggering and Seamless Failover

Under heavy daily usage, any single platform will occasionally hit peak rate limits, capacity hiccups, or stale long-session context. Because your repository already follows the Section 3 **Single Source of Truth (`docs/ai-conventions.md` + shared Skills + dual-protocol Hooks)**, failover is trivial: check working-tree cleanliness with `git status`, open the other tool against the same plan document, and resume immediately without re-explaining project rules.

---

## 5. Summary & Further Reading

The short version:

- **Starting with one tool**: Choose **Google Antigravity (AGY)** if you prioritize **multi-surface integration, long sandboxed runs, multi-agent pipelines, and Python orchestration**. Choose **Claude Code** if you prioritize **pure-terminal deep refactoring, a mature community ecosystem, and turnkey CI templates**.
- **Heavy daily development**: Skip the either-or debate. Spend 20 minutes setting up **`docs/ai-conventions.md` as a single source of truth + thin adapters + dual-protocol Hooks**, and let both tools act as each other's reviewer and failover backup.

To dive deeper into either ecosystem, jump straight into the corresponding series on this site:

- **Google Antigravity Main Series (15 posts)**: [Google Antigravity (AGY) Field Guide · Series Index](/en/2026/11/28/antigravity/antigravity-series-index/)
- **AGY Engineering in Practice (6 posts)**: [Google Antigravity (AGY) Engineering in Practice · Series Index](/en/2026/11/28/antigravity/antigravity-advanced-series-index/)
- **AGY Quick FAQ**: [Google Antigravity (AGY) FAQ: agy install, /fork Chat, Browser Extensions & Troubleshooting](/en/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- **One-Way Migration from Claude Code**: [Google Antigravity Python SDK & Complete Claude Code Migration Guide](/en/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)
- **Claude Code Main Series (32 posts)**: [Claude Code Complete Guide · Series Index](/en/2026/03/12/ai-tools/claude-code-series-index/)
- **Claude Code Advanced Series (11 posts)**: [Claude Code in Practice · Series Index](/en/2026/04/07/ai-tools/claude-code-advanced-series-index/)
