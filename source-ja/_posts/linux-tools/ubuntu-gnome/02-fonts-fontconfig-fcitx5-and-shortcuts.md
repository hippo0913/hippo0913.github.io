---
title: "Ubuntu フォントレンダリング、fontconfig 強バインディング、fcitx5 カスタマイズとショートカットの落とし穴"
date: 2026-12-03 18:20:00
updated: 2026-12-03 22:05:00
tags:
  - Linux 環境
categories:
  - Linux ツール
series: ubuntu-gnome
series_index: 3
description: "Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd の 3 フォント体系を徹底構築し、Ubuntu で fontconfig の <alias> が無効化される問題、フォントサイズの体感チューニング、2 台間の rsync 同期、fcitx5 の macOS-dark 外観統一、Chrome の Ctrl+C 不具合、Win+D デスクトップ表示競合を一気に解決します。"
cover: /img/ubuntu-gnome/02-fonts-cover.webp
---

前回の記事では、[ダークすりガラス調のデスクトップ骨格と Nautilus / Nemo の 2 つのファイルマネージャー透明度統一](/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) を仕上げました。しかし、日々の開発で毎日 10 時間近く向き合うのは、やはり**文字の表示と入力体験**です。

本格的にコードを書いたり、ドキュメントを読んだり、ウィンドウを切り替え始めると、次の 4 つの頻出トラブルがせっかく整えたデスクトップの質感を一気に台無しにしてしまいます。

1. **欧文・CJK フォントのにじみとターミナルのアライメント崩れ**：デフォルトのフォールバックフォントではウェイトが噛み合わず、ターミナル内で CJK 文字と英数字の幅が揃わないため、表やツリー表示、ステータスバーのアイコンがずれたり文字化け（豆腐）になったりする。
2. **`fonts.conf` を設定しても効いている気配がない**：定番の解説どおり `~/.config/fontconfig/fonts.conf` に `<alias>` を書いて `fc-match` を叩いても、システムは相変わらず `Noto Sans CJK SC` や `DejaVu Sans Mono` にフォールバックし続ける。
3. **Chrome アドレスバーで `Ctrl+C` が突然効かなくなる**：URL を選択してコピーしてもまったく反応しないのに、他アプリへ切り替えると正常に動く。調べてみると原因はインプットメソッドによるキー横取りだった。
4. **`Win+D` によるデスクトップ表示が効かない**：キー設定を調整したり IME を導入した直後に、いつもの癖で `Win+D` を押しても画面がびくともしない。

本記事では、「フォント選定 → `fontconfig` 強バインディング → サイズの体感チューニング → 2 台間の `rsync` 同期 → `fcitx5` の外観統一 → IME・ショートカットのトラブルシューティング」の順に、この 4 つの難所をすべて攻略していきます。

<!-- more -->

---

## 1. 3 フォント体系の選定とレンダリングパラメータ

### 1. いきなり適用せず、ローカルプレビューで目視比較して決める

Linux のフォント調整では、1 種類入れるたびに `gsettings` を変えてターミナルやブラウザを再起動し、何度も試行錯誤しがちです。より確実なエンジニアリング手順は、**候補フォントをまとめて `~/.local/share/fonts/` に置き、ローカルの静的 HTML プレビューページを作成して**、以下のケースを同一画面上で並べて目視比較することです。

- UI の見出し、ボタン、サイドバーメニュー（各ウェイトと小さいサイズでの視認性）
- 欧文・CJK・数字が混在する長文段落（ベースラインの高さや文字濃度のバランス）
- コードとターミナルのテーブル表示（CJK と英数字の幅が厳密に `2:1` になるか、記号やプログラミング用リガチャが明瞭か、Nerd アイコンが正しく描画されるか）

数回の比較検証を経て確定した「3 フォント体系」の役割分担は非常に明快です。

