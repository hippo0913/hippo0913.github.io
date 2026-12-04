---
title: Antigravity 2.0 桌面端與 Remote Control 遠端控制
date: 2026-11-28 19:30:00
updated: 2026-11-28 19:30:00
tags:
  - Antigravity
  - Gemini
  - MCP 與工具整合
categories:
  - Antigravity 實戰
series: antigravity
series_index: 12
description: 拆解 Antigravity 2.0 桌面端介面結構、全域與專案級覆寫設定、與 agy CLI 的協作邊界，並結合本機 Linux systemd 守護程序實測，完整解析 Remote Control 遠端接管本機工作階段的設定與排錯。
cover: /img/antigravity/12-desktop-remote-cover.webp
---

前面十一篇幾乎都在終端機裡操作 `agy` CLI，你可能已經順手到離不開命令列了。但真正把 Agent 融入日常開發後，很快會遇到兩個純終端機很難應付的情境：

- **同時盯著三四個儲存庫跑長任務**：一邊在專案 A 跑單元測試修復，一邊在專案 B 做重構評估，一邊還在等專案 C 的排程巡檢產出報告。開一堆 tmux 窗格來回切換，看 diff 和點核准都很費力；
- **人暫時離開座位，但任務還在本機跑著**：下樓買杯咖啡、通勤搭捷運，或是晚上回家想起白天在公司電腦跑的遷移腳本卡在某一步權限核准了——難道為了點一下「允許執行」還得專程連 VPN 再開遠端桌面？

Antigravity 2.0 桌面端和 Remote Control 遠端控制就是為了補齊這兩塊而生。本篇對齊官方 Antigravity 2.0 手冊與本機 Linux 下 `agy v1.5.19` 的實測紀錄，把桌面端介面結構、全域與專案級權限覆寫，以及本機遠端守護程序的啟動與 systemd 排錯一次講清楚。

<!-- more -->

![Antigravity 2.0 桌面端模組版面配置、專案級覆寫與 Remote Control 遠端鏈路](/img/antigravity/12-desktop-remote-map.webp)

---

## 一、有了 `agy` CLI，為什麼還需要 Antigravity 2.0 桌面端

Antigravity 2.0 是一個獨立於 IDE 之外的桌面 Electron 應用程式，設計定位並不是「幫 CLI 套一層外殼」，而是把**多專案工作階段編排、視覺化權限核准、排程任務調度、自訂擴充管理、MCP Apps 側邊檢視與多模態輸入**整合進同一個工作台。

它和 `agy` CLI 並不是二選一，而是同一套組態底座上的兩種前端形態：

- **共享全部客製化設定**：兩者共同讀取 `~/.gemini/config/` 下的 `AGENTS.md`、Rules、Skills、Plugins、MCP Server 與 Sidecars，你在 CLI 裡設好的規則與工具，打開桌面端就會直接生效；
- **產物與工作階段軌跡目錄獨立**：兩者的本機儲存路徑前綴不同——`agy` CLI 的執行態目錄位於 `~/.gemini/antigravity-cli/`，而桌面端使用 `~/.gemini/antigravity/`，彼此互不干擾。

實際用下來，把任務按下面這張表分流最順手：

| 使用情境 | 優先選 `agy` CLI | 優先選 Antigravity 2.0 桌面端 | 關鍵原因 |
| :--- | :--- | :--- | :--- |
| 單一儲存庫高頻編碼、快問快改 | 推薦 | 可用 | 終端機零切換，順手串接 `git` / `pytest` / 管線腳本 |
| 無頭 Linux 伺服器 / SSH 遠端開發 | 必須 | 不適用 | 伺服器沒有圖形介面，靠 CLI 與守護程序常駐 |
| 多專案並行工作階段與集中核准 | 較吃力 | 推薦 | 左側 Projects 清單一鍵切換，系統通知不怕漏掉核准 |
| 截圖貼圖、審閱 UI / MCP Apps 檢視 | 不便 | 推薦 | 支援直接拖放或貼上圖片／檔案，右側輔助面板即時渲染 |
| 管理 Cron 排程任務與權限策略 | 改 JSON | 推薦 | Scheduled Tasks、Skills 面板與專案級覆寫全面視覺化 |

