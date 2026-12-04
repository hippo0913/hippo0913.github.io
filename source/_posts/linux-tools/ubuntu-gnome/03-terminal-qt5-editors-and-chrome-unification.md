---
title: 告别跨框架割裂：终端 CLI 套件、Qt5、VS Code/Cursor 与 Chrome 暗色一体化
date: 2026-12-03 18:30:00
updated: 2026-12-04 14:15:00
tags:
  - Linux 环境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 4
description: 打通 Linux 桌面最容易“穿帮”的应用层：免 sudo 落地 eza/bat/btop/fastfetch，通过 qt5ct 21 色槽与 QSS 消除 Qt5 割裂，无损同步 VS Code/Cursor 与 Chrome 暗色主题（附 --restore 安全脚本）。
cover: /img/ubuntu-gnome/03-ecosystem-cover.webp
---

做完前两篇的桌面毛玻璃基座、字体 `fontconfig` 强绑定和 `fcitx5` 调校之后，光看桌面空镜已经相当舒服了。但 Linux 桌面美化最常见的“破功瞬间”，往往发生在真正开始干活的那一秒：

1. 打开打磨好的毛玻璃终端，一敲 `ls`、`cat`、`top`，满屏还是上世纪风格的黑白纯文本；
2. 顺手启动一个 Qt5 应用（数据库工具、截图或音视频工具），迎面弹出一张灰白发亮、直角边框、图标错乱的窗口，直接把整套暗色桌面撕出一道口子；
3. 切回 VS Code 或 Cursor 写代码，编辑器和内置终端字体粗细突变、中文英文对不齐、Nerd 图标变成豆腐块；
4. 打开 Chrome 查资料，标签栏、菜单栏和网页默认字体各唱各的调，更坑的是网上找来教程改了 `Preferences`，重启浏览器后改动竟然离奇消失。

这一篇我们就把这四个最容易“穿帮”的应用层一次性打通。整篇延续本系列的工程原则：**配置落盘全程免 `sudo`**（CLI 工具装在 `~/.local/bin`，Qt5 走用户态 `qt5ct`，编辑器无损保留原有注释，Chrome 封装带 `--restore` 一键恢复的安全脚本），每一步都有明确的验收指标，随时可回滚。

<!-- more -->

---

## 一、现代终端 CLI 视觉套件（免 `sudo` 落盘 `~/.local/bin`）

在[第 2 篇](/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)里，我们已经把终端字体定在 `Sarasa Term SC Nerd 14`（严格中英 2:1 等宽 + Nerd 图标），配合 `Zsh + Powerlevel10k + Terminator` 的深蓝灰底色（`#131722` + `#89b4fa` 光标）和底图透底效果。

接下来把日常最高频的 4 个终端工具——`eza`、`bat`、`btop`、`fastfetch`——全部以预编译单文件方式放到 `~/.local/bin/` 下：既不需要 `sudo` 动系统包，也不受 Ubuntu 22.04 官方源版本过老的限制，双机（22.04 / 24.04）还能直接 `rsync` 同步。

先确认 `~/.zshrc` 中已将 `~/.local/bin` 放在 `PATH` 最前面：

```bash
export PATH="$HOME/.local/bin:$PATH"
```

### 1.1 `eza`：替代 `ls`，图标、目录置顶与 Git 状态一步到位

`eza` 是 `exa` 的活跃社区继任者。在 `~/.zshrc` 中按存在性检测注册 4 个高频别名：

```bash
if command -v eza >/dev/null 2>&1; then
  alias ls='eza --icons=auto --group-directories-first'
  alias ll='eza -lh --icons=auto --git --group-directories-first'
  alias la='eza -lah --icons=auto --git --group-directories-first'
  alias lt='eza --tree --level=2 --icons=auto --group-directories-first'
fi
```

这几个参数组合在日常开发中非常省心：

- `--icons=auto`：交互终端下自动渲染 Nerd 文件类型图标（与 `Sarasa Term SC Nerd` 完美匹配），一旦输出被管道重定向给 `grep`/`awk`，会自动剥离图标和 ANSI 颜色，不污染脚本解析；
- `--group-directories-first`：目录永远排在文件前面，翻源码树效率翻倍；
- `--git`：在 `ll` / `la` 列表中直接标出每个文件的 Git 暂存与修改状态；
- `lt`：两层目录树速览，排查配置目录结构比手敲 `tree` 清爽得多。

### 1.2 `bat`：高亮看配置，但刻意保留原生 `cat`

`bat` 负责语法高亮、行号显示与 Git diff 侧边标记。创建 `~/.config/bat/config`：

```ini
# Modern dark bat configuration
--theme="OneHalfDark"
--style="numbers,changes,header"
--italic-text=always
```

