---
title: 从电源键到锁屏全链路闭环：GRUB、Plymouth、GDM 无损美化与一键回滚
date: 2026-12-03 18:40:00
updated: 2026-12-03 22:05:00
tags:
  - Linux 环境
categories:
  - Linux 工具
series: ubuntu-gnome
series_index: 5
description: 完成从开机到锁屏的最后一块拼图：GRUB Tela 日落主题与 progressive JPEG 渲染排坑、Plymouth bgrt 暗黑启动、GDM update-alternatives 无损改造、Bash trap RETURN 脚本排坑、锁屏衔接与全局一键回滚矩阵。
cover: /img/ubuntu-gnome/04-boot-loop-cover.webp
---

前三篇把登录后 99% 的桌面体验都打磨妥了：桌面毛玻璃、双文件管理器一致性、中英混排字体与输入法、终端/Qt5/编辑器/Chrome 全部统一到了同一套暗色磨砂视觉基座上。但只要一重启电脑或随手按下 `Super+L` 锁屏，割裂感立刻扑面而来——纯黑字符界面的 GRUB 菜单、突兀的默认开机画面、一成不变的 Ubuntu 紫红 GDM 登录框，以及没有模糊衔接的生硬锁屏。

如果说用户态美化改坏了最多切个主题或还原 `~/.config`，那么动到引导层和显示管理器就完全是另一回事了：改错配置可能直接卡在黑屏或进不了图形登录界面。因此本篇作为全系列终章，先立下一条系统级改造的最高铁律——**绝不暴力覆盖任何系统包受管原文件，每一环改动都必须走官方扩展通道或独立路径，并且全部封装 `--restore` 一键回滚至出厂态**。

<!-- more -->

---

## 全链路启动与回滚架构

从按下电源键到日常锁屏解锁，Linux 桌面会依次经过 **GRUB 引导菜单 → Plymouth 内核启动画面 → GDM 系统登录界面 → GNOME 用户桌面 → 用户态锁屏** 五个阶段。

为了让视觉一路延续同源的蓝紫日落海岛暗色氛围、同时把系统风险降到最低，全链路采用「正向分层叠加 + 独立入口随时回滚」的架构：

{% mermaid %}
flowchart LR
    G["GRUB (Tela Sunset)"] --> P["Plymouth (bgrt 暗黑启动)"]
    P --> GDM["GDM (update-alternatives 独立 gresource)"]
    GDM --> D["GNOME Desktop (Fluent + Blur)"]
    D --> L["Lockscreen (unlockDialogBackground)"]
    L --> D

    RB1["回滚入口: apply-boot-theme.sh --restore"] -.-> G
    RB1 -.-> P
    RB2["回滚入口: apply-gdm-theme.sh --restore"] -.-> GDM
    RB3["回滚入口: restore.sh 与 dconf reset"] -.-> D
    RB3 -.-> L
{% endmermaid %}

可以看到，每一层的边界都非常清晰：
- **引导层（GRUB + Plymouth）**：由 `apply-boot-theme.sh` 统一接管，改前保留出厂备份，支持 `--keep-plymouth` 保留原动画以及 `--restore` 完整复原；
- **系统登录层（GDM）**：编译独立的 `.gresource` 文件并放在 `/usr/local/share/gnome-shell/`，通过 Ubuntu 原生 `update-alternatives` 机制挂载，不动系统包原文件一分一毫；
- **用户会话层（桌面 + 锁屏）**：全在 `$HOME` 和用户 `dconf` 中生效，通过第 1 篇建立的 `restore.sh` 与 `dconf` 备份即可秒级还原。

下面逐环拆解实操步骤和实测踩坑。

---

## 第一环：GRUB 启动菜单美化与 Progressive JPEG 渲染大坑

### 1. 选型与目录隔离

GRUB 主题选用与前文 `Fluent`、`Colloid` 同作者的 `vinceliuice/grub2-themes` 中的 **Tela（1080p）**，简洁的居中列表 + 扁平系统图标非常克制。为了避免和系统默认目录混在一起，直接将其部署到独立的 `/boot/grub/themes/tela-sunset/`，再把背景图替换成我们桌面同源的日落海岛夜色图 `twilight-island-sea.jpg`。

```bash
git clone --depth=1 https://github.com/vinceliuice/grub2-themes.git /tmp/grub2-themes
sudo mkdir -p /boot/grub/themes/tela-sunset
sudo cp -r /tmp/grub2-themes/common/* /boot/grub/themes/tela-sunset/
sudo cp -r /tmp/grub2-themes/config/theme-1080p.txt /boot/grub/themes/tela-sunset/theme.txt
sudo cp -r /tmp/grub2-themes/assets/assets-color/icons-1080p /boot/grub/themes/tela-sunset/icons
sudo cp -r /tmp/grub2-themes/assets/assets-select/select-1080p/* /boot/grub/themes/tela-sunset/
```

### 2. 必踩大坑：为什么直接塞原图给 GRUB 会黑屏？

直接把 `~/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg` 复制成 `/boot/grub/themes/tela-sunset/background.jpg` 看似最省事，实测却直接踩坑：

1. **原图体积高达 11 MB**：GRUB 运行在内核尚未接管硬件加速的引导阶段，纯 CPU 单线程软解 11 MB 高分辨率大图不仅拖慢菜单弹出速度，还容易触发显存帧缓冲压力；
2. **更致命的根因——Progressive JPEG（渐进式编码）**：很多高清摄影壁纸为了网页加载体验采用的是渐进式 JPEG（`SOF2` 帧头，多轮扫描渲染）。而 GRUB 内置的极简图片解码器（`jpeg` 模块）只可靠支持标准基线编码 **Baseline JPEG（`SOF0`）**，遇到 progressive JPEG 时经常直接解码失败，结果就是菜单文字悬在纯黑背景上，甚至连主题背景整块丢失。

可以用 `file` 命令一眼验明正身：

