---
title: "Harmonisation esthétique et productivité complète des outils de développement sous Ubuntu : guide pratique VS Code / Cursor / tmux / Git Delta / fzf / Typora"
date: 2026-12-04 11:05:00
updated: 2026-12-04 11:25:00
tags:
  - Environnement Linux
categories:
  - Outils Linux
series: ubuntu-gnome
series_index: 8
description: "Validation sur deux machines Ubuntu 22.04 / 24.04 : harmonisation autour de Catppuccin Mocha + Fluent-round-Dark + Inter / HarmonyOS Sans SC / Sarasa pour VS Code, Cursor, tmux sans plugin, git-delta, fzf/fd/zoxide, Typora, Guake et gedit."
cover: /img/ubuntu-gnome/06-devtools-cover.webp
---

Nous avons posé le socle bureau et les utilitaires CLI de base dans [l'article #4](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/), puis transformé notre Vim 9 + `vimplus` classique en éditeur en verre dépoli sombre dans [l'article #7](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/). Mais dès que l'on passe une journée entière à coder sur son poste principal, on s'aperçoit vite qu'il manque la dernière pièce du puzzle — les **outils de développement quotidiens** entre lesquels on bascule sans cesse :

- VS Code et Cursor ont beau porter le bon thème, l'interligne reste trop serré, les points d'espaces blancs encombrent la lecture et les moteurs `clangd` de chaque éditeur suivent chacun leurs propres règles de complétion et de formatage ;
- dès qu'on ouvre un panneau `tmux`, les couleurs vraies 24 bits et les soulignements ondulés LSP de Vim 9 se dégradent instantanément, tandis que le copier-coller entre X11 local et SSH devient capricieux ;
- `git diff` reste cantonné au rouge/vert brut par défaut, et chercher un fichier ou changer de répertoire oblige encore à taper `find` + `cd` à la main ;
- dès qu'on ouvre Typora pour rédiger une note, qu'on déploie le terminal déroulant Guake ou qu'on inspecte un fichier de configuration dans gedit, l'unité visuelle se brise aussitôt.

Cet article aligne d'un seul tenant ces quatre modules sur le langage visuel unifié de toute la série — **`Catppuccin Mocha` + `Fluent-round-Dark` + bleu d'accent `#89b4fa` + `Inter` / `HarmonyOS Sans SC` / `Sarasa Term SC Nerd`**. L'ensemble a été validé sur deux postes réels — **Ubuntu 22.04 LTS (Vim 9.2 / tmux 3.2a)** et **Ubuntu 24.04 LTS (Vim 9.1 / tmux 3.4)** — avec tous les garde-fous directement intégrés dans des configurations prêtes à l'emploi.

Vue d'ensemble des quatre modules traités :

| Module | Outils couverts | Livrables clés | Emplacements |
| :--- | :--- | :--- | :--- |
| **Finitions double IDE** | VS Code / Cursor | Surlignage cloisonné par thème, typographie aérée latin/CJK 2:1, protection gros fichiers, accélération GPU du terminal intégré, `clangd` unifié sur les deux éditeurs | `~/.config/{Code,Cursor}/User/settings.json` |
| **Multiplexeur sans plugin** | `tmux` (3.2a / 3.4) | Barre d'état native Catppuccin Mocha en pilules, relais TrueColor + soulignements ondulés, presse-papiers double canal `xclip` / OSC 52 | `~/.tmux.conf` |
| **Chaîne Git & recherche** | `delta` / `fzf` / `fd` / `zoxide` / `bat` | Binaires statiques sans `sudo`, `git diff` Catppuccin, aperçu syntaxique/arborescent `Ctrl+T`/`Alt+C`, saut intelligent `z` | `~/.local/bin/`, `~/.gitconfig`, `~/.zshrc`, `~/.config/bat/config` |
| **Finition outils légers** | Typora / Guake / gedit | Thème Catppuccin Mocha + surcharge des trois polices système + palette 18 couleurs 16 bits + style GtkSourceView | `~/.config/Typora/`, `dconf`, `~/.local/share/gtksourceview-4/styles/` |

<!-- more -->

---

## I. VS Code & Cursor : au-delà du simple thème, finitions et alignement bimode

Une fois `Catppuccin Mocha` et `Material Icon Theme` installés (cf. article #4), appliquez ces réglages communs dans `~/.config/Code/User/settings.json` et `~/.config/Cursor/User/settings.json` pour aligner le confort de lecture et le comportement C/C++ sur les deux éditeurs :

```jsonc
{
  // 1. 主题与作用域限定高亮（用 "[Catppuccin Mocha]" 锁死作用域，避免日后切主题串色）
  "workbench.colorTheme": "Catppuccin Mocha",
  "workbench.iconTheme": "material-icon-theme",
  "catppuccin.accentColor": "blue",
  "workbench.colorCustomizations": {
    "[Catppuccin Mocha]": {
      "editor.lineHighlightBackground": "#31324488",
      "editor.lineHighlightBorder": "#45475a66"
    }
  },

  // 2. 排版、光标动效与大文件保护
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

  // 3. 内置终端性能与对比度兜底
  "terminal.integrated.fontFamily": "'Sarasa Term SC Nerd', monospace",
  "terminal.integrated.gpuAcceleration": "on",
  "terminal.integrated.minimumContrastRatio": 4.5,

  // 4. Markdown 预览暗色对齐（如安装了 Markdown Preview Enhanced）
  "markdown-preview-enhanced.previewTheme": "github-dark.css",

  // 5. 双端 C/C++ 统一交由 clangd + clang-format（禁用 C_Cpp 内置引擎避免双份诊断打架）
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

Quelques arbitrages à effet immédiat :
- **`editor.lineHeight: 1.5` + `fontSize: 16`** : donne de l'air aux caractères mixtes 2:1 de `Sarasa Term SC Nerd`, limitant la fatigue visuelle sur les longues fonctions ;
- **`editor.renderWhitespace: "boundary"`** : contrairement à `"all"`, élimine le bruit visuel des points entre les mots tout en continuant de signaler nettement l'indentation et les espaces superflus en fin de ligne ;
- **Image d'arrière-plan (facultatif)** : si vous utilisez une extension de fond d'écran dans l'éditeur, pointez impérativement vers un **fichier local** avec `"opacity"` limité à **`0.1`** afin d'éviter tout lien externe mort et de préserver le contraste du code.

**Rendu réel (surlignage cloisonné Catppuccin Mocha + ligatures `Sarasa Term SC Nerd` et `lineHeight: 1.5` + espaces `boundary` + coloration sémantique `clangd` et Inlay Hints)** :

![Rendu réel des finitions Catppuccin Mocha dans VS Code, typographie à ligatures Sarasa et coloration sémantique clangd](/img/ubuntu-gnome/06-devtools-vscode-refine.webp)

**Vérification rapide** : ouvrez un même projet C++ et vérifiez dans la barre d'état inférieure que le serveur de langage actif est bien `clangd` sans diagnostics `C/C++` en double ; ouvrez ensuite un gros journal ou un volumineux fichier JSON pour confirmer l'activation fluide du mode d'optimisation gros fichiers sans perte d'images.

---

## II. `tmux` : barre d'état native Catppuccin Mocha en pilules sans plugin et relais intégral

Beaucoup introduisent TPM et une cascade de plugins Shell pour habiller `tmux`, ajoutant à la fois de la maintenance et de multiples `fork` de sous-processus à chaque rafraîchissement de la barre d'état. En réalité, un unique fichier `~/.tmux.conf` purement natif (zéro plugin externe, zéro surcoût au démarrage, compatible **tmux 3.2a / 3.4**) suffit à offrir **une barre d'état Catppuccin Mocha en pilules + le relais TrueColor et soulignements ondulés pour Vim 9 + le presse-papiers double canal local/SSH** :

```tmux
# ~/.tmux.conf（零插件原生方案，兼容 tmux 3.2a / 3.4）

# ─── 前缀键 ───────────────────────────────────────────────
set -g prefix C-b
bind C-b send-prefix

# ─── 基础与真彩色 / 弯波浪线透传（确保 tmux 内 Vim 9 + coc.nvim 零降级）───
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

# ─── 高频分屏与无前缀切换快捷键 ────────────────────────────
bind r source-file ~/.tmux.conf \; display "tmux 配置已重载"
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

# ─── 复制模式与系统剪贴板双通道兼容（本地 X11 走 xclip，SSH 无 $DISPLAY 回退 OSC 52）───
setw -g mode-keys vi
set -g set-clipboard on
bind -T copy-mode-vi v send-keys -X begin-selection
if-shell "command -v xclip >/dev/null 2>&1 && [ -n \"\$DISPLAY\" ]" \
  "bind -T copy-mode-vi y send-keys -X copy-pipe-and-cancel 'xclip -in -selection clipboard'" \
  "bind -T copy-mode-vi y send-keys -X copy-selection-and-cancel"

# ─── Catppuccin Mocha 原生胶囊状态栏（需 Nerd Font，按下 Ctrl+B 时左侧胶囊变桃橙色 #fab387）───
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

# ─── 面板边框与命令行提示样式 ──────────────────────────────
set -g pane-border-style "fg=#313244"
set -g pane-active-border-style "fg=#89b4fa"
set -g message-style "bg=#313244,fg=#89b4fa,bold"
set -g message-command-style "bg=#313244,fg=#fab387,bold"
setw -g mode-style "bg=#45475a,fg=#cdd6f4,bold"
```

> **Remarque** : les extrémités arrondies (``/``) et les icônes nécessitent que votre terminal utilise `Sarasa Term SC Nerd` (ou toute police Nerd Font v3). Pour le presse-papiers X11 local, installez `xclip` (`sudo apt install -y xclip`) ; dans une session SSH distante sans `$DISPLAY`, la configuration bascule automatiquement sur le protocole natif OSC 52 sans erreur.

**Rendu réel (à gauche : diff coloré `git-delta`, à droite : `bat` Catppuccin Mocha + arborescence `eza`, en bas : barre d'état `tmux` native en pilules sans plugin)** :

![Rendu réel de la barre d'état tmux native Catppuccin Mocha en pilules sans plugin, du diff coloré git-delta et du split bat/eza](/img/ubuntu-gnome/06-devtools-tmux-delta.webp)

**Vérification rapide** :

```bash
# 重载配置（或在 tmux 内按 Ctrl+B 后按 r）
tmux source-file ~/.tmux.conf

# 在 tmux 内验证 24-bit 真彩色与红色弯波浪下划线透传
printf '\x1b[4:3m\x1b[58:2::243:139:168mCurly Undercurl OK\x1b[59m\x1b[4:0m\n'
```

Vous devez voir s'afficher `Curly Undercurl OK` souligné d'une vague rouge, et dès que vous pressez `Ctrl+B`, la pilule de session bleue en bas à gauche doit virer immédiatement à l'orange pêche `#fab387`.

---

## III. Chaîne de productivité Git et recherche/navigation terminal (`delta` + `fzf` + `fd` + `zoxide` + `bat`)

Les dépôts `apt` officiels d'Ubuntu 22.04 et 24.04 embarquent souvent des versions datées de ces outils (à tel point que `fzf --zsh` y fait défaut). En installant uniformément leurs **binaires statiques précompilés dans `~/.local/bin/`**, on évite `sudo`, on garde le système propre et on obtient un comportement strictement identique sur les deux versions d'Ubuntu.

### 1. Installation sans `sudo` des binaires statiques et alignement du thème `bat`

Sur la base des versions validées sur nos postes (`delta 0.23.0`, `fzf 0.75.0`, `fd 10.5.2`, `zoxide 0.11.0`, `bat 0.27.0`), assurez-vous que `~/.local/bin` figure en tête de votre `PATH`, extrayez les archives `x86_64-unknown-linux-musl` (`linux_amd64` pour `fzf`) depuis les GitHub Releases officielles dans `~/.local/bin/` avec les droits d'exécution, puis alignez la palette Catppuccin :

```bash
mkdir -p ~/.local/bin ~/.config/delta ~/.config/bat

# 下载官方 Catppuccin delta 配色清单
curl -fsSL https://raw.githubusercontent.com/catppuccin/delta/main/catppuccin.gitconfig \
  -o ~/.config/delta/catppuccin.gitconfig

# 统一 bat 主题为内置 Catppuccin Mocha（与 delta 的 syntax-theme 严丝合缝）
cat > ~/.config/bat/config << 'EOF'
# Modern dark bat configuration
--theme="Catppuccin Mocha"
--style="numbers,changes,header"
--italic-text=always
EOF
```

Vérifiez ensuite l'ensemble des versions :

```bash
delta --version && fzf --version && fd --version && zoxide --version && bat --version
```

### 2. Brancher `git-delta` dans `~/.gitconfig`

Ajoutez les sections suivantes dans `~/.gitconfig`, en activant au passage le format de conflit `zdiff3` et la mise en évidence des blocs de code déplacés :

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

> Avec `navigate = true`, il suffit d'appuyer sur `n` / `N` dans un long `git diff` ou `git log -p` pour sauter directement d'un fichier ou d'un bloc modifié à l'autre.

### 3. Chaîner `fzf` + `fd` + `bat` + `eza` + `zoxide` dans `~/.zshrc`

Ajoutez le bloc suivant à la fin de `~/.zshrc` (chaque outil est protégé par un test `command -v` afin qu'aucune absence ne produise d'erreur à l'ouverture du shell) :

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
  # 先清掉 Oh-My-Zsh 旧 zsh-z 插件可能遗留的 alias z='zshz 2>&1'，避免遮蔽 zoxide 函数
  unalias z 2>/dev/null
  eval "$(zoxide init zsh)"
fi
# <<< modern-cli-efficiency <<<
```

Vous débloquez immédiatement 4 réflexes ultra-productifs :
- **`Ctrl+T`** : recherche floue instantanée de fichiers via `fd` (en excluant `.git`) avec aperçu coloré `bat` Catppuccin Mocha à droite ;
- **`Alt+C`** : recherche floue de sous-répertoires avec aperçu arborescent `eza --tree` en direct, puis `cd` immédiat sur Entrée ;
- **`Ctrl+R`** : recherche floue dans tout l'historique Zsh dans une fenêtre sombre à coins arrondis ;
- **`z <mot-clé>` / `zi`** : saut direct vers n'importe quel répertoire profond selon votre fréquence et récence d'accès, ou sélection interactive via `fzf` avec `zi`.

**Rendu réel (fenêtre flottante arrondie `fzf` Catppuccin Mocha + filtrage `fd` + aperçu de code en direct `bat`)** :

![Rendu réel de la fenêtre arrondie fzf Catppuccin Mocha combinée au filtrage fd et à l'aperçu syntaxique bat](/img/ubuntu-gnome/06-devtools-fzf-preview.webp)

**Vérification rapide** :

```bash
source ~/.zshrc
# 确认 z 由 zoxide 函数接管（预期输出 z: function，而不是 alias）
whence -w z
# 在任意有改动的 Git 仓库验证 delta 生效
git diff
```

---

## IV. Harmonisation visuelle des outils bureau légers (Typora / Guake / gedit)

Terminons par les 3 logiciels graphiques légers que l'on ouvre ponctuellement au fil de la journée, pour supprimer définitivement toute fenêtre blanche inattendue ou police dépareillée.

### 1. Typora : Catppuccin Mocha + surcharge des trois polices système

1. Téléchargez `catppuccin-mocha.css` ainsi que `catppuccin/{catppuccin-base,mocha}.css` depuis le dépôt officiel [catppuccin/typora](https://github.com/catppuccin/typora) dans `~/.config/Typora/themes/` ;
2. Ajoutez en fin de `~/.config/Typora/themes/catppuccin-mocha.css` la surcharge des polices afin que le corps de texte et les blocs de code s'alignent sur les trois polices du bureau :

```css
@import url('./catppuccin/catppuccin-base.css');
@import url('./catppuccin/mocha.css');

/* 对齐系统桌面与代码字体：Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd */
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

3. Mettez à jour le bloc `defaultFontFamily` dans `~/.config/Typora/conf/conf.user.json` :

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

4. Redémarrez Typora, puis sélectionnez **Thèmes → Catppuccin Mocha** dans la barre de menus.

**Rendu réel (Typora Catppuccin Mocha + texte et tableaux en `Inter` / `HarmonyOS Sans SC` et blocs de code en `Sarasa Term SC Nerd`)** :

![Rendu réel du thème sombre Catppuccin Mocha dans Typora avec surcharge des trois polices système](/img/ubuntu-gnome/06-devtools-typora-mocha.webp)

### 2. Guake (terminal déroulant) : thème et palette 18 couleurs via `dconf`

Guake stocke sa palette de 18 couleurs au format hexadécimal GTK 16 bits (16 couleurs ANSI + premier plan `#cdd6f4` + arrière-plan `#1e1e2e`). Exécutez cette série de commandes `dconf write` testée sur machine réelle pour tout appliquer d'un bloc :

```bash
dconf write /apps/guake/general/gtk-theme-name "'Fluent-round-Dark'"
dconf write /apps/guake/general/use-default-font false
dconf write /apps/guake/style/background/transparency 77
dconf write /apps/guake/style/font/style "'Sarasa Term SC Nerd 13'"
dconf write /apps/guake/style/font/palette-name "'Catppuccin Mocha'"
dconf write /apps/guake/style/font/palette "'#454547475A5A:#F3F38B8BA8A8:#A6A6E3E3A1A1:#F9F9E2E2AFAF:#8989B4B4FAFA:#F5F5C2C2E7E7:#9494E2E2D5D5:#BABAC2C2DEDE:#58585B5B7070:#F3F38B8BA8A8:#A6A6E3E3A1A1:#F9F9E2E2AFAF:#8989B4B4FAFA:#F5F5C2C2E7E7:#9494E2E2D5D5:#A6A6ADADC8C8:#CDCDD6D6F4F4:#1E1E1E1E2E2E'"
```

Vérification : `dconf dump /apps/guake/style/` doit afficher exactement `palette-name='Catppuccin Mocha'` et `style='Sarasa Term SC Nerd 13'`.

### 3. gedit (éditeur de texte léger) : style Catppuccin GtkSourceView 4

Installez le schéma de couleurs officiel `catppuccin/gedit` et alignez la police monospace :

```bash
mkdir -p ~/.local/share/gtksourceview-4/styles
curl -fsSL https://raw.githubusercontent.com/catppuccin/gedit/main/themes/catppuccin-mocha.xml \
  -o ~/.local/share/gtksourceview-4/styles/catppuccin-mocha.xml

dconf write /org/gnome/gedit/preferences/editor/use-default-font false
dconf write /org/gnome/gedit/preferences/editor/editor-font "'Sarasa Term SC Nerd 13'"
dconf write /org/gnome/gedit/preferences/editor/scheme "'catppuccin-mocha'"
```

Vérification : `dconf dump /org/gnome/gedit/preferences/editor/` doit afficher `scheme='catppuccin-mocha'` et `editor-font='Sarasa Term SC Nerd 13'`.

---

## V. Sauvegarde, rollback et synchronisation bimachine Ubuntu 22.04 / 24.04

Toutes les modifications de cet article résident à 100 % dans votre répertoire personnel, sans toucher à aucun fichier de paquet système : sauvegarde, retour arrière et réplication sur une seconde machine tiennent donc en quelques commandes.

### 1. Instantané préalable et rollback sans perte

```bash
# 一键备份
BACKUP_DIR=~/.local/share/devtools-beautify-backup
mkdir -p "$BACKUP_DIR"
cp -a ~/.tmux.conf ~/.gitconfig ~/.zshrc ~/.config/bat/config "$BACKUP_DIR/" 2>/dev/null || true
cp -a ~/.config/Code/User/settings.json "$BACKUP_DIR/vscode-settings.json" 2>/dev/null || true
cp -a ~/.config/Cursor/User/settings.json "$BACKUP_DIR/cursor-settings.json" 2>/dev/null || true
dconf dump /apps/guake/ > "$BACKUP_DIR/guake.dconf" 2>/dev/null || true
dconf dump /org/gnome/gedit/ > "$BACKUP_DIR/gedit.dconf" 2>/dev/null || true

# 需要局部或整体回滚时，按需还原对应文件与 dconf 即可：
# cp -a "$BACKUP_DIR/.tmux.conf" ~/.tmux.conf && tmux source-file ~/.tmux.conf
# dconf load /apps/guake/ < "$BACKUP_DIR/guake.dconf"
# dconf load /org/gnome/gedit/ < "$BACKUP_DIR/gedit.dconf"
```

### 2. Alignement en une commande entre Ubuntu 22.04 et 24.04

Comme les binaires statiques (`~/.local/bin/{delta,fzf,fd,zoxide,bat}`) et l'ensemble des configurations résident dans `$HOME`, et que `~/.tmux.conf` fonctionne sans aucune modification sur **tmux 3.2a (22.04)** comme sur **tmux 3.4 (24.04)**, il suffit de synchroniser ces chemins puis d'exécuter `source ~/.zshrc` :

```bash
# 示例：保持家目录相对层级同步到另一台 Ubuntu 开发机（将 <remote-host> 替换为目标主机名）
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

(Si les deux machines partagent la même architecture Linux, vous pouvez également synchroniser `~/.local/bin/{delta,fzf,fd,zoxide,bat}` dans la foulée pour éviter un second téléchargement.)

De l'amorçage (GRUB / Plymouth / GDM) au bureau GNOME en verre dépoli sombre, en passant par les polices, la méthode de saisie, Vim 9 classique et enfin VS Code / Cursor / `tmux` / Git Delta / `fzf` / Typora / Guake / gedit, votre poste de développement Ubuntu dispose désormais d'une **cohérence visuelle et d'une chaîne de productivité parfaitement bouclées du noyau jusqu'au dernier outil quotidien**.

---

## Navigation de la série

| N° | Article | Points clés |
| :---: | :--- | :--- |
| `#0` | [Configuration Poste Ubuntu — Sommaire](/fr/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Architecture complète, ligne de base bimachine et parcours de lecture |
| `#1` | [Guide de configuration de l'environnement de bureau GNOME sous Ubuntu 22.04](/fr/2026/04/02/linux-tools/gnome-setup/) | Premiers pas : extensions GNOME, habitudes de fenêtres et choix X11/Wayland |
| `#2` | [Socle visuel du bureau, effet verre dépoli et dépannage des deux gestionnaires de fichiers](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + fond d'écran dynamique, réglage Blur my Shell et dépannage Nautilus/Nemo |
| `#3` | [Système de polices, liaison forte fontconfig, fcitx5 et dépannage des raccourcis clavier](/fr/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, liaison forte et dépannage IME |
| `#4` | [CLI terminal, harmonisation Qt5, VS Code/Cursor et intégration sombre de Chrome](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, palette qt5ct, éditeurs et script Chrome non destructif |
| `#5` | [Boucle complète de GRUB, Plymouth et GDM jusqu'à l'écran de verrouillage](/fr/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | GRUB baseline JPEG, Plymouth bgrt, GDM non destructif et matrice globale de rollback |
| `#6` | [Guide d'installation et de configuration de vimplus sur Ubuntu](/fr/2026/04/01/linux-tools/vimplus-setup/) | Adaptation non intrusive de vimplus : coc.nvim + clangd, raccourcis LSP complets et aperçu Markdown bimode |
| `#7` | [Sans migrer vers Neovim : transformer un Vim 9 + vimplus classique en éditeur moderne en verre dépoli sombre sans modification intrusive](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Fond transparent Catppuccin Mocha, popups opaques arrondis, barre en pilules, guides d'indentation natifs Vim 9 et optimisation gros fichiers par buffer |
| **`#8`** | **[Harmonisation esthétique et productivité complète des outils de développement sous Ubuntu : guide pratique VS Code / Cursor / tmux / Git Delta / fzf / Typora](/fr/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/)** (article actuel) | **Finitions VS Code/Cursor, barre tmux native en pilules sans plugin, chaîne delta/fzf/fd/zoxide et harmonisation Typora/Guake/gedit** |
