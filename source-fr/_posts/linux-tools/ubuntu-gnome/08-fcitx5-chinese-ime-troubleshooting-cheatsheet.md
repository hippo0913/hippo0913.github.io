---
title: "Ubuntu Fcitx5 : dépannage Chrome, VS Code, Qt5 et Rime"
date: 2026-12-10 20:15:00
updated: 2026-12-10 20:15:00
tags:
  - Environnement Linux
  - Workflow et prise en main
categories:
  - Outils Linux
series: ubuntu-gnome
series_index: 10
description: "Dépannage Fcitx5 testé sur Ubuntu 22.04 (et écarts 24.04/Wayland) : variables IME, modules GTK/Qt, Chrome, VS Code, Qt5, Preedit et Rime."
cover: /img/ubuntu-gnome/08-fcitx5-troubleshooting-cover.webp
---

Après l'installation de `fcitx5` sur un bureau Ubuntu GNOME, le problème le plus courant n'est pas qu'il « ne marche pas du tout », mais qu'il **fasse le difficile selon les logiciels**. La saisie chinoise fonctionne normalement dans le terminal et les éditeurs de texte, mais dès que vous basculez vers Chrome, VS Code, une application Qt5 ou un paquet Snap/AppImage, `Ctrl+Space` ne répond plus du tout — ou la fenêtre de candidats part se coller dans le coin inférieur gauche de l'écran.

Cet article ne traite pas du choix de polices ni de l'habillage sombre (voir [Système de polices, liaison forte fontconfig, fcitx5 et dépannage des raccourcis clavier](/fr/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)). Il est structuré comme une fiche de dépannage directe **Symptôme → Cause racine → Correctif minimal → Vérification**. Les noms de paquets, chemins et sorties de diagnostic ont été vérifiés sur machine réelle sous **Ubuntu 22.04.5 LTS (`fcitx5 5.0.14` + `fcitx5-rime 5.0.11` + GNOME X11)**, avec les écarts spécifiques à **Ubuntu 24.04 / Wayland** indiqués au fil du texte. Les modèles de configuration associés sont regroupés dans [`hippo0913/ubuntu-dev-workstation-kit`](https://github.com/hippo0913/ubuntu-dev-workstation-kit) (`--only fonts-ime`).

