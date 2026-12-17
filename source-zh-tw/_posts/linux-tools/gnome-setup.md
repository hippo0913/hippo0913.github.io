---
title: Ubuntu 22.04 GNOME 桌面環境設定指南
date: 2026-04-02 16:00:00
updated: 2026-12-17 13:20:00
tags:
  - Linux 環境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 1
description: Ubuntu 22.04 GNOME 42.9 / X11 桌面設定與卡頓排錯：含擴充功能、gsettings、orca 誤觸、gnome-shell 記憶體守護與毛玻璃 GPU 實測。
cover: /img/covers/linux-tools.webp
---

> hippo：裝完 Ubuntu 桌面不調校一下總覺得少了點味道。這篇記錄我設定 GNOME 桌面的完整流程，照順序跑完就能得到一個順手又好看的桌面。

---

## 一、這是什麼東西

GNOME 是 Ubuntu 的預設桌面環境，開箱即用但有些地方不夠順手：沒有系統監控、視窗切換不好看、擴充功能管理全靠手動……

本文涵蓋 GNOME 桌面環境的外觀美化、擴充功能安裝與常用設定，基於我的實際環境（Ubuntu 22.04 LTS / GNOME 42.9 / X11），照著做就能配出一套順手的桌面。

<!-- more -->

---

## 二、確認系統資訊

動手之前先看看目前環境，後面的步驟會用到這些資訊：

```bash
# 系統版本
lsb_release -a

# GNOME 版本
gnome-shell --version

# 工作階段類型（X11 或 Wayland，影響部分擴充功能相容性）
echo $XDG_SESSION_TYPE

# 已安裝的擴充功能
gnome-extensions list
```

---

## 三、動畫加速

透過 GNOME Shell / St 支援的減速因子環境變數加速視窗動畫（數值小於 `1.0` 即為加速，例如 `0.75` 表示動畫耗時縮短為原來的 75%），不需要額外安裝擴充功能：

編輯 `/etc/environment`，新增一行：

```ini
GNOME_SHELL_SLOWDOWN_FACTOR=0.75
```

修改後登出並重新登入即生效。為什麼用 `/etc/environment`：GNOME Shell 由 GDM（顯示管理員）啟動，不走 shell 設定檔，而 `/etc/environment` 由 PAM 讀取，對所有登入工作階段都生效。如果更喜歡乾脆地完全關閉動畫，也可以直接執行：

```bash
gsettings set org.gnome.desktop.interface enable-animations false
```

---

## 四、佈景主題與外觀

### 4.1 基礎外觀設定

```bash
# GTK 主題（Ubuntu 內建的藍色變體）
gsettings set org.gnome.desktop.interface gtk-theme 'Yaru-blue'

# 圖示主題
gsettings set org.gnome.desktop.interface icon-theme 'Yaru-blue'

# 深色模式
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'

# 視窗按鈕配置（左上角：圖示 + 最小化 + 最大化 + 關閉）
gsettings set org.gnome.desktop.wm.preferences button-layout 'icon:minimize,maximize,close'

# 頂部列顯示星期幾與秒數
gsettings set org.gnome.desktop.interface clock-show-weekday true
gsettings set org.gnome.desktop.interface clock-show-seconds true
```

### 4.2 安裝第三方主題

如果想用 Adw-gtk、Catppuccin 等第三方主題，需要先啟用 User Themes 擴充功能（見下一節）。主題檔案放在以下位置：

| 類型 | 路徑 | 說明 |
|------|------|------|
| GTK 3 主題 | `~/.themes/<主題名稱>/gtk-3.0/` | 透過 `gsettings` 的 `gtk-theme` 生效 |
| GTK 4 / libadwaita 主題 | `~/.config/gtk-4.0/` | 將主題的 `gtk.css`、`gtk-dark.css` 與 `assets/` 複製或建立符號連結到此目錄 |
| Shell 主題 | `~/.themes/<主題名稱>/gnome-shell/` | 需啟用 User Themes 擴充功能後生效 |
| 圖示主題 | `~/.icons/`（或 `~/.local/share/icons/`） | 透過 `icon-theme` 生效 |

套用第三方 Shell 主題：

```bash
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name '主題名稱'
```

---

## 五、GNOME 擴充功能

### 5.1 安裝方式

**方式一：Extension Manager 用戶端（最省心，推薦）**

Ubuntu 22.04 官方套件庫內建圖形化擴充功能管理員，不依賴瀏覽器外掛，也不受 Firefox Snap 沙箱通訊限制：

```bash
sudo apt install gnome-shell-extension-manager
```

