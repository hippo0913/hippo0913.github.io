---
title: Ubuntu vimplus インストール・設定ガイド
date: 2026-04-01 15:30:00
updated: 2026-11-30 21:35:00
tags:
  - Linux 環境
categories:
  - Linux ツール
series: ubuntu-gnome
series_index: 6
description: "Ubuntu 上で vimplus をベースに Vim の C/C++ 開発環境を構築・カスタマイズする手順を解説します。デフォルトの YCM を coc.nvim + clangd に置き換え、markdown-preview.nvim と glow を統合。依存パッケージのインストール、カスタム設定、よくある落とし穴、検証チェックリストまで網羅します。"
cover: /img/covers/linux-tools.webp
---

> hippo：Vim で C/C++ を書きたいけれど、プラグインを一から組み上げるのは手間がかかりますよね。本記事では `vimplus` を土台にしつつ、補完エンジンをより軽量な `coc.nvim + clangd` に置き換え、あわせて Markdown プレビュー機能も組み込むまでのインストール・カスタマイズ手順をまとめます。

---

## 1. vimplus とは

[vimplus](https://github.com/chxuan/vimplus) は、chxuan 氏が開発したワンクリック導入型の Vim C/C++ 設定フレームワークです。NERDTree（ファイルツリーブラウザ）、LeaderF（ファジー検索）、Tagbar（シンボルアウトライン）などの定番プラグインがあらかじめ組み込まれています。

> **補足（アップストリーム原版との違い）**：アップストリームの `chxuan/vimplus` は長期間アクティブにメンテナンスされておらず、**原版のデフォルト補完エンジンは YouCompleteMe（YCM）** であり、`coc.nvim` や Markdown プレビュープラグインは標準では含まれていません。本記事では **vimplus の基本フレームワークとキーバインド構成を土台として活用**し、`~/.vimrc.custom.plugins` および `~/.vimrc.custom.config` 経由で **`coc.nvim` + `clangd`** と **`markdown-preview.nvim` + `glow`** を導入します。これにより、比較的新しい Ubuntu 環境で YCM をローカルビルドする際のさまざまな依存トラブルを回避できます。

本記事では、システム依存パッケージの導入、フレームワークの取得、カスタムプラグイン設定から最終確認までの一連の手順を解説するとともに、実運用で遭遇した落とし穴とその対処法も記録します。

<!-- more -->

---

## 2. システム依存パッケージのインストール

まずは基本となる依存パッケージをインストールします。これらは vimplus とそのプラグインを動作させるために必須です。

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake python3-dev \
    fontconfig universal-ctags ack-grep \
    git vim terminator
```

各パッケージの用途は以下のとおりです。

| パッケージ名 | 用途 |
|---|---|
| build-essential | コンパイルツールチェーン（gcc、make など）。一部の Vim プラグインでローカルビルドに必要 |
| cmake | ビルドシステム。C/C++ プロジェクトのビルドおよび一部 Vim プラグインのローカルビルドに必要 |
| python3-dev | Python 開発用ヘッダーファイル。一部のプラグインのビルド時に必要 |
| fontconfig | フォント管理ツール。Nerd Font インストール後にフォントキャッシュを更新するために使用 |
| universal-ctags | コードシンボルインデックスエンジン。Tagbar プラグインが関数・変数一覧を生成するために依存 |
| ack-grep | コード検索ツール。LeaderF などのプラグインがプロジェクト全体の検索に利用 |
| git | バージョン管理ツール。vimplus のプラグイン管理に使用 |
| vim | エディタ本体 |
| terminator | ターミナルエミュレータ（任意ですが、標準ターミナルの代替としておすすめ） |

---

## 3. Node.js・yarn・clangd・glow のインストール

vimplus に追加する主要プラグインには、別途ランタイム依存パッケージが必要です。

```bash
# 安装 Node.js v22 LTS（通过 NodeSource）
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# 安装 yarn（markdown-preview.nvim 插件依赖它构建）
sudo npm install -g yarn

# 安装 clangd（C/C++ 语言服务器，提供智能补全、跳转、诊断）
sudo apt install -y clangd

# 安装 glow（终端 Markdown 渲染器，,mp 和 ,mv 快捷键依赖）
sudo snap install glow
```

インストール後、各ツールのバージョンを確認します。

```bash
node --version    # 应该是 v22.x
yarn --version    # 1.x 或 4.x 均可
clangd --version  # 任意版本即可
glow --version    # 任意版本即可
```

---

## 4. vimplus のインストール

### 4.1 ワンクリックインストールスクリプトの実行

```bash
git clone https://github.com/chxuan/vimplus.git ~/.vimplus
cd ~/.vimplus
./install.sh
```

インストールスクリプトを実行すると、以下の処理が自動で行われます。
- `~/.vimplus` ディレクトリ配下にプラグイン設定を作成
- `~/.vimplus/.vimrc` を指すシンボリックリンク `~/.vimrc` を作成
- カスタム設定ファイル `.vimrc.custom.config` および `.vimrc.custom.plugins` を生成

スクリプトの完了時点で、Vim のプラグイン管理フレームワークの土台が整います。続いてプラグイン本体を導入します。

### 4.2 カスタム設定ファイルで coc.nvim と Markdown プレビュープラグインを宣言する

原版の `vimplus` には `coc.nvim` と `markdown-preview.nvim` が含まれていないため、インストールスクリプトが生成したカスタムファイルに明示的に追記します。

```vim
" 追加到 ~/.vimrc.custom.plugins
Plug 'neoclide/coc.nvim', {'branch': 'release'}
Plug 'iamcco/markdown-preview.nvim', { 'do': 'cd app && yarn install' }
```

原版に同梱されている YouCompleteMe を使いたくない場合（時間のかかるローカル C++ コンパイルを省きたい場合）は、`~/.vimrc.custom.plugins` に `UnPlug 'ycm-core/YouCompleteMe'` を記述して無効化できます（または `~/.vimplus/.vimrc` 内の YCM の行を直接コメントアウトします）。

あわせて `~/.vimrc.custom.config` に、`,mp`（ブラウザプレビュー）、`,mv`（ターミナル上の `glow` レンダリング）、および `coc.nvim` のジャンプ用キーマッピングを追加しておきます。

```vim
" 追加到 ~/.vimrc.custom.config
" coc.nvim 常用跳转（gd 跳转定义、gr 查看引用）
nmap <silent> gd <Plug>(coc-definition)
nmap <silent> gr <Plug>(coc-references)

" Markdown 预览快捷键（默认 leader 为逗号 ,）
nnoremap <leader>mp :MarkdownPreview<CR>
nnoremap <leader>mv :!glow %<CR>
```

### 4.3 Vim プラグインのインストール

```bash
# 批量安装所有插件
vim -c "PlugInstall" -c "q" -c "q"
```

このコマンドを実行すると Vim が起動し、`.vimrc` および `.vimrc.custom.plugins` に宣言されているすべてのプラグインを `:PlugInstall` で一括インストールしたあと、自動で終了します。

### 4.4 Nerd Font のインストール

vimplus は Nerd Font（プログラミング用アイコンがパッチされた等幅フォント）を使用します。ユーザーフォントディレクトリへインストールします。

```bash
# 安装 Nerd Font 到用户字体目录
mkdir -p ~/.local/share/fonts
cp ~/.vimplus/fonts/"Droid Sans Mono Nerd Font Complete.otf" ~/.local/share/fonts/
fc-cache -vf ~/.local/share/fonts
```

その後、ターミナルの設定画面でフォントを `Droid Sans Mono Nerd Font` に変更してください。設定しない場合、ファイルツリーやステータスバーのアイコンが四角（□）として文字化けします。

---

## 5. coc.nvim の設定

[coc.nvim](https://github.com/neoclide/coc.nvim) は Vim 向けの LSP クライアント（Language Server Protocol：エディタと言語サーバーを接続するための標準プロトコル）です。`clangd` と組み合わせることで、C/C++ のインテリジェント補完、定義ジャンプ、リアルタイム診断などの機能を提供します。

まず、coc の設定ファイルを作成します（インストールスクリプトで自動生成されていない場合）。

```bash
cat > ~/.vim/coc-settings.json << 'EOF'
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false
}
EOF
```

次に、Vim 上で `coc-clangd` 拡張機能をインストールします（`-sync` を付けて、インストール完了後に終了するようにします）。

```bash
# 打开任意文件，同步安装 coc-clangd 后退出
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

