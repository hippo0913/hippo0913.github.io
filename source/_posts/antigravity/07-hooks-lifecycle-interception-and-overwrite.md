---
title: Hooks：用 hooks.json 做生命周期拦截与参数改写
date: 2026-11-28 18:40:00
updated: 2026-11-28 18:40:00
tags:
  - Antigravity
  - Gemini
  - Hooks 与自动化
categories:
  - Antigravity 实战
series: antigravity
series_index: 7
description: 深入拆解 Google Antigravity hooks.json 的 6 个生命周期事件、camelCase stdio 协议、PreToolUse 阻断与 shallow overwrite 参数改写、Stop 钩子 continuationActive 防死循环与实战脚本。
cover: /img/antigravity/07-hooks-cover.webp
---

写完 `#05 Rules` 的最后一个坑，紧接着就绕不开 `hooks.json` 了。

Rules 写得再严厉，本质上还是塞进 Prompt 里的**软约束**。上下文一长、工具调用一多，模型照样可能忘掉末尾那句“绝对禁止 `git push --force`”，或者直接跑一条不带参数的裸 `pytest` 把几千行报错堆栈全刷进上下文。

Antigravity 的 **Lifecycle Hooks** 就是用来兜底这类“不能靠模型自觉”的事情的。它不和模型商量，而是直接嵌在 Agent 执行循环的固定卡点上：每到特定阶段，运行时**同步阻塞**地把上下文通过 `stdin` 喂给你的外部脚本，再根据脚本 `stdout` 返回的 JSON 决定放行、硬拦、改写参数，或者把准备停工的 Agent 拉回去接着修测试。

<!-- more -->

---

## 一、配置文件放哪，怎么组织？

Hooks 统一写在单个 `hooks.json` 文件里，按生效范围可以放在三个位置：

| 存放位置 | 生效范围 | 常见用途 |
| :--- | :--- | :--- |
| `.agents/hooks.json` | 当前项目（可提交进 Git） | 团队共享的危险命令拦截、自动 Lint、提交前验收门禁 |
| `~/.gemini/config/hooks.json` | 本机所有工作区 | 个人全局审计日志、跨项目安全兜底 |
| `plugins/<name>/hooks.json` | 对应插件启用期间 | 随插件打包分发的自动化守卫与校验脚本 |

{% note warning %}
**插件目录的硬坑**：运行时发现插件只会严格读取插件根目录的 `<plugin_dir>/hooks.json`。虽然用 `agy plugin import`（或 `install`）导入纯 Gemini CLI（`gemini-extension.json`）或 Claude Code（`.claude-plugin/plugin.json`）扩展时，安装器会把 `hooks/hooks.json` 搬运到插件根目录；但 **Antigravity 原生插件**（包含 `plugin.json`、`.antigravity-plugin/plugin.json`、`.gemini-plugin/plugin.json` 或通过 `plugins.json` 加载的目录）不会执行搬运步骤，必须把 `hooks.json` 直接放在插件根目录。
{% endnote %}

### 1. 文件结构与合并规则

`hooks.json` 顶层是一个 JSON 对象，**每个顶层 key 都是你自定义的 hook 名称**，下面按事件名挂接处理器：

```json
{
  "safety-gate": {
    "enabled": true,
    "PreToolUse": [
      {
        "matcher": "run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ./scripts/pre-tool-guard.py",
            "timeout": 10
          }
        ]
      }
    ]
  },
  "post-lint": {
    "PostToolUse": [
      {
        "matcher": "edit_file|write_file",
        "hooks": [
          {
            "command": "./scripts/post-tool-lint.sh",
            "timeout": 15
          }
        ]
      }
    ]
  },
  "stop-test-gate": {
    "enabled": false,
    "Stop": [
      {
        "type": "command",
        "command": "./scripts/stop-test-gate.sh",
        "timeout": 25
      }
    ]
  }
}
```

