---
title: 多 Agent 编排：Subagents、/swarm 与 Python Workflows
date: 2026-11-28 19:10:00
updated: 2026-11-28 19:10:00
tags:
  - Antigravity
  - Gemini
  - 多 Agent 编排
categories:
  - Antigravity 实战
series: antigravity
series_index: 10
description: 对比 Google Antigravity 三种多 Agent 编排机制（Subagents、/swarm 共享消息板协作与 run_workflow Python 动态工作流），拆解 inherit/share/branch 工作区隔离、配额切换与扇出聚合实战。
cover: /img/antigravity/10-multi-agent-cover.webp
---

单 Agent 写代码在大多数日常任务里都够用，但只要任务体量往上一提，瓶颈来得很快：

- **上下文污染**：为了改两处逻辑先满仓库搜一遍文件，十几轮 grep 和大段源码直接把主对话塞满，模型越往后越容易忘掉最初的约束；
- **串行耗时**：同时写几篇互不干扰的文档或改几个独立模块，单 Agent 只能一个接一个干；
- **自查盲区**：同一个上下文里刚写完的代码立刻让它自己 review，往往顺着刚才的思路一路放行；
- **循环漂移**：让大模型靠自然语言反复调二三十次工具做批处理，既烧 Token 又容易半路漏项。

写这套 Antigravity 系列文章的时候我自己就深有体会：单篇细磨时主 Agent 很顺手，但遇到要并行写多篇文章、同步配图、再做交叉校对时，靠一条主会话硬扛效率掉得非常明显。

Google Antigravity 针对不同规模的任务，准备了三套递进的多 Agent 编排机制：Subagents、`/swarm` 和 `run_workflow` Python 动态工作流。它们不是互相替代的关系，而是分别对应轻委派、多角色协作和代码化流水线三种场景。

<!-- more -->

![Antigravity 三种多 Agent 编排模式与工作区隔离对比](/img/antigravity/10-multi-agent-compare-map.webp)

---

## 一、三种多 Agent 编排机制对比

先用一张表把三套机制的定位、通信方式和适用边界拉开，后面再逐个拆细节：

| 对比维度 | Subagents | `/swarm` | `run_workflow` |
| :--- | :--- | :--- | :--- |
| 核心工具 | `define_subagent` / `invoke_subagent` / `send_message` / `manage_subagents` | `swarm` / `post_message` / `read_board` / `swarm_wait` | `run_workflow`（Python 异步脚本） |
| 协作方式 | 主 Agent 派发、后台异步执行、完成后回调唤醒 | Coordinator + 命名 Worker + Verifier 共享消息板互通 | 脚本显式控制 `parallel` / `pipeline` 与结构化数据流 |
| 适用场景 | 1~4 个明确分工的独立子任务（调研、并行写不同文件、生图） | 大型任务拆分多角色并行编码、依赖交接与对抗式审查 | 编排逻辑本身是代码：发现 N 个目标后扇出、流水线、JSON 聚合 |
| 成本与约束 | 轻量灵活，按需选模型档位 | Preview & Quota Heavy，消息板广播成本高 | 确定性强、省编排 Token，强制 JSON Schema 校验返回 |

### 轻量首选：Subagents 的机制与内置角色

如果你只需要把 1~4 件边界清晰的事甩出去并行跑，Subagents 是最顺手的入口。主 Agent 通过 `invoke_subagent` 启动子代理，子代理在后台独立对话里干活，结束后系统自动发回回调通知——主 Agent **不需要写轮询循环去查状态**，该干别的干别的，或者直接结束回合等唤醒即可。

Antigravity 默认提供三个开箱即用的内置类型，也支持用 `define_subagent` 在当前会话动态定义自定义子代理（可单独开关 `EnableWriteTools`、`EnableMCPTools`、`EnableSubagentTools`）：

