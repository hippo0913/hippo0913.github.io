---
title: 一套规范驱动双工具：AGENTS.md、Skills 与 MCP 跨工具复用架构
date: 2026-12-08 14:00:00
updated: 2026-12-08 14:00:00
tags:
  - Claude Code
  - Antigravity
  - MCP 与工具集成
  - 上下文与规则
categories:
  - AI 工具系列
description: 团队同时使用 Claude Code 与 Antigravity 时如何防配置漂移？本文给出 SSOT 架构：AGENTS.md 薄引用、共享 Skills、双协议 Hooks 与 CI 校验。
cover: /img/ai-tools/dual-agent-ssot-cover.webp
---

团队里有人用 **Claude Code**，有人用 **Google Antigravity（AGY）**，你自己也常在两者间切换。不出两周，仓库配置就会双轨腐烂：`CLAUDE.md` 和 `AGENTS.md` 打架，Hook 写了双份，Skills 改一边忘另一边，MCP 凭据也散落在多个 JSON 里。

上一篇 [AGY vs Claude Code 实战选型与双工具协作指南](/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) 解决了“何时用谁”。这篇直接落地**单源真相（SSOT）复用架构**：只维护一份规则、一套 Skills、一个 Hook 内核和一份脱敏 MCP 模板，同时驱动双工具，并附 30 行 CI 防漂移脚本。

<!-- more -->

---

## 一、双工具仓库的 4 条腐烂裂缝与核心原则

不做分层直接往仓库里塞两套配置，问题会很快集中爆发在四个位置：

| 腐烂点 | 典型失步现象 | SSOT 收口策略 |
| :--- | :--- | :--- |
| 规则层 | 往 `CLAUDE.md` 加的红线，AGY 看不到；改 `.agents/rules/`，CC 不读 | 根目录 `AGENTS.md` 做唯一正文，`CLAUDE.md` 只写 `@AGENTS.md` 薄引用 |
| 技能层 | 两端 `SKILL.md` 格式几乎一致，但物理拷贝两份很快分叉 | 统一收口到 `ai/skills/`，双端通过 symlink 或 CI 哈希同步消费 |
| 钩子层 | 事件名和阻断返回格式不同，每加一条正则都要改两套脚本 | 业务规则收进 `guard_core.py`，两端只挂 `--protocol claude/agy` 薄入口 |
| MCP 层 | 凭据明文散落 JSON，多会话并行拉起多份 Docker/Chrome 进程 | 仓库只存脱敏模板，密钥归 `~/.env.secrets`（`0600`），重型服务接懒加载代理 |

整套设计只有一条原则：**业务逻辑单源化，协议差异薄适配**（Core Once, Thin Adapters Everywhere）。

---

## 二、SSOT 目录拓扑：核心资产与薄适配解耦

先把物理目录划干净——所有真正需要人维护的资产集中在共享层，两个工具目录只保留极薄的协议入口：

{% mermaid %}
flowchart LR
    subgraph SSOT["共享核心 (Git)"]
        R["AGENTS.md"]
        S["ai/skills/"]
        H["guard_core.py"]
        M["servers.template.json"]
    end

    subgraph CC["Claude Code 适配"]
        C1["CLAUDE.md (@AGENTS.md)"]
        C2[".claude/settings.json"]
        C3[".claude/skills -> ai/skills"]
        C4[".mcp.json"]
    end

    subgraph AGY["Antigravity 适配"]
        A1[".agents/skills -> ai/skills"]
        A2[".agents/hooks.json"]
        A3[".agents/plugins/*/mcp_config.json"]
    end

    R --> C1
    S --> C3
    S --> A1
    H --> C2
    H --> A2
    M --> C4
    M --> A3
{% endmermaid %}

落地到仓库根目录下，目录树很克制，不会干扰业务代码：

