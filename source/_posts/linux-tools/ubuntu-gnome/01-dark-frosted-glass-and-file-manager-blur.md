---
title: Ubuntu GNOME 暗色磨砂玻璃桌面框架与双文件管理器透明度统一排坑（22.04 / 24.04）
date: 2026-12-03 18:10:00
updated: 2026-12-03 22:05:00
tags:
  - Linux 环境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 2
description: 基于 Ubuntu 22.04 与 24.04 双机实测：搭建 Fluent-round-Dark + Colloid-Dark + 原生 XML 昼夜动态壁纸 + Blur my Shell 磨砂框架，深度排查并定量修复单栏 Nautilus 与双栏 Nemo 透明度不一致问题。
cover: /img/ubuntu-gnome/01-blur-cover.webp
---

> hippo：之前写过一篇入门向的 [Ubuntu 22.04 GNOME 桌面环境配置指南](/2026/04/02/linux-tools/gnome-setup/)，把 Extension Manager、User Themes 和常用 `gsettings` 跑通了。但这套默认蓝灰桌面用久了总觉得少了点整体感——于是干脆把主力机和辅助开发机一起拉来做了一套**暗色磨砂玻璃（Dark Frosted Glass）+ 日落海岛冷暖过渡**的全链路工程化改造。

本篇是整个工作站搭建系列的第 **2** 篇（全链路进阶第 1 篇），先把桌面的视觉地基打牢：做好一键备份回滚机制，配齐 GTK / Shell / 图标 / 光标与悬浮 Dock，用零常驻进程的 GNOME 原生 XML 实现昼夜动态壁纸，调通跨版本的 `Blur my Shell`，最后硬核排查并定量解决最让人强迫症发作的坑——**同屏打开单栏 Nautilus 和双栏 Nemo 时，毛玻璃透明度明显不一致**。

先交代本文涉及的两台真实测试环境（后续配置差异均以这两套基线为准）：

| 维度 | 主力机（环境 A） | 辅助开发机（环境 B） |
| :--- | :--- | :--- |
| 操作系统 | Ubuntu 22.04.5 LTS（Jammy Jellyfish） | Ubuntu 24.04.5 LTS |
| 桌面会话 | GNOME Shell 42.9（X11 / Mutter） | GNOME Shell 46.0（X11） |
| 毛玻璃扩展 | Blur my Shell v47 | Blur my Shell v78 |
| 文件管理器 | Nautilus 42（GTK3）+ Nemo | Nautilus 46（GTK4 / libadwaita）+ Nemo |
| 主力终端 | Terminator 2.1.1 | Terminator 2.1.3 |

整套桌面的审美主线很简单：**白天是暖色平静海面，夜晚是蓝紫暮色海岛**；顶栏、Dock、文件管理器、终端等工具窗口统一收进深炭灰磨砂玻璃里，而浏览器与内容区保持不透明实底，兼顾颜值与长时间写代码的阅读舒适度。

<!-- more -->

---

## 一、动手前先留后路：一键快照备份与 `restore.sh`

折腾 GNOME 桌面最怕改到一半把 GTK CSS 或 `dconf` 改乱却找不到原样。工程上我们的铁律是：**改任何配置前先落盘快照，并且快照目录里自带可执行的 `restore.sh`**。

下面这条脚本会把当前 `/org/gnome/` 全量 `dconf` 配置以及 `~/.config/gtk-3.0`、`~/.config/gtk-4.0`、`~/.config/terminator/config` 原样归档到 `~/.local/share/desktop-theme-backup-<timestamp>/`（使用 `cp -a` 保留 24.04 下 `gtk-4.0` 常见的主题软链接），并自动生成零硬编码路径的 `restore.sh`：

