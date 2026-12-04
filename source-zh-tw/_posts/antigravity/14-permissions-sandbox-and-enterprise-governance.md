---
title: 權限引擎、OS 終端機沙盒與企業策略治理
date: 2026-11-28 19:50:00
updated: 2026-11-28 19:50:00
tags:
  - Antigravity
  - Gemini
  - 工程化實戰
categories:
  - Antigravity 實戰
series: antigravity
series_index: 14
description: 拆解 Google Antigravity 的 Deny > Ask > Allow 權限規則樹、四大執行預設、Linux/macOS/Windows 作業系統級終端機沙盒實測避坑，以及 Gemini Enterprise 與 MDM admin_settings.json 企業治理方案。
cover: /img/antigravity/14-permissions-sandbox-cover.webp
---

前面在 [第 05 篇](/zh-tw/2026/11/28/antigravity/05-rules-agents-md-and-budget/) 聊過 `AGENTS.md` 和 `.agents/rules/`，在 [第 07 篇](/zh-tw/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/) 聊過用 `PreToolUse` Hook 掛載腳本做自訂攔截。寫完這兩篇之後，有朋友私訊問我一個很實際的問題：既然 Rules 裡寫了「嚴禁刪除檔案、嚴禁讀取金鑰」，再加上一層 Hook 腳本，是不是就已經夠安全了？

我的實戰結論很直接：不夠，而且千萬別把安全押在 Prompt 上。

Rules 本質上是給模型看的軟性約束，上下文拉長、多步推理跑偏，或者遇到外部網頁裡的提示詞注入時，模型照樣可能忽略它；Hooks 確實是硬性攔截，但它依賴你自己把正規表達式與判斷邏輯寫全，也管不住一條合法的建置指令在背景悄悄讀取家目錄裡的憑證，或者順手往外網發送封包。

真正能在最後關頭防誤刪、防洩密、防越權外連的，是 Google Antigravity 內建的三層硬性隔離：權限引擎、OS 級終端機沙盒、企業策略上限。這篇就把這三層防線的規則樹、我本機 Linux 跑出來的 4 個真實沙盒坑，以及企業 MDM 派送 `admin_settings.json` 的治理方案一次講透。

<!-- more -->

## 一、三層防線怎麼配合

先把各層負責的事情釐清，免得把不該由 Rules 管的事硬塞進 `AGENTS.md`，或是遇到沙盒攔了一下就順手把整套保護關掉：

| 防線層級 | 機制類型 | 管什麼問題 | 繞過難度 |
| :--- | :--- | :--- | :--- |
| Rules 與 Prompt | 軟性約束（上下文提示） | 程式碼風格、目錄約定、協作流程 | 模型跑偏或上下文截斷即失效 |
| PreToolUse Hooks | 確定性腳本攔截 | 業務客製化校驗、髒提交檢查、敏感詞過濾 | 取決於腳本涵蓋範圍，無法限制子程序外連 |
| 權限引擎 + OS 沙盒 + 企業基線 | 執行期 + 核心級硬性隔離 | 資源目標授權、檔案系統/網路隔離、組織級上限 | 權限鐵律與 OS 隔離兜底，本機設定無法突破企業上限 |

日常使用中，這幾層不是互相替代，而是串聯生效。下面這張流程圖是一次工具呼叫從發出到落地執行的完整裁決鏈：

{% mermaid %}
flowchart TD
    A["Agent 發起工具呼叫"] --> B{"企業 admin_settings.json 基線檢查"}
    B -->|"超出企業上限"| X1["直接拒絕（本機不可覆寫）"]
    B -->|"符合企業基線"| C{"PreToolUse Hook 檢查"}
    C -->|"Hook 回傳 deny"| X2["依腳本規則直接阻斷"]
    C -->|"Hook 放行 / force_ask / overwrite 改寫參數"| D{"權限規則引擎（Deny > Ask > Allow）"}
    D -->|"命中任意層級 Deny"| X3["立刻硬性拒絕（高於 Ask/Allow）"]
    D -->|"需人工核准或 Hook 觸發 force_ask"| F{"使用者確認授權?"}
    F -->|"拒絕"| X4["取消本次執行"]
    F -->|"核准 / 命中 Always Allow"| G["進入 OS 終端機沙盒執行"]
    D -->|"命中 Allow 或沙盒內自動放行"| G
    G -->|"沙盒內成功"| OK["回傳執行結果"]
    G -->|"受限於斷網或工作區外路徑"| H["先找純沙盒寫法；確需宿主機資源則拆鏈單獨核准"]
{% endmermaid %}

