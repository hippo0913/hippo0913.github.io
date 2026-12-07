---
title: agy CLI 安装、日常工作流与高频命令（含 /fork、/compact 与 -p 无头模式）
date: 2026-11-28 17:10:00
updated: 2026-11-28 17:10:00
tags:
  - Antigravity
  - Gemini
  - 工作流与入门
categories:
  - Antigravity 实战
series: antigravity
series_index: 2
description: Google Antigravity（agy CLI）安装登录与主力工作流实战：settings.json 配置、@ 和 ! 快捷输入、/fork 分叉会话与 /compact 压缩、--mode 与 --effort 组合，以及 -p 无头模式脚本化避坑。
cover: /img/antigravity/02-cli-workflow-cover.webp
---

装好 `agy` 之后，很多人前几周的用法都停留在“进目录 → 敲 `agy` → 打一段需求等它改”。真把 `agy` 当主力用起来，卡效率的通常不是模型能力，而是这几件小事：

- 每次进会话都要重新切模式、选模型、关不想要的提示；
- 上下文给得太散，模型满仓库 grep 半天还改错文件；
- 会话聊长了变慢变糊涂，不知道什么时候该 `/compact`、什么时候该 `/fork` 或 `/rewind`；
- 想把 `agy` 塞进 Shell 脚本或 CI，拿不到稳定的 JSON 输出，甚至把流水线卡死。

这篇按每天实际敲命令的顺序，把 `agy` CLI 的配置、交互和无头模式理一遍。下面所有命令和输出都在本机 Linux 环境 `agy v1.5.19` 实测验证过。

<!-- more -->

![agy CLI 日常工作流与高频命令速查](/img/antigravity/02-cli-workflow-map.webp)

---

## 一、登录认证与 `settings.json`

### 1. 四种认证方式

第一次运行 `agy` 会引导登录，凭证默认存在系统 Keyring 里。如果是在 SSH 远程机器上没有本地浏览器，它会自动给出一段 OOB 认证链接，在本机浏览器打开授权后把回调码贴回去即可。

实际支持的认证类型有四种（对应 `auth.type`）：

| 认证方式 | 适用场景 | 备注 |
| :--- | :--- | :--- |
| `oauth-personal` | 个人 Google 账号（Free / Pro / Ultra） | 默认方式，交互登录最省事 |
| `oauth-business` | Gemini Enterprise 企业账号 | 需配 `gcp.project` 和 `gcp.location` |
| `gemini-api-key` | 直接走 Gemini API Key | 可通过环境变量 `GEMINI_API_KEY` 注入 |
| `agent-platform` | Gemini Enterprise Agent Platform | 支持 API Key 或 ADC 凭证 |

要切账号直接在 TUI 里敲 `/logout`，下次启动就会重新走登录流程。

### 2. 我本机真正在用的 `settings.json`

CLI 的持久化配置在 `~/.gemini/antigravity-cli/settings.json`。可以在 TUI 里敲 `/config`（别名 `/settings`）打开全屏菜单改，也可以直接编辑 JSON（开头加上 `$schema` 后编辑器自带补全校验）。

下面是我本机脱敏后的实际配置：

```json
{
  "$schema": "https://antigravity.google/schemas/v1/settings.json",
  "colorScheme": "tokyo night",
  "agentMode": "auto",
  "enableTerminalSandbox": true,
  "pickerGrouping": "grouped",
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh)",
      "read_file(/home/user/.gemini/secrets)",
      "command(rm -rf*)",
      "command(rm -fr*)",
      "command(git push --force*)",
      "command(git push -f*)",
      "command(sudo*)"
    ]
  },
  "statusLine": {
    "type": "command",
    "command": "'/usr/bin/node' '/home/user/.agy-powerline/statusline.js'",
    "stack_with_default": true,
    "enabled": true
  },
  "title": {
    "type": "command",
    "command": "~/.gemini/antigravity-cli/title.sh",
    "enabled": true
  },
  "trustedWorkspaces": [
    "/home/user/workspace/project-a",
    "/home/user/blog/hippo0913.github.io"
  ]
}
```

挑几个容易忽略但很顺手的字段说一下：

