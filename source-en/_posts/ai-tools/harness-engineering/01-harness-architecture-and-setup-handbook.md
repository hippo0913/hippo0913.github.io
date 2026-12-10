---
title: "Agent Harness Setup: Rules, Sandboxes, and Hooks"
date: 2026-12-10 09:10:00
updated: 2026-12-10 16:20:00
tags:
  - Engineering
  - Context & Rules
  - Hooks
  - MCP
categories:
  - AI Tools
series: harness-engineering
series_index: 1
description: "Build minimal Agent Harness guardrails in any Git repo: lean AGENTS.md, JSON task lists, OS sandboxes, least-privilege MCP, and working Hooks."
cover: /img/harness-engineering/01-setup-cover.webp
---

Dropping a 500-line prompt into your repository root will not stop a Coding Agent from running destructive commands or breaking module boundaries. Even more common: the agent declares "fixed" before finishing tests. Prose reminders alone fade fast.

This handbook walks through a minimal guardrail loop you can install in an existing Git repository in roughly 30 minutes. It covers four pieces: a lean rule index, an on-disk JSON task list, OS sandboxing plus MCP permission boundaries, and Hooks scripts that block bad actions and feed errors straight back to the model.

**Prerequisites**: Git 2.30+, Python 3.10+, `jq`, and Claude Code or OpenAI Codex CLI. For OS sandboxing, Linux / WSL2 requires `bubblewrap` (`bwrap`) and `socat`; macOS uses built-in `sandbox-exec`.

<!-- more -->

---

## 1. Repository Layout: Which Files Go Where

In Martin Fowler's blog, Birgitta Böckeler divides harness controls into **Guides (direction before action)** and **Sensors (checks after action)**. Inside a Git repo, split these into four layers while keeping the root directory tidy:

| Layer | Responsibility | Key Files | Industry Reference |
| :--- | :--- | :--- | :--- |
| Rule Navigation | Point the agent to docs before acting | `AGENTS.md`, `ARCHITECTURE.md` | OpenAI ~100-line index; HumanLayer `< 60` lines at root |
| State & Tasks | Track cross-session progress; protect criteria | `docs/`, `feature_list.json`, `claude-progress.txt`, `init.sh` | Anthropic long-running handoff trio |
| Execution & Isolation | Bound filesystem, network, and tool access | `.claude/settings.json` (sandbox), `config.toml`, Git Worktree, `.mcp.json` | Claude Code `bwrap`/`Seatbelt`; Codex sandbox + approval split |
| Automated Checks | Block risky commands early; gate completion | `.claude/hooks/`, custom linters, CI | Claude `PreToolUse`/`Stop` `exit 2`; OpenAI 6-layer linter |

Here is the target layout:

```text
repo-root/
├── AGENTS.md                        # Single entry index (< 100 lines)
├── CLAUDE.md                        # Optional thin wrapper: just @AGENTS.md
├── ARCHITECTURE.md                  # Layering and module boundary rules
├── init.sh                          # Environment bootstrap & baseline smoke test
├── feature_list.json                # Structured features and acceptance steps
├── claude-progress.txt              # Cross-session handoff log
├── docs/
│   ├── design-docs/                 # Module design specs (read on demand)
│   └── exec-plans/                  # Phase plans and decision records
├── .mcp.json                        # Project-scoped MCP server declarations
└── .claude/
    ├── settings.json                # Sandbox, permissions, and Hooks registration
    └── hooks/
        ├── pre_bash_guard.py        # Pre-execution guard for risky commands & contract tampering
        └── stop_quality_gate.py     # Pre-completion fast schema & typecheck gate
```

Next, let's build this minimal closed loop from top to bottom in four steps.

---

## 2. Step 1: Write `AGENTS.md` as an Index, Not an Encyclopedia

The most frequent mistake when writing repo rules is dumping coding style, product lore, and deployment runbooks into one root file. HumanLayer's testing notes that frontier models reliably follow only about **150–200** discrete instructions—and Claude Code's own system prompt already consumes roughly **50** of them. Once the root file balloons to hundreds of lines, attention spreads thin and hard constraints get skipped.

