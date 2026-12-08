---
title: Claude Code 高頻故障排除 FAQ：認證、MCP、Hooks 與上下文速查
date: 2026-12-08 13:30:00
updated: 2026-12-08 13:30:00
tags:
  - Claude Code
  - 工程化實戰
  - 工作流與入門
categories:
  - AI 工具系列
description: Claude Code 6 類高頻故障速查：401 認證與代理衝突、上下文爆滿止血、MCP 斷線與 stdout 汙染、Hooks 不觸發或無窮迴圈、權限彈窗設定，以及 Subagents 並行避坑。
cover: /img/ai-tools/claude-code-faq-cover.webp
---

日常高強度用 **Claude Code** 改儲存庫，真正拖慢節奏的往往不是寫程式碼本身，而是中途冒出來的六類故障：登入 401、長對話失憶、MCP 斷線、Hook 失效或無窮迴圈、權限彈窗洗版，以及並行改髒檔案。

這篇不談基礎入門，只留**症狀 → 結論 → 可複製指令**的排錯速查表。出問題先按下面這張路由表 30 秒定位歸屬，想看底層原理再點每節末尾的深度連結。

<!-- more -->

---

## 一、拿到報錯怎麼 30 秒定位歸屬？

先別急著重裝或刪設定目錄。遇到異常先跑 `claude doctor`，再按表象直接跳到對應章節排查：

| 現場表象 | 先跑哪條指令 | 直接跳哪一節 |
| :--- | :--- | :--- |
| 啟動卡死、401/403、找不到指令 | `claude doctor` + `env \| grep -iE 'ANTHROPIC\|PROXY'` | 第二節：認證與網路 |
| 回答變笨、忘規則、Token 飆升 | 工作階段內執行 `/context` 與 `/cost` | 第三節：上下文止血 |
| MCP 報 `Connection closed` 或啟動極慢 | `claude mcp list` + 脫離用戶端直跑伺服端 | 第四節：MCP 排錯 |
| Hook 沒攔住指令，或 Stop 無限重試 | `claude --debug` + 管線重播 JSON 測結束代碼 | 第五節：Hooks 排查 |
| 每步彈核准、沙盒誤攔、Bash 卡住 | 檢查 `settings.json` 的 `allow`/`deny` 規則 | 第六節：權限與沙盒 |
| 多任務並行改壞同一個檔案 | 核對 Subagent 檔案邊界或 worktree 隔離 | 第七節：並行與選型 |

---

## 二、安裝、登入認證與代理報錯怎麼排查？

**一句話結論**：九成 401/403 故障不是帳號壞了，而是 Shell 殘留的 `ANTHROPIC_API_KEY`、`ANTHROPIC_BASE_URL` 或失效代理覆蓋了 OAuth 登入狀態。

很多人剛登入完 Pro/Max 訂閱，終端機裡卻還在報餘額不足或 401。根因在於 `.bashrc` 或 `.zshrc` 裡曾 export 過舊 API Key，而環境變數優先度高於互動式登入憑證。

```bash
# 1. 執行內建健檢（核對安裝路徑、認證方式與更新通道）
claude doctor

# 2. 檢查目前 Shell 是否殘留衝突環境變數
env | grep -iE 'ANTHROPIC|CLAUDE|HTTP_PROXY|HTTPS_PROXY|NO_PROXY'

# 3. 剝離變數做最小重現測試（正常應直接回傳 pong 且結束代碼為 0）
env -u ANTHROPIC_API_KEY -u ANTHROPIC_BASE_URL claude -p "ping"

# 4. 開啟除錯日誌，確認請求實際發往哪個端點
claude --debug
```

| 常見症狀 | 高機率根因 | 最快修復動作 |
| :--- | :--- | :--- |
| `401 Unauthorized` / API Key 無效 | 舊 `ANTHROPIC_API_KEY` 覆蓋 OAuth | `unset ANTHROPIC_API_KEY` 後重跑 `/login` |
| 一直轉圈或 `ETIMEDOUT` / `ECONNRESET` | 終端機未走代理，或代理連接埠失效 | 跑 `curl -I https://api.anthropic.com` 核對代理 |
| `command not found: claude` | 安裝目錄未進 `PATH` 或多版本衝突 | `which -a claude` 清理殘留並保留單一路徑 |
| 企業內網 TLS 憑證驗證失敗 | 代理攔截替換了憑證 | 設 `NODE_EXTRA_CA_CERTS`，絕不關閉全域 TLS 驗證 |

完整 CLI 參數與環境排錯可對照 [精讀官方文件：故障排除](/zh-tw/2026/03/05/ai-tools/official-docs/troubleshooting/) 與 [Claude Code CLI 實戰速查手冊](/zh-tw/2026/04/03/ai-tools/claude-code-cli-cheatsheet/)。

---

## 三、上下文爆滿、反覆失憶與 Token 暴漲怎麼止血？

**一句話結論**：上下文超過 60%–70% 模型就會明顯降智。`CLAUDE.md` 保持精簡，切任務立刻 `/clear`，同任務長對話提前帶重點 `/compact`。

