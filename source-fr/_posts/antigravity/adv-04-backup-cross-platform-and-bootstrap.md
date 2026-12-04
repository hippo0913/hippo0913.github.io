---
title: "Sauvegarde de l'environnement AGY local, adaptation multiplateforme et initialisation en une commande"
date: 2026-11-28 19:25:00
updated: 2026-11-28 19:20:00
tags:
  - Antigravity
  - Gemini
  - Ingénierie
categories:
  - Guide Pratique Antigravity
series: antigravity-advanced
series_index: 4
description: "Après avoir accumulé scripts, Hooks, Skills et extensions au fil des trois premiers articles, comment condenser 1,4 Go de ~/.gemini en un dépôt privé de 1,1 Mo ? Décryptage de sync.py par liste blanche, fusion JSON multi-machines, porte de contrôle anti-fuite de secrets, adaptation macOS/Windows, ID fixe d'extension Chrome et bootstrap init.sh en une commande."
cover: /img/antigravity/adv-04-cover.webp
---

Au terme des trois premiers volets, mon poste local dispose désormais d'une configuration d'ingénierie parfaitement rodée : lanceur `agyr`, sélecteur de session par répertoire, barre de titre 5 couleurs, proxy MCP à chargement différé, Hooks anti-contournement, Skills globaux et extension Chrome de groupes d'onglets.

Mais plus l'environnement devient confortable, plus une angoisse monte : **si mon disque lâche ou si je passe demain sur un macOS ou un nouveau poste de développement, vais-je vraiment devoir tout reconstruire à la main à partir de mes notes ?**

J'ai passé en revue les outils de sauvegarde Antigravity disponibles sur GitHub (`antigravity-storage-manager`, `antigravity-sync`, etc.), mais la plupart ne s'intéressent qu'à l'IDE et à l'historique des conversations. Ils passent complètement à côté des scripts personnalisés de la CLI dispersés entre `~/.gemini/bin`, `~/.agents/skills`, `~/.agy-powerline`, `systemd` et `~/.zshrc`. À l'inverse, pousser tout le répertoire dans Git ou créer des liens symboliques avec GNU Stow revient à polluer instantanément le dépôt avec 1,1 Go de base de conversations, 244 Mo de `node_modules` et une foule de fichiers de cache générés à la volée.

Cet article présente la **solution de sauvegarde et d'initialisation sans aucune dépendance tierce** que j'ai finalement mise en production : un triptyque `manifest.json` + `sync.py` + `init.sh`, accompagné d'adaptations multiplateformes et d'un push quotidien automatique via `systemd --user`, pour obtenir une sauvegarde transparente au quotidien et une restauration complète en une seule commande `./init.sh` sur toute nouvelle machine.

<!-- more -->

