---
title: 告別跨框架割裂：終端機 CLI 套件、Qt5、VS Code/Cursor 與 Chrome 暗色一體化
date: 2026-12-03 18:30:00
updated: 2026-12-04 14:15:00
tags:
  - Linux 環境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 4
description: 打通 Linux 桌面最容易「破功」的應用層：免 sudo 落地 eza/bat/btop/fastfetch，透過 qt5ct 21 色槽與 QSS 消除 Qt5 割裂，無損同步 VS Code/Cursor 與 Chrome 暗色佈景主題（附 --restore 安全腳本）。
cover: /img/ubuntu-gnome/03-ecosystem-cover.webp
---

做完前兩篇的桌面毛玻璃基座、字型 `fontconfig` 強綁定和 `fcitx5` 調校之後，光看桌面空景已經相當舒服了。但 Linux 桌面美化最常見的「破功瞬間」，往往發生在真正開始工作的那一秒：

1. 打開打磨好的毛玻璃終端機，一敲 `ls`、`cat`、`top`，滿螢幕還是上世紀風格的黑白純文字；
2. 順手啟動一個 Qt5 應用程式（資料庫工具、截圖或影音工具），迎面彈出一張灰白發亮、直角邊框、圖示錯亂的視窗，直接把整套暗色桌面撕出一道口子；
3. 切回 VS Code 或 Cursor 寫程式，編輯器和內建終端機字型粗細突變、中文英文對不齊、Nerd 圖示變成豆腐塊；
4. 打開 Chrome 查資料，分頁列、選單列和網頁預設字型各唱各的調，更坑的是網路找來教學改了 `Preferences`，重啟瀏覽器後改動竟然離奇消失。

這一篇我們就把這四個最容易「破功」的應用層一次性打通。整篇延續本系列的工程原則：**設定寫入全程免 `sudo`**（CLI 工具裝在 `~/.local/bin`，Qt5 走使用者態 `qt5ct`，編輯器無損保留原有註解，Chrome 封裝帶 `--restore` 一鍵還原的安全腳本），每一步都有明確的驗收指標，隨時可還原。

<!-- more -->

---

## 一、現代終端機 CLI 視覺套件（免 `sudo` 寫入 `~/.local/bin`）

在[第 2 篇](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)裡，我們已經把終端機字型定在 `Sarasa Term SC Nerd 14`（嚴格中英 2:1 等寬 + Nerd 圖示），搭配 `Zsh + Powerlevel10k + Terminator` 的深藍灰底色（`#131722` + `#89b4fa` 游標）和底圖透底效果。

接下來把日常最高頻的 4 個終端機工具——`eza`、`bat`、`btop`、`fastfetch`——全部以預編譯單一檔案方式放到 `~/.local/bin/` 下：既不需要 `sudo` 動系統套件，也不受 Ubuntu 22.04 官方套件庫版本過舊的限制，雙機（22.04 / 24.04）還能直接 `rsync` 同步。

先確認 `~/.zshrc` 中已將 `~/.local/bin` 放在 `PATH` 最前面：

```bash
export PATH="$HOME/.local/bin:$PATH"
```

### 1.1 `eza`：取代 `ls`，圖示、目錄置頂與 Git 狀態一步到位

`eza` 是 `exa` 的活躍社群繼任者。在 `~/.zshrc` 中按存在性檢測註冊 4 個高頻別名：

```bash
if command -v eza >/dev/null 2>&1; then
  alias ls='eza --icons=auto --group-directories-first'
  alias ll='eza -lh --icons=auto --git --group-directories-first'
  alias la='eza -lah --icons=auto --git --group-directories-first'
  alias lt='eza --tree --level=2 --icons=auto --group-directories-first'
fi
```

這幾個參數組合在日常開發中非常省心：

- `--icons=auto`：互動式終端機下自動渲染 Nerd 檔案類型圖示（與 `Sarasa Term SC Nerd` 完美匹配），一旦輸出被管線重新導向給 `grep`/`awk`，會自動剝離圖示和 ANSI 顏色，不污染腳本解析；
- `--group-directories-first`：目錄永遠排在檔案前面，翻原始碼樹效率翻倍；
- `--git`：在 `ll` / `la` 清單中直接標出每個檔案的 Git 暫存與修改狀態；
- `lt`：兩層目錄樹速覽，排查設定目錄結構比手敲 `tree` 清爽得多。

### 1.2 `bat`：高亮看設定，但刻意保留原生 `cat`

`bat` 負責語法高亮、行號顯示與 Git diff 側邊標記。建立 `~/.config/bat/config`：

```ini
# Modern dark bat configuration
--theme="OneHalfDark"
--style="numbers,changes,header"
--italic-text=always
```

然後在 `~/.zshrc` 裡給它配一個短別名 `catp`：

```bash
if command -v bat >/dev/null 2>&1; then
  alias catp='bat --paging=never'
fi
```

