---
title: 不迁 Neovim：零侵入把经典 Vim 9 + vimplus 改造成现代暗色毛玻璃编辑器
date: 2026-12-04 10:25:00
updated: 2026-12-04 11:05:00
tags:
  - Linux 环境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 7
description: 不迁 Neovim、不改 ~/.vimplus/.vimrc，仅通过 3 个用户自定义文件将经典 Vim 9 + vimplus 升级为 Catppuccin Mocha 暗色毛玻璃、圆角实底浮窗、胶囊状态栏、130ms 冷启动与 Buffer 级大文件防卡死方案。
cover: /img/ubuntu-gnome/05-vim9-cover.webp
---

提到“把 Vim 改造成现代编辑器”，社区里十篇教程有九篇第一句话就是“先迁 Neovim + LazyVim”。但如果你已经在 Ubuntu 上用顺手了 **经典 Vim 9 + `vimplus` + `coc.nvim`**，肌肉记忆全在逗号（`,`）键位上，其实完全没必要推倒重来换 Lua 生态。

只需要改动 **3 个用户自定义文件**（绝不碰 `~/.vimplus/.vimrc`），就能把经典 Vim 9 打磨成一套视觉和性能双在线的现代暗色毛玻璃终端编辑器——并且与前面几篇打造的 Ubuntu 暗色磨砂桌面、VS Code / Cursor 配色彻底融为一体：

- **统一暗色毛玻璃视觉**：`Catppuccin Mocha` 真彩色透出终端磨砂背景，同时让 `Pmenu` 补全菜单与 `coc.nvim` 悬浮文档保持**深色实底 + 天蓝圆角边框**，兼顾通透感与文字可读性；
- **现代交互细节**：圆角胶囊风 `vim-airline` 状态栏/标签栏、极简分屏线、去除空行 `~` 波浪号、按模式自动切换终端光标形态，以及用 **Vim 9 原生 `leadmultispace`** 替代传统 `indentLine` 插件；
- **克制且扎实的性能优化**：整套配置冷启动实测约 **130ms**，限制超长行语法高亮与同步扫描深度，并实现**真正 Buffer 级的 >2MB 大文件自动降级**，切回正常代码文件零残留。

先看本机实测成品效果（Ubuntu 22.04 LTS + Terminator 暗色毛玻璃 + Vim 9.2 + `Sarasa Term SC Nerd`）：

![Vim 9 + vimplus 暗色毛玻璃实机效果：Catppuccin Mocha 透底、NERDTree 图标、Vim 9 原生细竖线缩进提示与圆角胶囊状态栏](/img/ubuntu-gnome/05-vim9-overview.webp)

<!-- more -->

---

## 一、实测基线与零侵入三文件边界

整套方案既可以**独立复现**，也可以作为本专栏 [Ubuntu vimplus 安装配置指南](/2026/04/01/linux-tools/vimplus-setup/) 的进阶视觉与性能收口篇。

| 维度 | 本机实测基线 |
| :--- | :--- |
| 系统与编辑器 | Ubuntu 22.04 LTS + Vim 9.2 + `vimplus` + `coc.nvim`（`clangd`） |
| 终端与字体 | Terminator（毛玻璃透底）+ `Sarasa Term SC Nerd` |
| 配色体系 | `Catppuccin Mocha`（与 VS Code / Cursor 保持同一色板） |
| 启动速度 | 冷启动实测约 **131.8ms**（含 `NERDTree` / `Airline` / `LeaderF` / `Tagbar` / `coc.nvim`） |

为了保证后续升级或回滚零心智负担，所有改动严格限定在以下 **3 个用户层文件**，绝不修改 `~/.vimplus/.vimrc` 本体：

1. `~/.vimrc.custom.plugins`：仅追加 1 行 `catppuccin/vim` 主题插件；
2. `~/.vimrc.custom.config`：承载真彩色、分层透底、胶囊状态栏、Vim 9 原生缩进线与性能/大文件钩子；
3. `~/.vim/coc-settings.json`：为 `coc.nvim` 的补全、悬停文档与诊断浮窗启用圆角边框。

---

## 二、第一步：安装 `catppuccin/vim` 主题插件

