---
title: "Lecture approfondie de la doc officielle : Référence des Hooks"
date: 2026-03-27 11:00:00
updated: 2026-04-08 10:00:00
tags:
  - Claude Code
  - Hooks et automatisation
categories: [Outils IA]
series: claude-code
series_index: 10
description: "Les Hooks sont les gardiens de Claude Code : ils déclenchent automatiquement les commandes shell que vous définissez à des moments clés (avant ou après l'exécution d'un outil, au démarrage ou à l'arrêt d'une session) pour sécuriser les opérations, automatiser les vérifications et envoyer des notifications."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/fr/hooks
---

> 💬 hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code. Les Hooks sont la fonctionnalité que j'utilise le plus — et celle sur laquelle j'ai aussi rencontré le plus de pièges — car ils vous donnent un contrôle déterministe sur Claude Code.

---

## 1. De quoi s'agit-il ?

Les Hooks constituent le **mécanisme de garde-fou automatique piloté par événements** de Claude Code. On peut les voir comme la « version IA » des Git Hooks : à des moments clés (exécution d'un outil, soumission d'un prompt, fin de session, etc.), Claude Code déclenche automatiquement les commandes shell, requêtes HTTP ou prompts LLM que vous avez préconfigurés.

La différence fondamentale entre les Hooks et les Skills réside dans le **déterminisme** :
- Les **Skills** sont probabilistes : Claude décide lui-même de les invoquer ou non, et peut les oublier.
- Les **Hooks** sont déterministes : dès qu'un événement se produit et que le matcher correspond, ils s'exécutent **dans 100 % des cas**, sans possibilité de contournement.

Les capacités des Hooks couvrent l'ensemble du cycle de vie de Claude Code :
- **Interception ou autorisation avant l'exécution d'un outil** : bloquer des commandes dangereuses, approuver automatiquement certaines permissions.
- **Journalisation et vérification après l'exécution d'un outil** : lancer des tests, effectuer des captures d'écran de contrôle, auditer les journaux.
- **Callbacks de cycle de vie de session** : injecter du contexte au démarrage, envoyer une notification à la fin, sauvegarder l'état avant la compaction.

<!-- more -->

---

## 2. Lecture approfondie de la documentation officielle

### 2.1 Emplacement et structure de la configuration

Les Hooks se définissent dans des fichiers de configuration JSON. La configuration suit trois niveaux d'imbrication : **choisir le type d'événement** -> **filtrer avec un matcher** -> **définir les gestionnaires (handlers)**.

**L'emplacement du fichier de configuration détermine sa portée :**

| Emplacement | Portée | Partageable |
|-------------|--------|-------------|
| `~/.claude/settings.json` | Tous vos projets | Non, local uniquement |
| `.claude/settings.json` | Projet unique | Oui, versionnable dans le dépôt |
| `.claude/settings.local.json` | Projet unique | Non, ignoré par Git |
| Paramètres de stratégie gérée (managed policy) | Organisation entière | Oui, contrôlé par l'administrateur |
| Plugin `hooks/hooks.json` | Lorsque le plugin est activé | Oui, fourni avec le plugin |
| Frontmatter d'un Skill ou d'un agent | Lorsque le composant est actif | Oui, défini dans le fichier du composant |

