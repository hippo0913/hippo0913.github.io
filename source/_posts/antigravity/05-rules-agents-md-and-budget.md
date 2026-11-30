---
title: Rules：AGENTS.md / GEMINI.md 分层发现与上下文预算
date: 2026-11-28 18:20:00
updated: 2026-11-28 18:20:00
tags:
  - Antigravity
  - Gemini
  - 上下文与规则
categories:
  - Antigravity 实战
series: antigravity
series_index: 5
description: 对齐 Antigravity 官方 rules 手册与本地实测：拆解 AGENTS.md / GEMINI.md / .agents/rules/ 向上遍历规则、触发模式、24 KB 单文件上限与 20,000 Token 预算降级机制，以及多工具仓库共存写法。
cover: /img/antigravity/05-rules-budget-cover.webp
---

很多人给项目写 Agent 规则，第一步就是往仓库根目录丢一个 `AGENTS.md`，然后越写越长：代码风格、Git 规范、前端组件约定、后端迁移脚本、上线检查清单全塞在一个 500 行的文件里。

用一阵就会发现两个很隐蔽的问题：

- **写得越长，末尾越不生效**：单个规则文件超过上限后会被静默截断，放在文件下半截的红线模型根本没读到；
- **每开一条新会话都在白烧上下文**：改两行前端 CSS 时，系统把数据库分库分表规范和发布 Checklist 全灌进 System Prompt，既烧 Token，又分散模型注意力。

Antigravity 的 Rules 系统从一开始就是按**分层发现 + 条件触发 + 独立预算降级**设计的。这篇对齐官方 `rules` 手册与本机 `agy v1.5.19` 实测，把规则怎么找、怎么拆、超预算怎么降级，以及仓库里已有 `CLAUDE.md` 时怎么共存一次讲清楚。

<!-- more -->

![Antigravity Rules 分层发现、触发机制与上下文预算](/img/antigravity/05-rules-discovery-budget.webp)

---

## 一、规则放哪里、按什么顺序加载

Antigravity 不会全盘扫描你的磁盘，而是按固定的目录约定发现规则，主要分三层：

| 层级 | 默认路径 | 生效范围 | 常见用途 |
| :--- | :--- | :--- | :--- |
| 目录级规则 | 任意目录的 `AGENTS.md` / `GEMINI.md` | 所在目录及全部子目录 | 模块专属约定（如 `frontend/`、`migrations/`） |
| 仓库级规则 | `.agents/rules/*.md` 与 `.agents/rules.json` | 所在仓库（支持提交进 Git） | 团队共享规范、按文件类型或场景触发的规则 |
| 全局规则 | `~/.gemini/config/AGENTS.md`（及 `GEMINI.md`、`rules/*.md`） | 本机所有工作区 | 个人偏好（回复语言、代码精简度、通用约束） |

有几个容易踩的目录细节需要留意：

1. **目录名兼容**：仓库级配置目录推荐统一用 `.agents/`，系统同时也向后兼容 `.agent/`、`_agents/` 和 `_agent/`（部分老文档还会写 `~/.gemini/GEMINI.md` 或 `~/.gemini/AGENTS.md`，新版本建议收口到 `~/.gemini/config/` 下）。
2. **向上遍历到仓库根**：假设你的 Git 根目录在 `repo/`，你在 `repo/services/billing/` 下启动 `agy`，系统会从当前工作目录（CWD）一路向上爬到包含 `.git` 的仓库根目录，沿途每一层的 `AGENTS.md`、`GEMINI.md` 和 `.agents/rules/` 都会被收集进来。
3. **跨层叠加、近者优先**：子目录规则不会清空父目录或全局规则，而是叠加生效；只有两条规则直接冲突时，按下面这条优先级顺序裁决（从高到低）：
   1. **工作区目录层级**（越靠近 CWD 的目录优先级越高，一路向上到仓库根）；
   2. **工作区显式声明配置**（如 `.agents/rules.json`、`skills.json`、`plugins.json`）；
   3. **全局自动发现**（`~/.gemini/config/`）；
   4. **内置定制项**（随客户端打包、按名称挂载的内置 Plugin 规则）；
   5. **全局显式声明配置**（全局 JSON 清单里手动注册的路径）。