## 二、統一權限引擎：規則樹與 4 大執行預設

Antigravity 並不是只管終端機指令，它把 Agent 能碰到的所有能力統一映射成 6 類受控資源目標：

- `command(<prefix>)`：終端機指令及其子指令前綴，例如 `command(git status)`、`command(rm -rf)`
- `read_file(<path>)`：檔案讀取路徑
- `write_file(<path>)`：檔案建立、修改或寫入路徑
- `mcp(<server>/<tool>)`：MCP 服務及其具體工具，例如 `mcp(jira-internal/jira_get_issue)`
- `read_url(<domain>)`：唯讀擷取指定網域內容
- `execute_url(<domain>)`：在目標網域執行互動或寫入操作（如瀏覽器自動化操作）

### 判定鐵律：Deny > Ask > Allow

整套權限引擎只有一條必須刻在腦子裡的優先級鐵律：Deny 永遠大於 Ask，Ask 永遠大於 Allow。

只要你在全域設定、專案設定或者企業基線裡的任意一層設定了某條 Deny（或加入 Command Denylist），哪怕另一個地方設了 Allow，甚至你切到了更寬鬆的自動執行檔位，命中 Deny 時系統都會立刻硬性拒絕。

除此之外，系統預設保護 `~/.ssh`、`.env` 這類敏感路徑。在 Antigravity 2.0 桌面端的 Settings 裡，非工作區檔案存取（Non-Workspace File Access）與外網存取（Internet Access Policy）還可以獨立設成 `allow`、`ask` 或 `deny`，也能單獨組態 Command Allowlist / Denylist 和 Browser Allowlist，並且支援在 Project-Level Settings 裡依專案做細粒度覆寫。

### 四大官方執行預設對照

在設定裡選執行策略時，介面和底層組態對應 4 個檔位。我依風險與適用情境整理成對照表：

| 介面預設 | 對應策略值 / CLI 參數 | 預設行為 | 適用情境 |
| :--- | :--- | :--- | :--- |
| Default | `proceed-in-sandbox` | 沙盒內安全操作自動放行；一旦出沙盒（連網、工作區外寫入、高危指令）立即彈窗核准 | 日常本機開發最推薦 |
| Auto | `auto` | 允許在沙盒外自動評估安全、可逆的指令並放行，高風險操作依然攔截 | 信任度較高、需要頻繁跨工具串接除錯的本機儲存庫 |
| Request Review | `request-review` / `strict` | 關閉沙盒自動放行或逐條要求人工確認，每步可稽核 | 高敏生產儲存庫、核心組態或合規稽核專案 |
| Turbo | `always-proceed` / `--dangerously-skip-permissions` | 跳過人工核准直接執行 | 僅限一次性隔離容器或 CI 批次作業，嚴禁宿主機常開 |

{% note warning %}
千萬別把 Turbo 模式或 `--dangerously-skip-permissions` 當成日常提效開關。一旦開啟，模型在宿主機上的誤刪、誤改家目錄檔案或外部提示詞注入觸發的指令都會直接落地。正常開發用 Default（`proceed-in-sandbox`）就已經很順手，沙盒內讀程式碼、跑單元測試、做建置全程免打擾，只在真正越界時才彈一次確認。
{% endnote %}

### 為什麼 Always Allow 有時記不住

用過一陣子 Antigravity 的人，多半都遇過這個困惑：明明上次點過「Always Allow」，怎麼這次換個指令又重新彈窗問我？

原因在於授權泛化的比對機制。當你核准一條指令並選擇 Always Allow 時，系統會依「二進位執行檔名 + 子指令前綴」做泛化記憶。例如你核准了 `git status`，後續的 `git status -sb` 或 `git status source/` 都會自動放行；核准了 `blaze build`，後續同前綴建置指令也不用再點。

但為了防止有人借殼注入，只要命令列裡混進了以下 5 類 shell 語法，前綴比對就會被立刻停用，強制退回到整串精確比對：