配置里有几个细节容易忽略：
- **临时开关**：在命名 hook 这一层加 `"enabled": false` 就能一键关闭整组处理器，调试时不用删配置。
- **多来源合并**：来自项目、全局或不同插件的多个命名 hook，如果监听同一个事件，会被合并并**按顺序依次执行**。
- **执行方式与超时**：handler 目前只支持 `"type": "command"`（可省略，默认就是 `"command"`）。Unix 上通过 `sh -c` 执行，Windows 上通过 `cmd /c` 执行，`~` 会自动展开为家目录；`timeout` 默认 **30 秒**。

### 2. 工作目录和插件环境变量（高频踩坑点）

每个 hook 子进程启动时，**进程的工作目录是 `hooks.json` 所在的目录**（比如 `.agents/` 或 `plugins/<name>/`），而不是 Agent 当前操作的项目目录。正因如此，上面例子里才能直接写 `./scripts/pre-tool-guard.py` 指向同目录下的脚本；但脚本内部如果要操作仓库文件、跑 `git` 或 `pytest`，必须读取 `stdin` JSON 里的 `cwd` 字段。

如果 hook 随插件分发，运行时还会给子进程注入两个环境变量：
- `PLUGIN_ROOT`：插件根目录路径；
- `PLUGIN_DATA`：已安装插件的持久化数据目录（与插件内 MCP 服务器拿到的路径一致）。

注意它们**不会被模板展开进 `command` 字符串里**，而是标准子进程环境变量。引用插件自带脚本直接用相对路径，引用持久化缓存目录时让 shell 去读变量即可，例如：

```json
{
  "command": "./hooks/check.sh --cache \"$PLUGIN_DATA\""
}
```

---

## 二、6 大生命周期事件与执行链路

Antigravity 一共开放了 **6 个生命周期事件**。结构上分成两类：**工具级事件**（`PreToolUse` / `PostToolUse`）是 Grouped 结构，必须包一层 `matcher` 和 `hooks` 数组；其余 **4 个循环级事件**是 Flat 结构，直接放 handler 对象数组。

![Antigravity Hooks 6 大生命周期事件与决策拦截链路](/img/antigravity/07-hooks-lifecycle-map.webp)

先看一张紧凑对照表，写配置时可以直接当速查表用：

| 事件名 | 触发时机 | 结构与 Matcher | 关键输入 / 输出控制能力 |
| :--- | :--- | :--- | :--- |
| `SessionStart` | 新会话首次启动时触发一次 | Flat（无 matcher） | 仅公共元数据 → 输出 `injectSteps` 注入启动提示 |
| `PreInvocation` | 每次请求模型之前 | Flat（无 matcher） | 含 `invocationNum`/`initialNumSteps` → `injectSteps`、`terminationBehavior: "terminate"` |
| `PreToolUse` | 单个工具执行之前 | Grouped（`matcher` 正则） | 含 `toolCall`/`stepIdx` → `decision`（`allow`/`deny`/`ask`/`force_ask`）、`reason`、`permissionOverrides`、`overwrite` |
| `PostToolUse` | 单个工具执行完成后 | Grouped（`matcher` 正则） | 含同 `toolCall.id` 与失败时的 `error` → 输出空对象 `{}` |
| `PostInvocation` | 本轮工具调用结束后 | Flat（无 matcher） | 同 `PreInvocation` → `injectSteps`、`terminationBehavior`（`"force_continue"` / `"terminate"`） |
| `Stop` | 执行循环准备结束前 | Flat（无 matcher） | 含 `executionNum`/`terminationReason`/`fullyIdle`/`continuationActive` → `decision: "continue"` + `reason` |

把 6 个事件放回 Agent 的单轮执行循环里看，整个拦截与续跑流转非常清晰：

