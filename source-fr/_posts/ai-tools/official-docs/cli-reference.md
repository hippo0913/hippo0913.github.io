---
title: "Lecture approfondie de la doc officielle : Référence CLI"
date: 2026-03-04 23:00:00
updated: 2026-04-09 01:00:00
tags:
  - Claude Code
  - Skills et Plugins
categories: [Outils IA]
series: claude-code
series_index: 25
description: "Référence complète de l'outil en ligne de commande Claude Code : les 16 commandes, plus de 40 flags, ainsi que des retours terrain sur l'intégration CI/CD, le mode print et le contrôle des permissions d'outils."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/fr/cli-reference
---

> 💬 hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code.

---

## 1. De quoi s'agit-il ?

La CLI (Command Line Interface, interface en ligne de commande) est le point d'entrée central de Claude Code. Démarrer une conversation, exécuter une requête ponctuelle, intégrer l'outil dans des scripts CI/CD ou gérer l'authentification de votre compte : tout passe par elle.

Pour faire simple, la référence CLI est le « dictionnaire de commandes » de Claude Code. Taper `claude` puis Entrée pour discuter, c'est elle ; appeler `claude -p "query"` dans un script, c'est encore elle ; se connecter avec `claude auth login`, toujours elle. Cette lecture approfondie passe au crible les 16 commandes et plus de 40 flags de la documentation officielle pour vous permettre de trouver immédiatement la commande dont vous avez besoin.

<!-- more -->

---

## 2. Lecture approfondie de la documentation officielle

### 2.1 Vue d'ensemble des commandes principales

La documentation officielle propose 16 commandes couvrant la gestion des sessions, l'authentification, les plugins, le contrôle à distance, etc. :

| Commande | Description | Exemple |
| --- | --- | --- |
| `claude` | Démarre une session interactive | `claude` |
| `claude "query"` | Démarre une session interactive avec un prompt initial | `claude "explain this project"` |
| `claude -p "query"` | Exécute une requête non interactive puis quitte | `claude -p "explain this function"` |
| `cat file \| claude -p "query"` | Lit l'entrée depuis un pipe pour traiter le contenu d'un fichier | `cat logs.txt \| claude -p "explain"` |
| `claude -c` | Reprend la conversation la plus récente dans le répertoire courant | `claude -c` |
| `claude -c -p "query"` | Poursuit la conversation en mode SDK | `claude -c -p "Check for type errors"` |
| `claude -r "<session>" "query"` | Reprend une session par ID ou par nom | `claude -r "auth-refactor" "Finish this PR"` |
| `claude update` | Met à jour vers la dernière version | `claude update` |
| `claude auth login` | Connexion au compte. `--email` préremplit l'adresse e-mail, `--sso` force l'authentification SSO, `--console` passe par Anthropic Console avec facturation à l'usage API | `claude auth login --console` |
| `claude auth logout` | Déconnexion du compte | `claude auth logout` |
| `claude auth status` | Affiche l'état d'authentification (JSON) ; code de sortie 0 si connecté, 1 sinon | `claude auth status` |
| `claude agents` | Liste les subagents configurés | `claude agents` |
| `claude auto-mode defaults` | Affiche les règles intégrées du classifieur d'auto mode (JSON). Utilisez `claude auto-mode config` pour voir la configuration effective après application des settings | `claude auto-mode defaults > rules.json` |
| `claude mcp` | Configure les serveurs MCP | Voir la documentation MCP |
| `claude plugin` | Gère les plugins (alias `plugins`) | `claude plugin install xxx@marketplace` |
| `claude remote-control` | Lance un serveur de contrôle à distance pilotable depuis claude.ai | `claude remote-control --name "My Project"` |

**Les cinq façons les plus courantes de lancer Claude Code :**

```bash
# 1. Mode interactif direct
claude

# 2. Démarrer directement avec une question
claude "Aide-moi à analyser l'architecture du projet"

# 3. Mode non interactif, pour les scripts
claude -p "Liste tous les fichiers TypeScript"

# 4. Continuer la dernière conversation
claude -c

# 5. Reprendre une session spécifique par son nom
claude -r "auth-refactor" "Continuer le module d'authentification"
```

