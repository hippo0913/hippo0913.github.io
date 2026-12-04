---
title: Plugins 與團隊共享：plugin.json、Marketplace 與組態繼承
date: 2026-11-28 19:00:00
updated: 2026-11-28 19:00:00
tags:
  - Antigravity
  - Gemini
  - Skills 與 Plugins
categories:
  - Antigravity 實戰
series: antigravity
series_index: 9
description: 拆解 Google Antigravity Plugin 打包規範（plugin.json 欄位與限制）、agy plugin CLI 驗證與跨生態匯入、skills.json/plugins.json 繼承過濾機制，以及團隊儲存庫共享的最佳落地形態。
cover: /img/antigravity/09-plugins-sharing-cover.webp
---

前面四篇我們分別拆解了 Rules、Skills、Hooks 和 MCP。自己一個人用時，把規則放進 `AGENTS.md`、流程寫進 `skills/`、外部工具設進 `mcp_config.json`，各自管各自的，相當順手。

但只要你開始維護一套稍微複雜的能力——或者想把這套組態發給團隊其他人——零散放置的痛點很快就會浮現：

- 一個業務能力同時依賴 **MCP Server + 驅動它的 Skill + 避坑 Rule + 安全攔截 Hook + 專屬 Subagent**，散落在四五個目錄裡；
- 哪天不想用了，想暫時關掉，得分別去改 `mcp_config.json`、移走 Skill、註解掉 Rule、刪掉 Hook；
- 新人進團隊想重複使用，你得發一份「請依序複製到以下 5 個路徑」的安裝文件，過兩週升級還得再重來一遍。

Antigravity 給出的解法是 **Plugin**：把相關聯的元件打包成一個帶命名空間的獨立套件，安裝、啟用、停用、解除安裝全部收斂成**單一開關**。而當團隊只需要在 monorepo 裡共享現成的目錄、不想每人重新安裝時，還可以搭配 `.agents/skills.json` 和 `.agents/plugins.json` 做繼承與過濾。

<!-- more -->

![Antigravity Plugin 目錄打包規範與團隊繼承共享流程](/img/antigravity/09-plugins-ecosystem-map.webp)

---

## 一、什麼時候該打包成 Plugin，拆包邊界怎麼劃分

不是所有客製化都需要打包成 Plugin。如果只是一條儲存庫程式碼規範，直接放 `.agents/rules/`；如果只是一個獨立的提交或審查流程，放一個 `.agents/skills/<name>/SKILL.md` 就夠了。

當下面兩個條件至少符合一個時，就值得升級為 Plugin：

1. **多元件聯動**：一個外部服務或複雜流程同時需要 MCP、Skill、Rule、Hook、Subagent 中的兩項以上，它們的生命週期必須綁定在一起；
2. **跨儲存庫或跨成員分發**：你希望團隊成員透過一條 `agy plugin install` 或 Marketplace 卡片一鍵裝好，升級時不用手動對齊零碎檔案。

### 官方建議的三種內聚邊界

打包最忌諱做成「全公司萬能大雜燴」——把 Jira、資料庫、前端規範和程式碼審查全塞進一個 `team-all-in-one` 外掛裡。一旦某人只想關掉 Jira 的 MCP，卻不得不把整套外掛一起停用，開關就失去了意義。

官方建議依以下三種邊界之一來拆分外掛，**一個外掛只服務一個清晰目標**：

| 拆包維度 | 典型例子 | 通常打包哪些元件 |
| :--- | :--- | :--- |
| 外部服務 / 資料來源 | GitHub、Jira、Strava、內部告警平台 | 對應 MCP Server + 驅動它的 Skill + 介面踩坑 Rule |
| 特定檔案 / 產物類型 | Protobuf 編輯、試算表處理、日誌排查 | 解析/驗證腳本 + Skill + 檔案格式 Rule + 攔截 Hook |
| 高頻角色 / 固定流程 | 資料分析、發佈值班、文件審查 | 跨多個資料來源的編排 Skill + 專屬 Subagent + 檢查 Rule |

