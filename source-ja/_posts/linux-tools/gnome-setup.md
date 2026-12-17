---
title: Ubuntu 22.04 GNOME デスクトップ環境構築・設定ガイド
date: 2026-04-02 16:00:00
updated: 2026-12-17 13:20:00
tags:
  - Linux 環境
categories:
  - Linux ツール
series: ubuntu-gnome
series_index: 1
description: Ubuntu 22.04 GNOME 42.9/X11 設定とカクつき対策：拡張機能、gsettings、orca 誤起動、gnome-shell メモリ監視、すりガラス GPU 実測。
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

# GNOME Shell を再起動（X11 のみ有効・systemd がウィンドウを保持したまま再起動。Wayland は再ログインが必要）
kill -TERM "$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"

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

## 7. よくある落とし穴とパフォーマンス調査（実測アップデート）

このデスクトップ環境をメインの開発機（Ubuntu 22.04 LTS / GNOME 42.9 / X11 / RTX 4060 Ti）で長期間使い続けていると、デスクトップの引っかかりやウィンドウ切り替えのカクつき、GPU 使用率の高止まりが起きやすくなります。ここでは、実際の原因調査で特定した 3 つの主因と対処法をまとめます。

### 7.1 原因不明のカクつき・コンテキストスイッチ急増：誤起動した `orca` スクリーンリーダーを確認

GNOME ではデフォルトで `Alt+Super+S` にスクリーンリーダー `orca` が割り当てられており、ショートカット操作の拍子に誤って有効化しやすいのが厄介です。一度有効になると、`gnome-session-binary` がログインのたびに `orca` を自動起動し続けます。筆者の環境では常駐メモリを `768MiB`（うち `624MiB` が Swap）消費したうえ、デスクトップ全体とターミナルの AT-SPI アクセシビリティイベントを常時監視し続け、スワップイン／アウトも重なってシステム全体のコンテキストスイッチが `43k~66k/s`、ハードウェア割り込みが `24k~33k/s` まで跳ね上がっていました。

まずは状態を確認し、無効化したうえで誤爆防止のためショートカットを空にします。

```bash
# スクリーンリーダーが誤って有効になっていないか、orca が稼働中かを確認
gsettings get org.gnome.desktop.a11y.applications screen-reader-enabled
pgrep -af orca

# スクリーンリーダーを無効化し、再発防止のため Alt+Super+S の割り当てを解除
gsettings set org.gnome.desktop.a11y.applications screen-reader-enabled false
gsettings set org.gnome.settings-daemon.plugins.media-keys screenreader "[]"

# 読み上げ機能が不要なら、pyatspi を手動導入扱いで保護してから orca を削除
sudo apt-mark manual python3-pyatspi
sudo apt-get remove -y orca
```

ここには見落としやすい注意点があります。ローカルで AT-SPI のアクセシビリティツリーに依存するデスクトップ自動化や `pyatspi` スクリプトを動かす場合は、`org.gnome.desktop.interface toolkit-accessibility` を `true` のまま残してください。上記の `apt-mark manual python3-pyatspi` を先に実行しておけば、あとから `apt autoremove` を走らせても `python3-pyatspi` が道連れで削除されません。

### 7.2 GNOME Shell（X11 + NVIDIA）のメモリ増加対策：1 時間ごとの自動リロード監視

Ubuntu 22.04 の `gnome-shell 42.9 + X11 + NVIDIA` という組み合わせでは、緩やかなメモリリークが発生します。ログアウトせずに数日連続稼働させると、`gnome-shell` プロセスが簡単に `3GiB` を超え（調査前の環境では `3,632MiB` まで膨らみ、うち `2,985MiB` が Swap に押し出されていました）、ウィンドウ切り替えのたびに頻繁なページングで動作が重くなります。

切り分けの第一歩として、まずは拡張機能を無効化して個別の拡張機能によるリークを除外します。

```bash
# gnome-shell の物理メモリと Swap 使用量を確認
pid="$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"
grep -E '^(VmRSS|VmSwap):' "/proc/${pid}/status"

# 特定の拡張機能のリークが疑われる場合は、一度すべて無効化して順に切り分け
gnome-extensions list --enabled | while read -r ext; do gnome-extensions disable "$ext"; done
```

拡張機能を無効化しても `gnome-shell` 自体のメモリがじわじわ増え続ける場合は、X11 環境向けに `systemd --user` の定期監視スクリプトを入れておくと安心です。`VmRSS + VmSwap >= 1536MiB` に達しており、かつ画面ロック中またはキーボード・マウスが 5 分間以上アイドル状態のときだけリロードを発火させるため、普段のコーディング中はほとんど気になりません。

ここでは定番の `killall -HUP` や `kill -9` ではなく、あえて `kill -TERM <MainPID>` を使っています。実測では GNOME 42.9 で `org.gnome.Shell.Eval` が無効化されており、`SIGHUP` もリロード信号としては扱われませんでした。一方 `SIGTERM` であれば正常終了（exit 0）し、直後に `org.gnome.Shell@x11.service`（デフォルト設定 `Restart=always`、`RestartSec=0ms`）がウィンドウを保持したまま自動再起動してくれます。コアダンプも残らず、ターミナルプロセスも切れず、`OnFailure` によって全拡張機能が無効化されることもありません。

