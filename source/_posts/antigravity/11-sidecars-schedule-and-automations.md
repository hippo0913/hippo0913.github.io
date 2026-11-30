---
title: Sidecars 与定时任务：/schedule、/automation 与 sidecar.json
date: 2026-11-28 19:20:00
updated: 2026-11-28 19:20:00
tags:
  - Antigravity
  - Gemini
  - Hooks 与自动化
categories:
  - Antigravity 实战
series: antigravity
series_index: 11
description: 拆解 Google Antigravity 会话内定时调度（/schedule）、持久化后台定时自动化（/automation 与 sidecar.json）、CRON_TZ 时区与 agent_permissions 最小授权机制，避开无人值守自动拒绝大坑。
cover: /img/antigravity/11-sidecars-automation-cover.webp
---

日常用 Antigravity 跑工程任务，迟早会碰到两类跟时间有关的需求：

1. 当前会话里刚推了一个长耗时 CI 构建，或者拉起了一个后台子任务，你想让 Agent 隔 5 分钟看一眼进度，或者等 3 分钟还没回报就主动提醒自己；
2. 你想让 Agent 在每个工作日早上 9 点自己醒过来，把挂掉 CI 的 GitHub PR 和博客巡检结果整理成日报写进本地目录——而且那时候你电脑终端根本没开着对话窗口。

新手最容易把这两件事混为一谈：要么在 Bash 里硬写 `sleep 60` 死循环把命令通道卡死，要么在当前窗口敲了个 `/schedule` 满心以为明早 9 点会自动运行，结果晚上合上终端任务就跟着没了。

Antigravity 实际上把定时能力严格拆成了两套机制：依附当前会话的 `/schedule`（底层是 `schedule` 工具），以及持久化到后台常驻管理的 `/automation`（底层是 `sidecar.json`）。搞清楚它们的边界，再补上无人值守最关键的 `agent_permissions` 预授权，定时任务才能真正稳稳跑起来。

<!-- more -->

![Antigravity /schedule 会话定时与 /automation 持久化 Sidecar 架构对比](/img/antigravity/11-sidecars-schedule-map.webp)

---

## 一、先把两种“定时”彻底分清：`/schedule` vs `/automation`

两套机制名字里都带 schedule，但运行载体、生命周期和适用场景完全不同。直接按下面这张表对号入座最快：

| 对比维度 | `/schedule`（会话内定时工具） | `/automation`（持久化 Sidecar） |
| :--- | :--- | :--- |
| 底层载体 | 当前会话的 `schedule` 后台任务 | `"builtin": "schedule"` 类型的 Sidecar 进程 |
| 持久化配置 | 无磁盘配置文件，随会话动态创建 | `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json` |
| 生命周期 | 依附当前会话与进程，关会话或重启即停 | 后台常驻管理，不依赖当前终端开着对话 |
| 触发与上下文 | 向当前会话注入高优先级 Prompt，保留全部上下文 | 执行 `agentapi new-conversation -- <prompt>`，每次拉起全新无记忆会话 |
| 权限模式 | 沿用当前会话交互审批 | 无人值守模式，仅继承全局权限与预设，其余未授权操作一律自动拒绝 |
| 典型用途 | 等 CI、盯后台子任务、短时轮询（替代 `shell sleep`） | 每日邮件汇总、工作日早 9 点 PR 巡检、每周待办生成 |

### 1. `/schedule`：当前会话的异步闹钟与轮询器

`/schedule` 对应内置的 `schedule` 工具，专门解决会话内的等待和周期检查，用来彻底替代在终端里写 `sleep` 命令。它支持两种互斥模式：

- 一次性倒计时（`DurationSeconds`）：设定秒数后后台计时，立刻返回控制权。最实用的是搭配 `TimerCondition` 参数——默认是 `never`（硬等时间到），也可以设成 `any`（收到任意消息就提前取消计时并唤醒）或某个具体的 `sender ID`（指定子 Agent 或后台任务一旦回报结果，计时器立刻撤销，不用白等剩余时间）。
- 5 字段 Cron 周期触发（`CronExpression`）：支持 `*/5 * * * *` 这类标准表达式。配套有三个精细控制项：
  - `MaxIterations`：限制最多触发几次，防止忘了关一直刷屏，不填则无限触发；
  - `ExactTiming`：默认是 `false`，系统会自动加一点随机抖动避免整点峰值扎堆；只有明确要求严格按钟表整点触发时才需要设为 `true`；
  - `IsDaemon`：仅 Cron 模式可用，默认当前主任务结束就自动停掉，设为 `true` 才会作为独立站岗任务继续触发。

