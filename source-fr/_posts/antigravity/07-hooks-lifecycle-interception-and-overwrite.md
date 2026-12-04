---
title: "Hooks : interception du cycle de vie et réécriture de paramètres avec hooks.json"
date: 2026-11-28 18:40:00
updated: 2026-11-28 18:40:00
tags:
  - Antigravity
  - Gemini
  - Hooks et automatisation
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 7
description: "Analyse détaillée de hooks.json dans Google Antigravity : les 6 événements de cycle de vie, le protocole stdio en camelCase, le blocage et la réécriture shallow overwrite dans PreToolUse, la protection anti-boucle continuationActive du hook Stop et des scripts pratiques."
cover: /img/antigravity/07-hooks-cover.webp
---

Dès qu'on arrive au dernier piège de l'article `#05 Rules`, on ne peut plus contourner `hooks.json`.

Aussi strictes que soient vos Rules, elles restent par nature des **contraintes souples** injectées dans le prompt. Lorsque le contexte s'allonge et que les appels d'outils s'accumulent, le modèle peut tout de même oublier la phrase finale « interdiction absolue d'exécuter `git push --force` », ou lancer un `pytest` nu sans options qui inonde la fenêtre de contexte avec des milliers de lignes de stack trace.

Les **Lifecycle Hooks** d'Antigravity servent précisément de filet de sécurité pour tout ce qui « ne peut pas dépendre de la bonne volonté du modèle ». Ils ne négocient pas avec le modèle : ils s'insèrent directement à des points d'arrêt fixes de la boucle d'exécution de l'Agent. À chaque étape définie, le runtime transmet de manière **synchrone et bloquante** le contexte à votre script externe via `stdin`, puis s'appuie sur le JSON retourné sur `stdout` pour autoriser, bloquer net, réécrire les paramètres ou renvoyer au travail un Agent qui s'apprêtait à s'arrêter avant que les tests ne passent.

<!-- more -->

---

## 1. Où placer le fichier de configuration et comment l'organiser ?

Tous les Hooks sont regroupés dans un unique fichier `hooks.json`, qui peut être placé à trois emplacements selon la portée souhaitée :

| Emplacement | Portée | Usages courants |
| :--- | :--- | :--- |
| `.agents/hooks.json` | Projet courant (versionnable dans Git) | Interception de commandes dangereuses partagée en équipe, lint automatique, portes de contrôle avant livraison |
| `~/.gemini/config/hooks.json` | Tous les espaces de travail de la machine | Journaux d'audit personnels globaux, filet de sécurité transversal inter-projets |
| `plugins/<name>/hooks.json` | Pendant l'activation du plugin concerné | Garde-fous automatisés et scripts de vérification distribués avec un plugin |

{% note warning %}
**Piège majeur sur le répertoire des plugins** : lors de la découverte au runtime, Antigravity ne lit strictement que `<plugin_dir>/hooks.json` à la racine du plugin. Certes, lorsqu'on importe une extension Gemini CLI pure (`gemini-extension.json`) ou Claude Code (`.claude-plugin/plugin.json`) via `agy plugin import` (ou `install`), l'installeur déplace automatiquement `hooks/hooks.json` vers la racine du plugin ; mais pour les **plugins natifs Antigravity** (contenant `plugin.json`, `.antigravity-plugin/plugin.json`, `.gemini-plugin/plugin.json` ou chargés via `plugins.json`), cette étape de déplacement n'a pas lieu : `hooks.json` doit impérativement être placé directement à la racine du plugin.
{% endnote %}

### 1. Structure du fichier et règles de fusion

La racine de `hooks.json` est un objet JSON dont **chaque clé de premier niveau correspond au nom personnalisé de votre hook**, sous lequel vous attachez les gestionnaires par nom d'événement :

```json
{
  "safety-gate": {
    "enabled": true,
    "PreToolUse": [
      {
        "matcher": "run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ./scripts/pre-tool-guard.py",
            "timeout": 10
          }
        ]
      }
    ]
  },
  "post-lint": {
    "PostToolUse": [
      {
        "matcher": "edit_file|write_file",
        "hooks": [
          {
            "command": "./scripts/post-tool-lint.sh",
            "timeout": 15
          }
        ]
      }
    ]
  },
  "stop-test-gate": {
    "enabled": false,
    "Stop": [
      {
        "type": "command",
        "command": "./scripts/stop-test-gate.sh",
        "timeout": 25
      }
    ]
  }
}
```

