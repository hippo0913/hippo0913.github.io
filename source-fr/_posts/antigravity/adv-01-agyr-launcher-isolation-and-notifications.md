---
title: "Améliorer l'expérience de lancement d'agy : lanceur agyr, isolation de session par répertoire et notifications 5 couleurs"
date: 2026-11-28 17:25:00
updated: 2026-11-28 17:25:00
tags:
  - Antigravity
  - Gemini
  - Ingénierie
categories:
  - Guide Pratique Antigravity
series: antigravity-advanced
series_index: 1
description: "Première étape pour faire de la CLI agy un véritable outil principal au quotidien : encapsuler agyr dans ~/.zshrc afin de résoudre la ré-authentification SSH, l'isolation de session par répertoire et la dérivation automatique de Project, puis coupler Hooks, title.sh et agy-powerline pour obtenir un état de fenêtre en 5 couleurs et des notifications hors focus."
cover: /img/antigravity/adv-01-cover.webp
---

Dès qu'on utilise la CLI `agy` comme outil principal au quotidien pendant un certain temps, les vraies sources d'agacement ne viennent pas tant de la qualité du code généré par le modèle que de quatre petits défauts d'ergonomie autour de son lancement :

1. **Ré-authentification incessante en SSH sur la machine de développement** : le poste local est pourtant déjà connecté sur la session bureau, mais dès qu'on lance `agy` via SSH, un nouveau lien de connexion OOB apparaît ;
2. **Mélange accidentel de sessions entre dépôts** : avec trois ou quatre dépôts ouverts en local, il suffit d'un instant d'inattention dans la liste native pour rouvrir une ancienne session du projet voisin — au mieux le contexte est pollué, au pire on modifie le mauvais répertoire ;
3. **Refus du codage en dur pour le mapping de projets** : on souhaite isoler un Project par dépôt, sans avoir à éditer `~/.zshrc` à chaque nouveau dépôt cloné ;
4. **Perte de visibilité dès qu'on quitte un terminal découpé** : plusieurs sessions tournent en parallèle dans Terminator, on bascule deux minutes sur le navigateur pour lire une documentation, et impossible de savoir quelle fenêtre a terminé, laquelle est en erreur ou laquelle attend simplement une réponse sur `ask_question`.

Cet article détaille la solution complète qui tourne actuellement sur mon poste : toute la chaîne ne repose que sur la bibliothèque standard Python, `jq`, `xdotool` et `notify-send`. Tous les scripts et configurations ci-dessous proviennent de fichiers réels en production locale (seuls le nom d'utilisateur et le nom d'hôte ont été anonymisés).

<!-- more -->

![Architecture combinant le lanceur agyr, l'isolation de session par répertoire et l'état du terminal](/img/antigravity/adv-01-agyr-architecture.webp)

---

## À quoi ressemble l'expérience finale au quotidien

Voici d'abord les trois éléments visibles chaque jour une fois la mise en place terminée : le sélecteur de sessions filtré par répertoire, la barre de titre Terminator en 5 couleurs et la barre d'état double ligne en bas du terminal :

