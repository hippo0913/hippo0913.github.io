---
title: "Neovim へ移行せずに実現：定番 Vim 9 + vimplus を非侵襲でモダンなダークすりガラス調エディタに改造する"
emoji: "🐧"
type: "tech"
topics: ["ubuntu", "linux", "gnome", "dotfiles"]
published: true
---

:::message
この記事は筆者の技術ブログ [Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/?utm_source=zenn&utm_medium=syndication) の日本語版クロスポストです。
:::

![](https://hippo0913.com/img/ubuntu-gnome/05-vim9-cover.webp)

「Vim をモダンなエディタに改造する」というと、コミュニティの記事の 10 本中 9 本は冒頭で「まず Neovim + LazyVim へ移行しましょう」と勧めてきます。しかし、すでに Ubuntu 上で **定番の Vim 9 + `vimplus` + `coc.nvim`** を使い込んでおり、指先がカンマ（`,`）起点のキーバインドに完全に馴染んでいるなら、わざわざ Lua エコシステムへ作り直す必要はありません。

編集するのは **3 つのユーザーカスタムファイルだけ**（`~/.vimplus/.vimrc` 本体には一切触れません）。それだけで定番の Vim 9 を見た目とパフォーマンスの両方が洗練されたモダンなダークすりガラス調ターミナルエディタへ引き上げ、これまでの記事で構築してきた Ubuntu のダークすりガラス調デスクトップや VS Code / Cursor の配色と完全に一体化できます。

- **統一されたダークすりガラス調ビジュアル**：`Catppuccin Mocha` の True Color 配色でターミナルのすりガラス背景を透過させつつ、`Pmenu` 補完メニューと `coc.nvim` のホバードキュメントは**ダーク不透明ベース + スカイブルーの角丸ボーダー**に固定し、透過感と文字の視認性を両立します。
- **モダンな操作ディテール**：角丸カプセル型の `vim-airline` ステータスライン／タブライン、極細のウィンドウ分割線、末尾空行の `~` チルダ非表示、モードに応じたターミナルカーソル形状の自動切り替え、そして従来の `indentLine` プラグインを **Vim 9 ネイティブの `leadmultispace`** で置き換えます。
- **堅実なパフォーマンス最適化**：この構成全体のコールドスタートは実測約 **130ms**。超長行のシンタックスハイライトや同期スキャン深度を適切に制限し、さらに **真の Buffer 単位で動作する 2MB 超大容量ファイルの自動軽量化** を実装することで、通常のコードファイルへ戻っても副作用を一切残しません。

まずは実機での完成画面をご覧ください（Ubuntu 22.04 LTS + Terminator ダークすりガラス + Vim 9.2 + `Sarasa Term SC Nerd`）。

![Vim 9 + vimplus ダークすりガラス調の実機画面：Catppuccin Mocha 透過背景、NERDTree アイコン、Vim 9 ネイティブの細縦線インデントガイド、角丸カプセル型ステータスライン](https://hippo0913.com/img/ubuntu-gnome/05-vim9-overview.webp)

---

## 1. 実測ベースラインと非侵襲 3 ファイルの境界

本構成は**単体でそのまま再現できる**ほか、本連載の [Ubuntu vimplus インストール・設定ガイド](https://hippo0913.com/ja/2026/04/01/linux-tools/vimplus-setup/) をベースにした外観・パフォーマンス発展編としてもそのまま適用できます。

| 項目 | 実機検証ベースライン |
| :--- | :--- |
| OS とエディタ | Ubuntu 22.04 LTS + Vim 9.2 + `vimplus` + `coc.nvim`（`clangd`） |
| ターミナルとフォント | Terminator（すりガラス透過背景）+ `Sarasa Term SC Nerd` |
| カラーパレット | `Catppuccin Mocha`（VS Code / Cursor と同一パレット） |
| 起動速度 | コールドスタート実測約 **131.8ms**（`NERDTree` / `Airline` / `LeaderF` / `Tagbar` / `coc.nvim` 込み） |

将来のアップグレードやロールバックをストレスなく行えるよう、すべての変更は次の **3 つのユーザーレイヤーファイル** のみに厳密に限定し、`~/.vimplus/.vimrc` 本体には一切手を入れません。

1. `~/.vimrc.custom.plugins`：`catppuccin/vim` テーマプラグインを 1 行追加するだけ。
2. `~/.vimrc.custom.config`：True Color、階層透過、カプセル型ステータスライン、Vim 9 ネイティブインデントガイド、パフォーマンス／大容量ファイル保護フックを記述。
3. `~/.vim/coc-settings.json`：`coc.nvim` の補完・ホバードキュメント・診断フローティングウィンドウの角丸ボーダーを有効化。

---

## 2. ステップ 1：`catppuccin/vim` テーマプラグインのインストール

`~/.vimrc.custom.plugins` に公式 Vim テーマプラグインを 1 行追加します（`catppuccin_mocha` カラースキームと対応する `vim-airline` テーマが同梱されています）。

```vim
" ~/.vimrc.custom.plugins
Plug 'catppuccin/vim', { 'as': 'catppuccin' }
```

Vim 上で `,s` を押して設定を再読み込みした後、`,,i`（または `:PlugInstall`）を実行してインストールします。ターミナルから GitHub への直結がタイムアウトしやすい場合は、次の shallow clone コマンド 1 行で `vim-plug` 配下へ直接配置することもできます。

```bash
git clone --depth=1 https://github.com/catppuccin/vim.git ~/.vim/plugged/catppuccin
```

---

## 3. ステップ 2：外観カスタマイズとパフォーマンス最適化設定（`~/.vimrc.custom.config`）

まずは `~/.vimrc.custom.config` の末尾にそのまま貼り付けて使える完全な設定ブロックを示します（よくある設定の落とし穴を避けるための設計意図もコード内にまとめています）。

```vim
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" モダンターミナル装飾＆パフォーマンス最適化（Catppuccin Mocha + すりガラス透過背景 + Buffer 単位の大容量ファイル保護）
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""

" 1. 24-bit トゥルーカラー（tmux / screen のネスト端末でも 256 色への劣化を防止）
if has('termguicolors')
    if !empty($TMUX) || &term =~# '^screen\|^tmux'
        let &t_8f = "\<Esc>[38;2;%lu;%lu;%lum"
        let &t_8b = "\<Esc>[48;2;%lu;%lu;%lum"
    endif
    set termguicolors
endif

" 2. 階層透過ポリシー：メイン編集領域は端末のすりガラスを透過させ、補完メニューと coc フロート窓はダーク不透明を維持
function! s:ApplyTransparentCatppuccin() abort
    for l:grp in ['Normal', 'NonText', 'LineNr', 'SignColumn', 'EndOfBuffer', 'Folded', 'FoldColumn', 'StatusLineNC', 'TabLineFill']
        execute 'highlight ' . l:grp . ' ctermbg=NONE guibg=NONE'
    endfor
    highlight VertSplit ctermbg=NONE guibg=NONE guifg=#45475a
    highlight CursorLine ctermbg=NONE guibg=#2a2b3d
    highlight CursorLineNr ctermbg=NONE guibg=NONE guifg=#89b4fa gui=bold
    highlight LineNr guifg=#6c7086
    highlight SpecialKey guifg=#45475a
    highlight Whitespace guifg=#3b3d52
    " 補完と LSP フロート窓は Catppuccin Base 不透明背景 + スカイブルー枠線を維持し、背景文字の透けによる視認性低下を防止
    highlight Pmenu guibg=#1e1e2e guifg=#cdd6f4
    highlight PmenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight PmenuSbar guibg=#313244
    highlight PmenuThumb guibg=#585b70
    highlight CocFloating guibg=#1e1e2e guifg=#cdd6f4
    highlight CocMenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight FloatBorder guibg=#1e1e2e guifg=#89b4fa
endfunction

" colorscheme 実行前に必ず ColorScheme autocmd を登録し、初回読み込み直後から透過背景を効かせる
augroup ModernVimBeautify
    autocmd!
    autocmd ColorScheme * call s:ApplyTransparentCatppuccin()
augroup END

" Catppuccin Mocha への安全な切り替え：新規マシンでプラグイン未導入時は onedark へ優雅にフォールバックし起動エラーを防ぐ
try
    colorscheme catppuccin_mocha
    let g:airline_theme = 'catppuccin_mocha'
catch /^Vim\%((\a\+)\)\=:E185/
    colorscheme onedark
    let g:airline_theme = 'onedark'
endtry

" 3. ミニマルな分割縦線 & ファイル末尾の空行 ~ チルダ記号を非表示
set fillchars+=eob:\ ,vert:│

" 4. 角丸カプセル風 Airline ステータスバー（Sarasa Term SC Nerd などの Nerd Font が必要）
"    純 ASCII の Unicode エスケープ表記を採用し、Web コピー時の文字化けをゼロ化（Vim 9 で元のリテラルとバイト完全一致）
let g:airline_left_sep = "\ue0b4"
let g:airline_left_alt_sep = "\ue0b5"
let g:airline_right_sep = "\ue0b6"
let g:airline_right_alt_sep = "\ue0b7"
let g:airline#extensions#tabline#left_sep = "\ue0b4"
let g:airline#extensions#tabline#left_alt_sep = "\ue0b5"

" モードに応じて端末カーソル形状を自動切替（Normal ブロック / Insert 細い縦線 / Replace アンダーライン）
let &t_SI = "\e[6 q"
let &t_SR = "\e[4 q"
let &t_EI = "\e[2 q"

" 5. 操作感の調整と Vim 9 ネイティブの細縦線インデントガイド（プラグイン不要で indentLine を代替）
set ttimeoutlen=10
set scrolloff=5
set sidescrolloff=5
set mouse=a
set number
set norelativenumber
set list
set listchars=tab:▸\ ,trail:·,leadmultispace:│\ \ \ 

" 相対行番号ジャンプ（6j / 8k 等）に慣れたら、下のコメントアウトを解除すれば有効化可能
" set relativenumber

" 6. 描画パフォーマンスと >2MB 大容量ファイルの Buffer 単位フリーズ防止保護
set synmaxcol=300
syntax sync maxlines=200
let g:NERDTreeExactMatchHighlightFullName = 0
let g:NERDTreePatternMatchHighlightFullName = 0

function! s:RestoreLargeFileEventIgnore() abort
    if exists('s:large_file_saved_ei')
        let &eventignore = s:large_file_saved_ei
        unlet s:large_file_saved_ei
    endif
endfunction

function! s:HandleLargeFilePre() abort
    let l:file = expand('<afile>')
    if empty(l:file)
        return
    endif
    let l:size = getfsize(l:file)
    if l:size > 2 * 1024 * 1024 || l:size == -2
        let b:large_file = 1
        let b:coc_enabled = 0
        let b:current_syntax = 'largefile'
        if !exists('s:large_file_saved_ei')
            let s:large_file_saved_ei = &eventignore
        endif
        " 大容量ファイル読込の瞬間だけ FileType/Syntax を無効化し、読込直後に即復元して他 Buffer を汚染しない
        set eventignore+=FileType,Syntax
        setlocal noswapfile undolevels=-1 bufhidden=unload
    endif
endfunction

function! s:ApplyLargeFileLocal() abort
    call s:RestoreLargeFileEventIgnore()
    if get(b:, 'large_file', 0)
        noautocmd setlocal filetype=largefile
        setlocal syntax=OFF foldmethod=manual nowrap nolist nocursorline
        let w:large_file_win_dirty = 1
    elseif exists('w:large_file_win_dirty')
        unlet w:large_file_win_dirty
        setlocal foldmethod< wrap< list< cursorline<
    endif
endfunction

augroup LargeFileOptimize
    autocmd!
    autocmd BufReadPre * call s:HandleLargeFilePre()
    autocmd BufReadPost,BufWinEnter * call s:ApplyLargeFileLocal()
    autocmd BufEnter * call s:RestoreLargeFileEventIgnore()
augroup END
```

この設定には、**落とし穴を根本から防ぐ 5 つの設計ポイント**が込められています。順に押さえておきましょう。

1. **なぜ `autocmd ColorScheme *` を `colorscheme` より前に書くのか？**
   設定末尾に `colorscheme xxx` を書いたあと裸で `highlight Normal guibg=NONE` を並べると、途中でテーマを切り替えたり設定を再読み込みしたりした瞬間に透過ハイライトが消えてしまいます。先に `ColorScheme` フックを登録してから `try/catch` でテーマを適用すれば、初回起動時から確実に反映され、新環境でまだ `catppuccin` を入れていない場合でも安全に `onedark` へフォールバックできます。
2. **なぜ「メイン背景は透過 + フローティングウィンドウは不透明」の階層設計にするのか？**
   `Pmenu` や `CocFloating` まで透過させてしまうと、コードの上に補完候補やホバードキュメントが重なったとき、背後の色付きコードが透けて文字が判読しづらくなります。フローティング要素だけは Catppuccin Base の濃い不透明背景（`#1e1e2e`）、スカイブルー枠線（`#89b4fa`）、高コントラストな選択行（`#3584e4`）で固定することで、すりガラスの開放感と IDE クラスの視認性を両立しています。
3. **なぜ Airline のカプセル区切りにリテラル文字ではなく `"\ue0b4"`–`"\ue0b7"` を使うのか？**
   Powerline 拡張の角丸グリフは Private Use Area（私用領域）に属するため、Web 記事へそのまま貼り付けると豆腐文字 `□` になったり、読者がコピーした際に不正な文字が混入したりしがちです。Vim 9 ではダブルクォート内の `"\ue0b4"` エスケープがリテラル文字と**バイト単位で完全に等価**になるため、コピー時の文字化けをゼロにできます。
4. **なぜ `indentLine` を Vim 9 ネイティブの `leadmultispace` に置き換え、`ttimeoutlen=10` にするのか？**
   - `indentLine` は `conceal` 機能でバッファ表示を書き換えるため、JSON や Markdown の引用符表示に干渉しやすく、大きなファイルをスクロールする際の再描画も重くなりがちです。Vim 9 ネイティブの `listchars=...,leadmultispace:│\ \ \ ` は C コアが直接描画するため、プラグイン不要・カクつきなし・テキスト非破壊です。
   - `vimplus` のデフォルトではキーコードタイムアウトが長めだったり `0` だったりしますが、`ttimeoutlen=10` にすると `Esc` でインサートモードを抜ける際の体感遅延をなくしつつ、`0` 指定時に SSH / tmux 越しの揺らぎで矢印キーのエスケープシーケンスが分断される事故も防げます。
5. **なぜ大容量ファイル対策で単純な `syntax off` や `BufReadPre` だけの `filetype=largefile` ではダメなのか？**
   - ネットで広く出回っている 1 行スニペットは `autocmd BufReadPre * ... | setlocal eventignore+=FileType foldmethod=manual noswapfile | syntax off` と書きがちですが、ここには 2 つのグローバルな罠があります。`eventignore` は純粋なグローバルオプションなので `setlocal eventignore+=FileType` でも Vim インスタンス全体の `&eventignore` が書き換わり、後から開く小さなファイルまで `FileType` が発火しなくなります。さらに `syntax off` は Vim インスタンス全体のシンタックスハイライトを止めてしまいます。
   - 一方で、`eventignore` と `syntax off` を外して `BufReadPre` で `setlocal filetype=largefile` だけ書いても、Vim 本体の `readfile()` は `BufRead` に入るタイミングで `did_filetype` をリセットするため、`filetypedetect` が依然として `*.cpp -> setf cpp` を発火させ、`tagbar` が数 MB の `.cpp` に同期的に `ctags` を走らせてフリーズしてしまいます。
   - 上記の 3 段階フックは `~/.vimrc.custom.config` に記述されているため、実行順がちょうど **`filetypedetect` の後、かつ `coc_nvim` や `TagbarAutoCmds` の前** に入ります。`BufReadPre` では読み込みの一瞬だけ `FileType,Syntax` を抑止し、`BufReadPost / BufWinEnter`（および保険の `BufEnter`）で即座にグローバル `&eventignore` を復元。大容量ファイルには `noautocmd setlocal filetype=largefile` と `syntax=OFF` を適用して `coc.nvim` と `tagbar` を `0ms` でスキップさせ、さらにウィンドウのダーティフラグ `w:large_file_win_dirty = 1` を使って通常ファイルへ戻った際に `setlocal foldmethod< wrap< list< cursorline<` でウィンドウローカルオプションを元通り復元します。これにより**大容量ファイルは即座に開き、通常ファイルには一切副作用を残さない**挙動を実現しています。

---

## 4. ステップ 3：`coc.nvim` の角丸不透明フローティングウィンドウを有効化（`~/.vim/coc-settings.json`）

先ほど定義した `CocFloating` と `FloatBorder` ハイライトグループに合わせ、`~/.vim/coc-settings.json` でホバードキュメント、補完ポップアップ、診断フローティングウィンドウの角丸ボーダーを統一的に有効化します。

```json
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false,
  "hover.floatConfig": {
    "border": true,
    "rounded": true
  },
  "suggest.floatConfig": {
    "border": true,
    "rounded": true
  },
  "diagnostic.floatConfig": {
    "border": true,
    "rounded": true
  }
}
```

保存後、`compile_commands.json` を備えた C++ ファイルを再度開き、頻度の高い 2 つのフローティング表示を実機で確認します。

1. **`K` キーでシンボルのホバードキュメントを表示**：ダーク不透明ベース `#1e1e2e` のフローティングウィンドウに `#89b4fa` の細い角丸ボーダーがすりガラス調コードの上に浮かび、関数シグネチャ・引数型・ドキュメントコメントが背景に埋もれずくっきり読めます。

![coc.nvim ホバードキュメントの角丸ダーク不透明フローティングウィンドウ実機画面（#1e1e2e ベース + #89b4fa ボーダー）](https://hippo0913.com/img/ubuntu-gnome/05-vim9-coc-hover.webp)

2. **Insert モードに入って `cache_.` を入力し `clangd` 補完を呼び出す**：左下のステータスラインがミントグリーンの `INSERT` カプセルへシームレスに切り替わり、カーソルが細い縦線（`\e[6 q`）へ変化すると同時に、見やすい角丸ダーク不透明の補完候補ポップアップが表示されます。

![coc.nvim Insert モードの角丸補完ポップアップと細縦線カーソルの実機画面](https://hippo0913.com/img/ubuntu-gnome/05-vim9-coc-completion.webp)

---

## 5. ステップ 4：起動時間・設定状態・大容量ファイル分離の検証

設定を変えたら感覚だけで終わらせず、3 つの実測コマンドで起動速度・設定の反映状態・大容量ファイル分離をまとめて検証します。

### 1. コールドスタート所要時間の計測

```bash
vim --startuptime /tmp/vim-startup.log +q && tail -n 15 /tmp/vim-startup.log
```

実機での末尾出力は次のとおりです（合計 **131.8ms** で、日常的に `vim` を叩いても待ち時間をほとんど感じません）。

```text
078.115  002.935  002.935: sourcing ~/.vim/plugged/vim-fugitive/autoload/fugitive.vim
079.517  000.961  000.961: sourcing ~/.vim/plugged/tagbar/autoload/tagbar.vim
094.370  000.292  000.292: sourcing ~/.vim/plugged/tagbar/autoload/tagbar/types/uctags.vim
130.744  080.976: opening buffers
130.884  000.043  000.043: sourcing ~/.vim/plugged/LeaderF/autoload/lfMru.vim
131.598  000.811: BufEnter autocommands
131.600  000.002: editing files in windows
131.792  000.031  000.031: sourcing ~/.vim/plugged/vim-airline/autoload/airline/extensions/tabline/buflist.vim
```

### 2. カラースキームと主要オプションの確認

Vim のコマンドラインで次を実行します。

```vim
:echo g:colors_name &termguicolors &number &relativenumber
```

期待される出力は次のとおりです（左からカラースキーム名、24-bit True Color 有効、絶対行番号有効、相対行番号無効）。

```text
catppuccin_mocha 1 1 0
```

### 3. 2MB 超大容量ファイル Buffer 単位分離の 2 台実機検証

**Ubuntu 22.04** と **Ubuntu 24.04** の 2 台の実機で、3MB 超の巨大な `.cpp` と通常の小さな `.cpp` を用意し、`:edit large.cpp -> :edit small.cpp` とコマンドライン直開き `vim large.cpp -> :edit small.cpp` の両パターンを検証したところ、完全に一貫した結果が得られました。

| 検証環境 | テスト対象 | 大容量ファイル読み込み時の状態 | 同一ウィンドウで小さな `.cpp` へ戻った時の状態 |
| :--- | :--- | :--- | :--- |
| **Ubuntu 22.04** + Vim 9.2 + `coc.nvim` + `tagbar` | `3.2MB`（38,000 行）`.cpp` → `88B` `.cpp` | **`0.0337s`（33.7ms で即座に展開）**<br>`b:large_file=1`、`b:coc_enabled=0`、`ft=largefile`、`syn=OFF`、`synID=`（空）、`ul=-1`、`foldmethod=manual`、`list=0`、`cursorline=0` | `b:large_file=0`、`ft=cpp`、`syn=cpp`；シンタックスハイライトグループが完全復帰（`#include → cInclude`、`int → cType`、文字列 `→ cppString`）；`list=1`、`cursorline=1` が自動復元；`&g:eventignore` は空かつ `g:syntax_on=1` |
| **Ubuntu 24.04** + Vim 9.1 + `YouCompleteMe` | `3.3MB`（100,000 行）`.cpp` → 小さな `.cpp` | `ft=largefile`、`syn=OFF`、重い解析をスキップして即座に展開 | `ft=cpp`、`syn=cpp`、`cInclude`/`cType` ハイライトと `list=1` が完全復元、グローバルへの残留ゼロ |

---

## 6. 用途別チューニングとワンコマンドバックアップ・ロールバック

### 1. よく使う 3 つのカスタマイズスイッチ

| 用途・好み | 変更箇所（`~/.vimrc.custom.config`） |
| :--- | :--- |
| **すりガラス透過ではなく、純粋なダーク不透明背景にしたい** | `augroup ModernVimBeautify` ブロック（約 4 行）をコメントアウトすれば、`catppuccin_mocha` 標準の `#1e1e2e` ダーク不透明背景がそのまま使えます |
| **`6j` / `8k` の相対行番号ジャンプを使いたい** | `" set relativenumber` のコメントを外すだけで、`set number` と組み合わさったハイブリッド行番号（現在行は絶対行番号、上下は相対距離）になります |
| **行末の余分な空白を示すドット表示を消したい** | `listchars` から `trail:·,` を外し、`set listchars=tab:▸\ ,leadmultispace:│\ \ \ ` に変更します |

### 2. ワンコマンドバックアップと非破壊ロールバック

変更前にバックアップを取る習慣をつけておけば、対象の 3 ファイルを 1 行で丸ごとスナップショットでき、戻したいときも 1 コマンドで痕跡なく復元できます。

```bash
# ワンクリックバックアップ
mkdir -p ~/.local/share/vim-beautify-backup && \
cp -a ~/.vimrc.custom.plugins ~/.vimrc.custom.config ~/.vim/coc-settings.json ~/.local/share/vim-beautify-backup/

# ワンクリックロールバック（プラグインディレクトリも削除する場合は rm -rf ~/.vim/plugged/catppuccin を追加）
cp -a ~/.local/share/vim-beautify-backup/.vimrc.custom.plugins ~/.vimrc.custom.plugins && \
cp -a ~/.local/share/vim-beautify-backup/.vimrc.custom.config ~/.vimrc.custom.config && \
cp -a ~/.local/share/vim-beautify-backup/coc-settings.json ~/.vim/coc-settings.json
```

これで定番の Vim 9 + `vimplus` が、見た目もパフォーマンスもダークすりガラス調のデスクトップ体系と完全に揃いました。さらに日常で欠かせない **VS Code / Cursor の細部チューニング、プラグイン不要の `tmux` カプセル型ステータスバー（Vim の True Color と LSP 波線アンダーライン透過伝送に対応）、`git-delta` / `fzf` / `fd` / `zoxide` ターミナル効率化チェーン、そして Typora / Guake / gedit** まで丸ごと同一の `Catppuccin Mocha` デザイン言語に統一したい方は、次の完結編 👉 [Ubuntu 定番開発ソフトのエンドツーエンド外観統一と効率化実践：VS Code / Cursor / tmux / Git Delta / fzf / Typora オールインワン構築](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) へお進みください。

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
| **`#7`** | **[Neovim へ移行せずに実現：定番 Vim 9 + vimplus を非侵襲でモダンなダークすりガラス調エディタに改造する](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)**（本記事） | **Catppuccin Mocha 透過背景、角丸不透明フローティングウィンドウ、カプセル型ステータスライン、Vim 9 ネイティブインデントガイド、Buffer 単位の大容量ファイル最適化** |
| `#8` | [Ubuntu 定番開発ソフトのエンドツーエンド外観統一と効率化実践：VS Code / Cursor / tmux / Git Delta / fzf / Typora オールインワン構築](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code / Cursor 細部調整、プラグイン不要の tmux カプセル型ステータスバー、delta / fzf / fd / zoxide 効率化チェーン、Typora / Guake / gedit 仕上げ |

---

元記事：[Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/?utm_source=zenn&utm_medium=syndication)（7 言語アーカイブ：[hippo0913.com/ja/](https://hippo0913.com/ja/?utm_source=zenn&utm_medium=syndication)）