{% mermaid %}
flowchart TD
    S["SessionStart (新会话启动)"] --> PRE_INV["PreInvocation (调模型前)"]
    PRE_INV -->|"terminationBehavior: terminate"| STOP
    PRE_INV -->|"继续 (可附带 injectSteps)"| MODEL["模型推理生成回复/工具调用"]
    MODEL -->|"无工具调用 (NO_TOOL_CALL)"| STOP["Stop (退出前验收)"]
    MODEL -->|"发起工具调用"| PRE_TOOL["PreToolUse (matcher 匹配)"]
    PRE_TOOL -->|"deny"| FEEDBACK["阻断结果回传模型"]
    PRE_TOOL -->|"allow / ask / force_ask + 可选 overwrite"| TOOL["执行工具 (含改写后参数)"]
    TOOL --> POST_TOOL["PostToolUse (同 toolCall.id + error)"]
    FEEDBACK --> POST_INV["PostInvocation (工具轮结束)"]
    POST_TOOL --> POST_INV
    POST_INV -->|"terminate"| STOP
    POST_INV -->|"继续 / force_continue"| PRE_INV
    STOP -->|"continuationActive == true 或非 NO_TOOL_CALL"| END["结束本轮，返回用户"]
    STOP -->|"decision: continue + reason"| PRE_INV
{% endmermaid %}

有几个事件字段平时用不到，但一到关键场景特别顺手，这里单独点一下：
- **`PreInvocation` 的 `injectSteps` 支持 3 种有效类型**（`ephemeralMessage` 已废弃，不再建议使用）：
  1. `{"systemMessage": {"systemMessage": "...", "metadata": {...}}}`：持久化进对话轨迹；注意值必须是嵌套对象而非纯字符串。如果只想把一段 Markdown **直接内联展示给用户看、不发给模型**，可以把正文放进 `metadata.user_markdown`，把 `systemMessage` 留成 `""`。
  2. `{"userMessage": "..."}`：注入一条用户消息（纯字符串）。
  3. `{"errorMessage": {"userMessage": "..."}}`：向用户显示报错且不发给模型；在 `-p` 非交互模式下会以非零退出码标记本轮失败，但它本身**不会**中止循环，想直接拦停必须同时返回 `"terminationBehavior": "terminate"`。
- **`Stop` 的 `terminationReason` 枚举**：来自 `ExecutorTerminationReason` 去掉 `EXECUTOR_TERMINATION_REASON_` 前缀，包括 `NO_TOOL_CALL`、`MAX_INVOCATIONS`、`MAX_FORCED_INVOCATIONS`、`MAX_TOKEN_BUDGET_EXCEEDED`、`ERROR`、`USER_CANCELED`、`TERMINAL_STEP_TYPE`、`TERMINAL_CUSTOM_HOOK`、`INJECTED_RESPONSE`。写门禁脚本时一定要核对这个字段，不能把用户手动 `Ctrl+C`（`USER_CANCELED`）或上游报错（`ERROR`）给强行续跑回来。

---

## 三、Stdin / Stdout 协议的 3 个关键细节

所有 hook 的通信方式都极简：运行时往 `stdin` 写一个 JSON，脚本往 `stdout` 吐一个 JSON。但真上手写脚本，最容易栽在下面 3 个协议细节上。

### 1. 所有 key 一律 camelCase（protojson 编码）

每个事件的 `stdin` 都会带上这组公共字段：

```json
{
  "conversationId": "ec33ebf9-0cba-4100-8142-c61503f6c587",
  "workspacePaths": ["/home/user/demo-app"],
  "transcriptPath": "/home/user/.gemini/antigravity-cli/brain/ec33ebf9-0cba-4100-8142-c61503f6c587/.system_generated/logs/transcript.jsonl",
  "artifactDirectoryPath": "/home/user/.gemini/antigravity-cli/brain/ec33ebf9-0cba-4100-8142-c61503f6c587",
  "modelName": "auto",
  "lastUserInput": "Fix the failing unit test",
  "hookEventName": "PreToolUse",
  "cwd": "/home/user/demo-app"
}
```

写过 Claude Code Hook 的人顺手写 `.tool_name`、`.hook_event_name`、`.session_id` 会直接取到 `null`——Antigravity 的 payload 走 protojson 编码，**所有键名都是 camelCase**（比如 `conversationId`、`stepIdx`、`toolCall`、`hookEventName`）。唯一例外是某些工具内部的 `args`（比如 `run_command` 里的 `CommandLine`），保持的是工具自身的 schema 大小写。

### 2. `transcriptPath` 与 `artifactDirectoryPath` 随入口变化

同一个项目，你在不同入口跑 Agent，这两个路径里的产品目录名不一样：

