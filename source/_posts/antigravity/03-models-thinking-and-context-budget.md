---
title: 模型选择、Thinking Levels 与上下文 Token 管理
date: 2026-11-28 18:00:00
updated: 2026-11-28 18:00:00
tags:
  - Antigravity
  - Gemini
  - 上下文与规则
categories:
  - Antigravity 实战
series: antigravity
series_index: 3
description: 对齐 Antigravity 官方 models 与 context-and-tokens 手册：结合本机 agy v1.5.19 实测模型列表，讲清 Gemini/Claude/Orchestrator 选型、Thinking Levels 思考档位、上下文窗口构成、MCP 懒加载以及 /context 与 /compact 实战习惯。
cover: /img/antigravity/03-models-context-cover.webp
---

用 `agy` 跑过两周真实项目，很快会遇到四类典型卡顿：

- 改两行 YAML 也开着最高档思考，等它内部推演三十秒才吐出五十字；
- 从架构设计到批量改测试全程硬扛一个重模型，配额掉得飞快、响应越来越慢；
- 同一条会话聊了三四十轮，前面读过的大日志和废弃方案全堆在窗口里，模型开始顾头不顾尾；
- 一口气接了五六个 MCP 服务，还没正式干活就怀疑上下文已经被工具定义吃满。

这篇结合本机 `agy v1.5.19` 实测输出的模型清单，对齐官方 `models` 与 `context-and-tokens` 手册，把模型选型、Thinking Levels 思考档位、上下文窗口构成，以及日常控 Token 的几个实操习惯摊开讲清楚。

<!-- more -->

![Antigravity 模型选型、思考档位与上下文预算](/img/antigravity/03-models-context-map.webp)

---

## 一、本机 `agy models` 实测：五类模型怎么分

不同账号权益（Free / Pro / Ultra / Gemini Enterprise）能看到的模型列表略有差异，最靠谱的做法是直接在终端敲一次 `agy models`。下面是我本机 `agy v1.5.19` 实测返回的完整可用模型：

![agy models 本机实测输出](/img/antigravity/03-agy-models-demo.webp)

看着有二十多项，其实拆开就五大类，各自定位很清楚：

| 分类 | 本机实测模型 ID | 定位与适用场景 |
| :--- | :--- | :--- |
| Gemini 4 主力线 | `gemini-4-neon-{low,medium,high,xhigh}`<br>`gemini-4-carbon-{low,medium,high}`<br>`gemini-4-argon-{low,medium,high}` | **Neon**：均衡主力，深度推理和响应速度兼顾，支持 `xhigh`<br>**Carbon**：偏重长链路复杂推理、大重构与多 Agent 协同<br>**Argon**：早期推理版本，正逐步由 Neon 替代 |
| Gemini 4 轻量执行 | `gemini-4-hydrogen-{low,medium,high,xhigh}` | 高速执行主力，日常改小代码、跑单测反馈极快，也充当 Orchestrator 的底层执行引擎 |
| Orchestrator 编排 | `gemini-pro-orchestrator-neon`<br>`gemini-pro-orchestrator`（Carbon）<br>`gemini-pro-orchestrator-argon` | **多模型动态编排**：单轮内自动用高阶模型探代码与规划，再切给 Hydrogen 快速改文件、跑验证 |
| Flash 与开源模型 | `gemini-3.8-flash-{low,medium,high}`<br>`gpt-oss-120b-medium` | **Flash**：高吞吐、大窗口，适合 `-p` 脚本与 CI 巡检<br>**GPT-OSS**：固定 `medium` 档的开源选项 |
| Claude 5.5 合作线 | `claude-opus-5-5-{low,medium,high}`<br>`claude-sonnet-5-5-{low,medium,high}` | 第三方模型集成，适合跨模型代码审查、复核复杂设计，或按个人代码风格偏好切换 |

{% note info %}
**注意模型生命周期**：官方模型文档里已明确将 `gemini-3.8-flash`、`gemini-4-argon` 和 `gpt-oss-120b-medium` 这批旧代/过渡模型列为逐步下线计划对象，由 Gemini 4 的 Neon、Carbon、Hydrogen 接棒。写进团队公共 CI 脚本时，建议把 `--model` 抽成环境变量，别把具体版本号硬编码死在十几个脚本里。
{% endnote %}

我自己日常落下来的选型非常朴素：
- **日常主力开发**：`gemini-4-neon-medium` 或 `gemini-pro-orchestrator-neon`。
- **啃硬骨头 / 跨模块重构**：`gemini-4-carbon-high` 或 `gemini-4-neon-xhigh`。
- **小修小补 / 批量改样板代码**：`gemini-4-hydrogen-low` 或 `medium`。
- **跨模型复核**：主线用 Gemini 写完，顺手切一轮 `claude-opus-5-5-high` 或 `claude-sonnet-5-5-high` 做 diff 审查，换个视角往往能揪出盲区。

