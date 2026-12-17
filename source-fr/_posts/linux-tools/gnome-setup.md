---
title: "Guide de configuration de l'environnement de bureau GNOME sous Ubuntu 22.04"
date: 2026-04-02 16:00:00
updated: 2026-12-17 13:20:00
tags:
  - Environnement Linux
categories:
  - Outils Linux
series: ubuntu-gnome
series_index: 1
description: "Ubuntu 22.04 GNOME 42.9 / X11 : configuration et dépannage — extensions, gsettings, orca, garde mémoire gnome-shell et mesures GPU du verre dépoli."
cover: /img/covers/linux-tools.webp
---

> hippo : Après une installation fraîche d'Ubuntu Desktop, il manque toujours quelque chose tant qu'on ne l'a pas personnalisé. Cet article retrace mon workflow complet de configuration de GNOME : suivez les étapes dans l'ordre pour obtenir un bureau à la fois agréable et efficace.

---

## 1. De quoi s'agit-il ?

GNOME est l'environnement de bureau par défaut d'Ubuntu. Il est utilisable tel quel, mais plusieurs détails manquent de confort au quotidien : pas de moniteur système, changement de fenêtre peu esthétique, gestion manuelle des extensions…

Cet article couvre la personnalisation visuelle de GNOME, l'installation d'extensions et les réglages courants. Il repose sur mon environnement réel (Ubuntu 22.04 LTS / GNOME 42.9 / X11) : il vous suffit de suivre ces étapes pour obtenir un bureau parfaitement adapté à votre usage.

<!-- more -->

---

## 2. Vérifier les informations système

Avant de commencer, vérifiez votre environnement actuel : ces informations vous seront utiles pour la suite.

```bash
# Version du système
lsb_release -a

# Version de GNOME
gnome-shell --version

# Type de session (X11 ou Wayland, influe sur la compatibilité de certaines extensions)
echo $XDG_SESSION_TYPE

# Extensions installées
gnome-extensions list
```

---

## 3. Accélérer les animations

Vous pouvez accélérer les animations de fenêtres grâce à la variable d'environnement de facteur de ralentissement prise en charge par GNOME Shell / St (une valeur inférieure à `1.0` accélère l'animation ; par exemple, `0.75` réduit la durée des animations à 75 % de leur valeur d'origine), sans installer d'extension supplémentaire :

Éditez `/etc/environment` et ajoutez la ligne suivante :

```ini
GNOME_SHELL_SLOWDOWN_FACTOR=0.75
```

