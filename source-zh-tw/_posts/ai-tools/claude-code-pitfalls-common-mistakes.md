---
title: Claude Code 翻車現場：那些讓我抓狂的時刻
date: 2026-04-07 10:30:00
updated: 2026-04-07 10:30:00
tags:
  - Claude Code
  - 工程化實戰
categories:
  - AI 工具系列
series: claude-code-advanced
series_index: 1
description: 6 個 Claude Code 使用過程中的真實翻車情境，每個都附上原因分析、可直接複製的防範設定與急救指令。看完這篇，你可以少踩一半的坑。
cover: /img/covers/claude-practice.webp
---

用了幾個月 Claude Code，我遇過 6 類典型的翻車狀況：刪錯檔案、改錯檔案、金鑰外洩、無限迴圈、批次任務崩盤、動錯專案。每一類都不是個案，而是反覆出現的模式。

這篇文章會逐一還原情境、分析原因，並提供**可以直接複製執行的防範設定**。目標很簡單：看完之後，你可以直接把這些防護措施加進自己的專案裡，少踩一半的坑。

<!-- more -->

---

## 一、檔案操作翻車：刪錯檔案 + 動錯專案

### 翻車 1：Claude 刪了不該刪的東西

請 Claude 清理專案中「沒用的檔案」，它執行了 `rm -rf` 刪掉一個設定目錄。因為目錄名稱包含 `deprecated`，Claude 就判斷「可以刪」，但裡面有一個我手動維護的本機覆寫檔案。

**急救**：還好先前有 commit 過，一行指令就能救回來：

```bash
# 還原被誤刪的檔案或目錄
git restore path/to/deleted-file
# 或者還原整個目錄
git restore path/to/deprecated-config/
```

**預防**：用 PreToolUse Hook 攔截危險指令。在 `.claude/settings.json` 裡設定：

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "cat /dev/stdin | jq -r '.tool_input.command // empty' | grep -qP 'rm\\s+(-[a-zA-Z]*[rRf][a-zA-Z]*\\s+|.*--recursive)|find\\s+.*-delete|git\\s+clean\\s+.*-[a-zA-Z]*[fd]' && echo 'BLOCKED: dangerous delete command detected' >&2 && exit 2; exit 0"
          }
        ]
      }
    ]
  }
}
```

這樣一來，Claude 執行 `rm -rf`、`rm -r` / `rm -R`、`find -delete` 或 `git clean -fdx` 時都會被 `exit 2` 強制攔截（注意：只有結束碼 `2` 會阻斷執行並將 `stderr` 原因回傳給 Claude，`exit 1` 只會當作非阻塞警告，不會攔截）。另外也可以在 `.claude/settings.json` 的 `permissions.deny` 中配一層禁止規則（依 `deny → ask → allow` 順序優先攔截），和 Hook 互相補位。

同時在 CLAUDE.md 裡加上一條硬性規則：

```yaml
# CLAUDE.md 中加入：
- 不可逆操作必須確認（刪除、覆寫不可復原的內容）
```

### 翻車 2：在錯誤的專案目錄裡作業

同時開了兩個終端機，一個是部落格專案，一個是工作專案。結果在錯的視窗啟動了 Claude，它就乖乖地在工作專案裡建立了部落格相關的檔案。

**預防**：在 CLAUDE.md 開頭寫明專案名稱，Claude 啟動時會讀取並反覆提及：

```yaml
# CLAUDE.md 開頭：
# 專案名稱：小河馬的部落格（hippo0913.github.io）
# 本機路徑：~/hippo/blog/hippo0913.github.io
```

另外，啟動 Claude 前養成先確認目錄的習慣：

```bash
# 確認目前目錄再啟動 claude
pwd && ls package.json _config.yml 2>/dev/null && claude
```

---

## 二、工作階段管理翻車：上下文溢位 + 無限迴圈

### 翻車 3：上下文溢位導致「幽靈編輯」

在長對話裡請 Claude 修改設定檔 A，它卻把變更寫進了檔案 B。因為這個工作階段已經跑了幾十輪，它「忘了」當下該處理哪個檔案。

**怎麼判斷上下文快滿了**：Claude Code 狀態列會顯示上下文的使用百分比。超過 70% 時，就該壓縮或開啟新的工作階段了。

**關鍵操作**：

```bash
# 上下文 50-70%：壓縮，保留關鍵資訊
/compact

# 上下文超過 70%：直接清空，開新會話
/clear
```

另一個實用的習慣：**在 prompt 裡附上完整檔案路徑**。對照範例：

```bash
# 容易出錯：只說"改那個設定檔"
"把設定檔裡的埠號改成 8080"

