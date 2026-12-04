---
title: "Ubuntu GNOME Dark Frosted-Glass Desktop Framework and Dual File Manager Blur Opacity Fix (22.04 / 24.04)"
date: 2026-12-03 18:10:00
updated: 2026-12-03 22:05:00
tags:
  - Linux
categories:
  - Linux Tools
series: ubuntu-gnome
series_index: 2
description: "Tested on Ubuntu 22.04 and 24.04: build a dark frosted-glass GNOME desktop with Fluent-round-Dark, Colloid-Dark, native XML day/night wallpaper, and Blur my Shell, then diagnose and quantitatively fix the opacity mismatch between Nautilus and Nemo."
cover: /img/ubuntu-gnome/01-blur-cover.webp
---

> hippo: I previously wrote an introductory [Ubuntu 22.04 GNOME Desktop Configuration Guide](/en/2026/04/02/linux-tools/gnome-setup/) covering Extension Manager, User Themes, and essential `gsettings` tweaks. After living with Ubuntu's default blue-gray desktop for a while, though, it still felt disjointed—so I overhauled both my primary workstation and my secondary dev box into a cohesive **Dark Frosted Glass + warm-to-cool sunset-island** setup.

This is Part **2** of the workstation series (and the first hands-on visual overhaul guide). We start by laying down a solid visual foundation: automated snapshot backups with one-command rollback, the GTK/Shell/icon/cursor trio and floating Dock, a native GNOME XML day/night wallpaper with zero background daemons, cross-version `Blur my Shell` tuning, and finally a deep-dive fix for the most maddening visual bug in the stack—**mismatched frosted-glass opacity when single-pane Nautilus and dual-pane Nemo sit side by side**.

Here are the two real-world test machines used throughout this guide (all version-specific settings below target these two baselines):

| Dimension | Primary Box (Env A) | Secondary Dev Box (Env B) |
| :--- | :--- | :--- |
| OS Release | Ubuntu 22.04.5 LTS (Jammy Jellyfish) | Ubuntu 24.04.5 LTS |
| Desktop Session | GNOME Shell 42.9 (X11 / Mutter) | GNOME Shell 46.0 (X11) |
| Blur Extension | Blur my Shell v47 | Blur my Shell v78 |
| File Managers | Nautilus 42 (GTK3) + Nemo | Nautilus 46 (GTK4 / libadwaita) + Nemo |
| Primary Terminal | Terminator 2.1.1 | Terminator 2.1.3 |

The design goal is straightforward: **a warm, calm sea by day transitioning into a cool blue-violet twilight island at night**. The top bar, Dock, file managers, terminals, and system utilities share a unified deep-charcoal frosted glass aesthetic, while browsers and content views stay completely opaque to keep long coding sessions comfortable on the eyes.

<!-- more -->

---

## 1. Safety Net First: One-Click Snapshot Backup and `restore.sh`

The biggest risk when tweaking GNOME is mangling GTK CSS or `dconf` halfway through with no clean way back. Our non-negotiable engineering rule: **snapshot everything before changing a single setting, and bundle an executable `restore.sh` right inside the backup directory**.

The script below dumps the entire `/org/gnome/` `dconf` tree alongside `~/.config/gtk-3.0`, `~/.config/gtk-4.0`, and `~/.config/terminator/config` into `~/.local/share/desktop-theme-backup-<timestamp>/` (using `cp -a` to preserve GTK4 theme symlinks common on 24.04), then generates a self-contained `restore.sh` with no hardcoded paths:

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
echo "Restored GNOME / GTK / Terminator config from $BDIR; run nautilus -q or log out and back in."
EOF

