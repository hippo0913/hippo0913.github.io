---
title: Claude Code 寫部落格的完整工作流：我就是這麼管理 30+ 篇文章的
date: 2026-04-07 13:30:00
updated: 2026-04-07 13:30:00
tags:
  - Claude Code
  - 工程化實戰
categories:
  - AI 工具系列
series: claude-code-advanced
series_index: 8
description: 從寫一篇文章到管理整個部落格，30+ 篇文章、Skills、Hooks、自動部署——這是我用 Claude Code 管理部落格的完整工作流。
cover: /img/covers/claude-practice.webp
---

「幫我寫一篇關於 Hooks 的文章」——我在終端機裡輸入這句話，15 分鐘後文章自動上線。整個流程：大綱確認、內文撰寫、建置驗證、git push、GitHub Actions 部署，全由 Claude Code 完成。

這個部落格有 30 多篇文章，我不手動建立檔案，不手動跑 `hexo generate`，不手動 `git push`。Claude Code 加上一套 Skills 和 Hooks 設定，把寫作流程壓縮到了最短。

這篇文章從四個層次分享我的工作流：單篇文章怎麼寫、品質怎麼保障、20 篇文章怎麼批次重寫、設定是怎麼一步步演進而來的。每個層次都有你可以直接複製套用的設定。

<!-- more -->

---

## 技術堆疊概覽

先看全貌，後面逐層展開：

| 層次 | 工具 | 作用 |
|------|------|------|
| 部落格框架 | Hexo 7.3.0 + Butterfly 5.5.4 | Markdown 產生靜態網站 |
| 部署 | GitHub Actions | git push 後自動建置上線 |
| 寫作規範 | CLAUDE.md | 定義風格、標籤規則、發布流程 |
| 自動化操作 | 4 個 Skills | 新增文章、新增系列、發布、文章重寫 |
| 安全防護 | 4 組 Hooks | 危險命令攔截、建置驗證、截圖驗證、完成通知 |
| 批次處理 | Subagent 編排 | planner → executor → scorer 自動迭代 |
| 品質評估 | 評分設定 + 腳本 | 量化 30% + 質性 70%，低於 70 分自動重寫 |

---

## 日常工作流：寫一篇新文章

### 建立文章：一個 Skill 搞定骨架

我不用手動 `hexo new`，而是用自訂 Skill `/blog-new-post`。這個 Skill 的定義檔放在 `.claude/commands/blog-new-post.md`，核心邏輯只有四步：

1. 根據標題產生大綱，**等我確認後再繼續**
2. 執行 `yarn hexo new "文章標題"` 建立檔案
3. 按照 CLAUDE.md 的寫作風格填寫內文與 Front Matter
4. 本機 `hexo server` 驗證後等我說「發布」

其中 Front Matter 範本是固定的，每篇文章必須包含：

```yaml
---
title: 文章標題
date: 2026-04-07 13:30:00
updated: 2026-04-07 13:30:00
tags:
  - 標籤1
categories:
  - 分類名稱
description: 100字以內的文章摘要，會顯示在首頁卡片和SEO描述中
cover: /img/covers/你的封面圖.webp
---
```

早期曾用 `picsum.photos` 產生隨機封面，後來為了避免外部連結不穩定、統一視覺風格並提升載入速度，全部遷移到了本機 `/img/covers/*.webp`（見本篇 Front Matter）。這個範本寫死在 CLAUDE.md 裡，Claude 每次建立文章都會嚴格遵守。

### 寫內文：大綱先行

我的習慣是先讓 Claude 列大綱，確認後再寫內文。不是不信任它，而是 2000 字寫完才發現方向偏了，修改比重寫還痛苦。實際操作就兩句話：

```text
幫我寫一篇關於 XXX 的文章，先列大綱給我看。
```

確認大綱後：

```text
依這個大綱寫內文。按照 CLAUDE.md 的寫作風格要求。
```

Claude 會參考 CLAUDE.md 裡的風格規則：輕鬆語氣、術語要解釋、程式碼區塊標註語言、`<!-- more -->` 放在引言後面。不需要每次重複說明這些要求。

### 發布：一個命令上線

```bash
/blog-publish
```

這個 Skill 的執行流程也很清晰：

1. `git status` + `git diff --stat` 列出改動
2. `yarn hexo clean && yarn hexo generate` 本機建置驗證
3. 確認後執行 `git add` → `git commit` → `git push`

推送後約 1 分鐘，GitHub Actions 自動建置完成，文章上線。

**從想法到上線，整個流程 15-30 分鐘**（取決於文章長度）。其中我只需要確認大綱和確認發布兩步互動。

---

## 品質保障：Hooks 安全網

