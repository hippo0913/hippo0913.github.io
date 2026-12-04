---
title: Ubuntu GNOME 暗色霧面玻璃桌面框架與雙檔案管理員透明度統一排錯（22.04 / 24.04）
date: 2026-12-03 18:10:00
updated: 2026-12-03 22:05:00
tags:
  - Linux 環境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 2
description: 基於 Ubuntu 22.04 與 24.04 雙機實測：建置 Fluent-round-Dark + Colloid-Dark + 原生 XML 晝夜動態桌布 + Blur my Shell 霧面玻璃框架，深入排查並定量修復單欄 Nautilus 與雙欄 Nemo 透明度不一致問題。
cover: /img/ubuntu-gnome/01-blur-cover.webp
---

> hippo：之前寫過一篇入門向的 [Ubuntu 22.04 GNOME 桌面環境設定指南](/zh-tw/2026/04/02/linux-tools/gnome-setup/)，把 Extension Manager、User Themes 和常用 `gsettings` 跑通了。但這套預設藍灰桌面用久了總覺得少了點整體感——於是乾脆把主力機和輔助開發機一起拉來做了一套**暗色霧面玻璃（Dark Frosted Glass）+ 日落海島冷暖過渡**的全鏈路工程化改造。

本篇是整個工作站建置系列的第 **2** 篇（全鏈路進階第 1 篇），先把桌面的視覺地基打牢：做好一鍵備份還原機制，配齊 GTK / Shell / 圖示 / 游標與懸浮 Dock，用零常駐程序的 GNOME 原生 XML 實現晝夜動態桌布，調通跨版本的 `Blur my Shell`，最後硬派排查並定量解決最讓人強迫症發作的坑——**同螢幕打開單欄 Nautilus 和雙欄 Nemo 時，毛玻璃透明度明顯不一致**。

先交代本文涉及的兩台真實測試環境（後續設定差異均以這兩套基線為準）：

| 維度 | 主力機（環境 A） | 輔助開發機（環境 B） |
| :--- | :--- | :--- |
| 作業系統 | Ubuntu 22.04.5 LTS（Jammy Jellyfish） | Ubuntu 24.04.5 LTS |
| 桌面工作階段 | GNOME Shell 42.9（X11 / Mutter） | GNOME Shell 46.0（X11） |
| 毛玻璃擴充功能 | Blur my Shell v47 | Blur my Shell v78 |
| 檔案管理員 | Nautilus 42（GTK3）+ Nemo | Nautilus 46（GTK4 / libadwaita）+ Nemo |
| 主力終端機 | Terminator 2.1.1 | Terminator 2.1.3 |

整套桌面的審美主線很簡單：**白天是暖色平靜海面，夜晚是藍紫暮色海島**；頂部列、Dock、檔案管理員、終端機等工具視窗統一收進深炭灰霧面玻璃裡，而瀏覽器與內容區保持不透明實底，兼顧顏值與長時間寫程式的閱讀舒適度。

<!-- more -->

---

## 一、動手前先留後路：一鍵快照備份與 `restore.sh`

折騰 GNOME 桌面最怕改到一半把 GTK CSS 或 `dconf` 改亂卻找不回原樣。工程上我們的鐵律是：**改任何設定前先建立磁碟快照，並且快照目錄裡內建可執行的 `restore.sh`**。

下面這段腳本會把目前 `/org/gnome/` 全量 `dconf` 設定以及 `~/.config/gtk-3.0`、`~/.config/gtk-4.0`、`~/.config/terminator/config` 原樣封存到 `~/.local/share/desktop-theme-backup-<timestamp>/`（使用 `cp -a` 保留 24.04 下 `gtk-4.0` 常見的佈景主題符號連結），並自動產生零硬編碼路徑的 `restore.sh`：

