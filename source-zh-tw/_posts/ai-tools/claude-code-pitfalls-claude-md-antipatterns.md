---
title: 寫好 CLAUDE.md 的 7 個反模式
date: 2026-04-07 13:00:00
updated: 2026-04-07 13:00:00
tags:
  - Claude Code
  - 上下文與規則
categories:
  - AI 工具系列
series: claude-code-advanced
series_index: 3
description: CLAUDE.md 是你最重要的設定檔。但寫錯了比不寫更糟——7 個常見反模式與對應的正確做法。
cover: /img/covers/claude-workflow.webp
---

CLAUDE.md 的內容每次對話都會載入到上下文視窗裡。一份 700 行的 CLAUDE.md 大約佔用 8000-10000 token，而 Claude Code 的上下文視窗總共 200K token——看起來比例不大，但加上你的提問、程式碼檔案、對話紀錄，這些空間消耗得很快。CLAUDE.md 寫得越臃腫，留給實際工作的空間就越少。

這篇文章把我踩過的 7 個坑歸納成三組：規則怎麼寫、放在哪裡、怎麼維護。每組都有錯誤範例與修正方式，最後附上一張速查表。

<!-- more -->

---

## 規則撰寫三原則：短、有方向、具體

7 個反模式裡有三個都與「規則本身寫得不好」有關：寫得太長（反模式 1）、只禁不導（反模式 2）、太抽象（反模式 7）。以下歸納成三個原則來說明。

### 原則一：控制在 200 行以內

把專案裡的所有規範、歷史決策、架構說明全塞進 CLAUDE.md，看起來很全面，但 Claude 每次對話都要重讀一遍這些內容。200 行以內的 CLAUDE.md 大約佔用 2000-3000 token，是合理的開銷；超過 500 行就該考慮精簡了。

專案背景、架構決策紀錄可以放在獨立的文件裡，CLAUDE.md 裡提一句「架構決策見 docs/adr/」就夠了，Claude 需要時會自己去找。

```markdown
# CLAUDE.md 推荐结构（约 100 行）

## 项目信息（5-10 行）
框架、语言、数据库、关键目录

## 代码规范（15-20 行）
命名、错误处理、日志等日常开发中最常用的约定

## 注意事项（5-10 行）
安全要求、不能做的事情

## 常用命令（5 行）
build、test、deploy
```

### 原則二：正面指令優於負面禁令

只寫「不要做什麼」的問題在於：Claude 知道不能做 A，但它不知道該做 B 還是 C。例如「不要用 fmt.Println」，Claude 可能會改用 log.Println，但你其實希望它用專案自訂的 logger。

每條禁令都搭配正確做法：

```markdown
# 错误：只有禁止
- 不要用 fmt.Println
- 不要硬编码
- 不要忽略错误

# 正确：禁止 + 方向
- 日志用 internal/logger，不要用 fmt.Println
- 密钥从环境变量读取，不要硬编码
- 所有错误必须显式处理并返回，不要用 _ 忽略
```

### 原則三：具體到可執行

「保持程式碼整潔」、「遵循最佳實踐」這類規則對 Claude 來說等於沒說。「整潔」與「高品質」對不同的人而言意味著完全不同的事。Claude 可能認為每個函式都加上 10 行註解才是高品質，而你覺得註解應該只在必要時才加。

把抽象規則替換成具體操作：

```markdown
# 抽象 → 具体
"保持代码整洁"       → "所有公共函数必须有 godoc 注释，私有函数不需要"
"写高质量代码"       → "所有函数不超过 50 行，超过就拆分"
"遵循最佳实践"       → "错误处理用 internal/errors 包的 Wrap 方法，不直接返回 error"
"注意安全性"         → "所有 SQL 查询使用参数化，禁止字符串拼接 SQL"
```

判斷標準：Claude 看到這條規則後能不能直接執行、不需要猜測。如果可以，就是好規則。

---

## 職責邊界：全域 vs 專案 vs Hook

反模式 3（全域 CLAUDE.md 寫了專案規則）和反模式 6（該用 Hook 的寫進 CLAUDE.md）本質上是同一個問題：規則放錯了位置。

### 全域、專案、Hook 三層分工

| 設定層 | 檔案位置 | 生效範圍 | 適合放什麼 | 舉例 |
|--------|---------|---------|-----------|------|
| 全域 CLAUDE.md | ~/.claude/CLAUDE.md | 所有專案 | 通用工作習慣、語言偏好 | 「回覆用中文」、「優先使用非互動指令」 |
| 專案 CLAUDE.md | 專案根目錄 CLAUDE.md | 目前專案 | 專案特有約定、目錄結構、命名規範 | 「API 用 Gin 框架」、「資料庫用 PostgreSQL」 |
| Hook | .claude/settings.json | 目前專案 | 必須強制執行的規則 | 「提交前必須通過建置」、「禁止 rm -rf」 |

