---
title: "Ubuntu 開発ワークステーション構築 · 目次"
emoji: "🐧"
type: "tech"
topics: ["ubuntu", "linux", "gnome", "dotfiles"]
published: true
---

:::message
この記事は筆者の技術ブログ [Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) の日本語版クロスポストです。
:::

![](https://hippo0913.com/img/ubuntu-gnome/series-cover.webp)

以前、入門向けの記事として [Ubuntu 22.04 GNOME デスクトップ環境構築・設定ガイド](https://hippo0913.com/ja/2026/04/02/linux-tools/gnome-setup/) を執筆し、OS インストール直後の拡張機能導入、テーマ変更、基本的な作業環境の立ち上げまでをまとめました。しかし、Ubuntu を日々の主力開発マシンとして本格的に使い込んでいくと、すぐに別種の厄介な「体験の分断」に直面します。

- デスクトップ全体をダークなすりガラス調（ブラー）に統一したのに、Nautilus を開くと白っぽく透けすぎてしまい、隣に並べた Nemo と透明度がまったく合わない。
- 欧文・CJK 混在フォントを設定したのに、`fontconfig` の優先順位をシステム標準設定に上書きされ続け、ようやくフォントを整えたら今度は Chrome のアドレスバーで `Ctrl+C` が突然効かなくなる。
- GTK アプリの見た目を苦労して統一したのに、Qt5 アプリ、ターミナルツール、ブラウザを開くとそれぞれバラバラのデザインになる。
- デスクトップをどれだけ洗練させても、再起動した瞬間に目に刺さるデフォルトの GRUB、紫色の GDM ログイン画面、脈絡のないロック画面の壁紙が表示され、統一感が一気に崩れてしまう。

本連載 **「Ubuntu 開発ワークステーション構築」**（全 8 回）は、**「主力 Linux 開発マシンをゼロから組み上げる：基礎環境構築 + エンドツーエンドのビジュアル統一 + 低レイヤーの落とし穴解消 + ターミナルと高頻度開発ツールスイート + 再現性・ロールバック性の確保」**をテーマにした包括的な実践記録です。**Ubuntu 22.04 LTS** と **Ubuntu 24.04 LTS** の 2 台の実機で検証しており、新装デスクトップ向けの GNOME 拡張・ウィンドウ操作習慣の初期設定から、**ダークすりガラス調（Dark Frosted Glass）＋夕暮れの海と島をイメージした昼夜ビジュアル**のフルループ構築、さらに定番の Vim 9 + `vimplus` および VS Code / Cursor / `tmux` / `git-delta` / `fzf` / `zoxide` / Typora / Guake / gedit のフルスタックな外観統一と開発効率の底上げまでを一貫してカバーします。主要な変更にはすべてバックアップとワンコマンド・ロールバック手順を備えています。

---

## 10 秒でわかる：最終カスタマイズ構成一覧

手を動かす前に全体の依存関係と構成を俯瞰できるよう、本シリーズの最終的な適用レシピを一覧表にまとめました。

| レイヤー | コンポーネント／項目 | 最終実測レシピと主要パラメータ | 該当回 |
| :--- | :--- | :--- | :-: |
| **2 台検証環境** | OS とデスクトップスタック | 主力機：Ubuntu 22.04.5 LTS + GNOME 42.9 (X11) + Blur my Shell v47<br>サブ開発機：Ubuntu 24.04.5 LTS + GNOME 46.0 (X11) + Blur my Shell v78 | 全シリーズ |
| **GNOME 基本・拡張** | アニメーション・拡張機能・ウィンドウ操作 | `GNOME_SHELL_SLOWDOWN_FACTOR=0.75`、`Extension Manager`、定番機能拡張 14 選、`edge-tiling` / `center-new-windows` / `list-view`、X11 / Wayland 選定 | [#1](https://hippo0913.com/ja/2026/04/02/linux-tools/gnome-setup/) |
| **GTK / Shell テーマ** | デスクトップ全体外観 | `Fluent-round-Dark`（Nautilus の二重半透明を解消する不透明ベース CSS 上書きを併用） | [#2](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **アイコンテーマ** | フォルダ・システムアイコン | `Colloid-Dark`（デフォルトの定番スカイブルーフォルダ、`./install.sh -t default`） | [#2](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **カーソルテーマ** | ポインターデザイン・サイズ | `Bibata-Modern-Ice`（`cursor-size=32`、デスクトップと GDM で統一） | [#2](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) / [#5](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **ダイナミック壁紙** | 昼夜の自動トランジション | GNOME ネイティブ XML `sunset-dynamic.xml`（常駐プロセス不要）：昼の暖色系海面 `sunset-calm-sea.jpg` ↔ 夜の青紫の海と島 `twilight-island-sea.jpg` | [#2](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Blur my Shell** | バージョン別ブラー調整 | ホワイトリスト運用 `enable-all=false`（ブラウザ除外）；<br>22.04 (v47)：`opacity=190` / `brightness=1.0` / `sigma=30` / `hacks-level=3` + `blur-actor` 命名補完；<br>24.04 (v78)：`opacity=205` / `brightness=0.6` / `sigma=30` / `dynamic-opacity` 無効化 | [#2](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Dash to Dock** | 下部フローティング Dock | `dock-position='BOTTOM'`、`extend-height=false`、`dash-max-icon-size=36`、`transparency-mode='FIXED'`、`background-opacity=0.25`、`background-color='#141720'`、`running-indicator-style='DOTS'` | [#2](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **フォント体系・サイズ** | 混在表示とレンダリング設定 | 欧文 `Inter`（バリアブルフォント）+ CJK `HarmonyOS Sans SC`（4 ウェイト）+ 等幅 `Sarasa Term SC Nerd`；`fontconfig` 強バインディング `binding="strong"`；サイズ：UI `Inter 11` / ドキュメント `Inter 12` / タイトルバー `Inter Semi-Bold 11` / 等幅 `13` / Terminator 本文 `14` | [#3](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **インプットメソッド** | IME とスキンテーマ | `fcitx5` + `fcitx5-rime`（`keyboard-us` + `rime`）、`Theme=macOS-dark`、`Font="Inter 11"`、`TriggerKeys=Control+space`、`PreeditEnabledByDefault=False`（Chrome の `Ctrl+C` 不具合解消） | [#3](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **ターミナル CLI 群** | 日常の Shell エコシステム | `Zsh + Powerlevel10k + Terminator`、`sudo` 不要で `~/.local/bin` に配置：`eza`、`bat`（`OneHalfDark` + `catp`）、`btop`（`adwaita-dark` 透過背景）、`fastfetch`（スカイブルー配色の検証ダッシュボード） | [#4](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Qt5 アプリ** | ツールキット間の違和感解消 | `QT_QPA_PLATFORMTHEME=qt5ct` + `Fusion` + `Colloid-Dark` + `standard_dialogs=gtk3` + 21 カラースロット `fluent-round-dark.conf` + 角丸 QSS | [#4](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **VS Code / Cursor** | エディタのフォントと配色 | `Catppuccin Mocha` + `Material Icon Theme` + `Sarasa Term SC Nerd`（リガチャ有効、`fontWeight=400`）、既存の JSONC コメントを保持したまま非破壊更新 | [#4](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Chrome** | ブラウザのダーク一体化 | オフライン安全スクリプト `apply-chrome-theme.sh`：全プロセス終了を確認 → `Preferences` をバックアップ → `system_theme=0`（Classic で半透明 GTK3 タブバーの灰色背景＋暗色文字を回避）・`color_scheme2=2`（ダーク）・3 系統フォントを書き込み、`--restore` 対応 | [#4](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **GRUB** | ブートローダーメニュー | `vinceliuice/grub2-themes`（`Tela` 1080p、`/boot/grub/themes/tela-sunset/`）+ Pillow で輝度を落とした `1920x1080` baseline JPEG（`~246 KB`、`progressive=False`） | [#5](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Plymouth** | 起動スプラッシュアニメーション | ミニマルなダーク標準 `bgrt`（マザーボードロゴ + ダークスピナー）+ `update-initramfs -u`、スクリプトは `--keep-plymouth` と `--restore` に対応 | [#5](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **GDM** | システムログイン画面 | Yaru を展開・再コンパイルした独立リソース `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource` を `update-alternatives`（優先度 `50`）で非破壊マウント + `/etc/dconf/db/gdm.d/01-custom-theme` | [#5](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **ロック画面** | セッションロックのループ統一 | `unlockDialogBackground`（`twilight-island-sea.jpg` を指定）+ `Blur my Shell` ロック画面ブラー（`blur=true`） | [#5](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **ターミナル Vim IDE** | C/C++ と Markdown の土台 | `vimplus` フレームワークをベースに `coc.nvim` + `clangd` で YCM を置換 + `<F7>/<F8>` ブラウザと `glow` ターミナルのデュアルモードプレビュー | [#6](https://hippo0913.com/ja/2026/04/01/linux-tools/vimplus-setup/) |
| **Vim 9 外観・性能最適化** | ダークすりガラス調と大容量ファイル対策 | 非侵襲 3 ファイル構成：`Catppuccin Mocha` 透過背景 + `#1e1e2e` 角丸不透明フローティングウィンドウ + カプセル型 Airline + Vim 9 ネイティブインデントガイド + 約 130ms コールドスタート + 2MB 超 Buffer 単位の軽量化保護（33.7ms で即座に展開） | [#7](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) |
| **開発ソフトの効率化と統一** | IDE / tmux / Git / 軽量ツール | VS Code & Cursor の細部調整と両環境での `clangd` 統一、プラグイン不要のネイティブ `tmux` カプセル型ステータスバー（True Color／波線アンダーライン／デュアルチャネルクリップボード対応）、`delta` / `fzf` / `fd` / `zoxide` / `bat` 効率化チェーン、Typora / Guake / gedit の外観統一 | [#8](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) |

---

## エンドツーエンドのビジュアル階層アーキテクチャ

本シリーズのカスタマイズは拡張機能を場当たり的に積み上げるのではなく、起動からデスクトップ操作・ロック復帰までのライフサイクルに沿って階層を疎結合に設計しています。各レイヤーには明確な責務境界、独立した設定ファイル、そして専用のロールバック導線があります。

```mermaid
flowchart TD
    PWR["電源オン"] --> GRUB["GRUB ブートメニュー：Tela 1080p と輝度調整済み baseline JPEG"]
    GRUB --> PLY["Plymouth 起動アニメーション：標準ミニマルダーク bgrt"]
    PLY --> GDM["GDM ログイン画面：update-alternatives で独立 gresource をマウント"]

    subgraph DESKTOP["第 1 層 · デスクトップのビジュアル骨格（#1）"]
        SHELL["GNOME Shell 42 / 46（X11）+ Fluent-round-Dark"]
        DOCK["Colloid-Dark アイコン + Bibata-Modern-Ice カーソル + Dash to Dock"]
        WALL["ネイティブ XML 昼夜ダイナミック壁紙（常駐プロセスなし）"]
        BLUR["Blur my Shell ホワイトリストブラー + Nautilus 不透明ベース修正"]
        SHELL --- DOCK
        WALL --> BLUR
        SHELL --- BLUR
    end

    GDM --> SHELL

    subgraph TEXT["第 2 層 · 文字レンダリングと入力操作（#2）"]
        FONT["fontconfig 強バインディング：Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd"]
        IME["fcitx5 + Rime（macOS-dark / Preedit 無効化で Ctrl+C 競合を防止）"]
        FONT --> IME
    end

    SHELL --> FONT

    subgraph ECO["第 3 層 · アプリエコシステム全体の統一（#3）"]
        CLI["ターミナル群：Zsh + P10k + Terminator + eza / bat / btop / fastfetch"]
        QT5["Qt5 の統一：qt5ct + Fusion + 21 カラースロット + 角丸 QSS"]
        EDITOR["エディタ連携：VS Code / Cursor（Catppuccin Mocha + リガチャ）"]
        CHROME["Chrome ダーク一体化：オフラインスクリプトで Classic ダークとフォントを反映"]
    end

    IME --> CLI
    IME --> QT5
    IME --> EDITOR
    IME --> CHROME

    LOCK["第 4 層 · ロック画面ループ（#4）：unlockDialogBackground + Blur my Shell ロック画面ブラー"]
    BLUR --> LOCK
    LOCK -.->|"ロック解除してデスクトップへ復帰"| SHELL
```

---

## 実機デスクトップ完成イメージ

![Ubuntu GNOME ダークすりガラス調エンドツーエンドカスタマイズ完成デスクトップ実機スクリーンショット（夕暮れの海と島の壁紙 + Terminator fastfetch/eza + Nautilus すりガラス不透明ベース）](https://hippo0913.com/img/ubuntu-gnome/00-desktop-hero.webp)

---

## 2 台検証のベースラインと 3 つのエンジニアリング鉄則

### 1. 2 台の実機検証ベースライン比較

本構成は、**Ubuntu 22.04 LTS** の主力マシンと **Ubuntu 24.04 LTS** のサブ開発マシンの 2 台で実機検証しています。この 2 つの LTS バージョン間では、GTK3 から GTK4 / libadwaita への移行、GNOME Shell 42 から 46 への刷新、さらに `Blur my Shell` の大規模リファクタリングをまたぐため、後続の各記事でもバージョン差分を明示的に分けて解説しています。

| 比較項目 | 主力機（環境 A） | サブ開発機（環境 B） | 主な差異と対処ポイント |
| :--- | :--- | :--- | :--- |
| **OS バージョン** | Ubuntu 22.04.5 LTS (Jammy Jellyfish) | Ubuntu 24.04.5 LTS | いずれも **X11** セッションで実機検証 |
| **GNOME Shell** | `42.9` (Mutter) | `46.0` | 一部の拡張機能 API と dconf キーパスが異なる |
| **Blur my Shell** | `v47` | `v78` | v47 は `blur-actor` 命名の補完が必要；v78 は `pipeline_default` パラメータへ移行 |
| **ファイルマネージャー** | Nautilus 42 (GTK3) + Nemo | Nautilus 46 (GTK4 / libadwaita) + Nemo | 22.04 のウィンドウクラス名は `Org.gnome.Nautilus`（先頭大文字 `O`）、24.04 は `org.gnome.Nautilus`；CSS 上書きはそれぞれ `gtk-3.0` と `gtk-4.0` に配置 |
| **ターミナル** | Terminator `2.1.1` | Terminator `2.1.3` | フォント・配色・`Zsh + P10k` 設定を `rsync` で 2 台間に同期 |

### 2. 3 つのエンジニアリング鉄則（環境を壊さないためのガードレール）

Linux デスクトップのカスタマイズで最も怖いのは、「いじっている間は楽しいのに、OS アップデートや設定ミス一発でデスクトップに入れなくなる」ことです。本シリーズでは最初のコマンドから次の 3 つのルールを徹底しています。

1. **変更前に必ず一括バックアップし、`restore.sh` を自動生成する**
   デスクトップ、GTK、ターミナル、`dconf` の変更を行う前に、まず `~/.local/share/desktop-theme-backup-<timestamp>/` へ一括スナップショットを取得し、実行可能な `restore.sh`（ワンコマンドで `dconf load` と `gtk-3.0` / `gtk-4.0` / `terminator/config` の復元を実行）を同時に生成します。バックアップなしでの直接編集は行いません。
2. **システムパッケージ管理下のファイルを直接上書きせず、公式拡張ポイントとユーザー空間分離を使う**
   - GDM ログインテーマは `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource` を直接書き換えません。独立したリソースファイルを `/usr/local/share/gnome-shell/` にビルドし、Ubuntu 標準の `update-alternatives` で優先度 `50` として登録します。
   - 24.04 の `~/.config/gtk-4.0/gtk.css` も元テーマファイルを破壊せず、シンボリックリンクのバックアップを残したうえで `@import` で元 CSS を読み込み、必要な上書きだけを追記します。
   - ターミナル CLI ツールや Qt5 配色はすべて `sudo` を使わずユーザーディレクトリ（`~/.local/bin`、`~/.config/qt5ct`）に配置するため、OS アップデートで上書きされません。
3. **重要な変更スクリプトにはすべて `--restore` ワンコマンド・ロールバックを組み込む**
   Chrome の `Preferences`、GRUB / Plymouth の起動設定、GDM ログイン画面を扱うスクリプトには、いずれも完全なバックアップと `--restore` オプションを内蔵しています。カーネル更新時や標準デスクトップに戻したい場合も、1 コマンドで痕跡なく元の状態へ戻せます。

---

## 全 8 回 連載目次

本連載は全 8 回で構成され、**「デスクトップ基礎とエンドツーエンドのビジュアル統一」**と**「ターミナルと開発ツールの効率化スイート」**の 2 パートに分かれています。OS インストール直後から日々の主力開発環境を仕上げるまでの導線に沿って進みます。

### 第 1 部 · デスクトップ基礎とエンドツーエンドのビジュアル統一（#1〜#5）

| # | 記事タイトル | 対象レイヤーと主な技術ポイント・落とし穴 | 状態 |
| :-: | :--- | :--- | :-: |
| 01 | [Ubuntu 22.04 GNOME デスクトップ環境構築・設定ガイド](https://hippo0913.com/ja/2026/04/02/linux-tools/gnome-setup/) | **基礎インフラ層**：OS 導入直後の初期設定——`GNOME_SHELL_SLOWDOWN_FACTOR` によるアニメーション高速化、`Extension Manager` を含む 3 通りの拡張導入手順、定番機能拡張 14 選、`gsettings` によるウィンドウ操作設定、X11 vs Wayland 選定とメモリ使用量調査 | ✅ 公開済み |
| 02 | [デスクトップのビジュアル基盤、すりガラス調ブラーと 2 つのファイルマネージャーの落とし穴](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | **デスクトップ骨格層**：`Fluent-round-Dark` + `Colloid-Dark` + `Bibata-Modern-Ice` + `Dash to Dock` + ネイティブ XML 昼夜壁紙；`Blur my Shell` v47/v78 のバージョン別チューニング（`hacks-level=3` 含む）；**Nautilus と Nemo ですりガラスの透明度が一致しない原因**を徹底解析（`WM_CLASS` の大文字・小文字区別 + X11 `Depth 24` vs `Depth 32` の二重半透明、`XGetImage` による RGB 定量検証） | ✅ 公開済み |
| 03 | [フォント体系、`fontconfig` 強バインディング、`fcitx5` とショートカットの落とし穴](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | **文字・入力インタラクション層**：`Inter` + `HarmonyOS Sans SC` + `Sarasa Term SC Nerd` の混在フォント選定と快適なサイズ調整；**Ubuntu の `64-language-selector-prefer.conf` によって `<alias>` が無効化される問題**の突破（`binding="strong"` とカラー絵文字の分離保持）；`fcitx5-rime` の `macOS-dark` 適用；**Chrome アドレスバーで `Ctrl+C` が効かなくなる問題**（Preedit 無効化）と **`Win+D` でデスクトップ表示できない問題**の完全修正；`rsync` による 2 台同期 | ✅ 公開済み |
| 04 | [ターミナル CLI、Qt5 の統一、VS Code／Cursor・Chrome のダーク一体化](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | **アプリエコシステム層**：`sudo` 不要で `eza` / `bat` / `btop` / `fastfetch` のモダン CLI 群を導入；`qt5ct` + `Fusion` + 21 カラースロット + 角丸 QSS で Qt5 アプリの違和感を解消（`fastfetch` での整合性確認）；VS Code & Cursor のコメントを壊さず `Catppuccin Mocha` とリガチャを非破壊同期；**Chrome のメモリ上書きを防ぐ**オフライン安全スクリプト `apply-chrome-theme.sh`（`--restore` 付き） | ✅ 公開済み |
| 05 | [GRUB・Plymouth・GDM からロック画面までのフルループ構築](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | **起動・ロック画面層**：GRUB `Tela` テーマ導入（**11MB の progressive JPEG で描画失敗する落とし穴**を回避し、Pillow で輝度を落とした `246 KB` baseline JPEG へ変換）；Plymouth `bgrt` のミニマルダーク遷移；**非破壊 GDM カスタマイズ**（`.gresource` 再ビルド + `update-alternatives` + `gdm` 権限分離）；Bash の `set -euo pipefail` 下で `trap RETURN` が未定義変数エラーを起こす罠の解説；ロック画面のシームレスな統合 + **全体ロールバック早見表と 2 台再現チェックリスト** | ✅ 公開済み |

### 第 2 部 · ターミナルと開発ツールの効率化スイート（#6〜#8）

| # | 記事タイトル | 対象レイヤーと主なエンジニアリングポイント | 状態 |
| :-: | :--- | :--- | :-: |
| 06 | [Ubuntu vimplus インストール・設定ガイド](https://hippo0913.com/ja/2026/04/01/linux-tools/vimplus-setup/) | **ターミナル C/C++ IDE 層**：`vimplus` を非侵襲で改造し、旧来の YCM を `coc.nvim` + `clangd` へ置き換え。補完・ジャンプ・ホバー・リネームを整え、`<F7>/<F8>` ブラウザと `glow` ターミナルのデュアルモード Markdown プレビューを統合 | ✅ 公開済み |
| 07 | [Neovim へ移行せずに実現：定番 Vim 9 + vimplus を非侵襲でモダンなダークすりガラス調エディタに改造する](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | **ターミナルエディタ外観・性能層**：3 つのユーザーカスタムファイルのみを編集し、`Catppuccin Mocha` の階層透過、角丸ダーク不透明な `coc.nvim` フローティングウィンドウ、角丸カプセル型 Airline、Vim 9 ネイティブ `leadmultispace` インデントガイド、約 130ms コールドスタート、2 台実測の 2MB 超 Buffer 単位大容量ファイル 33.7ms 即時オープン保護を実装 | ✅ 公開済み |
| 08 | [Ubuntu 定番開発ソフトのエンドツーエンド外観統一と効率化実践：VS Code / Cursor / tmux / Git Delta / fzf / Typora オールインワン構築](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | **フルスタック開発ツール効率化・仕上げ層**：VS Code & Cursor の細部チューニングと両端での `clangd` 統一、プラグイン不要のネイティブ `tmux` カプセル型ステータスバーと True Color／波線アンダーライン／デュアルチャネルクリップボード、`delta`/`fzf`/`fd`/`zoxide`/`bat` ターミナル効率化チェーン、さらに Typora / Guake / gedit のビジュアル仕上げ | ✅ 公開済み |

---

## 読み方と再現の進め方

- **Ubuntu を新規インストールしたばかりで、主力開発ワークステーションを一から揃えたい方**：`#1 → #2 → #3 → #4 → #5` の順に進めるのがおすすめです。まず GNOME 拡張とウィンドウ操作の基盤を整え、次にデスクトップ外観、フォントと IME、アプリエコシステム、起動〜ロック画面のフルループを構築し、最後に `#5` 末尾の 2 台再現チェックリストで総点検します。続けて `#6 vimplus`、`#7 Vim 9 外観・性能編`、`#8 定番開発ソフトの外観統一と効率化` まで一気に揃えてください。
- **手元の特定トラブルだけをピンポイントで解決したい方**：最初から順番に辿る必要はありません。症状に合わせて該当記事へ直接ジャンプできます。
  - **OS 導入直後に入れるべき拡張機能を知りたい、X11/Wayland の選び方や GNOME のメモリ消費を抑えたい** → [#1](https://hippo0913.com/ja/2026/04/02/linux-tools/gnome-setup/) へ。
  - **Nautilus と Nemo でブラーの濃さが違う、22.04 で Nautilus にブラーが効かない、またはトップバーに残像が出る** → [#2](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) の `WM_CLASS` 大文字・小文字判定、X11 色深度、`hacks-level=3` 解説へ。
  - **`fonts.conf` に `<alias>` を書いても `Noto Sans CJK SC` にフォールバックする、カラー絵文字が空白になる、Chrome の `Ctrl+C` や `Win+D` が効かない** → [#3](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) へ。
  - **Qt5 アプリだけ白背景で浮いてしまう、Chrome の `Preferences` を直接編集しても再起動で元に戻る** → [#4](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) の `qt5ct` カラーパレット設定とオフラインスクリプトへ。
  - **GRUB の高解像度壁紙で画面が真っ黒になる、GDM をカスタマイズしたいが OS 更新で壊したくない、シェルスクリプトの `trap RETURN` で未定義変数エラーが出る** → [#5](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) へ。
  - **YCM のローカルビルドなしで Vim の C/C++ + Markdown 環境を手早く構築したい** → [#6](https://hippo0913.com/ja/2026/04/01/linux-tools/vimplus-setup/) へ。
  - **Neovim へ移行せず、定番の Vim 9 + `vimplus` を Catppuccin ダークすりガラス調に仕上げつつ大容量ファイルでのフリーズも防ぎたい** → [#7](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) へ。
  - **VS Code / Cursor の細部設定、プラグイン不要の `tmux` カプセル型ステータスバー、`git-delta` / `fzf` / `zoxide` 効率化チェーン、Typora / Guake / gedit まで一気に統一したい** → [#8](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) へ。

👉 基礎編から始める：[Ubuntu 22.04 GNOME デスクトップ環境構築・設定ガイド](https://hippo0913.com/ja/2026/04/02/linux-tools/gnome-setup/) ｜ エンドツーエンド発展編へ進む：[デスクトップのビジュアル基盤、すりガラス調ブラーと 2 つのファイルマネージャーの落とし穴](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)

---

## ワンコマンド再現とオープンソースリポジトリ

本連載で扱うすべてのターミナル、エディタ、IDE、デスクトップ外観カスタマイズ設定および厳選ソフトウェア構成を、サードパーティ依存ゼロ（Python 3 標準ライブラリのみ）のモジュール型移行リポジトリとして整理・公開しています。**Ubuntu 22.04（GNOME 42 / Python 3.10）** および **Ubuntu 24.04（GNOME 46 / Python 3.12）** の両バージョンで実機検証済みです。

- オープンソースリポジトリ：**https://github.com/hippo0913/dotfiles**
- 対話式メニュー（`./run.py`）、CLI スイートのみ（`--profile cli`）、フルデスクトップスイート（`--profile desktop`）、読み取り専用の環境診断（`--check`）、書き込みなしの差分プレビュー（`--dry-run`）、オフラインアセットバンドル（`--assets-tar`）、さらにタイムスタンプ付き自動バックアップとワンコマンド・ロールバックスクリプト（`restore.sh`）に対応しています。

```bash
git clone https://github.com/hippo0913/dotfiles.git ~/dotfiles
cd ~/dotfiles
./run.py --check                  # まずは読み取り専用で環境診断
./run.py --dry-run --profile cli  # 変更内容を事前プレビュー
./run.py                          # 対話式メニューから必要な項目を導入
```

---

*更新履歴：2026-12-04 半透明 GTK3 テーマ環境における gedit / Chrome のコントラスト回避策と、依存ゼロのワンコマンド再現用オープンソースリポジトリ（`hippo0913/dotfiles`）を追記しました。全 8 回の本文はすべて Ubuntu 22.04 / 24.04 の 2 台の実機で動作検証済みです。*

---

元記事：[Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)（7 言語アーカイブ：[hippo0913.com/ja/](https://hippo0913.com/ja/)）