{% note warning %}
如果你要把原本寫在 `~/.gemini/config/mcp_config.json` 裡的 MCP Server 遷移進某個外掛的 `mcp_config.json`，提前留意一點：**它的生命週期和控制權會完全綁定到該外掛上**。之後你在個人 `mcp_config.json` 裡不再單獨管理它；只要停用外掛，這個 MCP Server 的所有工具就會同步下線。
{% endnote %}

---

## 二、標準目錄結構與 `plugin.json` 清單規範

外掛可以放在工作區 `.agents/plugins/<plugin_name>/`，也可以裝在全域 `~/.gemini/config/plugins/<plugin_name>/`。目錄下只建立實際用到的子目錄即可，不必留空資料夾：

```text
plugins/<plugin_name>/
├── plugin.json               # 必填：外掛清單（JSONC 格式，支援註解與尾逗號）
├── README.md                 # 選填：給人看的說明文件，Agent 不會讀取
├── mcp_config.json           # 選填：隨外掛啟停的 MCP Server 設定
├── hooks.json                # 選填：必須在外掛根目錄！原生外掛不讀 hooks/hooks.json
├── assets/
│   └── logo.svg              # 選填：外掛圖示，相對路徑引用
├── rules/
│   └── AGENTS.md             # 選填：純 Markdown 無 frontmatter，外掛啟用即常駐
├── skills/
│   └── <skill_name>/
│       └── SKILL.md          # 選填：外掛暴露的技能
└── agents/
    └── <agent_name>.md       # 選填：外掛內建的 Subagent 定義
```

有三個目錄約定很容易被忽略：

1. **`README.md` 不會進上下文**：它是寫給人類讀的使用文件或儲存庫首頁，Agent 永遠不會把它當規則載入；
2. **`rules/AGENTS.md` 不寫 frontmatter**：外掛裡附帶的規則在外掛開啟期間始終生效，官方建議合併成一個純 Markdown 的 `rules/AGENTS.md`（或 `GEMINI.md`），而不是拆一堆零散規則檔案；
3. **`hooks.json` 必須放外掛根目錄**：執行期載入器只認 `<plugin_dir>/hooks.json`。只有用 `agy plugin import`（或 `install`）匯入純 Gemini CLI / Claude Code 擴充功能時，CLI 才會把 `hooks/hooks.json` 自動 stage 到根目錄；**原生外掛（含 `plugin.json` 的目錄）絕不會做這步搬運**。

### `plugin.json` 合法頂層欄位詳解

`plugin.json` 依 **JSONC** 解析，支援 `//`、`/* */` 註解和尾隨逗號。下面是一份欄位較全的標準範例：

```jsonc
{
  "name": "release-guard",
  "displayName": "Release Guard",
  "description": "發布前變更檢查、工單狀態檢核與回滾腳本產生，適合後端與 SRE 團隊。",
  "version": "1.2.0",
  "logo": "assets/logo.svg",
  "suggestedPrompts": [
    "檢查目前分支相對於 main 的資料庫變更與破壞性介面改動",
    "核對本次發布清單中所有關聯 Jira 工單的測試通過狀態",
    "為目前發布版本產生一鍵回滾步驟與驗證命令"
  ],
  "author": {
    "name": "Platform Team",
    "url": "https://internal.example.com/platform"
  },
  "homepage": "https://internal.example.com/docs/release-guard",
  "repository": {
    "type": "git",
    "url": "https://github.com/example-org/release-guard"
  },
  "disabled": false
}
```

官方允許的全部 10 個頂層欄位和限制如下：

