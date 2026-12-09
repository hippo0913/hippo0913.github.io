---
title: Google Antigravity（AGY）是什么？四入口选型、目录架构与上手指南
date: 2026-11-28 16:10:00
updated: 2026-11-28 16:15:00
tags:
  - Antigravity
  - Gemini
  - 工作流与入门
categories:
  - Antigravity 实战
series: antigravity
series_index: 1
description: Google Antigravity（AGY）是 Google AI 编程 Agent：拆解 CLI、桌面端、IDE 与 SDK 四入口选型、.agents 目录及 Claude Code 对照。
cover: /img/antigravity/01-overview-cover.webp
---

**Google Antigravity（简称 AGY）**是 Google 推出的多形态 AI 编程 Agent 套件，提供 `agy` CLI、Antigravity 2.0 桌面端、Antigravity IDE 与 Python SDK 四个入口，底层共用同一套工具调用、沙盒权限和 `.agents/` 扩展体系。

刚开始上手 AGY，最容易让人发懵的通常不是“怎么对话”，而是这四件事：

1. 官方一口气给了四个东西（CLI、2.0 桌面端、IDE、Python SDK），日常到底该开哪个？
2. 配置文件为什么分在 `.agents/`、`~/.gemini/config/`、`~/.gemini/antigravity-cli/` 好几个地方？
3. Rules、Skills、Hooks、MCP、Plugins 一大堆概念，第一天到底要先配哪几个？
4. 跑命令时动不动提到 Sandbox（沙盒）和审批规则，它到底拦什么、放什么？

这篇把这四个问题一次理顺。不堆概念，只讲用得上的结构、取舍和实测命令。

<!-- more -->

---

## 一、四个入口，共用一套底层

Antigravity 比较省心的一点在于，它的四个形态底下是同一套 Agent 执行内核（负责调工具、管上下文、跑沙盒、加载扩展），配置也是通的。先看整体分层：

![Google Antigravity（AGY）四层结构总览](/img/antigravity/01-ecosystem-architecture.webp)

具体到每天怎么选这四个入口，其实分工很明确：

| 入口 | 它干嘛的 | 什么时候用它 |
| :--- | :--- | :--- |
| **`agy` CLI** | 终端里的命令行主力，支持交互 TUI 和 `-p` 非交互模式 | **日常写代码、SSH 连服务器、写 CI 脚本**。启动最快，本系列以它为主 |
| **Antigravity 2.0** | 独立 Electron 桌面端，自带多项目切换、定时任务和右侧辅助面板 | **同时盯好几个仓库**，或者需要看后台 Subagents、Artifacts、终端列表时 |
| **Antigravity IDE** | 基于 VS Code 改的 AI-First 编辑器 | 习惯边写边 **Tab 补全**（含跨行 diff 预测）和 **`Cmd+I` 选中局部改代码** |
| **Python SDK** | `pip install google-antigravity`，代码里起异步 Agent | 批量跑代码审查、自动化评测，或要在程序里拦截 `thoughts` / `tool_calls` |

**我的建议**：第一天别四个全装全学。平时习惯终端和 Vim/VS Code 的，直接装 `agy` CLI 跑起来就够了；后面有并行多项目需求再开 Antigravity 2.0——项目里的 `.agents/` 和全局 `~/.gemini/config/` 两边自动通用，不用重复配。

---

## 二、怎么用才不容易翻车：先 `/plan`，再改代码

用终端 Agent 写代码，最常见的翻车方式是：丢过去一句大需求，它二话不说改了十几个文件，跑完发现思路从第一步就偏了，还得 `git reset` 重来。

Antigravity 把复杂任务拆成了 **探索 → 规划 → 执行 → 验证** 四步，核心抓手就是内置的 `/plan` 模式和 **Artifacts（过程文档，比如方案书 `implementation_plan.md` 和验收记录 `walkthrough.md`）**：

