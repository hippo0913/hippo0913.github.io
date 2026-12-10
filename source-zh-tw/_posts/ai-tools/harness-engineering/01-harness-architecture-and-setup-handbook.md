---
title: Agent Harness 建置手冊：沙盒與 Hooks
date: 2026-12-10 09:10:00
updated: 2026-12-10 16:20:00
tags:
  - 工程化實戰
  - 上下文與規則
  - Hooks 與自動化
  - MCP 與工具整合
categories:
  - AI 工具系列
series: harness-engineering
series_index: 1
description: 為現有 Git 儲存庫配齊 Agent Harness 最小護欄：精簡 AGENTS.md、JSON 任務清單、OS 沙盒、MCP 最小權限與可執行 Hooks 腳本。
cover: /img/harness-engineering/01-setup-cover.webp
---

往儲存庫根目錄塞一份 500 行的提示詞，攔不住 Coding Agent 跑出破壞性命令，也擋不住它跨模組亂改程式碼。更常見的情況是，它測都沒跑完就急著宣布「已經修好了」。靠文字反覆叮嚀，模型經常轉頭就忘。

這篇按步驟拆解一套能直接裝進現有 Git 儲存庫的最小護欄，大概半小時能配齊。核心就四塊東西：精簡的規則目錄、落盤的 JSON 任務清單、OS 沙盒與 MCP 權限邊界，以及帶自動攔截與錯誤回饋的 Hooks 腳本。

**環境前提**：本機有 Git 2.30+、Python 3.10+、`jq`，以及 Claude Code 或 OpenAI Codex CLI；啟用 OS 沙盒時，Linux / WSL2 需要 `bubblewrap`（`bwrap`）與 `socat`，macOS 直接用系統內建的 `sandbox-exec`。

<!-- more -->

---

## 一、整體結構：儲存庫裡要放哪幾類檔案

Birgitta Böckeler 在 Martin Fowler 部落格裡把外圍約束分成兩類：**行動前給方向（Guides）** 與 **行動後做校驗（Sensors）**。落到程式碼儲存庫裡，按職責分成四層，根目錄盡量克制，別和業務程式碼混作一團：

| 層級 | 管什麼 | 對應檔案 | 業界參考 |
| :--- | :--- | :--- | :--- |
| 規則導覽 | 行動前指路，告訴 Agent 東西在哪 | `AGENTS.md`、`ARCHITECTURE.md` | OpenAI ~100 行索引；HumanLayer 根目錄 `< 60` 行 |
| 狀態與任務 | 跨會話記進度、防刪改驗收項 | `docs/`、`feature_list.json`、`claude-progress.txt`、`init.sh` | Anthropic 長任務交接三件套 |
| 執行與隔離 | 限制讀寫目錄、網路與工具權限 | `.claude/settings.json`（sandbox）、`config.toml`、Git Worktree、`.mcp.json` | Claude Code `bwrap`/`Seatbelt`；Codex 沙盒與審批分離 |
| 自動校驗 | 執行前攔截高危命令，結束前查門禁 | `.claude/hooks/`、自訂 linter、CI | Claude `PreToolUse`/`Stop` `exit 2`；OpenAI 6 層依賴 linter |

目錄骨架長這樣：

```text
repo-root/
├── AGENTS.md                        # 唯一入口索引（< 100 行）
├── CLAUDE.md                        # 可選薄包裝：只寫 @AGENTS.md
├── ARCHITECTURE.md                  # 架構分層與模組邊界說明
├── init.sh                          # 啟動環境與基線冒煙腳本
├── feature_list.json                # 結構化任務與驗收步驟
├── claude-progress.txt              # 跨會話交接日誌
├── docs/
│   ├── design-docs/                 # 模組設計文件（按需讀取）
│   └── exec-plans/                  # 階段計畫與決策紀錄
├── .mcp.json                        # 專案級 MCP 服務宣告
└── .claude/
    ├── settings.json                # 沙盒、權限與 Hooks 註冊
    └── hooks/
        ├── pre_bash_guard.py        # 執行前攔截高危命令與誤改清單
        └── stop_quality_gate.py     # 收尾前跑快速 Schema/型別校驗
```

