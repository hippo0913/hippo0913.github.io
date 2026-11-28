---
title: 初识 Google Antigravity（AGY）：架构全景、四大形态与核心心智
date: 2026-11-28 16:10:00
updated: 2026-11-28 16:10:00
tags:
  - Antigravity
  - Gemini
  - Agent 架构
categories:
  - Antigravity 实战
series: antigravity
series_index: 1
description: 深入拆解 Google Antigravity（AGY）的四层平台架构、四大产品形态、Reason-and-Act 执行环、定制化扩展体系与安全沙盒，附架构全景图、Mermaid 流程图、CLI 实测截图与 Claude Code 对照表。
cover: /img/antigravity/01-overview-cover.jpg
---

很多开发者第一次接触 **Google Antigravity（简称 AGY）**，最容易产生的疑问是：

> “它到底是一个终端 CLI 工具，还是一个像 VS Code 那样的编辑器？和普通的 AI 代码补全插件有什么本质区别？”

如果你把它简单理解成“又一个聊天写代码工具”，大概只能发挥它不到 20% 的能力。

这篇文章作为《Google Antigravity（AGY）深度实战指南》的第 1 篇，不急着一上来就背几十个参数，而是先帮你把 **Antigravity 的整体架构图景、四大形态分工、核心工作心智、定制化六件套以及安全底座** 一次看透。读完这篇，你会彻底明白它为什么这样设计，以及第一步该如何上手。

| 你的情况 | 建议重点阅读 |
| :--- | :--- |
| 刚听说 Antigravity，想搞懂定位 | 第一节（架构全景）+ 第二节（核心心智） |
| 想了解它能扩展到什么程度 | 第三节（定制化决策树）+ 第四节（安全沙盒） |
| 准备立刻在终端跑起来 | 第五节（`agy` CLI 实测速览）+ 第七节（10 分钟清单） |
| 之前深度用过 Claude Code | 直接对比第六节（概念迁移对照表） |

<!-- more -->

---

## 一、平台全景：一个内核，四种形态

理解 Google Antigravity，最关键的一句话是：**One Harness, Four Surfaces（一套统一执行内核，四种交互形态）**。

这里的 **Agent Harness（代理执行框架）** 指的是大模型之外的那整套工程基础设施——负责工具调度、上下文管理、规划审批、沙盒隔离、权限控制、规则与插件加载。Antigravity 并没有为 CLI、IDE、桌面端各自拼凑一套互不兼容的逻辑，而是让四种形态共享同一个底层内核与 `~/.gemini/` 配置体系：

![Google Antigravity（AGY）平台四层架构全景图](/img/antigravity/01-ecosystem-architecture.png)

*图 1：Google Antigravity 四层架构全景（点击图片可放大查看细节）*

把这张架构图自上而下拆开，第一层就是我们日常直接接触的**四大产品形态**：

### 1. Antigravity CLI（`agy`）— 轻量极速的终端主力

`agy` 是面向命令行开发者的终端界面（也是本系列的核心主线）。它启动快、贴近 Git 与构建工具链，既支持全屏交互式 TUI（终端用户界面），也支持通过 `-p` / `--print` 配合 `--output-format stream-json` 无头运行在脚本和 CI/CD 流水线里。配置文件统一保存在 `~/.gemini/antigravity-cli/settings.json`。

### 2. Antigravity 2.0 — 面向多任务并行的桌面应用

Antigravity 2.0 是一个独立的 Electron 桌面应用，定位不是“再造一个代码编辑器”，而是**脱离 IDE 的 Agent 指挥中心**：

- 左侧边栏统一管理多个 Projects（项目仓库）、Scheduled Tasks（定时任务/Cron）、Skills & Customizations 与全局/项目级权限；
- 中央 Chat Canvas 支持 `/` 斜杠命令、`@` 上下文引用（文件、历史会话、终端、规则、MCP 工具）与图片/文件拖拽；
- 配套的 **Auxiliary Pane（辅助信息面板）** 可以实时盯住正在后台跑的 Subagents、Background Tasks、Artifacts、Files Changed 与 Terminals。

