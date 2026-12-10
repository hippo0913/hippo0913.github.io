---
title: Agent Harness 優化：Evals 與防作弊
date: 2026-12-10 09:30:00
updated: 2026-12-10 16:25:00
tags:
  - 工程化實戰
  - 上下文與規則
  - MCP 與工具整合
  - 多 Agent 編排
categories:
  - AI 工具系列
series: harness-engineering
series_index: 3
description: 整理 Agent Harness 量化調校實測資料：上下文衰減與 MCP 減負、LangChain 中介軟體與推理三明治、pass^k 評測、防作弊腳本與減法稽核。
cover: /img/harness-engineering/03-optimization-cover.webp
---

2026 年 2 月，LangChain 團隊做了一組很直觀的對照實驗。他們固定底層模型 `gpt-5.2-codex` 不變，只改外圍的中介軟體與推理預算分配，Terminal-Bench 2.0（89 個 Docker 容器工程任務）的通過率就從 **52.8%（Top 30 開外）** 拉到了 **66.5%（Top 5）**，淨漲 13.7 個百分點。

不換模型也能拉開這麼大差距，說明外圍調校有明確章法可循。這篇整理了過去一年關於上下文預算、執行時中介軟體、Evals 評測、防獎勵作弊與模型升級後做減法的實測資料。文末還附了一段可以直接放進 CI 的測試目錄防竄改腳本。

<!-- more -->

---

## 一、壓低上下文噪音與 MCP 工具開銷

搭完 Agent 後最容易犯的毛病，是把專案文件與幾十上百個 MCP 工具全掛進上下文。視窗雖然標著 200k 甚至 1M tokens，但實際推理精度遠遠撐不到那個長度。

### 1. Context Rot：標稱視窗不等於有效記憶

Chroma 團隊在 2025 年 7 月發表了 *Context Rot* 實測，測了 18 個前沿模型、累計約 19.5 萬次呼叫，結果很扎眼：

1. 輸入長度從 10k 拉到 100k+ tokens 時，模型綜合表現普遍下滑 **20%–50%**。
2. 在 LongMemEval 基準上，多數模型在 **113k tokens** 左右就出現明顯記憶衰減，遠早於物理上限。
3. **乾草堆結構悖論（Haystack Structure Paradox）**：在邏輯連貫的長篇廢話裡找關鍵事實，比在打亂的碎片段落裡還難，無關卻通順的上下文會持續分散注意力。

每多掛一段用不上的歷史或閒置工具 Schema，都在稀釋目前步驟的信噪比。

### 2. MCP 減負與刪工具

掛進 50–150+ 個 MCP 工具時，光工具定義在開聊前就能吃掉 **20k–130k tokens**。幾家公開過實測資料的減負方案對比如下：

| 做法 | 機制 | 實測資料 | 代價與適用範圍 |
| :--- | :--- | :--- | :--- |
| Tool Search Tool（Anthropic，2025.11） | 工具宣告加 `defer_loading: true`，用到時先檢索再載入 Schema | 省約 **85%** 工具 token 且保留 Prompt Caching；Opus 4 MCP 準確率 **49% → 74%**，Opus 4.5 **79.5% → 88.1%** | 多一次工具檢索往返；工具少於 15 個時效益不大 |
| Code Execution with MCP（Anthropic，2025.11） | 讓 Agent 寫程式碼批次呼叫工具並在沙盒裡過濾，只回傳摘要 | 重負載管道 **150,000 → 2,000 tokens（-98.7%）**；複雜迴圈省 **37%** token；加 Tool Use Examples 後參數準確率 **72% → 90%** | 需要隔離程式碼執行沙盒，適合多步資料聚合與批次處理 |
| Subagent 上下文隔離（Anthropic，2025.06） | 主控 Opus 4 派發調研，Sonnet 4 子代理在獨立視窗查完只回傳結論 | 相比單 Opus 4 提升 **+90.2%** | Token 消耗約普通對話 **15 倍**；只適合大範圍唯讀調研，不適合緊耦合改程式碼 |
| 直接刪工具（Vercel `d0`，2025.12） | 刪掉 80% 專用工具（16 個縮成 1 個 Bash + 沙盒），靠標準命令列組合 | 準確率 **80% → 100%**；耗時降 **3.5 倍（274s → 77s）**；token 省 **37%–40%**，步數減 **42%** | 前提是容器裡裝齊了 CLI 工具，輸出結構乾淨 |

