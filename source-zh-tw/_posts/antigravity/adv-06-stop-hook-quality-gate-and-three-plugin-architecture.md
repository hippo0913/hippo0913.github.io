---
title: 從單機組態到跨機工程化：專案級極速門禁、三外掛拆分與按需啟停實戰
date: 2026-12-01 10:45:00
updated: 2026-12-01 11:22:00
tags:
  - Antigravity
  - Gemini
  - 工程化實戰
categories:
  - Antigravity 實戰
series: antigravity-advanced
series_index: 6
description: 當 Antigravity CLI 同時跑在本機開發機、無桌面雲端主機與多個業務儲存庫時，如何用 <1s 增量 Stop 門禁搭配 transcriptPath 防無窮迴圈守住程式碼品質，拆成三個原生外掛並用一行 strip_keys 實作跨機按需啟停，以及對配額監控 agy-usage 與唯讀 Sidecar 的實測評估與克制取捨。
cover: /img/antigravity/adv-06-cover.webp
---

前五篇把 `agyr` 啟動器、MCP 延遲載入、Chrome 多工作階段分頁護欄，以及一套私有環境備份儲存庫都跑順了。但把這套體系真正鋪開到「**日常開發機 + 無桌面 Linux 雲端主機 + 多個並行業務儲存庫**」之後，很快又冒出四個更偏向團隊與多機治理的新問題：

1. **規範全靠「口頭交代」總有漏網之魚**：明明在 `AGENTS.md` 裡寫清了「部落格禁止 `git add .`、禁止洩漏本機路徑和內網 IP、Go 程式碼提交前跑架構檢查與 `gofmt`」，可一旦多工作階段趕工，Agent 還是偶爾直接結束回合，把帶瑕疵的改動留給下一輪人工善後。
2. **全域組態全混成一包，跨機同步開始打架**：開發機需要 Chrome DevTools MCP 和公司內網 Jira MCP，但無桌面雲端主機既沒有瀏覽器也沒有內網 VPN。以前所有 Hook、Skill 和 MCP 都堆在全域 `~/.gemini/config/hooks.json` 和 `mcp_config.json` 裡，一同步就全量覆寫，每次在雲端主機還原完還得手動註解。
3. **重度跑任務時對配額消耗沒有體感**：只看 `/usage` 瞬時餘量很難判斷當前任務消耗配額有多快、還要多久觸底；但又絕不想安裝來路不明的閉源監控或持續消耗 token 的背景 Agent。
4. **想摸透官方 Sidecar 機制，又怕常駐空轉**：Sidecar 能在背景監聽工作階段，但到底適不適合 CLI 場景、怎麼做到零 token 消耗，必須用最小範本實測而不是憑感覺猜測。

這篇記錄我把整套 AGY 環境升級到「**專案級極速門禁 + 原生三外掛拆分 + 跨機按需啟停**」，並對**配額觀測與 Sidecar 機制做實測評估與取捨**的完整過程和踩過的真實大坑。

<!-- more -->

![專案級品質門禁、三外掛架構與跨機按需啟停全景](/img/antigravity/adv-06-plugin-gate-architecture.webp)

---

## 一、專案級極速品質門禁：只查增量，絕不拖慢回合

在專案裡落地 `.agents/hooks.json` 時，第一條鐵律是**克制耗時**：`Stop` Hook 每次在 Agent 準備結束回答時都會觸發，如果往裡面塞全量單元測試或 `hexo generate`，每次對話結尾硬卡十幾秒，不出三天你就會自己把它刪掉。

因此我給兩個高頻儲存庫定下的硬指標是：**只檢查 `git status` 裡的增量變更檔案，總耗時壓在 1 秒以內**。

### 1.1 部落格儲存庫雙層防線（實測 36ms）

部落格儲存庫（Hexo + Butterfly）組態了 `PreToolUse` + `Stop` 兩道輕量門禁，由同一個 `.agents/hooks/blog-guard.py` 分發：

- **`PreToolUse`（`run_command`）**：用 Python `shlex` 把命令列依 `;` / `&&` / `|` 拆成獨立指令段，只檢查真實執行的指令名稱與參數——精確攔截 `git add .` / `-A` / `--all`（防止把草稿或無關未追蹤檔案一股腦全部暫存）和 `hexo server` / `npm run server`，同時避免把 `git commit -m "ban git add ."` 這類字串誤攔。
- **`Stop`（增量內容品質檢查）**：只掃描當前有改動或未追蹤的 `source/_posts/**/*.md`，四項全查實測 **36ms**：
  1. 必填 frontmatter（`title`、`date`、`categories`）是否齊全；
  2. 是否誤用了當前主題不相容的短代碼標籤；
  3. 敏感資訊紅線掃描（本機真實家目錄路徑、私有網段 IP、明文 Token / 私鑰區塊）；
  4. 正文與 `cover:` 引用的本機 `/img/...` 檔案是否真實存在於 `source/` 目錄。

