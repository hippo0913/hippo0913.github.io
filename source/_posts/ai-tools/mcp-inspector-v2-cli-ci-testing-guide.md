---
title: MCP Inspector v2：CLI 门禁与压测实战
date: 2026-12-27 23:25:00
updated: 2026-12-27 23:25:00
tags:
  - MCP 与工具集成
  - 工程化实战
  - Hooks 与自动化
categories:
  - AI 工具系列
description: 实测 MCP Inspector v2.21.0：--cli 跑 stdio/HTTP 冒烟、--strict 校验、--load 压测与 mcpdo 复用，附退出码表。
cover: /img/ai-tools/mcp-inspector-cli-ci-cover.webp
---

写完一个 MCP Server 后，最磨人的环节往往是改完一行代码就得重启 Claude Code 或 Antigravity，再靠人工敲几轮对话确认工具没挂。`@modelcontextprotocol/inspector` 的旧版 v1 将在 2027 年 1 月 1 日结束维护，2026 年 12 月底发布的 `v2.21.0` 已把 Web UI、无头 `--cli`、终端 `--tui` 和连接复用工具 `mcpdo` 合并进同一个包，直接就能接入本地回归和 CI 门禁。

这篇基于本机实测环境（Ubuntu Linux 6.8、Node `v22.24.0`、`@modelcontextprotocol/inspector@2.21.0`、`@modelcontextprotocol/server@2.6.0`、`@modelcontextprotocol/node@2.1.3`），整理 v1 迁移差异、stdio 与 Streamable HTTP 自动化冒烟、`--strict` 契约校验、`--load` 延迟压测以及 `mcpdo` 的真实边界。

<!-- more -->

---

## 一、v1 停服在即，v2.21.0 改了哪些核心行为？

旧版 v1 拆成多个子包，最后一条安全补丁挂在 `v1-latest` 标签上，2027 年 1 月 1 日后不再维护。如果你手里还有 v1 时代的调试命令或 CI 脚本，升级到 `v2.21.0` 先核对下面这几项变化：

| 维度 | 旧版 v1 | 新版 v2.21.0（实测） |
| :--- | :--- | :--- |
| 安装与入口 | 拆分子包，以 Web UI 为主 | 单包 `@modelcontextprotocol/inspector`，统一提供 `--web` / `--cli` / `--tui` 和独立命令 `mcpdo` |
| Node 版本要求 | 较宽松 | 硬要求 `^22.23.4 \|\| ^24.22.1 \|\| >=26.12.1` |
| 工具报错退出码 | 工具返回 `isError: true` 常退出 `0` | 明确按故障类型返回非零退出码（如工具错退 `5`、鉴权错退 `3`） |
| 配置文件职责 | `--config` 混用读写 | `--config` 改为严格只读；可写目录改由 `--catalog` 管理（默认 `~/.mcp-inspector/mcp.json`） |
| 鉴权环境变量 | `MCP_PROXY_AUTH_TOKEN` | 改名为 `MCP_INSPECTOR_API_TOKEN`（用于 Web/API 鉴权，旧名仅作兼容回退） |
| 自动化新增能力 | 仅基础方法调用 | 新增 `--strict` Schema 可移植性门禁、`--load` 压测引擎、`--server-card`（SEP-2127） |

这里最容易把老流水线跑挂的有两处。第一是退出码收紧：过去在 CI 里调用一个返回 `isError: true` 的工具，脚本如果不自己用 `jq` 拆 JSON 就会误判通过，现在 v2 直接以退出码 `5` 失败。第二是 `--config` 和 `--catalog` 彻底拆开了——CI 里想读取仓库自带的 `mcp.json` 时优先传 `--config`，文件不存在会立刻报错，且永远不会往里回写状态，避免污染工作区或 `~/.mcp-inspector/mcp.json`。

---

## 二、Stdio 与 Streamable HTTP 冒烟实测

把自研 MCP Server 接进客户端之前，建议先用 `--cli` 把协议握手、参数类型和错误路径过一遍。不管是参照 [Google Antigravity MCP 与 MCP Apps 实战](/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) 还是 [精读官方文档：通过 MCP 将 Claude Code 连接到工具](/2026/03/18/ai-tools/official-docs/mcp/)，先脱离客户端自检，排查效率都高得多。

