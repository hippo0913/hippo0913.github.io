---
title: 如何用好 Claude Code：我的最佳實踐總結
date: 2026-03-12 19:50:00
updated: 2027-01-02 20:45:00
tags:
  - Claude Code
  - 工作流與入門
categories: [AI 工具系列]
series: claude-code
series_index: 1
description: 結合官方最佳實踐與真實踩坑經驗，整理出的 Claude Code 使用方法。從心智模型到六大工具（CLAUDE.md/Skills/Hooks/Subagents/MCP/Plugins）的本質與決策樹，附完整專案結構與 SOP。
cover: /img/covers/claude-workflow.webp
---

> 本文是我在建置個人部落格過程中，和 Claude 反覆討論後整理出來的一套
> Claude Code 使用方法。結合了官方最佳實踐與真實踩坑經驗。
> 這不是一次寫完的參考手冊，而是伴隨我個人實踐持續更新的成長紀錄。

---

## 怎麼讀這篇文章

| 你的情況 | 重點閱讀 |
|---------|---------|
| 剛開始用 Claude Code | 第一章 → 第五章，就夠用了 |
| 用了一段時間想深入 | 重點看第四章（Skills）、第五章（Hooks）|
| 想規劃複雜專案 | 第六章 → 第八章 |
| 隨時查「該用哪個工具」 | 跳到第二章的決策樹 |

---

<!-- more -->

## 一、先建立正確的心智模型

很多人第一次用 Claude Code，會把它當成「更聰明的程式碼補全工具」。
這個理解是錯的，會讓你用不好它。

**正確的理解是：Claude Code 是一個住在你終端機裡的 AI 協作者。**

它能做的不只是寫程式碼，而是：
- 讀懂你整個專案的結構與邏輯
- 自己寫腳本、自己執行指令、自己看結果
- 出錯了自己除錯、自己修復
- 多個任務之間傳遞上下文、相互協作

所以你和它的關係，不是「我問它答」，而是**「你提需求，它來執行，你來把關」**。

---

## 二、六個工具的本質與決策樹

Claude Code 提供了六種擴充機制。

**最關鍵的一條認知：**

> CLAUDE.md 和 Hooks 是**確定性的**——每次必然執行，沒有例外。
> Skills 和 Agents 是**機率性的**——Claude 用自己的判斷決定何時呼叫。
> 這個區別，決定了所有架構選擇。

| 工具 | 本質 | 觸發方式 | 確定性 |
|------|------|---------|--------|
| **CLAUDE.md** | 專案永久記憶 | 每次啟動自動讀取 | ✅ 確定 |
| **Skills** | 依需求載入的專項手冊 | 自動比對 或 `/指令` | ⚡ 機率 |
| **Hooks** | 事件驅動的強制守衛 | 指定事件自動觸發 | ✅ 確定 |
| **Subagents** | 獨立上下文的專職執行者 | 主 agent 派生 | ⚡ 機率 |
| **MCP** | 連接外部世界的插頭 | 工具呼叫時 | ✅ 確定 |
| **Plugins** | 上述工具的打包分發格式 | 安裝後生效 | - |

### 工具選擇決策樹

面對一個新需求，按這個順序問自己：

```text
這個需求需要 Claude 記住，每次 session 都生效？
    ├── 是 → 寫進 CLAUDE.md
    └── 否 ↓

這是一條「必須執行」的強制規則（安全／品質閘門）？
    ├── 是 → 用 Hook（確定性保障）
    └── 否 ↓

這是一個重複執行的流程或操作手冊？
    ├── 是，我來決定何時觸發 → 手動觸發的 Skill（/指令）
    ├── 是，Claude 判斷情境自動觸發 → 自動觸發的 Skill
    └── 否 ↓

這個任務需要獨立的上下文，或者要並行執行？
    ├── 是 → Subagent
    └── 否 → 直接在主 session 裡做，不需要特殊工具

另外：需要存取外部服務（搜尋／Notion／資料庫）？→ MCP
     需要跨專案複用一套設定？→ Plugin
```

**快速記憶版：**
- 永久記憶 → CLAUDE.md
- 強制執行 → Hook
- 可重用流程 → Skill
- 隔離上下文 → Subagent
- 外部服務 → MCP

