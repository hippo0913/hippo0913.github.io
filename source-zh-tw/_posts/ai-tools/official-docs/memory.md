---
title: 精讀官方文件：Claude 如何記住你的專案
date: 2026-03-22 23:00:00
updated: 2026-03-31 15:30:00
tags:
  - Claude Code
  - 上下文與規則
categories: [AI 工具系列]
series: claude-code
series_index: 8
description: Claude Code 內建兩套記憶系統：CLAUDE.md（你撰寫的指令）與自動記憶（Claude 自行整理的筆記）。理解兩者的差異與用法，能讓 Claude 跨工作階段維持對你專案與偏好的理解。
cover: /img/covers/claude-workflow.webp
source_url: https://code.claude.com/docs/zh-TW/memory
---

> 💬 hippo：每個 Claude Code 工作階段都是從「零記憶」開始。想要 Claude 記住你的專案規範、撰寫程式碼的習慣與常用指令？這篇文章講的就是如何讓它「擁有記憶」。

---

## 核心概念：兩套記憶系統

Claude Code 提供兩套互補的記憶機制：

| 特性 | CLAUDE.md 檔案 | 自動記憶 |
|------|---------------|----------|
| **由誰撰寫** | 你 | Claude |
| **包含內容** | 指令與規則 | 學習到的經驗與模式 |
| **作用範圍** | 專案、使用者或組織 | 每個工作樹（worktree） |
| **載入時機** | 每個工作階段完整載入 | MEMORY.md 前 200 行於每次工作階段載入，主題檔案依需求讀取 |
| **典型用途** | 程式碼風格標準、工作流程、專案架構 | 建置指令、除錯見解、Claude 歸納出的偏好 |
| **subagent 支援** | 讀取主程序的 CLAUDE.md | 可維護各自的自動記憶 |

> 💬 hippo：簡單來說——**CLAUDE.md 是你告訴 Claude 該怎麼做，自動記憶則是 Claude 自己學到的東西**。兩者皆屬於「上下文」而非強制設定，CLAUDE.md 的內容會作為使用者訊息傳遞給 Claude，而不是系統提示詞。

<!-- more -->

---

## 一、CLAUDE.md 檔案詳解

### 1.1 檔案位置與載入機制

CLAUDE.md 可以放置於多個位置，形成三層層級架構：

| 範圍 | 位置 | 目的 | 使用情境 | 共享對象 |
|------|------|------|----------|----------|
| **受管政策** | macOS: `/Library/Application Support/ClaudeCode/CLAUDE.md`<br>Linux/WSL: `/etc/claude-code/CLAUDE.md`<br>Windows: `C:\Program Files\ClaudeCode\CLAUDE.md` | 組織層級的 IT 管理指令 | 禁止使用特定工具、強制執行安全政策 | 組織內所有使用者 |
| **專案指令** | `./CLAUDE.md` 或 `./.claude/CLAUDE.md` | 專案架構、程式碼風格標準、常見工作流程 | 程式碼風格、建置指令、測試慣例 | 透過 git 與團隊共享 |
| **使用者指令** | `~/.claude/CLAUDE.md` | 適用於所有專案的個人偏好 | 個人撰寫習慣、偏好的工作流程 | 僅限本人（所有專案） |

Claude Code 會從目前工作目錄**向上走訪目錄樹**，載入沿途所有的 CLAUDE.md。子目錄中的 CLAUDE.md 則會在 Claude 讀取該目錄時依需求載入。

**HTML 註解的特殊行為**：區塊級 HTML 註解（`<!-- ... -->`）在注入 Claude 上下文之前會被剝離，但程式碼區塊內的註解會予以保留。這代表你可以在 CLAUDE.md 中留給人類維護者閱讀的備註，而不會消耗 Claude 的上下文 token：

```markdown
<!-- 這是給人看的筆記，不會消耗 Claude 的上下文 token -->
<!-- 可以寫維護提醒、TODO 等，例如：這個檔案上次更新於 2026-03 -->

## 建置指令
- 開發：`npm run dev`
- 測試：`npm test`
```