4. **按真实文件路径去重**：如果同一份规则文件被多条路径扫到（比如做过软链接，或者同时命中了多个触发条件），Antigravity 会按解析后的真实文件路径（realpath）去重，单轮对话里**绝不会重复注入两次**。

整条发现与注入链路可以用下面这张图串起来：

{% mermaid %}
flowchart TD
    S["在 CWD 启动会话"] --> W["从 CWD 向上遍历至 .git 根目录<br/>收集 AGENTS.md / GEMINI.md / .agents/rules/"]
    W --> G["合并全局 ~/.gemini/config/ 与启用插件的规则"]
    G --> D["按真实文件路径去重"]
    D --> T{"检查触发模式"}
    T -- "独立文件 / always_on" --> E["展开 @[label](path) 引用"]
    T -- "model_decision" --> M["仅注入名称与 description<br/>由模型按需决定是否加载"]
    T -- "glob" --> GL["读写命中对应路径时才加载"]
    T -- "manual" --> MN["平时静默，仅在会话中 @ 提及时加载"]
    E --> C{"展开后超过 24,000 bytes？"}
    C -- "是" --> TR["按行边界静默截断至 24 KB 以内"]
    C -- "否" --> B
    TR --> B{"计入 20,000 Token 规则预算<br/>（内置插件规则豁免）"}
    B -- "未超预算" --> IN["完整内联进 System Prompt"]
    B -- "超出预算" --> PT["降级为文件路径指针<br/>模型需要时自行 read_file"]
{% endmermaid %}

---

## 二、两种写法的区别与 4 种触发模式

很多刚上手的人分不清：同样是写 Markdown，什么时候写根目录 `AGENTS.md`，什么时候写 `.agents/rules/*.md`？核心差别就两条——**能不能写 Frontmatter** 和 **要不要按条件触发**。

### 1. 独立 `AGENTS.md` / `GEMINI.md`：简单粗暴、目录内常驻

放在任意目录下的 `AGENTS.md` 或 `GEMINI.md` 是纯 Markdown 文件：

- **不支持 YAML frontmatter**：在顶部写 `trigger: glob` 不会被解析，反而会被当成普通正文喂给模型；
- **始终生效**：只要会话工作目录落在该文件所在目录或其子目录，就会无条件进入常驻规则队列。

它最适合放体量小、几乎每轮对话都要遵守的通用约束，比如仓库基本命令、语言要求、模块边界。

### 2. `.agents/rules/*.md`：模块化拆分 + 4 种触发器

需要把不同领域的规范拆开时，把规则放进 `.agents/rules/`（或全局 `~/.gemini/config/rules/`），每个文件顶部用 YAML frontmatter 指定 `trigger`：

| `trigger` 值 | 必填附加字段 | 触发时机 | 适用场景 |
| :--- | :--- | :--- | :--- |
| `always_on` | 无 | 每轮对话无条件注入 | 仓库级底线规范、安全约定 |
| `model_decision` | `description` | 先只给描述，模型判断相关再读全文 | 排查指南、数据库变更流程、发布规范 |
| `glob` | `globs` | 读写命中路径通配符的文件时自动加载 | 前端样式约定、SQL 迁移规则、测试规范 |
| `manual` | 无 | 默认不注入，仅在输入框 `@` 提及时加载 | 紧急热修 SOP、特定审计清单 |

举两个日常最省 Token 的写法。比如只在改前端组件或样式时才生效的 `glob` 规则（`.agents/rules/frontend-style.md`；注意 AGY 会按绝对路径匹配，因此相对目录前须补 `**/` 前缀）：