```bash
#!/usr/bin/env bash
set -euo pipefail

BDIR="$HOME/.local/share/desktop-theme-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BDIR"

dconf dump /org/gnome/ > "$BDIR/gnome.dconf"
[ -e "$HOME/.config/gtk-3.0" ] && cp -a "$HOME/.config/gtk-3.0" "$BDIR/gtk-3.0"
[ -e "$HOME/.config/gtk-4.0" ] && cp -a "$HOME/.config/gtk-4.0" "$BDIR/gtk-4.0"
[ -f "$HOME/.config/terminator/config" ] && mkdir -p "$BDIR/terminator" && cp -a "$HOME/.config/terminator/config" "$BDIR/terminator/config"

cat > "$BDIR/restore.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
BDIR="$(cd "$(dirname "$0")" && pwd)"

dconf load /org/gnome/ < "$BDIR/gnome.dconf"
for dir in gtk-3.0 gtk-4.0; do
  if [ -e "$BDIR/$dir" ]; then
    rm -rf "$HOME/.config/$dir"
    cp -a "$BDIR/$dir" "$HOME/.config/$dir"
  fi
done
if [ -f "$BDIR/terminator/config" ]; then
  mkdir -p "$HOME/.config/terminator"
  cp -a "$BDIR/terminator/config" "$HOME/.config/terminator/config"
fi
echo "已從 $BDIR 還原 GNOME / GTK / Terminator 設定，建議執行 nautilus -q 或重新登入。"
EOF

chmod +x "$BDIR/restore.sh"
echo "快照完成：$BDIR"
```

把上面內容儲存為 `backup-desktop.sh` 跑一遍，手裡就有了隨時可回退的安全繩。

---

## 二、基礎外觀三件套與懸浮 Dock

前傳 [Ubuntu 22.04 GNOME 桌面環境設定指南](/zh-tw/2026/04/02/linux-tools/gnome-setup/) 已經講過如何透過 Extension Manager 啟用 **User Themes** 與 **Dash to Dock**，這裡直接上最終定型的暗色外觀三件套（全部裝在使用者目錄下，不污染 `/usr/share`）：

### 2.1 安裝外觀三件套

**1. GTK / GNOME Shell 佈景主題：`Fluent-round-Dark`**

來自 `vinceliuice/Fluent-gtk-theme`，圓角與微弱高光描邊非常適合作為暗色霧面基底：

```bash
git clone --depth=1 https://github.com/vinceliuice/Fluent-gtk-theme.git /tmp/Fluent-gtk-theme
cd /tmp/Fluent-gtk-theme
# 22.04 安裝圓角深色主題到 ~/.themes/
./install.sh -c dark --tweaks round
# 24.04 如需同步接入 GTK4 / libadwaita，可附加 -l 參數
```

**2. 圖示主題：`Colloid-Dark`（預設經典天藍資料夾）**

來自 `vinceliuice/Colloid-icon-theme`，刻意使用 `-t default` 保留預設天藍色資料夾，在深炭灰毛玻璃視窗裡辨識度極高，也和後續終端機、Qt5 的天藍強調色呼應：

```bash
git clone --depth=1 https://github.com/vinceliuice/Colloid-icon-theme.git /tmp/Colloid-icon-theme
cd /tmp/Colloid-icon-theme
./install.sh -t default
```

**3. 游標主題：`Bibata-Modern-Ice`（32px）**

從 `ful1e5/Bibata_Cursor` Release 下載 `Bibata-Modern-Ice.tar.xz` 解壓縮到 `~/.icons/`（或 `~/.local/share/icons/`）。白邊冰藍質感在暗色桌布和深色編輯器上非常醒目順手，設為 `cursor-size=32` 視覺份量剛剛好。

### 2.2 套用佈景主題與 Dash to Dock 精調

三件套就位後，直接透過 `gsettings` 一次性切換佈景主題、圖示、游標和懸浮 Dock 形態：

```bash
# 啟用深色偏好與三件套
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'
gsettings set org.gnome.desktop.interface gtk-theme 'Fluent-round-Dark'
gsettings set org.gnome.desktop.interface icon-theme 'Colloid-Dark'
gsettings set org.gnome.desktop.interface cursor-theme 'Bibata-Modern-Ice'
gsettings set org.gnome.desktop.interface cursor-size 32

# 啟用 User Themes 並套用 Shell 主題
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name 'Fluent-round-Dark'

# Dash to Dock 懸浮冷灰半透膠囊參數
DOCK="org.gnome.shell.extensions.dash-to-dock"
gsettings set $DOCK dock-position 'BOTTOM'
gsettings set $DOCK extend-height false
gsettings set $DOCK dash-max-icon-size 36
gsettings set $DOCK running-indicator-style 'DOTS'
gsettings set $DOCK transparency-mode 'FIXED'
gsettings set $DOCK custom-background-color true
gsettings set $DOCK background-color '#141720'
gsettings set $DOCK background-opacity 0.25
```