寫作流程看起來簡單，但有幾個容易出事的地方。我的 Hooks 設定幫我擋住了大部分問題。先看完整的 Hooks 設定（來自 `.claude/settings.json`）：

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{ "type": "command", "command": ".claude/hooks/block-dangerous.sh" }]
      },
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "hexo clean && hexo generate 2>&1 | tail -5 || { echo '建置失敗，禁止提交' >&2; exit 2; }"
        }]
      },
      {
        "matcher": "Edit|Write|MultiEdit",
        "hooks": [{ "type": "command", "command": ".claude/hooks/protect-files.sh" }]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit|MultiEdit",
        "hooks": [{ "type": "command", "command": ".claude/hooks/screenshot-hook.sh" }]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          { "type": "command", "command": ".claude/hooks/notify.sh" },
          { "type": "command", "command": ".claude/hooks/feishu-notify.sh" }
        ]
      }
    ]
  }
}
```

### Hook 1：危險命令攔截

有一次 Claude 想用 `rm -rf node_modules` 清理快取。這個命令本身沒問題，但我不想讓 AI 在我的專案裡隨意執行遞迴刪除。`block-dangerous.sh` 的核心邏輯是維護一份黑名單：

```bash
DANGEROUS_LIST="
rm -rf|遞迴強制刪除
git push --force|強制推送
git reset --hard|硬重置
git clean -fd|清理未追蹤檔案
DROP TABLE|刪除資料表
mkfs|格式化檔案系統
"

while IFS='|' read -r pattern desc; do
  if echo "$COMMAND" | grep -qE "(^|;|&&|\|\|)\s*${pattern}"; then
    echo "危險指令被攔截: $desc — 如需執行請手動操作"
    exit 2  # exit 2 = 阻斷
  fi
done <<< "$DANGEROUS_LIST"
```

觸發時，Claude 會收到「危險命令被攔截」的提示，自動換一個安全的方案。這個 Hook 至少幫我擋住了 3 次 `rm -rf` 和 1 次 `git reset --hard`。

### Hook 2：建置驗證

每次 `git commit` 之前，Hook 自動跑 `hexo generate`。如果建置失敗，提交會被阻斷。

實際踩過的坑：有篇文章的 Front Matter 裡 `tags` 欄位格式寫錯了（少了一個縮排），本機看不出來，推上去之後首頁直接 404。加了建置驗證後，類似的問題在提交前就會被攔住，至少避免了 5 次線上事故。

### Hook 3：檔案保護

`protect-files.sh` 維護了一份受保護檔案清單，阻止 Claude 修改 `.env`、`settings.json`、鎖定檔等敏感設定。有一次 Claude 想幫我「最佳化」 `yarn.lock`，被這個 Hook 攔住了。

### Hook 4：截圖驗證 + 完成通知

修改文章後自動用 Puppeteer 截圖，讓我在提交前看到渲染效果。任務完成後發送桌面通知和飛書通知——這樣我就能讓 Claude 在背景寫文章，不用盯著終端機看。

### Hooks 彙整

| Hook | 觸發時機 | 攔截內容 | 實際攔截次數 |
|------|----------|----------|-------------|
| block-dangerous.sh | PreToolUse Bash | rm -rf、git push --force 等 | 3+ 次 |
| hexo generate | PreToolUse git commit | 建置失敗的提交 | 5+ 次 |
| protect-files.sh | PreToolUse Edit/Write | .env、settings.json 等 | 2+ 次 |
| screenshot-hook.sh | PostToolUse Edit/Write | 無（純驗證） | 每次修改文章 |
| notify.sh | Stop（任務完成） | 無（純通知） | 每次任務 |

---

## 批次處理：Subagent 重寫 27 篇文章

部落格最多的時候需要同時處理 27 篇官方文件的精讀重寫。純手工一篇篇改至少要 2 天，我用 Subagent 方案 2 小時搞定。

### 編排邏輯

三層 Agent 協作，由 `/doc-rewrite` Skill 編排：

```text
planner（規劃器）→ executor（執行器）→ scorer（評分器）
```

1. **規劃器**：讀取文章 → 從官方文件 URL 擷取原文 → 制定寫作計畫
2. **執行器**：根據計畫重寫文章（每個 Subagent 只處理一篇，互不干擾）
3. **評分器**：量化打分（程式碼區塊數量、字數、設定範例等）+ 質性打分（LLM 評估內容深度、程式碼實用性）

低於 70 分的自動進入下一輪迭代，最多 3 次。進度檔會記錄每篇文章的狀態和分數。

### 評分設定

評分標準定義在 `.claude/scoring/profiles/official-doc.yaml`：

```yaml
quantitative:
  weight: 0.3
  checks:
    - id: codeBlocks      # 程式碼區塊 >= 2 個，20 分
      threshold: 2
      score: 20
    - id: configExamples  # 設定範例 >= 1 個，15 分
      threshold: 1
      score: 15
    - id: tables          # 表格 >= 1 個，15 分
      threshold: 1
      score: 15
    - id: wordCount       # 中文字數 >= 1000，20 分
      threshold: 1000
      score: 20
    - id: platitudes      # 空話數量 <= 0，15 分
      patterns: ['空話模式A', '空話模式B']  # 範例：實際使用時替換為要偵測的空話模式
      score: 15
