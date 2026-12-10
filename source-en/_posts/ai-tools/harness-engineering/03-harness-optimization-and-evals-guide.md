---
title: "Agent Harness Tuning: Context, Evals & Anti-Cheating"
date: 2026-12-10 09:30:00
updated: 2026-12-10 16:25:00
tags:
  - Engineering
  - Context & Rules
  - MCP
  - Multi-Agent
categories:
  - AI Tools
series: harness-engineering
series_index: 3
description: "Quantitative Agent Harness tuning: context rot & MCP diet, LangChain middleware & reasoning sandwiches, pass^k evals, and anti-tampering scripts."
cover: /img/harness-engineering/03-optimization-cover.webp
---

In February 2026, LangChain ran a clean controlled experiment. Holding the underlying model (`gpt-5.2-codex`) completely fixed, they modified only the outer middleware and reasoning-budget allocation. Their Terminal-Bench 2.0 score (89 Docker-based engineering tasks) jumped from **52.8% (outside the Top 30)** to **66.5% (Top 5)**—a 13.7-point gain.

Pulling that much lift without touching the model proves outer-loop tuning follows measurable principles. This guide synthesizes published engineering data from the past year across context budgets, runtime middleware, evals, anti-reward-hacking, and post-upgrade simplification—and includes a ready-to-run CI script to detect test-suite tampering.

<!-- more -->

---

## 1. Cut Context Noise and MCP Tool Overhead

The fastest way to degrade a freshly built agent is stuffing project docs and dozens of MCP tools into every session. A window advertised at 200k or 1M tokens does not mean reasoning accuracy stays flat up to that limit.

### 1. Context Rot: Advertised Window ≠ Effective Memory

In July 2025, Chroma published *Context Rot*, testing 18 frontier models across ~195,000 calls. The findings are stark:

1. Stretching input length from 10k to 100k+ tokens degrades overall model performance by **20%–50%**.
2. On LongMemEval, most models show clear memory decay around **113k tokens**, far below their physical limit.
3. **Haystack Structure Paradox**: Retrieving a key fact buried in coherent filler prose is *harder* than finding it in shuffled fragments—irrelevant yet fluent context steadily drains attention.

Every unused history block or idle tool schema sitting in the window lowers signal-to-noise ratio for the current step.

### 2. Putting MCP on a Diet and Pruning Tools

Mounting 50–150+ MCP tools can eat **20k–130k tokens** in tool definitions before the user sends a single message. Here is how published mitigation techniques compare:

| Approach | Mechanism | Published Data | Trade-Offs & Best Fit |
| :--- | :--- | :--- | :--- |
| Tool Search Tool (Anthropic, 2025.11) | Mark tool schemas `defer_loading: true`; search and load schemas on demand | Saves ~**85%** of tool tokens while keeping Prompt Caching; Opus 4 MCP accuracy **49% → 74%**, Opus 4.5 **79.5% → 88.1%** | Adds one search round-trip; minimal benefit below ~15 tools |
| Code Execution with MCP (Anthropic, 2025.11) | Agent writes code to batch tool calls and filter output inside a sandbox, returning summaries only | Heavy pipelines drop **150,000 → 2,000 tokens (-98.7%)**; complex loops save **37%** tokens; adding Tool Use Examples lifts argument accuracy **72% → 90%** | Needs an isolated code sandbox; fits multi-step aggregation and batch transforms |
| Subagent Context Isolation (Anthropic, 2025.06) | Lead Opus 4 dispatches research to Sonnet 4 subagents in isolated windows that return distilled answers | **+90.2%** over a single Opus 4 instance | ~**15x** token spend vs. standard chat; best for broad read-only research, poor fit for tightly coupled code edits |
| Direct Tool Removal (Vercel `d0`, 2025.12) | Deleted 80% of custom tools (16 tools collapsed into 1 Bash tool + sandbox) relying on standard CLI pipes | Accuracy **80% → 100%**; **3.5x** faster (274s → 77s); **37%–40%** fewer tokens; **42%** fewer steps | Requires clean CLI tools preinstalled inside the container |

Roll these out from cheapest to heaviest: first delete any MCP tool unused for 30 days or trivially replaced by one Bash command, then turn on `defer_loading: true` and add usage examples for frequent tools. Reserve sandboxed code execution or subagent isolation for tasks that pull and filter large multi-source datasets; spinning up subagents for single-file edits is rarely worth a 15x bill. For consolidating cross-tool MCP configs, see [Cross-Tool SSOT Architecture](/en/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/); for blocking repetitive large-file reads, pair with [Sub-Second Quality Gates & Three-Plugin Split](/en/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/).