```bash
#!/usr/bin/env bash
set -euo pipefail

BDIR="$HOME/.local/share/desktop-theme-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BDIR"

dconf dump /org/gnome/ > "$BDIR/gnome.dconf"
[ -e "$HOME/.config/gtk-3.0" ] && cp -a "$HOME/.config/gtk-3.0" "$BDIR/gtk-3.0"
[ -e "$HOME/.config/gtk-4.0" ] && cp -a "$HOME/.config/gtk-4.0" "$BDIR/gtk-4.0"
[ -f "$HOME/.config/terminator/config" ] && mkdir -p "$BDIR/terminator" && cp -a "$HOME/.config/terminator/config" "$BDIR/terminator/config"

cat > "$BDIR/restore.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
BDIR="$(cd "$(dirname "$0")" && pwd)"

dconf load /org/gnome/ < "$BDIR/gnome.dconf"
for dir in gtk-3.0 gtk-4.0; do
  if [ -e "$BDIR/$dir" ]; then
    rm -rf "$HOME/.config/$dir"
    cp -a "$BDIR/$dir" "$HOME/.config/$dir"
  fi
done
if [ -f "$BDIR/terminator/config" ]; then
  mkdir -p "$HOME/.config/terminator"
  cp -a "$BDIR/terminator/config" "$HOME/.config/terminator/config"
fi
echo "已从 $BDIR 恢复 GNOME / GTK / Terminator 配置，建议执行 nautilus -q 或重新登录。"
EOF

chmod +x "$BDIR/restore.sh"
echo "快照完成：$BDIR"
```

把上面内容保存为 `backup-desktop.sh` 跑一遍，手里就有了随时可回退的安全绳。

---

## 二、基础外观三件套与悬浮 Dock

前传 [Ubuntu 22.04 GNOME 桌面环境配置指南](/2026/04/02/linux-tools/gnome-setup/) 已经讲过如何通过 Extension Manager 启用 **User Themes** 与 **Dash to Dock**，这里直接上最终定型的暗色外观三件套（全部装在用户目录下，不污染 `/usr/share`）：

### 2.1 安装外观三件套

**1. GTK / GNOME Shell 主题：`Fluent-round-Dark`**

来自 `vinceliuice/Fluent-gtk-theme`，圆角与微弱高光描边非常适合做暗色磨砂基底：

```bash
git clone --depth=1 https://github.com/vinceliuice/Fluent-gtk-theme.git /tmp/Fluent-gtk-theme
cd /tmp/Fluent-gtk-theme
# 22.04 安装圆角暗色主题到 ~/.themes/
./install.sh -c dark --tweaks round
# 24.04 如需同步接入 GTK4 / libadwaita，可追加 -l 参数
```

**2. 图标主题：`Colloid-Dark`（默认经典天蓝文件夹）**

来自 `vinceliuice/Colloid-icon-theme`，刻意使用 `-t default` 保留默认天蓝色文件夹，在深炭灰毛玻璃窗口里辨识度极高，也和后续终端、Qt5 的天蓝强调色呼应：

```bash
git clone --depth=1 https://github.com/vinceliuice/Colloid-icon-theme.git /tmp/Colloid-icon-theme
cd /tmp/Colloid-icon-theme
./install.sh -t default
```

**3. 光标主题：`Bibata-Modern-Ice`（32px）**

从 `ful1e5/Bibata_Cursor` Release 下载 `Bibata-Modern-Ice.tar.xz` 解压到 `~/.icons/`（或 `~/.local/share/icons/`）。白边冰蓝质感在暗色壁纸和深色编辑器上非常跟手，设为 `cursor-size=32` 视觉体量刚好。

### 2.2 应用主题与 Dash to Dock 精调

三件套就位后，直接通过 `gsettings` 一次性切换主题、图标、光标和悬浮 Dock 形态：

```bash
# 启用暗色偏好与三件套
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'
gsettings set org.gnome.desktop.interface gtk-theme 'Fluent-round-Dark'
gsettings set org.gnome.desktop.interface icon-theme 'Colloid-Dark'
gsettings set org.gnome.desktop.interface cursor-theme 'Bibata-Modern-Ice'
gsettings set org.gnome.desktop.interface cursor-size 32

# 启用 User Themes 并应用 Shell 主题
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name 'Fluent-round-Dark'

# Dash to Dock 悬浮冷灰半透胶囊参数
DOCK="org.gnome.shell.extensions.dash-to-dock"
gsettings set $DOCK dock-position 'BOTTOM'
gsettings set $DOCK extend-height false
gsettings set $DOCK dash-max-icon-size 36
gsettings set $DOCK running-indicator-style 'DOTS'
gsettings set $DOCK transparency-mode 'FIXED'
gsettings set $DOCK custom-background-color true
gsettings set $DOCK background-color '#141720'
gsettings set $DOCK background-opacity 0.25
```

