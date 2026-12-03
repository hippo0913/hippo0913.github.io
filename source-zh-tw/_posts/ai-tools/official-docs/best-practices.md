---
title: 精讀官方文件：Claude Code 最佳實踐
date: 2026-03-24 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - 工作流與入門
categories: [AI 工具系列]
series: claude-code
series_index: 6
description: Claude Code 最佳實踐官方文件精讀，圍繞 Context Window 管理這條主線，涵蓋驗證驅動開發、環境設定（CLAUDE.md、Skills、Hooks、MCP、Plugins）、工作階段管理、非互動模式與並行工作階段，以及避免常見失敗模式的實戰經驗。
cover: /img/covers/claude-workflow.webp
source_url: https://code.claude.com/docs/zh-TW/best-practices
---

> hippo：這是 Claude Code 官方文件精讀系列的其中一篇。最佳實踐不是「必讀教材」，而是「速查手冊」——先通讀一遍，遇到問題時再回來查。

---

## 一、最佳實踐的核心約束

Claude Code 是一個**代理式開發環境**（Agentic Coding Environment）。和聊天機器人不同，它能讀取檔案、執行指令、修改程式碼，在你盯著看或離開座位的情況下**自主解決問題**。這意味著你的角色從「親手寫程式碼」變成了「描述想要什麼，交給 Claude 去完成」。

但有一條約束貫穿所有最佳實踐：

**Context Window（上下文視窗）是最重要的資源。對話、檔案讀取、指令輸出全都會消耗 token，滿載後表現就會下降。**

Context Window 保存了你的整個對話歷史——每一則訊息、Claude 讀過的每一個檔案、每一次指令輸出。單次程式碼庫探索就可能消耗數萬 token。接近滿載時，Claude 會開始「遺忘」早期指令、犯更多錯誤。幾乎所有最佳實踐都可以歸結為一句話：**高效運用 Context Window。**

<!-- more -->

---

## 二、讓 Claude 能自行驗證 + 先探索再寫程式

### 2.1 驗證驅動開發

當 Claude 能**自行驗證**工作成果（執行測試、截圖比對、lint 檢查）時，表現會顯著提升。否則你就是唯一的回饋迴圈，每個錯誤都得由你親自指出。

| 策略 | 改進前 | 改進後 |
|------|--------|--------|
| **提供驗證標準** | 「實作一個驗證 Email 的函式」 | 「撰寫 validateEmail 函式。測試案例：test@example.com 回傳 true，invalid 回傳 false。實作完成後執行測試」 |
| **視覺驗證 UI** | 「讓儀表板更好看」 | 「[貼上設計稿截圖] 實作這個設計。完成後截圖比對，列出差異並修正」 |
| **解決根本原因** | 「建置失敗了」 | 「建置失敗，錯誤訊息：[貼上錯誤訊息]。修復並驗證建置成功，解決根本原因，不要只是壓掉錯誤」 |

**驗證方式選擇**：

| 驗證方式 | 適用情境 | 範例 |
|---------|---------|------|
| 測試套件 | 功能開發、Bug 修復 | `npm test`、`pytest` |
| Linter | 程式碼規範 | `eslint`、`prettier --check` |
| 型別檢查 | 靜態型別語言 | `tsc --noEmit` |
| 截圖比對 | UI 開發 | 自動截圖並與設計稿比對 |
| Shell 指令 | 通用驗證 | `grep`、`diff`、`curl` |

### 2.2 四階段工作流

直接讓 Claude 動手寫程式碼，很容易產出「解決錯問題」的程式碼。官方推薦採用四階段流程：

| 階段 | 動作 | 說明 |
|------|------|------|
| 1. 探索 | Claude 先了解程式碼庫 | 讀取相關檔案，理解現有模式 |
| 2. 規劃 | 制定實作方案 | 用 Plan Mode（`Shift+Tab`）將規劃與執行分開 |
| 3. 執行 | 依計畫寫程式 | 落地實作 |
| 4. 驗證 | 執行測試驗證 | 確保改動正確無誤 |

> hippo：我最常用的技巧就是「先說計畫」——讓它先講打算怎麼做，我確認過後再動手，能省下大量重工。

---

## 三、提示詞技巧與上下文提供

Claude 能推斷意圖，但不會讀心術。引用特定檔案、說明約束條件、指向現有模式，帶來的效果天差地遠。

### 3.1 提示詞改進對照表