| 欄位 | 型別 | 核心限制與生效邏輯 |
| :--- | :--- | :--- |
| `name` | `string` | 小寫 kebab-case，省略時回退為目錄名。它是**全域唯一主鍵**：兩個外掛撞 `name` 時，先發現者生效，後者**靜默丟棄**。注意它**不是**安裝目錄識別碼 `dir` |
| `displayName` | `string` | 介面標題、卡片和斜線選單裡展示的人類可讀名稱 |
| `description` | `string` | 1~2 句話說明用途與受眾，**Marketplace 搜尋直接比對該欄位** |
| `version` | `string` | 語意化版本號（如 `"1.0.0"`）。本機可省略，但**缺該欄位會被 Marketplace 拒絕上架** |
| `logo` | `string` | 相對外掛根目錄的路徑，僅限 `.png`/`.svg`/`.jpg`/`.jpeg`/`.webp`。寫 URL 或絕對路徑會**靜默忽略**。建議 ≥128×128、透明底高對比正方形圖片，圖內預留約 10% 留白邊距（卡片框不額外加 padding，非正方形會置中裁切） |
| `suggestedPrompts` | `string[]` | 卡片和詳細頁的起始提示詞，**最多生效 3 條**（建議正好寫 3 條配合版面）；空字串自動跳過，第 4 條起靜默忽略 |
| `author` | `string` / `object` | 作者或團隊名稱字串，或 `{"name": "...", "url": "https://..."}` |
| `homepage` | `string` | 外部文件或首頁，須為 `https://` URL |
| `repository` | `string` / `object` | 原始碼儲存庫 `https://` URL，或 `{"type": "git", "url": "https://..."}` |
| `disabled` | `boolean` | 設為 `true` 時外掛「預設關閉出貨」。但使用者本機 `config.json` 裡的選擇**永遠優先於它**，重新安裝或升級外掛不會蓋掉使用者開關狀態 |

{% note danger %}
**嚴禁自造頂層欄位**：上面 10 個以外的任何頂層欄位（例如你隨手寫了個 `"tags"` 或把 `"suggestedPrompts"` 拼成了 `"prompts"`）都會被載入器**靜默丟棄**——既不生效，執行期也不報錯。發佈前一定要用 `agy plugin validate --strict` 把拼字錯誤和缺漏項目全部掃出來。
{% endnote %}

---

## 三、`agy plugin` 全套命令列與本機實測

`agy` 內建了一整套外掛管理子指令（以下基於本機 `agy v1.5.19` 實測）：

| 子指令 | 用法範例 | 作用說明 |
| :--- | :--- | :--- |
| `list` | `agy plugin list [--json]` | 查看已安裝外掛、啟用狀態、版本號與包含元件統計 |
| `install` | `agy plugin install <target>` | 支援本機目錄、`.zip`、GitHub 儲存庫/子目錄 URL，以及 `plugin[@marketplace]` |
| `uninstall` | `agy plugin uninstall <name>` | 解除安裝使用者或 Marketplace 外掛（內建外掛不可解除安裝） |
| `enable` / `disable` | `agy plugin disable abc` | 熱切換外掛啟停狀態，由系統原子寫入 `config.json` |
| `import` | `agy plugin import [source]` | 從 Gemini CLI（`gemini-extension.json`）或 Claude Code（`.claude-plugin/plugin.json`）匯入，自動 stage `hooks/hooks.json` |
| `validate` | `agy plugin validate [target] [--strict] [--json]` | 依載入器真實邏輯做靜態檢查，支援目錄、`.zip`、GitHub URL 或整個 `marketplace.json` |
| `link` | `agy plugin link <mp> <target>` | 產生指向指定 Marketplace 的外掛連結 |

### 本機真實執行輸出

我本機全域目錄 `~/.gemini/config/plugins/` 下裝了一個名為 `abc` 的外掛。分別執行 `list`、`validate` 和 `validate --strict`，輸出如下：

```text
$ agy plugin list
Installed plugins:
- abc (enabled, 1.0.4)
    Components: 4 skills

$ agy plugin validate ~/.gemini/config/plugins/abc
Validating abc (/home/user/.gemini/config/plugins/abc/plugin.json)

  ⚠ plugin.json: no version: the plugin marketplace in Antigravity doesn't list a plugin without one. Add a "version", such as "1.0.0"
  · plugin.json: no logo: the plugin shows a generic icon. Add "logo": "assets/logo.svg" (a .png, .svg, .jpg, .jpeg or .webp file inside the plugin)

  skills 4 · agents 0 · rules 0 · hooks 0 · mcpServers 0 · sidecars 0

✔ Validation passed with 1 warning

$ agy plugin validate ~/.gemini/config/plugins/abc --strict
Validating abc (/home/user/.gemini/config/plugins/abc/plugin.json)

  ⚠ plugin.json: no version: the plugin marketplace in Antigravity doesn't list a plugin without one. Add a "version", such as "1.0.0"
  · plugin.json: no logo: the plugin shows a generic icon. Add "logo": "assets/logo.svg" (a .png, .svg, .jpg, .jpeg or .webp file inside the plugin)

  skills 4 · agents 0 · rules 0 · hooks 0 · mcpServers 0 · sidecars 0

Error: validation failed in strict mode: 1 warning
```

