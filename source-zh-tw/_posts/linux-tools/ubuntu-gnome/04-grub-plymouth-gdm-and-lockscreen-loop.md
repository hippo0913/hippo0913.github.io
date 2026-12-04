---
title: 從電源鍵到鎖定畫面全鏈路閉環：GRUB、Plymouth、GDM 無損美化與一鍵還原
date: 2026-12-03 18:40:00
updated: 2026-12-03 22:05:00
tags:
  - Linux 環境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 5
description: 完成從開機到鎖定畫面的最後一塊拼圖：GRUB Tela 日落主題與 progressive JPEG 渲染排錯、Plymouth bgrt 暗黑啟動、GDM update-alternatives 無損改造、Bash trap RETURN 腳本排錯、鎖定畫面銜接與全域一鍵還原矩陣。
cover: /img/ubuntu-gnome/04-boot-loop-cover.webp
---

前三篇把登入後 99% 的桌面體驗都打磨妥當了：桌面毛玻璃、雙檔案管理員一致性、中英混排字型與輸入法、終端機／Qt5／編輯器／Chrome 全部統一到同一套暗色霧面視覺基座上。但只要一重新開機或隨手按下 `Super+L` 鎖定螢幕，割裂感立刻撲面而來——純黑字元介面的 GRUB 選單、突兀的預設開機畫面、一成不變的 Ubuntu 紫紅 GDM 登入框，以及沒有模糊銜接的生硬鎖定畫面。

如果說使用者態美化改壞了最多切換佈景主題或還原 `~/.config`，那麼動到開機引導層與顯示管理員就完全是另一回事了：設定改錯可能直接卡在黑畫面或進不了圖形登入介面。因此本篇作為開機到鎖定畫面全鏈路收尾，先立下一條系統級改造的最高鐵律——**絕不暴力覆蓋任何系統套件受管原檔，每一環改動都必須走官方擴充通道或獨立路徑，並且全部封裝 `--restore` 一鍵還原至出廠狀態**。

<!-- more -->

---

## 全鏈路啟動與還原架構

從按下電源鍵到日常鎖定與解鎖，Linux 桌面會依序經過 **GRUB 開機引導選單 → Plymouth 核心啟動畫面 → GDM 系統登入介面 → GNOME 使用者桌面 → 使用者態鎖定畫面** 五個階段。

為了讓視覺一路延續同源的藍紫日落海島暗色氛圍、同時把系統風險降到最低，全鏈路採用「正向分層疊加 + 獨立入口隨時還原」的架構：

{% mermaid %}
flowchart LR
    G["GRUB (Tela Sunset)"] --> P["Plymouth (bgrt 暗黑啟動)"]
    P --> GDM["GDM (update-alternatives 獨立 gresource)"]
    GDM --> D["GNOME Desktop (Fluent + Blur)"]
    D --> L["Lockscreen (unlockDialogBackground)"]
    L --> D

    RB1["還原入口: apply-boot-theme.sh --restore"] -.-> G
    RB1 -.-> P
    RB2["還原入口: apply-gdm-theme.sh --restore"] -.-> GDM
    RB3["還原入口: restore.sh 與 dconf reset"] -.-> D
    RB3 -.-> L
{% endmermaid %}

可以看到，每一層的邊界都非常清晰：
- **開機引導層（GRUB + Plymouth）**：由 `apply-boot-theme.sh` 統一接管，修改前保留出廠備份，支援 `--keep-plymouth` 保留原動畫以及 `--restore` 完整復原；
- **系統登入層（GDM）**：編譯獨立的 `.gresource` 檔案並放在 `/usr/local/share/gnome-shell/`，透過 Ubuntu 原生 `update-alternatives` 機制掛載，不動系統套件原檔一分一毫；
- **使用者工作階段層（桌面 + 鎖定畫面）**：全在 `$HOME` 和使用者 `dconf` 中生效，透過第 1 篇建立的 `restore.sh` 與 `dconf` 備份即可秒級還原。

下面逐環拆解實作步驟與實測踩坑紀錄。

---

## 第一環：GRUB 開機選單美化與 Progressive JPEG 渲染大坑

### 1. 選型與目錄隔離

GRUB 佈景主題選用與前文 `Fluent`、`Colloid` 同作者的 `vinceliuice/grub2-themes` 中的 **Tela（1080p）**，簡潔的置中清單搭配扁平系統圖示非常克制。為了避免與系統預設目錄混在一起，直接將其部署到獨立的 `/boot/grub/themes/tela-sunset/`，再把背景圖替換成與桌面同源的日落海島夜色圖 `twilight-island-sea.jpg`。

```bash
git clone --depth=1 https://github.com/vinceliuice/grub2-themes.git /tmp/grub2-themes
sudo mkdir -p /boot/grub/themes/tela-sunset
sudo cp -r /tmp/grub2-themes/common/* /boot/grub/themes/tela-sunset/
sudo cp -r /tmp/grub2-themes/config/theme-1080p.txt /boot/grub/themes/tela-sunset/theme.txt
sudo cp -r /tmp/grub2-themes/assets/assets-color/icons-1080p /boot/grub/themes/tela-sunset/icons
sudo cp -r /tmp/grub2-themes/assets/assets-select/select-1080p/* /boot/grub/themes/tela-sunset/
```

### 2. 必踩大坑：為什麼直接把原圖丟給 GRUB 會黑畫面？

直接把 `~/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg` 複製成 `/boot/grub/themes/tela-sunset/background.jpg` 看似最省事，實測卻直接踩坑：

1. **原圖檔案高達 11 MB**：GRUB 運行在核心尚未接管硬體加速的開機引導階段，純 CPU 單執行緒軟解 11 MB 高解析度大圖不僅拖慢選單顯示速度，還容易造成顯示記憶體訊框緩衝區壓力；
2. **更致命的根因——Progressive JPEG（漸進式編碼）**：許多高解析度攝影桌布為了網頁載入體驗採用漸進式 JPEG（`SOF2` 訊框標頭，多輪掃描渲染）。而 GRUB 內建的極簡圖片解碼器（`jpeg` 模組）僅可靠支援標準基線編碼 **Baseline JPEG（`SOF0`）**，遇到 progressive JPEG 時經常直接解碼失敗，結果就是選單文字懸在純黑背景上，甚至整張主題背景直接遺失。

