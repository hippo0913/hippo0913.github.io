---
title: 一文搞懂 RAG：讓 AI 擁有「記憶外掛」的技術原理
date: 2026-04-07 14:05:00
updated: 2026-11-30 21:35:00
tags:
  - 上下文與規則
  - 工程化實戰
categories:
  - AI 工具系列
series: claude-code-advanced
series_index: 11
description: RAG（檢索增強生成）是讓大型語言模型在回答前先「查資料」的技術。本文參考 Anthropic 官方 Cookbook，拆解 RAG 原理、最小實作、Contextual Retrieval 最佳化，並對比為什麼 Claude Code 更偏向 grep/glob + 上下文工程。
cover: /img/covers/claude-workflow.webp
source_url: https://platform.claude.com/cookbook/capabilities-retrieval-augmented-generation-guide
---

> 💬 hippo：RAG 是 2024 年以來 AI 應用層最熱門的技術之一。它解決的核心問題很簡單——讓大型語言模型回答問題時「有據可依」，而不是憑記憶胡謅。本文參考 Anthropic 官方 Cookbook 的 RAG 指南，帶你從原理到實作一次搞懂。

---

## 一、為什麼需要 RAG

大型語言模型很強，但有三個硬傷：

1. **知識截止**：訓練資料有截止日期，2024 年發生的事它不知道
2. **幻覺（Hallucination）**：不確定的時候會一本正經地編造答案
3. **無法存取私有資料**：你公司的內部文件、資料庫，它一個字都看不到

RAG（Retrieval-Augmented Generation，檢索增強生成）就是用來解決這三個問題的。思路很直覺：**不讓模型靠記憶回答，而是先讓它查資料，再根據資料回答**。

打個比方：大型語言模型直接回答問題 = 閉卷考試；加上 RAG = 開卷考試。開卷不一定答得更好，但至少不會憑空亂編。

<!-- more -->

---

## 二、RAG 是怎麼運作的

RAG 的工作流程分三步：**檢索 → 增強 → 生成**。

```text
使用者提問
  ↓
[1. 檢索 Retrieval]  把問題變成向量，在知識庫中找最相關的內容
  ↓
[2. 增強 Augmented]  把找到的內容塞進 prompt，作為上下文
  ↓
[3. 生成 Generation]  大型語言模型基於上下文生成回答
```

每一步涉及幾個核心概念，逐一解釋：

### 2.1 向量化（Embedding）

把一段文字轉換成一個數字陣列（向量），捕捉它的語意。意思相近的文字，向量距離就近；意思不同的，向量距離就遠。

例如「什麼是機器學習」和「ML 是什麼」這兩句話意思差不多，它們的向量在高維空間中距離很近；而「什麼是機器學習」和「今天中午吃什麼」的向量距離就很遠。

常用的 Embedding 模型有 OpenAI 的 `text-embedding-3-small`、Voyage AI 的 `voyage-3` 等。

### 2.2 向量資料庫

儲存和搜尋向量的專用資料庫。常見的有 Pinecone、Weaviate、Chroma、Milvus 等。它們的核心能力是**語意搜尋**——不是關鍵字比對，而是根據語意找出最相關的內容。

### 2.3 分塊（Chunking）

把長文件切成小段（通常幾百到一千 token），每段單獨向量化並儲存。為什麼？因為如果整份文件作為一個檢索單位，搜尋精準度會很低——使用者問的是某個具體問題，你需要回傳的是最相關的段落，而不是整份文件。

> 💬 hippo：分塊是 RAG 系統中最容易被忽略、但影響最大的環節。切得太大，檢索不夠精準；切得太小，上下文遺失。沒有萬用的最佳值，得根據文件類型和查詢模式持續調校。

---

## 三、一個最小 RAG 系統長什麼樣

參考 Anthropic Cookbook 的 Level 1 Basic RAG，用 Python + Anthropic SDK + Voyage AI 實作一個最小系統：