#### 從其他目錄載入（--add-dir 旗標）

`--add-dir` 旗標可讓 Claude 存取主工作目錄以外的其他目錄，但預設不會載入這些目錄裡的 CLAUDE.md。若要一併載入，需設定以下環境變數：

```bash
CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1 claude --add-dir ../shared-config
```

> 💬 hippo：HTML 註解自動剝離這個特性非常實用。我在 CLAUDE.md 裡都會用註解標記每個段落是什麼時候加上去的、為什麼要加，既方便日後維護，又不會浪費 Claude 的上下文視窗。

### 1.2 撰寫有效指令與組織規則

CLAUDE.md 是**上下文**，而非強制性的設定檔。它會作為使用者訊息傳遞給 Claude，Claude 會盡量遵循，而指令寫得越具體、簡潔，遵循度就越高。

**四項關鍵原則**：

| 原則 | 說明 | 範例 |
|------|------|------|
| **篇幅** | 每個檔案控制在 200 行以內 | 過長會消耗上下文並降低遵循度 |
| **結構** | 使用標題與清單分組 | 有條理的段落比密集文字更容易被遵循 |
| **具體性** | 撰寫可驗證的具體指令 | 「使用 2 空格縮排」勝過「正確格式化程式碼」 |
| **一致性** | 消除彼此衝突的指令 | 兩條互相矛盾的規則會讓 Claude 任意擇一 |

#### @path 匯入語法

CLAUDE.md 支援透過 `@path` 語法匯入外部檔案：

```markdown
# 專案概述
參閱 @README.md 了解專案背景
參閱 @package.json 了解可用指令

# 詳細規範
- Git 工作流程：@docs/git-workflow.md
- API 設計：@docs/api-design.md

# 個人偏好（不提交到 git）
- @~/.claude/my-preferences.md
```

匯入特性：支援相對路徑與絕對路徑，最大遞迴深度為 5 層，相對路徑會相對於包含該語法的檔案位置進行解析。

#### .claude/rules/ 分主題管理

大型專案可以利用規則目錄分主題管理指令，並搭配 `paths` frontmatter 將規則限定於特定檔案路徑：

```yaml
# .claude/rules/typescript.md
---
paths:
  - "src/**/*.{ts,tsx}"
  - "lib/**/*.ts"
  - "tests/**/*.test.ts"
---

# TypeScript 開發規則
- 所有公開函式必須有 JSDoc 註解
- 使用嚴格空值檢查
```

**glob 模式比對範例**：

| 模式 | 比對範圍 |
|------|----------|
| `**/*.ts` | 任意目錄下的所有 TypeScript 檔案 |
| `src/**/*` | `src/` 目錄下的所有檔案 |
| `*.{ts,tsx}` | 目前目錄的 ts 與 tsx 檔案（大括號展開） |
| `src/**/*.{ts,tsx}` + `tests/**/*.test.ts` | 多模式組合，同時比對多個目錄 |

> 💬 hippo：利用 paths 限定作用範圍，是降低上下文雜訊的關鍵。舉例來說，如果你的專案前後端混寫，讓 TypeScript 規則僅比對 `src/**`，在修改 Python 檔案時就不會白白浪費上下文。

#### 使用者層級規則與符號連結

`~/.claude/rules/` 中的規則適用於你本機上的每個專案，載入順序早於專案規則（因此專案規則的優先權較高）。`.claude/rules/` 目錄同樣支援符號連結，方便維護一組共用規則並連結至多個專案。

### 1.3 大型團隊管理

在團隊與企業開發情境中，必須釐清「受管設定」與「受管 CLAUDE.md」之間的職責劃分：

| 職責 | 受管設定（Managed Settings） | 受管 CLAUDE.md |
|------|---------------------------|----------------|
| **本質** | 技術層面的強制限制 | 行為層面的指導建議 |
| **典型用途** | 封鎖特定工具、限制權限、強制使用代理伺服器 | 程式碼風格、工作流程、架構規範 |
| **能否排除** | 由 IT 部門管理 | 不可排除（確保組織規範始終生效） |
| **部署方式** | 透過企業管理工具分派 | 放置系統層級檔案 |