chmod +x "$BDIR/restore.sh"
echo "Snapshot saved to: $BDIR"
```

Save this as `backup-desktop.sh` and run it once. Now you have a reliable rollback checkpoint before touching anything.

---

## 2. Core Theme Trio and Floating Dock

Part 1 ([Ubuntu 22.04 GNOME Desktop Configuration Guide](/en/2026/04/02/linux-tools/gnome-setup/)) already walked through enabling **User Themes** and **Dash to Dock** via Extension Manager. Here we install the final dark theme trio directly into user-space directories so `/usr/share` stays untouched:

### 2.1 Installing the Theme Trio

**1. GTK / GNOME Shell Theme: `Fluent-round-Dark`**

From `vinceliuice/Fluent-gtk-theme`, its rounded corners and subtle edge highlights make an ideal base for dark frosted glass:

```bash
git clone --depth=1 https://github.com/vinceliuice/Fluent-gtk-theme.git /tmp/Fluent-gtk-theme
cd /tmp/Fluent-gtk-theme
# On 22.04, install the rounded dark theme into ~/.themes/
./install.sh -c dark --tweaks round
# On 24.04, append -l to also wire up GTK4 / libadwaita
```

**2. Icon Theme: `Colloid-Dark` (Classic Sky-Blue Folders)**

From `vinceliuice/Colloid-icon-theme`, passing `-t default` intentionally preserves the classic sky-blue folders—they stand out cleanly against deep-charcoal frosted windows and match the sky-blue accents we use later in the terminal and Qt5:

```bash
git clone --depth=1 https://github.com/vinceliuice/Colloid-icon-theme.git /tmp/Colloid-icon-theme
cd /tmp/Colloid-icon-theme
./install.sh -t default
```

**3. Cursor Theme: `Bibata-Modern-Ice` (32px)**

Download `Bibata-Modern-Ice.tar.xz` from the `ful1e5/Bibata_Cursor` releases page and extract it to `~/.icons/` (or `~/.local/share/icons/`). Its crisp white-edged ice-blue finish tracks effortlessly across dark wallpapers and code editors, and `cursor-size=32` hits the right visual weight.

### 2.2 Applying the Themes and Tuning Dash to Dock

Once all three packages are in place, apply the theme trio and configure the floating Dock in one pass via `gsettings`:

```bash
# Enable dark preference and apply the theme trio
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'
gsettings set org.gnome.desktop.interface gtk-theme 'Fluent-round-Dark'
gsettings set org.gnome.desktop.interface icon-theme 'Colloid-Dark'
gsettings set org.gnome.desktop.interface cursor-theme 'Bibata-Modern-Ice'
gsettings set org.gnome.desktop.interface cursor-size 32

# Enable User Themes and apply the Shell theme
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name 'Fluent-round-Dark'

# Dash to Dock floating cool-gray translucent pill settings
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

Three details worth noting:
- `transparency-mode='FIXED'`: Dynamic transparency snaps the Dock to a solid bar whenever a window is maximized, which looks jarring. Locking it to a fixed translucent layer and letting `Blur my Shell` handle the blur produces a much steadier look.
- `background-color='#141720'` + `background-opacity=0.25`: Adds a restrained cool blue-gray tint instead of flat black—blending into the twilight island palette without swallowing the wallpaper behind it.
- `extend-height=false` + `dash-max-icon-size=36` + `running-indicator-style='DOTS'`: A compact bottom-centered pill with minimal dot indicators maximizes vertical space for code.

![Real-hardware look of Fluent-round-Dark paired with Colloid-Dark classic sky-blue folders](/img/ubuntu-gnome/01-colloid-dark-folders.webp)

---

## 3. Native GNOME XML Day/Night Wallpaper (Zero Daemons, Zero CPU)

Many people reach for third-party wallpaper daemons or `cron` jobs to switch wallpapers by time of day. You don't need them: GNOME's `gnome-desktop` natively supports **timeline XML wallpapers**, letting the compositor drive static periods and crossfades straight from the system clock with **zero background processes and zero idle CPU overhead**.

Place a warm/cool wallpaper pair of the same scene in `~/Pictures/Wallpapers/Sunset/`:
- `sunset-calm-sea.jpg`: warm calm ocean for daytime;
- `twilight-island-sea.jpg`: deep blue-violet twilight island for nighttime.

Then create `~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml` in the same directory:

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

  <!-- 06:00 - 17:30: warm daytime calm sea (11.5h = 41400s) -->
  <static>
    <duration>41400.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</file>
  </static>

  <!-- 17:30 - 18:30: smooth sunset crossfade (1h = 3600s) -->
  <transition type="overlay">
    <duration>3600.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</to>
  </transition>

  <!-- 18:30 - 05:30: nighttime blue-violet twilight island (11h = 39600s) -->
  <static>
    <duration>39600.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</file>
  </static>

  <!-- 05:30 - 06:00: dawn transition back to daytime (0.5h = 1800s) -->
  <transition type="overlay">
    <duration>1800.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</to>
  </transition>
