---
title: "電源オンからロック画面までのフルループ：GRUB・Plymouth・GDM の非破壊カスタマイズとワンコマンド・ロールバック"
date: 2026-12-03 18:40:00
updated: 2026-12-03 22:05:00
tags:
  - Linux 環境
categories:
  - Linux ツール
series: ubuntu-gnome
series_index: 5
description: "起動からロック画面までの最後のピースを完成させる実践ガイド：GRUB Tela 日没テーマと progressive JPEG 描画の落とし穴解消、Plymouth bgrt ダーク起動、GDM の update-alternatives 非破壊カスタマイズ、Bash trap RETURN の罠の解説、ロック画面のシームレス統合、全体ワンコマンド・ロールバック早見表まで網羅します。"
cover: /img/ubuntu-gnome/04-boot-loop-cover.webp
---

これまでの記事で、ログイン後のデスクトップ体験は 99% 磨き上げました。デスクトップのダークすりガラス調、2 つのファイルマネージャーの透明度統一、欧文・CJK 混在フォントとインプットメソッド、そしてターミナル／Qt5／エディタ／Chrome まで、すべてを同じダークすりガラス調のビジュアル基盤に揃えています。しかし、PC を再起動したり `Super+L` でロック画面に入ったりした瞬間、一気に違和感へ引き戻されます——真っ黒な文字だけの GRUB メニュー、脈絡のない標準スプラッシュ画面、見慣れた Ubuntu 紫色の GDM ログイン画面、そしてブラーの繋がりがない無骨なロック画面です。

ユーザー空間のカスタマイズなら、失敗してもテーマを戻すか `~/.config` を復元するだけで済みます。一方、ブートローダーやディスプレイマネージャーに手を入れる場合は話が別です。設定ミスひとつで画面が真っ暗になったり、グラフィカルなログイン画面へ入れなくなったりする恐れがあります。そこで本記事では、システムレベルのカスタマイズにおける最優先の鉄則を掲げます——**システムパッケージ管理下の元ファイルは一切直接上書きせず、すべての変更を公式の拡張機構または独立パス経由で行い、さらに全項目に初期状態へ戻せる `--restore` ワンコマンド・ロールバックを組み込むこと**です。

<!-- more -->

---

## フルループ起動・ロールバックアーキテクチャ

電源ボタンを押してから日常のロック／ロック解除に至るまで、Linux デスクトップは **GRUB ブートメニュー → Plymouth カーネル起動画面 → GDM システムログイン画面 → GNOME ユーザーデスクトップ → ユーザー空間ロック画面** の 5 段階を順番に経由します。

全工程にわたって同じ青紫の夕暮れの海と島のダークトーンを維持しつつ、システム破損リスクを最小限に抑えるため、本記事では「レイヤーごとの非破壊オーバーレイ + 独立したロールバック導線」というアーキテクチャを採用します。

{% mermaid %}
flowchart LR
    G["GRUB (Tela Sunset)"] --> P["Plymouth (bgrt ダーク起動)"]
    P --> GDM["GDM (update-alternatives 独立 gresource)"]
    GDM --> D["GNOME Desktop (Fluent + Blur)"]
    D --> L["ロック画面 (unlockDialogBackground)"]
    L --> D

    RB1["ロールバック: apply-boot-theme.sh --restore"] -.-> G
    RB1 -.-> P
    RB2["ロールバック: apply-gdm-theme.sh --restore"] -.-> GDM
    RB3["ロールバック: restore.sh と dconf reset"] -.-> D
    RB3 -.-> L
{% endmermaid %}

ご覧のとおり、各レイヤーの責務境界は非常に明確です。
- **ブート層（GRUB + Plymouth）**：`apply-boot-theme.sh` で一元管理します。変更前に初期状態を自動バックアップし、元のアニメーションを維持する `--keep-plymouth` や、完全復元する `--restore` に対応します。
- **システムログイン層（GDM）**：独立した `.gresource` ファイルをビルドして `/usr/local/share/gnome-shell/` に配置し、Ubuntu 標準の `update-alternatives` 機構でマウントします。パッケージ管理下の元ファイルには一切触れません。
- **ユーザーセッション層（デスクトップ + ロック画面）**：すべて `$HOME` とユーザー `dconf` 内で完結するため、第 2 回で用意した `restore.sh` と `dconf` バックアップで瞬時に復元できます。

それでは各段階の実践手順と実機で踏んだ落とし穴を順に解説していきます。

---

## 第 1 段階：GRUB ブートメニューのカスタマイズと Progressive JPEG 描画の落とし穴

### 1. テーマ選定とディレクトリ分離

