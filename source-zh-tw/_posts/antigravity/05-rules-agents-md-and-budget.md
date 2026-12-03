---
title: Rules：AGENTS.md / GEMINI.md 分層發現與上下文預算
date: 2026-11-28 18:20:00
updated: 2026-11-28 18:20:00
tags:
  - Antigravity
  - Gemini
  - 上下文與規則
categories:
  - Antigravity 實戰
series: antigravity
series_index: 5
description: 對齊 Antigravity 官方 rules 手冊與本機實測：拆解 AGENTS.md / GEMINI.md / .agents/rules/ 向上走訪規則、觸發模式、24 KB 單檔上限與 20,000 Token 預算降級機制，以及多工具儲存庫共存寫法。
cover: /img/antigravity/05-rules-budget-cover.webp
---

很多人為專案撰寫 Agent 規則，第一步就是往儲存庫根目錄丟一個 `AGENTS.md`，然後越寫越長：程式碼風格、Git 規範、前端元件約定、後端遷移腳本、上線檢查清單全塞在一個 500 行的檔案裡。

用上一陣子就會發現兩個很隱蔽的問題：

- **寫得越長，末尾越不生效**：單一規則檔案超過上限後會被靜默截斷，放在檔案下半截的紅線模型根本沒讀到；
- **每開一條新工作階段都在白白消耗上下文**：改兩行前端 CSS 時，系統把資料庫分庫分表規範和發佈 Checklist 全灌進 System Prompt，既浪費 Token，又分散模型注意力。

Antigravity 的 Rules 系統從一開始就是依**分層發現 + 條件觸發 + 獨立預算降級**設計的。這篇對齊官方 `rules` 手冊與本機 `agy v1.5.19` 實測，把規則怎麼找、怎麼拆、超預算怎麼降級，以及儲存庫裡已有 `CLAUDE.md` 時怎麼共存一次講清楚。

<!-- more -->

![Antigravity Rules 分層發現、觸發機制與上下文預算](/img/antigravity/05-rules-discovery-budget.webp)

---

## 一、規則放哪裡、依什麼順序載入

Antigravity 不會全盤掃描你的磁碟，而是依固定的目錄約定發現規則，主要分三層：

| 層級 | 預設路徑 | 生效範圍 | 常見用途 |
| :--- | :--- | :--- | :--- |
| 目錄級規則 | 任意目錄的 `AGENTS.md` / `GEMINI.md` | 所在目錄及全部子目錄 | 模組專屬約定（如 `frontend/`、`migrations/`） |
| 儲存庫級規則 | `.agents/rules/*.md` 與 `.agents/rules.json` | 所在儲存庫（支援提交進 Git） | 團隊共享規範、依檔案類型或情境觸發的規則 |
| 全域規則 | `~/.gemini/config/AGENTS.md`（及 `GEMINI.md`、`rules/*.md`） | 本機所有工作區 | 個人偏好（回覆語言、程式碼精簡度、通用約束） |

有幾個容易踩到的目錄細節需要留意：

1. **目錄名稱相容性**：儲存庫級組態目錄建議統一使用 `.agents/`，系統同時也向下相容 `.agent/`、`_agents/` 與 `_agent/`（部分舊文件還會寫 `~/.gemini/GEMINI.md` 或 `~/.gemini/AGENTS.md`，新版本建議統一收斂到 `~/.gemini/config/` 底下）。
2. **向上走訪至儲存庫根目錄**：假設你的 Git 根目錄在 `repo/`，你在 `repo/services/billing/` 下啟動 `agy`，系統會從目前工作目錄（CWD）一路向上走訪到包含 `.git` 的儲存庫根目錄，沿途每一層的 `AGENTS.md`、`GEMINI.md` 與 `.agents/rules/` 都會被收集進來。
3. **跨層疊加、近者優先**：子目錄規則不會清空父目錄或全域規則，而是疊加生效；只有兩條規則直接衝突時，依以下優先順序裁決（由高到低）：
   1. **工作區目錄層級**（越靠近 CWD 的目錄優先權越高，一路向上至儲存庫根目錄）；
   2. **工作區明確宣告組態**（如 `.agents/rules.json`、`skills.json`、`plugins.json`）；
   3. **全域自動發現**（`~/.gemini/config/`）；
   4. **內建客製化項目**（隨用戶端打包、依名稱掛載的內建 Plugin 規則）；
   5. **全域明確宣告組態**（全域 JSON 清單中手動註冊的路徑）。