```python
import anthropic
import voyageai
import numpy as np

# 1. 準備知識庫（一堆文件片段）
documents = [
    "RAG 是 Retrieval-Augmented Generation 的縮寫。",
    "向量化（Embedding）把文字變成數字陣列，捕捉語意。",
    "分塊（Chunking）把長文件切成小段，便於精確檢索。",
    # ... 更多文件片段
]

# 2. 向量化並存入知識庫（文件側標註 input_type="document"）
vo = voyageai.Client()
doc_embeddings = np.asarray(
    vo.embed(documents, model="voyage-3", input_type="document").embeddings,
    dtype=np.float32,
)
# 顯式做 L2 正規化：只有單位向量的點積才嚴格等同於餘弦相似度
doc_embeddings = doc_embeddings / np.linalg.norm(doc_embeddings, axis=1, keepdims=True)

# 3. 檢索：把使用者問題也向量化，找最相似的文件
def retrieve(query, top_k=2):
    query_vec = np.asarray(
        vo.embed([query], model="voyage-3", input_type="query").embeddings[0],
        dtype=np.float32,
    )
    query_vec = query_vec / np.linalg.norm(query_vec)
    similarities = np.dot(doc_embeddings, query_vec)  # 單位向量點積 = 餘弦相似度
    top_indices = np.argsort(similarities)[-top_k:][::-1]
    return [documents[i] for i in top_indices]

# 4. 增強 + 生成：把檢索結果塞進 prompt，讓模型回答
client = anthropic.Anthropic()

def answer(query):
    contexts = retrieve(query)
    prompt = f"""基於以下參考資料回答問題。如果資料中沒有答案，說"我不確定"。

參考資料：
{chr(10).join(f'- {c}' for c in contexts)}

問題：{query}"""

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=1024,
        messages=[{"role": "user", "content": prompt}]
    )
    return response.content[0].text

# 試試看
print(answer("RAG 是什麼？"))
```

三個關鍵步驟的對應關係：

| 步驟 | 程式碼位置 | 做了什麼 |
|------|------------|----------|
| 檢索 | `retrieve()` 函式 | 問題向量化 → 與知識庫向量計算相似度 → 回傳 top-k |
| 增強 | `answer()` 中拼接 prompt | 把檢索到的文件片段塞進 prompt 作為上下文 |
| 生成 | `client.messages.create()` | Claude 根據上下文生成回答 |

> 💬 hippo：有兩個工程小細節值得順手養成習慣：一是 `np.dot` 只有在向量已經 **L2 正規化（單位長度）** 時才等價於餘弦相似度（`voyage-3` 預設輸出正規化向量，但換用其他模型時若沒做正規化，結果會漂移）；二是正式環境請使用向量資料庫（Pinecone、Chroma、pgvector 等），核心邏輯依然是——**檢索相關內容，塞進 prompt，讓模型回答**，沒有黑魔法。

---

## 四、RAG 的進階最佳化

最小系統能跑，但效果往往不夠好。Anthropic Cookbook 給出了一個清晰的最佳化階梯：

### 4.1 基礎 RAG → 摘要索引

**問題**：原始文件分塊可能包含大量無關細節，檢索到的片段不夠精煉。

**解法**：替每個分塊生成一段摘要，檢索時用摘要做比對。這樣比對精準度更高，回傳的內容也更聚焦。

**效果**：Anthropic 的測試中，端對端準確率從 71% 提升到 81%。

### 4.2 重排序（Reranking）

**問題**：向量相似度搜尋屬於「粗篩」，可能把不太相關的結果也撈回來。

**解法**：先廣泛搜尋（取 top-20 甚至更多），再用 LLM 對候選結果重新排序，只保留最相關的 top-k。