![本機 agy plugin list 與 validate 靜態檢查實測輸出](/img/antigravity/09-plugin-validate-demo.webp)

這裡藏著一個很真實的細節：為什麼 `agy plugin list` 裡明明顯示了 `1.0.4`，`validate` 卻報 `plugin.json: no version`？

我去翻了 `~/.gemini/config/plugins/abc/` 目錄，發現裡面同時存在兩個清單檔案：`gemini-extension.json` 裡寫了 `"version": "1.0.4"`，而原生 `plugin.json` 裡只有一行 `{"name": "abc"}`。`list` 相容讀到了版本號，但 `validate` 嚴格依 Antigravity 原生外掛載入與上架規範檢查 `plugin.json`，一眼就抓出了缺 `version` 的隱患。

`validate` 的輸出分三個層級：

- **Error**：載入器會直接跳過該檔案或整個外掛，程序回傳非零結束代碼；
- **Warning（`⚠`）**：欄位被忽略、回退預設值，或 Marketplace 無法建置/上架；加上 `--strict` 後同樣回傳非零，適合直接放進 CI / pre-push 檢查關卡；
- **Note（`·`）**：例如缺 `logo` 會回退通用圖示，僅作提示。

另外 `validate` 還支援直接傳遠端 `.zip`、GitHub 子目錄 URL（`https://github.com/<owner>/<repo>/tree/<branch>/<path>`）甚至 `marketplace.json` 一次性批次驗證目錄裡的全部外掛；拉取到暫存目錄只做靜態讀取，**不會安裝也不會執行任何程式碼**。

### 狀態儲存與介面操作：為什麼別手改 `config.json`

外掛的啟停狀態記錄在 `~/.gemini/config/config.json` 的 `plugins` 對應表裡，key 用的是**外掛安裝目錄名（`dir`）**，而不是 `plugin.json` 裡的 `name`：

```json
{
  "plugins": {
    "abc": { "enabled": false }
  }
}
```

日常開關外掛，**千萬不要直接拿編輯器手改 `~/.gemini/config/config.json` 檔案**，原因有兩條：

1. 該檔案以 `0600` 權限原子寫入，裡面同時存放 `userSettings` 和你的工具權限授權，手改容易和正在執行的 Language Server 發生並行寫入衝突，把其他狀態覆蓋掉；
2. 繞過用戶端直接改檔案會錯過熱重載。正確做法是用 `agy plugin enable/disable <name>`，或者在介面裡點開 `customization://<dir>` 詳細頁直接切換開關（立刻生效，無須重啟）。

還要注意兩個邊界：

- **內建外掛不能解除安裝**：位於用戶端 `/builtin/plugins/` 目錄下的內建外掛隨版本分發，無法 `uninstall`，不想用時只能在面板或 CLI 裡停用；
- **UI 連結只認 `customization://<dir>` 協定**：不要寫成 `plugin://` 或 `plugins://`（用戶端不識別，會渲染成無法點擊的純文字），而且 `<dir>` 必須是安裝目錄名——舊版本從 Marketplace 安裝的外掛目錄名甚至可能是一串數字 catalog ID（如 `-1870732469773246571`），用 `name` 去拼必然點不開。

---

## 四、團隊儲存庫共享：`skills.json` 與 `plugins.json` 繼承過濾