```markdown
---
trigger: glob
globs: "**/src/components/**/*.tsx, **/src/styles/**/*.css"
description: 前端组件与样式编写规范
---

# 前端样式约束

- 样式变量统一复用 `src/styles/tokens.css`，不要硬编码十六进制色值。
- 表格第一列固定 `white-space: nowrap`，防止窄屏下标题被拆成单字换行。
```

再比如只有涉及表结构变更时才让模型按需读取的 `model_decision` 规则（`.agents/rules/db-migration.md`）：

```markdown
---
trigger: model_decision
description: 修改数据库表结构、编写或审查 SQL migration 脚本时使用
---

# 数据库迁移约束

- 禁止在单次发布里直接 `DROP COLUMN`，必须先停写一个版本再清理。
- 所有 `ALTER TABLE` 必须附带可回滚的 down script 与影响行数估算。
```

{% note warning %}
**踩坑提醒**：`trigger` 必须严格写成 snake_case（`always_on`、`model_decision`、`glob`、`manual`），并且补齐对应的必填字段（`model_decision` 必须有 `description`，`glob` 必须有 `globs`）。拼错字段名或漏填必填项时，客户端不会弹窗报错，规则会直接被静默跳过。
{% endnote %}

### 3. `@[label](path)` 引用展开与 `rules.json`

如果团队多个模块共用一段 API 错误码约定或风格文档，不用到处复制粘贴。Antigravity 在规则文件里支持 `@[label](path)` 语法：

```markdown
# 后端服务规则

所有接口错误码定义与返回格式严格遵循公共文档：
@[API 错误码规范](../../docs/api-error-codes.md)
```

加载规则时，系统会自动把目标文件的内容**内联展开**到当前规则里。

另外，如果你的共享规则仓库不在默认的 `.agents/rules/` 下（比如放在 monorepo 顶层的 `tools/agent-rules/`），可以在 `.agents/rules.json` 里用与 `skills.json` 相同的清单结构显式声明路径，配合 `entries`、`inherits`、`include_only` 和 `exclude` 做筛选与继承，团队成员 `git pull` 之后直接生效，不用手写拷贝脚本。

---

## 三、两个硬性上限与预算降级机制

理解这一节，才能真正搞懂为什么“把所有规范塞进一个大文件”一定会出问题。官方 `rules` 文档明确定义了两条硬边界：

### 1. 单文件上限：24 KB（24,000 bytes）

- **计算口径**：不是只看当前 `.md` 文件本身的大小，而是**展开所有 `@[label](path)` 引用之后的最终总字节数**。
- **超限行为**：超过 `24,000` 字节后，系统会在**行边界**做静默截断，后面的内容根本不会进入上下文。
- **中文注意**：UTF-8 编码下一个汉字占 3 字节。换算下来，纯中文规则文件写到 **7,500–8,000 字**就已经逼近 24 KB 红线；如果你在里面又用 `@[label](path)` 引了一份 15 KB 的设计文档，主规则末尾大概率已经被切掉了。

发版或提交大改动前，随手用 `wc -c` 扫一眼就能避开截断：

```bash
wc -l -c ~/.gemini/config/AGENTS.md ./AGENTS.md ./.agents/rules/*.md 2>/dev/null
```

### 2. 总预算上限：20,000 Tokens（`defaultRulesBudget`）

把所有常驻规则（全局规则 + 各层目录 `AGENTS.md` / `GEMINI.md` + `trigger: always_on` 规则）加在一起，它们共享一个独立的 **20,000 Token 预算**（`defaultRulesBudget`）。

这里有三个设计细节非常关键：

1. **和 Skills / MCP 预算彻底隔离**：这 20,000 Token 是 Rules 专属配额，不和 Skills、Workflows、Subagents、MCP 工具的定制元数据抢名额。
2. **超预算不是硬丢弃，而是“降级为路径指针”**：当常驻规则总量超过 20,000 Token 时，超出部分的规则不会被直接删掉，而是从“完整内联文本”**降级成一条文件路径指针**放进提示词里。模型知道有这么一份规则文件，需要时自己调 `read_file` 去读。
3. **内置 Plugin 规则豁免计费**：随客户端一起分发的内置插件自带规则（例如内置 `swarm` 插件附带的协作规则）不计入这 20,000 Token 预算，始终完整内联。