### 1.2 業務程式碼儲存庫增量路由（四項全跑 < 0.9s）

在 Go + TypeScript + Protobuf 混合儲存庫裡，`.agents/hooks/opc-quality-gate.py` 先透過 `git status --porcelain=v1 -uall` 依檔案類型分流，**改了哪類檔案才觸發對應檢查**：

| 變更檔案類型 | 觸發檢查 | 實測耗時 |
| :--- | :--- | :---: |
| `*.go`（排除產出物） | `scripts/check-architecture.py` + `gofmt -l` | ~30ms |
| `frontend/**/*.{ts,tsx}`（排除產出物） | `pnpm --dir frontend typecheck` | ~390ms |
| `proto/**`、`buf*.yaml` | 協定產出物一致性檢查 `check-generated` | ~430ms |

### 1.3 踩出的核心大坑：`Stop` Hook 為什麼連撞 10 次無窮迴圈？

寫完門禁腳本並跑通單元測試後，我開了一個全新的 `agy -p` 工作階段故意製造違規場景做端對端測試。結果瞬間翻車：**`Stop` Hook 回傳 `{"decision": "continue", "reason": "..."}` 之後，即使我們在程式碼裡判斷了 `payload.get("continuationActive")`，Agent 在當前版本 CLI 下依然連撞了 10 次攔截，直到觸發 `MAX_FORCED_INVOCATIONS` 才強制結束！**

同時還暴露了第二個現實問題：多終端機並行開發時，儲存庫裡常常掛著隔壁工作階段未提交的髒檔案。如果本工作階段只是做一次純唯讀問答（根本沒改任何檔案），`Stop` Hook 掃到 `git status` 裡有別人的半成品就攔截當前工作階段，體驗會非常糟糕。

**根治方案：讀取 `transcriptPath` 尾部，一次解決「無窮迴圈」和「唯讀誤攔」兩個問題。**

`Stop` Hook 收到的 stdin payload 裡帶有 `transcriptPath`，指向當前工作階段的 JSONL 對話日誌。我們只讀取檔案末尾 256 KB，倒序掃到最近一筆 `USER_INPUT`（即本輪對話起點）：

1. 如果本輪已經出現過 `SYSTEM_MESSAGE` 包含 `"Stop hook blocked termination:"`，代表本輪已經攔截提醒過一次，直接放行——**硬性保證每輪最多攔截 1 次，徹底杜絕無窮迴圈**；
2. 如果本輪所有 `PLANNER_RESPONSE.tool_calls` 裡沒有任何寫入操作工具（`write_file`、`edit_file`、`run_command` 等），代表這是一次純唯讀問答，即使工作區裡有別的工作階段留下的髒檔案也直接放行，零誤報。

核心邏輯不到 45 行，可直接重用：

```python
MUTATING_TOOLS = {
    "write_file", "edit_file", "run_command",
    "write_to_file", "replace_file_content",
    "multi_replace_file_content", "multi_edit",
}

def inspect_current_turn(payload: dict) -> tuple[bool, bool, bool]:
    """返回 (has_transcript, already_blocked_this_turn, has_mutating_tool)."""
    raw = str(payload.get("transcriptPath") or payload.get("transcript_path") or "").strip()
    tp = Path(raw) if raw else None
    if not tp or not tp.is_file():
        return False, False, True

    size = tp.stat().st_size
    with tp.open("rb") as f:
        if size > 262144:
            f.seek(size - 262144)
            f.readline()  # 对齐下一条完整 JSON 行
        chunk = f.read().decode("utf-8", errors="ignore")

    already_blocked = False
    has_mutating = False
    saw_user_input = False
    for line in reversed(chunk.splitlines()):
        try:
            rec = json.loads(line)
        except ValueError:
            continue
        rec_type = rec.get("type")
        if rec_type == "USER_INPUT":
            saw_user_input = True
            break
        if rec_type == "SYSTEM_MESSAGE":
            if "Stop hook blocked termination:" in str(rec.get("content") or ""):
                already_blocked = True
        elif rec_type == "PLANNER_RESPONSE":
            for tc in rec.get("tool_calls") or []:
                if isinstance(tc, dict) and tc.get("name") in MUTATING_TOOLS:
                    has_mutating = True

    return True, already_blocked, (has_mutating if saw_user_input else True)
```