可以用 `file` 指令一眼驗明正身：

```bash
file ~/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg
# 若輸出包含 "progressive"，直接丟給 GRUB 極可能黑畫面
```

### 3. Python Pillow 預處理：裁切 + 調暗 + 強制 Baseline 輸出

最穩妥的做法是用 Python 的 Pillow（`PIL`）對桌布做三步標準化預處理：
- **等比置中裁切至 `1920x1080`**：與 `GRUB_GFXMODE=1920x1080` 嚴絲合縫，避免 GRUB 引導階段再做低品質縮放；
- **輕微調暗至 `0.78` 倍亮度**：透過 `ImageEnhance.Brightness(...).enhance(0.78)` 壓低高光，既保留暮色海島的冷暖層次，又讓 GRUB 白色開機項目文字清晰不刺眼；
- **強制 `progressive=False` 輸出 Baseline JPEG**：實測原圖從 **11 MB** 直接縮減到約 **246 KB**，冷開機瞬間秒出圖。

```python
#!/usr/bin/env python3
"""將高畫質桌布預處理為 GRUB 安全可讀的 1080p Baseline JPEG。"""
import sys
from pathlib import Path
from PIL import Image, ImageEnhance, ImageOps

def prepare_grub_background(src: str, dst: str, size=(1920, 1080), brightness=0.78):
    with Image.open(src) as img:
        img = img.convert("RGB")
        resample = getattr(Image, "Resampling", Image).LANCZOS
        fitted = ImageOps.fit(img, size, method=resample, centering=(0.5, 0.5))
        darkened = ImageEnhance.Brightness(fitted).enhance(brightness)
        Path(dst).parent.mkdir(parents=True, exist_ok=True)
        darkened.save(
            dst,
            format="JPEG",
            quality=88,
            optimize=True,
            progressive=False,      # 關鍵：強制 Baseline JPEG，避免 GRUB 解碼黑畫面
            subsampling="4:2:0",
        )

if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("用法: prepare_grub_bg.py <來源桌布> <輸出路徑>")
    prepare_grub_background(sys.argv[1], sys.argv[2])
```

轉換完成後順手核驗編碼格式與檔案大小：

```bash
file /boot/grub/themes/tela-sunset/background.jpg
ls -lh /boot/grub/themes/tela-sunset/background.jpg
```

看到 `baseline` 字樣且檔案大小在 **246 KB** 左右，才算真正過關。

### 4. `/etc/default/grub` 實測設定

接著在 `/etc/default/grub` 中確認以下 4 個核心參數（避免 Ubuntu 單系統預設把選單隱藏起來，同時鎖定 1080p 圖形訊框緩衝解析度）：

```ini
GRUB_TIMEOUT_STYLE=menu
GRUB_TIMEOUT=3
GRUB_GFXMODE=1920x1080
GRUB_THEME="/boot/grub/themes/tela-sunset/theme.txt"
```

存檔後必須執行 `sudo update-grub` 重新產生 `/boot/grub/grub.cfg` 才會生效。

![GRUB Tela 1080p 日落海島主題效果（基於本機 /boot/grub/themes/tela-sunset/ 真實資產與版面還原）](/img/ubuntu-gnome/04-grub-tela-sunset.webp)

---

## 第二環：Plymouth 極簡暗黑開機動畫 & `apply-boot-theme.sh`

GRUB 倒數計時結束進入核心初始化階段後，接管螢幕的是 **Plymouth**（Linux 開機期間的圖形緩衝動畫服務）。

與其折騰各種花俏、動輒掉幀的第三方開機動畫，實測最耐看且最零侵入的方案其實是系統內建的 **`bgrt`** 主題——它直接讀取主機板 UEFI ACPI BGRT（Boot Graphics Resource Table）裡的廠商 Logo，下方只保留一個極簡暗色旋轉載入圈，純黑底色與上下游的暗色 GRUB、暗色 GDM 銜接非常自然。

手動切換的核心只有兩條指令：

```bash
sudo update-alternatives --set default.plymouth /usr/share/plymouth/themes/bgrt/bgrt.plymouth
sudo update-initramfs -u
```

為了把 GRUB 桌布處理、`/etc/default/grub` 冪等改寫、Plymouth 切換以及備份還原徹底工程化，我們把這一整套動作封裝成 `apply-boot-theme.sh`：
- **首次執行自動快照**：將原 `/etc/default/grub` 和原 `default.plymouth` 目標路徑記錄到 `/var/backups/ubuntu-gnome-boot-theme/`，重複執行不會覆蓋最初的出廠快照；
- **`--keep-plymouth` 開關**：如果你更偏愛原本的開機動畫，或是在沒有 UEFI BGRT Logo 的環境執行，帶上此參數即可只美化 GRUB 不動 initramfs；
- **`--restore` 一鍵還原**：還原 `/etc/default/grub`、清理自訂主題目錄、恢復原始 Plymouth 備選項，並自動重跑 `update-grub` 與 `update-initramfs -u`。

<details>
<summary>展開檢視完整 apply-boot-theme.sh（含 --keep-plymouth 與 --restore）</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/var/backups/ubuntu-gnome-boot-theme"
GRUB_DEFAULT="/etc/default/grub"
THEME_DIR="/boot/grub/themes/tela-sunset"
BGRT_PLYMOUTH="/usr/share/plymouth/themes/bgrt/bgrt.plymouth"

KEEP_PLYMOUTH=false
RESTORE_MODE=false
WALLPAPER=""
THEME_SRC=""

