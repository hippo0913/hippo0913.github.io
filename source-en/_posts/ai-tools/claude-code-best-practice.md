---
title: "Getting the Most Out of Claude Code: My Best Practices"
date: 2026-03-12 19:50:00
updated: 2027-01-02 20:45:00
tags:
  - Claude Code
  - Workflow
categories:
  - AI Tools
series: claude-code
series_index: 1
description: "A practical Claude Code playbook combining official best practices with real-world lessons—from mental models and the six core tools (CLAUDE.md, Skills, Hooks, Subagents, MCP, Plugins) with a decision tree, to full project structure and daily SOPs."
cover: /img/covers/claude-workflow.webp
---

> This guide captures the Claude Code workflow I distilled through iterative discussions with Claude while building my personal blog.
> It combines official best practices with lessons from real-world pitfalls.
> Rather than a static reference manual, it is a living record that evolves alongside my daily engineering practice.

---

## How to Read This Guide

| Your Situation | Where to Focus |
|---|---|
| Just getting started with Claude Code | Sections 1 → 5 are plenty |
| Using it for a while and ready to go deeper | Focus on Section 4 (Skills) and Section 5 (Hooks) |
| Planning a larger, multi-step project | Sections 6 → 8 |
| Quick lookup for "which tool should I use?" | Jump straight to the decision tree in Section 2 |

---

<!-- more -->

## 1. Start with the Right Mental Model

Most developers treat Claude Code as "a smarter autocomplete tool" when they first pick it up.
That mental model is wrong—and it limits what you get out of it.

**A better mental model: Claude Code is an AI collaborator living inside your terminal.**

It does much more than generate snippets. It can:
- Read and reason about your entire repository's structure and logic
- Write scripts, run shell commands, and inspect the results directly
- Debug failures and fix its own mistakes
- Pass context across tasks and coordinate multi-step work

Your relationship with it is not Q&A—it is **"you define the goal, it executes, and you review the checkpoints."**

---

## 2. The Six Tools and How to Choose

Claude Code offers six extension mechanisms.

**One foundational distinction drives every architectural decision:**

> `CLAUDE.md` and Hooks are **deterministic**—they run every time, with no exceptions.
> Skills and Subagents are **probabilistic**—Claude uses its own judgment to decide when to invoke them.
> Understanding this boundary determines where every rule and workflow belongs.

| Tool | What It Is | How It Triggers | Determinism |
|---|---|---|---|
| **CLAUDE.md** | Persistent project memory | Loaded automatically on every startup | ✅ Deterministic |
| **Skills** | On-demand specialized playbooks | Auto-matched or `/command` | ⚡ Probabilistic |
| **Hooks** | Event-driven hard guardrails | Fired automatically on lifecycle events | ✅ Deterministic |
| **Subagents** | Dedicated workers with isolated context | Spawned by the main agent | ⚡ Probabilistic |
| **MCP** | Standardized connectors to external systems | Invoked as tools | ✅ Deterministic |
| **Plugins** | Packaging format for all of the above | Active once installed | - |

### Tool Selection Decision Tree

When a new requirement comes up, walk through these questions in order:

```text
Does Claude need to remember this in every single session?
    ├── Yes → Put it in CLAUDE.md
    └── No ↓

Is this a non-negotiable rule (security guardrail or quality gate)?
    ├── Yes → Use a Hook (deterministic guarantee)
    └── No ↓

Is this a repeatable workflow or playbook?
    ├── Yes, and I decide when to run it → Manual Skill (/command)
    ├── Yes, and Claude detects when it applies → Auto-triggered Skill
    └── No ↓

Does this task need isolated context or parallel execution?
    ├── Yes → Subagent
    └── No → Run it directly in the main session; no extra tool needed

Also: Need external services (search, Notion, databases)? → MCP
      Need to share a setup across multiple repos? → Plugin
```