---

## 二、Thinking Levels（`--effort`）与 Orchestrator 模式

选对模型只是第一步，同样一个 `gemini-4-neon`，开 `low` 还是开 `xhigh`，体感速度、输出质量和 Token 账单差得非常远。

### 1. 四个档位怎么切

在 `agy` 里既可以在启动时通过 `--effort` 或模型名后缀指定，也可以在会话进行中直接敲 `/effort <档位>` 实时调整：

```bash
# 方式一：拆开传 --model 和 --effort
agy --model gemini-4-neon --effort high

# 方式二：直接用 agy models 里带档位后缀的完整 ID
agy --model gemini-4-neon-xhigh --mode plan
```

四个常用档位的边界可以这样划：

| 档位 | 适用任务 | 体感取舍 |
| :--- | :--- | :--- |
| `low` | 改文案、补单测、查配置项、格式化、简单文件查找 | 几乎秒回，思考 Token 极少 |
| `medium` | **默认主力档**，常规功能开发、普通 Bug 修复、接口联调 | 速度与准确度平衡，80% 日常够用 |
| `high` | 根因定位、并发/状态机问题、多文件重构、方案设计 | 先想清楚再动手，减少来回返工 |
| `xhigh` | 极难复现的疑难杂症、底层架构取舍（仅 Neon / Hydrogen 等部分模型支持） | 思考耗时明显拉长，只在值回票价时开 |

顺带提一个官方手册里专门强调的细节：**Gemini 的 `thinking_level` 和 Claude 的 `effort` 缩放的东西不完全一样**。Gemini 的思考档位主要拉长内部隐式推理深度；Claude 系列的 `effort` 则会同时放大整体输出预算与工具调用开销。所以切到 Claude 5.5 跑简单任务时，别顺手挂着 `high` 不放。

### 2. 什么时候直接上 Orchestrator

很多人以为 Orchestrator 只是个“按 Prompt 分类的静态路由器”，其实不是。它会在**同一轮任务内部**来回调度两类模型：

1. 先由高阶规划模型（Neon / Carbon / Argon）做只读探索、拆解步骤、定改法；
2. 规划清楚后，把具体改文件、跑构建、跑单测的活交给速度极快的 `gemini-4-hydrogen` 执行；
3. 如果单测挂了或构建报错，控制权再交回规划模型修正策略，重新验证直到通过。

适合用 Orchestrator 的典型场景是**“中等以上复杂度、但伴随大量机械改文件与反复跑测”**的任务——比如把一个字段改造同步到 15 个文件并跑通全套单测。全用重模型改这 15 个文件又慢又贵，全用轻量模型又容易漏边界条件，Orchestrator 刚好把两头都占了。

{% note warning %}
**Orchestrator 的一个硬限制**：因为 Orchestrator 内部固定管理自己的多模型推理配置，手动设置的 `--effort` 和 `/effort` **不会对 Orchestrator 生效**。当你明确需要手动拉满 `high` 或 `xhigh` 深挖一个底层 Bug 时，直接切回独立的 `gemini-4-neon-xhigh` 或 `gemini-4-carbon-high`。
{% endnote %}

### 3. 单轮临时切模型：`/model <model> <prompt>`

很多时候主线一直用轻量或均衡模型跑得很顺，只是中间突然卡在一个棘手的设计判断上，或者想让另一个模型帮忙审一下刚改完的 diff。

这时候没必要切完主模型再切回来——直接在输入框里带 Prompt 临时调用一轮：

```text
/model claude-opus-5-5-high 审查当前未提交的改动，重点看事务边界和并发竞态有没有隐患
```

这一轮会单独用 `claude-opus-5-5-high` 执行，跑完自动保持你原来的会话默认模型不变。

### 4. 一张图决定怎么选模型与档位

