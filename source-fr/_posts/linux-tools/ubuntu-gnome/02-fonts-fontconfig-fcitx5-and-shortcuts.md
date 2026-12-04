---
title: "Système de polices, liaison forte fontconfig, fcitx5 et dépannage des raccourcis clavier"
date: 2026-12-03 18:20:00
updated: 2026-12-03 22:05:00
tags:
  - Environnement Linux
categories:
  - Outils Linux
series: ubuntu-gnome
series_index: 3
description: "Construire un système typographique Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd sous Ubuntu : résoudre définitivement l'échec d'<alias> dans fontconfig, calibrer les tailles de police, synchroniser deux machines via rsync, unifier le thème macOS-dark de fcitx5 et corriger Ctrl+C dans Chrome ainsi que le raccourci Win+D."
cover: /img/ubuntu-gnome/02-fonts-cover.webp
---

Dans l'article précédent, nous avons finalisé [le socle visuel du bureau en verre dépoli sombre et l'unification des gestionnaires de fichiers Nautilus / Nemo](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/). Pourtant, ce que l'on fixe réellement dix heures par jour, c'est **la qualité du texte et le confort de saisie**.

Dès que l'on reprend le rythme normal — coder intensément, parcourir de la documentation, basculer entre les fenêtres — quatre irritants majeurs viennent vite gâcher toute la finition du bureau :

1. **Rendu latin/CJK flou et terminal désaligné** : les polices de secours par défaut présentent des sauts de graisse disgracieux ; dans le terminal, les caractères CJK et latins ne respectent pas un alignement strict, si bien que les tableaux, arborescences et icônes de barre d'état se décalent ou se transforment en carrés vides ;
2. **`fonts.conf` ignoré malgré une configuration valide** : vous suivez un tutoriel classique et ajoutez des blocs `<alias>` dans `~/.config/fontconfig/fonts.conf`, mais `fc-match` continue obstinément de retomber sur `Noto Sans CJK SC` et `DejaVu Sans Mono` ;
3. **`Ctrl+C` muet dans la barre d'adresse de Chrome** : vous sélectionnez une URL, appuyez sur copier, et rien ne se passe alors que tout fonctionne dans les autres applications — jusqu'à découvrir que la méthode de saisie intercepte la touche ;
4. **`Win+D` inopérant pour afficher le bureau** : juste après avoir réglé les raccourcis ou installé l'IME, un réflexe `Win+D` pour dégager l'écran ne produit strictement aucun effet.

Cet article suit une progression méthodique — **choix des polices → liaison forte `fontconfig` → calibrage ergonomique des tailles → synchronisation bimachine `rsync` → harmonisation `fcitx5` → dépannage IME et raccourcis** — pour régler définitivement ces quatre points.

<!-- more -->

---

## 1. Architecture en trois polices et paramètres de rendu

### 1. Prévisualiser localement avant de trancher plutôt que d'installer à l'aveugle

Beaucoup d'utilisateurs qui ajustent leurs polices sous Linux installent une famille, modifient `gsettings`, relancent le terminal et le navigateur en boucle sans jamais réussir à comparer objectivement. Une démarche d'ingénierie bien plus efficace consiste à **placer d'abord les polices candidates dans `~/.local/share/fonts/` puis à ouvrir une page HTML locale de prévisualisation** affichant côte à côte sur le même écran :

- les titres d'interface, boutons et menus latéraux (lisibilité des différentes graisses et petites tailles) ;
- de longs paragraphes mixtes latin / CJK / chiffres (hauteur de ligne de base et homogénéité de densité visuelle) ;
- du code et des tableaux en terminal (rapport de largeur strict `2:1` entre CJK et latin, netteté des symboles et ligatures de programmation, rendu des icônes Nerd).

Après plusieurs itérations comparatives, la répartition finale du **système en trois polices** s'impose très nettement :

| Rôle | Police retenue | Fichiers / graisses installés | Atouts clés |
| :--- | :--- | :--- | :--- |
| **UI latin / chiffres** | `Inter` | Police variable `Inter[opsz,wght].ttf` + italique `Inter-Italic[opsz,wght].ttf` | Taille optique et graisses continues pensées pour l'écran ; netteté remarquable en HiDPI comme en 1080p |
| **UI CJK** | `HarmonyOS Sans SC` | `Light` / `Regular` / `Medium` / `Bold` (4 graisses) | Dessin équilibré et traits nets, transition très naturelle en graisse et hauteur d'œil avec `Inter` |
| **Terminal / Code** | `Sarasa Term SC Nerd` | Sarasa Term SC + jeu complet d'icônes Nerd | Alignement monospace strict `2:1` CJK/latin + ligatures de code + icônes terminal intégrées sans bricoler de fallback |