安裝後在應用程式選單開啟 **Extension Manager**，切到 **Browse** 分頁即可直接搜尋並一鍵安裝擴充功能。

**方式二：瀏覽器安裝**

Ubuntu 22.04 官方套件庫中的主機連線套件名稱為 `chrome-gnome-shell`（註：Ubuntu 22.10 及之後才更名為 `gnome-browser-connector`）：

```bash
sudo apt install chrome-gnome-shell
```

安裝後幫瀏覽器裝上 **GNOME Shell integration** 擴充功能，再開啟 https://extensions.gnome.org 搜尋擴充功能並切換開關即可（若瀏覽器是 Snap 版遇到無法連線提示，直接改用方式一更穩妥）。

**方式三：命令列手動安裝**

```bash
# 下載擴充功能 zip
wget -O ext.zip "https://extensions.gnome.org/download-extension/UUID.shell-extension.zip?version_tag=TAG"

# 解壓縮到本機擴充功能目錄
mkdir -p ~/.local/share/gnome-shell/extensions/UUID
unzip ext.zip -d ~/.local/share/gnome-shell/extensions/UUID

# 重啟 GNOME Shell（僅 X11 有效，由 systemd 無損重新啟動；Wayland 需登出重新登入）
kill -TERM "$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"

# 啟用
gnome-extensions enable UUID
```

### 5.2 擴充功能管理常用指令

```bash
gnome-extensions list              # 列出所有已安裝擴充功能
gnome-extensions list --enabled    # 只看已啟用的
gnome-extensions info <UUID>       # 檢視擴充功能詳情
gnome-extensions enable <UUID>     # 啟用
gnome-extensions disable <UUID>    # 停用

# 移除：直接刪除目錄
rm -rf ~/.local/share/gnome-shell/extensions/<UUID>     # 使用者安裝
sudo rm -rf /usr/share/gnome-shell/extensions/<UUID>    # 系統安裝
```

### 5.3 推薦擴充功能清單

我在用的 14 個擴充功能：

| 擴充功能 | 用途 | 來源 |
|------|------|------|
| Applications Menu | 頂部列應用程式分類選單 | 系統內建 |
| User Themes | 允許載入第三方 Shell 主題 | 系統內建 |
| Native Window Placement | Overview 中視窗緊湊排列 | 系統內建 |
| Ubuntu Dock | 左側工作列 | Ubuntu 預設 |
| Vitals | 系統監控（溫度 / CPU / 記憶體） | 手動安裝 |
| Coverflow Alt-Tab | Alt+Tab 3D 視窗切換效果 | 手動安裝 |
| AppIndicator Support | 系統匣圖示支援 | 手動安裝 |
| Logo Menu | 左上角發行版圖示選單 | 手動安裝 |
| Lunar Calendar 農曆 | 頂部列顯示農曆 | 手動安裝 |
| Add to Desktop | 右鍵將應用程式傳送到桌面 | 手動安裝 |
| Workspace indicator | 頂部列工作區指示器 | 手動安裝 |
| Compiz windows effect | 視窗晃動效果 | 手動安裝 |
| Compiz magic lamp | 最小化果凍效果 | 手動安裝 |
| Lock screen background | 自訂鎖定畫面桌布 | 手動安裝 |

---

## 六、常用 gsettings 設定

### 6.1 視窗管理

```bash
# 視窗貼齊（拖曳到螢幕邊緣自動半螢幕/最大化）
gsettings set org.gnome.mutter edge-tiling true

# 新視窗置中
gsettings set org.gnome.mutter center-new-windows true

# 固定為 1 個工作區（不常用多工作區的話建議關閉動態工作區）
gsettings set org.gnome.mutter dynamic-workspaces false
gsettings set org.gnome.desktop.wm.preferences num-workspaces 1
```

### 6.2 檔案管理員（Nautilus）

```bash
# 顯示隱藏檔案
gsettings set org.gnome.nautilus.preferences show-hidden-files true

# 預設清單檢視
gsettings set org.gnome.nautilus.preferences default-folder-viewer 'list-view'
```

### 6.3 自訂快速鍵範例

```bash
# Ctrl+Alt+T 開啟終端機
gsettings set org.gnome.settings-daemon.plugins.media-keys custom-keybindings \
  "['/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/']"
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ name 'Terminal'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ command 'gnome-terminal'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ binding '<Control><Alt>t'
```

---

## 七、踩坑與效能排錯（實測更新）

這套桌面長期跑在主力開發機（Ubuntu 22.04 LTS / GNOME 42.9 / X11 / RTX 4060 Ti）上，用久了最常見的是桌面操作遲滯、切換視窗卡頓與 GPU 佔用偏高。下面記錄一次真實排錯定位出來的三個主因與對應改法。