### 2.2 Mode Print (Print Mode)

`-p` / `--print` exécute la requête via le SDK puis quitte immédiatement. C'est le flag central du mode non interactif, idéal pour les scripts et les pipelines CI/CD :

```bash
# Sortie en texte brut
claude -p "Explique cette fonction"

# Sortie JSON, pratique pour le parsing avec jq
claude -p "Analyse la structure du code" --output-format json

# JSON en streaming, adapté au traitement en temps réel
claude -p "Génère le code" --output-format stream-json

# Limiter le nombre de tours pour éviter les dérives
claude -p --max-turns 5 "Refactorise ce module"

# Définir un plafond budgétaire (en dollars)
claude -p --max-budget-usd 2.00 "review this code"
```

**Comparatif des formats de sortie :**

| Format | Usage | Caractéristiques |
| --- | --- | --- |
| `text` | Affichage direct dans le terminal | Lisible par un humain |
| `json` | Analyse programmatique | Structuré, facilement exploitable avec `jq` |
| `stream-json` | Traitement en flux temps réel | Traité au fil de la génération, adapté aux sorties longues |
| `--json-schema` | Contraint la sortie selon un JSON Schema | Garantit une sortie strictement conforme au schéma (mode print uniquement) |

### 2.3 Flags de prompt système

Quatre flags permettent de contrôler le prompt système de Claude, répartis en deux catégories : « remplacement » et « ajout » :

| Flag | Comportement |
| --- | --- |
| `--system-prompt` | Remplace intégralement le prompt par défaut |
| `--system-prompt-file` | Charge un fichier qui remplace le prompt par défaut |
| `--append-system-prompt` | Ajoute du texte à la fin du prompt par défaut |
| `--append-system-prompt-file` | Charge depuis un fichier le contenu à ajouter |

**Règles clés :** ces quatre flags fonctionnent aussi bien en mode interactif qu'en mode non interactif. `--system-prompt` et `--system-prompt-file` sont mutuellement exclusifs ; les flags d'ajout peuvent en revanche être combinés avec un flag de remplacement. Dans la majorité des cas, l'ajout suffit — il préserve toutes les capacités intégrées de Claude Code. Ne recourez au remplacement que lorsque vous avez besoin d'un contrôle total sur le prompt système.

```bash
# Ajouter des règles personnalisées (recommandé)
claude --append-system-prompt "Always use TypeScript strict mode"

# Charger des règles supplémentaires depuis un fichier
claude --append-system-prompt-file ./coding-style.txt

# Remplacement complet (à utiliser avec prudence, supprime les fonctions intégrées)
claude --system-prompt "You are a Python expert"
```

### 2.4 Contrôle des permissions d'outils

`--allowedTools` et `--disallowedTools` permettent de contrôler finement les outils que Claude peut utiliser :

```bash
# Pré-autoriser les opérations git sans confirmation
claude --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read"

# Interdire la modification de fichiers (scénario de revue en lecture seule)
claude --disallowedTools "Edit" "Write"
```

Les noms d'outils prennent en charge la correspondance par motif : `"Bash(git log *)"` couvre toutes les commandes commençant par `git log`.

**Différence avec `--tools` :**

| Flag | Effet |
| --- | --- |
| `--allowedTools` | Pré-autorise des outils sans demande de confirmation, tout en laissant les autres outils utilisables |
| `--disallowedTools` | Retire les outils du contexte du modèle, les rendant totalement inutilisables |
| `--tools` | Restreint l'ensemble des outils disponibles : `""` désactive tout, `"default"` active tout |

### 2.5 Nouveaux flags utiles

L'équipe officielle a récemment ajouté toute une série de flags pratiques qui méritent une attention particulière :

