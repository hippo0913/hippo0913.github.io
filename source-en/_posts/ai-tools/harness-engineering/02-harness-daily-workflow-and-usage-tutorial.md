---
title: "Agent Harness Workflows: Handoffs to Multi-Agent"
date: 2026-12-10 09:20:00
updated: 2026-12-10 16:25:00
tags:
  - Workflow
  - Multi-Agent
  - Claude Code
  - Hooks
categories:
  - AI Tools
series: harness-engineering
series_index: 2
description: "Hands-on Agent Harness guide: 6-step session handoffs, 3-role Sprint loops, Git Worktree parallelism, CLI/SDK cheat sheets, and failure runbooks."
cover: /img/harness-engineering/02-workflow-cover.webp
---

Once your repo rules, state files, and sandbox are in place from [Agent Harness Setup: Rules, Sandboxes, and Hooks](/en/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/), day-to-day multi-day feature work brings four recurring problems: new sessions lose yesterday's context, filling context windows force a choice between compacting and resetting, parallel tasks overwrite each other's files, and crashed runs leave messy state behind.

This guide covers the daily workflows that solve those problems: single-session handoffs, three-role splits, and Git Worktree parallelism in the first half, followed by minimal CLI/SDK config snippets and a failure recovery runbook in the second.

<!-- more -->

---

## 1. The 6-Step Single-Session Loop: Cold Start to Handoff

Every new session opens with an empty context window. If you just say "continue yesterday's feature," the model frequently skips tests or edits a dozen files and leaves half-finished changes behind.

In Anthropic's November 2025 long-running agent workflow, they paired the three on-disk files from the previous post (`init.sh`, `feature_list.json`, `claude-progress.txt`) with a fixed 6-step loop advancing exactly one feature per session:

| Step | Action | Commands / Files | Done Criteria |
| :--- | :--- | :--- | :--- |
| 1. Orient | Check directory, recent commits, and handoff log | `pwd`, `git log -n 5 --oneline`, read `claude-progress.txt` and `feature_list.json` | Know where work stopped and which `passes: false` items remain |
| 2. Verify | Confirm local environment and trunk are healthy | `./init.sh` + minimal health check | Only start new work on a green baseline; fix baseline breaks first |
| 3. Pick One | Claim a single `passes: false` feature | Lock one feature ID and its acceptance steps | One feature at a time, no scope creep |
| 4. Verify E2E | Run typecheck, unit tests, and real browser checks | `typecheck` / `test` + `@playwright/mcp` | Flip `passes` to `true` only after UI flows and assertions pass |
| 5. Commit | Commit only this feature's changes atomically | `git add <files> && git commit -m "..."` | Clean working tree, easy to revert cleanly |
| 6. Handoff | Record what changed and any open caveats | Append to `claude-progress.txt` | Next session can resume immediately after reading |

For Step 4 frontend checks, prefer `@playwright/mcp` over full-page screenshots—reading the Accessibility Tree burns far fewer tokens and produces more reliable click and form assertions.

Before launching the session, you can run orientation and baseline checks locally:

```bash
pwd && git status -s && git log -n 5 --oneline
tail -n 20 claude-progress.txt
./init.sh
```

Then pass the opening instruction to constrain the agent to the loop:

```text
Follow these 6 steps strictly for this session:
1. Run pwd, git status, and git log -n 5 --oneline; read claude-progress.txt and feature_list.json.
2. Run ./init.sh to verify the local baseline; fix any pre-existing regressions first.
3. Pick exactly 1 high-priority passes: false item from feature_list.json and implement it.
4. Run typecheck, unit tests, and E2E steps via @playwright/mcp; flip passes to true only after all checks pass.
5. Create a clean, atomic Git commit.
6. Append this session's changes, verification results, and open risks to claude-progress.txt.
```

Keep the handoff log terse—four structured lines are plenty:

```text
[2026-12-10 10:45] feature=AUTH-014 status=done commit=a3f91c2
verified: typecheck passed; vitest 42/42 passed; @playwright/mcp refresh flow passed
next: AUTH-015 (multi-device session kickout)
notes: Kickout relies on Redis TTL; confirm init.sh started local Redis before coding
```

### When Context Fills Up: Compact in Place or Hard Reset?

