---
title: Antigravity IDE、浏览器扩展与主流编辑器插件指南（agy acp 与 /browser）
date: 2026-11-28 19:40:00
updated: 2026-11-28 19:40:00
tags:
  - Antigravity
  - Gemini
  - MCP 与工具集成
categories:
  - Antigravity 实战
series: antigravity
series_index: 13
description: 拆解 Antigravity IDE 的 Tab/Inline/Agent 三模态交互、基于 agy acp 协议接入 VS Code/JetBrains/Zed/Xcode 扩展，以及 Antigravity 浏览器扩展、/browser 与 Chrome DevTools MCP 自动化闭环实战。
cover: /img/antigravity/13-ide-browser-cover.webp
---

写代码这件事，光有命令行和独立桌面端还是差点意思。平时改业务代码时，绝大多数时间眼睛都盯在编辑器里——一边敲行内补全、一边看行内红绿 diff、顺手把编译器飘红修掉；改完前端页面或博客文章，还得在浏览器里点开看一眼排版、图片和控制台有没有报错。

Antigravity 把编辑器和浏览器这两段链路拆成了三块可以自由组合的能力：

- **Antigravity IDE**：基于 VS Code 构建的独立 AI-first IDE，直接把被动补全、局部指令和协作代理揉进同一个编辑画布；
- **主流编辑器扩展 + `agy acp` 协议**：不想换掉手头用了好几年的 VS Code、JetBrains 或 Zed，直接通过 ACP 协议把同一套 Agent 能力挂进现有编辑器；
- **浏览器自动化验收**：用内置 `/browser` 或 Chrome DevTools MCP 把“写完构建 → 打开真浏览器核验 DOM / 控制台 / 截图 → 发现问题自动回修”接成一条真闭环。

这篇对照官方 `ide` 手册与本机 `agy v1.5.19` 实测，把这三块怎么选、怎么接、怎么防踩坑一次写透。

<!-- more -->

![Antigravity IDE 三模态、agy acp 编辑器生态与浏览器闭环架构](/img/antigravity/13-ide-extensions-browser-map.webp)

---

## 一、Antigravity IDE：与桌面端共存的三模态编辑体验

Antigravity IDE 是一个基于 VS Code 构建的独立 AI-first 集成开发环境。它和上一篇聊的 Antigravity 2.0 桌面端并不是替代关系，而是共存互补：

- **共用同一套项目与全局定制**：同样自动发现并加载 `<project-root>/.agents/` 下的规则、自定义 Skills 和 Plugins，也共享 `~/.gemini/config/` 里的全局配置，不需要在 CLI、桌面端和 IDE 之间抄三份规则；
- **运行态产物目录彼此隔离**：Antigravity IDE 使用独立的 `antigravity-ide/` 目录存放自身产物和状态，和 `agy` CLI 的 `antigravity-cli/` 以及桌面端的 `antigravity/` 互不打架。

在交互设计上，Antigravity IDE 没有把所有活都塞进一个聊天框，而是按任务粒度分成了三种完全不同的 AI 模态。

### 1. 模态 A（被动预测）：Antigravity Tab

这是你写代码时最无感、也最高频的一层。Antigravity Tab 会结合光标周边代码、已打开的标签页、终端最新输出，以及可选的剪贴板内容，实时预测你的下一步编辑意图，全部收束到一个 `Tab` 键上：

- **Autocomplete 与 Supercomplete**：Autocomplete 负责在光标处接着补全代码；Supercomplete 走得更远，会直接弹出浮窗给出跨行的大块 diff 建议，里面既可以新增，也可以包含删除和替换；
- **Tab to Jump**：改完结构体字段或函数签名后，它能预判你下一个要跳去修改的位置，按一下 `Tab` 光标直接飞过去；
- **Tab to Import**：代码里顺手写了还没引入的模块或符号，按 `Tab` 接受补全的同时自动在文件顶部补齐 `import`；
- **顺手的按键控制**：按 `Tab` 全量接受，按 `Esc` 取消；如果预测的后半段不合心意，按 `Cmd+Right`（macOS）或 `Ctrl+Right`（Linux）可以逐词接受，不用删一整行。

### 2. 模态 B（局部指令）：Inline Command

