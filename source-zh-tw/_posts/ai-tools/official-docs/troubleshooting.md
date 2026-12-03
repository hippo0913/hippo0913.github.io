---
title: 精讀官方文件：疑難排解
date: 2026-03-05 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - 工程化實戰
categories: [AI 工具系列]
series: claude-code
series_index: 24
description: 安裝失敗、指令找不到、搜尋無法運作、權限反覆彈出視窗……本文精讀官方疑難排解文件，涵蓋原生安裝、/doctor 診斷、WSL 問題、ripgrep 相依性與 IDE 整合等核心排查路徑。
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/zh-CN/troubleshooting
---

> 💬 hippo：使用 Claude Code 難免會遇到問題——裝不上、登不進、搜不到、IDE 連不上。這篇文章是我的「急救手冊」，把官方疑難排解文件中最實用的內容整理出來，遇到錯誤先來這裡查。

---

## 一、這個功能是什麼

Troubleshooting 頁面是 Claude Code 官方的疑難排解指南，涵蓋了安裝、認證、效能、IDE 整合、Markdown 格式等幾乎所有你可能會遇到的常見問題。

它的核心理念很簡單：**先診斷（`/doctor`）→ 查常見問題 → 再回報 bug**。`/doctor` 是 Claude Code 內建的健康檢查工具，能自動偵測安裝類型、版本、搜尋功能、自動更新狀態、無效組態檔、MCP 伺服器錯誤、上下文使用警告等一大串問題。大多數情況下，執行一次 `/doctor` 就能定位原因。

<!-- more -->

---

## 二、官方教學精讀

### 2.1 安裝問題：原生安裝 vs npm 安裝

官方目前**強烈推薦原生安裝（Native Installation）**，這是一種不依賴 npm/Node.js 的安裝方式，用一行指令就能搞定，安裝腳本會自動辨識你的作業系統與 CPU 架構。

```bash
# macOS / Linux / WSL 原生安装
curl -fsSL https://claude.ai/install.sh | bash
```

```powershell
# Windows PowerShell 原生安装
irm https://claude.ai/install.ps1 | iex
```

如果你之前用 npm 安裝過，官方提供了遷移指令，可以一鍵切換至本機安裝（不再需要 sudo）：

```bash
claude /migrate
```

兩種安裝方式的比較：

| 比較項目 | 原生安裝 | npm 安裝 |
|--------|---------|---------|
| 相依性 | 無，獨立封裝 | 需要 Node.js 18+ |
| 安裝指令 | `curl ... \| bash` | `npm install -g @anthropic-ai/claude-code` |
| 權限 | 使用者層級，無需 sudo | 可能需要 sudo |
| 更新方式 | 自動更新 | 手動執行 npm update |
| 官方推薦度 | 推薦 | 仍支援但非首選 |

**WSL 的坑**：WSL 環境有幾個特有的安裝問題——OS 偵測錯誤、找不到 Node、nvm 版本衝突。核心原因是 WSL 預設會匯入 Windows 的 PATH，導致 Windows 的 nvm/npm 優先於 Linux 版本。解決方法是在 shell 設定中確保 nvm 正確載入：

```bash
# 添加到 ~/.bashrc 或 ~/.zshrc
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
[ -s "$NVM_DIR/bash_completion" ] && . "$NVM_DIR/bash_completion"
```

載入後，用 `which npm` 檢查——應該指向 `/usr/` 開頭的 Linux 路徑，而不是 `/mnt/c/` 開頭的 Windows 路徑。

### 2.2 權限與身分驗證

**重複權限提示**：如果你每次執行指令都要手動核准，可以用 `/permissions` 指令設定自動允許的工具。例如你的專案需要頻繁執行 `hexo` 指令，可以在 `/permissions` 中新增允許規則，之後就不必每次都點確認了。

**認證問題**：登入異常請依此流程排查——先用 `/logout` 登出，接著關閉 Claude Code，重新啟動並登入。如果瀏覽器沒有自動開啟，按 `c` 鍵將 OAuth URL 複製到剪貼簿，手動貼上到瀏覽器。

如果上述方法都無效，最直接的方式是刪除認證檔案，強制重新走一次流程：

```bash
rm -rf ~/.claude/auth.json
claude
```

刪除後重新啟動 `claude`，便會觸發完整的認證流程。

登入後出現 403 Forbidden 的情況也需要區分：Claude Pro/Max 使用者請前往 claude.ai/settings 檢查訂閱是否有效；Console 使用者則需確認帳號已指派「Claude Code」或「Developer」角色。

### 2.3 效能與穩定性

**高 CPU / 記憶體佔用**：長時間使用後，Claude Code 可能會佔用大量記憶體並變慢。養成三個習慣能有效緩解：定期用 `/compact` 壓縮上下文、大型任務之間重新啟動一次、把 `node_modules/` 與建置產物目錄加入 `.gitignore` 以避免被索引。

**搜尋無法運作**：這是一個常見的高頻問題。Claude Code 的搜尋功能、`@file` 參照、自訂 agent 與自訂 slash 指令都依賴 ripgrep。如果搜尋功能異常，請安裝系統層級的 ripgrep 並設定環境變數：

```bash
# 各平台安装 ripgrep
brew install ripgrep        # macOS
sudo apt install ripgrep    # Ubuntu/Debian
winget install BurntSushi.ripgrep.MSVC  # Windows
```

```bash
# 告诉 Claude Code 使用系统 ripgrep 而非内置版本
export USE_BUILTIN_RIPGREP=0
```

**WSL 搜尋緩慢**：在 WSL 中存取 `/mnt/c/` 下的檔案會產生跨檔案系統的效能損耗。最簡單的解法是把專案放在 Linux 檔案系統（`/home/` 目錄下），不要放在 Windows 掛載目錄裡。