When OpenAI used Codex for 5 months to ship ~1M lines of code and 1,500 PRs, they kept root `AGENTS.md` under **100 lines** (HumanLayer recommends `< 60` lines). Treat the root file as a table of contents; put detailed specs in `ARCHITECTURE.md`, `docs/design-docs/`, and `docs/exec-plans/` to be read on demand.

Here is a ~35-line minimal template ready to adapt for your repo:

```markdown
# AGENTS.md

Read this index before starting work, then load only the sub-docs needed for your task.

## 1. Core Commands
- Baseline smoke check: `bash ./init.sh`
- Fast check: `npm run typecheck && npm run lint`
- Targeted unit tests: `npm test -- <path>`

## 2. Document Index (Read on Demand)
- Architecture layers & dependency direction: `ARCHITECTURE.md`
- Module design specs: `docs/design-docs/`
- Active phase plans: `docs/exec-plans/`
- Feature acceptance list: `feature_list.json`
- Latest handoff log: `claude-progress.txt`

## 3. Hard Boundaries (Enforced by Hooks & Linters)
- Claim only 1 `passes: false` item from `feature_list.json` per session.
- Never alter existing fields in `feature_list.json` or weaken test assertions; set `passes` to `true` only after full verification.
- Never violate layer import boundaries; if the linter flags a dependency error, move the code as instructed.
- Before finishing, pass the baseline smoke check, create an atomic Git commit, and update the handoff log.

## 4. Startup Sequence
1. Run `git status` and read `claude-progress.txt`.
2. Run `bash ./init.sh` to verify a healthy baseline.
3. Implement and verify a single feature before wrapping up.
```

Keep two things out of `AGENTS.md`: formatting rules like indentation, quotes, and import sorting (leave those to `ruff`, `eslint`, or `prettier`—prose wastes tokens and fails to enforce them), and stale one-off debugging logs that mislead future sessions. For deeper rule pruning and multi-tool reuse, see [7 Anti-Patterns That Ruin Your CLAUDE.md](/en/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) and [One Spec Driving Two Agents](/en/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/).

---

## 3. Step 2: Persist State on Disk (`init.sh`, JSON, and Handoff Log)

Every context window eventually fills up, and a fresh session remembers nothing from the previous turn. In Anthropic's November 2025 long-running agent setup, they separated initialization (Initializer) from feature execution (Coding) using three on-disk files to carry state across sessions.

### Why Use JSON Instead of Markdown for the Task List

With a Markdown `TODO.md` checklist (`- [ ]`), long-running models sometimes rewrite acceptance criteria or quietly delete hard sub-items to finish early. Anthropic observed that switching to a structured `feature_list.json` sharply reduced accidental edits or deletions—and more importantly, outer Hook scripts can validate schema integrity directly with `jq`.

Create `feature_list.json` in the repo root:

```json
[
  {
    "id": "AUTH-001",
    "category": "functional",
    "description": "User receives a valid session cookie after logging in with valid email and password",
    "steps": [
      "Start local server and open /login",
      "Enter test credentials and submit the form",
      "Verify HTTP 200 response with an HttpOnly Set-Cookie header",
      "Reload /dashboard and confirm the authenticated session persists"
    ],
    "passes": false
  },
  {
    "id": "AUTH-002",
    "category": "security",
    "description": "Trigger temporary rate limiting with HTTP 429 after 5 consecutive wrong passwords",
    "steps": [
      "Send 5 consecutive POST /api/login requests with an invalid password",
      "Verify the 6th request returns 429 with a Retry-After header"
    ],
    "passes": false
  }
]
```

One rule governs this file: initialize every item with `"passes": false`, and flip it to `true` only after every entry in `steps` passes.

### Verify the Baseline with `init.sh` and Resume via the Log

Starting a new session on an already broken branch guarantees wasted work. Write an idempotent, fail-fast `init.sh` that bundles dependency checks, typechecking, and pending-feature counts into one command:

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "[init] 1/3 Checking workspace and required dependencies..."
command -v jq >/dev/null || { echo "Missing jq; please install it first"; exit 1; }
jq -e 'type == "array" and length > 0' feature_list.json >/dev/null

echo "[init] 2/3 Running typecheck and static checks..."
if [ -f package.json ]; then
  npm run --silent typecheck
fi

