---
title: 精讀官方文件：Slack 中的 Claude Code
date: 2026-03-07 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP 與工具整合
categories: [AI 工具系列]
series: claude-code
series_index: 22
description: 在 Slack 裡直接 @Claude 讓它幫你寫程式碼、修 Bug、建立 PR。本文詳解自動意圖偵測、雙端協作架構、上下文收集機制與實戰踩坑經驗。
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/zh-TW/slack
---

> 💬 hippo：這是 Claude Code 官方文件精讀系列的一篇。

---

## 一、這個功能是什麼

想像一下：你在 Slack 頻道裡和同事討論一個 Bug，聊著聊著發現需要改程式碼。傳統流程是開啟 IDE、找到檔案、改程式碼、提交 PR——至少要花十幾分鐘。

現在，你只需要在 Slack 裡輸入 `@Claude 幫我在 user.ts 裡加個 email 欄位`，Claude 會自動分析你的訊息，判斷這是一個程式開發任務，接著在 claude.ai/code 上建立一個 Code Session（獨立的程式開發工作階段），幫你完成程式碼修改，完成後再 @你 並提供操作按鈕。

這就是 **Claude Code in Slack** 的核心定位——**Slack 是任務分派入口與通知面板，真正的程式碼開發工作則在 claude.ai/code 的 Web 端完成**。兩者分工明確：Slack 負責接收指令與推播結果，Web 端負責執行開發並展示完整 diff。

官方列出了 4 個典型用例：

| 用例 | 情境 |
|------|------|
| Bug 調查修復 | 在 Bug 討論串裡直接讓 Claude 定位並修復問題 |
| 快速程式碼審查修改 | 審查 PR 時發現問題，直接讓 Claude 修改 |
| 協作除錯 | 多人討論中讓 Claude 參與分析並撰寫程式碼 |
| 並行任務執行 | 同時 @Claude 多次，建立多個獨立 Session 並行處理 |

<!-- more -->

---

## 二、官方教學精讀

### 2.1 核心工作流程與自動偵測

整個流程分為 6 個步驟：

```text
1. 你在 Slack @Claude 派任務
   ↓
2. Claude 分析訊息意圖
   ↓
3. 判斷為程式開發任務 → 在 claude.ai/code 建立 Session
   ↓
4. Claude 在 Session 裡執行任務，Slack 收到進度更新
   ↓
5. 做完了，@你 + 給你操作按鈕
   ↓
6. 你點按鈕審查／建 PR，或去 Web 端繼續對話
```

**自動偵測機制**是整個流程的核心。當你 @Claude 時，它並不是單純把訊息轉發給 Web 端，而是會先分析訊息內容：

- **判斷為程式開發任務**：例如「幫我在 auth.ts 加個日誌」、「修復 login 函式的空指標 Bug」——包含明確的檔案名稱、函式名稱與程式碼操作關鍵字。Claude 會自動路由到 Web 端建立 Code Session。
- **判斷為一般問題**：例如「Claude，Go 和 Rust 哪個更適合寫 CLI？」——這屬於知識問答，Claude 會直接在 Slack 裡以聊天助理的身分回覆。

**但自動偵測不見得每次都準確。** 有時你想讓 Claude 寫程式碼，但它卻誤判為一般聊天——這時就可以使用 **Retry as Code** 按鈕。點擊後，Claude 會強制把這則訊息重新當作程式開發任務處理，並在 Web 端建立 Session。

```slack
# 自動偵測為編碼任務（包含檔名+操作動詞）
@Claude 幫我在 api/handler.go 加個 user_id 驗證，空值時回傳 400

# 自動偵測為聊天（純知識問答）
@Claude Go 語言的 error handling 最佳實踐是什麼？

# 手動觸發編碼任務（意圖模糊時）
@Claude 幫我處理一下剛才討論的那個問題
→ Claude 以聊天回覆了？點 "Retry as Code" 強制作為編碼任務
```

> 💬 hippo：Retry as Code 是個很容易被忽略的按鈕。如果你確定自己的需求是程式開發任務，但 Claude 只給了文字回覆，先別急著重新輸入，直接試試看這個按鈕。

### 2.2 前置條件與首次設定

並不是所有帳號都能直接使用，你需要滿足以下 4 個前置條件：

| 要求 | 詳情 |
|---|---|
| Claude 方案 | Pro、Max、Teams 或 Enterprise（需包含 Claude Code 進階席次） |
| Web 端 Claude Code | 必須已啟用 claude.ai/code 的存取權限 |
| GitHub 帳號連結 | 至少有一個已驗證的 GitHub 儲存庫連結至 Claude Code |
| Slack 驗證 | Slack 帳號已透過 Claude App 連結至 Claude 帳號 |

設定步驟如下：

**步驟 1：安裝 Claude App**

請 Slack 工作區管理員在 Slack App Directory 搜尋「Claude」並完成安裝。

**步驟 2：連結帳號（App Home）**

```bash
# 在 Slack 中操作
1. 左側邊欄 → Apps → Claude
2. 開啟 Claude App Home 分頁
3. 點擊 "Connect Account" 按鈕
4. 瀏覽器跳轉到 claude.ai，登入並授權
5. 返回 Slack，確認顯示 "Connected" 狀態
```

