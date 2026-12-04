---
title: "Piloter Chrome en parallèle sur plusieurs sessions sans conflits : appartenance des onglets, verrou d'exclusion mutuelle du bureau et 6e couleur d'état"
date: 2026-11-30 16:55:00
updated: 2026-11-30 16:55:00
tags:
  - Antigravity
  - Gemini
  - Ingénierie
categories:
  - Guide Pratique Antigravity
series: antigravity-advanced
series_index: 5
description: "Lorsque plusieurs sessions agy pilotent simultanément une instance partagée de Chrome ou le clavier et la souris du bureau, comment éviter qu'elles ne ferment mutuellement leurs onglets, ne volent le focus des fenêtres ou ne se disputent les entrées physiques ? Décryptage du proxy MCP bidirectionnel fondé sur le targetId CDP, du bail d'exclusion mutuelle pour les entrées bureau et de la 6e couleur 🟠 de barre de titre avec fenêtre de maintien anti-scintillement de 15 secondes."
cover: /img/antigravity/adv-05-cover.webp
---

Une fois `agyr`, les notifications de barre de titre à cinq couleurs et le chargement différé du proxy Chrome MCP bien rodés dans les articles précédents, un nouveau problème — plutôt enviable — est vite apparu : **j'ouvre désormais couramment trois ou quatre panneaux de terminal en parallèle pour faire travailler plusieurs sessions `agy` simultanément.**

Tant que chacune se contente sagement de modifier du code de son côté, tout se passe sans accroc ; mais dès que deux sessions commencent à piloter le navigateur en même temps, ou que l'une d'elles invoque `xdotool` / `wmctrl` pour agir sur le bureau, les ennuis arrivent aussitôt :

1. **Collision sur les onglets** : toutes les sessions partagent la même instance Chrome de débogage (`127.0.0.1:9223`). La session B peut, par inadvertance, cliquer au mauvais endroit, déclencher une navigation ou même fermer la page que la session A est en train de déboguer.
2. **Vol de focus intempestif** : une session en arrière-plan appelle soudainement `select_page(bringToFront=true)`, la fenêtre Chrome bondit au premier plan et vous coupe en plein milieu d'une saisie.
3. **Impossible de savoir qui touche à l'interface** : parmi les cinq pastilles d'état de la barre de titre du terminal (🔴/🔵/🟡/🟣/🟢), l'exécution de code et le pilotage d'interface affichent tous deux `🟣`. Impossible, d'un simple coup d'œil, de repérer quel panneau est en train de manipuler votre navigateur ou votre bureau.

Cet article documente la mise en place complète du contrôle de concurrence navigateur/bureau multi-sessions : sans sacrifier le parallélisme entre sessions, nous combinons **un proxy MCP bidirectionnel assurant une isolation stricte de l'appartenance des onglets**, **un Hook à analyse lexicale protégeant le clavier et la souris physiques par un bail d'exclusion mutuelle (mutex)**, ainsi qu'une 6e couleur d'état **`🟠`** dans la barre de titre du terminal avec **fenêtre de maintien anti-scintillement de 15 secondes**.

<!-- more -->

![Architecture d'isolation d'appartenance des onglets Chrome multi-sessions, verrou d'exclusion mutuelle du bureau physique et 6e couleur d'état](/img/antigravity/adv-05-chrome-guard-architecture.webp)

---

## 1. Définir la frontière : pourquoi ne pas poser un verrou d'exclusion mutuelle global sur Chrome ?

Avant d'écrire la moindre ligne de code, j'ai comparé trois approches possibles ; les compromis sautent immédiatement aux yeux :