### 7.1 桌面莫名卡頓、上下文切換飆高：先查誤開的 `orca` 螢幕閱讀器

GNOME 預設把 `Alt+Super+S` 綁定給螢幕閱讀器 `orca`，平時按組合鍵很容易誤觸開啟。一旦觸發，`gnome-session-binary` 就會每次登入自動啟動 `orca`。它在我的機器上常駐佔了 `768MiB` 記憶體（其中 `624MiB` 在 Swap），還會持續監聽全桌面與終端機的 AT-SPI 無障礙事件，疊加換頁後把整機上下文切換推到了 `43k~66k/s`、硬體中斷推到 `24k~33k/s`。

先檢查狀態，再關閉並清空誤觸快速鍵：

```bash
# 檢視是否誤開了螢幕閱讀器，以及 orca 是否正在執行
gsettings get org.gnome.desktop.a11y.applications screen-reader-enabled
pgrep -af orca

# 關閉螢幕閱讀器並清空 Alt+Super+S 快速鍵，避免日後再度誤觸
gsettings set org.gnome.desktop.a11y.applications screen-reader-enabled false
gsettings set org.gnome.settings-daemon.plugins.media-keys screenreader "[]"

# 若確認不需要報讀功能，先標記保留 pyatspi（如需無障礙控制項樹）再移除 orca
sudo apt-mark manual python3-pyatspi
sudo apt-get remove -y orca
```

這裡有一個容易順手踩的坑：如果本機還要跑依賴 AT-SPI 控制項樹的桌面自動化或 `pyatspi` 腳本，請保留 `org.gnome.desktop.interface toolkit-accessibility` 為 `true`。執行上面那句 `apt-mark manual python3-pyatspi` 可以防止後續跑 `apt autoremove` 時把 `python3-pyatspi` 一併清掉。

### 7.2 GNOME Shell（X11 + NVIDIA）記憶體持續上漲：每小時無感自動重載

Ubuntu 22.04 的 `gnome-shell 42.9 + X11 + NVIDIA` 組合存在慢速記憶體洩漏。連續跑幾天不登出，`gnome-shell` 程序很容易漲到 `3GiB` 以上（我排錯前已經漲到 `3,632MiB`，其中 `2,985MiB` 被擠進 Swap），切換視窗時會頻繁換頁而遲滯。

排錯第一步可以先停用擴充功能，排除單一擴充功能洩漏：

```bash
# 檢視 gnome-shell 的實體記憶體與 Swap 佔用
pid="$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"
grep -E '^(VmRSS|VmSwap):' "/proc/${pid}/status"

# 若懷疑是單一擴充功能洩漏，可先全部停用再逐一排錯
gnome-extensions list --enabled | while read -r ext; do gnome-extensions disable "$ext"; done
```

如果停用擴充功能後 `gnome-shell` 本身還在慢速漲記憶體，可以在 X11 下加一個 `systemd --user` 定時守護腳本。它只在 `VmRSS + VmSwap >= 1536MiB`，並且處於鎖定畫面或鍵盤滑鼠閒置滿 5 分鐘時才觸發重載，平時寫程式幾乎無感。

這裡刻意用 `kill -TERM <MainPID>` 而不是常見的 `killall -HUP` 或 `kill -9`：實測 GNOME 42.9 已停用 `org.gnome.Shell.Eval`，也不把 `SIGHUP` 當作重載訊號；而收到 `SIGTERM` 可以正常結束（exit 0），隨即由 `org.gnome.Shell@x11.service`（預設組態 `Restart=always`、`RestartSec=0ms`）無損重新啟動，零 coredump、不會中斷終端機程序，也不會觸發 `OnFailure` 把全部擴充功能停用。

建立 `~/.local/bin/gnome-shell-mem-guard.sh` 並加上執行權限（`chmod +x`）：