Quelques détails de configuration passent facilement inaperçus :
- **Interrupteur temporaire** : ajouter `"enabled": false` au niveau d'un hook nommé désactive d'un coup tout son groupe de gestionnaires, sans avoir à supprimer la configuration pendant le débogage.
- **Fusion multi-sources** : si plusieurs hooks nommés provenant du projet, de la configuration globale ou de différents plugins écoutent le même événement, ils sont fusionnés et **exécutés séquentiellement dans l'ordre**.
- **Mode d'exécution et délai d'expiration** : un handler ne prend actuellement en charge que `"type": "command"` (facultatif, car `"command"` est la valeur par défaut). La commande est lancée via `sh -c` sur Unix et `cmd /c` sur Windows, avec développement automatique de `~` vers le répertoire personnel ; `timeout` vaut **30 secondes** par défaut.

### 2. Répertoire de travail et variables d'environnement des plugins (piège fréquent)

Au démarrage de chaque sous-processus de hook, **le répertoire de travail du processus est celui qui contient `hooks.json`** (par exemple `.agents/` ou `plugins/<name>/`), et non le répertoire du projet sur lequel l'Agent travaille. C'est précisément ce qui permet d'écrire `./scripts/pre-tool-guard.py` dans l'exemple ci-dessus pour cibler un script voisin ; en revanche, si le script doit manipuler les fichiers du dépôt ou exécuter `git` ou `pytest`, il doit impérativement lire le champ `cwd` dans le JSON reçu sur `stdin`.

Lorsqu'un hook est distribué dans un plugin, le runtime injecte également deux variables d'environnement dans le sous-processus :
- `PLUGIN_ROOT` : le chemin du répertoire racine du plugin ;
- `PLUGIN_DATA` : le répertoire de données persistantes du plugin installé (identique au chemin reçu par les serveurs MCP internes du plugin).

Attention : ces variables **ne sont pas interpolées par gabarit dans la chaîne `command`** ; ce sont des variables d'environnement standard du sous-processus. Utilisez un chemin relatif pour invoquer un script livré avec le plugin et laissez le shell lire la variable pour accéder au répertoire de cache persistant, par exemple :

```json
{
  "command": "./hooks/check.sh --cache \"$PLUGIN_DATA\""
}
```

---

## 2. Les 6 événements du cycle de vie et la chaîne d'exécution

Antigravity expose au total **6 événements de cycle de vie**. Sur le plan structurel, ils se répartissent en deux catégories : les **événements de niveau outil** (`PreToolUse` / `PostToolUse`) adoptent une structure groupée (`Grouped`), qui impose une enveloppe avec `matcher` et un tableau `hooks` ; les **4 autres événements de niveau boucle** adoptent une structure plate (`Flat`), contenant directement un tableau d'objets handler.