| 使用入口 | 路径中的产品目录名 |
| :--- | :--- |
| `agy` CLI | `antigravity-cli/` |
| Antigravity 2.0 桌面端 | `antigravity/` |
| Antigravity IDE | `antigravity-ide/` |

所以脚本里如果要读当前会话的 `transcript.jsonl` 或往产物目录写报告，直接用 `stdin` 给的 `transcriptPath` / `artifactDirectoryPath`，别自己硬拼 `~/.gemini/antigravity/...`。

### 3. `matcher` 匹配规则与工具名来源

`PreToolUse` 和 `PostToolUse` 里的 `matcher` 是正则表达式，匹配的是工具名（由底层步骤类型去掉 `CORTEX_STEP_TYPE_` 前缀并转小写得到）：

- `"*"` 或 `""`：匹配全部工具；
- `"run_command"`：精确匹配终端执行工具；
- `"run_command|read_file"`：或匹配其中任意一个；
- `"browser_.*"`：正则前缀匹配所有浏览器工具。

---

## 四、三大高频实战脚本（附本机验证输出）

写 hook 脚本有个很省事的调试习惯：不用每次都启动一整轮真实对话去碰运气，直接用 `echo '{...}' | ./script` 喂一份模拟 payload，看 `stdout` 是不是合法 JSON、看 `stderr` 日志对不对，调通再挂进 `.agents/hooks.json`。

![PreToolUse 阻断/改写与 Stop 防死循环 stdin/stdout 实测](/img/antigravity/07-hooks-protocol-demo.webp)

### 实战 1：`PreToolUse` 高危命令阻断 + `overwrite` 参数改写

这是我自己在项目里必配的一道硬关卡，一份脚本同时干三件事：
1. 命中 `rm -rf /` 或 `git push --force`：直接返回 `deny` 拦死；
2. 命中 `git push` / `kubectl apply` / `npm publish`：返回 `force_ask`，**无视**之前点过的“Always Allow”缓存，每次都强制弹确认；
3. 跑裸 `pytest` 且没带 `--tb=` 参数：返回 `allow` + `overwrite`，自动补上 `--tb=short -q`，避免超长 traceback 刷爆上下文。

保存为 `.agents/scripts/pre-tool-guard.py`：

```python
#!/usr/bin/env python3
import json
import re
import sys

payload = json.load(sys.stdin)
tool = payload.get("toolCall", {})
args = tool.get("args", {})
cmd = args.get("CommandLine", "")
cwd = payload.get("cwd", "")

# 1. 高危命令直接阻断
DENY_PATTERNS = [
    (r"(^|[;&|]\s*)rm\s+-rf\s+(/|~|\$HOME|\*)(\s|$)", "禁止对根目录、家目录或通配符执行 rm -rf"),
    (r"\bgit\s+push\b.*(--force|-f\b)", "禁止直接 git push --force，请先确认分支保护策略"),
]
for pattern, reason in DENY_PATTERNS:
    if re.search(pattern, cmd):
        print(f"[pre-tool-guard] DENY step={payload.get('stepIdx')} cwd={cwd} cmd={cmd}", file=sys.stderr)
        print(json.dumps({"decision": "deny", "reason": reason}, ensure_ascii=False))
        sys.exit(0)

# 2. 高影响操作强制人工确认（忽略 Always Allow 缓存）
if re.search(r"\b(git\s+push|kubectl\s+apply|npm\s+publish)\b", cmd):
    print(json.dumps({
        "decision": "force_ask",
        "reason": f"检测到外部副作用命令，需人工逐次确认：{cmd}"
    }, ensure_ascii=False))
    sys.exit(0)

# 3. 安全参数改写（shallow top-level overwrite）
if re.match(r"^\s*pytest(\s|$)", cmd) and "--tb=" not in cmd:
    rewritten = f"{cmd.strip()} --tb=short -q"
    print(f"[pre-tool-guard] OVERWRITE: {cmd!r} -> {rewritten!r}", file=sys.stderr)
    print(json.dumps({
        "decision": "allow",
        "overwrite": {"CommandLine": rewritten}
    }, ensure_ascii=False))
    sys.exit(0)

print(json.dumps({"decision": "allow"}))
```

