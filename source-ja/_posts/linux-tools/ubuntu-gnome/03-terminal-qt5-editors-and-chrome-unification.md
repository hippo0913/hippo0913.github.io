---
title: "フレームワーク間の分断に別れを告げる：ターミナル CLI 群、Qt5、VS Code／Cursor・Chrome のダーク一体化"
date: 2026-12-03 18:30:00
updated: 2026-12-04 14:15:00
tags:
  - Linux 環境
categories:
  - Linux ツール
series: ubuntu-gnome
series_index: 4
description: "Linux デスクトップで最も見た目が浮きやすいアプリ層を一気に統合：sudo 不要で eza / bat / btop / fastfetch を導入し、qt5ct の 21 カラースロットと QSS で Qt5 の違和感を解消、さらに VS Code / Cursor と Chrome のダークテーマを非破壊同期（--restore 安全スクリプト付き）。"
cover: /img/ubuntu-gnome/03-ecosystem-cover.webp
---

ここまでの 2 回でデスクトップのすりガラス調基盤、フォントの `fontconfig` 強バインディング、`fcitx5` の調整を終えたことで、何も開いていないデスクトップ自体はかなり心地よい仕上がりになっています。ところが Linux デスクトップのカスタマイズで最も統一感が崩れやすいのは、実際に作業を始めた瞬間です。

1. せっかく仕上げたすりガラス調ターミナルを開いて `ls`、`cat`、`top` を叩くと、画面に広がるのは昔ながらの白黒プレーンテキスト。
2. データベースクライアントやスクリーンショット、動画関連などの Qt5 アプリを立ち上げると、眩しい灰白色で角張った枠線・アイコン崩れのウィンドウが飛び出し、せっかくのダークデスクトップに強烈な違和感を生む。
3. VS Code や Cursor に戻ってコードを書こうとすると、エディタと内蔵ターミナルでフォントの太さが変わり、CJK と英数字の幅がズレたり Nerd アイコンが文字化けしたりする。
4. 調べ物のために Chrome を開くと、タブバー・メニューバー・Web ページの標準フォントがバラバラ。しかもネット記事を見て `Preferences` を編集したのに、ブラウザを再起動すると変更が跡形もなく消えてしまう。

本記事では、この最も「ボロが出やすい」4 つのアプリ層を一気に統合します。全編を通じて本連載のエンジニアリング原則を貫きます——**設定の配置はすべて `sudo` 不要**（CLI ツールは `~/.local/bin`、Qt5 はユーザー空間の `qt5ct`、エディタは既存コメントを壊さず非破壊更新、Chrome は `--restore` 付きの安全スクリプト化）。各ステップに明確な検証基準があり、いつでもロールバック可能です。

<!-- more -->

---

## 1. モダンなターミナル CLI ビジュアルスイート（`sudo` 不要で `~/.local/bin` に配置）

[前回（第 3 回）](/ja/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)では、ターミナルフォントを `Sarasa Term SC Nerd 14`（厳密な CJK・英数字 2:1 等幅 + Nerd アイコン）に揃え、`Zsh + Powerlevel10k + Terminator` の深いブルーグレー背景（`#131722` + `#89b4fa` カーソル）と背景透過を整えました。

続いて日常で最も使用頻度の高い 4 つのターミナルツール——`eza`、`bat`、`btop`、`fastfetch`——をすべてビルド済みシングルバイナリとして `~/.local/bin/` に配置します。`sudo` でシステムパッケージに触れる必要がなく、Ubuntu 22.04 公式リポジトリの古いバージョンに縛られず、さらに 2 台間（22.04 / 24.04）でそのまま `rsync` 同期できるのも利点です。

まず `~/.zshrc` で `~/.local/bin` が `PATH` の先頭にあることを確認します。

```bash
export PATH="$HOME/.local/bin:$PATH"
```

### 1.1 `eza`：`ls` を置き換え、アイコン・ディレクトリ先頭表示・Git 状態を一挙表示