> **為什麼不直接 `alias cat='bat'`？**
> 實戰中我踩過不只一次坑：直接劫持 `cat` 後，雖然多數情況下 `bat` 會自動降級，但一旦遇到快速拼接檔案、複製純文字（不想被行號和框線干擾）或某些互動式終端機封裝，很容易打亂多年肌肉記憶。保留原生 `cat` 保證 100% 相容腳本習慣，想高亮看原始碼或設定檔時敲 `catp <file>`，各司其職最穩妥。

### 1.3 `btop`：透明圓角系統監視器，讓終端機底圖透出來

相比傳統黑白 `top` 或偏硬朗的 `htop`，`btop` 可以直接吃透 24-bit 真彩色與圓角邊框。實測 `~/.config/btop/btop.conf` 核心設定如下（佈景主題檔案 `adwaita-dark.theme` 放在 `~/.config/btop/themes/` 下）：

```ini
color_theme = "~/.config/btop/themes/adwaita-dark.theme"
theme_background = False
truecolor = True
rounded_corners = True
graph_symbol = "braille"
update_ms = 1000
proc_sorting = "cpu lazy"
proc_tree = False
show_battery = False
```

最出效果的是這三行：

- `theme_background = False`：**點睛之筆**。關閉佈景主題內建的不透明背景色，讓 Terminator 的深色底圖和毛玻璃直接透出，不會在精緻的終端機裡硬生生貼出一塊死黑補丁；
- `rounded_corners = True` + `truecolor = True`：邊框圓角與桌面 `Fluent-round-Dark` 風格呼應；
- `graph_symbol = "braille"`：採用點字點陣繪製 CPU／記憶體／網路曲線，在 `Sarasa Term SC Nerd` 下顆粒度遠比粗方塊細膩。桌機可以把 `show_battery` 設為 `False` 省出頂部空間，筆電改回 `True` 即可。

### 1.4 `fastfetch`：天藍極簡儀表板 + 跨框架驗收探針

`fastfetch` 不只是用來發截圖裝酷的——在本系列裡它還有一個很實在的工程用途：**一行指令同時讀取目前 Qt 與 GTK2/3/4 的佈景主題、圖示、字型狀態**，後面調完 Qt5 直接靠它驗收。

寫入 `~/.config/fastfetch/config.jsonc`：

```jsonc
{
  "$schema": "https://github.com/fastfetch-cli/fastfetch/raw/dev/doc/json_schema.json",
  "logo": {
    "type": "small",
    "padding": {
      "top": 1,
      "left": 2,
      "right": 3
    }
  },
  "display": {
    "separator": "  ",
    "color": {
      "keys": "38;2;98;160;234",
      "title": "38;2;153;193;241"
    }
  },
  "modules": [
    "title",
    "separator",
    { "type": "os", "key": "OS      " },
    { "type": "kernel", "key": "Kernel  " },
    { "type": "uptime", "key": "Uptime  " },
    { "type": "de", "key": "DE      " },
    { "type": "wm", "key": "WM      " },
    { "type": "theme", "key": "Theme   " },
    { "type": "icons", "key": "Icons   " },
    { "type": "font", "key": "Font    " },
    { "type": "terminal", "key": "Term    " },
    { "type": "terminalfont", "key": "TermFont" },
    { "type": "cpu", "key": "CPU     " },
    { "type": "gpu", "key": "GPU     " },
    { "type": "memory", "key": "Memory  " },
    "break",
    "colors"
  ]
}
```

這裡的兩個 RGB 顏色不是隨手挑的：`keys` 的 `38;2;98;160;234`（`#62a0ea`）和 `title` 的 `38;2;153;193;241`（`#99c1f1`），恰好與 `Colloid-Dark` 天藍資料夾以及下一節 Qt5 21 色槽裡的連結高光色同源，視覺上渾然一體。

![Terminator 同框實拍：fastfetch 天藍儀表板、eza 目錄圖示、bat OneHalfDark 高亮與 btop 透明圓角點字曲線](/img/ubuntu-gnome/03-terminal-cli-showcase.webp)

---

## 二、Qt5 應用程式去割裂（`QT_QPA_PLATFORMTHEME=qt5ct`，免 `sudo`）

### 2.1 為什麼 GNOME 下的 Qt5 應用程式總會退回「灰白復古風」？

Ubuntu GNOME 是 GTK 主導的桌面環境，系統裡並沒有執行 KDE Plasma 的平台整合服務。Qt5 應用程式啟動時會透過 QPA（Qt Platform Abstraction，Qt 平台抽象層）向桌面詢問外觀設定；一旦環境變數裡缺少對應的平台佈景主題外掛，Qt5 就會直接回退到簡陋的灰白預設外觀：