- `self`：继承主 Agent 完整工具集、系统提示词和模型配置，适合并行写不同文件或执行独立操作；
- `research`：运行在**只读、无网络沙盒**里，专门用来做大范围代码库排查和资料通读，把脏上下文隔在子会话里，只把干净结论带回主会话；
- `image-generator`：按 brief 生图或改图，直接返回保存好的本地文件路径。

派活时可以通过 `Model` 参数按任务难度降本提速，支持四个档位：`inherit`（默认继承主模型）、`flash_lite`、`flash`、`pro`。另外要注意一个容易忽略的习惯：如果后续任务是同一个子代理工作的延续，优先用 `send_message` 按 `conversationId` 接着聊，**不要反复重新冷启动**；收尾或异常卡死时用 `manage_subagents`（`list` / `kill` / `kill_all`）统一管理。

---

## 二、共用隔离机制：`inherit` / `share` / `branch`

不管你用的是 Subagents、`/swarm` 还是 `run_workflow`，只要涉及多个 Agent 操作同一个代码仓库，都会碰到同一个核心参数：`workspace`。它决定了子代理在什么文件系统视图里干活：

| 模式 | 底层行为 | 适用角色 | 销毁与清理注意 |
| :--- | :--- | :--- | :--- |
| `inherit`（默认） | 直接共用父 Agent 当前工作区 | 只读调研、`verifier` 审查、明确互不碰同一文件的写任务 | 不创建新目录，无额外清理动作 |
| `share` | 类似 `git worktree` / `hg share`，独立工作副本但共享底层仓库存储 | 并行改代码、并行跑编译与单测的多个写作者 | `kill` 会直接删除该工作副本，清理前必须先合入改动 |
| `branch` | 完整独立克隆一份仓库，彻底物理隔离 | 高风险大重构、需要改动独立仓库配置或依赖树的实验 | 占磁盘最多，`kill` 同样直接删除整个克隆目录 |

工程上最实用的规律很直白：只读和审查留在 `inherit`，**只要有两个以上 Agent 会同时改代码或跑构建**，一律切到 `share`。在 `inherit` 下并行改仓库，哪怕各自改的是不同源码文件，也经常撞在 `package-lock.json`、构建产物目录或 `.git/index.lock` 上。

{% note warning %}
**销毁前先落地改动**：当你对一个使用 `share` 或 `branch` 的 Subagent 或 Swarm Worker 执行 `kill` 时，系统会**永久删除它对应的独立工作区**（Subagent 还会连带终止所有子孙代理，只保留日志和 artifacts）。务必先让写作者在各自工作区 commit，再由主控 merge 或 cherry-pick 回主工作区（或上传代码评审），确认入库后再清理。
{% endnote %}

---

## 三、`/swarm` 共享消息板协作：角色、状态与避坑细节

当任务大到需要五六个以上角色互相配合、存在上下游依赖、而且需要独立审查者盯住代码质量时，单靠主 Agent 用 `send_message` 一来一回传话很快就会变成瓶颈。

`/swarm`（目前标记为 **Preview & Quota Heavy**）的解法是把所有 Worker 拉到同一块**共享消息板**上：用户只和 Coordinator 对话，Worker 之间直接在消息板上交接、提 bug、发完成信号，不需要主 Agent 居中来回复制粘贴。

### Coordinator 铁律：只拆任务、看消息板、做裁决

开启 `/swarm` 后，你当前所在的会话就是 **Coordinator**。官方规范给 Coordinator 定了第一条铁律：**不要自己下场写代码**——不只是写代码，连调研、跑编译测试、修 review 意见都应该派给 Worker。

原因很现实：Coordinator 一旦自己埋头干长活，就没人盯着消息板和响应用户，整个集群很容易在某个交接点安静地卡死。Coordinator 唯一该做的是把任务拆干净、读消息板上的反馈、做取舍决策，每轮保持简短，派完活就放手。

### 四个核心工具与“晚到一轮”的细节

Coordinator 手里有四个协作工具：

