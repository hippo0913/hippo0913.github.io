---
title: "One Spec Driving Two Agents: Cross-Tool SSOT Architecture for AGENTS.md, Skills & MCP"
date: 2026-12-08 14:00:00
updated: 2026-12-08 14:00:00
tags:
  - Claude Code
  - Antigravity
  - MCP
  - Context & Rules
categories:
  - AI Tools
description: "Prevent config drift when running Claude Code and Antigravity together: an SSOT architecture with thin AGENTS.md wrappers, shared Skills, dual-protocol Hooks, and CI checks."
cover: /img/ai-tools/dual-agent-ssot-cover.webp
---

Part of your team runs **Claude Code**, part runs **Google Antigravity (AGY)**, and you switch between both yourself. Within two weeks, the repo starts rotting along two tracks: `CLAUDE.md` and `AGENTS.md` contradict each other, Hooks get written twice, Skill edits land on one side and miss the other, and MCP credentials scatter across multiple JSON files.

The previous guide, [Google Antigravity (AGY) vs Claude Code: Practical Selection & Dual-Tool Coexistence Guide](/en/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/), covered *when* to pick each tool. This guide implements a **Single Source of Truth (SSOT) architecture**: maintain one rule spec, one set of Skills, one Hook engine, and one sanitized MCP template to drive both tools, backed by a 30-line CI drift gate.

<!-- more -->

---

## 1. Four Drift Fault Lines & One Core Principle

Dropping two tool configs into a repository without layering reliably breaks down in four places:

| Drift Point | Typical Failure Mode | SSOT Consolidation Strategy |
| :--- | :--- | :--- |
| Rules layer | Guardrails added to `CLAUDE.md` are invisible to AGY; `.agents/rules/` changes are ignored by Claude Code | Make root `AGENTS.md` the single rule body; keep `CLAUDE.md` a thin `@AGENTS.md` wrapper |
| Skills layer | Both sides use nearly identical `SKILL.md` formats, but maintaining two physical copies quickly forks them | Store all skills in `ai/skills/`; consume from both tools via symlinks or CI-checked sync |
| Hooks layer | Event names and block response formats differ, forcing every new regex rule to be patched twice | Move policy checks into `guard_core.py`; wire both sides through thin `--protocol claude/agy` entries |
| MCP layer | Plaintext credentials leak into JSON files, and parallel sessions launch duplicate Docker/Chrome instances | Commit only a sanitized template, store keys in `~/.env.secrets` (`0600`), and front heavy servers with a lazy proxy |

The entire design rests on one rule: **Core Once, Thin Adapters Everywhere**.

---

## 2. SSOT Directory Topology: Shared Core vs. Thin Adapters

Separate physical directories cleanly—every human-maintained asset lives in the shared core, while tool directories hold only thin protocol adapters:

{% mermaid %}
flowchart LR
    subgraph SSOT["Shared Core (Git)"]
        R["AGENTS.md"]
        S["ai/skills/"]
        H["guard_core.py"]
        M["servers.template.json"]
    end

    subgraph CC["Claude Code Adapter"]
        C1["CLAUDE.md (@AGENTS.md)"]
        C2[".claude/settings.json"]
        C3[".claude/skills -> ai/skills"]
        C4[".mcp.json"]
    end

    subgraph AGY["Antigravity Adapter"]
        A1[".agents/skills -> ai/skills"]
        A2[".agents/hooks.json"]
        A3[".agents/plugins/*/mcp_config.json"]
    end

    R --> C1
    S --> C3
    S --> A1
    H --> C2
    H --> A2
    M --> C4
    M --> A3
{% endmermaid %}

The resulting layout at the repository root stays compact and stays out of application source trees:

```text
repo-root/
├── AGENTS.md                        # Single shared rule body (keep to 10–16 KB)
├── CLAUDE.md                        # Thin wrapper: @AGENTS.md + CC-only rules
├── .mcp.json                        # Claude Code project MCP manifest
├── .claude/
│   ├── settings.json                # Permission allowlist + Hooks (--protocol claude)
│   └── skills -> ../ai/skills       # Symlink to unified skills directory
├── .agents/
│   ├── hooks.json                   # Hooks (--protocol agy)
│   ├── plugins/
│   │   └── repo-tools/
│   │       └── mcp_config.json      # AGY project MCP manifest (via plugin directory)
│   └── skills -> ../ai/skills       # Symlink to unified skills directory
├── ai/
│   ├── skills/                      # Shared SKILL.md files and helper scripts
│   └── mcp/
│       └── servers.template.json    # Sanitized MCP template (zero plaintext keys)
└── scripts/
    └── agent-hooks/
        ├── guard_core.py            # Single policy engine (command block / secret scan)
        └── check_ssot_drift.py      # CI drift and context-budget gate
```

---

## 3. Rules Layer: `AGENTS.md` as the Body, `CLAUDE.md` as a Thin Wrapper

Two mistakes ruin project rules: duplicating them, and letting them bloat.

Antigravity discovers `AGENTS.md` up the directory tree under hard per-file and total byte caps (see [Rules: AGENTS.md / GEMINI.md Hierarchical Discovery & Context Budgets](/en/2026/11/28/antigravity/05-rules-agents-md-and-budget/)). Claude Code loads `CLAUDE.md` natively and expands external Markdown files inline via `@path/to/file` (see [Official Docs Breakdown: How Claude Remembers Your Project](/en/2026/03/22/ai-tools/official-docs/memory/)).

That intersection enables zero-copy sharing. Put build commands, coding guardrails, commit standards, and directory maps into root `AGENTS.md`—strictly under **150 lines / 10 KB**—and reduce `CLAUDE.md` to a 5–10 line wrapper:

```markdown
# Project Rules for Claude Code

@AGENTS.md

## Claude Code Specific
- Subagents executing parallel edits must not touch the same lockfile or config file.
- Use `/compact` with a summary of verified files before context usage exceeds 70%.
```

{% note info %}
If teammates use Windows machines without Developer Mode enabled for symlinks: `AGENTS.md` + `@AGENTS.md` is plain-text inclusion and works natively everywhere. For `skills/`, replace symlinks with a 15-line sync script and let CI assert that `.claude/skills/` and `.agents/skills/` hashes match `ai/skills/`.
{% endnote %}

---

## 4. Skills Layer: One `SKILL.md` for Progressive Disclosure on Both Tools

Both platforms load Skills via **Progressive Disclosure**: only the short `name` and `description` enter startup context, while full `SKILL.md` instructions and scripts load only when a task matches.

Follow three conventions so a single Skill package triggers reliably on both tools:

| Dimension | Cross-Tool Compatible Pattern | Pitfall to Avoid |
| :--- | :--- | :--- |
| Front Matter | Rely only on universal `name` and `description` fields | Do not require vendor-specific flags for the Skill to function |
| Step Instructions | Describe intent plus CLI commands (e.g., run `npm run build`) | Avoid hardcoding single-tool internal tool names; let each agent map its own |
| Deterministic Checks | Encapsulate counting or audits in sibling `scripts/*.py` or `*.mjs` | Never rely on prose expecting an LLM to eyeball dozens of files accurately |

Compare runtime mechanics in [Skills: SKILL.md Progressive Disclosure & Custom Runbooks](/en/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) and [Official Docs Breakdown: Agent Skills](/en/2026/03/21/ai-tools/official-docs/skills/).

---

## 5. Hooks Layer: One Engine + `--protocol` Dual-Protocol Sequence

Hooks are the layer most likely to be written twice. Separating **protocol parsing/encoding** from **policy evaluation** keeps runtime interaction clean across both agents:

{% mermaid %}
sequenceDiagram
    participant CC as Claude Code
    participant AGY as Antigravity
    participant G as guard_core.py

    CC->>G: stdin JSON (--protocol claude)
    Note over G: Parse command + regex/AST
    G-->>CC: exit 2 + stderr reason

    AGY->>G: stdin protojson (--protocol agy)
    Note over G: Reuse same policy engine
    G-->>AGY: exit 0 + {"decision":"allow|deny"}
{% endmermaid %}