```bash
file ~/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg
# 若输出包含 "progressive"，直接扔给 GRUB 就大概率黑屏
```

### 3. Python Pillow 预处理：裁切 + 压暗 + 强制 Baseline 输出

最稳妥的做法是用 Python 的 Pillow（`PIL`）对壁纸做三步标准化预处理：
- **等比居中裁切至 `1920x1080`**：和 `GRUB_GFXMODE=1920x1080` 严丝合缝，避免 GRUB 引导期再做低质量缩放；
- **轻微压暗至 `0.78` 倍亮度**：通过 `ImageEnhance.Brightness(...).enhance(0.78)` 压低高光，既保留暮色海岛的冷暖层次，又让 GRUB 白色启动项文字清晰不刺眼；
- **强制 `progressive=False` 输出 Baseline JPEG**：实测原图从 **11 MB** 直接收敛到约 **246 KB**，冷启动瞬间秒出图。

```python
#!/usr/bin/env python3
"""将高清壁纸预处理为 GRUB 安全可读的 1080p Baseline JPEG。"""
import sys
from pathlib import Path
from PIL import Image, ImageEnhance, ImageOps

def prepare_grub_background(src: str, dst: str, size=(1920, 1080), brightness=0.78):
    with Image.open(src) as img:
        img = img.convert("RGB")
        resample = getattr(Image, "Resampling", Image).LANCZOS
        fitted = ImageOps.fit(img, size, method=resample, centering=(0.5, 0.5))
        darkened = ImageEnhance.Brightness(fitted).enhance(brightness)
        Path(dst).parent.mkdir(parents=True, exist_ok=True)
        darkened.save(
            dst,
            format="JPEG",
            quality=88,
            optimize=True,
            progressive=False,      # 关键：强制 Baseline JPEG，避免 GRUB 解码黑屏
            subsampling="4:2:0",
        )

if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("用法: prepare_grub_bg.py <源壁纸> <输出路径>")
    prepare_grub_background(sys.argv[1], sys.argv[2])
```

转换完成后顺手核验编码格式和体积：

```bash
file /boot/grub/themes/tela-sunset/background.jpg
ls -lh /boot/grub/themes/tela-sunset/background.jpg
```

看到 `baseline` 字样且文件大小在 **246 KB** 左右，才算真正过关。

### 4. `/etc/default/grub` 实测配置

接下来在 `/etc/default/grub` 中确认以下 4 个核心参数（避免 Ubuntu 单系统默认把菜单藏起来，同时锁定 1080p 图形帧缓冲分辨率）：

```ini
GRUB_TIMEOUT_STYLE=menu
GRUB_TIMEOUT=3
GRUB_GFXMODE=1920x1080
GRUB_THEME="/boot/grub/themes/tela-sunset/theme.txt"
```

保存后必须执行 `sudo update-grub` 重新生成 `/boot/grub/grub.cfg` 才会生效。

![GRUB Tela 1080p 日落海岛主题效果（基于本机 /boot/grub/themes/tela-sunset/ 真实资产与布局还原）](/img/ubuntu-gnome/04-grub-tela-sunset.webp)

---

## 第二环：Plymouth 极简暗黑开机动画 & `apply-boot-theme.sh`

GRUB 倒计时结束进入内核初始化阶段后，接管屏幕的是 **Plymouth**（Linux 启动期的图形缓冲动画服务）。

与其折腾各种花哨、动辄卡帧的第三方开机动画，实测最耐看且最零侵入的方案其实是系统自带的 **`bgrt`** 主题——它直接读取主板 UEFI ACPI BGRT（Boot Graphics Resource Table）里的厂商 Logo，下方只保留一个极简暗色旋转加载圈，纯黑底色与上下游的暗色 GRUB、暗色 GDM 衔接非常自然。

手动切换的核心只有两条命令：

```bash
sudo update-alternatives --set default.plymouth /usr/share/plymouth/themes/bgrt/bgrt.plymouth
sudo update-initramfs -u
```

为了把 GRUB 壁纸处理、`/etc/default/grub` 幂等改写、Plymouth 切换以及备份回滚彻底工程化，我们把这一整套动作封装成 `apply-boot-theme.sh`：
- **首次执行自动快照**：将原 `/etc/default/grub` 和原 `default.plymouth` 目标路径记录到 `/var/backups/ubuntu-gnome-boot-theme/`，重复执行不会冲掉最初的出厂快照；
- **`--keep-plymouth` 开关**：如果你更偏爱原本的开机动画，或是在没有 UEFI BGRT Logo 的环境运行，传此参数即可只美化 GRUB 不碰 initramfs；
- **`--restore` 一键回滚**：还原 `/etc/default/grub`、清理自定义主题目录、恢复原始 Plymouth 备选项，并自动重跑 `update-grub` 与 `update-initramfs -u`。

<details>
<summary>展开查看完整 apply-boot-theme.sh（含 --keep-plymouth 与 --restore）</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/var/backups/ubuntu-gnome-boot-theme"
GRUB_DEFAULT="/etc/default/grub"
THEME_DIR="/boot/grub/themes/tela-sunset"
BGRT_PLYMOUTH="/usr/share/plymouth/themes/bgrt/bgrt.plymouth"

KEEP_PLYMOUTH=false
RESTORE_MODE=false
WALLPAPER=""
THEME_SRC=""

usage() {
  cat <<'EOF'
用法:
  sudo ./apply-boot-theme.sh --wallpaper <壁纸路径> --theme-src <tela主题目录> [--keep-plymouth]
  sudo ./apply-boot-theme.sh --restore

参数:
  --wallpaper <path>   源日落壁纸路径（自动压暗并转为 1080p baseline JPEG）
  --theme-src <dir>    已准备好的 Tela 1080p 主题目录（含 theme.txt、icons/ 等）
  --keep-plymouth      仅配置 GRUB，不修改当前 Plymouth 开机动画
  --restore            一键回滚 GRUB 与 Plymouth 至修改前状态
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "错误：请使用 sudo 运行本脚本。" >&2
    exit 1
  fi
}