| 策略 | 改進前 | 改進後 |
|------|--------|--------|
| **限定範圍** | 「為 foo.py 加上測試」 | 「為 foo.py 撰寫測試，涵蓋使用者已登出的邊界情況，不要使用 mock」 |
| **指向來源** | 「為什麼 API 這麼奇怪」 | 「查看 ExecutionFactory 的 git 歷史紀錄，並總結其 API 是如何演變至今的」 |
| **參考現有模式** | 「新增行事曆元件」 | 「參考首頁上 HotDogWidget.php 的實作方式，依照該模式製作行事曆元件」 |
| **描述症狀** | 「修復登入錯誤」 | 「工作階段逾時後登入失敗。檢查 src/auth/ 的 token 重新整理邏輯，先寫失敗測試再修復」 |

### 3.2 提供豐富上下文的方式

| 方式 | 說明 | 範例 |
|------|------|------|
| `@` 引用檔案 | 讓 Claude 讀取指定檔案 | `@src/auth/login.py` |
| 貼上圖片 | 直接貼上設計稿或截圖 | 複製／拖放到終端機 |
| 提供 URL | 文件與 API 參考資料 | 用 `/permissions` 允許網域 |
| 管線資料 | 直接傳送檔案內容 | `cat error.log \| claude` |
| 讓 Claude 自行取得 | 用 Bash、MCP 工具讀取 | 「用 Bash 取得 xxx」 |

**模糊提示的妙用**：當你想觀察 Claude 如何理解問題時，「你會怎麼改進這個檔案？」這類開放式提問，往往能幫你發現自己沒想到的問題。

---

## 四、設定你的環境

做好幾項基礎設定，就能讓 Claude Code 在**所有工作階段**中更高效。這是投資報酬率最高的環節。

### 4.1 CLAUDE.md：持久上下文載體

CLAUDE.md 在每次對話開始時都會自動載入，是告訴 Claude「這個專案怎麼運作」的核心工具。關鍵原則：**只放 Claude 無法自行推斷的資訊**。

```markdown
# Code style
- Use ES modules (import/export) syntax, not CommonJS (require)
- Destructure imports when possible (eg. import { foo } from 'bar')

# Workflow
- Be sure to typecheck when you're done making a series of code changes
- Prefer running single tests, and not the whole test suite, for performance
```

**應該包含 vs 不應包含**：

| 應該包含 | 不應包含 |
|---------|---------|
| Claude 猜不到的 Bash 指令 | 從程式碼裡就能看出的內容 |
| 與預設不同的程式碼風格 | 標準語言慣例 |
| 測試指令與首選測試執行器 | 詳細 API 文件（改放連結） |
| 分支命名、PR 約定等儲存庫協作規範 | 經常變動的資訊 |
| 開發環境特殊之處（必備環境變數） | 逐一描述每個檔案的程式碼庫導覽 |

> hippo：針對 CLAUDE.md 裡的每一行，都問自己一句「刪掉這行，Claude 會犯錯嗎？」不會就刪。臃腫的 CLAUDE.md 反而會讓 Claude 忽略你真正重要的指令。我之前塞了一整頁專案說明進去，結果 Claude 反而更不聽話。

**放置位置與檔案匯入**：

| 位置 | 作用域 |
|------|--------|
| `~/.claude/CLAUDE.md` | 使用者層級，所有工作階段生效 |
| `./CLAUDE.md` | 專案層級，提交至 git 與團隊共享 |
| 父目錄 / 子目錄 | 支援 Monorepo，子目錄按需載入 |

使用 `@path/to/import` 語法引用其他檔案：

```markdown
See @README.md for project overview and @package.json for available npm commands.
- Git workflow: @docs/git-instructions.md
- Personal overrides: @~/.claude/my-project-instructions.md
```

### 4.2 Skills：按需載入的知識模組

Skills 與 CLAUDE.md 互補——CLAUDE.md 每次都會載入，而 Skills 是**按需載入**，不會讓 context 膨脹。很適合用來封裝「偶爾才需要」的領域知識或可複用的工作流。

```markdown
# .claude/skills/fix-issue/SKILL.md
---
name: fix-issue
description: Fix a GitHub issue
disable-model-invocation: true
---
Analyze and fix the GitHub issue: $ARGUMENTS.
1. Use `gh issue view` to get the issue details
2. Understand the problem described in the issue
3. Search the codebase for relevant files
4. Implement the necessary changes
5. Write and run tests to verify the fix
6. Create a descriptive commit message
7. Push and create a PR
```