### 3. Antigravity IDE — AI-First 独立编辑器

基于 VS Code 构建的 AI-First 独立 IDE，把 AI 交互细分成**三种递进模态**：

1. **被动预测（Antigravity Tab）**：不仅补全当前行，还能通过 Supercomplete 给出包含删改的跨行 Diff，甚至支持 `Tab to Jump`（预测下一个跳转位置）和 `Tab to Import`（自动补全导入语句）；
2. **指令式局部编辑（Inline Command，`⌘+I` / `Ctrl+I`）**：选中代码块做精准重构、补注释，改动严格限制在选区范围内；
3. **协作式开发（Sidebar Chat & Agent Mode）**：调用完整 Agent 能力读写文件、运行测试、处理行内 Code Lenses 和编译报错自动修复。

### 4. Antigravity Python SDK — 编程式编排引擎

当你需要把 Agent 能力嵌入自动化测试、批量代码审计或内部工程平台时，官方提供了公开的 Python SDK（`pip install google-antigravity`）。它以异步上下文管理器 `async with Agent(config) as agent` 托管完整生命周期，还能实时流式订阅模型的 `thoughts`（思考过程）与强类型的 `tool_calls`（工具调用事件）。

### 四大形态怎么选？

| 维度 | `agy` CLI | Antigravity 2.0 | Antigravity IDE | Python SDK |
| :--- | :--- | :--- | :--- | :--- |
| **最佳场景** | 终端编码、SSH 远程开发、脚本/CI 自动化 | 多仓库并行调度、可视化监控长任务 | 深度沉浸写代码、细粒度行内补全与 Diff | 工程流水线、自定义评测、批量任务编排 |
| **工作流重心** | 键盘流 + 斜杠命令 | 多会话看板 + 定时巡检 | 编辑器内三模态协作 | 代码编排 + 结构化输出 |
| **配置共享** | 共享 `.agents/` 与 `~/.gemini/config/` | 共享 `.agents/` 与 `~/.gemini/config/` | 自动发现 `.agents/` | 可编程注入能力与规则 |

{% note tip flat %}
**实战建议**：日常主力开发可以用 **`agy` CLI**（或搭配 Antigravity IDE 做精细代码审阅），当你需要同时推进多个仓库的重构或配置定时巡检时，切换到 **Antigravity 2.0**——因为它们底层共用 `.agents/` 项目规则和 `~/.gemini/config/` 全局扩展，切换几乎零成本。
{% endnote %}

---

## 二、核心心智：Reason-and-Act 与「先规划，后执行」

用好 Antigravity 的分水岭，在于把和 AI 的协作心智从 **“问答模式”** 升级为 **“委托与验证模式”**。

### 1. 底层执行环：Reason-and-Act（推理-行动循环）

当你给 `agy` 下达一个工程目标（例如“给文章页增加 Mermaid 支持并验证渲染正常”）时，它并不是盲猜一段代码贴给你，而是进入一个自主闭环：

1. **Reason（推理）**：分析目标、拆解未知信息，决定下一步先看什么文件或跑什么命令；
2. **Act（行动）**：调用只读搜索、文件读取、文件编辑、终端命令、Web 搜索或 MCP 工具；
3. **Observe（观察）**：读取工具返回的真实内容、编译输出或报错堆栈；
4. **Iterate（迭代）**：基于真实反馈修正策略，直到本地验证通过再交付结果。

### 2. 复杂任务的黄金工作流：Explore → Plan → Execute → Verify

官方最佳实践里反复强调一件事：**不要把复杂需求一口气丢给 Agent 让它直接改代码**。Antigravity 为此专门内置了 **`/plan` 规划模式** 与 **Artifacts（结构化产物文档，如 `implementation_plan.md` 和 `walkthrough.md`）**：