{% note info %}
**虽然超预算会降级而不是丢失，但不要指望靠降级兜底。** 一旦你的高频规则被挤成指针，模型每轮都要多花一次思考判断是否需要 `read_file`，不仅多跑一轮工具调用，还很容易在赶进度时直接漏看。实战里建议把**所有常驻规则加起来的体积控制在 3,000–5,000 Token 以内**（中文约 2,000–3,500 字），其余全部拆成 `glob`、`model_decision` 或干脆做成 Skill。
{% endnote %}

---

## 四、本机真实布局与 `CLAUDE.md` 多工具共存实战

光讲规范容易发虚，直接看我这台机器上目前真正在跑的规则体量与目录现状（本机 Linux，`agy v1.5.19`）。

![本机 Rules 目录布局与体量检测实测](/img/antigravity/05-rules-tree-demo.webp)

### 1. 我的全局 `~/.gemini/config/AGENTS.md` 怎么写的

实测 `wc -l -c ~/.gemini/config/AGENTS.md` 的结果是 **82 行、3,473 字节**，只占 24 KB 单文件上限的 14.5%，折合 Token 不到 1,000，对 20,000 Token 预算几乎没有压力。

脱敏后的骨架长这样（只留跨所有项目都成立的行为原则，不夹带任何单一仓库的命令）：

```markdown
# AGENTS.md

## 0. Language & Communication
- 默认使用中文与用户沟通（代码、命令、标识符、报错原文保留英文）。

## 1. Think Before Coding
- 动手前显式列出假设；存在多种理解时先问清楚，不要默默替用户选。

## 2. Simplicity First
- 只做要求范围内的最小改动，不提前抽象，不为不可能发生的场景堆防御代码。

## 3. Surgical Changes
- 只动任务直接相关的代码，不顺手重构旁边没坏的逻辑；自己改动产生的无用导入必须清理。

## 4. Goal-Driven Execution
- 先定义可验证的完成标准（先写复现/测试再修复），多步任务先列简短计划。

## 5. Evidence-First & No Silent Failures
- 声称完成前必须基于刚读过的文件或刚跑过的命令下结论；不吞掉 stderr 或非零退出码。

## 6. Persistent Memory (memory MCP)
- 排查架构或老问题前先查记忆节点；只沉淀跨会话稳定的架构结论与偏好。
```

这种写法的体感很明显：总共 80 来行，没有任何“请写出优雅代码”之类的废话，每一条都能直接对照 diff 检查有没有做到。

### 2. 仓库里已有 `CLAUDE.md` 怎么和 `AGENTS.md` 共存

我这个博客仓库就是一个典型的真实案例：仓库根目录已经有了一份 **163 行、4,972 字节** 的 `CLAUDE.md`（写着 Hexo + Butterfly 规范、Front Matter 字段和常用 `yarn` 命令），之前主要是给 Claude Code 用的；现在日常同时用 `agy` 和 Claude Code，或者团队里有人用 Cursor / Codex / Claude Code / Antigravity 混用，规则文件怎么摆才不会维护两套同步到崩溃？

把三种常见共存方案放一张表里对比：

| 方案 | 具体做法 | 优点 | 缺点与适用场景 |
| :--- | :--- | :--- | :--- |
| 软链接复用 | `AGENTS.md` 作为主文件，`ln -s AGENTS.md CLAUDE.md`（或反向） | 零重复、改一处全工具同步；Antigravity 按 realpath 去重不会重复加载 | Windows 协作者易踩 Git symlink 坑；工具专属指令（如 Claude 专用命令）会互相污染 |
| 公共文档 + 薄入口 | 仓库共用规范放 `docs/agent-guide.md`，`AGENTS.md` 用 `@[仓库规范](docs/agent-guide.md)` 引用，下方补 AGY 专属规则；`CLAUDE.md` 用 `@docs/agent-guide.md` 引用 | 公共部分单点维护，各工具专属差异互不打架，跨平台无软链接问题 | 需注意 `@` 展开后的字节数仍受 24 KB 单文件上限约束（**最推荐给多人混用仓库**） |
| 完全分离 | `CLAUDE.md` 留给 Claude Code，AGY 规则拆到 `.agents/rules/*.md` | 能充分利用 `glob` / `model_decision` 触发器，按文件类型精细加载 | 仓库基本信息若两边各写一份，后续改命令时容易漂移 |