| Flag | Description | Cas d'usage typique |
| --- | --- | --- |
| `--from-pr <PR>` | Reprend la session associée à une Pull Request GitHub | Retrouver le contexte lors d'une revue de PR |
| `--worktree`, `-w` | Démarre dans un git worktree isolé | Développement parallèle sans polluer la branche principale |
| `--fallback-model` | Bascule automatiquement vers un modèle de repli si le modèle par défaut est surchargé | Éviter un point de défaillance unique en CI |
| `--init` | Exécute les hooks d'initialisation puis ouvre le mode interactif | Première configuration d'un projet |
| `--init-only` | Exécute uniquement les hooks d'initialisation puis quitte | Phase de préparation en CI |
| `--maintenance` | Exécute les hooks de maintenance puis quitte | Tâches de nettoyage périodiques |
| `--session-id` | Spécifie l'UUID de la session | Suivi précis des sessions |
| `--mcp-config` | Charge la configuration MCP depuis un fichier JSON | Injection de serveurs MCP en CI |
| `--strict-mcp-config` | Utilise uniquement les serveurs MCP de `--mcp-config`, en ignorant les autres configurations | Environnement sécurisé et isolé |
| `--enable-auto-mode` | Débloque l'auto mode (nécessite un plan Team) | Exécution automatisée de tâches complexes |
| `--teammate-mode` | Définit le mode d'affichage d'une agent team | Collaboration multi-agents |
| `--plugin-dir` | Charge un plugin depuis un répertoire donné | Test d'un plugin développé en local |
| `--permission-prompt-tool` | Désigne un outil MCP pour traiter les demandes de permissions | Gestion des permissions en mode non interactif |
| `--no-session-persistence` | Désactive la persistance de session | Scénarios sensibles sans laisser de trace |
| `--bare` | Mode minimal : ignore hooks, skills, plugins, MCP, auto memory et CLAUDE.md, ne conserve que Bash et la lecture/écriture de fichiers, définit la variable d'environnement `CLAUDE_CODE_SIMPLE` | Appels rapides dans des scripts |
| `--effort` | Définit le niveau d'effort : `low`/`medium`/`high`/`max` | Contrôler la profondeur de réflexion |
| `--model` | Spécifie le modèle par alias (`sonnet`/`opus`) ou nom complet | Changer de modèle |
| `--agent` | Exécute un agent spécifique (remplace le réglage `agent` dans settings) | Agent personnalisé |
| `--agents` | Définit dynamiquement des subagents via JSON | Création temporaire de subagents |
| `--remote` | Crée une session Web distante sur claude.ai | Collaboration à distance |
| `--teleport` | Rapatrie une session Web de claude.ai vers le terminal local | Poursuite d'une session distante en local |
| `--fork-session` | Crée un nouvel ID de session lors d'une reprise (avec `--resume`/`--continue`) | Bifurquer une session |
| `--debug` | Active le mode débogage avec filtrage par catégorie (ex. `"api,mcp"`) | Diagnostic de pannes |
| `--debug-file <path>` | Écrit les journaux (logs) de débogage dans le fichier indiqué | Collecte de logs |
| `--chrome` / `--no-chrome` | Active ou désactive l'intégration au navigateur Chrome | Automatisation Web |
| `--json-schema` | Contraint le format de sortie à un JSON Schema (mode print uniquement) | Sortie structurée |
| `--tmux` | Crée une session tmux pour le worktree (à combiner avec `--worktree`) | Développement en parallèle |
| `--settings` | Charge un fichier ou une chaîne JSON de settings supplémentaires | Configuration temporaire |
| `--setting-sources` | Spécifie les sources de settings à charger (`user`/`project`/`local`) | Isolation de la configuration |
| `--input-format` | Spécifie le format d'entrée (`text`/`stream-json`), mode print uniquement | Intégration programmatique |
| `--include-hook-events` | Inclut les événements du cycle de vie des hooks dans la sortie en flux | Débogage de Hooks |
| `--disable-slash-commands` | Désactive l'ensemble des skills et commandes slash | Environnement minimaliste |
| `--permission-mode` | Démarre dans un mode de permissions précis (`default`/`acceptEdits`/`plan`/`auto`/`dontAsk`/`bypassPermissions`) | Contrôle fin des permissions |
| `--allow-dangerously-skip-permissions` | Ajoute `bypassPermissions` au cycle `Shift+Tab` sans l'activer par défaut | Assouplissement maîtrisé |
| `--betas` | Spécifie les en-têtes bêta des requêtes API (utilisateurs avec clé API uniquement) | Fonctionnalités expérimentales |
| `--channels` | Indique les canaux MCP à écouter pour les notifications (aperçu recherche) | Notifications de plugins |
| `--ide` | Se connecte automatiquement à l'IDE au démarrage | Intégration IDE |