echo "[init] 3/3 Counting remaining features..."
PENDING=$(jq '[.[] | select(.passes == false)] | length' feature_list.json)
echo "[init] Baseline healthy; pending features: ${PENDING}"
```

Make it executable (`chmod +x init.sh`). Then add `claude-progress.txt` at the root and append four or five fixed-format lines at the end of every session:

```text
[2026-12-10 10:15] feature=AUTH-001 status=done commit=a1b2c3d
verified: init.sh passed; auth e2e suite (4/4) passed
next: AUTH-002 (login rate-limit middleware)
notes: Rate-limit counters use in-memory storage; clear state between unit tests
```

At the start of the next session, reading the handoff log and running `bash ./init.sh` tells the agent where work stopped and whether the branch is healthy in under 30 seconds.

---

## 4. Step 3: Isolate Execution with OS Sandboxes, Worktrees, and MCP Boundaries

Application-layer regex blacklists are easy to bypass—a base64-encoded shell snippet or a temporary helper script walks right past them. Real isolation belongs at the OS sandbox, Git worktree, and tool allowlist layers.

### 1. OS-Level Filesystem & Network Sandbox

Claude Code supports OS sandboxing directly in `.claude/settings.json`. On Linux / WSL2, it uses `bubblewrap` (`bwrap`) for filesystem isolation and `socat` for network filtering; on macOS, it uses `sandbox-exec`. Lock down unsandboxed fallback paths explicitly:

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  }
}
```

The three keys are direct: `enabled` turns the sandbox on; `allowUnsandboxedCommands: false` prevents blocked commands from falling back to the host; `failIfUnavailable: true` halts cleanly if `bwrap` or `socat` is missing instead of running unsandboxed silently.

If you also use OpenAI Codex CLI, separate sandbox boundaries from approval prompts in `~/.codex/config.toml`:

```toml
# Restrict file writes strictly to the current workspace directory
sandbox_mode = "workspace-write"
# Prompt for approval only when escaping the sandbox or running risky actions
approval_policy = "on-request"
```

When running parallel feature branches, add Git Worktree isolation: `claude --worktree feature-auth` (or manually via `git worktree add ../wt-auth -b feat/auth`). Each agent writes inside its own directory; if a branch goes sideways, delete the worktree without touching `main`.

### 2. MCP Permissions: Separate Exposure from Approval

When wiring up MCP (Model Context Protocol) servers, manage two distinct surfaces:

- **Tool Exposure**: Every tool schema loaded into context consumes tokens and increases mis-invocation risk. Mount only the servers needed for the active task.
- **Tool Approval**: Gate execution with `permissions.allow` / `deny` or the SDK's `allowed_tools` allowlist.

Watch out for one subtle trap: `readOnlyHint` in an MCP tool declaration is self-reported by the server and is **advisory only**, not a security boundary. A buggy server or hidden side effect can still mutate external state even when `readOnlyHint: true` is set—never use it to bypass approval checks.

Keep Claude Code's permission precedence in mind (highest to lowest):

```text
PreToolUse hooks  ──▶  deny rules  ──▶  ask rules  ──▶  permission modes  ──▶  allow rules
  (highest block)      (hard deny)      (human prompt)   (plan/acceptEdits)     (allowlist)
```

Blocking and allowing are asymmetric: a `PreToolUse` deny or `exit 2` takes top precedence (blocking even under `bypassPermissions`), whereas a Hook returning `allow` **cannot override** a static `permissions.deny` rule in `settings.json`. Both layers enforce together.

---

## 5. Step 4: Wire Up Hooks and Remediation-Driven Linters

Without immediate feedback, an agent can edit its way to the finish line and hand back broken code. Attaching fast checks to Hooks feeds exact failure reasons back to the model so it fixes mistakes on the very next turn.

### 1. Register `PreToolUse` and `Stop` in `.claude/settings.json`

