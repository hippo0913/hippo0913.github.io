---
title: 精讀官方文件：常見工作流程
date: 2026-03-25 10:00:00
updated: 2026-04-09 01:30:00
tags:
  - Claude Code
  - 工作流與入門
categories: [AI 工具系列]
series: claude-code
series_index: 7
description: 精讀 Claude Code 官方文件「常見工作流程」，涵蓋理解新程式碼庫、Plan Mode、Thinking Mode、Git Worktrees 並行開發、自訂斜線指令等 12 種日常開發情境的實戰指南。
cover: /img/covers/claude-workflow.webp
source_url: https://code.claude.com/docs/zh-TW/common-workflows
---

> 💬 hippo：這是 Claude Code 官方文件精讀系列的一篇。Common Workflows 是我翻閱最多次的一頁文件——每次遇到「不知道怎麼讓 Claude 做這件事」的時候，答案幾乎都在這裡。

---

## 一、這個功能是什麼

Common Workflows（常見工作流程）是 Anthropic 官方整理的 Claude Code 日常使用指南，涵蓋從「剛接手一個陌生專案」到「把 Claude 整合進 CI 管線」等 16 種開發情境。

說穿了，這篇文件只解決一個核心問題：**在實際開發中，如何把 Claude Code 用出效率**。不是泛泛地「問它問題」，而是針對每種情境提供具體的提示詞與操作步驟。

本文從這 16 個情境中精選最值得深入探討的 5 個，其餘的會以表格快速帶過。

<!-- more -->

---

## 二、官方教學精讀

### 2.1 理解新程式碼庫

剛加入一個新專案時，最快的上手方式是讓 Claude 幫你「畫地圖」。官方推薦的提問策略是**由寬到窄**——先問整體架構，再深入特定模組。

```bash
# 第一步：全域概覽
claude
> give me an overview of this codebase
> explain the main architecture patterns used here

# 第二步：定位特定功能的程式碼
> find the files that handle user authentication
> how do these authentication files work together?
> trace the login process from front-end to database
```

官方也建議讓 Claude 產生一份專案術語表，對於業務領域陌生的專案（例如金融、醫療）特別實用。

### 2.2 Plan Mode：先想清楚再動手

Plan Mode（計畫模式）讓 Claude 唯讀不寫，先分析程式碼再擬定方案。官方明確列出三個適用情境：

- **多步驟實作**：需要更動許多檔案的功能
- **程式碼探索**：動手前想徹底釐清現有程式碼
- **互動式開發**：需要與 Claude 反覆討論實作方向

**啟動方式有三種：**

```bash
# 方式 1：啟動時直接指定
claude --permission-mode plan

# 方式 2：headless 模式（適合腳本）
claude --permission-mode plan -p "Analyze the auth system and suggest improvements"

# 方式 3：在工作階段中按 Shift+Tab 兩次
# Normal Mode → Auto-Accept Mode → Plan Mode
```

**設為預設模式：**

```json
// .claude/settings.json
{
  "permissions": {
    "defaultMode": "plan"
  }
}
```

在 Plan Mode 中，Claude 會透過 `AskUserQuestion` 主動向你提問，確認需求後才提出方案。這種設計比直接叫它「寫個方案」可靠得多，因為它會先釐清你的真實意圖。

**接受計畫後自動命名**：當你接受一項計畫時，Claude 會自動依計畫內容為工作階段命名，名稱會顯示在提示列與工作階段選擇器中。如果你先前已用 `--name` 或 `/rename` 設定過名稱，接受計畫不會覆寫它。

### 2.3 Thinking Mode：讓 Claude 深度思考

擴充思考預設為啟用狀態，Claude 會在回覆前先進行內部推理。按下 `Ctrl+O` 切換詳細模式，即可看見灰色的思考過程。

**關鍵設定一覽：**

| 範圍 | 設定方式 | 說明 |
|---|---|---|
| 努力層級 | `/effort` 指令、`/model` 選單或 `CLAUDE_CODE_EFFORT_LEVEL` 環境變數 | 控制 Opus 4.6 / Sonnet 4.6 的思考深度 |
| `ultrathink` 關鍵字 | 在提示詞任意位置包含該詞 | 為該輪設定最高努力層級，適合一次性深度任務 |
| 切換快捷鍵 | `Option+T`（macOS）/ `Alt+T`（Linux） | 切換目前工作階段的思考開關 |
| 全域預設值 | `/config` 選單 | 儲存至 `~/.claude/settings.json` 的 `alwaysThinkingEnabled` |
| Token 預算上限 | `MAX_THINKING_TOKENS` 環境變數 | 限制思考 token 數量，設為 0 可完全停用 |