qualitative:
  weight: 0.7
  dimensions:
    - id: contentDepth      # 內容實質度，25 分
    - id: codeUsability     # 程式碼實用性，25 分
    - id: personalExperience # 個人經驗真實性，20 分
pass:
  threshold: 70
  maxIterations: 3
```

量化分占 30%，質性分占 70%。量化部分由腳本自動檢查，質性部分由 LLM 按維度打分。兩者加權後低於 70 分就自動重寫。

### 實際資料

27 篇文章全部通過，平均分 88.6：

| 指標 | 數值 |
|------|------|
| 文章總數 | 27 篇 |
| 一次通過率 | 100%（27/27） |
| 平均分 | 88.6 |
| 最高分 | 93（cli-reference、common-workflows、claude-overview） |
| 最低分 | 78.3（claude-quickstart） |
| 平均耗時 | 約 4 分鐘/篇 |
| 總耗時 | 約 2 小時（純手工至少 2 天） |

---

## 設定演進路徑

這些設定不是一步到位的。每個設定都是被真實問題驅動的：

| 階段 | 觸發事件 | 新增設定 | 解決的問題 |
|------|----------|----------|------------|
| 第 1 階段：裸跑 | 開始寫部落格 | CLAUDE.md（10 行） | Claude 不知道寫作風格和專案結構 |
| 第 2 階段：自動化 | 寫了 4 篇後煩了 | 3 個 Skill | 每次手動建檔、填範本、提交推送太重複 |
| 第 3 階段：加護欄 | 推了 2 次建置失敗的程式碼 | 3 組 Hooks | 建置失敗上線 404、Claude 差點執行 rm -rf |
| 第 4 階段：規模化 | 需要重寫 20+ 篇文件 | Subagent 編排 + 評分系統 | 手工改太慢，品質不統一 |

關鍵原則：**不要一開始就搭全套**。先用最簡單的 CLAUDE.md 開始，遇到問題時再加對應的自動化。第一階段的 10 行設定就夠寫文章了，後面每個階段都是因為「痛了」才加的。

---

## 你可以直接套用的模式

不管你用的是 Hexo、Hugo 還是 Jekyll，核心模式都可以直接套用。

### 最小起步：CLAUDE.md

這是你唯一必須有的設定檔。最小範本：

```markdown
# CLAUDE.md

## 專案資訊
- 框架：Hexo/Hugo/Jekyll（選你的）
- 部署：git push → 自動建置

## 寫作規範
- 語氣：輕鬆直接，像朋友講解
- 程式碼區塊必須標註語言
- Front Matter 必須包含 title/date/tags/description

## 發布流程
git add source/_posts/具體檔案
git commit -m "post: 文章標題"
git push
```

### Skill 結構

把重複操作定義成 Skill，放在 `.claude/commands/` 下，檔名就是命令名。核心結構就三部分：

```markdown
# Skill 名稱

## 用法
/blog-xxx

## 執行流程
1. 第一步做什麼
2. 第二步做什麼
...

## 注意事項
- 邊界條件
```

Skill 本質上就是一份結構化的 prompt，告訴 Claude 遇到這個命令時該按什麼步驟執行。

### Hook 最小設定

最實用的一組 Hook 是「建置驗證」——在 `git commit` 前自動檢查：

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "cd \"$CLAUDE_PROJECT_DIR\" && your-build-command 2>&1 || { echo '建置失敗，禁止提交' >&2; exit 2; }"
        }]
      }
    ]
  }
}
```

把 `your-build-command` 換成你的建置命令（`hexo generate`、`hugo`、`jekyll build`），就完成了最基本的安全網。

---

## 系列導覽

- 目錄：[Claude Code 實戰進階 · 目錄](/zh-tw/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 上一篇：[用 Claude Code 從零建置一個 Go 後端專案](/zh-tw/2026/04/07/ai-tools/claude-code-real-project-go-backend/)
- 下一篇：[打造你的 Claude Code 狀態列：一個 Shell 腳本的誕生](/zh-tw/2026/04/17/ai-tools/claude-code-custom-statusline/)
