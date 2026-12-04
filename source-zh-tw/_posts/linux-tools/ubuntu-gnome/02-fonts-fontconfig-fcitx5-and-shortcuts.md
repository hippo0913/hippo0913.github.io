---
title: Ubuntu 字型渲染、fontconfig 強綁定、fcitx5 美化與快捷鍵排錯實錄
date: 2026-12-03 18:20:00
updated: 2026-12-03 22:05:00
tags:
  - Linux 環境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 3
description: 深度打造 Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd 字型體系，徹底解決 Ubuntu fontconfig <alias> 失效、字級體感調優、雙機 rsync 同步、fcitx5 macOS-dark 美化、Chrome Ctrl+C 失效與 Win+D 顯示桌面衝突。
cover: /img/ubuntu-gnome/02-fonts-cover.webp
---

上一篇我們把 [暗色毛玻璃桌面基座與 Nautilus / Nemo 雙檔案管理員一致性](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) 打磨到位了，但真正每天盯上十個小時的，其實是**文字與輸入體驗**。

只要開始高強度寫程式、看文件、切換視窗，下面四個高頻痛點很快就會把剛搭好的桌面質感拉垮：

1. **中英字型發糊、終端機不對齊**：預設回退字型字重斷層，終端機裡中文和英文寬度對不齊，表格、樹狀目錄和狀態列圖示不是歪了就是變成豆腐塊；
2. **`fonts.conf` 設了像沒設**：照著網路教學在 `~/.config/fontconfig/fonts.conf` 寫了 `<alias>`，執行 `fc-match` 一看，系統照樣回退到 `Noto Sans CJK SC` 和 `DejaVu Sans Mono`；
3. **Chrome 網址列 `Ctrl+C` 莫名失靈**：選取 URL 按複製完全沒反應，切回其他軟體又正常，排查半天才發現是輸入法攔截；
4. **`Win+D` 顯示桌面失效**：剛調完按鍵配置或裝完輸入法，順手按 `Win+D` 準備清場看桌面，結果紋絲不動。

這一篇按「字型選型 → `fontconfig` 強綁定 → 字級體感調優 → 雙機 `rsync` 同步 → `fcitx5` 外觀統一 → 輸入法與快捷鍵排錯」的順序，把這四塊硬骨頭一次性啃透。

<!-- more -->

---

## 一、三字型體系選型與渲染參數

### 1. 先做本機預覽再拍板，不要盲裝字型

很多人折騰 Linux 字型，習慣裝一套換一次 `gsettings`，來回重啟終端機和瀏覽器折騰半天還是拿不準。更省心的工程做法是：**先把候選字型放到 `~/.local/share/fonts/`，寫一個本機靜態 HTML 預覽頁**，在同一螢幕裡把以下場景並排擺出來肉眼對比：

- 介面標題、按鈕、側邊欄選單（不同字重與小字級清晰度）；
- 中英文 + 數字混排長段落（基線高度、字元灰度是否協調）；
- 程式碼與終端機表格（中英文寬度是否嚴格 `2:1`、符號與程式連字是否清晰、Nerd 圖示能否正常顯示）。

對比幾輪之後，最終定型的「三字型體系」分工非常明確：

| 職責 | 選定字型 | 實裝檔案 / 字重 | 核心優勢 |
| :--- | :--- | :--- | :--- |
| **UI 英文 / 數字** | `Inter` | 可變字型 `Inter[opsz,wght].ttf` + 斜體 `Inter-Italic[opsz,wght].ttf` | 專為螢幕 UI 設計的光學字級與連續字重，高解析度螢幕和 1080p 下都俐落耐看 |
| **UI 中文** | `HarmonyOS Sans SC` | `Light` / `Regular` / `Medium` / `Bold`（4 字重） | 字面舒展、筆畫乾脆，與 `Inter` 混排時字重與中宮高度銜接自然 |
| **終端機 / 程式碼** | `Sarasa Term SC Nerd` | 更紗黑體終端機版 + Nerd 圖示合集 | 嚴格中英 `2:1` 等寬對齊 + 程式連字 + 終端機圖示一次到位，省去拼湊 Fallback 的麻煩 |

