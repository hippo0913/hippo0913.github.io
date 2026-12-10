---
title: Agent Harness 搭建手册：规则目录、沙箱与 Hooks 最小闭环
date: 2026-12-10 09:10:00
updated: 2026-12-10 16:20:00
tags:
  - 工程化实战
  - 上下文与规则
  - Hooks 与自动化
  - MCP 与工具集成
categories:
  - AI 工具系列
series: harness-engineering
series_index: 1
description: 给现有 Git 仓库配齐 Agent Harness 最小护栏：精简 AGENTS.md、JSON 任务清单、OS 沙箱、MCP 最小权限与可运行 Hooks 脚本。
cover: /img/harness-engineering/01-setup-cover.webp
---

往仓库根目录塞一份 500 行的提示词，拦不住 Coding Agent 跑出破坏性命令，也挡不住它跨模块乱改代码。更常见的情况是，它测都没跑完就急着宣布“已经修好了”。靠文字反复叮嘱，模型经常转头就忘。

这篇按步骤拆解一套能直接装进现有 Git 仓库的最小护栏，大概半小时能配齐。核心就四块东西：精简的规则目录、落盘的 JSON 任务清单、OS 沙箱与 MCP 权限边界，以及带自动拦截和报错反馈的 Hooks 脚本。

**环境前提**：本地有 Git 2.30+、Python 3.10+、`jq`，以及 Claude Code 或 OpenAI Codex CLI；启用 OS 沙箱时，Linux / WSL2 需要 `bubblewrap`（`bwrap`）和 `socat`，macOS 直接用系统自带的 `sandbox-exec`。

<!-- more -->

---

## 一、整体结构：仓库里要放哪几类文件

Birgitta Böckeler 在 Martin Fowler 博客里把外围约束分成两类：**行动前给方向（Guides）** 和 **行动后做校验（Sensors）**。落到代码仓库里，按职责分成四层，根目录尽量克制，别和业务代码混作一团：

| 层级 | 管什么 | 对应文件 | 业界参考 |
| :--- | :--- | :--- | :--- |
| 规则导航 | 行动前指路，告诉 Agent 东西在哪 | `AGENTS.md`、`ARCHITECTURE.md` | OpenAI ~100 行索引；HumanLayer 根目录 `< 60` 行 |
| 状态与任务 | 跨会话记进度、防删改验收项 | `docs/`、`feature_list.json`、`claude-progress.txt`、`init.sh` | Anthropic 长任务交接三件套 |
| 执行与隔离 | 限制读写目录、网络和工具权限 | `.claude/settings.json`（sandbox）、`config.toml`、Git Worktree、`.mcp.json` | Claude Code `bwrap`/`Seatbelt`；Codex 沙箱与审批分离 |
| 自动校验 | 执行前拦截高危命令，结束前查门禁 | `.claude/hooks/`、自定义 linter、CI | Claude `PreToolUse`/`Stop` `exit 2`；OpenAI 6 层依赖 linter |

目录骨架长这样：

```text
repo-root/
├── AGENTS.md                        # 唯一入口索引（< 100 行）
├── CLAUDE.md                        # 可选薄包装：只写 @AGENTS.md
├── ARCHITECTURE.md                  # 架构分层与模块边界说明
├── init.sh                          # 启动环境与基线冒烟脚本
├── feature_list.json                # 结构化任务与验收步骤
├── claude-progress.txt              # 跨会话交接日志
├── docs/
│   ├── design-docs/                 # 模块设计文档（按需读取）
│   └── exec-plans/                  # 阶段计划与决策记录
├── .mcp.json                        # 项目级 MCP 服务声明
└── .claude/
    ├── settings.json                # 沙箱、权限与 Hooks 注册
    └── hooks/
        ├── pre_bash_guard.py        # 执行前拦截高危命令与误改清单
        └── stop_quality_gate.py     # 收尾前跑快速 Schema/类型校验
```

接下来从上往下，按 4 步把这套最小闭环搭起来。

---

## 二、Step 1 写入口索引：把 `AGENTS.md` 当目录，别当百科

给仓库写规则时，最常踩的坑是把代码风格、业务背景、部署步骤全塞进根文件。HumanLayer 的实测提到，前沿模型能稳定遵守的离散指令大概就 **150–200 条**，而 Claude Code 自己的系统提示词已经占掉约 **50 条**。根文件一膨胀到几百行，模型注意力被摊薄，真正关键的限制反而容易漏。

