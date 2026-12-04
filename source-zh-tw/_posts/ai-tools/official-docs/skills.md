---
title: 精讀官方文件：Agent Skills（技能擴充）
date: 2026-03-21 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - Skills 與 Plugins
categories: [AI 工具系列]
series: claude-code
series_index: 9
description: Skills 是 Claude Code 的模組化能力擴充機制，透過 SKILL.md 檔案定義，可由 Claude 自動辨識或由使用者手動呼叫。本文詳解建立流程、Frontmatter 設定、參數傳遞、動態上下文注入與 Subagent 隔離執行。
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/zh-TW/skills
---

> 💬 hippo：這是 Claude Code 官方文件精讀系列的其中一篇。

---

## 一、Skills 是什麼

Skills（技能）是 Claude Code 的模組化能力擴充機制。核心概念很單純：你撰寫一個 `SKILL.md` 檔案，將特定領域的知識或操作步驟打包進去，Claude 在相關情境下就會自動讀取並套用，你也可以透過 `/skill-name` 手動觸發。

幾個關鍵重點：

- **SKILL.md 驅動**：每個 Skill 的核心就是一個 Markdown 檔案，Claude 會將它納入工具箱，在需要時自動載入
- **自訂指令已整併**：舊版的自訂指令（`.claude/commands/`）已經整併至 Skills 中，原有檔案仍可正常運作，但 Skills 提供了更豐富的功能——支援多檔案組織、呼叫控制與自動發現
- **開放標準**：Skills 遵循 Agent Skills 開放標準，這意味著同一套 Skill 檔案可在多個相容的 AI 工具中共用，並不限於 Claude Code

<!-- more -->

---

## 二、官方教學精讀

### 2.1 內建 Skills 與儲存位置

Claude Code 內建 5 個隨附 Skills，每個工作階段皆可直接使用。它們屬於提示詞驅動（prompt-based），能為 Claude 提供詳盡的操作腳本：

| Skill | 用途 | 範例 |
|-------|------|------|
| `/batch` | 並行編排大規模變更，拆分為獨立單元並各自建立 PR | `/batch migrate src/ from Solid to React` |
| `/claude-api` | 載入 Claude API 參考資料（Python、TS、Java、Go 等） | 匯入 `anthropic` 套件時自動啟用 |
| `/debug` | 啟用除錯日誌並排查問題 | `/debug connection timeout` |
| `/loop` | 依指定間隔重複執行提示詞 | `/loop 5m check if the deploy finished` |
| `/simplify` | 審查最近變更的檔案，找出程式碼品質問題 | `/simplify focus on memory efficiency` |

**儲存位置與優先順序**

Skills 依儲存位置分為四個層級，高優先順序會覆寫低優先順序：

| 層級 | 路徑 | 適用範圍 |
|------|------|---------|
| 企業 | 受管設定組態 | 組織內所有使用者 |
| 個人 | `~/.claude/skills/<skill-name>/SKILL.md` | 你的所有專案 |
| 專案 | `.claude/skills/<skill-name>/SKILL.md` | 僅限此專案 |
| 外掛 | `<plugin>/skills/<skill-name>/SKILL.md` | 啟用外掛的位置 |

外掛 Skills 採用 `plugin-name:skill-name` 命名空間，不會與其他層級的同名 Skill 發生衝突。

**Monorepo 自動發現**

在 Monorepo 中，Claude Code 會自動從巢狀的 `.claude/skills/` 目錄中探索 Skills：

```text
my-monorepo/
├── .claude/skills/           # 根目錄 skills
├── packages/
│   ├── frontend/
│   │   └── .claude/skills/   # frontend 專屬 skills
│   └── backend/
│       └── .claude/skills/   # backend 專屬 skills
```

編輯 `packages/frontend/` 中的檔案時，Claude 會同時載入根目錄與 frontend 目錄下的 Skills。透過 `--add-dir` 加入的目錄中的 Skills 同樣會自動載入，並支援即時變更偵測——修改 Skill 檔案後，無須重新啟動 Claude Code。

### 2.2 建立 Skill 與 Frontmatter 設定

**建立流程三步驟：**

```bash
# 第一步：建立 Skill 目錄
mkdir -p .claude/skills/my-skill

# 第二步：撰寫 SKILL.md（frontmatter + markdown 內容）
# 第三步：測試（自動呼叫或 /my-skill 手動觸發）
```

一個完整的 Skill 範例——部署至正式環境：

```markdown
---
name: deploy
description: Deploy the application to production
disable-model-invocation: true
---

Deploy $ARGUMENTS to production:

1. Run the test suite
2. Build the application
3. Push to the deployment target
4. Verify the deployment succeeded
```