接下來從上往下，按 4 步把這套最小閉環搭起來。

---

## 二、Step 1 寫入口索引：把 `AGENTS.md` 當目錄，別當百科

給儲存庫寫規則時，最常踩的坑是把程式碼風格、業務背景、部署步驟全塞進根檔案。HumanLayer 的實測提到，前沿模型能穩定遵守的離散指令大概就 **150–200 條**，而 Claude Code 自己的系統提示詞已經佔掉約 **50 條**。根檔案一膨脹到幾百行，模型注意力被攤薄，真正關鍵的限制反而容易漏掉。

OpenAI 用 Codex 跑 5 個月交付約 100 萬行程式碼、1500 個 PR 時，就把根目錄 `AGENTS.md` 壓在 **100 行以內**（HumanLayer 甚至建議 `< 60` 行）。根檔案只當目錄，具體規範拆進 `ARCHITECTURE.md`、`docs/design-docs/` 和 `docs/exec-plans/`，需要時再讀。

下面是一個約 35 行的最小範本，可以直接微調後放進儲存庫：

```markdown
# AGENTS.md

開工前先讀完本頁索引，再依目前任務按需讀取對應子文件。

## 1. 核心命令
- 基線冒煙：`bash ./init.sh`
- 快速檢查：`npm run typecheck && npm run lint`
- 單元測試回歸：`npm test -- <path>`

## 2. 文件索引（按需讀取）
- 架構分層與依賴方向：`ARCHITECTURE.md`
- 模組設計規範：`docs/design-docs/`
- 目前階段計畫：`docs/exec-plans/`
- 功能驗收清單：`feature_list.json`
- 上次交接紀錄：`claude-progress.txt`

## 3. 硬邊界（配合 Hooks 與 Linter 執行）
- 每次會話只認領 `feature_list.json` 裡 1 個 `passes: false` 條目。
- 禁止修改 `feature_list.json` 的既有欄位或刪減測試斷言，只在驗證全數通過後把 `passes` 改為 `true`。
- 禁止跨層引用；如果 linter 報依賴方向錯誤，依錯誤提示調整檔案位置。
- 結束前必須跑通基線冒煙，提交原子 Git commit 並更新交接日誌。

## 4. 開工順序
1. 執行 `git status` 並讀取 `claude-progress.txt`。
2. 執行 `bash ./init.sh` 確認基線正常。
3. 完成單一功能並驗證完畢，再更新狀態收尾。
```

有兩類東西不要往 `AGENTS.md` 裡寫：一是縮排、引號、import 排序這類程式碼格式化規則，交給 `ruff`、`eslint` 或 `prettier` 跑就行，用自然語言交代既浪費上下文又管不住；二是過時的一次性排障流水帳，留在裡面只會誤導後面的會話。關於規則檔案瘦身與多工具複用，之前單獨寫過 [寫好 CLAUDE.md 的 7 個反模式](/zh-tw/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) 和 [一套規範驅動雙工具](/zh-tw/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)。

---

## 三、Step 2 落盤狀態與任務清單：`init.sh`、JSON 與交接日誌

上下文視窗遲早會用完，新開一個會話時 Agent 完全不記得上一輪做了什麼。Anthropic 在 2025 年 11 月的長任務實踐裡，把建檔（Initializer）與逐項開發（Coding）拆開，靠磁碟上的三個檔案銜接狀態。

### 為什麼任務清單用 JSON 而不是 Markdown

用 `TODO.md` 畫 `- [ ]` 核取方塊時，長任務裡模型偶爾會順手改寫驗收要求，或者直接刪掉難做的子項來提前收工。Anthropic 實測換成固定結構的 `feature_list.json` 後，模型很少破壞 JSON 格式或偷偷刪條目；更重要的是，外層 Hook 腳本可以直接用 `jq` 校驗欄位有沒有少。