```python
import re

def rerank(query, candidates, top_k=3):
    """用 Claude 對候選結果重新排序，並相容模型輸出格式波動"""
    if not candidates:
        return []

    prompt = f"""對以下文件片段按與問題的相關性排序。
問題：{query}
候選片段：
{chr(10).join(f'{i+1}. {c}' for i, c in enumerate(candidates))}
回傳最相關的 {top_k} 個片段編號，用逗號分隔。只回傳數字。"""

    try:
        response = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=64,
            messages=[{"role": "user", "content": prompt}]
        )
        raw_text = response.content[0].text
    except Exception:
        # API 失敗時回退到粗排結果，避免阻塞主鏈路
        return candidates[:top_k]

    # 用正規表達式擷取數字並做去重與越界驗證，防止 LLM 多輸出解釋文字導致崩潰
    seen = set()
    selected = []
    for num in re.findall(r"\d+", raw_text):
        idx = int(num) - 1
        if 0 <= idx < len(candidates) and idx not in seen:
            seen.add(idx)
            selected.append(candidates[idx])
            if len(selected) == top_k:
                break

    return selected if selected else candidates[:top_k]
```

### 4.3 Contextual Retrieval（Anthropic 官方推薦）

這是 Anthropic 在 2024 年提出的方法，核心思想是：**替每個分塊補上上下文**。

一般的分塊是粗暴切割——一段文字被切出來後，它前後脈絡的內容全丟了。Contextual Retrieval 在向量化之前，先用 LLM 替每個分塊寫一段「上下文說明」：

```python
def contextualize(chunk, full_document):
    """給分塊加上下文"""
    prompt = f"""<document>
{full_document}
</document>

這是文件中的一個片段：
<chunk>
{chunk}
</chunk>

請用一兩句話說明這個片段在整篇文件中的上下文。只回傳上下文說明，不要其他內容。"""

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=100,
        messages=[{"role": "user", "content": prompt}]
    )
    context = response.content[0].text
    return f"{context}\n{chunk}"  # 上下文 + 原始分塊
```

把 `上下文說明 + 原始分塊` 一起向量化，檢索精準度大幅提升。根據 Anthropic 的測試資料：**檢索失敗率降低 67%**。成本也很低——搭配 prompt caching，每百萬文件 token 只需 $1.02。

### 4.4 前瞻方向

- **GraphRAG**：用知識圖譜取代純向量檢索，擅長回答需要跨文件推理的問題
- **Agentic RAG**：讓 AI Agent 自主決定「要不要檢索、檢索什麼、檢索夠不夠」，多輪迭代直到滿意

> 💬 hippo：GraphRAG 和 Agentic RAG 仍在快速演進中，暫不展開。對大多數場景而言，**Contextual Retrieval + Reranking** 已經是很強的組合了。

---

## 五、RAG 的適用場景與限制

### 什麼時候該用 RAG

| 場景 | 說明 |
|------|------|
| 企業知識庫問答 | 員工用自然語言查詢內部文件、規章制度、FAQ |
| 客服機器人 | 根據產品文件回答使用者問題，而不是一般閒聊 |
| 法律／金融文件分析 | 在大量專業文件中檢索相關條款 |
| 程式碼庫問答 | 「這個專案的認證邏輯是怎麼實作的？」 |

### 什麼時候不該用 RAG

**Anthropic 官方建議**：如果你的知識庫小於 20 萬 token（約 15 萬字），直接把全部內容塞進 prompt 比做 RAG 更好。Claude 的上下文視窗已經非常大，沒必要為了小資料集架設向量資料庫。

### RAG 的限制

- **分塊破壞上下文**：一刀切下去，前後文就斷了（Contextual Retrieval 能緩解）
- **向量相似度 ≠ 語意理解**：有時意思相近但用詞不同，向量檢索找不到；有時用詞相同但意思不同，反而誤判命中
- **建置與維護成本**：知識庫更新後要重新向量化，分塊策略也得持續調校

---

## 六、延伸思考：為什麼 Claude Code 不採用傳統向量 RAG？

前面我們把「程式碼庫問答」列進了 RAG 場景，但如果你用過 Claude Code 或 Antigravity（AGY），會發現一個很反直覺的事實：**它們並不在本機替你建立向量資料庫，而是直接用 `grep`、`glob`、`read_file` 等工具即時翻找程式碼。**

