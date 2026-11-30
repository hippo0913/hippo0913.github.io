---
title: Python SDK 二次开发与 Claude Code 完整迁移对照
date: 2026-11-28 20:00:00
updated: 2026-11-28 20:00:00
tags:
  - Antigravity
  - Gemini
  - 工程化实战
categories:
  - Antigravity 实战
series: antigravity
series_index: 15
description: 拆解 google-antigravity Python SDK 的异步上下文管理、CapabilitiesConfig 权限开关与 thoughts/tool_calls 流式监听，并给出从 Claude Code、Cursor、Codex、Gemini CLI 无痛迁移到 AGY 的完整实操清单。
cover: /img/antigravity/15-sdk-migration-cover.webp
---

前面 14 篇基本把 Antigravity（AGY）作为 CLI 工具和团队平台的玩法拆完了。收官这一篇处理两个很现实的落地问题：一是当 Shell 脚本里的 `agy -p` 不够用、需要把 Agent 直接嵌进 Python 服务或自动化评测套件时，官方 Python SDK 怎么写；二是如果你手里已经攒了一堆 Claude Code、Cursor、Codex 或 Gemini CLI 的 MCP、Skills、Subagents 和规则文件，怎么一次性迁过来，而且随时能零残留回滚。

这两件事我都按官方 `sdk.md` 参考文档和内置 `migrate-agent-settings` 技能逐条核对过，下面直接上干货和容易踩坑的边界。

<!-- more -->

## 1. 什么时候用 Python SDK，而不是 `agy -p`？

第 02 篇讲过非交互模式 `agy -p --output-format stream-json`。日常在 GitHub Actions 里加一步自动审查，或者在 Shell 管道里做文本加工，直接用 CLI 就够了，没必要引入 Python 依赖。

但只要进入下面几种场景，切到 `google-antigravity` Python SDK 会顺手得多：

| 对比维度 | `agy -p --output-format stream-json` | `google-antigravity` Python SDK |
| --- | --- | --- |
| 典型场景 | Shell 管道、CI 单步命令、快速脚本 | Python 服务内嵌、自动化测试与评测框架 |
| 事件消费 | 手工解析 stdout 里的 JSONL 文本流 | 直接迭代正文流、`thoughts` 和强类型 `tool_calls` |
| 策略与权限 | 依赖全局配置、仓库配置与 CLI 参数 | 代码里通过 `LocalAgentConfig` 与 `CapabilitiesConfig` 声明 |
| 交互复用 | 单轮无头调用或配合 `--resume` 续跑 | 可用 `run_interactive_loop` 两行拉起定制终端助手 |

一句话区分：外部调度用 `agy -p`，需要和现有 Python 业务代码、pytest 断言、异步日志系统打通时，直接用 Python SDK。

![google-antigravity Python SDK 运行架构与 Claude Code 四生态迁移映射](/img/antigravity/15-sdk-migration-map.webp)

## 2. `google-antigravity` Python SDK 实战拆解

### 2.1 安装：必须走 PyPI wheel，别裸拷源码

官方 SDK 仓库在 GitHub 的 `google-antigravity/antigravity-sdk-python`，安装命令很简单：

```bash
pip install google-antigravity
```

{% note warning %}
**安装硬提醒**：不要为了图省事从源码仓把 `.py` 文件直接拷进项目里跑。SDK 依赖一份编译好的运行时二进制文件，这份二进制只随 PyPI 上对应平台的 wheel（platform-specific wheel）一起分发。始终用 `pip install google-antigravity` 安装，才能拿到匹配的运行时二进制。
{% endnote %}

### 2.2 核心对象与“默认只读”安全设计

SDK 的入口非常克制，核心就三个类：`Agent`、`LocalAgentConfig` 和 `CapabilitiesConfig`。

- `Agent(config)` 是一个异步上下文管理器，用 `async with Agent(config) as agent:` 启动和释放。底层二进制发现、工具装配、Hook 注册和默认策略加载全部由它接管，离开代码块自动清理。
- `LocalAgentConfig(system_instructions=..., capabilities=...)` 负责声明系统提示词和能力边界。它**默认以只读模式启动**（read-only by default），不传 `capabilities` 时模型只能读不能改；只有显式传入 `capabilities=CapabilitiesConfig()`，才会打开 `edit_file`、`run_command` 等写文件与命令执行能力。