{% mermaid %}
flowchart TD
    U["1. 提出需求"] --> E["2. Explore 探索：读代码 / 查配置 / 明确约束"]
    E --> P["3. Plan 规划（/plan）：产出 Implementation Plan Artifact"]
    P --> R{"4. 人工审阅与拍板"}
    R -- "调整方案 / 补充约束" --> P
    R -- "批准执行" --> X["5. Execute 执行：编辑代码 + Sandbox 运行命令"]
    X --> V{"6. Verify 本地验证：测试 / 构建 / 截图检查"}
    V -- "发现报错，迭代修复" --> X
    V -- "全部通过" --> W["7. 交付 Walkthrough：附变更摘要与验证证据"]
{% endmermaid %}

这套流程之所以比“直接开写”稳得多，是因为它锁死了两个最容易翻车的环节：
- **前置对齐**：在改动任何一行业务代码之前，你就能在方案文档里看清它准备改哪些文件、采用什么技术方案、有没有假设错误；
- **本地验证锚点**：只要给 Agent 一个可执行的验证命令（如 `pytest`、`go test ./...`、`yarn build`），它在 Reason-and-Act 循环里就能自己发现并修掉 80% 以上的语法与回归问题。

---

## 三、定制化能力全景：六大扩展机制怎么选？

Antigravity 真正强大之处，在于它可以从“通用编程助手”被定制成“懂你团队架构与红线的专属工程师”。整套定制化系统由**两层发现路径**和**六大核心机制**构成。

### 1. 发现路径与优先级（从高到低）

Antigravity 会自动扫描工作区和本机配置目录，遇到同名项时严格按优先级覆盖：

1. **工作区层级发现（最高优先级）**：从当前工作目录（CWD）一路向上查找到 Git 仓库根目录，加载沿途的 `GEMINI.md`、`AGENTS.md` 以及 `.agents/`（兼容 `.agent/`、`_agents/`、`_agent/`）下的 Rules / Skills / Hooks / Plugins；
2. **工作区显式声明配置**：`.agents/skills.json` 或 `.agents/plugins.json` 中显式注册的路径与继承配置；
3. **本机全局配置**：`~/.gemini/config/`（对本机所有项目生效）；
4. **内置扩展（Built-in）**：应用自带、按名称挂载的内置技能；
5. **全局显式声明配置**：全局 JSON 配置文件中注册的外部路径。

### 2. 六大扩展机制速览

| 机制 | 核心配置文件/目录 | 作用域与加载方式 | 最适合解决什么问题 |
| :--- | :--- | :--- | :--- |
| **Rules** | `AGENTS.md` / `GEMINI.md` | 目录层级自动发现；单文件上限 `24 KB`，共享 `20,000 tokens` 独立预算 | 代码规范、架构约定、沟通语言、禁止触碰的红线 |
| **Skills** | `skills/<name>/SKILL.md` | **Progressive Disclosure（渐进式披露）**：默认只注入名称与简介，命中场景才加载全文与 `scripts/`/`references/` | 团队标准 SOP、复杂发布流程、领域排障手册 |
| **Hooks** | `hooks.json` | 6 大生命周期事件确定性触发（`SessionStart` / `PreToolUse` / `PostToolUse` / `PreInvocation` / `PostInvocation` / `Stop`） | 安全门禁拦截、自动 Lint/格式化、工具参数改写（`overwrite`）、强制校验 |
| **MCP Servers** | `mcp_config.json` | 支持本地 **Stdio** 与远程 **Streamable HTTP** 两种传输协议 | 接入数据库、Jira、Chrome DevTools、知识图谱、内部 API |
| **Plugins** | `plugins/<name>/plugin.json` | 一站式打包 Rules + Skills + Hooks + MCP，带命名空间隔离 | 跨项目、跨团队分发完整能力套件（还支持导入 Claude/Gemini 扩展） |
| **多 Agent 编排** | Subagents / `/swarm` / `run_workflow` | 支持 `inherit` / `branch` / `share` 工作区隔离 | 广度代码调研、大规模并行改造、多角色协作审查 |

