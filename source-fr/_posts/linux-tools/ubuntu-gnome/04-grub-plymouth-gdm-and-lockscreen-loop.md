---
title: "Boucle complète de GRUB, Plymouth et GDM jusqu'à l'écran de verrouillage : personnalisation non destructive et rollback en une commande"
date: 2026-12-03 18:40:00
updated: 2026-12-03 22:05:00
tags:
  - Environnement Linux
categories:
  - Outils Linux
series: ubuntu-gnome
series_index: 5
description: "Dernière pièce du puzzle du démarrage jusqu'à l'écran de verrouillage : thème GRUB Tela Sunset et dépannage du rendu JPEG progressif, démarrage sombre Plymouth bgrt, personnalisation non destructive de GDM via update-alternatives, piège Bash trap RETURN, liaison avec l'écran de verrouillage et matrice globale de rollback en une commande."
cover: /img/ubuntu-gnome/04-boot-loop-cover.webp
---

Les trois articles précédents ont déjà peaufiné 99 % de l'expérience bureau une fois la session ouverte : verre dépoli sur le bureau, cohérence des deux gestionnaires de fichiers, typographie mixte latin/CJK et méthode de saisie, ainsi que l'harmonisation du terminal, de Qt5, des éditeurs et de Chrome sur le même socle visuel sombre et dépoli. Pourtant, dès que l'on redémarre le poste ou que l'on appuie sur `Super+L` pour verrouiller la session, la rupture visuelle saute immédiatement aux yeux : un menu GRUB en mode texte noir, un écran de démarrage par défaut abrupt, l'invariable fenêtre de connexion GDM violet-magenta d'Ubuntu et un écran de verrouillage sec sans transition floutée.

Si une personnalisation en espace utilisateur qui tourne mal se rattrape au pire en changeant de thème ou en restaurant `~/.config`, toucher à la couche d'amorçage et au gestionnaire d'affichage est une tout autre affaire : une mauvaise configuration peut laisser le système bloqué sur un écran noir ou empêcher l'ouverture de la session graphique. Ce volet pose donc d'emblée une règle d'or absolue pour toute intervention au niveau système : **ne jamais écraser brutalement un fichier géré par un paquet système ; chaque modification passe par un mécanisme d'extension officiel ou un chemin isolé, et dispose d'un rollback `--restore` en une commande vers l'état d'origine**.

<!-- more -->

---

## Architecture de démarrage et de rollback de bout en bout

De l'appui sur le bouton d'alimentation jusqu'au verrouillage quotidien de la session, un bureau Linux traverse cinq étapes successives : **menu d'amorçage GRUB → écran de démarrage noyau Plymouth → écran de connexion système GDM → bureau utilisateur GNOME → écran de verrouillage en espace utilisateur**.

Pour conserver tout au long du parcours la même ambiance sombre bleu-violet d'île au coucher du soleil tout en réduisant le risque système au strict minimum, l'ensemble repose sur une architecture « empilement positif par couches + points de rollback indépendants » :

{% mermaid %}
flowchart LR
    G["GRUB (Tela Sunset)"] --> P["Plymouth (démarrage sombre bgrt)"]
    P --> GDM["GDM (gresource indépendant via update-alternatives)"]
    GDM --> D["GNOME Desktop (Fluent + Blur)"]
    D --> L["Écran de verrouillage (unlockDialogBackground)"]
    L --> D

    RB1["Rollback : apply-boot-theme.sh --restore"] -.-> G
    RB1 -.-> P
    RB2["Rollback : apply-gdm-theme.sh --restore"] -.-> GDM
    RB3["Rollback : restore.sh et dconf reset"] -.-> D
    RB3 -.-> L
{% endmermaid %}

Les frontières entre chaque couche restent parfaitement nettes :
- **Couche d'amorçage (GRUB + Plymouth)** : entièrement pilotée par `apply-boot-theme.sh`, qui conserve une sauvegarde de l'état d'origine avant toute écriture, propose `--keep-plymouth` pour préserver l'animation existante et `--restore` pour tout remettre à neuf ;
- **Couche de connexion système (GDM)** : compilation d'un fichier `.gresource` autonome placé dans `/usr/local/share/gnome-shell/` et monté via le mécanisme natif `update-alternatives` d'Ubuntu, sans toucher un seul octet des fichiers fournis par les paquets ;
- **Couche de session utilisateur (bureau + écran de verrouillage)** : tout vit dans `$HOME` et le `dconf` utilisateur, restaurable en quelques secondes via le script `restore.sh` et la sauvegarde `dconf` mis en place dans le premier volet avancé.

Passons maintenant en revue chaque maillon, commandes pratiques et pièges rencontrés à l'appui.

---

## Maillon 1 : personnalisation du menu GRUB et piège du rendu Progressive JPEG

### 1. Choix du thème et isolation du répertoire

Pour GRUB, nous retenons **Tela (1080p)** issu du dépôt `vinceliuice/grub2-themes` (du même auteur que `Fluent` et `Colloid`), apprécié pour sa liste centrée très sobre et ses icônes système plates. Afin d'éviter tout mélange avec les répertoires par défaut du système, nous le déployons dans un dossier dédié `/boot/grub/themes/tela-sunset/`, puis nous remplaçons l'image de fond par le même visuel nocturne d'île au coucher du soleil utilisé sur le bureau : `twilight-island-sea.jpg`.

```bash
git clone --depth=1 https://github.com/vinceliuice/grub2-themes.git /tmp/grub2-themes
sudo mkdir -p /boot/grub/themes/tela-sunset
sudo cp -r /tmp/grub2-themes/common/* /boot/grub/themes/tela-sunset/
sudo cp -r /tmp/grub2-themes/config/theme-1080p.txt /boot/grub/themes/tela-sunset/theme.txt
sudo cp -r /tmp/grub2-themes/assets/assets-color/icons-1080p /boot/grub/themes/tela-sunset/icons
sudo cp -r /tmp/grub2-themes/assets/assets-select/select-1080p/* /boot/grub/themes/tela-sunset/
```

### 2. Piège classique : pourquoi copier le fond d'écran brut dans GRUB provoque-t-il un écran noir ?

Copier directement `~/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg` vers `/boot/grub/themes/tela-sunset/background.jpg` semble être la voie la plus simple, mais en pratique cela échoue net pour deux raisons :

