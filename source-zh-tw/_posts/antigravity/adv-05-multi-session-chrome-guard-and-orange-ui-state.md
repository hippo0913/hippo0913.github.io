---
title: 多工作階段並行操控 Chrome 不打架：分頁歸屬隔離、桌面輸入互斥與第六色狀態燈實戰
date: 2026-11-30 16:55:00
updated: 2026-11-30 16:55:00
tags:
  - Antigravity
  - Gemini
  - 工程化實戰
categories:
  - Antigravity 實戰
series: antigravity-advanced
series_index: 5
description: 多個 agy 工作階段同時操作共用 Chrome 或桌面鍵盤滑鼠時，要怎麼防止互關分頁、搶視窗焦點、鍵鼠打架？拆解基於 CDP targetId 的雙向 MCP 代理護欄、實體桌面輸入租約互斥鎖，以及帶有 15 秒防閃爍保持視窗的 🟠 第六色終端機標題狀態。
cover: /img/antigravity/adv-05-cover.webp
---

前幾篇把 `agyr`、五色標題通知與 Chrome MCP 延遲載入都跑順之後，新的甜蜜煩惱很快出現了：**現在我經常同時開著三四個終端機分割視窗，讓多個 `agy` 工作階段並行處理任務。**

只要它們各自乖乖改程式碼，一切都相安無事；但只要其中兩個工作階段同時開始操控瀏覽器，或某個工作階段呼叫了 `xdotool` / `wmctrl` 動到桌面，麻煩立刻找上門：

1. **互踩分頁**：所有工作階段共用同一個偵錯 Chrome 實例（`127.0.0.1:9223`），工作階段 B 一不留神就可能點錯、跳轉甚至關掉工作階段 A 正在偵錯的頁面。
2. **狂搶視窗焦點**：背景工作階段突然呼叫一個 `select_page(bringToFront=true)`，Chrome 視窗直接彈到螢幕最前面，打斷你手邊正在打字的工作。
3. **看不出誰在動介面**：終端機標題列的五色狀態燈（🔴/🔵/🟡/🟣/🟢）裡，跑程式碼跟操控介面全都是 `🟣`，餘光掃過去根本分不清哪個分割視窗正在動我的瀏覽器或桌面。

這篇記錄我把多工作階段瀏覽器／桌面並行控制補齊的完整過程：不犧牲多工作階段並行效率，透過**雙向 MCP 代理實作分頁歸屬硬隔離**、透過**詞法級 Hook 為實體鍵鼠加上租約互斥鎖**，並為終端機標題列新增帶有 **15 秒防閃爍保持視窗**的第 6 色狀態燈 **`🟠`**。

<!-- more -->

![多工作階段 Chrome 分頁歸屬隔離、實體桌面互斥鎖與第六色狀態燈架構](/img/antigravity/adv-05-chrome-guard-architecture.webp)

---

## 一、先定邊界：為什麼不給 Chrome 上全域互斥鎖？

動手之前先拆解了三種備選方案的利弊，差別非常直觀：

| 方案 | 核心做法 | 優點 | 致命短板 |
| :--- | :--- | :--- | :--- |
| **全域 Chrome 互斥鎖** | 在 Hook 裡加檔案鎖，同一時間只允許一個工作階段呼叫 Chrome MCP | 實作最簡單 | 工作階段 A 跑長流程頁面偵錯時，工作階段 B 直接被卡死，極易撞上 Hook 逾時 |
| **每工作階段獨立 Chrome 實例** | 每個工作階段動態分配偵錯埠與獨立 Profile | 隔離最徹底 | 登入狀態（Cookie）全部遺失、記憶體成倍暴漲，[第 2 篇](/zh-tw/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)的分頁歸組擴充功能也失去意義 |
| **分層並行防護（最終採用）** | **Chrome 走共用實例 + 代理層分頁歸屬護欄 + 防搶焦點；實體鍵鼠走跨工作階段租約互斥鎖** | 保留共用登入狀態、多工作階段真並行、互不誤操作、零額外記憶體 | 需要將延遲載入腳本升級為雙向 JSON-RPC 代理 |

背後的原則很簡單：**能按資源粒度隔離的（瀏覽器分頁），堅決並行隔離；天生全域唯一的實體資源（滑鼠、鍵盤、視窗焦點），才老老實實循序加鎖。**