不是所有團隊共享都必須走「打包發佈 → 全員 `agy plugin install`」。如果你的團隊本來就在一個大 monorepo 裡協作，或者公司內網有統一的唯讀共享目錄，把技能和外掛直接放進 Git 儲存庫並用組態檔宣告，新人 `git clone` 就能零步驟自動生效。

Antigravity 為這類場景提供了兩份同構的 JSON 組態檔，放在專案的 `.agents/` 目錄（或全域 `~/.gemini/config/`）下：

- `.agents/skills.json`：顯式掛載和繼承外部目錄裡的 Skills；
- `.agents/plugins.json`：顯式掛載和繼承外部目錄裡的 Plugins。

### 向上走訪與路徑解析規則

和 `AGENTS.md` 一樣，在儲存庫裡啟動工作階段時，系統會從**目前工作目錄（CWD）一路向上走訪到 Git 根目錄**，沿途每一級 `.agents/skills.json` 和 `.agents/plugins.json` 都會生效。所以只要把清單提交在儲存庫根目錄的 `.agents/` 下，不管成員在哪個子服務目錄啟動 `agy`，共享組態都會自動命中。

清單裡每條 `path` 依以下三條規則解析：

| `path` 寫法 | 解析基準 | 範例 |
| :--- | :--- | :--- |
| `/` 開頭 | 本機檔案系統絕對路徑 | `"/opt/company-agents/base-plugins.json"` |
| `~/` 開頭 | 目前使用者家目錄 | `"~/team-shared/skills"` |
| 相對路徑 | 優先相對所在 `.agents/` 的父目錄，不存在時回退至儲存庫根目錄 | `"tools/agents/plugins"` |

### Schema：`inherits` 繼承 + `entries` 一級掃描

`skills.json` 和 `plugins.json` 共用完全相同的 Schema，只有兩個頂層陣列：

- `inherits`：繼承其他 `skills.json` / `plugins.json` 檔案，依宣告順序合併；
- `entries`：直接宣告要掃描的目錄，**每個目錄嚴格只掃描一級子目錄**（不會遞迴深掃）。

兩個陣列裡的每個物件都支援相同的 3 個欄位：`path`（必填）、`include_only`（選填，白名單模式陣列）和 `exclude`（選填，依目錄名比對的正規表示式排除陣列）。

### 一個多人團隊 VCS 共享範式

假設你們公司有一個公共儲存庫維護基礎技能和外掛，目前業務 monorepo 在 `tools/agents/` 下放了專案專屬客製化，同時把還沒驗證完的目錄命名成 `experimental-*`。在儲存庫根目錄提交兩份檔案即可：

`.agents/plugins.json`：

```json
{
  "inherits": [
    {
      "path": "~/company-ai-kit/plugins.json",
      "exclude": ["legacy-deploy"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/plugins",
      "exclude": ["experimental-.*"]
    }
  ]
}
```

`.agents/skills.json`：

```json
{
  "inherits": [
    {
      "path": "~/company-ai-kit/skills.json",
      "include_only": ["code-review", "sql-audit", "incident-triage"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/skills",
      "exclude": ["draft-.*"]
    }
  ]
}
```

把 `tools/agents/` 和 `.agents/*.json` 一併提交進 Git 後，整個團隊的落地路徑可以用下面這張決策樹來選：

{% mermaid %}
flowchart TD
    S["團隊需要共享 Agent 客製化"] --> Q1{"是否已有現成的 Claude Code<br/>或 Gemini CLI 擴充功能？"}
    Q1 -- "是" --> IMP["執行 agy plugin import<br/>自動遷移清單並 stage hooks/hooks.json"]
    Q1 -- "否" --> Q2{"是否綁定了 MCP / Hook /<br/>多元件需要統一開關？"}
    Q2 -- "否：純規則與技能" --> VCS["放進儲存庫 tools/agents/ 與 .agents/rules/<br/>用 .agents/skills.json 繼承與過濾"]
    VCS --> VCS_END["提交進 Git：新人 clone 即自動生效"]
    Q2 -- "是：多元件閉環能力" --> PKG["依單一邊界整理目錄<br/>撰寫 plugin.json（必填 name/version/description）"]
    PKG --> VAL["執行 agy plugin validate --strict<br/>清零全部 Error 與 Warning"]
    VAL --> Q3{"分發範圍？"}
    Q3 -- "單一儲存庫團隊共用" --> MP1["放入儲存庫並用 .agents/plugins.json 掛載"]
    Q3 -- "跨儲存庫 / 公開分發" --> MP2["發佈 Git 儲存庫或 Marketplace<br/>成員用 agy plugin install 一鍵安裝"]
{% endmermaid %}

