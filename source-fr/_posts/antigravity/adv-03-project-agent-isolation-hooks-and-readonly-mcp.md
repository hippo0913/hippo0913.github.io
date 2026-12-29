---
title: "Isolation projet .agent/, Hooks double protocole et plugins DB/Redis en lecture seule"
date: 2026-11-28 17:45:00
updated: 2026-11-28 17:45:00
tags:
  - Antigravity
  - Gemini
  - Ingénierie
categories:
  - Guide Pratique Antigravity
series: antigravity-advanced
series_index: 3
description: "Mise en œuvre en ingénierie dans un vrai dépôt métier où cohabitent plusieurs outils de programmation IA : règles .agent/ sans aucune dépendance inter-outils, Hooks double protocole anti-contournement par analyse lexicale/heredoc/AST Python, et plugin MCP local K3s PostgreSQL/Redis en lecture seule dont les identifiants n'entrent ni dans Git, ni dans ps aux, ni dans stderr."
cover: /img/antigravity/adv-03-cover.webp
---

Les deux articles précédents portaient uniquement sur l'expérience utilisateur de votre poste local, sans toucher aux dépôts métier. Mais dès que l'on introduit `agy` dans un vrai dépôt d'équipe, les problèmes changent immédiatement de nature :

1. **La cohabitation multi-outils crée vite des contaminations croisées** : dans un même dépôt, certains collègues utilisent Cursor, d'autres Codex, d'autres Claude Code, et moi AGY. Si, par facilité, je fais pointer `.agent/` vers des scripts dans `.codex/` ou `.claude/`, le jour où un collègue réorganise son arborescence, AGY casse sans prévenir ; inversement, je ne dois pas modifier les répertoires maintenus par les autres.
2. **Des contraintes purement documentaires finissent toujours par être enfreintes par l'Agent** : `AGENTS.md` a beau stipuler noir sur blanc « interdiction de lancer `go test` / `pnpm dev` sur l'hôte, tout passe par le Pod K3s local » et « interdiction d'utiliser Docker hors documentation », dès que le contexte s'allonge, le modèle retape mécaniquement `go test ./...` ou passe par un `bash -c` ou un `python -c` pour contourner la règle.
3. **Interroger les bases locales doit rester pratique sans risquer ni suppression de données ni fuite de mot de passe dans les logs** : lors d'un débogage d'intégration, laisser l'Agent consulter directement le PostgreSQL et le Redis du cluster K3s local fait gagner un temps précieux ; mais glisser une chaîne de connexion contenant un mot de passe dans des arguments CLI ou un fichier de configuration empêche non seulement de versionner dans Git, mais expose aussi le secret dans `ps aux` et `stderr`.

En m'appuyant sur la configuration réellement déployée dans un dépôt microservices Go + Vue + K3s (dont le nom du dépôt et le préfixe des variables d'environnement ont été anonymisés en `app-cloud` / `APP_*`), cet article détaille trois briques clés : **l'isolation des répertoires, les Hooks double protocole anti-contournement et le plugin local DB/Redis en lecture seule**.

<!-- more -->

![Architecture projet combinant isolation .agent/, Hooks anti-contournement et plugin local DB/Redis en lecture seule](/img/antigravity/adv-03-project-defense-architecture.webp)

---

## 1. Cohabitation multi-outils : tracer une frontière nette entre `.agent/` et les `scripts/` communs

Lorsque la racine d'un dépôt héberge plusieurs répertoires d'outils IA en parallèle, la séparation la plus robuste tient en un seul principe : **chaque outil gère sa configuration privée dans son coin, tandis que tous les scripts d'ingénierie qui exécutent le vrai travail descendent dans `scripts/` à la racine du dépôt**.