Opus 4.6 與 Sonnet 4.6 支援**自適應推理**——模型會依你的努力層級動態分配思考 token，不需要手動設定上限。對這兩個模型而言，`MAX_THINKING_TOKENS` 僅在設為 `0`（完全停用）或設定了 `CLAUDE_CODE_DISABLE_ADAPTIVE_THINKING=1`（回退至固定預算）時才會生效。

**舊模型**則採用固定 token 預算，由輸出配額中分配，各模型上限不同，可透過 `MAX_THINKING_TOKENS` 限制，或經由 `/config` 與快捷鍵完全停用。

```bash
# ultrathink 使用範例——在提示中任意位置包含這個詞即可
> ultrathink analyze the security implications of this authentication refactor
```

### 2.4 Git Worktrees：並行開發互不干擾

Worktrees（工作樹）允許將同一個儲存庫的不同分支檢出到不同目錄，每個 Claude 工作階段都有獨立的檔案空間，修改互不衝突。

```bash
# 用 --worktree / -w 旗標自動建立（推薦）
claude --worktree feature-auth    # 建立 .claude/worktrees/feature-auth/
claude -w bugfix-123              # -w 是 --worktree 的短旗標
claude --worktree                 # 省略名稱，自動產生隨機名稱

# 手動建立（需要更多控制時）
git worktree add ../project-feature-a -b feature-a
git worktree add ../project-bugfix bugfix-123
cd ../project-feature-a && claude
```

**關於基準分支**：Worktree 會從 `origin/HEAD` 指向的遠端預設分支建立。`origin/HEAD` 是複製（clone）時 Git 儲存在本機 `.git` 中的參照，若遠端預設分支後來有更動，本機仍會指向舊分支。同步方法如下：

```bash
git remote set-head origin -a    # 自動同步遠端預設分支
```

**Worktree 清理機制：**

| 情況 | Claude 行為 |
|---|---|
| 無變更 | worktree 及其分支自動刪除 |
| 有變更或提交 | 提示你選擇保留或刪除 |
| 孤立的 Subagent worktree（當機／中斷遺留） | 啟動時自動清理，超過 `cleanupPeriodDays` 且無已追蹤檔案修改與未推送提交者會被刪除 |

以 `--worktree` 建立的 worktree 不會自動清理。若需在 Claude 工作階段外手動清理，請使用 `git worktree list` 與 `git worktree remove` 指令。

**Subagent 也能用 Worktree 隔離**：直接告訴 Claude「use worktrees for your agents」，或在自訂 Subagent 的 frontmatter 中加上 `isolation: worktree`。每個 Subagent 都會取得獨立的 worktree，完成且無變更時會自動清理。

非 Git 版本控制（SVN、Perforce、Mercurial）同樣支援——透過設定 `WorktreeCreate` 與 `WorktreeRemove` Hooks 提供自訂邏輯。一旦設定這些 Hook，就會取代預設的 Git 行為，`.worktreeinclude` 也不再被處理。

若需要並行工作階段之間的自動協調（共享任務與訊息），請參閱官方 Agent Teams 文件。

#### 自動複製 gitignored 檔案到 Worktree

Worktree 是全新的 checkout，不會包含 `.env` 等未追蹤檔案。可在專案根目錄建立 `.worktreeinclude` 檔案，以 `.gitignore` 語法列出需要複製的檔案：

```text
# .worktreeinclude
.env
.env.local
config/secrets.json
```

只有**同時被 gitignore 且符合該檔案模式**的檔案才會被複製。此機制適用於 `--worktree`、Subagent worktree 以及桌面版並行工作階段。

> **注意**：若已設定 `WorktreeCreate` Hook，該 Hook 會取代預設行為，`.worktreeinclude` 不再生效，需在 Hook 腳本中自行處理檔案複製。

### 2.5 把 Claude 當作 Unix 工具使用

Claude Code 支援管線操作，可輕鬆整合進腳本與 CI 流程中。

```json
// package.json - 當 linter 用
{
  "scripts": {
    "lint:claude": "claude -p 'you are a linter. please look at the changes vs. main and report any issues related to typos. report the filename and line number on one line, and a description of the issue on the second line. do not return any other text.'"
  }
}
```