這裡有三個小細節值得說明：
- `transparency-mode='FIXED'`：預設動態透明度會在視窗最大化時把 Dock 突然拉成實底，視覺上很跳戲；鎖死為固定半透明再疊加後文的 `Blur my Shell`，觀感穩得多。
- `background-color='#141720'` + `background-opacity=0.25`：比純黑多了一絲極克制的冷藍灰底色，貼合夜晚海島色調，又不會把底層桌布壓死。
- `extend-height=false` + `dash-max-icon-size=36` + `running-indicator-style='DOTS'`：底部置中懸浮膠囊 + 極簡圓點指示器，給螢幕縱向留出更多程式碼空間。

![Fluent-round-Dark 搭配 Colloid-Dark 經典天藍資料夾實機效果](/img/ubuntu-gnome/01-colloid-dark-folders.webp)

---

## 三、零背景程序、零 CPU 的 GNOME 原生 XML 晝夜動態桌布

很多人做晝夜動態桌布會裝第三方常駐服務或寫 `cron` 定時換圖，其實 GNOME 的 `gnome-desktop` 底層原生就支援**時間軸 XML 桌布**：由桌面合成器直接按系統時鐘排程靜態圖與漸層過渡，**平時零常駐背景程序、零額外 CPU 佔用**。

我們在 `~/Pictures/Wallpapers/Sunset/` 下放兩張同場景冷暖桌布：
- `sunset-calm-sea.jpg`：白天使用的暖色平靜海面；
- `twilight-island-sea.jpg`：夜晚使用的藍紫暮色海島。

然後在同目錄建立 `~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml`：

```xml
<background>
  <starttime>
    <year>2026</year>
    <month>01</month>
    <day>01</day>
    <hour>06</hour>
    <minute>00</minute>
    <second>00</second>
  </starttime>

  <!-- 06:00 - 17:30：白天暖色平靜海面 (11.5h = 41400s) -->
  <static>
    <duration>41400.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</file>
  </static>

  <!-- 17:30 - 18:30：黃昏日落平滑過渡 (1h = 3600s) -->
  <transition type="overlay">
    <duration>3600.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</to>
  </transition>

  <!-- 18:30 - 05:30：夜晚藍紫暮色海島 (11h = 39600s) -->
  <static>
    <duration>39600.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</file>
  </static>

  <!-- 05:30 - 06:00：清晨破曉過渡回白天 (0.5h = 1800s) -->
  <transition type="overlay">
    <duration>1800.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</to>
  </transition>
</background>
```

{% note warning %}
**避雷提醒**：GNOME 的 XML 桌布解析器**不支援 `~` 或 `$HOME` 展開**，`<file>` / `<from>` / `<to>` 中必須填絕對路徑！複製上面範本後務必把 `/home/<user>/` 替換為你本機的 `$HOME`（例如執行 `sed -i "s|/home/<user>|$HOME|g" ~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml`）。
{% endnote %}

### 時間軸與 `<transition type="overlay">` 機制說明

這四段時長加起來正好構成嚴格的 24 小時閉環：`41400.0 + 3600.0 + 39600.0 + 1800.0 = 86400.0` 秒。
- `<starttime>` 定在過去某一天的 `06:00:00`，GNOME 會用目前時間減去起點再對 86400 取餘數，自動落入對應的時段。
- `<transition type="overlay">` 表示在過渡視窗期內，由合成器按已過時間比例線性混合 `<from>` 與 `<to>` 兩張紋理——每天傍晚 17:30 到 18:30 寫著寫著程式，你會發覺窗外的海面不知不覺從暖金漸變成了深邃的暮色藍紫。

套用到桌面時，務必同時設定 `picture-uri` 和 `picture-uri-dark`（在 `prefer-dark` 暗色模式下，GNOME 只讀取 `picture-uri-dark`）：