```text
app-cloud/
├── AGENTS.md                       # Instructions générales du dépôt
├── scripts/                        # Scripts d'ingénierie déterministes partagés par tous les outils
│   ├── dev-runtime.py              # Exécution centralisée build/lint/tests dans les Pods K3s locaux
│   ├── k8s-local-host.py           # Résolution de l'IP LAN de l'interface réseau physique locale
│   ├── hook-command-policy.py      # Double protocole (--protocol codex|agy) bloquant le build sur l'hôte
│   └── hook-docs-sidebar.py        # Double protocole synchronisant la barre latérale par empreinte de chemin
├── .agent/                         # Dédié à AGY, aucune dépendance envers .codex / .claude
│   ├── hooks.json                  # Monte les scripts racine scripts/hook-*.py --protocol agy
│   ├── rules/
│   │   ├── agy-workspace.md        # trigger: always_on, frontières d'isolation et routage des skills
│   │   └── auto-lint-after-edit.md # trigger: always_on, porte lint séquentielle après édition
│   ├── skills/                     # Skills spécifiques au projet (proj-review / proj-jira, etc.)
│   └── plugins/
│       └── local-k3s-mcp/          # Plugin MCP projet PG / Redis en lecture seule
├── .codex/                         # Maintenu par les collègues, lecture/modification interdites à AGY
├── .claude/                        # Maintenu par les collègues, lecture/modification interdites à AGY
└── .cursor/                        # Maintenu par les collègues, lecture/modification interdites à AGY
```

### 1. Ancrer les règles d'isolation dans le contexte avec `trigger: always_on`

`.agent/rules/agy-workspace.md` va droit au but en posant cinq limites strictes :

```markdown
---
trigger: always_on
description: Frontières d'isolation dédiées à Antigravity (AGY) et contraintes d'exécution locales du projet
---

# Règles d'isolation et d'exécution AGY du projet

1. **Aucune dépendance envers Codex / Claude** :
   - Les règles, skills, Hooks et plugins propres à AGY sont centralisés dans `.agent/`, et les scripts d'ingénierie communs appellent `scripts/`.
   - Interdiction de lire, référencer ou dépendre d'un quelconque script, Hook, skill ou artefact issu de `.codex/` ou `.claude/`.
   - Ne jamais modifier `.codex/`, `.claude/` ou `.cursor/` maintenus par les collègues.
2. **Environnement d'exécution local (K3s prioritaire, exception Docker pour la doc)** :
   - Les builds, lints et tests métier s'exécutent dans les Pods K3s via `python3 scripts/dev-runtime.py exec <service> ...` ; Docker/Compose est interdit hors documentation.
3. **Priorité du routage des skills projet sur les skills globaux** :
   - Utiliser en priorité le skill projet `proj-review` pour la revue de code (avant le skill global `code-review`).
   - Utiliser en priorité le skill projet `proj-jira` pour les commits et MR métier (avant le skill global `git-commit`), en respectant le format imposé.
4. **Périmètre d'usage du MCP projet (`local-k3s-mcp`)** :
   - `local-k3s-mcp_db` est strictement en lecture seule et limité à 100 lignes ; `local-k3s-mcp_redis` n'exécute par défaut que des lectures (`get`, `list`).
5. **Forme des commandes en sandbox** :
   - Conserver un préfixe littéral stable (ex. `python3 scripts/dev-runtime.py exec ...`) sans `$()`, expansions de variables ni wrappers inutiles afin de réutiliser les autorisations par préfixe et réduire les confirmations répétées.
```

### 2. Lancer immédiatement un lint séquentiel après chaque édition (`auto-lint-after-edit.md`)

Un autre fichier très utile est `.agent/rules/auto-lint-after-edit.md` (également en `trigger: always_on`). Auparavant, le moyen le plus sûr de saturer le CPU et la RAM du poste de développement était de laisser l'Agent lancer plusieurs `golangci-lint` en parallèle ou ajouter `--fix` côté front-end au risque de reformater des fichiers sans rapport. On fixe donc des paramètres strictement séquentiels :

- **Backend Go** : `python3 scripts/dev-runtime.py exec api-service-dev env GOMAXPROCS=1 GOFLAGS=-p=1 golangci-lint run --concurrency=1 <chemins-de-paquets-impactés>`
- **Frontend (Vue / TS / CSS)** : `python3 scripts/dev-runtime.py exec web-dev sh -ec 'npx oxlint <fichiers...> && npx eslint <fichiers...> && npx stylelint <fichiers-style-ou-vue...>'` (avec interdiction explicite de `--fix`)

---

## 2. Hooks d'analyse statique anti-contournement : oubliez le simple `if "docker" in cmd`

Les fichiers de règles ne sont que des « contraintes souples ». Les lignes rouges véritablement infranchissables doivent être confiées à des Hooks `PreToolUse` / `PostToolUse` pour garantir un blocage déterministe.