Here is a minimal dual-protocol skeleton (`scripts/agent-hooks/guard_core.py`) ready to adapt:

```python
#!/usr/bin/env python3
"""Dual-protocol command guard for Claude Code and Antigravity."""
import argparse
import json
import re
import sys

BLOCKED_PATTERNS = [
    (re.compile(r"\bgit\s+push\s+.*--force\b"), "Force push is blocked by repo guard."),
    (re.compile(r"\brm\s+-rf\s+/(?:\s|$)"), "Root recursive deletion is strictly forbidden."),
    (re.compile(r"\b(?:cat|less|head|tail)\s+.*\.env\.secrets\b"), "Reading secret vault directly is blocked."),
]


def extract_command(payload: dict, protocol: str) -> str:
    """Normalize tool command field across Claude Code and AGY payloads."""
    if protocol == "claude":
        tool_input = payload.get("tool_input") or {}
        return str(tool_input.get("command") or "")
    # AGY PreToolUse protojson carries command under toolCall.args.CommandLine
    tool_call = payload.get("toolCall") or {}
    args_obj = tool_call.get("args") or {}
    return str(args_obj.get("CommandLine") or args_obj.get("command") or "")


def evaluate_command(cmd: str) -> str | None:
    """Return block reason if command violates policy, otherwise None."""
    for pattern, reason in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            return reason
    return None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--protocol", choices=["claude", "agy"], required=True)
    args = parser.parse_args()

    raw = sys.stdin.read().strip()
    if not raw:
        if args.protocol == "agy":
            print(json.dumps({"decision": "allow"}))
        return 0
    payload = json.loads(raw)
    cmd = extract_command(payload, args.protocol)
    reason = evaluate_command(cmd)
    if not reason:
        if args.protocol == "agy":
            print(json.dumps({"decision": "allow"}))
        return 0

    if args.protocol == "claude":
        # Claude Code: exit 2 blocks execution and feeds stderr back to the model
        print(f"[repo-guard] {reason}", file=sys.stderr)
        return 2

    # Antigravity: structured JSON deny response on stdout
    print(json.dumps({"decision": "deny", "reason": f"[repo-guard] {reason}"}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

Wire each runtime with a one-line forwarder, paying close attention to the working directory difference:
- `.claude/settings.json`: `python3 -B "$CLAUDE_PROJECT_DIR/scripts/agent-hooks/guard_core.py" --protocol claude`
- `.agents/hooks.json`: `python3 -B ../scripts/agent-hooks/guard_core.py --protocol agy` (AGY executes project-level Hooks with CWD set to `.agents/`)

Any guardrail addition or removal edits one file and takes effect on both runtimes immediately. For static AST/heredoc escape blocking and sub-second incremental `Stop` gates, see [Project-Level .agent/ Isolation, Dual-Protocol Hooks & Read-Only DB/Redis Plugins](/en/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) and [Sub-Second Quality Gates, Three-Plugin Split, and Per-Host Toggles](/en/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/).

---

## 6. MCP Isolation & a 30-Line CI Drift Gate

Hold three boundaries on the MCP layer: commit only a sanitized template (`ai/mcp/servers.template.json`) with environment variable placeholders; centralize real local secrets in `~/.env.secrets` (`chmod 600`) and inject only needed variables per process via a wrapper; front heavy services like Chrome DevTools and Jira with a lazy-loading `stdio` proxy so sessions do not spawn containers or browsers on launch.

Note that project-level MCP manifest paths differ between tools: Claude Code reads root `.mcp.json`, whereas Antigravity places project-level MCP declarations under `.agents/plugins/<plugin>/mcp_config.json` (global config lives at `~/.gemini/config/mcp_config.json`; see [MCP & MCP Apps: External Tool Integration & ui:// Embedded Interfaces](/en/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)).

Once the layout is in place, wire this 30-line `scripts/agent-hooks/check_ssot_drift.py` script into pull request CI or pre-commit to fail fast on rule bloat and accidental secret commits:

```python
#!/usr/bin/env python3
"""Verify SSOT invariants across Claude Code and Antigravity configs."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
errors: list[str] = []

agents_md = ROOT / "AGENTS.md"
claude_md = ROOT / "CLAUDE.md"

# 1. AGENTS.md must exist and stay within safe cross-tool context budget (16 KB)
if not agents_md.is_file():
    errors.append("Missing root AGENTS.md")
elif agents_md.stat().st_size > 16 * 1024:
    errors.append(f"AGENTS.md exceeds 16KB budget ({agents_md.stat().st_size} bytes)")

# 2. CLAUDE.md must stay a thin wrapper referencing @AGENTS.md
if claude_md.is_file():
    cc_text = claude_md.read_text(encoding="utf-8")
    if "@AGENTS.md" not in cc_text:
        errors.append("CLAUDE.md does not include @AGENTS.md reference")
    if len(cc_text.encode("utf-8")) > 4 * 1024:
        errors.append("CLAUDE.md is too large; move shared rules into AGENTS.md")

# 3. Ensure no hardcoded secret tokens leaked into committed MCP/settings files
SECRET_RE = re.compile(r"(?:sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,})")
scan_targets = [
    ROOT / ".mcp.json",
    ROOT / ".claude/settings.json",
    ROOT / ".agents/hooks.json",
    *ROOT.glob(".agents/plugins/*/mcp_config.json"),
]
for p in scan_targets:
    if p.is_file() and SECRET_RE.search(p.read_text(encoding="utf-8")):
        errors.append(f"Potential hardcoded secret detected in {p.relative_to(ROOT)}")

if errors:
    print("SSOT drift check FAILED:\n - " + "\n - ".join(errors), file=sys.stderr)
    sys.exit(1)
print("SSOT drift check PASSED.")
```

---

## 7. Applicability Boundaries: When **Not** to Use This Architecture

Every abstraction carries maintenance overhead. Stick with native single-tool configs in three cases:

1. Personal throwaway demos or single-tool repositories: adding an `ai/` layer and protocol adapters is over-engineering when a single `AGENTS.md` or `CLAUDE.md` solves the problem.
2. Heavy reliance on vendor-exclusive features (such as AGY `ui://` MCP Apps or Claude Code-specific plugin protocols): do not neuter platform capabilities down to a lowest common denominator—keep vendor-only config in its native directory.
3. Early-stage repositories with no CI pipeline and no rule review discipline: without `check_ssot_drift.py` enforcing invariants, extra directories only slow down onboarding.

---

## Summary: 15-Minute Migration Order

Once you confirm your repo genuinely runs both tools, roll out the SSOT layout in five steps:

1. Consolidate shared engineering guardrails into root `AGENTS.md` (10–16 KB max) and turn `CLAUDE.md` into a thin `@AGENTS.md` wrapper;
2. Move reusable workflows into `ai/skills/` and expose them to both tools via symlinks or a CI-checked sync script;
3. Extract destructive-command blocks and incremental gates into `scripts/agent-hooks/guard_core.py`, leaving both tool configs as thin `--protocol` forwarders;
4. Keep only sanitized MCP templates in Git, store local keys in `~/.env.secrets` (`0600`), and front heavy servers with a lazy proxy;
5. Wire `check_ssot_drift.py` into pull request checks to catch bloated rules and secret leaks before merge.

Companion guides:
- Selection and workflows: [Google Antigravity (AGY) vs Claude Code: Practical Selection & Dual-Tool Coexistence Guide](/en/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- Troubleshooting FAQs: [Claude Code Troubleshooting FAQ](/en/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/) | [Google Antigravity (AGY) FAQ](/en/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- Cross-machine sync: [Local AGY Environment Backup, Cross-Platform Porting & One-Click Bootstrap](/en/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