- 不讀 GNOME 的 `Fluent-round-Dark` 暗色佈景主題；
- 找不到 `Colloid-Dark` 圖示集，工具列退化成殘缺黑白圖示；
- 字型不跟 `Inter 11`，檔案開啟／儲存彈出視窗還是年代感十足的原生 Qt 選擇框。

最輕量的使用者態解法是 **`qt5ct`**（Qt5 Configuration Tool，確認系統已有 `qt5ct` 外掛即可；後續全部設定、色盤、QSS 和環境變數均落在使用者家目錄，完全免 `sudo`）。只要在桌面工作階段中注入：

```text
QT_QPA_PLATFORMTHEME=qt5ct
```

所有 Qt5 程式啟動時都會主動向 `~/.config/qt5ct/qt5ct.conf` 報到，統一接管渲染風格、調色盤、圖示、字型、檔案對話框與 QSS 樣式表。

### 2.2 核心主設定：`~/.config/qt5ct/qt5ct.conf`

建立目錄並準備設定檔：

```bash
mkdir -p ~/.config/qt5ct/{colors,qss}
```

寫入去識別化後的實測 `~/.config/qt5ct/qt5ct.conf`（僅保留核心外觀、字型與互動設定）：

```ini
[Appearance]
color_scheme_path=/home/<user>/.config/qt5ct/colors/fluent-round-dark.conf
custom_palette=true
icon_theme=Colloid-Dark
standard_dialogs=gtk3
style=Fusion

[Fonts]
fixed="Sarasa Term SC Nerd,13,-1,5,50,0,0,0,0,0"
general="Inter,11,-1,5,50,0,0,0,0,0"

[Interface]
activate_item_on_single_click=1
buttonbox_layout=3
cursor_flash_time=1200
dialog_buttons_have_icons=1
double_click_interval=400
gui_effects=@Invalid()
keyboard_scheme=2
menus_have_icons=true
show_shortcuts_in_context_menus=true
stylesheets=/home/<user>/.config/qt5ct/qss/fluent-round-dark.qss
toolbutton_style=4
underline_shortcut=1
wheel_scroll_lines=3
```

有 4 個關鍵點必須核對清楚：

1. **路徑必須寫絕對路徑**：`qt5ct.conf` 裡的 `color_scheme_path` 和 `stylesheets` **不支援 `~` 或 `$HOME` 展開**，請把上面 `/home/<user>` 替換為你實際的 `$HOME` 絕對路徑。
2. **`style=Fusion` + `custom_palette=true`**：`Fusion` 是 Qt 跨平台繪製最穩定、最容易被色盤和 QSS 精準控制的引擎，搭配自訂 21 色槽不會出現第三方 GTK2 橋接佈景主題偶發的控制項錯位或白字白底。
3. **`icon_theme=Colloid-Dark` + `standard_dialogs=gtk3`**：圖示與桌面完全一致；`standard_dialogs=gtk3` 會讓 Qt5 應用程式在彈出「開啟／儲存檔案」對話框時直接呼叫 GTK3 檔案選擇器，徹底告別割裂彈出視窗。
4. **字級與 GNOME 精準對齊**：`general="Inter,11,..."` 對應 GNOME 的 `font-name='Inter 11'`，`fixed="Sarasa Term SC Nerd,13,..."` 對應 `monospace-font-name='Sarasa Term SC Nerd 13'`；再加上第 2 篇的 `fontconfig` 強綁定，Qt5 裡的中文介面會自動平滑回退到 `HarmonyOS Sans SC`。

### 2.3 21 色槽色盤 + 圓角 QSS：把 `Fusion` 雕成 `Fluent-round-Dark`

只切一個 `Fusion` 暗色還不夠，真正做到「不看程序名分不出是 GTK 還是 Qt」，靠的是**色盤兜底 + QSS 精修**兩層配合：

- **21 色槽調色盤（`fluent-round-dark.conf`）**：按 `QPalette` 的 21 個標準色槽分別定義 `active_colors`（視窗聚焦）、`inactive_colors`（視窗失焦）和 `disabled_colors`（控制項停用）三套狀態。視窗主底 `#202020`、輸入區底 `#262626`、交替列 `#2b2b2b`、按鈕面 `#323232` 直接對標第 1 篇裡 `Fluent-round-Dark` 的實測灰階；高亮選取色鎖定 `#3584e4`（與 `Colloid-Dark` 預設天藍一致），失焦時自然降飽和為 `#2c68b0`，連結色 `#62a0ea` / `#99c1f1` 與 `fastfetch` 同色系。因為色盤作用於底層 `QPalette`，即便某個 Qt5 應用程式有大量自訂控制項，也絕不會出現看不清字的反色災難。
- **圓角樣式表（`fluent-round-dark.qss`）**：`Fusion` 原生控制項偏方正、捲軸偏寬。透過 QSS 把 `QToolTip`、`QMenu`、`QPushButton`、`QLineEdit` / `QComboBox` 和 `QTabBar::tab` 統一收成 `6px`～`8px` 圓角；輸入框聚焦邊框、預設主按鈕和選中分頁底邊點亮 `#3584e4`；最後把垂直／水平捲軸改造成 `8px` 透明軌道 + `4px` 圓角懸浮細條。

