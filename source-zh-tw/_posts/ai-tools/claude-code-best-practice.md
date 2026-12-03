---
title: 如何用好 Claude Code：我的最佳實踐總結
date: 2026-03-12 19:50:00
updated: 2026-03-12 19:48:00
tags:
  - Claude Code
  - 工作流與入門
categories: [AI 工具系列]
series: claude-code
series_index: 1
description: 結合官方最佳實踐與真實踩坑經驗，整理出的 Claude Code 使用方法。從心智模型到六大工具（CLAUDE.md/Skills/Hooks/Subagents/MCP/Plugins）的本質與決策樹，附完整專案結構與 SOP。
cover: /img/covers/claude-workflow.webp
---

> 本文是我在建置個人部落格過程中，和 Claude 反覆討論後整理出來的一套
> Claude Code 使用方法。結合了官方最佳實踐與真實踩坑經驗。
> 這不是一次寫完的參考手冊，而是伴隨我個人實踐持續更新的成長紀錄。

---

## 怎麼讀這篇文章

| 你的情況 | 重點閱讀 |
|---------|---------|
| 剛開始用 Claude Code | 第一章 → 第五章，就夠用了 |
| 用了一段時間想深入 | 重點看第四章（Skills）、第五章（Hooks）|
| 想規劃複雜專案 | 第六章 → 第八章 |
| 隨時查「該用哪個工具」 | 跳到第二章的決策樹 |

---

<!-- more -->

## 一、先建立正確的心智模型

很多人第一次用 Claude Code，會把它當成「更聰明的程式碼補全工具」。
這個理解是錯的，會讓你用不好它。

**正確的理解是：Claude Code 是一個住在你終端機裡的 AI 協作者。**

它能做的不只是寫程式碼，而是：
- 讀懂你整個專案的結構與邏輯
- 自己寫腳本、自己執行指令、自己看結果
- 出錯了自己除錯、自己修復
- 多個任務之間傳遞上下文、相互協作

所以你和它的關係，不是「我問它答」，而是**「你提需求，它來執行，你來把關」**。

---

## 二、六個工具的本質與決策樹

Claude Code 提供了六種擴充機制。

**最關鍵的一條認知：**

> CLAUDE.md 和 Hooks 是**確定性的**——每次必然執行，沒有例外。
> Skills 和 Agents 是**機率性的**——Claude 用自己的判斷決定何時呼叫。
> 這個區別，決定了所有架構選擇。

| 工具 | 本質 | 觸發方式 | 確定性 |
|------|------|---------|--------|
| **CLAUDE.md** | 專案永久記憶 | 每次啟動自動讀取 | ✅ 確定 |
| **Skills** | 依需求載入的專項手冊 | 自動比對 或 `/指令` | ⚡ 機率 |
| **Hooks** | 事件驅動的強制守衛 | 指定事件自動觸發 | ✅ 確定 |
| **Subagents** | 獨立上下文的專職執行者 | 主 agent 派生 | ⚡ 機率 |
| **MCP** | 連接外部世界的插頭 | 工具呼叫時 | ✅ 確定 |
| **Plugins** | 上述工具的打包分發格式 | 安裝後生效 | - |

### 工具選擇決策樹

面對一個新需求，按這個順序問自己：

```text
这个需求需要 Claude 记住，每次 session 都生效？
    ├── 是 → 写进 CLAUDE.md
    └── 否 ↓

这是一条"必须执行"的强制规则（安全/质量门禁）？
    ├── 是 → 用 Hook（确定性保障）
    └── 否 ↓

这是一个重复执行的流程或操作手册？
    ├── 是，我来决定何时触发 → 手动触发的 Skill（/命令）
    ├── 是，Claude 判断场景自动触发 → 自动触发的 Skill
    └── 否 ↓

这个任务需要独立的上下文，或者要并行执行？
    ├── 是 → Subagent
    └── 否 → 直接在主 session 里做，不需要特殊工具

另外：需要访问外部服务（搜索/Notion/数据库）？→ MCP
     需要跨项目复用一套配置？→ Plugin
```

