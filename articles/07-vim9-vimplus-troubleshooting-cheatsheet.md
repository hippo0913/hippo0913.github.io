---
title: "Vim 9 + vimplus 頻出トラブル解決早見表"
emoji: "🐧"
type: "tech"
topics: ["ubuntu", "linux", "productivity", "gnome", "dotfiles"]
published: true
---

:::message
この記事は筆者の技術ブログ [Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/?utm_source=zenn&utm_medium=syndication&utm_campaign=07-vim9-vimplus-troubleshooting-cheatsheet) の日本語版クロスポストです。
:::

![](https://hippo0913.com/img/ubuntu-gnome/07-vim9-troubleshooting-cover.webp)

Ubuntu 上で定番の **Vim 9 + `vimplus` + `coc.nvim`** を動かす場合、基本構成そのものは非常に安定しています。しかし、`tmux` の入れ子利用、24-bit True Color、ターミナルのダークすりガラス透過、`2MB` 超の大容量ファイル保護を重ねていくと、現場でよく踏む 7〜8 個の頻出トラブルが表面化します。

本記事ではゼロからの導入手順は扱いません（導入は [Ubuntu vimplus インストール・設定ガイド](https://hippo0913.com/ja/2026/04/01/linux-tools/vimplus-setup/)、外観・性能チューニングは [Vim 9 ダークすりガラス実践](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) を参照してください）。全体を **現象 → 原因 → 最小修正コマンド** の流れで検索しやすい早見表として整理しました。記載コマンドはすべて **Ubuntu 22.04（Vim 9.2 Huge + `coc.nvim` + `tmux 3.2a`）** と **Ubuntu 24.04（Vim 9.1 + `tmux 3.4`）** の 2 台で実機検証済みです。モジュール化された適用スクリプトは [`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)（`--only vim9-frosted`）に公開しています。

| 頻出する現象 | 主な原因 | 該当セクション |
| :--- | :--- | :-: |
| `tmux` に入ると配色がくすむ、または 256 色へ退化する | `t_8f`/`t_8b` の未設定、または `tmux` 側の `RGB` 透過設定漏れ | [2. True Color と tmux](#2-True-Color-の色劣化と-tmux-入れ子での波線崩れ) |
| `guibg=NONE` を書いても背景が透過しない、または再読込で元に戻る | `:colorscheme` の後に `highlight` を直書きし、`ColorScheme` フックを使っていない | [3. 透過とポップアップ](#3-ダークすりガラス透過の失効とポップアップの視認性低下) |
| 新規環境で起動時に `E185: Cannot find color scheme` が出る | テーマプラグインの `:PlugInstall` 未実施かつ `try/catch` フォールバック未設定 | [3. 透過とポップアップ](#3-ダークすりガラス透過の失効とポップアップの視認性低下) |
| ステータスバーのカプセルが `□` になる、カーソルが細縦線にならない、JSON の引用符が消える | Nerd Font グリフ不足、`t_SI`/`t_EI` 未設定、`indentLine` の `conceal` 干渉 | [4. ステータスバーとインデント](#4-Airline-の文字化け、カーソル形状とインデントガイドのカクつき) |
| `coc.nvim` で補完が出ない、ヘッダが赤線だらけ、ポップアップに角丸がない | `compile_commands.json` 欠如、古い Node バージョン、または `floatConfig` 未設定 | [5. coc.nvim 診断](#5-coc-nvim-clangd-の頻出エラーとポップアップの角丸欠落) |
| 起動に 500ms 以上かかる、または大容量ファイル閲覧後に通常ファイルのハイライトが消える | `NERDTree` のフルパス正規表現による遅延、および 1 行フックによるグローバルな `eventignore`/`syntax off` 汚染 | [6. 起動遅延と大容量ファイルの罠](#6-コールドスタートの遅延と大容量ファイルフックのグローバル汚染) |

---

## 1. 環境の前提確認：Vim 9 のビルド機能チェック

設定ファイルをいじる前に、まず使用中の `vim` バイナリが Ubuntu の軽量版（`vim-tiny`）や 8.x のままになっていないか、モダンな外観と LSP に必須の 5 組の主要ビルド機能が揃っているかを確認します。

```bash
vim --version | head -n 4
vim --version | grep -oE '[+-](termguicolors|popupwin|timers|clipboard|xterm_clipboard|python3/dyn|python3)' | sort -u
```

検証機の Ubuntu 22.04（Vim 9.2 Huge 版）における正常ベースライン出力は次の通りです。

```text
VIM - Vi IMproved 9.2 (2026 Feb 14)
+clipboard
+popupwin
+python3/dyn
+termguicolors
+timers
+xterm_clipboard
```

各機能フラグが欠けている場合に起きる代表的な症状と対処方針を一覧にします。

| 機能フラグ | 欠けている場合に起きる問題 | 解決方針 |
| :--- | :--- | :--- |
| `+termguicolors` | 24-bit True Color が使えず、Catppuccin Mocha の色が大きく崩れる | Ubuntu 24.04 は `apt install vim-gtk3` だけで Vim 9.1 が入る。22.04 は標準リポジトリが 8.2 のため、ソースビルドまたは Vim 9 PPA を利用する |
| `+popupwin` | `coc.nvim` のホバードキュメントや角丸補完ポップアップが表示されない | `vim-gtk3` を導入するか、`--with-features=huge` 付きでソースビルドする |
| `+timers` | `coc.nvim` の非同期イベントループが起動を拒否する | 上記同様、Huge / Normal 以上のビルドが必要 |
| `+clipboard` / `+xterm_clipboard` | `"+y` / `"+p` でシステムクリップボードや X11 セレクションと連携できない | `vim-gtk3` を導入する（X11 クリップボード連携も同時に提供） |
| `+python3/dyn` または `+python3` | `LeaderF` など Python 3 に依存する `vimplus` プラグインがエラーになる | ビルド時に `--enable-python3interp=dynamic` を付与する（ディストリビューション標準パッケージでは静的な `+python3` が多い） |

---

## 2. True Color の色劣化と `tmux` 入れ子での波線崩れ

### 1. 現象：素のターミナルでは綺麗なのに、`tmux` に入るとくすむ・にじむ

Vim は `$TMUX` の存在や `screen`/`tmux` で始まる `&term` を検知すると、デフォルトでは 24-bit RGB エスケープシーケンスを自発的に送出しません。そのため `set termguicolors` を記述していても、配色が 256 色へフォールバックしてしまうことがあります。

### 2. 最小修正（Vim と `tmux` の双方を揃える）

まず `~/.vimrc.custom.config` の先頭付近で RGB シーケンスを明示的に補完し、そのうえで `termguicolors` を有効化します。

```vim
if has('termguicolors')
    if !empty($TMUX) || &term =~# '^screen\|^tmux'
        let &t_8f = "\<Esc>[38;2;%lu;%lu;%lum"
        let &t_8b = "\<Esc>[48;2;%lu;%lu;%lum"
    endif
    set termguicolors
endif
```

続いて `~/.tmux.conf`（tmux 3.2a / 3.4 互換）を確認し、True Color と LSP 診断用の波線アンダーライン（Undercurl）をホスト側ターミナルへ透過伝送します。

```tmux
set -g default-terminal "tmux-256color"
set -as terminal-features ",xterm-256color:RGB"
set -ga terminal-overrides ",*256col*:Tc"
set -as terminal-overrides ',*:Smulx=\E[4::%p1%dm'
set -as terminal-overrides ',*:Setulc=\E[58::2::%p1%{65536}%/%d::%p1%{256}%/%{255}%&%d::%p1%{255}%&%d%;m'
set -sg escape-time 10
```

> **注意**：`terminal-features` と `terminal-overrides` は tmux クライアントの機能ネゴシエーション用オプションのため、`tmux source-file ~/.tmux.conf` を実行しただけではアタッチ済みクライアントや既存ペインには反映されません。一度 detach して再接続する（または tmux サーバーを再起動する）か新しいペインを作成したうえで、以下の検証コマンドを実行してください。

### 3. 期待される検証出力

```bash
# tmux が RGB/Tc/Smulx/Setulc 機能を読み込んでいるか確認
tmux info | grep -E 'RGB|Tc|Smulx|Setulc'

# 24-bit True Color と赤い波線アンダーラインを検証
printf '\x1b[4:3m\x1b[58:2::243:139:168mCurly Undercurl OK\x1b[59m\x1b[4:0m\n'
```

ターミナル上に赤い波線アンダーライン付きの `Curly Undercurl OK` がくっきり表示されれば正常です。続けて Vim 内で `:echo &term &termguicolors` を実行し、tmux 内なら `tmux-256color 1`（素のターミナルなら `xterm-256color 1`）が返ることを確認します。

---

## 3. ダークすりガラス透過の失効とポップアップの視認性低下

### 1. 現象 A：`highlight Normal guibg=NONE` を書いたのに、再読込で不透明に戻る

`vimplus` ユーザーが最もよく踏む落とし穴です。`:colorscheme` が実行されるたびにすべてのハイライトグループは初期化・リセットされます。まずは Vim 内で `:verbose hi Normal` と `:verbose hi Pmenu` を実行すると、最後に背景色を上書きしたスクリプトと行番号が一目で分かります。

正しい対処は、**メイン編集領域の透過**と**ポップアップの暗い不透明背景**を同じ関数へまとめ、先に `autocmd ColorScheme *` を登録してからフォールバック付きの `colorscheme` を実行することです（これにより、新規マシンで `catppuccin` プラグインが未導入でも `E185` で起動が止まりません）。

```vim
function! s:ApplyTransparentCatppuccin() abort
    for l:grp in ['Normal', 'NonText', 'LineNr', 'SignColumn', 'EndOfBuffer']
        execute 'highlight ' . l:grp . ' ctermbg=NONE guibg=NONE'
    endfor
    " 補完・LSP ポップアップは暗い不透明背景とスカイブルー枠線に固定し、背後の文字透けを防止
    highlight Pmenu guibg=#1e1e2e guifg=#cdd6f4
    highlight PmenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight CocFloating guibg=#1e1e2e guifg=#cdd6f4
    highlight CocMenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight FloatBorder guibg=#1e1e2e guifg=#89b4fa
endfunction

augroup ModernVimBeautify
    autocmd!
    autocmd ColorScheme * call s:ApplyTransparentCatppuccin()
augroup END

try
    colorscheme catppuccin_mocha
    let g:airline_theme = 'catppuccin_mocha'
catch /^Vim\%((\a\+)\)\=:E185/
    colorscheme onedark
    let g:airline_theme = 'onedark'
endtry
```

そもそもターミナル自体が不透明な単色背景になっている場合は、ホスト側デスクトップ層を切り分けます。Terminator では背景透過を有効にし、GNOME 環境では *Blur my Shell* のホワイトリストにすりガラスぼかしを任せる構成が必要です（詳細は [Ubuntu GNOME ダークすりガラスと 2 つのファイルマネージャーの落とし穴](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) を参照してください）。なお、`guibg=NONE` はターミナル自身の背景色をそのまま引き継ぐため、ライトテーマのターミナルや暗い背景を持たない SSH クライアントでは Catppuccin Mocha の明るい文字が白飛びして読みづらくなります。その場合は `augroup ModernVimBeautify` をコメントアウトすれば、標準の `#1e1e2e` 不透明背景へ戻せます。

### 2. 現象 B：補完メニューやホバーウィンドウが透けて背後コードと重なり読めない

うっかり `Pmenu` や `CocFloating` まで `guibg=NONE` のループへ混ぜてしまうと、補完ポップアップがコードに重なった際に手前と背後の文字が重なって判読不能になります。上記の `s:ApplyTransparentCatppuccin()` のようにポップアップ系を `#1e1e2e` の不透明背景へ固定し、`:verbose hi CocFloating` で最終的な適用元を確認してください。

---

## 4. Airline の文字化け、カーソル形状とインデントガイドのカクつき

### 1. ステータスバーのカプセル記号が豆腐 `□` になる

原因はほぼ 2 パターンに限られます。ターミナルで Nerd Font v3 対応フォントを選択していない（または変更後に全ウィンドウを完全に閉じずに続行した）か、Web ページから私用領域（PUA）の生文字を直接コピーして文字コードが壊れたかのどちらかです。

次の 2 ステップで確実に解消できます。
1. ターミナルの設定で等幅フォントを `Sarasa Term SC Nerd`（または任意の Nerd Font v3）へ変更し、**すべてのターミナルウィンドウを完全に閉じてから再起動**します。
2. `~/.vimrc.custom.config` でカプセル区切り文字を純粋な ASCII エスケープ表記で宣言し、エンコーディング破損を根絶します。

```vim
let g:airline_left_sep = "\ue0b4"
let g:airline_left_alt_sep = "\ue0b5"
let g:airline_right_sep = "\ue0b6"
let g:airline_right_alt_sep = "\ue0b7"
```

### 2. `Esc` の反応がもたつく、または Insert モードでもブロックカーソルのまま

- **Insert モード離脱のもたつき**：`~/.vimrc.custom.config` に `set ttimeoutlen=10` を設定します（`0` にすると、遅延揺らぎの大きい SSH / tmux 経路で矢印キーのエスケープシーケンスが `Esc` と通常文字に誤分割されやすくなります）。
- **モード別カーソル形状が切り替わらない**：DECSCUSR シーケンスを明示し、Normal をブロック、Insert を細縦線、Replace をアンダーラインへ割り当てます。

```vim
let &t_SI = "\e[6 q"
let &t_SR = "\e[4 q"
let &t_EI = "\e[2 q"
```

### 3. `indentLine` が JSON / Markdown の引用符を隠し、スクロールもカクつく

既存の `indentLine` プラグインは `conceal` 機能に依存しているため、JSON や Markdown 編集時にダブルクォートやバッククォートが見えなくなり、大容量ファイルでは再描画も重くなります。以前に手動で `Yggdroot/indentLine` を導入していた場合は削除して `:PlugClean` を実行し、Vim 9 本体ネイティブの `leadmultispace` へ切り替えましょう（`let &listchars` 形式で書くことで、エディタの行末空白トリミングによる `E474` エラーを防げます）。

```vim
set list
let &listchars = 'tab:▸ ,trail:·,leadmultispace:│   '
```

> **境界の補足**：上記の `│   `（縦線 + スペース 3 つ）は 4 スペースインデントの C/C++・Python・Go 向けです。2 スペースインデントの YAML / JSON / TypeScript を扱う場合は、ファイルタイプ別に `autocmd FileType yaml,json,typescript let &l:listchars = 'tab:▸ ,trail:·,leadmultispace:│ '` を追加してください。

---

## 5. `coc.nvim` + `clangd` の頻出エラーとポップアップの角丸欠落

補完が反応しない、定義ジャンプが失敗する、診断エラーが画面いっぱいに赤く出るといった場合は、**ランタイム → コンパイルデータベース → プラグイン競合 → ポップアップ設定** の 4 段階で順番に切り分けます。

1. **最初に `:CocInfo` と `:CocOpenLog` でランタイムを確認する**：`coc.nvim` には Node.js `>= 16.18`（推奨は Node.js 22 LTS）が必要です。あわせて `clangd` のステータスが `running` かを確認します。ターミナルで `node -v` が動くのに Vim から `node` が見つからない場合（`nvm` 環境で頻発）は、`~/.vimrc.custom.config` に `let g:coc_node_path = '/path/to/node'` を明示します。言語サーバーが見つからない場合は `which clangd` を確認したうえで `:CocInstall -sync coc-clangd` を実行します。
2. **標準ライブラリやプロジェクト内ヘッダが一面赤線になる**：大半はプロジェクトルートに `compile_commands.json` がないことが原因です。CMake プロジェクトなら `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON` を付けて生成物をルートへシンボリックリンクし、Makefile プロジェクトなら `bear` を導入して `bear -- make` を 1 回実行します。
3. **旧 `YouCompleteMe` と `coc.nvim` の競合**：まず `grep -n YouCompleteMe ~/.vimplus/.vimrc` を実行します。**旧版の `vimplus` が実際に YCM を宣言している場合にのみ**、`~/.vimrc.custom.plugins` へ `UnPlug 'ycm-core/YouCompleteMe'` を記述してください。新版の `vimplus` は標準で `coc.nvim` へ移行済みのため、無条件に書くと `E716: Key not present in Dictionary: YouCompleteMe` が発生します。
4. **ホバードキュメントに角丸ボーダーが付かない**：`~/.vim/coc-settings.json` で 3 種類のフローティングウィンドウに `border` と `rounded` を明示指定しているか確認します（前提としてステップ 1 で `+popupwin` を確認済みであること）。

```json
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false,
  "hover.floatConfig": { "border": true, "rounded": true },
  "suggest.floatConfig": { "border": true, "rounded": true },
  "diagnostic.floatConfig": { "border": true, "rounded": true }
}
```

---

## 6. コールドスタートの遅延と大容量ファイルフックのグローバル汚染

### 1. `--startuptime` で起動を遅くしているプラグインを特定する

勘でプラグインを削るのではなく、古いログを消してからコールドスタートの内訳を書き出し、子スクリプト込みの所要時間（`self+sourced`）の昇順で並べ替えます。末尾 15 行が最も重い処理です。

```bash
rm -f /tmp/vim-startup.log && vim --startuptime /tmp/vim-startup.log +q
sort -k2 -n /tmp/vim-startup.log | tail -n 15
```

`vimplus` 環境において、`NERDTree`・`Airline`・`LeaderF`・`Tagbar`・`coc.nvim` をすべて有効化した検証機のコールドスタート基準値は **131.8ms** です。**350ms** を超える場合は、まず定番のボトルネック 2 箇所を点検します。
- **NERDTree のフルファイル名正規表現ハイライト**：`g:NERDTreeExactMatchHighlightFullName = 0` と `g:NERDTreePatternMatchHighlightFullName = 0` で無効化します。
- **圧縮された超長行でのシンタックスハイライト詰まり**：1 行あたりの最大ハイライト列数 `set synmaxcol=300` と同期行数 `syntax sync maxlines=200` を上限指定します。

### 2. よくある大容量ファイル 1 行フックの致命的な罠

ネット上でよく見かける大容量ファイル対策の 1 行設定は次の形です。

```vim
" アンチパターン：この書き方はそのままコピーしないでください
autocmd BufReadPre * if getfsize(expand('<afile>')) > 2097152 | setlocal eventignore+=FileType | syntax off | endif
```

この書き方には、同じ Vim インスタンスの後続操作を壊す 2 つの落とし穴があります。
- `eventignore` は**完全なグローバルオプション**です。`setlocal eventignore+=FileType` と書いても、Vim インスタンス全体の `FileType` イベントが恒久的に遮断されます。
- `syntax off` も同様にグローバルへ作用します。その結果、5MB のログファイルを 1 回開いたあと同じ Vim で `:edit main.cpp` を開くと、小さなソースコードでもシンタックスハイライトと LSP が完全に動かなくなります。

また、`BufReadPre` の中だけで `setlocal filetype=largefile` を設定した場合も、Vim 本体がファイル読み込み後に `BufRead` へ移るタイミングで `did_filetype` をリセットするため、`filetypedetect` が `.cpp` を通常どおり C++ と判定し、`Tagbar` が同期的に `ctags` を走らせて UI を固めてしまいます。

正しい解決策は **3 段階の Buffer 単位分離** を採ることです（完全なコードは [Vim 9 ダークすりガラス実践](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) および OSS リポジトリ [`ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit) の `modules/vim9-frosted/vimrc.custom.config` に収録しています）。
- `BufReadPre`：`>2MB` ファイルの読み込み瞬間だけ元の値を退避して `eventignore+=FileType,Syntax` を追加し、同時に `b:large_file = 1` と `b:coc_enabled = 0` を立てます。
- `BufReadPost,BufWinEnter`（および保険の `BufEnter`）：即座に元の `&eventignore` を復元し、大容量ファイルに限定して `noautocmd setlocal filetype=largefile` と `syntax=OFF` を適用したうえで、ウィンドウ単位のダーティフラグ `w:large_file_win_dirty = 1` を記録します。
- 通常の小規模ファイルへ戻ったとき：`w:large_file_win_dirty` を検知して `setlocal foldmethod< wrap< list< cursorline<` でウィンドウローカル設定を初期値へ戻します。

実機計測では、Ubuntu 22.04（Vim 9.2 + `coc.nvim`）で `3.2MB`（38,000 行）の `.cpp` を **33.7ms** で開け、Ubuntu 24.04（Vim 9.1）でも `3.3MB`（100,000 行）の `.cpp` を即座に展開できました。通常の `.cpp` へ戻すと `ft=cpp`・シンタックスハイライト・補完が副作用ゼロで完全復帰します。ただし、この保護モードは大容量ファイルに対し `noswapfile` と `undolevels=-1`（アンドゥ履歴とクラッシュリカバリの無効化）を適用するため、巨大なログやソースの閲覧用途にとどめ、長時間の本格的な編集には使わない点に注意してください。

---

## 7. 1 分ヘルスチェック手順と適用境界

### 1. 設定変更後の一括セルフチェックコマンド

```bash
# 1. Vim のバージョンと主要ビルド機能を確認
vim --version | head -n 2
vim --version | grep -oE '[+-](termguicolors|popupwin|timers|clipboard|xterm_clipboard|python3/dyn|python3)' | sort -u

# 2. コールドスタート所要時間を確認（目安 120ms〜220ms）
rm -f /tmp/vim-startup.log && vim --startuptime /tmp/vim-startup.log +q && tail -n 5 /tmp/vim-startup.log

# 3. 非対話モードで現在のテーマ・True Color・タイムアウト設定を検証（期待出力：catppuccin_mocha 1 10）
vim --not-a-term -Nu ~/.vimrc -es -X \
  -c 'call writefile([printf("%s %d %d", get(g:, "colors_name", "none"), &termguicolors, &ttimeoutlen)], "/dev/stdout")' \
  -c 'qa!'
```

3 つの設定ファイルを手作業で少しずつ書き換えたくない場合は、公開中のコンパニオンリポジトリからモジュール単位で安全に反映できます（事前確認の `--dry-run` と自動スナップショットからの `--restore` ロールバック付きです）。

```bash
git clone https://github.com/hippo0913/ubuntu-dev-workstation-kit.git
cd ubuntu-dev-workstation-kit
./apply.sh --dry-run --only vim9-frosted
./apply.sh --only vim9-frosted
```

### 2. 定番 Vim 9 + `vimplus` を使い続けるべきでないケース

本構成は、`vimplus` のカンマ起点キーバインドに指が馴染んでおり、C/C++・Go・Python・Shell を中心にゼロ再構築で延命したい既存ユーザーに最適です。一方で、次のいずれかに当てはまる場合は Neovim（`lazy.nvim` + `nvim-lspconfig` など）へ移行したほうが結果的に保守コストを抑えられます。

- **Tree-sitter** によるインクリメンタル構文木解析、セマンティックなテキストオブジェクト、高精度な多言語インジェクションハイライトが必須である。
- サーバー環境に Node.js 22 LTS を配置しづらい（`coc.nvim` は Node.js に強く依存しますが、Neovim はネイティブ Lua 製 LSP クライアントを内蔵しています）。
- `telescope.nvim`、`oil.nvim`、AI inline diff 系など、Neovim 専用エコシステムのプラグインを本格的に使いたい。

---

## 連載ナビゲーション

| 回 | 記事タイトル | 概要 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 開発ワークステーション構築 · 目次](https://hippo0913.com/ja/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 全体アーキテクチャ、コンパニオン OSS ツールキット、読み進めガイド |
| `#6` | [Ubuntu vimplus インストール・設定ガイド](https://hippo0913.com/ja/2026/04/01/linux-tools/vimplus-setup/) | vimplus の非侵襲改造：coc.nvim + clangd、LSP キーバインド、デュアルモード Markdown プレビュー |
| `#7` | [Neovim へ移行せずに実現：定番 Vim 9 + vimplus を非侵襲でモダンなダークすりガラス調エディタに改造する](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透過背景、角丸不透明フローティングウィンドウ、カプセル型ステータスライン、Vim 9 ネイティブインデントガイド、Buffer 単位の大容量ファイル最適化 |
| `#8` | [Ubuntu 開発ツール外観統一実践：VS Code / Cursor / tmux / Delta / fzf / Typora](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code / Cursor 細部調整、プラグイン不要の tmux カプセル型ステータスバー、モダンターミナル効率化チェーン |
| **`#9`** | **[Vim 9 + vimplus 頻出トラブル解決早見表](https://hippo0913.com/ja/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/)**（本記事） | **ビルド機能診断、tmux の True Color と波線透過、すりガラス透過失効、coc.nvim エラー、大容量ファイル汚染の解決策** |

---

元記事（最新版・設定早見表）：[Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/?utm_source=zenn&utm_medium=syndication&utm_campaign=07-vim9-vimplus-troubleshooting-cheatsheet)（8 言語アーカイブ：[hippo0913.com/ja/](https://hippo0913.com/ja/?utm_source=zenn&utm_medium=syndication&utm_campaign=07-vim9-vimplus-troubleshooting-cheatsheet)）

関連オープンソースキット（`--dry-run` / `--restore` 対応の Ubuntu GNOME・Vim 9 設定スクリプト）: [hippo0913/ubuntu-dev-workstation-kit](https://github.com/hippo0913/ubuntu-dev-workstation-kit?utm_source=zenn&utm_medium=syndication&utm_campaign=07-vim9-vimplus-troubleshooting-cheatsheet)
<!-- zenn-retry: 2026-12-29T02:43:26.711Z -->
