---
title: 从单机配置到跨机工程化：项目级极速门禁、三插件拆分与按需启停实战
date: 2026-12-01 10:45:00
updated: 2026-12-01 11:22:00
tags:
  - Antigravity
  - Gemini
  - 工程化实战
categories:
  - Antigravity 实战
series: antigravity-advanced
series_index: 6
description: 当 Antigravity CLI 同时跑在本机开发机、无桌面云主机和多个业务仓库时，如何用 <1s 增量 Stop 门禁与 transcriptPath 防死循环兜住代码质量，拆成三个原生插件并用一行 strip_keys 实现跨机按需启停，以及对配额监控 agy-usage 与只读 Sidecar 的实测评估与克制取舍。
cover: /img/antigravity/adv-06-cover.webp
---

前五篇把 `agyr` 启动器、MCP 懒加载、Chrome 多会话标签护栏，以及一套私有环境备份库都跑顺了。但把这套体系真正铺开到「**日常开发机 + 无桌面 Linux 云主机 + 多个并行业务仓**」之后，很快又冒出四个更偏向团队与多机治理的新问题：

1. **规范全靠“嘴说”总有漏网之鱼**：明明在 `AGENTS.md` 里写清了“博客禁止 `git add .`、禁止泄露本机路径和内网 IP、Go 代码提交前跑架构校验与 `gofmt`”，可一旦多会话赶工，Agent 还是偶尔直接结束回合、把带瑕疵的改动留给下一轮人肉兜底。
2. **全局配置一大坨，跨机同步开始打架**：开发机需要 Chrome DevTools MCP 和公司内网 Jira MCP，但无桌面云主机既没有浏览器也没有内网 VPN。以前所有 Hook、Skill 和 MCP 都堆在全局 `~/.gemini/config/hooks.json` 和 `mcp_config.json` 里，一同步就全量覆盖，每次在云主机还原完还得手工注释。
3. **重度跑任务时对配额消耗没有体感**：只看 `/usage` 瞬时余量很难判断当前任务烧配额有多快、还要多久触底；但又绝不想安装来路不明的闭源监控或持续消耗 token 的后台 Agent。
4. **想摸底官方 Sidecar 机制，又怕常驻空转**：Sidecar 能在后台监听会话，但到底适不适合 CLI 场景、怎么做到零 token 消耗，必须用最小样板实测而不是拍脑袋。

这篇记录我把整套 AGY 环境升级到「**项目级极速门禁 + 原生三插件拆分 + 跨机按需启停**」，并对**配额观测与 Sidecar 机制做实测评估与取舍**的完整过程和踩过的真坑。

<!-- more -->

![项目级质量门禁、三插件架构与跨机按需启停全景](/img/antigravity/adv-06-plugin-gate-architecture.webp)

---

## 一、项目级极速质量门禁：只查增量，绝不拖慢回合

在项目里落地 `.agents/hooks.json` 时，第一条铁律是**克制耗时**：`Stop` Hook 每次在 Agent 准备结束回答时都会触发，如果往里面塞全量单元测试或 `hexo generate`，每次对话结尾硬卡十几秒，不出三天你就会自己把它删掉。

因此我给两个高频仓库定下的死指标是：**只检查 `git status` 里的增量变更文件，总耗时压在 1 秒以内**。

### 1.1 博客仓双层防线（实测 36ms）

博客仓（Hexo + Butterfly）配置了 `PreToolUse` + `Stop` 两道轻量门禁，由同一个 `.agents/hooks/blog-guard.py` 分发：

- **`PreToolUse`（`run_command`）**：用 Python `shlex` 把命令行按 `;` / `&&` / `|` 拆成独立命令段，只检查真实执行的命令头与参数——精确拦截 `git add .` / `-A` / `--all`（防止把草稿或无关未跟踪文件一锅端暂存）和 `hexo server` / `npm run server`，同时避免把 `git commit -m "ban git add ."` 这种字符串误杀。
- **`Stop`（增量内容质检）**：只扫描当前有改动或未跟踪的 `source/_posts/**/*.md`，四项全查实测 **36ms**：
  1. 必填 frontmatter（`title`、`date`、`categories`）是否齐全；
  2. 是否误用了当前主题不兼容的短代码标签；
  3. 脱敏红线扫描（本机真实家目录路径、私有网段 IP、明文 Token / 私钥块）；
  4. 正文与 `cover:` 引用的本地 `/img/...` 文件是否真实存在于 `source/` 目录。