| 役割 | 採用フォント | 配置ファイル / ウェイト | 主なメリット |
| :--- | :--- | :--- | :--- |
| **UI 欧文 / 数字** | `Inter` | バリアブルフォント `Inter[opsz,wght].ttf` + 斜体 `Inter-Italic[opsz,wght].ttf` | 画面 UI 向けに設計された光学サイズと連続ウェイトを備え、高解像度ディスプレイでも 1080p でもシャープで見やすい |
| **UI CJK** | `HarmonyOS Sans SC` | `Light` / `Regular` / `Medium` / `Bold`（4 ウェイト） | 懐が広く筆致もすっきりしており、`Inter` と混在させたときのウェイト感や重心バランスが自然 |
| **ターミナル / コード** | `Sarasa Term SC Nerd` | 更紗ゴシックのターミナル版 + Nerd アイコン統合版 | 厳密な CJK・英数字 `2:1` 等幅アライメント + リガチャ + ターミナルアイコンがこれ 1 つで完結し、複雑なフォールバック構成が不要 |

### 2. 配置ディレクトリとグローバルレンダリング設定

ユーザー単位で管理するフォントはすべて `~/.local/share/fonts/` 配下にまとめます（サブディレクトリごとに整理しておくと `sudo` 不要で管理しやすく、後続の他マシン同期もスムーズです）。

```bash
mkdir -p ~/.local/share/fonts/{Inter,HarmonyOS-Sans-SC,Sarasa-Term-SC-Nerd}
# ダウンロードした各 .ttf ファイルを上記ディレクトリに配置した後、ファイル存在を先に確認
ls -lh ~/.local/share/fonts/Inter ~/.local/share/fonts/HarmonyOS-Sans-SC
```

優れたフォントを入れるだけでは不十分で、Linux 環境で文字がぼやける・にじむ・色付きフリンジが出る・ドット絵のようにギザギザになる原因の大半は **FreeType / fontconfig のレンダリング設定**にあります。ここでは鮮明さと滑らかさを両立する次のパラメータに統一します。

- `antialias=true`：アンチエイリアスを有効化し、斜線や曲線のジャギーを除去。
- `hinting=true` + `hintstyle=hintslight`：グリフ形状を過剰に歪めない範囲でピクセルグリッドへ軽く整列（`hintfull` は CJK の画線を硬直させやすい）。
- `rgba=rgb` + `lcdfilter=lcddefault`：標準 RGB サブピクセルレンダリングと LCD フィルターを有効化し、一般的な LCD ディスプレイ上のシャープさを大幅に改善。
- **`color` 属性による `embeddedbitmap` の分離制御**：`color=false` の非カラーフォントでは埋め込みビットマップを無効化（古いフォントが小サイズで粗いドット表示に落ちるのを防止）しつつ、`color=true` に対しては明示的に `embeddedbitmap=true` を残し、`Noto Color Emoji` などのカラービットマップ絵文字が空白になるのを防ぎます。

---

## 2. トラブルシューティング 2：Ubuntu で `fonts.conf` に `<alias>` を書いても完全に効かない理由

### 1. 現象：設定を書き換えても `fc-match` がまったく変わらない

3 種類のフォントをインストールした後、よくあるガイドに従って `~/.config/fontconfig/fonts.conf` に `sans-serif` と `monospace` の `<alias><prefer>...</prefer></alias>` を記述し、`fc-cache -fv` を実行します。ところが確認コマンドを打つと、次のような期待外れの結果になりがちです。

```bash
fc-match sans-serif
# 依然として Noto Sans CJK SC / DejaVu Sans へフォールバック

fc-match monospace
# 依然として DejaVu Sans Mono へフォールバック
```

XML の構文ミスもなく、ファイル権限も正常で、`fc-list` にも新フォントが表示されるのに、なぜ反映されないのでしょうか。

### 2. 根本原因の解析：Ubuntu の `64-language-selector-prefer.conf` が弱バインディングを上書きしている

原因は、Ubuntu デスクトップに標準搭載されているシステムレベルのフォント設定 `/etc/fonts/conf.d/64-language-selector-prefer.conf`（`language-selector` パッケージが生成し、`zh-cn` などのロケール向けに既定の優先フォントを定義するファイル）にあります。

`fontconfig` のルール評価ルールでは次のようになります。
- 従来の `<alias><prefer>` が付与するのは **弱バインディング（`binding="weak"`）** です。
- システムロケールが該当の言語優先ルールに一致すると、`/etc/fonts/conf.d/64-language-selector-prefer.conf` が `Noto Sans CJK SC` や `DejaVu Sans Mono` といった標準フォントを候補キューの先頭付近に割り込ませ、**ユーザー側の弱バインディングを正面から押し潰してしまいます**。

