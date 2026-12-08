---
title: Claude Code 高频故障排查 FAQ：认证、MCP、Hooks 与上下文速查
date: 2026-12-08 13:30:00
updated: 2026-12-08 13:30:00
tags:
  - Claude Code
  - 工程化实战
  - 工作流与入门
categories:
  - AI 工具系列
description: Claude Code 6 类高频故障速查：401 认证与代理冲突、上下文爆满止血、MCP 断连与 stdout 污染、Hooks 不触发或死循环、权限弹窗配置，以及 Subagents 并行避坑。
cover: /img/ai-tools/claude-code-faq-cover.webp
---

日常高强度用 **Claude Code** 改仓库，真正拖慢节奏的往往不是写代码本身，而是中途冒出来的六类故障：登录 401、长对话失忆、MCP 断连、Hook 失效或死循环、权限弹窗刷屏，以及并发改脏文件。

这篇不讲基础入门，只留**症状 → 结论 → 可复制命令**的排障速查表。出问题先按下面这张路由表 30 秒定位归属，想看底层原理再点每节末尾的深度链接。

<!-- more -->

---

## 一、拿到报错怎么 30 秒定位归属？

先别急着重装或删配置目录。遇到异常先跑 `claude doctor`，再按表象直接跳到对应章节排查：

| 现场表象 | 先跑哪条命令 | 直接跳哪一节 |
| :--- | :--- | :--- |
| 启动卡死、401/403、命令找不到 | `claude doctor` + `env \| grep -iE 'ANTHROPIC\|PROXY'` | 第二节：认证与网络 |
| 回答变笨、忘规则、Token 飙升 | 会话内执行 `/context` 与 `/cost` | 第三节：上下文止血 |
| MCP 报 `Connection closed` 或启动极慢 | `claude mcp list` + 脱离客户端直跑服务端 | 第四节：MCP 排障 |
| Hook 没拦住命令，或 Stop 无限重试 | `claude --debug` + 管道回放 JSON 测退出码 | 第五节：Hooks 排查 |
| 每步弹审批、沙盒误拦、Bash 卡住 | 检查 `settings.json` 的 `allow`/`deny` 规则 | 第六节：权限与沙盒 |
| 多任务并行改崩同一个文件 | 核对 Subagent 文件边界或 worktree 隔离 | 第七节：并发与选型 |

---

## 二、安装、登录认证与代理报错怎么排查？

**一句话结论**：九成 401/403 故障不是账号坏了，而是 Shell 残留的 `ANTHROPIC_API_KEY`、`ANTHROPIC_BASE_URL` 或失效代理覆盖了 OAuth 登录态。

很多人刚登录完 Pro/Max 订阅，终端里却还在报余额不足或 401。根因在于 `.bashrc` 或 `.zshrc` 里曾 export 过旧 API Key，而环境变量优先级高于交互式登录凭据。

```bash
# 1. 运行内置体检（核对安装路径、认证方式与更新通道）
claude doctor

# 2. 检查当前 Shell 是否残留冲突环境变量
env | grep -iE 'ANTHROPIC|CLAUDE|HTTP_PROXY|HTTPS_PROXY|NO_PROXY'

# 3. 剥离变量做最小复现测试（正常应直接返回 pong 且退出码为 0）
env -u ANTHROPIC_API_KEY -u ANTHROPIC_BASE_URL claude -p "ping"

# 4. 打开调试日志，确认请求实际发往哪个端点
claude --debug
```

| 常见症状 | 高概率根因 | 最快修复动作 |
| :--- | :--- | :--- |
| `401 Unauthorized` / API Key 无效 | 旧 `ANTHROPIC_API_KEY` 覆盖 OAuth | `unset ANTHROPIC_API_KEY` 后重跑 `/login` |
| 一直转圈或 `ETIMEDOUT` / `ECONNRESET` | 终端未走代理，或代理端口失效 | 跑 `curl -I https://api.anthropic.com` 核对代理 |
| `command not found: claude` | 安装目录未进 `PATH` 或多版本冲突 | `which -a claude` 清理残留并保留单一路径 |
| 企业内网 TLS 证书校验失败 | 代理抓包替换了证书 | 配 `NODE_EXTRA_CA_CERTS`，绝不关闭全局 TLS 校验 |

完整 CLI 参数与环境排障可对照 [精读官方文档：故障排除](/2026/03/05/ai-tools/official-docs/troubleshooting/) 与 [Claude Code CLI 实战速查手册](/2026/04/03/ai-tools/claude-code-cli-cheatsheet/)。

---

## 三、上下文爆满、反复失忆与 Token 暴涨怎么止血？

**一句话结论**：上下文超过 60%–70% 模型就会明显掉智。`CLAUDE.md` 保持精简，切任务立刻 `/clear`，同任务长对话提前带重点 `/compact`。