我自己目前的習慣很固定：在目前儲存庫寫程式碼、跑小幅修改、寫 Shell 管線一律留在終端機輸入 `agy`；只要涉及跨儲存庫並行推進、需要丟一堆錯誤截圖／設計稿，或是要設定長期執行的排程巡檢與 Remote Control，就直接開桌面端。

---

## 二、Antigravity 2.0 介面拆解：左側導覽 + 對話畫布 + 輔助面板

桌面端介面整體相當克制，沒有塞滿類似傳統 IDE 的幾十個工具列按鈕，核心就是三塊區域：左側導覽欄、中間對話畫布、右側輔助面板。

### 1. 左側邊欄（Left-hand Sidebar）5 大模組

左側邊欄負責全域入口與資產管理，固定分成 5 塊：

| 模組名稱 | 核心作用 | 對應底層能力 |
| :--- | :--- | :--- |
| New Conversation | 一鍵開啟新的 Agent 對話 | 綁定目前選取的工作區與預設模型 |
| Projects | 管理並切換多個本機儲存庫與工作區 | 每個專案擁有獨立的專案級權限覆寫 |
| Scheduled Tasks | 建立、監控與手動觸發週期任務及一次性計時器 | 串接 Cron 排程任務、延遲觸發器與 Sidecar 自動化 |
| Skills & Customizations | 視覺化瀏覽並啟停 Skills、Rules、Plugins 與 MCP Server | 對應內建 `customization://<dir>` 組態檢視 |
| Settings | 設定全域偏好、模型、沙盒、核准策略與遠端控制 | 支援全域預設策略與單一專案精細覆寫 |

相比純 CLI，Skills & Customizations 面板在排查「某條規則或外掛到底有沒有載入」時直觀許多，不用每次都進資料夾翻 JSON 與 Markdown 檔案。

### 2. 對話畫布（Chat Canvas）三大高頻互動

中間主畫布承擔對話、計畫確認與執行過程展示，日常最常用的是三個輸入快捷機制：

- `/` **斜線指令選單**：輸入 `/` 彈出內建工作流與自訂指令清單，每條指令旁邊都會附上簡短說明，像 `/plan`、`/grill-me`、`/boost`、`/schedule` 都不用死記拼法，選中就能直接啟動對應流程或專屬 Subagent；
- `@` **上下文參照**：輸入 `@` 喚出參照選單，可以精準掛載五類上下文——本機檔案與資料夾、歷史對話紀錄、目前終端機工作階段輸出、特定 Rule 檔案（特別是 `trigger: manual` 的手動規則），以及具體的 MCP Server 或工具；
- **媒體拖放與貼上**（Media Uploads）：直接把錯誤截圖、設計稿、日誌純文字或 PDF 拖進輸入框，或是截完圖直接按 `Ctrl+V` 貼上，系統會把上傳的媒體直接附加為這一輪對話的多模態上下文。

### 3. 輔助面板（Side Pane / Aux Pane）

右側輔助面板是桌面端與純終端機拉開體驗差距的另一塊區域。在第 8 篇聊 MCP Apps 時提過 `aux_pane`：MCP 工具渲染出來的互動表單、架構預覽、圖表、Artifact 產物文件以及程式碼檔案預覽，都會停靠在右側展開。

如此一來，工作流就變成「左側下指令並追蹤步驟，右側對照渲染結果或程式碼 diff 審閱」，不用在終端機輸出和外部瀏覽器分頁之間反覆切換視窗。

---

## 三、全域設定 vs 專案級覆寫（Project-Level Override）

