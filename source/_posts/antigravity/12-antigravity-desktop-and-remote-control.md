---
title: Google Antigravity 2.0 桌面端与 agy Remote Control 远程控制实战
date: 2026-11-28 19:30:00
updated: 2026-12-09 15:40:00
tags:
  - Antigravity
  - Gemini
  - MCP 与工具集成
categories:
  - Antigravity 实战
series: antigravity
series_index: 12
description: Google Antigravity 2.0 桌面端与 agy remote-control 实战：拆解项目级权限覆盖、免 VPN 加密远程接管与 Linux systemd 排错。
cover: /img/antigravity/12-desktop-remote-cover.webp
---

**Antigravity 2.0 桌面端**是与 `agy` CLI 共享 `~/.gemini/config/` 配置的多项目图形工作台，**Remote Control** 则通过 Google 加密出站隧道让你在手机或异地浏览器直接接管并审批本机正在跑的 Agent 会话，全程免配 VPN 和端口映射。

如果你已经习惯在终端敲 `agy` CLI，真正把 Agent 放进日常多仓开发后，很快会撞上两个纯终端不好处理的场景：

- **同时盯着三四个仓库跑长任务**：一边在项目 A 跑单测修复，一边在项目 B 做重构调研，一边还在等项目 C 的定时巡检吐报告。开一堆 tmux 窗格来回切，看 diff 和点审批都很费劲；
- **人临时离开工位，但任务还在本机跑着**：下楼买杯咖啡、通勤坐地铁，或者晚上回家想起公司电脑跑的迁移脚本卡在某一步审批了。难道为了点一下“允许执行”，还要专门连 VPN 再开远程桌面？

这篇对齐官方 Antigravity 2.0 手册与本机 Linux 下 `agy v1.5.19` 的实测记录，把桌面端界面布局、5 项项目级权限覆盖、`agy remote-control start/status/stop` 与 `systemd` D-Bus 报错排错一次讲透（其他安装、`/fork` 与浏览器扩展常见故障见 [Antigravity 安装与排坑 FAQ](/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)）。

<!-- more -->

![Antigravity 2.0 桌面端模块布局、项目级覆盖与 Remote Control 远程链路](/img/antigravity/12-desktop-remote-map.webp)

---

## 一、有了 `agy` CLI，为什么还需要 Antigravity 2.0 桌面端

Antigravity 2.0 是一个独立于 IDE 的桌面 Electron 应用，设计定位并不是“把 CLI 套一层壳”。它把**多项目会话编排、可视化权限审批、定时任务调度、自定义扩展管理、MCP Apps 侧边视图与多模态输入**收进了同一个工作台。

它和 `agy` CLI 并不是二选一，而是同一套配置底座上的两种前端形态：

- **共享全部定制配置**：两者共同读取 `~/.gemini/config/` 下的 `AGENTS.md`、Rules、Skills、Plugins、MCP Server 与 Sidecars，你在 CLI 里配好的规则和工具，打开桌面端直接生效；
- **产物与会话轨迹目录独立**：两者落盘路径前缀不同——`agy` CLI 的运行态目录在 `~/.gemini/antigravity-cli/`，而桌面端使用 `~/.gemini/antigravity/`，互不踩踏。

实际用下来，把任务按下面这张表分流最顺手：

| 使用场景 | 优先选 `agy` CLI | 优先选 Antigravity 2.0 桌面端 | 关键原因 |
| :--- | :--- | :--- | :--- |
| 单仓库高频编码、快问快改 | 推荐 | 可用 | 终端零切换，顺手接 `git` / `pytest` / 管道脚本 |
| 无头 Linux 服务器 / SSH 远端开发 | 必须 | 不适用 | 服务器没有图形界面，靠 CLI 和守护进程常驻 |
| 多项目并行会话与集中审批 | 偏吃力 | 推荐 | 左侧 Projects 列表一键切换，通知提醒不怕漏审批 |
| 截图贴图、审阅 UI / MCP Apps 视图 | 不便 | 推荐 | 支持直接拖放或粘贴图片/文件，右侧辅助面板实时渲染 |
| 管理 Cron 定时任务与权限策略 | 改 JSON | 推荐 | Scheduled Tasks、Skills 面板与项目级覆盖全可视化 |

