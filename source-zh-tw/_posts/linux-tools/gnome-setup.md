---
title: Ubuntu 22.04 GNOME 桌面環境設定指南
date: 2026-04-02 16:00:00
updated: 2026-11-30 21:35:00
tags:
  - Linux 環境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 1
description: 基於 Ubuntu 22.04 / GNOME 42.9 / X11 的桌面環境設定指南，涵蓋 GNOME 擴充功能推薦、佈景主題外觀、常用 gsettings 設定與踩坑經驗。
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

# 重啟 GNOME Shell（僅 X11 有效，Wayland 需登出重新登入）
killall -HUP gnome-shell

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

## 七、踩坑經驗

### 7.1 GNOME Shell 記憶體佔用過高

```bash
# 檢視記憶體佔用
ps aux | grep gnome-shell

# 擴充功能衝突排查：先全部停用，再逐一啟用
gnome-extensions list --enabled | while read ext; do gnome-extensions disable "$ext"; done
# 然後逐一啟用，找出吃記憶體的那個
```

### 7.2 X11 vs Wayland

Ubuntu 22.04 預設使用 Wayland，但部分擴充功能（如 Compiz 效果類）在 X11 下相容性更好。登入畫面右下角的齒輪可以切換：

- **X11**：`killall -HUP gnome-shell` 可重啟 Shell，擴充功能相容性佳
- **Wayland**：更安全流暢，但部分擴充功能不相容，Shell 崩潰時需重新登入

如果用的是 Compiz 系列擴充功能，建議切換到 X11。

### 7.3 擴充功能安裝後不生效

手動安裝的擴充功能需要重啟 GNOME Shell 才能辨識：
- X11：`killall -HUP gnome-shell`
- Wayland：登出並重新登入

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

*最後更新：2026-11-30*
---

## 系列導覽

- 目錄：[Ubuntu 開發工作站建置實戰 · 目錄](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- 下一篇：[Ubuntu GNOME 暗色霧面玻璃桌面框架與雙檔案管理員透明度統一排錯（22.04 / 24.04）](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)
