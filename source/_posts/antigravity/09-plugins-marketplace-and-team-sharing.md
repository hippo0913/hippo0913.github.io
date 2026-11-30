---
title: Plugins 与团队共享：plugin.json、Marketplace 与配置继承
date: 2026-11-28 19:00:00
updated: 2026-11-28 19:00:00
tags:
  - Antigravity
  - Gemini
  - Skills 与 Plugins
categories:
  - Antigravity 实战
series: antigravity
series_index: 9
description: 拆解 Google Antigravity Plugin 打包规范（plugin.json 字段与约束）、agy plugin CLI 校验与跨生态导入、skills.json/plugins.json 继承过滤机制，以及团队仓库共享的最佳落地形态。
cover: /img/antigravity/09-plugins-sharing-cover.webp
---

前面四篇我们分别拆了 Rules、Skills、Hooks 和 MCP。自己一个人用的时候，把规则放进 `AGENTS.md`、流程写进 `skills/`、外部工具配进 `mcp_config.json`，各自管各自的，很顺手。

但只要你开始维护一套稍复杂的能力——或者想把这套配置发给团队其他人——零散放置的痛点很快就会冒出来：

- 一个业务能力同时依赖 **MCP Server + 驱动它的 Skill + 避坑 Rule + 安全拦截 Hook + 专属 Subagent**，散落在四五个目录里；
- 哪天不想用了，想临时关掉，得分别去改 `mcp_config.json`、挪走 Skill、注释 Rule、删掉 Hook；
- 新人进组想复用，你得发一份“请依次复制到以下 5 个路径”的安装文档，过两周升级还得再来一遍。

Antigravity 给出的解法是 **Plugin**：把相关联的组件打成一个带命名空间的独立包，安装、启用、停用、卸载全部收口成**单一开关**。而当团队只需要在 monorepo 里共享现成的目录、不想每人重新安装时，还可以配合 `.agents/skills.json` 和 `.agents/plugins.json` 做继承与过滤。

<!-- more -->

![Antigravity Plugin 目录打包规范与团队继承共享链路](/img/antigravity/09-plugins-ecosystem-map.webp)

---

## 一、什么时候该打包成 Plugin，拆包边界怎么划

不是所有定制都需要打包成 Plugin。如果只是一条仓库编码规范，直接放 `.agents/rules/`；如果只是一个独立的提交或评审流程，放一个 `.agents/skills/<name>/SKILL.md` 就够了。

当下面两个条件至少命中一个时，就值得升级为 Plugin：

1. **多组件联动**：一个外部服务或复杂流程同时需要 MCP、Skill、Rule、Hook、Subagent 中的两项以上，它们的生命周期必须绑定在一起；
2. **跨仓库或跨成员分发**：你希望团队成员通过一条 `agy plugin install` 或 Marketplace 卡片一键装好，升级时不用手动对齐零碎文件。

### 官方建议的三种内聚边界

打包最忌讳做成“全公司万能大杂烩”——把 Jira、数据库、前端规范和代码审查全塞进一个 `team-all-in-one` 插件里。一旦某人只想关掉 Jira 的 MCP，却不得不把整套包一起禁用，开关就失去了意义。

官方推荐按以下三种边界之一来拆插件，**一个插件只服务一个清晰目标**：

| 拆包维度 | 典型例子 | 通常打包哪些组件 |
| :--- | :--- | :--- |
| 外部服务 / 数据源 | GitHub、Jira、Strava、内部告警平台 | 对应 MCP Server + 驱动它的 Skill + 接口踩坑 Rule |
| 特定文件 / 产物类型 | Protobuf 编辑、电子表格处理、日志排查 | 解析/校验脚本 + Skill + 文件格式 Rule + 拦截 Hook |
| 高频角色 / 固定流程 | 数据分析、发布值班、文档评审 | 跨多个数据源的编排 Skill + 专属 Subagent + 检查 Rule |

{% note warning %}
如果你要把原本写在 `~/.gemini/config/mcp_config.json` 里的 MCP Server 迁进某个插件的 `mcp_config.json`，提前留意一点：**它的生命周期和控制权会完全绑定到该插件上**。之后你在个人 `mcp_config.json` 里不再单独管理它；只要停用插件，这个 MCP Server 的所有工具就会同步下线。
{% endnote %}

---

## 二、标准目录结构与 `plugin.json` 清单规范

插件可以放在工作区 `.agents/plugins/<plugin_name>/`，也可以装在全局 `~/.gemini/config/plugins/<plugin_name>/`。目录下只创建实际用到的子目录即可，不必留空文件夹：