---

## 二、翻完 `chrome-devtools-mcp` 原始碼，躲過 `pageId` 最大的坑

一開始我差點想偷懶：既然 `chrome-devtools-mcp` 裡的 `click`、`navigate_page`、`close_page` 都要顯式傳入 `pageId`，而且我已經開了 `--backgroundNewPages`，那直接把 `pageId` 記到共用鎖檔案裡不就完了？

順手翻了一遍 `chrome-devtools-mcp`（v1.14.0）的 `McpContext.js` 原始碼，瞬間一身冷汗——**`pageId` 根本不是全域 ID，而是每個 MCP 子程序自己從 1 開始獨立遞增的區域計數器（`let nextPageId = 1`）！**

這意味著：
- 工作階段 A 與工作階段 B 各自拉起一個 `chrome-devtools-mcp` 子程序；
- 工作階段 A 眼裡的 `pageId: 2` 可能是後台管理頁，工作階段 B 眼裡的 `pageId: 2` 可能是文件頁；
- 如果直接拿區域 `pageId` 做跨程序歸屬登記，防線不僅無效，還會精準誤殺。

真正跨程序唯一且穩定的識別碼，是 Chrome **CDP**（Chrome DevTools Protocol，Chrome 底層偵錯協定）的 `GET http://127.0.0.1:9223/json/list` 回傳的 **`targetId`**。因此跨工作階段隔離必須多做一層對應：**每個代理程序在記憶體裡維護 `local_page_id ↔ targetId`，磁碟共用鎖檔案只存全域 `targetId → owner_pid`**。

---

## 三、把延遲載入腳本升級成雙向 MCP 代理

[第 2 篇](/zh-tw/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)裡的 `~/.gemini/bin/chrome-devtools-mcp-lazy.py` 原本只是個單向 stdin 轉發器（攔截首次 `tools/call` 時拉起 Chrome，stdout 直接繼承透傳）。為了取得 MCP 回應裡的頁面清單並執行越權攔截，我把它升級成了**雙向 JSON-RPC stdio 代理**（主執行緒讀 stdin、背景執行緒 `pump_stdout` 讀子程序 stdout）。

多工作階段並行護欄的完整互動流程如下：

{% mermaid %}
sequenceDiagram
    participant A as AGY 工作階段 A (代理 PID 101)
    participant B as AGY 工作階段 B (代理 PID 202)
    participant REG as .tab-owners.json (flock)
    participant CDP as Chrome CDP /json/list

    A->>CDP: 呼叫 new_page 前拍快照 before_ids
    A->>CDP: 新增分頁完成後取差集 → targetId=T1
    A->>REG: 加上檔案鎖認領 T1 → owner_pid=101
    B->>CDP: list_pages 取得頁面並對應 local_id ↔ targetId
    B->>REG: 查詢歸屬並清理已終止 PID / 已關閉分頁
    Note over B: 為回應附加標註：<br/>T1 [owned by another active session - DO NOT TOUCH]
    B->>B: 若模型仍嘗試 click/close T1 → 代理直接短路回傳 isError: true
    Note over B: 底層 Chrome MCP 收到的越權呼叫為 0
{% endmermaid %}

核心拆成 4 個細節，全部以 Python 標準函式庫實作（Linux/macOS 走 `fcntl.flock`，Windows 自動切換 `msvcrt.locking`）：

### 1. 檔案鎖歸屬表 + 自動清理防殭屍鎖

共用歸屬表放在偵錯 Profile 目錄下（`~/.local/share/chrome-mcp-profile/.tab-owners.json`），搭配 `.tab-owners.lock`。每次讀寫前自動執行兩道清理：
- 用 `os.kill(pid, 0)` 探測歸屬程序是否存活，已結束的工作階段立即回收；
- 對照目前 CDP `/json/list` 的活躍集合，已被關掉的分頁順手刪除。

### 2. `new_page` 差集認領 + `list_pages` 軟硬雙保險