完整實測色盤與 QSS 摺疊如下，可直接複製寫入：

<details>
<summary>展開檢視完整 21 色槽設定：~/.config/qt5ct/colors/fluent-round-dark.conf</summary>

```ini
[ColorScheme]
active_colors=#ffeceff4, #ff323232, #ff484848, #ff3c3c3c, #ff1e1e1e, #ff282828, #ffeceff4, #ffffffff, #ffeceff4, #ff262626, #ff202020, #ff141414, #ff3584e4, #ffffffff, #ff62a0ea, #ff99c1f1, #ff2b2b2b, #ffeceff4, #ff2c2c2c, #ffeceff4, #80eceff4
disabled_colors=#ff7a7a7a, #ff2b2b2b, #ff3c3c3c, #ff333333, #ff1a1a1a, #ff232323, #ff7a7a7a, #ffaaaaaa, #ff7a7a7a, #ff222222, #ff202020, #ff141414, #ff2b4c75, #ffaaaaaa, #ff4b72a3, #ff6c87a8, #ff272727, #ff7a7a7a, #ff2c2c2c, #ff999999, #50eceff4
inactive_colors=#ffd8dee9, #ff303030, #ff454545, #ff3a3a3a, #ff1e1e1e, #ff282828, #ffd8dee9, #ffffffff, #ffd8dee9, #ff262626, #ff202020, #ff141414, #ff2c68b0, #ffeceff4, #ff62a0ea, #ff99c1f1, #ff2b2b2b, #ffd8dee9, #ff2c2c2c, #ffeceff4, #70eceff4
```

</details>

<details>
<summary>展開檢視完整圓角樣式表：~/.config/qt5ct/qss/fluent-round-dark.qss</summary>

```css
/* Fluent-round-Dark aligned Qt5 stylesheet (qt5ct) */

QToolTip {
  color: #eceff4;
  background-color: #2c2c2c;
  border: 1px solid #444444;
  border-radius: 6px;
  padding: 4px 8px;
}

QMenu {
  background-color: #262626;
  border: 1px solid #3c3c3c;
  border-radius: 8px;
  padding: 4px;
}

QMenu::item {
  padding: 6px 20px 6px 12px;
  border-radius: 6px;
}

QMenu::item:selected {
  background-color: #3584e4;
  color: #ffffff;
}

QPushButton {
  background-color: #323232;
  border: 1px solid #424242;
  border-radius: 6px;
  padding: 5px 12px;
  min-height: 20px;
}

QPushButton:hover {
  background-color: #3c3c3c;
  border-color: #525252;
}

QPushButton:pressed {
  background-color: #2a2a2a;
}

QPushButton:default {
  background-color: #3584e4;
  border-color: #3584e4;
  color: #ffffff;
}

QLineEdit, QPlainTextEdit, QTextEdit, QSpinBox, QDoubleSpinBox, QComboBox {
  background-color: #262626;
  border: 1px solid #3d3d3d;
  border-radius: 6px;
  padding: 4px 8px;
}

QLineEdit:focus, QPlainTextEdit:focus, QTextEdit:focus, QSpinBox:focus, QDoubleSpinBox:focus, QComboBox:focus {
  border: 1px solid #3584e4;
}

QTabBar::tab {
  background-color: #282828;
  border: 1px solid #383838;
  border-bottom: none;
  border-top-left-radius: 6px;
  border-top-right-radius: 6px;
  padding: 6px 14px;
  margin-right: 2px;
}

QTabBar::tab:selected {
  background-color: #323232;
  border-bottom: 2px solid #3584e4;
}

QScrollBar:vertical {
  background: transparent;
  width: 8px;
  margin: 2px;
}

QScrollBar:horizontal {
  background: transparent;
  height: 8px;
  margin: 2px;
}

QScrollBar::handle:vertical, QScrollBar::handle:horizontal {
  background: #4e4e4e;
  border-radius: 4px;
  min-height: 24px;
  min-width: 24px;
}

QScrollBar::handle:hover {
  background: #6a6a6a;
}

QScrollBar::add-line, QScrollBar::sub-line, QScrollBar::add-page, QScrollBar::sub-page {
  background: none;
  border: none;
  width: 0px;
  height: 0px;
}
```

</details>

### 2.4 注入使用者態環境變數與 `fastfetch` 實測驗收

為了讓 GNOME 圖形啟動器和終端機都能繼承該變數，寫入 systemd 使用者環境變數目錄（免 `sudo`），並在 `~/.profile` 留一份兜底：