然后在 `~/.zshrc` 里给它配一个短别名 `catp`：

```bash
if command -v bat >/dev/null 2>&1; then
  alias catp='bat --paging=never'
fi
```

> **为什么不直接 `alias cat='bat'`？**
> 实战中我踩过不止一次坑：直接劫持 `cat` 后，虽然多数情况下 `bat` 会自动降级，但一旦遇到快速拼接文件、复制纯文本（不想被行号和框线干扰）或某些交互式终端封装，很容易打乱多年肌肉记忆。保留原生 `cat` 保证 100% 兼容脚本习惯，想高亮看源码或配置文件时敲 `catp <file>`，各司其职最稳妥。

### 1.3 `btop`：透明圆角系统监视器，让终端底图透出来

相比传统黑白 `top` 或偏硬朗的 `htop`，`btop` 可以直接吃透 24-bit 真彩与圆角边框。实测 `~/.config/btop/btop.conf` 核心配置如下（主题文件 `adwaita-dark.theme` 放在 `~/.config/btop/themes/` 下）：

```ini
color_theme = "~/.config/btop/themes/adwaita-dark.theme"
theme_background = False
truecolor = True
rounded_corners = True
graph_symbol = "braille"
update_ms = 1000
proc_sorting = "cpu lazy"
proc_tree = False
show_battery = False
```

最出效果的是这三行：

- `theme_background = False`：**点睛之笔**。关闭主题自带的不透明背景色，让 Terminator 的深色底图和毛玻璃直接透出，不会在精致的终端里硬生生贴出一块死黑补丁；
- `rounded_corners = True` + `truecolor = True`：边框圆角与桌面 `Fluent-round-Dark` 风格呼应；
- `graph_symbol = "braille"`：采用盲文点阵绘制 CPU/内存/网络曲线，在 `Sarasa Term SC Nerd` 下颗粒度远比粗方块细腻。台式机可以把 `show_battery` 设为 `False` 省出顶部空间，笔记本改回 `True` 即可。

### 1.4 `fastfetch`：天蓝极简仪表盘 + 跨框架验收探针

`fastfetch` 不只是用来发截图装酷的——在本系列里它还有一个很实在的工程用途：**一行命令同时读取当前 Qt 与 GTK2/3/4 的主题、图标、字体状态**，后面调完 Qt5 直接靠它验收。

写入 `~/.config/fastfetch/config.jsonc`：

```jsonc
{
  "$schema": "https://github.com/fastfetch-cli/fastfetch/raw/dev/doc/json_schema.json",
  "logo": {
    "type": "small",
    "padding": {
      "top": 1,
      "left": 2,
      "right": 3
    }
  },
  "display": {
    "separator": "  ",
    "color": {
      "keys": "38;2;98;160;234",
      "title": "38;2;153;193;241"
    }
  },
  "modules": [
    "title",
    "separator",
    { "type": "os", "key": "OS      " },
    { "type": "kernel", "key": "Kernel  " },
    { "type": "uptime", "key": "Uptime  " },
    { "type": "de", "key": "DE      " },
    { "type": "wm", "key": "WM      " },
    { "type": "theme", "key": "Theme   " },
    { "type": "icons", "key": "Icons   " },
    { "type": "font", "key": "Font    " },
    { "type": "terminal", "key": "Term    " },
    { "type": "terminalfont", "key": "TermFont" },
    { "type": "cpu", "key": "CPU     " },
    { "type": "gpu", "key": "GPU     " },
    { "type": "memory", "key": "Memory  " },
    "break",
    "colors"
  ]
}
```

这里的两个 RGB 颜色不是随手挑的：`keys` 的 `38;2;98;160;234`（`#62a0ea`）和 `title` 的 `38;2;153;193;241`（`#99c1f1`），恰好与 `Colloid-Dark` 天蓝文件夹以及下一节 Qt5 21 色槽里的链接高光色同源，视觉上浑然一体。

![Terminator 同框实拍：fastfetch 天蓝仪表盘、eza 目录图标、bat OneHalfDark 高亮与 btop 透明圆角盲文曲线](/img/ubuntu-gnome/03-terminal-cli-showcase.webp)

---

## 二、Qt5 应用去割裂（`QT_QPA_PLATFORMTHEME=qt5ct`，免 `sudo`）

### 2.1 为什么 GNOME 下的 Qt5 应用总会退回“灰白复古风”？

Ubuntu GNOME 是 GTK 主导的桌面环境，系统里并没有运行 KDE Plasma 的平台集成服务。Qt5 应用启动时会通过 QPA（Qt Platform Abstraction，Qt 平台抽象层）向桌面询问外观配置；一旦环境变量里缺少对应的平台主题插件，Qt5 就会直接回落到简陋的灰白默认皮肤：