Voici un exemple complet de configuration de Hooks dans `settings.json` :

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh",
            "timeout": 30
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/notify.sh"
          }
        ]
      }
    ]
  }
}
```

**Description des paramètres de configuration :**

Champs communs (disponibles pour tous les types de Hook) :

| Champ | Type | Requis | Description |
|-------|------|--------|-------------|
| `type` | string | Oui | Type de gestionnaire : `command`, `http`, `prompt`, `agent` |
| `if` | string | Non | Filtrage avec la syntaxe des règles de permission, par exemple `"Bash(git *)"` pour ne cibler que les commandes git. Valable uniquement pour les événements d'outils |
| `matcher` | string | Non | Expression régulière filtrant le déclenchement. `"*"` ou chaîne vide correspond à tout |
| `timeout` | number | Non | Délai d'expiration en secondes. Par défaut : 600 pour `command`, 30 pour `prompt`, 60 pour `agent` |
| `statusMessage` | string | Non | Message de chargement personnalisé affiché pendant l'exécution du Hook |
| `once` | boolean | Non | Si `true`, ne s'exécute qu'une seule fois par session (Skills uniquement) |

Champs spécifiques aux Hooks de type commande :

| Champ | Type | Requis | Description |
|-------|------|--------|-------------|
| `command` | string | Oui | Commande shell à exécuter |
| `async` | boolean | Non | Si `true`, s'exécute en arrière-plan sans bloquer |
| `shell` | string | Non | Shell à utiliser : `"bash"` (par défaut) ou `"powershell"` |

**Règles de correspondance du `matcher` :** le `matcher` est une chaîne contenant une expression régulière. `"Bash"` correspond exactement à l'outil Bash, `"Edit|Write"` cible l'édition ou l'écriture, `"mcp__.*"` correspond à tous les outils MCP, et `"*"` ou une valeur vide correspond à tout.

La cible évaluée par `matcher` varie selon le type d'événement :

| Type d'événement | Élément évalué par `matcher` |
|------------------|------------------------------|
| PreToolUse / PostToolUse / PostToolUseFailure | Nom de l'outil (ex. `Bash`, `Edit`, `mcp__memory__create_entities`) |
| PermissionRequest / PermissionDenied | Nom de l'outil |
| SubagentStart / SubagentStop | Nom du type d'agent (ex. `Explore`, nom d'agent personnalisé) |
| Notification | Type de notification (ex. `permission_prompt`, `idle_prompt`) |
| PreCompact / PostCompact | Mode de déclenchement (`manual` ou `auto`) |
| SessionStart | Motif de démarrage (`startup`, `resume`, `clear`, `compact`) |
| SessionEnd | Motif de fin (`clear`, `resume`, `logout`, etc.) |
| ConfigChange | Source de configuration (`user_settings`, `project_settings`, etc.) |
| FileChanged | Nom de fichier (ex. `.envrc`) |
| StopFailure | Type d'erreur |
| Stop / UserPromptSubmit / TaskCreated / TaskCompleted / TeammateIdle / WorktreeCreate / WorktreeRemove | `matcher` non pris en charge |

Utilisez la variable d'environnement `$CLAUDE_PROJECT_DIR` pour référencer les scripts situés à la racine du projet : le chemin restera valide quel que soit le répertoire de travail courant.

### 2.2 Détail des événements de Hook

Claude Code prend en charge **26 événements de Hook**, couvrant l'intégralité du cycle de vie du démarrage jusqu'à la fin de session. Les voici classés dans l'ordre du cycle de vie :

| Événement | Moment de déclenchement | Cible du `matcher` | Bloquant | Usages typiques |
|-----------|-------------------------|--------------------|----------|-----------------|
| `SessionStart` | Démarrage ou reprise d'une session | startup/resume/clear/compact | Non | Injecter du contexte, définir des variables d'environnement |
| `InstructionsLoaded` | Chargement de `CLAUDE.md` ou des fichiers de règles | session_start/nested_traversal, etc. | Non | Journaux d'audit, suivi de conformité |
| `UserPromptSubmit` | Avant la soumission du prompt utilisateur | `matcher` non pris en charge | Oui | Injecter du contexte, filtrer les termes sensibles |
| `PreToolUse` | Avant l'exécution d'un outil | Nom de l'outil | Oui | Intercepter les commandes dangereuses, approbation automatique |
| `PermissionRequest` | À l'ouverture de la boîte de dialogue de permission | Nom de l'outil | Oui | Approuver ou refuser automatiquement les permissions |
| `PermissionDenied` | Lorsqu'un outil est refusé en mode `auto` | Nom de l'outil | Non (`retry` possible) | Relancer un appel d'outil refusé |
| `PostToolUse` | Après l'exécution réussie d'un outil | Nom de l'outil | Non (retour possible) | Lancer des tests, journaliser les opérations |
| `PostToolUseFailure` | Après l'échec d'exécution d'un outil | Nom de l'outil | Non (retour possible) | Alertes d'erreur, retour correctif |
| `Notification` | Lorsque l'attention de l'utilisateur est requise | permission_prompt/idle_prompt, etc. | Non | Envoyer des notifications bureau ou Feishu |
| `SubagentStart` | Au démarrage d'un Subagent | Nom du type d'agent | Non | Injecter du contexte dans le Subagent |
| `SubagentStop` | À la fin d'un Subagent | Nom du type d'agent | Oui | Vérification de complétude d'une sous-tâche |
| `TaskCreated` | Lors de la création d'une tâche via `TaskCreate` | `matcher` non pris en charge | Oui | Imposer des conventions de nommage |
| `TaskCompleted` | Lorsqu'une tâche est marquée comme terminée | `matcher` non pris en charge | Oui | Exiger la réussite des tests avant clôture |
| `Stop` | Lorsque l'agent principal termine son tour | `matcher` non pris en charge | Oui | Notification de fin de tâche, contrôle qualité |
| `StopFailure` | Fin de tour provoquée par une erreur API | Type d'erreur | Non (sortie ignorée) | Enregistrer l'échec, envoyer une alerte |
| `TeammateIdle` | Un coéquipier d'une équipe d'agents s'apprête à passer inactif | `matcher` non pris en charge | Oui | Imposer une porte de contrôle qualité |
| `ConfigChange` | Modification d'un fichier de configuration | user_settings/project_settings, etc. | Oui | Auditer les modifications de paramètres |
| `CwdChanged` | Changement de répertoire de travail | `matcher` non pris en charge | Non | Charger automatiquement l'environnement `direnv` |
| `FileChanged` | Modification sur disque d'un fichier surveillé | Nom de fichier (ex. `.envrc`) | Non | Rechargement à chaud des variables d'environnement |
| `WorktreeCreate` | Création d'un worktree | `matcher` non pris en charge | Oui (retour du chemin) | Copie de travail VCS personnalisée |
| `WorktreeRemove` | Suppression d'un worktree | `matcher` non pris en charge | Non | Nettoyer l'état du gestionnaire de versions |
| `PreCompact` | Avant la compaction du contexte | manual/auto | Non | Sauvegarder le contexte important |
| `PostCompact` | Après la compaction du contexte | manual/auto | Non | Enregistrer le résumé de compaction |
| `Elicitation` | Un serveur MCP demande une saisie utilisateur | Nom du serveur MCP | Oui | Répondre automatiquement aux formulaires MCP |
| `ElicitationResult` | Après la réponse utilisateur à une sollicitation MCP | Nom du serveur MCP | Oui | Modifier ou bloquer la réponse |
| `SessionEnd` | À la fin de la session | clear/resume/logout, etc. | Non | Nettoyage, sauvegarde des statistiques |

Les événements qui ne prennent pas en charge `matcher` (comme `Stop` ou `SessionEnd`) se déclenchent **à chaque occurrence**. Si vous leur ajoutez tout de même un `matcher`, celui-ci est ignoré silencieusement.

### 2.3 Entrée des Hooks : lire du JSON depuis stdin

Tous les Hooks de type commande **reçoivent des données JSON via stdin**. Votre script doit lire stdin puis extraire les champs utiles à l'aide de `jq`.

Les champs communs incluent :

| Champ | Description |
|-------|-------------|
| `session_id` | Identifiant de la session en cours |
| `transcript_path` | Chemin vers le fichier JSON de la conversation |
| `cwd` | Répertoire de travail courant |
| `permission_mode` | Mode de permission actuel : `default`, `plan`, `acceptEdits`, `auto`, `dontAsk`, `bypassPermissions` |
| `hook_event_name` | Nom de l'événement déclenché |
| `agent_id` | Identifiant unique du Subagent (présent uniquement si déclenché dans un Subagent) |
| `agent_type` | Nom de l'agent, par exemple `"Explore"` ou un nom personnalisé |

Chaque événement possède en outre ses propres champs additionnels. Prenons l'exemple de `PreToolUse` :

```bash
#!/bin/bash
# .claude/hooks/block-rm.sh
# Lire le JSON depuis stdin et extraire la commande à exécuter
COMMAND=$(jq -r '.tool_input.command')

