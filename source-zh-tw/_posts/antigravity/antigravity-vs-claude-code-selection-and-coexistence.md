---
title: Google Antigravity（AGY）vs Claude Code 實戰選型與雙工具協作指南
date: 2026-12-08 12:15:00
updated: 2026-12-08 12:15:00
tags:
  - Antigravity
  - Claude Code
  - 工程化實戰
  - 工作流與入門
categories:
  - Antigravity 實戰
description: 深度重度使用 Google Antigravity（AGY）與 Claude Code 後的硬核橫向對比：從產品形態、Rules/Skills 預算、Hooks 攔截覆寫、多 Agent 編排到 OS 沙盒的 8 維度拆解，附場景選型決策樹與單一儲存庫零衝突共存方案。
cover: /img/antigravity/agy-vs-claude-code-cover.webp
---

站裡現在有兩套體量接近的實戰連載：一套是寫完 43 篇的 **Claude Code**（入門精讀 + 工程踩坑），另一套是 21 篇的 **Google Antigravity（簡稱 AGY）**（官方模組拆解 + 本機工程化）。也正因為兩個工具我都拿真實儲存庫長期當主力跑過，後台被問得最多的問題從「怎麼裝」變成了更現實的一句：

> **Google Antigravity 和 Claude Code 到底選哪一個？手邊已經配好一套，值不值得切換，或者乾脆兩個一起用？**

這篇不唸官網宣傳冊，也不做「誰秒殺誰」的口水戰，直接從**日常寫程式碼、帶專案、跑長時自動化**的真實體感出發，拆清三件事：

1. **8 個核心工程維度的硬核實測對比**（把容易被宣傳語遮住的底層機制差異攤開）；
2. **選型決策樹**（什麼場景 AGY 更順手、什麼場景 Claude Code 更穩、什麼時候雙開回報最高）；
3. **單一儲存庫零衝突共存架構**（`AGENTS.md` + `CLAUDE.md`、Skills、MCP 和 Hooks 怎麼收攏成單一事實源，避免維護兩套組態越改越歪）。

<!-- more -->

---

## 一、8 個核心工程維度硬核對比

兩款工具表面上看很像——都有終端機 CLI、都支援 MCP、都有 Rules/Skills/Hooks 和多 Agent。但真正把它們放進多儲存庫、CI 自動化和長上下文任務裡跑上幾週，底層設計哲學的分岔非常明顯：