```bash
mkdir -p ~/.config/environment.d
printf 'QT_QPA_PLATFORMTHEME=qt5ct\n' > ~/.config/environment.d/qt5ct.conf

grep -q 'QT_QPA_PLATFORMTHEME=qt5ct' ~/.profile 2>/dev/null || \
  printf '\nexport QT_QPA_PLATFORMTHEME=qt5ct\n' >> ~/.profile
```

登出重新登入 GNOME 後（或臨時在目前終端機 `export QT_QPA_PLATFORMTHEME=qt5ct` 快速試跑），敲一次 `fastfetch`，如果看到下面三行實測輸出，說明 GTK 與 Qt5 已經嚴絲合縫地對齊了：

```text
Theme     Fusion [Qt], Fluent-round-Dark [GTK2/3/4]
Icons     Colloid-Dark [Qt], Colloid-Dark [GTK2/3/4]
Font      Inter (11pt) [Qt], Inter (11pt) [GTK2/3/4]
```

![Qt5 設定工具（qt5ct）套用 Fluent-round-Dark 色盤與圓角 QSS 後，與 fastfetch [Qt]/[GTK2/3/4] 驗收對齊實拍](/img/ubuntu-gnome/03-qt5-before-after.webp)

---

## 三、編輯器聯動：VS Code & Cursor 無損同步

日常寫程式佔了桌面使用時間的一大半。如果編輯器裡還用預設 `Dark+` 配色或另一套等寬字型，從 Terminator 切到 VS Code / Cursor 時視覺落差依然明顯。

### 3.1 一條指令裝齊雙端佈景主題與檔案圖示擴充套件

VS Code 與 Cursor 各自維護獨立的擴充套件目錄，用 CLI 一次性把兩套核心擴充套件同步到位：

```bash
# VS Code
code --install-extension catppuccin.catppuccin-vsc
code --install-extension pkief.material-icon-theme

# Cursor（如已安裝 cursor CLI）
cursor --install-extension catppuccin.catppuccin-vsc
cursor --install-extension pkief.material-icon-theme
```

選擇 `Catppuccin Mocha` + `Material Icon Theme` 的原因很直接：`Mocha` 的深藍灰底色、柔和前景色與我們桌面 `Fluent-round-Dark` 以及 Terminator 調色盤（`#131722` + `#89b4fa`）處於同一低飽和暗色色域，連續盯螢幕幾小時不刺眼；`Material Icon Theme` 的扁平彩色檔案圖示也與終端機 `eza` 和系統 `Colloid-Dark` 風格呼應。

### 3.2 無損修改 `settings.json`（避雷：別拿 `jq` 硬覆寫 JSONC）

VS Code 的使用者設定位於 `~/.config/Code/User/settings.json`，Cursor 位於 `~/.config/Cursor/User/settings.json`。

這裡有一個老手常提醒、新手常中招的坑：**這兩個 `settings.json` 實際上是 JSONC（JSON with Comments）格式**，允許包含 `//` 單行註解、`/* */` 區塊註解和尾隨逗號。如果你習慣性用 `jq '. + {...}' settings.json` 批次覆寫，輕則直接因註解報錯結束，重則把辛辛苦苦記下的設定註解全部清空。

最穩妥的做法是先備份一份原檔案，再在編輯器內直接合併以下實測設定（保留原有註解和外掛項目不動）：

```bash
# 修改前順手備份
cp ~/.config/Code/User/settings.json ~/.config/Code/User/settings.json.bak 2>/dev/null || true
cp ~/.config/Cursor/User/settings.json ~/.config/Cursor/User/settings.json.bak 2>/dev/null || true
```

合併到 `settings.json` 的核心欄位：

```jsonc
{
  "workbench.colorTheme": "Catppuccin Mocha",
  "workbench.iconTheme": "material-icon-theme",
  "editor.fontFamily": "'Sarasa Term SC Nerd', 'JetBrains Mono', Consolas, monospace",
  "terminal.integrated.fontFamily": "'Sarasa Term SC Nerd', monospace",
  "editor.fontWeight": "400",
  "editor.fontLigatures": true
}
```

幾個實測打磨過的細節：

- **`editor.fontFamily` 首位鎖定 `Sarasa Term SC Nerd`**：程式碼註解裡的中文與程式碼裡的英文嚴格保持 2:1 等寬對齊（寫 Markdown 表格、ASCII 架構圖或中英混排對齊註解時尤其舒適），同時保留 `'JetBrains Mono', Consolas, monospace` 作為降級鏈；
- **`terminal.integrated.fontFamily` 單獨宣告**：確保在編輯器下方整合終端機裡跑 Powerlevel10k、`eza`、`btop` 時圖示與曲線全部正常渲染，不再出現方塊亂碼；
- **`editor.fontWeight: "400"` + `editor.fontLigatures: true`**：鎖定常規 400 字重避免部分 Linux 渲染下發虛，同時開啟 `=>`、`!==`、`->`、`<=` 等程式連字。

