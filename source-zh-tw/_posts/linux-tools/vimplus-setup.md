---
title: Ubuntu vimplus 安裝設定指南
date: 2026-04-01 15:30:00
updated: 2026-12-16 18:10:00
tags:
  - Linux 環境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 6
description: Ubuntu 零侵入改造 vimplus 建置現代 Vim 9 開發環境：以 coc.nvim + clangd 取代 YCM，配齊補全跳轉與 glow 雙模式 Markdown 預覽。
cover: /img/covers/linux-tools.webp
---

> hippo：想在 Ubuntu 終端機裡用 Vim 順手寫 C/C++ 和 Markdown，又不想從零造一套外掛輪子？我用 `vimplus` 打底，再把補全引擎換成免編譯、回應更快的 `coc.nvim + clangd`，把所有改動收斂在使用者自訂檔案裡，順手接好瀏覽器和終端機雙模式 Markdown 預覽。這篇記錄完整、可直接重現的建置流程。

---

## 一、方案定位與零侵入原則

[vimplus](https://github.com/chxuan/vimplus) 是一套經典的 Vim C/C++ 一鍵設定框架，開箱自帶 `NERDTree`（檔案樹）、`LeaderF`（模糊搜尋）、`Tagbar`（符號大綱）、`vim-airline`（狀態列）和一套順手的逗號（`,`）前導快捷鍵。

但直接按照原版文件跑在現代 Ubuntu（22.04 / 24.04）上，有兩個繞不開的痛點：
1. 原版預設補全引擎是 **YouCompleteMe（YCM）**，需要在本機拉取重型 C++ 相依套件並編譯，耗時久且極易撞上 Python / Clang 版本報錯；
2. 原版不帶 Markdown 即時預覽，也缺少現代 LSP（Language Server Protocol，語言伺服器協定）的懸停文件、符號重新命名和一鍵 Quickfix 體驗。

因此本文採用**「框架打底 + 零侵入使用者層覆寫」**的工程做法：
- 保留 `~/.vimplus/.vimrc` 作為基礎骨架，**不直接改它**；
- 外掛增刪寫在 `~/.vimrc.custom.plugins`，按鍵配置與行為寫在 `~/.vimrc.custom.config`，LSP 選項寫在 `~/.vim/coc-settings.json`；
- 用 **`coc.nvim` + `clangd`** 取代 YCM，並整合 **`markdown-preview.nvim` + `glow`**，既避開編譯的坑，又方便後續繼續疊加視覺美化與效能最佳化。

<!-- more -->

---

## 二、安裝系統與執行期相依套件

先把編譯工具鏈、符號索引、Node.js（`coc.nvim` 執行期）、`clangd` 與終端機 Markdown 渲染器 `glow` 一次裝齊：

```bash
# 1. 基礎系統相依套件
sudo apt update
sudo apt install -y \
    build-essential cmake python3-dev \
    fontconfig universal-ctags ack-grep \
    git vim clangd terminator

# 2. Node.js 22 LTS（coc.nvim 與 markdown-preview.nvim 執行環境）
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# 3. yarn（建置 markdown-preview.nvim 所需）
sudo npm install -g yarn

# 4. glow v3.1.0（將官方靜態執行檔裝到 ~/.local/bin，避開 Snap 沙箱權限限制）
mkdir -p ~/.local/bin /tmp/glow-dl
curl -fsSL https://github.com/charmbracelet/glow/releases/download/v3.1.0/glow_3.1.0_Linux_x86_64.tar.gz \
  | tar -xz -C /tmp/glow-dl
install -m 755 "$(find /tmp/glow-dl -type f -name glow | head -n 1)" ~/.local/bin/glow
rm -rf /tmp/glow-dl
```

> **為什麼不用 `sudo snap install glow`？** Snap 版 `glow` 受沙箱限制，無法讀取點號開頭的隱藏目錄（如 `~/.config/`、`.agents/`）與 `/tmp` 下的暫存檔案，在無頭伺服器或容器中往往也無法安裝。將官方靜態執行檔放到 `~/.local/bin/glow`（確認 `~/.local/bin` 已位於 `PATH` 前方）最省心。

各核心相依套件用途速覽：

| 元件 | 作用 |
| :--- | :--- |
| `vim` | 推薦 Ubuntu 22.04/24.04 內建或升級後的 Vim 9.x（`vim --version \| head -n 1` 查看） |
| `universal-ctags` / `ack-grep` | 分別驅動 `Tagbar` 符號大綱與 `LeaderF` 全域搜尋 |
| `nodejs` + `yarn` | 驅動 `coc.nvim` 非同步 LSP 程序，以及建置 `markdown-preview.nvim` |
| `clangd` | C/C++ 語言伺服器，提供自動補全、跳轉定義、尋找引用與即時診斷 |
| `glow` | 輕量終端機 Markdown 渲染器（v3.1.0 靜態執行檔），支援獨立視窗或 Vim 內建終端機分割視窗閱讀 |

裝完順手核驗版本：

```bash
vim --version | head -n 1
node --version    # 預期 v22.x
yarn --version
clangd --version
glow --version
```

---

## 三、安裝 vimplus 與自訂外掛層

### 3.1 拉取並初始化 vimplus

```bash
git clone https://github.com/chxuan/vimplus.git ~/.vimplus
cd ~/.vimplus
./install.sh
```

腳本會自動建立 `~/.vimrc -> ~/.vimplus/.vimrc` 符號連結，並在家目錄產生兩個使用者自訂入口檔案：
- `~/.vimrc.custom.plugins`：專門管理額外安裝或停用的外掛；
- `~/.vimrc.custom.config`：專門覆寫基礎選項、按鍵對應與佈景主題設定。

### 3.2 在 `~/.vimrc.custom.plugins` 宣告 coc.nvim 與 Markdown 預覽

開啟 `~/.vimrc.custom.plugins`，停用原版 YCM 並接入 `coc.nvim` 與 `markdown-preview.nvim`：

```vim
" ~/.vimrc.custom.plugins
" 停用重型且難編譯的 YouCompleteMe，改由 coc.nvim + clangd 接管
UnPlug 'ycm-core/YouCompleteMe'

" 現代 LSP 用戶端、瀏覽器預覽與 Markdown 原地語法隱藏（依檔案類型延遲載入）
Plug 'neoclide/coc.nvim', {'branch': 'release'}
Plug 'iamcco/markdown-preview.nvim', { 'do': 'cd app && yarn install' }
Plug 'preservim/vim-markdown', { 'for': 'markdown' }
```

### 3.3 批次安裝外掛

```bash
vim -c "PlugInstall" -c "q" -c "q"
```

> **提示**：如果 `markdown-preview.nvim` 在 `:PlugInstall` 階段報 `yarn install` 錯誤，無需重裝整套外掛，手動進入目錄補跑一次即可：
> ```bash
> cd ~/.vim/plugged/markdown-preview.nvim && yarn install && cd app && yarn install
> ```

---

## 四、設定 coc.nvim 互動體驗與雙模式 Markdown 預覽

### 4.1 在 `~/.vimrc.custom.config` 配齊 LSP 與預覽快捷鍵

很多人裝完 `coc.nvim` 會覺得「補全按 `Enter` 不上屏」、「`gd` 跳轉偶發失效」，本質是缺少一組順手的互動對應，以及 `gd`/`gr` 被 `vimplus` 內建對應提前覆蓋。把下面這段寫入 `~/.vimrc.custom.config` 即可一步配齊：

```vim
" ~/.vimrc.custom.config

"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 1. coc.nvim 補全、跳轉與診斷體驗增強
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 始終保留左側標記欄，避免診斷紅/黃圖示出現時程式碼左右抖動
set signcolumn=yes
" 將 CursorHold 觸發時間從預設 4000ms 降到 300ms，診斷與突顯更順手
set updatetime=300

" Tab / Shift-Tab 切換補全候選項目，Enter 確認選中項目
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

" K 檢視游標下符號的懸浮文件（無 LSP 時自動退回 Vim 內建說明）
nnoremap <silent> K :call <SID>show_documentation()<CR>
function! s:show_documentation()
  if CocAction('hasProvider', 'hover')
    call CocActionAsync('doHover')
  else
    call feedkeys('K', 'in')
  endif
endfunction

" 符號重新命名（,rn）與一鍵修復建議（,qf）
nmap <leader>rn <Plug>(coc-rename)
nmap <leader>qf <Plug>(coc-fix-current)

" 在 VimEnter 階段再綁定 gd/gy/gi/gr，避免被 vimplus 預設鍵位搶佔
autocmd VimEnter * nmap <silent> gd <Plug>(coc-definition)
autocmd VimEnter * nmap <silent> gy <Plug>(coc-type-definition)
autocmd VimEnter * nmap <silent> gi <Plug>(coc-implementation)
autocmd VimEnter * nmap <silent> gr <Plug>(coc-references)

"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 2. Markdown 預覽（瀏覽器即時同步 + glow 分割視窗／獨立視窗 + 原地語法隱藏）
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" <F7> 啟動瀏覽器即時預覽，<F8> 停止
nmap <silent> <F7> <Plug>MarkdownPreview
nmap <silent> <F8> <Plug>MarkdownPreviewStop

" vim-markdown：關閉預設摺疊，預設隱藏語法符號，游標移到該行自動展開原始碼
let g:vim_markdown_folding_disabled = 1
let g:vim_markdown_conceal = 2
let g:vim_markdown_conceal_code_blocks = 1
let g:vim_markdown_math = 1
let g:vim_markdown_frontmatter = 1
let g:vim_markdown_strikethrough = 1

function! s:ResolveGlowBin() abort
  let l:local_glow = expand('~/.local/bin/glow')
  return executable(l:local_glow) ? l:local_glow : exepath('glow')
endfunction

function! s:ToggleGlowPreview() abort
  for l:w in range(1, winnr('$'))
    if getbufvar(winbufnr(l:w), 'is_glow_preview', 0)
      execute 'silent! bwipeout! ' . winbufnr(l:w)
      return
    endif
  endfor

  let l:glow = s:ResolveGlowBin()
  let l:file = expand('%:p')
  if empty(l:glow) || empty(l:file) || !filereadable(l:file)
    echohl WarningMsg | echom '[Markdown] 請先安裝 ~/.local/bin/glow 並儲存目前檔案' | echohl None
    return
  endif
  if &modified | silent! update | endif

  let l:buf = term_start([l:glow, '-s', 'dark', '-p', l:file], {
        \ 'term_finish': 'close',
        \ 'term_name': 'Glow: ' . expand('%:t'),
        \ 'vertical': (&columns >= 120 ? 1 : 0),
        \ 'env': {'PAGER': 'less -R', 'LESS': '-R'},
        \ })
  if l:buf > 0
    call setbufvar(l:buf, 'is_glow_preview', 1)
    execute 'tnoremap <buffer> <silent> ' . g:mapleader . 'mv <C-w>:bwipeout!<CR>'
  endif
endfunction

function! s:OpenGlowTerminator() abort
  let l:glow = s:ResolveGlowBin()
  let l:file = expand('%:p')
  if !executable('terminator') || empty($DISPLAY) || empty(l:glow) || !filereadable(l:file)
    echohl WarningMsg | echom '[Markdown] 無 Terminator 桌面環境或尚未儲存檔案，請改用 ,mv 分割視窗預覽' | echohl None
    return
  endif
  if &modified | silent! update | endif
  call job_start(['terminator', '-x', l:glow, '-s', 'dark', '-p', l:file], {
        \ 'env': {'PAGER': 'less -R', 'LESS': '-R'},
        \ })
endfunction

function! s:ToggleMarkdownConceal() abort
  if &l:conceallevel > 0
    setlocal conceallevel=0
    echo '[Markdown] 原始碼模式 (conceallevel=0)'
  else
    setlocal conceallevel=2 concealcursor=
    echo '[Markdown] 隱藏語法模式 (conceallevel=2，游標所在行自動展開)'
  endif
endfunction

augroup MarkdownPreview
  autocmd!
  autocmd FileType markdown setlocal conceallevel=2 concealcursor=
  autocmd FileType markdown nnoremap <buffer> <silent> <leader>mv :call <SID>ToggleGlowPreview()<CR>
  autocmd FileType markdown inoremap <buffer> <silent> <leader>mv <Esc>:call <SID>ToggleGlowPreview()<CR>
  autocmd FileType markdown nnoremap <buffer> <silent> <leader>mp :call <SID>OpenGlowTerminator()<CR>
  autocmd FileType markdown inoremap <buffer> <silent> <leader>mp <Esc>:call <SID>OpenGlowTerminator()<CR>
  autocmd FileType markdown nnoremap <buffer> <silent> <leader>mc :call <SID>ToggleMarkdownConceal()<CR>
  autocmd FileType markdown inoremap <buffer> <silent> <leader>mc <Esc>:call <SID>ToggleMarkdownConceal()<CR>
augroup END
```

上面兩段函式專門避開了直接寫單行對應最容易踩的兩個坑：
- **`,mv` 為什麼用 `term_start` 而不是 `:terminal glow %:p`**：不加 `-p` 與 `PAGER=less -R` 環境變數時，`glow` 輸出完會直接關閉分割視窗，或在唯讀緩衝區觸發 `E21`；封裝成 `ToggleGlowPreview()` 後，寬螢幕自動垂直分割、窄螢幕水平分割，再按一次 `,mv` 即可原地關閉。
- **`,mp` 為什麼用參數陣列呼叫 `terminator -x`**：直接寫 `terminator -x 'cd %:h && glow %:t'` 會被 `terminator` 當成單一執行檔名稱而報錯；改為 `job_start(['terminator', '-x', l:glow, '-s', 'dark', '-p', l:file], ...)` 才不會解析失敗。

如果你經常在 Vim 裡撰寫附帶本機截圖的文件，還可以直接從 [hippo0913/dotfiles](https://github.com/hippo0913/dotfiles) 的 `.vimrc.custom.config` 取得現成的兩組擴充快捷鍵對應：`gx` / `,mo` 支援在游標行直接開啟行內圖片、本機 `file://` 或網頁連結；`,mb` 會自動改寫相對圖片路徑，並優先喚起 Typora 進行圖文全覽（無桌面環境自動回退至 `,mv`）。

### 4.2 初始化 `~/.vim/coc-settings.json` 與 `coc-clangd`

寫入基礎 `coc.nvim` 設定（不自動搶選第一條補全、不強制存檔時格式化，避免更動團隊既有程式碼的無關格式）：

```bash
mkdir -p ~/.vim
cat > ~/.vim/coc-settings.json << 'EOF'
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false
}
EOF
```

隨後同步安裝 C/C++ 語言伺服器擴充套件 `coc-clangd`：

```bash
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

> **C/C++ 專案補全精準度關鍵技巧**：`clangd` 需要專案根目錄有 `compile_commands.json` 才能準確解析標頭檔目錄與巨集定義。
> - **CMake 專案**：建置時加上 `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON`，再把 `build/compile_commands.json` 建立符號連結到專案根目錄；
> - **Makefile 專案**：用 `sudo apt install bear`，然後跑一次 `bear -- make` 即可自動產生。

---

## 五、設定 Nerd Font 字型

`NERDTree` 和 `vim-airline` 依賴 Nerd Font 的圖示字形。

- **推薦（與本專欄桌面字型統一）**：直接使用第 3 篇設定好的 **`Sarasa Term SC Nerd`**（更紗黑體等寬 Nerd 版），中英文嚴格 2:1 等寬對齊，同時原生覆蓋所有 Powerline、膠囊與檔案類型圖示；
- **僅寫英文程式碼的輕量備選**：若暫未安裝更紗黑體，也可先用 `vimplus` 自帶字型兜底：

```bash
mkdir -p ~/.local/share/fonts
cp ~/.vimplus/fonts/"Droid Sans Mono Nerd Font Complete.otf" ~/.local/share/fonts/
fc-cache -vf ~/.local/share/fonts
```

在 Terminator / GNOME Terminal 偏好設定中選中對應 Nerd Font，**完全關閉並重新開啟終端機**，圖示就會正常渲染（終端機只在啟動時載入字型，中途修改不會立即重新整理既有視窗）。

---

## 六、功能驗收清單與多語言擴充

開啟一個帶 `compile_commands.json` 的 C/C++ 檔案和一篇 `.md` 文件，逐項核對：

| 功能 | 快捷鍵／指令 | 預期效果 |
| :--- | :--- | :--- |
| 檔案樹 | `,n` | 左側開關 `NERDTree` 檔案瀏覽器，圖示無方塊亂碼 |
| 模糊找檔案 | `,f` | 彈出 `LeaderF` 模糊搜尋浮窗 |
| 程式碼補全 | 輸入 `.` / `->` 或字元 | `coc.nvim` 彈出 `clangd` 候選清單，`Tab` 切換、`Enter` 確認 |
| 懸浮文件 | `K` | 彈出游標下函式／型別的簽名與註解說明 |
| 定義與引用跳轉 | `gd` / `gr` | 精準跳轉至定義或列出所有引用位置 |
| 重新命名與修復 | `,rn` / `,qf` | 跨檔案安全重新命名符號／彈出診斷快速修復 |
| 符號大綱 | `,t` | 右側開關 `Tagbar` 函式／結構體大綱 |
| 瀏覽器 Markdown 預覽 | `<F7>` / `<F8>` | 瀏覽器即時同步預覽與停止 |
| 終端機 Markdown 預覽 | `,mv` / `,mp` | `,mv` 同鍵開關 Vim 內建 `glow -p` 分割視窗；`,mp` 彈出獨立 Terminator 視窗 |
| 原地語法隱藏切換 | `,mc` | 在 `conceallevel=2`（隱藏語法符號、游標行自動展開）與原始碼模式間切換 |
| 截圖直開與圖文全覽（選用擴充） | `gx` / `,mo` / `,mb` | 套用 dotfiles 擴充快捷鍵對應後，直開行內圖片／連結或喚起 Typora 圖文全覽 |
| LSP 健康檢查 | `:CocInfo` | 顯示 `clangd` 服務狀態為 `running` |

需要擴充 Python、JSON、Shell 或前端語言支援時，直接裝對應擴充套件即可：

| 擴充套件名稱 | 適用語言 | 安裝指令 |
| :--- | :--- | :--- |
| `coc-pyright` | Python | `:CocInstall coc-pyright` |
| `coc-json` | JSON / JSONC | `:CocInstall coc-json` |
| `coc-sh` | Bash / Zsh | `:CocInstall coc-sh` |
| `coc-html` / `coc-css` | HTML / CSS | `:CocInstall coc-html coc-css` |

---

## 七、備份與跨機遷移

所有自訂資產只涉及 3 個使用者檔案加 `~/.vimplus` 目錄，備份與還原都非常輕便：

```bash
# 備份
tar czf ~/vimplus-backup.tar.gz -C ~ .vimplus .vimrc.custom.plugins .vimrc.custom.config .vim/coc-settings.json

# 新機還原（先裝好系統相依套件、Node.js 與 clangd）
tar xzf ~/vimplus-backup.tar.gz -C ~
ln -sf ~/.vimplus/.vimrc ~/.vimrc
mkdir -p ~/.vim
ln -sf ~/.vimplus/colors ~/.vim/colors
ln -sf ~/.vimplus/ftplugin ~/.vim/ftplugin
ln -sf ~/.vimplus/autoload ~/.vim/autoload
vim -c "PlugInstall" -c "q" -c "q"
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

到這裡，一套免編譯、帶完整 LSP 與雙模式 Markdown 預覽的 Vim 9 終端機 IDE 就跑起來了。

> **下一步（現代顏值與效能調優）**：預設配完的 `vimplus` 雖然已經很好用，但在視覺和效能上還是「上代終端機風格」——實底配色和桌面暗色毛玻璃割裂、補全浮窗沒有圓角邊框、大檔案容易卡死。下一篇我們同樣堅持**零侵入三檔案原則**，把這套經典 Vim 9 + `vimplus` 升級成 **Catppuccin Mocha 暗色毛玻璃 + 膠囊狀態列 + Vim 9 原生縮排線 + 130ms 冷啟動 + >2MB Buffer 級大檔案防卡死** 的現代終端機編輯器 👉 [不遷 Neovim：零侵入將經典 Vim 9 + vimplus 改造成現代暗色毛玻璃編輯器](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)。

---

## 系列導覽

| 序號 | 文章標題 | 核心內容 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 開發工作站建置實戰 · 目錄](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 全鏈路架構藍圖、雙機基線與閱讀路線 |
| `#1` | [Ubuntu 22.04 GNOME 桌面環境設定指南](/zh-tw/2026/04/02/linux-tools/gnome-setup/) | 基礎起步：GNOME 擴充功能安裝、視窗習慣與 X11/Wayland 選型 |
| `#2` | [Ubuntu GNOME 暗色霧面玻璃桌面框架與雙檔案管理員透明度統一排錯（22.04 / 24.04）](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + 動態桌布、Blur my Shell 調校與 Nautilus/Nemo 排錯 |
| `#3` | [Ubuntu 字型渲染、fontconfig 強綁定、fcitx5 美化與快捷鍵排錯實錄](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa、強綁定與輸入法排錯 |
| `#4` | [告別跨框架割裂：終端機 CLI 套件、Qt5、VS Code/Cursor 與 Chrome 暗色一體化](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch、qt5ct 融合配色、編輯器與 Chrome 無損腳本 |
| `#5` | [從電源鍵到鎖定畫面全鏈路閉環：GRUB、Plymouth、GDM 無損美化與一鍵還原](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | GRUB baseline JPEG、Plymouth bgrt、無損 GDM 與全域還原矩陣 |
| **`#6`** | **[Ubuntu vimplus 安裝設定指南](/zh-tw/2026/04/01/linux-tools/vimplus-setup/)**（目前篇） | **零侵入改造 vimplus：coc.nvim + clangd、完整 LSP 按鍵配置與雙模式 Markdown 預覽** |
| `#7` | [不遷 Neovim：零侵入將經典 Vim 9 + vimplus 改造成現代暗色毛玻璃編輯器](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透底、實底圓角浮窗、膠囊狀態列、Vim 9 原生縮排線與 Buffer 級大檔案最佳化 |
| `#8` | [Ubuntu 常用開發軟體全鏈路美化與效率對齊：VS Code / Cursor / tmux / Git Delta / fzf / Typora 一站式實戰](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 精修、零外掛 tmux 膠囊狀態列、delta/fzf/fd/zoxide 效率鏈與 Typora/Guake/gedit 收尾 |
