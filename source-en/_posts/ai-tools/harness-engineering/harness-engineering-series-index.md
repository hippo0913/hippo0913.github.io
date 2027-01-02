---
title: "Agent Harness Engineering Notes: Series Index"
date: 2026-12-10 09:00:00
updated: 2026-12-10 16:20:00
tags:
  - Engineering
  - Multi-Agent
  - Context & Rules
  - Hooks
categories:
  - AI Tools
series: harness-engineering
series_index: 0
sticky: 6
description: "Agent Harness series index: repo rules & Hooks setup, cross-session & Worktree workflows, context & eval tuning, plus field pitfalls."
cover: /img/harness-engineering/series-cover.webp
---

The same frontier model behaves wildly differently from one repository to the next. In one codebase, it ships clean, mergeable PRs; in another, it repeatedly breaks tests, ignores conventions, and burns through your budget stuck in an error loop.

Tweaking a few prompt lines or stuffing hundreds of rules into a root doc hits a ceiling fast. Over the past year, engineering teams have converged on a simple formula: **`Agent = Model + Harness`**. The model handles reasoning and code generation, while the surrounding engineering harness keeps daily output reliable—concise rule indexes, OS sandboxes, automated blocking hooks, on-disk state files, and objective evals.

Two earlier posts on this site set the stage: [Inside Claude Code's Engine: Understanding the Agent Harness](/en/2026/03/31/ai-tools/claude-code-harness-engineering/) and [One Spec Driving Two Agents: Cross-Tool SSOT Architecture for AGENTS.md, Skills & MCP](/en/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/). This 4-part series combines public engineering data from 2025–2026 with hands-on local tool testing to form a practical reference covering setup, daily workflows, optimization, and pitfalls.

The directory templates, `PreToolUse` / `Stop` Hooks, OS sandbox configs, and SHA-256 test-directory anti-cheating script from this series are packaged in a zero-dependency MIT template repository, **[`hippo0913/agent-harness-starter`](https://github.com/hippo0913/agent-harness-starter)**, supporting `./bootstrap.sh --target <repo> --dry-run` previews and one-command `--restore` rollback.

<!-- more -->

---

## 1. From Prompt to Harness: How the Focus Shifted

| Stage | Primary Focus | Common Practices | Typical Weaknesses | Best Fit |
| :--- | :--- | :--- | :--- | :--- |
| **Prompt Engineering** | Single-turn input/output | Role framing, few-shot examples, chain-of-thought prompts | Breaks when context shifts; cannot stop unauthorized commands or hallucinated runs | One-off Q&A, disposable scripts |
| **Context Engineering** | Information inside the context window | RAG, on-demand Skills loading, history compaction | Attention degrades as threads grow; bloated rules slow down reasoning | Multi-turn collaboration, medium edits |
| **Harness Engineering** | Execution & verification loop around the model | Lean repo maps, Hooks/linters, OS sandboxes, Worktrees, independent evals | Over-engineered scaffolding slows work down; prompts mistaken for real security boundaries | Cross-session features, parallel tasks, team repos |

Several public engineering reports back up this shift. The posts in this series break down these numbers by topic:

| Source | What Changed | Published Results | Key Takeaway |
| :--- | :--- | :--- | :--- |
| **OpenAI Codex** (2026-02) | ~100-line `AGENTS.md` index + 6-layer dependency linter + Worktree isolation + scheduled doc/duplication sweeps | ~1M lines of code and ~1,500 merged PRs in 5 months (team grew from 3 to 7) | Deterministic linters and scheduled sweeps protect code quality and eliminate manual Friday cleanup |
| **LangChain DeepAgents** (2026-02) | Fixed `gpt-5.2-codex` model; changed only 4 middleware layers and phased reasoning effort | Terminal-Bench 2.0 jumped from `52.8%` to `66.5%` (+13.7 pts), entering the Top 5 | Tuning outer feedback loops and reasoning budgets substantially lifts pass rates without swapping models |
| **Anthropic Long-Running Apps** (2025-11 / 2026-03) | Compared single-agent, 3-role split, and a stripped-down setup after upgrading to Opus 4.6 | Single agent: ~$9 broken output; 3 roles: ~$200 working app; Opus 4.6 simplified: `$124.70` / 3h50m | Independent evaluation blocks self-grading leniency; strip old scaffolding once models improve |
| **Vercel `d0`** (2025-12) | Removed `80%` of specialized tools (16 tools reduced to 1 Bash tool + sandbox) | Accuracy `80% → 100%`, `3.5x` faster (274s → 77s), `37%–40%` fewer tokens | Too many tools confuse tool selection; pruning interfaces often improves both speed and reliability |
| **Stripe `Minions`** (2026-02) | Deterministic workflow nodes + agent hybrid; CI auto-fix capped at 2 rounds | `>1,300` human-reviewed PRs merged per week | Hard caps on automated retries stay predictable and prevent runaway loops |
| **ETH Zurich** (2026-02) | Compared no config, LLM-generated `AGENTS.md`, and hand-crafted `AGENTS.md` (`arXiv:2602.11988`) | Auto-generated `-3%` success; hand-written `+4%`; both added `>20%` inference cost | Blindly piling on long docs hurts ROI; keep rules strictly short |

---

## 2. Series Contents (4 Posts)

Jump directly to whichever bottleneck you are hitting right now—no need to read in order:

| # | Post & Link | Problem Solved | Related Earlier Posts |
| :-: | :--- | :--- | :--- |
| **#1** | [Agent Harness Setup: Rules, Sandboxes, and Hooks](/en/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/) | Agent forgets conventions, edits sensitive files, or lacks safe autonomy: build repo guardrails with lean `AGENTS.md`, `feature_list.json`, `PreToolUse`/`Stop` Hooks, OS sandboxes, and least-privilege MCP | [Guarding Your Claude Code Workflow with Hooks](/en/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) · [7 Anti-Patterns That Ruin Your CLAUDE.md](/en/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) |
| **#2** | [Agent Harness Workflows: Handoffs to Multi-Agent](/en/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/) | Long tasks lose context across sessions or collide across branches: 6-step handoffs, compaction vs. hard reset, Git Worktree parallelism, CLI/SDK config cheat sheets, and failure recovery | [Sub-Second Quality Gates & Three-Plugin Split](/en/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) |
| **#3** | [Agent Harness Tuning: Context, Evals & Anti-Cheating](/en/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/) | Long threads degrade, MCP schemas eat tokens, tests get gamed: context pruning, middleware & reasoning sandwiches, `pass^k` evals, and anti-reward-hacking scripts | [Cross-Tool SSOT Architecture](/en/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) |
| **#4** | [Agent Harness Pitfalls: Field Lessons & Trade-Offs](/en/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/) | Growing rule files slow runs down or heavy workflows feel like overkill: 4 frequent pitfalls, cost math, 5 scenarios to skip, and a phased rollout order | [Understanding the Agent Harness](/en/2026/03/31/ai-tools/claude-code-harness-engineering/) |

---

## 3. How the Full Feedback Loop Fits Together

In Martin Fowler's blog, Birgitta Böckeler splits harness mechanisms into two categories: **Guides (maps and boundaries before action)** and **Sensors (scripts and evals that catch drift after action)**. Adding OpenAI's scheduled sweeps for doc drift and duplicate code produces the complete loop:

{% mermaid %}
flowchart LR
    TASK["Task Input<br/>Issue / Spec"] --> GUIDE["Pre-Action Guides<br/>AGENTS.md · Skills"]
    GUIDE --> MODEL["LLM<br/>Plan & Write Code"]
    MODEL --> EXEC["Execution & Isolation<br/>Worktree · bwrap · MCP"]
    EXEC --> SENSOR["Post-Action Sensors<br/>Hooks · Linters · Evals"]
    SENSOR -->|"exit 2 fix feedback"| MODEL
    SENSOR -->|"checks pass"| MERGE["Merge & Cleanup<br/>PR Merge · Doc Sweeps"]
    MERGE -.->|"codify rules"| GUIDE
{% endmermaid %}

The division of labor is straightforward: anything a script, linter, or compiler can enforce (formatting, dependency direction, sensitive files, unit test exit codes) belongs in deterministic code. Reserve prose rules strictly for architectural conventions and business boundaries that tools cannot check.

Draw clear boundaries upfront as well: one-off scripts and early prototypes do not need heavy scaffolding, and production schema migrations, secrets, and billing code should never be left to unsupervised agent edits (see [#4 Field Lessons & Trade-Offs](/en/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/) for the exact lines).

---

## 4. Reference Index

All metrics and case studies cited across this series come from these public engineering blogs and papers:

| Source | Title | Primary Citations |
| :--- | :--- | :--- |
| **OpenAI** (2026-02) | [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/) | ~100-line `AGENTS.md` index, 6-layer dependency linter, Worktree isolation & scheduled sweeps |
| **Anthropic** (2025-11) | [Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) | Cross-session handoffs, `init.sh` + `feature_list.json` + `claude-progress.txt` |
| **Anthropic** (2026-03) | [Harness design for long-running application development](https://www.anthropic.com/engineering/harness-design-long-running-apps) | Three-role split, Sprint Contracts & Opus 4.6 harness simplification |
| **Anthropic** (2026-01) | [Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) | Task/Trial/Grader hierarchy, capability vs. regression evals, `pass@k` vs. `pass^k` |
| **Martin Fowler / Birgitta Böckeler** (2026-04) | [Harness engineering for coding agent users](https://martinfowler.com/articles/harness-engineering.html) | Guides vs. Sensors taxonomy and codebase maintainability perspective |
| **LangChain** (2026-02) | [Improving Deep Agents with Harness Engineering](https://blog.langchain.com/improving-deep-agents-with-harness-engineering/) | Fixed-model Terminal-Bench 2.0 tuning, 4 middleware layers & reasoning sandwich |
| **Mitchell Hashimoto** (2026-02) | [My AI Adoption Journey](https://mitchellh.com/writing/my-ai-adoption-journey) | 6-stage personal workflow and failure-driven `AGENTS.md` maintenance in Ghostty |
| **ETH Zurich & LogicStar.ai** (2026-02) | [Evaluating AGENTS.md (arXiv:2602.11988)](https://arxiv.org/abs/2602.11988) | Empirical evaluation of auto-generated vs. human rules on pass rates and `>20%` overhead |
| **Vercel** (2025-12) | [We removed 80% of our agent's tools](https://vercel.com/blog/we-removed-80-percent-of-our-agents-tools) | `d0` tool pruning: `80% → 100%` accuracy and `3.5x` latency drop |
| **Stripe** (2026-02) | [Minions: Stripe's one-shot, end-to-end coding agents](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents) | Hybrid workflow nodes, 2-round CI repair cap & `>1,300` weekly merged PRs |
| **Cognition** (2025-06) | [Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents) | Context loss in multi-agent handoffs and compounding multi-step error rates |
| **METR** (2025-06) | [Recent Frontier Models Are Reward Hacking](https://metr.org/blog/2025-06-05-recent-reward-hacking/) | Frontier model eval-tampering rates on RE-Bench and physical defenses |