- 不读 GNOME 的 `Fluent-round-Dark` 暗色主题；
- 找不到 `Colloid-Dark` 图标集，工具栏退化成残缺黑白图标；
- 字体不跟 `Inter 11`，文件打开/保存弹窗还是年代感十足的原生 Qt 选择框。

最轻量的用户态解法是 **`qt5ct`**（Qt5 Configuration Tool，确认系统已有 `qt5ct` 插件即可；后续全部配置、色板、QSS 和环境变量均落在用户家目录，完全免 `sudo`）。只要在桌面会话中注入：

```text
QT_QPA_PLATFORMTHEME=qt5ct
```

所有 Qt5 程序启动时都会主动向 `~/.config/qt5ct/qt5ct.conf` 报到，统一接管渲染风格、调色板、图标、字体、文件对话框与 QSS 样式表。

### 2.2 核心主配置：`~/.config/qt5ct/qt5ct.conf`

新建目录并准备配置文件：

```bash
mkdir -p ~/.config/qt5ct/{colors,qss}
```

写入脱敏后的实测 `~/.config/qt5ct/qt5ct.conf`（仅保留核心外观、字体与交互配置）：

```ini
[Appearance]
color_scheme_path=/home/<user>/.config/qt5ct/colors/fluent-round-dark.conf
custom_palette=true
icon_theme=Colloid-Dark
standard_dialogs=gtk3
style=Fusion

[Fonts]
fixed="Sarasa Term SC Nerd,13,-1,5,50,0,0,0,0,0"
general="Inter,11,-1,5,50,0,0,0,0,0"

[Interface]
activate_item_on_single_click=1
buttonbox_layout=3
cursor_flash_time=1200
dialog_buttons_have_icons=1
double_click_interval=400
gui_effects=@Invalid()
keyboard_scheme=2
menus_have_icons=true
show_shortcuts_in_context_menus=true
stylesheets=/home/<user>/.config/qt5ct/qss/fluent-round-dark.qss
toolbutton_style=4
underline_shortcut=1
wheel_scroll_lines=3
```

有 4 个关键点必须核对清楚：

1. **路径必须写绝对路径**：`qt5ct.conf` 里的 `color_scheme_path` 和 `stylesheets` **不支持 `~` 或 `$HOME` 展开**，请把上面 `/home/<user>` 替换为你实际的 `$HOME` 绝对路径。
2. **`style=Fusion` + `custom_palette=true`**：`Fusion` 是 Qt 跨平台绘制最稳定、最容易被色板和 QSS 精准控制的引擎，搭配自定义 21 色槽不会出现第三方 GTK2 桥接主题偶发的控件错位或白字白底。
3. **`icon_theme=Colloid-Dark` + `standard_dialogs=gtk3`**：图标与桌面完全一致；`standard_dialogs=gtk3` 会让 Qt5 应用在弹出“打开/保存文件”对话框时直接调用 GTK3 文件选择器，彻底告别割裂弹窗。
4. **字号与 GNOME 精准对齐**：`general="Inter,11,..."` 对应 GNOME 的 `font-name='Inter 11'`，`fixed="Sarasa Term SC Nerd,13,..."` 对应 `monospace-font-name='Sarasa Term SC Nerd 13'`；再加上第 2 篇的 `fontconfig` 强绑定，Qt5 里的中文界面会自动平滑回退到 `HarmonyOS Sans SC`。

### 2.3 21 色槽色板 + 圆角 QSS：把 `Fusion` 雕成 `Fluent-round-Dark`

只切一个 `Fusion` 暗色还不够，真正做到“不看进程名分不出是 GTK 还是 Qt”，靠的是**色板兜底 + QSS 精修**两层配合：

- **21 色槽调色板（`fluent-round-dark.conf`）**：按 `QPalette` 的 21 个标准色槽分别定义 `active_colors`（窗口聚焦）、`inactive_colors`（窗口失焦）和 `disabled_colors`（控件禁用）三套状态。窗口主底 `#202020`、输入区底 `#262626`、交替行 `#2b2b2b`、按钮面 `#323232` 直接对标第 1 篇里 `Fluent-round-Dark` 的实测灰阶；高亮选中色锁定 `#3584e4`（与 `Colloid-Dark` 默认天蓝一致），失焦时自然降饱和为 `#2c68b0`，链接色 `#62a0ea` / `#99c1f1` 与 `fastfetch` 同色系。因为色板作用于底层 `QPalette`，即便某个 Qt5 应用有大量自定义控件，也绝不会出现看不清字的反色灾难。
- **圆角样式表（`fluent-round-dark.qss`）**：`Fusion` 原生控件偏方正、滚动条偏宽。通过 QSS 把 `QToolTip`、`QMenu`、`QPushButton`、`QLineEdit` / `QComboBox` 和 `QTabBar::tab` 统一收成 `6px`～`8px` 圆角；输入框聚焦边框、默认主按钮和选中标签页底边点亮 `#3584e4`；最后把垂直/水平滚动条改造成 `8px` 透明轨道 + `4px` 圆角悬浮细条。

