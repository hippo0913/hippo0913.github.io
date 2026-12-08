---
title: Google Antigravity（AGY）vs Claude Code 实战选型与双工具协作指南
date: 2026-12-08 12:15:00
updated: 2026-12-08 12:15:00
tags:
  - Antigravity
  - Claude Code
  - 工程化实战
  - 工作流与入门
categories:
  - Antigravity 实战
description: 深度重度使用 Google Antigravity（AGY）与 Claude Code 后的硬核横向对比：从产品形态、Rules/Skills 预算、Hooks 拦截改写、多 Agent 编排到 OS 沙盒的 8 维度拆解，附场景选型决策树与单仓库零冲突共存方案。
cover: /img/antigravity/agy-vs-claude-code-cover.webp
---

站里现在有两套体量接近的实战连载：一套是写完 43 篇的 **Claude Code**（入门精读 + 工程踩坑），另一套是 21 篇的 **Google Antigravity（简称 AGY）**（官方模块拆解 + 本机工程化）。也正因为两个工具我都拿真实仓库长期当主力跑过，后台被问得最多的问题从“怎么装”变成了更现实的一句：

> **Google Antigravity 和 Claude Code 到底选哪一个？手里已经配好一套，值不值得切，或者干脆两个一起用？**

这篇不念官网宣传册，也不做“谁秒杀谁”的口水站队，直接从**日常写代码、带项目、跑长时自动化**的真实体感出发，拆清三件事：

1. **8 个核心工程维度的硬核实测对比**（把容易被宣传语遮住的底层机制差异摊开）；
2. **选型决策树**（什么场景 AGY 更顺手、什么场景 Claude Code 更稳、什么时候双开回报最高）；
3. **单仓库零冲突共存架构**（`AGENTS.md` + `CLAUDE.md`、Skills、MCP 和 Hooks 怎么收拢成单一事实源，避免维护两套配置越改越歪）。

<!-- more -->

---

## 一、8 个核心工程维度硬核对比

两款工具表面上看很像——都有终端 CLI、都支持 MCP、都有 Rules/Skills/Hooks 和多 Agent。但真正把它们放进多仓库、CI 自动化和长上下文任务里跑上几周，底层设计哲学的分叉非常明显：