### 3. 一图定位：遇到需求该用哪个工具？

面对一个新的提效或管控需求，可以直接顺着下面这棵决策树选型：

{% mermaid %}
flowchart LR
    Q0["新定制需求"] --> Q1{"必须 100% 强制拦截<br/>或自动校验？"}
    Q1 -- "是" --> A_HOOK["Hooks<br/>(hooks.json)"]
    Q1 -- "否" --> Q2{"每次会话常驻规范？"}
    Q2 -- "是" --> A_RULE["Rules<br/>(AGENTS.md / GEMINI.md)"]
    Q2 -- "否" --> Q3{"特定任务按需 SOP？"}
    Q3 -- "是" --> A_SKILL["Skills<br/>(SKILL.md)"]
    Q3 -- "否" --> Q4{"接入外部工具或服务？"}
    Q4 -- "是" --> A_MCP["MCP Servers<br/>(mcp_config.json)"]
    Q4 -- "否" --> Q5{"隔离上下文或并行？"}
    Q5 -- "是" --> A_MULTI["Subagents / Swarm<br/>/ run_workflow"]
    Q5 -- "否" --> A_BASE["基础对话 + /plan"]

    A_HOOK -. "团队共享" .-> A_PLUGIN["Plugins (plugin.json)<br/>+ skills.json / plugins.json"]
    A_RULE -. "团队共享" .-> A_PLUGIN
    A_SKILL -. "团队共享" .-> A_PLUGIN
    A_MCP -. "团队共享" .-> A_PLUGIN
{% endmermaid %}

{% note info flat %}
**为什么 Antigravity 特别强调“渐进式披露”和“独立预算”？**
长对话里最怕上下文被各种说明文档塞满，导致模型注意力稀释。Antigravity 给 Rules 划了独立的 `20,000 tokens` 预算（超预算自动降级为文件路径指针，按需再读），给 Skills 做了元数据摘要加载，从框架层面替你守住了上下文信噪比。
{% endnote %}

---

## 四、安全底座：Terminal Sandbox 与权限规则引擎

放手让 AI 执行终端命令，安全永远是第一道坎。Antigravity 没有把安全寄托在“口头叮嘱模型别乱删文件”上，而是提供了**三道硬护栏**：

1. **`PreToolUse` Hook 前置审计**：在工具真正执行前，脚本可以审查命令参数，返回 `allow`、`deny`、`ask`、`force_ask`，甚至用 `overwrite` 直接改写参数；
2. **统一权限规则引擎（`Deny > Ask > Allow`）**：使用 `action(target)` 语法控制命令、非工作区文件读写和联网域访问，严格遵循 `拒绝 > 询问 > 允许` 优先级；
3. **操作系统级 Terminal Sandbox**：默认开启，在 Linux 上利用内核 **Namespaces**、在 macOS 上利用 **Seatbelt (`sandbox-exec`)**，将命令的文件写入限制在当前工作区与临时缓存内，并默认阻断未经批准的外网访问。

一次终端命令从发起到真正执行的完整判定路径如下：

{% mermaid %}
sequenceDiagram
    participant M as Gemini Agent
    participant H as PreToolUse Hook
    participant P as 权限规则引擎<br/>(Deny > Ask > Allow)
    participant S as OS Terminal Sandbox<br/>(Namespace / Seatbelt)
    participant U as 开发者

    M->>H: 发起 run_command 请求
    alt Hook 返回 deny
        H-->>M: 直接拦截并附带 reason
    else Hook 放行或改写参数 (overwrite)
        H->>P: 校验目标命令与路径/网络策略
        alt 命中 Deny 规则
            P-->>M: 拒绝执行
        else 命中 Allow / 沙盒内自动放行
            P->>S: 在隔离沙盒内执行命令
            S-->>M: 返回标准输出与退出码
        else 命中 Ask 或需沙盒外权限
            P->>U: 弹出审批请求（支持前缀级 Always Allow）
            U-->>P: 批准 / 拒绝
            P-->>M: 按用户决定执行或返回拒绝
        end
    end
{% endmermaid %}

