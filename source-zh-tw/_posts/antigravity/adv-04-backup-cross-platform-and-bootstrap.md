---
title: 本機 AGY 環境備份、跨平台改造與新機一鍵初始化實戰
date: 2026-11-28 19:25:00
updated: 2026-11-28 19:20:00
tags:
  - Antigravity
  - Gemini
  - 工程化實戰
categories:
  - Antigravity 實戰
series: antigravity-advanced
series_index: 4
description: 前三篇累積了一堆腳本、Hooks、Skills 和擴充功能後，怎麼把 1.4 GB 的 ~/.gemini 濃縮成 1.1 MB 私有備份庫？拆解白名單 sync.py、多機 JSON 欄位合併、防洩密門禁、跨 macOS/Windows 腳本改造、Chrome 擴充功能固定 ID 與新機一鍵 init.sh。
cover: /img/antigravity/adv-04-cover.webp
---

前三篇折騰完，本機已經累積了一整套順手的工程化組態：`agyr` 啟動器、目錄級工作階段選擇器、五色標題列、MCP 延遲載入代理、防逃逸 Hooks、全域 Skills 和 Chrome 分頁群組擴充功能。

工具越調越順手，焦慮也跟著來了：**萬一硬碟掛了、或者明天換一台 macOS / 新開發機，難道要對著筆記從頭重新拼一遍？**

我去 GitHub 翻了一圈現成的 Antigravity 備份工具（`antigravity-storage-manager`、`antigravity-sync` 等），發現它們大多只盯著 IDE 和聊天紀錄，涵蓋不到 CLI 側分散在 `~/.gemini/bin`、`~/.agents/skills`、`~/.agy-powerline`、`systemd` 和 `~/.zshrc` 裡的自寫腳本；而直接把整個目錄塞進 Git 或用 GNU Stow 建立符號連結，又會被 1.1 GB 的工作階段資料庫、244 MB 的 `node_modules` 和程式隨手寫下的快取檔案瞬間污染。

這篇記錄我最終落地的**零第三方依賴備份與新機初始化方案**：一套 `manifest.json` + `sync.py` + `init.sh`，配合跨平台改造和 `systemd --user` 每日定時推送，做到「平時無感自動備份，換機一條 `./init.sh` 還原」。

<!-- more -->

![AGY 環境白名單備份、跨平台改造與新機一鍵初始化](/img/antigravity/adv-04-backup-bootstrap-architecture.webp)

---

## 一、先釐清 1.4 GB 目錄裡哪些真該進 Git

動手寫腳本前，先用 `du -sh ~/.gemini/*` 量了一遍本機真實容量，結果非常反直覺——**1.4 GB 裡真正獨一無二、遺失最心痛的自寫程式碼和組態，加起來只有 1.1 MB**：

| 分層 | 路徑與實測容量 | 備份策略 |
| :--- | :--- | :--- |
| **核心組態與腳本（約 1.1 MB）** | `~/.gemini/bin/` (92K)<br/>`~/.gemini/config/` (544K，排除 `node_modules`)<br/>`~/.gemini/antigravity-cli/{settings.json,title.py}`<br/>`~/.gemini/chrome-tab-group-ext/` (20K)<br/>`~/.gemini/memory/knowledge-graph.jsonl` (108K)<br/>`~/.agents/skills/`（排除雲端 `synced/`）<br/>`~/.agy-powerline/{statusline.config.json,install.json,statusline.js}`<br/>`~/.config/systemd/user/antigravity-cli-daemon.service` | **強白名單進私有 Git 儲存庫** |
| **可重建依賴（244 MB）** | `~/.gemini/mcp-servers/*` | **不備份 `node_modules`**，只備份 4 組 `package.json` + `package-lock.json`，新機 `npm ci` 十秒鎖定版本還原 |
| **敏感憑證（8 KB）** | `~/.gemini/secrets/jira.env` | **絕不入庫**，儲存庫只放 `templates/jira.env.example` |
| **執行期大量資料（1.1 GB）** | `~/.gemini/antigravity-cli/{conversations,brain,log,cache}` | **不進 Git**；有歸檔需求另走 `sqlite3.backup()` 冷備份 |

順手踩出來的兩個「最容易漏備份的角落」：
- `~/.agents/skills/`：全域自訂技能（如 `code-review`、`debug-root-cause`、`git-commit`）藏在這裡，不在 `~/.gemini/` 裡；同目錄下的 `synced/` 是雲端自動同步的，必須排除。
- `~/.gemini/memory/knowledge-graph.jsonl`：跨工作階段知識圖譜記憶是純文字 JSONL，放進私有 Git 還能順帶免費獲得一份記憶變更歷史。

