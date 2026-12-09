---
title: "Vim 9 + vimplus : dépannage tmux, CoC, flou et démarrage"
date: 2026-12-09 15:45:00
updated: 2026-12-09 15:45:00
tags:
  - Environnement Linux
  - Workflow et prise en main
categories:
  - Outils Linux
series: ubuntu-gnome
series_index: 9
description: "Dépannage Vim 9 + vimplus testé sur Ubuntu 22.04/24.04 : couleurs vraies tmux, verre dépoli, popups coc.nvim, gros fichiers et démarrage à froid."
cover: /img/ubuntu-gnome/07-vim9-troubleshooting-cover.webp
---

Sur Ubuntu, un socle classique **Vim 9 + `vimplus` + `coc.nvim`** est naturellement stable. Mais dès que l'on y ajoute une imbrication `tmux`, les couleurs vraies 24 bits, un fond verre dépoli transparent et une protection pour les gros fichiers `> 2 Mo`, ce sont presque toujours les sept ou huit mêmes incidents qui reviennent.

Cet article ne couvre pas l'installation depuis zéro (voir le [Guide d'installation et de configuration de vimplus sur Ubuntu](/fr/2026/04/01/linux-tools/vimplus-setup/), et pour l'habillage esthétique voir [Vim 9 en verre dépoli sombre sans migrer vers Neovim](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)). Tout est organisé en fiche de dépannage directe **Symptôme → Cause racine → Correctif minimal**. L'ensemble des commandes a été validé sur deux machines sous **Ubuntu 22.04 (Vim 9.2 Huge + `coc.nvim` + `tmux 3.2a`)** et **Ubuntu 24.04 (Vim 9.1 + `tmux 3.4`)**, et les scripts modulaires associés sont disponibles dans [`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit) (`--only vim9-frosted`).

| Symptôme fréquent | Cause racine habituelle | Section |
| :--- | :--- | :-: |
| Couleurs délavées ou retour en 256 couleurs dans `tmux` | Séquences `t_8f`/`t_8b` absentes ou relais `RGB` non activé dans `tmux` | [II. Couleurs vraies et tmux](#II-Couleurs-vraies-alterees-et-degradation-sous-tmux) |
| `guibg=NONE` reste opaque ou disparaît au rechargement | `highlight` placé après `:colorscheme` sans hook `ColorScheme` | [III. Verre dépoli et popups](#III-Transparence-verre-depoli-inactive-et-popups-illisibles) |
| Erreur `E185: Cannot find color scheme` sur une nouvelle machine | Plugin de thème pas encore installé via `:PlugInstall`, sans repli `try/catch` | [III. Verre dépoli et popups](#III-Transparence-verre-depoli-inactive-et-popups-illisibles) |
| Pilules de barre d'état en `□`, curseur figé, guillemets JSON masqués | Police sans glyphes Nerd Font, `t_SI`/`t_EI` absents, interférence `conceal` de `indentLine` | [IV. Barre d'état et guides](#IV-Glyphes-Airline-casses-forme-du-curseur-et-guides-indentLine-lents) |
| `coc.nvim` sans complétion, en-têtes soulignés en rouge ou popups carrés | `compile_commands.json` absent, Node trop ancien ou `floatConfig` non configuré | [V. Dépannage coc.nvim](#V-Erreurs-courantes-de-coc-nvim-clangd-et-popups-sans-coins-arrondis) |
| Démarrage > 500 ms, ou coloration disparue après un gros fichier | Regex nom complet dans `NERDTree` ; fuite globale `eventignore`/`syntax off` sur gros fichier | [VI. Démarrage et gros fichiers](#VI-Demarrage-a-froid-lent-et-pollution-globale-par-les-hooks-sur-gros-fichiers) |

<!-- more -->

---

## I. Contrôle préalable : options de compilation de Vim 9

Avant de modifier la moindre configuration, vérifiez que le binaire `vim` actif n'est pas l'édition allégée d'Ubuntu (`vim-tiny`) ni une ancienne version 8.x, et qu'il embarque les 5 groupes d'options de compilation indispensables à un rendu moderne et au LSP :

```bash
vim --version | head -n 4
vim --version | grep -oE '[+-](termguicolors|popupwin|timers|clipboard|xterm_clipboard|python3/dyn|python3)' | sort -u
```

Sur Ubuntu 22.04 avec Vim 9.2 (édition Huge), la sortie de référence attendue est la suivante :

```text
VIM - Vi IMproved 9.2 (2026 Feb 14)
+clipboard
+popupwin
+python3/dyn
+termguicolors
+timers
+xterm_clipboard
```

Voici les pannes caractéristiques déclenchées par chaque option manquante :

| Option | Panne observée en cas d'absence | Correctif |
| :--- | :--- | :--- |
| `+termguicolors` | Couleurs vraies 24 bits indisponibles, palette Catppuccin Mocha faussée | Sous Ubuntu 24.04, `apt install vim-gtk3` fournit directement Vim 9.1 ; sous 22.04 (dépôt en 8.2), compiler depuis les sources ou utiliser un PPA Vim 9 |
| `+popupwin` | Les fenêtres flottantes de documentation et de complétion `coc.nvim` ne s'affichent pas | Installer `vim-gtk3` ou compiler depuis les sources avec `--with-features=huge` |
| `+timers` | La boucle d'événements asynchrone de `coc.nvim` refuse de démarrer | Même solution : version Normal ou Huge requise |
| `+clipboard` / `+xterm_clipboard` | `"+y` / `"+p` ne communiquent pas avec le presse-papiers système ni la sélection X11 | Installer `vim-gtk3` (qui fournit aussi le support du presse-papiers X11) |
| `+python3/dyn` ou `+python3` | Les plugins `vimplus` dépendant de Python 3 (comme `LeaderF`) lèvent une erreur | Ajouter `--enable-python3interp=dynamic` lors de la compilation (les paquets de distribution compilent souvent `+python3` en statique) |

---

## II. Couleurs vraies altérées et dégradation sous `tmux`

### 1. Symptôme : couleurs normales dans le terminal brut, ternes ou délavées dans `tmux`

Lorsque Vim détecte `$TMUX` ou un `&term` commençant par `screen`/`tmux`, il n'émet pas par défaut les séquences d'échappement RGB 24 bits. Même avec `set termguicolors`, le rendu peut silencieusement retomber en 256 couleurs.

### 2. Correctif minimal (alignement côté Vim + `tmux`)

Commencez par déclarer explicitement les séquences RGB en haut de `~/.vimrc.custom.config`, avant d'activer `termguicolors` :

```vim
if has('termguicolors')
    if !empty($TMUX) || &term =~# '^screen\|^tmux'
        let &t_8f = "\<Esc>[38;2;%lu;%lu;%lum"
        let &t_8b = "\<Esc>[48;2;%lu;%lu;%lum"
    endif
    set termguicolors
endif
```

Vérifiez ensuite `~/.tmux.conf` (compatible tmux 3.2a / 3.4) pour relayer à la fois les couleurs vraies et les soulignements ondulés (Undercurl) des diagnostics LSP vers le terminal hôte :

```tmux
set -g default-terminal "tmux-256color"
set -as terminal-features ",xterm-256color:RGB"
set -ga terminal-overrides ",*256col*:Tc"
set -as terminal-overrides ',*:Smulx=\E[4::%p1%dm'
set -as terminal-overrides ',*:Setulc=\E[58::2::%p1%{65536}%/%d::%p1%{256}%/%{255}%&%d::%p1%{255}%&%d%;m'
set -sg escape-time 10
```

> **Remarque** : `terminal-features` et `terminal-overrides` sont négociés à l'attachement du client tmux : un simple `tmux source-file ~/.tmux.conf` ne met pas à jour les clients déjà attachés ni les panneaux existants. Détachez puis rattachez-vous (ou redémarrez le serveur tmux) et ouvrez un nouveau panneau avant de lancer la vérification ci-dessous.

### 3. Sortie de vérification attendue

```bash
# Vérifier que tmux a chargé les capacités RGB/Tc/Smulx/Setulc
tmux info | grep -E 'RGB|Tc|Smulx|Setulc'

# Tester les couleurs vraies 24 bits et le soulignement ondulé rouge
printf '\x1b[4:3m\x1b[58:2::243:139:168mCurly Undercurl OK\x1b[59m\x1b[4:0m\n'
```

Le terminal doit afficher nettement `Curly Undercurl OK` avec un soulignement ondulé rouge. Exécutez ensuite `:echo &term &termguicolors` dans Vim : la sortie attendue est `tmux-256color 1` dans tmux (et `xterm-256color 1` dans le terminal brut).

---

## III. Transparence verre dépoli inactive et popups illisibles

### 1. Symptôme A : `highlight Normal guibg=NONE` est bien présent, mais redevient opaque au rechargement

C'est le piège le plus courant chez les utilisateurs de `vimplus`. Chaque exécution de `:colorscheme` efface et réinitialise les groupes de surbrillance : lancez d'abord `:verbose hi Normal` et `:verbose hi Pmenu` dans Vim pour repérer d'un coup d'œil le script et la ligne qui écrasent en dernier la couleur de fond.

La bonne méthode consiste à regrouper **la transparence de la zone d'édition** et **le fond sombre opaque des popups** dans une même fonction, à enregistrer `autocmd ColorScheme *` en premier, puis à charger `colorscheme` avec un repli (évitant aussi l'erreur `E185` sur une machine neuve avant l'installation du plugin `catppuccin`) :

```vim
function! s:ApplyTransparentCatppuccin() abort
    for l:grp in ['Normal', 'NonText', 'LineNr', 'SignColumn', 'EndOfBuffer']
        execute 'highlight ' . l:grp . ' ctermbg=NONE guibg=NONE'
    endfor
    " Popups de complétion et LSP en fond sombre opaque + bordure bleu ciel pour préserver la lisibilité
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

Si le terminal lui-même conserve un fond uni opaque, remontez à la couche bureau de l'hôte : Terminator doit avoir la transparence d'arrière-plan activée, et sous GNOME c'est la liste blanche de *Blur my Shell* qui prend en charge le flou dépoli (voir [Socle visuel du bureau, effet verre dépoli et dépannage des deux gestionnaires de fichiers](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)). Gardez à l'esprit que `guibg=NONE` hérite directement de l'arrière-plan du terminal : dans un terminal clair ou un client SSH sans fond sombre, le texte clair Catppuccin Mocha devient peu lisible ; il suffit alors de commenter `augroup ModernVimBeautify` pour revenir au fond opaque natif `#1e1e2e`.

### 2. Symptôme B : le menu de complétion et la documentation flottante laissent transparaître le code dessous

Si `Pmenu` et `CocFloating` se retrouvent aussi dans la boucle `guibg=NONE`, le texte de la fenêtre flottante se superpose au code en arrière-plan et devient illisible. Gardez-les verrouillés sur le fond opaque `#1e1e2e` comme dans `s:ApplyTransparentCatppuccin()` ci-dessus, puis contrôlez la source effective avec `:verbose hi CocFloating`.

---

## IV. Glyphes Airline cassés, forme du curseur et guides indentLine lents

### 1. Les pilules de la barre d'état s'affichent en carrés `□`

Il n'y a généralement que deux causes possibles : le terminal n'utilise pas une police Nerd Font v3 (ou n'a pas été complètement fermé puis relancé après changement), ou bien des caractères littéraux de la zone d'usage privé ont été corrompus lors d'un copier-coller depuis une page web.

Résolution en deux étapes :
1. Dans les préférences du terminal, sélectionnez `Sarasa Term SC Nerd` (ou n'importe quelle police Nerd Font v3) comme police à chasse fixe, puis **fermez toutes les fenêtres du terminal avant de le rouvrir** ;
2. Dans `~/.vimrc.custom.config`, déclarez les séparateurs en pilules avec des séquences d'échappement ASCII pures pour éviter toute corruption d'encodage :

```vim
let g:airline_left_sep = "\ue0b4"
let g:airline_left_alt_sep = "\ue0b5"
let g:airline_right_sep = "\ue0b6"
let g:airline_right_alt_sep = "\ue0b7"
```

### 2. Latence perceptible sur `Esc`, ou curseur bloqué en bloc épais en mode Insert

- **Sortie du mode Insertion poussive** : ajoutez `set ttimeoutlen=10` dans `~/.vimrc.custom.config` (évitez `0`, qui sur une liaison SSH / tmux à forte gigue risque de couper les séquences des touches fléchées en `Esc` + lettre) ;
- **Forme du curseur qui ne change pas selon le mode** : ajoutez les séquences DECSCUSR pour obtenir un bloc en Normal, une barre fine en Insert et un trait bas en Replace :

```vim
let &t_SI = "\e[6 q"
let &t_SR = "\e[4 q"
let &t_EI = "\e[2 q"
```

### 3. `indentLine` masque les guillemets JSON / Markdown et fait chuter la fluidité

Le plugin historique `indentLine` s'appuie sur le mécanisme `conceal`, qui fait souvent disparaître les guillemets doubles en JSON et les accents graves en Markdown tout en ralentissant le redessin des gros fichiers. Si vous aviez installé `Yggdroot/indentLine` manuellement, supprimez-le puis lancez `:PlugClean` et basculez sur `leadmultispace`, natif dans Vim 9 (la forme `let &listchars` évite que les espaces échappés en fin de ligne ne soient rognés par un éditeur, ce qui déclencherait `E474`) :

```vim
set list
let &listchars = 'tab:▸ ,trail:·,leadmultispace:│   '
```

> **Note de limite** : le motif `│   ` (barre verticale suivie de 3 espaces) cible par défaut une indentation de 4 espaces (C/C++, Python, Go). Pour les fichiers YAML/JSON/TypeScript indentés à 2 espaces, ajoutez une règle dédiée : `autocmd FileType yaml,json,typescript let &l:listchars = 'tab:▸ ,trail:·,leadmultispace:│ '`.

---

## V. Erreurs courantes de `coc.nvim` + `clangd` et popups sans coins arrondis

En cas d'absence de complétion, d'échec de navigation ou de diagnostics rouges sur tout le fichier, procédez en 4 étapes dans l'ordre **environnement d'exécution → base de compilation → conflit de plugins → configuration des popups** :

1. **Contrôler l'exécution via `:CocInfo` et `:CocOpenLog`** : `coc.nvim` exige Node.js `>= 16.18` (Node.js 22 LTS recommandé) ; vérifiez que `clangd` affiche l'état `running`. Si `node -v` répond dans le terminal mais que Vim ne trouve pas `node` (fréquent avec `nvm`), déclarez explicitement `let g:coc_node_path = '/path/to/node'` dans `~/.vimrc.custom.config`. Si le serveur de langage manque, vérifiez `which clangd` puis lancez `:CocInstall -sync coc-clangd`.
2. **En-têtes de bibliothèque standard ou du projet tous soulignés en rouge** : presque toujours lié à l'absence de `compile_commands.json` à la racine du projet. Sous CMake, ajoutez `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON` puis créez un lien symbolique vers la racine ; sous Makefile, installez `bear` et exécutez une fois `bear -- make`.
3. **Conflit entre l'ancien `YouCompleteMe` et `coc.nvim`** : exécutez d'abord `grep -n YouCompleteMe ~/.vimplus/.vimrc`. **Uniquement si votre ancienne version de `vimplus` déclare effectivement YCM**, ajoutez `UnPlug 'ycm-core/YouCompleteMe'` dans `~/.vimrc.custom.plugins` ; les versions récentes de `vimplus` utilisent déjà `coc.nvim` par défaut et écrire cette ligne sans vérifier provoque `E716: Key not present in Dictionary: YouCompleteMe`.
4. **Documentation flottante sans coins arrondis** : vérifiez dans `~/.vim/coc-settings.json` que `border` et `rounded` sont activés explicitement pour les trois types de popups (à condition d'avoir validé `+popupwin` à l'étape 1) :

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

## VI. Démarrage à froid lent et pollution globale par les hooks sur gros fichiers

### 1. Identifier précisément les plugins qui ralentissent le démarrage avec `--startuptime`

Ne désactivez pas vos plugins à l'aveugle : supprimez d'abord l'ancien journal, enregistrez la trace de démarrage à froid, puis triez par durée cumulée (`self+sourced`) en ordre croissant — les 15 dernières lignes désignent les plus lents :

```bash
rm -f /tmp/vim-startup.log && vim --startuptime /tmp/vim-startup.log +q
sort -k2 -n /tmp/vim-startup.log | tail -n 15
```

Dans un environnement `vimplus` complet (`NERDTree`, `Airline`, `LeaderF`, `Tagbar` et `coc.nvim`), la référence mesurée sur machine est de **131,8 ms** à froid. Si vous dépassez **350 ms**, vérifiez en priorité ces deux coupables habituels :
- **Coloration regex sur noms complets dans NERDTree** : désactivez `g:NERDTreeExactMatchHighlightFullName = 0` et `g:NERDTreePatternMatchHighlightFullName = 0` ;
- **Ralentissement de la coloration sur lignes minifiées très longues** : plafonnez la colonne colorée avec `set synmaxcol=300` et la profondeur de synchronisation avec `syntax sync maxlines=200`.

### 2. Le piège critique du one-liner classique pour gros fichiers

On croise fréquemment en ligne cette règle censée protéger l'ouverture des gros fichiers :

```vim
" Contre-exemple : ne copiez surtout pas cette écriture !
autocmd BufReadPre * if getfsize(expand('<afile>')) > 2097152 | setlocal eventignore+=FileType | syntax off | endif
```

Elle cache deux effets de bord qui dégradent tout le reste de la session Vim :
- `eventignore` est une **option strictement globale** : même écrit avec `setlocal eventignore+=FileType`, il désactive définitivement l'événement `FileType` pour toute l'instance Vim ;
- `syntax off` s'applique aussi globalement. Résultat : après avoir consulté un journal de 5 Mo, ouvrir ensuite `:edit main.cpp` dans le même Vim prive ce petit fichier source de toute coloration syntaxique et du LSP.

Par ailleurs, définir uniquement `setlocal filetype=largefile` dans `BufReadPre` ne suffit pas : au passage à `BufRead`, le noyau Vim réinitialise `did_filetype`, si bien que `filetypedetect` reconnaît tout de même `.cpp` comme C++ et déclenche `Tagbar` (`ctags` synchrone), figeant l'interface.

La bonne approche repose sur une **isolation par buffer en trois temps** (code complet disponible dans [Vim 9 en verre dépoli sombre sans migrer vers Neovim](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) et dans `modules/vim9-frosted/vimrc.custom.config` du dépôt [`ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)) :
- `BufReadPre` : uniquement au moment de lire un fichier `> 2 Mo`, sauvegarder `&eventignore`, y ajouter `FileType,Syntax`, puis poser `b:large_file = 1` et `b:coc_enabled = 0` ;
- `BufReadPost,BufWinEnter` (avec `BufEnter` en filet de sécurité) : restaurer immédiatement la valeur d'origine de `&eventignore`, appliquer uniquement sur le gros fichier `noautocmd setlocal filetype=largefile` et `syntax=OFF`, puis marquer la fenêtre via `w:large_file_win_dirty = 1` ;
- Au retour sur un fichier normal : détecter `w:large_file_win_dirty` et rétablir les options locales de fenêtre avec `setlocal foldmethod< wrap< list< cursorline<`.

En test réel, un `.cpp` de `3,2 Mo` (38 000 lignes) s'ouvre en **33,7 ms** sous Ubuntu 22.04 (Vim 9.2 + `coc.nvim`), et un `.cpp` de `3,3 Mo` (100 000 lignes) s'ouvre tout aussi instantanément sous Ubuntu 24.04 (Vim 9.1) ; le retour sur un `.cpp` ordinaire rétablit intégralement `ft=cpp`, la coloration syntaxique et la complétion, sans aucun résidu global. Notez que ce mode active `noswapfile` et `undolevels=-1` sur les gros fichiers (sans historique d'annulation ni récupération après crash) : il est donc adapté à la consultation de gros journaux ou fichiers sources, et non à une édition prolongée.

---

## VII. Contrôle en une minute et limites de cette approche

### 1. Commandes d'auto-contrôle après modification

```bash
# 1. Vérifier la version de Vim et les options de compilation clés
vim --version | head -n 2
vim --version | grep -oE '[+-](termguicolors|popupwin|timers|clipboard|xterm_clipboard|python3/dyn|python3)' | sort -u

# 2. Contrôler le temps de démarrage à froid (attendu : 120 ms à 220 ms)
rm -f /tmp/vim-startup.log && vim --startuptime /tmp/vim-startup.log +q && tail -n 5 /tmp/vim-startup.log

# 3. Vérifier sans interaction le thème actif, les couleurs vraies et le délai (attendu : catppuccin_mocha 1 10)
vim --not-a-term -Nu ~/.vimrc -es -X \
  -c 'call writefile([printf("%s %d %d", get(g:, "colors_name", "none"), &termguicolors, &ttimeoutlen)], "/dev/stdout")' \
  -c 'qa!'
```

Si vous ne souhaitez pas éditer manuellement les 3 fichiers, le dépôt open source compagnon déploie le module en toute sécurité (avec aperçu `--dry-run` et retour arrière automatique par instantané `--restore`) :

```bash
git clone https://github.com/hippo0913/ubuntu-dev-workstation-kit.git
cd ubuntu-dev-workstation-kit
./apply.sh --dry-run --only vim9-frosted
./apply.sh --only vim9-frosted
```

### 2. Quand vaut-il mieux ne plus prolonger Vim 9 + `vimplus` ?

Cette configuration convient particulièrement aux développeurs déjà habitués aux raccourcis en virgule de `vimplus`, travaillant principalement en C/C++, Go, Python ou Shell et souhaitant éviter une migration complète. En revanche, si l'un des cas suivants vous concerne, passer directement à Neovim (`lazy.nvim` + `nvim-lspconfig`) sera plus simple à long terme :

- Vous dépendez fortement de l'analyse syntaxique incrémentale **Tree-sitter**, des objets textuels sémantiques ou de la coloration multi-langages injectée ;
- L'environnement serveur ne permet pas d'installer facilement Node.js 22 LTS (`coc.nvim` impose Node.js, alors que Neovim intègre un client LSP natif en Lua) ;
- Vous prévoyez un usage intensif de plugins exclusifs à l'écosystème Neovim (`telescope.nvim`, `oil.nvim`, plugins de diff IA en ligne).

---

## Navigation de la série

| N° | Article | Points clés |
| :---: | :--- | :--- |
| `#0` | [Configuration Poste Ubuntu — Sommaire](/fr/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Architecture complète, boîte à outils open source et guide de lecture |
| `#6` | [Guide d'installation et de configuration de vimplus sur Ubuntu](/fr/2026/04/01/linux-tools/vimplus-setup/) | Adaptation non intrusive de vimplus : coc.nvim + clangd, raccourcis LSP complets et aperçu Markdown bimode |
| `#7` | [Sans migrer vers Neovim : transformer un Vim 9 + vimplus classique en éditeur moderne en verre dépoli sombre sans modification intrusive](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Fond transparent Catppuccin Mocha, popups opaques arrondis, barre d'état en pilules, guides natifs Vim 9 et protection gros fichiers par buffer |
| `#8` | [Harmonisation esthétique et productivité complète des outils de développement sous Ubuntu : guide pratique VS Code / Cursor / tmux / Git Delta / fzf / Typora](/fr/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Finitions VS Code/Cursor, barre d'état tmux en pilules sans plugin et chaîne de productivité terminal |
| **`#9`** | **[Vim 9 + vimplus : dépannage tmux, CoC, flou et démarrage](/fr/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/)** (cet article) | **Contrôle des options de compilation, couleurs vraies et undercurl sous tmux, transparence inactive, erreurs coc.nvim et pollution globale sur gros fichiers** |