在根目錄建一份 `feature_list.json`：

```json
[
  {
    "id": "AUTH-001",
    "category": "functional",
    "description": "使用者輸入正確信箱與密碼登入後回傳有效會話 Cookie",
    "steps": [
      "啟動本機服務並造訪 /login 頁面",
      "輸入測試帳號並送出表單",
      "校驗介面回傳 200 且 Set-Cookie 帶 HttpOnly 標記",
      "重新整理 /dashboard 確認維持登入態"
    ],
    "passes": false
  },
  {
    "id": "AUTH-002",
    "category": "security",
    "description": "連續 5 次密碼錯誤後觸發暫時限流並回傳 429",
    "steps": [
      "使用錯誤密碼連續送出 5 次 POST /api/login",
      "第 6 次請求校驗狀態碼為 429 且回應含 Retry-After 標頭"
    ],
    "passes": false
  }
]
```

規則就一條：初始化時把所有條目的 `passes` 設為 `false`，後續只有在跑完 `steps` 全部步驟後，才允許把對應條目的 `passes` 改成 `true`。

### 用 `init.sh` 檢查基線，用日誌接續上下文

新會話最怕一上來就在已經壞掉的分支上接著改程式碼。寫一個冪等、快速失敗的 `init.sh`，把依賴檢查、型別校驗與待辦計數收成一條命令：

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "[init] 1/3 檢查工作區與關鍵依賴..."
command -v jq >/dev/null || { echo "缺少 jq，請先安裝"; exit 1; }
jq -e 'type == "array" and length > 0' feature_list.json >/dev/null

echo "[init] 2/3 校驗型別與靜態規則..."
if [ -f package.json ]; then
  npm run --silent typecheck
fi

echo "[init] 3/3 統計待完成特性..."
PENDING=$(jq '[.[] | select(.passes == false)] | length' feature_list.json)
echo "[init] 基線正常，目前待完成條目數: ${PENDING}"
```

給它加上執行權限（`chmod +x init.sh`）。再在根目錄放一個 `claude-progress.txt`，每次會話結束追加四五行固定格式的紀錄：

```text
[2026-12-10 10:15] feature=AUTH-001 status=done commit=a1b2c3d
verified: init.sh passed; auth e2e suite (4/4) passed
next: AUTH-002 (login rate-limit middleware)
notes: 限流計數依賴記憶體儲存，單元測試需清理狀態避免汙染
```

下一輪開工時，讀一遍交接日誌再跑一遍 `bash ./init.sh`，半分鐘內就能知道上次停在哪、目前分支健不健康。

---

## 四、Step 3 配好執行隔離：OS 沙盒、Worktree 與 MCP 權限

光靠應用層正規式黑名單防不住繞過：一條 base64 編碼的 Shell 命令或暫時腳本就能躲過去。真正靠譜的隔離得下沉到作業系統沙盒、Git 工作樹與工具白名單。

### 1. OS 級檔案系統與網路沙盒

Claude Code 在 `.claude/settings.json` 裡直接支援 OS 沙盒。Linux / WSL2 底層用 `bubblewrap`（`bwrap`）做檔案系統隔離、`socat` 做網路過濾，macOS 用內建的 `sandbox-exec`。建議把降級裸跑的口子關死：

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  }
}
```

三個欄位很直白：`enabled` 開沙盒；`allowUnsandboxedCommands: false` 禁止被攔下的命令退回宿主機重跑；`failIfUnavailable: true` 保證缺 `bwrap` 或 `socat` 時直接報錯停機，不會悄悄裸跑。

如果同時用 OpenAI Codex CLI，在 `~/.codex/config.toml` 裡把沙盒範圍與人工審批策略分開配：

```toml
# 限制寫入僅在目前工作區目錄內
sandbox_mode = "workspace-write"
# 只有嘗試越出沙盒或執行高危動作時才彈窗確認
approval_policy = "on-request"
```