```bash
# 管線操作
cat build-error.txt | claude -p 'concisely explain the root cause' > output.txt
cat data.txt | claude -p 'summarize' --output-format text > summary.txt
```

### 2.6 其他工作流程快速參考

官方文件還包含以下情境，先用表格快速瀏覽：

### 2.7 排程任務

官方新增了排程任務（Scheduled Tasks）章節，提供四種方式讓 Claude 自動執行重複性工作：

| 方式 | 執行環境 | 適用情境 |
|---|---|---|
| 雲端排程任務 | Anthropic 託管基礎設施 | 關機也要執行的任務，於 claude.ai/code 設定 |
| 桌面版排程任務 | 本機，透過桌面應用程式 | 需要存取本機檔案、工具或未提交變更 |
| GitHub Actions | CI 管線 | 綁定儲存庫事件或 cron 排程 |
| `/loop` | 目前 CLI 工作階段 | 工作階段內的快速輪詢，結束即取消 |

挑選原則：需要持久化選雲端、需要存取本機檔案選桌面版、需要與儲存庫整合選 Actions、臨時輪詢選 `/loop`。

> 💬 hippo：排程任務的詳細用法我另外寫了一篇專文，請見 [精讀官方文件：排程任務](/zh-tw/2026/03/27/ai-tools/official-docs/scheduled-tasks/)。



| 工作流程 | 核心用法 | 一句話說明 |
|---|---|---|
| 修復 Bug | 將錯誤訊息與重現步驟交給 Claude | 描述越具體，修復越快 |
| 重構程式碼 | 指定目標模式與範圍 | Claude 會配合專案現有風格 |
| 撰寫測試 | 明確列出要驗證的行為，請它補齊邊界案例 | 自動配合現有測試框架 |
| 建立 PR | 直接說「create a pr」或使用 `gh pr create` | 工作階段自動關聯 PR |
| 處理文件 | 指定需要更新的文件範圍 | 支援程式碼註解與外部文件 |
| 使用圖片 | 直接貼上截圖請 Claude 分析 | 適合 UI 除錯 |
| 引用檔案 | 用 `@檔案路徑` 快速引入 | 不必等 Claude 自己去找 |
| 恢復對話 | `--continue` / `--resume` / `--from-pr <編號>` | `/resume` 支援搜尋過濾、鍵盤快捷鍵與分支篩選 |
| 桌面通知 | 長時間任務完成後發送系統通知 | 透過 `Notification` Hook 實作 |
| 詢問 Claude 功能 | 直接問「can Claude Code create PRs?」 | 內建文件，隨問隨答 |
| 排程任務 | 雲端／桌面版／GitHub Actions／`/loop` 四種方式 | 依需求挑選：雲端不怕關機，本機可存取檔案 |

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我實際使用這些工作流程的踩坑紀錄。

### 3.1 用 Plan Mode 避免方向性重工

以前遇到複雜需求都直接讓 Claude 動手改，結果改了 8 個檔案才發現方向不對，只好整個還原。

**現在的做法**：凡是涉及 3 個檔案以上的修改，一律先進入 Plan Mode。

```bash
claude --permission-mode plan
> I need to add a dark mode toggle. Analyze the current theming system and create a plan.
> What about the third-party chart library components?
```

在 Plan Mode 裡把方向討論清楚，再退出開始實作。

### 3.2 用 Worktree 處理緊急插單

正在寫新功能時突然冒出緊急 Bug？以前得做 `git stash` → 切分支 → 修完 → 切回來 → `stash pop`，經常遇到衝突。

**現在**：

```bash
# 另開終端機，完全隔離
claude --worktree hotfix-123
> fix the login timeout issue described in ticket #123
```

兩個 Claude 執行個體獨立運作，完全互不干擾。

### 3.3 用 ultrathink 處理架構決策

遇到微服務拆分、資料庫選型這類需要權衡多方因素的決策時，就在提示詞裡加上 `ultrathink`：

```bash
> ultrathink 幫我分析把使用者系統從單體拆成獨立服務的方案，考慮資料一致性、遷移成本和維運複雜度
```

Claude 會以最高努力層級進行推理，產出更全面的分析。例如做快取選型時，它會從讀寫效能、記憶體效率、高可用性與維運成本四個面向比較 Redis Cluster 與 Memcached，比自己逐一查資料快上許多。

