---
title: "Protéger votre workflow Claude Code avec des Hooks"
date: 2026-04-21 10:00:00
updated: 2026-04-21 10:00:00
tags:
  - Claude Code
  - Hooks et automatisation
categories:
  - Outils IA
series: claude-code-advanced
series_index: 10
description: "Quatre cas concrets de Hooks Claude Code : interception d'abus d'Agent, formatage automatique C++, vérification par capture d'écran de blog et contrôle de build Hexo. Chaque exemple inclut le piège rencontré et le code complet."
cover: /img/covers/claude-extensions.webp
---

Le mécanisme de Hooks de Claude Code permet d'injecter une logique personnalisée avant ou après chaque appel d'outil. Dans un article précédent, nous avons vu comment utiliser un `Stop` Hook pour envoyer des notifications de fin de tâche ; aujourd'hui, place à quatre scénarios encore plus concrets : **intercepter les appels abusifs à l'outil Agent, formater automatiquement le code, capturer automatiquement un aperçu après la modification d'un article et vérifier le build avant chaque commit**.

Leur point commun : chacun a été ajouté après avoir rencontré un vrai problème sur le terrain.

<!-- more -->

---

## Aperçu du mécanisme des Hooks

Les Hooks se configurent via le champ `hooks` du fichier `~/.claude/settings.json` et prennent en charge trois moments de déclenchement :

| Moment | Point de déclenchement | Usages typiques |
|--------|------------------------|-----------------|
| `PreToolUse` | Avant l'appel d'outil | Interception, validation, prétraitement |
| `PostToolUse` | Après l'appel d'outil | Formatage, notification, vérification |
| `Stop` | À la fin de la session | Notification, tâches de clôture |

Chaque hook est un script qui reçoit sur `stdin` les métadonnées de l'appel d'outil au format JSON : un code de sortie `0` autorise l'exécution, un code de sortie `2` la bloque.

---

## Cas n° 1 : intercepter les appels abusifs à l'outil Agent

**Piège rencontré** : Claude Code lance parfois un sous-appel `Agent` pour une tâche qu'un simple appel à `Read` aurait réglée — par exemple « lis-moi ce fichier ». Un appel `Agent` démarre un nouveau processus et charge son contexte, ce qui prend plusieurs secondes, alors qu'un `Read` direct prend 0,1 seconde. Pire encore avec l'agent `Explore` : chaque invocation déclenche des recherches étendues dans la base de code, ce qui revient à sortir l'artillerie lourde pour une recherche triviale.

**Script du Hook** `~/.claude/hooks/pre_tool_use_agent_guard.py` :

```python
#!/usr/bin/env python3
"""
Hook PreToolUse : bloque l'outil Agent lorsqu'il est utilisé pour des opérations simples faisables directement par les outils locaux.
"""

import json
import sys

hook_input = json.load(sys.stdin)
tool = hook_input.get("tool_name", "")

if tool != "Agent":
    sys.exit(0)

tool_input = hook_input.get("tool_input", {})
prompt = tool_input.get("prompt", "").lower()
subagent_type = tool_input.get("subagent_type", "")

# Bloquer systématiquement l'agent Explore : l'exploration locale se fait directement avec Glob/Grep/Read
if subagent_type == "Explore":
    print(
        "Agent Explore bloqué : utiliser directement Glob/Grep/Read pour l'exploration locale du code, "
        "interdit de passer par un Subagent (règle CLAUDE.md).",
        file=sys.stderr,
    )
    sys.exit(2)

# Mots-clés d'opérations simples (bloqués en cas de correspondance)
SIMPLE_PATTERNS = [
    "read the following", "read file", "return full content",
    "get the content", "fetch the file", "list files",
    "search for", "find files", "grep for",
    "lire les fichiers suivants", "lire le fichier", "lister les fichiers",
    "rechercher", "trouver le fichier", "retourner le contenu complet",
]

# Mots-clés d'opérations complexes (contournent le blocage en cas de correspondance)
COMPLEX_PATTERNS = [
    "analyser", "comparer", "comprendre", "concevoir", "implémenter", "évaluer",
    "planifier", "synthétiser", "rapport",
    "analyze", "compare", "design", "implement", "evaluate", "report",
]

complex_matched = [p for p in COMPLEX_PATTERNS if p in prompt]
matched = [p for p in SIMPLE_PATTERNS if p in prompt]

if matched and not complex_matched:
    print(
        f"Agent bloqué : mot-clé détecté « {matched[0]} », "
        f"veuillez utiliser directement Read/Glob/Grep.",
        file=sys.stderr,
    )
    sys.exit(2)

sys.exit(0)
```

