---
title: "Ubuntu 22.04 GNOME Desktop Configuration Guide"
date: 2026-04-02 16:00:00
updated: 2026-12-17 13:20:00
tags:
  - Linux
categories:
  - Linux Tools
series: ubuntu-gnome
series_index: 1
description: "Ubuntu 22.04 GNOME 42.9 / X11 desktop setup & lag fixes: extensions, gsettings, orca fix, gnome-shell memory guard, and Blur my Shell GPU benchmarks."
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

# Restart GNOME Shell (X11 only, cleanly restarted by systemd; on Wayland, log out and back in)
kill -TERM "$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"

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

## 7. Pitfalls and Performance Troubleshooting (Benchmarked Update)

This desktop setup runs on my daily-driver workstation (Ubuntu 22.04 LTS / GNOME 42.9 / X11 / RTX 4060 Ti). Over long uptimes, the three most noticeable issues are sluggish desktop responsiveness, choppy window switching, and elevated GPU usage. Below are the three root causes from an actual debugging session and how to fix each one.

### 7.1 Unexplained Desktop Lag and High Context Switches: Check for an Accidental `orca` Screen Reader

GNOME binds `Alt+Super+S` to the `orca` screen reader by default, which is easy to hit by accident. Once enabled, `gnome-session-binary` starts `orca` automatically on every login. On my machine, it sat resident at `768MiB` of memory (`624MiB` in Swap) while continuously listening to AT-SPI accessibility events across all desktop windows and terminals. Combined with swap paging, that pushed system-wide context switches to `43k~66k/s` and hardware interrupts to `24k~33k/s`.

Check whether it is enabled, then disable it and unbind the shortcut:

```bash
# Check if the screen reader was toggled on and whether orca is running
gsettings get org.gnome.desktop.a11y.applications screen-reader-enabled
pgrep -af orca

# Disable the screen reader and clear the Alt+Super+S shortcut to prevent accidental triggers
gsettings set org.gnome.desktop.a11y.applications screen-reader-enabled false
gsettings set org.gnome.settings-daemon.plugins.media-keys screenreader "[]"

# If you do not need screen reading, mark pyatspi manual (for AT-SPI tree scripts) before removing orca
sudo apt-mark manual python3-pyatspi
sudo apt-get remove -y orca
```

One gotcha to watch out for: if you run desktop automation or `pyatspi` scripts that depend on the AT-SPI accessibility tree, keep `org.gnome.desktop.interface toolkit-accessibility` set to `true`. Running `apt-mark manual python3-pyatspi` above ensures a later `apt autoremove` will not strip out `python3-pyatspi`.

### 7.2 Steady GNOME Shell Memory Growth (X11 + NVIDIA): Hourly Idle-Safe Auto-Reload

The `gnome-shell 42.9 + X11 + NVIDIA` stack on Ubuntu 22.04 suffers from a slow memory leak. After a few days without logging out, `gnome-shell` easily climbs past `3GiB` (on my workstation it hit `3,632MiB`, with `2,985MiB` pushed into Swap), causing heavy paging and stutter whenever you switch windows.

Start by inspecting memory usage and disabling extensions to rule out a leaking extension:

```bash
# Inspect gnome-shell RSS and Swap usage
pid="$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"
grep -E '^(VmRSS|VmSwap):' "/proc/${pid}/status"

# If you suspect a specific extension is leaking, disable all of them and test one by one
gnome-extensions list --enabled | while read -r ext; do gnome-extensions disable "$ext"; done
```

If `gnome-shell` still leaks memory with extensions disabled, add a `systemd --user` timer on X11 as a safety net. It only triggers a reload when `VmRSS + VmSwap >= 1536MiB` and the session is either locked or idle for at least 5 minutes, so it stays out of your way while you work.

This script deliberately sends `kill -TERM <MainPID>` instead of `killall -HUP` or `kill -9`. On GNOME 42.9, `org.gnome.Shell.Eval` is disabled and `SIGHUP` does not reload the Shell. By contrast, `SIGTERM` lets `gnome-shell` exit cleanly (exit 0), and `org.gnome.Shell@x11.service` (configured with `Restart=always` and `RestartSec=0ms` by default) restarts it immediately—no coredump, no dropped terminal sessions, and no `OnFailure` trigger that disables all extensions.