| 对比维度 | Google Antigravity（AGY） | Claude Code | 实战体感差异 |
| :--- | :--- | :--- | :--- |
| **产品形态与入口** | 四端一体：`agy` CLI + Antigravity 2.0 桌面端 + 独立 IDE + Python SDK，共享同一套配置 | 以 `claude` CLI 为核心，搭配 VS Code / JetBrains 插件、Desktop、Web 与 Remote Control | AGY 桌面端并行看多会话和内置 IDE 的整合度更高；Claude Code 在纯终端轻快感与生态插件广度上成熟度高 |
| **规则发现与预算控制** | 支持 `AGENTS.md` / `GEMINI.md` 与 `.agents/rules/`，单文件上限 **24 KB**，有显式 **20,000 Token 预算与降级机制** | 以 `CLAUDE.md`（全局/项目/子目录）+ `.claude/rules/` 为核心，支持 `@path` 引用与自动记忆 | AGY 对“规则写太长撑爆上下文”有硬护栏；Claude Code 写法更自由，但规则一胖就容易稀释注意力 |
| **Skills 与命令加载** | `SKILL.md` 强制完整 YAML frontmatter（缺 `name` 会被丢弃），天然按需渐进披露 | 支持 `.claude/skills/` 与 `.claude/commands/`，兼容无 frontmatter 写法，社区现成技能包极多 | Claude Code 上手容错更高；AGY 校验更严，反而逼着团队把触发描述写规范 |
| **Hooks 拦截与改写** | `hooks.json` 支持 `PreToolUse` / `PostToolUse` / `Stop` 等事件，支持直接 **`overwrite` 改写工具参数** 与 `continuationActive` 防死循环 | `settings.json` 定义命令钩子，通过退出码与 JSON 输出做阻断、上下文注入与收尾校验 | AGY 的参数原位改写（如自动补安全旗标）很顺手；Claude Code 的钩子契约简洁，社区样板最多 |
| **多 Agent 编排** | 三层阶梯：`Subagents`（轻量委派）+ `/swarm`（共享看板多角色协作）+ `run_workflow`（Python 编排脚本），支持 `inherit`/`branch`/`share` 工作区隔离 | 内置 `Agent` / 自定义 `.claude/agents/` 子代理，支持 `isolation: "worktree"` 隔离与后台运行 | 常规并行拆分两边都很强；涉及**代码化编排**（扇出/归并/多阶段流水线）时 AGY 的 `run_workflow` 和 `/swarm` 优势明显 |
| **定时与后台自动化** | 内置 `/schedule`（一次性定时器 + Cron）与 `sidecar.json` 后台常驻服务，另配无头 `agy -p` | 内置 `/loop` 与 Scheduled Tasks、无头 `claude -p`，加上官方 GitHub Actions / GitLab CI 模板 | AGY 适合在会话内顺手挂异步等待与 Sidecar；Claude Code 的 CI/CD 官方集成模板开箱即用 |
| **安全沙盒与权限引擎** | `Deny > Ask > Allow` 规则树 + 原生 OS 终端沙盒（默认隔离网络与工作区外读写，单条命令按需 `BypassSandbox`） | 精细权限白名单/黑名单 + 多级权限模式（Default / Plan / AcceptEdits / Bypass）+ 沙盒模式 | AGY 的“默认沙盒自动跑、仅单条命令提权”在连续自动化时确认弹窗更少；Claude Code 的权限粒度在团队审计里非常直观 |
| **二次开发与可编程接口** | 官方 `google-antigravity` 异步 Python SDK，可直接流式消费 `thoughts` 与强类型 `tool_calls` 做断言 | Claude Agent SDK + `claude -p --output-format stream-json` | 如果要把 Agent 嵌进内部评测或服务编排，AGY 的强类型 `tool_calls` 流很省胶水代码 |

{% note info %}
**先别把“迁移”和“选型”混为一谈**：如果你已经决定从 Claude Code / Cursor 单向迁到 AGY，具体文件映射表、工具名转换坑和 `migrate-agent-settings` 四步可逆迁移流程，已经在 [Python SDK 二次开发与 Claude Code 完整迁移对照](/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) 写全了；本文重点解决“怎么选”和“怎么同时用好”。
{% endnote %}

---

## 二、实战选型决策树：什么时候该用谁？

与其纠结“谁综合分更高”，不如直接按你手上这周最重的工作流类型做切分：

{% mermaid %}
flowchart TD
    START["明确当前主战场"] --> Q1{"核心需求是多会话并发 /<br/>Python 工作流编排 / 原生沙盒长跑?"}
    Q1 -->|"是"| AGY["主力选 Google Antigravity（AGY）<br/>配合 /swarm · run_workflow · 2.0 桌面端"]
    Q1 -->|"否"| Q2{"核心需求是深度单仓代码重构 /<br/>极速 CLI 交互 / 现成 GitHub Actions CI?"}
    Q2 -->|"是"| CC["主力选 Claude Code<br/>配合 CLAUDE.md · Worktree Subagents · CI 模板"]
    Q2 -->|"否"| Q3{"团队成员习惯不同，或需要<br/>双模型交叉审查 / 配额互补?"}
    Q3 -->|"是"| DUAL["单仓库双工具共存架构<br/>共享核心规范 + 薄适配器 + 交叉 Review"]
    Q3 -->|"否"| TRIAL["先在单一仓库各跑 3 天真实需求<br/>按改对率与人工打断次数拍板"]
{% endmermaid %}

### 1. 优先把 Google Antigravity（AGY）当主力的 4 种场景

