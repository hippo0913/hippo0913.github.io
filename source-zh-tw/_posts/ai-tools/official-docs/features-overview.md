---
title: 精讀官方文件：擴充 Claude Code
date: 2026-03-03 23:00:00
updated: 2026-03-31 15:00:00
tags:
  - Claude Code
  - Skills 與 Plugins
categories: [AI 工具系列]
series: claude-code
series_index: 26
description: Claude Code 內建工具涵蓋大多數開發任務，但你還可以透過 CLAUDE.md、Skills、Subagents、MCP、Hooks、Plugins 等擴充層來客製化它。本文幫你釐清 7 大擴充功能的作用、差異、優先順序與上下文成本。
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/zh-CN/features-overview
---

> 💬 hippo：這是 Claude Code 官方文件精讀系列的第一篇。先理解擴充功能的整體架構，才能知道什麼時候該用什麼工具。

---

## 一、這個功能是什麼

Claude Code 的核心是一個能推理程式碼的 AI 模型，搭配一套內建工具——檔案讀寫、程式碼搜尋、指令執行、網路存取。這套內建工具已經能涵蓋絕大多數程式開發任務了。

本篇要講的是**擴充層**：你主動加入的自訂功能，用來告訴 Claude 更多專案知識、連接外部服務、自動化工作流程。擴充層一共 7 大功能：CLAUDE.md、Skills、Subagents、Agent teams、MCP、Hooks、Plugins。理解它們各自的定位與適用情境，是高效使用 Claude Code 的關鍵。

<!-- more -->

---

## 二、官方教學精讀

### 2.1 擴充功能概覽

7 大功能分別作用於代理迴圈（Agent Loop，即 Claude 每次收到指令後的「思考—行動—觀察」迴圈）的不同環節。下表一目了然：

| 功能 | 作用 | 何時使用 | 範例 |
|------|------|----------|------|
| **CLAUDE.md** | 每次對話自動載入的持久上下文 | 專案約定、「始終執行 X」規則 | 「用 pnpm 不用 npm，提交前跑測試」 |
| **Skill** | Claude 可呼叫的說明、知識與工作流程 | 可重用內容、參考文件、可重複任務 | `/deploy` 執行部署清單；API 文件 skill |
| **Subagent** | 在隔離上下文中執行，只回傳摘要結果 | 上下文隔離、並行任務、專門工作者 | 讀取幾十個檔案但只回傳關鍵發現 |
| **Agent teams** | 協調多個獨立的 Claude Code 工作階段 | 並行研究、多角色審查、競爭假設除錯 | 同時啟動安全性、效能、測試三個審查者 |
| **MCP** | 連接到外部服務（Model Context Protocol，一種讓 AI 連接外部工具的標準協定） | 需要外部資料或操作 | 查詢資料庫、發 Slack、控制瀏覽器 |
| **Hook** | 在事件上執行的確定性腳本（不涉及 LLM） | 可預測的自動化 | 每次檔案編輯後自動跑 ESLint |
| **Plugin** | 打包層，將 skills/hooks/subagents/MCP 捆綁成可安裝單元 | 跨儲存庫重用、分發給他人 | `/my-plugin:review` 命名空間化 |

> 💬 hippo：**Plugins** 是打包層。它把 skills、hooks、subagents 和 MCP 伺服器打包成一個可安裝單元。Plugin skills 是帶命名空間的（如 `/my-plugin:review`），所以多個 plugins 可以和平共存。如果你想把自己的組態方案分享給團隊，或者發布到 marketplace 讓其他人使用，Plugin 就是正確的選擇。

### 2.2 相似功能比較

這 7 個功能中，有幾組看起來很像，容易混淆。以下逐一拆解。

**Skill vs Subagent：**

| 面向 | Skill | Subagent |
|------|-------|----------|
| **本質** | 可重用的說明、知識或工作流程 | 擁有獨立上下文視窗的隔離工作者 |
| **關鍵優勢** | 在不同上下文之間共享內容 | 上下文隔離，工作獨立進行，僅回傳摘要 |
| **最適合** | 參考材料、可呼叫的工作流程（如 `/deploy`） | 讀取大量檔案的任務、並行工作、專門工作者 |

Skills 可以是**參考型**（提供知識，如 API 風格指南）或**操作型**（觸發動作，如 `/deploy`）。

當需要上下文隔離，或者主對話的上下文視窗快滿時，就該用 Subagent。Subagent 可能讀取幾十個檔案、跑大量搜尋，但主對話只會收到一段摘要。

**兩者可以結合**：Subagent 可以透過 `skills:` 欄位預載特定 skills；Skill 可以透過 `context: fork` 在隔離上下文中執行。

**CLAUDE.md vs Skill：**