</background>
```

{% note warning %}
**Pitfall**: GNOME's XML wallpaper parser **does not expand `~` or `$HOME`**—`<file>`, `<from>`, and `<to>` must use absolute paths. After copying the template above, replace `/home/<user>` with your actual `$HOME` path (for example: `sed -i "s|/home/<user>|$HOME|g" ~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml`).
{% endnote %}

### How the Timeline and `<transition type="overlay">` Work

The four durations sum to an exact 24-hour cycle: `41400.0 + 3600.0 + 39600.0 + 1800.0 = 86400.0` seconds.
- `<starttime>` anchors the cycle at `06:00:00` on a past date; GNOME computes `(now - starttime) mod 86400` to determine the current phase automatically.
- `<transition type="overlay">` linearly blends the `<from>` and `<to>` textures inside the compositor based on elapsed transition time. As you code between 17:30 and 18:30, the ocean backdrop gradually shifts from warm gold into deep twilight blue-violet without a jarring cut.

When applying the XML wallpaper, set both `picture-uri` and `picture-uri-dark` (under `prefer-dark`, GNOME only reads `picture-uri-dark`):

```bash
XML_URI="file://$HOME/Pictures/Wallpapers/Sunset/sunset-dynamic.xml"
gsettings set org.gnome.desktop.background picture-uri "$XML_URI"
gsettings set org.gnome.desktop.background picture-uri-dark "$XML_URI"
gsettings set org.gnome.desktop.background picture-options 'zoom'
```

![Day/night comparison of the native GNOME XML wallpaper: warm calm sea by day and blue-violet twilight island at night](/img/ubuntu-gnome/01-sunset-day-night.webp)

---

## 4. Cross-Version `Blur my Shell` Tuning (22.04 v47 vs. 24.04 v78)

**Blur my Shell** is the heart of the frosted-glass look. First, enable blur across the top panel (`panel`), Dock (`dash-to-dock`), Overview (`overview`), app folders (`appfolder`), lockscreen (`lockscreen`), and application windows (`applications`).

### Why You Must Use an Allowlist (`enable-all=false`) and Exclude Browsers

Resist the temptation to toggle **Blur all windows (`enable-all`)**. Enabling it globally reduces opacity on Chrome/Firefox, image viewers, and video players too—bright web pages bleed warm sea tones through text, and dark movie scenes pick up desktop icons underneath, straining your eyes and distorting color accuracy.

The clean engineering boundary is simple: **apply frosted glass only to file managers, terminals, and system utilities**, while keeping browsers and IDEs completely opaque. Here is the exact allowlist validated across both machines:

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

### Parameter Comparison: 22.04 (v47) vs. 24.04 (v78)

Over thirty versions separate the `Blur my Shell` releases on Ubuntu 22.04 and 24.04, bringing major changes to the rendering pipeline and perceptual tuning. Copying the exact same numbers across both produces visibly different results:

| Parameter / Mechanism | Ubuntu 22.04 (Blur my Shell v47) | Ubuntu 24.04 (Blur my Shell v78) | Tuning Rationale |
| :--- | :--- | :--- | :--- |
| `applications/opacity` | `190` (~74.5%) | `205` (~80.4%) | v78 darkens the blurred backdrop, so window opacity needs a slight bump to preserve text contrast |
| `brightness` | `1.0` | `0.6` in `pipeline_default` | v47 relies on dark window surfaces to dim the backdrop; v78 introduces reusable pipelines where dimming the blur layer adds frosted depth |
| `sigma` (blur radius) | `30` | `30` | 30px smooths out high-frequency wallpaper detail while preserving soft color gradients |
| `hacks-level` | **`3`** (disables clipped redraws) | Default | Eliminates vertical blur banding and ghosting on GNOME 42 + X11 + NVIDIA (`gnome-shell#2857`); laptops can drop to `2` if needed |
| `dynamic-opacity` | — | `false` (disabled) | Prevents distracting opacity jumps when windows gain or lose focus |

Apply the version-specific `applications` settings:

```bash
# --- Ubuntu 22.04 (Blur my Shell v47) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 190
dconf write /org/gnome/shell/extensions/blur-my-shell/brightness 1.0
dconf write /org/gnome/shell/extensions/blur-my-shell/sigma 30
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 3

# --- Ubuntu 24.04 (Blur my Shell v78) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 205
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/dynamic-opacity false
# In v78, set sigma=30 and brightness=0.6 under Extension Manager -> Blur my Shell -> Pipelines -> pipeline_default
```

