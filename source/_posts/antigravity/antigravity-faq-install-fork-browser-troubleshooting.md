---
title: Google Antigravity（AGY）实战 FAQ：安装、/fork 与浏览器扩展避坑速查
date: 2026-12-07 19:30:00
updated: 2026-12-07 19:30:00
tags:
  - Antigravity
  - Gemini
  - 工作流与入门
categories:
  - Antigravity 实战
description: 速查 Google Antigravity（AGY）6 大高频问题：安装登录、/fork 与 /rewind 区别、浏览器与编辑器扩展选型、Python SDK 边界及 Claude Code 对照。
cover: /img/antigravity/faq-troubleshooting-cover.webp
---

把 **Google Antigravity（简称 AGY）** 从“尝鲜装一下”用到“每天当主力写代码”，踩坑其实高度集中。我翻了翻自己和身边工程师最常卡住、也最常去搜索引擎里查的问题，主要就落在六件事上：

1. **AGY 到底是什么？** CLI、2.0 桌面端、IDE、Python SDK 四个东西该先装哪一个？
2. **安装与首次登录之后**，怎么确认 CLI 环境没配歪、历史会话和权限存在哪？
3. **`/fork` 分叉会话（Fork Chat）到底怎么用？** 和 `/rewind`、`/compact`、`/swarm` 里的 `fork` 有什么区别？
4. **IDE 扩展与浏览器自动化怎么选？** Antigravity IDE 内置能力、`agy acp` 编辑器插件、`/browser` 和 Chrome DevTools MCP 分别干嘛用？
5. **什么时候该上 Python SDK**，而不是继续用 `agy -p` 拼 Shell 脚本？
6. **手里已经在用 Claude Code**，Antigravity 和它到底差在哪、配置能不能平滑迁过来？

这篇不铺长篇大论，直接按 **“问题 → 一句话结论 → 可复制命令 / 避坑表”** 的结构做一份高频速查手册；每个专题下面都挂好了本系列对应的深挖文章，查完即用、想展开随时跳过去。

<!-- more -->

---

## 一、Google Antigravity（AGY）是什么？四个入口该先装哪个？

**一句话结论**：Google Antigravity 是 Google 推出的 AI-first 工程化开发平台，`agy` 是它的命令行入口；同一套底层 Agent、规则（Rules）、Skills、Hooks 和 MCP 配置，可以同时跑在 **CLI、2.0 桌面端、IDE、Python SDK** 四个表面上。

不知道第一天从哪下手时，直接按你的主战场挑一个入口即可，不需要四个全开：

| 入口形态 | 核心定位 | 最适合谁 / 什么场景 | 延伸深挖 |
| :--- | :--- | :--- | :--- |
| **`agy` CLI** | 轻量终端交互式 TUI + 无头 `-p` 脚本模式 | 习惯终端/tmux、追求最快响应、需要接 CI/Shell 脚本的工程师 | [agy CLI 安装与日常工作流](/2026/11/28/antigravity/02-agy-cli-daily-workflow/) |
| **Antigravity 2.0 桌面端** | 独立 Electron 应用，多会话并排 + 定时任务 + 辅助面板 | 需要同时盯多个 Agent、手机 Remote Control 远程审批、管理定时任务 | [Antigravity 2.0 桌面端与远程控制](/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) |
| **Antigravity IDE** | 基于 VS Code 的独立 AI-first 编辑器 | 需要 Tab 多行补全、`Cmd+I`/`Ctrl+I` 行内改代码 + 侧栏 Agent 联动 | [Antigravity IDE 与浏览器自动化](/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) |
| **Python SDK** | `google-antigravity` 异步编程接口 | 把 Agent 嵌进后端服务、自动化评测管线或自研编排器 | [Python SDK 与迁移指南](/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) |

如果你只是想先体验完整目录结构与沙盒机制，可以先看 [Google Antigravity（AGY）是什么？上手架构、四个入口与安装避坑](/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)。

---

## 二、`agy` 安装、首次登录与环境体检速查

**一句话结论**：安装完 `agy` 后，先跑 `agy install` 对齐环境变量，再用 `agy models` / `agy usage` 确认认证和配额通畅，最后检查 `~/.gemini/antigravity-cli/settings.json` 是否生效。