需要同時跑多個分支任務時，疊一層 Git Worktree 隔開目錄：`claude --worktree feature-auth`（或者先手動 `git worktree add ../wt-auth -b feat/auth`）。每個 Agent 改自己的工作目錄，真改亂了把整個 worktree 刪掉就行，主分支不受影響。

### 2. MCP 權限：分開看暴露面與放行權

接上 MCP（Model Context Protocol）伺服器後，權限要拆成兩件事管：

- **暴露哪些工具（Exposure）**：載入進上下文的工具 Schema 越多，越佔 Token，也越容易誤呼叫。只掛載目前任務真用得上的伺服器。
- **允許呼叫哪些工具（Approval）**：靠 `permissions.allow` / `deny` 或 SDK 的 `allowed_tools` 白名單卡住執行權。

這裡有個容易忽略的坑：MCP 工具宣告裡的 `readOnlyHint` 是伺服器端自己標上去的，**只算參考提示（advisory only）**，不算安全邊界。如果伺服器端有 Bug 或隱式寫操作，標了 `readOnlyHint: true` 的工具照樣會改外部狀態，別拿它當免審放行的依據。

設定權限規則時，記住 Claude Code 的裁決順序（由高到低）：

```text
PreToolUse hooks  ──▶  deny rules  ──▶  ask rules  ──▶  permission modes  ──▶  allow rules
  (最高攔截權)          (硬拒絕)        (人工確認)         (如 plan/acceptEdits)    (白名單放行)
```

攔和放不一樣：`PreToolUse` 回傳拒絕或 `exit 2` 的優先級最高（哪怕開了 `bypassPermissions` 也能攔住），但 Hook 回傳 `allow` **繞不過** `settings.json` 裡的靜態 `permissions.deny`，兩層疊加生效。

---

## 五、Step 4 掛上 Hooks 與帶修復提示的 Linter

沒有即時回饋時，Agent 很容易一路改到底，最後交一坨帶報錯的程式碼。把常見攔截掛進 Hooks，出錯時立刻把原因回注給模型，它下一輪自己就能改回來。

### 1. 在 `.claude/settings.json` 註冊 `PreToolUse` 與 `Stop`

把上面的沙盒、靜態拒絕規則與兩類 Hook 合進同一份 `.claude/settings.json`：執行 Shell 命令前過一遍 `PreToolUse`，準備收工前過一遍 `Stop`。

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  },
  "permissions": {
    "deny": [
      "Read(.env)",
      "Read(.env.*)",
      "Bash(rm -rf *)",
      "Bash(git push --force*)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/pre_bash_guard.py"
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/stop_quality_gate.py"
          }
        ]
      }
    ]
  }
}
```

Claude Code 呼叫 Hook 時會透過 `stdin` 傳進含 `tool_name` 與 `tool_input` 的 JSON。約定很簡單：`exit 0` 放行，`exit 2` 硬攔下，並且把腳本印到 `stderr` 的文案餵回模型，讓它照著改。

### 2. `PreToolUse` 守衛腳本（`.claude/hooks/pre_bash_guard.py`）

攔住高危 Shell 命令，也順手擋住透過 Shell 重新導向覆寫 `feature_list.json` 的操作：

```python
#!/usr/bin/env python3
"""PreToolUse guard: block destructive shell commands and contract tampering."""
import json
import re
import sys

