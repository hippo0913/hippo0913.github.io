---
title: "Ubuntu 開発ツール外観統一実践：VS Code / Cursor / tmux / Delta / fzf / Typora"
emoji: "🐧"
type: "tech"
topics: ["ubuntu", "linux", "gnome", "dotfiles"]
published: true
---

:::message
この記事は筆者の技術ブログ [Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/?utm_source=zenn&utm_medium=syndication&utm_campaign=06-dev-tools-unification-vscode-tmux-delta-fzf-typora) の日本語版クロスポストです。
:::

![](https://hippo0913.com/img/ubuntu-gnome/06-devtools-cover.webp)

これまでの [第 4 回](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) でデスクトップと基本 CLI 基盤を整え、[第 7 回](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) では定番の Vim 9 + `vimplus` をダークすりガラス調エディタに仕上げました。しかし、主力開発マシンで丸一日コードを書き続けていると、最後のピースがまだ揃っていないことにすぐ気づきます——毎日何度も行き来する**定番の開発ソフトウェア群**です。

- VS Code と Cursor はテーマを変えたものの、行間が詰まりすぎていたり空白ドット表示がうるさかったりして、両環境の `clangd` 補完・フォーマット挙動も微妙にズレている。
- `tmux` で画面分割した途端、Vim 9 の 24-bit True Color や LSP 診断の波線アンダーラインが劣化し、X11 と SSH をまたいだクリップボードコピーも不安定になる。
- `git diff` は昔ながらの素っ気ない赤緑表示のままで、ファイル検索やディレクトリ移動も毎回手打ちの `find` + `cd` 頼み。
- ちょっとドキュメントを書こうと Typora を開いたり、ショートカットで Guake ドロップダウン端末を呼び出したり、gedit で設定ファイルを覗いたりした瞬間、ビジュアルの統一感が一気に崩れる。

本記事では、これら 4 つのモジュールを連載全体で貫いてきた統一デザイン言語——**`Catppuccin Mocha` + `Fluent-round-Dark` + アクセントブルー `#89b4fa` + `Inter` / `HarmonyOS Sans SC` / `Sarasa Term SC Nerd`**——へ一気に揃えます。すべて **Ubuntu 22.04 LTS（Vim 9.2 / tmux 3.2a）** と **Ubuntu 24.04 LTS（Vim 9.1 / tmux 3.4）** の 2 台で実機検証済みであり、落とし穴対策もすべて最終設定に織り込んでいるためそのまま導入できます。

まずは本記事で扱う全体構成の一覧です。

| モジュール | 対象ツール | 主な構築内容 | 配置先 |
| :--- | :--- | :--- | :--- |
| **両端 IDE 細部チューニング** | VS Code / Cursor | テーマスコープ限定ハイライト、欧文・CJK 2:1 の余白タイポグラフィ、大容量ファイル保護、統合ターミナル GPU アクセラレーション、両端統一 `clangd` | `~/.config/{Code,Cursor}/User/settings.json` |
| **プラグイン不要の端末多重化** | `tmux`（3.2a / 3.4） | ネイティブ Catppuccin Mocha カプセル型ステータスバー、TrueColor + 波線アンダーライン透過伝送、`xclip` / OSC 52 デュアルチャネルクリップボード | `~/.tmux.conf` |
| **Git & 検索効率化チェーン** | `delta` / `fzf` / `fd` / `zoxide` / `bat` | `sudo` 不要の静的バイナリ導入、Catppuccin `git diff`、`Ctrl+T`/`Alt+C` 構文・ツリープレビュー、`z` スマートディレクトリ移動 | `~/.local/bin/`、`~/.gitconfig`、`~/.zshrc`、`~/.config/bat/config` |
| **軽量ツールのビジュアル仕上げ** | Typora / Guake / gedit | Catppuccin Mocha テーマ + システム 3 フォント上書き + 18 色 16-bit パレット + GtkSourceView スタイル | `~/.config/Typora/`、`dconf`、`~/.local/share/gtksourceview-4/styles/` |

---

## 1. VS Code & Cursor：「テーマ変更」から一歩先の細部チューニングと両端統一

第 4 回で `Catppuccin Mocha` と `Material Icon Theme` を導入したあと、次の細部設定を `~/.config/Code/User/settings.json` と `~/.config/Cursor/User/settings.json` の両方へ反映すれば、長時間の読みやすさと C/C++ 開発時の挙動が両環境で完全に揃います。

```jsonc
{
  // 1. テーマとスコープ限定ハイライト（"[Catppuccin Mocha]" で適用範囲を固定し、今後のテーマ変更時の色移りを防止）
  "workbench.colorTheme": "Catppuccin Mocha",
  "workbench.iconTheme": "material-icon-theme",
  "catppuccin.accentColor": "blue",
  "workbench.colorCustomizations": {
    "[Catppuccin Mocha]": {
      "editor.lineHighlightBackground": "#31324488",
      "editor.lineHighlightBorder": "#45475a66"
    }
  },

  // 2. タイポグラフィ、カーソルアニメーション、大容量ファイル保護
  "editor.fontFamily": "'Sarasa Term SC Nerd', 'JetBrains Mono', Consolas, monospace",
  "editor.fontLigatures": true,
  "editor.fontSize": 16,
  "editor.lineHeight": 1.5,
  "editor.cursorSmoothCaretAnimation": "on",
  "editor.smoothScrolling": true,
  "editor.cursorSurroundingLines": 5,
  "editor.stickyScroll.enabled": true,
  "editor.renderWhitespace": "boundary",
  "editor.largeFileOptimizations": true,

  // 3. 内蔵ターミナルの描画性能とコントラスト下限保証
  "terminal.integrated.fontFamily": "'Sarasa Term SC Nerd', monospace",
  "terminal.integrated.gpuAcceleration": "on",
  "terminal.integrated.minimumContrastRatio": 4.5,

  // 4. Markdown プレビューのダーク色調統一（Markdown Preview Enhanced 導入時）
  "markdown-preview-enhanced.previewTheme": "github-dark.css",

  // 5. 両環境の C/C++ を clangd + clang-format に統一（C_Cpp 内蔵エンジンを無効化し二重診断の競合を防止）
  "C_Cpp.intelliSenseEngine": "disabled",
  "C_Cpp.autocomplete": "disabled",
  "C_Cpp.formatting": "disabled",
  "clangd.arguments": [
    "--background-index",
    "--clang-tidy",
    "--completion-style=detailed",
    "--header-insertion=iwyu",
    "--pch-storage=memory"
  ]
}
```

体感差が大きい設計ポイントをいくつか補足します。
- **`editor.lineHeight: 1.5` + `fontSize: 16`**：`Sarasa Term SC Nerd` の欧文・CJK 2:1 等幅フォントに十分な上下余白を与え、長い関数を読み続けても目が疲れにくくなります。
- **`editor.renderWhitespace: "boundary"`**：`"all"` と違って英単語間の細かいドットノイズを抑えつつ、インデントの空白や行末の余計なスペースだけはしっかり可視化します。
- **背景画像（任意）**：エディタに背景画像拡張を重ねる場合は、外部 URL 切れを防ぐために必ず**ローカル壁紙パス**を指定し、`"opacity"` は **`0.1`** 程度に抑えてダークテーマの可読性を保ちます。

**実機画面（Catppuccin Mocha スコープ限定ハイライト + `Sarasa Term SC Nerd` リガチャと `lineHeight: 1.5` + `boundary` 空白表示 + `clangd` セマンティックハイライト＆Inlay Hints）**：

![VS Code の Catppuccin Mocha 細部チューニング、Sarasa リガチャ表示、clangd セマンティックハイライトの実機画面](https://hippo0913.com/img/ubuntu-gnome/06-devtools-vscode-refine.webp)

**クイック検証**：同じ C++ プロジェクトを開き、下部ステータスバーの言語サーバーが `clangd` になっていて `C/C++` 側の重複警告が出ていないこと、さらに巨大なログファイルや大きな JSON を開いた際に上部で大容量ファイル最適化モードが自動で働きフレーム落ちしないことを確認します。

---

## 2. `tmux`：プラグイン不要のネイティブ Catppuccin Mocha カプセル型ステータスバーとエンドツーエンド透過伝送

`tmux` を整えるために TPM と多数のシェルスクリプト系プラグインを入れるケースはよくありますが、保守コストが増えるうえ、ステータスバー更新のたびに複数の子プロセスが fork されます。実際には純粋なネイティブ `~/.tmux.conf` 1 ファイルだけで（外部プラグイン不要・起動オーバーヘッドなし・**tmux 3.2a / 3.4** 互換）、**Catppuccin Mocha カプセル型ステータスバー + Vim 9 の True Color／波線アンダーライン透過伝送 + ローカル／SSH デュアルチャネルクリップボード**をすべて実現できます。

```tmux
# ~/.tmux.conf（プラグイン不要のネイティブ構成、tmux 3.2a / 3.4 互換）

# ─── プレフィックスキー ────────────────────────────────────
set -g prefix C-b
bind C-b send-prefix

# ─── 基本設定とトゥルーカラー / 波下線パススルー（tmux 内の Vim 9 + coc.nvim を劣化ゼロで動作）───
set -g default-terminal "tmux-256color"
set -as terminal-features ",xterm-256color:RGB"
set -ga terminal-overrides ",*256col*:Tc"
set -as terminal-overrides ',*:Smulx=\E[4::%p1%dm'
set -as terminal-overrides ',*:Setulc=\E[58::2::%p1%{65536}%/%d::%p1%{256}%/%{255}%&%d::%p1%{255}%&%d%;m'

set -g focus-events on
set -sg escape-time 10
set -g history-limit 50000
set -g mouse on
set -g base-index 1
setw -g pane-base-index 1
set -g renumber-windows on
set -g set-titles on

# ─── 高頻度ペイン分割とプレフィックス不要の移動キー ────────
bind r source-file ~/.tmux.conf \; display "tmux 設定を再読み込みしました"
bind | split-window -h -c "#{pane_current_path}"
bind - split-window -v -c "#{pane_current_path}"
bind c new-window -c "#{pane_current_path}"

bind h select-pane -L
bind j select-pane -D
bind k select-pane -U
bind l select-pane -R

bind -n M-Left select-pane -L
bind -n M-Right select-pane -R
bind -n M-Up select-pane -U
bind -n M-Down select-pane -D
bind -n S-Left previous-window
bind -n S-Right next-window

# ─── コピーモードとクリップボード二重経路対応（ローカル X11 は xclip、SSH の $DISPLAY なし環境は OSC 52 へフォールバック）───
setw -g mode-keys vi
set -g set-clipboard on
bind -T copy-mode-vi v send-keys -X begin-selection
if-shell "command -v xclip >/dev/null 2>&1 && [ -n \"\$DISPLAY\" ]" \
  "bind -T copy-mode-vi y send-keys -X copy-pipe-and-cancel 'xclip -in -selection clipboard'" \
  "bind -T copy-mode-vi y send-keys -X copy-selection-and-cancel"

# ─── Catppuccin Mocha ネイティブカプセルステータスバー（Nerd Font 必須。Ctrl+B 押下時に左カプセルがピーチ色 #fab387 に変化）───
set -g status-position bottom
set -g status-interval 5
set -g status-justify left
set -g status-style "bg=#181825,fg=#cdd6f4"

set -g status-left-length 40
set -g status-left "#{?client_prefix,#[fg=#fab387]#[bg=#181825]#[fg=#1e1e2e]#[bg=#fab387]#[bold] 󰘳 #S #[fg=#fab387]#[bg=#181825] ,#[fg=#89b4fa]#[bg=#181825]#[fg=#1e1e2e]#[bg=#89b4fa]#[bold]  #S #[fg=#89b4fa]#[bg=#181825] }"

set -g status-right-length 80
set -g status-right "#[fg=#313244,bg=#181825]#[fg=#cdd6f4,bg=#313244] 󰒋 #H #[fg=#313244,bg=#181825] #[fg=#cba6f7,bg=#181825]#[fg=#1e1e2e,bg=#cba6f7,bold] 󰥔 %m-%d %H:%M #[fg=#cba6f7,bg=#181825]"

set -g window-status-separator " "
setw -g window-status-format "#[fg=#313244,bg=#181825]#[fg=#a6adc8,bg=#313244]#I:#W#[fg=#313244,bg=#181825]"
setw -g window-status-current-format "#[fg=#a6e3a1,bg=#181825]#[fg=#1e1e2e,bg=#a6e3a1,bold]#I:#W#[fg=#a6e3a1,bg=#181825]"

# ─── ペイン枠線とコマンドプロンプトスタイル ────────────────
set -g pane-border-style "fg=#313244"
set -g pane-active-border-style "fg=#89b4fa"
set -g message-style "bg=#313244,fg=#89b4fa,bold"
set -g message-command-style "bg=#313244,fg=#fab387,bold"
setw -g mode-style "bg=#45475a,fg=#cdd6f4,bold"
```

> **ヒント**：上記設定のカプセル両端（``/``）とアイコン文字は、ターミナル側で `Sarasa Term SC Nerd`（または任意の Nerd Font v3）が有効になっている必要があります。ローカル X11 のクリップボード連携には `xclip`（`sudo apt install -y xclip`）が必要ですが、`$DISPLAY` がないリモート SSH セッションでは自動的にネイティブ OSC 52 へフォールバックし、エラーになりません。

**実機画面（左：`git-delta` カラー diff、右：`bat` Catppuccin Mocha + `eza` ツリー表示、下：`tmux` プラグイン不要ネイティブカプセル型ステータスバー）**：

![tmux のプラグイン不要ネイティブ Catppuccin Mocha カプセル型ステータスバー、git-delta 構文ハイライト diff、bat/eza 分割ペインの実機画面](https://hippo0913.com/img/ubuntu-gnome/06-devtools-tmux-delta.webp)

**クイック検証**：

```bash
# 設定を再読み込み（または tmux 内で Ctrl+B の後に r）
tmux source-file ~/.tmux.conf

# tmux 内で 24-bit トゥルーカラーと赤色波下線のパススルーを検証
printf '\x1b[4:3m\x1b[58:2::243:139:168mCurly Undercurl OK\x1b[59m\x1b[4:0m\n'
```

赤い波線アンダーライン付きの `Curly Undercurl OK` が表示され、さらに `Ctrl+B` を押した瞬間に左下の青いセッションカプセルがピーチオレンジ `#fab387` に切り替われば成功です。

---

## 3. Git とモダンターミナル検索・移動の効率化チェーン（`delta` + `fzf` + `fd` + `zoxide` + `bat`）

Ubuntu 22.04 / 24.04 の公式 `apt` リポジトリに含まれるターミナルツールは全般にバージョンが古く（`fzf --zsh` 統合オプションが欠けていることすらあります）、ここでは**ビルド済み静的バイナリを `~/.local/bin/` へ統一配置**する方式を採ります。`sudo` 不要でシステム領域を一切汚さず、22.04 と 24.04 の両世代で 100% 同じ挙動を保証できます。

### 1. `sudo` 不要で最新静的バイナリを導入し `bat` テーマを揃える

実機検証時のバージョン（`delta 0.23.0`、`fzf 0.75.0`、`fd 10.5.2`、`zoxide 0.11.0`、`bat 0.27.0`）を例に、`~/.local/bin` が `PATH` の先頭にあることを確認したうえで、各プロジェクトの GitHub Releases から `x86_64-unknown-linux-musl`（`fzf` は `linux_amd64`）アーカイブを取得し、バイナリを `~/.local/bin/` へ展開して実行権限を付与します。

```bash
mkdir -p ~/.local/bin ~/.config/delta ~/.config/bat

# 公式 Catppuccin delta 配色テーマファイルをダウンロード
curl -fsSL https://raw.githubusercontent.com/catppuccin/delta/main/catppuccin.gitconfig \
  -o ~/.config/delta/catppuccin.gitconfig

# bat テーマを内蔵 Catppuccin Mocha に統一（delta の syntax-theme と完全一致）
cat > ~/.config/bat/config << 'EOF'
# Modern dark bat configuration
--theme="Catppuccin Mocha"
--style="numbers,changes,header"
--italic-text=always
EOF
```

導入後にバージョンを一括確認します。

```bash
delta --version && fzf --version && fd --version && zoxide --version && bat --version
```

### 2. `~/.gitconfig` に `git-delta` を組み込む

`~/.gitconfig` に以下のセクションを追加します。あわせて `zdiff3` マージコンフリクト表示と移動ブロックのカラー識別も有効化しておきます。

```ini
[core]
    autocrlf = input
    pager = delta

[interactive]
    diffFilter = delta --color-only

[include]
    path = ~/.config/delta/catppuccin.gitconfig

[delta]
    features = catppuccin-mocha
    navigate = true
    line-numbers = true
    side-by-side = false

[diff]
    tool = vimdiff
    colorMoved = default

[merge]
    conflictStyle = zdiff3
```

> `navigate = true` を有効にしておくと、長い `git diff` や `git log -p` の閲覧中に `n` / `N` キーだけでファイルや変更ハンク間を素早くジャンプできます。

### 3. `~/.zshrc` で `fzf` + `fd` + `bat` + `eza` + `zoxide` を連携させる

次のブロックを `~/.zshrc` の末尾に追記します（すべてのツールを `command -v` で存在確認しているため、一部が未導入の環境でもシェル起動時にエラーになりません）。

```zsh
# >>> modern-cli-efficiency >>>
if command -v fzf >/dev/null 2>&1; then
  export FZF_DEFAULT_OPTS="\
--height=60% --layout=reverse --border=rounded --margin=1 --padding=1 \
--color=bg+:#313244,bg:#1e1e2e,spinner:#f5e0dc,hl:#f38ba8 \
--color=fg:#cdd6f4,header:#f38ba8,info:#cba6f7,pointer:#f5e0dc \
--color=marker:#b4befe,fg+:#cdd6f4,prompt:#cba6f7,hl+:#f38ba8 \
--color=selected-bg:#45475a,border:#6c7086,label:#cdd6f4"

  if command -v fd >/dev/null 2>&1; then
    export FZF_DEFAULT_COMMAND='fd --type f --hidden --follow --exclude .git'
    export FZF_CTRL_T_COMMAND="$FZF_DEFAULT_COMMAND"
    export FZF_ALT_C_COMMAND='fd --type d --hidden --follow --exclude .git'
  fi
  if command -v bat >/dev/null 2>&1; then
    export FZF_CTRL_T_OPTS="--preview 'bat -n --color=always --line-range :300 {}'"
  fi
  if command -v eza >/dev/null 2>&1; then
    export FZF_ALT_C_OPTS="--preview 'eza --tree --level=2 --icons=always --color=always {}'"
  fi

  source <(fzf --zsh)
fi

if command -v zoxide >/dev/null 2>&1; then
  # Oh-My-Zsh の旧 zsh-z プラグインが残す alias z='zshz 2>&1' を先に削除し、zoxide 関数の隠蔽を防止
  unalias z 2>/dev/null
  eval "$(zoxide init zsh)"
fi
# <<< modern-cli-efficiency <<<
```

設定を終えると、すぐに 4 つの強力なショートカットが使えるようになります。
- **`Ctrl+T`**：`fd` でファイルを高速あいまい検索（`.git` は自動除外）し、右側ペインで `bat` による Catppuccin Mocha 構文ハイライト付きプレビューをリアルタイム表示します。
- **`Alt+C`**：サブディレクトリをあいまい検索し、右側ペインで `eza --tree` のディレクトリツリーを確認して Enter 一発で `cd` します。
- **`Ctrl+R`**：角丸ダークフローティングウィンドウで Zsh のコマンド履歴全体をあいまい検索します。
- **`z <キーワード>` / `zi`**：アクセス頻度と直近度に基づいて深い階層のプロジェクトディレクトリへ直接ジャンプでき、`zi` では `fzf` のインタラクティブ候補一覧を開けます。

**実機画面（`fzf` Catppuccin Mocha 角丸フローティングウィンドウ + `fd` あいまい絞り込み + `bat` リアルタイムコードプレビュー）**：

![fzf の Catppuccin Mocha 角丸フローティングウィンドウと fd 絞り込み・bat 構文ハイライトプレビューの実機画面](https://hippo0913.com/img/ubuntu-gnome/06-devtools-fzf-preview.webp)

**クイック検証**：

```bash
source ~/.zshrc
# z が zoxide 関数として定義されていることを確認（alias ではなく z: function が期待出力）
whence -w z
# 変更のある任意の Git リポジトリで delta の動作を確認
git diff
```

---

## 4. 定番デスクトップツールのビジュアル仕上げ（Typora / Guake / gedit）

最後に、日常でときどき開く 3 つのデスクトップツールも同じカラーパレットとフォントへ揃えて、「急に白い画面や違和感のあるフォントが飛び出してくる」体験の断絶を完全に解消します。

### 1. Typora：Catppuccin Mocha + システム 3 フォント上書き

1. 公式の [catppuccin/typora](https://github.com/catppuccin/typora) から `catppuccin-mocha.css` と `catppuccin/{catppuccin-base,mocha}.css` を取得し、`~/.config/Typora/themes/` に配置します。
2. `~/.config/Typora/themes/catppuccin-mocha.css` の末尾にシステムフォント上書きを追記し、本文とコードブロックをデスクトップの 3 フォント体系に完全一致させます。

```css
@import url('./catppuccin/catppuccin-base.css');
@import url('./catppuccin/mocha.css');

/* システムデスクトップとコードフォントを統一：Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd */
:root {
  --font-family-sans: "Inter", "HarmonyOS Sans SC", "Noto Sans CJK SC", sans-serif;
  --font-family-mono: "Sarasa Term SC Nerd", "JetBrains Mono", monospace;
}

body,
#write {
  font-family: var(--font-family-sans) !important;
  line-height: 1.75;
}

code,
pre,
tt,
.CodeMirror,
.md-fences {
  font-family: var(--font-family-mono) !important;
}
```

3. あわせて `~/.config/Typora/conf/conf.user.json` の `defaultFontFamily` ブロックを更新します。

```json
{
  "defaultFontFamily": {
    "standard": "Inter",
    "serif": "HarmonyOS Sans SC",
    "sansSerif": "Inter",
    "monospace": "Sarasa Term SC Nerd"
  }
}
```

4. Typora を再起動し、メニューバーから **テーマ → Catppuccin Mocha** を選択すれば反映されます。

**実機画面（Typora Catppuccin Mocha + `Inter` / `HarmonyOS Sans SC` の本文・テーブルと `Sarasa Term SC Nerd` のコードブロック）**：

![Typora の Catppuccin Mocha ダークテーマとシステム 3 フォント上書きの実機画面](https://hippo0913.com/img/ubuntu-gnome/06-devtools-typora-mocha.webp)

### 2. Guake（ドロップダウン端末）：`dconf` でテーマと 18 色パレットを一括書き込み

Guake は 18 色パレット（ANSI 16 色 + 前景色 `#cdd6f4` + 背景色 `#1e1e2e`）を GTK の 16-bit hex 形式で保持します。実機検証済みの次の `dconf write` コマンド群を実行するだけで漏れなく同期できます。

```bash
dconf write /apps/guake/general/gtk-theme-name "'Fluent-round-Dark'"
dconf write /apps/guake/general/use-default-font false
dconf write /apps/guake/style/background/transparency 77
dconf write /apps/guake/style/font/style "'Sarasa Term SC Nerd 13'"
dconf write /apps/guake/style/font/palette-name "'Catppuccin Mocha'"
dconf write /apps/guake/style/font/palette "'#454547475A5A:#F3F38B8BA8A8:#A6A6E3E3A1A1:#F9F9E2E2AFAF:#8989B4B4FAFA:#F5F5C2C2E7E7:#9494E2E2D5D5:#BABAC2C2DEDE:#58585B5B7070:#F3F38B8BA8A8:#A6A6E3E3A1A1:#F9F9E2E2AFAF:#8989B4B4FAFA:#F5F5C2C2E7E7:#9494E2E2D5D5:#A6A6ADADC8C8:#CDCDD6D6F4F4:#1E1E1E1E2E2E'"
```

検証：`dconf dump /apps/guake/style/` を実行し、`palette-name='Catppuccin Mocha'` と `style='Sarasa Term SC Nerd 13'` が出力されれば完了です。

### 3. gedit（軽量テキストエディタ）：GtkSourceView 4 の Catppuccin スタイル

公式の `catppuccin/gedit` カラースキームを導入し、等幅フォントを揃えます。

```bash
mkdir -p ~/.local/share/gtksourceview-4/styles
curl -fsSL https://raw.githubusercontent.com/catppuccin/gedit/main/themes/catppuccin-mocha.xml \
  -o ~/.local/share/gtksourceview-4/styles/catppuccin-mocha.xml

dconf write /org/gnome/gedit/preferences/editor/use-default-font false
dconf write /org/gnome/gedit/preferences/editor/editor-font "'Sarasa Term SC Nerd 13'"
dconf write /org/gnome/gedit/preferences/editor/scheme "'catppuccin-mocha'"
```

検証：`dconf dump /org/gnome/gedit/preferences/editor/` で `scheme='catppuccin-mocha'` と `editor-font='Sarasa Term SC Nerd 13'` が表示されれば完了です。

### 4. 補足・落とし穴回避：半透明 GTK3 テーマ（Fluent-round-Dark）下で発生する同根のコントラスト問題 2 点

`Fluent-round-Dark` のように半透明背景を備えた GTK3 テーマを使う場合、次の 2 つの GUI アプリで同じ原因に由来する描画トラブルが発生します。最初からベストプラクティスに沿って設定し、根本から回避しておくのがおすすめです。

1. **gedit / GNOME Text Editor の背景透過とバージョン間のディレクトリ差異**
   - **原因**：上流の `catppuccin/gedit` XML には `version="1.0"` 属性が欠落しているため、Ubuntu 22.04 の `libgtksourceview-4` が無言で読み込みを拒否し、ライト配色の `classic` テーマへフォールバックします。そこへ `Fluent-round-Dark` の不透明度 `0.5` の `textview` が重なると、編集領域から背面のウィンドウが透けて見え、現在行が白く浮いて眩しくなります。
   - **Ubuntu 22.04 と 24.04 のディレクトリ差異**：
     - Ubuntu 22.04（gedit 41）：`version="1.0"` を補った配色 XML を `~/.local/share/gtksourceview-4/styles/` に配置します。
     - Ubuntu 24.04（gedit 46 + GNOME Text Editor）：gedit 46 は実際には `libgedit-gtksourceview-300` にリンクされているため `~/.local/share/libgedit-gtksourceview-300/styles/` に配置し、`gnome-text-editor` 向けには `kind="dark" version="1.0"` を付与した XML を `~/.local/share/gtksourceview-5/styles/` に配置します。
   - **不透明背景のフォールバック**：`~/.config/gtk-3.0/gtk.css` に `window.gedit-window` および `textview` 向けの `#1e1e2e` 不透明背景の上書きを追記し、背景の透過を完全に防ぎます。

2. **Chrome のタブバーが灰色になり、非アクティブタブの文字が読みにくくなる問題**
   - **原因**：半透明の GTK3 テーマ環境で Chrome の **GTK テーマ統合（`system_theme = 1`）** を有効にすると、Chrome が GTK3 `headerbar` の半透明カラーを灰色背景＋暗色文字へ誤マッピングし、非アクティブタブやタブグループの文字コントラストが崩れます。
   - **ベストプラクティス**：Chrome の外観は **Classic（クラシックテーマ、`system_theme = 0`）+ ダークモード（`color_scheme2 = 2`）** のまま維持し、Web ページのフォント（`Inter` / `HarmonyOS Sans SC` / `Sarasa Term SC Nerd`）のみを同期して GTK シェル統合は有効化しないようにします。

---

## 5. ワンコマンドバックアップ・ロールバックと Ubuntu 22.04 / 24.04 の 2 台同期

本記事の変更は 100% ユーザーのホームディレクトリ内で完結しており、システムパッケージ配下のファイルには一切触れません。そのためバックアップ、ロールバック、他マシンへの展開もすべて 1 コマンドでシンプルに管理できます。

### 1. 変更前のワンコマンドスナップショットと非破壊ロールバック

```bash
# ワンクリックバックアップ
BACKUP_DIR=~/.local/share/devtools-beautify-backup
mkdir -p "$BACKUP_DIR"
cp -a ~/.tmux.conf ~/.gitconfig ~/.zshrc ~/.config/bat/config "$BACKUP_DIR/" 2>/dev/null || true
cp -a ~/.config/Code/User/settings.json "$BACKUP_DIR/vscode-settings.json" 2>/dev/null || true
cp -a ~/.config/Cursor/User/settings.json "$BACKUP_DIR/cursor-settings.json" 2>/dev/null || true
dconf dump /apps/guake/ > "$BACKUP_DIR/guake.dconf" 2>/dev/null || true
dconf dump /org/gnome/gedit/ > "$BACKUP_DIR/gedit.dconf" 2>/dev/null || true

# 部分的または全体的なロールバックが必要な場合は、該当ファイルと dconf を必要に応じて復元：
# cp -a "$BACKUP_DIR/.tmux.conf" ~/.tmux.conf && tmux source-file ~/.tmux.conf
# dconf load /apps/guake/ < "$BACKUP_DIR/guake.dconf"
# dconf load /org/gnome/gedit/ < "$BACKUP_DIR/gedit.dconf"
```

### 2. Ubuntu 22.04 / 24.04 の 2 台間ワンコマンド同期

静的バイナリ（`~/.local/bin/{delta,fzf,fd,zoxide,bat}`）と各種設定ファイルがすべてホームディレクトリ配下に収まっており、`~/.tmux.conf` も **tmux 3.2a（22.04）** と **tmux 3.4（24.04）** の双方で差分なく動作するため、別マシンへの移行や 2 台同期は次のパスを同期して `source ~/.zshrc` を実行するだけで完了します。

```bash
# 例：ホーム配下の相対階層を保ったまま別の Ubuntu 開発機へ同期（<remote-host> を対象ホスト名に置換）
(cd ~ && rsync -avzR \
  .tmux.conf \
  .gitconfig \
  .config/bat/config \
  .config/delta/catppuccin.gitconfig \
  .config/Typora/themes/catppuccin-mocha.css \
  .config/Typora/themes/catppuccin \
  .local/share/gtksourceview-4/styles/catppuccin-mocha.xml \
  <remote-host>:~/)
```

（両端が同じアーキテクチャの Linux であれば、`~/.local/bin/{delta,fzf,fd,zoxide,bat}` もまとめて同期すれば再ダウンロードの手間を省けます。）

### 3. ワンコマンド再現とオープンソースリポジトリ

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

これで、起動ブートローダー（GRUB / Plymouth / GDM）、GNOME ダークすりガラス調デスクトップ、フォントとインプットメソッド、定番の Vim 9、そして VS Code / Cursor / tmux / Git Delta / fzf / Typora / Guake / gedit に至るまで、Ubuntu 開発ワークステーション全体の**カーネル起動から日常の最終開発ツールまで貫くエンドツーエンドのビジュアル統一と効率化ループ**が完成しました。

---

## 連載ナビゲーション

| 回 | 記事タイトル | 概要 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 開発ワークステーション構築 · 目次](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | エンドツーエンド階層アーキテクチャ、2 台検証ベースライン、読み進めガイド |
| `#1` | [Ubuntu 22.04 GNOME デスクトップ環境構築・設定ガイド](https://hippo0913.com/ja/2026/04/02/linux-tools/gnome-setup/) | 基礎編：GNOME 拡張導入、ウィンドウ操作習慣、X11 / Wayland 選定 |
| `#2` | [Ubuntu GNOME ダークすりガラス調デスクトップ骨格と 2 つのファイルマネージャー透明度統一の落とし穴（22.04 / 24.04）](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + ダイナミック壁紙、Blur my Shell 調整、Nautilus / Nemo 透明度修正 |
| `#3` | [Ubuntu フォントレンダリング、fontconfig 強バインディング、fcitx5 カスタマイズとショートカットの落とし穴](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa、強バインディング、IME・ショートカット修正 |
| `#4` | [フレームワーク間の分断に別れを告げる：ターミナル CLI 群、Qt5、VS Code／Cursor・Chrome のダーク一体化](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza / bat / btop / fastfetch、qt5ct 配色統一、エディタと Chrome の非破壊スクリプト |
| `#5` | [電源オンからロック画面までのフルループ：GRUB・Plymouth・GDM の非破壊カスタマイズとワンコマンド・ロールバック](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | GRUB baseline JPEG、Plymouth bgrt、非破壊 GDM、全体ロールバック早見表 |
| `#6` | [Ubuntu vimplus インストール・設定ガイド](https://hippo0913.com/ja/2026/04/01/linux-tools/vimplus-setup/) | vimplus の非侵襲カスタマイズ：coc.nvim + clangd、LSP キーバインド、デュアルモード Markdown プレビュー |
| `#7` | [Neovim へ移行せずに実現：定番 Vim 9 + vimplus を非侵襲でモダンなダークすりガラス調エディタに改造する](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透過背景、角丸不透明フローティングウィンドウ、カプセル型ステータスライン、Vim 9 ネイティブインデントガイド、Buffer 単位の大容量ファイル最適化 |
| **`#8`** | **[Ubuntu 定番開発ソフトのエンドツーエンド外観統一と効率化実践：VS Code / Cursor / tmux / Git Delta / fzf / Typora オールインワン構築](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/)**（本記事） | **VS Code / Cursor 細部調整、プラグイン不要の tmux カプセル型ステータスバー、delta / fzf / fd / zoxide 効率化チェーン、Typora / Guake / gedit 仕上げ** |

---

元記事（最新版・設定早見表）：[Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/?utm_source=zenn&utm_medium=syndication&utm_campaign=06-dev-tools-unification-vscode-tmux-delta-fzf-typora)（8 言語アーカイブ：[hippo0913.com/ja/](https://hippo0913.com/ja/?utm_source=zenn&utm_medium=syndication&utm_campaign=06-dev-tools-unification-vscode-tmux-delta-fzf-typora)）

関連オープンソースキット（`--dry-run` / `--restore` 対応の Ubuntu GNOME・Vim 9 設定スクリプト）: [hippo0913/ubuntu-dev-workstation-kit](https://github.com/hippo0913/ubuntu-dev-workstation-kit?utm_source=zenn&utm_medium=syndication&utm_campaign=06-dev-tools-unification-vscode-tmux-delta-fzf-typora)
<!-- zenn-retry: 2027-01-02T02:43:20.034Z -->