### 2. 安裝目錄與全域渲染參數

所有使用者態字型統一放到 `~/.local/share/fonts/`（建議按子目錄分開放，免 `sudo`，也方便後面跨機同步）：

```bash
mkdir -p ~/.local/share/fonts/{Inter,HarmonyOS-Sans-SC,Sarasa-Term-SC-Nerd}
# 將下載好的對應 .ttf 檔案分別放入上述目錄後，先驗證檔案到位
ls -lh ~/.local/share/fonts/Inter ~/.local/share/fonts/HarmonyOS-Sans-SC
```

光有好字型還不夠，Linux 下發糊、發毛、彩邊或者點陣鋸齒，大多出在 **FreeType / fontconfig 渲染參數**上。這裡統一設定一組兼顧清晰度與平滑度的參數：

- `antialias=true`：開啟反鋸齒，消除斜線與曲線鋸齒；
- `hinting=true` + `hintstyle=hintslight`：微調對齊像素網格但不過度扭曲字形（`hintfull` 容易讓中文筆畫變僵硬）；
- `rgba=rgb` + `lcdfilter=lcddefault`：開啟標準 RGB 次像素渲染與 LCD 濾鏡，在一般 LCD 螢幕上顯著提升銳利度；
- **按 `color` 屬性分治 `embeddedbitmap`**：對 `color=false` 的非彩色字型停用內建點陣（避免舊字型在小字級回退成粗糙像素點陣），同時顯式對 `color=true` 保留 `embeddedbitmap=true`，避免 `Noto Color Emoji` 等彩色點陣圖字型渲染為空白。

---

## 二、硬派排錯 2：為什麼 `fonts.conf` 寫 `<alias>` 在 Ubuntu 上完全不生效？

### 1. 現象：改完設定，`fc-match` 紋絲不動

裝好三套字型後，按最常見的教學在 `~/.config/fontconfig/fonts.conf` 裡給 `sans-serif` 和 `monospace` 寫 `<alias><prefer>...</prefer></alias>`，再跑 `fc-cache -fv`。滿心歡喜地執行驗證指令，結果大機率看到一盆冷水：

```bash
fc-match sans-serif
# 依然回退到 Noto Sans CJK SC / DejaVu Sans

fc-match monospace
# 依然回退到 DejaVu Sans Mono
```

明明檔案語法沒錯、權限正常、`fc-list` 也能查到新裝的字型，為什麼就是不生效？

### 2. 根因拆解：Ubuntu 的 `64-language-selector-prefer.conf` 壓過了弱綁定

問題出在 Ubuntu 桌面內建的系統級字型設定 `/etc/fonts/conf.d/64-language-selector-prefer.conf`（由 `language-selector` 套件產生，用於針對 `zh-cn` 等語言環境設定預設優先字型）。

在 `fontconfig` 的規則評估機制裡：
- 傳統的 `<alias><prefer>` 寫入的是 **弱綁定（`binding="weak"`）**；
- 當系統語言環境命中中文偏好規則時，`/etc/fonts/conf.d/64-language-selector-prefer.conf` 會把 `Noto Sans CJK SC`、`DejaVu Sans Mono` 等系統預設字型插到比對佇列前列，**直接壓過使用者層的弱綁定**。

用一張圖看清 `fontconfig` 的比對與攔截鏈：

{% mermaid %}
flowchart TD
    A["應用程式請求字型家族 (sans-serif / Inter / monospace)"] --> B["fontconfig 載入系統與使用者規則"]
    B --> C{"使用者規則採用哪種綁定?"}
    C -->|"傳統 alias (weak 弱綁定)"| D["被 /etc/fonts/conf.d/64-language-selector-prefer.conf 壓制"]
    D --> E["回退到 Noto Sans CJK SC / DejaVu Sans Mono"]
    C -->|"match target=pattern + binding=strong 強綁定"| F["強前置 / 強追加到比對佇列最前"]
    F --> G["sans-serif / system-ui → Inter + HarmonyOS Sans SC"]
    F --> H["Inter → 強追加 HarmonyOS Sans SC 兜底中文"]
    F --> I["monospace → Sarasa Term SC Nerd"]
{% endmermaid %}

