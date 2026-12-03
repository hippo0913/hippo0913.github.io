---
title: Claude Code 的超能力引擎：深入理解 Agent Harness
date: 2026-03-31 10:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - 多 Agent 編排
categories: [AI 工具系列]
series: claude-code
series_index: 32
description: 2026 年被稱為「Agent Harness 元年」。Harness 是包裹在 AI 模型外層的鷹架，能把一個只會聊天的 LLM 變成能持續、可靠地完成複雜程式開發任務的工作系統。本文深入解析 Anthropic 官方的 Harness 設計哲學與實戰案例。
cover: /img/covers/claude-extensions.webp
---

如果你用過 Claude Code，你一定遇過這種情況：模型明明很聰明，但在長任務中卻頻繁翻車——做到一半忘了目標、自己宣布「完成了」但其實沒做完、改了 A 功能卻把 B 功能弄壞了。

問題往往不在模型本身，而在包裹它的那層「鷹架」——**Harness**。

2026 年 3 月，Anthropic 連發兩篇工程部落格文章，社群 82K Star 的 ECC 專案也把定位從「設定套件」改為「Agent Harness 效能最佳化系統」。整個業界正在形成共識：**Harness Engineering 是 Agentic Coding 的核心競爭力。**

這篇文章帶你深入理解 Harness 是什麼、由哪些元件構成，以及 Anthropic 官方如何用它讓 Claude 獨立跑完 6 小時的程式開發任務。

---

<!-- more -->

## 一句話定義

**Harness 就是包裹在 AI 模型外層的執行環境——它把一個只會聊天的 LLM，變成一個能持續、可靠地完成複雜程式開發任務的工作系統。**

核心公式：

```text
编码智能体 = AI 模型 + Harness（脚手架/运行环境）
```

打個比方：LLM 就像一位極其聰明卻容易失憶的工程師，每次醒來都不記得之前做過什麼。Harness 就是幫他準備好的工作臺、專案管理工具、交接文件與檢查清單——讓他能持續推進工作而不翻車。

很多人會問：「這不就是提示詞工程嗎？」不是。Harness 是**上下文工程（Context Engineering）**的子集。提示詞工程解決的是「怎麼和模型說話」，上下文工程解決的則是「模型在什麼環境下工作」——包含它能呼叫哪些工具、什麼時候載入什麼知識、如何驗證自己的產出。

## Harness 的六大元件

一個完整的 Harness 由六個設定面向組成：

| 元件 | 作用 | 對應你專案中的內容 |
|------|------|-------------------|
| **CLAUDE.md** | 專案級指令注入，每次啟動自動讀取 | 程式碼規範、目錄結構、常用指令 |
| **MCP Servers** | 擴充 Agent 的工具能力 | Playwright（瀏覽器）、Linear（專案管理） |
| **Skills** | 可重用的知識模組，依需求載入 | 前端設計技能、程式碼審查技能 |
| **Sub-agents** | 在獨立上下文中執行子任務 | Explore Agent、Plan Agent |
| **Hooks** | 事件驅動的自動化流程 | 建置驗證、程式碼格式化、通知 |
| **Back-pressure** | 讓 Agent 能自我驗證工作品質 | 單元測試、型別檢查、覆蓋率 |

理解這六個元件後，有兩個關鍵觀念必須牢記在心：

**1. 漸進式揭露（Progressive Disclosure）**

不要一次性把所有知識塞進系統提示詞，只在 Agent 需要時才載入對應的知識。例如 Skills 的設計哲學就是——Agent 預設並不知道這個技能存在，只有遇到相關任務時才啟用並載入 `SKILL.md`。

**2. 上下文視窗是稀缺資源**

Chroma 的研究證實了：模型在長上下文下的表現會下降。每一個無關的工具描述、每一筆通過的測試案例輸出，全都是干擾。Anthropic 甚至專門推出了 MCP 工具搜尋功能，用來解決「連接太多 MCP 導致上下文爆炸」的問題。

## Anthropic 官方的 Harness 實戰

Anthropic 的兩篇工程部落格文章展示了 Harness 的兩個演進階段。

### 階段一：雙 Agent 架構

第一個要解決的問題是：如何讓 Claude 跨越數個上下文視窗，持續完成一個完整應用程式？

答案是兩個專職 Agent：

| 角色 | 職責 |
|------|------|
| **Initializer Agent** | 只在第一次執行，將需求拆解為 200+ 個具體功能項目，建立專案結構與 `init.sh` |
| **Coding Agent** | 之後每次執行，讀取進度檔案 → 挑選一個功能 → 實作它 → 寫 git commit → 留下進度筆記 |

功能清單採用 JSON 而非 Markdown 儲存，因為模型較不容易誤改 JSON 檔案：

```json
{
  "category": "functional",
  "description": "新建聊天按钮创建新的对话",
  "steps": [
    "导航到主界面",
    "点击「新建聊天」按钮",
    "验证新对话已创建",
    "检查聊天区域显示欢迎状态"
  ],
  "passes": false
}
```

每次 Coding Agent 上工的流程如下：

```bash
# 1. 先搞清楚自己在哪
pwd

# 2. 读交接文档和 git 日志
cat claude-progress.txt
git log --oneline -20

# 3. 读特性列表，选一个没做的
cat feature_list.json

# 4. 启动开发服务器，验证基本功能没被搞坏
bash init.sh

# 5. 实现一个特性，测试通过后改 passes: false → true
```

這個看似簡單的架構解決了三個核心問題：
- Agent 想一次做完所有事情導致上下文爆炸 → 強制一次只做一個功能
- 新的 Session 不知道之前做了什麼 → 透過進度檔案 + git 日誌完成交接
- Agent 自己宣稱「做完了」但其實沒做完 → 透過功能清單 + 端對端測試強制驗證

