---
title: "Bureau Ubuntu GNOME en verre dépoli sombre et unification de la transparence Nautilus / Nemo (22.04 / 24.04)"
date: 2026-12-03 18:10:00
updated: 2026-12-03 22:05:00
tags:
  - Environnement Linux
categories:
  - Outils Linux
series: ubuntu-gnome
series_index: 2
description: "Tests réels sur Ubuntu 22.04 et 24.04 : mise en place du socle Fluent-round-Dark + Colloid-Dark + fond d'écran dynamique XML jour/nuit natif + Blur my Shell, puis analyse approfondie et correction quantitative de l'écart de transparence entre Nautilus (simple volet) et Nemo (double volet)."
cover: /img/ubuntu-gnome/01-blur-cover.webp
---

> hippo : J'avais déjà publié un guide d'introduction, [Guide de configuration de l'environnement de bureau GNOME sous Ubuntu 22.04](/fr/2026/04/02/linux-tools/gnome-setup/), pour mettre en place Extension Manager, User Themes et les réglages `gsettings` courants. Mais à l'usage quotidien, ce bureau gris-bleu par défaut finissait par manquer de cohérence visuelle — j'ai donc embarqué mon poste principal et ma machine de développement secondaire dans une refonte complète de bout en bout autour d'une esthétique **verre dépoli sombre (Dark Frosted Glass) + transition chaud/froid d'une île au coucher du soleil**.

Cet article est le **2e** volet de la série consacrée au montage de poste de travail (et le 1er volet avancé de bout en bout). On commence par poser des fondations visuelles solides : mécanisme de sauvegarde et de restauration en une commande, trio GTK / Shell / icônes / curseur et Dock flottant, fond d'écran dynamique jour/nuit en XML natif GNOME sans processus en arrière-plan, réglage inter-versions de `Blur my Shell`, puis investigation bas niveau et résolution quantitative d'un défaut particulièrement agaçant — **une transparence de verre dépoli manifestement incohérente lorsqu'on ouvre côte à côte Nautilus (simple volet) et Nemo (double volet)**.

Voici d'abord les deux environnements réels utilisés pour tous les tests (toutes les différences de configuration dans la suite s'appuient sur ces deux bases de référence) :

| Dimension | Machine principale (Env. A) | Machine secondaire (Env. B) |
| :--- | :--- | :--- |
| Système d'exploitation | Ubuntu 22.04.5 LTS (Jammy Jellyfish) | Ubuntu 24.04.5 LTS |
| Session de bureau | GNOME Shell 42.9 (X11 / Mutter) | GNOME Shell 46.0 (X11) |
| Extension de flou | Blur my Shell v47 | Blur my Shell v78 |
| Gestionnaires de fichiers | Nautilus 42 (GTK3) + Nemo | Nautilus 46 (GTK4 / libadwaita) + Nemo |
| Terminal principal | Terminator 2.1.1 | Terminator 2.1.3 |

La ligne directrice esthétique reste très simple : **mer calme aux tons chauds le jour, île crépusculaire bleu-violet la nuit** ; la barre supérieure, le Dock, les gestionnaires de fichiers et les terminaux s'unifient dans un verre dépoli gris anthracite sombre, tandis que le navigateur et les zones de contenu conservent un fond parfaitement opaque afin de concilier esthétique et confort de lecture lors de longues sessions de développement.

<!-- more -->

---

## 1. Prévoir une porte de sortie avant d'agir : instantané en une commande et `restore.sh`

Le principal piège lorsqu'on personnalise un bureau GNOME est d'altérer un CSS GTK ou une clé `dconf` en cours de route sans pouvoir retrouver l'état d'origine. Notre règle d'ingénierie est intangible : **avant la moindre modification de configuration, on enregistre un instantané sur disque accompagné de son propre script exécutable `restore.sh`**.

Le script ci-dessous exporte l'intégralité de l'arborescence `dconf` sous `/org/gnome/` ainsi que `~/.config/gtk-3.0`, `~/.config/gtk-4.0` et `~/.config/terminator/config` dans `~/.local/share/desktop-theme-backup-<timestamp>/` (avec `cp -a` afin de préserver les liens symboliques courants dans `gtk-4.0` sous Ubuntu 24.04), puis génère automatiquement un `restore.sh` sans aucun chemin codé en dur :