**Exemple de développement isolé dans un worktree :**

```bash
# Démarrer dans un worktree isolé, sans affecter l'espace de travail courant
claude -w feature-auth

# Le worktree se trouve dans <repo>/.claude/worktrees/feature-auth
```

---

## 3. Retour d'expérience de hippo

> 💬 hippo : Voici les pièges que j'ai rencontrés en pratique :

### 3.1 Trois pièges en CI/CD

En intégrant Claude Code dans GitHub Actions, je me suis heurté à trois pièges classiques :

**Piège n° 1 : blocage en mode interactif.** Lancer directement `claude "query"` dans un script ouvre une session interactive ; la CI attend indéfiniment une réponse et finit en timeout.

**Piège n° 2 : demandes de permissions bloquantes.** À chaque action, l'outil affiche une invite de confirmation ; personne n'est là pour cliquer dans la CI, donc le job reste figé.

**Piège n° 3 : sortie difficile à parser.** Par défaut, la sortie est du texte brut destiné à un lecteur humain ; l'analyser avec `grep` dans un script est fragile et casse au moindre changement de formulation.

### 3.2 Mon modèle de commande adapté à la CI

Pour résoudre ces trois problèmes, j'utilise ce modèle dédié à la CI :

```bash
# Modèle dédié CI/CD
claude -p \
  --output-format json \
  --max-turns 3 \
  --max-budget-usd 5.00 \
  --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" \
  "Vérifier la qualité du code et produire un rapport JSON"
```

Explication ligne par ligne :
- `-p` : mode non interactif, quitte automatiquement à la fin sans jamais bloquer
- `--output-format json` : sortie JSON, prête à être analysée avec `jq`
- `--max-turns 3` : limite stricte à 3 tours pour éviter que l'IA ne s'emballe et ne gaspille des tokens
- `--max-budget-usd 5.00` : plafond budgétaire de 5 dollars en guise de garde-fou
- `--allowedTools` : pré-autorise les opérations en lecture seule pour éviter toute invite de confirmation

**Pour une isolation encore plus stricte, utilisez le mode bare :**

```bash
# bare mode : ignore hooks, skills, plugins, MCP, auto memory et CLAUDE.md, ne conserve que Bash et lecture/écriture de fichiers
claude --bare -p --max-turns 1 "Génère un commit message"
```

### 3.3 L'astuce `auth status` dans les scripts

Le code de sortie de `claude auth status` est idéal pour un contrôle préalable :

```bash
#!/bin/bash
# Vérifier l'état de connexion au début du script CI
if ! claude auth status --text; then
  echo "ERROR: Non connecté à Claude Code, veuillez configurer votre API Key"
  exit 1
fi

# Connexion valide, poursuite de l'exécution
claude -p "review this PR" --output-format json
```

### 3.4 Mes recommandations

1. **Réservez `--dangerously-skip-permissions` à Docker et à la CI.** Ne l'utilisez jamais en développement local : en cas de suppression accidentelle de fichiers, il n'y a pas de retour arrière. Si vous souhaitez simplement limiter les confirmations, la pré-autorisation via `--allowedTools` est bien plus sûre.
2. **Accélérez vos scripts avec `--bare`.** Les pipelines automatisés n'ont généralement besoin ni de hooks, ni de plugins, ni de MCP ; `--bare` évite de les charger et accélère sensiblement le démarrage.
3. **`--verbose` est redoutable pour déboguer.** En phase de mise au point, activez-le pour inspecter l'intégralité du raisonnement et des appels d'outils.
4. **Nommez vos sessions avec `-n`.** Prenez l'habitude de nommer vos travaux, par exemple `claude -n "feature-auth-work"`, afin de pouvoir reprendre exactement où vous en étiez avec `claude -r "feature-auth-work"`.