```text
repo-root/
├── AGENTS.md                        # 唯一共享规则正文（控制在 10–16KB）
├── CLAUDE.md                        # 薄包装：@AGENTS.md + CC 专属约束
├── .mcp.json                        # Claude Code 项目级 MCP 声明
├── .claude/
│   ├── settings.json                # 权限白名单 + Hooks (--protocol claude)
│   └── skills -> ../ai/skills       # 指向统一技能目录
├── .agents/
│   ├── hooks.json                   # Hooks (--protocol agy)
│   ├── plugins/
│   │   └── repo-tools/
│   │       └── mcp_config.json      # AGY 项目级 MCP 声明（插件目录承载）
│   └── skills -> ../ai/skills       # 指向统一技能目录
├── ai/
│   ├── skills/                      # 统一 SKILL.md 与配套验证脚本
│   └── mcp/
│       └── servers.template.json    # 脱敏 MCP 模板（严禁明文密钥）
└── scripts/
    └── agent-hooks/
        ├── guard_core.py            # 唯一防线内核（命令拦截/密钥扫描）
        └── check_ssot_drift.py      # CI 漂移与预算检查脚本
```

---

## 三、规则层：`AGENTS.md` 做正文，`CLAUDE.md` 做薄引用

规则层最怕两件事：重复写，和写太胖。

Antigravity 原生按目录树向上发现 `AGENTS.md`，并对单文件与总字节预算设有上限（见 [Rules：AGENTS.md 分层发现与上下文预算](/2026/11/28/antigravity/05-rules-agents-md-and-budget/)）。Claude Code 原生加载 `CLAUDE.md`，同时支持用 `@path/to/file` 语法引入外部 Markdown（见 [精读官方文档：Claude 如何记住你的项目](/2026/03/22/ai-tools/official-docs/memory/)）。

利用这个交集就能实现零复制共享。先把构建命令、编码红线、提交规范和目录导航全部收进根目录 `AGENTS.md`，体积压在 **150 行 / 10KB 以内**；然后让 `CLAUDE.md` 只保留 5~10 行薄入口：

```markdown
# Project Rules for Claude Code

@AGENTS.md

## Claude Code Specific
- Subagents executing parallel edits must not touch the same lockfile or config file.
- Use `/compact` with a summary of verified files before context usage exceeds 70%.
```

{% note info %}
如果团队包含未开启开发者模式的 Windows 机器、不便使用 symlink：`AGENTS.md` + `@AGENTS.md` 是纯文本引用，全平台原生生效；`skills/` 目录则可以用一个 15 行同步脚本替代软链，再由 CI 校验 `.claude/skills/` 与 `.agents/skills/` 的文件哈希和 `ai/skills/` 一致。
{% endnote %}

---

## 四、Skills 层：一份 `SKILL.md` 兼容双端渐进加载

两端 Skills 都采用**渐进式披露（Progressive Disclosure）**：启动时只加载极短的 `name` 和 `description`，命中场景后才读取完整 `SKILL.md` 正文与脚本。

要让同一份技能包在两端都稳定触发，写 `SKILL.md` 时守住三条兼容约定即可：

| 维度 | 跨工具兼容写法 | 避坑点 |
| :--- | :--- | :--- |
| Front Matter | 只依赖通用的 `name` 与 `description` 字段 | 不把仅单端识别的高级开关写成必需前提 |
| 步骤指令 | 用意图 + CLI 命令描述动作（如运行 `npm run build`） | 不硬编码单端专有内部工具名，把工具映射留给 Agent |
| 确定性校验 | 复杂统计/检查封装成同目录 `scripts/*.py` 或 `*.mjs` | 不靠自然语言祈祷模型用肉眼数完几十个文件 |

两端机制细节可对照 [Skills：SKILL.md 渐进加载与自定义流程包](/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) 与 [精读官方文档：Agent Skills](/2026/03/21/ai-tools/official-docs/skills/)。

---

## 五、Hooks 层：一份内核 + `--protocol` 双协议时序流转

Hooks 是最容易写重的一层。把**协议解包/打包**和**业务判定**拆开后，两个工具在运行期的真实交互非常干净：