### 1.2 业务代码仓增量路由（四项全跑 < 0.9s）

在 Go + TypeScript + Protobuf 混合仓库里，`.agents/hooks/opc-quality-gate.py` 先通过 `git status --porcelain=v1 -uall` 按文件类型分流，**改了哪类文件才触发对应检查**：

| 变更文件类型 | 触发检查 | 实测耗时 |
| :--- | :--- | :---: |
| `*.go`（排除生成物） | `scripts/check-architecture.py` + `gofmt -l` | ~30ms |
| `frontend/**/*.{ts,tsx}`（排除生成物） | `pnpm --dir frontend typecheck` | ~390ms |
| `proto/**`、`buf*.yaml` | 协议生成物一致性检查 `check-generated` | ~430ms |

### 1.3 踩出的核心大坑：`Stop` Hook 为什么连撞 10 次死循环？

写完门禁脚本并跑通单测后，我起了一个全新的 `agy -p` 会话故意制造违规场景做端到端测试。结果瞬间翻车：**`Stop` Hook 返回 `{"decision": "continue", "reason": "..."}` 之后，即使我们在代码里判断了 `payload.get("continuationActive")`，Agent 在当前版本 CLI 下依然连撞了 10 次拦截，直到触发 `MAX_FORCED_INVOCATIONS` 才强行退出！**

同时还暴露了第二个现实问题：多终端并行开发时，仓库里常常挂着隔壁会话未提交的脏文件。如果本会话只是做一次纯只读问答（根本没改任何文件），`Stop` Hook 扫到 `git status` 里有别人的半成品就拦截当前会话，体验会非常糟糕。

**根治方案：读 `transcriptPath` 尾部，一次解决“死循环”和“只读误拦”两个问题。**

`Stop` Hook 收到的 stdin payload 里带有 `transcriptPath`，指向当前会话的 JSONL 对话日志。我们只读取文件末尾 256 KB，倒序扫到最近一条 `USER_INPUT`（即本轮对话起点）：

1. 如果本轮已经出现过 `SYSTEM_MESSAGE` 包含 `"Stop hook blocked termination:"`，说明本轮已经拦截提醒过一次，直接放行——**硬性保证每轮最多拦截 1 次，彻底杜绝死循环**；
2. 如果本轮所有 `PLANNER_RESPONSE.tool_calls` 里没有任何写操作工具（`write_file`、`edit_file`、`run_command` 等），说明这是一次纯只读问答，即使工作区里有别的会话留下的脏文件也直接放行，零误报。

核心逻辑不到 45 行，可直接复用：

```python
MUTATING_TOOLS = {
    "write_file", "edit_file", "run_command",
    "write_to_file", "replace_file_content",
    "multi_replace_file_content", "multi_edit",
}

def inspect_current_turn(payload: dict) -> tuple[bool, bool, bool]:
    """返回 (has_transcript, already_blocked_this_turn, has_mutating_tool)."""
    raw = str(payload.get("transcriptPath") or payload.get("transcript_path") or "").strip()
    tp = Path(raw) if raw else None
    if not tp or not tp.is_file():
        return False, False, True

    size = tp.stat().st_size
    with tp.open("rb") as f:
        if size > 262144:
            f.seek(size - 262144)
            f.readline()  # 对齐下一条完整 JSON 行
        chunk = f.read().decode("utf-8", errors="ignore")

    already_blocked = False
    has_mutating = False
    saw_user_input = False
    for line in reversed(chunk.splitlines()):
        try:
            rec = json.loads(line)
        except ValueError:
            continue
        rec_type = rec.get("type")
        if rec_type == "USER_INPUT":
            saw_user_input = True
            break
        if rec_type == "SYSTEM_MESSAGE":
            if "Stop hook blocked termination:" in str(rec.get("content") or ""):
                already_blocked = True
        elif rec_type == "PLANNER_RESPONSE":
            for tc in rec.get("tool_calls") or []:
                if isinstance(tc, dict) and tc.get("name") in MUTATING_TOOLS:
                    has_mutating = True

    return True, already_blocked, (has_mutating if saw_user_input else True)
```

