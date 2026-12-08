---
title: "Claude Code Troubleshooting FAQ: Auth, MCP, Hooks & Context Cheatsheet"
date: 2026-12-08 13:30:00
updated: 2026-12-08 13:30:00
tags:
  - Claude Code
  - Engineering
  - Workflow
categories:
  - AI Tools
description: "Quick-reference FAQ for 6 common Claude Code issues: 401 auth and proxy conflicts, context overflow, MCP disconnects and stdout pollution, broken or looping Hooks, permission prompts, and Subagent file conflicts."
cover: /img/ai-tools/claude-code-faq-cover.webp
---

When using **Claude Code** heavily for daily repository work, what kills your momentum is rarely writing code—it is six recurring mid-session failures: `401` auth errors, long-chat amnesia, MCP disconnects, broken or looping Hooks, permission prompt spam, and parallel edits clobbering files.

This guide skips beginner basics and gives you a **Symptom → Answer → Copy-Paste Command** cheatsheet. Start with the routing table below to isolate any issue in 30 seconds, then follow the deep-dive links at the end of each section if you want the underlying mechanics.

<!-- more -->

---

## 1. How Do You Isolate an Error in 30 Seconds?

Do not reinstall or wipe your config directory right away. Run `claude doctor` first, then jump straight to the matching section based on what you see:

| Observed Symptom | First Command to Run | Jump to Section |
| :--- | :--- | :--- |
| Hung startup, `401`/`403`, or `command not found` | `claude doctor` + `env \| grep -iE 'ANTHROPIC\|PROXY'` | Section 2: Auth & Network |
| Degraded answers, forgotten rules, spiking tokens | Run `/context` and `/cost` inside the session | Section 3: Context Triage |
| MCP `Connection closed` or sluggish startup | `claude mcp list` + run server standalone | Section 4: MCP Debugging |
| Hook misses commands, or `Stop` retries forever | `claude --debug` + pipe JSON to test exit code | Section 5: Hooks Debugging |
| Constant prompts, sandbox blocks, or hung `Bash` | Inspect `allow`/`deny` rules in `settings.json` | Section 6: Permissions & Sandbox |
| Parallel tasks corrupting the same file | Check Subagent file ownership or worktree isolation | Section 7: Concurrency & Pairing |

---

## 2. How Do You Troubleshoot Installation, Login Auth, and Proxy Errors?

**One-line answer**: Nine out of ten `401`/`403` errors are not broken accounts—stale `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL`, or dead proxy variables in your shell are overriding your OAuth login.

Developers frequently sign in with a Pro/Max subscription only to keep seeing insufficient-balance or `401` errors in the terminal. That happens because an older API key was exported in `.bashrc` or `.zshrc`, and environment variables take precedence over interactive login credentials.

```bash
# 1. Run built-in diagnostics (checks install path, auth mode, and update channel)
claude doctor

# 2. Check the current shell for conflicting environment variables
env | grep -iE 'ANTHROPIC|CLAUDE|HTTP_PROXY|HTTPS_PROXY|NO_PROXY'

# 3. Strip conflicting vars for a minimal repro (should return pong with exit code 0)
env -u ANTHROPIC_API_KEY -u ANTHROPIC_BASE_URL claude -p "ping"

# 4. Enable debug logs to confirm which endpoint requests actually hit
claude --debug
```

| Common Symptom | Most Likely Root Cause | Fastest Fix |
| :--- | :--- | :--- |
| `401 Unauthorized` / invalid API key | Stale `ANTHROPIC_API_KEY` overrides OAuth | Run `unset ANTHROPIC_API_KEY`, then run `/login` again |
| Infinite spinner, `ETIMEDOUT`, or `ECONNRESET` | Terminal bypasses proxy, or proxy port is dead | Test with `curl -I https://api.anthropic.com` and fix proxy vars |
| `command not found: claude` | Install directory missing from `PATH`, or multi-version clash | Check `which -a claude`, remove duplicates, keep one path |
| Corporate network TLS verification fails | Inspection proxy replaces TLS certificates | Set `NODE_EXTRA_CA_CERTS`; never disable TLS verification globally |

For full CLI flags and environment diagnostics, see [Official Docs Breakdown: Troubleshooting](/en/2026/03/05/ai-tools/official-docs/troubleshooting/) and [Claude Code CLI Cheatsheet](/en/2026/04/03/ai-tools/claude-code-cli-cheatsheet/).

---

## 3. How Do You Stop Context Overflow, Repeated Amnesia, and Runaway Token Costs?

**One-line answer**: Model quality drops noticeably once context passes 60%–70%. Keep `CLAUDE.md` lean, run `/clear` immediately when switching tasks, and run `/compact` with explicit focus points on long threads.

