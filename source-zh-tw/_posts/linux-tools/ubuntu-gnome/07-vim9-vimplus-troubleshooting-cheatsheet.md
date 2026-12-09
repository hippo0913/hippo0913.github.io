---
title: Vim 9 + vimplus 排錯速查：真彩與毛玻璃
date: 2026-12-09 15:45:00
updated: 2026-12-09 15:45:00
tags:
  - Linux 環境
  - 工作流與入門
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 9
description: Ubuntu 22.04/24.04 實測整理的 Vim 9 + vimplus 排錯速查表：涵蓋 tmux 真彩失真、毛玻璃透明失效、coc.nvim 浮窗、大檔案汙染全域與冷啟動診斷。
cover: /img/ubuntu-gnome/07-vim9-troubleshooting-cover.webp
---

在 Ubuntu 上執行經典 **Vim 9 + `vimplus` + `coc.nvim`**，基礎組態本身相當穩定。但一旦疊加 `tmux` 巢狀工作階段、24-bit 真彩色、終端機毛玻璃透底與 `>2MB` 大檔案保護，最常冒出來的就是下面這七八個高頻故障。

這篇不講從零安裝步驟（安裝見 [Ubuntu vimplus 安裝設定指南](/zh-tw/2026/04/01/linux-tools/vimplus-setup/)，美化改造見 [Vim 9 暗色毛玻璃實戰](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)）。全文直接按**現象 → 根因 → 最小修復指令**整理成可檢索的排錯速查表。所有指令均在 **Ubuntu 22.04（Vim 9.2 Huge + `coc.nvim` + `tmux 3.2a`）** 與 **Ubuntu 24.04（Vim 9.1 + `tmux 3.4`）** 雙機實測驗證，配套模組化腳本已開源在 [`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)（`--only vim9-frosted`）。

| 高頻現象 | 常見根因 | 跳轉章節 |
| :--- | :--- | :-: |
| 進了 `tmux` 配色發灰或退回 256 色 | 缺 `t_8f`/`t_8b` 或 `tmux` 未開 `RGB` 透傳 | [二、真彩與 tmux](#二、真彩失真與-tmux-巢狀色彩-波浪線退化) |
| 設了 `guibg=NONE` 卻依然是實底，或重開就失效 | `highlight` 寫在 `:colorscheme` 之後，未掛 `ColorScheme` 鉤子 | [三、毛玻璃與浮窗](#三、暗色毛玻璃透明失效與浮窗透底糊字) |
| 新機啟動報 `E185: Cannot find color scheme` | 佈景主題外掛尚未 `:PlugInstall`，缺少 `try/catch` 備援 | [三、毛玻璃與浮窗](#三、暗色毛玻璃透明失效與浮窗透底糊字) |
| 狀態列膠囊變成 `□`、游標不切細直線、JSON 引號消失 | 字型缺 Nerd Font 字形、未設 `t_SI`/`t_EI`、`indentLine` 隱藏干擾 | [四、狀態列與縮排線](#四、Airline-亂碼、游標形態與縮排線卡頓) |
| `coc.nvim` 無補全、標頭檔標紅或浮窗沒有圓角 | 缺 `compile_commands.json`、Node 版本過舊或未開 `floatConfig` | [五、coc.nvim 排錯](#五、coc-nvim-clangd-高頻報錯與浮窗無圓角) |
| 啟動超過 500ms，或開完大檔案後小檔案沒語法高亮 | `NERDTree` 全名正規表示式拖慢；大檔案一行流洩漏全域 `eventignore`/`syntax off` | [六、啟動與大檔案暗坑](#六、冷啟動變慢與大檔案鉤子汙染全域) |

<!-- more -->

---

## 一、先排環境硬傷：檢查 Vim 9 編譯特性

動手改組態之前，先確認目前的 `vim` 執行檔不是 Ubuntu 精簡版（`vim-tiny`）或停留在 8.x，並且帶齊了現代美化與 LSP 必需的 5 組核心編譯特性：

```bash
vim --version | head -n 4
vim --version | grep -oE '[+-](termguicolors|popupwin|timers|clipboard|xterm_clipboard|python3/dyn|python3)' | sort -u
```

在本機 Ubuntu 22.04（Vim 9.2 Huge 版）上的正常基線輸出如下：

```text
VIM - Vi IMproved 9.2 (2026 Feb 14)
+clipboard
+popupwin
+python3/dyn
+termguicolors
+timers
+xterm_clipboard
```

逐項對照缺失特性會觸發的典型故障：

| 特性標誌 | 缺失時會出現什麼問題 | 解決方向 |
| :--- | :--- | :--- |
| `+termguicolors` | 24-bit 真彩色不可用，Catppuccin Mocha 嚴重偏色 | Ubuntu 24.04 直接 `apt install vim-gtk3` 即為 Vim 9.1；22.04 預設套件庫為 8.2，需原始碼編譯或使用 Vim 9 PPA |
| `+popupwin` | `coc.nvim` 懸浮文件與圓角補全框無法彈出 | 安裝 `vim-gtk3` 或原始碼編譯加 `--with-features=huge` |
| `+timers` | `coc.nvim` 非同步事件迴圈直接拒絕啟動 | 同上，需 Huge / Normal 及以上版本 |
| `+clipboard` / `+xterm_clipboard` | `"+y` / `"+p` 無法與系統剪貼簿或 X11 選取區互通 | 安裝 `vim-gtk3`（同時提供 X11 剪貼簿支援） |
| `+python3/dyn` 或 `+python3` | `LeaderF` 等相依 Python 3 的 `vimplus` 外掛報錯 | 編譯時加上 `--enable-python3interp=dynamic`（發行版套件常靜態編譯為 `+python3`） |

---

## 二、真彩失真與 `tmux` 巢狀色彩/波浪線退化

### 1. 現象：裸終端機配色正常，一進 `tmux` 就發灰或變糊

Vim 在偵測到 `$TMUX` 或 `&term` 以 `screen`/`tmux` 開頭時，預設不會主動送出 24-bit RGB 跳脫序列。即使你寫了 `set termguicolors`，顏色依然可能退回 256 色。

### 2. 最小修復（Vim + `tmux` 雙側對齊）

先在 `~/.vimrc.custom.config` 頂部補齊明確的 RGB 序列，再開啟 `termguicolors`：

```vim
if has('termguicolors')
    if !empty($TMUX) || &term =~# '^screen\|^tmux'
        let &t_8f = "\<Esc>[38;2;%lu;%lu;%lum"
        let &t_8b = "\<Esc>[48;2;%lu;%lu;%lum"
    endif
    set termguicolors
endif
```

再核對 `~/.tmux.conf`（相容 tmux 3.2a / 3.4），將真彩色和 LSP 診斷彎波浪線（Undercurl）一併透傳給宿主機終端機：

```tmux
set -g default-terminal "tmux-256color"
set -as terminal-features ",xterm-256color:RGB"
set -ga terminal-overrides ",*256col*:Tc"
set -as terminal-overrides ',*:Smulx=\E[4::%p1%dm'
set -as terminal-overrides ',*:Setulc=\E[58::2::%p1%{65536}%/%d::%p1%{256}%/%{255}%&%d::%p1%{255}%&%d%;m'
set -sg escape-time 10
```

> **注意**：`terminal-features` 與 `terminal-overrides` 屬於 tmux 用戶端能力協商選項，僅執行 `tmux source-file ~/.tmux.conf` 不會重新整理已附著用戶端與既有窗格。請先 detach 再重連（或重新啟動 tmux server）並新建窗格，再執行下方驗證指令。

### 3. 預期驗證輸出

```bash
# 確認 tmux 已載入 RGB/Tc/Smulx/Setulc 能力
tmux info | grep -E 'RGB|Tc|Smulx|Setulc'

# 驗證 24-bit 真彩與紅色彎波浪底線
printf '\x1b[4:3m\x1b[58:2::243:139:168mCurly Undercurl OK\x1b[59m\x1b[4:0m\n'
```

終端機裡應清晰顯示帶紅色波浪底線的 `Curly Undercurl OK`。隨後在 Vim 裡執行 `:echo &term &termguicolors`，tmux 內預期輸出 `tmux-256color 1`（裸終端機下為 `xterm-256color 1`）。

---

## 三、暗色毛玻璃透明失效與浮窗透底糊字

### 1. 現象 A：寫了 `highlight Normal guibg=NONE`，重載後又變回實底

這是 `vimplus` 使用者最高頻的踩坑點。任何時候執行 `:colorscheme` 都會清空並重設高亮群組；先在 Vim 中執行 `:verbose hi Normal` 與 `:verbose hi Pmenu`，就能一眼看出最後覆蓋背景色的腳本和行號。

正確做法是把**主編輯區透底**和**浮窗深色實底**統一寫進同一個函式，先註冊 `autocmd ColorScheme *`，再執行帶備援的 `colorscheme`（這樣新機還沒裝完 `catppuccin` 外掛時也不會報 `E185` 中斷啟動）：

```vim
function! s:ApplyTransparentCatppuccin() abort
    for l:grp in ['Normal', 'NonText', 'LineNr', 'SignColumn', 'EndOfBuffer']
        execute 'highlight ' . l:grp . ' ctermbg=NONE guibg=NONE'
    endfor
    " 補全與 LSP 浮窗堅持深色實底 + 天藍邊框，防止背景文字透出糊字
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

如果終端機本身仍是純色實底，需要回頭排查宿主機桌面層。Terminator 需開啟背景透明，GNOME 下則由 *Blur my Shell* 白名單接管霧面模糊（詳見 [Ubuntu GNOME 暗色霧面玻璃與雙檔案管理員排錯](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)）。注意 `guibg=NONE` 會直接繼承終端機背景——如果你在淺色終端機或無深色底的 SSH 用戶端裡使用，Catppuccin Mocha 淺色文字會發白難讀，此時註解掉 `augroup ModernVimBeautify` 即可回退原生 `#1e1e2e` 實底。

### 2. 現象 B：補全彈窗和懸浮文件透出底層程式碼，根本看不清字

如果有人把 `Pmenu` 和 `CocFloating` 也順手放進了 `guibg=NONE` 迴圈，補全框蓋在程式碼上時前景與底層字元會直接疊成一團。按上面的 `s:ApplyTransparentCatppuccin()` 寫法把浮窗鎖死在 `#1e1e2e` 實底即可，並用 `:verbose hi CocFloating` 複核生效來源。

---

## 四、Airline 亂碼、游標形態與縮排線卡頓

### 1. 狀態列膠囊顯示方塊 `□`

原因通常只有兩類：終端機沒選 Nerd Font v3 字型（或選完沒徹底關閉重新啟動終端機），或者從網頁直接複製了私用區字面值導致字元損壞。

兩步解決：
1. 在終端機偏好設定中將等寬字型設為 `Sarasa Term SC Nerd`（或任意 Nerd Font v3），**關閉所有終端機視窗後重開**；
2. 在 `~/.vimrc.custom.config` 中用純 ASCII 跳脫宣告膠囊分隔符，徹底杜絕編碼汙染：

```vim
let g:airline_left_sep = "\ue0b4"
let g:airline_left_alt_sep = "\ue0b5"
let g:airline_right_sep = "\ue0b6"
let g:airline_right_alt_sep = "\ue0b7"
```

### 2. 按 `Esc` 延遲明顯，或 Insert 模式游標一直是粗方塊

- **退出插入模式發黏**：在 `~/.vimrc.custom.config` 寫入 `set ttimeoutlen=10`（不要寫 `0`，否則在 SSH / tmux 高抖動鏈路下容易把方向鍵跳脫序列誤拆成 `Esc` 加字母）；
- **游標形態不隨模式切換**：補上 DECSCUSR 序列，讓 Normal 呈方塊、Insert 呈細直線、Replace 呈底線：

```vim
let &t_SI = "\e[6 q"
let &t_SR = "\e[4 q"
let &t_EI = "\e[2 q"
```

### 3. `indentLine` 隱藏了 JSON / Markdown 引號且捲動掉幀

傳統 `indentLine` 外掛相依 `conceal` 機制，編輯 JSON 或 Markdown 時經常吞掉雙引號和反引號，在大檔案裡還會拖慢重繪。如果你此前手動裝過 `Yggdroot/indentLine`，可以移除它並執行 `:PlugClean`，改用 Vim 9 核心原生的 `leadmultispace`（用 `let &listchars` 寫法避免行尾跳脫空白被編輯器自動裁掉而報 `E474`）：

```vim
set list
let &listchars = 'tab:▸ ,trail:·,leadmultispace:│   '
```

> **邊界提示**：上述 `│   `（直線加 3 個空白）預設匹配 4 空白縮排的 C/C++、Python 與 Go；如果是 2 空白縮排的 YAML/JSON/TypeScript，可按檔案類型加一條 `autocmd FileType yaml,json,typescript let &l:listchars = 'tab:▸ ,trail:·,leadmultispace:│ '`。

---

## 五、`coc.nvim` + `clangd` 高頻報錯與浮窗無圓角

遇到補全不彈出、跳轉失敗或診斷滿螢幕標紅，按**執行環境 → 編譯資料庫 → 外掛衝突 → 浮窗組態** 4 步逐層定位：

1. **先跑 `:CocInfo` 與 `:CocOpenLog` 看執行環境**：`coc.nvim` 需要 Node.js `>= 16.18`（推薦 Node.js 22 LTS），並核對 `clangd` 狀態是否為 `running`。若終端機裡 `node -v` 正常但 Vim 找不到 `node`（常見於 `nvm` 環境），在 `~/.vimrc.custom.config` 明確指定 `let g:coc_node_path = '/path/to/node'`；缺語言伺服器時先確認 `which clangd`，再執行 `:CocInstall -sync coc-clangd`。
2. **標準函式庫或專案標頭檔整片標紅**：幾乎都是專案根目錄缺少 `compile_commands.json`。CMake 專案加 `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON` 並將產生的檔案建立符號連結至專案根目錄；Makefile 專案安裝 `bear` 後執行一次 `bear -- make`。
3. **舊 `YouCompleteMe` 與 `coc.nvim` 衝突**：先執行 `grep -n YouCompleteMe ~/.vimplus/.vimrc`。**僅當舊版 `vimplus` 確實宣告了 YCM 時**，才在 `~/.vimrc.custom.plugins` 寫 `UnPlug 'ycm-core/YouCompleteMe'`；新版 `vimplus` 已預設切到 `coc.nvim`，盲目寫這行會觸發 `E716: Key not present in Dictionary: YouCompleteMe`。
4. **懸浮文件沒有圓角邊框**：檢查 `~/.vim/coc-settings.json` 是否為三類浮窗明確開啟了 `border` 與 `rounded`（前提是第一步確認過 Vim 具備 `+popupwin`）：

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

## 六、冷啟動變慢與大檔案鉤子汙染全域

### 1. 用 `--startuptime` 精準揪出拖慢啟動的外掛

不要靠猜刪外掛，先清掉舊日誌再寫入冷啟動耗時，按含子腳本耗時（`self+sourced`）遞增排序，末尾 15 行就是最慢項：

```bash
rm -f /tmp/vim-startup.log && vim --startuptime /tmp/vim-startup.log +q
sort -k2 -n /tmp/vim-startup.log | tail -n 15
```

在 `vimplus` 體系下，本機含 `NERDTree`、`Airline`、`LeaderF`、`Tagbar` 與 `coc.nvim` 的冷啟動基線為 **131.8ms**。如果你的結果超過 **350ms**，優先檢查兩處常見元凶：
- **NERDTree 全檔名正規表示式高亮**：關閉 `g:NERDTreeExactMatchHighlightFullName = 0` 與 `g:NERDTreePatternMatchHighlightFullName = 0`；
- **超長壓縮行語法高亮卡頓**：限制單行最大高亮欄數 `set synmaxcol=300` 與同步行數 `syntax sync maxlines=200`。

### 2. 經典大檔案一行流的致命暗坑

網路上最常見的大檔案保護寫法是：

```vim
" 反例：千萬不要照抄這種寫法！
autocmd BufReadPre * if getfsize(expand('<afile>')) > 2097152 | setlocal eventignore+=FileType | syntax off | endif
```

它藏著兩個破壞同實例後續體驗的暗坑：
- `eventignore` 是**純全域選項**，即使寫成 `setlocal eventignore+=FileType`，也會把整個 Vim 實例的 `FileType` 事件永久遮蔽；
- `syntax off` 同樣作用於全域。結果就是你看完一個 5MB 日誌檔後，在同一個 Vim 裡再 `:edit main.cpp`，小程式碼檔案徹底失去語法高亮和 LSP。

另外，如果只在 `BufReadPre` 裡設 `setlocal filetype=largefile`，Vim 核心讀完檔案進入 `BufRead` 時會重設 `did_filetype`，導致 `filetypedetect` 仍然把 `.cpp` 辨識為 C++，進而觸發 `Tagbar` 同步跑 `ctags` 卡死介面。

正確做法是採用**三段式 Buffer 級隔離**（完整原始碼已收錄在 [Vim 9 暗色毛玻璃實戰](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) 與開源儲存庫 [`ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit) 的 `modules/vim9-frosted/vimrc.custom.config`）：
- `BufReadPre`：僅在讀入 `>2MB` 檔案瞬間保存並追加 `eventignore+=FileType,Syntax`，同時設定 `b:large_file = 1` 與 `b:coc_enabled = 0`；
- `BufReadPost,BufWinEnter`（加 `BufEnter` 備援）：第一時間恢復原 `&eventignore`，僅對大檔案執行 `noautocmd setlocal filetype=largefile` 與 `syntax=OFF`，並打上視窗髒標記 `w:large_file_win_dirty = 1`；
- 切回普通小檔案時：偵測到 `w:large_file_win_dirty` 後用 `setlocal foldmethod< wrap< list< cursorline<` 還原視窗局部選項。

實測在 Ubuntu 22.04（Vim 9.2 + `coc.nvim`）開啟 `3.2MB`（38,000 行）`.cpp` 僅耗時 **33.7ms**，在 Ubuntu 24.04（Vim 9.1）開啟 `3.3MB`（100,000 行）`.cpp` 同樣秒開；切回普通 `.cpp` 後 `ft=cpp`、語法高亮與補全完整恢復，零全域殘留。需注意該模式會對大檔案開啟 `noswapfile` 與 `undolevels=-1`（停用復原歷史與當機恢復），僅適合查閱大日誌或大原始碼，不適合在大檔案上做長時段重度編輯。

---

## 七、一分鐘健檢清單與適用邊界

### 1. 改完後一次性自檢指令

```bash
# 1. 確認 Vim 版本與關鍵編譯特性
vim --version | head -n 2
vim --version | grep -oE '[+-](termguicolors|popupwin|timers|clipboard|xterm_clipboard|python3/dyn|python3)' | sort -u

# 2. 確認冷啟動耗時（預期 120ms~220ms）
rm -f /tmp/vim-startup.log && vim --startuptime /tmp/vim-startup.log +q && tail -n 5 /tmp/vim-startup.log

# 3. 無互動校驗目前佈景主題、真彩與逾時選項（預期輸出：catppuccin_mocha 1 10）
vim --not-a-term -Nu ~/.vimrc -es -X \
  -c 'call writefile([printf("%s %d %d", get(g:, "colors_name", "none"), &termguicolors, &ttimeoutlen)], "/dev/stdout")' \
  -c 'qa!'
```

如果你不想手動逐段修改 3 個檔案，可以直接使用配套開源儲存庫按模組安全套用（內建 `--dry-run` 預覽與 `--restore` 自動快照還原）：

```bash
git clone https://github.com/hippo0913/ubuntu-dev-workstation-kit.git
cd ubuntu-dev-workstation-kit
./apply.sh --dry-run --only vim9-frosted
./apply.sh --only vim9-frosted
```

### 2. 什麼情境不建議繼續折騰經典 Vim 9 + `vimplus`？

這套方案最適合已經適應 `vimplus` 逗號鍵位、主力寫 C/C++ / Go / Python / Shell 且希望零重構遷移的既有使用者。但如果你符合下面任一條，直接遷移到 Neovim（如 `lazy.nvim` + `nvim-lspconfig`）反而更省心：

- 高度相依 **Tree-sitter** 增量語法樹解析、語意級文字物件或精準多語言注入高亮；
- 伺服器環境不便安裝 Node.js 22 LTS（`coc.nvim` 高度相依 Node.js，而 Neovim 內建原生 Lua LSP 用戶端）；
- 計畫重度使用僅支援 Neovim 的生態外掛（如 `telescope.nvim`、`oil.nvim`、AI inline diff 外掛）。

---

## 系列導覽

| 序號 | 文章標題 | 核心內容 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 開發工作站建置實戰 · 目錄](/zh-tw/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 全鏈路架構藍圖、配套開源套件與閱讀路線 |
| `#6` | [Ubuntu vimplus 安裝設定指南](/zh-tw/2026/04/01/linux-tools/vimplus-setup/) | 零侵入改造 vimplus：coc.nvim + clangd、完整 LSP 鍵位與雙模式 Markdown 預覽 |
| `#7` | [不遷 Neovim：零侵入將經典 Vim 9 + vimplus 改造成現代暗色毛玻璃編輯器](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透底、實底圓角浮窗、膠囊狀態列、Vim 9 原生縮排線與 Buffer 級大檔案最佳化 |
| `#8` | [Ubuntu 開發軟體美化實戰：VS Code/Cursor/tmux/Delta/fzf/Typora](/zh-tw/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 精修、零外掛 tmux 膠囊狀態列與現代終端機效率鏈 |
| **`#9`** | **[Vim 9 + vimplus 排錯速查：真彩與毛玻璃](/zh-tw/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/)**（目前篇） | **環境特性健檢、tmux 真彩與波浪線透傳、透明失效、coc.nvim 報錯與大檔案全域汙染排錯** |