`eza` は `exa` の活発なコミュニティ後継ツールです。`~/.zshrc` にコマンド存在チェック付きで 4 つの定番エイリアスを登録します。

```bash
if command -v eza >/dev/null 2>&1; then
  alias ls='eza --icons=auto --group-directories-first'
  alias ll='eza -lh --icons=auto --git --group-directories-first'
  alias la='eza -lah --icons=auto --git --group-directories-first'
  alias lt='eza --tree --level=2 --icons=auto --group-directories-first'
fi
```

このオプション組み合わせは日々の開発で非常に扱いやすい構成です。

- `--icons=auto`：対話型ターミナルでは Nerd ファイル種別アイコンを自動描画（`Sarasa Term SC Nerd` と完全一致）し、出力をパイプで `grep` / `awk` へ渡した際はアイコンと ANSI カラーを自動除去してスクリプト解析を邪魔しません。
- `--group-directories-first`：ディレクトリを常にファイルより先頭に並べるため、ソースツリーの見通しが大きく向上します。
- `--git`：`ll` / `la` の一覧に各ファイルの Git ステージング・変更状態を直接表示します。
- `lt`：2 階層のディレクトリツリーを瞬時に確認でき、設定ディレクトリの調査が `tree` よりすっきり見やすくなります。

### 1.2 `bat`：シンタックスハイライト閲覧しつつ、標準の `cat` は意図的に温存

`bat` はシンタックスハイライト、行番号、Git diff のサイドマーカーを担当します。`~/.config/bat/config` を作成します。

```ini
# Modern dark bat configuration
--theme="OneHalfDark"
--style="numbers,changes,header"
--italic-text=always
```

続けて `~/.zshrc` に短縮エイリアス `catp` を定義します。

```bash
if command -v bat >/dev/null 2>&1; then
  alias catp='bat --paging=never'
fi
```

> **なぜ `alias cat='bat'` と直接置き換えないのか？**
> 実運用で何度も落とし穴を踏んできましたが、`cat` を直接乗っ取ると、通常は `bat` が自動フォールバックするとはいえ、ファイル結合やプレーンテキストのコピー（行番号や罫線を入れたくない場面）、あるいは一部の対話型ラッパーで長年の操作感覚が崩れやすくなります。純正の `cat` をそのまま残してスクリプト互換性を 100% 保ちつつ、ソースコードや設定ファイルをハイライト閲覧したいときだけ `catp <file>` を使うほうがずっと確実です。

### 1.3 `btop`：透過・角丸のシステムモニターでターミナル背景を活かす

従来の白黒 `top` や硬い印象の `htop` と異なり、`btop` は 24-bit True Color と角丸枠線に対応します。実機検証済みの `~/.config/btop/btop.conf` の主要設定は以下のとおりです（テーマファイル `adwaita-dark.theme` は `~/.config/btop/themes/` に配置）。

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

特に効いているのは次の 3 行です。

- `theme_background = False`：**最大のポイント**。テーマ固有の不透明背景をオフにすることで、Terminator のダーク背景とすりガラス効果がそのまま透け、ターミナル内に真っ黒な板が浮くのを防ぎます。
- `rounded_corners = True` + `truecolor = True`：角丸フレームがデスクトップの `Fluent-round-Dark` と調和します。
- `graph_symbol = "braille"`：点字ドットで CPU・メモリ・ネットワークグラフを描画し、`Sarasa Term SC Nerd` 下ではブロック描画より遥かに繊細な曲線になります。デスクトップ機は `show_battery = False` で上部スペースを節約でき、ノート PC なら `True` に戻すだけです。

### 1.4 `fastfetch`：スカイブルーのミニマルダッシュボード兼・クロスフレームワーク検証プローブ

`fastfetch` は見栄えの良いスクリーンショット用ツールにとどまりません。本連載では、**1 コマンドで現在の Qt と GTK2/3/4 のテーマ・アイコン・フォント状態を同時取得できる検証ツール**としても大活躍します。次の章で Qt5 を調整した後の確認にそのまま使います。