インストールが終わったら、C/C++ ファイルを開いて `clangd` が正常に動作するか確認します。

```bash
vim test.c
# 在 Vim 中输入 :CocInfo 查看 coc 状态
# 输入 :CocCommand clangd.workspace.diagnostic 检查 clangd 连接
```

---

## 6. よくある落とし穴と対処法

### 6.1 markdown-preview.nvim で yarn エラーが発生する

`PlugInstall` で `markdown-preview.nvim` をインストールする際、高確率で次のようなエラーが発生します。

```text
yarn install v1.22.x
error An unexpected error occurred
```

このプラグインはインストール後に `yarn` で手動ビルドする必要があるためです。以下のコマンドで対処できます。

```bash
# 手动进入插件目录执行 yarn install
cd ~/.vim/plugged/markdown-preview.nvim && yarn install && cd app && yarn install
```

ビルドが完了すれば、`,mp` ショートカット（または Vim 上で `:MarkdownPreview` を入力）を使ってブラウザで Markdown ファイルをプレビューできるようになります。

### 6.2 フォントが反映されない

Nerd Font をインストールしてターミナル設定で選択したにもかかわらず、アイコンが四角のまま表示される場合は、次の 2 点を確認してください。

1. `fc-cache -vf ~/.local/share/fonts` を実行済みであること（フォントキャッシュの更新）
2. **ターミナルを一度閉じて再起動すること**（ターミナルは起動時にフォントを読み込むため、途中で設定を変更しても即座には反映されない場合があります）

