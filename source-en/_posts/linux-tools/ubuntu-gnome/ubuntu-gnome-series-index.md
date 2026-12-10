---
title: "Ubuntu Workstation Setup · Series Index"
date: 2026-12-03 18:00:00
updated: 2026-12-09 15:30:00
tags:
  - Linux
categories:
  - Linux Tools
series: ubuntu-gnome
series_index: 0
sticky: 5
description: "An 8-part series index for building an Ubuntu 22.04 / 24.04 daily-driver developer workstation from scratch: GNOME fundamentals, end-to-end dark frosted-glass theming, fonts/IME/terminal/Qt5/editor/Chrome unification, a seamless GRUB-to-lockscreen loop, plus end-to-end visual and workflow polish for Vim 9, VS Code/Cursor, tmux, delta/fzf/zoxide, and Typora."
cover: /img/ubuntu-gnome/series-cover.webp
---

I previously published an introductory [Ubuntu 22.04 GNOME Desktop Configuration Guide](/en/2026/04/02/linux-tools/gnome-setup/) covering post-install essentials like extensions, themes, and basic ergonomics. Once you use Ubuntu as a daily-driver development machine for a while, though, a much more frustrating kind of polish gap shows up:

- You enable dark frosted glass across the desktop, only to find Nautilus looking washed-out and over-transparent—completely out of sync with Nemo sitting right next to it.
- You configure CJK/Latin mixed fonts, yet `fontconfig` keeps getting overridden by system defaults; once fonts finally stick, pressing `Ctrl+C` in Chrome's address bar mysteriously stops working.
- You finally get GTK apps looking cohesive, then open a Qt5 tool, terminal app, or browser and everything goes off in its own visual direction again.
- No matter how clean the desktop is, every reboot greets you with a harsh default GRUB menu, Ubuntu's purple GDM login screen, and a mismatched lockscreen—breaking the experience immediately.

This **Ubuntu Workstation Setup** series (8 parts) is a complete engineering walkthrough built around **assembling a daily-driver Linux workstation from scratch: solid GNOME fundamentals, end-to-end visual unification, low-level troubleshooting, a terminal and daily dev-tools suite, and full reproducibility with rollback**. Tested across both **Ubuntu 22.04 LTS** and **Ubuntu 24.04 LTS**, it covers initial GNOME extension and window-behavior setup, a cohesive **Dark Frosted Glass + day/night sunset-island** visual loop, and full-stack theming and workflow alignment across classic Vim 9 + `vimplus` as well as VS Code / Cursor / `tmux` / `git-delta` / `fzf` / `zoxide` / Typora / Guake / gedit. Every major change ships with automated backups and one-command `--restore` rollback.

<!-- more -->

---

## Companion Open-Source Toolkit (Modular Install)

