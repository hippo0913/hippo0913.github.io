---
title: "Ubuntu Fcitx5 IME トラブル解決早見表"
date: 2026-12-10 20:15:00
updated: 2026-12-10 20:15:00
tags:
  - Linux 環境
  - ワークフローと入門
categories:
  - Linux ツール
series: ubuntu-gnome
series_index: 10
description: "Ubuntu 22.04/24.04・Wayland 対応の Fcitx5 障害早見表。環境変数、フロントエンド不足、Chrome/VS Code/Qt5 入力不能と Rime 障害を解説。"
cover: /img/ubuntu-gnome/08-fcitx5-troubleshooting-cover.webp
---

Ubuntu GNOME デスクトップに `fcitx5` を導入したあと、最も多い悩みは「まったく使えない」ことではなく、**アプリによって効いたり効かなかったりする**点です。ターミナルやテキストエディタでは普通に中国語を入力できるのに、Chrome・VS Code・Qt5・Snap/AppImage アプリへ切り替えた途端、`Ctrl+Space` を押しても無反応になったり、変換候補ウィンドウが画面の左下隅へ飛んだりします。

本記事ではフォント選定やダークスキンのカスタマイズは扱いません（詳細は [Ubuntu フォント描画・fontconfig 強バインディング・fcitx5 美化とショートカット](/ja/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) を参照してください）。以下では **現象 → 原因 → 最小修正コマンド → 検証方法** の流れで、すぐ引けるトラブル解決早見表として整理しました。記載しているパッケージ名・パス・診断出力はすべて **Ubuntu 22.04.5 LTS（`fcitx5 5.0.14` + `fcitx5-rime 5.0.11` + GNOME X11）** の実機で確認しており、**Ubuntu 24.04 / Wayland** との差分も併記しています。関連テンプレートは [`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)（`--only fonts-ime`）にまとめています。

| 頻出する現象 | 主な原因 | 該当セクション |
| :--- | :--- | :-: |
| 導入直後にトレイアイコンは出るが、全アプリで中国語入力に切り替わらない | `im-config` が `ibus` のまま、またはセッション環境変数が未反映 | [2. 環境変数と IBus 競合](#2-導入後に中国語入力へ切替不能：im-config-と-IBus-の競合) |
| ターミナルでは入力できるが、GTK / Qt5 アプリでは完全に無反応 | `fcitx5-frontend-gtk3/gtk4/qt5` が未導入、またはサードパーティアプリが独自 Qt ライブラリを内蔵 | [3. GTK / Qt フロントエンド不足](#3-一部アプリで入力不能：GTK-Qt-フロントエンドと内蔵ライブラリ) |
| Wayland 環境の Chrome / VS Code / Electron で入力できない、または候補枠がずれる | Electron / Chromium で Wayland IME プロトコルが未有効、または Snap サンドボックスの制約 | [4. Chrome / VS Code 対応](#4-Chrome・VS-Code・Electron-の-X11-Wayland-対策) |
| Chrome アドレスバーで `Ctrl+C` が効かない、またはウィンドウ切替で入力状態が混ざる | インライン `Preedit` がアドレスバー選択と競合、または `ShareInputState` が有効のまま | [5. Preedit とショートカット競合](#5-Preedit-のキー奪取、ウィンドウ間状態共有とショートカット競合) |
| `fcitx5-rime` の設定変更が反映されない、または再起動後にデフォルトのピンインへ戻る | Rime の再デプロイ（Deploy）未実行、または YAML インデント不備によるフォールバック | [6. Rime とホットリロード](#6-fcitx5-rime-のデプロイ不発とデーモン再起動) |

<!-- more -->

---

## 1. まず 30 秒の環境診断：設定を闇雲に変えない

IME トラブルを切り分ける際、最初から `/etc/profile` や `~/.bashrc` を手当たり次第に編集するのは避けるべきです。Fcitx5 付属の診断ツール `fcitx5-diagnose` に加え、`im-config` と環境変数を確認すれば、プロセス・環境変数・フロントエンドモジュールのどこに問題があるかを 30 秒ほどで特定できます。

```bash
# 1. 現在のセッション種別と主要な IM 環境変数を確認
echo "SESSION=$XDG_SESSION_TYPE"
env | grep -E '^(GTK_IM_MODULE|QT_IM_MODULE|XMODIFIERS|SDL_IM_MODULE)=' | sort

# 2. アクティブな入力フレームワークを確認（1 行目がシステム標準、2 行目が現ユーザーの有効設定）
im-config -m | head -n 2

# 3. 導入済みの fcitx5 フロントエンドパッケージを確認
dpkg -l 'fcitx5-frontend-*' 2>/dev/null | awk '/^ii/{print $2, $3}'

# 4. fcitx5-diagnose の全体診断を実行（Fcitx の稼働状態と GTK3/Qt5 フロントエンド欄に注目）
LC_ALL=C fcitx5-diagnose | grep -E '^#|not running|Cannot find'
```

正常な Ubuntu 22.04 X11 デスクトップ環境では、最初の 3 コマンドの出力はおおよそ次のようになります。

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

ここで出力行が欠けていたり、値が `ibus` になっていたり、`fcitx5-diagnose` で `Fcitx5 is not running` と出ていれば、該当する以下のセクションへ進んで対処してください。なお Ubuntu 22.04 の `fcitx5-diagnose` では、Qt4 モジュールと GTK4 の `immodules.cache` が見つからない旨の警告が必ず出ますが（22.04 には Qt4 が含まれず、GTK4 はキャッシュファイル自体を使用しません）、既知のノイズなので無視して問題ありません。

---

## 2. 導入後に中国語入力へ切替不能：`im-config` と IBus の競合

### 1. 現象と原因

Ubuntu GNOME には標準で `ibus` が入っています。`apt` で `fcitx5` を入れて手動起動するとトレイアイコン自体は表示されるものの、再ログイン後に `GTK_IM_MODULE` や `QT_IM_MODULE` が空のまま、あるいは `ibus` を向いたままになり、切替キーを押しても無反応になるケースがよくあります。

### 2. 最小修正

まずユーザーレベルの入力フレームワークを `fcitx5` へ切り替え、GUI セッション起動前に環境変数が読み込まれるようにします。**`IM_MODULE` を `~/.bashrc` に書いてはいけません**――`.bashrc` は対話シェルでしか読まれないため、デスクトップランチャーから起動した Chrome や VS Code には一切引き継がれません。

```bash
# 1. 現在のユーザーの入力フレームワークを fcitx5 に設定
im-config -n fcitx5

# 2. ~/.xinputrc への反映結果を確認
cat ~/.xinputrc
```

カスタムデスクトップ環境や Wayland セッションなどで、ログイン後も `env` に変数が現れない場合は、`~/.config/environment.d/fcitx5.conf` に systemd ユーザー環境変数を追記します（ログアウト・再ログイン後に反映）。

```ini
# X11 セッションでは 3 項目とも設定推奨。純 Wayland セッションは第 4 節を参照
GTK_IM_MODULE=fcitx
QT_IM_MODULE=fcitx
XMODIFIERS=@im=fcitx
SDL_IM_MODULE=fcitx
```

{% note info %}
**環境変数の値は `fcitx5` ではなく `fcitx` を指定します**：Fcitx5 の GTK/Qt フロントエンドモジュールは意図的に `fcitx` というモジュール名を引き継いでいます（`/usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules.cache` を確認すると、`im-fcitx5.so` が `fcitx` と `fcitx5` の両方を登録していることが分かります）。`fcitx` を指定するのが最も互換性が高く安定します。
{% endnote %}

### 3. `apt purge ibus` は実行すべきか？

**`ibus` とその依存パッケージを直接アンインストールしてはいけません**。Ubuntu GNOME では `ubuntu-desktop` や `gnome-shell` が一部の `ibus` ライブラリに強く依存しているため、`purge ibus` を実行するとデスクトップコンポーネントまで連鎖的に削除される恐れがあります。`im-config -n fcitx5` でフレームワークを切り替え、`pgrep -a ibus-daemon` で競合プロセスが常駐していないことだけ確認すれば十分です。

---

## 3. 一部アプリで入力不能：GTK / Qt フロントエンドと内蔵ライブラリ

### 1. ディストリビューション標準フロントエンドの不足

GNOME Terminal や Terminator などの端末は GTK3 を使いますが、古いアプリは GTK2、新しい GNOME アプリは GTK4、各種ツール系アプリは Qt5 や Qt6 を使います。対応するフロントエンドパッケージが 1 つ欠けているだけで、そのツールキットを使うアプリ群すべてで入力できなくなります。

```bash
# Ubuntu 22.04 で主要なフロントエンドを一括導入
sudo apt update
sudo apt install -y \
  fcitx5-frontend-gtk2 \
  fcitx5-frontend-gtk3 \
  fcitx5-frontend-gtk4 \
  fcitx5-frontend-qt5

# Ubuntu 24.04 では Qt6 フロントエンドも追加（22.04 公式リポジトリには未収録）
sudo apt install -y fcitx5-frontend-qt6
```

導入後、中核となる `.so` ファイルが配置されているか確認します。

```bash
ls -l \
  /usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules/im-fcitx5.so \
  /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so
```

### 2. 独自 Qt ライブラリを同梱するサードパーティ製アプリ（AppImage / 商用ツールに多い）

これは Linux 開発者が最も踏みがちな隠れた落とし穴です。システムに `fcitx5-frontend-qt5` が入っているのに、独立パッケージ化された一部の Qt アプリ（クローズドソースのクライアント、旧世代の可視化ツール、独自ビルドの Qt5 ソフトなど）だけ入力できないことがあります。

原因はシンプルで、アプリ側のインストールディレクトリ内に自前の `libQt5Core.so` と `plugins/platforminputcontexts/` を同梱しており、システム側の `/usr/lib/x86_64-linux-gnu/qt5/plugins/` を一切参照していないためです。

切り分けと修正は次の 2 ステップで行います。

```bash
# 1. 対象アプリ同梱の platforminputcontexts ディレクトリを検索（実際の導入先へ置換）
find /opt/<app-dir> -type d -name platforminputcontexts 2>/dev/null

# 2. バイナリ互換を確認した上で、システムの fcitx5 Qt5 プラグインをシンボリックリンクして検証
ln -s /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so \
  /opt/<app-dir>/plugins/platforminputcontexts/
```

アプリ内蔵の Qt バージョンとシステム側 `libQt5Core` の ABI が合わない場合、ターミナルから起動すると `Cannot mix incompatible Qt library` エラーが出ます。その場合はまず作成したシンボリックリンクを削除し、バージョンが一致するプラグインを用意するか、応急処置として `QT_IM_MODULE=xim` へフォールバックします（入力は可能になりますが、変換候補枠がカーソルに追従しません）。Qt5 全体の配色と環境変数の連携については [ターミナル CLI、Qt5 の統一、VS Code／Cursor・Chrome のダーク一体化](/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) も参照してください。

---

## 4. Chrome・VS Code・Electron の X11 / Wayland 対策

### 1. まず現在のセッションが X11 か Wayland かを確認

```bash
echo "$XDG_SESSION_TYPE"
```

- **X11（Ubuntu 22.04 の標準構成や GPU ドライバによる X11 フォールバック環境）**：前述の 3 つの環境変数（`GTK_IM_MODULE=fcitx`、`QT_IM_MODULE=fcitx`、`XMODIFIERS=@im=fcitx`）が GUI セッションに反映されており、Snap 隔離版でなければ、公式 `.deb` 版の Chrome と VS Code はほぼそのまま動作します。
- **Wayland（Ubuntu 24.04 のデフォルトデスクトップなど）**：Chromium / Electron アプリは既定で XWayland 経由になったり、ネイティブ Wayland で起動しても `text-input` プロトコルが有効になっていなかったりします。その結果、**英数字は打てるのに中国語へ切り替えられない、あるいは候補枠が左上隅に固定される**症状が出ます。

### 2. Wayland 環境における Electron / Chromium の起動フラグ

以下の Wayland 設定は Chromium / Fcitx5 公式ドキュメントおよびコミュニティの既知事例をもとに整理しています（著者の主力環境は GNOME X11 であり、コンポジタによって挙動が異なるため、まずはターミナルから単発起動で検証してから恒久化してください）。

```bash
# ターミナルから VS Code を単発テスト（動作確認後に .desktop へ反映）
code --ozone-platform=wayland --enable-wayland-ime

# ターミナルから Google Chrome を単発テスト（ネイティブ Wayland 化には ozone-platform の併用が必須）
google-chrome --ozone-platform=wayland --enable-wayland-ime
```

比較的新しい Chromium / Electron（`text-input-v3` 対応版）であれば、`--wayland-text-input-version=3` の併用も有効です。なお Ubuntu 公式の `.deb` パッケージは Arch Linux のような `~/.config/chrome-flags.conf` や `code-flags.conf` を**読み込みません**。動作確認ができたら、システム側の `.desktop` をユーザーディレクトリへコピーし、`Exec=` 行を編集してください。

```bash
mkdir -p ~/.local/share/applications
cp /usr/share/applications/google-chrome.desktop ~/.local/share/applications/
cp /usr/share/applications/code.desktop ~/.local/share/applications/
# 上記のユーザー側 .desktop を開き、Exec= 行に --ozone-platform=wayland --enable-wayland-ime を追記
```

Chrome については、アドレスバーから `chrome://flags` を開き、`Preferred Ozone platform`（`#ozone-platform-hint`）を `Auto` または `Wayland` に変更する方法もあります。

{% note warning %}
**GNOME Wayland と KDE / wlroots の違い**：**KDE Plasma（KWin）/ Sway / Hyprland** のように `zwp_input_method` プロトコルをサポートする Wayland コンポジタでは、グローバルな `GTK_IM_MODULE=fcitx` を外して `XMODIFIERS=@im=fcitx` だけを残し、ネイティブアプリに Wayland の `text-input` を使わせる構成が推奨されます。一方 **Ubuntu 24.04 GNOME（Mutter）** は既定でこのプロトコルをサードパーティ製 IME へ開放していないため、闇雲に `GTK_IM_MODULE` を消すと逆に入力不能になることがあります。GNOME Wayland で候補枠がずれる場合は、**Input Method Panel（Kimpanel）** 拡張を導入するか、Electron / VS Code に `--ozone-platform=wayland` を付けず XWayland 経由＋環境変数で動かすのが現実的です。
{% endnote %}

### 3. Snap 版 VS Code / ブラウザで入力できない場合

Ubuntu ソフトウェアセンター経由で入れたアプリは Snap パッケージになっていることが多くあります。`.deb` 版では動くのに Snap 版だけ反応しない場合は、まずインストール元を確認します。

```bash
snap list | grep -E 'code|chromium|firefox'
```

日常的に使う主力開発ツール（VS Code・Chrome）は公式の `.deb` リポジトリ版へ切り替えるのが最も確実です。サンドボックス隔離に起因する IME・フォント・プロキシ環境変数の欠落トラブルをまとめて回避できます。

---

## 5. Preedit のキー奪取、ウィンドウ間状態共有とショートカット競合

入力不能ではなく「コーディング中に地味にストレスが溜まる」系の不具合は、大半が `~/.config/fcitx5/` 配下の設定調整で解消できます。

| 発生する症状 | 原因 | 対応する設定項目 |
| :--- | :--- | :--- |
| Chrome アドレスバーで `Ctrl+C` によるコピーが時々失敗する | インライン変換（Preedit）と Omnibox の選択イベントがフォーカスを奪い合う | `config` の `[Behavior]` で `PreeditEnabledByDefault=False` を設定 |
| ブラウザでチャット後にターミナルへ戻ると、コマンド入力が中国語になる | ウィンドウ間で入力状態が共有されている、または新規ウィンドウで IME が既定オン | `config` の `[Behavior]` で `ActiveByDefault=False` と `ShareInputState=No` を設定 |
| VS Code で `Ctrl+Space` がコード補完に奪われる | VS Code の既定キーバインドで `Ctrl+Space` が `Trigger Suggest` に割り当て済み | VS Code 側の補完キーを変更するか、Fcitx5 側を `Super+Space` へ変更 |
| 候補枠のフォントがにじむ・豆腐になる、またはウィンドウ切替のたびにポップアップが出る | テーマ指定のフォントが Linux に未導入。フォーカス切替時の案内表示が既定で有効 | `conf/classicui.conf` で `Font="Inter 11"` を指定。`config` の `[Behavior]` で `showInputMethodInformationWhenFocusIn=False` を設定 |

`~/.config/fcitx5/config` を書き換えたら、デスクトップ上のターミナルからホットリロードを実行するだけで反映されます。

```bash
fcitx5-remote -r
```

> 補足：GUI セッションを持たない純 SSH 接続やヘッドレス環境で `fcitx5-remote` を実行すると、デスクトップ DBus に接続できず `Failed to create dbus connection` エラーになります。必ず現在のデスクトップ上のターミナルから実行してください。

---

## 6. `fcitx5-rime` のデプロイ不発とデーモン再起動

`fcitx5-rime`（霧淞ピンイン、四葉草などのスキーマ）を運用していると、`~/.local/share/fcitx5/rime/default.custom.yaml` を編集しても変化がない、あるいは再起動後に突然デフォルトの繁体字 Luna Pinyin へ戻ってしまうケースがあります。

切り分けの手順はシンプルです。

```bash
# 1. Rime 設定ディレクトリ内の YAML 構文をチェック（python3 + PyYAML 環境でそのまま実行可能）
python3 -c 'import os, glob, yaml; [yaml.safe_load(open(f)) for f in glob.glob(os.path.expanduser("~/.local/share/fcitx5/rime/*.yaml"))]; print("YAML OK")'

# 2. 直近の Rime ビルドログを確認（error / invalid を重点的に探す）
ls -lt /tmp/rime.fcitx-rime.* 2>/dev/null | head -n 5

# 3. ホットリロードを実行。トレイ固まりや切替不能時はデーモンを再起動
fcitx5-remote -r
# 改善しない場合はプロセスを強制再構築（-d でバックグラウンド実行、-r で既存インスタンス置換）
fcitx5 -dr
```

よく踏む 2 つの注意点も押さえておきましょう。
- **`*.custom.yaml` のインデントは必ず半角スペース 2 つで揃え、Tab を混ぜない**：カスタム YAML の 1 箇所でも構文エラーがあると、Rime はそのパッチファイルを無言でスキップするため、見た目上「設定が効かない」状態になります。
- **スキーマ変更後は必ず Rime の「再デプロイ（Deploy）」を実行する**：`fcitx5-remote -r` は Fcitx5 本体の設定再読込（`ReloadConfig`）しか行わず、Rime の `.bin` 辞書は再コンパイルしません。変更後はトレイアイコンの右クリックメニューから「Deploy（再デプロイ）」を実行するか、`qdbus` / `dbus-send` で `org.fcitx.Fcitx.Rime1.Deploy` を呼び出してください。

---

## 7. ワンコマンド検証とロールバック

設定を終えてログアウト・再ログインしたら、仕上げとして次の 4 点がすべて正常か確認します。

```bash
# 1. fcitx5 プロセスの生存、DBus 応答（1 または 2 を返す）、ibus 競合なしを確認
pgrep -a fcitx5
fcitx5-remote
pgrep -a ibus-daemon || echo "no ibus-daemon conflict"

# 2. セッション環境変数とフレームワーク設定の一致を確認
im-config -m | head -n 2
env | grep -E '^(GTK_IM_MODULE|QT_IM_MODULE|XMODIFIERS)=' | sort

# 3. 主要な GTK3 / Qt5 フロントエンドモジュールの配置を確認
ls -l \
  /usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules/im-fcitx5.so \
  /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so
```

もし変更後に以前より不安定になってしまっても、今回の変更はすべてユーザーディレクトリ配下に収まっているため、次の手順でそのまま初期状態へ戻せます。

```bash
# 1. システム標準の入力フレームワークへ戻す（Ubuntu 標準の ibus など）
im-config -n default

# 2. 今回作成した環境変数設定とユーザー側 .desktop 上書きを削除
rm -f ~/.config/environment.d/fcitx5.conf \
  ~/.local/share/applications/google-chrome.desktop \
  ~/.local/share/applications/code.desktop

# 3. fcitx5 設定をバックアップから復元（変更前に ~/.config/fcitx5 を退避済みの場合）
# rm -rf ~/.config/fcitx5 && cp -a ~/.config/fcitx5.bak ~/.config/fcitx5
```

---

**関連記事**

- [Ubuntu 開発ワークステーション構築 · 目次](/ja/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- [フォント体系、`fontconfig` 強バインディング、`fcitx5` とショートカットの落とし穴](/ja/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)
- [Vim 9 + vimplus 頻出トラブル解決早見表](/ja/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/)
- [コンパニオン OSS ツールキット：hippo0913/ubuntu-dev-workstation-kit](https://github.com/hippo0913/ubuntu-dev-workstation-kit)
