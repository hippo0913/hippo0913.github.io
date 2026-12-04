---
title: Skills：SKILL.md 漸進載入與自訂流程包
date: 2026-11-28 18:30:00
updated: 2026-11-28 18:30:00
tags:
  - Antigravity
  - Gemini
  - Skills 與 Plugins
categories:
  - Antigravity 實戰
series: antigravity
series_index: 6
description: 拆解 Google Antigravity Skills 的漸進式揭露機制、目錄結構與優先順序發現鏈路，結合本機內建 16 個 skill 與個人 skill 目錄實測，手把手封裝可複用的專案級流程包。
cover: /img/antigravity/06-skills-cover.webp
---

上一篇聊 Rules 時提到一條硬邊界：所有常駐規則共享 20,000 Token 預算，單檔超過 24 KB 就會靜默截斷。寫規範時我反覆強調一件事：**別把發版檢查、資料庫遷移、故障排查這類多步驟 SOP 塞進 `AGENTS.md` 裡**。

道理很直白：你平時改個頁面文案，完全用不到那 200 行資料庫回滾流程；但只要它躺在常駐規則裡，每開一個新工作階段都要原封不動灌進上下文。不只白燒預算，還會把真正要緊的編碼約束稀釋掉。

Antigravity 專門把這類「平時用不著、一用就是一套固定動作」的經驗抽成了一個獨立機制——**Skills**。這篇結合官方 `skills` / `json_configs` 手冊與我本機 `agy v1.5.19` 的目錄實測，把 Skills 怎麼省 Token、怎麼被發現、怎麼寫才可靠，以及踩過的坑一次攤開來講。

<!-- more -->

![Skills 三層漸進式揭露與 5 級發現優先順序](/img/antigravity/06-skills-progressive-map.webp)

---

## 一、為什麼 Rules 不夠，非要拆出 Skills

同樣是給 Agent 寫 Markdown 指令，很多人剛接觸 Antigravity 時會在 Rules、Skills 與 Plugins 之間猶豫：到底該建哪一種？

把它們放在同一張表裡看，邊界其實非常清晰：

| 類型 | 典型路徑 | 載入方式 | 適用場景 |
| :--- | :--- | :--- | :--- |
| **Rules** | `AGENTS.md` / `.agents/rules/*.md` | 常駐或依路徑 / 條件觸發，計入 20k Rules 預算 | 隨時可能踩線的約束、程式碼風格、模組邊界 |
| **Skills** | `skills/<name>/SKILL.md` | 三層漸進揭露，平時只露 1~2 行摘要，按需再讀 | 多步驟操作手冊（Runbook）、排障／發版／遷移流程 |
| **Plugins** | `plugins/<name>/plugin.json` | 依外掛包整體啟停分發 | 把關聯的 Skills + Rules + Hooks + MCP 打成整包跨儲存庫複用 |

用一句話區分 Rule 和 Skill：
- **Rule 是「規矩」**：不管你在處理什麼工作，只要進到這個目錄或動到這類檔案就得守著（例如「禁止直接修改歷史 migration」「預設用中文回覆」）；
- **Skill 是「操作手冊」**：平時收在抽屜裡不佔桌面，只有使用者要發版、要審 PR、要做資料庫遷移時，Agent 才把這本手冊翻開，依步驟跑腳本、查參考表、做驗收。

---

## 二、漸進式揭露：幾百行手冊平時只佔一兩行

Skills 最值錢的設計叫**漸進式揭露（Progressive Disclosure）**。它把一次技能呼叫拆成三層按需載入，而不是一股腦全塞進 System Prompt：

1. **第 1 層（常駐摘要）**：工作階段啟動時，Antigravity 只會把每個已掛載 Skill 的 `name`、`description` 與 `SKILL.md` 絕對路徑拼成簡短清單放進提示詞，**完全不讀正文**。哪怕一個 Skill 連帶參考文件有幾百 KB，平時在上下文裡也就佔 1~2 行（大概幾十個 Token）。
2. **第 2 層（按需展開）**：當你在輸入框明確輸入 `/<skill-name>`，或者模型比對完你的需求後覺得某個 `description` 命中了目前任務，才會主動呼叫 `read_file` 讀取對應的 `SKILL.md` 全文。
3. **第 3 層（深層按需）**：大篇幅的協定文件放進 `references/`，複雜指令封裝進 `scripts/`，範本放進 `resources/`，參考程式碼放進 `examples/`。模型只有在執行到 `SKILL.md` 裡具體某一步時，才會依連結去讀對應的子文件或執行腳本——整份手冊裡沒走到的分支，一個位元組都不會進上下文。

