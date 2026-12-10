---
title: "Configuration Poste Ubuntu — Sommaire"
date: 2026-12-03 18:00:00
updated: 2026-12-09 15:30:00
tags:
  - Environnement Linux
categories:
  - Outils Linux
series: ubuntu-gnome
series_index: 0
sticky: 5
description: "Sommaire de la série pour monter de zéro un poste de développement principal sous Ubuntu 22.04 / 24.04 : bases GNOME, personnalisation complète en verre dépoli sombre, harmonisation polices/IME/terminal/Qt5/éditeurs/Chrome, boucle de GRUB à l'écran de verrouillage, ainsi que la chaîne complète d'esthétique et de productivité pour Vim 9, VS Code/Cursor, tmux, delta/fzf/zoxide et Typora."
cover: /img/ubuntu-gnome/series-cover.webp
---

J'avais déjà rédigé un guide plutôt introductif, [Guide de configuration de l'environnement de bureau GNOME sous Ubuntu 22.04](/fr/2026/04/02/linux-tools/gnome-setup/), qui couvrait les premiers pas après une installation fraîche : installer des extensions, changer de thème et mettre en place un environnement de travail de base. Mais dès que l'on utilise Ubuntu au quotidien comme poste de développement principal, on se heurte vite à une autre forme de fragmentation visuelle et ergonomique, bien plus pénible :

- vous appliquez un effet verre dépoli sombre sur le bureau, mais en basculant vers Nautilus, la fenêtre paraît blanchâtre et trop transparente, totalement décalée par rapport à Nemo juste à côté ;
- vous configurez un jeu de polices mixtes latin/CJK, mais `fontconfig` se fait obstinément supplanter par les règles par défaut du système — et une fois les polices domptées, `Ctrl+C` cesse soudainement de fonctionner dans la barre d'adresse de Chrome ;
- une fois les applications GTK enfin harmonisées, les programmes Qt5, les outils en ligne de commande et le navigateur continuent chacun de jouer leur propre partition ;
- aussi soigné soit le bureau, au premier redémarrage apparaissent un menu GRUB par défaut agressif, un écran de connexion GDM violet et un écran de verrouillage incohérent : toute l'impression d'unité s'effondre instantanément.

Cette série **Configuration Poste Ubuntu** (8 articles complets) est un retour d'expérience intégral autour d'un objectif précis : **« bâtir de zéro un poste de développement Linux principal : socle système + cohérence visuelle de bout en bout + résolution des pièges bas niveau + suite terminal et outils de développement quotidiens + reproductibilité et rollback »**. Testée en conditions réelles sur **Ubuntu 22.04 LTS** et **Ubuntu 24.04 LTS**, elle couvre aussi bien l'initialisation des extensions GNOME et des comportements de fenêtres après installation que la boucle visuelle complète **verre dépoli sombre (Dark Frosted Glass) + thème jour/nuit île au coucher du soleil**, ainsi que l'harmonisation esthétique et de productivité de bout en bout pour Vim 9 + `vimplus`, VS Code / Cursor / `tmux` / `git-delta` / `fzf` / `zoxide` / Typora / Guake / gedit. Chaque modification critique dispose de sauvegardes dédiées et d'un retour arrière en une commande.

<!-- more -->

---

## Boîte à outils open source associée (installation modulaire)