![Les 6 événements du cycle de vie et la chaîne d'interception des Hooks Antigravity](/img/antigravity/07-hooks-lifecycle-map.webp)

Voici un tableau de référence compact à garder sous la main lors de la rédaction de vos configurations :

| Événement | Moment de déclenchement | Structure et Matcher | Entrées clés / Capacités de contrôle en sortie |
| :--- | :--- | :--- | :--- |
| `SessionStart` | Déclenché une fois au démarrage initial d'une nouvelle session | Flat (sans matcher) | Métadonnées communes uniquement → sortie `injectSteps` pour injecter des instructions de démarrage |
| `PreInvocation` | Avant chaque appel au modèle | Flat (sans matcher) | Inclut `invocationNum` / `initialNumSteps` → `injectSteps`, `terminationBehavior: "terminate"` |
| `PreToolUse` | Avant l'exécution d'un outil individuel | Grouped (regex `matcher`) | Inclut `toolCall` / `stepIdx` → `decision` (`allow` / `deny` / `ask` / `force_ask`), `reason`, `permissionOverrides`, `overwrite` |
| `PostToolUse` | Après l'exécution d'un outil individuel | Grouped (regex `matcher`) | Inclut le même `toolCall.id` et `error` en cas d'échec → sortie objet vide `{}` |
| `PostInvocation` | À la fin du tour courant d'appels d'outils | Flat (sans matcher) | Identique à `PreInvocation` → `injectSteps`, `terminationBehavior` (`"force_continue"` / `"terminate"`) |
| `Stop` | Juste avant la fin de la boucle d'exécution | Flat (sans matcher) | Inclut `executionNum` / `terminationReason` / `fullyIdle` / `continuationActive` → `decision: "continue"` + `reason` |

En replaçant ces 6 événements dans un tour complet de la boucle d'exécution de l'Agent, la dynamique d'interception et de reprise devient immédiatement lisible :

{% mermaid %}
flowchart TD
    S["SessionStart (démarrage de session)"] --> PRE_INV["PreInvocation (avant appel modèle)"]
    PRE_INV -->|"terminationBehavior: terminate"| STOP
    PRE_INV -->|"continuer (avec injectSteps optionnel)"| MODEL["Inférence du modèle : réponse ou appel d'outil"]
    MODEL -->|"aucun appel d'outil (NO_TOOL_CALL)"| STOP["Stop (contrôle avant arrêt)"]
    MODEL -->|"appel d'outil émis"| PRE_TOOL["PreToolUse (filtre matcher)"]
    PRE_TOOL -->|"deny"| FEEDBACK["Résultat du blocage renvoyé au modèle"]
    PRE_TOOL -->|"allow / ask / force_ask + overwrite optionnel"| TOOL["Exécution de l'outil (paramètres réécrits)"]
    TOOL --> POST_TOOL["PostToolUse (même toolCall.id + error)"]
    FEEDBACK --> POST_INV["PostInvocation (fin du tour d'outils)"]
    POST_TOOL --> POST_INV
    POST_INV -->|"terminate"| STOP
    POST_INV -->|"continuer / force_continue"| PRE_INV
    STOP -->|"continuationActive == true ou != NO_TOOL_CALL"| END["Fin du tour, retour à l'utilisateur"]
    STOP -->|"decision: continue + reason"| PRE_INV
{% endmermaid %}

Certains champs d'événements servent peu au quotidien, mais deviennent extrêmement pratiques dans les cas critiques :
- **Le champ `injectSteps` de `PreInvocation` accepte 3 types valides** (`ephemeralMessage` est déprécié et ne doit plus être utilisé) :
  1. `{"systemMessage": {"systemMessage": "...", "metadata": {...}}}` : persisté dans la trace de conversation ; notez que la valeur doit être un objet imbriqué et non une chaîne brute. Si vous souhaitez uniquement **afficher un bloc Markdown en ligne à l'utilisateur sans l'envoyer au modèle**, placez le contenu dans `metadata.user_markdown` et laissez `systemMessage` à `""`.
  2. `{"userMessage": "..."}` : injecte un message utilisateur (chaîne simple).
  3. `{"errorMessage": {"userMessage": "..."}}` : affiche une erreur à l'utilisateur sans la transmettre au modèle ; en mode non interactif `-p`, ce champ marque le tour en échec avec un code de sortie non nul, mais il **n'interrompt pas** la boucle à lui seul : pour stopper net l'exécution, il faut renvoyer simultanément `"terminationBehavior": "terminate"`.
- **L'énumération `terminationReason` de `Stop`** : issue de `ExecutorTerminationReason` sans le préfixe `EXECUTOR_TERMINATION_REASON_`, elle comprend `NO_TOOL_CALL`, `MAX_INVOCATIONS`, `MAX_FORCED_INVOCATIONS`, `MAX_TOKEN_BUDGET_EXCEEDED`, `ERROR`, `USER_CANCELED`, `TERMINAL_STEP_TYPE`, `TERMINAL_CUSTOM_HOOK` et `INJECTED_RESPONSE`. Vérifiez toujours ce champ dans un script de porte de contrôle, afin de ne jamais forcer la reprise après un `Ctrl+C` manuel de l'utilisateur (`USER_CANCELED`) ou une erreur amont (`ERROR`).

---

## 3. Trois détails clés du protocole Stdin / Stdout

La communication avec les hooks est minimaliste : le runtime écrit un objet JSON sur `stdin` et le script renvoie un objet JSON sur `stdout`. En pratique, la majorité des blocages proviennent des trois subtilités suivantes.

### 1. Toutes les clés sont en camelCase (encodage protojson)

Chaque événement inclut ce socle commun de champs sur `stdin` :

```json
{
  "conversationId": "ec33ebf9-0cba-4100-8142-c61503f6c587",
  "workspacePaths": ["/home/user/demo-app"],
  "transcriptPath": "/home/user/.gemini/antigravity-cli/brain/ec33ebf9-0cba-4100-8142-c61503f6c587/.system_generated/logs/transcript.jsonl",
  "artifactDirectoryPath": "/home/user/.gemini/antigravity-cli/brain/ec33ebf9-0cba-4100-8142-c61503f6c587",
  "modelName": "auto",
  "lastUserInput": "Fix the failing unit test",
  "hookEventName": "PreToolUse",
  "cwd": "/home/user/demo-app"
}
```

Si vous avez l'habitude des Hooks de Claude Code et que vous lisez machinalement `.tool_name`, `.hook_event_name` ou `.session_id`, vous obtiendrez `null` : le payload d'Antigravity est encodé en protojson et **toutes ses clés sont en camelCase** (`conversationId`, `stepIdx`, `toolCall`, `hookEventName`). La seule exception concerne les `args` internes de certains outils (comme `CommandLine` dans `run_command`), qui conservent la casse propre au schéma de l'outil.

### 2. `transcriptPath` et `artifactDirectoryPath` varient selon le point d'entrée

Pour un même projet, le nom du répertoire produit présent dans ces deux chemins change selon l'interface qui exécute l'Agent :

| Point d'entrée | Répertoire produit dans le chemin |
| :--- | :--- |
| CLI `agy` | `antigravity-cli/` |
| Application de bureau Antigravity 2.0 | `antigravity/` |
| Antigravity IDE | `antigravity-ide/` |

Ainsi, si votre script doit lire le fichier `transcript.jsonl` de la session courante ou écrire un rapport dans le répertoire d'artefacts, utilisez directement `transcriptPath` et `artifactDirectoryPath` fournis sur `stdin`, sans jamais coder en dur `~/.gemini/antigravity/...`.

### 3. Règles de correspondance du `matcher` et origine des noms d'outils

Dans `PreToolUse` et `PostToolUse`, `matcher` est une expression régulière appliquée au nom de l'outil (obtenu en retirant le préfixe `CORTEX_STEP_TYPE_` du type d'étape sous-jacent puis en passant en minuscules) :