### 2. Répertoire d'installation et paramètres globaux de rendu

Toutes les polices utilisateur sont regroupées dans `~/.local/share/fonts/` (de préférence organisées par sous-répertoire : aucun besoin de `sudo`, et synchronisation ultérieure vers une autre machine simplifiée) :

```bash
mkdir -p ~/.local/share/fonts/{Inter,HarmonyOS-Sans-SC,Sarasa-Term-SC-Nerd}
# Après avoir placé les fichiers .ttf téléchargés dans les répertoires ci-dessus, vérifier leur présence
ls -lh ~/.local/share/fonts/Inter ~/.local/share/fonts/HarmonyOS-Sans-SC
```

Choisir de bonnes polices ne suffit pas : sous Linux, les textes flous, baveux, frangés de couleur ou pixelisés en bitmap proviennent presque toujours des **paramètres de rendu FreeType / fontconfig**. Voici le profil équilibré retenu entre piqué et douceur :

- `antialias=true` : active l'anticrénelage pour lisser les courbes et les obliques ;
- `hinting=true` + `hintstyle=hintslight` : aligne légèrement les glyphes sur la grille de pixels sans déformer les traits (`hintfull` rigidifie excessivement les caractères CJK) ;
- `rgba=rgb` + `lcdfilter=lcddefault` : active le rendu sous-pixel RGB standard et le filtre LCD pour gagner sensiblement en netteté sur écran LCD classique ;
- **Gestion différenciée d'`embeddedbitmap` selon l'attribut `color`** : désactive les bitmaps intégrés uniquement lorsque `color=false` (empêchant d'anciennes polices de basculer en bitmap grossier aux petites tailles), tout en conservant explicitement `embeddedbitmap=true` lorsque `color=true` afin de ne pas rendre invisibles les polices bitmap couleur comme `Noto Color Emoji`.

---

## 2. Piège bas niveau n° 2 : pourquoi `<alias>` dans `fonts.conf` reste sans effet sous Ubuntu ?

### 1. Symptôme : la configuration change, `fc-match` ne bouge pas

Après avoir installé vos trois familles de polices, vous suivez la recette habituelle en ajoutant `<alias><prefer>...</prefer></alias>` pour `sans-serif` et `monospace` dans `~/.config/fontconfig/fonts.conf`, puis vous relancez `fc-cache -fv`. Mais au moment de vérifier, c'est la douche froide :

```bash
fc-match sans-serif
# Bascule toujours vers Noto Sans CJK SC / DejaVu Sans

fc-match monospace
# Bascule toujours vers DejaVu Sans Mono
```

La syntaxe XML est pourtant valide, les permissions sont correctes et `fc-list` repère bien vos polices. Pourquoi rien ne s'applique ?

### 2. Cause racine : `/etc/fonts/conf.d/64-language-selector-prefer.conf` écrase les liaisons faibles

Le coupable est le fichier système `/etc/fonts/conf.d/64-language-selector-prefer.conf` fourni par Ubuntu (généré par le paquet `language-selector` pour fixer des polices par défaut selon la locale, notamment `zh-cn`).

Dans le moteur de règles de `fontconfig` :
- un bloc `<alias><prefer>` classique crée une **liaison faible (`binding="weak"`)** ;
- dès que la locale déclenche les préférences de langue système, `/etc/fonts/conf.d/64-language-selector-prefer.conf` insère `Noto Sans CJK SC`, `DejaVu Sans Mono` et consorts en tête de la file de correspondance, **supplantant directement la liaison faible définie par l'utilisateur**.

Le schéma suivant résume la chaîne de résolution et d'interception dans `fontconfig` :

{% mermaid %}
flowchart TD
    A["L'application demande une famille (sans-serif / Inter / monospace)"] --> B["fontconfig charge les règles système et utilisateur"]
    B --> C{"Quel type de liaison utilise la règle utilisateur ?"}
    C -->|"alias classique (liaison faible weak)"| D["Écrasée par /etc/fonts/conf.d/64-language-selector-prefer.conf"]
    D --> E["Repli sur Noto Sans CJK SC / DejaVu Sans Mono"]
    C -->|"match target=pattern + binding=strong"| F["Préfixage / ajout prioritaire en tête de file"]
    F --> G["sans-serif / system-ui -> Inter + HarmonyOS Sans SC"]
    F --> H["Inter -> ajout fort de HarmonyOS Sans SC pour le CJK"]
    F --> I["monospace -> Sarasa Term SC Nerd"]
{% endmermaid %}

### 3. Solution : trois blocs clés avec `<match target="pattern">` et `binding="strong"`

La méthode propre pour contourner la priorité de `language-selector` consiste à abandonner `<alias>` au profit de `<match target="pattern">` combiné à `binding="strong"`, articulé autour de trois règles :

1. **Ajouter un repli CJK fort derrière `Inter`** : lorsque GNOME Shell, Qt5 ou `fcitx5` demandent explicitement `Inter`, `mode="append" binding="strong"` place immédiatement `HarmonyOS Sans SC` à sa suite, garantissant `Inter` pour le latin/chiffres et `HarmonyOS Sans SC` pour les caractères CJK ;
2. **Prendre le contrôle global de `sans-serif` et `system-ui`** : `mode="prepend" binding="strong"` place `Inter` et `HarmonyOS Sans SC` tout en haut de la pile, couvrant ainsi les pages web et les applications GTK/Electron sans police explicite ;
3. **Prendre le contrôle global de `monospace`** : `mode="prepend" binding="strong"` impose `Sarasa Term SC Nerd` partout pour les terminaux, blocs de code et textes système à chasse fixe.

Voici le fichier `~/.config/fontconfig/fonts.conf` complet, validé sur nos deux environnements Ubuntu 22.04 et 24.04 (pensez à sauvegarder votre fichier existant avant modification) :

<details>
<summary>Afficher le fichier complet ~/.config/fontconfig/fonts.conf (rendu + protection Emoji + trois liaisons fortes)</summary>

```xml
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
<fontconfig>
  <!-- Réglage de l'anticrénelage et du rendu sous-pixel -->
  <match target="font">
    <edit name="antialias" mode="assign"><bool>true</bool></edit>
    <edit name="hinting" mode="assign"><bool>true</bool></edit>
    <edit name="hintstyle" mode="assign"><const>hintslight</const></edit>
    <edit name="rgba" mode="assign"><const>rgb</const></edit>
    <edit name="lcdfilter" mode="assign"><const>lcddefault</const></edit>
  </match>

  <!-- Désactiver les bitmaps intégrés uniquement pour les polices non colorées, en préservant les polices bitmap couleur comme Noto Color Emoji -->
  <match target="font">
    <test name="color" compare="eq"><bool>false</bool></test>
    <edit name="embeddedbitmap" mode="assign"><bool>false</bool></edit>
  </match>
  <match target="font">
    <test name="color" compare="eq"><bool>true</bool></test>
    <edit name="embeddedbitmap" mode="assign"><bool>true</bool></edit>
  </match>

  <!-- Quand une application demande Inter, basculer automatiquement en priorité sur HarmonyOS Sans SC pour le chinois -->
  <match target="pattern">
    <test name="family" qual="any"><string>Inter</string></test>
    <edit name="family" mode="append" binding="strong">
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- sans-serif global : la liaison strong remplace la règle par défaut d'Ubuntu language-selector -->
  <match target="pattern">
    <test name="family" qual="any"><string>sans-serif</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Inter</string>
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- Mappage global system-ui -->
  <match target="pattern">
    <test name="family" qual="any"><string>system-ui</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Inter</string>
      <string>HarmonyOS Sans SC</string>
    </edit>
  </match>

  <!-- monospace global : Sarasa Term SC Nerd (chasse fixe Sarasa + icônes Nerd + ratio CJK/latin 2:1) -->
  <match target="pattern">
    <test name="family" qual="any"><string>monospace</string></test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Sarasa Term SC Nerd</string>
    </edit>
  </match>
</fontconfig>
```

</details>

{% note info %}
**Pourquoi ne pas désactiver globalement `embeddedbitmap=false` pour toutes les polices ?** `Noto Color Emoji` est une police bitmap couleur pure (`outline: False, color: True`). Imposer `embeddedbitmap=false` sans distinction dans un `<match target="font">` global fait disparaître tous les emojis en couleur dans les barres de titre, le terminal et les applications GTK. Filtrer selon l'attribut `color` préserve automatiquement tous les emojis couleur.
{% endnote %}

### 4. Commandes de vérification sur machine réelle

Après avoir enregistré `~/.config/fontconfig/fonts.conf`, reconstruisez le cache puis contrôlez chaque chaîne avec quatre commandes `fc-match` :

```bash
fc-cache -fv

# 1. Vérifier la police principale sans-serif globale et le repli chinois
fc-match -s sans-serif | head -n 6

# 2. Vérifier la police principale monospace globale
fc-match -s monospace | head -n 6

# 3. Vérifier la chaîne de repli lorsque Inter est demandé explicitement avec une balise de langue chinoise
fc-match -s "Inter:lang=zh-cn" | head -n 5

# 4. Vérifier que Noto Color Emoji n'est pas affecté par la règle bitmap (color et embeddedbitmap doivent tous deux valoir True)
fc-match -v "Noto Color Emoji" | grep -E 'color:|embeddedbitmap:'
```

Les critères de validation sont sans ambiguïté :
- `sans-serif` résout `Inter` en première position et `HarmonyOS Sans SC` en repli CJK ;
- `monospace` résout directement `Sarasa Term SC Nerd` en première position ;
- `Inter:lang=zh-cn` enchaîne immédiatement sur `HarmonyOS Sans SC` après `Inter`, sans être détourné par `Noto Sans CJK SC` ;
- `Noto Color Emoji` retourne `color: True` et `embeddedbitmap: True`, garantissant le rendu intact des emojis couleur dans le terminal, les barres de titre et les applications GTK.

![Capture terminal réelle vérifiant les trois liaisons fortes avec fc-match -s](/img/ubuntu-gnome/02-fc-match-verification.webp)

---

## 3. Calibrage ergonomique des tailles : ne copiez pas les réglages des autres à l'aveugle

Même avec d'excellentes polices, **des tailles mal calibrées restent fatigantes à la longue**. Je m'y suis moi-même brûlé les doigts lors du premier jet :

- **Première configuration testée** : par habitude, j'avais réglé l'UI GNOME sur `Inter 10` et Terminator sur `Sarasa Term SC Nerd 11`.
- **Écueil réel n° 1 (onglets Chrome trop petits)** : sous Ubuntu GNOME, les titres d'onglets, la barre de favoris et les menus contextuels de Chrome héritent directement de la clé système `org.gnome.desktop.interface font-name`. `Inter 10` reste tout juste lisible dans les paramètres GNOME, mais dans une barre d'onglets Chrome chargée, la lecture devient pénible au bout d'une demi-heure.
- **Écueil réel n° 2 (glyphes terminal étroits et visuellement réduits)** : pour respecter rigoureusement la règle `2:1` (« 1 caractère CJK = 2 caractères latins »), `Sarasa Term SC Nerd` adopte des caractères latins plus étroits et élancés que les polices monospace classiques. À taille nominale `11pt`, son encombrement visuel dans Terminator paraît nettement plus petit.

Après plusieurs jours de développement intensif et d'ajustements progressifs, voici le **tableau final des tailles de confort** :

| Zone / Clé de configuration | Valeur initiale problématique | Valeur de confort finale | Raison de l'ajustement |
| :--- | :--- | :--- | :--- |
| Interface système GNOME (`font-name`) | `Inter 10` | **`Inter 11`** | Équilibre idéal entre barre supérieure, menus et onglets Chrome |
| Police de documents GNOME (`document-font-name`) | `Inter 11` | **`Inter 12`** | Lecture plus détendue pour les aides et textes longs |
| Police monospace système (`monospace-font-name`) | `Sarasa Term SC Nerd 11` | **`Sarasa Term SC Nerd 13`** | Compense les proportions étroites et élancées du ratio `2:1` de `Sarasa` |
| Barre de titre des fenêtres (`titlebar-font`) | `Inter Bold 10` | **`Inter Semi-Bold 11`** | `Semi-Bold` apporte de la hiérarchie sans l'empâtement de `Bold` |
| Corps Terminator (`font`) | `Sarasa Term SC Nerd 11` | **`Sarasa Term SC Nerd 14`** | Taille optimale pour lire des journaux (logs) et travailler en panneaux scindés |
| Barre de titre Terminator (`title_font`) | Défaut système | **`Inter Semi-Bold 10`** | Barre de titre compacte et discrète |

### Appliquer d'un bloc les polices et le rendu GNOME

```bash
gsettings set org.gnome.desktop.interface font-name 'Inter 11'
gsettings set org.gnome.desktop.interface document-font-name 'Inter 12'
gsettings set org.gnome.desktop.interface monospace-font-name 'Sarasa Term SC Nerd 13'
gsettings set org.gnome.desktop.wm.preferences titlebar-font 'Inter Semi-Bold 11'
gsettings set org.gnome.desktop.interface font-antialiasing 'rgba'
gsettings set org.gnome.desktop.interface font-hinting 'slight'
```

### Extrait de configuration des polices Terminator

Ouvrez `~/.config/terminator/config` et mettez simplement à jour les quatre lignes de police sous `[profiles]` → `[[default]]` (sans toucher aux couleurs ni à la transparence) :

```ini
[profiles]
  [[default]]
    use_system_font = False
    font = Sarasa Term SC Nerd 14
    title_use_system_font = False
    title_font = Inter Semi-Bold 10
```

![Capture réelle sous Terminator : alignement strict 2:1 latin/CJK avec Sarasa Term SC Nerd, ligatures de programmation et icônes Nerd d'eza](/img/ubuntu-gnome/02-font-preview-and-terminal-2to1.webp)

---

## 4. Synchronisation rapide sur le réseau local entre deux machines (Ubuntu 22.04 → 24.04)

Si, comme moi, vous maintenez un poste principal (Ubuntu 22.04) et une machine de développement secondaire (Ubuntu 24.04), inutile de retélécharger et décompresser manuellement toutes les archives de polices et d'icônes sur la seconde machine. Une synchronisation incrémentale via `rsync` sur le réseau local aligne toutes les ressources visuelles en quelques secondes.

Remplacez `<user>@<ubuntu-2404-host>` par le nom d'utilisateur SSH et l'hôte réels de votre machine cible :

```bash
# 1. S'assurer que les répertoires correspondants existent sur la machine cible
ssh <user>@<ubuntu-2404-host> "mkdir -p ~/.local/share/fonts ~/.local/share/icons ~/.config/fontconfig"

# 2. Synchroniser les polices utilisateur, le jeu d'icônes Colloid et les règles fontconfig
rsync -avz --delete ~/.local/share/fonts/ <user>@<ubuntu-2404-host>:~/.local/share/fonts/
rsync -avz --delete ~/.local/share/icons/Colloid* <user>@<ubuntu-2404-host>:~/.local/share/icons/
rsync -avz ~/.config/fontconfig/fonts.conf <user>@<ubuntu-2404-host>:~/.config/fontconfig/fonts.conf
```

Une fois le transfert terminé, reconstruisez les caches de polices et d'icônes sur la machine distante puis effectuez la double vérification `fc-match` + `gsettings` :

```bash
ssh <user>@<ubuntu-2404-host> '
  fc-cache -fv
  for d in ~/.local/share/icons/Colloid*; do
    [ -f "$d/index.theme" ] && gtk-update-icon-cache -f -t "$d"
  done

  # Synchroniser les réglages de police et de taille GNOME
  gsettings set org.gnome.desktop.interface font-name "Inter 11"
  gsettings set org.gnome.desktop.interface document-font-name "Inter 12"
  gsettings set org.gnome.desktop.interface monospace-font-name "Sarasa Term SC Nerd 13"
  gsettings set org.gnome.desktop.wm.preferences titlebar-font "Inter Semi-Bold 11"
  gsettings set org.gnome.desktop.interface font-antialiasing "rgba"
  gsettings set org.gnome.desktop.interface font-hinting "slight"

  # Double validation
  echo "=== fc-match ==="
  fc-match -s sans-serif | head -n 4
  fc-match -s monospace | head -n 3
  echo "=== gsettings ==="
  gsettings get org.gnome.desktop.interface font-name
  gsettings get org.gnome.desktop.interface monospace-font-name
'
```

{% note info %}
Cette synchronisation `rsync` n'opère que dans les répertoires utilisateur (`~/.local/share/` et `~/.config/`), sans aucune dépendance à la version du gestionnaire de paquets : elle fonctionne donc de manière totalement transparente entre Ubuntu 22.04 et 24.04.
{% endnote %}

---

## 5. Harmonisation du thème et des polices de `fcitx5` + `fcitx5-rime`

Une fois le bureau, la barre supérieure, les gestionnaires de fichiers et le terminal habillés de verre dépoli sombre et d'`Inter` / `HarmonyOS Sans SC`, voir apparaître dès la saisie CJK une barre de candidats gris clair anguleuse — ou un thème référençant la police `SF Pro` inexistante sous Linux, provoquant un repli bancal — brise aussitôt la cohérence.

Ma pile de saisie principale repose sur **`fcitx5` + `fcitx5-rime`**, dont toute la configuration tient dans trois fichiers sous `~/.config/fcitx5/`.

### 1. Liste des méthodes de saisie (`~/.config/fcitx5/profile`)

Restons minimalistes : uniquement le clavier américain (`keyboard-us`) et `rime`, sans empiler de moteurs superflus :

```ini
[Groups/0]
# Group Name
Name=Default
# Layout
Default Layout=us
# Default Input Method
DefaultIM=rime

[Groups/0/Items/0]
# Name
Name=keyboard-us
Layout=

[Groups/0/Items/1]
# Name
Name=rime
Layout=

[GroupOrder]
0=Default
```

### 2. Comportement central et raccourcis (`~/.config/fcitx5/config`)

Quatre paramètres traduisent des habitudes d'ingénierie particulièrement confortables au quotidien :

- `TriggerKeys` lié à `Control+space` : réflexe éprouvé et totalement isolé des raccourcis de fenêtres GNOME basés sur `Super` ;
- `ActiveByDefault=False` : chaque nouveau terminal, éditeur ou champ de recherche s'ouvre en mode latin par défaut afin d'éviter de taper du CJK par erreur dans une commande ;
- `ShareInputState=No` : chaque fenêtre conserve son propre état de saisie — quitter une messagerie en CJK pour revenir dans le terminal laisse le terminal en anglais ;
- `PreeditEnabledByDefault=False` : désactive la pré-édition en ligne (la section suivante détaille pourquoi ce paramètre sauve `Ctrl+C` dans Chrome).

```ini
[Hotkey]
EnumerateWithTriggerKeys=True
EnumerateSkipFirst=False

[Hotkey/TriggerKeys]
0=Control+space

[Hotkey/EnumerateGroupForwardKeys]
0=Super+space

[Hotkey/EnumerateGroupBackwardKeys]
0=Shift+Super+space

[Hotkey/PrevPage]
0=Up
1=minus

[Hotkey/NextPage]
0=Down
1=equal

[Hotkey/PrevCandidate]
0=Shift+Tab

[Hotkey/NextCandidate]
0=Tab

[Hotkey/TogglePreedit]
0=Control+Alt+P

[Behavior]
ActiveByDefault=False
ShareInputState=No
PreeditEnabledByDefault=False
ShowInputMethodInformation=True
showInputMethodInformationWhenFocusIn=False
CompactInputMethodInformation=True
ShowFirstInputMethodInformation=True
DefaultPageSize=9
PreloadInputMethod=True
```

### 3. Apparence et polices unifiées (`~/.config/fcitx5/conf/classicui.conf`)

Le thème sombre retenu est `macOS-dark` (placé dans `~/.local/share/fcitx5/themes/` puis référencé directement), avec une liste de candidats horizontale et `PerScreenDPI=True` pour s'adapter proprement au multi-écrans.

Un détail souvent oublié : beaucoup de thèmes inspirés de macOS conseillent `SF Pro`, introuvable sous Linux et source de replis erratiques. Remplaçons-la directement par **`Inter 11` / `Inter 10` / `Inter Semi-Bold 10`** : grâce à la liaison forte `Inter` → `HarmonyOS Sans SC` définie plus haut dans `fonts.conf`, les numéros et la saisie pinyin utilisent naturellement `Inter` tandis que les candidats CJK basculent sur `HarmonyOS Sans SC`, en parfaite continuité avec le reste de l'interface :

```ini
Vertical Candidate List=False
PerScreenDPI=True
WheelForPaging=True
Font="Inter 11"
MenuFont="Inter 10"
TrayFont="Inter Semi-Bold 10"
TrayOutlineColor=#000000
TrayTextColor=#ffffff
PreferTextIcon=False
ShowLayoutNameInIcon=True
UseInputMethodLangaugeToDisplayText=True
Theme=macOS-dark
ForceWaylandDPI=0
```

Inutile de fermer votre session : rechargez simplement `fcitx5` à chaud pour voir la nouvelle barre de candidats :

```bash
fcitx5-remote -r
```

![Barre de candidats horizontale fcitx5 macOS-dark harmonisée avec les polices Inter + HarmonyOS Sans SC](/img/ubuntu-gnome/02-fcitx5-macos-dark.webp)

---

## 6. Pièges fréquents n° 3 et 4 : conflits d'IME et de raccourcis clavier

Une fois les polices et l'habillage de l'IME en place, profitons-en pour éliminer ces deux bugs silencieux mais exaspérants au quotidien.

### Piège n° 3 : `Ctrl+C` ne copie plus dans la barre d'adresse de Chrome

- **Symptôme** : dans la barre d'adresse (Omnibox) de Chrome, vous faites `Ctrl+L` pour sélectionner l'URL puis `Ctrl+C`, mais un `Ctrl+V` dans le terminal ou un éditeur colle toujours l'ancien contenu du presse-papiers. Parfois il faut appuyer deux ou trois fois de suite, alors que le problème disparaît en passant en saisie latine pure ou dans d'autres logiciels.
- **Cause racine** : `fcitx5` active par défaut la **pré-édition en ligne (*Preedit*)**, qui affiche le texte pinyin en cours de composition directement dans le champ de l'application cible. Or la barre d'adresse de Chrome / Chromium possède son propre moteur d'autocomplétion et de surbrillance de sélection : lorsque le protocole Preedit est actif, une condition de concurrence survient sur les événements de focus et de sélection, et la combinaison `Ctrl+C` est absorbée par le frontal IME avant d'atteindre l'action de copie du navigateur.
- **Solution** : désactivez la pré-édition par défaut dans la section `[Behavior]` de `~/.config/fcitx5/config` (tout en conservant `TogglePreedit=Control+Alt+P` en cas de besoin ponctuel) :

```ini
[Behavior]
PreeditEnabledByDefault=False
```

Rechargez la configuration ; si Chrome était déjà ouvert avant la modification, redémarrez complètement le démon `fcitx5` afin de forcer une nouvelle négociation avec le client IM :

```bash
fcitx5-remote -r
# Si une fenêtre Chrome déjà ouverte conserve l'ancien état, exécuter la ligne ci-dessous pour redémarrer fcitx5 :
fcitx5 -dr
```

- **Vérification** : revenez dans la barre d'adresse de Chrome, sélectionnez une URL complète et enchaînez 5 tests `Ctrl+L` → `Ctrl+C` → coller ; basculez ensuite en mode CJK via `Control+space` pour confirmer que la fenêtre de candidats s'affiche normalement sous le curseur (le pinyin apparaît en haut du popup plutôt qu'à l'intérieur de la barre d'adresse) et que `Ctrl+C` ne rate plus aucune frappe.

### Piège n° 4 : `Win+D` (`Super+d`) n'affiche plus le bureau

- **Symptôme** : en venant de Windows / macOS, ou juste après avoir ajusté la méthode de saisie et les raccourcis de fenêtres, appuyer sur `Win+D` pour tout réduire instantanément ne déclenche aucune réaction.
- **Cause racine** : sous GNOME, l'action d'affichage du bureau est pilotée par la clé `show-desktop` sous `org.gnome.desktop.wm.keybindings`. Par défaut, Ubuntu peut ne lier que `<Primary><Alt>d` (`Ctrl+Alt+D`), ou `<Super>d` peut avoir disparu / entrer en conflit après une modification de raccourcis.
- **Solution** : inspectez d'abord la valeur courante, puis inscrivez ensemble `<Super>d`, `<Primary><Alt>d` et `<Primary><Super>d` :

```bash
# Afficher les raccourcis actuels
gsettings get org.gnome.desktop.wm.keybindings show-desktop

# Ajouter en une fois Win+D et les raccourcis alternatifs courants
gsettings set org.gnome.desktop.wm.keybindings show-desktop "['<Super>d', '<Primary><Alt>d', '<Primary><Super>d']"
```

La séparation avec le raccourci `TriggerKeys=Control+space` de `fcitx5` est parfaitement propre :
- **Basculer la méthode de saisie** : `Ctrl+Space` ;
- **Afficher / restaurer le bureau** : `Win+D` (`Super+d`) ;
- Aucune collision de touches, zéro erreur à l'aveugle.

- **Vérification** : relancez `gsettings get org.gnome.desktop.wm.keybindings show-desktop` pour vérifier la présence de `'<Super>d'`, puis appuyez deux fois sur `Win+D` pour confirmer que toutes les fenêtres s'escamotent puis réapparaissent à l'identique.

---

## 7. Rollback de cet article et aperçu de la suite

Fidèle au principe de réversibilité totale de la série, l'ensemble des changements de cet article reste confiné au répertoire utilisateur et se révoque en quelques secondes :

```bash
# 1. Annuler la liaison forte fontconfig (ou restaurer depuis le fichier de sauvegarde)
mv ~/.config/fontconfig/fonts.conf ~/.config/fontconfig/fonts.conf.bak
fc-cache -fv

# 2. Réinitialiser les polices GNOME, le rendu et le raccourci Afficher le bureau aux valeurs par défaut de la distribution
gsettings reset org.gnome.desktop.interface font-name
gsettings reset org.gnome.desktop.interface document-font-name
gsettings reset org.gnome.desktop.interface monospace-font-name
gsettings reset org.gnome.desktop.wm.preferences titlebar-font
gsettings reset org.gnome.desktop.interface font-antialiasing
gsettings reset org.gnome.desktop.interface font-hinting
gsettings reset org.gnome.desktop.wm.keybindings show-desktop

# 3. Restaurer la configuration fcitx5 (à condition d'avoir sauvegardé le répertoire selon le guide 1 avant modification)
# cp -a ~/.local/share/desktop-theme-backup-<timestamp>/fcitx5/* ~/.config/fcitx5/
# fcitx5-remote -r
```

Une fois le rendu typographique, l'IME et les raccourcis essentiels stabilisés, le confort d'écriture quotidien est solidement acquis. En revanche, dès que vous lancez `ls` / `cat` / un moniteur système dans le terminal, ou que vous ouvrez une application Qt5, VS Code / Cursor ou Chrome, chaque écosystème continue d'afficher sa propre charte graphique.

Dans le prochain article, nous unifions toute la couche applicative : **[CLI terminal, harmonisation Qt5, VS Code/Cursor et intégration sombre de Chrome](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/)**, afin d'aligner outils CLI, Qt5, éditeurs et navigateur dans un même langage visuel.

---

## Navigation de la série

| N° | Article | Contenu clé |
| :-: | :--- | :--- |
| `#0` | [Configuration Poste Ubuntu — Sommaire](/fr/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Architecture complète, ligne de base bimachine et parcours de lecture |
| `#1` | [Guide de configuration de l'environnement de bureau GNOME sous Ubuntu 22.04](/fr/2026/04/02/linux-tools/gnome-setup/) | Premiers pas : extensions GNOME, gestion des fenêtres et choix X11/Wayland |
| `#2` | [Bureau Ubuntu GNOME en verre dépoli sombre et unification de la transparence Nautilus / Nemo (22.04 / 24.04)](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Thème Fluent, fond d'écran dynamique XML, calibrage inter-versions de Blur my Shell et profondeur de couleur X11 |
| **`#3` (article actuel)** | **Système de polices, liaison forte fontconfig, fcitx5 et dépannage des raccourcis clavier** | **Système en 3 polices, `binding="strong"`, calibrage des tailles, sync bimachine, `fcitx5` et correctifs Chrome / `Win+D`** |
| `#4` | [CLI terminal, harmonisation Qt5, VS Code/Cursor et intégration sombre de Chrome](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | `eza`/`bat`/`btop`/`fastfetch`, palette `qt5ct` 21 couleurs, éditeurs et script automatisé pour Chrome |
| `#5` | [Boucle complète de GRUB, Plymouth et GDM jusqu'à l'écran de verrouillage](/fr/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | JPEG baseline 1080p pour GRUB, GDM non destructif via `update-alternatives`, écran de verrouillage et matrice globale de rollback |
| `#6` | [Guide d'installation et de configuration de vimplus sur Ubuntu](/fr/2026/04/01/linux-tools/vimplus-setup/) | Suite de développement terminal : vimplus + coc.nvim + clangd et aperçu Markdown |
| `#7` | [Sans migrer vers Neovim : transformer un Vim 9 + vimplus classique en éditeur moderne en verre dépoli sombre sans modification intrusive](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Fond transparent Catppuccin Mocha, popups opaques arrondis, barre d'état en pilules et protection anti-gel sur gros fichiers |
| `#8` | [Harmonisation esthétique et productivité complète des outils de développement sous Ubuntu : guide pratique VS Code / Cursor / tmux / Git Delta / fzf / Typora](/fr/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Finitions VS Code/Cursor, barre d'état tmux native en pilules sans plugin, chaîne de productivité delta/fzf/fd/zoxide et harmonisation Typora/Guake/gedit |
