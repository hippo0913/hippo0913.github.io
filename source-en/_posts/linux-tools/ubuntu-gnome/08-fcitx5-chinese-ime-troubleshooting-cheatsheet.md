---
title: "Ubuntu Fcitx5 Troubleshooting: Chrome, VS Code & Qt5"
date: 2026-12-10 20:15:00
updated: 2026-12-10 20:15:00
tags:
  - Linux
  - Workflow
categories:
  - Linux Tools
series: ubuntu-gnome
series_index: 10
description: "Ubuntu 22.04/24.04 Fcitx5 cheatsheet: fix im-config & IBus conflicts, missing GTK/Qt5 frontends, Chrome/VS Code Wayland IME, Preedit, and Rime."
cover: /img/ubuntu-gnome/08-fcitx5-troubleshooting-cover.webp
---

After installing `fcitx5` on Ubuntu GNOME, the usual problem is rarely a complete outage—it is **app-specific breakage**. Chinese input works fine in the terminal and text editors, but switching to Chrome, VS Code, Qt5 apps, or Snap/AppImage packages leaves `Ctrl+Space` unresponsive or pins the candidate popup to the bottom-left corner of the screen.

This guide skips font pairing and dark theme styling (see [Font Stack, Strict `fontconfig` Binding, `fcitx5`, and Shortcut Pitfalls](/en/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)). Instead, it is structured as a quick lookup cheatsheet following **symptom → root cause → minimal fix → verification**. Package names, file paths, and diagnostic outputs were verified on **Ubuntu 22.04.5 LTS (`fcitx5 5.0.14` + `fcitx5-rime 5.0.11` + GNOME X11)**, with **Ubuntu 24.04 / Wayland** differences called out where relevant. Companion templates live in [`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit) (`--only fonts-ime`).

| Common Symptom | Likely Root Cause | Jump To |
| :--- | :--- | :-: |
| Tray icon shows up right after install, but no app switches to Chinese | `im-config` still points to `ibus`, or session env vars never loaded | [2. Env Vars & IBus Conflicts](#2-Cannot-Toggle-Chinese-Input-im-config-and-IBus-Conflicts) |
| Terminal accepts Chinese, but GTK or Qt5 apps ignore input completely | Missing `fcitx5-frontend-gtk3/gtk4/qt5` packages, or app bundles private Qt libs | [3. Missing GTK & Qt Frontends](#3-Missing-GTK-and-Qt-Frontends-or-Bundled-Qt5-Libraries) |
| Chrome / VS Code / Electron fail to type Chinese or misplace candidates on Wayland | Electron / Chromium Wayland IME protocol not enabled, or blocked by Snap sandbox | [4. Chrome & VS Code Fixes](#4-Chrome-VS-Code-and-Electron-Fixes-on-X11-and-Wayland) |
| `Ctrl+C` breaks in Chrome's address bar, or input mode leaks across windows | Inline `Preedit` conflicts with Omnibox selection, or `ShareInputState` is still on | [5. Preedit & Shortcut Conflicts](#5-Preedit-Key-Swallowing-Cross-Window-State-Leaks-and-Shortcut-Conflicts) |
| `fcitx5-rime` ignores schema edits, or reverts to default Pinyin on restart | Rime Deploy was never triggered, or a YAML indentation error caused a silent fallback | [6. Rime & Hot Reload](#6-Broken-fcitx5-rime-Deployments-and-Daemon-Restarts) |

<!-- more -->

---

## 1. Run a 30-Second Diagnostic Before Editing Configs

Resist the urge to edit `/etc/profile` or `~/.bashrc` right away. Fcitx5 ships with `fcitx5-diagnose`; combined with `im-config` and an environment check, you can pinpoint in 30 seconds whether the fault lies in the daemon, session variables, or frontend plugins:

```bash
# 1. Check current session type and core IM environment variables
echo "SESSION=$XDG_SESSION_TYPE"
env | grep -E '^(GTK_IM_MODULE|QT_IM_MODULE|XMODIFIERS|SDL_IM_MODULE)=' | sort

# 2. Check active input method framework (line 1 = system default, line 2 = user active)
im-config -m | head -n 2

# 3. List installed fcitx5 frontend packages
dpkg -l 'fcitx5-frontend-*' 2>/dev/null | awk '/^ii/{print $2, $3}'

# 4. Run fcitx5-diagnose and filter for daemon status and GTK3/Qt5 frontend issues
LC_ALL=C fcitx5-diagnose | grep -E '^#|not running|Cannot find'
```

On a healthy Ubuntu 22.04 X11 desktop, the first three commands should output something close to this:

```text
SESSION=x11
GTK_IM_MODULE=fcitx
QT_IM_MODULE=fcitx
XMODIFIERS=@im=fcitx
---
default
fcitx5
---
fcitx5-frontend-gtk2:amd64 5.0.12-1
fcitx5-frontend-gtk3:amd64 5.0.12-1
fcitx5-frontend-gtk4:amd64 5.0.12-1
fcitx5-frontend-qt5 5.0.10-1build1
```

If any line is missing, still reports `ibus`, or `fcitx5-diagnose` prints `Fcitx5 is not running`, jump straight to the matching section below. Note that on Ubuntu 22.04, `fcitx5-diagnose` always warns about missing Qt4 modules and GTK4 `immodules.cache` (22.04 does not ship Qt4, and GTK4 does not use that cache file)—ignore those two warnings.

---

## 2. Cannot Toggle Chinese Input: `im-config` and IBus Conflicts

### 1. Symptom and Root Cause

Ubuntu GNOME ships with `ibus` enabled by default. After installing `fcitx5` via `apt`, launching it manually puts the icon in the tray, yet after logging back in `GTK_IM_MODULE` and `QT_IM_MODULE` remain unset or still point to `ibus`, so the toggle shortcut does nothing.

### 2. Minimal Fix

Switch the user-level framework to `fcitx5` and make sure the variables load before the graphical session starts. **Do not put `IM_MODULE` exports in `~/.bashrc`**—`.bashrc` only applies to interactive shells, so Chrome and VS Code launched from desktop shortcuts never see those variables.

```bash
# 1. Set the current user's input method framework to fcitx5
im-config -n fcitx5

# 2. Confirm the setting was written to ~/.xinputrc
cat ~/.xinputrc
```

If `env` still misses these variables in your graphical session (common in custom desktop setups or Wayland sessions), add a systemd user environment file at `~/.config/environment.d/fcitx5.conf` and log out and back in:

```ini
# Keep all entries on X11; see Section 4 for pure Wayland sessions
GTK_IM_MODULE=fcitx
QT_IM_MODULE=fcitx
XMODIFIERS=@im=fcitx
SDL_IM_MODULE=fcitx
```

{% note info %}
**Set the value to `fcitx`, not `fcitx5`**: Fcitx5's GTK and Qt frontend modules intentionally keep the `fcitx` module identifier (you can verify in `/usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules.cache` that `im-fcitx5.so` registers both `fcitx` and `fcitx5`). Using `fcitx` gives the widest compatibility.
{% endnote %}

### 3. Should You Run `apt purge ibus`?

**Do not purge `ibus` or its libraries.** On Ubuntu GNOME, `ubuntu-desktop` and `gnome-shell` depend on core `ibus` components, and purging it can pull out desktop packages along with it. Switch frameworks with `im-config -n fcitx5` and confirm `pgrep -a ibus-daemon` shows no competing daemon.

---

## 3. Missing GTK and Qt Frontends or Bundled Qt5 Libraries

### 1. Missing Distro Frontend Packages

Terminals like GNOME Terminal and Terminator use GTK3, older apps may use GTK2, newer GNOME apps use GTK4, and many GUI tools rely on Qt5 or Qt6. Whichever frontend package is missing, apps built on that toolkit cannot receive Fcitx5 input.

```bash
# Install all common frontends on Ubuntu 22.04
sudo apt update
sudo apt install -y \
  fcitx5-frontend-gtk2 \
  fcitx5-frontend-gtk3 \
  fcitx5-frontend-gtk4 \
  fcitx5-frontend-qt5

# Also install the Qt6 frontend on Ubuntu 24.04 (not in 22.04 default repos)
sudo apt install -y fcitx5-frontend-qt6
```

Confirm the core `.so` plugins are in place:

```bash
ls -l \
  /usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules/im-fcitx5.so \
  /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so
```

### 2. Third-Party Qt Apps Bundling Private Qt Libraries (AppImages & Commercial Tools)

This is one of the most common Linux desktop traps. `fcitx5-frontend-qt5` is installed system-wide, yet certain self-contained Qt applications (proprietary clients, older visualization tools, or custom Qt5 builds) still refuse Chinese input.

The cause is simple: they ship their own private `libQt5Core.so` and `plugins/platforminputcontexts/` directory inside the app bundle and never look under `/usr/lib/x86_64-linux-gnu/qt5/plugins/`.

Diagnose and test a fix in two steps:

```bash
# 1. Locate the app's bundled platforminputcontexts directory (replace with actual install path)
find /opt/<app-dir> -type d -name platforminputcontexts 2>/dev/null

# 2. After confirming compatible Qt versions, symlink the system fcitx5 Qt5 plugin to test
ln -s /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so \
  /opt/<app-dir>/plugins/platforminputcontexts/
```

If the bundled Qt ABI does not match the system `libQt5Core`, launching the app from a terminal prints `Cannot mix incompatible Qt library`. Remove the symlink if that happens, install a version-matched plugin instead, or use `QT_IM_MODULE=xim` as a temporary workaround (it lets you type, though the candidate box will not track the cursor). For unifying Qt5 dark themes alongside these env vars, see [Terminal CLI, Qt5 Unification, VS Code/Cursor, and Chrome Alignment](/en/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/).

---

## 4. Chrome, VS Code, and Electron Fixes on X11 and Wayland

### 1. Identify Whether You Are on X11 or Wayland

```bash
echo "$XDG_SESSION_TYPE"
```

- **X11 (typical on Ubuntu 22.04 or after GPU driver fallback)**: Once the three env vars (`GTK_IM_MODULE=fcitx`, `QT_IM_MODULE=fcitx`, `XMODIFIERS=@im=fcitx`) are active in the graphical session, official `.deb` builds of Chrome and VS Code usually work out of the box without Snap sandboxing in the way.
- **Wayland (default on many Ubuntu 24.04 installs)**: Chromium and Electron apps either run under XWayland or launch in native Wayland mode without enabling the `text-input` IME protocol—resulting in **English typing only, no Chinese toggle, or a candidate window stuck in the top-left corner**.

### 2. Wayland Launch Flags for Electron and Chromium

The Wayland flags below follow Chromium and Fcitx5 documentation plus common community fixes (our primary test box runs GNOME X11, and behavior varies across compositors—test once from a terminal before making changes permanent):

```bash
# Test VS Code from a terminal first (persist in .desktop once confirmed)
code --ozone-platform=wayland --enable-wayland-ime

# Test Google Chrome from a terminal (ozone-platform is required for native Wayland)
google-chrome --ozone-platform=wayland --enable-wayland-ime
```

On newer Chromium / Electron builds that support `text-input-v3`, you can also pass `--wayland-text-input-version=3`. Once verified, remember that official Ubuntu `.deb` packages **do not read** Arch Linux's `~/.config/chrome-flags.conf` or `code-flags.conf`. Copy the system `.desktop` files into your user directory and edit their `Exec=` lines instead:

```bash
mkdir -p ~/.local/share/applications
cp /usr/share/applications/google-chrome.desktop ~/.local/share/applications/
cp /usr/share/applications/code.desktop ~/.local/share/applications/
# Edit the user .desktop files above and append --ozone-platform=wayland --enable-wayland-ime to Exec=
```

In Chrome, you can also open `chrome://flags` and set `Preferred Ozone platform` (`#ozone-platform-hint`) to `Auto` or `Wayland`.

{% note warning %}
**GNOME Wayland vs. KDE / wlroots**: On compositors that implement `zwp_input_method`—such as **KDE Plasma (KWin), Sway, and Hyprland**—Fcitx5 docs recommend unsetting global `GTK_IM_MODULE=fcitx` and keeping only `XMODIFIERS=@im=fcitx` so native apps use Wayland `text-input`. **Ubuntu 24.04 GNOME (Mutter)** does not expose that protocol to third-party IMEs by default, so dropping `GTK_IM_MODULE` can break input altogether. If candidates drift on GNOME Wayland, install the **Input Method Panel (Kimpanel)** extension, or let Electron / VS Code run via XWayland (omit `--ozone-platform=wayland`) with standard IM env vars.
{% endnote %}

### 3. Snap Builds of VS Code and Browsers Ignoring Chinese Input

Many apps installed from Ubuntu's app store are Snap packages. If `.deb` apps accept Chinese fine while Snap apps fail, check how they were installed:

```bash
snap list | grep -E 'code|chromium|firefox'
```

Switch daily development tools (VS Code and Chrome) to their official `.deb` repositories. That single change eliminates most Snap sandbox issues affecting IME sockets, fonts, and proxy variables.

---

## 5. Preedit Key Swallowing, Cross-Window State Leaks, and Shortcut Conflicts

These issues do not block Chinese input entirely, but they disrupt daily coding. Almost all of them are fixed inside `~/.config/fcitx5/`:

| Symptom | Root Cause | Config Setting |
| :--- | :--- | :--- |
| `Ctrl+C` intermittently fails to copy from Chrome's address bar | Inline Preedit steals focus from Omnibox selection events | In `config` under `[Behavior]`, set `PreeditEnabledByDefault=False` |
| Chatting in Chinese in a browser, then typing Chinese accidentally in the terminal | Input state is shared across windows, or new windows default to active IME | In `config` under `[Behavior]`, set `ActiveByDefault=False` and `ShareInputState=No` |
| VS Code autocompletion hijacks `Ctrl+Space` | VS Code binds `Ctrl+Space` to `Trigger Suggest` by default | Pick one: rebind VS Code's suggest shortcut, or move Fcitx5 toggle to `Super+Space` |
| Blurry or tofu candidate fonts, or annoying popups every time you switch windows | Theme references a missing font; focus-in IME banner is enabled by default | In `conf/classicui.conf`, set `Font="Inter 11"`; in `config` `[Behavior]`, set `showInputMethodInformationWhenFocusIn=False` |

After editing `~/.config/fcitx5/config`, hot-reload from a desktop terminal:

```bash
fcitx5-remote -r
```

> Note: Running `fcitx5-remote` inside a headless SSH session or sandbox without a graphical DBus session fails with `Failed to create dbus connection`. Always run it from your active desktop terminal.

---

## 6. Broken `fcitx5-rime` Deployments and Daemon Restarts

When using `fcitx5-rime` (with schemas like Rime Ice or Clover Pinyin), edits to `~/.local/share/fcitx5/rime/default.custom.yaml` often appear to do nothing, or Rime unexpectedly falls back to the default Traditional Luna Pinyin schema after a restart.

Check these three things in order:

```bash
# 1. Validate YAML syntax across the Rime user directory (requires python3 + PyYAML)
python3 -c 'import os, glob, yaml; [yaml.safe_load(open(f)) for f in glob.glob(os.path.expanduser("~/.local/share/fcitx5/rime/*.yaml"))]; print("YAML OK")'

# 2. Inspect recent Rime build logs (look for error / invalid lines)
ls -lt /tmp/rime.fcitx-rime.* 2>/dev/null | head -n 5

# 3. Trigger hot reload; if the tray freezes or toggle keys die, restart the daemon
fcitx5-remote -r
# Force-recreate the daemon if still stuck (-d daemonize, -r replace existing instance)
fcitx5 -dr
```

Keep two frequent gotchas in mind:
- **Use strict 2-space indentation in `*.custom.yaml`—never mix tabs**: Any YAML syntax error causes Rime to silently skip that patch file, making your changes look completely ignored.
- **Run Rime "Deploy" after changing schemas**: `fcitx5-remote -r` only reloads Fcitx5's own config (`ReloadConfig`) and does not recompile Rime's `.bin` dictionaries. Right-click the tray icon and click **Deploy**, or invoke `org.fcitx.Fcitx.Rime1.Deploy` via `qdbus` / `dbus-send`.

---

## 7. One-Pass Verification and Rollback

After applying fixes and logging out and back in, run one final pass to confirm all four pieces are healthy:

```bash
# 1. Confirm fcitx5 is alive, DBus responds (returns 1 or 2), and no ibus conflict exists
pgrep -a fcitx5
fcitx5-remote
pgrep -a ibus-daemon || echo "no ibus-daemon conflict"

# 2. Confirm session env vars match the active framework
im-config -m | head -n 2
env | grep -E '^(GTK_IM_MODULE|QT_IM_MODULE|XMODIFIERS)=' | sort

# 3. Verify core GTK3 and Qt5 frontend plugin files exist
ls -l \
  /usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules/im-fcitx5.so \
  /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so
```

If a change made things worse, every edit stays inside your home directory and can be rolled back cleanly:

```bash
# 1. Switch back to the system default input method framework (e.g., Ubuntu's default ibus)
im-config -n default

# 2. Remove custom env file and user-level .desktop overrides (if created during troubleshooting)
rm -f ~/.config/environment.d/fcitx5.conf \
  ~/.local/share/applications/google-chrome.desktop \
  ~/.local/share/applications/code.desktop

# 3. Restore your fcitx5 config backup (assuming you backed up ~/.config/fcitx5 beforehand)
# rm -rf ~/.config/fcitx5 && cp -a ~/.config/fcitx5.bak ~/.config/fcitx5
```

---

**Related Reading**

- [Ubuntu Workstation Setup · Series Index](/en/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- [Font Stack, Strict `fontconfig` Binding, `fcitx5`, and Shortcut Pitfalls](/en/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)
- [Vim 9 + vimplus Troubleshooting: Truecolor, CoC & Blur](/en/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/)
- [Companion Open-Source Toolkit: hippo0913/ubuntu-dev-workstation-kit](https://github.com/hippo0913/ubuntu-dev-workstation-kit)