**快速記憶版：**
- 永久記憶 → CLAUDE.md
- 強制執行 → Hook
- 可重用流程 → Skill
- 隔離上下文 → Subagent
- 外部服務 → MCP

---

## 三、CLAUDE.md：專案永久記憶

Claude Code 每次啟動都會讀取專案根目錄下的 `CLAUDE.md`，
這是你和它之間的**長期約定**，寫一次，每次都生效。

### 三層內容

好的 CLAUDE.md 涵蓋三層，缺任何一層都會讓你在每次 session 開始時手動糾正 Claude：

**第一層：地圖**（讓 Claude 知道專案長什麼樣）
```markdown
Hexo 博客，Butterfly 主题，部署在 GitHub Pages。
文章在 source/_posts/，主题配置在 _config.butterfly.yml。
```

**第二層：意圖**（讓 Claude 理解為什麼這樣設計）
```markdown
所有主题修改必须写在 _config.butterfly.yml 里，
不能直接改 node_modules 里的主题文件，升级主题会覆盖。
```

**第三層：操作手冊**（告訴 Claude 怎麼做事）
```markdown
本地预览：hexo clean && hexo server
发布：git push（触发 GitHub Actions，执行前必须告知我）
```

### 五個標準段落

```markdown
# 项目名 - Claude 指引

## Critical Rules（必须遵守）
- 所有主题修改写在 _config.butterfly.yml，不要动 node_modules
- git push 前必须等待我确认
- 一次只做一件事，完成并确认后再继续

## 项目概览
- 技术栈：Hexo + Butterfly 主题，部署在 GitHub Pages
- 关键目录：source/_posts/（文章），_config.butterfly.yml（主题配置）
- 数据流：本地写作 → hexo build → GitHub Actions → GitHub Pages

## 工作方式
- 本地预览：hexo clean && hexo server
- 发布：git push
- 新建文章：hexo new "标题"

## Claude 常犯的错误
- 错误：修改 node_modules 里的文件
  正确：所有配置改 _config.butterfly.yml
- 错误：假设文章已发布，直接去验证线上效果
  正确：先本地 hexo server 预览，确认后再 push

## 详细文档（按需读取）
- 写作规范：.claude/docs/writing-style.md（写文章时读取）
- Hexo 约定：.claude/docs/hexo-conventions.md（改配置时读取）
```

### 保持簡短：200 行以內

研究發現，前沿 LLM 在 150-200 條指令後注意力開始均勻下降，
而 Claude Code 自己的系統提示已經佔用了約 50 個指令槽。
你實際只有 100-150 個槽位可用。

**每一行 CLAUDE.md 都在和其他行競爭 Claude 的注意力。**

❌ 反模式：700 行的 CLAUDE.md，什麼都寫進去
✅ 正確做法：核心規則 ≤200 行，細節放 `.claude/docs/`，CLAUDE.md 裡只寫「什麼時候去讀那個檔案」

### CLAUDE.md 怎麼迭代

CLAUDE.md 不是一次寫完的，而是隨著你的使用不斷演進的。

**加規則的時機：**
Claude 犯了同一類錯誤超過一次，就加進去。

**規則怎麼寫才有效：**

❌ 只寫禁止，不給替代方案：
```markdown
永远不要直接调用 generate()
```
這樣寫有問題——Claude 遇到必須呼叫的情況會卡住不知道怎麼辦。

✅ 禁止 + 替代方案：
```markdown
不要直接调用 generate()，改用 generate_with_system()，
它会自动注入系统提示，签名相同，直接替换即可。
```

**什麼時候把規則移到 Skill：**
如果一條規則只在特定情境下有效（例如「寫文章時」），
就不適合放在 CLAUDE.md 裡污染所有任務的上下文，應移到對應的 Skill 裡。

**怎麼判斷規則是否被遵守：**
觀察 Claude 的執行過程，如果發現它沒有照規則走，
先檢查規則是否太模糊、是否被淹沒在一堆其他規則裡，
而不是直接加更多規則。有時候精簡 CLAUDE.md 比新增更有效。