改完后重新做全新会话 E2E 验证：
- 故意写坏一篇文章 → 精确拦截 **1 次**，没有进入循环；
- 仓库里挂着并行脏改动时发起只读提问 → 5 秒直通放行，0 误拦。

---

## 二、先做 5 秒探针实验，再把全局配置拆成三个原生插件

理顺项目级门禁后，下一个痛点就是全局 `~/.gemini/config/` 的“大杂烩”：Hook、Skill、MCP 全混在顶层配置文件里，想在无桌面云主机上关掉 Chrome 和 Jira，只能手动改 JSON，下次同步又被覆盖。

AGY 原生支持目录式插件（`~/.gemini/config/plugins/<plugin-name>/`），每个插件自带 `plugin.json`、`hooks.json`、`mcp_config.json` 和 `skills/`，并且可以用 `agy plugin enable/disable <name>` 一键开关。

### 2.1 动手拆之前，先用临时探针确认两个隐蔽行为

在重构前，我专门建了一个临时最小探针插件，用真实 `agy -p` 会话实测了两件事（验证完立刻删除），直接省下后面至少两小时排查：

1. **插件 MCP 启动时的工作目录就是插件根目录**：在 `mcp_config.json` 里直接写 `"args": ["./bin/mcp-lazy-proxy.py", ...]` 就能跑通，不再需要硬编码 `/home/<user>` 或依赖备份脚本做占位符替换。顺手给 `mcp-lazy-proxy.py` 补上 `os.path.expanduser`（展开命令、参数与 `MEMORY_FILE_PATH` 中的 `~`），整套插件目录做到 **0 硬编码路径、0 模板替换**。
2. **插件 MCP 服务器名会自动加上 `<plugin>_` 命名空间前缀，但工具名不加前缀**：例如 `hippo-desktop-chrome` 插件里声明的 `chrome-devtools`，加载到会话后变成 `hippo-desktop-chrome_chrome-devtools`（而 `click`、`new_page` 等工具名保持不变）。

> 第二条发现直接抓出了一个必踩的坑：[第 5 篇](/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) 里点亮 `🟠` 状态灯的 `ui-action-state.py` 原本用精确匹配 `server == "chrome-devtools"`，迁入插件后如果不改成包含匹配 `"chrome-devtools" in server or "chrome_devtools" in server`，橙灯就会彻底失效！

### 2.2 按“运行环境边界”一分为三

拆分插件最忌讳按“文件类型”拆（比如把所有 Hook 塞一个包、所有 MCP 塞另一个包），那样跨机时依然没法按场景开关。正确姿势是**按运行环境边界拆，每个插件内聚自己的 Hook + MCP + Skill**：

| 插件名 | 适用环境 | 内聚能力 | 云主机状态 |
| :--- | :--- | :--- | :---: |
| **`hippo-core`** | 全平台通用 | `deny-docker`、`title-waiting-choice`、`session-context-snapshot`、`context7` & `memory` 懒加载 MCP、`sub` Skill | ✅ 启用 |
| **`hippo-desktop-chrome`** | 仅桌面开发机 | `chrome-devtools` 双向防越权懒加载代理、`browser-tab-group` Skill + 辅助脚本、`title-ui-action`（`🟠` 状态灯 Hook） | ⛔ `disable` |
| **`hippo-work-jira`** | 仅内网办公机 | `jira-internal` 懒加载 MCP 代理 | ⛔ `disable` |

迁移完成后，把旧的全局 `~/.gemini/config/hooks.json` 清空为 `{}`、`~/.gemini/config/mcp_config.json` 清空为 `{"mcpServers": {}}`，并用官方严格校验逐个验收：

```bash
agy plugin validate --strict ~/.gemini/config/plugins/hippo-core
agy plugin validate --strict ~/.gemini/config/plugins/hippo-desktop-chrome
agy plugin validate --strict ~/.gemini/config/plugins/hippo-work-jira
```

（小提示：`--strict` 模式要求 `plugin.json` 的 `name` 必须是 kebab-case 且显式声明 `version` 字段，三套插件全部做到 0 error / 0 warning。）

### 2.3 平滑迁移小技巧：给旧终端留一层过渡 shim