- `"*"` ou `""` : correspond à tous les outils ;
- `"run_command"` : correspond exactement à l'outil d'exécution de commandes terminal ;
- `"run_command|read_file"` : correspond à l'un ou l'autre des outils ;
- `"browser_.*"` : correspond par préfixe regex à tous les outils navigateur.

---

## 4. Trois scripts pratiques incontournables (avec sorties vérifiées en local)

Pour déboguer un script de hook sans perdre de temps, adoptez un réflexe simple : inutile de lancer une session complète d'Agent à chaque modification. Envoyez directement un payload simulé via `echo '{...}' | ./script`, vérifiez que `stdout` est un JSON valide et que les journaux `stderr` sont propres, puis branchez le script dans `.agents/hooks.json`.

![Tests réels stdin/stdout du blocage/réécriture PreToolUse et de la protection anti-boucle Stop](/img/antigravity/07-hooks-protocol-demo.webp)

### Cas pratique 1 : blocage des commandes à haut risque dans `PreToolUse` + réécriture via `overwrite`

C'est le garde-fou strict que j'installe systématiquement dans mes projets. Un seul script remplit trois rôles :
1. Sur un `rm -rf /` ou un `git push --force` : renvoie immédiatement `deny` pour bloquer l'exécution ;
2. Sur un `git push`, `kubectl apply` ou `npm publish` : renvoie `force_ask`, qui **ignore** le cache « Always Allow » précédemment accordé et impose une confirmation humaine à chaque fois ;
3. Sur un `pytest` nu sans option `--tb=` : renvoie `allow` + `overwrite` pour ajouter automatiquement `--tb=short -q` et éviter qu'un traceback interminable ne sature le contexte.