`fontconfig` のマッチングと優先度制御の流れを図にすると一目瞭然です。

{% mermaid %}
flowchart TD
    A["アプリがフォントファミリーを要求 (sans-serif / Inter / monospace)"] --> B["fontconfig がシステムとユーザーのルールを読み込み"]
    B --> C{"ユーザールールのバインディング方式は?"}
    C -->|"従来の alias (weak 弱バインディング)"| D["/etc/fonts/conf.d/64-language-selector-prefer.conf に上書きされる"]
    D --> E["Noto Sans CJK SC / DejaVu Sans Mono にフォールバック"]
    C -->|"match target=pattern + binding=strong 強バインディング"| F["候補キュー最前列へ強制前置 / 強制追加"]
    F --> G["sans-serif / system-ui → Inter + HarmonyOS Sans SC"]
    F --> H["Inter → CJK フォールバックとして HarmonyOS Sans SC を強制追加"]
    F --> I["monospace → Sarasa Term SC Nerd"]
{% endmermaid %}

### 3. 解決策：`<match target="pattern">` + `binding="strong"` の 3 つのコアルール

システム側の言語優先ルールによる上書きを突破する正攻法は、`<alias>` をやめ、すべて `<match target="pattern">` と `binding="strong"` に切り替えることです。核となるルールは次の 3 グループです。

1. **`Inter` への CJK フォールバック強制追加**：GNOME Shell、Qt5、`fcitx5` などが明示的に `Inter` を指定した際、`mode="append" binding="strong"` で直後に `HarmonyOS Sans SC` を連結します。これにより欧文・数字は `Inter`、CJK 文字は自動で `HarmonyOS Sans SC` が使われます。
2. **グローバル `sans-serif` と `system-ui` の掌握**：`mode="prepend" binding="strong"` で `Inter` と `HarmonyOS Sans SC` をキューの最前列に配置し、Web ページやフォント未指定の GTK / Electron アプリ全体へ行き渡らせます。
3. **グローバル `monospace` の掌握**：`mode="prepend" binding="strong"` で `Sarasa Term SC Nerd` を最優先にし、ターミナル、コードブロック、システムの等幅テキストをすべて統一します。

Ubuntu 22.04 / 24.04 の 2 台の実機で検証済みの `~/.config/fontconfig/fonts.conf` 全文を以下に載せます（変更前に既存ファイルのバックアップを推奨します）。

<details>
<summary>完全な ~/.config/fontconfig/fonts.conf を展開（レンダリング最適化 + 絵文字保護 + 3 組の強バインディング）</summary>

```xml
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
<fontconfig>
  <!-- アンチエイリアスとサブピクセルレンダリングの最適化 -->
  <match target="font">
    <edit name="antialias" mode="assign"><bool>true</bool></edit>
    <edit name="hinting" mode="assign"><bool>true</bool></edit>
    <edit name="hintstyle" mode="assign"><const>hintslight</const></edit>
    <edit name="rgba" mode="assign"><const>rgb</const></edit>
    <edit name="lcdfilter" mode="assign"><const>lcddefault</const></edit>
  </match>

  <!-- 非カラーフォントのみ埋め込みビットマップを無効化し、Noto Color Emoji 等のカラービットマップフォントは維持 -->
  <match target="font">
    <test name="color" compare="eq"><bool>false</bool></test>
    <edit name="embeddedbitmap" mode="assign"><bool>false</bool></edit>
  </match>
  <match target="font">
    <test name="color" compare="eq"><bool>true</bool></test>
    <edit name="embeddedbitmap" mode="assign"><bool>true</bool></edit>
  </match>

  <!-- アプリが Inter を指定した際、中国語グリフを優先的に HarmonyOS Sans SC へフォールバック -->
  <match target="pattern">
    <test name="family" qual="any"><string>Inter</string></test>
    <edit name="family" mode="append" binding="strong">
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- グローバル sans-serif：strong バインディングで Ubuntu language-selector のデフォルト規則を上書き -->
  <match target="pattern">
    <test name="family" qual="any"><string>sans-serif</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Inter</string>
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- グローバル system-ui マッピング -->
  <match target="pattern">
    <test name="family" qual="any"><string>system-ui</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Inter</string>
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- グローバル monospace：Sarasa Term SC Nerd（更紗等幅 + Nerd アイコン + 全角/半角 2:1） -->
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
**なぜ全体に一律で `embeddedbitmap=false` を指定してはいけないのか？** `Noto Color Emoji` は純粋なカラービットマップフォント（`outline: False, color: True`）であるため、グローバルな `<match target="font">` で一括無効化すると、ウィンドウのタイトルバーやターミナル、GTK アプリ上のカラー絵文字がすべて空白になってしまいます。上記テンプレートのように `color` 属性で条件分岐させれば、カラー絵文字をそのまま安全に維持できます。
{% endnote %}

### 4. 実機検証コマンド

`~/.config/fontconfig/fonts.conf` を保存したらフォントキャッシュを更新し、4 本の `fc-match` コマンドで順番に検証します。

```bash
fc-cache -fv