### 1. 本地 Stdio：自动类型推断与退出码验证

注意一个硬性语法约定：模式标志（`--cli`、`--web`、`--tui`）必须紧跟在 `mcp-inspector` 之后，后面再接目标命令和参数。

实测中我们用 `@modelcontextprotocol/server@2.6.0` 搭了一个最小 stdio Server，暴露两个工具：`lookup_zip`（接收字符串 `zip` 和布尔 `includeMeta`）和 `divide`（除数为 `0` 时返回 `isError: true`）。落地时把命令里的 `./stdio-server.mjs` 换成你自己的入口脚本即可：

```bash
# 1. 拉取工具清单（--quiet 抑制横幅与服务端 stderr，便于管道解析）
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/list --format json --quiet

# 2. 按 inputSchema 自动保留类型：00501 不会被误转成数字 501，true 会解析为布尔
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=00501 --tool-arg includeMeta=true \
  --format json --quiet

# 3. 若需要跳过 key=value 推断直接传原样 JSON，用 --tool-args-json（与 --tool-arg 互斥）
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-args-json '{"zip":"00501","includeMeta":false}' \
  --format json --quiet
```

第 2 条命令在本机返回的真实输出如下，可以看到带前导零的邮编完整保留成了字符串，布尔字段也正确落成 `boolean`：

```json
{"result":{"content":[{"type":"text","text":"{\"zip\":\"00501\",\"zipType\":\"string\",\"includeMeta\":true,\"includeMetaType\":\"boolean\"}"}]}}
```

再测一次 `divide(10, 0)`，stdout 会照常输出服务端响应体，stderr 打印结构化错误信封，进程退出码直接变成 `5`：

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name divide \
  --tool-arg a=10 --tool-arg b=0 --format json --quiet
echo "EXIT=$?"
```

```text
{"result":{"content":[{"type":"text","text":"Division by zero is not allowed"}],"isError":true}}
{"error":{"code":"tool_is_error","message":"Tool 'divide' returned isError:true."}}
EXIT=5
```

如果不想把启动命令硬编码在脚本里，可以准备一份只读 `ci-mcp.json`（标准 `mcpServers` 结构），再用 `--config ./ci-mcp.json --server local-stdio` 指向对应条目，实测同样干净返回 `EXIT=0`：

```json
{
  "mcpServers": {
    "local-stdio": {
      "command": "node",
      "args": ["stdio-server.mjs"]
    }
  }
}
```

### 2. 远程 Streamable HTTP：自动识别传输与非交互鉴权

`v2.21.0` 会根据 URL 路径自动判断传输协议：路径以 `/mcp` 结尾自动走 `http`（Streamable HTTP），`/sse` 走 `sse`，普通命令走 `stdio`；只有非标准路径才需要显式传 `--transport http`。

用 `@modelcontextprotocol/node@2.1.3` 的 `NodeStreamableHTTPServerTransport`（设 `sessionIdGenerator: undefined` 开启无状态模式）在 `http://127.0.0.1:18765/mcp` 启一个要求 `X-API-Key` 的测试服务，分别测试无凭证和带 Header 调用：

```bash
# 1. 不带凭证 + --stored-auth-only（禁止 CI 卡在交互式 OAuth 登录）
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --method tools/list --stored-auth-only --format json --quiet
echo "EXIT=$?"

# 2. 传入 --header 鉴权调用工具
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=10001 --tool-arg includeMeta=true \
  --format json --quiet
echo "EXIT=$?"
```

漏传 `X-API-Key` 时立即返回 `{"error":{"code":"auth_required","message":"Error POSTing to endpoint: {\"error\":\"Unauthorized\"}"}}` 且退出码为 `3`；补上 `--header` 后退出码 `0`。顺手测了一下指向未监听端口 `http://127.0.0.1:19999/mcp`（加 `--connect-timeout 1500`），返回 `{"error":{"code":"unreachable","message":"fetch failed","cause":"connect ECONNREFUSED 127.0.0.1:19999"}}`，退出码为 `4`。

---

## 三、用 `--strict` 拦住跨客户端 Schema 兼容性坑