```bash
XML_URI="file://$HOME/Pictures/Wallpapers/Sunset/sunset-dynamic.xml"
gsettings set org.gnome.desktop.background picture-uri "$XML_URI"
gsettings set org.gnome.desktop.background picture-uri-dark "$XML_URI"
gsettings set org.gnome.desktop.background picture-options 'zoom'
```

![GNOME 原生 XML 晝夜動態桌布效果對比：白天暖色平靜海面與夜晚藍紫暮色海島](/img/ubuntu-gnome/01-sunset-day-night.webp)

---

## 四、`Blur my Shell` 跨版本精準調校（22.04 v47 vs 24.04 v78）

毛玻璃的靈魂全在 **Blur my Shell**。先把頂部列（`panel`）、Dock（`dash-to-dock`）、概覽（`overview`）、應用程式資料夾（`appfolder`）、鎖定畫面（`lockscreen`）以及應用程式視窗（`applications`）的模糊全部打開。

### 為什麼必須走白名單（`enable-all=false`）而排除瀏覽器？

開應用程式視窗模糊時，千萬別順手把「模糊全部視窗（`enable-all`）」打開。實測只要對所有視窗生效，Chrome / Firefox、圖片檢視工具、影片播放器全會被一起降透——白底文件透出暖色海面，暗場影片透出桌面圖示，既傷眼又干擾色彩判斷。

合理的工程邊界是：**只對檔案管理員、終端機和系統工具類視窗開霧面玻璃**，瀏覽器和 IDE 保持實底清晰顯示。這是我雙機長期驗證後的精準白名單：

```bash
WHITELIST="['org.gnome.Nautilus', 'Org.gnome.Nautilus', 'Nemo', 'nemo', 'X-terminal-emulator', 'gnome-terminal-server', 'Gnome-terminal', 'Terminator', 'terminator', 'org.gnome.Settings', 'org.gnome.TextEditor', 'org.gnome.Tweaks', 'org.gnome.Calculator', 'org.gnome.Software', 'ExtensionManager', 'com.mattjakeman.ExtensionManager']"

BMS="/org/gnome/shell/extensions/blur-my-shell"
dconf write $BMS/panel/blur true
dconf write $BMS/dash-to-dock/blur true
dconf write $BMS/overview/blur true
dconf write $BMS/appfolder/blur true
dconf write $BMS/lockscreen/blur true

dconf write $BMS/applications/blur true
dconf write $BMS/applications/enable-all false
dconf write $BMS/applications/whitelist "$WHITELIST"
```

### 22.04（v47）與 24.04（v78）參數對照與差異原因

兩個 Ubuntu LTS 版本對應的 `Blur my Shell` 跨了整整三十多個版本號，底層渲染管線與參數體感差異明顯，不能直接抄同一套數值：

| 參數 / 機制 | Ubuntu 22.04（Blur my Shell v47） | Ubuntu 24.04（Blur my Shell v78） | 調校原因 |
| :--- | :--- | :--- | :--- |
| `applications/opacity` | `190`（約 74.5%） | `205`（約 80.4%） | v78 壓暗了模糊底圖亮度，視窗自身需提高不透明度維持文字對比度 |
| `brightness` | `1.0` | `pipeline_default` 設為 `0.6` | v47 靠視窗深色底色自帶壓暗；v78 引入可重用渲染管線，壓暗底圖後更有霧面縱深感 |
| `sigma`（模糊半徑） | `30` | `30` | 30px 剛好抹平桌布高頻細節，只留柔和光影色塊 |
| `hacks-level` | **`3`**（關閉局部裁剪重繪） | 預設 | GNOME 42 + X11 + NVIDIA 開啟應用程式模糊時徹底根除直條偽影與殘影（`gnome-shell#2857`）；輕薄筆電按需用 `2` |
| `dynamic-opacity` | — | `false`（關閉） | 關閉後視窗聚焦／失焦切換時不再閃爍跳變透明度 |

快速寫入對應版本的 `applications` 核心參數：

```bash
# --- Ubuntu 22.04 (Blur my Shell v47) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 190
dconf write /org/gnome/shell/extensions/blur-my-shell/brightness 1.0
dconf write /org/gnome/shell/extensions/blur-my-shell/sigma 30
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 3

# --- Ubuntu 24.04 (Blur my Shell v78) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 205
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/dynamic-opacity false
# v78 的 sigma=30 與 brightness=0.6 位於 Extension Manager -> Blur my Shell -> Pipelines -> pipeline_default
```