1. **Un fichier original de 11 Mo** : GRUB s'exécute avant que le noyau ne prenne en charge l'accélération matérielle ; décoder en logiciel sur un seul cœur CPU une image haute définition de 11 Mo ralentit l'apparition du menu et sollicite inutilement le framebuffer vidéo ;
2. **La cause racine décisive — le format Progressive JPEG (encodage progressif)** : de nombreux fonds d'écran haute résolution sont encodés en JPEG progressif (en-tête `SOF2`, rendu en plusieurs passes) pour le web. Or le décodeur d'images minimaliste intégré à GRUB (module `jpeg`) ne gère de façon fiable que le format standard **Baseline JPEG (`SOF0`)**. Face à un JPEG progressif, le décodage échoue fréquemment : les entrées du menu flottent alors sur un fond noir uni, voire l'arrière-plan du thème disparaît complètement.

La commande `file` permet de vérifier instantanément l'encodage :

```bash
file ~/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg
# Si la sortie contient "progressive", le passer tel quel à GRUB provoquera très probablement un écran noir
```

### 3. Prétraitement Python Pillow : recadrage + assombrissement + sortie Baseline forcée

La méthode la plus fiable consiste à standardiser l'image en trois étapes à l'aide de Python et Pillow (`PIL`) :
- **Recadrage centré en `1920x1080`** : correspond exactement à `GRUB_GFXMODE=1920x1080` pour éviter tout redimensionnement approximatif par GRUB au démarrage ;
- **Assombrissement léger à `0.78`** : `ImageEnhance.Brightness(...).enhance(0.78)` atténue les hautes lumières afin de préserver les nuances crépusculaires tout en garantissant la parfaite lisibilité du texte blanc du menu ;
- **Sortie Baseline JPEG forcée (`progressive=False`)** : en test réel, la taille passe de **11 Mo** à environ **246 Ko**, pour un affichage instantané dès le démarrage à froid.

```python
#!/usr/bin/env python3
"""Prétraiter un fond d'écran HD en JPEG Baseline 1080p lisible en toute sécurité par GRUB."""
import sys
from pathlib import Path
from PIL import Image, ImageEnhance, ImageOps

def prepare_grub_background(src: str, dst: str, size=(1920, 1080), brightness=0.78):
    with Image.open(src) as img:
        img = img.convert("RGB")
        resample = getattr(Image, "Resampling", Image).LANCZOS
        fitted = ImageOps.fit(img, size, method=resample, centering=(0.5, 0.5))
        darkened = ImageEnhance.Brightness(fitted).enhance(brightness)
        Path(dst).parent.mkdir(parents=True, exist_ok=True)
        darkened.save(
            dst,
            format="JPEG",
            quality=88,
            optimize=True,
            progressive=False,      # Critique : forcer le JPEG Baseline pour éviter un écran noir au décodage GRUB
            subsampling="4:2:0",
        )

if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage : prepare_grub_bg.py <fond-source> <chemin-sortie>")
    prepare_grub_background(sys.argv[1], sys.argv[2])
```

Une fois la conversion terminée, vérifiez immédiatement l'encodage et la taille du fichier :

```bash
file /boot/grub/themes/tela-sunset/background.jpg
ls -lh /boot/grub/themes/tela-sunset/background.jpg
```

Dès que la sortie mentionne `baseline` pour une taille autour de **246 Ko**, l'image est prête pour GRUB.

### 4. Configuration testée de `/etc/default/grub`

Vérifiez ensuite ces 4 paramètres clés dans `/etc/default/grub` (pour éviter qu'Ubuntu en mono-OS ne masque le menu par défaut et pour verrouiller la résolution graphique en 1080p) :

```ini
GRUB_TIMEOUT_STYLE=menu
GRUB_TIMEOUT=3
GRUB_GFXMODE=1920x1080
GRUB_THEME="/boot/grub/themes/tela-sunset/theme.txt"
```

Après enregistrement, exécutez impérativement `sudo update-grub` pour regénérer `/boot/grub/grub.cfg`.

![Rendu du thème GRUB Tela 1080p île au coucher du soleil (reconstitution fidèle à partir des ressources et de la mise en page réelles de /boot/grub/themes/tela-sunset/)](/img/ubuntu-gnome/04-grub-tela-sunset.webp)

---

## Maillon 2 : animation de démarrage sombre minimaliste Plymouth et `apply-boot-theme.sh`

Une fois le compte à rebours GRUB écoulé et l'initialisation du noyau lancée, **Plymouth** (le service d'affichage graphique du démarrage Linux) prend le relais.

Plutôt que d'empiler des thèmes tiers lourds qui saccadent facilement, la solution la plus élégante et la moins intrusive reste le thème natif **`bgrt`** : il lit directement le logo constructeur stocké dans la table UEFI ACPI BGRT (*Boot Graphics Resource Table*) de la carte mère et n'affiche dessous qu'un discret indicateur rotatif sur fond noir pur — une transition parfaitement fluide entre un GRUB sombre et un GDM sombre.

Manuellement, le basculement tient en deux commandes :

```bash
sudo update-alternatives --set default.plymouth /usr/share/plymouth/themes/bgrt/bgrt.plymouth
sudo update-initramfs -u
```

Pour industrialiser le traitement du fond d'écran GRUB, la réécriture idempotente de `/etc/default/grub`, le passage à Plymouth et le mécanisme de sauvegarde/rollback, tout est regroupé dans `apply-boot-theme.sh` :
- **Instantané automatique à la première exécution** : l'original `/etc/default/grub` et la cible initiale de `default.plymouth` sont sauvegardés dans `/var/backups/ubuntu-gnome-boot-theme/` sans jamais être écrasés lors des exécutions suivantes ;
- **Option `--keep-plymouth`** : si vous préférez conserver votre animation de démarrage actuelle ou si votre machine ne dispose pas de logo UEFI BGRT, ce drapeau applique uniquement GRUB sans toucher à l'`initramfs` ;
- **Rollback en une commande `--restore`** : restaure `/etc/default/grub`, supprime le répertoire de thème personnalisé, rétablit l'alternative Plymouth d'origine et relance automatiquement `update-grub` ainsi que `update-initramfs -u`.

<details>
<summary>Afficher le script complet apply-boot-theme.sh (avec --keep-plymouth et --restore)</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/var/backups/ubuntu-gnome-boot-theme"
GRUB_DEFAULT="/etc/default/grub"
THEME_DIR="/boot/grub/themes/tela-sunset"
BGRT_PLYMOUTH="/usr/share/plymouth/themes/bgrt/bgrt.plymouth"

KEEP_PLYMOUTH=false
RESTORE_MODE=false
WALLPAPER=""
THEME_SRC=""

