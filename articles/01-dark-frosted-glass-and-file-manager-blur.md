---
title: "Ubuntu GNOME ダークすりガラス調デスクトップ骨格と 2 つのファイルマネージャー透明度統一の落とし穴（22.04 / 24.0…"
emoji: "🐧"
type: "tech"
topics: ["ubuntu", "linux", "gnome", "dotfiles"]
published: true
---

:::message
この記事は筆者の技術ブログ [Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) の日本語版クロスポストです。
完全タイトル：Ubuntu GNOME ダークすりガラス調デスクトップ骨格と 2 つのファイルマネージャー透明度統一の落とし穴（22.04 / 24.04）
:::

![](https://hippo0913.com/img/ubuntu-gnome/01-blur-cover.webp)

> hippo：以前、入門向けの記事として [Ubuntu 22.04 GNOME デスクトップ環境構築・設定ガイド](https://hippo0913.com/ja/2026/04/02/linux-tools/gnome-setup/) を執筆し、Extension Manager、User Themes、よく使う `gsettings` 設定を一通り整えました。ただ、デフォルトのブルーグレー基調のデスクトップを長く使っていると、どこか全体の統一感に欠けると感じるようになります。そこで今回、主力機とサブ開発機の 2 台をまとめて**ダークすりガラス調（Dark Frosted Glass）＋夕暮れの海と島の暖色・寒色トランジション**へと、エンドツーエンドのエンジニアリング実践として刷新しました。

本記事は開発ワークステーション構築連載の第 **2** 回（エンドツーエンド発展編の第 1 回）として、まずデスクトップのビジュアル基盤を固めます。一括バックアップとロールバック機構を用意したうえで、GTK / Shell / アイコン / カーソルおよびフローティング Dock を揃え、常駐プロセス不要の GNOME ネイティブ XML で昼夜ダイナミック壁紙を実現し、バージョンをまたぐ `Blur my Shell` を最適化したうえで、最後に最も気になる落とし穴——**単一ペインの Nautilus と 2 ペインの Nemo を並べて開いたとき、すりガラスの透明度が明らかに一致しない問題**——を徹底的に調査し、定量データで解決します。

まずは本記事で対象とする 2 台の実機検証環境を整理しておきます（以降の設定差分はすべてこの 2 つのベースラインに基づきます）。

| 比較項目 | 主力機（環境 A） | サブ開発機（環境 B） |
| :--- | :--- | :--- |
| OS | Ubuntu 22.04.5 LTS（Jammy Jellyfish） | Ubuntu 24.04.5 LTS |
| デスクトップセッション | GNOME Shell 42.9（X11 / Mutter） | GNOME Shell 46.0（X11） |
| ブラー拡張機能 | Blur my Shell v47 | Blur my Shell v78 |
| ファイルマネージャー | Nautilus 42（GTK3）+ Nemo | Nautilus 46（GTK4 / libadwaita）+ Nemo |
| メインターミナル | Terminator 2.1.1 | Terminator 2.1.3 |

デスクトップ全体のビジュアル方針はシンプルです。**昼は暖色系の穏やかな海面、夜は青紫の夕暮れの海と島**を基調とし、トップバー、Dock、ファイルマネージャー、ターミナルなどのツール系ウィンドウは深みのあるチャコールグレーのすりガラス調に統一します。一方でブラウザやコンテンツ閲覧領域は不透明な単色背景を保ち、美しさと長時間のコーディングにおける視認性を両立させます。

---

## 1. 手を動かす前に退路を確保する：一括スナップショットバックアップと `restore.sh`

GNOME デスクトップをカスタマイズする際、最も避けたいのは途中で GTK CSS や `dconf` を崩してしまい元の状態に戻せなくなることです。エンジニアリング上の鉄則として、**設定を変更する前に必ずスナップショットをディスクへ保存し、そのバックアップディレクトリ内に実行可能な `restore.sh` を同梱します**。

以下のスクリプトは、現在の `/org/gnome/` 配下の `dconf` 設定全体に加え、`~/.config/gtk-3.0`、`~/.config/gtk-4.0`、`~/.config/terminator/config` をそのまま `~/.local/share/desktop-theme-backup-<timestamp>/` へアーカイブし（24.04 の `gtk-4.0` で一般的なテーマ用シンボリックリンクを保持するため `cp -a` を使用）、ハードコードされたパスを持たない `restore.sh` を自動生成します。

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
echo "$BDIR から GNOME / GTK / Terminator の設定を復元しました。nautilus -q の実行または再ログインを推奨します。"
EOF

chmod +x "$BDIR/restore.sh"
echo "スナップショット完了：$BDIR"
```

上記の内容を `backup-desktop.sh` として保存し、一度実行しておけば、いつでも元の状態へ戻せる安全網が整います。

---

## 2. 基本外観 3 点セットとフローティング Dock

基礎編の [Ubuntu 22.04 GNOME デスクトップ環境構築・設定ガイド](https://hippo0913.com/ja/2026/04/02/linux-tools/gnome-setup/) で Extension Manager から **User Themes** と **Dash to Dock** を有効化する手順はすでに解説済みのため、ここでは最終的に採用したダーク外観 3 点セットを直接導入します（いずれも `/usr/share` を汚さずユーザーディレクトリ配下にインストールします）。

### 2.1 外観 3 点セットのインストール

**1. GTK / GNOME Shell テーマ：`Fluent-round-Dark`**

`vinceliuice/Fluent-gtk-theme` 製で、控えめな角丸と淡いハイライト枠線がダークすりガラス調の土台として非常によく馴染みます。

```bash
git clone --depth=1 https://github.com/vinceliuice/Fluent-gtk-theme.git /tmp/Fluent-gtk-theme
cd /tmp/Fluent-gtk-theme
# 22.04 では角丸ダークテーマを ~/.themes/ へインストール
./install.sh -c dark --tweaks round
# 24.04 で GTK4 / libadwaita にも同時適用する場合は -l オプションを追加
```

**2. アイコンテーマ：`Colloid-Dark`（デフォルトの定番スカイブルーフォルダ）**

`vinceliuice/Colloid-icon-theme` 製です。あえて `-t default` を指定して標準のスカイブルーフォルダを残しています。深いチャコールグレーのすりガラス調ウィンドウ上で視認性が高く、後続のターミナルや Qt5 で使うスカイブルーのアクセントカラーとも調和します。

```bash
git clone --depth=1 https://github.com/vinceliuice/Colloid-icon-theme.git /tmp/Colloid-icon-theme
cd /tmp/Colloid-icon-theme
./install.sh -t default
```

**3. カーソルテーマ：`Bibata-Modern-Ice`（32px）**

`ful1e5/Bibata_Cursor` の Release から `Bibata-Modern-Ice.tar.xz` をダウンロードし、`~/.icons/`（または `~/.local/share/icons/`）へ展開します。白い縁取りとアイスブルーの質感がダーク壁紙やダークエディタ上で視認しやすく、`cursor-size=32` でちょうどよいサイズ感になります。

### 2.2 テーマ適用と Dash to Dock の細かな調整

3 点セットが揃ったら、`gsettings` を使ってテーマ、アイコン、カーソル、フローティング Dock の設定を一括適用します。

```bash
# ダークモード設定とテーマ 3 点セットを有効化
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'
gsettings set org.gnome.desktop.interface gtk-theme 'Fluent-round-Dark'
gsettings set org.gnome.desktop.interface icon-theme 'Colloid-Dark'
gsettings set org.gnome.desktop.interface cursor-theme 'Bibata-Modern-Ice'
gsettings set org.gnome.desktop.interface cursor-size 32

# User Themes を有効化し Shell テーマを適用
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name 'Fluent-round-Dark'

# Dash to Dock のフローティング寒色グレー半透明カプセル設定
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

ここで押さえておきたいポイントが 3 つあります。
- `transparency-mode='FIXED'`：デフォルトの動的透明度ではウィンドウ最大化時に Dock が突然不透明に切り替わり、視覚的な違和感が生じます。半透明を固定したうえで後述の `Blur my Shell` を重ねたほうがずっと落ち着いた見た目になります。
- `background-color='#141720'` + `background-opacity=0.25`：純粋な黒ではなくわずかに寒色系のブルーグレーを含ませることで、夜の海と島のトーンに馴染みつつ、背後の壁紙を潰しすぎないようにしています。
- `extend-height=false` + `dash-max-icon-size=36` + `running-indicator-style='DOTS'`：画面下部中央のフローティングカプセル型＋ミニマルなドットインジケーターにすることで、コード表示に使える縦方向の領域を確保します。

![Fluent-round-Dark と Colloid-Dark の定番スカイブルーフォルダを組み合わせた実機表示](https://hippo0913.com/img/ubuntu-gnome/01-colloid-dark-folders.webp)

---

## 3. 常駐プロセスゼロ・CPU 負荷ゼロの GNOME ネイティブ XML 昼夜ダイナミック壁紙

昼夜で切り替わるダイナミック壁紙を実現するためにサードパーティ製デーモンを導入したり、`cron` で定期切り替えを組んだりする例は多いですが、実は GNOME の `gnome-desktop` は低レイヤーで**タイムライン XML 壁紙**をネイティブにサポートしています。デスクトップコンポジターがシステムクロックに従って静止画とフェード遷移を直接スケジュールするため、**常駐バックグラウンドプロセスは一切不要で、追加の CPU 負荷もゼロ**です。

`~/Pictures/Wallpapers/Sunset/` に同じシーンの暖色・寒色ペアの壁紙を 2 枚配置します。
- `sunset-calm-sea.jpg`：昼用の暖色系の穏やかな海面
- `twilight-island-sea.jpg`：夜用の青紫の夕暮れの海と島

続いて、同じディレクトリに `~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml` を作成します。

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

  <!-- 06:00 - 17:30：日中の暖色穏やかな海面 (11.5h = 41400s) -->
  <static>
    <duration>41400.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</file>
  </static>

  <!-- 17:30 - 18:30：夕暮れサンセットへの滑らかな遷移 (1h = 3600s) -->
  <transition type="overlay">
    <duration>3600.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</to>
  </transition>

  <!-- 18:30 - 05:30：夜間の青紫トワイライト海島 (11h = 39600s) -->
  <static>
    <duration>39600.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</file>
  </static>

  <!-- 05:30 - 06:00：早朝の夜明けから日中への遷移 (0.5h = 1800s) -->
  <transition type="overlay">
    <duration>1800.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</to>
  </transition>
</background>
```

:::message alert
**落とし穴に注意**：GNOME の XML 壁紙パーサーは **`~` や `$HOME` の展開に対応していません**。`<file>` / `<from>` / `<to>` には必ず絶対パスを記述してください。上記のテンプレートをコピーしたら、`/home/<user>/` を必ずご自身の `$HOME` に置換してください（例：`sed -i "s|/home/<user>|$HOME|g" ~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml`）。
:::

### タイムラインと `<transition type="overlay">` の仕組み

4 つの区間の合計時間はちょうど厳密な 24 時間ループを構成します：`41400.0 + 3600.0 + 39600.0 + 1800.0 = 86400.0` 秒です。
- `<starttime>` を過去の日付の `06:00:00` に設定しておくと、GNOME は現在時刻から開始時刻を引いた差を `86400` で割った余りから自動的に該当時間帯を割り出します。
- `<transition type="overlay">` を指定すると、遷移時間内にコンポジターが経過時間の割合に応じて `<from>` と `<to>` の 2 枚のテクスチャを線形ブレンドします。夕方 17:30〜18:30 にコードを書いていると、ウィンドウ背後の海面がいつの間にか暖かい黄金色から深い夕暮れの青紫へと滑らかに移り変わります。

デスクトップへ適用する際は、必ず `picture-uri` と `picture-uri-dark` の両方を設定します（`prefer-dark` のダークモードでは、GNOME は `picture-uri-dark` のみを参照します）。

```bash
XML_URI="file://$HOME/Pictures/Wallpapers/Sunset/sunset-dynamic.xml"
gsettings set org.gnome.desktop.background picture-uri "$XML_URI"
gsettings set org.gnome.desktop.background picture-uri-dark "$XML_URI"
gsettings set org.gnome.desktop.background picture-options 'zoom'
```

![GNOME ネイティブ XML 昼夜ダイナミック壁紙の比較：昼の暖色系の穏やかな海面と夜の青紫の夕暮れの海と島](https://hippo0913.com/img/ubuntu-gnome/01-sunset-day-night.webp)

---

## 4. `Blur my Shell` のバージョン別精密チューニング（22.04 v47 vs 24.04 v78）

すりガラス表現の要となるのが **Blur my Shell** です。まずトップバー（`panel`）、Dock（`dash-to-dock`）、アクティビティ概要（`overview`）、アプリフォルダ（`appfolder`）、ロック画面（`lockscreen`）、そしてアプリウィンドウ（`applications`）のブラーを有効化します。

### なぜホワイトリスト運用（`enable-all=false`）にしてブラウザを除外すべきか？

アプリウィンドウのブラーを有効化する際、つい「すべてのウィンドウをブラー（`enable-all`）」をオンにしたくなりますが、これは避けるべきです。実際に全ウィンドウへ適用すると、Chrome / Firefox、画像ビューアー、動画プレイヤーまで一括で半透明になり、白背景のドキュメントに暖色の海面が透けたり、暗い映像シーンにデスクトップアイコンが透けたりして、目が疲れやすく色判断も狂ってしまいます。

現実的なエンジニアリング境界は、**ファイルマネージャー、ターミナル、システムツール系のウィンドウだけをすりガラス化し**、ブラウザや IDE は不透明な実色背景でくっきり表示させることです。以下は 2 台の実機で長期検証したホワイトリスト設定です。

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

### 22.04（v47）と 24.04（v78）のパラメータ対照と差異の理由

2 つの Ubuntu LTS バージョンに対応する `Blur my Shell` は 30 以上もバージョンが離れており、内部のレンダリングパイプラインや体感上の見え方が大きく異なるため、同じ数値をそのまま流用することはできません。

| パラメータ / 機構 | Ubuntu 22.04（Blur my Shell v47） | Ubuntu 24.04（Blur my Shell v78） | 調整理由 |
| :--- | :--- | :--- | :--- |
| `applications/opacity` | `190`（約 74.5%） | `205`（約 80.4%） | v78 はブラー背景の輝度を抑えるため、ウィンドウ側の不透明度を上げて文字コントラストを維持 |
| `brightness` | `1.0` | `pipeline_default` を `0.6` に設定 | v47 はウィンドウのダーク背景自体で暗さを確保；v78 は再利用可能なレンダリングパイプラインを導入し、背景輝度を落とすことで奥行きのあるすりガラス感を演出 |
| `sigma`（ブラー半径） | `30` | `30` | 30px で壁紙の高周波ディテールをちょうどよく均し、柔らかな光と色の塊だけを残せる |
| `hacks-level` | **`3`**（部分クリップ再描画を無効化） | デフォルト | GNOME 42 + X11 + NVIDIA でアプリブラー有効時の縦縞アーティファクトや残像を根本解消（`gnome-shell#2857`）；薄型ノートは必要に応じて `2` |
| `dynamic-opacity` | — | `false`（無効） | 無効化することでウィンドウのフォーカス切替時に透明度がちらつく現象を防止 |

各バージョン向けの `applications` コアパラメータを一括書き込みします。

```bash
# --- Ubuntu 22.04 (Blur my Shell v47) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 190
dconf write /org/gnome/shell/extensions/blur-my-shell/brightness 1.0
dconf write /org/gnome/shell/extensions/blur-my-shell/sigma 30
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 3

# --- Ubuntu 24.04 (Blur my Shell v78) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 205
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/dynamic-opacity false
# v78 の sigma=30 と brightness=0.6 は Extension Manager -> Blur my Shell -> Pipelines -> pipeline_default に配置
```

:::message
**なぜ 22.04（GNOME 42 X11 + NVIDIA）では最初から `hacks-level = 3` を推奨するのか？** `Blur my Shell` v47 の `hacks-level=1/2` は `PaintSignals` を使って 3 フレームごとに再描画を補完しているだけで、Mutter/Clutter の部分クリップ再描画（アップストリームの `gnome-shell#2857`）自体は無効化しません。さらに新しいブラーウィンドウを開くと既存ウィンドウの補完シグナルがクリアされるため、IME 候補ウィンドウの横移動やターミナルカーソル点滅などの局所更新シーンで、ウィンドウ背後に縦方向のブラー縞が焼き付いたように残ることがあります。`hacks-level=3` は `Clutter.DrawDebugFlag.DISABLE_CLIPPED_REDRAWS` を直接有効化し、コンポジター低レイヤーから部分クリップ再描画を完全にオフにすることで、**すべての動的すりガラス効果を維持したまま**アーティファクトを根絶します。

**ハードウェア別の選び方**：独立 GPU 搭載デスクトップ機なら `hacks-level=3` が追加負荷も少なく最もクリーンです。バッテリー駆動時間を重視する薄型ノート PC で clipped redraws による省電力を活かしたい場合は `hacks-level=2` に留め、高頻度に局所更新されるターミナルを `applications` ブラーのホワイトリストから外して（ターミナル標準の半透明機能やダーク背景を利用）、トップバーは必要に応じて静的ブラー（`panel/static-blur=true`）を有効にしてください。
:::

### 22.04 v47 実機検証での小パッチ：`blur-actor` の命名整合性

Ubuntu 22.04 + `Blur my Shell` v47 でアプリウィンドウのブラーを検証していた際、拡張機能のソースコード内に潜む細かなポイントにも気づきました。`~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js` を確認すると、`set_window_opacity()` の中で `child.name !== "blur-actor"` を判定してブラー背景レイヤーをスキップし、ウィンドウ本体だけの不透明度を下げて背後のブラー層自体は薄めないように制御しています。

もしお手元にインストールされている v47 のコピーで、ブラー層を生成する `new Clutter.Actor({ ... })` に `name: "blur-actor"` が明示されていない（あるいは判定条件と名前が一致していない）場合、ウィンドウの透過処理時にブラー層自身も一緒に薄まってしまい、すりガラスの質感がぼやけてしまいます。以下のように命名が一致しているか確認・補完してください。

```javascript
// ~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js
// ブラーコンテナ作成時の名前を set_window_opacity() のフィルタ名と厳密に一致させる
let blur_actor = new Clutter.Actor({
    name: "blur-actor",
    // ...既存プロパティを保持
});

// set_window_opacity() 内で child.name !== "blur-actor" によりブラー層の誤透過を防止
```

修正後、X11 セッション上で `Alt + F2` を押して `r` を入力し Enter で GNOME Shell をホットリロードすれば即座に反映されます（今後 Extension Manager で拡張機能をアップデートした際は、この箇所が上書きされていないか再確認してください）。

---

## 5. 徹底トラブルシューティング：単一ペイン Nautilus と 2 ペイン Nemo ですりガラスの透明度が一致しない問題

ビジュアル骨格を組み終えた直後、今回のカスタマイズ全体の中でも最も興味深く、かつ直感に反する落とし穴に遭遇しました。

### 5.1 現象

普段の作業では 2 つのファイルマネージャーを併用しています。手早いディレクトリ閲覧には標準の単一ペイン **Nautilus**、ディレクトリ間のファイル整理には 2 ペインの **Nemo**（`F3` で即座に分割可能）を使っています。ところが `Blur my Shell` の設定後に 2 つのウィンドウを夕暮れの海面の壁紙上に並べてみると、強烈な違和感が生じました。

- **Nemo** は落ち着いた透明感のある深いチャコールグレーのすりガラス調で、文字もくっきり読めます。
- **Nautilus** は 22.04 では最初**すりガラス自体がまったく適用されません**。なんとかブラーが効くようにしても、22.04・24.04 のどちらでも隣に並べた Nemo より**明らかに透けすぎて白っぽく霞んでしまい**、壁紙の暖色ハイライトがファイル一覧全体を突き抜けてしまいます。

### 5.2 診断ツールの実践：データで事実を確認する

勘で CSS をいじる前に、X11 の低レイヤーツールを使って事実を直接確認します。

```bash
# 1. Nautilus と Nemo の各ウィンドウをクリックして X11 WM_CLASS を取得（2 つ目の res_class に注目）
xprop WM_CLASS

# 2. 両ウィンドウをそれぞれクリックして X11 色深度を確認（24-bit 不透明 vs 32-bit ARGB 透過チャンネル）
xwininfo | grep -E "Window id:|Depth:"
```

2 台の実機から得られた出力が、原因の手がかりを明確に示しました。

```text
# Ubuntu 22.04 (GTK3 Nautilus 42 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "Org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24

# Ubuntu 24.04 (GTK4 Nautilus 46 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24
```

さらに「目視で白っぽく霞んで見える」という感覚を定量化するため、`libX11` の `XGetImage` を使って同じ夕暮れ壁紙上の同一画面座標で 2 系統のサンプリングを行いました。1 つは Root ウィンドウ合成後の最終画面ピクセル `RGB`（人間の目に見える輝度と色偏りを数値化）、もう 1 つは対象ウィンドウ自身の Pixmap から取得した `ARGB` ピクセル（上位 8 ビットの Alpha チャンネルを抽出し、ブラーに入る前の段階でウィンドウ本体がすでに半透明になっていないか検証）です。これにより、重なり合っていた 2 つの根本原因が一気に明らかになりました。

### 5.3 二重の根本原因の解剖

1. **原因 A（ホワイトリストの大文字・小文字区別）**：
   `Blur my Shell` がアプリのホワイトリストを照合する際、参照するのは X11 `WM_CLASS` の第 2 要素 `res_class` であり、しかも**大文字・小文字を厳密に区別します**。Ubuntu 22.04 の GTK3 版 Nautilus 42 の `res_class` は先頭が大文字 `O` の **`Org.gnome.Nautilus`** であり、24.04 の GTK4 版 Nautilus 46 になってようやく小文字の **`org.gnome.Nautilus`** へ統一されました。小文字しか書いていないと、22.04 の Nautilus はホワイトリストに一切ヒットしません。
2. **原因 B（`Depth 24` vs `Depth 32` による「二重半透明の重ね掛け」）**：
   Nemo は色深度 `Depth: 24` を使用しており、ウィンドウ自身に Alpha 透過チャンネルを持たないため 100% 不透明な実色背景として描画され、そのうえで `Blur my Shell` が**単層**の半透明化＋ブラーを適用します。
   一方 Nautilus は `Depth: 32` の ARGB ウィンドウ（ウィンドウ単位の半透明にネイティブ対応）であるにもかかわらず、`Fluent-round-Dark` テーマが GTK3・GTK4 のスタイルシート双方で `.nautilus-window` に `rgba(..., 0.5)` の半透明背景を指定しています。その結果、Nautilus は**テーマ側の半透明 × 拡張機能による透過**という二重減衰を受け、実効不透明度が半減して壁紙の明部がそのまま透け、白っぽく霞んだ表示になっていたのです。

レンダリング経路の違いと修正方針を 1 枚の図にまとめると一目瞭然です。

```mermaid
flowchart LR
    subgraph NEMO["Nemo の正常経路 (Depth: 24)"]
        N1["Depth 24 不透明実色ベース"] --> N2["Blur my Shell 単層透過 + ブラー"] --> N3["落ち着いたダークすりガラス表現"]
    end

    subgraph BEFORE["修正前の Nautilus (Depth: 32 ARGB)"]
        B1["Depth 32 ARGB + Fluent テーマ rgba(..., 0.5)"] --> B2["Blur my Shell 二重透過 + ブラー"] --> B3["二重半透明の重ね掛け: 白っぽく壁紙が透ける"]
    end

    subgraph AFTER["修正後の Nautilus (CSS 不透明ベース上書き)"]
        A1["Depth 32 ARGB + GTK CSS 不透明ベース Alpha 255"] --> A2["Blur my Shell 単層透過 + ブラー"] --> A3["Nemo と透明度が完全に一致"]
    end
```

### 5.4 完全な修正手順

根本治療のアプローチは非常に明快です。**ホワイトリストには大文字・小文字の両方を併記し、さらにユーザーレベルの GTK CSS で Nautilus 自身の半透明背景を不透明なダーク実色ベースへ上書きする**ことで、透明感の制御をすべて `Blur my Shell` の 1 層だけに集約します。

#### ステップ 1：ホワイトリストに大文字・小文字を併記する

第 4 章で設定した `whitelist` に `'Org.gnome.Nautilus'` と `'org.gnome.Nautilus'` の両方が含まれていることを確認します（前述のコマンドにはすでに両方含めているため、そのまま流用できます）。

#### ステップ 2（Ubuntu 22.04 / GTK3）：`~/.config/gtk-3.0/gtk.css` に上書きルールを記述する

実機検証済みの以下の上書きルールを `~/.config/gtk-3.0/gtk.css` に書き込みます（マウスホバーやファイル選択時のハイライトを潰さないよう、`:not(:hover):not(:active):not(:selected)` 擬似クラスを必ず残してください）。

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

#### ステップ 3（Ubuntu 24.04 / GTK4）：`~/.config/gtk-4.0/gtk.css` を非破壊でラップする

Ubuntu 24.04 の Nautilus 46 は GTK4 / libadwaita ベースで動作し、`Fluent-round-Dark` をインストールすると `~/.config/gtk-4.0/gtk.css` は通常 `~/.themes/Fluent-round-Dark/gtk-4.0/gtk.css` へのシンボリックリンクになります。**このシンボリックリンク先へ直接追記してはいけません**。テーマ本体のソースファイルを直接書き換えてしまい、将来のテーマ更新や切り替え時にトラブルの原因になります。

正しい手順は、まずシンボリックリンクをバックアップしてから削除し、通常のファイルとして `@import` で元のテーマ CSS を読み込んだうえで、末尾に `.nautilus-window` 各領域の不透明ベース上書きを追記することです。

```bash
# 先に元のシンボリックリンクを退避（リンク自体のみ移動し、テーマディレクトリ内の実体には触れない）
if [ -L "$HOME/.config/gtk-4.0/gtk.css" ]; then
  cp -P "$HOME/.config/gtk-4.0/gtk.css" "$HOME/.config/gtk-4.0/gtk.css.symlink.bak"
  rm "$HOME/.config/gtk-4.0/gtk.css"
fi
```

続いて `~/.config/gtk-4.0/gtk.css` を作成します（CSS の `@import url()` も `~` 展開に対応していないため、`/home/<user>` をご自身のホームディレクトリパスに置き換えてください）。

```css
@import url("file:///home/<user>/.themes/Fluent-round-Dark/gtk-4.0/gtk.css");

/* Nautilus 46 の半透明背景を不透明ベタ塗りで上書きし、Blur my Shell との二重透過を解消 */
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

#### ステップ 4：Nautilus を完全終了して再起動する

Nautilus はデフォルトでバックグラウンド常駐するため、右上の閉じるボタンを押しただけでは GTK CSS が再読み込みされません。必ず `-q` で常駐インスタンスを終了してから再度開きます。

```bash
nautilus -q
```

### 5.5 定量検証：X11 `XGetImage` によるサンプリング比較

`nautilus -q` で再起動したあと、Nautilus と Nemo を再び同じ夕暮れ壁紙の同じ座標位置に並べ、X11 `XGetImage` で背景 RGB とウィンドウ ARGB の Alpha 値を再計測しました。

| 検証マシン | 観測項目 | 修正前 | 修正後 | 比較基準（Nemo） |
| :--- | :--- | :--- | :--- | :--- |
| Ubuntu 22.04 | 同一座標の夕暮れ壁紙下でのリスト背景 RGB | `RGB(241, 185, 158)`（異常に白く暖色寄り） | **`RGB(90, 77, 71)`** | `RGB(91, 78, 70)`（各チャンネル差 ≤ 1） |
| Ubuntu 24.04 | Nautilus ウィンドウ本体の ARGB Alpha チャンネル | `130` / `192`（テーマ由来の半透明） | **`255`**（完全不透明ベース、ブラー層へ単層委譲） | Depth 24 不透明ベース + 単層ブラー |

`RGB(241, 185, 158)` から `RGB(90, 77, 71)` へと収束し、Nemo の `RGB(91, 78, 70)` とほぼ完全に一致しました。画面上に並べて目視しても、2 つのファイルマネージャーがようやく同じデザインシステムから生まれた兄弟のように馴染んでいます。

![修正後に同じ夕暮れの海と島の壁紙上で並べた Nemo（左）と Nautilus（右）のすりガラス透明度統一の実機比較](https://hippo0913.com/img/ubuntu-gnome/01-nautilus-vs-nemo-before-after.webp)

---

## 6. 本記事のワンコマンド・ロールバックと次回予告

途中の調整結果を変更前の状態へ丸ごと戻したい場合は、第 1 章で生成したバックアップ復元スクリプトを実行するだけです。

```bash
# <timestamp> は実際に生成されたバックアップのタイムスタンプディレクトリ名に置換
~/.local/share/desktop-theme-backup-<timestamp>/restore.sh
nautilus -q
```

ここまでで、Ubuntu 22.04 / 24.04 の 2 台環境におけるダークすりガラス調の骨格、夕暮れの昼夜ダイナミック壁紙、そして 2 つのファイルマネージャーの表示統一がすべて整いました。ところが、いよいよターミナルやブラウザを開いて開発を始めると、次の定番トラブルがすぐに顔を出します。**CJK フォントのにじみ、欧文・CJK の等幅アライメント崩れ、システム設定に優先順位を奪われて `fonts.conf` が効かない問題、さらには Chrome アドレスバーで `Ctrl+C` のコピーに失敗する現象**です。

次回は、フォントレンダリング体系、`fontconfig` 強バインディング、`fcitx5` ダークスキン、そしてショートカット競合のトラブルシューティングを一気に攻略します：[Ubuntu フォントレンダリング、fontconfig 強バインディング、fcitx5 カスタマイズとショートカットの落とし穴](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)。

---

## 連載ナビゲーション

| 回 | 記事タイトル | 概要 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 開発ワークステーション構築 · 目次](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 連載総目次、2 台検証ベースライン、エンドツーエンド階層アーキテクチャ |
| `#1` | [Ubuntu 22.04 GNOME デスクトップ環境構築・設定ガイド](https://hippo0913.com/ja/2026/04/02/linux-tools/gnome-setup/) | 基礎編：GNOME 拡張導入、ウィンドウ操作習慣、X11 / Wayland 選定 |
| `#2` | **Ubuntu GNOME ダークすりガラス調デスクトップ骨格と 2 つのファイルマネージャー透明度統一の落とし穴（22.04 / 24.04）** | **本記事**：テーマ 3 点セット、ネイティブ XML 昼夜壁紙、Blur my Shell、Nautilus / Nemo 透明度修正 |
| `#3` | [Ubuntu フォントレンダリング、fontconfig 強バインディング、fcitx5 カスタマイズとショートカットの落とし穴](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd、強バインディング、IME・ショートカット修正 |
| `#4` | [フレームワーク間の分断に別れを告げる：ターミナル CLI 群、Qt5、VS Code／Cursor・Chrome のダーク一体化](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza / bat / btop / fastfetch、qt5ct、エディタと Chrome の一体化スクリプト |
| `#5` | [電源オンからロック画面までのフルループ：GRUB・Plymouth・GDM の非破壊カスタマイズとワンコマンド・ロールバック](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | ブートメニュー、ログイン画面の非破壊マウント、ロック画面統一、全体ロールバック早見表 |
| `#6` | [Ubuntu vimplus インストール・設定ガイド](https://hippo0913.com/ja/2026/04/01/linux-tools/vimplus-setup/) | ターミナル開発スイート：vimplus + coc.nvim + clangd と Markdown プレビュー |
| `#7` | [Neovim へ移行せずに実現：定番 Vim 9 + vimplus を非侵襲でモダンなダークすりガラス調エディタに改造する](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透過背景、角丸不透明フローティングウィンドウ、カプセル型ステータスライン、大容量ファイルのフリーズ防止 |
| `#8` | [Ubuntu 定番開発ソフトのエンドツーエンド外観統一と効率化実践：VS Code / Cursor / tmux / Git Delta / fzf / Typora オールインワン構築](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code / Cursor 細部調整、プラグイン不要の tmux カプセル型ステータスバー、delta / fzf / fd / zoxide 効率化チェーン、Typora / Guake / gedit 仕上げ |

---

元記事：[Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)（7 言語アーカイブ：[hippo0913.com/ja/](https://hippo0913.com/ja/)）