按 `Cmd+I`（macOS）或 `Ctrl+I`（Linux）唤起行内指令框，专门干指哪打哪的小范围改动：

- **选中代码块再唤起**：让它重构、加异常处理、解释逻辑或改写法，AI 会严格把修改限制在选中块内，不碰选区之外的代码；
- **不选代码直接唤起**：直接在当前光标位置生成全新代码；
- **最趁手的场景**：给已有函数补 docstring、写一段清晰的中文注释、做单一函数的可读性改造，几秒钟原地搞定，不用切去侧边栏开一轮长对话。

### 3. 模态 C（协作代理）：Sidebar Chat、Agent Mode 与 Planning Mode

一旦任务跨了多个文件、需要跑命令验证，就该切到侧边栏的协作模态：

- **Sidebar Chat**：提问、查上下文、和模型讨论方案的主面板；
- **Agent Mode**：多步骤协作代理，能自己读代码、改多个文件、跑构建和测试命令、搜网页以及调用各种 MCP 工具；
- **Planning Mode**：遇到拿不准的改动先走规划模式，在它真正动文件之前先审阅和微调分步计划，避免一顿狂改最后全回滚。

### 4. 三大编辑器 UI 深度集成

除了上面三种模态，Antigravity IDE 还把 Agent 能力直接嵌进了编辑器的三个原生位置：

| UI 集成点 | 出现位置 | 实际能省什么事 |
| :--- | :--- | :--- |
| Inline Code Lenses | 类、函数定义的正上方 | 一键触发 Refactor、Write Tests、Explain Code，不用手动框选 |
| Visual Diff Overlays | 编辑器代码画布行内 | 直接用红绿高亮展示建议修改，支持按块原地 Accept 或 Reject |
| Diagnostic Auto-Fix | 编译报错波浪线、lint 告警、Problems 面板 | 报错出来直接点一键交给 Agent 生成并应用修复，不用复制报错贴聊天框 |

日常写代码时，把三种模态的边界划清楚效率最高：顺手补全和跳点全靠 Tab，单函数局部微调用 `Cmd+I` / `Ctrl+I`，跨文件改接口和跑测试验证交给 Agent Mode。

---

## 二、不想换编辑器？用主流扩展与 `agy acp` 协议无缝接入

很多团队或者老手根本不想换主编辑器——Java/Go 写惯了 JetBrains 的重构和调试器，前端离不开配置多年的 VS Code 插件链，或者平时就是 Zed、Xcode、Android Studio 的重度用户。

Antigravity 没逼着大家全迁到自家 IDE，底层把 Agent 能力抽成了一套统一的 **ACP（Agent Client Protocol）stdio 服务器**。只要编辑器装了对应扩展或原生支持 ACP，后端启动一个 `agy acp` 进程，就能通过标准输入输出跑 JSON-RPC 协议，把同一套模型、规则、Skills、MCP 和沙盒能力接进你熟悉的编辑器里。

### 1. 本机实测 `agy acp --help` 关键参数

在我的 Linux 机器上跑了一遍 `agy --version`（实测 `1.5.19`）和 `agy acp --help`，这几个核心参数在实际挂接编辑器时最常用：

```bash
agy acp \
  --stdio \
  --sandbox \
  --process-per-session \
  --ide-mcp-port 41234 \
  --add-dir ../shared-proto
```

逐个拆一下这些参数的真实作用：

| 参数 | 作用说明 | 实测注意点 |
| :--- | :--- | :--- |
| `--stdio` | 使用 stdio JSON-RPC 传输（默认模式） | 大多数编辑器挂载 ACP 进程都走这条通道 |
| `--ide-mcp-port` | 连接宿主 IDE 暴露的工具 MCP 服务端口 | 官方明确要求本机 `$PATH` 里有 `nc`（本机实测 `/usr/bin/nc`） |
| `--sandbox` | 启用终端沙盒限制 | 强烈建议给扩展挂载加上，防命令越界 |
| `--process-per-session` | 每个会话拉起独立 worker 进程 | 多窗口并行时隔离上下文和运行态，防止串扰 |
| `--login` | 在终端里交互式登录 Google 账号后退出 | 首次接入或 Token 过期时用来完成 ACP 终端认证 |
| `--add-dir` | 追加额外工作区目录（可重复传参） | 跨仓联调（如前端仓库挂载公共 proto 目录）非常方便 |