Create `~/.local/bin/gnome-shell-mem-guard.sh` and make it executable (`chmod +x`):

```bash
#!/usr/bin/env bash
# X11 only: cleanly reload gnome-shell when VmRSS+VmSwap exceeds threshold while locked or idle
set -euo pipefail

readonly THRESHOLD_MB="${THRESHOLD_MB:-1536}"
readonly MIN_IDLE_SEC="${MIN_IDLE_SEC:-300}"
DRY_RUN=0
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=1
fi

log() { printf '[gnome-shell-mem-guard] %s\n' "$*"; }

# Skip automatically on Wayland to avoid terminating the session and closing all windows
if ! systemctl --user is-active --quiet org.gnome.Shell@x11.service; then
  log "Skip: org.gnome.Shell@x11.service is not active (non-X11 session)."
  exit 0
fi

pid="$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service 2>/dev/null || true)"
if [[ -z "$pid" || "$pid" == "0" || ! -r "/proc/${pid}/status" ]]; then
  log "Skip: unable to locate active gnome-shell PID."
  exit 0
fi

total_mb="$(awk '/^VmRSS:/{r=$2} /^VmSwap:/{s=$2} END{printf "%d\n", int((r+s)/1024)}' "/proc/${pid}/status")"
if (( total_mb < THRESHOLD_MB )); then
  log "OK: gnome-shell (PID=${pid}) total=${total_mb}MiB < threshold=${THRESHOLD_MB}MiB."
  exit 0
fi

# If D-Bus queries fail, fall back conservatively to unlocked + 0s idle so work is never interrupted
locked=0
lock_out="$(gdbus call --session --dest org.gnome.ScreenSaver --object-path /org/gnome/ScreenSaver --method org.gnome.ScreenSaver.GetActive 2>/dev/null || true)"
if [[ "$lock_out" == *"(true,"* ]]; then
  locked=1
fi

idle_out="$(gdbus call --session --dest org.gnome.Mutter.IdleMonitor --object-path /org/gnome/Mutter/IdleMonitor/Core --method org.gnome.Mutter.IdleMonitor.GetIdletime 2>/dev/null || true)"
idle_ms="$(printf '%s' "$idle_out" | sed -En 's/.*uint64 ([0-9]+).*/\1/p')"
idle_sec=$(( ${idle_ms:-0} / 1000 ))

if (( locked == 0 && idle_sec < MIN_IDLE_SEC )); then
  log "Defer: total=${total_mb}MiB >= ${THRESHOLD_MB}MiB, user active (idle=${idle_sec}s)."
  exit 0
fi

if (( DRY_RUN == 1 )); then
  log "DRY-RUN: would send SIGTERM to PID=${pid} (total=${total_mb}MiB, locked=${locked}, idle=${idle_sec}s)."
  exit 0
fi

log "Reloading gnome-shell PID=${pid} (total=${total_mb}MiB, locked=${locked}, idle=${idle_sec}s)."
kill -TERM "$pid"
```

Pair it with `~/.config/systemd/user/gnome-shell-mem-guard.service` and `.timer`:

```ini
# ~/.config/systemd/user/gnome-shell-mem-guard.service
[Unit]
Description=Reload GNOME Shell (X11) when memory exceeds threshold while idle/locked
After=graphical-session.target

[Service]
Type=oneshot
Environment=THRESHOLD_MB=1536
Environment=MIN_IDLE_SEC=300
ExecStart=%h/.local/bin/gnome-shell-mem-guard.sh
```

```ini
# ~/.config/systemd/user/gnome-shell-mem-guard.timer
[Unit]
Description=Hourly GNOME Shell (X11) memory leak guard timer

[Timer]
OnCalendar=hourly
RandomizedDelaySec=120
Persistent=false

[Install]
WantedBy=timers.target
```

Enable the timer and run a `--dry-run` check:

