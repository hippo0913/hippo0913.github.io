---
title: "CLI terminal, harmonisation Qt5, VS Code/Cursor et intégration sombre de Chrome"
date: 2026-12-03 18:30:00
updated: 2026-12-04 14:15:00
tags:
  - Environnement Linux
categories:
  - Outils Linux
series: ubuntu-gnome
series_index: 4
description: "Unifier la couche applicative où la fragmentation visuelle d'un bureau Linux se voit le plus : déployer eza/bat/btop/fastfetch sans sudo, aligner Qt5 avec qt5ct (palette 21 couleurs + QSS), synchroniser sans perte VS Code/Cursor et intégrer Chrome en mode sombre via un script sûr avec --restore."
cover: /img/ubuntu-gnome/03-ecosystem-cover.webp
---

Après avoir posé le socle en verre dépoli sombre, les liaisons fortes `fontconfig` et l'habillage de `fcitx5` dans les deux articles précédents, le bureau à vide a déjà fière allure. Mais sur un bureau Linux, le moment où l'illusion se brise survient presque toujours à la seconde où l'on commence réellement à travailler :

1. Vous ouvrez votre terminal dépoli tout juste peaufiné, vous tapez `ls`, `cat` ou `top`, et l'écran se remplit de texte brut monochrome digne du siècle dernier ;
2. Vous lancez une application Qt5 (client de base de données, outil de capture ou utilitaire audio/vidéo) et surgit aussitôt une fenêtre gris clair aveuglante, aux coins carrés et aux icônes bancales, qui déchire toute la cohérence du bureau sombre ;
3. Vous basculez vers VS Code ou Cursor pour coder, et la graisse de police change brutalement entre l'éditeur et le terminal intégré, le texte latin/CJK n'est plus aligné et les icônes Nerd deviennent des carrés vides ;
4. Vous ouvrez Chrome pour consulter une doc : la barre d'onglets, les menus et les polices web jouent chacun leur propre partition — et pire encore, lorsque vous éditez `Preferences` d'après un tutoriel trouvé en ligne, vos modifications disparaissent mystérieusement au redémarrage.

Cet article règle d'un seul bloc ces quatre points de rupture applicatifs, dans la continuité exacte des règles d'ingénierie de la série : **déploiement intégral sans `sudo`** (outils CLI dans `~/.local/bin`, Qt5 via `qt5ct` en espace utilisateur, édition sans perte préservant les commentaires pour les éditeurs, et script sécurisé avec `--restore` pour Chrome), avec des critères de validation clairs et un retour arrière immédiat à chaque étape.

<!-- more -->

---

## 1. Suite visuelle CLI moderne en terminal (déploiement sans `sudo` dans `~/.local/bin`)