- **認領**：收到 `new_page` 請求前先抓一次 `/json/list` 記下 `before_ids`；收到成功回應後再抓一次取差集，精準認領新建的 `targetId` 並綁定本程序的 `local_page_id`。
- **軟提示**：`pump_stdout` 攔截帶有 `## Pages` 的回應文字，為自己的分頁附加 `[yours]`，為其他活躍工作階段的分頁附加 `[owned by another active session - DO NOT TOUCH]`，讓模型先看清楚歸屬。
- **硬攔截**：如果模型無視提示，依然對其他活躍工作階段擁有的 `pageId` 呼叫 `click`、`fill`、`navigate_page`、`close_page` 等任意工具，代理層直接攔截短路並回傳 MCP 錯誤：

```python
# chrome-devtools-mcp-lazy.py 核心攔截段（去敏精簡）
page_id = arguments.get("pageId")
if isinstance(page_id, int) and tool_name not in {"new_page", "list_pages"}:
    blocking_pid = registry.check_blocking_owner(page_id)
    if blocking_pid is not None:
        write_client(
            {
                "jsonrpc": "2.0",
                "id": msg.get("id"),
                "result": {
                    "isError": True,
                    "content": [
                        {
                            "type": "text",
                            "text": (
                                f"Blocked: pageId {page_id} is owned by another active AGY session "
                                f"(pid {blocking_pid}). Use one of your own tabs or call new_page to open a separate tab."
                            ),
                        }
                    ],
                },
            }
        )
        continue
```

{% note info %}
**特意放行「無主分頁」**：如果某個分頁是你手動在偵錯 Chrome 裡點開（例如人工先登入、過驗證碼，再交給 AGY 接手），它在 `.tab-owners.json` 裡沒有歸屬 PID，任何工作階段都可以正常操作，不會誤傷人機協作。
{% endnote %}

### 3. 壓制 `select_page` 搶焦點

就算已經開了 `--backgroundNewPages`，模型切換分頁時仍可能對 `select_page` 傳入 `bringToFront: true`，把整個 Chrome 視窗拉到螢幕最前面。代理層直接將這條參數壓制成 `false`：

```python
allow_focus = os.environ.get("AGY_CHROME_ALLOW_FOCUS", "0") == "1"
if tool_name == "select_page" and not allow_focus and arguments.get("bringToFront"):
    arguments["bringToFront"] = False
    modified = True
```

真遇到需要強制將瀏覽器置頂的特殊情境，臨時設定 `AGY_CHROME_ALLOW_FOCUS=1` 就能放行。

---

## 四、實體桌面輸入互斥鎖：詞法級辨識 + 租約排隊

瀏覽器分頁可以隔離並行，但**實體滑鼠、鍵盤、剪貼簿與桌面視窗控制指令**（`xdotool`、`ydotool`、`wmctrl`、`xclip`、`scrot`、`osascript`、`pyautogui`/`pynput` 等）整台機器只有一套，兩個工作階段同時送出就會互相打亂游標與輸入。

我新增了一個獨立 Hook 腳本 `~/.gemini/config/hooks/ui-action-state.py`，把「辨識 UI 動作 + 實體桌面互斥 + 更新標題列狀態」收斂在一個輕量腳本裡（單次呼叫實測約 **25 ms**）：

### 1. 詞法級指令頭解析，杜絕 `grep xdotool` 誤判

千萬不要用簡單的子字串正規表示式去比對 `CommandLine`——否則你讓 Agent 搜尋一下 `grep -n xdotool title.py` 或 `echo "xdotool"`，都會被誤判成「正在操控桌面」。

腳本使用 `shlex.shlex(..., punctuation_chars=";&|(){}\n")` 依語句分隔符號切出每個子指令，去除 `env`、`sudo`、`timeout`、`nice` 等前綴包裝器後，**只檢查真正執行的可執行檔名稱**（並遞迴拆解 `bash -c "..."` 與 `python3 -c "import pyautogui; ..."`）：

```python
# 命中的範例：
#   xdotool mousemove 100 200
#   env DISPLAY=:0 timeout 5 wmctrl -a Chrome
#   python3 -c "import pyautogui; pyautogui.click()"
#
# 零誤判放行的範例：
#   grep -n xdotool ~/.gemini/config/hooks/ui-action-state.py
#   echo "don't run xdotool"
```

### 2. 實體鍵鼠租約互斥鎖（Chrome 呼叫不排隊）

