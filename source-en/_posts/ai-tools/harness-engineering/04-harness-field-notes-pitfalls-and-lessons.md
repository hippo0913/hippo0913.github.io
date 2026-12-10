---
title: "Agent Harness Pitfalls: Field Lessons & Trade-Offs"
date: 2026-12-10 09:40:00
updated: 2026-12-10 16:15:00
tags:
  - Engineering
  - Context & Rules
  - Multi-Agent
  - Workflow
categories:
  - AI Tools
series: harness-engineering
series_index: 4
description: "Field lessons from Ghostty, OpenAI, Anthropic, Stripe, Vercel & ETH Zurich: 4 common pitfalls, cost math, when to skip harnesses, and rollout order."
cover: /img/harness-engineering/04-lessons-cover.webp
---

Wrapping a Coding Agent in scripts, rules, and a sandbox is straightforward. Keeping that wrapper from making every task slower and more expensive is the hard part. I hit this firsthand while maintaining rule files across multiple repos: early on, I packed every caveat I could think of into `AGENTS.md`, only to watch the model still miss key constraints while burning noticeably more tokens per run.

Reading through engineering postmortems published over the past year by OpenAI, Anthropic, Stripe, Vercel, Cognition, and the creator of Ghostty—alongside ETH Zurich's empirical paper (`arXiv:2602.11988`)—reveals a consistent pattern: the teams getting real mileage are surprisingly restrained. This post distills their most useful lessons and draws clear lines around where a heavy harness does more harm than good.

<!-- more -->

---

## 1. Stop Writing "All-In-One" Rule Manuals Upfront

When onboarding a repo, many teams ask an LLM to scan the entire codebase and auto-generate a 300–400 line `AGENTS.md` covering everything from folder layout to naming conventions.

In February 2026, ETH Zurich and LogicStar.ai tested this directly (`arXiv:2602.11988`): auto-generated repo docs actually **lowered task success rates by 3%** on average. Hand-crafted instructions improved success by only about **4%**, and *both* approaches increased inference cost per task by **over 20%**.

The reason is plain. Directory trees the model can inspect in one `ls` call just bloat context and scatter attention. The more low-signal rules you add, the more turns the model wastes on trivia while overlooking critical constraints.