En première version, beaucoup écrivent un simple `if "docker" in command: deny`. Au bout de deux jours, cette approche échoue sur les deux tableaux :
- **Faux positifs en série sur des commandes légitimes** : `git commit -m "fix docker docs"`, `rg "docker" README.md`, ou encore un heredoc rédigeant une page de documentation se retrouvent bloqués ;
- **Contournements triviaux non détectés** : `env -S "docker ps"`, `timeout 5 docker build .`, `sh -c "go test ./..."`, `$(go build)`, ou même `python3 -c 'import subprocess; subprocess.run(["docker", "ps"])'` passent tous sans encombre.

Aussi bien au niveau utilisateur (`~/.gemini/config/hooks/deny-docker-agy.py`) qu'au niveau projet (`scripts/hook-command-policy.py`), j'ai basculé vers un **analyseur purement statique (qui n'exécute jamais aucune entrée)** dont la chaîne complète est la suivante :

{% mermaid %}
flowchart TD
    CMD["CommandLine brute"] --> HD["strip_heredocs()<br/>Retire les heredocs quotés"]
    HD --> SUB["substitutions()<br/>Extrait $(...) et backticks"]
    SUB --> LEX["Découpage shlex"]
    LEX --> WRAP{"Wrapper / interpréteur ?"}
    WRAP -- "env / sudo / xargs / sh -c" --> REC["Déballage récursif"]
    WRAP -- "python -c / stdin" --> AST["ast.parse commandes littérales"]
    WRAP -- "Commande simple" --> RULE{"Politique bloquée ?"}
    AST --> RULE
    RULE -- "Oui" --> DENY["decision: deny"]
    RULE -- "Non" --> ALLOW["decision: allow"]
{% endmermaid %}

### 1. Deux détails techniques clés du pare-feu Docker utilisateur (`deny-docker-agy.py`)

Ce script de 359 lignes a pour rôle « d'interdire globalement Docker/Compose hors documentation, en n'autorisant qu'une liste blanche stricte d'opérations sur le conteneur documentaire `docs-dev` ». Les deux mécanismes les plus réutilisables sont **l'inspection statique par AST Python** et **le balayage de heredocs sensible aux guillemets multilignes** :

```python
EXEC_SINKS = {"run", "Popen", "call", "check_call", "check_output", "system", "popen", "execv", "execvp"}


def python_commands(source):
    """Recognize common literal subprocess/os calls without running Python code."""
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return
    values = {}

    def literal(node):
        if isinstance(node, ast.Name):
            return values[node.id]
        if isinstance(node, (ast.List, ast.Tuple)):
            return [literal(item) for item in node.elts]
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Add):
            return literal(node.left) + literal(node.right)
        if isinstance(node, ast.JoinedStr):
            parts = []
            for part in node.values:
                if isinstance(part, ast.Constant) and isinstance(part.value, str):
                    parts.append(part.value)
                elif isinstance(part, ast.FormattedValue) and part.conversion == -1 and part.format_spec is None:
                    val = literal(part.value)
                    if not isinstance(val, str):
                        raise ValueError("Non-string f-string value in command")
                    parts.append(val)
                else:
                    raise ValueError("Unsupported f-string expression in command")
            return "".join(parts)
        return ast.literal_eval(node)

    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            try:
                assigned = literal(node.value)
            except (ValueError, TypeError, KeyError):
                for target in node.targets:
                    if isinstance(target, ast.Name):
                        values.pop(target.id, None)
                continue
            for target in node.targets:
                if isinstance(target, ast.Name):
                    values[target.id] = assigned
            continue
        if not isinstance(node, ast.Call):
            continue
        name = node.func.attr if isinstance(node.func, ast.Attribute) else ""
        if name not in EXEC_SINKS:
            continue
        if any(kw.arg is None for kw in node.keywords):
            raise ValueError(f"Unresolvable **kwargs passed to {name}()")
        argument = node.args[0] if node.args else next(
            (kw.value for kw in node.keywords if kw.arg in {"args", "command", "cmd"}),
            None,
        )
        if argument is None:
            continue
        try:
            command = literal(argument)
        except (ValueError, TypeError, KeyError) as exc:
            raise ValueError(f"Unresolvable dynamic command argument in {name}()") from exc
        if isinstance(command, str):
            inspect(command)
        elif isinstance(command, list) and all(isinstance(value, str) for value in command):
            segment(command)
        else:
            raise ValueError(f"Unsupported command argument type in {name}()")
```

Même si quelqu'un écrit :

```bash
python3 -c 'cmd = ["doc" + "ker", "ps"]; import subprocess; subprocess.run(cmd)'
```

Sans exécuter la moindre ligne de Python, `literal()` évalue statiquement les affectations de variables, les concaténations de chaînes et les f-strings statiques avant de transmettre le résultat à `inspect()` ou `segment()`. Si un point d'exécution reçoit des arguments dynamiques impossibles à résoudre statiquement (variables d'environnement, `*args`/`**kwargs`), il lève `ValueError` (fail-closed) au lieu de partager `except: continue` avec `ast.Assign`. Un simple `cat <<'EOF' > doc.md` mentionnant `docker` reste écarté par `strip_heredocs()` sans faux positif.