一個常見的錯誤：在全域 CLAUDE.md 裡寫「資料庫用 PostgreSQL」。結果切換到部落格專案時，Claude 還在試圖套用 PostgreSQL 的約定。

### Hook 硬約束 vs CLAUDE.md 軟約束

CLAUDE.md 的規則靠 Claude 主動遵守，但 Claude 不一定每次都記得。「每次提交前執行 hexo generate 檢查建置」這種必須執行的規則，應該用 Hook 強制執行。

Hook 的實際設定格式（`.claude/settings.json`）：

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "if": "Bash(git commit *)",
            "command": "hexo generate || { echo 'Hexo 构建失败，禁止提交' >&2; exit 2; }"
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "notify.sh"
          }
        ]
      }
    ]
  }
}
```

簡單判斷：如果違反這條規則會導致嚴重後果（建置失敗、資料遺失、資安漏洞），就用 Hook；如果只是偏好與風格問題，寫在 CLAUDE.md 就夠了。

---

## 維護陷阱：生成不改與過時不更新

反模式 4（用 Claude 生成 CLAUDE.md）與反模式 5（寫完不改）是一組：前者是起點錯了，後者是終點懶了。

### 生成不改：起點就偏了

開一個空專案請 Claude「幫我寫一份 CLAUDE.md」，拿到的通常是泛泛的標準規範——「遵循 Go 最佳實踐」、「寫好註解」、「使用標準錯誤碼」。但我在 Go 後端專案裡用的不是標準 HTTP 錯誤碼，而是自訂的業務錯誤碼體系。Claude 生成的 CLAUDE.md 完全沒提到這一點。

CLAUDE.md 的價值不在於格式多標準，而在於它反映了你對專案的真實理解。可以讓 Claude 幫忙產出初稿，但必須逐條審閱，把不符合實際情況的規則改掉。

### 過時不更新：規則變成誤導

專案初期的 CLAUDE.md 寫好後幾個月都不動，但專案一直在演進。「所有 API 回傳 JSON」的規則，現在可能已經改成「部分 API 回傳 Protobuf」。過時的規則比沒有規則更糟糕——它會把 Claude 引向錯誤方向。

**什麼時候該更新 CLAUDE.md：**

```markdown
# CLAUDE.md 更新触发时机
- 发现 Claude 的输出不符合预期 → 补充正确规则
- 项目引入新框架或新工具 → 添加相关约定
- 团队做了新的技术决策 → 更新对应规则，删除旧的
- 删除或重构了某个模块 → 清理相关规则
- 定期回顾（建议每月一次）→ 删除不再适用的规则
```

發現 Claude 行為異常時的操作流程：先看 CLAUDE.md 裡有沒有相關規則 → 沒有，就補一條具體規則 → 有了但還是不遵守，代表規則太抽象或該升級為 Hook。

---

## 速查表

| 反模式 | 表現 | 正確做法 | 設定位置 |
|--------|------|---------|---------|
| 大而全 | 700 行塞滿所有規範 | 200 行以內，只寫日常開發需要的 | 專案 CLAUDE.md |
| 只有不要 | 列一堆禁令卻沒方向 | 每條禁令都搭配正確做法 | 專案 CLAUDE.md |
| 全域寫專案規則 | ~/.claude/CLAUDE.md 寫框架名稱 | 全域只放通用習慣，專案規則放專案目錄 | 全域 vs 專案 |
| Claude 生成不改 | 直接沿用生成結果 | 逐條審閱，依實際情況修改 | 專案 CLAUDE.md |
| 寫完不改 | 幾個月不更新 | 每月回顧 + 遇到問題就補規則 | 專案 CLAUDE.md |
| 該用 Hook 的寫進 CLAUDE.md | 提交前檢查寫在 CLAUDE.md | 必須執行的規則用 Hook 強制執行 | .claude/settings.json |
| 規則太抽象 | 「遵循最佳實踐」 | 具體到可執行的操作指令 | 專案 CLAUDE.md |

**最小可用 CLAUDE.md 範本**（直接複製修改）：

```markdown
# 项目名

## 项目信息
- 框架/语言：
- 关键目录：

## 代码规范
- 命名风格：
- 错误处理：
- 日志工具：

## 禁止事项
- 不要 xxx，改用 yyy（每条都带方向）

## 常用命令
- 构建：
- 测试：
- 部署：
```

一份好的 CLAUDE.md 不在於涵蓋面多廣，而在於每條規則都精準、具體、可執行。先把這三點做到，其他的再於維護過程中慢慢補上。

---

## 系列導覽

- 目錄：[Claude Code 實戰進階 · 目錄](/zh-tw/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 上一篇：[上下文爆了怎麼辦：Claude Code 長任務生存指南](/zh-tw/2026/04/07/ai-tools/claude-code-pitfalls-context-management/)
- 下一篇：[怎麼給 Claude Code 下指令：Prompt 技巧實戰](/zh-tw/2026/04/07/ai-tools/claude-code-mindset-prompting/)