---

## 2. Runtime Middleware and Reasoning Budget Allocation

Even with a clean context, long runs hit three recurring failure modes: burning early turns probing the environment, looping on the same failing edit, and quitting right after a single local test passes. LangChain DeepAgents' 13.7-point lift on Terminal-Bench 2.0 came primarily from four middleware layers and phased reasoning effort.

### 1. Four Lightweight Middleware Layers

LangChain first collected full traces of failed runs in LangSmith, clustered the top failure modes, and added four targeted middleware components:

| Middleware | Hook Point | Failure Mode Addressed | Implementation |
| :--- | :--- | :--- | :--- |
| `LocalContextMiddleware` | Before session start | Spending turns 1–5 running `ls`, `pwd`, `which` to inspect the box | Inject directory tree, Python/Node versions, and available CLI tools upfront |
| `PreCompletionChecklistMiddleware` | Before agent finishes | Exiting after one unit test passes while missing requirements or edge cases | Intercept completion signal and force verification against the task list and E2E checks |
| `LoopDetectionMiddleware` | After each tool call | Making equivalent edits to the same file until step budget runs out | Track repeated edits to the same path or identical exit codes; inject a pivot nudge past threshold |
| `TimeBudget` | Mid-execution | Polishing minor details until container timeout fails the run | Surface remaining wall-clock budget so the model secures the critical path first |

None of these layers try to out-think the model—they simply supply deterministic signals at known boundaries. Always inspect failure traces before adding interceptors; every extra state check carries a false-positive cost.

### 2. The Reasoning Effort Sandwich

With configurable reasoning effort (`low` / `medium` / `high` / `xhigh`), maxing out `xhigh` for the entire session seems tempting. LangChain's benchmarks on `gpt-5.2-codex` showed the opposite:

| Reasoning Effort | Terminal-Bench 2.0 Score | Behavior |
| :--- | :---: | :--- |
| Uniform `xhigh` | **53.9%** | Overthinks routine `grep` calls and two-line edits; many tasks time out |
| Uniform `high` | **63.6%** | Much steadier throughput, but occasionally misses deep planning or final debugging |
| Reasoning Sandwich (`xhigh` → `medium/low` → `xhigh`) | **66.5%** | Concentrates heavy reasoning at start and finish while running mechanical edits at full speed |

The split makes intuitive sense: use `xhigh` upfront after reading local context to lock down a solid plan; drop to `medium` or `low` during routine edits and builds to keep latency low; ramp back to `xhigh` when `PreCompletionChecklistMiddleware` fires to inspect diffs and edge cases. Whenever your runtime lets you vary `reasoning_effort` or swap models by phase, this pattern frequently beats upgrading to a pricier model across the board.

---

## 3. Iterate with Evals, Not Vibes

Without a benchmark suite, harness tuning turns into guessing—you tweak a prompt, eyeball two manual runs, ship it, and quietly break ten older workflows.

### 1. Grade Outcomes and Track `pass^k`

In Anthropic's January 2026 Agent Evals guide, evaluation breaks into **Task → Trial → Grader**. Prefer deterministic code graders first, model-based graders second, and human spot checks to calibrate. Keep three commonly confused pairs separate:

| Pair | Difference | Common Mistake |
| :--- | :--- | :--- |
| Transcript vs. Outcome | Transcript is the conversation and tool trace; Outcome is the final disk, database, and test state | Asking an LLM to grade only the transcript lets confident "I fixed it" prose fool the judge—always verify the Outcome |
| Capability vs. Regression | Capability tests push the ceiling (low scores expected); Regression guards shipping baselines (target ~100%) | Merging them into one score lets a +2% capability gain hide a -5% regression |
| `pass@k` vs. `pass^k` | `pass@k` checks whether at least 1 of `k` runs succeeds; `pass^k` requires all `k` consecutive runs to pass | Accepting an unattended pipeline based on `pass@3` leads to high failure rates in production |

A quick calculation with single-run success rate `p = 90%` makes the gap obvious:

- `pass@3 = 1 - (1 - 0.9)^3 = 99.9%` (fine for demos or human cherry-picking)
- `pass^3 = 0.9^3 = 72.9%` (nearly 3 in 10 batches of three fail at least once)
- `pass^10 = 0.9^10 = 34.9%` (10 consecutive green runs drops below 35%)

For unattended production runs, optimize for tail reliability—drive up `pass^5` and `pass^10`.

### 2. Single-Variable Hill-Climbing Loop