{% mermaid %}
flowchart TD
    U["1. 提需求"] --> E["2. 探索：先读代码和配置，不直接改文件"]
    E --> P["3. /plan 规划：输出 Implementation Plan 文档"]
    P --> R{"4. 人工看方案"}
    R -- "方向不对 / 补约束" --> P
    R -- "确认没问题" --> X["5. 执行：改代码 + 沙盒里跑命令"]
    X --> V{"6. 本地验证：跑单测 / 构建 / 看页面"}
    V -- "有报错，继续修" --> X
    V -- "验证通过" --> W["7. 输出 Walkthrough 总结"]
{% endmermaid %}

实际用下来，有两个习惯比写长 Prompt 管用得多：

1. **改动超过 3 个文件，先敲 `/plan`**：让它把打算动哪些文件、怎么改、怎么验证先写出来。方案里改一句话，比回滚一坨代码省事十倍。
2. **明确告诉它“跑什么命令算过”**：比如“改完跑 `pytest tests/api/`”或“跑 `yarn build` 确认没报错”。只要有本地可执行的验证命令，Agent 自己就能把大部分低级语法和回归问题闭环修掉。

---

## 三、定制化目录怎么分？第一天该配哪些？

第一次翻 Antigravity 文档，最容易晕的就是目录位置。先把路径记死，后面就不会乱：

- **项目级（提交进 Git，团队共用）**：仓库里的 `AGENTS.md` / `GEMINI.md`，以及 `.agents/` 目录（也兼容 `.agent/`、`_agents/`、`_agent/`）。Agent 会从当前工作目录一路往上找到 Git 根目录，沿途规则自动合并去重。
- **本机全局（所有项目共用）**：`~/.gemini/config/`（放全局 Rules、Skills、Hooks、MCP、Plugins）。
- **CLI 自身设置**：`~/.gemini/antigravity-cli/settings.json`（模型、权限、终端行为等）。

同名配置发生冲突时，优先级是：**当前项目目录 > 项目 `skills.json`/`plugins.json` 显式声明 > 本机全局 `~/.gemini/config/` > 内置默认**。

### 六种扩展机制，不要一上来全配

| 机制 | 放哪 / 文件名 | 什么时候加载 | 实际用途 |
| :--- | :--- | :--- | :--- |
| **Rules** | `AGENTS.md` / `GEMINI.md` | 自动发现；单文件上限 `24 KB`，共享 `20,000 tokens` 预算（超限自动降级成路径指针按需读） | 写项目目录说明、代码风格、沟通语言、禁止踩的红线 |
| **Skills** | `.agents/skills/<name>/SKILL.md` | **按需加载**（平时只塞名字和一句简介，命中场景才读全文和 `scripts/`） | 封装固定 SOP，比如发版检查、写单测、提 PR |
| **Hooks** | `.agents/hooks.json` | 在 6 个生命周期节点由代码强制执行（`SessionStart` / `PreToolUse` / `PostToolUse` / `PreInvocation` / `PostInvocation` / `Stop`） | 拦危险命令、改完代码自动跑 lint、改写工具参数（`overwrite`） |
| **MCP** | `mcp_config.json` | 会话启动连服务，支持本地 **Stdio** 和远程 **Streamable HTTP** | 接数据库、Jira、Chrome DevTools、内部接口 |
| **Plugins** | `.agents/plugins/<name>/plugin.json` | 启用插件时整包加载 | 把上面四样打成一个包，跨项目/跨团队分发 |
| **多 Agent** | Subagents / `/swarm` / `run_workflow` | 遇到调研或大拆解任务时手动或自动触发 | 隔离上下文、并行改多模块，支持 `inherit`/`branch`/`share` 工作区模式 |

面对一个具体需求不知道该放哪，按这张图过一遍就行：

{% mermaid %}
flowchart LR
    Q0["定制需求"] --> Q1{"必须硬拦截?"}
    Q1 -- "是" --> A_HOOK["Hooks<br/>hooks.json"]
    Q1 -- "否" --> Q2{"全会话常驻?"}
    Q2 -- "是" --> A_RULE["Rules<br/>AGENTS.md"]
    Q2 -- "否" --> Q3{"特定流程 / 外部工具?"}
    Q3 -- "流程 SOP" --> A_SKILL["Skills<br/>SKILL.md"]
    Q3 -- "外部服务" --> A_MCP["MCP<br/>mcp_config.json"]
    Q3 -- "并行隔离" --> A_MULTI["Subagents / Swarm"]
    Q3 -- "临时任务" --> A_BASE["直接对话 + /plan"]

    A_HOOK -.->|"团队打包"| A_PLUGIN["Plugin"]
    A_RULE -.-> A_PLUGIN
    A_SKILL -.-> A_PLUGIN
    A_MCP -.-> A_PLUGIN
{% endmermaid %}