所有正在跑的 `/schedule` 任务都归 `manage_task` 工具管：用 `list` 看清单，用 `kill` 随时掐掉。

### 2. `/automation`：脱离终端的持久化后台定时任务

只要任务需要跨天、跨重启、无人值守运行，就必须用 `/automation`。它会在 `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json` 落盘一份声明式配置，把调度权交给 Antigravity 的后台 Sidecar 管理器。

每当 Cron 到点，后台会按你写好的参数调用 `agentapi new-conversation -- <prompt>`，重新拉起一条干净的独立会话把活干完。

### 3. 广义 Sidecars 体系：不只是定时调度

在 Antigravity 里，定时自动化只是 Sidecars 体系的一类特化形态。打开本机 `~/.gemini/config/` 目录可以看到 `sidecars/` 早已默认建好，这个目录实际能承载三类伴生服务：

1. **内置定时调度**（`"builtin": "schedule"`）：由 `/automation` 引导创建，固定搭配 `"restart_policy": "always"`；
2. **自定义后台命令**（`"command"` Sidecar）：跑你自己的常驻守护脚本或一次性后台工具。常驻守护同样配 `"restart_policy": "always"`，一次性任务则配 `"on-failure"` 或 `"never"`；
3. **UI 侧栏与插件伴生服务**：回顾第 09 篇讲插件校验时，`agy plugin validate` 的统计输出里就明确包含 `sidecars` 计数，插件可以把自己的本地代理或伴生服务一并打包随插件启停。

{% note info %}
官方内置的 `automation` 技能有明确边界：`/automation` 只负责创建 Cron 定时自动化，不要拿它去生成通用 `"command"` 守护进程、UI 侧栏 Sidecar，也不要拿它替代会话内短时计时器。
{% endnote %}

---

## 二、`sidecar.json` 规范与必须死守的 5 条硬规则

在本机实测查看 `~/.gemini/config/sidecars/` 时，目录默认已经就位，每个自动化占据一个以 `kebab-case` 命名的独立子目录（例如 `daily-pr-check`），里面放一份 `sidecar.json`：

```text
~/.gemini/config/sidecars/
└── daily-pr-check/
    └── sidecar.json
```

![sidecar.json 标准结构、CRON_TZ 时区与最小权限 access_grants 速查](/img/antigravity/11-sidecar-json-demo.webp)

下面是一份可直接参考的标准配置模板：

```json
{
  "builtin": "schedule",
  "args": [
    "CRON_TZ=Asia/Shanghai 0 9 * * 1-5",
    "agentapi",
    "new-conversation",
    "--",
    "Check open pull requests in /home/user/work/app using gh CLI. List any PR with failing CI checks or unresolved review comments, and save a Markdown digest to /home/user/digests/pr-daily.md."
  ],
  "restart_policy": "always",
  "display_name": "Daily PR Status Check",
  "description": "Every weekday at 9:00 AM (Asia/Shanghai), checks open pull requests and writes a summary of failing checks or review comments.",
  "agent_permissions": {
    "workspace_uris": [
      "file:///home/user/work/app"
    ],
    "access_grants": [
      "command(gh pr list)",
      "command(gh pr view)",
      "write_file(/home/user/digests)"
    ]
  }
}
```

写这份文件时，有 5 条硬规范只要错一条就会静默失效或行为跑偏：

1. **顶层与嵌套字段名一律用 snake_case**
   包括 `restart_policy`、`display_name`、`agent_permissions`、`access_grants`、`workspace_uris`。如果你刚写完第 09 篇的 `plugin.json`，顺手写成 `displayName` 这类 camelCase，字段会直接对不上。