usage() {
  cat <<'EOF'
Usage :
  sudo ./apply-boot-theme.sh --wallpaper <chemin-fond> --theme-src <repertoire-theme-tela> [--keep-plymouth]
  sudo ./apply-boot-theme.sh --restore

Options :
  --wallpaper <path>   Chemin du fond d'écran coucher de soleil source (assombri et converti automatiquement en JPEG baseline 1080p)
  --theme-src <dir>    Répertoire du thème Tela 1080p préparé (contenant theme.txt, icons/, etc.)
  --keep-plymouth      Configurer uniquement GRUB sans modifier l'animation de démarrage Plymouth actuelle
  --restore            Restaurer GRUB et Plymouth dans leur état antérieur en une commande
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "Erreur : veuillez exécuter ce script avec sudo." >&2
    exit 1
  fi
}

upsert_grub_kv() {
  local key="$1"
  local value="$2"
  if grep -qE "^#?${key}=" "${GRUB_DEFAULT}"; then
    sed -i -E "s|^#?${key}=.*|${key}=${value}|" "${GRUB_DEFAULT}"
  else
    printf '\n%s=%s\n' "${key}" "${value}" >> "${GRUB_DEFAULT}"
  fi
}

backup_state_once() {
  mkdir -p "${BACKUP_DIR}"
  if [[ ! -f "${BACKUP_DIR}/grub.orig" ]]; then
    cp -a "${GRUB_DEFAULT}" "${BACKUP_DIR}/grub.orig"
  fi
  if [[ ! -f "${BACKUP_DIR}/plymouth.orig" ]]; then
    if [[ -e /etc/alternatives/default.plymouth ]]; then
      readlink -f /etc/alternatives/default.plymouth > "${BACKUP_DIR}/plymouth.orig"
    else
      : > "${BACKUP_DIR}/plymouth.orig"
    fi
  fi
}

prepare_baseline_jpeg() {
  local src="$1"
  local dst="$2"
  python3 - "$src" "$dst" <<'PY'
import sys
from PIL import Image, ImageEnhance, ImageOps

src, dst = sys.argv[1], sys.argv[2]
with Image.open(src) as img:
    img = img.convert("RGB")
    resample = getattr(Image, "Resampling", Image).LANCZOS
    fitted = ImageOps.fit(img, (1920, 1080), method=resample, centering=(0.5, 0.5))
    darkened = ImageEnhance.Brightness(fitted).enhance(0.78)
    darkened.save(
        dst,
        format="JPEG",
        quality=88,
        optimize=True,
        progressive=False,
        subsampling="4:2:0",
    )
PY
}

do_restore() {
  if [[ ! -f "${BACKUP_DIR}/grub.orig" ]]; then
    echo "Fichier de sauvegarde ${BACKUP_DIR}/grub.orig introuvable ; restauration GRUB ignorée." >&2
  else
    cp -a "${BACKUP_DIR}/grub.orig" "${GRUB_DEFAULT}"
    rm -rf "${THEME_DIR}"
    update-grub
    echo "[OK] GRUB restauré à son état sauvegardé."
  fi

  if [[ -f "${BACKUP_DIR}/plymouth.orig" ]]; then
    local orig_plymouth
    orig_plymouth="$(cat "${BACKUP_DIR}/plymouth.orig")"
    if [[ -n "${orig_plymouth}" && -f "${orig_plymouth}" ]]; then
      update-alternatives --set default.plymouth "${orig_plymouth}"
    else
      update-alternatives --auto default.plymouth || true
    fi
    update-initramfs -u
    echo "[OK] Plymouth et initramfs restaurés."
  fi
}

do_apply() {
  if [[ -z "${WALLPAPER}" || ! -f "${WALLPAPER}" ]]; then
    echo "Erreur : veuillez indiquer un fichier de fond d'écran valide via --wallpaper." >&2
    exit 1
  fi
  if [[ -z "${THEME_SRC}" || ! -f "${THEME_SRC}/theme.txt" ]]; then
    echo "Erreur : veuillez indiquer un répertoire de thème Tela contenant theme.txt via --theme-src." >&2
    exit 1
  fi

  backup_state_once

  rm -rf "${THEME_DIR}"
  mkdir -p "${THEME_DIR}"
  cp -r "${THEME_SRC}/." "${THEME_DIR}/"

  prepare_baseline_jpeg "${WALLPAPER}" "${THEME_DIR}/background.jpg"
  chmod 0644 "${THEME_DIR}/background.jpg"

  upsert_grub_kv "GRUB_TIMEOUT_STYLE" "menu"
  upsert_grub_kv "GRUB_TIMEOUT" "3"
  upsert_grub_kv "GRUB_GFXMODE" "1920x1080"
  upsert_grub_kv "GRUB_THEME" "\"${THEME_DIR}/theme.txt\""

  update-grub
  echo "[OK] Thème GRUB Tela Sunset activé :"
  file "${THEME_DIR}/background.jpg"

  if [[ "${KEEP_PLYMOUTH}" == "false" ]]; then
    if [[ -f "${BGRT_PLYMOUTH}" ]]; then
      update-alternatives --set default.plymouth "${BGRT_PLYMOUTH}"
      update-initramfs -u
      echo "[OK] Plymouth basculé sur le thème minimal sombre bgrt et initramfs mis à jour."
    else
      echo "Info : ${BGRT_PLYMOUTH} introuvable ; thème Plymouth actuel conservé."
    fi
  else
    echo "[SKIP] --keep-plymouth spécifié ; animation de démarrage d'origine conservée."
  fi
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --wallpaper)
      WALLPAPER="${2:-}"
      shift 2
      ;;
    --theme-src)
      THEME_SRC="${2:-}"
      shift 2
      ;;
    --keep-plymouth)
      KEEP_PLYMOUTH=true
      shift
      ;;
    --restore)
      RESTORE_MODE=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Argument inconnu : $1" >&2
      usage
      exit 1
      ;;
  esac
done

require_root
if [[ "${RESTORE_MODE}" == "true" ]]; then
  do_restore
else
  do_apply
