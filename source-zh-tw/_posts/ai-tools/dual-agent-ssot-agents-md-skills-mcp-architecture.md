---
title: 一套規範驅動雙工具：AGENTS.md、Skills 與 MCP 跨工具複用架構
date: 2026-12-08 14:00:00
updated: 2026-12-08 14:00:00
tags:
  - Claude Code
  - Antigravity
  - MCP 與工具整合
  - 上下文與規則
categories:
  - AI 工具系列
description: 團隊同時使用 Claude Code 與 Antigravity 時如何防組態漂移？本文給出 SSOT 架構：AGENTS.md 薄引用、共用 Skills、雙協定 Hooks 與 CI 檢核。
cover: /img/ai-tools/dual-agent-ssot-cover.webp
---

團隊裡有人用 **Claude Code**，有人用 **Google Antigravity（AGY）**，你自己也常在兩者間切換。不出兩週，儲存庫組態就會雙軌腐爛：`CLAUDE.md` 和 `AGENTS.md` 打架，Hook 寫了雙份，Skills 改一邊忘另一邊，MCP 憑證也散落在多個 JSON 裡。

上一篇 [AGY vs Claude Code 實戰選型與雙工具協作指南](/zh-tw/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) 解決了「何時用誰」。這篇直接落地**單一事實源（SSOT）複用架構**：只維護一份規則、一套 Skills、一個 Hook 核心和一份去敏 MCP 範本，同時驅動雙工具，並附 30 行 CI 防漂移腳本。

<!-- more -->

---

## 一、雙工具儲存庫的 4 條腐爛裂縫與核心原則

不做分層直接往儲存庫裡塞兩套組態，問題會很快集中爆發在四個位置：

| 腐爛點 | 典型失步現象 | SSOT 收斂策略 |
| :--- | :--- | :--- |
| 規則層 | 往 `CLAUDE.md` 加的紅線，AGY 看不到；改 `.agents/rules/`，CC 不讀 | 根目錄 `AGENTS.md` 做唯一正文，`CLAUDE.md` 只寫 `@AGENTS.md` 薄引用 |
| 技能層 | 兩端 `SKILL.md` 格式幾乎一致，但實體複製兩份很快分岔 | 統一收斂到 `ai/skills/`，雙端透過 symlink 或 CI 雜湊同步消費 |
| 鉤子層 | 事件名和阻斷回傳格式不同，每加一條正規都要改兩套腳本 | 業務規則收進 `guard_core.py`，兩端只掛 `--protocol claude/agy` 薄入口 |
| MCP 層 | 憑證明文散落 JSON，多工作階段並行拉起多份 Docker/Chrome 程序 | 儲存庫只存去敏範本，金鑰歸 `~/.env.secrets`（`0600`），重型服務接延遲載入代理 |

整套設計只有一條原則：**業務邏輯單源化，協定差異薄配接**（Core Once, Thin Adapters Everywhere）。

---

## 二、SSOT 目錄拓撲：核心資產與薄配接解耦

先把實體目錄劃乾淨——所有真正需要人維護的資產集中在共用層，兩個工具目錄只保留極薄的協定入口：

{% mermaid %}
flowchart LR
    subgraph SSOT["共用核心 (Git)"]
        R["AGENTS.md"]
        S["ai/skills/"]
        H["guard_core.py"]
        M["servers.template.json"]
    end

    subgraph CC["Claude Code 配接"]
        C1["CLAUDE.md (@AGENTS.md)"]
        C2[".claude/settings.json"]
        C3[".claude/skills -> ai/skills"]
        C4[".mcp.json"]
    end

    subgraph AGY["Antigravity 配接"]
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

落地到儲存庫根目錄下，目錄樹很克制，不會干擾業務程式碼：