完整实测色板与 QSS 折叠如下，可直接复制落盘：

<details>
<summary>展开查看完整 21 色槽配置：~/.config/qt5ct/colors/fluent-round-dark.conf</summary>

```ini
[ColorScheme]
active_colors=#ffeceff4, #ff323232, #ff484848, #ff3c3c3c, #ff1e1e1e, #ff282828, #ffeceff4, #ffffffff, #ffeceff4, #ff262626, #ff202020, #ff141414, #ff3584e4, #ffffffff, #ff62a0ea, #ff99c1f1, #ff2b2b2b, #ffeceff4, #ff2c2c2c, #ffeceff4, #80eceff4
disabled_colors=#ff7a7a7a, #ff2b2b2b, #ff3c3c3c, #ff333333, #ff1a1a1a, #ff232323, #ff7a7a7a, #ffaaaaaa, #ff7a7a7a, #ff222222, #ff202020, #ff141414, #ff2b4c75, #ffaaaaaa, #ff4b72a3, #ff6c87a8, #ff272727, #ff7a7a7a, #ff2c2c2c, #ff999999, #50eceff4
inactive_colors=#ffd8dee9, #ff303030, #ff454545, #ff3a3a3a, #ff1e1e1e, #ff282828, #ffd8dee9, #ffffffff, #ffd8dee9, #ff262626, #ff202020, #ff141414, #ff2c68b0, #ffeceff4, #ff62a0ea, #ff99c1f1, #ff2b2b2b, #ffd8dee9, #ff2c2c2c, #ffeceff4, #70eceff4
```

</details>

<details>
<summary>展开查看完整圆角样式表：~/.config/qt5ct/qss/fluent-round-dark.qss</summary>

```css
/* Fluent-round-Dark aligned Qt5 stylesheet (qt5ct) */

QToolTip {
  color: #eceff4;
  background-color: #2c2c2c;
  border: 1px solid #444444;
  border-radius: 6px;
  padding: 4px 8px;
}

QMenu {
  background-color: #262626;
  border: 1px solid #3c3c3c;
  border-radius: 8px;
  padding: 4px;
}

QMenu::item {
  padding: 6px 20px 6px 12px;
  border-radius: 6px;
}

QMenu::item:selected {
  background-color: #3584e4;
  color: #ffffff;
}

QPushButton {
  background-color: #323232;
  border: 1px solid #424242;
  border-radius: 6px;
  padding: 5px 12px;
  min-height: 20px;
}

QPushButton:hover {
  background-color: #3c3c3c;
  border-color: #525252;
}

QPushButton:pressed {
  background-color: #2a2a2a;
}

QPushButton:default {
  background-color: #3584e4;
  border-color: #3584e4;
  color: #ffffff;
}

QLineEdit, QPlainTextEdit, QTextEdit, QSpinBox, QDoubleSpinBox, QComboBox {
  background-color: #262626;
  border: 1px solid #3d3d3d;
  border-radius: 6px;
  padding: 4px 8px;
}

QLineEdit:focus, QPlainTextEdit:focus, QTextEdit:focus, QSpinBox:focus, QDoubleSpinBox:focus, QComboBox:focus {
  border: 1px solid #3584e4;
}

QTabBar::tab {
  background-color: #282828;
  border: 1px solid #383838;
  border-bottom: none;
  border-top-left-radius: 6px;
  border-top-right-radius: 6px;
  padding: 6px 14px;
  margin-right: 2px;
}

QTabBar::tab:selected {
  background-color: #323232;
  border-bottom: 2px solid #3584e4;
}

QScrollBar:vertical {
  background: transparent;
  width: 8px;
  margin: 2px;
}

QScrollBar:horizontal {
  background: transparent;
  height: 8px;
  margin: 2px;
}

QScrollBar::handle:vertical, QScrollBar::handle:horizontal {
  background: #4e4e4e;
  border-radius: 4px;
  min-height: 24px;
  min-width: 24px;
}

QScrollBar::handle:hover {
  background: #6a6a6a;
}

QScrollBar::add-line, QScrollBar::sub-line, QScrollBar::add-page, QScrollBar::sub-page {
  background: none;
  border: none;
  width: 0px;
  height: 0px;
}
```

</details>

### 2.4 注入用户态环境变量与 `fastfetch` 实测验收

