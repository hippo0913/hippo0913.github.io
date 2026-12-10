---
title: Agent Harness 使用教程：从单会话交接到多 Agent 实战
date: 2026-12-10 09:20:00
updated: 2026-12-10 16:25:00
tags:
  - 工作流与入门
  - 多 Agent 编排
  - Claude Code
  - Hooks 与自动化
categories:
  - AI 工具系列
series: harness-engineering
series_index: 2
description: 长任务与多分支并行实操手册：单会话 6 步交接、三角色 Sprint 协作、Git Worktree 并行、主流 CLI/SDK 配置速查与故障恢复。
cover: /img/harness-engineering/02-workflow-cover.webp
---

按 [Agent Harness 搭建手册](/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/) 配好目录、规则和沙箱后，真正用 Coding Agent 推进跨天需求时，最常碰到四件事：新会话接不上昨天的上下文、对话快满时不知道该压缩还是重开、开两个任务并行会互相覆盖文件，以及进程崩了或改乱了怎么拉回现场。

这篇整理了日常跑任务最常用的几套做法，前半部分讲单会话交接、三角色拆分和 Git Worktree 并行，后半部分汇总了主流 CLI / SDK 的最小配置和常见故障恢复表，方便随时翻查。

<!-- more -->

---

## 一、单会话 6 步循环：从冷启动到交接

跨会话开发时，新窗口里上下文是空的。如果上来只丢一句“接着做昨天的功能”，模型经常要么漏跑测试，要么一口气改十几个文件留下一堆半成品。

Anthropic 在 2025 年 11 月的长任务实践里，直接复用上一篇的磁盘三件套（`init.sh`、`feature_list.json`、`claude-progress.txt`），把每次会话固定成 6 步，每次只推进一条功能：

| 步骤 | 做什么 | 对应命令 / 文件 | 完成标准 |
| :--- | :--- | :--- | :--- |
| 1. 定向（Orient） | 看当前目录、最近提交和交接日志 | `pwd`、`git log -n 5 --oneline`、读 `claude-progress.txt` 和 `feature_list.json` | 搞清上次停在哪、还剩哪些 `passes: false` |
| 2. 验基线（Verify） | 确认本地环境和主干没坏 | `./init.sh` + 最小健康检查 | 基线正常才开工；基线已坏就先修基线 |
| 3. 领单条（Pick One） | 只选一条 `passes: false` 功能 | 锁定单条 feature ID 和验收步骤 | 一次只做一条，不贪多 |
| 4. 端到端验证（E2E） | 跑类型检查、单测和浏览器实测 | `typecheck` / `test` + `@playwright/mcp` | 页面交互和断言全过，再把 `passes` 改为 `true` |
| 5. 原子提交（Commit） | 只提交本次功能改动 | `git add <files> && git commit -m "..."` | 工作区干净，方便单独回滚 |
| 6. 写交接（Handoff） | 记下这轮改了什么、留了什么坑 | 追加写入 `claude-progress.txt` | 下个会话读完就能直接接手 |

第 4 步做前端验证时，尽量用 `@playwright/mcp` 读页面的无障碍树（Accessibility Tree），比反复截全屏图片喂模型省 Token，点击和表单断言也稳得多。

冷启动前可以先在终端跑一遍定向和基线检查：

```bash
pwd && git status -s && git log -n 5 --oneline
tail -n 20 claude-progress.txt
./init.sh
```

接着把首轮指令交给 Agent，约束它按步骤推进：

```text
请严格按以下 6 步推进本次会话：
1. 执行 pwd、git status、git log -n 5 --oneline，读取 claude-progress.txt 与 feature_list.json。
2. 运行 ./init.sh 检查本地基线，如果已有回归错误先修复。
3. 从 feature_list.json 只挑 1 条 passes: false 的高优先级功能实现。
4. 完成后跑类型检查、单元测试，并用 @playwright/mcp 按 steps 做端到端验证，全部通过后再把 passes 改为 true。
5. 提交一次清晰的原子 Git Commit。
6. 在 claude-progress.txt 末尾追加本轮变更、验证结果和未决风险。
```

交接日志不用写长段落，固定四行就够用：

```text
[2026-12-10 10:45] feature=AUTH-014 status=done commit=a3f91c2
verified: typecheck passed; vitest 42/42 passed; @playwright/mcp refresh flow passed
next: AUTH-015 (multi-device session kickout)
notes: 多端踢出逻辑依赖 Redis TTL，开干前先确认 init.sh 已拉起本地 Redis
```