4. **依真實檔案路徑去重**：如果同一份規則檔案被多條路徑掃描到（例如建立過符號連結，或同時命中多個觸發條件），Antigravity 會依解析後的真實檔案路徑（realpath）去重，單輪對話中**絕不會重複注入兩次**。

整條發現與注入鏈路可以用下面這張圖串起來：

{% mermaid %}
flowchart TD
    S["在 CWD 啟動工作階段"] --> W["從 CWD 向上走訪至 .git 根目錄<br/>收集 AGENTS.md / GEMINI.md / .agents/rules/"]
    W --> G["合併全域 ~/.gemini/config/ 與啟用外掛的規則"]
    G --> D["依真實檔案路徑去重"]
    D --> T{"檢查觸發模式"}
    T -- "獨立檔案 / always_on" --> E["展開 @[label](path) 引用"]
    T -- "model_decision" --> M["僅注入名稱與 description<br/>由模型依需求決定是否載入"]
    T -- "glob" --> GL["讀寫命中對應路徑時才載入"]
    T -- "manual" --> MN["平時靜默，僅在工作階段中 @ 提即時載入"]
    E --> C{"展開後超過 24,000 bytes？"}
    C -- "是" --> TR["依行邊界靜默截斷至 24 KB 以內"]
    C -- "否" --> B
    TR --> B{"計入 20,000 Token 規則預算<br/>（內建外掛規則豁免）"}
    B -- "未超預算" --> IN["完整內嵌進 System Prompt"]
    B -- "超出預算" --> PT["降級為檔案路徑指標<br/>模型需要時自行 read_file"]
{% endmermaid %}

---

## 二、兩種寫法的差異與 4 種觸發模式

很多剛上手的人分不清楚：同樣是寫 Markdown，什麼時候寫根目錄 `AGENTS.md`，什麼時候寫 `.agents/rules/*.md`？核心差異就兩點——**能不能寫 Frontmatter** 和 **要不要依條件觸發**。

### 1. 獨立 `AGENTS.md` / `GEMINI.md`：簡單直接、目錄內常駐

放在任意目錄下的 `AGENTS.md` 或 `GEMINI.md` 是純 Markdown 檔案：

- **不支援 YAML frontmatter**：在頂部寫 `trigger: glob` 不會被解析，反而會被當成普通正文餵給模型；
- **始終生效**：只要工作階段的工作目錄落在該檔案所在目錄或其子目錄，就會無條件進入常駐規則佇列。

它最適合放體量小、幾乎每輪對話都要遵守的通用約束，例如儲存庫基本指令、語言要求、模組邊界。

### 2. `.agents/rules/*.md`：模組化拆分 + 4 種觸發器

需要把不同領域的規範拆開時，把規則放進 `.agents/rules/`（或全域 `~/.gemini/config/rules/`），每個檔案頂部用 YAML frontmatter 指定 `trigger`：

| `trigger` 值 | 必填附加欄位 | 觸發時機 | 適用情境 |
| :--- | :--- | :--- | :--- |
| `always_on` | 無 | 每輪對話無條件注入 | 儲存庫級底線規範、安全約定 |
| `model_decision` | `description` | 先只給描述，模型判斷相關再讀全文 | 排查指南、資料庫變更流程、發佈規範 |
| `glob` | `globs` | 讀寫命中路徑萬用字元的檔案時自動載入 | 前端樣式約定、SQL 遷移規則、測試規範 |
| `manual` | 無 | 預設不注入，僅在輸入框 `@` 提即時載入 | 緊急熱修復 SOP、特定稽核清單 |

舉兩個日常最省 Token 的寫法。例如只在修改前端元件或樣式時才生效的 `glob` 規則（`.agents/rules/frontend-style.md`；注意 AGY 會依絕對路徑比對，因此相對目錄前須補上 `**/` 前綴）：

```markdown
---
trigger: glob
globs: "**/src/components/**/*.tsx, **/src/styles/**/*.css"
description: 前端元件與樣式編寫規範
---

# 前端樣式約束

- 樣式變數統一複用 `src/styles/tokens.css`，不要硬編碼十六進位色碼。
- 表格第一欄固定 `white-space: nowrap`，防止窄螢幕下標題被拆成單字換行。
```

