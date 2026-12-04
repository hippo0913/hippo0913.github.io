---
title: Ubuntu 22.04 GNOME デスクトップ環境構築・設定ガイド
date: 2026-04-02 16:00:00
updated: 2026-11-30 21:35:00
tags:
  - Linux 環境
categories:
  - Linux ツール
series: ubuntu-gnome
series_index: 1
description: Ubuntu 22.04 / GNOME 42.9 / X11 をベースとしたデスクトップ環境の設定ガイドです。おすすめの GNOME 拡張機能、テーマと外観のカスタマイズ、よく使う gsettings 設定、実運用での落とし穴まで網羅しています。
cover: /img/covers/linux-tools.webp
---

> hippo：Ubuntu デスクトップをインストールしたままデフォルトで使うのは、どこか物足りなく感じますよね。本記事では、GNOME デスクトップ環境をカスタマイズする一連の手順をまとめています。順番に進めていくだけで、使いやすく見た目も整ったデスクトップに仕上がります。

---

## 1. GNOME デスクトップ環境とは

GNOME は Ubuntu のデフォルトのデスクトップ環境です。標準状態でもそのまま使えますが、システムモニターがない、ウィンドウ切り替えの見た目が味気ない、拡張機能の管理が手間になるなど、細かな点で物足りなさを感じることがあります。

本記事では、GNOME デスクトップ環境の外観カスタマイズ、拡張機能の導入、よく使う設定項目を一通り解説します。筆者の実環境（Ubuntu 22.04 LTS / GNOME 42.9 / X11）をベースにしており、手順どおりに進めるだけで快適なデスクトップ環境を構築できます。

<!-- more -->

---

## 2. システム情報の確認

設定を始める前に、現在の環境を確認しておきます。ここで取得した情報は後続の手順で使用します。

```bash
# システムバージョン
lsb_release -a

# GNOME バージョン
gnome-shell --version

# セッション種別（X11 または Wayland。一部拡張機能の互換性に影響）
echo $XDG_SESSION_TYPE

# インストール済み拡張機能
gnome-extensions list
```

---

## 3. アニメーションの高速化

GNOME Shell / St がサポートするアニメーション速度倍率の環境変数（スローダウン係数）を利用すれば、追加の拡張機能をインストールせずにウィンドウアニメーションを高速化できます。`1.0` 未満の値を指定すると高速になり、たとえば `0.75` を設定するとアニメーションの所要時間が元の 75% に短縮されます。

`/etc/environment` を編集し、以下の 1 行を追記します。

```ini
GNOME_SHELL_SLOWDOWN_FACTOR=0.75
```

変更後、一度ログアウトして再ログインすると設定が反映されます。`/etc/environment` を使用する理由は、GNOME Shell が GDM（ディスプレイマネージャー）から起動されるためシェルの設定ファイルを経由しないのに対し、`/etc/environment` は PAM によって読み込まれ、すべてのログインセッションに適用されるためです。アニメーション自体を完全にオフにしてキビキビ動作させたい場合は、次のコマンドを直接実行することもできます。

```bash
gsettings set org.gnome.desktop.interface enable-animations false
```

---

## 4. テーマと外観

### 4.1 基本的な外観設定

```bash
# GTK テーマ（Ubuntu 標準のブルーバリエーション）
gsettings set org.gnome.desktop.interface gtk-theme 'Yaru-blue'

# アイコンテーマ
gsettings set org.gnome.desktop.interface icon-theme 'Yaru-blue'

# ダークモード
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'

# ウィンドウボタン配置（左上：アイコン + 最小化 + 最大化 + 閉じる）
gsettings set org.gnome.desktop.wm.preferences button-layout 'icon:minimize,maximize,close'

# トップバーに曜日と秒を表示
gsettings set org.gnome.desktop.interface clock-show-weekday true
gsettings set org.gnome.desktop.interface clock-show-seconds true
```

### 4.2 サードパーティ製テーマのインストール

Adw-gtk や Catppuccin などのサードパーティ製テーマを使用する場合は、事前に User Themes 拡張機能を有効化しておく必要があります（次節を参照）。テーマファイルは以下のパスに配置します。