### 3.4 用斜線指令標準化團隊流程

我在專案中建立了兩個團隊共享指令：

```bash
# .claude/commands/review.md
Review my staged changes:
1. Check for potential bugs
2. Verify error handling
3. Suggest improvements with specific code examples

# .claude/commands/test.md
Write tests for: $ARGUMENTS
Match the existing test patterns in this project.
Focus on edge cases and error conditions.
```

團隊成員 clone 下來後就能直接使用 `/review` 和 `/test auth.js`，省去重複撰寫提示詞的麻煩。

### 3.5 將管線操作接入 CI

在 GitHub Actions 裡加入一個自動 Code Review 步驟：

```yaml
# .github/workflows/review.yml
- name: Claude Code Review
  run: |
    git diff origin/main...HEAD | claude -p '
      Review this diff for security, logic errors, and missing error handling.
      Output a brief summary with file:line references.
    ' --output-format text >> $GITHUB_STEP_SUMMARY
```

每次開啟 PR 都會自動產生審查摘要。

---

## 四、常見問題

**Q: Plan Mode、Normal Mode、Auto-Accept Mode 有什麼差別？**

A: 三種模式的權限逐級遞增：

| 模式 | 檔案讀取 | 檔案修改 | 適用情境 |
|---|---|---|---|
| Plan Mode | 可以 | 不可以 | 分析程式碼、擬定方案 |
| Normal Mode | 可以 | 需確認 | 日常開發 |
| Auto-Accept Mode | 可以 | 自動執行 | 批次操作、CI 整合 |

按 `Shift+Tab` 可在三種模式間循環切換。

**Q: 建立 Worktree 後需要重新安裝相依套件嗎？**

A: 需要。Worktree 是獨立目錄，`node_modules` 等不會共享，必須重新執行 `npm install`。

**Q: `ultrathink` 和一般思考有什麼差別？**

A: `ultrathink` 是關鍵字，只要提示詞中包含它，就會為該輪設定最高努力層級，Opus 4.6 / Sonnet 4.6 會分配更多思考 token；一般思考則使用預設層級。

**Q: `--continue`、`--resume` 和 `--from-pr` 有什麼差別？**

A: 三種恢復方式各有用途：

| 指令 | 行為 |
|---|---|
| `--continue` | 直接恢復最近一次的對話 |
| `--resume` | 開啟互動式選擇器，支援搜尋（`/`）、預覽（`P`）、重新命名（`R`）、分支篩選（`B`） |
| `--from-pr <編號>` | 恢復關聯至指定 PR 的工作階段 |

工作階段是以專案目錄為單位儲存的。`/resume` 選擇器會列出同一個 Git 儲存庫（含 worktree）的互動式工作階段。透過 `claude -p` 或 SDK 建立的工作階段不會出現在選擇器中，但仍可使用 `claude --resume <session-id>` 指定恢復。

**建議**：處理多工任務時，記得為工作階段取個具描述性的名稱（使用 `--name` 或 `/rename`），方便日後查找。

**Q: 管線模式的輸入有長度限制嗎？**

A: 一般情況下都夠用。遇到超長輸入時，建議把檔案路徑寫在提示詞中讓 Claude 自行讀取，不需要透過管線傳入全部內容。

---

## 五、小結

Common Workflows 是 Claude Code 使用頻率最高的文件之一。17 種工作流程涵蓋了日常開發絕大多數情境，其中最值得優先掌握的五項如下：

1. **Plan Mode**：複雜修改前先做好計畫，避免方向錯誤造成大範圍重工
2. **Thinking Mode + ultrathink**：遇到架構決策與棘手 Bug 時，讓 Claude 進行深度推理
3. **Git Worktrees**：並行開發互不衝突，支援自動建立與清理
4. **Unix 管線整合**：將 Claude 整合進 CI 腳本，實現自動化審查
5. **排程任務**：四種方式依需求選用，從雲端到工作階段內輪詢全面覆蓋

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：Claude Code 最佳實踐](/zh-tw/2026/03/24/ai-tools/official-docs/best-practices/)
- 下一篇：[精讀官方文件：Claude 如何記住你的專案](/zh-tw/2026/03/22/ai-tools/official-docs/memory/)

---

*本文精讀自 [常見工作流程 - Claude Code Docs](https://code.claude.com/docs/zh-TW/common-workflows)*

*最後更新：2026-04-09*