upsert_grub_kv() {
  local key="$1"
  local value="$2"
  if grep -qE "^#?${key}=" "${GRUB_DEFAULT}"; then
    sed -i -E "s|^#?${key}=.*|${key}=${value}|" "${GRUB_DEFAULT}"
  else
    printf '\n%s=%s\n' "${key}" "${value}" >> "${GRUB_DEFAULT}"
  fi
}

backup_state_once() {
  mkdir -p "${BACKUP_DIR}"
  if [[ ! -f "${BACKUP_DIR}/grub.orig" ]]; then
    cp -a "${GRUB_DEFAULT}" "${BACKUP_DIR}/grub.orig"
  fi
  if [[ ! -f "${BACKUP_DIR}/plymouth.orig" ]]; then
    if [[ -e /etc/alternatives/default.plymouth ]]; then
      readlink -f /etc/alternatives/default.plymouth > "${BACKUP_DIR}/plymouth.orig"
    else
      : > "${BACKUP_DIR}/plymouth.orig"
    fi
  fi
}

prepare_baseline_jpeg() {
  local src="$1"
  local dst="$2"
  python3 - "$src" "$dst" <<'PY'
import sys
from PIL import Image, ImageEnhance, ImageOps

src, dst = sys.argv[1], sys.argv[2]
with Image.open(src) as img:
    img = img.convert("RGB")
    resample = getattr(Image, "Resampling", Image).LANCZOS
    fitted = ImageOps.fit(img, (1920, 1080), method=resample, centering=(0.5, 0.5))
    darkened = ImageEnhance.Brightness(fitted).enhance(0.78)
    darkened.save(
        dst,
        format="JPEG",
        quality=88,
        optimize=True,
        progressive=False,
        subsampling="4:2:0",
    )
PY
}

do_restore() {
  if [[ ! -f "${BACKUP_DIR}/grub.orig" ]]; then
    echo "未找到备份文件 ${BACKUP_DIR}/grub.orig，跳过 GRUB 恢复。" >&2
  else
    cp -a "${BACKUP_DIR}/grub.orig" "${GRUB_DEFAULT}"
    rm -rf "${THEME_DIR}"
    update-grub
    echo "[OK] GRUB 已恢复至备份状态。"
  fi

  if [[ -f "${BACKUP_DIR}/plymouth.orig" ]]; then
    local orig_plymouth
    orig_plymouth="$(cat "${BACKUP_DIR}/plymouth.orig")"
    if [[ -n "${orig_plymouth}" && -f "${orig_plymouth}" ]]; then
      update-alternatives --set default.plymouth "${orig_plymouth}"
    else
      update-alternatives --auto default.plymouth || true
    fi
    update-initramfs -u
    echo "[OK] Plymouth 与 initramfs 已恢复。"
  fi
}

do_apply() {
  if [[ -z "${WALLPAPER}" || ! -f "${WALLPAPER}" ]]; then
    echo "错误：请通过 --wallpaper 指定有效的壁纸文件。" >&2
    exit 1
  fi
  if [[ -z "${THEME_SRC}" || ! -f "${THEME_SRC}/theme.txt" ]]; then
    echo "错误：请通过 --theme-src 指定包含 theme.txt 的 Tela 主题目录。" >&2
    exit 1
  fi

  backup_state_once

  rm -rf "${THEME_DIR}"
  mkdir -p "${THEME_DIR}"
  cp -r "${THEME_SRC}/." "${THEME_DIR}/"

  prepare_baseline_jpeg "${WALLPAPER}" "${THEME_DIR}/background.jpg"
  chmod 0644 "${THEME_DIR}/background.jpg"

  upsert_grub_kv "GRUB_TIMEOUT_STYLE" "menu"
  upsert_grub_kv "GRUB_TIMEOUT" "3"
  upsert_grub_kv "GRUB_GFXMODE" "1920x1080"
  upsert_grub_kv "GRUB_THEME" "\"${THEME_DIR}/theme.txt\""

  update-grub
  echo "[OK] GRUB Tela Sunset 主题已生效："
  file "${THEME_DIR}/background.jpg"

  if [[ "${KEEP_PLYMOUTH}" == "false" ]]; then
    if [[ -f "${BGRT_PLYMOUTH}" ]]; then
      update-alternatives --set default.plymouth "${BGRT_PLYMOUTH}"
      update-initramfs -u
      echo "[OK] Plymouth 已切换为极简暗黑 bgrt 并更新 initramfs。"
    else
      echo "提示：未检测到 ${BGRT_PLYMOUTH}，保留当前 Plymouth 主题。"
    fi
  else
    echo "[SKIP] 已指定 --keep-plymouth，保留原开机动画。"
  fi
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --wallpaper)
      WALLPAPER="${2:-}"
      shift 2
      ;;
    --theme-src)
      THEME_SRC="${2:-}"
      shift 2
      ;;
    --keep-plymouth)
      KEEP_PLYMOUTH=true
      shift
      ;;
    --restore)
      RESTORE_MODE=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "未知参数: $1" >&2
      usage
      exit 1
      ;;
  esac
done

require_root
if [[ "${RESTORE_MODE}" == "true" ]]; then
  do_restore
else
  do_apply