刚装好 CLI 最容易遇到的不是“装不上”，而是认证状态、模型列表和老会话管理找不到入口。用下面这组实测命令 30 秒完成一次全量自检：

```bash
# 1. 初始化或修复环境变量与 Shell 集成
agy install

# 2. 核对当前版本、可用参数与子命令
agy --help

# 3. 确认登录态有效，并查看当前账号可用模型与配额
agy models
agy usage

# 4. 查看已安装的 MCP Server 与插件状态
agy mcp list
agy plugin list

# 5. 查看或清理本地历史会话（支持 list / compact / clean）
agy conversations list
```

{% note info %}
**配置文件在哪？记住两个目录就够了**：
- **全局配置**：`~/.gemini/antigravity-cli/settings.json`（CLI 默认行为、模型、审批模式）与 `~/.gemini/config/`（跨项目共享的 `AGENTS.md`、Skills、MCP、Plugins）；
- **项目级配置**：`<仓库根目录>/.agents/`（只对当前仓库生效的 Rules、Skills 和 Hooks，适合直接提交进 Git 让全团队复用）。
{% endnote %}

日常启动时如果不想每次进会话都手动切换模式或推理深度，可以直接把参数固化在启动命令里：

```bash
# 以规划模式 + 高推理深度启动，并启用终端沙盒
agy --mode plan --effort high --sandbox

# 续接当前目录最近一次对话（-c 等同 --continue）
agy -c

# 按会话 ID 恢复指定历史对话（-r 等同 --conversation / --resume）
agy -r <conversation-id>
```

---

## 三、`/fork` 分叉会话（Fork Chat）怎么用？与 `/rewind`、`/compact` 的边界

**一句话结论**：想保留当前完整上下文、同时安全试探“方案 B”时用 **`/fork`**；单纯走偏了想退回几轮前重来用 **`/rewind`**；上下文快满但方向正确时用 **`/compact`**。

很多人在搜 `antigravity fork chat` 时，其实是遇到了同一个痛点。和 Agent 聊了 20 轮，好不容易把架构背景、报错日志和约束全喂进去了，结果前面出现两条互斥的技术路线。直接改怕把当前好好的上下文弄脏，新开空白会话又得把刚才 20 轮背景重新贴一遍。

这就是 `/fork`（别名 `/branch`）存在的意义，它在 Antigravity 里有**两层用法**：

1. **单会话内的 `/fork`（TUI / 桌面端）**：从当前轮次原地克隆出一条独立的分支对话，继承之前全部上下文与已读文件记录。你在新分支里大胆尝试重构方案 B，如果试完发现不如方案 A，直接 `/resume` 切回原会话继续，原主线干干净净零污染。
2. **多 Agent `/swarm` 里的 `fork:"<member>"`**：在 `/swarm` 协作模式下，默认新加的 Worker 是冷启动的、看不到协调者前面的调研上下文；如果在 `add` 时传入 `fork:"coordinator"` 或 `fork:"<已有成员名>"`，新 Worker 会直接继承那个成员的热上下文继续并行推进，省掉重复读仓库的 Token 和时间。

三组高频会话控制命令的选型边界一眼看清：

{% mermaid %}
flowchart TD
    A["长会话遇到分岔口"] --> B{"当前方向对不对？"}
    B -- "方向对了，只是上下文快满" --> C["/compact 保留重点约束<br/>压缩历史腾出 Token 预算"]
    B -- "刚才几轮改歪了，想撤回重来" --> D["/rewind (/undo)<br/>回退到指定历史检查点"]
    B -- "想保留主线，同时试探方案 B" --> E["/fork (/branch)<br/>克隆独立分支并行试错"]
    E --> F{"方案 B 验证结果？"}
    F -- "更优" --> G["继续在分支推进并合并代码"]
    F -- "不行" --> H["/resume 切回原主线，零污染"]
{% endmermaid %}

| 命令 | 别名 | 会不会改写原会话？ | 典型使用时机 |
| :--- | :--- | :--- | :--- |
| `/fork` | `/branch` | **不会**（生成新分支） | 重构二选一、对比两种 SQL/架构方案、保留调研热上下文开新线 |
| `/rewind` | `/undo` | 会（回退当前时间线） | Agent 理解偏了、连续两轮改出无用 diff，直接退回分歧前 |
| `/compact [保留重点]` | — | 会（折叠早期轮次） | `/context` 显示上下文接近上限，压缩旧记录但保留关键约束 |
| `/resume` | `/switch` | 不会（切换会话） | 在原主线和 `/fork` 出来的分支会话之间来回切换 |