### 階段二：受 GAN 啟發的三 Agent 架構

第二個演進借鏡了生成對抗網路（GAN）的思路。核心洞察是：**讓模型評價自己的工作，它會不自覺地放水。** 解法是把「實作」和「評估」交給不同的 Agent。

```text
用户一句话需求
    ↓
Planner（规划器）→ 展开为完整产品规格
    ↓
Generator（生成器）→ 一个特性一个特性地实现
    ↓
Evaluator（评估器）→ 用 Playwright 实际操作应用，逐项打分
    ↓ 不通过则反馈给 Generator 迭代
```

實測資料非常有說服力。以「2D 復古遊戲製作器」為例：

| 方案 | 耗時 | 成本 | 結果 |
|------|------|------|------|
| 單一 Agent | 20 分鐘 | $9 | 介面做出來了，但遊戲核心功能完全壞掉 |
| 三 Agent Harness | 6 小時 | $200 | 完整可用的應用程式，包含 AI 輔助功能 |

再看一個更複雜的案例——瀏覽器內建 DAW（數位音訊工作站）：

| 階段 | 耗時 | 成本 |
|------|------|------|
| 規劃 | 4.7 分鐘 | $0.46 |
| 建置（第 1 輪） | 2 小時 7 分 | $71.08 |
| QA（第 1 輪） | 8.8 分鐘 | $3.24 |
| 建置（第 2 輪） | 1 小時 2 分 | $36.89 |
| QA（第 2 輪） | 6.8 分鐘 | $3.09 |
| 建置 + QA（第 3 輪） | 20.5 分鐘 | $9.94 |
| **總計** | **3 小時 50 分** | **$124.70** |

QA Agent 能精準找出類似這樣的 Bug：

> 「矩形填滿工具只拖曳了起點與終點的 tile，沒有填滿整個區域」
> 「路由定義順序導致 `reorder` 被誤比對為 frame_id，回傳 422 錯誤」

這些都是從程式碼層面很難發現、但使用者一操作就會踩到的問題。

## 實戰經驗：什麼有效，什麼無效

HumanLayer 團隊花了數個月在真實企業級專案中驗證 Harness 設計，歸納出幾條血淚經驗。

### 有效的做法

- **從簡單開始**：等 Agent 真正失敗了才補設定，不要預先設計「完美」的 Harness
- **Subagent 用於上下文隔離，而非角色扮演**：「前端工程師 Agent」不如「執行特定任務的乾淨小視窗 Agent」
- **成功時靜默，失敗時才輸出**：4000 行通過測試的輸出會淹沒上下文，只顯示錯誤訊息即可
- **用 CLI 取代多餘的 MCP**：GitHub、Docker 這類工具模型在訓練資料裡早就看過了，直接下 shell 指令比裝 MCP 更有效率
- **成本控制**：父會話用 Opus 做規劃調度，子代理用 Sonnet/Haiku 負責執行

### 無效的做法

- **一次性設計「完美」設定**：Harness 是迭代演進的產物，不是憑空設計出來的
- **安裝幾十個 MCP Server「以防萬一」**：每個工具描述都會吃掉上下文，用不到時反而成了干擾
- **用 LLM 自動產生 CLAUDE.md**：ETH Zurich 的研究（測試了 138 個 agentfile）證實，LLM 產生的指令檔案反而會讓效能下降 20%+
- **每次都跑完整測試套件**：太慢、太長、太吵，只跑相關子集就夠了

## 你已經在用 Harness 了

讀完上面的內容，你可能覺得 Harness 是什麼高深的概念。但實際上，只要你在用 Claude Code，你**已經建置了一個 Harness**。

看看你的專案：
- `CLAUDE.md` 裡的程式碼規範與指令清單 → 專案級指令注入
- `.claude/settings.json` 裡的 Hooks → 自動化控制流程
- 通知腳本（飛書、桌面通知）→ 外部整合
- 建置驗證 Hook → Back-pressure 機制

Mitchell Hashimoto（HashiCorp 共同創辦人）對 Harness Engineering 的定義非常精闢：

> 每當你發現 Agent 犯了一個錯，你就花時間設計一個方案，讓它再也不會犯同樣的錯。

下次遇到 Claude Code 表現不如預期時，先別急著怪模型——**檢查看看你的 Harness**。

## 總結

Anthropic 在文章最後說了一句很值得細細品味的話：

> 「隨著模型持續進步，有趣的 Harness 組合不會縮小，只會移動。而 AI 工程師的工作，就是持續找到下一個新的組合。」

這意味著：模型越強，你能透過 Harness 讓它完成的事情就越複雜。Harness 不是模型不夠強時的「拐杖」，而是釋放模型潛力的「引擎」。

如果你剛接觸 Claude Code，先把 `CLAUDE.md` 寫好（保持簡潔，60 行以內就夠了），再加上一兩個解決實際痛點的 Hook——這就是一個相當不錯的 Harness 起點。

---

## 相關文章

- [系列索引：Claude Code 從入門到上手](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- [如何用好 Claude Code：我的最佳實踐總結](/zh-tw/2026/03/12/ai-tools/claude-code-best-practice/)
- [Claude Code Hooks 實戰：任務完成自動通知](/zh-tw/2026/03/25/ai-tools/claude-code-hooks-practice/)
- [Claude Code Subagent 實戰：並行重寫 20 篇部落格文章](/zh-tw/2026/03/25/ai-tools/claude-code-subagent-practice/)