在 `~/.vimrc.custom.plugins` 中追加一行官方 Vim 主题插件（附带 `catppuccin_mocha` 配色及对应的 `vim-airline` 主题）：

```vim
" ~/.vimrc.custom.plugins
Plug 'catppuccin/vim', { 'as': 'catppuccin' }
```

在 Vim 中按 `,s` 重载配置后执行 `,,i`（或直接运行 `:PlugInstall`）安装。如果终端直连 GitHub 偶发超时，也可以用单条浅克隆命令一步落盘到 `vim-plug` 目录：

```bash
git clone --depth=1 https://github.com/catppuccin/vim.git ~/.vim/plugged/catppuccin
```

---

## 三、第二步：核心美化与性能优化配置（`~/.vimrc.custom.config`）

先给出可直接整段追加到 `~/.vimrc.custom.config` 末尾的完整配置（每个关键取舍都顺手写明了原因，避开常见配置坑）：

```vim
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 现代终端美化与性能优化（Catppuccin Mocha + 毛玻璃透底 + Buffer 级大文件保护）
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""

" 1. 24-bit 真彩色（兼容 tmux / screen 嵌套终端，避免色彩退化为 256 色）
if has('termguicolors')
    if !empty($TMUX) || &term =~# '^screen\|^tmux'
        let &t_8f = "\<Esc>[38;2;%lu;%lu;%lum"
        let &t_8b = "\<Esc>[48;2;%lu;%lu;%lum"
    endif
    set termguicolors
endif

" 2. 分层透明策略：主编辑区透出终端毛玻璃，补全菜单与 coc 浮窗坚持深色实底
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
    " 补全与 LSP 浮窗保留 Catppuccin Base 实底 + 天蓝边框，避免背景文字透出导致难读
    highlight Pmenu guibg=#1e1e2e guifg=#cdd6f4
    highlight PmenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight PmenuSbar guibg=#313244
    highlight PmenuThumb guibg=#585b70
    highlight CocFloating guibg=#1e1e2e guifg=#cdd6f4
    highlight CocMenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight FloatBorder guibg=#1e1e2e guifg=#89b4fa
endfunction

" 必须在执行 colorscheme 之前注册 ColorScheme 自动命令，才能在首次加载主题时立刻触发透底
augroup ModernVimBeautify
    autocmd!
    autocmd ColorScheme * call s:ApplyTransparentCatppuccin()
augroup END

" 安全切换 Catppuccin Mocha：新机尚未装完插件时优雅回退到 onedark，避免启动报错中断
try
    colorscheme catppuccin_mocha
    let g:airline_theme = 'catppuccin_mocha'
catch /^Vim\%((\a\+)\)\=:E185/
    colorscheme onedark
    let g:airline_theme = 'onedark'
endtry

" 3. 极简分屏竖线 & 去除文件末尾空行 ~ 波浪号
set fillchars+=eob:\ ,vert:│

" 4. 圆角胶囊风 Airline 状态栏（需 Sarasa Term SC Nerd 等 Nerd Font）
"    采用纯 ASCII Unicode 转义写法，网页复制零乱码，在 Vim 9 中与原字面量字节级等价
let g:airline_left_sep = "\ue0b4"
let g:airline_left_alt_sep = "\ue0b5"
let g:airline_right_sep = "\ue0b6"
let g:airline_right_alt_sep = "\ue0b7"
let g:airline#extensions#tabline#left_sep = "\ue0b4"
let g:airline#extensions#tabline#left_alt_sep = "\ue0b5"

" 不同模式自动切换终端光标形状（Normal 块状 / Insert 细竖线 / Replace 下划线）
let &t_SI = "\e[6 q"
let &t_SR = "\e[4 q"
let &t_EI = "\e[2 q"

" 5. 交互手感与 Vim 9 原生细竖线缩进提示（零插件替代 indentLine）
set ttimeoutlen=10
set scrolloff=5
set sidescrolloff=5
set mouse=a
set number
set norelativenumber
set list
set listchars=tab:▸\ ,trail:·,leadmultispace:│\ \ \ 

" 如日后习惯相对行号跳转（如 6j / 8k），取消下方注释即可
" set relativenumber

" 6. 渲染性能与 >2MB 大文件 Buffer 级防卡死保护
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
        " 仅在读入大文件瞬间屏蔽 FileType/Syntax，读完立刻恢复，绝不污染其他 Buffer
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

这段配置里藏着 **5 处从源头防踩坑的设计细节**，值得顺手点透：

1. **为什么 `autocmd ColorScheme *` 要写在 `colorscheme` 前面？**
   很多人在配置末尾先写 `colorscheme xxx` 再裸写一堆 `highlight Normal guibg=NONE`，一旦中途切换主题或重载脚本，透明高亮立刻失效。提前注册 `ColorScheme` 钩子再执行 `try/catch` 切换主题，既能首次即生效，又能在新机没装 `catppuccin` 时安全兜底到 `onedark`。
2. **为什么必须“主背景透明 + 浮窗实底”分层设计？**
   如果把 `Pmenu` 和 `CocFloating` 也做成透明，补全菜单和悬浮文档盖在代码上方时，底下透出来的彩色字符会和前景文字糊成一团。给浮窗单独锁死 Catppuccin Base 深色实底（`#1e1e2e`）、天蓝边框（`#89b4fa`）和高对比选中条（`#3584e4`），既有通透桌面氛围，又保留 IDE 级的清晰可读性。