### CLAUDE.md 的三個層級

```text
~/.claude/CLAUDE.md          ← 用户级：跨所有项目生效（个人偏好、工作风格）
项目根目录/CLAUDE.md          ← 项目级：当前项目生效（最常用）
src/CLAUDE.md                ← 子目录级：只在该目录生效（大型单体项目用）
```

專案級優先於使用者級，子目錄級優先於專案級。

---

## 四、Skills：依需求載入的專項手冊

Skills 是 Claude Code 中最容易用錯的工具。
很多人一上來就設計一堆 Skills，結果發現維護成本很高、實際效果一般。

**正確的使用方式是：先用，遇到重複後再提煉。**

> 官方建議的工作流程：先在沒有 Skill 的情況下完成任務，
> 觀察自己反覆提供了什麼上下文、反覆糾正了什麼錯誤，
> 然後再把這些經驗提煉成 Skill。

### Skills 的兩種觸發模式

```yaml
# 手动触发：你输入 /publish 才执行
---
name: publish
description: 发布博客文章到 GitHub Pages
user-invocable: true
disable-model-invocation: true   # 关键！有副作用的操作禁止自动触发
---

# 自动触发：Claude 判断场景匹配时自动加载
---
name: front-matter-check
description: 当 Claude 写或编辑 source/_posts/ 下的 markdown 文件时，
             自动检查 Front Matter 格式和必填字段是否完整
user-invocable: false
---
```

**關於 `disable-model-invocation: true`：**
凡是有副作用的操作（發布、部署、推送程式碼、寫入資料庫），
必須加上這個欄位。你不希望 Claude 自己判斷「現在可以發布了」然後直接推上去。

### description 寫法：精確是關鍵

description 同時服務於兩個目的：向使用者解釋 Skill 做什麼，以及告訴 Claude 何時自動觸發。

❌ 模糊描述 → 什麼檔案都觸發，包括 JSON、設定檔：
```yaml
description: "检查内容质量"
```

✅ 精確描述 → 只在寫部落格文章時觸發：
```yaml
description: "当 Claude 写或编辑 source/_posts/ 下的 .md 文件时，
             自动检查 Front Matter 格式和必填字段"
```

❌ 模糊描述 → 任何程式碼改動都觸發：
```yaml
description: "运行测试"
```

✅ 精確描述 → 只在後端改動後觸發：
```yaml
description: "当 Claude 修改了 backend/ 目录下的文件后，
             运行单元测试并报告结果"
```

**規律：** 在 description 裡指定目錄、檔案類型、觸發動作，
Claude 的比對會精準很多。

### SKILL.md 基本格式

```markdown
---
name: new-post
description: 创建新的博客文章。当用户说"写一篇文章"或"新建文章"时调用。
user-invocable: true
disable-model-invocation: false
---

# 新建文章

## 执行步骤
1. 询问文章标题和主题
2. 列出文章大纲，等待确认
3. 创建文件：`hexo new "标题"`
4. 按大纲写内容
5. 本地预览验证：`hexo server`
6. 等待用户确认后再提交

## Front Matter 模板
---
title: 文章标题
date: YYYY-MM-DD HH:mm:ss
tags: [标签1, 标签2]
categories: [分类]
description: 100字以内摘要
---

## 写作规范
（详细规范见 .claude/docs/writing-style.md）
```

### Skills 檔案結構

```text
.claude/skills/
  new-post/SKILL.md            # 写新文章（手动触发）
  publish/SKILL.md             # 发布（手动触发，禁止自动）
  front-matter-check/SKILL.md  # Front Matter 检查（自动触发）

~/.claude/skills/              # 全局 Skills，跨所有项目生效
  code-review/SKILL.md
```

---

## 五、Hooks：確定性的品質守衛

Hooks 是 Claude Code 裡最容易被忽視、但最值得設定的功能。

**Skills 是建議，Claude 可能忽略。Hooks 是物理屏障，100% 執行。**