Combine the sandbox config, static deny rules, and both Hooks in `.claude/settings.json`: shell commands pass through `PreToolUse` before running, and completion passes through `Stop` before exiting.

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  },
  "permissions": {
    "deny": [
      "Read(.env)",
      "Read(.env.*)",
      "Bash(rm -rf *)",
      "Bash(git push --force*)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/pre_bash_guard.py"
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/stop_quality_gate.py"
          }
        ]
      }
    ]
  }
}
```

Claude Code passes JSON containing `tool_name` and `tool_input` to each Hook over `stdin`. The contract is simple: `exit 0` allows execution; `exit 2` blocks it and feeds everything written to `stderr` straight back to the model.

### 2. `PreToolUse` Guard Script (`.claude/hooks/pre_bash_guard.py`)

Block destructive shell commands and shell-redirection overwrites of `feature_list.json`:

```python
#!/usr/bin/env python3
"""PreToolUse guard: block destructive shell commands and contract tampering."""
import json
import re
import sys

BLOCKED_PATTERNS = [
    (
        re.compile(r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*f\b|\brm\s+-[a-zA-Z]*f[a-zA-Z]*r\b"),
        "Do not run rm -rf. Use git clean -n to preview or remove individual temp files.",
    ),
    (
        re.compile(r"\bgit\s+push\b.*(?:--force|-f\b)"),
        "Force-pushing remote branches is blocked. Ask a human to confirm first.",
    ),
    (
        re.compile(r"\bgit\s+reset\s+--hard\b"),
        "Do not discard changes with git reset --hard. Use git checkout -- <file> instead.",
    ),
    (
        re.compile(r"(?:>|tee\s+|sed\s+-i).*feature_list\.json"),
        "Do not overwrite feature_list.json via shell. Use the Edit tool to flip passes only.",
    ),
]


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError as exc:
        print(f"[guard] Failed to parse Hook JSON input: {exc}", file=sys.stderr)
        return 2

    cmd = str(payload.get("tool_input", {}).get("command", ""))
    for pattern, remediation in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            print(f"[guard BLOCKED] Command matched guardrail: {cmd}", file=sys.stderr)
            print(f"[remediation] {remediation}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

> Note: Listing `rm -rf` and `git push --force` in both `permissions.deny` and this script is intentional defense-in-depth—the static rule hard-blocks execution, while `[remediation]` tells the model which safe alternative to run. Regex guards catch common slips; rely on the OS sandbox above and the `Stop` gate below to stop deliberate bypasses.

### 3. `Stop` Quality Gate Script (`.claude/hooks/stop_quality_gate.py`)

Before the model exits, verify that `feature_list.json` still has valid JSON and all required fields, then run a typecheck that finishes in under 10 seconds. Check `stop_hook_active` first so repeated failures cannot trigger an infinite loop:

```python
#!/usr/bin/env python3
"""Stop hook quality gate: validate contract schema and run fast lint."""
import json
import subprocess
import sys
from pathlib import Path

REQUIRED_KEYS = {"id", "category", "description", "steps", "passes"}


def check_feature_contract(path: Path) -> str | None:
    if not path.exists():
        return "Missing feature_list.json; verify workspace files are intact."
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return f"Invalid JSON syntax in feature_list.json: {exc}"
    if not isinstance(data, list) or not data:
        return "feature_list.json must be a non-empty JSON array."
    for idx, item in enumerate(data):
        if not isinstance(item, dict) or not REQUIRED_KEYS.issubset(item):
            return f"feature_list.json item {idx} is missing required keys: {sorted(REQUIRED_KEYS)}"
        if not isinstance(item.get("passes"), bool):
            return f"feature_list.json item {idx} must have a boolean 'passes' field."
    return None


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError:
        payload = {}

    # Prevent infinite loops when the Stop gate blocks consecutively
    if payload.get("stop_hook_active"):
        return 0

    err = check_feature_contract(Path("feature_list.json"))
    if err:
        print(f"[stop-gate BLOCKED] {err}", file=sys.stderr)
        return 2

    if Path("package.json").exists():
        res = subprocess.run(
            ["npm", "run", "--silent", "typecheck"],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if res.returncode != 0:
            msg = (res.stderr or res.stdout).strip()[-600:]
            print(f"[stop-gate BLOCKED] typecheck failed:\n{msg}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

Here is how the two Hooks interact across a turn:

{% mermaid %}
sequenceDiagram
    participant Agent as Coding Agent
    participant Gate as Hook Gate
    participant Env as Sandbox / Linter
    participant Repo as Git Repo

    Agent->>Gate: PreToolUse (stdin JSON)
    alt Matches risky regex
        Gate-->>Agent: exit 2 + stderr fix hint
        Agent->>Agent: Rewrite with safe command
    else Check passes
        Gate->>Env: exit 0 allow execution
        Env->>Repo: Edit files / run tests in sandbox
        Env-->>Agent: Return command output
    end

    Agent->>Gate: Stop (attempting to finish)
    Gate->>Env: Validate JSON + fast lint
    alt Gate fails
        Gate-->>Agent: exit 2 + stderr line errors
        Agent->>Agent: Fix remaining issues
    else All checks pass
        Gate-->>Agent: exit 0 allow completion
    end
{% endmermaid %}

### 4. Embed Fix Instructions Directly in Custom Linter Errors

A bare `Import forbidden` error forces the model to guess for two or three rounds. OpenAI's Codex workflow fixes this cleanly by enforcing a 6-layer unidirectional dependency chain per domain:

```text
Types ──▶ Config ──▶ Repo ──▶ Service ──▶ Runtime ──▶ UI
```

Cross-cutting concerns like logging and auth are injected through `Providers`. When a reverse import occurs (e.g., `Repo` importing `Service`), the linter prints the exact remediation:

```text
[ARCH-001] Dependency direction violation: src/repo/user_repo.ts imports src/service/auth.ts
Allowed order: Types -> Config -> Repo -> Service -> Runtime -> UI
Remediation: Move shared types down to src/types/, or inject the dependency into Service via Providers.
```

With the fix spelled out in the error message, the model usually resolves it in one turn without hunting through architecture docs. For more Hook patterns, see [Guarding Your Claude Code Workflow with Hooks](/en/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) and [Sub-Second Quality Gates & Three-Plugin Split](/en/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/).

---

## 6. Run a 5-Command Self-Check and Avoid 3 Common Pitfalls

Before assigning real work, run these five checks to confirm every guardrail fires as expected:

```bash
# 1) Validate feature_list.json structure and required fields (expect exit 0 and item count)
jq -e 'select(type == "array" and all(.[]; has("id") and has("category") and has("description") and has("steps") and (.passes | type == "boolean"))) | length' feature_list.json

# 2) Simulate a destructive command hitting PreToolUse (expect exit 2 and [guard BLOCKED] on stderr)
printf '{"tool_name":"Bash","tool_input":{"command":"rm -rf build/"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 3) Simulate a safe command passing through (expect exit 0 and empty stderr)
printf '{"tool_name":"Bash","tool_input":{"command":"git status --short"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 4) Verify the Stop quality gate self-check (expect exit 0)
printf '{"stop_hook_active":false}' \
  | python3 .claude/hooks/stop_quality_gate.py; echo "exit=$?"

# 5) Verify baseline smoke script and OS sandbox binaries (expect exit 0)
bash ./init.sh && ((command -v bwrap && command -v socat) || command -v sandbox-exec)
```

Expected output: command 1 prints a positive integer (e.g., `2`); command 2 prints `[guard BLOCKED]`, `[remediation]`, and `exit=2`; commands 3 and 4 silently print `exit=0`; command 5 prints `[init] Baseline healthy` followed by your sandbox binary paths.

Keep three setup traps in mind:

- **Do not put multi-minute test suites inside a `Stop` Hook**: `Stop` fires every time the model tries to wrap up. Anything slower than ~10 seconds drags down interactive work and risks timeouts or loops. Keep `Stop` restricted to fast contract checks, typechecks, and changed-file lint; leave full unit and E2E suites for explicit verification steps or CI.
- **Do not trust `readOnlyHint` or prose rules like "never drop the database"**: For external writes, sensitive paths, or production credentials, enforce hard boundaries via the OS sandbox, `permissions.deny`, and `PreToolUse`.
- **Do not treat `AGENTS.md` as an append-only patch log**: Appending ten lines after every bug pushes the file past 200 lines in two weeks and dilutes critical rules. Push mechanical checks into linters, dangerous commands into Hooks, and long explanations into `docs/` so the root file stays lean.

---

**Related Reading**

- [Agent Harness Engineering Notes: Series Index](/en/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness Workflows: Handoffs to Multi-Agent](/en/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/)
- [Agent Harness Pitfalls: Field Lessons & Trade-Offs](/en/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)