`~/.config/fastfetch/config.jsonc` を作成します。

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

ここで指定した 2 つの RGB カラーにも意図があります。`keys` の `38;2;98;160;234`（`#62a0ea`）と `title` の `38;2;153;193;241`（`#99c1f1`）は、`Colloid-Dark` のスカイブルーフォルダや次節の Qt5 21 カラースロットのリンクハイライトと同系統で設計しており、画面全体の色調が自然に繋がります。

![Terminator 同一画面での実機表示：fastfetch スカイブルーダッシュボード、eza ディレクトリアイコン、bat OneHalfDark ハイライト、btop 透過角丸点字グラフ](/img/ubuntu-gnome/03-terminal-cli-showcase.webp)

---

## 2. Qt5 アプリの見た目分断を解消（`QT_QPA_PLATFORMTHEME=qt5ct`、`sudo` 不要）

### 2.1 なぜ GNOME 上の Qt5 アプリは「灰白レトロ調」に戻ってしまうのか？

Ubuntu GNOME は GTK 中心のデスクトップ環境であり、KDE Plasma のプラットフォーム統合サービスは動作していません。Qt5 アプリは起動時に QPA（Qt Platform Abstraction）経由でデスクトップへ外観設定を問い合わせますが、対応するプラットフォームテーマプラグインが環境変数に指定されていないと、簡素な灰白色のデフォルト外観へそのままフォールバックします。

- GNOME の `Fluent-round-Dark` ダークテーマを読み込まない。
- `Colloid-Dark` アイコンセットを見つけられず、ツールバーが欠けたモノクロアイコンになる。
- フォントが `Inter 11` に追従せず、ファイルの開く／保存ダイアログも古めかしい Qt 標準ダイアログのまま。

最も軽量なユーザー空間の解決策が **`qt5ct`**（Qt5 Configuration Tool。システムに `qt5ct` プラグインが入っていれば、以降の設定・カラーパレット・QSS・環境変数はすべてホームディレクトリ内で完結し `sudo` 不要）です。デスクトップセッションに次の環境変数を注入するだけです。

```text
QT_QPA_PLATFORMTHEME=qt5ct
```

これですべての Qt5 アプリが起動時に `~/.config/qt5ct/qt5ct.conf` を参照し、描画スタイル、カラーパレット、アイコン、フォント、ファイルダイアログ、QSS スタイルシートを一括で適用します。

### 2.2 コア設定ファイル：`~/.config/qt5ct/qt5ct.conf`

まず設定ディレクトリを作成します。

```bash
mkdir -p ~/.config/qt5ct/{colors,qss}
```

続いて実機検証済みの `~/.config/qt5ct/qt5ct.conf`（外観・フォント・操作系の主要項目のみを抽出・匿名化した構成）を書き込みます。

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

ここで必ず確認すべき 4 つのポイントがあります。

1. **パスは必ず絶対パスで記述する**：`qt5ct.conf` の `color_scheme_path` と `stylesheets` は **`~` や `$HOME` の展開に対応していません**。`/home/<user>` を必ずご自身の `$HOME` の絶対パスに書き換えてください。
2. **`style=Fusion` + `custom_palette=true`**：`Fusion` は Qt で最も安定し、パレットと QSS による精密な制御が効きやすいクロスプラットフォーム描画エンジンです。カスタム 21 カラースロットと組み合わせれば、サードパーティ製 GTK2 ブリッジテーマで起こりがちなウィジェット崩れや白背景に白文字といった事故を防げます。
3. **`icon_theme=Colloid-Dark` + `standard_dialogs=gtk3`**：アイコンをデスクトップと完全一致させたうえで、`standard_dialogs=gtk3` によりファイル選択ダイアログも GTK3 ネイティブへ統一できます。
4. **フォントサイズを GNOME と厳密に揃える**：`general="Inter,11,..."` は GNOME の `font-name='Inter 11'`、`fixed="Sarasa Term SC Nerd,13,..."` は `monospace-font-name='Sarasa Term SC Nerd 13'` に対応します。さらに第 3 回の `fontconfig` 強バインディングにより、Qt5 内の CJK 表示も自動で `HarmonyOS Sans SC` へ滑らかにフォールバックします。