> 測試證明：把「永遠不要執行 `rm -rf`」寫在 CLAUDE.md 裡，遵守率約 70%。
> 用 Hook 攔截，是 100%。對於安全規則，確定性勝過機率性。

### Hooks 的運作原理

Hooks 在 Claude Code 操作的關鍵時機觸發，涵蓋 26 種生命週期事件，最常用的三個是：
- **PreToolUse**：工具執行前（可以阻斷）
- **PostToolUse**：工具執行後（記錄、通知）
- **Notification**：Claude 需要告知你時

腳本透過結束代碼（exit code）溝通：
- `exit 0`：正常，繼續
- `exit 2`：**阻斷**，Claude 收到原因後會嘗試別的方式
- 其他：警告，繼續但顯示回饋

### Hook 還是 Skill？

| 情境 | 用 Hook | 用 Skill |
|------|---------|---------|
| 安全規則（不可繞過）| ✅ | ❌ |
| 提交前強制測試 | ✅ | ❌ |
| 寫作規範檢查 | ❌ | ✅ |
| 發布流程定義 | ❌ | ✅（但觸發點可以用 Hook 輔助）|

### 值得設定的 Hook 1：危險指令攔截

`.claude/hooks/block-dangerous.sh`：
```bash
#!/bin/bash
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

DANGEROUS_PATTERNS=(
  "rm -rf"
  "git push --force"
  "git push -f"
  "git reset --hard"
  "git clean -fd"
  "DROP TABLE"
)

for pattern in "${DANGEROUS_PATTERNS[@]}"; do
  if echo "$COMMAND" | grep -q "$pattern"; then
    echo "BLOCKED: $COMMAND" >&2
    echo "该命令在危险列表中，已阻止执行。" >&2
    exit 2
  fi
done

exit 0
```

### 值得設定的 Hook 2：提交前強制測試

這個 Hook 解決了「後端 test 上下文過長」的問題：
測試流程的細節寫在 Skill 裡供參考，
但「提交前必須通過測試」這條強制要求，由 Hook 保障，不依賴 Claude 記得。

`.claude/settings.json`：
```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh"
        }]
      },
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "npm run test || { echo '测试未通过，禁止提交' >&2; exit 2; }"
        }]
      }
    ]
  }
}
```

**重要原則：** Hook 應該在 `git commit` 時檢查（block-at-submit），
而不是在每次檔案編輯時檢查（block-at-write）。
讓 Claude 把計畫做完，在提交這個最終關卡統一驗收，
而不是中途頻繁打斷它的思路。

---

## 六、Subagents：上下文隔離的專職執行者

### 真正適合的情境

- 需要並行處理多個獨立任務（互不依賴）
- 某個子任務需要大量搜尋／讀取，不想污染主 session 的上下文
- 需要用更快／更便宜的模型處理簡單的探索性工作

### 一個重要的反直覺認知

很多人會給每種任務類型建立一個專用 subagent：
例如「PythonTests subagent」、「FrontendDev subagent」。

**這通常是錯的，而且會讓情況更糟。**

> 如果你建立了 PythonTests subagent，主 agent 就看不到測試相關的上下文了，
> 無法整體推理程式碼改動的影響。它被迫呼叫 subagent 才能知道如何驗證自己寫的程式碼。
> 你以為在分工，實際上在製造資訊壁壘。

**更好的做法：**
- 測試流程寫進 Skill，Claude 需要時讀取
- 用內建的 `Task(...)` 工具讓主 agent 自己決定何時派生子任務
- 不要替 Claude 做委派決策，讓它自己來

### 什麼時候才值得用自訂 Subagents？

- 任務完全獨立，不需要主 agent 的上下文
  （例如：並行處理 30 個文件頁面，每個頁面的處理互不影響）
- 需要給子任務設定不同的工具權限
  （例如：唯讀權限的程式碼審查 agent）
- 任務規模足夠大，值得專門設定

### Subagent 檔案格式