fi
```

</details>

---

## 第三环：GDM 登录界面无损改造（`update-alternatives` + 权限隔离）

### 1. 核心铁律：为什么绝不覆盖系统包里的 `.gresource`？

网上很多旧教程教你美化 Ubuntu 登录界面，一上来就是：

```bash
# ❌ 反面教材：千万别这么干！
sudo cp custom.gresource /usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource
```

这种暴力覆盖存在两个致命隐患：
1. **升级即失忆**：`/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource` 归系统包 `yaru-theme-gnome-shell` 管理，下一次日常 `apt upgrade` 就会静默把它冲回原厂紫红；
2. **改错即黑屏**：一旦你编进去的 CSS 语法出错或资源清单漏了某个图标，GDM 进程启动失败就只能切 TTY 靠重新安装 deb 包救火。

实际上，Ubuntu 早就为 GDM 预留了标准的 **`update-alternatives`** 切换通道（目标链接 `/usr/share/gnome-shell/gdm-theme.gresource`）。我们可以把定制后的主题编译成完全独立的 `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`，给它分配高于系统默认项的优先级。想回滚时，一条 `update-alternatives --remove` 瞬间退回原厂 Yaru，零残留、不怕升级覆盖。

### 2. 无损改造三步法

#### 第一步：解包原 Yaru 资源、注入样式并独立编译

GDM 样式被打包在二进制的 GResource（GLib 二进制资源归档文件）中。我们用系统自带的 `gresource` 工具先把原版 `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource` 完整解包到临时目录，放入处理好的日落海岛图 `gdm-sunset-bg.jpg`，并在样式表末尾追加 `#lockDialogGroup` 与 `.login-dialog` 磨砂暗色规则：

```css
/* 追加至解包后的 GDM 主题样式表末尾 */
#lockDialogGroup {
  background: #141720 url(resource:///org/gnome/shell/theme/gdm-sunset-bg.jpg);
  background-repeat: no-repeat;
  background-size: cover;
  background-position: center;
}

.login-dialog {
  background-color: rgba(20, 23, 32, 0.42);
}

.login-dialog .login-dialog-user-list-view,
.login-dialog .login-dialog-prompt-layout {
  background-color: rgba(24, 28, 38, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  padding: 20px 24px;
}

.login-dialog StEntry {
  background-color: rgba(16, 19, 27, 0.85);
  border: 1px solid rgba(153, 193, 241, 0.35);
  border-radius: 10px;
}
```

随后自动生成包含所有原文件与 `gdm-sunset-bg.jpg` 的 `.gresource.xml` 清单，用 `glib-compile-resources`（属于 `libglib2.0-dev-bin`）编译为独立目标文件 `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`。

#### 第二步：通过 `update-alternatives` 挂载并验收

将编译产物注册为 `gdm-theme.gresource` 的高优先级候选项（优先级 **`50`**，高于 Yaru 的 **`15`** 与默认 GNOME Shell 主题的 **`10`**）：

```bash
sudo update-alternatives --install \
  /usr/share/gnome-shell/gdm-theme.gresource \
  gdm-theme.gresource \
  /usr/local/share/gnome-shell/gdm-sunset-theme.gresource 50
```

立刻用 `--display` 核验挂载链路：

```bash
update-alternatives --display gdm-theme.gresource
```

实测验收输出应如下（明确看到自动模式指向 `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`，同时原厂 `15` 和 `10` 完好保留）：

```text
gdm-theme.gresource - 自动模式
  最佳链接版本为 /usr/local/share/gnome-shell/gdm-sunset-theme.gresource。
 链接目前指向 /usr/local/share/gnome-shell/gdm-sunset-theme.gresource
  链接 gdm-theme.gresource 指向 /usr/share/gnome-shell/gdm-theme.gresource
/usr/local/share/gnome-shell/gdm-sunset-theme.gresource - 优先级 50
/usr/share/gnome-shell/gnome-shell-theme.gresource - 优先级 10
/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource - 优先级 15
```

#### 第三步：权限隔离处理 + GDM 独立 dconf 数据库

做完 `.gresource` 之后，很多人会发现登录界面的光标变回了默认大黑箭头、字体也没有变成 `Inter`。原因在于 **Linux 权限隔离**：GDM 运行在独立的受限系统用户 `gdm` 下，而 Ubuntu 默认将普通用户家目录 `/home/<user>` 权限收紧为 `750`，`gdm` 进程根本无权读取 `~/.local/share/icons` 和 `~/.local/share/fonts` 里的资源。

解决思路非常干净——把 GDM 需要的极简字体与光标复制到系统公共只读目录：
1. **光标主题**：将 `Bibata-Modern-Ice` 复制到 `/usr/share/icons/Bibata-Modern-Ice`；
2. **中英字体**：将 `Inter`（2 个可变字体：`Inter[opsz,wght].ttf`、`Inter-Italic[opsz,wght].ttf`）和 `HarmonyOS Sans SC`（`Light` / `Regular` / `Medium` / `Bold` 4 个字重）复制到 `/usr/local/share/fonts/gdm-ui/`，统一设为 `0644`/`0755` 权限后执行 `sudo fc-cache -fv` 重建系统缓存；
3. **写入 GDM 专属 dconf 覆写文件** `/etc/dconf/db/gdm.d/01-custom-theme`（直接贴出实测 6 行内容）：

```ini
[org/gnome/desktop/interface]
color-scheme='prefer-dark'
cursor-theme='Bibata-Modern-Ice'
font-name='Inter 10'
font-antialiasing='rgba'
font-hinting='slight'
```

确认 `/etc/dconf/profile/gdm` 已包含 `system-db:gdm` 后，执行 `sudo dconf update` 将文本片段编译进 `/etc/dconf/db/gdm` 二进制库即可生效。

### 3. 脚本工程小坑复盘：Bash `set -u` 撞上 `local` + `trap RETURN`

把上面整套 GDM 构建流程写成自动化脚本时，我顺手踩了一个非常隐蔽的 Bash 工程坑，值得单独拿出来讲透。

**踩坑现象**：脚本开头按工程习惯开了严格模式 `set -euo pipefail`，在编译 `.gresource` 的子函数里，顺手写了一段看起来很优雅的临时目录自动清理：

```bash
# ❌ 踩坑写法：函数退出后容易触发 "workdir: 未绑定的变量"
build_gresource() {
  local workdir
  workdir="$(mktemp -d)"
  trap 'rm -rf "$workdir"' RETURN
  # ... 解包、注样式、编译 ...
}

build_gresource && install_alternative && update_gdm_dconf
```