```bash
#!/usr/bin/env bash
set -euo pipefail

BDIR="$HOME/.local/share/desktop-theme-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BDIR"

dconf dump /org/gnome/ > "$BDIR/gnome.dconf"
[ -e "$HOME/.config/gtk-3.0" ] && cp -a "$HOME/.config/gtk-3.0" "$BDIR/gtk-3.0"
[ -e "$HOME/.config/gtk-4.0" ] && cp -a "$HOME/.config/gtk-4.0" "$BDIR/gtk-4.0"
[ -f "$HOME/.config/terminator/config" ] && mkdir -p "$BDIR/terminator" && cp -a "$HOME/.config/terminator/config" "$BDIR/terminator/config"

cat > "$BDIR/restore.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
BDIR="$(cd "$(dirname "$0")" && pwd)"

dconf load /org/gnome/ < "$BDIR/gnome.dconf"
for dir in gtk-3.0 gtk-4.0; do
  if [ -e "$BDIR/$dir" ]; then
    rm -rf "$HOME/.config/$dir"
    cp -a "$BDIR/$dir" "$HOME/.config/$dir"
  fi
done
if [ -f "$BDIR/terminator/config" ]; then
  mkdir -p "$HOME/.config/terminator"
  cp -a "$BDIR/terminator/config" "$HOME/.config/terminator/config"
fi
echo "Configuration GNOME / GTK / Terminator restaurée depuis $BDIR ; il est conseillé d'exécuter nautilus -q ou de vous reconnecter."
EOF

chmod +x "$BDIR/restore.sh"
echo "Instantané terminé : $BDIR"
```

Enregistrez ce script sous le nom `backup-desktop.sh` et exécutez-le une première fois : vous disposez désormais d'un filet de sécurité pour revenir en arrière à tout moment.

---

## 2. Trio d'apparence de base et Dock flottant

L'article précédent, [Guide de configuration de l'environnement de bureau GNOME sous Ubuntu 22.04](/fr/2026/04/02/linux-tools/gnome-setup/), expliquait déjà comment activer **User Themes** et **Dash to Dock** via Extension Manager. Passons directement au trio d'apparence sombre retenu en production (installé exclusivement dans le répertoire utilisateur afin de ne jamais polluer `/usr/share`) :

### 2.1 Installer le trio d'apparence

**1. Thème GTK / GNOME Shell : `Fluent-round-Dark`**

Issu du dépôt `vinceliuice/Fluent-gtk-theme`, ses coins arrondis et ses fins liserés lumineux offrent une excellente base pour un rendu en verre dépoli sombre :

```bash
git clone --depth=1 https://github.com/vinceliuice/Fluent-gtk-theme.git /tmp/Fluent-gtk-theme
cd /tmp/Fluent-gtk-theme
# Ubuntu 22.04 : installer le thème sombre aux coins arrondis dans ~/.themes/
./install.sh -c dark --tweaks round
# Ubuntu 24.04 : ajouter l'option -l pour synchroniser également GTK4 / libadwaita
```

**2. Thème d'icônes : `Colloid-Dark` (dossiers bleu ciel classiques par défaut)**

Issu de `vinceliuice/Colloid-icon-theme`, l'option `-t default` conserve volontairement les dossiers bleu ciel classiques : ils ressortent parfaitement sur les fenêtres dépolies gris anthracite tout en faisant écho aux accents bleu ciel du terminal et de Qt5 dans la suite de la série :

```bash
git clone --depth=1 https://github.com/vinceliuice/Colloid-icon-theme.git /tmp/Colloid-icon-theme
cd /tmp/Colloid-icon-theme
./install.sh -t default
```

**3. Thème de curseur : `Bibata-Modern-Ice` (32 px)**

Téléchargez `Bibata-Modern-Ice.tar.xz` depuis les Releases de `ful1e5/Bibata_Cursor` et extrayez-le dans `~/.icons/` (ou `~/.local/share/icons/`). Sa bordure blanche aux reflets bleu glacier reste très lisible sur les fonds d'écran sombres comme dans un éditeur de code foncé, et `cursor-size=32` offre un équilibre visuel idéal.

### 2.2 Appliquer les thèmes et affiner Dash to Dock

Une fois les trois composants installés, appliquez d'un seul bloc le thème sombre, les icônes, le curseur et la configuration du Dock flottant avec `gsettings` :

```bash
# Activer la préférence sombre et le trio de thèmes
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'
gsettings set org.gnome.desktop.interface gtk-theme 'Fluent-round-Dark'
gsettings set org.gnome.desktop.interface icon-theme 'Colloid-Dark'
gsettings set org.gnome.desktop.interface cursor-theme 'Bibata-Modern-Ice'
gsettings set org.gnome.desktop.interface cursor-size 32

# Activer User Themes et appliquer le thème Shell
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name 'Fluent-round-Dark'

# Paramètres de la capsule flottante gris froid semi-transparente pour Dash to Dock
DOCK="org.gnome.shell.extensions.dash-to-dock"
gsettings set $DOCK dock-position 'BOTTOM'
gsettings set $DOCK extend-height false
gsettings set $DOCK dash-max-icon-size 36
gsettings set $DOCK running-indicator-style 'DOTS'
gsettings set $DOCK transparency-mode 'FIXED'
gsettings set $DOCK custom-background-color true
gsettings set $DOCK background-color '#141720'
gsettings set $DOCK background-opacity 0.25
```