---

## 五、打包與共享時最容易踩的 5 個坑

1. **把原生外掛的 `hooks.json` 放進了 `hooks/hooks.json`**
   很多人從 Claude Code 外掛遷移過來，習慣建一個 `hooks/` 子目錄。只有執行 `agy plugin import`（或 `install`）匯入純 Claude/Gemini 擴充功能時，CLI 才會幫你把 `hooks/hooks.json` 搬到根目錄；**只要目錄裡存在 `plugin.json`（或透過 `plugins.json` 直接掛載），執行期載入器就只認根目錄的 `hooks.json` 檔案**，寫在子目錄裡的 Hook 會一聲不吭地全部失效。

2. **把 `plugin.json` 的 `name` 和安裝目錄名 `dir` 混為一談，或撞了全域 `name`**
   `name` 佔的是全域唯一命名空間——兩個不同目錄的外掛宣告了相同的 `name`，後載入的那個會**被靜默吞掉**。而 `config.json` 開關記錄和介面連結 `customization://<dir>` 認的都是安裝目錄名 `dir`。如果手建的目錄叫 `team-kit-v2`，但 `plugin.json` 裡寫 `"name": "team-kit"`，拿 `team-kit` 去拼連結或查開關就會對不上。最省心的做法是讓目錄名與 `name` 保持嚴格一致。

3. **把使用者級 MCP 命名規則和外掛級命名空間混為一談，或命名太籠統缺乏辨識度**
   雖然 Antigravity 會自動為外掛內的 MCP Server 加上 `<plugin>_<server>` 前綴（例如 `local-k3s-mcp_db`）來避免與其他外掛衝突，但**使用者級 `~/.gemini/config/mcp_config.json` 仍是扁平的全域命名空間**，直接取 `db`、`api` 容易覆蓋本機已有服務；同時在外掛裡即便自動加了前綴，如果多個環境共用相近外掛名，清晰的語意命名（如 `readonly-db`、`release-jira`）也能顯著降低模型選錯工具的機率。

4. **跳過 `agy plugin validate --strict` 直接發給團隊或提交 Marketplace**
   載入器對 `plugin.json` 的容錯策略非常「安靜」：未知頂層欄位靜默丟棄、非法 `logo` URL 靜默不顯示、超過 3 條的 `suggestedPrompts` 靜默截斷、缺 `version` 導致上架被拒。這些肉眼掃 JSON 極容易漏掉，把 `agy plugin validate . --strict` 寫進儲存庫 CI 是成本最低的保險。

5. **誤解 `skills.json` / `plugins.json` 的掃描深度和 `exclude` 邊界**
   踩坑點有兩個：一是以為 `entries` 會遞迴掃描深層目錄——實際**只掃一級子目錄**，如果把技能依領域又多包了一層 `tools/agents/skills/backend/sql-audit/SKILL.md`，只寫父目錄 `tools/agents/skills` 是掃不到的，必須依分組分別列進 `entries`；二是以為在儲存庫 `skills.json` 頂層寫 `exclude` 就能停用掉同事自己裝在 `~/.gemini/config/` 裡的全域技能——官方文件明確說明，**頂層 `exclude` 只作用於顯式設定的清單路徑，永遠不會過濾使用者自身環境繼承過來的客製化**。

---

## 系列導覽

- 目錄：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[MCP 與 MCP Apps：外部工具整合與 `ui://` 內嵌介面](/zh-tw/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)
- 下一篇：[多 Agent 編排：Subagents、`/swarm` 與 Python Workflows](/zh-tw/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)