在策略预设上，你可以在全局或单个项目里灵活选择 **Default**（沙盒内自动放行、沙盒外询问）、**Auto**（安全可逆命令自动跑）、**Request Review**（关闭沙盒、逐条确认）或 **Turbo**，既不会每跑一句 `git status` 就疯狂弹窗，又能把破坏性操作牢牢锁在笼子里。

---

## 五、`agy` CLI 实测速览：核心参数与常用模式

纸上得来终觉浅，下面是在本机 Linux 终端实测 `agy v1.5.18` 的真实 `agy --version` 与 `agy --help` 输出截图：

![agy CLI v1.5.18 真实终端帮助输出截图](/img/antigravity/01-agy-cli-help.png)

*图 2：本机 Linux 终端执行 `agy --version` 与 `agy --help` 的完整实测输出（点击可查看大图）*

从实测输出可以看出，`agy` CLI 的命令设计非常克制且高度工程化，日常高频用到的能力可以归为四类：

### 1. 启动与会话控制

```bash
# 在当前项目目录启动交互式 TUI
agy

# 继续最近一次对话（等价于 --continue）
agy -c

# 按会话 ID 恢复指定历史会话
agy -r <conversation-id>

# 启动时直接进入规划模式，并指定更高的推理深度
agy --mode plan --effort high

# 附加额外的关联目录进入工作区上下文（可重复指定）
agy --add-dir ../shared-proto --add-dir ../infra-scripts
```

### 2. 非交互自动化与结构化输出（脚本 / CI 利器）

```bash
# 单次非交互执行（-p / --print）
agy -p "检查当前分支相比 main 的变更，列出潜在回归风险"

# 结合 JSON Schema 强制返回结构化结果，便于下游脚本解析
agy -p "审计 package.json 依赖风险" \
  --output-format json \
  --json-schema ./audit-schema.json

# 开启流式 NDJSON 双向管道模式
cat tasks.ndjson | agy -p --input-format stream-json --output-format stream-json
```

### 3. 交互式 TUI 高频快捷键与斜杠命令

进入 `agy` 交互界面后，有几个顺手到停不下来的快捷键与命令（第 2 篇会逐一展开实操）：

- **`@` 补全**：快速精确引用文件、目录、规则、历史会话或 MCP 工具，避免大段复制粘贴浪费 Token；
- **`!` 前缀**：直接执行本地 Shell 命令（如 `!git status`），输出直观可见；
- **`/plan`**：进入规划模式，先审方案再动代码；
- **`/diff`**：打开交互式 Diff 查看器，逐轮或按提交审查改动；
- **`/compact`**：对话变长时主动压缩上下文生成检查点；
- **`/rewind` / `/fork`**：回退历史步骤，或在当前上下文节点分叉出一条新对话尝试备选方案；
- **`/agents` / `/swarm` / `/boost`**：管理子代理、拉起多 Agent 协作团队或触发深度推理。

### 4. 扩展与生态子命令

```bash
# 管理 MCP 服务器（增删查启停）
agy mcp list

# 管理插件（安装、卸载、启停；也支持导入外部扩展）
agy plugin list

# 查看可用模型与自定义 Agent 列表
agy models
agy agents

# 查看官方更新日志
agy changelog
```

---

## 六、给 Claude Code 老用户的概念迁移对照表

如果你之前读过本站的 Claude Code 系列，或者日常已经在用 Claude Code，下面这张映射表可以帮你 **3 分钟完成心智对齐**，不用重新猜概念：