GRUB テーマには、`Fluent` や `Colloid` と同じ作者による `vinceliuice/grub2-themes` の **Tela（1080p）** を採用しました。中央揃えのすっきりしたリストとフラットな OS アイコンが落ち着いた印象を与えます。システム標準ディレクトリと混ざらないよう、独立した `/boot/grub/themes/tela-sunset/` へ展開し、背景画像をデスクトップと同じ夕暮れの海と島の夜色壁紙 `twilight-island-sea.jpg` に差し替えます。

```bash
git clone --depth=1 https://github.com/vinceliuice/grub2-themes.git /tmp/grub2-themes
sudo mkdir -p /boot/grub/themes/tela-sunset
sudo cp -r /tmp/grub2-themes/common/* /boot/grub/themes/tela-sunset/
sudo cp -r /tmp/grub2-themes/config/theme-1080p.txt /boot/grub/themes/tela-sunset/theme.txt
sudo cp -r /tmp/grub2-themes/assets/assets-color/icons-1080p /boot/grub/themes/tela-sunset/icons
sudo cp -r /tmp/grub2-themes/assets/assets-select/select-1080p/* /boot/grub/themes/tela-sunset/
```

### 2. 必ず踏む落とし穴：元画像をそのまま GRUB に渡すと真っ黒になる理由

`~/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg` をそのまま `/boot/grub/themes/tela-sunset/background.jpg` にコピーすれば簡単そうに見えますが、実機検証ではそのまま落とし穴にハマります。

1. **元画像のサイズが 11 MB もある**：GRUB はカーネルがハードウェアアクセラレーションを引き継ぐ前のブート段階で動作します。CPU シングルスレッドのソフトウェアデコードで 11 MB の高解像度画像を読み込むとメニュー表示が遅くなるだけでなく、フレームバッファにも負担がかかります。
2. **さらに致命的な根本原因——Progressive JPEG（プログレッシブ方式）**：Web 表示向けに作られた高解像度写真壁紙の多くは、段階的に描画されるプログレッシブ JPEG（`SOF2` ヘッダ）でエンコードされています。一方、GRUB 内蔵の軽量デコーダー（`jpeg` モジュール）が確実に扱えるのは標準の **Baseline JPEG（`SOF0`）** だけです。プログレッシブ JPEG に当たるとデコードに失敗し、真っ黒な背景にメニュー文字だけが浮いたり、テーマ背景ごと表示されなくなったりします。

`file` コマンドを使えば一目で確認できます。

```bash
file ~/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg
# 出力に "progressive" が含まれる場合、そのまま GRUB に渡すと高確率でブラックアウトする
```

### 3. Python Pillow による前処理：トリミング + 輝度調整 + 強制 Baseline 出力

最も確実な方法は、Python の Pillow（`PIL`）を使って壁紙を次の 3 ステップで前処理することです。
- **`1920x1080` へアスペクト比維持の中央トリミング**：`GRUB_GFXMODE=1920x1080` とぴったり一致させ、GRUB 起動時の低品質なリサイズを防ぎます。
- **輝度を `0.78` 倍に少し落とす**：`ImageEnhance.Brightness(...).enhance(0.78)` でハイライトを抑えることで、夕暮れの海と島の陰影を残しつつ、GRUB の白い起動項目テキストをくっきり見やすくします。
- **`progressive=False` を明示して Baseline JPEG として保存**：実測で元画像の **11 MB** が約 **246 KB** まで軽量化され、コールドブートでも一瞬で描画されます。

```python
#!/usr/bin/env python3
"""高解像度壁紙を GRUB が安全に読み込める 1080p Baseline JPEG へ前処理する。"""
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
            progressive=False,      # 重要：Baseline JPEG を強制し、GRUB デコード時の暗転を回避
            subsampling="4:2:0",
        )

if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("使い方: prepare_grub_bg.py <元壁紙> <出力パス>")
    prepare_grub_background(sys.argv[1], sys.argv[2])
```

変換が終わったら、エンコード形式とファイルサイズを確認しておきます。

```bash
file /boot/grub/themes/tela-sunset/background.jpg
ls -lh /boot/grub/themes/tela-sunset/background.jpg
```

出力に `baseline` が含まれ、ファイルサイズが **246 KB** 前後になっていれば合格です。

### 4. `/etc/default/grub` の実測設定

続いて `/etc/default/grub` で次の 4 つの主要パラメータを設定します（シングル OS 環境で Ubuntu がデフォルトでメニューを隠してしまう挙動を防ぎ、1080p のグラフィカルフレームバッファ解像度を固定します）。

```ini
GRUB_TIMEOUT_STYLE=menu
GRUB_TIMEOUT=3
GRUB_GFXMODE=1920x1080
GRUB_THEME="/boot/grub/themes/tela-sunset/theme.txt"
```

保存後は必ず `sudo update-grub` を実行して `/boot/grub/grub.cfg` を再生成しないと反映されません。