![Architecture de sauvegarde par liste blanche de l'environnement AGY, d'adaptation multiplateforme et d'initialisation en une commande](/img/antigravity/adv-04-backup-bootstrap-architecture.webp)

---

## 1. Identifier ce qui mérite réellement d'entrer dans Git sur 1,4 Go

Avant d'écrire la moindre ligne de script, j'ai mesuré le volume réel de mon poste avec `du -sh ~/.gemini/*`. Le constat est contre-intuitif : **sur 1,4 Go au total, le code maison et les configurations uniques dont la perte ferait vraiment mal ne pèsent que 1,1 Mo** :

| Catégorie | Chemins et volume mesuré | Stratégie de sauvegarde |
| :--- | :--- | :--- |
| **Configuration et scripts clés (~1,1 Mo)** | `~/.gemini/bin/` (92 Ko)<br/>`~/.gemini/config/` (544 Ko, hors `node_modules`)<br/>`~/.gemini/antigravity-cli/{settings.json,title.py}`<br/>`~/.gemini/chrome-tab-group-ext/` (20 Ko)<br/>`~/.gemini/memory/knowledge-graph.jsonl` (108 Ko)<br/>`~/.agents/skills/` (hors `synced/` cloud)<br/>`~/.agy-powerline/{statusline.config.json,install.json,statusline.js}`<br/>`~/.config/systemd/user/antigravity-cli-daemon.service` | **Liste blanche stricte dans un dépôt Git privé** |
| **Dépendances reconstructibles (244 Mo)** | `~/.gemini/mcp-servers/*` | **Exclure `node_modules`** ; ne sauvegarder que les 4 paires `package.json` + `package-lock.json`, puis reconstruire à versions verrouillées en dix secondes via `npm ci` |
| **Identifiants sensibles (8 Ko)** | `~/.gemini/secrets/jira.env` | **Jamais versionnés** ; seul `templates/jira.env.example` figure dans le dépôt |
| **Données volumineuses d'exécution (1,1 Go)** | `~/.gemini/antigravity-cli/{conversations,brain,log,cache}` | **Hors Git** ; en cas de besoin d'archivage, passer par une sauvegarde à froid via `sqlite3.backup()` |

Deux recoins faciles à oublier lors de l'inventaire :
- `~/.agents/skills/` : c'est là que vivent les Skills globaux personnalisés (comme `code-review`, `debug-root-cause` ou `git-commit`), et non dans `~/.gemini/`. Le sous-répertoire voisin `synced/` est synchronisé automatiquement par le cloud et doit impérativement être exclu.
- `~/.gemini/memory/knowledge-graph.jsonl` : la mémoire persistante en graphe de connaissances inter-sessions est un simple fichier texte JSONL ; la versionner dans un dépôt Git privé offre en prime un historique complet des évolutions de la mémoire.

---

## 2. Extraire proprement `agyr` de `~/.zshrc`

Il ne faut surtout pas sauvegarder l'intégralité de `~/.zshrc` : ce fichier regorge de paramètres propres à une seule machine (CUDA, proxy, chemins d'entreprise, etc.).

J'ai donc isolé les 80 lignes d'initialisation de l'environnement D-Bus/Keyring et la fonction `agyr()` introduites dans le premier article dans un fichier autonome `~/.gemini/bin/agyr.zsh` (en remplaçant au passage `/home/user/.local/bin` par `$HOME/.local/bin`). À la fin de `~/.zshrc`, il ne reste plus qu'un bloc de trois lignes encadré par des balises de début et de fin :

```zsh
# >>> ai-env agyr >>>
[[ -r "$HOME/.gemini/bin/agyr.zsh" ]] && source "$HOME/.gemini/bin/agyr.zsh"
# <<< ai-env agyr <<<
```

Ainsi, sur n'importe quel nouveau poste, le script de restauration se contente d'ajouter ou de mettre à jour ce bloc de manière idempotente, **sans jamais écraser ni corrompre le `.zshrc` existant**.

---

## 3. Synchroniseur par liste blanche : normalisation des chemins, fusion multi-machines et porte de contrôle anti-fuite

Je n'ai pas voulu introduire `chezmoi` (inutile d'installer un outil supplémentaire et d'apprendre une syntaxe `.tmpl` juste pour sauvegarder AGY). J'ai écrit `manifest.json` + `sync.py` uniquement avec la bibliothèque standard Python, en réservant dès le départ les répertoires racines `files/agy/`, `files/claude/` et `files/codex/` pour pouvoir gérer d'autres outils IA dans le même dépôt par la suite.

Voici le flux complet des données :

{% mermaid %}
flowchart LR
    LOC["Fichiers locaux<br/>~/.gemini · ~/.agents · ~/.agy-powerline"] --> EXP["sync.py export"]
    EXP --> NORM["Normalisation des chemins<br/>$HOME → __HOME__<br/>node → __NODE__"]
    NORM --> STRIP["strip_keys : retrait des champs locaux<br/>trustedWorkspaces / remoteControlHostname"]
    STRIP --> CHK{"sync.py check<br/>anti-fuite / limite 2 Mo / noms interdits"}
    CHK -- "Anomalie détectée" --> BLOCK["Blocage du commit + alerte bureau"]
    CHK -- "Valide" --> GIT["Dépôt Git privé<br/>(ai-env-backup)"]
    GIT --> RES["sync.py restore"]
    RES --> MERGE["Expansion __HOME__/__NODE__<br/>préservation des champs locaux existants"]
    MERGE --> NEW["Nouvelle machine / autre poste"]
{% endmermaid %}