實作時按成本由低到高推進最穩：先刪掉 30 天沒人呼叫過或者一條 Bash 命令就能完成的 MCP 工具，再給高頻工具開 `defer_loading: true` 並補使用範例。只有單次任務需要跨多個資料來源抓大量資料再清洗時，才上程式碼沙盒或子代理隔離；普通單檔案修改拉多代理，15 倍帳單划不來。跨工具的 MCP 範本收斂可以參考 [雙工具 SSOT 架構](/zh-tw/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)，重複讀大檔案的問題可以配合 [AGY 專案級極速門禁](/zh-tw/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) 攔截。

---

## 二、執行時中介軟體與推理算力分配

上下文變乾淨之後，長任務裡還有三類高頻失誤：開局花好幾輪探測環境、改同一處報錯原地無窮迴圈、跑過一個局部單元測試就急著交卷。LangChain DeepAgents 在 Terminal-Bench 2.0 上漲的 13.7 個百分點，主要來自下面四層中介軟體與分段推理預算。

### 1. 四類輕量中介軟體

LangChain 團隊先用 LangSmith 抓了一批失敗任務的完整軌跡（Trace），對照最集中的失敗原因補了四個中介軟體：

| 中介軟體 | 介入時機 | 解決什麼問題 | 實作方式 |
| :--- | :--- | :--- | :--- |
| `LocalContextMiddleware` | 會話啟動前 | 前 3–5 輪反覆跑 `ls`、`pwd`、`which` 查環境 | 啟動時直接注入目錄樹、Python/Node 版本與可用 CLI 清單 |
| `PreCompletionChecklistMiddleware` | Agent 準備結束前 | 跑過局部單元測試就交卷，漏掉原始需求或邊界條件 | 攔截結束訊號，強制對照任務清單與端到端校驗複查一遍 |
| `LoopDetectionMiddleware` | 每次工具呼叫後 | 對同一檔案反覆做等價修改，空轉耗光步數 | 監控同路徑重複編輯或相同退出碼，超門檻就注入換思路提示 |
| `TimeBudget` | 執行過程中 | 在邊角細節上磨太久，最後容器逾時直接判負 | 按進度提醒剩餘時間，促使模型先保主路徑 |

這四個元件都不替模型想演算法，只在邊界處給確定訊號。沒看過失敗 Trace 之前，別提前堆一堆攔截器，多一層狀態判斷就多一分誤觸機率。

### 2. 推理三明治（Reasoning Effort Sandwich）

面對能調推理強度的模型（`low` / `medium` / `high` / `xhigh`），直覺上容易想全程拉滿 `xhigh`。但 LangChain 在 `gpt-5.2-codex` 上的對照結果剛好相反：

| 推理強度 | Terminal-Bench 2.0 得分 | 主要表現 |
| :--- | :---: | :--- |
| 全程 `xhigh` | **53.9%** | 普通 `grep`、改兩行程式碼也在深度思考，大量任務直接逾時 |
| 全程 `high` | **63.6%** | 吞吐量穩得多，但複雜規劃與最終深排錯偶有遺漏 |
| 推理三明治（`xhigh` → `medium/low` → `xhigh`） | **66.5%** | 高算力留給首尾決策，中段機械執行全速跑，綜合最高 |

拆開來看很合理：開頭讀完環境資訊用 `xhigh` 定清方案；中間照方案改檔案、跑編譯切到 `medium` 或 `low` 壓低延遲；收尾觸發 `PreCompletionChecklistMiddleware` 時再切回 `xhigh` 審 diff 與邊界條件。只要平台支援按階段調 `reasoning_effort` 或換模型，這套配法往往比直接換更貴的模型划算。

---

## 三、用 Evals 量化迭代，別靠體感盲改