| 面向 | CLAUDE.md | Skill |
|------|-----------|-------|
| **載入方式** | 每次工作階段自動載入 | 依需求載入 |
| **能否引入檔案** | 能，用 `@path` 匯入 | 能，用 `@path` 匯入 |
| **能否觸發工作流程** | 不能 | 能，用 `/<name>` |
| **最適合** | 「每次都要遵守」的規則 | 參考材料、可觸發的工作流程 |

簡單判斷：如果 Claude 應該**始終知道**，放 CLAUDE.md；如果只是**偶爾需要**的參考或工作流程，做成 Skill。

**CLAUDE.md vs Rules vs Skills：**

三者都能存放說明，但載入方式不同：

| 面向 | CLAUDE.md | `.claude/rules/` | Skill |
|------|-----------|-------------------|-------|
| **載入時機** | 每次工作階段 | 每次工作階段，或開啟符合條件的檔案時 | 依需求，被呼叫或相關時 |
| **作用範圍** | 整個專案 | 可以限定到檔案路徑 | 特定任務 |
| **最適合** | 核心約定與建置指令 | 語言或目錄特定的指南 | 參考材料、可重複工作流程 |

`.claude/rules/` 的殺手鐧是 `paths` frontmatter，可以讓規則只在特定目錄或檔案生效：

```yaml
---
description: Go 项目的测试规范
paths:
  - "**/*.go"
---
# Go 测试规范
- 测试文件放在同目录，命名为 `*_test.go`
- 运行 `go test ./...` 确保全部通过
- 表驱动测试优先
```

這樣當 Claude 操作 `.go` 檔案時才載入這條規則，避免了無謂的上下文消耗。

**Subagent vs Agent team：**

| 面向 | Subagent | Agent team |
|------|----------|------------|
| **上下文** | 自有上下文，結果回傳給呼叫者 | 自有上下文，完全獨立 |
| **通訊** | 只向主代理回報結果 | 隊友之間直接互發訊息 |
| **協調** | 主代理管理所有工作 | 共享任務清單，自主協調 |
| **最適合** | 只關心最終結果的聚焦任務 | 需要討論與協作的複雜工作 |
| **Token 成本** | 較低：摘要回傳至主上下文 | 較高：每個隊友都是獨立的 Claude 執行個體 |

**MCP vs Skill：**

| 面向 | MCP | Skill |
|------|-----|-------|
| **本質** | 連接外部服務的協定 | 知識、工作流程與參考材料 |
| **提供** | 工具與資料存取 | 知識、工作流程、參考材料 |
| **範例** | Slack 整合、資料庫查詢、瀏覽器控制 | 程式碼審查清單、部署工作流程、API 風格指南 |

這兩個並不衝突，而是協同運作：**MCP 給 Claude 與外部系統互動的能力**，**Skill 給 Claude 如何有效使用這些工具的知識**。

### 2.3 功能分層與優先順序

功能可以在多個層級定義：使用者層級（所有專案通用）、專案層級（目前專案）、Plugin 層級、託管原則層級（企業統一管理）。當同一功能在不同層級都存在時，它們的合併行為各不相同：

| 功能 | 分層行為 | 優先順序（高 → 低） |
|------|----------|----------------------|
| **CLAUDE.md** | 累加：所有層級同時貢獻內容 | 越具體的說明優先（子目錄 > 專案根目錄 > 使用者層級） |
| **Skills** | 依名稱覆寫 | 託管 > 使用者 > 專案 > Plugin |
| **Subagents** | 依名稱覆寫 | 託管 > CLI 旗標 > 專案 > 使用者 > Plugin |
| **MCP 伺服器** | 依名稱覆寫 | 本機 > 專案 > 使用者 |
| **Hooks** | 合併：所有註冊的 hooks 都會觸發 | 不覆寫，全部執行 |

CLAUDE.md 的累加行為代表：工作目錄及上層的檔案會在啟動時載入，子目錄的 CLAUDE.md 則在你存取到那些檔案時才載入。當說明發生衝突時，Claude 會自行判斷，通常越具體的規則越優先。

### 2.4 組合功能實戰

真實情境中，你不會只用一種擴充，而是根據工作流程組合運用：

| 模式 | 運作原理 | 範例 |
|------|----------|------|
| **Skill + MCP** | MCP 提供連接能力，Skill 教 Claude 怎麼用好它 | MCP 連接資料庫，Skill 記錄資料表結構與查詢模式 |
| **Skill + Subagent** | Skill 為並行工作產生多個 Subagent | `/audit` Skill 同時啟動安全性、效能、風格三個 Subagent |
| **CLAUDE.md + Skills** | CLAUDE.md 存核心規則，Skills 存依需求載入的參考材料 | CLAUDE.md 寫「遵循 API 規範」，Skill 包含完整 API 風格指南 |
| **Hook + MCP** | Hook 透過 MCP 觸發外部操作 | 編輯後 Hook 在 Claude 修改了關鍵檔案時發送 Slack 通知 |