# 1. グローバル sans-serif の最優先フォントと CJK フォールバックを検証
fc-match -s sans-serif | head -n 6

# 2. グローバル monospace の最優先フォントを検証
fc-match -s monospace | head -n 6

# 3. Inter 明示指定＋中国語ロケールタグ時のフォールバックチェーンを検証
fc-match -s "Inter:lang=zh-cn" | head -n 5

# 4. Noto Color Emoji がビットマップ無効化規則に巻き込まれていないか検証（color と embeddedbitmap が共に True であること）
fc-match -v "Noto Color Emoji" | grep -E 'color:|embeddedbitmap:'
```

合格基準は明確です。
- `sans-serif` の最上位に `Inter`、CJK フォールバック位置に `HarmonyOS Sans SC` がヒットすること。
- `monospace` の最上位に `Sarasa Term SC Nerd` が直接ヒットすること。
- `Inter:lang=zh-cn` で `Inter` の直後に `HarmonyOS Sans SC` が続き、`Noto Sans CJK SC` に割り込まれていないこと。
- `Noto Color Emoji` で `color: True` かつ `embeddedbitmap: True` が返り、ターミナル・タイトルバー・GTK アプリのカラー絵文字が正常描画されること。

![fc-match -s で 3 組の強バインディングが有効化されていることを確認した実機ターミナル画面](/img/ubuntu-gnome/02-fc-match-verification.webp)

---

## 3. フォントサイズの体感チューニング：他人の数値をそのまま流用しない

フォント自体が適切でも、**サイズ選定を外すとやはり使いにくくなります**。実際に以下の 2 つの体感上の落とし穴を踏みました。

- **初期設定の試行**：慣例どおり GNOME システム UI を `Inter 10`、Terminator を `Sarasa Term SC Nerd 11` に設定。
- **実測での失敗ポイント 1（Chrome タブバーが小さすぎる）**：Linux 版 GNOME では、Chrome 上部のタブタイトル・ブックマークバー・右クリックメニューがシステムの `org.gnome.desktop.interface font-name` をそのまま継承します。`Inter 10` は GNOME 設定画面では何とか読めても、Chrome のタブバーに並ぶと文字が詰まりすぎて 30 分もすると目が疲れてしまいます。
- **実測での失敗ポイント 2（ターミナルの文字が細長く小さく見える）**：`Sarasa Term SC Nerd` は「全角文字 1 つ = 半角英数字 2 つ」という厳密な `2:1` 比率を守る設計上、欧文グリフの横幅が通常の等幅フォントより縦長でコンパクトになります。同じ `11pt` 指定でも、Terminator 上での視覚的な大きさは一般的な等幅フォントより一回り小さく見えます。

微調整を重ねて数日間じっくり開発に使った結果、次の**最終快適サイズ一覧**に落ち着きました。

| 対象箇所 / 設定項目 | 初期設定（失敗値） | 最終快適値 | チューニング理由 |
| :--- | :--- | :--- | :--- |
| GNOME システム UI（`font-name`） | `Inter 10` | **`Inter 11`** | トップバー・メニューと Chrome タブの可読性を両立 |
| GNOME ドキュメント（`document-font-name`） | `Inter 11` | **`Inter 12`** | ヘルプや長文ドキュメントを余裕を持って閲覧可能 |
| システム等幅（`monospace-font-name`） | `Sarasa Term SC Nerd 11` | **`Sarasa Term SC Nerd 13`** | `Sarasa` 特有の `2:1` 縦長グリフによる縮小感を補正 |
| ウィンドウタイトルバー（`titlebar-font`） | `Inter Bold 10` | **`Inter Semi-Bold 11`** | `Semi-Bold` は視認性の階層を出しつつ `Bold` ほど潰れない |
| Terminator 本文（`font`） | `Sarasa Term SC Nerd 11` | **`Sarasa Term SC Nerd 14`** | 長時間のログ監視や画面分割でも快適な黄金サイズ |
| Terminator 分割タイトルバー（`title_font`） | システム標準 | **`Inter Semi-Bold 10`** | タイトルバーをコンパクトに抑え作業領域を邪魔しない |

### GNOME フォント・レンダリングの一括適用

```bash
gsettings set org.gnome.desktop.interface font-name 'Inter 11'
gsettings set org.gnome.desktop.interface document-font-name 'Inter 12'
gsettings set org.gnome.desktop.interface monospace-font-name 'Sarasa Term SC Nerd 13'
gsettings set org.gnome.desktop.wm.preferences titlebar-font 'Inter Semi-Bold 11'
gsettings set org.gnome.desktop.interface font-antialiasing 'rgba'
gsettings set org.gnome.desktop.interface font-hinting 'slight'
```

### Terminator のフォント設定スニペット

`~/.config/terminator/config` を開き、`[profiles]` 配下の `[[default]]` で次の 4 行を調整するだけです（その他の配色や透過設定はそのまま維持します）。

```ini
[profiles]
  [[default]]
    use_system_font = False
    font = Sarasa Term SC Nerd 14
    title_use_system_font = False
    title_font = Inter Semi-Bold 10
