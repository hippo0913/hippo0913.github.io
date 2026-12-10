---
title: Ubuntu Fcitx5 中文輸入法排錯速查
date: 2026-12-10 20:15:00
updated: 2026-12-10 20:15:00
tags:
  - Linux 環境
  - 工作流與入門
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 10
description: Ubuntu 22.04 實測並涵蓋 24.04/Wayland 差異的 Fcitx5 排錯速查：含環境變數、前端缺失、Chrome/VS Code/Qt5 失靈與 Rime 故障。
cover: /img/ubuntu-gnome/08-fcitx5-troubleshooting-cover.webp
---

在 Ubuntu GNOME 桌面裝完 `fcitx5` 後，最常見的煩惱往往不是「完全不能用」，而是**挑軟體**。終端機和文字編輯器能正常打中文，切換到 Chrome、VS Code、Qt5 或 Snap/AppImage 應用程式時，按 `Ctrl+Space` 卻毫無反應，或者候選字視窗跑到了螢幕左下角。

這篇不展開字型選型與暗色佈景主題美化（見 [Ubuntu 字型渲染與 fcitx5 美化](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)）。下文按**現象 → 根因 → 最小修復指令 → 驗證方式**整理成一份隨時可查的排錯速查表。文內套件名、路徑與診斷輸出均在 **Ubuntu 22.04.5 LTS（`fcitx5 5.0.14` + `fcitx5-rime 5.0.11` + GNOME X11）** 實機核對，並標註了 **Ubuntu 24.04 / Wayland** 的差異點。配套範本已整理在 [`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)（`--only fonts-ime`）。

| 高頻現象 | 常見根因 | 跳轉章節 |
| :--- | :--- | :-: |
| 剛裝完能看到系統匣圖示，所有軟體都切不出中文 | `im-config` 仍指向 `ibus`，或工作階段環境變數未生效 | [二、環境變數與 IBus 搶佔](#二、裝完切不出中文：im-config-與-IBus-搶佔) |
| 終端機能打中文，但 GTK / Qt5 應用程式裡完全無反應 | 缺 `fcitx5-frontend-gtk3/gtk4/qt5` 前端外掛，或第三方程式自帶 Qt 函式庫 | [三、GTK 與 Qt 前端缺失](#三、部分軟體打不出中文：GTK-Qt-前端模組與自帶函式庫) |
| Chrome / VS Code / Electron 在 Wayland 下無法輸入或候選字視窗漂移 | Electron / Chromium 沒啟用 Wayland IME 協定，或受 Snap 沙盒限制 | [四、Chrome 與 VS Code 適配](#四、Chrome、VS-Code-與-Electron-應用的-X11-Wayland-排錯) |
| Chrome 網址列 `Ctrl+C` 失靈，或切視窗中英文亂串 | 預設開啟行內 `Preedit` 與網址列選取區衝突，或 `ShareInputState` 未關閉 | [五、Preedit 與快捷鍵衝突](#五、Preedit-吞鍵、切窗串態與快捷鍵衝突) |
| `fcitx5-rime` 改完方案沒變化，或重啟後切回預設拼音 | 未觸發 Rime 重新部署，或 YAML 縮排出錯回退 | [六、Rime 與熱重載](#六、fcitx5-rime-部署失效與背景常駐程式重啟) |

<!-- more -->

---

## 一、先跑 30 秒健檢：別盲改設定

排查輸入法問題最忌諱一上來就亂改 `/etc/profile` 和 `~/.bashrc`。Fcitx5 自帶診斷工具 `fcitx5-diagnose`，搭配 `im-config` 和環境變數檢查，半分鐘就能定位是程序、環境變數還是前端模組出了問題：

```bash
# 1. 檢查目前工作階段類型與三大 IM 環境變數
echo "SESSION=$XDG_SESSION_TYPE"
env | grep -E '^(GTK_IM_MODULE|QT_IM_MODULE|XMODIFIERS|SDL_IM_MODULE)=' | sort

# 2. 檢查系統啟用的輸入法框架（第 1 行為系統預設，第 2 行為目前使用者生效框架）
im-config -m | head -n 2

# 3. 檢查本機已安裝的 fcitx5 前端套件
dpkg -l 'fcitx5-frontend-*' 2>/dev/null | awk '/^ii/{print $2, $3}'

# 4. 查看 fcitx5-diagnose 完整診斷（重點關注 Fcitx 狀態與 GTK3/Qt5 前端章節）
LC_ALL=C fcitx5-diagnose | grep -E '^#|not running|Cannot find'
```

在正常的 Ubuntu 22.04 X11 桌面下，前三條指令的輸出應該接近這樣：

```text
SESSION=x11
GTK_IM_MODULE=fcitx
QT_IM_MODULE=fcitx
XMODIFIERS=@im=fcitx
---
default
fcitx5
---
fcitx5-frontend-gtk2:amd64 5.0.12-1
fcitx5-frontend-gtk3:amd64 5.0.12-1
fcitx5-frontend-gtk4:amd64 5.0.12-1
fcitx5-frontend-qt5 5.0.10-1build1
```

如果這裡已經缺行、值為 `ibus`，或者 `fcitx5-diagnose` 直接報 `Fcitx5 is not running`，按下面對應章節對號入座就行。注意 Ubuntu 22.04 上 `fcitx5-diagnose` 固定會提示找不到 Qt4 模組和 GTK4 `immodules.cache`（22.04 不附帶 Qt4，GTK4 本身也不用快取檔案），這兩條屬於已知雜訊，可以忽略。

---

## 二、裝完切不出中文：`im-config` 與 IBus 搶佔

### 1. 現象與根因

Ubuntu GNOME 預設附帶 `ibus`。很多時候用 `apt` 裝完 `fcitx5`，手動啟動能在系統匣看到圖示，但重新登入後 `GTK_IM_MODULE` 和 `QT_IM_MODULE` 還是空的，或者仍然指向 `ibus`，結果按切換鍵毫無反應。

### 2. 最小修復

先把使用者級框架切到 `fcitx5`，再確認變數在圖形工作階段啟動前載入。**不要把 `IM_MODULE` 寫進 `~/.bashrc`**——`.bashrc` 只對互動式終端機生效，從桌面捷徑啟動的 Chrome 和 VS Code 根本讀不到。

```bash
# 1. 將目前使用者的輸入法框架設為 fcitx5
im-config -n fcitx5

# 2. 確認結果寫入 ~/.xinputrc
cat ~/.xinputrc
```

如果登入工作階段（尤其是部分自訂桌面或 Wayland 工作階段）下 `env` 依然讀不到變數，可以在 `~/.config/environment.d/fcitx5.conf` 裡補一份 systemd 使用者環境變數（登出重新登入生效）：

```ini
# X11 工作階段建議保留全部三項；純 Wayland 工作階段見第四節說明
GTK_IM_MODULE=fcitx
QT_IM_MODULE=fcitx
XMODIFIERS=@im=fcitx
SDL_IM_MODULE=fcitx
```

{% note info %}
**注意環境變數值寫 `fcitx`，不要寫成 `fcitx5`**：Fcitx5 的 GTK/Qt 前端模組刻意沿用了 `fcitx` 模組名（可在 `/usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules.cache` 裡看到 `im-fcitx5.so` 同時註冊了 `fcitx` 和 `fcitx5`）。填 `fcitx` 相容性最穩。
{% endnote %}

### 3. 要不要 `apt purge ibus`？

**不要直接移除 `ibus` 及其相依套件**。在 Ubuntu GNOME 上，`ubuntu-desktop` 和 `gnome-shell` 強相依部分 `ibus` 函式庫，直接 `purge ibus` 可能會連帶把桌面元件移除掉。只要透過 `im-config -n fcitx5` 切換框架，再確認 `pgrep -a ibus-daemon` 沒有搶佔輸入即可。

---

## 三、部分軟體打不出中文：GTK / Qt 前端模組與自帶函式庫

### 1. 缺發行版前端套件

終端機（如 GNOME Terminal / Terminator）走 GTK3，但舊程式可能走 GTK2，新 GNOME 應用程式走 GTK4，各種工具軟體走 Qt5 或 Qt6。缺哪一個前端套件，那一類程式就打不出中文。

```bash
# Ubuntu 22.04 一次補齊常用前端
sudo apt update
sudo apt install -y \
  fcitx5-frontend-gtk2 \
  fcitx5-frontend-gtk3 \
  fcitx5-frontend-gtk4 \
  fcitx5-frontend-qt5

# Ubuntu 24.04 額外補齊 Qt6 前端（22.04 官方套件庫無此套件）
sudo apt install -y fcitx5-frontend-qt6
```

裝完核對一下核心 `.so` 檔案是否就位：

```bash
ls -l \
  /usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules/im-fcitx5.so \
  /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so
```

### 2. 第三方 Qt 軟體自帶私藏 Qt 函式庫（AppImage / 商業工具常見）

這是 Linux 開發者最常踩的暗坑。系統裡明明裝了 `fcitx5-frontend-qt5`，但部分獨立打包的 Qt 應用程式（閉源用戶端、舊版本視覺化工具或自訂 Qt5 軟體）依然打不出中文。

原因很直接——它們在安裝目錄裡自帶了一套 `libQt5Core.so` 和 `plugins/platforminputcontexts/`，壓根沒去讀系統路徑 `/usr/lib/x86_64-linux-gnu/qt5/plugins/`。

排查和修復只需兩步：

```bash
# 1. 尋找目標應用程式自帶的 platforminputcontexts 目錄（替換為實際安裝路徑）
find /opt/<app-dir> -type d -name platforminputcontexts 2>/dev/null

# 2. 確認二進位版本一致後，把系統裡的 fcitx5 Qt5 外掛建立符號連結進去測試
ln -s /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so \
  /opt/<app-dir>/plugins/platforminputcontexts/
```

如果目標軟體內建的 Qt 版本與系統 `libQt5Core` ABI 不相容，終端機啟動時會報 `Cannot mix incompatible Qt library`。遇到這種報錯先刪掉符號連結，改用匹配版本的外掛，或暫時降級為 `QT_IM_MODULE=xim`（應急可用，但候選字視窗不跟隨游標）。Qt5 整體配色與環境變數協同可參考 [Qt5 與開發工具鏈暗色統一](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)。

---

## 四、Chrome、VS Code 與 Electron 應用的 X11 / Wayland 排錯

### 1. 先分清目前是 X11 還是 Wayland

```bash
echo "$XDG_SESSION_TYPE"
```

- **X11（如 Ubuntu 22.04 常見設定或顯示卡驅動回退 X11）**：只要前面三項環境變數（`GTK_IM_MODULE=fcitx`、`QT_IM_MODULE=fcitx`、`XMODIFIERS=@im=fcitx`）在圖形工作階段中生效，且不是 Snap 沙盒隔離版，Chrome 和 VS Code 原生 `.deb` 套件基本開箱即用。
- **Wayland（Ubuntu 24.04 預設桌面常見）**：Chromium / Electron 應用程式預設可能走 XWayland，或者走原生 Wayland 但沒開啟 `text-input` 輸入法協定，表現就是**能打英文，切不出中文，或候選字視窗卡在左上角不動**。

### 2. Wayland 下的 Electron / Chromium 啟動參數

以下 Wayland 適配項基於 Chromium/Fcitx5 官方文件與社群常見問題整理（本機主力為 GNOME X11，不同桌面合成器表現有差異，建議先在終端機單次實測再固化）：

```bash
# 暫時在終端機測試 VS Code（確認有效後再固化進 .desktop）
code --ozone-platform=wayland --enable-wayland-ime

# 暫時在終端機測試 Google Chrome（必須同時指定 ozone-platform 才走原生 Wayland）
google-chrome --ozone-platform=wayland --enable-wayland-ime
```

如果使用較新的 Chromium / Electron（支援 `text-input-v3`），可以再補上 `--wayland-text-input-version=3`。驗證無誤後，Ubuntu 官方 `.deb` 安裝套件**不會讀取** Arch Linux 裡的 `~/.config/chrome-flags.conf` 或 `code-flags.conf`，應把系統 `.desktop` 複製到使用者目錄後修改 `Exec=` 行：

```bash
mkdir -p ~/.local/share/applications
cp /usr/share/applications/google-chrome.desktop ~/.local/share/applications/
cp /usr/share/applications/code.desktop ~/.local/share/applications/
# 開啟上述使用者級 .desktop，在 Exec= 命令列中追加 --ozone-platform=wayland --enable-wayland-ime
```

Chrome 也可以直接在網址列開啟 `chrome://flags`，將 `Preferred Ozone platform`（`#ozone-platform-hint`）設為 `Auto` 或 `Wayland`。

{% note warning %}
**GNOME Wayland 與 KDE / wlroots 的區別**：在 **KDE Plasma（KWin）/ Sway / Hyprland** 等支援 `zwp_input_method` 協定的 Wayland 合成器下，官方通常建議取消全域 `GTK_IM_MODULE=fcitx`、只保留 `XMODIFIERS=@im=fcitx`，讓原生程式走 Wayland `text-input`。但 **Ubuntu 24.04 GNOME（Mutter）** 預設不向第三方輸入法開放該協定，盲目取消 `GTK_IM_MODULE` 反而可能導致無法輸入；GNOME Wayland 下如果遇到候選字視窗漂移，通常需要安裝 **Input Method Panel（Kimpanel）** 擴充功能，或讓 Electron / VS Code 走 XWayland（不加 `--ozone-platform=wayland`）搭配環境變數執行。
{% endnote %}

### 3. Snap 版 VS Code / 瀏覽器打不出中文

Ubuntu 軟體商店預設裝的很多應用程式是 Snap 套件。如果 `.deb` 版正常但 Snap 版失靈，先查一下安裝來源：

```bash
snap list | grep -E 'code|chromium|firefox'
```

優先把開發主力工具（VS Code、Chrome）換成官方 `.deb` 套件庫安裝，能直接省掉一大半沙盒隔離導致的輸入法、字型和代理環境變數遺失問題。

---

## 五、Preedit 吞鍵、切窗串態與快捷鍵衝突

這一類問題不是打不出中文，而是日常寫程式碼時特別煩人，大多改 `~/.config/fcitx5/` 下的對應組態就能解決：

| 踩坑現象 | 根因 | 對應組態項 |
| :--- | :--- | :--- |
| Chrome 網址列 `Ctrl+C` 偶爾複製失敗 | 行內預編輯（Preedit）與 Omnibox 選取區事件搶焦點 | `config` `[Behavior]` 設 `PreeditEnabledByDefault=False` |
| 在瀏覽器聊完中文切回終端機，一打指令冒出中文 | 視窗間共用輸入狀態，或新視窗預設啟用中文 | `config` `[Behavior]` 設 `ActiveByDefault=False` 與 `ShareInputState=No` |
| `Ctrl+Space` 被 VS Code 程式碼補全搶走 | VS Code 預設將 `Ctrl+Space` 綁給 `Trigger Suggest` | 二選一：改 VS Code 補全鍵位，或把 Fcitx5 改為 `Super+Space` |
| 候選字視窗字型模糊、變成方塊，或切視窗焦點時常跳出提示 | 佈景主題寫了 Linux 缺失字型；焦點切換提示預設開啟 | `conf/classicui.conf` 設 `Font="Inter 11"`；`config` `[Behavior]` 設 `showInputMethodInformationWhenFocusIn=False` |

修改完 `~/.config/fcitx5/config` 後，在圖形桌面終端機裡執行熱重載即可生效：

```bash
fcitx5-remote -r
```

> 說明：在沒有圖形工作階段的純 SSH 或無頭沙盒裡直接跑 `fcitx5-remote`，會因為連不上桌面 DBus 報 `Failed to create dbus connection`；這類指令必須在目前的桌面終端機裡執行。

---

## 六、`fcitx5-rime` 部署失效與背景常駐程式重啟

用 `fcitx5-rime`（霧凇拼音、四葉草等方案）時，最常碰到改完 `~/.local/share/fcitx5/rime/default.custom.yaml` 卻沒任何變化，或者重啟後突然退回預設繁體明月拼音。

排查順序很簡單：

```bash
# 1. 檢查 Rime 設定目錄的 YAML 基本語法（有 python3 + PyYAML 時可直接校驗）
python3 -c 'import os, glob, yaml; [yaml.safe_load(open(f)) for f in glob.glob(os.path.expanduser("~/.local/share/fcitx5/rime/*.yaml"))]; print("YAML OK")'

# 2. 查看 Rime 最近的建置日誌（重點找 error / invalid）
ls -lt /tmp/rime.fcitx-rime.* 2>/dev/null | head -n 5

# 3. 觸發熱重載；若系統匣卡死或切換鍵失靈，直接重啟背景常駐程式
fcitx5-remote -r
# 仍異常時強制重建程序（-d 背景執行，-r 替換既有執行個體）
fcitx5 -dr
```

兩個高頻坑順手記一下：
- **改 `*.custom.yaml` 必須嚴格使用 2 個空白縮排，不能混用 Tab**：只要任意一個自訂 YAML 解析報錯，Rime 會靜默跳過該修補檔，表面上看就像「設定沒生效」。
- **改完方案必須觸發 Rime「重新部署（Deploy）」**：`fcitx5-remote -r` 只重載 Fcitx5 自身設定（`ReloadConfig`），不會重新編譯 Rime 的 `.bin` 詞庫；改完方案要在系統匣按右鍵點一次「重新部署」，或用 `qdbus`/`dbus-send` 呼叫 `org.fcitx.Fcitx.Rime1.Deploy`。

---

## 七、一鍵核驗與還原

改完組態登出重新登入後，跑一遍收尾檢查確認 4 件事全通：

```bash
# 1. 確認 fcitx5 程序存活、DBus 可回應（回傳 1 或 2）且無 ibus 搶佔
pgrep -a fcitx5
fcitx5-remote
pgrep -a ibus-daemon || echo "no ibus-daemon conflict"

# 2. 確認工作階段變數與框架一致
im-config -m | head -n 2
env | grep -E '^(GTK_IM_MODULE|QT_IM_MODULE|XMODIFIERS)=' | sort

# 3. 核對核心 GTK3 與 Qt5 前端模組檔案就位
ls -l \
  /usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules/im-fcitx5.so \
  /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so
```

如果改動後反而不如原來穩定，全部改動都在使用者目錄下，可以按下面順序直接退回預設：

```bash
# 1. 切回系統預設輸入法框架（如 Ubuntu 預設 ibus）
im-config -n default

# 2. 移除自訂環境變數與使用者級 .desktop 覆寫（若本次新建）
rm -f ~/.config/environment.d/fcitx5.conf \
  ~/.local/share/applications/google-chrome.desktop \
  ~/.local/share/applications/code.desktop

# 3. 還原 fcitx5 備份設定（前提是修改前先備份了 ~/.config/fcitx5）
# rm -rf ~/.config/fcitx5 && cp -a ~/.config/fcitx5.bak ~/.config/fcitx5
```

---

**相關閱讀**

- [Ubuntu 開發工作站建置實戰 · 目錄](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- [Ubuntu 字型渲染、fontconfig 強綁定、fcitx5 美化與快捷鍵排錯實錄](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)
- [Vim 9 + vimplus 排錯速查：真彩與毛玻璃](/zh-tw/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/)
- [配套開源工具箱：hippo0913/ubuntu-dev-workstation-kit](https://github.com/hippo0913/ubuntu-dev-workstation-kit)
