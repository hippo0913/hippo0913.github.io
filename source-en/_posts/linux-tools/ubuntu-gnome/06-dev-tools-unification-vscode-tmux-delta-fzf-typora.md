---
title: "End-to-End Ubuntu Dev Tools Visual & Workflow Unification: VS Code, Cursor, tmux, Git Delta, fzf, and Typora"
date: 2026-12-04 11:05:00
updated: 2026-12-04 14:15:00
tags:
  - Linux
categories:
  - Linux Tools
series: ubuntu-gnome
series_index: 8
description: "Verified on Ubuntu 22.04 and 24.04: unify VS Code, Cursor, plugin-free tmux, git-delta, fzf/fd/zoxide, Typora, Guake, and gedit around Catppuccin Mocha, Fluent-round-Dark, and Inter / HarmonyOS Sans SC / Sarasa typography."
cover: /img/ubuntu-gnome/06-devtools-cover.webp
---

In [Part 4](/en/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) we aligned the desktop shell and core CLI suite, and in [Part 7](/en/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) we turned classic Vim 9 + `vimplus` into a dark frosted-glass editor. Spend a full coding day on your workstation, though, and the final polish gap shows up across the **daily developer tools** you jump between constantly:

- VS Code and Cursor have a dark theme installed, yet line height feels cramped, whitespace dots clutter every word, and C/C++ `clangd` completion and formatting behave inconsistently across the two editors.
- Step inside a `tmux` split and Vim 9's 24-bit truecolor and LSP curly undercurls degrade immediately, while clipboard copy behaves unpredictably across local X11 and remote SSH sessions.
- `git diff` still outputs flat red/green walls of text, and finding files or jumping directories means manually chaining `find` and `cd`.
- Pop open Typora for docs, drop down Guake, or peek at a config file in gedit, and the visual cohesion breaks all over again.

This capstone aligns all four areas to the series' single visual language—**`Catppuccin Mocha` + `Fluent-round-Dark` + `#89b4fa` accent blue + `Inter` / `HarmonyOS Sans SC` / `Sarasa Term SC Nerd`**—verified end-to-end on both **Ubuntu 22.04 LTS (Vim 9.2 / tmux 3.2a)** and **Ubuntu 24.04 LTS (Vim 9.1 / tmux 3.4)**, with every edge case already baked into copy-paste-ready configs.

Here is the full rollout map:

| Module | Tools Covered | Core Changes | Config Paths |
| :--- | :--- | :--- | :--- |
| **Dual-IDE Polish** | VS Code / Cursor | Theme-scoped highlights, 2:1 CJK/Latin breathing room, large-file guard, GPU-accelerated terminal, unified `clangd` | `~/.config/{Code,Cursor}/User/settings.json` |
| **Plugin-Free Multiplexer** | `tmux` (3.2a / 3.4) | Native Catppuccin Mocha pill status bar, TrueColor + undercurl passthrough, `xclip` / OSC 52 dual-channel clipboard | `~/.tmux.conf` |
| **Git & Search Chain** | `delta` / `fzf` / `fd` / `zoxide` / `bat` | Rootless static binaries, Catppuccin `git diff`, `Ctrl+T`/`Alt+C` syntax & tree previews, smart `z` jumps | `~/.local/bin/`, `~/.gitconfig`, `~/.zshrc`, `~/.config/bat/config` |
| **Lightweight Desktop Tools** | Typora / Guake / gedit | Catppuccin Mocha theme, system 3-font overrides, 18-color 16-bit palette, GtkSourceView style | `~/.config/Typora/`, `dconf`, `~/.local/share/gtksourceview-4/styles/` |

<!-- more -->

---

## 1. VS Code & Cursor: From "Installed a Theme" to Fine-Tuned Dual-Editor Parity

With `Catppuccin Mocha` and `Material Icon Theme` installed from Part 4, apply the following refinements to both `~/.config/Code/User/settings.json` and `~/.config/Cursor/User/settings.json` to lock down typography comfort and identical C/C++ tooling behavior:

```jsonc
{
  // 1. Theme & scoped highlights ("[Catppuccin Mocha]" prevents bleeding if you switch themes later)
  "workbench.colorTheme": "Catppuccin Mocha",
  "workbench.iconTheme": "material-icon-theme",
  "catppuccin.accentColor": "blue",
  "workbench.colorCustomizations": {
    "[Catppuccin Mocha]": {
      "editor.lineHighlightBackground": "#31324488",
      "editor.lineHighlightBorder": "#45475a66"
    }
  },

  // 2. Typography, smooth cursor/scroll, and large-file protection
  "editor.fontFamily": "'Sarasa Term SC Nerd', 'JetBrains Mono', Consolas, monospace",
  "editor.fontLigatures": true,
  "editor.fontSize": 16,
  "editor.lineHeight": 1.5,
  "editor.cursorSmoothCaretAnimation": "on",
  "editor.smoothScrolling": true,
  "editor.cursorSurroundingLines": 5,
  "editor.stickyScroll.enabled": true,
  "editor.renderWhitespace": "boundary",
  "editor.largeFileOptimizations": true,

  // 3. Integrated terminal GPU acceleration & minimum contrast guard
  "terminal.integrated.fontFamily": "'Sarasa Term SC Nerd', monospace",
  "terminal.integrated.gpuAcceleration": "on",
  "terminal.integrated.minimumContrastRatio": 4.5,

  // 4. Dark Markdown preview alignment (if using Markdown Preview Enhanced)
  "markdown-preview-enhanced.previewTheme": "github-dark.css",

  // 5. Unified clangd + clang-format across both editors (disable C_Cpp built-in engine to avoid duplicate diagnostics)
  "C_Cpp.intelliSenseEngine": "disabled",
  "C_Cpp.autocomplete": "disabled",
  "C_Cpp.formatting": "disabled",
  "clangd.arguments": [
    "--background-index",
    "--clang-tidy",
    "--completion-style=detailed",
    "--header-insertion=iwyu",
    "--pch-storage=memory"
  ]
}
```

A few high-impact details that pay off immediately:
- **`editor.lineHeight: 1.5` + `fontSize: 16`**: gives `Sarasa Term SC Nerd`'s 2:1 CJK/Latin glyphs comfortable vertical breathing room during long code-reading sessions.
- **`editor.renderWhitespace: "boundary"`**: strips the distracting dots between normal English words that `"all"` produces, while still catching indentation and trailing whitespace.
- **Optional background image**: if you layer a background extension on top of your editor, always point it to a **local wallpaper path** and keep `"opacity"` around **`0.1`** so external URLs never break and syntax contrast stays sharp.

**Live result (Catppuccin Mocha scoped highlights + `Sarasa Term SC Nerd` ligatures & `lineHeight: 1.5` + `boundary` whitespace + `clangd` semantic highlighting & inlay hints)**:

![VS Code with fine-tuned Catppuccin Mocha scoped highlights, Sarasa Term SC Nerd ligatures, and clangd semantic highlighting](/img/ubuntu-gnome/06-devtools-vscode-refine.webp)

**Quick verification**: open the same C++ repository in both editors, check that the bottom status bar reports `clangd` with zero duplicate `C/C++` diagnostics, and open a huge log or JSON file to confirm large-file optimizations kick in smoothly without frame drops.

---

## 2. `tmux`: Plugin-Free Native Catppuccin Mocha Pill Status Bar & Full Passthrough

Many `tmux` theming setups pull in TPM plus a pile of shell plugins—adding maintenance overhead and forking subprocesses on every status refresh. A single native `~/.tmux.conf` (zero external plugins, zero startup overhead, verified on both **tmux 3.2a and 3.4**) delivers a **Catppuccin Mocha pill status bar, Vim 9 truecolor/undercurl passthrough, and dual-channel local/SSH clipboard support**:

```tmux
# ~/.tmux.conf (plugin-free native config, compatible with tmux 3.2a / 3.4)

# ─── Prefix Key ───────────────────────────────────────────
set -g prefix C-b
bind C-b send-prefix

# ─── Core, TrueColor & Curly Undercurl Passthrough (zero degradation for Vim 9 + coc.nvim) ───
set -g default-terminal "tmux-256color"
set -as terminal-features ",xterm-256color:RGB"
set -ga terminal-overrides ",*256col*:Tc"
set -as terminal-overrides ',*:Smulx=\E[4::%p1%dm'
set -as terminal-overrides ',*:Setulc=\E[58::2::%p1%{65536}%/%d::%p1%{256}%/%{255}%&%d::%p1%{255}%&%d%;m'

set -g focus-events on
set -sg escape-time 10
set -g history-limit 50000
set -g mouse on
set -g base-index 1
setw -g pane-base-index 1
set -g renumber-windows on
set -g set-titles on

# ─── Fast Split & Prefix-Free Navigation Bindings ─────────
bind r source-file ~/.tmux.conf \; display "tmux config reloaded"
bind | split-window -h -c "#{pane_current_path}"
bind - split-window -v -c "#{pane_current_path}"
bind c new-window -c "#{pane_current_path}"

bind h select-pane -L
bind j select-pane -D
bind k select-pane -U
bind l select-pane -R

bind -n M-Left select-pane -L
bind -n M-Right select-pane -R
bind -n M-Up select-pane -U
bind -n M-Down select-pane -D
bind -n S-Left previous-window
bind -n S-Right next-window

# ─── Copy Mode & Dual-Channel Clipboard (xclip on local X11, OSC 52 fallback over headless SSH) ───
setw -g mode-keys vi
set -g set-clipboard on
bind -T copy-mode-vi v send-keys -X begin-selection
if-shell "command -v xclip >/dev/null 2>&1 && [ -n \"\$DISPLAY\" ]" \
  "bind -T copy-mode-vi y send-keys -X copy-pipe-and-cancel 'xclip -in -selection clipboard'" \
  "bind -T copy-mode-vi y send-keys -X copy-selection-and-cancel"

# ─── Native Catppuccin Mocha Pill Status Bar (requires Nerd Font; prefix flips left pill to peach #fab387) ───
set -g status-position bottom
set -g status-interval 5
set -g status-justify left
set -g status-style "bg=#181825,fg=#cdd6f4"

set -g status-left-length 40
set -g status-left "#{?client_prefix,#[fg=#fab387]#[bg=#181825]#[fg=#1e1e2e]#[bg=#fab387]#[bold] 󰘳 #S #[fg=#fab387]#[bg=#181825] ,#[fg=#89b4fa]#[bg=#181825]#[fg=#1e1e2e]#[bg=#89b4fa]#[bold]  #S #[fg=#89b4fa]#[bg=#181825] }"

set -g status-right-length 80
set -g status-right "#[fg=#313244,bg=#181825]#[fg=#cdd6f4,bg=#313244] 󰒋 #H #[fg=#313244,bg=#181825] #[fg=#cba6f7,bg=#181825]#[fg=#1e1e2e,bg=#cba6f7,bold] 󰥔 %m-%d %H:%M #[fg=#cba6f7,bg=#181825]"

set -g window-status-separator " "
setw -g window-status-format "#[fg=#313244,bg=#181825]#[fg=#a6adc8,bg=#313244]#I:#W#[fg=#313244,bg=#181825]"
setw -g window-status-current-format "#[fg=#a6e3a1,bg=#181825]#[fg=#1e1e2e,bg=#a6e3a1,bold]#I:#W#[fg=#a6e3a1,bg=#181825]"

# ─── Pane Borders & Command Prompt Styling ────────────────
set -g pane-border-style "fg=#313244"
set -g pane-active-border-style "fg=#89b4fa"
set -g message-style "bg=#313244,fg=#89b4fa,bold"
set -g message-command-style "bg=#313244,fg=#fab387,bold"
setw -g mode-style "bg=#45475a,fg=#cdd6f4,bold"
```

> **Note**: The pill caps (``/``) and icons require `Sarasa Term SC Nerd` (or any Nerd Font v3) in your terminal. Local X11 clipboard integration uses `xclip` (`sudo apt install -y xclip`), while headless SSH sessions without `$DISPLAY` fall back cleanly to native OSC 52 without errors.

**Live result (left: `git-delta` syntax-highlighted diff; right: `bat` Catppuccin Mocha + `eza` tree; bottom: plugin-free native `tmux` pill status bar)**:

![Plugin-free native tmux Catppuccin Mocha pill status bar paired with git-delta syntax-highlighted diff and bat/eza splits](/img/ubuntu-gnome/06-devtools-tmux-delta.webp)

**Quick verification**:

```bash
# Reload config (or press Ctrl+B then r inside tmux)
tmux source-file ~/.tmux.conf

# Verify 24-bit truecolor and red curly undercurl passthrough inside tmux
printf '\x1b[4:3m\x1b[58:2::243:139:168mCurly Undercurl OK\x1b[59m\x1b[4:0m\n'
```