```yaml
# .claude/agents/doc-processor.md
---
name: doc-processor
description: 处理单个文档页面，转换为博客文章格式。
             当需要批量处理多个 URL 时由主 agent 调用。
tools: Read, Write, Bash
model: haiku     # 简单任务用便宜的模型
---

你是文档处理专员。给你一个 URL，你需要：
1. 获取页面内容
2. 转换为 Hexo 博客文章格式
3. 添加正确的 Front Matter
4. 保存到 source/_posts/claude-code-docs/ 目录
5. 返回：文件路径 + 文章标题 + 是否成功
```

---

## 七、MCP：連接外部世界

MCP（Model Context Protocol）是讓 Claude Code 串接外部服務的標準介面。

### 什麼時候才需要 MCP？

只有當你需要 Claude Code 存取外部系統時才串接。
大多數個人專案，內建工具（讀寫檔案、執行指令、內建 `WebSearch` / `WebFetch`）已經夠用。

| 需求 | 對應 MCP |
|------|---------|
| 瀏覽器除錯與截圖 | Chrome DevTools MCP / Playwright MCP |
| 讀寫 Notion | Notion MCP |
| 存取資料庫 | 對應資料庫 MCP（PostgreSQL / MySQL 等） |
| 查詢最新函式庫文件 | Context7 MCP |

### 串接方式

專案級 MCP 統一設定在專案根目錄的 `.mcp.json`（使用者級則在 `~/.claude.json`，不要寫進 `.claude/settings.json`）：

```json
// .mcp.json
{
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp"]
    }
  }
}
```

也可以直接用 CLI 指令註冊：`claude mcp add context7 -- npx -y @upstash/context7-mcp`。

---

## 八、Plugins：跨專案重用的打包格式

Plugins 是把 Skills + Hooks + MCP 打包在一起，方便跨專案安裝與分享的格式。

**什麼時候才需要 Plugins？**
- 你有一套設定想在多個專案裡重用
- 你想把自己的工作流分享給團隊或社群

對於個人專案，暫時不需要考慮。先把 Skills 和 Hooks 用好。

---

## 九、任務管理：TASKS.md

### 描述粒度：只寫目標，不寫實作

❌ 錯誤示範（描述實作方式）：
```text
用 Python requests 库抓取网页，解析 HTML，提取正文，保存为 md 文件
```

✅ 正確示範（描述目標 + 約束 + 驗收）：
```text
目标：把 Claude Code 官方文档所有页面转成博客文章
约束：每次只处理一个页面，进度要持久化保存，避免上下文过长
验收：每篇文章有正确的 Front Matter，hexo server 能正常预览
```

讓 Claude Code 自己決定用什麼語言、什麼函式庫、什麼方式來實作。

### TASKS.md 格式

```markdown
# 任务列表

## Session: claude-code-docs
> 把 Claude Code 官方文档整理成博客系列文章

### Task 1: 获取所有文档页面 URL
- 状态: ✅ 完成
- 产出: state/session-claude-code-docs/task1-output.md
- 目标: 从官方文档索引页提取所有子页面的 URL 列表
- 验收: urls.txt 包含所有页面链接，格式正确

### Task 2: 逐页转换为博客文章
- 状态: 🔄 进行中
- 依赖: Task 1
- 目标: 每个 URL 对应生成一篇 Hexo 博客文章
- 约束: 每次只处理一个页面，进度持久化
- 回溯策略: guided
- 验收: 通过 /front-matter-check skill 验证

--- milestone: 文档抓取完成 → 更新系列大纲，等待确认 ---

### Task 3: 生成系列大纲文章
- 状态: ⏳ 待执行
- 依赖: Task 2
- 目标: 创建一篇索引文章，包含所有已发布文章的链接和简介
- 验收: 所有链接可以正常跳转

--- milestone: 全部完成 → 执行 /publish，等待确认 ---
```

### 任務完成的判定

- **普通任務**：Claude Code 自動驗收後繼續，不打斷你
- **里程碑節點**：暫停，展示產出，等待你確認後才繼續

### 任務狀態標記