这里有三个小细节值得说明：
- `transparency-mode='FIXED'`：默认动态透明度会在窗口最大化时把 Dock 突然拉成实底，视觉上很跳戏；锁死为固定半透再叠加后文的 `Blur my Shell`，观感稳得多。
- `background-color='#141720'` + `background-opacity=0.25`：比纯黑多了一丝极克制的冷蓝灰底色，贴合夜晚海岛色调，又不会把底层壁纸压死。
- `extend-height=false` + `dash-max-icon-size=36` + `running-indicator-style='DOTS'`：底部居中悬浮胶囊 + 极简圆点指示器，给屏幕纵向留出更多代码区。

![Fluent-round-Dark 搭配 Colloid-Dark 经典天蓝文件夹实机效果](/img/ubuntu-gnome/01-colloid-dark-folders.webp)

---

## 三、零后台进程、零 CPU 的 GNOME 原生 XML 昼夜动态壁纸

很多人做昼夜动态壁纸会装第三方守护进程或写 `cron` 定时换图，其实 GNOME 的 `gnome-desktop` 底层原生就支持**时间轴 XML 壁纸**：由桌面合成器直接按系统时钟调度静态图与渐变过渡，**平时零常驻后台进程、零额外 CPU 占用**。

我们在 `~/Pictures/Wallpapers/Sunset/` 下放两张同场景冷暖壁纸：
- `sunset-calm-sea.jpg`：白天使用的暖色平静海面；
- `twilight-island-sea.jpg`：夜晚使用的蓝紫暮色海岛。

然后在同目录创建 `~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml`：

```xml
<background>
  <starttime>
    <year>2026</year>
    <month>01</month>
    <day>01</day>
    <hour>06</hour>
    <minute>00</minute>
    <second>00</second>
  </starttime>

  <!-- 06:00 - 17:30：白天暖色平静海面 (11.5h = 41400s) -->
  <static>
    <duration>41400.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</file>
  </static>

  <!-- 17:30 - 18:30：黄昏日落平滑过渡 (1h = 3600s) -->
  <transition type="overlay">
    <duration>3600.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</to>
  </transition>

  <!-- 18:30 - 05:30：夜晚蓝紫暮色海岛 (11h = 39600s) -->
  <static>
    <duration>39600.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</file>
  </static>

  <!-- 05:30 - 06:00：清晨破晓过渡回白天 (0.5h = 1800s) -->
  <transition type="overlay">
    <duration>1800.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</to>
  </transition>
</background>
```

{% note warning %}
**避坑提醒**：GNOME 的 XML 壁纸解析器**不支持 `~` 或 `$HOME` 展开**，`<file>` / `<from>` / `<to>` 中必须填绝对路径！复制上面模板后务必把 `/home/<user>/` 替换为你本机的 `$HOME`（例如执行 `sed -i "s|/home/<user>|$HOME|g" ~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml`）。
{% endnote %}

### 时间轴与 `<transition type="overlay">` 机制说明

这四段时长加起来正好构成严格的 24 小时闭环：`41400.0 + 3600.0 + 39600.0 + 1800.0 = 86400.0` 秒。
- `<starttime>` 定在过去某一天的 `06:00:00`，GNOME 会用当前时间减去起点再对 86400 取模，自动落入对应的时段。
- `<transition type="overlay">` 表示在过渡窗口期内，由合成器按已过时间比例线性混合 `<from>` 与 `<to>` 两张纹理——每天傍晚 17:30 到 18:30 写着写着代码，你会发觉窗外的海面不知不觉从暖金渐变成了深邃的暮色蓝紫。

应用到桌面时，务必同时设置 `picture-uri` 和 `picture-uri-dark`（在 `prefer-dark` 暗色模式下，GNOME 只读取 `picture-uri-dark`）：

