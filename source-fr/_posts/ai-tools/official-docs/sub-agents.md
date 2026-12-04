---
title: "Lecture approfondie de la doc officielle : Subagents (sous-agents)"
date: 2026-03-19 23:00:00
updated: 2026-04-09 01:45:00
tags:
  - Claude Code
  - Orchestration multi-agents
categories: [Outils IA]
series: claude-code
series_index: 11
description: "Les Subagents sont des assistants IA spécialisés qui s'exécutent dans leur propre fenêtre de contexte (context window), avec des permissions indépendantes et un accès ciblé aux outils. Cet article détaille le format de configuration, le contrôle des outils, les modes d'exécution au premier plan et en arrière-plan, les nouvelles fonctionnalités memory/skills/mcpServers ainsi que les modèles d'utilisation courants."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/fr/sub-agents
---

> 💬 hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code.

---

## 1. De quoi s'agit-il ?

Les **Subagents (sous-agents)** sont des assistants IA spécialisés qui s'exécutent de manière isolée dans leur propre `context window` (fenêtre de contexte). On peut les envisager comme une « équipe d'experts » : la conversation principale joue le rôle de chef de projet, tandis que chaque Subagent agit en spécialiste de son domaine, travaille dans son propre espace isolé après avoir reçu sa mission, puis renvoie un résumé des résultats.

Caractéristique essentielle : chaque Subagent possède son propre prompt système, un accès spécifique aux outils et un contrôle de permissions indépendant. Claude s'appuie sur le champ `description` que vous définissez pour décider automatiquement à quel moment déléguer une tâche, et à quel Subagent la confier.

**Pourquoi utiliser un Subagent plutôt que de tout faire dans la conversation principale ?**

- **Préserver le contexte** : l'exploration d'une base de code ou l'exécution de tests génèrent un grand volume de sorties intermédiaires ; les isoler dans une fenêtre de contexte dédiée évite de polluer la conversation principale.
- **Imposer des garde-fous stricts** : limiter les outils disponibles via `tools` et `disallowedTools`, par exemple en n'accordant qu'un accès en lecture seule à un relecteur de code.
- **Réutiliser entre projets** : les Subagents de niveau utilisateur placés dans `~/.claude/agents/` s'appliquent à tous vos projets.
- **Spécialiser le comportement** : rédiger un prompt système taillé pour un domaine précis, comme un data scientist ou un analyste de bases de données.
- **Maîtriser les coûts** : router certaines tâches vers un modèle plus économique (tel que Haiku) grâce au champ `model`.

**Aperçu des Subagents intégrés :**

| Agent | Modèle | Restrictions d'outils | Usage |
|-------|--------|-----------------------|-------|
| **Explore** | Haiku | Lecture seule (`Write`/`Edit` refusés) | Exploration rapide en lecture seule de la base de code, avec trois niveaux de profondeur : `quick`, `medium`, `very thorough` |
| **Plan** | Hérité de la conversation parente | Lecture seule (`Write`/`Edit` refusés) | Invoqué automatiquement en mode Plan pour rassembler le contexte nécessaire à la planification |
| **General-purpose** | Hérité de la conversation parente | Tous | Traitement de tâches complexes en plusieurs étapes |
| **statusline-setup** | Sonnet | Lors de l'exécution de `/statusline` | Configuration de la barre d'état |
| **Claude Code Guide** | Haiku | Lors de questions sur les fonctionnalités de Claude Code | Répondre aux questions sur les fonctionnalités de Claude Code |

<!-- more -->

---

## 2. Lecture approfondie du guide officiel

### 2.1 Démarrage rapide : la commande `/agents`

Claude Code propose une commande interactive dédiée, `/agents`, qui permet de :

- Consulter tous les Subagents disponibles (intégrés, utilisateur, projet, plugin)
- Créer un nouveau Subagent de manière guidée ou laisser Claude le générer automatiquement
- Modifier la configuration et l'accès aux outils d'un Subagent existant
- Supprimer un Subagent personnalisé
- Visualiser les règles de priorité et de surcharge entre Subagents portant le même nom

Vous pouvez également exécuter la commande non interactive `claude agents` en ligne de commande pour lister tous les Subagents, regroupés par source avec indication des surcharges de priorité. C'est la méthode officiellement recommandée pour créer et administrer vos Subagents.

