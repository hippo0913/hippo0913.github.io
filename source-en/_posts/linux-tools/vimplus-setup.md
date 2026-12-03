---
title: "Ubuntu vimplus Setup and Configuration Guide"
date: 2026-04-01 15:30:00
updated: 2026-11-30 21:35:00
tags:
  - Linux
categories:
  - Linux Tools
series: ubuntu-gnome
series_index: 6
description: "Set up and modernize a Vim C/C++ development environment on Ubuntu with vimplus: replace the default YCM with coc.nvim + clangd, integrate markdown-preview.nvim and glow, and walk through dependencies, custom config, pitfalls, and a verification checklist."
cover: /img/covers/linux-tools.webp
---

> hippo: Want to write C/C++ in Vim without assembling a plugin stack from scratch? I use `vimplus` as the base, swap out the completion engine for the lighter `coc.nvim + clangd`, and add Markdown preview. This guide walks through the full installation and customization process.

---

## 1. What Is vimplus?

[vimplus](https://github.com/chxuan/vimplus) is an all-in-one Vim C/C++ configuration framework created by chxuan. Out of the box, it bundles essentials such as NERDTree (file tree explorer), LeaderF (fuzzy finder), and Tagbar (symbol outline).

> **Note (Differences from Upstream)**: Upstream `chxuan/vimplus` has not been actively maintained for a long time. Its **default completion engine is YouCompleteMe (YCM)**, and it does not ship with `coc.nvim` or Markdown preview plugins. The approach here **reuses vimplus's base structure and keybindings**, then layers in **`coc.nvim` + `clangd`** and **`markdown-preview.nvim` + `glow`** via `~/.vimrc.custom.plugins` and `~/.vimrc.custom.config`. This avoids the dependency headaches of compiling YCM on modern Ubuntu releases.

This guide covers the end-to-end setup—installing dependencies, cloning the framework, configuring custom plugins, and verifying every feature—along with real-world pitfalls and fixes.

<!-- more -->

---

## 2. Install System Dependencies

Start by installing the base packages required by vimplus and its plugins:

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake python3-dev \
    fontconfig universal-ctags ack-grep \
    git vim terminator
```

What each package provides:

| Package | Purpose |
|---|---|
| build-essential | Core build toolchain (`gcc`, `make`, etc.) needed to compile native Vim plugins |
| cmake | Build system required for C/C++ projects and locally compiled Vim plugins |
| python3-dev | Python development headers required when compiling certain plugins |
| fontconfig | Font management utility used to refresh the font cache after installing Nerd Fonts |
| universal-ctags | Code symbol indexing engine used by Tagbar to generate function and variable outlines |
| ack-grep | Code search tool used by plugins like LeaderF for project-wide search |
| git | Version control used to manage vimplus and its plugins |
| vim | The Vim editor itself |
| terminator | Terminal emulator (optional, recommended as a replacement for the default terminal) |

---

## 3. Install Node.js, yarn, clangd, and glow

Several key plugins require additional runtime dependencies:

```bash
# Install Node.js v22 LTS (via NodeSource)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# Install yarn (required to build markdown-preview.nvim)
sudo npm install -g yarn

# Install clangd (C/C++ language server for completion, navigation, and diagnostics)
sudo apt install -y clangd

# Install glow (terminal Markdown renderer used by ,mp and ,mv shortcuts)
sudo snap install glow
```

Verify the installed versions:

```bash
node --version    # Expected: v22.x
yarn --version    # 1.x or 4.x both work
clangd --version  # Any version works
glow --version    # Any version works
```

---

## 4. Install vimplus

### 4.1 Run the One-Click Installer

```bash
git clone https://github.com/chxuan/vimplus.git ~/.vimplus
cd ~/.vimplus
./install.sh
```

The install script handles the following automatically:
- Sets up the plugin configuration under `~/.vimplus`
- Symlinks `~/.vimrc` to `~/.vimplus/.vimrc`
- Generates two user customization files: `.vimrc.custom.config` and `.vimrc.custom.plugins`

Once the script finishes, the plugin management skeleton is in place. Next, declare and install the plugins themselves.

### 4.2 Declare coc.nvim and Markdown Preview Plugins

Upstream `vimplus` does not include `coc.nvim` or `markdown-preview.nvim`, so declare them explicitly in the generated custom plugin file:

```vim
" Append to ~/.vimrc.custom.plugins
Plug 'neoclide/coc.nvim', {'branch': 'release'}
Plug 'iamcco/markdown-preview.nvim', { 'do': 'cd app && yarn install' }
```

If you want to skip the bundled YouCompleteMe (and avoid its slow local C++ build), disable it in `~/.vimrc.custom.plugins` with `UnPlug 'ycm-core/YouCompleteMe'` (or comment out the YCM line in `~/.vimplus/.vimrc`).

While you are at it, bind `,mp` (browser preview), `,mv` (terminal rendering via `glow`), and `coc.nvim` navigation keys in `~/.vimrc.custom.config`:

```vim
" Append to ~/.vimrc.custom.config
" Common coc.nvim navigation (gd: go to definition, gr: find references)
nmap <silent> gd <Plug>(coc-definition)
nmap <silent> gr <Plug>(coc-references)

" Markdown preview shortcuts (default leader is comma ,)
nnoremap <leader>mp :MarkdownPreview<CR>
nnoremap <leader>mv :!glow %<CR>
```

### 4.3 Install Vim Plugins

```bash
# Install all plugins in batch
vim -c "PlugInstall" -c "q" -c "q"
```

This launches Vim, runs `:PlugInstall` for everything declared in `.vimrc` and `.vimrc.custom.plugins`, and exits automatically when done.

### 4.4 Install the Nerd Font

vimplus relies on a Nerd Font (a patched monospace font with developer icons). Copy it into your user font directory and refresh the cache:

```bash
# Install Nerd Font into the user font directory
mkdir -p ~/.local/share/fonts
cp ~/.vimplus/fonts/"Droid Sans Mono Nerd Font Complete.otf" ~/.local/share/fonts/
fc-cache -vf ~/.local/share/fonts
```

Next, open your terminal preferences and set the font to `Droid Sans Mono Nerd Font`. Without this, icons in the file tree and status line will render as empty boxes.

---

## 5. Configure coc.nvim

[coc.nvim](https://github.com/neoclide/coc.nvim) is an LSP (Language Server Protocol) client for Vim. Paired with `clangd`, it provides C/C++ autocompletion, go-to-definition, and real-time diagnostics.

Create the coc configuration file if the installer did not generate one:

```bash
cat > ~/.vim/coc-settings.json << 'EOF'
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false
}
EOF
```

Install the `coc-clangd` extension from Vim (the `-sync` flag ensures installation finishes before Vim exits):

```bash
# Open a buffer, install coc-clangd synchronously, then exit
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