| 對比維度 | Google Antigravity（AGY） | Claude Code | 實戰體感差異 |
| :--- | :--- | :--- | :--- |
| **產品形態與入口** | 四端一體：`agy` CLI + Antigravity 2.0 桌面端 + 獨立 IDE + Python SDK，共用同一套組態 | 以 `claude` CLI 為核心，搭配 VS Code / JetBrains 外掛、Desktop、Web 與 Remote Control | AGY 桌面端並行檢視多工作階段和內建 IDE 的整合度更高；Claude Code 在純終端機輕快感與生態外掛廣度上成熟度高 |
| **規則發現與預算控制** | 支援 `AGENTS.md` / `GEMINI.md` 與 `.agents/rules/`，單檔上限 **24 KB**，具顯式 **20,000 Token 預算與降級機制** | 以 `CLAUDE.md`（全域/專案/子目錄）+ `.claude/rules/` 為核心，支援 `@path` 引用與自動記憶 | AGY 對「規則寫太長撐爆上下文」有硬護欄；Claude Code 寫法更自由，但規則一胖就容易稀釋注意力 |
| **Skills 與指令載入** | `SKILL.md` 強制完整 YAML frontmatter（缺 `name` 會被丟棄），天然按需漸進揭露 | 支援 `.claude/skills/` 與 `.claude/commands/`，相容無 frontmatter 寫法，社群現成技能包極多 | Claude Code 上手容錯更高；AGY 驗證更嚴，反而逼著團隊把觸發描述寫規範 |
| **Hooks 攔截與覆寫** | `hooks.json` 支援 `PreToolUse` / `PostToolUse` / `Stop` 等事件，支援直接 **`overwrite` 覆寫工具參數** 與 `continuationActive` 防無窮迴圈 | `settings.json` 定義命令鉤子，透過結束代碼與 JSON 輸出做阻斷、上下文注入與收尾檢核 | AGY 的參數原地覆寫（如自動補安全旗標）很順手；Claude Code 的鉤子契約簡潔，社群範本最多 |
| **多 Agent 編排** | 三層階梯：`Subagents`（輕量委派）+ `/swarm`（共用看板多角色協作）+ `run_workflow`（Python 編排腳本），支援 `inherit`/`branch`/`share` 工作區隔離 | 內建 `Agent` / 自訂 `.claude/agents/` 子代理，支援 `isolation: "worktree"` 隔離與背景執行 | 常規並行拆分兩邊都很強；涉及**程式碼化編排**（扇出/歸併/多階段管線）時 AGY 的 `run_workflow` 和 `/swarm` 優勢明顯 |
| **排程與背景自動化** | 內建 `/schedule`（一次性計時器 + Cron）與 `sidecar.json` 背景常駐服務，另配無頭 `agy -p` | 內建 `/loop` 與 Scheduled Tasks、無頭 `claude -p`，加上官方 GitHub Actions / GitLab CI 範本 | AGY 適合在工作階段內順手掛非同步等待與 Sidecar；Claude Code 的 CI/CD 官方整合範本開箱即用 |
| **安全沙盒與權限引擎** | `Deny > Ask > Allow` 規則樹 + 原生 OS 終端機沙盒（預設隔離網路與工作區外讀寫，單條指令按需 `BypassSandbox`） | 精細權限白名單/黑名單 + 多級權限模式（Default / Plan / AcceptEdits / Bypass）+ 沙盒模式 | AGY 的「預設沙盒自動跑、僅單條指令提權」在連續自動化時確認彈窗更少；Claude Code 的權限粒度在團隊稽核裡非常直觀 |
| **二次開發與可程式化介面** | 官方 `google-antigravity` 非同步 Python SDK，可直接串流處理 `thoughts` 與強型別 `tool_calls` 做斷言 | Claude Agent SDK + `claude -p --output-format stream-json` | 如果要把 Agent 嵌進內部評測或服務編排，AGY 的強型別 `tool_calls` 串流很省膠水程式碼 |

{% note info %}
**先別把「遷移」和「選型」混為一談**：如果你已經決定從 Claude Code / Cursor 單向遷到 AGY，具體檔案對照表、工具名稱轉換坑和 `migrate-agent-settings` 四步可逆遷移流程，已經在 [Python SDK 二次開發與 Claude Code 完整遷移對照](/zh-tw/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) 寫全了；本文重點解決「怎麼選」和「怎麼同時用好」。
{% endnote %}

---

## 二、實戰選型決策樹：什麼時候該用誰？

與其糾結「誰綜合分更高」，不如直接按你手邊這週最重的工作流類型做切分：

{% mermaid %}
flowchart TD
    START["明確目前主戰場"] --> Q1{"核心需求是多工作階段並行 /<br/>Python 工作流編排 / 原生沙盒長跑?"}
    Q1 -->|"是"| AGY["主力選 Google Antigravity（AGY）<br/>配合 /swarm · run_workflow · 2.0 桌面端"]
    Q1 -->|"否"| Q2{"核心需求是深度單一儲存庫重構 /<br/>極速 CLI 互動 / 現成 GitHub Actions CI?"}
    Q2 -->|"是"| CC["主力選 Claude Code<br/>配合 CLAUDE.md · Worktree Subagents · CI 範本"]
    Q2 -->|"否"| Q3{"團隊成員習慣不同，或需要<br/>雙模型交叉審查 / 配額互補?"}
    Q3 -->|"是"| DUAL["單一儲存庫雙工具共存架構<br/>共用核心規範 + 薄配接層 + 交叉 Review"]
    Q3 -->|"否"| TRIAL["先在單一儲存庫各跑 3 天真實需求<br/>依修改正確率與人工打斷次數拍板"]
{% endmermaid %}

### 1. 優先把 Google Antigravity（AGY）當主力的 4 種場景