### 2. 主流编辑器接入清单

不同编辑器的接法略有差异，但底层跑的都是同一套 Antigravity 引擎和规则体系：

| 编辑器 | 最低版本要求 | 接入方式 | 典型集成特性 |
| :--- | :--- | :--- | :--- |
| VS Code | v1.90+ | Marketplace 安装官方扩展 | `Cmd+L` / `Ctrl+L` 侧栏对话、已开文件感知、行内 diff、自动同步主题 |
| JetBrains 全家桶 | 2026.2.1+ | JetBrains AI > Settings > Agents 挂载 | 覆盖 IDEA、PyCharm、WebStorm、GoLand、CLion、Rider |
| Zed | 0.140.0+ | 原生 ACP 集成配置 | 轻量低延迟，直连 `agy acp` stdio 进程 |
| 其他主流 IDE | 视宿主支持 | 扩展或通用 ACP 配置 | 支持 Xcode、Android Studio、Visual Studio、Eclipse 及任意通用 ACP 客户端 |

{% note info %}
如果你已经在 `agy` CLI 或桌面端里配好了 `~/.gemini/config/AGENTS.md`、`.agents/rules/` 和 MCP Servers，切到 VS Code / JetBrains / Zed 通过 ACP 接入后，这些配置全部自动复用，不需要按编辑器重复维护。
{% endnote %}

---

## 三、浏览器自动化：`/browser` 与 Chrome DevTools MCP 闭环验收

写前端、做全栈，甚至像我现在写技术博客，最容易掉进一个假绿灯陷阱：本地 `npm run build` 零报错、单测全过、`hexo generate` 顺畅跑完，看起来一切正常，结果一部署上线点开浏览器，全是肉眼才看得出来的事故——

- 图片开了懒加载或路径拼错，页面上挂着一块裂图占位符；
- Mermaid 流程图节点里多了没加引号的括号或冒号，构建阶段完全不报错，到浏览器里渲染出一大块红字 `Syntax error in text`；
- 某张宽表格把移动端或正文容器撑爆，出现难看的横向滚动条；
- 页面能正常出 HTML，但控制台里静悄悄飘着一行 JS Runtime Error，或者某个静态资源返回 404。

所以只要改动涉及页面展示，就必须把真浏览器接进开发闭环。在 Antigravity 里，有两种非常互补的玩法。

### 1. 玩法一：内置 `/browser` 命令 + Browser Allowlist

如果只是想让 Agent 快速打开本地预览地址（比如 `http://127.0.0.1:4000`）、查一份线上 API 文档，或者顺手看一眼页面控制台报错，直接在对话里用内置 `/browser` 命令最快。

为了防止 Agent 在自动检索或点链接时乱逛到不该碰的域名，Antigravity 2.0 桌面端设置里专门提供了 **Browser Allowlist**（域名白名单）开关。把允许访问的域名范围（例如 `localhost`、`127.0.0.1` 和几个常用文档站）配好，既不影响本地验收，又能把导航边界锁死。

### 2. 玩法二：Chrome DevTools MCP 精细化验收

当你需要做可重复、能写断言、能留截图证据的自动化验收时，接上 **Chrome DevTools MCP**（`chrome-devtools`）会趁手得多。本机接入后，日常验收最常串联的是这一组工具：

- **页面生命周期**：`new_page` 开新标签、`navigate_page` 复用跳转、`close_page` 验收完顺手关页；
- **结构与状态读取**：`take_snapshot` 抓无障碍树定位元素、`evaluate_script` 注入 JS 脚本跑批量 DOM 与样式断言；
- **运行态审计**：`list_console_messages` 查前端报错和告警、`list_network_requests` 查 4xx/5xx 失败请求；
- **视觉与性能兜底**：`take_screenshot` 截全页或首屏图做肉眼复核、`lighthouse_audit` 顺手跑一次性能与可访问性体检。

把“写代码 + 选模态 + 构建 + 浏览器闭环验收”串成一条完整链路，大概长这样：