- 命中 `chrome` / `browser`：只寫入工作階段級 UI 狀態檔，**不加鎖**，多工作階段全速並行。
- 命中 `desktop`：搶佔 `/tmp/agy-ui-action/desktop-input.lease` 租約（由 `.lock` 檔案鎖保護）：
  - 鎖空閒／自己重入／租約超過 60 秒 TTL（防止崩潰死結）：立即取得並放行；
  - 被另一工作階段佔用：迴圈退避等待最多 **20 秒**；拿到就放行，逾時直接回傳 `{"decision": "deny", "reason": "..."}` 提示稍後重試；
  - `PostToolUse` 與 `Stop` 鉤子自動釋放租約。

### 3. 在 `hooks.json` 中獨立解耦掛載

不動原有的 `deny-docker` 與 `title-waiting-choice`，直接加入一個獨立的 `"title-ui-action"` 區塊：

```json
{
  "title-ui-action": {
    "PreToolUse": [
      {
        "matcher": ".*mcp.*|browser_.*|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ui-action-state.py start",
            "timeout": 25
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": ".*mcp.*|browser_.*|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ui-action-state.py end",
            "timeout": 5
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ui-action-state.py clear",
            "timeout": 5
          }
        ]
      }
    ]
  }
}
```

這裡故意沒有用 `.*` 全量比對，把高頻的 `read_file`、`edit_file`、`write_file` 排除在外，既能穩定捕獲 `chrome-devtools` 的 `call_mcp_tool`，又不會拖慢正常改程式碼的節奏。

---

## 五、第六色狀態燈 `🟠` 與 15 秒防閃爍保持視窗

[第 1 篇](/zh-tw/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)的 `~/.gemini/antigravity-cli/title.py` 原本有 5 種狀態燈，現在正式升級成 **6 色狀態機**：

| 優先順序 | 圓點 | 觸發條件 | 含義（瞄一眼就知道該不該管） |
| :-: | :-: | :--- | :--- |
| 1 | `🔴` | `agent_state == "error"` | 報錯了，需要介入 |
| 2 | `🔵` | `ask_question` 標誌存在且非 `idle` | 正在等你做多選題拍板 |
| 3 | `🟡` | `tool_confirmation_pending == true` | 等待指令／工具核准 |
| 4 | **`🟠`** | **正在執行且命中 UI 動作（含 15s 保持視窗）** | **這個工作階段正在操作瀏覽器或桌面介面** |
| 5 | `🟣` | `is_busy`（執行中／子代理／背景任務） | 正常思考、改程式碼、跑指令 |
| 6 | `🟢` | `idle` | 空閒待命 |

### 為什麼要加 15 秒防閃爍保持視窗？

實際操控瀏覽器時，動作是「離散脈衝式」的：呼叫一次 `click` 只耗時 200 ms → 模型思考 4 秒看快照 → 再呼叫一次 `fill` 耗時 300 ms。

如果 `PostToolUse` 一結束就立刻刪掉狀態檔，標題列就會在 `🟠` 與 `🟣` 之間瘋狂跳動，反而成了視覺干擾。

因此狀態流轉拆成三段：
1. **`PreToolUse` (`start`)**：原子寫入 `{"active": true, "ts": now, "kind": "chrome"}` → 立刻切 `🟠`；
2. **`PostToolUse` (`end`)**：**不刪檔案**，而是原子更新為 `{"active": false, "ts": now, "kind": "chrome"}` → `title.py` 在 `active: false` 時繼續保持 **15 秒** `🟠`，連續瀏覽器操作期間燈號一直穩亮橙色；停手超過 15 秒自動平滑回落 `🟣`；
3. **兩道防卡死容錯防線**：
   - `active: true` 超過 **180 秒**自動視為異常滯留，回落 `🟣`；
   - `Stop` 鉤子立即刪除狀態檔，且 `title.py` 只要偵測到 `idle`（`not is_busy`）就強制亮 `🟢`，絕不會出現「任務停了燈還一直亮橙色」的尷尬。

```python
# title.py 核心判斷邏輯
UI_HOLD_SECONDS = 15.0
UI_ACTIVE_STALE_SECONDS = 180.0

def is_ui_action_active(state_key: str) -> bool:
    state_file = UI_STATE_DIR / f"{state_key}.json"
    if not state_file.is_file():
        return False
    info = json.loads(state_file.read_text(encoding="utf-8"))
    age = time.time() - float(info["ts"])
    if age < -5.0:
        return False
    if info.get("active") is True:
        return age < UI_ACTIVE_STALE_SECONDS
    return age < UI_HOLD_SECONDS
```