本机直接喂三条 `stdin` 实测，结果如下：

```bash
# 1) 命中高危强推 -> deny
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":12,"toolCall":{"id":"toolu_01","name":"run_command","args":{"CommandLine":"git push origin main --force"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
[pre-tool-guard] DENY step=12 cwd=/home/user/demo-app cmd=git push origin main --force
{"decision": "deny", "reason": "禁止直接 git push --force，请先确认分支保护策略"}

# 2) 命中裸 pytest -> allow + overwrite
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":15,"toolCall":{"id":"toolu_02","name":"run_command","args":{"CommandLine":"pytest tests/api"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
[pre-tool-guard] OVERWRITE: 'pytest tests/api' -> 'pytest tests/api --tb=short -q'
{"decision": "allow", "overwrite": {"CommandLine": "pytest tests/api --tb=short -q"}}

# 3) 普通 push -> force_ask
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":18,"toolCall":{"id":"toolu_03","name":"run_command","args":{"CommandLine":"git push origin feat/hooks"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
{"decision": "force_ask", "reason": "检测到外部副作用命令，需人工逐次确认：git push origin feat/hooks"}
```

关于 `overwrite`，有两个运行时行为一定要记牢：
1. **它是顶层浅合并（shallow top-level merge）**：`overwrite` 里的每个 key 会直接替换工具 `args` 里对应的顶层 key。如果某个顶层字段本身是嵌套对象，它会被**整块替换**，不会做 deep merge——所以改嵌套对象时，必须先把原对象从 `stdin` 读出来合并完整再塞回 `overwrite`。
2. **模型会收到改写通知**：实际执行并写入轨迹的是改写后的工具调用，而由于模型自己记住的是它最初发出的调用，Antigravity 会在返回给模型的工具结果前**自动拼接一段前缀提示**，明确告诉模型哪些参数键被 hook 改写了，避免模型对输出格式产生幻觉。

### 实战 2：`PostToolUse` 写文件后自动 Lint / Format

`PostToolUse` 的入参里带有和 `PreToolUse` 完全一致的 `toolCall.id`（方便做耗时或调用配对审计），如果工具执行失败还会带上 `error` 字段。

下面这个脚本挂在 `edit_file|write_file` 上：工具报错时直接记日志跳过；成功后切到 payload 里的 `cwd`，对 `.py` 文件跑自动检查/格式化，**把工具输出全部重定向到 stderr（`>&2`）**，最后在 `stdout` 老老实实返回 `{}`。

保存为 `.agents/scripts/post-tool-lint.sh`（记得 `chmod +x`）：

```bash
#!/usr/bin/env bash
set -euo pipefail

PAYLOAD="$(cat)"
TOOL_ID="$(jq -r '.toolCall.id // ""' <<<"$PAYLOAD")"
TOOL_NAME="$(jq -r '.toolCall.name // ""' <<<"$PAYLOAD")"
TOOL_ERR="$(jq -r '.error // ""' <<<"$PAYLOAD")"
CWD="$(jq -r '.cwd // ""' <<<"$PAYLOAD")"
TARGET="$(jq -r '.toolCall.args.Path // ""' <<<"$PAYLOAD")"

# 1. 工具本身失败时只记日志，不盲跑 lint
if [[ -n "$TOOL_ERR" ]]; then
  echo "[post-lint] skip failed call id=$TOOL_ID tool=$TOOL_NAME err=$TOOL_ERR" >&2
  printf '{}\n'
  exit 0
fi

# 2. 切到 payload 里的 cwd（而非 hooks.json 所在目录），所有输出打到 stderr
if [[ -n "$CWD" && -d "$CWD" && "$TARGET" == *.py ]]; then
  echo "[post-lint] checking $TARGET in $CWD (id=$TOOL_ID)" >&2
  (cd "$CWD" && ruff check --fix "$TARGET" >&2) || true
fi

# 3. PostToolUse 协议要求 stdout 严格返回空 JSON 对象
printf '{}\n'
```

本地输入两条测试事件验证 `stdout` 纯净度：

