---
title: "Ubuntu 22.04 GNOME Desktop Configuration Guide"
date: 2026-04-02 16:00:00
updated: 2026-11-30 21:35:00
tags:
  - Linux
categories:
  - Linux Tools
series: ubuntu-gnome
series_index: 1
description: "A practical GNOME desktop configuration guide for Ubuntu 22.04 (GNOME 42.9 on X11), covering animation tuning, themes, recommended extensions, gsettings tweaks, common pitfalls, and dconf backup/restore."
cover: /img/covers/linux-tools.webp
---

> hippo: A fresh Ubuntu desktop always feels half-finished until you dial it in. This guide walks through my complete GNOME setup—follow it top to bottom for a responsive, clean desktop.

---

## 1. Overview

GNOME is Ubuntu's default desktop environment. It works out of the box, but a few rough edges stand out immediately: no built-in system monitor, a bare-bones window switcher, and manual extension management.

This guide covers visual customization, GNOME extensions, and day-to-day configuration based on my setup (Ubuntu 22.04 LTS / GNOME 42.9 / X11). Follow along in order to get a polished, ergonomic desktop.

<!-- more -->

---

## 2. Check Your System Environment

Before making changes, inspect your current environment—several steps below depend on these details:

```bash
# OS release
lsb_release -a

# GNOME version
gnome-shell --version

# Session type (X11 or Wayland; affects compatibility for some extensions)
echo $XDG_SESSION_TYPE

# Installed extensions
gnome-extensions list
```

---

## 3. Speed Up Animations

You can speed up window animations using the GNOME Shell / St slowdown factor environment variable—no extra extensions required. Any value below `1.0` accelerates animations (for example, `0.75` reduces animation duration to 75% of the default).

Edit `/etc/environment` and add:

```ini
GNOME_SHELL_SLOWDOWN_FACTOR=0.75
```

Log out and log back in for the change to take effect. Why `/etc/environment`? GNOME Shell is launched by GDM (the display manager) and does not source shell startup files, whereas `/etc/environment` is read by PAM and applies across all login sessions. If you prefer disabling animations altogether, run:

```bash
gsettings set org.gnome.desktop.interface enable-animations false
```

---

## 4. Themes and Appearance

### 4.1 Core Appearance Settings

```bash
# GTK theme (Ubuntu's built-in blue variant)
gsettings set org.gnome.desktop.interface gtk-theme 'Yaru-blue'

# Icon theme
gsettings set org.gnome.desktop.interface icon-theme 'Yaru-blue'

# Dark mode
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'

# Window button layout (left: app icon; right: minimize, maximize, close)
gsettings set org.gnome.desktop.wm.preferences button-layout 'icon:minimize,maximize,close'

# Show weekday and seconds in the top bar clock
gsettings set org.gnome.desktop.interface clock-show-weekday true
gsettings set org.gnome.desktop.interface clock-show-seconds true
```

### 4.2 Installing Third-Party Themes

To use third-party themes such as Adw-gtk or Catppuccin, first enable the **User Themes** extension (covered in the next section). Place theme files in these directories:

| Type | Path | Notes |
|------|------|------|
| GTK 3 theme | `~/.themes/<theme-name>/gtk-3.0/` | Applied via `gtk-theme` in `gsettings` |
| GTK 4 / libadwaita theme | `~/.config/gtk-4.0/` | Copy or symlink the theme's `gtk.css`, `gtk-dark.css`, and `assets/` here |
| Shell theme | `~/.themes/<theme-name>/gnome-shell/` | Requires the **User Themes** extension |
| Icon theme | `~/.icons/` (or `~/.local/share/icons/`) | Applied via `icon-theme` |

Apply a third-party Shell theme:

```bash
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name '<theme-name>'
```

---

## 5. GNOME Extensions

### 5.1 Installation Methods

**Option 1: Extension Manager app (easiest, recommended)**

Ubuntu 22.04 ships a native GUI extension manager in the official repositories. It requires no browser plugin and avoids Firefox Snap sandboxing issues:

```bash
sudo apt install gnome-shell-extension-manager
```

Open **Extension Manager** from the application menu, switch to the **Browse** tab, search for any extension, and install it in one click.

**Option 2: Browser installation**

In Ubuntu 22.04's official repositories, the host connector package is named `chrome-gnome-shell` (it was renamed to `gnome-browser-connector` starting in Ubuntu 22.10):

```bash
sudo apt install chrome-gnome-shell
```

Install the **GNOME Shell integration** browser extension, then visit https://extensions.gnome.org to search and toggle extensions. If you use a Snap-packaged browser and hit connection errors, stick with Option 1.

**Option 3: Manual CLI installation**

```bash
# Download the extension archive
wget -O ext.zip "https://extensions.gnome.org/download-extension/UUID.shell-extension.zip?version_tag=TAG"

# Extract to the user extensions directory
mkdir -p ~/.local/share/gnome-shell/extensions/UUID
unzip ext.zip -d ~/.local/share/gnome-shell/extensions/UUID

# Restart GNOME Shell (X11 only; on Wayland, log out and back in)
killall -HUP gnome-shell

# Enable the extension
gnome-extensions enable UUID
```