```bash
#!/usr/bin/env bash
# 僅在 X11 下生效：當 gnome-shell 的 VmRSS+VmSwap 超過門檻值且鎖定畫面／閒置時無損重載
set -euo pipefail

readonly THRESHOLD_MB="${THRESHOLD_MB:-1536}"
readonly MIN_IDLE_SEC="${MIN_IDLE_SEC:-300}"
DRY_RUN=0
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=1
fi

log() { printf '[gnome-shell-mem-guard] %s\n' "$*"; }

# Wayland 下自動跳過，避免強制結束工作階段導致視窗全部關閉
if ! systemctl --user is-active --quiet org.gnome.Shell@x11.service; then
  log "Skip: org.gnome.Shell@x11.service is not active (non-X11 session)."
  exit 0
fi

pid="$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service 2>/dev/null || true)"
if [[ -z "$pid" || "$pid" == "0" || ! -r "/proc/${pid}/status" ]]; then
  log "Skip: unable to locate active gnome-shell PID."
  exit 0
fi

total_mb="$(awk '/^VmRSS:/{r=$2} /^VmSwap:/{s=$2} END{printf "%d\n", int((r+s)/1024)}' "/proc/${pid}/status")"
if (( total_mb < THRESHOLD_MB )); then
  log "OK: gnome-shell (PID=${pid}) total=${total_mb}MiB < threshold=${THRESHOLD_MB}MiB."
  exit 0
fi

# D-Bus 查詢失敗時預設按「未鎖定畫面、閒置 0s」保守跳過，絕不中斷工作
locked=0
lock_out="$(gdbus call --session --dest org.gnome.ScreenSaver --object-path /org/gnome/ScreenSaver --method org.gnome.ScreenSaver.GetActive 2>/dev/null || true)"
if [[ "$lock_out" == *"(true,"* ]]; then
  locked=1
fi

idle_out="$(gdbus call --session --dest org.gnome.Mutter.IdleMonitor --object-path /org/gnome/Mutter/IdleMonitor/Core --method org.gnome.Mutter.IdleMonitor.GetIdletime 2>/dev/null || true)"
idle_ms="$(printf '%s' "$idle_out" | sed -En 's/.*uint64 ([0-9]+).*/\1/p')"
idle_sec=$(( ${idle_ms:-0} / 1000 ))

if (( locked == 0 && idle_sec < MIN_IDLE_SEC )); then
  log "Defer: total=${total_mb}MiB >= ${THRESHOLD_MB}MiB, user active (idle=${idle_sec}s)."
  exit 0
fi

if (( DRY_RUN == 1 )); then
  log "DRY-RUN: would send SIGTERM to PID=${pid} (total=${total_mb}MiB, locked=${locked}, idle=${idle_sec}s)."
  exit 0
fi

log "Reloading gnome-shell PID=${pid} (total=${total_mb}MiB, locked=${locked}, idle=${idle_sec}s)."
kill -TERM "$pid"
```

配套寫入 `~/.config/systemd/user/gnome-shell-mem-guard.service` 與 `.timer`：

```ini
# ~/.config/systemd/user/gnome-shell-mem-guard.service
[Unit]
Description=Reload GNOME Shell (X11) when memory exceeds threshold while idle/locked
After=graphical-session.target

[Service]
Type=oneshot
Environment=THRESHOLD_MB=1536
Environment=MIN_IDLE_SEC=300
ExecStart=%h/.local/bin/gnome-shell-mem-guard.sh
```

```ini
# ~/.config/systemd/user/gnome-shell-mem-guard.timer
[Unit]
Description=Hourly GNOME Shell (X11) memory leak guard timer

[Timer]
OnCalendar=hourly
RandomizedDelaySec=120
Persistent=false

[Install]
WantedBy=timers.target
```

啟用並執行一次 `--dry-run` 驗證：

```bash
systemctl --user daemon-reload
systemctl --user enable --now gnome-shell-mem-guard.timer
~/.local/bin/gnome-shell-mem-guard.sh --dry-run
# 實際輸出範例：
# [gnome-shell-mem-guard] OK: gnome-shell (PID=1544621) total=454MiB < threshold=1536MiB.

# 檢視每小時執行紀錄
journalctl --user -u gnome-shell-mem-guard.service -n 20
```

這套方案有兩個真實邊界需要注意：一是**僅適用於 X11 工作階段**（Wayland 下對 `gnome-shell` 送出 `SIGTERM` 會直接終止全部 GUI 程序，腳本開頭已強制檢查並跳過）；二是 X11 重載雖不會中斷視窗與終端機程序，但螢幕仍會黑閃 `1~2` 秒，所以必須保留上面的鎖定畫面或閒置 5 分鐘保護，避免螢幕錄影或寫程式時被打斷。

### 7.3 `Blur my Shell` GPU 佔用偏高：`hacks-level=3` 的代價與取捨

如果你裝了 `Blur my Shell`（以下實測基於 GNOME 42.9 下的 v47 版本，GNOME 45+ 新版內部實作有所差異），並且為了霧面終端機開啟了 `hacks-level=3`，可以看一下擴充功能原始碼 `~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/extension.js` 裡的 `_update_clipped_redraws`。當 `HACKS_LEVEL === 3` 時，擴充功能會呼叫 `Meta.add_clutter_debug_flags(..., DISABLE_CLIPPED_REDRAWS, null)` 停用合成器局部重繪，哪怕螢幕上只閃爍一個游標也會觸發全螢幕重繪。