### 对话快满时：原地压缩还是硬清空重开？

| 维度 | 原地压缩（Compaction） | 硬清空 + 磁盘交接（Hard Reset） |
| :--- | :--- | :--- |
| 触发方式 | Claude Code `/compact`、OpenCode `compaction.buffer`（如 `"20%"` 或 `20000`） | 先落盘 `claude-progress.txt` 和 Git 提交，再新开干净会话 |
| 好处 | 保留当前思路，不用重新预热上下文 | 彻底清掉报错噪音和跑偏惯性 |
| 代价 | 反复压缩后会丢掉早期细节和约束 | 新会话冷启动要重读一遍磁盘文件 |
| 什么时候选 | 还在同一条功能里、思路正常没跑偏 | 切下一条独立功能、已经改坏多轮，或模型开始急着收尾 |

日常有一条很直观的判断线：只要发现 Agent 开始跳过测试、急着宣布“已完成”，或者同一个报错连修三轮没进展，就别再 `/compact` 了。直接提交现状（或回滚脏改动），写完 `claude-progress.txt` 开个新会话，比在旧对话里反复拉扯省事得多。

---

## 二、长任务三角色拆分：Planner / Generator / Evaluator

单会话跑一两个小时的独立需求很顺手。但做跨天、多页面或带界面审美的完整应用时，单 Agent 常会遇到两个问题：一是窗口快满时草率收尾，二是自己写完自己打分容易放水。

Anthropic Labs（2026 年 3 月）借用了对抗思路，把长任务拆成三个独立角色：

- `Planner`：把 1~4 句粗需求扩写成结构化规格，划清产品范围和阶段目标，不过早锁死实现细节。
- `Generator`：只盯当前 Sprint，专注写代码、跑构建和基础自测。
- `Evaluator`：开在独立的新上下文里，不看实现者的聊天记录，直接用 `@playwright/mcp` 点页面并打分。

让这三个角色对齐预期的办法，是动工前落盘一份书面 **Sprint Contract（迭代契约）**。每个 Sprint 开始前，`Generator` 先写一份可验证行为清单，`Evaluator` 补充边界检查项，双方敲定验收标准后再动手写代码。

状态流转如下：

{% mermaid %}
stateDiagram-v2
    [*] --> Planner: 输入 1-4 句需求
    Planner --> SprintContract: 输出结构化规格
    SprintContract --> Generator: 敲定 DoD 验收契约
    Generator --> Evaluator: 提交可运行版本
    Evaluator --> Generator: 不达标 / 附缺陷清单
    Evaluator --> SprintContract: 本轮通过 / 切下一 Sprint
    Evaluator --> [*]: 全部里程碑通过
{% endmermaid %}

针对前端或交互密集的应用，Anthropic Labs 给 `Evaluator` 定了 4 项打分维度：设计质量（Design Quality）和原创性（Originality）权重最高，防千篇一律的模板感；工艺细节（Craft）和功能完整性（Functionality）用来抓布局错位、死按钮和控制台报错。四项全过才算完成，任何一项不达标就带现场记录打回重改。

这套拆法成本也不低，多角色来回验证会明显拉高 Token 消耗和耗时。修小 Bug、写脚本或者还在试探需求阶段，直接单会话推进就行；等需求边界清楚、单轮开发超过半天且需要真实页面回归时，再切三角色更划算。

---

## 三、Git Worktree 多任务并行

同时开两个 Agent 推进不同需求，最先遇到的往往是目录冲突：互相覆盖未提交改动、触发 `git index.lock` 报错，或者抢同一个本地开发端口。

稳妥的做法是用 **Git Worktree** 给每个任务分独立工作目录和分支，启动本地服务时配不同端口（如 `PORT=3001`、`PORT=3002`）。三款常见工具的配置方式如下。

### 1. Claude Code

Claude Code 原生支持 `--worktree`（简写 `-w`），默认在 `.claude/worktrees/<name>/` 建隔离工作树：

```bash
# 为登录重构与账单导出分别拉起独立 worktree 会话
claude --worktree feature-auth
claude -w feature-billing-export
```

放进脚本或夜间批处理时用 `-p` 非交互模式，同时锁死最大轮次和预算上限（`--max-turns` 和 `--max-budget-usd` 均在 `-p/--print` 模式下生效）：

```bash
claude -p \
  --permission-mode acceptEdits \
  --max-turns 8 \
  --max-budget-usd 2.00 \
  "在当前 worktree 补齐 auth 模块单测并执行 npm test 验证"
```