改完後重新做全新工作階段 E2E 驗證：
- 故意寫壞一篇文章 → 精確攔截 **1 次**，沒有進入迴圈；
- 儲存庫裡掛著並行髒改動時發起唯讀提問 → 5 秒直接放行，0 誤攔。

---

## 二、先做 5 秒探針實驗，再把全域組態拆成三個原生外掛

理順專案級門禁後，下一個痛點就是全域 `~/.gemini/config/` 的「大雜燴」：Hook、Skill、MCP 全混在頂層設定檔裡，想在無桌面雲端主機上關掉 Chrome 和 Jira，只能手動改 JSON，下次同步又被覆寫。

AGY 原生支援目錄式外掛（`~/.gemini/config/plugins/<plugin-name>/`），每個外掛自帶 `plugin.json`、`hooks.json`、`mcp_config.json` 和 `skills/`，並且可以用 `agy plugin enable/disable <name>` 一鍵開關。

### 2.1 動手拆之前，先用臨時探針確認兩個隱蔽行為

在重構前，我專門建了一個臨時最小探針外掛，用真實 `agy -p` 工作階段實測了兩件事（驗證完立刻刪除），直接省下後面至少兩小時排查：

1. **外掛 MCP 啟動時的工作目錄就是外掛根目錄**：在 `mcp_config.json` 裡直接寫 `"args": ["./bin/mcp-lazy-proxy.py", ...]` 就能跑通，不再需要硬編碼 `/home/<user>` 或依賴備份腳本做佔位符替換。順手給 `mcp-lazy-proxy.py` 補上 `os.path.expanduser`（展開指令、參數與 `MEMORY_FILE_PATH` 中的 `~`），整套外掛目錄做到 **0 硬編碼路徑、0 範本替換**。
2. **外掛 MCP 伺服器名稱會自動加上 `<plugin>_` 命名空間前綴，但工具名稱不加前綴**：例如 `hippo-desktop-chrome` 外掛裡宣告的 `chrome-devtools`，載入到工作階段後會變成 `hippo-desktop-chrome_chrome-devtools`（而 `click`、`new_page` 等工具名稱保持不變）。

> 第二條發現直接抓出了一個必踩的坑：[第 5 篇](/zh-tw/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) 裡點亮 `🟠` 狀態燈的 `ui-action-state.py` 原本用精確比對 `server == "chrome-devtools"`，遷入外掛後如果不改成包含比對 `"chrome-devtools" in server or "chrome_devtools" in server`，橘燈就會徹底失效！

### 2.2 依「執行環境邊界」一分為三

拆分外掛最忌諱依「檔案類型」拆（例如把所有 Hook 塞一個包、所有 MCP 塞另一個包），那樣跨機時依然沒辦法依場景開關。正確做法是**依執行環境邊界拆，每個外掛內聚自己的 Hook + MCP + Skill**：

| 外掛名稱 | 適用環境 | 內聚能力 | 雲端主機狀態 |
| :--- | :--- | :--- | :---: |
| **`hippo-core`** | 全平台通用 | `deny-docker`、`title-waiting-choice`、`session-context-snapshot`、`context7` & `memory` 延遲載入 MCP、`sub` Skill | ✅ 啟用 |
| **`hippo-desktop-chrome`** | 僅桌面開發機 | `chrome-devtools` 雙向防越權延遲載入代理、`browser-tab-group` Skill + 輔助腳本、`title-ui-action`（`🟠` 狀態燈 Hook） | ⛔ `disable` |
| **`hippo-work-jira`** | 僅內網辦公機 | `jira-internal` 延遲載入 MCP 代理 | ⛔ `disable` |

遷移完成後，把舊的全域 `~/.gemini/config/hooks.json` 清空為 `{}`、`~/.gemini/config/mcp_config.json` 清空為 `{"mcpServers": {}}`，並用官方嚴格驗證逐一驗收：

```bash
agy plugin validate --strict ~/.gemini/config/plugins/hippo-core
agy plugin validate --strict ~/.gemini/config/plugins/hippo-desktop-chrome
agy plugin validate --strict ~/.gemini/config/plugins/hippo-work-jira
```

（小提示：`--strict` 模式要求 `plugin.json` 的 `name` 必須是 kebab-case 且顯式宣告 `version` 欄位，三套外掛全部做到 0 error / 0 warning。）

### 2.3 平滑遷移小技巧：給舊終端機留一層過渡 shim

