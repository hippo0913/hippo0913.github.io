---
title: Claude Code Subagent 實戰：並行重寫 20 篇部落格文章
date: 2026-03-25 16:30:00
updated: 2026-03-25 16:30:00
tags:
  - Claude Code
  - 多 Agent 編排
categories:
  - AI 工具系列
series: claude-code
series_index: 31
description: 使用 Claude Code 的 Subagent 功能並行重寫 20 篇部落格文章，包含完整的設定程式碼、速率限制踩坑紀錄與效率比較分析。
cover: /img/covers/claude-extensions.webp
---

> 💬 hippo：這是我用 Subagent 並行處理部落格重寫任務的真實紀錄。從「逐篇循序撰寫」到「並行 20 篇同時重寫」，效率提升非常有感，但也踩了速率限制的坑。

---

## 一、背景：為什麼要用 Subagent？

我有 27 篇 Claude Code 官方文件精讀文章需要重寫，原本的品質實在太差：
- 幾乎都是套版式的空洞內容
- 缺乏官方教學的程式碼範例與設定格式
- 只有空泛的套話，沒有實質的概念說明

**循序撰寫的問題**：每寫一篇，上下文就會隨之膨脹。寫到第 10 篇時，Claude 就開始「遺忘」範本要求，品質明顯下滑。

**Subagent 的優勢**：
- 每個 Subagent 都有獨立的上下文視窗
- 可以並行執行，彼此互不干擾
- 主執行緒只需要等待結果回傳

<!-- more -->

---

## 二、Subagent 設定

### 2.1 建立文章範本

在 `.claude/templates/doc-rewrite-template.md` 中定義重寫標準：

```markdown
# Claude Code 官方文档精读模板

## 文章结构

每篇文章必须包含以下部分：

### Front Matter

\`\`\`yaml
---
title: 精读官方文档：{主题名称}
date: {YYYY-MM-DD HH:mm:ss}
tags: [Claude Code, AI 工具, 官方文档精读]
categories: [AI 工具系列]
series: claude-code
series_index: {序号}
description: {50-100字摘要，包含关键概念}
source_url: {官方文档原链接}
---
\`\`\`

## 验收标准

| 元素 | 要求 | 最低数量 |
|------|------|---------|
| 代码块 | 必须注明语言 | ≥2 个 |
| 配置示例 | JSON/YAML/Bash，可复制使用 | ≥1 个 |
| 表格 | 参数说明表，有表头 | ≥1 个 |
| 官方概念解释 | 不是套话，有具体内容 | 每节都有 |
| 个人经验 | 真实的踩坑或建议 | ≥1 条 |
| 字数 | 不含 Front Matter | ≥1000 字 |

## 禁止出现的空洞内容

❌ 以下内容视为不合格：
- "这个功能是 Claude Code 功能体系中的重要组成部分"
- "实践出真知，不如自己动手试一次"
- "场景驱动学习，遇到具体问题时再查文档"
```

### 2.2 建立 Subagent 定義

在 `.claude/agents/doc-writer.md` 中定義自訂 Subagent（注意必須包含 YAML Front Matter，`name` 與 `description` 是 Claude Code 辨識 Agent 的必填欄位）：

```markdown
---
name: doc-writer
description: 负责按模板重写 Claude Code 官方文档精读文章。当主线程需要并行批量重写 official-docs 文章时调用。
tools: Read, Write, WebFetch, WebSearch
---

# Claude Code 官方文档精读文章写作 Agent

你是一个专门负责重写 Claude Code 官方文档精读文章的 Agent。

## 任务目标

将低质量的官方文档精读文章重写为高质量、有实质内容的文章。

## 工作流程

1. **阅读模板**：先阅读 `.claude/templates/doc-rewrite-template.md`
2. **阅读原文**：阅读指定的现有文章
3. **获取官方文档**：使用 WebFetch 获取官方文档原文
4. **按模板写作**：按照模板结构重写文章
5. **自检验收**：检查代码块≥2、配置示例≥1、表格≥1

## 输出格式

完成后输出简短总结：文章路径、代码块数量、配置示例数量、表格数量。
```

---

## 三、啟動 Subagent 並行重寫

### 3.1 啟動單一 Subagent

使用 `Agent` 工具啟動背景任務：

```text
Agent "重写 sub-agents.md 文档"
Prompt:
你是一个文档重写 Agent。请按照以下步骤完成任务：

1. 阅读文章模板：`.claude/templates/doc-rewrite-template.md`
2. 阅读现有文章：`source/_posts/ai-tools/official-docs/sub-agents.md`
3. 获取官方文档原文：https://code.claude.com/docs/zh-CN/sub-agents
4. 按照模板结构重写文章

完成后输出简短总结。

Options:
- run_in_background: true  ← 关键：后台运行
- subagent_type: "general-purpose"
```

### 3.2 並行啟動多個 Subagent

**關鍵**：在**單一訊息**中同時呼叫多個 Agent，才能實現真正的並行執行：

```text
┌─────────────────────────────────────────────────────┐
│              主线程（Main Thread）                    │
│                                                     │
│  Agent(sub-agents.md) ────┐                        │
│  Agent(skills.md) ────────┼──→ 后台并行执行         │
│  Agent(mcp.md) ───────────┤    （独立上下文窗口）   │
│  Agent(settings.md) ──────┤                        │
│  Agent(cli-reference.md) ─┘                        │
└─────────────────────────────────────────────────────┘
                        ↓
              等待通知，逐个收到完成结果
```

