---
title: "Vim 9 + vimplus Troubleshooting: Truecolor, CoC & Blur"
date: 2026-12-09 15:45:00
updated: 2026-12-09 15:45:00
tags:
  - Linux
  - Workflow
categories:
  - Linux Tools
series: ubuntu-gnome
series_index: 9
description: "Ubuntu 22.04/24.04 Vim 9 + vimplus cheatsheet: fix tmux truecolor, frosted-glass blur, coc.nvim floats, large-file leaks, and slow cold starts."
cover: /img/ubuntu-gnome/07-vim9-troubleshooting-cover.webp
---

Running classic **Vim 9 + `vimplus` + `coc.nvim`** on Ubuntu is rock-solid on its own. Once you layer nested `tmux`, 24-bit truecolor, frosted-glass terminal transparency, and `>2MB` large-file guards on top, however, the same seven or eight failure modes show up every time.

This post skips the from-scratch installation (see [Ubuntu vimplus Setup and Configuration Guide](/en/2026/04/01/linux-tools/vimplus-setup/) for setup and [No Neovim Required: Classic Vim 9 Dark Frosted Glass](/en/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) for the full theming walkthrough). Instead, it is structured as a searchable **symptom → root cause → minimal fix** cheatsheet. Every command is verified across both **Ubuntu 22.04 (Vim 9.2 Huge + `coc.nvim` + `tmux 3.2a`)** and **Ubuntu 24.04 (Vim 9.1 + `tmux 3.4`)**, and the modular scripts are open-sourced in [`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit) (`--only vim9-frosted`).

| Symptom | Common Root Cause | Jump To |
| :--- | :--- | :-: |
| Colors turn washed-out or drop to 256 colors inside `tmux` | Missing `t_8f`/`t_8b` or `tmux` not forwarding `RGB` capability | [2. Truecolor & tmux](#2-Truecolor-Distortion-and-Nested-tmux-Undercurl-Degradation) |
| `guibg=NONE` stays opaque or resets after reloading | `highlight` placed after `:colorscheme` without a `ColorScheme` autocmd | [3. Frosted Glass & Floats](#3-Broken-Frosted-Glass-Transparency-and-Transparent-Floating-Popups) |
| Fresh box throws `E185: Cannot find color scheme` on startup | Theme plugin not installed yet via `:PlugInstall`, no `try/catch` fallback | [3. Frosted Glass & Floats](#3-Broken-Frosted-Glass-Transparency-and-Transparent-Floating-Popups) |
| Status bar pills render as `□`, cursor stays a block, JSON quotes vanish | Terminal missing Nerd Font glyphs, no `t_SI`/`t_EI`, `indentLine` conceal interference | [4. Status Bar & Indents](#4-Broken-Airline-Glyphs-Cursor-Shapes-and-Laggy-Indent-Guides) |
| `coc.nvim` has no completion, red headers, or square float borders | Missing `compile_commands.json`, outdated Node, or missing `floatConfig` | [5. coc.nvim Fixes](#5-Common-coc-nvim-clangd-Errors-and-Missing-Rounded-Float-Borders) |
| Cold start exceeds 500ms, or small files lose syntax after opening a large file | `NERDTree` full-name regex slowdown; large-file one-liner leaks global `eventignore`/`syntax off` | [6. Startup & Large Files](#6-Slow-Cold-Startup-and-Global-Leaks-from-Large-File-Hooks) |

<!-- more -->

---

## 1. Check Vim 9 Compile-Time Features First

Before touching any config file, confirm your `vim` binary is not Ubuntu's stripped `vim-tiny` or an aging 8.x build, and verify all 5 core groups of compile-time features required for modern theming and LSP:

```bash
vim --version | head -n 4
vim --version | grep -oE '[+-](termguicolors|popupwin|timers|clipboard|xterm_clipboard|python3/dyn|python3)' | sort -u
```

Healthy baseline output on Ubuntu 22.04 (Vim 9.2 Huge build):

```text
VIM - Vi IMproved 9.2 (2026 Feb 14)
+clipboard
+popupwin
+python3/dyn
+termguicolors
+timers
+xterm_clipboard
```

Here is what breaks when each feature flag is missing:

| Feature Flag | Failure Mode When Missing | How to Fix |
| :--- | :--- | :--- |
| `+termguicolors` | No 24-bit truecolor; Catppuccin Mocha shifts noticeably | On Ubuntu 24.04, `apt install vim-gtk3` installs Vim 9.1 directly; 22.04 ships 8.2 in default repos, so compile from source or use a Vim 9 PPA |
| `+popupwin` | `coc.nvim` hover docs and rounded completion menus cannot pop up | Install `vim-gtk3` or build from source with `--with-features=huge` |
| `+timers` | `coc.nvim` async event loop refuses to start | Same as above; requires Normal or Huge feature set |
| `+clipboard` / `+xterm_clipboard` | `"+y` / `"+p` cannot sync with the system clipboard or X11 selection | Install `vim-gtk3` (also brings X11 clipboard support) |
| `+python3/dyn` or `+python3` | Python 3 plugins in `vimplus` such as `LeaderF` fail at runtime | Pass `--enable-python3interp=dynamic` when compiling (distro packages often build statically as `+python3`) |

---

## 2. Truecolor Distortion and Nested `tmux` Undercurl Degradation

### 1. Symptom: Colors look fine in a bare terminal, but turn dull inside `tmux`

When Vim detects `$TMUX` or a `&term` value starting with `screen` or `tmux`, it skips emitting 24-bit RGB escape sequences by default. Even with `set termguicolors` enabled, colors silently fall back to 256-color approximations.

### 2. Minimal Fix (Align Both Vim and `tmux`)

Add explicit RGB escape sequences at the top of `~/.vimrc.custom.config` before enabling `termguicolors`:

```vim
if has('termguicolors')
    if !empty($TMUX) || &term =~# '^screen\|^tmux'
        let &t_8f = "\<Esc>[38;2;%lu;%lu;%lum"
        let &t_8b = "\<Esc>[48;2;%lu;%lu;%lum"
    endif
    set termguicolors
endif
```

Then verify `~/.tmux.conf` (compatible with tmux 3.2a / 3.4) forwards both truecolor and colored LSP undercurls to the host terminal:

```tmux
set -g default-terminal "tmux-256color"
set -as terminal-features ",xterm-256color:RGB"
set -ga terminal-overrides ",*256col*:Tc"
set -as terminal-overrides ',*:Smulx=\E[4::%p1%dm'
set -as terminal-overrides ',*:Setulc=\E[58::2::%p1%{65536}%/%d::%p1%{256}%/%{255}%&%d::%p1%{255}%&%d%;m'
set -sg escape-time 10
```

> **Note**: `terminal-features` and `terminal-overrides` are tmux client capability negotiation options—running `tmux source-file ~/.tmux.conf` alone does not refresh already-attached clients or existing panes. Detach and reattach (or restart the tmux server), open a new pane, and run the verification commands below.

### 3. Expected Verification Output

```bash
# Confirm tmux loaded RGB/Tc/Smulx/Setulc capabilities
tmux info | grep -E 'RGB|Tc|Smulx|Setulc'

# Verify 24-bit truecolor and red curly undercurl
printf '\x1b[4:3m\x1b[58:2::243:139:168mCurly Undercurl OK\x1b[59m\x1b[4:0m\n'
```

Your terminal should render `Curly Undercurl OK` with a crisp red curly underline. Next, run `:echo &term &termguicolors` inside Vim—expect `tmux-256color 1` inside tmux (`xterm-256color 1` in a bare terminal).

---

## 3. Broken Frosted-Glass Transparency and Transparent Floating Popups

### 1. Symptom A: `highlight Normal guibg=NONE` reverts to a solid background on reload

This is the most common pitfall for `vimplus` users. Any `:colorscheme` invocation clears and resets highlight groups. Run `:verbose hi Normal` and `:verbose hi Pmenu` inside Vim to see the exact script and line number that last overrode the background.

The right pattern puts **editor-pane transparency** and **opaque dark popups** in one function, registers `autocmd ColorScheme *` first, and loads the theme inside a `try/catch` guard (so a fresh machine without `catppuccin` installed yet never aborts startup with `E185`):

```vim
function! s:ApplyTransparentCatppuccin() abort
    for l:grp in ['Normal', 'NonText', 'LineNr', 'SignColumn', 'EndOfBuffer']
        execute 'highlight ' . l:grp . ' ctermbg=NONE guibg=NONE'
    endfor
    " Keep completion & LSP floats opaque dark with sky-blue borders to prevent text bleed-through
    highlight Pmenu guibg=#1e1e2e guifg=#cdd6f4
    highlight PmenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight CocFloating guibg=#1e1e2e guifg=#cdd6f4
    highlight CocMenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight FloatBorder guibg=#1e1e2e guifg=#89b4fa
endfunction

augroup ModernVimBeautify
    autocmd!
    autocmd ColorScheme * call s:ApplyTransparentCatppuccin()
augroup END

try
    colorscheme catppuccin_mocha
    let g:airline_theme = 'catppuccin_mocha'
catch /^Vim\%((\a\+)\)\=:E185/
    colorscheme onedark
    let g:airline_theme = 'onedark'
endtry
```

If the terminal itself still shows a solid background, check the host desktop layer. Terminator needs background transparency enabled, while GNOME relies on the *Blur my Shell* allowlist for frosted blur (see [Desktop Visual Foundation, Frosted Glass Blur, and Dual File Manager Pitfalls](/en/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)). Keep in mind that `guibg=NONE` inherits the terminal background directly—in a light terminal or an SSH client without a dark backdrop, Catppuccin Mocha's light foreground becomes unreadable. Comment out `augroup ModernVimBeautify` to fall back to the native opaque `#1e1e2e` background.

### 2. Symptom B: Completion menus and hover floats bleed background code, making text unreadable

If `Pmenu` and `CocFloating` are accidentally included in the `guibg=NONE` loop, popup text collides directly with the underlying code. Locking both groups to opaque `#1e1e2e` inside `s:ApplyTransparentCatppuccin()` above prevents bleed-through; verify the active definition with `:verbose hi CocFloating`.

---

## 4. Broken Airline Glyphs, Cursor Shapes, and Laggy Indent Guides

### 1. Status bar pills render as empty boxes `□`

There are almost always only two causes: the terminal is not using a Nerd Font v3 typeface (or was not fully quit and relaunched after switching), or Private Use Area glyphs copied from a web page got corrupted.

Fix both in two steps:
1. Set your terminal monospace font to `Sarasa Term SC Nerd` (or any Nerd Font v3), then **close all terminal windows and relaunch**;
2. Declare pill separators in `~/.vimrc.custom.config` using pure ASCII Unicode escapes so file encoding can never corrupt them:

```vim
let g:airline_left_sep = "\ue0b4"
let g:airline_left_alt_sep = "\ue0b5"
let g:airline_right_sep = "\ue0b6"
let g:airline_right_alt_sep = "\ue0b7"
```

### 2. Sluggish `Esc` response, or Insert mode stays a thick block cursor

- **Sticky Insert-mode exit**: Add `set ttimeoutlen=10` to `~/.vimrc.custom.config` (avoid `0`, which can split arrow-key escape sequences into `Esc` plus stray letters over jittery SSH or tmux links);
- **Cursor ignores mode switches**: Add DECSCUSR escape sequences for block in Normal, thin bar in Insert, and underline in Replace:

```vim
let &t_SI = "\e[6 q"
let &t_SR = "\e[4 q"
let &t_EI = "\e[2 q"
```

### 3. `indentLine` hides JSON / Markdown quotes and drops frames when scrolling

Legacy `indentLine` relies on Vim's `conceal` mechanism, which routinely swallows double quotes in JSON and backticks in Markdown while slowing down redraws on large files. If you previously installed `Yggdroot/indentLine` manually, remove it, run `:PlugClean`, and switch to Vim 9's native `leadmultispace` (using `let &listchars` so editors stripping trailing whitespace cannot break escaped spaces and trigger `E474`):

```vim
set list
let &listchars = 'tab:▸ ,trail:·,leadmultispace:│   '
```

> **Scope note**: The `│   ` pattern (vertical bar plus 3 spaces) matches 4-space indentation in C/C++, Python, and Go. For 2-space YAML, JSON, or TypeScript files, add a filetype override: `autocmd FileType yaml,json,typescript let &l:listchars = 'tab:▸ ,trail:·,leadmultispace:│ '`.

---

## 5. Common `coc.nvim` + `clangd` Errors and Missing Rounded Float Borders

When completions stop firing, go-to-definition fails, or diagnostics light up the whole buffer in red, isolate the fault across 4 layers—**runtime → compilation database → plugin conflict → float config**:

1. **Run `:CocInfo` and `:CocOpenLog` to check the runtime**: `coc.nvim` requires Node.js `>= 16.18` (Node.js 22 LTS recommended); verify `clangd` reports status `running`. If `node -v` works in your shell but Vim cannot locate `node` (common under `nvm`), set `let g:coc_node_path = '/path/to/node'` explicitly in `~/.vimrc.custom.config`. If the language server is missing, verify `which clangd` and run `:CocInstall -sync coc-clangd`.
2. **Standard library or project headers highlighted red across the file**: Almost always caused by a missing `compile_commands.json` at the project root. For CMake, pass `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON` and symlink the generated file to the repo root; for Makefiles, install `bear` and run `bear -- make` once.
3. **Conflicts between legacy `YouCompleteMe` and `coc.nvim`**: Run `grep -n YouCompleteMe ~/.vimplus/.vimrc` first. **Only when an older `vimplus` actually declares YCM** should you add `UnPlug 'ycm-core/YouCompleteMe'` to `~/.vimrc.custom.plugins`. Newer `vimplus` already defaults to `coc.nvim`, and adding that line blindly triggers `E716: Key not present in Dictionary: YouCompleteMe`.
4. **Hover docs have square corners instead of rounded borders**: Verify `~/.vim/coc-settings.json` explicitly enables `border` and `rounded` for all three float types (assuming `+popupwin` was confirmed in Section 1):

```json
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false,
  "hover.floatConfig": { "border": true, "rounded": true },
  "suggest.floatConfig": { "border": true, "rounded": true },
  "diagnostic.floatConfig": { "border": true, "rounded": true }
}
```

---

## 6. Slow Cold Startup and Global Leaks from Large-File Hooks

### 1. Pinpoint slow plugins with `--startuptime`

Stop guessing which plugin to disable. Clear any stale log, capture the cold-start timeline, and sort ascending by `self+sourced` duration—the last 15 lines reveal the slowest offenders:

```bash
rm -f /tmp/vim-startup.log && vim --startuptime /tmp/vim-startup.log +q
sort -k2 -n /tmp/vim-startup.log | tail -n 15
```

Under `vimplus`, our measured baseline with `NERDTree`, `Airline`, `LeaderF`, `Tagbar`, and `coc.nvim` active is **131.8ms**. If your startup crosses **350ms**, check these two usual suspects first:
- **NERDTree full-filename regex highlighting**: Disable `g:NERDTreeExactMatchHighlightFullName = 0` and `g:NERDTreePatternMatchHighlightFullName = 0`;
- **Syntax lag on long minified lines**: Cap per-line syntax scanning with `set synmaxcol=300` and sync depth with `syntax sync maxlines=200`.

### 2. The hidden trap in classic large-file one-liners

The most widely copied large-file guard on the web looks like this:

```vim
" Anti-pattern: never copy this snippet!
autocmd BufReadPre * if getfsize(expand('<afile>')) > 2097152 | setlocal eventignore+=FileType | syntax off | endif
```

It hides two bugs that break the rest of your Vim session:
- `eventignore` is **strictly global**. Writing `setlocal eventignore+=FileType` still silences `FileType` events for the entire Vim instance permanently;
- `syntax off` is also global. Open a 5MB log file, then run `:edit main.cpp` in the same Vim session, and your normal source files lose both syntax highlighting and LSP.

Likewise, setting `setlocal filetype=largefile` only inside `BufReadPre` fails because Vim resets `did_filetype` once the file finishes reading into `BufRead`—`filetypedetect` still detects `.cpp` as C++, triggering `Tagbar` to run `ctags` synchronously and freeze the UI.

The clean fix is a **three-stage buffer-local isolation pattern** (full source in [No Neovim Required: Classic Vim 9 Dark Frosted Glass](/en/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) and `modules/vim9-frosted/vimrc.custom.config` in [`ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)):
- `BufReadPre`: Only during the moment a `>2MB` file is read, snapshot and append `eventignore+=FileType,Syntax`, and set `b:large_file = 1` plus `b:coc_enabled = 0`;
- `BufReadPost,BufWinEnter` (with a `BufEnter` fallback): Restore the saved `&eventignore` immediately, run `noautocmd setlocal filetype=largefile` and `syntax=OFF` for the large buffer only, and mark the window dirty with `w:large_file_win_dirty = 1`;
- Returning to normal small files: Detect `w:large_file_win_dirty` and reset window-local options via `setlocal foldmethod< wrap< list< cursorline<`.

On Ubuntu 22.04 (Vim 9.2 + `coc.nvim`), opening a `3.2MB` (38,000-line) `.cpp` file takes **33.7ms**; on Ubuntu 24.04 (Vim 9.1), opening a `3.3MB` (100,000-line) `.cpp` file is just as instant. Switching back to a normal `.cpp` restores `ft=cpp`, syntax highlighting, and completion with zero global residue. Note that this guard sets `noswapfile` and `undolevels=-1` (disabling undo history and crash recovery) on large buffers—well suited for inspecting huge logs or source dumps, not for extended heavy editing inside large files.

---

## 7. One-Minute Health Check and When to Switch

### 1. Single-pass post-fix verification

```bash
# 1. Check Vim version and required compile-time features
vim --version | head -n 2
vim --version | grep -oE '[+-](termguicolors|popupwin|timers|clipboard|xterm_clipboard|python3/dyn|python3)' | sort -u

# 2. Check cold startup latency (target: 120ms~220ms)
rm -f /tmp/vim-startup.log && vim --startuptime /tmp/vim-startup.log +q && tail -n 5 /tmp/vim-startup.log

# 3. Headless check for active theme, truecolor, and timeout (expected: catppuccin_mocha 1 10)
vim --not-a-term -Nu ~/.vimrc -es -X \
  -c 'call writefile([printf("%s %d %d", get(g:, "colors_name", "none"), &termguicolors, &ttimeoutlen)], "/dev/stdout")' \
  -c 'qa!'
```

If you would rather not edit 3 files by hand, apply the module safely from the companion repo (includes `--dry-run` preview and automatic `--restore` snapshots):

```bash
git clone https://github.com/hippo0913/ubuntu-dev-workstation-kit.git
cd ubuntu-dev-workstation-kit
./apply.sh --dry-run --only vim9-frosted
./apply.sh --only vim9-frosted
```

### 2. When to stop tuning Vim 9 + `vimplus` and move to Neovim

This stack fits long-time users whose fingers already know `vimplus` comma mappings, writing C/C++, Go, Python, or Shell without wanting a full config rewrite. Switch to Neovim (`lazy.nvim` + `nvim-lspconfig`) instead if any of these apply:

- You rely heavily on **Tree-sitter** incremental parsing, syntax-aware text objects, or multi-language injected highlighting;
- Your servers cannot easily run Node.js 22 LTS (`coc.nvim` requires Node.js, whereas Neovim ships a native Lua LSP client);
- You plan to standardize on Neovim-only plugins (`telescope.nvim`, `oil.nvim`, or AI inline diff tools).

---

## Series Navigation

| # | Article | Core Focus |
| :---: | :--- | :--- |
| `#0` | [Ubuntu Workstation Setup · Series Index](/en/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | End-to-end architecture blueprint, companion open-source kit, and reading path |
| `#6` | [Ubuntu vimplus Setup and Configuration Guide](/en/2026/04/01/linux-tools/vimplus-setup/) | Non-invasive `vimplus` upgrade: `coc.nvim` + `clangd`, full LSP keymaps, and dual-mode Markdown preview |
| `#7` | [No Neovim Required: Non-Invasively Turn Classic Vim 9 + vimplus into a Modern Dark Frosted-Glass Editor](/en/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Transparent Catppuccin Mocha, opaque rounded floats, pill Airline, native Vim 9 indent guides, and buffer-local large-file protection |
| `#8` | [End-to-End Ubuntu Dev Tools Visual & Workflow Unification: VS Code, Cursor, tmux, Git Delta, fzf, and Typora](/en/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | VS Code/Cursor polish, plugin-free `tmux` pill status bar, and modern CLI productivity chain |
| **`#9`** | **[Vim 9 + vimplus Troubleshooting: Truecolor, CoC & Blur](/en/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/)** (Current) | **Feature baseline checks, `tmux` truecolor & undercurl forwarding, frosted transparency fixes, `coc.nvim` diagnostics, and large-file global leak prevention** |