---

## 二、先把 `~/.zshrc` 裡的 `agyr` 拆乾淨

千萬別把整份 `~/.zshrc` 直接拿去備份——裡面混著 CUDA、代理伺服器、公司路徑等大量單機設定。

我把第 1 篇寫進 `~/.zshrc` 的那 80 行 D-Bus/Keyring 補強和 `agyr()` 抽成一個獨立檔案 `~/.gemini/bin/agyr.zsh`（並且順手把 `/home/user/.local/bin` 改成 `$HOME/.local/bin`），`~/.zshrc` 末尾只留一個帶起訖標記的三行區塊：

```zsh
# >>> ai-env agyr >>>
[[ -r "$HOME/.gemini/bin/agyr.zsh" ]] && source "$HOME/.gemini/bin/agyr.zsh"
# <<< ai-env agyr <<<
```

這樣還原腳本在任意新機器上只要依照標記區塊冪等追加或更新，**永遠不會覆蓋破壞新機原有的 `.zshrc`**。

---

## 三、白名單同步器：路徑正規化、多機欄位合併與防洩密門禁

我沒引入 `chezmoi`（不想為了備份 AGY 專門裝一套新工具再背一套 `.tmpl` 規則），直接用 Python 標準函式庫寫了 `manifest.json` + `sync.py`，並預留 `files/agy/`、`files/claude/`、`files/codex/` 頂層目錄，方便日後把其他 AI 工具一併納管。

完整資料流如下：

{% mermaid %}
flowchart LR
    LOC["本機檔案<br/>~/.gemini · ~/.agents · ~/.agy-powerline"] --> EXP["sync.py export"]
    EXP --> NORM["路徑正規化<br/>$HOME → __HOME__<br/>node → __NODE__"]
    NORM --> STRIP["strip_keys 剝離單機欄位<br/>trustedWorkspaces / remoteControlHostname"]
    STRIP --> CHK{"sync.py check<br/>防洩密 / 2MB 上限 / 禁止檔名"}
    CHK -- "命中異常" --> BLOCK["阻斷提交 + 桌面告警"]
    CHK -- "通過" --> GIT["私有 Git 儲存庫<br/>(ai-env-backup)"]
    GIT --> RES["sync.py restore"]
    RES --> MERGE["展開 __HOME__/__NODE__<br/>保留目標機既有單機欄位"]
    MERGE --> NEW["新機 / 其他裝置"]
{% endmermaid %}

### 1. 為什麼必須做 JSON 欄位級合併（`strip_keys`）

如果只有一台開發機，整份檔案直接複製看不出問題；一旦同時在公司 Linux 和家裡 macOS 上跑同步，有兩個檔案一定會來回打架：
- `settings.json` 裡的 `trustedWorkspaces`（兩台機器的儲存庫路徑完全不同）；
- `config.json` 裡的 `userSettings.cliRemoteControlHostname` 和 `remoteControlHostname`（每台機器的遠端控制執行個體名稱不同）。

在 `manifest.json` 裡宣告 `strip_keys` 就能乾淨解耦：

```json
{
  "version": 2,
  "placeholder": "__HOME__",
  "node_placeholder": "__NODE__",
  "max_file_bytes": 2097152,
  "items": [
    {
      "id": "gemini-config-json",
      "type": "file",
      "source": ".gemini/config/config.json",
      "repo": "files/agy/gemini/config/config.json",
      "templated": true,
      "mode": "0600",
      "strip_keys": [
        "userSettings.cliRemoteControlHostname",
        "userSettings.remoteControlHostname"
      ]
    },
    {
      "id": "gemini-cli-settings",
      "type": "file",
      "source": ".gemini/antigravity-cli/settings.json",
      "repo": "files/agy/gemini/antigravity-cli/settings.json",
      "templated": true,
      "mode": "0600",
      "strip_keys": ["trustedWorkspaces"]
    }
  ]
}
```

`sync.py` 匯出時自動刪掉這些鍵、同時把本機 `shutil.which("node")`（如 `/usr/bin/node`）替換成 `__NODE__`；還原時如果目標機已經存在該 JSON，就把目標機原有的單機欄位合併回去，同時把 `__NODE__` 展開成目標機真實的 Node 路徑（例如 Apple Silicon macOS 的 `/opt/homebrew/bin/node`）：

