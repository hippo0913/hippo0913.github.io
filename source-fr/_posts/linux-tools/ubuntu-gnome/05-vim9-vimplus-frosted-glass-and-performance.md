---
title: "Sans migrer vers Neovim : transformer un Vim 9 + vimplus classique en éditeur moderne en verre dépoli sombre sans modification intrusive"
date: 2026-12-04 10:25:00
updated: 2026-12-04 11:05:00
tags:
  - Environnement Linux
categories:
  - Outils Linux
series: ubuntu-gnome
series_index: 7
description: "Sans migrer vers Neovim ni modifier ~/.vimplus/.vimrc : avec seulement 3 fichiers utilisateur, faites évoluer un Vim 9 + vimplus classique vers un rendu verre dépoli sombre Catppuccin Mocha, des popups opaques arrondis, une barre d'état en pilules, un démarrage à froid en 130 ms et une protection anti-gel par buffer sur gros fichiers."
cover: /img/ubuntu-gnome/05-vim9-cover.webp
---

Dès qu'il est question de « moderniser Vim », neuf tutoriels sur dix commencent par la même phrase : « migrez d'abord vers Neovim + LazyVim ». Pourtant, si vous maîtrisez déjà au quotidien un **Vim 9 classique + `vimplus` + `coc.nvim`** sur Ubuntu et que toute votre mémoire musculaire repose sur les raccourcis en virgule (`,`), il n'y a aucune raison de tout reconstruire dans l'écosystème Lua.

En ne modifiant que **3 fichiers de configuration utilisateur** (sans jamais toucher à `~/.vimplus/.vimrc`), on peut transformer un Vim 9 classique en éditeur terminal moderne en verre dépoli sombre, aussi soigné visuellement que réactif — et parfaitement harmonisé avec le bureau Ubuntu en verre dépoli sombre ainsi que la palette VS Code / Cursor mis en place dans les articles précédents :

- **Esthétique verre dépoli sombre unifiée** : couleurs vraies `Catppuccin Mocha` laissant transparaître le flou du terminal dans la zone d'édition, tout en conservant un **fond sombre opaque + bordure arrondie bleu ciel** pour le menu de complétion `Pmenu` et les fenêtres flottantes `coc.nvim`, afin de concilier transparence et lisibilité ;
- **Détails d'ergonomie modernes** : barre d'état et d'onglets `vim-airline` en pilules arrondies, séparateur vertical minimaliste, suppression des tildes `~` sur les lignes vides, changement automatique de la forme du curseur selon le mode et remplacement du plugin `indentLine` par l'option native **Vim 9 `leadmultispace`** ;
- **Optimisations de performances mesurées et solides** : démarrage à froid mesuré autour de **130 ms**, plafonnement de la coloration syntaxique sur les très longues lignes et de la profondeur de synchronisation, ainsi qu'une **dégradation automatique strictement isolée par buffer au-delà de 2 Mo**, sans aucun résidu lorsqu'on revient sur un fichier source normal.

Voici d'abord le résultat réel sur machine (Ubuntu 22.04 LTS + Terminator en verre dépoli sombre + Vim 9.2 + `Sarasa Term SC Nerd`) :

![Rendu réel de Vim 9 + vimplus en verre dépoli sombre : fond transparent Catppuccin Mocha, icônes NERDTree, guides d'indentation natifs Vim 9 et barre d'état en pilules arrondies](/img/ubuntu-gnome/05-vim9-overview.webp)

<!-- more -->

---

## I. Ligne de base mesurée et périmètre non intrusif en 3 fichiers

