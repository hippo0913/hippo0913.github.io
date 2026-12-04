---
title: 精讀官方文件：安裝與設定 Claude Code
date: 2026-03-27 23:00:00
updated: 2026-04-09 02:00:00
tags:
  - Claude Code
  - 工作流與入門
categories: [AI 工具系列]
series: claude-code
series_index: 4
description: Claude Code 的系統需求、多平台安裝方式、自動更新設定、版本管理與解除安裝方法。
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/zh-TW/setup
---

> 💬 hippo：這是系列的第四篇。安裝看起來很簡單，但這裡有幾個關鍵選擇：要用原生安裝還是 npm？更新策略該怎麼設定？本文幫你做出正確的決定。

---

## 一、這個功能是什麼

本頁面是 Claude Code 的**安裝說明書**，涵蓋系統需求、安裝、驗證、更新與解除安裝的完整生命週期。重點只有一個：**使用原生安裝（Native Install），別再用 npm**。原生安裝更快、無相依套件，且支援背景自動更新；npm 方式已經棄用。

<!-- more -->

---

## 二、官方教學精讀

### 2.1 系統需求與安裝方式

**系統需求一覽：**

| 類型 | 需求 |
|------|------|
| 作業系統 | macOS 13.0+、Windows 10 1809+ 或 Windows Server 2019+、Ubuntu 20.04+、Debian 10+、Alpine 3.19+ |
| 硬體 | 4 GB+ RAM，x64 或 ARM64 處理器 |
| 網路 | 需要網際網路連線（Anthropic 支援的國家／地區） |
| Shell | Bash、Zsh、PowerShell 或 CMD |

**原生安裝（推薦）：**

```bash
# macOS / Linux / WSL
curl -fsSL https://claude.ai/install.sh | bash

# Windows PowerShell
irm https://claude.ai/install.ps1 | iex

# Windows CMD
curl -fsSL https://claude.ai/install.cmd -o install.cmd && install.cmd && del install.cmd
```

原生安裝會將二進位檔放在 `~/.local/bin/claude`，不依賴 Node.js，啟動速度比 npm 快 2-3 倍，且支援背景自動更新。安裝腳本會自動偵測平台架構（x86_64 或 arm64），下載對應的預先編譯二進位檔。

macOS 使用者也可以透過 Homebrew 安裝：`brew install --cask claude-code`；Windows 使用者則可使用 WinGet：`winget install Anthropic.ClaudeCode`。不過這兩種方式都不支援自動更新，需要手動執行 `claude update`。

**關於 npm 安裝：** `npm install -g @anthropic-ai/claude-code` 曾經是唯一的安裝方式，但現在已經棄用。npm 方式需要 Node.js 18+ 環境，啟動時得載入整個 Node 執行環境，因此速度明顯較慢。如果你目前還在用 npm，建議儘快遷移（見第三章實戰經驗）。

**身分驗證需求：** Claude Code 需要 Pro、Max、Teams、Enterprise 或 Console 帳號。**免費帳號無法使用。** 另外也支援透過 Amazon Bedrock、Google Vertex AI、Microsoft Foundry 等第三方 API 使用——適合企業使用者或已有 AWS／GCP 帳號的開發者，依 API 呼叫量計費。

### 2.2 平台特殊設定

**Windows 使用者有三條路：**

