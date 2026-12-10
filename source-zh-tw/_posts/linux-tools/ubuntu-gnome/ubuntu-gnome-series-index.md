---
title: Ubuntu 開發工作站建置實戰 · 目錄
date: 2026-12-03 18:00:00
updated: 2026-12-09 15:30:00
tags:
  - Linux 環境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 0
sticky: 5
description: Ubuntu 22.04 / 24.04 主力開發工作站從零建置連載目錄：涵蓋 GNOME 基礎設定、暗色霧面玻璃全鏈路美化、字型/輸入法/終端機/Qt5/編輯器/Chrome 工程統一、GRUB 到鎖定畫面閉環，以及 Vim 9、VS Code/Cursor、tmux、delta/fzf/zoxide 與 Typora 效率美化全鏈路。
cover: /img/ubuntu-gnome/series-cover.webp
---

之前寫過一篇偏入門的 [Ubuntu 22.04 GNOME 桌面環境設定指南](/zh-tw/2026/04/02/linux-tools/gnome-setup/)，解決了裝完系統後安裝擴充功能、更換佈景主題、設定基本工作環境的起步問題。但真正把 Ubuntu 當作日常主力開發機用久了，很快就會撞上另一類更折磨人的體驗割裂：

- 桌面套了暗色毛玻璃，切換到 Nautilus 卻發白過透，和旁邊的 Nemo 透明度完全對不上；
- 設定了中英混排字型，`fontconfig` 卻死活被系統預設設定搶走優先權，調好字型後在 Chrome 網址列按 `Ctrl+C` 突然失靈；
- GTK 應用程式好不容易統一了，打開 Qt5 軟體、終端機工具和瀏覽器卻又風格各異；
- 桌面再精緻，重新開機那一刻先跳出刺眼的預設 GRUB、紫色 GDM 登入頁和割裂的鎖定畫面背景，整體感瞬間破功。

這套 **Ubuntu 開發工作站建置實戰**（共 8 篇正文）就是一次圍繞**「從零建置一台主力 Linux 開發機：基礎建設 + 全鏈路視覺統一 + 底層工程排錯 + 終端機與高頻開發工具套件 + 可重現可還原」**的完整復盤：基於 **Ubuntu 22.04 LTS** 與 **Ubuntu 24.04 LTS** 雙機實測，既涵蓋新裝桌面後的 GNOME 擴充功能與視窗習慣初始化、**深色霧面玻璃（Dark Frosted Glass）+ 日落海島冷暖晝夜視覺**全鏈路閉環，也涵蓋經典 Vim 9 + `vimplus` 以及 VS Code / Cursor / `tmux` / `git-delta` / `fzf` / `zoxide` / Typora / Guake / gedit 的全端美化與效率對齊，所有關鍵改動都留有備份與一鍵還原方案。

<!-- more -->

---

## 配套開源套件（按需模組化安裝）