```bash
XML_URI="file://$HOME/Pictures/Wallpapers/Sunset/sunset-dynamic.xml"
gsettings set org.gnome.desktop.background picture-uri "$XML_URI"
gsettings set org.gnome.desktop.background picture-uri-dark "$XML_URI"
gsettings set org.gnome.desktop.background picture-options 'zoom'
```

![GNOME 原生 XML 昼夜动态壁纸效果对比：白天暖色平静海面与夜晚蓝紫暮色海岛](/img/ubuntu-gnome/01-sunset-day-night.webp)

---

## 四、`Blur my Shell` 跨版本精准调校（22.04 v47 vs 24.04 v78）

毛玻璃的灵魂全在 **Blur my Shell**。先把顶栏（`panel`）、Dock（`dash-to-dock`）、概览（`overview`）、应用文件夹（`appfolder`）、锁屏（`lockscreen`）以及应用窗口（`applications`）的模糊全部打开。

### 为什么必须走白名单（`enable-all=false`）而排除浏览器？

开应用窗口模糊时，千万别顺手把「模糊全部窗口（`enable-all`）」打开。实测只要对所有窗口生效，Chrome / Firefox、看图工具、视频播放器全会被一起降透——白底文档透出暖色海面，暗场视频透出桌面图标，既伤眼又干扰色彩判断。

合理的工程边界是：**只对文件管理器、终端和系统工具类窗口开磨砂**，浏览器和 IDE 保持实底清晰显示。这是我双机长期验证后的精准白名单：

```bash
WHITELIST="['org.gnome.Nautilus', 'Org.gnome.Nautilus', 'Nemo', 'nemo', 'X-terminal-emulator', 'gnome-terminal-server', 'Gnome-terminal', 'Terminator', 'terminator', 'org.gnome.Settings', 'org.gnome.TextEditor', 'org.gnome.Tweaks', 'org.gnome.Calculator', 'org.gnome.Software', 'ExtensionManager', 'com.mattjakeman.ExtensionManager']"

BMS="/org/gnome/shell/extensions/blur-my-shell"
dconf write $BMS/panel/blur true
dconf write $BMS/dash-to-dock/blur true
dconf write $BMS/overview/blur true
dconf write $BMS/appfolder/blur true
dconf write $BMS/lockscreen/blur true

dconf write $BMS/applications/blur true
dconf write $BMS/applications/enable-all false
dconf write $BMS/applications/whitelist "$WHITELIST"
```

### 22.04（v47）与 24.04（v78）参数对照与差异原因

两个 Ubuntu LTS 版本对应的 `Blur my Shell` 跨了整整三十多个版本号，底层渲染管线与参数体感差异明显，不能直接抄同一套数值：

| 参数 / 机制 | Ubuntu 22.04（Blur my Shell v47） | Ubuntu 24.04（Blur my Shell v78） | 调校原因 |
| :--- | :--- | :--- | :--- |
| `applications/opacity` | `190`（约 74.5%） | `205`（约 80.4%） | v78 压暗了模糊底图亮度，窗口自身需提高不透明度维持文字对比度 |
| `brightness` | `1.0` | `pipeline_default` 设为 `0.6` | v47 靠窗口深色底色自带压暗；v78 引入可复用渲染管线，压暗底图后更有磨砂纵深感 |
| `sigma`（模糊半径） | `30` | `30` | 30px 刚好抹平壁纸高频细节，只留柔和光影色块 |
| `hacks-level` | **`3`**（关闭局部裁剪重绘） | 默认 | GNOME 42 + X11 + NVIDIA 开启应用模糊时彻底根除竖条伪影与残影（`gnome-shell#2857`）；轻薄本按需用 `2` |
| `dynamic-opacity` | — | `false`（关闭） | 关闭后窗口聚焦/失焦切换时不再闪烁跳变透明度 |

快速写入对应版本的 `applications` 核心参数：