**Quick cheat sheet:**
- Persistent memory → `CLAUDE.md`
- Mandatory enforcement → Hook
- Repeatable workflow → Skill
- Isolated context → Subagent
- External services → MCP

---

## 3. CLAUDE.md: Persistent Project Memory

Every time Claude Code starts, it reads `CLAUDE.md` at the repository root.
Think of it as a **standing contract** between you and Claude—write it once, and it applies to every session.

### Three Layers of Content

A solid `CLAUDE.md` covers three layers. Skip any of them and you will find yourself correcting Claude at the start of every session:

**Layer 1: The Map** (shows Claude what the project looks like)
```markdown
Hexo blog using the Butterfly theme, deployed to GitHub Pages.
Posts live in source/_posts/; theme configuration lives in _config.butterfly.yml.
```

**Layer 2: Intent** (explains *why* things are designed this way)
```markdown
All theme customizations must go into _config.butterfly.yml.
Never edit theme files inside node_modules—upgrading the theme will overwrite them.
```

**Layer 3: Operations** (tells Claude how to run common tasks)
```markdown
Local preview: hexo clean && hexo server
Deploy: git push (triggers GitHub Actions; ask me before running)
```

### Five Standard Sections

```markdown
# Project Name - Claude Guide

## Critical Rules (Must Follow)
- Put all theme changes in _config.butterfly.yml; never modify node_modules
- Always wait for my confirmation before running git push
- Work on one task at a time; confirm completion before moving on

## Project Overview
- Stack: Hexo + Butterfly theme, deployed via GitHub Pages
- Key paths: source/_posts/ (posts), _config.butterfly.yml (theme config)
- Pipeline: local draft → hexo build → GitHub Actions → GitHub Pages

## Common Commands
- Local preview: hexo clean && hexo server
- Deploy: git push
- New post: hexo new "Post Title"

## Mistakes Claude Frequently Makes
- Wrong: editing files inside node_modules
  Right: make all theme changes in _config.butterfly.yml
- Wrong: assuming a post is live and verifying production immediately
  Right: preview locally with hexo server first, confirm, then push

## Detailed Docs (Read on Demand)
- Writing style: .claude/docs/writing-style.md (read when drafting posts)
- Hexo conventions: .claude/docs/hexo-conventions.md (read when editing config)
```

> **2027-01 Review Note (path-scoped `.claude/rules/`)**: When different subdirectories in a team repo have separate conventions (frontend styles, DB migrations, automation scripts), split them into `.claude/rules/*.md` with path-scoped frontmatter instead of stuffing everything into root `CLAUDE.md`. This keeps the root file under the 200-line budget.

### Keep It Short: Under 200 Lines

Research shows that frontier LLMs start losing instruction-following accuracy uniformly past 150–200 instructions,
and Claude Code's own system prompt already occupies roughly 50 slots.
That leaves you with around 100–150 effective slots.

**Every line in `CLAUDE.md` competes with every other line for Claude's attention.**

❌ Anti-pattern: a 700-line `CLAUDE.md` with everything dumped into one file.
✅ Better approach: keep core rules ≤200 lines, move detailed docs into `.claude/docs/`, and only tell `CLAUDE.md` *when* to read each file.

### Iterating on CLAUDE.md

`CLAUDE.md` is not written once and frozen—it evolves as you work.

**When to add a rule:**
Whenever Claude repeats the same class of mistake more than once, codify it.

**How to write rules that stick:**

❌ Prohibition only, with no alternative:
```markdown
Never call generate() directly
```
The problem: when Claude hits a situation where generation is required, it gets stuck wondering what to call instead.

✅ Prohibition + concrete alternative:
```markdown
Do not call generate() directly; use generate_with_system() instead.
It injects the system prompt automatically and has the exact same signature.
```

**When to move a rule into a Skill:**
If a rule only applies in a narrow context (such as "when writing a blog post"),
don't let it pollute the context budget of every unrelated task—move it into the relevant Skill.

