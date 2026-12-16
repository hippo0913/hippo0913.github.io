---
title: "Guide vimplus sur Ubuntu : installation et configuration"
date: 2026-04-01 15:30:00
updated: 2026-12-16 18:10:00
tags:
  - Environnement Linux
categories:
  - Outils Linux
series: ubuntu-gnome
series_index: 6
description: "Adapter vimplus sur Ubuntu sans intrusion : remplacer YCM par coc.nvim + clangd, configurer le LSP et l'aperçu Markdown (glow, vim-markdown, navigateur)."
cover: /img/covers/linux-tools.webp
---

> hippo : Vous voulez coder confortablement en C/C++ et Markdown avec Vim dans le terminal Ubuntu, sans assembler toute une pile de plugins à partir de zéro ? J'utilise `vimplus` comme base, je remplace le moteur de complétion par `coc.nvim + clangd` — sans compilation et bien plus réactif —, je regroupe toutes mes modifications dans les fichiers de personnalisation utilisateur, et j'ajoute au passage l'aperçu Markdown bimode (navigateur et terminal). Cet article documente la procédure complète et directement reproductible.

---

## 1. Positionnement de la solution et principe de non-intrusion

[vimplus](https://github.com/chxuan/vimplus) est un framework classique de configuration Vim clé en main orienté C/C++. Il embarque nativement `NERDTree` (arborescence de fichiers), `LeaderF` (recherche floue), `Tagbar` (plan des symboles), `vim-airline` (barre d'état) ainsi qu'un jeu très ergonomique de raccourcis préfixés par la virgule (`,`).

Cependant, suivre telle quelle la documentation d'origine sur un Ubuntu moderne (22.04 / 24.04) expose à deux écueils incontournables :
1. Le moteur de complétion par défaut est **YouCompleteMe (YCM)**, qui impose de récupérer de lourdes dépendances C++ et de compiler en local : l'opération est longue et se heurte très facilement à des erreurs de version Python / Clang ;
2. La configuration d'origine n'inclut ni aperçu Markdown en direct, ni le confort d'un client LSP (Language Server Protocol) moderne : documentation au survol, renommage de symboles et Quickfix en une touche.

Cet article adopte donc une approche d'ingénierie **« socle framework + surcharges utilisateur non intrusives »** :
- Conserver `~/.vimplus/.vimrc` comme ossature de base **sans jamais le modifier directement** ;
- Déclarer les ajouts/suppressions de plugins dans `~/.vimrc.custom.plugins`, les raccourcis et comportements dans `~/.vimrc.custom.config`, et les options LSP dans `~/.vim/coc-settings.json` ;
- Remplacer YCM par **`coc.nvim` + `clangd`** et intégrer **`markdown-preview.nvim` + `glow`**, ce qui évite les pièges de compilation tout en facilitant par la suite l'ajout de personnalisations visuelles et d'optimisations de performances.

<!-- more -->

---

## 2. Installer les dépendances système et d'exécution

Commençons par installer en une fois la chaîne de compilation, l'indexation de symboles, Node.js (runtime de `coc.nvim`), `clangd` ainsi que le moteur de rendu Markdown en terminal `glow` :

```bash
# 1. Dépendances système de base
sudo apt update
sudo apt install -y \
    build-essential cmake python3-dev \
    fontconfig universal-ctags ack-grep \
    git vim clangd terminator

# 2. Node.js 22 LTS (runtime pour coc.nvim et markdown-preview.nvim)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs

# 3. yarn (requis pour compiler markdown-preview.nvim)
sudo npm install -g yarn

# 4. glow v3.1.0 (binaire statique officiel dans ~/.local/bin pour éviter le sandbox Snap)
mkdir -p ~/.local/bin /tmp/glow-dl
curl -fsSL https://github.com/charmbracelet/glow/releases/download/v3.1.0/glow_3.1.0_Linux_x86_64.tar.gz \
  | tar -xz -C /tmp/glow-dl
install -m 755 "$(find /tmp/glow-dl -type f -name glow | head -n 1)" ~/.local/bin/glow
rm -rf /tmp/glow-dl
```

> **Pourquoi éviter `sudo snap install glow` ?** La version Snap de `glow` est confinée par son sandbox : elle ne peut ni lire les répertoires cachés commençant par un point (comme `~/.config/` ou `.agents/`) ni les fichiers temporaires dans `/tmp`, et son installation échoue souvent sur un serveur headless ou en conteneur. Placer le binaire statique officiel dans `~/.local/bin/glow` (en veillant à ce que `~/.local/bin` figure en tête de `PATH`) reste la solution la plus fiable.

Aperçu rapide du rôle de chaque dépendance clé :

| Composant | Rôle |
| :--- | :--- |
| `vim` | Vim 9.x recommandé (fourni ou mis à jour sur Ubuntu 22.04/24.04 ; à vérifier via `vim --version \| head -n 1`) |
| `universal-ctags` / `ack-grep` | Alimentent respectivement le plan de symboles `Tagbar` et la recherche globale `LeaderF` |
| `nodejs` + `yarn` | Exécutent le processus LSP asynchrone de `coc.nvim` et compilent `markdown-preview.nvim` |
| `clangd` | Serveur de langage C/C++ fournissant autocomplétion, accès à la définition, recherche de références et diagnostics en temps réel |
| `glow` | Moteur de rendu Markdown léger en terminal (binaire statique v3.1.0), utilisable dans une fenêtre dédiée ou en panneau scindé dans le terminal intégré de Vim |

Profitez-en pour vérifier les versions juste après l'installation :

```bash
vim --version | head -n 1
node --version    # v22.x attendu
yarn --version
clangd --version
glow --version
```

---

## 3. Installer vimplus et la couche de plugins personnalisés

### 3.1 Cloner et initialiser vimplus

```bash
git clone https://github.com/chxuan/vimplus.git ~/.vimplus
cd ~/.vimplus
./install.sh
```

Le script crée automatiquement le lien symbolique `~/.vimrc -> ~/.vimplus/.vimrc` et génère dans votre répertoire personnel deux points d'entrée dédiés à vos personnalisations :
- `~/.vimrc.custom.plugins` : dédié à l'ajout ou à la désactivation de plugins ;
- `~/.vimrc.custom.config` : dédié à la surcharge des options de base, des raccourcis clavier et des thèmes.

### 3.2 Déclarer coc.nvim et l'aperçu Markdown dans `~/.vimrc.custom.plugins`

Ouvrez `~/.vimrc.custom.plugins`, désactivez le YCM d'origine et branchez `coc.nvim` ainsi que `markdown-preview.nvim` :

```vim
" ~/.vimrc.custom.plugins
" Désactiver YouCompleteMe (lourd et difficile à compiler) au profit de coc.nvim + clangd
UnPlug 'ycm-core/YouCompleteMe'

" Client LSP moderne, aperçu navigateur et masquage de syntaxe Markdown en place (chargé à la demande selon le type de fichier)
Plug 'neoclide/coc.nvim', {'branch': 'release'}
Plug 'iamcco/markdown-preview.nvim', { 'do': 'cd app && yarn install' }
Plug 'preservim/vim-markdown', { 'for': 'markdown' }
```

### 3.3 Installer les plugins en lot

```bash
vim -c "PlugInstall" -c "q" -c "q"
```

> **Astuce** : si `markdown-preview.nvim` signale une erreur `yarn install` pendant `:PlugInstall`, inutile de réinstaller l'ensemble des plugins — il suffit d'entrer manuellement dans son répertoire pour relancer la commande :
> ```bash
> cd ~/.vim/plugged/markdown-preview.nvim && yarn install && cd app && yarn install
> ```

---

## 4. Configurer l'ergonomie coc.nvim et l'aperçu Markdown bimode

### 4.1 Compléter les raccourcis LSP et d'aperçu dans `~/.vimrc.custom.config`

Beaucoup d'utilisateurs qui installent `coc.nvim` ont l'impression qu'« appuyer sur `Enter` ne valide pas la complétion » ou que « le saut `gd` échoue parfois ». En réalité, il manque un jeu de mappings interactifs bien réglés, et les raccourcis `gd`/`gr` sont écrasés par les mappings par défaut de `vimplus`. Ajoutez simplement le bloc suivant dans `~/.vimrc.custom.config` pour tout configurer d'un coup :

```vim
" ~/.vimrc.custom.config

"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 1. Amélioration de la complétion, navigation et diagnostics coc.nvim
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" Garder toujours la colonne de signes à gauche pour éviter que le code ne saute horizontalement à l'apparition des icônes rouge/jaune
set signcolumn=yes
" Réduire le délai CursorHold de 4000ms par défaut à 300ms pour des diagnostics et surlignages plus réactifs
set updatetime=300

" Tab / Shift-Tab pour parcourir les propositions de complétion, Entrée pour valider la sélection
inoremap <silent><expr> <TAB>
      \ coc#pum#visible() ? coc#pum#next(1) :
      \ CheckBackspace() ? "\<Tab>" :
      \ coc#refresh()
inoremap <expr><S-TAB> coc#pum#visible() ? coc#pum#prev(1) : "\<C-h>"
inoremap <silent><expr> <CR> coc#pum#visible() ? coc#pum#confirm()
                              \: "\<C-g>u\<CR>\<c-r>=coc#on_enter()\<CR>"

function! CheckBackspace() abort
  let col = col('.') - 1
  return !col || getline('.')[col - 1]  =~# '\s'
endfunction

" K pour afficher la documentation flottante du symbole sous le curseur (repli automatique sur l'aide intégrée de Vim sans LSP)
nnoremap <silent> K :call <SID>show_documentation()<CR>
function! s:show_documentation()
  if CocAction('hasProvider', 'hover')
    call CocActionAsync('doHover')
  else
    call feedkeys('K', 'in')
  endif
endfunction

" Renommage de symbole (,rn) et correctif rapide en une touche (,qf)
nmap <leader>rn <Plug>(coc-rename)
nmap <leader>qf <Plug>(coc-fix-current)

" Lier gd/gy/gi/gr lors de VimEnter pour éviter qu'ils ne soient écrasés par les raccourcis par défaut de vimplus
autocmd VimEnter * nmap <silent> gd <Plug>(coc-definition)
autocmd VimEnter * nmap <silent> gy <Plug>(coc-type-definition)
autocmd VimEnter * nmap <silent> gi <Plug>(coc-implementation)
autocmd VimEnter * nmap <silent> gr <Plug>(coc-references)

"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" 2. Aperçu Markdown (navigateur temps réel + panneau/fenêtre glow + masquage de syntaxe)
"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
" <F7> démarre l'aperçu temps réel dans le navigateur, <F8> l'arrête
nmap <silent> <F7> <Plug>MarkdownPreview
nmap <silent> <F8> <Plug>MarkdownPreviewStop

" vim-markdown : désactiver le pliage par défaut, masquer les marqueurs de syntaxe et afficher la source sur la ligne du curseur
let g:vim_markdown_folding_disabled = 1
let g:vim_markdown_conceal = 2
let g:vim_markdown_conceal_code_blocks = 1
let g:vim_markdown_math = 1
let g:vim_markdown_frontmatter = 1
let g:vim_markdown_strikethrough = 1

function! s:ResolveGlowBin() abort
  let l:local_glow = expand('~/.local/bin/glow')
  return executable(l:local_glow) ? l:local_glow : exepath('glow')
endfunction

function! s:ToggleGlowPreview() abort
  for l:w in range(1, winnr('$'))
    if getbufvar(winbufnr(l:w), 'is_glow_preview', 0)
      execute 'silent! bwipeout! ' . winbufnr(l:w)
      return
    endif
  endfor

  let l:glow = s:ResolveGlowBin()
  let l:file = expand('%:p')
  if empty(l:glow) || empty(l:file) || !filereadable(l:file)
    echohl WarningMsg | echom '[Markdown] Installez ~/.local/bin/glow et enregistrez le fichier courant' | echohl None
    return
  endif
  if &modified | silent! update | endif

  let l:buf = term_start([l:glow, '-s', 'dark', '-p', l:file], {
        \ 'term_finish': 'close',
        \ 'term_name': 'Glow: ' . expand('%:t'),
        \ 'vertical': (&columns >= 120 ? 1 : 0),
        \ 'env': {'PAGER': 'less -R', 'LESS': '-R'},
        \ })
  if l:buf > 0
    call setbufvar(l:buf, 'is_glow_preview', 1)
    execute 'tnoremap <buffer> <silent> ' . g:mapleader . 'mv <C-w>:bwipeout!<CR>'
  endif
endfunction

function! s:OpenGlowTerminator() abort
  let l:glow = s:ResolveGlowBin()
  let l:file = expand('%:p')
  if !executable('terminator') || empty($DISPLAY) || empty(l:glow) || !filereadable(l:file)
    echohl WarningMsg | echom '[Markdown] Terminator/bureau indisponible ou fichier non enregistré, utilisez ,mv' | echohl None
    return
  endif
  if &modified | silent! update | endif
  call job_start(['terminator', '-x', l:glow, '-s', 'dark', '-p', l:file], {
        \ 'env': {'PAGER': 'less -R', 'LESS': '-R'},
        \ })
endfunction

function! s:ToggleMarkdownConceal() abort
  if &l:conceallevel > 0
    setlocal conceallevel=0
    echo '[Markdown] Mode source (conceallevel=0)'
  else
    setlocal conceallevel=2 concealcursor=
    echo '[Markdown] Mode syntaxe masquée (conceallevel=2, ligne du curseur dépliée)'
  endif
endfunction

augroup MarkdownPreview
  autocmd!
  autocmd FileType markdown setlocal conceallevel=2 concealcursor=
  autocmd FileType markdown nnoremap <buffer> <silent> <leader>mv :call <SID>ToggleGlowPreview()<CR>
  autocmd FileType markdown inoremap <buffer> <silent> <leader>mv <Esc>:call <SID>ToggleGlowPreview()<CR>
  autocmd FileType markdown nnoremap <buffer> <silent> <leader>mp :call <SID>OpenGlowTerminator()<CR>
  autocmd FileType markdown inoremap <buffer> <silent> <leader>mp <Esc>:call <SID>OpenGlowTerminator()<CR>
  autocmd FileType markdown nnoremap <buffer> <silent> <leader>mc :call <SID>ToggleMarkdownConceal()<CR>
  autocmd FileType markdown inoremap <buffer> <silent> <leader>mc <Esc>:call <SID>ToggleMarkdownConceal()<CR>
augroup END
```

Les deux fonctions ci-dessus évitent précisément les deux pièges les plus courants des mappings sur une seule ligne :
- **Pourquoi `,mv` utilise `term_start` plutôt que `:terminal glow %:p`** : sans `-p` ni `PAGER=less -R`, `glow` ferme immédiatement le panneau dès la fin du rendu ou déclenche une erreur `E21` dans un buffer en lecture seule ; encapsulé dans `ToggleGlowPreview()`, l'aperçu s'ouvre en split vertical sur écran large et horizontal sur écran étroit, et un second appui sur `,mv` le referme sur place.
- **Pourquoi `,mp` passe un tableau d'arguments à `terminator -x`** : écrire directement `terminator -x 'cd %:h && glow %:t'` pousse `terminator` à interpréter toute la chaîne comme un unique nom d'exécutable et à échouer ; utiliser `job_start(['terminator', '-x', l:glow, '-s', 'dark', '-p', l:file], ...)` élimine toute erreur d'analyse.

Si vous rédigez souvent dans Vim des documents comportant des captures d'écran locales, vous pouvez aussi récupérer directement deux jeux de mappings étendus prêts à l'emploi dans le `.vimrc.custom.config` de [hippo0913/dotfiles](https://github.com/hippo0913/dotfiles) : `gx` / `,mo` ouvrent directement sur la ligne du curseur les images inline, les liens locaux `file://` ou les URL web ; `,mb` réécrit automatiquement les chemins d'images relatifs et lance Typora en priorité pour une vue texte + images complète (avec repli automatique sur `,mv` en l'absence d'environnement graphique).

### 4.2 Initialiser `~/.vim/coc-settings.json` et `coc-clangd`

Écrivez une configuration `coc.nvim` de base (ne pas présélectionner automatiquement la première suggestion, et ne pas forcer le formatage à l'enregistrement pour éviter de générer du bruit de diff sur du code d'équipe existant) :

```bash
mkdir -p ~/.vim
cat > ~/.vim/coc-settings.json << 'EOF'
{
  "suggest.noselect": true,
  "coc.preferences.formatOnSave": false
}
EOF
```

Installez ensuite de manière synchrone l'extension de serveur de langage C/C++ `coc-clangd` :

```bash
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

> **Astuce clé pour la précision de la complétion C/C++** : `clangd` a besoin d'un fichier `compile_commands.json` à la racine du projet pour résoudre fidèlement les répertoires d'en-têtes et les macros.
> - **Projets CMake** : ajoutez `-DCMAKE_EXPORT_COMPILE_COMMANDS=ON` lors de la configuration, puis créez un lien symbolique de `build/compile_commands.json` à la racine du projet ;
> - **Projets Makefile** : installez `bear` via `sudo apt install bear`, puis lancez une fois `bear -- make` pour le générer automatiquement.

---

## 5. Configurer une police Nerd Font

`NERDTree` et `vim-airline` reposent sur les glyphes d'icônes d'une Nerd Font.

- **Recommandé (harmonisé avec les polices du bureau de cette série)** : utilisez directement **`Sarasa Term SC Nerd`** configurée dans l'article #3, qui assure un alignement strict 2:1 entre caractères CJK et latins tout en couvrant nativement les symboles Powerline, les capsules et les icônes de types de fichiers ;
- **Alternative légère pour du code uniquement en caractères latins** : si vous n'avez pas encore installé Sarasa Term SC Nerd, vous pouvez utiliser en dépannage la police embarquée par `vimplus` :

```bash
mkdir -p ~/.local/share/fonts
cp ~/.vimplus/fonts/"Droid Sans Mono Nerd Font Complete.otf" ~/.local/share/fonts/
fc-cache -vf ~/.local/share/fonts
```

Sélectionnez ensuite la Nerd Font correspondante dans les préférences de Terminator / GNOME Terminal, puis **fermez complètement le terminal et rouvrez-le** afin que les icônes s'affichent correctement (le terminal ne charge les polices qu'au démarrage ; un changement à chaud ne rafraîchit pas les fenêtres existantes).

---

## 6. Liste de vérification fonctionnelle et extensions multilingues

Ouvrez un fichier C/C++ disposant d'un `compile_commands.json` ainsi qu'un document `.md`, puis vérifiez chaque point :

| Fonctionnalité | Raccourci / commande | Résultat attendu |
| :--- | :--- | :--- |
| Arborescence de fichiers | `,n` | Ouvre/ferme l'explorateur `NERDTree` à gauche, sans carrés manquants sur les icônes |
| Recherche floue de fichiers | `,f` | Ouvre la fenêtre flottante de recherche floue `LeaderF` |
| Complétion de code | Saisie de `.` / `->` ou de caractères | `coc.nvim` affiche les propositions `clangd`, navigation via `Tab`, validation via `Enter` |
| Documentation au survol | `K` | Affiche la signature et la documentation de la fonction/du type sous le curseur |
| Définitions et références | `gd` / `gr` | Saute précisément vers la définition ou liste toutes les références |
| Renommage et corrections | `,rn` / `,qf` | Renomme un symbole en toute sécurité à travers les fichiers / ouvre les actions Quickfix |
| Plan des symboles | `,t` | Ouvre/ferme le plan des fonctions/structures `Tagbar` à droite |
| Aperçu Markdown navigateur | `<F7>` / `<F8>` | Démarre et arrête l'aperçu synchronisé en temps réel dans le navigateur |
| Aperçu Markdown terminal | `,mv` / `,mp` | `,mv` ouvre/ferme d'une même touche le split intégré `glow -p` dans Vim ; `,mp` ouvre une fenêtre Terminator dédiée |
| Bascule du masquage de syntaxe en place | `,mc` | Bascule entre `conceallevel=2` (syntaxe masquée, ligne du curseur dépliée) et le mode source |
| Ouverture directe d'images et vue complète (extension optionnelle) | `gx` / `,mo` / `,mb` | Avec les mappings étendus des dotfiles, ouvre directement une image/un lien inline ou lance la vue complète Typora |
| Diagnostic de santé LSP | `:CocInfo` | Affiche le service `clangd` à l'état `running` |

Pour étendre la prise en charge à Python, JSON, Shell ou aux langages front-end, installez simplement l'extension correspondante :

| Extension | Langage | Commande d'installation |
| :--- | :--- | :--- |
| `coc-pyright` | Python | `:CocInstall coc-pyright` |
| `coc-json` | JSON / JSONC | `:CocInstall coc-json` |
| `coc-sh` | Bash / Zsh | `:CocInstall coc-sh` |
| `coc-html` / `coc-css` | HTML / CSS | `:CocInstall coc-html coc-css` |

---

## 7. Sauvegarde et migration vers une autre machine

L'ensemble de vos personnalisations tient dans 3 fichiers utilisateur plus le répertoire `~/.vimplus`, ce qui rend la sauvegarde et la restauration très légères :

```bash
# Sauvegarde
tar czf ~/vimplus-backup.tar.gz -C ~ .vimplus .vimrc.custom.plugins .vimrc.custom.config .vim/coc-settings.json

# Restauration sur une nouvelle machine (installer d'abord les dépendances système, Node.js et clangd)
tar xzf ~/vimplus-backup.tar.gz -C ~
ln -sf ~/.vimplus/.vimrc ~/.vimrc
mkdir -p ~/.vim
ln -sf ~/.vimplus/colors ~/.vim/colors
ln -sf ~/.vimplus/ftplugin ~/.vim/ftplugin
ln -sf ~/.vimplus/autoload ~/.vim/autoload
vim -c "PlugInstall" -c "q" -c "q"
vim -c "CocInstall -sync coc-clangd" -c "q" -c "q"
```

À ce stade, votre IDE terminal Vim 9 sans compilation, équipé d'un LSP complet et d'un aperçu Markdown bimode, est pleinement opérationnel.

> **Étape suivante (esthétique moderne et optimisation des performances)** : bien que ce `vimplus` soit déjà très fonctionnel, son rendu et ses performances restent encore dans un « style terminal d'ancienne génération » — fond opaque en décalage avec le bureau en verre dépoli sombre, fenêtres flottantes de complétion sans bordures arrondies, risque de gel sur les gros fichiers. Dans l'article suivant, en respectant exactement le même **principe non intrusif en trois fichiers**, nous faisons évoluer ce duo Vim 9 + `vimplus` classique vers un éditeur terminal moderne combinant **verre dépoli sombre Catppuccin Mocha + barre d'état en pilules + guides d'indentation natifs Vim 9 + démarrage à froid en 130 ms + protection anti-gel par buffer pour les fichiers >2 Mo** 👉 [Sans migrer vers Neovim : transformer un Vim 9 + vimplus classique en éditeur moderne en verre dépoli sombre sans modification intrusive](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/).

---

## Navigation de la série

| N° | Article | Contenu clé |
| :---: | :--- | :--- |
| `#0` | [Configuration Poste Ubuntu — Sommaire](/fr/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Architecture complète de bout en bout, ligne de base bimachine et parcours de lecture |
| `#1` | [Guide de configuration de l'environnement de bureau GNOME sous Ubuntu 22.04](/fr/2026/04/02/linux-tools/gnome-setup/) | Premiers pas : extensions GNOME, gestion des fenêtres et choix X11/Wayland |
| `#2` | [Bureau Ubuntu GNOME en verre dépoli sombre et unification de la transparence Nautilus / Nemo (22.04 / 24.04)](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + fond d'écran dynamique, réglage de Blur my Shell et dépannage Nautilus/Nemo |
| `#3` | [Système de polices, liaison forte fontconfig, fcitx5 et dépannage des raccourcis clavier](/fr/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, liaison forte et dépannage de la méthode de saisie |
| `#4` | [CLI terminal, harmonisation Qt5, VS Code/Cursor et intégration sombre de Chrome](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, palette qt5ct harmonisée, éditeurs et script sans perte pour Chrome |
| `#5` | [Boucle complète de GRUB, Plymouth et GDM jusqu'à l'écran de verrouillage](/fr/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | JPEG baseline GRUB, Plymouth bgrt, GDM non destructif et matrice globale de rollback |
| **`#6`** | **[Guide d'installation et de configuration de vimplus sur Ubuntu](/fr/2026/04/01/linux-tools/vimplus-setup/)** (article actuel) | **Adaptation non intrusive de vimplus : coc.nvim + clangd, raccourcis LSP complets et aperçu Markdown bimode** |
| `#7` | [Sans migrer vers Neovim : transformer un Vim 9 + vimplus classique en éditeur moderne en verre dépoli sombre sans modification intrusive](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Fond transparent Catppuccin Mocha, popups opaques arrondis, barre d'état en pilules, guides d'indentation natifs Vim 9 et optimisation par buffer pour gros fichiers |
| `#8` | [Harmonisation esthétique et productivité complète des outils de développement sous Ubuntu : guide pratique VS Code / Cursor / tmux / Git Delta / fzf / Typora](/fr/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Finitions VS Code/Cursor, barre d'état tmux native en pilules sans plugin, chaîne de productivité delta/fzf/fd/zoxide et harmonisation Typora/Guake/gedit |