fi
```

</details>

---

## Maillon 3 : personnalisation non destructive de GDM (`update-alternatives` + isolation des permissions)

### 1. Règle d'or : pourquoi ne jamais écraser le `.gresource` des paquets système ?

De nombreux tutoriels anciens proposent, pour personnaliser l'écran de connexion d'Ubuntu, d'exécuter directement :

```bash
# ❌ Contre-exemple : ne faites surtout pas cela !
sudo cp custom.gresource /usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource
```

Cette approche destructive présente deux défauts majeurs :
1. **Écrasement silencieux lors des mises à jour** : `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource` appartient au paquet système `yaru-theme-gnome-shell` ; au prochain `apt upgrade`, votre thème est silencieusement remplacé par le violet d'origine ;
2. **Écran noir au moindre accroc** : une erreur de syntaxe CSS ou une icône manquante dans le manifeste suffit à faire échouer le démarrage de GDM, obligeant à basculer sur un TTY et réinstaller le paquet `.deb` en urgence.

Or Ubuntu fournit déjà le mécanisme standard **`update-alternatives`** dédié à GDM (lien cible `/usr/share/gnome-shell/gdm-theme.gresource`). Il suffit de compiler notre thème personnalisé dans un fichier totalement indépendant `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource` avec une priorité supérieure aux entrées par défaut. En cas de rollback, un simple `update-alternatives --remove` ramène instantanément au thème Yaru d'usine, sans résidu et à l'abri des mises à jour.

### 2. Démarche non destructive en trois étapes

#### Étape 1 : extraire les ressources Yaru d'origine, injecter le CSS et compiler de façon autonome

Les styles de GDM sont empaquetés dans une archive binaire GResource (GLib). À l'aide de l'outil natif `gresource`, nous extrayons l'intégralité de `/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource` dans un répertoire temporaire, nous y ajoutons notre fond d'écran traité `gdm-sunset-bg.jpg`, puis nous ajoutons en fin de feuille de style nos règles sombres dépolies pour `#lockDialogGroup` et `.login-dialog` :

```css
/* Ajouter à la fin de la feuille de style du thème GDM décompressé */
#lockDialogGroup {
  background: #141720 url(resource:///org/gnome/shell/theme/gdm-sunset-bg.jpg);
  background-repeat: no-repeat;
  background-size: cover;
  background-position: center;
}

.login-dialog {
  background-color: rgba(20, 23, 32, 0.42);
}

.login-dialog .login-dialog-user-list-view,
.login-dialog .login-dialog-prompt-layout {
  background-color: rgba(24, 28, 38, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  padding: 20px 24px;
}

.login-dialog StEntry {
  background-color: rgba(16, 19, 27, 0.85);
  border: 1px solid rgba(153, 193, 241, 0.35);
  border-radius: 10px;
}
```

On génère ensuite automatiquement le manifeste `.gresource.xml` listant tous les fichiers d'origine ainsi que `gdm-sunset-bg.jpg`, puis on compile le tout avec `glib-compile-resources` (fourni par `libglib2.0-dev-bin`) vers la cible indépendante `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`.

#### Étape 2 : enregistrer via `update-alternatives` et vérifier la chaîne

Enregistrez le fichier compilé comme candidat prioritaire pour `gdm-theme.gresource` (priorité **`50`**, supérieure au **`15`** de Yaru et au **`10`** du thème GNOME Shell par défaut) :

```bash
sudo update-alternatives --install \
  /usr/share/gnome-shell/gdm-theme.gresource \
  gdm-theme.gresource \
  /usr/local/share/gnome-shell/gdm-sunset-theme.gresource 50
```

Contrôlez immédiatement la chaîne de liens avec `--display` :

```bash
update-alternatives --display gdm-theme.gresource
```

La sortie doit confirmer que le mode automatique pointe vers `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`, tandis que les entrées d'usine (`15` et `10`) restent intactes :

```text
gdm-theme.gresource - mode automatique
  le meilleur lien de version est /usr/local/share/gnome-shell/gdm-sunset-theme.gresource.
 le lien pointe actuellement vers /usr/local/share/gnome-shell/gdm-sunset-theme.gresource
  le lien gdm-theme.gresource pointe vers /usr/share/gnome-shell/gdm-theme.gresource
/usr/local/share/gnome-shell/gdm-sunset-theme.gresource - priorité 50
/usr/share/gnome-shell/gnome-shell-theme.gresource - priorité 10
/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource - priorité 15
```

#### Étape 3 : gérer l'isolation des permissions et la base `dconf` dédiée à GDM

Après avoir mis en place le `.gresource`, on constate souvent que l'écran de connexion conserve le gros pointeur noir par défaut et n'utilise pas la police `Inter`. La cause tient à **l'isolation des permissions Linux** : GDM tourne sous l'utilisateur système restreint `gdm`, alors qu'Ubuntu restreint par défaut les droits de `/home/<user>` à `750`. Le processus `gdm` n'a donc aucun droit de lecture dans `~/.local/share/icons` ni dans `~/.local/share/fonts`.

La solution est très propre : copier uniquement le jeu minimal de polices et le curseur nécessaires à GDM dans des répertoires système en lecture seule :
1. **Thème de curseur** : copier `Bibata-Modern-Ice` dans `/usr/share/icons/Bibata-Modern-Ice` ;
2. **Polices latin/CJK** : copier `Inter` (les 2 polices variables : `Inter[opsz,wght].ttf` et `Inter-Italic[opsz,wght].ttf`) et `HarmonyOS Sans SC` (les 4 graisses `Light` / `Regular` / `Medium` / `Bold`) dans `/usr/local/share/fonts/gdm-ui/`, normaliser les permissions en `0644`/`0755`, puis reconstruire le cache système via `sudo fc-cache -fv` ;
3. **Écrire le fichier de surcharge `dconf` dédié à GDM** `/etc/dconf/db/gdm.d/01-custom-theme` (voici les 6 lignes validées en production) :

```ini
[org/gnome/desktop/interface]
color-scheme='prefer-dark'
cursor-theme='Bibata-Modern-Ice'
font-name='Inter 10'
font-antialiasing='rgba'
font-hinting='slight'
```

Vérifiez que `/etc/dconf/profile/gdm` contient bien `system-db:gdm`, puis exécutez `sudo dconf update` pour compiler le fragment texte dans la base binaire `/etc/dconf/db/gdm`.

### 3. Post-mortem scripting : quand Bash `set -u` percute `local` + `trap RETURN`

Lors de l'automatisation de cette chaîne GDM, j'ai rencontré un piège Bash particulièrement sournois qui mérite un détour dédié.

**Symptôme** : le script débute par le mode strict habituel `set -euo pipefail`. Dans la sous-fonction chargée de compiler le `.gresource`, j'avais écrit un nettoyage automatique du répertoire temporaire en apparence très élégant :