Prefer applying the configs directly instead of copy-pasting across six posts? The core modules from this series (`gnome-blur`, `fonts-ime`, `vim9-frosted`, and `dev-tools-theme`) are packaged in **[`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)** (MIT license), supporting `--dry-run` previews, selective `--only` installs, and automatic snapshot `--restore`:

```bash
git clone https://github.com/hippo0913/ubuntu-dev-workstation-kit.git
cd ubuntu-dev-workstation-kit
./apply.sh --dry-run            # Preview all changes first (zero writes)
./apply.sh --only vim9-frosted  # Or apply a single module selectively
```

---

## At a Glance: Final Setup Recipe

Here is the complete manifest of what lands on disk so you have a clear map of the full stack before making any changes:

| Layer | Component / Area | Final Tested Recipe & Key Parameters | Part |
| :--- | :--- | :--- | :-: |
| **Dual-Machine Stack** | OS & Desktop Environment | Primary: Ubuntu 22.04.5 LTS + GNOME 42.9 (X11) + Blur my Shell v47<br>Secondary dev box: Ubuntu 24.04.5 LTS + GNOME 46.0 (X11) + Blur my Shell v78 | All |
| **GNOME Base & Extensions** | Animations, Extensions & Window Habits | `GNOME_SHELL_SLOWDOWN_FACTOR=0.75`, `Extension Manager`, 14 essential extensions, `edge-tiling` / `center-new-windows` / `list-view`, and X11 vs. Wayland trade-offs | [#1](/en/2026/04/02/linux-tools/gnome-setup/) |
| **GTK / Shell Theme** | Global Desktop Appearance | `Fluent-round-Dark` (paired with an opaque Nautilus CSS override to eliminate double translucency) | [#2](/en/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Icon Theme** | Folders & System Icons | `Colloid-Dark` (classic sky-blue folders via `./install.sh -t default`) | [#2](/en/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Cursor Theme** | Pointer Style & Size | `Bibata-Modern-Ice` (`cursor-size=32`, aligned across desktop session and GDM) | [#2](/en/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) / [#5](/en/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Dynamic Wallpaper** | Day/Night Transitions | Native GNOME XML `sunset-dynamic.xml` (zero background daemons): warm daytime sea `sunset-calm-sea.jpg` ↔ twilight blue-violet island `twilight-island-sea.jpg` | [#2](/en/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Blur my Shell** | Cross-Version Blur Tuning | Allowlist mode `enable-all=false` (browsers excluded);<br>22.04 (v47): `opacity=190` / `brightness=1.0` / `sigma=30` / `hacks-level=3` + `blur-actor` naming fix;<br>24.04 (v78): `opacity=205` / `brightness=0.6` / `sigma=30` / `dynamic-opacity` off | [#2](/en/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Dash to Dock** | Floating Bottom Dock | `dock-position='BOTTOM'`, `extend-height=false`, `dash-max-icon-size=36`, `transparency-mode='FIXED'`, `background-opacity=0.25`, `background-color='#141720'`, `running-indicator-style='DOTS'` | [#2](/en/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Fonts & Sizes** | Mixed Typography & Rendering | Latin `Inter` (variable font) + CJK `HarmonyOS Sans SC` (4 weights) + monospace `Sarasa Term SC Nerd`; `fontconfig` `binding="strong"`; sizes: UI `Inter 11` / Document `Inter 12` / Titlebar `Inter Semi-Bold 11` / Monospace `13` / Terminator `14` | [#3](/en/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **Input Method** | Chinese IME & Theme | `fcitx5` + `fcitx5-rime` (`keyboard-us` + `rime`), `Theme=macOS-dark`, `Font="Inter 11"`, `TriggerKeys=Control+space`, `PreeditEnabledByDefault=False` (fixes Chrome `Ctrl+C`) | [#3](/en/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **Terminal CLI Suite** | Daily Shell Tooling | `Zsh + Powerlevel10k + Terminator`, rootless install under `~/.local/bin`: `eza`, `bat` (`OneHalfDark` + `catp`), `btop` (`adwaita-dark` transparent background), `fastfetch` (sky-blue verification dashboard) | [#4](/en/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Qt5 Apps** | Cross-Toolkit Alignment | `QT_QPA_PLATFORMTHEME=qt5ct` + `Fusion` + `Colloid-Dark` + `standard_dialogs=gtk3` + 21-role `fluent-round-dark.conf` palette + rounded QSS | [#4](/en/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **VS Code / Cursor** | Editor Theme & Fonts | `Catppuccin Mocha` + `Material Icon Theme` + `Sarasa Term SC Nerd` (ligatures enabled, `fontWeight=400`), patched cleanly while preserving JSONC comments | [#4](/en/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Chrome** | Dark Browser Unification | Offline-safe `apply-chrome-theme.sh`: verifies all Chrome processes are exited → backs up `Preferences` → writes `system_theme=0` (Classic, avoiding gray-on-dark tab contrast issues under translucent GTK3), `color_scheme2=2` (dark), and three font families, with `--restore` | [#4](/en/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **GRUB** | Bootloader Menu | `vinceliuice/grub2-themes` (`Tela` 1080p, `/boot/grub/themes/tela-sunset/`) + darkened `1920x1080` baseline JPEG via Pillow (`~246 KB`, `progressive=False`) | [#5](/en/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Plymouth** | Boot Splash Animation | Minimal dark native `bgrt` (OEM motherboard logo + dark spinner) + `update-initramfs -u`, with `--keep-plymouth` and `--restore` flags | [#5](/en/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **GDM** | System Login Screen | Unpacked Yaru rebuilt into standalone `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`, registered cleanly via `update-alternatives` (priority `50`) + `/etc/dconf/db/gdm.d/01-custom-theme` | [#5](/en/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Lockscreen** | Session Lock Loop | `unlockDialogBackground` (pointing to `twilight-island-sea.jpg`) + `Blur my Shell` lockscreen blur (`blur=true`) | [#5](/en/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Terminal Vim IDE** | C/C++ & Markdown Base | `vimplus` base framework + `coc.nvim` + `clangd` replacing YCM + `<F7>/<F8>` browser & `glow` terminal dual-mode preview | [#6](/en/2026/04/01/linux-tools/vimplus-setup/) |
| **Vim 9 Visuals & Performance** | Dark Frosted Glass & Large-File Protection | Non-invasive 3-file setup: transparent `Catppuccin Mocha` + opaque rounded `#1e1e2e` popups + pill Airline + native Vim 9 indent guides + ~130ms cold start + >2MB buffer-local fallback (33.7ms instant open) | [#7](/en/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) |
| **Dev Tools Workflow Alignment** | IDE / tmux / Git / Lightweight Tools | Fine-tuned VS Code & Cursor with dual-editor `clangd` parity, plugin-free native `tmux` pill status bar (truecolor / undercurl / dual-channel clipboard), `delta` / `fzf` / `fd` / `zoxide` / `bat` productivity chain, and Typora / Guake / gedit visual polish | [#8](/en/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) |

---

## End-to-End Visual Layer Architecture

Rather than piling on extensions ad hoc, this setup decouples customization along the boot and interaction lifecycle—every layer has clear boundaries, isolated config files, and its own rollback path:

{% mermaid %}
flowchart TD
    BOOT["Boot Chain (#4)<br/>GRUB → Plymouth → GDM"] --> SHELL["Desktop Shell (#1)<br/>GNOME + Fluent-Dark + Blur"]
    SHELL --> TEXT["Fonts & IME (#2)<br/>fontconfig + fcitx5"]
    TEXT --> CLI["CLI & Editors (#3/#5/#6)<br/>Zsh · Vim 9 · VS Code · tmux"]
    TEXT --> GUI["Qt5 & Browser (#3)<br/>qt5ct Fusion · Chrome Dark"]
    SHELL --> LOCK["Lockscreen (#4)<br/>gdm-gresource + lock blur"]
    LOCK -.->|"Unlock"| SHELL
{% endmermaid %}

---

## Final Desktop Showcase

![Finished Ubuntu GNOME dark frosted-glass desktop setup showing the sunset-island wallpaper, Terminator running fastfetch and eza, and Nautilus with corrected opaque-base blur](/img/ubuntu-gnome/00-desktop-hero.webp)

---

## Dual-Machine Baseline and Three Engineering Rules

### 1. Dual-Machine Test Baseline

Every step in this series was validated on both an **Ubuntu 22.04 LTS** primary workstation and an **Ubuntu 24.04 LTS** secondary dev box. Those two LTS releases span the shift from GTK3 to GTK4/libadwaita, GNOME Shell 42 to 46, and a major rewrite of `Blur my Shell`, so every article explicitly separates version-specific details:

| Dimension | Primary Box (Env A) | Secondary Dev Box (Env B) | Key Differences & Handling |
| :--- | :--- | :--- | :--- |
| **OS Release** | Ubuntu 22.04.5 LTS (Jammy Jellyfish) | Ubuntu 24.04.5 LTS | Both tested on **X11** sessions |
| **GNOME Shell** | `42.9` (Mutter) | `46.0` | Some extension APIs and dconf schema paths differ |
| **Blur my Shell** | `v47` | `v78` | v47 requires fixing the `blur-actor` name; v78 switches to `pipeline_default` parameters |
| **File Managers** | Nautilus 42 (GTK3) + Nemo | Nautilus 46 (GTK4 / libadwaita) + Nemo | `WM_CLASS` is `Org.gnome.Nautilus` (capital `O`) on 22.04 vs. `org.gnome.Nautilus` on 24.04; CSS overrides live in `gtk-3.0` vs. `gtk-4.0` |
| **Terminal** | Terminator `2.1.1` | Terminator `2.1.3` | Fonts, colors, and `Zsh + P10k` configs synced across machines via `rsync` |

### 2. Three Engineering Rules (Customize Without Breaking Your System)

The worst outcome when customizing a Linux desktop is breaking your login screen after one bad tweak or an unattended system upgrade. From the very first command, this series enforces three guardrails:

1. **Snapshot everything upfront and generate `restore.sh` automatically**
   Before touching desktop settings, GTK CSS, Terminator, or `dconf`, snapshot the current state into `~/.local/share/desktop-theme-backup-<timestamp>/` alongside an executable `restore.sh` (which runs `dconf load` and restores `gtk-3.0`, `gtk-4.0`, and `terminator/config` in one shot). Never edit live config blindly.
2. **Never overwrite package-managed system files; use official extension points and user-space isolation**
   - For GDM, do not clobber `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource`. Compile a standalone resource bundle in `/usr/local/share/gnome-shell/` and register it via Ubuntu's native `update-alternatives` at priority `50`.
   - On 24.04, never edit upstream theme files directly inside `~/.config/gtk-4.0/gtk.css`. Preserve the symlink backup, wrap the original CSS with `@import`, and append targeted overrides below it.
   - Keep CLI tools and Qt5 palettes rootless inside user directories (`~/.local/bin`, `~/.config/qt5ct`) so `apt upgrade` never wipes out your customizations.
3. **Wrap every invasive change with a built-in `--restore` flag**
   Scripts touching Chrome's `Preferences`, GRUB/Plymouth boot assets, or GDM login themes all ship with automatic backups and a `--restore` mode. Even after a kernel upgrade—or if you decide to revert to stock Ubuntu—one command puts everything back cleanly.

---

## Series Table of Contents (8 Parts)

The 8 articles in this series are organized into two tracks—**Desktop Fundamentals & End-to-End Visual Unification** and **Terminal & Dev-Tools Productivity Suite**—following the natural progression from a fresh install to a full daily-driver workstation:

### Part 1 · Desktop Fundamentals & End-to-End Visual Unification (#1–#5)

| # | Article | Layer Covered & Key Engineering Pitfalls Solved | Status |
| :-: | :--- | :--- | :-: |
| 01 | [Ubuntu 22.04 GNOME Desktop Configuration Guide](/en/2026/04/02/linux-tools/gnome-setup/) | **Base Infrastructure Layer**: Fresh-install bootstrap—`GNOME_SHELL_SLOWDOWN_FACTOR` animation tuning, three ways to install extensions with `Extension Manager`, 14 go-to extensions, window-behavior `gsettings`, X11 vs. Wayland selection, and memory diagnostics | ✅ Published |
| 02 | [Desktop Visual Foundation, Frosted Glass Blur, and Dual File Manager Pitfalls](/en/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | **Desktop Skeleton Layer**: `Fluent-round-Dark` + `Colloid-Dark` + `Bibata-Modern-Ice` + `Dash to Dock` + native XML day/night wallpaper; cross-version `Blur my Shell` v47/v78 tuning (including `hacks-level=3`); deep dive into **Nautilus vs. Nemo blur opacity mismatch** (case-sensitive `WM_CLASS` + X11 `Depth 24` vs. `Depth 32` double translucency, verified quantitatively via `XGetImage` RGB sampling) | ✅ Published |
| 03 | [Font Stack, Strict `fontconfig` Binding, `fcitx5`, and Shortcut Pitfalls](/en/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | **Typography & Input Layer**: `Inter` + `HarmonyOS Sans SC` + `Sarasa Term SC Nerd` selection and sizing; fixing **Ubuntu's `64-language-selector-prefer.conf` overriding `<alias>`** (using `binding="strong"` while keeping color emoji intact); `fcitx5-rime` with `macOS-dark`; fixing **broken `Ctrl+C` in Chrome's address bar** (disabling Preedit) and **broken `Win+D` show-desktop**; `rsync` dual-machine sync | ✅ Published |
| 04 | [Terminal CLI, Qt5 Unification, VS Code/Cursor, and Chrome Alignment](/en/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | **App Ecosystem Layer**: Rootless deployment of `eza`, `bat`, `btop`, and `fastfetch`; eliminating Qt5 visual mismatch via `qt5ct` + `Fusion` + 21-role palette + rounded QSS (verified alongside `fastfetch`); lossless `Catppuccin Mocha` and ligature sync for VS Code & Cursor without stripping JSONC comments; offline-safe `apply-chrome-theme.sh` that **prevents Chrome from overwriting `Preferences` on exit** (with `--restore`) | ✅ Published |
| 05 | [End-to-End Boot and Lockscreen Loop: GRUB, Plymouth, GDM, and Lockscreen](/en/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | **Boot & Lockscreen Layer**: GRUB `Tela` theme setup (avoiding **11 MB progressive JPEG render failures** by generating a darkened `246 KB` baseline JPEG with Pillow); minimal dark Plymouth `bgrt` transition; **non-destructive GDM theming** (rebuilt `.gresource` + `update-alternatives` + `gdm` permission isolation); Bash `set -euo pipefail` + `trap RETURN` unbound-variable pitfall; seamless lockscreen loop + **global rollback matrix & dual-machine verification checklist** | ✅ Published |

### Part 2 · Terminal & Dev-Tools Productivity Suite (#6–#8)

| # | Article | Layer Covered & Core Engineering Highlights | Status |
| :-: | :--- | :--- | :-: |
| 06 | [Ubuntu vimplus Setup and Configuration Guide](/en/2026/04/01/linux-tools/vimplus-setup/) | **Terminal C/C++ IDE Layer**: Non-invasively modernizes `vimplus` by replacing legacy YCM with `coc.nvim` + `clangd`, sets up full completion/navigation/hover/rename bindings, and integrates dual-mode Markdown preview via `<F7>/<F8>` browser sync and `glow` in the terminal | ✅ Published |
| 07 | [No Neovim Required: Non-Invasively Turn Classic Vim 9 + vimplus into a Modern Dark Frosted-Glass Editor](/en/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | **Terminal Editor Visuals & Performance Layer**: Edits only 3 user custom files to deliver layered transparent `Catppuccin Mocha`, opaque rounded dark `coc.nvim` popups, pill-shaped Airline, native Vim 9 `leadmultispace` indent guides, ~130ms cold start, and dual-machine verified >2MB buffer-local large-file 33.7ms instant-open protection | ✅ Published |
| 08 | [End-to-End Ubuntu Dev Tools Visual & Workflow Unification: VS Code, Cursor, tmux, Git Delta, fzf, and Typora](/en/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | **Full-Stack Dev-Tools Polish Layer**: Fine-tuned VS Code & Cursor settings with dual-editor `clangd` parity, plugin-free native `tmux` pill status bar with truecolor/undercurl/dual-channel clipboard, `delta`/`fzf`/`fd`/`zoxide`/`bat` terminal productivity chain, and Typora / Guake / gedit visual alignment | ✅ Published |
| 09 | [Vim 9 + vimplus Troubleshooting: Truecolor, CoC & Blur](/en/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/) | **Vim 9 Troubleshooting Cheatsheet**: Compile-time feature checks, `tmux` 24-bit truecolor and undercurl forwarding, frosted-glass transparency and opaque floats, broken Airline glyphs, `coc.nvim` + `clangd` fixes, and large-file global leak prevention | ✅ Published |
| 10 | [Ubuntu Fcitx5 Troubleshooting: Chrome, VS Code & Qt5](/en/2026/12/10/linux-tools/ubuntu-gnome/08-fcitx5-chinese-ime-troubleshooting-cheatsheet/) | **IME Troubleshooting Cheatsheet**: 30-second `fcitx5-diagnose` / `im-config` check, IBus conflicts, GTK/Qt frontend packages and bundled Qt5 library symlinks, Chrome/VS Code X11 & Wayland fixes, Preedit key swallowing, and Rime deployment | ✅ Published |

---

## Reading & Replication Guide

- **Setting up a fresh Ubuntu workstation from scratch**: Follow `#1 → #2 → #3 → #4 → #5` in order—configure GNOME extensions and window habits first, then layer on the desktop visuals, typography/IME, app ecosystem, and boot-to-lockscreen loop, and run through the dual-machine checklist at the end of `#5`; then round out the stack with `#6` (`vimplus`), `#7` (Vim 9 visuals & performance), and `#8` (daily dev-tools workflow alignment).
- **Looking to fix one specific annoyance**: Skip straight to the chapter matching your symptom:
  - **Fresh install—unsure which extensions to pick, X11 vs. Wayland, or high GNOME memory usage** → Go to [#1](/en/2026/04/02/linux-tools/gnome-setup/).
  - **Mismatched blur opacity between Nautilus and Nemo, Nautilus not blurring on 22.04, or top-bar artifacts** → Go to [#2](/en/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) for `WM_CLASS` casing, X11 color depth, and `hacks-level=3`.
  - **`fonts.conf` `<alias>` stuck falling back to `Noto Sans CJK SC`, blank color emoji, broken Chrome `Ctrl+C`, or broken `Win+D`** → Go to [#3](/en/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/).
  - **Blinding white Qt5 apps, or Chrome reverting manual edits to `Preferences` on restart** → Go to [#4](/en/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) for the `qt5ct` palette and offline Chrome script.
  - **Black screen after changing GRUB wallpaper, customizing GDM safely across updates, or Bash `trap RETURN` unbound-variable errors** → Go to [#5](/en/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/).
  - **Fast C/C++ + Markdown Vim environment without compiling YCM** → Go to [#6](/en/2026/04/01/linux-tools/vimplus-setup/).
  - **Staying on classic Vim 9 + `vimplus` instead of migrating to Neovim, while adding Catppuccin dark frosted glass and large-file freeze protection** → Go to [#7](/en/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/).
  - **Want to unify VS Code / Cursor polish, a plugin-free `tmux` pill status bar, a `git-delta` / `fzf` / `zoxide` workflow chain, and Typora / Guake / gedit in one pass** → Go to [#8](/en/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/).

👉 Start with the fundamentals: [Ubuntu 22.04 GNOME Desktop Configuration Guide](/en/2026/04/02/linux-tools/gnome-setup/) | Or jump straight into visual unification: [Desktop Visual Foundation, Frosted Glass Blur, and Dual File Manager Pitfalls](/en/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)

---

## One-Command Replication & Open-Source Repository

Every terminal, editor, IDE, desktop theming configuration, and lean software list from this series has been packaged into a zero-dependency (pure Python 3 standard library) modular migration repository and open-sourced, verified on both **Ubuntu 22.04 (GNOME 42 / Python 3.10)** and **Ubuntu 24.04 (GNOME 46 / Python 3.12)**:

- Open-source repository: **https://github.com/hippo0913/dotfiles**
- Supports an interactive menu (`./run.py`), CLI-only suite (`--profile cli`), full desktop suite (`--profile desktop`), read-only diagnostics (`--check`), zero-write preview (`--dry-run`), offline asset bundle (`--assets-tar`), plus automatic timestamped backups and a one-click rollback script (`restore.sh`).

```bash
git clone https://github.com/hippo0913/dotfiles.git ~/dotfiles
cd ~/dotfiles
./run.py --check                  # Run read-only diagnostics first
./run.py --dry-run --profile cli  # Preview changes without writing
./run.py                          # Launch interactive menu to install selectively
```

---

*Changelog: On 2026-12-04, added gedit / Chrome contrast pitfalls under translucent GTK3 themes and the zero-dependency one-command replication repository (`hippo0913/dotfiles`). All 8 parts have been verified on both Ubuntu 22.04 and 24.04 hardware.*