![GRUB Tela 1080p 夕暮れの海と島テーマの表示イメージ（実機の /boot/grub/themes/tela-sunset/ の実アセットとレイアウトを再現）](/img/ubuntu-gnome/04-grub-tela-sunset.webp)

---

## 第 2 段階：Plymouth のミニマルダーク起動アニメーション＆`apply-boot-theme.sh`

GRUB のカウントダウンが終わってカーネル初期化へ進むと、画面制御は **Plymouth**（Linux 起動時のグラフィカル・スプラッシュサービス）へ引き継がれます。

派手だがフレーム落ちしやすいサードパーティ製テーマを作り込むよりも、実測で最も飽きが来ず非侵襲だったのはシステム標準の **`bgrt`** テーマでした。マザーボードの UEFI ACPI BGRT（Boot Graphics Resource Table）に埋め込まれたメーカーロゴをそのまま活かし、下部にシンプルなダーク系スピナーだけを表示します。純黒の背景が、前段のダーク GRUB や後段のダーク GDM とごく自然に繋がります。

手動で切り替えるだけなら次の 2 コマンドで完了します。

```bash
sudo update-alternatives --set default.plymouth /usr/share/plymouth/themes/bgrt/bgrt.plymouth
sudo update-initramfs -u
```

さらに、GRUB 壁紙の前処理、`/etc/default/grub` のべき等な書き換え、Plymouth の切り替え、バックアップとロールバックを一括でエンジニアリング化するため、`apply-boot-theme.sh` スクリプトにまとめました。
- **初回実行時の自動スナップショット**：元の `/etc/default/grub` と `default.plymouth` の参照先を `/var/backups/ubuntu-gnome-boot-theme/` に保存します。再実行しても初回の初期状態スナップショットは上書きしません。
- **`--keep-plymouth` スイッチ**：既存の起動アニメーションを維持したい場合や、UEFI BGRT ロゴを持たない環境では、このフラグを付けることで initramfs に触れずに GRUB だけを更新できます。
- **`--restore` ワンコマンド・ロールバック**：`/etc/default/grub` を復元し、カスタムテーマディレクトリを削除し、元の Plymouth 選択肢を戻したうえで、`update-grub` と `update-initramfs -u` を自動実行します。

<details>
<summary>完全な apply-boot-theme.sh を展開して表示（--keep-plymouth および --restore 対応）</summary>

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
使い方:
  sudo ./apply-boot-theme.sh --wallpaper <壁紙パス> --theme-src <telaテーマディレクトリ> [--keep-plymouth]
  sudo ./apply-boot-theme.sh --restore

オプション:
  --wallpaper <path>   元のサンセット壁紙パス（自動で暗調化し 1080p baseline JPEG へ変換）
  --theme-src <dir>    準備済みの Tela 1080p テーマディレクトリ（theme.txt、icons/ 等を含む）
  --keep-plymouth      GRUB のみ設定し、現在の Plymouth 起動画面は変更しない
  --restore            GRUB と Plymouth を変更前の状態へ一括ロールバック
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "エラー：このスクリプトは sudo で実行してください。" >&2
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
    echo "バックアップファイル ${BACKUP_DIR}/grub.orig が見つからないため、GRUB の復元をスキップします。" >&2
  else
    cp -a "${BACKUP_DIR}/grub.orig" "${GRUB_DEFAULT}"
    rm -rf "${THEME_DIR}"
    update-grub
    echo "[OK] GRUB をバックアップ状態へ復元しました。"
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
    echo "[OK] Plymouth と initramfs を復元しました。"
  fi
}