Trois choix méritent d'être soulignés :
- `transparency-mode='FIXED'` : le mode de transparence dynamique par défaut rend brusquement le Dock opaque dès qu'une fenêtre est maximisée, ce qui casse la continuité visuelle ; verrouiller une semi-transparence fixe combinée ensuite à `Blur my Shell` donne un résultat beaucoup plus stable.
- `background-color='#141720'` + `background-opacity=0.25` : une légère teinte gris-bleu froid plutôt que du noir pur, qui s'accorde avec la palette nocturne de l'île sans écraser le fond d'écran sous-jacent.
- `extend-height=false` + `dash-max-icon-size=36` + `running-indicator-style='DOTS'` : une capsule flottante centrée en bas avec des indicateurs minimalistes en points, libérant davantage d'espace vertical pour le code.

![Rendu réel de Fluent-round-Dark associé aux dossiers bleu ciel classiques de Colloid-Dark](/img/ubuntu-gnome/01-colloid-dark-folders.webp)

---

## 3. Fond d'écran dynamique jour/nuit XML natif GNOME (zéro processus en arrière-plan, zéro CPU)

Beaucoup installent un démon tiers ou une tâche `cron` pour faire évoluer le fond d'écran entre le jour et la nuit. En réalité, la couche `gnome-desktop` de GNOME prend nativement en charge les **fonds d'écran chronologiques au format XML** : le compositeur du bureau planifie directement les images fixes et les transitions progressives selon l'horloge système, avec **zéro processus résident en arrière-plan et zéro consommation CPU supplémentaire**.

Placez deux fonds d'écran chaud/froid de la même scène dans `~/Pictures/Wallpapers/Sunset/` :
- `sunset-calm-sea.jpg` : mer calme aux teintes chaudes pour la journée ;
- `twilight-island-sea.jpg` : île crépusculaire bleu-violet pour la nuit.

Créez ensuite `~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml` dans le même répertoire :

```xml
<background>
  <starttime>
    <year>2026</year>
    <month>01</month>
    <day>01</day>
    <hour>06</hour>
    <minute>00</minute>
    <second>00</second>
  </starttime>

  <!-- 06:00 - 17:30 : mer calme aux tons chauds de jour (11.5h = 41400s) -->
  <static>
    <duration>41400.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</file>
  </static>

  <!-- 17:30 - 18:30 : transition douce au coucher du soleil (1h = 3600s) -->
  <transition type="overlay">
    <duration>3600.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</to>
  </transition>

  <!-- 18:30 - 05:30 : île nocturne aux tons bleu-violet (11h = 39600s) -->
  <static>
    <duration>39600.0</duration>
    <file>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</file>
  </static>

  <!-- 05:30 - 06:00 : transition de l'aube vers le jour (0.5h = 1800s) -->
  <transition type="overlay">
    <duration>1800.0</duration>
    <from>/home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg</from>
    <to>/home/<user>/Pictures/Wallpapers/Sunset/sunset-calm-sea.jpg</to>
  </transition>
</background>
```

{% note warning %}
**Piège à éviter** : le parseur XML de fond d'écran de GNOME **ne développe ni `~` ni `$HOME`**. Les balises `<file>`, `<from>` et `<to>` exigent impérativement des chemins absolus ! Après avoir copié le modèle ci-dessus, pensez à remplacer `/home/<user>/` par votre véritable `$HOME` (par exemple avec `sed -i "s|/home/<user>|$HOME|g" ~/Pictures/Wallpapers/Sunset/sunset-dynamic.xml`).
{% endnote %}

### Fonctionnement de la chronologie et de `<transition type="overlay">`

La somme des quatre durées forme un cycle exact de 24 heures : `41400.0 + 3600.0 + 39600.0 + 1800.0 = 86400.0` secondes.
- `<starttime>` fixe un point d'ancrage dans le passé à `06:00:00` : GNOME soustrait cet instant à l'heure actuelle puis applique un modulo 86 400 pour se placer automatiquement dans le bon créneau.
- `<transition type="overlay">` indique au compositeur de mélanger linéairement les textures `<from>` et `<to>` selon la fraction de temps écoulée — chaque soir entre 17 h 30 et 18 h 30, pendant que vous codez, la mer en arrière-plan passe imperceptiblement d'un doré chaleureux à un bleu-violet crépusculaire profond.

Lors de l'application au bureau, pensez à renseigner à la fois `picture-uri` et `picture-uri-dark` (en mode sombre `prefer-dark`, GNOME ne lit que `picture-uri-dark`) :