Claude Code 目前有 6 种权限模式（以 `claude --help` 为准），按风险选：

| 权限模式 | 行为说明 | 适用场景 |
| :--- | :--- | :--- |
| `plan` | 只读探索并输出方案，不写文件不改状态 | 摸清陌生仓库、高风险重构前出方案 |
| `manual`（旧版称 `default`） | 写文件和执行命令前逐项确认 | 改核心逻辑或刚接手新仓库 |
| `acceptEdits` | 自动放行文件编辑，高危 Shell 命令仍需确认 | 日常主力开发 |
| `auto` | 由安全分类器自动判断并拦截高危操作 | 中低风险半自动迭代 |
| `dontAsk` | 只放行 `allow` 白名单里的工具，其余一律拒绝 | CI 流水线、严格白名单脚本 |
| `bypassPermissions` | 跳过全部权限确认 | 只限断网容器或一次性沙箱，严禁在宿主机用 |

### 2. OpenAI Codex CLI

Codex CLI 把“沙箱边界”和“审批策略”拆成了两个独立参数，日常并行开发可以直接锁死在工作区可写模式：

```bash
# 仅允许写入当前 worktree 目录，关闭交互确认
codex --sandbox workspace-write --ask-for-approval never

# 非交互单次执行，记下返回的 SESSION_ID
codex exec --sandbox workspace-write "修复订单导出 CSV 编码问题并补充单测"

# 中断或二轮返工时按 SESSION_ID 续跑，并把结果摘要写到文件
codex exec resume <SESSION_ID> -o /tmp/codex-export-summary.md "根据最新 CI 报错补全边界用例"
```

建议把默认边界直接写进 `~/.codex/config.toml`，省得每次手敲漏参：

```toml
# ~/.codex/config.toml
sandbox_mode = "workspace-write"      # 可选：read-only | workspace-write | danger-full-access
approval_policy = "on-request"        # 常用字符串：on-request | never；细粒度规则使用 [approval_policy.granular] 子表配置
```

### 3. Cursor

在 Cursor 里并行跑多 Agent，主要处理两件事：新建 worktree 时补齐环境变量和依赖，以及防止安全钩子超时后默认放行。

在仓库里加一份 `.cursor/worktrees.json`，用 `$ROOT_WORKTREE_PATH` 从主目录同步 `.env.local` 并装依赖：

```json
{
  "setup-worktree": [
    "cp \"$ROOT_WORKTREE_PATH/.env.local\" .env.local || true",
    "npm ci --prefer-offline"
  ]
}
```

再配 `.cursor/hooks.json`，重点是在 `beforeShellExecution` 里打开 `failClosed: true` 并设 `timeout`。这样校验脚本真崩了或超时了，默认会拦截命令，不会悄悄放行：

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

## 四、常见开源与编程式 Harness 速查

如果需要把 Agent 接进 CI/CD 机器人、支持跨天暂停等人工审批，或者自己掌控全部工具和系统提示词，就需要用到编程式 SDK 或开源运行时。四款常见方案的对照如下：

| 方案 | 定位 | 步数 / 费用限制 | 审批与安全机制 | 适合场景 |
| :--- | :--- | :--- | :--- | :--- |
| **Claude Agent SDK** | 官方编程式运行时 | `max_turns` + `max_budget_usd` | `allowed_tools`、`permission_mode`、`PreToolUse`（`allow`/`deny`/`ask`/`defer`） | 内部自动化流水线、PR 机器人 |
| **LangChain DeepAgents** | 基于 LangGraph 的状态机 Harness | `recursion_limit` | `interrupt_on` 人工暂停 + `Command(resume=...)` + Checkpointer 持久化 | 需要长时间暂停审批、跨进程断点续跑 |
| **OpenCode** | 开源终端 Coding Harness | `agents.build.steps` + `compaction.buffer` | `opencode.json` 有序 `permissions` 数组 + 内置 `doom_loop` 防护 | 自托管、多模型切换、团队声明式配置 |
| **Pi Coding Agent** | 极简高扩展内核（`pi.dev`） | 插件自定义 | 仅 4 个内置工具 + `< 1,000` token 系统提示 + TS 扩展钩子 | 想避开内置提示词膨胀、按需裁剪工具链 |

下面附四份最小可参考片段：

### 1. Claude Agent SDK（Python）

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
        prompt="检查 src/billing/ 下的未覆盖分支并补齐单测",
        options=options,
    ):
        print(message)