{% mermaid %}
flowchart TD
    A["开始编码任务"] --> B{"改动范围评估"}
    B -- "补全 / 顺手跳点" --> C["Antigravity Tab"]
    B -- "单函数 / 局部注释" --> D["Inline Command (Cmd+I / Ctrl+I)"]
    B -- "跨文件重构 / 新功能" --> E["Agent Mode / agy acp 扩展"]
    C --> F["本地构建并启动预览服务"]
    D --> F
    E --> F
    F --> G["/browser 或 Chrome DevTools MCP 打开预览页"]
    G --> H["逐张滚动触发懒加载 + evaluate_script 断言<br/>核验图片 / Mermaid SVG / 表格溢出"]
    H --> I["list_console_messages + list_network_requests<br/>+ take_screenshot 视觉复核"]
    I --> J{"验收全部通过？"}
    J -- "发现异常" --> K["定位源码并自动回修"]
    K --> F
    J -- "全部通过" --> L["close_page 关临时标签 + 停本地服务"]
{% endmermaid %}

---

## 四、本机实测攒下来的三条浏览器验收实战干货

下面这三条不是看文档抄的，全是我在这套博客和日常前端项目里用 Chrome DevTools MCP 踩完坑才磨出来的做法。

![agy acp 实测参数与 Chrome DevTools MCP 浏览器自动验收流](/img/antigravity/13-ide-browser-workflow-demo.webp)

### 1. 用 `browser-tab-group` 给会话自动归组，别把日常 Chrome 弄乱

把 Chrome DevTools MCP 连到自己平时在用的 Chrome 上，很快就会遇到一件极其烦人的事：Agent 跑一轮验收顺手开五六个本地预览页，和你自己查资料、看邮件的标签混在一排，测完根本分不清哪个是 Agent 开的、哪个是自己留着的。

我本机落地的方案是写了一个轻量 Skill（放在 `~/.gemini/config/skills/browser-tab-group/`），配合本地小扩展和 `session-tab-url.py` 脚本：

```bash
# 1. 先解析当前 Antigravity 会话标题，生成带分组参数的本地扩展跳转 URL
python3 ~/.gemini/config/skills/browser-tab-group/scripts/session-tab-url.py \
  --url "http://127.0.0.1:4000/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/"
```

输出会是一条类似 `chrome-extension://<ext_id>/group.html?group=<会话标题>&url=<目标地址>` 的地址。把这个 URL 传给 `new_page` 后，本地扩展会自动检查当前 Chrome 窗口里有没有同名的 Tab Group：没有就新建一个以当前会话标题命名的标签组，有就直接并进去，然后自动跳到目标页面。

后面如果还要连着验同一批页面，直接对组内已有标签调 `navigate_page` 复用，不再平白多开新页；全部验完调用 `close_page` 关掉，日常浏览器的标签栏干干净净。