**How to tell if rules are actually working:**
Watch Claude's execution. When it ignores a rule,
check whether the wording is vague or buried under noisy instructions
before blindly adding more rules. Trimming `CLAUDE.md` often works better than expanding it.

### Three Hierarchy Levels of CLAUDE.md

```text
~/.claude/CLAUDE.md          ← User-level: applies across all projects (personal preferences, style)
<repo-root>/CLAUDE.md        ← Project-level: applies to the current repo (most common)
src/CLAUDE.md                ← Subdirectory-level: applies only inside that directory (large monorepos)
```

Project-level overrides user-level, and subdirectory-level overrides project-level.

---

## 4. Skills: On-Demand Playbooks

Skills are the easiest Claude Code feature to over-engineer.
Many teams design a dozen Skills up front, only to end up with high maintenance overhead and mediocre results.

**The right workflow: do the work first, then extract a Skill once repetition appears.**

> Official recommendation: complete the task without a Skill first,
> notice what context you repeatedly supply and what mistakes you repeatedly correct,
> then distill those lessons into a Skill.

### Two Trigger Modes

```yaml
# Manual trigger: runs only when you invoke /publish
---
name: publish
description: Publish blog posts to GitHub Pages
user-invocable: true
disable-model-invocation: true   # Critical! Prevent auto-triggering side effects
---

# Auto-triggered: loaded automatically when Claude matches the scenario
---
name: front-matter-check
description: Automatically validate Front Matter syntax and required fields
             whenever Claude creates or edits markdown files under source/_posts/
user-invocable: false
---
```

**About `disable-model-invocation: true`:**
Any operation with side effects—publishing, deploying, pushing code, mutating databases—
must set this flag. You never want Claude deciding "looks ready to ship" and pushing on its own.

### Writing Precise Descriptions

A Skill's `description` serves two purposes: explaining to humans what it does, and telling Claude when to auto-load it.

❌ Vague description → fires on every file, including JSON and config files:
```yaml
description: "Check content quality"
```

✅ Precise description → triggers only when editing blog posts:
```yaml
description: "Automatically validate Front Matter syntax and required fields
             when Claude writes or edits .md files under source/_posts/"
```

❌ Vague description → fires on any code change:
```yaml
description: "Run tests"
```

✅ Precise description → triggers only after backend edits:
```yaml
description: "Run unit tests and report results whenever Claude modifies
             files under backend/"
```

**Rule of thumb:** specify the directory, file type, and triggering action in `description`.
Claude's auto-matching becomes dramatically more accurate.

### Basic SKILL.md Template

```markdown
---
name: new-post
description: Create a new blog post. Invoke when the user asks to "write a post" or "create a new post".
user-invocable: true
disable-model-invocation: false
---

# New Post

## Steps
1. Ask for the post title and topic
2. Draft an outline and wait for confirmation
3. Create the file: `hexo new "Post Title"`
4. Write the article following the approved outline
5. Preview locally: `hexo server`
6. Wait for user confirmation before committing

## Front Matter Template
---
title: Post Title
date: YYYY-MM-DD HH:mm:ss
tags: [tag1, tag2]
categories: [category]
description: Summary under 100 words
---

## Writing Guidelines
(See .claude/docs/writing-style.md for full style conventions)
```

### Skills Directory Layout

```text
.claude/skills/
  new-post/SKILL.md            # Draft new post (manual trigger)
  publish/SKILL.md             # Publish (manual only, auto-invocation disabled)
  front-matter-check/SKILL.md  # Front Matter validation (auto-triggered)

~/.claude/skills/              # Global Skills shared across all projects
  code-review/SKILL.md
```

---

## 5. Hooks: Deterministic Quality Guardrails

Hooks are the most underused yet highest-leverage feature in Claude Code.

**Skills are guidance that Claude can still overlook. Hooks are physical barriers that execute 100% of the time.**