桌面端的 Settings 面板把權限和執行參數拆成兩層：**全域設定作為預設基準，專案級設定按儲存庫精準覆寫**。只要某個專案設定了自己的覆寫項目，在該專案下發起的工作階段一律以專案級規則為準。

### 1. 全域 11 項控制一覽

依照官方 Antigravity 2.0 規格，全域設定包含 11 項核心開關：

| 分組 | 設定項 | 關鍵可選項與說明 |
| :--- | :--- | :--- |
| 模型與執行 | Model Selection | 選擇預設 Gemini 模型（如 Gemini Flash、Gemini Pro、Gemini Next） |
| 模型與執行 | Tool Execution Policy | 終端機指令核准策略，共 4 檔：`always-proceed`、`request-review`、`strict`、`proceed-in-sandbox` |
| 隔離與邊界 | Terminal Sandbox | 是否在受限沙盒中執行 Agent 的終端機指令 |
| 隔離與邊界 | Non-Workspace File Access | 是否允許讀寫目前工作區根目錄以外的檔案（`allow` / `ask` / `deny`） |
| 隔離與邊界 | Internet Access Policy | 是否允許 Agent 發起外部網路請求（`allow` / `ask` / `deny`） |
| 細粒度規則 | Permission Grants | 全域放行或拒絕特定檔案路徑、指令與 URL |
| 細粒度規則 | Command Allowlist / Denylist | 始終放行或始終攔截的終端機指令黑白名單 |
| 細粒度規則 | Browser Allowlist | 限制瀏覽器自動化工具允許存取的網域範圍 |
| 體驗與背景 | Notifications | 任務跑完或卡在核准節點時觸發系統推播通知 |
| 體驗與背景 | Appearance | 介面明暗主題與對話畫布寬度 |
| 體驗與背景 | App Settings | 包含防止電腦休眠（Keep computer awake）、背景執行（Run in background）與自動檢查更新 |

{% note info %}
**關於 Tool Execution Policy 的 4 檔怎麼選**：日常本機開發最穩妥的折衷檔位是 `proceed-in-sandbox`——沙盒內的常規讀寫、編譯、跑單元測試自動放行，不打斷思路；一旦遇到需要突破沙盒（例如連外網、操作工作區外路徑、高風險指令）再跳出確認視窗讓你核准。
{% endnote %}

### 2. 專案級可覆寫的 5 項設定

為了避免「替個人練手儲存庫放寬權限，順手把公司正式環境儲存庫也放開了」，Antigravity 2.0 允許為每個 Project 單獨覆寫 5 項安全核心設定（生效優先權高於全域）：

1. **File Access Policy**：覆寫全域的非工作區檔案存取策略；
2. **Internet Access Policy**：覆寫全域的連網策略；
3. **Sandbox Mode**：按專案單獨開啟或關閉終端機沙盒；
4. **Auto-Execution Policy**：覆寫全域的 Tool Execution Policy 核准檔位；
5. **Permission Grants**：僅在目前專案工作區內生效的專屬放行／拒絕清單。

舉個很實用的分層策略例子。假設全域預設設成 `request-review` + 開啟沙盒，兩個典型儲存庫可以這樣各自覆寫：

| 專案類型 | Sandbox 與執行策略 | 檔案與連網策略 | 補充 Permission Grants |
| :--- | :--- | :--- | :--- |
| 個人實驗 / 部落格儲存庫 | 開啟沙盒，`proceed-in-sandbox` | 跨工作區 `ask` / 連網 `allow` | 放行 `npm run build`、`pytest` 等常用指令 |
| 公司核心正式環境儲存庫 | 強制開啟，`strict` | 跨工作區 `deny` / 連網 `deny` | 明確拒絕讀取 `.env*`、`~/.ssh` 與正式環境部署腳本 |