Open a C/C++ file to confirm `clangd` is active:

```bash
vim test.c
# Run :CocInfo in Vim to inspect coc status
# Run :CocCommand clangd.workspace.diagnostic to verify the clangd connection
```

---

## 6. Common Pitfalls

### 6.1 yarn Errors When Installing markdown-preview.nvim

During `PlugInstall`, `markdown-preview.nvim` frequently fails with an error like:

```text
yarn install v1.22.x
error An unexpected error occurred
```

The plugin needs a manual `yarn` build step after cloning. Run:

```bash
# Enter the plugin directory and run yarn install manually
cd ~/.vim/plugged/markdown-preview.nvim && yarn install && cd app && yarn install
```

Once the build completes, press `,mp` (or run `:MarkdownPreview` in Vim) to open a live Markdown preview in your browser.

### 6.2 Font Icons Still Render as Boxes

If icons still show up as boxes after installing the Nerd Font and selecting it in terminal preferences, check two things:

1. Confirm you ran `fc-cache -vf ~/.local/share/fonts` to rebuild the font cache.
2. **Close and reopen your terminal**—terminals load fonts at startup, so changing preferences mid-session does not always take effect immediately.

---

## 7. Verification Checklist

Open a C/C++ file and verify each feature:

| Feature | Shortcut / Command | Expected Result |
|---|---|---|
| File tree | `,n` | Opens the NERDTree file explorer on the left |
| Fuzzy file search | `,f` | Opens the LeaderF file search popup |
| Code completion | Automatic while typing | Opens the completion menu with function and variable candidates |
| Go to definition | `gd` | Jumps the cursor to the symbol's definition |
| Find references | `gr` | Lists all references to the symbol under the cursor |
| Live diagnostics | Open a file with syntax/type errors | Highlights errors with red underlines |
| Tagbar | `,t` | Opens the symbol outline (functions, variables, macros) on the right |
| Markdown preview | `,mp` | Opens a live Markdown preview in the browser |
| Terminal Markdown | `,mv` | Renders the Markdown file in the terminal with `glow` |
| Multi-cursor editing | `Ctrl+n` to select → `c` to edit | Edits multiple occurrences simultaneously |

If every item works as expected, your development environment is ready.

---

## 8. Extending to Other Languages

To add support for additional languages, install the corresponding coc extension:

| Extension | Language | Install Command |
|---|---|---|
| coc-pyright | Python | `:CocInstall coc-pyright` |
| coc-json | JSON | `:CocInstall coc-json` |
| coc-html | HTML | `:CocInstall coc-html` |
| coc-css | CSS | `:CocInstall coc-css` |
| coc-sh | Bash | `:CocInstall coc-sh` |

---

## 9. Backup and Migration

Once everything is tuned, back up these files so you can restore the setup quickly on a new machine:

```bash
# Archive the main vimplus directory
tar czf vimplus-backup.tar.gz -C ~ .vimplus

# Back up custom configs and coc settings
cp ~/.vimrc.custom.config ~/vimplus-custom-config.backup
cp ~/.vimrc.custom.plugins ~/vimplus-custom-plugins.backup
cp ~/.vim/coc-settings.json ~/coc-settings.backup
```

To restore on another machine, extract the archive and recreate the symlinks:

```bash
tar xzf vimplus-backup.tar.gz -C ~
rm -f ~/.vimrc && ln -s ~/.vimplus/.vimrc ~/.vimrc
cp ~/vimplus-custom-plugins.backup ~/.vimrc.custom.plugins
cp ~/vimplus-custom-config.backup ~/.vimrc.custom.config
mkdir -p ~/.vim
ln -sf ~/.vimplus/colors ~/.vim/colors
ln -sf ~/.vimplus/ftplugin ~/.vim/ftplugin
ln -sf ~/.vimplus/autoload ~/.vim/autoload
cp ~/coc-settings.backup ~/.vim/coc-settings.json
vim -c "PlugInstall" -c "q" -c "q"
```

---

*Last updated: 2026-11-30*