```text
plugins/<plugin_name>/
├── plugin.json               # 必填：插件清单（JSONC 格式，支持注释与尾逗号）
├── README.md                 # 可选：给人看的说明文档，Agent 不会读取
├── mcp_config.json           # 可选：随插件启停的 MCP Server 配置
├── hooks.json                # 可选：必须在插件根目录！原生插件不读 hooks/hooks.json
├── assets/
│   └── logo.svg              # 可选：插件图标，相对路径引用
├── rules/
│   └── AGENTS.md             # 可选：纯 Markdown 无 frontmatter，插件启用即常驻
├── skills/
│   └── <skill_name>/
│       └── SKILL.md          # 可选：插件暴露的技能
└── agents/
    └── <agent_name>.md       # 可选：插件自带的 Subagent 定义
```

有三个目录约定很容易被忽略：

1. **`README.md` 不会进上下文**：它是写给人类读的使用文档或仓库主页，Agent 永远不会把它当规则加载；
2. **`rules/AGENTS.md` 不写 frontmatter**：插件里附带的规则在插件开启期间始终生效，官方建议合并成一个纯 Markdown 的 `rules/AGENTS.md`（或 `GEMINI.md`），而不是拆一堆零散规则文件；
3. **`hooks.json` 必须放插件根目录**：运行时加载器只认 `<plugin_dir>/hooks.json`。只有用 `agy plugin import`（或 `install`）导入纯 Gemini CLI / Claude Code 扩展时，CLI 才会把 `hooks/hooks.json` 自动 stage 到根目录；**原生插件（含 `plugin.json` 的目录）绝不会做这步搬运**。

### `plugin.json` 合法顶层字段详解

`plugin.json` 按 **JSONC** 解析，支持 `//`、`/* */` 注释和尾逗号。下面是一份字段较全的标准示例：

```jsonc
{
  "name": "release-guard",
  "displayName": "Release Guard",
  "description": "发布前变更检查、工单状态核验与回滚脚本生成，适合后端与 SRE 团队。",
  "version": "1.2.0",
  "logo": "assets/logo.svg",
  "suggestedPrompts": [
    "检查当前分支相对 main 的数据库变更和破坏性接口改动",
    "核对本次发布清单里所有关联 Jira 工单的测试通过状态",
    "为当前发布版本生成一键回滚步骤与验证命令"
  ],
  "author": {
    "name": "Platform Team",
    "url": "https://internal.example.com/platform"
  },
  "homepage": "https://internal.example.com/docs/release-guard",
  "repository": {
    "type": "git",
    "url": "https://github.com/example-org/release-guard"
  },
  "disabled": false
}
```

官方允许的全部 10 个顶层字段和约束如下：

| 字段 | 类型 | 核心约束与生效逻辑 |
| :--- | :--- | :--- |
| `name` | `string` | 小写 kebab-case，省略时回退为目录名。它是**全局唯一主键**：两个插件撞 `name` 时，先发现者生效，后者**静默丢弃**。注意它**不是**安装目录标识 `dir` |
| `displayName` | `string` | 界面标题、卡片和斜杠菜单里展示的人类可读名称 |
| `description` | `string` | 1~2 句话说明用途与受众，**Marketplace 搜索直接匹配该字段** |
| `version` | `string` | 语义化版本号（如 `"1.0.0"`）。本地可省略，但**缺该字段会被 Marketplace 拒绝上架** |
| `logo` | `string` | 相对插件根目录的路径，仅限 `.png`/`.svg`/`.jpg`/`.jpeg`/`.webp`。写 URL 或绝对路径会**静默忽略**。建议 ≥128×128、透明底高对比方图，图内预留约 10% 留白边距（卡片框不额外加 padding，非正方形会居中裁剪） |
| `suggestedPrompts` | `string[]` | 卡片和详情页的起始提示词，**最多生效 3 条**（推荐正好写 3 条适配布局）；空串自动跳过，第 4 条起静默忽略 |
| `author` | `string` / `object` | 作者或团队名字符串，或 `{"name": "...", "url": "https://..."}` |
| `homepage` | `string` | 外部文档或主页，需为 `https://` URL |
| `repository` | `string` / `object` | 源码仓库 `https://` URL，或 `{"type": "git", "url": "https://..."}` |
| `disabled` | `boolean` | 设为 `true` 时插件“默认关闭出货”。但用户本地 `config.json` 里的选择**永远优先于它**，重装或升级插件不会冲掉用户开关状态 |