usage() {
  cat <<'EOF'
用法:
  sudo ./apply-boot-theme.sh --wallpaper <桌布路徑> --theme-src <tela主題目錄> [--keep-plymouth]
  sudo ./apply-boot-theme.sh --restore

參數:
  --wallpaper <path>   來源日落桌布路徑（自動壓暗並轉為 1080p baseline JPEG）
  --theme-src <dir>    已準備好的 Tela 1080p 主題目錄（含 theme.txt、icons/ 等）
  --keep-plymouth      僅設定 GRUB，不修改目前 Plymouth 開機動畫
  --restore            一鍵回滾 GRUB 與 Plymouth 至修改前狀態
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "錯誤：請使用 sudo 執行本腳本。" >&2
    exit 1
  fi
}

upsert_grub_kv() {
  local key="$1"
  local value="$2"
  if grep -qE "^#?${key}=" "${GRUB_DEFAULT}"; then
    sed -i -E "s|^#?${key}=.*|${key}=${value}|" "${GRUB_DEFAULT}"
  else
    printf '\n%s=%s\n' "${key}" "${value}" >> "${GRUB_DEFAULT}"
  fi
}

backup_state_once() {
  mkdir -p "${BACKUP_DIR}"
  if [[ ! -f "${BACKUP_DIR}/grub.orig" ]]; then
    cp -a "${GRUB_DEFAULT}" "${BACKUP_DIR}/grub.orig"
  fi
  if [[ ! -f "${BACKUP_DIR}/plymouth.orig" ]]; then
    if [[ -e /etc/alternatives/default.plymouth ]]; then
      readlink -f /etc/alternatives/default.plymouth > "${BACKUP_DIR}/plymouth.orig"
    else
      : > "${BACKUP_DIR}/plymouth.orig"
    fi
  fi
}

prepare_baseline_jpeg() {
  local src="$1"
  local dst="$2"
  python3 - "$src" "$dst" <<'PY'
import sys
from PIL import Image, ImageEnhance, ImageOps

src, dst = sys.argv[1], sys.argv[2]
with Image.open(src) as img:
    img = img.convert("RGB")
    resample = getattr(Image, "Resampling", Image).LANCZOS
    fitted = ImageOps.fit(img, (1920, 1080), method=resample, centering=(0.5, 0.5))
    darkened = ImageEnhance.Brightness(fitted).enhance(0.78)
    darkened.save(
        dst,
        format="JPEG",
        quality=88,
        optimize=True,
        progressive=False,
        subsampling="4:2:0",
    )
PY
}

do_restore() {
  if [[ ! -f "${BACKUP_DIR}/grub.orig" ]]; then
    echo "找不到備份檔案 ${BACKUP_DIR}/grub.orig，略過 GRUB 還原。" >&2
  else
    cp -a "${BACKUP_DIR}/grub.orig" "${GRUB_DEFAULT}"
    rm -rf "${THEME_DIR}"
    update-grub
    echo "[OK] GRUB 已還原至備份狀態。"
  fi

  if [[ -f "${BACKUP_DIR}/plymouth.orig" ]]; then
    local orig_plymouth
    orig_plymouth="$(cat "${BACKUP_DIR}/plymouth.orig")"
    if [[ -n "${orig_plymouth}" && -f "${orig_plymouth}" ]]; then
      update-alternatives --set default.plymouth "${orig_plymouth}"
    else
      update-alternatives --auto default.plymouth || true
    fi
    update-initramfs -u
    echo "[OK] Plymouth 與 initramfs 已還原。"
  fi
}

do_apply() {
  if [[ -z "${WALLPAPER}" || ! -f "${WALLPAPER}" ]]; then
    echo "錯誤：請透過 --wallpaper 指定有效的桌布檔案。" >&2
    exit 1
  fi
  if [[ -z "${THEME_SRC}" || ! -f "${THEME_SRC}/theme.txt" ]]; then
    echo "錯誤：請透過 --theme-src 指定包含 theme.txt 的 Tela 主題目錄。" >&2
    exit 1
  fi

  backup_state_once

  rm -rf "${THEME_DIR}"
  mkdir -p "${THEME_DIR}"
  cp -r "${THEME_SRC}/." "${THEME_DIR}/"

  prepare_baseline_jpeg "${WALLPAPER}" "${THEME_DIR}/background.jpg"
  chmod 0644 "${THEME_DIR}/background.jpg"

  upsert_grub_kv "GRUB_TIMEOUT_STYLE" "menu"
  upsert_grub_kv "GRUB_TIMEOUT" "3"
  upsert_grub_kv "GRUB_GFXMODE" "1920x1080"
  upsert_grub_kv "GRUB_THEME" "\"${THEME_DIR}/theme.txt\""

  update-grub
  echo "[OK] GRUB Tela Sunset 主題已生效："
  file "${THEME_DIR}/background.jpg"

  if [[ "${KEEP_PLYMOUTH}" == "false" ]]; then
    if [[ -f "${BGRT_PLYMOUTH}" ]]; then
      update-alternatives --set default.plymouth "${BGRT_PLYMOUTH}"
      update-initramfs -u
      echo "[OK] Plymouth 已切換為極簡暗黑 bgrt 並更新 initramfs。"
    else
      echo "提示：未偵測到 ${BGRT_PLYMOUTH}，保留目前 Plymouth 主題。"
    fi
  else
    echo "[SKIP] 已指定 --keep-plymouth，保留原開機動畫。"
  fi
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --wallpaper)
      WALLPAPER="${2:-}"
      shift 2
      ;;
    --theme-src)
      THEME_SRC="${2:-}"
      shift 2
      ;;
    --keep-plymouth)
      KEEP_PLYMOUTH=true
      shift
      ;;
    --restore)
      RESTORE_MODE=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "未知參數: $1" >&2
      usage
      exit 1
      ;;
  esac
done

require_root
if [[ "${RESTORE_MODE}" == "true" ]]; then
  do_restore
else
  do_apply