### 3. 解法：`<match target="pattern">` + `binding="strong"` 三組核心規則

繞過系統級語言偏好壓制的標準解法，是放棄 `<alias>`，全部改用 `<match target="pattern">` 搭配 `binding="strong"`，核心一共三組規則：

1. **給 `Inter` 強追加中文回退**：當 GNOME Shell、Qt5、`fcitx5` 等應用程式直接指定 `Inter` 時，透過 `mode="append" binding="strong"` 緊跟 `HarmonyOS Sans SC`，保證英文／數字走 `Inter`，中文自動走 `HarmonyOS Sans SC`；
2. **接管全域 `sans-serif` 與 `system-ui`**：用 `mode="prepend" binding="strong"` 把 `Inter`、`HarmonyOS Sans SC` 強前置到佇列最頂端，覆蓋網頁和未指定具體字型的 GTK/Electron 應用程式；
3. **接管全域 `monospace`**：用 `mode="prepend" binding="strong"` 強前置 `Sarasa Term SC Nerd`，統一終端機、程式碼片段和系統等寬文字。

下面給出本機雙環境（Ubuntu 22.04 / 24.04）實測通過的完整 `~/.config/fontconfig/fonts.conf`（修改前建議先備份既有設定）：

<details>
<summary>展開檢視完整 ~/.config/fontconfig/fonts.conf（含渲染調優 + Emoji 保護 + 三組強綁定）</summary>

```xml
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
<fontconfig>
  <!-- 反鋸齒與次像素渲染調校 -->
  <match target="font">
    <edit name="antialias" mode="assign"><bool>true</bool></edit>
    <edit name="hinting" mode="assign"><bool>true</bool></edit>
    <edit name="hintstyle" mode="assign"><const>hintslight</const></edit>
    <edit name="rgba" mode="assign"><const>rgb</const></edit>
    <edit name="lcdfilter" mode="assign"><const>lcddefault</const></edit>
  </match>

  <!-- 僅對非彩色字型停用內建點陣，保留 Noto Color Emoji 等彩色點陣圖字型 -->
  <match target="font">
    <test name="color" compare="eq"><bool>false</bool></test>
    <edit name="embeddedbitmap" mode="assign"><bool>false</bool></edit>
  </match>
  <match target="font">
    <test name="color" compare="eq"><bool>true</bool></test>
    <edit name="embeddedbitmap" mode="assign"><bool>true</bool></edit>
  </match>

  <!-- 當應用程式指定 Inter 時，中文自動優先回退到 HarmonyOS Sans SC -->
  <match target="pattern">
    <test name="family" qual="any"><string>Inter</string></test>
    <edit name="family" mode="append" binding="strong">
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- 全域 sans-serif：strong 綁定覆蓋 Ubuntu language-selector 預設規則 -->
  <match target="pattern">
    <test name="family" qual="any"><string>sans-serif</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Inter</string>
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- 全域 system-ui 對應 -->
  <match target="pattern">
    <test name="family" qual="any"><string>system-ui</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Inter</string>
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- 全域 monospace：Sarasa Term SC Nerd (更紗等寬 + Nerd 圖示 + 中英 2:1) -->
  <match target="pattern">
    <test name="family" qual="any"><string>monospace</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Sarasa Term SC Nerd</string>
    </edit>
  </match>
</fontconfig>
```

</details>

{% note info %}
**為什麼不全域一刀切 `embeddedbitmap=false`？** `Noto Color Emoji` 是純點陣圖彩色字型（`outline: False, color: True`），在全域 `<match target="font">` 中一刀切關閉 `embeddedbitmap` 會導致視窗標題列、終端機和 GTK 應用程式裡的彩色 Emoji 全部變空白；範本中直接按 `color` 屬性分治，即可一步到位保留彩色 Emoji。
{% endnote %}

### 4. 實測驗收指令

儲存 `~/.config/fontconfig/fonts.conf` 後，更新字型快取並用四條 `fc-match` 指令逐一驗證：