```

![Terminator 上での Sarasa Term SC Nerd 厳密 2:1 テーブル整列、プログラミング用リガチャ、eza の Nerd アイコン実機表示](/img/ubuntu-gnome/02-font-preview-and-terminal-2to1.webp)

---

## 4. 2 台間の LAN 高速同期（Ubuntu 22.04 → 24.04）

主力機（Ubuntu 22.04）とサブ開発機（Ubuntu 24.04）の 2 台を並行運用している場合、2 台目でフォントやアイコンパッケージを再度ダウンロード・展開する必要はありません。LAN 経由で `rsync` の差分同期を行えば、数秒でビジュアル資産を完全一致させられます。

以下のコマンド内の `<user>@<ubuntu-2404-host>` は、対象マシンの実際の SSH ユーザー名とホスト名／IP アドレスに置き換えてください。

```bash
# 1. 転送先マシンの対象ディレクトリが存在することを確認
ssh <user>@<ubuntu-2404-host> "mkdir -p ~/.local/share/fonts ~/.local/share/icons ~/.config/fontconfig"

# 2. ユーザーフォント、Colloid アイコンセット、fontconfig ルールを同期
rsync -avz --delete ~/.local/share/fonts/ <user>@<ubuntu-2404-host>:~/.local/share/fonts/
rsync -avz --delete ~/.local/share/icons/Colloid* <user>@<ubuntu-2404-host>:~/.local/share/icons/
rsync -avz ~/.config/fontconfig/fonts.conf <user>@<ubuntu-2404-host>:~/.config/fontconfig/fonts.conf
```

同期が完了したら、対象マシン側でフォントとアイコンのキャッシュを再構築し、`fc-match` と `gsettings` の二重チェックを実行します。

```bash
ssh <user>@<ubuntu-2404-host> '
  fc-cache -fv
  for d in ~/.local/share/icons/Colloid*; do
    [ -f "$d/index.theme" ] && gtk-update-icon-cache -f -t "$d"
  done

  # GNOME フォントとフォントサイズ設定を同期
  gsettings set org.gnome.desktop.interface font-name "Inter 11"
  gsettings set org.gnome.desktop.interface document-font-name "Inter 12"
  gsettings set org.gnome.desktop.interface monospace-font-name "Sarasa Term SC Nerd 13"
  gsettings set org.gnome.desktop.wm.preferences titlebar-font "Inter Semi-Bold 11"
  gsettings set org.gnome.desktop.interface font-antialiasing "rgba"
  gsettings set org.gnome.desktop.interface font-hinting "slight"

  # 二重受け入れ検証
  echo "=== fc-match ==="
  fc-match -s sans-serif | head -n 4
  fc-match -s monospace | head -n 3
  echo "=== gsettings ==="
  gsettings get org.gnome.desktop.interface font-name
  gsettings get org.gnome.desktop.interface monospace-font-name