| Approche | Principe | Avantages | Point faible rédhibitoire |
| :--- | :--- | :--- | :--- |
| **Verrou d'exclusion mutuelle global sur Chrome** | Poser un verrou fichier dans un Hook pour n'autoriser qu'une seule session à appeler Chrome MCP à la fois | Implémentation la plus simple | Pendant que la session A exécute un débogage long sur une page, la session B reste bloquée et finit très vite par déclencher le timeout du Hook |
| **Instance Chrome dédiée par session** | Allouer dynamiquement un port de débogage et un profil isolé à chaque session | Isolation la plus radicale | Perte complète des sessions connectées (Cookies), explosion de la RAM, et l'extension de regroupement d'onglets de [l'article n° 2](/fr/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) perd tout son intérêt |
| **Protection de concurrence en couches (solution retenue)** | **Instance Chrome partagée + garde-fou d'appartenance des onglets dans le proxy + blocage du vol de focus ; bail d'exclusion mutuelle inter-sessions pour le clavier/souris physique** | Conservation des sessions connectées partagées, vrai parallélisme multi-sessions, zéro action croisée accidentelle, zéro surcoût mémoire | Nécessite de faire évoluer le script de chargement différé en proxy JSON-RPC bidirectionnel |

Le principe directeur est simple : **pour les ressources isolables à grain fin (les onglets du navigateur), on assume un vrai parallélisme isolé ; pour les ressources physiques par nature uniques à l'échelle de la machine (souris, clavier, focus des fenêtres), on sérialise proprement avec un verrou.**

---

## 2. En lisant le code source de `chrome-devtools-mcp`, j'ai évité le pire piège de `pageId`

Au départ, j'ai failli céder à la facilité : puisque `click`, `navigate_page` et `close_page` dans `chrome-devtools-mcp` prennent tous un `pageId` explicite, et que j'avais déjà activé `--backgroundNewPages`, pourquoi ne pas simplement enregistrer ce `pageId` dans un fichier de verrou partagé ?

Un coup d'œil au fichier `McpContext.js` de `chrome-devtools-mcp` (v1.14.0) m'a donné des sueurs froides : **`pageId` n'est absolument pas un identifiant global, mais un compteur local incrémenté indépendamment à partir de 1 dans chaque sous-processus MCP (`let nextPageId = 1`) !**

Concrètement :
- la session A et la session B lancent chacune leur propre sous-processus `chrome-devtools-mcp` ;
- pour la session A, `pageId: 2` peut désigner l'interface d'administration, tandis que pour la session B, `pageId: 2` correspond à une page de documentation ;
- enregistrer directement un `pageId` local pour suivre l'appartenance inter-processus rendrait non seulement la protection inopérante, mais bloquerait à coup sûr les mauvais onglets.

Le seul identifiant véritablement unique et stable entre processus est le **`targetId`** renvoyé par le protocole **CDP** (Chrome DevTools Protocol, le protocole de débogage bas niveau de Chrome) sur `GET http://127.0.0.1:9223/json/list`. L'isolation multi-sessions impose donc une couche de correspondance : **chaque processus proxy maintient `local_page_id ↔ targetId` en mémoire, tandis que le fichier de verrou partagé sur disque ne stocke que le mappage global `targetId → owner_pid`.**

---

## 3. Faire évoluer le script de chargement différé en proxy MCP bidirectionnel

Le script `~/.gemini/bin/chrome-devtools-mcp-lazy.py` présenté dans [l'article n° 2](/fr/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) n'était au départ qu'un simple relais `stdin` unidirectionnel (il interceptait le premier `tools/call` pour démarrer Chrome, puis laissait `stdout` hérité passer directement). Pour lire la liste des pages dans les réponses MCP et bloquer les appels non autorisés, je l'ai fait évoluer en **proxy stdio JSON-RPC bidirectionnel** (le thread principal lit `stdin`, tandis qu'un thread d'arrière-plan `pump_stdout` lit le `stdout` du sous-processus).

Voici le flux complet d'interaction du garde-fou multi-sessions :

{% mermaid %}
sequenceDiagram
    participant A as Session AGY A (PID proxy 101)
    participant B as Session AGY B (PID proxy 202)
    participant REG as .tab-owners.json (flock)
    participant CDP as Chrome CDP /json/list

    A->>CDP: Capture l'instantané before_ids avant new_page
    A->>CDP: Calcule la différence après création de l'onglet → targetId=T1
    A->>REG: Acquiert le verrou fichier et revendique T1 → owner_pid=101
    B->>CDP: list_pages récupère les pages et mappe local_id ↔ targetId
    B->>REG: Consulte les propriétaires et purge les PID morts / onglets fermés
    Note over B: Ajoute l'annotation dans la réponse :<br/>T1 [owned by another active session - DO NOT TOUCH]
    B->>B: Si le modèle tente tout de même click/close sur T1 → le proxy court-circuite avec isError: true
    Note over B: Appels non autorisés reçus par Chrome MCP sous-jacent : 0
{% endmermaid %}

Le mécanisme repose sur 4 points clés, entièrement écrits avec la bibliothèque standard Python (`fcntl.flock` sous Linux/macOS, bascule automatique sur `msvcrt.locking` sous Windows) :

### 1. Table d'appartenance sous verrou fichier et purge automatique anti-verrous zombies

La table d'appartenance partagée réside dans le répertoire du profil de débogage (`~/.local/share/chrome-mcp-profile/.tab-owners.json`), accompagnée de son verrou `.tab-owners.lock`. Avant chaque lecture ou écriture, deux nettoyages s'exécutent automatiquement :
- `os.kill(pid, 0)` vérifie si le processus propriétaire est toujours vivant ; toute session terminée est immédiatement libérée ;
- la table est comparée à l'ensemble actif renvoyé par `/json/list` sur CDP afin de purger au passage les onglets déjà fermés.

### 2. Revendication par différence sur `new_page` et double protection souple/stricte sur `list_pages`

- **Revendication** : avant de transmettre une requête `new_page`, le proxy interroge `/json/list` pour mémoriser `before_ids` ; dès réception d'une réponse réussie, il relance la requête et calcule la différence pour revendiquer précisément le `targetId` fraîchement créé et l'associer au `local_page_id` du processus courant.
- **Indice souple** : `pump_stdout` intercepte les réponses textuelles contenant `## Pages`, ajoute `[yours]` aux onglets de la session courante et `[owned by another active session - DO NOT TOUCH]` à ceux appartenant à une autre session active, afin que le modèle voie clairement les limites.
- **Blocage strict** : si le modèle ignore l'avertissement et appelle tout de même `click`, `fill`, `navigate_page`, `close_page` ou tout autre outil sur un `pageId` détenu par une autre session active, le proxy coupe court immédiatement et renvoie une erreur MCP :

```python
# Section principale d'interception de chrome-devtools-mcp-lazy.py (simplifiée et anonymisée)
page_id = arguments.get("pageId")
if isinstance(page_id, int) and tool_name not in {"new_page", "list_pages"}:
    blocking_pid = registry.check_blocking_owner(page_id)
    if blocking_pid is not None:
        write_client(
            {
                "jsonrpc": "2.0",
                "id": msg.get("id"),
                "result": {
                    "isError": True,
                    "content": [
                        {
                            "type": "text",
                            "text": (
                                f"Blocked: pageId {page_id} is owned by another active AGY session "
                                f"(pid {blocking_pid}). Use one of your own tabs or call new_page to open a separate tab."
                            ),
                        }
                    ],
                },
            }
        )
        continue
```

{% note info %}
**Les « onglets sans propriétaire » restent volontairement accessibles** : si vous ouvrez vous-même un onglet dans l'instance Chrome de débogage (par exemple pour vous connecter manuellement ou passer un CAPTCHA avant de passer la main à AGY), cet onglet n'a aucun PID propriétaire dans `.tab-owners.json`. N'importe quelle session peut donc l'utiliser normalement, sans entraver la collaboration humain-agent.
{% endnote %}

### 3. Neutraliser le vol de focus de `select_page`

Même avec `--backgroundNewPages` activé, le modèle peut encore passer `bringToFront: true` à `select_page` lorsqu'il change d'onglet, ce qui ramène brutalement toute la fenêtre Chrome au premier plan. La couche proxy force donc ce paramètre à `false` :

```python
allow_focus = os.environ.get("AGY_CHROME_ALLOW_FOCUS", "0") == "1"
if tool_name == "select_page" and not allow_focus and arguments.get("bringToFront"):
    arguments["bringToFront"] = False
    modified = True
```

Dans les rares cas où vous avez réellement besoin de faire passer le navigateur au premier plan, il suffit de définir temporairement `AGY_CHROME_ALLOW_FOCUS=1`.

---

## 4. Verrou d'exclusion mutuelle des entrées du bureau physique : analyse lexicale et file d'attente à bail

Les onglets du navigateur peuvent être isolés en parallèle, mais **la souris physique, le clavier, le presse-papiers et les commandes de gestion de fenêtres du bureau** (`xdotool`, `ydotool`, `wmctrl`, `xclip`, `scrot`, `osascript`, `pyautogui`/`pynput`, etc.) n'existent qu'en un seul exemplaire sur toute la machine : si deux sessions les actionnent ensemble, le curseur et la saisie partent immédiatement dans tous les sens.

J'ai donc ajouté un script Hook autonome `~/.gemini/config/hooks/ui-action-state.py` qui regroupe « détection des actions UI + exclusion mutuelle du bureau physique + mise à jour de la barre de titre » dans un utilitaire léger (environ **25 ms** mesurés par invocation) :

### 1. Analyse lexicale de la tête de commande pour éliminer les faux positifs comme `grep xdotool`

Surtout, ne vous contentez jamais d'une simple expression régulière de sous-chaîne sur `CommandLine` : sinon, dès que l'Agent exécute `grep -n xdotool title.py` ou `echo "xdotool"`, il est faussement catalogué comme « en train de manipuler le bureau ».

Le script utilise `shlex.shlex(..., punctuation_chars=";&|(){}\n")` pour découper chaque sous-commande selon les séparateurs d'instructions, retire les préfixes enveloppants comme `env`, `sudo`, `timeout` ou `nice`, puis **vérifie uniquement le nom de l'exécutable réellement lancé** (en décomposant récursivement `bash -c "..."` et `python3 -c "import pyautogui; ..."`) :

```python
# Exemples bloqués :
#   xdotool mousemove 100 200
#   env DISPLAY=:0 timeout 5 wmctrl -a Chrome
#   python3 -c "import pyautogui; pyautogui.click()"
#
# Exemples autorisés sans faux positif :
#   grep -n xdotool ~/.gemini/config/hooks/ui-action-state.py
#   echo "don't run xdotool"
```

### 2. Bail d'exclusion mutuelle sur le clavier et la souris physiques (sans file d'attente pour Chrome)

- Action `chrome` / `browser` détectée : écrit uniquement le fichier d'état UI propre à la session, **sans verrou**, afin que toutes les sessions tournent en parallèle à pleine vitesse.
- Action `desktop` détectée : acquiert le bail `/tmp/agy-ui-action/desktop-input.lease` (protégé par un verrou fichier `.lock`) :
  - verrou libre, réentrance par la même session, ou bail expiré au-delà du TTL de 60 secondes (garde-fou anti-interblocage en cas de crash) : acquisition immédiate et poursuite de l'exécution ;
  - détenu par une autre session : attente en boucle avec temporisation jusqu'à **20 secondes** ; si le bail est obtenu, la commande passe, sinon le Hook renvoie `{"decision": "deny", "reason": "..."}` invitant à réessayer plus tard ;
  - les Hooks `PostToolUse` et `Stop` libèrent automatiquement le bail.

### 3. Montage indépendant et découplé dans `hooks.json`

Sans toucher aux blocs existants `deny-docker` et `title-waiting-choice`, on ajoute simplement un bloc indépendant `"title-ui-action"` :

```json
{
  "title-ui-action": {
    "PreToolUse": [
      {
        "matcher": ".*mcp.*|browser_.*|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ui-action-state.py start",
            "timeout": 25
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": ".*mcp.*|browser_.*|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ui-action-state.py end",
            "timeout": 5
          }
        ]
      }
    ],
    "Stop": [
      {
        "type": "command",
        "command": "python3 ~/.gemini/config/hooks/ui-action-state.py clear",
        "timeout": 5
      }
    ]
  }
}
```

Le choix de ne pas utiliser un motif fourre-tout `.*` est délibéré : il exclut les appels très fréquents `read_file`, `edit_file` et `write_file`, tout en capturant de façon fiable `call_mcp_tool` pour `chrome-devtools`, sans jamais ralentir le rythme normal d'édition de code.

---

## 5. La 6e couleur d'état `🟠` et la fenêtre de maintien anti-scintillement de 15 secondes

Le script `~/.gemini/antigravity-cli/title.py` introduit dans [l'article n° 1](/fr/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/) disposait de 5 voyants d'état ; il passe désormais officiellement à une **machine à états à 6 couleurs** :

| Priorité | Pastille | Condition de déclenchement | Signification (savoir d'un coup d'œil s'il faut intervenir) |
| :-: | :-: | :--- | :--- |
| 1 | `🔴` | `agent_state == "error"` | Une erreur s'est produite, intervention requise |
| 2 | `🔵` | Drapeau `ask_question` présent et état non `idle` | Attend votre choix dans une question à choix multiples |
| 3 | `🟡` | `tool_confirmation_pending == true` | En attente de validation d'une commande ou d'un outil |
| 4 | **`🟠`** | **En cours d'exécution avec action UI détectée (fenêtre de maintien de 15 s incluse)** | **Cette session manipule actuellement le navigateur ou le bureau** |
| 5 | `🟣` | `is_busy` (en cours / Subagent / tâche en arrière-plan) | Réflexion normale, édition de code ou exécution de commandes |
| 6 | `🟢` | `idle` | Inactif, prêt pour une nouvelle tâche |

### Pourquoi ajouter une fenêtre de maintien anti-scintillement de 15 secondes ?

En pratique, le pilotage d'un navigateur fonctionne par impulsions discrètes : un appel `click` dure 200 ms → le modèle réfléchit 4 secondes en analysant la capture → un appel `fill` dure 300 ms.

Si `PostToolUse` supprimait immédiatement le fichier d'état dès la fin de l'outil, la barre de titre clignoterait frénétiquement entre `🟠` et `🟣`, devenant une nuisance visuelle plutôt qu'une aide.

La transition d'état est donc découpée en trois phases :
1. **`PreToolUse` (`start`)** : écriture atomique de `{"active": true, "ts": now, "kind": "chrome"}` → passage instantané à `🟠` ;
2. **`PostToolUse` (`end`)** : **ne supprime pas le fichier**, mais le met à jour atomiquement avec `{"active": false, "ts": now, "kind": "chrome"}` → tant que `active` vaut `false`, `title.py` maintient `🟠` pendant **15 secondes**. Pendant une séquence continue d'actions navigateur, le voyant reste ainsi solidement orange ; après 15 secondes d'inactivité UI, il repasse en douceur sur `🟣` ;
3. **Deux garde-fous anti-blocage** :
   - un état `active: true` vieux de plus de **180 secondes** est automatiquement considéré comme bloqué/périmé et retombe sur `🟣` ;
   - le Hook `Stop` supprime immédiatement le fichier d'état, et dès que `title.py` détecte l'état `idle` (`not is_busy`), il force `🟢`, éliminant tout risque d'un voyant resté coincé en orange une fois la tâche terminée.

```python
# Logique principale de décision dans title.py
UI_HOLD_SECONDS = 15.0
UI_ACTIVE_STALE_SECONDS = 180.0

def is_ui_action_active(state_key: str) -> bool:
    state_file = UI_STATE_DIR / f"{state_key}.json"
    if not state_file.is_file():
        return False
    info = json.loads(state_file.read_text(encoding="utf-8"))
    age = time.time() - float(info["ts"])
    if age < -5.0:
        return False
    if info.get("active") is True:
        return age < UI_ACTIVE_STALE_SECONDS
    return age < UI_HOLD_SECONDS
```

---

## 6. Deux vrais pièges débusqués avant la mise en production

Ne clôturez jamais une implémentation simplement parce que le code « a l'air juste » : j'ai écrit un test de concurrence à deux processus ainsi qu'un test de bout en bout réel avec `agy -p`, ce qui a immédiatement mis au jour deux pièges bien cachés :

### Piège 1 : le processus proxy se fige à la réception de `SIGTERM`, laissant des onglets zombies

Dans le test automatisé à deux processus, après avoir lancé deux vrais processus `chrome-devtools-mcp-lazy.py` (session A et session B), l'appel à `terminate()` (envoi de `SIGTERM`) sur la session B se soldait systématiquement par un blocage `subprocess.TimeoutExpired`.

La cause racine est un grand classique :
- dans le script proxy, `forward_signal()` se contentait de relayer `SIGTERM` au sous-processus `chrome-devtools-mcp`, **tandis que le thread principal restait bloqué sur `sys.stdin.buffer.readline()`** ;
- comme le processus parent de test n'avait pas encore fermé le tube `stdin`, le thread principal ne se réveillait jamais : le bloc `finally:` censé exécuter `registry.release_all_mine()` et nettoyer le sous-processus n'était donc jamais atteint !

La correction est aussi simple que propre : ajouter `raise SystemExit(128 + signum)` dans `forward_signal` pour interrompre de force la lecture bloquante du thread principal, entrer dans le bloc `finally` afin de libérer les onglets revendiqués, et encadrer le sous-processus avec `wait(timeout=2.0)` suivi d'un `kill()` de secours :

```python
def forward_signal(signum: int, _frame: object) -> None:
    if proc.poll() is None:
        try:
            proc.send_signal(signum)
        except ProcessLookupError:
            pass
    raise SystemExit(128 + signum)
```

Après correction, le test de concurrence à deux processus se termine en quelques millisecondes et les entrées de `.tab-owners.json` sont purgées instantanément.

### Piège 2 : pourquoi le voyant ne s'allume-t-il jamais en testant dans la session courante juste après avoir modifié `hooks.json` ?

Après avoir édité les quatre fichiers, j'ai directement appelé `list_pages` de `chrome-devtools` dans **la session déjà en cours**, persuadé de voir la barre de titre passer à l'orange — rien ne s'est passé, et le répertoire `/tmp/agy-ui-action/` n'a même pas été créé.

Diagnostic confirmé : un mécanisme important de la CLI AGY veut que **`hooks.json` et les processus proxy MCP soient chargés au démarrage d'`agy` ; une session déjà ouverte ne recharge pas à chaud les nouveaux Hooks.**

La vérification est alors immédiate : en démarrant une nouvelle session isolée `agy -p` (avec un `AGY_UI_STATE_DIR` temporaire) qui invoque `list_pages`, on observe aussitôt toute la séquence attendue :
- `PreToolUse` → création de `conv-<hash>.json` (`active: true`)
- `PostToolUse` → mise à jour en `{"active": false, "ts": ..., "kind": "chrome"}`
- `Stop` → suppression automatique du fichier en fin de session, zéro résidu

Enfin, j'ai synchronisé l'ensemble de ces modifications vers le dépôt privé de sauvegarde d'environnement grâce au `sync.py push` mis en place dans [l'article n° 4](/fr/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/) : lors d'un changement de poste ou d'une réinstallation, une seule commande `./init.sh` restaure intégralement le dispositif.

---

## En résumé

Avec cette brique supplémentaire, la dernière zone d'ombre de l'exécution parallèle de la CLI `agy` sur plusieurs terminaux est comblée :

- **Vrai parallélisme Chrome multi-sessions** : les sessions connectées partagées restent actives ; le couple `targetId` CDP + verrou fichier garantit l'isolation d'appartenance par onglet et le blocage strict, `bringToFront` ne vole plus le focus, tout en laissant accessibles les onglets ouverts manuellement sans propriétaire ;
- **Entrées du bureau physique sans conflits** : l'analyse lexicale élimine les faux positifs de type `grep`, et le bail d'exclusion mutuelle inter-sessions assure mise en file automatique, refus après timeout et TTL anti-interblocage ;
- **État lisible d'un coup d'œil dans la barre de titre** : avec la 6e couleur **`🟠`** et sa fenêtre de maintien anti-scintillement de 15 secondes, un simple regard sur vos panneaux suffit à distinguer qui réfléchit (`🟣`), qui attend votre décision (`🔵`) et qui agit sur votre navigateur ou votre bureau (`🟠`).

---

## Navigation dans la série

- Article précédent : [Sauvegarde de l'environnement AGY local, adaptation multiplateforme et initialisation en une commande](/fr/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
- Article suivant : [De la configuration mono-poste à l'ingénierie multi-hôtes : porte de contrôle ultra-rapide, découpage en 3 plugins et activation à la demande](/fr/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)
- Sommaire : [Google Antigravity (AGY) · Ingénierie en pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Série fondamentale : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