OpenAI 用 Codex 跑 5 个月交付约 100 万行代码、1500 个 PR 时，就把根目录 `AGENTS.md` 压在 **100 行以内**（HumanLayer 甚至建议 `< 60` 行）。根文件只当目录，具体规范拆进 `ARCHITECTURE.md`、`docs/design-docs/` 和 `docs/exec-plans/`，需要时再读。

下面是一个约 35 行的最小模板，可以直接改吧改吧放进仓库：

```markdown
# AGENTS.md

开工前先读完本页索引，再按当前任务按需读取对应子文档。

## 1. 核心命令
- 基线冒烟：`bash ./init.sh`
- 快速检查：`npm run typecheck && npm run lint`
- 单测回归：`npm test -- <path>`

## 2. 文档索引（按需读取）
- 架构分层与依赖方向：`ARCHITECTURE.md`
- 模块设计规范：`docs/design-docs/`
- 当前阶段计划：`docs/exec-plans/`
- 功能验收清单：`feature_list.json`
- 上次交接记录：`claude-progress.txt`

## 3. 硬边界（配合 Hooks 和 Linter 执行）
- 每次会话只认领 `feature_list.json` 里 1 个 `passes: false` 条目。
- 不准修改 `feature_list.json` 的既有字段或删减测试断言，只在验证全通过后把 `passes` 改为 `true`。
- 不准跨层引用；如果 linter 报依赖方向错误，按报错提示调整文件位置。
- 结束前必须跑通基线冒烟，提交原子 Git commit 并更新交接日志。

## 4. 开工顺序
1. 执行 `git status` 并读取 `claude-progress.txt`。
2. 运行 `bash ./init.sh` 确认基线正常。
3. 完成单一功能并验完，再更新状态收尾。
```

有两类东西不要往 `AGENTS.md` 里写：一是缩进、引号、import 排序这类代码格式化规则，交给 `ruff`、`eslint` 或 `prettier` 跑就行，用自然语言交代既废上下文又管不住；二是过时的一次性排障流水账，留在里面只会误导后面的会话。关于规则文件瘦身和多工具复用，之前单独写过 [写好 CLAUDE.md 的 7 个反模式](/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) 和 [一套规范驱动双工具](/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)。

---

## 三、Step 2 落盘状态与任务清单：`init.sh`、JSON 与交接日志

上下文窗口迟早会用完，新开一个会话时 Agent 完全不记得上一轮干了什么。Anthropic 在 2025 年 11 月的长任务实践里，把建档（Initializer）和逐项开发（Coding）拆开，靠磁盘上的三个文件衔接状态。

### 为什么任务清单用 JSON 而不是 Markdown

用 `TODO.md` 画 `- [ ]` 复选框时，长任务里模型偶尔会顺手改写验收要求，或者直接删掉难做的子项来提前收工。Anthropic 实测换成固定结构的 `feature_list.json` 后，模型很少破坏 JSON 格式或偷偷删条目；更重要的是，外层 Hook 脚本可以直接用 `jq` 校验字段有没有少。

在根目录建一份 `feature_list.json`：

```json
[
  {
    "id": "AUTH-001",
    "category": "functional",
    "description": "用户使用正确邮箱与密码登录后返回有效会话 Cookie",
    "steps": [
      "启动本地服务并访问 /login 页面",
      "输入测试账号并提交表单",
      "校验接口返回 200 且 Set-Cookie 带 HttpOnly 标记",
      "刷新 /dashboard 确认保持登录态"
    ],
    "passes": false
  },
  {
    "id": "AUTH-002",
    "category": "security",
    "description": "连续 5 次密码错误后触发临时限流并返回 429",
    "steps": [
      "使用错误密码连续提交 5 次 POST /api/login",
      "第 6 次请求校验状态码为 429 且响应含 Retry-After 头"
    ],
    "passes": false
  }
]
```

规则就一条：初始化时把所有条目的 `passes` 设为 `false`，后续只有在跑完 `steps` 全部步骤后，才允许把对应条目的 `passes` 改成 `true`。

### 用 `init.sh` 检查基线，用日志接续上下文

新会话最怕一上来就在已经坏掉的分支上接着改代码。写一个幂等、快速失败的 `init.sh`，把依赖检查、类型校验和待办计数收成一条命令：

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "[init] 1/3 检查工作区与关键依赖..."
command -v jq >/dev/null || { echo "缺少 jq，请先安装"; exit 1; }
jq -e 'type == "array" and length > 0' feature_list.json >/dev/null

echo "[init] 2/3 校验类型与静态规则..."
if [ -f package.json ]; then
  npm run --silent typecheck