'
```

{% note info %}
この `rsync` 手順はユーザーホーム配下（`~/.local/share/` と `~/.config/`）のみを対象とし、システムのパッケージバージョンに依存しないため、Ubuntu 22.04 と 24.04 の間でそのまま安全に転送できます。
{% endnote %}

---

## 5. `fcitx5` + `fcitx5-rime` のテーマとフォント統一

デスクトップ、トップバー、ファイルマネージャー、ターミナルがすべてダークすりガラス調＋`Inter` / `HarmonyOS Sans SC` で統一されたのに、文字入力を始めた瞬間にデフォルトの明るいグレーの角張った候補バーが出たり、テーマ内に Linux に存在しない `SF Pro` が残っていて不自然なフォントへフォールバックしたりすると、日々のタイピング体験が大きく損なわれます。

本環境では主力 IME として **`fcitx5` + `fcitx5-rime`** を採用し、`~/.config/fcitx5/` 配下の 3 ファイルに設定を集約しています。

### 1. 入力メソッド一覧（`~/.config/fcitx5/profile`）

構成は極力シンプルに保ち、US キーボード（`keyboard-us`）と `rime` だけを残して不要なエンジンを積まないようにします。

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

### 2. コア挙動とショートカット（`~/.config/fcitx5/config`）

開発時の快適さを左右する 4 つの設定ポイントは以下のとおりです。

- `TriggerKeys` に `Control+space` を割り当て：定番で押しやすく、GNOME 標準の `Super` 系ウィンドウショートカットと完全に分離できる。
- `ActiveByDefault=False`：新しく開いたターミナル、エディタ、検索欄は常に英数入力状態で開始され、コマンド入力時の誤入力を防げる。
- `ShareInputState=No`：ウィンドウごとに IME のオン／オフ状態を独立保持する。ブラウザで全角入力した後にターミナルへ戻っても、ターミナル側は英数状態のまま保たれる。
- `PreeditEnabledByDefault=False`：インラインプリエディット（未確定文字のアプリ側直接描画）を無効化。これがなぜ重要かは次のトラブルシューティング 3 で詳述します。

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

### 3. 外観とフォントの統一（`~/.config/fcitx5/conf/classicui.conf`）

スキンにはダーク系の `macOS-dark`（`~/.local/share/fcitx5/themes/` 配下へ配置すればそのまま参照可能）を採用し、横並び候補リストとマルチディスプレイ向けのスケーリング対応（`PerScreenDPI=True`）を有効にします。

見落としがちな点として、macOS 風テーマの推奨設定例には `SF Pro` が書かれていることが多く、Linux では未インストールのため意図しないフォントへ崩れがちです。ここではすべて **`Inter 11` / `Inter 10` / `Inter Semi-Bold 10`** に書き換えます。すでに `fonts.conf` で `Inter` に `HarmonyOS Sans SC` を強バインディング済みのため、候補番号やローマ字は `Inter`、CJK 候補文字は自動で `HarmonyOS Sans SC` で描画され、システム UI 全体と完全に馴染みます。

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

設定を保存したらログアウト不要でホットリロードするだけで新しい候補バーが反映されます。

```bash
fcitx5-remote -r
```

![fcitx5 macOS-dark 横並び候補バーと Inter + HarmonyOS Sans SC フォント統一の表示イメージ（実機テーマ・フォント構成に基づく再現）](/img/ubuntu-gnome/02-fcitx5-macos-dark.webp)

---

## 6. 頻出トラブルシューティング 3 & 4：IME とショートカットの競合

フォントと IME の見た目を整えたら、普段は気づきにくいものの遭遇すると非常にストレスが大きい 2 つの操作系トラブルも一緒に潰しておきましょう。

### トラブルシューティング 3：Chrome アドレスバーで `Ctrl+C` コピーが効かない

- **現象**：Chrome のアドレスバー（Omnibox）で `Ctrl+L` を押して URL を全選択し、`Ctrl+C` でコピーしたはずなのに、ターミナルやドキュメントへ `Ctrl+V` すると 1 つ前のクリップボード内容が貼り付けられる。2〜3 回連打してようやくコピーできることもあれば、英数モードへ戻したり別アプリを使ったりするとまったく問題なく動作する。
- **根本原因**：`fcitx5` はデフォルトで**インラインプリエディット（Preedit）**——確定前の入力文字をアプリ側の入力欄へ直接描画する機能——が有効になっています。Chrome / Chromium のアドレスバーは独自のオートコンプリートと選択範囲ハイライトを持っており、Preedit プロトコルが有効だとフォーカスや選択イベントと競合を起こし、`Ctrl+C` が IME フロントエンド側に吸い込まれてブラウザのコピー処理へ届かなくなります。
- **解決策**：`~/.config/fcitx5/config` の `[Behavior]` セクションでデフォルトの Preedit を無効にします（一時的なデバッグ用に `TogglePreedit=Control+Alt+P` は残しておきます）。

```ini
[Behavior]
PreeditEnabledByDefault=False
```

保存後に設定をリロードします。変更前から起動していた Chrome がある場合は、IM クライアントと再ハンドシェイクさせるため `fcitx5` デーモン自体を一度再起動しておくと確実です。

```bash
fcitx5-remote -r
# 既に開いている Chrome ウィンドウに古い状態が残る場合、以下で fcitx5 を再起動：
fcitx5 -dr
```

- **検証**：Chrome アドレスバーへ戻り、任意の URL を選択して `Ctrl+L` → `Ctrl+C` → 貼り付けを 5 回連続でテストします。さらに `Control+space` で変換入力へ切り替え、候補ウィンドウがカーソル直下に正常表示され（未確定文字列はアドレスバー内ではなく候補バー上部に表示されます）、`Ctrl+C` の取りこぼしが解消されたことを確認します。

### トラブルシューティング 4：`Win+D`（`Super+d`）でデスクトップ表示が効かない

- **現象**：Windows や macOS から Ubuntu へ移行した直後、あるいは IME やウィンドウのショートカットを調整した後で、いつもの感覚で `Win+D` を押して全ウィンドウを隠そうとしても何も起きない。
- **根本原因**：GNOME のデスクトップ表示ショートカットは `org.gnome.desktop.wm.keybindings` 配下の `show-desktop` で管理されています。Ubuntu の標準状態では `<Primary><Alt>d`（`Ctrl+Alt+D`）のみが割り当てられていたり、カスタマイズ過程で `<Super>d` が抜けたり他キーと衝突していることがあります。
- **解決策**：現在の割り当てを確認したうえで、`<Super>d` と従来の `<Primary><Alt>d`、`<Primary><Super>d` をまとめて登録します。

```bash
# 現在のキーバインドを確認
gsettings get org.gnome.desktop.wm.keybindings show-desktop