```bash
fc-cache -fv

# 1. 驗證全域 sans-serif 首位與中文回退
fc-match -s sans-serif | head -n 6

# 2. 驗證全域 monospace 首位
fc-match -s monospace | head -n 6

# 3. 驗證明確指定 Inter 且帶中文語言標記時的回退鏈
fc-match -s "Inter:lang=zh-cn" | head -n 5

# 4. 驗證 Noto Color Emoji 未被點陣規則誤傷（color 與 embeddedbitmap 應均為 True）
fc-match -v "Noto Color Emoji" | grep -E 'color:|embeddedbitmap:'
```

驗收通過的硬標準很清晰：
- `sans-serif` 首位命中 `Inter`，中文回退位命中 `HarmonyOS Sans SC`；
- `monospace` 首位直接命中 `Sarasa Term SC Nerd`；
- `Inter:lang=zh-cn` 緊隨 `Inter` 之後立刻由 `HarmonyOS Sans SC` 承接，不再被 `Noto Sans CJK SC` 搶跑；
- `Noto Color Emoji` 回傳 `color: True` 且 `embeddedbitmap: True`，確保終端機、視窗標題列與 GTK 應用程式的彩色 Emoji 正常顯示。

![fc-match -s 驗證三組強綁定生效的終端機實測截圖](/img/ubuntu-gnome/02-fc-match-verification.webp)

---

## 三、字級體感調優：別照抄別人的數字

字型選對了，**字級定錯照樣難受**。這一步我實際踩過一輪真實的體感坑：

- **第一版初設**：沿用習慣把 GNOME 系統 UI 設成 `Inter 10`，Terminator 設成 `Sarasa Term SC Nerd 11`。
- **實測翻車點 1（Chrome 分頁偏小）**：在 Linux GNOME 下，Chrome 頂部的分頁標題、書籤列和右鍵選單會直接繼承系統的 `org.gnome.desktop.interface font-name`。`Inter 10` 在 GNOME 設定裡勉強能看，但放到 Chrome 分頁列上一排小字擠在一起，看半小時就覺得費眼。
- **實測翻車點 2（終端機字形偏瘦高顯小）**：`Sarasa Term SC Nerd` 為了嚴格守住「1 個中文字元 = 2 個英文字元寬度」的 `2:1` 鐵律，英文字元的字寬天然比一般等寬字型更緊湊瘦高。同樣標稱 `11pt`，它在 Terminator 裡的視覺佔地比傳統等寬字型明顯小一圈。

反覆微調並連續寫程式幾天後，收斂出下面這套**最終舒適字級表**：

| 場景 / 設定項 | 初設踩坑值 | 最終舒適值 | 調優說明 |
| :--- | :--- | :--- | :--- |
| GNOME 系統 UI（`font-name`） | `Inter 10` | **`Inter 11`** | 同時兼顧頂部列、選單與 Chrome 分頁可讀性 |
| GNOME 文件字型（`document-font-name`） | `Inter 11` | **`Inter 12`** | 說明文件、長文本閱讀更從容 |
| 系統等寬字型（`monospace-font-name`） | `Sarasa Term SC Nerd 11` | **`Sarasa Term SC Nerd 13`** | 補償 `Sarasa` `2:1` 瘦高字形的視覺縮小效應 |
| 視窗標題列（`titlebar-font`） | `Inter Bold 10` | **`Inter Semi-Bold 11`** | `Semi-Bold` 既有層次感又不像 `Bold` 那樣糊重 |
| Terminator 內文（`font`） | `Sarasa Term SC Nerd 11` | **`Sarasa Term SC Nerd 14`** | 長時間盯日誌與多欄分割視窗的黃金字級 |
| Terminator 分割標題列（`title_font`） | 系統預設 | **`Inter Semi-Bold 10`** | 標題列保持緊湊不搶戲 |

### 一鍵套用 GNOME 字型與渲染設定

```bash
gsettings set org.gnome.desktop.interface font-name 'Inter 11'
gsettings set org.gnome.desktop.interface document-font-name 'Inter 12'
gsettings set org.gnome.desktop.interface monospace-font-name 'Sarasa Term SC Nerd 13'
gsettings set org.gnome.desktop.wm.preferences titlebar-font 'Inter Semi-Bold 11'
gsettings set org.gnome.desktop.interface font-antialiasing 'rgba'
gsettings set org.gnome.desktop.interface font-hinting 'slight'
```

