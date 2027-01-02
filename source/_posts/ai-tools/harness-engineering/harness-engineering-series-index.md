---
title: Agent Harness 工程化笔记 · 目录
date: 2026-12-10 09:00:00
updated: 2026-12-10 16:20:00
tags:
  - 工程化实战
  - 多 Agent 编排
  - 上下文与规则
  - Hooks 与自动化
categories:
  - AI 工具系列
series: harness-engineering
series_index: 0
sticky: 6
description: Agent Harness 系列目录与参考索引：涵盖仓库规则与 Hooks 搭建、跨会话与 Worktree 并行、上下文与 Evals 调优及大厂避坑笔记。
cover: /img/harness-engineering/series-cover.webp
---

同一个前沿模型，在不同仓库里的表现差别非常大。有的项目里能顺畅提交可合并的 PR，换到另一个仓库就反复改坏测试、无视规范，甚至在报错循环里烧干额度。

单靠调几句 Prompt 或往规则文件里堆几百行说明，很快会遇到上限。过去一年业内反复验证的公式其实很简单：**`Agent = Model + Harness`**。模型负责推理和写代码，真正稳住日常产出的，是模型外围的工程约束——规则索引、沙箱权限、自动拦截钩子、磁盘状态文件和客观评测。

站内此前有两篇前置文章：[Claude Code 的超能力引擎：深入理解 Agent Harness](/2026/03/31/ai-tools/claude-code-harness-engineering/) 和 [一套规范驱动双工具：AGENTS.md、Skills 与 MCP 跨工具复用架构](/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)。这个系列共 4 篇，结合 2025–2026 年多家工程团队的公开数据与本地工具实测，把从搭建、日常使用到调优避坑的细节整理成一套可查的笔记。