再例如只有涉及資料表結構變更時才讓模型依需求讀取的 `model_decision` 規則（`.agents/rules/db-migration.md`）：

```markdown
---
trigger: model_decision
description: 修改資料庫資料表結構、編寫或審查 SQL migration 腳本時使用
---

# 資料庫遷移約束

- 禁止在單次發布裡直接 `DROP COLUMN`，必須先停寫一個版本再清理。
- 所有 `ALTER TABLE` 必須附帶可回滾的 down script 與影響列數估算。
```

{% note warning %}
**踩坑提醒**：`trigger` 必須嚴格寫成 snake_case（`always_on`、`model_decision`、`glob`、`manual`），並且補齊對應的必填欄位（`model_decision` 必須有 `description`，`glob` 必須有 `globs`）。拼錯欄位名稱或漏填必填項時，用戶端不會跳出視窗報錯，規則會直接被靜默略過。
{% endnote %}

### 3. `@[label](path)` 引用展開與 `rules.json`

如果團隊多個模組共用一段 API 錯誤碼約定或風格文件，不用到處複製貼上。Antigravity 在規則檔案裡支援 `@[label](path)` 語法：

```markdown
# 後端服務規則

所有介面錯誤碼定義與回傳格式嚴格遵循公共文件：
@[API 錯誤碼規範](../../docs/api-error-codes.md)
```

載入規則時，系統會自動把目標檔案的內容**內嵌展開**到目前規則裡。

此外，如果你的共享規則目錄不在預設的 `.agents/rules/` 下（例如放在 monorepo 頂層的 `tools/agent-rules/`），可以在 `.agents/rules.json` 裡用與 `skills.json` 相同的清單結構明確宣告路徑，搭配 `entries`、`inherits`、`include_only` 與 `exclude` 做篩選與繼承，團隊成員 `git pull` 之後直接生效，不用手寫複製腳本。

---

## 三、兩個硬性上限與預算降級機制

理解這一節，才能真正搞懂為什麼「把所有規範塞進一個大檔案」一定會出問題。官方 `rules` 文件明確定義了兩條硬邊界：

### 1. 單檔上限：24 KB（24,000 bytes）

- **計算口徑**：不是只看目前 `.md` 檔案本身的大小，而是**展開所有 `@[label](path)` 引用之後的最終總位元組數**。
- **超限行為**：超過 `24,000` 位元組後，系統會在**行邊界**做靜默截斷，後面的內容根本不會進入上下文。
- **中文注意**：UTF-8 編碼下一個中文字佔 3 位元組。換算下來，純中文規則檔案寫到 **7,500–8,000 字**就已經逼近 24 KB 紅線；如果你在裡面又用 `@[label](path)` 引用了一份 15 KB 的設計文件，主規則末尾大機率已經被截掉了。

發佈或提交大改動前，隨手用 `wc -c` 掃一眼就能避開截斷：

```bash
wc -l -c ~/.gemini/config/AGENTS.md ./AGENTS.md ./.agents/rules/*.md 2>/dev/null
```

### 2. 總預算上限：20,000 Tokens（`defaultRulesBudget`）

把所有常駐規則（全域規則 + 各層目錄 `AGENTS.md` / `GEMINI.md` + `trigger: always_on` 規則）加在一起，它們共享一個獨立的 **20,000 Token 預算**（`defaultRulesBudget`）。

這裡有三個設計細節非常關鍵：

1. **與 Skills / MCP 預算徹底隔離**：這 20,000 Token 是 Rules 專屬配額，不與 Skills、Workflows、Subagents、MCP 工具的客製化中繼資料搶名額。
2. **超預算不是直接丟棄，而是「降級為路徑指標」**：當常駐規則總量超過 20,000 Token 時，超出部分的規則不會被直接刪掉，而是從「完整內嵌文字」**降級成一條檔案路徑指標**放進提示詞裡。模型知道有這麼一份規則檔案，需要時自行呼叫 `read_file` 去讀。
3. **內建 Plugin 規則豁免計入配額**：隨用戶端一起分發的內建外掛所附帶的規則（例如內建 `swarm` 外掛附帶的協作規則）不計入這 20,000 Token 預算，始終完整內嵌。