先看一个最简读写示例，跑通初始化和正文流式输出：

```python
import asyncio
import sys
from google.antigravity import Agent, LocalAgentConfig, CapabilitiesConfig


async def main() -> None:
    # 默认只读；显式传入 CapabilitiesConfig() 才开启 edit_file / run_command 等写工具
    config = LocalAgentConfig(
        system_instructions="You are an expert assistant for codebase navigation.",
        capabilities=CapabilitiesConfig(),
    )

    async with Agent(config) as agent:
        # agent.chat() 会立即返回响应对象，不阻塞当前协程
        response = await agent.chat("Write a short python script to list files.")

        async for token in response:
            sys.stdout.write(token)
            sys.stdout.flush()
        print()


if __name__ == "__main__":
    asyncio.run(main())
```

### 2.3 三大流式通道与 CI 异步审计脚本

`await agent.chat(...)` 返回的 `response` 对象同时暴露三条异步流，特别适合在工程里做监控和测试断言：

1. **正文 Token 流**：`async for token in response:`，逐段拿最终回答文本；
2. **思考过程流**：`async for thought in response.thoughts:`，实时监听模型的推理 delta，可以单独写进评测日志或前端调试面板，不污染正文输出；
3. **强类型工具调用流**：`async for call in response.tool_calls:`，实时拿到强类型的工具调用事件，直接读取 `call.name` 和 `call.args`。

下面是一个可以直接改造成 CI 巡检或评测脚本的完整例子。这里刻意不传 `capabilities`，让 Agent 运行在默认的只读模式下，再用 `asyncio.gather` 并发消费正文、思考流和工具调用流，最后用断言验证没有触发任何写工具：

```python
import asyncio
import json
import sys
from pathlib import Path
from google.antigravity import Agent, LocalAgentConfig


async def stream_answer(response) -> str:
    chunks: list[str] = []
    async for token in response:
        sys.stdout.write(token)
        sys.stdout.flush()
        chunks.append(token)
    print()
    return "".join(chunks)


async def collect_thoughts(response) -> list[str]:
    thoughts: list[str] = []
    async for thought in response.thoughts:
        thoughts.append(str(thought))
    return thoughts


async def audit_tool_calls(response) -> list[dict]:
    records: list[dict] = []
    async for call in response.tool_calls:
        print(f"[ToolCall] {call.name} args={call.args}", file=sys.stderr)
        records.append({"name": call.name, "args": call.args})
    return records


async def run_ci_audit() -> None:
    # 不传 capabilities：强制保持默认只读模式
    config = LocalAgentConfig(
        system_instructions=(
            "你是 CI 安全巡检助手。仅读取仓库配置并输出风险清单，严禁修改文件。"
        ),
    )

    async with Agent(config) as agent:
        response = await agent.chat(
            "检查当前仓库的 CI 配置与脚本，列出存在高权限或凭据泄露风险的位置。"
        )
        answer, thoughts, tool_calls = await asyncio.gather(
            stream_answer(response),
            collect_thoughts(response),
            audit_tool_calls(response),
        )

    # 持久化审计轨迹，便于评测回溯
    Path("audit-trace.json").write_text(
        json.dumps(
            {
                "answer_length": len(answer),
                "thought_chunks": len(thoughts),
                "tool_calls": tool_calls,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    # 在测试套件中直接对强类型 tool_calls 做断言
    write_tools = {"edit_file", "write_file", "run_command"}
    violated = [c["name"] for c in tool_calls if c["name"] in write_tools]
    assert not violated, f"只读巡检触发了非预期写工具: {violated}"


if __name__ == "__main__":
    asyncio.run(run_ci_audit())
```

### 2.4 两行代码拉起定制交互终端

如果你的目标不是无人值守跑批，而是给团队封装一个带固定系统提示词和权限集的内部命令行助手，不用自己写 `input()` 循环，直接复用 SDK 内置的 `run_interactive_loop`：

```python
import asyncio
from google.antigravity import Agent, LocalAgentConfig, CapabilitiesConfig
from google.antigravity.utils.interactive import run_interactive_loop


async def main() -> None:
    config = LocalAgentConfig(
        system_instructions="你是本仓库发布值班助手，所有变更前先总结影响面。",
        capabilities=CapabilitiesConfig(),
    )
    async with Agent(config) as agent:
        await run_interactive_loop(agent)


if __name__ == "__main__":
    asyncio.run(main())
```