---

## 三、CLAUDE.md：專案永久記憶

Claude Code 每次啟動都會讀取專案根目錄下的 `CLAUDE.md`，
這是你和它之間的**長期約定**，寫一次，每次都生效。

### 三層內容

好的 CLAUDE.md 涵蓋三層，缺任何一層都會讓你在每次 session 開始時手動糾正 Claude：

**第一層：地圖**（讓 Claude 知道專案長什麼樣）
```markdown
Hexo 部落格，Butterfly 主題，部署在 GitHub Pages。
文章在 source/_posts/，主題設定在 _config.butterfly.yml。
```

**第二層：意圖**（讓 Claude 理解為什麼這樣設計）
```markdown
所有主題修改必須寫在 _config.butterfly.yml 裡，
不能直接改 node_modules 裡的主題檔案，升級主題會覆蓋。
```

**第三層：操作手冊**（告訴 Claude 怎麼做事）
```markdown
本機預覽：hexo clean && hexo server
發布：git push（觸發 GitHub Actions，執行前必須告知我）
```

### 五個標準段落

```markdown
# 專案名稱 - Claude 指引

## Critical Rules（必須遵守）
- 所有主題修改寫在 _config.butterfly.yml，不要動 node_modules
- git push 前必須等待我確認
- 一次只做一件事，完成並確認後再繼續

## 專案概覽
- 技術堆疊：Hexo + Butterfly 主題，部署在 GitHub Pages
- 關鍵目錄：source/_posts/（文章），_config.butterfly.yml（主題設定）
- 資料流：本機寫作 → hexo build → GitHub Actions → GitHub Pages

## 工作方式
- 本機預覽：hexo clean && hexo server
- 發布：git push
- 新建文章：hexo new "標題"

## Claude 常犯的錯誤
- 錯誤：修改 node_modules 裡的檔案
  正確：所有設定改 _config.butterfly.yml
- 錯誤：假設文章已發布，直接去驗證線上效果
  正確：先本機 hexo server 預覽，確認後再 push

## 詳細文件（按需讀取）
- 寫作規範：.claude/docs/writing-style.md（寫文章時讀取）
- Hexo 約定：.claude/docs/hexo-conventions.md（改設定時讀取）
```

> **2027-01 複核補充（路徑級規則 `.claude/rules/`）**：如果團隊倉庫中不同子目錄有各自獨立的規範（例如前端樣式、資料庫遷移、自動化腳本），不必再把所有細則塞進根 `CLAUDE.md`，直接拆到 `.claude/rules/*.md` 並透過 Front Matter 指定作用路徑，讓規則按命中檔案按需載入，更容易將根 `CLAUDE.md` 穩定控制在 200 行以內。

### 保持簡短：200 行以內

研究發現，前沿 LLM 在 150-200 條指令後注意力開始均勻下降，
而 Claude Code 自己的系統提示已經佔用了約 50 個指令槽。
你實際只有 100-150 個槽位可用。

**每一行 CLAUDE.md 都在和其他行競爭 Claude 的注意力。**

❌ 反模式：700 行的 CLAUDE.md，什麼都寫進去
✅ 正確做法：核心規則 ≤200 行，細節放 `.claude/docs/`，CLAUDE.md 裡只寫「什麼時候去讀那個檔案」

### CLAUDE.md 怎麼迭代

CLAUDE.md 不是一次寫完的，而是隨著你的使用不斷演進的。

**加規則的時機：**
Claude 犯了同一類錯誤超過一次，就加進去。

**規則怎麼寫才有效：**

❌ 只寫禁止，不給替代方案：
```markdown
永遠不要直接呼叫 generate()
```
這樣寫有問題——Claude 遇到必須呼叫的情況會卡住不知道怎麼辦。

✅ 禁止 + 替代方案：
```markdown
不要直接呼叫 generate()，改用 generate_with_system()，
它會自動注入系統提示，簽章相同，直接替換即可。
```

**什麼時候把規則移到 Skill：**
如果一條規則只在特定情境下有效（例如「寫文章時」），
就不適合放在 CLAUDE.md 裡污染所有任務的上下文，應移到對應的 Skill 裡。