### 2. Réutiliser un seul script projet en double protocole (`--protocol codex | agy`)

Dans le dépôt, mes collègues utilisent Codex et moi AGY : les champs de charge utile et les codes de sortie des Hooks `PreToolUse` / `PostToolUse` diffèrent entre les deux outils, mais la logique d'interception sous-jacente est identique à 100 %. Inutile de dupliquer deux scripts qui finiraient par diverger : il suffit d'ajouter une option `--protocol` dans `scripts/hook-*.py`.

Comparatif des différences clés entre les deux protocoles :

| Dimension | Style Codex / Claude | Antigravity (`--protocol agy`) |
| :--- | :--- | :--- |
| Champ nom d'événement | `hook_event_name` | `hookEventName` |
| Nom d'outil et arguments | `tool_name` / `tool_input.command` | `toolCall.name` / `toolCall.args.CommandLine` |
| Autorisation `PreToolUse` | Code de sortie `0` | stdout renvoie `{"decision": "allow"}` avec code de sortie `0` |
| Blocage `PreToolUse` | Message d'erreur sur `stderr` avec code de sortie `2` | stdout renvoie `{"decision": "deny", "reason": "..."}` avec code de sortie `0` |
| Retour normal `PostToolUse` | Peut inclure `{"systemMessage": "..."}` | stdout renvoie `{}` |

Dans `.agent/hooks.json`, il suffit de brancher les scripts de la racine du dépôt en passant `--protocol agy` :

```json
{
  "no-host-compile": {
    "PreToolUse": [
      {
        "matcher": "run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 -B ../scripts/hook-command-policy.py --protocol agy",
            "timeout": 10
          }
        ]
      }
    ]
  },
  "update-docs-sidebar": {
    "PostToolUse": [
      {
        "matcher": "write_file|edit_file|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 -B ../scripts/hook-docs-sidebar.py --protocol agy",
            "timeout": 60
          }
        ]
      }
    ]
  }
}
```

{% note info %}
Prêtez attention à l'option `-B` sur la ligne de commande (elle empêche la création de `__pycache__`) ainsi qu'au chemin relatif `../scripts/...` : lors de l'exécution de `.agent/hooks.json` par AGY, il faut tenir compte du répertoire de travail de référence, et `-B` évite de polluer `scripts/` avec des fichiers `.pyc` non suivis par Git.
{% endnote %}

Le point d'entrée double protocole dans `scripts/hook-command-policy.py` reste extrêmement sobre (moins de 30 lignes) :

```python
def extract_command(payload, protocol):
    if not isinstance(payload, dict):
        raise ValueError("L'entrée du Hook doit être un objet JSON.")
    if protocol == "agy":
        args = payload.get("toolCall", {}).get("args", {})
        command = args.get("CommandLine") if isinstance(args, dict) else None
    else:
        tool_input = payload.get("tool_input")
        command = tool_input.get("command") if isinstance(tool_input, dict) else None
    if not isinstance(command, str):
        raise ValueError("Impossible de parser l'entrée du Hook de commande ; exécution refusée.")
    return command


def run_protocol(protocol):
    try:
        payload = json.load(sys.stdin)
        command = extract_command(payload, protocol)
        inspect(command)
        if protocol == "agy":
            print(json.dumps({"decision": "allow"}, ensure_ascii=False))
        return 0
    except (ValueError, TypeError, AttributeError) as exc:
        if protocol == "agy":
            print(json.dumps({"decision": "deny", "reason": str(exc)}, ensure_ascii=False))
            return 0
        print(str(exc), file=sys.stderr)
        return 2
```