```bash
XML_URI="file://$HOME/Pictures/Wallpapers/Sunset/sunset-dynamic.xml"
gsettings set org.gnome.desktop.background picture-uri "$XML_URI"
gsettings set org.gnome.desktop.background picture-uri-dark "$XML_URI"
gsettings set org.gnome.desktop.background picture-options 'zoom'
```

![Comparaison du fond d'écran dynamique XML natif GNOME : mer calme aux tons chauds le jour et île crépusculaire bleu-violet la nuit](/img/ubuntu-gnome/01-sunset-day-night.webp)

---

## 4. Calibrage précis de `Blur my Shell` entre versions (22.04 v47 vs 24.04 v78)

Tout le rendu verre dépoli repose sur **Blur my Shell**. Commencez par activer le flou sur la barre supérieure (`panel`), le Dock (`dash-to-dock`), la vue d'ensemble (`overview`), les dossiers d'applications (`appfolder`), l'écran de verrouillage (`lockscreen`) et les fenêtres applicatives (`applications`).

### Pourquoi utiliser impérativement une liste blanche (`enable-all=false`) et exclure les navigateurs ?

Lorsque vous activez le flou sur les fenêtres d'applications, résistez à la tentation de cocher « flouter toutes les fenêtres (`enable-all`) ». En pratique, appliquer le flou globalement réduit aussi l'opacité de Chrome / Firefox, des visionneuses d'images et des lecteurs vidéo : les pages sur fond blanc laissent transparaître la mer chaude et les scènes vidéo sombres révèlent les icônes du bureau, ce qui fatigue les yeux et fausse complètement les couleurs.

La frontière raisonnable en ingénierie consiste à **activer le verre dépoli uniquement sur les gestionnaires de fichiers, les terminaux et les utilitaires système**, tout en gardant les navigateurs et les IDE parfaitement opaques et nets. Voici la liste blanche précise validée sur la durée sur mes deux machines :

```bash
WHITELIST="['org.gnome.Nautilus', 'Org.gnome.Nautilus', 'Nemo', 'nemo', 'X-terminal-emulator', 'gnome-terminal-server', 'Gnome-terminal', 'Terminator', 'terminator', 'org.gnome.Settings', 'org.gnome.TextEditor', 'org.gnome.Tweaks', 'org.gnome.Calculator', 'org.gnome.Software', 'ExtensionManager', 'com.mattjakeman.ExtensionManager']"

BMS="/org/gnome/shell/extensions/blur-my-shell"
dconf write $BMS/panel/blur true
dconf write $BMS/dash-to-dock/blur true
dconf write $BMS/overview/blur true
dconf write $BMS/appfolder/blur true
dconf write $BMS/lockscreen/blur true

dconf write $BMS/applications/blur true
dconf write $BMS/applications/enable-all false
dconf write $BMS/applications/whitelist "$WHITELIST"
```

### Tableau comparatif 22.04 (v47) vs 24.04 (v78) et raisons des écarts

Entre les deux versions LTS d'Ubuntu, `Blur my Shell` franchit plus de trente versions majeures : le pipeline de rendu sous-jacent et le rendu perçu changent sensiblement, si bien qu'on ne peut pas recopier aveuglément les mêmes valeurs :

| Paramètre / Mécanisme | Ubuntu 22.04 (Blur my Shell v47) | Ubuntu 24.04 (Blur my Shell v78) | Raison du réglage |
| :--- | :--- | :--- | :--- |
| `applications/opacity` | `190` (env. 74,5 %) | `205` (env. 80,4 %) | La v78 assombrit l'arrière-plan flouté ; la fenêtre doit être légèrement plus opaque pour préserver le contraste du texte |
| `brightness` | `1.0` | `pipeline_default` fixé à `0.6` | La v47 s'appuie sur la teinte sombre native des fenêtres ; la v78 introduit des pipelines réutilisables, et assombrir le fond renforce la profondeur du verre dépoli |
| `sigma` (rayon de flou) | `30` | `30` | 30 px gomment exactement les détails haute fréquence du fond d'écran pour ne garder que des masses lumineuses douces |
| `hacks-level` | **`3`** (désactive le redessin partiel découpé) | Par défaut | Sous GNOME 42 + X11 + NVIDIA avec flou applicatif, élimine complètement les bandes verticales et rémanences (`gnome-shell#2857`) ; sur ultrabook, privilégier `2` si besoin |
| `dynamic-opacity` | — | `false` (désactivé) | Désactiver cette option supprime les sauts brusques d'opacité lors des changements de focus entre fenêtres |

Application rapide des paramètres clés de `applications` selon votre version :

```bash
# --- Ubuntu 22.04 (Blur my Shell v47) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 190
dconf write /org/gnome/shell/extensions/blur-my-shell/brightness 1.0
dconf write /org/gnome/shell/extensions/blur-my-shell/sigma 30
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 3

# --- Ubuntu 24.04 (Blur my Shell v78) ---
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/opacity 205
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/dynamic-opacity false
# Dans la v78, sigma=30 et brightness=0.6 se trouvent dans Extension Manager -> Blur my Shell -> Pipelines -> pipeline_default
```

{% note info %}
**Pourquoi recommander directement `hacks-level = 3` sous 22.04 (GNOME 42 X11 + NVIDIA) ?** Dans `Blur my Shell` v47, `hacks-level=1/2` se contente de déclencher un rafraîchissement compensatoire toutes les 3 images via `PaintSignals`, sans désactiver le redessin partiel découpé (*clipped redraws*) de Mutter/Clutter (bug amont `gnome-shell#2857`). De plus, ouvrir une nouvelle fenêtre floutée réinitialise les signaux de rafraîchissement des anciennes fenêtres : lors du déplacement horizontal d'une fenêtre de candidats IME ou du clignotement du curseur du terminal, des bandes verticales de flou figées peuvent réapparaître derrière la fenêtre. `hacks-level=3` active directement `Clutter.DrawDebugFlag.DISABLE_CLIPPED_REDRAWS` au niveau du compositeur, éradiquant totalement ces artefacts **tout en conservant l'intégralité du verre dépoli dynamique**.

**Choix selon le matériel** : sur un poste fixe avec GPU dédié, utilisez directement `hacks-level=3`, le surcoût est minime et le rendu impeccable. Sur un ordinateur portable léger ou sensible à l'autonomie souhaitant conserver les *clipped redraws*, gardez `hacks-level=2`, retirez les terminaux à rafraîchissement partiel fréquent de la liste blanche `applications` (en utilisant la semi-transparence native du terminal ou un fond sombre) et activez si besoin le flou statique sur la barre supérieure (`panel/static-blur=true`).
{% endnote %}

### Correctif pratique sur 22.04 v47 : cohérence du nommage `blur-actor`

Lors des essais du flou applicatif sur Ubuntu 22.04 avec `Blur my Shell` v47, j'ai également repéré un détail caché dans le code source de l'extension : dans `~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js`, la méthode `set_window_opacity()` teste `child.name !== "blur-actor"` afin d'ignorer la couche de fond flouté et de ne réduire l'opacité que sur le contenu de la fenêtre.

Si, dans votre copie locale de la v47, l'instanciation `new Clutter.Actor({ ... })` ne déclare pas explicitement `name: "blur-actor"` (ou utilise un nom différent de la condition), l'abaissement d'opacité de la fenêtre atténue aussi la couche de flou elle-même, donnant un verre dépoli terne et délavé. Vérifiez et alignez simplement le nom :

```javascript
// ~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/components/applications.js
// Veiller à utiliser exactement le même nom de filtre que dans set_window_opacity() lors de la création du conteneur de flou
let blur_actor = new Clutter.Actor({
    name: "blur-actor",
    // ... conserver les propriétés existantes
});

// Dans set_window_opacity(), child.name !== "blur-actor" empêche de réduire à tort l'opacité de la couche de flou
```

Après modification, sous session X11, appuyez sur `Alt + F2`, tapez `r` puis `Entrée` pour recharger à chaud GNOME Shell (pensez à revérifier ce fichier après toute mise à jour de l'extension dans Extension Manager).

---

## 5. Dépannage bas niveau : transparence de verre dépoli incohérente entre Nautilus (simple volet) et Nemo (double volet)

Une fois l'ossature visuelle en place, j'ai immédiatement buté sur le piège le plus intéressant — et le plus contre-intuitif — de toute cette personnalisation.

### 5.1 Symptôme

J'utilise quotidiennement deux gestionnaires de fichiers : **Nautilus** (simple volet, intégré par défaut) pour parcourir rapidement les répertoires, et **Nemo** (double volet via `F3`) pour réorganiser des fichiers entre deux arborescences. Or, une fois `Blur my Shell` configuré, placer les deux fenêtres côte à côte sur le fond d'écran marin au coucher du soleil produisait un contraste flagrant :

- **Nemo** affichait un verre dépoli gris anthracite sombre, équilibré et parfaitement lisible ;
- **Nautilus**, sous 22.04, ne recevait au départ **aucun flou du tout** ; et une fois le flou enfin activé, que ce soit sous 22.04 ou 24.04, la fenêtre Nautilus restait **nettement plus transparente, pâle et blanchâtre** que celle de Nemo juste à côté, laissant les reflets chauds du fond d'écran traverser presque intégralement la liste des fichiers.

### 5.2 Diagnostic outillé : laisser parler les données

Plutôt que de deviner à l'aveugle dans le CSS, interrogeons directement la pile X11 avec trois outils bas niveau :

```bash
# 1. Cliquer successivement sur les fenêtres Nautilus et Nemo pour lire le WM_CLASS X11 (observer le second segment res_class)
xprop WM_CLASS

# 2. Cliquer sur les deux fenêtres pour vérifier la profondeur de couleur X11 (fond opaque 24 bits vs canal alpha ARGB 32 bits)
xwininfo | grep -E "Window id:|Depth:"
```

Les relevés sur les deux machines mettent immédiatement le problème en lumière :

```text
# Ubuntu 22.04 (GTK3 Nautilus 42 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "Org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24

# Ubuntu 24.04 (GTK4 Nautilus 46 vs Nemo)
Nautilus: WM_CLASS(STRING) = "org.gnome.Nautilus", "org.gnome.Nautilus"   | Depth: 32
Nemo:     WM_CLASS(STRING) = "nemo", "Nemo"                               | Depth: 24
```

Pour quantifier objectivement cette impression visuelle « pâle et blanchâtre », j'ai également réalisé deux séries d'échantillonnages via `XGetImage` de `libX11` aux mêmes coordonnées d'écran sur le même fond d'écran au coucher du soleil : d'une part en lisant les pixels `RGB` finaux composites de la fenêtre racine (pour mesurer la luminance et la dérive colorimétrique perçues), d'autre part en lisant directement les pixels `ARGB` du Pixmap propre à la fenêtre cible (en extrayant l'octet de poids fort Alpha pour vérifier si la fenêtre était déjà semi-transparente avant même le passage dans le filtre de flou). Les deux causes racines superposées sont alors apparues au grand jour.

### 5.3 Analyse de la double cause racine

1. **Cause racine A (sensibilité à la casse de la liste blanche)** :
   Pour faire correspondre une fenêtre à sa liste blanche, `Blur my Shell` lit le second champ `res_class` de la propriété X11 `WM_CLASS`, de manière **strictement sensible à la casse**. Sous Ubuntu 22.04, Nautilus 42 (GTK3) expose `Org.gnome.Nautilus` avec un **`O` majuscule**, alors que Nautilus 46 (GTK4) sous 24.04 l'a normalisé en minuscules (`org.gnome.Nautilus`). En n'inscrivant que la forme minuscule, Nautilus sous 22.04 n'était tout simplement jamais reconnu.
2. **Cause racine B (`Depth 24` vs `Depth 32` provoquant une « double semi-transparence »)** :
   Nemo utilise un visuel `Depth: 24` sans canal alpha : la fenêtre est rendue avec un fond 100 % opaque, puis `Blur my Shell` applique une **couche unique** de semi-transparence et de flou.
   Nautilus, en revanche, est une fenêtre ARGB `Depth: 32` (prenant nativement en charge la transparence au niveau de la fenêtre), et le thème `Fluent-round-Dark` applique précisément un fond semi-transparent `rgba(..., 0.5)` à `.nautilus-window` aussi bien en GTK3 qu'en GTK4. Nautilus subit donc une double atténuation **semi-transparence du thème × réduction d'opacité de l'extension** : son opacité effective chute de moitié, laissant percer les zones lumineuses du fond d'écran et donnant ce voile grisâtre/blanchâtre.

Le schéma de chaîne de rendu ci-dessous résume d'un coup d'œil l'écart constaté et le principe du correctif :

{% mermaid %}
flowchart LR
    subgraph NEMO["Chaîne normale Nemo (Depth: 24)"]
        N1["Depth 24 fond opaque"] --> N2["Blur my Shell opacité simple couche + flou"] --> N3["Effet verre dépoli sombre équilibré"]
    end

    subgraph BEFORE["Avant correction : Nautilus (Depth: 32 ARGB)"]
        B1["Depth 32 ARGB + thème Fluent rgba(..., 0.5)"] --> B2["Blur my Shell seconde réduction d'opacité + flou"] --> B3["Double semi-transparence : rendu blanchâtre et fond d'écran visible"]
    end

    subgraph AFTER["Après correction : Nautilus (surcharge CSS opaque)"]
        A1["Depth 32 ARGB + GTK CSS fond opaque Alpha 255"] --> A2["Blur my Shell opacité simple couche + flou"] --> A3["Transparence visuellement identique à Nemo"]
    end
{% endmermaid %}

### 5.4 Solution complète

La correction de fond est particulièrement propre : **déclarer les deux variantes de casse dans la liste blanche, et surcharger dans le CSS GTK utilisateur l'arrière-plan semi-transparent de Nautilus par un fond sombre totalement opaque**, afin que toute la transparence soit gérée exclusivement par l'unique couche `Blur my Shell`.

#### Étape 1 : renseigner les deux casses dans la liste blanche

Assurez-vous que la clé `whitelist` configurée à la section 4 contienne simultanément `'Org.gnome.Nautilus'` et `'org.gnome.Nautilus'` (la commande fournie plus haut inclut déjà les deux valeurs).

#### Étape 2 (Ubuntu 22.04 / GTK3) : écrire dans `~/.config/gtk-3.0/gtk.css`

Ajoutez les règles de surcharge testées ci-dessous dans `~/.config/gtk-3.0/gtk.css` (veillez à conserver les pseudo-classes `:not(:hover):not(:active):not(:selected)` pour ne pas masquer la mise en surbrillance au survol ni la sélection de fichiers) :

```css
.nautilus-window.background.csd,
.nautilus-window.background.csd.unified {
  background-color: #303030;
}

.nautilus-window.background.csd headerbar.titlebar,
.nautilus-window.background.csd.unified headerbar.titlebar {
  background-color: #202020;
}

.nautilus-window.background.csd headerbar.titlebar:backdrop,
.nautilus-window.background.csd.unified headerbar.titlebar:backdrop {
  background-color: #2c2c2c;
}

.nautilus-window.background.csd placessidebar.sidebar,
.nautilus-window.background.csd.unified placessidebar.sidebar {
  background-color: #303030;
}

.nautilus-window.background.csd notebook > stack,
.nautilus-window.background.csd .nautilus-list-view,
.nautilus-window.background.csd .nautilus-canvas-view,
.nautilus-window.background.csd .nautilus-list-view treeview.view:not(:hover):not(:active):not(:selected),
.nautilus-window.background.csd notebook scrolledwindow > .view:not(:selected):not(:hover):not(:checked) {
  background-color: #2b2b2b;
}
```

#### Étape 3 (Ubuntu 24.04 / GTK4) : encapsuler sans perte `~/.config/gtk-4.0/gtk.css`

Sous Ubuntu 24.04, Nautilus 46 repose sur GTK4 / libadwaita ; après installation de `Fluent-round-Dark`, `~/.config/gtk-4.0/gtk.css` est généralement un lien symbolique pointant vers `~/.themes/Fluent-round-Dark/gtk-4.0/gtk.css`. **N'ajoutez jamais de règles directement à travers ce lien symbolique**, sous peine de modifier le fichier source du thème et de créer des effets de bord lors de futures mises à jour ou changements de thème.

La bonne pratique consiste à sauvegarder le lien symbolique, puis à le remplacer par un fichier standard qui importe le CSS d'origine via `@import` avant d'appliquer les surcharges opaques sur `.nautilus-window` :

```bash
# Sauvegarder d'abord le lien symbolique d'origine (déplacer le lien sans toucher à la cible dans le répertoire du thème)
if [ -L "$HOME/.config/gtk-4.0/gtk.css" ]; then
  cp -P "$HOME/.config/gtk-4.0/gtk.css" "$HOME/.config/gtk-4.0/gtk.css.symlink.bak"
  rm "$HOME/.config/gtk-4.0/gtk.css"
fi
```

Créez ensuite `~/.config/gtk-4.0/gtk.css` (là encore, `@import url()` en CSS ne prend pas en charge `~` : remplacez `/home/<user>` par le chemin absolu de votre répertoire personnel) :

```css
@import url("file:///home/<user>/.themes/Fluent-round-Dark/gtk-4.0/gtk.css");

/* Remplacer le fond semi-transparent de Nautilus 46 par un fond opaque afin d'éliminer la double transparence avec Blur my Shell */
window.nautilus-window,
window.nautilus-window.background {
  background-color: #303030;
}

window.nautilus-window headerbar {
  background-color: #202020;
}

window.nautilus-window headerbar:backdrop {
  background-color: #2c2c2c;
}

window.nautilus-window .navigation-sidebar,
window.nautilus-window .sidebar-pane {
  background-color: #303030;
}

window.nautilus-window .nautilus-list-view,
window.nautilus-window .nautilus-grid-view,
window.nautilus-window .view:not(:selected):not(:hover):not(:active) {
  background-color: #2b2b2b;
}
```

#### Étape 4 : fermer complètement et relancer Nautilus

Nautilus restant résident en arrière-plan par défaut, cliquer sur la croix de fermeture ne recharge pas les feuilles CSS GTK. Il faut quitter explicitement l'instance avec `-q` avant de la rouvrir :

```bash
nautilus -q
```

### 5.5 Validation quantitative : mesures comparatives X11 `XGetImage`

Après redémarrage via `nautilus -q`, replaçons Nautilus et Nemo dans la même zone du fond d'écran au coucher du soleil et relevons à nouveau les valeurs RGB composites et Alpha ARGB avec X11 `XGetImage` :

| Machine de test | Indicateur observé | Avant correction | Après correction | Référence (Nemo) |
| :--- | :--- | :--- | :--- | :--- |
| Ubuntu 22.04 | RGB du fond de la liste aux mêmes coordonnées sur fond d'écran | `RGB(241, 185, 158)` (pâle et teinté chaud) | **`RGB(90, 77, 71)`** | `RGB(91, 78, 70)` (écart ≤ 1 par canal) |
| Ubuntu 24.04 | Canal Alpha ARGB natif de la fenêtre Nautilus | `130` / `192` (semi-transparence du thème) | **`255`** (fond opaque, flou géré en couche unique) | Fond opaque Depth 24 + flou simple couche |

Le rendu passe de `RGB(241, 185, 158)` à `RGB(90, 77, 71)`, quasi confondu avec les `RGB(91, 78, 70)` de Nemo : côte à côte à l'écran, les deux gestionnaires de fichiers appartiennent enfin visiblement au même système de design.

![Capture réelle après correction : Nemo (à gauche) et Nautilus (à droite) côte à côte sur le même fond d'écran d'île au coucher du soleil avec une opacité de verre dépoli parfaitement unifiée](/img/ubuntu-gnome/01-nautilus-vs-nemo-before-after.webp)

---

## 6. Rollback en une commande et aperçu du prochain article

Si un réglage ne vous convient pas et que vous souhaitez retrouver exactement l'état antérieur, exécutez simplement le script de restauration généré à la section 1 :

```bash
# Remplacer <timestamp> par le nom réel du répertoire de sauvegarde horodaté
~/.local/share/desktop-theme-backup-<timestamp>/restore.sh
nautilus -q
```

À ce stade, l'ossature en verre dépoli sombre, le fond d'écran dynamique jour/nuit et l'alignement entre les deux gestionnaires de fichiers sont solidement en place sur Ubuntu 22.04 et 24.04. Mais dès que vous ouvrez votre terminal et votre navigateur pour coder, une nouvelle série de frictions surgit aussitôt : **polices CJK floues, mauvais alignement monospace mixte latin/CJK, `fonts.conf` ignoré au profit des priorités système, et même `Ctrl+C` inopérant dans la barre d'adresse de Chrome**.

Dans le prochain article, nous attaquons de front le rendu typographique, la liaison forte `fontconfig`, le thème sombre `fcitx5` et les conflits de raccourcis clavier : [Système de polices, liaison forte fontconfig, fcitx5 et dépannage des raccourcis clavier](/fr/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/).

---

## Navigation de la série

| N° | Article | Description |
| :---: | :--- | :--- |
| `#0` | [Configuration Poste Ubuntu — Sommaire](/fr/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Sommaire de la série, ligne de base bimachine et architecture complète |
| `#1` | [Guide de configuration de l'environnement de bureau GNOME sous Ubuntu 22.04](/fr/2026/04/02/linux-tools/gnome-setup/) | Premiers pas : extensions GNOME, gestion des fenêtres et choix X11/Wayland |
| `#2` | **Bureau Ubuntu GNOME en verre dépoli sombre et unification de la transparence Nautilus / Nemo (22.04 / 24.04)** | **Article actuel** : trio de thèmes, fond d'écran dynamique XML natif, Blur my Shell et dépannage Nautilus/Nemo |
| `#3` | [Système de polices, liaison forte fontconfig, fcitx5 et dépannage des raccourcis clavier](/fr/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa Term SC Nerd, liaison forte et dépannage IME |
| `#4` | [CLI terminal, harmonisation Qt5, VS Code/Cursor et intégration sombre de Chrome](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, qt5ct, éditeurs et script d'harmonisation Chrome |
| `#5` | [Boucle complète de GRUB, Plymouth et GDM jusqu'à l'écran de verrouillage](/fr/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/) | Menu de démarrage, montage non destructif de GDM, écran de verrouillage et matrice de rollback |
| `#6` | [Guide d'installation et de configuration de vimplus sur Ubuntu](/fr/2026/04/01/linux-tools/vimplus-setup/) | Suite de développement terminal : vimplus + coc.nvim + clangd et aperçu Markdown |
| `#7` | [Sans migrer vers Neovim : transformer un Vim 9 + vimplus classique en éditeur moderne en verre dépoli sombre sans modification intrusive](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Fond transparent Catppuccin Mocha, popups opaques à coins arrondis, barre d'état en pilules et protection anti-gel sur gros fichiers |
| `#8` | [Harmonisation esthétique et productivité complète des outils de développement sous Ubuntu : guide pratique VS Code / Cursor / tmux / Git Delta / fzf / Typora](/fr/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Finitions VS Code/Cursor, barre d'état tmux native en pilules sans plugin, chaîne de productivité delta/fzf/fd/zoxide et harmonisation Typora/Guake/gedit |