if echo "$COMMAND" | grep -q 'rm -rf'; then
  # Le contenu écrit sur stderr est renvoyé à Claude comme message d'erreur
  echo "Blocked: rm -rf commands are not allowed" >&2
  exit 2  # Code de sortie 2 = bloquer
fi

exit 0  # Code de sortie 0 = autoriser
```

Ce script est invoqué avant chaque exécution de l'outil Bash. Le JSON reçu sur stdin ressemble à ceci :

```json
{
  "session_id": "abc123",
  "transcript_path": "/home/user/.claude/projects/.../transcript.jsonl",
  "cwd": "/home/user/my-project",
  "hook_event_name": "PreToolUse",
  "tool_name": "Bash",
  "tool_input": {
    "command": "rm -rf /tmp/build"
  }
}
```

`PostToolUse` inclut en plus `tool_response` (le résultat retourné par l'outil), tandis que `Stop` inclut `stop_hook_active` (un drapeau anti-boucle infinie) et `last_assistant_message` (le texte de la dernière réponse de Claude).

### 2.4 Deux modes de sortie : codes de retour et JSON

Le mode de sortie d'un Hook détermine la finesse avec laquelle vous pouvez piloter le comportement de Claude Code.

**Approche simple : codes de retour**

| Code de retour | Signification | Effet |
|----------------|---------------|-------|
| 0 | Succès | Poursuite normale. Si stdout contient du JSON, celui-ci est analysé |
| 2 | Blocage | stderr est renvoyé à Claude. L'effet exact du blocage dépend de l'événement |
| Autre | Erreur non bloquante | stderr s'affiche en mode verbeux et l'exécution continue |

Le comportement du code de retour `2` varie selon l'événement ; c'est un point essentiel à bien maîtriser :

| Événement de Hook | Bloquant ? | Effet du code de retour 2 |
|-------------------|------------|---------------------------|
| `PreToolUse` | Oui | Bloque l'appel de l'outil |
| `PermissionRequest` | Oui | Refuse la permission |
| `UserPromptSubmit` | Oui | Bloque le prompt et le supprime du contexte |
| `Stop` | Oui | Empêche l'arrêt, Claude continue de travailler |
| `SubagentStop` | Oui | Empêche le Subagent de s'arrêter |
| `TeammateIdle` | Oui | Empêche le coéquipier de passer inactif, il continue de travailler |
| `TaskCreated` | Oui | Annule la création de la tâche |
| `TaskCompleted` | Oui | Empêche la tâche d'être marquée comme terminée |
| `ConfigChange` | Oui | Empêche la prise d'effet du changement de configuration (sauf `policy_settings`) |
| `Elicitation` | Oui | Refuse la sollicitation MCP |
| `ElicitationResult` | Oui | Bloque la réponse (l'action devient `decline`) |
| `WorktreeCreate` | Oui | Tout code de retour non nul fait échouer la création |
| `PostToolUse` | Non | Affiche stderr à Claude |
| `PostToolUseFailure` | Non | Affiche stderr à Claude |
| `PermissionDenied` | Non | Le code de retour et stderr sont ignorés (utilisez `"retry": true` en JSON pour relancer) |
| `Notification` | Non | Affiche stderr uniquement à l'utilisateur |
| `SubagentStart` | Non | Affiche stderr uniquement à l'utilisateur |
| `SessionStart` | Non | Affiche stderr uniquement à l'utilisateur |
| `SessionEnd` | Non | Affiche stderr uniquement à l'utilisateur |
| `CwdChanged` / `FileChanged` | Non | Affiche stderr uniquement à l'utilisateur |
| `PreCompact` / `PostCompact` | Non | Affiche stderr uniquement à l'utilisateur |
| `StopFailure` | Non | La sortie et le code de retour sont ignorés |
| `WorktreeRemove` | Non | L'échec est uniquement consigné en mode débogage |
| `InstructionsLoaded` | Non | Le code de retour est ignoré |

**Approche avancée : sortie JSON**

En retournant le code `0` et en imprimant un objet JSON sur stdout, vous obtenez un contrôle bien plus granulaire :

```bash
#!/bin/bash
# Contrôler finement PreToolUse via une sortie JSON
COMMAND=$(jq -r '.tool_input.command')