- **需要长时间无人值守跑闭环**：比如改完代码自动构建、推线上、挂 `/schedule` 盯 GitHub Actions 并在部署后拉起 Chrome DevTools 验收。AGY 的终端默认沙盒能把 90% 的只读与本地构建命令无弹窗放行，人不用守在屏幕前点确认。
- **重度多 Agent / 流水线编排**：比如一次性把一篇长文并行翻译成 6 种语言并跑统一质检，或者用 `run_workflow` 对几十个模块做扇出审计并聚合报告。
- **同时盯着多个项目与多端入口**：Antigravity 2.0 桌面端 + Remote Control + 独立 IDE 共用一份 `~/.gemini/config/`，从终端切到桌面看并行会话状态很连贯。
- **要把 Agent 接进 Python 自动化评测**：直接用 `google-antigravity` SDK 断言 `tool_calls` 边界，比自己解析 CLI stdout 稳得多。

### 2. 优先把 Claude Code 当主力的 4 种场景

- **复杂老代码库的深度推理与大块重构**：面对跨几十个文件的业务逻辑梳理、隐蔽并发 Bug 定位或一次性架构大改，Claude 模型在边界条件拿捏和代码审慎度上依然是第一梯队。
- **纯终端极简主义 + 社区现成生态**：已经在团队里跑熟 `CLAUDE.md`、现成的社区 Skills 与官方 `claude-code-action`（GitHub PR 自动 Review / 修复），没有必要为了换工具而推翻现有流水线。
- **精细化交互节奏**：习惯在终端里小步快跑、频繁用 Plan Mode 讨论设计再放手执行，Claude Code 的节奏非常跟手。
- **CI/CD 原生挂接**：GitHub Actions、GitLab CI 与 Slack 联动文档齐备，团队落地阻力最小。

### 3. 什么时候直接“双开共存”最划算？

当你的日常开发已经重度依赖 AI 编码时，单一工具往往会撞上两个天花板：**配额/速率限制**与**单一模型的思维盲区**。把一个当主力施工、另一个当独立审查员与配额备份，往往比把某一个调教到 100 分的边际收益高得多。

---

## 三、单仓库零冲突共存架构（Single Source of Truth）

很多人双开两周后放弃，原因只有一个：**仓库里同时躺着 `AGENTS.md`、`CLAUDE.md`、`.agents/skills/`、`.claude/skills/` 和两份 Hooks，改了一边忘改另一边，规则越飘越远。**

解决配置漂移的核心原则就一句话：**业务规范与脚本只写一份（Single Source of Truth），工具专属目录只做薄适配层。**

{% mermaid %}
flowchart LR
    SSOT["仓库单一事实源<br/>docs/ai-conventions.md<br/>scripts/guard-check.py"] --> AGY_ADAPT["AGY 适配层<br/>AGENTS.md（索引引用）<br/>.agents/hooks.json<br/>.agents/skills/"]
    SSOT --> CC_ADAPT["Claude Code 适配层<br/>CLAUDE.md（@docs/ai-conventions.md）<br/>.claude/settings.json<br/>.claude/skills/"]
    AGY_ADAPT --> RUNTIME_A["agy CLI / 2.0 / IDE"]
    CC_ADAPT --> RUNTIME_C["claude CLI / VS Code / CI"]
{% endmermaid %}

### 1. 推荐的仓库目录布局

在团队仓库根目录按下面这样分层，所有共享逻辑都落在工具无关的路径里：

```text
your-repo/
├── docs/
│   └── ai-conventions.md          # 唯一事实源：架构边界、测试命令、提交规范、禁区
├── scripts/
│   └── ai-guard.py                # 工具无关的校验脚本（识别双协议 stdin JSON）
├── AGENTS.md                      # AGY 入口（控制在 2~4 KB，指向核心规范）
├── CLAUDE.md                      # Claude Code 入口（用 @docs/ai-conventions.md 引入）
├── .agents/
│   ├── rules/                     # AGY 按路径 glob 触发的细粒度规则
│   ├── skills/                    # 规范写好 YAML frontmatter 的共享 Skill 源目录
│   └── hooks.json                 # AGY 生命周期钩子，调用 scripts/ai-guard.py
└── .claude/
    ├── skills -> ../.agents/skills  # 或 CI 校验同步，避免维护两套 SKILL.md
    └── settings.json              # Claude Code 钩子与权限，同样调用 scripts/ai-guard.py
```