{% note info %}
**為什麼 22.04（GNOME 42 X11 + NVIDIA）推薦直接設為 `hacks-level = 3`？** 在 `Blur my Shell` v47 中，`hacks-level=1/2` 只是用 `PaintSignals` 每隔 3 幀補刷一次，並未關閉 Mutter/Clutter 的局部裁剪重繪（上游 `gnome-shell#2857`），且新開模糊視窗時還會清掉舊視窗的補刷訊號，因此在輸入法候選框橫向移動、終端機游標閃爍等局部更新場景下，視窗背後仍可能定格出垂直模糊直條；`hacks-level=3` 會直接設定 `Clutter.DrawDebugFlag.DISABLE_CLIPPED_REDRAWS`，從合成器底層徹底關閉局部裁剪重繪，在**保留全部動態毛玻璃效果**的前提下根除偽影。

**按硬體選型**：獨顯桌機直接用 `hacks-level=3`，額外開銷很低且最乾淨；輕薄筆電或續航敏感使用者若想保留 clipped redraws 省電，可維持 `hacks-level=2`，同時把高頻局部重繪的終端機移出 `applications` 模糊白名單（改用終端機內建半透明或深色底圖），頂部列按需開啟靜態模糊（`panel/static-blur=true`）。
{% endnote %}

### 22.04 v47 實測小修補：`blur-actor` 命名一致性

在 Ubuntu 22.04 + `Blur my Shell` v47 上實測應用程式視窗模糊時，還順手摸到一個藏在擴充功能原始碼裡的細節：定位到 `~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js`，檢視 `set_window_opacity()` 的實作邏輯，它透過判斷 `child.name !== "blur-actor"` 來跳過模糊背景層，確保只給視窗主體降透明度而不把底層的模糊效果層一起降淡。

如果在你目前安裝的 v47 副本中，建立模糊層的 `new Clutter.Actor({ ... })` 沒有明確宣告 `name: "blur-actor"`（或名稱與判斷條件不一致），視窗降透時會把模糊層本身也一併削弱，導致毛玻璃發虛。核對並補齊一致的命名即可：

```javascript
// ~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js
// 確保建立模糊容器時與 set_window_opacity() 中的過濾名稱嚴格一致
let blur_actor = new Clutter.Actor({
    name: "blur-actor",
    // ...保留原有屬性
});

// set_window_opacity() 內透過 child.name !== "blur-actor" 保護模糊層不被錯誤降透
```

改完後在 X11 工作階段下按 `Alt + F2` 輸入 `r` 按 Enter 熱重啟 GNOME Shell 即可生效（注意後續在 Extension Manager 升級擴充功能後需複查該處）。

---

## 五、硬派排錯：單欄 Nautilus 與雙欄 Nemo 毛玻璃透明度不一致

視覺框架搭好後，立刻遇到了整個美化流程裡最有意思、也最反直覺的一個坑。

### 5.1 現象

我日常同時用兩個檔案管理員：系統內建的單欄 **Nautilus** 用來快速瀏覽目錄，雙欄 **Nemo**（按 `F3` 一鍵雙窗格）用來跨目錄整理檔案。結果設完 `Blur my Shell` 後把兩個視窗並排擺在日落海面桌布上，割裂感瞬間拉滿：

- **Nemo** 呈現出沉穩通透的深炭灰霧面玻璃，文字清晰；
- **Nautilus** 在 22.04 上一開始甚至**完全沒有毛玻璃**；好不容易讓它吃上模糊以後，無論 22.04 還是 24.04，Nautilus 視窗都比旁邊的 Nemo **明顯更透、偏白發灰**，桌布上的暖色反光幾乎直穿整個檔案清單。

### 5.2 診斷工具實操：用資料說話

先別盲猜 CSS，拿三個 X11 底層工具直接看真相：

```bash
# 1. 分別點擊 Nautilus 與 Nemo 視窗，讀取 X11 WM_CLASS（注意第二段 res_class）
xprop WM_CLASS

# 2. 分別點擊兩個視窗，檢視 X11 色彩深度（24-bit 實底 vs 32-bit ARGB 透明通道）
xwininfo | grep -E "Window id:|Depth:"
```