```bash
# --- Ubuntu 22.04 (Blur my Shell v47) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 190
dconf write /org/gnome/shell/extensions/blur-my-shell/brightness 1.0
dconf write /org/gnome/shell/extensions/blur-my-shell/sigma 30
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 3

# --- Ubuntu 24.04 (Blur my Shell v78) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 205
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/dynamic-opacity false
# v78 的 sigma=30 与 brightness=0.6 位于 Extension Manager -> Blur my Shell -> Pipelines -> pipeline_default
```

{% note info %}
**为什么 22.04（GNOME 42 X11 + NVIDIA）推荐直接设为 `hacks-level = 3`？** 在 `Blur my Shell` v47 中，`hacks-level=1/2` 只是用 `PaintSignals` 每隔 3 帧补刷一次，并未关闭 Mutter/Clutter 的局部裁剪重绘（上游 `gnome-shell#2857`），且新开模糊窗口时还会清掉旧窗口的补刷信号，因此在输入法候选框横向移动、终端光标闪烁等局部刷新场景下，窗口背后仍可能定格出垂直模糊竖条；`hacks-level=3` 会直接设置 `Clutter.DrawDebugFlag.DISABLE_CLIPPED_REDRAWS`，从合成器底层彻底关闭局部裁剪重绘，在**保留全部动态毛玻璃效果**的前提下根除伪影。

**按硬件选型**：独显台式机直接用 `hacks-level=3`，额外开销很低且最干净；轻薄本或续航敏感用户若想保留 clipped redraws 省电，可保持 `hacks-level=2`，同时把高频局部刷新的终端移出 `applications` 模糊白名单（改用终端自带半透明或深色底图），顶栏按需开启静态模糊（`panel/static-blur=true`）。
{% endnote %}

### 22.04 v47 实测小修补：`blur-actor` 命名一致性

在 Ubuntu 22.04 + `Blur my Shell` v47 上实测应用窗口模糊时，还顺手摸到一个藏在扩展源码里的细节：定位到 `~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js`，查看 `set_window_opacity()` 的实现逻辑，它通过判断 `child.name !== "blur-actor"` 来跳过模糊背景层，确保只给窗口主体降透明度而不把底层的模糊效果层一起降淡。

如果在你当前安装的 v47 副本中，创建模糊层的 `new Clutter.Actor({ ... })` 没有显式声明 `name: "blur-actor"`（或名称与判断条件不一致），窗口降透时会把模糊层本身也一并削弱，导致毛玻璃发虚。核对并补齐一致的命名即可：

```javascript
// ~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js
// 确保创建模糊容器时与 set_window_opacity() 中的过滤名严格一致
let blur_actor = new Clutter.Actor({
    name: "blur-actor",
    // ...保留原有属性
});

// set_window_opacity() 内通过 child.name !== "blur-actor" 保护模糊层不被错误降透
```

改完后在 X11 会话下按 `Alt + F2` 输入 `r` 回车热重启 GNOME Shell 即可生效（注意后续在 Extension Manager 升级扩展后需复查该处）。

---

## 五、硬核排坑：单栏 Nautilus 与双栏 Nemo 毛玻璃透明度不一致

视觉框架搭好后，立刻遇到了整个美化流程里最有意思、也最反直觉的一个坑。

### 5.1 现象

我日常同时用两个文件管理器：系统自带的单栏 **Nautilus** 用来快速浏览目录，双栏 **Nemo**（按 `F3` 一键双窗格）用来跨目录整理文件。结果配完 `Blur my Shell` 后把俩窗口并排摆在日落海面壁纸上，割裂感瞬间拉满：

- **Nemo** 呈现出沉稳通透的深炭灰磨砂，文字清晰；
- **Nautilus** 在 22.04 上一开始甚至**完全没有毛玻璃**；好不容易让它吃上模糊以后，无论 22.04 还是 24.04，Nautilus 窗口都比旁边的 Nemo **明显更透、偏白发灰**，壁纸上的暖色反光几乎直穿整个文件列表。

### 5.2 诊断工具实操：用数据说话

先别盲猜 CSS，拿三个 X11 底层工具直接看真相：

```bash
# 1. 分别点击 Nautilus 和 Nemo 窗口，读取 X11 WM_CLASS（注意第二段 res_class）
xprop WM_CLASS

# 2. 分别点击两个窗口，查看 X11 颜色深度（24-bit 实底 vs 32-bit ARGB 透明通道）
xwininfo | grep -E "Window id:|Depth:"
```