{% note warning %}
**一个容易踩的小坑**：`/fork` 克隆的是**对话上下文（历史消息与认知状态）**，不是 Git 工作区文件！如果在分支 A 里已经改了一半磁盘文件、又想切回原会话试方案 B，记得配合 `git stash` / `git worktree`，或者在 `/swarm` 里给并发写代码的 Worker 指定 `workspace:"share"` / `workspace:"branch"` 隔离工作副本。
{% endnote %}

想进一步看 `/swarm`、Subagents 与多会话编排细节，可以看 [多 Agent 协作：Subagents、/swarm 与 Workflow 脚本](/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)。

---

## 四、IDE 扩展与浏览器自动化怎么选？（Browser Extension / `/browser` / Chrome DevTools MCP）

**一句话结论**：在 Antigravity 生态里，“扩展”分两类——**编辑器侧**用 Antigravity IDE 或 `agy acp` 接进 VS Code / JetBrains / Zed；**浏览器侧**轻度查阅用内置 `/browser` + Browser Allowlist，自动化断言/截图/Lighthouse 验收用 **Chrome DevTools MCP**。

这是英文和中文搜索里最容易混为一谈的区域（比如搜 `antigravity ide browser`、`antigravity browser extension`、`how to use extensions in antigravity`）。把两条线拆开，马上就不会迷糊：

### 1. 编辑器扩展怎么接？（不想换掉 VS Code / JetBrains / Zed）

- **直接用 Antigravity IDE**：开箱自带 Tab 补全、`Cmd+I` / `Ctrl+I` 行内指令和侧栏 Agent，自动读取项目里的 `.agents/` 配置。
- **保留自己原有的编辑器**：通过 **`agy acp`**（Agent Client Protocol 标准 stdio 协议）把同一套 Antigravity 引擎挂进 VS Code、JetBrains、Zed 等主流编辑器；之前配好的 `~/.gemini/config/AGENTS.md`、Skills 和 MCP 全都能直接复用，不用在每个编辑器里重配一遍。

### 2. 浏览器自动化与扩展怎么选？

| 方案 | 适合做什么 | 隔离与安全边界 |
| :--- | :--- | :--- |
| **内置 `/browser` 命令** | 临时打开文档页、快速查看本地页面或报错信息 | 配合 Antigravity 2.0 设置里的 **Browser Allowlist** 限制可访问域名 |
| **Chrome DevTools MCP** | 可重复的前端验收：DOM 断言（`evaluate_script`）、控制台错误、网络 4xx/5xx、Lighthouse / Performance Trace | 需要干净无登录态环境时，给 `new_page` 传 `isolatedContext` 参数 |
| **会话标签组扩展（`browser-tab-group`）** | 防止 Agent 打开的调试页和自己日常 Chrome 标签混在一起 | 通过本地轻扩展自动按会话标题归入独立 Tab Group，验完统一关闭 |