兩台機器的實測輸出直接露出了端倪：

```text
# Ubuntu 22.04 (GTK3 Nautilus 42 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "Org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24

# Ubuntu 24.04 (GTK4 Nautilus 46 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24
```

為了把「肉眼感覺偏白發灰」定量化，我還透過 `libX11` 的 `XGetImage` 在同一張日落桌布的同一塊螢幕座標上做了兩組取樣：一方面讀取 Root 視窗合成後的最終螢幕像素 `RGB`（量化肉眼看到的亮度與色偏），另一方面直接讀取目標視窗自身 Pixmap 的 `ARGB` 像素（擷取高 8 位元 Alpha 通道，判斷視窗本體是不是在進毛玻璃之前就已經半透明了）——兩個疊加在一起的根因瞬間水落石出。

### 5.3 雙重根因剖析

1. **根因 A（白名單區分大小寫）**：
   `Blur my Shell` 在比對應用程式白名單時，取的是 X11 `WM_CLASS` 的第二段 `res_class`，並且**嚴格區分大小寫**。Ubuntu 22.04 的 GTK3 版 Nautilus 42 的 `res_class` 是大寫 `O` 開頭的 **`Org.gnome.Nautilus`**，直到 24.04 的 GTK4 版 Nautilus 46 才統一為小寫的 **`org.gnome.Nautilus`**。只寫小寫時，22.04 的 Nautilus 根本沒命中白名單。
2. **根因 B（Depth 24 vs Depth 32 導致「雙重半透疊加」）**：
   Nemo 使用 `Depth: 24` 視覺深度，自身沒有 Alpha 透明通道，繪製出來的就是 100% 不透明實底，交由 `Blur my Shell` 統一執行**單層**半透明與模糊；
   而 Nautilus 是 `Depth: 32` 的 ARGB 視窗（原生支援視窗級半透明），偏偏 `Fluent-round-Dark` 佈景主題在 GTK3 和 GTK4 樣式表裡都給 `.nautilus-window` 疊了 `rgba(..., 0.5)` 半透明背景。於是 Nautilus 實際經歷了**主題半透 × 擴充功能降透**的雙重衰減，最終有效不透明度腰斬，桌布亮部大片透穿，畫面自然偏白發灰。

用一張渲染鏈路對比圖可以一眼看清差異與修復思路：

{% mermaid %}
flowchart LR
    subgraph NEMO["Nemo 正常鏈路 (Depth: 24)"]
        N1["Depth 24 不透明實底"] --> N2["Blur my Shell 單層降透 + 模糊"] --> N3["沉穩深色霧面效果"]
    end

    subgraph BEFORE["修復前 Nautilus (Depth: 32 ARGB)"]
        B1["Depth 32 ARGB + Fluent 佈景主題 rgba(..., 0.5)"] --> B2["Blur my Shell 二次降透 + 模糊"] --> B3["雙重半透疊加: 偏白發灰桌布直穿"]
    end

    subgraph AFTER["修復後 Nautilus (CSS 實底覆寫)"]
        A1["Depth 32 ARGB + GTK CSS 實底 Alpha 255"] --> A2["Blur my Shell 單層降透 + 模糊"] --> A3["與 Nemo 透明度視覺完全統一"]
    end
{% endmermaid %}

### 5.4 完整修復方案

治本的思路非常乾淨：**白名單同時相容大小寫，同時在使用者級 GTK CSS 中把 Nautilus 自身的半透明底色改回不透明深色實底**，讓它的所有透明感只由 `Blur my Shell` 這一層統一掌管。

#### 第 1 步：白名單同時列入大小寫

確保第四章寫入的 `whitelist` 同時包含 `'Org.gnome.Nautilus'` 和 `'org.gnome.Nautilus'`（前面給出的白名單指令已經同時列入，直接複用即可）。

#### 第 2 步（Ubuntu 22.04 / GTK3）：寫入 `~/.config/gtk-3.0/gtk.css`

將下面這段實測驗證過的覆寫規則寫入 `~/.config/gtk-3.0/gtk.css`（注意保留 `:not(:hover):not(:active):not(:selected)` 偽類別，避免覆蓋滑鼠懸停和檔案選取高亮）：