# Win+D とよく使う代替ショートカットを一括設定
gsettings set org.gnome.desktop.wm.keybindings show-desktop "['<Super>d', '<Primary><Alt>d', '<Primary><Super>d']"
```

この配置は先ほどの `fcitx5` の `TriggerKeys=Control+space` と境界がきれいに分かれています。
- **IME オン／オフ切替**：`Ctrl+Space`
- **デスクトップ表示／復元**：`Win+D`（`Super+d`）
- キー同士が干渉せず、ブラインドタッチでも誤爆しません。

- **検証**：再度 `gsettings get org.gnome.desktop.wm.keybindings show-desktop` を実行して `'<Super>d'` が含まれていることを確認し、実際に `Win+D` を 2 回押して全ウィンドウの最小化と元通りの復元が即座に行えることを確かめます。

---

## 7. 本記事のロールバック方法と次回予告

本連載の「すべての変更をワンコマンドで元に戻せる」原則どおり、今回の変更はすべてユーザーディレクトリ配下に収まっており、ロールバックも極めて簡単です。

```bash
# 1. fontconfig の強バインディングをロールバック（またはバックアップファイルで上書き復元）
mv ~/.config/fontconfig/fonts.conf ~/.config/fontconfig/fonts.conf.bak
fc-cache -fv