**Points clés de conception** :

- **Blocage systématique de l'agent `Explore`** — radical mais efficace : l'exploration locale du code n'a pas besoin d'un sous-processus.
- **Mécanisme de liste blanche** — une tâche complexe comme « lire le fichier et analyser l'architecture » correspond à un mot-clé complexe (`analyze` ou son équivalent dans `COMPLEX_PATTERNS`) et n'est donc pas bloquée par erreur.
- **Mots-clés bilingues (chinois et anglais)** — les instructions formulées en chinois au quotidien sont elles aussi couvertes.

**Configuration** :

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Agent",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.claude/hooks/pre_tool_use_agent_guard.py"
          }
        ]
      }
    ]
  }
}
```

`matcher: "Agent"` garantit que ce hook ne se déclenche que lors des appels à l'outil `Agent`, sans affecter les autres outils.

---

## Cas n° 2 : formatage automatique des fichiers C++

**Piège rencontré** : lorsque je demande à Claude Code d'écrire du C++, le style généré ne respecte pas toujours les conventions du projet. Il fallait soit lancer `clang-format` à la main à chaque fois, soit lui rappeler de « formater après écriture ». Avec un `PostToolUse` hook, le formatage s'exécute automatiquement après chaque modification, sans plus y penser.

**Script du Hook** `~/.claude/hooks/clang-format.sh` :

```bash
#!/bin/bash
# Hook PostToolUse : exécute automatiquement clang-format après modification d'un fichier C++

INPUT=$(cat)

FILE_PATH=$(echo "$INPUT" | python3 -c "
import json, sys
try:
    data = json.load(sys.stdin)
    print(data.get('tool_input', {}).get('file_path', ''))
except Exception:
    print('')
" 2>/dev/null)

# Quitter si aucun chemin n'est récupéré
[ -z "$FILE_PATH" ] && exit 0

# Traiter uniquement les fichiers C++
case "$FILE_PATH" in
    *.cpp|*.cc|*.cxx|*.c|*.h|*.hpp|*.hh)
        [ ! -f "$FILE_PATH" ] && exit 0
        clang-format -i "$FILE_PATH" 2>/dev/null
        if [ $? -eq 0 ]; then
            echo "Formaté automatiquement : $FILE_PATH"
        fi
        ;;
esac

exit 0
```

**Points clés de conception** :

- **Lecture de `.tool_input.file_path` depuis le JSON sur `stdin`** — Claude Code transmet uniformément les paramètres d'outil aux scripts de Hook via l'entrée standard.
- **Modification sur place avec `clang-format -i`** — le formatage s'applique discrètement sans interrompre le workflow.
- **Sortie silencieuse en cas d'échec** — l'absence de fichier `.clang-format` ne bloque pas les opérations normales.

---

## Cas n° 3 : vérification par capture d'écran des articles de blog

**Piège rencontré** : je demande à Claude Code de modifier un article de blog, je pousse les changements en production, et c'est seulement une fois en ligne que je découvre une mise en page cassée — blocs de code qui débordent, images non chargées, tableaux trop larges. En générant automatiquement une capture d'écran après chaque modification, il devient possible de repérer ces défauts avant même de faire un `push`.

**Script du Hook** `<projet>/.claude/hooks/screenshot-hook.sh` :

```bash
#!/bin/bash
# Hook PostToolUse : capture d'écran de vérification automatique après modification d'un article ou d'une config

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"
INPUT=$(cat)

# Extraire file_path (plusieurs méthodes de repli)
FILE_PATH=""
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty' 2>/dev/null)
[ -z "$FILE_PATH" ] && FILE_PATH=$(echo "$INPUT" | jq -r '.. | objects | select(has("file_path")) | .file_path' 2>/dev/null | head -1)

[ -z "$FILE_PATH" ] && exit 0