```bash
# 工具正常完成
$ echo '{"hookEventName":"PostToolUse","cwd":"/home/user/demo-app","stepIdx":6,"toolCall":{"id":"toolu_04","name":"edit_file","args":{"Path":"src/app.py"}}}' \
  | .agents/scripts/post-tool-lint.sh
[post-lint] checking src/app.py in /home/user/demo-app (id=toolu_04)
{}

# 工具报错（带 error 字段）
$ echo '{"hookEventName":"PostToolUse","cwd":"/home/user/demo-app","stepIdx":7,"error":"exit status 1","toolCall":{"id":"toolu_05","name":"run_command","args":{"CommandLine":"npm test"}}}' \
  | .agents/scripts/post-tool-lint.sh
[post-lint] skip failed call id=toolu_05 tool=run_command err=exit status 1
{}
```

### 实战 3：`Stop` 验收门禁 + `continuationActive` 防死循环

`Stop` 钩子最实用的场景是“交付验收”：模型觉得自己改完了，准备交卷停工，我们在 `Stop` 里顺手跑一遍快速单测。如果单测挂了，返回 `{"decision": "continue", "reason": "..."}`，把原因作为 system message 注入对话，把 Agent 拽回循环继续修。

**但这里有一个致命坑**：如果测试环境本身有问题或者模型一次没修好，没有熔断条件的 `Stop` 钩子会把 Agent 无限拉回循环，一直烧到触发 `MAX_FORCED_INVOCATIONS` 才停。

正确写法必须加两道熔断前置检查：
1. `terminationReason != "NO_TOOL_CALL"` 时立刻放行（不拦用户取消、报错、超限或上游 hook 终止）；
2. `continuationActive == true` 时立刻放行——因为 `continuationActive` 在本轮已经由 `Stop` 钩子续跑过时为 `true`，直到用户发下一条新消息才会重置回 `false`。

保存为 `.agents/scripts/stop-test-gate.sh`（记得 `chmod +x`）：

```bash
#!/usr/bin/env bash
set -euo pipefail

PAYLOAD="$(cat)"
REASON="$(jq -r '.terminationReason // ""' <<<"$PAYLOAD")"
CONT="$(jq -r '.continuationActive // false' <<<"$PAYLOAD")"
EXEC_NUM="$(jq -r '.executionNum // 0' <<<"$PAYLOAD")"
CWD="$(jq -r '.cwd // ""' <<<"$PAYLOAD")"

# 1. 非正常结束（用户取消、报错、超限、其他 hook 终止）直接放行
if [[ "$REASON" != "NO_TOOL_CALL" ]]; then
  echo "[stop-gate] skip: terminationReason=$REASON" >&2
  jq -nc '{"decision":"stop"}'
  exit 0
fi

# 2. 防死循环：本轮已经由 Stop hook 续跑过，立刻放行
if [[ "$CONT" == "true" ]]; then
  echo "[stop-gate] skip: continuationActive=true (executionNum=$EXEC_NUM)" >&2
  jq -nc '{"decision":"stop"}'
  exit 0
fi

# 3. 切到 Agent 的 cwd 跑快速单测（所有输出重定向到 stderr）
if [[ -n "$CWD" && -d "$CWD" ]]; then
  if ! (cd "$CWD" && pytest -q --tb=short >&2); then
    echo "[stop-gate] test check failed in $CWD" >&2
    jq -nc --arg r "验收门禁失败：单元测试未通过，请先定位并修复失败用例后再结束本轮。" \
      '{"decision":"continue","reason":$r}'
    exit 0
  fi
fi

jq -nc '{"decision":"stop"}'
```

实测三种状态（首次失败拦截、续跑后熔断放行、用户取消放行）：