# 2. GNOME のフォント・描画・デスクトップ表示ショートカットをディストリ標準へ戻す
gsettings reset org.gnome.desktop.interface font-name
gsettings reset org.gnome.desktop.interface document-font-name
gsettings reset org.gnome.desktop.interface monospace-font-name
gsettings reset org.gnome.desktop.wm.preferences titlebar-font
gsettings reset org.gnome.desktop.interface font-antialiasing
gsettings reset org.gnome.desktop.interface font-hinting
gsettings reset org.gnome.desktop.wm.keybindings show-desktop

# 3. fcitx5 設定をロールバック（変更前に第 1 回の手順通りディレクトリをバックアップ済みであることが前提）
# cp -a ~/.local/share/desktop-theme-backup-<timestamp>/fcitx5/* ~/.config/fcitx5/
# fcitx5-remote -r
```

フォントレンダリング、IME、基本ショートカットが快適になったことで、毎日の入力基盤は盤石になりました。しかしここでターミナルの `ls` / `cat` / システム監視を開いたり、Qt5 アプリ・VS Code / Cursor・Chrome を立ち上げたりすると、エコシステムごとに配色やスタイルがバラバラな点が目につきます。

次回は、開発ツールチェーン全体のビジュアルを一気通貫で揃えます：**[フレームワーク間の分断に別れを告げる：ターミナル CLI 群、Qt5、VS Code／Cursor・Chrome のダーク一体化](/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)** で、ターミナル CLI、Qt5、エディタ、ブラウザを同じデザイン言語へ統合します。

---

## 連載ナビゲーション

| 回 | 記事タイトル | 概要 |
| :-: | :--- | :--- |
| `#0` | [Ubuntu 開発ワークステーション構築 · 目次](/ja/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | エンドツーエンド設計図、2 台実機ベースライン、読み進めガイド |
| `#1` | [Ubuntu 22.04 GNOME デスクトップ環境構築・設定ガイド](/ja/2026/04/02/linux-tools/gnome-setup/) | 基礎編：GNOME 拡張導入、ウィンドウ操作習慣、X11 / Wayland 選定 |
| `#2` | [Ubuntu GNOME ダークすりガラス調デスクトップ骨格と 2 つのファイルマネージャー透明度統一の落とし穴（22.04 / 24.04）](/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent テーマ、XML 昼夜壁紙、Blur my Shell バージョン別調整、X11 色深度の落とし穴 |
| **`#3`（本記事）** | **Ubuntu フォントレンダリング、fontconfig 強バインディング、fcitx5 カスタマイズとショートカットの落とし穴** | **3 フォント体系、`binding="strong"`、サイズ最適化、2 台同期、`fcitx5` と Chrome / `Win+D` 修正** |
| `#4` | [フレームワーク間の分断に別れを告げる：ターミナル CLI 群、Qt5、VS Code／Cursor・Chrome のダーク一体化](/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | `eza` / `bat` / `btop` / `fastfetch`、`qt5ct` 21 カラースロット、エディタと Chrome 自動化スクリプト |
| `#5` | [電源オンからロック画面までのフルループ：GRUB・Plymouth・GDM の非破壊カスタマイズとワンコマンド・ロールバック](/ja/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | 1080p baseline JPEG の落とし穴、`update-alternatives` 非破壊 GDM、ロック画面統合、全体ロールバック早見表 |
| `#6` | [Ubuntu vimplus インストール・設定ガイド](/ja/2026/04/01/linux-tools/vimplus-setup/) | ターミナル開発スイート：vimplus + coc.nvim + clangd と Markdown プレビュー |
| `#7` | [Neovim へ移行せずに実現：定番 Vim 9 + vimplus を非侵襲でモダンなダークすりガラス調エディタに改造する](/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透過背景、角丸不透明フローティングウィンドウ、カプセル型ステータスライン、大容量ファイルのフリーズ防止 |
| `#8` | [Ubuntu 定番開発ソフトのエンドツーエンド外観統一と効率化実践：VS Code / Cursor / tmux / Git Delta / fzf / Typora オールインワン構築](/ja/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code / Cursor 細部調整、プラグイン不要の tmux カプセル型ステータスバー、delta / fzf / fd / zoxide 効率化チェーン、Typora / Guake / gedit 仕上げ |