实操迁移时我还踩到一个很真实的坑：**已经打开的老 `agy` 终端在启动时缓存了旧版 `hooks.json` 的绝对路径**。如果你在迁移完顺手删掉旧的 `~/.gemini/config/hooks/deny-docker-agy.py`，还开着没重启的老终端下一秒执行 `run_command` 就会因为找不到 Hook 脚本而报错。

解法非常轻巧：先在本地 `~/.gemini/config/hooks/` 留 3 个不到 10 行的 `os.execv` 转发脚本（**不加入备份 `manifest.json`**），把老会话的调用静默转发到新插件目录；等所有旧终端自然退出重启后，再把这 3 个本地 shim 一删了之。

---

## 三、跨机按需启停：一行 `strip_keys` 让云主机永久记住 `disable`

拆成三个插件后，在私有环境备份库（参见[第 4 篇](/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)）里只需要改**一行配置**，就能打通跨机差异化启停。

AGY 执行 `agy plugin disable <name>` 时，会把各插件的开关记录在 `~/.gemini/config/config.json` 的顶层 `plugins` 字段里。我们在备份工具 `manifest.json` 中把 `"plugins"` 加入 `config.json` 的 `strip_keys`（和本机专属的 `cliRemoteControlHostname` 并列）：

```json
{
  "id": "gemini-config-json",
  "type": "file",
  "source": ".gemini/config/config.json",
  "repo": "files/agy/gemini/config/config.json",
  "templated": true,
  "mode": "0600",
  "strip_keys": [
    "plugins",
    "userSettings.cliRemoteControlHostname",
    "userSettings.remoteControlHostname"
  ]
}
```

这样备份与恢复链路就自然分流了：

{% mermaid %}
flowchart LR
    REPO["私有备份仓 (3 套插件全量同源同步)<br/>manifest.json: strip_keys += plugins"] --> DEV["开发机 (Desktop)<br/>plugins 全部保持启用"]
    REPO --> CLOUD["无桌面云主机 (Linux)<br/>agy plugin disable chrome & jira"]
    CLOUD --> PULL["每晚 sync.py pull 自动还原<br/>保留本机 plugins 与 hostname"]
    PULL --> VERIFY["新会话仅加载 hippo-core<br/>无多余 MCP / 无桌面 Hook 报错"]
{% endmermaid %}

在无桌面云主机实测验证了完整闭环：
1. 拉取三插件并跑过 `agy plugin validate --strict`；
2. 执行 `agy plugin disable hippo-desktop-chrome` 和 `agy plugin disable hippo-work-jira`；
3. 再次运行 `sync.py restore`（模拟夜间定时拉取），确认 `config.json` 里的 `plugins` 停用记录与云主机 `cliRemoteControlHostname` 完好无损；
4. 起全新 `agy` 会话实测：仅加载 `hippo-core_context7`、`hippo-core_memory` 与 `sub` Skill，`docker ps` 正常被 `deny-docker` 拦截，`memory` MCP 检索正常，完全不加载 Chrome 和 Jira。

---

## 四、配额观测与 Sidecar 实测评估：知道什么时候该克制

把门禁和插件理顺后，我还顺手实测了两个社区与官方热门方向：**配额消耗监控（`agy-usage`）**和 **Sidecar 后台常驻进程**。这两块最容易走弯路——实测跑通之后，我的最终结论反而非常克制：**两者都不留后台常驻**。

### 4.1 `agy-usage`：审完源码、跑通定时采样后，为什么我最终卸载了它？

社区的开源 Rust 工具 `agy-usage` 可以跟踪各个模型桶的配额余量、计算消耗速率（`Rate/h`）并生成纯本地 HTML 仪表盘。上手前我先逐行审了一遍源码和 `Cargo.toml`：
- **零额外网络库**：不发起外部 HTTP 请求，只调用本机 `agy -p /usage --output-format json`；
- **纯本地落盘**：采样数据以 JSONL 存在 `~/.local/share/agy-usage/samples.jsonl`，生成的 HTML 仪表盘内置离线图表脚本。

校验发布包 SHA-256 并安装后，我把 `agy-usage install-timer`（每 5 分钟一次的用户级 `systemd` 定时器）、TUI 面板（`agy-usage show --once`）和离线报告（`agy-usage html`）完整跑通了一遍。

