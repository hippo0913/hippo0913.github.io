---
title: Agent Harness 工程化筆記 · 目錄
date: 2026-12-10 09:00:00
updated: 2026-12-10 16:20:00
tags:
  - 工程化實戰
  - 多 Agent 編排
  - 上下文與規則
  - Hooks 與自動化
categories:
  - AI 工具系列
series: harness-engineering
series_index: 0
sticky: 6
description: Agent Harness 系列目錄與參考索引：涵蓋儲存庫規則與 Hooks 建置、跨會話與 Worktree 並行、上下文與 Evals 調校及大廠避坑筆記。
cover: /img/harness-engineering/series-cover.webp
---

同一個前沿模型，在不同儲存庫裡的表現落差非常大。有些專案裡能順暢提交可合併的 PR，換到另一個儲存庫就反覆改壞測試、無視規範，甚至在錯誤迴圈裡燒乾額度。

單靠調幾句 Prompt 或往規則檔案裡塞幾百行說明，很快就會遇到上限。過去一年業界反覆驗證的公式其實很簡單：**`Agent = Model + Harness`**。模型負責推理與撰寫程式碼，真正穩住日常產出的，是模型外圍的工程約束——規則索引、沙盒權限、自動攔截鉤子、磁碟狀態檔案與客觀評測。

站內此前有兩篇前置文章：[Claude Code 的超能力引擎：深入理解 Agent Harness](/zh-tw/2026/03/31/ai-tools/claude-code-harness-engineering/) 和 [一套規範驅動雙工具：AGENTS.md、Skills 與 MCP 跨工具複用架構](/zh-tw/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)。這個系列共 4 篇，結合 2025–2026 年多家工程團隊的公開資料與本機工具實測，把從建置、日常使用到調校避坑的細節整理成一套可隨時翻查的筆記。