{% note info %}
**雖然超預算會降級而不是遺失，但別指望靠降級保底。** 一旦你的高頻規則被擠成指標，模型每輪都要多花一次思考判斷是否需要 `read_file`，不僅多跑一輪工具呼叫，還很容易在趕進度時直接漏看。實戰裡建議把**所有常駐規則加起來的體積控制在 3,000–5,000 Token 以內**（中文約 2,000–3,500 字），其餘全部拆成 `glob`、`model_decision` 或乾脆做成 Skill。
{% endnote %}

---

## 四、本機真實佈局與 `CLAUDE.md` 多工具共存實戰

光講規範容易顯得空泛，直接看我這台機器上目前真正在跑的規則體量與目錄現狀（本機 Linux，`agy v1.5.19`）。

![本機 Rules 目錄佈局與體量檢測實測](/img/antigravity/05-rules-tree-demo.webp)

### 1. 我的全域 `~/.gemini/config/AGENTS.md` 怎麼寫的

實測 `wc -l -c ~/.gemini/config/AGENTS.md` 的結果是 **82 行、3,473 位元組**，只佔 24 KB 單檔上限的 14.5%，折合 Token 不到 1,000，對 20,000 Token 預算幾乎沒有壓力。

去除敏感資訊後的骨架長這樣（只留跨所有專案都成立的行為原則，不夾帶任何單一儲存庫的指令）：

```markdown
# AGENTS.md

## 0. Language & Communication
- 預設使用中文與使用者溝通（程式碼、指令、識別符號、報錯原文保留英文）。

## 1. Think Before Coding
- 動手前明確列出假設；存在多種理解時先問清楚，不要默默替使用者選。

## 2. Simplicity First
- 只做要求範圍內的最小改動，不提前抽象，不為不可能發生的情境堆砌防禦程式碼。

## 3. Surgical Changes
- 只動任務直接相關的程式碼，不順手重構旁邊沒壞的邏輯；自己改動產生的無用匯入必須清理。

## 4. Goal-Driven Execution
- 先定義可驗證的完成標準（先寫重現／測試再修復），多步驟任務先列簡短計畫。

## 5. Evidence-First & No Silent Failures
- 聲稱完成前必須基於剛讀過的檔案或剛跑過的指令下結論；不吞掉 stderr 或非零結束碼。

## 6. Persistent Memory (memory MCP)
- 排查架構或舊問題前先查記憶節點；只沉澱跨工作階段穩定的架構結論與偏好。
```

這種寫法的體感很明顯：總共 80 來行，沒有任何「請寫出優雅程式碼」之類的空話，每一條都能直接對照 diff 檢查有沒有做到。

### 2. 儲存庫裡已有 `CLAUDE.md` 怎麼和 `AGENTS.md` 共存

我這個部落格儲存庫就是一個典型的真實案例：儲存庫根目錄已經有一份 **163 行、4,972 位元組** 的 `CLAUDE.md`（寫著 Hexo + Butterfly 規範、Front Matter 欄位和常用 `yarn` 指令），之前主要是給 Claude Code 用的；現在日常同時用 `agy` 和 Claude Code，或者團隊裡有人混用 Cursor / Codex / Claude Code / Antigravity，規則檔案怎麼擺才不會維護兩套同步到崩潰？

把三種常見共存方案放進一張表裡對比：

| 方案 | 具體做法 | 優點 | 缺點與適用情境 |
| :--- | :--- | :--- | :--- |
| 符號連結共用 | `AGENTS.md` 作為主檔案，`ln -s AGENTS.md CLAUDE.md`（或反向） | 零重複、改一處全工具同步；Antigravity 依 realpath 去重不會重複載入 | Windows 協作者易踩 Git symlink 坑；工具專屬指令（如 Claude 專用指令）會互相干擾 |
| 公共文件 + 薄入口 | 儲存庫共用規範放 `docs/agent-guide.md`，`AGENTS.md` 用 `@[儲存庫規範](docs/agent-guide.md)` 引用，下方補 AGY 專屬規則；`CLAUDE.md` 用 `@docs/agent-guide.md` 引用 | 公共部分單一來源維護，各工具專屬差異互不衝突，跨平台無符號連結問題 | 需注意 `@` 展開後的位元組數仍受 24 KB 單檔上限約束（**最推薦給多人混用儲存庫**） |
| 完全分離 | `CLAUDE.md` 留給 Claude Code，AGY 規則拆到 `.agents/rules/*.md` | 能充分利用 `glob` / `model_decision` 觸發器，依檔案類型精細載入 | 儲存庫基本資訊若兩邊各寫一份，後續改指令時容易出現內容漂移 |

