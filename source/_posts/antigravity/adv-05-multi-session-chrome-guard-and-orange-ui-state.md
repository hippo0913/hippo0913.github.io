---
title: 多会话并行控 Chrome 不打架：标签归属隔离、桌面输入互斥与第六色状态灯实战
date: 2026-11-30 16:55:00
updated: 2026-11-30 16:55:00
tags:
  - Antigravity
  - Gemini
  - 工程化实战
categories:
  - Antigravity 实战
series: antigravity-advanced
series_index: 5
description: 多个 agy 会话同时操作共用 Chrome 或桌面键鼠时，怎么防止互关标签页、抢窗口焦点、键鼠打架？拆解基于 CDP targetId 的双向 MCP 代理护栏、物理桌面输入租约互斥锁，以及带 15 秒防闪烁保持窗的 🟠 第六色终端标题状态。
cover: /img/antigravity/adv-05-cover.webp
---

前几篇把 `agyr`、五色标题通知和 Chrome MCP 懒加载都跑顺之后，新的幸福烦恼很快出现了：**现在我经常同时开着三四个终端分屏，让多个 `agy` 会话并行干活。**

只要它们各自老老实实改代码，一切相安无事；可一旦其中两个会话同时开始控浏览器，或者某个会话调了 `xdotool` / `wmctrl` 动桌面，麻烦立刻找上门：

1. **互踩标签页**：所有会话共用同一个调试 Chrome 实例（`127.0.0.1:9223`），会话 B 一不留神就可能点错、跳转甚至关掉会话 A 正在调试的页面。
2. **狂抢窗口焦点**：后台会话突然调一个 `select_page(bringToFront=true)`，Chrome 窗口直接弹到屏幕最前面，打断你手头敲字。
3. **看不出谁在动界面**：终端标题栏的五色状态灯（🔴/🔵/🟡/🟣/🟢）里，跑代码和控界面全都是 `🟣`，余光扫过去根本分不清哪个分屏正在动我的浏览器或桌面。

这篇记录我把多会话浏览器/桌面并发控制补齐的完整过程：不牺牲多会话并行效率，用**双向 MCP 代理做标签归属硬隔离**、用**词法级 Hook 给物理键鼠上租约互斥锁**，并给终端标题栏加上带 **15 秒防闪烁保持窗**的第 6 色状态灯 **`🟠`**。

<!-- more -->

![多会话 Chrome 标签归属隔离、物理桌面互斥锁与第六色状态灯架构](/img/antigravity/adv-05-chrome-guard-architecture.webp)

---

## 一、先定边界：为什么不给 Chrome 上全局互斥锁？

动手之前先拆了一遍三种备选方案的利弊，差别很直观：

| 方案 | 核心做法 | 优点 | 致命短板 |
| :--- | :--- | :--- | :--- |
| **全局 Chrome 互斥锁** | 在 Hook 里加文件锁，同一时间只允许一个会话调 Chrome MCP | 实现最简单 | A 会话跑长链路页面调试时，B 会话直接被卡死，极易撞上 Hook 超时 |
| **每会话独立 Chrome 实例** | 每个会话动态分配调试端口和独立 Profile | 隔离最彻底 | 登录态（Cookie）全丢、内存成倍暴涨，[第 2 篇](/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)的标签归组扩展也失去意义 |
| **分层并发防护（最终采用）** | **Chrome 走共享实例 + 代理层标签归属护栏 + 防抢焦点；物理键鼠走跨会话租约互斥锁** | 保留共享登录态、多会话真并行、互不误操作、零额外内存 | 需要把懒加载脚本升级为双向 JSON-RPC 代理 |

背后的原则很简单：**能按资源粒度隔离的（浏览器标签页），坚决并行隔离；天生全局唯一的物理资源（鼠标、键盘、窗口焦点），才老老实实串行加锁。**

---

## 二、翻完 `chrome-devtools-mcp` 源码，躲过 `pageId` 最大的坑