- **`statusLine` 与 `title`**：这两个字段都支持接本地脚本。`agy` 会以节流频率把当前会话的实时状态 JSON（包含 `agent_state`、`tool_confirmation_pending`、`workspace`、`vcs.branch`、`conversation_title`、`subagents` 等）通过 `stdin` 传给脚本。
  - `statusLine` 加上 `"stack_with_default": true` 可以保留官方默认那一行（显示当前模式、模型、effort 档位），同时在下面叠一层自定义信息。
  - `title` 用来动态改终端窗口标题。我配了一个 `title.sh`，根据 `agent_state` 和 `tool_confirmation_pending` 在标题最前面亮不同颜色圆点（🟢 空闲 / 🟣 跑任务 / 🟡 等审批 / 🔴 报错），同时开四五个终端窗口时一眼就能看出哪个卡在审批上。
- **`trustedWorkspaces`**：你首次在某个目录确认信任后，CLI 会自动把路径追加进这个数组，不用每次重复弹窗。
- **`--settings` 单次临时覆写**：如果只想某一次启动换个配置、又不想改磁盘上的 `settings.json`，直接传 `--settings`：

```bash
# 临时切到只读规划模式，退出后不保存
agy --settings '{"agentMode":"plan"}'

# 也可以传一份单独的 JSON 配置文件路径
agy --settings ./ci-agy-settings.json -p "检查当前分支改动"
```

{% note warning %}
**一个实测踩过的坑**：当 `enableTerminalSandbox` 为 `true` 时，`permissions.deny` 里的 `read_file(...)` **不要写 `**` 通配符**（比如 `read_file(/home/user/.ssh/**)`）。沙盒初始化校验路径规则时会直接报错 `sandbox configuration error: deny ...: globs not supported.`，导致沙盒内所有命令都起不来。屏蔽整个敏感目录，直接写精确目录路径 `read_file(/home/user/.ssh)` 即可。
{% endnote %}

---

## 二、启动、续聊与多仓库上下文

每天开终端高频敲的启动参数其实就这几个：

| 命令 | 作用 | 什么时候用 |
| :--- | :--- | :--- |
| `agy` | 当前目录开新会话 | 开始一个独立新任务 |
| `agy -c` | 续聊当前目录最近一次会话（`--continue`） | 关了终端或第二天接着昨天的活干 |
| `agy -r <id>` | 按会话 ID 恢复（`--resume` / `--conversation`） | 切回更早的某条记录，或续接 `-p` 跑完的会话 |
| `agy -i "任务"` | 带初始指令启动并留在交互 TUI（`--prompt-interactive`） | 写进 Shell alias，一键起会话并开干 |
| `agy --add-dir <path>` | 把额外目录挂进当前工作区（可重复传多个） | 前后端分仓库、或主项目依赖隔壁 `shared-proto` |
| `agy conversations list` | 列出本地保存的历史会话和磁盘占用 | 找历史会话 ID，或配合 `clean` 清理旧记录 |

有个细节值得养成习惯：`agy` 的会话历史是**按启动时的工作目录隔离**的。如果你习惯在 Git 仓库根目录跑，就固定在根目录启动；一会儿在根目录敲 `agy`，一会儿 `cd backend/` 敲 `agy -c`，续上来的会是两条完全不同的会话线。

---

## 三、`--mode` 与 `--effort` 怎么搭最顺手

很多人装完 `agy` 之后从不改模式和推理档位——结果改一行配置等半分钟思考，或者做跨模块重构时没先出方案直接把十几个文件改花。

先搞清楚这两个维度各自管什么：

- **`--mode`（管权限与节奏）**：控制改文件和跑命令时要不要停下来问你。进到 TUI 里之后，随时按 **`Shift + Tab`** 就能循环切换，不用重启。
- **`--effort`（管思考深度）**：控制模型每轮推理投入多少思考预算，共 `low`、`medium`、`high`、`xhigh`、`max` 五档（不同模型支持的档位不同，敲 `agy models` 能看到账号下所有可用模型和档位）。在会话里随时敲 `/effort medium` 或 `/effort high` 就能切。

按下面这条路径选组合，基本不会踩空：

{% mermaid %}
flowchart TD
    T["接到一个开发任务"] --> Q1{"改动超过 3 个文件<br/>或需求还没完全对齐？"}
    Q1 -- "是" --> P["--mode plan + --effort high/xhigh<br/>先读代码出方案，人工确认后再切执行"]
    Q1 -- "否" --> Q2{"需要排查复杂 Bug<br/>或理清底层链路？"}
    Q2 -- "是" --> D["--mode auto + --effort high<br/>沙盒内自动跑命令复现并定位"]
    Q2 -- "否" --> Q3{"只想让它改文件<br/>命令由我把关？"}
    Q3 -- "是" --> E["--mode accept-edits + --effort low/medium<br/>写文件免确认，Shell 命令逐条审批"]
    Q3 -- "否" --> F["--mode auto + --effort low/medium<br/>小需求直接沙盒内跑完自测"]
{% endmermaid %}