### 3. Synchronisation incrémentale de la barre latérale de documentation via `PostToolUse` par empreinte de chemins (`hook-docs-sidebar.py`)

Le site de documentation repose sur VitePress : tout ajout, suppression ou renommage d'un fichier `docs/**/*.md` impose de relancer le générateur de barre latérale, mais **la simple modification du corps d'un fichier Markdown ne nécessite aucune régénération**. Si chaque édition déclenchait `gen-sidebar.ts` dans le conteneur, la rédaction d'une page deviendrait vite insupportable.

`scripts/hook-docs-sidebar.py` rend ce surcoût pratiquement imperceptible grâce à quatre couches de filtrage :

1. **Filtrage rapide par outil** : sous AGY, `edit_file` ne modifie jamais les noms de fichiers et renvoie aussitôt `{}` ; `write_file` ne laisse passer que les chemins `.md` ; `run_command` ignore les commandes simples en lecture seule (`rg`, `cat`, `ls`, `git status/diff/log`, etc., tout en restant prudent dès qu'une commande contient `; | & > < $` ou `rg --pre` afin de vérifier le système de fichiers).
2. **Contrôle de frontière de worktree** : un appel à `git worktree list --porcelain -z` confirme que `cwd` appartient bien au dépôt courant ou à un worktree enregistré, empêchant toute synchronisation hors périmètre.
3. **Empreinte SHA-256 de l'ensemble des chemins relatifs** : on calcule le SHA-256 uniquement sur la liste triée des chemins relatifs `.md` sous `docs/` (sans lire le contenu d'aucun fichier !), puis on la compare à `tmp/app-docs-sidebar/state.json`. Un renommage change le hash même si le nombre de fichiers reste constant ; une modification de texte laisse le hash strictement inchangé et sort immédiatement.
4. **Verrou de fichier exclusif + état figé en cas d'échec** : `fcntl.flock` sérialise les écritures concurrentes, puis une seconde empreinte est calculée après génération au cas où la documentation aurait bougé pendant la synchronisation ; en cas d'échec, l'ancienne empreinte est conservée pour garantir une nouvelle tentative automatique à l'opération suivante.

Extrait clé :

```python
def fingerprint(root):
    """Comparer uniquement les chemins relatifs triés, afin de détecter aussi les renommages à nombre égal."""
    entries = []
    for directory, dirs, files in os.walk(root / "docs", followlinks=False):
        base = Path(directory)
        dirs[:] = sorted(
            d for d in dirs
            if not d.startswith((".", "_")) and d != "node_modules" and not (base / d).is_symlink()
        )
        for name in files:
            if name.endswith(".md"):
                entries.append(str((base / name).relative_to(root)))
    return hashlib.sha256(json.dumps(sorted(entries), ensure_ascii=False).encode()).hexdigest()


def synchronize(root, runner_root=None):
    runner_root = root if runner_root is None else runner_root
    cache = root / Path("tmp/app-docs-sidebar")
    cache.mkdir(parents=True, exist_ok=True)
    state_path = cache / "state.json"
    with (cache / "sync.lock").open("a") as lock:
        # Sondage non bloquant pendant 5 s pour acquérir le verrou exclusif...
        before = fingerprint(root)
        try:
            state = json.loads(state_path.read_text())
        except (FileNotFoundError, ValueError):
            state = None
        expected = {"paths": before}
        if (root / OUTPUT).is_file() and state == expected:
            return False

        result = subprocess.run(["bash", str(runner_root / "scripts/docs-sync.sh")], cwd=root, capture_output=True, text=True, timeout=40)
        if result.returncode:
            raise RuntimeError(f"La commande de génération de documentation a quitté avec le code {result.returncode}")
        if fingerprint(root) != before:
            raise RuntimeError("La documentation a changé pendant la synchronisation ; une nouvelle synchronisation est requise")

        pending = state_path.with_suffix(".tmp")
        pending.write_text(json.dumps(expected) + "\n")
        pending.replace(state_path)
        return True
```

---

## 3. Plugin MCP projet DB & Redis en lecture seule : zéro exposition des identifiants de bout en bout