### Terminator 字型設定片段

開啟 `~/.config/terminator/config`，在 `[profiles]` 下的 `[[default]]` 中調整以下四行字型設定即可（其餘配色、透明度等設定保持原樣不動）：

```ini
[profiles]
  [[default]]
    use_system_font = False
    font = Sarasa Term SC Nerd 14
    title_use_system_font = False
    title_font = Inter Semi-Bold 10
```

![Terminator 下 Sarasa Term SC Nerd 中英嚴格 2:1 表格對齊、程式連字與 eza Nerd 圖示實拍](/img/ubuntu-gnome/02-font-preview-and-terminal-2to1.webp)

---

## 四、雙機區域網路快速同步（Ubuntu 22.04 → 24.04）

如果你和我一樣同時維護主力機（Ubuntu 22.04）和輔助開發機（Ubuntu 24.04），沒必要在第二台機器上把字型包和圖示包重新下載解壓縮一遍。直接走區域網路 `rsync` 增量同步，幾秒鐘就能把視覺資產拉齊。

下面指令中的 `<user>@<ubuntu-2404-host>` 請替換為目標機器的實際 SSH 使用者名稱與主機名稱／位址：

```bash
# 1. 確保目標機對應目錄存在
ssh <user>@<ubuntu-2404-host> "mkdir -p ~/.local/share/fonts ~/.local/share/icons ~/.config/fontconfig"

# 2. 同步使用者層級字型、Colloid 圖示集與 fontconfig 規則
rsync -avz --delete ~/.local/share/fonts/ <user>@<ubuntu-2404-host>:~/.local/share/fonts/
rsync -avz --delete ~/.local/share/icons/Colloid* <user>@<ubuntu-2404-host>:~/.local/share/icons/
rsync -avz ~/.config/fontconfig/fonts.conf <user>@<ubuntu-2404-host>:~/.config/fontconfig/fonts.conf
```

同步完成後，在目標機上重建字型與圖示快取，並做 `fc-match` + `gsettings` 雙重校驗：

```bash
ssh <user>@<ubuntu-2404-host> '
  fc-cache -fv
  for d in ~/.local/share/icons/Colloid*; do
    [ -f "$d/index.theme" ] && gtk-update-icon-cache -f -t "$d"
  done

  # 同步 GNOME 字型與字級設定
  gsettings set org.gnome.desktop.interface font-name "Inter 11"
  gsettings set org.gnome.desktop.interface document-font-name "Inter 12"
  gsettings set org.gnome.desktop.interface monospace-font-name "Sarasa Term SC Nerd 13"
  gsettings set org.gnome.desktop.wm.preferences titlebar-font "Inter Semi-Bold 11"
  gsettings set org.gnome.desktop.interface font-antialiasing "rgba"
  gsettings set org.gnome.desktop.interface font-hinting "slight"

  # 雙重驗收
  echo "=== fc-match ==="
  fc-match -s sans-serif | head -n 4
  fc-match -s monospace | head -n 3
  echo "=== gsettings ==="
  gsettings get org.gnome.desktop.interface font-name
  gsettings get org.gnome.desktop.interface monospace-font-name
'
```

{% note info %}
這套 `rsync` 只操作使用者家目錄（`~/.local/share/` 與 `~/.config/`），不相依系統套件管理器版本，因此在 Ubuntu 22.04 與 24.04 之間可以無痛直傳。
{% endnote %}

---

## 五、`fcitx5` + `fcitx5-rime` 佈景主題與字型統一

整個桌面、頂部列、檔案管理員和終端機都已經是暗色毛玻璃 + `Inter` / `HarmonyOS Sans SC` 了，如果一敲中文彈出來的還是預設淺灰方塊候選列，或者佈景主題裡殘留著 Linux 上根本不存在的 `SF Pro` 字型導致回退歪斜，日常打字體驗會瞬間出戲。

