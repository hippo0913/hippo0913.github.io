---
title: 权限引擎、OS 终端沙盒与企业策略治理
date: 2026-11-28 19:50:00
updated: 2026-11-28 19:50:00
tags:
  - Antigravity
  - Gemini
  - 工程化实战
categories:
  - Antigravity 实战
series: antigravity
series_index: 14
description: 拆解 Google Antigravity 的 Deny > Ask > Allow 权限规则树、四大执行预设、Linux/macOS/Windows 操作系统级终端沙盒实测避坑，以及 Gemini Enterprise 与 MDM admin_settings.json 企业治理方案。
cover: /img/antigravity/14-permissions-sandbox-cover.webp
---

前面在 [第 05 篇](/2026/11/28/antigravity/05-rules-agents-md-and-budget/) 聊过 `AGENTS.md` 和 `.agents/rules/`，在 [第 07 篇](/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/) 聊过用 `PreToolUse` Hook 挂脚本做自定义拦截。写完这两篇之后，有朋友私信问我一个很实在的问题：既然 Rules 里写了“严禁删除文件、严禁读取密钥”，再加一层 Hook 脚本，是不是就已经够安全了？

我的实战结论很直接：不够，而且千万别把安全押在 Prompt 上。

Rules 本质上是给模型看的软约束，上下文拉长、多步推理跑偏或者遇到外部网页里的提示词注入时，模型照样可能忽略它；Hooks 确实是硬拦截，但它依赖你自己把正则和判断逻辑写全，也管不住一条合法构建命令在后台悄悄读你家目录里的凭据、或者顺手往外网发包。

真正能在最后关头防误删、防泄密、防越权外联的，是 Google Antigravity 内建的三层硬隔离：权限引擎、OS 级终端沙盒、企业策略上限。这篇就把这三层防线的规则树、我本机 Linux 跑出来的 4 个真实沙盒坑，以及企业 MDM 下发 `admin_settings.json` 的治理方案一次讲透。

<!-- more -->

## 一、三层防线怎么配合

先把各层干什么活理清楚，免得把不该 Rules 管的事硬塞进 `AGENTS.md`，或者遇到沙盒拦了一脚就顺手把整套保护关掉：

| 防线层级 | 机制类型 | 管什么问题 | 绕过难度 |
| :--- | :--- | :--- | :--- |
| Rules 与 Prompt | 软约束（上下文提示） | 代码风格、目录约定、协作流程 | 模型跑偏或上下文截断即失效 |
| PreToolUse Hooks | 确定性脚本拦截 | 业务定制校验、脏提交检查、敏感词过滤 | 取决于脚本覆盖面，无法限制子进程外联 |
| 权限引擎 + OS 沙盒 + 企业基线 | 运行时 + 内核级硬隔离 | 资源目标授权、文件系统/网络隔离、组织级上限 | 权限铁律与 OS 隔离兜底，本地配置无法突破企业上限 |

日常使用里，这几层不是互相替代，而是串联生效。下面这张流程图是一次工具调用从发出到落地执行的完整裁决链：

{% mermaid %}
flowchart TD
    A["Agent 发起工具调用"] --> B{"企业 admin_settings.json 基线检查"}
    B -->|"超出企业上限"| X1["直接拒绝（本地不可覆盖）"]
    B -->|"符合企业基线"| C{"PreToolUse Hook 检查"}
    C -->|"Hook 返回 deny"| X2["按脚本规则直接阻断"]
    C -->|"Hook 放行 / force_ask / overwrite 改写参数"| D{"权限规则引擎（Deny > Ask > Allow）"}
    D -->|"命中任意层级 Deny"| X3["立刻硬拒（高于 Ask/Allow）"]
    D -->|"需人工审批或 Hook 触发 force_ask"| F{"用户确认授权?"}
    F -->|"拒绝"| X4["取消本次执行"]
    F -->|"批准 / 命中 Always Allow"| G["进入 OS 终端沙盒执行"]
    D -->|"命中 Allow 或沙盒内自动放行"| G
    G -->|"沙盒内成功"| OK["返回执行结果"]
    G -->|"受限于断网或工作区外路径"| H["先找纯沙盒写法；确需宿主机资源则拆链单独审批"]
{% endmermaid %}