Le dernier point de friction fréquent consiste à laisser l'Agent interroger le PostgreSQL et le Redis du cluster K3s local.

Si l'on cède à la facilité en codant la chaîne de connexion en dur dans le `mcp_config.json` global, on tombe immédiatement sur trois pièges :
1. Dès que l'on change de projet ou de branche, les ports ou mots de passe ne correspondent plus ;
2. Le mot de passe en clair traîne dans `mcp_config.json` ou dans les arguments CLI, exposé à tout moment à un simple `ps aux` ;
3. Certains serveurs MCP upstream impriment la chaîne de connexion sur `stderr` au démarrage, remplissant les journaux (logs) de mots de passe en clair.

Ma solution consiste à intégrer au dépôt un plugin AGY de niveau projet, `.agent/plugins/local-k3s-mcp/`, articulé autour de trois exigences : **versions verrouillées, lecture seule avec plafond de lignes, et triple étanchéité des identifiants (jamais dans Git, jamais dans les arguments OS, jamais dans `stderr`)** :

{% mermaid %}
flowchart LR
    MC["mcp_config.json"] --> L["launcher.py db|redis"]
    L --> V["Vérifier version figée<br/>dbhub / redis-mcp"]
    L --> C["Lire IP LAN + secrets.json"]
    C -- "db" --> PG["APP_DB_DSN<br/>dbhub readonly=true"]
    C -- "redis" --> RD["APP_REDIS_URL<br/>delete env après lecture"]
    PG --> SIL["stderr→/dev/null<br/>os.execvpe"]
    RD --> SIL
{% endmermaid %}

### 1. Manifeste du plugin et résolution de chemin de secours (`plugin.json` + `mcp_config.json`)

`plugin.json` reste minimaliste :

```json
{
  "name": "local-k3s-mcp",
  "author": "Local Developer"
}
```

`mcp_config.json` emploie une courte séquence POSIX shell avec trois niveaux de repli autour de `$PLUGIN_ROOT`, afin de localiser `launcher.py` qu'il soit invoqué depuis la racine du dépôt ou depuis le répertoire du plugin :

```json
{
  "mcpServers": {
    "db": {
      "command": "sh",
      "args": [
        "-c",
        "if [ -n \"${PLUGIN_ROOT:-}\" ] && [ -f \"$PLUGIN_ROOT/launcher.py\" ]; then exec python3 -B \"$PLUGIN_ROOT/launcher.py\" db; elif [ -f \"./launcher.py\" ]; then exec python3 -B ./launcher.py db; else exec python3 -B .agent/plugins/local-k3s-mcp/launcher.py db; fi"
      ]
    },
    "redis": {
      "command": "sh",
      "args": [
        "-c",
        "if [ -n \"${PLUGIN_ROOT:-}\" ] && [ -f \"$PLUGIN_ROOT/launcher.py\" ]; then exec python3 -B \"$PLUGIN_ROOT/launcher.py\" redis; elif [ -f \"./launcher.py\" ]; then exec python3 -B ./launcher.py redis; else exec python3 -B .agent/plugins/local-k3s-mcp/launcher.py redis; fi"
      ]
    }
  }
}
```

### 2. PostgreSQL : verrouiller la lecture seule et le plafond de lignes en TOML (`dbhub.toml`)

`@bytebase/dbhub` permet de déclarer les sources de données et les permissions d'outils dans un fichier TOML, tout en référençant directement la variable d'environnement `${APP_DB_DSN}` afin d'éviter d'exposer le DSN sur la ligne de commande :

```toml
[[sources]]
id = "default"
dsn = "${APP_DB_DSN}"
connection_timeout = 10
query_timeout = 10

[[tools]]
name = "execute_sql"
source = "default"
readonly = true
max_rows = 100

[[tools]]
name = "search_objects"
source = "default"
```

Ainsi, même si l'Agent oublie une clause `LIMIT`, la requête renvoie au maximum 100 lignes sans jamais noyer le contexte sous des centaines de milliers d'enregistrements ; et s'il lui prend l'idée de tenter un `DELETE` ou un `UPDATE`, le serveur le rejette d'office.

### 3. Redis : un wrapper ESM de 11 lignes pour couper toute fuite dans `ps aux` (`mcp-redis.mjs`)