---

## 4. Questions fréquentes

**Q : Quelle est la différence entre `claude -c` et `claude --continue` ?**
R : Aucune : `-c` est simplement l'abréviation de `--continue`. Les deux chargent la conversation la plus récente dans le répertoire courant.

**Q : Comment obtenir une sortie structurée dans un script ?**
R : Utilisez `--output-format json` en combinaison avec `jq` :

```bash
claude -p "Analyse le code" --output-format json | jq '.result'
```

**Q : Entre `--dangerously-skip-permissions` et `--allowedTools`, lequel choisir ?**
R : Privilégiez toujours `--allowedTools`. Il ne pré-autorise que les outils explicitement listés et maintient la confirmation pour le reste. `--dangerously-skip-permissions` désactive toutes les vérifications de permissions et ne doit servir que dans un environnement totalement isolé (conteneur Docker, runner CI).

**Q : Comment injecter une configuration MCP en CI ?**
R : Spécifiez un fichier JSON avec `--mcp-config`, accompagné de `--strict-mcp-config` pour ignorer toute autre configuration MCP :

```bash
claude -p --mcp-config ./ci-mcp.json --strict-mcp-config "query"
```

**Q : Que faire si une surcharge du modèle fait échouer la CI ?**
R : Configurez un modèle de repli avec `--fallback-model` :

```bash
claude -p --fallback-model sonnet "review this code"
```

**Q : Quelles sont les limites du flag `--effort` ?**
R : Le niveau `max` est réservé au modèle Opus 4.6. Par ailleurs, ce flag ne s'applique qu'à la session en cours et n'est pas persisté.

**Q : Quels sont les prérequis de `--enable-auto-mode` ?**
R : Il nécessite un plan Team, Enterprise ou API, ainsi que l'utilisation d'un modèle Claude Sonnet 4.6 ou Opus 4.6.

**Q : À quoi servent `--remote` et `--teleport` ?**
R : `--remote` crée une session Web distante sur claude.ai, pratique pour la collaboration à distance. `--teleport` fait l'inverse : il rapatrie une session Web de claude.ai dans votre terminal local pour continuer le travail.

**Q : Comment garantir une sortie JSON structurée selon un schéma ?**
R : Utilisez `--json-schema` avec un JSON Schema afin d'imposer strictement le format attendu (en mode print uniquement) :

```bash
claude -p --json-schema '{"type":"object","properties":{"summary":{"type":"string"}}}' "Résume ce code"
```

---

## 5. Résumé

La CLI est le point d'entrée universel de Claude Code. Une fois ses commandes et flags clés maîtrisés, vous pouvez :
- gérer efficacement vos sessions (`-c` pour continuer, `-r` pour reprendre, `-n` pour nommer, `--fork-session` pour bifurquer) ;
- intégrer des scripts d'automatisation (`-p` mode print, `--bare` mode minimal, `--output-format json`, `--json-schema` pour une sortie structurée) ;
- contrôler finement les permissions (`--allowedTools` pour pré-autoriser, `--disallowedTools` pour interdire, `--permission-mode` pour choisir le mode de permissions) ;
- fiabiliser vos exécutions en CI (`--max-turns` pour limiter les tours, `--max-budget-usd` pour plafonner le budget, `--fallback-model` pour le repli, `--model` pour cibler un modèle) ;
- isoler vos environnements de développement (`-w` worktree, `--tmux` session tmux, `--strict-mcp-config`) ;
- collaborer à distance (`--remote` session distante, `--teleport` reprise en local, `--remote-control` contrôle à distance).

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Dépannage](/fr/2026/03/05/ai-tools/official-docs/troubleshooting/)
- Article suivant : [Lecture approfondie de la doc officielle : Étendre Claude Code](/fr/2026/03/03/ai-tools/official-docs/features-overview/)

---

*Article basé sur la lecture approfondie de [CLI Reference — Claude Code Docs](https://code.claude.com/docs/fr/cli-reference)*

*Dernière mise à jour : 2026-04-09*