## 二、统一权限引擎：规则树与 4 大执行预设

Antigravity 并不是只管终端命令，它把 Agent 能碰到的所有能力统一映射成了 6 类受控资源目标：

- `command(<prefix>)`：终端命令及其子命令前缀，例如 `command(git status)`、`command(rm -rf)`
- `read_file(<path>)`：文件读取路径
- `write_file(<path>)`：文件创建、修改或写入路径
- `mcp(<server>/<tool>)`：MCP 服务及其具体工具，例如 `mcp(jira-internal/jira_get_issue)`
- `read_url(<domain>)`：只读抓取指定域名内容
- `execute_url(<domain>)`：在目标域名执行交互或写操作（如浏览器自动化操作）

### 判定铁律：Deny > Ask > Allow

整套权限引擎只有一条必须刻在脑子里的优先级铁律：Deny 永远大于 Ask，Ask 永远大于 Allow。

只要你在全局设置、项目设置或者企业基线里的任意一层配了某条 Deny（或加入 Command Denylist），哪怕另一个地方配了 Allow，甚至你切到了更宽松的自动执行档位，命中 Deny 时系统都会立刻硬拒。

除此之外，系统默认保护 `~/.ssh`、`.env` 这类敏感路径。在 Antigravity 2.0 桌面端的 Settings 里，非工作区文件访问（Non-Workspace File Access）与外网访问（Internet Access Policy）还可以独立设成 `allow`、`ask` 或 `deny`，也能单独配置 Command Allowlist / Denylist 和 Browser Allowlist，并且支持在 Project-Level Settings 里按项目做细粒度覆盖。

### 四大官方执行预设对比

在设置里选执行策略时，界面和底层配置对应 4 个档位。我按风险和适用场景整理成对照表：

| 界面预设 | 对应策略值 / CLI 参数 | 默认行为 | 适用场景 |
| :--- | :--- | :--- | :--- |
| Default | `proceed-in-sandbox` | 沙盒内安全操作自动放行；一旦出沙盒（联网、工作区外写入、高危命令）立即弹窗审批 | 日常本地开发最推荐 |
| Auto | `auto` | 允许在沙盒外自动评估安全、可逆的命令并放行，高风险操作依然拦截 | 信任度较高、需要频繁跨工具联调的本地仓库 |
| Request Review | `request-review` / `strict` | 关闭沙盒自动放行或逐条要求人工确认，每步可审计 | 高敏生产仓库、核心配置或合规审计项目 |
| Turbo | `always-proceed` / `--dangerously-skip-permissions` | 跳过人工审批直接执行 | 仅限一次性隔离容器或 CI 跑批，严禁宿主机常开 |

{% note warning %}
千万别把 Turbo 模式或 `--dangerously-skip-permissions` 当成日常提效开关。一旦开启，模型在宿主机上的误删、误改家目录文件或外部提示词注入触发的命令都会直接落地。正常开发用 Default（`proceed-in-sandbox`）就已经很顺手，沙盒内读代码、跑单测、做构建全程免打扰，只在真正越界时才弹一次确认。
{% endnote %}

### 为什么 Always Allow 有时记不住

用过一阵子 Antigravity 的人，多半都遇到过这个困惑：明明上次点过“Always Allow”，怎么这次换个命令又重新弹窗问我？

原因在于授权泛化的匹配机制。当你批准一条命令并选 Always Allow 时，系统会按「二进制名 + 子命令前缀」做泛化记忆。比如你批准了 `git status`，后续的 `git status -sb` 或 `git status source/` 都会自动放行；批准了 `blaze build`，后续同前缀构建命令也不用再点。

但为了防止有人借壳注入，只要命令行里混进了以下 5 类 shell 语法，前缀匹配就会被立刻禁用，强制退回到整串精确匹配：