同一台 RTX 4060 Ti 上單測擴充功能參數：關掉 `hacks-level=3` 並改用靜態頂部列／Dock 模糊後，GPU 佔用從 `37% / 1211MiB` 降到 `17~20% / 979MiB`。想兼顧終端機毛玻璃又想降一半 GPU，最省心的折衷改法是把 `hacks-level` 從 `3` 降到 `1`，同時保持應用程式模糊開啟：

```bash
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 1
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/blur true
```

如果更看重原汁原味的動態霧面效果、顯示卡餘裕也充足，直接保留 `hacks-level=3` 並交給 7.2 的每小時記憶體守護定時處理即可。

### 7.4 最佳化前後 14.5 小時隔夜實測對比

下面是移除 `orca`、開啟 7.2 記憶體守護，同時**保留 `Blur my Shell` 完整動態毛玻璃**後隔夜執行 14.5 小時的整機複測結果（統計口徑為整機常態負載，與 7.3 單獨切換模糊等級的對比不同）：

| 實測指標 | 最佳化前 | 最佳化後實測 |
| :--- | :--- | :--- |
| 上下文切換 `cs` | `43k~66k/s` | `23k~26k/s`（降幅過半） |
| 系統中斷 `in` | `24k~33k/s` | `15k~16.5k/s` |
| CPU 閒置率 / 15m 負載 | `82%~84%` / `2.37` | `90%~91%` / `1.58` |
| `gnome-shell` 總記憶體（RSS+Swap） | `3,632MiB` | `451MiB`（隔夜 14.5h） |
| GPU 佔用 / 溫度（保留毛玻璃） | `40%` / `55°C` | `36%` / `50°C` |
| `zram0` Swap 使用率 | `98%`（`15.3/15.6GiB`） | `88%`（`13.7/15.6GiB`） |

最後順帶提一句：如果清理完桌面後 `zram0` Swap 依然在 80% 以上，通常就不再是 `gnome-shell` 的問題了。優先用 `ps` 或 `smem` 查一下常駐多開瀏覽器、IDE 與本機容器服務的記憶體佔用。

### 7.5 X11 vs Wayland 與手動重載擴充功能

Ubuntu 22.04 預設使用 Wayland，但部分視覺擴充功能與舊工具在 X11 下相容性更好（登入畫面右下角齒輪可切換）。手動安裝擴充功能或想立即重載桌面時：

- **X11**：優先送出 `SIGTERM` 讓 systemd 無損重新啟動（保留全部已開啟視窗與終端機程序）：
  ```bash
  kill -TERM "$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"
  ```
- **Wayland**：不支援原地重載 Shell，修改底層擴充功能後需要登出並重新登入。

---

## 八、設定備份與還原

設定完成後，用 `dconf dump` 整份匯出 GNOME 設定（比零散執行 `gsettings get` 更完整且可直接匯入還原），再搭配擴充功能清單一起存下來：

```bash
# 匯出目前啟用的擴充功能清單
gnome-extensions list --enabled > ~/gnome-extensions.list

# 完整匯出 /org/gnome/ 下的桌面與擴充功能設定
dconf dump /org/gnome/ > ~/gnome-dconf.ini
```

在新環境裝好對應擴充功能後，一行指令即可還原全部外觀、快速鍵與視窗設定：

```bash
dconf load /org/gnome/ < ~/gnome-dconf.ini
```

---

> **延伸閱讀（全鏈路進階專欄）**：如果你想在此基礎上進一步打造從 **GRUB 開機選單、Plymouth、GDM 登入畫面、暗色霧面玻璃桌面、中英等寬字型與 `fcitx5` 輸入法，到終端機 CLI / Qt5 / VS Code & Cursor / Chrome** 的跨版本（Ubuntu 22.04 / 24.04）全鏈路統一方案，並解決雙檔案管理員透明度不一致、`fontconfig` 優先權壓制等深坑，可以繼續閱讀專題連載 👉 [Ubuntu GNOME 暗色毛玻璃全鏈路美化實戰 · 目錄](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)。

---

*最後更新：2026-12-17*
---

## 系列導覽

- 目錄：[Ubuntu 開發工作站建置實戰 · 目錄](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- 下一篇：[Ubuntu GNOME 暗色霧面玻璃桌面框架與雙檔案管理員透明度統一排錯（22.04 / 24.04）](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)