{% note info %}
**进阶源码与多会话隔离**：`browser-tab-group` 的完整 Chrome MV3 扩展源码、`session-tab-url.py` 以及按需拉起调试 Chrome 的 stdio 懒加载代理，详见 [工程化实战 #2：MCP 懒加载代理与 Chrome 会话标签组](/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)；如果你经常同时开多个会话并行操作浏览器，还可以继续看 [#5 多会话 Chrome 护栏与标签归属隔离](/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)。
{% endnote %}

### 2. 懒加载图片验收：千万别瞬滚到底部，要逐张 `scrollIntoView`

现代前端和 Hexo 主题（比如 Butterfly）默认都会给文章图片开懒加载（Lazy-load），图片在进入视口前只有一个 `1x1` 的占位像素。

我一开始写验收脚本图省事，直接 `window.scrollTo(0, document.body.scrollHeight)` 一脚油门拉到底，结果脚本疯狂报警说中间几张配图 `naturalWidth === 1` 裂图了——其实图片好好的，只是瞬滚跨度太大，浏览器压根没来得及触发中间那几张图的 `IntersectionObserver` 或 `scroll` 回调。

改成下面这种在 `evaluate_script` 里逐张滚到视口中央、主动派发 `scroll` 事件并等加载完成的写法后，误报立刻归零：

```javascript
async () => {
  const imgs = Array.from(document.querySelectorAll('article img'));
  for (const img of imgs) {
    img.scrollIntoView({ block: 'center', behavior: 'instant' });
    window.dispatchEvent(new Event('scroll'));
    await new Promise((r) => setTimeout(r, 250));
  }
  const broken = imgs
    .filter((img) => !img.complete || img.naturalWidth <= 1)
    .map((img) => ({ src: img.currentSrc || img.src, w: img.naturalWidth }));
  const overflowTables = Array.from(document.querySelectorAll('table'))
    .filter((t) => t.scrollWidth > t.parentElement.clientWidth + 2)
    .length;
  return { totalImgs: imgs.length, broken, overflowTables };
}
```

一段不到 20 行的脚本，一次就把全页图片懒加载状态和表格横向溢出全验出来了。

### 3. 别把生产登录态浏览器裸连给全自动 Agent

日常浏览器里往往挂着公司内网 SSO、云控制台、GitHub、邮箱和支付后台的登录 Cookie。如果让一个高权限的自动任务直接操作这套带登录态的默认上下文，哪怕 Agent 只是误点了一个危险按钮，后果也很难收场。

稳妥的隔离习惯有两条：

- **白名单兜底**：在桌面端配置好 **Browser Allowlist**，只放行当前调试必须访问的本地域名和测试环境域名；
- **干净上下文测试**：用 Chrome DevTools MCP 的 `new_page` 时，对需要干净环境或涉及敏感登录态的页面显式传入 `isolatedContext` 参数（例如 `isolatedContext: "audit"`），创建一个完全独立、不共享默认 Cookie 与本地存储的隔离浏览器上下文。需要注意一点：`chrome-extension://` 分组跳转 URL 不能和 `isolatedContext` 混用，走隔离上下文时直接把目标 URL 传给 `new_page` 即可。

---

## 五、IDE、扩展与浏览器自动化最容易踩的 5 个坑

把上面这些环节跑通以后，实际落地时最常绊脚的其实是下面这 5 个细节：

1. **拿 `Cmd+I` Inline Command 硬干跨文件大改**
   Inline Command 的设计前提就是严格锁在选中块内，绝不越界碰别处。如果你选中一个函数把入参改了，它不会顺手去改另外 6 个文件里的调用方，最后编译一片红。记住边界：单块局部改用 Inline，只要牵扯调用链或跨文件，直接切 Agent Mode。
2. **编辑器挂 `agy acp` 漏配 `--ide-mcp-port` 或缺少 `nc` 依赖**
   不少人在 Linux 极简镜像或容器里配好了 `agy acp`，聊天能回话，但 Agent 死活感知不到你当前打开了哪个文件、Problems 面板里有什么编译报错。十有八九是没传 `--ide-mcp-port`，或者系统里没装 `netcat`（`nc` 不在 `$PATH` 中），导致 IDE 工具侧 MCP 桥接压根没通。
3. **第三方编辑器挂 `agy acp` 时忘了开启 `--sandbox` 沙盒**
   在 CLI 或桌面端里大家往往记得开终端沙盒，可一换到第三方编辑器自己写 ACP 启动命令，顺手就只填了一个 `agy acp --stdio`。如果同时又在客户端里放宽了自动执行审批，等于直接裸奔。把 `--sandbox` 和 `--process-per-session` 写进默认启动参数里，省得事后提心吊胆。
4. **浏览器验收只查 DOM 存在，不看控制台和真实截图**
   只写脚本断言“文章节点渲染出来了”很容易放过隐蔽毛病：比如 CommonMark 标点紧贴加粗导致页面上露出原始 `**` 字符、CSS 表格把布局撑歪、或者某段脚本在控制台悄悄抛了异常。必须把 `list_console_messages`、`list_network_requests` 和 `take_screenshot` 绑在一起，脚本断言加视觉抽检双保险。
5. **验收完忘了关临时标签页和本地预览端口**
   让 Agent 跑完一轮验收就急着提交代码，结果浏览器里挂着十几个 `127.0.0.1:4000` 僵死标签，后台的 `python3 -m http.server` 或 `hexo server` 还在占着端口，下一轮再启服务直接报 `Address already in use`。把 `close_page` 和清理临时预览进程写进验收收尾动作，养成顺手清场的习惯。

---

## 系列导航

- 目录：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[Antigravity 2.0 桌面端与 Remote Control 远程控制](/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)
- 下一篇：[权限引擎、OS 终端沙盒与企业策略治理](/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/)