拿本機 `agy v1.5.19` 內建的 `agy-customizations` 本身來做個實測（用 `wc -l -c` 量測的真實位元組數）：

- 平時啟動只注入 `name` + `description` + 路徑：**約 280 位元組**；
- 命中後讀取主入口 `SKILL.md`：**109 行 / 5,598 位元組**；
- 它附帶的 6 份細分文件（`hooks.md` 15.5 KB、`json_configs.md` 4.9 KB、`plugins.md` 4.7 KB、`mcp_servers.md` 3.4 KB、`skills.md` 2.6 KB、`rules.md` 1.8 KB）合起來足足 **32,954 位元組**。

如果你只是問「怎麼寫一個 Skill」，模型讀完 5.6 KB 的 `SKILL.md` 後，只會再去拉 2.6 KB 的 `skills.md`，壓根不會碰 15.5 KB 的 `hooks.md`。平時不聊客製化系統時，這 38 KB 內容只消耗 280 位元組中繼資料——省掉超過 99% 的上下文。

整條觸發與按需展開鏈路如下：

{% mermaid %}
flowchart TD
    U["使用者提出任務需求或直接輸入 /skill-name"] --> L1["第 1 層：掃描常駐 Skill 摘要<br/>(僅含 name + description + SKILL.md 路徑)"]
    L1 --> M{"是否明確點名或 description 命中？"}
    M -- "未命中" --> N["略過所有 Skill 正文，正常處理請求"]
    M -- "命中" --> L2["第 2 層：呼叫 read_file 讀取 SKILL.md 全文"]
    L2 --> S{"步驟是否需要外部資料或腳本？"}
    S -- "需要查閱細節" --> R["第 3 層：按需讀取 references/ 或 examples/"]
    S -- "需要執行檢查" --> SC["第 3 層：執行 scripts/ 封裝腳本"]
    S -- "純步驟指引" --> V
    R --> V["依 SKILL.md 驗收條款檢查結果"]
    SC --> V
    V --> O["輸出帶證據的結論或修復建議"]
{% endmermaid %}

---

## 三、標準目錄結構與 `SKILL.md` Frontmatter 規範

一個合規的 Skill 必須以獨立目錄的形式放在 `skills/` 下：

```text
skills/<skill_name>/
├── SKILL.md          # 必填：主指令與 YAML frontmatter
├── scripts/          # 選填：可執行輔助腳本（Shell / Python 等）
├── references/       # 選填：大塊參考手冊、錯誤碼表、Checklist
├── examples/         # 選填：範例設定或參考實作
└── resources/        # 選填：範本檔案、靜態素材
```

`SKILL.md` 頂部必須帶 YAML frontmatter，核心欄位非常克制：

```markdown
---
name: release-preflight
description: >-
  Run pre-release checks before cutting a production tag or deploying a service.
  Use when the user asks to prepare a release, verify changelog/version bumps,
  or run pre-deploy verification. Do not use for routine local commits or draft PRs.
metadata:
  icon: verified
---

# Release Preflight Runbook

1. 執行環境與工作區驗證腳本：[verify.sh](./scripts/verify.sh)
2. 遇到環境變數或資料庫變更項目時，再按需查閱 [checklist.md](./references/checklist.md)
```

三個容易寫錯的細節單獨挑出來說：

1. **`name`（必填）**：全域唯一識別碼，統一用小寫字母加短橫線（kebab-case），建議和資料夾名稱保持一致，輸入斜線指令或排查衝突時一眼就能對上。
2. **`description`（必填，最關鍵欄位）**：模型決定要不要翻開這本手冊，**全靠這一段話**。官方建議用**第三人稱**，把三件事寫透：**做什麼 + 什麼時候觸發 + 什麼時候不要用**。別寫成「一個很好用的發布工具」，要寫成具體的觸發條件與邊界。
3. **`metadata`（選填）與相對路徑連結**：部分面向 UI 顯示的 Skill 會附帶 `metadata` 區塊，例如本機內建的 `mcp-app-development/SKILL.md` 就宣告了 `metadata.icon: handyman`。在正文中引用自帶腳本或參考文件時，直接用標準相對路徑 Markdown 連結（如 `[prepare.sh](./scripts/prepare.sh)`），模型讀到 `SKILL.md` 的絕對路徑後就能準確推算出腳本位置。