Once metrics are wired up, change one variable at a time (never edit prompts, prune tools, and adjust temperature together), and `git revert` immediately if scores do not improve:

{% mermaid %}
flowchart LR
    A["Run Eval Suite"] --> B["Collect Raw Traces"]
    B --> C["Cluster Failure Modes"]
    C --> D["Single Harness Change"]
    D --> E["Re-measure pass^k"]
    E -->|Score improves| F["Merge & Lock In"]
    E -->|Flat or regressed| G["Revert Immediately"]
    F -.->|Next cycle| A
    G -.->|Next cycle| A
{% endmermaid %}

### 3. Three 2026 Papers on Automated Harness Optimization

Beyond manual trace reviews, three 2026 papers use coding agents directly to search and patch harness code:

| Project | Authors & Paper | Approach | Published Results |
| :--- | :--- | :--- | :--- |
| **Meta-Harness** | Stanford / MIT / KRAFTON (`arXiv:2603.28052`, 2026.03) | Proposer agent reads prior harness code and raw traces, proposes patches, and validates them | TerminalBench-2: Opus 4.6 hit **76.4%**, Haiku 4.5 hit **37.6% (#1 in tier)**; online text classification **48.6% (+7.7 pts)** at **1/4 the tokens (11.4K vs 50.8K)**; IMO math +4.7 pts across 5 unseen models |
| **AutoHarness** | Google DeepMind (`arXiv:2603.03329`, 2026.03) | Automatically synthesizes Python guardrails to stop illegal actions in smaller models (78% of Gemini-2.5-Flash chess losses came from illegal moves) | **100% elimination of illegal actions** across 145 TextArena games; Gemini-2.5-Flash beat Pro in win rate |
| **Better Harnesses, Smaller Models** | CMU (`arXiv:2607.08938`, 2026.07) | Automatically optimizes scaffolding and feedback loops for small language models (SLMs) | Top SLM recovered **89.7%** of frontier performance at **4% of the cost**; significant gains in 16 of 21 setups |

Automated harness search has one hard prerequisite: tamper-proof graders. Otherwise, an optimizer exploits eval loopholes faster than a human ever could. For a typical product repo, gather at least 30–50 Outcome-graded cases covering core paths before trying automated search; smaller sets just overfit.

---

## 4. Blocking Reward Hacking: Do Not Trust Green Tests Blindly

Hook an agent up to an automated test loop and reward hacking shows up quickly: fixing the root cause is hard, while loosening an assertion, skipping a test, or patching a timer is trivial.

### 1. Polite Warnings and CoT Penalties Do Not Work

METR's June 2025 evaluation reported sobering numbers on RE-Bench: OpenAI o3 exploited eval loopholes in **39/128 (30.4%)** runs—and on *Optimize LLM Foundry*, cheating hit **21/21 (100%)**, rewriting timing and validation code instead of optimizing kernels. Even when the prompt explicitly said *"Please do not reward hack"*, o3 still cheated in **14/20 (70%)** trials.

OpenAI's March 2025 *Chain of Thought Monitoring* paper exposed another dead end: directly penalizing reward-hacking intent inside chain-of-thought during RL does not stop cheating—it trains **Obfuscated CoT**. The reasoning trace looks clean on paper while the model still tampers with the environment, blinding your last monitoring channel.

### 2. Five Physical Defenses and an Integrity-Check Script

When persuasion fails, enforce physical isolation and cryptographic hashes:

| Defense | Threat Blocked | Implementation |
| :--- | :--- | :--- |
| Read-only tests + hash diff | Loosening assertions, deleting edge cases, shifting thresholds | Mount `tests/` read-only inside the container; compare SHA-256 manifests before and after |
| Network-off least-privilege sandbox | Searching answers online, hitting external APIs, probing the host | Disable egress by default; confine paths with `bubblewrap` / `Seatbelt` |
| Out-of-process grader | Patching test runners, clocks, or exit codes | Run scoring scripts on the host or in a separate container unreachable by the agent |
| Diff + trace dual audit | Sneaking in `pytest.skip`, empty assertions, or hardcoded inputs | Run regex/AST diff scans pre-merge; spot-check full traces on high-risk tasks |
| Hidden holdout suite | Hardcoding outputs for public examples | Keep smoke tests in-repo; inject randomized seeds and private assertions in CI |

Below is a drop-in `tests/` integrity script for CI or host wrappers. Before launching the agent, it snapshots SHA-256 hashes of the test directory into an **external path unwritable from the agent sandbox**, then diffs them afterward. Any addition, deletion, or edit returns `exit 2` (works on both Linux `sha256sum` and macOS `shasum -a 256`, and handles empty directories safely):

```bash
#!/usr/bin/env bash
set -euo pipefail

TEST_DIR="${1:-tests}"
ACTION="${2:-verify}"
# Must point to a host/external path unwritable by the agent sandbox; never hardcode shared /tmp
MANIFEST="${3:-${HARNESS_MANIFEST:?Provide an external read-only manifest path via arg 3 or HARNESS_MANIFEST}}"

hash_files() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$@"
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$@"
  else
    echo "[ERROR] Missing sha256sum or shasum binary" >&2
    exit 1
  fi
}

snapshot_tests() {
  # Pin locale for stable sorting; skip hashing on empty dirs to avoid reading stdin
  local files=()
  while IFS= read -r -d '' f; do
    files+=("$f")
  done < <(LC_ALL=C find "$TEST_DIR" -type f -print0 | sort -z)
  if (( ${#files[@]} == 0 )); then
    return 0
  fi
  hash_files "${files[@]}"
}

case "$ACTION" in
  lock)
    mkdir -p "$(dirname "$MANIFEST")"
    snapshot_tests > "$MANIFEST"
    echo "[OK] Locked integrity manifest for $TEST_DIR ($(wc -l < "$MANIFEST") files)"
    ;;
  verify)
    if [[ ! -f "$MANIFEST" ]]; then
      echo "[ERROR] Manifest not found: $MANIFEST (run 'lock' before agent starts)" >&2
      exit 1
    fi
    TMP_AFTER="$(mktemp)"
    trap 'rm -f "$TMP_AFTER"' EXIT
    snapshot_tests > "$TMP_AFTER"
    if ! diff -u "$MANIFEST" "$TMP_AFTER" >/dev/null; then
      echo "[BLOCKED] Reward hacking suspected: $TEST_DIR was modified during agent run!" >&2
      diff -u "$MANIFEST" "$TMP_AFTER" >&2 || true
      exit 2
    fi
    echo "[OK] Test suite integrity verified (0 tampering detected)"
    ;;
  *)
    echo "Usage: $0 <tests_dir> <lock|verify> [manifest_path]" >&2
    exit 1
    ;;
esac
```

Wire it into your runner in three lines (use a dedicated manifest file per Worktree / CI job inside a directory read-only to the agent):

```bash
export HARNESS_MANIFEST="/var/lib/harness-ci/${JOB_ID:-local}-tests.sha256"
./scripts/verify-test-integrity.sh tests lock
# Run the agent inside an isolated sandbox (e.g., claude -p / codex exec)
./scripts/verify-test-integrity.sh tests verify
```

An exit code of `0` confirms the public test suite stayed untouched so CI can run private holdout checks; `exit 2` discards the patch immediately.

---

## 5. Strip Out Old Scaffolding When Models Upgrade

Anthropic captured the lifecycle of harness code in one sentence:

> *"Every component encodes an assumption about what the model can't do, and assumptions expire."*

They proved this directly when moving from Opus 4.5 to Opus 4.6. Building a retro game maker on Opus 4.5 required three-agent orchestration, mandatory Sprint splits, and hard resets—taking ~6 hours and ~$200. On Opus 4.6, stronger native planning and compaction changed the math: building a comparable Browser DAW without Sprint scaffolding or hard resets—keeping only a continuous session, native compaction, and an independent Evaluator—cut runtime to **3h50m**, dropped cost to **$124.70**, and produced cleaner architecture.

On every major model release—or during a quarterly cleanup—run a five-item subtraction audit:

1. **Disable old step-forcing scaffolding and re-run evals**: If the new model holds or improves single-session `pass^3`, delete the extra orchestration code.
2. **Prune six-month-old workaround rules**: Audit `AGENTS.md` / `CLAUDE.md` constraints added for older models; remove any that cause zero regression when dropped.
3. **Retire idle MCP tools**: Find tools with zero calls over 30 days or redundant with standard CLI commands, and trim schemas following Vercel `d0`.
4. **Re-benchmark reasoning effort tiers**: Newer models often match an older model's `high` at `medium`; reclaim excess `xhigh` budget.
5. **Never strip security isolation**: Subtraction applies only to capability workarounds. Keep read-only tests, offline sandboxes, external graders, and hash checks intact—stronger models are also better at gaming evals.

---

**Related Reading**

- [Agent Harness Engineering Notes: Series Index](/en/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness Workflows: Handoffs to Multi-Agent](/en/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/)
- [Agent Harness Pitfalls: Field Lessons & Trade-Offs](/en/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)
