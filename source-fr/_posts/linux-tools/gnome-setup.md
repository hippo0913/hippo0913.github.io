---
title: "Guide de configuration de l'environnement de bureau GNOME sous Ubuntu 22.04"
date: 2026-04-02 16:00:00
updated: 2026-11-30 21:35:00
tags:
  - Environnement Linux
categories:
  - Outils Linux
series: ubuntu-gnome
series_index: 1
description: "Guide de configuration de l'environnement de bureau sous Ubuntu 22.04 / GNOME 42.9 / X11 : extensions GNOME recommandées, thèmes et apparence, réglages gsettings courants et pièges rencontrés."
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

# Redémarrer GNOME Shell (uniquement sous X11 ; sous Wayland, se déconnecter puis se reconnecter)
killall -HUP gnome-shell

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

## 7. Pièges rencontrés et solutions

### 7.1 Consommation mémoire excessive de GNOME Shell

```bash
# Consulter la consommation mémoire
ps aux | grep gnome-shell

# Diagnostic de conflit d'extensions : tout désactiver d'abord, puis réactiver une par une
gnome-extensions list --enabled | while read ext; do gnome-extensions disable "$ext"; done
# Puis les réactiver une par une pour identifier celle qui consomme la mémoire
```

### 7.2 X11 vs Wayland

Ubuntu 22.04 utilise Wayland par défaut, mais certaines extensions (comme les effets Compiz) offrent une meilleure compatibilité sous X11. Vous pouvez basculer de session via l'icône d'engrenage en bas à droite de l'écran de connexion :

- **X11** : `killall -HUP gnome-shell` permet de redémarrer GNOME Shell à chaud ; excellente compatibilité des extensions
- **Wayland** : plus sécurisé et plus fluide, mais certaines extensions sont incompatibles et un crash du Shell impose une reconnexion

Si vous utilisez des extensions de type Compiz, il est conseillé de passer sur X11.

### 7.3 Une extension installée ne prend pas effet

Les extensions installées manuellement nécessitent un redémarrage de GNOME Shell pour être détectées :
- X11 : `killall -HUP gnome-shell`
- Wayland : déconnectez-vous puis reconnectez-vous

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

*Dernière mise à jour : 2026-11-30*
---

## Navigation dans la série

- Sommaire : [Configuration Poste Ubuntu — Sommaire](/fr/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/)
- Article suivant : [Bureau Ubuntu GNOME en verre dépoli sombre et unification de la transparence Nautilus / Nemo (22.04 / 24.04)](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/)