> 💬 hippo：受管 CLAUDE.md 無法透過 `claudeMdExcludes` 排除——這是刻意設計的安全機制，用來確保組織的合規要求永遠對 Claude 生效。

#### 排除無關的 CLAUDE.md

在 monorepo 環境下，有時需要排除其他團隊的 CLAUDE.md。`claudeMdExcludes` 會跨層合併，建議寫在 `.claude/settings.local.json` 讓排除規則維持在本機端（不影響其他團隊成員的設定）：

```json
{
  "claudeMdExcludes": [
    "**/monorepo/CLAUDE.md",
    "/home/user/monorepo/other-team/.claude/rules/**"
  ]
}
```

---

## 二、自動記憶詳解

### 2.1 運作原理與儲存結構

自動記憶讓 Claude **自行判斷什麼資訊值得記下**——例如建置指令、除錯技巧、架構決策，以及你曾糾正過它的偏好。Claude 不會在每個工作階段都寫入記憶，而是只在認定有值得留存的內容時才進行記錄。

**儲存結構**：

```text
~/.claude/projects/<project>/memory/
├── MEMORY.md          # 索引檔案，每次工作階段載入前 200 行
├── debugging.md       # 除錯相關筆記
├── api-conventions.md # API 約定
└── patterns.md        # 發現的程式碼模式
```

幾個關鍵重點：

- **MEMORY.md 前 200 行**會在每次對話開始時自動載入，其餘主題檔案則依需求讀取
- `<project>` 路徑取決於 git 儲存庫，因此**同一儲存庫的所有 worktree 會共享記憶**
- 自動記憶保存在**本機端**，不會透過 git 同步，更換電腦後需要讓 Claude 重新學習
- `autoMemoryDirectory` 不接受專案層級設定（`.claude/settings.json`），這是基於安全考量，避免共享專案將記憶寫入重新導向至敏感位置

若需要自訂記憶目錄，只能在政策、本機或使用者層級進行組態設定：

```json
// ~/.claude/settings.local.json（本機設定）
{
  "autoMemoryEnabled": true,
  "autoMemoryDirectory": "~/my-custom-memory-dir"
}
```

> 💬 hippo：當你在介面上看到 "Writing memory" 或 "Recalled memory" 時，就表示 Claude 正在更新或讀取記憶檔案。

### 2.2 組態參數與 /memory 指令

| 參數名稱 | 設定層級 | 預設值 | 說明 |
|----------|----------|--------|------|
| `autoMemoryEnabled` | 使用者、本機、專案 | `true` | 是否啟用自動記憶，亦可透過環境變數 `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` 停用 |
| `autoMemoryDirectory` | 政策、本機、使用者 | `~/.claude/projects/<project>/memory/` | 自動記憶檔案的儲存目錄，**不接受專案層級設定** |
| `claudeMdExcludes` | 政策、使用者、專案、本機 | `[]` | 要排除的 CLAUDE.md 檔案 glob 模式陣列，會跨層合併，受管政策不可排除 |

執行 `/memory` 指令可以進行以下操作：

- **列出已載入的 CLAUDE.md 與規則檔案**——確認目前有哪些檔案生效
- **切換自動記憶功能開關**——暫時停用或重新啟用
- **開啟記憶資料夾**——直接瀏覽並編輯記憶檔案

**「讓 Claude 記住」vs「加到 CLAUDE.md」**：這是兩種截然不同的操作。對 Claude 說「記住這個」會將內容寫入自動記憶（Claude 自己的筆記）；說「加到 CLAUDE.md」則是寫入指令檔案（你制定的規則）。前者由 Claude 自行維護，後者則是明確的規範指令。

> 💬 hippo：如果你想查看自動記憶究竟存了什麼，直接執行 `/memory` 並開啟記憶資料夾瀏覽即可。我偶爾會去刪掉 Claude 記錯或已經過時的條目，以維持記憶品質。

---

## 三、疑難排解與比較