如果你经常同时开多个 `agy` 会话操控浏览器、或者踩过懒加载图片误报、标签被串台抢占的坑，可以直接看这两篇实战拆解：
- [Antigravity IDE、浏览器扩展与主流编辑器插件指南](/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
- [多会话并行控 Chrome 不打架：标签归属隔离与桌面输入互斥](/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)

---

## 五、无头脚本 `agy -p` 还是 Python SDK？怎么选不返工

**一句话结论**：CI 流水线、单步代码审查、Git Hook 门禁优先用 **`agy -p --output-format json`**（零依赖、5 分钟上线）；只有当你需要在 Python 后端服务里**长生命周期托管会话、按步消费流式事件或动态注册内存级自定义工具**时，再上 `google-antigravity` Python SDK。

下面是一条在 CI 或定时脚本里最稳的 `agy -p` 模板（配合 `--output-format json` 和 `--print-timeout`，避免脚本无限挂死）：

```bash
# 无头单次执行：强制 JSON 输出 + 120 秒超时兜底 + 禁用斜杠命令展开
agy -p "检查 git diff 中的潜在空指针风险，返回风险列表" \
  --output-format json \
  --print-timeout 120s \
  --disable-slash-commands
```

什么时候才需要切到 Python SDK？满足下面任意一条再切换：
1. 要把 Agent 嵌入 FastAPI / 定时调度服务，持续复用会话上下文而不是每次冷启动进程；
2. 需要用代码精确控制 `CapabilitiesConfig` 权限边界，并实时流式处理 `thoughts` 与 `tool_calls`；
3. 需要把 Python 进程里的内存对象、数据库连接池直接暴露成 Agent 工具，不想再多维护一个独立 MCP 进程。

完整异步生命周期代码与避坑细节见 [Python SDK 开发与从 Claude Code 迁移指南](/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)。

---

## 六、已经习惯了 Claude Code，和 Google Antigravity（AGY）怎么对照？

**一句话结论**：两者的核心工程理念高度相通（都是 Rules + Skills + Hooks + MCP + Subagents），不需要二选一推倒重来；记住下面这张概念映射表，10 分钟就能丝滑双持或迁移。

| 能力维度 | Claude Code | Google Antigravity（AGY） | 迁移注意点 |
| :--- | :--- | :--- | :--- |
| **项目级指令文件** | `CLAUDE.md` | `AGENTS.md` / `GEMINI.md` / `.agents/rules/` | 把通用架构约定抽到 `AGENTS.md`，两套工具都能直接读 |
| **渐进加载能力包** | `.claude/skills/` | `.agents/skills/` 与 `~/.gemini/config/skills/` | `SKILL.md` 结构几乎一致，只需核对工具名差异 |
| **生命周期钩子** | `.claude/settings.json` (`hooks`) | `hooks.json`（支持事件拦截与覆写） | 详见 [双协议 Hooks 工程化隔离实战](/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) |
| **无头批处理** | `claude -p --output-format json` | `agy -p --output-format json` | 均支持 `stream-json` 与 `--json-schema` 结构化输出 |
| **多 Agent 编排** | Subagents / Agent Teams | Subagents + `/swarm` + `run_workflow`（Python 编排） | 复杂批量扇出任务直接用 `run_workflow` 代码编排更稳 |
| **定时与远程控制** | Scheduled Tasks / Remote Control | 2.0 Scheduled Tasks + `agy remote-control` | Linux 下可托管为 `systemd` 用户服务常驻 |

如果你正在评估两套工具的深度选型、配额分工以及同仓下 `AGENTS.md` + `CLAUDE.md` 共存，可以看这两篇配套专题。[Google Antigravity（AGY）vs Claude Code 实战选型与双工具协作指南](/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) 与 [一套规范驱动双工具：AGENTS.md、Skills 与 MCP 跨工具复用架构](/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) 已写全方案；想速查 Claude Code 报错可直接看 [Claude Code 高频故障排查 FAQ](/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/)，或翻阅本站的 [Claude Code 完整指南系列（32 篇）](/2026/03/12/ai-tools/claude-code-series-index/) 与 [Google Antigravity 实战系列（15 篇）](/2026/11/28/antigravity/antigravity-series-index/)。

---

## 七、排障自查清单（出问题时先按顺序跑这 4 步）

遇到 Agent 突然不按规则走、MCP 连不上、或者权限弹窗异常时，按下面 4 步排查能解决 90% 的问题：

1. **看上下文与加载状态**：在 TUI 里敲 `/context` 核对规则是否真被加载、Token 是否接近上限（超载了先带重点 `/compact` 或 `/fork`）。
2. **查权限与沙盒拦截**：确认是不是被终端沙盒拦掉了外网或目录外写操作；只对确实需要放行的单条命令授权，不要一上来就开 `--dangerously-skip-permissions`。
3. **查插件与 MCP 健康度**：在终端跑 `agy mcp list` 和 `agy plugin list`，确认目标服务没有被禁用或启动报错。
4. **先看版本与变更日志**：遇到新命令或行为变化，直接跑 `agy changelog` 查看最新变动，必要时执行 `agy update` 升级到最新稳定版。

这篇 FAQ 会随着 `agy` 版本演进持续维护。如果还没理清 CLI、2.0 桌面端、IDE 和 Python SDK 四入口怎么选，可以先看 [Google Antigravity（AGY）是什么？四入口选型与目录架构](/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)，再顺着 [Google Antigravity（AGY）入门到工程化 15 篇完整目录](/2026/11/28/antigravity/antigravity-series-index/) 按需查漏补缺。