![Aperçu du sélecteur de sessions agy-pick, de la barre de titre 5 couleurs title.sh et de la barre d'état agy-powerline](/img/antigravity/adv-01-terminal-preview.webp)

Dans n'importe quel dépôt, une seule commande suffit : `agyr`. La réutilisation de l'authentification, le filtrage des sessions, l'association au Project, la mise à jour de la barre de titre et les notifications d'arrière-plan sont entièrement pris en charge automatiquement.

{% note info %}
**Note d'évolution** : cet article documente la première architecture mise en œuvre sous Linux (fonction `agyr()` intégrée à `~/.zshrc` + titre 5 couleurs via `title.sh`). Par la suite, pour faciliter la réutilisation multiplateforme (macOS + Linux) et le diagnostic visuel en concurrence, la logique a été extraite dans un fichier `agyr.zsh` dédié avec un script Python pur `title.py` à la place de `title.sh` dans le [#4 Sauvegarde multiplateforme et initialisation en une commande](/fr/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/), puis étendue à une barre d'état 6 couleurs dans le [#5 Garde-fou Chrome multi-sessions et 6e couleur orange](/fr/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/). Si vous prévoyez de reprendre la configuration telle quelle, n'hésitez pas à parcourir ces deux volets conjointement.
{% endnote %}

---

## 1. Prendre la main sur le lancement via `agyr()` dans `~/.zshrc`

Commençons par la logique de routage complète d'`agyr` au démarrage : quels cas sont transmis tels quels, quand afficher le sélecteur et quand injecter automatiquement `--project` :

{% mermaid %}
flowchart TD
    IN["Commande terminal : agyr [args...]"] --> SSH{"Variables SSH_* détectées et D-Bus local disponible ?"}
    SSH -- "Oui" --> UNSET["Sous-processus env -u SSH_* pour réutiliser le Keyring bureau"]
    SSH -- "Non" --> RAW["Appel direct à command agy"]
    UNSET --> TTY{"Terminal interactif sans argument ou uniquement -r ?"}
    RAW --> TTY
    TTY -- "Sans argument" --> PICK1["agy-pick.py --new-first<br/>+ Nouvelle session en premier"]
    TTY -- "Uniquement -r / --resume" --> PICK2["agy-pick.py<br/>Historique récent en premier"]
    TTY -- "Autres arguments" --> SUB
    PICK1 --> SUB{"Sous-commande ou -h / -v ?"}
    PICK2 --> SUB
    SUB -- "Oui (mcp/plugin/models...)" --> PASS["Transmission directe sans option de session"]
    SUB -- "Non" --> HAS{"--project / -r / -c déjà présent ?"}
    HAS -- "Oui" --> EXEC["Exécuter agy"]
    HAS -- "Non" --> PROJ["agy-project.py déduit et crée le Project JSON à la volée<br/>Ajoute --project <slug>"]
    PROJ --> EXEC
{% endmermaid %}

### 1. Réutiliser le Keyring bureau déjà déverrouillé en SSH

Au départ, chaque fois que je me connectais en SSH à ma machine de développement Linux et que je tapais `agy`, le CLI relançait tout le flux d'autorisation OOB. Après diagnostic, la cause est simple :

- une session SSH n'hérite généralement ni de `XDG_RUNTIME_DIR` ni de `DBUS_SESSION_BUS_ADDRESS`, ce qui l'empêche d'accéder au Keyring bureau déjà déverrouillé ;
- point plus subtil : **dès qu'`agy` détecte `SSH_CONNECTION`, `SSH_CLIENT` ou `SSH_TTY` dans son environnement, il contourne volontairement le Keyring bureau** pour basculer sur le flux OOB distant.

La correction s'effectue en deux temps : reconstruire les chemins du bus utilisateur dans `~/.zshrc`, mais **ne jamais faire un `unset SSH_*` global dans le shell parent** (ce qui casserait le prompt, la détection du presse-papiers et les autres outils dépendant du contexte SSH). On supprime uniquement ces trois variables pour le sous-processus `agy` :

```zsh
# Réutiliser le Keyring bureau local déverrouillé (D-Bus) et l'environnement d'affichage en SSH pour éviter une ré-authentification agy
if [[ -z "${XDG_RUNTIME_DIR:-}" && -d "/run/user/$(id -u)" ]]; then
    export XDG_RUNTIME_DIR="/run/user/$(id -u)"
fi
if [[ -z "${DBUS_SESSION_BUS_ADDRESS:-}" && -S "${XDG_RUNTIME_DIR:-}/bus" ]]; then
    export DBUS_SESSION_BUS_ADDRESS="unix:path=${XDG_RUNTIME_DIR}/bus"
fi
if [[ -n "${SSH_CONNECTION:-}" && -z "${DISPLAY:-}" ]]; then
    export DISPLAY=":1"
fi

# Compacter automatiquement le contexte dès 80 % pour éviter un sauvetage d'urgence près de la limite
export AGY_CLI_AUTO_COMPACT_OVERRIDE="80%"
```

### 2. La fonction `agyr()` complète

```zsh
agyr() {
    local agyr_arg
    local -a agyr_defaults
    local -a agyr_cmd=(command agy)

    # agy ignore le Keyring bureau local s'il détecte les variables SSH_* ; si le bus bureau local est disponible, les effacer uniquement pour le sous-processus agy
    if [[ -S "${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/bus" && ( -n "${SSH_CONNECTION:-}" || -n "${SSH_CLIENT:-}" || -n "${SSH_TTY:-}" ) ]]; then
        agyr_cmd=(env -u SSH_CONNECTION -u SSH_CLIENT -u SSH_TTY agy)
    fi

    # Lancement interactif sans argument, ou -r/--resume sans argument : afficher le sélecteur de sessions limité au répertoire/dépôt courant
    if [[ -t 0 && -t 1 ]]; then
        if (( $# == 0 )); then
            local picked
            picked="$(python3 "$HOME/.gemini/bin/agy-pick.py" --new-first)" || return $?
            if [[ "$picked" != "__NEW__" ]]; then
                set -- -r "$picked"
            fi
        elif (( $# == 1 )) && [[ "$1" == "-r" || "$1" == "--resume" ]]; then
            local picked
            picked="$(python3 "$HOME/.gemini/bin/agy-pick.py")" || return $?
            if [[ "$picked" == "__NEW__" ]]; then
                shift
            else
                set -- -r "$picked"
            fi
        fi
    fi

    # Transmettre directement les sous-commandes ou les demandes d'aide/version sans ajouter d'arguments de session
    case "${1:-}" in
        acp|agent|agents|changelog|conversations|help|install|mcp|mic-serve|models|plugin|plugins|remote-control|update)
            "${agyr_cmd[@]}" "$@"
            return
            ;;
    esac
    for agyr_arg in "$@"; do
        case "$agyr_arg" in
            -h|--help|-v|--version)
                "${agyr_cmd[@]}" "$@"
                return
                ;;
        esac
    done

    # Ajouter des préréglages de permissions selon vos habitudes locales ; laisser vide pour utiliser le sandbox par défaut
    agyr_defaults=()

    # Si un projet ou un argument de reprise de session est explicitement fourni, ne pas écraser --project
    local has_project_or_resume=0
    for agyr_arg in "$@"; do
        case "$agyr_arg" in
            --project|--project=*|--new-project|-r|--resume|--resume=*|--conversation|--conversation=*|-c|--continue)
                has_project_or_resume=1
                ;;
        esac
    done

    # Déduire automatiquement et garantir l'existence du Project natif correspondant au dépôt/répertoire courant
    if (( ! has_project_or_resume )); then
        local auto_project
        auto_project="$(python3 "$HOME/.gemini/bin/agy-project.py" 2>/dev/null)" || auto_project=""
        if [[ -n "$auto_project" ]]; then
            agyr_defaults+=(--project "$auto_project")
        fi
    fi

    "${agyr_cmd[@]}" "${agyr_defaults[@]}" "$@"
}
```

### 3. Piège rencontré : ne jamais ajouter `--remote-control` par défaut dans `agyr`

Au début, j'avais glissé `--remote-control` dans `agyr_defaults` pour pouvoir reprendre la main depuis un téléphone ou un navigateur à tout moment. Résultat : dès qu'on ouvrait cinq ou six panneaux de terminal, l'interface web se remplissait d'instances aux noms aléatoires, impossibles à distinguer les unes des autres.

La bonne approche consiste à retirer complètement le contrôle distant des options de lancement du terminal, et à confier une instance unique permanente à un service `systemd` utilisateur (`~/.config/systemd/user/antigravity-cli-daemon.service`) :

```ini
[Unit]
Description=antigravity remote-control daemon
After=network.target
StartLimitIntervalSec=0

[Service]
Type=simple
ExecStart=/home/user/.local/bin/agy remote-control serve
Restart=on-failure
RestartSec=10s
RestartPreventExitStatus=3
TimeoutStopSec=30s
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=default.target
```

Combiné avec `"cliRemoteControlHostname": "my-dev-host"` dans `~/.gemini/config/config.json`, un démon unique au nom fixe démarre automatiquement avec la session, chaque fenêtre de terminal reste concentrée sur sa tâche et l'interface web ne voit plus apparaître une armée d'instances fantômes.

---

## 2. Dérivation automatique de Project sans codage en dur (`agy-project.py`)

J'avais d'abord envisagé une table `case "$PWD"` dans `.zshrc` pour associer `--project` à chaque dépôt habituel. Après deux lignes, j'ai abandonné l'idée : modifier `.zshrc` à chaque nouveau `git clone` n'apporte que de la charge de maintenance inutile.

Une solution bien plus propre consiste à laisser un script déduire automatiquement l'identifiant à partir du répertoire courant et créer le fichier Project à la volée uniquement s'il n'existe pas encore :

- interroger d'abord `git -C <cwd> rev-parse --show-toplevel`, afin que lancer `agyr` depuis n'importe quel sous-répertoire d'un dépôt converge vers la même racine Git ;
- hors dépôt Git, se rabattre sur le chemin réel `realpath(cwd)` ;
- exclure explicitement `/`, `$HOME`, `/tmp` et `/tmp/*` pour éviter de créer des Projects dans des répertoires génériques ;
- normaliser le nom en slug valide, et en cas de collision avec un identifiant réservé (chaîne vide ou `default-cli-project`), utiliser les 8 premiers caractères du SHA-256 du chemin ;
- écrire `~/.gemini/config/projects/<slug>.json` de manière atomique via `os.open(..., O_WRONLY | O_CREAT | O_EXCL)`, afin que plusieurs terminaux lancés en parallèle ne puissent jamais s'écraser mutuellement ni corrompre le JSON.

L'implémentation se trouve dans `~/.gemini/bin/agy-project.py` :

```python
#!/usr/bin/env python3
"""Resolve (and lazily create) a native Antigravity Project ID from the current directory."""
import argparse
import hashlib
import json
import os
import re
import subprocess

DEFAULT_PROJECTS_DIR = os.path.expanduser("~/.gemini/config/projects")
RESERVED_IDS = {"", "default-cli-project"}


def is_excluded(path: str, home: str) -> bool:
    return path in ("/", home, "/tmp") or path.startswith("/tmp/")


def detect_git_root(cwd: str, home: str) -> str | None:
    try:
        res = subprocess.run(
            ["git", "-C", cwd, "rev-parse", "--show-toplevel"],
            capture_output=True, text=True, timeout=2.0, check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    if res.returncode != 0 or not res.stdout.strip():
        return None
    top = os.path.realpath(res.stdout.strip())
    return None if is_excluded(top, home) else top


def resolve_root(cwd: str, home: str) -> str | None:
    real_cwd = os.path.realpath(cwd)
    git_root = detect_git_root(real_cwd, home)
    if git_root:
        return git_root
    return None if is_excluded(real_cwd, home) else real_cwd


def derive_project(root: str) -> tuple[str, str]:
    name = os.path.basename(root)
    slug = re.sub(r"[^a-z0-9-]+", "-", name.lower()).strip("-")[:64].strip("-")
    if slug in RESERVED_IDS:
        digest = hashlib.sha256(root.encode("utf-8")).hexdigest()[:8]
        slug = f"proj-{digest}"
    return slug, name or slug


def ensure_project_file(projects_dir: str, project_id: str, name: str) -> str:
    os.makedirs(projects_dir, exist_ok=True)
    path = os.path.join(projects_dir, f"{project_id}.json")
    if os.path.exists(path):
        return path
    payload = json.dumps(
        {"id": project_id, "name": name, "projectResources": {}},
        ensure_ascii=False, indent=2,
    ) + "\n"
    try:
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
    except FileExistsError:
        return path
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(payload)
    except Exception:
        try:
            os.unlink(path)
        except OSError:
            pass
        raise
    return path


def main() -> int:
    parser = argparse.ArgumentParser(description="Resolve/create native Antigravity Project ID.")
    parser.add_argument("--cwd", default=os.getcwd(), help="Target working directory")
    parser.add_argument("--projects-dir", default=DEFAULT_PROJECTS_DIR, help="Projects JSON directory")
    parser.add_argument("--dry-run", action="store_true", help="Print resolved project ID without writing JSON")
    args = parser.parse_args()

    home = os.path.realpath(os.path.expanduser("~"))
    root = resolve_root(args.cwd, home)
    if not root:
        return 0

    project_id, name = derive_project(root)
    if not args.dry_run:
        ensure_project_file(args.projects_dir, project_id, name)
    print(project_id)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

Au besoin, `python3 ~/.gemini/bin/agy-project.py --dry-run` permet de vérifier quel Project ID sera déduit pour le répertoire courant avant de créer quoi que ce soit sur disque.

---

## 3. Sélecteur de sessions filtré strictement sur le répertoire courant (`agy-pick.py`)

Isoler le Project ne suffit pas à lui seul : le sélecteur de reprise natif continue parfois d'afficher l'historique d'autres espaces de travail. J'ai donc écrit un petit sélecteur TUI en Python sans dépendance externe, `~/.gemini/bin/agy-pick.py`, qui lit directement l'index SQLite sous-jacent pour ne remonter que les sessions **appartenant strictement au répertoire ou au dépôt courant**.

### Logique de filtrage clé

```python
DB_PATH = os.path.expanduser("~/.gemini/antigravity-cli/conversation_summaries.db")
CONV_DIR = os.path.expanduser("~/.gemini/antigravity-cli/conversations")

def load_conversations(cwd: str) -> list[dict]:
    if not os.path.exists(DB_PATH):
        return []
    targets = {os.path.normpath(cwd), os.path.realpath(cwd)}
    git_root = detect_git_root(cwd)
    if git_root:
        targets.add(os.path.normpath(git_root))
        targets.add(git_root)

    # Ouvrir en URI lecture seule pour ne jamais perturber les écritures SQLite WAL du processus principal agy
    conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, timeout=2.0)
    try:
        rows = conn.execute("""
            SELECT conversation_id, title, preview, step_count, workspace_uris, last_modified_time
            FROM conversation_summaries
            WHERE step_count > 0
              AND COALESCE(parent_conversation_id, '') = ''
              AND (source = '' OR source = 'CORTEX_TRAJECTORY_SOURCE_CLI')
            ORDER BY last_modified_time DESC
        """).fetchall()
    finally:
        conn.close()

    items = []
    for cid, title, preview, steps, ws_json, mtime in rows:
        if not os.path.exists(os.path.join(CONV_DIR, f"{cid}.db")):
            continue
        uris = json.loads(ws_json) if ws_json else []
        if not any(uri_to_paths(u) & targets for u in uris if isinstance(u, str)):
            continue
        label = (title or preview or "(untitled)").replace("\n", " ").strip()
        items.append({"id": cid, "title": label, "steps": steps, "age": format_age(mtime)})
    return items
```

Quatre détails critiques ont été ajoutés après coup, chacun issu d'un vrai problème rencontré :

1. **Ouverture en lecture seule + vérification de présence du `.db`** : `conversation_summaries.db` fonctionne en mode WAL, il faut donc impérativement l'ouvrir avec `mode=ro` pour ne jamais bloquer le processus principal d'`agy`. En outre, après suppression d'anciennes sessions, des lignes orphelines peuvent subsister dans l'index ; vérifier l'existence de `conversations/<cid>.db` élimine les entrées mortes.
2. **Exclusion des Subagents et des sessions vides** : `step_count > 0` écarte les sessions ouvertes puis refermées aussitôt, et `COALESCE(parent_conversation_id, '') = ''` masque les conversations des Subagents d'arrière-plan, ce qui rend la liste nettement plus lisible.
3. **Rendu TUI directement sur `/dev/tty`** : comme `agyr()` capture le résultat par substitution de commande (`picked="$(python3 agy-pick.py ...)"`), `stdout` est redirigé vers une variable. L'interface interactive doit donc lire et dessiner directement sur `/dev/tty`, et n'écrire sur `stdout` que le `conversation_id` retenu (ou `__NEW__`).
4. **Alignement des caractères larges + deux ordres par défaut** : la troncature des titres utilise `unicodedata.east_asian_width` pour calculer la largeur réelle d'affichage et éviter que des caractères pleine largeur ne fassent passer `steps / age` à la ligne suivante ; lancer `agyr` sans argument passe `--new-first` pour placer l'entrée « nouvelle session » en première ligne (Entrée ouvre instantanément une nouvelle conversation), tandis que `agyr -r` place la session la plus récente en tête (Entrée reprend immédiatement le fil).

---

## 4. Titre de fenêtre en 5 couleurs + notifications bureau hors focus (`hooks.json` + `title.sh`)

`agy` permet de déclarer un script `title` dans `settings.json` pour mettre à jour dynamiquement le titre du terminal, mais le JSON temps réel qu'il transmet ne contient que `agent_state` et `tool_confirmation_pending`. Cela permet de distinguer « inactif / en cours / en attente d'approbation d'outil / erreur », **mais pas le cas où l'Agent appelle `ask_question` et attend un choix de votre part**.

Dans mon workflow quotidien, `ask_question` est précisément le piège le plus fréquent : la barre de titre affiche toujours « en cours », on pense que l'agent écrit du code, et dix minutes plus tard on réalise qu'il s'est arrêté depuis longtemps pour demander de trancher entre l'option A et l'option B.

### Chaîne complète de synchronisation d'état

Un simple fichier témoin local (flag) suffit à relier les Hooks à `title.sh` :

{% mermaid %}
sequenceDiagram
    participant A as Gemini Agent
    participant H as hooks.json<br/>(ask-question-state.py)
    participant F as /tmp/agy-waiting-choice/
    participant T as title.sh (rafraîchissement périodique)
    participant D as Bureau Linux (xdotool / notify-send)

    A->>H: PreToolUse (matcher: ask_question)
    H->>F: Écrit conv-<sha256[:24]>.flag
    H->>D: xdotool détecte un focus hors terminal → notify-send 🔵 En attente de choix
    T->>F: Détecte la présence du .flag et state != idle
    T-->>T: Affiche 🔵 dir | title | branch dans le titre
    Note over A,D: L'utilisateur revient dans le terminal et choisit une option
    A->>H: PostToolUse (matcher: ask_question)
    H->>F: Supprime .flag, le titre repasse à 🟣 En cours
    A->>H: Stop (NO_TOOL_CALL / ERROR)
    H->>F: Nettoie le .flag résiduel + contrôle anti-rebond 15s
    H->>D: Hors focus, envoie 🟢 Terminé ou 🔴 Erreur d'exécution
{% endmermaid %}

### 1. Configuration des Hooks (`~/.gemini/config/hooks.json`)

```json
{
  "title-waiting-choice": {
    "PreToolUse": [
      {
        "matcher": "ask_question",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ask-question-state.py set",
            "timeout": 5
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "ask_question",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ask-question-state.py clear",
            "timeout": 5
          }
        ]
      }
    ],
    "Stop": [
      {
        "type": "command",
        "command": "python3 ~/.gemini/config/hooks/ask-question-state.py clear",
        "timeout": 5
      }
    ]
  }
}
```

### 2. Script de marquage d'état et de notifications anti-bruit (`ask-question-state.py`)

Envoyer aveuglément une notification à chaque fin de tour devient vite insupportable quand on regarde déjà son terminal. Le script embarque donc trois garde-fous anti-bruit :

- **Détection du focus** : appel à `xdotool getactivewindow getwindowclassname` ; tant que la fenêtre active correspond à la liste blanche des émulateurs de terminal (Terminator, Kitty, Alacritty, WezTerm, Ghostty, etc.), aucune notification n'est émise ;
- **Anti-rebond de 15 secondes** : les notifications `Stop` enregistrent un horodatage `notify-<key>.ts` par clé de session afin d'éviter les rafales sur des sous-tours rapprochés ;
- **Coupe-circuit par variable d'environnement** : `AGY_NO_NOTIFY=1` rend le système totalement silencieux pendant un partage d'écran ou une démo ; côté `PreToolUse`, le script **doit impérativement imprimer `{"decision": "allow"}`** pour ne jamais bloquer l'exécution de l'outil.

```python
#!/usr/bin/env python3
"""Antigravity hook: track ask_question state for title.sh and send desktop notifications when unfocused."""
import hashlib, json, os, shutil, subprocess, sys, time
from pathlib import Path