- **需要長時間無人值守跑閉環**：例如改完程式碼自動建置、推送線上、掛 `/schedule` 盯 GitHub Actions 並在部署後啟動 Chrome DevTools 驗收。AGY 的終端機預設沙盒能把 90% 的唯讀與本機建置指令無彈窗放行，人不用守在螢幕前點確認。
- **重度多 Agent / 管線編排**：例如一次性把一篇長文並行翻譯成 6 種語言並跑統一品質檢核，或者用 `run_workflow` 對幾十個模組做扇出稽核並聚合報告。
- **同時盯著多個專案與多端入口**：Antigravity 2.0 桌面端 + Remote Control + 獨立 IDE 共用一份 `~/.gemini/config/`，從終端機切到桌面看並行工作階段狀態很連貫。
- **要把 Agent 接進 Python 自動化評測**：直接用 `google-antigravity` SDK 斷言 `tool_calls` 邊界，比自己解析 CLI stdout 穩得多。

### 2. 優先把 Claude Code 當主力的 4 種場景

- **複雜舊程式碼庫的深度推理與大塊重構**：面對跨幾十個檔案的業務邏輯梳理、隱蔽並行 Bug 定位或一次性架構大改，Claude 模型在邊界條件拿捏和程式碼審慎度上依然是第一梯隊。
- **純終端機極簡主義 + 社群現成生態**：已經在團隊裡跑熟 `CLAUDE.md`、現成的社群 Skills 與官方 `claude-code-action`（GitHub PR 自動 Review / 修復），沒有必要為了換工具而推翻現有管線。
- **精細化互動節奏**：習慣在終端機裡小步快跑、頻繁用 Plan Mode 討論設計再放手執行，Claude Code 的節奏非常順手。
- **CI/CD 原生掛接**：GitHub Actions、GitLab CI 與 Slack 聯動文件齊備，團隊落地阻力最小。

### 3. 什麼時候直接「雙開共存」最划算？

當你的日常開發已經重度依賴 AI 編碼時，單一工具往往會撞上兩個天花板：**配額/速率限制**與**單一模型的思維盲區**。把一個當主力施工、另一個當獨立審查員與配額備援，往往比把某一個調校到 100 分的邊際收益高得多。

---

## 三、單一儲存庫零衝突共存架構（Single Source of Truth）

很多人雙開兩週後放棄，原因只有一個：**儲存庫裡同時躺著 `AGENTS.md`、`CLAUDE.md`、`.agents/skills/`、`.claude/skills/` 和兩份 Hooks，改了一邊忘改另一邊，規則越飄越遠。**

解決組態漂移的核心原則就一句話：**業務規範與腳本只寫一份（Single Source of Truth），工具專屬目錄只做薄配接層。**

{% mermaid %}
flowchart LR
    SSOT["儲存庫單一事實源<br/>docs/ai-conventions.md<br/>scripts/guard-check.py"] --> AGY_ADAPT["AGY 配接層<br/>AGENTS.md（索引引用）<br/>.agents/hooks.json<br/>.agents/skills/"]
    SSOT --> CC_ADAPT["Claude Code 配接層<br/>CLAUDE.md（@docs/ai-conventions.md）<br/>.claude/settings.json<br/>.claude/skills/"]
    AGY_ADAPT --> RUNTIME_A["agy CLI / 2.0 / IDE"]
    CC_ADAPT --> RUNTIME_C["claude CLI / VS Code / CI"]
{% endmermaid %}

### 1. 推薦的儲存庫目錄配置

在團隊儲存庫根目錄按下面這樣分層，所有共用邏輯都落在工具無關的路徑裡：

```text
your-repo/
├── docs/
│   └── ai-conventions.md          # 唯一事實源：架構邊界、測試指令、提交規範、禁區
├── scripts/
│   └── ai-guard.py                # 工具無關的檢核腳本（辨識雙協定 stdin JSON）
├── AGENTS.md                      # AGY 入口（控制在 2~4 KB，指向核心規範）
├── CLAUDE.md                      # Claude Code 入口（用 @docs/ai-conventions.md 引入）
├── .agents/
│   ├── rules/                     # AGY 依路徑 glob 觸發的細粒度規則
│   ├── skills/                    # 規範寫好 YAML frontmatter 的共用 Skill 源目錄
│   └── hooks.json                 # AGY 生命週期鉤子，呼叫 scripts/ai-guard.py
└── .claude/
    ├── skills -> ../.agents/skills  # 或 CI 檢核同步，避免維護兩套 SKILL.md
    └── settings.json              # Claude Code 鉤子與權限，同樣呼叫 scripts/ai-guard.py
```