```text
repo-root/
├── AGENTS.md                        # 唯一共用規則正文（控制在 10–16KB）
├── CLAUDE.md                        # 薄包裝：@AGENTS.md + CC 專屬約束
├── .mcp.json                        # Claude Code 專案層級 MCP 宣告
├── .claude/
│   ├── settings.json                # 權限白名單 + Hooks (--protocol claude)
│   └── skills -> ../ai/skills       # 指向統一技能目錄
├── .agents/
│   ├── hooks.json                   # Hooks (--protocol agy)
│   ├── plugins/
│   │   └── repo-tools/
│   │       └── mcp_config.json      # AGY 專案層級 MCP 宣告（外掛目錄承載）
│   └── skills -> ../ai/skills       # 指向統一技能目錄
├── ai/
│   ├── skills/                      # 統一 SKILL.md 與配套驗證腳本
│   └── mcp/
│       └── servers.template.json    # 去敏 MCP 範本（嚴禁明文金鑰）
└── scripts/
    └── agent-hooks/
        ├── guard_core.py            # 唯一防線核心（指令攔截/金鑰掃描）
        └── check_ssot_drift.py      # CI 漂移與預算檢查腳本
```

---

## 三、規則層：`AGENTS.md` 做正文，`CLAUDE.md` 做薄引用

規則層最怕兩件事：重複寫，和寫太胖。

Antigravity 原生按目錄樹向上發現 `AGENTS.md`，並對單檔與總位元組預算設有上限（見 [Rules：AGENTS.md 分層發現與上下文預算](/zh-tw/2026/11/28/antigravity/05-rules-agents-md-and-budget/)）。Claude Code 原生載入 `CLAUDE.md`，同時支援用 `@path/to/file` 語法引入外部 Markdown（見 [精讀官方文件：Claude 如何記住你的專案](/zh-tw/2026/03/22/ai-tools/official-docs/memory/)）。

利用這個交集就能實現零複製共用。先把建置指令、編碼紅線、提交規範和目錄導覽全部收進根目錄 `AGENTS.md`，體積壓在 **150 行 / 10KB 以內**；然後讓 `CLAUDE.md` 只保留 5~10 行薄入口：

```markdown
# Project Rules for Claude Code

@AGENTS.md

## Claude Code Specific
- Subagents executing parallel edits must not touch the same lockfile or config file.
- Use `/compact` with a summary of verified files before context usage exceeds 70%.
```

{% note info %}
如果團隊包含未開啟開發人員模式的 Windows 機器、不便使用 symlink：`AGENTS.md` + `@AGENTS.md` 是純文字引用，全平台原生生效；`skills/` 目錄則可以用一個 15 行同步腳本替代軟連結，再由 CI 檢核 `.claude/skills/` 與 `.agents/skills/` 的檔案雜湊值和 `ai/skills/` 一致。
{% endnote %}

---

## 四、Skills 層：一份 `SKILL.md` 相容雙端漸進載入

兩端 Skills 都採用**漸進式揭露（Progressive Disclosure）**：啟動時只載入極短的 `name` 和 `description`，命中場景後才讀取完整 `SKILL.md` 正文與腳本。

要讓同一份技能包在兩端都穩定觸發，寫 `SKILL.md` 時守住三條相容約定即可：

| 維度 | 跨工具相容寫法 | 避坑點 |
| :--- | :--- | :--- |
| Front Matter | 只依賴通用的 `name` 與 `description` 欄位 | 不把僅單端辨識的進階開關寫成必需前提 |
| 步驟指令 | 用意圖 + CLI 指令描述動作（如執行 `npm run build`） | 不寫死單端專有內部工具名，把工具對應留給 Agent |
| 確定性檢核 | 複雜統計/檢查封裝成同目錄 `scripts/*.py` 或 `*.mjs` | 不靠自然語言祈禱模型用肉眼數完幾十個檔案 |

兩端機制細節可對照 [Skills：SKILL.md 漸進載入與自訂流程包](/zh-tw/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) 與 [精讀官方文件：Agent Skills](/zh-tw/2026/03/21/ai-tools/official-docs/skills/)。

---

## 五、Hooks 層：一份核心 + `--protocol` 雙協定時序流轉

Hooks 是最容易寫重的一層。把**協定解包/打包**和**業務判定**拆開後，兩個工具在執行期的真實互動非常乾淨：

{% mermaid %}
sequenceDiagram
    participant CC as Claude Code
    participant AGY as Antigravity
    participant G as guard_core.py

    CC->>G: stdin JSON (--protocol claude)
    Note over G: 統一提取 command + 正規/AST 檢核
    G-->>CC: exit 2 + stderr 阻斷原因

    AGY->>G: stdin protojson (--protocol agy)
    Note over G: 複用同一套規則引擎
    G-->>AGY: exit 0 + stdout {"decision":"allow|deny"}
{% endmermaid %}