跑起来就是一套开箱即用的多轮交互终端，比自己在业务代码里手搓状态维护省事很多。

![Python SDK 流式消费 thoughts/tool_calls 与可逆迁移插件实操速查](/img/antigravity/15-sdk-stream-demo.webp)

## 3. 从 Claude Code / Cursor / Codex / Gemini CLI 无痛迁移

很多老玩家想试 AGY，但迟迟不动手，原因是已经在 Claude Code 或 Cursor 里养了一整套 MCP、命令、子代理和规则文件，重配一遍太费劲，又怕迁移把原工具的环境搞乱。

### 3.1 官方推荐策略：可逆单插件四步迁移

AGY 内置了 `migrate-agent-settings` 技能，直接在对话里告诉它“帮我把本机的 Claude Code / Cursor / Codex 配置迁到 Antigravity”就能触发。它的设计非常稳健，核心思路就一条：**把所有迁过来的东西装进同一个独立插件目录**（默认建议 `~/.gemini/config/plugins/migrated-settings/`），绝不碰原工具的任何文件。

整个过程强制分四步走：

1. **Discover**（只读盘点）：扫描本机四个生态的配置路径，同时对比 `~/.gemini/config/` 里 AGY 已有的 MCP、Skills、插件和当前已加载的规则（比如 `~/.gemini/GEMINI.md` 若已经生效就会自动跳过，避免重复注入）；
2. **Confirm**（确认计划）：按来源分组汇总数量和名称，说明哪些项会被跳过，绝不在对话里打印 Token 或 API Key 明文。**在用户明确确认前，一步都不会写磁盘**；如果扫描到了当前工作区里的 `.mcp.json` 或 `.cursor/rules/`，也会提前提醒“放进全局插件后会对所有工作区生效”，方便你决定留不留；
3. **Write**（写入单插件）：生成 `plugin.json`（只保留 `name`、`displayName`、`version`、`description` 四个有效字段）、`mcp_config.json`、`skills/`、`agents/`、`rules/`；
4. **Hand back**（校验交付）：重读校验 `plugin.json` 和 `mcp_config.json` 能否正常解析为 JSON，然后给出插件页链接 `customization://migrated-settings`。

这样做最大的好处是**完全可逆**：想对比测试或回滚时，在插件页关掉它，或者删掉 `~/.gemini/config/plugins/migrated-settings/` 这一个目录，就能一秒恢复干净状态，原来的 Claude Code / Cursor 丝毫无损。

{% mermaid %}
flowchart TD
    A["Step 1: 只读盘点旧工具资产<br/>Claude Code / Codex / Cursor / Gemini CLI"] --> B{"Step 2: 按资产类型分流"}
    B -->|"MCP / Skills / Commands<br/>Subagents / Rules"| C["Step 3: 写入可逆单插件<br/>~/.gemini/config/plugins/migrated-settings/"]
    B -->|"Claude plugins/<br/>Gemini extensions/"| D["使用原生命令直导<br/>agy plugin import claude / gemini"]
    B -->|"Hooks / Permissions<br/>Cursor DB 规则 / 旧 SSE"| E["人工按新契约处理<br/>重写规则或 mcp-remote 桥接"]
    C --> F["Step 4: 校验 JSON 合法性<br/>交付 customization://migrated-settings"]
    F --> G{"是否声明了 MCP variables?"}
    G -->|"是: 插件默认禁用"| H["在插件页填完变量后手动启用"]
    G -->|"否: 自动加载"| I["下一轮对话直接生效"]
{% endmermaid %}

### 3.2 四生态配置文件映射总表

如果你打算自己核对或手动整理，下面这张 4 列表格对应 `migrate-agent-settings` 扫描的全部路径：

| 来源工具 | MCP 配置位置 | Skills / Commands / Subagents | Rules / 指令文件 |
| --- | --- | --- | --- |
| Claude Code | `~/.claude.json`（顶层 `mcpServers`）；`<workspace>/.mcp.json` | `~/.claude/skills/*/SKILL.md`；`~/.claude/commands/*.md`；`~/.claude/agents/*.md` | `~/.claude/CLAUDE.md` |
| Codex | `~/.codex/config.toml` 的 `[mcp_servers.<name>]` | `~/.codex/skills/*/SKILL.md`；`~/.codex/prompts/*.md` | `~/.codex/AGENTS.md` |
| Cursor | `~/.cursor/mcp.json`；`<workspace>/.cursor/mcp.json` | — | `<workspace>/.cursor/rules/*.mdc` |
| Gemini CLI | `~/.gemini/settings.json` 的 `mcpServers` | `~/.gemini/commands/**/*.toml` | `~/.gemini/GEMINI.md` |