| Skill Front Matter 欄位 | 說明 |
|------------------------|------|
| `name` | Skill 名稱 |
| `description` | 描述內容，Claude 據此判斷何時使用 |
| `disable-model-invocation` | 設為 true 以防止模型自動呼叫 |

### 4.3 Subagents：獨立的 Context 調查員

Subagents 會在**獨立的 context window** 中執行，適合大規模程式碼調查，避免污染主對話。這是最強大的 context 管理工具之一。

```markdown
# .claude/agents/security-reviewer.md
---
name: security-reviewer
description: Reviews code for security vulnerabilities
tools: Read, Grep, Glob, Bash
model: opus
---
You are a senior security engineer. Review code for:
- Injection vulnerabilities (SQL, XSS, command injection)
- Authentication and authorization flaws
- Secrets or credentials in code
- Insecure data handling
Provide specific line references and suggested fixes.
```

| Subagent Front Matter 欄位 | 說明 |
|--------------------------|------|
| `name` | Agent 名稱 |
| `description` | 描述何時使用 |
| `tools` | 可用工具清單 |
| `model` | 指定模型（如 `opus`） |

### 4.4 Hooks、MCP 伺服器、Plugins 與權限

**Hooks**（鉤子）讓你在特定事件發生時自動執行腳本，例如每次修改檔案後自動截圖驗證。透過編輯 `.claude/settings.json` 進行設定，執行 `/hooks` 即可瀏覽目前已設定的內容。

**MCP 伺服器**（Model Context Protocol，一種讓 AI 連接外部工具的標準協定）讓 Claude 能呼叫第三方 API、資料庫等外部資源。

**Plugins** 提供預先封裝好的能力擴充，開箱即用。

**權限三種模式**：

| 方式 | 說明 | 適用情境 |
|------|------|---------|
| Auto mode | 由分類器審查指令，只攔截有風險的操作 | 信任任務方向，減少手動確認 |
| 權限允許清單 | 將特定工具加入白名單 | `npm run lint`、`git commit` |
| 沙箱 | 作業系統層級隔離 | 高風險環境 |

**快速初始化**：執行 `/init` 可以讓 Claude 自動分析專案並產出 CLAUDE.md 初稿，是新建專案的最佳起點。

### 4.5 CLI 工具

CLI 工具是與外部服務互動時，context 效率最高的方式：

```bash
# GitHub 集成
brew install gh  # Claude 知道如何用 gh 创建 issue、PR、读取评论

# 不熟悉的工具也可以让 Claude 自己学
# "Use 'foo-cli-tool --help' to learn about it, then use it to solve A, B, C."
```

---

## 五、工作階段管理與自動化擴充

### 5.1 積極管理 Context

| 操作 | 說明 |
|------|------|
| `/clear` | 切換任務時徹底重設 context window |
| `/compact <指令>` | 控制壓縮方向，例如 `/compact Focus on the API changes` |
| `Esc` + `Esc` → Summarize from here | 壓縮部分對話，保留早期 context |
| `/btw` | 快速提問，回答不會進入對話歷史——問完即走，不佔用 context |
| 自動壓縮 | 接近上限時，Claude 自動總結重點內容 |

**核心原則**：如果你在同一個問題上糾正 Claude 超過兩次，context 裡就已經塞滿了失敗的嘗試。果斷執行 `/clear`，帶著剛剛學到的資訊寫一份新的提示詞重新開始。

**自訂壓縮行為**——在 CLAUDE.md 中加入：

```markdown
When compacting, always preserve the full list of modified files and any test commands
```

### 5.2 用 Subagents 進行程式碼調查

當 Claude 研究程式碼庫時會讀取大量檔案，全都會吃掉你的 context。交給 Subagent 來做：

```text
Use subagents to investigate how our authentication system handles token
refresh, and whether we have any existing OAuth utilities I should reuse.
```

Subagent 會在獨立的 context 中完成調查，只將摘要回傳給你——主對話的 context 得以保持乾淨。

### 5.3 非互動模式與並行工作階段

```bash
# 一次性查询
cat error.log | claude -p "Explain these errors"

# 结构化输出用于脚本集成
claude -p "List all API endpoints" --output-format json

# 自动权限模式批量修复
claude --permission-mode auto -p "fix all lint errors"

# 恢复对话
claude --continue    # 恢复最近的对话
claude --resume      # 从最近对话中选择
```

**多工作階段並行策略**：