fi
```

</details>

---

## 第三環：GDM 登入介面無損改造（`update-alternatives` + 權限隔離）

### 1. 核心鐵律：為什麼絕不覆蓋系統套件裡的 `.gresource`？

網路上許多舊教學教你美化 Ubuntu 登入介面，一上來就是：

```bash
# ❌ 反面教材：千萬別這樣做！
sudo cp custom.gresource /usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource
```

這種暴力覆蓋存在兩個致命隱患：
1. **升級即失憶**：`/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource` 歸系統套件 `yaru-theme-gnome-shell` 管理，下一次日常 `apt upgrade` 就會靜默把它沖回原廠紫紅；
2. **改錯即黑畫面**：一旦你編進去的 CSS 語法出錯或資源清單漏了某個圖示，GDM 程序啟動失敗就只能切 TTY 靠重新安裝 deb 套件救火。

實際上，Ubuntu 早就為 GDM 預留了標準的 **`update-alternatives`** 切換通道（目標連結 `/usr/share/gnome-shell/gdm-theme.gresource`）。我們可以把客製化後的佈景主題編譯成完全獨立的 `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`，給它分配高於系統預設項的優先權。想還原時，一條 `update-alternatives --remove` 瞬間退回原廠 Yaru，零殘留、不怕升級覆蓋。

### 2. 無損改造三步法

#### 第一步：解包原 Yaru 資源、注入樣式並獨立編譯

GDM 樣式被打包在二進位的 GResource（GLib 二進位資源封存檔）中。我們用系統內建的 `gresource` 工具先把原版 `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource` 完整解包到暫存目錄，放入處理好的日落海島圖 `gdm-sunset-bg.jpg`，並在樣式表末尾追加 `#lockDialogGroup` 與 `.login-dialog` 霧面暗色規則：

```css
/* 附加至解包後的 GDM 主題樣式表末尾 */
#lockDialogGroup {
  background: #141720 url(resource:///org/gnome/shell/theme/gdm-sunset-bg.jpg);
  background-repeat: no-repeat;
  background-size: cover;
  background-position: center;
}

.login-dialog {
  background-color: rgba(20, 23, 32, 0.42);
}

.login-dialog .login-dialog-user-list-view,
.login-dialog .login-dialog-prompt-layout {
  background-color: rgba(24, 28, 38, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  padding: 20px 24px;
}

.login-dialog StEntry {
  background-color: rgba(16, 19, 27, 0.85);
  border: 1px solid rgba(153, 193, 241, 0.35);
  border-radius: 10px;
}
```

隨後自動產生包含所有原檔與 `gdm-sunset-bg.jpg` 的 `.gresource.xml` 清單，用 `glib-compile-resources`（屬於 `libglib2.0-dev-bin`）編譯為獨立目標檔 `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`。

#### 第二步：透過 `update-alternatives` 掛載並驗收

將編譯產物註冊為 `gdm-theme.gresource` 的高優先權候選項（優先權 **`50`**，高於 Yaru 的 **`15`** 與預設 GNOME Shell 主題的 **`10`**）：

```bash
sudo update-alternatives --install \
  /usr/share/gnome-shell/gdm-theme.gresource \
  gdm-theme.gresource \
  /usr/local/share/gnome-shell/gdm-sunset-theme.gresource 50
```

立刻用 `--display` 核驗掛載鏈路：

```bash
update-alternatives --display gdm-theme.gresource
```

實測驗收輸出應如下（明確看到自動模式指向 `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`，同時原廠 `15` 和 `10` 完好保留）：

```text
gdm-theme.gresource - 自動模式
  最佳連結版本為 /usr/local/share/gnome-shell/gdm-sunset-theme.gresource。
 連結目前指向 /usr/local/share/gnome-shell/gdm-sunset-theme.gresource
  連結 gdm-theme.gresource 指向 /usr/share/gnome-shell/gdm-theme.gresource
/usr/local/share/gnome-shell/gdm-sunset-theme.gresource - 優先權 50
/usr/share/gnome-shell/gnome-shell-theme.gresource - 優先權 10
/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource - 優先權 15
```

#### 第三步：權限隔離處理 + GDM 獨立 dconf 資料庫

做完 `.gresource` 之後，許多人會發現登入介面的游標變回預設大黑箭頭、字型也沒有變成 `Inter`。原因在於 **Linux 權限隔離**：GDM 運行在獨立的受限系統使用者 `gdm` 下，而 Ubuntu 預設將普通使用者家目錄 `/home/<user>` 權限收緊為 `750`，`gdm` 程序根本無權讀取 `~/.local/share/icons` 和 `~/.local/share/fonts` 裡的資源。

解決思路非常乾淨——把 GDM 需要的極簡字型與游標複製到系統公共唯讀目錄：
1. **游標主題**：將 `Bibata-Modern-Ice` 複製到 `/usr/share/icons/Bibata-Modern-Ice`；
2. **中英字型**：將 `Inter`（2 個可變字型：`Inter[opsz,wght].ttf`、`Inter-Italic[opsz,wght].ttf`）和 `HarmonyOS Sans SC`（`Light` / `Regular` / `Medium` / `Bold` 4 個字重）複製到 `/usr/local/share/fonts/gdm-ui/`，統一設為 `0644`/`0755` 權限後執行 `sudo fc-cache -fv` 重建系統快取；
3. **寫入 GDM 專屬 dconf 覆寫檔** `/etc/dconf/db/gdm.d/01-custom-theme`（直接貼出實測 6 行內容）：

```ini
[org/gnome/desktop/interface]
color-scheme='prefer-dark'
cursor-theme='Bibata-Modern-Ice'
font-name='Inter 10'
font-antialiasing='rgba'
font-hinting='slight'
```

確認 `/etc/dconf/profile/gdm` 已包含 `system-db:gdm` 後，執行 `sudo dconf update` 將文字片段編譯進 `/etc/dconf/db/gdm` 二進位資料庫即可生效。

### 3. 腳本工程小坑復盤：Bash `set -u` 撞上 `local` + `trap RETURN`

把上面整套 GDM 建置流程寫成自動化腳本時，我順手踩了一個非常隱蔽的 Bash 工程坑，值得單獨拿出來講透。

**踩坑現象**：腳本開頭按工程習慣開了嚴格模式 `set -euo pipefail`，在編譯 `.gresource` 的子函式裡，順手寫了一段看起來很優雅的暫存目錄自動清理：