**怎麼判斷規則是否被遵守：**
觀察 Claude 的執行過程，如果發現它沒有照規則走，
先檢查規則是否太模糊、是否被淹沒在一堆其他規則裡，
而不是直接加更多規則。有時候精簡 CLAUDE.md 比新增更有效。

### CLAUDE.md 的三個層級

```text
~/.claude/CLAUDE.md          ← 使用者層級：跨所有專案生效（個人偏好、工作風格）
專案根目錄/CLAUDE.md          ← 專案層級：目前專案生效（最常用）
src/CLAUDE.md                ← 子目錄層級：只在該目錄生效（大型單體專案用）
```

專案級優先於使用者級，子目錄級優先於專案級。

---

## 四、Skills：依需求載入的專項手冊

Skills 是 Claude Code 中最容易用錯的工具。
很多人一上來就設計一堆 Skills，結果發現維護成本很高、實際效果一般。

**正確的使用方式是：先用，遇到重複後再提煉。**

> 官方建議的工作流程：先在沒有 Skill 的情況下完成任務，
> 觀察自己反覆提供了什麼上下文、反覆糾正了什麼錯誤，
> 然後再把這些經驗提煉成 Skill。

### Skills 的兩種觸發模式

```yaml
# 手動觸發：你輸入 /publish 才執行
---
name: publish
description: 發佈部落格文章到 GitHub Pages
user-invocable: true
disable-model-invocation: true   # 關鍵！有副作用的操作禁止自動觸發
---

# 自動觸發：Claude 判斷場景匹配時自動載入
---
name: front-matter-check
description: 當 Claude 撰寫或編輯 source/_posts/ 下的 markdown 檔案時，
             自動檢查 Front Matter 格式與必填欄位是否完整
user-invocable: false
---
```

**關於 `disable-model-invocation: true`：**
凡是有副作用的操作（發布、部署、推送程式碼、寫入資料庫），
必須加上這個欄位。你不希望 Claude 自己判斷「現在可以發布了」然後直接推上去。

### description 寫法：精確是關鍵

description 同時服務於兩個目的：向使用者解釋 Skill 做什麼，以及告訴 Claude 何時自動觸發。

❌ 模糊描述 → 什麼檔案都觸發，包括 JSON、設定檔：
```yaml
description: "檢查內容品質"
```

✅ 精確描述 → 只在寫部落格文章時觸發：
```yaml
description: "當 Claude 撰寫或編輯 source/_posts/ 下的 .md 檔案時，
             自動檢查 Front Matter 格式與必填欄位"
```

❌ 模糊描述 → 任何程式碼改動都觸發：
```yaml
description: "執行測試"
```

✅ 精確描述 → 只在後端改動後觸發：
```yaml
description: "當 Claude 修改了 backend/ 目錄下的檔案後，
             執行單元測試並回報結果"
```

**規律：** 在 description 裡指定目錄、檔案類型、觸發動作，
Claude 的比對會精準很多。

### SKILL.md 基本格式

```markdown
---
name: new-post
description: 建立新的部落格文章。當使用者說「寫一篇文章」或「新建文章」時呼叫。
user-invocable: true
disable-model-invocation: false
---

# 新增文章

## 執行步驟
1. 詢問文章標題與主題
2. 列出文章大綱，等待確認
3. 建立檔案：`hexo new "標題"`
4. 依大綱撰寫內容
5. 本機預覽驗證：`hexo server`
6. 等待使用者確認後再提交

## Front Matter 範本
---
title: 文章標題
date: YYYY-MM-DD HH:mm:ss
tags: [標籤1, 標籤2]
categories: [分類]
description: 100字以內摘要
---

## 寫作規範
（詳細規範見 .claude/docs/writing-style.md）
```

### Skills 檔案結構

```text
.claude/skills/
  new-post/SKILL.md            # 寫新文章（手動觸發）
  publish/SKILL.md             # 發布（手動觸發，禁止自動）
  front-matter-check/SKILL.md  # Front Matter 檢查（自動觸發）

~/.claude/skills/              # 全域 Skills，跨所有專案生效
  code-review/SKILL.md
```

---

## 五、Hooks：確定性的品質守衛