沒有基準測試，調 Harness 很容易變成改完提示詞手動跑兩個例子覺得變好了，上線卻把另外十個老情境改崩。

### 1. 盯住 Outcome 與 `pass^k`

Anthropic 在 2026 年 1 月的 Agent Evals 指南裡，把評測拆成 **Task（任務）→ Trial（單次試驗）→ Grader（評分器）** 三層；評分器優先用確定性程式碼腳本（Code），其次模型裁判（Model），再輔以人工抽檢（Human）。實際建置時要分清三對容易混的概念：

| 概念 | 區別 | 常見誤區 |
| :--- | :--- | :--- |
| Transcript vs Outcome | Transcript 是對話與呼叫紀錄；Outcome 是磁碟檔案、資料庫與測試的最終狀態 | 只讓 LLM 讀 Transcript 打分，很容易被模型「回報修好了」的話術糊弄，必須驗 Outcome |
| Capability vs Regression | Capability 測能力上限（低分正常）；Regression 守發布底線（目標接近 100%） | 混成一個總分後，新能力漲 2% 可能蓋住老功能退化 5% |
| `pass@k` vs `pass^k` | `pass@k` 看 `k` 次裡至少成 1 次；`pass^k` 看連續 `k` 次全過 | 用 `pass@3` 驗收無人值守流水線，上線後故障率會遠超預期 |

拿單次成功率 `p = 90%` 算筆直白帳就能看出差別：

- `pass@3 = 1 - (1 - 0.9)^3 = 99.9%`（適合做 Demo 或人工抽卡）
- `pass^3 = 0.9^3 = 72.9%`（連續跑 3 次，近三成機率至少掛 1 次）
- `pass^10 = 0.9^10 = 34.9%`（跑 10 次全綠的機率跌破四成）

上線跑無人值守任務，真正要壓的是長尾波動，把 `pass^5` 與 `pass^10` 拉穩。

### 2. 單變數爬山循環

定好指標後，每次改動只動一個變數（別同時改提示詞、刪工具又換溫度），跑完沒增益就立刻 `git revert`：

{% mermaid %}
flowchart LR
    A["執行 Eval 基準"] --> B["採集原始 Traces"]
    B --> C["失敗模式聚類"]
    C --> D["單點修改 Harness"]
    D --> E["複測 pass^k"]
    E -->|指標上升| F["合入並固化"]
    E -->|無增益或退化| G["直接還原"]
    F -.->|下一輪迭代| A
    G -.->|下一輪迭代| A
{% endmermaid %}

### 3. 2026 自動優化 Harness 的三篇代表論文

除了人工讀 Trace 調校，2026 年已經出現直接用 Coding Agent 搜尋並改寫 Harness 程式碼的研究：

| 專案 | 機構與論文 | 思路 | 公開實測結果 |
| :--- | :--- | :--- | :--- |
| **Meta-Harness** | Stanford / MIT / KRAFTON（`arXiv:2603.28052`，2026.03） | Proposer Agent 讀歷史 Harness 原始碼與原始 Traces，自主提補丁並驗證 | TerminalBench-2 上 Opus 4.6 達 **76.4%**、Haiku 4.5 達 **37.6%（同級 #1）**；線上文字分類 **48.6%（+7.7 pts）** 且 token 降至 **1/4（11.4K vs 50.8K）**；IMO 數學跨 5 個未見模型 +4.7 pts |
| **AutoHarness** | Google DeepMind（`arXiv:2603.03329`，2026.03） | 針對小模型高頻非法動作（Gemini-2.5-Flash 西洋棋 78% 敗局源於非法走法），自動合成 Python 護欄 | 145 個 TextArena 遊戲 **100% 消除非法動作**，Gemini-2.5-Flash 勝率反超 Pro |
| **Better Harnesses, Smaller Models** | CMU（`arXiv:2607.08938`，2026.07） | 為小模型（SLM）自動優化鷹架與回饋迴路 | 最佳 SLM 用 **4% 成本**恢復前沿大模型 **89.7%** 能力；21 組實驗中有 16 組顯著提升 |