2. **首项参数 args[0] 必须是带 CRON_TZ 的完整 5 字段 Cron 字符串**
   当 `"builtin": "schedule"` 时，`args[0]` 固定放调度表达式，绝不能省掉或把可执行程序顶到第 0 位。时区必须用标准 IANA 名称（如 `CRON_TZ=Asia/Shanghai`、`CRON_TZ=America/New_York`），禁止写成 `PST`、`CST` 这类缩写或 `+08:00` 偏移量。如果自定义 Cron 本身已经带了 `CRON_TZ=` 或 `TZ=` 前缀，保持原样即可，不要叠两层前缀。
3. **Prompt 前必须加双横线分隔，本地脚本只写稳定绝对路径**
   `args` 数组里的 `"agentapi"`、`"new-conversation"`、`"--"`、`"<prompt>"` 中，`"--"` 用来把命令行参数和 prompt 彻底隔开，防止 prompt 开头出现短横线被误解析成 flag。如果任务会调本地脚本，路径必须写死在长期稳定目录的绝对路径下，严禁把 `sidecar.json`、脚本文件或 `~/.gemini/config/` 里的软链接指向 `/tmp` 或随时会被清理的短期工作区。
4. **重启策略 restart_policy 只能用小写字面量**
   对于 `"builtin": "schedule"` 和常驻守护进程，必须填 `"always"`；`"on-failure"` 和 `"never"` 只给一次性 `"command"` Sidecar 用。千万别写成 proto 枚举名 `"SIDECAR_RESTART_POLICY_ALWAYS"`，也别按 Docker 习惯写成 `"unless-stopped"`。
5. **Prompt 必须 100% 自包含**
   每次触发拉起的都是空白新会话，不带任何上一次运行的上下文。你得在 prompt 里一次把数据源、调用工具、筛选条件、输出格式和写入路径交代清楚。

{% note warning %}
写配置时特别留意一个跨文件习惯冲突：`plugin.json` 里展示名字段叫 `displayName`（camelCase），而 `sidecar.json` 里全部字段强制用 snake_case，写的是 `display_name`。手动新建或复制片段时最容易在这里手滑。
{% endnote %}

---

## 三、无人值守最大坑：`agent_permissions` 预授权与“先试跑再启用”

很多人第一次配好 `sidecar.json`，去面板打开开关，满心期待第二天收日报，结果翻开新会话记录一看——工具调用全线报错被拒。

原因不在 Cron，而在无人值守的权限模型。后台定时任务跑起来的时候，面前没有活人点“允许执行”，它所在的运行项目**只继承全局权限与预设，其余一切未提前批准的命令、文件读写、网络请求和 MCP 调用都会被直接自动拒绝**（auto-denied）。

所以官方 `/automation` 的标准创建流程专门设计了 5 步，核心就是把“试跑采集真实依赖”嵌进启用之前：

{% mermaid %}
flowchart TD
    T1["Turn 1-2: 确定频率 / 具体时刻与 IANA 时区"] --> T3["Turn 3: 编写完全自包含的任务 Prompt"]
    T3 --> T4["Turn 4: 生成 sidecars/sidecar-id/sidecar.json"]
    T4 --> SAFE{"安全红线: Agent 严禁自行启用"}
    SAFE -->|"输出 display_name 与 sidecar://dashboard"| T5["Turn 5: 当前会话执行一次 Test Run"]
    T5 --> CHECK["实测命令 / 文件读写 / URL / MCP 是否就绪"]
    CHECK --> GRANT["将真实依赖最小化写入 agent_permissions"]
    GRANT --> ENABLE["用户在 Automations Dashboard 手动审核启用"]
    ENABLE --> CRON["到点按 CRON_TZ 触发 agentapi new-conversation"]
    CRON --> RUN["无人值守执行: 仅放行白名单, 其余自动拒绝"]
{% endmermaid %}

按这套 5 步流走一遍，最稳也最省心：