```css
.nautilus-window.background.csd,
.nautilus-window.background.csd.unified {
  background-color: #303030;
}

.nautilus-window.background.csd headerbar.titlebar,
.nautilus-window.background.csd.unified headerbar.titlebar {
  background-color: #202020;
}

.nautilus-window.background.csd headerbar.titlebar:backdrop,
.nautilus-window.background.csd.unified headerbar.titlebar:backdrop {
  background-color: #2c2c2c;
}

.nautilus-window.background.csd placessidebar.sidebar,
.nautilus-window.background.csd.unified placessidebar.sidebar {
  background-color: #303030;
}

.nautilus-window.background.csd notebook > stack,
.nautilus-window.background.csd .nautilus-list-view,
.nautilus-window.background.csd .nautilus-canvas-view,
.nautilus-window.background.csd .nautilus-list-view treeview.view:not(:hover):not(:active):not(:selected),
.nautilus-window.background.csd notebook scrolledwindow > .view:not(:selected):not(:hover):not(:checked) {
  background-color: #2b2b2b;
}
```

#### 第 3 步（Ubuntu 24.04 / GTK4）：無損包裝 `~/.config/gtk-4.0/gtk.css`

Ubuntu 24.04 的 Nautilus 46 基於 GTK4 / libadwaita，裝完 `Fluent-round-Dark` 後 `~/.config/gtk-4.0/gtk.css` 通常是指向 `~/.themes/Fluent-round-Dark/gtk-4.0/gtk.css` 的符號連結。**千萬不要直接往符號連結裡追加內容**，否則會直接改動佈景主題原始檔案，以後更新或切換佈景主題極易踩坑。

正確做法是先備份符號連結，再改用一般檔案透過 `@import` 包裝原佈景主題 CSS，在末尾覆寫 `.nautilus-window` 各區域為不透明實底：

```bash
# 先備份原符號連結（若是符號連結則移走原連結，不動主題目錄裡的本體）
if [ -L "$HOME/.config/gtk-4.0/gtk.css" ]; then
  cp -P "$HOME/.config/gtk-4.0/gtk.css" "$HOME/.config/gtk-4.0/gtk.css.symlink.bak"
  rm "$HOME/.config/gtk-4.0/gtk.css"
fi
```

然後寫入 `~/.config/gtk-4.0/gtk.css`（同樣注意 CSS `@import url()` 不支援 `~`，請將 `/home/<user>` 替換為實際家目錄路徑）：

```css
@import url("file:///home/<user>/.themes/Fluent-round-Dark/gtk-4.0/gtk.css");

/* 覆寫 Nautilus 46 半透底色為不透明實底，消除與 Blur my Shell 的雙重透明疊加 */
window.nautilus-window,
window.nautilus-window.background {
  background-color: #303030;
}

window.nautilus-window headerbar {
  background-color: #202020;
}

window.nautilus-window headerbar:backdrop {
  background-color: #2c2c2c;
}

window.nautilus-window .navigation-sidebar,
window.nautilus-window .sidebar-pane {
  background-color: #303030;
}

window.nautilus-window .nautilus-list-view,
window.nautilus-window .nautilus-grid-view,
window.nautilus-window .view:not(:selected):not(:hover):not(:active) {
  background-color: #2b2b2b;
}
```

#### 第 4 步：徹底結束並重新啟動 Nautilus

Nautilus 預設常駐背景，單點右上角關閉按鈕並不會重新載入 GTK CSS，必須用 `-q` 結束背景實例後再重新打開：

```bash
nautilus -q
```

### 5.5 定量驗收：X11 `XGetImage` 取樣對比

重新啟動 `nautilus -q` 後，把 Nautilus 和 Nemo 重新擺到同一款日落桌布的同一區域，再次使用 X11 `XGetImage` 採集背景 RGB 與視窗 ARGB Alpha 值：