> 💬 hippo：App Home 不只是連結入口，也是後續疑難排解的起點。遇到問題時，先到這裡確認連線狀態。

**步驟 3：啟用 Web 端並連結儲存庫**

前往 claude.ai/code，確認可以正常開啟。接著在 Settings → Repositories 中連結至少一個 GitHub 儲存庫。

**步驟 4：邀請 Claude 加入頻道**

安裝 App 並不代表它能存取所有頻道，還需要明確邀請：

```slack
/invite @Claude
```

只有在 Claude 已加入的頻道裡，@Claude 才會觸發 Code Session。

### 2.3 上下文收集與儲存庫選擇

Claude 是如何理解你的需求的？主要仰賴兩種上下文收集機制。

**討論串模式**：你在某個討論串裡 @Claude，它會讀取整個討論串的對話歷史。這是官方推薦的使用方式——先在討論串裡討論問題、累積上下文，最後再 @Claude 派發任務。

```slack
👤 同事A: 這個 API 回傳 500 了，日誌顯示 user_id 為空
👤 同事B: 應該是 /api/user/:id 沒做參數驗證
👤 你: @Claude 幫我在 api/handler.go 加個 user_id 驗證，
        空值時回傳 400 而不是繼續查資料庫
```

Claude 會理解「500 錯誤」、「user_id 為空」、「參數驗證」這些上下文，寫出符合討論意圖的驗證程式碼。

**頻道模式**：直接在頻道（非討論串）裡 @Claude，它會讀取近期一段時間的頻道訊息來尋找相關上下文。這種方式的上下文精準度不如討論串模式，較適合簡單任務。

**儲存庫自動選擇**：Claude 會根據對話內容自動比對儲存庫。如果同時符合多個儲存庫，會跳出下拉選單讓你選擇。你也可以直接指定儲存庫名稱避免選錯：

```slack
@Claude 在 myorg/web-admin 儲存庫裡，幫我在 auth.ts 的 login 函式加日誌，
記錄使用者名稱、登入時間、IP 位址，用 winston 的 info 級別，完成後不要建立 PR
```

### 2.4 權限、按鈕與雙端存取比較

**使用者層級的權限控制**：每個 Session 都執行在你個人的 Claude 帳號底下，用量計入個人方案額度，且只能存取個人已連結的儲存庫，Session 歷史紀錄會顯示在 claude.ai/code 中。管理員則是透過控管「允許 Claude 加入哪些頻道」來管理使用範圍。

**4 個操作按鈕詳解**：

| 按鈕 | 功能 | 使用情境 |
|---|---|---|
| **View Session** | 在瀏覽器開啟完整的 Claude Code 工作階段 | 檢視所有執行過程、完整 diff、繼續對話或提出其他請求 |
| **Create PR** | 直接從工作階段的變更建立 Pull Request | 確認修改無誤，想快速提交時 |
| **Retry as Code** | 強制重試為程式開發任務 | Claude 最初以聊天助理回覆，但你需要啟動開發工作階段時 |
| **Change Repo** | 切換至不同儲存庫 | Claude 選錯儲存庫時，顯示已連結儲存庫的下拉選單 |

**Slack 端 vs Web 端各自能做什麼？** 這是理解整個整合架構的關鍵：

| 能力 | Slack 端 | Web 端（claude.ai/code） |
|------|----------|--------------------------|
| 發起程式開發任務 | 可以（@Claude） | 可以 |
| 檢視執行進度 | 簡要狀態更新 | 完整即時過程 |
| 檢視程式碼變更 | 摘要描述 | 完整 diff + 檔案比對 |
| 繼續對話 | 需前往 Web 端 | 直接繼續 |
| 建立 PR | 點擊按鈕 | 完整 PR 設定 |
| 修改程式碼 | 不支援 | 直接編輯 |

> 💬 hippo：簡單來說，Slack 能做的只有「派任務」和「點按鈕」；想看具體改了哪些程式碼，還是必須回到 Web 端。

**目前限制**：

| 限制 | 說明 |
|------|------|
| 僅支援 GitHub | 目前僅支援 GitHub 儲存庫，暫不支援 GitLab／Bitbucket |
| 一次一個 PR | 每個 Session 只能建立一個 Pull Request |
| 速率限制 | Session 消耗個人 Claude 方案的速率限制 |
| 需要 Web 存取權限 | 沒有 Web 端 Claude Code 權限的使用者只會收到一般聊天回覆 |

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我實際使用時踩過的坑：

### 3.1 儲存庫選錯的坑

我手上有好幾個前端專案，命名非常相近（`web-app`、`web-admin`、`web-mobile`），在 Slack 裡只說「改一下 web 專案」，Claude 常常會選錯。

解決方法是**在請求中寫出完整的 org/repo-name**：

```slack
# ❌ 容易選錯
@Claude 改一下 web 專案的登入頁

# ✅ 明確指定
@Claude 在 myorg/web-admin 儲存庫，改登入頁的驗證邏輯
```

### 3.2 上下文遺失問題