實作遷移時我還踩到一個很真實的坑：**已經打開的舊 `agy` 終端機在啟動時快取了舊版 `hooks.json` 的絕對路徑**。如果你在遷移完順手刪掉舊的 `~/.gemini/config/hooks/deny-docker-agy.py`，還開著沒重啟的舊終端機下一秒執行 `run_command` 就會因為找不到 Hook 腳本而報錯。

解法非常輕巧：先在本機 `~/.gemini/config/hooks/` 留 3 個不到 10 行的 `os.execv` 轉發腳本（**不加入備份 `manifest.json`**），把舊工作階段的呼叫靜默轉發到新外掛目錄；等所有舊終端機自然關閉重啟後，再把這 3 個本機 shim 一併刪除。

---

## 三、跨機按需啟停：一行 `strip_keys` 讓雲端主機永久記住 `disable`

拆成三個外掛後，在私有環境備份儲存庫（參見[第 4 篇](/zh-tw/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)）裡只需要改**一行設定**，就能打通跨機差異化啟停。

AGY 執行 `agy plugin disable <name>` 時，會把各外掛的開關記錄在 `~/.gemini/config/config.json` 的頂層 `plugins` 欄位裡。我們在備份工具 `manifest.json` 中把 `"plugins"` 加入 `config.json` 的 `strip_keys`（和本機專屬的 `cliRemoteControlHostname` 並列）：

```json
{
  "id": "gemini-config-json",
  "type": "file",
  "source": ".gemini/config/config.json",
  "repo": "files/agy/gemini/config/config.json",
  "templated": true,
  "mode": "0600",
  "strip_keys": [
    "plugins",
    "userSettings.cliRemoteControlHostname",
    "userSettings.remoteControlHostname"
  ]
}
```

這樣備份與還原鏈路就自然分流了：

{% mermaid %}
flowchart LR
    REPO["私有備份儲存庫 (3 套外掛全量同源同步)<br/>manifest.json: strip_keys += plugins"] --> DEV["開發機 (Desktop)<br/>plugins 全部保持啟用"]
    REPO --> CLOUD["無桌面雲端主機 (Linux)<br/>agy plugin disable chrome & jira"]
    CLOUD --> PULL["每晚 sync.py pull 自動還原<br/>保留本機 plugins 與 hostname"]
    PULL --> VERIFY["新工作階段僅載入 hippo-core<br/>無多餘 MCP / 無桌面 Hook 報錯"]
{% endmermaid %}

在無桌面雲端主機實測驗證了完整閉環：
1. 拉取三套外掛並跑過 `agy plugin validate --strict`；
2. 執行 `agy plugin disable hippo-desktop-chrome` 和 `agy plugin disable hippo-work-jira`；
3. 再次執行 `sync.py restore`（模擬夜間排程拉取），確認 `config.json` 裡的 `plugins` 停用紀錄與雲端主機 `cliRemoteControlHostname` 完好無損；
4. 開啟全新 `agy` 工作階段實測：僅載入 `hippo-core_context7`、`hippo-core_memory` 與 `sub` Skill，`docker ps` 正常被 `deny-docker` 攔截，`memory` MCP 檢索正常，完全不載入 Chrome 和 Jira。

---

## 四、配額觀測與 Sidecar 實測評估：知道什麼時候該克制

把門禁和外掛理順後，我還順手實測了兩個社群與官方熱門方向：**配額消耗監控（`agy-usage`）**和 **Sidecar 背景常駐程序**。這兩塊最容易走彎路——實測跑通之後，我的最終結論反而非常克制：**兩者都不留背景常駐**。

### 4.1 `agy-usage`：審完原始碼、跑通排程取樣後，為什麼我最終移除了它？

社群的開源 Rust 工具 `agy-usage` 可以追蹤各個模型配額桶的餘量、計算消耗速率（`Rate/h`）並產生純本機 HTML 儀表板。上手前我先逐行審了一遍原始碼和 `Cargo.toml`：
- **零額外網路函式庫**：不發起外部 HTTP 請求，只呼叫本機 `agy -p /usage --output-format json`；
- **純本機寫入磁碟**：取樣資料以 JSONL 存在 `~/.local/share/agy-usage/samples.jsonl`，產生的 HTML 儀表板內建離線圖表腳本。

校驗發行套件的 SHA-256 並安裝後，我把 `agy-usage install-timer`（每 5 分鐘一次的使用者級 `systemd` 計時器）、TUI 面板（`agy-usage show --once`）和離線報表（`agy-usage html`）完整跑通了一遍。