把這層邊界在專案級定死之後，接下來要聊的 Remote Control 遠端核准才能真正用得安心——就算在手機小螢幕上點放行，你心裡也很清楚 Agent 絕對碰不到工作區以外的敏感檔案，也發不出未授權的外網請求。

---

## 四、Remote Control 遠端控制：不在座位也能接管本機 Agent

很多開發者第一次聽說遠端跑 Coding Agent，直覺會聯想到雲端沙盒（把儲存庫 push 到遠端容器，重新安裝相依套件、配環境變數再跑）。但 **Remote Control 的原理和雲端沙盒完全不同**。

它不會把你的程式碼搬到雲端重搭環境，而是透過 **Google 帳號驗證的加密中繼通道**，讓你在手機或異地電腦的瀏覽器開啟 `antigravity.google.com`，直接連線、檢視、指揮並核准**正跑在你本機座位電腦或開發伺服器上的真實 Antigravity 工作階段**。

整條連線鏈路如下：

{% mermaid %}
flowchart LR
    M["手機 / 異地瀏覽器<br/>antigravity.google.com"] <-->|"Google 帳號驗證<br/>加密中繼通道"| R["Google 加密中繼服務<br/>免 VPN / 公網連接埠轉發"]
    R <-->|"對外長連線"| H["宿主機執行端<br/>Antigravity 2.0 App 或<br/>antigravity-cli-daemon.service"]
    H --> F["本機檔案系統與未提交 Git 分支"]
    H --> E["本機 .env 金鑰與私有相依套件快取"]
    H --> I["公司內網服務 / 資料庫存取權限"]
    H --> P["本機 127.0.0.1 預覽連接埠"]
{% endmermaid %}

因為執行端始終留在你自己的宿主機上，它帶來了三個雲端容器很難取代的優勢：

- **零環境同步成本**：你剛改到一半還沒 `git commit` 的程式碼、本機 `.env` 設定、已經編譯好的快取、公司內網資料庫與私有套件庫權限全都在現場；
- **省去繁瑣的網路穿透設定**：宿主機主動建立加密對外通道，不需要申請公司 VPN 權限，也不用設定路由器連接埠轉發、Tailscale 或 Frp；
- **無縫銜接本機除錯**：Agent 在你機器上啟動 `127.0.0.1` 的測試服務跑完驗證，你回到座位打開電腦看到的還是同一個現場與同一條工作階段紀錄。

開啟 Remote Control 有兩條路徑：圖形化桌面端開關，以及 Linux／伺服器常用的 `agy` CLI 守護程序。

### 路徑 A：在 Antigravity 2.0 桌面端一鍵開啟

如果你平時在 macOS、Windows 或帶桌面環境的 Linux 上使用 Antigravity 2.0：

1. 開啟左側 **Settings → Application**（App Settings），開啟 **Remote Control** 開關；
2. 同頁面務必勾選 **Prevent Sleep**（Keep computer awake，防止休眠）與 **Run in background**（背景執行），避免闔上筆電或鎖定螢幕後整台機器進入睡眠；
3. 開啟 **Notifications** 通知開關，確保 Agent 跑完長任務或停在指令核准節點時，能第一時間收到推播提醒。

設定完成後，在手機或另一台電腦的瀏覽器登入同一個 Google 帳號並造訪 `antigravity.google.com`，就能在實例清單裡看到這台宿主機，點進去即可繼續傳訊息、看即時串流輸出或點擊 Approve / Deny。

### 路徑 B：本機 Linux `agy v1.5.19` CLI 守護程序實測

對於沒有圖形介面的 Linux 開發機或遠端雲端主機，可以直接用 `agy remote-control` 註冊系統級的使用者態守護程序。

![本機 Linux agy remote-control 守護程序指令與 systemd 排錯實測](/img/antigravity/12-remote-daemon-demo.webp)

先看本機 `agy v1.5.19` 實測支援的三個子指令與參數：