### 2.3 21 カラースロットパレット + 角丸 QSS：`Fusion` を `Fluent-round-Dark` 調に仕立てる

単に `Fusion` を暗くしただけでは十分ではありません。「プロセス名を見なければ GTK か Qt か見分けがつかない」レベルまで引き上げる鍵は、**パレットによる土台保証＋QSS による細部仕上げ**の 2 層設計です。

- **21 カラースロットパレット（`fluent-round-dark.conf`）**：`QPalette` の標準 21 スロットに対し、`active_colors`（フォーカス時）、`inactive_colors`（非フォーカス時）、`disabled_colors`（無効化時）の 3 状態を定義します。ウィンドウ主背景 `#202020`、入力欄背景 `#262626`、交互行 `#2b2b2b`、ボタン面 `#323232` は第 2 回で実測した `Fluent-round-Dark` のグレースケールに直接合わせています。選択ハイライトは `Colloid-Dark` 標準のスカイブルー `#3584e4` に揃え、非フォーカス時は彩度を落とした `#2c68b0` へ遷移、リンク色 `#62a0ea` / `#99c1f1` は `fastfetch` と同系統です。低レイヤーの `QPalette` に作用するため、独自ウィジェットが多い Qt5 アプリでも文字が読めなくなる破綻が起きません。
- **角丸スタイルシート（`fluent-round-dark.qss`）**：`Fusion` 標準の角張った部品や太いスクロールバーを整えます。`QToolTip`、`QMenu`、`QPushButton`、`QLineEdit` / `QComboBox`、`QTabBar::tab` を `6px`〜`8px` の角丸に統一し、フォーカス時の入力欄枠・デフォルトボタン・選択中タブの下線を `#3584e4` で強調。縦横スクロールバーも `8px` の透過トラック＋`4px` 角丸のスリムなフローティングハンドルに仕上げます。

実機検証済みのパレットと QSS の全文を折りたたんで掲載しますので、そのままコピーして配置できます。

<details>
<summary>完全な 21 カラースロット設定を展開：~/.config/qt5ct/colors/fluent-round-dark.conf</summary>

```ini
[ColorScheme]
active_colors=#ffeceff4, #ff323232, #ff484848, #ff3c3c3c, #ff1e1e1e, #ff282828, #ffeceff4, #ffffffff, #ffeceff4, #ff262626, #ff202020, #ff141414, #ff3584e4, #ffffffff, #ff62a0ea, #ff99c1f1, #ff2b2b2b, #ffeceff4, #ff2c2c2c, #ffeceff4, #80eceff4
disabled_colors=#ff7a7a7a, #ff2b2b2b, #ff3c3c3c, #ff333333, #ff1a1a1a, #ff232323, #ff7a7a7a, #ffaaaaaa, #ff7a7a7a, #ff222222, #ff202020, #ff141414, #ff2b4c75, #ffaaaaaa, #ff4b72a3, #ff6c87a8, #ff272727, #ff7a7a7a, #ff2c2c2c, #ff999999, #50eceff4
inactive_colors=#ffd8dee9, #ff303030, #ff454545, #ff3a3a3a, #ff1e1e1e, #ff282828, #ffd8dee9, #ffffffff, #ffd8dee9, #ff262626, #ff202020, #ff141414, #ff2c68b0, #ffeceff4, #ff62a0ea, #ff99c1f1, #ff2b2b2b, #ffd8dee9, #ff2c2c2c, #ffeceff4, #70eceff4
```

</details>

<details>
<summary>完全な角丸スタイルシートを展開：~/.config/qt5ct/qss/fluent-round-dark.qss</summary>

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

### 2.4 ユーザー環境変数の注入と `fastfetch` による実機検証