![VS Code 套用 Catppuccin Mocha、Material Icon Theme 與 Sarasa Term SC Nerd 程式連字實拍](/img/ubuntu-gnome/03-vscode-cursor-mocha.webp)

---

## 四、Chrome 暗色一體化（防覆寫避雷 + 帶 `--restore` 安全腳本）

把終端機、Qt5 和編輯器都搞定後，最後一個高頻「破功大戶」就是 Chrome。很多人調 Chrome 暗色習慣去改 `~/.config/google-chrome/Default/Preferences`，結果一重啟全白幹——我們先拆透這個坑，再給出一勞永逸的安全腳本。

### 4.1 排錯：為什麼執行時改 `Preferences` 必然失效？

Chrome 啟動後會把 `~/.config/google-chrome/Default/Preferences` 整份讀入記憶體維護。如果你在 Chrome 還在執行（甚至只是關了視窗、背景擴充功能程序仍在常駐）時直接編輯磁碟上的 `Preferences`，**Chrome 下一次定時寫入磁碟或正常結束時，會直接拿記憶體裡的舊狀態覆蓋磁碟檔案**，你剛剛寫入的佈景主題和字型鍵值瞬間蒸發。

因此修改 Chrome 設定有一條鐵律：**先確認 Chrome 程序完全結束，再備份並原子寫入磁碟**。

### 4.2 拆解 Chromium Linux 核心鍵值與列舉

在 Linux 桌面下，讓 Chrome 徹底跟上 GNOME 暗色外殼與字型堆疊，只需要動 `Preferences` JSON 裡的 3 處精準路徑（絕不碰書籤、擴充功能、帳號或 Cookie）：

1. **`extensions.theme.system_theme`**（Chromium Linux 系統佈景主題整合列舉）：
   - `0` = **`Classic`**（Chromium 預設經典佈景主題，不跟隨 GTK 外殼）
   - `1` = **`GTK`**（跟隨目前 GNOME GTK 佈景主題）
   - `2` = **`QT`**（跟隨 Qt 佈景主題）
   **避雷提示**：在 `Fluent-round-Dark` 這類內建半透明 `headerbar` 的 GTK3 佈景主題下，如果開啟 GTK 整合（`system_theme = 1`），Chrome 會把半透明頂部列錯誤映射為灰底暗字，導致**未啟用分頁與分頁群組文字對比度崩壞看不清**。因此最佳實踐是保持 **`0`（Classic 經典佈景主題）+ `color_scheme2 = 2`（深色模式）**，只同步網頁三族字型，不開啟 GTK 外殼整合。
2. **`browser.theme.color_scheme2 = 2`**：
   顯式鎖定瀏覽器暗色配色方案（`2` = 暗色），分頁列、網址列與內建設定頁均保持高對比度原生深色，避免桌面工作階段變數切換時閃白。
3. **`webkit.webprefs.fonts`**：
   將網頁預設字族同步到本系列字型堆疊：
   - `standard` / `sansserif`：通用腳本（`Zyyy`）用 `Inter`，簡體中文（`Hans`）用 `HarmonyOS Sans SC`；
   - `fixed`（程式碼區塊／等寬）：`Zyyy` 與 `Hans` 均用 `Sarasa Term SC Nerd`。

### 4.3 `apply-chrome-theme.sh`：防覆寫門禁 + 原子寫入 + `--restore`

手改幾萬行壓縮在一起的 `Preferences` 既容易改錯 JSON 語法，又容易忘了備份。下面封裝一個零第三方相依（Bash + 系統內建 Python 3）的腳本 `~/.local/bin/apply-chrome-theme.sh`，核心做 4 層保護：

1. **程序防覆寫檢測**：使用精確程序名比對（`pgrep -x chrome` / `pgrep -x google-chrome`，刻意避開 `pgrep -f chrome` 防止誤比對到腳本自身檔名），只要偵測到 Chrome 仍在執行立即報錯中止；
2. **自動時間戳記備份**：每次修改前把原 `Preferences` 備份至 `~/.local/share/chrome-theme-backups/` 並更新 `latest` 符號連結；
3. **同目錄暫存檔 + `os.replace()` 原子替換**：透過 Python 標準函式庫 `json` 精準合併 3 個目標節點，先寫完同目錄暫存檔再原子替換，即使中途異常也絕不會把 `Preferences` 寫殘；
4. **內建 `--restore` 一鍵還原**：不滿意隨時關掉 Chrome 跑一遍 `--restore`，原樣還原修改前的設定。

<details>
<summary>展開檢視完整 apply-chrome-theme.sh</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

PROFILE="Default"
MODE="apply"
RESTORE_TARGET=""