{% note info %}
**Why recommend `hacks-level = 3` directly on 22.04 (GNOME 42 X11 + NVIDIA)?** In `Blur my Shell` v47, `hacks-level=1/2` only queues a repaint every 3 frames via `PaintSignals` without turning off Mutter/Clutter's clipped redraws (upstream `gnome-shell#2857`), and opening a new blurred window can clear repaint signals on older ones. As a result, partial-damage events—like an IME candidate popup sliding horizontally or a blinking terminal cursor—still freeze vertical blur stripes behind the window. Setting `hacks-level=3` enables `Clutter.DrawDebugFlag.DISABLE_CLIPPED_REDRAWS` at the compositor level, eliminating artifacts completely while **keeping full dynamic frosted glass intact**.

**Hardware trade-off**: On desktops with a discrete GPU, `hacks-level=3` adds negligible overhead and gives the cleanest result. On thin-and-light laptops where battery life matters, keep `hacks-level=2` to preserve clipped redraws, remove high-frequency partial-redraw terminals from the `applications` blur allowlist (relying on native terminal transparency or a dark background instead), and enable static panel blur (`panel/static-blur=true`) if desired.
{% endnote %}

### Small Patch for 22.04 v47: `blur-actor` Naming Consistency

While testing application blur on Ubuntu 22.04 with `Blur my Shell` v47, I ran into a subtle quirk in the extension source: open `~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js` and look at `set_window_opacity()`. It checks `child.name !== "blur-actor"` so it lowers opacity only on the window content and leaves the underlying blur layer untouched.

If your installed v47 copy constructs `new Clutter.Actor({ ... })` without an explicit `name: "blur-actor"` (or with a mismatched name), lowering window opacity also fades the blur layer itself, leaving the frosted effect weak and muddy. Verify and align the actor name:

```javascript
// ~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js
// Ensure the blur container name strictly matches the filter in set_window_opacity()
let blur_actor = new Clutter.Actor({
    name: "blur-actor",
    // ...keep existing properties
});

// Inside set_window_opacity(), child.name !== "blur-actor" protects the blur layer from being dimmed
```

After editing, reload GNOME Shell in an X11 session with `Alt + F2`, type `r`, and hit Enter (re-check this snippet if you later upgrade the extension in Extension Manager).

---

## 5. Deep Dive: Fixing the Blur Opacity Mismatch Between Nautilus and Nemo

Right after finishing the visual skeleton, I hit the most interesting—and counterintuitive—bug in the entire customization process.

### 5.1 Symptom

I keep two file managers in daily rotation: stock single-pane **Nautilus** for quick browsing, and dual-pane **Nemo** (`F3` toggles split view) for moving files across directories. Placing both side by side over the sunset ocean wallpaper immediately exposed a jarring mismatch:

- **Nemo** rendered a calm, deep-charcoal frosted surface with crisp text.
- **Nautilus** initially had **no blur at all** on 22.04. Even after getting blur enabled, on both 22.04 and 24.04 Nautilus looked **visibly more transparent and washed out** than Nemo right next to it, letting the warm sunset highlights bleed straight through the file list.

### 5.2 Diagnosing with X11 Tools: Let the Data Speak

Instead of guessing at CSS, inspect the windows directly with low-level X11 tools:

```bash
# 1. Click Nautilus and Nemo in turn to inspect X11 WM_CLASS (note the second field, res_class)
xprop WM_CLASS

# 2. Click both windows to inspect X11 color depth (24-bit opaque vs. 32-bit ARGB alpha)
xwininfo | grep -E "Window id:|Depth:"
```

The outputs from both machines immediately pointed to the answer:

```text
# Ubuntu 22.04 (GTK3 Nautilus 42 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "Org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24

# Ubuntu 24.04 (GTK4 Nautilus 46 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24
```

To quantify "visibly washed out," I also sampled two sets of pixels over the exact same screen coordinates on the sunset wallpaper using `libX11`'s `XGetImage`: final composited `RGB` from the Root window (measuring actual perceived brightness and color cast), and raw `ARGB` directly from each window's Pixmap (extracting the high 8-bit Alpha channel to see whether the window itself was already translucent before hitting the blur layer). Two stacked root causes snapped into focus right away.

### 5.3 Two Stacked Root Causes

1. **Root Cause A (Case-Sensitive Allowlist Matching)**:
   `Blur my Shell` matches the application allowlist against the second field of X11 `WM_CLASS` (`res_class`), and matching is **strictly case-sensitive**. On Ubuntu 22.04, GTK3 Nautilus 42 reports a capital `O`—**`Org.gnome.Nautilus`**—whereas GTK4 Nautilus 46 on 24.04 normalizes it to lowercase **`org.gnome.Nautilus`**. Listing only the lowercase variant meant 22.04 Nautilus never matched the allowlist at all.
