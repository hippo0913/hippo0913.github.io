---
title: 精讀官方文件：Scheduled Tasks - 依排程執行提示詞
date: 2026-03-27 14:40:00
updated: 2026-04-08 10:00:00
tags:
  - Claude Code
  - Hooks 與自動化
categories: [AI 工具系列]
series: claude-code
series_index: 28
description: 深入理解 Claude Code 的 Scheduled Tasks 功能，掌握 /loop 迴圈執行、一次性提醒、cron 排程工具的使用方式，以及抖動機制與過期策略等實戰細節。
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/zh-TW/scheduled-tasks
---

> hippo：Claude Code 裡藏著一顆「定時炸彈」——不是真的炸彈，而是一個輕量級的 cron 排程任務系統。你可以讓 Claude 每隔幾分鐘幫你檢查部署狀態，或在下午三點提醒你提交程式碼。本篇精讀自 [官方文件：Run prompts on a schedule](https://code.claude.com/docs/zh-TW/scheduled-tasks)。

---

## 一、這個功能是什麼

Scheduled Tasks 就是 Claude Code 內建的排程任務功能。如果你用過 Linux 的 crontab，理解起來完全沒壓力——本質上是同一回事：按照設定的時間間隔，自動執行一段提示詞。

幾個典型的使用情境：

- **輪詢部署狀態**：程式碼推上去了，不想乾等，讓 Claude 每 5 分鐘幫你看看 GitHub Actions 跑完了沒
- **追蹤 PR**：讓 Claude 定期檢查某個 PR 的 review 狀態
- **監看長時間建置**：跑一個耗時的編譯任務，讓 Claude 幫你盯著
- **設定一次性提醒**：下午 3 點有個會議，讓 Claude 提前提醒你

> **hippo 補充：** 如果你需要的是「部署失敗時通知我」這類情境，官方也推薦使用 [Channels](https://code.claude.com/docs/zh-TW/channels) 功能——你的 CI 可以直接把失敗資訊推播到會話中，不需要輪詢。輪詢較適合沒有主動推播能力的情境。

**關鍵限制：任務屬於會話範圍**。也就是說，任務存活在目前的 Claude Code 程序裡，你關閉終端機，任務就會消失。這跟傳統的 crontab 不一樣——crontab 是系統級的，重開機還在；GitHub Actions 的 schedule 觸發器也是持久化的。Scheduled Tasks 則是輕量級、會話內的臨時排程，定位更像是「我在專心工作時，順便讓 Claude 幫我盯著點」。

官方文件提供了三種排程方式的詳細比較表，一目了然：

| 特性 | Cloud | Desktop | `/loop` |
| --- | --- | --- | --- |
| 執行位置 | Anthropic 雲端 | 你的電腦 | 你的電腦 |
| 需要電腦開機 | 否 | 是 | 是 |
| 需要會話開啟 | 否 | 否 | 是 |
| 跨重啟持久化 | 是 | 是 | 否（會話範圍） |
| 存取本機檔案 | 否（全新 clone） | 是 | 是 |
| MCP 伺服器 | 每個任務獨立設定的連接器 | 設定檔與連接器 | 繼承目前會話 |
| 權限提示 | 否（自主執行） | 每個任務可個別設定 | 繼承目前會話 |
| 自訂排程 | 透過 CLI 的 `/schedule` | 是 | 是 |
| 最小間隔 | 1 小時 | 1 分鐘 | 1 分鐘 |

核心差異在於：Cloud 不需要你的電腦開著（在 Anthropic 雲端執行），Desktop 需要電腦開機但不需要會話開啟，`/loop` 則需要會話保持開啟。

<!-- more -->

---

## 二、官方教學精讀

### 2.1 使用 /loop 排程重複提示詞

`/loop` 是建立重複任務最快的方式。輸入一個選填的間隔與一段提示詞，Claude 就會在背景建立 cron 工作，同時你的會話仍可照常使用。

**三種寫法：**

```bash
# 写法一：前导间隔——间隔放在最前面
/loop 5m check if the deployment finished and tell me what happened

# 写法二：尾部 every 子句——间隔放在最后面
/loop check the build every 2 hours

# 写法三：省略间隔——默认每 10 分钟执行一次
/loop check the build status
```

Claude 會解析間隔、轉換為 cron 表達式，並確認執行頻率與任務 ID。

**間隔語法對照表：**

| 形式 | 範例 | 解析結果 |
| --- | --- | --- |
| 前置 Token | `/loop 30m check the build` | 每 30 分鐘 |
| 尾部 `every` 子句 | `/loop check the build every 2 hours` | 每 2 小時 |
| 無間隔 | `/loop check the build` | 預設每 10 分鐘 |

支援的單位：`s`（秒）、`m`（分鐘）、`h`（小時）、`d`（天）。秒數會無條件進位到最接近的分鐘，因為 cron 的最小粒度是一分鐘。如果間隔無法整除該時間單位（例如 `7m` 或 `90m`），Claude 會取最接近的整數間隔並告訴你它選了哪個值。

**循環執行其他指令或技能：**

```bash
# 每 20 分钟自动 review 一次指定 PR
/loop 20m /review-pr 1234
```

每次觸發時，Claude 會像你手動輸入 `/review-pr 1234` 一樣執行它。這對於重複執行已經打包好的工作流程特別方便。

### 2.2 設定一次性提醒

一次性提醒不需要 `/loop`，直接用自然語言描述即可。Claude 會建立一個單次觸發的任務，執行後自動刪除。

```bash
# 写法一：指定具体时间
remind me at 3pm to push the release branch

# 写法二：指定相对时间
in 45 minutes, check whether the integration tests passed
```

Claude 會用 cron 表達式把觸發時間固定到具體的分鐘與小時，然後告訴你何時會觸發。不必自己手寫 cron 表達式——直接說白話就行。

### 2.3 管理排程任務（CronCreate / CronList / CronDelete）

管理任務同樣很簡單，直接用自然語言即可：

```bash
# 查看当前所有计划任务
what scheduled tasks do I have?

# 取消某个任务（用描述性语言就行）
cancel the deploy check job
```

底層 Claude 會透過三個工具來管理任務，你也可以直接呼叫這些工具：

```bash
# 直接用 CronCreate 创建一个任务，精确控制 cron 表达式
# 每天早上 9:07 检查 CI 状态
CronCreate with cron: "7 9 * * *" prompt: "check CI status" recurring: true
```

**三個 cron 工具對照表：**

| 工具 | 用途 | 關鍵參數 |
| --- | --- | --- |
| `CronCreate` | 建立新任務 | 5 欄位 cron 表達式、提示詞、是否重複 |
| `CronList` | 列出所有任務 | 無參數，回傳任務 ID、排程、提示詞 |
| `CronDelete` | 取消任務 | 8 字元任務 ID |

每個任務都有一個 **8 字元的 ID**，傳給 `CronDelete` 即可取消任務。單一會話最多可同時保存 **50 個** 排程任務。

### 2.4 任務如何運作：觸發時機、抖動、時區與過期

這部分是理解 Scheduled Tasks 行為的關鍵。

**時區：** 所有時間皆使用你的本機時區（Local Timezone），而非 UTC。`0 9 * * *` 代表你所在時區的早上 9 點。

**抖動機制（Jitter）：** 為了避免所有 Claude Code 會話在同一時刻湧向 API，排程器會加上一個確定性的偏移量。這個偏移量由任務 ID 衍生，因此同一任務的偏移量始終相同。

**抖動行為對照表：**

| 任務類型 | 抖動規則 | 實際影響範例 |
| --- | --- | --- |
| 重複任務 | 最多延遲週期的 10%，上限 15 分鐘 | 每小時的任務可能在 `:00` 到 `:06` 之間任意時刻觸發 |
| 一次性任務（整點／半點） | 最多提前 90 秒 | 設為 3:00 的提醒可能在 2:58:30 就觸發 |
| 一次性任務（非整點非半點） | 不套用抖動 | 設為 3:07 的提醒會精準在 3:07 觸發 |

如果你需要精準時間，選一個不是 `:00` 或 `:30` 的分鐘數就行了，例如用 `3 9 * * *` 而非 `0 9 * * *`。

**七天過期：** 重複任務在建立後 **7 天** 會自動過期，過期時最後觸發一次便自我刪除。這是為了防止「忘記取消的迴圈」無限執行。如果需要更長週期的任務，請在過期前取消並重新建立，或改用 Cloud Scheduled Tasks 或 Desktop Scheduled Tasks。

### 2.5 Cron 表達式參考

`CronCreate` 接受標準 5 欄位 cron 表達式：`minute hour day-of-month month day-of-week`。

所有欄位皆支援萬用字元（`*`）、單一值（`5`）、步進值（`*/15`）、範圍（`1-5`）以及逗號清單（`1,15,30`）。

**Cron 表達式速查表：**

| 表達式 | 含義 |
| --- | --- |
| `*/5 * * * *` | 每 5 分鐘 |
| `0 * * * *` | 每小時整點 |
| `7 * * * *` | 每小時的第 7 分鐘 |
| `0 9 * * *` | 每天本機時間 9:00 |
| `0 9 * * 1-5` | 工作日本機時間 9:00 |
| `30 14 15 3 *` | 3 月 15 日本機時間 14:30 |

星期欄位中，`0` 或 `7` 表示週日，`6` 表示週六。

**不支援的語法：** `L`（最後一天）、`W`（最近工作日）、`?`（不指定）、名稱別名（`MON`、`JAN`）等擴充語法全部不支援，僅支援標準的 5 欄位數字表達式。

**一個容易踩的坑：** 當日期與星期同時受到限制時（例如 `0 9 15 * 1`，意思是「每月 15 號或每週一」），只要任一欄位符合就會觸發。這是 vixie-cron 的標準語意，並非 bug。

### 2.6 停用與限制

**停用方式：**

```bash
# 完全禁用 cron 调度器
export CLAUDE_CODE_DISABLE_CRON=1
```

設定後，cron 工具與 `/loop` 都會停用，已存在的任務也不會再觸發。

**三個固有限制：**

1. **僅在執行且閒置時觸發**：關閉終端機或結束會話後，所有任務都會消失
2. **不追趕錯過的觸發**：如果 Claude 在處理長任務時錯過了觸發時間，它會在閒置後補觸發一次，而不會把每個錯過的間隔逐一補發
3. **不跨重啟持久化**：重新啟動 Claude Code 會清除所有會話範圍的任務

如果你需要無人值守地持續執行，建議改用 Cloud Scheduled Tasks、GitHub Actions 的 `schedule` 觸發器，或 Desktop Scheduled Tasks。

---

## 三、hippo 的實戰經驗

> hippo：以下是我實際使用 Scheduled Tasks 時的真實經歷、踩過的坑與整理出的經驗。

### 情境一：輪詢 GitHub Actions 建置狀態

把程式碼推到 master 之後，我習慣用 `/loop` 幫我盯著建置：

```bash
/loop 5m check the latest GitHub Actions run on master and tell me if it succeeded or failed
```

這樣我就能繼續寫程式碼，Claude 每 5 分鐘會幫我查一次。建置成功或失敗時 Claude 會主動告知，建置完成後我再手動取消這個任務即可。

### 情境二：會議前提醒提交程式碼

下午有個會議，需要提前把程式碼推上去：

```bash
remind me 15 minutes before 3pm to commit and push my current changes
```

這種一次性提醒非常方便，說完就不用一直記在心上。

### 踩坑一：觸發延遲讓我困惑了好一陣子

有一次我設了每 1 分鐘檢查一次的任務，卻發現 Claude 有時過了好幾分鐘才回應。後來才搞懂——排程器是以低優先順序排進佇列的，如果你當下正在讓 Claude 做別的事（例如請它分析程式碼），排程任務會等到目前這一回合結束才觸發。這不是 bug，而是刻意設計的行為。如果你的任務頻率很高（例如每分鐘一次），而 Claude 經常在處理複雜請求，實際觸發間隔就會遠大於你的設定值。

### 踩坑二：忘記取消的迴圈任務不知不覺過期了

我曾設了一個每天檢查的任務，原本想讓它持續跑更久，結果後來發現任務已經不見了——重複任務會在 **7 天** 後自動過期。雖然 7 天已經比以前長了不少，但如果真的需要更長週期的排程，還是得用持久化方案。從那之後我的做法是：長期任務交給 GitHub Actions 的 schedule 觸發器，短期輪詢才用 `/loop`。

---

## 四、常見問題

**Q: `/loop` 設的任務在重啟 Claude Code 後還在嗎？**
A: 不在。所有任務都是會話範圍的，退出或重啟就會全部消失。需要持久化排程請改用 GitHub Actions 或 Cloud Scheduled Tasks。

**Q: 我需要精準時間觸發，該怎麼避免抖動？**
A: 避開整點（`:00`）與半點（`:30`）。改用 `3 9 * * *` 取代 `0 9 * * *`，一次性任務的抖動規則就不會套用。重複任務仍會有最多 10% 週期的延遲，但偏移量是固定的——同一個任務每次延遲都相同。

**Q: 一次最多能設幾個任務？**
A: 最多 50 個。對一般使用情境來說完全夠用。

**Q: 支援 cron 的 `L`（月底最後一天）和 `W`（最近工作日）語法嗎？**
A: 不支援。只支援標準 5 欄位數字 cron 表達式，包含萬用字元、單一值、步進值、範圍與逗號清單。`L`、`W`、`?`、`MON`、`JAN` 等擴充語法全部不支援。

**Q: 重複任務的「錯過不追趕」是什麼意思？**
A: 假設你設了每 5 分鐘檢查一次，但 Claude 正在處理一個耗時 20 分鐘的請求。這段期間原本應該觸發 4 次，但 Claude 只會在閒置後補觸發一次，不會連續觸發 4 次。

---

## 五、小結

Scheduled Tasks 是 Claude Code 會話內的輕量級排程任務系統——用 `/loop` 做重複輪詢，用自然語言設一次性提醒，用 `CronCreate/CronList/CronDelete` 精細管理。記住三個關鍵重點：任務是會話範圍的（退出即消失）、重複任務 7 天後自動過期、避開整點可繞過一次性抖動。若需要無人值守的持久化排程，請改用 GitHub Actions 或 Cloud Scheduled Tasks。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：法律與合規](/zh-tw/2026/03/02/ai-tools/official-docs/legal-and-compliance/)
- 下一篇：[Claude Code CLI 實戰速查手冊](/zh-tw/2026/04/03/ai-tools/claude-code-cli-cheatsheet/)

---

*本文精讀自 [Run prompts on a schedule](https://code.claude.com/docs/zh-TW/scheduled-tasks)*

*最後更新：2026-04-08*