| 種類 | パス | 説明 |
|------|------|------|
| GTK 3 テーマ | `~/.themes/<テーマ名>/gtk-3.0/` | `gsettings` の `gtk-theme` で適用 |
| GTK 4 / libadwaita テーマ | `~/.config/gtk-4.0/` | テーマ内の `gtk.css`、`gtk-dark.css` および `assets/` をこのディレクトリへコピーまたはシンボリックリンク |
| Shell テーマ | `~/.themes/<テーマ名>/gnome-shell/` | User Themes 拡張機能を有効化することで適用 |
| アイコンテーマ | `~/.icons/`（または `~/.local/share/icons/`） | `icon-theme` で適用 |

サードパーティ製 Shell テーマを適用するコマンドは次のとおりです。

```bash
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name 'テーマ名'
```

---

## 5. GNOME 拡張機能

### 5.1 インストール方法

**方法 1：Extension Manager クライアント（最も手軽・おすすめ）**

Ubuntu 22.04 の公式リポジトリには GUI の拡張機能マネージャーが用意されています。ブラウザプラグインに依存せず、Snap 版 Firefox のサンドボックス通信制限も受けません。

```bash
sudo apt install gnome-shell-extension-manager
```

インストール後、アプリケーションメニューから **Extension Manager** を開き、**Browse** タブに切り替えれば、拡張機能を検索してワンクリックでインストールできます。

**方法 2：ブラウザ経由でインストール**

Ubuntu 22.04 の公式リポジトリにおけるホスト連携パッケージ名は `chrome-gnome-shell` です（注：`gnome-browser-connector` へ改名されたのは Ubuntu 22.10 以降です）。

```bash
sudo apt install chrome-gnome-shell
```

インストール後、ブラウザに **GNOME Shell integration** 拡張機能を追加し、https://extensions.gnome.org へアクセスして目的の拡張機能を検索し、トグルスイッチを切り替えるだけで導入できます（Snap 版ブラウザを使用していて接続エラーが出る場合は、方法 1 を利用する方が確実です）。

**方法 3：コマンドラインから手動インストール**

```bash
# 拡張機能の zip をダウンロード
wget -O ext.zip "https://extensions.gnome.org/download-extension/UUID.shell-extension.zip?version_tag=TAG"

# ローカル拡張機能ディレクトリへ展開
mkdir -p ~/.local/share/gnome-shell/extensions/UUID
unzip ext.zip -d ~/.local/share/gnome-shell/extensions/UUID

# GNOME Shell を再起動（X11 のみ有効。Wayland では再ログインが必要）
killall -HUP gnome-shell

# 有効化
gnome-extensions enable UUID
```

### 5.2 拡張機能管理でよく使うコマンド

```bash
gnome-extensions list              # インストール済み拡張機能をすべて表示
gnome-extensions list --enabled    # 有効化済みのみ表示
gnome-extensions info <UUID>       # 拡張機能の詳細を表示
gnome-extensions enable <UUID>     # 有効化
gnome-extensions disable <UUID>    # 無効化

# アンインストール：ディレクトリを直接削除
rm -rf ~/.local/share/gnome-shell/extensions/<UUID>     # ユーザー単位インストール
sudo rm -rf /usr/share/gnome-shell/extensions/<UUID>    # システム単位インストール
```

### 5.3 おすすめ拡張機能リスト

筆者が実際に使用している 14 個の拡張機能です。

| 拡張機能 | 用途 | 入手元 |
|------|------|------|
| Applications Menu | トップバーのアプリ分類メニュー | システム標準 |
| User Themes | サードパーティ製 Shell テーマの読み込みを有効化 | システム標準 |
| Native Window Placement | アクティビティ（Overview）画面でウィンドウをコンパクトに配置 | システム標準 |
| Ubuntu Dock | 画面左側のドック（タスクバー） | Ubuntu デフォルト |
| Vitals | システムモニター（温度・CPU・メモリ） | 手動インストール |
| Coverflow Alt-Tab | Alt+Tab による 3D ウィンドウ切り替えエフェクト | 手動インストール |
| AppIndicator Support | システムトレイアイコンのサポート | 手動インストール |
| Logo Menu | 画面左上のディストリビューションアイコンメニュー | 手動インストール |
| Lunar Calendar（旧暦） | トップバーに旧暦を表示 | 手動インストール |
| Add to Desktop | 右クリックからアプリをデスクトップに追加 | 手動インストール |
| Workspace indicator | トップバーのワークスペースインジケーター | 手動インストール |
| Compiz windows effect | ウィンドウの揺れエフェクト | 手動インストール |
| Compiz magic lamp | 最小化時の魔法のランプ（ゼリー風）エフェクト | 手動インストール |
| Lock screen background | ロック画面の壁紙カスタマイズ | 手動インストール |

