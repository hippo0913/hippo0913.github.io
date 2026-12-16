---
title: Ubuntu vimplus 安装配置指南
date: 2026-04-01 15:30:00
updated: 2026-12-16 18:10:00
tags:
  - Linux 环境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 6
description: Ubuntu 零侵入改造 vimplus 搭建现代 Vim 9 开发环境：用 coc.nvim + clangd 替代 YCM，配齐补全跳转与 glow 双模式 Markdown 预览。
cover: /img/covers/linux-tools.webp
---

> hippo：想在 Ubuntu 终端里用 Vim 顺手写 C/C++ 和 Markdown，又不想从零造一套插件轮子？我用 `vimplus` 打底，再把补全引擎换成免编译、响应更快的 `coc.nvim + clangd`，把所有改动收口在用户自定义文件里，顺手接好浏览器和终端双模式 Markdown 预览。这篇记录完整、可直接复现的搭建流程。

---

## 一、方案定位与零侵入原则

[vimplus](https://github.com/chxuan/vimplus) 是一套经典的 Vim C/C++ 一键配置框架，开箱自带 `NERDTree`（文件树）、`LeaderF`（模糊搜索）、`Tagbar`（符号大纲）、`vim-airline`（状态栏）和一套顺手的逗号（`,`）前导快捷键。

但直接按原版文档跑在现代 Ubuntu（22.04 / 24.04）上，有两个绕不开的痛点：
1. 原版默认补全引擎是 **YouCompleteMe（YCM）**，需要本地拉取重型 C++ 依赖并编译，耗时久且极易撞上 Python / Clang 版本报错；
2. 原版不带 Markdown 实时预览，也缺少现代 LSP（Language Server Protocol，语言服务器协议）的悬停文档、符号重命名和一键 Quickfix 体验。

因此本文采用**“框架打底 + 零侵入用户层覆写”**的工程做法：
- 保留 `~/.vimplus/.vimrc` 作为基础骨架，**不直接改它**；
- 插件增删写在 `~/.vimrc.custom.plugins`，键位与行为写在 `~/.vimrc.custom.config`，LSP 选项写在 `~/.vim/coc-settings.json`；
- 用 **`coc.nvim` + `clangd`** 替代 YCM，并集成 **`markdown-preview.nvim` + `glow`**，既避开编译坑，又方便后续继续叠加视觉美化与性能优化。

<!-- more -->

---

## 二、安装系统与运行时依赖

先把编译工具链、符号索引、Node.js（`coc.nvim` 运行时）、`clangd` 与终端 Markdown 渲染器 `glow` 一次装齐：

```bash
# 1. 基础系统依赖
sudo apt update
sudo apt install -y \
    build-essential cmake python3-dev \
    fontconfig universal-ctags ack-grep \
    git vim clangd terminator

# 2. Node.js 22 LTS（coc.nvim 与 markdown-preview.nvim 运行时）
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# 3. yarn（构建 markdown-preview.nvim 所需）
sudo npm install -g yarn

# 4. glow v3.1.0（官方静态二进制装到 ~/.local/bin，避开 Snap 沙箱权限限制）
mkdir -p ~/.local/bin /tmp/glow-dl
curl -fsSL https://github.com/charmbracelet/glow/releases/download/v3.1.0/glow_3.1.0_Linux_x86_64.tar.gz \
  | tar -xz -C /tmp/glow-dl
install -m 755 "$(find /tmp/glow-dl -type f -name glow | head -n 1)" ~/.local/bin/glow
rm -rf /tmp/glow-dl
```

> **为什么不用 `sudo snap install glow`？** Snap 版 `glow` 受沙箱限制，无法读取点号开头的隐藏目录（如 `~/.config/`、`.agents/`）和 `/tmp` 下的临时文件，在无头服务器或容器里也往往装不了。用官方静态二进制放到 `~/.local/bin/glow`（确保 `~/.local/bin` 已在 `PATH` 前列）最省心。

各核心依赖用途速览：

| 组件 | 作用 |
| :--- | :--- |
| `vim` | 推荐 Ubuntu 22.04/24.04 自带或升级后的 Vim 9.x（`vim --version \| head -n 1` 查看） |
| `universal-ctags` / `ack-grep` | 分别驱动 `Tagbar` 符号大纲与 `LeaderF` 全局搜索 |
| `nodejs` + `yarn` | 驱动 `coc.nvim` 异步 LSP 进程，以及构建 `markdown-preview.nvim` |
| `clangd` | C/C++ 语言服务器，提供自动补全、跳转定义、查找引用与实时诊断 |
| `glow` | 轻量终端 Markdown 渲染器（v3.1.0 静态二进制），支持独立窗口或 Vim 内置终端分屏阅读 |

装完顺手核验版本：

```bash
vim --version | head -n 1
node --version    # 期望 v22.x
yarn --version
clangd --version
glow --version
```

---

## 三、安装 vimplus 与自定义插件层

### 3.1 拉取并初始化 vimplus

```bash
git clone https://github.com/chxuan/vimplus.git ~/.vimplus
cd ~/.vimplus
./install.sh
```

脚本会自动建立 `~/.vimrc -> ~/.vimplus/.vimrc` 软链，并在家目录生成两个用户自定义入口文件：
- `~/.vimrc.custom.plugins`：专门管理额外安装或禁用的插件；
- `~/.vimrc.custom.config`：专门覆盖基础选项、键位映射与主题配置。

### 3.2 在 `~/.vimrc.custom.plugins` 声明 coc.nvim 与 Markdown 预览

打开 `~/.vimrc.custom.plugins`，禁用原版 YCM 并接入 `coc.nvim` 与 `markdown-preview.nvim`：

```vim
" ~/.vimrc.custom.plugins
" 禁用重型且难编译的 YouCompleteMe，改由 coc.nvim + clangd 接管
UnPlug 'ycm-core/YouCompleteMe'

" 现代 LSP 客户端、浏览器预览与 Markdown 原地语法隐藏（按文件类型懒加载）
Plug 'neoclide/coc.nvim', {'branch': 'release'}
Plug 'iamcco/markdown-preview.nvim', { 'do': 'cd app && yarn install' }
Plug 'preservim/vim-markdown', { 'for': 'markdown' }
```

### 3.3 批量安装插件

```bash
vim -c "PlugInstall" -c "q" -c "q"
```

> **提示**：如果 `markdown-preview.nvim` 在 `:PlugInstall` 阶段报 `yarn install` 错误，无需重装整套插件，手动进入目录补跑一次即可：
> ```bash
> cd ~/.vim/plugged/markdown-preview.nvim && yarn install && cd app && yarn install
> ```

---

## 四、配置 coc.nvim 交互体验与双模式 Markdown 预览

### 4.1 在 `~/.vimrc.custom.config` 配齐 LSP 与预览快捷键

很多人装完 `coc.nvim` 会觉得“补全按 `Enter` 不上屏”、“`gd` 跳转偶发失效”，本质是缺少一组顺手的交互映射，以及 `gd`/`gr` 被 `vimplus` 自带映射提前覆盖。把下面这段写入 `~/.vimrc.custom.config` 即可一步配齐：

```vim
" ~/.vimrc.custom.config

"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 1. coc.nvim 补全、跳转与诊断体验增强
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 始终保留左侧标记列，避免诊断红/黄图标出现时代码左右抖动
set signcolumn=yes
" 将 CursorHold 触发时间从默认 4000ms 降到 300ms，诊断与高亮更跟手
set updatetime=300

" Tab / Shift-Tab 切换补全候选项，Enter 确认选中项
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

" K 查看光标下符号的悬浮文档（无 LSP 时自动退回 Vim 内置帮助）
nnoremap <silent> K :call <SID>show_documentation()<CR>
function! s:show_documentation()
  if CocAction('hasProvider', 'hover')
    call CocActionAsync('doHover')
  else
    call feedkeys('K', 'in')
  endif
endfunction

" 符号重命名（,rn）与一键修复建议（,qf）
nmap <leader>rn <Plug>(coc-rename)
nmap <leader>qf <Plug>(coc-fix-current)

" 在 VimEnter 阶段再绑定 gd/gy/gi/gr，避免被 vimplus 默认键位抢占
autocmd VimEnter * nmap <silent> gd <Plug>(coc-definition)
autocmd VimEnter * nmap <silent> gy <Plug>(coc-type-definition)
autocmd VimEnter * nmap <silent> gi <Plug>(coc-implementation)
autocmd VimEnter * nmap <silent> gr <Plug>(coc-references)

"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 2. Markdown 预览（浏览器实时同步 + glow 分屏/独立窗口 + 原地语法隐藏）
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" <F7> 启动浏览器实时预览，<F8> 停止
nmap <silent> <F7> <Plug>MarkdownPreview
nmap <silent> <F8> <Plug>MarkdownPreviewStop

" vim-markdown：关闭默认折叠，默认隐藏语法符，光标移到该行自动展开源码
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
    echohl WarningMsg | echom '[Markdown] 请先安装 ~/.local/bin/glow 并保存当前文件' | echohl None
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
    echohl WarningMsg | echom '[Markdown] 无 Terminator 桌面或未保存文件，请改用 ,mv 分屏预览' | echohl None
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
    echo '[Markdown] 源码模式 (conceallevel=0)'
  else
    setlocal conceallevel=2 concealcursor=
    echo '[Markdown] 隐藏语法模式 (conceallevel=2，光标所在行自动展开)'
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

上面两段函数专门避开了直接写一行映射最容易踩的两个坑：
- **`,mv` 为什么用 `term_start` 而不是 `:terminal glow %:p`**：不加 `-p` 和 `PAGER=less -R` 时，`glow` 输出完直接退出分屏，或在只读缓冲区触发 `E21`；封装成 `ToggleGlowPreview()` 后，宽屏自动纵分屏、窄屏横分屏，再按一次 `,mv` 即可原地关闭。
- **`,mp` 为什么用参数数组调 `terminator -x`**：直接写 `terminator -x 'cd %:h && glow %:t'` 会被 `terminator` 当成单个可执行文件名而报错；改成 `job_start(['terminator', '-x', l:glow, '-s', 'dark', '-p', l:file], ...)` 才不会解析失败。

如果你经常在 Vim 里写带本地截图的文档，还可以在 [hippo0913/dotfiles](https://github.com/hippo0913/dotfiles) 的 `.vimrc.custom.config` 里直接拿现成的两套扩展映射：`gx` / `,mo` 支持在光标行直开行内图片、本地 `file://` 或网页链接；`,mb` 会自动改写相对图片路径并优先唤起 Typora 做图文全览（无桌面环境自动回退 `,mv`）。

### 4.2 初始化 `~/.vim/coc-settings.json` 与 `coc-clangd`

写入基础 `coc.nvim` 配置（不自动抢选第一条补全、不强制保存时格式化，避免改动团队存量代码的无关格式）：

```bash
mkdir -p ~/.vim
cat > ~/.vim/coc-settings.json << 'EOF'
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false
}
EOF
```

随后同步安装 C/C++ 语言服务器扩展 `coc-clangd`：

```bash
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

> **C/C++ 项目补全精准度关键技巧**：`clangd` 需要项目根目录有 `compile_commands.json` 才能准确解析头文件目录与宏定义。
> - **CMake 项目**：构建时加上 `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON`，再把 `build/compile_commands.json` 软链到项目根目录；
> - **Makefile 项目**：用 `sudo apt install bear`，然后跑一次 `bear -- make` 即可自动生成。

---

## 五、配置 Nerd Font 字体

`NERDTree` 和 `vim-airline` 依赖 Nerd Font 的图标字形。

- **推荐（与本专栏桌面字体统一）**：直接使用第 3 篇配置好的 **`Sarasa Term SC Nerd`**（更纱黑体等宽 Nerd 版）。中英文严格 2:1 等宽对齐，同时原生覆盖所有 Powerline、胶囊与文件类型图标；
- **仅写英文代码的轻量备选**：若暂未安装更纱黑体，也可先用 `vimplus` 自带字体兜底：

```bash
mkdir -p ~/.local/share/fonts
cp ~/.vimplus/fonts/"Droid Sans Mono Nerd Font Complete.otf" ~/.local/share/fonts/
fc-cache -vf ~/.local/share/fonts
```

在 Terminator / GNOME Terminal 偏好设置中选中对应 Nerd Font，**完全关闭并重新打开终端**，图标就会正常渲染（终端只在启动时加载字体，中途修改不会立即刷新已有窗口）。

---

## 六、功能验收清单与多语言扩展

打开一个带 `compile_commands.json` 的 C/C++ 文件和一篇 `.md` 文档，逐项核对：

| 功能 | 快捷键 / 命令 | 预期效果 |
| :--- | :--- | :--- |
| 文件树 | `,n` | 左侧开关 `NERDTree` 文件浏览器，图标无方块乱码 |
| 模糊找文件 | `,f` | 弹出 `LeaderF` 模糊搜索浮窗 |
| 代码补全 | 输入 `.` / `->` 或字符 | `coc.nvim` 弹出 `clangd` 候选列表，`Tab` 切换、`Enter` 确认 |
| 悬浮文档 | `K` | 弹出光标下函数/类型的签名与注释说明 |
| 定义与引用跳转 | `gd` / `gr` | 精准跳转到定义或列出所有引用位置 |
| 重命名与修复 | `,rn` / `,qf` | 跨文件安全重命名符号 / 弹出诊断快速修复 |
| 符号大纲 | `,t` | 右侧开关 `Tagbar` 函数/结构体大纲 |
| 浏览器 Markdown 预览 | `<F7>` / `<F8>` | 浏览器实时同步预览与停止 |
| 终端 Markdown 预览 | `,mv` / `,mp` | `,mv` 同键开合 Vim 内置 `glow -p` 分屏；`,mp` 弹出独立 Terminator 窗口 |
| 原地语法隐藏切换 | `,mc` | 在 `conceallevel=2`（隐藏语法符、光标行自动展开）与源码模式间切换 |
| 截图直开与图文全览（可选扩展） | `gx` / `,mo` / `,mb` | 复用 dotfiles 扩展映射后，直开行内图片/链接或唤起 Typora 图文全览 |
| LSP 健康检查 | `:CocInfo` | 显示 `clangd` 服务状态为 `running` |

需要扩展 Python、JSON、Shell 或前端语言支持时，直接装对应扩展即可：

| 扩展名 | 适用语言 | 安装命令 |
| :--- | :--- | :--- |
| `coc-pyright` | Python | `:CocInstall coc-pyright` |
| `coc-json` | JSON / JSONC | `:CocInstall coc-json` |
| `coc-sh` | Bash / Zsh | `:CocInstall coc-sh` |
| `coc-html` / `coc-css` | HTML / CSS | `:CocInstall coc-html coc-css` |

---

## 七、备份与跨机迁移

所有自定义资产只涉及 3 个用户文件加 `~/.vimplus` 目录，备份与还原都非常轻便：

```bash
# 备份
tar czf ~/vimplus-backup.tar.gz -C ~ .vimplus .vimrc.custom.plugins .vimrc.custom.config .vim/coc-settings.json

# 新机还原（先装好系统依赖、Node.js 与 clangd）
tar xzf ~/vimplus-backup.tar.gz -C ~
ln -sf ~/.vimplus/.vimrc ~/.vimrc
mkdir -p ~/.vim
ln -sf ~/.vimplus/colors ~/.vim/colors
ln -sf ~/.vimplus/ftplugin ~/.vim/ftplugin
ln -sf ~/.vimplus/autoload ~/.vim/autoload
vim -c "PlugInstall" -c "q" -c "q"
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

到这里，一套免编译、带完整 LSP 与双模式 Markdown 预览的 Vim 9 终端 IDE 就跑起来了。

> **下一步（现代颜值与性能调优）**：默认配完的 `vimplus` 虽然已经很好用，但在视觉和性能上还是“上代终端风格”——实底配色和桌面暗色毛玻璃割裂、补全浮窗没有圆角边框、大文件容易卡死。下一篇我们同样坚持**零侵入三文件原则**，把这套经典 Vim 9 + `vimplus` 升级成 **Catppuccin Mocha 暗色毛玻璃 + 胶囊状态栏 + Vim 9 原生缩进线 + 130ms 冷启动 + >2MB Buffer 级大文件防卡死** 的现代终端编辑器 👉 [不迁 Neovim：零侵入把经典 Vim 9 + vimplus 改造成现代暗色毛玻璃编辑器](/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)。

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
| **`#6`** | **[Ubuntu vimplus 安装配置指南](/2026/04/01/linux-tools/vimplus-setup/)**（当前篇） | **零侵入改造 vimplus：coc.nvim + clangd、完整 LSP 键位与双模式 Markdown 预览** |
| `#7` | [不迁 Neovim：零侵入把经典 Vim 9 + vimplus 改造成现代暗色毛玻璃编辑器](/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透底、实底圆角浮窗、胶囊状态栏、Vim 9 原生缩进线与 Buffer 级大文件优化 |
| `#8` | [Ubuntu 常用开发软件全链路美化与效率对齐：VS Code / Cursor / tmux / Git Delta / fzf / Typora 一站式实战](/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 精修、零插件 tmux 胶囊状态栏、delta/fzf/fd/zoxide 效率链与 Typora/Guake/gedit 收口 |