這不是偷懶，而是程式碼倉庫與一般文件知識庫的工程特性完全不同：

1. **程式碼變更極高頻，向量索引天生滯後**：改完一行程式碼、切一個 Git 分支，本機檔案立刻就變了。維護一份即時同步的向量索引成本高、容易讀到過期髒資料；而 `ripgrep` / `glob` 直接掃描磁碟，毫秒級回應且永遠是最新狀態。
2. **固定分塊會撕碎程式碼語意**：程式碼高度依賴精確的符號定義、型別宣告、呼叫鏈與跨檔案 `import`。按 token 長度切塊很容易把函式簽章和實作切開，或者漏掉關鍵的中介軟體／設定檔；讓 Agent 先 `grep` 找到符號，再順著呼叫鏈整段 `read_file`，上下文更完整。
3. **程式碼檢索更吃「精確字面比對」而非「模糊語意」**：查 `ErrNotFound` 在哪裡被處理、哪個路由掛了 `AuthMiddleware`，正規表示式和精確字串搜尋比向量餘弦相似度準得多。
4. **安全與隱私成本更低**：不需要把整個私有程式碼庫切成塊上傳到第三方 Embedding API 或遠端向量資料庫，直接在本機目錄按需讀取即可。

這也正好引出了兩套檢索典範的分工：

| 維度 | 傳統向量 RAG（含 Contextual Retrieval） | Agentic 即時檢索（`grep`/`glob` + 上下文工程） |
|------|------------------------------------------|------------------------------------------------|
| 典型場景 | 企業制度、客服文件、PDF/Wiki 海量非結構化語料 | 即時演進的程式碼倉庫、本機設定檔與日誌排查 |
| 檢索強項 | 語意改寫比對（「報帳流程」對應「差旅費用申請」） | 精確符號追蹤、順藤摸瓜多輪下鑽 |
| 資料新鮮度 | 依賴離線／準即時重建索引 | 直接讀取最新磁碟狀態，零滯後 |
| 成本重心 | 預處理分塊、Embedding 與向量資料庫維護 | 執行期上下文視窗管理與 Tool Call 輪次控制 |

> 💬 hippo：在 Coding Agent 裡，「把架構地圖寫進 `CLAUDE.md` / `AGENTS.md` + 讓 Agent 用 `grep`/`glob` 自己查最新程式碼」，本質上就是一種更輕量的 **Agentic 檢索與上下文工程**。想進一步了解 Coding Agent 的迴圈與鷹架設計，可以延伸閱讀 [Claude Code 的工作原理](/zh-tw/2026/03/25/ai-tools/official-docs/how-claude-code-works/) 與 [深入理解 Agent Harness](/zh-tw/2026/03/31/ai-tools/claude-code-harness-engineering/)。

---

## 七、總結

| 要點 | 一句話 |
|------|--------|
| RAG 是什麼 | 讓大型語言模型回答問題前先「查資料」的技術 |
| 核心流程 | 檢索（找相關內容）→ 增強（塞進 prompt）→ 生成（根據上下文回答） |
| 關鍵元件 | 分塊、向量化、向量資料庫、語意搜尋 |
| 進階最佳化 | 摘要索引、重排序、Contextual Retrieval |
| 何時不用 | 知識庫 < 20 萬 token 直接塞 prompt；高頻演進程式碼庫更適合 Agentic 即時檢索 |

**推薦資源**：

- [Anthropic Cookbook: RAG Guide](https://platform.claude.com/cookbook/capabilities-retrieval-augmented-generation-guide) — 本文的主要參考，包含完整的實作程式碼與評測方法
- [Contextual Retrieval](https://www.anthropic.com/news/contextual-retrieval) — Anthropic 官方提出的檢索最佳化方法，降低 67% 檢索失敗率
---

## 系列導覽

- 目錄：[Claude Code 實戰進階 · 目錄](/zh-tw/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 上一篇：[用 Hooks 守護你的 Claude Code 工作流](/zh-tw/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/)
- 延伸閱讀：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