```python
def restore_file(src: Path, dest: Path, *, templated: bool, replacements: list[tuple[str, str]],
                 strip_keys: list[str] | None = None, mode: int | None = None) -> None:
    raw = src.read_bytes()
    if templated and is_text_bytes(raw):
        text = apply_replacements(raw.decode("utf-8"), replacements)
        raw = text.encode("utf-8")

    if strip_keys and dest.is_file() and is_text_bytes(raw):
        incoming = json.loads(raw.decode("utf-8"))
        existing = json.loads(dest.read_text(encoding="utf-8"))
        if isinstance(incoming, dict) and isinstance(existing, dict):
            for key_path in strip_keys:
                found, val = get_nested(existing, key_path)
                if found:
                    set_nested(incoming, key_path, val)
            raw = (json.dumps(incoming, ensure_ascii=False, indent=2) + "\n").encode("utf-8")

    write_file_atomic(dest, raw, mode=mode)
```

### 2. 提交前四重防洩密門禁（`sync.py check`）

私有儲存庫也不能毫無防護。`sync.py push` 在 `git commit` 前強制跑四項檢查，只要命中任一條就直接退出並彈出桌面通知：

- **禁止目錄/檔名**：拒絕任何 `secrets/`、`node_modules/`、`.git/`、`*.env`（僅放行 `*.env.example`）、`*.key`、`*.pem`、`*.db`；
- **單一檔案上限 2 MB**：防止哪天手滑把 SQLite 資料庫或二進位檔放進白名單目錄；
- **敏感特徵正規表示式**：掃描 `ghp_`/`gho_`、`sk-`、`AKIA...`、`PRIVATE KEY`、`JIRA_PERSONAL_TOKEN=<非空值>`；
- **未正規化路徑檢查**：確認 `templated` 項目裡沒有殘留原始本機 `$HOME`。

---

## 四、真正決定「換 macOS / Windows 能不能跑通」的 4 處跨平台改造

備份庫建好之後，我把第 1、2 篇的腳本逐行對照 macOS 和 Windows 檢查了一遍，揪出 4 處原版在非 Linux 環境下**必掛**的硬傷，順手全部改掉：

| 原版寫法 | 換系統後會出什麼錯 | 跨平台改造 |
| :--- | :--- | :--- |
| `title.sh`（bash4 `mapfile` + `jq` + `sha256sum`） | macOS 預設 bash 3.2 **沒有 `mapfile`**，也沒有 `sha256sum`（叫 `shasum -a 256`） | 改寫成 80 行零依賴 `title.py`，`settings.json` 切到 `python3 ~/.gemini/antigravity-cli/title.py` |
| `ask-question-state.py` 只呼叫 `xdotool` / `notify-send` | macOS 靜默無通知，`/tmp` 寫死 | 改用 `tempfile.gettempdir()`，增加 `sys.platform == "darwin"` 分支，用 `osascript` 查詢前景終端機與彈出系統通知 |
| `chrome-devtools-mcp-lazy.py` 寫死 `/usr/bin/google-chrome` 與 `import fcntl` | macOS 路徑是 `/Applications/Google Chrome.app/...`；原生 Windows Python 直接 `ImportError: fcntl` | 依 `sys.platform` 自動偵測 Chrome / Docker 路徑；POSIX 用 `fcntl`、Windows 用 `msvcrt`；`mcp_config.json` 改用 `python3` 直接啟動，甩掉 `.sh` 外殼 |
| `chrome-tab-group-ext` 不帶 `"key"` | Chrome 依本機絕對路徑雜湊計算擴充功能 ID，換使用者名稱或作業系統 ID 必變，換機還得手抄 | 在 `manifest.json` 寫入固定 RSA 公鑰 `"key"`，永久鎖死跨機一致的 Extension ID |

### 1. 替 Chrome 未封裝擴充功能鎖死永久 ID

很多人不知道 Chrome 未封裝擴充功能的 ID 是怎麼算出來的：如果 `manifest.json` 裡沒有 `"key"`，Chrome 就會拿資料夾絕對路徑算雜湊；**一旦寫進 Base64 編碼的 DER 格式 RSA 公鑰 `"key"`，Chrome 就只認公鑰的 SHA-256 前 16 位元組（對應到 `a-p`）**，無論任何作業系統、任何目錄載入出來都是同一個 32 碼 ID：

```python
import base64, hashlib, subprocess

# 僅擷取公鑰寫入 manifest.json，私鑰不落磁碟直接丟棄
priv = subprocess.check_output(["openssl", "genrsa", "2048"], stderr=subprocess.DEVNULL)
pub_der = subprocess.check_output(["openssl", "rsa", "-pubout", "-outform", "DER"], input=priv, stderr=subprocess.DEVNULL)
b64_key = base64.b64encode(pub_der).decode("ascii")
digest = hashlib.sha256(pub_der).hexdigest()[:32]
ext_id = "".join(chr(ord("a") + int(c, 16)) for c in digest)
print("EXT_ID =", ext_id)
print("PUB_KEY =", b64_key)
```