| Symptôme fréquent | Cause racine habituelle | Section |
| :--- | :--- | :-: |
| Icône visible dans la barre système après installation, mais saisie chinoise impossible partout | `im-config` pointe toujours vers `ibus`, ou les variables de session ne sont pas chargées | [II. Variables IME et conflit IBus](#II-Saisie-chinoise-impossible-apres-installation-im-config-et-conflit-IBus) |
| Le terminal saisit le chinois, mais les applications GTK / Qt5 ne réagissent pas | Paquets `fcitx5-frontend-gtk3/gtk4/qt5` manquants, ou bibliothèque Qt embarquée par une appli tierce | [III. Modules GTK et Qt manquants](#III-Saisie-bloquee-dans-certaines-applis-modules-GTK-Qt-et-bibliotheques-embarquees) |
| Chrome / VS Code / Electron sous Wayland : saisie impossible ou fenêtre de candidats décalée | Protocole IME Wayland désactivé dans Electron / Chromium, ou restriction de la sandbox Snap | [IV. Adaptation Chrome et VS Code](#IV-Depannage-X11-Wayland-pour-Chrome-VS-Code-et-les-applis-Electron) |
| `Ctrl+C` échoue dans la barre d'adresse de Chrome, ou l'état chinois/latin se mélange entre fenêtres | `Preedit` en ligne activé par défaut en conflit avec la sélection, ou `ShareInputState` non désactivé | [V. Preedit et conflits de raccourcis](#V-Preedit-qui-avale-les-raccourcis-etat-partage-entre-fenetres-et-conflits-de-touches) |
| Les modifications de schéma `fcitx5-rime` restent sans effet, ou retour au pinyin par défaut après redémarrage | Redéploiement Rime non déclenché, ou erreur d'indentation YAML provoquant un repli | [VI. Rime et rechargement à chaud](#VI-Deploiement-fcitx5-rime-inactif-et-redemarrage-du-demon) |

<!-- more -->

---

## I. Diagnostic en 30 secondes avant toute modification

La pire erreur en dépannage IME consiste à modifier `/etc/profile` et `~/.bashrc` à l'aveugle. Fcitx5 inclut l'outil `fcitx5-diagnose` : combiné à `im-config` et à une inspection des variables d'environnement, il permet d'identifier en trente secondes si le blocage vient du processus, des variables de session ou d'un module frontal manquant :

```bash
# 1. Vérifier le type de session actif et les variables d'environnement IM clés
echo "SESSION=$XDG_SESSION_TYPE"
env | grep -E '^(GTK_IM_MODULE|QT_IM_MODULE|XMODIFIERS|SDL_IM_MODULE)=' | sort

# 2. Vérifier le framework IME actif (ligne 1 : défaut système, ligne 2 : utilisateur courant)
im-config -m | head -n 2

# 3. Lister les paquets de modules frontaux fcitx5 installés sur la machine
dpkg -l 'fcitx5-frontend-*' 2>/dev/null | awk '/^ii/{print $2, $3}'

# 4. Lancer le diagnostic complet fcitx5-diagnose (vérifier l'état de Fcitx et les sections GTK3/Qt5)
LC_ALL=C fcitx5-diagnose | grep -E '^#|not running|Cannot find'
```

Sur un bureau Ubuntu 22.04 X11 sain, la sortie des trois premières commandes doit ressembler à ceci :

```text
SESSION=x11
GTK_IM_MODULE=fcitx
QT_IM_MODULE=fcitx
XMODIFIERS=@im=fcitx
---
default
fcitx5
---
fcitx5-frontend-gtk2:amd64 5.0.12-1
fcitx5-frontend-gtk3:amd64 5.0.12-1
fcitx5-frontend-gtk4:amd64 5.0.12-1
fcitx5-frontend-qt5 5.0.10-1build1
```

S'il manque une ligne, si une variable vaut `ibus`, ou si `fcitx5-diagnose` signale `Fcitx5 is not running`, passez directement à la section correspondante ci-dessous. Notez que sous Ubuntu 22.04, `fcitx5-diagnose` indique systématiquement l'absence de module Qt4 et de `immodules.cache` pour GTK4 (Ubuntu 22.04 n'embarque plus Qt4 et GTK4 n'utilise pas de fichier cache) : ces deux lignes constituent du bruit connu et peuvent être ignorées.

---

## II. Saisie chinoise impossible après installation : `im-config` et conflit IBus

### 1. Symptôme et cause racine

Ubuntu GNOME installe `ibus` par défaut. Très souvent, après avoir installé `fcitx5` via `apt` et l'avoir lancé manuellement, l'icône apparaît bien dans la barre système, mais après reconnexion `GTK_IM_MODULE` et `QT_IM_MODULE` restent vides ou pointent encore sur `ibus`. Résultat : le raccourci de bascule ne produit aucun effet.

### 2. Correctif minimal

Commencez par basculer le framework au niveau utilisateur sur `fcitx5`, puis vérifiez que les variables sont bien chargées avant le démarrage de la session graphique. **N'écrivez jamais les variables `IM_MODULE` dans `~/.bashrc`** : `.bashrc` ne s'applique qu'aux shells interactifs, si bien que Chrome ou VS Code lancés depuis un raccourci du bureau ne les verront jamais.

```bash
# 1. Définir fcitx5 comme framework de saisie pour l'utilisateur courant
im-config -n fcitx5

# 2. Vérifier que le choix a bien été écrit dans ~/.xinputrc
cat ~/.xinputrc
```

Si `env` n'affiche toujours pas ces variables dans votre session graphique (en particulier sur certains bureaux personnalisés ou sous Wayland), déclarez-les pour l'environnement utilisateur systemd dans `~/.config/environment.d/fcitx5.conf` (déconnexion/reconnexion requise) :

```ini
# Session X11 : conserver ces variables ; session Wayland pure : voir la section IV
GTK_IM_MODULE=fcitx
QT_IM_MODULE=fcitx
XMODIFIERS=@im=fcitx
SDL_IM_MODULE=fcitx
```

{% note info %}
**Écrivez `fcitx` et non `fcitx5` comme valeur des variables d'environnement** : les modules frontaux GTK/Qt de Fcitx5 conservent volontairement le nom de module `fcitx` (dans `/usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules.cache`, `im-fcitx5.so` enregistre à la fois `fcitx` et `fcitx5`). La valeur `fcitx` assure la meilleure compatibilité.
{% endnote %}

### 3. Faut-il exécuter `apt purge ibus` ?

**Ne désinstallez pas `ibus` ni ses dépendances.** Sur Ubuntu GNOME, `ubuntu-desktop` et `gnome-shell` dépendent fortement de plusieurs bibliothèques `ibus` ; un `purge ibus` risque d'emporter des composants du bureau au passage. Il suffit de changer le framework actif avec `im-config -n fcitx5`, puis de vérifier via `pgrep -a ibus-daemon` qu'aucun démon IBus ne capte la saisie.

---

## III. Saisie bloquée dans certaines applis : modules GTK / Qt et bibliothèques embarquées

### 1. Paquets de modules frontaux manquants

Le terminal (GNOME Terminal / Terminator) utilise GTK3, mais d'anciennes applications reposent encore sur GTK2, les applis GNOME récentes sur GTK4, et de nombreux utilitaires sur Qt5 ou Qt6. Dès qu'un module frontal manque, toute la famille d'applications correspondante ne reçoit plus la saisie chinoise.

```bash
# Ubuntu 22.04 : installer d'un coup les modules frontaux courants
sudo apt update
sudo apt install -y \
  fcitx5-frontend-gtk2 \
  fcitx5-frontend-gtk3 \
  fcitx5-frontend-gtk4 \
  fcitx5-frontend-qt5

# Ubuntu 24.04 : ajouter aussi le module Qt6 (absent des dépôts officiels de 22.04)
sudo apt install -y fcitx5-frontend-qt6
```

Une fois l'installation terminée, vérifiez que les bibliothèques `.so` clés sont bien en place :

```bash
ls -l \
  /usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules/im-fcitx5.so \
  /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so
```

### 2. Logiciels Qt tiers avec bibliothèques Qt embarquées (fréquent en AppImage / outils propriétaires)

C'est l'un des pièges les plus courants sur un poste Linux. Même avec `fcitx5-frontend-qt5` installé sur le système, certaines applications Qt distribuées en paquet autonome (clients propriétaires, anciens outils de visualisation ou logiciels Qt5 compilés séparément) refusent toujours la saisie chinoise.

La cause est simple : elles embarquent leur propre copie de `libQt5Core.so` et de `plugins/platforminputcontexts/` dans leur répertoire d'installation et ne consultent jamais `/usr/lib/x86_64-linux-gnu/qt5/plugins/`.

Le diagnostic et le correctif tiennent en deux étapes :

```bash
# 1. Localiser le répertoire platforminputcontexts embarqué (remplacer par le chemin réel)
find /opt/<app-dir> -type d -name platforminputcontexts 2>/dev/null

# 2. Après avoir vérifié la compatibilité de version, créer un lien symbolique vers le plugin Qt5 système
ln -s /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so \
  /opt/<app-dir>/plugins/platforminputcontexts/
```

Si la version Qt embarquée dans l'application est incompatible en ABI avec la `libQt5Core` du système, un lancement depuis le terminal affichera `Cannot mix incompatible Qt library`. Dans ce cas, supprimez le lien symbolique et utilisez soit un plugin compilé pour la même version de Qt, soit le repli temporaire `QT_IM_MODULE=xim` (fonctionnel en dépannage, mais sans suivi du curseur par la fenêtre de candidats). Pour l'harmonisation sombre et les variables d'environnement Qt5, voir [CLI terminal, harmonisation Qt5, VS Code/Cursor et intégration sombre de Chrome](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/).

---

## IV. Dépannage X11 / Wayland pour Chrome, VS Code et les applis Electron

### 1. Commencer par identifier X11 ou Wayland

```bash
echo "$XDG_SESSION_TYPE"
```

- **X11 (courant sous Ubuntu 22.04 ou en cas de repli lié au pilote graphique)** : dès que les trois variables d'environnement (`GTK_IM_MODULE=fcitx`, `QT_IM_MODULE=fcitx`, `XMODIFIERS=@im=fcitx`) sont actives dans la session graphique et que vous utilisez les paquets `.deb` officiels (hors sandbox Snap), Chrome et VS Code fonctionnent généralement sans réglage supplémentaire.
- **Wayland (fréquent par défaut sous Ubuntu 24.04)** : les applications Chromium / Electron passent souvent par XWayland ou tournent en Wayland natif sans activer le protocole `text-input`. Symptôme typique : **l'alphabet latin passe, mais impossible de basculer en chinois, ou la fenêtre de candidats reste figée en haut à gauche**.

### 2. Options de lancement Electron / Chromium sous Wayland

Les réglages Wayland ci-dessous s'appuient sur la documentation officielle Chromium/Fcitx5 et les incidents documentés par la communauté (notre poste principal tournant sous GNOME X11 et le comportement variant selon le compositeur, testez toujours une fois en ligne de commande avant de rendre le réglage permanent) :

```bash
# Test ponctuel dans le terminal pour VS Code (à figer dans .desktop une fois validé)
code --ozone-platform=wayland --enable-wayland-ime

# Test ponctuel dans le terminal pour Google Chrome (ozone-platform est indispensable pour Wayland natif)
google-chrome --ozone-platform=wayland --enable-wayland-ime
```

Avec une version récente de Chromium / Electron (compatible `text-input-v3`), vous pouvez ajouter `--wayland-text-input-version=3`. Une fois validé, gardez à l'esprit que les paquets `.deb` officiels sur Ubuntu **ne lisent pas** `~/.config/chrome-flags.conf` ni `code-flags.conf` (propres à Arch Linux) : copiez plutôt le fichier `.desktop` système dans votre répertoire utilisateur et modifiez sa ligne `Exec=` :

```bash
mkdir -p ~/.local/share/applications
cp /usr/share/applications/google-chrome.desktop ~/.local/share/applications/
cp /usr/share/applications/code.desktop ~/.local/share/applications/
# Ouvrir ces fichiers .desktop utilisateur et ajouter --ozone-platform=wayland --enable-wayland-ime à la ligne Exec=
```

Pour Chrome, vous pouvez également ouvrir `chrome://flags` et passer `Preferred Ozone platform` (`#ozone-platform-hint`) sur `Auto` ou `Wayland`.

{% note warning %}
**Différence entre GNOME Wayland et KDE / wlroots** : sous **KDE Plasma (KWin) / Sway / Hyprland**, qui prennent en charge le protocole Wayland `zwp_input_method`, la recommandation officielle consiste souvent à retirer `GTK_IM_MODULE=fcitx` globalement et à ne garder que `XMODIFIERS=@im=fcitx` afin que les applications natives passent par `text-input`. En revanche, **GNOME (Mutter) sur Ubuntu 24.04** n'expose pas ce protocole par défaut aux méthodes de saisie tierces : supprimer `GTK_IM_MODULE` à l'aveugle risque au contraire de bloquer la saisie. Sous GNOME Wayland, si la fenêtre de candidats dérive, il faut en général installer l'extension **Input Method Panel (Kimpanel)**, ou laisser Electron / VS Code tourner via XWayland (sans `--ozone-platform=wayland`) avec les variables d'environnement classiques.
{% endnote %}

### 3. Saisie chinoise cassée dans les versions Snap de VS Code ou du navigateur

Beaucoup d'applications installées via la logithèque Ubuntu sont des paquets Snap. Si la version `.deb` fonctionne mais que la version Snap reste muette, vérifiez d'abord l'origine du paquet :

```bash
snap list | grep -E 'code|chromium|firefox'
```

Pour vos outils principaux de développement (VS Code, Chrome), privilégiez les dépôts `.deb` officiels : cela élimine d'emblée la majorité des pertes d'IME, de polices et de variables proxy dues au confinement Snap.

---

## V. Preedit qui avale les raccourcis, état partagé entre fenêtres et conflits de touches

Ici la saisie chinoise fonctionne, mais des comportements irritants perturbent le travail quotidien. La plupart se corrigent directement dans `~/.config/fcitx5/` :

| Symptôme | Cause racine | Option à modifier |
| :--- | :--- | :--- |
| `Ctrl+C` échoue par moments dans la barre d'adresse de Chrome | La pré-édition en ligne (Preedit) entre en conflit avec la sélection de l'Omnibox | Dans `config`, section `[Behavior]`, mettre `PreeditEnabledByDefault=False` |
| Après une discussion en chinois dans le navigateur, le terminal se met à taper en chinois | État de saisie partagé entre fenêtres, ou méthode active par défaut à l'ouverture | Dans `config`, section `[Behavior]`, mettre `ActiveByDefault=False` et `ShareInputState=No` |
| `Ctrl+Space` est capturé par l'autocomplétion de VS Code | VS Code assigne par défaut `Ctrl+Space` à `Trigger Suggest` | Au choix : changer le raccourci dans VS Code, ou basculer Fcitx5 sur `Super+Space` |
| Police de la fenêtre de candidats floue ou en carrés, ou infobulle intempestive au changement de fenêtre | Le thème référence une police absente sous Linux ; notification de focus active par défaut | Dans `conf/classicui.conf`, mettre `Font="Inter 11"` ; dans `config` `[Behavior]`, mettre `showInputMethodInformationWhenFocusIn=False` |

Après avoir modifié `~/.config/fcitx5/config`, rechargez la configuration à chaud depuis un terminal de la session graphique :

```bash
fcitx5-remote -r
```

> Remarque : lancer `fcitx5-remote` dans une session SSH sans bureau graphique ou un environnement headless renvoie `Failed to create dbus connection`, faute d'accès au bus DBus du bureau ; cette commande doit être exécutée dans le terminal de la session active.

---

## VI. Déploiement `fcitx5-rime` inactif et redémarrage du démon

Avec `fcitx5-rime` (schémas Rime Ice, Clover, etc.), deux problèmes reviennent sans cesse : les modifications dans `~/.local/share/fcitx5/rime/default.custom.yaml` ne changent rien, ou bien le redémarrage renvoie soudain au schéma Luna Pinyin traditionnel par défaut.

L'ordre de vérification est très direct :

```bash
# 1. Contrôler la syntaxe YAML du dossier Rime (directement via python3 + PyYAML si installé)
python3 -c 'import os, glob, yaml; [yaml.safe_load(open(f)) for f in glob.glob(os.path.expanduser("~/.local/share/fcitx5/rime/*.yaml"))]; print("YAML OK")'

# 2. Consulter les journaux récents de compilation Rime (repérer error / invalid)
ls -lt /tmp/rime.fcitx-rime.* 2>/dev/null | head -n 5

# 3. Recharger la configuration ; si l'icône se fige ou la bascule ne répond plus, redémarrer le démon
fcitx5-remote -r
# En dernier recours, relancer le processus (-d en arrière-plan, -r pour remplacer l'instance active)
fcitx5 -dr
```

Deux pièges récurrents à garder en tête :
- **Dans `*.custom.yaml`, indentez strictement avec 2 espaces, jamais de tabulations** : dès qu'un fichier YAML personnalisé contient une erreur de syntaxe, Rime l'ignore silencieusement, donnant l'impression que la configuration n'a aucun effet.
- **Toute modification de schéma exige un redéploiement Rime (« Deploy »)** : `fcitx5-remote -r` recharge uniquement la configuration propre à Fcitx5 (`ReloadConfig`) et ne recompile pas les dictionnaires `.bin` de Rime. Faites un clic droit sur l'icône dans la barre système puis choisissez « Deploy », ou appelez `org.fcitx.Fcitx.Rime1.Deploy` via `qdbus`/`dbus-send`.

---

## VII. Vérification complète et retour arrière

Une fois vos modifications appliquées, déconnectez-vous puis reconnectez-vous et lancez cette vérification finale sur 4 points :

```bash
# 1. Vérifier que fcitx5 tourne, répond sur DBus (retourne 1 ou 2) et qu'ibus n'interfère pas
pgrep -a fcitx5
fcitx5-remote
pgrep -a ibus-daemon || echo "no ibus-daemon conflict"

# 2. Vérifier la cohérence entre le framework actif et les variables de session
im-config -m | head -n 2
env | grep -E '^(GTK_IM_MODULE|QT_IM_MODULE|XMODIFIERS)=' | sort

# 3. Confirmer la présence des bibliothèques frontales GTK3 et Qt5 clés
ls -l \
  /usr/lib/x86_64-linux-gnu/gtk-3.0/3.0.0/immodules/im-fcitx5.so \
  /usr/lib/x86_64-linux-gnu/qt5/plugins/platforminputcontexts/libfcitx5platforminputcontextplugin.so
```

Si la nouvelle configuration se montre moins stable que l'état initial, tout étant isolé dans votre répertoire utilisateur, vous pouvez revenir à l'état par défaut dans cet ordre :

```bash
# 1. Revenir au framework IME par défaut du système (ibus par défaut sous Ubuntu)
im-config -n default

# 2. Supprimer les variables personnalisées et les surcharges .desktop utilisateur (si créées ici)
rm -f ~/.config/environment.d/fcitx5.conf \
  ~/.local/share/applications/google-chrome.desktop \
  ~/.local/share/applications/code.desktop

# 3. Restaurer la sauvegarde de fcitx5 (à condition d'avoir sauvegardé ~/.config/fcitx5 au préalable)
# rm -rf ~/.config/fcitx5 && cp -a ~/.config/fcitx5.bak ~/.config/fcitx5
```

---

**Lectures associées**

- [Configuration Poste Ubuntu — Sommaire](/fr/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- [Système de polices, liaison forte fontconfig, fcitx5 et dépannage des raccourcis clavier](/fr/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/)
- [Vim 9 + vimplus : dépannage tmux, CoC, flou et démarrage](/fr/2026/12/09/linux-tools/ubuntu-gnome/07-vim9-vimplus-troubleshooting-cheatsheet/)
- [Boîte à outils open source associée : hippo0913/ubuntu-dev-workstation-kit](https://github.com/hippo0913/ubuntu-dev-workstation-kit)