{% note danger %}
**严禁自造顶层字段**：上面 10 个以外的任何顶层字段（比如你随手写了个 `"tags"` 或把 `"suggestedPrompts"` 拼成了 `"prompts"`）都会被加载器**静默丢弃**——既不生效，运行期也不报错。发版前一定要用 `agy plugin validate --strict` 把拼写和缺项全部扫出来。
{% endnote %}

---

## 三、`agy plugin` 全套命令行与本机实测

`agy` 内置了一整套插件管理子命令（以下基于本机 `agy v1.5.19` 实测）：

| 子命令 | 用法示例 | 作用说明 |
| :--- | :--- | :--- |
| `list` | `agy plugin list [--json]` | 查看已安装插件、启用状态、版本号与包含组件统计 |
| `install` | `agy plugin install <target>` | 支持本地目录、`.zip`、GitHub 仓库/子目录 URL，以及 `plugin[@marketplace]` |
| `uninstall` | `agy plugin uninstall <name>` | 卸载用户或 Marketplace 插件（内置插件不可卸载） |
| `enable` / `disable` | `agy plugin disable abc` | 热切换插件启停状态，由系统原子写入 `config.json` |
| `import` | `agy plugin import [source]` | 从 Gemini CLI（`gemini-extension.json`）或 Claude Code（`.claude-plugin/plugin.json`）导入，自动 stage `hooks/hooks.json` |
| `validate` | `agy plugin validate [target] [--strict] [--json]` | 按加载器真实逻辑做静态检查，支持目录、`.zip`、GitHub URL 或整个 `marketplace.json` |
| `link` | `agy plugin link <mp> <target>` | 生成指向指定 Marketplace 的插件链接 |

### 本机真实执行输出

我本机全局目录 `~/.gemini/config/plugins/` 下装了一个名为 `abc` 的插件。分别跑 `list`、`validate` 和 `validate --strict`，输出如下：

```text
$ agy plugin list
Installed plugins:
- abc (enabled, 1.0.4)
    Components: 4 skills

$ agy plugin validate ~/.gemini/config/plugins/abc
Validating abc (/home/user/.gemini/config/plugins/abc/plugin.json)

  ⚠ plugin.json: no version: the plugin marketplace in Antigravity doesn't list a plugin without one. Add a "version", such as "1.0.0"
  · plugin.json: no logo: the plugin shows a generic icon. Add "logo": "assets/logo.svg" (a .png, .svg, .jpg, .jpeg or .webp file inside the plugin)

  skills 4 · agents 0 · rules 0 · hooks 0 · mcpServers 0 · sidecars 0

✔ Validation passed with 1 warning

$ agy plugin validate ~/.gemini/config/plugins/abc --strict
Validating abc (/home/user/.gemini/config/plugins/abc/plugin.json)

  ⚠ plugin.json: no version: the plugin marketplace in Antigravity doesn't list a plugin without one. Add a "version", such as "1.0.0"
  · plugin.json: no logo: the plugin shows a generic icon. Add "logo": "assets/logo.svg" (a .png, .svg, .jpg, .jpeg or .webp file inside the plugin)

  skills 4 · agents 0 · rules 0 · hooks 0 · mcpServers 0 · sidecars 0

Error: validation failed in strict mode: 1 warning
```

![本机 agy plugin list 与 validate 静态检查实测输出](/img/antigravity/09-plugin-validate-demo.webp)

这里藏着一个很真实的细节：为什么 `agy plugin list` 里明明显示了 `1.0.4`，`validate` 却报 `plugin.json: no version`？

我去翻了 `~/.gemini/config/plugins/abc/` 目录，发现里面同时存在两个清单文件：`gemini-extension.json` 里写了 `"version": "1.0.4"`，而原生 `plugin.json` 里只有一行 `{"name": "abc"}`。`list` 兼容读到了版本号，但 `validate` 严格按 Antigravity 原生插件加载与上架规范检查 `plugin.json`，一眼就抓出了缺 `version` 的隐患。

`validate` 的输出分三个级别：

- **Error**：加载器会直接跳过该文件或整个插件，进程返回非零退出码；
- **Warning（`⚠`）**：字段被忽略、回退默认值，或 Marketplace 无法构建/上架；加上 `--strict` 后同样返回非零，适合直接放进 CI / pre-push 门禁；
- **Note（`·`）**：例如缺 `logo` 会回退通用图标，仅作提示。

另外 `validate` 还支持直接传远程 `.zip`、GitHub 子目录 URL（`https://github.com/<owner>/<repo>/tree/<branch>/<path>`）甚至 `marketplace.json` 一次性批量校验目录里的全部插件；拉取到临时目录只做静态读取，**不会安装也不会执行任何代码**。

### 状态存储与界面操作：为什么别手改 `config.json`