```bash
# 檢視子命令概覽
agy remote-control --help
# Available subcommands:
#   start    Register and start the remote-control daemon
#   status   Show the daemon's status
#   stop     Stop the daemon and unregister it

# 註冊並啟動背景常駐程序（建議一律加上 --name，多台機器時一眼分辨）
agy remote-control start --name office-linux-box

# 僅在目前登入工作階段生效，登出即停（適合暫時借用機器或短時間測試）
agy remote-control start --name temp-dev-box --session

# 檢視背景常駐程序狀態與執行個體名稱
agy remote-control status

# 停止並註銷背景常駐程序
agy remote-control stop
```

幾個實用參數要記一下：

- `--name <instance-name>`：指定這台機器在 Remote Control 網頁端顯示的實例名稱（例如 `office-linux-box`、`home-mac`）。如果不傳，守護程序首次啟動時會自動產生一個預設名稱，機器一多很容易混淆；
- **預設開機自啟與臨時工作階段**：不加 `--session` 時，`start` 會把守護程序註冊為隨系統啟動的常駐服務；加上 `--session` 後，服務只綁定目前登入工作階段，一旦登出就會自動停止。

#### 本機 Linux 無頭／SSH 環境實測錯誤與排錯

如果你是透過非登入 shell、精簡 SSH 工作階段、容器或沙盒終端機直接輸入 `agy remote-control status`，在 Linux 上很容易撞到下面這條真實錯誤（本機實測原樣輸出）：

```text
$ agy remote-control status
Daemon status: Failed to connect to bus: $DBUS_SESSION_BUS_ADDRESS and $XDG_RUNTIME_DIR not defined (consider using --machine=<user>@.host --user to connect to bus of other user)
Check logs with: journalctl --user -u antigravity-cli-daemon.service -n 50
Instance name: not assigned yet; the daemon generates one on its first start.
```

錯誤訊息其實已經把底層實作攤開來了：Linux 上 `agy remote-control` 底層託管的是 **systemd 使用者級服務** `antigravity-cli-daemon.service`，它相依於目前使用者的 D-Bus session bus 與 `XDG_RUNTIME_DIR`。

在 Linux 伺服器上要把這個守護程序穩穩跑起來，按下面三步排查即可：

```bash
# 1. 補齊目前使用者的 systemd / D-Bus 環境變數（常見於精簡 SSH 或 su 切換後的工作階段）
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export DBUS_SESSION_BUS_ADDRESS="unix:path=${XDG_RUNTIME_DIR}/bus"

# 2. 開啟 systemd linger，確保你中斷 SSH 後使用者層級常駐程序不會被系統自動回收
loginctl enable-linger "$USER"

# 3. 啟動背景常駐程序並核對 systemd 日誌
agy remote-control start --name office-linux-box
agy remote-control status
journalctl --user -u antigravity-cli-daemon.service -n 50
```

{% note warning %}
如果是在精簡 Docker 容器或未執行 `systemd`（PID 1 不是 systemd）的 WSL1／老舊環境裡，使用者級 systemd bus 根本不存在，這種環境無法託管 `antigravity-cli-daemon.service`，需先在 WSL2 啟用 `systemd=true` 或改在宿主機直接啟動。
{% endnote %}