我自己在个人仓库和团队仓库的做法稍有区别：
- **纯 Linux/macOS 个人项目**：核心仓库规则很简单（100 行以内）时，直接以 `AGENTS.md` 为唯一真源，必要时软链到 `CLAUDE.md` 最省心；
- **多人协作或复杂项目**：把公共的架构约定、构建测试命令收进 `docs/agent-common.md`，根目录 `AGENTS.md` 和 `CLAUDE.md` 只做 10 行以内的薄入口，同时把前端、后端、SQL 迁移这类细粒度规范全部拆到 `.agents/rules/*.md` 用 `glob` 触发。

---

## 五、写 Rules 最容易踩的 5 个坑

用 `agy` 写过几个月的规则之后，最常见、也最浪费时间的坑基本集中在这五类：

1. **把多步骤 SOP 塞进 Rule，而不是写成 Skill**
   发版流程、性能压测步骤、工单排查手册这类动辄上百行的“操作步骤”，放进常驻 `AGENTS.md` 就是天天白占 Token。Rule 只放**随时都可能踩线的约束和偏好**；按需执行的多步骤流程直接放 `.agents/skills/<name>/SKILL.md`（下一篇专门讲），平时只占一两行描述，真正要用时才渐进加载。
2. **文件不知不觉超过 24 KB，末尾红线被静默切掉**
   尤其是用了 `@[label](path)` 引用外部长文档时，主文件看着只有 30 行，展开后轻松突破 24,000 字节。只要规则超过 300 行，或者明显感觉模型“总是忘掉写在最下面的那条规矩”，先拿 `wc -c` 量一下文件加引用文档的总字节数。
3. **写满正确但没用的空话**
   像“编写高质量、高可维护性、符合最佳实践的代码”“确保没有安全漏洞”这类句子，对模型行为几乎没有区分度，纯属占预算。有效的 Rule 必须是**可证伪的具体约束**——比如“接口入参校验统一用 `zod`，禁止手写多层 `if (!req.body.x)`”或“不要修改 `migrations/` 下已经合并进 `main` 的历史文件”。
4. **在全局 `~/.gemini/config/AGENTS.md` 里写死项目专属命令**
   把“提交前必须跑 `yarn build`”或“所有测试用 `pytest -n auto`”写进全局规则，等你切去写一个 Go 服务或写文档时，模型就会满仓库找不存在的 `yarn` 或 `pytest`。全局规则只留**与语言、框架、仓库无关的通用工作习惯**，具体命令全部下沉到项目根目录。
5. **把必须 100% 拦死的硬红线只写在 Rule 里**
   Rule 本质上还是 Prompt 层的**软约束**——模型上下文长了、任务复杂了，依然有小概率走神或误判。像“绝对禁止执行 `rm -rf`”“绝对禁止读取 `~/.ssh` 或 `.env`”“绝对禁止直接 `git push --force`”这种不能靠模型自觉兜底的硬红线，不要只靠在 `AGENTS.md` 里打十个感叹号，必须配在 `settings.json` 的 `permissions.deny`、终端沙盒，或者 `.agents/hooks.json` 的 `PreToolUse` 钩子里从执行层直接拦死。

---

## 系列导航

- 目录：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[核心工作流命令：`/plan`、`/learn`、`/goal`、`/grill-me` 与 `/boost`](/2026/11/28/antigravity/04-core-workflow-slash-commands/)
- 下一篇：[Skills：`SKILL.md` 渐进加载与自定义流程包](/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/)