Do not treat a 200K or 1M window as a dumping ground. Three culprits burn through your context budget in real repos: multi-thousand-line untruncated test logs, sprawling hundred-line `CLAUDE.md` encyclopedias, and resident MCP servers loading full tool schemas on turn one.

```bash
# Check context share and spend interactively at any point
/context     # Inspect breakdown across system prompt, MCP, rules, and history
/cost        # View cumulative token consumption for this session

# Compact with explicit retention targets at phase boundaries within the same task
/compact Keep completed file list, current architecture decisions, and 2 failing tests; drop old logs

# Clear completely when switching to an unrelated task (cleaner and cheaper than /compact)
/clear
```

{% note info %}
Stick to three budget guardrails day to day. First, keep `CLAUDE.md` limited to build commands, hard constraints, and a directory index—move detailed SOPs into on-demand `SKILL.md` files (see [7 Anti-Patterns That Ruin Your CLAUDE.md](/en/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/)). Second, pipe noisy test runs and logs through `| tail -n 80`. Third, delegate read-only research across a dozen files to a Subagent that returns a concise summary instead of dumping raw source code into the main session.
{% endnote %}

For more long-task warning signs, see [When Context Overflows: A Survival Guide for Long Claude Code Tasks](/en/2026/04/07/ai-tools/claude-code-pitfalls-context-management/).

---

## 4. How Do You Fix MCP Server Disconnects, Startup Timeouts, or Context Bloat?

**One-line answer**: The top cause of local `stdio` MCP failures is printing non-JSON logs to `stdout`, or a non-login shell failing to locate `node`/`npx`.

The Model Context Protocol (MCP) `stdio` transport reserves `stdout` strictly for JSON-RPC frames. Even a single `console.log("ready")` on startup causes the client parser to drop the connection immediately.

```bash
# 1. Inspect scopes and health status for all configured MCP servers
claude mcp list

# 2. Inspect the exact launch command and env vars for a single server
claude mcp get <server-name>

# 3. Run the server standalone to verify clean stdout (should wait silently on stdin)
<your-mcp-command> <args> 2>/tmp/mcp-stderr.log
```

| Error / Symptom | Typical Root Cause | Fix |
| :--- | :--- | :--- |
| `Connection closed` / `Failed to parse JSON` | Server prints logs to `stdout`, or `.bashrc` prints a banner | Send diagnostic logs to `stderr`; invoke binaries via absolute paths to bypass interactive shells |
| `ENOENT` / cannot find `npx` or `node` | NVM/fnm paths are missing in non-login shells | Use absolute paths in `.mcp.json`, or wrap launch in a thin script that sets `PATH` |
| Project `.mcp.json` configured but ignored | Project-scoped MCP servers require explicit first-time trust | Approve the startup trust prompt, or check allowlist settings in `settings.json` |
| Session eats 20K tokens on startup or spawns containers | Too many heavy global MCP servers launching eagerly | Scope servers per project, or front them with a lazy-loading `stdio` proxy |

For MCP scoping rules, see [Official Docs Breakdown: Connect Claude Code to Tools via MCP](/en/2026/03/18/ai-tools/official-docs/mcp/). For a lazy-loading proxy implementation, see [Lazy MCP Proxies and Chrome Session Tab Groups](/en/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/).

---

## 5. Why Do Hooks Fail to Fire, Silently Skip, or Loop Forever?

**One-line answer**: Check four things when debugging Hooks—`matcher` casing, exit codes (`0` allow / `2` hard block), `stop_hook_active` re-entry guards, and keeping execution under 1 second.

The most reliable way to debug a Hook is not guessing through live chat turns—pipe a synthetic JSON payload straight into your script offline and verify its actual exit code and `stderr`:

```bash
# 1. Run with debug logging to inspect Hook matching and execution results
claude --debug

# 2. Replay a synthetic stdin JSON payload offline against your Hook script
echo '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"rm -rf /tmp/demo"}}' \
  | python3 .claude/hooks/guard.py
echo "exit_code=$?"
# Expected: prints block reason to stderr with exit_code=2 on block; exit_code=0 on allow
```

Production Hook failures cluster around four details. First, `matcher` is strictly case-sensitive: intercepting tool calls requires `Bash`, `Edit`, and `Write`, whereas lowercase `bash` silently skips; run `/hooks` after editing to verify the loaded list. Second, exit codes carry specific meanings: `exit 0` allows execution, while `exit 2` hard-blocks and feeds `stderr` back to the model. If your script crashes with a syntax error and exits `1`, Claude Code treats it as a non-blocking error and continues, making it look like the Hook silently missed.