| 方式 | 說明 |
|------|------|
| 桌面應用程式 | 同時開啟多個本機工作階段，各自擁有獨立 worktree |
| Web 版 | 在隔離 VM 上執行 |
| Writer/Reviewer | 一個工作階段負責寫程式碼，另一個負責審查——全新 context 審查更客觀 |
| Agent teams | 多個工作階段自動協作，共享任務與團隊主管 |

> hippo：我寫部落格文章時就用 Writer/Reviewer 模式——一個工作階段負責撰寫，另一個負責審查評分。審查端沒有「自己寫出來的東西」的偏見，回饋更真實。

---

## 六、避免失敗模式與 hippo 實戰經驗

### 6.1 五大失敗模式

| 失敗模式 | 表現 | 修正方案 |
|---------|------|---------|
| **廚房水槽工作階段** | 單一工作階段塞滿無關任務，context 充斥雜訊 | 不相關的任務之間執行 `/clear` |
| **反覆糾正** | 改了兩次還是錯，context 已被失敗嘗試污染 | 兩次糾正無效後立即 `/clear`，改寫更好的初始提示詞 |
| **臃腫 CLAUDE.md** | 規則太多，Claude 忽略掉一半 | 果斷刪減，Claude 本來就會做對的事不用寫 |
| **信任－驗證落差** | 產出看起來沒問題，但邊界情況出錯 | 始終提供驗證機制（測試、腳本、截圖） |
| **無限探索** | 要求「調查」卻不設範圍，Claude 一口氣讀數百個檔案 | 嚴格限定調查範圍，或改派 Subagent 處理 |

### 6.2 hippo 的踩坑經驗

> hippo：以下全都是真實踩坑經歷，絕非編造。

**踩坑 1：叫 Claude「最佳化整個專案的效能」**

結果它改了一堆根本不該動的地方，有些最佳化反而引入了新的 bug。

正確做法——一次只最佳化一個函式：

```text
只最佳化 src/utils/debounce.ts 中的 debounce 函式。
最佳化成功的標準：執行時間減少 50% 以上，且現有測試全部通過。
```

**踩坑 2：反覆在同一個工作階段中糾正**

Claude 犯錯 -> 我糾正 -> 它又犯錯 -> 我再糾正 -> context 全是錯誤紀錄 -> Claude 越來越混亂。

正確做法——糾正兩次後立即 `/clear`，把剛剛摸索出的要點寫進新的提示詞重新開始。

**踩坑 3：CLAUDE.md 塞太多內容**

我曾往 CLAUDE.md 裡寫了兩百多行專案說明，結果 Claude 反而更不聽話——因為它在長文中抓不到重點。

正確做法——控制在 50–100 行以內，只保留 Claude 猜不到的資訊。詳細文件用 `@` 匯入語法引用，不要直接塞進來。

### 6.3 我最常用的技巧

| 技巧 | 說明 |
|------|------|
| 「先說計畫」 | 讓它先講打算怎麼做，確認後再動手，避免大量重工 |
| 「扮演審查者」 | 讓它審查自己寫的程式碼，經常能揪出第一輪沒注意到的問題 |
| 「為什麼這麼寫」 | 追問它的思路，既幫我看懂它的決策，也促使它自我反思 |
| Subagent 調查 | 大規模程式碼調查交給 subagent，讓主工作階段 context 保持乾淨 |
| `/btw` 快問 | 不確定的小問題用 `/btw` 問，不污染對話歷史 |

---

## 小結

最佳實踐的核心，就是理解 **Context Window 是最重要的資源**。圍繞這個約束：

1. **提供驗證**：讓 Claude 能自行驗證成果，測試、lint、截圖都行
2. **分階段推進**：探索 -> 規劃 -> 實作 -> 驗證
3. **設定好環境**：CLAUDE.md 精簡高效、Skills 按需載入、Hooks 自動化、Subagent 隔離調查
4. **積極管理工作階段**：頻繁 `/clear`，善用 `/compact` 與 `/btw` 控制 context 消耗
5. **避開失敗模式**：廚房水槽工作階段、反覆糾正、臃腫設定——一旦發現，立即修正

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：Claude Code 如何運作](/zh-tw/2026/03/25/ai-tools/official-docs/how-claude-code-works/)
- 下一篇：[精讀官方文件：常見工作流程](/zh-tw/2026/03/25/ai-tools/official-docs/common-workflows/)

---

*本文精讀自 [Best Practices for Claude Code](https://code.claude.com/docs/zh-TW/best-practices)*

*最後更新：2026-03-31*