- **原生 Windows + Git Bash**：先安裝 [Git for Windows](https://gitforwindows.org/)，再依一般流程安裝。如果 Claude Code 找不到 Git Bash，就需要手動指定路徑：

```json
// ~/.claude/settings.json
{
  "env": {
    "CLAUDE_CODE_GIT_BASH_PATH": "C:\\Program Files\\Git\\bin\\bash.exe"
  }
}
```

- **WSL2**：在 WSL2 中執行 Linux 版 Claude Code。優勢是支援沙盒（一種隔離機制，用來限制程式所能存取的系統資源）。**WSL 1 與 WSL 2 皆支援**，但 WSL 1 不支援沙盒。

此外，Claude Code 在 Windows 上也**支援 PowerShell 原生執行**（預覽功能），除了 Git Bash 之外，可以直接用 PowerShell 執行指令。詳見 PowerShell tool 文件。

**Alpine / musl 發行版**需要額外處理。Alpine 使用的是 musl libc（一種輕量級 C 標準函式庫），而非主流的 glibc，因此需要手動補齊相依套件：

```bash
apk add libgcc libstdc++ ripgrep
```

接著在 `settings.json` 中關閉內建 ripgrep：

```json
{
  "env": {
    "USE_BUILTIN_RIPGREP": "0"
  }
}
```

**驗證安裝是否成功：**

```bash
claude          # 啟動互動式介面
claude doctor   # 詳細檢查安裝與設定狀態
```

`claude doctor` 會檢查二進位檔完整性、Shell 設定、網路連線狀態、驗證狀態等，是排除問題的第一步。

### 2.3 更新與版本管理

原生安裝預設開啟背景自動更新——新版本會在背景下載，下次啟動時生效，不會影響目前的工作階段。

**更新通道設定：**

| 參數 | 值 | 說明 |
|------|------|------|
| `autoUpdatesChannel` | `"latest"`（預設） | 第一時間取得新功能 |
| `autoUpdatesChannel` | `"stable"` | 約延遲一週，跳過有重大回歸問題的版本 |

切換到 stable 通道：

```json
{
  "autoUpdatesChannel": "stable"
}
```

也可以在 Claude Code 中輸入 `/config`，找到「自動更新通道」選項進行設定。

**停用自動更新**（適用於需要鎖定版本的環境）：

```json
{
  "env": {
    "DISABLE_AUTOUPDATER": "1"
  }
}
```

**手動更新與安裝特定版本：**

```bash
claude update                                          # 手動更新到最新
curl -fsSL https://claude.ai/install.sh | bash -s stable   # 安裝 stable 通道版本
curl -fsSL https://claude.ai/install.sh | bash -s 1.0.58   # 安裝指定版本號
```

**二進位檔完整性驗證：** 每個版本發布時都會附上 `manifest.json`，包含所有平台二進位檔的 SHA256 校驗碼。該 manifest 使用 Anthropic 的 GPG 金鑰簽章，驗證簽章即可間接確認所有二進位檔的完整性。各平台也支援原生程式碼簽章驗證：

- **macOS**：由 "Anthropic PBC" 簽章並通過 Apple 公證。使用 `codesign --verify --verbose ./claude` 驗證。
- **Windows**：由 "Anthropic, PBC" 簽章。使用 `Get-AuthenticodeSignature .\claude.exe` 驗證。
- **Linux**：透過 manifest 簽章驗證，二進位檔本身不另做程式碼簽章。

**解除安裝：**

```bash
# 原生安裝移除（macOS / Linux / WSL）
rm -f ~/.local/bin/claude && rm -rf ~/.local/share/claude

# Windows PowerShell
Remove-Item -Path "$env:USERPROFILE\.local\bin\claude.exe" -Force
Remove-Item -Path "$env:USERPROFILE\.local\share\claude" -Recurse -Force

# Homebrew 移除
brew uninstall --cask claude-code

# WinGet 移除
winget uninstall Anthropic.ClaudeCode

# 如果之前用過 npm，也要清掉
npm uninstall -g @anthropic-ai/claude-code
```

如果想徹底清除所有設定檔（包含對話紀錄、自訂 prompt、專案層級設定），還需額外刪除：

```bash
rm -rf ~/.claude ~/.claude.json   # 全域設定與對話歷史
rm -rf .claude .mcp.json          # 專案級設定（在專案目錄下執行）
```

**注意：** `~/.claude/` 目錄裡存放了你的所有對話紀錄、自訂指令與權限設定。解除安裝前若需保留，請先備份再刪除。

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我實際使用過程中踩過的坑：

### 3.1 從 npm 遷移到原生安裝的坑

我最早是用 `npm install -g @anthropic-ai/claude-code` 安裝的。後來改用原生安裝，跑完 `curl` 腳本後，結果在終端機裡輸入 `claude` 呼叫的還是舊的 npm 版本。原因是 npm 的全域 bin 路徑（`/usr/local/bin` 或 nvm 管理的路徑）在 PATH 中的優先順序高於 `~/.local/bin`。

解決步驟：

```bash
# 1. 先裝原生版本
curl -fsSL https://claude.ai/install.sh | bash

# 2. 徹底移除 npm 版本
npm uninstall -g @anthropic-ai/claude-code

# 3. 驗證指向正確
which claude   # 應該輸出 ~/.local/bin/claude
claude --version
```

另一個坑是解除安裝 npm 版本後，`node_modules` 裡還殘留了舊版本的快取目錄，佔了 200 多 MB。手動執行 `rm -rf ~/.npm/_npx/` 才徹底清乾淨。

**快速遷移方法**：官方新增了 `claude install` 指令，可以在已有 npm 安裝的環境下直接安裝原生二進位檔（兩者並存），之後再移除 npm 版本即可。這裡附上一份完整的遷移檢查清單：

```bash
# 完整遷移步驟
npm uninstall -g @anthropic-ai/claude-code  # 1. 移除 npm 版
rm -rf ~/.npm/_npx/                          # 2. 清 npm 快取
curl -fsSL https://claude.ai/install.sh | bash  # 3. 裝原生版
which claude   # 4. 確認路徑是 ~/.local/bin/claude
claude --version  # 5. 確認版本號正確
```

### 3.2 stable vs latest 通道的真實差異

我一開始用的是 `latest` 通道，有一次更新後 `claude doctor` 跳出了一個 shell hook 相關的 warning，同時 `.claude/settings.json` 的格式也變了（新增了幾個欄位）。花了半小時追查才發現是 breaking change（不相容舊版的改動）。

切換到 `stable` 通道後，這類問題就再也沒遇過。stable 大約會延遲一週發布，等於已經幫社群使用者過濾掉有嚴重回歸問題的版本。除非你急著用某個剛推出的新功能，否則 stable 會是更穩妥的選擇。

我的建議是：個人開發用 `stable`，團隊協作也用 `stable`（避免版本不一致造成設定衝突）。只有在需要測試某個最新修復的 bug 時，才臨時切到 `latest`。

### 3.3 我的推薦設定與 claude doctor 輸出解讀

我的 `~/.claude/settings.json`：

```json
{
  "autoUpdatesChannel": "stable"
}
```

就這一個設定項目。保持單純，讓自動更新在 stable 通道上安靜運作即可。

`claude doctor` 的關鍵輸出項目解讀：

| 檢查項目 | 通過指標 | 失敗怎麼辦 |
|----------|----------|------------|
| Binary integrity | 顯示版本號 | 重新執行安裝腳本 |
| Shell integration | hook 已註冊 | 執行 `claude init` |
| Network | API 連線正常 | 檢查 Proxy／VPN 設定 |
| Authentication | 登入狀態有效 | 執行 `claude` 重新登入 |

---

## 四、常見問題

**Q: 原生安裝和 npm 安裝到底有什麼差別？**

A: 原生安裝是獨立的二進位檔，不需要 Node.js，啟動快 2-3 倍，且支援背景自動更新。npm 安裝已經棄用，官方不再推薦。

**Q: 免費帳號能用 Claude Code 嗎？**

A: 不能。需要 Pro（每月 $20）或更高等級的帳號。但如果你有 AWS 帳號，可以透過 Amazon Bedrock 使用，依 API 呼叫量計費。

**Q: Windows 該選 WSL2 還是原生 Git Bash？**

A: 如果你在 Windows 上做 Linux 開發，選 WSL2。原生 Windows + Git Bash 則適合純 Windows 開發環境。WSL2 的額外好處是支援沙盒。

**Q: 怎麼降版到舊版本？**

A: 用安裝腳本指定版本號：`curl -fsSL https://claude.ai/install.sh | bash -s 1.0.58`。降版後建議加上 `"DISABLE_AUTOUPDATER": "1"`，避免被自動更新覆蓋回去。

---

## 五、小結

安裝決策速查：

| 情境 | 推薦方案 |
|------|----------|
| macOS / Linux | 原生安裝 + stable 通道 |
| Windows（Linux 開發） | WSL2 + 原生安裝 |
| Windows（純 Windows 開發） | 原生安裝 + Git for Windows |
| 需要鎖定版本 | 原生安裝 + DISABLE_AUTOUPDATER |
| Docker / CI 環境 | 指定版本號安裝 |

**核心心法**：原生安裝、stable 通道、有問題先跑 `claude doctor`。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：快速開始](/zh-tw/2026/03/28/ai-tools/official-docs/claude-quickstart/)
- 下一篇：[精讀官方文件：Claude Code 如何運作](/zh-tw/2026/03/25/ai-tools/official-docs/how-claude-code-works/)

---

*本文精讀自 [安裝與設定](https://code.claude.com/docs/zh-TW/setup)*

*最後更新：2026-04-09*