1. 指令替換：例如 `$(date +%F)` 或反引號寫法
2. 變數展開：例如 `$HOME`、`${BRANCH}`
3. 包裝器或求值指令：`env`、`sudo`、`timeout`、`xargs`、`eval`
4. 背景符號 `&`（需要非同步執行應交給工具自身的背景任務機制，不要手寫 `&`）
5. 大括號展開 `{a,b}` 以及多餘的引號或跳脫字元

這直接解釋了為什麼我寫專案 `AGENTS.md` 或自訂 Skill 時，總會要求指令保持直白的字面量：直接呼叫目標執行檔、直接寫明路徑和參數，少用 `xargs` 層層包覆和 `$(...)` 巢狀寫法。既安全，也省得每隔兩分鐘點一次核准彈窗。

![Antigravity 權限引擎規則樹、OS 終端機沙盒與企業治理優先級](/img/antigravity/14-permissions-sandbox-map.webp)

## 三、OS 級終端機沙盒：跨平台原理與本機 Linux 實測踩坑

權限引擎決定「准不准跑」，OS 級終端機沙盒決定「跑起來以後程序能碰到什麼」。哪怕一條建置腳本或第三方 npm 套件在執行期間偷偷動手腳，作業系統核心也會把它牢牢按在邊界裡面。

### 三平台底層隔離原語對照

| 作業系統 | 底層隔離原語 | 預設隔離邊界與特徵 |
| :--- | :--- | :--- |
| Linux | 核心 Namespaces（掛載 / 網路 / 程序隔離） | 目前工作區、artifact/scratch 目錄與 `/tmp` 可讀寫，系統二進位檔可讀，預設阻斷對外網路 |
| macOS | `sandbox-exec`（Seatbelt 策略輪廓） | 透過 Seatbelt Profile 嚴格約束檔案系統路徑存取與網路連線 |
| Windows | 程序安全隔離環境與受限權杖 | 透過受限權杖與隔離環境限制子程序檔案系統寫入和越權操作 |

不管在哪套系統上，預設沙盒邊界的思路都是一致的：放行目前工作區、artifact/scratch 目錄、標準系統二進位檔和 `/tmp`；預設阻斷一切對外網路，同時攔截工作區之外的檔案讀寫。

在命令列下，還有兩個很實用的開關可以搭配除錯：

```bash
# 啟動 CLI 時明確強制開啟終端機沙盒
agy --sandbox

# 僅對目前工作階段暫時覆寫設定，不修改也不汙染本機 settings.json
agy --settings ./strict-sandbox-settings.json
```

### 本機 Linux 實測的 4 個高頻沙盒坑

寫這套 Antigravity 系列部落格期間，我全程在 Linux 沙盒裡跑建置、渲染配圖、提交文章，實打實撞上了 4 類最常見的阻斷。把它們的報錯和正確解法攤開看，你會發現一半以上根本不用關沙盒。

#### 坑 1：git 提交報唯讀檔案系統，git push 報無法解析網域

在沙盒內執行 `git add` 或 `git commit` 時，常會遇到：

```text
fatal: Unable to create '.git/index.lock': 唯讀檔案系統
```

執行 `git push` 時則會直接斷網報錯：

```text
ssh: Could not resolve hostname github.com: Temporary failure in name resolution
```

這不是 Git 壞了，而是沙盒依掛載策略鎖住了 `.git` 寫入鎖並切斷了對外網路。正確做法不是把整套工作流移出沙盒，而是把程式碼編輯、校驗、靜態產生全部留在沙盒裡做完，只在最後提交和推送的那一刻單獨放行 Git 指令。

#### 坑 2：yarn build 讀 ~/.yarnrc 報 EACCES，其實根本不用出沙盒

部落格儲存庫裡跑 `yarn build` 時，終端機立刻拋錯：

```text
error An unexpected error occurred: "EACCES: permission denied, open '/home/user/.yarnrc'".
```

因為 `yarn` 啟動時會去翻工作區外的家目錄設定 `~/.yarnrc`。很多人看到這裡第一反應就是給整條指令繞過沙盒，其實完全沒必要——這個指令底層只是呼叫 Hexo 打包，直接跑本機執行檔就行：

```bash
./node_modules/.bin/hexo generate
```

不碰家目錄，不連外網，純沙盒內毫秒級跑通。