不想逐篇文章複製設定？本系列核心設定（`gnome-blur`、`fonts-ime`、`vim9-frosted`、`dev-tools-theme` 四大獨立模組）已打包成 MIT 開源儲存庫 **[`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)**，支援 `--dry-run` 演練、按模組單選與自動快照 `--restore` 一鍵還原：

```bash
git clone https://github.com/hippo0913/ubuntu-dev-workstation-kit.git
cd ubuntu-dev-workstation-kit
./apply.sh --dry-run            # 先預覽全部改動（零寫入）
./apply.sh --only vim9-frosted  # 也可僅啟用單一模組
```

---

## 10 秒看懂：最終美化配方總覽表

先看整套方案的最終落地清單，方便你在動手前對全鏈路相依關係有一個全局檢視：

| 層級 | 元件 / 維度 | 最終實測配方與核心參數 | 對應篇目 |
| :--- | :--- | :--- | :-: |
| **雙機環境** | 作業系統與桌面堆疊 | 主力機：Ubuntu 22.04.5 LTS + GNOME 42.9 (X11) + Blur my Shell v47<br>輔助開發機：Ubuntu 24.04.5 LTS + GNOME 46.0 (X11) + Blur my Shell v78 | 全系列 |
| **GNOME 基礎與擴充功能** | 動畫、擴充功能與視窗習慣 | `GNOME_SHELL_SLOWDOWN_FACTOR=0.75`、`Extension Manager`、14 個常用功能擴充功能、`edge-tiling` / `center-new-windows` / `list-view` 與 X11/Wayland 選型 | [#1](/zh-tw/2026/04/02/linux-tools/gnome-setup/) |
| **GTK / Shell 佈景主題** | 桌面全域外觀 | `Fluent-round-Dark`（搭配 Nautilus 不透明實底 CSS 覆寫，修復雙層半透） | [#2](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **圖示主題** | 資料夾與系統圖示 | `Colloid-Dark`（預設經典天藍資料夾，`./install.sh -t default`） | [#2](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **游標主題** | 指標樣式與尺寸 | `Bibata-Modern-Ice`（`cursor-size=32`，桌面與 GDM 全域對齊） | [#2](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) / [#5](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **動態桌布** | 晝夜自動過渡 | GNOME 原生 XML `sunset-dynamic.xml`（零背景程序）：白天暖色海面 `sunset-calm-sea.jpg` ↔ 夜晚藍紫海島 `twilight-island-sea.jpg` | [#2](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Blur my Shell** | 跨版本毛玻璃調校 | 白名單模式 `enable-all=false`（排除瀏覽器）；<br>22.04 (v47)：`opacity=190` / `brightness=1.0` / `sigma=30` / `hacks-level=3` + `blur-actor` 命名修復；<br>24.04 (v78)：`opacity=205` / `brightness=0.6` / `sigma=30` / 關閉 `dynamic-opacity` | [#2](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Dash to Dock** | 底部懸浮 Dock | `dock-position='BOTTOM'`、`extend-height=false`、`dash-max-icon-size=36`、`transparency-mode='FIXED'`、`background-opacity=0.25`、`background-color='#141720'`、`running-indicator-style='DOTS'` | [#2](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **字型體系與字級** | 混排與渲染參數 | 英文 `Inter`（可變字型）+ 中文 `HarmonyOS Sans SC`（4 字重）+ 等寬 `Sarasa Term SC Nerd`；`fontconfig` 強綁定 `binding="strong"`；字級：UI `Inter 11` / 文件 `Inter 12` / 標題列 `Inter Semi-Bold 11` / 等寬 `13` / Terminator 內文 `14` | [#3](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **輸入法** | 中文輸入與佈景主題 | `fcitx5` + `fcitx5-rime`（`keyboard-us` + `rime`），`Theme=macOS-dark`、`Font="Inter 11"`、`TriggerKeys=Control+space`、`PreeditEnabledByDefault=False`（修復 Chrome `Ctrl+C`） | [#3](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **終端機 CLI 套件** | 日常 Shell 生態 | `Zsh + Powerlevel10k + Terminator`，免 `sudo` 部署至 `~/.local/bin`：`eza`、`bat`（`OneHalfDark` + `catp`）、`btop`（`adwaita-dark` 透明底）、`fastfetch`（天藍配色驗收面板） | [#4](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Qt5 應用程式** | 跨工具組消除割裂 | `QT_QPA_PLATFORMTHEME=qt5ct` + `Fusion` + `Colloid-Dark` + `standard_dialogs=gtk3` + 21 色槽 `fluent-round-dark.conf` + 圓角 QSS | [#4](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **VS Code / Cursor** | 編輯器字型與配色 | `Catppuccin Mocha` + `Material Icon Theme` + `Sarasa Term SC Nerd`（開啟連字、`fontWeight=400`），保留原 JSONC 註解無損修改 | [#4](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Chrome** | 瀏覽器暗色一體化 | 離線安全腳本 `apply-chrome-theme.sh`：校驗程序完全結束 → 備份 `Preferences` → 寫入 `system_theme=0`（Classic 避開半透明 GTK3 分頁列灰底暗字）、`color_scheme2=2`（暗色）與三族字型，支援 `--restore` | [#4](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **GRUB** | 開機引導選單 | `vinceliuice/grub2-themes`（`Tela` 1080p，`/boot/grub/themes/tela-sunset/`）+ Pillow 調暗轉 `1920x1080` baseline JPEG（`~246 KB`，`progressive=False`） | [#5](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Plymouth** | 開機過渡動畫 | 極簡暗黑原生 `bgrt`（主機板 Logo + 暗色載入圈）+ `update-initramfs -u`，腳本支援 `--keep-plymouth` 與 `--restore` | [#5](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **GDM** | 系統登入介面 | 解包 Yaru 重編獨立 `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`，經 `update-alternatives`（優先權 `50`）無損掛載 + `/etc/dconf/db/gdm.d/01-custom-theme` | [#5](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **鎖定畫面** | 工作階段鎖定閉環 | `unlockDialogBackground`（指向 `twilight-island-sea.jpg`）+ `Blur my Shell` 鎖定畫面模糊（`blur=true`） | [#5](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **終端機 Vim IDE** | C/C++ 與 Markdown 基座 | `vimplus` 框架打底 + `coc.nvim` + `clangd` 取代 YCM + `<F7>/<F8>` 瀏覽器與 `glow` 終端機雙模式預覽 | [#6](/zh-tw/2026/04/01/linux-tools/vimplus-setup/) |
| **Vim 9 美化與效能** | 暗色毛玻璃與大檔案防卡死 | 零侵入三檔案方案：`Catppuccin Mocha` 透底 + `#1e1e2e` 圓角實底浮窗 + 膠囊 Airline + Vim 9 原生縮排線 + ~130ms 冷啟動 + >2MB Buffer 級降級（33.7ms 秒開） | [#7](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) |
| **開發軟體效率對齊** | IDE / tmux / Git / 輕量工具 | VS Code & Cursor 精修與雙端 `clangd` 對齊、零外掛原生 `tmux` 膠囊狀態列（含真彩色/波浪線/雙通道剪貼簿）、`delta` / `fzf` / `fd` / `zoxide` / `bat` 效率鏈與 Typora / Guake / gedit 收尾 | [#8](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) |

---

## 全鏈路視覺分層架構圖

整套美化不是零散地堆砌外掛，而是按開機與互動生命週期分層解耦——每一層有明確的邊界、獨立的設定檔和對應的還原入口：

{% mermaid %}
flowchart TD
    BOOT["啟動鏈路 (#4)<br/>GRUB → Plymouth → GDM"] --> SHELL["視覺骨架 (#1)<br/>GNOME + Fluent-Dark + Blur"]
    SHELL --> TEXT["字型與輸入 (#2)<br/>fontconfig 強綁定 + fcitx5"]
    TEXT --> CLI["終端機與編輯器 (#3/#5/#6)<br/>Zsh · Vim 9 · VS Code · tmux"]
    TEXT --> GUI["Qt5 與瀏覽器 (#3)<br/>qt5ct Fusion · Chrome 暗色"]
    SHELL --> LOCK["鎖定畫面 (#4)<br/>gdm-gresource + 鎖定模糊"]
    LOCK -.->|"解鎖返回"| SHELL
{% endmermaid %}

---

## 實機成品總覽

![Ubuntu GNOME 暗色毛玻璃全鏈路美化成品桌面實拍（日落海島桌布 + Terminator fastfetch/eza + Nautilus 霧面實底）](/img/ubuntu-gnome/00-desktop-hero.webp)

---

## 雙機對齊基線與三條工程鐵律

### 1. 雙機實測基線對照

這套方案同時在一台 **Ubuntu 22.04 LTS** 主力機和一台 **Ubuntu 24.04 LTS** 輔助開發機上落地驗證。兩個 LTS 版本跨越了 GTK3 到 GTK4 / libadwaita、GNOME Shell 42 到 46 以及 `Blur my Shell` 的大版本重構，因此後續每篇遇到版本差異都會明確拆開說明：

| 對照維度 | 主力機（環境 A） | 輔助開發機（環境 B） | 關鍵差異與處理要點 |
| :--- | :--- | :--- | :--- |
| **系統版本** | Ubuntu 22.04.5 LTS (Jammy Jellyfish) | Ubuntu 24.04.5 LTS | 均基於 **X11** 工作階段實測 |
| **GNOME Shell** | `42.9` (Mutter) | `46.0` | 部分擴充功能 API 與 dconf 鍵路徑不同 |
| **Blur my Shell** | `v47` | `v78` | v47 需補齊 `blur-actor` 命名；v78 改走 `pipeline_default` 參數 |
| **檔案總管** | Nautilus 42 (GTK3) + Nemo | Nautilus 46 (GTK4 / libadwaita) + Nemo | 22.04 視窗類別名稱為 `Org.gnome.Nautilus`（大寫 `O`），24.04 為 `org.gnome.Nautilus`；CSS 覆寫分別落於 `gtk-3.0` 與 `gtk-4.0` |
| **終端機工具** | Terminator `2.1.1` | Terminator `2.1.3` | 字型、配色與 `Zsh + P10k` 設定透過 `rsync` 跨機對齊 |

### 2. 三條工程鐵律（確保調校不翻車）

美化 Linux 桌面最怕「改的時候很爽，系統升級或改壞一步就直接進不去桌面」。本系列從第一條指令開始就確立三條工程底線：

1. **改前統一備份，自動產生 `restore.sh`**
   所有桌面、GTK、終端機與 `dconf` 改動前，先統一快照到 `~/.local/share/desktop-theme-backup-<timestamp>/`，並同時產生可執行的 `restore.sh`（一鍵 `dconf load` 並還原 `gtk-3.0` / `gtk-4.0` / `terminator/config`），絕不未備份直接修改。
2. **絕不暴力覆寫系統套件檔案，走官方擴充點與使用者態隔離**
   - GDM 登入佈景主題不直接覆蓋 `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource`，而是編譯獨立資源包放到 `/usr/local/share/gnome-shell/`，透過 Ubuntu 原生 `update-alternatives` 以優先權 `50` 接管；
   - 24.04 的 `~/.config/gtk-4.0/gtk.css` 不破壞原佈景主題檔案，而是保留符號連結備份並用 `@import` 包裝原 CSS 再追加局部覆寫；
   - 終端機 CLI 工具與 Qt5 配色全部免 `sudo` 落在使用者目錄（`~/.local/bin`、`~/.config/qt5ct`），系統升級不會沖毀客製化設定。
3. **關鍵改造全部封裝 `--restore` 一鍵還原**
   涉及 Chrome `Preferences`、GRUB/Plymouth 開機引導設定和 GDM 登入介面的腳本，均內建完整備份與 `--restore` 參數。哪怕升級核心或換回預設桌面，一條指令即可無痕退回原狀態。

---

## 8 篇正文連載目錄

本專欄共 8 篇正文，分為**「桌面基礎與全鏈路視覺」**和**「終端機與開發工具效率套件」**兩大模組，按從零裝機到日常主力開發的動線遞進展開：

### 第一部分 · 桌面基礎與全鏈路視覺（#1～#5）

| # | 文章 | 解決的層級與核心硬派排錯點 | 狀態 |
| :-: | :--- | :--- | :-: |
| 01 | [Ubuntu 22.04 GNOME 桌面環境設定指南](/zh-tw/2026/04/02/linux-tools/gnome-setup/) | **基礎建設層**：新裝桌面起步設定——`GNOME_SHELL_SLOWDOWN_FACTOR` 動畫加速、`Extension Manager` 三種安裝擴充功能方式、14 個常用功能擴充功能清單、視窗習慣 `gsettings`、X11 vs Wayland 選型與記憶體排查 | ✅ 已發布 |
| 02 | [桌面視覺基座、毛玻璃與雙檔案總管排錯](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | **桌面骨架層**：`Fluent-round-Dark` + `Colloid-Dark` + `Bibata-Modern-Ice` + `Dash to Dock` + 原生 XML 晝夜桌布；`Blur my Shell` v47/v78 跨版本調校（含 `hacks-level=3`）；硬派拆解 **Nautilus vs Nemo 毛玻璃透明度不一致**（`WM_CLASS` 大小寫區分 + X11 `Depth 24` vs `Depth 32` 雙重半透，`XGetImage` RGB 定量驗收） | ✅ 已發布 |
| 03 | [字型體系、`fontconfig` 強綁定、`fcitx5` 與快捷鍵排錯](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | **文字與互動層**：`Inter` + `HarmonyOS Sans SC` + `Sarasa Term SC Nerd` 混排選型與舒適字級調優；破解 **Ubuntu `64-language-selector-prefer.conf` 導致 `<alias>` 失效**（改用 `binding="strong"` + 彩色 Emoji 分治保留）；`fcitx5-rime` `macOS-dark` 適配；徹底修復 **Chrome 網址列 `Ctrl+C` 失效**（關閉 Preedit）與 **`Win+D` 顯示桌面失效**；`rsync` 雙機同步 | ✅ 已發布 |
| 04 | [終端機 CLI、Qt5 消除割裂、VS Code/Cursor 與 Chrome 一體化](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | **應用生態層**：免 `sudo` 部署 `eza` / `bat` / `btop` / `fastfetch` 現代終端機套件；`qt5ct` + `Fusion` + 21 色槽 + 圓角 QSS 抹平 Qt5 割裂（`fastfetch` 對齊驗收）；VS Code & Cursor 保留註解無損同步 `Catppuccin Mocha` 與程式連字；**防 Chrome 記憶體覆寫**的離線安全腳本 `apply-chrome-theme.sh`（附 `--restore`） | ✅ 已發布 |
| 05 | [GRUB、Plymouth、GDM 到鎖定畫面的全鏈路閉環](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | **開機與鎖定畫面層**：GRUB `Tela` 佈景主題替換（避開 **11MB progressive JPEG 渲染失敗**，Pillow 調暗轉 `246 KB` baseline JPEG）；Plymouth `bgrt` 極簡暗黑過渡；**無損 GDM 客製化**（重編 `.gresource` + `update-alternatives` + `gdm` 權限隔離）；剖析 Bash `set -euo pipefail` 下 `trap RETURN` 區域變數報錯陷阱；鎖定畫面無縫閉環 + **全域還原速查矩陣與雙機復刻總檢表** | ✅ 已發布 |

### 第二部分 · 終端機與開發工具效率套件（#6～#8）

| # | 文章 | 解決的層級與核心工程要點 | 狀態 |
| :-: | :--- | :--- | :-: |
| 06 | [Ubuntu vimplus 安裝設定指南](/zh-tw/2026/04/01/linux-tools/vimplus-setup/) | **終端機 C/C++ IDE 層**：零侵入改造 `vimplus`，以 `coc.nvim` + `clangd` 取代老舊 YCM，配齊補全／跳轉／懸停／重新命名，並整合 `<F7>/<F8>` 瀏覽器與 `glow` 終端機雙模式 Markdown 預覽 | ✅ 已發布 |
| 07 | [不遷 Neovim：零侵入將經典 Vim 9 + vimplus 改造成現代暗色毛玻璃編輯器](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | **終端機編輯器視覺與效能層**：僅改 3 個使用者自訂檔案，落地 `Catppuccin Mocha` 分層透底、圓角深色實底 `coc.nvim` 浮窗、圓角膠囊 Airline、Vim 9 原生 `leadmultispace` 縮排線、~130ms 冷啟動與雙機實測 >2MB Buffer 級大檔案 33.7ms 秒開保護 | ✅ 已發布 |
| 08 | [Ubuntu 常用開發軟體全鏈路美化與效率對齊：VS Code / Cursor / tmux / Git Delta / fzf / Typora 一站式實戰](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | **全端開發工具效率收尾層**：VS Code & Cursor 細節精修與雙端 `clangd` 對齊、零外掛原生 `tmux` 膠囊狀態列與真彩色/波浪線/雙通道剪貼簿、`delta`/`fzf`/`fd`/`zoxide`/`bat` 終端機效率鏈，以及 Typora / Guake / gedit 視覺收尾 | ✅ 已發布 |
| 09 | [Vim 9 + vimplus 排錯速查：真彩與毛玻璃](/zh-tw/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/) | **Vim 9 故障排錯速查層**：編譯特性健檢、`tmux` 24-bit 真彩與彎波浪線透傳、毛玻璃透明失效與實底浮窗、Airline 亂碼、`coc.nvim` + `clangd` 報錯與大檔案全域汙染排錯 | ✅ 已發布 |
| 10 | [Ubuntu Fcitx5 中文輸入法排錯速查](/zh-tw/2026/12/10/linux-tools/ubuntu-gnome/08-fcitx5-chinese-ime-troubleshooting-cheatsheet/) | **輸入法故障排錯速查層**：30 秒 `fcitx5-diagnose` / `im-config` 健檢、IBus 搶佔、GTK/Qt 前端套件與自帶 Qt5 函式庫符號連結、Chrome/VS Code X11 與 Wayland 適配、Preedit 吞鍵與 Rime 重新部署 | ✅ 已發布 |

---

## 閱讀與復刻建議

- **剛裝完 Ubuntu，想從零配齊整套主力開發工作站**：按 `#1 → #2 → #3 → #4 → #5` 順序推進，先建置好 GNOME 擴充功能與視窗習慣，再打通桌面視覺、字型輸入法、應用生態和開關機閉環，最後用 `#5` 末尾的雙機總檢表逐項驗收；接著繼續補齊 `#6 vimplus`、`#7 Vim 9 美化效能篇` 與 `#8 常用開發軟體效率對齊`。
- **只想單點解決手邊某個頑固 Bug**：完全不必從頭照抄，可以直接按症狀跳到對應章節：
  - **剛裝完系統不知裝哪些擴充功能、X11/Wayland 怎麼選、GNOME 記憶體佔用高** → 直奔 [#1](/zh-tw/2026/04/02/linux-tools/gnome-setup/)；
  - **Nautilus 和 Nemo 毛玻璃深淺不一、22.04 上 Nautilus 根本不模糊或頂部列有殘影** → 直奔 [#2](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) 的 `WM_CLASS` 大小寫、X11 色深與 `hacks-level=3` 排錯；
  - **改了 `fonts.conf` 用 `<alias>` 卻死活還是回落 `Noto Sans CJK SC` / 彩色 Emoji 變空白 / Chrome `Ctrl+C` 或 `Win+D` 失靈** → 直奔 [#3](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)；
  - **Qt5 軟體依然白底刺眼、直接改 Chrome `Preferences` 重新啟動就被還原** → 直奔 [#4](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) 的 `qt5ct` 色盤方案與離線腳本；
  - **GRUB 換完高解析度桌布黑畫面、想改 GDM 又怕系統更新炸掉、Shell 腳本 `trap RETURN` 報未繫結變數** → 直奔 [#5](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/)；
  - **想快速建置一套免編譯 YCM 的 Vim C/C++ + Markdown 環境** → 直奔 [#6](/zh-tw/2026/04/01/linux-tools/vimplus-setup/)；
  - **不想遷 Neovim，想把經典 Vim 9 + `vimplus` 改成 Catppuccin 暗色毛玻璃並防止大檔案卡死** → 直奔 [#7](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)；
  - **想一口氣對齊 VS Code / Cursor 細節、零外掛 `tmux` 膠囊狀態列、`git-delta` / `fzf` / `zoxide` 效率鏈與 Typora / Guake / gedit** → 直奔 [#8](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/)。

👉 從基礎篇開始：[Ubuntu 22.04 GNOME 桌面環境設定指南](/zh-tw/2026/04/02/linux-tools/gnome-setup/) ｜ 或直接進入全鏈路進階：[桌面視覺基座、毛玻璃與雙檔案總管排錯](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)

---

## 一鍵復刻與開源儲存庫

本系列涉及的全部終端機、編輯器、IDE、桌面美化設定與精簡軟體清單，已整理為零第三方相依（純 Python 3 標準函式庫）的模組化遷移儲存庫並開源，已在 **Ubuntu 22.04（GNOME 42 / Python 3.10）** 與 **Ubuntu 24.04（GNOME 46 / Python 3.12）** 雙版本實測通過：

- 開源儲存庫：**https://github.com/hippo0913/dotfiles**
- 支援互動式選單（`./run.py`）、純命令列套件（`--profile cli`）、完整桌面套件（`--profile desktop`）、唯讀健檢（`--check`）、零寫入預覽（`--dry-run`）、離線資源包（`--assets-tar`）以及自動時間戳記備份與一鍵還原腳本（`restore.sh`）。

```bash
git clone https://github.com/hippo0913/dotfiles.git ~/dotfiles
cd ~/dotfiles
./run.py --check                  # 先執行唯讀健檢
./run.py --dry-run --profile cli  # 先預覽改動
./run.py                          # 互動式選單按需安裝
```

---

*更新紀錄：2026-12-04 補充半透明 GTK3 佈景主題下的 gedit / Chrome 對比度避雷與零相依一鍵復刻開源儲存庫（`hippo0913/dotfiles`），全系列共 8 篇正文，均經 Ubuntu 22.04 / 24.04 雙機實測驗證。*
