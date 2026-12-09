---
title: "Google Antigravity MCP 与 MCP Apps 实战：agy mcp、懒加载与 ui://"
date: 2026-11-28 18:50:00
updated: 2026-11-28 18:50:00
tags:
  - Antigravity
  - Gemini
  - MCP 与工具集成
categories:
  - Antigravity 实战
series: antigravity
series_index: 8
description: 实测 Antigravity MCP 配置：Stdio/Streamable HTTP（避开 /sse 坑）、agy mcp 命令、懒加载省 Token 与 ui:// 内嵌界面调试。
cover: /img/antigravity/08-mcp-apps-cover.webp
---

**Google Antigravity MCP（`mcp_config.json`）**负责把 Jira、数据库、文档检索与本机浏览器调试等外部工具按 Stdio 或 Streamable HTTP 接入 Agent，**MCP Apps（`ui://`）**则允许服务端直接在隔离 iframe 中渲染可点击交互的看板与表单界面。

把 MCP 真正用进日常研发流，通常会卡在三个地方：

1. **远程服务连不上**：拿了老文档里的 `/sse` 地址填进配置，握手直接失败；
2. **上下文突然变贵**：刚挂上 `chrome-devtools`、`memory`、`context7` 等三四个服务，还没开始写代码，上下文就先吃掉一两万 Token；
3. **纯文本输出交互太差**：工单列表、任务看板、数据库表结构全打印成几百行 Markdown，改个状态还得再打字让模型重跑一遍。

