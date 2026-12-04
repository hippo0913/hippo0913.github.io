---
title: Ubuntu vimplus 安装配置指南
date: 2026-04-01 15:30:00
updated: 2026-12-04 10:20:00
tags:
  - Linux 环境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 6
description: 在 Ubuntu 上零侵入改造 vimplus 搭建现代 Vim 9 终端开发环境：用 coc.nvim + clangd 替代 YCM，配齐补全/跳转/悬停/重命名与 glow + 浏览器双模式 Markdown 预览。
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

# 4. glow（终端内直接渲染 Markdown）
sudo snap install glow
```

各核心依赖用途速览：

| 组件 | 作用 |
| :--- | :--- |
| `vim` | 推荐 Ubuntu 22.04/24.04 自带或升级后的 Vim 9.x（`vim --version \| head -n 1` 查看） |
| `universal-ctags` / `ack-grep` | 分别驱动 `Tagbar` 符号大纲与 `LeaderF` 全局搜索 |
| `nodejs` + `yarn` | 驱动 `coc.nvim` 异步 LSP 进程，以及构建 `markdown-preview.nvim` |
| `clangd` | C/C++ 语言服务器，提供自动补全、跳转定义、查找引用与实时诊断 |
| `glow` | 轻量终端 Markdown 渲染器，支持在独立窗口或 Vim 内置终端分屏阅读文档 |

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

" 现代 LSP 客户端与浏览器 Markdown 实时预览
Plug 'neoclide/coc.nvim', {'branch': 'release'}
Plug 'iamcco/markdown-preview.nvim', { 'do': 'cd app && yarn install' }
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
" 2. Markdown 双模式预览（浏览器实时同步 + glow 终端渲染）
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" <F7> 启动浏览器实时预览，<F8> 停止
nmap <silent> <F7> <Plug>MarkdownPreview
nmap <silent> <F8> <Plug>MarkdownPreviewStop

" 仅在 Markdown 文件中生效的 glow 终端预览（默认 leader 为逗号 ,）
" ,mp：弹出独立 Terminator 窗口阅读；,mv：在 Vim 9 内置 :terminal 分屏预览
autocmd FileType markdown nnoremap <buffer> <leader>mp :silent !terminator -x 'cd %:h && glow %:t'<CR>
autocmd FileType markdown nnoremap <buffer> <leader>mv :terminal glow %:p<CR>A
```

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

- **推荐（与本专栏桌面字体统一）**：直接使用第 3 篇配置好的 **`Sarasa Term SC Nerd`**（更纱黑体等宽 Nerd 版），中英文严格 2:1 等宽对齐，同时原生覆盖所有 Powerline、胶囊与文件类型图标；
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
| 终端 Markdown 预览 | `,mp` / `,mv` | 独立终端窗口或 Vim 9 `:terminal` 分屏用 `glow` 渲染 |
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