Hooks 是 Claude Code 裡最容易被忽視、但最值得設定的功能。

**Skills 是建議，Claude 可能忽略。Hooks 是物理屏障，100% 執行。**

> 測試證明：把「永遠不要執行 `rm -rf`」寫在 CLAUDE.md 裡，遵守率約 70%。
> 用 Hook 攔截，是 100%。對於安全規則，確定性勝過機率性。

### Hooks 的運作原理

Hooks 在 Claude Code 操作的關鍵時機觸發，涵蓋 26 種生命週期事件，最常用的三個是：
- **PreToolUse**：工具執行前（可以阻斷）
- **PostToolUse**：工具執行後（記錄、通知）
- **Notification**：Claude 需要告知你時

腳本透過結束代碼（exit code）溝通：
- `exit 0`：正常，繼續
- `exit 2`：**阻斷**，Claude 收到原因後會嘗試別的方式
- 其他：警告，繼續但顯示回饋

### Hook 還是 Skill？

| 情境 | 用 Hook | 用 Skill |
|------|---------|---------|
| 安全規則（不可繞過）| ✅ | ❌ |
| 提交前強制測試 | ✅ | ❌ |
| 寫作規範檢查 | ❌ | ✅ |
| 發布流程定義 | ❌ | ✅（但觸發點可以用 Hook 輔助）|

### 值得設定的 Hook 1：危險指令攔截

`.claude/hooks/block-dangerous.sh`：
```bash
#!/bin/bash
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

DANGEROUS_PATTERNS=(
  "rm -rf"
  "git push --force"
  "git push -f"
  "git reset --hard"
  "git clean -fd"
  "DROP TABLE"
)

for pattern in "${DANGEROUS_PATTERNS[@]}"; do
  if echo "$COMMAND" | grep -q "$pattern"; then
    echo "BLOCKED: $COMMAND" >&2
    echo "該指令在危險清單中，已阻止執行。" >&2
    exit 2
  fi
done

exit 0
```

### 值得設定的 Hook 2：提交前強制測試

這個 Hook 解決了「後端 test 上下文過長」的問題：
測試流程的細節寫在 Skill 裡供參考，
但「提交前必須通過測試」這條強制要求，由 Hook 保障，不依賴 Claude 記得。

`.claude/settings.json`：
```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh"
        }]
      },
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "npm run test || { echo '測試未通過，禁止提交' >&2; exit 2; }"
        }]
      }
    ]
  }
}
```

**重要原則：** Hook 應該在 `git commit` 時檢查（block-at-submit），
而不是在每次檔案編輯時檢查（block-at-write）。
讓 Claude 把計畫做完，在提交這個最終關卡統一驗收，
而不是中途頻繁打斷它的思路。

---

## 六、Subagents：上下文隔離的專職執行者

### 真正適合的情境

- 需要並行處理多個獨立任務（互不依賴）
- 某個子任務需要大量搜尋／讀取，不想污染主 session 的上下文
- 需要用更快／更便宜的模型處理簡單的探索性工作

### 一個重要的反直覺認知

很多人會給每種任務類型建立一個專用 subagent：
例如「PythonTests subagent」、「FrontendDev subagent」。

**這通常是錯的，而且會讓情況更糟。**

> 如果你建立了 PythonTests subagent，主 agent 就看不到測試相關的上下文了，
> 無法整體推理程式碼改動的影響。它被迫呼叫 subagent 才能知道如何驗證自己寫的程式碼。
> 你以為在分工，實際上在製造資訊壁壘。

**更好的做法：**
- 測試流程寫進 Skill，Claude 需要時讀取
- 用內建的 `Task(...)` 工具讓主 agent 自己決定何時派生子任務
- 不要替 Claude 做委派決策，讓它自己來

### 什麼時候才值得用自訂 Subagents？

- 任務完全獨立，不需要主 agent 的上下文
  （例如：並行處理 30 個文件頁面，每個頁面的處理互不影響）
- 需要給子任務設定不同的工具權限
  （例如：唯讀權限的程式碼審查 agent）
- 任務規模足夠大，值得專門設定

### Subagent 檔案格式