---

## 六、上線前踩出的兩個真坑

寫完程式碼千萬別靠「看起來沒錯」就收工——這次專門寫了雙程序並行測試與實機 `agy -p` 端對端測試，果然當場抓出兩個藏得很深的坑：

### 坑 1：收到 `SIGTERM` 時代理程序卡住，差點留下殭屍分頁歸屬

雙程序自動化測試裡，我啟動工作階段 A 與工作階段 B 兩個真實 `chrome-devtools-mcp-lazy.py` 程序後，對工作階段 B 執行 `terminate()`（送出 `SIGTERM`），結果直接報 `subprocess.TimeoutExpired` 卡死了。

查出根因非常經典：
- 代理腳本裡的 `forward_signal()` 只把 `SIGTERM` 轉發給了子程序 `chrome-devtools-mcp`，**但主執行緒自己還死死阻塞在 `sys.stdin.buffer.readline()` 上**；
- 因為測試父程序還沒關 stdin 管線，主執行緒一直醒不過來，導致 `finally:` 裡的 `registry.release_all_mine()` 與子程序回收根本執行不到！

修復非常簡單乾淨：在 `forward_signal` 裡補上一句 `raise SystemExit(128 + signum)`，強制打斷主執行緒阻塞讀取、進入 `finally` 區塊釋放歸屬，並為子程序加上 `wait(timeout=2.0)` + `kill()` 收尾：

```python
def forward_signal(signum: int, _frame: object) -> None:
    if proc.poll() is None:
        try:
            proc.send_signal(signum)
        except ProcessLookupError:
            pass
    raise SystemExit(128 + signum)
```

改完重跑雙程序並行測試，結束耗時瞬間降到毫秒級，`.tab-owners.json` 歸屬紀錄秒清。

### 坑 2：改完 `hooks.json` 就在目前工作階段自測，為什麼燈一直不亮？

改完四個檔案後，我直接在**正在跑的目前工作階段**裡呼叫了一次 `chrome-devtools` `list_pages`，滿心期待標題列變橙——結果紋絲不動，`/tmp/agy-ui-action/` 連目錄都沒建。

排查後確認了 AGY CLI 的一個重要機制：**`hooks.json` 與 MCP 代理程序是在 `agy` 啟動時載入的，已執行的舊工作階段不會熱載入新 Hook。**

驗證方式也很直接：單獨啟動一個全新的 `agy -p` 工作階段（指定臨時 `AGY_UI_STATE_DIR`）呼叫一次 `list_pages`，立刻觀測到：
- `PreToolUse` → 寫入 `conv-<hash>.json`（`active: true`）
- `PostToolUse` → 更新為 `{"active": false, "ts": ..., "kind": "chrome"}`
- `Stop` → 工作階段結束自動清理檔案，0 殘留

最後把整套改動用[第 4 篇](/zh-tw/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)建好的 `sync.py push` 同步進私有環境備份儲存庫，換機或重灌照樣一條 `./init.sh` 全部還原。

---

## 小結

做到這裡，多終端機並行跑 `agy` CLI 的最後一塊短板也補齊了：

- **Chrome 多工作階段真並行**：共用登入狀態不掉線，靠 CDP `targetId` + 檔案鎖實作分頁級歸屬隔離與硬攔截，壓制 `bringToFront` 搶焦點，同時放行使用者手開的無主分頁；
- **實體桌面輸入不打架**：詞法級辨識杜絕 `grep` 誤觸發，跨工作階段租約互斥鎖自動排隊、逾時拒絕、防死結 TTL；
- **終端機標題一眼辨狀態**：新增第 6 色 **`🟠`** 與 15 秒防閃爍保持視窗，分割視窗裡誰在思考（`🟣`）、誰在等你拍板（`🔵`）、誰在動你的瀏覽器／桌面（`🟠`），餘光一掃全清楚。

---

## 系列導覽

- 上一篇：[本機 AGY 環境備份、跨平台改造與新機一鍵初始化實戰](/zh-tw/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
- 下一篇：[從單機組態到跨機工程化：專案級極速門禁、三外掛拆分與按需啟停實戰](/zh-tw/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)
- 目錄：[Google Antigravity（AGY）工程化實戰 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 基礎系列：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