Cette configuration peut être **reproduite de façon autonome**, ou servir de prolongement esthétique et performances à notre [Guide d'installation et de configuration de vimplus sur Ubuntu](/fr/2026/04/01/linux-tools/vimplus-setup/).

| Dimension | Ligne de base mesurée |
| :--- | :--- |
| Système et éditeur | Ubuntu 22.04 LTS + Vim 9.2 + `vimplus` + `coc.nvim` (`clangd`) |
| Terminal et police | Terminator (fond verre dépoli) + `Sarasa Term SC Nerd` |
| Palette de couleurs | `Catppuccin Mocha` (identique à VS Code / Cursor) |
| Temps de démarrage | Démarrage à froid mesuré à **131,8 ms** (avec `NERDTree` / `Airline` / `LeaderF` / `Tagbar` / `coc.nvim`) |

Pour que les futures mises à jour comme les retours arrière restent sans effort, toutes les modifications sont strictement cantonnées aux **3 fichiers utilisateur** suivants, sans jamais modifier `~/.vimplus/.vimrc` :

1. `~/.vimrc.custom.plugins` : ajout d'une seule ligne pour le thème `catppuccin/vim` ;
2. `~/.vimrc.custom.config` : gestion des couleurs vraies 24 bits, transparence par couches, barre d'état en pilules, guides d'indentation natifs Vim 9 et hooks performances / gros fichiers ;
3. `~/.vim/coc-settings.json` : activation des bordures arrondies sur les fenêtres flottantes de complétion, de survol et de diagnostics de `coc.nvim`.

---

## II. Étape 1 : installer le plugin de thème `catppuccin/vim`

Ajoutez cette ligne dans `~/.vimrc.custom.plugins` pour déclarer le plugin officiel de thème Vim (qui fournit à la fois le jeu de couleurs `catppuccin_mocha` et le thème `vim-airline` assorti) :

```vim
" ~/.vimrc.custom.plugins
Plug 'catppuccin/vim', { 'as': 'catppuccin' }
```

Dans Vim, appuyez sur `,s` pour recharger la configuration puis lancez `,,i` (ou `:PlugInstall`). Si la connexion directe à GitHub expire occasionnellement depuis le terminal, un simple clonage superficiel dépose le plugin directement dans le répertoire `vim-plug` :

```bash
git clone --depth=1 https://github.com/catppuccin/vim.git ~/.vim/plugged/catppuccin
```

---

## III. Étape 2 : configuration esthétique et performances (`~/.vimrc.custom.config`)

Voici le bloc complet prêt à être ajouté en fin de `~/.vimrc.custom.config` (chaque choix clé est documenté pour éviter les pièges classiques) :

```vim
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" Esthétique moderne du terminal et optimisation des performances (Catppuccin Mocha + fond verre dépoli + protection par buffer pour les gros fichiers)
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""

" 1. Couleurs vraies 24 bits (compatible avec les terminaux imbriqués tmux / screen, évite la dégradation en 256 couleurs)
if has('termguicolors')
    if !empty($TMUX) || &term =~# '^screen\|^tmux'
        let &t_8f = "\<Esc>[38;2;%lu;%lu;%lum"
        let &t_8b = "\<Esc>[48;2;%lu;%lu;%lum"
    endif
    set termguicolors
endif

" 2. Stratégie de transparence par couches : zone d'édition principale translucide sur le terminal, menu de complétion et fenêtres flottantes coc sur fond sombre opaque
function! s:ApplyTransparentCatppuccin() abort
    for l:grp in ['Normal', 'NonText', 'LineNr', 'SignColumn', 'EndOfBuffer', 'Folded', 'FoldColumn', 'StatusLineNC', 'TabLineFill']
        execute 'highlight ' . l:grp . ' ctermbg=NONE guibg=NONE'
    endfor
    highlight VertSplit ctermbg=NONE guibg=NONE guifg=#45475a
    highlight CursorLine ctermbg=NONE guibg=#2a2b3d
    highlight CursorLineNr ctermbg=NONE guibg=NONE guifg=#89b4fa gui=bold
    highlight LineNr guifg=#6c7086
    highlight SpecialKey guifg=#45475a
    highlight Whitespace guifg=#3b3d52
    " Conserver le fond opaque Catppuccin Base + bordure bleu ciel pour la complétion et les popups LSP afin d'éviter la transparence du texte d'arrière-plan
    highlight Pmenu guibg=#1e1e2e guifg=#cdd6f4
    highlight PmenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight PmenuSbar guibg=#313244
    highlight PmenuThumb guibg=#585b70
    highlight CocFloating guibg=#1e1e2e guifg=#cdd6f4
    highlight CocMenuSel guibg=#3584e4 guifg=#ffffff gui=bold
    highlight FloatBorder guibg=#1e1e2e guifg=#89b4fa
endfunction

" Enregistrer l'autocommande ColorScheme avant d'exécuter colorscheme afin d'appliquer immédiatement la transparence dès le premier chargement du thème
augroup ModernVimBeautify
    autocmd!
    autocmd ColorScheme * call s:ApplyTransparentCatppuccin()
augroup END

" Bascule sécurisée vers Catppuccin Mocha : repli élégant sur onedark si les plugins ne sont pas encore installés sur une nouvelle machine, sans erreur bloquante au démarrage
try
    colorscheme catppuccin_mocha
    let g:airline_theme = 'catppuccin_mocha'
catch /^Vim\%((\a\+)\)\=:E185/
    colorscheme onedark
    let g:airline_theme = 'onedark'
endtry

" 3. Séparateur vertical minimaliste et suppression des tildes ~ sur les lignes vides en fin de fichier
set fillchars+=eob:\ ,vert:│

" 4. Barre d'état Airline en capsules arrondies (requiert une Nerd Font telle que Sarasa Term SC Nerd)
"    Utilise des séquences d'échappement Unicode purement ASCII : copier-coller web sans corruption, strictement équivalent octet par octet au littéral dans Vim 9
let g:airline_left_sep = "\ue0b4"
let g:airline_left_alt_sep = "\ue0b5"
let g:airline_right_sep = "\ue0b6"
let g:airline_right_alt_sep = "\ue0b7"
let g:airline#extensions#tabline#left_sep = "\ue0b4"
let g:airline#extensions#tabline#left_alt_sep = "\ue0b5"

" Adapter automatiquement la forme du curseur terminal selon le mode (Normal bloc / Insert barre fine / Replace souligné)
let &t_SI = "\e[6 q"
let &t_SR = "\e[4 q"
let &t_EI = "\e[2 q"

" 5. Ergonomie interactive et guides d'indentation fins natifs de Vim 9 (remplace indentLine sans plugin)
set ttimeoutlen=10
set scrolloff=5
set sidescrolloff=5
set mouse=a
set number
set norelativenumber
set list
set listchars=tab:▸\ ,trail:·,leadmultispace:│\ \ \ 

" Si vous préférez les sauts en numéros de ligne relatifs (ex. 6j / 8k), décommentez simplement la ligne ci-dessous
" set relativenumber

" 6. Performances de rendu et protection anti-gel au niveau Buffer pour les fichiers > 2 Mo
set synmaxcol=300
syntax sync maxlines=200
let g:NERDTreeExactMatchHighlightFullName = 0
let g:NERDTreePatternMatchHighlightFullName = 0

function! s:RestoreLargeFileEventIgnore() abort
    if exists('s:large_file_saved_ei')
        let &eventignore = s:large_file_saved_ei
        unlet s:large_file_saved_ei
    endif
endfunction

function! s:HandleLargeFilePre() abort
    let l:file = expand('<afile>')
    if empty(l:file)
        return
    endif
    let l:size = getfsize(l:file)
    if l:size > 2 * 1024 * 1024 || l:size == -2
        let b:large_file = 1
        let b:coc_enabled = 0
        let b:current_syntax = 'largefile'
        if !exists('s:large_file_saved_ei')
            let s:large_file_saved_ei = &eventignore
        endif
        " Désactiver FileType/Syntax uniquement le temps de charger un gros fichier, puis réactiver aussitôt sans polluer les autres buffers
        set eventignore+=FileType,Syntax
        setlocal noswapfile undolevels=-1 bufhidden=unload
    endif
endfunction

function! s:ApplyLargeFileLocal() abort
    call s:RestoreLargeFileEventIgnore()
    if get(b:, 'large_file', 0)
        noautocmd setlocal filetype=largefile
        setlocal syntax=OFF foldmethod=manual nowrap nolist nocursorline
        let w:large_file_win_dirty = 1
    elseif exists('w:large_file_win_dirty')
        unlet w:large_file_win_dirty
        setlocal foldmethod< wrap< list< cursorline<
    endif
endfunction

augroup LargeFileOptimize
    autocmd!
    autocmd BufReadPre * call s:HandleLargeFilePre()
    autocmd BufReadPost,BufWinEnter * call s:ApplyLargeFileLocal()
    autocmd BufEnter * call s:RestoreLargeFileEventIgnore()
augroup END
```

Cette configuration intègre **5 détails d'ingénierie pensés dès le départ pour éviter les pièges courants** :

1. **Pourquoi déclarer `autocmd ColorScheme *` avant `colorscheme` ?**
   On voit souvent `colorscheme xxx` suivi de lignes `highlight Normal guibg=NONE` brutes : au moindre changement de thème ou rechargement du fichier, la transparence disparaît aussitôt. En enregistrant le hook `ColorScheme` avant le bloc `try/catch`, la transparence s'applique dès le premier chargement et Vim bascule proprement sur `onedark` si `catppuccin` n'est pas encore installé sur une machine neuve.
2. **Pourquoi adopter une stratégie en couches « fond principal transparent + popups opaques » ?**
   Si `Pmenu` et `CocFloating` sont également rendus transparents, le code coloré situé dessous transparaît à travers les propositions de complétion et la documentation flottante, rendant la lecture pénible. En verrouillant les fenêtres flottantes sur la base sombre opaque de Catppuccin (`#1e1e2e`), une bordure bleu ciel (`#89b4fa`) et une barre de sélection très contrastée (`#3584e4`), on garde l'atmosphère aérée du verre dépoli avec une lisibilité d'IDE.
3. **Pourquoi écrire les séparateurs en pilules Airline avec `"\ue0b4"`–`"\ue0b7"` plutôt qu'en glyphes bruts ?**
   Les demi-cercles Powerline appartiennent à la *Private Use Area* d'Unicode : collés tels quels sur une page web, ils s'affichent souvent en carrés `□` et risquent de corrompre le copier-coller. Dans Vim 9, les séquences d'échappement entre guillemets doubles `"\ue0b4"` sont **strictement équivalentes au niveau octet** aux caractères littéraux, tout en garantissant un copier-coller impeccable.
4. **Pourquoi remplacer `indentLine` par le `leadmultispace` natif de Vim 9 et fixer `ttimeoutlen=10` ?**
   - `indentLine` détourne le mécanisme `conceal`, ce qui perturbe souvent l'affichage des guillemets en JSON/Markdown et ralentit le défilement sur les gros fichiers ; `listchars=...,leadmultispace:│\ \ \ ` est dessiné nativement en C par Vim 9, sans plugin, sans latence et sans altérer le texte ;
   - `vimplus` laisse parfois le délai des séquences de touches par défaut ou à `0` ; fixer `ttimeoutlen=10` supprime tout délai perceptible en sortant du mode Insertion avec `Esc` tout en restant plus sûr que `0` (ce qui évite de couper les séquences d'échappement des touches directionnelles sur une liaison SSH ou `tmux` sujette au jitter).
5. **Pourquoi le hook gros fichiers ne doit-il ni appeler `syntax off`, ni se contenter de `filetype=largefile` dans `BufReadPre` ?**
   - Le monoligne le plus répandu en ligne écrit `autocmd BufReadPre * ... | setlocal eventignore+=FileType foldmethod=manual noswapfile | syntax off` — ce qui comporte deux pièges globaux : `eventignore` est une option purement globale (`setlocal eventignore+=FileType` modifie donc durablement `&eventignore` et empêche les petits fichiers ouverts ensuite de déclencher `FileType`), et `syntax off` coupe la coloration syntaxique pour toute l'instance Vim ;
   - De plus, si l'on se contente de retirer `eventignore` et `syntax off` en posant `setlocal filetype=largefile` dans `BufReadPre`, la fonction interne `readfile()` de Vim réinitialise `did_filetype` à l'entrée de `BufRead` : `filetypedetect` finit donc quand même par déclencher `*.cpp -> setf cpp`, ce qui amène `tagbar` à lancer `ctags` de façon synchrone sur plusieurs mégaoctets de C++ et fige l'éditeur ;
   - Le mécanisme en trois temps ci-dessus, déclaré dans `~/.vimrc.custom.config`, s'exécute exactement **après `filetypedetect` et avant `coc_nvim` / `TagbarAutoCmds`** : `BufReadPre` masque `FileType,Syntax` le temps de la lecture uniquement ; `BufReadPost / BufWinEnter` (avec `BufEnter` en filet de sécurité) restaure aussitôt `&eventignore`, applique `noautocmd setlocal filetype=largefile` + `syntax=OFF` pour que `coc.nvim` et `tagbar` ignorent le fichier en `0 ms`, et pose un marqueur de fenêtre `w:large_file_win_dirty = 1` afin de rétablir proprement `setlocal foldmethod< wrap< list< cursorline<` dès le retour sur un fichier normal — **ouverture instantanée des gros fichiers, zéro effet de bord sur les petits**.

---

## IV. Étape 3 : activer les fenêtres flottantes opaques arrondies pour `coc.nvim` (`~/.vim/coc-settings.json`)

En complément des groupes `CocFloating` et `FloatBorder` définis plus haut, activez les bordures arrondies dans `~/.vim/coc-settings.json` pour la documentation au survol, les popups de complétion et les diagnostics :

```json
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false,
  "hover.floatConfig": {
    "border": true,
    "rounded": true
  },
  "suggest.floatConfig": {
    "border": true,
    "rounded": true
  },
  "diagnostic.floatConfig": {
    "border": true,
    "rounded": true
  }
}
```

Après enregistrement, ouvrez un fichier C++ disposant d'un `compile_commands.json` pour vérifier les deux scénarios de fenêtres flottantes les plus fréquents :

1. **Appuyer sur `K` pour consulter la documentation d'un symbole** : la fenêtre flottante opaque `#1e1e2e` encadrée d'une fine bordure arrondie `#89b4fa` se détache nettement au-dessus du code en verre dépoli ; signature, types de paramètres et commentaires restent parfaitement lisibles sans aucun mélange avec l'arrière-plan :

![Rendu réel de la fenêtre flottante de survol coc.nvim à fond opaque arrondi (fond #1e1e2e + bordure #89b4fa)](/img/ubuntu-gnome/05-vim9-coc-hover.webp)

2. **Passer en mode Insert et saisir `cache_.` pour déclencher la complétion `clangd`** : la barre d'état en bas à gauche bascule instantanément sur la pilule vert menthe `INSERT`, le curseur devient une fine barre verticale (`\e[6 q`) et le menu de complétion arrondi à fond opaque apparaît proprement :

![Rendu réel du menu de complétion arrondi coc.nvim en mode Insert et du curseur fin vertical](/img/ubuntu-gnome/05-vim9-coc-completion.webp)

---

## V. Étape 4 : mesures de démarrage, vérification des options et validation de l'isolation gros fichiers

Ne vous fiez pas au ressenti : trois commandes suffisent à valider objectivement la vitesse de démarrage, l'état des options et l'isolation sur gros fichiers.

### 1. Mesure du démarrage à froid

```bash
vim --startuptime /tmp/vim-startup.log +q && tail -n 15 /tmp/vim-startup.log
```

Voici les dernières lignes relevées sur machine réelle (**131,8 ms** au total, soit une ouverture quasi instantanée au quotidien) :

```text
078.115  002.935  002.935: sourcing ~/.vim/plugged/vim-fugitive/autoload/fugitive.vim
079.517  000.961  000.961: sourcing ~/.vim/plugged/tagbar/autoload/tagbar.vim
094.370  000.292  000.292: sourcing ~/.vim/plugged/tagbar/autoload/tagbar/types/uctags.vim
130.744  080.976: opening buffers
130.884  000.043  000.043: sourcing ~/.vim/plugged/LeaderF/autoload/lfMru.vim
131.598  000.811: BufEnter autocommands
131.600  000.002: editing files in windows
131.792  000.031  000.031: sourcing ~/.vim/plugged/vim-airline/autoload/airline/extensions/tabline/buflist.vim
```

### 2. Vérification du thème et des options clés

En ligne de commande Vim, exécutez :

```vim
:echo g:colors_name &termguicolors &number &relativenumber
```

Résultat attendu (nom du thème, couleurs vraies 24 bits actives, numéros absolus actifs, numéros relatifs désactivés) :

```text
catppuccin_mocha 1 1 0
```

### 3. Tests bimachine de l'isolation par buffer au-delà de 2 Mo

Sur **Ubuntu 22.04** et **Ubuntu 24.04**, des fichiers `.cpp` de plus de 3 Mo et de petits `.cpp` ordinaires ont été testés sur les deux parcours `:edit large.cpp -> :edit small.cpp` et lancement direct `vim large.cpp -> :edit small.cpp`, avec des résultats identiques :

| Environnement testé | Échantillon | État lors du chargement du gros fichier | Retour vers un petit `.cpp` dans la même fenêtre |
| :--- | :--- | :--- | :--- |
| **Ubuntu 22.04** + Vim 9.2 + `coc.nvim` + `tagbar` | `.cpp` de `3.2MB` (38 000 lignes) → `.cpp` de `88B` | **`0.0337s` (ouverture en 33,7 ms)**<br>`b:large_file=1`, `b:coc_enabled=0`, `ft=largefile`, `syn=OFF`, `synID=` (vide), `ul=-1`, `foldmethod=manual`, `list=0`, `cursorline=0` | `b:large_file=0`, `ft=cpp`, `syn=cpp` ; groupes syntaxiques intacts (`#include → cInclude`, `int → cType`, chaînes `→ cppString`) ; `list=1` et `cursorline=1` restaurés automatiquement ; `&g:eventignore` vide et `g:syntax_on=1` |
| **Ubuntu 24.04** + Vim 9.1 + `YouCompleteMe` | `.cpp` de `3.3MB` (100 000 lignes) → petit `.cpp` | `ft=largefile`, `syn=OFF`, analyse lourde court-circuitée pour une ouverture instantanée | `ft=cpp`, `syn=cpp`, coloration `cInclude`/`cType` et `list=1` intégralement rétablis, zéro résidu global |

---

## VI. Ajustements à la carte et sauvegarde/rollback en une commande

### 1. Trois réglages fréquents à la carte

| Besoin | Emplacement dans `~/.vimrc.custom.config` |
| :--- | :--- |
| **Préférer un fond sombre opaque sans verre dépoli** | Commentez tout le bloc `augroup ModernVimBeautify` (environ 4 lignes) pour conserver le fond opaque `#1e1e2e` natif de `catppuccin_mocha` |
| **Utiliser la navigation par lignes relatives (`6j` / `8k`)** | Décommentez `" set relativenumber` afin de le combiner à `set number` en numérotation hybride (numéro absolu sur la ligne courante, distances relatives au-dessus et en dessous) |
| **Masquer les points médians des espaces en fin de ligne** | Supprimez `trail:·,` de `listchars` pour passer à `set listchars=tab:▸\ ,leadmultispace:│\ \ \ ` |

### 2. Sauvegarde et rollback sans perte en une commande

Prenez l'habitude de créer un instantané des 3 fichiers utilisateur avant modification ; un retour à l'état antérieur se fait ensuite sans laisser de trace :

```bash
# Sauvegarde en une commande
mkdir -p ~/.local/share/vim-beautify-backup && \
cp -a ~/.vimrc.custom.plugins ~/.vimrc.custom.config ~/.vim/coc-settings.json ~/.local/share/vim-beautify-backup/

# Rollback en une commande (pour supprimer aussi le répertoire du plugin, ajouter rm -rf ~/.vim/plugged/catppuccin)
cp -a ~/.local/share/vim-beautify-backup/.vimrc.custom.plugins ~/.vimrc.custom.plugins && \
cp -a ~/.local/share/vim-beautify-backup/.vimrc.custom.config ~/.vimrc.custom.config && \
cp -a ~/.local/share/vim-beautify-backup/coc-settings.json ~/.vim/coc-settings.json
```

Votre Vim 9 + `vimplus` classique est désormais totalement aligné sur l'esthétique verre dépoli sombre et les exigences de réactivité du reste du poste. Pour harmoniser dans la foulée **les finitions de VS Code / Cursor, une barre d'état `tmux` en pilules sans plugin (avec passage des couleurs vraies et soulignements ondulés LSP pour Vim), la chaîne de productivité terminal `git-delta` / `fzf` / `fd` / `zoxide` ainsi que Typora / Guake / gedit** sur la même palette `Catppuccin Mocha`, poursuivez avec le dernier volet pratique 👉 [Harmonisation esthétique et productivité complète des outils de développement sous Ubuntu : guide pratique VS Code / Cursor / tmux / Git Delta / fzf / Typora](/fr/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/).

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
| **`#7`** | **[Sans migrer vers Neovim : transformer un Vim 9 + vimplus classique en éditeur moderne en verre dépoli sombre sans modification intrusive](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/)** (article actuel) | **Fond transparent Catppuccin Mocha, popups opaques arrondis, barre en pilules, guides d'indentation natifs Vim 9 et optimisation gros fichiers par buffer** |
| `#8` | [Harmonisation esthétique et productivité complète des outils de développement sous Ubuntu : guide pratique VS Code / Cursor / tmux / Git Delta / fzf / Typora](/fr/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Finitions VS Code/Cursor, barre tmux native en pilules sans plugin, chaîne delta/fzf/fd/zoxide et harmonisation Typora/Guake/gedit |