```bash
# ❌ 踩坑寫法：函式結束後容易觸發 "workdir: 未綁定的變數"
build_gresource() {
  local workdir
  workdir="$(mktemp -d)"
  trap 'rm -rf "$workdir"' RETURN
  # ... 解包、注入樣式、編譯 ...
}

build_gresource && install_alternative && update_gdm_dconf
```

實際一跑，`build_gresource` 自己明明成功編出了 `.gresource`，緊接著整個腳本卻在後續函式返回時突然報錯退出：

```text
./apply-gdm-theme.sh: line 42: workdir: 未綁定的變數
```

（英文 locale 下報錯為 `workdir: unbound variable`），直接把後面的 `&& install_alternative && update_gdm_dconf` 整條鏈式執行攔腰截斷！

**深層根因**：
1. Bash 的 `trap` 不是詞法閉包，而是**按觸發時刻的動態作用域求值**；
2. `trap '...' RETURN` 在整個 Shell 程序中只有一個全域槽位，而且**並不會在函式首次返回後自動清零**——當後續再呼叫其他函式或從外層 `source`/子函式返回時，註冊過的 `RETURN` trap 會被再次觸發；
3. 此時原先的 `local workdir` 早就脫離作用域被銷毀，在 `set -u`（`nounset`）開啟的情況下，Bash 重新展開 `"$workdir"` 直接判定為未繫結變數並強制終止腳本。

**徹底解法**：
- **首選方案（清晰零副作用）**：不要把 `RETURN` trap 綁定到函式內的 `local` 變數；改為**函式內顯式清理**，或宣告一個腳本級全域變數 `WORK_DIR=""` 配合程序級 `trap cleanup EXIT` 統一保底；
- **備選方案（如果堅持在區域用 `RETURN` trap）**：清理語句必須用防禦展開 `${workdir:-}`，並且緊跟 `trap - RETURN` 在首次觸發時主動卸載自己。

```bash
# ✅ 推薦寫法：腳本層級全域變數 + EXIT 保底，不踩 RETURN trap 作用域坑
WORK_DIR=""
cleanup() {
  if [[ -n "${WORK_DIR:-}" && -d "${WORK_DIR}" ]]; then
    rm -rf "${WORK_DIR}"
  fi
}
trap cleanup EXIT

build_gresource() {
  WORK_DIR="$(mktemp -d)"
  # ... 解包、注入樣式、編譯 ...
  rm -rf "${WORK_DIR}"
  WORK_DIR=""
}
```

### 4. 完整 GDM 無損部署與 `--restore` 還原腳本

下面給出已經實踐上述安全規範、脫敏可複用的 `apply-gdm-theme.sh` 完整腳本：

<details>
<summary>展開檢視完整 GDM 無損部署與 --restore 還原腳本</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

YARU_GRESOURCE="/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource"
CUSTOM_GRESOURCE="/usr/local/share/gnome-shell/gdm-sunset-theme.gresource"
ALT_LINK="/usr/share/gnome-shell/gdm-theme.gresource"
ALT_NAME="gdm-theme.gresource"
ALT_PRIORITY="50"

GDM_DCONF_PROFILE="/etc/dconf/profile/gdm"
GDM_DCONF_FILE="/etc/dconf/db/gdm.d/01-custom-theme"
GDM_FONT_DIR="/usr/local/share/fonts/gdm-ui"
SYS_ICON_DIR="/usr/share/icons/Bibata-Modern-Ice"

WALLPAPER=""
USER_HOME=""
RESTORE_MODE=false
WORK_DIR=""

cleanup() {
  if [[ -n "${WORK_DIR:-}" && -d "${WORK_DIR}" ]]; then
    rm -rf "${WORK_DIR}"
  fi
}
trap cleanup EXIT

usage() {
  cat <<'EOF'
用法:
  sudo ./apply-gdm-theme.sh --wallpaper <桌布路徑> [--user-home <使用者家目錄>]
  sudo ./apply-gdm-theme.sh --restore

說明:
  - 不修改任何系統套件內建的 .gresource 檔案；
  - 產物寫入 /usr/local/share/gnome-shell/gdm-sunset-theme.gresource，並透過 update-alternatives 掛載；
  - 自動複製 Bibata-Modern-Ice 游標與 Inter / HarmonyOS Sans SC 字型到系統唯讀目錄以解決 gdm 權限隔離。
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "錯誤：請使用 sudo 執行本腳本。" >&2
    exit 1
  fi
}

check_deps() {
  local cmd
  for cmd in gresource glib-compile-resources update-alternatives dconf fc-cache python3; do
    if ! command -v "${cmd}" >/dev/null 2>&1; then
      echo "缺少相依命令: ${cmd}（請先安裝 libglib2.0-dev-bin、dconf-cli、fontconfig、python3-pil）" >&2
      exit 1
    fi
  done
}

resolve_user_home() {
  if [[ -n "${USER_HOME}" ]]; then
    return
  fi
  if [[ -n "${SUDO_USER:-}" ]]; then
    USER_HOME="$(getent passwd "${SUDO_USER}" | cut -d: -f6)"
  else
    USER_HOME="${HOME}"
  fi
}

prepare_gdm_wallpaper() {
  local src="$1"
  local dst="$2"
  python3 - "$src" "$dst" <<'PY'
import sys
from PIL import Image, ImageEnhance, ImageOps

src, dst = sys.argv[1], sys.argv[2]
with Image.open(src) as img:
    img = img.convert("RGB")
    resample = getattr(Image, "Resampling", Image).LANCZOS
    fitted = ImageOps.fit(img, (1920, 1080), method=resample, centering=(0.5, 0.5))
    darkened = ImageEnhance.Brightness(fitted).enhance(0.78)
    darkened.save(dst, format="JPEG", quality=90, optimize=True, progressive=False)
PY
}