| 標記 | 含義 |
|------|------|
| `⏳ 待執行` | 還沒開始 |
| `🔄 進行中` | Claude Code 正在執行 |
| `✅ 完成` | 執行成功 |
| `❌ 失敗` | 執行失敗，需要處理 |
| `⏸ 暫停` | 等待人工介入 |

---

## 十、狀態管理：兩層結構

```text
state/
  session-项目名/
    manifest.json       ← 轻量：各任务状态、产出路径、关键参数
    task1-output.md     ← 重量：task1 完整输出，按需读取
    task2-output.md     ← task2 读取 task1-output.md 获取上下文
```

Claude Code 啟動時只讀 `manifest.json`（很小），
需要回溯排查時才去讀具體的 `taskN-output.md`。

**manifest.json 範例：**
```json
{
  "session": "claude-code-docs",
  "tasks": {
    "task1": {
      "status": "completed",
      "output_file": "state/session-claude-code-docs/task1-output.md",
      "key_params": { "total_urls": 32, "urls_file": "scripts/urls.txt" }
    },
    "task2": {
      "status": "in_progress",
      "processed": 10,
      "total": 32
    }
  }
}
```

---

## 十一、自動回溯：讓 Pipeline 自癒

### 三種回溯策略

```yaml
回溯策略: full      # 全自动，无限回溯直到成功（简单独立任务）
回溯策略: guided    # 半自动，每次回溯前确认（推荐，复杂项目）
回溯策略: manual    # 手动，失败就停下来等你决定
```

### guided 模式的典型流程

```text
前端（task3）运行，调用后端 API 失败
    ↓
Claude Code 分析错误
    ↓
报告："判断是后端字段类型问题（task2），
       打算修改 backend/models.py，是否继续？[y/n]"
    ↓
你确认
    ↓
task2 自动修复 → 重新测试通过 → task3 继续执行 → 成功
```

### 兩條保護原則

- **最大回溯深度：2 層**。超過 2 層說明根本原因不明，暫停等你介入
- **修復後漂移偵測**：每次自動修復後，Claude Code 告知修改了哪些檔案、理由是什麼、是否影響其他任務

---

## 十二、日誌系統：按 Session 組織

```text
logs/
  sessions/
    session-claude-code-docs.md    ← 该系列所有任务的日志（含回溯记录）
    session-fullstack-project.md
  standalone/
    2026-03-11-fix-login-bug.md    ← 一次性独立任务
```

### 每個任務的日誌結構

```markdown
## Task2: 后端 API 开发

### 📋 计划
- 基于 task1 的 schema，生成 CRUD 接口
- 步骤：读取 schema → 生成接口 → 写测试 → 验证

### ⚙️ 执行记录
- [10:23] 读取 task1-output.md ✅
- [10:25] 运行测试，3 个失败
- [10:26] 修复 bug：字段类型不匹配（int → string）
- [10:27] 测试全部通过 ✅

### ✅ 结果摘要
- 产出：backend/main.py, backend/test_api.py
- 传递给下个任务：API_BASE_URL=http://localhost:8000
```

---

## 十三、上下文管理：主動管理，不要等它滿

### 該重啟的訊號

不要等到上下文爆滿才處理，這些訊號說明該重啟了：

- Claude 開始重複已經做過的事，或者和之前的回答矛盾
- 你發現它忽略了 CLAUDE.md 裡的規則
- `/context` 顯示使用超過 **60-70%**（不要等到 90%+）
- 剛完成一個完整的功能模組，準備開始新的模組

### 三種重啟策略

**`/compact`（盡量避免）**
自動壓縮上下文，過程不透明，重要細節可能被丟棄。

**`/clear` + 重新對齊改動（簡單重啟）**
清空後讓 Claude 讀取 `git status` / `git diff` 涉及的檔案（也可以自己設定一個自訂的 `/catchup` Skill 一鍵觸發），快速恢復上下文。
適合任務相對簡單、改動集中在少數檔案的情況。