### 3.3 迁移时最容易踩坑的 5 条转换规则

机器迁完或手工改造时，真正决定“能不能直接跑起来”的，是下面这 5 处细节差异：

#### 1. Claude Code Subagent 工具名重映射与必填字段

Claude Code 的 `~/.claude/agents/*.md` 迁到插件 `agents/<name>.md` 后，正文保留作 system prompt，但 YAML frontmatter 必须做四处改写：

- **显式声明角色**：写上 `subagent: true` 和 `mainAgent: false`，防止它变成主 Agent；
- **显式声明工具列表**：在 AGY 里如果省略 `tools`，只会给一个极小的只读默认集；所以如果原 Claude agent 没写 `tools`（代表全开），迁移时要显式补全为 `[read_file, edit_file, write_file, run_command, manage_task, search_web]`；
- **按对应关系翻译工具名**：`Read`、`Glob`、`Grep` 统一映射到 `read_file`；`Edit`、`MultiEdit` 映射到 `edit_file`；`Write` 映射到 `write_file`；`Bash` 映射到 `run_command` 和 `manage_task`；`WebSearch`、`WebFetch` 映射到 `search_web`；没有对应项的权限直接删掉并记录；
- **清理专有字段与防撞名**：删掉 `model` 和 `color`；如果名字和内置或已有 Agent（`self`、`browser`、`research`、`deepagent`、`review-agent`）冲突，加上来源前缀，例如改成 `claude-reviewer`。

#### 2. Slash Commands / Prompts 转 Skills，以及无 frontmatter 被丢弃的坑

- `~/.claude/commands/*.md`、`~/.codex/prompts/*.md` 和 Gemini CLI 的 `~/.gemini/commands/**/*.toml` 都会转成 `skills/<name>/SKILL.md`。Gemini 嵌套子目录路径用 `-` 拼接成技能名（比如 `git/commit.toml` 变成 `git-commit`），正文取命令正文（TOML 取 `prompt` 字段）；
- 命令里的 `$ARGUMENTS`、`$1`、`{{args}}` 需要改写成自然语言指令（例如“将上述步骤应用到用户当前请求上”）；
- **高频坑点**：Claude Code 允许 `SKILL.md` 不写 frontmatter 或漏掉 `name`，但 AGY 会直接丢弃这类文件。迁移时每个 `SKILL.md` 都必须有完整的 YAML frontmatter，且 `name` 与文件夹名严格一致、`description` 非空；原目录下的 `scripts/` 和 `references/` 一起整目录拷过来即可。

#### 3. Cursor `.mdc` 转 AGY Rules 的触发器与 glob 规范

Cursor 的 `<workspace>/.cursor/rules/*.mdc` 迁成独立的 `rules/<name>.md` 时，触发条件按这个优先级映射：

1. `alwaysApply: true` → `trigger: always_on`；
2. 存在非空 `globs` → `trigger: glob`；
3. 存在非空 `description` → `trigger: model_decision`；
4. 两者全空 → `trigger: manual`。

另外有两条硬约束要提前处理：AGY 的 `globs` 必须是单个逗号分隔字符串，且匹配绝对路径和文件名，所以需要把 YAML 列表展平、把花括号 `**/*.{ts,tsx}` 展开成 `**/*.ts, **/*.tsx`，并给相对路径补上 `**/` 前缀（`src/**/*.ts` 改成 `**/src/**/*.ts`）。单个规则文件上限是 24 KB，原文件超长时不要静默截断，应主动拆分成多个按路径触发的规则，顺手把“使用 Bash 工具”这类旧工具专属措辞删掉。

#### 4. MCP 环境变量与 `variables` 的反直觉机制

这是迁移后 MCP 报错最多的一块。AGY 插件里的 `mcp_config.json` **不会自动展开操作系统的环境变量**！