```yaml
# .claude/agents/doc-processor.md
---
name: doc-processor
description: 處理單一文件頁面，轉換為部落格文章格式。
             當需要批次處理多個 URL 時由主 agent 呼叫。
tools: Read, Write, Bash
model: haiku     # 簡單任務用便宜的模型
---

你是文件處理專員。給你一個 URL，你需要：
1. 取得頁面內容
2. 轉換為 Hexo 部落格文章格式
3. 加入正確的 Front Matter
4. 儲存到 source/_posts/claude-code-docs/ 目錄
5. 回傳：檔案路徑 + 文章標題 + 是否成功
```

---

## 七、MCP：連接外部世界

MCP（Model Context Protocol）是讓 Claude Code 串接外部服務的標準介面。

### 什麼時候才需要 MCP？

只有當你需要 Claude Code 存取外部系統時才串接。
大多數個人專案，內建工具（讀寫檔案、執行指令、內建 `WebSearch` / `WebFetch`）已經夠用。

| 需求 | 對應 MCP |
|------|---------|
| 瀏覽器除錯與截圖 | Chrome DevTools MCP / Playwright MCP |
| 讀寫 Notion | Notion MCP |
| 存取資料庫 | 對應資料庫 MCP（PostgreSQL / MySQL 等） |
| 查詢最新函式庫文件 | Context7 MCP |

### 串接方式

專案級 MCP 統一設定在專案根目錄的 `.mcp.json`（使用者級則在 `~/.claude.json`，不要寫進 `.claude/settings.json`）：

```json
// .mcp.json
{
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp"]
    }
  }
}
```

也可以直接用 CLI 指令註冊：`claude mcp add context7 -- npx -y @upstash/context7-mcp`。

---

## 八、Plugins：跨專案重用的打包格式

Plugins 是把 Skills + Hooks + MCP 打包在一起，方便跨專案安裝與分享的格式。

**什麼時候才需要 Plugins？**
- 你有一套設定想在多個專案裡重用
- 你想把自己的工作流分享給團隊或社群

對於個人專案，暫時不需要考慮。先把 Skills 和 Hooks 用好。

---

## 九、任務管理：TASKS.md

### 描述粒度：只寫目標，不寫實作

❌ 錯誤示範（描述實作方式）：
```text
用 Python requests 函式庫擷取網頁，解析 HTML，擷取內文，儲存為 md 檔案
```

✅ 正確示範（描述目標 + 約束 + 驗收）：
```text
目標：把 Claude Code 官方文件所有頁面轉成部落格文章
約束：每次只處理一個頁面，進度要持久化儲存，避免上下文過長
驗收：每篇文章有正確的 Front Matter，hexo server 能正常預覽
```

讓 Claude Code 自己決定用什麼語言、什麼函式庫、什麼方式來實作。

### TASKS.md 格式

```markdown
# 任務清單

## Session: claude-code-docs
> 把 Claude Code 官方文件整理成部落格系列文章

### Task 1: 取得所有文件頁面 URL
- 狀態: ✅ 完成
- 產出: state/session-claude-code-docs/task1-output.md
- 目標: 從官方文件索引頁擷取所有子頁面的 URL 清單
- 驗收: urls.txt 包含所有頁面連結，格式正確

### Task 2: 逐頁轉換為部落格文章
- 狀態: 🔄 進行中
- 相依: Task 1
- 目標: 每個 URL 對應產生一篇 Hexo 部落格文章
- 約束: 每次只處理一個頁面，進度持久化
- 回溯策略: guided
- 驗收: 通過 /front-matter-check skill 驗證

--- milestone: 文件擷取完成 → 更新系列大綱，等待確認 ---

### Task 3: 產生系列大綱文章
- 狀態: ⏳ 待執行
- 相依: Task 2
- 目標: 建立一篇索引文章，包含所有已發布文章的連結與簡介
- 驗收: 所有連結可以正常跳轉

--- milestone: 全部完成 → 執行 /publish，等待確認 ---
```

### 任務完成的判定

- **普通任務**：Claude Code 自動驗收後繼續，不打斷你
- **里程碑節點**：暫停，展示產出，等待你確認後才繼續

### 任務狀態標記