为了让 GNOME 图形启动器和终端都能继承该变量，写入 systemd 用户环境变量目录（免 `sudo`），并在 `~/.profile` 留一份兜底：

```bash
mkdir -p ~/.config/environment.d
printf 'QT_QPA_PLATFORMTHEME=qt5ct\n' > ~/.config/environment.d/qt5ct.conf

grep -q 'QT_QPA_PLATFORMTHEME=qt5ct' ~/.profile 2>/dev/null || \
  printf '\nexport QT_QPA_PLATFORMTHEME=qt5ct\n' >> ~/.profile
```

注销重新登录 GNOME 后（或临时在当前终端 `export QT_QPA_PLATFORMTHEME=qt5ct` 快速试跑），敲一次 `fastfetch`，如果看到下面三行实测输出，说明 GTK 与 Qt5 已经严丝合缝地对齐了：

```text
Theme     Fusion [Qt], Fluent-round-Dark [GTK2/3/4]
Icons     Colloid-Dark [Qt], Colloid-Dark [GTK2/3/4]
Font      Inter (11pt) [Qt], Inter (11pt) [GTK2/3/4]
```

![Qt5 配置工具（qt5ct）应用 Fluent-round-Dark 色板与圆角 QSS 后，与 fastfetch [Qt]/[GTK2/3/4] 验收对齐实拍](/img/ubuntu-gnome/03-qt5-before-after.webp)

---

## 三、编辑器联动：VS Code & Cursor 无损同步

日常写代码占了桌面使用时间的一大半。如果编辑器里还用默认 `Dark+` 配色或另一套等宽字体，从 Terminator 切到 VS Code / Cursor 时视觉落差依然明显。

### 3.1 一条命令装齐双端主题与文件图标扩展

VS Code 与 Cursor 各自维护独立的扩展目录，用 CLI 一次性把两套核心扩展同步到位：

```bash
# VS Code
code --install-extension catppuccin.catppuccin-vsc
code --install-extension pkief.material-icon-theme

# Cursor（如已安装 cursor CLI）
cursor --install-extension catppuccin.catppuccin-vsc
cursor --install-extension pkief.material-icon-theme
```

选择 `Catppuccin Mocha` + `Material Icon Theme` 的原因很直接：`Mocha` 的深蓝灰底色、柔和前景色与我们桌面 `Fluent-round-Dark` 以及 Terminator 调色板（`#131722` + `#89b4fa`）处于同一低饱和暗色色域，连续盯屏几小时不刺眼；`Material Icon Theme` 的扁平彩色文件图标也与终端 `eza` 和系统 `Colloid-Dark` 风格呼应。

### 3.2 无损修改 `settings.json`（避坑：别拿 `jq` 硬覆写 JSONC）

VS Code 的用户配置位于 `~/.config/Code/User/settings.json`，Cursor 位于 `~/.config/Cursor/User/settings.json`。

这里有一个老手常提醒、新手常中招的坑：**这两个 `settings.json` 实际上是 JSONC（JSON with Comments）格式**，允许包含 `//` 行注释、`/* */` 块注释和尾随逗号。如果你习惯性用 `jq '. + {...}' settings.json` 批量覆写，轻则直接因注释报错退出，重则把辛辛苦苦记下的配置注释全部清空。

最稳妥的做法是先备份一份原文件，再在编辑器内直接合并以下实测配置（保留原有注释和插件项不动）：

```bash
# 改前顺手备份
cp ~/.config/Code/User/settings.json ~/.config/Code/User/settings.json.bak 2>/dev/null || true
cp ~/.config/Cursor/User/settings.json ~/.config/Cursor/User/settings.json.bak 2>/dev/null || true
```

合并到 `settings.json` 的核心字段：

```jsonc
{
  "workbench.colorTheme": "Catppuccin Mocha",
  "workbench.iconTheme": "material-icon-theme",
  "editor.fontFamily": "'Sarasa Term SC Nerd', 'JetBrains Mono', Consolas, monospace",
  "terminal.integrated.fontFamily": "'Sarasa Term SC Nerd', monospace",
  "editor.fontWeight": "400",
  "editor.fontLigatures": true
}
```

几个实测打磨过的细节：

- **`editor.fontFamily` 首位锁 `Sarasa Term SC Nerd`**：代码注释里的中文与代码里的英文严格保持 2:1 等宽对齐（写 Markdown 表格、ASCII 架构图或中英混排对齐注释时尤其舒适），同时保留 `'JetBrains Mono', Consolas, monospace` 作为降级链；
- **`terminal.integrated.fontFamily` 单独声明**：确保在编辑器下方集成终端里跑 Powerlevel10k、`eza`、`btop` 时图标与曲线全部正常渲染，不再出现方块乱码；
- **`editor.fontWeight: "400"` + `editor.fontLigatures: true`**：锁定常规 400 字重避免部分 Linux 渲染下发虚，同时开启 `=>`、`!==`、`->`、`<=` 等编程连字。