fi

echo "[init] 3/3 统计待完成特性..."
PENDING=$(jq '[.[] | select(.passes == false)] | length' feature_list.json)
echo "[init] 基线正常，当前待完成条目数: ${PENDING}"
```

给它加上执行权限（`chmod +x init.sh`）。再在根目录放一个 `claude-progress.txt`，每次会话结束追加四五行固定格式的记录：

```text
[2026-12-10 10:15] feature=AUTH-001 status=done commit=a1b2c3d
verified: init.sh passed; auth e2e suite (4/4) passed
next: AUTH-002 (login rate-limit middleware)
notes: 限流计数依赖内存存储，单测需清理状态避免污染
```

下一轮开工时，读一遍交接日志再跑一遍 `bash ./init.sh`，半分钟内就能知道上次停在哪、当前分支健不健康。

---

## 四、Step 3 配好执行隔离：OS 沙箱、Worktree 与 MCP 权限

光靠应用层正则黑名单防不住绕过：一条 base64 编码的 Shell 命令或临时脚本就能躲过去。真正靠谱的隔离得下沉到操作系统沙箱、Git 工作树和工具白名单。

### 1. OS 级文件系统与网络沙箱

Claude Code 在 `.claude/settings.json` 里直接支持 OS 沙箱。Linux / WSL2 底层用 `bubblewrap`（`bwrap`）做文件系统隔离、`socat` 做网络过滤，macOS 用内置的 `sandbox-exec`。建议把降级裸跑的口子关死：

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  }
}
```

三个字段很直白：`enabled` 开沙箱；`allowUnsandboxedCommands: false` 禁止被拦下的命令退回宿主机重跑；`failIfUnavailable: true` 保证缺 `bwrap` 或 `socat` 时直接报错停机，不会悄悄裸跑。

如果同时用 OpenAI Codex CLI，在 `~/.codex/config.toml` 里把沙箱范围和人工审批策略分开配：

```toml
# 限制写入仅在当前工作区目录内
sandbox_mode = "workspace-write"
# 只有尝试越出沙箱或执行高危动作时才弹窗确认
approval_policy = "on-request"
```

需要同时跑多个分支任务时，叠一层 Git Worktree 隔开目录：`claude --worktree feature-auth`（或者先手动 `git worktree add ../wt-auth -b feat/auth`）。每个 Agent 改自己的工作目录，真改乱了把整个 worktree 删掉就行，主分支不受影响。

### 2. MCP 权限：分开看暴露面和放行权

接上 MCP（Model Context Protocol）服务器后，权限要拆成两件事管：

- **暴露哪些工具（Exposure）**：加载进上下文的工具 Schema 越多，越占 Token，也越容易误调用。只挂载当前任务真用得上的服务器。
- **允许调哪些工具（Approval）**：靠 `permissions.allow` / `deny` 或 SDK 的 `allowed_tools` 白名单卡住执行权。

这里有个容易忽略的坑：MCP 工具声明里的 `readOnlyHint` 是服务端自己标上去的，**只算参考提示（advisory only）**，不算安全边界。如果服务端有 Bug 或隐式写操作，标了 `readOnlyHint: true` 的工具照样会改外部状态，别拿它当免审放行的依据。

配权限规则时，记住 Claude Code 的裁决顺序（从高到低）：

```text
PreToolUse hooks  ──▶  deny rules  ──▶  ask rules  ──▶  permission modes  ──▶  allow rules
  (最高拦截权)          (硬拒绝)        (人工确认)         (如 plan/acceptEdits)    (白名单放行)
```

拦和放不一样：`PreToolUse` 返回拒绝或 `exit 2` 的优先级最高（哪怕开了 `bypassPermissions` 也能拦住），但 Hook 返回 `allow` **绕不过** `settings.json` 里的静态 `permissions.deny`，两层叠加着生效。

---

## 五、Step 4 挂上 Hooks 和带修复提示的 Linter

没有即时反馈时，Agent 很容易一路改到底，最后交一坨带报错的代码。把常见拦截挂进 Hooks，出错时立刻把原因回注给模型，它下一轮自己就能改回来。

### 1. 在 `.claude/settings.json` 注册 `PreToolUse` 和 `Stop`