我的主力輸入法組合是 **`fcitx5` + `fcitx5-rime`**（小狼毫／中州韻的 Linux 原生前端），設定集中在 `~/.config/fcitx5/` 下的三個檔案。

### 1. 輸入法清單（`~/.config/fcitx5/profile`）

保持極簡：只留美式鍵盤（`keyboard-us`）與 `rime`，不堆一堆用不上的冗餘引擎：

```ini
[Groups/0]
# Group Name
Name=Default
# Layout
Default Layout=us
# Default Input Method
DefaultIM=rime

[Groups/0/Items/0]
# Name
Name=keyboard-us
Layout=

[Groups/0/Items/1]
# Name
Name=rime
Layout=

[GroupOrder]
0=Default
```

### 2. 核心行為與快捷鍵（`~/.config/fcitx5/config`）

關鍵工程習慣體現在四個參數上：

- `TriggerKeys` 綁定 `Control+space`：經典順手，而且與 GNOME 系統的 `Super` 系列視窗快捷鍵完全隔離；
- `ActiveByDefault=False`：新打開的終端機、編輯器或搜尋框預設處於英文狀態，敲指令不會誤打出中文；
- `ShareInputState=No`：每個視窗獨立維護中英文狀態——在瀏覽器聊完中文切回終端機，終端機裡依然是英文；
- `PreeditEnabledByDefault=False`：關閉行內預編輯（下文排錯 3 會展開講它為什麼是救命開關）。

```ini
[Hotkey]
EnumerateWithTriggerKeys=True
EnumerateSkipFirst=False

[Hotkey/TriggerKeys]
0=Control+space

[Hotkey/EnumerateGroupForwardKeys]
0=Super+space

[Hotkey/EnumerateGroupBackwardKeys]
0=Shift+Super+space

[Hotkey/PrevPage]
0=Up
1=minus

[Hotkey/NextPage]
0=Down
1=equal

[Hotkey/PrevCandidate]
0=Shift+Tab

[Hotkey/NextCandidate]
0=Tab

[Hotkey/TogglePreedit]
0=Control+Alt+P

[Behavior]
ActiveByDefault=False
ShareInputState=No
PreeditEnabledByDefault=False
ShowInputMethodInformation=True
showInputMethodInformationWhenFocusIn=False
CompactInputMethodInformation=True
ShowFirstInputMethodInformation=True
DefaultPageSize=9
PreloadInputMethod=True
```

### 3. 外觀與字型統一（`~/.config/fcitx5/conf/classicui.conf`）

外觀選用暗色系的 `macOS-dark`（放入 `~/.local/share/fcitx5/themes/` 後即可在設定中直接引用），橫向候選列，開啟 `PerScreenDPI=True` 適配多螢幕縮放。

這裡有一個容易被忽略的小細節：不少仿 macOS 佈景主題的推薦設定裡會寫 `SF Pro`，在 Linux 上找不到該字型時會亂回退。我們直接把字型全量改為 **`Inter 11` / `Inter 10` / `Inter Semi-Bold 10`**——別忘了前面我們在 `fonts.conf` 裡已經給 `Inter` 強綁定了 `HarmonyOS Sans SC`，所以候選列裡的序號／拼音自然走 `Inter`，中文候選詞自動走 `HarmonyOS Sans SC`，和整個系統 UI 渾然一體：

```ini
Vertical Candidate List=False
PerScreenDPI=True
WheelForPaging=True
Font="Inter 11"
MenuFont="Inter 10"
TrayFont="Inter Semi-Bold 10"
TrayOutlineColor=#000000
TrayTextColor=#ffffff
PreferTextIcon=False
ShowLayoutNameInIcon=True
UseInputMethodLangaugeToDisplayText=True
Theme=macOS-dark
ForceWaylandDPI=0
```

改完不用登出，直接熱重載即可看到新候選框：

```bash
fcitx5-remote -r
```

![fcitx5 macOS-dark 橫向候選列與 Inter + HarmonyOS Sans SC 字型統一效果（基於本機佈景主題與字型還原）](/img/ubuntu-gnome/02-fcitx5-macos-dark.webp)

---