do_apply() {
  if [[ -z "${WALLPAPER}" || ! -f "${WALLPAPER}" ]]; then
    echo "エラー：--wallpaper で有効な壁紙ファイルを指定してください。" >&2
    exit 1
  fi
  if [[ -z "${THEME_SRC}" || ! -f "${THEME_SRC}/theme.txt" ]]; then
    echo "エラー：--theme-src で theme.txt を含む Tela テーマディレクトリを指定してください。" >&2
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
  echo "[OK] GRUB Tela Sunset テーマを適用しました："
  file "${THEME_DIR}/background.jpg"

  if [[ "${KEEP_PLYMOUTH}" == "false" ]]; then
    if [[ -f "${BGRT_PLYMOUTH}" ]]; then
      update-alternatives --set default.plymouth "${BGRT_PLYMOUTH}"
      update-initramfs -u
      echo "[OK] Plymouth をミニマルダークな bgrt へ切り替え、initramfs を更新しました。"
    else
      echo "案内：${BGRT_PLYMOUTH} が見つからないため、現在の Plymouth テーマを維持します。"
    fi
  else
    echo "[SKIP] --keep-plymouth が指定されているため、元の起動画面を維持します。"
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
      echo "不明な引数: $1" >&2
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

## 第 3 段階：GDM ログイン画面の非破壊カスタマイズ（`update-alternatives` + 権限分離）

### 1. 最重要ルール：システムパッケージの `.gresource` を上書きしてはいけない理由

Web 上の古いカスタマイズ記事の多くは、いきなり次のようなコマンドを紹介しています。

```bash
# ❌ アンチパターン：絶対にこう書いてはいけない！
sudo cp custom.gresource /usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource
```

このような直接上書きには 2 つの致命的なリスクがあります。
1. **アップデートで消滅する**：`/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource` はシステムパッケージ `yaru-theme-gnome-shell` の管理対象であり、次回の `apt upgrade` で静かに初期状態の紫色へ戻されてしまいます。
2. **記述ミス一発で黒画面になる**：埋め込んだ CSS に構文エラーがあったり、リソース一覧からアイコンが 1 つ抜け落ちたりしただけで GDM が起動できなくなり、TTY へ切り替えて deb パッケージを再インストールする羽目になります。

実は Ubuntu には、GDM テーマを切り替えるための標準的な **`update-alternatives`** 機構（シンボリックリンク先：`/usr/share/gnome-shell/gdm-theme.gresource`）が最初から用意されています。カスタムテーマを独立ファイル `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource` としてビルドし、システム標準項目より高い優先度で登録すれば、OS 更新の影響を受けず、戻したくなったら `update-alternatives --remove` 一発で純正 Yaru へ無傷で復元できます。

### 2. 非破壊カスタマイズの 3 ステップ

#### ステップ 1：純正 Yaru リソースを展開し、スタイルを追記して独立ビルドする

GDM のスタイルはバイナリ形式の GResource（GLib バイナリリソースアーカイブ）にまとめられています。システム付属の `gresource` コマンドで純正 `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource` を一時ディレクトリへすべて展開し、加工済みの夕暮れの海と島画像 `gdm-sunset-bg.jpg` を配置したうえで、スタイルシート末尾に `#lockDialogGroup` と `.login-dialog` 向けのダークすりガラス調ルールを追記します。

```css
/* 展開後の GDM テーマスタイルシート末尾に追記 */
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

その後、元の全ファイルと `gdm-sunset-bg.jpg` を列挙した `.gresource.xml` マニフェストを自動生成し、`glib-compile-resources`（`libglib2.0-dev-bin` パッケージに含まれる）で独立ファイル `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource` へコンパイルします。

#### ステップ 2：`update-alternatives` でマウントして検証する

ビルドした成果物を `gdm-theme.gresource` の高優先度候補（優先度 **`50`**、Yaru の **`15`** や標準 GNOME Shell テーマの **`10`** より上位）として登録します。

```bash
sudo update-alternatives --install \
  /usr/share/gnome-shell/gdm-theme.gresource \
  gdm-theme.gresource \
  /usr/local/share/gnome-shell/gdm-sunset-theme.gresource 50
```

すぐに `--display` でリンク構成を確認します。

```bash
update-alternatives --display gdm-theme.gresource
```

実機での検証出力は次のようになります（自動モードで `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource` が選ばれ、純正の優先度 `15` と `10` もそのまま温存されていることが確認できます）。

```text
gdm-theme.gresource - 自動モード
  リンクの最適バージョンは /usr/local/share/gnome-shell/gdm-sunset-theme.gresource です。
 リンクは現在 /usr/local/share/gnome-shell/gdm-sunset-theme.gresource を指しています
  リンク gdm-theme.gresource は /usr/share/gnome-shell/gdm-theme.gresource を指しています
/usr/local/share/gnome-shell/gdm-sunset-theme.gresource - 優先度 50
/usr/share/gnome-shell/gnome-shell-theme.gresource - 優先度 10
/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource - 優先度 15
```

#### ステップ 3：権限分離の解消 + GDM 専用の dconf データベース設定

`.gresource` を仕上げた後、「ログイン画面でカーソルがデフォルトの黒い矢印に戻り、フォントも `Inter` にならない」という現象によく遭遇します。原因は **Linux の権限分離** です。GDM は独立した制限付きシステムユーザー `gdm` で動作する一方、Ubuntu は一般ユーザーのホームディレクトリ `/home/<user>` の権限をデフォルトで `750` に絞っているため、`gdm` プロセスは `~/.local/share/icons` や `~/.local/share/fonts` を読み取れません。

解決策はシンプルで、GDM に必要な最小限のフォントとカーソルだけをシステム共有の読み取り専用ディレクトリへコピーすることです。
1. **カーソルテーマ**：`Bibata-Modern-Ice` を `/usr/share/icons/Bibata-Modern-Ice` にコピーします。
2. **欧文・CJK フォント**：`Inter`（2 つのバリアブルフォント：`Inter[opsz,wght].ttf`、`Inter-Italic[opsz,wght].ttf`）と `HarmonyOS Sans SC`（`Light` / `Regular` / `Medium` / `Bold` の 4 ウェイト）を `/usr/local/share/fonts/gdm-ui/` にコピーし、権限を `0644`/`0755` に揃えたうえで `sudo fc-cache -fv` でシステムキャッシュを再構築します。
3. **GDM 専用の dconf 上書きファイル** `/etc/dconf/db/gdm.d/01-custom-theme` を作成します（実機検証済みの 6 行そのままです）。

```ini
[org/gnome/desktop/interface]
color-scheme='prefer-dark'
cursor-theme='Bibata-Modern-Ice'
font-name='Inter 10'
font-antialiasing='rgba'
font-hinting='slight'
```

`/etc/dconf/profile/gdm` に `system-db:gdm` が含まれていることを確認したら、`sudo dconf update` を実行してテキスト断片を `/etc/dconf/db/gdm` バイナリデータベースへ反映させます。

### 3. スクリプト実装の落とし穴ポストモーテム：Bash の `set -u` と `local` + `trap RETURN` の衝突

上記の GDM ビルド手順を自動化スクリプト化した際、非常に気づきにくい Bash の落とし穴に当たったため、ここで詳しく振り返っておきます。

**発生した現象**：スクリプト冒頭で定番の厳格モード `set -euo pipefail` を有効にし、`.gresource` をビルドする関数内に一見スマートな一時ディレクトリ自動削除を書きました。

```bash
# ❌ 落とし穴パターン：関数終了後に "workdir: 未割り当ての変数" が発生しやすい
build_gresource() {
  local workdir
  workdir="$(mktemp -d)"
  trap 'rm -rf "$workdir"' RETURN
  # ... 展開・スタイル注入・コンパイル ...
}

build_gresource && install_alternative && update_gdm_dconf
```

ところが実際に実行すると、`build_gresource` 自体は `.gresource` のビルドに成功しているにもかかわらず、後続の関数が戻るタイミングでスクリプト全体が突然エラー終了してしまいました。

```text
./apply-gdm-theme.sh: line 42: workdir: 未割り当ての変数
```

（英語ロケール環境では `workdir: unbound variable` と出力され）、後ろに繋いだ `&& install_alternative && update_gdm_dconf` の処理チェーンが途中で断ち切られてしまいます。

**根本原因**：
1. Bash の `trap` はレキシカルクロージャではなく、**発火時点の動的スコープで評価されます**。
2. `trap '...' RETURN` はシェルプロセス全体で 1 つのグローバルスロットしか持たず、**関数の初回リターン後に自動で解除されません**。その後ほかの関数を呼び出したり、外側の `source`／サブ関数から戻ったりするたびに、登録された `RETURN` trap が再発火します。
3. その時点では元の `local workdir` はすでにスコープを外れて破棄されているため、`set -u`（`nounset`）が有効だと `"$workdir"` の展開が未定義変数エラーとなり、スクリプトが強制終了してしまいます。

**確実な解決策**：
- **推奨アプローチ（明快で副作用なし）**：関数内の `local` 変数を `RETURN` trap に結びつけません。**関数内で明示的にクリーンアップする**か、スクリプト全体のグローバル変数 `WORK_DIR=""` とプロセスレベルの `trap cleanup EXIT` を組み合わせて確実に後始末します。
- **代替アプローチ（どうしても局所的に `RETURN` trap を使う場合）**：クリーンアップ式に防御的展開 `${workdir:-}` を使い、初回発火時に直後で `trap - RETURN` を呼んで自分自身を解除します。

```bash
# ✅ 推奨パターン：スクリプト全体のグローバル変数 + EXIT トラップで後始末し、RETURN trap のスコープの罠を回避
WORK_DIR=""
cleanup() {
  if [[ -n "${WORK_DIR:-}" && -d "${WORK_DIR}" ]]; then
    rm -rf "${WORK_DIR}"
  fi
}
trap cleanup EXIT

build_gresource() {
  WORK_DIR="$(mktemp -d)"
  # ... 展開・スタイル注入・コンパイル ...
  rm -rf "${WORK_DIR}"
  WORK_DIR=""
}
```

### 4. 完全な GDM 非破壊デプロイ＆`--restore` ロールバックスクリプト

上記の安全設計を取り入れ、そのまま再利用できる形に整えた `apply-gdm-theme.sh` の全体像は次のとおりです。

<details>
<summary>完全な GDM 非破壊デプロイ＆--restore ロールバックスクリプトを展開して表示</summary>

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
使い方:
  sudo ./apply-gdm-theme.sh --wallpaper <壁紙パス> [--user-home <ユーザーホームディレクトリ>]
  sudo ./apply-gdm-theme.sh --restore

説明:
  - システムパッケージ標準の .gresource ファイルは一切改変しません；
  - 生成物は /usr/local/share/gnome-shell/gdm-sunset-theme.gresource に出力し、update-alternatives で登録します；
  - Bibata-Modern-Ice カーソルと Inter / HarmonyOS Sans SC フォントをシステム読み取り専用ディレクトリへ自動コピーし、gdm の権限制限を解消します。
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "エラー：このスクリプトは sudo で実行してください。" >&2
    exit 1
  fi
}

check_deps() {
  local cmd
  for cmd in gresource glib-compile-resources update-alternatives dconf fc-cache python3; do
    if ! command -v "${cmd}" >/dev/null 2>&1; then
      echo "依存コマンドが不足しています: ${cmd}（先に libglib2.0-dev-bin、dconf-cli、fontconfig、python3-pil をインストールしてください）" >&2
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
    echo "エラー：ベースの Yaru リソースファイル ${YARU_GRESOURCE} が見つかりません" >&2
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

  # 1. カーソルテーマをシステムディレクトリへ同期し、gdm からの /home/<user> アクセス制限を回避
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

  # 2. Inter（バリアブルフォント 2 種）と HarmonyOS Sans SC（4 ウェイト）をシステムフォントディレクトリへ同期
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
    echo "エラー：--wallpaper で有効な壁紙ファイルを指定してください。" >&2
    exit 1
  fi

  check_deps
  build_gresource
  update-alternatives --install "${ALT_LINK}" "${ALT_NAME}" "${CUSTOM_GRESOURCE}" "${ALT_PRIORITY}"
  update-alternatives --auto "${ALT_NAME}"
  sync_gdm_assets
  apply_gdm_dconf

  echo "[OK] GDM 非破壊サンセットすりガラス風テーマのデプロイが完了しました："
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

  echo "[OK] GDM をシステム標準の Yaru テーマへ非破壊ロールバックしました："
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
      echo "不明な引数: $1" >&2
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

![GDM ダークすりガラス調の夕暮れログイン画面イメージ（実機の gdm-sunset-theme.gresource の背景と CSS を再現）](/img/ubuntu-gnome/04-gdm-login-frosted.webp)

---

## 第 4 段階：ユーザー空間ロック画面のシームレスな統合

GDM を整えた後に見落としがちなのが、日常的に `Super+L` で画面をロックしたときの挙動です。**GDM ログイン画面**は起動時とログアウト時にのみ `gdm` システムユーザーとして立ち上がりますが、席を離れるときに使う**ロック画面**は現在ログイン中のユーザーの GNOME Shell プロセス上で動作します。

ロック画面にもデスクトップ壁紙や GDM ログイン画面と同じ青紫の夕暮れすりガラス調を引き継ぐため、次の 2 つの設定を組み合わせて最後のピースを埋めます。

1. **ロック画面背景拡張 `unlockDialogBackground` の設定**（`dconf` パス：`/org/gnome/shell/extensions/unlock-dialog-background/`）：ライト／ダーク両方の URI を同じ夕暮れの海と島の夜色画像へ向けます（コマンド中の `/home/<user>` はご自身の `$HOME` の絶対パスに置き換えてください）。

```bash
dconf write /org/gnome/shell/extensions/unlock-dialog-background/picture-uri \
  "'file:///home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg'"

dconf write /org/gnome/shell/extensions/unlock-dialog-background/picture-uri-dark \
  "'file:///home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg'"
```

2. **第 2 回で有効化済みの `Blur my Shell` ロック画面ブラーを確認**：

```bash
dconf write /org/gnome/shell/extensions/blur-my-shell/lockscreen/blur true
```

書き込み後、すぐに 2 か所の `dconf` 状態を検証します。

```bash
dconf dump /org/gnome/shell/extensions/unlock-dialog-background/
dconf dump /org/gnome/shell/extensions/blur-my-shell/lockscreen/
```

ここで `Super+L` を押して試してみてください。デスクトップから同じ夕暮れの海と島の柔らかなすりガラス調ロック画面へ滑らかに切り替わり、パスワード入力と同時にくっきりしたデスクトップへ復帰します。これで電源オンから日常ロックまでのビジュアルループが完全に閉じました。

![ユーザー空間ロック画面のすりガラス統合イメージ（実機の twilight-island-sea.jpg と Blur my Shell ガウスブラーを再現）](/img/ubuntu-gnome/04-lockscreen-blur.webp)

---

## シリーズ総仕上げ：全体ロールバック早見表＆2 台再現チェックリスト

ここまでのエンドツーエンド構築では、デスクトップ、フォント、インプットメソッド、ターミナル、Qt5、ブラウザ、そしてブート／ログイン層まで幅広く手を入れてきました。「戻したい層だけをいつでも戻せる」「新しいマシンでも 10 分で再現できる」状態を保つため、最後に 2 つの総点検リファレンスをまとめておきます。

### 1. レイヤー別ワンコマンド・ロールバック早見表

| レイヤー | 対象コンポーネントと変更パス | ワンコマンド・ロールバック手順 | 反映タイミング |
| :--- | :--- | :--- | :--- |
| **1. デスクトップ / GTK / dconf** | `Fluent-round-Dark`、`Colloid-Dark`、`Blur my Shell`、`~/.config/gtk-3.0/gtk.css`、`~/.config/gtk-4.0/gtk.css` | 第 2 回のバックアップディレクトリ内にある `~/.local/share/desktop-theme-backup-<timestamp>/restore.sh` を実行 | `nautilus -q` + ログアウトして再ログイン |
| **2. フォント / fontconfig / IME / ショートカット** | `~/.config/fontconfig/fonts.conf`、`~/.config/fcitx5/`、`show-desktop` ショートカット | `fonts.conf` を退避して `fc-cache -fv` を実行；`~/.config/fcitx5/` のバックアップを復元して `fcitx5-remote -r`；`gsettings reset org.gnome.desktop.wm.keybindings show-desktop` | 即時反映（アプリ再起動で標準フォントへ復帰） |
| **3. ターミナル CLI / Qt5 / エディタ** | `eza` / `bat` / `btop` / `fastfetch`、`QT_QPA_PLATFORMTHEME=qt5ct`、`~/.config/qt5ct/`、VS Code & Cursor の `settings.json` | `.zshrc` の CLI エイリアスと `QT_QPA_PLATFORMTHEME` をコメントアウト、`~/.config/qt5ct/` を退避、エディタの `settings.json` バックアップを復元 | 新規ターミナル起動／該当アプリ再起動 |
| **4. Chrome ダーク一体化** | `~/.config/google-chrome/Default/Preferences` | Chrome の全プロセス終了後に `./apply-chrome-theme.sh --restore` を実行 | Chrome を再起動 |
| **5. GDM ログイン画面** | `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`、`/etc/dconf/db/gdm.d/01-custom-theme`、`/usr/local/share/fonts/gdm-ui/` | `sudo ./apply-gdm-theme.sh --restore` を実行（alternatives 登録と dconf 上書きを削除しキャッシュを再構築） | 次回ログアウトまたは GDM 再起動時 |
| **6. GRUB / Plymouth** | `/etc/default/grub`、`/boot/grub/themes/tela-sunset/`、`default.plymouth` | `sudo ./apply-boot-theme.sh --restore` を実行（`/etc/default/grub` と Plymouth を復元し、`update-grub` と `update-initramfs -u` を自動実行） | 次回再起動時に反映 |

### 2. 2 台（Ubuntu 22.04 LTS / 24.04 LTS）共通の検証コマンド一覧

**Ubuntu 22.04.5 LTS（GNOME 42.9 + Blur my Shell v47 + GTK3 Nautilus）** でも **Ubuntu 24.04.5 LTS（GNOME 46.0 + Blur my Shell v78 + GTK4 Nautilus）** でも、構築後に以下の読み取り専用チェックコマンドを実行すれば、すべての重要状態を一目で確認できます。

```bash
# 1. デスクトップ外観・カーソル・フォントの gsettings ベースライン
gsettings get org.gnome.desktop.interface gtk-theme
gsettings get org.gnome.desktop.interface icon-theme
gsettings get org.gnome.desktop.interface cursor-theme
gsettings get org.gnome.desktop.interface font-name
gsettings get org.gnome.desktop.interface monospace-font-name
gsettings get org.gnome.desktop.wm.keybindings show-desktop

# 2. fontconfig 強バインディングとカラー Emoji 保護の検証（Inter + HarmonyOS Sans SC と Sarasa が最優先、Noto Color Emoji が embeddedbitmap=True を維持）
fc-match -s sans-serif | head -n 6
fc-match -s monospace | head -n 6
fc-match -s "Inter:lang=zh-cn" | head -n 5
fc-match -v "Noto Color Emoji" | grep -E 'color:|embeddedbitmap:'

# 3. GTK / Qt5 統合検証ダッシュボード
fastfetch

# 4. ロック画面拡張機能とロック画面ブラー状態
dconf dump /org/gnome/shell/extensions/unlock-dialog-background/
dconf dump /org/gnome/shell/extensions/blur-my-shell/lockscreen/

# 5. GDM 非破壊マウントと独立 dconf の検証
update-alternatives --display gdm-theme.gresource
cat /etc/dconf/db/gdm.d/01-custom-theme

# 6. GRUB テーマ・Baseline JPEG エンコード・Plymouth の検証
grep -E '^GRUB_(TIMEOUT_STYLE|TIMEOUT|GFXMODE|THEME)=' /etc/default/grub
file /boot/grub/themes/tela-sunset/background.jpg
update-alternatives --display default.plymouth | head -n 5
```

> 💡 **バージョン間での再現メモ**：Ubuntu 22.04 と 24.04 の 2 台間で設定を同期する場合、フォント、アイコン、`fontconfig`、IME、ターミナル CLI、`qt5ct`、Chrome、GRUB／Plymouth、GDM の手順はすべて共通で流用できます。OS バージョンに応じて調整が必要なのは次の 2 点だけです。
> - **Nautilus 不透明ベースの上書きパス**：22.04 は `~/.config/gtk-3.0/gtk.css`、24.04 は `~/.config/gtk-4.0/gtk.css`（元のシンボリックリンクを壊さないよう `@import` で元テーマを読み込んで上書き）。
> - **Blur my Shell のパラメータ**：22.04（v47）は `opacity=190` / `brightness=1.0` / `hacks-level=3`（GNOME 42 X11 + 外部 GPU での縦縞アーティファクト対策。薄型ノートでは必要に応じて `2`）、24.04（v78）は `opacity=205` / `pipeline_default` `brightness=0.6` に設定し `dynamic-opacity` を無効化。

これで、電源オン直後に表示される輝度調整済みの Tela 夕暮れ GRUB メニューから、ミニマルな `bgrt` 起動アニメーション、ダークすりガラス調の GDM ログイン画面、さらに昼の暖色系海面と夜の青紫の海と島が自動で移り変わるデスクトップおよび全アプリスタックまで、Ubuntu GNOME のエンジニアリング品質なビジュアル統一が完全に完結しました。

> **ターミナル開発スイートへ進む**：ターミナル上で Vim を使って C/C++ を書いたり Markdown をプレビューしたりする方は、続けて本連載の第 6 回 👉 [Ubuntu vimplus インストール・設定ガイド](/ja/2026/04/01/linux-tools/vimplus-setup/)（`vimplus` + `coc.nvim` + `clangd` と `glow` による軽量ターミナル IDE 構築）をご覧ください。

---

## 連載ナビゲーション

| 回 | 記事タイトル | 概要 |
| :-: | :--- | :--- |
| `#0` | [Ubuntu 開発ワークステーション構築 · 目次](/ja/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | エンドツーエンド階層アーキテクチャ、ビジュアル指針、2 台検証ベースライン |
| `#1` | [Ubuntu 22.04 GNOME デスクトップ環境構築・設定ガイド](/ja/2026/04/02/linux-tools/gnome-setup/) | 定番機能拡張、Extension Manager、初期デスクトップ環境構築 |
| `#2` | [Ubuntu GNOME ダークすりガラス調デスクトップ骨格と 2 つのファイルマネージャー透明度統一の落とし穴（22.04 / 24.04）](/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + ダイナミック壁紙、Blur my Shell 調整、Nautilus / Nemo 透明度修正 |
| `#3` | [Ubuntu フォントレンダリング、fontconfig 強バインディング、fcitx5 カスタマイズとショートカットの落とし穴](/ja/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa、強バインディング上書き、Chrome の Ctrl+C / Win+D 修正 |
| `#4` | [フレームワーク間の分断に別れを告げる：ターミナル CLI 群、Qt5、VS Code／Cursor・Chrome のダーク一体化](/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza / bat / btop / fastfetch、qt5ct 配色統一、エディタと Chrome の非破壊スクリプト |
| **`#5`** | **[電源オンからロック画面までのフルループ：GRUB・Plymouth・GDM の非破壊カスタマイズとワンコマンド・ロールバック](/ja/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/)**（本記事） | **GRUB progressive JPEG の落とし穴、Plymouth bgrt、GDM 非破壊カスタマイズ、ロック画面統合、全体ロールバック早見表** |
| `#6` | [Ubuntu vimplus インストール・設定ガイド](/ja/2026/04/01/linux-tools/vimplus-setup/) | ターミナル開発スイート：vimplus + coc.nvim + clangd と Markdown プレビュー |
| `#7` | [Neovim へ移行せずに実現：定番 Vim 9 + vimplus を非侵襲でモダンなダークすりガラス調エディタに改造する](/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透過背景、角丸不透明フローティングウィンドウ、カプセル型ステータスライン、大容量ファイルのフリーズ防止 |
| `#8` | [Ubuntu 定番開発ソフトのエンドツーエンド外観統一と効率化実践：VS Code / Cursor / tmux / Git Delta / fzf / Typora オールインワン構築](/ja/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code / Cursor 細部調整、プラグイン不要の tmux カプセル型ステータスバー、delta / fzf / fd / zoxide 効率化チェーン、Typora / Guake / gedit 仕上げ |