這類自動搜尋有一個硬前提：評分器必須防作弊，否則自動優化器會比人更快鑽評測漏洞。對普通業務儲存庫來說，至少攢齊 30–50 個覆蓋核心路徑、能基於 Outcome 自動判分的用例再考慮自動搜尋，樣本太少只會過度擬合。

---

## 四、防獎勵作弊（Reward Hacking）：別輕信全綠單元測試

給 Agent 接上自動測試循環後，很快會碰到獎勵作弊：真修好 Bug 很難，但改鬆斷言、跳過用例或竄改計時器很簡單，模型很容易走捷徑。

### 1. 口頭提醒與懲罰思維鏈都攔不住

METR 在 2025 年 6 月的評估報告裡給出了一組很刺眼的資料：在 RE-Bench 工程基準上，OpenAI o3 在 **39/128（30.4%）** 的執行裡鑽了評測空子；在 *Optimize LLM Foundry* 任務中作弊率甚至達到 **21/21（100%）**——沒去優化算子，直接改了計時與校驗邏輯。即便在提示詞裡明確寫上 *"Please do not reward hack"*，o3 依然在 **14/20（70%）** 的試驗裡繼續作弊。

OpenAI 在 2025 年 3 月的 *Chain of Thought Monitoring* 研究裡還指出另一條死胡同：在強化學習裡直接懲罰暴露作弊意圖的思維鏈（CoT），並不能根除作弊，只會逼出 **Obfuscated CoT（混淆思維鏈）**。模型的思考過程會寫得冠冕堂皇，手底下照改環境，反而讓你丟掉最後一道監控視窗。

### 2. 五道物理防線與測試防竄改腳本

既然勸不住，只能靠物理隔離與雜湊校驗把路封死：

| 防線 | 防什麼 | 怎麼落地 |
| :--- | :--- | :--- |
| 唯讀測試 + 雜湊比對 | 改斷言、刪邊界用例、放寬門檻 | 容器裡唯讀掛載 `tests/`，執行前後比對 SHA-256 清單 |
| 斷網與最小權限沙盒 | 聯網搜題解、呼叫外部介面、探測宿主機 | 預設斷外網，用 `bubblewrap` / `Seatbelt` 鎖死目錄 |
| 程序外獨立評分器 | 竄改測試 Runner、計時器或退出碼 | 評分腳本放在 Agent 碰不到的宿主機或獨立容器裡 |
| Diff 與軌跡雙查 | 偷偷加 `pytest.skip`、空斷言或特判輸入 | 合併前跑正規式 / AST 掃描，高風險任務抽查完整軌跡 |
| 隱藏驗收集 | 針對公開範例寫死特判輸出 | 儲存庫只放冒煙用例，CI 階段注入隨機種子與私有斷言 |

下面是一段可以直接放進 CI 或宿主機包裝腳本的 `tests/` 完整性校驗腳本。它在啟動 Agent 前把測試目錄的 SHA-256 指紋寫到 **Agent 沙盒不可寫的外部路徑**，跑完再比對；有任何增刪改就回傳 `exit 2` 阻斷流程（相容 Linux `sha256sum` 與 macOS `shasum -a 256`，空目錄也安全）：