### 2. `AGENTS.md` 与 `CLAUDE.md` 的薄适配器写法

**不要把 300 行规范复制粘贴到两个文件里。** 把共性约束全部写进 `docs/ai-conventions.md`，两端入口各自只保留 15~30 行差异化指令：

- **`CLAUDE.md` 示例**（利用 Claude Code 原生 `@` 文件展开能力）：

```markdown
# Project Instructions (Claude Code)

@docs/ai-conventions.md

## Claude Code Specific
- 修改核心模块前先切入 Plan Mode 对齐影响面。
- 并行调研或独立重构子任务优先使用 `isolation: "worktree"` 子代理。
```

- **`AGENTS.md` 示例**（遵循 AGY 24 KB 单文件上限与精简预算原则）：

```markdown
# Project Instructions (Antigravity)

本项目所有架构约束、测试命令与发布禁区统一维护在 `docs/ai-conventions.md`；
执行任何修改或发布任务前，先读取该文件并以其中约定为准。

## Antigravity Specific
- 优先在默认终端沙盒中执行构建与测试，仅网络/鉴权单条命令申请提权。
- 涉及多文件扇出审计或批量改写时，优先使用 Subagents 或 `run_workflow`。
```

{% note warning %}
**一个高频暗坑**：不要在 `AGENTS.md` 或 `CLAUDE.md` 里写死对方专属的工具名（例如“必须调用 `Bash` 工具”或“必须使用 `run_command`”）。规则里只描述**工程意图与验证命令**（例如“提交前必须运行 `pytest tests/unit` 并确认退出码为 0”），具体调哪个工具留给各自运行时决定。
{% endnote %}

### 3. Skills 复用与 MCP 懒加载防爆上下文

- **Skills 只维护一份，按更严的格式写**：AGY 要求 `SKILL.md` 必须有完整的 YAML frontmatter（且 `name` 与目录名完全一致、`description` 非空），而 Claude Code 向下兼容这套格式。因此**统一以 AGY 规范编写 `SKILL.md`**，放进 `.agents/skills/`，再通过软链接或同步脚本暴露给 `.claude/skills/`，就能一稿双用。
- **MCP 按需启用，绝不全量常驻**：两边都最怕把十几个 MCP Server 的上百个工具 Schema 全塞进首轮上下文。只把每天必用的 1~2 个通用 MCP 留在全局，项目专用的数据库/监控/浏览器 MCP 放到仓库级配置或按懒加载代理按需唤醒（具体做法可看 [MCP 懒加载代理与 Chrome 会话标签组](/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)）。

### 4. 一份脚本同时承接两边 Hooks 的“双协议”技巧

AGY 和 Claude Code 的 Hook 都是通过 `stdin` 传 JSON，但字段命名和工具名略有差异（例如命令工具一边叫 `run_command`，一边叫 `Bash`）。在 `scripts/ai-guard.py` 入口做一层 10 行适配器，就能一套门禁逻辑管住两个工具：

```python
import json
import sys

def normalize_hook_event(raw: dict) -> tuple[str, str]:
    """统一提取 (逻辑动作类型, 命令或目标路径)，兼容 AGY 与 Claude Code。"""
    tool = raw.get("tool_name") or raw.get("tool") or ""
    tool_input = raw.get("tool_input") or raw.get("input") or {}

    if tool in ("run_command", "Bash"):
        cmd = tool_input.get("CommandLine") or tool_input.get("command") or ""
        return "shell", cmd
    if tool in ("edit_file", "write_file", "Edit", "Write", "MultiEdit"):
        target = tool_input.get("Path") or tool_input.get("file_path") or ""
        return "file_write", target
    return "other", ""

if __name__ == "__main__":
    payload = json.load(sys.stdin)
    kind, value = normalize_hook_event(payload)
    # 下面写统一的阻断逻辑：例如禁止直接 push --force 或改动 .env 凭据
    if kind == "shell" and "git push" in value and "--force" in value:
        print("Blocked: force-push is forbidden by project policy.", file=sys.stderr)
        sys.exit(2)
```