这篇基于本机 `agy v1.5.19` 实测与官方 `mcp_servers.md` / `mcp-app-development` 规范，完整拆解 `agy mcp` 命令参数红线、Lazy Loading 省 Token 机制与 `ui://` 内嵌界面排错（重型 MCP 代理封装见 [工程化实战 #2：MCP 懒加载代理](/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)，安装与全局常见故障见 [Antigravity 实战 FAQ](/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)）。

<!-- more -->

![MCP 传输架构与 MCP Apps ui:// 隔离 iframe 通信机制](/img/antigravity/08-mcp-and-apps-map.webp)

---

## 一、MCP 配置位置、两种传输与 `/sse` 大坑

在 Antigravity 里，MCP Server 统一写在 `mcp_config.json` 中，按生效范围分两个位置：

| 配置位置 | 生效范围 | 命名空间与变量支持 | 适用场景 |
| :--- | :--- | :--- | :--- |
| `~/.gemini/config/mcp_config.json` | 全局，所有会话自动生效 | 原样使用配置的 server 名 | 个人常用基础工具（文档查询、记忆库、浏览器调试） |
| `plugins/<name>/mcp_config.json` | 随所属插件启用/禁用 | 自动加前缀 `<plugin>_<server>`；支持 `${PLUGIN_ROOT}` 与 `${PLUGIN_DATA}` | 团队共享工具、带独立前端界面的 MCP Apps |

### 1. 仅支持两种传输：Stdio 与 Streamable HTTP

一份标准的 `mcp_config.json` 长这样：

```json
{
  "mcpServers": {
    "sqlite-helper": {
      "command": "sqlite-mcp-server",
      "args": ["/path/to/database.db"],
      "env": {
        "DB_READONLY": "true"
      }
    },
    "remote-service": {
      "url": "https://mcp.mycompany.com/mcp"
    }
  }
}
```

两种传输的字段非常干净：

- Stdio（本地进程）由 Language Server 直接拉起本地可执行文件或脚本，通过标准输入输出通信。必填 `command`，可选 `args`（字符串数组）和 `env`（注入进程的环境变量键值对象）。
- Streamable HTTP（远程服务）遵循 MCP 2025-03-26 规范，只需填 `url`（为了兼容早期配置，旧键名 `serverUrl` 也能识别）。

{% note warning %}
**高频大坑：不支持旧版 HTTP+SSE（MCP spec 2024-11-05）**
很多早期开源 MCP 服务默认暴露的是 `/sse` 端点。Antigravity **不支持**旧版 HTTP+SSE 传输，把 `url` 指向 `/sse` 会直接连接失败。远程服务必须填它的 Streamable HTTP 端点（通常是 `/mcp`）；如果上游服务确实只支持老 SSE 且短期没法升级，只能退一步，用 `mcp-remote` 这类 Stdio 桥接器包一层，在 `mcp_config.json` 里按 Stdio 方式配：
```json
{
  "mcpServers": {
    "legacy-sse-bridge": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://legacy.example.com/sse"]
    }
  }
}
```
{% endnote %}

### 2. 用 `agy mcp` 管理服务：记住参数顺序红线

不想手改 JSON 时，直接用 `agy mcp` 的 5 个子命令就行：`add`、`remove`、`list`、`enable`、`disable`。

我在本机跑 `agy mcp add --help` 时，里面有一条必须重点画线的规则：**所有 flags（`-e`/`--env`、`-H`/`--header`、`-t`/`--type`）必须写在 `<name>` 前面**，一旦把 `-e` 或 `-H` 顺手敲在 server 名字后面，命令会直接拒绝执行。

另外两个顺手的小规律：
- 目标参数以 `http://` 或 `https://` 开头时，CLI 会自动判定为 `http` 类型，一般不用额外加 `-t http`；
- 如果 Stdio 启动命令或它的参数本身以 `-` 开头，在 `<name>` 和命令之间插一个 `--` 做分隔，避免被 CLI 当成自身 flag 解析。

看三条最常用的真实写法：

```bash
# 1. 本地 Stdio：用 npx 拉起文件系统 MCP
agy mcp add fs npx -y @modelcontextprotocol/server-filesystem /work

# 2. 远程 Streamable HTTP：-H 必须写在 <name> 前面，https 自动识别为 http 类型
agy mcp add -H "Authorization: Bearer YOUR_TOKEN" api https://example.com/mcp

# 3. 带环境变量的容器化 Stdio：-e 在前，命令参数含 -i 时用 -- 隔离
agy mcp add -e GITHUB_TOKEN=ghp_xxx gh -- docker run -i ghcr.io/github/mcp
```

加完之后用 `agy mcp list` 查看状态，临时不用某套服务直接 `agy mcp disable <name>` 关掉，不用来回删配置再重新粘贴。在图形界面里，也可以从右上角 **Additional Options (...) > MCP Servers** 查看已连接的服务和工具清单。

---

## 二、懒加载（Lazy Loading）：别让工具 Schema 吃干上下文

在第 3 篇聊上下文预算时提过一个现实问题：MCP 挂得越多，System Prompt 越容易爆炸。

拿我这台机器上当前挂着的 4 个常见 MCP Server 实测一下，直接统计 `<appDataDir>/mcp/` 目录里落盘的工具 Schema 文件体积：

| MCP Server | 落盘文件数 | Schema 目录总字节 | 典型工具 |
| :--- | :--- | :--- | :--- |
| `chrome-devtools` | 38 个 JSON | 38,281 B | `new_page`、`take_snapshot`、`list_network_requests`、`evaluate_script` 等 |
| `context7` | 3 个（含 `instructions.md`） | 10,047 B | `resolve-library-id`、`query-docs` |
| `memory` | 9 个 JSON | 8,237 B | `create_entities`、`search_nodes`、`read_graph` 等 |
| `jira-internal` | 2 个 JSON | 8,209 B | `jira_get_issue`、`jira_search` |

仅仅 4 个常用服务，光工具定义 JSON 加起来就已经 **64,774 字节**（换算成 Token 大约 1.6 万到 2 万）。如果每个会话开场都把这些完整 JSON Schema 全量塞进 System Prompt（Eager 模式），哪怕我只是想让 Agent 改一行 Shell 脚本，第一轮发出去就得先白白背上近两万 Token 的工具说明书；挂到十几个服务时，上下文窗口直接被工具定义占去一大截。

Antigravity 默认用 **Lazy Loading（懒加载）** 化解了这个问题：

1. 首轮只暴露名录——System Prompt 里只列出每个已连接 MCP Server 的名称和工具名列表，几百 Token 就够了，不塞详细参数 Schema；
2. Schema 落盘按需读取——每个工具的完整 JSON 定义（以及可选的 `instructions.md` 最佳实践说明）被缓存到 `<appDataDir>/mcp/<serverName>/<toolName>.json`；
3. 调前读定义、统一路由执行——只有当模型判断某一步真的需要用某个 MCP 工具时，才会先 `read_file` 读对应的 `<toolName>.json` 拿准入参格式。随后再通过内置的 `call_mcp_tool`（MCP 资源则用 `list_resources` / `read_resource`）路由给 Language Server 执行。

实操里再配合一条收纳习惯效果更好：**高频基础工具放全局，低频或项目专属 MCP 封装进插件**。插件里的 MCP 会自动带上 `<plugin>_<server>` 命名空间防重名。不用的时候一键禁用插件，连名录都不会出现在提示词里，比把十几个服务全堆在全局 `~/.gemini/config/mcp_config.json` 里清爽得多。

{% note info %}
**延伸区分：Schema 懒加载 ≠ 进程/容器懒加载**
这里讲的内置 Lazy Loading 解决的是**上下文 Token 膨胀**（延迟加载工具 JSON Schema），但 `mcp_config.json` 里配置的本地进程或 Docker 容器默认仍会随会话一起启动。如果你挂了 Chrome DevTools 或 Docker 化的 Jira 这类重型 MCP、希望在真正 `tools/call` 时才按需拉起浏览器或容器，可以看进阶实战篇 [MCP 懒加载代理与 Chrome 会话标签组](/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)。
{% endnote %}

![agy mcp 命令实测与插件化 MCP 热刷新排错速查](/img/antigravity/08-mcp-cli-demo.webp)

---

## 三、MCP Apps（SEP-1865）：给 MCP 工具装上 `ui://` 交互界面

普通 MCP 工具只能返回文本或 JSON，模型读完再总结成文字贴进聊天框。遇到看板、可视化 Diff、日志过滤器、参数表单这类需要“看一眼并点几下”的场景，纯对话交互效率很低。

Antigravity 实现了 **MCP Apps（SEP-1865，`@modelcontextprotocol/ext-apps`）** 并补充了几项宿主扩展，让一个 MCP Server 不仅能吐数据，还能直接自带交互界面。

### 1. 整体运行机制

一个 MCP App 由服务端和前端两部分拼起来：

- **服务端**在同一个 MCP Server 上注册一个 `ui://` 协议的资源，MIME 类型必须严格写成 `text/html;profile=mcp-app`；
- **工具声明**在 `_meta.ui.resourceUri` 里指向这个 `ui://` 地址（旧平铺写法 `_meta["ui/resourceUri"]` 仍兼容；但只要 URI 不是以 `ui://` 开头，宿主就会直接丢弃整个 UI 元数据）；
- 宿主渲染方面，每当工具运行（或用户从入口主动打开），Antigravity 会**实时拉取**该 `ui://` HTML 文档（上限 **10 MiB**，**绝不写入对话轨迹**）。随后将其放进拥有独立 origin 的隔离 `iframe` 里，并通过 `postMessage` 上的 JSON-RPC 双向通信。

完整交互闭环如下：

{% mermaid %}
sequenceDiagram
    autonumber
    participant M as 模型 / 用户入口
    participant H as Antigravity 宿主 (LS + UI)
    participant S as MCP Server
    participant F as 隔离 iframe (ui:// App)

    M->>H: 调用带 _meta.ui.resourceUri 的工具（或点击入口传 {}）
    H->>S: tools/call（执行工具）
    H->>S: resources/read（实时拉取 ui:// HTML，<= 10 MiB，不存轨迹）
    S-->>H: 返回 content + structuredContent 与 HTML 文档
    H->>F: 独立 origin 渲染 iframe
    F->>H: app.connect()（ui/initialize + initialized）
    H-->>F: 返回 hostCapabilities 与 hostContext（主题/CSS变量）
    H-->>F: 推送 ontoolinput（入参）与 ontoolresult（结果 <= 1 MiB）
    Note over F: 用户在界面上编辑状态 / 点击查询大数据
    F->>H: app.callServerTool()（并发 <= 4，调用 app-only 工具）
    H->>S: 转发 tools/call 至同一 Server
    S-->>F: 返回最新数据或落盘确认
    F->>H: app.updateModelContext() / sendMessage()
    H-->>M: 挂上下文胶囊到下一条消息 / 触发模型继续处理
{% endmermaid %}

### 2. 服务端写法与三种宿主展示入口

以 Python FastMCP 风格的写法为例，把对话内嵌、侧边面板、全局整页和前端专用回调工具放在一起看最直观：

```python
APP_URI = "ui://tasks/app.html"

# 1. 仅在对话流中内嵌渲染
INLINE = {"ui": {"resourceUri": APP_URI}}

# 2. 同时挂载到侧边栏 "+" 菜单与左侧全局导航
PANE = {
    "ui": {"resourceUri": APP_URI},
    "com.google.antigravity/ui": {
        "entrypoints": [
            {"type": "aux_pane", "title": "Tasks"},
            {"type": "global", "title": "Tasks"},
        ]
    },
}

# 3. 仅允许前端 UI 回调，对模型完全隐藏
APP_ONLY = {"ui": {"visibility": ["app"]}}

mcp.tool(title="Create a task board", meta=INLINE)(create_board)
mcp.tool(name="open_tasks", title="Tasks", meta=PANE)(open_tasks)
mcp.tool(meta=APP_ONLY)(app_save_board)

mcp.resource(
    APP_URI,
    name="Tasks app",
    mime_type="text/html;profile=mcp-app",
    meta={"ui": {"prefersBorder": False}},
)(app_html)
```

三种展示入口的差异很关键，直接决定了前端要怎么写防错：

| 入口类型 | 配置方式 | 尺寸与行为 | 易踩坑点 |
| :--- | :--- | :--- | :--- |
| **对话内嵌（inline）** | 仅配 `_meta.ui.resourceUri` | 默认开启 auto-resize，起始 `150px`，随内容最高撑到 `800px` | 适合单次结果卡片，不适合放复杂多栏工作台 |
| **侧边辅助面板（`aux_pane`）** | `com.google.antigravity/ui.entrypoints` 配 `aux_pane` | 可从侧栏 `+` 菜单打开，铺满容器；对话中模型再次调用同一工具会**直接刷新已打开面板** | 很适合做“Agent 驱动 UI”；入口必须挂在有 `resourceUri` 的工具上否则会被丢弃 |
| **左侧全局整页（`global`）** | `com.google.antigravity/ui.entrypoints` 配 `global` | 从左侧边栏打开独立整页，铺满容器 | **无当前会话上下文**，宿主不提供 `message` 和 `updateModelContext`，必须按能力隐藏对应按钮 |

{% note info %}
**入口启动的隐形规则**：用户从 `+` 菜单或左侧边栏直接点开 MCP App 时，宿主会用**空对象 `{}`** 调用对应的工具。所以挂了 `entrypoints` 的工具，**所有参数都必须做成可选**，并在收到 `{}` 时返回一个可用的默认视图，不要一上来就因为缺参抛校验错误。
{% endnote %}

### 3. `visibility` 权限、1 MiB 轨迹上限与返回拆分

写 MCP App 工具时，有三道数据边界必须提前设计好：

1. 工具可见性（`visibility`）可选 `["model"]`、`["app"]` 或两者（省略或留空默认两者都有）。把保存状态、翻页查询、拉取全量明细这类纯 UI 交互接口标成 `["app"]`，既不会污染模型的工具列表，又能防止模型误调；反过来，如果某个工具 `visibility` 里不含 `"app"`，前端调用它会被宿主直接拦下。
2. 返回体一分为二——工具返回时同时填 `content`（给模型读的精简文字摘要）和 `structuredContent`（给前端渲染的结构化数据）。记住边界：**模型只看 `content`，App 会看到完整的 `CallToolResult` 对象**，不要把不想让模型读到的密钥或内部原始字段塞进返回结果。
3. 1 MiB 轨迹结果上限——Antigravity 存入对话轨迹的单次 `CallToolResult` 上限是 **1 MiB**。一旦超出，前端只会收到 `ontoolinput`（入参），收不到结果体。所以碰到大表格、长日志、大图元数据，主工具只返回轻量摘要和查询 ID，完整数据交给前端启动后调一个 `visibility: ["app"]` 的工具异步拉取。

### 4. 前端 SDK、宿主能力与 AGY 专属扩展

前端不要自己手搓 `window.postMessage` 协议——官方 SDK `@modelcontextprotocol/ext-apps`（Vanilla 用 `App`，React 用 `@modelcontextprotocol/ext-apps/react` 的 `useApp` 和 `useHostStyles`）已经把握手、版本协商、`ping`、自动撑高和消息校验都包好了。

因为默认 CSP 会拦截所有外部脚本和样式表，前端必须打包成**单个自包含 HTML 文件**（推荐 Vite + `vite-plugin-singlefile`，或者用 `esbuild --bundle` 内联进 HTML）。初始化代码记住一条铁律：**先挂好回调，再去调 `connect()` 握手**：

```ts
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'Tasks', version: '1.0.0' }, {});

// 必须在 connect() 之前注册，否则握手完成后瞬间推送的入参和结果会漏接
app.ontoolinput = ({ arguments: args }) => renderLoading(args);
app.ontoolresult = (result) => render(result.structuredContent);
app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

await app.connect();
const ctx = app.getHostContext();
if (ctx?.theme) applyDocumentTheme(ctx.theme);
if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
```

配色方面，宿主通过 `hostContext.styles.variables` 注入标准 CSS 变量（`--color-background-*`、`--color-text-*`、`--color-border-*`、`--color-ring-*`、`--font-sans`）。写样式时**一定要给 `var(...)` 带 fallback**（因为缺失的 token 不会被下发），并在 `onhostcontextchanged` 里重新调用 `applyHostStyleVariables`，否则用户切深浅主题时界面会花掉。

握手完成后，先查 `app.getHostCapabilities()` 再决定显示哪些交互按钮。宿主提供的能力清单如下：

| SDK / 扩展方法 | 依赖能力 | Antigravity 实际行为与限制 |
| :--- | :--- | :--- |
| `app.callServerTool()` | `serverTools` | 只能调所属 Server 自己已启用且含 `"app"` 可见性的工具；**每 App 最多 4 个并发在途请求**，关页或重载时自动 abort |
| `app.sendMessage()` | `message` | 仅支持文本；默认发往当前会话；带 `_meta: {"com.google.antigravity/message": {"target": "new"}}` 可在同项目新开后台会话并返回 `conversationId` |
| `app.updateModelContext()` | `updateModelContext` | 用 `text` / `resource_link` 替换待附加上下文（空 `content` 清空），在用户下一条消息上显示为**上下文胶囊**；仅应在用户点击操作后触发 |
| `app.openLink()` | `openLinks` | 仅允许 `http` / `https`，在外部打开链接 |
| `com.google.antigravity/toggle-aux-pane` | 未宣告（AGY 扩展） | 通过 `app.request()` 调用，传 `{"tabType": "fileView", "uri": "file:///..."}` 在侧边栏新开工作区文件 tab；无侧栏或 URI 无效返回 `{"isError": true}`，非 AGY 宿主返回 `-32601` |

调用 `toggle-aux-pane` 时因为 SDK 会丢弃未知 capability key，直接走通用 `app.request()` 并做好 `-32601` 降级即可：

```ts
const result = await app.request(
  {
    method: 'com.google.antigravity/toggle-aux-pane',
    params: { tabType: 'fileView', uri: 'file:///path/to/file.ts' },
  },
  z.object({ isError: z.boolean().optional() }).passthrough(),
);
```

### 5. 安全隔离、没有 Teardown 事件与 CSP 收口

写过浏览器插件或 WebView 的人，最容易在 MCP App 上踩三个安全与生命周期的坑：

1. 别指望浏览器本地存储。每个视图运行在独立新分配的 origin 的隔离 iframe 里，`localStorage`、`IndexedDB` 和 Cookie 要么直接不可用，要么在关闭/重载时被清空；而且跨视图互不共享。
2. AGY 不发送 `ui/resource-teardown`。iframe 被关闭、切走或重载前**不会给前端任何提前通知**，在途的 `tools/call` 也会被直接中断。千万别等“关闭前再保存”，用户每次改动状态都必须立刻通过 `app.callServerTool()` 调 app-only 工具落盘到服务端。
3. 默认 CSP 是 `default-src 'none'`。只放行内联 `<script>`/`<style>` 和 `data:`/`blob:` 类型的图片、字体、媒体，直接 `fetch`、WebSocket、嵌套 iframe 和表单提交全都会被拦死。如果确实需要外链资源，必须在 `ui://` 资源的 `_meta.ui.csp` 里按分类声明**裸 origin**（支持 `*.` 通配子域和端口；只要混进路径、引号或关键词，整条会被静默丢弃）：
   - `resourceDomains`：外部脚本、样式、图片、字体、媒体
   - `connectDomains`：`fetch`、XHR、WebSocket
   - `frameDomains`：嵌套 iframe
   - `baseUriDomains`：`<base href>`

   即便如此，能走 `app.callServerTool()` 调自家服务端完成的请求，就**不要**开 `connectDomains`——服务端本来就握有鉴权凭据，而且所有动作都留在 MCP 调用链里可审计。

---

## 四、插件化打包、单服热刷新与排错速查

把自研的 MCP Server 或 MCP App 封装成插件，是本地调试和团队分发最省心的方式。直接把目录放到 `~/.gemini/config/plugins/<name>/`，Antigravity 会自动发现，不需要额外跑安装或注册命令：

```text
~/.gemini/config/plugins/tasks/
├── plugin.json       # 必填：{"name": "tasks", "description": "..."}
├── mcp_config.json   # 该插件携带的 MCP Server 配置
├── bin/tasks-server  # 服务端可执行文件或启动脚本
└── assets/logo.svg   # 可选图标
```

`mcp_config.json` 里用内置占位符 `${PLUGIN_ROOT}`（展开为插件目录）和 `${PLUGIN_DATA}`（展开为该插件专属持久化数据目录），彻底告别硬编码绝对路径：

```json
{
  "mcpServers": {
    "tasks": {
      "command": "bash",
      "args": ["${PLUGIN_ROOT}/bin/tasks-server", "--data_dir=${PLUGIN_DATA}"]
    }
  }
}
```

注意命名空间规则：上面插件叫 `tasks`、里面的 server 键名也叫 `tasks`，运行时它的实际注册名是 `tasks_tasks`（`<plugin>_<server>`）。查日志、调 RPC 都要用这个全名。

### 1. 改代码不用重启整个客户端：单服热刷新 + 前端零编译迭代

新放进去的插件会被自动识别，但已经在跑的老 Server 进程还拿着旧代码。除了去 UI 里的 **MCP Servers** 设置手动点重启，我在开发调试时更习惯直接在 Antigravity 终端里调本地 Language Server 的 `RefreshMcpServers` RPC，只精准重启这一个服务：

```bash
curl -sf -H "Content-Type: application/json" \
  -H "x-codeium-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" \
  -d '{"serverName": "tasks_tasks"}' \
  "http://${ANTIGRAVITY_LS_ADDRESS:-localhost:5387}/exa.language_server_pb.LanguageServerService/RefreshMcpServers"
```

至于前端 UI 调试，因为 `ui://` HTML 每次打开都会实时向服务端拉取，只要让服务端优先从一个环境变量（比如 `TASKS_APP_HTML`）读取本地打包好的 HTML 路径即可。改完页面代码后重新构建单文件、关掉再重开视图，就能立刻看到最新界面，完全不用反复重启 MCP 进程。

### 2. MCP Apps 常见故障速查

把开发 MCP App 时最常遇到的几种现象和定位路径收在一张表里，真撞上了按行对照就行：

| 现象 | 常见根因 | 排查重点 | 对应解法 |
| :--- | :--- | :--- | :--- |
| 打开后直接报错、不显示界面 | 资源 MIME 不符、体积超限或未声明能力 | 确认资源返回 `text/html;profile=mcp-app`、非空文本且小于 `10 MiB`，服务端已宣告 `resources` 能力 | 修正 MIME 与能力声明，精简内联资源体积 |
| 界面一片白屏 | `app.connect()` 未执行/抛异常，或脚本被 CSP 拦掉 | 看控制台是否报 CSP 拦截或未打包外部 JS/CSS | 用 `vite-plugin-singlefile` 打成单文件 HTML，或给外链补裸 origin `resourceDomains` |
| 有入参展示，但没有渲染数据 | 返回超过 `1 MiB` 上限，或回调注册晚于 `connect()` | 检查 `CallToolResult` 体积；核对 `ontoolresult` 注册顺序 | 先注册所有 `on*` 回调再 `await app.connect()`；大数据改由 `["app"]` 工具异步拉取 |
| 前端 `tools/call` 失败或按钮无反应 | 缺 `"app"` 权限、跨服调用、超 4 并发或处于 `global` 页 | 检查 `visibility`、是否同 Server、在途并发数及 `app.getHostCapabilities()` | 补齐 `"app"` 可见性，限制并发 ≤ 4，`global` 页隐藏 `message`/`updateModelContext` 按钮 |
| 切换深浅主题后颜色错乱 | 只在首次挂载应用了主题变量，未监听变化 | 检查是否绑定 `onhostcontextchanged` 与 CSS 变量 fallback | 在 `onhostcontextchanged` 里重跑 `applyHostStyleVariables`（React 用 `useHostStyles`） |

关于怎么把 MCP Server、Rules、Skills 和 Hooks 一起打成一个标准的 `plugin.json` 团队插件包，以及多仓库 Marketplace 和配置继承机制，下一篇接着展开。

---

## 系列导航

- 目录：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[Hooks：用 `hooks.json` 做生命周期拦截与参数改写](/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)
- 下一篇：[Plugins 与团队共享：`plugin.json`、Marketplace 与配置继承](/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/)