`@gongrzhe/server-redis-mcp` a un défaut fâcheux : il n'accepte l'URL Redis que via l'argument de ligne de commande `argv[2]`. En lançant directement `node index.js redis://:secret@...`, n'importe quel processus de la machine exécutant `ps aux` lit immédiatement le mot de passe en clair.

Un wrapper Node ESM de 11 lignes, `.agent/plugins/local-k3s-mcp/mcp-redis.mjs`, règle proprement le problème : l'URL est transmise au lancement via une variable d'environnement, injectée en mémoire dans `process.argv` dès l'entrée dans Node, immédiatement effacée par `delete process.env.APP_REDIS_URL`, avant l'`import` dynamique du véritable module d'entrée :

```javascript
// Le serveur Redis MCP amont n'accepte l'URL que via argv ;
// Effacer la variable d'environnement immédiatement après injection dans le processus Node afin d'éviter d'exposer les identifiants dans les arguments OS.
import { pathToFileURL } from 'node:url'

const entry = process.env.APP_REDIS_ENTRY
const url = process.env.APP_REDIS_URL
if (!entry || !url) {
  throw new Error('Veuillez démarrer via .agent/plugins/local-k3s-mcp/launcher.py redis')
}
process.argv = [process.execPath, entry, url]
delete process.env.APP_REDIS_URL
await import(pathToFileURL(entry).href)
```

Modifier `process.argv` dans Node **ne réécrit pas `/proc/<pid>/cmdline` au niveau du système d'exploitation**, et la variable d'environnement est purgée de la mémoire avant même que la logique métier ne démarre : le mot de passe reste totalement invisible de l'extérieur.

### 4. Lanceur unifié : `launcher.py` (version figée + assemblage dynamique + mise en sourdine de `fd 2`)

Regardons enfin `.agent/plugins/local-k3s-mcp/launcher.py` :

- Il refuse les téléchargements à la volée via `npx` et vérifie strictement que le numéro de version dans `~/.gemini/mcp-servers/app/node_modules/<pkg>/package.json` correspond exactement à la version attendue ;
- Il lit dynamiquement l'adresse IP LAN réelle de la carte réseau physique (beaucoup de ports K3s locaux se lient sur l'interface physique plutôt que sur `127.0.0.1`), le `hostPort` dans `deploy/k8s/local/workloads.json`, ainsi que `tmp/k8s-local/secrets.json` (ignoré par `.gitignore`) ;
- Il applique `urllib.parse.quote(..., safe="")` sur l'utilisateur et le mot de passe pour éviter que des caractères spéciaux ne cassent l'URL ;
- Il expose un mode d'auto-vérification `--check` permettant de contrôler à tout moment que la configuration est prête sans afficher aucun identifiant ;
- Juste avant `os.execvpe`, il redirige `stderr` vers `/dev/null` via `os.dup2(sink.fileno(), 2)`, fermant définitivement la dernière brèche par laquelle un serveur upstream pourrait imprimer une chaîne de connexion dans les logs d'erreur.