{% mermaid %}
sequenceDiagram
    participant CC as Claude Code
    participant AGY as Antigravity
    participant G as guard_core.py

    CC->>G: stdin JSON (--protocol claude)
    Note over G: 统一提取 command + 正则/AST 校验
    G-->>CC: exit 2 + stderr 阻断原因

    AGY->>G: stdin protojson (--protocol agy)
    Note over G: 复用同一套规则引擎
    G-->>AGY: exit 0 + stdout {"decision":"allow|deny"}
{% endmermaid %}

下面是一份可直接裁剪使用的双协议骨架（`scripts/agent-hooks/guard_core.py`）：

```python
#!/usr/bin/env python3
"""Dual-protocol command guard for Claude Code and Antigravity."""
import argparse
import json
import re
import sys

BLOCKED_PATTERNS = [
    (re.compile(r"\bgit\s+push\s+.*--force\b"), "Force push is blocked by repo guard."),
    (re.compile(r"\brm\s+-rf\s+/(?:\s|$)"), "Root recursive deletion is strictly forbidden."),
    (re.compile(r"\b(?:cat|less|head|tail)\s+.*\.env\.secrets\b"), "Reading secret vault directly is blocked."),
]


def extract_command(payload: dict, protocol: str) -> str:
    """Normalize tool command field across Claude Code and AGY payloads."""
    if protocol == "claude":
        tool_input = payload.get("tool_input") or {}
        return str(tool_input.get("command") or "")
    # AGY PreToolUse protojson carries command under toolCall.args.CommandLine
    tool_call = payload.get("toolCall") or {}
    args_obj = tool_call.get("args") or {}
    return str(args_obj.get("CommandLine") or args_obj.get("command") or "")


def evaluate_command(cmd: str) -> str | None:
    """Return block reason if command violates policy, otherwise None."""
    for pattern, reason in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            return reason
    return None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--protocol", choices=["claude", "agy"], required=True)
    args = parser.parse_args()

    raw = sys.stdin.read().strip()
    if not raw:
        if args.protocol == "agy":
            print(json.dumps({"decision": "allow"}))
        return 0
    payload = json.loads(raw)
    cmd = extract_command(payload, args.protocol)
    reason = evaluate_command(cmd)
    if not reason:
        if args.protocol == "agy":
            print(json.dumps({"decision": "allow"}))
        return 0

    if args.protocol == "claude":
        # Claude Code: exit 2 blocks execution and feeds stderr back to the model
        print(f"[repo-guard] {reason}", file=sys.stderr)
        return 2

    # Antigravity: structured JSON deny response on stdout
    print(json.dumps({"decision": "deny", "reason": f"[repo-guard] {reason}"}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

接入时两端只需一行薄转发入口（特别注意工作目录差异）：
- `.claude/settings.json`：`python3 -B "$CLAUDE_PROJECT_DIR/scripts/agent-hooks/guard_core.py" --protocol claude`
- `.agents/hooks.json`：`python3 -B ../scripts/agent-hooks/guard_core.py --protocol agy`（AGY 执行项目级 Hook 时 CWD 为 `.agents/` 目录）

以后增删任何防线只改一个文件，双端同步生效。更复杂的 AST/heredoc 防逃逸和 `<1s` 增量 `Stop` 门禁可参考 [项目级 `.agent/` 隔离与双协议 Hooks 实战](/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) 和 [项目级极速质量门禁与三插件架构](/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)。

---

## 六、MCP 隔离与 30 行 CI 防漂移门禁

MCP 侧重点守住三条线：仓库内只存脱敏模板（`ai/mcp/servers.template.json`），Token 全用环境变量占位；本机真实密钥统一进 `~/.env.secrets`（`chmod 600`），由 wrapper 按需注入单个进程；Chrome DevTools、Jira 等重型服务前置懒加载 stdio 代理，避免开会话就拉起容器或弹浏览器。

需要留意两端项目级 MCP 路径不同：Claude Code 读取根目录 `.mcp.json`，而 Antigravity 的项目级 MCP 放在 `.agents/plugins/<plugin>/mcp_config.json`（全局在 `~/.gemini/config/mcp_config.json`，见 [MCP 与 MCP Apps 指南](/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)）。

架构立好之后，再把下面 30 行 `scripts/agent-hooks/check_ssot_drift.py` 挂进 PR 检查或 pre-commit，就能用机械红灯锁死规则漂移和密钥误提交：

```python
#!/usr/bin/env python3
"""Verify SSOT invariants across Claude Code and Antigravity configs."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
errors: list[str] = []

agents_md = ROOT / "AGENTS.md"
claude_md = ROOT / "CLAUDE.md"

# 1. AGENTS.md must exist and stay within safe cross-tool context budget (16 KB)
if not agents_md.is_file():
    errors.append("Missing root AGENTS.md")
elif agents_md.stat().st_size > 16 * 1024:
    errors.append(f"AGENTS.md exceeds 16KB budget ({agents_md.stat().st_size} bytes)")

# 2. CLAUDE.md must stay a thin wrapper referencing @AGENTS.md
if claude_md.is_file():
    cc_text = claude_md.read_text(encoding="utf-8")
    if "@AGENTS.md" not in cc_text:
        errors.append("CLAUDE.md does not include @AGENTS.md reference")
    if len(cc_text.encode("utf-8")) > 4 * 1024:
        errors.append("CLAUDE.md is too large; move shared rules into AGENTS.md")

# 3. Ensure no hardcoded secret tokens leaked into committed MCP/settings files
SECRET_RE = re.compile(r"(?:sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,})")
scan_targets = [
    ROOT / ".mcp.json",
    ROOT / ".claude/settings.json",
    ROOT / ".agents/hooks.json",
    *ROOT.glob(".agents/plugins/*/mcp_config.json"),
]
for p in scan_targets:
    if p.is_file() and SECRET_RE.search(p.read_text(encoding="utf-8")):
        errors.append(f"Potential hardcoded secret detected in {p.relative_to(ROOT)}")

if errors:
    print("SSOT drift check FAILED:\n - " + "\n - ".join(errors), file=sys.stderr)
    sys.exit(1)
print("SSOT drift check PASSED.")
```

---

## 七、适用边界：什么场景**不该**上这套架构？

任何抽象都有维护成本，以下三种情况直接用单工具原生配置更省心：

1. 个人临时 Demo 或只用单款工具的仓库：多一层 `ai/` 和协议适配器属于过度设计，一份 `AGENTS.md` 或 `CLAUDE.md` 就够了。
2. 重度依赖某一方专有特性（如 AGY 的 `ui://` MCP Apps 或 Claude Code 专属插件协议）：别为了“统一”把专有能力阉割成最小公约数，专有配置留在各自目录即可。
3. CI 尚未接通、团队也没人审查规则变更的早期仓库：没有 `check_ssot_drift.py` 兜底，多目录反而增加新人上手成本。

---

## 总结：15 分钟迁移落地顺序

确认团队确实存在双工具并存后，按下面 5 步落地最稳：

1. 把共享工程红线整理进根目录 `AGENTS.md`（压在 10–16KB 内），`CLAUDE.md` 改为 `@AGENTS.md` 薄引用；
2. 把可复用工作流搬进 `ai/skills/`，双端通过 symlink 或同步校验脚本共用；
3. 将防误删与增量门禁逻辑抽进 `scripts/agent-hooks/guard_core.py`，两端配置只做 `--protocol` 薄转发；
4. 仓库仅留脱敏 MCP 声明，本机密钥统一进 `~/.env.secrets`（`0600`），重型服务接懒加载代理；
5. 把 `check_ssot_drift.py` 接入 PR 门禁，合并前自动拦住规则超重与凭据泄露。

配套延伸阅读：
- 选型与协同打法：[Google Antigravity（AGY）vs Claude Code 实战选型与双工具协作指南](/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- 双端排障速查：[Claude Code 高频故障排查 FAQ](/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/) ｜ [Google Antigravity（AGY）实战 FAQ](/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 跨机一键同步：[本机 AGY 环境备份、跨平台改造与新机一键初始化实战](/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