### 2.2 Format des fichiers de configuration et contrôle des outils

#### Format de fichier

Chaque Subagent est défini par un fichier Markdown comportant un frontmatter YAML : le frontmatter contient la configuration, et le corps du fichier définit le prompt système :

```yaml
---
name: code-reviewer
description: Expert code review specialist. Proactively reviews code for quality, security, and maintainability. Use immediately after writing or modifying code.
tools: Read, Grep, Glob, Bash
model: inherit
memory: project
---

You are a senior code reviewer ensuring high standards.
As you review code, update your agent memory with patterns,
conventions, and recurring issues you discover.
```

Seuls `name` et `description` sont obligatoires ; tous les autres champs sont facultatifs. L'emplacement du fichier détermine sa portée et sa priorité :

| Emplacement | Portée | Priorité | Description |
|-------------|--------|----------|-------------|
| Managed settings | Organisation | 1 (la plus élevée) | Déployé par les administrateurs de l'organisation via les managed settings |
| Option CLI `--agents` | Session en cours | 2 | Format JSON, transmis au démarrage |
| Projet `.claude/agents/` | Projet en cours | 3 | Recommandé sous gestion de versions pour le partage en équipe |
| Utilisateur `~/.claude/agents/` | Tous les projets | 4 | Configuration personnelle, active sur l'ensemble des projets |
| Répertoire `agents/` d'un plugin | Projets où le plugin est activé | 5 (la plus faible) | Installé avec le plugin |

#### Trois mécanismes de contrôle des outils

L'accès aux outils d'un Subagent peut être encadré par trois moyens, combinables entre eux :