You should see `Curly Undercurl OK` rendered with a red wavy underline, and pressing `Ctrl+B` should instantly flip the bottom-left session pill from blue to peach (`#fab387`).

---

## 3. Git & Modern Terminal Search/Jump Chain (`delta` + `fzf` + `fd` + `zoxide` + `bat`)

The packages in Ubuntu 22.04 and 24.04's default `apt` repos lag behind upstream (some even lack `fzf --zsh`). Installing **prebuilt static binaries into `~/.local/bin/`** requires zero `sudo`, keeps system directories clean, and guarantees identical behavior across both Ubuntu LTS releases.

### 1. Rootless Static Binaries & `bat` Theme Alignment

Tested versions on my machines: `delta 0.23.0`, `fzf 0.75.0`, `fd 10.5.2`, `zoxide 0.11.0`, and `bat 0.27.0`. Ensure `~/.local/bin` sits near the front of your `PATH`, extract the `x86_64-unknown-linux-musl` (or `linux_amd64` for `fzf`) release archives from each project's GitHub Releases into `~/.local/bin/`, and mark them executable:

```bash
mkdir -p ~/.local/bin ~/.config/delta ~/.config/bat

# Download official Catppuccin delta palette config
curl -fsSL https://raw.githubusercontent.com/catppuccin/delta/main/catppuccin.gitconfig \
  -o ~/.config/delta/catppuccin.gitconfig

# Align bat to built-in Catppuccin Mocha (matching delta's syntax-theme seamlessly)
cat > ~/.config/bat/config << 'EOF'
# Modern dark bat configuration
--theme="Catppuccin Mocha"
--style="numbers,changes,header"
--italic-text=always
EOF
```

Verify all five binaries:

```bash
delta --version && fzf --version && fd --version && zoxide --version && bat --version
```

### 2. Wire `git-delta` into `~/.gitconfig`

Add these sections to `~/.gitconfig`, enabling `zdiff3` merge conflict context and moved-block highlighting at the same time:

```ini
[core]
    autocrlf = input
    pager = delta

[interactive]
    diffFilter = delta --color-only

[include]
    path = ~/.config/delta/catppuccin.gitconfig

[delta]
    features = catppuccin-mocha
    navigate = true
    line-numbers = true
    side-by-side = false

[diff]
    tool = vimdiff
    colorMoved = default

[merge]
    conflictStyle = zdiff3
```

> With `navigate = true`, press `n` / `N` inside long `git diff` or `git log -p` outputs to jump directly between files and hunks.

### 3. Chain `fzf` + `fd` + `bat` + `eza` + `zoxide` in `~/.zshrc`

Append this block to `~/.zshrc` (every integration is guarded by `command -v` so missing tools never trigger shell startup errors):

```zsh
# >>> modern-cli-efficiency >>>
if command -v fzf >/dev/null 2>&1; then
  export FZF_DEFAULT_OPTS="\
--height=60% --layout=reverse --border=rounded --margin=1 --padding=1 \
--color=bg+:#313244,bg:#1e1e2e,spinner:#f5e0dc,hl:#f38ba8 \
--color=fg:#cdd6f4,header:#f38ba8,info:#cba6f7,pointer:#f5e0dc \
--color=marker:#b4befe,fg+:#cdd6f4,prompt:#cba6f7,hl+:#f38ba8 \
--color=selected-bg:#45475a,border:#6c7086,label:#cdd6f4"

  if command -v fd >/dev/null 2>&1; then
    export FZF_DEFAULT_COMMAND='fd --type f --hidden --follow --exclude .git'
    export FZF_CTRL_T_COMMAND="$FZF_DEFAULT_COMMAND"
    export FZF_ALT_C_COMMAND='fd --type d --hidden --follow --exclude .git'
  fi
  if command -v bat >/dev/null 2>&1; then
    export FZF_CTRL_T_OPTS="--preview 'bat -n --color=always --line-range :300 {}'"
  fi
  if command -v eza >/dev/null 2>&1; then
    export FZF_ALT_C_OPTS="--preview 'eza --tree --level=2 --icons=always --color=always {}'"
  fi

  source <(fzf --zsh)
fi

if command -v zoxide >/dev/null 2>&1; then
  # Clear any leftover Oh-My-Zsh zsh-z alias (alias z='zshz 2>&1') so it does not shadow zoxide
  unalias z 2>/dev/null
  eval "$(zoxide init zsh)"
fi
# <<< modern-cli-efficiency <<<
```