---

## 7. 検証チェックリスト

セットアップが完了したら、C/C++ ファイルを開いて各項目を順番に確認します。

| 機能 | ショートカット / コマンド | 期待される動作 |
|---|---|---|
| ファイルツリー | `,n` | 左側に NERDTree ファイルブラウザが開く |
| ファイルのファジー検索 | `,f` | LeaderF のファイル検索ウィンドウが表示される |
| コード補完 | コード入力時に自動トリガー | 補完メニューが表示され、関数・変数の候補が出る |
| 定義へジャンプ | `gd` | 関数・変数の定義位置へカーソルが移動する |
| 参照の一覧表示 | `gr` | 現在のシンボルのすべての参照箇所が表示される |
| リアルタイム診断 | エラーのあるファイルを開く | エラー箇所に赤い波線が表示される |
| Tagbar | `,t` | 右側にコードシンボル一覧（関数・変数・マクロ）が開く |
| Markdown プレビュー | `,mp` | ブラウザで Markdown のリアルタイムプレビューが開く |
| ターミナル Markdown 表示 | `,mv` | ターミナル内で glow により Markdown がレンダリングされる |
| マルチカーソル編集 | `Ctrl+n` で選択 → `c` で編集 | マルチカーソルによる同時編集ができる |

すべての機能が問題なく動作すれば、開発環境の構築は完了です。

---

## 8. 他のプログラミング言語への拡張

他の言語にも対応させたい場合は、対応する coc 拡張機能をインストールするだけで利用できます。

| 拡張機能名 | 対象言語 | インストールコマンド |
|---|---|---|
| coc-pyright | Python | `:CocInstall coc-pyright` |
| coc-json | JSON | `:CocInstall coc-json` |
| coc-html | HTML | `:CocInstall coc-html` |
| coc-css | CSS | `:CocInstall coc-css` |
| coc-sh | Bash | `:CocInstall coc-sh` |

---

## 9. バックアップと移行

環境構築が終わったら、新しいマシンですぐに復元できるよう、以下のファイルをバックアップしておくことをおすすめします。

```bash
# 打包 vimplus 主目录
tar czf vimplus-backup.tar.gz -C ~ .vimplus

# 备份自定义配置和 coc 配置
cp ~/.vimrc.custom.config ~/vimplus-custom-config.backup
cp ~/.vimrc.custom.plugins ~/vimplus-custom-plugins.backup
cp ~/.vim/coc-settings.json ~/coc-settings.backup
```

復元時はアーカイブを展開し、シンボリックリンクと設定ファイルを戻すだけです。

```bash
tar xzf vimplus-backup.tar.gz -C ~
rm -f ~/.vimrc && ln -s ~/.vimplus/.vimrc ~/.vimrc
cp ~/vimplus-custom-plugins.backup ~/.vimrc.custom.plugins
cp ~/vimplus-custom-config.backup ~/.vimrc.custom.config
mkdir -p ~/.vim
ln -sf ~/.vimplus/colors ~/.vim/colors
ln -sf ~/.vimplus/ftplugin ~/.vim/ftplugin
ln -sf ~/.vimplus/autoload ~/.vim/autoload
cp ~/coc-settings.backup ~/.vim/coc-settings.json
vim -c "PlugInstall" -c "q" -c "q"
```

---

*最終更新：2026-11-30*