1. 命令替换：例如 `$(date +%F)` 或反引号写法
2. 变量展开：例如 `$HOME`、`${BRANCH}`
3. 包装器或求值命令：`env`、`sudo`、`timeout`、`xargs`、`eval`
4. 后台符 `&`（需要异步运行应交给工具自身的后台任务机制，不要手写 `&`）
5. 花括号展开 `{a,b}` 以及多余的引号或转义

这直接解释了为什么我写项目 `AGENTS.md` 或自定义 Skill 时，总会要求命令保持直白字面量：直接调用目标二进制、直接写明路径和参数，少用 `xargs` 套娃和 `$(...)` 嵌套。既安全，也省得每隔两分钟点一次审批弹窗。

![Antigravity 权限引擎规则树、OS 终端沙盒与企业治理优先级](/img/antigravity/14-permissions-sandbox-map.webp)

## 三、OS 级终端沙盒：跨平台原理与本机 Linux 实测踩坑

权限引擎决定“准不准跑”，OS 级终端沙盒决定“跑起来以后进程能碰到什么”。哪怕一条构建脚本或第三方 npm 包在执行期间偷偷干私活，操作系统内核也会把它死死摁在边界里面。

### 三平台底层隔离原语对比

| 操作系统 | 底层隔离原语 | 默认隔离边界与特征 |
| :--- | :--- | :--- |
| Linux | 内核 Namespaces（挂载 / 网络 / 进程隔离） | 当前工作区、artifact/scratch 目录与 `/tmp` 可读写，系统二进制可读，默认阻断出站网络 |
| macOS | `sandbox-exec`（Seatbelt 策略轮廓） | 通过 Seatbelt Profile 严格约束文件系统路径访问与网络连接 |
| Windows | 进程安全隔离环境与受限令牌 | 通过受限令牌与隔离环境限制子进程文件系统写入和越权操作 |

不管在哪套系统上，默认沙盒边界的思路都是一致的：放行当前工作区、artifact/scratch 目录、标准系统二进制和 `/tmp`；默认阻断一切出站网络，同时拦截工作区之外的文件读写。

在命令行下，还有两个很实用的开关可以配合调试：

```bash
# 启动 CLI 时显式强制开启终端沙盒
agy --sandbox

# 仅对当前会话临时覆写配置，不修改也不污染本机 settings.json
agy --settings ./strict-sandbox-settings.json
```

### 本机 Linux 实测的 4 个高频沙盒坑

写这套 Antigravity 系列博客期间，我全程在 Linux 沙盒里跑构建、渲染配图、提交文章，实打实撞上了 4 类最常见的阻断。把它们的报错和正确解法摊开看，你会发现一半以上根本不用关沙盒。

#### 坑 1：git 提交报只读文件系统，git push 报无法解析域名

在沙盒内执行 `git add` 或 `git commit` 时，常会遇到：

```text
fatal: Unable to create '.git/index.lock': 只读文件系统
```

执行 `git push` 时则会直接断网报错：

```text
ssh: Could not resolve hostname github.com: Temporary failure in name resolution
```

这不是 Git 坏了，而是沙盒按挂载策略锁住了 `.git` 写锁并断掉了出站网络。正确做法不是把整套工作流移出沙盒，而是把代码编辑、校验、静态生成全部留在沙盒里做完，只在最后提交和推送的那一刻单独放行 Git 命令。

#### 坑 2：yarn build 读 ~/.yarnrc 报 EACCES，其实根本不用出沙盒

博客仓库里跑 `yarn build` 时，终端立刻抛错：

```text
error An unexpected error occurred: "EACCES: permission denied, open '/home/user/.yarnrc'".
```

因为 `yarn` 启动时会去翻工作区外的家目录配置 `~/.yarnrc`。很多人看到这里第一反应就是给整条命令绕过沙盒，其实完全没必要——这个命令底层只是调 Hexo 打包，直接跑本地二进制就行：

```bash
./node_modules/.bin/hexo generate
```

不碰家目录，不连外网，纯沙盒内毫秒级跑通。