开发自研 MCP Server 时有个常见暗坑：工具在 Claude Code 里注册正常，换到 Gemini 这类按 OpenAPI 子集做函数声明的客户端，却可能直接被拒收或丢掉约束。

`v2.21.0` 在 `--method tools/list` 上内置了 `--strict` 开关，专门扫描所有工具的 `inputSchema` 可移植性问题。往测试服务里塞了两种写法，跑下来一个报 Warning、一个直接阻断：

1. **数组联合类型（Warning，不阻断）**：在 Zod 里写 `z.union([z.string(), z.number()])`，序列化后变成 `"type": ["string", "number"]`。跑 `--strict` 后 stderr 给出明确提示：

```text
Warning: tool "bad_filter"
  Path: inputSchema.properties.filter
  Issue: `type` is an array (["string","number"]). This is legal JSON Schema, and some model providers recommend it for nullable fields, but it is less portable: a client that maps tool schemas onto a single-`type` dialect (such as the OpenAPI subset used for Gemini function declarations) may reject the tool or drop the constraint.
  Suggestion: Split it into `anyOf` branches, each with a single `type` — `{"anyOf": [{"type": "string"}, {"type": "number"}]}`.

0 errors, 1 warning across 1 tool.
```

2. **裸布尔 Schema（Error，直接退出 `6`）**：某些手写或透传的 JSON Schema 会把任意属性写成 `"payload": true`。用 `fromJsonSchema` 注册到服务端后执行：

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./bad-schema-server.mjs \
  --method tools/list --strict --format json --quiet
echo "STRICT_EXIT=$?"
```

实测不仅在 stdout 的 JSON 里附带了 `schemaFindings` 数组，stderr 也会输出完整路径与改写建议，并以**退出码 `6`** 直接拦停：

```text
Error: tool "broken_payload"
  Path: inputSchema.properties.payload
  Issue: Bare `true` used where a schema object is expected.
  Suggestion: Declare what the value actually is — e.g. `{"type": "object", "additionalProperties": true}` for a free-form object. That is a deliberate change of contract, not an equivalent rewrite: `true` accepts any JSON value at all.

1 error, 0 warnings across 1 tool.
{"error":{"code":"schema_unportable","message":"1 tool schema portability error found (--strict)."}}
STRICT_EXIT=6
```

把 `--method tools/list --strict` 放进 PR 检查，就能在代码合入前拦掉这类“本机客户端能跑、换个模型客户端就崩”的 Schema 隐患。

---

## 四、一行 `--load` 做并发压测与基线回归门禁

很多团队给 MCP Server 上线前根本没测过并发承载能力，等十几个 Agent 会话同时调过来才发现连接池打满或响应抖动。以前得自己用 k6 或脚本模拟 JSON-RPC 握手，现在 `v2.21.0` 的 `--cli` 直接内置了压测器。

对刚才的本地无状态 Streamable HTTP 服务跑一轮 8 并发、200 次请求的压测，顺便把结果保存成 `./baseline.json`，并设定 `p99 <= 200ms`、错误率为 `0` 的红线：

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 \
  --format json --quiet > ./baseline.json
```

本机实测拿到的真实指标如下（`EXIT=0`，节选核心指标）：

```json
{
  "result": {
    "tool": "lookup_zip",
    "concurrency": 8,
    "requestLimit": 200,
    "requests": 200,
    "ok": 200,
    "toolErrors": 0,
    "errors": 0,
    "errorRate": 0,
    "elapsedMs": 490.27,
    "throughput": 407.94,
    "okThroughput": 407.94,
    "latencyMs": {
      "min": 12.48,
      "mean": 19.18,
      "p50": 16.82,
      "p90": 29.25,
      "p95": 30.92,
      "p99": 49.79,
      "p999": 51.98,
      "max": 51.98
    }
  }
}
```

接着验证两个门禁动作。先把 `--load-max-p99` 故意压低到 `0.01`，stderr 立即报错并退出 `10`：

```text
{"error":{"code":"load_p99_exceeded","message":"Load threshold exceeded: p99 latency 27.53ms is above --load-max-p99 0.01ms."}}
EXIT=10
```