BLOCKED_PATTERNS = [
    (
        re.compile(r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*f\b|\brm\s+-[a-zA-Z]*f[a-zA-Z]*r\b"),
        "禁止執行 rm -rf。請改用 git clean -n 預演或精確刪除單一暫存檔案。",
    ),
    (
        re.compile(r"\bgit\s+push\b.*(?:--force|-f\b)"),
        "禁止強制推送遠端分支。如需同步提交，請先人工確認後再操作。",
    ),
    (
        re.compile(r"\bgit\s+reset\s+--hard\b"),
        "禁止使用 git reset --hard 丟棄改動。請改用 git checkout -- <file> 局部還原。",
    ),
    (
        re.compile(r"(?:>|tee\s+|sed\s+-i).*feature_list\.json"),
        "禁止透過 Shell 覆寫重寫 feature_list.json。請用 Edit 工具僅修改已驗證條目的 passes 欄位。",
    ),
]


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError as exc:
        print(f"[guard] 無法解析 Hook JSON 輸入: {exc}", file=sys.stderr)
        return 2

    cmd = str(payload.get("tool_input", {}).get("command", ""))
    for pattern, remediation in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            print(f"[guard BLOCKED] 命令觸發防線: {cmd}", file=sys.stderr)
            print(f"[remediation] {remediation}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

> 說明：`rm -rf` 與 `git push --force` 同時寫在 `permissions.deny` 與腳本裡是有意分層的——前者做硬拒絕，後者在被攔截時透過 `[remediation]` 告訴模型該換哪條安全命令。正規式本身只能防常見誤操作，防刻意繞過還是要靠前面的 OS 沙盒與下面的 `Stop` 校驗。

### 3. `Stop` 收尾校驗腳本（`.claude/hooks/stop_quality_gate.py`）

在模型準備交卷前，檢查 `feature_list.json` 的 JSON 結構與必填欄位還在，順手跑一遍 10 秒內能結束的型別檢查。開頭先判斷 `stop_hook_active`，防止修不過時陷進無窮迴圈：

```python
#!/usr/bin/env python3
"""Stop hook quality gate: validate contract schema and run fast lint."""
import json
import subprocess
import sys
from pathlib import Path

REQUIRED_KEYS = {"id", "category", "description", "steps", "passes"}


def check_feature_contract(path: Path) -> str | None:
    if not path.exists():
        return "缺少 feature_list.json，請先確認工作區檔案完整。"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return f"feature_list.json JSON 語法損壞：{exc}"
    if not isinstance(data, list) or not data:
        return "feature_list.json 必須是非空陣列。"
    for idx, item in enumerate(data):
        if not isinstance(item, dict) or not REQUIRED_KEYS.issubset(item):
            return f"feature_list.json 第 {idx} 項缺少必填欄位：{sorted(REQUIRED_KEYS)}"
        if not isinstance(item.get("passes"), bool):
            return f"feature_list.json 第 {idx} 項 passes 必須為布林值。"
    return None


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError:
        payload = {}

    # 防止 Stop 門禁連續阻斷導致無窮迴圈
    if payload.get("stop_hook_active"):
        return 0

    err = check_feature_contract(Path("feature_list.json"))
    if err:
        print(f"[stop-gate BLOCKED] {err}", file=sys.stderr)
        return 2

    if Path("package.json").exists():
        res = subprocess.run(
            ["npm", "run", "--silent", "typecheck"],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if res.returncode != 0:
            msg = (res.stderr or res.stdout).strip()[-600:]
            print(f"[stop-gate BLOCKED] typecheck 未通過：\n{msg}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

兩條 Hook 的完整互動如下：

{% mermaid %}
sequenceDiagram
    participant Agent as Coding Agent
    participant Gate as Hook Gate
    participant Env as Sandbox / Linter
    participant Repo as Git Repo

    Agent->>Gate: PreToolUse (stdin JSON)
    alt 命中高危正規式
        Gate-->>Agent: exit 2 + stderr 修復提示
        Agent->>Agent: 改寫安全命令重試
    else 校驗放行
        Gate->>Env: exit 0 放行執行
        Env->>Repo: 沙盒內寫檔案 / 跑測試
        Env-->>Agent: 回傳執行輸出
    end

    Agent->>Gate: Stop 準備結束會話
    Gate->>Env: 校驗 JSON 清單 + 快速 Lint
    alt 檢查未通過
        Gate-->>Agent: exit 2 + stderr 報錯行號
        Agent->>Agent: 修復遺留問題
    else 全部通過
        Gate-->>Agent: exit 0 允許交付
    end
{% endmermaid %}

### 4. 把修復建議寫進自訂 Linter 錯誤訊息裡

普通 linter 只報一句 `Import forbidden`，模型經常要猜兩三輪才改對。OpenAI 分享的 Codex 做法很實用：把每個業務域固定成 6 層單向依賴：

```text
Types ──▶ Config ──▶ Repo ──▶ Service ──▶ Runtime ──▶ UI
```

日誌、權限驗證這類橫切能力統一從 `Providers` 注入。一旦偵測到反向引用（例如 `Repo` 匯入了 `Service`），錯誤訊息直接帶出改法：

```text
[ARCH-001] 依賴方向違規: src/repo/user_repo.ts 匯入了 src/service/auth.ts
允許順序: Types -> Config -> Repo -> Service -> Runtime -> UI
修復指引: 請將共用型別下沉至 src/types/，或透過 Providers 介面向 Service 注入依賴。
```

模型看到這條提示不用再去翻架構文件，一般一輪就能改對。更多 Hook 編排細節可看 [用 Hooks 保衛你的 Claude Code 工作流](/zh-tw/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) 和 [AGY 專案級極速門禁](/zh-tw/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)。

---

## 六、配完先跑一遍自檢，順手避開 3 個常見坑

檔案放齊後別急著派發任務，先跑下面 5 條命令驗證設定有沒有生效：

```bash
# 1) 校驗 feature_list.json 結構與欄位完整（預期退出碼 0，輸出條目數）
jq -e 'select(type == "array" and all(.[]; has("id") and has("category") and has("description") and has("steps") and (.passes | type == "boolean"))) | length' feature_list.json

# 2) 模擬高危命令觸發 PreToolUse 攔截（預期退出碼 2，stderr 印出 [guard BLOCKED]）
printf '{"tool_name":"Bash","tool_input":{"command":"rm -rf build/"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 3) 模擬安全命令放行（預期退出碼 0，無 stderr 輸出）
printf '{"tool_name":"Bash","tool_input":{"command":"git status --short"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 4) 驗證 Stop 收尾門禁自檢（預期退出碼 0）
printf '{"stop_hook_active":false}' \
  | python3 .claude/hooks/stop_quality_gate.py; echo "exit=$?"

# 5) 驗證基線冒煙腳本與 OS 沙盒依賴（預期退出碼 0）
bash ./init.sh && ((command -v bwrap && command -v socat) || command -v sandbox-exec)
```

預期結果：第 1 條印出一個正整數（例如 `2`）；第 2 條印出 `[guard BLOCKED]`、`[remediation]` 與 `exit=2`；第 3、4 條靜默回傳 `exit=0`；第 5 條印出 `[init] 基線正常` 並輸出沙盒命令路徑。

最後提醒 3 個搭環境時最容易踩的坑：

- **別把耗時幾分鐘的全量測試塞進 `Stop` Hook**：模型每次準備停手都會觸發 `Stop`，超過十幾秒甚至逾時，會拖死互動甚至把 Agent 卡進無窮迴圈。`Stop` 裡只放 10 秒內能跑完的契約校驗、型別檢查與改動檔案 Lint，全量單元測試與 E2E 留給明確驗收步驟或 CI。
- **別只信 `readOnlyHint` 或提示詞裡的「不要刪庫」**：涉及外部寫操作、敏感目錄或正式環境憑證，只能靠 OS 沙盒、`permissions.deny` 與 `PreToolUse` 攔住。
- **別把 `AGENTS.md` 當補丁本一直往裡追加**：每次出錯就加十行文字，兩週後衝破 200 行反而稀釋核心約束。機械檢查下沉給 linter，高危攔截交給 Hook，長說明放 `docs/`，根目錄盡量保持乾淨。

---

**相關閱讀**

- [Agent Harness 工程化筆記 · 目錄](/zh-tw/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness 教學：跨會話與多 Agent](/zh-tw/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/)
- [Agent Harness 避坑筆記：大廠復盤經驗](/zh-tw/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)