1. **Turn 1 · 确认频率**：选定 `Hourly`、`Daily`、`Weekly` 或 `Custom cron schedule`；
2. **Turn 2 · 确认时刻与时区**：确定具体小时/星期几；如果你没报时区，Agent 会优先探测宿主机时区并映射成标准 IANA 名称；
3. **Turn 3 · 打磨自包含 Prompt**：把目标数据源、判断标准、输出格式一次写实；
4. **Turn 4 · 落盘配置但不自动启用**：生成 `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json`。这里有一条很硬的安全红线——**Agent 严禁自行启用任何自动化**，绝不能修改 `user_config.json` 写 `"enabled": true`，也不能调任何命令或 RPC 偷偷拉起 Sidecar。它只会把确切的 `display_name` 和操作入口 `[Open Automations Dashboard](sidecar://dashboard)` 交给你，由你人工确认后再点开关；
5. **Turn 5 · 立即做一次 Test Run**：在当前交互会话里先按 prompt 实跑一遍。这么干有三个直接好处：缺 CLI 工具或登录态过期当场就能暴露；实跑用到的每个命令、目录、域名、MCP 都能如实回填进 `agent_permissions`；如果试跑发现某些 CLI 参数或技能路径更好用，还能顺手反写进 `args` 里的 prompt 提升稳定性。

### `agent_permissions` 细粒度授权语法速查

试跑结束后，所有真实需要的权限按下面这组最小粒度语法沉淀进 `agent_permissions`：

| 字段 / 授权语法 | 合法最小示例 | 适用范围与写法要求 |
| :--- | :--- | :--- |
| `workspace_uris` | `["file:///home/user/work/app"]` | 授予某个稳定工作区目录的读写访问权限，需用 `file://` 绝对 URI |
| `command(<prefix>)` | `command(gh pr list)` | 只放行验证存在的具体二进制与子命令前缀，不盲放整条工具链 |
| `read_file(<path>)` / `write_file(<path>)` | `read_file(/home/user/notes)` | 精确到实际读写的绝对目录或文件，写权限单独收窄到输出目录 |
| `mcp(<server>/<tool>)` | `mcp(github/list_issues)` | 仅限当前环境实际存在的 MCP Server 与具体工具名 |
| `read_url(<domain>)` / `execute_url(<domain>)` | `read_url(github.com)` | 按目标域名放行只读抓取或执行类请求 |

{% note danger %}
配置 `agent_permissions` 有两条绝对不能碰的红线：第一，严禁使用宽泛通配符——包括 `command(*)`、`read_file(*)`、`read_file(/)`、`write_file(*)`、`write_file(/)`、`mcp(*)`、`read_url(*)`，以及并不存在的 `allow(*)` 包装语法；第二，严禁凭空编造本机没安装或没配置过的 MCP Server 和命令前缀，一切以实测验证过的工具为准。
{% endnote %}

---

## 四、两个真实场景配置对照

把理论落回每天都会遇到的两个具体任务，感受一下 `/schedule` 和 `sidecar.json` 各自最顺手的用法。

### 场景 A：正在等一个 CI 构建或后台子任务（用 `/schedule`）

假设你在当前会话刚把分支推上去跑 GitHub Actions，或者刚派了一个子 Agent 去跑全量回归测试。这时候千万别让模型在终端里敲 `sleep 180`。

**做法 1：事件驱动 + 倒计时兜底**
给 `schedule` 工具配一个 180 秒一次性定时器，同时把 `TimerCondition` 指向该后台任务或子 Agent 的发送者 ID（或者设 `any`）：

```json
{
  "DurationSeconds": 180,
  "TimerCondition": "<background-task-or-subagent-id>",
  "Prompt": "后端回归任务已超过 3 分钟未返回，请检查它的最新日志并向我汇报卡点。"
}
```

如果任务 45 秒就跑完了，完成消息一到达就会提前取消这个 180 秒的定时器并立刻唤醒 Agent；只有真卡住超时了，第 180 秒的提醒才会触发。

**做法 2：有限次周期轮询外部构建状态**
如果你在等一个外部 CI，没有内部任务消息可以触发取消，就改用 Cron 轮询并加上上限兜底：

```json
{
  "CronExpression": "*/5 * * * *",
  "MaxIterations": 6,
  "ExactTiming": false,
  "IsDaemon": false,
  "Prompt": "检查当前分支最新的 GitHub Actions 状态：如果已通过或失败，汇报结论并用 manage_task 取消本轮询；仍在运行则等待下次检查。"
}
```

最多查 6 次（30 分钟）自动收尾，默认带抖动不撞整点，提前出结果就通过 `manage_task` 立刻 `kill` 掉。