| 能力维度 | Claude Code | Google Antigravity（AGY） | 关键差异与亮点 |
| :--- | :--- | :--- | :--- |
| **项目常驻规则** | `CLAUDE.md` | `AGENTS.md` / `GEMINI.md` | AGY 支持目录层级向上自动发现 + 独立 20k Token 预算与超限指针降级 |
| **项目定制目录** | `.claude/` | `.agents/`（兼容 `.agent/` 等） | 统一存放 Rules、Skills、Hooks、Plugins 及 `skills.json` / `plugins.json` |
| **全局配置目录** | `~/.claude/` | `~/.gemini/config/`（定制）<br/>`~/.gemini/antigravity-cli/`（CLI） | 定制扩展跨 CLI / 2.0 / IDE 全局复用 |
| **按需技能包** | `.claude/skills/*/SKILL.md` | `.agents/skills/*/SKILL.md` | 结构高度一致，均采用渐进式披露设计 |
| **生命周期钩子** | `.claude/settings.json` 中的 `hooks` | `.agents/hooks.json` | AGY 使用 camelCase JSON 契约，支持 `PreInvocation`/`PostInvocation` 与参数 `overwrite` |
| **MCP 配置** | `.mcp.json` / `settings.json` | `~/.gemini/config/mcp_config.json` 或 Plugin 内置 | 支持 Stdio 与 Streamable HTTP（不支持旧版独立 SSE） |
| **插件打包与兼容** | `.claude-plugin/plugin.json` | `plugins/<name>/plugin.json` | `agy plugin install` **支持直接导入 Claude Code / Gemini CLI 扩展** |
| **多 Agent 编排** | Subagents / Agent Teams | Subagents + `/swarm` + Python `run_workflow` | 原生提供 `inherit`/`branch`/`share` 工作区隔离与代码化 Python 编排 |
| **产品形态覆盖** | CLI / Desktop / IDE 插件 / Web | `agy` CLI + Antigravity 2.0 + 独立 IDE + Python SDK | 独立桌面端 Auxiliary Pane 与原生 Python SDK 是一大特色 |

{% note warning flat %}
**注意一个容易踩的小细节**：Antigravity 的 Hook 输入输出 JSON 字段全部采用 **camelCase**（例如 `conversationId`、`transcriptPath`、`toolCall`），并且原生插件必须把 `hooks.json` 放在插件根目录而非 `hooks/` 子目录下。我们在第 5 篇和第 6 篇会专门拆解这些避坑点。
{% endnote %}

---

## 七、总结与 10 分钟上手清单

回顾这篇文章，你已经掌握了 Google Antigravity（AGY）最底层的四块拼图：

1. **架构上**：一套 Agent Harness 驱动 CLI / 2.0 / IDE / Python SDK 四种形态，规则和插件一处编写、多端共享；
2. **工作流上**：牢记 `Explore → Plan (/plan) → Execute → Verify`，用本地验证命令给 Agent 建立可靠闭环；
3. **扩展上**：用确定性的 Hooks 守红线，用 Rules 管常驻规范，用渐进式 Skills 封装流程，用 Plugins 做团队分发；
4. **安全上**：依托 OS 原生沙盒 + `Deny > Ask > Allow` 权限引擎，让效率与安全可以兼得。

### 推荐你的第一个 10 分钟体验步骤

1. 在终端运行 `agy --version` 确认安装就绪，进到一个有现成单元测试的仓库目录运行 `agy`；
2. 用 `@` 指定一个核心文件，先不改代码，让它解释模块职责并画一份依赖关系；
3. 输入 `/plan`，提一个小改动需求，体验先审实施方案 Artifact、批准后自动修改并跑测试的完整闭环；
4. 改完后输入 `/diff` 审查改动，感受终端内无缝审查的流畅度。

---

## 系列导航

- 📚 **系列目录**：[Google Antigravity（AGY）深度实战指南 · 系列总览](/2026/11/28/antigravity/antigravity-series-index/)
- 👉 **下一篇预告**：`#2 agy CLI 实战入门：配置体系、斜杠命令与日常开发 SOP`（敬请期待）

---

*最后更新：2026-11-28*