一开始我差点想偷懒：既然 `chrome-devtools-mcp` 里 `click`、`navigate_page`、`close_page` 都要显式传 `pageId`，而且我已经开了 `--backgroundNewPages`，那直接把 `pageId` 记到共享锁文件里不就完了？

顺手翻了一遍 `chrome-devtools-mcp`（v1.14.0）的 `McpContext.js` 源码，瞬间一身冷汗——**`pageId` 根本不是全局 ID，而是每个 MCP 子进程自己从 1 开始独立递增的局部计数器（`let nextPageId = 1`）！**

这意味着：
- 会话 A 和会话 B 各自拉起一个 `chrome-devtools-mcp` 子进程；
- 会话 A 眼里的 `pageId: 2` 可能是后台管理页，会话 B 眼里的 `pageId: 2` 可能是文档页；
- 如果拿局部 `pageId` 直接做跨进程归属登记，防线不仅无效，还会精准误杀。

真正跨进程唯一且稳定的标识，是 Chrome **CDP**（Chrome DevTools Protocol，Chrome 底层调试协议）的 `GET http://127.0.0.1:9223/json/list` 返回的 **`targetId`**。因此跨会话隔离必须做一层映射：**每个代理进程在内存里维护 `local_page_id ↔ targetId`，磁盘共享锁文件只存全局 `targetId → owner_pid`**。

---

## 三、把懒加载脚本升级成双向 MCP 代理

[第 2 篇](/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)里的 `~/.gemini/bin/chrome-devtools-mcp-lazy.py` 原本只是个单向 stdin 转发器（拦截首次 `tools/call` 时拉起 Chrome，stdout 直接继承透传）。为了拿到 MCP 响应里的页面列表并做越权拦截，我把它升级成了**双向 JSON-RPC stdio 代理**（主线程读 stdin、后台线程 `pump_stdout` 读子进程 stdout）。

多会话并发护栏的完整交互流程如下：

{% mermaid %}
sequenceDiagram
    participant A as AGY 会话 A (代理 PID 101)
    participant B as AGY 会话 B (代理 PID 202)
    participant REG as .tab-owners.json (flock)
    participant CDP as Chrome CDP /json/list

    A->>CDP: 调用 new_page 前拍快照 before_ids
    A->>CDP: 新建标签页完成后取差集 → targetId=T1
    A->>REG: 加文件锁认领 T1 → owner_pid=101
    B->>CDP: list_pages 获取页面并映射 local_id ↔ targetId
    B->>REG: 查询归属并清理已死 PID / 已关闭标签
    Note over B: 给响应追加标注：<br/>T1 [owned by another active session - DO NOT TOUCH]
    B->>B: 若模型仍尝试 click/close T1 → 代理直接短路返回 isError: true
    Note over B: 底层 Chrome MCP 收到的越权调用为 0
{% endmermaid %}

核心拆成 4 个细节，全部用 Python 标准库实现（Linux/macOS 走 `fcntl.flock`，Windows 自动切 `msvcrt.locking`）：

### 1. 文件锁归属表 + 自动清理防僵尸锁

共享归属表放在调试 Profile 目录下（`~/.local/share/chrome-mcp-profile/.tab-owners.json`），配套 `.tab-owners.lock`。每次读写前自动做两道清理：
- 用 `os.kill(pid, 0)` 探测归属进程是否存活，已退出的会话立即回收；
- 对照当前 CDP `/json/list` 的活跃集合，已被关掉的标签页顺手删掉。

### 2. `new_page` 差集认领 + `list_pages` 软硬双保险

- **认领**：收到 `new_page` 请求前先拉一次 `/json/list` 记下 `before_ids`；收到成功响应后再拉一次取差集，精准认领新建的 `targetId` 并绑定本进程的 `local_page_id`。
- **软提示**：`pump_stdout` 截获带 `## Pages` 的响应文本，给自己的标签页追加 `[yours]`，给其他活跃会话的标签页追加 `[owned by another active session - DO NOT TOUCH]`，让模型先长眼睛。
- **硬拦截**：如果模型无视提示，仍然对别的活跃会话拥有的 `pageId` 调用 `click`、`fill`、`navigate_page`、`close_page` 等任意工具，代理层直接拦截短路返回 MCP 错误：

