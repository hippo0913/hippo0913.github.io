---
title: "Aide-mémoire CLI Claude Code"
date: 2026-04-03 15:33:45
updated: 2026-04-03 15:33:45
tags:
  - Claude Code
  - Workflow et prise en main
categories:
  - Outils IA
series: claude-code
series_index: 29
description: "Aide-mémoire des commandes CLI de Claude Code organisé autour de 8 grands scénarios : développement quotidien, automatisation par scripts et intégration CI/CD, prêts à copier-coller. Basé sur la version 2.1.91."
cover: /img/covers/claude-core.webp
---

> 💬 hippo : Cet article est un aide-mémoire de commandes CLI classées par scénario. Face à un besoin concret, rendez-vous directement dans la section correspondante pour copier la commande. Pour comprendre en détail le fonctionnement de chaque paramètre, consultez [Lecture approfondie de la doc officielle : Référence CLI](/fr/2026/03/04/ai-tools/official-docs/cli-reference/). Rédigé à partir de Claude Code **2.1.91**.

---

<!-- more -->

## 1. Développement quotidien : cinq façons de démarrer

Lorsque vous ouvrez votre terminal pour coder, choisissez le mode de lancement adapté à votre besoin :

```bash
# 1. Discuter librement et explorer le code
claude

# 2. Démarrer avec une question précise, aller droit au but
claude "Analyser le module d'authentification de ce projet"

# 3. Reprendre la conversation précédente
claude -c

# 4. Reprendre une session spécifique (nommée au préalable avec -n)
claude -r "auth-refactor" "Continuer le module d'authentification"

# 5. Poser une question rapide et quitter
claude -p "À quoi sert cette fonction ?"
```

> **Bonne habitude** : donnez un nom à vos sessions importantes (`-n`) pour les reprendre facilement ensuite avec `-r`. Par exemple : `claude -n "auth-refactor"`.

---

## 2. Contrôler la profondeur de réflexion et le choix du modèle

Chaque tâche ne demande pas le même « effort cérébral » : privilégiez un modèle rapide pour les questions simples afin d'économiser des tokens, et un modèle plus puissant pour les décisions complexes afin de garantir la qualité.

```bash
# Requête simple, réponse rapide
claude -p --effort low "Ce nom de variable est-il pertinent ?"

# Développement quotidien (niveau par défaut)
claude --effort medium

# Refactoring complexe, réflexion approfondie
claude --effort high "Refactoriser le module d'authentification en assurant la rétrocompatibilité"

# Raisonnement maximal, Opus à pleine puissance
claude --model opus --effort max "Analyser le plan de découpage de ce microservice"
```

| Niveau `effort` | Cas d'usage | Remarque |
|-----------------|-------------|----------|
| `low` | Questions rapides, suggestions de nommage | Rapide, économe en tokens |
| `medium` | Développement quotidien | Valeur par défaut |
| `high` | Refactoring, conception d'architecture | Réflexion approfondie |
| `max` | Décisions critiques | Pris en charge uniquement par le modèle Opus |

---

## 3. Contrôle des permissions : réduire les invites de confirmation

Interrompu sans cesse par les demandes de confirmation en développement local ? Choisissez la stratégie adaptée à votre scénario.

```bash
# Pré-autoriser les opérations en lecture seule, quasi aucune popup au quotidien
claude --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" "Glob" "Grep"

# Mode revue en lecture seule, édition de fichiers interdite
claude --disallowedTools "Edit" "Write" "Bash(npm publish *)"

# Mode Plan — lecture seule, proposer d'abord un plan
claude --permission-mode plan

# Entièrement automatique (uniquement en environnement contrôlé type Docker/CI !)
claude --permission-mode bypassPermissions -p "Renommer des fichiers par lots"
```

> **Avertissement de sécurité** : `bypassPermissions` ignore toutes les confirmations de sécurité ; à utiliser exclusivement dans un environnement sandbox.

---

## 4. Intégration dans les scripts : embarquer Claude dans votre chaîne d'outils

Pour appeler Claude depuis un script shell, un Makefile ou des npm scripts, l'essentiel consiste à utiliser `-p` afin d'obtenir une sortie non interactive.

```bash
# Entrée par pipe + sortie JSON, pratique pour le parsing avec jq
cat error.log | claude -p "Analyser la cause racine" --output-format json | jq '.result'

# Limiter le nombre de tours et le budget pour éviter les dérives
claude -p --max-turns 3 --max-budget-usd 1.00 "Faire une revue de ce code"

# Sortie structurée, format contraint par JSON Schema
claude -p --json-schema '{
  "type": "object",
  "properties": {
    "score": {"type": "number"},
    "issues": {"type": "array", "items": {"type": "string"}}
  },
  "required": ["score", "issues"]
}' "Évaluer la qualité du code"

# Mode bare — ignorer hooks/plugins/MCP pour un démarrage plus rapide
claude --bare -p "Générer un message de commit"
```

| Format de sortie | Usage | Remarque |
|------------------|-------|----------|
| `text` | Affichage dans le terminal | Format par défaut, lisible par un humain |
| `json` | Traitement programmatique | Résultat complet, exploitable avec `jq` |
| `stream-json` | Streaming temps réel | Traitement au fil de la génération, idéal pour les sorties longues |

---

## 5. CI/CD : modèle de commande complet

Exécuter Claude dans GitHub Actions ou GitLab CI repose sur trois exigences clés : zéro interaction, garde-fous intégrés et exécution relançable.