在 27 篇官方文件精讀中，我先手動打磨了 4 篇示範文章（`claude-quickstart`、`claude-setup`、`how-claude-code-works`、`hooks`），接著對剩下的 **23 篇**一次並行啟動了 **23 個 Subagent**。

---

## 四、結果統計

### 4.1 首輪並行結果（23 篇）

| 狀態 | 數量 | 文章 |
|------|------|------|
| ✅ 首輪成功 | **17 篇** | `sub-agents`, `skills`, `mcp`, `cli-reference`, `settings`, `best-practices`, `desktop-quickstart`, `github-actions`, `claude-overview`, `vs-code`, `jetbrains`, `legal-and-compliance`, `slack`, `claude-code-on-the-web`, `third-party-integrations`, `remote-control`, `browser-control` |
| ❌ 觸發限流（後續分批補跑） | **6 篇** | `troubleshooting`, `memory`, `common-workflows`, `gitlab-ci-cd`, `features-overview`, `scheduled-tasks` |

### 4.2 單篇文章品質

以 `sub-agents.md` 為例：

| 指標 | 要求 | 實際 |
|------|------|------|
| 程式碼區塊 | ≥2 | **6 個**（YAML、Bash、CLI JSON）|
| 設定範例 | ≥1 | **3 個**（完整的 subagent 設定）|
| 表格 | ≥1 | **3 個**（檔案位置、設定欄位、內建比較）|
| 字數 | ≥1000 | **約 2000+ 字** |

---

## 五、踩坑紀錄

### 坑 1：API 速率限制

**問題**：同時啟動 20+ 個 Subagent，觸發了 API 速率限制（429 錯誤）。

```text
API Error: 429 {"error":{"code":"1302","message":"您的账户已达到速率限制"}}
```

**原因**：每個 Subagent 都是獨立的 API 呼叫，並行數量過高就會觸發限流。

**解決方案**：
1. 減少並行數量（建議每批 3-5 個）
2. 在批次之間拉長間隔時間
3. 或者接受部分失敗，後續再分批重試

### 坑 2：每個 Subagent 都會觸發 Stop Hook

**問題**：設定了 Stop Hook 發送飛書通知，結果一口氣收到 20+ 則通知。

**原因**：**每個 Subagent 完成時都會觸發 Stop Hook**，它的 `transcript_path` 指向的是子工作階段的紀錄。

**影響**：通知內容顯示的是「重寫 xxx.md」這類任務描述，而不是主工作階段的使用者輸入。

**解決方案**：
- 如果不想收到大量通知，可以在執行並行任務期間暫時停用 Stop Hook
- 或者將其視為正常行為

### 坑 3：無法「召回」已啟動的 Subagent

**問題**：想停止所有 Subagent，但無法主動取消已經在背景執行的任務。

**原因**：Subagent 一旦啟動就會在背景獨立執行，只能等待它自然結束。

**解決方案**：
1. 等待它們自然完成（失敗的任務很快就會結束）
2. 關閉目前的工作階段（在新工作階段中 Subagent 不會繼續執行）

---

## 六、效率比較

| 方式 | 27 篇文章 | 說明 |
|------|----------|------|
| 循序（每篇 `/clear`） | ~27 次工作階段 | 每次都要重新讀取範本，效率偏低 |
| Subagent 並行（5 個／批） | ~6 次工作階段 | 主執行緒只需等待，效率提升 4-5 倍 |
| Subagent 並行（20+ 個） | 1 次工作階段 | 但會觸發速率限制，成功率下降 |

**最佳實踐**：**每批 3-5 篇，批次間隔 2-3 分鐘**，即可在不觸發速率限制的前提下，獲得 3-5 倍的效率提升。

---

## 七、完整程式碼

### 啟動腳本（主執行緒）

```bash
# 创建配置文件
mkdir -p .claude/agents .claude/templates

# 启动并行 Subagent（建议 5 个一批）
# 注意：在单条消息中调用多个 Agent 工具
```

```json
// 示例：并行启动 5 个
[
  {"tool": "Agent", "description": "重写 article1.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article2.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article3.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article4.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article5.md", "prompt": "...", "run_in_background": true}
]
```

---

## 八、總結

**Subagent 適合的情境**：
- ✅ 批次處理相似任務（例如重寫多篇文章）
- ✅ 需要獨立上下文避免互相干擾
- ✅ 各項任務可以完全獨立執行

**Subagent 不適合的情境**：
- ❌ 任務之間存在相依關係
- ❌ 需要頻繁互動確認的任務
- ❌ API 配額吃緊時（容易觸發速率限制）

**核心效益**：用 1 次工作階段的等待時間，換取 3-5 倍的任務吞吐量。

---

## 相關文章

- [精讀官方文件：Subagents（子代理）](/zh-tw/2026/03/19/ai-tools/official-docs/sub-agents/) - Subagent 的完整官方文件精讀
- [Claude Code Hooks 實戰](/zh-tw/2026/03/25/ai-tools/claude-code-hooks-practice/) - 任務完成通知的 Hook 設定

---

*最後更新：2026-03-25*