> **Ubuntu 22.04 小踩坑紀錄**：官方預編譯二進位檔在 GLIBC 2.35 上執行時會在 stderr 印出一行 `weak version 'GLIBC_2.39' not found`，這是無害的弱符號提示，所有子指令和 `agy-usage.service` 皆回傳 exit 0 且正常寫入（實測 `collected 4 buckets`）。

但真正跑起來後，冷靜反問了自己一個問題：
- `agy-usage` 並不常駐在當前終端機介面裡，背景每 5 分鐘喚起一次 `agy -p /usage`（單次約 1.9s CPU）唯一的價值，是為了累積連續曲線和 `Rate/h` 耗盡預測；
- 而我日常只在乎「當前還剩多少餘量」，在工作階段裡直接敲原生 `/usage` 甚至更快，完全不需要一個背景輪詢任務替我累積歷史報表。

想清楚這點後，果斷執行 `agy-usage uninstall-timer` 並解除安裝、清理執行檔與資料目錄，回歸原生 `/usage`——**如果你確實需要畫週／月配額趨勢曲線或串接 Waybar／tmux 狀態列，它是個乾淨安全的好工具；如果只是偶爾看一眼餘量，沒必要留背景輪詢。**

### 4.2 唯讀 Sidecar 範本：跑通全鏈路後保持預設停用

為了摸透 AGY 官方 Sidecar 規範，我在本機建了一個最小唯讀範本 `~/.gemini/config/sidecars/<demo>/sidecar.json`，透過環境變數 `ANTIGRAVITY_AGENTAPI_EXE` 呼叫 `agy agentapi get-conversation-metadata` 讀取本機 Language Server 的工作階段中繼資料——全程 **0 LLM token 消耗**，單次實測 `agentapi_ok: true`。

但實測也驗證了它的清晰邊界：**`agy -p` 命令列非互動模式並不會自動啟動背景 Sidecar，常駐 Sidecar 的主戰場是 Antigravity 2.0 桌面端**。因此跑通驗證後，同樣從 `config.json` 取消啟用，並且不納入私有備份儲存庫、不推到雲端主機——沒有真實常駐需求前，絕不讓背景多跑一個空轉程序。

---

## 五、上線驗收清單

整套升級跑完後，依「指令級實測證據」逐項打勾：

- [x] **專案級門禁**：部落格儲存庫 `PreToolUse` 精確攔截 `git add .`，`Stop` 增量品質檢查 36ms；程式碼儲存庫 4 項增量檢查 < 0.9s；`transcriptPath` 掃描將攔截上限鎖死為每輪 1 次，純唯讀問答 0 誤攔；
- [x] **三外掛重構**：`hippo-core`、`hippo-desktop-chrome`、`hippo-work-jira` 全部通過 `agy plugin validate --strict`（0 警告），舊全域 `hooks.json` 與 `mcp_config.json` 清空，全新工作階段 0 重複載入；
- [x] **跨機按需啟停**：`manifest.json` 加上 `"plugins"` 到 `strip_keys` 後，雲端主機 `disable` 桌面與內網兩套外掛，重跑 `sync.py pull/restore` 開關持久化無回退；
- [x] **克制評估與零空轉**：`agy-usage` 審完原始碼並跑通全鏈路後因非剛性需求已徹底解除安裝清理，唯讀 Sidecar 範本跑通後預設停用且不推雲端主機，背景零多餘輪詢程序。

---

## 小結

從第 1 篇的單一啟動腳本走到第 6 篇，這套 Antigravity 工程化體系終於從「單機順手」進化到了「多儲存庫、多機可治理」：

- **儲存庫級規範交給 `<1s` 的 `.agents/hooks.json`**，用 `transcriptPath` 把關防無窮迴圈與唯讀誤攔；
- **個人通用能力依執行環境拆成獨立原生外掛**，告別巨石組態和家目錄硬編碼；
- **多機差異收斂到 `strip_keys` 與 `agy plugin disable`**，一份備份儲存庫同時兼顧桌面開發機和無桌面雲端主機；
- **對一切背景常駐元件保持克制**：先審原始碼、實測邊界，沒有真實高頻需求就果斷停用或移除，不為了「追求面面俱到」給機器塞滿無意義的背景任務。

---

## 系列導覽

- 上一篇：[多工作階段並行操控 Chrome 不打架：分頁歸屬隔離、桌面輸入互斥與第六色狀態燈實戰](/zh-tw/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)
- 目錄：[Google Antigravity（AGY）工程化實戰 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 基礎系列：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