**上手取舍**：第一周其实只用管 **Rules（写个简短的 `AGENTS.md`）** 就够了；重复敲过三次以上的流程再抽成 **Skill**；真的遇到模型老忘、或者涉及删库/推代码的硬限制，再上 **Hooks**。没必要第一天就折腾 Plugins 和多 Agent。

---

## 四、沙盒与权限：怎么防止它乱搞，又不至于天天点确认

让 Agent 自己跑 Shell 命令，人最纠结两件事：
- 全放开，怕它顺手 `rm -rf` 或改了项目外的配置；
- 全弹窗确认，它每跑一句 `ls`、`git status` 都要你回车，烦到不想用。

Antigravity 的解法分三层：先过 `PreToolUse` Hook（如果有配），再过权限规则引擎（优先级严格为 **`Deny > Ask > Allow`**），最后把命令扔进操作系统原生的 **Terminal Sandbox**（Linux 用 Kernel Namespaces，macOS 用 Seatbelt `sandbox-exec`）——沙盒里只能动当前工作区和临时缓存，默认断网，所以安全命令可以直接自动跑完，不打扰你；只有需要出沙盒（比如联网安装依赖、SSH 推送、改工作区外文件）时才弹窗问你。

一次命令从模型发起到执行，走的链路如下：

{% mermaid %}
sequenceDiagram
    participant M as Gemini Agent
    participant H as PreToolUse Hook
    participant P as 权限引擎<br/>(Deny > Ask > Allow)
    participant S as Terminal Sandbox<br/>(Namespace / Seatbelt)
    participant U as 你

    M->>H: 请求执行 run_command
    alt Hook 返回 deny
        H-->>M: 直接拦下并附原因
    else Hook 放行或 overwrite 改写参数
        H->>P: 校验命令、路径与网络策略
        alt 命中 Deny
            P-->>M: 拒绝执行
        else 命中 Allow 或沙盒内自动放行
            P->>S: 在隔离沙盒里跑命令
            S-->>M: 返回输出和退出码
        else 命中 Ask 或需要沙盒外权限
            P->>U: 弹审批（可按命令前缀 Always Allow）
            U-->>P: 批准 / 拒绝
            P-->>M: 执行或返回拒绝
        end
    end
{% endmermaid %}

预设模式有四档：**Default**（默认推荐：沙盒内自动跑，出沙盒询问）、**Auto**（常见可逆命令沙盒外也自动放行）、**Request Review**（关沙盒、逐条确认）、**Turbo**（全放行）。全局设成 Default，再针对个别信任仓库单独覆写，用起来最舒服。

---

## 五、`agy` CLI 实测：日常真正会敲的命令

下面是本机 Linux 环境实测 `agy v1.5.18` 的完整 `agy --version` 和 `agy --help` 输出：

![本机 agy v1.5.18 真实终端输出](/img/antigravity/01-agy-cli-help.webp)

参数看着不少，但日常真正高频用到的就下面这几组：

### 1. 日常启动和续聊

```bash
# 在项目根目录启动
agy

# 继续上一次对话（--continue 的缩写）
agy -c

# 按会话 ID 恢复历史对话
agy -r <conversation-id>

# 启动直接进规划模式，把推理档位调高
agy --mode plan --effort high

# 顺手把关联仓库也挂进上下文（可以写多个）
agy --add-dir ../shared-proto
```

### 2. 写脚本或接进 CI（非交互模式）

```bash
# 单次跑完直接输出结果，不进交互界面
agy -p "检查当前分支相对 main 的改动，列出可能的回归风险"

# 强制按 JSON Schema 返回，方便后面用 jq 或脚本解析
agy -p "检查 package.json 依赖风险" \
  --output-format json \
  --json-schema ./audit-schema.json
```

