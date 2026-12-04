---
title: "Proxy MCP à chargement différé et groupes d'onglets Chrome par session : lancement à la demande du navigateur, des conteneurs et regroupement automatique"
date: 2026-11-28 17:35:00
updated: 2026-11-28 17:35:00
tags:
  - Antigravity
  - Gemini
  - Ingénierie
categories:
  - Guide Pratique Antigravity
series: antigravity-advanced
series_index: 2
description: "Éliminer le gaspillage de ressources au démarrage de la CLI agy avec les serveurs MCP Chrome DevTools et Jira Docker : ramener le surcoût de démarrage à froid à zéro grâce à deux proxies stdio Python à chargement différé, puis combiner l'appel RPC GetConversation et une extension MV3 maison pour regrouper automatiquement les onglets Chrome selon le titre de la session."
cover: /img/antigravity/adv-02-cover.webp
---

Une fois qu'on a configuré tous ses serveurs MCP globaux pour `agy`, deux effets de bord très concrets apparaissent vite :

1. **Les ressources d'arrière-plan s'envolent dès l'ouverture d'une session** : en déclarant directement `chrome-devtools-mcp` ou `docker run ... mcp-atlassian` dans `mcp_config.json`, même si vous venez juste corriger deux lignes de test unitaire Go sans jamais toucher au navigateur ni à Jira, chaque lancement d'`agy` ouvre un Chrome de débogage en arrière-plan ou démarre un conteneur Docker. Avec quatre ou cinq panneaux de terminal ouverts en parallèle, la mémoire et la liste de conteneurs explosent immédiatement.
2. **Un Chrome de débogage partagé entre plusieurs sessions transforme la barre d'onglets en chaos** : même après avoir mutualisé une instance unique de Chrome, dès que trois sessions concurrentes appellent `new_page` dans la même fenêtre, une quinzaine d'onglets `localhost`, Swagger et pages d'erreur se mélangent ; impossible de savoir quel onglet appartient à quelle session ni lequel on peut fermer sans casser un test en cours.

Cet article détaille la solution complète que j'utilise au quotidien : deux proxies stdio Python sans aucune dépendance tierce pour supprimer totalement le surcoût de démarrage à froid, suivis d'un script RPC de 70 lignes et d'une extension Chrome MV3 minimaliste qui classe automatiquement les onglets de chaque session AGY dans un groupe nommé d'après le titre de la conversation.

<!-- more -->