再测试 `--load-baseline ./baseline.json --load-max-regression 50`（要求本次运行的工具、并发数、请求数等形状与基线一致，否则退出 `1`），stderr 会直接打出逐项回归差值：

```text
Baseline ./baseline.json: p50 16.82ms -> 18.77ms (+11.59% worse), p99 49.79ms -> 47.01ms (-5.58% worse), error rate 0% -> 0% (0 pts worse), ok throughput 407.94/s -> 377.68/s (+7.42% worse)
EXIT=0
```

如果服务有多个接口，还可以用 `--load-scenario <file>` 按权重混合压测 `tools/call`、`resources/read` 和 `prompts/get`，或者加 `--load-churn` 专门测频繁建连断连场景下的握手开销。

---

## 五、CI 退出码速查与一段可直接落地的门禁脚本

为了写脚本时不用翻源码，这里把 `v2.21.0` 内置的 CLI 退出码完整核对整理出来（标注“已实测”的均已在上面跑通验证）：

| 退出码 | 枚举名 | 触发条件 |
| :--- | :--- | :--- |
| `0` | `OK` | 调用、校验或压测全部通过（已实测） |
| `1` | `USAGE` | 参数写错、未知选项、基线配置不匹配或未预期错误（已实测） |
| `2` | `NO_APP` | `--app-info` 探测发现该工具未挂载 MCP App UI |
| `3` | `AUTH_REQUIRED` | 服务端返回 401/需要登录且启用了 `--stored-auth-only`（已实测） |
| `4` | `UNREACHABLE` | DNS 解析失败、连接被拒或超过 `--connect-timeout`（已实测） |
| `5` | `TOOL_ERROR` | 工具返回 `isError: true` 或工具名不存在（已实测） |
| `6` | `SCHEMA_UNPORTABLE` | `--method tools/list --strict` 发现 Error 级 Schema 兼容性问题（已实测） |
| `7` / `8` / `9` / `13` | `SKILL_*` | SEP-2640 `--verify` 检查 Skill 失败、未读完、缺摘要（`9` 需配合 `--require-digests`）或目录为空 |
| `10` | `LOAD_THRESHOLD_EXCEEDED` | `--load` 触发 p50/p95/p99、错误率、吞吐或回归阈值超标（已实测） |
| `11` | `RATE_LIMITED` | 服务端限流 |
| `12` | `FETCH_REFUSED` | 内置 SSRF 护栏（`fetch_refused`）拦截了内网或特殊 IPv6 地址 |
| `14` | `SERVER_EXITED` | stdio 子进程异常退出 |
| `15` | `SERVER_CARD_CHECK_FAILED` | `--server-card`（SEP-2127）校验失败 |

可以参考 [一套规范驱动双工具：AGENTS.md、Skills 与 MCP 跨工具复用架构](/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) 的 CI 防漂移思路。把下面这段脚本挂进 GitHub Actions，就能把工具清单、契约检查、冒烟和延迟红线收成一道自动门禁：

```bash
#!/usr/bin/env bash
set -euo pipefail

# 面向带鉴权的 Streamable HTTP 服务；若测 stdio 服务请去掉 --header 并改用 TARGET=("$@")
TARGET="${1:?Usage: $0 <mcp-http-url>}"
: "${MCP_API_KEY:?MCP_API_KEY is required}"

export MCP_INSPECTOR_SECRET_STORE=memory
INSPECTOR=(npx --yes @modelcontextprotocol/inspector@2.21.0 --cli)

# 1. Schema 跨客户端兼容性门禁（Error 级退出 6）
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/list --strict --format json --quiet >/dev/null

# 2. 核心工具冒烟（工具返回 isError:true 直接退出 5）
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=00501 --format json --quiet >/dev/null

# 3. 轻量并发压测门禁（超 p99 或有失败直接退出 10）
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 --format json --quiet
```

---

## 六、实验性连接复用 CLI `mcpdo` 与 4 个实测踩坑边界

除了单次执行的 `--cli`，`v2.21.0` 包里还附带了一个实验性命令 `mcpdo`。它通过后台本地守护进程保持连接，让你先 `connect` 一次，后续连续执行多条命令就不用反复拉起服务端进程。