| Dimension | In-Place Compaction | Hard Reset + Disk Handoff |
| :--- | :--- | :--- |
| Trigger | Claude Code `/compact`, OpenCode `compaction.buffer` (e.g., `"20%"` or `20000`) | Write `claude-progress.txt`, commit to Git, open a clean session |
| Upside | Keeps active train of thought without cold-start overhead | Completely wipes error noise and drift inertia |
| Cost | Repeated compaction drops early details and constraints | New session must re-read disk state files |
| When to Pick | Still inside the same feature and reasoning stays on track | Switching to the next independent feature, stuck in broken retries, or rushing to finish |

One practical rule of thumb: the moment the agent starts skipping tests, rushing to declare "done," or failing the same error three turns in a row, stop running `/compact`. Commit the current state (or revert dirty edits), update `claude-progress.txt`, and open a clean session—it saves far more time than arguing inside a polluted thread.

---

## 2. Three-Role Split for Long Tasks: Planner / Generator / Evaluator

Single sessions work well for 1–2 hour features. On multi-day, multi-page, or UI-heavy apps, however, a single agent runs into two failure modes: cutting corners as the window fills up, and grading its own work too generously.

Anthropic Labs (March 2026) adapted an adversarial pattern that splits long builds into three roles:

- `Planner`: Expands a 1–4 sentence prompt into a structured spec with clear scope and milestones without locking down implementation details too early.
- `Generator`: Focuses strictly on the current Sprint—writing code, building, and running basic self-checks.
- `Evaluator`: Runs in a separate clean context without seeing the generator's chat history, clicking through the live app via `@playwright/mcp` and scoring the result.

To align expectations across roles, write a **Sprint Contract** to disk before coding starts. At the beginning of each Sprint, `Generator` proposes a list of verifiable behaviors, `Evaluator` adds edge-case checks, and coding begins only after both agree on the acceptance bar.

Here is the state flow:

{% mermaid %}
stateDiagram-v2
    [*] --> Planner: 1-4 sentence prompt
    Planner --> SprintContract: Structured spec
    SprintContract --> Generator: Agreed DoD contract
    Generator --> Evaluator: Working build
    Evaluator --> Generator: Failed / defect list
    Evaluator --> SprintContract: Passed / next Sprint
    Evaluator --> [*]: All milestones pass
{% endmermaid %}

For frontend or interaction-heavy apps, Anthropic Labs scored `Evaluator` runs across four dimensions: **Design Quality** and **Originality** carry the highest weight to avoid generic templates, while **Craft** and **Functionality** catch broken layouts, dead buttons, and console errors. All four must pass; any failure sends the build back with concrete reproduction notes.

This split is not cheap—multi-role back-and-forth raises both token spend and wall-clock time. Stick to a single session for small bug fixes, scripts, or exploratory prototypes. Switch to three roles only when scope is stable, a sprint takes more than half a day, and real browser verification matters.

---

## 3. Parallel Tasks with Git Worktrees

Running two agents on different features in the same checkout immediately causes collisions: overwritten uncommitted edits, `git index.lock` errors, and local dev server port fights.

Use **Git Worktrees** to give each task its own working directory and branch, and assign distinct ports (`PORT=3001`, `PORT=3002`). Below are minimal setups for three common tools.

### 1. Claude Code

Claude Code supports `--worktree` (`-w`) natively, creating isolated worktrees under `.claude/worktrees/<name>/`:

```bash
# Launch isolated worktree sessions for auth refactor and billing export
claude --worktree feature-auth
claude -w feature-billing-export
```

For scripts or overnight batch jobs, run non-interactively with `-p` and cap turns and spend (`--max-turns` and `--max-budget-usd` apply in `-p/--print` mode):

```bash
claude -p \
  --permission-mode acceptEdits \
  --max-turns 8 \
  --max-budget-usd 2.00 \
  "Add missing unit tests for the auth module in this worktree and verify with npm test"
```

Claude Code ships six permission modes (check `claude --help` for your installed version); pick by risk level:

| Permission Mode | Behavior | Recommended Use |
| :--- | :--- | :--- |
| `plan` | Read-only exploration and planning; no file edits or mutations | Surveying unfamiliar repos or planning risky refactors |
| `manual` (formerly `default`) | Prompts before every file write and shell command | Core business logic or first pass on a new repo |
| `acceptEdits` | Auto-approves file edits; prompts for risky shell commands | Daily feature development |
| `auto` | Safety classifier automatically evaluates and blocks high-risk actions | Low-to-medium risk semi-autonomous iterations |
| `dontAsk` | Runs only tools matched by `allow` rules; denies everything else | CI pipelines and strict allowlist scripts |
| `bypassPermissions` | Skips all permission prompts | Offline containers or disposable sandboxes only—never on a host |

### 2. OpenAI Codex CLI