**1. `tools` (liste d'autorisation)** — n'accorder que les outils strictement nécessaires :

```yaml
---
name: safe-researcher
description: Agent de recherche en lecture seule
tools: Read, Grep, Glob, Bash
---
```

Avec cette configuration, le Subagent dispose uniquement de `Read`, `Grep`, `Glob` et `Bash` ; il lui est impossible de modifier ou d'écrire des fichiers.

**2. `disallowedTools` (liste d'exclusion)** — hériter de tous les outils en excluant seulement quelques-uns :

```yaml
---
name: no-writes
description: Hérite de tous les outils, sauf l'écriture de fichiers
disallowedTools: Write, Edit
---
```

**3. Hooks `PreToolUse` (règles conditionnelles)** — le niveau de contrôle le plus fin, évalué dynamiquement selon des conditions :

```yaml
---
name: db-reader
description: Execute read-only database queries
tools: Bash
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/validate-readonly-query.sh"
---

You are a database analyst with read-only access.
```

Ici, même si l'outil `Bash` est accordé, un script Hook valide chaque commande afin de n'autoriser que les requêtes `SELECT`, offrant une granularité bien plus fine qu'une simple restriction au niveau de l'outil.

Lorsque `tools` et `disallowedTools` sont définis conjointement, l'ordre de résolution consiste d'abord à retirer les outils listés dans `disallowedTools`, puis à résoudre `tools` à partir de l'ensemble restant.

#### Champs de configuration avancés

| Champ | Obligatoire | Description |
|-------|-------------|-------------|
| `name` | Oui | Identifiant unique en lettres minuscules et tirets |
| `description` | Oui | Description en langage naturel indiquant quand Claude doit déléguer ; il est conseillé d'utiliser `"Use proactively"` pour préciser le moment de déclenchement |
| `tools` | Non | Liste d'autorisation ; prend en charge la syntaxe `Agent(agent_type)` pour restreindre les types de sous-agents pouvant être lancés |
| `disallowedTools` | Non | Liste d'exclusion ; lorsqu'elle est combinée avec `tools`, `disallowedTools` est appliquée avant la résolution de `tools` |
| `model` | Non | Choix du modèle : `sonnet`/`opus`/`haiku`/ID complet de modèle/`inherit` (`inherit` par défaut) |
| `memory` | Non | Portée de la mémoire persistante : `user`/`project`/`local` ; une fois activée, charge automatiquement les 200 premières lignes de `MEMORY.md` |
| `skills` | Non | Injecte le contenu complet des Skills au démarrage (un Subagent n'hérite pas des Skills de la conversation parente et doit les lister explicitement) |
| `mcpServers` | Non | Liste des serveurs MCP, acceptant une définition en ligne (limitée au Subagent) ou une référence par nom (partage de la connexion parente) |
| `permissionMode` | Non | Mode de permissions : `default`/`acceptEdits`/`auto`/`dontAsk`/`bypassPermissions`/`plan` |
| `maxTurns` | Non | Nombre maximal de tours d'agent avant l'arrêt du Subagent |
| `effort` | Non | Niveau d'effort : `low`/`medium`/`high`/`max` (`max` uniquement pris en charge par Opus 4.6) |
| `isolation` | Non | Défini sur `worktree` pour exécuter le Subagent dans un git worktree temporaire, nettoyé automatiquement s'il n'y a aucune modification |
| `background` | Non | Défini sur `true` pour toujours exécuter le Subagent en arrière-plan |
| `initialPrompt` | Non | Premier tour utilisateur soumis automatiquement lorsque le Subagent tourne comme agent de session principale (`--agent`) |
| `color` | Non | Couleur d'affichage dans la liste des tâches et les transcriptions : `red`/`blue`/`green`/`yellow`/`purple`/`orange`/`pink`/`cyan` |
| `hooks` | Non | Hooks de cycle de vie propres à ce Subagent (`PreToolUse`/`PostToolUse`/`Stop`) |

**Chaîne de priorité à 4 niveaux pour la résolution de `model`** : variable d'environnement `CLAUDE_CODE_SUBAGENT_MODEL` > paramètre `model` passé à chaque appel > champ `model` du frontmatter > modèle de la conversation principale.

**Règles de priorité pour `permissionMode`** : si la session parente utilise `bypassPermissions`, le Subagent ne peut pas le surcharger ; si la session parente fonctionne en mode `auto`, le Subagent hérite du mode `auto` et son champ `permissionMode` est ignoré — le classificateur évalue alors les appels d'outils du Subagent selon les mêmes règles `block`/`allow` que la session parente.

**Les trois portées de `memory` :**

| Niveau | Emplacement de stockage | Caractéristiques |
|--------|-------------------------|------------------|
| `user` | `~/.claude/agent-memory/<name>/` | Global, partagé entre tous les projets |
| `project` | `.claude/agent-memory/<name>/` | Versionnable avec git, partagé au sein de l'équipe |
| `local` | `.claude/agent-memory-local/<name>/` | Non commité dans git, réservé à un usage local personnel |

Une fois `memory` activée, le Subagent reçoit automatiquement les outils `Read`/`Write`/`Edit`, charge automatiquement les 200 premières lignes ou les 25 Ko de `MEMORY.md` (selon la limite atteinte en premier) dans son contexte, et reçoit des instructions l'invitant à réorganiser `MEMORY.md` lorsque cette limite est dépassée. Cela permet au Subagent de capitaliser des connaissances au fil des sessions. La documentation officielle recommande la portée `project` par défaut afin de faciliter le partage via la gestion de versions.

**Les deux formes de `mcpServers` :**

```yaml
# Définition en ligne : limitée à ce subagent, connectée au démarrage, déconnectée à la fin
mcpServers:
  - playwright:
      type: stdio
      command: npx
      args: ["-y", "@playwright/mcp@latest"]

# Référence par chaîne : partage les connexions MCP déjà actives de la session parente
mcpServers:
  - github
```

La définition en ligne convient aux services MCP dont seul un Subagent précis a besoin, évitant ainsi d'encombrer le contexte de la conversation principale ; la référence par chaîne de caractères permet de réutiliser une connexion MCP déjà établie par la session parente.

### 2.3 Modes d'invocation, exécution et cas d'usage courants

#### Trois façons d'invoquer un Subagent

**1. Langage naturel (Claude décide s'il délègue)** : mentionnez le Subagent dans votre prompt ; Claude s'appuie sur le champ `description` pour décider si une délégation s'impose.

```text
Use the test-runner subagent to fix failing tests
```

**2. Mention `@` (exécution garantie)** : saisissez `@` puis sélectionnez le Subagent dans l'autocomplétion pour garantir l'exécution de ce Subagent précis.

```text
@"code-reviewer (agent)" look at the auth changes
```

Vous pouvez aussi saisir manuellement `@agent-<name>` pour un Subagent local, ou `@agent-<plugin-name>:<agent-name>` pour un Subagent fourni par un plugin. Dans l'autocomplétion, les Subagents de plugins apparaissent sous la forme `<plugin-name>:<agent-name>`.

**3. Option `--agent` (remplacement sur toute la session)** : le prompt système du Subagent remplace entièrement le prompt système par défaut de Claude Code, et toute la session s'exécute dans le contexte de ce Subagent.

```bash
claude --agent code-reviewer
```

Il est également possible de le définir par défaut dans `.claude/settings.json` :

```json
{
  "agent": "code-reviewer"
}
```

#### Premier plan vs arrière-plan

| Caractéristique | Subagent au premier plan | Subagent en arrière-plan |
|-----------------|--------------------------|--------------------------|
| Mode d'exécution | Bloque la conversation principale jusqu'à la fin | S'exécute en parallèle sans bloquer la conversation principale |
| Interaction de permissions | Les demandes de permission et questions de clarification vous sont transmises | Hérite des permissions pré-approuvées et refuse automatiquement toute opération non pré-approuvée |
| Questions de clarification | Peut interagir avec vous | L'appel d'outil échoue mais le Subagent poursuit son exécution |
| Déclenchement | Comportement par défaut, ou demande explicite `"run in foreground"` | Demande `"run in background"`, ou `background: true` dans le frontmatter |
| Bascule | Appuyez sur `Ctrl+B` en cours d'exécution pour le basculer en arrière-plan | — |

Pour désactiver les tâches en arrière-plan :

```bash
export CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1
```

#### Modèles d'utilisation courants

**1. Isoler les opérations très verbeuses** : faire tourner la suite de tests dans un contexte dédié afin de ne renvoyer qu'un résumé à la conversation principale, sans saturer celle-ci avec des milliers de lignes de journaux.

**2. Recherche en parallèle** : lancer simultanément plusieurs Subagents pour explorer différents modules d'une base de code de manière indépendante, puis synthétiser leurs constats.

**3. Chaîner des Subagents** : utiliser un Subagent coordinateur qui orchestre séquentiellement plusieurs Subagents spécialisés pour mener un workflow en plusieurs étapes :

```yaml
---
name: coordinator
description: Coordinates work across specialized agents
tools: Agent(worker, researcher), Read, Bash
---
```

Ici, la syntaxe `Agent(worker, researcher)` limite `coordinator` au lancement des seuls sous-agents `worker` et `researcher`. Indiquer `Agent` sans parenthèses autorise la création de n'importe quel type de sous-agent. Si `Agent` est totalement omis de `tools`, l'agent ne peut lancer aucun sous-agent. Attention : cette restriction ne s'applique qu'aux agents exécutés comme fil principal via `claude --agent` ; un Subagent ne pouvant pas lui-même engendrer d'autres sous-agents, `Agent(agent_type)` est sans effet dans la définition d'un Subagent.

#### Configuration des Hooks

Les Hooks associés aux Subagents existent à deux niveaux :

**Dans le frontmatter** (limités à ce Subagent uniquement) :

| Événement | Moment de déclenchement |
|-----------|-------------------------|
| `PreToolUse` | Avant que le Subagent n'appelle un outil |
| `PostToolUse` | Après que le Subagent a appelé un outil |
| `Stop` | À la fin de l'exécution du Subagent (converti automatiquement en `SubagentStop`) |

**Dans `settings.json` au niveau projet** (portée globale) :

| Événement | Matcher | Moment de déclenchement |
|-----------|---------|-------------------------|
| `SubagentStart` | Nom du type d'agent | Lorsqu'un Subagent démarre |
| `SubagentStop` | Nom du type d'agent | Lorsqu'un Subagent se termine |

```json
{
  "hooks": {
    "SubagentStart": [
      {
        "matcher": "db-agent",
        "hooks": [
          { "type": "command", "command": "./scripts/setup-db-connection.sh" }
        ]
      }
    ]
  }
}
```

Pour désactiver un Subagent précis, utilisez `permissions.deny` avec `Agent(name)` dans `settings.json`, ou passez l'option CLI dédiée :

```json
{
  "permissions": {
    "deny": ["Agent(Explore)", "Agent(my-custom-agent)"]
  }
}
```

```bash
claude --disallowedTools "Agent(Explore)"
```

#### Différences avec les Skills et `/btw`

| Mécanisme | Contexte d'exécution | Accès aux outils | Cas d'usage |
|-----------|----------------------|------------------|-------------|
| **Subagent** | Fenêtre de contexte isolée | Limitable | Gros volumes de sortie, restriction d'outils, maîtrise des coûts |
| **Skills** | Contexte de la conversation principale | Hérité de la conversation principale | Prompts réutilisables exécutés dans le contexte principal |
| **/btw** | Consultation du contexte existant | Aucun accès aux outils | Consultation rapide de l'historique sans lancer de nouvelle action |

Un Subagent n'hérite pas des Skills de la conversation parente ; ils doivent être listés explicitement dans son frontmatter.

#### Reprise d'un Subagent

Chaque exécution crée par défaut une nouvelle instance avec un contexte vierge. Pour poursuivre le travail d'un Subagent existant plutôt que de repartir de zéro, vous pouvez demander à Claude de le reprendre. Le Subagent repris conserve l'intégralité de son historique de conversation et continue exactement là où il s'était arrêté.

Une fois qu'un Subagent termine sa tâche, Claude reçoit son `agent ID`. Via l'outil `SendMessage` (nécessitant la variable d'environnement `CLAUDE_CODE_SUBAGENT_MODEL` et l'activation des agent teams), il suffit de passer cet `agent ID` dans le champ `to` pour le relancer. Un Subagent arrêté qui reçoit un `SendMessage` redémarre automatiquement en arrière-plan, sans nécessiter un nouvel appel à `Agent`.

La transcription (`transcript`) est persistée indépendamment de la conversation principale : la compression de la conversation principale n'affecte pas le Subagent ; après un redémarrage de session, il reste possible de continuer en reprenant la même session ; la durée de conservation avant nettoyage automatique est régie par `cleanupPeriodDays` (30 jours par défaut). Chemin des fichiers de transcription : `~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl`.

La compression automatique se déclenche par défaut autour de 95 % de capacité. La variable d'environnement `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` permet de définir un seuil plus bas (par exemple `50`) pour l'anticiper. Les événements de compression sont enregistrés dans le fichier de transcription, où le champ `preTokens` indique le nombre de tokens consommés avant la compression.

### 2.4 Analyse détaillée des exemples officiels

#### Relecteur de code : lecture seule + sortie structurée

```yaml
---
name: code-reviewer
description: Expert code review specialist. Proactively reviews code for quality, security, and maintainability. Use immediately after writing or modifying code.
tools: Read, Grep, Glob, Bash
model: inherit
memory: project
---

You are a senior code reviewer ensuring high standards.
As you review code, update your agent memory with patterns,
conventions, and recurring issues you discover.

When invoked:
1. Run git diff to see recent changes
2. Focus on modified files
3. Begin review immediately

Provide feedback organized by priority:
- Critical issues (must fix)
- Warnings (should fix)
- Suggestions (consider improving)
```

Cet exemple illustre plusieurs bonnes pratiques : `tools` ne donne accès qu'aux outils de lecture (`Read`/`Grep`/`Glob`/`Bash`), sans `Edit` ni `Write`, si bien que l'agent peut inspecter sans jamais modifier le code ; `memory: project` lui permet d'accumuler progressivement les patterns et conventions du dépôt au fil des revues ; enfin, la sortie hiérarchisée en trois niveaux (`Critical`, `Warnings`, `Suggestions`) garantit des retours clairs et exploitables.

#### Débogueur : droit de modification + workflow complet

```yaml
---
name: debugger
description: Debugging specialist for errors, test failures, and unexpected behavior. Use proactively when encountering any issues.
tools: Read, Edit, Bash, Grep, Glob
---

You are an expert debugger specializing in root cause analysis.

When invoked:
1. Capture error message and stack trace
2. Identify reproduction steps
3. Isolate the failure location
4. Implement minimal fix
5. Verify solution works

Focus on fixing the underlying issue, not the symptoms.
```

Par rapport à `code-reviewer`, `debugger` ajoute l'outil `Edit` afin de pouvoir modifier le code pour corriger les bugs. Son workflow couvre également l'ensemble du cycle : diagnostic → localisation → correction → vérification.

#### Data scientist : spécialisation métier + routage de modèle

```yaml
---
name: data-scientist
description: Data analysis expert for SQL queries, BigQuery operations, and data insights. Use proactively for data analysis tasks and queries.
tools: Bash, Read, Write
model: sonnet
---

You are a data scientist specializing in SQL and BigQuery analysis.

When invoked:
1. Understand the data analysis requirement
2. Write efficient SQL queries
3. Use BigQuery command line tools (bq) when appropriate
4. Analyze and summarize results
5. Present findings clearly
```

Ici, `model: sonnet` dirige la tâche vers le modèle Sonnet, un choix pertinent pour maîtriser les coûts sur des travaux d'analyse de données qui ne requièrent pas le niveau de raisonnement maximal. La description mise à jour par la documentation officielle est plus précise : elle cible explicitement SQL et BigQuery en mettant l'accent sur l'efficacité des requêtes et la maîtrise des coûts.

#### Validateur de requêtes SQL : contrôle conditionnel par Hook

```yaml
---
name: db-reader
description: Execute read-only database queries
tools: Bash
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/validate-readonly-query.sh"
---

You are a database analyst with read-only access.
Execute SELECT queries to answer questions about the data.
```

Script de validation `validate-readonly-query.sh` :

```bash
#!/bin/bash
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

if [ -z "$COMMAND" ]; then
  exit 0
fi

if echo "$COMMAND" | grep -iE '\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE)\b' > /dev/null; then
  echo "Blocked: Write operations not allowed. Use SELECT queries only." >&2
  exit 2
fi

exit 0
```

Cet exemple va bien plus loin qu'une simple restriction dans `tools` : même si `Bash` est autorisé, le Hook `PreToolUse` inspecte le contenu de chaque commande avant exécution afin de n'autoriser que les requêtes `SELECT`. Ce filtrage conditionnel dépasse ce que permettent `tools`/`disallowedTools` : ces derniers déterminent seulement « si l'agent peut utiliser Bash », tandis que le Hook contrôle « ce qu'il a le droit d'exécuter dans Bash ».

---

## 3. Retour d'expérience de hippo

> 💬 hippo : Voici les pièges rencontrés et les enseignements tirés de mon utilisation quotidienne :

### La responsabilité unique avant tout

À mes débuts avec les Subagents, j'avais configuré plusieurs profils « touche-à-tout » censés à la fois relire le code, lancer les tests et rédiger la documentation. Résultat : Claude hésitait souvent sur l'agent à choisir, les déclenchements devenaient erratiques et la qualité des réponses manquait de constance.

J'ai fini par les découper selon le principe de responsabilité unique : `test-runner` (uniquement les tests), `changelog-writer` (uniquement la mise à jour du changelog) et `code-reviewer` (uniquement la revue de code). Le point décisif consiste à indiquer clairement le moment de déclenchement dans `description`, par exemple avec une formulation comme `"Use proactively after code changes"`, afin que Claude prenne de bien meilleures décisions de délégation.

### Accumuler des connaissances entre les sessions avec `memory`

En ajoutant `memory: project` à `code-reviewer`, celui-ci consigne à chaque revue les patterns de la base de code, les conventions d'équipe et les problèmes récurrents dans `MEMORY.md`. Après quelques itérations, la pertinence des revues progresse nettement, car l'agent a littéralement « mémorisé » le style et les anti-patterns propres au projet.

Cette fonctionnalité brille particulièrement pour les Subagents appelés de manière répétée et dont la valeur augmente avec la connaissance métier accumulée. En revanche, pour une tâche ponctuelle comme `changelog-writer`, `memory` n'est pas nécessaire.

### Stratégie de choix : conversation principale vs Subagent vs Skill

| Scénario | Choix | Raison |
|----------|-------|--------|
| Corriger rapidement un bug | Conversation principale | Allers-retours fréquents, besoin de partager le contexte |
| Exécuter la suite complète de tests | Subagent | Volume de sortie important, seul le résumé importe |
| Checklist de revue réutilisable | Skill | Exécuté dans le contexte principal, avec partage des outils et du contexte |
| Revenir rapidement sur un échange précédent | `/btw` | Aucun outil requis, simple consultation de l'historique |

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Référence des Hooks](/fr/2026/03/27/ai-tools/official-docs/hooks/)
- Article suivant : [Lecture approfondie de la doc officielle : Connecter Claude Code à des outils via MCP](/fr/2026/03/18/ai-tools/official-docs/mcp/)

---

*Article basé sur la lecture approfondie de [Subagents - Claude Code Docs](https://code.claude.com/docs/fr/sub-agents)*

*Dernière mise à jour : 2026-04-09*