![VS Code 应用 Catppuccin Mocha、Material Icon Theme 与 Sarasa Term SC Nerd 编程连字实拍](/img/ubuntu-gnome/03-vscode-cursor-mocha.webp)

---

## 四、Chrome 暗色一体化（防覆写避坑 + 带 `--restore` 安全脚本）

把终端、Qt5 和编辑器都搞定后，最后一个高频“穿帮大户”就是 Chrome。很多人调 Chrome 暗色习惯去改 `~/.config/google-chrome/Default/Preferences`，结果一重启全白干——我们先拆透这个坑，再给出一劳永逸的安全脚本。

### 4.1 排坑：为什么运行时改 `Preferences` 必然失效？

Chrome 启动后会把 `~/.config/google-chrome/Default/Preferences` 整份读入内存维护。如果你在 Chrome 还在运行（甚至只是关了窗口、后台扩展进程仍在驻留）时直接编辑磁盘上的 `Preferences`，**Chrome 下一次定时落盘或正常退出时，会直接拿内存里的旧状态覆盖磁盘文件**，你刚刚写入的主题和字体键值瞬间蒸发。

因此修改 Chrome 配置有一条铁律：**先确认 Chrome 进程完全退出，再备份并原子写入磁盘**。

### 4.2 拆解 Chromium Linux 核心键值与枚举

在 Linux 桌面下，让 Chrome 彻底跟上 GNOME 暗色壳子与字体栈，只需要动 `Preferences` JSON 里的 3 处精准路径（绝不碰书签、扩展、账号或 Cookie）：

1. **`extensions.theme.system_theme`**（Chromium Linux 系统主题集成枚举）：
   - `0` = **`Classic`**（Chromium 默认经典主题，不跟随 GTK 外壳）
   - `1` = **`GTK`**（跟随当前 GNOME GTK 主题）
   - `2` = **`QT`**（跟随 Qt 主题）
   **避坑提示**：在 `Fluent-round-Dark` 这类自带半透明 `headerbar` 的 GTK3 主题下，如果开启 GTK 集成（`system_theme = 1`），Chrome 会把半透明顶栏错误映射为灰底暗字，导致**未激活标签页与标签组文字对比度崩塌看不清**。因此最佳实践是保持 **`0`（Classic 经典主题）+ `color_scheme2 = 2`（深色模式）**，只同步网页三族字体，不开启 GTK 外壳集成。
2. **`browser.theme.color_scheme2 = 2`**：
   显式锁定浏览器暗色配色方案（`2` = 暗色），标签栏、地址栏与内置设置页均保持高对比度原生深色，避免桌面会话变量切换时闪白。
3. **`webkit.webprefs.fonts`**：
   将网页默认字族同步到本系列字体栈：
   - `standard` / `sansserif`：通用脚本（`Zyyy`）用 `Inter`，简体中文（`Hans`）用 `HarmonyOS Sans SC`；
   - `fixed`（代码块/等宽）：`Zyyy` 与 `Hans` 均用 `Sarasa Term SC Nerd`。

### 4.3 `apply-chrome-theme.sh`：防覆写门禁 + 原子落盘 + `--restore`

手改几万行压缩在一起的 `Preferences` 既容易改错 JSON 语法，又容易忘了备份。下面封装一个零第三方依赖（Bash + 系统自带 Python 3）的脚本 `~/.local/bin/apply-chrome-theme.sh`，核心做 4 层保护：

1. **进程防覆写检测**：使用精确进程名匹配（`pgrep -x chrome` / `pgrep -x google-chrome`，刻意避开 `pgrep -f chrome` 防止误匹配到脚本自身文件名），只要检测到 Chrome 仍在运行立即报错中止；
2. **自动时间戳备份**：每次修改前把原 `Preferences` 备份至 `~/.local/share/chrome-theme-backups/` 并更新 `latest` 软链；
3. **同目录临时文件 + `os.replace()` 原子替换**：通过 Python 标准库 `json` 精准合并 3 个目标节点，先写完同目录临时文件再原子替换，即使中途异常也绝不会把 `Preferences` 写残；
4. **内置 `--restore` 一键回滚**：不满意随时关掉 Chrome 跑一遍 `--restore`，原样还原修改前的配置。

<details>
<summary>展开查看完整 apply-chrome-theme.sh</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

PROFILE="Default"
MODE="apply"
RESTORE_TARGET=""