Dans [l'article #3](/fr/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/), nous avons fixé la police du terminal sur `Sarasa Term SC Nerd 14` (alignement monospace strict 2:1 + icônes Nerd), combinée à `Zsh + Powerlevel10k + Terminator` sur un fond bleu-gris foncé (`#131722` + curseur `#89b4fa`) avec transparence sur l'arrière-plan.

Déployons maintenant les 4 outils CLI les plus sollicités au quotidien — `eza`, `bat`, `btop` et `fastfetch` — sous forme de binaires précompilés autonomes dans `~/.local/bin/` : zéro `sudo` requis, aucune dépendance aux dépôts officiels datés d'Ubuntu 22.04, et synchronisation directe par `rsync` entre Ubuntu 22.04 et 24.04.

Vérifiez d'abord que `~/.zshrc` place bien `~/.local/bin` en tête du `PATH` :

```bash
export PATH="$HOME/.local/bin:$PATH"
```

### 1.1 `eza` : remplacer `ls` avec icônes, dossiers en tête et état Git

`eza` est le successeur communautaire actif d'`exa`. Déclarez 4 alias quotidiens dans `~/.zshrc` avec détection préalable de disponibilité :

```bash
if command -v eza >/dev/null 2>&1; then
  alias ls='eza --icons=auto --group-directories-first'
  alias ll='eza -lh --icons=auto --git --group-directories-first'
  alias la='eza -lah --icons=auto --git --group-directories-first'
  alias lt='eza --tree --level=2 --icons=auto --group-directories-first'
fi
```

Cette combinaison d'options s'avère redoutablement pratique au quotidien :

- `--icons=auto` : affiche automatiquement les icônes Nerd par type de fichier dans un terminal interactif (en parfaite harmonie avec `Sarasa Term SC Nerd`), mais retire automatiquement icônes et séquences ANSI dès que la sortie passe dans un pipe vers `grep` ou `awk`, sans jamais casser vos scripts ;
- `--group-directories-first` : affiche toujours les répertoires avant les fichiers pour parcourir une arborescence de code deux fois plus vite ;
- `--git` : indique directement l'état Git (indexé, modifié, non suivi) de chaque fichier dans `ll` et `la` ;
- `lt` : vue arborescente rapide sur deux niveaux, bien plus lisible qu'un `tree` brut pour inspecter un dossier de configuration.

### 1.2 `bat` : coloration syntaxique pour lire les configs tout en préservant le vrai `cat`

`bat` apporte la coloration syntaxique, les numéros de ligne et les marqueurs de diff Git dans la marge. Créez `~/.config/bat/config` :

```ini
# Modern dark bat configuration
--theme="OneHalfDark"
--style="numbers,changes,header"
--italic-text=always
```

Ajoutez ensuite l'alias court `catp` dans `~/.zshrc` :

```bash
if command -v bat >/dev/null 2>&1; then
  alias catp='bat --paging=never'
fi
```

> **Pourquoi ne pas simplement écrire `alias cat='bat'` ?**
> L'expérience montre vite ses limites : même si `bat` se dégrade souvent de lui-même dans un pipe, détourner directement `cat` finit par piéger des réflexes bien ancrés — concaténation rapide, copier-coller de texte brut sans numéros de ligne ni bordures, ou wrappers de terminal interactifs. Conserver le `cat` natif garantit 100 % de compatibilité, et taper `catp <fichier>` pour inspecter un fichier de configuration ou du code source permet à chaque outil de rester dans son rôle.

### 1.3 `btop` : moniteur système transparent à coins arrondis

Face au `top` monochrome classique ou au rendu plus austère de `htop`, `btop` exploite pleinement les couleurs vraies 24 bits et les cadres arrondis. Voici l'essentiel de `~/.config/btop/btop.conf` (avec le fichier de thème `adwaita-dark.theme` placé dans `~/.config/btop/themes/`) :

```ini
color_theme = "~/.config/btop/themes/adwaita-dark.theme"
theme_background = False
truecolor = True
rounded_corners = True
graph_symbol = "braille"
update_ms = 1000
proc_sorting = "cpu lazy"
proc_tree = False
show_battery = False
```

Trois lignes font toute la différence visuelle :

- `theme_background = False` : **la touche décisive**. En désactivant le fond opaque du thème, le verre dépoli sombre de Terminator transparaît directement au lieu d'afficher un pavé noir mat en plein milieu du terminal ;
- `rounded_corners = True` + `truecolor = True` : les coins arrondis répondent directement à l'esthétique `Fluent-round-Dark` du bureau ;
- `graph_symbol = "braille"` : trace les courbes CPU, mémoire et réseau en points braille, avec une finesse incomparable sur `Sarasa Term SC Nerd`. Sur un poste fixe, `show_battery = False` libère de la place en haut ; sur ordinateur portable, repassez-le simplement à `True`.

### 1.4 `fastfetch` : tableau de bord bleu ciel minimaliste et sonde de vérification inter-toolkits

`fastfetch` ne sert pas uniquement aux captures d'écran : dans cette série, il joue le rôle très concret de **sonde d'audit en une commande capable d'afficher simultanément l'état Qt et GTK2/3/4 des thèmes, icônes et polices**. Nous l'utiliserons juste après pour valider l'alignement Qt5.

Écrivez `~/.config/fastfetch/config.jsonc` :

```jsonc
{
  "$schema": "https://github.com/fastfetch-cli/fastfetch/raw/dev/doc/json_schema.json",
  "logo": {
    "type": "small",
    "padding": {
      "top": 1,
      "left": 2,
      "right": 3
    }
  },
  "display": {
    "separator": "  ",
    "color": {
      "keys": "38;2;98;160;234",
      "title": "38;2;153;193;241"
    }
  },
  "modules": [
    "title",
    "separator",
    { "type": "os", "key": "OS      " },
    { "type": "kernel", "key": "Kernel  " },
    { "type": "uptime", "key": "Uptime  " },
    { "type": "de", "key": "DE      " },
    { "type": "wm", "key": "WM      " },
    { "type": "theme", "key": "Theme   " },
    { "type": "icons", "key": "Icons   " },
    { "type": "font", "key": "Font    " },
    { "type": "terminal", "key": "Term    " },
    { "type": "terminalfont", "key": "TermFont" },
    { "type": "cpu", "key": "CPU     " },
    { "type": "gpu", "key": "GPU     " },
    { "type": "memory", "key": "Memory  " },
    "break",
    "colors"
  ]
}
```

Ces deux teintes RGB ne doivent rien au hasard : `38;2;98;160;234` (`#62a0ea`) pour `keys` et `38;2;153;193;241` (`#99c1f1`) pour `title` proviennent exactement de la même gamme que les dossiers bleu ciel `Colloid-Dark` et les couleurs de liens de la palette Qt5 à 21 emplacements ci-dessous.

![Capture réelle dans Terminator : tableau de bord fastfetch bleu ciel, icônes eza, coloration bat OneHalfDark et courbes braille transparentes arrondies de btop](/img/ubuntu-gnome/03-terminal-cli-showcase.webp)

---

## 2. Harmoniser les applications Qt5 (`QT_QPA_PLATFORMTHEME=qt5ct`, sans `sudo`)

### 2.1 Pourquoi les applications Qt5 sous GNOME retombent-elles en « style rétro gris clair » ?

Ubuntu GNOME est un environnement centré sur GTK qui n'exécute pas les services d'intégration plateforme de KDE Plasma. Au démarrage, chaque application Qt5 interroge l'environnement via QPA (*Qt Platform Abstraction*) pour connaître le thème graphique à appliquer ; en l'absence de variable pointant vers un plugin de thème plateforme, Qt5 bascule sur son rendu générique gris clair :

- il ignore complètement le thème sombre `Fluent-round-Dark` de GNOME ;
- il ne charge pas les icônes `Colloid-Dark`, dégradant les barres d'outils en icônes monochromes incomplètes ;
- il ne suit pas `Inter 11` et conserve les boîtes de dialogue d'ouverture/enregistrement Qt datées.

La solution utilisateur la plus légère est **`qt5ct`** (*Qt5 Configuration Tool* ; il suffit que le plugin `qt5ct` soit présent sur le système, puis toute la configuration, la palette, le QSS et les variables d'environnement résident dans le répertoire personnel sans `sudo`). Dès que la session expose :

```text
QT_QPA_PLATFORMTHEME=qt5ct
```

toutes les applications Qt5 lisent automatiquement `~/.config/qt5ct/qt5ct.conf` pour unifier moteur de rendu, palette de couleurs, icônes, polices, boîtes de dialogue de fichiers et feuille de style QSS.

### 2.2 Fichier de configuration principal : `~/.config/qt5ct/qt5ct.conf`

Créez l'arborescence de configuration :

```bash
mkdir -p ~/.config/qt5ct/{colors,qss}
```

Écrivez ensuite `~/.config/qt5ct/qt5ct.conf` (nettoyé pour ne conserver que les sections clés d'apparence, de polices et d'interface) :

```ini
[Appearance]
color_scheme_path=/home/<user>/.config/qt5ct/colors/fluent-round-dark.conf
custom_palette=true
icon_theme=Colloid-Dark
standard_dialogs=gtk3
style=Fusion

[Fonts]
fixed="Sarasa Term SC Nerd,13,-1,5,50,0,0,0,0,0"
general="Inter,11,-1,5,50,0,0,0,0,0"

[Interface]
activate_item_on_single_click=1
buttonbox_layout=3
cursor_flash_time=1200
dialog_buttons_have_icons=1
double_click_interval=400
gui_effects=@Invalid()
keyboard_scheme=2
menus_have_icons=true
show_shortcuts_in_context_menus=true
stylesheets=/home/<user>/.config/qt5ct/qss/fluent-round-dark.qss
toolbutton_style=4
underline_shortcut=1
wheel_scroll_lines=3
```

Quatre points de contrôle sont essentiels :

1. **Chemins strictement absolus** : les clés `color_scheme_path` et `stylesheets` de `qt5ct.conf` **n'interprètent ni `~` ni `$HOME`** ; remplacez impérativement `/home/<user>` par le chemin absolu réel de votre `$HOME`.
2. **`style=Fusion` + `custom_palette=true`** : `Fusion` est le moteur multiplateforme de Qt le plus fiable et le plus docile vis-à-vis des palettes personnalisées et du QSS ; associé à une palette 21 couleurs, il évite les contrôles mal alignés ou les textes blancs sur fond blanc fréquents avec certains ponts GTK2 tiers.
3. **`icon_theme=Colloid-Dark` + `standard_dialogs=gtk3`** : les icônes s'alignent sur le bureau, et `standard_dialogs=gtk3` délègue directement les fenêtres « Ouvrir / Enregistrer » au sélecteur de fichiers GTK3 natif.
4. **Alignement exact des polices avec GNOME** : `general="Inter,11,..."` reflète `font-name='Inter 11'` et `fixed="Sarasa Term SC Nerd,13,..."` reflète `monospace-font-name='Sarasa Term SC Nerd 13'` ; combiné à la liaison forte `fontconfig` de l'article #3, les libellés CJK dans Qt5 retombent automatiquement sur `HarmonyOS Sans SC`.

### 2.3 Palette 21 couleurs + QSS arrondi : sculpter `Fusion` aux lignes de `Fluent-round-Dark`

Basculer simplement `Fusion` en sombre ne suffit pas. Pour qu'on ne distingue plus une application Qt5 d'une application GTK sans inspecter son nom de processus, il faut combiner **une palette complète en socle + une finition QSS** :

- **Palette 21 couleurs (`fluent-round-dark.conf`)** : définit les 21 rôles standard de `QPalette` sur trois états — `active_colors` (fenêtre active), `inactive_colors` (fenêtre en arrière-plan) et `disabled_colors` (contrôles désactivés). Le fond de fenêtre `#202020`, le fond de saisie `#262626`, les lignes alternées `#2b2b2b` et les boutons `#323232` reprennent directement les niveaux de gris mesurés de `Fluent-round-Dark` dans l'article #2 ; la couleur d'accentuation `#3584e4` s'aligne sur le bleu ciel `Colloid-Dark` (atténué en `#2c68b0` hors focus), et les liens `#62a0ea` / `#99c1f1` reprennent les teintes de `fastfetch`. Comme la palette agit au niveau `QPalette`, même les widgets personnalisés restent lisibles sans inversion de contraste catastrophique.
- **Feuille de style arrondie (`fluent-round-dark.qss`)** : les contrôles `Fusion` natifs sont un peu anguleux et leurs barres de défilement épaisses. Le QSS unifie `QToolTip`, `QMenu`, `QPushButton`, `QLineEdit` / `QComboBox` et `QTabBar::tab` avec des rayons de `6px` à `8px`, souligne en `#3584e4` le focus des champs, le bouton par défaut et l'onglet actif, et transforme les barres de défilement en glissières fines flottantes de `8px` à coins arrondis (`4px`).

Les fichiers complets, testés sur machine réelle, sont prêts à copier ci-dessous :

<details>
<summary>Afficher la palette complète 21 couleurs : ~/.config/qt5ct/colors/fluent-round-dark.conf</summary>

```ini
[ColorScheme]
active_colors=#ffeceff4, #ff323232, #ff484848, #ff3c3c3c, #ff1e1e1e, #ff282828, #ffeceff4, #ffffffff, #ffeceff4, #ff262626, #ff202020, #ff141414, #ff3584e4, #ffffffff, #ff62a0ea, #ff99c1f1, #ff2b2b2b, #ffeceff4, #ff2c2c2c, #ffeceff4, #80eceff4
disabled_colors=#ff7a7a7a, #ff2b2b2b, #ff3c3c3c, #ff333333, #ff1a1a1a, #ff232323, #ff7a7a7a, #ffaaaaaa, #ff7a7a7a, #ff222222, #ff202020, #ff141414, #ff2b4c75, #ffaaaaaa, #ff4b72a3, #ff6c87a8, #ff272727, #ff7a7a7a, #ff2c2c2c, #ff999999, #50eceff4
inactive_colors=#ffd8dee9, #ff303030, #ff454545, #ff3a3a3a, #ff1e1e1e, #ff282828, #ffd8dee9, #ffffffff, #ffd8dee9, #ff262626, #ff202020, #ff141414, #ff2c68b0, #ffeceff4, #ff62a0ea, #ff99c1f1, #ff2b2b2b, #ffd8dee9, #ff2c2c2c, #ffeceff4, #70eceff4
```

</details>

<details>
<summary>Afficher la feuille de style arrondie complète : ~/.config/qt5ct/qss/fluent-round-dark.qss</summary>

```css
/* Fluent-round-Dark aligned Qt5 stylesheet (qt5ct) */

QToolTip {
  color: #eceff4;
  background-color: #2c2c2c;
  border: 1px solid #444444;
  border-radius: 6px;
  padding: 4px 8px;
}

QMenu {
  background-color: #262626;
  border: 1px solid #3c3c3c;
  border-radius: 8px;
  padding: 4px;
}

QMenu::item {
  padding: 6px 20px 6px 12px;
  border-radius: 6px;
}

QMenu::item:selected {
  background-color: #3584e4;
  color: #ffffff;
}

QPushButton {
  background-color: #323232;
  border: 1px solid #424242;
  border-radius: 6px;
  padding: 5px 12px;
  min-height: 20px;
}

QPushButton:hover {
  background-color: #3c3c3c;
  border-color: #525252;
}

QPushButton:pressed {
  background-color: #2a2a2a;
}

QPushButton:default {
  background-color: #3584e4;
  border-color: #3584e4;
  color: #ffffff;
}

QLineEdit, QPlainTextEdit, QTextEdit, QSpinBox, QDoubleSpinBox, QComboBox {
  background-color: #262626;
  border: 1px solid #3d3d3d;
  border-radius: 6px;
  padding: 4px 8px;
}

QLineEdit:focus, QPlainTextEdit:focus, QTextEdit:focus, QSpinBox:focus, QDoubleSpinBox:focus, QComboBox:focus {
  border: 1px solid #3584e4;
}

QTabBar::tab {
  background-color: #282828;
  border: 1px solid #383838;
  border-bottom: none;
  border-top-left-radius: 6px;
  border-top-right-radius: 6px;
  padding: 6px 14px;
  margin-right: 2px;
}

QTabBar::tab:selected {
  background-color: #323232;
  border-bottom: 2px solid #3584e4;
}

QScrollBar:vertical {
  background: transparent;
  width: 8px;
  margin: 2px;
}

QScrollBar:horizontal {
  background: transparent;
  height: 8px;
  margin: 2px;
}

QScrollBar::handle:vertical, QScrollBar::handle:horizontal {
  background: #4e4e4e;
  border-radius: 4px;
  min-height: 24px;
  min-width: 24px;
}

QScrollBar::handle:hover {
  background: #6a6a6a;
}

QScrollBar::add-line, QScrollBar::sub-line, QScrollBar::add-page, QScrollBar::sub-page {
  background: none;
  border: none;
  width: 0px;
  height: 0px;
}
```

</details>

### 2.4 Injecter la variable d'environnement utilisateur et valider avec `fastfetch`

Pour que les lanceurs graphiques GNOME autant que le terminal héritent de la variable, déclarez-la dans le répertoire utilisateur de `systemd` (`environment.d`, sans `sudo`) et ajoutez une sécurité dans `~/.profile` :

```bash
mkdir -p ~/.config/environment.d
printf 'QT_QPA_PLATFORMTHEME=qt5ct\n' > ~/.config/environment.d/qt5ct.conf

grep -q 'QT_QPA_PLATFORMTHEME=qt5ct' ~/.profile 2>/dev/null || \
  printf '\nexport QT_QPA_PLATFORMTHEME=qt5ct\n' >> ~/.profile
```

Après reconnexion à votre session GNOME (ou un rapide `export QT_QPA_PLATFORMTHEME=qt5ct` dans le terminal courant pour tester), exécutez `fastfetch`. Dès que ces trois lignes apparaissent, GTK et Qt5 sont parfaitement alignés :

```text
Theme     Fusion [Qt], Fluent-round-Dark [GTK2/3/4]
Icons     Colloid-Dark [Qt], Colloid-Dark [GTK2/3/4]
Font      Inter (11pt) [Qt], Inter (11pt) [GTK2/3/4]
```

![Capture réelle de l'outil qt5ct habillé de la palette Fluent-round-Dark et du QSS arrondi, côte à côte avec la validation [Qt]/[GTK2/3/4] dans fastfetch](/img/ubuntu-gnome/03-qt5-before-after.webp)

---

## 3. Harmonisation des éditeurs : synchronisation sans perte de VS Code & Cursor

L'éditeur de code occupe plus de la moitié du temps passé devant l'écran. S'il reste sur le thème `Dark+` par défaut ou sur une autre police monospace, le passage entre Terminator et VS Code / Cursor reste immédiatement dissonant.

### 3.1 Installer les thèmes et icônes de fichiers sur les deux éditeurs en une passe

VS Code et Cursor gèrent chacun leur propre répertoire d'extensions ; utilisez leur CLI pour installer d'un bloc les deux extensions de référence :

```bash
# VS Code
code --install-extension catppuccin.catppuccin-vsc
code --install-extension pkief.material-icon-theme

# Cursor (si la CLI cursor est installée)
cursor --install-extension catppuccin.catppuccin-vsc
cursor --install-extension pkief.material-icon-theme
```

Le choix du duo `Catppuccin Mocha` + `Material Icon Theme` est limpide : le fond bleu-gris profond et les teintes douces de `Mocha` appartiennent exactement au même espace colorimétrique sombre à faible saturation que `Fluent-round-Dark` et la palette Terminator (`#131722` + `#89b4fa`), offrant un confort visuel durable sur plusieurs heures ; les icônes colorées plates de `Material Icon Theme` font quant à elles écho à `eza` dans le terminal et à `Colloid-Dark` sur le bureau.

### 3.2 Modifier `settings.json` sans perte (piège à éviter : pas d'écrasement brutal avec `jq`)

La configuration utilisateur se trouve dans `~/.config/Code/User/settings.json` pour VS Code et `~/.config/Cursor/User/settings.json` pour Cursor.

Voici un piège classique : **ces deux fichiers `settings.json` sont en réalité au format JSONC (*JSON with Comments*)**, acceptant commentaires `//`, blocs `/* */` et virgules finales. Lancer un `jq '. + {...}' settings.json` à la va-vite soit échoue immédiatement en erreur de syntaxe sur vos commentaires, soit détruit silencieusement toutes vos annotations patiemment rédigées.

La démarche la plus sûre consiste à sauvegarder d'abord le fichier existant, puis à fusionner manuellement (ou dans l'éditeur) les clés testées ci-dessous sans toucher aux commentaires ni aux réglages des autres extensions :

```bash
# Sauvegarder avant modification
cp ~/.config/Code/User/settings.json ~/.config/Code/User/settings.json.bak 2>/dev/null || true
cp ~/.config/Cursor/User/settings.json ~/.config/Cursor/User/settings.json.bak 2>/dev/null || true
```

Clés essentielles à fusionner dans `settings.json` :

```jsonc
{
  "workbench.colorTheme": "Catppuccin Mocha",
  "workbench.iconTheme": "material-icon-theme",
  "editor.fontFamily": "'Sarasa Term SC Nerd', 'JetBrains Mono', Consolas, monospace",
  "terminal.integrated.fontFamily": "'Sarasa Term SC Nerd', monospace",
  "editor.fontWeight": "400",
  "editor.fontLigatures": true
}
```

Quelques détails affinés à l'usage :

- **`editor.fontFamily` ancré sur `Sarasa Term SC Nerd` en priorité** : préserve l'alignement strict 2:1 entre commentaires CJK et code latin (précieux pour les tableaux Markdown, schémas ASCII et commentaires alignés), avec `'JetBrains Mono', Consolas, monospace` en chaîne de secours ;
- **`terminal.integrated.fontFamily` déclaré séparément** : garantit un rendu impeccable de Powerlevel10k, `eza` et `btop` dans le terminal intégré de l'éditeur, sans aucun carré manquant ;
- **`editor.fontWeight: "400"` + `editor.fontLigatures: true`** : verrouille une graisse régulière 400 pour éviter un rendu trop fin sous Linux tout en activant les ligatures de programmation (`=>`, `!==`, `->`, `<=`, etc.).

![Capture réelle de VS Code avec Catppuccin Mocha, Material Icon Theme et les ligatures de programmation de Sarasa Term SC Nerd](/img/ubuntu-gnome/03-vscode-cursor-mocha.webp)

---

## 4. Intégration sombre de Chrome (protection anti-écrasement + script sûr avec `--restore`)

Une fois le terminal, Qt5 et les éditeurs alignés, le dernier grand perturbateur visuel reste Chrome. Beaucoup tentent d'éditer `~/.config/google-chrome/Default/Preferences` pour le passer en sombre GTK, puis constatent au redémarrage que toutes leurs modifications ont disparu. Voyons d'abord pourquoi, avant d'automatiser l'opération proprement.

### 4.1 Cause racine : pourquoi modifier `Preferences` pendant que Chrome tourne échoue systématiquement

Au lancement, Chrome charge intégralement `~/.config/google-chrome/Default/Preferences` en mémoire. Si vous modifiez ce fichier sur disque alors que Chrome est encore actif (y compris si toutes les fenêtres sont fermées mais qu'un processus d'extension tourne en arrière-plan), **Chrome écrase purement et simplement le fichier disque avec son état en mémoire** lors de la prochaine sauvegarde périodique ou à la fermeture, effaçant instantanément vos réglages de thème et de polices.

Une règle impérative s'applique donc : **vérifier d'abord l'arrêt complet de tout processus Chrome, sauvegarder le fichier, puis écrire de façon atomique sur disque**.

### 4.2 Clés et énumérations Chromium Linux à ajuster

Pour que Chrome épouse complètement l'habillage sombre GNOME et notre pile typographique, seules 3 branches précises du JSON `Preferences` doivent être touchées (sans jamais altérer les favoris, extensions, comptes ni cookies) :

1. **`extensions.theme.system_theme`** (énumération d'intégration système Chromium sous Linux) :
   - `0` = **`Classic`** (thème classique par défaut de Chromium, sans suivi de l'habillage GTK)
   - `1` = **`GTK`** (suit le thème GTK actif de GNOME)
   - `2` = **`QT`** (suit le thème Qt)
   **Piège à éviter** : avec un thème GTK3 disposant d'une `headerbar` semi-transparente comme `Fluent-round-Dark`, activer l'intégration GTK (`system_theme = 1`) pousse Chrome à convertir par erreur cette barre supérieure semi-transparente en fond gris à texte sombre, provoquant un **effondrement du contraste qui rend illisibles les onglets inactifs et les libellés de groupes d'onglets**. La bonne pratique consiste donc à rester sur **`0` (thème classique Classic) + `color_scheme2 = 2` (mode sombre)**, en ne synchronisant que les trois familles de polices web sans activer l'intégration d'habillage GTK.
2. **`browser.theme.color_scheme2 = 2`** :
   Verrouille explicitement le schéma de couleurs sombre (`2` = sombre) afin que la barre d'onglets, la barre d'adresse et les pages internes de paramètres conservent un rendu sombre natif à fort contraste, sans flash blanc lors des changements de variables de session.
3. **`webkit.webprefs.fonts`** :
   Aligne les familles web par défaut sur notre trio typographique :
   - `standard` / `sansserif` : `Inter` pour le script commun (`Zyyy`), `HarmonyOS Sans SC` pour le chinois simplifié (`Hans`) ;
   - `fixed` (blocs de code / chasse fixe) : `Sarasa Term SC Nerd` pour `Zyyy` comme pour `Hans`.

### 4.3 `apply-chrome-theme.sh` : verrou anti-écrasement + écriture atomique + `--restore`

Éditer à la main un fichier `Preferences` minifié de plusieurs dizaines de milliers de caractères expose à une erreur JSON ou à un oubli de sauvegarde. Voici un script autonome sans dépendance externe (Bash + Python 3 système), `~/.local/bin/apply-chrome-theme.sh`, bâti autour de 4 garde-fous :

1. **Détection stricte des processus actifs** : utilise une correspondance exacte sur le nom de processus (`pgrep -x chrome` / `pgrep -x google-chrome`, en évitant volontairement `pgrep -f chrome` qui correspondrait au nom du script lui-même) et avorte immédiatement si Chrome tourne encore ;
2. **Sauvegarde horodatée automatique** : copie `Preferences` dans `~/.local/share/chrome-theme-backups/` avant chaque écriture et met à jour le lien symbolique `latest.bak` ;
3. **Fichier temporaire dans le même répertoire + `os.replace()` atomique** : fusionne uniquement les 3 nœuds cibles via le module standard `json` de Python, synchronise sur disque (`fsync`) puis remplace atomiquement afin d'éliminer tout risque de fichier corrompu ;
4. **Option intégrée `--restore`** : permet de revenir à l'identique en une commande après avoir fermé Chrome.

<details>
<summary>Afficher le script complet apply-chrome-theme.sh</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

PROFILE="Default"
MODE="apply"
RESTORE_TARGET=""

usage() {
  cat <<'EOF'
Usage:
  apply-chrome-theme.sh [--profile <ProfileName>]
  apply-chrome-theme.sh --restore [backup_file] [--profile <ProfileName>]

Options:
  --profile <name>   Chrome profile directory under ~/.config/google-chrome (default: Default)
  --restore [file]   Restore Preferences from latest backup (or a specific backup file)
  -h, --help         Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --profile)
      [[ $# -ge 2 ]] || { echo "[ERROR] --profile requires an argument." >&2; exit 1; }
      PROFILE="$2"
      shift 2
      ;;
    --restore)
      MODE="restore"
      if [[ $# -ge 2 && "$2" != --* ]]; then
        RESTORE_TARGET="$2"
        shift 2
      else
        shift
      fi
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "[ERROR] Unknown argument: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

CHROME_DIR="$HOME/.config/google-chrome"
PREFS_FILE="$CHROME_DIR/$PROFILE/Preferences"
BACKUP_DIR="$HOME/.local/share/chrome-theme-backups/$PROFILE"
LATEST_LINK="$BACKUP_DIR/latest.bak"

ensure_chrome_stopped() {
  if pgrep -x chrome >/dev/null 2>&1 || pgrep -x google-chrome >/dev/null 2>&1; then
    echo "[ERROR] Detected running Google Chrome process." >&2
    echo "        Please close all Chrome windows (and background apps) first so your changes are not overwritten." >&2
    exit 1
  fi
}

ensure_chrome_stopped

if [[ "$MODE" == "restore" ]]; then
  SRC="${RESTORE_TARGET:-$LATEST_LINK}"
  if [[ ! -f "$SRC" ]]; then
    echo "[ERROR] Backup file not found: $SRC" >&2
    exit 1
  fi
  mkdir -p "$(dirname "$PREFS_FILE")"
  cp -a "$SRC" "$PREFS_FILE"
  echo "[OK] Restored $PREFS_FILE from $(readlink -f "$SRC")"
  exit 0
fi

if [[ ! -f "$PREFS_FILE" ]]; then
  echo "[ERROR] Preferences file not found: $PREFS_FILE" >&2
  echo "        Launch Chrome once with profile '$PROFILE', close it, then re-run this script." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/Preferences.$STAMP.bak"
cp -a "$PREFS_FILE" "$BACKUP_FILE"
ln -sfn "$BACKUP_FILE" "$LATEST_LINK"
echo "[OK] Backed up original Preferences -> $BACKUP_FILE"

python3 - "$PREFS_FILE" <<'PY'
import json
import os
import sys
import tempfile

prefs_path = sys.argv[1]

with open(prefs_path, "r", encoding="utf-8") as f:
    data = json.load(f)

# 1. Chromium Linux system theme enum: 0 = Classic, 1 = GTK, 2 = QT
# Keep Classic (0) under translucent GTK3 themes like Fluent-round-Dark to avoid gray/low-contrast inactive tabs
ext_theme = data.setdefault("extensions", {}).setdefault("theme", {})
ext_theme["system_theme"] = 0

# 2. Explicit dark color scheme: 2 = Dark
browser_theme = data.setdefault("browser", {}).setdefault("theme", {})
browser_theme["color_scheme2"] = 2

# 3. Align web fallback fonts with Inter / HarmonyOS Sans SC / Sarasa Term SC Nerd
fonts = data.setdefault("webkit", {}).setdefault("webprefs", {}).setdefault("fonts", {})
fonts.setdefault("standard", {}).update({
    "Zyyy": "Inter",
    "Hans": "HarmonyOS Sans SC",
})
fonts.setdefault("sansserif", {}).update({
    "Zyyy": "Inter",
    "Hans": "HarmonyOS Sans SC",
})
fonts.setdefault("fixed", {}).update({
    "Zyyy": "Sarasa Term SC Nerd",
    "Hans": "Sarasa Term SC Nerd",
})

# Atomic write in the same directory to prevent partial writes
prefs_dir = os.path.dirname(prefs_path)
fd, tmp_path = tempfile.mkstemp(prefix=".Preferences.", suffix=".tmp", dir=prefs_dir)
try:
    with os.fdopen(fd, "w", encoding="utf-8") as tmp_f:
        json.dump(data, tmp_f, ensure_ascii=False, separators=(",", ":"))
        tmp_f.flush()
        os.fsync(tmp_f.fileno())
    os.replace(tmp_path, prefs_path)
except Exception:
    if os.path.exists(tmp_path):
        os.unlink(tmp_path)
    raise
PY

echo "[OK] Updated Chrome Classic dark theme & web fonts in: $PREFS_FILE"
echo "     Re-open Chrome to verify. To roll back later, close Chrome and run:"
echo "     $0 --restore --profile $PROFILE"
```

</details>

Rendez le script exécutable puis utilisez-le en deux temps :

```bash
chmod +x ~/.local/bin/apply-chrome-theme.sh

# 1. Fermer complètement Chrome avant d'appliquer
~/.local/bin/apply-chrome-theme.sh

# Pour revenir en arrière à tout moment (fermer également Chrome au préalable)
~/.local/bin/apply-chrome-theme.sh --restore
```

Après avoir relancé Chrome, trois vérifications rapides suffisent pour confirmer le succès :
1. La barre d'onglets, la barre d'adresse et les groupes d'onglets affichent une apparence sombre native nette et fortement contrastée (sans texte sombre sur fond gris dû au mappage GTK semi-transparent) ;
2. Dans `chrome://settings/appearance`, le thème est bien réglé sur Classique (Classic) + mode sombre et les polices standard / sans-serif / chasse fixe sont correctement alignées ;
3. Sur une documentation technique ou une page riche en extraits de code, le rendu mixte latin/CJK est net et les blocs monospace restent parfaitement alignés.

![Capture réelle de Chrome avec le cadre GTK sombre et les polices unifiées Inter / HarmonyOS Sans SC / Sarasa](/img/ubuntu-gnome/03-chrome-dark-gtk.webp)

---

## 5. Rollback en une commande et aperçu du prochain article

Toutes les modifications de cet article résident exclusivement dans le répertoire personnel, et les quatre briques sont totalement indépendantes : chacune peut être annulée en quelques secondes :

| Module | Procédure de rollback rapide |
| :--- | :--- |
| Suite CLI terminal | Retirer les alias `eza`/`catp` dans `~/.zshrc`, puis supprimer ou déplacer `~/.config/{bat,btop,fastfetch}` et `~/.local/bin/{eza,bat,btop,fastfetch}` |
| Apparence Qt5 | Supprimer `~/.config/environment.d/qt5ct.conf` et retirer `QT_QPA_PLATFORMTHEME=qt5ct` de `~/.profile` (ou déplacer `~/.config/qt5ct/`), puis rouvrir la session |
| VS Code / Cursor | Restaurer `settings.json.bak` sur `settings.json`, et exécuter `--uninstall-extension` si souhaité |
| Thème sombre Chrome | Fermer complètement Chrome puis lancer `~/.local/bin/apply-chrome-theme.sh --restore` |

À ce stade, dès que vous êtes dans la session GNOME, de la barre supérieure au Dock, des deux gestionnaires de fichiers aux polices et à l'IME, jusqu'à la suite CLI, Qt5, VS Code / Cursor et Chrome, l'ensemble forme enfin un environnement d'ingénierie sombre unifié et cohérent.

Il reste pourtant une dizaine de secondes qui cassent encore l'immersion — **du bouton d'alimentation jusqu'à la saisie du mot de passe d'ouverture de session** : menu GRUB violet d'origine, animation de démarrage dépareillée, écran de connexion GDM par défaut et écran de verrouillage incohérent. Dans le prochain article, nous bouclons ce dernier kilomètre **GRUB → Plymouth → GDM → écran de verrouillage** de manière totalement non destructive et réversible, accompagné de la matrice globale de rollback de toute la série.

---

## Navigation de la série

| N° | Article | Contenu clé |
| :---: | :--- | :--- |
| `#0` | [Configuration Poste Ubuntu — Sommaire](/fr/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Architecture complète de bout en bout, ligne de base bimachine et parcours de lecture |
| `#1` | [Guide de configuration de l'environnement de bureau GNOME sous Ubuntu 22.04](/fr/2026/04/02/linux-tools/gnome-setup/) | Premiers pas : extensions GNOME, gestion des fenêtres et choix X11/Wayland |
| `#2` | [Socle visuel du bureau, effet verre dépoli et dépannage des deux gestionnaires de fichiers](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent-round-Dark, Colloid-Dark, Blur my Shell et dépannage Nautilus/Nemo |
| `#3` | [Système de polices, liaison forte fontconfig, fcitx5 et dépannage des raccourcis clavier](/fr/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, liaison forte, fcitx5 et correction de Win+D |
| **`#4`** | **👉 Article actuel : [CLI terminal, harmonisation Qt5, VS Code/Cursor et intégration sombre de Chrome](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)** | **Suite CLI moderne, palette qt5ct 21 couleurs + QSS, édition sans perte des éditeurs et script sûr pour Chrome** |
| `#5` | [Boucle complète de GRUB, Plymouth et GDM jusqu'à l'écran de verrouillage](/fr/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | Cohérence sombre sur toute la chaîne de démarrage, GDM non destructif via update-alternatives et matrice globale de rollback |
| `#6` | [Guide d'installation et de configuration de vimplus sur Ubuntu](/fr/2026/04/01/linux-tools/vimplus-setup/) | Suite de développement terminal : vimplus + coc.nvim + clangd et aperçu Markdown |
| `#7` | [Sans migrer vers Neovim : transformer un Vim 9 + vimplus classique en éditeur moderne en verre dépoli sombre sans modification intrusive](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Fond transparent Catppuccin Mocha, popups opaques arrondis, barre d'état en pilules et protection anti-gel sur gros fichiers |
| `#8` | [Harmonisation esthétique et productivité complète des outils de développement sous Ubuntu : guide pratique VS Code / Cursor / tmux / Git Delta / fzf / Typora](/fr/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Finitions VS Code/Cursor, barre d'état tmux native en pilules sans plugin, chaîne de productivité delta/fzf/fd/zoxide et harmonisation Typora/Guake/gedit |