## 六、高頻排錯 3 & 4：輸入法與快捷鍵衝突

設定完字型和輸入法外觀，下面這兩個「平時不聲不響、一旦撞上能把人逼瘋」的互動坑，強烈建議順手一次修完。

### 排錯 3：Chrome 網址列按 `Ctrl+C` 複製失效

- **現象**：在 Chrome 網址列（Omnibox）裡按 `Ctrl+L` 全選 URL，接著按 `Ctrl+C` 複製，切到終端機或文件裡 `Ctrl+V` 貼出來的卻還是上一次的剪貼簿內容；有時候反覆按兩三次才偶爾成功，但只要切換到純英文狀態或換一般應用程式就一切正常。
- **根因**：`fcitx5` 預設開啟了**行內預編輯（Preedit）**——也就是把還沒敲空白鍵送出的拼音直接渲染到目標應用程式的輸入框裡。Chrome / Chromium 的網址列本身帶自動補全與選區高亮機制，在啟用了 Preedit 協定時會與輸入框的焦點／選區事件產生競態，導致組合鍵 `Ctrl+C` 被輸入法前端吞掉，根本沒傳到瀏覽器的複製動作裡。
- **解法**：在 `~/.config/fcitx5/config` 的 `[Behavior]` 段把預設預編輯關掉（同時保留 `TogglePreedit=Control+Alt+P` 便於臨時除錯）：

```ini
[Behavior]
PreeditEnabledByDefault=False
```

儲存後重載輸入法設定；如果 Chrome 是在修改前已經啟動的，建議徹底重啟一次 `fcitx5` 常駐程序讓 IM 用戶端重新交握：

```bash
fcitx5-remote -r
# 如已開啟的 Chrome 視窗仍殘留舊狀態，執行下面一行重啟 fcitx5：
fcitx5 -dr
```

- **驗證**：切回 Chrome 網址列，任意選取一段完整 URL，連續做 5 次 `Ctrl+L` → `Ctrl+C` → 貼上測試；再按 `Control+space` 切中文打字，確認候選框照常在游標下方正常彈出（只是拼音顯示在候選框頂部而非塞進網址列內部），`Ctrl+C` 不再漏鍵。

### 排錯 4：`Win+D`（`Super+d`）顯示桌面失效

- **現象**：從 Windows / macOS 切到 Ubuntu，或者剛調過輸入法與視窗快捷鍵之後，習慣性按 `Win+D` 想一鍵收起所有視窗看桌面，結果螢幕毫無反應。
- **根因**：GNOME 的顯示桌面按鍵配置由 `org.gnome.desktop.wm.keybindings` 下的 `show-desktop` 控制。Ubuntu 預設可能只綁定了 `<Primary><Alt>d`（即 `Ctrl+Alt+D`），或者在調整桌面／快捷鍵設定後 `<Super>d` 缺失、與其他綁定發生衝突。
- **解法**：先檢視目前綁定值，再把 `<Super>d` 與傳統的 `<Primary><Alt>d`、`<Primary><Super>d` 一起寫齊：

```bash
# 檢視目前綁定
gsettings get org.gnome.desktop.wm.keybindings show-desktop

# 一次性補齊 Win+D 與常用備用組合
gsettings set org.gnome.desktop.wm.keybindings show-desktop "['<Super>d', '<Primary><Alt>d', '<Primary><Super>d']"
```

這套按鍵配置和前面 `fcitx5` 的 `TriggerKeys=Control+space` 邊界非常乾淨：
- **切換中英文**：`Ctrl+Space`；
- **一鍵顯示 / 恢復桌面**：`Win+D`（`Super+d`）；
- 互不搶鍵，盲按零失誤。

- **驗證**：再次執行 `gsettings get org.gnome.desktop.wm.keybindings show-desktop` 確認輸出包含 `'<Super>d'`，隨後實按兩次 `Win+D`，確認所有視窗能瞬間收起並原樣恢復。

---

## 七、本篇還原方法與下一篇預告

延續全系列「所有改動都可一鍵撤回」的原則，本篇涉及的改動全部落在使用者級目錄，還原成本極低：