GNOME のアプリランチャーとターミナルの双方から確実に環境変数を引き継げるよう、systemd のユーザー環境ディレクトリ（`sudo` 不要）に書き込み、念のため `~/.profile` にもフォールバックを追記します。

```bash
mkdir -p ~/.config/environment.d
printf 'QT_QPA_PLATFORMTHEME=qt5ct\n' > ~/.config/environment.d/qt5ct.conf

grep -q 'QT_QPA_PLATFORMTHEME=qt5ct' ~/.profile 2>/dev/null || \
  printf '\nexport QT_QPA_PLATFORMTHEME=qt5ct\n' >> ~/.profile
```

GNOME を一度ログアウトして再ログイン後（または現在のターミナルで一時的に `export QT_QPA_PLATFORMTHEME=qt5ct` を実行して試行）、`fastfetch` を実行します。次の 3 行が出力されれば、GTK と Qt5 の見た目が完全に揃った証拠です。

```text
Theme     Fusion [Qt], Fluent-round-Dark [GTK2/3/4]
Icons     Colloid-Dark [Qt], Colloid-Dark [GTK2/3/4]
Font      Inter (11pt) [Qt], Inter (11pt) [GTK2/3/4]
```

![Qt5 設定ツール（qt5ct）に Fluent-round-Dark パレットと角丸 QSS を適用し、fastfetch の [Qt] / [GTK2/3/4] 表示が一致している実機画面](/img/ubuntu-gnome/03-qt5-before-after.webp)

---

## 3. エディタ連携：VS Code & Cursor の非破壊同期

日々の作業時間の大半はコードエディタ上で過ごします。エディタ側だけ標準の `Dark+` 配色や別系統の等幅フォントのままだと、Terminator と VS Code / Cursor を行き来するたびに視覚的なギャップが気になります。

### 3.1 コマンド一発で両環境のテーマとファイルアイコン拡張を導入

VS Code と Cursor はそれぞれ独立した拡張機能ディレクトリを持っているため、CLI から 2 つのコア拡張機能を一括で揃えます。

```bash
# VS Code
code --install-extension catppuccin.catppuccin-vsc
code --install-extension pkief.material-icon-theme

# Cursor（cursor CLI をインストール済みの場合）
cursor --install-extension catppuccin.catppuccin-vsc
cursor --install-extension pkief.material-icon-theme
```

`Catppuccin Mocha` + `Material Icon Theme` を選んだ理由は明快です。`Mocha` の深いブルーグレー背景と柔らかな前景色は、デスクトップの `Fluent-round-Dark` や Terminator のパレット（`#131722` + `#89b4fa`）と同じ低彩度ダーク色域に収まっており、何時間見続けても目が疲れにくいためです。また `Material Icon Theme` のフラットなカラーアイコンは、ターミナルの `eza` やシステムの `Colloid-Dark` とも見事に調和します。

### 3.2 `settings.json` の非破壊更新（落とし穴：`jq` で JSONC を強引に上書きしない）

VS Code のユーザー設定は `~/.config/Code/User/settings.json`、Cursor は `~/.config/Cursor/User/settings.json` にあります。

ここでよくある落とし穴が 1 つあります。**これらの `settings.json` は実際には JSONC（JSON with Comments）形式**であり、`//` 行コメント、`/* */` ブロックコメント、末尾カンマを含めることができます。普段どおり `jq '. + {...}' settings.json` で一括上書きしようとすると、コメントでパースエラーになって終了するか、せっかく残しておいた設定メモのコメントがすべて消えてしまいます。

最も安全な方法は、まず元ファイルをバックアップしたうえで、エディタ内から以下の検証済み項目だけをマージすることです（既存のコメントや他プラグイン設定は一切触りません）。

```bash
# 変更前についでにバックアップ
cp ~/.config/Code/User/settings.json ~/.config/Code/User/settings.json.bak 2>/dev/null || true
cp ~/.config/Cursor/User/settings.json ~/.config/Cursor/User/settings.json.bak 2>/dev/null || true
```