```python
#!/usr/bin/env python3
"""Démarrer les serveurs MCP PostgreSQL / Redis locaux en lecture seule sur K3s : identifiants hors Git, hors arguments de processus et hors stderr."""
import argparse, importlib.util, json, os, shutil, sys
from pathlib import Path
from urllib.parse import quote

PLUGIN_DIR = Path(__file__).resolve().parent
ROOT = PLUGIN_DIR.parents[2]
PACKAGES = {
    "db": ("@bytebase/dbhub", "1.2.1", "dist/index.js"),
    "redis": ("@gongrzhe/server-redis-mcp", "1.0.0", "build/index.js"),
}


def load_lan_address():
    spec = importlib.util.spec_from_file_location("k8s_local_host", ROOT / "scripts/k8s-local-host.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.lan_address()[1]


def load_host_port(service_name, default_port):
    workloads = json.loads((ROOT / "deploy/k8s/local/workloads.json").read_text(encoding="utf-8"))
    bindings = workloads.get("host_bindings", {}).get(service_name, [])
    return bindings[0]["hostPort"] if bindings and isinstance(bindings[0].get("hostPort"), int) else default_port


def load_secrets():
    secrets_path = ROOT / "tmp/k8s-local/secrets.json"
    if not secrets_path.is_file():
        raise ValueError("Identifiants privés K3s locaux manquants : tmp/k8s-local/secrets.json")
    return json.loads(secrets_path.read_text(encoding="utf-8"))


def launch_config(name):
    install_dir = Path(os.environ.get("AGY_MCP_APP_DIR") or Path.home() / ".gemini/mcp-servers/app").expanduser()
    package, version, entry = PACKAGES[name]
    package_root = install_dir / "node_modules" / package
    pkg_json = package_root / "package.json"
    if not pkg_json.is_file() or json.loads(pkg_json.read_text(encoding="utf-8")).get("version") != version:
        raise ValueError(f"Veuillez d'abord installer la version figée {package}@{version} dans {install_dir}")

    node = shutil.which("node")
    if not node:
        raise ValueError("Node.js n'est pas disponible")

    address, secrets = load_lan_address(), load_secrets()
    env = os.environ.copy()

    if name == "db":
        port = load_host_port("postgres", 5432)
        user = quote(str(secrets["POSTGRES_USER"]), safe="")
        password = quote(str(secrets["POSTGRES_PASSWORD"]), safe="")
        database = quote(str(secrets["POSTGRES_DB"]), safe="")
        env["APP_DB_DSN"] = f"postgres://{user}:{password}@{address}:{port}/{database}?sslmode=disable"
        command = [node, str(package_root / entry), "--transport", "stdio", "--config", str(PLUGIN_DIR / "dbhub.toml")]
    else:
        port = load_host_port("redis", 6379)
        password = quote(str(secrets["REDIS_PASSWORD"]), safe="")
        env["APP_REDIS_URL"] = f"redis://:{password}@{address}:{port}"
        env["APP_REDIS_ENTRY"] = str(package_root / entry)
        command = [node, str(PLUGIN_DIR / "mcp-redis.mjs")]

    return command, env


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("server", choices=sorted(PACKAGES))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        command, env = launch_config(args.server)
        if args.check:
            print(f"{args.server}: configuration de démarrage K3s MCP prête (identifiants masqués, non exposés dans les arguments)")
            return 0
        # Le serveur amont peut afficher la chaîne de connexion sur stderr ; rediriger avant le lancement pour éviter toute fuite d'identifiants.
        with open(os.devnull, "w", encoding="utf-8") as sink:
            os.dup2(sink.fileno(), 2)
        os.execvpe(command[0], command, env)
    except (OSError, ValueError, KeyError) as error:
        print(f"{args.server}: échec de la configuration de démarrage ({error})", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
```

---

## Inventaire complet des lignes de défense du projet

Récapitulatif par responsabilité de l'ensemble des composants déployés dans cet article :

| Fichier | Portée | Problème résolu |
| :--- | :---: | :--- |
| `~/.gemini/config/hooks/deny-docker-agy.py` | Utilisateur | Interception statique (lexicale + heredoc + AST Python) de Docker hors documentation, avec liste blanche minimale `docs-dev` |
| `.agent/rules/agy-workspace.md` | Projet | Isolation des répertoires multi-outils, priorité de routage des Skills, préfixes littéraux fixes pour réutiliser les autorisations du sandbox |
| `.agent/rules/auto-lint-after-edit.md` | Projet | Exécution séquentielle du lint dans le Pod K3s après chaque édition (interdit le parallélisme saturant et le `--fix` frontend) |
| `.agent/hooks.json` + `scripts/hook-command-policy.py` | Double protocole | Même analyseur statique compatible `--protocol codex|agy`, bloquant toute compilation ou lancement de service sur l'hôte |
| `scripts/hook-docs-sidebar.py` | Double protocole | Synchronisation incrémentale de la barre latérale par empreinte SHA-256 des chemins `docs/**/*.md` + `flock`, zéro coût sur l'édition du texte |
| `.agent/plugins/local-k3s-mcp/*` | Plugin projet | Versions verrouillées + IP LAN physique + TOML lecture seule limité à 100 lignes + purge du mot de passe en mémoire Node + `fd 2` mis en sourdine |

---

## Navigation dans la série

- Article précédent : [Proxy MCP à chargement différé et groupes d'onglets Chrome par session : lancement à la demande du navigateur, des conteneurs et regroupement automatique](/fr/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)
- Sommaire : [Google Antigravity (AGY) · Ingénierie en pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Article suivant : [Sauvegarde de l'environnement AGY local, adaptation multiplateforme et initialisation en une commande](/fr/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