usage() {
  cat <<'EOF'
Usage:
  apply-chrome-theme.sh [--profile <ProfileName>]
  apply-chrome-theme.sh --restore [backup_file] [--profile <ProfileName>]

Options:
  --profile <name>   Chrome profile directory under ~/.config/google-chrome (default: Default)
  --restore [file]   Restore Preferences from latest backup (or a specific backup file)
  -h, --help         Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --profile)
      [[ $# -ge 2 ]] || { echo "[ERROR] --profile requires an argument." >&2; exit 1; }
      PROFILE="$2"
      shift 2
      ;;
    --restore)
      MODE="restore"
      if [[ $# -ge 2 && "$2" != --* ]]; then
        RESTORE_TARGET="$2"
        shift 2
      else
        shift
      fi
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "[ERROR] Unknown argument: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

CHROME_DIR="$HOME/.config/google-chrome"
PREFS_FILE="$CHROME_DIR/$PROFILE/Preferences"
BACKUP_DIR="$HOME/.local/share/chrome-theme-backups/$PROFILE"
LATEST_LINK="$BACKUP_DIR/latest.bak"

ensure_chrome_stopped() {
  if pgrep -x chrome >/dev/null 2>&1 || pgrep -x google-chrome >/dev/null 2>&1; then
    echo "[ERROR] Detected running Google Chrome process." >&2
    echo "        Please close all Chrome windows (and background apps) first so your changes are not overwritten." >&2
    exit 1
  fi
}

ensure_chrome_stopped

if [[ "$MODE" == "restore" ]]; then
  SRC="${RESTORE_TARGET:-$LATEST_LINK}"
  if [[ ! -f "$SRC" ]]; then
    echo "[ERROR] Backup file not found: $SRC" >&2
    exit 1
  fi
  mkdir -p "$(dirname "$PREFS_FILE")"
  cp -a "$SRC" "$PREFS_FILE"
  echo "[OK] Restored $PREFS_FILE from $(readlink -f "$SRC")"
  exit 0
fi

if [[ ! -f "$PREFS_FILE" ]]; then
  echo "[ERROR] Preferences file not found: $PREFS_FILE" >&2
  echo "        Launch Chrome once with profile '$PROFILE', close it, then re-run this script." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/Preferences.$STAMP.bak"
cp -a "$PREFS_FILE" "$BACKUP_FILE"
ln -sfn "$BACKUP_FILE" "$LATEST_LINK"
echo "[OK] Backed up original Preferences -> $BACKUP_FILE"

python3 - "$PREFS_FILE" <<'PY'
import json
import os
import sys
import tempfile

prefs_path = sys.argv[1]

with open(prefs_path, "r", encoding="utf-8") as f:
    data = json.load(f)

# 1. Chromium Linux system theme enum: 0 = Classic, 1 = GTK, 2 = QT
# Keep Classic (0) under translucent GTK3 themes like Fluent-round-Dark to avoid gray/low-contrast inactive tabs
ext_theme = data.setdefault("extensions", {}).setdefault("theme", {})
ext_theme["system_theme"] = 0

# 2. Explicit dark color scheme: 2 = Dark
browser_theme = data.setdefault("browser", {}).setdefault("theme", {})
browser_theme["color_scheme2"] = 2

# 3. Align web fallback fonts with Inter / HarmonyOS Sans SC / Sarasa Term SC Nerd
fonts = data.setdefault("webkit", {}).setdefault("webprefs", {}).setdefault("fonts", {})
fonts.setdefault("standard", {}).update({
    "Zyyy": "Inter",
    "Hans": "HarmonyOS Sans SC",
})
fonts.setdefault("sansserif", {}).update({
    "Zyyy": "Inter",
    "Hans": "HarmonyOS Sans SC",
})
fonts.setdefault("fixed", {}).update({
    "Zyyy": "Sarasa Term SC Nerd",
    "Hans": "Sarasa Term SC Nerd",
})

# Atomic write in the same directory to prevent partial writes
prefs_dir = os.path.dirname(prefs_path)
fd, tmp_path = tempfile.mkstemp(prefix=".Preferences.", suffix=".tmp", dir=prefs_dir)
try:
    with os.fdopen(fd, "w", encoding="utf-8") as tmp_f:
        json.dump(data, tmp_f, ensure_ascii=False, separators=(",", ":"))
        tmp_f.flush()
        os.fsync(tmp_f.fileno())
    os.replace(tmp_path, prefs_path)
except Exception:
    if os.path.exists(tmp_path):
        os.unlink(tmp_path)
    raise
PY

echo "[OK] Updated Chrome Classic dark theme & web fonts in: $PREFS_FILE"
echo "     Re-open Chrome to verify. To roll back later, close Chrome and run:"
echo "     $0 --restore --profile $PROFILE"
```

</details>

賦予執行權限後按兩步使用：

```bash
chmod +x ~/.local/bin/apply-chrome-theme.sh

# 1. 先完全關閉 Chrome，再執行套用
~/.local/bin/apply-chrome-theme.sh

# 如需隨時回滾（同樣先關閉 Chrome）
~/.local/bin/apply-chrome-theme.sh --restore
```

重新啟動 Chrome 後，檢查三件事即驗收通過：
1. 分頁列、網址列與分頁群組呈現清晰的原生深色高對比度外觀（無半透明 GTK 映射導致的灰底暗字）；
2. 開啟 `chrome://settings/appearance`，確認佈景主題為經典（Classic）+ 深色模式、字型設定裡標準／無襯線／等寬已對齊；
3. 隨便打開一篇技術文件或終端機程式碼頁，確認中英文字型清晰銳利、等寬程式碼區塊對齊舒適。

![Chrome 啟用 GTK 暗色邊框與 Inter / HarmonyOS Sans SC / Sarasa 統一字型後的實機介面](/img/ubuntu-gnome/03-chrome-dark-gtk.webp)

---

## 五、本篇一鍵還原與下一篇預告

本篇所有改動全部落在使用者家目錄，且四大模組彼此解耦，任何一項不滿意都可以秒級獨立還原：

| 模組 | 快速還原方式 |
| :--- | :--- |
| 終端機 CLI 套件 | 刪除 `~/.zshrc` 中的 `eza`/`catp` alias，移走 `~/.config/{bat,btop,fastfetch}` 及 `~/.local/bin/{eza,bat,btop,fastfetch}` |
| Qt5 外觀 | 刪除 `~/.config/environment.d/qt5ct.conf` 並清理 `~/.profile` 中 `QT_QPA_PLATFORMTHEME=qt5ct`（或備份移走 `~/.config/qt5ct/`），重新登入即可 |
| VS Code / Cursor | 將改前備份的 `settings.json.bak` 覆寫回 `settings.json`，按需執行 `--uninstall-extension` |
| Chrome 暗色佈景主題 | 徹底關閉 Chrome 後執行 `~/.local/bin/apply-chrome-theme.sh --restore` |

到這裡，只要進入 GNOME 桌面，從頂部列、Dock、雙檔案管理員、字型、輸入法，到終端機 CLI、Qt5 工具、VS Code / Cursor 和 Chrome，已經實現了一整套低割裂的暗色工程體驗。

但還有最後十幾秒會讓人瞬間「出戲」——**按下電源鍵到輸完登入密碼進桌面的那一刻**：原生紫紅配色的 GRUB 選單、風格割裂的開機動畫、原味紫灰的 GDM 登入介面以及鎖定畫面背景。下一篇也是本系列的收官篇，我們用無損可還原方案打通 **GRUB → Plymouth → GDM → 鎖定畫面** 最後一哩路閉環，並附上全系列的全域還原速查矩陣。

---

## 系列導覽

| 序號 | 文章標題 | 核心內容 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 開發工作站建置實戰 · 目錄](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 全鏈路架構設計、雙機基線與全系列閱讀路線 |
| `#1` | [Ubuntu 22.04 GNOME 桌面環境設定指南](/zh-tw/2026/04/02/linux-tools/gnome-setup/) | 基礎起步：GNOME 擴充功能安裝、視窗習慣與 X11/Wayland 選型 |
| `#2` | [桌面視覺基座、晝夜桌布與雙檔案管理員毛玻璃排錯](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent-round-Dark、Colloid-Dark、Blur my Shell 與 Nautilus/Nemo 排錯 |
| `#3` | [字型排印、fontconfig 強綁定、fcitx5 與快捷鍵避雷](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa、strong 綁定、fcitx5 與 Win+D 修復 |
| **`#4`** | **👉 本篇：[告別跨框架割裂：終端機 CLI 套件、Qt5、VS Code/Cursor 與 Chrome 暗色一體化](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)** | **現代終端機 CLI、qt5ct 21 色槽 + QSS、編輯器無損設定、Chrome 安全腳本** |
| `#5` | [從按下電源鍵到鎖定畫面：GRUB、Plymouth、GDM 與鎖定畫面全鏈路閉環](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | 開機全鏈路暗色一致、update-alternatives 無損 GDM 與全系列還原矩陣 |
| `#6` | [Ubuntu vimplus 安裝設定指南](/zh-tw/2026/04/01/linux-tools/vimplus-setup/) | 終端機開發套件：vimplus + coc.nvim + clangd 與 Markdown 預覽 |
| `#7` | [不遷 Neovim：零侵入將經典 Vim 9 + vimplus 改造成現代暗色毛玻璃編輯器](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透底、圓角實底浮窗、膠囊狀態列與大檔案防卡死 |
| `#8` | [Ubuntu 常用開發軟體全鏈路美化與效率對齊：VS Code / Cursor / tmux / Git Delta / fzf / Typora 一站式實戰](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 精修、零外掛 tmux 膠囊狀態列、delta/fzf/fd/zoxide 效率鏈與 Typora/Guake/gedit 收尾 |
