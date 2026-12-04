---
title: 精讀官方文件：在 Chrome 中使用 Claude Code（測試版）
date: 2026-03-25 10:05:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP 與工具整合
categories: [AI 工具系列]
series: claude-code
series_index: 16
description: Claude Code 透過 Chrome 擴充功能實現瀏覽器自動化，共享登入狀態不需 API，操作即時可見。本文精讀官方文件，詳解啟用方法、典型情境與疑難排解。
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/zh-TW/chrome
---

> 💬 hippo：這是 Claude Code 官方文件精讀系列的其中一篇。

---

## 一、這個功能是什麼

Claude Code 透過 **Claude in Chrome 瀏覽器擴充功能**與 Chrome 整合，讓你直接操控瀏覽器——開啟頁面、填寫表單、點擊按鈕、讀取主控台日誌，全都在 Claude Code 對話中完成。核心機制是 **Native Messaging Host**（一種讓桌面應用程式與瀏覽器擴充功能通訊的標準協定），Claude Code 會安裝一個設定檔，Chrome 擴充功能就能找到它。

兩個殺手級優勢：第一，**共享瀏覽器已有的登入狀態**，你登入了 Google Docs、Gmail、Notion，Claude 直接就能操作，不需要設定 API 金鑰；第二，**所有操作都在可見的 Chrome 視窗中即時執行**，你能親眼看到它在做什麼。遇到驗證碼或登入頁時，Claude 會暫停等你手動處理，不會亂來。

<!-- more -->

---

## 二、官方教學精讀

### 2.1 前置條件與快速啟動

先確認版本需求，不符合的話連擴充功能都偵測不到：

| 需求 | 最低版本 |
|------|---------|
| Chrome 擴充功能（Claude in Chrome） | 1.0.36 |
| Claude Code | 2.0.73 |
| 訂閱方案 | Pro / Max / Team / Enterprise（Anthropic 直接訂閱方案） |