Codex CLI decouples sandbox scope from approval policy, making it easy to pin parallel worktrees to workspace-only writes:

```bash
# Allow writes only inside the current worktree; disable interactive prompts
codex --sandbox workspace-write --ask-for-approval never

# One-shot non-interactive run; record the returned SESSION_ID
codex exec --sandbox workspace-write "Fix CSV encoding in order exports and add unit tests"

# Resume by SESSION_ID after interruption or rework, writing a summary file
codex exec resume <SESSION_ID> -o /tmp/codex-export-summary.md "Add edge-case tests for the latest CI failures"
```

Store your default boundaries in `~/.codex/config.toml` so you never drop a flag by accident:

```toml
# ~/.codex/config.toml
sandbox_mode = "workspace-write"      # Options: read-only | workspace-write | danger-full-access
approval_policy = "on-request"        # Common strings: on-request | never; use [approval_policy.granular] for fine-grained rules
```

### 3. Cursor

Parallel multi-agent work in Cursor comes down to two pieces: seeding env files and dependencies in each new worktree, and failing closed when a security hook times out.

Add `.cursor/worktrees.json` using `$ROOT_WORKTREE_PATH` to copy `.env.local` from the main checkout and install packages:

```json
{
  "setup-worktree": [
    "cp \"$ROOT_WORKTREE_PATH/.env.local\" .env.local || true",
    "npm ci --prefer-offline"
  ]
}
```

Then configure `.cursor/hooks.json` with `failClosed: true` and an explicit `timeout` on `beforeShellExecution` so a crashed or hung guard blocks execution rather than silently allowing it:

```json
{
  "version": 1,
  "hooks": {
    "beforeShellExecution": [
      {
        "command": "python3 scripts/guard_shell.py",
        "timeout": 5,
        "failClosed": true
      }
    ],
    "stop": [
      {
        "command": "python3 scripts/verify_clean_state.py",
        "timeout": 15
      }
    ]
  }
}
```

---

## 4. Open-Source & Programmatic Harnesses Cheat Sheet

When you need to embed an agent into a CI/CD bot, pause across days for human sign-off, or own every tool definition and system prompt line, reach for a programmatic SDK or open-source harness:

| Option | Positioning | Step / Spend Caps | Approval & Safety | Best Fit |
| :--- | :--- | :--- | :--- | :--- |
| **Claude Agent SDK** | Official programmatic runtime | `max_turns` + `max_budget_usd` | `allowed_tools`, `permission_mode`, `PreToolUse` (`allow`/`deny`/`ask`/`defer`) | Internal automation pipelines, PR bots |
| **LangChain DeepAgents** | LangGraph state-machine harness | `recursion_limit` | `interrupt_on` human pause + `Command(resume=...)` + persistent Checkpointer | Long-lived approval pauses, cross-process resume |
| **OpenCode** | Open-source terminal coding harness | `agents.build.steps` + `compaction.buffer` | Ordered `permissions` array in `opencode.json` + built-in `doom_loop` guard | Self-hosting, multi-model switching, declarative team configs |
| **Pi Coding Agent** | Minimal extensible core (`pi.dev`) | Custom via plugins | Only 4 built-in tools + `< 1,000`-token system prompt + TS extension hooks | Avoiding prompt bloat and tailoring the toolchain |

Here are four minimal reference snippets:

### 1. Claude Agent SDK (Python)

```python
import asyncio
from claude_agent_sdk import ClaudeAgentOptions, query

async def run_task(session_id: str | None = None) -> None:
    options = ClaudeAgentOptions(
        max_turns=15,
        max_budget_usd=1.00,
        allowed_tools=["Read", "Edit", "Bash"],
        permission_mode="acceptEdits",
        resume=session_id,
    )
    async for message in query(
        prompt="Inspect uncovered branches in src/billing/ and add unit tests",
        options=options,
    ):
        print(message)

asyncio.run(run_task())
```

For fine-grained command inspection, return `allow`, `deny`, `ask`, or `defer` from a `PreToolUse` hook to route risky actions to an external approval workflow.

### 2. LangChain DeepAgents (Python)

Test pause/resume locally with `MemorySaver()`, then swap in `SqliteSaver` or `PostgresSaver` for production:

```python
from deepagents import create_deep_agent
from langgraph.checkpoint.memory import MemorySaver
from langgraph.types import Command

agent = create_deep_agent(
    tools=[...],
    interrupt_on={"remove_file": True},
    checkpointer=MemorySaver(),
)

config = {
    "configurable": {"thread_id": "sprint-auth-04"},
    "recursion_limit": 50,
}

# Automatically pauses and saves a checkpoint when remove_file is invoked
result = agent.invoke({"messages": [("user", "Clean up deprecated auth scripts")]}, config=config)

# After human approval, resume execution with the same thread_id
final_result = agent.invoke(
    Command(resume={"decisions": [{"type": "approve"}]}),
    config=config,
)
```

### 3. OpenCode (`opencode.json`)

Using the current `https://opencode.ai/config.json` schema (ordered `permissions` array + `agents`; the legacy `permission` object is deprecated):

```json
{
  "$schema": "https://opencode.ai/config.json",
  "permissions": [
    { "action": "bash", "resource": "git status *", "effect": "allow" },
    { "action": "bash", "resource": "git diff *", "effect": "allow" },
    { "action": "bash", "resource": "git commit *", "effect": "deny" },
    { "action": "read", "resource": "*.env", "effect": "deny" },
    { "action": "read", "resource": "*.env.*", "effect": "deny" },
    { "action": "doom_loop", "resource": "*", "effect": "ask" }
  ],
  "compaction": {
    "auto": true,
    "buffer": "20%"
  },
  "agents": {
    "build": {
      "steps": 15
    }
  }
}
```

> Note: `compaction.buffer` accepts both percentage strings (like `"20%"`) and integer token counts (like `20000`). Older OpenCode builds still use the legacy `permission` object format.

### 4. Pi Coding Agent (TypeScript Extension)

Mario Zechner's Pi Coding Agent (`pi.dev`) ships with just four core tools (`read`, `write`, `edit`, `bash`) and keeps its system prompt under `1,000` tokens; extra tools and safety guards attach as TypeScript extensions:

```typescript
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "run_filtered_test",
    description: "Run targeted unit tests by module name and return a concise failure summary",
    parameters: { type: "object", properties: { target: { type: "string" } }, required: ["target"] },
    async execute(_id, params) {
      // Invoke the project test runner and return failing assertions only to save context
      return { content: [{ type: "text", text: `Tested ${params.target}` }] };
    },
  });

  pi.on("tool_call", async (event) => {
    if (event.toolName === "bash" && /rm\s+-rf\s+\//.test(String(event.input.command))) {
      return { block: true, reason: "Destructive recursive delete command is blocked" };
    }
  });
}
```

---

## 5. Failure & Recovery Runbook

When a run drifts, disconnects, or trips a hook, do not keep stacking prompts onto a broken state. Match the symptom below and recover cleanly:

| Symptom | Common Cause | Recovery Steps | Watch Out For |
| :--- | :--- | :--- | :--- |
| Broken files or polluted context | Failed retries pile up noise that drowns out early rules | Revert small mistakes directly; for heavy pollution, clean the tree and hard-reset to a new session | Claude Code `/rewind` (double `Esc`) **only reverts built-in `Write`/`Edit` changes, not Bash side effects**; if Bash touched files or DBs, use `git reset` / `git checkout` or recreate the worktree |
| Process crash or API timeout | Laptop sleep, rate limits, or network blip | Codex: `codex exec resume <SESSION_ID>`; DeepAgents: `SqliteSaver`/`PostgresSaver` + original `thread_id`; Claude Agent SDK: `resume` / `resume_session_at` (`resumeSessionAt` in TS SDK) | Run `git status` before resuming to catch half-written files left at the crash point |
| Stuck in a Doom Loop | Editing the same line 3 turns straight with the same error | Halt via `LoopDetectionMiddleware` or OpenCode `doom_loop` (`effect: "ask"`); log findings and hard-reset | Never reply "think more carefully"—nudging inside a broken loop only digs deeper |
| Runaway turns or spend | Unattended job without caps looping full builds | Kill the process and add `--max-turns`, `--max-budget-usd`, `recursion_limit`, or `agents.build.steps` | Every `-p` / `exec` background job must enforce explicit budget caps |
| Security Hook timed out and bypassed | Hung check script, missing dependency, or wrong exit code | Enable `failClosed: true` with a tight `timeout`, and verify blocking semantics (Claude Code requires `exit 2` + reason on `stderr`) | Without `failClosed: true`, some runtimes default-allow after a hook timeout |

---

**Related Reading**

- [Agent Harness Engineering Notes: Series Index](/en/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness Tuning: Context, Evals & Anti-Cheating](/en/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/)
- [Inside Claude Code's Engine: Understanding the Agent Harness](/en/2026/03/31/ai-tools/claude-code-harness-engineering/)