### 3.1 常見問題速查

**Claude 沒有遵循我的 CLAUDE.md**

排解步驟：

1. 執行 `/memory` 確認檔案確實已載入
2. 檢查檔案是否位於正確路徑（專案根目錄或 `.claude/` 目錄）
3. 讓指令更具體——「使用 2 空格縮排」遠比「好好格式化程式碼」有效
4. 檢查是否存在衝突指令，兩條互相矛盾的規則會讓 Claude 任意選擇其一

**不確定自動記憶到底存了什麼**

執行 `/memory`，接著選擇開啟記憶資料夾，直接檢視 MEMORY.md 與各個主題檔案；若發現過時內容直接手動刪除即可。

**CLAUDE.md 檔案過於龐大**

- 將詳細說明拆分至獨立檔案，再透過 `@path` 語法匯入
- 使用 `.claude/rules/` 分主題管理，並搭配 `paths` frontmatter 限縮適用範圍
- 建議目標：每個檔案控制在 200 行以內

**執行 `/compact` 後指令遺失**

CLAUDE.md 在 `/compact` 後會重新從磁碟載入，**在壓縮後依然完整保留**。如果某項指令消失了，代表它只在對話過程中口頭提過，並未寫入檔案。解決方式：明確指示 Claude「把它寫進 CLAUDE.md」。

#### --append-system-prompt：系統提示層級強制約束

如果你需要 Claude **強制**遵循特定指令（而非「盡量」遵循），可以使用 `--append-system-prompt` 旗標。它會把內容直接附加到系統提示詞中，非常適合用於腳本與自動化情境：

```bash
# 在 CI 腳本中強制特定的程式碼風格
claude --append-system-prompt "所有產生的程式碼必須使用 4 空格縮排"

# 自動化任務中強制輸出格式
claude --append-system-prompt "輸出必須是 JSON 格式，不要包含 markdown"
```

**使用情境比較**：

| 方式 | 運作方式 | 遵循強度 | 適用情境 |
|------|----------|----------|----------|
| CLAUDE.md | 作為使用者訊息傳遞 | 盡量遵循 | 專案規範、程式碼風格標準、日常工作流程 |
| `--append-system-prompt` | 附加至系統提示詞 | 強制性更高 | CI/CD 腳本、自動化任務、必須嚴格遵守的約束條件 |

> 💬 hippo：`--append-system-prompt` 必須在**每次呼叫時主動傳遞**，因此較適合腳本與自動化流程，而非日常互動開發。日常互動還是使用 CLAUDE.md 順手得多。

---

## 四、最佳實踐總結

| 情境 | 建議做法 |
|------|----------|
| 新專案 | 先建立 `CLAUDE.md`，寫清楚建置指令與目錄結構 |
| 團隊協作 | 將專案規範寫入 `./CLAUDE.md`，透過 git 共享 |
| 個人偏好 | 放在 `~/.claude/CLAUDE.md`，套用至所有專案 |
| 大型專案 | 使用 `.claude/rules/` 分主題管理，搭配 `paths` 限定作用範圍 |
| Monorepo | 使用 `claudeMdExcludes` 排除無關團隊的檔案 |
| 除錯問題 | 執行 `/memory` 檢查實際載入了哪些檔案 |
| 給人類看的備註 | 用 HTML 註解寫在 CLAUDE.md 裡，不消耗 Claude 上下文 |
| 需要強制遵循 | 在腳本中使用 `--append-system-prompt` |

---

**CLAUDE.md 是你交給 Claude 的「員工手冊」，自動記憶則是 Claude 自己的「工作筆記」**——兩者相輔相成，能讓 Claude 越用越懂你。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：常見工作流程](/zh-tw/2026/03/25/ai-tools/official-docs/common-workflows/)
- 下一篇：[精讀官方文件：Agent Skills（技能擴充）](/zh-tw/2026/03/21/ai-tools/official-docs/skills/)

---

*本文精讀自 [Claude 如何記住你的專案](https://code.claude.com/docs/zh-TW/memory)*

*最後更新：2026-03-31*