從 [Chrome Web Store](https://chromewebstore.google.com/detail/claude/) 安裝擴充功能後，有兩種方式啟用連線：

```bash
# 方式一：啟動時加參數
claude --chrome

# 方式二：在工作階段中隨時連線
/chrome
# 選項：檢視連線狀態 | 管理網站權限 | 重新連線擴充功能 | 設定預設啟用
```

如果不想每次都加 `--chrome`，執行 `/chrome` 選擇「預設啟用」即可。網站權限會從 Chrome 擴充功能設定中繼承，用來控制 Claude 可以瀏覽、點擊和輸入的網站範圍——建議提前把常用網站設定好。

### 2.2 三個最實用的情境

官方文件列了 7 個工作流程，我挑出 3 個最有價值的，附上可直接使用的提示詞範本。

**情境一：本機 Web 應用程式測試**

寫完程式碼直接讓 Claude 幫你驗證，不用自己開瀏覽器點來點去：

```text
開啟 localhost:3000，送出表單時不填任何資料，檢查錯誤提示是否正確顯示。
然後填入無效 Email 格式再送出一次，看驗證是否生效。
```

Claude 會導覽到本機伺服器、操作表單，然後告訴你看到的結果。如果主控台有錯誤，它還能直接讀取日誌幫你定位問題。

**情境二：主控台日誌除錯**

注意：**一定要告訴 Claude 要查什麼模式**，不要只說「幫我看看主控台」，日誌可能有好幾千行。指定篩選條件才能拿到有用的資訊：

```text
開啟 dashboard 頁面，檢查頁面載入時主控台是否有與 "Auth" 相關的錯誤。
只關注紅色的 error 等級日誌，忽略 warning。
```

Claude 能讀取主控台訊息並依你指定的模式過濾，比你自己翻日誌有效率得多。

**情境三：操作已登入的 Web 應用程式**

這是最讓我驚喜的功能——直接在 Google Docs 裡寫內容、在 Notion 裡更新文件，不需要任何 API 設定：

```text
根據最近的 git commit 紀錄，寫一份專案週報，然後新增到我的 Google Doc：
docs.google.com/document/d/abc123
```

Claude 會開啟文件、點擊編輯區域、輸入內容，全程你都能看著它操作。Gmail、Notion、Sheets 都可以，前提是你已經在瀏覽器裡登入了。

### 2.3 VS Code 中的差異

在 VS Code 中使用更簡單：**裝好 Chrome 擴充功能就行，不需要 `--chrome` 參數**。VS Code 擴充功能會自動偵測 Chrome 擴充功能並建立連線。想看有哪些瀏覽器工具可用，執行 `/mcp` 選擇 `claude-in-chrome` 就能檢視完整工具清單。

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我實際使用中的踩坑經驗：

### 3.1 連線問題排查

我遇到最多的問題就是連不上 Chrome，這裡整理了一套排查流程：

1. **首次啟用偵測不到擴充功能**：Claude Code 首次連線時會安裝 Native Messaging Host 設定檔，但 Chrome 只有在啟動時才會讀取這個設定。所以裝完擴充功能後必須**完全退出 Chrome 再重新開啟**（macOS 用 Cmd+Q，不是只關視窗）。
2. **長工作階段後斷線**：Chrome 擴充功能的 Service Worker（背景執行的服務腳本）長時間閒置會自動休眠。每次要用瀏覽器功能前，先執行 `/chrome` 檢查狀態，斷線了就選「重新連線」。

檢查 Native Messaging Host 設定檔是否存在：

```bash
# macOS
ls ~/Library/Application\ Support/Google/Chrome/NativeMessagingHosts/com.anthropic.claude_code_browser_extension.json

# Linux
ls ~/.config/google-chrome/NativeMessagingHosts/com.anthropic.claude_code_browser_extension.json
```

檔案不存在代表 Claude Code 安裝過程有問題，重新執行一次 `claude --chrome` 即可產生。

### 3.2 JavaScript 彈出視窗卡住

Claude 操作頁面時如果觸發了 `alert()`、`confirm()` 或 `prompt()` 彈出視窗，整個流程會卡住——因為這三個方法是**同步阻塞的**，它們會暫停瀏覽器的事件循環（Event Loop），導致 Claude 送出的操作指令全部無法送達。

解決辦法：手動關掉彈出視窗，然後告訴 Claude「繼續」。如果你的頁面有很多彈出視窗，建議先在程式碼裡暫時註解掉，測完再還原。

### 3.3 我的建議

1. **網站權限提前設好**：在 Chrome 擴充功能設定裡把常用網站加到允許清單，避免每次操作都要授權確認。
2. **主控台日誌指定篩選條件**：別說「幫我看看主控台」，要說「只看 error 等級、包含 Auth 關鍵字的日誌」。
3. **複雜表單分步操作**：欄位多的表單，讓 Claude 分步驟填寫（先填基本資訊，再填地址，最後填備註），一次完成容易出錯。

---

## 四、疑難排解速查表

| 錯誤訊息 | 原因 | 修復方案 |
|------|------|---------|
| 「瀏覽器擴充功能未連線」 | Native Messaging Host 無法連到擴充功能 | 重新啟動 Chrome 與 Claude Code，執行 `/chrome` 重新連線 |
| 「未偵測到擴充功能」 | 擴充功能未安裝／未啟用，或首次啟用後未重新啟動 Chrome | 在 `chrome://extensions` 確認已啟用；首次安裝後重新啟動 Chrome |
| 「沒有可用的分頁」 | Claude 在分頁準備好之前就嘗試操作 | 讓 Claude 開啟新分頁再重試 |
| 「接收端不存在」 | 擴充功能 Service Worker 進入閒置狀態 | 執行 `/chrome` 選擇「重新連線擴充功能」 |
| 具名管線衝突 (EADDRINUSE) | Windows 上另一個程序佔用管線（僅 Windows） | 重新啟動 Claude Code，關閉其他使用 Chrome 的 Claude Code 工作階段 |
| Native Messaging Host 崩潰 | 主機設定損毀（僅 Windows） | 重新安裝 Claude Code 以重新產生主機設定 |

---

## 五、常見問題

**Q: 能操作我已登入的網站嗎？**

A: 可以。Claude 共享瀏覽器已有的登入狀態，Google Docs、Gmail、Notion、公司內網，只要你在瀏覽器裡登入了就能操作。

**Q: 遇到驗證碼怎麼辦？**

A: Claude 會暫停操作等你手動處理驗證碼或登入頁，處理完告訴它繼續就行。

**Q: 操作是即時可見的嗎？**

A: 是的，所有操作都在你可見的 Chrome 視窗中即時執行，你能看到每一步。

**Q: 怎麼檢視有哪些瀏覽器工具？**

A: 執行 `/mcp` 選擇 `claude-in-chrome`，就能看到導覽、點擊、輸入、截圖、錄製等完整工具清單。

---

## 六、小結

Chrome 整合讓 Claude Code 從「終端機裡的程式開發助手」升級為「能看到螢幕的全端助手」，Web 開發中「撰寫程式碼 → 測試 → 修復」的完整循環終於能在同一個對話裡完成。關鍵是確認版本達標、首次啟用後重新啟動 Chrome，以及長時間沒用後記得重新連線。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：在 VS Code 中使用 Claude Code](/zh-tw/2026/03/14/ai-tools/official-docs/vs-code/)
- 下一篇：[精讀官方文件：JetBrains IDEs](/zh-tw/2026/03/12/ai-tools/official-docs/jetbrains/)

---

*本文精讀自 [在 Chrome 中使用 Claude Code（測試版）](https://code.claude.com/docs/zh-TW/chrome)*

*最後更新：2026-03-31*