{% note info %}
**延伸實戰**：如果你主要在 Linux 終端機裡開多視窗跑 `agy` CLI，同時想把 `antigravity-cli-daemon.service` 常駐託管、SSH 共用桌面 Keyring 與多工作階段桌面通知／標題狀態燈串起來，可以參考 [工程化實戰 #1：`agyr` 啟動器、專案隔離與多工作階段狀態通知](/zh-tw/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)。
{% endnote %}

---

## 五、長時間執行背景與遠端工作階段後的本機磁碟清理

把桌面端和 Remote Control 用順手之後，你會發現自己開工作階段的頻率明顯變高——排程巡檢每天產出紀錄、遠端隨時新開一條排查執行緒，幾週下來本機磁碟裡會累積出一堆歷史軌跡和工具日誌。

`agy` 內建了 `conversations` 子指令專門處理這件事，建議每隔一兩週順手清一次：

```bash
# 依佔用容量由大到小列出本機儲存的工作階段（預設前 20 筆，--limit 0 檢視全部）
agy conversations list --sort size --limit 10

# 先用 --dry-run 演練：預覽清理 30 天前、且保留最近 10 筆工作階段的結果
agy conversations clean --older-than 30d --keep-recent 10 --dry-run

# 確認無誤後執行清理（也可依容量篩選，例如 --min-size 50MB）
agy conversations clean --older-than 30d --keep-recent 10 --yes
```

如果你在寫自動化腳本或 Sidecar，除了 CLI 清理之外，執行中的 Antigravity Language Server 還會透過本機 Connect HTTP+JSON 提供 `ConversationService`（支援 `CreateConversation`、`ListConversations`、`UpdateConversation` 封存加星號等），後續配合自動化編排做批次封存也很方便。

---

## 六、桌面端與遠端控制最容易踩的 5 個坑

結合實測與常見出包情境，把最容易踩進去的 5 個坑集中列出來，上線前對照檢查一遍基本能避開九成問題：

1. **忘了開 Prevent Sleep 防休眠，人一離開電腦就失聯**
   這是筆電使用者踩得最多的坑。Remote Control 依賴宿主機保持線上以維持對外通道，一旦闔蓋、螢幕熄滅進入睡眠，或是系統電源策略自動休眠，網頁端實例就會直接離線。用桌面端務必勾選 Settings → App Settings 裡的防休眠與背景執行，同時檢查作業系統本身的闔蓋睡眠策略。
2. **Linux 伺服器透過 SSH 啟動後直接退出，沒開使用者常駐**
   許多 Linux 發行版的預設組態是「使用者的所有登入工作階段全部退出後，立刻銷毀該使用者的 `systemd --user` 實例」。如果你用 SSH 登入啟動了 `agy remote-control start`，卻沒執行 `loginctl enable-linger $USER`，關掉終端機幾秒後 `antigravity-cli-daemon.service` 就會一併被殺掉，下樓掏出手機一看根本連不上。
3. **手機或外網瀏覽器登錯 Google 帳號**
   Remote Control 的裝置探索完全綁定 Google 帳號身分。公司電腦登的是工作帳號，手機瀏覽器預設切到了個人 Gmail，打開 `antigravity.google.com` 看到的清單必然是空的。排查連不上時，第一步先核對宿主機與遠端網頁右上角的登入信箱是否完全一致。
4. **多台開發機沒指定實例名稱，網頁清單裡分不清哪台是哪台**
   手邊同時有公司 Linux 桌機、家用 Mac 和測試機時，如果不傳 `--name`，首次啟動產生的預設實例名稱很難一眼對應到實體機器。建議統一按「地點-系統-用途」命名，例如 `office-linux-dev`、`home-mac-m3`，避免遠端把除錯指令發錯機器。
5. **離座遠端核准前沒先收緊專案級策略**
   在手機小螢幕上審核指令 diff，遠不如在電腦大螢幕上看得仔細，一不小心就容易順手點掉不該放行的操作。正確做法是在離座前先把高風險儲存庫的 **Project-Level Settings** 收緊：強制開啟沙盒、把工作區外檔案存取和外網存取設為 `deny`、把敏感目錄加入拒絕清單。底層護欄先鎖死，手機上點核准才放心。

---

## 系列導覽

- 目錄：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
- 上一篇：[Sidecars 與排程任務：`/schedule`、`/automation` 與 `sidecar.json`](/zh-tw/2026/11/28/antigravity/11-sidecars-schedule-and-automations/)
- 下一篇：[Antigravity IDE、主流編輯器擴充功能與瀏覽器自動化](/zh-tw/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