### 1. Pourquoi la fusion JSON au niveau des clés (`strip_keys`) est indispensable

Avec une seule machine de développement, une simple copie de fichiers semble suffire. Mais dès que l'on synchronise en parallèle un poste Linux au bureau et un macOS à la maison, deux fichiers entrent systématiquement en conflit :
- `trustedWorkspaces` dans `settings.json` (les chemins de dépôts diffèrent complètement d'une machine à l'autre) ;
- `userSettings.cliRemoteControlHostname` et `remoteControlHostname` dans `config.json` (chaque machine possède son propre nom d'instance de contrôle à distance).

Déclarer `strip_keys` dans `manifest.json` permet de découpler ces champs proprement :

```json
{
  "version": 2,
  "placeholder": "__HOME__",
  "node_placeholder": "__NODE__",
  "max_file_bytes": 2097152,
  "items": [
    {
      "id": "gemini-config-json",
      "type": "file",
      "source": ".gemini/config/config.json",
      "repo": "files/agy/gemini/config/config.json",
      "templated": true,
      "mode": "0600",
      "strip_keys": [
        "userSettings.cliRemoteControlHostname",
        "userSettings.remoteControlHostname"
      ]
    },
    {
      "id": "gemini-cli-settings",
      "type": "file",
      "source": ".gemini/antigravity-cli/settings.json",
      "repo": "files/agy/gemini/antigravity-cli/settings.json",
      "templated": true,
      "mode": "0600",
      "strip_keys": ["trustedWorkspaces"]
    }
  ]
}
```

À l'export, `sync.py` supprime automatiquement ces clés et remplace le chemin local renvoyé par `shutil.which("node")` (par exemple `/usr/bin/node`) par le marqueur `__NODE__`. À la restauration, si le fichier JSON existe déjà sur la machine cible, les champs locaux d'origine sont réinjectés dans le résultat tandis que `__NODE__` est résolu vers le véritable binaire Node du poste cible (comme `/opt/homebrew/bin/node` sur macOS Apple Silicon) :

```python
def restore_file(src: Path, dest: Path, *, templated: bool, replacements: list[tuple[str, str]],
                 strip_keys: list[str] | None = None, mode: int | None = None) -> None:
    raw = src.read_bytes()
    if templated and is_text_bytes(raw):
        text = apply_replacements(raw.decode("utf-8"), replacements)
        raw = text.encode("utf-8")

    if strip_keys and dest.is_file() and is_text_bytes(raw):
        incoming = json.loads(raw.decode("utf-8"))
        existing = json.loads(dest.read_text(encoding="utf-8"))
        if isinstance(incoming, dict) and isinstance(existing, dict):
            for key_path in strip_keys:
                found, val = get_nested(existing, key_path)
                if found:
                    set_nested(incoming, key_path, val)
            raw = (json.dumps(incoming, ensure_ascii=False, indent=2) + "\n").encode("utf-8")

    write_file_atomic(dest, raw, mode=mode)
```

### 2. Quatre portes de contrôle anti-fuite avant chaque commit (`sync.py check`)

Même un dépôt privé ne doit jamais être exposé sans filet. Avant tout `git commit`, `sync.py push` exécute obligatoirement quatre vérifications ; au moindre échec, le script s'interrompt immédiatement et affiche une notification bureau :

- **Répertoires et noms de fichiers interdits** : blocage de tout chemin contenant `secrets/`, `node_modules/`, `.git/`, `*.env` (seul `*.env.example` est autorisé), `*.key`, `*.pem` ou `*.db` ;
- **Plafond de 2 Mo par fichier** : évite de glisser par erreur une base SQLite ou un binaire dans un répertoire en liste blanche ;
- **Expressions régulières de détection de secrets** : recherche de motifs tels que `ghp_`/`gho_`, `sk-`, `AKIA...`, `PRIVATE KEY` et `JIRA_PERSONAL_TOKEN=<valeur non vide>` ;
- **Contrôle de normalisation des chemins** : vérifie qu'aucun fichier marqué `templated` ne conserve en dur le `$HOME` brut de la machine d'origine.

---

## 4. Les 4 adaptations multiplateformes décisives pour macOS et Windows

Une fois le dépôt de sauvegarde en place, j'ai relu ligne par ligne tous les scripts des articles 1 et 2 à l'aune de macOS et de Windows. J'y ai débusqué 4 défauts bloquants qui **cassaient à coup sûr** hors Linux, et je les ai corrigés dans la foulée :

| Implémentation d'origine | Problème lors du changement d'OS | Adaptation multiplateforme |
| :--- | :--- | :--- |
| `title.sh` (`mapfile` de bash 4 + `jq` + `sha256sum`) | Le bash 3.2 par défaut de macOS **n'a pas `mapfile`**, ni `sha256sum` (remplacé par `shasum -a 256`) | Réécrit en un script `title.py` de 80 lignes sans dépendance ; `settings.json` pointe désormais vers `python3 ~/.gemini/antigravity-cli/title.py` |
| `ask-question-state.py` limité à `xdotool` / `notify-send` | Aucune notification sur macOS, et chemin `/tmp` codé en dur | Passage à `tempfile.gettempdir()` et ajout d'une branche `sys.platform == "darwin"` utilisant `osascript` pour détecter le terminal actif et afficher les notifications système |
| `chrome-devtools-mcp-lazy.py` codant en dur `/usr/bin/google-chrome` et `import fcntl` | Sur macOS, Chrome se trouve dans `/Applications/Google Chrome.app/...` ; sur Python Windows natif, `ImportError: fcntl` immédiat | Détection automatique des chemins Chrome / Docker selon `sys.platform` ; `fcntl` sous POSIX et `msvcrt` sous Windows ; lancement direct via `python3` dans `mcp_config.json`, sans wrapper `.sh` |
| `chrome-tab-group-ext` sans champ `"key"` | Chrome calcule l'ID d'extension à partir du hash du chemin absolu local : changer d'utilisateur ou d'OS change l'ID et oblige à le recopier manuellement | Ajout d'une clé publique RSA fixe `"key"` dans `manifest.json` afin de figer définitivement un Extension ID identique sur toutes les machines |

### 1. Verrouiller un ID permanent pour une extension Chrome non empaquetée

Beaucoup ignorent comment Chrome calcule l'identifiant d'une extension non empaquetée : en l'absence du champ `"key"` dans `manifest.json`, Chrome hache le chemin absolu du répertoire local. **En revanche, dès qu'une clé publique RSA au format DER encodée en Base64 est inscrite dans `"key"`, Chrome dérive l'identifiant exclusivement des 16 premiers octets du SHA-256 de cette clé publique (mappés sur `a-p`)**. Résultat : quel que soit l'OS ou le répertoire d'installation, l'extension obtient exactement le même ID de 32 caractères :

```python
import base64, hashlib, subprocess

# Extraire uniquement la clé publique dans manifest.json et rejeter la clé privée sans l'écrire sur disque
priv = subprocess.check_output(["openssl", "genrsa", "2048"], stderr=subprocess.DEVNULL)
pub_der = subprocess.check_output(["openssl", "rsa", "-pubout", "-outform", "DER"], input=priv, stderr=subprocess.DEVNULL)
b64_key = base64.b64encode(pub_der).decode("ascii")
digest = hashlib.sha256(pub_der).hexdigest()[:32]
ext_id = "".join(chr(ord("a") + int(c, 16)) for c in digest)
print("EXT_ID =", ext_id)
print("PUB_KEY =", b64_key)
```

Il suffit de coller `PUB_KEY` dans le champ `"key"` de `~/.gemini/chrome-tab-group-ext/manifest.json`, puis d'enregistrer `EXT_ID` dans le fichier voisin `extension_id` versionné dans le dépôt de sauvegarde. Sur toute nouvelle machine, un simple chargement du dossier suffit, sans jamais avoir à copier-coller l'ID d'extension.

### 2. Notifications natives macOS protégées contre l'injection (`ask-question-state.py`)

Un détail précieux en passant : lorsqu'on appelle `osascript` depuis Python pour émettre une notification macOS, **il ne faut jamais interpoler le titre ou le corps du message avec une f-string dans le code AppleScript** (un nom de projet contenant un guillemet provoque aussitôt une erreur de syntaxe, voire une injection de commande). Le plus propre consiste à passer les valeurs en arguments via `on run argv` :

```python
if sys.platform == "darwin":
    osascript = shutil.which("osascript")
    if osascript:
        script = "on run argv\ndisplay notification (item 2 of argv) with title (item 1 of argv)\nend run"
        subprocess.Popen(
            [osascript, "-e", script, title, body],
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            start_new_session=True, close_fds=True,
        )
```

---

## 5. Initialisation en une commande (`init.sh`) et push quotidien automatique

Disposer de `sync.py restore` ne suffit pas : lors d'une migration sur un nouveau poste, je veux qu'après un `git clone`, une unique commande `./init.sh` automatise tout ce qui peut l'être.

{% mermaid %}
sequenceDiagram
    participant U as Développeur (nouveau poste)
    participant I as ./init.sh
    participant S as sync.py restore
    participant N as npm ci (mcp-servers)
    participant D as systemd --user

    U->>I: ./init.sh
    I->>I: [1/5] Vérification python3/git/node/npm/jq/xdotool
    I->>S: [2/5] Restauration, expansion __HOME__/__NODE__, injection .zshrc
    I->>I: [3/5] Création de secrets/ en 0700 et copie de jira.env.example
    I->>N: [4/5] Parcours des 4 répertoires MCP et exécution de npm ci
    I->>D: [5/5] Activation du démon remote-control et du timer quotidien
    I-->>U: Affichage de la checklist manuelle (login agy / jira.env / extension)
{% endmermaid %}

`init.sh` accepte les options `--target DIR` et `--skip-npm`, pensées exprès pour répéter des exercices de restauration à blanc dans un répertoire vide sous `/tmp` (**une sauvegarde jamais testée équivaut à une absence de sauvegarde**) :

```bash
# Simuler la restauration sur une machine macOS disposant déjà d'un espace de travail et d'un nom d'hôte locaux
python3 sync.py restore --target /tmp/test-cross-machine --node-bin /opt/homebrew/bin/node

# Exécuter init.sh deux fois pour vérifier l'idempotence (pas de doublon dans .zshrc, permissions 700/600/755 exactes)
./init.sh --target /tmp/test-restore --skip-npm
./init.sh --target /tmp/test-restore --skip-npm
```

Enfin, un timer `systemd --user` pallie une faiblesse humaine bien connue — oublier de pousser ses sauvegardes au bout de deux semaines :

```ini
# ~/.config/systemd/user/ai-env-backup.timer
[Unit]
Description=Daily backup of local AI/AGY environment

[Timer]
OnCalendar=*-*-* 20:30:00
RandomizedDelaySec=10m
Persistent=true

[Install]
WantedBy=timers.target
```

`Persistent=true` garantit que si la machine est éteinte à 20 h 30, la tâche sera rattrapée automatiquement au démarrage suivant. Le service associé lance `python3 .../sync.py push --quiet` : s'il n'y a aucune modification, il se termine silencieusement avec le code 0 ; s'il détecte un changement (mise à jour du graphe de mémoire ou d'un script) et que l'analyse de sécurité passe, il crée le commit et pousse automatiquement en SSH.

{% note info %}
Une fois le timer `systemd --user` configuré, **lancez impérativement une exécution réelle avec `systemctl --user start <service>`** au lieu de vous fier uniquement à la liste des timers : l'environnement d'exécution en arrière-plan de `systemd` est minimal, et seul un test complet confirme que la clé SSH, l'identité Git et la chaîne de push fonctionnent bien sans terminal interactif.
{% endnote %}

---

## Navigation dans la série

- Article précédent : [Isolation projet `.agent/`, Hooks double protocole et plugins DB/Redis en lecture seule](/fr/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)
- Article suivant : [Piloter Chrome en parallèle sur plusieurs sessions sans conflits : appartenance des onglets, verrou d'exclusion mutuelle du bureau et 6e couleur d'état](/fr/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)
- Sommaire : [Google Antigravity (AGY) · Ingénierie en pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Série fondamentale : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