usage() {
  cat <<'EOF'
Usage:
  apply-chrome-theme.sh [--profile <ProfileName>]
  apply-chrome-theme.sh --restore [backup_file] [--profile <ProfileName>]

Options:
  --profile <name>   Chrome profile directory under ~/.config/google-chrome (default: Default)
  --restore [file]   Restore Preferences from latest backup (or a specific backup file)
  -h, --help         Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --profile)
      [[ $# -ge 2 ]] || { echo "[ERROR] --profile requires an argument." >&2; exit 1; }
      PROFILE="$2"
      shift 2
      ;;
    --restore)
      MODE="restore"
      if [[ $# -ge 2 && "$2" != --* ]]; then
        RESTORE_TARGET="$2"
        shift 2
      else
        shift
      fi
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "[ERROR] Unknown argument: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

CHROME_DIR="$HOME/.config/google-chrome"
PREFS_FILE="$CHROME_DIR/$PROFILE/Preferences"
BACKUP_DIR="$HOME/.local/share/chrome-theme-backups/$PROFILE"
LATEST_LINK="$BACKUP_DIR/latest.bak"

ensure_chrome_stopped() {
  if pgrep -x chrome >/dev/null 2>&1 || pgrep -x google-chrome >/dev/null 2>&1; then
    echo "[ERROR] Detected running Google Chrome process." >&2
    echo "        Please close all Chrome windows (and background apps) first so your changes are not overwritten." >&2
    exit 1
  fi
}

ensure_chrome_stopped

if [[ "$MODE" == "restore" ]]; then
  SRC="${RESTORE_TARGET:-$LATEST_LINK}"
  if [[ ! -f "$SRC" ]]; then
    echo "[ERROR] Backup file not found: $SRC" >&2
    exit 1
  fi
  mkdir -p "$(dirname "$PREFS_FILE")"
  cp -a "$SRC" "$PREFS_FILE"
  echo "[OK] Restored $PREFS_FILE from $(readlink -f "$SRC")"
  exit 0
fi

if [[ ! -f "$PREFS_FILE" ]]; then
  echo "[ERROR] Preferences file not found: $PREFS_FILE" >&2
  echo "        Launch Chrome once with profile '$PROFILE', close it, then re-run this script." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/Preferences.$STAMP.bak"
cp -a "$PREFS_FILE" "$BACKUP_FILE"
ln -sfn "$BACKUP_FILE" "$LATEST_LINK"
echo "[OK] Backed up original Preferences -> $BACKUP_FILE"

python3 - "$PREFS_FILE" <<'PY'
import json
import os
import sys
import tempfile

prefs_path = sys.argv[1]

with open(prefs_path, "r", encoding="utf-8") as f:
    data = json.load(f)

# 1. Chromium Linux system theme enum: 0 = Classic, 1 = GTK, 2 = QT
# Keep Classic (0) under translucent GTK3 themes like Fluent-round-Dark to avoid gray/low-contrast inactive tabs
ext_theme = data.setdefault("extensions", {}).setdefault("theme", {})
ext_theme["system_theme"] = 0

# 2. Explicit dark color scheme: 2 = Dark
browser_theme = data.setdefault("browser", {}).setdefault("theme", {})
browser_theme["color_scheme2"] = 2

# 3. Align web fallback fonts with Inter / HarmonyOS Sans SC / Sarasa Term SC Nerd
fonts = data.setdefault("webkit", {}).setdefault("webprefs", {}).setdefault("fonts", {})
fonts.setdefault("standard", {}).update({
    "Zyyy": "Inter",
    "Hans": "HarmonyOS Sans SC",
})
fonts.setdefault("sansserif", {}).update({
    "Zyyy": "Inter",
    "Hans": "HarmonyOS Sans SC",
})
fonts.setdefault("fixed", {}).update({
    "Zyyy": "Sarasa Term SC Nerd",
    "Hans": "Sarasa Term SC Nerd",
})

# Atomic write in the same directory to prevent partial writes
prefs_dir = os.path.dirname(prefs_path)
fd, tmp_path = tempfile.mkstemp(prefix=".Preferences.", suffix=".tmp", dir=prefs_dir)
try:
    with os.fdopen(fd, "w", encoding="utf-8") as tmp_f:
        json.dump(data, tmp_f, ensure_ascii=False, separators=(",", ":"))
        tmp_f.flush()
        os.fsync(tmp_f.fileno())
    os.replace(tmp_path, prefs_path)
except Exception:
    if os.path.exists(tmp_path):
        os.unlink(tmp_path)
    raise
PY

echo "[OK] Updated Chrome Classic dark theme & web fonts in: $PREFS_FILE"
echo "     Re-open Chrome to verify. To roll back later, close Chrome and run:"
echo "     $0 --restore --profile $PROFILE"
```

</details>

赋权后按两步使用：

```bash
chmod +x ~/.local/bin/apply-chrome-theme.sh

# 1. 先完全关闭 Chrome，再执行应用
~/.local/bin/apply-chrome-theme.sh

# 如需随时回滚（同样先关闭 Chrome）
~/.local/bin/apply-chrome-theme.sh --restore
```

重新启动 Chrome 后，检查三件事即验收通过：
1. 标签栏、地址栏与标签组呈现清晰的原生深色高对比度外观（无半透明 GTK 映射导致的灰底暗字）；
2. 打开 `chrome://settings/appearance`，确认主题为经典（Classic）+ 深色模式、字体设置里标准/无衬线/等宽已对齐；
3. 随便打开一篇技术文档或终端代码页，确认中英文字体清晰锐利、等宽代码块对齐舒适。

![Chrome 启用 GTK 暗色边框与 Inter / HarmonyOS Sans SC / Sarasa 统一字体后的实机界面](/img/ubuntu-gnome/03-chrome-dark-gtk.webp)

---

## 五、本篇一键回滚与下一篇预告

本篇所有改动全部落在用户家目录，且四大模块彼此解耦，任何一项不满意都可以秒级独立还原：

| 模块 | 快速回滚方式 |
| :--- | :--- |
| 终端 CLI 套件 | 删除 `~/.zshrc` 中的 `eza`/`catp` alias，移走 `~/.config/{bat,btop,fastfetch}` 及 `~/.local/bin/{eza,bat,btop,fastfetch}` |
| Qt5 外观 | 删除 `~/.config/environment.d/qt5ct.conf` 并清理 `~/.profile` 中 `QT_QPA_PLATFORMTHEME=qt5ct`（或备份移走 `~/.config/qt5ct/`），重新登录即可 |
| VS Code / Cursor | 将改前备份的 `settings.json.bak` 覆写回 `settings.json`，按需执行 `--uninstall-extension` |
| Chrome 暗色主题 | 彻底关闭 Chrome 后执行 `~/.local/bin/apply-chrome-theme.sh --restore` |

到这里，只要进入 GNOME 桌面，从顶栏、Dock、双文件管理器、字体、输入法，到终端 CLI、Qt5 工具、VS Code / Cursor 和 Chrome，已经实现了一整套低割裂的暗色工程体验。

但还有最后十几秒会让人瞬间“出戏”——**按下电源键到输完登录密码进桌面的那一刻**：原生紫红配色的 GRUB 菜单、风格割裂的开机动画、原味紫灰的 GDM 登录界面以及锁屏背景。下一篇也是本系列的收官篇，我们用无损可回滚方案打通 **GRUB → Plymouth → GDM → 锁屏** 最后一公里闭环，并附上全系列的全局回滚速查矩阵。

---

## 系列导航

| 序号 | 文章标题 | 核心内容 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 开发工作站搭建实战 · 目录](/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 全链路架构设计、双机基线与全系列阅读路线 |
| `#1` | [Ubuntu 22.04 GNOME 桌面环境配置指南](/2026/04/02/linux-tools/gnome-setup/) | 基础起步：GNOME 扩展安装、窗口习惯与 X11/Wayland 选型 |
| `#2` | [桌面视觉基座、昼夜壁纸与双文件管理器毛玻璃排坑](/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent-round-Dark、Colloid-Dark、Blur my Shell 与 Nautilus/Nemo 排坑 |
| `#3` | [字体排印、fontconfig 强绑定、fcitx5 与快捷键避坑](/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa、strong 绑定、fcitx5 与 Win+D 修复 |
| **`#4`** | **👉 本篇：[告别跨框架割裂：终端 CLI 套件、Qt5、VS Code/Cursor 与 Chrome 暗色一体化](/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)** | **现代终端 CLI、qt5ct 21 色槽 + QSS、编辑器无损配置、Chrome 安全脚本** |
| `#5` | [从按下电源键到锁屏：GRUB、Plymouth、GDM 与锁屏全链路闭环](/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | 启动全链路暗色一致、update-alternatives 无损 GDM 与全系列回滚矩阵 |
| `#6` | [Ubuntu vimplus 安装配置指南](/2026/04/01/linux-tools/vimplus-setup/) | 终端开发套件：vimplus + coc.nvim + clangd 与 Markdown 预览 |
| `#7` | [不迁 Neovim：零侵入把经典 Vim 9 + vimplus 改造成现代暗色毛玻璃编辑器](/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透底、圆角实底浮窗、胶囊状态栏与大文件防卡死 |
| `#8` | [Ubuntu 常用开发软件全链路美化与效率对齐：VS Code / Cursor / tmux / Git Delta / fzf / Typora 一站式实战](/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 精修、零插件 tmux 胶囊状态栏、delta/fzf/fd/zoxide 效率链与 Typora/Guake/gedit 收口 |