### 场景 B：工作日早 9 点自动巡检 PR 与博客死链并输出日报（用 `sidecar.json`）

这类每天定时、关着终端也要跑的固定巡检，就放进 `~/.gemini/config/sidecars/weekday-pr-blog-digest/sidecar.json`：

```json
{
  "builtin": "schedule",
  "args": [
    "CRON_TZ=Asia/Shanghai 0 9 * * 1-5",
    "agentapi",
    "new-conversation",
    "--",
    "Run two morning checks: (1) Use gh CLI in /home/user/work/app to list open pull requests with failing CI checks or pending review comments; (2) Check recent Markdown posts under /home/user/hippo/blog/hippo0913.github.io/source/_posts for broken external links or missing cover paths. Write a concise Chinese Markdown report named YYYY-MM-DD-morning-digest.md to /home/user/digests/."
  ],
  "restart_policy": "always",
  "display_name": "Weekday PR & Blog Morning Digest",
  "description": "Every weekday at 9:00 AM (Asia/Shanghai), inspects failing PRs and recent blog post links, then writes a daily Markdown report.",
  "agent_permissions": {
    "workspace_uris": [
      "file:///home/user/work/app"
    ],
    "access_grants": [
      "command(gh pr list)",
      "command(gh pr view)",
      "read_file(/home/user/hippo/blog/hippo0913.github.io/source/_posts)",
      "write_file(/home/user/digests)",
      "read_url(github.com)"
    ]
  }
}
```

落盘之后，先在当前会话里做一次 Test Run：确认 `gh auth status` 有效、`/home/user/digests` 可写、实际有没有多调别的子命令（比如如果发现还需要 `gh pr checks`，就立刻补一条 `command(gh pr checks)` 进去）。验证通过后，再点开 `[Open Automations Dashboard](sidecar://dashboard)`，找到 `Weekday PR & Blog Morning Digest` 手动打开开关。

---

## 五、实操最容易踩的 5 个坑

1. **漏配权限白名单，白天能跑、半夜全被拒**
   白天自己盯着终端测试，碰到权限提示随手就点了允许，以为任务已经跑通。结果凌晨无人值守拉起新会话，既不会弹窗也没人点确认，没写进 `agent_permissions.access_grants` 的命令和目录写入全被 auto-deny。养成习惯：每建一个 `/automation`，必跑一次 Turn 5 的 Test Run 再启用。
2. **忘了加 CRON_TZ 时区前缀，早 9 点日报变成下午 5 点发**
   Cron 默认不加时区前缀时很容易落回 UTC，国内时间直接慢 8 小时；另一个常见失误是顺手写了 `CRON_TZ=+08:00` 或 `CRON_TZ=CST`，必须统一写成标准 IANA 名称 `CRON_TZ=Asia/Shanghai`。
3. **脚本或软链指向临时目录，过几天任务静默挂掉**
   图省事把校验脚本扔在 `/tmp` 或某个临时 clone 的 feature 工作区里，又或者在 `~/.gemini/config/` 里建了指向短期工作区的软链接。只要过几天清理临时目录，Sidecar 下次触发找不到文件就会直接失败。
4. **Prompt 隐含了跨天记忆，忘了每次触发都是空白新会话**
   在 prompt 里写“接着昨天的清单，只汇报今天新增的异常”，但压根没写明昨天报告存在哪个目录、按什么文件名找。新拉起的 `agentapi new-conversation` 没有任何前序上下文，需要对比历史就必须把历史文件的绝对路径和读取步骤显式写进 prompt。
5. **在 Shell 里写 sleep 硬轮询，白白卡死终端还烧超时**
   会话内等待长任务时，千万别让 Agent 调 `run_command` 跑 `sleep 60`。既占住命令执行通道、容易撞上超时上限，又错过了子任务提前完成时的即时唤醒——直接交由 `/schedule` 配合 `TimerCondition` 或 `CronExpression` 处理，用完顺手 `manage_task` 取消。

---

## 系列导航

- 目录：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[多 Agent 编排：Subagents、`/swarm` 与 Python Workflows](/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)
- 下一篇：[Antigravity 2.0 桌面端与 Remote Control 远程控制](/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)
