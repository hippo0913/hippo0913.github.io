---
title: Ubuntu vimplus 安裝設定指南
date: 2026-04-01 15:30:00
updated: 2026-11-30 21:35:00
tags:
  - Linux 環境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 6
description: 在 Ubuntu 上以 vimplus 建置並改造 Vim C/C++ 開發環境：以 coc.nvim + clangd 取代預設 YCM，整合 markdown-preview.nvim 與 glow，附上相依套件安裝、自訂設定、踩坑紀錄與驗證清單。
cover: /img/covers/linux-tools.webp
---

> hippo：想用 Vim 寫 C/C++ 但不想從零設定一整套外掛？我用 `vimplus` 打底，再把補全引擎換成更輕量的 `coc.nvim + clangd`，順手加上 Markdown 預覽。這篇記錄完整的安裝與改造流程。

---

## 一、這是什麼東西

[vimplus](https://github.com/chxuan/vimplus) 是 chxuan 開發的一鍵 Vim C/C++ 設定框架，預裝了 NERDTree（檔案樹瀏覽器）、LeaderF（模糊搜尋）、Tagbar（符號大綱）等基礎外掛。

> **說明（與上游原版的差異）**：上游 `chxuan/vimplus` 已長期未積極維護，其**原版預設補全引擎是 YouCompleteMe（YCM）**，並不內建 `coc.nvim` 或 Markdown 預覽外掛。本文的做法是**借用 vimplus 的基礎框架與按鍵配置**，再透過 `~/.vimrc.custom.plugins` / `~/.vimrc.custom.config` 接入 **`coc.nvim` + `clangd`** 以及 **`markdown-preview.nvim` + `glow`**，避免在較新的 Ubuntu 上編譯 YCM 踩一堆相依套件的坑。

本文涵蓋從安裝相依套件、拉取框架、自訂外掛設定到最終驗證的完整流程，同時記錄了實際使用時遇到的坑與解決方式。

<!-- more -->

---

## 二、安裝系統相依套件

先把基礎相依套件裝好。這些是 vimplus 及其外掛運作所必需的：

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake python3-dev \
    fontconfig universal-ctags ack-grep \
    git vim terminator
```

各相依套件的用途如下：

| 套件名稱 | 用途 |
|---|---|
| build-essential | 編譯工具鏈（gcc、make 等），部分 Vim 外掛需要本機編譯 |
| cmake | 建置系統，C/C++ 專案建置及部分需本機編譯的 Vim 外掛會依賴它 |
| python3-dev | Python 開發標頭檔，部分外掛編譯時需要 |
| fontconfig | 字型管理工具，安裝 Nerd Font 後需用它重新整理快取 |
| universal-ctags | 程式碼符號索引引擎，tagbar 外掛依賴它產生函式／變數清單 |
| ack-grep | 程式碼搜尋工具，LeaderF 等外掛會呼叫它進行專案級搜尋 |
| git | 版本控制，vimplus 外掛透過 git 管理 |
| vim | 編輯器本體 |
| terminator | 終端機模擬器（選用，但推薦用來取代預設終端機） |

---

## 三、安裝 Node.js、yarn、clangd、glow

vimplus 的幾個關鍵外掛有額外的執行期相依套件：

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

裝完後驗證一下版本：

```bash
node --version    # 应该是 v22.x
yarn --version    # 1.x 或 4.x 均可
clangd --version  # 任意版本即可
glow --version    # 任意版本即可
```

---

## 四、安裝 vimplus

### 4.1 執行一鍵安裝腳本

```bash
git clone https://github.com/chxuan/vimplus.git ~/.vimplus
cd ~/.vimplus
./install.sh
```

安裝腳本會自動完成以下操作：
- 在 `~/.vimplus` 目錄下建立外掛設定
- 建立 `~/.vimrc` 符號連結指向 `~/.vimplus/.vimrc`
- 產生 `.vimrc.custom.config` 和 `.vimrc.custom.plugins` 兩個自訂設定檔

腳本執行完畢後，Vim 的外掛管理框架就綁定好了。接下來需要安裝外掛本體。

### 4.2 在自訂設定中宣告 coc.nvim 與 Markdown 預覽外掛

原版 `vimplus` 不含 `coc.nvim` 與 `markdown-preview.nvim`，需要在安裝腳本產生的自訂設定檔裡明確宣告：

```vim
" 追加到 ~/.vimrc.custom.plugins
Plug 'neoclide/coc.nvim', {'branch': 'release'}
Plug 'iamcco/markdown-preview.nvim', { 'do': 'cd app && yarn install' }
```

如果不想使用原版內建的 YouCompleteMe（省去耗時的本機 C++ 編譯），可以在 `~/.vimrc.custom.plugins` 中用 `UnPlug 'ycm-core/YouCompleteMe'` 停用它（或直接註解 `~/.vimplus/.vimrc` 裡的 YCM 那一行）。

順手在 `~/.vimrc.custom.config` 中綁定 `,mp`（瀏覽器預覽）與 `,mv`（終端機 `glow` 渲染）以及 `coc.nvim` 跳轉按鍵配置：

```vim
" 追加到 ~/.vimrc.custom.config
" coc.nvim 常用跳转（gd 跳转定义、gr 查看引用）
nmap <silent> gd <Plug>(coc-definition)
nmap <silent> gr <Plug>(coc-references)

" Markdown 预览快捷键（默认 leader 为逗号 ,）
nnoremap <leader>mp :MarkdownPreview<CR>
nnoremap <leader>mv :!glow %<CR>
```

### 4.3 安裝 Vim 外掛

```bash
# 批量安装所有插件
vim -c "PlugInstall" -c "q" -c "q"
```

這行指令會開啟 Vim，自動執行 `:PlugInstall` 安裝 `.vimrc` 及 `.vimrc.custom.plugins` 中宣告的所有外掛，安裝完成後自動離開。

### 4.4 安裝 Nerd Font

vimplus 使用 Nerd Font（內含開發圖示的修補等寬字型）。安裝到使用者字型目錄：

```bash
# 安装 Nerd Font 到用户字体目录
mkdir -p ~/.local/share/fonts
cp ~/.vimplus/fonts/"Droid Sans Mono Nerd Font Complete.otf" ~/.local/share/fonts/
fc-cache -vf ~/.local/share/fonts
```

接著在終端機的偏好設定裡把字型改成 `Droid Sans Mono Nerd Font`，否則檔案樹和狀態列的圖示會顯示成方塊。

---

## 五、設定 coc.nvim

[coc.nvim](https://github.com/neoclide/coc.nvim) 是 Vim 的 LSP 用戶端（Language Server Protocol，一種讓編輯器連接語言伺服器的標準協定）。它搭配 clangd 提供 C/C++ 的智慧補全、跳轉至定義、即時診斷等功能。

先建立 coc 的設定檔（如果安裝腳本沒有自動產生）：

```bash
cat > ~/.vim/coc-settings.json << 'EOF'
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false
}
EOF
```

接著在 Vim 裡安裝 `coc-clangd` 擴充套件（加上 `-sync` 確保安裝完成後再離開）：

```bash
# 打开任意文件，同步安装 coc-clangd 后退出
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