我自己目前的习惯很固定：在当前仓库写代码、跑小改动、写 Shell 管道一律留在终端敲 `agy`；只要涉及跨仓库并行推进、需要丢一堆报错截图/设计稿，或者要配长期跑的定时巡检和 Remote Control，就直接开桌面端。

---

## 二、Antigravity 2.0 界面拆解：左侧导航 + 对话画布 + 辅助面板

桌面端界面整体很克制，没有塞满类似传统 IDE 的几十个工具栏按钮，核心就是三块区域：左侧导航栏、中间对话画布、右侧辅助面板。

### 1. 左侧边栏（Left-hand Sidebar）5 大模块

左侧边栏负责全局入口和资产管理，固定分成 5 块：

| 模块名称 | 核心作用 | 对应底层能力 |
| :--- | :--- | :--- |
| New Conversation | 一键开启新的 Agent 对话 | 绑定当前选中工作区与默认模型 |
| Projects | 管理并切换多个本地仓库与工作区 | 每个项目拥有独立的项目级权限覆盖 |
| Scheduled Tasks | 创建、监控和手动触发周期任务与一次性定时器 | 对接 Cron 定时任务、延时触发器与 Sidecar 自动化 |
| Skills & Customizations | 可视化浏览并启停 Skills、Rules、Plugins 与 MCP Server | 对应内置 `customization://<dir>` 配置视图 |
| Settings | 配置全局偏好、模型、沙盒、审批策略与远程控制 | 支持全局默认策略与单项目精细覆盖 |

相比纯 CLI，Skills & Customizations 面板在排查“某条规则或插件到底有没有加载”时直观很多，不用每次都去目录里翻 JSON 和 Markdown 文件。

### 2. 对话画布（Chat Canvas）三大高频交互

中间主画布承担对话、计划确认和执行过程展示，日常最常用的是三个输入快捷机制：

- `/` **斜杠命令菜单**：输入 `/` 弹出内置工作流和自定义命令列表，每条命令旁边都会带简短说明。像 `/plan`、`/grill-me`、`/boost`、`/schedule` 都不用死记拼写，选中就能直接拉起对应流程或专属子代理；
- `@` **上下文引用**：输入 `@` 唤出引用菜单，可以精准挂载五类上下文。涵盖本地文件与目录、历史对话记录、当前终端会话输出、特定 Rule 文件（尤其是 `trigger: manual` 的手动规则），以及具体的 MCP Server 或工具；
- **媒体拖放与粘贴**（Media Uploads）：直接把报错截图、设计稿、日志文本或 PDF 拖进输入框，或者截完图直接 `Ctrl+V` 粘贴。系统会把上传的媒体直接附带为当前这轮对话的多模态上下文。

### 3. 辅助面板（Side Pane / Aux Pane）

右侧辅助面板是桌面端和纯终端拉开体验差距的另一块区域。在第 8 篇聊 MCP Apps 时提过 `aux_pane`：MCP 工具渲染出来的交互表单、架构预览、图表、Artifact 产物文档以及代码文件预览，都会停靠在右侧展开。

这样一来，工作流就变成了“左侧发指令并跟踪步骤，右侧对照渲染结果或代码 diff 审阅”。你不再需要在终端输出和外部浏览器标签页之间反复切窗。

---

## 三、全局设置 vs 项目级覆盖（Project-Level Override）

桌面端的 Settings 面板把权限和运行参数拆成了两层：**全局设置负责兜底，项目级设置按仓库精准覆盖**。只要某个项目配置了自己的覆盖项，在该项目下发起的会话一律以项目级规则为准。

### 1. 全局 11 项控制一览

按照官方 Antigravity 2.0 规格，全局设置包含 11 项核心开关：

| 分组 | 设置项 | 关键可选项与说明 |
| :--- | :--- | :--- |
| 模型与执行 | Model Selection | 选择默认 Gemini 模型（如 Gemini Flash、Gemini Pro、Gemini Next） |
| 模型与执行 | Tool Execution Policy | 终端命令审批策略，共 4 档：`always-proceed`、`request-review`、`strict`、`proceed-in-sandbox` |
| 隔离与边界 | Terminal Sandbox | 是否在受限沙盒中运行 Agent 的终端命令 |
| 隔离与边界 | Non-Workspace File Access | 是否允许读写当前工作区根目录之外的文件（`allow` / `ask` / `deny`） |
| 隔离与边界 | Internet Access Policy | 是否允许 Agent 发起外部网络请求（`allow` / `ask` / `deny`） |
| 细粒度规则 | Permission Grants | 全局放行或拒绝特定文件路径、命令与 URL |
| 细粒度规则 | Command Allowlist / Denylist | 始终放行或始终拦死的终端命令黑白名单 |
| 细粒度规则 | Browser Allowlist | 限制浏览器自动化工具允许访问的域名范围 |
| 体验与后台 | Notifications | 任务跑完或卡在审批时触发系统推送通知 |
| 体验与后台 | Appearance | 界面明暗主题与对话画布宽度 |
| 体验与后台 | App Settings | 包含防止电脑休眠（Keep computer awake）、后台运行（Run in background）与自动检查更新 |