### 3. 进到 TUI 里最顺手的几个按键/斜杠命令

- `@`：补全文件路径、目录、历史会话、规则或 MCP 工具。直接 `@src/router.ts` 比复制粘贴省 Token 也准确得多。
- `!`：开头加 `!` 直接跑本地命令（比如 `!git status`），不用切窗口。
- `/plan`：先出方案文档，你看完点通过再动手改代码。
- `/diff`：在终端里直接看改动对比。
- `/compact`：会话聊长了主动压缩一下上下文。
- `/rewind` / `/fork`：走歪了直接回退，或者从当前节点分叉出新会话试另一种方案。

### 4. 管理扩展的子命令

```bash
agy mcp list        # 看当前连了哪些 MCP 服务
agy plugin list     # 看已装插件和启停状态
agy models          # 看可用模型
agy agents          # 看自定义 Agent 列表
```

---

## 六、如果你用过 Claude Code，直接看这张对照表

之前用过 Claude Code 的话，概念基本都能一一对上，不用从头记：

| 东西 | Claude Code | Antigravity（AGY） | 实际用起来的差别 |
| :--- | :--- | :--- | :--- |
| 项目规则 | `CLAUDE.md` | `AGENTS.md` / `GEMINI.md` | AGY 从当前目录一路向上合并，且规则有独立 20k Token 预算 |
| 项目定制目录 | `.claude/` | `.agents/`（兼容 `.agent/`） | Rules / Skills / Hooks / Plugins 全放里面 |
| 全局配置 | `~/.claude/` | `~/.gemini/config/`（扩展）<br/>`~/.gemini/antigravity-cli/`（CLI） | 扩展目录在 CLI / 2.0 / IDE 之间共享 |
| Skills | `.claude/skills/*/SKILL.md` | `.agents/skills/*/SKILL.md` | 写法几乎一致，都是渐进式按需加载 |
| Hooks | `.claude/settings.json` 里配 | `.agents/hooks.json` | AGY 多了 `PreInvocation` / `PostInvocation` 和参数 `overwrite` |
| MCP 配置 | `.mcp.json` / `settings.json` | `~/.gemini/config/mcp_config.json` 或放插件里 | 支持 Stdio 和 Streamable HTTP（不支持旧版独立 SSE） |
| 插件兼容 | `.claude-plugin/plugin.json` | `plugins/<name>/plugin.json` | **`agy plugin import`（本地迁移）与 `install`（市场/仓库安装）支持导入 Claude Code 扩展** |
| 多 Agent | Subagents / Teams | Subagents + `/swarm` + `run_workflow` | 原生支持 `inherit`/`branch`/`share` 工作区和 Python 编排脚本 |

有两个刚切过来最容易踩的坑先提一句：
1. AGY 的 Hook 输入输出 JSON 键名全是 **camelCase**（比如 `conversationId`、`transcriptPath`、`toolCall`），别按 snake_case 去取字段；
2. 原生 Antigravity 插件的 `hooks.json` 必须直接放在插件根目录（`<plugin>/hooks.json`），放 `hooks/` 子目录里运行时不会扫到。

### 新手最常问的 3 个问题

- **Google Antigravity（AGY）到底是什么？** 它是 Google 的官方 AI 编程 Agent 套件，把终端 CLI、2.0 桌面端、AI-First IDE 和 Python SDK 统一在 `.agents/` 与 `~/.gemini/config/` 同一套规则和扩展机制下，支持沙盒执行、MCP、Hooks 与多 Agent 编排。
- **四个入口第一天该装哪一个？** 日常写代码、连 SSH 或跑脚本直接装 `agy` CLI 即可；需要同时管理多个仓库和后台任务时再开 Antigravity 2.0 桌面端，两边配置完全互通，不用重复折腾。
- **从 Claude Code 切过来要重写所有配置吗？** 不用。Rules、Skills 与 Hooks 概念一一对应，且 `agy plugin import` 支持直接导入现成的 Claude Code 插件与扩展。

---

## 系列导航

- 目录：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- 下一篇：[agy CLI 日常工作流与高频命令](/2026/11/28/antigravity/02-agy-cli-daily-workflow/)