### 2.5 上下文成本詳解

你加入的每個功能都會消耗 Claude 的上下文視窗。太多內容不僅會撐滿視窗，還會產生雜訊讓 Claude 效率下降——Skill 可能觸發不準確，或者 Claude 忘記你的約定。

| 功能 | 何時載入 | 載入內容 | 上下文成本 |
|------|----------|----------|------------|
| **CLAUDE.md** | 工作階段開始 | 完整內容 | **每個請求都消耗** |
| **Skills** | 工作階段開始 + 使用時 | 啟動時載入描述，使用時載入完整內容 | 低（每個請求只有描述） |
| **MCP 伺服器** | 工作階段開始 | 工具名稱；完整 JSON Schema 延遲到使用時才載入 | 低（工具搜尋預設啟用，消耗約 10%） |
| **Subagents** | 產生時 | 全新隔離的上下文，含系統提示、指定 Skills、CLAUDE.md、git 狀態 | 與主工作階段完全隔離 |
| **Hooks** | 觸發時 | 預設無（外部腳本執行） | **零**，除非 Hook 回傳了額外輸出 |

這裡有幾個值得注意的細節：

**MCP 的工具搜尋機制**：預設啟用，啟動時只載入工具名稱，完整的 JSON Schema（定義工具參數的結構）在 Claude 實際呼叫某個工具時才延遲載入。這代表閒置的 MCP 工具消耗的上下文很少。但 MCP 連線可能在工作階段中途無聲失敗——如果伺服器斷線，工具會毫無警告地消失。Claude 可能嘗試呼叫一個已經不存在的工具然後報錯。發現這種情況時，用 `/mcp` 指令檢查連線狀態。

**Skill 的零成本模式**：預設情況下，Skill 描述會在工作階段開始時載入，好讓 Claude 判斷什麼時候該用哪個 Skill。如果你有些 Skill 只想手動觸發，可以在 frontmatter 中設定 `disable-model-invocation: true`：

```yaml
---
name: db-migration
description: 数据库迁移操作指南
disable-model-invocation: true
---
# 数据库迁移指南

## 步骤
1. 在 `migrations/` 目录创建迁移文件
2. 运行 `yarn db:migrate:up` 应用迁移
3. 验证迁移结果后提交
```

設定後，Claude 完全看不到這個 Skill，只有你用 `/db-migration` 手動呼叫時才會載入，上下文成本降為零。

**Subagent 不繼承主工作階段的 Skills**：Subagent 啟動時獲得的是全新的隔離上下文，它只包含你在 `skills:` 欄位中明確指定的 Skills。主工作階段已經載入的 Skills 不會自動傳遞給 Subagent。

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我實際使用中踩過的坑與解決方案：

### 3.1 CLAUDE.md 膨脹問題

我的部落格專案 CLAUDE.md 一開始只有 50 行，寫著建置指令與程式碼規範。隨著專案複雜度提高，不斷往裡面加規則——截圖驗證流程、Hook 設定說明、系列文章規範——最後膨脹到 300+ 行。

後果是 Claude 開始**忽略部分規則**。不是不想遵守，而是上下文太長，規則之間互相「稀釋」了。有些規則它就是「看不見」了。

**我的解決方案**：把特定情境的規則拆到 `.claude/rules/` 目錄下，用 `paths` frontmatter 限定生效範圍。例如截圖驗證的規則只在編輯 `_posts` 目錄下的檔案時才生效，Go 專案的測試規範只在操作 `.go` 檔案時載入。CLAUDE.md 本身精簡回 100 行以內，只保留最核心的專案約定。

### 3.2 MCP 連線中斷

我在專案中設定了 Puppeteer 的 MCP 伺服器用於截圖驗證。有一次工作階段中，Claude 報錯說找不到截圖工具。排查後發現是 MCP 伺服器程序掛掉了，但 Claude 沒有任何提示——它只是嘗試呼叫一個不存在的工具然後報錯。

**我的解決方案**：養成習慣，遇到 Claude 呼叫外部工具報錯時，第一反應就是執行 `/mcp` 檢查伺服器狀態。後來我加了一個 Hook，在每次工作階段開始時自動檢查 MCP 連線狀態。

### 3.3 Skill 描述模糊導致誤載入

我建立了一個 Skill 用於部落格文章發布前的自檢清單，但 description 欄位寫得太籠統（「文章檢查工具」）。結果 Claude 在處理程式碼提交時也誤載入了這個 Skill，因為「檢查」這個詞太寬泛。

**我的解決方案**：最佳化 Skill 的 description 欄位，寫得更具體——「部落格文章發布前的內容品質檢查清單，僅在編輯 `_posts` 目錄下的 Markdown 檔案時使用」。精確的描述讓 Claude 能更準確地判斷何時該載入這個 Skill。