把上面的沙箱、静态拒绝规则和两类 Hook 合进同一份 `.claude/settings.json`：执行 Shell 命令前过一遍 `PreToolUse`，准备收工前过一遍 `Stop`。

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  },
  "permissions": {
    "deny": [
      "Read(.env)",
      "Read(.env.*)",
      "Bash(rm -rf *)",
      "Bash(git push --force*)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/pre_bash_guard.py"
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/stop_quality_gate.py"
          }
        ]
      }
    ]
  }
}
```

Claude Code 调 Hook 时会通过 `stdin` 传进含 `tool_name` 和 `tool_input` 的 JSON。约定很简单：`exit 0` 放行，`exit 2` 硬拦下，并且把脚本打到 `stderr` 的文案喂回模型，让它照着改。

### 2. `PreToolUse` 守卫脚本（`.claude/hooks/pre_bash_guard.py`）

拦住高危 Shell 命令，也顺手挡住通过 Shell 重定向覆盖 `feature_list.json` 的操作：

```python
#!/usr/bin/env python3
"""PreToolUse guard: block destructive shell commands and contract tampering."""
import json
import re
import sys

BLOCKED_PATTERNS = [
    (
        re.compile(r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*f\b|\brm\s+-[a-zA-Z]*f[a-zA-Z]*r\b"),
        "禁止执行 rm -rf。请改用 git clean -n 预演或精确删除单个临时文件。",
    ),
    (
        re.compile(r"\bgit\s+push\b.*(?:--force|-f\b)"),
        "禁止强推远端分支。如需同步提交，请先人工确认后再操作。",
    ),
    (
        re.compile(r"\bgit\s+reset\s+--hard\b"),
        "禁止使用 git reset --hard 丢弃改动。请改用 git checkout -- <file> 局部恢复。",
    ),
    (
        re.compile(r"(?:>|tee\s+|sed\s+-i).*feature_list\.json"),
        "禁止通过 Shell 覆盖重写 feature_list.json。请用 Edit 工具仅修改已验证条目的 passes 字段。",
    ),
]


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError as exc:
        print(f"[guard] 无法解析 Hook JSON 输入: {exc}", file=sys.stderr)
        return 2

    cmd = str(payload.get("tool_input", {}).get("command", ""))
    for pattern, remediation in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            print(f"[guard BLOCKED] 命令触发防线: {cmd}", file=sys.stderr)
            print(f"[remediation] {remediation}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

> 说明：`rm -rf` 和 `git push --force` 同时写在 `permissions.deny` 和脚本里是有意分层的——前者做硬拒绝，后者在被拦截时通过 `[remediation]` 告诉模型该换哪条安全命令。正则本身只能防常见误操作，防刻意绕过还是要靠前面的 OS 沙箱和下面的 `Stop` 校验。

### 3. `Stop` 收尾校验脚本（`.claude/hooks/stop_quality_gate.py`）

在模型准备交卷前，检查 `feature_list.json` 的 JSON 结构和必填字段还在，顺手跑一遍 10 秒内能结束的类型检查。开头先判断 `stop_hook_active`，防止修不过时陷进无限循环：

```python
#!/usr/bin/env python3
"""Stop hook quality gate: validate contract schema and run fast lint."""
import json
import subprocess
import sys
from pathlib import Path

REQUIRED_KEYS = {"id", "category", "description", "steps", "passes"}


def check_feature_contract(path: Path) -> str | None:
    if not path.exists():
        return "缺少 feature_list.json，请先确认工作区文件完整。"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return f"feature_list.json JSON 语法损坏：{exc}"
    if not isinstance(data, list) or not data:
        return "feature_list.json 必须是非空数组。"
    for idx, item in enumerate(data):
        if not isinstance(item, dict) or not REQUIRED_KEYS.issubset(item):
            return f"feature_list.json 第 {idx} 项缺少必填字段：{sorted(REQUIRED_KEYS)}"
        if not isinstance(item.get("passes"), bool):
            return f"feature_list.json 第 {idx} 项 passes 必须为布尔值。"
    return None


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError:
        payload = {}

    # 防止 Stop 门禁连续阻断导致死循环
    if payload.get("stop_hook_active"):
        return 0

    err = check_feature_contract(Path("feature_list.json"))
    if err:
        print(f"[stop-gate BLOCKED] {err}", file=sys.stderr)
        return 2

    if Path("package.json").exists():
        res = subprocess.run(
            ["npm", "run", "--silent", "typecheck"],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if res.returncode != 0:
            msg = (res.stderr or res.stdout).strip()[-600:]
            print(f"[stop-gate BLOCKED] typecheck 未通过：\n{msg}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

两条 Hook 的完整交互如下：

{% mermaid %}
sequenceDiagram
    participant Agent as Coding Agent
    participant Gate as Hook Gate
    participant Env as Sandbox / Linter
    participant Repo as Git Repo

    Agent->>Gate: PreToolUse (stdin JSON)
    alt 命中高危正则
        Gate-->>Agent: exit 2 + stderr 修复提示
        Agent->>Agent: 改写安全命令重试
    else 校验放行
        Gate->>Env: exit 0 放行执行
        Env->>Repo: 沙箱内写文件 / 跑测试
        Env-->>Agent: 返回执行输出
    end

    Agent->>Gate: Stop 准备结束会话
    Gate->>Env: 校验 JSON 清单 + 快速 Lint
    alt 检查未通过
        Gate-->>Agent: exit 2 + stderr 报错行号
        Agent->>Agent: 修复遗留问题
    else 全部通过
        Gate-->>Agent: exit 0 允许交付
    end
{% endmermaid %}

### 4. 把修复建议写进自定义 Linter 报错里

普通 linter 只报一句 `Import forbidden`，模型经常要猜两三轮才改对。OpenAI 分享的 Codex 做法很实用：把每个业务域固定成 6 层单向依赖：

```text
Types ──▶ Config ──▶ Repo ──▶ Service ──▶ Runtime ──▶ UI
```

日志、鉴权这类横切能力统一从 `Providers` 注入。一旦检测到反向引用（比如 `Repo` 导入了 `Service`），报错信息直接带出改法：

```text
[ARCH-001] 依赖方向违规: src/repo/user_repo.ts 导入了 src/service/auth.ts
允许顺序: Types -> Config -> Repo -> Service -> Runtime -> UI
修复指引: 请将共享类型下沉至 src/types/，或通过 Providers 接口向 Service 注入依赖。
```

模型看到这条提示不用再去翻架构文档，一般一轮就能改对。更多 Hook 编排细节可看 [用 Hooks 保卫你的 Claude Code 工作流](/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) 和 [AGY 项目级极速门禁](/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)。

---

## 六、配完先跑一遍自检，顺手避开 3 个常见坑

文件放齐后别急着派发任务，先跑下面 5 条命令验一下配置有没有生效：

```bash
# 1) 校验 feature_list.json 结构和字段完整（预期退出码 0，输出条目数）
jq -e 'select(type == "array" and all(.[]; has("id") and has("category") and has("description") and has("steps") and (.passes | type == "boolean"))) | length' feature_list.json

# 2) 模拟高危命令触发 PreToolUse 拦截（预期退出码 2，stderr 打印 [guard BLOCKED]）
printf '{"tool_name":"Bash","tool_input":{"command":"rm -rf build/"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 3) 模拟安全命令放行（预期退出码 0，无 stderr 输出）
printf '{"tool_name":"Bash","tool_input":{"command":"git status --short"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 4) 验证 Stop 收尾门禁自检（预期退出码 0）
printf '{"stop_hook_active":false}' \
  | python3 .claude/hooks/stop_quality_gate.py; echo "exit=$?"

# 5) 验证基线冒烟脚本与 OS 沙箱依赖（预期退出码 0）
bash ./init.sh && ((command -v bwrap && command -v socat) || command -v sandbox-exec)
```

预期结果：第 1 条打出一个正整数（比如 `2`）；第 2 条打印 `[guard BLOCKED]`、`[remediation]` 和 `exit=2`；第 3、4 条静默返回 `exit=0`；第 5 条打印 `[init] 基线正常` 并输出沙箱命令路径。

最后提醒 3 个搭环境时最容易踩的坑：

- **别把耗时几分钟的全量测试塞进 `Stop` Hook**：模型每次准备停手都会触发 `Stop`，超过十几秒甚至超时，会拖死交互甚至把 Agent 卡进死循环。`Stop` 里只放 10 秒内能跑完的契约校验、类型检查和改动文件 Lint，全量单测和 E2E 留给明确验收步骤或 CI。
- **别只信 `readOnlyHint` 或提示词里的“不要删库”**：涉及外部写操作、敏感目录或生产凭证，只能靠 OS 沙箱、`permissions.deny` 和 `PreToolUse` 拦住。
- **别把 `AGENTS.md` 当补丁本一直往里追加**：每次出错就加十行文字，两周后冲破 200 行反而稀释核心约束。机械检查下沉给 linter，高危拦截交给 Hook，长说明放 `docs/`，根目录尽量保持干净。

---

**相关阅读**

- [Agent Harness 工程化笔记 · 目录](/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness 使用教程：从单会话交接到多 Agent 实战](/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/)
- [Agent Harness 避坑笔记：大厂复盘里最值钱的几条经验](/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)