That unlocks four high-frequency workflows right away:
- **`Ctrl+T`**: instant fuzzy file search powered by `fd` (skipping `.git`), paired with a live Catppuccin Mocha `bat` syntax preview on the right.
- **`Alt+C`**: fuzzy directory search with a live `eza --tree` preview—hit Enter to `cd` straight in.
- **`Ctrl+R`**: rounded dark fuzzy search across your entire Zsh command history.
- **`z <keyword>` / `zi`**: frecency-ranked jumps to deep project folders, or `zi` for an interactive `fzf` picker.

**Live result (Catppuccin Mocha rounded `fzf` modal + `fd` filtering + live `bat` syntax preview)**:

![Rounded Catppuccin Mocha fzf modal paired with fd file filtering and live bat syntax-highlighted preview](/img/ubuntu-gnome/06-devtools-fzf-preview.webp)

**Quick verification**:

```bash
source ~/.zshrc
# Confirm z resolves to zoxide's shell function (expected: z: function, not alias)
whence -w z
# Check delta output inside any Git repo with local edits
git diff
```

---

## 4. Visual Alignment for Lightweight Desktop Tools (Typora / Guake / gedit)

Finally, pull the last three desktop utilities you open occasionally into the exact same palette and font trio so a sudden white window or jarring font never breaks flow.

### 1. Typora: Catppuccin Mocha + System 3-Font Override