两台机器的实测输出直接露出了端倪：

```text
# Ubuntu 22.04 (GTK3 Nautilus 42 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "Org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24

# Ubuntu 24.04 (GTK4 Nautilus 46 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24
```

为了把“肉眼感觉偏白发灰”定量化，我还通过 `libX11` 的 `XGetImage` 在同一张日落壁纸的同一块屏幕坐标上做了两组采样：一方面读取 Root 窗口合成后的最终屏幕像素 `RGB`（量化肉眼看到的亮度与色偏），另一方面直接读取目标窗口自身 Pixmap 的 `ARGB` 像素（提取高 8 位 Alpha 通道，判断窗口本体是不是在进毛玻璃之前就已经半透了）——两个叠加在一起的根因瞬间水落石出。

### 5.3 双重根因剖析

1. **根因 A（白名单大小写敏感）**：
   `Blur my Shell` 在匹配应用白名单时，取的是 X11 `WM_CLASS` 的第二段 `res_class`，并且**严格区分大小写**。Ubuntu 22.04 的 GTK3 版 Nautilus 42 的 `res_class` 是大写 `O` 开头的 **`Org.gnome.Nautilus`**，直到 24.04 的 GTK4 版 Nautilus 46 才统一为小写的 **`org.gnome.Nautilus`**。只写小写时，22.04 的 Nautilus 根本没命中白名单。
2. **根因 B（Depth 24 vs Depth 32 导致“双重半透叠加”）**：
   Nemo 使用 `Depth: 24` 视觉深度，自身没有 Alpha 透明通道，绘制出来的就是 100% 不透明实底，交由 `Blur my Shell` 统一执行**单层**半透与模糊；
   而 Nautilus 是 `Depth: 32` 的 ARGB 窗口（原生支持窗口级半透明），偏偏 `Fluent-round-Dark` 主题在 GTK3 和 GTK4 样式表里都给 `.nautilus-window` 叠了 `rgba(..., 0.5)` 半透背景。于是 Nautilus 实际经历了**主题半透 × 扩展降透**的双重衰减，最终有效不透明度腰斩，壁纸亮部大片透穿，画面自然偏白发灰。

用一张渲染链路对比图可以一眼看清差异与修复思路：

{% mermaid %}
flowchart LR
    subgraph NEMO["Nemo 正常链路 (Depth: 24)"]
        N1["Depth 24 不透明实底"] --> N2["Blur my Shell 单层降透 + 模糊"] --> N3["沉稳深色磨砂效果"]
    end

    subgraph BEFORE["修复前 Nautilus (Depth: 32 ARGB)"]
        B1["Depth 32 ARGB + Fluent 主题 rgba(..., 0.5)"] --> B2["Blur my Shell 二次降透 + 模糊"] --> B3["双重半透叠加: 偏白发灰壁纸直穿"]
    end

    subgraph AFTER["修复后 Nautilus (CSS 实底覆写)"]
        A1["Depth 32 ARGB + GTK CSS 实底 Alpha 255"] --> A2["Blur my Shell 单层降透 + 模糊"] --> A3["与 Nemo 透明度视觉完全统一"]
    end
{% endmermaid %}

### 5.4 完整修复方案

治本的思路非常干净：**白名单同时兼容大小写，同时在用户级 GTK CSS 中把 Nautilus 自身的半透底色改回不透明深色实底**，让它的所有透明感只由 `Blur my Shell` 这一层统一掌管。

#### 第 1 步：白名单双写大小写

确保第四章写入的 `whitelist` 同时包含 `'Org.gnome.Nautilus'` 和 `'org.gnome.Nautilus'`（前面给出的白名单命令已经双写，直接复用即可）。

#### 第 2 步（Ubuntu 22.04 / GTK3）：写入 `~/.config/gtk-3.0/gtk.css`

将下面这段实测验证过的覆写规则写入 `~/.config/gtk-3.0/gtk.css`（注意保留 `:not(:hover):not(:active):not(:selected)` 伪类，避免覆盖鼠标悬停和文件选中高亮）：