`settings.json` へマージする主要フィールド：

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

実機で磨いた細かなポイントです。

- **`editor.fontFamily` の先頭に `Sarasa Term SC Nerd` を固定**：コメント内の CJK 文字とコード中の英数字が厳密な 2:1 等幅で揃い（Markdown の表、ASCII 構成図、日英・中英混在の縦揃えコメントで特に快適）、フォールバックとして `'JetBrains Mono', Consolas, monospace` を残しています。
- **`terminal.integrated.fontFamily` を個別に明示**：エディタ下部の統合ターミナルで Powerlevel10k、`eza`、`btop` を動かした際もアイコンやグラフが豆腐にならず正常描画されます。
- **`editor.fontWeight: "400"` + `editor.fontLigatures: true`**：Linux 環境での一部レンダリングによる文字のにじみを避けるため標準ウェイト 400 に固定しつつ、`=>`、`!==`、`->`、`<=` などのプログラミング用リガチャを有効化しています。

![VS Code に Catppuccin Mocha、Material Icon Theme、Sarasa Term SC Nerd のプログラミング用リガチャを適用した実機画面](/img/ubuntu-gnome/03-vscode-cursor-mocha.webp)

---

## 4. Chrome のダーク一体化（上書き防止の落とし穴解消 + `--restore` 対応安全スクリプト）

ターミナル、Qt5、エディタを統一したあと、最後に残る大きな違和感の原因が Chrome です。Chrome のダーク設定を整えようとして `~/.config/google-chrome/Default/Preferences` を編集したのに、再起動したら元に戻っていた経験がある方も多いはずです。まずこの罠の仕組みを解き明かし、そのうえで一発解決できる安全スクリプトを用意します。

### 4.1 落とし穴の正体：起動中に `Preferences` を編集すると必ず消える理由

Chrome は起動時に `~/.config/google-chrome/Default/Preferences` を丸ごとメモリ上へ読み込み、内部状態として管理します。Chrome が動作中（ウィンドウを閉じていてもバックグラウンド拡張プロセスが残っている状態を含む）にディスク上の `Preferences` を直接書き換えても、**Chrome が次回の定期フラッシュまたは正常終了を行う瞬間に、メモリ上の古い状態でディスクファイルを丸ごと上書きしてしまい**、せっかく書いたテーマやフォント設定が一瞬で吹き飛びます。

したがって Chrome 設定を書き換える際の鉄則は、**Chrome プロセスが完全に終了していることを確認してから、バックアップを取り、ディスクへアトミックに書き込む**ことです。

### 4.2 Chromium Linux の主要キーと列挙値を解剖する

Linux デスクトップ上で Chrome を GNOME のダークウィンドウ枠とフォントスタックへ完全に同調させるには、`Preferences` JSON のうち次の 3 箇所だけをピンポイントで更新すれば十分です（ブックマーク、拡張機能、アカウント、Cookie には一切触れません）。

1. **`extensions.theme.system_theme`**（Chromium Linux のシステムテーマ統合列挙値）：
   - `0` = **`Classic`**（Chromium 標準のクラシックテーマ。GTK シェルに追従しない）
   - `1` = **`GTK`**（現在の GNOME GTK テーマに追従）
   - `2` = **`QT`**（Qt テーマに追従）
   **落とし穴の回避**：`Fluent-round-Dark` のように半透明の `headerbar` を備えた GTK3 テーマ環境で GTK 統合（`system_theme = 1`）を有効にすると、Chrome が半透明トップバーを灰色の背景に暗い文字色として誤マッピングしてしまい、**非アクティブタブやタブグループの文字コントラストが崩れて視認できなくなります**。したがってベストプラクティスは **`0`（Classic クラシックテーマ）+ `color_scheme2 = 2`（ダークモード）** を維持し、Web ページの 3 系統フォントのみを同期して GTK シェル統合は有効化しないことです。