```python
# chrome-devtools-mcp-lazy.py 核心拦截段（脱敏精简）
page_id = arguments.get("pageId")
if isinstance(page_id, int) and tool_name not in {"new_page", "list_pages"}:
    blocking_pid = registry.check_blocking_owner(page_id)
    if blocking_pid is not None:
        write_client(
            {
                "jsonrpc": "2.0",
                "id": msg.get("id"),
                "result": {
                    "isError": True,
                    "content": [
                        {
                            "type": "text",
                            "text": (
                                f"Blocked: pageId {page_id} is owned by another active AGY session "
                                f"(pid {blocking_pid}). Use one of your own tabs or call new_page to open a separate tab."
                            ),
                        }
                    ],
                },
            }
        )
        continue
```

{% note info %}
**特意放行「无主标签页」**：如果某个标签页是你手动在调试 Chrome 里点开（比如人工先登录、过验证码，再让 AGY 接手），它在 `.tab-owners.json` 里没有归属 PID，任何会话都可以正常操作，不会误伤人机协作。
{% endnote %}

### 3. 压制 `select_page` 抢焦点

哪怕已经开了 `--backgroundNewPages`，模型切标签时仍可能给 `select_page` 传 `bringToFront: true`，把整个 Chrome 窗口拽到屏幕最前面。代理层直接把这条参数压制成 `false`：

```python
allow_focus = os.environ.get("AGY_CHROME_ALLOW_FOCUS", "0") == "1"
if tool_name == "select_page" and not allow_focus and arguments.get("bringToFront"):
    arguments["bringToFront"] = False
    modified = True
```

真遇到需要强行把浏览器置顶的特殊场景，临时设个 `AGY_CHROME_ALLOW_FOCUS=1` 就能放行。

---

## 四、物理桌面输入互斥锁：词法级识别 + 租约排队

浏览器标签可以隔离并行，但**物理鼠标、键盘、剪贴板和桌面窗口控制命令**（`xdotool`、`ydotool`、`wmctrl`、`xclip`、`scrot`、`osascript`、`pyautogui`/`pynput` 等）全机只有一套，两个会话同时发就会互相打乱光标和输入。

我新增了一个独立 Hook 脚本 `~/.gemini/config/hooks/ui-action-state.py`，把「识别 UI 动作 + 物理桌面互斥 + 更新标题栏状态」收敛在一个轻量脚本里（单次调用实测约 **25 ms**）：

### 1. 词法级命令头解析，杜绝 `grep xdotool` 误判

千万不要用简单的子串正则去匹配 `CommandLine`——否则你让 Agent 搜一下 `grep -n xdotool title.py` 或 `echo "xdotool"`，都会被误判成“正在操控桌面”。

脚本用 `shlex.shlex(..., punctuation_chars=";&|(){}\n")` 按语句分隔符切出每个子命令，剥离 `env`、`sudo`、`timeout`、`nice` 等前缀包装器后，**只检查真正执行的可执行文件名**（并递归拆解 `bash -c "..."` 和 `python3 -c "import pyautogui; ..."`）：

```python
# 命中的例子：
#   xdotool mousemove 100 200
#   env DISPLAY=:0 timeout 5 wmctrl -a Chrome
#   python3 -c "import pyautogui; pyautogui.click()"
#
# 零误判放行的例子：
#   grep -n xdotool ~/.gemini/config/hooks/ui-action-state.py
#   echo "don't run xdotool"
```

### 2. 物理键鼠租约互斥锁（Chrome 调用不排队）

- 命中 `chrome` / `browser`：只写会话级 UI 状态文件，**不加锁**，多会话全速并行。
- 命中 `desktop`：抢占 `/tmp/agy-ui-action/desktop-input.lease` 租约（由 `.lock` 文件锁保护）：
  - 锁空闲 / 自己重入 / 租约超过 60 秒 TTL（防崩溃死锁）：立即获取并放行；
  - 被另一会话占用：循环退避等待最多 **20 秒**；拿到就放行，超时直接返回 `{"decision": "deny", "reason": "..."}` 提示稍后重试；
  - `PostToolUse` 与 `Stop` 钩子自动释放租约。