把產生的 `PUB_KEY` 貼進 `~/.gemini/chrome-tab-group-ext/manifest.json` 的 `"key"` 欄位，再把 `EXT_ID` 寫進同目錄的 `extension_id` 並納入備份儲存庫。以後換新機只要載入一次目錄，再也不用重新複製貼上擴充功能 ID 了。

### 2. macOS 原生通知防注入寫法（`ask-question-state.py`）

順帶提一個小細節：用 Python 呼叫 `osascript` 發送 macOS 通知時，**千萬別用 f-string 把標題/內文直接拼進 AppleScript 字串裡**（專案名稱只要帶有引號就會直接語法錯誤或造成指令注入），改成 `on run argv` 透過命令列參數傳遞最乾淨：

```python
if sys.platform == "darwin":
    osascript = shutil.which("osascript")
    if osascript:
        script = "on run argv\ndisplay notification (item 2 of argv) with title (item 1 of argv)\nend run"
        subprocess.Popen(
            [osascript, "-e", script, title, body],
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            start_new_session=True, close_fds=True,
        )
```

---

## 五、新機一鍵初始化（`init.sh`）與每日定時自動推送

光有 `sync.py restore` 還不夠——換一台新機器時，我希望 `git clone` 完只要敲一條 `./init.sh`，就能把所有能自動化的步驟一次做完。

{% mermaid %}
sequenceDiagram
    participant U as 開發者（新機）
    participant I as ./init.sh
    participant S as sync.py restore
    participant N as npm ci (mcp-servers)
    participant D as systemd --user

    U->>I: ./init.sh
    I->>I: [1/5] 檢查 python3/git/node/npm/jq/xdotool
    I->>S: [2/5] 還原組態、展開 __HOME__/__NODE__、注入 .zshrc
    I->>I: [3/5] 建立 0700 secrets/ 並放置 jira.env.example
    I->>N: [4/5] 逐一在 4 個 MCP 目錄執行 npm ci 鎖定版本還原
    I->>D: [5/5] 啟用 remote-control 常駐服務與每日備份 timer
    I-->>U: 印出人工收尾清單（agy 登入 / 填寫 jira.env / 載入擴充功能）
{% endmermaid %}

`init.sh` 支援 `--target DIR` 和 `--skip-npm`，專門用來在 `/tmp` 空目錄裡反覆演練驗證（**沒演練過的備份等於沒備份**）：

```bash
# 模擬一台已有本機工作區與主機名稱的 macOS 機器還原
python3 sync.py restore --target /tmp/test-cross-machine --node-bin /opt/homebrew/bin/node

# 執行兩次 init.sh 確認冪等性（.zshrc 不會重複附加、權限 700/600/755 準確）
./init.sh --target /tmp/test-restore --skip-npm
./init.sh --target /tmp/test-restore --skip-npm
```

最後用 `systemd --user` 計時器解決「兩週後就忘了手動推」的人性弱點：

```ini
# ~/.config/systemd/user/ai-env-backup.timer
[Unit]
Description=Daily backup of local AI/AGY environment

[Timer]
OnCalendar=*-*-* 20:30:00
RandomizedDelaySec=10m
Persistent=true

[Install]
WantedBy=timers.target
```

`Persistent=true` 確保哪怕 20:30 關著機，下次開機也會自動補跑；配套的 `service` 裡呼叫 `python3 .../sync.py push --quiet`，沒有變更時直接靜默退出 0，有變更（例如記憶圖譜或腳本更新）且通過安全掃描才自動提交並走 SSH 推送。

{% note info %}
設完 `systemd --user` 排程任務後，**一定要手動跑一次 `systemctl --user start <service>` 實測**，不要只看 `timer` 清單就以為穩了——`systemd` 背景環境變數很乾淨，實測跑通一次才能確認 SSH 金鑰、Git 作者資訊和推送流程在背景真的沒問題。
{% endnote %}

---

## 系列導覽

- 上一篇：[專案級 `.agent/` 隔離、雙協定 Hooks 與唯讀 DB/Redis 外掛實戰](/zh-tw/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)
- 下一篇：[多工作階段並行操控 Chrome 不打架：分頁歸屬隔離、桌面輸入互斥與第六色狀態燈實戰](/zh-tw/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)
- 目錄：[Google Antigravity（AGY）工程化實戰 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 基礎系列：[Google Antigravity（AGY）實戰筆記 · 目錄](/zh-tw/2026/11/28/antigravity/antigravity-series-index/)