2. **`browser.theme.color_scheme2 = 2`**：
   ブラウザの配色スキームを明示的にダーク（`2` = Dark）へ固定します。タブバー・アドレスバー・内蔵設定ページはいずれも高コントラストなネイティブダークを維持し、デスクトップセッション変数の切り替え時に画面が一瞬白く光る現象を防ぎます。
3. **`webkit.webprefs.fonts`**：
   Web ページの標準フォントファミリーを本連載のフォントスタックに揃えます。
   - `standard` / `sansserif`：汎用スクリプト（`Zyyy`）を `Inter`、簡体字スクリプト（`Hans`）を `HarmonyOS Sans SC` に設定。
   - `fixed`（コードブロック／等幅）：`Zyyy`・`Hans` ともに `Sarasa Term SC Nerd` に設定。

### 4.3 `apply-chrome-theme.sh`：上書き防止ゲート + アトミック書き込み + `--restore`

1 行に圧縮された数万文字の `Preferences` を手編集すると JSON 構文を壊しやすく、バックアップも忘れがちです。そこで追加依存ゼロ（Bash + システム標準 Python 3）のスクリプト `~/.local/bin/apply-chrome-theme.sh` を作成し、次の 4 層の保護を組み込みます。

1. **プロセス稼働検知による上書き防止ゲート**：厳密なプロセス名一致（`pgrep -x chrome` / `pgrep -x google-chrome`。スクリプト自身のファイル名に誤爆する `pgrep -f chrome` は意図的に回避）で Chrome の稼働を確認し、実行中なら即座にエラー終了します。
2. **タイムスタンプ付き自動バックアップ**：書き換え前に必ず元の `Preferences` を `~/.local/share/chrome-theme-backups/` へ退避し、`latest` シンボリックリンクを更新します。
3. **同一ディレクトリ一時ファイル + `os.replace()` によるアトミック置換**：Python 標準の `json` モジュールで 3 ノードだけを安全に更新し、同一ディレクトリに一時ファイルを書き切って `fsync` してからアトミック置換するため、途中中断でも `Preferences` が破損しません。
4. **`--restore` ワンコマンド・ロールバック内蔵**：元に戻したいときは Chrome を終了して `--restore` を実行するだけで変更前の状態へ完全復元できます。

<details>
<summary>完全な apply-chrome-theme.sh を展開</summary>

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

実行権限を付与し、次の 2 ステップで適用します。

```bash
chmod +x ~/.local/bin/apply-chrome-theme.sh

# 1. 先に Chrome を完全終了してから適用を実行
~/.local/bin/apply-chrome-theme.sh

# いつでもロールバック可能（同様に先に Chrome を終了）
~/.local/bin/apply-chrome-theme.sh --restore
```

Chrome を再起動したあと、次の 3 点が確認できれば検証完了です。
1. タブバー、アドレスバー、タブグループが鮮明で高コントラストなネイティブダーク外観になっていること（半透明 GTK マッピングによる灰色背景＋暗色文字が発生していないこと）。
2. `chrome://settings/appearance` を開き、テーマがクラシック（Classic）＋ダークモードになっており、フォント設定の標準・Sans-serif・固定幅が正しく揃っていること。
3. 任意の技術ドキュメントやコード表示ページを開き、欧文・CJK フォントが鮮明で等幅コードブロックのアライメントも心地よく整っていること。

![Chrome に GTK ダークフレームと Inter / HarmonyOS Sans SC / Sarasa 統一フォントを適用した実機画面](/img/ubuntu-gnome/03-chrome-dark-gtk.webp)

---

## 5. 本記事のワンコマンド・ロールバックと次回予告

本記事の変更はすべてホームディレクトリ配下に収まり、4 モジュールが完全に疎結合なため、気に入らない項目だけ数秒で個別に元へ戻せます。