別迷信 200K/1M 視窗就什麼都往裡倒。實戰裡真正燒乾預算的通常是三樣東西：幾千行未截斷的測試堆疊、動輒幾百行的百科式 `CLAUDE.md`，以及掛了一堆全量展開 Schema 的 MCP Server。

```bash
# 互動工作階段內隨時健檢佔比與費用
/context     # 檢視系統提示、MCP、Rules、歷史訊息各自佔比
/cost        # 檢視本工作階段累計 Token 消耗

# 同任務切階段時，帶明確保留項壓縮上下文
/compact 保留已完成檔案清單、目前架構決策與待修的 2 個單元測試，丟棄歷史日誌

# 換到無關新需求時直接清場，比 /compact 更乾淨省錢
/clear
```

{% note info %}
日常控預算記住三條線即可：第一，`CLAUDE.md` 只留建置指令、紅線和目錄索引，詳細 SOP 拆進按需載入的 `SKILL.md`（見 [寫好 CLAUDE.md 的 7 個反模式](/zh-tw/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/)）；第二，跑測試或查日誌時加 `| tail -n 80` 截斷雜訊；第三，跨十幾個檔案的唯讀調研交給 Subagent 回傳摘要，別把原始碼全倒進主工作階段。
{% endnote %}

更多長任務預警訊號見 [上下文爆了怎麼辦：Claude Code 長任務生存指南](/zh-tw/2026/04/07/ai-tools/claude-code-pitfalls-context-management/)。

---

## 四、MCP Server 連不上、啟動逾時或汙染上下文怎麼辦？

**一句話結論**：本機 `stdio` MCP 最常見的死因是伺服端往 `stdout` 印了非 JSON 日誌，或非登入 Shell 找不到 `node`/`npx` 路徑。

MCP（Model Context Protocol，模型上下文協定）的 `stdio` 通道把 `stdout` 嚴格留給 JSON-RPC 訊框。哪怕腳本啟動時只多印了一句 `console.log("ready")`，用戶端解析就會直接斷線。

```bash
# 1. 檢視所有已設定 MCP Server 的作用域與健康狀態
claude mcp list

# 2. 檢視單一 Server 的實際啟動指令與環境變數
claude mcp get <server-name>

# 3. 脫離用戶端直跑伺服端，驗證 stdout 是否純淨（應靜默等待 stdin）
<your-mcp-command> <args> 2>/tmp/mcp-stderr.log
```

| 報錯現象 | 典型原因 | 解決方式 |
| :--- | :--- | :--- |
| `Connection closed` / `Failed to parse JSON` | 伺服端往 `stdout` 印日誌，或 `.bashrc` 輸出歡迎語 | 診斷日誌改寫 `stderr`，啟動指令用絕對路徑繞開互動 Shell |
| `ENOENT` / 找不到 `npx` 或 `node` | NVM/fnm 路徑在非登入 Shell 下未載入 | 在 `.mcp.json` 寫絕對路徑，或套輕量 wrapper 補 `PATH` |
| 專案 `.mcp.json` 設了卻不生效 | 專案層級 MCP 首次需要明確信任核准 | 啟動時確認核准，或核對 `settings.json` 白名單設定 |
| 一開工作階段就佔 2 萬 Token 或拉起容器 | 全域掛載過多重型 MCP 且冷啟動拉起程序 | 依專案按需掛載，或前置一層延遲載入 stdio 代理 |

MCP 作用域規範見 [精讀官方文件：透過 MCP 將 Claude Code 連接到工具](/zh-tw/2026/03/18/ai-tools/official-docs/mcp/)；延遲載入代理實作見 [MCP 延遲載入代理實戰](/zh-tw/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)。

---

## 五、Hooks 不觸發、靜默失效或陷入無窮迴圈怎麼修？

**一句話結論**：Hooks 排錯只盯四點——`matcher` 大小寫、結束代碼（`0` 放行 / `2` 硬阻斷）、`stop_hook_active` 防重入，以及單次耗時是否壓在 1 秒內。

排查 Hook 最穩的方式不是反覆跟 Agent 對話碰運氣，而是直接用管線餵一段模擬 JSON 負載離線跑腳本，先看真實結束代碼和 `stderr`：

```bash
# 1. 除錯模式觀察 Hook 匹配與執行結果
claude --debug

# 2. 離線構造 stdin JSON 重播測試 Hook 腳本
echo '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"rm -rf /tmp/demo"}}' \
  | python3 .claude/hooks/guard.py
echo "exit_code=$?"
# 預期結果：命中阻斷時 stderr 印出原因且輸出 exit_code=2；放行時輸出 exit_code=0
```

寫生產級 Hook 容易踩的坑主要集中在四個地方。首先是 `matcher` 嚴格區分大小寫，攔截指令要寫 `Bash`、`Edit`、`Write`，寫成小寫 `bash` 會直接略過，設完建議用 `/hooks` 核對載入清單。其次是結束代碼語意：`exit 0` 放行，`exit 2` 才會硬阻斷並把 `stderr` 原因回饋給模型；如果腳本自己語法報錯回傳 `exit 1`，系統往往只記為非阻斷錯誤並繼續執行，表面看就像「靜默沒攔住」。