这套双协议思路在真实项目里非常省心，详细落地案例（含 AST 级代码检查和只读数据库防线）可以参考 [项目级 `.agent/` 隔离、双协议 Hooks 与只读插件](/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)。

---

## 四、双工具日常协同的 3 套高收益打法

真正让 1 + 1 > 2 的，不是“今天用 A、明天换 B”，而是让两个工具在同一条交付链路里扮演不同角色：

### 打法 1：交叉 Code Review（消除单模型盲区）

同一个模型自己写完代码再自己 Review，很容易沿着刚才的思维惯性把边界 Bug 放过去。实战里最简单有效的做法是：
- **施工方**（比如 AGY 或 Claude Code）在独立分支完成实现与单测；
- **审查方**（换另一款工具，开启只读模式或 Review Skill）直接读 `git diff master...HEAD`，专门抓逻辑漏洞、并发竞态、回滚风险与过度设计；
- 审查意见回喂给施工方收敛修复。

这一步往往只需要 2~3 分钟，却能稳定拦掉不少“单测全绿但线上会踩雷”的边界缺陷。

### 打法 2：长时流水线交给 AGY，复杂核心重构交给 Claude Code

- **AGY 承接工程交付链**：本地构建 → 自动化批量改写/多语种翻译 → 提交推送 → `/schedule` 盯 CI 状态 → Chrome DevTools 真机验收。靠默认沙盒 + 多 Agent 并行，把琐碎但耗时的环节压到全自动。
- **Claude Code 承接高密度设计攻坚**：需求模糊时的方案权衡、遗留大模块的渐进式重构、核心算法与数据结构重设计。

### 打法 3：配额错峰与故障无缝兜底

重度使用时，单个平台偶尔会遇到高峰限流、模型容量抖动或长会话上下文老化。因为仓库已经按第三节做好了**单一事实源（`docs/ai-conventions.md` + 共享 Skills + 双协议 Hooks）**，遇到限流时直接 `git status` 检查工作区干净度，切到另一个工具读取同一份计划文档就能无缝续跑，完全不用重新交代一遍项目规矩。

---

## 五、总结与站内一站式延伸阅读

一句话收口：

- **只选一个起步**：偏爱**多端整合、默认沙盒长跑、多 Agent 与 Python 编排**，先上 **Google Antigravity（AGY）**；偏爱**纯终端深度重构、成熟社区生态与官方 CI 模板**，先上 **Claude Code**。
- **长期重度开发**：别做单选题，花 20 分钟把仓库改造成 **`docs/ai-conventions.md` 单一事实源 + 薄适配器 + 双协议 Hooks**，把两款工具变成互为审查员与兜底备份的组合拳。

想继续把某一边用透，可以直接按需跳进站内对应的完整体系：

- **Google Antigravity 主线（15 篇）**：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- **AGY 工程化进阶（6 篇）**：[Google Antigravity（AGY）工程化实战 · 目录](/2026/11/28/antigravity/antigravity-advanced-series-index/)
- **AGY 高频速查**：[Google Antigravity（AGY）高频实战 FAQ：安装登录、/fork、Browser Extension 与多会话避坑](/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- **从 Claude Code 单向迁移**：[Python SDK 二次开发与 Claude Code 完整迁移对照](/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)
- **Claude Code 主线（32 篇）**：[Claude Code 从入门到上手 · 目录](/2026/03/12/ai-tools/claude-code-series-index/)
- **Claude Code 进阶实战（11 篇）**：[Claude Code 实战进阶 · 目录](/2026/04/07/ai-tools/claude-code-advanced-series-index/)