#### 坑 3：Puppeteer 渲染 2x PNG 報 crashpad 缺 --database

給文章做暗色配圖時，我用 Puppeteer 呼叫無頭 Chromium 渲染 2x PNG，結果在沙盒裡直接崩潰了：

```text
chrome_crashpad_handler: --database is required
```

原因還是老毛病：Chromium 的 crashpad 和設定預設要往家目錄 `~/.config` 下寫資料，被沙盒攔了。解法同樣不用繞過沙盒，只要把可寫組態目錄指到沙盒放行的 `/tmp`，再指定好快取路徑：

```bash
PUPPETEER_CACHE_DIR=/home/user/.cache/puppeteer \
XDG_CONFIG_HOME=/tmp/pptr-home \
node render.js
```

改完環境變數，整套無頭瀏覽器渲染穩穩留在沙盒裡跑完，宿主機家目錄連一根毛都沒動到。

#### 坑 4：gh CLI 與 agy 子指令讀取宿主機憑證失敗

還有兩類指令確實逃不開宿主機狀態：

- 跑 `gh run list` 或 `gh pr view` 時，沙盒讀不到 `~/.config/gh/hosts.yml`，直接提示要求 `gh auth login`
- 跑 `agy models` 或 `agy agent` 時，CLI 試圖更新 `~/.gemini/antigravity-cli/installation_id`，觸發 `read-only file system`

遇到這種確實需要宿主機憑證或網路存取的指令，一定要守住**拆鏈最小化提權原則**：

```bash
# 錯誤示範：用 && 串成一整條命令鏈繞過沙盒，建置腳本也一併脫離沙盒
yarn build && git add . && git commit -m "post" && git push origin main

# 正確做法：建置與渲染全留在沙盒，只把單一必要命令單獨提權
./node_modules/.bin/hexo generate        # 沙盒內執行
git push origin main                     # 僅此單一命令申請核准放行
gh run list --limit 3                    # 僅此單一命令申請核准放行
```

不要嫌多拆一步麻煩。把「準備 + 建置 + 推送」綁在一條指令裡放行，等於把未知的第三方建置腳本連同 `postinstall` 邏輯一起放出了籠子；拆開之後，95% 的動作都在沙盒裡自動完成，只有最後那一條簡單字面量指令需要你點一下確認。

#### 坑 5：`permissions.deny` 裡給 `read_file(...)` 寫 `/**` 萬用字元導致沙盒整條起不來

如果你同時開了 `enableTerminalSandbox: true`，又習慣性沿用 Claude Code 或 glob 寫法在 `~/.gemini/antigravity-cli/settings.json` 裡屏蔽敏感目錄：

```json
{
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh/**)"
    ]
  }
}
```

沙盒初始化在把 `deny` 路徑轉換成核心掛載/存取策略時不支援萬用字元，會直接拋出 `sandbox configuration error: deny ...: globs not supported.`，導致**所有沙盒指令全部啟動失敗**。正確寫法是直接填精確目錄路徑，去掉尾部的 `/**`：

```json
{
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh)"
    ]
  }
}
```