Enregistrez le script dans `.agents/scripts/pre-tool-guard.py` :

```python
#!/usr/bin/env python3
import json
import re
import sys

payload = json.load(sys.stdin)
tool = payload.get("toolCall", {})
args = tool.get("args", {})
cmd = args.get("CommandLine", "")
cwd = payload.get("cwd", "")

# 1. Bloquer directement les commandes à haut risque
DENY_PATTERNS = [
    (r"(^|[;&|]\s*)rm\s+-rf\s+(/|~|\$HOME|\*)(\s|$)", "Interdiction d'exécuter rm -rf sur la racine, le répertoire personnel ou un joker"),
    (r"\bgit\s+push\b.*(--force|-f\b)", "Interdiction d'exécuter git push --force directement ; vérifiez d'abord la politique de protection de branche"),
]
for pattern, reason in DENY_PATTERNS:
    if re.search(pattern, cmd):
        print(f"[pre-tool-guard] DENY step={payload.get('stepIdx')} cwd={cwd} cmd={cmd}", file=sys.stderr)
        print(json.dumps({"decision": "deny", "reason": reason}, ensure_ascii=False))
        sys.exit(0)

# 2. Forcer une confirmation humaine pour les actions à fort impact (ignore le cache Always Allow)
if re.search(r"\b(git\s+push|kubectl\s+apply|npm\s+publish)\b", cmd):
    print(json.dumps({
        "decision": "force_ask",
        "reason": f"Commande à effet de bord externe détectée, confirmation humaine requise à chaque fois : {cmd}"
    }, ensure_ascii=False))
    sys.exit(0)

# 3. Réécriture sécurisée des paramètres (shallow top-level overwrite)
if re.match(r"^\s*pytest(\s|$)", cmd) and "--tb=" not in cmd:
    rewritten = f"{cmd.strip()} --tb=short -q"
    print(f"[pre-tool-guard] OVERWRITE: {cmd!r} -> {rewritten!r}", file=sys.stderr)
    print(json.dumps({
        "decision": "allow",
        "overwrite": {"CommandLine": rewritten}
    }, ensure_ascii=False))
    sys.exit(0)

print(json.dumps({"decision": "allow"}))
```

Testé localement avec trois payloads `stdin` :

```bash
# 1) Push forcé à haut risque détecté -> deny
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":12,"toolCall":{"id":"toolu_01","name":"run_command","args":{"CommandLine":"git push origin main --force"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
[pre-tool-guard] DENY step=12 cwd=/home/user/demo-app cmd=git push origin main --force
{"decision": "deny", "reason": "Interdiction d'exécuter git push --force directement ; vérifiez d'abord la politique de protection de branche"}

# 2) Appel nu à pytest détecté -> allow + overwrite
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":15,"toolCall":{"id":"toolu_02","name":"run_command","args":{"CommandLine":"pytest tests/api"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
[pre-tool-guard] OVERWRITE: 'pytest tests/api' -> 'pytest tests/api --tb=short -q'
{"decision": "allow", "overwrite": {"CommandLine": "pytest tests/api --tb=short -q"}}

# 3) Push standard -> force_ask
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":18,"toolCall":{"id":"toolu_03","name":"run_command","args":{"CommandLine":"git push origin feat/hooks"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
{"decision": "force_ask", "reason": "Commande à effet de bord externe détectée, confirmation humaine requise à chaque fois : git push origin feat/hooks"}
```