if echo "$COMMAND" | grep -q 'rm -rf'; then
  # Produire du JSON et utiliser hookSpecificOutput pour contrôler le comportement de PreToolUse
  jq -n '{
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: "Destructive command blocked by hook"
    }
  }'
else
  exit 0  # Aucune sortie = autoriser
fi
```

Champs communs de la sortie JSON :

| Champ | Valeur par défaut | Description |
|-------|-------------------|-------------|
| `continue` | true | Si `false`, Claude arrête complètement le traitement après le Hook |
| `stopReason` | Aucune | Message affiché à l'utilisateur lorsque `continue` vaut `false` |
| `suppressOutput` | false | Si `true`, masque stdout dans la sortie en mode verbeux |
| `systemMessage` | Aucune | Message d'avertissement affiché à l'utilisateur |

Les champs de décision diffèrent selon l'événement. `PreToolUse` utilise `hookSpecificOutput.permissionDecision` (`allow`/`deny`/`ask`/`defer`), `Stop` utilise le champ racine `decision: "block"`, et `PostToolUse` utilise le champ racine `decision: "block"` accompagné de `reason`.

**Limite de taille de sortie :** la sortie d'un Hook injectée dans le contexte (`additionalContext`, `systemMessage` ou stdout brut) est plafonnée à **10 000 caractères**. Au-delà de cette limite, la sortie est enregistrée dans un fichier et remplacée par un aperçu accompagné du chemin vers ce fichier.

### 2.5 Le champ `if` : filtrage par syntaxe de règles de permission

En complément du filtrage par nom d'outil via `matcher`, le champ `if` permet un filtrage secondaire beaucoup plus fin. Il repose sur la **syntaxe des règles de permission** pour faire correspondre à la fois le nom de l'outil et ses arguments :

- `"Bash(git *)"` ne correspond qu'aux commandes `git`
- `"Edit(*.ts)"` ne correspond qu'à l'édition de fichiers TypeScript
- `"Bash(rm *)"` ne correspond qu'aux commandes commençant par `rm`

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "if": "Bash(rm *)",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-rm.sh"
          }
        ]
      }
    ]
  }
}
```