插件的启停状态记录在 `~/.gemini/config/config.json` 的 `plugins` 映射里，key 用的是**插件安装目录名（`dir`）**，而不是 `plugin.json` 里的 `name`：

```json
{
  "plugins": {
    "abc": { "enabled": false }
  }
}
```

日常开关插件，**千万不要直接拿编辑器手改 `~/.gemini/config/config.json` 文件**，原因有两条：

1. 该文件以 `0600` 权限原子写入，里面同时存放 `userSettings` 和你的工具权限授权，手改容易和正在运行的 Language Server 并发写冲突，把其他状态覆盖掉；
2. 绕过客户端直接改文件会错过热重载。正确做法是用 `agy plugin enable/disable <name>`，或者在界面里点开 `customization://<dir>` 详情页直接拨开关（立刻热生效，无需重启）。

还要注意两个边界：

- **内置插件不能卸载**：位于客户端 `/builtin/plugins/` 目录下的内置插件随版本分发，无法 `uninstall`，不想用时只能在面板或 CLI 里禁用；
- **UI 链接只认 `customization://<dir>` 协议**：不要写成 `plugin://` 或 `plugins://`（客户端不识别，会渲染成死文本），而且 `<dir>` 必须是安装目录名——老版本从 Marketplace 安装的插件目录名甚至可能是一串数字 catalog ID（如 `-1870732469773246571`），用 `name` 去拼必然点不开。

---

## 四、团队仓库共享：`skills.json` 与 `plugins.json` 继承过滤

不是所有团队共享都必须走“打包发版 → 全员 `agy plugin install`”。如果你的团队本来就在一个大 monorepo 里协作，或者公司内网有统一的只读共享目录，把技能和插件直接放进 Git 仓库并用配置文件声明，新人 `git clone` 就能零步骤自动生效。

Antigravity 为这类场景提供了两份同构的 JSON 配置文件，放在项目的 `.agents/` 目录（或全局 `~/.gemini/config/`）下：

- `.agents/skills.json`：显式挂载和继承外部目录里的 Skills；
- `.agents/plugins.json`：显式挂载和继承外部目录里的 Plugins。

### 向上遍历与路径解析规则

和 `AGENTS.md` 一样，在仓库里启动会话时，系统会从**当前工作目录（CWD）一路向上遍历到 Git 根目录**，沿途每一级 `.agents/skills.json` 和 `.agents/plugins.json` 都会生效。所以只要把清单提交在仓库根的 `.agents/` 下，不管成员在哪个子服务目录启动 `agy`，共享配置都会自动命中。

清单里每条 `path` 按以下三条规则解析：

| `path` 写法 | 解析基准 | 示例 |
| :--- | :--- | :--- |
| `/` 开头 | 本地文件系统绝对路径 | `"/opt/company-agents/base-plugins.json"` |
| `~/` 开头 | 当前用户家目录 | `"~/team-shared/skills"` |
| 相对路径 | 优先相对所在 `.agents/` 的父目录，不存在时回退至仓库根 | `"tools/agents/plugins"` |

### Schema：`inherits` 继承 + `entries` 一级扫描

`skills.json` 和 `plugins.json` 共用完全相同的 Schema，只有两个顶层数组：

- `inherits`：继承其他 `skills.json` / `plugins.json` 文件，按声明顺序合并；
- `entries`：直接声明要扫描的目录，**每个目录严格只扫描一级子目录**（不会递归深扫）。

两个数组里的每个对象都支持相同的 3 个字段：`path`（必填）、`include_only`（可选，白名单模式数组）和 `exclude`（可选，按目录名匹配的正则排除数组）。

### 一个多人团队 VCS 共享范式

假设你们公司有一个公共仓库维护基础技能和插件，当前业务 monorepo 在 `tools/agents/` 下放了项目专属定制，同时把还没验证完的目录命名成 `experimental-*`。在仓库根目录提交两份文件即可：

`.agents/plugins.json`：

```json
{
  "inherits": [
    {
      "path": "~/company-ai-kit/plugins.json",
      "exclude": ["legacy-deploy"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/plugins",
      "exclude": ["experimental-.*"]
    }
  ]
}
```

`.agents/skills.json`：

```json
{
  "inherits": [
    {
      "path": "~/company-ai-kit/skills.json",
      "include_only": ["code-review", "sql-audit", "incident-triage"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/skills",
      "exclude": ["draft-.*"]
    }
  ]
}
```

把 `tools/agents/` 和 `.agents/*.json` 一并提交进 Git 后，整个团队的落地路径可以用下面这张决策树来选：