Déconnectez-vous puis reconnectez-vous pour appliquer la modification. Pourquoi utiliser `/etc/environment` ? Parce que GNOME Shell est lancé par GDM (le gestionnaire d'affichage) et ne lit pas les fichiers de configuration de votre shell, alors que `/etc/environment` est chargé par PAM et s'applique à toutes les sessions de connexion. Si vous préférez couper net et désactiver totalement les animations, exécutez simplement :

```bash
gsettings set org.gnome.desktop.interface enable-animations false
```

---

## 4. Thèmes et apparence

### 4.1 Réglages d'apparence de base

```bash
# Thème GTK (variante bleue intégrée d'Ubuntu)
gsettings set org.gnome.desktop.interface gtk-theme 'Yaru-blue'

# Thème d'icônes
gsettings set org.gnome.desktop.interface icon-theme 'Yaru-blue'

# Mode sombre
gsettings set org.gnome.desktop.interface color-scheme 'prefer-dark'

# Disposition des boutons de fenêtre (en haut à gauche : icône + réduire + agrandir + fermer)
gsettings set org.gnome.desktop.wm.preferences button-layout 'icon:minimize,maximize,close'

# Afficher le jour de la semaine et les secondes dans la barre supérieure
gsettings set org.gnome.desktop.interface clock-show-weekday true
gsettings set org.gnome.desktop.interface clock-show-seconds true
```

### 4.2 Installer des thèmes tiers

Si vous souhaitez utiliser des thèmes tiers comme Adw-gtk ou Catppuccin, activez d'abord l'extension User Themes (voir la section suivante). Les fichiers de thèmes se placent aux emplacements ci-dessous :

| Type | Chemin | Description |
|------|--------|-------------|
| Thème GTK 3 | `~/.themes/<nom-du-thème>/gtk-3.0/` | Appliqué via la clé `gtk-theme` de `gsettings` |
| Thème GTK 4 / libadwaita | `~/.config/gtk-4.0/` | Copiez ou créez un lien symbolique vers `gtk.css`, `gtk-dark.css` et `assets/` du thème dans ce répertoire |
| Thème Shell | `~/.themes/<nom-du-thème>/gnome-shell/` | Nécessite l'activation de l'extension User Themes |
| Thème d'icônes | `~/.icons/` (ou `~/.local/share/icons/`) | Appliqué via `icon-theme` |

Pour appliquer un thème Shell tiers :

```bash
gnome-extensions enable user-theme@gnome-shell-extensions.gcampax.github.com
gsettings set org.gnome.shell.extensions.user-theme name 'nom-du-theme'
```

---

## 5. Extensions GNOME

### 5.1 Méthodes d'installation

**Méthode 1 : le client Extension Manager (la plus simple, recommandée)**

Les dépôts officiels d'Ubuntu 22.04 incluent un gestionnaire graphique d'extensions qui ne dépend d'aucun plugin navigateur et échappe aux restrictions de communication du sandbox Snap de Firefox :

```bash
sudo apt install gnome-shell-extension-manager
```

Une fois installé, ouvrez **Extension Manager** depuis le menu des applications et basculez sur l'onglet **Browse** pour rechercher et installer des extensions en un clic.

**Méthode 2 : installation depuis le navigateur**

Dans les dépôts officiels d'Ubuntu 22.04, le paquet connecteur hôte s'appelle `chrome-gnome-shell` (remarque : il n'a été renommé en `gnome-browser-connector` qu'à partir d'Ubuntu 22.10) :

```bash
sudo apt install chrome-gnome-shell
```

Installez ensuite l'extension de navigateur **GNOME Shell integration**, puis rendez-vous sur https://extensions.gnome.org pour rechercher des extensions et activer leur interrupteur (si votre navigateur est installé via Snap et affiche une erreur de connexion, la méthode 1 reste plus fiable).

**Méthode 3 : installation manuelle en ligne de commande**

```bash
# Télécharger l'archive zip de l'extension
wget -O ext.zip "https://extensions.gnome.org/download-extension/UUID.shell-extension.zip?version_tag=TAG"

# Extraire dans le répertoire local des extensions
mkdir -p ~/.local/share/gnome-shell/extensions/UUID
unzip ext.zip -d ~/.local/share/gnome-shell/extensions/UUID

# Redémarrer GNOME Shell (uniquement sous X11, relancé proprement par systemd ; sous Wayland, se déconnecter puis se reconnecter)
kill -TERM "$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"

# Activer
gnome-extensions enable UUID
```

### 5.2 Commandes courantes de gestion des extensions

```bash
gnome-extensions list              # Lister toutes les extensions installées
gnome-extensions list --enabled    # Afficher uniquement celles activées
gnome-extensions info <UUID>       # Voir les détails d'une extension
gnome-extensions enable <UUID>     # Activer
gnome-extensions disable <UUID>    # Désactiver

# Désinstaller : supprimer directement le répertoire
rm -rf ~/.local/share/gnome-shell/extensions/<UUID>     # Installation utilisateur
sudo rm -rf /usr/share/gnome-shell/extensions/<UUID>    # Installation système
```

### 5.3 Liste d'extensions recommandées

Les 14 extensions que j'utilise au quotidien :

| Extension | Rôle | Source |
|-----------|------|--------|
| Applications Menu | Menu catégorisé des applications dans la barre supérieure | Intégrée au système |
| User Themes | Permet de charger des thèmes GNOME Shell tiers | Intégrée au système |
| Native Window Placement | Agencement plus compact des fenêtres dans la vue d'ensemble (Overview) | Intégrée au système |
| Ubuntu Dock | Barre des tâches latérale gauche | Par défaut sous Ubuntu |
| Vitals | Moniteur système (température / CPU / mémoire) | Installation manuelle |
| Coverflow Alt-Tab | Effet de bascule 3D entre fenêtres avec Alt+Tab | Installation manuelle |
| AppIndicator Support | Prise en charge des icônes de la zone de notification | Installation manuelle |
| Logo Menu | Menu avec le logo de la distribution en haut à gauche | Installation manuelle |
| Lunar Calendar | Affichage du calendrier lunaire dans la barre supérieure | Installation manuelle |
| Add to Desktop | Envoi d'une application sur le bureau via clic droit | Installation manuelle |
| Workspace indicator | Indicateur d'espaces de travail dans la barre supérieure | Installation manuelle |
| Compiz windows effect | Effet de fenêtres gélatineuses au déplacement | Installation manuelle |
| Compiz magic lamp | Effet lampe magique lors de la réduction des fenêtres | Installation manuelle |
| Lock screen background | Personnalisation du fond d'écran de verrouillage | Installation manuelle |

---

## 6. Configurations gsettings courantes

### 6.1 Gestion des fenêtres

```bash
# Aimantation des fenêtres (demi-écran/maximisation automatique en glissant vers un bord)
gsettings set org.gnome.mutter edge-tiling true

# Centrer les nouvelles fenêtres
gsettings set org.gnome.mutter center-new-windows true

# Fixer à 1 espace de travail (conseillé de désactiver les espaces dynamiques si peu utilisés)
gsettings set org.gnome.mutter dynamic-workspaces false
gsettings set org.gnome.desktop.wm.preferences num-workspaces 1
```

### 6.2 Gestionnaire de fichiers (Nautilus)

```bash
# Afficher les fichiers cachés
gsettings set org.gnome.nautilus.preferences show-hidden-files true

# Vue liste par défaut
gsettings set org.gnome.nautilus.preferences default-folder-viewer 'list-view'
```

### 6.3 Exemple de raccourci clavier personnalisé

```bash
# Ouvrir le terminal avec Ctrl+Alt+T
gsettings set org.gnome.settings-daemon.plugins.media-keys custom-keybindings \
  "['/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/']"
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ name 'Terminal'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ command 'gnome-terminal'
gsettings set org.gnome.settings-daemon.plugins.media-keys.custom-keybinding:/org/gnome/settings-daemon/plugins/media-keys/custom-keybindings/custom0/ binding '<Control><Alt>t'
```

---

## 7. Pièges rencontrés et diagnostic de performances (retour terrain)

Ce bureau tourne en continu sur mon poste de développement principal (Ubuntu 22.04 LTS / GNOME 42.9 / X11 / RTX 4060 Ti). À l'usage prolongé, les symptômes les plus fréquents sont un bureau qui accroche, des saccades au changement de fenêtre et une utilisation GPU anormalement élevée. Voici les trois causes principales identifiées lors d'un diagnostic réel, ainsi que leurs correctifs.

### 7.1 Saccades inexpliquées et pic de changements de contexte : vérifiez d'abord le lecteur d'écran `orca`

Par défaut, GNOME associe `Alt+Super+S` au lecteur d'écran `orca`, un raccourci très facile à déclencher par erreur. Une fois activé, `gnome-session-binary` relance automatiquement `orca` à chaque ouverture de session. Sur ma machine, il occupait `768MiB` de mémoire en permanence (dont `624MiB` en Swap) tout en écoutant continuellement les événements d'accessibilité AT-SPI du bureau et du terminal : combiné au swapping, il faisait grimper les changements de contexte système à `43k~66k/s` et les interruptions matérielles à `24k~33k/s`.

Vérifiez d'abord l'état actuel, puis désactivez le lecteur et supprimez le raccourci pour éviter toute réactivation accidentelle :

```bash
# Vérifier si le lecteur d'écran a été activé par erreur et si orca tourne
gsettings get org.gnome.desktop.a11y.applications screen-reader-enabled
pgrep -af orca

# Désactiver le lecteur d'écran et vider le raccourci Alt+Super+S
gsettings set org.gnome.desktop.a11y.applications screen-reader-enabled false
gsettings set org.gnome.settings-daemon.plugins.media-keys screenreader "[]"

# Si vous n'avez pas besoin du lecteur d'écran, verrouillez pyatspi (si l'arbre AT-SPI reste utile) avant de désinstaller orca
sudo apt-mark manual python3-pyatspi
sudo apt-get remove -y orca
```

Un piège facile à manquer : si vous exécutez encore sur cette machine des outils d'automatisation de bureau ou des scripts `pyatspi` s'appuyant sur l'arbre d'accessibilité AT-SPI, laissez `org.gnome.desktop.interface toolkit-accessibility` à `true`. La commande `apt-mark manual python3-pyatspi` ci-dessus empêche un futur `apt autoremove` de supprimer `python3-pyatspi` en même temps.

### 7.2 Croissance mémoire continue de GNOME Shell (X11 + NVIDIA) : rechargement automatique horaire en douceur

Sous Ubuntu 22.04, la combinaison `gnome-shell 42.9 + X11 + NVIDIA` souffre d'une fuite mémoire lente. Après quelques jours sans déconnexion, le processus `gnome-shell` dépasse facilement `3GiB` (avant mon diagnostic, il avait atteint `3,632MiB`, dont `2,985MiB` poussés dans le Swap), ce qui provoque un swapping fréquent et des saccades au changement de fenêtre.

Commencez par inspecter la mémoire et désactiver les extensions afin d'écarter une fuite liée à une extension précise :

```bash
# Consulter la mémoire physique et le Swap utilisés par gnome-shell
pid="$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"
grep -E '^(VmRSS|VmSwap):' "/proc/${pid}/status"

# Si vous suspectez une extension, désactivez-les toutes puis isolez-la une par une
gnome-extensions list --enabled | while read -r ext; do gnome-extensions disable "$ext"; done
```

Si `gnome-shell` continue d'enfler lentement même sans extensions, vous pouvez mettre en place un script de garde périodique via `systemd --user` sous X11. Il ne déclenche un rechargement que lorsque `VmRSS + VmSwap >= 1536MiB` et que l'écran est verrouillé ou inactif (clavier/souris) depuis au moins 5 minutes : il passe donc pratiquement inaperçu pendant le travail.

Le script utilise volontairement `kill -TERM <MainPID>` plutôt que les classiques `killall -HUP` ou `kill -9` : d'après mes tests, GNOME 42.9 désactive `org.gnome.Shell.Eval` et ne traite pas `SIGHUP` comme un signal de rechargement. Avec `SIGTERM`, le processus se termine proprement (exit 0), puis `org.gnome.Shell@x11.service` (configuré par défaut avec `Restart=always` et `RestartSec=0ms`) le relance aussitôt sans casse : aucun coredump, aucun terminal coupé, et aucun déclenchement de `OnFailure` qui désactiverait toutes les extensions.

Créez `~/.local/bin/gnome-shell-mem-guard.sh` et rendez-le exécutable (`chmod +x`) :

```bash
#!/usr/bin/env bash
# Actif uniquement sous X11 : recharge proprement gnome-shell si VmRSS+VmSwap dépasse le seuil et que la session est verrouillée/inactive
set -euo pipefail

readonly THRESHOLD_MB="${THRESHOLD_MB:-1536}"
readonly MIN_IDLE_SEC="${MIN_IDLE_SEC:-300}"
DRY_RUN=0
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=1
fi

log() { printf '[gnome-shell-mem-guard] %s\n' "$*"; }

# Ignorer automatiquement sous Wayland pour éviter de fermer toute la session et toutes les fenêtres
if ! systemctl --user is-active --quiet org.gnome.Shell@x11.service; then
  log "Skip: org.gnome.Shell@x11.service is not active (non-X11 session)."
  exit 0
fi

pid="$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service 2>/dev/null || true)"
if [[ -z "$pid" || "$pid" == "0" || ! -r "/proc/${pid}/status" ]]; then
  log "Skip: unable to locate active gnome-shell PID."
  exit 0
fi

total_mb="$(awk '/^VmRSS:/{r=$2} /^VmSwap:/{s=$2} END{printf "%d\n", int((r+s)/1024)}' "/proc/${pid}/status")"
if (( total_mb < THRESHOLD_MB )); then
  log "OK: gnome-shell (PID=${pid}) total=${total_mb}MiB < threshold=${THRESHOLD_MB}MiB."
  exit 0
fi

# Si la requête D-Bus échoue, supposer "non verrouillé, inactivité 0s" et reporter par prudence
locked=0
lock_out="$(gdbus call --session --dest org.gnome.ScreenSaver --object-path /org/gnome/ScreenSaver --method org.gnome.ScreenSaver.GetActive 2>/dev/null || true)"
if [[ "$lock_out" == *"(true,"* ]]; then
  locked=1
fi

idle_out="$(gdbus call --session --dest org.gnome.Mutter.IdleMonitor --object-path /org/gnome/Mutter/IdleMonitor/Core --method org.gnome.Mutter.IdleMonitor.GetIdletime 2>/dev/null || true)"
idle_ms="$(printf '%s' "$idle_out" | sed -En 's/.*uint64 ([0-9]+).*/\1/p')"
idle_sec=$(( ${idle_ms:-0} / 1000 ))

if (( locked == 0 && idle_sec < MIN_IDLE_SEC )); then
  log "Defer: total=${total_mb}MiB >= ${THRESHOLD_MB}MiB, user active (idle=${idle_sec}s)."
  exit 0
fi

if (( DRY_RUN == 1 )); then
  log "DRY-RUN: would send SIGTERM to PID=${pid} (total=${total_mb}MiB, locked=${locked}, idle=${idle_sec}s)."
  exit 0
fi

log "Reloading gnome-shell PID=${pid} (total=${total_mb}MiB, locked=${locked}, idle=${idle_sec}s)."
kill -TERM "$pid"
```

Créez ensuite les unités `~/.config/systemd/user/gnome-shell-mem-guard.service` et `.timer` :

```ini
# ~/.config/systemd/user/gnome-shell-mem-guard.service
[Unit]
Description=Reload GNOME Shell (X11) when memory exceeds threshold while idle/locked
After=graphical-session.target

[Service]
Type=oneshot
Environment=THRESHOLD_MB=1536
Environment=MIN_IDLE_SEC=300
ExecStart=%h/.local/bin/gnome-shell-mem-guard.sh
```

```ini
# ~/.config/systemd/user/gnome-shell-mem-guard.timer
[Unit]
Description=Hourly GNOME Shell (X11) memory leak guard timer

[Timer]
OnCalendar=hourly
RandomizedDelaySec=120
Persistent=false

[Install]
WantedBy=timers.target
```

Activez le timer et validez avec un premier essai `--dry-run` :

```bash
systemctl --user daemon-reload
systemctl --user enable --now gnome-shell-mem-guard.timer
~/.local/bin/gnome-shell-mem-guard.sh --dry-run
# Exemple de sortie réelle :
# [gnome-shell-mem-guard] OK: gnome-shell (PID=1544621) total=454MiB < threshold=1536MiB.

# Consulter l'historique des exécutions horaires
journalctl --user -u gnome-shell-mem-guard.service -n 20
```

Cette approche comporte deux limites réelles à garder en tête : premièrement, elle **s'applique uniquement aux sessions X11** (sous Wayland, envoyer `SIGTERM` à `gnome-shell` tue immédiatement tous les processus graphiques — le début du script vérifie donc la session et s'arrête automatiquement) ; deuxièmement, même si un rechargement X11 préserve les fenêtres et les terminaux, l'écran clignote en noir pendant `1~2` secondes, d'où l'importance de conserver la garde « écran verrouillé ou inactif 5 minutes » pour ne pas interrompre un enregistrement d'écran ou une session de code.

### 7.3 Utilisation GPU élevée avec `Blur my Shell` : coût et compromis de `hacks-level=3`

Si vous utilisez `Blur my Shell` (mesures ci-dessous effectuées avec la version v47 sous GNOME 42.9 ; l'implémentation interne diffère à partir de GNOME 45+) et que vous avez activé `hacks-level=3` pour obtenir un terminal en verre dépoli, jetez un œil à `_update_clipped_redraws` dans `~/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/extension.js`. Lorsque `HACKS_LEVEL === 3`, l'extension appelle `Meta.add_clutter_debug_flags(..., DISABLE_CLIPPED_REDRAWS, null)`, ce qui désactive le redessin partiel du compositeur : même le simple clignotement d'un curseur déclenche alors un rafraîchissement complet de l'écran.

Test isolé des paramètres de l'extension sur la même RTX 4060 Ti : en désactivant `hacks-level=3` et en passant à un flou statique pour la barre supérieure et le Dock, l'utilisation GPU chute de `37% / 1211MiB` à `17~20% / 979MiB`. Pour conserver l'effet verre dépoli dans le terminal tout en divisant la charge GPU par deux, le compromis le plus simple consiste à ramener `hacks-level` de `3` à `1` tout en laissant le flou des applications activé :

```bash
dconf write /org/gnome/shell/extensions/blur-my-shell/hacks-level 1
dconf write /org/gnome/shell/extensions/blur-my-shell/applications/blur true
```

Si vous privilégiez le rendu dynamique d'origine et disposez d'une marge confortable côté GPU, vous pouvez simplement garder `hacks-level=3` et vous appuyer sur la garde mémoire horaire de la section 7.2.

### 7.4 Comparatif mesuré sur 14,5 heures de fonctionnement nocturne avant / après

Voici les mesures globales relevées après 14,5 heures de fonctionnement continu de nuit, une fois `orca` désinstallé et la garde mémoire de la section 7.2 activée, tout en **conservant le flou dynamique complet de `Blur my Shell`** (ces chiffres reflètent la charge normale de toute la machine, à la différence du test isolé du niveau de flou en 7.3) :

| Indicateur mesuré | Avant optimisation | Après optimisation |
| :--- | :--- | :--- |
| Changements de contexte `cs` | `43k~66k/s` | `23k~26k/s` (réduit de plus de moitié) |
| Interruptions système `in` | `24k~33k/s` | `15k~16.5k/s` |
| CPU inactif / charge 15 min | `82%~84%` / `2.37` | `90%~91%` / `1.58` |
| Mémoire totale `gnome-shell` (RSS+Swap) | `3,632MiB` | `451MiB` (après 14,5 h de nuit) |
| Utilisation GPU / température (avec flou) | `40%` / `55°C` | `36%` / `50°C` |
| Utilisation Swap `zram0` | `98%` (`15.3/15.6GiB`) | `88%` (`13.7/15.6GiB`) |

Dernier point : si le Swap `zram0` reste au-dessus de 80 % après avoir assaini le bureau, le coupable n'est généralement plus `gnome-shell`. Vérifiez en priorité avec `ps` ou `smem` la consommation mémoire de vos navigateurs multi-onglets, IDE et conteneurs locaux résidents.

### 7.5 X11 vs Wayland et rechargement manuel des extensions

Ubuntu 22.04 utilise Wayland par défaut, mais certaines extensions visuelles et d'anciens outils offrent une meilleure compatibilité sous X11 (modifiable via l'icône d'engrenage en bas à droite de l'écran de connexion). Après l'installation manuelle d'une extension ou pour recharger immédiatement le bureau :

- **X11** : envoyez de préférence `SIGTERM` afin que systemd relance GNOME Shell proprement (toutes les fenêtres ouvertes et les terminaux sont conservés) :
  ```bash
  kill -TERM "$(systemctl --user show -p MainPID --value org.gnome.Shell@x11.service)"
  ```
- **Wayland** : le rechargement à chaud du Shell n'est pas pris en charge ; déconnectez-vous puis reconnectez-vous après toute modification d'extension bas niveau.

---

## 8. Sauvegarde et restauration de la configuration

Une fois votre configuration terminée, exportez-la d'un bloc avec `dconf dump` (plus complet que des appels isolés à `gsettings get` et directement réimportable), en conservant également la liste de vos extensions :

```bash
# Exporter la liste des extensions actuellement activées
gnome-extensions list --enabled > ~/gnome-extensions.list

# Exporter intégralement la configuration bureau et extensions sous /org/gnome/
dconf dump /org/gnome/ > ~/gnome-dconf.ini
```

Sur un nouvel environnement, après avoir installé les extensions correspondantes, une seule commande suffit à restaurer l'ensemble de l'apparence, des raccourcis et des réglages de fenêtres :

```bash
dconf load /org/gnome/ < ~/gnome-dconf.ini
```

---

> **Pour aller plus loin (série avancée de bout en bout)** : si vous souhaitez prolonger cette configuration avec un environnement unifié sur Ubuntu 22.04 / 24.04 couvrant le **menu GRUB, Plymouth, l'écran de connexion GDM, le bureau en verre dépoli sombre, les polices à chasse fixe mixtes avec `fcitx5`, ainsi que le terminal CLI / Qt5 / VS Code & Cursor / Chrome** — tout en résolvant les divergences de transparence entre Nautilus et Nemo ou les conflits de priorité `fontconfig` — poursuivez avec la série complète 👉 [Configuration Poste Ubuntu — Sommaire](/fr/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/).

---

*Dernière mise à jour : 2026-12-17*
---

## Navigation dans la série

- Sommaire : [Configuration Poste Ubuntu — Sommaire](/fr/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- Article suivant : [Bureau Ubuntu GNOME en verre dépoli sombre et unification de la transparence Nautilus / Nemo (22.04 / 24.04)](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)