Le champ `if` n'est actif que sur les événements liés aux outils (`PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `PermissionRequest`, `PermissionDenied`). Un Hook doté d'un champ `if` sur tout autre événement ne s'exécutera jamais.

### 2.6 Configuration des Hooks pour les outils MCP

Les outils exposés par les serveurs MCP (Model Context Protocol, le protocole standard permettant à une IA de se connecter à des outils externes) sont traités comme des outils ordinaires par les Hooks, avec la convention de nommage `mcp__<server>__<tool>`.

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "mcp__memory__.*",
        "hooks": [
          {
            "type": "command",
            "command": "echo 'Memory operation: '$(jq -r '.tool_name') >> ~/mcp-operations.log"
          }
        ]
      },
      {
        "matcher": "mcp__.*__write.*",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/validate-mcp-write.sh"
          }
        ]
      }
    ]
  }
}
```

- `mcp__memory__.*` correspond à tous les outils du serveur Memory.
- `mcp__.*__write.*` correspond à tout outil contenant « write » sur n'importe quel serveur.
- La configuration est strictement identique à celle des outils natifs : `matcher` reste une expression régulière.

### 2.7 Elicitation : lorsqu'un serveur MCP sollicite l'utilisateur

Quand un serveur MCP a besoin d'une saisie utilisateur en cours d'exécution d'un outil (remplir un formulaire, confirmer une authentification, etc.), Claude Code ouvre par défaut une boîte de dialogue interactive. Grâce aux deux événements `Elicitation` et `ElicitationResult`, vos Hooks peuvent **répondre de manière programmatique** et contourner complètement cette boîte de dialogue.

- Événement `Elicitation` : déclenché lorsqu'un serveur MCP initie une demande ; le Hook peut retourner `accept`, `decline` ou `cancel`.
- Événement `ElicitationResult` : déclenché après la réponse de l'utilisateur et avant son envoi au serveur MCP ; le Hook peut modifier ou bloquer la réponse.

Le `matcher` porte sur le nom du serveur MCP. En mode formulaire, le champ `requested_schema` décrit la structure attendue ; en mode URL, le champ `url` fournit le lien nécessaire à l'authentification via navigateur.

### 2.8 Hooks dans les Skills et les agents

En plus de `settings.json`, vous pouvez **définir des Hooks directement dans le frontmatter des Skills et des Subagents**. Leur portée se limite alors au cycle de vie du composant : ils s'exécutent tant que le composant est actif, puis sont nettoyés automatiquement à sa clôture.

Pour les Subagents, les Hooks `Stop` sont automatiquement convertis en `SubagentStop`, car c'est l'événement effectivement déclenché à la fin d'un Subagent.

```yaml
---
name: secure-operations
description: Perform operations with security checks
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/security-check.sh"
---
```

---

## 3. Retour d'expérience de hippo

> 💬 hippo : Voici la configuration de Hooks que j'utilise réellement au quotidien, ainsi que les pièges rencontrés en pratique.

### 3.1 Pourquoi j'apprécie autant les Hooks

Si vous inscrivez une règle de sécurité dans `CLAUDE.md`, Claude peut l'oublier ; si vous l'interceptez avec un Hook, son exécution est garantie à 100 %.

Prenons l'exemple du blocage de `rm -rf` :
- Écrit dans `CLAUDE.md` : taux de respect d'environ 70 % (Claude peut « oublier »).
- Intercepté par un Hook : 100 % (garde-fou infranchissable).

**Pour les règles de sécurité, le déterminisme l'emporte toujours sur le probabilisme.**

### 3.2 Ma configuration réelle de Hooks

Voici la configuration réelle (simplifiée) issue du fichier `.claude/settings.json` de mon projet de blog :

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh"
          }
        ]
      },
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "if": "Bash(git commit *)",
            "command": "cd $CLAUDE_PROJECT_DIR && hexo clean && hexo generate 2>&1 | tail -5 || { echo 'Échec du build Hexo, commit bloqué' >&2; exit 2; }"
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/notify.sh"
          },
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/feishu-notify.sh"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit|MultiEdit",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/screenshot-hook.sh"
          }
        ]
      }
    ]
  }
}
```

