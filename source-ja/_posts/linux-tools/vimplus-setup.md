---
title: Ubuntu vimplus インストール・設定ガイド
date: 2026-04-01 15:30:00
updated: 2026-12-04 10:20:00
tags:
  - Linux 環境
categories:
  - Linux ツール
series: ubuntu-gnome
series_index: 6
description: "Ubuntu 上で vimplus を非侵襲的にカスタマイズし、モダンな Vim 9 ターミナル開発環境を構築する手順を解説：YCM を coc.nvim + clangd に置き換え、補完・ジャンプ・ホバー・リネームと glow + ブラウザのデュアルモード Markdown プレビューまで整えます。"
cover: /img/covers/linux-tools.webp
---

> hippo：Ubuntu のターミナル上で Vim を使って快適に C/C++ や Markdown を書きたいけれど、プラグインを一から組み上げるのは手間がかかりますよね。本記事では `vimplus` を土台にしつつ、補完エンジンをビルド不要でレスポンスの速い `coc.nvim + clangd` に置き換え、すべての変更をユーザーカスタムファイルに集約したうえで、ブラウザとターミナルのデュアルモード Markdown プレビューまで組み込みます。そのまま再現できる一連の構築手順をまとめました。

---

## 1. 構成方針と非侵襲の原則

[vimplus](https://github.com/chxuan/vimplus) は、定番のワンクリック導入型 Vim C/C++ 設定フレームワークです。`NERDTree`（ファイルツリー）、`LeaderF`（ファジー検索）、`Tagbar`（シンボルアウトライン）、`vim-airline`（ステータスライン）、そして扱いやすいカンマ（`,`）をリーダーキーとしたショートカット群が最初から揃っています。

ただし、原版ドキュメントのまま近年の Ubuntu（22.04 / 24.04）へ導入すると、避けて通れない 2 つの課題にぶつかります。
1. 原版のデフォルト補完エンジンは **YouCompleteMe（YCM）** であり、重い C++ 依存関係をローカルに取得してビルドする必要があり、時間がかかるうえ Python / Clang のバージョン不整合によるエラーに非常に遭遇しやすいこと。
2. 原版には Markdown のリアルタイムプレビューがなく、ホバードキュメント、シンボルリネーム、ワンキー Quickfix といったモダンな LSP（Language Server Protocol）体験も欠けていること。

そこで本記事では、**「フレームワークを土台に＋ユーザー層で非侵襲的に上書きする」**エンジニアリング方針を採用します。
- 基本骨格となる `~/.vimplus/.vimrc` はそのまま保持し、**直接編集しません**。
- プラグインの追加・無効化は `~/.vimrc.custom.plugins`、キーバインドや挙動は `~/.vimrc.custom.config`、LSP 設定は `~/.vim/coc-settings.json` に集約します。
- YCM の代わりに **`coc.nvim` + `clangd`** を採用し、**`markdown-preview.nvim` + `glow`** を統合することで、ビルド時の落とし穴を回避しつつ、後続の外観カスタマイズやパフォーマンス最適化もきれいに重ねられる構成にします。

<!-- more -->

---

## 2. システムとランタイム依存パッケージのインストール

まず、コンパイルツールチェーン、シンボルインデックス、Node.js（`coc.nvim` のランタイム）、`clangd`、ターミナル用 Markdown レンダラー `glow` をまとめてインストールします。

```bash
# 1. 基本システム依存パッケージ
sudo apt update
sudo apt install -y \
    build-essential cmake python3-dev \
    fontconfig universal-ctags ack-grep \
    git vim clangd terminator

# 2. Node.js 22 LTS（coc.nvim および markdown-preview.nvim のランタイム）
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# 3. yarn（markdown-preview.nvim のビルドに必要）
sudo npm install -g yarn

# 4. glow（ターミナル内で Markdown を直接レンダリング）
sudo snap install glow
```

主要コンポーネントの役割一覧は以下のとおりです。

| コンポーネント | 役割 |
| :--- | :--- |
| `vim` | Ubuntu 22.04 / 24.04 標準搭載またはアップグレード済みの Vim 9.x を推奨（`vim --version \| head -n 1` で確認） |
| `universal-ctags` / `ack-grep` | それぞれ `Tagbar` のシンボルアウトラインと `LeaderF` の全体検索を駆動 |
| `nodejs` + `yarn` | `coc.nvim` の非同期 LSP プロセス実行、および `markdown-preview.nvim` のビルドに必要 |
| `clangd` | C/C++ 言語サーバー。自動補完、定義ジャンプ、参照検索、リアルタイム診断を提供 |
| `glow` | 軽量なターミナル Markdown レンダラー。独立ウィンドウや Vim 内蔵ターミナル分割での閲覧に対応 |

インストール後、各ツールのバージョンを確認しておきます。

```bash
vim --version | head -n 1
node --version    # v22.x を想定
yarn --version
clangd --version
glow --version
```

---

## 3. vimplus のインストールとカスタムプラグイン層

### 3.1 vimplus の取得と初期化

```bash
git clone https://github.com/chxuan/vimplus.git ~/.vimplus
cd ~/.vimplus
./install.sh
```

スクリプトを実行すると、`~/.vimrc -> ~/.vimplus/.vimrc` のシンボリックリンクが自動作成され、ホームディレクトリに 2 つのユーザーカスタム設定ファイルが生成されます。
- `~/.vimrc.custom.plugins`：プラグインの追加導入や無効化を専用に管理
- `~/.vimrc.custom.config`：基本オプション、キーマッピング、テーマ設定の上書きを専用に管理

### 3.2 `~/.vimrc.custom.plugins` で coc.nvim と Markdown プレビューを宣言する

`~/.vimrc.custom.plugins` を開き、原版の YCM を無効化したうえで `coc.nvim` と `markdown-preview.nvim` を追加します。

```vim
" ~/.vimrc.custom.plugins
" 重量級でビルドが煩雑な YouCompleteMe を無効化し、coc.nvim + clangd に移行
UnPlug 'ycm-core/YouCompleteMe'

" モダンな LSP クライアントとブラウザ Markdown リアルタイムプレビュー
Plug 'neoclide/coc.nvim', {'branch': 'release'}
Plug 'iamcco/markdown-preview.nvim', { 'do': 'cd app && yarn install' }
```

### 3.3 プラグインの一括インストール

```bash
vim -c "PlugInstall" -c "q" -c "q"
```

> **ヒント**：`:PlugInstall` 実行時に `markdown-preview.nvim` で `yarn install` エラーが出た場合でも、プラグイン全体を入れ直す必要はありません。対象ディレクトリへ移動して手動で再実行するだけで復旧できます。
> ```bash
> cd ~/.vim/plugged/markdown-preview.nvim && yarn install && cd app && yarn install
> ```

---

## 4. coc.nvim の操作性とデュアルモード Markdown プレビューの設定

### 4.1 `~/.vimrc.custom.config` に LSP とプレビュー用ショートカットを揃える

`coc.nvim` を導入した直後に「補完候補で `Enter` を押しても確定されない」「`gd` のジャンプが時々効かない」と感じる原因の多くは、快適なインタラクション用マッピングが不足していることと、`vimplus` 標準のキーバインドが `gd` / `gr` を先に上書きしてしまうことにあります。以下の内容を `~/.vimrc.custom.config` に追記すれば一括で整います。

```vim
" ~/.vimrc.custom.config

"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 1. coc.nvim の補完・ジャンプ・診断体験を強化
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 左端のサイン列を常時確保し、エラー/警告アイコン表示時のコード横揺れを防止
set signcolumn=yes
" CursorHold の発火時間をデフォルト 4000ms から 300ms へ短縮し、診断・ハイライト応答を高速化
set updatetime=300

" Tab / Shift-Tab で補完候補を切り替え、Enter で選択項目を確定
inoremap <silent><expr> <TAB>
      \ coc#pum#visible() ? coc#pum#next(1) :
      \ CheckBackspace() ? "\<Tab>" :
      \ coc#refresh()
inoremap <expr><S-TAB> coc#pum#visible() ? coc#pum#prev(1) : "\<C-h>"
inoremap <silent><expr> <CR> coc#pum#visible() ? coc#pum#confirm()
                              \: "\<C-g>u\<CR>\<c-r>=coc#on_enter()\<CR>"

function! CheckBackspace() abort
  let col = col('.') - 1
  return !col || getline('.')[col - 1]  =~# '\s'
endfunction

" K でカーソル下シンボルのホバードキュメントを表示（LSP 非対応時は Vim 標準ヘルプへ自動フォールバック）
nnoremap <silent> K :call <SID>show_documentation()<CR>
function! s:show_documentation()
  if CocAction('hasProvider', 'hover')
    call CocActionAsync('doHover')
  else
    call feedkeys('K', 'in')
  endif
endfunction

" シンボルリネーム（,rn）とクイックフィックス（,qf）
nmap <leader>rn <Plug>(coc-rename)
nmap <leader>qf <Plug>(coc-fix-current)

" VimEnter タイミングで gd/gy/gi/gr を割り当て、vimplus 標準キーバインドによる上書きを回避
autocmd VimEnter * nmap <silent> gd <Plug>(coc-definition)
autocmd VimEnter * nmap <silent> gy <Plug>(coc-type-definition)
autocmd VimEnter * nmap <silent> gi <Plug>(coc-implementation)
autocmd VimEnter * nmap <silent> gr <Plug>(coc-references)

"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 2. Markdown デュアルプレビュー（ブラウザリアルタイム同期 + glow ターミナル描画）
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" <F7> でブラウザリアルタイムプレビュー起動、<F8> で停止
nmap <silent> <F7> <Plug>MarkdownPreview
nmap <silent> <F8> <Plug>MarkdownPreviewStop

" Markdown ファイルでのみ有効な glow ターミナルプレビュー（デフォルト leader はカンマ ,）
" ,mp：独立 Terminator ウィンドウで閲覧；,mv：Vim 9 内蔵 :terminal で分割プレビュー
autocmd FileType markdown nnoremap <buffer> <leader>mp :silent !terminator -x 'cd %:h && glow %:t'<CR>
autocmd FileType markdown nnoremap <buffer> <leader>mv :terminal glow %:p<CR>A
```

### 4.2 `~/.vim/coc-settings.json` の初期化と `coc-clangd` の導入

まず `coc.nvim` の基本設定を作成します（先頭候補の自動選択を抑止し、保存時の自動フォーマットもオフにして、既存チームコードへの意図しない差分混入を防ぎます）。

```bash
mkdir -p ~/.vim
cat > ~/.vim/coc-settings.json << 'EOF'
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false
}
EOF
```

続けて、C/C++ 向け言語サーバー拡張機能 `coc-clangd` を同期モードでインストールします。

```bash
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

> **C/C++ プロジェクトで補完精度を高める重要ポイント**：`clangd` がヘッダー検索パスやマクロ定義を正確に解析するには、プロジェクトルートに `compile_commands.json` が必要です。
> - **CMake プロジェクト**：ビルド時に `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON` を指定し、`build/compile_commands.json` をプロジェクトルートへシンボリックリンクします。
> - **Makefile プロジェクト**：`sudo apt install bear` を導入したうえで `bear -- make` を 1 回実行するだけで自動生成できます。

---

## 5. Nerd Font の設定

`NERDTree` や `vim-airline` は Nerd Font のアイコングリフに依存しています。

- **おすすめ（本連載のデスクトップフォントと統一）**：第 3 回で設定した **`Sarasa Term SC Nerd`** をそのまま使用します。欧文と CJK が厳密に 2:1 の等幅で揃い、Powerline・カプセル装飾・ファイル種別アイコンもネイティブで網羅されています。
- **英数字コード中心の軽量な代替案**：Sarasa フォントを未導入の場合は、`vimplus` 同梱のフォントをフォールバックとして利用できます。

```bash
mkdir -p ~/.local/share/fonts
cp ~/.vimplus/fonts/"Droid Sans Mono Nerd Font Complete.otf" ~/.local/share/fonts/
fc-cache -vf ~/.local/share/fonts
```

Terminator や GNOME Terminal の設定画面で対象の Nerd Font を選択し、**ターミナルを完全に終了してから再度起動**してください（ターミナルは起動時にフォントを読み込むため、実行中に変更しても既存ウィンドウには即座に反映されません）。

---

## 6. 検証チェックリストと他言語への拡張

`compile_commands.json` を備えた C/C++ ファイルと `.md` ファイルをそれぞれ開き、各項目を順番に確認します。

| 機能 | ショートカット / コマンド | 期待される動作 |
| :--- | :--- | :--- |
| ファイルツリー | `,n` | 左側で `NERDTree` ファイルブラウザを開閉でき、アイコンが四角く文字化けしない |
| ファジーファイル検索 | `,f` | `LeaderF` のファジー検索ウィンドウが開く |
| コード補完 | `.` / `->` または文字入力 | `coc.nvim` が `clangd` の補完候補一覧を表示し、`Tab` で移動・`Enter` で確定できる |
| ホバードキュメント | `K` | カーソル下の関数・型のシグネチャやコメント説明がポップアップ表示される |
| 定義・参照ジャンプ | `gd` / `gr` | 定義位置へ正確にジャンプ、またはすべての参照箇所を一覧表示する |
| リネーム・クイックフィックス | `,rn` / `,qf` | 複数ファイルにまたがる安全なシンボルリネーム / 診断に対する修正候補の表示 |
| シンボルアウトライン | `,t` | 右側で `Tagbar` の関数・構造体アウトラインを開閉できる |
| ブラウザ Markdown プレビュー | `<F7>` / `<F8>` | ブラウザでのリアルタイム同期プレビューを開始・停止できる |
| ターミナル Markdown プレビュー | `,mp` / `,mv` | 独立ターミナルウィンドウ、または Vim 9 `:terminal` 分割で `glow` レンダリング表示 |
| LSP ヘルスチェック | `:CocInfo` | `clangd` サービスの状態が `running` と表示される |

Python、JSON、Shell、フロントエンド言語にも対応させたい場合は、該当する coc 拡張機能を追加するだけです。

| 拡張機能名 | 対象言語 | インストールコマンド |
| :--- | :--- | :--- |
| `coc-pyright` | Python | `:CocInstall coc-pyright` |
| `coc-json` | JSON / JSONC | `:CocInstall coc-json` |
| `coc-sh` | Bash / Zsh | `:CocInstall coc-sh` |
| `coc-html` / `coc-css` | HTML / CSS | `:CocInstall coc-html coc-css` |

---

## 7. バックアップと他マシンへの移行

カスタマイズ資産は 3 つのユーザーファイルと `~/.vimplus` ディレクトリだけに収まっているため、バックアップも別マシンへの復元も非常にシンプルです。

```bash
# バックアップ
tar czf ~/vimplus-backup.tar.gz -C ~ .vimplus .vimrc.custom.plugins .vimrc.custom.config .vim/coc-settings.json

# 新規マシンへの復元（先にシステム依存パッケージ・Node.js・clangd を導入）
tar xzf ~/vimplus-backup.tar.gz -C ~
ln -sf ~/.vimplus/.vimrc ~/.vimrc
mkdir -p ~/.vim
ln -sf ~/.vimplus/colors ~/.vim/colors
ln -sf ~/.vimplus/ftplugin ~/.vim/ftplugin
ln -sf ~/.vimplus/autoload ~/.vim/autoload
vim -c "PlugInstall" -c "q" -c "q"
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

ここまでで、ビルド不要かつフル機能の LSP とデュアルモード Markdown プレビューを備えた Vim 9 ターミナル IDE が完成しました。

> **次のステップ（モダンな外観とパフォーマンスチューニング）**：標準状態の `vimplus` でも十分実用的ですが、見た目と性能はまだ「一世代前のターミナル風」のままです――不透明な背景色がデスクトップのダークすりガラス調から浮いてしまい、補完フローティングウィンドウに角丸枠がなく、大容量ファイルでは固まりやすいといった課題が残ります。次回も同じ**非侵襲 3 ファイルの原則**を守りながら、この定番 Vim 9 + `vimplus` を **Catppuccin Mocha ダークすりガラス調＋カプセル型ステータスライン＋Vim 9 ネイティブインデントガイド＋約 130ms コールドスタート＋2MB 超 Buffer 単位の大容量ファイルフリーズ防止**を備えたモダンなターミナルエディタへ引き上げます 👉 [Neovim へ移行せずに実現：定番 Vim 9 + vimplus を非侵襲でモダンなダークすりガラス調エディタに改造する](/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)。

---

## 連載ナビゲーション

| 回 | 記事タイトル | 概要 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 開発ワークステーション構築 · 目次](/ja/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | エンドツーエンド設計図、2 台検証ベースライン、読み進めガイド |
| `#1` | [Ubuntu 22.04 GNOME デスクトップ環境構築・設定ガイド](/ja/2026/04/02/linux-tools/gnome-setup/) | 基礎編：GNOME 拡張導入、ウィンドウ操作習慣、X11 / Wayland 選定 |
| `#2` | [Ubuntu GNOME ダークすりガラス調デスクトップ骨格と 2 つのファイルマネージャー透明度統一の落とし穴（22.04 / 24.04）](/ja/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + ダイナミック壁紙、Blur my Shell 調整、Nautilus / Nemo の落とし穴 |
| `#3` | [Ubuntu フォントレンダリング、fontconfig 強バインディング、fcitx5 カスタマイズとショートカットの落とし穴](/ja/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa、強バインディング、IME・ショートカット修正 |
| `#4` | [フレームワーク間の分断に別れを告げる：ターミナル CLI 群、Qt5、VS Code／Cursor・Chrome のダーク一体化](/ja/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza / bat / btop / fastfetch、qt5ct 配色統一、エディタと Chrome の非破壊スクリプト |
| `#5` | [電源オンからロック画面までのフルループ：GRUB・Plymouth・GDM の非破壊カスタマイズとワンコマンド・ロールバック](/ja/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | GRUB baseline JPEG、Plymouth bgrt、非破壊 GDM、全体ロールバック早見表 |
| **`#6`** | **[Ubuntu vimplus インストール・設定ガイド](/ja/2026/04/01/linux-tools/vimplus-setup/)**（本記事） | **vimplus の非侵襲カスタマイズ：coc.nvim + clangd、フル LSP キーバインド、デュアルモード Markdown プレビュー** |
| `#7` | [Neovim へ移行せずに実現：定番 Vim 9 + vimplus を非侵襲でモダンなダークすりガラス調エディタに改造する](/ja/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透過背景、角丸不透明浮動ウィンドウ、カプセル型ステータスライン、Vim 9 ネイティブインデントガイド、Buffer 単位の大容量ファイル最適化 |
| `#8` | [Ubuntu 定番開発ソフトのエンドツーエンド外観統一と効率化実践：VS Code / Cursor / tmux / Git Delta / fzf / Typora オールインワン構築](/ja/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code / Cursor 細部調整、プラグイン不要の tmux カプセル型ステータスバー、delta / fzf / fd / zoxide 効率化チェーン、Typora / Guake / gedit 仕上げ |