```bash
# ❌ Piège à éviter : la sortie de fonction déclenche facilement "workdir: variable sans liaison"
build_gresource() {
  local workdir
  workdir="$(mktemp -d)"
  trap 'rm -rf "$workdir"' RETURN
  # ... extraction, injection de style, compilation ...
}

build_gresource && install_alternative && update_gdm_dconf
```

À l'exécution, `build_gresource` compilait bien le `.gresource`, mais le script plantait brutalement au retour d'une fonction suivante :

```text
./apply-gdm-theme.sh: line 42: workdir: variable sans liaison
```

(soit `workdir: unbound variable` en locale anglaise), interrompant net toute la chaîne `&& install_alternative && update_gdm_dconf`.

**Cause racine** :
1. Un `trap` Bash n'est pas une fermeture lexicale (*closure*) : son expression est **évaluée dans la portée dynamique au moment du déclenchement** ;
2. `trap '...' RETURN` ne dispose que d'un unique emplacement global par processus Shell et **ne se réinitialise pas automatiquement après le premier retour de fonction** : dès que la fonction suivante retourne à son tour (ou à la sortie d'un `source`), le `trap RETURN` se redéclenche ;
3. À cet instant, la variable `local workdir` d'origine n'existe plus ; avec `set -u` (`nounset`) actif, la réévaluation de `"$workdir"` déclenche une erreur fatale de variable non liée.

**Correction définitive** :
- **Approche recommandée (claire et sans effet de bord)** : ne jamais lier un `trap RETURN` à une variable `local` ; privilégier un **nettoyage explicite en fin de fonction** couplé à une variable globale de script `WORK_DIR=""` et un `trap cleanup EXIT` au niveau du processus ;
- **Alternative (si vous tenez absolument à `trap RETURN`)** : utiliser une expansion défensive `${workdir:-}` et désarmer le trap immédiatement au premier déclenchement via `trap - RETURN`.

```bash
# ✅ Approche recommandée : variable globale au script + trap EXIT, évite le piège de portée du trap RETURN
WORK_DIR=""
cleanup() {
  if [[ -n "${WORK_DIR:-}" && -d "${WORK_DIR}" ]]; then
    rm -rf "${WORK_DIR}"
  fi
}
trap cleanup EXIT

build_gresource() {
  WORK_DIR="$(mktemp -d)"
  # ... extraction, injection de style, compilation ...
  rm -rf "${WORK_DIR}"
  WORK_DIR=""
}
```

### 4. Script complet de déploiement GDM non destructif avec rollback `--restore`

Voici le script `apply-gdm-theme.sh` complet, anonymisé et directement réutilisable, qui applique toutes les règles de sûreté ci-dessus :

<details>
<summary>Afficher le script complet de déploiement GDM non destructif et rollback --restore</summary>