{% mermaid %}
flowchart TD
    S["开始一个任务"] --> Q1{"是否需要复杂推理<br/>或跨多文件改写？"}
    Q1 -- "否：小修小补 / CI 脚本" --> L1["轻量模型 + low / medium<br/>如 gemini-4-hydrogen-low<br/>或 gemini-3.8-flash-low"]
    Q1 -- "是" --> Q2{"是否包含大量机械编辑<br/>与反复编译测试？"}
    Q2 -- "是" --> O1["直接用 Orchestrator<br/>如 gemini-pro-orchestrator-neon<br/>（规划与执行自动分工）"]
    Q2 -- "否" --> Q3{"需要手动拉满思考深度<br/>啃疑难根因或定架构？"}
    Q3 -- "是" --> H1["独立主力模型 + high / xhigh<br/>如 gemini-4-neon-xhigh<br/>或 gemini-4-carbon-high"]
    Q3 -- "否" --> M1["独立主力模型 + medium<br/>如 gemini-4-neon-medium"]
    O1 --> R1{"写完需要换视角做<br/>关键 diff 复核？"}
    H1 --> R1
    M1 --> R1
    R1 -- "是" --> C1["单轮临时切模型<br/>/model claude-opus-5-5-high ..."]
    R1 -- "否" --> E1["保持原模型继续，保住前缀缓存"]
{% endmermaid %}

---

## 三、上下文窗口里到底装了什么

官方 `context-and-tokens` 手册里有一句很贴切的类比：**把上下文窗口当内存（RAM）用，不要当硬盘用**。哪怕模型标称 512K 甚至 1M 窗口，塞进一堆无关日志和过时代码后，注意力照样会被稀释，延迟飙升、回答变飘。

一次常规会话发给模型的上下文，主要由下面五块拼成：

| 组成部分 | 加载方式 | 预算与膨胀控制机制 |
| :--- | :--- | :--- |
| 系统提示与内置工具 | 每次请求常驻前缀 | 官方固定维护，位置最靠前，最利于缓存命中 |
| Always-On Rules | 会话启动自动注入 | 全局 + 项目规则共享 **20,000 Token 预算**（单文件上限 24,000 字节） |
| Skills 索引 | 渐进式披露（按需） | 常驻只放名称与简短触发描述，匹配任务才读 `SKILL.md` 正文 |
| MCP 工具定义 | 默认懒加载（Lazy-loading） | 完整参数 Schema 留在磁盘，仅在调用该工具时按需拉入 |
| 对话历史与工具输出 | 随轮次持续累积 | 真正吃满窗口的大头，靠自动/手动 `/compact` 压成 Checkpoint |

这里面有三个设计是 Antigravity 专门用来替你防膨胀的，搞懂它们就不用瞎焦虑：

### 1. Rules 的 20,000 Token 独立预算与自动降级

你在全局或项目里写的 `AGENTS.md`、`GEMINI.md` 以及 `.agents/rules/*.md`（标记为常驻的规则），并不是无上限往里塞的——它们共享一条 **20,000 Token 的硬预算**，且单个规则文件上限为 **24,000 字节**。

万一团队往仓库里塞了一本几万字的编码规范导致超限，Antigravity 不会直接把窗口撑爆，而是自动把体积最大的规则文件**降级为按需指针（on-demand pointer）**，只在触发条件命中时才读正文。即便如此，还是建议把“每次必守的铁律”留在 Rules 里，把具体流程和长参考手册挪进 Skills。

### 2. Skills 的渐进式披露

每个 Skill（`.agents/skills/<name>/SKILL.md`）平时占用的上下文极小，系统只把它的 `name` 和 `description` 放进目录索引。只有当你提的需求触发了对应技能，Agent 才会去 `read_file` 读完整的 `SKILL.md` 和 `references/`。所以本地装十几个 Skill 基本不会拖慢日常对话。

### 3. MCP 工具的默认懒加载（Lazy-loading）

以前用某些 Agent 客户端最头疼的事，就是配了 GitHub、Jira、Chrome DevTools、数据库四五个 MCP Server，光几十个工具的 JSON Schema 定义就能在第一轮直接吃掉两三万 Token。

Antigravity 默认开启了 **MCP 懒加载**：
- 启动时只把各 MCP Server 下的工具名称列表放进轻量索引；
- 完整的工具参数 Schema 留在本地磁盘（`<appDataDir>/mcp/<serverName>/<toolName>.json`），不占活跃上下文；
- 只有当 Agent 决定使用某个 MCP 工具时，才会按需读取对应的 Schema 并发起调用。

这也是为什么你可以放心挂好几个常用 MCP，而不必每干一个活就去手动开关配置。

---

## 四、控制 Token 消耗的 4 个实操习惯

系统帮你兜住了 Rules、Skills 和 MCP 的底，但真正能把窗口吃穿的，还是日常交互里不断滚雪球的**文件读取、命令输出和长对话历史**。下面四个习惯坚持下来，长会话的稳定度会明显上一个台阶。

### 习惯 1：盯住 `/context` 水位，按里程碑带重点 `/compact`

别等到模型开始忘事、答非所问才想起来清理上下文。