别迷信 200K/1M 窗口就什么都往里倒。实战里真正烧干预算的通常是三样东西：几千行未截断的测试堆栈、动辄几百行的百科式 `CLAUDE.md`，以及挂了一堆全量展开 Schema 的 MCP Server。

```bash
# 交互会话内随时体检占比与费用
/context     # 查看系统提示、MCP、Rules、历史消息各自占比
/cost        # 查看本会话累计 Token 消耗

# 同任务切阶段时，带明确保留项压缩上下文
/compact 保留已完成文件清单、当前架构决策与待修的 2 个单测，丢弃历史日志

# 换到无关新需求时直接清场，比 /compact 更干净省钱
/clear
```

{% note info %}
日常控预算记住三条线即可：第一，`CLAUDE.md` 只留构建命令、红线和目录索引，详细 SOP 拆进按需加载的 `SKILL.md`（见 [写好 CLAUDE.md 的 7 个反模式](/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/)）；第二，跑测试或查日志时加 `| tail -n 80` 截断噪音；第三，跨十几个文件的只读调研甩给 Subagent 返回摘要，别把源码全倒进主会话。
{% endnote %}

更多长任务预警信号见 [上下文爆了怎么办：Claude Code 长任务生存指南](/2026/04/07/ai-tools/claude-code-pitfalls-context-management/)。

---

## 四、MCP Server 连不上、启动超时或污染上下文怎么办？

**一句话结论**：本地 `stdio` MCP 最常见的死因是服务端往 `stdout` 打了非 JSON 日志，或非登录 Shell 找不到 `node`/`npx` 路径。

MCP（Model Context Protocol，模型上下文协议）的 `stdio` 通道把 `stdout` 严格留给 JSON-RPC 帧。哪怕脚本启动时只多打了一句 `console.log("ready")`，客户端解析就会直接断开。

```bash
# 1. 查看所有已配置 MCP Server 的作用域与健康状态
claude mcp list

# 2. 查看单个 Server 的实际启动命令与环境变量
claude mcp get <server-name>

# 3. 脱离客户端直跑服务端，验证 stdout 是否纯净（应静默等待 stdin）
<your-mcp-command> <args> 2>/tmp/mcp-stderr.log
```

| 报错现象 | 典型原因 | 解决方式 |
| :--- | :--- | :--- |
| `Connection closed` / `Failed to parse JSON` | 服务端往 `stdout` 打日志，或 `.bashrc` 输出欢迎语 | 诊断日志改写 `stderr`，启动命令用绝对路径绕开交互 Shell |
| `ENOENT` / 找不到 `npx` 或 `node` | NVM/fnm 路径在非登录 Shell 下未加载 | 在 `.mcp.json` 写绝对路径，或套轻量 wrapper 补 `PATH` |
| 项目 `.mcp.json` 配了却不生效 | 项目级 MCP 首次需要显式信任批准 | 启动时确认审批，或核对 `settings.json` 白名单设置 |
| 一开会话就占 2 万 Token 或弹起容器 | 全局挂载过多重型 MCP 且冷启动拉起进程 | 按项目按需挂载，或前置一层懒加载 stdio 代理 |

MCP 作用域规范见 [精读官方文档：通过 MCP 将 Claude Code 连接到工具](/2026/03/18/ai-tools/official-docs/mcp/)；懒加载代理实现见 [MCP 懒加载代理实战](/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)。

---

## 五、Hooks 不触发、静默失效或陷入死循环怎么修？

**一句话结论**：Hooks 排障只盯四点——`matcher` 大小写、退出码（`0` 放行 / `2` 硬阻断）、`stop_hook_active` 防重入，以及单次耗时是否压在 1 秒内。

排查 Hook 最稳的方式不是反复跟 Agent 对话碰运气，而是直接用管道喂一段模拟 JSON 负载离线跑脚本，先看真实退出码和 `stderr`：

```bash
# 1. 调试模式观察 Hook 匹配与执行结果
claude --debug

# 2. 离线构造 stdin JSON 回放测试 Hook 脚本
echo '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"rm -rf /tmp/demo"}}' \
  | python3 .claude/hooks/guard.py
echo "exit_code=$?"
# 预期结果：命中阻断时 stderr 打印原因且输出 exit_code=2；放行时输出 exit_code=0
```

写生产级 Hook 容易踩的坑主要集中在四个地方。首先是 `matcher` 严格区分大小写，拦截命令要写 `Bash`、`Edit`、`Write`，写成小写 `bash` 会直接跳过，配完建议用 `/hooks` 核对加载列表。其次是退出码语义：`exit 0` 放行，`exit 2` 才会硬阻断并把 `stderr` 原因回喂给模型；如果脚本自己语法报错返回 `exit 1`，系统往往只记为非阻断错误并继续执行，表面看就像“静默没拦住”。