| 工具 | 核心动作与用途 |
| :--- | :--- |
| `swarm` | 管理集群生命周期：`add`、`status`、`models`、`model`、`kill`、`title`、`channel` |
| `post_message` | 往消息板发消息，用 `@name` 派发任务或做点对点移交 |
| `read_board` | 按 `since` 序号或 `channel` 读取历史消息（消息板持久保留，`since: 0` 可从头回溯） |
| `swarm_wait` | 在消息板上阻塞休眠等待新消息，**休眠期间零 Token 消耗**（不要轮询 `read_board`） |

这里有一个新手几乎必踩的小坑：`post_message`、`read_board`、`swarm_wait` 这三个消息板工具，**要到首次加人之后的下一轮才会出现**（即首次调用 `swarm{action:"add"}` 之后）。所以建群的那一轮，一次性把 `title` 定好、把初始 Worker 全部 `add` 完，然后直接结束回合即可，不要在同一轮里到处找消息板工具。

### Worker 四种状态：绝别拿 `kill` 当暂停用

执行 `swarm{action:"status"}` 可以看到每个 Worker 的实时状态，一共只有四种：

| 状态 | 含义与运行行为 | 正确处置方式 |
| :--- | :--- | :--- |
| `waiting` | 在消息板上休眠，**不消耗任何 Token** | 只有被 `@name`、`@<prefix>` 或 `@all` 点名才会醒；直接发消息派活即可 |
| `working` | 正在思考、调工具或等待模型返回 | 可以提前发消息，它会在本轮结束后读到，不必急着催 |
| `stopped` | 服务重启后尚未加载到内存 | 在消息板 `@name` 点名即自动复活，和 `waiting` 一样正常派活 |
| `killed` | 永久销毁，同时删除其 `share` / `branch` 工作区 | 不可复活且同名不可复用；未完任务只能 `add` 一个新 Worker 接手 |

记住一条：`waiting` 状态**本身就是免费暂停**。没事干的 Worker 留在板上什么都不花，只有确定彻底不再需要它、或者它陷入死循环时才去 `kill`。

### 六个高阶提效与保命细节

真正把 `/swarm` 跑顺，往往靠下面这六个文档里写得很细、但平时容易漏掉的操作习惯：

1. **用序号引用前文，不要复制粘贴摘要**：消息板上每条发言都有递增 `#seq` 序号。给审查者或下游派活时直接写 `@verifier check #4 and #6` 或 `@parser match the signature in #8`，别自己复述一遍前人的报告，既省上下文又避免转述失真。
2. **点名是唤醒门铃，不是邮件抄送 CC**：每多 `@` 一个人，就多唤醒一个 Agent 烧一轮 Token。点对点交接（如 `author <-> verifier`）时要求 Worker 只 `@` 下一个要动手的同伴，只有在最终交付（约定格式 `@coordinator [done] <summary>`）或遇阻需要拍板时才 `@coordinator`；`@all` 只留给全员必知的规则或接口变更。
3. **超过 8 个 Worker 或多领域时开 Channels**：当 `swarm` 支持 `channel` 动作时，用 `swarm{action:"channel", op:"create", channel:"parser", topic:"lexer and parser"}` 按领域建频道，加人时带上 `channels:["parser"]`。所有成员默认都在 `main` 频道里，所以频道起作用的前提是**领域内沟通留在各自频道**，把 `#parser`、`#ui` 的细节隔开，保持 `main` 安静只发跨区决策与终稿。跨频道问话用 `@#parser` 而不是 `@all`，区域完工后用 `op:"archive"` 归档。
4. **热上下文直接用 fork 继承**：新 `add` 的 Worker 默认冷启动，看不到主对话和之前的调研过程。如果一条排查路径要分叉并行，或者需要顶替一个已经读完核心代码的 Worker，传 `fork:"<member>"`（或 `"coordinator"`）就能带着已热身的上下文接着干。
5. **配额打满原地切模型，不要销毁重建**：跑大群时经常遇到某个 Worker 配额耗尽（报错后 `status` 仍显示 `waiting`，不会自己重启）。这时先用 `swarm{action:"models"}` 查看各模型实时 `quota_remaining` 和 `quota_resets`，等目标成员处于 `waiting` 状态时执行 `swarm{action:"model", name:"parser", model:"<新模型>"}`（Coordinator 也可以省略 `name` 或填 `"coordinator"` 给自己切）。**它会保留全部对话历史，直接在新模型上接着干**，完全不用 `kill` 后推倒重来。
6. **对抗式 Verifier 按 1:2~4 配比，且只报问题不改文件**：每 2~4 个写作者配 1 个 `verifier`，专职读 diff、跑测试、挑边界漏洞，并直接 `@作者` 反馈。铁律是**审查者只报问题不改代码**——一旦审查者亲自改文件，就会和原作者撞在同一份源码上。