```bash
systemctl --user daemon-reload
systemctl --user enable --now gnome-shell-mem-guard.timer
~/.local/bin/gnome-shell-mem-guard.sh --dry-run
# Sample output:
# [gnome-shell-mem-guard] OK: gnome-shell (PID=1544621) total=454MiB < threshold=1536MiB.

# Inspect hourly run logs
journalctl --user -u gnome-shell-mem-guard.service -n 20
```

Keep two real-world caveats in mind: first, this **only applies to X11 sessions** (sending `SIGTERM` to `gnome-shell` on Wayland kills every GUI app in the session, which is why the script checks and exits early on non-X11 sessions). Second, although an X11 reload preserves open windows and terminal processes, the screen still flashes black for `1~2` seconds—so keep the lock-screen or 5-minute idle guard enabled to avoid interrupting coding or screen recordings.

### 7.3 High GPU Usage in `Blur my Shell`: The Cost and Trade-Off of `hacks-level=3`

If you run `Blur my Shell` (tested on v47 under GNOME 42.9; newer GNOME 45+ releases differ internally) and enabled `hacks-level=3` for frosted-glass terminals, look at `_update_clipped_redraws` in `~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/extension.js`. When `HACKS_LEVEL === 3`, the extension calls `Meta.add_clutter_debug_flags(..., DISABLE_CLIPPED_REDRAWS, null)`, disabling partial compositor redraws so even a single blinking cursor triggers a full-screen redraw.

In an isolated parameter test on the same RTX 4060 Ti, turning off `hacks-level=3` and switching to static top-bar/dock blur dropped GPU usage from `37% / 1211MiB` to `17~20% / 979MiB`. If you want frosted-glass terminals while cutting GPU load roughly in half, the simplest compromise is lowering `hacks-level` from `3` to `1` while keeping application blur enabled:

```bash
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 1
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/blur true
```

If you prefer full dynamic blur and have plenty of GPU headroom, leave `hacks-level=3` on and rely on the hourly memory guard from Section 7.2.

### 7.4 Before vs. After: 14.5-Hour Overnight Benchmark

Here are the whole-system measurements after removing `orca`, enabling the Section 7.2 memory guard, and **keeping full dynamic `Blur my Shell` enabled** over a 14.5-hour overnight run (measured under normal full-system workload, separate from the isolated blur-level comparison in Section 7.3):

| Metric | Before | After (Measured) |
| :--- | :--- | :--- |
| Context switches (`cs`) | `43k~66k/s` | `23k~26k/s` (cut by more than half) |
| Interrupts (`in`) | `24k~33k/s` | `15k~16.5k/s` |
| CPU idle / 15m load avg | `82%~84%` / `2.37` | `90%~91%` / `1.58` |
| `gnome-shell` total memory (RSS+Swap) | `3,632MiB` | `451MiB` (after 14.5h overnight) |
| GPU usage / temp (with blur kept on) | `40%` / `55°C` | `36%` / `50°C` |
| `zram0` Swap usage | `98%` (`15.3/15.6GiB`) | `88%` (`13.7/15.6GiB`) |

One final note: if `zram0` Swap stays above 80% after cleaning up the desktop layer, `gnome-shell` is usually no longer the culprit. Check long-running browser windows, IDEs, and local containers with `ps` or `smem`.

### 7.5 X11 vs. Wayland and Manually Reloading Extensions

Ubuntu 22.04 defaults to Wayland, though some visual extensions and older tools behave more reliably on X11 (switchable via the gear icon in the bottom-right corner of the login screen). When you install an extension manually or want to reload the desktop immediately:

- **X11**: Send `SIGTERM` so systemd cleanly restarts the Shell (preserving all open windows and terminal processes):
  ```bash
  kill -TERM "$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"
  ```
- **Wayland**: In-place Shell reloads are not supported; log out and log back in after modifying low-level extensions.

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

*Last updated: 2026-12-17*
---

## Series Navigation

- Index: [Ubuntu Workstation Setup · Series Index](/en/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- Next: [Ubuntu GNOME Dark Frosted-Glass Desktop Framework and Dual File Manager Blur Opacity Fix (22.04 / 24.04)](/en/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)