asyncio.run(run_task())
```

要做细粒度命令拦截时，在 `PreToolUse` 钩子里按内容返回 `allow`、`deny`、`ask` 或 `defer`，把高危动作转给业务系统审批。

### 2. LangChain DeepAgents（Python）

开发期用 `MemorySaver()` 跑通暂停和恢复，上线换成 `SqliteSaver` 或 `PostgresSaver`：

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

# 命中 remove_file 时自动暂停并保存检查点
result = agent.invoke({"messages": [("user", "清理废弃的旧鉴权脚本")]}, config=config)

# 人工确认后，带相同 thread_id 恢复执行
final_result = agent.invoke(
    Command(resume={"decisions": [{"type": "approve"}]}),
    config=config,
)
```

### 3. OpenCode（`opencode.json`）

按当前 `https://opencode.ai/config.json` 最新 Schema（有序 `permissions` 规则数组 + `agents`；旧版 `permission` 对象写法已标记 deprecated）配置：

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

> 注：`compaction.buffer` 同时支持百分比字符串（如 `"20%"`）和整数 token 数（如 `20000`）；如果还在用旧版 OpenCode，可以切回旧式 `permission` 对象结构。

### 4. Pi Coding Agent（TypeScript 扩展）

Mario Zechner 写的 Pi Coding Agent（`pi.dev`）只内置 4 个基础工具（`read`、`write`、`edit`、`bash`），系统提示词压在 `1,000` tokens 以内，其余能力和安全拦截全通过 TypeScript 扩展挂接：

```typescript
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "run_filtered_test",
    description: "按模块名运行定向单测并返回精简失败摘要",
    parameters: { type: "object", properties: { target: { type: "string" } }, required: ["target"] },
    async execute(_id, params) {
      // 调用项目测试脚本，只返回失败断言以节省上下文
      return { content: [{ type: "text", text: `Tested ${params.target}` }] };
    },
  });

  pi.on("tool_call", async (event) => {
    if (event.toolName === "bash" && /rm\s+-rf\s+\//.test(String(event.input.command))) {
      return { block: true, reason: "禁止执行高危递归删除命令" };
    }
  });
}
```

---

## 五、常见故障与恢复速查（Runbook）

碰到跑偏、断连或钩子异常时，别在已经乱掉的现场里继续叠指令，直接按下面几种情况处理：

| 现象 | 常见原因 | 处理步骤 | 注意事项 |
| :--- | :--- | :--- | :--- |
| 改坏文件或上下文污染 | 多轮试错塞满废改动，噪音盖过早期约束 | 小范围改坏直接回退；污染严重就清理工作区后硬清空重开 | Claude Code `/rewind`（双击 `Esc`）**只撤回内置 `Write`/`Edit` 改动，不撤回 Bash 副作用**；凡是 Bash 改过文件或数据库，必须用 `git reset` / `git checkout` 或直接删 worktree 重建 |
| 进程崩溃或 API 超时 | 机器休眠、触发限流或网络抖动 | Codex 跑 `codex exec resume <SESSION_ID>`；DeepAgents 用 `SqliteSaver`/`PostgresSaver` + 原 `thread_id`；Claude Agent SDK 传 `resume` / `resume_session_at`（TS SDK 为 `resumeSessionAt`） | 续跑前先跑 `git status`，防止崩溃瞬间留下写了一半的文件 |
| 陷入死循环（Doom Loop） | 连续 3 轮改同一行并报同一个错 | 靠 `LoopDetectionMiddleware` 或 OpenCode `doom_loop`（`effect: "ask"`）叫停；记完现状后硬清空重开 | 别发“再仔细想想”继续催，原地追问只会越陷越深 |
| 步数或费用失控 | 无人值守任务没设上限，反复跑全量构建 | 先杀进程，补齐 `--max-turns`、`--max-budget-usd`、`recursion_limit` 或 `agents.build.steps` | 所有 `-p` / `exec` 后台脚本必须带预算上限 |
| 安全 Hook 超时失效 | 校验脚本卡死、缺依赖或退出码写错 | 加上 `failClosed: true` 和 `timeout`，核对阻断约定（Claude Code 要求 `exit 2` 且原因写到 `stderr`） | 没配 `failClosed: true` 时，有些工具在钩子超时后会直接放行 |

---

**相关阅读**

- [Agent Harness 工程化笔记 · 目录](/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness 优化指南：上下文预算、Evals 与反作弊](/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/)
- [Claude Code 的超能力引擎：深入理解 Agent Harness](/2026/03/31/ai-tools/claude-code-harness-engineering/)