```css
.nautilus-window.background.csd,
.nautilus-window.background.csd.unified {
  background-color: #303030;
}

.nautilus-window.background.csd headerbar.titlebar,
.nautilus-window.background.csd.unified headerbar.titlebar {
  background-color: #202020;
}

.nautilus-window.background.csd headerbar.titlebar:backdrop,
.nautilus-window.background.csd.unified headerbar.titlebar:backdrop {
  background-color: #2c2c2c;
}

.nautilus-window.background.csd placessidebar.sidebar,
.nautilus-window.background.csd.unified placessidebar.sidebar {
  background-color: #303030;
}

.nautilus-window.background.csd notebook > stack,
.nautilus-window.background.csd .nautilus-list-view,
.nautilus-window.background.csd .nautilus-canvas-view,
.nautilus-window.background.csd .nautilus-list-view treeview.view:not(:hover):not(:active):not(:selected),
.nautilus-window.background.csd notebook scrolledwindow > .view:not(:selected):not(:hover):not(:checked) {
  background-color: #2b2b2b;
}
```

#### 第 3 步（Ubuntu 24.04 / GTK4）：无损包装 `~/.config/gtk-4.0/gtk.css`

Ubuntu 24.04 的 Nautilus 46 基于 GTK4 / libadwaita，装完 `Fluent-round-Dark` 后 `~/.config/gtk-4.0/gtk.css` 通常是指向 `~/.themes/Fluent-round-Dark/gtk-4.0/gtk.css` 的软链接。**千万不要直接往软链接里追加内容**，否则会直接改动主题源文件，以后更新或切换主题极易踩坑。

正确姿势是先备份软链接，再改用常规文件通过 `@import` 包装原主题 CSS，在末尾覆写 `.nautilus-window` 各区域为不透明实底：

```bash
# 先备份原软链接（若是软链则移走原链接，不动主题目录里的本体）
if [ -L "$HOME/.config/gtk-4.0/gtk.css" ]; then
  cp -P "$HOME/.config/gtk-4.0/gtk.css" "$HOME/.config/gtk-4.0/gtk.css.symlink.bak"
  rm "$HOME/.config/gtk-4.0/gtk.css"
fi
```

然后写入 `~/.config/gtk-4.0/gtk.css`（同样注意 CSS `@import url()` 不支持 `~`，请将 `/home/<user>` 替换为实际家目录路径）：

```css
@import url("file:///home/<user>/.themes/Fluent-round-Dark/gtk-4.0/gtk.css");

/* 覆写 Nautilus 46 半透底色为不透明实底，消除与 Blur my Shell 的双重透明叠加 */
window.nautilus-window,
window.nautilus-window.background {
  background-color: #303030;
}

window.nautilus-window headerbar {
  background-color: #202020;
}

window.nautilus-window headerbar:backdrop {
  background-color: #2c2c2c;
}

window.nautilus-window .navigation-sidebar,
window.nautilus-window .sidebar-pane {
  background-color: #303030;
}

window.nautilus-window .nautilus-list-view,
window.nautilus-window .nautilus-grid-view,
window.nautilus-window .view:not(:selected):not(:hover):not(:active) {
  background-color: #2b2b2b;
}
```

#### 第 4 步：彻底退出并重启 Nautilus

Nautilus 默认常驻后台，单点右上角关闭按钮并不会重新加载 GTK CSS，必须用 `-q` 退出后台实例后再重新打开：

```bash
nautilus -q
```

### 5.5 定量验收：X11 `XGetImage` 采样对比

重启 `nautilus -q` 后，把 Nautilus 和 Nemo 重新摆到同一款日落壁纸的同一区域，再次使用 X11 `XGetImage` 采集背景 RGB 与窗口 ARGB Alpha 值：