实际一跑，`build_gresource` 自己明明成功编出了 `.gresource`，紧接着整个脚本却在后续函数返回时突然报错退出：

```text
./apply-gdm-theme.sh: line 42: workdir: 未绑定的变量
```

（英文 locale 下报错为 `workdir: unbound variable`），直接把后面的 `&& install_alternative && update_gdm_dconf` 整条链式执行拦腰截断！

**深层根因**：
1. Bash 的 `trap` 不是词法闭包，而是**按触发时刻的动态作用域求值**；
2. `trap '...' RETURN` 在整个 Shell 进程中只有一个全局槽位，而且**并不会在函数首次返回后自动清零**——当后续再调用其他函数或从外层 `source`/子函数返回时，注册过的 `RETURN` trap 会被再次触发；
3. 此时原先的 `local workdir` 早就脱离了作用域被销毁，在 `set -u`（`nounset`）开启的情况下，Bash 重新展开 `"$workdir"` 直接判定为未绑定变量并强制终止脚本。

**彻底解法**：
- **首选方案（清晰零副作用）**：不要把 `RETURN` trap 绑定到函数内的 `local` 变量；改为**函数内显式清理**，或声明一个脚本级全局变量 `WORK_DIR=""` 配合进程级 `trap cleanup EXIT` 统一兜底；
- **备选方案（如果坚持在局部用 `RETURN` trap）**：清理语句必须用防御展开 `${workdir:-}`，并且紧跟 `trap - RETURN` 在首次触发时主动卸载自己。

```bash
# ✅ 推荐写法：脚本级全局变量 + EXIT 兜底，不踩 RETURN trap 作用域坑
WORK_DIR=""
cleanup() {
  if [[ -n "${WORK_DIR:-}" && -d "${WORK_DIR}" ]]; then
    rm -rf "${WORK_DIR}"
  fi
}
trap cleanup EXIT

build_gresource() {
  WORK_DIR="$(mktemp -d)"
  # ... 解包、注样式、编译 ...
  rm -rf "${WORK_DIR}"
  WORK_DIR=""
}
```

### 4. 完整 GDM 无损部署与 `--restore` 回滚脚本

下面给出已经践行上述安全规范、脱敏可复用的 `apply-gdm-theme.sh` 完整脚本：

<details>
<summary>展开查看完整 GDM 无损部署与 --restore 回滚脚本</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

YARU_GRESOURCE="/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource"
CUSTOM_GRESOURCE="/usr/local/share/gnome-shell/gdm-sunset-theme.gresource"
ALT_LINK="/usr/share/gnome-shell/gdm-theme.gresource"
ALT_NAME="gdm-theme.gresource"
ALT_PRIORITY="50"

GDM_DCONF_PROFILE="/etc/dconf/profile/gdm"
GDM_DCONF_FILE="/etc/dconf/db/gdm.d/01-custom-theme"
GDM_FONT_DIR="/usr/local/share/fonts/gdm-ui"
SYS_ICON_DIR="/usr/share/icons/Bibata-Modern-Ice"

WALLPAPER=""
USER_HOME=""
RESTORE_MODE=false
WORK_DIR=""

cleanup() {
  if [[ -n "${WORK_DIR:-}" && -d "${WORK_DIR}" ]]; then
    rm -rf "${WORK_DIR}"
  fi
}
trap cleanup EXIT

usage() {
  cat <<'EOF'
用法:
  sudo ./apply-gdm-theme.sh --wallpaper <壁纸路径> [--user-home <用户家目录>]
  sudo ./apply-gdm-theme.sh --restore

说明:
  - 不修改任何系统包自带的 .gresource 文件；
  - 产物写入 /usr/local/share/gnome-shell/gdm-sunset-theme.gresource，并通过 update-alternatives 挂载；
  - 自动复制 Bibata-Modern-Ice 光标与 Inter / HarmonyOS Sans SC 字体到系统只读目录解决 gdm 权限隔离。
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "错误：请使用 sudo 运行本脚本。" >&2
    exit 1
  fi
}

check_deps() {
  local cmd
  for cmd in gresource glib-compile-resources update-alternatives dconf fc-cache python3; do
    if ! command -v "${cmd}" >/dev/null 2>&1; then
      echo "缺少依赖命令: ${cmd}（请先安装 libglib2.0-dev-bin、dconf-cli、fontconfig、python3-pil）" >&2
      exit 1
    fi
  done
}

resolve_user_home() {
  if [[ -n "${USER_HOME}" ]]; then
    return
  fi
  if [[ -n "${SUDO_USER:-}" ]]; then
    USER_HOME="$(getent passwd "${SUDO_USER}" | cut -d: -f6)"
  else
    USER_HOME="${HOME}"
  fi
}

prepare_gdm_wallpaper() {
  local src="$1"
  local dst="$2"
  python3 - "$src" "$dst" <<'PY'
import sys
from PIL import Image, ImageEnhance, ImageOps

src, dst = sys.argv[1], sys.argv[2]
with Image.open(src) as img:
    img = img.convert("RGB")
    resample = getattr(Image, "Resampling", Image).LANCZOS
    fitted = ImageOps.fit(img, (1920, 1080), method=resample, centering=(0.5, 0.5))
    darkened = ImageEnhance.Brightness(fitted).enhance(0.78)
    darkened.save(dst, format="JPEG", quality=90, optimize=True, progressive=False)
PY
}