我自己在個人儲存庫與團隊儲存庫的做法稍有區別：
- **純 Linux/macOS 個人專案**：核心儲存庫規則很簡單（100 行以內）時，直接以 `AGENTS.md` 作為單一事實來源，必要時建立符號連結到 `CLAUDE.md` 最省心；
- **多人協作或複雜專案**：把公共的架構約定、建置測試指令收進 `docs/agent-common.md`，根目錄 `AGENTS.md` 與 `CLAUDE.md` 只做 10 行以內的薄入口，同時把前端、後端、SQL 遷移這類細粒度規範全部拆到 `.agents/rules/*.md` 用 `glob` 觸發。

---

## 五、寫 Rules 最容易踩的 5 個坑

用 `agy` 寫過幾個月的規則之後，最常見、也最浪費時間的坑基本集中在這五類：

1. **把多步驟 SOP 塞進 Rule，而不是寫成 Skill**
   發佈流程、效能壓力測試步驟、工單排查手冊這類動輒上百行的「操作步驟」，放進常駐 `AGENTS.md` 就是天天白佔 Token。Rule 只放**隨時都可能踩線的約束與偏好**；依需求執行的多步驟流程直接放 `.agents/skills/<name>/SKILL.md`（下一篇專門講），平時只佔一兩行描述，真正要用時才漸進載入。
2. **檔案不知不覺超過 24 KB，末尾紅線被靜默截掉**
   尤其是用了 `@[label](path)` 引用外部長文件時，主檔案看著只有 30 行，展開後輕鬆突破 24,000 位元組。只要規則超過 300 行，或者明顯感覺模型「總是忘掉寫在最下面的那條規矩」，先拿 `wc -c` 量一下檔案加上引用文件的總位元組數。
3. **寫滿正確但沒用的空話**
   像「編寫高品質、高可維護性、符合最佳實務的程式碼」「確保沒有安全漏洞」這類句子，對模型行為幾乎沒有區分度，純屬佔預算。有效的 Rule 必須是**可驗證的具體約束**——例如「API 輸入參數驗證統一用 `zod`，禁止手寫多層 `if (!req.body.x)`」或「不要修改 `migrations/` 下已經合併進 `main` 的歷史檔案」。
4. **在全域 `~/.gemini/config/AGENTS.md` 裡寫死專案專屬指令**
   把「提交前必須跑 `yarn build`」或「所有測試用 `pytest -n auto`」寫進全域規則，等你切去寫一個 Go 服務或寫文件時，模型就會滿儲存庫找不存在的 `yarn` 或 `pytest`。全域規則只留**與語言、框架、儲存庫無關的通用工作習慣**，具體指令全部下沉到專案根目錄。
5. **把必須 100% 攔死的硬性紅線只寫在 Rule 裡**
   Rule 本質上還是 Prompt 層的**軟性約束**——模型上下文長了、任務複雜了，依然有小機率分神或誤判。像「絕對禁止執行 `rm -rf`」「絕對禁止讀取 `~/.ssh` 或 `.env`」「絕對禁止直接 `git push --force`」這種不能靠模型自覺把關的硬性紅線，不要只靠在 `AGENTS.md` 裡打十個驚嘆號，必須設在 `settings.json` 的 `permissions.deny`、終端機沙盒，或者 `.agents/hooks.json` 的 `PreToolUse` 鉤子裡從執行層直接攔死。

---

## 系列導覽

- 目錄：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[核心工作流指令：`/plan`、`/learn`、`/goal`、`/grill-me` 與 `/boost`](/zh-tw/2026/11/28/antigravity/04-core-workflow-slash-commands/)
- 下一篇：[Skills：`SKILL.md` 漸進載入與自訂流程包](/zh-tw/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/)