> **Ubuntu 22.04 小踩坑记录**：官方预编译二进制在 GLIBC 2.35 上运行时会在 stderr 打印一行 `weak version 'GLIBC_2.39' not found`，这是无害的弱符号提示，所有子命令和 `agy-usage.service` 均返回 exit 0 且正常落盘（实测 `collected 4 buckets`）。

但真正跑起来后，冷静反问了自己一个问题：
- `agy-usage` 并不常驻在当前终端界面里，后台每 5 分钟拉起一次 `agy -p /usage`（单次约 1.9s CPU）唯一的价值，是为了攒连续曲线和 `Rate/h` 耗尽预测；
- 而我日常只在乎“当前还剩多少余量”，在会话里直接敲原生 `/usage` 甚至更快，完全不需要一个后台轮询任务替我攒历史报表。

想清楚这点后，果断执行 `agy-usage uninstall-timer` 并卸载清理二进制与数据目录，回归原生 `/usage`——**如果你确实需要画周/月配额趋势曲线或接入 Waybar/tmux 状态栏，它是个干净安全的好工具；如果只是偶尔看一眼余量，没必要留后台轮询。**

### 4.2 只读 Sidecar 样板：跑通全链路后保持默认停用

为了摸清 AGY 官方 Sidecar 规范，我在本机建了一个最小只读样板 `~/.gemini/config/sidecars/<demo>/sidecar.json`，通过环境变量 `ANTIGRAVITY_AGENTAPI_EXE` 调 `agy agentapi get-conversation-metadata` 读取本机 Language Server 的会话元数据——全程 **0 LLM token 消耗**，单次实测 `agentapi_ok: true`。

但实测也验证了它的清晰边界：**`agy -p` 命令行非交互模式并不会自动拉起后台 Sidecar，常驻 Sidecar 的主战场是 Antigravity 2.0 桌面端**。因此跑通验证后，同样从 `config.json` 取消启用，并且不纳入私有备份仓、不推到云主机——没有真实常驻需求前，绝不让后台多跑一个空转进程。

---

## 五、上线验收清单

整套升级跑完后，按“命令级真凭实据”逐项打钩：

- [x] **项目级门禁**：博客仓 `PreToolUse` 精确拦截 `git add .`，`Stop` 增量质检 36ms；代码仓 4 项增量检查 < 0.9s；`transcriptPath` 扫描将拦截上限锁死为每轮 1 次，纯只读问答 0 误拦；
- [x] **三插件重构**：`hippo-core`、`hippo-desktop-chrome`、`hippo-work-jira` 全部通过 `agy plugin validate --strict`（0 警告），旧全局 `hooks.json` 与 `mcp_config.json` 清空，全新会话 0 重复加载；
- [x] **跨机按需启停**：`manifest.json` 加上 `"plugins"` 到 `strip_keys` 后，云主机 `disable` 桌面与内网两套插件，重跑 `sync.py pull/restore` 开关持久化无回退；
- [x] **克制评估与零空转**：`agy-usage` 审源码并跑通全链路后因非刚需已彻底卸载清理，只读 Sidecar 样板跑通后默认停用且不推云主机，后台零多余轮询进程。

---

## 小结

从第 1 篇的单个启动脚本走到第 6 篇，这套 Antigravity 工程化体系终于从“单机顺手”进化到了“多仓、多机可治理”：

- **仓库级规范交给 `<1s` 的 `.agents/hooks.json`**，用 `transcriptPath` 兜底防死循环和只读误拦；
- **个人通用能力按运行环境拆成独立原生插件**，告别巨石配置和家目录硬编码；
- **多机差异收口到 `strip_keys` 与 `agy plugin disable`**，一份备份仓同时伺候桌面开发机和无桌面云主机；
- **对一切后台常驻组件保持克制**：先审源码、实测边界，没有真实高频刚需就果断停用或卸载，不为了“折腾完整”给机器塞满无意义的后台任务。

---

## 系列导航

- 上一篇：[多会话并行控 Chrome 不打架：标签归属隔离、桌面输入互斥与第六色状态灯实战](/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)
- 目录：[Google Antigravity（AGY）工程化实战 · 目录](/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 基础系列：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