四种模式的具体边界放在一张表里对比：

| 模式 | 修改 / 新建文件 | 终端命令执行 | 适合场景 |
| :--- | :--- | :--- | :--- |
| 默认（空值） | 弹 diff 审批 | 按权限规则 + 沙盒 | 刚上手，或动敏感核心代码时 |
| `accept-edits` | 自动放行 | 仍按权限规则审批 | 信任改代码，但不想让它自己乱跑脚本 |
| `auto` | 自动放行 | 沙盒内自动跑，出沙盒弹窗 | **日常主力**，配合单测闭环最流畅 |
| `plan` | 禁止直接改业务代码 | 只读探索，先写方案文档 | 大改动、跨模块重构、不熟的老仓库 |

实际用下来最舒服的节奏是：`settings.json` 里默认配 `"agentMode": "auto"`，遇到稍微大点的改动，进会话顺手按一下 `Shift + Tab` 切到 `plan`（或者直接敲 `/plan`），方案确认完切回 `auto` 让它跑完改代码和单测。

---

## 四、进 TUI 之后：`@`、`!`、斜杠命令与快捷键

### 1. `@` 和 `!`：比多打两百字管用

- **`@`（精准挂上下文）**：输入 `@` 会弹出补全列表，支持文件路径、目录、历史会话、规则以及已连上的 MCP 资源。
  - 别说“帮我看看博客表格样式为什么会断行”，直接写 `@source/css/table-polish.css 表格里第一列为什么被拆行了`。直接定位文件省掉好几轮搜文件调用，响应快、Token 省，也更不容易找错位置。
- **`!`（不切窗口跑本地命令）**：行首加 `!` 直接在本机终端执行 Shell 命令，比如 `!git status`、`!git diff --stat`、`!yarn build`。结果直接印在当前流里，不用为了看一眼分支状态切 tmux pane。

### 2. 每天真正会敲的高频斜杠命令

输入 `/` 可以拉出完整补全列表，或者敲 `/help`（快捷键 `?`）查看当前版本支持的所有命令。日常最高频的是下面这些：

| 命令 | 别名 | 它解决什么问题 |
| :--- | :--- | :--- |
| `/plan [任务]` | — | 先探索代码、对齐约束、生成可审阅方案书，再动手改代码 |
| `/diff` | — | 打开交互式 diff 视图，按轮次或按未提交改动审查它改了什么 |
| `/compact [说明]` | — | 把前面长对话压成一个摘要检查点，腾出上下文窗口 |
| `/rewind` | `/undo` | 对话走偏了直接回退到之前某一轮，不用从头解释背景 |
| `/fork` | `/branch` | 从当前节点克隆出一条新会话，用来安全试探第二种实现方案 |
| `/resume` | `/switch` | 打开历史会话选择器，在当前仓库的历史对话里快速切换 |
| `/context` | — | 看当前上下文窗口的 Token 消耗构成，判断是不是该压缩了 |
| `/model` | — | 切换模型（支持 `/model <模型名> <单条指令>` 临时切一轮） |
| `/effort [档位]` | — | 查看或临时调整推理深度 |
| `/config` | `/settings` | 打开交互式配置面板修改 `settings.json` |
| `/clear` | `/new` | 清空当前上下文，原地开一条新对话 |

长会话有两个非常实用的习惯：
1. **带重点去 `/compact`**：不要只敲光秃秃的 `/compact`，最好补一句保留重点，比如 `/compact 保留接口 schema 约定和未通过的两个单测`，压缩后不容易丢关键约束。
2. **动大刀前先 `/fork`**：重构到一半发现有两种路线拿不准，先 `/fork` 一条分支出去试方案 B，不行直接切回原会话继续，完全不污染主上下文。

### 3. 快捷键与自定义 `keybindings.json`

默认快捷键记住这六个就够用：

| 快捷键 | 作用 |
| :--- | :--- |
| `Shift + Tab` | 循环切换执行模式（`default` → `accept-edits` → `auto` → `plan`） |
| `Esc` | 打断正在流式输出的内容，或关闭当前弹窗/面板 |
| `Esc` × 2 | 输入框非流式状态下快速清空已敲文字 |
| `Ctrl + G` | 唤起外部 `$EDITOR`（Vim / VS Code）编辑多行长 Prompt |
| `Ctrl + L` | 清屏刷新终端显示 |
| `Ctrl + D` × 2 | 退出 `agy`（输入框为空时，等同 `/exit`） |