![Architecture combinant les proxies MCP stdio à chargement différé et le regroupement automatique d'onglets Chrome par session](/img/antigravity/adv-02-lazy-mcp-architecture.webp)

---

## 1. Distinguer deux stratégies de chargement différé pour les serveurs MCP lourds

Commençons par lever une ambiguïté fréquente : le mécanisme natif de Lazy Loading d'Antigravity présenté dans le [volet n° 8 de la série de base](/fr/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) est un **chargement différé de schémas** (il économise des tokens de prompt, mais le processus MCP démarre tout de même avec la session). Les proxies construits ici opèrent au niveau **processus / conteneur** : ils économisent la RAM, les instances Chrome de débogage et le démarrage à froid des conteneurs Docker.

Dans mon fichier global `~/.gemini/config/mcp_config.json`, je déclare quatre serveurs habituels. `context7` et `memory` sont des processus Node locaux extrêmement légers qu'on peut lancer directement ; les deux vrais consommateurs de ressources sont `chrome-devtools` et `jira-internal` :

```json
{
  "mcpServers": {
    "chrome-devtools": {
      "command": "/home/user/.gemini/bin/chrome-devtools-mcp.sh"
    },
    "context7": {
      "command": "/home/user/.gemini/mcp-servers/context7/node_modules/.bin/context7-mcp"
    },
    "jira-internal": {
      "command": "/home/user/.gemini/bin/jira-mcp.sh"
    },
    "memory": {
      "command": "/home/user/.gemini/mcp-servers/memory/node_modules/.bin/mcp-server-memory",
      "env": {
        "MEMORY_FILE_PATH": "/home/user/.gemini/memory/knowledge-graph.jsonl"
      }
    }
  }
}
```

Bien qu'il s'agisse dans les deux cas de chargement différé, le goulot d'étranglement n'est pas au même endroit ; j'utilise donc **deux architectures de proxy distinctes** :

| Service | Maillon réellement coûteux | Stratégie de proxy |
| :--- | :--- | :--- |
| `chrome-devtools` | `chrome-devtools-mcp` lui-même est très léger ; ce qui pèse, c'est **l'instance Chrome** à laquelle il se connecte | **Proxy transparent en relais** : lance `chrome-devtools-mcp --browserUrl=...` dès le début, relaie directement le handshake et `tools/list`, et n'inspecte/ne démarre l'instance Chrome dédiée qu'au premier `tools/call` |
| `jira-internal` | Tout le serveur tourne dans un **conteneur Docker** ; même un simple `tools/list` imposerait un `docker run` | **Proxy à handshake local** : répond en Python pur à `initialize`, `ping`, `tools/list` et `notifications/*` ; ne démarre le conteneur qu'au premier `tools/call` en rejouant le handshake de manière transparente |

Comparaison du trajet des requêtes selon les deux modes :

{% mermaid %}
flowchart LR
    CLI["agy CLI"] --> P1["chrome-devtools-mcp-lazy.py"]
    P1 -- "initialize / tools/list" --> MCP1["chrome-devtools-mcp<br/>(sans Chrome connecté)"]
    P1 -- "premier tools/call" --> LOCK["flock .launch.lock + sonde 9223"]
    LOCK --> CHR["systemd-run lance un Chrome dédié<br/>(partagé entre sessions)"]
    CHR -.-> MCP1

    CLI --> P2["jira-mcp-lazy.py"]
    P2 -- "initialize / ping / tools/list" --> MEM["Réponse locale en Python<br/>(zéro conteneur Docker)"]
    P2 -- "premier tools/call" --> DKR["docker run --rm -i<br/>rejeu initialize puis relais direct"]
{% endmermaid %}

---

## 2. Proxy à chargement différé pour Chrome DevTools (`chrome-devtools-mcp-lazy.py`)

On commence par un wrapper shell minimaliste `~/.gemini/bin/chrome-devtools-mcp.sh` afin de figer le chemin et de transmettre les arguments :

```bash
#!/usr/bin/env bash
set -euo pipefail
exec python3 /home/user/.gemini/bin/chrome-devtools-mcp-lazy.py "$@"
```

Le cœur de la logique se trouve dans `~/.gemini/bin/chrome-devtools-mcp-lazy.py`. En écrivant ces 170 lignes, j'ai rencontré quatre pièges très classiques, tous verrouillés directement dans le code :

1. **Contourner impérativement les variables proxy pour sonder le port local** : une machine de développement a souvent `HTTP_PROXY` ou `ALL_PROXY` défini. Si l'on interroge `http://127.0.0.1:9223/json/version` via `urllib.request`, la requête risque d'être routée vers le proxy et de renvoyer 502 ; le script croit alors que Chrome n'est pas lancé et tente de le redémarrer en boucle. L'utilisation directe de `http.client.HTTPConnection("127.0.0.1", 9223)` ignore totalement ces variables d'environnement.
2. **Verrou fichier pour éviter un double lancement concurrent** : si deux sessions déclenchent une action navigateur simultanément sans verrou, elles lancent deux Chrome sur le même `--user-data-dir` et l'un des deux plante. Un `fcntl.flock` sur `<PROFILE_DIR>/.launch.lock` (avec timeout de 15 s) suivi d'une double vérification `is_ready()` supprime cette condition de course.
3. **Détacher le cycle de vie de Chrome avec `systemd-run --user --collect`** : si Chrome démarre comme simple processus enfant du proxy, fermer un panneau de terminal peut envoyer un `SIGHUP` à tout le groupe de processus et déconnecter les autres sessions en cours de débogage. On passe donc en priorité par `systemd-run --user --unit=agy-debug-chrome --collect`, avec repli sur `start_new_session=True` si `systemd` n'est pas disponible.
4. **Utiliser obligatoirement un `--user-data-dir` dédié** : ne partagez jamais le profil de votre navigateur quotidien, sans quoi Chrome détecte une instance déjà active et ignore silencieusement `--remote-debugging-port`.

Voici l'implémentation complète (chemins anonymisés) :

```python
#!/usr/bin/env python3
"""Lazy-launch stdio proxy for chrome-devtools-mcp."""
import errno, fcntl, http.client, json, os, shutil, signal, subprocess, sys, time

HOST = "127.0.0.1"
PORT = int(os.environ.get("AGY_CHROME_DEBUG_PORT", "9223"))
URL = f"http://{HOST}:{PORT}"
PROFILE_DIR = os.environ.get(
    "AGY_CHROME_PROFILE_DIR",
    os.path.join(os.path.expanduser("~"), ".local", "share", "chrome-mcp-profile"),
)
LOCK_FILE = os.path.join(PROFILE_DIR, ".launch.lock")
CHROME_BIN = os.environ.get("AGY_CHROME_BIN", "/usr/bin/google-chrome")
MCP_BIN = os.environ.get(
    "AGY_CHROME_MCP_BIN",
    os.path.expanduser("~/.gemini/mcp-servers/chrome-devtools/node_modules/.bin/chrome-devtools-mcp"),
)


def is_ready() -> bool:
    """Directly probe local CDP endpoint, bypassing any proxy env vars."""
    conn = None
    try:
        conn = http.client.HTTPConnection(HOST, PORT, timeout=1.0)
        conn.request("GET", "/json/version")
        resp = conn.getresponse()
        resp.read()
        return resp.status == 200
    except OSError:
        return False
    finally:
        if conn is not None:
            conn.close()


def acquire_lock(fd: int, timeout_s: float = 15.0) -> bool:
    deadline = time.monotonic() + timeout_s
    while True:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return True
        except OSError as exc:
            if exc.errno not in (errno.EACCES, errno.EAGAIN) or time.monotonic() >= deadline:
                return False
            time.sleep(0.1)


def launch_chrome() -> None:
    chrome_args = [
        CHROME_BIN,
        f"--remote-debugging-address={HOST}",
        f"--remote-debugging-port={PORT}",
        f"--user-data-dir={PROFILE_DIR}",
        "--no-first-run",
        "--no-default-browser-check",
    ]
    launched = False
    if shutil.which("systemd-run") and (
        os.environ.get("DBUS_SESSION_BUS_ADDRESS") or os.environ.get("XDG_RUNTIME_DIR")
    ):
        res = subprocess.run(
            ["systemd-run", "--user", "--unit=agy-debug-chrome", "--collect", *chrome_args],
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            close_fds=True, check=False,
        )
        launched = res.returncode == 0
    if not launched:
        subprocess.Popen(
            chrome_args,
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            start_new_session=True, close_fds=True,
        )


def ensure_chrome() -> None:
    if os.environ.get("AGY_NO_AUTO_CHROME", "0") == "1" or is_ready():
        return
    os.makedirs(PROFILE_DIR, exist_ok=True)
    lock_fd = os.open(LOCK_FILE, os.O_CREAT | os.O_RDWR, 0o600)
    try:
        if not acquire_lock(lock_fd, timeout_s=15.0):
            return
        if not is_ready():
            launch_chrome()
            for _ in range(40):
                if is_ready():
                    break
                time.sleep(0.25)
    finally:
        try:
            fcntl.flock(lock_fd, fcntl.LOCK_UN)
        except OSError:
            pass
        os.close(lock_fd)


def needs_browser(raw_line: bytes) -> bool:
    if b"tools/call" not in raw_line:
        return False
    try:
        msg = json.loads(raw_line)
    except (ValueError, UnicodeDecodeError):
        return False
    if isinstance(msg, dict):
        return msg.get("method") == "tools/call"
    if isinstance(msg, list):
        return any(isinstance(item, dict) and item.get("method") == "tools/call" for item in msg)
    return False


def main() -> int:
    cmd = [
        MCP_BIN,
        f"--browserUrl={URL}",
        "--categoryExtensions",
        "--backgroundNewPages",
        "--no-usage-statistics",
        "--no-performance-crux",
        *sys.argv[1:],
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    def forward_signal(signum: int, _frame: object) -> None:
        if proc.poll() is None:
            try:
                proc.send_signal(signum)
            except ProcessLookupError:
                pass
        raise SystemExit(128 + signum)

    for sig in (signal.SIGTERM, signal.SIGINT, signal.SIGHUP):
        signal.signal(sig, forward_signal)

    assert proc.stdin is not None
    try:
        while True:
            line = sys.stdin.buffer.readline()
            if not line:
                break
            if needs_browser(line):
                ensure_chrome()
            try:
                proc.stdin.write(line)
                proc.stdin.flush()
            except BrokenPipeError:
                break
    finally:
        try:
            proc.stdin.close()
        except OSError:
            pass
    return proc.wait()


if __name__ == "__main__":
    raise SystemExit(main())
```

{% note info %}
**Note d'évolution** : le gestionnaire de signaux ci-dessus inclut déjà `raise SystemExit(128 + signum)` afin d'éviter qu'un `SIGTERM` ne laisse le proxy bloqué sur `sys.stdin.buffer.readline()`. Si plusieurs terminaux partagent en parallèle le même Chrome de débogage, poursuivez avec le [#5 Garde-fou Chrome multi-sessions et 6e couleur orange](/fr/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) pour voir comment ce proxy évolue en garde-fou bidirectionnel fondé sur le `targetId` CDP.
{% endnote %}

Deux options de lancement méritent d'être signalées :
- `--backgroundNewPages` : évite que l'Agent ne vous vole le focus bureau chaque fois qu'il ouvre un nouvel onglet en arrière-plan ;
- `--categoryExtensions` : expose les outils de gestion d'extensions, très pratique pour recharger une extension locale directement dans le Chrome de débogage.

---

## 3. Proxy à handshake entièrement local pour Jira Docker MCP (`jira-mcp-lazy.py`)

Pour Jira MCP, j'utilise l'image `ghcr.io/sooperset/mcp-atlassian` (épinglée par condensat `@sha256`, avec deux garde-fous stricts `READ_ONLY_MODE=true` et `ENABLED_TOOLS=jira_get_issue,jira_search` afin que l'Agent ne puisse jamais modifier un ticket en production).

Le problème : dès qu'il figure dans `mcp_config.json`, `agy` exécute la phase de découverte MCP dès le démarrage (`initialize` → `notifications/initialized` → `tools/list`), ce qui lance immédiatement le conteneur pour toute la durée de la session.

La solution consiste à absorber localement toute la phase de découverte dans le proxy Python :

- le proxy mémorise les `initialize.params` envoyés par le client (dont `protocolVersion` et `capabilities`) et renvoie aussitôt une réponse `initialize` construite localement ;
- `tools/list` retourne directement les schémas JSON pré-enregistrés de `jira_get_issue` et `jira_search`, tandis que `resources/list` et `prompts/list` renvoient des tableaux vides ;
- dès qu'un véritable appel métier arrive (comme `tools/call`), `ensure_backend()` démarre le conteneur Docker et **rejoue pour le compte du client le message `initialize` sauvegardé avec un identifiant interne `__agy_jira_lazy_init__`**, attend la réponse du conteneur puis envoie `notifications/initialized` ;
- une fois le handshake complété, un thread démon `_pump_stdout` relaie en continu la sortie du conteneur vers `agy`, et la boucle principale passe en relais brut octet par octet sans plus rappeler `json.loads` ;
- à la sortie, on ferme `stdin` du conteneur, puis `wait(5)` → `terminate()` → `kill()`, ce qui, combiné à `docker run --rm`, nettoie proprement le conteneur sans laisser de processus zombie.

Extrait de l'implémentation centrale (la définition statique complète de `TOOLS`, longue d'une centaine de lignes, est abrégée ici : il suffit de lancer une fois `tools/list` sur le conteneur et d'en copier la sortie) :

```python
#!/usr/bin/env python3
"""Lazy-launch stdio MCP proxy for jira-internal (mcp-atlassian Docker container)."""
import json, os, shlex, signal, subprocess, sys, threading

JIRA_ENV_PATH = os.environ.get(
    "AGY_JIRA_ENV_FILE",
    os.path.join(os.path.expanduser("~"), ".gemini", "secrets", "jira.env"),
)
JIRA_IMAGE = os.environ.get(
    "AGY_JIRA_IMAGE",
    "ghcr.io/sooperset/mcp-atlassian@sha256:5b7c9b64d4eb3210cab74be8bf3e6aeea9ed14f3042dc59ba5c5287bd4dbe466",
)
DOCKER_BIN = os.environ.get("AGY_DOCKER_BIN", "/usr/bin/docker")
INIT_INTERNAL_ID = "__agy_jira_lazy_init__"

# Schémas d'outils en lecture seule pré-enregistrés (jira_get_issue / jira_search) pour éviter le démarrage à froid du conteneur
TOOLS = [
    {"name": "jira_get_issue", "description": "Get details of a specific Jira issue.", "inputSchema": {"type": "object", "required": ["issue_key"], "properties": {"issue_key": {"type": "string"}}}},
    {"name": "jira_search", "description": "Search Jira issues using JQL.", "inputSchema": {"type": "object", "required": ["jql"], "properties": {"jql": {"type": "string"}}}},
]

WRITE_LOCK = threading.Lock()


def write_client(raw_line: bytes) -> None:
    with WRITE_LOCK:
        sys.stdout.buffer.write(raw_line)
        sys.stdout.buffer.flush()


def send_json(obj: dict) -> None:
    write_client((json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8"))


def backend_command() -> list[str]:
    if not os.access(JIRA_ENV_PATH, os.R_OK):
        raise RuntimeError(f"Jira credentials file is missing or unreadable: {JIRA_ENV_PATH}")
    return [
        DOCKER_BIN, "run", "--rm", "-i",
        "--env-file", JIRA_ENV_PATH,
        "-e", "READ_ONLY_MODE=true",
        "-e", "ENABLED_TOOLS=jira_get_issue,jira_search",
        JIRA_IMAGE,
    ]


class LazyJiraProxy:
    def __init__(self) -> None:
        self.proc: subprocess.Popen[bytes] | None = None
        self.reader_thread: threading.Thread | None = None
        self.init_params: dict = {
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": {"name": "antigravity-lazy-proxy", "version": "1.0.0"},
        }

    def handle_local(self, msg: dict) -> bool:
        method, req_id = msg.get("method"), msg.get("id")
        if method == "initialize":
            if isinstance(msg.get("params"), dict):
                self.init_params = msg["params"]
            proto = self.init_params.get("protocolVersion") or "2024-11-05"
            if req_id is not None:
                send_json({
                    "jsonrpc": "2.0", "id": req_id,
                    "result": {
                        "protocolVersion": proto,
                        "capabilities": {"tools": {}},
                        "serverInfo": {"name": "jira-internal-lazy", "version": "1.0.0"},
                    },
                })
            return True
        if method == "ping":
            if req_id is not None:
                send_json({"jsonrpc": "2.0", "id": req_id, "result": {}})
            return True
        if method == "tools/list":
            if req_id is not None:
                send_json({"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}})
            return True
        if method in ("resources/list", "resources/templates/list", "prompts/list"):
            key = {"resources/list": "resources", "resources/templates/list": "resourceTemplates", "prompts/list": "prompts"}[method]
            if req_id is not None:
                send_json({"jsonrpc": "2.0", "id": req_id, "result": {key: []}})
            return True
        return isinstance(method, str) and method.startswith("notifications/") and req_id is None

    def ensure_backend(self) -> None:
        if self.proc is not None and self.proc.poll() is None:
            return
        proc = subprocess.Popen(backend_command(), stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        assert proc.stdin is not None and proc.stdout is not None

        # Rejouer initialize avec un ID interne, absorber la réponse du conteneur puis envoyer notifications/initialized
        init_req = {"jsonrpc": "2.0", "id": INIT_INTERNAL_ID, "method": "initialize", "params": self.init_params}
        proc.stdin.write((json.dumps(init_req, separators=(",", ":")) + "\n").encode("utf-8"))
        proc.stdin.flush()

        while True:
            line = proc.stdout.readline()
            if not line:
                raise RuntimeError(f"jira-internal backend exited during initialize (rc={proc.wait()})")
            try:
                resp = json.loads(line)
            except (ValueError, UnicodeDecodeError):
                continue
            if isinstance(resp, dict) and resp.get("id") == INIT_INTERNAL_ID:
                if "error" in resp:
                    raise RuntimeError(f"jira-internal initialize failed: {resp['error']}")
                break

        inited = {"jsonrpc": "2.0", "method": "notifications/initialized"}
        proc.stdin.write((json.dumps(inited, separators=(",", ":")) + "\n").encode("utf-8"))
        proc.stdin.flush()

        self.proc = proc
        self.reader_thread = threading.Thread(target=self._pump_stdout, args=(proc,), daemon=True)
        self.reader_thread.start()

    @staticmethod
    def _pump_stdout(proc: subprocess.Popen[bytes]) -> None:
        assert proc.stdout is not None
        try:
            for line in iter(proc.stdout.readline, b""):
                write_client(line)
        except OSError:
            pass
```

Avec ce proxy en place, ouvrir dix sessions `agy` dédiées au code laisse `docker ps` complètement vide sur l'hôte ; lorsqu'il faut consulter un ticket, le premier `jira_get_issue` paie environ 1,5 seconde pour démarrer le conteneur, puis toutes les requêtes suivantes de la session répondent instantanément sur la connexion persistante.

{% note info %}
Si une mise à jour de votre image MCP modifie les paramètres d'un outil, pensez à rafraîchir la liste `TOOLS` dans le proxy. Pour un serveur Jira limité à deux outils de lecture seule, le schéma ne bouge pas pendant des mois et le coût de maintenance est quasiment nul.
{% endnote %}

---

## 4. Chrome partagé entre sessions : regrouper automatiquement les onglets selon le titre de session AGY

Une fois Chrome unifié en une seule instance sur le port 9223, il reste à éviter que les onglets de plusieurs sessions concurrentes ne s'emmêlent.

L'API native `chrome.tabGroups` de Chrome n'est accessible qu'aux extensions navigateur ; le protocole CDP lui-même ne permet pas de créer directement des groupes d'onglets. En découpant le problème en trois briques simples, le montage devient étonnamment propre :

1. **Récupérer le titre de la session AGY courante** (`session-tab-url.py`)
2. **Installer une extension MV3 de 50 lignes de JS dans le Chrome de débogage** (`~/.gemini/chrome-tab-group-ext/`)
3. **Déclarer un Skill global imposant à l'Agent de passer par le script wrapper avant d'ouvrir un onglet** (`~/.gemini/config/skills/browser-tab-group/SKILL.md`)

Séquence complète des échanges :

{% mermaid %}
sequenceDiagram
    participant A as Session Antigravity
    participant S as session-tab-url.py
    participant LS as LS local (GetConversation)
    participant MCP as chrome-devtools MCP
    participant EXT as Extension MV3 (group.html)

    A->>S: --url "https://example.com"
    S->>LS: POST /product.v1.ConversationService/GetConversation
    LS-->>S: annotations.title (repli sur state.summary)
    S-->>A: chrome-extension://<ext_id>/group.html?group=<title>&url=<target>
    A->>MCP: new_page(url="chrome-extension://...")
    MCP->>EXT: Ouvre la page de redirection de l'extension
    EXT->>EXT: chrome.tabGroups.query(title) réutilise ou crée et colore le groupe
    EXT->>EXT: Vérifie ^https?:// puis redirige via chrome.tabs.update
{% endmermaid %}

### 1. Lire le titre de la session courante et construire l'URL de redirection (`session-tab-url.py`)

Lorsqu'`agy` exécute une commande, il injecte trois variables d'environnement : `ANTIGRAVITY_LS_ADDRESS`, `ANTIGRAVITY_CSRF_TOKEN` et `ANTIGRAVITY_CONVERSATION_ID`. Il suffit d'appeler l'endpoint Connect-RPC local `ConversationService/GetConversation` pour lire `annotations.title` en priorité, avec repli sur `state.summary` :

```python
#!/usr/bin/env python3
"""Print the current Antigravity conversation title (or a tab-grouper redirect URL)."""
import json, os, sys, urllib.parse, urllib.request


def get_session_title():
    addr = os.environ.get("ANTIGRAVITY_LS_ADDRESS", "").strip()
    csrf = os.environ.get("ANTIGRAVITY_CSRF_TOKEN", "").strip()
    conv_id = os.environ.get("ANTIGRAVITY_CONVERSATION_ID", "").strip()
    if not (addr and csrf and conv_id):
        raise RuntimeError(
            "Missing Antigravity conversation env vars "
            "(ANTIGRAVITY_LS_ADDRESS / ANTIGRAVITY_CSRF_TOKEN / ANTIGRAVITY_CONVERSATION_ID)."
        )
    req = urllib.request.Request(
        f"http://{addr}/product.v1.ConversationService/GetConversation",
        data=json.dumps({"conversationId": conv_id}).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Connect-Protocol-Version": "1",
            "x-antigravity-csrf-token": csrf,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=3) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        raise RuntimeError(
            f"Failed to resolve conversation title via GetConversation ({exc}). "
            "If blocked by sandbox (e.g., HTTP 403 / connection refused), "
            "rerun this command outside the sandbox."
        ) from exc
    title = (data.get("annotations") or {}).get("title") or ""
    summary = (data.get("state") or {}).get("summary") or ""
    picked = title.strip() or summary.strip()
    if not picked:
        raise RuntimeError(f"Conversation {conv_id} has neither annotations.title nor state.summary.")
    return picked


def main():
    try:
        title = get_session_title()
    except RuntimeError as exc:
        print(str(exc), file=sys.stderr)
        return 1
    if len(sys.argv) >= 3 and sys.argv[1] == "--url":
        ext_id = os.environ.get("AGY_TAB_GROUP_EXT_ID", "").strip()
        if not ext_id:
            cfg = os.path.expanduser("~/.gemini/chrome-tab-group-ext/extension_id")
            if os.path.isfile(cfg):
                with open(cfg, encoding="utf-8") as f:
                    ext_id = f.read().strip()
        if not ext_id:
            print("Missing extension_id", file=sys.stderr)
            return 1
        query = urllib.parse.urlencode({"group": title, "url": sys.argv[2]})
        print(f"chrome-extension://{ext_id}/group.html?{query}")
        return 0
    print(title)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

### 2. Extension MV3 minimaliste (`manifest.json` + `group.html` + `group.js`)

L'extension est stockée dans `~/.gemini/chrome-tab-group-ext/`. Il suffit d'activer le mode développeur sur `chrome://extensions` dans le Chrome de débogage, de la charger une fois comme extension non empaquetée, puis de copier l'ID généré dans le fichier `extension_id` du même répertoire.

{% note info %}
Si vous souhaitez que cette extension non empaquetée conserve exactement le même ID sur plusieurs machines (sans recopier `extension_id` à chaque poste), vous pouvez figer le champ `"key"` dans `manifest.json` ; la méthode de génération est détaillée dans le [#4 Sauvegarde multiplateforme et initialisation en une commande](/fr/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/).
{% endnote %}

`manifest.json` ne demande que deux permissions minimales :

```json
{
  "manifest_version": 3,
  "name": "Antigravity Session Tab Grouper",
  "version": "1.0.0",
  "description": "Group tabs opened by Antigravity CLI sessions using the current conversation title.",
  "permissions": ["tabs", "tabGroups"]
}
```

`group.html` sert de page de transit minimale, avec un seul élément d'état et le chargement externe de `group.js` (MV3 interdit les scripts inline) :

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Grouping Tab...</title>
  </head>
  <body>
    <p id="status">Grouping tab...</p>
    <script src="group.js"></script>
  </body>
</html>
```

`group.js` effectue quatre opérations : choisit une couleur déterministe par hachage du titre → recherche dans la fenêtre courante un groupe du même nom → rattache l'onglet ou crée le groupe → n'autorise la redirection que vers `^https?://` (pour bloquer toute injection `javascript:` ou `file://`) :

```javascript
const COLORS = ["blue", "cyan", "green", "yellow", "orange", "pink", "purple", "red", "grey"];

function pickColor(name, explicit) {
  if (explicit && COLORS.includes(explicit)) return explicit;
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return COLORS[hash % COLORS.length];
}

async function run() {
  const statusEl = document.getElementById("status");
  const params = new URLSearchParams(window.location.search);
  const groupName = (params.get("group") || "Antigravity").trim().slice(0, 80);
  const targetUrl = (params.get("url") || "").trim();
  const color = pickColor(groupName, (params.get("color") || "").trim());

  const tab = await chrome.tabs.getCurrent();
  if (!tab || typeof tab.id !== "number") throw new Error("Cannot resolve current tab.");

  const existing = await chrome.tabGroups.query({ windowId: tab.windowId, title: groupName });
  if (existing.length > 0) {
    await chrome.tabs.group({ groupId: existing[0].id, tabIds: [tab.id] });
  } else {
    const groupId = await chrome.tabs.group({ tabIds: [tab.id] });
    await chrome.tabGroups.update(groupId, { title: groupName, color });
  }

  if (/^https?:\/\//i.test(targetUrl)) {
    statusEl.textContent = `Grouped into "${groupName}", redirecting...`;
    await chrome.tabs.update(tab.id, { url: targetUrl });
  } else {
    statusEl.textContent = `Grouped into "${groupName}".`;
  }
}

run().catch((err) => {
  const statusEl = document.getElementById("status");
  if (statusEl) statusEl.textContent = `Tab group error: ${err?.message || err}`;
});
```

### 3. Encadrer le comportement et les cas limites avec un Skill global (`SKILL.md`)

Le script et l'extension ne suffisent pas : l'Agent ne pensera pas spontanément à les invoquer. Il faut donc installer un Skill global `~/.gemini/config/skills/browser-tab-group/SKILL.md` en y gravant explicitement les cas limites rencontrés en conditions réelles :

```markdown
---
name: browser-tab-group
description: >-
  Use this skill whenever opening a new browser tab with the chrome-devtools
  MCP (new_page) or starting browser automation/debugging in Chrome. Ensures
  every tab opened by this Antigravity session is placed into a single Chrome
  tab group named after the current Antigravity conversation title.
---

# Browser Session Tab Grouping

1. **Always wrap `new_page` URLs through the local tab-grouper helper**:
   python3 ~/.gemini/config/skills/browser-tab-group/scripts/session-tab-url.py --url "<target-url>"
   - If the terminal sandbox blocks `GetConversation`, rerun **only** that helper command outside the sandbox.
   - Never fall back to the workspace directory name or pass `<target-url>` directly to `new_page`.

2. **One tab group per conversation**:
   - First tab creates and names the group; subsequent tabs join the same group automatically.
   - Reuse an existing tab in this session's group via `navigate_page` when a new tab is unnecessary.

3. **Wait for redirect before interacting**:
   - Verify via `list_pages` or `take_snapshot` that the tab has left `group.html` before clicking or filling.

4. **Edge cases**:
   - Do not combine `chrome-extension://` URLs with `isolatedContext`; isolated browser contexts cannot run the local extension.
```

Trois pièges réellement rencontrés méritent une attention particulière :
- **Blocage de la boucle locale par le sandbox** : lorsque le sandbox terminal est actif, l'accès aux ports locaux est bloqué par défaut et l'appel `GetConversation` de `session-tab-url.py` échoue. Il faut donc préciser explicitement dans le message d'erreur de ne sortir du sandbox **que cette commande utilitaire**, et **ne jamais laisser l'Agent se rabattre sur le nom du répertoire de travail** — sinon trois sessions ouvertes sur le même dépôt regroupent à nouveau tous leurs onglets ensemble.
- **Condition de course à la redirection** : au retour de `new_page`, l'onglet peut encore être sur `group.html` pendant l'exécution de `chrome.tabs.update`. Enchaîner immédiatement avec `click` ou `take_snapshot` tape dans le vide ; la règle n° 3 du Skill impose donc de vérifier que l'URL a bien basculé vers la page cible.
- **Incompatibilité entre `isolatedContext` et les pages d'extension** : les contextes isolés ou navigation privée ne peuvent pas exécuter `chrome-extension://` ; dans les scénarios qui exigent explicitement une vérification sans session authentifiée, on passe directement l'URL cible.

---

## Navigation dans la série

- Article précédent : [Améliorer l'expérience de lancement d'`agy` : lanceur `agyr`, isolation de session par répertoire et notifications 5 couleurs](/fr/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)
- Sommaire : [Google Antigravity (AGY) · Ingénierie en pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Article suivant : [Isolation projet `.agent/`, Hooks double protocole et plugins DB/Redis en lecture seule](/fr/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)