### 3. 在 `hooks.json` 中独立解耦挂载

不碰已有的 `deny-docker` 和 `title-waiting-choice`，直接加一个独立的 `"title-ui-action"` 块：

```json
{
  "title-ui-action": {
    "PreToolUse": [
      {
        "matcher": ".*mcp.*|browser_.*|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ui-action-state.py start",
            "timeout": 25
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": ".*mcp.*|browser_.*|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ui-action-state.py end",
            "timeout": 5
          }
        ]
      }
    ],
    "Stop": [
      {
        "type": "command",
        "command": "python3 ~/.gemini/config/hooks/ui-action-state.py clear",
        "timeout": 5
      }
    ]
  }
}
```

这里故意没有用 `.*` 全量匹配，把高频的 `read_file`、`edit_file`、`write_file` 排除在外，既能稳定捕获 `chrome-devtools` 的 `call_mcp_tool`，又不会拖慢正常改代码的节奏。

---

## 五、第六色状态灯 `🟠` 与 15 秒防闪烁保持窗

[第 1 篇](/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)的 `~/.gemini/antigravity-cli/title.py` 原本有 5 种状态灯，现在正式升级成 **6 色状态机**：

| 优先级 | 圆点 | 触发条件 | 含义（瞄一眼就知道该不该管） |
| :-: | :-: | :--- | :--- |
| 1 | `🔴` | `agent_state == "error"` | 报错了，需要介入 |
| 2 | `🔵` | `ask_question` 标志存在且非 `idle` | 正在等你做多选题拍板 |
| 3 | `🟡` | `tool_confirmation_pending == true` | 等待命令/工具审批 |
| 4 | **`🟠`** | **正在运行且命中 UI 动作（含 15s 保持窗）** | **这个会话正在操作浏览器或桌面界面** |
| 5 | `🟣` | `is_busy`（运行中 / 子代理 / 后台任务） | 正常思考、改代码、跑命令 |
| 6 | `🟢` | `idle` | 空闲待命 |

### 为什么要加 15 秒防闪烁保持窗？

实际操控浏览器时，动作是「离散脉冲式」的：调用一次 `click` 只耗时 200 ms → 模型思考 4 秒看快照 → 再调用一次 `fill` 耗时 300 ms。

如果 `PostToolUse` 一结束就立刻删掉状态文件，标题栏就会在 `🟠` 和 `🟣` 之间疯狂抽风，反而成了视觉干扰。

因此状态流转拆成三段：
1. **`PreToolUse` (`start`)**：原子写入 `{"active": true, "ts": now, "kind": "chrome"}` → 立刻切 `🟠`；
2. **`PostToolUse` (`end`)**：**不删文件**，而是原子更新为 `{"active": false, "ts": now, "kind": "chrome"}` → `title.py` 在 `active: false` 时继续保持 **15 秒** `🟠`，连续浏览器操作期间灯一直稳亮橙色；停手超过 15 秒自动丝滑回落 `🟣`；
3. **两道防卡死兜底**：
   - `active: true` 超过 **180 秒**自动视为异常滞留，回落 `🟣`；
   - `Stop` 钩子立即删除状态文件，且 `title.py` 只要检测到 `idle`（`not is_busy`）就强制亮 `🟢`，绝不会出现“任务停了灯还一直橙着”的尴尬。

```python
# title.py 核心判断逻辑
UI_HOLD_SECONDS = 15.0
UI_ACTIVE_STALE_SECONDS = 180.0

def is_ui_action_active(state_key: str) -> bool:
    state_file = UI_STATE_DIR / f"{state_key}.json"
    if not state_file.is_file():
        return False
    info = json.loads(state_file.read_text(encoding="utf-8"))
    age = time.time() - float(info["ts"])
    if age < -5.0:
        return False
    if info.get("active") is True:
        return age < UI_ACTIVE_STALE_SECONDS
    return age < UI_HOLD_SECONDS
```

