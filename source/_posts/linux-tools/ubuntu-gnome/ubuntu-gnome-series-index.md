---
title: Ubuntu 开发工作站搭建实战 · 目录
date: 2026-12-03 18:00:00
updated: 2026-12-04 14:15:00
tags:
  - Linux 环境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 0
sticky: 5
description: Ubuntu 22.04 / 24.04 主力开发工作站从零搭建连载目录：覆盖 GNOME 基础配置、暗色磨砂玻璃全链路美化、字体/输入法/终端/Qt5/编辑器/Chrome 工程统一、GRUB 到锁屏闭环，以及 Vim 9、VS Code/Cursor、tmux、delta/fzf/zoxide 与 Typora 效率美化全链路。
cover: /img/ubuntu-gnome/series-cover.webp
---

之前写过一篇偏入门的 [Ubuntu 22.04 GNOME 桌面环境配置指南](/2026/04/02/linux-tools/gnome-setup/)，解决了装完系统后装扩展、换主题、配基本工作环境的起步问题。但真把 Ubuntu 当日常主力开发机用久了，很快就会撞上另一类更折磨人的体验割裂：

- 桌面套了暗色毛玻璃，切到 Nautilus 却发白过透，和旁边的 Nemo 透明度完全对不上；
- 配了中英混排字体，`fontconfig` 却死活被系统默认配置抢优先级，调好字体后在 Chrome 地址栏按 `Ctrl+C` 突然失灵；
- GTK 应用好不容易统一了，打开 Qt5 程序、终端工具和浏览器又各唱各的调；
- 桌面再精致，重启那一刻先弹出刺眼的默认 GRUB、紫色 GDM 登录页和割裂的锁屏背景，整体感瞬间破功。

这套 **Ubuntu 开发工作站搭建实战**（共 8 篇正文）就是一次围绕**“从零搭好一台主力 Linux 开发机：基础基建 + 全链路视觉统一 + 底层工程排坑 + 终端与高频开发工具套件 + 可复现可回滚”**的完整复盘：基于 **Ubuntu 22.04 LTS** 与 **Ubuntu 24.04 LTS** 双机实测，既覆盖新装桌面后的 GNOME 扩展与窗口习惯初始化、**深色磨砂玻璃（Dark Frosted Glass）+ 日落海岛冷暖昼夜视觉**全链路闭环，也覆盖经典 Vim 9 + `vimplus` 以及 VS Code / Cursor / `tmux` / `git-delta` / `fzf` / `zoxide` / Typora / Guake / gedit 的全栈美化与效率对齐，所有关键改动都留有备份与一键回滚方案。

<!-- more -->

---

## 10 秒看懂：最终美化配方总览表

先看整套方案的最终落盘清单，方便你在动手前对全链路依赖有一个全局视图：