### 3.4 Subagent 不繼承主工作階段 Skills

我有一個 `/doc-rewrite` Skill 用於文件重寫工作流程，裡面定義了評分標準與寫作規範。當我讓 Claude 用 Subagent 並行處理多篇文章時，發現 Subagent 完全不知道這些規範——它根本看不到主工作階段裡載入的 Skill。

**我的解決方案**：在產生 Subagent 時，明確在 `skills:` 欄位中指定需要傳遞的 Skills：

```yaml
skills:
  - doc-rewrite
  - scoring-rules
```

### 3.5 我的選擇策略

給新手的建議是依需求加入，不要一口氣全上：

1. **先從 CLAUDE.md 開始**：把專案最核心的約定寫進去（套件管理器、建置指令、目錄結構）
2. **遇到重複任務時加 Skill**：經常要做的程式碼審查、部署流程，做成可呼叫的 Skill
3. **需要外部資料時加 MCP**：想讓 Claude 查詢資料庫、發 Slack、控制瀏覽器
4. **要自動化時加 Hook**：存檔後自動 lint、提交前自動跑測試
5. **需要隔離或並行時用 Subagent**：大量檔案搜尋、多任務並行
6. **複雜協作用 Agent team**：多角色審查、競爭假設驗證

---

## 四、常見問題

**Q: CLAUDE.md 和 Skill 都能存說明，該用哪個？**

A: 看「是否每次都需要」。每次對話都要遵守的規則（建置指令、程式碼規範、目錄結構），放 CLAUDE.md；偶爾用到的參考材料（API 文件、部署清單、審查流程），做成 Skill。經驗法則：CLAUDE.md 控制在 200 行以內，超過就拆到 `.claude/rules/` 或 Skills。

**Q: Subagent 和 Agent team 有什麼差異？**

A: Subagent 是在目前工作階段內啟動的「臨時工」，做完事回傳摘要就結束，由主代理統一管理。Agent team 則是多個完全獨立的 Claude Code 執行個體，它們之間可以直接通訊、共享任務清單、自主協調。需要討論與協作的複雜工作選 Agent team，只要結果的聚焦任務選 Subagent。

**Q: 上下文滿了怎麼辦？**

A: 三步驟排查：一查 CLAUDE.md 是否太長（超過 200 行就該拆分）；二查 MCP 伺服器是否太多（每個伺服器的工具定義都會佔用上下文）；三查 Skill 是否可以用 `disable-model-invocation: true` 隱藏不常用的項目。

**Q: Hook 會消耗上下文嗎？**

A: 預設不會。Hook 作為外部腳本執行，零上下文消耗。只有當 Hook 回傳了輸出資訊時，這些輸出才會作為訊息加入對話中佔用上下文。

**Q: 我的 rules 檔案怎麼只在特定目錄生效？**

A: 在 `.claude/rules/` 下的 Markdown 檔案中使用 `paths` frontmatter 指定比對模式。例如 `paths: ["**/*.go"]` 只在操作 Go 檔案時載入，`paths: ["src/components/**"]` 只在編輯 `src/components` 目錄時生效。不寫 `paths` 則每次工作階段都會載入。

**Q: 怎麼知道 Skill 是否已正確載入？**

A: 在工作階段中輸入 `/` 可以看到所有可用 Skill 的清單。如果 Skill 帶有 `disable-model-invocation: true`，它不會出現在 Claude 的自動探索清單中，但你可以手動用 `/skill-name` 呼叫。如果呼叫時報錯，請檢查檔名與 frontmatter 的 `name` 欄位是否一致。

---

## 五、小結

| 功能 | 一句話 | 典型情境 |
|------|--------|----------|
| CLAUDE.md | 每次載入的「專案說明書」 | 專案約定、建置指令 |
| Skill | 可呼叫的「知識包」 | 參考文件、部署工作流程 |
| Subagent | 隔離的「臨時工」 | 大規模搜尋、並行任務 |
| Agent team | 協作的「團隊」 | 多角色審查、競爭假設驗證 |
| MCP | 外部服務的「連接器」 | 資料庫、Slack、瀏覽器 |
| Hook | 事件觸發的「自動化腳本」 | 存檔後 lint、提交前檢查 |
| Plugin | 打包分發的「工具箱」 | 跨儲存庫重用、marketplace 發布 |

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：CLI 參考](/zh-tw/2026/03/04/ai-tools/official-docs/cli-reference/)
- 下一篇：[精讀官方文件：法律與合規](/zh-tw/2026/03/02/ai-tools/official-docs/legal-and-compliance/)

---

*本文精讀自 [Extend Claude Code](https://code.claude.com/docs/zh-CN/features-overview)*

*最後更新：2026-03-31*