Rôle de chacun de ces Hooks :
- **PreToolUse Bash** : bloque les commandes dangereuses comme `rm -rf` ou `git push --force`.
- **PreToolUse git commit** : exécute automatiquement `hexo generate` avant chaque commit et empêche le commit si le build échoue.
- **Stop** : envoie une notification bureau ainsi qu'une notification Feishu en fin de tâche (les deux Hooks s'exécutent en parallèle).
- **PostToolUse Write|Edit** : réalise automatiquement une capture d'écran après modification de fichier pour vérifier le rendu du blog.

**Choisir entre Hook et Skill :**

| Scénario | Utiliser un Hook | Utiliser un Skill |
|----------|------------------|-------------------|
| Règles de sécurité (non contournables) | Oui | Non |
| Tests obligatoires avant commit | Oui | Non |
| Vérification de conventions rédactionnelles | Non | Oui |
| Définition d'un workflow de publication | Non | Oui (le point de déclenchement peut être un Hook) |

### 3.3 Un principe clé : Block-at-submit, not block-at-write

Laissez Claude mener son plan à terme et effectuez la validation globale au moment du `git commit`, plutôt que de l'interrompre à chaque édition de fichier.

La raison est simple : pour accomplir une tâche, Claude peut être amené à modifier entre 5 et 10 fichiers. Lancer un build complet après chaque `Write` ou `Edit` ralentirait considérablement l'exécution et casserait son rythme de travail. Mieux vaut le laisser appliquer l'ensemble des modifications, puis tout valider d'un seul coup au moment du `git commit`.

---

## 4. Questions fréquentes

**Q : Où placer les scripts de Hook ?**
R : Il est recommandé de les placer dans `.claude/hooks/` et de les référencer avec `"$CLAUDE_PROJECT_DIR"/.claude/hooks/xxx.sh`. Pensez à entourer le chemin de guillemets pour éviter tout problème lié aux espaces.