{% note info %}
**关于 Tool Execution Policy 的 4 档怎么选**：日常本地开发最稳妥的折中档是 `proceed-in-sandbox`——沙盒里的常规读写、编译、跑单测自动放行，不打断思路；一旦遇到需要突破沙盒（比如连外网、操作工作区外路径、高危命令）再弹窗让你确认。
{% endnote %}

### 2. 项目级可覆盖的 5 项设置

为了避免“给个人练手仓库放宽权限，顺手把公司生产仓库也放开了”，Antigravity 2.0 允许为每个 Project 单独覆盖 5 项安全核心配置（生效优先级高于全局）：

1. **File Access Policy**：覆盖全局的非工作区文件访问策略；
2. **Internet Access Policy**：覆盖全局的联网策略；
3. **Sandbox Mode**：按项目单独开启或关闭终端沙盒；
4. **Auto-Execution Policy**：覆盖全局的 Tool Execution Policy 审批档位；
5. **Permission Grants**：仅在当前项目工作区内生效的专属放行/拒绝清单。

举个非常落地的分层策略例子。假设全局默认设成 `request-review` + 开启沙盒，两个典型仓库可以这样分别覆盖：

| 项目类型 | Sandbox 与执行策略 | 文件与联网策略 | 补充 Permission Grants |
| :--- | :--- | :--- | :--- |
| 个人实验 / 博客仓库 | 开启沙盒，`proceed-in-sandbox` | 出区 `ask` / 联网 `allow` | 放行 `npm run build`、`pytest` 等常用命令 |
| 公司核心生产仓库 | 强制开启，`strict` | 出区 `deny` / 联网 `deny` | 显式拒绝读取 `.env*`、`~/.ssh` 与生产部署脚本 |

把这层边界在项目级定死之后，下面要讲的 Remote Control 远程审批才能真正用得踏实。即便在手机小屏上点放行，你心里也清楚 Agent 绝对碰不到工作区之外的敏感文件，也发不出未授权外网请求。

---

## 四、Remote Control 远程控制：不在工位也能接管本机 Agent

很多开发者第一次听说远程跑 Coding Agent，下意识会联想到云端沙盒（把仓库 push 到远端容器，重新拉依赖、配环境变量再跑）。但 **Remote Control 的原理和云端沙盒完全不同**。

它不会把你的代码搬到云端重新搭环境，而是通过 **Google 账号认证的加密中继隧道**建立连接。你在手机或异地电脑的浏览器打开 `antigravity.google.com`，就能直接查看、指挥并审批**正跑在你本机工位电脑或开发服务器上的真实 Antigravity 会话**。

整条连接链路如下：

{% mermaid %}
flowchart LR
    M["手机 / 浏览器<br/>antigravity.google.com"] <-->|"OAuth + 加密隧道"| R["Google 加密中继<br/>免 VPN / 端口映射"]
    R <-->|"出站长连接"| H["宿主机运行端<br/>2.0 App / cli-daemon"]
    H --> F["本地代码与 Git 分支"]
    H --> E["本机 .env 与依赖缓存"]
    H --> I["内网服务 / 数据库"]
    H --> P["127.0.0.1 本地端口"]
{% endmermaid %}

因为执行端始终留在你自己的宿主机上，它带来了三个云端容器很难替代的好处：

- **零环境同步成本**：你刚刚改到一半还没 `git commit` 的代码、本地 `.env` 配置、已经编译好的缓存、公司内网数据库和私有制品库权限全都在现场；
- **免折腾网络穿透**：宿主机主动建立加密出站隧道，不需要申请公司 VPN 权限，也不用配路由器端口转发、Tailscale 或 Frp；
- **无缝衔接本机调试**：Agent 在你机器上拉起 `127.0.0.1` 的测试服务跑完验证，你回到工位打开电脑看到的还是同一个现场和同一条会话记录。