`~/.local/bin/gnome-shell-mem-guard.sh` を作成し、実行権限（`chmod +x`）を付与します。

```bash
#!/usr/bin/env bash
# X11 専用：gnome-shell の VmRSS+VmSwap が閾値を超え、ロック中またはアイドル時に安全にリロード
set -euo pipefail

readonly THRESHOLD_MB="${THRESHOLD_MB:-1536}"
readonly MIN_IDLE_SEC="${MIN_IDLE_SEC:-300}"
DRY_RUN=0
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=1
fi

log() { printf '[gnome-shell-mem-guard] %s\n' "$*"; }

# Wayland 環境では自動スキップし、強制終了による全ウィンドウ消失を防止
if ! systemctl --user is-active --quiet org.gnome.Shell@x11.service; then
  log "Skip: org.gnome.Shell@x11.service is not active (non-X11 session)."
  exit 0
fi

pid="$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service 2>/dev/null || true)"
if [[ -z "$pid" || "$pid" == "0" || ! -r "/proc/${pid}/status" ]]; then
  log "Skip: unable to locate active gnome-shell PID."
  exit 0
fi

total_mb="$(awk '/^VmRSS:/{r=$2} /^VmSwap:/{s=$2} END{printf "%d\n", int((r+s)/1024)}' "/proc/${pid}/status")"
if (( total_mb < THRESHOLD_MB )); then
  log "OK: gnome-shell (PID=${pid}) total=${total_mb}MiB < threshold=${THRESHOLD_MB}MiB."
  exit 0
fi

# D-Bus 取得失敗時は「未ロック・アイドル 0 秒」とみなして安全側にスキップし、作業を中断しない
locked=0
lock_out="$(gdbus call --session --dest org.gnome.ScreenSaver --object-path /org/gnome/ScreenSaver --method org.gnome.ScreenSaver.GetActive 2>/dev/null || true)"
if [[ "$lock_out" == *"(true,"* ]]; then
  locked=1
fi

idle_out="$(gdbus call --session --dest org.gnome.Mutter.IdleMonitor --object-path /org/gnome/Mutter/IdleMonitor/Core --method org.gnome.Mutter.IdleMonitor.GetIdletime 2>/dev/null || true)"
idle_ms="$(printf '%s' "$idle_out" | sed -En 's/.*uint64 ([0-9]+).*/\1/p')"
idle_sec=$(( ${idle_ms:-0} / 1000 ))

if (( locked == 0 && idle_sec < MIN_IDLE_SEC )); then
  log "Defer: total=${total_mb}MiB >= ${THRESHOLD_MB}MiB, user active (idle=${idle_sec}s)."
  exit 0
fi

if (( DRY_RUN == 1 )); then
  log "DRY-RUN: would send SIGTERM to PID=${pid} (total=${total_mb}MiB, locked=${locked}, idle=${idle_sec}s)."
  exit 0
fi

log "Reloading gnome-shell PID=${pid} (total=${total_mb}MiB, locked=${locked}, idle=${idle_sec}s)."
kill -TERM "$pid"
```

あわせて、`~/.config/systemd/user/gnome-shell-mem-guard.service` と `.timer` を作成します。

```ini
# ~/.config/systemd/user/gnome-shell-mem-guard.service
[Unit]
Description=Reload GNOME Shell (X11) when memory exceeds threshold while idle/locked
After=graphical-session.target

[Service]
Type=oneshot
Environment=THRESHOLD_MB=1536
Environment=MIN_IDLE_SEC=300
ExecStart=%h/.local/bin/gnome-shell-mem-guard.sh
```

```ini
# ~/.config/systemd/user/gnome-shell-mem-guard.timer
[Unit]
Description=Hourly GNOME Shell (X11) memory leak guard timer

[Timer]
OnCalendar=hourly
RandomizedDelaySec=120
Persistent=false

[Install]
WantedBy=timers.target
```

タイマーを有効化し、`--dry-run` を 1 回実行して動作を確認します。

```bash
systemctl --user daemon-reload
systemctl --user enable --now gnome-shell-mem-guard.timer
~/.local/bin/gnome-shell-mem-guard.sh --dry-run
# 出力例：
# [gnome-shell-mem-guard] OK: gnome-shell (PID=1544621) total=454MiB < threshold=1536MiB.

# 1 時間ごとの実行ログを確認
journalctl --user -u gnome-shell-mem-guard.service -n 20
```

この仕組みには実際の制約が 2 つあります。1 つ目は **X11 セッション専用** である点です（Wayland で `gnome-shell` に `SIGTERM` を送ると GUI プロセス全体が強制終了してしまうため、スクリプト冒頭で必ず判定してスキップしています）。2 つ目は、X11 でのリロードではウィンドウやターミナルプロセスこそ落ちないものの、画面が `1~2` 秒ほど暗転する点です。そのため、画面録画中や作業中の割り込みを避ける意味でも、上記のロック判定または 5 分間のアイドル保護は必ず残してください。