另外，如果需要一次性起一组同质或分片 Worker，可以在 `swarm{action:"add"}` 里传 `n` 或 `tasks` 列表，自动生成 `<name>-1` 到 `<name>-<k>`（用 `@<name>` 喊整组，`@<name>-1` 喊单个）；单个 Worker 也能自己 `add` helper 分担子任务，并由它自己负责整合和 `kill` 自己的 helper。

---

## 四、`run_workflow` Python 动态工作流：把编排写成代码

前两种模式都由大模型自己在对话循环里决定下一步调谁。但有些任务的控制流本来就是清晰确定的代码逻辑：先扫出 15 个改动文件，再并行起 15 个轻量模型按固定维度审查，把结构化 JSON 收集起来过滤出高危项，最后汇总给主审复核。

让大模型靠自然语言调 15 次工具又慢又贵，还可能中途忘了某个文件。Antigravity 给出的第三种解法是 `run_workflow`：**直接写一段短小的 Python 异步脚本，把编排逻辑代码化**（需要 `PATH` 上有 Python 3.8+，支持顶层 `await`）。

执行时可以把代码直接塞进 `Script`，但实战中更建议落盘到 scratch 目录再传绝对路径 `ScriptPath`——报错时会精确提示行号，改完重跑非常省事。外部输入通过 `Args` 以 `args` 字典注入脚本；脚本默认以 `WORKSPACES[0]` 作为工作目录，快速脚本（比如纯工具扇出）可配 `WaitMsBeforeAsync`（最高 `10000` 毫秒）在同一轮直接拿到结果，长脚本则在后台跑完回调通知。

### 6 个核心原语与 `call_tool`

脚本运行时默认内置 6 个编排原语，外加直接调工具的 `call_tool`：

| 原语 | 行为与关键细节 |
| :--- | :--- |
| `phase(name)` | 开启命名阶段，后续的日志输出和 Agent 卡片在 UI 里按阶段分组展示 |
| `log(*args)` | 写入工作流结果的 `Logs:` 区域并同步展示在 UI（`print()` 则归入 `Output:`） |
| `agent(...)` | 声明工作流 Agent，参数含 `prompt`、`schema`、`role`、`type_name`、`workspace`、`model`；惰性定义，未 `await` 或调用不会执行 |
| `parallel(items, fn)` | 并发执行 `fn(item)` 并按原输入顺序返回结果；**任意一项失败会立即取消同批其余任务** |
| `pipeline(items, fn)` | 逐项串行执行 `fn(item)`，按顺序返回结果 |
| `trajectory(...)` | 读取本次 `run_workflow` 启动前的历史会话步骤，支持按 `tools`、`types`、`last`、`min_index`、`max_index` 过滤；已被内存清理的旧步骤状态为 `CLEARED` 且 `output` 为 `None`，需回退读取 `transcript.jsonl` / `transcript_full.jsonl` |
| `call_tool(name, **args)` | 直接调用已开放的工具返回 `str`；工作流内**不能弹窗向用户申请授权**，未预授权或被 Hook 拦截时抛 `ToolError`（`.denied == True`） |