开启 Remote Control 有两条路径：图形化桌面端开关，以及 Linux/服务器常用的 `agy` CLI 守护进程。

### 路径 A：在 Antigravity 2.0 桌面端一键开启

如果你平时在 macOS、Windows 或带桌面环境的 Linux 上用 Antigravity 2.0：

1. 打开左侧 **Settings → Application**（App Settings），打开 **Remote Control** 开关；
2. 同页面务必勾选 **Prevent Sleep**（Keep computer awake，防止休眠）与 **Run in background**（后台运行），避免合盖或锁屏后整台机器睡死；
3. 打开 **Notifications** 通知开关，确保 Agent 跑完长任务或停在命令审批节点时，能第一时间收到推送提醒。

配完之后，在手机或另一台电脑浏览器登录同一个 Google 账号访问 `antigravity.google.com`，就能在实例列表里看到这台宿主机。点进去即可继续发消息、看实时流式输出或点击 Approve / Deny。

### 路径 B：本机 Linux `agy v1.5.19` CLI 守护进程实测

对于没有图形界面的 Linux 开发机或远程云主机，可以直接用 `agy remote-control` 注册系统级的用户态守护进程。

![本机 Linux agy remote-control 守护进程命令与 systemd 排错实测](/img/antigravity/12-remote-daemon-demo.webp)

先看本机 `agy v1.5.19` 实测支持的三个子命令及参数：

```bash
# 查看子命令概览
agy remote-control --help
# Available subcommands:
#   start    Register and start the remote-control daemon
#   status   Show the daemon's status
#   stop     Stop the daemon and unregister it

# 注册并启动守护进程（建议始终带 --name，多台机器时一眼分辨）
agy remote-control start --name office-linux-box

# 仅在当前登录会话生效，注销即停（适合临时借用机器或短时测试）
agy remote-control start --name temp-dev-box --session

# 查看守护进程状态与实例名称
agy remote-control status

# 停止并注销守护进程
agy remote-control stop
```

几个实用参数要记一下：

- `--name <instance-name>`：指定这台机器在 Remote Control 网页端显示的实例名称（比如 `office-linux-box`、`home-mac`）。如果不传，守护进程首次启动时会自动生成一个默认名，机器一多很容易混淆；
- **默认开机自启与临时会话**：不加 `--session` 时，`start` 会把守护进程注册为随系统启动的常驻服务；加上 `--session` 后，服务只绑定当前登录会话，一旦注销登录就会自动停止。

#### 本机 Linux 无头/SSH 环境实测报错与排错

如果你是通过非登录 shell、极简 SSH 会话、容器或沙盒终端直接敲 `agy remote-control status`，在 Linux 上很容易撞到下面这条真实报错（本机实测原样输出）：

```text
$ agy remote-control status
Daemon status: Failed to connect to bus: $DBUS_SESSION_BUS_ADDRESS and $XDG_RUNTIME_DIR not defined (consider using --machine=<user>@.host --user to connect to bus of other user)
Check logs with: journalctl --user -u antigravity-cli-daemon.service -n 50
Instance name: not assigned yet; the daemon generates one on its first start.
```

报错信息其实已经把底层实现摊牌了：Linux 上 `agy remote-control` 底层托管的是 **systemd 用户级服务** `antigravity-cli-daemon.service`，它依赖当前用户的 D-Bus session bus 与 `XDG_RUNTIME_DIR`。

在 Linux 服务器上要把这个守护进程稳稳跑起来，按下面三步排查即可：

```bash
# 1. 补齐当前用户的 systemd / D-Bus 环境变量（常见于精简 SSH 或 su 切换后的会话）
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export DBUS_SESSION_BUS_ADDRESS="unix:path=${XDG_RUNTIME_DIR}/bus"

# 2. 开启 systemd linger，确保你断开 SSH 后用户级守护进程不会被系统自动回收
loginctl enable-linger "$USER"

# 3. 启动守护进程并核对 systemd 日志
agy remote-control start --name office-linux-box
agy remote-control status
journalctl --user -u antigravity-cli-daemon.service -n 50
```

{% note warning %}
如果是在精简 Docker 容器或未运行 `systemd`（PID 1 不是 systemd）的 WSL1/老旧环境里，用户级 systemd bus 根本不存在，这种环境无法托管 `antigravity-cli-daemon.service`，需先在 WSL2 启用 `systemd=true` 或改在宿主机直接启动。
{% endnote %}