如果需要改键位，新建 `~/.gemini/antigravity-cli/keybindings.json`（恢复默认直接删掉这个文件就行）：

```json
{
  "cli.clear_screen": ["ctrl+l"],
  "prompt.insert_newline": ["shift+enter", "ctrl+j"],
  "edit.open_editor": ["ctrl+g"]
}
```

注意三个保护键不能禁用或改绑：`cli.exit`（`Ctrl + D`）、`cli.escape`（`Esc` / `Ctrl + C`）和 `cli.enter`（`Enter`），避免配错把自己锁死在 TUI 里退不出来。

---

## 五、无头模式（`-p`）：把 `agy` 接进脚本和 CI

除了开 TUI 交互，`agy` 用 `-p`（`--print` / `--prompt`）可以直接当一条普通 Unix 命令放进管道、Git Hook 或 CI 流水线里跑。

它有一个很贴心的输出分离设计：**最终答案走 `stdout`，进度信息、告警和诊断日志走 `stderr`**。所以你可以放心地把 `stdout` 直接喂给 `jq` 或重定向到文件，不用担心混进一堆进度条字符。

> 无头模式复用本地已登录凭证，在一台新机器或容器里跑脚本前，需先完成一次交互认证或配好 `GEMINI_API_KEY`。

### 1. 三种 `--output-format` 怎么选

| 格式 | `stdout` 输出内容 | 典型用法 |
| :--- | :--- | :--- |
| `text`（默认） | 纯文本回复 | 写进 commit 摘要、PR 评论、简单 Shell 变量赋值 |
| `json` | 结束后打印单个完整 JSON 对象 | 下游脚本用 `jq` 取字段、统计 Token 与耗时 |
| `stream-json` | 逐行输出 NDJSON 事件流 | 实时监控工具调用和进度，或配 `--input-format stream-json` 做多轮程序驱动 |

### 2. 实测：`--output-format json` + `--json-schema`

写自动化脚本最怕模型“话太多”——明明让它只输出 JSON，它偏要在前后包一层 Markdown 代码块或加一句“好的，以下是结果”。用 `--json-schema` 可以把最终结构锁死，下面是在本机 `agy v1.5.19` 上实测的真实输出：

![agy CLI 无头模式与 JSON Schema 实测输出](/img/antigravity/02-agy-print-json-demo.webp)

看返回体里两个特别实用的字段：
1. **`structured_output`**：只要传了 `--json-schema`，校验通过后的纯对象直接挂在 `.structured_output` 下，下游直接 `jq -r '.structured_output.xxx'` 取值，完全不用对 `.response` 做正则清洗。
2. **`conversation_id`**：无头模式跑完同样会落盘会话记录。如果 CI 里的审查脚本报了一条奇怪的结论，直接把日志里的 `conversation_id` 复制下来，在本机敲 `agy -r <conversation_id>` 就能无缝接上那次上下文继续追问。

### 3. 放进 CI 时必加的三个保险参数

```bash
# 示例：CI 里自动检查当前分支改动并输出结构化风险报告
git diff origin/main...HEAD | agy -p "审查 stdin 中的代码改动，列出潜在 Bug 与回归风险" \
  --model gemini-3.8-flash-medium \
  --output-format json \
  --json-schema ./scripts/review-schema.json \
  --print-timeout 90s \
  --disable-slash-commands \
  > review-report.json
```

这三个参数建议写进脚本模板里：
- **`--print-timeout 90s`**：默认是 `0s`（无限等待），CI 里不设超时一旦网络抖动或模型死循环就会白白耗光 runner 时长。
- **`--disable-slash-commands`**：防止传进去的 diff、日志或 PR 描述里恰好出现 `/xxx` 开头的内容被误当成斜杠命令或 Skill 展开。
- **`--model` 显式指定轻量模型**：批处理和 CI 巡检用 Flash 或低 effort 档位，速度和成本都更可控。

---

## 系列导航

- 目录：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[上手 Google Antigravity（AGY）：四个入口、目录结构与核心机制](/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)
- 下一篇：[模型选择、Thinking Levels 与上下文 Token 管理](/2026/11/28/antigravity/03-models-thinking-and-context-budget/)