build_gresource() {
  if [[ ! -f "${YARU_GRESOURCE}" ]]; then
    echo "錯誤：找不到基礎 Yaru 資源檔案 ${YARU_GRESOURCE}" >&2
    exit 1
  fi

  WORK_DIR="$(mktemp -d)"
  local theme_root="${WORK_DIR}/theme"
  mkdir -p "${theme_root}"

  while IFS= read -r res_path; do
    local rel_path="${res_path#/org/gnome/shell/theme/}"
    mkdir -p "${theme_root}/$(dirname "${rel_path}")"
    gresource extract "${YARU_GRESOURCE}" "${res_path}" > "${theme_root}/${rel_path}"
  done < <(gresource list "${YARU_GRESOURCE}")

  prepare_gdm_wallpaper "${WALLPAPER}" "${theme_root}/gdm-sunset-bg.jpg"

  local css_patch
  css_patch="$(cat <<'CSS'

/* === Sunset Dark Frosted Glass GDM Patch === */
#lockDialogGroup {
  background: #141720 url(resource:///org/gnome/shell/theme/gdm-sunset-bg.jpg);
  background-repeat: no-repeat;
  background-size: cover;
  background-position: center;
}

.login-dialog {
  background-color: rgba(20, 23, 32, 0.42);
}

.login-dialog .login-dialog-user-list-view,
.login-dialog .login-dialog-prompt-layout {
  background-color: rgba(24, 28, 38, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  padding: 20px 24px;
}

.login-dialog StEntry {
  background-color: rgba(16, 19, 27, 0.85);
  border: 1px solid rgba(153, 193, 241, 0.35);
  border-radius: 10px;
}
CSS
)"

  local target_css
  for target_css in gdm.css gdm3.css gnome-shell.css gnome-shell-dark.css; do
    if [[ -f "${theme_root}/${target_css}" ]]; then
      printf '%s\n' "${css_patch}" >> "${theme_root}/${target_css}"
    fi
  done

  local xml_file="${theme_root}/gdm-sunset-theme.gresource.xml"
  {
    echo '<?xml version="1.0" encoding="UTF-8"?>'
    echo '<gresources>'
    echo '  <gresource prefix="/org/gnome/shell/theme">'
    (cd "${theme_root}" && find . -type f ! -name "gdm-sunset-theme.gresource.xml" | sed 's|^\./||' | sort) | while IFS= read -r f; do
      printf '    <file>%s</file>\n' "${f}"
    done
    echo '  </gresource>'
    echo '</gresources>'
  } > "${xml_file}"

  mkdir -p "$(dirname "${CUSTOM_GRESOURCE}")"
  glib-compile-resources \
    --sourcedir="${theme_root}" \
    --target="${CUSTOM_GRESOURCE}" \
    "${xml_file}"
  chmod 0644 "${CUSTOM_GRESOURCE}"

  rm -rf "${WORK_DIR}"
  WORK_DIR=""
}

sync_gdm_assets() {
  resolve_user_home

  # 1. 同步游標主題到系統目錄，突破 gdm 對 /home/<user> 的存取限制
  local src_cursor=""
  if [[ -d "${USER_HOME}/.local/share/icons/Bibata-Modern-Ice" ]]; then
    src_cursor="${USER_HOME}/.local/share/icons/Bibata-Modern-Ice"
  elif [[ -d "${USER_HOME}/.icons/Bibata-Modern-Ice" ]]; then
    src_cursor="${USER_HOME}/.icons/Bibata-Modern-Ice"
  fi
  if [[ -n "${src_cursor}" ]]; then
    rm -rf "${SYS_ICON_DIR}"
    cp -r "${src_cursor}" "${SYS_ICON_DIR}"
    chmod -R a+rX "${SYS_ICON_DIR}"
  fi

  # 2. 同步 Inter (2 個可變字型) 與 HarmonyOS Sans SC (4 字重) 到系統字型目錄
  local src_fonts="${USER_HOME}/.local/share/fonts"
  if [[ -d "${src_fonts}" ]]; then
    mkdir -p "${GDM_FONT_DIR}"
    find "${src_fonts}" -type f \( \
      -name 'Inter[[]opsz,wght[]].ttf' -o \
      -name 'Inter-Italic[[]opsz,wght[]].ttf' -o \
      -name 'HarmonyOS_Sans_SC_Light.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Regular.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Medium.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Bold.ttf' \
    \) -exec cp -f {} "${GDM_FONT_DIR}/" \;
    chmod -R a+rX "${GDM_FONT_DIR}"
    fc-cache -fv >/dev/null
  fi
}

apply_gdm_dconf() {
  mkdir -p "$(dirname "${GDM_DCONF_PROFILE}")" "$(dirname "${GDM_DCONF_FILE}")"
  if [[ ! -f "${GDM_DCONF_PROFILE}" ]]; then
    cat > "${GDM_DCONF_PROFILE}" <<'EOF'
user-db:user
system-db:gdm
file-db:/usr/share/gdm/greeter-dconf-defaults
EOF
  fi

  cat > "${GDM_DCONF_FILE}" <<'EOF'
[org/gnome/desktop/interface]
color-scheme='prefer-dark'
cursor-theme='Bibata-Modern-Ice'
font-name='Inter 10'
font-antialiasing='rgba'
font-hinting='slight'
EOF
  chmod 0644 "${GDM_DCONF_FILE}"
  dconf update
}

do_apply() {
  if [[ -z "${WALLPAPER}" || ! -f "${WALLPAPER}" ]]; then
    echo "錯誤：請透過 --wallpaper 指定有效的桌布檔案。" >&2
    exit 1
  fi

  check_deps
  build_gresource
  update-alternatives --install "${ALT_LINK}" "${ALT_NAME}" "${CUSTOM_GRESOURCE}" "${ALT_PRIORITY}"
  update-alternatives --auto "${ALT_NAME}"
  sync_gdm_assets
  apply_gdm_dconf

  echo "[OK] GDM 無損日落磨砂主題已部署完成："
  update-alternatives --display "${ALT_NAME}"
}