2. **Root Cause B (`Depth 24` vs. `Depth 32` Double Translucency)**:
   Nemo uses a `Depth: 24` visual with no per-window alpha channel, so it always renders a 100% opaque surface and lets `Blur my Shell` apply a **single layer** of translucency and blur.
   Nautilus uses a `Depth: 32` ARGB visual (supporting native window alpha), and `Fluent-round-Dark` applies a semi-transparent `rgba(..., 0.5)` background to `.nautilus-window` in both its GTK3 and GTK4 stylesheets. Nautilus therefore suffers **theme translucency × extension opacity reduction**—compounding both layers, cutting effective opacity roughly in half, and letting bright wallpaper highlights blow through the file list.

This pipeline diagram lays out the rendering difference and the fix at a glance:

{% mermaid %}
flowchart LR
    subgraph NEMO["Nemo Normal Pipeline (Depth: 24)"]
        N1["Depth 24 Opaque Surface"] --> N2["Blur my Shell Single-Layer Opacity + Blur"] --> N3["Balanced Dark Frosted Glass"]
    end

    subgraph BEFORE["Nautilus Before Fix (Depth: 32 ARGB)"]
        B1["Depth 32 ARGB + Fluent rgba(..., 0.5)"] --> B2["Blur my Shell Second Opacity Pass + Blur"] --> B3["Double Translucency: Washed-Out Bleed"]
    end

    subgraph AFTER["Nautilus After Fix (Opaque CSS Override)"]
        A1["Depth 32 ARGB + GTK CSS Solid Alpha 255"] --> A2["Blur my Shell Single-Layer Opacity + Blur"] --> A3["Visually Identical to Nemo"]
    end
{% endmermaid %}

### 5.4 Complete Fix

The root-cause fix is clean and surgical: **include both casings in the allowlist, and override Nautilus's translucent theme background back to a solid dark surface in user-level GTK CSS** so `Blur my Shell` is the sole owner of window transparency.

#### Step 1: Include Both Casings in the Allowlist

Make sure the `whitelist` written in Section 4 includes both `'Org.gnome.Nautilus'` and `'org.gnome.Nautilus'` (the command in Section 4 already contains both).

#### Step 2 (Ubuntu 22.04 / GTK3): Add Overrides to `~/.config/gtk-3.0/gtk.css`

Write the following tested override rules into `~/.config/gtk-3.0/gtk.css` (keep the `:not(:hover):not(:active):not(:selected)` pseudo-classes so hover states and file selection highlights remain intact):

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

#### Step 3 (Ubuntu 24.04 / GTK4): Non-Destructively Wrap `~/.config/gtk-4.0/gtk.css`

On Ubuntu 24.04, Nautilus 46 runs on GTK4 / libadwaita, and installing `Fluent-round-Dark` typically creates `~/.config/gtk-4.0/gtk.css` as a symlink pointing to `~/.themes/Fluent-round-Dark/gtk-4.0/gtk.css`. **Never append directly through that symlink**, or you will mutate the upstream theme files and create headaches when updating or switching themes.

Instead, back up the symlink, replace it with a regular file that imports the upstream theme CSS via `@import`, and append solid background overrides for `.nautilus-window` underneath:

```bash
# Back up the original symlink first (remove only the link, leaving upstream theme files intact)
if [ -L "$HOME/.config/gtk-4.0/gtk.css" ]; then
  cp -P "$HOME/.config/gtk-4.0/gtk.css" "$HOME/.config/gtk-4.0/gtk.css.symlink.bak"
  rm "$HOME/.config/gtk-4.0/gtk.css"
fi
```

Then write `~/.config/gtk-4.0/gtk.css` (remember that CSS `@import url()` does not expand `~`—replace `/home/<user>` with your real home directory):