| 標記 | 含義 |
|------|------|
| `⏳ 待執行` | 還沒開始 |
| `🔄 進行中` | Claude Code 正在執行 |
| `✅ 完成` | 執行成功 |
| `❌ 失敗` | 執行失敗，需要處理 |
| `⏸ 暫停` | 等待人工介入 |

---

## 十、狀態管理：兩層結構

```text
state/
  session-專案名/
    manifest.json       ← 輕量：各任務狀態、產出路徑、關鍵參數
    task1-output.md     ← 重量：task1 完整輸出，按需讀取
    task2-output.md     ← task2 讀取 task1-output.md 取得上下文
```

Claude Code 啟動時只讀 `manifest.json`（很小），
需要回溯排查時才去讀具體的 `taskN-output.md`。

**manifest.json 範例：**
```json
{
  "session": "claude-code-docs",
  "tasks": {
    "task1": {
      "status": "completed",
      "output_file": "state/session-claude-code-docs/task1-output.md",
      "key_params": { "total_urls": 32, "urls_file": "scripts/urls.txt" }
    },
    "task2": {
      "status": "in_progress",
      "processed": 10,
      "total": 32
    }
  }
}
```

---

## 十一、自動回溯：讓 Pipeline 自癒

### 三種回溯策略

```yaml
回溯策略: full      # 全自動，無限回溯直到成功（簡單獨立任務）
回溯策略: guided    # 半自動，每次回溯前確認（推薦，複雜專案）
回溯策略: manual    # 手動，失敗就停下來等你決定
```

### guided 模式的典型流程

```text
前端（task3）執行，呼叫後端 API 失敗
    ↓
Claude Code 分析錯誤
    ↓
回報：「判斷是後端欄位型別問題（task2），
       打算修改 backend/models.py，是否繼續？[y/n]」
    ↓
你確認
    ↓
task2 自動修復 → 重新測試通過 → task3 繼續執行 → 成功
```

### 兩條保護原則

- **最大回溯深度：2 層**。超過 2 層說明根本原因不明，暫停等你介入
- **修復後漂移偵測**：每次自動修復後，Claude Code 告知修改了哪些檔案、理由是什麼、是否影響其他任務

---

## 十二、日誌系統：按 Session 組織

```text
logs/
  sessions/
    session-claude-code-docs.md    ← 該系列所有任務的日誌（含回溯紀錄）
    session-fullstack-project.md
  standalone/
    2026-03-11-fix-login-bug.md    ← 一次性獨立任務
```

### 每個任務的日誌結構

```markdown
## Task2: 後端 API 開發

### 📋 計畫
- 基於 task1 的 schema，產生 CRUD 介面
- 步驟：讀取 schema → 產生介面 → 寫測試 → 驗證

### ⚙️ 執行紀錄
- [10:23] 讀取 task1-output.md ✅
- [10:25] 執行測試，3 個失敗
- [10:26] 修復 bug：欄位型別不符（int → string）
- [10:27] 測試全部通過 ✅

### ✅ 結果摘要
- 產出：backend/main.py, backend/test_api.py
- 傳遞給下個任務：API_BASE_URL=http://localhost:8000
```

---

## 十三、上下文管理：主動管理，不要等它滿

### 該重啟的訊號

不要等到上下文爆滿才處理，這些訊號說明該重啟了：

- Claude 開始重複已經做過的事，或者和之前的回答矛盾
- 你發現它忽略了 CLAUDE.md 裡的規則
- `/context` 顯示使用超過 **60-70%**（不要等到 90%+）
- 剛完成一個完整的功能模組，準備開始新的模組

### 三種重啟策略

**`/compact`（盡量避免）**
自動壓縮上下文，過程不透明，重要細節可能被丟棄。

**`/clear` + 重新對齊改動（簡單重啟）**
清空後讓 Claude 讀取 `git status` / `git diff` 涉及的檔案（也可以自己設定一個自訂的 `/catchup` Skill 一鍵觸發），快速恢復上下文。
適合任務相對簡單、改動集中在少數檔案的情況。