do_restore() {
  if [[ -e "${CUSTOM_GRESOURCE}" ]]; then
    update-alternatives --remove "${ALT_NAME}" "${CUSTOM_GRESOURCE}" || true
    rm -f "${CUSTOM_GRESOURCE}"
  fi
  update-alternatives --auto "${ALT_NAME}" || true

  rm -f "${GDM_DCONF_FILE}"
  dconf update

  if [[ -d "${GDM_FONT_DIR}" ]]; then
    rm -rf "${GDM_FONT_DIR}"
    fc-cache -fv >/dev/null
  fi

  echo "[OK] GDM 已無損回滾至系統預設 Yaru 主題："
  update-alternatives --display "${ALT_NAME}" || true
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --wallpaper)
      WALLPAPER="${2:-}"
      shift 2
      ;;
    --user-home)
      USER_HOME="${2:-}"
      shift 2
      ;;
    --restore)
      RESTORE_MODE=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "未知參數: $1" >&2
      usage
      exit 1
      ;;
  esac
done

require_root
if [[ "${RESTORE_MODE}" == "true" ]]; then
  do_restore
else
  do_apply
fi
```

</details>

![GDM 霧面暗色日落登入介面效果（基於本機 gdm-sunset-theme.gresource 背景與 CSS 還原）](/img/ubuntu-gnome/04-gdm-login-frosted.webp)

---

## 第四環：使用者態鎖定畫面無縫銜接

改完 GDM 之後，日常按 `Super+L` 鎖定畫面時還有一個容易忽略的細節：**GDM 登入介面**只在開機和登出時由 `gdm` 系統使用者拉起；而日常離開座位觸發的**鎖定畫面**運行在你目前登入使用者的 GNOME Shell 程序裡。

為了讓日常鎖定畫面與桌面桌布、GDM 登入框保持完全一致的藍紫暮色霧面氛圍，我們用兩條配合搞定最後一環：

1. **綁定鎖定畫面背景擴充功能 `unlockDialogBackground`**（`dconf` 路徑 `/org/gnome/shell/extensions/unlock-dialog-background/`），將明暗兩套 URI 均指向同源的日落海島夜色圖（注意把指令中的 `/home/<user>` 替換為你自己的 `$HOME` 絕對路徑）：

```bash
dconf write /org/gnome/shell/extensions/unlock-dialog-background/picture-uri \
  "'file:///home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg'"

dconf write /org/gnome/shell/extensions/unlock-dialog-background/picture-uri-dark \
  "'file:///home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg'"
```

2. **核對第 1 篇已經開啟的 `Blur my Shell` 鎖定畫面模糊**：

```bash
dconf write /org/gnome/shell/extensions/blur-my-shell/lockscreen/blur true
```

寫完立刻驗收兩處 `dconf` 狀態：

```bash
dconf dump /org/gnome/shell/extensions/unlock-dialog-background/
dconf dump /org/gnome/shell/extensions/blur-my-shell/lockscreen/
```

按下 `Super+L` 試一下：桌面平滑淡入同源日落海島的柔和毛玻璃鎖定畫面，輸完密碼瞬間還原清晰桌面，從電源鍵到日常鎖定畫面的視覺閉環至此全部閉合。

![使用者態鎖定畫面毛玻璃銜接效果（基於本機 twilight-island-sea.jpg 與 Blur my Shell 高斯模糊還原）](/img/ubuntu-gnome/04-lockscreen-blur.webp)

---

## 全系列收尾：全域還原速查矩陣 & 雙機復刻總檢表

整套 4 篇工程做下來，涉及桌面、字型、輸入法、終端機、Qt5、瀏覽器和開機引導登入層。為了讓你在任何時候都能「想撤哪層撤哪層，換新機器 10 分鐘復刻完」，最後奉上兩張壓箱底的工程總表。

### 1. 全鏈路分層一鍵還原速查表

| 層級 | 涉及元件與改動路徑 | 一鍵還原方式 | 還原後生效方式 |
| :--- | :--- | :--- | :--- |
| **1. 桌面 / GTK / dconf** | `Fluent-round-Dark`、`Colloid-Dark`、`Blur my Shell`、`~/.config/gtk-3.0/gtk.css`、`~/.config/gtk-4.0/gtk.css` | 執行第 1 篇備份目錄中的 `~/.local/share/desktop-theme-backup-<timestamp>/restore.sh` | `nautilus -q` + 登出重新登入 |
| **2. 字型 / fontconfig / 輸入法 / 快捷鍵** | `~/.config/fontconfig/fonts.conf`、`~/.config/fcitx5/`、`show-desktop` 快捷鍵 | 移走 `fonts.conf` 並執行 `fc-cache -fv`；還原 `~/.config/fcitx5/` 備份後執行 `fcitx5-remote -r`；`gsettings reset org.gnome.desktop.wm.keybindings show-desktop` | 立即生效（應用程式重開即回預設字型） |
| **3. 終端機 CLI / Qt5 / 編輯器** | `eza` / `bat` / `btop` / `fastfetch`、`QT_QPA_PLATFORMTHEME=qt5ct`、`~/.config/qt5ct/`、VS Code & Cursor `settings.json` | 註解 `.zshrc` 中的 CLI alias 與 `QT_QPA_PLATFORMTHEME`，移走 `~/.config/qt5ct/`，還原編輯器 `settings.json` 備份 | 新開終端機 / 重新啟動對應應用程式 |
| **4. Chrome 暗色一體化** | `~/.config/google-chrome/Default/Preferences` | 關閉所有 Chrome 程序後執行 `./apply-chrome-theme.sh --restore` | 重新開啟 Chrome |
| **5. GDM 登入介面** | `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`、`/etc/dconf/db/gdm.d/01-custom-theme`、`/usr/local/share/fonts/gdm-ui/` | 執行 `sudo ./apply-gdm-theme.sh --restore`（移除 alternatives 註冊與 dconf 覆寫並重建快取） | 下次登出或重新啟動 GDM |
| **6. GRUB / Plymouth** | `/etc/default/grub`、`/boot/grub/themes/tela-sunset/`、`default.plymouth` | 執行 `sudo ./apply-boot-theme.sh --restore`（自動恢復 `/etc/default/grub`、Plymouth 並重跑 `update-grub` 與 `update-initramfs -u`） | 下次重新開機生效 |

### 2. 雙機（Ubuntu 22.04 LTS / 24.04 LTS）驗收總檢指令清單

無論你在 **Ubuntu 22.04.5 LTS（GNOME 42.9 + Blur my Shell v47 + GTK3 Nautilus）** 還是 **Ubuntu 24.04.5 LTS（GNOME 46.0 + Blur my Shell v78 + GTK4 Nautilus）** 上復刻完本系列，跑一遍下面這段唯讀驗收清單，所有核心狀態一目了然：

```bash
# 1. 桌面外觀、游標與字型 gsettings 基線
gsettings get org.gnome.desktop.interface gtk-theme
gsettings get org.gnome.desktop.interface icon-theme
gsettings get org.gnome.desktop.interface cursor-theme
gsettings get org.gnome.desktop.interface font-name
gsettings get org.gnome.desktop.interface monospace-font-name
gsettings get org.gnome.desktop.wm.keybindings show-desktop