安裝完成後，開啟一個 C/C++ 檔案驗證 clangd 是否正常運作：

```bash
vim test.c
# 在 Vim 中输入 :CocInfo 查看 coc 状态
# 输入 :CocCommand clangd.workspace.diagnostic 检查 clangd 连接
```

---

## 六、踩坑經驗

### 6.1 markdown-preview.nvim 出現 yarn 錯誤

執行 `PlugInstall` 安裝 markdown-preview.nvim 時，很有可能會遇到類似下面這樣的錯誤：

```text
yarn install v1.22.x
error An unexpected error occurred
```

原因是這個外掛需要在安裝後用 yarn 手動建置。解決方法：

```bash
# 手动进入插件目录执行 yarn install
cd ~/.vim/plugged/markdown-preview.nvim && yarn install && cd app && yarn install
```

建置完成後，使用 `,mp` 快捷鍵（或在 Vim 中輸入 `:MarkdownPreview`）就能在瀏覽器裡預覽 Markdown 檔案了。

### 6.2 字型未生效

裝完 Nerd Font 並在終端機設定裡選了字型，但圖示還是方塊？需要確認兩件事：

1. 已執行過 `fc-cache -vf ~/.local/share/fonts`（重新整理字型快取）
2. **關閉終端機並重新開啟**（終端機在啟動時載入字型，中途修改設定不會立即生效）

---

## 七、驗證清單

安裝完成後，開啟一個 C/C++ 檔案，逐項驗證：

| 功能 | 快捷鍵／指令 | 預期結果 |
|---|---|---|
| 檔案樹 | `,n` | 左側開啟 NERDTree 檔案瀏覽器 |
| 模糊搜尋檔案 | `,f` | 彈出 LeaderF 檔案搜尋視窗 |
| 程式碼補全 | 輸入程式碼時自動觸發 | 彈出補全選單，顯示函式／變數候選項目 |
| 跳轉至定義 | `gd` | 游標跳轉至函式／變數的定義位置 |
| 檢視引用 | `gr` | 顯示目前符號的所有引用位置 |
| 即時診斷 | 開啟有問題的檔案 | 有錯誤的位置顯示紅色波浪線 |
| Tagbar | `,t` | 右側開啟程式碼符號清單（函式、變數、巨集） |
| Markdown 預覽 | `,mp` | 瀏覽器開啟 Markdown 即時預覽 |
| 終端機 Markdown | `,mv` | 終端機內使用 glow 渲染 Markdown |
| 多游標編輯 | `Ctrl+n` 選取 → `c` 修改 | 支援多游標同時編輯 |

如果所有功能都正常，開發環境就設定完成了。

---

## 八、擴充其他語言

如果想支援更多語言，安裝對應的 coc 擴充套件即可：

| 擴充套件名稱 | 語言 | 安裝指令 |
|---|---|---|
| coc-pyright | Python | `:CocInstall coc-pyright` |
| coc-json | JSON | `:CocInstall coc-json` |
| coc-html | HTML | `:CocInstall coc-html` |
| coc-css | CSS | `:CocInstall coc-css` |
| coc-sh | Bash | `:CocInstall coc-sh` |

---

## 九、備份與遷移

設定好之後，建議備份以下檔案，方便日後在新機器上快速還原：

```bash
# 打包 vimplus 主目录
tar czf vimplus-backup.tar.gz -C ~ .vimplus

# 备份自定义配置和 coc 配置
cp ~/.vimrc.custom.config ~/vimplus-custom-config.backup
cp ~/.vimrc.custom.plugins ~/vimplus-custom-plugins.backup
cp ~/.vim/coc-settings.json ~/coc-settings.backup
```

還原時解壓縮並恢復符號連結即可：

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

*最後更新：2026-11-30*