3. **为什么 Airline 胶囊分隔符用 `"\ue0b4"`–`"\ue0b7"` 而不是直接贴字符？**
   Powerline 扩展圆角字符属于 Private Use Area（私有区），在网页博客里直接贴字面量经常渲染成方块 `□`，读者复制后还会混入异常字符。在 Vim 9 里双引号转义 `"\ue0b4"` 与字面量字符**字节级完全等价**，复制零翻车。
4. **为什么用 Vim 9 原生 `leadmultispace` 替代 `indentLine`，且 `ttimeoutlen=10`？**
   - `indentLine` 基于 `conceal` 机制重写缓冲区渲染，既容易干扰 JSON/Markdown 引号显示，在大文件滚动时也会拖慢重绘；Vim 9 原生 `listchars=...,leadmultispace:│\ \ \ ` 由 C 内核直接绘制，零插件、零卡顿、不破坏文本；
   - `vimplus` 默认可能使用默认键码超时或 `0`，设成 `ttimeoutlen=10` 既能消除按 `Esc` 退出插入模式的肉眼延迟，又比 `0` 更稳妥（避免在 SSH / tmux 高抖动链路下误拆方向键转义序列）。
5. **为什么大文件钩子不能简单写 `syntax off`，也不能只在 `BufReadPre` 设 `filetype=largefile`？**
   - 网上传得最广的大文件一行流常写 `autocmd BufReadPre * ... | setlocal eventignore+=FileType foldmethod=manual noswapfile | syntax off`——这里其实有两个全局暗坑：`eventignore` 是纯全局选项，`setlocal eventignore+=FileType` 实际会永久修改全局 `&eventignore`，导致同实例后续打开的小文件不再触发 `FileType`；而 `syntax off` 会直接关掉整个 Vim 实例的语法高亮。
   - 此外，如果仅仅去掉 `eventignore` 和 `syntax off`、只在 `BufReadPre` 里写 `setlocal filetype=largefile`，在 Vim 内核 `readfile()` 中 `did_filetype` 会在进入 `BufRead` 时被重置，`filetypedetect` 依然会触发 `*.cpp -> setf cpp`，进而让 `tagbar` 对几 MB 的 `.cpp` 同步调用 `ctags` 导致卡死。
   - 上面的三段式钩子注册在 `~/.vimrc.custom.config` 中，执行顺序恰好位于 **`filetypedetect` 之后、`coc_nvim` 与 `TagbarAutoCmds` 之前**：`BufReadPre` 仅在读入瞬间屏蔽 `FileType,Syntax`；`BufReadPost / BufWinEnter`（加 `BufEnter` 兜底）第一时间恢复全局 `&eventignore`，同时对大文件落地 `noautocmd setlocal filetype=largefile` + `syntax=OFF` 让 `coc.nvim` 与 `tagbar` `0ms` 跳过，并用窗口脏标记 `w:large_file_win_dirty = 1` 在切回普通小文件时自动执行 `setlocal foldmethod< wrap< list< cursorline<` 完整还原窗口局部选项——真正做到**大文件秒开、小文件零副作用**。