#### 坑 3：Puppeteer 渲染 2x PNG 报 crashpad 缺 --database

给文章做暗色配图时，我用 Puppeteer 调无头 Chromium 渲染 2x PNG，结果在沙盒里直接崩了：

```text
chrome_crashpad_handler: --database is required
```

原因还是老毛病：Chromium 的 crashpad 和配置默认要往家目录 `~/.config` 下写数据，被沙盒拦了。解法同样不用绕过沙盒，只要把可写配置目录指到沙盒放行的 `/tmp`，再指定好缓存路径：

```bash
PUPPETEER_CACHE_DIR=/home/user/.cache/puppeteer \
XDG_CONFIG_HOME=/tmp/pptr-home \
node render.js
```

改完环境变量，整套无头浏览器渲染稳稳留在沙盒里跑完，宿主机家目录一根毛都没动。

#### 坑 4：gh CLI 与 agy 子命令读取宿主机凭据失败

还有两类命令确实逃不开宿主机状态：

- 跑 `gh run list` 或 `gh pr view` 时，沙盒读不到 `~/.config/gh/hosts.yml`，直接提示要求 `gh auth login`
- 跑 `agy models` 或 `agy agent` 时，CLI 试图更新 `~/.gemini/antigravity-cli/installation_id`，触发 `read-only file system`

遇到这种确实需要宿主机凭据或网络访问的命令，一定要守住**拆链最小化提权原则**：

```bash
# 错误示范：用 && 串成一条整链绕过沙盒，构建脚本也顺手脱笼了
yarn build && git add . && git commit -m "post" && git push origin main

# 正确做法：构建与渲染全留在沙盒，只把单条必要命令单独提权
./node_modules/.bin/hexo generate        # 沙盒内执行
git push origin main                     # 仅此单条申请审批放行
gh run list --limit 3                    # 仅此单条申请审批放行
```

不要嫌多拆一步麻烦。把“准备 + 构建 + 推送”绑在一条命令里放行，等于把未知的第三方构建脚本连同 `postinstall` 逻辑一起放出了笼子；拆开之后，95% 的动作都在沙盒里自动完成，只有最后那一条简单字面量命令需要你点一下确认。

#### 坑 5：`permissions.deny` 里给 `read_file(...)` 写 `/**` 通配符导致沙盒整条起不来

如果你同时开了 `enableTerminalSandbox: true`，又习惯性沿用 Claude Code 或 glob 写法在 `~/.gemini/antigravity-cli/settings.json` 里屏蔽敏感目录：

```json
{
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh/**)"
    ]
  }
}
```

沙盒初始化在把 `deny` 路径转换成内核挂载/访问策略时不支持通配符，会直接甩出 `sandbox configuration error: deny ...: globs not supported.`，导致**所有沙盒命令全部启动失败**。正确写法是直接填精确目录路径，去掉尾部 `/**`：

```json
{
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh)"
    ]
  }
}
```