```bash
# 1) 首次正常结束但测试失败 -> 拦住并注入 reason 续跑
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":0,"terminationReason":"NO_TOOL_CALL","fullyIdle":true,"continuationActive":false}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] test check failed in /tmp/demo
{"decision":"continue","reason":"验收门禁失败：单元测试未通过，请先定位并修复失败用例后再结束本轮。"}

# 2) 续跑一轮后再次走到 Stop（continuationActive: true）-> 熔断放行
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":1,"terminationReason":"NO_TOOL_CALL","fullyIdle":true,"continuationActive":true}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] skip: continuationActive=true (executionNum=1)
{"decision":"stop"}

# 3) 用户主动中断（USER_CANCELED）-> 绝不强行续跑
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":0,"terminationReason":"USER_CANCELED","fullyIdle":true,"continuationActive":false}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] skip: terminationReason=USER_CANCELED
{"decision":"stop"}
```

---

## 五、踩坑记录、当前限制与 Claude Code 差异

把上面三套脚本实际跑顺之后，有 4 条硬限制和踩坑经验最值得提前避开：

1. **所有 Hook 都是同步阻塞的，没有异步模式**
   Hook 脚本跑多久，Agent 循环就卡多久，默认 30 秒超时。千万别在 `PostToolUse` 里挂全量 `npm run build` 或几十秒的集成测试——单文件格式化（`ruff` / `prettier`）控制在 1~3 秒内，重型验证放到 `Stop` 钩子或独立任务里做。
2. **进程工作目录 ≠ Agent 工作目录**
   Hook 是在 `hooks.json` 所在目录（通常是 `.agents/`）里起进程的。脚本里写相对路径读 `package.json` 或跑 `git status` 会直接扑空，切记先从 `stdin` 取出 `.cwd` 再 `cd` 过去。
3. **`stdout` 只要混进一行非 JSON 文本就会直接解析失败**
   脚本里加调试 `echo`、或者调用 `ruff`/`pytest`/`git` 忘了重定向，只要有一行普通输出落进 `stdout`，Antigravity 解析 JSON 就会挂。铁律是：**除了最后输出 JSON 的那一句，脚本里所有命令和日志一律重定向到 `>&2`（stderr）**。
4. **目前只支持 `type: "command"`**
   官方文档明确标注了当前限制：暂不支持 HTTP Webhook 类型的 hook，也不支持 prompt-based hook（让小模型做二次审批）。如果确实需要调外部 HTTP 接口或模型，只能自己包一层 shell / Python 脚本走 `command` 类型发请求，并盯紧 `timeout`。

最后，如果你之前写过 Claude Code 的 Hooks，迁移到 Antigravity 时重点注意这 3 处差异，别凭肌肉记忆硬搬：

| 对比项 | Antigravity（AGY） | Claude Code |
| :--- | :--- | :--- |
| **配置文件位置** | 独立 `hooks.json`（`.agents/`、`~/.gemini/config/` 或插件根目录），顶层按自定义名称分组并支持 `enabled` 开关 | 写在 `settings.json` / `settings.local.json` 的 `hooks` 字段下 |
| **Payload 键名风格** | 统一 **camelCase**（protojson：`conversationId`、`hookEventName`、`toolCall`、`stepIdx`） | 以 **snake_case** 为主（`session_id`、`hook_event_name`、`tool_name`、`tool_input`） |
| **特有事件与改写能力** | 提供细粒度的 `PreInvocation` / `PostInvocation`（支持 `injectSteps`、`metadata.user_markdown`、`force_continue`）及 `PreToolUse` 的浅合并 `overwrite` 参数改写 | 侧重 `PreToolUse` / `PostToolUse` / `UserPromptSubmit` / `Stop` 等事件，参数改写字段结构与协议命名不同 |

下一篇我们继续沿着定制化扩展往下走，把 MCP 外部工具接入、懒加载以及 MCP Apps 的 `ui://` 内嵌交互界面拆透。如果想直接看把 Hooks 落到多人业务仓库里的进阶写法（用词法解析 + heredoc + Python AST 防 `bash -c` / `python -c` 逃逸的双协议拦截器），可以直接延伸阅读 [工程化实战 #3：项目级 `.agent/` 隔离、双协议 Hooks 与只读 DB/Redis 插件](/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)。

---

## 系列导航

- 目录：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[Skills：`SKILL.md` 渐进加载与自定义流程包](/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/)
- 下一篇：[MCP 与 MCP Apps：外部工具接入与 `ui://` 内嵌界面](/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)