---

## 四、發現路徑、5 級優先順序與本機目錄實測

Antigravity 發現 Skills 的邏輯和 Rules 一脈相承，但多了一條針對內建 Skill 的「明確掛載」約束。衝突時（例如專案和全域都有一個叫 `code-review` 的 Skill），**高優先順序直接覆蓋低優先順序**。

依官方 `agy-customizations` 文件，從高到低的 5 級優先順序如下：

| 優先順序 | 來源層級 | 發現路徑 / 組態方式 | 說明 |
| :--- | :--- | :--- | :--- |
| **P1** | 工作區向上走訪 | `CWD → ... → .git` 沿途 `.agents/skills/*/SKILL.md` | 越靠近 CWD 越優先；相容 `.agent/`、`_agents/`、`_agent/` |
| **P2** | 工作區宣告式組態 | `.agents/skills.json` | 明確掛載非預設目錄，支援 `entries` + `inherits` + 過濾 |
| **P3** | 全域目錄發現 | `~/.gemini/config/skills/`（及相容 `~/.agents/skills/`） | 本機所有工作區通用，同時載入已啟用外掛內的 `skills/` |
| **P4** | 內建 Skills | `~/.gemini/antigravity-cli/builtin/skills/` | 隨用戶端分發，**依 Agent 組態明確掛載，而非盲目掃描** |
| **P5** | 全域宣告式組態 | `~/.gemini/config/skills.json` | 掛接本機自訂的共享目錄，優先順序最低 |

{% note info %}
**關於 P4 內建 Skills 的實測印證**：我在本機 `agy v1.5.19` 上 `ls ~/.gemini/antigravity-cli/builtin/skills/` 一共看到 **16 個**內建 Skill（`agy-customizations`、`antigravity_guide`、`automation`、`conversations`、`generative_ui`、`mcp-app-development`、`migrate-agent-settings`、`migrate-workflows`、`native_swarm`、`permissioned-github`、`plugin`、`run-workflow`、`swarm_monitor`、`swarm_narrator`、`swarm_pane`、`ui-plugin-navigation`）。但在一般終端機工作階段裡，系統提示詞並不會把 16 個全塞進去，而是只掛載目前 Agent 組態需要的子集（例如 `agy-customizations`、`antigravity-guide`、`conversations`、`run-workflow` 等）。這就是文件裡強調的「依名稱掛載而非目錄盲掃」。
{% endnote %}

下面是我這台 Linux 開發機上目前實際生效的 Skills 目錄布局實測：

![本機內建與自訂 Skills 目錄及 SKILL.md 結構實測](/img/antigravity/06-skills-layout-demo.webp)

可以看到四類真實來源各自歸位、互不干擾：
- **本機內建（16 個）**：位於 `~/.gemini/antigravity-cli/builtin/skills/`，涵蓋客製化說明、工作流編排、MCP App 開發、多 Agent Swarm 協作等；
- **個人全域自訂**：位於 `~/.gemini/config/skills/browser-tab-group/`，只有 34 行 `SKILL.md`（2,642 位元組），把查詢工作階段標題並拼接瀏覽器擴充功能重新導向 URL 的邏輯封裝進了 `scripts/session-tab-url.py`——典型的「薄說明 + 重腳本」；
- **跨工具相容目錄**：位於 `~/.agents/skills/` 下的 `code-review`（29 行）、`debug-root-cause`（30 行）、`git-commit`（25 行），全部控制在 1.2~1.7 KB 以內，平時幾乎零負擔；
- **外掛附帶 Skills**：安裝啟用了本機 `abc` 外掛後，`~/.gemini/config/plugins/abc/skills/` 下的 `accept`、`config`、`connect`、`copy` 四個技能自動併入可用清單，不需要手動複製。

---

## 五、手把手封裝一個專案 Skill（含 monorepo 共享與 `/learn` 沉澱）

光看規範不夠落地，下面直接寫一個能直接抄進業務儲存庫的 **`db-migration-check`** Skill，專門用來在提交或上線資料庫變更前做自動化核查。