build_gresource() {
  if [[ ! -f "${YARU_GRESOURCE}" ]]; then
    echo "错误：未找到基础 Yaru 资源文件 ${YARU_GRESOURCE}" >&2
    exit 1
  fi

  WORK_DIR="$(mktemp -d)"
  local theme_root="${WORK_DIR}/theme"
  mkdir -p "${theme_root}"

  while IFS= read -r res_path; do
    local rel_path="${res_path#/org/gnome/shell/theme/}"
    mkdir -p "${theme_root}/$(dirname "${rel_path}")"
    gresource extract "${YARU_GRESOURCE}" "${res_path}" > "${theme_root}/${rel_path}"
  done < <(gresource list "${YARU_GRESOURCE}")

  prepare_gdm_wallpaper "${WALLPAPER}" "${theme_root}/gdm-sunset-bg.jpg"

  local css_patch
  css_patch="$(cat <<'CSS'

/* === Sunset Dark Frosted Glass GDM Patch === */
#lockDialogGroup {
  background: #141720 url(resource:///org/gnome/shell/theme/gdm-sunset-bg.jpg);
  background-repeat: no-repeat;
  background-size: cover;
  background-position: center;
}

.login-dialog {
  background-color: rgba(20, 23, 32, 0.42);
}

.login-dialog .login-dialog-user-list-view,
.login-dialog .login-dialog-prompt-layout {
  background-color: rgba(24, 28, 38, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  padding: 20px 24px;
}

.login-dialog StEntry {
  background-color: rgba(16, 19, 27, 0.85);
  border: 1px solid rgba(153, 193, 241, 0.35);
  border-radius: 10px;
}
CSS
)"

  local target_css
  for target_css in gdm.css gdm3.css gnome-shell.css gnome-shell-dark.css; do
    if [[ -f "${theme_root}/${target_css}" ]]; then
      printf '%s\n' "${css_patch}" >> "${theme_root}/${target_css}"
    fi
  done

  local xml_file="${theme_root}/gdm-sunset-theme.gresource.xml"
  {
    echo '<?xml version="1.0" encoding="UTF-8"?>'
    echo '<gresources>'
    echo '  <gresource prefix="/org/gnome/shell/theme">'
    (cd "${theme_root}" && find . -type f ! -name "gdm-sunset-theme.gresource.xml" | sed 's|^\./||' | sort) | while IFS= read -r f; do
      printf '    <file>%s</file>\n' "${f}"
    done
    echo '  </gresource>'
    echo '</gresources>'
  } > "${xml_file}"

  mkdir -p "$(dirname "${CUSTOM_GRESOURCE}")"
  glib-compile-resources \
    --sourcedir="${theme_root}" \
    --target="${CUSTOM_GRESOURCE}" \
    "${xml_file}"
  chmod 0644 "${CUSTOM_GRESOURCE}"

  rm -rf "${WORK_DIR}"
  WORK_DIR=""
}

sync_gdm_assets() {
  resolve_user_home

  # 1. 同步光标主题到系统目录，突破 gdm 对 /home/<user> 的访问限制
  local src_cursor=""
  if [[ -d "${USER_HOME}/.local/share/icons/Bibata-Modern-Ice" ]]; then
    src_cursor="${USER_HOME}/.local/share/icons/Bibata-Modern-Ice"
  elif [[ -d "${USER_HOME}/.icons/Bibata-Modern-Ice" ]]; then
    src_cursor="${USER_HOME}/.icons/Bibata-Modern-Ice"
  fi
  if [[ -n "${src_cursor}" ]]; then
    rm -rf "${SYS_ICON_DIR}"
    cp -r "${src_cursor}" "${SYS_ICON_DIR}"
    chmod -R a+rX "${SYS_ICON_DIR}"
  fi

  # 2. 同步 Inter (2 个可变字体) 与 HarmonyOS Sans SC (4 字重) 到系统字体目录
  local src_fonts="${USER_HOME}/.local/share/fonts"
  if [[ -d "${src_fonts}" ]]; then
    mkdir -p "${GDM_FONT_DIR}"
    find "${src_fonts}" -type f \( \
      -name 'Inter[[]opsz,wght[]].ttf' -o \
      -name 'Inter-Italic[[]opsz,wght[]].ttf' -o \
      -name 'HarmonyOS_Sans_SC_Light.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Regular.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Medium.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Bold.ttf' \
    \) -exec cp -f {} "${GDM_FONT_DIR}/" \;
    chmod -R a+rX "${GDM_FONT_DIR}"
    fc-cache -fv >/dev/null
  fi
}

apply_gdm_dconf() {
  mkdir -p "$(dirname "${GDM_DCONF_PROFILE}")" "$(dirname "${GDM_DCONF_FILE}")"
  if [[ ! -f "${GDM_DCONF_PROFILE}" ]]; then
    cat > "${GDM_DCONF_PROFILE}" <<'EOF'
user-db:user
system-db:gdm
file-db:/usr/share/gdm/greeter-dconf-defaults
EOF
  fi

  cat > "${GDM_DCONF_FILE}" <<'EOF'
[org/gnome/desktop/interface]
color-scheme='prefer-dark'
cursor-theme='Bibata-Modern-Ice'
font-name='Inter 10'
font-antialiasing='rgba'
font-hinting='slight'
EOF
  chmod 0644 "${GDM_DCONF_FILE}"
  dconf update
}

do_apply() {
  if [[ -z "${WALLPAPER}" || ! -f "${WALLPAPER}" ]]; then
    echo "错误：请通过 --wallpaper 指定有效的壁纸文件。" >&2
    exit 1
  fi

  check_deps
  build_gresource
  update-alternatives --install "${ALT_LINK}" "${ALT_NAME}" "${CUSTOM_GRESOURCE}" "${ALT_PRIORITY}"
  update-alternatives --auto "${ALT_NAME}"
  sync_gdm_assets
  apply_gdm_dconf

  echo "[OK] GDM 无损日落磨砂主题已部署完成："
  update-alternatives --display "${ALT_NAME}"
}