```bash
#!/usr/bin/env bash
set -euo pipefail

YARU_GRESOURCE="/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource"
CUSTOM_GRESOURCE="/usr/local/share/gnome-shell/gdm-sunset-theme.gresource"
ALT_LINK="/usr/share/gnome-shell/gdm-theme.gresource"
ALT_NAME="gdm-theme.gresource"
ALT_PRIORITY="50"

GDM_DCONF_PROFILE="/etc/dconf/profile/gdm"
GDM_DCONF_FILE="/etc/dconf/db/gdm.d/01-custom-theme"
GDM_FONT_DIR="/usr/local/share/fonts/gdm-ui"
SYS_ICON_DIR="/usr/share/icons/Bibata-Modern-Ice"

WALLPAPER=""
USER_HOME=""
RESTORE_MODE=false
WORK_DIR=""

cleanup() {
  if [[ -n "${WORK_DIR:-}" && -d "${WORK_DIR}" ]]; then
    rm -rf "${WORK_DIR}"
  fi
}
trap cleanup EXIT

usage() {
  cat <<'EOF'
Usage :
  sudo ./apply-gdm-theme.sh --wallpaper <chemin-fond> [--user-home <repertoire-utilisateur>]
  sudo ./apply-gdm-theme.sh --restore

Description :
  - Ne modifie aucun fichier .gresource fourni par les paquets système ;
  - Écrit le résultat dans /usr/local/share/gnome-shell/gdm-sunset-theme.gresource et le monte via update-alternatives ;
  - Copie automatiquement le curseur Bibata-Modern-Ice et les polices Inter / HarmonyOS Sans SC dans un répertoire système en lecture seule pour contourner l'isolation des permissions de gdm.
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "Erreur : veuillez exécuter ce script avec sudo." >&2
    exit 1
  fi
}

check_deps() {
  local cmd
  for cmd in gresource glib-compile-resources update-alternatives dconf fc-cache python3; do
    if ! command -v "${cmd}" >/dev/null 2>&1; then
      echo "Commande requise manquante : ${cmd} (installez d'abord libglib2.0-dev-bin, dconf-cli, fontconfig, python3-pil)" >&2
      exit 1
    fi
  done
}

resolve_user_home() {
  if [[ -n "${USER_HOME}" ]]; then
    return
  fi
  if [[ -n "${SUDO_USER:-}" ]]; then
    USER_HOME="$(getent passwd "${SUDO_USER}" | cut -d: -f6)"
  else
    USER_HOME="${HOME}"
  fi
}

prepare_gdm_wallpaper() {
  local src="$1"
  local dst="$2"
  python3 - "$src" "$dst" <<'PY'
import sys
from PIL import Image, ImageEnhance, ImageOps

src, dst = sys.argv[1], sys.argv[2]
with Image.open(src) as img:
    img = img.convert("RGB")
    resample = getattr(Image, "Resampling", Image).LANCZOS
    fitted = ImageOps.fit(img, (1920, 1080), method=resample, centering=(0.5, 0.5))
    darkened = ImageEnhance.Brightness(fitted).enhance(0.78)
    darkened.save(dst, format="JPEG", quality=90, optimize=True, progressive=False)
PY
}

build_gresource() {
  if [[ ! -f "${YARU_GRESOURCE}" ]]; then
    echo "Erreur : fichier ressource Yaru de base introuvable : ${YARU_GRESOURCE}" >&2
    exit 1
  fi

  WORK_DIR="$(mktemp -d)"
  local theme_root="${WORK_DIR}/theme"
  mkdir -p "${theme_root}"

  while IFS= read -r res_path; do
    local rel_path="${res_path#/org/gnome/shell/theme/}"
    mkdir -p "${theme_root}/$(dirname "${rel_path}")"
    gresource extract "${YARU_GRESOURCE}" "${res_path}" > "${theme_root}/${rel_path}"
  done < <(gresource list "${YARU_GRESOURCE}")

  prepare_gdm_wallpaper "${WALLPAPER}" "${theme_root}/gdm-sunset-bg.jpg"

  local css_patch
  css_patch="$(cat <<'CSS'

/* === Sunset Dark Frosted Glass GDM Patch === */
#lockDialogGroup {
  background: #141720 url(resource:///org/gnome/shell/theme/gdm-sunset-bg.jpg);
  background-repeat: no-repeat;
  background-size: cover;
  background-position: center;
}

.login-dialog {
  background-color: rgba(20, 23, 32, 0.42);
}

.login-dialog .login-dialog-user-list-view,
.login-dialog .login-dialog-prompt-layout {
  background-color: rgba(24, 28, 38, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 16px;
  padding: 20px 24px;
}

.login-dialog StEntry {
  background-color: rgba(16, 19, 27, 0.85);
  border: 1px solid rgba(153, 193, 241, 0.35);
  border-radius: 10px;
}
CSS
)"

  local target_css
  for target_css in gdm.css gdm3.css gnome-shell.css gnome-shell-dark.css; do
    if [[ -f "${theme_root}/${target_css}" ]]; then
      printf '%s\n' "${css_patch}" >> "${theme_root}/${target_css}"
    fi
  done

  local xml_file="${theme_root}/gdm-sunset-theme.gresource.xml"
  {
    echo '<?xml version="1.0" encoding="UTF-8"?>'
    echo '<gresources>'
    echo '  <gresource prefix="/org/gnome/shell/theme">'
    (cd "${theme_root}" && find . -type f ! -name "gdm-sunset-theme.gresource.xml" | sed 's|^\./||' | sort) | while IFS= read -r f; do
      printf '    <file>%s</file>\n' "${f}"
    done
    echo '  </gresource>'
    echo '</gresources>'
  } > "${xml_file}"

  mkdir -p "$(dirname "${CUSTOM_GRESOURCE}")"
  glib-compile-resources \
    --sourcedir="${theme_root}" \
    --target="${CUSTOM_GRESOURCE}" \
    "${xml_file}"
  chmod 0644 "${CUSTOM_GRESOURCE}"

  rm -rf "${WORK_DIR}"
  WORK_DIR=""
}

sync_gdm_assets() {
  resolve_user_home

  # 1. Synchroniser le thème de curseur dans le répertoire système pour contourner la restriction d'accès de gdm à /home/<user>
  local src_cursor=""
  if [[ -d "${USER_HOME}/.local/share/icons/Bibata-Modern-Ice" ]]; then
    src_cursor="${USER_HOME}/.local/share/icons/Bibata-Modern-Ice"
  elif [[ -d "${USER_HOME}/.icons/Bibata-Modern-Ice" ]]; then
    src_cursor="${USER_HOME}/.icons/Bibata-Modern-Ice"
  fi
  if [[ -n "${src_cursor}" ]]; then
    rm -rf "${SYS_ICON_DIR}"
    cp -r "${src_cursor}" "${SYS_ICON_DIR}"
    chmod -R a+rX "${SYS_ICON_DIR}"
  fi

  # 2. Synchroniser Inter (2 polices variables) et HarmonyOS Sans SC (4 graisses) dans le répertoire des polices système
  local src_fonts="${USER_HOME}/.local/share/fonts"
  if [[ -d "${src_fonts}" ]]; then
    mkdir -p "${GDM_FONT_DIR}"
    find "${src_fonts}" -type f \( \
      -name 'Inter[[]opsz,wght[]].ttf' -o \
      -name 'Inter-Italic[[]opsz,wght[]].ttf' -o \
      -name 'HarmonyOS_Sans_SC_Light.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Regular.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Medium.ttf' -o \
      -name 'HarmonyOS_Sans_SC_Bold.ttf' \
    \) -exec cp -f {} "${GDM_FONT_DIR}/" \;
    chmod -R a+rX "${GDM_FONT_DIR}"
    fc-cache -fv >/dev/null
  fi
}

apply_gdm_dconf() {
  mkdir -p "$(dirname "${GDM_DCONF_PROFILE}")" "$(dirname "${GDM_DCONF_FILE}")"
  if [[ ! -f "${GDM_DCONF_PROFILE}" ]]; then
    cat > "${GDM_DCONF_PROFILE}" <<'EOF'
user-db:user
system-db:gdm
file-db:/usr/share/gdm/greeter-dconf-defaults
EOF
  fi

  cat > "${GDM_DCONF_FILE}" <<'EOF'
[org/gnome/desktop/interface]
color-scheme='prefer-dark'
cursor-theme='Bibata-Modern-Ice'
font-name='Inter 10'
font-antialiasing='rgba'
font-hinting='slight'
EOF
  chmod 0644 "${GDM_DCONF_FILE}"
  dconf update
}

do_apply() {
  if [[ -z "${WALLPAPER}" || ! -f "${WALLPAPER}" ]]; then
    echo "Erreur : veuillez indiquer un fichier de fond d'écran valide via --wallpaper." >&2
    exit 1
  fi

  check_deps
  build_gresource
  update-alternatives --install "${ALT_LINK}" "${ALT_NAME}" "${CUSTOM_GRESOURCE}" "${ALT_PRIORITY}"
  update-alternatives --auto "${ALT_NAME}"
  sync_gdm_assets
  apply_gdm_dconf

  echo "[OK] Thème GDM coucher de soleil verre dépoli (sans perte) déployé :"
  update-alternatives --display "${ALT_NAME}"
}

do_restore() {
  if [[ -e "${CUSTOM_GRESOURCE}" ]]; then
    update-alternatives --remove "${ALT_NAME}" "${CUSTOM_GRESOURCE}" || true
    rm -f "${CUSTOM_GRESOURCE}"
  fi
  update-alternatives --auto "${ALT_NAME}" || true

  rm -f "${GDM_DCONF_FILE}"
  dconf update

  if [[ -d "${GDM_FONT_DIR}" ]]; then
    rm -rf "${GDM_FONT_DIR}"
    fc-cache -fv >/dev/null
  fi

  echo "[OK] GDM restauré sans perte vers le thème système Yaru par défaut :"
  update-alternatives --display "${ALT_NAME}" || true
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --wallpaper)
      WALLPAPER="${2:-}"
      shift 2
      ;;
    --user-home)
      USER_HOME="${2:-}"
      shift 2
      ;;
    --restore)
      RESTORE_MODE=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Argument inconnu : $1" >&2
      usage
      exit 1
      ;;
  esac
done

require_root
if [[ "${RESTORE_MODE}" == "true" ]]; then
  do_restore
else
  do_apply
fi
```