# 不容易出錯：帶完整路徑
"修改 /home/user/hippo/blog/hippo0913.github.io/_config.yml，把 port 從 4000 改成 8080"
```

### 翻車 4：Claude 陷入無限迴圈

請 Claude 修復測試失敗，它就開始搜尋 → 編輯 → 測試 → 失敗 → 搜尋 → 編輯另一個地方 → 測試 → 又失敗……就這樣繞了 8 輪，每一輪都在修不同的小問題，始終沒碰到根本原因。

**預防**：啟動時設定輪次上限：

```bash
# 限制單次非互動任務最多 10 輪工具呼叫（--max-turns 需搭配 -p 使用）
claude -p --max-turns 10 "修復 src/auth.test.ts 的測試失敗"
```

同時在 prompt 裡引導它先分析再動手：

```text
修復 src/auth.test.ts 的測試失敗。注意：
1. 先讀測試檔案與被測程式碼，分析失敗根因
2. 如果連續 3 次修復後測試仍然失敗，停下來輸出你的分析，等我確認
3. 不要修症狀，要修根因
```

---

## 三、資安翻車：金鑰外洩

### 翻車 5：把金鑰推上了 GitHub

請 Claude 寫飛書通知腳本，它直接把 webhook 網址寫死在程式碼裡，接著就 `git push`。`.gitignore` 只擋得住 `.env`，金鑰寫在 `.js` 檔案裡根本攔不住。

**錯誤 vs 正確寫法對照**：

```javascript
// 錯誤：硬編碼 webhook 位址
const FEISHU_WEBHOOK = "https://open.feishu.cn/open-apis/bot/v2/hook/xxxxxxxx";

// 正確：從環境變數讀取
const FEISHU_WEBHOOK = process.env.FEISHU_WEBHOOK_URL;
if (!FEISHU_WEBHOOK) {
  console.error("缺少環境變數 FEISHU_WEBHOOK_URL");
  process.exit(1);
}
```

**CLAUDE.md 裡的安全規則**，白紙黑字寫清楚比指望 Claude 自己記得可靠多了：

```yaml
## 安全規則
- 所有金鑰、token、webhook URL 必須放在環境變數中，禁止硬編碼
- 禁止將 .env、credentials.json 等檔案加入 git
- 推送前必須檢查 git diff，確認沒有敏感資訊
```

**推送前的檢查指令**：

```bash
# 推送前檢查最近的改動是否包含敏感資訊
git --no-pager diff HEAD~1 | grep -iE '(api_key|secret|token|password|webhook)' && echo "WARNING: 可能包含敏感資訊！" || echo "OK"
```

---

## 四、編排翻車：Subagent 批次任務

### 翻車 6：批次任務狀態不一致

用 Subagent 並行處理 20 篇文章改寫，部分 agent 因為觸發 API 速率限制（429 錯誤）而失敗，編排器又沒有妥善處理，最後導致一半舊版、一半新版。

**預防方案一：進度檔**。用 JSON 記錄每個子任務的狀態：

```json
{
  "tasks": [
    {"file": "article-01.md", "status": "completed", "score": 85},
    {"file": "article-02.md", "status": "failed", "error": "429 rate limit", "retry_count": 0},
    {"file": "article-03.md", "status": "pending"}
  ],
  "updated_at": "2026-04-07T10:30:00Z"
}
```

**預防方案二：在編排 prompt 裡寫清楚失敗處理策略**：

```text
執行批次文章重寫。規則：
- 每批最多 3 篇，一批完成後再開始下一批
- 單篇失敗：標記為 failed，繼續處理下一篇，不要重試
- 整批失敗（如 429）：等待 30 秒後重試一次，仍失敗則中止
- 每篇完成後更新進度檔案 .claude/progress.json
```

**預防方案三：分批執行**：

```bash
# 分批執行，每批 3 個，避免速率限制
for i in {1..7}; do
  claude -p --max-turns 15 "處理第 $i 批文章重寫，參考 .claude/progress.json"
  sleep 60
done
```

---

## 五、總結：翻車防範速查表

| 翻車情境 | 根本原因 | 急救指令 | 預防設定 |
|----------|----------|----------|----------|
| 1. 刪錯檔案 | 理解不夠深入 | `git restore <path>` | PreToolUse Hook 攔截 `rm -rf` |
| 2. 動錯專案 | 工作目錄搞混 | 刪掉錯誤檔案 | CLAUDE.md 寫明專案名 + `pwd` 確認 |
| 3. 幽靈編輯 | 上下文溢位 | 手動修正錯誤檔案 | `/compact` + prompt 附完整路徑 |
| 4. 無限迴圈 | 只修症狀不修根因 | `Esc` 中斷 | prompt 引導先分析根因 |
| 5. 金鑰外洩 | 資安防護不足 | 立即輪替金鑰 | 環境變數 + `git diff` 檢查 |
| 6. 批次翻車 | 缺乏錯誤處理 | 依進度檔還原 | 分批 3 篇 + JSON 進度檔 |

這些翻車的共同點：**不是 Claude 不行，而是約束沒做到位**。下一篇專門談長任務裡最容易出事的上下文管理，教你如何避免「幽靈編輯」與規則遺忘。

---

## 系列導覽

- 目錄：[Claude Code 實戰進階 · 目錄](/zh-tw/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 下一篇：[上下文爆了怎麼辦：Claude Code 長任務生存指南](/zh-tw/2026/04/07/ai-tools/claude-code-pitfalls-context-management/)