| モジュール | クイックロールバック手順 |
| :--- | :--- |
| ターミナル CLI 群 | `~/.zshrc` から `eza` / `catp` の alias を削除し、`~/.config/{bat,btop,fastfetch}` と `~/.local/bin/{eza,bat,btop,fastfetch}` を退避・削除 |
| Qt5 外観 | `~/.config/environment.d/qt5ct.conf` を削除して `~/.profile` の `QT_QPA_PLATFORMTHEME=qt5ct` を除去（または `~/.config/qt5ct/` を退避）し、再ログイン |
| VS Code / Cursor | 変更前にバックアップした `settings.json.bak` を `settings.json` へ戻し、必要に応じて `--uninstall-extension` を実行 |
| Chrome ダークテーマ | Chrome を完全終了した状態で `~/.local/bin/apply-chrome-theme.sh --restore` を実行 |

ここまでで、GNOME デスクトップに入ってしまえばトップバー、Dock、2 つのファイルマネージャー、フォント、IME からターミナル CLI、Qt5 ツール、VS Code / Cursor、Chrome に至るまで、一貫したダーク開発体験が完成しました。

ただし、まだ最後の十数秒だけ一気に現実へ引き戻される瞬間が残っています——**電源ボタンを押してからログインパスワードを入力してデスクトップに入るまでの時間**です。デフォルトの紫がかった GRUB メニュー、テイストの違う起動アニメーション、標準の紫グレーの GDM ログイン画面、そしてロック画面の背景。次回は第 1 部の締めくくりとして、非破壊かつロールバック可能な手法で **GRUB → Plymouth → GDM → ロック画面** のラストワンマイルを繋ぎ切り、連載全体のグローバルロールバック早見表もまとめます。

---

## 連載ナビゲーション

| 回 | 記事タイトル | 概要 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 開発ワークステーション構築 · 目次](/ja/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | エンドツーエンド階層設計、2 台検証ベースライン、全連載の読み進めルート |
| `#1` | [Ubuntu 22.04 GNOME デスクトップ環境構築・設定ガイド](/ja/2026/04/02/linux-tools/gnome-setup/) | 基礎編：GNOME 拡張導入、ウィンドウ操作習慣、X11 / Wayland 選定 |
| `#2` | [デスクトップのビジュアル基盤、すりガラス調ブラーと 2 つのファイルマネージャーの落とし穴](/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent-round-Dark、Colloid-Dark、Blur my Shell、Nautilus / Nemo 透明度修正 |
| `#3` | [フォント体系、fontconfig 強バインディング、fcitx5 とショートカットの落とし穴](/ja/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa、strong バインディング、fcitx5 と Win+D 修正 |
| **`#4`** | **👉 本記事：[フレームワーク間の分断に別れを告げる：ターミナル CLI 群、Qt5、VS Code／Cursor・Chrome のダーク一体化](/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)** | **モダン CLI 群、qt5ct 21 カラースロット + QSS、エディタ非破壊設定、Chrome 安全スクリプト** |
| `#5` | [GRUB・Plymouth・GDM からロック画面までのフルループ構築](/ja/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | 起動全行程のダーク統一、update-alternatives 非破壊 GDM、全連載ロールバック早見表 |
| `#6` | [Ubuntu vimplus インストール・設定ガイド](/ja/2026/04/01/linux-tools/vimplus-setup/) | ターミナル開発スイート：vimplus + coc.nvim + clangd と Markdown プレビュー |
| `#7` | [Neovim へ移行せずに実現：定番 Vim 9 + vimplus を非侵襲でモダンなダークすりガラス調エディタに改造する](/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透過背景、角丸不透明フローティングウィンドウ、カプセル型ステータスライン、大容量ファイルのフリーズ防止 |
| `#8` | [Ubuntu 定番開発ソフトのエンドツーエンド外観統一と効率化実践：VS Code / Cursor / tmux / Git Delta / fzf / Typora オールインワン構築](/ja/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code / Cursor 細部調整、プラグイン不要の tmux カプセル型ステータスバー、delta / fzf / fd / zoxide 効率化チェーン、Typora / Guake / gedit 仕上げ |