The other two production traps are infinite loops and latency stalls. Every `Stop` Hook must inspect `stop_hook_active` in its input JSON—when `true`, the agent is already retrying after a previous block, so you must allow exit or enforce a retry cap to avoid wedging the session on an unfixable lint error. Likewise, synchronous Hooks should run sub-second incremental checks scoped to `git diff` changes rather than triggering full-repo builds on every `PostToolUse`.

For exact payload schemas, see [Official Docs Breakdown: Hooks Reference](/en/2026/03/27/ai-tools/official-docs/hooks/); for production examples, see [Guarding Your Claude Code Workflow with Hooks](/en/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/).

---

## 6. How Do You Tame Permission Prompt Fatigue, Sandbox Blocks, and Hung Commands?

**One-line answer**: Avoid running `--dangerously-skip-permissions` across your host just to stop prompts; put read-only and test commands in `permissions.allow` inside `settings.json` and lock destructive operations in `permissions.deny`.

Drop this least-privilege baseline into `~/.claude/settings.json` or repo-level `.claude/settings.json` to eliminate 90% of routine approval prompts while guarding against destructive deletes and secret reads:

```json
{
  "permissions": {
    "allow": [
      "Bash(git status)",
      "Bash(git diff *)",
      "Bash(git log *)",
      "Bash(npm test *)",
      "Bash(npm run build)",
      "Bash(pytest *)"
    ],
    "deny": [
      "Bash(rm -rf /*)",
      "Bash(git push --force *)",
      "Bash(git reset --hard *)",
      "Read(.env*)",
      "Read(**/*secret*)"
    ]
  }
}
```

{% note warning %}
Keep two boundaries in mind. First, leave a space before `*` in `permissions.allow/deny` (such as `git diff *`) to enforce word boundaries; because these are prefix matches, layer a `PreToolUse` Hook or OS sandbox underneath to block pipe or `bash -c` bypasses. Second, commands that appear hung are rarely blocked on permissions—they usually opened an interactive pager or foreground server (such as `git log` without `--no-pager` or a foreground `npm run dev`). Require non-interactive flags in your rules to avoid timeouts.
{% endnote %}

For rule precedence, see [Official Docs Breakdown: Claude Code Settings](/en/2026/03/17/ai-tools/official-docs/settings/); for autonomy boundaries, see [When to Trust Claude Code—and When to Take the Wheel](/en/2026/04/07/ai-tools/claude-code-mindset-trust/).

---

## 7. How Do You Prevent Parallel Subagent File Collisions—and When Should You Pair with Antigravity?

**One-line answer**: Multiple write-capable Subagents sharing one working tree will overwrite each other's changes. Assign non-overlapping file ownership or isolated git worktrees for parallel writes, and pair with Google Antigravity (AGY) when you need native browser automation or long-running multi-agent orchestration.

| Scenario | Recommended Approach | Key Guardrail |
| :--- | :--- | :--- |
| Multi-module read-only research / audits | Claude Code read-only Subagents | Restrict the Subagent toolset to read-only tools and return structured summaries |
| Parallel edits across independent modules | Explicit file ownership or isolated worktrees | Never let two write-capable Subagents edit the same lockfile or config |
| Browser automation, `/swarm` board, scheduled tasks | Pair with Google Antigravity (AGY) | Reuse the same `AGENTS.md`, Skills, and dual-protocol Hooks |

When running both tools side by side, check these three companion guides:
- Companion FAQ: [Google Antigravity (AGY) FAQ: agy install, /fork Chat, Browser Extensions & Troubleshooting](/en/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- Selection guide: [Google Antigravity (AGY) vs Claude Code: Practical Selection & Dual-Tool Coexistence Guide](/en/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- Cross-tool architecture: [One Spec Driving Two Agents: Cross-Tool SSOT Architecture for AGENTS.md, Skills & MCP](/en/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)

---

## Summary: 5-Command First-Aid Checklist

Next time Claude Code acts up, run these five checks in order to pinpoint almost any issue in under a minute:

1. `claude doctor` to verify install paths, auth mode, and environment warnings;
2. `env | grep -iE 'ANTHROPIC|CLAUDE|PROXY'` to spot variable overrides;
3. `/context` paired with `/compact` or `/clear` to rein in context bloat;
4. `claude mcp list` to inspect MCP connection health and `stdout` pollution;
5. `claude --debug` to inspect Hook matching, exit codes, and raw event traces.

To build out a systematic workflow, head back to [Claude Code in Practice · Series Index](/en/2026/04/07/ai-tools/claude-code-advanced-series-index/) or [Claude Code Complete Guide · Series Index](/en/2026/03/12/ai-tools/claude-code-series-index/).