---

## 四、第三步：为 `coc.nvim` 启用圆角实底浮窗（`~/.vim/coc-settings.json`）

搭配上面配好的 `CocFloating` 与 `FloatBorder` 高亮组，在 `~/.vim/coc-settings.json` 中为悬停文档、补全弹窗与诊断浮窗统一开启圆角边框：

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

保存后重新打开一个带 `compile_commands.json` 的 C++ 文件实测两种高频浮窗场景：

1. **按 `K` 查看符号悬浮文档**：深色实底 `#1e1e2e` 浮窗配 `#89b4fa` 细圆角边框浮在毛玻璃代码之上，函数签名、参数类型与文档注释层次分明、绝不透底串行：

![coc.nvim 悬浮文档圆角深色实底浮窗实机效果（#1e1e2e 实底 + #89b4fa 边框）](/img/ubuntu-gnome/05-vim9-coc-hover.webp)

2. **进入 Insert 模式输入 `cache_.` 触发 `clangd` 补全**：左下角状态栏无缝切为薄荷绿 `INSERT` 胶囊、光标自动变为细竖线（`\e[6 q`），同时弹出清晰的圆角深色实底补全候选框：

![coc.nvim Insert 模式圆角补全弹窗与细竖线光标实机效果](/img/ubuntu-gnome/05-vim9-coc-completion.webp)

---

## 五、第四步：启动耗时、配置状态与大文件隔离验收

改完别靠感觉，用三条实测命令把速度、配置生效状态和大文件隔离全部跑一遍验收：

### 1. 冷启动耗时压测

```bash
vim --startuptime /tmp/vim-startup.log +q && tail -n 15 /tmp/vim-startup.log
```

本机实测最后几行如下（总计 **131.8ms**，日常敲 `vim` 几乎无感秒开）：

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

### 2. 主题与核心选项核对

在 Vim 命令行执行：

```vim
:echo g:colors_name &termguicolors &number &relativenumber
```

预期输出如下（依次对应主题名、24-bit 真彩色开启、绝对行号开启、相对行号关闭）：

```text
catppuccin_mocha 1 1 0
```

### 3. >2MB 大文件 Buffer 级隔离双机实测

在 **Ubuntu 22.04** 与 **Ubuntu 24.04** 两台实机上，分别构造 3MB+ 超大 `.cpp` 与普通小 `.cpp`，覆盖 `:edit large.cpp -> :edit small.cpp` 以及命令行直开 `vim large.cpp -> :edit small.cpp` 两种路径，实测结果完全一致：

| 实测环境 | 测试样本 | 大文件加载状态 | 同窗口切回小 `.cpp` 状态 |
| :--- | :--- | :--- | :--- |
| **Ubuntu 22.04** + Vim 9.2 + `coc.nvim` + `tagbar` | `3.2MB`（38,000 行）`.cpp` → `88B` `.cpp` | **`0.0337s`（33.7ms 秒开）**<br>`b:large_file=1`、`b:coc_enabled=0`、`ft=largefile`、`syn=OFF`、`synID=`（空）、`ul=-1`、`foldmethod=manual`、`list=0`、`cursorline=0` | `b:large_file=0`、`ft=cpp`、`syn=cpp`；语法高亮组完整生效（`#include → cInclude`、`int → cType`、字符串 `→ cppString`）；`list=1`、`cursorline=1` 自动还原；`&g:eventignore` 为空且 `g:syntax_on=1` |
| **Ubuntu 24.04** + Vim 9.1 + `YouCompleteMe` | `3.3MB`（100,000 行）`.cpp` → 小 `.cpp` | `ft=largefile`、`syn=OFF`、跳过重型解析秒开 | `ft=cpp`、`syn=cpp`、`cInclude`/`cType` 高亮与 `list=1` 完整还原，零全局残留 |

---

## 六、按需微调与一键备份回滚

### 1. 三个高频按需开关

| 需求场景 | 修改位置（`~/.vimrc.custom.config`） |
| :--- | :--- |
| **想要纯深色实底，不要毛玻璃透底** | 注释掉 `augroup ModernVimBeautify` 整块（约 4 行），直接保留 `catppuccin_mocha` 原生 `#1e1e2e` 深色实底 |
| **习惯 `6j` / `8k` 相对行号跳转** | 取消注释 `" set relativenumber` 即可与 `set number` 组合成混合行号（当前行显示绝对行号、上下显示相对距离） |
| **不想看到行尾多余空格的小圆点** | 将 `listchars` 里的 `trail:·,` 删掉，改为 `set listchars=tab:▸\ ,leadmultispace:│\ \ \ ` |

### 2. 一键备份与无损回滚

动手前养成备份习惯，一行命令把涉及的 3 个用户层文件完整打个快照；随时想退回原样，一条命令无痕还原：

```bash
# 一键备份
mkdir -p ~/.local/share/vim-beautify-backup && \
cp -a ~/.vimrc.custom.plugins ~/.vimrc.custom.config ~/.vim/coc-settings.json ~/.local/share/vim-beautify-backup/

# 一键回滚（如需连插件目录一并清理，追加 rm -rf ~/.vim/plugged/catppuccin）
cp -a ~/.local/share/vim-beautify-backup/.vimrc.custom.plugins ~/.vimrc.custom.plugins && \
cp -a ~/.local/share/vim-beautify-backup/.vimrc.custom.config ~/.vimrc.custom.config && \
cp -a ~/.local/share/vim-beautify-backup/coc-settings.json ~/.vim/coc-settings.json
```

到这里，经典 Vim 9 + `vimplus` 在视觉和性能上都彻底对齐了桌面暗色毛玻璃体系。如果你还希望把日常离不开的 **VS Code / Cursor 细节精修、零插件 `tmux` 胶囊状态栏（含 Vim 真彩色与 LSP 波浪线透传）、`git-delta` / `fzf` / `fd` / `zoxide` 终端效率链，以及 Typora / Guake / gedit** 一并拉齐到同一套 `Catppuccin Mocha` 语言，可以继续看下一篇收官实战 👉 [Ubuntu 常用开发软件全链路美化与效率对齐：VS Code / Cursor / tmux / Git Delta / fzf / Typora 一站式实战](/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/)。

---

## 系列导航

| 序号 | 文章标题 | 核心内容 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 开发工作站搭建实战 · 目录](/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 全链路架构蓝图、双机基线与阅读路线 |
| `#1` | [Ubuntu 22.04 GNOME 桌面环境配置指南](/2026/04/02/linux-tools/gnome-setup/) | 基础起步：GNOME 扩展安装、窗口习惯与 X11/Wayland 选型 |
| `#2` | [Ubuntu GNOME 暗色磨砂玻璃桌面框架与双文件管理器透明度统一排坑（22.04 / 24.04）](/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + 动态壁纸、Blur my Shell 调校与 Nautilus/Nemo 排坑 |
| `#3` | [Ubuntu 字体渲染、fontconfig 强绑定、fcitx5 美化与快捷键排坑实录](/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa、强绑定与输入法排坑 |
| `#4` | [告别跨框架割裂：终端 CLI 套件、Qt5、VS Code/Cursor 与 Chrome 暗色一体化](/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch、qt5ct 融合配色、编辑器与 Chrome 无损脚本 |
| `#5` | [从电源键到锁屏全链路闭环：GRUB、Plymouth、GDM 无损美化与一键回滚](/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | GRUB baseline JPEG、Plymouth bgrt、无损 GDM 与全局回滚矩阵 |
| `#6` | [Ubuntu vimplus 安装配置指南](/2026/04/01/linux-tools/vimplus-setup/) | 零侵入改造 vimplus：coc.nvim + clangd、完整 LSP 键位与双模式 Markdown 预览 |
| **`#7`** | **[不迁 Neovim：零侵入把经典 Vim 9 + vimplus 改造成现代暗色毛玻璃编辑器](/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)**（当前篇） | **Catppuccin Mocha 透底、实底圆角浮窗、胶囊状态栏、Vim 9 原生缩进线与 Buffer 级大文件优化** |
| `#8` | [Ubuntu 常用开发软件全链路美化与效率对齐：VS Code / Cursor / tmux / Git Delta / fzf / Typora 一站式实战](/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 精修、零插件 tmux 胶囊状态栏、delta/fzf/fd/zoxide 效率链与 Typora/Guake/gedit 收口 |