### 强约束结构化输出与两种调用姿态

`run_workflow` 和普通 Subagent 最大的差异在于**强契约返回值**：

- 每个 `agent(...)` 都必须传 `schema`（JSON Schema 字典或字符串；纯文本回答传 `{"type": "string"}`）。工作流子 Agent 必须显式调用内置的 `finish` 工具提交结果，通过 Schema 校验后才会被解析返回给 Python 脚本；如果 Agent 没调 `finish` 就直接结束，工作流会直接判失败。
- `agent(...)` 支持两种截然不同的调用姿态（同一个对象只能选其一，不能混用）：
  1. **一次性调用**：直接 `res = await agent(prompt, schema=...)`，干完即结束（对同一对象 `await` 两次只会跑一次并返回缓存结果）。
  2. **多轮保持上下文**：先声明 `reviewer = agent("常驻指令", role="Reviewer")`，再多次 `await reviewer(prompt, schema)`，所有轮次在同一个对话上下文里顺序执行；用完显式 `del reviewer` 释放（工作流结束时也会自动清理全部 Agent）。

### 实战模板：Discover → 扇出审查 → 有状态汇总

下面是一份可直接改改就用的 Python Workflow 脚本。它先从主会话历史里捞取失败命令线索并发现本次变更的核心文件，再用 `flash` 档位并发审查每个文件，最后由带上下文的 `reviewer` 生成结构化 JSON 报告并做一次二次复核：

```python
import json

# 1. 先检查本次工作流启动前主对话里是否有报错的命令，省得重复跑
phase("Discover")
failed_steps = await trajectory(tools=["run_command"], last=15)
recent_errors = [
    s.output[:1500] for s in failed_steps
    if s.status == "ERROR" and s.output
]
log(f"Captured {len(recent_errors)} failed command output(s) from trajectory")

target_dir = args.get("dir", "src/")
files = await agent(
    f"列出 {target_dir} 下与当前改动直接相关的核心源码文件路径，最多 12 个，仅返回路径数组。",
    schema={"type": "array", "items": {"type": "string"}},
    role="Discover changed files",
    type_name="research",
    model="flash",
)
log(f"Discovered {len(files)} file(s): {files}")

# 2. 按文件并发扇出审查：用 flash 控成本，强制结构化 JSON 输出
phase("Review")
review_schema = {
    "type": "object",
    "properties": {
        "file": {"type": "string"},
        "severity": {"type": "string", "enum": ["none", "low", "high"]},
        "issues": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["file", "severity", "issues"],
}

reviews = await parallel(
    files,
    lambda f: agent(
        f"审查文件 {f} 的并发安全、错误处理和边界条件。没有问题时 severity 填 none、issues 填空数组。",
        schema=review_schema,
        role=f"Review {f}",
        type_name="research",
        model="flash",
    ),
)

high_risk = [r for r in reviews if r["severity"] == "high"]
log(f"High-severity files: {len(high_risk)} / {len(reviews)}")

# 3. 有状态主审：同一上下文里先聚合高危项，再结合报错日志给修复优先级
phase("Verify")
reviewer = agent(
    "你是资深代码评审负责人，只关注可复现的真实缺陷，不提风格吹毛求疵。",
    role="Lead Reviewer",
    type_name="research",
)

summary = await reviewer(
    f"以下是各文件审查结果：{json.dumps(high_risk, ensure_ascii=False)}\n"
    f"请去重合并真正阻断发布的缺陷清单。",
    schema={
        "type": "object",
        "properties": {
            "blockers": {"type": "array", "items": {"type": "string"}},
            "pass_gate": {"type": "boolean"},
        },
        "required": ["blockers", "pass_gate"],
    },
)

if not summary["pass_gate"] and recent_errors:
    plan = await reviewer(
        f"结合主对话最近的命令报错日志：{recent_errors}\n"
        "给出按优先级排序的最小修复步骤。",
        schema={"type": "array", "items": {"type": "string"}},
    )
    log("Recommended fix order:", json.dumps(plan, ensure_ascii=False))

del reviewer
print(json.dumps(summary, ensure_ascii=False, indent=2))
```