| 测试机器 | 观测项 | 修复前 | 修复后 | 对照基准（Nemo） |
| :--- | :--- | :--- | :--- | :--- |
| Ubuntu 22.04 | 同坐标日落壁纸下窗口列表背景 RGB | `RGB(241, 185, 158)`（异常偏白泛暖） | **`RGB(90, 77, 71)`** | `RGB(91, 78, 70)`（三通道差值 ≤ 1） |
| Ubuntu 24.04 | Nautilus 窗口本体 ARGB Alpha 通道 | `130` / `192`（主题自带半透） | **`255`**（纯实底，交由毛玻璃单层渲染） | Depth 24 实底 + 单层毛玻璃 |

从 `RGB(241, 185, 158)` 收敛到 `RGB(90, 77, 71)`，与 Nemo 的 `RGB(91, 78, 70)` 几乎重合——肉眼并排看过去，两个文件管理器终于像是同一套设计系统长出来的亲兄弟。

![修复后同一日落海岛壁纸下 Nemo（左）与 Nautilus（右）同屏毛玻璃透明度统一实拍](/img/ubuntu-gnome/01-nautilus-vs-nemo-before-after.webp)

---

## 六、本篇一键回滚与下一篇预告

如果某一步调校后想完整退回改动前的状态，直接运行第一章生成的备份恢复脚本即可：

```bash
# 将 <timestamp> 替换为实际生成的备份时间戳目录
~/.local/share/desktop-theme-backup-<timestamp>/restore.sh
nautilus -q
```

到这里，Ubuntu 22.04 / 24.04 双机的暗色磨砂玻璃骨架、日落昼夜动态壁纸与双文件管理器一致性已经全部落稳。不过当你打开终端和浏览器准备开始写代码时，下一个高频痛点马上就会冒头：**中文字体发虚、中英等宽对齐错位、系统配置抢优先级导致 `fonts.conf` 不生效，甚至在 Chrome 地址栏按 `Ctrl+C` 复制失败**。

下一篇我们直接攻克整套字体渲染、`fontconfig` 强绑定、`fcitx5` 暗色皮肤与快捷键冲突排坑：[Ubuntu GNOME 字体、fontconfig 强绑定、fcitx5 输入法与快捷键排坑实战](/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)。

---

## 系列导航

| 序号 | 篇目 | 说明 |
| :---: | :--- | :--- |
| `#0` | [Ubuntu 开发工作站搭建实战 · 目录](/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 专栏总目录、双机基线与全链路架构图 |
| `#1` | [Ubuntu 22.04 GNOME 桌面环境配置指南](/2026/04/02/linux-tools/gnome-setup/) | 基础起步：GNOME 扩展安装、窗口习惯与 X11/Wayland 选型 |
| `#2` | **Ubuntu GNOME 暗色磨砂玻璃桌面框架与双文件管理器透明度统一排坑（22.04 / 24.04）** | **当前篇**：主题三件套、原生 XML 昼夜壁纸、Blur my Shell 与 Nautilus/Nemo 排坑 |
| `#3` | [Ubuntu 字体渲染、fontconfig 强绑定、fcitx5 美化与快捷键排坑实录](/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd、强绑定与输入法排坑 |
| `#4` | [告别跨框架割裂：终端 CLI 套件、Qt5、VS Code/Cursor 与 Chrome 暗色一体化](/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch、qt5ct、编辑器与 Chrome 一体化脚本 |
| `#5` | [从电源键到锁屏全链路闭环：GRUB、Plymouth、GDM 无损美化与一键回滚](/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | 开机菜单、登录界面无损挂载、锁屏一致与全局回滚矩阵 |
| `#6` | [Ubuntu vimplus 安装配置指南](/2026/04/01/linux-tools/vimplus-setup/) | 终端开发套件：vimplus + coc.nvim + clangd 与 Markdown 预览 |
| `#7` | [不迁 Neovim：零侵入把经典 Vim 9 + vimplus 改造成现代暗色毛玻璃编辑器](/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透底、圆角实底浮窗、胶囊状态栏与大文件防卡死 |
| `#8` | [Ubuntu 常用开发软件全链路美化与效率对齐：VS Code / Cursor / tmux / Git Delta / fzf / Typora 一站式实战](/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 精修、零插件 tmux 胶囊状态栏、delta/fzf/fd/zoxide 效率链与 Typora/Guake/gedit 收口 |