do_restore() {
  if [[ -e "${CUSTOM_GRESOURCE}" ]]; then
    update-alternatives --remove "${ALT_NAME}" "${CUSTOM_GRESOURCE}" || true
    rm -f "${CUSTOM_GRESOURCE}"
  fi
  update-alternatives --auto "${ALT_NAME}" || true

  rm -f "${GDM_DCONF_FILE}"
  dconf update

  if [[ -d "${GDM_FONT_DIR}" ]]; then
    rm -rf "${GDM_FONT_DIR}"
    fc-cache -fv >/dev/null
  fi

  echo "[OK] GDM 已无损回滚至系统默认 Yaru 主题："
  update-alternatives --display "${ALT_NAME}" || true
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --wallpaper)
      WALLPAPER="${2:-}"
      shift 2
      ;;
    --user-home)
      USER_HOME="${2:-}"
      shift 2
      ;;
    --restore)
      RESTORE_MODE=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "未知参数: $1" >&2
      usage
      exit 1
      ;;
  esac
done

require_root
if [[ "${RESTORE_MODE}" == "true" ]]; then
  do_restore
else
  do_apply
fi
```

</details>

![GDM 磨砂暗色日落登录界面效果（基于本机 gdm-sunset-theme.gresource 背景与 CSS 还原）](/img/ubuntu-gnome/04-gdm-login-frosted.webp)

---

## 第四环：用户态锁屏无缝衔接

改完 GDM 之后，日常按 `Super+L` 锁屏时还有一个容易忽略的细节：**GDM 登录界面**只在开机和注销时由 `gdm` 系统用户拉起；而日常离开工位触发的**锁屏界面**运行在你当前登录用户的 GNOME Shell 进程里。

为了让日常锁屏与桌面壁纸、GDM 登录框保持完全一致的蓝紫暮色磨砂氛围，我们用两条配合搞定最后一环：

1. **绑定锁屏背景扩展 `unlockDialogBackground`**（`dconf` 路径 `/org/gnome/shell/extensions/unlock-dialog-background/`），将明暗两套 URI 均指向同源的日落海岛夜色图（注意把命令中的 `/home/<user>` 替换为你自己的 `$HOME` 绝对路径）：

```bash
dconf write /org/gnome/shell/extensions/unlock-dialog-background/picture-uri \
  "'file:///home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg'"

dconf write /org/gnome/shell/extensions/unlock-dialog-background/picture-uri-dark \
  "'file:///home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg'"
```

2. **核对第 1 篇已经开启的 `Blur my Shell` 锁屏模糊**：

```bash
dconf write /org/gnome/shell/extensions/blur-my-shell/lockscreen/blur true
```

写完立刻验收两处 `dconf` 状态：

```bash
dconf dump /org/gnome/shell/extensions/unlock-dialog-background/
dconf dump /org/gnome/shell/extensions/blur-my-shell/lockscreen/
```

按下 `Super+L` 试一下：桌面平滑淡入同源日落海岛的柔和毛玻璃锁屏，输完密码瞬间还原清晰桌面，从电源键到日常锁屏的视觉闭环至此全部闭合。

![用户态锁屏毛玻璃衔接效果（基于本机 twilight-island-sea.jpg 与 Blur my Shell 高斯模糊还原）](/img/ubuntu-gnome/04-lockscreen-blur.webp)

---

## 全系列收口：全局回滚速查矩阵 & 双机复刻总检表

整套 4 篇工程做下来，涉及桌面、字体、输入法、终端、Qt5、浏览器和引导登录层。为了让你在任何时候都能「想撤哪层撤哪层，换新机器 10 分钟复刻完」，最后奉上两张压箱底的工程总表。

### 1. 全链路分层一键回滚速查表

| 层级 | 涉及组件与改动路径 | 一键回滚方式 | 回滚后生效方式 |
| :--- | :--- | :--- | :--- |
| **1. 桌面 / GTK / dconf** | `Fluent-round-Dark`、`Colloid-Dark`、`Blur my Shell`、`~/.config/gtk-3.0/gtk.css`、`~/.config/gtk-4.0/gtk.css` | 执行第 1 篇备份目录中的 `~/.local/share/desktop-theme-backup-<timestamp>/restore.sh` | `nautilus -q` + 注销重新登录 |
| **2. 字体 / fontconfig / 输入法 / 快捷键** | `~/.config/fontconfig/fonts.conf`、`~/.config/fcitx5/`、`show-desktop` 快捷键 | 移走 `fonts.conf` 并执行 `fc-cache -fv`；还原 `~/.config/fcitx5/` 备份后执行 `fcitx5-remote -r`；`gsettings reset org.gnome.desktop.wm.keybindings show-desktop` | 立即生效（应用重开即回默认字体） |
| **3. 终端 CLI / Qt5 / 编辑器** | `eza` / `bat` / `btop` / `fastfetch`、`QT_QPA_PLATFORMTHEME=qt5ct`、`~/.config/qt5ct/`、VS Code & Cursor `settings.json` | 注释 `.zshrc` 中的 CLI alias 与 `QT_QPA_PLATFORMTHEME`，移走 `~/.config/qt5ct/`，还原编辑器 `settings.json` 备份 | 新开终端 / 重启对应应用 |
| **4. Chrome 暗色一体化** | `~/.config/google-chrome/Default/Preferences` | 关闭所有 Chrome 进程后执行 `./apply-chrome-theme.sh --restore` | 重新打开 Chrome |
| **5. GDM 登录界面** | `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`、`/etc/dconf/db/gdm.d/01-custom-theme`、`/usr/local/share/fonts/gdm-ui/` | 执行 `sudo ./apply-gdm-theme.sh --restore`（移除 alternatives 注册与 dconf 覆写并重建缓存） | 下次注销或重启 GDM |
| **6. GRUB / Plymouth** | `/etc/default/grub`、`/boot/grub/themes/tela-sunset/`、`default.plymouth` | 执行 `sudo ./apply-boot-theme.sh --restore`（自动恢复 `/etc/default/grub`、Plymouth 并重跑 `update-grub` 与 `update-initramfs -u`） | 下次重启生效 |

### 2. 双机（Ubuntu 22.04 LTS / 24.04 LTS）验收总检命令清单

无论你在 **Ubuntu 22.04.5 LTS（GNOME 42.9 + Blur my Shell v47 + GTK3 Nautilus）** 还是 **Ubuntu 24.04.5 LTS（GNOME 46.0 + Blur my Shell v78 + GTK4 Nautilus）** 上复刻完本系列，跑一遍下面这段只读验收清单，所有核心状态一目了然：

```bash
# 1. 桌面外观、光标与字体 gsettings 基线
gsettings get org.gnome.desktop.interface gtk-theme
gsettings get org.gnome.desktop.interface icon-theme
gsettings get org.gnome.desktop.interface cursor-theme
gsettings get org.gnome.desktop.interface font-name
gsettings get org.gnome.desktop.interface monospace-font-name
gsettings get org.gnome.desktop.wm.keybindings show-desktop