```bash
# 1. 回滾 fontconfig 強綁定（或用備份檔案覆蓋回來）
mv ~/.config/fontconfig/fonts.conf ~/.config/fontconfig/fonts.conf.bak
fc-cache -fv

# 2. 回滾 GNOME 字型、渲染與顯示桌面快速鍵至發行版預設
gsettings reset org.gnome.desktop.interface font-name
gsettings reset org.gnome.desktop.interface document-font-name
gsettings reset org.gnome.desktop.interface monospace-font-name
gsettings reset org.gnome.desktop.wm.preferences titlebar-font
gsettings reset org.gnome.desktop.interface font-antialiasing
gsettings reset org.gnome.desktop.interface font-hinting
gsettings reset org.gnome.desktop.wm.keybindings show-desktop

# 3. 回滾 fcitx5 設定（前提是修改前已依第 1 篇規範做過目錄備份）
# cp -a ~/.local/share/desktop-theme-backup-<timestamp>/fcitx5/* ~/.config/fcitx5/
# fcitx5-remote -r
```

字型渲染、輸入法與核心快捷鍵順手之後，日常敲字的底座就算徹底穩了。不過此時如果你打開終端機裡的 `ls`/`cat`/系統監控，或者打開一個 Qt5 應用程式、VS Code / Cursor、Chrome 瀏覽器，還是會發現不同生態之間各有各的配色與樣式。

下一篇我們直接打通整套開發工具鏈：**[Ubuntu 開發工具鏈顏值統一：現代終端機 CLI、Qt5、VS Code/Cursor 與 Chrome 暗色一體化](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)**，把終端機 CLI、Qt5、編輯器與瀏覽器全部拉齊到同一視覺體系。

---

## 系列導覽

| 篇目 | 標題 | 核心內容 |
| :-: | :--- | :--- |
| `#0` | [Ubuntu 開發工作站建置實戰 · 目錄](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 全鏈路架構、雙機實測基線與閱讀路線圖 |
| `#1` | [Ubuntu 22.04 GNOME 桌面環境設定指南](/zh-tw/2026/04/02/linux-tools/gnome-setup/) | 基礎起步：GNOME 擴充功能安裝、視窗習慣與 X11/Wayland 選型 |
| `#2` | [Ubuntu GNOME 暗色霧面玻璃桌面框架與雙檔案管理員透明度統一排錯（22.04 / 24.04）](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent 佈景主題、XML 晝夜桌布、Blur my Shell 跨版本調校與 X11 色深排錯 |
| **`#3`（本篇）** | **Ubuntu 字型渲染、fontconfig 強綁定、fcitx5 美化與快捷鍵排錯實錄** | **三字型體系、`binding="strong"`、字級調優、雙機同步、`fcitx5` 與 Chrome / `Win+D` 排錯** |
| `#4` | [告別跨框架割裂：終端機 CLI 套件、Qt5、VS Code/Cursor 與 Chrome 暗色一體化](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | `eza`/`bat`/`btop`/`fastfetch`、`qt5ct` 21 色槽、編輯器與 Chrome 自動化腳本 |
| `#5` | [從電源鍵到鎖定畫面全鏈路閉環：GRUB、Plymouth、GDM 無損美化與一鍵還原](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | 1080p baseline JPEG 避雷、`update-alternatives` 無損 GDM、鎖定畫面銜接與全域還原矩陣 |
| `#6` | [Ubuntu vimplus 安裝設定指南](/zh-tw/2026/04/01/linux-tools/vimplus-setup/) | 終端機開發套件：vimplus + coc.nvim + clangd 與 Markdown 預覽 |
| `#7` | [不遷 Neovim：零侵入將經典 Vim 9 + vimplus 改造成現代暗色毛玻璃編輯器](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透底、圓角實底浮窗、膠囊狀態列與大檔案防卡死 |
| `#8` | [Ubuntu 常用開發軟體全鏈路美化與效率對齊：VS Code / Cursor / tmux / Git Delta / fzf / Typora 一站式實戰](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 精修、零外掛 tmux 膠囊狀態列、delta/fzf/fd/zoxide 效率鏈與 Typora/Guake/gedit 收尾 |