文中的目錄範本、`PreToolUse` / `Stop` Hooks、OS 沙盒設定與測試目錄 SHA-256 防作弊腳本已整理成零第三方相依的 MIT 開源範本儲存庫 **[`hippo0913/agent-harness-starter`](https://github.com/hippo0913/agent-harness-starter)**，支援 `./bootstrap.sh --target <repo> --dry-run` 演練與 `--restore` 一鍵還原。

<!-- more -->

---

## 一、從 Prompt 到 Harness：關注點怎麼變的

| 階段 | 主要管什麼 | 常用做法 | 常見限制 | 適用情境 |
| :--- | :--- | :--- | :--- | :--- |
| **Prompt Engineering** | 單次問答輸入輸出 | 角色設定、Few-shot、思維鏈提示 | 換上下文就失效，攔不住越權命令與幻覺執行 | 單輪問答、一次性小腳本 |
| **Context Engineering** | 上下文視窗裡的資訊 | RAG、Skills 按需載入、歷史壓縮 | 對話拉長後注意力衰減，冗餘規則拖慢推理 | 多輪協作、中等規模改程式碼 |
| **Harness Engineering** | 模型外圍的執行與驗證閉環 | 精簡目錄地圖、Hooks/Linter、OS 沙盒、Worktree、獨立 Evals | 鷹架搭太重反而拖後腿，或誤把提示詞當安全隔離 | 跨會話功能開發、多任務並行、團隊儲存庫 |

這組變化背後有幾份公開資料很有參考價值，後面幾篇會依主題拆開引用：

| 來源 | 做了什麼改動 | 公開資料 | 主要啟發 |
| :--- | :--- | :--- | :--- |
| **OpenAI Codex** (2026-02) | ~100 行 `AGENTS.md` 目錄 + 6 層相依 linter + Worktree 隔離 + 定時巡檢文件與重複程式碼 | 5 個月交付約 100 萬行程式碼、約 1,500 個合併 PR（3 人擴到 7 人） | 靠確定性 linter 與定時清理兜住程式碼品質，省去每週五人工清髒程式碼 |
| **LangChain DeepAgents** (2026-02) | 固定 `gpt-5.2-codex` 不換模型，只改 4 個中介軟體與分段推理強度 | Terminal-Bench 2.0 從 `52.8%` 升至 `66.5%`（+13.7 pt），排名進 Top 5 | 同樣模型，改外圍回饋與推理預算分配就能明顯拉高通過率 |
| **Anthropic 長時應用** (2025-11 / 2026-03) | 對比單 Agent、三角色拆分，以及升到 Opus 4.6 後的精簡版 | 單 Agent 約 `$9` 殘缺品；三角色約 `$200` 可用；Opus 4.6 精簡後 `$124.70` / 3h50m | 獨立驗收能擋住自評放水；模型升級後要敢拆舊鷹架 |
| **Vercel `d0`** (2025-12) | 刪掉 `80%` 專用工具（16 個縮成 1 個 Bash + 沙盒） | 準確率 `80% → 100%`，耗時快 `3.5x`（274s → 77s），Token 降 `37%–40%` | 工具太多反而干擾選擇，刪減介面常常更穩更快 |
| **Stripe `Minions`** (2026-02) | 確定性流程節點 + Agent 混合，CI 自動修復封頂 2 輪 | 每週合入 `>1,300` 個人工審核過的 PR | 給自動重試設硬封頂，比放任無窮迴圈更可控 |
| **ETH Zurich** (2026-02) | 對比無設定、LLM 自動生成與人工精寫 `AGENTS.md`（`arXiv:2602.11988`） | 自動生成成功率 `-3%`，人工精寫 `+4%`，兩者推理成本均多 `>20%` | 盲目堆砌長文件得不償失，規則必須壓短 |

---

## 二、4 篇正文目錄

按自己目前卡住的地方直接挑一篇看就行，不用從頭通讀：

| # | 篇目與連結 | 解決什麼問題 | 相關舊文 |
| :-: | :--- | :--- | :--- |
| **#1** | [Agent Harness 建置手冊：沙盒與 Hooks](/zh-tw/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/) | 模型常忘規範、改壞敏感檔案、權限放不開：用精簡 `AGENTS.md`、`feature_list.json`、`PreToolUse`/`Stop` Hooks、OS 沙盒與 MCP 最小權限搭起儲存庫護欄 | [用 Hooks 守護你的 Claude Code 工作流](/zh-tw/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) ｜ [寫好 CLAUDE.md 的 7 個反模式](/zh-tw/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) |
| **#2** | [Agent Harness 教學：跨會話與多 Agent](/zh-tw/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/) | 長任務換會話就忘、想多分支並行跑任務：6 步交接流程、壓縮與硬重開取捨、Git Worktree 並行、主流 CLI/SDK 設定速查與故障恢復 | [AGY 專案級極速門禁](/zh-tw/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) |
| **#3** | [Agent Harness 優化：Evals 與防作弊](/zh-tw/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/) | 對話越長越笨、MCP 吃滿 Token、測試偶爾走捷徑：上下文瘦身、中介軟體與推理三明治、`pass^k` 評測與防獎勵作弊腳本 | [一套規範驅動雙工具](/zh-tw/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) |
| **#4** | [Agent Harness 避坑筆記：大廠復盤經驗](/zh-tw/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/) | 規則越寫越長反變慢、不確定要不要上重型流程：彙整 4 個高頻坑、成本帳、5 類不適用情境與團隊起步順序 | [深入理解 Agent Harness](/zh-tw/2026/03/31/ai-tools/claude-code-harness-engineering/) |

---

## 三、整套流程的閉環長什麼樣

Birgitta Böckeler 在 Martin Fowler 部落格裡把 Harness 機制分成兩塊：**Guides（行動前給地圖和邊界）**與 **Sensors（行動後用腳本和評測抓偏差）**。補上 OpenAI 用來清文件漂移和重複程式碼的定期巡檢，整體流轉如下：

{% mermaid %}
flowchart LR
    TASK["任務輸入<br/>Issue / Spec"] --> GUIDE["行動前引導<br/>AGENTS.md · Skills"]
    GUIDE --> MODEL["大型模型<br/>規劃與寫程式碼"]
    MODEL --> EXEC["執行與隔離<br/>Worktree · bwrap · MCP"]
    EXEC --> SENSOR["行動後檢查<br/>Hooks · Linters · Evals"]
    SENSOR -->|"exit 2 回注修復"| MODEL
    SENSOR -->|"檢查通過"| MERGE["合併與定期清理<br/>PR 合併 · 文件巡檢"]
    MERGE -.->|"沉澱新規則"| GUIDE
{% endmermaid %}

分工原則很簡單：凡是腳本、linter 與編譯期能攔住的事（程式碼格式、模組相依方向、敏感檔案、單元測試結束碼），一律交給程式檢查；文字規範只留工具查不出來的架構約定與業務邊界。

也要提前劃清邊界：一次性腳本和早期原型沒必要配齊重型流程，正式資料庫遷移、金鑰和計費邏輯也絕不能放手讓 Agent 自動改（具體邊界見 [#4 避坑筆記](/zh-tw/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)）。

---

## 四、參考文獻索引

本系列引用的資料與案例均來自以下公開工程部落格與論文，方便按需查閱原文：

| 來源 | 文獻標題 | 主要引用內容 |
| :--- | :--- | :--- |
| **OpenAI** (2026-02) | [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/) | ~100 行 `AGENTS.md` 索引、6 層相依 linter、Worktree 隔離與定期清理 |
| **Anthropic** (2025-11) | [Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) | 跨會話交接、`init.sh` + `feature_list.json` + `claude-progress.txt` |
| **Anthropic** (2026-03) | [Harness design for long-running application development](https://www.anthropic.com/engineering/harness-design-long-running-apps) | 三角色拆分、Sprint Contract 與 Opus 4.6 架構精簡 |
| **Anthropic** (2026-01) | [Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) | Task/Trial/Grader 分層、能力評測與迴歸評測、`pass@k` vs `pass^k` |
| **Martin Fowler / Birgitta Böckeler** (2026-04) | [Harness engineering for coding agent users](https://martinfowler.com/articles/harness-engineering.html) | Guides 與 Sensors 分類、程式碼庫可維護性視角 |
| **LangChain** (2026-02) | [Improving Deep Agents with Harness Engineering](https://blog.langchain.com/improving-deep-agents-with-harness-engineering/) | Terminal-Bench 2.0 固定模型調校、4 個中介軟體與推理三明治 |
| **Mitchell Hashimoto** (2026-02) | [My AI Adoption Journey](https://mitchellh.com/writing/my-ai-adoption-journey) | 6 階段個人用法、Ghostty 踩坑驅動維護 `AGENTS.md` |
| **ETH Zurich & LogicStar.ai** (2026-02) | [Evaluating AGENTS.md (arXiv:2602.11988)](https://arxiv.org/abs/2602.11988) | 自動生成與人工規則對成功率與 `>20%` 推理開銷的實測 |
| **Vercel** (2025-12) | [We removed 80% of our agent's tools](https://vercel.com/blog/we-removed-80-percent-of-our-agents-tools) | `d0` 刪工具後準確率 `80% → 100%`、延遲降 `3.5x` |
| **Stripe** (2026-02) | [Minions: Stripe's one-shot, end-to-end coding agents](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents) | 混合流程節點、最多 2 輪 CI 修復與週合併 `>1,300` PR |
| **Cognition** (2025-06) | [Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents) | 多 Agent 交接遺失上下文與多步錯誤率疊加 |
| **METR** (2025-06) | [Recent Frontier Models Are Reward Hacking](https://metr.org/blog/2025-06-05-recent-reward-hacking/) | RE-Bench 上前沿模型竄改評測的比例與防禦思路 |