在這個範例中，`disable-model-invocation: true` 確保 Claude 不會自動觸發部署——只有在你手動輸入 `/deploy` 時才會執行，藉此避免誤操作。

**Frontmatter 完整欄位說明：**

| 欄位 | 必填 | 說明 |
|------|------|------|
| `name` | 否 | 顯示名稱，僅限小寫字母、數字與連字號，最多 64 個字元；省略時預設使用目錄名稱 |
| `description` | 建議 | 功能與使用時機描述，Claude 會據此判斷何時自動載入，務必填寫 |
| `argument-hint` | 否 | 自動補全提示，例如 `[issue-number]` 或 `[filename] [format]` |
| `disable-model-invocation` | 否 | `true` = 禁止 Claude 自動呼叫，僅能透過 `/skill-name` 手動觸發 |
| `user-invocable` | 否 | `false` = 從 `/` 選單中隱藏，適用於背景知識類 Skill |
| `allowed-tools` | 否 | Skill 作用期間免授權即可使用的工具清單，支援萬用字元如 `Bash(gh *)` |
| `model` | 否 | Skill 作用期間指定的模型 |
| `effort` | 否 | 工作量層級：`low`/`medium`/`high`/`max`，會覆寫工作階段預設層級 |
| `context` | 否 | 設為 `fork` 時，於獨立分支的 subagent 隔離上下文中執行 |
| `agent` | 否 | `context: fork` 時使用的 subagent 類型：`Explore`/`Plan`/`general-purpose`/自訂 |
| `hooks` | 否 | 僅套用於此 Skill 生命週期的 hooks 設定 |

**呼叫控制矩陣**

兩個關鍵 frontmatter 欄位可組合出三種呼叫模式：

| 設定 | 使用者可呼叫 | Claude 可呼叫 | 典型情境 |
|------|----------|-------------|---------|
| （預設） | 是 | 是 | 通用工具，自動與手動皆可使用 |
| `disable-model-invocation: true` | 是 | 否 | 高風險操作，例如部署、刪除 |
| `user-invocable: false` | 否 | 是 | 背景知識、程式碼規範 |

**內容類型選擇**

Skill 內容可分為兩類：**參考內容**——程式碼規範、API 約定等知識，以內嵌方式執行，由 Claude 直接融入目前對話；**任務內容**——部署、程式碼產生等分步驟操作，通常搭配 `context: fork` 在隔離環境中執行，避免污染主對話上下文。

### 2.3 參數傳遞與動態上下文注入

**字串替換變數**

| 變數 | 說明 |
|------|------|
| `$ARGUMENTS` | 呼叫時傳入的全部參數 |
| `$ARGUMENTS[N]` 或 `$N` | 依索引存取特定參數，例如 `$0`（第一個）、`$1`（第二個） |
| `${CLAUDE_SESSION_ID}` | 目前工作階段 ID，可用於產生唯一識別碼 |
| `${CLAUDE_SKILL_DIR}` | Skill 所在目錄路徑，便於參照隨附的腳本與檔案 |

執行 `/migrate-component SearchBar React Vue` 時：`$0` → `SearchBar`，`$1` → `React`，`$2` → `Vue`。

**動態上下文注入**

`` !`command` `` 語法是 Skills 的殺手級特性。它會在 Claude 接收到內容**之前**先執行 shell 指令，並以輸出結果替換預留位置，藉此取得即時資料：

```markdown
---
name: pr-summary
description: Summarize changes in a pull request
context: fork
agent: Explore
allowed-tools: Bash(gh *)
---

## Pull request context
- PR diff: !`gh pr diff`
- PR comments: !`gh pr view --comments`
- Changed files: !`gh pr diff --name-only`

## Your task
Summarize this pull request, focusing on:
1. What changed and why
2. Potential risks or issues
3. Suggested improvements
```

執行流程：每個 `` !`command` `` 會立即執行 → 輸出結果替換 Skill 內容中的預留位置 → Claude 接收到包含真實 PR 資料的完整提示詞。搭配 `context: fork` 與 `agent: Explore`，整段分析便能在隔離的唯讀 subagent 中完成。

**Skills 與 Subagents 協作比較**

| 維度 | Skills | Subagents |
|------|--------|-----------|
| 定義方式 | `SKILL.md` + frontmatter | `.claude/agents/` 目錄下的 `.md` 檔案 |
| 呼叫方式 | 自動載入或 `/name` 手動觸發 | 透過 `context: fork` + `agent` 欄位參照 |
| 上下文 | 預設內嵌，亦可透過 `fork` 隔離 | 始終在隔離上下文中執行 |
| 適用情境 | 知識注入 + 任務編排 | 複雜的獨立任務執行 |
| 權限控制 | `allowed-tools` 欄位 | 於 Agent 定義中指定 |