### 1. 目錄拆法

```text
.agents/skills/db-migration-check/
├── SKILL.md
├── scripts/
│   └── verify.sh
└── references/
    └── checklist.md
```

### 2. 主檔案 `SKILL.md`（精簡入口 + 明確驗收）

```markdown
---
name: db-migration-check
description: >-
  Review and verify SQL database migration files before merging or deploying.
  Use when the user creates, edits, or audits files under migrations/, asks to
  check schema changes, or prepares a release involving DB changes. Do not use
  for read-only SQL queries or ORM model refactors with no migration diff.
---

# Database Migration Check

## Steps

1. Run the static checker against changed migration files:
   [verify.sh](./scripts/verify.sh)
   - If the script exits non-zero, stop and inspect every reported file and line.
2. Check rollback safety and lock impact:
   - For high-risk operations (`ALTER TABLE` on core tables, index builds, column drops),
     read [checklist.md](./references/checklist.md) before approving.
3. Verify locally:
   - Run the project's migration dry-run / up-and-down test against a local test DB,
     confirming zero errors and clean `git status`.

## Done Criteria

- Report exact command output from `verify.sh` and the local dry-run.
- Classify findings as Blocker / Warning with `file:line` references.
- Never claim safe if `verify.sh` or dry-run was skipped.
```

### 3. 封裝腳本 `scripts/verify.sh`（不寫死目前工作目錄）

```bash
#!/usr/bin/env bash
set -euo pipefail

# 以儲存庫根目錄定位，避免在不同子目錄呼叫時路徑失效
REPO_ROOT="$(git rev-parse --show-toplevel)"
MIG_DIR="${REPO_ROOT}/migrations"

if [ ! -d "$MIG_DIR" ]; then
  echo "ERROR: migrations/ directory not found at ${MIG_DIR}" >&2
  exit 2
fi

CHANGED="$(git -C "$REPO_ROOT" diff --name-only -- migrations/ || true)"
if [ -z "$CHANGED" ]; then
  echo "OK: no modified migration files in working tree."
  exit 0
fi

FAIL=0
while IFS= read -r relpath; do
  [ -f "${REPO_ROOT}/${relpath}" ] || continue
  if grep -Ein 'DROP[[:space:]]+(TABLE|COLUMN)|TRUNCATE[[:space:]]+TABLE' "${REPO_ROOT}/${relpath}"; then
    echo "BLOCKER: destructive DDL detected in ${relpath}" >&2
    FAIL=1
  fi
done <<< "$CHANGED"

exit "$FAIL"
```

### 4. 大塊細則下沉 `references/checklist.md`

把鎖表分級表、大表加欄位雙寫步驟、各資料庫版本的線上 DDL 相容說明全部放進 `references/checklist.md`。一般加個新表或小改動時，模型跑完 `verify.sh` 就結束了，根本不用讀這份幾百行的參考表；只有碰到高風險 DDL，才依步驟 2 把它拉進上下文。

回頭對照官方手冊給的四條最佳實踐，這個例子每一條都踩在點上：
- **漸進揭露**：主檔案不到 35 行，大文件藏在 `references/`；
- **腳本封裝複雜指令**：用 `scripts/verify.sh` 固化檢查邏輯，模型不用現場手寫一堆容易漏掉跳脫字元的正規表達式管線；
- **明確驗收步驟**：寫死結束代碼判斷、本機 dry-run 與「未執行不得聲稱安全」的回報口徑；
- **不寫廢話常識**：不教模型什麼是 SQL、怎麼用 `git diff`，只寫你們團隊自己的檢查門禁。

### 5. 用 `.agents/skills.json` 做團隊 Monorepo 共享

在大型 monorepo 裡，各業務線往往把通用技能集中在頂層的 `tools/agents/skills/`，而不是每個子服務各抄一份。這時在儲存庫 `.agents/skills.json` 裡宣告即可：

```json
{
  "inherits": [
    {
      "path": "../platform-standards/skills.json",
      "include_only": ["db-migration-check", "release-preflight"],
      "exclude": ["legacy-deploy"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/skills",
      "exclude": ["experimental-.*"]
    }
  ]
}
```