**文件化後重啟（複雜任務）**
讓 Claude 把目前計畫和進度寫進一個 `.md` 檔案，
`/clear` 後新 session 讀這個檔案繼續。
這正是我們設計 TASKS.md + state/ 的原因——
`manifest.json` 就是輕量級的「進度檔案」，
新 session 只需讀 CLAUDE.md + TASKS.md + manifest.json 就能恢復全貌。

---

## 十四、完整的專案結構

```text
项目根目录/
├── CLAUDE.md                        # ≤200行，核心规则 + 详细文档的索引
├── TASKS.md                         # 当前任务列表
│
├── .mcp.json                        # 项目级 MCP 配置
├── .claude/
│   ├── settings.json                # Hooks 与权限配置
│   ├── hooks/
│   │   └── block-dangerous.sh       # 危险命令拦截（确定性）
│   ├── skills/
│   │   ├── new-post/SKILL.md        # 写文章（手动触发）
│   │   ├── publish/SKILL.md         # 发布（手动触发，禁止自动）
│   │   └── front-matter-check/      # Front Matter 检查（自动触发）
│   │       SKILL.md
│   └── docs/                        # 渐进式披露的详细文档
│       ├── writing-style.md         # 写作风格（写文章时由 CLAUDE.md 引用）
│       └── hexo-conventions.md      # Hexo 约定（改配置时引用）
│
├── state/                           # 任务状态（两层结构）
│   └── session-xxx/
│       ├── manifest.json
│       └── task1-output.md
│
└── logs/                            # 执行日志（按 session 组织）
    ├── sessions/
    └── standalone/
```

---

## 十五、分階段建置：不要一步到位

**第一階段：立刻建置（今天就該有）**
- CLAUDE.md（精簡到 200 行以內）
- `.claude/settings.json` + `block-dangerous.sh` Hook
- TASKS.md（依需求建立任務）

**第二階段：用了一段時間後（遇到重複才建立）**
- Skills（觀察自己反覆糾正 Claude 什麼，再提煉）
- `.claude/docs/` 裡的詳細文件
- 提交前測試的 Hook

**第三階段：專案變複雜後（真正需要再加）**
- Subagents（有並行任務需求時）
- MCP（需要存取外部服務時）
- Plugins（需要跨專案重用時）

---

## 十六、給自己的 SOP

**每次開始新任務：**

1. 檢查 CLAUDE.md 是否需要更新
2. 在 TASKS.md 裡寫任務（目標 + 約束 + 驗收 + 回溯策略）
3. 啟動：`claude`，說「讀取 TASKS.md，從第一個待執行任務開始」
4. 在里程碑節點把關，確認後繼續
5. 任務完成後看日誌，把 Claude 犯過的錯記錄進 CLAUDE.md

**每次 Claude 犯錯後：**

1. 一次性錯誤 → 直接糾正
2. 重複錯誤 → 加進 CLAUDE.md 的「Claude 常犯的錯誤」段落（禁止 + 替代方案）
3. 同類任務的流程問題 → 提煉成 Skill

---

## 十七、常見迷思

| 迷思 | 正確做法 |
|------|---------|
| 給 Claude Code 寫好腳本讓它執行 | 只描述需求，讓它自己決定怎麼實作 |
| CLAUDE.md 越長越好 | ≤200 行，細節用 docs/ 做漸進式揭露 |
| 一開始就設計好所有 Skills | 先用，遇到重複再提煉 |
| 安全規則寫在 CLAUDE.md | 用 Hook 強制執行，不依賴 Claude 記得 |
| 完全不管，讓它全自動跑完 | 設定里程碑，在關鍵節點把關 |
| 出錯了重新開始 | 利用 state/ 和日誌，從中斷點繼續 |
| 給每種任務建立專用 Subagent | 用 Skill + 內建 Task 工具，讓主 agent 自己決定如何委派 |
| 上下文滿了才處理 | 看到訊號就主動 /clear，用 manifest.json 儲存進度 |
| 規則只寫「不要做 X」 | 同時給替代方案，否則 Claude 遇到必須做 X 時會卡住 |

---

*本文持續更新，記錄我在實際使用中的新發現。*
*最後更新：2026-03-12*