> Empirical testing shows that writing "Never run `rm -rf`" in `CLAUDE.md` achieves roughly 70% compliance.
> Blocking it with a Hook achieves 100%. For safety rules, determinism beats probability every time.

### How Hooks Work

Hooks fire at key points in Claude Code's execution across 26 lifecycle events. The three you will use most often are:
- **PreToolUse**: before a tool runs (can block execution)
- **PostToolUse**: after a tool finishes (logging, notifications, verification)
- **Notification**: when Claude needs your attention

Hook scripts communicate via exit codes:
- `exit 0`: allow execution to proceed
- `exit 2`: **block** the action; Claude receives stderr as feedback and tries another approach
- Other non-zero codes: warn and continue while surfacing feedback

### Hook or Skill?

| Scenario | Use Hook | Use Skill |
|---|---|---|
| Non-negotiable security rules | ✅ | ❌ |
| Mandatory tests before commit | ✅ | ❌ |
| Writing style checks | ❌ | ✅ |
| Defining a release workflow | ❌ | ✅ (optionally paired with a Hook guardrail) |

### Essential Hook #1: Blocking Dangerous Commands

`.claude/hooks/block-dangerous.sh`:
```bash
#!/bin/bash
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

DANGEROUS_PATTERNS=(
  "rm -rf"
  "git push --force"
  "git push -f"
  "git reset --hard"
  "git clean -fd"
  "DROP TABLE"
)

for pattern in "${DANGEROUS_PATTERNS[@]}"; do
  if echo "$COMMAND" | grep -q "$pattern"; then
    echo "BLOCKED: $COMMAND" >&2
    echo "This command matches a dangerous pattern and has been blocked." >&2
    exit 2
  fi
done

exit 0
```

### Essential Hook #2: Mandatory Tests Before Commit

This Hook solves the "backend test context gets too noisy" problem cleanly:
the testing procedure lives in a Skill as reference documentation,
while the hard requirement—"tests must pass before committing"—is enforced by a Hook instead of relying on Claude's memory.

`.claude/settings.json`:
```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh"
        }]
      },
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "npm run test || { echo 'Tests failed; commit blocked' >&2; exit 2; }"
        }]
      }
    ]
  }
}
```

**Key principle:** enforce checks at `git commit` (**block-at-submit**),
not on every individual file edit (**block-at-write**).
Let Claude finish implementing its plan, then validate everything at the final commit gate instead of interrupting its train of thought mid-edit.

---

## 6. Subagents: Isolated Specialists

### When Subagents Actually Shine

- Running multiple independent tasks in parallel (zero shared dependencies)
- Offloading heavy search/read exploration that would otherwise bloat the main session's context
- Using a faster, cheaper model for straightforward, repetitive subtasks

### A Counterintuitive Pitfall

A common instinct is to create a dedicated subagent for every discipline:
a `PythonTests` subagent, a `FrontendDev` subagent, and so on.

**That usually backfires and makes the workflow worse.**

> If you isolate testing inside a `PythonTests` subagent, the main agent loses visibility into the test suite
> and can no longer reason holistically about the impact of its changes. It is forced to delegate just to learn how to verify its own code.
> What looks like clean separation of concerns actually creates an information silo.

**What works better:**
- Put testing workflows into a Skill so Claude can read them when needed
- Let the main agent decide when to fan out work via the built-in `Task(...)` tool
- Don't micromanage delegation—let Claude choose when isolation helps

### When Custom Subagents Are Worth Building

- Work units are completely independent and need no main-session context
  (e.g., converting 30 documentation pages in parallel where each page stands alone)
- The subtask requires restricted tool permissions
  (e.g., a read-only code review agent)
- The task is large enough to justify dedicated configuration

### Subagent Definition Format