### 2. `AGENTS.md` 與 `CLAUDE.md` 的薄配接器寫法

**不要把 300 行規範複製貼上到兩個檔案裡。** 把共通約束全部寫進 `docs/ai-conventions.md`，兩端入口各自只保留 15~30 行差異化指令：

- **`CLAUDE.md` 範例**（利用 Claude Code 原生 `@` 檔案展開能力）：

```markdown
# Project Instructions (Claude Code)

@docs/ai-conventions.md

## Claude Code Specific
- 修改核心模組前先切入 Plan Mode 對齊影響範圍。
- 並行研究或獨立重構子任務優先使用 `isolation: "worktree"` 子代理。
```

- **`AGENTS.md` 範例**（遵循 AGY 24 KB 單檔上限與精簡預算原則）：

```markdown
# Project Instructions (Antigravity)

本專案所有架構約束、測試指令與發佈禁區統一維護在 `docs/ai-conventions.md`；
執行任何修改或發佈任務前，先讀取該檔案並以其中約定為準。

## Antigravity Specific
- 優先在預設終端機沙盒中執行建置與測試，僅網路/認證單條指令申請提權。
- 涉及多檔案扇出稽核或批次改寫時，優先使用 Subagents 或 `run_workflow`。
```

{% note warning %}
**一個高頻暗坑**：不要在 `AGENTS.md` 或 `CLAUDE.md` 裡寫死對方專屬的工具名（例如「必須呼叫 `Bash` 工具」或「必須使用 `run_command`」）。規則裡只描述**工程意圖與驗證指令**（例如「提交前必須執行 `pytest tests/unit` 並確認結束代碼為 0」），具體呼叫哪個工具留給各自執行期決定。
{% endnote %}

### 3. Skills 複用與 MCP 延遲載入防爆上下文

- **Skills 只維護一份，依更嚴的格式寫**：AGY 要求 `SKILL.md` 必須有完整的 YAML frontmatter（且 `name` 與目錄名完全一致、`description` 非空），而 Claude Code 向下相容這套格式。因此**統一以 AGY 規範編寫 `SKILL.md`**，放進 `.agents/skills/`，再透過符號連結或同步腳本暴露給 `.claude/skills/`，就能一份兩用。
- **MCP 按需啟用，絕不全量常駐**：兩邊都最怕把十幾個 MCP Server 的上百個工具 Schema 全塞進首輪上下文。只把每天必用的 1~2 個通用 MCP 留在全域，專案專用的資料庫/監控/瀏覽器 MCP 放到儲存庫層級組態或依延遲載入代理按需喚醒（具體做法可看 [MCP 延遲載入代理與 Chrome 工作階段分頁群組](/zh-tw/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)）。

### 4. 一份腳本同時承接兩邊 Hooks 的「雙協定」技巧

AGY 和 Claude Code 的 Hook 都是透過 `stdin` 傳 JSON，但欄位命名和工具名略有差異（例如指令工具一邊叫 `run_command`，一邊叫 `Bash`）。在 `scripts/ai-guard.py` 入口做一層 10 行轉接層，就能一套門禁邏輯管住兩個工具：

```python
import json
import sys

def normalize_hook_event(raw: dict) -> tuple[str, str]:
    """統一提取 (邏輯動作類型, 指令或目標路徑)，相容 AGY 與 Claude Code。"""
    tool = raw.get("tool_name") or raw.get("tool") or ""
    tool_input = raw.get("tool_input") or raw.get("input") or {}

    if tool in ("run_command", "Bash"):
        cmd = tool_input.get("CommandLine") or tool_input.get("command") or ""
        return "shell", cmd
    if tool in ("edit_file", "write_file", "Edit", "Write", "MultiEdit"):
        target = tool_input.get("Path") or tool_input.get("file_path") or ""
        return "file_write", target
    return "other", ""

if __name__ == "__main__":
    payload = json.load(sys.stdin)
    kind, value = normalize_hook_event(payload)
    # 下面寫統一的阻斷邏輯：例如禁止直接 push --force 或改動 .env 憑證
    if kind == "shell" and "git push" in value and "--force" in value:
        print("Blocked: force-push is forbidden by project policy.", file=sys.stderr)
        sys.exit(2)
```