# 2. fontconfig 強綁定與彩色 Emoji 保留驗收（確認 Inter + HarmonyOS Sans SC 與 Sarasa 排首位，Noto Color Emoji 維持 embeddedbitmap=True）
fc-match -s sans-serif | head -n 6
fc-match -s monospace | head -n 6
fc-match -s "Inter:lang=zh-cn" | head -n 5
fc-match -v "Noto Color Emoji" | grep -E 'color:|embeddedbitmap:'

# 3. GTK / Qt5 一體化驗收儀表板
fastfetch

# 4. 鎖定畫面擴充功能與鎖定畫面模糊狀態
dconf dump /org/gnome/shell/extensions/unlock-dialog-background/
dconf dump /org/gnome/shell/extensions/blur-my-shell/lockscreen/

# 5. GDM 無損掛載與獨立 dconf 驗收
update-alternatives --display gdm-theme.gresource
cat /etc/dconf/db/gdm.d/01-custom-theme

# 6. GRUB 主題、Baseline JPEG 編碼與 Plymouth 驗收
grep -E '^GRUB_(TIMEOUT_STYLE|TIMEOUT|GFXMODE|THEME)=' /etc/default/grub
file /boot/grub/themes/tela-sunset/background.jpg
update-alternatives --display default.plymouth | head -n 5
```

> 💡 **跨版本復刻備忘**：同步 22.04 與 24.04 兩台機器時，字型、圖示、`fontconfig`、輸入法、終端機 CLI、`qt5ct`、Chrome、GRUB/Plymouth 與 GDM 方案可以完全複用；唯獨兩處需要按系統版本微調：
> - **Nautilus 實底覆寫路徑**：22.04 改 `~/.config/gtk-3.0/gtk.css`，24.04 改 `~/.config/gtk-4.0/gtk.css`（透過 `@import` 包裝原主題避免破壞符號連結）；
> - **Blur my Shell 參數**：22.04（v47）用 `opacity=190` / `brightness=1.0` / `hacks-level=3`（GNOME 42 X11 + 獨顯徹底防直條偽影，輕薄筆電按需用 `2`），24.04（v78）用 `opacity=205` / `pipeline_default` `brightness=0.6` 並關閉 `dynamic-opacity`。

到這裡，從按下電源鍵看到調暗的 Tela 日落 GRUB 選單，到極簡 `bgrt` 載入動畫、暗色霧面 GDM 登入框，再到白天暖海面／夜晚藍紫暮色無縫切換的毛玻璃桌面與跨生態應用堆疊，整條 Ubuntu GNOME 工程級美化鏈路就算徹底閉環了。

> **終端機開發套件延伸**：如果你日常還需要在終端機裡用 Vim 寫 C/C++ 或預覽 Markdown，可以繼續閱讀本專欄第 6 篇 👉 [Ubuntu vimplus 安裝設定指南](/zh-tw/2026/04/01/linux-tools/vimplus-setup/)（基於 `vimplus` + `coc.nvim` + `clangd` 與 `glow` 建置輕量終端機 IDE）。

---

## 系列導覽

| 篇序 | 文章標題 | 核心內容 |
| :-: | :--- | :--- |
| `#0` | [Ubuntu 開發工作站建置實戰 · 目錄](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 全鏈路架構藍圖、審美基調與雙機工程基線 |
| `#1` | [Ubuntu 22.04 GNOME 桌面環境設定指南](/zh-tw/2026/04/02/linux-tools/gnome-setup/) | 基礎外掛、擴充功能管理員與初始桌面環境建置 |
| `#2` | [Ubuntu GNOME 暗色霧面玻璃桌面框架與雙檔案管理員透明度統一排錯（22.04 / 24.04）](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + 動態桌布、Blur my Shell 調校與 Nautilus/Nemo 排錯 |
| `#3` | [Ubuntu 字型渲染、fontconfig 強綁定、fcitx5 美化與快捷鍵排錯實錄](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa、強綁定覆寫與 Chrome Ctrl+C / Win+D 修復 |
| `#4` | [告別跨框架割裂：終端機 CLI 套件、Qt5、VS Code/Cursor 與 Chrome 暗色一體化](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch、qt5ct 融合配色、編輯器與 Chrome 無損腳本 |
| **`#5`** | **[從電源鍵到鎖定畫面全鏈路閉環：GRUB、Plymouth、GDM 無損美化與一鍵還原](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/)**（目前篇） | **GRUB progressive JPEG 排錯、Plymouth bgrt、GDM 無損改造、鎖定畫面銜接與全域還原矩陣** |
| `#6` | [Ubuntu vimplus 安裝設定指南](/zh-tw/2026/04/01/linux-tools/vimplus-setup/) | 終端機開發套件：vimplus + coc.nvim + clangd 與 Markdown 預覽 |
| `#7` | [不遷 Neovim：零侵入將經典 Vim 9 + vimplus 改造成現代暗色毛玻璃編輯器](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透底、圓角實底浮窗、膠囊狀態列與大檔案防卡死 |
| `#8` | [Ubuntu 常用開發軟體全鏈路美化與效率對齊：VS Code / Cursor / tmux / Git Delta / fzf / Typora 一站式實戰](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 精修、零外掛 tmux 膠囊狀態列、delta/fzf/fd/zoxide 效率鏈與 Typora/Guake/gedit 收尾 |