# Ne cibler que les articles de blog et les fichiers de configuration
case "$FILE_PATH" in
  *source/_posts/*|*_config*.yml)
    echo "📸 Génération de la capture d'écran d'aperçu..."
    node "$PROJECT_DIR/.claude/hooks/screenshot-verify.js" "$FILE_PATH" 2>&1
    ;;
esac
```

`screenshot-verify.js` s'appuie sur Puppeteer pour prendre la capture d'écran et détecte puis démarre automatiquement `hexo server`. Comme le script est assez long, voici son déroulement principal :

1. Vérifier si `hexo server` tourne déjà (`curl localhost:4000`).
2. Sinon, exécuter `hexo clean && hexo server` pour le démarrer.
3. Ouvrir la page de l'article concerné avec Puppeteer et capturer toute la page.
4. Enregistrer la capture dans `.claude-output/screenshots/` et afficher le chemin dans la session.

**Points clés de conception** :

- **Filtrage par chemin** — déclenchement uniquement sur `source/_posts/*` et `_config*.yml` ; la modification d'autres fichiers ne lance pas de capture.
- **Gestion automatique de `hexo server`** — démarrage uniquement s'il ne tourne pas déjà, sans doublons.
- **Ajout de `.claude-output/` dans `.gitignore`** — les captures sont des artefacts temporaires de vérification qui ne doivent pas être versionnés.

---

## Cas n° 4 : vérification du build Hexo avant chaque commit

**Piège rencontré** : une simple erreur d'indentation YAML dans le Front Matter d'un article, et ce n'est qu'après le `push` que l'échec du build GitHub Actions apparaît. En ajoutant un `PreToolUse` hook qui exécute `hexo generate` avant chaque `git commit`, tout build défaillant bloque immédiatement le commit.

**Script du Hook** `~/.claude/hooks/pre-tool-use-bash-guard.sh` :

```bash
#!/bin/bash
# Hook PreToolUse : vérifie le build hexo avant git commit

INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // ""' 2>/dev/null)

# Intercepter uniquement git commit
echo "$COMMAND" | grep -q 'git commit' || exit 0

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"

# Exécuter hexo generate pour vérifier le build
cd "$PROJECT_DIR"
hexo generate > /dev/null 2>&1

if [ $? -ne 0 ]; then
    echo "Échec de hexo generate, vérifiez le format des articles avant de committer." >&2
    exit 2
fi

exit 0
```

**Points clés de conception** :

- **Interception ciblée sur `git commit`** — les commandes comme `git add` ou `git status` ne sont pas affectées.
- **Blocage immédiat en cas d'échec du build** — le script écrit sur `stderr` et retourne le code de sortie `2` pour bloquer le commit (selon le protocole `exit 2`, Claude lit `stderr` comme motif du blocage et ignore `stdout`).
- **Sortie silencieuse de `hexo generate`** — en cas de succès, rien n'est affiché afin de ne pas polluer le workflow.

---

## Récapitulatif de la configuration des quatre Hooks

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Agent",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.claude/hooks/pre_tool_use_agent_guard.py"
          }
        ]
      },
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "bash ~/.claude/hooks/pre-tool-use-bash-guard.sh"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "bash /chemin/du/projet/.claude/hooks/screenshot-hook.sh"
          }
        ]
      },
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "bash ~/.claude/hooks/clang-format.sh"
          }
        ]
      }
    ]
  }
}
```

| Hook | Moment | matcher | Rôle |
|------|--------|---------|------|
| Garde-fou Agent | `PreToolUse` | `Agent` | Empêcher d'utiliser `Agent` pour ce que les outils locaux font directement |
| Contrôle de build Hexo | `PreToolUse` | `Bash` | Vérifier le build avant `git commit` |
| Vérification par capture d'écran | `PostToolUse` | `Write\|Edit` | Capturer automatiquement un aperçu après modification d'un article |
| `clang-format` | `PostToolUse` | `Write\|Edit` | Formater automatiquement les fichiers C++ |

---

## En résumé

La valeur essentielle des Hooks consiste à **transformer chaque piège rencontré en ligne de défense automatisée**. Chaque hook répond à un problème bien réel : gaspillage de temps dû aux abus d'Agent, incohérences de style de code, mise en page cassée sur un article ou échec de build découvert trop tard. Plutôt que de tout vérifier à la main à chaque fois, autant laisser des scripts s'en charger automatiquement.

Trois règles à garder en tête lors de l'écriture d'un hook :

- **Intercepter avec précision** — plus le `matcher` et le filtrage par chemin sont précis, moins il y aura de faux positifs.
- **Échouer en silence** — une erreur interne du hook ne doit pas bloquer votre workflow normal (sauf si c'est précisément son rôle).
- **Fournir un retour clair** — en cas de blocage, expliquez explicitement pourquoi l'action est refusée et comment la corriger.

---

## Navigation dans la série

- Sommaire : [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Article précédent : [Créer votre propre barre d'état Claude Code : naissance d'un script Shell](/fr/2026/04/17/ai-tools/claude-code-custom-statusline/)
- Article suivant : [Comprendre le RAG en un article : les principes techniques derrière la « mémoire externe » de l'IA](/fr/2026/04/07/ai-tools/what-is-rag/)
- Pour aller plus loin : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