---

## 6. よく使う gsettings 設定

### 6.1 ウィンドウ管理

```bash
# ウィンドウスナップ（画面端へドラッグで自動半画面/最大化）
gsettings set org.gnome.mutter edge-tiling true

# 新規ウィンドウを中央配置
gsettings set org.gnome.mutter center-new-windows true

# ワークスペースを 1 個に固定（複数ワークスペースを使わない場合は動的ワークスペース無効化を推奨）
gsettings set org.gnome.mutter dynamic-workspaces false
gsettings set org.gnome.desktop.wm.preferences num-workspaces 1
```

### 6.2 ファイルマネージャー（Nautilus）

```bash
# 隠しファイルを表示
gsettings set org.gnome.nautilus.preferences show-hidden-files true

# デフォルトをリスト表示に設定
gsettings set org.gnome.nautilus.preferences default-folder-viewer 'list-view'
```

### 6.3 カスタムショートカットキーの例

```bash
# Ctrl+Alt+T でターミナルを起動
gsettings set org.gnome.settings-daemon.plugins.media-keys custom-keybindings \
  "['/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/']"
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ name 'Terminal'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ command 'gnome-terminal'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ binding '<Control><Alt>t'
```

---

## 7. よくある落とし穴と対処法

### 7.1 GNOME Shell のメモリ使用量が高すぎる場合

```bash
# メモリ使用量を確認
ps aux | grep gnome-shell

# 拡張機能の競合切り分け：いったん全無効化してから 1 つずつ有効化
gnome-extensions list --enabled | while read ext; do gnome-extensions disable "$ext"; done
# その後 1 つずつ有効化し、メモリ消費の大きい拡張を特定
```

### 7.2 X11 と Wayland の選択

Ubuntu 22.04 ではデフォルトで Wayland が有効になっていますが、一部の拡張機能（Compiz 系エフェクトなど）は X11 環境の方が互換性に優れています。ログイン画面右下の歯車アイコンからセッションを切り替えられます。

- **X11**：`killall -HUP gnome-shell` で Shell を再起動でき、拡張機能の互換性が高い
- **Wayland**：安全性や描画の滑らかさに優れる一方、一部拡張機能が非対応で、Shell がクラッシュした場合は再ログインが必要

Compiz 系の拡張機能を使う場合は、X11 に切り替えることをおすすめします。

### 7.3 拡張機能をインストールしても反映されない場合

手動でインストールした拡張機能は、GNOME Shell を再起動しないと認識されません。
- X11：`killall -HUP gnome-shell`
- Wayland：ログアウトして再ログイン

---

## 8. 設定のバックアップと復元

カスタマイズが完了したら、`dconf dump` を使って GNOME の設定を丸ごとエクスポートしておきましょう。個別に `gsettings get` を実行するよりも網羅的でそのまま復元できるため、有効な拡張機能の一覧とあわせて保存しておくと便利です。

```bash
# 現在有効な拡張機能一覧をエクスポート
gnome-extensions list --enabled > ~/gnome-extensions.list

# /org/gnome/ 配下のデスクトップと拡張機能設定を丸ごとエクスポート
dconf dump /org/gnome/ > ~/gnome-dconf.ini
```

新しい環境で対応する拡張機能をインストールしたあと、次の 1 行のコマンドだけで外観・ショートカットキー・ウィンドウ設定をすべて復元できます。

```bash
dconf load /org/gnome/ < ~/gnome-dconf.ini
```

---

*最終更新：2026-11-30*
---

## シリーズナビゲーション

- 目次：[Ubuntu 開発ワークステーション構築 · 目次](/ja/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- 次の記事：[Ubuntu GNOME ダークすりガラス調デスクトップ骨格と 2 つのファイルマネージャー透明度統一の落とし穴（22.04 / 24.04）](/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)