1. Download `catppuccin-mocha.css` and `catppuccin/{catppuccin-base,mocha}.css` from the community port [stephanlamoureux/typora-catppuccin](https://github.com/stephanlamoureux/typora-catppuccin) repo into `~/.config/Typora/themes/`.
2. Append system font overrides to `~/.config/Typora/themes/catppuccin-mocha.css` so body copy and code fences match your desktop font stack:

```css
@import url('./catppuccin/catppuccin-base.css');
@import url('./catppuccin/mocha.css');

/* Align with system UI & code fonts: Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd */
:root {
  --font-family-sans: "Inter", "HarmonyOS Sans SC", "Noto Sans CJK SC", sans-serif;
  --font-family-mono: "Sarasa Term SC Nerd", "JetBrains Mono", monospace;
}

body,
#write {
  font-family: var(--font-family-sans) !important;
  line-height: 1.75;
}

code,
pre,
tt,
.CodeMirror,
.md-fences {
  font-family: var(--font-family-mono) !important;
}
```

3. Update `defaultFontFamily` in `~/.config/Typora/conf/conf.user.json`:

```json
{
  "defaultFontFamily": {
    "standard": "Inter",
    "serif": "HarmonyOS Sans SC",
    "sansSerif": "Inter",
    "monospace": "Sarasa Term SC Nerd"
  }
}
```

4. Restart Typora and pick **Themes → Catppuccin Mocha** from the menu bar.

**Live result (Typora Catppuccin Mocha + `Inter` / `HarmonyOS Sans SC` body & tables + `Sarasa Term SC Nerd` code blocks)**:

![Typora styled with Catppuccin Mocha dark theme and Inter / HarmonyOS Sans SC / Sarasa Term SC Nerd font overrides](/img/ubuntu-gnome/06-devtools-typora-mocha.webp)

### 2. Guake (Drop-Down Terminal): One-Shot `dconf` Theme & 18-Color Palette

Guake stores its 18-color palette (16 ANSI slots + `#cdd6f4` foreground + `#1e1e2e` background) in GTK 16-bit hex format. Apply the verified `dconf write` sequence below to align it in one pass:

```bash
dconf write /apps/guake/general/gtk-theme-name "'Fluent-round-Dark'"
dconf write /apps/guake/general/use-default-font false
dconf write /apps/guake/style/background/transparency 77
dconf write /apps/guake/style/font/style "'Sarasa Term SC Nerd 13'"
dconf write /apps/guake/style/font/palette-name "'Catppuccin Mocha'"
dconf write /apps/guake/style/font/palette "'#454547475A5A:#F3F38B8BA8A8:#A6A6E3E3A1A1:#F9F9E2E2AFAF:#8989B4B4FAFA:#F5F5C2C2E7E7:#9494E2E2D5D5:#BABAC2C2DEDE:#58585B5B7070:#F3F38B8BA8A8:#A6A6E3E3A1A1:#F9F9E2E2AFAF:#8989B4B4FAFA:#F5F5C2C2E7E7:#9494E2E2D5D5:#A6A6ADADC8C8:#CDCDD6D6F4F4:#1E1E1E1E2E2E'"
```

Verification: `dconf dump /apps/guake/style/` should print `palette-name='Catppuccin Mocha'` and `style='Sarasa Term SC Nerd 13'`.

### 3. gedit (Lightweight Text Editor): GtkSourceView 4 Catppuccin Scheme

Install the official `catppuccin/gedit` XML scheme and switch its monospace font:

```bash
mkdir -p ~/.local/share/gtksourceview-4/styles
curl -fsSL https://raw.githubusercontent.com/catppuccin/gedit/main/themes/catppuccin-mocha.xml \
  -o ~/.local/share/gtksourceview-4/styles/catppuccin-mocha.xml

dconf write /org/gnome/gedit/preferences/editor/use-default-font false
dconf write /org/gnome/gedit/preferences/editor/editor-font "'Sarasa Term SC Nerd 13'"
dconf write /org/gnome/gedit/preferences/editor/scheme "'catppuccin-mocha'"
```

Verification: `dconf dump /org/gnome/gedit/preferences/editor/` should show `scheme='catppuccin-mocha'` and `editor-font='Sarasa Term SC Nerd 13'`.

### 4. Bonus Pitfalls: Two Shared Contrast Issues Under Translucent GTK3 Themes (`Fluent-round-Dark`)

When using a GTK3 theme with a translucent background such as `Fluent-round-Dark`, two GUI apps hit the same root rendering issue. Configure them with the best practices below to sidestep both from the start:

1. **gedit / GNOME Text Editor bleed-through translucency and cross-version directory differences**
   - **Root cause**: The upstream `catppuccin/gedit` XML omits the `version="1.0"` attribute, causing Ubuntu 22.04's `libgtksourceview-4` to silently reject it and fall back to the bright `classic` scheme. Combined with `Fluent-round-Dark`'s `0.5`-opacity `textview`, the editor area bleeds through underlying windows while the current line turns glaringly white.
   - **Ubuntu 22.04 vs. 24.04 directory paths**:
     - Ubuntu 22.04 (gedit 41): place the color scheme XML (with `version="1.0"`) in `~/.local/share/gtksourceview-4/styles/`;
     - Ubuntu 24.04 (gedit 46 + GNOME Text Editor): gedit 46 actually links against `libgedit-gtksourceview-300`, so place it in `~/.local/share/libgedit-gtksourceview-300/styles/`; `gnome-text-editor` requires the XML with `kind="dark" version="1.0"` in `~/.local/share/gtksourceview-5/styles/`.
   - **Opaque background fallback**: append an opaque `#1e1e2e` background override for `window.gedit-window` and `textview` in `~/.config/gtk-3.0/gtk.css` to eliminate bleed-through completely.

2. **Gray Chrome tab strip and unreadable inactive tab labels**
   - **Root cause**: Enabling **GTK theme integration (`system_theme = 1`)** in Chrome under a translucent GTK3 theme causes Chrome to mis-map the translucent GTK3 `headerbar` into dark text on a gray background, collapsing text contrast on inactive tabs and tab groups.
   - **Best practice**: Keep Chrome on the **Classic theme (`system_theme = 0`) + Dark mode (`color_scheme2 = 2`)**, syncing only the web fonts (`Inter` / `HarmonyOS Sans SC` / `Sarasa Term SC Nerd`) without enabling GTK shell integration.

---

## 5. One-Command Backup, Rollback, and Ubuntu 22.04 / 24.04 Dual-Machine Sync

Every single change in this guide stays 100% inside `$HOME` without touching system packages—making snapshots, rollbacks, and multi-machine sync effortless.

### 1. Pre-Change Snapshot & Lossless Rollback

```bash
# One-command backup
BACKUP_DIR=~/.local/share/devtools-beautify-backup
mkdir -p "$BACKUP_DIR"
cp -a ~/.tmux.conf ~/.gitconfig ~/.zshrc ~/.config/bat/config "$BACKUP_DIR/" 2>/dev/null || true
cp -a ~/.config/Code/User/settings.json "$BACKUP_DIR/vscode-settings.json" 2>/dev/null || true
cp -a ~/.config/Cursor/User/settings.json "$BACKUP_DIR/cursor-settings.json" 2>/dev/null || true
dconf dump /apps/guake/ > "$BACKUP_DIR/guake.dconf" 2>/dev/null || true
dconf dump /org/gnome/gedit/ > "$BACKUP_DIR/gedit.dconf" 2>/dev/null || true

# Roll back individual configs or dconf trees as needed:
# cp -a "$BACKUP_DIR/.tmux.conf" ~/.tmux.conf && tmux source-file ~/.tmux.conf
# dconf load /apps/guake/ < "$BACKUP_DIR/guake.dconf"
# dconf load /org/gnome/gedit/ < "$BACKUP_DIR/gedit.dconf"
```

### 2. One-Command Ubuntu 22.04 / 24.04 Dual-Machine Sync

Because all static binaries (`~/.local/bin/{delta,fzf,fd,zoxide,bat}`) and configs live in user space—and `~/.tmux.conf` works identically on both **tmux 3.2a (22.04)** and **tmux 3.4 (24.04)**—syncing a second workstation takes one `rsync` command followed by `source ~/.zshrc`:

```bash
# Sync configs preserving relative home-directory paths (replace <remote-host> with your target host)
(cd ~ && rsync -avzR \
  .tmux.conf \
  .gitconfig \
  .config/bat/config \
  .config/delta/catppuccin.gitconfig \
  .config/Typora/themes/catppuccin-mocha.css \
  .config/Typora/themes/catppuccin \
  .local/share/gtksourceview-4/styles/catppuccin-mocha.xml \
  <remote-host>:~/)
```

(If both boxes share the same Linux architecture, include `~/.local/bin/{delta,fzf,fd,zoxide,bat}` in the same `rsync` to skip downloading binaries twice.)

### 3. One-Command Replication & Open-Source Repository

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

From bootloader menus (GRUB / Plymouth / GDM), dark frosted-glass GNOME, typography and IME, and classic Vim 9, all the way through VS Code, Cursor, `tmux`, `git-delta`, `fzf`, Typora, Guake, and gedit—your Ubuntu developer workstation now forms a single cohesive visual and productivity loop from power-on to your last tool of the day.

---

## Series Navigation

| # | Article | Core Topics |
| :---: | :--- | :--- |
| `#0` | [Ubuntu Workstation Setup · Series Index](/en/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | End-to-end architecture blueprint, dual-machine baseline, and reading roadmap |
| `#1` | [Ubuntu 22.04 GNOME Desktop Configuration Guide](/en/2026/04/02/linux-tools/gnome-setup/) | Fundamentals: GNOME extensions, window ergonomics, and X11 vs. Wayland |
| `#2` | [Ubuntu GNOME Dark Frosted-Glass Desktop Framework and Dual File Manager Blur Opacity Fix (22.04 / 24.04)](/en/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + dynamic wallpaper, Blur my Shell tuning, and Nautilus/Nemo opacity fix |
| `#3` | [Font Stack, Strict `fontconfig` Binding, `fcitx5`, and Shortcut Pitfalls](/en/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, strong binding, and IME troubleshooting |
| `#4` | [Terminal CLI, Qt5 Unification, VS Code/Cursor, and Chrome Alignment](/en/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, qt5ct palette alignment, editors, and offline-safe Chrome script |
| `#5` | [End-to-End Boot and Lockscreen Loop: GRUB, Plymouth, GDM, and Lockscreen](/en/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | GRUB baseline JPEG, Plymouth bgrt, non-destructive GDM, and global rollback matrix |
| `#6` | [Ubuntu vimplus Setup and Configuration Guide](/en/2026/04/01/linux-tools/vimplus-setup/) | Non-invasive vimplus modernization: coc.nvim + clangd, full LSP keymaps, and dual-mode Markdown preview |
| `#7` | [No Neovim Required: Non-Invasively Turn Classic Vim 9 + vimplus into a Modern Dark Frosted-Glass Editor](/en/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Transparent Catppuccin Mocha, opaque rounded popups, pill status line, native Vim 9 indent guides, and buffer-local large-file optimization |
| **`#8`** | **[End-to-End Ubuntu Dev Tools Visual & Workflow Unification: VS Code, Cursor, tmux, Git Delta, fzf, and Typora](/en/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/)** (Current post) | **VS Code/Cursor polish, plugin-free tmux pill status bar, delta/fzf/fd/zoxide chain, and Typora/Guake/gedit alignment** |