另外兩個線上高發雷區是無窮迴圈和卡頓。`Stop` Hook 必須讀取輸入 JSON 中的 `stop_hook_active` 欄位——為 `true` 時代表已是上一輪攔截後的重試，必須放行或限次，否則 lint 修不好就會永久鎖死。同時，同步 Hook 只應對 `git diff` 改動到的檔案做 `<1s` 增量檢查，絕不要在每次 `PostToolUse` 裡跑全倉建置。

協定欄位見 [精讀官方文件：Hooks 參考](/zh-tw/2026/03/27/ai-tools/official-docs/hooks/)，生產案例見 [用 Hooks 守護你的 Claude Code 工作流](/zh-tw/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/)。

---

## 六、權限彈窗洗版、沙盒誤攔或指令卡住怎麼設定？

**一句話結論**：不要為了圖省事在宿主機全程開 `--dangerously-skip-permissions`；用 `settings.json` 把唯讀/單元測試放進 `allow`，把破壞性操作鎖進 `deny` 才穩妥。

下面這份最小權限範本可以直接放到 `~/.claude/settings.json` 或專案層級 `.claude/settings.json`，既能消除日常 90% 的重複彈窗，也能守住刪庫和讀金鑰的底線：

```json
{
  "permissions": {
    "allow": [
      "Bash(git status)",
      "Bash(git diff *)",
      "Bash(git log *)",
      "Bash(npm test *)",
      "Bash(npm run build)",
      "Bash(pytest *)"
    ],
    "deny": [
      "Bash(rm -rf /*)",
      "Bash(git push --force *)",
      "Bash(git reset --hard *)",
      "Read(.env*)",
      "Read(**/*secret*)"
    ]
  }
}
```

{% note warning %}
注意兩處邊界：第一，`permissions.allow/deny` 中的萬用字元前留空格（如 `git diff *`）才能守住詞邊界，且它屬於前綴匹配，要防管線或 `bash -c` 繞過仍需疊加 `PreToolUse` Hook 或沙盒。第二，指令看似「卡死」往往不是權限沒過，而是觸發了互動式分頁器或常駐服務（如未帶 `--no-pager` 的 `git log` 或前景 `npm run dev`），在規則裡強制非互動參數即可避免逾時。
{% endnote %}

規則優先度見 [精讀官方文件：Claude Code 設定](/zh-tw/2026/03/17/ai-tools/official-docs/settings/)，人機邊界劃分見 [什麼時候該信任 Claude Code，什麼時候自己來](/zh-tw/2026/04/07/ai-tools/claude-code-mindset-trust/)。

---

## 七、Subagents 並行改壞檔案怎麼辦？何時該搭配 Antigravity？

**一句話結論**：多個寫入型 Subagents 共用同一工作目錄必然互相踩髒；並行寫程式碼必須劃清不重疊的檔案邊界或開獨立 git worktree 隔離，涉及原生瀏覽器控制或長時多 Agent 編排時直接搭配 Google Antigravity（AGY）。

| 場景需求 | 推薦方案 | 避坑要點 |
| :--- | :--- | :--- |
| 多模組唯讀調研 / 程式碼稽核 | Claude Code 唯讀 Subagents | 收窄子代理工具集為唯讀，只回傳結構化結論 |
| 並行改動多個獨立模組 | 明確檔案所有權，或啟用獨立 worktree | 絕不讓兩個寫入型 Subagent 同時改同一份鎖定檔或組態 |
| 瀏覽器自動化、`/swarm` 協作板、排程任務 | 搭配 Google Antigravity（AGY） | 複用同一套 `AGENTS.md`、Skills 與雙協定 Hooks |

同時使用兩款工具時，可直接對照這三篇配套文件：
- 對標 FAQ：[Google Antigravity（AGY）高頻實戰 FAQ：安裝登入、/fork 分岔對話、Browser Extension 與多工作階段避坑速查](/zh-tw/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 選型指南：[Google Antigravity（AGY）vs Claude Code 實戰選型與雙工具協作指南](/zh-tw/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- 跨工具架構：[一套規範驅動雙工具：AGENTS.md、Skills 與 MCP 跨工具複用架構](/zh-tw/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)

---

## 總結：5 條故障急救自檢清單

下次 Claude Code 不對勁，按順序跑完這 5 條，絕大多數現場問題 1 分鐘內就能定位：

1. `claude doctor` 查安裝、認證與環境警告；
2. `env | grep -iE 'ANTHROPIC|CLAUDE|PROXY'` 排變數覆寫；
3. `/context` 配合 `/compact` 或 `/clear` 給上下文止血；
4. `claude mcp list` 查 MCP 連線狀態與 `stdout` 汙染；
5. `claude --debug` 看 Hook 匹配、結束代碼與事件流。

想按體系補全實戰方法論，回到 [Claude Code 實戰進階 · 目錄](/zh-tw/2026/04/07/ai-tools/claude-code-advanced-series-index/) 或 [Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/) 按需查閱即可。