这条坑在 [第 2 篇日常工作流](/2026/11/28/antigravity/02-agy-cli-daily-workflow/) 和 [工程化实战 #1](/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/) 里也重点标过，新配沙盒时建议第一时间自查。

![本机 Linux 沙盒阻断实测案例与最小化提权拆分对照](/img/antigravity/14-sandbox-policy-demo.webp)

## 四、企业级治理：Gemini Enterprise 与 MDM 推送 admin_settings.json

个人开发者管好自己的 Default 预设和沙盒就够了，但放到几十人甚至上千人的研发团队里，靠口头约定“大家记得开沙盒、别乱装插件”根本防不住失误。

针对企业合规场景，管理员可以通过 Gemini Enterprise Admin Console 或现成的 MDM 工具（如 Jamf、Intune、Fleet 等），直接往员工电脑推送一份 root-owned 的系统级配置文件 `admin_settings.json`。

### 三平台系统级部署路径

| 操作系统 | `admin_settings.json` 系统路径 | 权限要求 |
| :--- | :--- | :--- |
| macOS | `/Library/Application Support/Antigravity/admin_settings.json` | root 所有，普通员工只读 |
| Linux | `/etc/antigravity/admin_settings.json` | root 所有，普通员工只读 |
| Windows | `%ProgramData%\Antigravity\admin_settings.json` | 管理员权限写入，普通用户只读 |

### 三级策略优先级链

文件落盘之后，整个 Antigravity 运行时会严格按下面这条优先级链合并配置：

1. `admin_settings.json`（root-owned 企业基线，最高优先级）
2. Project-Level Settings（项目级配置覆盖）
3. User Global Settings（用户全局配置，如桌面端全局设置或 `~/.gemini/antigravity-cli/settings.json`）

这意味着，只要管理员在 `admin_settings.json` 里定死了红线，员工哪怕去改自己的本地配置、在图形界面里点开关，或者在命令行传覆写参数，都无法突破企业基线的上限。

### 企业可强制锁定的 5 类核心治理项

按合规审计最常提的要求，企业侧通常会用这套机制把 5 个口子收紧：

1. 锁定权限与执行模式上限：设定允许开启的最高自动执行档位，直接封死 Turbo 模式和 `--dangerously-skip-permissions`，避免有人为了省事把生产环境开发机裸奔。
2. 强制开启 Terminal Sandbox 并锁死工作区外读写策略：禁止员工关闭沙盒，并将 Non-Workspace File Access 锁定为 `deny` 或 `ask`，防止 Agent 跨仓库扫文件或碰本机密钥。
3. 禁用 Remote Control 远程控制隧道：对于金融、政企或涉密研发内网，彻底关掉远程控制接入，满足数据不出内网的硬合规要求。
4. 限定允许使用的模型清单与企业私有 API 网关：只允许调用经过安全评估的指定 Gemini 模型版本，并强制流量走企业统一网关做审计与脱敏。
5. 管控 Marketplace 与第三方插件白名单：收口插件和 MCP 安装来源，禁止私自接入未经安全审计的外部 Plugin 或第三方 MCP 服务，堵住供应链投毒入口。

{% note info %}
如果你所在的团队还没上全套 Gemini Enterprise，也可以先用“仓库级规则 + 团队基线配置 + CI 检查”做过渡：把高危命令写进团队共享 Denylist，把敏感目录访问锁死，等终端数量上来后再切 MDM 统一推送 `admin_settings.json`。
{% endnote %}

## 五、权限与沙盒最容易踩的 5 个坑

最后把日常落地时最容易犯的 5 个错误列出来，方便团队自查：

1. 沙盒一报错就全局关沙盒或开 `--dangerously-skip-permissions`。实际上像 `yarn` 读 `~/.yarnrc`、Puppeteer 报 crashpad 缺 `--database` 这类报错，换个直接调用路径或把 `XDG_CONFIG_HOME` 指到 `/tmp` 就能纯沙盒解决，根本不用拆围墙。
2. 把构建命令和 `git push` 用 `&&` 串成一条长命令整条提权。一旦你点了放行，前面整段构建脚本也跟着拿到了宿主机完整权限，完全失去了沙盒的意义。
3. 忘了 `Deny > Ask > Allow`，往 Allowlist 加了规则却纳闷为什么命令还是被拒。排查顺序应该是反过来的：先查企业 `admin_settings.json`、再查项目级和全局的 Deny / Denylist。
4. 喜欢写带 `$(...)`、`$VAR`、`env`、`xargs` 的花哨一行流，结果系统为了防注入禁用前缀匹配，每次都要重新弹窗，最后反过来埋怨 Always Allow 不管用。
5. 团队缺少统一策略收口，新同事拉代码后把带明文凭据的插件或全放开的外网配置提交进仓库。核心仓库务必把默认权限档位、插件白名单和外联策略收紧到项目基线或 `admin_settings.json` 里。

---

## 系列导航

- 目录：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[Antigravity IDE、主流编辑器扩展与浏览器自动化](/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
- 下一篇：[Python SDK 二次开发与 Claude Code 完整迁移对照](/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)