# 2. fontconfig 强绑定与彩色 Emoji 保留验收（确认 Inter + HarmonyOS Sans SC 与 Sarasa 排首位，Noto Color Emoji 保持 embeddedbitmap=True）
fc-match -s sans-serif | head -n 6
fc-match -s monospace | head -n 6
fc-match -s "Inter:lang=zh-cn" | head -n 5
fc-match -v "Noto Color Emoji" | grep -E 'color:|embeddedbitmap:'

# 3. GTK / Qt5 一体化验收仪表盘
fastfetch

# 4. 锁屏扩展与锁屏模糊状态
dconf dump /org/gnome/shell/extensions/unlock-dialog-background/
dconf dump /org/gnome/shell/extensions/blur-my-shell/lockscreen/

# 5. GDM 无损挂载与独立 dconf 验收
update-alternatives --display gdm-theme.gresource
cat /etc/dconf/db/gdm.d/01-custom-theme

# 6. GRUB 主题、Baseline JPEG 编码与 Plymouth 验收
grep -E '^GRUB_(TIMEOUT_STYLE|TIMEOUT|GFXMODE|THEME)=' /etc/default/grub
file /boot/grub/themes/tela-sunset/background.jpg
update-alternatives --display default.plymouth | head -n 5
```

> 💡 **跨版本复刻备忘**：同步 22.04 与 24.04 两台机器时，字体、图标、`fontconfig`、输入法、终端 CLI、`qt5ct`、Chrome、GRUB/Plymouth 与 GDM 方案可以完全复用；唯独两处需要按系统版本微调：
> - **Nautilus 实底覆写路径**：22.04 改 `~/.config/gtk-3.0/gtk.css`，24.04 改 `~/.config/gtk-4.0/gtk.css`（通过 `@import` 包装原主题避免破坏软链）；
> - **Blur my Shell 参数**：22.04（v47）用 `opacity=190` / `brightness=1.0` / `hacks-level=3`（GNOME 42 X11 + 独显彻底防竖条伪影，轻薄本按需用 `2`），24.04（v78）用 `opacity=205` / `pipeline_default` `brightness=0.6` 并关闭 `dynamic-opacity`。

到这里，从按下电源键看到压暗的 Tela 日落 GRUB 菜单，到极简 `bgrt` 加载动画、暗色磨砂 GDM 登录框，再到白天暖海面/夜晚蓝紫暮色无缝切换的毛玻璃桌面与跨生态应用栈，整条 Ubuntu GNOME 工程级美化链路就算彻底闭环了。

> **终端开发套件延伸**：如果你日常还需要在终端里用 Vim 写 C/C++ 或预览 Markdown，可以继续阅读本专栏第 6 篇 👉 [Ubuntu vimplus 安装配置指南](/2026/04/01/linux-tools/vimplus-setup/)（基于 `vimplus` + `coc.nvim` + `clangd` 与 `glow` 搭建轻量终端 IDE）。

---

## 系列导航

| 篇序 | 文章标题 | 核心内容 |
| :-: | :--- | :--- |
| `#0` | [Ubuntu 开发工作站搭建实战 · 目录](/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | 全链路架构蓝图、审美基调与双机工程基线 |
| `#1` | [Ubuntu 22.04 GNOME 桌面环境配置指南](/2026/04/02/linux-tools/gnome-setup/) | 基础插件、扩展管理器与初始桌面环境搭建 |
| `#2` | [Ubuntu GNOME 暗色磨砂玻璃桌面框架与双文件管理器透明度统一排坑（22.04 / 24.04）](/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + 动态壁纸、Blur my Shell 调校与 Nautilus/Nemo 排坑 |
| `#3` | [Ubuntu 字体渲染、fontconfig 强绑定、fcitx5 美化与快捷键排坑实录](/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa、强绑定覆写与 Chrome Ctrl+C / Win+D 修复 |
| `#4` | [告别跨框架割裂：终端 CLI 套件、Qt5、VS Code/Cursor 与 Chrome 暗色一体化](/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch、qt5ct 融合配色、编辑器与 Chrome 无损脚本 |
| **`#5`** | **[从电源键到锁屏全链路闭环：GRUB、Plymouth、GDM 无损美化与一键回滚](/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/)**（当前篇） | **GRUB progressive JPEG 排坑、Plymouth bgrt、GDM 无损改造、锁屏衔接与全局回滚矩阵** |
| `#6` | [Ubuntu vimplus 安装配置指南](/2026/04/01/linux-tools/vimplus-setup/) | 终端开发套件：vimplus + coc.nvim + clangd 与 Markdown 预览 |
| `#7` | [不迁 Neovim：零侵入把经典 Vim 9 + vimplus 改造成现代暗色毛玻璃编辑器](/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Catppuccin Mocha 透底、圆角实底浮窗、胶囊状态栏与大文件防卡死 |
| `#8` | [Ubuntu 常用开发软件全链路美化与效率对齐：VS Code / Cursor / tmux / Git Delta / fzf / Typora 一站式实战](/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor 精修、零插件 tmux 胶囊状态栏、delta/fzf/fd/zoxide 效率链与 Typora/Guake/gedit 收口 |