在终端或脚本里试用前，先全局安装或把本地 `./node_modules/.bin` 加入 `PATH`（不装全局也可以用 shell 函数包一层 `npx`）。接着用 `eval "$(mcpdo private)"` 起一个当前 Shell 隔离的私有守护进程，再加 `--idle-timeout` 防止测完忘关留下残留进程：

```bash
# 方式 A：先安装到全局（或本地安装后 export PATH="./node_modules/.bin:$PATH"）
npm install -g @modelcontextprotocol/inspector@2.21.0

# 开启当前 Shell 隔离的私有守护进程（仅导出 MCPDO_DAEMON_DIR 与 MCPDO_DAEMON_TOKEN）
eval "$(mcpdo private)"

# 给连接起别名用全局选项 --connection（简写 --conn；没有 --name 或 --as）
mcpdo --connection demo-http connect \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --idle-timeout 60s --format json

# 复用连接连续调用（参数用 key:=value，同样按 inputSchema 自动推断类型）
mcpdo @demo-http tools/list --format json
mcpdo @demo-http tools/call lookup_zip zip:=00501 includeMeta:=true --format json

# 清理连接与私有守护进程
mcpdo disconnect demo-http --plain
mcpdo daemon stop --plain
```

实际把整套流程在无头 Ubuntu 机器上跑完后，有 4 个坑和适用边界得提前说清：

1. **别把 `mcpdo` 当成毫秒级 RPC 客户端**：本机直调已安装的本地二进制（不含 `npx` 开销）连轻量 Node HTTP 服务时，`mcpdo @demo-http tools/call` 单次耗时约 `510ms`，冷启动 `--cli` 约 `771ms`。每次执行仍要起一次 Node CLI 进程与守护进程通信，差距并不悬殊。`mcpdo` 真正划算的是面对 Python、Docker 或连接池预热要 2–5 秒的重型 stdio Server，或者需要保持资源订阅与人工 Elicitation 交互的会话；重型服务的按需拉起思路也可以对照 [MCP 懒加载代理与 Chrome 会话标签组](/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)。
2. **无头 Linux 下 `memory` 密钥库会和 `mcpdo` 的 OAuth 冲突**：在没有 `libsecret` / GNOME Keyring 的 SSH 服务器或容器里，Inspector 默认会把 OAuth Token 和 stdio `env` 回落写到明文 `~/.mcp-inspector/secrets.json`（权限 `0600`）。跑一次性 `--cli` 门禁时设 `MCP_INSPECTOR_SECRET_STORE=memory` 最干净，但实测在 `mcpdo` 下设 `memory` 会直接告警。原因是 `mcpdo` 的后台守护进程和 OAuth 登录助手是两个独立进程，内存里的 Token 无法跨进程共享，登录完会报凭据刷新失败。需要持久化 OAuth 的无头环境应改用 `file` 模式并配 `MCP_INSPECTOR_SECRET_KEY_FILE` 开启 AES-256-GCM 加密，或者装好 `keyring` 服务。
3. **静态 Header 不会自动进密钥库**：官方文档和源码行为一致——OAuth Token 和 stdio `env` 会抽离到密钥库，但 `mcp.json` 里直接写死的静态 `headers`（例如明文 `X-API-Key`）会原样留在配置文件里。CI 场景一律通过命令行 `--header` 注入密钥环境变量，不要把带真实 Token 的配置文件提交进仓库。
4. **注意 Node 引擎底线与 `mcpdo connect` 参数命名**：`v2.21.0` 的 `engines.node` 要求 `^22.23.4 || ^24.22.1 || >=26.12.1`，Ubuntu 22.04/24.04 自带的旧版 Node 会直接失败。另外 `mcpdo` 给连接起别名只能用全局选项 `--connection <name>`（简写 `--conn`），没有 `--name` 或 `--as`（传后者会直接报 `unknown option`）；连接带 `--` 透传参数的 stdio 目标时，记得把 `--connection` 放在 `--` 之前。

如果只是偶尔看一眼工具返回，开 Web UI 点几下够用；一旦 MCP Server 进入团队协作和持续迭代，把 `--cli` 的 `--strict`、冒烟和 `--load` 接进 CI，比每次改完代码靠人工跟 Agent 对话排查省心得多。