這條坑在 [第 2 篇日常工作流](/zh-tw/2026/11/28/antigravity/02-agy-cli-daily-workflow/) 和 [工程化實戰 #1](/zh-tw/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/) 裡也重點標註過，新組態沙盒時建議第一時間自我檢查。

![本機 Linux 沙盒阻斷實測案例與最小化提權拆分對照](/img/antigravity/14-sandbox-policy-demo.webp)

## 四、企業級治理：Gemini Enterprise 與 MDM 推送 admin_settings.json

個人開發者管好自己的 Default 預設和沙盒就夠了，但放到幾十人甚至上千人的研發團隊裡，靠口頭約定「大家記得開沙盒、別亂裝外掛」根本防不住失誤。

針對企業合規情境，管理員可以透過 Gemini Enterprise Admin Console 或現成的 MDM 工具（如 Jamf、Intune、Fleet 等），直接往員工電腦推送一份 root-owned 的系統級組態檔 `admin_settings.json`。

### 三平台系統級部署路徑

| 作業系統 | `admin_settings.json` 系統路徑 | 權限要求 |
| :--- | :--- | :--- |
| macOS | `/Library/Application Support/Antigravity/admin_settings.json` | root 所有，一般員工唯讀 |
| Linux | `/etc/antigravity/admin_settings.json` | root 所有，一般員工唯讀 |
| Windows | `%ProgramData%\Antigravity\admin_settings.json` | 管理員權限寫入，一般使用者唯讀 |

### 三級策略優先級鏈

檔案寫入磁碟之後，整個 Antigravity 執行期會嚴格依下面這條優先級鏈合併組態：

1. `admin_settings.json`（root-owned 企業基線，最高優先級）
2. Project-Level Settings（專案級組態覆寫）
3. User Global Settings（使用者全域組態，如桌面端全域設定或 `~/.gemini/antigravity-cli/settings.json`）

這意味著，只要管理員在 `admin_settings.json` 裡定死了紅線，員工哪怕去改自己的本機組態、在圖形介面裡點開關，或者在命令列傳入覆寫參數，都無法突破企業基線的上限。

### 企業可強制鎖定的 5 類核心治理項

依合規稽核最常提出的要求，企業端通常會用這套機制把 5 個缺口收緊：

1. 鎖定權限與執行模式上限：設定允許開啟的最高自動執行檔位，直接封死 Turbo 模式和 `--dangerously-skip-permissions`，避免有人為了省事把生產環境開發機暴露在毫無防護的狀態下。
2. 強制開啟 Terminal Sandbox 並鎖死工作區外讀寫策略：禁止員工關閉沙盒，並將 Non-Workspace File Access 鎖定為 `deny` 或 `ask`，防止 Agent 跨儲存庫掃描檔案或碰觸本機金鑰。
3. 停用 Remote Control 遠端控制通道：對於金融、政府機關與企業或機密研發內網，徹底關掉遠端控制存取，滿足資料不出內網的硬性合規要求。
4. 限定允許使用的模型清單與企業私有 API 閘道：只允許呼叫經過安全評估的指定 Gemini 模型版本，並強制流量走企業統一閘道做稽核與去識別化。
5. 管控 Marketplace 與第三方外掛白名單：收斂外掛和 MCP 安裝來源，禁止私自接入未經安全稽核的外部 Plugin 或第三方 MCP 服務，堵住供應鏈投毒入口。

{% note info %}
如果你所在的團隊還沒導入全套 Gemini Enterprise，也可以先用「儲存庫級規則 + 團隊基線組態 + CI 檢查」做過渡：把高危指令寫進團隊共享 Denylist，把敏感目錄存取鎖死，等終端裝置數量上來後再切換 MDM 統一推送 `admin_settings.json`。
{% endnote %}

## 五、權限與沙盒最容易踩的 5 個坑

最後把日常落地時最容易犯的 5 個錯誤列出來，方便團隊自我檢查：

1. 沙盒一報錯就全域關沙盒或開 `--dangerously-skip-permissions`。實際上像 `yarn` 讀 `~/.yarnrc`、Puppeteer 報 crashpad 缺 `--database` 這類報錯，換個直接呼叫路徑或把 `XDG_CONFIG_HOME` 指到 `/tmp` 就能純沙盒解決，根本不用拆圍牆。
2. 把建置指令和 `git push` 用 `&&` 串成一條長指令整條提權。一旦你點了放行，前面整段建置腳本也跟著拿到了宿主機完整權限，完全失去了沙盒的意義。
3. 忘了 `Deny > Ask > Allow`，往 Allowlist 加了規則卻納悶為什麼指令還是被拒。排查順序應該是反過來的：先查企業 `admin_settings.json`、再查專案級和全域的 Deny / Denylist。
4. 喜歡寫帶 `$(...)`、`$VAR`、`env`、`xargs` 的花俏單行指令，結果系統為了防注入停用前綴比對，每次都要重新彈窗，最後反過來埋怨 Always Allow 不管用。
5. 團隊缺少統一策略收斂，新同事拉取程式碼後把帶明文憑證的外掛或全放開的外網組態提交進儲存庫。核心儲存庫務必把預設權限檔位、外掛白名單和外連策略收緊到專案基線或 `admin_settings.json` 裡。

---

## 系列導覽

- 目錄：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[Antigravity IDE、主流編輯器擴充功能與瀏覽器自動化](/zh-tw/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
- 下一篇：[Python SDK 二次開發與 Claude Code 完整遷移對照](/zh-tw/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)