```bash
# Modèle de commande dédié à la CI (prêt à copier)
claude -p \
  --output-format json \
  --max-turns 5 \
  --max-budget-usd 5.00 \
  --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" \
  --fallback-model sonnet \
  "Vérifier la qualité du code et produire un rapport JSON"
```

Explication ligne par ligne :
- `-p` : mode non interactif, quitte dès la fin de l'exécution
- `--output-format json` : sortie structurée, facile à parser en CI
- `--max-turns 5` : 5 tours d'appels d'outils maximum, pour éviter toute boucle infinie
- `--max-budget-usd 5.00` : plafond budgétaire de 5 $, pour éviter toute dérive de coût
- `--allowedTools` : pré-autorise les outils en lecture seule, sans invite de confirmation
- `--fallback-model sonnet` : bascule automatiquement vers Sonnet si Opus est surchargé

**Vérifications préalables** :

```bash
# Vérifier l'état de connexion (code de sortie 0 = connecté)
claude auth status

# Vérification de santé
claude doctor

# Injecter la configuration MCP en environnement CI (mode strict, charger uniquement la config spécifiée)
claude -p --mcp-config ./ci-mcp.json --strict-mcp-config "query"
```

---

## 6. Développement en parallèle : Worktree

Lorsque vous menez plusieurs tâches de front (développement d'une fonctionnalité + correctif urgent), vous avez besoin d'environnements isolés qui n'interfèrent pas entre eux.

```bash
# Ouvrir un worktree isolé pour une nouvelle fonctionnalité
claude --worktree feature-auth

# En ouvrir un autre pour corriger un bug
claude --worktree hotfix-123

# Sans nom spécifié, génération automatique
claude --worktree

# Ajouter un répertoire de contexte supplémentaire (par ex. bibliothèque partagée)
claude --worktree feature-auth --add-dir ../shared-libs
```

> **Attention** : un worktree est un répertoire indépendant ; les dépendances du projet doivent y être réinstallées.

---

## 7. Personnaliser le comportement : prompt système et MCP

Faites travailler Claude selon un style précis ou connectez-le à des outils externes.

```bash
# Ajouter des conventions de code (recommandé, conserve les capacités intégrées)
claude --append-system-prompt "Always use TypeScript strict mode"

# Charger les conventions d'équipe depuis un fichier
claude --append-system-prompt-file ./team-conventions.md

# Spécifier un fichier de configuration MCP
claude --mcp-config ./mcp-servers.json

# Mode strict : utiliser uniquement le MCP spécifié, ignorer les autres configs
claude --mcp-config ./mcp.json --strict-mcp-config "query"

# Charger un plugin local pour les tests
claude --plugin-dir ./my-plugin
```

> **Ajouter vs remplacer** : `--append-system-prompt` conserve les capacités intégrées de Claude Code et est donc recommandé. `--system-prompt` remplace l'intégralité du prompt système : à utiliser avec prudence.

---

## 8. Débogage et dépannage

Une commande ne fonctionne pas, la sortie ne correspond pas à ce qui est attendu ou vous avez besoin d'inspecter ce qui se passe en interne.

```bash
# Afficher le processus de réflexion complet
claude --verbose

# Mode debug, inspecter les échanges API bas niveau (filtrable par catégorie)
claude --debug -p "test"
claude --debug "api,hooks" -p "test"

# Écrire les logs de debug dans un fichier
claude --debug-file ./claude-debug.log -p "test"

# Vérification de santé (mises à jour automatiques, serveurs MCP, etc.)
claude doctor

# Consulter le statut d'authentification
claude auth status
```

| Commande | Ce qu'elle affiche |
|----------|--------------------|
| `--verbose` | Le raisonnement complet de Claude et le détail des appels d'outils |
| `--debug` | Les requêtes/réponses API bas niveau et le déclenchement des Hooks |
| `claude doctor` | L'état de santé de la mise à jour automatique et des serveurs MCP |
| `claude auth status` | L'état de connexion et la méthode d'authentification |

---

## Récapitulatif

Un seul tableau pour retrouver rapidement chaque scénario :

| Scénario | Commandes clés |
|----------|----------------|
| Développement quotidien | `claude` / `claude -c` / `claude -p` |
| Profondeur de réflexion | `--effort` / `--model` |
| Contrôle des permissions | `--allowedTools` / `--permission-mode` |
| Intégration dans les scripts | `-p` + `--output-format json` |
| CI/CD | Modèle de commande + `--fallback-model` |
| Développement en parallèle | `--worktree` |
| Personnalisation | `--append-system-prompt` / `--mcp-config` |
| Débogage et dépannage | `--verbose` / `--debug` / `claude doctor` |

Pour comprendre le fonctionnement détaillé des paramètres et consulter la liste complète, reportez-vous à [Lecture approfondie de la doc officielle : Référence CLI](/fr/2026/03/04/ai-tools/official-docs/cli-reference/).

---

*Rédigé à partir de Claude Code 2.1.91.*

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Précédent : [Lecture approfondie de la doc officielle : Scheduled Tasks — Exécuter des prompts de façon planifiée](/fr/2026/03/27/ai-tools/official-docs/scheduled-tasks/)
- Suivant : [Claude Code Hooks en pratique : notifications automatiques de fin de tâche](/fr/2026/03/25/ai-tools/claude-code-hooks-practice/)