STATE_DIR = Path("/tmp/agy-waiting-choice")
TERMINAL_CLASSES = (
    "terminator", "gnome-terminal", "kitty", "alacritty",
    "wezterm", "konsole", "xfce4-terminal", "tilix", "xterm", "ghostty",
)
STOP_NOTIFY_COOLDOWN_S = 15.0

def key_for(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()[:24]

def collect_keys(payload: dict) -> list[str]:
    conv_id = str(payload.get("conversationId") or payload.get("conversation_id") or "").strip()
    if conv_id:
        return ["conv-" + key_for(conv_id)]
    keys = []
    for raw in payload.get("workspacePaths") or []:
        if isinstance(raw, str) and raw.strip():
            keys.append("ws-" + key_for(os.path.realpath(raw.strip())))
    return keys

def terminal_is_focused() -> bool:
    if not os.environ.get("DISPLAY") or not shutil.which("xdotool"):
        return False
    res = subprocess.run(
        ["xdotool", "getactivewindow", "getwindowclassname"],
        capture_output=True, text=True, timeout=0.5, check=False,
    )
    return res.returncode == 0 and any(t in res.stdout.strip().lower() for t in TERMINAL_CLASSES)

def should_throttle(key: str) -> bool:
    stamp = STATE_DIR / f"notify-{key}.ts"
    now = time.time()
    try:
        if now - float(stamp.read_text().strip()) < STOP_NOTIFY_COOLDOWN_S:
            return True
    except (OSError, ValueError):
        pass
    stamp.write_text(f"{now}\n")
    return False

def send_desktop_notification(title: str, body: str, urgency: str = "normal") -> None:
    if os.environ.get("AGY_NO_NOTIFY") == "1" or not os.environ.get("DISPLAY"):
        return
    notify_bin = shutil.which("notify-send")
    if not notify_bin or terminal_is_focused():
        return
    subprocess.Popen(
        [notify_bin, "-a", "Antigravity", "-u", urgency, "-t", "6000", title, body],
        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        start_new_session=True, close_fds=True,
    )

def main() -> int:
    action = sys.argv[1] if len(sys.argv) > 1 else ""
    payload = json.load(sys.stdin) if not sys.stdin.isatty() else {}
    STATE_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    keys = collect_keys(payload)
    label = os.path.basename(str(payload.get("cwd") or "").rstrip("/")) or "agy"

    if action == "set":
        for k in keys:
            (STATE_DIR / f"{k}.flag").write_text("1\n")
        send_desktop_notification(f"🔵 Antigravity attend une sélection ({label})", "L'Agent a posé une question ; retournez au terminal pour confirmer votre choix.")
        print('{"decision": "allow"}')
    elif action == "clear":
        for k in keys:
            (STATE_DIR / f"{k}.flag").unlink(missing_ok=True)
        if payload.get("hookEventName") == "Stop":
            reason = str(payload.get("terminationReason") or "")
            fully_idle = payload.get("fullyIdle", True)
            tk = keys[0] if keys else "global"
            if reason == "ERROR" and not should_throttle(tk):
                send_desktop_notification(f"🔴 Erreur d'exécution Antigravity ({label})", "La session s'est arrêtée suite à une erreur ; retournez au terminal pour voir les détails.", "critical")
            elif reason == "NO_TOOL_CALL" and fully_idle and not should_throttle(tk):
                send_desktop_notification(f"🟢 Antigravity terminé ({label})", "La réponse pour la tâche courante est prête.", "low")
        print("{}")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
```

### 3. Script de barre de titre 5 couleurs (`~/.gemini/antigravity-cli/title.sh`)

En écrivant `title.sh`, j'ai retrouvé un piège classique déjà rencontré sur les barres d'état Claude Code : si l'on découpe plusieurs champs avec `IFS=$'\t' read`, Bash fusionne les séparateurs blancs consécutifs dès que `branch` ou `title` est vide, décalant toutes les variables suivantes vers la gauche. La parade consiste à **émettre un champ par ligne en un seul appel `jq`, puis à lire le tout dans un tableau avec `mapfile -t`** : plus aucun risque de décalage.

```bash
#!/usr/bin/env bash
set -euo pipefail

# Un seul appel jq pour parser le JSON d'état de session en temps réel ; lecture ligne par ligne pour éviter le décalage des champs vides par IFS
mapfile -t FIELDS < <(
  jq -r '[
    (.agent_state // "idle"),
    (if .tool_confirmation_pending == true then "1" else "0" end),
    ((.subagents // []) | if type == "array" then map(select(type == "object" and .status == "running")) | length else 0 end | tostring),
    ((.task_count // 0) | if type == "number" and . > 0 then floor else 0 end | tostring),
    (.workspace.current_dir // .workspace.project_dir // .cwd // ""),
    (.vcs.branch // .workspace.vcs.branch // ""),
    (.conversation_title // .title // ""),
    (.conversation_id // .conversationId // .session_id // "")
  ] | map(tostring | gsub("[\r\n\t]+"; " ")) | .[]' 2>/dev/null || printf 'idle\n0\n0\n0\n\n\n\n\n'
)

STATE="${FIELDS[0]:-idle}"
CONFIRM="${FIELDS[1]:-0}"
RUNNING_SUBAGENTS="${FIELDS[2]:-0}"
RUNNING_TASKS="${FIELDS[3]:-0}"
CWD="${FIELDS[4]:-}"
BRANCH="${FIELDS[5]:-}"
TITLE="${FIELDS[6]:-}"
CONV_ID="${FIELDS[7]:-}"

WAITING_CHOICE="0"
if [ "$STATE" != "idle" ] && [ -d /tmp/agy-waiting-choice ]; then
  if [ -n "$CONV_ID" ]; then
    CONV_KEY=$(printf '%s' "$CONV_ID" | sha256sum)
    [ -f "/tmp/agy-waiting-choice/conv-${CONV_KEY:0:24}.flag" ] && WAITING_CHOICE="1"
  elif [ -n "$CWD" ]; then
    REAL_CWD=$(realpath -m "$CWD" 2>/dev/null || printf '%s' "$CWD")
    WS_KEY=$(printf '%s' "$REAL_CWD" | sha256sum)
    [ -f "/tmp/agy-waiting-choice/ws-${WS_KEY:0:24}.flag" ] && WAITING_CHOICE="1"
  fi
fi

if [ "$STATE" = "error" ]; then
  DOT="🔴"
elif [ "$WAITING_CHOICE" = "1" ]; then
  DOT="🔵"
elif [ "$CONFIRM" = "1" ]; then
  DOT="🟡"
elif [ "$STATE" != "idle" ] || [ "$RUNNING_SUBAGENTS" -gt 0 ] || [ "$RUNNING_TASKS" -gt 0 ]; then
  DOT="🟣"
else
  DOT="🟢"
fi

DIR=""
[ -n "$CWD" ] && DIR=$(basename "$CWD")
[ "${#TITLE}" -gt 32 ] && TITLE="${TITLE:0:31}…"

PARTS=()
[ -n "$DIR" ] && PARTS+=("$DIR")
[ -n "$TITLE" ] && PARTS+=("$TITLE")
[ -n "$BRANCH" ] && PARTS+=("$BRANCH")

if [ "${#PARTS[@]}" -eq 0 ]; then
  printf '%s agy\n' "$DOT"
else
  OUT="${PARTS[0]}"
  for ((i = 1; i < ${#PARTS[@]}; i++)); do OUT+=" | ${PARTS[$i]}"; done
  printf '%s %s\n' "$DOT" "$OUT"
fi
```

---

## 5. Barre d'état double ligne (`agy-powerline`) et intégration dans `settings.json`

La barre de titre répond au besoin de lecture immédiate lorsqu'on change de fenêtre ou qu'on multiplie les panneaux. En bas du terminal actif, j'utilise directement le projet communautaire `agy-powerline`, bien plus pratique qu'un script shell maison, avec adaptation automatique à la largeur et jauges de consommation de quota intégrées.

Mon fichier `~/.agy-powerline/statusline.config.json` sépare l'affichage en deux lignes — contexte de code d'un côté, ressources et quotas de l'autre :

| Ligne | Widgets activés | Ce que l'on surveille |
| :-: | :--- | :--- |
| **Ligne 1** | `cwd(depth:2)` · `agentState` · `git(gitLink)` · `gitFiles` · `gitChanges` · `gitStash` · `gitWorktree` · `model` · `contextTokens(warn:65, crit:85)` · `mode` | Dépôt courant, état de la branche Git, modèle actif et taux de remplissage du contexte |
| **Ligne 2** | `title(maxWidth:24)` · `tasks(alwaysShow)` · `queue` · `cacheHit` · `fiveHourPct` · `fiveHourReset` · `weeklyPct` · `weeklyReset` · `sessionTime` · `tokensToday` | Tâches d'arrière-plan et messages en file d'attente, taux de succès du cache, quotas sur 5 heures et hebdomadaire |

Il suffit ensuite de brancher `statusLine` et `title` dans `~/.gemini/antigravity-cli/settings.json` :

```json
{
  "enableTerminalSandbox": true,
  "pickerGrouping": "grouped",
  "statusLine": {
    "type": "command",
    "command": "'/usr/bin/node' '/home/user/.agy-powerline/statusline.js'",
    "enabled": true
  },
  "title": {
    "type": "command",
    "command": "~/.gemini/antigravity-cli/title.sh",
    "enabled": true
  }
}
```

{% note info %}
Si vous activez `enableTerminalSandbox: true`, vérifiez également `permissions.deny` dans `settings.json` : `read_file(...)` n'accepte que des chemins de répertoire exacts (par exemple `read_file(/home/user/.ssh)`), jamais de joker `/**`, faute de quoi la validation du sandbox échoue et bloque toutes les commandes exécutées en sandbox.
{% endnote %}

---

## Inventaire complet des scripts

Toute cette mise en place réside dans le répertoire utilisateur et n'introduit aucune modification dans les dépôts métier :

| Fichier | Rôle |
| :--- | :--- |
| `~/.zshrc` (`agyr`) | Réutilisation du Keyring en SSH, appel au sélecteur sans argument ou avec `-r`, transmission directe des sous-commandes, injection automatique de `--project` |
| `~/.gemini/bin/agy-project.py` | Déduction à partir de la racine Git et création atomique à la volée de `~/.gemini/config/projects/<slug>.json` |
| `~/.gemini/bin/agy-pick.py` | Lecture seule de `conversation_summaries.db` avec filtrage strict des sessions sur le répertoire ou le dépôt courant |
| `~/.config/systemd/user/antigravity-cli-daemon.service` | Démon utilisateur unique gérant `agy remote-control serve` (pour le fonctionnement de Remote Control et `loginctl enable-linger`, voir le [volet n° 12 de la série de base](/fr/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)) |
| `~/.gemini/config/hooks.json` + `hooks/ask-question-state.py` | Suivi de l'état `ask_question` par fichier flag et envoi de notifications bureau lorsque le terminal n'a pas le focus |
| `~/.gemini/antigravity-cli/title.sh` | Extraction en un seul appel `jq` de l'état temps réel et affichage de la pastille 5 couleurs dans le titre de fenêtre |
| `~/.agy-powerline/statusline.config.json` | Barre d'état inférieure en double ligne de capsules |

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Ingénierie en pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Article suivant : [Proxy MCP à chargement différé et groupes d'onglets Chrome par session : lancement à la demande du navigateur, des conteneurs et regroupement automatique](/fr/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)