![run_workflow Python 扇出编排脚本与 /swarm 消息板协作实测](/img/antigravity/10-workflow-swarm-demo.webp)

---

## 五、怎么选型，以及实战里最容易踩的 4 个坑

如果不确定当前手头的活该用哪一种，按下面这棵决策树走一遍基本就能定下来：

{% mermaid %}
flowchart TD
    S["单 Agent 遇到上下文/耗时/审查瓶颈"] --> Q1{"任务数是否少于等于 4 且彼此独立？"}
    Q1 -->|是| A1["invoke_subagent：按需选 research / self / image-generator"]
    Q1 -->|否| Q2{"编排逻辑是否能写成确定性代码（循环/扇出/流水线/JSON 聚合）？"}
    Q2 -->|是| A2["run_workflow：Python 异步脚本 + parallel/pipeline + schema"]
    Q2 -->|否| A3["/swarm：Coordinator 拆解 + 命名 Worker（workspace: share）+ Verifier"]
    A2 --> N2["写代码类任务记得给 agent 配 workspace: share"]
    A3 --> N3["超过 8 人拆 Channels，配额打满原地 action: model 续跑"]
{% endmermaid %}

最后整理四个我自己在多 Agent 实战中最容易踩、也最浪费配额的坑：

### 坑 1：拿 `/swarm` 干 1 个文件的活

`/swarm` 明确标着 Quota Heavy。除了每个 Worker 独立维护自己的上下文窗口之外，消息板上的公共 brief 和 `main` 频道广播都会被相关成员读进上下文。如果只是改一个模块、写一篇文章或者跑一次定点排查，直接主 Agent 上，或者起 1~2 个 `invoke_subagent` 足够了，千万别杀鸡用牛刀。

### 坑 2：写 brief 时默认对方看过主会话

无论是 `invoke_subagent`、`swarm add` 还是 `run_workflow` 里的 `agent()`，新起的代理默认都是**完全冷启动**——它没看过用户最初的话，没看过你前面查出来的结论，也看不到脚本里其他代理的对话。如果 brief 只写一句“按我们刚才聊的把 parser 改了”，新代理大概率只能靠猜。

写清三件事就能省掉八成返工：**拥有哪些文件、绝对不能碰什么、做到什么标准算完成**。确实需要继承长上下文时，`/swarm` 里直接用 `fork:"<member>"` 解决。

### 坑 3：把 `run_workflow` 里的 `parallel` 当容错池

`parallel(items, fn)` 是严格的 fail-fast 机制：只要同批里有一个子 Agent 抛异常、或者忘记调用 `finish` 工具，**其余正在并发跑的 Agent 会被立刻全部取消**，前面烧的 Token 跟着打水漂。如果你的场景允许单个文件失败、希望收集其余成功项，可以在传给 `parallel` 的 `async def` 包装函数里自己 `try / except` 捕获异常并返回错误占位字典，或者改用 `pipeline` 逐项推进。

### 坑 4：并行写同一仓库忘了配 `workspace: "share"`

默认 `workspace` 是 `inherit`。只要有两个写作者同时在同一仓库里改文件、跑 `npm run build` 或执行 `git` 操作，轻则后写的把先写的覆盖，重则直接撞上锁文件报错。记住一条肌肉记忆：并行写作者配 `share`，只读调研和 `verifier` 留 `inherit`，**清理前务必先把改动合入主工作区**。

---

## 系列导航

- 目录：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[Plugins 与团队共享：`plugin.json`、Marketplace 与配置继承](/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/)
- 下一篇：[Sidecars 与定时任务：`/schedule`、`/automation` 与 `sidecar.json`](/2026/11/28/antigravity/11-sidecars-schedule-and-automations/)