幾個實測要注意的路徑規則（來自 `docs/json_configs.md`）：
- `entries` 裡的目錄預設**只掃描一層**（`<entry>/<skill_name>/SKILL.md`），不會無限遞迴；
- `path` 支援絕對路徑（`/` 開頭）、家目錄路徑（`~/` 開頭）與相對路徑（先相對宣告它的 dot-dir 所在目錄解析，找不到再回退到儲存庫根目錄）；
- 子目錄啟動工作階段時，從 CWD 到儲存庫根目錄沿途每一個 `.agents/skills.json` 都會生效，團隊成員 `git pull` 完直接可用。

### 6. 不想從零手寫？用 `/learn` 反向沉澱

寫 Skill 最有效率的做法，往往不是憑空閉門造車，而是**先把一次複雜任務跑通，再用 `/learn` 反向抽成 Skill**。

例如你今天花半小時帶 Agent 跑通了「建置 Docker 映像檔 → 推送測試儲存庫 → 查 K8s Pod 日誌 → 驗證健康檢查端點」的整套鏈路，中間踩了兩個環境變數坑、改了一次啟動參數。問題解決後，別急著關工作階段，直接輸入 `/learn` 讓它把剛才驗證通過的有效步驟與踩坑邊界整理成 `.agents/skills/<name>/SKILL.md`（需要時順手把指令抽進 `scripts/`）。你只需要把產生的 `description` 與驗收標準微調一下，下次團隊裡誰再遇到同樣的發布排查，一句話就能複用整套流程。

---

## 六、寫 Skill 最容易踩的 5 個坑

1. **`description` 寫得太寬或太糊**
   寫成「幫助開發者寫好程式碼並修復 bug」，結果每輪一般對話都誤觸發，白讀正文；反過來寫得太學術、不含使用者真實會說的高頻詞（如 PR、diff、migration、發版），模型又死活比對不上。**解法**：用第三人稱明確列出 2~3 個具體觸發句式，再補一句 `Do not use for ...` 劃清負邊界。
2. **把所有文件全塞進一份大 `SKILL.md`**
   寫著寫著把錯誤碼字典、歷史案例、API 欄位表全貼進主檔案，動輒 600 行，徹底毀掉漸進揭露。**解法**：`SKILL.md` 只當「目錄 + 步驟骨架」（建議壓在 100 行以內），超過半個螢幕的參考資料一律拆進 `references/` 按需連結。
3. **腳本裡寫死相對目前工作目錄的路徑**
   在儲存庫根目錄測得好好的 `./migrations` 或 `./scripts/helper.py`，一旦使用者在 `services/order/` 子目錄下啟動 `agy`，腳本直接報 `No such file or directory`。**解法**：腳本內部用 `SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"` 定位自帶資源，用 `git rev-parse --show-toplevel` 定位儲存庫根目錄。
4. **只寫「怎麼做」，不寫「怎麼驗」與「失敗怎麼辦」**
   只有 1-2-3 執行步驟、沒有驗證訊號時，模型遇到中途報錯很容易自己腦補「看起來沒問題」直接收工。**解法**：每個關鍵步驟後必須附帶可機讀的校驗動作（非零結束代碼即停、檢查指定日誌關鍵字、執行 dry-run）與明確的回滾／中斷條件。
5. **需要連帶 MCP、Hooks 一起跨儲存庫分發時，還靠零散複製 Skill 目錄**
   當一個流程既要靠 Skill 教步驟、又要配專屬 MCP Server 呼叫外部介面、還得掛一個 `PreToolUse` Hook 防誤操作時，單靠 `.agents/skills/` 很難讓全組一鍵對齊。遇到這種組合需求，就該把它升格成一個完整的 **Plugin** 打包分發——這部分我們留到本系列第 9 篇專門拆解。

{% note warning %}
**權限邊界提醒**：和 Rules 一樣，Skill 也是 Prompt 層指引，不是權限防火牆。腳本裡如果有刪除資源、推送正式環境分支、改正式環境資料庫等高危動作，不要只在 `SKILL.md` 裡寫「請先詢問使用者」，下一篇的 `hooks.json` 才能在工具執行前做強制攔截。
{% endnote %}

---

## 系列導覽

- 目錄：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[Rules：`AGENTS.md` / `GEMINI.md` 分層發現與上下文預算](/zh-tw/2026/11/28/antigravity/05-rules-agents-md-and-budget/)
- 下一篇：[Hooks：用 `hooks.json` 做生命週期攔截與參數改寫](/zh-tw/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)