{% note info %}
**延伸实战**：如果你主要在 Linux 终端里开多窗口跑 `agy` CLI，想把 `antigravity-cli-daemon.service` 常驻托管、SSH 复用桌面 Keyring 与多会话桌面通知/标题状态灯串起来；可以参考 [工程化实战 #1：`agyr` 启动器、项目隔离与多会话状态通知](/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)。
{% endnote %}

---

## 五、长跑后台与远程会话后的本地磁盘清理

把桌面端和 Remote Control 用顺之后，你会发现自己开会话的频率明显变高。定时巡检每天吐记录、远程随时新开一条排查线程，几周下来本地磁盘里会攒出一堆历史轨迹和工具日志。

`agy` 内置了 `conversations` 子命令专门管这事，建议每隔一两周顺手清一次：

```bash
# 按占用体积降序列出本地保存的会话（默认前 20 条，--limit 0 查看全部）
agy conversations list --sort size --limit 10

# 先用 --dry-run 演练：预览清理 30 天前、且保留最近 10 条会话的结果
agy conversations clean --older-than 30d --keep-recent 10 --dry-run

# 确认无误后执行清理（也可按体积筛选，例如 --min-size 50MB）
agy conversations clean --older-than 30d --keep-recent 10 --yes
```

如果你在写自动化脚本或 Sidecar，除了 CLI 清理之外，运行中的 Antigravity Language Server 还会通过本地 Connect HTTP+JSON 暴露 `ConversationService`（支持 `CreateConversation`、`ListConversations`、`UpdateConversation` 归档加星等），后续配合自动化编排做批量归档也很方便。

---

## 六、桌面端与远程控制最容易踩的 5 个坑

结合实测和常见翻车现场，把最容易掉进去的 5 个坑集中列出来，上线前对着过一遍基本能避开九成问题：

1. **忘了开 Prevent Sleep 防休眠，人一离开电脑就失联**
   这是笔记本用户踩得最多的坑。Remote Control 依赖宿主机在线维持出站隧道，一旦合盖、息屏进入睡眠，或者系统电源策略自动挂起，网页端实例就会直接离线。用桌面端一定勾选 Settings → App Settings 里的防休眠与后台运行，同时检查操作系统自身的合盖睡眠策略。
2. **Linux 服务器通过 SSH 启动后直接退出，没开用户常驻**
   很多 Linux 发行版默认配置是“用户所有登录会话全部退出后，立刻销毁该用户的 `systemd --user` 实例”。如果你用 SSH 登录启动了 `agy remote-control start`，却没执行 `loginctl enable-linger $USER`，关掉终端几秒后 `antigravity-cli-daemon.service` 就会被连坐杀掉，下楼掏出手机一看根本连不上。
3. **手机或外网浏览器登错了 Google 账号**
   Remote Control 的设备发现完全绑定 Google 账号身份。公司电脑登的是工作账号，手机浏览器默认切到了个人 Gmail，打开 `antigravity.google.com` 看到的列表必然是空的。排查连不上时，第一步先核对宿主机和远端网页右上角的登录邮箱是否完全一致。
4. **多台开发机不指定实例名，网页列表里分不清哪台是哪台**
   手里同时有公司 Linux 台式机、家用 Mac 和测试机时，如果不传 `--name`，首次启动生成的默认实例名很难一眼对上物理机器。建议统一按“位置-系统-用途”命名，例如 `office-linux-dev`、`home-mac-m3`，避免远程把调试命令发错机器。
5. **离座远程审批前没先收紧项目级策略**
   在手机小屏幕上审命令 diff，远没有在电脑大屏上看得细，一不小心就容易顺手点掉不该放行的操作。正确姿势是在离座前先把高风险仓库的 **Project-Level Settings** 配紧：强制开沙盒、把工作区外文件访问和外网访问设为 `deny`、把敏感目录加进拒绝列表。底层护栏先焊死，手机上点审批才放心。

---

## 系列导航

- 目录：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[Sidecars 与定时任务：`/schedule`、`/automation` 与 `sidecar.json`](/2026/11/28/antigravity/11-sidecars-schedule-and-automations/)
- 下一篇：[Antigravity IDE、主流编辑器扩展与浏览器自动化](/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