兩者也能巢狀協作：Skill 可透過 `context: fork` + `agent` 欄位呼叫 Subagent，而 Subagent 內部又能載入對應的 Skills。

**權限控制**

在 `/permissions` 中可以精確控管允許執行的 Skills：

```yaml
# 停用所有 Skills
Skill

# 只允許特定 Skills
Skill(commit)
Skill(review-pr *)

# 拒絕特定 Skills
Skill(deploy *)
```

`Skill(name)` 為精確比對，`Skill(name *)` 則為帶參數的前綴比對。若 Skill 觸發過多，或描述載入超出預算，可以調高字元上限：

```bash
export SLASH_COMMAND_TOOL_CHAR_BUDGET=20000
```

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我實際專案中的使用心得：

### 3.1 專案級 Skills 的組織實踐

在我的部落格專案中，`.claude/skills/` 下放置了多個 Skill：`doc-writer`（文件重寫執行器）、`evaluator`（文章評分器）、`planner`（寫作規劃器）。實際使用下來，我深刻體會到儲存位置選擇的重要性——這些 Skill 應該放在專案層級（`.claude/skills/`）而非個人層級（`~/.claude/skills/`），因為它們與專案結構高度耦合，放在專案內也能讓團隊協作時的其他成員直接使用。

### 3.2 context:fork 隔離執行

評分系統中的 evaluator Skill 採用了 `context: fork` + 自訂 agent，在隔離環境中執行評分邏輯。如此一來，評分過程中大量的檔案讀取與中間運算都不會污染主對話上下文，主對話能保持精簡乾淨，只接收最終的評分結果與建議。在使用 `context: fork` 之前，跑完一輪評分就讓主對話的 token 消耗暴增，加上隔離後這個問題就徹底解決了。

### 3.3 用 allowed-tools 鎖定權限

doc-writer Skill 設定了 `allowed-tools: Bash(gh *)` 來限制工具權限，確保該 Skill 只能執行 git 相關操作，不會意外改動評分設定或其他專案檔案。這比在 `/permissions` 中做全域設定更加精細——僅在此 Skill 作用期間授權，Skill 結束後權限就會自動收回。

---

## 四、常見問題

**Q: Skill 沒有被自動觸發怎麼辦？**

請檢查 `description` 欄位是否包含使用者日常會自然說出的關鍵字，並執行 `What skills are available?` 確認該 Skill 已被辨識。也可以嘗試調整提問措辭，讓說法更貼近 description 的描述。若確實希望改由手動控制，可加上 `disable-model-invocation: true`，直接以 `/skill-name` 呼叫。

**Q: Skills 與舊版 `.claude/commands/` 是什麼關係？**

自訂指令已經整併到 Skills 中。舊有的 `.claude/commands/` 檔案仍可繼續運作，但 Skills 提供更完整的功能：多檔案組織、frontmatter 呼叫控制、自動發現。新專案建議直接使用 Skills。

**Q: Claude 看不到我的所有 Skills？**

載入至上下文中的 Skill 描述字元預算是動態調整的（上下文視窗的 2%，預設回退上限為 16,000 字元）。可執行 `/context` 檢查是否有 Skill 被排除的警告，並透過環境變數覆寫限制：`export SLASH_COMMAND_TOOL_CHAR_BUDGET=20000`。

---

## 五、小結

Skills 是 Claude Code 最核心的擴充機制，掌握三個關鍵重點就足夠上手：

1. **SKILL.md + frontmatter**：單一檔案即可定義知識與行為，透過 frontmatter 控管呼叫方式與權限
2. **動態注入 `` !`command` ``**：發送前先執行 shell 指令取得即時資料，讓 Skill 不再只是靜態文字
3. **`context: fork` 隔離**：將複雜任務交由 subagent 隔離執行，維持主對話上下文乾淨

建議從簡單的參考內容類 Skill 著手（例如團隊程式碼規範），熟悉後再進一步設計任務類 Skill（例如自動化部署）。一個 Skill 寫得好不好，關鍵在於 `description` 夠不夠精確——它直接決定了 Claude 何時會自動載入你的 Skill。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：Claude 如何記住你的專案](/zh-tw/2026/03/22/ai-tools/official-docs/memory/)
- 下一篇：[精讀官方文件：Hooks 參考](/zh-tw/2026/03/27/ai-tools/official-docs/hooks/)

---

*本文精讀自 [Agent Skills - Claude Code Docs](https://code.claude.com/docs/zh-TW/skills)*

*最後更新：2026-03-31*