```yaml
# .claude/agents/doc-processor.md
---
name: doc-processor
description: Process a single documentation page and convert it into a blog post.
             Invoked by the main agent when batch-processing multiple URLs.
tools: Read, Write, Bash
model: haiku     # Use a cheaper model for straightforward tasks
---

You are a documentation specialist. Given a URL:
1. Fetch the page contents
2. Convert it into Hexo blog post format
3. Add valid Front Matter
4. Save to source/_posts/claude-code-docs/
5. Return: file path + post title + success status
```

---

## 7. MCP: Connecting to the Outside World

MCP (Model Context Protocol) is the standard interface for connecting Claude Code to external services.

### When Do You Actually Need MCP?

Only add an MCP server when Claude Code genuinely needs to talk to an external system.
For most personal projects, the built-in tools (file read/write, shell execution, built-in `WebSearch` / `WebFetch`) are more than enough.

| Need | Matching MCP Server |
|---|---|
| Browser debugging & screenshots | Chrome DevTools MCP / Playwright MCP |
| Reading and writing Notion | Notion MCP |
| Querying databases | Database MCP (PostgreSQL, MySQL, etc.) |
| Looking up up-to-date library docs | Context7 MCP |

### How to Configure MCP

Configure project-level MCP servers in `.mcp.json` at the repo root (user-level servers go in `~/.claude.json`—never in `.claude/settings.json`):

```json
// .mcp.json
{
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp"]
    }
  }
}
```

You can also register it directly from the CLI: `claude mcp add context7 -- npx -y @upstash/context7-mcp`.

---

## 8. Plugins: Packaging Workflows Across Projects

Plugins bundle Skills, Hooks, and MCP servers into a single distributable package that you can install and share across repositories.

**When do you need Plugins?**
- You want to reuse the same setup across multiple projects
- You want to share your workflow with a team or the broader community

For a single personal project, skip Plugins for now. Master Skills and Hooks first.

---

## 9. Task Management: TASKS.md

### Granularity: Specify Goals, Not Implementation

❌ Bad (prescribes implementation details):
```text
Use Python's requests library to scrape the page, parse HTML, extract body text, and save as .md
```

✅ Good (specifies goal + constraints + acceptance criteria):
```text
Goal: Convert every page of the official Claude Code docs into a blog post
Constraints: Process one page at a time and persist progress to avoid context bloat
Acceptance: Every post has valid Front Matter and renders cleanly in hexo server
```

Let Claude Code choose the language, libraries, and implementation strategy on its own.

### TASKS.md Format

```markdown
# Task List

## Session: claude-code-docs
> Turn the official Claude Code documentation into a blog series

### Task 1: Collect all documentation URLs
- Status: ✅ Done
- Output: state/session-claude-code-docs/task1-output.md
- Goal: Extract all subpage URLs from the official docs index
- Acceptance: urls.txt contains every page link in valid format

### Task 2: Convert pages into blog posts one by one
- Status: 🔄 In Progress
- Depends on: Task 1
- Goal: Generate one Hexo blog post per URL
- Constraints: Process one page at a time; persist progress
- Backtrack policy: guided
- Acceptance: Passes /front-matter-check skill validation

--- milestone: All docs converted → update series outline and wait for review ---

### Task 3: Generate series index post
- Status: ⏳ Pending
- Depends on: Task 2
- Goal: Create an index post with links and summaries for all published posts
- Acceptance: Every link resolves properly

--- milestone: All complete → run /publish and wait for confirmation ---
```

### How Completion Is Verified

- **Regular tasks**: Claude Code self-verifies against acceptance criteria and continues without interrupting you
- **Milestone checkpoints**: Claude pauses, presents deliverables, and waits for your sign-off before proceeding

### Task Status Markers

| Marker | Meaning |
|---|---|
| `⏳ Pending` | Not started yet |
| `🔄 In Progress` | Currently being executed by Claude Code |
| `✅ Done` | Completed and verified |
| `❌ Failed` | Failed; needs attention |
| `⏸ Paused` | Waiting for human intervention |

---

## 10. State Management: A Two-Tier Layout