| 測試機器 | 觀測項 | 修復前 | 修復後 | 對照基準（Nemo） |
| :--- | :--- | :--- | :--- | :--- |
| Ubuntu 22.04 | 同座標日落桌布下視窗清單背景 RGB | `RGB(241, 185, 158)`（異常偏白泛暖） | **`RGB(90, 77, 71)`** | `RGB(91, 78, 70)`（三通道差值 ≤ 1） |
| Ubuntu 24.04 | Nautilus 視窗本體 ARGB Alpha 通道 | `130` / `192`（主題自帶半透） | **`255`**（純實底，交由毛玻璃單層渲染） | Depth 24 實底 + 單層毛玻璃 |

從 `RGB(241, 185, 158)` 收斂到 `RGB(90, 77, 71)`，與 Nemo 的 `RGB(91, 78, 70)` 幾乎重合——肉眼並排看過去，兩個檔案管理員終於像是同一套設計系統長出來的親兄弟。

![修復後同一日落海島桌布下 Nemo（左）與 Nautilus（右）同螢幕毛玻璃透明度統一實拍](/img/ubuntu-gnome/01-nautilus-vs-nemo-before-after.webp)

---

## 六、本篇一鍵還原與下一篇預告

如果某一步調校後想完整退回改動前的狀態，直接執行第一章產生的備份還原腳本即可：

```bash
# 將 <timestamp> 替換為實際產生的備份時間戳記目錄
~/.local/share/desktop-theme-backup-<timestamp>/restore.sh
nautilus -q
```

到這裡，Ubuntu 22.04 / 24.04 雙機的暗色霧面玻璃骨架、日落晝夜動態桌布與雙檔案管理員一致性已經全部落穩。不過當你打開終端機和瀏覽器準備開始寫程式時，下一個高頻痛點馬上就會冒頭：**中文字型發虛、中英等寬對齊錯位、系統設定搶優先權導致 `fonts.conf` 不生效，甚至在 Chrome 網址列按 `Ctrl+C` 複製失敗**。

下一篇我們直接攻克整套字型渲染、`fontconfig` 強綁定、`fcitx5` 暗色佈景主題與快捷鍵衝突排錯：[Ubuntu GNOME 字型、fontconfig 強綁定、fcitx5 輸入法與快捷鍵排錯實戰](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)。

---

## 系列導覽

| 序號 | 篇目 | 說明 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 開發工作站建置實戰 · 目錄](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 專欄總目錄、雙機基線與全鏈路架構圖 |
| `#1` | [Ubuntu 22.04 GNOME 桌面環境設定指南](/zh-tw/2026/04/02/linux-tools/gnome-setup/) | 基礎起步：GNOME 擴充功能安裝、視窗習慣與 X11/Wayland 選型 |
| `#2` | **Ubuntu GNOME 暗色霧面玻璃桌面框架與雙檔案管理員透明度統一排錯（22.04 / 24.04）** | **目前篇**：佈景主題三件套、原生 XML 晝夜桌布、Blur my Shell 與 Nautilus/Nemo 排錯 |
| `#3` | [Ubuntu 字型渲染、fontconfig 強綁定、fcitx5 美化與快捷鍵排錯實錄](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd、強綁定與輸入法排錯 |
| `#4` | [告別跨框架割裂：終端機 CLI 套件、Qt5、VS Code/Cursor 與 Chrome 暗色一體化](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch、qt5ct、編輯器與 Chrome 一體化腳本 |
| `#5` | [從電源鍵到鎖定畫面全鏈路閉環：GRUB、Plymouth、GDM 無損美化與一鍵還原](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | 開機選單、登入介面無損掛載、鎖定畫面一致與全域還原矩陣 |
| `#6` | [Ubuntu vimplus 安裝設定指南](/zh-tw/2026/04/01/linux-tools/vimplus-setup/) | 終端機開發套件：vimplus + coc.nvim + clangd 與 Markdown 預覽 |
| `#7` | [不遷 Neovim：零侵入將經典 Vim 9 + vimplus 改造成現代暗色毛玻璃編輯器](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透底、圓角實底浮窗、膠囊狀態列與大檔案防卡死 |
| `#8` | [Ubuntu 常用開發軟體全鏈路美化與效率對齊：VS Code / Cursor / tmux / Git Delta / fzf / Typora 一站式實戰](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 精修、零外掛 tmux 膠囊狀態列、delta/fzf/fd/zoxide 效率鏈與 Typora/Guake/gedit 收尾 |