{% mermaid %}
flowchart TD
    S["团队需要共享 Agent 定制"] --> Q1{"是否已有现成的 Claude Code<br/>或 Gemini CLI 扩展？"}
    Q1 -- "是" --> IMP["执行 agy plugin import<br/>自动迁移清单并 stage hooks/hooks.json"]
    Q1 -- "否" --> Q2{"是否绑定了 MCP / Hook /<br/>多组件需要统一开关？"}
    Q2 -- "否：纯规则与技能" --> VCS["放进仓库 tools/agents/ 与 .agents/rules/<br/>用 .agents/skills.json 继承与过滤"]
    VCS --> VCS_END["提交进 Git：新人 clone 即自动生效"]
    Q2 -- "是：多组件闭环能力" --> PKG["按单一边界整理目录<br/>编写 plugin.json（必填 name/version/description）"]
    PKG --> VAL["运行 agy plugin validate --strict<br/>清零全部 Error 与 Warning"]
    VAL --> Q3{"分发范围？"}
    Q3 -- "单仓库团队共用" --> MP1["放入仓库并用 .agents/plugins.json 挂载"]
    Q3 -- "跨仓库 / 公开分发" --> MP2["发布 Git 仓库或 Marketplace<br/>成员用 agy plugin install 一键安装"]
{% endmermaid %}

---

## 五、打包与共享时最容易踩的 5 个坑

1. **把原生插件的 `hooks.json` 放进了 `hooks/hooks.json`**
   很多人从 Claude Code 插件迁移过来，习惯建一个 `hooks/` 子目录。只有执行 `agy plugin import`（或 `install`）导入纯 Claude/Gemini 扩展时，CLI 才会帮你把 `hooks/hooks.json` 搬到根目录；**只要目录里存在 `plugin.json`（或通过 `plugins.json` 直接挂载），运行时加载器就只认根目录的 `hooks.json` 文件**，写在子目录里的 Hook 会一声不吭地全部失效。

2. **把 `plugin.json` 的 `name` 和安装目录名 `dir` 混为一谈，或撞了全局 `name`**
   `name` 占的是全局唯一命名空间——两个不同目录的插件声明了相同的 `name`，后加载的那个会**静默被吞**。而 `config.json` 开关记录和界面链接 `customization://<dir>` 认的都是安装目录名 `dir`。如果手建的目录叫 `team-kit-v2`，但 `plugin.json` 里写 `"name": "team-kit"`，拿 `team-kit` 去拼链接或查开关就会对不上。最省心的做法是让目录名与 `name` 保持严格一致。

3. **把用户级 MCP 命名规则和插件级命名空间混为一谈，或起名太泛缺乏辨识度**
   虽然 Antigravity 会自动为插件内的 MCP Server 加上 `<plugin>_<server>` 前缀（例如 `local-k3s-mcp_db`）来避免与其他插件冲突，但**用户级 `~/.gemini/config/mcp_config.json` 仍是扁平全局命名空间**，直接起 `db`、`api` 容易覆盖本地已有服务；同时在插件里即便自动加了前缀，如果多个环境共用相近插件名，清晰的语义命名（如 `readonly-db`、`release-jira`）也能显著降低模型选错工具的概率。

4. **跳过 `agy plugin validate --strict` 直接发团队或提 Marketplace**
   加载器对 `plugin.json` 的容错策略非常“安静”：未知顶层字段静默丢弃、非法 `logo` URL 静默不显示、超过 3 条的 `suggestedPrompts` 静默截断、缺 `version` 导致上架被拒。这些肉眼扫 JSON 极容易漏掉，把 `agy plugin validate . --strict` 写进仓库 CI 是最便宜的保险。

5. **误解 `skills.json` / `plugins.json` 的扫描深度和 `exclude` 边界**
   踩坑点有两个：一是以为 `entries` 会递归扫描深层目录——实际**只扫一级子目录**，如果把技能按领域又套了一层 `tools/agents/skills/backend/sql-audit/SKILL.md`，只写父目录 `tools/agents/skills` 是扫不到的，必须按分组分别列进 `entries`；二是以为在仓库 `skills.json` 顶层写 `exclude` 就能禁用掉同事自己装在 `~/.gemini/config/` 里的全局技能——官方文档明确说明，**顶层 `exclude` 只作用于显式配置的清单路径，永远不会过滤用户自身环境继承过来的定制**。

---

## 系列导航

- 目录：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[MCP 与 MCP Apps：外部工具接入与 `ui://` 内嵌界面](/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)
- 下一篇：[多 Agent 编排：Subagents、`/swarm` 与 Python Workflows](/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)