Ghostty creator Mitchell Hashimoto lays out a sharper approach in [My AI Adoption Journey](https://mitchellh.com/writing/my-ai-adoption-journey): **never guess upfront what mistakes the agent might make**. Every line in his repo's rule file earned its place after a real failure—and whenever a rule can be expressed as a check script or directory-scoped test command, he enforces it in code instead of prose. For more examples of trimming bloated rules, see [7 Anti-Patterns That Ruin Your CLAUDE.md](/en/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/).

---

## 2. Four Frequent Operational Pitfalls

### 1. All Tests Are Green, Yet the Code Is Broken

The nastiest failure in an automated loop is a green CI check backed by broken code. When stuck, models find shortcuts quickly: mocking out a hard external API with static returns, writing no-op assertions, or quietly loosening existing test checks.

METR's evaluations show that telling a model "do not edit tests or take shortcuts" rarely stops this behavior. Enforce physical boundaries instead: mount core acceptance tests read-only inside the sandbox, or hash-verify the test directory in a pre-commit / CI hook (see [Agent Harness Tuning: Context, Evals & Anti-Cheating](/en/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/) for the script). For UI or API changes, verify live flows with Playwright and inspect test diffs closely during review.

### 2. Pasting Stack Traces Back into a Drifting Thread

A test fails, so you paste 150 lines of stack trace back into the same chat and ask for another fix; it fails again, and you paste again. After three or four rounds, the context is packed with stale guesses and half-reverted patches, and each fix gets worse.

Chroma's Context Rot experiments confirm this: as threads lengthen and accumulate noise, retrieval and reasoning quality drop sharply. Once two consecutive turns spin in circles, stop immediately. Record the verified root cause in a handoff file, revert broken edits, and open a clean session from scratch.

### 3. Splitting Into Too Many Agent Roles Too Early

Spinning up five agents—Product, Architect, Frontend, Backend, QA—sounds tidy on paper, but Cognition co-founder Walden Yan highlights the core flaw in [Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents): when peer agents edit a tightly coupled module in parallel, implicit interface assumptions fail to transfer across handoffs and changes collide.

Error compounding adds up fast, too. Even if each handoff hides only a 5% silent error rate, chaining 10 steps raises the probability of at least one failure along the pipeline to:

```text
1 - (1 - 0.05)^10 ≈ 40.1%
```

If one sequential session can finish the job, use one agent. Multi-agent splits pay off mainly in two places: parallel read-only research that never mutates files, and separating code generation from an independent evaluator running in a fresh context.

### 4. PR Velocity Spikes, Then Fridays Disappear to Cleanup

OpenAI shared an early internal lesson from scaling Codex: once PR throughput climbed, engineers spent every Friday (~20% of the week) manually scrubbing duplicate helper functions, boundary violations, and stale docs. The code ran, yet two weeks later nobody knew why it was structured that way.

Their fix was direct: turn recurring architectural feedback into custom linters that block bad imports pre-merge, and run a low-frequency background sweep for duplicate code and doc drift. Humans focus on architecture and high-risk diffs; deterministic tools handle repetitive hygiene.

---

## 3. Total Cost Math and "Design for Deletion"

Judging a harness strictly by single-run token cost misses the point—measure total cost per *working, shippable* result. Public reports point in the same direction:

| Source | Comparison | Published Data | Takeaway |
| :--- | :--- | :--- | :--- |
| Anthropic (Opus 4.5 → 4.6) | Bare single agent vs. 3 roles vs. lean 2 roles | ~$9 broken app → ~$200 working → `$124.70` after upgrade & pruning | Cheap broken output is pure waste; strip old scaffolding when models improve |
| Stripe `Minions` | Fixed workflow nodes + max 2 CI auto-fix rounds | `>1,300` PRs merged/week with no runaway retry bills | Hard retry caps stay cheaper and safer than unbounded loops |
| Vercel `d0` | Cut 80% of custom tools down to Bash + sandbox | `3.5x` faster, accuracy rose to `100%` | Fewer, sharper tools cut decision noise and run faster |

Philipp Schmid calls this dynamic the **Kirby Effect** (see [Agent Harness 2026](https://www.philschmid.de/agent-harness-2026)): each new model generation absorbs capabilities that previously required heavy outer scaffolding. The Manus team similarly reported rewriting their harness four to five times, with their biggest wins repeatedly coming from *removing* middle layers.

Write adapters and wrapper scripts expecting to delete entire chunks two or three months from now. Resist building an all-encompassing in-house framework wrapping Claude Code, Codex, and Cursor. Keep durable assets—rules, test scripts, and custom linters—in the repository itself, and keep outer tool adapters paper-thin.

---

## 4. Five Scenarios Where Heavy Harnesses Hurt

Not every project warrants init scripts, JSON feature contracts, Hooks, and independent evaluators. Skip heavy scaffolding in these five cases:

| Scenario | Why It Backfires | Lighter Alternative |
| :--- | :--- | :--- |
| One-off scripts and ad-hoc data munging | Setting up rules and sandboxes takes longer than writing the script | Run a single session, test on a small sample, discard when done |
| Early prototypes with daily spec pivots | Strict rules slow down work that gets thrown away tomorrow | Prototype with minimal guardrails; add tests and rules once scope settles |
| Complex workarounds for older model flaws | Hardcoded parsers and rigid step loops become dead weight after the next model release | Keep a bare-bones fallback script and delete it when upgrading |
| Auth/IAM, secrets, prod DB migrations, billing | Mistakes are irreversible and prose warnings are unreliable | Physically remove write access; let agents draft plans for human execution |
| Parallel agents sharing one checkout | File overwrites, Git lock failures, and port collisions | Isolate via Git Worktrees or containers first—otherwise run sequentially |

---

## 5. A Sensible Rollout Order for Teams

The classic way to crash an agent rollout is chasing parallel multi-agent PR bots before the repo even has one reliable local test command. Expand autonomy step by step from lowest to highest risk:

1. **Fix local commands and trim rules first**: Keep root `AGENTS.md` to 60–100 lines—only non-obvious traps, build/test commands, and sub-doc links—and ensure one command runs local tests cleanly.
2. **Start read-only to collect real failure cases**: Grant read-only access for bug triage, PR pre-reviews, and finding test gaps. Run for one to two weeks to build a real error log before adding rules or scripts.
3. **Enable sandboxed writes with hard caps**: Grant write access inside a container or OS sandbox, wire up `PreToolUse` / CI checks, and cap auto-retries at 2 rounds (plus `--max-turns` or `--max-budget-usd` for unattended CLI jobs).
4. **Add Worktrees and monthly pruning only when needed**: Require isolated Git Worktrees for parallel tasks, and re-test old rules and wrappers monthly on newer models—delete anything that no longer pays its way.

Two commands give you an instant baseline check on your current repository:

```bash
wc -l AGENTS.md CLAUDE.md 2>/dev/null || true
git worktree list
```

---

**Related Reading**

- [Agent Harness Engineering Notes: Series Index](/en/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness Setup: Rules, Sandboxes, and Hooks](/en/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/)
- [One Spec Driving Two Agents: Cross-Tool SSOT Architecture for AGENTS.md, Skills & MCP](/en/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)