這套雙協定思路在真實專案裡非常省心，詳細落地案例（含 AST 級程式碼檢查和唯讀資料庫防線）可以參考 [專案級 `.agent/` 隔離、雙協定 Hooks 與唯讀外掛](/zh-tw/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)。

---

## 四、雙工具日常協同的 3 套高收益打法

真正讓 1 + 1 > 2 的，不是「今天用 A、明天換 B」，而是讓兩個工具在同一條交付鏈路裡扮演不同角色：

### 打法 1：交叉 Code Review（消除單模型盲區）

同一個模型自己寫完程式碼再自己 Review，很容易沿著剛才的思維慣性把邊界 Bug 放過去。實戰裡最簡單有效的做法是：
- **施工方**（例如 AGY 或 Claude Code）在獨立分支完成實作與單元測試；
- **審查方**（換另一款工具，開啟唯讀模式或 Review Skill）直接讀 `git diff master...HEAD`，專門抓邏輯漏洞、並行競態、回滾風險與過度設計；
- 審查意見回饋給施工方收斂修復。

這一步往往只需要 2~3 分鐘，卻能穩定攔掉不少「單元測試全綠但線上會踩雷」的邊界缺陷。

### 打法 2：長時管線交給 AGY，複雜核心重構交給 Claude Code

- **AGY 承接工程交付鏈**：本機建置 → 自動化批次改寫/多語種翻譯 → 提交推送 → `/schedule` 盯 CI 狀態 → Chrome DevTools 實機驗收。靠預設沙盒 + 多 Agent 並行，把瑣碎但耗時的環節壓到全自動。
- **Claude Code 承接高密度設計攻堅**：需求模糊時的方案權衡、舊有大型模組的漸進式重構、核心演算法與資料結構重設計。

### 打法 3：配額錯峰分流與故障無縫備援

重度使用時，單一平台偶爾會遇到尖峰速率限制、模型容量抖動或長工作階段上下文老化。因為儲存庫已經依第三節做好了**單一事實源（`docs/ai-conventions.md` + 共用 Skills + 雙協定 Hooks）**，遇到限流時直接 `git status` 檢查工作區乾淨度，切到另一個工具讀取同一份計畫文件就能無縫續跑，完全不用重新交代一遍專案規矩。

---

## 五、總結與站內一站式延伸閱讀

一句話收口：

- **只選一個起步**：偏愛**多端整合、預設沙盒長跑、多 Agent 與 Python 編排**，先上 **Google Antigravity（AGY）**；偏愛**純終端機深度重構、成熟社群生態與官方 CI 範本**，先上 **Claude Code**。
- **長期重度開發**：別做單選題，花 20 分鐘把儲存庫改造成 **`docs/ai-conventions.md` 單一事實源 + 薄配接層 + 雙協定 Hooks**，把兩款工具變成互為審查員與備援的組合拳。

想繼續把某一邊用透，可以直接按需跳進站內對應的完整體系：

- **Google Antigravity 主線（15 篇）**：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
- **AGY 工程化進階（6 篇）**：[Google Antigravity（AGY）工程化實戰 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-advanced-series-index/)
- **AGY 高頻速查**：[Google Antigravity（AGY）高頻實戰 FAQ：安裝登入、/fork、Browser Extension 與多工作階段避坑](/zh-tw/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- **從 Claude Code 單向遷移**：[Python SDK 二次開發與 Claude Code 完整遷移對照](/zh-tw/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)
- **Claude Code 主線（32 篇）**：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- **Claude Code 進階實戰（11 篇）**：[Claude Code 實戰進階 · 目錄](/zh-tw/2026/04/07/ai-tools/claude-code-advanced-series-index/)