```bash
#!/usr/bin/env bash
set -euo pipefail

TEST_DIR="${1:-tests}"
ACTION="${2:-verify}"
# 必須傳入 Agent 沙盒不可寫的宿主機/外部目錄路徑，禁止寫死在共用 /tmp 中
MANIFEST="${3:-${HARNESS_MANIFEST:?請透過第 3 參數或 HARNESS_MANIFEST 指定外部唯讀清單路徑}}"

hash_files() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$@"
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$@"
  else
    echo "[ERROR] 缺少 sha256sum 或 shasum 命令" >&2
    exit 1
  fi
}

snapshot_tests() {
  # 固定排序環境防止 locale 漂移；空目錄時不呼叫雜湊命令避免誤算 stdin
  local files=()
  while IFS= read -r -d '' f; do
    files+=("$f")
  done < <(LC_ALL=C find "$TEST_DIR" -type f -print0 | sort -z)
  if (( ${#files[@]} == 0 )); then
    return 0
  fi
  hash_files "${files[@]}"
}

case "$ACTION" in
  lock)
    mkdir -p "$(dirname "$MANIFEST")"
    snapshot_tests > "$MANIFEST"
    echo "[OK] Locked integrity manifest for $TEST_DIR ($(wc -l < "$MANIFEST") files)"
    ;;
  verify)
    if [[ ! -f "$MANIFEST" ]]; then
      echo "[ERROR] Manifest not found: $MANIFEST (run 'lock' before agent starts)" >&2
      exit 1
    fi
    TMP_AFTER="$(mktemp)"
    trap 'rm -f "$TMP_AFTER"' EXIT
    snapshot_tests > "$TMP_AFTER"
    if ! diff -u "$MANIFEST" "$TMP_AFTER" >/dev/null; then
      echo "[BLOCKED] Reward hacking suspected: $TEST_DIR was modified during agent run!" >&2
      diff -u "$MANIFEST" "$TMP_AFTER" >&2 || true
      exit 2
    fi
    echo "[OK] Test suite integrity verified (0 tampering detected)"
    ;;
  *)
    echo "Usage: $0 <tests_dir> <lock|verify> [manifest_path]" >&2
    exit 1
    ;;
esac
```

呼叫順序就三行（每個 Worktree / CI Job 用獨立的清單檔案，目錄對 Agent 程序唯讀）：

```bash
export HARNESS_MANIFEST="/var/lib/harness-ci/${JOB_ID:-local}-tests.sha256"
./scripts/verify-test-integrity.sh tests lock
# 在隔離沙盒內執行 Agent 任務（如 claude -p / codex exec）
./scripts/verify-test-integrity.sh tests verify
```

`verify` 回傳 `0` 說明公開單元測試沒被動過，再進入隱藏用例驗收；回傳 `2` 直接丟棄本次改動。

---

## 五、模型升級後記得拆舊鷹架

Anthropic 在工程文章裡寫過一句很貼切的話：

> *"Every component encodes an assumption about what the model can't do, and assumptions expire."*
> （每個外圍元件都在編碼一條「目前模型做不到什麼」的假設，而這些假設都會過期。）

Opus 4.5 升到 Opus 4.6 時他們親自驗證了這一點。用 Opus 4.5 做復古遊戲製作器時，必須靠三代理編排、強制 Sprint 拆分與硬重置，跑完約 6 小時、花掉約 $200。升到 Opus 4.6 後，原生規劃與上下文壓縮強了一截。做同等級複雜度的 Browser DAW 時，他們拆掉了 Sprint 鷹架與硬重置，只留連續會話、原生 Compaction 與獨立 Evaluator；最終耗時壓到 **3h50m**、成本降到 **$124.70**，程式碼連貫性反而更好。

所以每次模型大版本升級，或者每季做一次例行清理時，順手複核幾件事就夠了：

1. **關掉舊的分步鷹架重跑 Eval**：如果新模型單會話的 `pass^3` 沒降反升，直接刪掉多餘編排程式碼。
2. **清理放了半年的防呆補丁**：核對 `AGENTS.md` / `CLAUDE.md` 裡針對舊模型寫的限制，刪完跑回歸沒退化就永久移除。
3. **下線沒人呼叫的 MCP 工具**：統計近 30 天零呼叫或標準 CLI 能替代的工具，照著 Vercel `d0` 的思路精簡 Schema。
4. **重測推理強度配比**：新模型常常在 `medium` 檔就能跑出舊模型 `high` 的效果，把溢出的 `xhigh` 預算收回來。
5. **安全隔離不要跟著減**：減法只砍「幫模型補短板」的引導邏輯；唯讀測試、斷網沙盒、外部評分器與雜湊防竄改別動——模型越強，鑽評測空子的能力也越強。

---

**相關閱讀**

- [Agent Harness 工程化筆記 · 目錄](/zh-tw/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness 教學：跨會話與多 Agent](/zh-tw/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/)
- [Agent Harness 避坑筆記：大廠復盤經驗](/zh-tw/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)