| 层级 | 组件 / 维度 | 最终实测配方与核心参数 | 对应篇目 |
| :--- | :--- | :--- | :-: |
| **双机环境** | 操作系统与桌面栈 | 主力机：Ubuntu 22.04.5 LTS + GNOME 42.9 (X11) + Blur my Shell v47<br>辅助开发机：Ubuntu 24.04.5 LTS + GNOME 46.0 (X11) + Blur my Shell v78 | 全系列 |
| **GNOME 基础与扩展** | 动画、扩展与窗口习惯 | `GNOME_SHELL_SLOWDOWN_FACTOR=0.75`、`Extension Manager`、14 个常用功能扩展、`edge-tiling` / `center-new-windows` / `list-view` 与 X11/Wayland 选型 | [#1](/2026/04/02/linux-tools/gnome-setup/) |
| **GTK / Shell 主题** | 桌面全局外观 | `Fluent-round-Dark`（配合 Nautilus 不透明实底 CSS 覆写，修复双层半透） | [#2](/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **图标主题** | 文件夹与系统图标 | `Colloid-Dark`（默认经典天蓝文件夹，`./install.sh -t default`） | [#2](/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **光标主题** | 指针样式与尺寸 | `Bibata-Modern-Ice`（`cursor-size=32`，桌面与 GDM 全局对齐） | [#2](/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) / [#5](/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **动态壁纸** | 昼夜自动过渡 | GNOME 原生 XML `sunset-dynamic.xml`（零后台进程）：白天暖色海面 `sunset-calm-sea.jpg` ↔ 夜晚蓝紫海岛 `twilight-island-sea.jpg` | [#2](/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Blur my Shell** | 跨版本毛玻璃调校 | 白名单模式 `enable-all=false`（排除浏览器）；<br>22.04 (v47)：`opacity=190` / `brightness=1.0` / `sigma=30` / `hacks-level=3` + `blur-actor` 命名修复；<br>24.04 (v78)：`opacity=205` / `brightness=0.6` / `sigma=30` / 关 `dynamic-opacity` | [#2](/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Dash to Dock** | 底部悬浮 Dock | `dock-position='BOTTOM'`、`extend-height=false`、`dash-max-icon-size=36`、`transparency-mode='FIXED'`、`background-opacity=0.25`、`background-color='#141720'`、`running-indicator-style='DOTS'` | [#2](/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **字体体系与字号** | 混排与渲染参数 | 英文 `Inter`（可变字体）+ 中文 `HarmonyOS Sans SC`（4 字重）+ 等宽 `Sarasa Term SC Nerd`；`fontconfig` 强绑定 `binding="strong"`；字号：UI `Inter 11` / 文档 `Inter 12` / 标题栏 `Inter Semi-Bold 11` / 等宽 `13` / Terminator 正文 `14` | [#3](/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **输入法** | 中文输入与主题 | `fcitx5` + `fcitx5-rime`（`keyboard-us` + `rime`），`Theme=macOS-dark`、`Font="Inter 11"`、`TriggerKeys=Control+space`、`PreeditEnabledByDefault=False`（修复 Chrome `Ctrl+C`） | [#3](/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **终端 CLI 套件** | 日常 Shell 生态 | `Zsh + Powerlevel10k + Terminator`，免 `sudo` 部署至 `~/.local/bin`：`eza`、`bat`（`OneHalfDark` + `catp`）、`btop`（`adwaita-dark` 透明底）、`fastfetch`（天蓝配色验收面板） | [#4](/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Qt5 应用** | 跨工具包去割裂 | `QT_QPA_PLATFORMTHEME=qt5ct` + `Fusion` + `Colloid-Dark` + `standard_dialogs=gtk3` + 21 色槽 `fluent-round-dark.conf` + 圆角 QSS | [#4](/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **VS Code / Cursor** | 编辑器字体与配色 | `Catppuccin Mocha` + `Material Icon Theme` + `Sarasa Term SC Nerd`（开启连字、`fontWeight=400`），保留原 JSONC 注释无损修改 | [#4](/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Chrome** | 浏览器暗色一体化 | 离线安全脚本 `apply-chrome-theme.sh`：校验进程全退 → 备份 `Preferences` → 写入 `system_theme=0`（Classic 避开半透明 GTK3 标签栏灰底暗字）、`color_scheme2=2`（暗色）与三族字体，支持 `--restore` | [#4](/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **GRUB** | 开机引导菜单 | `vinceliuice/grub2-themes`（`Tela` 1080p，`/boot/grub/themes/tela-sunset/`）+ Pillow 压暗转 `1920x1080` baseline JPEG（`~246 KB`，`progressive=False`） | [#5](/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Plymouth** | 开机过渡动画 | 极简暗黑原生 `bgrt`（主板 Logo + 暗色加载圈）+ `update-initramfs -u`，脚本支持 `--keep-plymouth` 与 `--restore` | [#5](/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **GDM** | 系统登录界面 | 解包 Yaru 重编独立 `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`，经 `update-alternatives`（优先级 `50`）无损挂载 + `/etc/dconf/db/gdm.d/01-custom-theme` | [#5](/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **锁屏** | 会话锁屏回环 | `unlockDialogBackground`（指向 `twilight-island-sea.jpg`）+ `Blur my Shell` 锁屏模糊（`blur=true`） | [#5](/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **终端 Vim IDE** | C/C++ 与 Markdown 基座 | `vimplus` 框架打底 + `coc.nvim` + `clangd` 替代 YCM + `<F7>/<F8>` 浏览器与 `glow` 终端双模式预览 | [#6](/2026/04/01/linux-tools/vimplus-setup/) |
| **Vim 9 美化与性能** | 暗色毛玻璃与大文件防卡死 | 零侵入三文件方案：`Catppuccin Mocha` 透底 + `#1e1e2e` 圆角实底浮窗 + 胶囊 Airline + Vim 9 原生缩进线 + ~130ms 冷启动 + >2MB Buffer 级降级（33.7ms 秒开） | [#7](/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) |
| **开发软件效率对齐** | IDE / tmux / Git / 轻量工具 | VS Code & Cursor 精修与双端 `clangd` 对齐、零插件原生 `tmux` 胶囊状态栏（含真彩色/波浪线/双通道剪贴板）、`delta` / `fzf` / `fd` / `zoxide` / `bat` 效率链与 Typora / Guake / gedit 收口 | [#8](/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) |

---

## 全链路视觉分层架构图

整套美化不是零散地堆插件，而是按启动与交互生命周期分层解耦——每一层有明确的边界、独立的配置文件和对应的回滚入口：

{% mermaid %}
flowchart TD
    PWR["按下电源键"] --> GRUB["GRUB 启动菜单：Tela 1080p 与压暗 baseline JPEG"]
    GRUB --> PLY["Plymouth 开机动画：原生极简暗黑 bgrt"]
    PLY --> GDM["GDM 登录界面：update-alternatives 挂载独立 gresource"]

    subgraph DESKTOP["第一层 · 桌面视觉骨架（#1）"]
        SHELL["GNOME Shell 42 / 46（X11）+ Fluent-round-Dark"]
        DOCK["Colloid-Dark 图标 + Bibata-Modern-Ice 光标 + Dash to Dock"]
        WALL["原生 XML 昼夜动态壁纸（零后台进程）"]
        BLUR["Blur my Shell 白名单毛玻璃 + Nautilus 实底修复"]
        SHELL --- DOCK
        WALL --> BLUR
        SHELL --- BLUR
    end

    GDM --> SHELL

    subgraph TEXT["第二层 · 文字渲染与输入交互（#2）"]
        FONT["fontconfig 强绑定：Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd"]
        IME["fcitx5 + Rime（macOS-dark / 关闭 Preedit 防抢 Ctrl+C）"]
        FONT --> IME
    end

    SHELL --> FONT

    subgraph ECO["第三层 · 全栈应用生态对齐（#3）"]
        CLI["终端套件：Zsh + P10k + Terminator + eza / bat / btop / fastfetch"]
        QT5["Qt5 去割裂：qt5ct + Fusion + 21 色槽 + 圆角 QSS"]
        EDITOR["编辑器联动：VS Code / Cursor（Catppuccin Mocha + 连字）"]
        CHROME["Chrome 暗色一体化：离线脚本写入 Classic 深色与字体"]
    end

    IME --> CLI
    IME --> QT5
    IME --> EDITOR
    IME --> CHROME

    LOCK["第四层 · 锁屏回环（#4）：unlockDialogBackground + Blur my Shell 锁屏模糊"]
    BLUR --> LOCK
    LOCK -.->|"唤醒解锁返回桌面"| SHELL
{% endmermaid %}

---

## 实机成品总览

![Ubuntu GNOME 暗色毛玻璃全链路美化成品桌面实拍（日落海岛壁纸 + Terminator fastfetch/eza + Nautilus 磨砂实底）](/img/ubuntu-gnome/00-desktop-hero.webp)

---

## 双机对齐基线与三条工程铁律

### 1. 双机实测基线对照

这套方案同时在一台 **Ubuntu 22.04 LTS** 主力机和一台 **Ubuntu 24.04 LTS** 辅助开发机上落地验证。两个 LTS 版本跨越了 GTK3 到 GTK4 / libadwaita、GNOME Shell 42 到 46 以及 `Blur my Shell` 的大版本重构，因此后续每篇遇到版本差异都会明确拆开写：

| 对照维度 | 主力机（环境 A） | 辅助开发机（环境 B） | 关键差异与处理要点 |
| :--- | :--- | :--- | :--- |
| **系统版本** | Ubuntu 22.04.5 LTS (Jammy Jellyfish) | Ubuntu 24.04.5 LTS | 均基于 **X11** 会话实测 |
| **GNOME Shell** | `42.9` (Mutter) | `46.0` | 部分扩展 API 与 dconf 键路径不同 |
| **Blur my Shell** | `v47` | `v78` | v47 需补齐 `blur-actor` 命名；v78 改走 `pipeline_default` 参数 |
| **文件管理器** | Nautilus 42 (GTK3) + Nemo | Nautilus 46 (GTK4 / libadwaita) + Nemo | 22.04 窗口类名为 `Org.gnome.Nautilus`（大写 `O`），24.04 为 `org.gnome.Nautilus`；CSS 覆写分别落 `gtk-3.0` 与 `gtk-4.0` |
| **终端工具** | Terminator `2.1.1` | Terminator `2.1.3` | 字体、配色与 `Zsh + P10k` 配置通过 `rsync` 跨机对齐 |

### 2. 三条工程铁律（保证折腾不翻车）

美化 Linux 桌面最怕“改的时候很爽，系统升级或改坏一步直接进不去桌面”。本系列从第一条命令开始就定死三条工程底线：

1. **改前统一备份，自动生成 `restore.sh`**
   所有桌面、GTK、终端与 `dconf` 改动前，先统一快照到 `~/.local/share/desktop-theme-backup-<timestamp>/`，并同时生成可执行的 `restore.sh`（一键 `dconf load` 并还原 `gtk-3.0` / `gtk-4.0` / `terminator/config`），绝不裸改。
2. **绝不暴力覆写系统包文件，走官方扩展点与用户态隔离**
   - GDM 登录主题不直接覆盖 `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource`，而是编译独立资源包放到 `/usr/local/share/gnome-shell/`，通过 Ubuntu 原生 `update-alternatives` 以优先级 `50` 接管；
   - 24.04 的 `~/.config/gtk-4.0/gtk.css` 不破坏原主题文件，而是保留软链备份并用 `@import` 包装原 CSS 再追加局部覆写；
   - 终端 CLI 工具与 Qt5 配色全部免 `sudo` 落在用户目录（`~/.local/bin`、`~/.config/qt5ct`），系统升级不会冲毁定制。
3. **关键改造全部封装 `--restore` 一键回滚**
   涉及 Chrome `Preferences`、GRUB/Plymouth 引导配置和 GDM 登录界面的脚本，均内置完整备份与 `--restore` 参数。哪怕升级内核或换回默认桌面，一条命令即可无痕退回原状态。

---

## 8 篇正文连载目录

本专栏共 8 篇正文，分为**「桌面基础与全链路视觉」**和**「终端与开发工具效率套件」**两大模块，按从零装机到日常主力开发的动线递进展开：

### 第一部分 · 桌面基础与全链路视觉（#1～#5）

| # | 文章 | 解决的层级与核心硬核排坑点 | 状态 |
| :-: | :--- | :--- | :-: |
| 01 | [Ubuntu 22.04 GNOME 桌面环境配置指南](/2026/04/02/linux-tools/gnome-setup/) | **基础基建层**：新装桌面起步配置——`GNOME_SHELL_SLOWDOWN_FACTOR` 动画加速、`Extension Manager` 三种装扩展方式、14 个常用功能扩展清单、窗口习惯 `gsettings`、X11 vs Wayland 选型与内存排查 | ✅ 已发布 |
| 02 | [桌面视觉基座、毛玻璃与双文件管理器排坑](/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | **桌面骨架层**：`Fluent-round-Dark` + `Colloid-Dark` + `Bibata-Modern-Ice` + `Dash to Dock` + 原生 XML 昼夜壁纸；`Blur my Shell` v47/v78 跨版本调校（含 `hacks-level=3`）；硬核拆解 **Nautilus vs Nemo 毛玻璃透明度不一致**（`WM_CLASS` 大小写敏感 + X11 `Depth 24` vs `Depth 32` 双重半透，`XGetImage` RGB 定量验收） | ✅ 已发布 |
| 03 | [字体体系、`fontconfig` 强绑定、`fcitx5` 与快捷键排坑](/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | **文字与交互层**：`Inter` + `HarmonyOS Sans SC` + `Sarasa Term SC Nerd` 混排选型与舒适字号调优；破解 **Ubuntu `64-language-selector-prefer.conf` 导致 `<alias>` 失效**（改用 `binding="strong"` + 彩色 Emoji 分治保留）；`fcitx5-rime` `macOS-dark` 适配；彻底修复 **Chrome 地址栏 `Ctrl+C` 失效**（关 Preedit）与 **`Win+D` 显示桌面失效**；`rsync` 双机同步 | ✅ 已发布 |
| 04 | [终端 CLI、Qt5 去割裂、VS Code/Cursor 与 Chrome 一体化](/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | **应用生态层**：免 `sudo` 部署 `eza` / `bat` / `btop` / `fastfetch` 现代终端套件；`qt5ct` + `Fusion` + 21 色槽 + 圆角 QSS 抹平 Qt5 割裂（`fastfetch` 对齐验收）；VS Code & Cursor 保留注释无损同步 `Catppuccin Mocha` 与编程连字；**防 Chrome 内存覆写**的离线安全脚本 `apply-chrome-theme.sh`（带 `--restore`） | ✅ 已发布 |
| 05 | [GRUB、Plymouth、GDM 到锁屏的全链路闭环](/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | **开机与锁屏层**：GRUB `Tela` 主题替换（避开 **11MB progressive JPEG 渲染失败**，Pillow 压暗转 `246 KB` baseline JPEG）；Plymouth `bgrt` 极简暗黑过渡；**无损 GDM 定制**（重编 `.gresource` + `update-alternatives` + `gdm` 权限隔离）；剖析 Bash `set -euo pipefail` 下 `trap RETURN` 局部变量报错坑；锁屏无缝闭环 + **全局回滚速查矩阵与双机复刻总检表** | ✅ 已发布 |

### 第二部分 · 终端与开发工具效率套件（#6～#8）

| # | 文章 | 解决的层级与核心工程要点 | 状态 |
| :-: | :--- | :--- | :-: |
| 06 | [Ubuntu vimplus 安装配置指南](/2026/04/01/linux-tools/vimplus-setup/) | **终端 C/C++ IDE 层**：零侵入改造 `vimplus`，用 `coc.nvim` + `clangd` 替代老旧 YCM，配齐补全/跳转/悬停/重命名，并集成 `<F7>/<F8>` 浏览器与 `glow` 终端双模式 Markdown 预览 | ✅ 已发布 |
| 07 | [不迁 Neovim：零侵入把经典 Vim 9 + vimplus 改造成现代暗色毛玻璃编辑器](/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | **终端编辑器视觉与性能层**：仅改 3 个用户自定义文件，落地 `Catppuccin Mocha` 分层透底、圆角深色实底 `coc.nvim` 浮窗、圆角胶囊 Airline、Vim 9 原生 `leadmultispace` 缩进线、~130ms 冷启动与双机实测 >2MB Buffer 级大文件 33.7ms 秒开保护 | ✅ 已发布 |
| 08 | [Ubuntu 常用开发软件全链路美化与效率对齐：VS Code / Cursor / tmux / Git Delta / fzf / Typora 一站式实战](/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | **全栈开发工具效率收口层**：VS Code & Cursor 细节精修与双端 `clangd` 对齐、零插件原生 `tmux` 胶囊状态栏与真彩色/波浪线/双通道剪贴板、`delta`/`fzf`/`fd`/`zoxide`/`bat` 终端效率链，以及 Typora / Guake / gedit 视觉收口 | ✅ 已发布 |

---

## 阅读与复刻建议

- **刚装完 Ubuntu，想从零配齐整套主力开发工作站**：按 `#1 → #2 → #3 → #4 → #5` 顺序推进，先搭好 GNOME 扩展与窗口习惯，再打通桌面视觉、字体输入法、应用生态和开关机闭环，最后用 `#5` 末尾的双机总检表逐项验收；接着继续补齐 `#6 vimplus`、`#7 Vim 9 美化性能篇` 与 `#8 常用开发软件效率对齐`。
- **只想单点解决手头某个顽固 Bug**：完全不必从头照抄，可以直接按症状跳到对应章节：
  - **刚装完系统不知装哪些扩展、X11/Wayland 怎么选、GNOME 内存高** → 直奔 [#1](/2026/04/02/linux-tools/gnome-setup/)；
  - **Nautilus 和 Nemo 毛玻璃深浅不一、22.04 上 Nautilus 根本不模糊或顶栏有残影** → 直奔 [#2](/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) 的 `WM_CLASS` 大小写、X11 色深与 `hacks-level=3` 排坑；
  - **改了 `fonts.conf` 用 `<alias>` 却死活还是回落 `Noto Sans CJK SC` / 彩色 Emoji 变空白 / Chrome `Ctrl+C` 或 `Win+D` 失灵** → 直奔 [#3](/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)；
  - **Qt5 软件依然白底刺眼、直接改 Chrome `Preferences` 重启就被还原** → 直奔 [#4](/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) 的 `qt5ct` 色板方案与离线脚本；
  - **GRUB 换完高清壁纸黑屏、想改 GDM 又怕系统更新炸掉、Shell 脚本 `trap RETURN` 报未绑定变量** → 直奔 [#5](/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/)；
  - **想快速搭一套免编译 YCM 的 Vim C/C++ + Markdown 环境** → 直奔 [#6](/2026/04/01/linux-tools/vimplus-setup/)；
  - **不想迁 Neovim，想把经典 Vim 9 + `vimplus` 改成 Catppuccin 暗色毛玻璃并防止大文件卡死** → 直奔 [#7](/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)；
  - **想一口气拉齐 VS Code / Cursor 细节、零插件 `tmux` 胶囊状态栏、`git-delta` / `fzf` / `zoxide` 效率链与 Typora / Guake / gedit** → 直奔 [#8](/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/)。

👉 从基础篇开始：[Ubuntu 22.04 GNOME 桌面环境配置指南](/2026/04/02/linux-tools/gnome-setup/) ｜ 或直接进入全链路进阶：[桌面视觉基座、毛玻璃与双文件管理器排坑](/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)

---

## 一键复刻与开源仓库

本系列涉及的全部终端、编辑器、IDE、桌面美化配置与精简软件清单，已整理为零第三方依赖（纯 Python 3 标准库）的模块化迁移仓库并开源，已在 **Ubuntu 22.04（GNOME 42 / Python 3.10）** 与 **Ubuntu 24.04（GNOME 46 / Python 3.12）** 双版本实测通过：

- 开源仓库：**https://github.com/hippo0913/dotfiles**
- 支持交互式菜单（`./run.py`）、纯命令行套件（`--profile cli`）、完整桌面套件（`--profile desktop`）、只读体检（`--check`）、零写入预览（`--dry-run`）、离线资源包（`--assets-tar`）以及自动时间戳备份与一键回滚脚本（`restore.sh`）。

```bash
git clone https://github.com/hippo0913/dotfiles.git ~/dotfiles
cd ~/dotfiles
./run.py --check                  # 先只读体检
./run.py --dry-run --profile cli  # 先预览改动
./run.py                          # 交互式菜单按需安装
```

---

*更新记录：2026-12-04 补充半透明 GTK3 主题下的 gedit / Chrome 对比度避坑与零依赖一键复刻开源仓库（`hippo0913/dotfiles`），全系列共 8 篇正文，均经 Ubuntu 22.04 / 24.04 双机实测验证。*