Si vous préférez appliquer les configurations directement plutôt que de les copier article par article, les quatre modules clés de cette série (`gnome-blur`, `fonts-ime`, `vim9-frosted` et `dev-tools-theme`) sont regroupés dans **[`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit)** (licence MIT), avec aperçu `--dry-run`, installation ciblée `--only` et restauration automatique `--restore` :

```bash
git clone https://github.com/hippo0913/ubuntu-dev-workstation-kit.git
cd ubuntu-dev-workstation-kit
./apply.sh --dry-run            # Prévisualise tous les changements sans rien écrire
./apply.sh --only vim9-frosted  # Ou applique uniquement un module précis
```

---

## En 10 secondes : récapitulatif final de la configuration

Voici d'emblée l'inventaire complet de la configuration retenue en production, afin d'avoir une vue d'ensemble de toutes les dépendances avant de passer à la pratique :

| Couche | Composant / Dimension | Recette finale testée et paramètres clés | Article associé |
| :--- | :--- | :--- | :-: |
| **Environnement bimachine** | OS et pile bureau | Machine principale : Ubuntu 22.04.5 LTS + GNOME 42.9 (X11) + Blur my Shell v47<br>Machine secondaire : Ubuntu 24.04.5 LTS + GNOME 46.0 (X11) + Blur my Shell v78 | Toute la série |
| **Bases GNOME et extensions** | Animations, extensions et gestion des fenêtres | `GNOME_SHELL_SLOWDOWN_FACTOR=0.75`, `Extension Manager`, 14 extensions usuelles, `edge-tiling` / `center-new-windows` / `list-view` et choix X11 vs Wayland | [#1](/fr/2026/04/02/linux-tools/gnome-setup/) |
| **Thème GTK / Shell** | Apparence globale du bureau | `Fluent-round-Dark` (avec surcharge CSS à fond opaque pour Nautilus afin de corriger la double semi-transparence) | [#2](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Thème d'icônes** | Dossiers et icônes système | `Colloid-Dark` (dossiers bleu ciel classiques par défaut, `./install.sh -t default`) | [#2](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Thème de curseur** | Style et taille du pointeur | `Bibata-Modern-Ice` (`cursor-size=32`, aligné entre le bureau et GDM) | [#2](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) / [#5](/fr/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Fond d'écran dynamique** | Transition automatique jour/nuit | XML natif GNOME `sunset-dynamic.xml` (zéro processus en arrière-plan) : mer chaude le jour `sunset-calm-sea.jpg` ↔ île bleu-violet la nuit `twilight-island-sea.jpg` | [#2](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Blur my Shell** | Réglage du verre dépoli inter-versions | Mode liste blanche `enable-all=false` (navigateurs exclus) ;<br>22.04 (v47) : `opacity=190` / `brightness=1.0` / `sigma=30` / `hacks-level=3` + correctif de nommage `blur-actor` ;<br>24.04 (v78) : `opacity=205` / `brightness=0.6` / `sigma=30` / `dynamic-opacity` désactivé | [#2](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Dash to Dock** | Dock flottant en bas | `dock-position='BOTTOM'`, `extend-height=false`, `dash-max-icon-size=36`, `transparency-mode='FIXED'`, `background-opacity=0.25`, `background-color='#141720'`, `running-indicator-style='DOTS'` | [#2](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) |
| **Polices et tailles** | Composition mixte et rendu | Latin `Inter` (police variable) + CJK `HarmonyOS Sans SC` (4 graisses) + monospace `Sarasa Term SC Nerd` ; liaison forte `fontconfig` (`binding="strong"`) ; tailles : UI `Inter 11` / Documents `Inter 12` / Barre de titre `Inter Semi-Bold 11` / Monospace `13` / Terminator `14` | [#3](/fr/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **Méthode de saisie (IME)** | Saisie CJK et thème | `fcitx5` + `fcitx5-rime` (`keyboard-us` + `rime`), `Theme=macOS-dark`, `Font="Inter 11"`, `TriggerKeys=Control+space`, `PreeditEnabledByDefault=False` (corrige `Ctrl+C` dans Chrome) | [#3](/fr/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) |
| **Suite CLI terminal** | Écosystème Shell quotidien | `Zsh + Powerlevel10k + Terminator`, déployés sans `sudo` dans `~/.local/bin` : `eza`, `bat` (`OneHalfDark` + `catp`), `btop` (fond transparent `adwaita-dark`), `fastfetch` (tableau de vérification aux accents bleu ciel) | [#4](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Applications Qt5** | Cohérence inter-toolkits | `QT_QPA_PLATFORMTHEME=qt5ct` + `Fusion` + `Colloid-Dark` + `standard_dialogs=gtk3` + palette 21 couleurs `fluent-round-dark.conf` + QSS coins arrondis | [#4](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **VS Code / Cursor** | Polices et palette d'éditeur | `Catppuccin Mocha` + `Material Icon Theme` + `Sarasa Term SC Nerd` (ligatures activées, `fontWeight=400`), modification sans perte préservant les commentaires JSONC | [#4](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **Chrome** | Intégration sombre du navigateur | Script sûr hors ligne `apply-chrome-theme.sh` : vérification de l'arrêt complet des processus → sauvegarde de `Preferences` → écriture de `system_theme=0` (Classic, pour éviter le texte sombre sur fond gris des onglets sous GTK3 semi-transparent), `color_scheme2=2` (sombre) et des 3 familles de polices, avec support `--restore` | [#4](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) |
| **GRUB** | Menu de démarrage | `vinceliuice/grub2-themes` (`Tela` 1080p, `/boot/grub/themes/tela-sunset/`) + conversion via Pillow en JPEG baseline `1920x1080` assombri (`~246 KB`, `progressive=False`) | [#5](/fr/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Plymouth** | Animation de démarrage | Thème natif sombre minimaliste `bgrt` (logo carte mère + indicateur sombre) + `update-initramfs -u`, script compatible `--keep-plymouth` et `--restore` | [#5](/fr/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **GDM** | Écran de connexion système | Extraction de Yaru et recompilation d'un `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource` autonome, monté sans modification destructrice via `update-alternatives` (priorité `50`) + `/etc/dconf/db/gdm.d/01-custom-theme` | [#5](/fr/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **Écran de verrouillage** | Boucle de verrouillage de session | `unlockDialogBackground` (pointant vers `twilight-island-sea.jpg`) + flou d'écran de verrouillage `Blur my Shell` (`blur=true`) | [#5](/fr/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) |
| **IDE Vim en terminal** | Socle C/C++ et Markdown | Base `vimplus` + `coc.nvim` + `clangd` en remplacement de YCM + aperçu bimode navigateur `<F7>/<F8>` et terminal `glow` | [#6](/fr/2026/04/01/linux-tools/vimplus-setup/) |
| **Esthétique et performances Vim 9** | Verre dépoli sombre et protection gros fichiers | Approche non intrusive en 3 fichiers : fond transparent `Catppuccin Mocha` + popups opaques arrondis `#1e1e2e` + Airline en pilules + guides d'indentation natifs Vim 9 + démarrage à froid ~130 ms + dégradation par buffer >2 Mo (ouverture en 33,7 ms) | [#7](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) |
| **Harmonisation des outils de dev** | IDE / tmux / Git / outils légers | Finitions VS Code & Cursor et alignement `clangd` sur les deux machines, barre d'état `tmux` native en pilules sans plugin (couleurs vraies / soulignements ondulés / presse-papiers double canal), chaîne de productivité `delta` / `fzf` / `fd` / `zoxide` / `bat` et harmonisation Typora / Guake / gedit | [#8](/fr/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) |

---

## Architecture visuelle en couches de bout en bout

L'ensemble de cette personnalisation ne consiste pas à empiler des plugins au hasard, mais à découpler chaque étape selon le cycle de démarrage et d'interaction — chaque couche dispose de frontières claires, de ses propres fichiers de configuration et d'un point de retour arrière dédié :

{% mermaid %}
flowchart TD
    BOOT["Chaîne de boot (#4)<br/>GRUB → Plymouth → GDM"] --> SHELL["Ossature visuelle (#1)<br/>GNOME + Fluent-Dark + Blur"]
    SHELL --> TEXT["Polices et saisie (#2)<br/>fontconfig strong + fcitx5"]
    TEXT --> CLI["Terminal et éditeurs (#3/#5/#6)<br/>Zsh · Vim 9 · VS Code · tmux"]
    TEXT --> GUI["Qt5 et navigateur (#3)<br/>qt5ct Fusion · Chrome sombre"]
    SHELL --> LOCK["Écran de verrouillage (#4)<br/>gdm-gresource + flou"]
    LOCK -.->|"Déverrouiller"| SHELL
{% endmermaid %}

---

## Aperçu du résultat final sur machine réelle

![Capture réelle du bureau Ubuntu GNOME en verre dépoli sombre de bout en bout (fond d'écran île au coucher du soleil + Terminator fastfetch/eza + Nautilus à fond opaque dépoli)](/img/ubuntu-gnome/00-desktop-hero.webp)

---

## Ligne de base sur deux machines et trois règles d'ingénierie

### 1. Comparatif des deux environnements réels

Cette configuration a été déployée et validée en parallèle sur un poste principal sous **Ubuntu 22.04 LTS** et un poste de développement secondaire sous **Ubuntu 24.04 LTS**. Ces deux versions LTS couvrent la transition de GTK3 vers GTK4 / libadwaita, le passage de GNOME Shell 42 à 46 ainsi qu'une refonte majeure de `Blur my Shell` ; chaque différence de version rencontrée dans les articles suivants est donc traitée explicitement séparément :

| Dimension | Machine principale (Env. A) | Machine secondaire (Env. B) | Différences clés et points d'attention |
| :--- | :--- | :--- | :--- |
| **Version du système** | Ubuntu 22.04.5 LTS (Jammy Jellyfish) | Ubuntu 24.04.5 LTS | Les deux environnements sont testés sous session **X11** |
| **GNOME Shell** | `42.9` (Mutter) | `46.0` | Certaines API d'extensions et clés dconf diffèrent |
| **Blur my Shell** | `v47` | `v78` | v47 nécessite le correctif de nommage `blur-actor` ; v78 bascule sur les paramètres `pipeline_default` |
| **Gestionnaire de fichiers** | Nautilus 42 (GTK3) + Nemo | Nautilus 46 (GTK4 / libadwaita) + Nemo | Sous 22.04 la classe de fenêtre est `Org.gnome.Nautilus` (`O` majuscule), contre `org.gnome.Nautilus` sous 24.04 ; les surcharges CSS ciblent respectivement `gtk-3.0` et `gtk-4.0` |
| **Terminal** | Terminator `2.1.1` | Terminator `2.1.3` | Polices, palette de couleurs et configuration `Zsh + P10k` synchronisées entre machines via `rsync` |

### 2. Trois règles d'ingénierie (pour personnaliser sans jamais casser la machine)

Le principal risque lorsqu'on personnalise un bureau Linux, c'est qu'une fausse manipulation ou une mise à jour système vous empêche brusquement d'accéder à votre session. Dès la première commande, cette série impose trois garde-fous stricts :

1. **Sauvegarde centralisée avant modification et génération automatique de `restore.sh`**
   Avant toute retouche du bureau, de GTK, du terminal ou de `dconf`, un instantané complet est créé dans `~/.local/share/desktop-theme-backup-<timestamp>/`, accompagné d'un script exécutable `restore.sh` (qui exécute `dconf load` et restaure `gtk-3.0` / `gtk-4.0` / `terminator/config` en une commande). Aucune modification n'est jamais appliquée sans filet.
2. **Ne jamais écraser brutalement les fichiers des paquets système : privilégier les points d'extension officiels et l'isolation espace utilisateur**
   - Le thème de connexion GDM ne remplace jamais directement `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource` : un paquet de ressources autonome est compilé dans `/usr/local/share/gnome-shell/` puis activé proprement via `update-alternatives` d'Ubuntu avec la priorité `50` ;
   - Sous 24.04, `~/.config/gtk-4.0/gtk.css` ne détruit pas le fichier du thème d'origine : le lien symbolique initial est sauvegardé, le CSS d'origine est inclus via `@import` et seules les surcharges locales sont ajoutées ensuite ;
   - Les outils CLI du terminal et les thèmes Qt5 sont tous installés sans `sudo` dans le répertoire utilisateur (`~/.local/bin`, `~/.config/qt5ct`), de sorte que les mises à jour système n'écrasent jamais vos personnalisations.
3. **Toutes les interventions sensibles intègrent un rollback en une commande via `--restore`**
   Les scripts qui touchent aux `Preferences` de Chrome, au démarrage GRUB/Plymouth ou à l'écran de connexion GDM embarquent tous une sauvegarde complète et une option `--restore`. Même après une mise à jour du noyau ou si vous souhaitez revenir au bureau par défaut, une seule commande remet le système dans son état initial sans laisser de trace.

---

## Sommaire des 8 articles de la série

Cette série comporte 8 articles, répartis en deux grands blocs — **« Socle bureau et cohérence visuelle de bout en bout »** et **« Suite terminal et outils de développement »** — conçus pour être suivis dans l'ordre, de l'installation fraîche jusqu'au poste de travail quotidien :

### Partie 1 · Socle bureau et cohérence visuelle de bout en bout (#1 à #5)

| # | Article | Couche adressée et principaux points techniques / pièges résolus | Statut |
| :-: | :--- | :--- | :-: |
| 01 | [Guide de configuration de l'environnement de bureau GNOME sous Ubuntu 22.04](/fr/2026/04/02/linux-tools/gnome-setup/) | **Socle système de base** : configuration initiale après installation — accélération des animations via `GNOME_SHELL_SLOWDOWN_FACTOR`, trois méthodes d'installation d'extensions avec `Extension Manager`, liste de 14 extensions utiles, habitudes de fenêtres `gsettings`, choix X11 vs Wayland et diagnostic mémoire | ✅ Publié |
| 02 | [Socle visuel du bureau, effet verre dépoli et dépannage des deux gestionnaires de fichiers](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | **Ossature visuelle du bureau** : `Fluent-round-Dark` + `Colloid-Dark` + `Bibata-Modern-Ice` + `Dash to Dock` + fond d'écran dynamique XML jour/nuit natif ; réglage inter-versions de `Blur my Shell` v47/v78 (dont `hacks-level=3`) ; analyse approfondie de **l'écart de transparence entre Nautilus et Nemo** (sensibilité à la casse de `WM_CLASS` + double semi-transparence X11 `Depth 24` vs `Depth 32`, validation quantitative RGB via `XGetImage`) | ✅ Publié |
| 03 | [Système de polices, liaison forte fontconfig, fcitx5 et dépannage des raccourcis clavier](/fr/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | **Typographie et saisie** : choix et calibrage confortable de `Inter` + `HarmonyOS Sans SC` + `Sarasa Term SC Nerd` ; contournement de **l'échec de `<alias>` causé par `64-language-selector-prefer.conf` sous Ubuntu** (`binding="strong"` + préservation des emojis en couleur) ; intégration de `fcitx5-rime` avec `macOS-dark` ; correction définitive de **`Ctrl+C` cassé dans la barre d'adresse Chrome** (désactivation de Preedit) et de **`Win+D` inopérant** ; synchronisation bimachine via `rsync` | ✅ Publié |
| 04 | [CLI terminal, harmonisation Qt5, VS Code/Cursor et intégration sombre de Chrome](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | **Écosystème applicatif** : déploiement sans `sudo` de la suite terminal moderne `eza` / `bat` / `btop` / `fastfetch` ; unification de Qt5 via `qt5ct` + `Fusion` + palette 21 couleurs + QSS arrondi (validé côte à côte avec `fastfetch`) ; synchronisation sans perte de `Catppuccin Mocha` et des ligatures dans VS Code & Cursor en préservant les commentaires ; script hors ligne `apply-chrome-theme.sh` (avec `--restore`) **évitant l'écrasement en mémoire par Chrome** | ✅ Publié |
| 05 | [Boucle complète de GRUB, Plymouth et GDM jusqu'à l'écran de verrouillage](/fr/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | **Démarrage et verrouillage** : thème GRUB `Tela` (éviter **l'échec de rendu d'un JPEG progressif de 11 Mo** grâce à une conversion Pillow en JPEG baseline assombri de `246 KB`) ; transition sombre minimaliste Plymouth `bgrt` ; **personnalisation non destructive de GDM** (recompilation `.gresource` + `update-alternatives` + isolation des permissions `gdm`) ; décorticage du piège `trap RETURN` avec variables locales sous Bash `set -euo pipefail` ; boucle fluide sur l'écran de verrouillage + **matrice globale de rollback et liste de contrôle complète sur deux machines** | ✅ Publié |

### Partie 2 · Suite terminal et outils de développement (#6 à #8)

| # | Article | Couche adressée et points d'ingénierie clés | Statut |
| :-: | :--- | :--- | :-: |
| 06 | [Guide d'installation et de configuration de vimplus sur Ubuntu](/fr/2026/04/01/linux-tools/vimplus-setup/) | **IDE C/C++ en terminal** : adaptation non intrusive de `vimplus`, remplacement de l'ancien YCM par `coc.nvim` + `clangd`, configuration complète complétion/navigation/survol/renommage et aperçu Markdown bimode navigateur `<F7>/<F8>` et terminal `glow` | ✅ Publié |
| 07 | [Sans migrer vers Neovim : transformer un Vim 9 + vimplus classique en éditeur moderne en verre dépoli sombre sans modification intrusive](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | **Esthétique et performances de l'éditeur terminal** : seulement 3 fichiers utilisateur modifiés pour obtenir un fond transparent par couches `Catppuccin Mocha`, des popups `coc.nvim` sombres opaques à coins arrondis, une barre Airline en pilules arrondies, des guides d'indentation natifs Vim 9 (`leadmultispace`), un démarrage à froid en ~130 ms et une protection anti-gel par buffer testée sur les deux machines (ouverture en 33,7 ms pour les fichiers >2 Mo) | ✅ Publié |
| 08 | [Harmonisation esthétique et productivité complète des outils de développement sous Ubuntu : guide pratique VS Code / Cursor / tmux / Git Delta / fzf / Typora](/fr/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | **Couche de finition des outils de développement full-stack** : peaufinage de VS Code & Cursor et alignement `clangd` sur les deux machines, barre d'état `tmux` native en pilules sans plugin avec couleurs vraies / soulignements ondulés / presse-papiers double canal, chaîne de productivité terminal `delta` / `fzf` / `fd` / `zoxide` / `bat` et harmonisation visuelle de Typora / Guake / gedit | ✅ Publié |
| 09 | [Vim 9 + vimplus : dépannage tmux, CoC, flou et démarrage](/fr/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/) | **Couche de dépannage rapide Vim 9** : contrôle des options de compilation, relais couleurs vraies 24 bits et soulignements ondulés sous `tmux`, transparence verre dépoli inactive et popups opaques, glyphes Airline cassés, erreurs `coc.nvim` + `clangd` et pollution globale sur gros fichiers | ✅ Publié |
| 10 | [Ubuntu Fcitx5 : dépannage Chrome, VS Code, Qt5 et Rime](/fr/2026/12/10/linux-tools/ubuntu-gnome/08-fcitx5-chinese-ime-troubleshooting-cheatsheet/) | **Couche de dépannage rapide IME** : diagnostic en 30 s (`fcitx5-diagnose` / `im-config`), conflit IBus, paquets GTK/Qt et lien symbolique pour Qt5 embarqué, adaptation X11/Wayland pour Chrome et VS Code, Preedit et redéploiement Rime | ✅ Publié |

---

## Conseils de lecture et de reproduction

- **Vous venez d'installer Ubuntu et souhaitez monter un poste de développement principal complet de zéro** : suivez l'ordre `#1 → #2 → #3 → #4 → #5` pour poser d'abord les extensions GNOME et le comportement des fenêtres, puis enchaîner sur le socle visuel, les polices/IME, l'écosystème applicatif et la boucle de démarrage/verrouillage, avant de tout vérifier point par point avec la liste de contrôle bimachine en fin d'article `#5`, puis de compléter avec `#6 vimplus`, `#7 Esthétique et performances Vim 9` et `#8 Harmonisation des outils de développement`.
- **Vous cherchez uniquement à corriger un bug précis** : inutile de tout dérouler depuis le début, rendez-vous directement à l'article correspondant à votre symptôme :
  - **Installation fraîche, choix des extensions, arbitrage X11/Wayland ou consommation mémoire GNOME élevée** → allez directement à [#1](/fr/2026/04/02/linux-tools/gnome-setup/) ;
  - **Opacité de verre dépoli incohérente entre Nautilus et Nemo, Nautilus sans aucun flou sous 22.04 ou artefacts dans la barre supérieure** → allez directement au dépannage de la casse `WM_CLASS`, de la profondeur de couleur X11 et de `hacks-level=3` dans [#2](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) ;
  - **Modification de `fonts.conf` avec `<alias>` qui retombe malgré tout sur `Noto Sans CJK SC`, emojis en couleur vides, `Ctrl+C` cassé dans Chrome ou `Win+D` inactif** → allez directement à [#3](/fr/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) ;
  - **Applications Qt5 toujours à fond blanc aveuglant ou fichier `Preferences` de Chrome réinitialisé au redémarrage** → allez directement à la palette `qt5ct` et au script hors ligne dans [#4](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) ;
  - **Écran noir dans GRUB après changement de fond d'écran HD, envie de personnaliser GDM sans risquer de tout casser lors des mises à jour système, ou erreur de variable non liée avec `trap RETURN` en Bash** → allez directement à [#5](/fr/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) ;
  - **Monter rapidement un environnement Vim C/C++ + Markdown sans compiler YCM** → allez directement à [#6](/fr/2026/04/01/linux-tools/vimplus-setup/) ;
  - **Sans migrer vers Neovim, transformer un Vim 9 + `vimplus` classique en éditeur verre dépoli sombre Catppuccin et éviter les blocages sur gros fichiers** → allez directement à [#7](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) ;
  - **Harmoniser d'un seul coup les finitions de VS Code / Cursor, une barre d'état `tmux` native en pilules sans plugin, la chaîne de productivité `git-delta` / `fzf` / `zoxide` ainsi que Typora / Guake / gedit** → allez directement à [#8](/fr/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/).

👉 Commencer par les bases : [Guide de configuration de l'environnement de bureau GNOME sous Ubuntu 22.04](/fr/2026/04/02/linux-tools/gnome-setup/) | Ou passer directement à la personnalisation complète : [Socle visuel du bureau, effet verre dépoli et dépannage des deux gestionnaires de fichiers](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)

---

## Reproduction en une commande et dépôt open source

L'ensemble des configurations de terminal, d'éditeurs, d'IDE, d'harmonisation du bureau et la liste allégée de logiciels couverts par cette série ont été regroupés dans un dépôt de migration modulaire sans aucune dépendance tierce (bibliothèque standard Python 3 uniquement), testé et validé sur **Ubuntu 22.04 (GNOME 42 / Python 3.10)** et **Ubuntu 24.04 (GNOME 46 / Python 3.12)** :

- Dépôt open source : **https://github.com/hippo0913/dotfiles**
- Prend en charge un menu interactif (`./run.py`), le profil CLI pur (`--profile cli`), le profil bureau complet (`--profile desktop`), le diagnostic en lecture seule (`--check`), l'aperçu sans écriture (`--dry-run`), les archives de ressources hors ligne (`--assets-tar`), ainsi que la sauvegarde horodatée automatique avec script de rollback en une commande (`restore.sh`).

```bash
git clone https://github.com/hippo0913/dotfiles.git ~/dotfiles
cd ~/dotfiles
./run.py --check                  # Diagnostic préalable en lecture seule
./run.py --dry-run --profile cli  # Prévisualiser les modifications sans rien écrire
./run.py                          # Menu interactif pour installer à la carte
```

---

*Historique des mises à jour : le 2026-12-04, ajout des solutions aux problèmes de contraste de gedit / Chrome sous thème GTK3 semi-transparent et publication du dépôt open source sans dépendance pour la reproduction en une commande (`hippo0913/dotfiles`) ; les 8 articles complets de la série ont tous été validés sur Ubuntu 22.04 et 24.04.*