### 5.2 Common Extension CLI Commands

```bash
gnome-extensions list              # List all installed extensions
gnome-extensions list --enabled    # List enabled extensions only
gnome-extensions info <UUID>       # Show extension metadata
gnome-extensions enable <UUID>     # Enable an extension
gnome-extensions disable <UUID>    # Disable an extension

# Uninstall by deleting the extension directory
rm -rf ~/.local/share/gnome-shell/extensions/<UUID>     # User-installed
sudo rm -rf /usr/share/gnome-shell/extensions/<UUID>    # System-installed
```

### 5.3 Recommended Extensions

Here are the 14 extensions I run daily:

| Extension | Purpose | Source |
|------|------|------|
| Applications Menu | Categorized app menu in the top bar | System built-in |
| User Themes | Load third-party GNOME Shell themes | System built-in |
| Native Window Placement | Compact window layout in Overview | System built-in |
| Ubuntu Dock | Left-side application dock | Ubuntu default |
| Vitals | System monitor (temperature, CPU, memory) | Manual install |
| Coverflow Alt-Tab | 3D Alt+Tab window switcher | Manual install |
| AppIndicator Support | System tray icon support | Manual install |
| Logo Menu | Distro logo quick menu in the top-left corner | Manual install |
| Lunar Calendar | Display the lunar calendar in the top bar | Manual install |
| Add to Desktop | Right-click action to send apps to the desktop | Manual install |
| Workspace indicator | Workspace switcher in the top bar | Manual install |
| Compiz windows effect | Wobbly window effect | Manual install |
| Compiz magic lamp | Genie/lamp minimize animation | Manual install |
| Lock screen background | Custom lock screen wallpaper | Manual install |

---

## 6. Useful gsettings Tweaks

### 6.1 Window Management

```bash
# Enable edge tiling (drag windows to screen edges to snap or maximize)
gsettings set org.gnome.mutter edge-tiling true

# Center newly opened windows
gsettings set org.gnome.mutter center-new-windows true

# Pin to 1 static workspace (disable dynamic workspaces if you rarely use multiple workspaces)
gsettings set org.gnome.mutter dynamic-workspaces false
gsettings set org.gnome.desktop.wm.preferences num-workspaces 1
```

### 6.2 File Manager (Nautilus)

```bash
# Show hidden files
gsettings set org.gnome.nautilus.preferences show-hidden-files true

# Default to list view
gsettings set org.gnome.nautilus.preferences default-folder-viewer 'list-view'
```

### 6.3 Custom Keyboard Shortcut Example

```bash
# Open Terminal with Ctrl+Alt+T
gsettings set org.gnome.settings-daemon.plugins.media-keys custom-keybindings \
  "['/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/']"
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ name 'Terminal'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ command 'gnome-terminal'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ binding '<Control><Alt>t'
```

---

## 7. Common Pitfalls

### 7.1 High GNOME Shell Memory Usage

```bash
# Check memory consumption
ps aux | grep gnome-shell

# Isolate conflicting extensions: disable all, then re-enable one by one
gnome-extensions list --enabled | while read ext; do gnome-extensions disable "$ext"; done
# Re-enable extensions one at a time to identify the culprit
```

### 7.2 X11 vs. Wayland

Ubuntu 22.04 defaults to Wayland, but several extensions (such as the Compiz animation extensions) work more reliably on X11. You can switch sessions using the gear icon at the bottom-right corner of the login screen:

- **X11**: Supports live Shell restarts via `killall -HUP gnome-shell` and offers broader extension compatibility.
- **Wayland**: Stronger security and smoother rendering, but some extensions are unsupported and a Shell crash requires logging back in.

If you rely on Compiz-style extensions, switch to X11.

### 7.3 Newly Installed Extensions Not Showing Up

Manually installed extensions require a GNOME Shell restart before they are detected:
- **X11**: Run `killall -HUP gnome-shell`.
- **Wayland**: Log out and log back in.

---

## 8. Backup and Restore

Once everything is configured, export your entire GNOME configuration with `dconf dump` (more complete than scattered `gsettings get` calls and directly replayable) alongside your enabled extension list:

```bash
# Export the list of currently enabled extensions
gnome-extensions list --enabled > ~/gnome-extensions.list

# Dump all desktop and extension settings under /org/gnome/
dconf dump /org/gnome/ > ~/gnome-dconf.ini
```

On a fresh machine, after installing the same extensions, restore all appearance, shortcut, and window settings in a single command:

```bash
dconf load /org/gnome/ < ~/gnome-dconf.ini
```

---

*Last updated: 2026-11-30*
---

## Series Navigation

- Index: [Ubuntu Workstation Setup · Series Index](/en/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- Next: [Ubuntu GNOME Dark Frosted-Glass Desktop Framework and Dual File Manager Blur Opacity Fix (22.04 / 24.04)](/en/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)