下面是一份可直接裁剪使用的雙協定骨架（`scripts/agent-hooks/guard_core.py`）：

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

接入時兩端只需一行薄轉發入口（特別注意工作目錄差異）：
- `.claude/settings.json`：`python3 -B "$CLAUDE_PROJECT_DIR/scripts/agent-hooks/guard_core.py" --protocol claude`
- `.agents/hooks.json`：`python3 -B ../scripts/agent-hooks/guard_core.py --protocol agy`（AGY 執行專案層級 Hook 時 CWD 為 `.agents/` 目錄）

以後增刪任何防線只改一個檔案，雙端同步生效。更複雜的 AST/heredoc 防逃逸和 `<1s` 增量 `Stop` 門禁可參考 [專案級 `.agent/` 隔離與雙協定 Hooks 實戰](/zh-tw/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) 和 [專案級極速品質門禁與三外掛架構](/zh-tw/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)。

---

## 六、MCP 隔離與 30 行 CI 防漂移門禁

MCP 側重點守住三條線：儲存庫內只存去敏範本（`ai/mcp/servers.template.json`），Token 全用環境變數佔位；本機真實金鑰統一進 `~/.env.secrets`（`chmod 600`），由 wrapper 按需注入單一程序；Chrome DevTools、Jira 等重型服務前置延遲載入 stdio 代理，避免開工作階段就拉起容器或彈瀏覽器。

需要留意兩端專案層級 MCP 路徑不同：Claude Code 讀取根目錄 `.mcp.json`，而 Antigravity 的專案層級 MCP 放在 `.agents/plugins/<plugin>/mcp_config.json`（全域在 `~/.gemini/config/mcp_config.json`，見 [MCP 與 MCP Apps 指南](/zh-tw/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)）。

架構立好之後，再把下面 30 行 `scripts/agent-hooks/check_ssot_drift.py` 掛進 PR 檢查或 pre-commit，就能用機械紅燈鎖死規則漂移和金鑰誤提交：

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

## 七、適用邊界：什麼場景**不該**上這套架構？

任何抽象都有維護成本，以下三種情況直接用單工具原生組態更省心：

1. 個人臨時 Demo 或只用單款工具的儲存庫：多一層 `ai/` 和協定配接器屬於過度設計，一份 `AGENTS.md` 或 `CLAUDE.md` 就夠了。
2. 重度依賴某一方專有特性（如 AGY 的 `ui://` MCP Apps 或 Claude Code 專屬外掛協定）：別為了「統一」把專有能力閹割成最小公約數，專有組態留在各自目錄即可。
3. CI 尚未接通、團隊也沒人審查規則變更的早期儲存庫：沒有 `check_ssot_drift.py` 保底，多目錄反而增加新人上手成本。

---

## 總結：15 分鐘遷移落地順序

確認團隊確實存在雙工具並存後，按下面 5 步落地最穩：

1. 把共用工程紅線整理進根目錄 `AGENTS.md`（壓在 10–16KB 內），`CLAUDE.md` 改為 `@AGENTS.md` 薄引用；
2. 把可複用工作流搬進 `ai/skills/`，雙端透過 symlink 或同步檢核腳本共用；
3. 將防誤刪與增量門禁邏輯抽進 `scripts/agent-hooks/guard_core.py`，兩端組態只做 `--protocol` 薄轉發；
4. 儲存庫僅留去敏 MCP 宣告，本機金鑰統一進 `~/.env.secrets`（`0600`），重型服務接延遲載入代理；
5. 把 `check_ssot_drift.py` 接入 PR 門禁，合併前自動攔住規則超重與憑證洩露。

配套延伸閱讀：
- 選型與協同打法：[Google Antigravity（AGY）vs Claude Code 實戰選型與雙工具協作指南](/zh-tw/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- 雙端排錯速查：[Claude Code 高頻故障排除 FAQ](/zh-tw/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/) ｜ [Google Antigravity（AGY）高頻實戰 FAQ](/zh-tw/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 跨機一鍵同步：[本機 AGY 環境備份、跨平台改造與新機一鍵初始化實戰](/zh-tw/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