### 7.3 `Blur my Shell` の GPU 使用率高止まり：`hacks-level=3` の代償とバランス調整

`Blur my Shell`（以下の実測は GNOME 42.9 上の v47 に基づきます。GNOME 45 以降の新版では内部実装が異なります）を導入しており、ターミナルのすりガラス効果のために `hacks-level=3` を有効にしている場合は、拡張機能のソースコード `~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/extension.js` 内にある `_update_clipped_redraws` を確認してみてください。`HACKS_LEVEL === 3` のとき、この拡張機能は `Meta.add_clutter_debug_flags(..., DISABLE_CLIPPED_REDRAWS, null)` を呼び出してコンポジタの部分再描画を無効化するため、画面上でカーソルが 1 回点滅しただけでも画面全体が再描画されます。

同じ RTX 4060 Ti 環境で拡張機能のパラメータ単体を計測したところ、`hacks-level=3` を切ってトップバー／Dock を静的ぼかしに切り替えただけで、GPU 使用率は `37% / 1211MiB` から `17~20% / 979MiB` まで低下しました。ターミナルのすりガラス効果を残しつつ GPU 負荷も半減させたい場合、もっとも手軽な折衷案は `hacks-level` を `3` から `1` に下げ、アプリケーションぼかしを有効のまま維持することです。

```bash
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 1
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/blur true
```

動的なすりガラスの質感を優先したく、GPU リソースにも余裕がある場合は、`hacks-level=3` のまま 7.2 の 1 時間ごとのメモリ監視でカバーする運用でも十分実用的です。

### 7.4 最適化前後 14.5 時間の夜間連続稼働・実測比較

以下は、`orca` を削除して 7.2 のメモリ監視を有効にし、さらに **`Blur my Shell` の動的すりガラス効果を維持した状態** で 14.5 時間オーバーナイト稼働させたあとのマシン全体の実測比較です（7.3 のぼかしモード単体比較とは異なり、マシン全体の通常負荷ベースの数値です）。

| 実測指標 | 最適化前 | 最適化後（実測） |
| :--- | :--- | :--- |
| コンテキストスイッチ `cs` | `43k~66k/s` | `23k~26k/s`（半減以上） |
| システム割り込み `in` | `24k~33k/s` | `15k~16.5k/s` |
| CPU アイドル率 / 15m ロードアベレージ | `82%~84%` / `2.37` | `90%~91%` / `1.58` |
| `gnome-shell` 総メモリ（RSS+Swap） | `3,632MiB` | `451MiB`（14.5 時間連続稼働後） |
| GPU 使用率 / 温度（すりガラス有効） | `40%` / `55°C` | `36%` / `50°C` |
| `zram0` Swap 使用率 | `98%`（`15.3/15.6GiB`） | `88%`（`13.7/15.6GiB`） |

補足として、デスクトップ側を整理したあとも `zram0` の Swap 使用率が 80% を超えたままの場合は、たいてい `gnome-shell` 以外の要因です。常駐させている複数ブラウザ、IDE、ローカルコンテナサービスなどのメモリ使用量を `ps` や `smem` で優先的に調べてみてください。

### 7.5 X11 vs Wayland と拡張機能の手動リロード

Ubuntu 22.04 のデフォルトは Wayland ですが、一部のビジュアル系拡張機能や古いツールは X11 の方が互換性に優れています（ログイン画面右下の歯車アイコンから切り替え可能です）。拡張機能を手動インストールした直後や、デスクトップを即座にリロードしたい場合はセッションに応じて操作を分けます。

- **X11**：`SIGTERM` を送って systemd に安全に再起動させるのが確実です（開いている全ウィンドウとターミナルプロセスを維持できます）。
  ```bash
  kill -TERM "$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"
  ```
- **Wayland**：Shell のインプレース再起動には非対応のため、拡張機能を反映させるには一度ログアウトして再ログインする必要があります。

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

> **関連記事（エンドツーエンド発展連載）**：この構成をベースに、**GRUB 起動メニュー、Plymouth、GDM ログイン画面、ダークすりガラス調デスクトップ、欧文・CJK 等幅フォントと `fcitx5` IME、さらにターミナル CLI / Qt5 / VS Code & Cursor / Chrome** までをクロスバージョン（Ubuntu 22.04 / 24.04）で一貫して統一し、2 つのファイルマネージャー間の透明度不一致や `fontconfig` 優先順位の上書きといった落とし穴も解決したい場合は、特集連載 👉 [Ubuntu GNOME ダークすりガラス調エンドツーエンド美化実践 · 目次](/ja/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) をあわせてご覧ください。

---

*最終更新：2026-12-17*
---

## シリーズナビゲーション

- 目次：[Ubuntu 開発ワークステーション構築 · 目次](/ja/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- 次の記事：[Ubuntu GNOME ダークすりガラス調デスクトップ骨格と 2 つのファイルマネージャー透明度統一の落とし穴（22.04 / 24.04）](/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)