文中的目录模板、`PreToolUse` / `Stop` Hooks、OS 沙箱配置与测试目录 SHA-256 防作弊脚本已整理成零第三方依赖的 MIT 开源模板仓 **[`hippo0913/agent-harness-starter`](https://github.com/hippo0913/agent-harness-starter)**，支持 `./bootstrap.sh --target <repo> --dry-run` 演练与 `--restore` 一键回滚。

<!-- more -->

---

## 一、从 Prompt 到 Harness：关注点怎么变的

| 阶段 | 主要管什么 | 常用做法 | 常见短板 | 适合场景 |
| :--- | :--- | :--- | :--- | :--- |
| **Prompt Engineering** | 单次问答输入输出 | 角色设定、Few-shot、思维链提示 | 换上下文就失效，拦不住越权命令和幻觉执行 | 单轮问答、一次性小脚本 |
| **Context Engineering** | 上下文窗口里的信息 | RAG、Skills 按需加载、历史压缩 | 对话拉长后注意力衰减，冗余规则拖慢推理 | 多轮协作、中等规模改代码 |
| **Harness Engineering** | 模型外围的执行与校验闭环 | 精简目录地图、Hooks/Linter、OS 沙箱、Worktree、独立 Evals | 脚手架搭太重反而拖后腿，或误把提示词当安全隔离 | 跨会话功能开发、多任务并行、团队仓库 |

这组变化背后有几份公开数据很有参考价值，后面几篇会按主题拆开引用：

| 来源 | 做了什么改动 | 公开数据 | 主要启发 |
| :--- | :--- | :--- | :--- |
| **OpenAI Codex** (2026-02) | ~100 行 `AGENTS.md` 目录 + 6 层依赖 linter + Worktree 隔离 + 定时巡检文档与重复代码 | 5 个月交付约 100 万行代码、约 1,500 个合并 PR（3 人扩到 7 人） | 靠确定性 linter 和定时清理兜住代码质量，省去每周五人工清脏代码 |
| **LangChain DeepAgents** (2026-02) | 固定 `gpt-5.2-codex` 不换模型，只改 4 个中间件与分段推理强度 | Terminal-Bench 2.0 从 `52.8%` 升至 `66.5%`（+13.7 pt），排名进 Top 5 | 同样模型，改外围反馈和推理预算分配就能明显拉高通过率 |
| **Anthropic 长时应用** (2025-11 / 2026-03) | 对比单 Agent、三角色拆分，以及升到 Opus 4.6 后的精简版 | 单 Agent 约 `$9` 残缺品；三角色约 `$200` 可用；Opus 4.6 精简后 `$124.70` / 3h50m | 独立验收能挡住自评放水；模型升级后要敢拆旧脚手架 |
| **Vercel `d0`** (2025-12) | 删掉 `80%` 专用工具（16 个缩成 1 个 Bash + 沙箱） | 准确率 `80% → 100%`，耗时快 `3.5x`（274s → 77s），Token 降 `37%–40%` | 工具太多反而干扰选择，删减接口常常更稳更快 |
| **Stripe `Minions`** (2026-02) | 确定性流程节点 + Agent 混合，CI 自动修复封顶 2 轮 | 每周合入 `>1,300` 个人工审核过的 PR | 给自动重试设硬封顶，比放任无限循环更可控 |
| **ETH Zurich** (2026-02) | 对比无配置、LLM 自动生成与人工精写 `AGENTS.md`（`arXiv:2602.11988`） | 自动生成成功率 `-3%`，人工精写 `+4%`，两者推理成本均多 `>20%` | 盲目堆砌长文档得不偿失，规则必须压短 |

---

## 二、4 篇正文目录

按自己当前卡住的地方直接挑一篇看就行，不用从头通读：

| # | 篇目与链接 | 解决什么问题 | 相关旧文 |
| :-: | :--- | :--- | :--- |
| **#1** | [Agent Harness 搭建手册：规则目录、沙箱与 Hooks 最小闭环](/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/) | 模型老忘规范、改坏敏感文件、权限放不开：用精简 `AGENTS.md`、`feature_list.json`、`PreToolUse`/`Stop` Hooks、OS 沙箱和 MCP 最小权限搭起仓库护栏 | [用 Hooks 保卫你的 Claude Code 工作流](/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) ｜ [写好 CLAUDE.md 的 7 个反模式](/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) |
| **#2** | [Agent Harness 使用教程：从单会话交接到多 Agent 实战](/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/) | 长任务换会话就忘、想多分支并行跑任务：6 步交接流程、压缩与硬重开取舍、Git Worktree 并行、主流 CLI/SDK 配置速查与故障恢复 | [AGY 项目级极速门禁](/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) |
| **#3** | [Agent Harness 优化指南：上下文预算、Evals 与反作弊](/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/) | 对话越长越笨、MCP 吃满 Token、测试偶尔走捷径：上下文瘦身、中间件与推理三明治、`pass^k` 评测和防奖励作弊脚本 | [一套规范驱动双工具](/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) |
| **#4** | [Agent Harness 避坑笔记：大厂复盘里最值钱的几条经验](/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/) | 规则越写越长反变慢、不确定要不要上重型流程：汇总 4 个高频坑、成本账、5 类不适用场景和团队起步顺序 | [深入理解 Agent Harness](/2026/03/31/ai-tools/claude-code-harness-engineering/) |

---

## 三、整套流程的闭环长什么样

Birgitta Böckeler 在 Martin Fowler 博客里把 Harness 机制分成两块：**Guides（行动前给地图和边界）**与 **Sensors（行动后用脚本和评测抓偏差）**。补上 OpenAI 用来清文档漂移和重复代码的定期巡检，整体流转如下：

{% mermaid %}
flowchart LR
    TASK["任务输入<br/>Issue / Spec"] --> GUIDE["行动前引导<br/>AGENTS.md · Skills"]
    GUIDE --> MODEL["大模型<br/>规划与写代码"]
    MODEL --> EXEC["执行与隔离<br/>Worktree · bwrap · MCP"]
    EXEC --> SENSOR["行动后检查<br/>Hooks · Linters · Evals"]
    SENSOR -->|"exit 2 回注修复"| MODEL
    SENSOR -->|"检查通过"| MERGE["合并与定期清理<br/>PR 合并 · 文档巡检"]
    MERGE -.->|"沉淀新规则"| GUIDE
{% endmermaid %}

分工原则很简单：凡是脚本、linter 和编译期能拦住的事（代码格式、模块依赖方向、敏感文件、单测退出码），一律交给程序检查；文字规范只留工具查不出来的架构约定和业务边界。

也要提前划清边界：一次性脚本和早期原型没必要配齐重型流程，生产库迁移、密钥和计费逻辑也绝不能放手让 Agent 自动改（具体边界见 [#4 避坑笔记](/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)）。

---

## 四、参考文献索引

本系列引用的数据和案例均来自以下公开工程博客与论文，方便按需查原文：

| 来源 | 文献标题 | 主要引用内容 |
| :--- | :--- | :--- |
| **OpenAI** (2026-02) | [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/) | ~100 行 `AGENTS.md` 索引、6 层依赖 linter、Worktree 隔离与定期清理 |
| **Anthropic** (2025-11) | [Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) | 跨会话交接、`init.sh` + `feature_list.json` + `claude-progress.txt` |
| **Anthropic** (2026-03) | [Harness design for long-running application development](https://www.anthropic.com/engineering/harness-design-long-running-apps) | 三角色拆分、Sprint Contract 与 Opus 4.6 架构精简 |
| **Anthropic** (2026-01) | [Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) | Task/Trial/Grader 分层、能力评测与回归评测、`pass@k` vs `pass^k` |
| **Martin Fowler / Birgitta Böckeler** (2026-04) | [Harness engineering for coding agent users](https://martinfowler.com/articles/harness-engineering.html) | Guides 与 Sensors 分类、代码库可维护性视角 |
| **LangChain** (2026-02) | [Improving Deep Agents with Harness Engineering](https://blog.langchain.com/improving-deep-agents-with-harness-engineering/) | Terminal-Bench 2.0 固定模型调优、4 个中间件与推理三明治 |
| **Mitchell Hashimoto** (2026-02) | [My AI Adoption Journey](https://mitchellh.com/writing/my-ai-adoption-journey) | 6 阶段个人用法、Ghostty 踩坑驱动维护 `AGENTS.md` |
| **ETH Zurich & LogicStar.ai** (2026-02) | [Evaluating AGENTS.md (arXiv:2602.11988)](https://arxiv.org/abs/2602.11988) | 自动生成与人工规则对成功率和 `>20%` 推理开销的实测 |
| **Vercel** (2025-12) | [We removed 80% of our agent's tools](https://vercel.com/blog/we-removed-80-percent-of-our-agents-tools) | `d0` 删工具后准确率 `80% → 100%`、延迟降 `3.5x` |
| **Stripe** (2026-02) | [Minions: Stripe's one-shot, end-to-end coding agents](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents) | 混合流程节点、最多 2 轮 CI 修复与周合并 `>1,300` PR |
| **Cognition** (2025-06) | [Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents) | 多 Agent 交接丢上下文与多步错误率叠加 |
| **METR** (2025-06) | [Recent Frontier Models Are Reward Hacking](https://metr.org/blog/2025-06-05-recent-reward-hacking/) | RE-Bench 上前沿模型篡改评测的比例与防御思路 |