**Q : Dans quel ordre plusieurs Hooks s'exécutent-ils ?**
R : Tous les Hooks qui correspondent **s'exécutent en parallèle**, et les commandes identiques sont automatiquement dédupliquées (sur la base de la chaîne de commande).

**Q : Que se passe-t-il si un Hook dépasse le délai d'expiration ?**
R : Par défaut, le timeout d'un Hook de type commande est fixé à 600 secondes ; vous pouvez définir un `timeout` plus court dans la configuration :

```json
{
  "type": "command",
  "command": "long-running-script.sh",
  "timeout": 120
}
```

En cas de dépassement du délai, le Hook est annulé et traité comme une erreur non bloquante : Claude poursuit son exécution.

**Q : Comment déboguer un Hook ?**
R : Démarrez Claude avec `claude --debug` pour consulter les journaux d'exécution des Hooks (Hooks déclenchés, codes de retour, sorties). Vous pouvez également appuyer sur `Ctrl+O` pour basculer en mode verbeux et suivre la progression en temps réel.

**Q : Pourquoi mes modifications de configuration ne prennent-elles pas effet ?**
R : Claude Code prend un instantané de la configuration au démarrage. Lorsque vous modifiez directement `settings.json`, le surveillant de fichiers recharge généralement les changements automatiquement. Si ce n'est pas le cas, tapez `/hooks` dans Claude Code pour ouvrir l'explorateur de Hooks et vérifier l'état de la configuration.

---

## 5. Considérations de sécurité

Les Hooks exécutent des commandes shell arbitraires ; utilisez-les en connaissance de cause. La documentation officielle recommande 5 bonnes pratiques de sécurité :

1. **Valider et assainir les entrées** : ne faites jamais aveuglément confiance aux données JSON reçues via stdin.
2. **Toujours mettre les variables shell entre guillemets** : écrivez `"$VAR"` plutôt que `$VAR`.
3. **Bloquer la traversée de répertoires (path traversal)** : vérifiez l'absence de `..` dans les chemins de fichiers.
4. **Utiliser des chemins absolus** : référencez les scripts du projet via `"$CLAUDE_PROJECT_DIR"`.
5. **Ignorer les fichiers sensibles** : évitez de traiter `.env`, `.git/`, les clés secrètes, etc. dans vos Hooks.

Pour désactiver temporairement tous les Hooks, ajoutez `"disableAllHooks": true` dans votre fichier de paramètres. Les administrateurs d'entreprise peuvent activer `allowManagedHooksOnly` afin de bloquer les Hooks définis au niveau utilisateur et projet.

---

## 6. En résumé

Les Hooks constituent le mécanisme de garde-fou déterministe de Claude Code : une règle écrite dans `CLAUDE.md` peut être oubliée par Claude, mais un Hook s'exécute systématiquement à 100 %. En maîtrisant les 26 types d'événements, les 4 types de Hooks (`command`/`http`/`prompt`/`agent`), les 2 modes de sortie (codes de retour et JSON), le filtrage secondaire par `if` et la structure de configuration, vous rendez Claude Code à la fois « intelligent et sûr ».

**Article suivant** : [Créer des Subagents personnalisés](/fr/2026/03/19/ai-tools/official-docs/sub-agents/) — Comment créer des Subagents dotés d'un contexte isolé.

---

## Cas pratique

[Claude Code Hooks en pratique : notifications automatiques en fin de tâche](/fr/2026/03/25/ai-tools/claude-code-hooks-practice/) — Mettre en place des notifications bureau et Feishu avec un `Stop` Hook, avec le récit complet des pièges rencontrés.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Agent Skills (extension de compétences)](/fr/2026/03/21/ai-tools/official-docs/skills/)
- Article suivant : [Lecture approfondie de la doc officielle : Subagents (sous-agents)](/fr/2026/03/19/ai-tools/official-docs/sub-agents/)

---

*Article basé sur la lecture approfondie de [Référence des Hooks - Claude Code Docs](https://code.claude.com/docs/fr/hooks)*

*Dernière mise à jour : 2026-04-08*