**文件化後重啟（複雜任務）**
讓 Claude 把目前計畫和進度寫進一個 `.md` 檔案，
`/clear` 後新 session 讀這個檔案繼續。
這正是我們設計 TASKS.md + state/ 的原因——
`manifest.json` 就是輕量級的「進度檔案」，
新 session 只需讀 CLAUDE.md + TASKS.md + manifest.json 就能恢復全貌。

---

## 十四、完整的專案結構

```text
專案根目錄/
├── CLAUDE.md                        # ≤200行，核心規則 + 詳細文件的索引
├── TASKS.md                         # 目前任務清單
│
├── .mcp.json                        # 專案層級 MCP 設定
├── .claude/
│   ├── settings.json                # Hooks 與權限設定
│   ├── hooks/
│   │   └── block-dangerous.sh       # 危險指令攔截（確定性）
│   ├── skills/
│   │   ├── new-post/SKILL.md        # 寫文章（手動觸發）
│   │   ├── publish/SKILL.md         # 發布（手動觸發，禁止自動）
│   │   └── front-matter-check/      # Front Matter 檢查（自動觸發）
│   │       SKILL.md
│   └── docs/                        # 漸進式揭露的詳細文件
│       ├── writing-style.md         # 寫作風格（寫文章時由 CLAUDE.md 引用）
│       └── hexo-conventions.md      # Hexo 約定（改設定時引用）
│
├── state/                           # 任務狀態（兩層結構）
│   └── session-xxx/
│       ├── manifest.json
│       └── task1-output.md
│
└── logs/                            # 執行日誌（依 session 組織）
    ├── sessions/
    └── standalone/
```

---

## 十五、分階段建置：不要一步到位

**第一階段：立刻建置（今天就該有）**
- CLAUDE.md（精簡到 200 行以內）
- `.claude/settings.json` + `block-dangerous.sh` Hook
- TASKS.md（依需求建立任務）

**第二階段：用了一段時間後（遇到重複才建立）**
- Skills（觀察自己反覆糾正 Claude 什麼，再提煉）
- `.claude/docs/` 裡的詳細文件
- 提交前測試的 Hook

**第三階段：專案變複雜後（真正需要再加）**
- Subagents（有並行任務需求時）
- MCP（需要存取外部服務時）
- Plugins（需要跨專案重用時）

---

## 十六、給自己的 SOP

**每次開始新任務：**

1. 檢查 CLAUDE.md 是否需要更新
2. 在 TASKS.md 裡寫任務（目標 + 約束 + 驗收 + 回溯策略）
3. 啟動：`claude`，說「讀取 TASKS.md，從第一個待執行任務開始」
4. 在里程碑節點把關，確認後繼續
5. 任務完成後看日誌，把 Claude 犯過的錯記錄進 CLAUDE.md

**每次 Claude 犯錯後：**

1. 一次性錯誤 → 直接糾正
2. 重複錯誤 → 加進 CLAUDE.md 的「Claude 常犯的錯誤」段落（禁止 + 替代方案）
3. 同類任務的流程問題 → 提煉成 Skill

---

## 十七、常見迷思

| 迷思 | 正確做法 |
|------|---------|
| 給 Claude Code 寫好腳本讓它執行 | 只描述需求，讓它自己決定怎麼實作 |
| CLAUDE.md 越長越好 | ≤200 行，細節用 docs/ 做漸進式揭露 |
| 一開始就設計好所有 Skills | 先用，遇到重複再提煉 |
| 安全規則寫在 CLAUDE.md | 用 Hook 強制執行，不依賴 Claude 記得 |
| 完全不管，讓它全自動跑完 | 設定里程碑，在關鍵節點把關 |
| 出錯了重新開始 | 利用 state/ 和日誌，從中斷點繼續 |
| 給每種任務建立專用 Subagent | 用 Skill + 內建 Task 工具，讓主 agent 自己決定如何委派 |
| 上下文滿了才處理 | 看到訊號就主動 /clear，用 manifest.json 儲存進度 |
| 規則只寫「不要做 X」 | 同時給替代方案，否則 Claude 遇到必須做 X 時會卡住 |

---

*本文持續更新，記錄我在實際使用中的新發現。*
*最後更新：2027-01-02*

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 下一篇：[精讀官方文件：Claude Code 概述](/zh-tw/2026/03/29/ai-tools/official-docs/claude-overview/)