- 随时敲 **`/context`**：它会画出当前会话的 Token 占比视图，能直接看到总容量、各类目分布（对话、工具输出、Rules、Skills、MCP）以及已产生的 Checkpoint 数量。
- **按阶段手动 `/compact`**：每当你刚干完一件相对独立的事（比如“刚排查完根因准备动刀改代码”，或者“模块 A 改完单测全绿，准备改模块 B”），主动压一次。
- **压缩一定要带保留重点**：直接敲光秃秃的 `/compact` 容易把你最在意的约束摘丢，养成顺手补一句的习惯：

```text
/compact 保留 users 表新增字段的迁移约束、已确认的 API 响应格式，以及还未修复的 2 个集成测试路径
```

- **支线小问题用 `/btw`**：干到一半突然想顺嘴问一句“顺便帮我看下 `package.json` 里 Node 版本要求是多少”，别直接插进主线来回拉扯，用 `/btw` 走旁枝问答，避免把无关上下文留在主对话历史里。

### 习惯 2：用 `@` 精准喂文件，别放任模型满仓 grep

同一件事，两种问法的 Token 消耗能差十倍：

- 模糊问法：“帮我查一下登录接口为什么偶尔返回 401” → Agent 往往得先 `grep` 全仓库、读七八个中间件和配置、翻一遍路由表，一轮还没开始改代码就烧掉三四万输入 Token。
- 精准问法：“`@src/auth/jwt.ts` `@src/middleware/session.ts` 刷新 Token 时偶发 401，重点看过期时间判断和并发刷新锁” → 直接锁定两个核心文件，两步定位根因。

遇到报错日志也一样：**只贴关键堆栈和前后 30 行**，或者把完整日志落盘让 Agent 用命令过滤关键词，千万别把两千行构建日志直接整段粘贴进输入框。

### 习惯 3：把跨目录探索扔给只读 Subagent

做大型仓库调研、查某个配置在几十个服务里的引用、或者顺藤摸瓜追一条跨模块调用链时，中途必然会读大量文件、执行十几次搜索——这些中间过程**90% 都是探索噪声**，如果全跑在主会话里，调研还没结束，主窗口就已经半满了。

更干净的做法是直接把探索任务甩给内置的只读 Subagent（如 `research`）：
- Subagent 在自己独立的上下文窗口里随便搜、随便读几十个文件；
- 跑完只把精炼后的**文件清单、行号和结论**回报给主会话；
- 主会话干干净净，只花几百 Token 拿到结论，立刻进入修改阶段。

### 习惯 4：别随便打穿 Prompt Caching 前缀缓存

很多开发者盯着单次输出 Token 省，却没注意真正占账单大头的是**每轮重复送进去的输入前缀**。

翻一下上一篇在 `agy v1.5.19` 上实测 `agy -p ... --output-format json` 拿到的真实 `usage` 数据：

```json
{
  "usage": {
    "input_tokens": 14195,
    "output_tokens": 51,
    "thinking_tokens": 0,
    "cache_read_tokens": 9987,
    "total_tokens": 14246
  }
}
```

哪怕是一次只跑了两步的小任务，14,195 个输入 Token 里也有 **9,987 个直接走了 `cache_read_tokens`（缓存命中率约 70%）**。后端引擎会把“系统提示 + 工具定义 + Rules + 前置对话历史”这一整段稳定前缀缓存在 KV Cache 里，下一轮只要前缀逐字一致，就直接复用，既快又省配额。

反过来，有三种常见手滑操作会**瞬间打穿前缀缓存**，让下一轮把几万 Token 从头重新计算一遍：

1. **在一条长会话里频繁来回切主模型**：不同模型家族的缓存完全不互通；真想让别的模型临时看一眼，用前面提到的 `/model <model> <prompt>` 单轮调用，别把主线切来切去。
2. **会话跑一半反复修改常驻 Rules 文件**：Rules 位于整个请求的最前端，前缀开头只要改动一个字节，后面的历史缓存全部失效。改完 Rules 最好直接开新会话生效。
3. **聊两轮就强迫症式地 `/compact`**：压缩会重写前置历史，等价于主动清空旧缓存。窗口水位还很健康（比如刚聊几轮、没堆大日志）时根本不需要压，留着前缀缓存连续命中反而更快更省。

---

## 系列导航

- 目录：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[`agy` CLI 日常工作流与高频命令](/2026/11/28/antigravity/02-agy-cli-daily-workflow/)
- 下一篇：[核心工作流命令：`/plan`、`/learn`、`/goal`、`/grill-me` 与 `/boost`](/2026/11/28/antigravity/04-core-workflow-slash-commands/)