</details>

![Rendu de l'écran de connexion GDM en verre dépoli sombre au coucher du soleil (reconstitution à partir du fond et du CSS réels de gdm-sunset-theme.gresource)](/img/ubuntu-gnome/04-gdm-login-frosted.webp)

---

## Maillon 4 : liaison fluide avec l'écran de verrouillage utilisateur

Une fois GDM configuré, un détail échappe souvent lorsqu'on verrouille son poste avec `Super+L` : **l'écran de connexion GDM** n'intervient qu'au démarrage et après déconnexion, sous l'utilisateur système `gdm` ; en revanche, **l'écran de verrouillage** déclenché en cours de journée s'exécute dans votre propre processus GNOME Shell utilisateur.

Pour que ce verrouillage quotidien conserve exactement la même ambiance crépusculaire bleu-violet dépolie que le bureau et GDM, deux réglages complémentaires suffisent :

1. **Configurer l'extension `unlockDialogBackground`** (chemin `dconf` `/org/gnome/shell/extensions/unlock-dialog-background/`) en faisant pointer les URI clair et sombre vers la même image nocturne de l'île au coucher du soleil (pensez à remplacer `/home/<user>` par le chemin absolu de votre `$HOME`) :

```bash
dconf write /org/gnome/shell/extensions/unlock-dialog-background/picture-uri \
  "'file:///home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg'"

dconf write /org/gnome/shell/extensions/unlock-dialog-background/picture-uri-dark \
  "'file:///home/<user>/Pictures/Wallpapers/Sunset/twilight-island-sea.jpg'"
```

2. **Vérifier que le flou d'écran de verrouillage de `Blur my Shell` (activé dès le premier volet avancé) est bien actif** :

```bash
dconf write /org/gnome/shell/extensions/blur-my-shell/lockscreen/blur true
```

Contrôlez immédiatement les deux blocs `dconf` :

```bash
dconf dump /org/gnome/shell/extensions/unlock-dialog-background/
dconf dump /org/gnome/shell/extensions/blur-my-shell/lockscreen/
```

Appuyez sur `Super+L` pour tester : le bureau se fond en douceur dans le même paysage crépusculaire flouté en verre dépoli, puis retrouve toute sa netteté dès la saisie du mot de passe. La boucle visuelle du bouton d'alimentation jusqu'à l'écran de verrouillage est désormais complètement fermée.

![Rendu de l'écran de verrouillage en verre dépoli utilisateur (reconstitution à partir de twilight-island-sea.jpg et du flou gaussien de Blur my Shell)](/img/ubuntu-gnome/04-lockscreen-blur.webp)

---

## Récapitulatif global : matrice de rollback et liste de contrôle bimachine

Au fil de ces quatre volets d'ingénierie, nous avons couvert le bureau, les polices, la méthode de saisie, le terminal, Qt5, le navigateur et la chaîne d'amorçage/connexion. Pour pouvoir à tout moment « annuler n'importe quelle couche à la demande ou répliquer le poste en 10 minutes sur une nouvelle machine », voici deux tableaux de référence complets.

### 1. Matrice globale de rollback par couche en une commande

| Couche | Composants et chemins modifiés | Commande de rollback | Prise d'effet |
| :--- | :--- | :--- | :--- |
| **1. Bureau / GTK / dconf** | `Fluent-round-Dark`, `Colloid-Dark`, `Blur my Shell`, `~/.config/gtk-3.0/gtk.css`, `~/.config/gtk-4.0/gtk.css` | Exécuter `~/.local/share/desktop-theme-backup-<timestamp>/restore.sh` créé dans le volet d'ossature visuelle | `nautilus -q` + déconnexion/reconnexion |
| **2. Polices / fontconfig / IME / raccourcis** | `~/.config/fontconfig/fonts.conf`, `~/.config/fcitx5/`, raccourci `show-desktop` | Déplacer `fonts.conf` puis exécuter `fc-cache -fv` ; restaurer `~/.config/fcitx5/` puis `fcitx5-remote -r` ; `gsettings reset org.gnome.desktop.wm.keybindings show-desktop` | Immédiate (les applications reprennent les polices par défaut au redémarrage) |
| **3. CLI terminal / Qt5 / éditeurs** | `eza` / `bat` / `btop` / `fastfetch`, `QT_QPA_PLATFORMTHEME=qt5ct`, `~/.config/qt5ct/`, `settings.json` de VS Code & Cursor | Commenter les alias CLI et `QT_QPA_PLATFORMTHEME` dans `.zshrc`, déplacer `~/.config/qt5ct/`, restaurer les sauvegardes `settings.json` | Nouveau terminal / redémarrage des applications |
| **4. Intégration sombre de Chrome** | `~/.config/google-chrome/Default/Preferences` | Fermer tous les processus Chrome puis exécuter `./apply-chrome-theme.sh --restore` | Réouverture de Chrome |
| **5. Écran de connexion GDM** | `/usr/local/share/gnome-shell/gdm-sunset-theme.gresource`, `/etc/dconf/db/gdm.d/01-custom-theme`, `/usr/local/share/fonts/gdm-ui/` | Exécuter `sudo ./apply-gdm-theme.sh --restore` (retire l'entrée `alternatives`, la surcharge `dconf` et reconstruit le cache) | Prochaine déconnexion ou redémarrage de GDM |
| **6. GRUB / Plymouth** | `/etc/default/grub`, `/boot/grub/themes/tela-sunset/`, `default.plymouth` | Exécuter `sudo ./apply-boot-theme.sh --restore` (restaure `/etc/default/grub`, Plymouth et relance `update-grub` + `update-initramfs -u`) | Prochain redémarrage |

### 2. Liste de commandes de vérification bimachine (Ubuntu 22.04 LTS / 24.04 LTS)

Que vous veniez de reproduire cette série sur **Ubuntu 22.04.5 LTS (GNOME 42.9 + Blur my Shell v47 + Nautilus GTK3)** ou sur **Ubuntu 24.04.5 LTS (GNOME 46.0 + Blur my Shell v78 + Nautilus GTK4)**, cette batterie de commandes en lecture seule permet de contrôler d'un coup d'œil tous les points critiques :

```bash
# 1. Ligne de base gsettings pour l'apparence du bureau, le curseur et les polices
gsettings get org.gnome.desktop.interface gtk-theme
gsettings get org.gnome.desktop.interface icon-theme
gsettings get org.gnome.desktop.interface cursor-theme
gsettings get org.gnome.desktop.interface font-name
gsettings get org.gnome.desktop.interface monospace-font-name
gsettings get org.gnome.desktop.wm.keybindings show-desktop

# 2. Validation de la liaison forte fontconfig et de la préservation des Emoji couleur (vérifier Inter + HarmonyOS Sans SC et Sarasa en tête, et embeddedbitmap=True pour Noto Color Emoji)
fc-match -s sans-serif | head -n 6
fc-match -s monospace | head -n 6
fc-match -s "Inter:lang=zh-cn" | head -n 5
fc-match -v "Noto Color Emoji" | grep -E 'color:|embeddedbitmap:'

# 3. Tableau de bord de validation unifié GTK / Qt5
fastfetch

# 4. Extension d'écran de verrouillage et état du flou sur l'écran de verrouillage
dconf dump /org/gnome/shell/extensions/unlock-dialog-background/
dconf dump /org/gnome/shell/extensions/blur-my-shell/lockscreen/

# 5. Validation du montage sans perte de GDM et de la base dconf dédiée
update-alternatives --display gdm-theme.gresource
cat /etc/dconf/db/gdm.d/01-custom-theme

# 6. Validation du thème GRUB, de l'encodage JPEG Baseline et de Plymouth
grep -E '^GRUB_(TIMEOUT_STYLE|TIMEOUT|GFXMODE|THEME)=' /etc/default/grub
file /boot/grub/themes/tela-sunset/background.jpg
update-alternatives --display default.plymouth | head -n 5
```

> 💡 **Mémo de réplication inter-versions** : lors de la synchronisation entre une machine 22.04 et une machine 24.04, les polices, icônes, règles `fontconfig`, la méthode de saisie, les outils CLI, `qt5ct`, Chrome, GRUB/Plymouth et GDM se réutilisent tels quels ; seuls deux points s'ajustent selon la version du système :
> - **Chemin de surcharge opaque Nautilus** : `~/.config/gtk-3.0/gtk.css` sous 22.04, contre `~/.config/gtk-4.0/gtk.css` sous 24.04 (en encapsulant le thème d'origine via `@import` afin de ne pas casser le lien symbolique) ;
> - **Paramètres `Blur my Shell`** : sous 22.04 (v47), utilisez `opacity=190` / `brightness=1.0` / `hacks-level=3` (élimine complètement les artefacts verticaux sous GNOME 42 X11 + GPU dédié ; `2` suffit au besoin sur ultrabook) ; sous 24.04 (v78), utilisez `opacity=205` / `pipeline_default` `brightness=0.6` et désactivez `dynamic-opacity`.

De l'appui sur le bouton d'alimentation avec le menu GRUB Tela assombri, en passant par l'animation minimaliste `bgrt`, l'écran de connexion GDM sombre dépoli, le bureau en verre dépoli basculant automatiquement entre mer chaude le jour et île bleu-violet la nuit, jusqu'à l'ensemble des applications de l'écosystème, toute la chaîne visuelle d'Ubuntu GNOME est désormais parfaitement bouclée.

> **Prolongement côté outils terminal** : si vous développez aussi au quotidien en C/C++ ou rédigez du Markdown directement dans Vim, poursuivez avec le volet `#6` de cette série 👉 [Guide d'installation et de configuration de vimplus sur Ubuntu](/fr/2026/04/01/linux-tools/vimplus-setup/) (un IDE terminal léger basé sur `vimplus` + `coc.nvim` + `clangd` et `glow`).

---

## Navigation de la série

| N° | Article | Points clés |
| :-: | :--- | :--- |
| `#0` | [Configuration Poste Ubuntu — Sommaire](/fr/2026/12/03/linux-tools/ubuntu-gnome/ubuntu-gnome-series-index/) | Architecture globale, ligne directrice esthétique et ligne de base bimachine |
| `#1` | [Guide de configuration de l'environnement de bureau GNOME sous Ubuntu 22.04](/fr/2026/04/02/linux-tools/gnome-setup/) | Extensions de base, Extension Manager et socle GNOME initial |
| `#2` | [Socle visuel du bureau, effet verre dépoli et dépannage des deux gestionnaires de fichiers](/fr/2026/12/03/linux-tools/ubuntu-gnome/01-dark-frosted-glass-and-file-manager-blur/) | Fluent + Colloid + fond d'écran dynamique, réglage Blur my Shell et dépannage Nautilus/Nemo |
| `#3` | [Système de polices, liaison forte fontconfig, fcitx5 et dépannage des raccourcis clavier](/fr/2026/12/03/linux-tools/ubuntu-gnome/02-fonts-fontconfig-fcitx5-and-shortcuts/) | Inter + HarmonyOS Sans SC + Sarasa, liaison forte et correction de Chrome Ctrl+C / Win+D |
| `#4` | [CLI terminal, harmonisation Qt5, VS Code/Cursor et intégration sombre de Chrome](/fr/2026/12/03/linux-tools/ubuntu-gnome/03-terminal-qt5-editors-and-chrome-unification/) | eza/bat/btop/fastfetch, palette qt5ct, éditeurs et script Chrome non destructif |
| **`#5`** | **[Boucle complète de GRUB, Plymouth et GDM jusqu'à l'écran de verrouillage](/fr/2026/12/03/linux-tools/ubuntu-gnome/04-grub-plymouth-gdm-and-lockscreen-loop/)** (article actuel) | **Dépannage GRUB progressive JPEG, Plymouth bgrt, GDM non destructif, écran de verrouillage et matrice de rollback** |
| `#6` | [Guide d'installation et de configuration de vimplus sur Ubuntu](/fr/2026/04/01/linux-tools/vimplus-setup/) | Suite de développement terminal : vimplus + coc.nvim + clangd et aperçu Markdown |
| `#7` | [Sans migrer vers Neovim : transformer un Vim 9 + vimplus classique en éditeur moderne en verre dépoli sombre sans modification intrusive](/fr/2026/12/04/linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance/) | Fond transparent Catppuccin Mocha, popups opaques arrondis, barre en pilules et protection gros fichiers |
| `#8` | [Harmonisation esthétique et productivité complète des outils de développement sous Ubuntu : guide pratique VS Code / Cursor / tmux / Git Delta / fzf / Typora](/fr/2026/12/04/linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora/) | Finitions VS Code/Cursor, barre tmux native en pilules sans plugin, chaîne delta/fzf/fd/zoxide et harmonisation Typora/Guake/gedit |