- 合法字段只认 `command`、`args`、`env`、`cwd`、`url`、`headers`、`disabled`、`variables`（`type`、`timeout`、`trust`、`alwaysAllow` 会被忽略；Gemini CLI 的 `httpUrl` 与 Codex 的 `url` 统一映射到 `url`；Codex 的 `http_headers` 进 `headers`，`env_http_headers` 和 `bearer_token_env_var` 转成 `headers` 里的 `${X}` 加 `variables` 声明）；
- **删掉纯透传的环境变量条目**：如果你在原 stdio `env` 里写过 `"GITHUB_TOKEN": "${GITHUB_TOKEN}"`、`"GITHUB_TOKEN": "$GITHUB_TOKEN"` 或 Cursor 的 `"${env:GITHUB_TOKEN}"`，迁到插件里反而要删掉这一行——删掉后子进程直接继承当前环境的同名变量，留着且不配 `variables` 反而会把字面量字符串 `${GITHUB_TOKEN}` 传进去；
- **真正需要插值的占位符必须配好变量声明**：比如远程 MCP 的 `"Authorization": "Bearer ${API_KEY}"`，要把 `$X`、`${env:X}`、`${X:-default}` 统一改成 `${X}`（默认值写进描述），并在该 server 下声明 `variables` 数组（包含 `name`、`title`、`description`）。注意：只要插件里有任何一个 server 声明了 `variables`，插件默认以**禁用状态**启动，必须到插件页填完值后再手动启用；
- **所有路径提前展开成绝对路径**：`cwd` 不支持变量替换，且相对路径会相对插件目录本身解析，所以 `${workspaceFolder}`、`$HOME`、`~`、相对路径以及 `${CLAUDE_PLUGIN_ROOT}` 都要在写入前展开为真实绝对路径；如果 server 名字和 AGY 已有配置冲突，加上来源前缀（例如 `claude-github`）。

#### 5. 明确不能自动迁移的 4 类资产

不要指望脚本硬转下面这四样，直接按边界分流更省时间：

| 无法自动迁移的资产 | 原因 | 正确处理方式 |
| --- | --- | --- |
| Claude Code `settings.json` 中的 `hooks` 与 `permissions` | 工具名（`Bash`/`Edit`）与 protojson/规则语法不同 | 按本系列 #07（Hooks）和 #14（权限引擎）手工重写 |
| `~/.claude/plugins/` 与 `~/.gemini/extensions/` | 属于完整插件/扩展包，非零散用户配置 | 直接运行 `agy plugin import claude` 或 `agy plugin import gemini` |
| Cursor 客户端内置数据库里的个人用户规则 | 存在应用本地 DB，不在文件系统配置里 | 从 Cursor 设置界面复制出正文，放进 `~/.gemini/config/rules/` |
| 旧版 SSE 协议 MCP（`"type": "sse"` 或 `/sse`） | AGY 远程 MCP 面向 Streamable HTTP | 优先改连 `/mcp` 端点；无新版端点时改用 stdio 桥接 `npx -y mcp-remote <url>` |

## 4. 整套 15 篇今天就能落地的最小闭环

全系列写到这里正好 15 篇，不同角色没必要一口气把所有特性全配齐，按自己当下最痛的一环切入就行：

- **个人日常主力切换**：先跑一次 `migrate-agent-settings` 把旧工具的 MCP 和 Skills 收进 `migrated-settings` 可逆插件，再配好 `~/.gemini/config/AGENTS.md` 和顺手的快捷键与 `/plan`，当天就能无缝干活。
- **团队仓库标准化**：在项目根目录提交一份精简的 `AGENTS.md`、按路径拆好的 `.agents/rules/*.md`（控制在 24 KB 以内），再用 `hooks.json` 和权限 `deny` 规则把敏感文件与高危命令锁死，全员 `git pull` 即生效。
- **工程自动化与评测**：简单流水线先用 `agy -p --output-format stream-json` 接进 CI；需要把 Agent 嵌进 Python 测试套件、监控推理流并对 `tool_calls` 做严格断言时，再引入 `google-antigravity` Python SDK，从默认只读模式起步，按需放开 `CapabilitiesConfig`。

---

## 系列导航

- 目录：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[权限引擎、OS 终端沙盒与企业策略治理](/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/)
- 延伸阅读：[Google Antigravity（AGY）工程化实战 · 目录（共 5 篇）](/2026/11/28/antigravity/antigravity-advanced-series-index/) — 落地多仓库会话隔离、MCP 懒加载代理、双协议 Hooks 与跨机一键备份。