另外两个线上高发雷区是死循环和卡顿。`Stop` Hook 必须读取输入 JSON 中的 `stop_hook_active` 字段——为 `true` 时说明已是上一轮拦截后的重试，必须放行或限次，否则 lint 修不好就会永久锁死。同时，同步 Hook 只应对 `git diff` 改动到的文件做 `<1s` 增量检查，绝不要在每次 `PostToolUse` 里跑全仓构建。

协议字段见 [精读官方文档：Hooks 参考](/2026/03/27/ai-tools/official-docs/hooks/)，生产案例见 [用 Hooks 保卫你的 Claude Code 工作流](/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/)。

---

## 六、权限弹窗刷屏、沙盒误拦或命令卡住怎么配？

**一句话结论**：不要为了图省事在宿主机全程开 `--dangerously-skip-permissions`；用 `settings.json` 把只读/单测放进 `allow`，把破坏性操作锁进 `deny` 才稳妥。

下面这份最小权限模板可以直接放到 `~/.claude/settings.json` 或项目级 `.claude/settings.json`，既能消除日常 90% 的重复弹窗，也能兜住删库和读密钥的底线：

```json
{
  "permissions": {
    "allow": [
      "Bash(git status)",
      "Bash(git diff *)",
      "Bash(git log *)",
      "Bash(npm test *)",
      "Bash(npm run build)",
      "Bash(pytest *)"
    ],
    "deny": [
      "Bash(rm -rf /*)",
      "Bash(git push --force *)",
      "Bash(git reset --hard *)",
      "Read(.env*)",
      "Read(**/*secret*)"
    ]
  }
}
```

{% note warning %}
注意两处边界：第一，`permissions.allow/deny` 中的通配符前留空格（如 `git diff *`）才能守住词边界，且它属于前缀匹配，要防管道或 `bash -c` 绕过仍需叠加 `PreToolUse` Hook 或沙盒。第二，命令看似“卡死”往往不是权限没过，而是触发了交互式分页器或常驻服务（如未带 `--no-pager` 的 `git log` 或前台 `npm run dev`），在规则里强制非交互参数即可避免超时。
{% endnote %}

规则优先级见 [精读官方文档：Claude Code 设置](/2026/03/17/ai-tools/official-docs/settings/)，人机边界划分见 [什么时候该信任 Claude Code，什么时候自己来](/2026/04/07/ai-tools/claude-code-mindset-trust/)。

---

## 七、Subagents 并行改崩文件怎么办？何时该搭配 Antigravity？

**一句话结论**：多个写型 Subagents 共享同一工作目录必然互相踩脏；并行写代码必须划清不重叠的文件边界或开独立 git worktree 隔离，涉及原生浏览器控制或长时多 Agent 编排时直接搭配 Google Antigravity（AGY）。

| 场景需求 | 推荐方案 | 避坑要点 |
| :--- | :--- | :--- |
| 多模块只读调研 / 代码审计 | Claude Code 只读 Subagents | 收窄子代理工具集为只读，只回传结构化结论 |
| 并行改动多个独立模块 | 明确文件所有权，或启用独立 worktree | 绝不让两个写型 Subagent 同时改同一份锁文件或配置 |
| 浏览器自动化、`/swarm` 协作板、定时任务 | 搭配 Google Antigravity（AGY） | 复用同一套 `AGENTS.md`、Skills 与双协议 Hooks |

同时使用两款工具时，可直接对照这三篇配套文档：
- 对标 FAQ：[Google Antigravity（AGY）实战 FAQ：安装、/fork 与浏览器扩展避坑速查](/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 选型指南：[Google Antigravity（AGY）vs Claude Code 实战选型与双工具协作指南](/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- 跨工具架构：[一套规范驱动双工具：AGENTS.md、Skills 与 MCP 跨工具复用架构](/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)

---

## 总结：5 条故障急救自检清单

下次 Claude Code 不对劲，按顺序跑完这 5 条，绝大多数现场问题 1 分钟内就能定位：

1. `claude doctor` 查安装、认证与环境警告；
2. `env | grep -iE 'ANTHROPIC|CLAUDE|PROXY'` 排变量覆写；
3. `/context` 配合 `/compact` 或 `/clear` 给上下文止血；
4. `claude mcp list` 查 MCP 连接状态与 `stdout` 污染；
5. `claude --debug` 看 Hook 匹配、退出码与事件流。

想按体系补全实战方法论，回到 [Claude Code 实战进阶 · 目录](/2026/04/07/ai-tools/claude-code-advanced-series-index/) 或 [Claude Code 从入门到上手 · 目录](/2026/03/12/ai-tools/claude-code-series-index/) 按需查阅即可。