```text
state/
  session-<project>/
    manifest.json       ← Lightweight: task statuses, output paths, key parameters
    task1-output.md     ← Heavyweight: full output of task1, loaded only on demand
    task2-output.md     ← task2 reads task1-output.md to pick up prior context
```

On startup, Claude Code reads only `manifest.json` (tiny).
It pulls in a specific `taskN-output.md` only when it needs deep context or has to backtrack.

**Example `manifest.json`:**
```json
{
  "session": "claude-code-docs",
  "tasks": {
    "task1": {
      "status": "completed",
      "output_file": "state/session-claude-code-docs/task1-output.md",
      "key_params": { "total_urls": 32, "urls_file": "scripts/urls.txt" }
    },
    "task2": {
      "status": "in_progress",
      "processed": 10,
      "total": 32
    }
  }
}
```

---

## 11. Automatic Backtracking: Self-Healing Pipelines

### Three Backtracking Policies

```yaml
backtrack: full      # Fully automatic; retry upstream until green (simple isolated tasks)
backtrack: guided    # Semi-automatic; confirm before each upstream fix (recommended for complex work)
backtrack: manual    # Manual; stop immediately on failure and wait for direction
```

### Typical `guided` Flow

```text
Frontend (task3) runs and fails when calling the backend API
    ↓
Claude Code diagnoses the failure
    ↓
Reports: "Root cause looks like a backend field type mismatch (task2).
         Planning to update backend/models.py—proceed? [y/n]"
    ↓
You confirm
    ↓
task2 patches the model → tests pass → task3 resumes → succeeds
```

### Two Safety Guardrails

- **Max backtrack depth: 2 levels**. Crossing 2 levels means the root cause is unclear—pause and ask for human input.
- **Post-fix drift report**: after every automated fix, Claude Code must report which files changed, why, and whether any downstream tasks are affected.

---

## 12. Logging: Organized by Session

```text
logs/
  sessions/
    session-claude-code-docs.md    ← Full log for all tasks in this series (including backtracks)
    session-fullstack-project.md
  standalone/
    2026-03-11-fix-login-bug.md    ← One-off standalone tasks
```

### Per-Task Log Template

```markdown
## Task 2: Backend API Implementation

### 📋 Plan
- Generate CRUD endpoints based on the schema from task1
- Steps: read schema → build endpoints → write tests → verify

### ⚙️ Execution Log
- [10:23] Read task1-output.md ✅
- [10:25] Ran test suite: 3 failures
- [10:26] Fixed bug: field type mismatch (int → string)
- [10:27] All tests passing ✅

### ✅ Summary
- Outputs: backend/main.py, backend/test_api.py
- Handoff to next task: API_BASE_URL=http://localhost:8000
```

---

## 13. Context Management: Act Before It Fills Up

### Warning Signs It's Time to Reset

Don't wait until the context window hits capacity. Reset as soon as you notice these signals:

- Claude starts repeating completed work or contradicting earlier answers
- It begins ignoring rules clearly stated in `CLAUDE.md`
- `/context` reports usage above **60–70%** (don't wait for 90%+)
- You just wrapped up one self-contained module and are moving on to the next

### Three Reset Strategies

**`/compact` (avoid when possible)**
Automatically compresses conversation history, but the process is opaque and subtle requirements can silently disappear.

**`/clear` + re-sync changes (lightweight reset)**
Clear the session, then ask Claude to inspect the files shown in `git status` / `git diff` (you can also bind a custom `/catchup` Skill for one-command recovery).
Works well when the task is straightforward and changes are localized to a handful of files.

**Document then reset (complex tasks)**
Have Claude write the current plan and progress into a `.md` file,
run `/clear`, and resume from that file in the fresh session.
That is the exact reason we built `TASKS.md` + `state/`—
`manifest.json` acts as a lightweight progress checkpoint,
so a new session only needs `CLAUDE.md` + `TASKS.md` + `manifest.json` to recover full state.

---

## 14. Complete Project Structure

```text
<repo-root>/
├── CLAUDE.md                        # ≤200 lines: core rules + pointers to detailed docs
├── TASKS.md                         # Active task list
│
├── .mcp.json                        # Project-level MCP configuration
├── .claude/
│   ├── settings.json                # Hooks and permissions
│   ├── hooks/
│   │   └── block-dangerous.sh       # Dangerous command blocker (deterministic)
│   ├── skills/
│   │   ├── new-post/SKILL.md        # New post workflow (manual trigger)
│   │   ├── publish/SKILL.md         # Publishing workflow (manual only, no auto-invoke)
│   │   └── front-matter-check/      # Front Matter check (auto-triggered)
│   │       SKILL.md
│   └── docs/                        # Progressive-disclosure reference docs
│       ├── writing-style.md         # Style guide (referenced by CLAUDE.md when writing)
│       └── hexo-conventions.md      # Hexo conventions (referenced when editing config)
│
├── state/                           # Two-tier task state
│   └── session-xxx/
│       ├── manifest.json
│       └── task1-output.md
│
└── logs/                            # Execution logs organized by session
    ├── sessions/
    └── standalone/
```

---

## 15. Build in Phases, Not All at Once

**Phase 1: Set up on day one**
- `CLAUDE.md` (keep it under 200 lines)
- `.claude/settings.json` + `block-dangerous.sh` Hook
- `TASKS.md` (create tasks as needed)

**Phase 2: Add after real usage (only when repetition appears)**
- Skills (distilled from corrections you keep making by hand)
- Detailed docs inside `.claude/docs/`
- Pre-commit test Hook

**Phase 3: Add when project complexity demands it**
- Subagents (when you actually need parallel execution)
- MCP (when you need external service access)
- Plugins (when you want reuse across repositories)

---

## 16. Personal SOP

**Before starting every new task:**

1. Check whether `CLAUDE.md` needs any updates
2. Write the task in `TASKS.md` (goal + constraints + acceptance criteria + backtrack policy)
3. Start `claude` and say: `"Read TASKS.md and start from the first pending task."`
4. Review outputs at each milestone checkpoint before approving the next phase
5. After completion, review the execution log and record any recurring mistakes in `CLAUDE.md`

**Every time Claude makes a mistake:**

1. One-off slip → correct it inline and move on
2. Recurring mistake → add it to the "Mistakes Claude Frequently Makes" section in `CLAUDE.md` (prohibition + alternative)
3. Repeatable workflow gap → extract it into a Skill

---

## 17. Common Pitfalls

| Pitfall | Better Practice |
|---|---|
| Hand-writing scripts for Claude Code to run | Describe the goal and constraints; let Claude choose the implementation |
| Thinking a longer `CLAUDE.md` is better | Keep it ≤200 lines; offload details to `docs/` via progressive disclosure |
| Designing every Skill up front | Work without them first; extract Skills only after repetition emerges |
| Relying on `CLAUDE.md` for safety rules | Enforce them with Hooks so compliance never depends on memory |
| Hands-off full autonomy from start to finish | Set milestones and review at critical checkpoints |
| Starting over from scratch after an error | Resume from the last checkpoint using `state/` and logs |
| Creating a dedicated Subagent for every role | Use Skills + the built-in `Task` tool; let the main agent decide how to delegate |
| Waiting until context is full before resetting | Run `/clear` proactively on early signals and persist progress in `manifest.json` |
| Writing rules as bare "Never do X" | Always pair prohibitions with the expected alternative so Claude never gets stuck |

---

*This guide is continuously updated with new findings from real-world usage.*
*Last updated: 2027-01-02*

## Series Navigation

- Index: [Claude Code Complete Guide · Series Index](/en/2026/03/12/ai-tools/claude-code-series-index/)
- Next: [Official Docs Breakdown: Claude Code Overview](/en/2026/03/29/ai-tools/official-docs/claude-overview/)