**Markdown 格式問題**：Claude Code 有時會產生缺少語言標籤的程式碼區塊（寫成 ` ``` ` 而不是 ` ```bash `）。解決方法：在請求中明確要求 "properly formatted markdown with language-tagged code blocks"，或在 `CLAUDE.md` 中寫好格式規範，也可以設定後處理 Hooks 自動修正。

### 2.4 IDE 整合問題

**JetBrains IDE 在 WSL2 上未被偵測到**：常見於 WSL2 的 NAT 網路模式下，Linux 與 Windows 之間的網路無法互通。有兩種解決方案：

方案一是設定 Windows 防火牆，允許 WSL2 子網路流量通過（以系統管理員身分執行 PowerShell）。

方案二是切換至鏡像網路模式，在 Windows 使用者目錄下建立或編輯 `.wslconfig`：

```ini
[wsl2]
networkingMode=mirrored
```

儲存後執行 `wsl --shutdown` 重新啟動 WSL 即可生效。鏡像模式下 WSL 與 Windows 共用網路堆疊，許多連線問題會自動消失。

**ESC 鍵在 JetBrains 終端機無法運作**：這是快速鍵衝突造成的。進入 Settings → Tools → Terminal，取消勾選 "Move focus to the editor with Escape"，或在快速鍵設定中移除 "Switch focus to Editor" 的綁定。

如果你要回報 Windows IDE 整合問題，官方需要以下資訊：

| 資訊項目 | 說明 |
|--------|------|
| 環境類型 | 本機 Windows (Git Bash) 或 WSL1/WSL2 |
| WSL 網路模式 | NAT 或鏡像（僅限 WSL 使用者） |
| IDE 名稱與版本 | 如 IntelliJ IDEA 2024.1 |
| Claude Code 擴充套件版本 | 在 IDE 外掛設定中查看 |
| Shell 類型 | Bash、Zsh、PowerShell 等 |

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我實際使用中的踩坑經驗：

### 3.1 網路問題：中國大陸使用者的必修課

在中國大陸使用 Claude Code，網路是第一道關卡。安裝階段執行 `curl -fsSL https://claude.ai/install.sh | bash` 就可能連不上，日常使用中 API 請求也需要穩定的代理伺服器。

我的設定方式是在 shell 組態檔中設定代理環境變數：

```bash
# ~/.zshrc 或 ~/.bashrc 中添加
export HTTP_PROXY=http://127.0.0.1:7890
export HTTPS_PROXY=http://127.0.0.1:7890
```

這樣安裝與日常使用都會走代理。如果你的代理需要認證或使用非標準連接埠，記得相應調整。

### 3.2 企業環境 TLS 憑證排查

在公司網路裡遇過 TLS 交握失敗的問題，錯誤訊息是 `unable to get local issuer certificate`。這是因為公司使用自簽憑證授權單位（CA）做中間人代理，而 Node.js 不信任這個 CA。

解決方法是用 `NODE_EXTRA_CA_CERTS` 指定企業 CA 憑證路徑：

```bash
export NODE_EXTRA_CA_CERTS=/path/to/corporate-ca.pem
```

取得 CA 憑證的方法：向公司 IT 索取，或從瀏覽器匯出——開啟瀏覽器設定 → 憑證管理 → 找到企業根憑證 → 匯出為 PEM 格式。

### 3.3 /doctor 實戰診斷

有一次我的搜尋功能突然無法運作，`@file` 參照也跟著出錯。執行了一次 `/doctor`，立刻定位出是內建的 ripgrep 損毀了——升級系統時不小心被覆寫。安裝系統層級的 ripgrep 並設定 `USE_BUILTIN_RIPGREP=0` 後就恢復正常了。

**建議**：遇到任何異常，先執行 `/doctor`。它能偵測的項目包括安裝類型與版本、搜尋功能狀態、自動更新狀態、無效的設定檔、MCP 伺服器組態錯誤、上下文使用警告等，能幫你省下大量手動排查的時間。

---

## 四、常見問題

**Q: 原生安裝與 npm 安裝能共存嗎？**
A: 不建議。如果之前用 npm 安裝過，請先執行 `npm uninstall -g @anthropic-ai/claude-code` 移除，再執行原生安裝，或直接透過 `claude /migrate` 遷移。

**Q: 在 WSL 中安裝時被 Killed 怎麼辦？**
A: 這是 Linux OOM Killer 把程序終止了，代表記憶體不足（Claude Code 至少需要 4 GB RAM）。請新增置換空間（Swap）後再試：

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
```

**Q: 組態檔在哪裡？怎麼重設？**
A: 使用者全域設定位於 `~/.claude/settings.json`，專案層級設定位於 `.claude/settings.json`，全域狀態（OAuth、MCP 等）則在 `~/.claude.json`。重設認證請執行 `rm -rf ~/.claude/auth.json`，重設所有組態則執行 `rm -rf ~/.claude/`（請謹慎操作）。

---

## 五、小結

**遇到問題先執行 `/doctor`，它能自動診斷大部分常見故障。安裝問題優先使用原生安裝，搜尋問題安裝 ripgrep，權限問題用 `/permissions`，認證問題刪除 `auth.json` 重來。**實在解決不了，就用 `/bug` 指令回報。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：企業部署概述](/zh-tw/2026/03/06/ai-tools/official-docs/third-party-integrations/)
- 下一篇：[精讀官方文件：CLI 參考](/zh-tw/2026/03/04/ai-tools/official-docs/cli-reference/)

---

*本文精讀自 [Troubleshooting](https://code.claude.com/docs/zh-CN/troubleshooting)*

*最後更新：2026-03-31*