```css
@import url("file:///home/<user>/.themes/Fluent-round-Dark/gtk-4.0/gtk.css");

/* Override Nautilus 46 translucent base to opaque solid dark to eliminate double translucency with Blur my Shell */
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

#### Step 4: Quit and Restart Nautilus Completely

Nautilus runs as a persistent background service—clicking the close button will not reload GTK CSS. Shut down the background instance with `-q` before reopening it:

```bash
nautilus -q
```

### 5.5 Quantitative Verification: X11 `XGetImage` Pixel Sampling

After restarting with `nautilus -q`, place Nautilus and Nemo back over the exact same region of the sunset wallpaper and re-sample both composited background RGB and raw window ARGB alpha via `XGetImage`:

| Machine | Metric | Before Fix | After Fix | Reference Baseline (Nemo) |
| :--- | :--- | :--- | :--- | :--- |
| Ubuntu 22.04 | File-list background RGB over identical sunset coordinates | `RGB(241, 185, 158)` (severely washed-out warm cast) | **`RGB(90, 77, 71)`** | `RGB(91, 78, 70)` (delta ≤ 1 per channel) |
| Ubuntu 24.04 | Raw Nautilus window ARGB alpha channel | `130` / `192` (theme-induced translucency) | **`255`** (fully opaque base, single-layer blur) | Depth 24 opaque + single-layer blur |

Dropping from `RGB(241, 185, 158)` down to `RGB(90, 77, 71)` puts Nautilus within 1 unit per channel of Nemo's `RGB(91, 78, 70)`. Side by side, both file managers finally look like they belong to the exact same design system.

![Post-fix side-by-side capture of Nemo (left) and Nautilus (right) over the same sunset island wallpaper showing unified frosted-glass opacity](/img/ubuntu-gnome/01-nautilus-vs-nemo-before-after.webp)

---

## 6. One-Click Rollback and What's Next

If you ever want to revert every change from this guide cleanly, run the restore script generated in Section 1:

```bash
# Replace <timestamp> with your actual backup directory timestamp
~/.local/share/desktop-theme-backup-<timestamp>/restore.sh
nautilus -q
```

With that, our Ubuntu 22.04 / 24.04 dark frosted-glass skeleton, native day/night sunset wallpaper, and unified dual file managers are locked in. The moment you open a terminal and browser to write code, though, the next set of daily annoyances hits immediately: **blurry CJK rendering, misaligned CJK/Latin monospace columns, system `fontconfig` overrides ignoring your `fonts.conf`, and `Ctrl+C` silently failing in Chrome's address bar**.

In the next part, we tackle the full typography stack, strict `fontconfig` binding, dark `fcitx5` theming, and shortcut conflict debugging: [Font Stack, Strict `fontconfig` Binding, `fcitx5`, and Shortcut Pitfalls](/en/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/).

---

## Series Navigation

| # | Article | Summary |
| :---: | :--- | :--- |
| `#0` | [Ubuntu Workstation Setup · Series Index](/en/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Full series index, dual-machine baseline, and end-to-end architecture |
| `#1` | [Ubuntu 22.04 GNOME Desktop Configuration Guide](/en/2026/04/02/linux-tools/gnome-setup/) | Fundamentals: GNOME extensions, window ergonomics, and X11 vs. Wayland |
| `#2` | **Ubuntu GNOME Dark Frosted-Glass Desktop Framework and Dual File Manager Blur Opacity Fix (22.04 / 24.04)** | **Current post**: theme trio, native XML day/night wallpaper, Blur my Shell, and Nautilus/Nemo fix |
| `#3` | [Font Stack, Strict `fontconfig` Binding, `fcitx5`, and Shortcut Pitfalls](/en/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd, strict binding, and IME troubleshooting |
| `#4` | [Terminal CLI, Qt5 Unification, VS Code/Cursor, and Chrome Alignment](/en/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, qt5ct, editors, and offline-safe Chrome unification |
| `#5` | [End-to-End Boot and Lockscreen Loop: GRUB, Plymouth, GDM, and Lockscreen](/en/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | Bootloader menu, non-destructive GDM theming, lockscreen alignment, and rollback matrix |
| `#6` | [Ubuntu vimplus Setup and Configuration Guide](/en/2026/04/01/linux-tools/vimplus-setup/) | Terminal IDE stack: vimplus + coc.nvim + clangd and Markdown preview |
| `#7` | [No Neovim Required: Non-Invasively Turn Classic Vim 9 + vimplus into a Modern Dark Frosted-Glass Editor](/en/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Transparent Catppuccin Mocha, opaque rounded popups, pill statusline, and large-file freeze protection |
| `#8` | [End-to-End Ubuntu Dev Tools Visual & Workflow Unification: VS Code, Cursor, tmux, Git Delta, fzf, and Typora](/en/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Fine-tuned VS Code/Cursor, plugin-free tmux pill status bar, delta/fzf/fd/zoxide chain, and Typora/Guake/gedit polish |