Deux comportements runtime de `overwrite` méritent d'être retenus :
1. **Fusion superficielle au premier niveau (`shallow top-level merge`)** : chaque clé présente dans `overwrite` remplace directement la clé de premier niveau correspondante dans les `args` de l'outil. Si un champ de premier niveau contient un objet imbriqué, celui-ci est **remplacé en bloc** sans deep merge ; pour modifier un objet imbriqué, il faut donc lire l'objet d'origine depuis `stdin`, le fusionner complètement, puis le réinjecter dans `overwrite`.
2. **Le modèle est averti de la réécriture** : l'appel réellement exécuté et enregistré dans la trace est bien l'appel modifié. Comme le modèle garde en mémoire l'appel initial qu'il avait formulé, Antigravity **préfixe automatiquement le résultat renvoyé au modèle** d'une note indiquant quelles clés de paramètres ont été réécrites par un hook, afin d'éviter toute hallucination sur le format de sortie.

### Cas pratique 2 : lint / formatage automatique après écriture de fichier avec `PostToolUse`

Le payload de `PostToolUse` transporte exactement le même `toolCall.id` que `PreToolUse` (pratique pour mesurer la latence ou corréler des appels d'audit) et inclut le champ `error` si l'outil a échoué.

Le script ci-dessous s'accroche sur `edit_file|write_file` : si l'outil a renvoyé une erreur, il journalise et passe son tour ; sinon, il bascule dans le `cwd` du payload, lance l'analyse/formatage automatique sur les fichiers `.py`, **redirige intégralement les sorties de l'outil vers stderr (`>&2`)**, puis retourne proprement `{}` sur `stdout`.

Enregistrez le script dans `.agents/scripts/post-tool-lint.sh` (pensez au `chmod +x`) :

```bash
#!/usr/bin/env bash
set -euo pipefail

PAYLOAD="$(cat)"
TOOL_ID="$(jq -r '.toolCall.id // ""' <<<"$PAYLOAD")"
TOOL_NAME="$(jq -r '.toolCall.name // ""' <<<"$PAYLOAD")"
TOOL_ERR="$(jq -r '.error // ""' <<<"$PAYLOAD")"
CWD="$(jq -r '.cwd // ""' <<<"$PAYLOAD")"
TARGET="$(jq -r '.toolCall.args.Path // ""' <<<"$PAYLOAD")"

# 1. Si l'outil lui-même échoue, journaliser uniquement sans lancer le linter à l'aveugle
if [[ -n "$TOOL_ERR" ]]; then
  echo "[post-lint] skip failed call id=$TOOL_ID tool=$TOOL_NAME err=$TOOL_ERR" >&2
  printf '{}\n'
  exit 0
fi

# 2. Se placer dans le cwd du payload (et non le répertoire de hooks.json) et envoyer toute sortie sur stderr
if [[ -n "$CWD" && -d "$CWD" && "$TARGET" == *.py ]]; then
  echo "[post-lint] checking $TARGET in $CWD (id=$TOOL_ID)" >&2
  (cd "$CWD" && ruff check --fix "$TARGET" >&2) || true
fi

# 3. Le protocole PostToolUse exige que stdout renvoie strictement un objet JSON vide
printf '{}\n'
```

Vérification locale de la propreté de `stdout` sur deux événements de test :

```bash
# Outil terminé normalement
$ echo '{"hookEventName":"PostToolUse","cwd":"/home/user/demo-app","stepIdx":6,"toolCall":{"id":"toolu_04","name":"edit_file","args":{"Path":"src/app.py"}}}' \
  | .agents/scripts/post-tool-lint.sh
[post-lint] checking src/app.py in /home/user/demo-app (id=toolu_04)
{}

# Outil en erreur (avec champ error)
$ echo '{"hookEventName":"PostToolUse","cwd":"/home/user/demo-app","stepIdx":7,"error":"exit status 1","toolCall":{"id":"toolu_05","name":"run_command","args":{"CommandLine":"npm test"}}}' \
  | .agents/scripts/post-tool-lint.sh
[post-lint] skip failed call id=toolu_05 tool=run_command err=exit status 1
{}
```

### Cas pratique 3 : porte de contrôle de fin de tour `Stop` + anti-boucle `continuationActive`

L'usage le plus rentable du hook `Stop` est la « validation avant livraison » : lorsque le modèle estime avoir terminé ses modifications et s'apprête à rendre la main, le hook `Stop` exécute une batterie rapide de tests unitaires. En cas d'échec, il renvoie `{"decision": "continue", "reason": "..."}` : la raison est injectée dans la conversation sous forme de message système et l'Agent est renvoyé dans la boucle pour corriger les erreurs.

**Attention toutefois à un piège critique** : si l'environnement de test est cassé ou si le modèle n'arrive pas à corriger le problème du premier coup, un hook `Stop` dépourvu de coupe-circuit renverra l'Agent en boucle sans fin jusqu'à atteindre `MAX_FORCED_INVOCATIONS`.

Une implémentation sûre doit impérativement poser deux vérifications de coupe-circuit en amont :
1. Laisser passer immédiatement si `terminationReason != "NO_TOOL_CALL"` (ne jamais bloquer une annulation utilisateur, une erreur, un dépassement de plafond ou une terminaison imposée par un autre hook) ;
2. Laisser passer immédiatement si `continuationActive == true` — en effet, `continuationActive` passe à `true` dès que le tour courant a déjà été prolongé par un hook `Stop`, et ne revient à `false` qu'au prochain message envoyé par l'utilisateur.

Enregistrez le script dans `.agents/scripts/stop-test-gate.sh` (pensez au `chmod +x`) :

```bash
#!/usr/bin/env bash
set -euo pipefail

PAYLOAD="$(cat)"
REASON="$(jq -r '.terminationReason // ""' <<<"$PAYLOAD")"
CONT="$(jq -r '.continuationActive // false' <<<"$PAYLOAD")"
EXEC_NUM="$(jq -r '.executionNum // 0' <<<"$PAYLOAD")"
CWD="$(jq -r '.cwd // ""' <<<"$PAYLOAD")"

# 1. Fin anormale (annulation utilisateur, erreur, limite atteinte, arrêt par un autre hook) : laisser passer
if [[ "$REASON" != "NO_TOOL_CALL" ]]; then
  echo "[stop-gate] skip: terminationReason=$REASON" >&2
  jq -nc '{"decision":"stop"}'
  exit 0
fi

# 2. Anti-boucle infinie : si ce tour a déjà été poursuivi par le Stop hook, laisser passer immédiatement
if [[ "$CONT" == "true" ]]; then
  echo "[stop-gate] skip: continuationActive=true (executionNum=$EXEC_NUM)" >&2
  jq -nc '{"decision":"stop"}'
  exit 0
fi

# 3. Se placer dans le cwd de l'Agent et lancer des tests unitaires rapides (toute sortie redirigée vers stderr)
if [[ -n "$CWD" && -d "$CWD" ]]; then
  if ! (cd "$CWD" && pytest -q --tb=short >&2); then
    echo "[stop-gate] test check failed in $CWD" >&2
    jq -nc --arg r "Échec de la porte de validation : les tests unitaires ont échoué. Diagnostiquez et corrigez les tests en échec avant de clore ce tour." \
      '{"decision":"continue","reason":$r}'
    exit 0
  fi
fi

jq -nc '{"decision":"stop"}'
```

Vérification des trois scénarios (premier échec intercepté, relâchement par coupe-circuit après reprise, relâchement sur annulation utilisateur) :

```bash
# 1) Première fin normale avec tests en échec -> bloquer et injecter reason pour poursuivre
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":0,"terminationReason":"NO_TOOL_CALL","fullyIdle":true,"continuationActive":false}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] test check failed in /tmp/demo
{"decision":"continue","reason":"Échec de la porte de validation : les tests unitaires ont échoué. Diagnostiquez et corrigez les tests en échec avant de clore ce tour."}

# 2) Nouvel appel à Stop après un tour de poursuite (continuationActive: true) -> coupe-circuit, laisser passer
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":1,"terminationReason":"NO_TOOL_CALL","fullyIdle":true,"continuationActive":true}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] skip: continuationActive=true (executionNum=1)
{"decision":"stop"}

# 3) Interruption volontaire par l'utilisateur (USER_CANCELED) -> ne jamais forcer la poursuite
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":0,"terminationReason":"USER_CANCELED","fullyIdle":true,"continuationActive":false}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] skip: terminationReason=USER_CANCELED
{"decision":"stop"}
```

---

## 5. Pièges rencontrés, limites actuelles et différences avec Claude Code

Une fois ces trois scripts mis en production au quotidien, quatre limites strictes et pièges méritent d'être anticipés dès le départ :

1. **Tous les Hooks sont synchrones et bloquants, sans mode asynchrone**
   La boucle de l'Agent reste figée tant que votre script tourne, avec un délai d'expiration de 30 secondes par défaut. Évitez absolument d'accrocher un `npm run build` complet ou une suite de tests d'intégration de plusieurs dizaines de secondes sur `PostToolUse` : limitez-vous à un formatage mono-fichier (`ruff` / `prettier`) en 1 à 3 secondes, et déportez les vérifications lourdes dans le hook `Stop` ou une tâche dédiée.
2. **Répertoire de travail du processus ≠ répertoire de travail de l'Agent**
   Le hook démarre dans le répertoire où se trouve `hooks.json` (généralement `.agents/`). Lire `package.json` ou lancer `git status` avec un chemin relatif tombera donc à côté : pensez systématiquement à extraire `.cwd` depuis `stdin` et à faire `cd` vers ce répertoire.
3. **Une seule ligne non-JSON sur `stdout` fait échouer le parsing**
   Un simple `echo` de débogage oublié, ou un appel à `ruff` / `pytest` / `git` non redirigé, suffit à casser le décodage JSON d'Antigravity dès qu'une ligne de texte brut arrive sur `stdout`. Règle d'or : **à l'exception de l'instruction finale qui imprime le JSON, redirigez toutes les commandes et tous les journaux vers `>&2` (`stderr`)**.
4. **Seul `type: "command"` est pris en charge actuellement**
   La documentation officielle le précise explicitement : ni les hooks HTTP Webhook ni les prompt-based hooks (faisant appel à un petit modèle pour une seconde validation) ne sont encore supportés. Si vous devez interroger une API HTTP externe ou un modèle, encapsulez l'appel dans un script shell ou Python via le type `command`, tout en surveillant attentivement le `timeout`.

Enfin, si vous avez déjà écrit des Hooks pour Claude Code, gardez ces 3 différences majeures en tête lors de la migration vers Antigravity au lieu de transposer par réflexe :

| Point de comparaison | Antigravity (AGY) | Claude Code |
| :--- | :--- | :--- |
| **Emplacement de la configuration** | Fichier dédié `hooks.json` (`.agents/`, `~/.gemini/config/` ou racine d'un plugin), groupé au premier niveau par noms personnalisés avec interrupteur `enabled` | Section `hooks` intégrée dans `settings.json` / `settings.local.json` |
| **Convention de nommage du payload** | **camelCase** uniforme (protojson : `conversationId`, `hookEventName`, `toolCall`, `stepIdx`) | Majoritairement **snake_case** (`session_id`, `hook_event_name`, `tool_name`, `tool_input`) |
| **Événements dédiés et réécriture** | Offre des hooks fins `PreInvocation` / `PostInvocation` (`injectSteps`, `metadata.user_markdown`, `force_continue`) ainsi que la réécriture superficielle `overwrite` dans `PreToolUse` | Centré sur `PreToolUse` / `PostToolUse` / `UserPromptSubmit` / `Stop`, avec une structure de champs et un nommage protocolaire différents pour la réécriture |

Dans le prochain article, nous poursuivrons l'exploration des extensions personnalisées en décortiquant l'intégration d'outils externes via MCP, le chargement différé ainsi que les interfaces interactives embarquées `ui://` de MCP Apps. Si vous souhaitez voir tout de suite une implémentation avancée de Hooks dans un dépôt métier multi-équipes (un intercepteur double protocole combinant analyse lexicale, heredoc et AST Python pour bloquer les contournements `bash -c` / `python -c`), vous pouvez consulter directement [Ingénierie pratique #3 : isolation projet `.agent/`, Hooks double protocole et plugins DB/Redis en lecture seule](/fr/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/).

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article précédent : [Skills : chargement progressif via `SKILL.md` et packs de procédures personnalisés](/fr/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/)
- Article suivant : [MCP et MCP Apps : intégration d'outils externes et interfaces embarquées `ui://`](/fr/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)