---

## 六、上线前踩出的两个真坑

写完代码千万别靠“看起来没错”收工——这次专门写了双进程并发测试和真机 `agy -p` 端到端测试，果然当场抓出两个藏得很深的坑：

### 坑 1：收到 `SIGTERM` 时代理进程挂起，差点留下僵尸标签归属

双进程自动化测试里，我起完会话 A 和会话 B 两个真实 `chrome-devtools-mcp-lazy.py` 进程后，对会话 B 执行 `terminate()`（发送 `SIGTERM`），结果直接报 `subprocess.TimeoutExpired` 卡死了。

查根因非常经典：
- 代理脚本里的 `forward_signal()` 只把 `SIGTERM` 转发给了子进程 `chrome-devtools-mcp`，**但主线程自己还死死阻塞在 `sys.stdin.buffer.readline()` 上**；
- 因为测试父进程还没关 stdin 管道，主线程一直醒不过来，导致 `finally:` 里的 `registry.release_all_mine()` 和子进程回收根本执行不到！

修复非常简单干净：在 `forward_signal` 里补一句 `raise SystemExit(128 + signum)`，强制打断主线程阻塞读、走进 `finally` 块释放归属并给子进程加上 `wait(timeout=2.0)` + `kill()` 兜底：

```python
def forward_signal(signum: int, _frame: object) -> None:
    if proc.poll() is None:
        try:
            proc.send_signal(signum)
        except ProcessLookupError:
            pass
    raise SystemExit(128 + signum)
```

改完重跑双进程并发测试，退出耗时瞬间降到毫秒级，`.tab-owners.json` 归属记录秒清。

### 坑 2：改完 `hooks.json` 就在当前会话自测，为什么灯一直不亮？

改完四个文件后，我直接在**正在跑的当前会话**里调了一次 `chrome-devtools` `list_pages`，满心期待标题栏变橙——结果纹丝不动，`/tmp/agy-ui-action/` 连目录都没建。

排查后确认了 AGY CLI 的一个重要机制：**`hooks.json` 和 MCP 代理进程是在 `agy` 启动时加载的，已运行的旧会话不会热加载新 Hook。**

验证方式也很直接：单独起一个全新的 `agy -p` 会话（指定临时 `AGY_UI_STATE_DIR`）调用一次 `list_pages`，立刻观测到：
- `PreToolUse` → 写入 `conv-<hash>.json`（`active: true`）
- `PostToolUse` → 更新为 `{"active": false, "ts": ..., "kind": "chrome"}`
- `Stop` → 会话结束自动清理文件，0 残留

最后把整套改动用[第 4 篇](/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)搭好的 `sync.py push` 同步进私有环境备份库，换机或重装照样一条 `./init.sh` 全部还原。

---

## 小结

做到这里，多终端并行跑 `agy` CLI 的最后一块短板也补齐了：

- **Chrome 多会话真并行**：共享登录态不掉线，靠 CDP `targetId` + 文件锁实现标签页级归属隔离与硬拦截，压制 `bringToFront` 抢焦点，同时放行用户手开的无主标签页；
- **物理桌面输入不打架**：词法级识别杜绝 `grep` 误触发，跨会话租约互斥锁自动排队、超时拒绝、防死锁 TTL；
- **终端标题一眼辨状态**：新增第 6 色 **`🟠`** 与 15 秒防闪烁保持窗，分屏里谁在思考（`🟣`）、谁在等你拍板（`🔵`）、谁在动你的浏览器/桌面（`🟠`），余光一扫全清楚。

---

## 系列导航

- 上一篇：[本机 AGY 环境备份、跨平台改造与新机一键初始化实战](/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
- 下一篇：[从单机配置到跨机工程化：项目级极速门禁、三插件拆分与按需启停实战](/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)
- 目录：[Google Antigravity（AGY）工程化实战 · 目录](/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 基础系列：[Google Antigravity（AGY）实战笔记 · 目录](/2026/11/28/antigravity/antigravity-series-index/)