有個 Bug 討論串累積了 50 則以上的訊息，@Claude 時它似乎只讀了前面一部分，結果產出的修復方案完全不對。

解決方法是**把關鍵資訊直接寫進請求裡**，不要指望它從歷史訊息中完整拼湊：

```slack
# ❌ 依賴歷史上下文
@Claude 幫我修一下那個 bug

# ✅ 在請求裡帶上關鍵資訊
@Claude 幫我修 user.service.ts 裡的空指標 bug，問題出在
getUserById 沒處理 id 為 null 的情況，應該回傳 404 而不是拋出例外
```

### 3.3 我的建議

**1. 短任務用 Slack 派發 + Web 審查，長任務直接上 Web 端**

改一行設定、加個欄位——很適合用 Slack；重構模組、開發新功能——直接去 Web 端。判斷標準很簡單：如果你的需求能在一則訊息裡寫清楚，就用 Slack；需要多輪討論才能釐清的需求，直接開 Web 端效率更高。

**2. 明確定義完成標準**

直接告訴 Claude 你期望的交付成果，別給模糊指令：

```slack
# ❌ 模糊
@Claude 加個日誌

# ✅ 明確
@Claude 在 auth.ts 的 login 函式加日誌，記錄使用者名稱、登入時間、
IP 位址，用 winston 的 info 級別，完成後不要建立 PR
```

**3. 養成點擊 View Session 的習慣**

Slack 裡只會顯示「我完成了 xxx」的摘要，看不到實際修改了哪些檔案。收到完成通知後，第一時間點擊 View Session 檢查完整 diff，確認變更符合預期再建立 PR。

---

## 四、常見問題與疑難排解

### 4.1 Session 未啟動

**症狀**：@Claude 後只收到一般聊天回覆，沒有建立 Code Session。

| 問題 | 排查步驟 | 解決方案 |
|------|----------|----------|
| 連線中斷 | 開啟 Claude App Home 檢視狀態 | 若顯示「Connect Account」則重新連結 |
| Web 端無權限 | 前往 claude.ai/code | 若出現 403 或付費提示，檢查方案是否包含 Code 權限 |
| 儲存庫未連結 | claude.ai/code → Settings → Repositories | 確認至少有一個已連結的儲存庫 |
| 意圖偵測誤判 | 檢視 Claude 的回覆類型 | 點擊 **Retry as Code** 強制以程式開發任務重試 |

### 4.2 驗證錯誤

**症狀**：提示驗證失敗、無法建立工作階段。

```bash
# 故障排除步驟
1. 開啟 Slack → Apps → Claude → App Home
2. 點擊 Disconnect 中斷連線
3. 重新整理頁面
4. 點擊 Connect Account 重新連線
5. 在瀏覽器確認登入正確的 Claude 帳號
6. 如果仍失敗，檢查 claude.ai → Settings → Plan 確認方案權限
```

> 💬 hippo：多帳號使用者特別容易踩坑——瀏覽器登入的是個人帳號，但 Slack 綁定的卻是工作帳號。請務必確認兩邊使用的是同一個帳號。

### 4.3 儲存庫未顯示或選錯

| 問題 | 解決方案 |
|------|----------|
| 儲存庫不在清單裡 | 前往 claude.ai/code 的 Settings → Repositories 連結該儲存庫 |
| 已連結卻未顯示 | 嘗試中斷連結並重新授權 GitHub 帳號 |
| Claude 選錯儲存庫 | 點擊 Change Repo 按鈕手動切換 |
| 多次選錯 | 在請求裡明確指定儲存庫全名：`@Claude 在 org/repo-name 裡...` |

### 4.4 其他常見問題

**Q: 可以同時執行多個任務嗎？**

A: 可以。每個 @Claude 請求都會建立獨立的 Session，彼此互不干擾，很適合並行處理多個小型修改。

**Q: 工作階段過期了怎麼辦？**

A: 過期的 Session 仍然可以在 claude.ai/code 的歷史紀錄中找到，你可以檢視先前的程式碼變更，也能直接在 Web 端繼續對話。

**Q: 團隊成員看得到我的 Session 嗎？**

A: 在 Teams 與 Enterprise 方案下，Session 會自動對組織內成員可見；個人方案的 Session 則是私有的。

---

## 五、小結

Claude Code in Slack 的核心價值在於**降低程式開發任務的啟動門檻**——在討論 Bug 的地方直接派發任務，不必切換工具，也不用特地開啟 IDE。

記住三個重點：
1. **明確指定儲存庫與檔案**，避免 Claude 選錯
2. **在請求裡帶足上下文**，不要過度依賴歷史訊息
3. **用 Web 端審查變更**，Slack 只用來檢視摘要與點擊按鈕

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：Claude Code GitLab CI/CD](/zh-tw/2026/03/08/ai-tools/official-docs/gitlab-ci-cd/)
- 下一篇：[精讀官方文件：企業部署概述](/zh-tw/2026/03/06/ai-tools/official-docs/third-party-integrations/)

---

*本文精讀自 [Claude Code in Slack 官方文件](https://code.claude.com/docs/zh-TW/slack)*

*最後更新：2026-03-31*
