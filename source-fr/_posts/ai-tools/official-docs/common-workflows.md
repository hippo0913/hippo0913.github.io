---
title: "Lecture approfondie de la doc officielle : Workflows courants"
date: 2026-03-25 10:00:00
updated: 2026-04-09 01:30:00
tags:
  - Claude Code
  - Workflow et prise en main
categories: [Outils IA]
series: claude-code
series_index: 7
description: "Lecture approfondie de la documentation officielle de Claude Code « Workflows courants » : guide pratique couvrant 12 scénarios de développement quotidiens, dont l'exploration d'une nouvelle base de code, le Plan Mode, le Thinking Mode, le développement parallèle avec Git Worktrees et les commandes slash personnalisées."
cover: /img/covers/claude-workflow.webp
source_url: https://code.claude.com/docs/fr/common-workflows
---

> 💬 hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code. Common Workflows est la page que je consulte le plus souvent — chaque fois que je me demande « comment faire pour que Claude réalise cette tâche ? », la réponse s'y trouve presque toujours.

---

## 1. De quoi s'agit-il ?

Common Workflows (Workflows courants) est le guide pratique officiel d'Anthropic pour utiliser Claude Code au quotidien, couvrant 16 scénarios de développement, depuis « prendre en main un projet inconnu » jusqu'à « intégrer Claude dans un pipeline CI ».

En clair, cette documentation répond à une question centrale : **comment tirer pleinement parti de Claude Code dans le développement au quotidien**. Il ne s'agit pas simplement de « lui poser des questions » de façon vague, mais de disposer de prompts concrets et d'étapes précises pour chaque situation.

Parmi ces 16 scénarios, cet article sélectionne les 5 qui méritent le plus d'être approfondis et passe rapidement en revue les autres sous forme de tableau.

<!-- more -->

---

## 2. Lecture approfondie du tutoriel officiel

### 2.1 Comprendre une nouvelle base de code

Lorsque vous rejoignez un nouveau projet, la manière la plus rapide de monter en compétence est de demander à Claude de « dessiner la carte » du dépôt. La stratégie recommandée par la documentation consiste à procéder **du général au particulier** : commencez par l'architecture globale, puis zoomez sur des modules précis.

```bash
# Étape 1 : vue d'ensemble globale
claude
> give me an overview of this codebase
> explain the main architecture patterns used here

# Étape 2 : localiser le code d'une fonctionnalité spécifique
> find the files that handle user authentication
> how do these authentication files work together?
> trace the login process from front-end to database
```

La documentation recommande également de demander à Claude de générer un glossaire du projet, particulièrement utile dans les domaines métier peu familiers (comme la finance ou la santé).

### 2.2 Plan Mode : réfléchir avant d'agir

Le Plan Mode (mode planification) place Claude en lecture seule afin qu'il analyse d'abord le code avant de proposer un plan d'action. La documentation identifie clairement trois cas d'usage :

- **Implémentation en plusieurs étapes** : fonctionnalités nécessitant de modifier de nombreux fichiers
- **Exploration du code** : besoin d'étudier le code en profondeur avant toute modification
- **Développement interactif** : besoin d'échanger en plusieurs itérations avec Claude pour valider l'orientation

**Trois façons de l'activer :**

```bash
# Méthode 1 : spécifier directement au démarrage
claude --permission-mode plan

# Méthode 2 : mode headless (adapté aux scripts)
claude --permission-mode plan -p "Analyze the auth system and suggest improvements"

# Méthode 3 : appuyer deux fois sur Shift+Tab pendant la session
# Normal Mode → Auto-Accept Mode → Plan Mode
```

**Définir comme mode par défaut :**

```json
// .claude/settings.json
{
  "permissions": {
    "defaultMode": "plan"
  }
}
```

En Plan Mode, Claude utilise `AskUserQuestion` pour vous poser activement des questions et clarifier vos exigences avant de proposer un plan. Cette approche est nettement plus fiable que de lui demander directement « rédige un plan », car il commence par cerner votre véritable intention.

**Nommage automatique après acceptation d'un plan** : lorsque vous acceptez un plan, Claude nomme automatiquement la session en fonction de son contenu ; ce nom s'affiche dans la barre de prompt et dans le sélecteur de sessions. Si vous avez déjà défini un nom avec `--name` ou `/rename`, l'acceptation du plan ne l'écrase pas.

### 2.3 Thinking Mode : faire réfléchir Claude en profondeur

La réflexion étendue (Extended Thinking) est activée par défaut : Claude effectue un raisonnement interne avant de répondre. Appuyez sur `Ctrl+O` pour activer le mode détaillé et afficher le processus de réflexion en gris.

**Récapitulatif des réglages clés :**

| Portée | Configuration | Description |
|---|---|---|
| Niveau d'effort | Commande `/effort`, menu `/model` ou variable d'environnement `CLAUDE_CODE_EFFORT_LEVEL` | Contrôle la profondeur de réflexion d'Opus 4.6 / Sonnet 4.6 |
| Mot-clé `ultrathink` | Inclure ce terme n'importe où dans le prompt | Définit le niveau d'effort maximal pour ce tour, idéal pour une tâche ponctuelle complexe |
| Raccourci d'activation | `Option+T` (macOS) / `Alt+T` (Linux) | Active ou désactive la réflexion pour la session en cours |
| Valeur par défaut globale | Menu `/config` | Enregistrée sous `alwaysThinkingEnabled` dans `~/.claude/settings.json` |
| Plafond de budget de tokens | Variable d'environnement `MAX_THINKING_TOKENS` | Limite le nombre de tokens de réflexion ; mettre `0` pour la désactiver totalement |

Opus 4.6 et Sonnet 4.6 prennent en charge le **raisonnement adaptatif** : le modèle alloue dynamiquement les tokens de réflexion selon votre niveau d'effort, sans que vous ayez à fixer manuellement un plafond. Pour ces deux modèles, `MAX_THINKING_TOKENS` ne s'applique que s'il est défini à `0` (désactivation complète) ou si `CLAUDE_CODE_DISABLE_ADAPTIVE_THINKING=1` est défini (retour à un budget fixe).

**Les modèles plus anciens** utilisent un budget fixe de tokens prélevé sur le quota de sortie, avec des plafonds variables selon les modèles. Il peut être plafonné via `MAX_THINKING_TOKENS` ou entièrement désactivé via `/config` et le raccourci clavier.

```bash
# Exemple d'utilisation d'ultrathink — il suffit d'inclure ce mot n'importe où dans le prompt
> ultrathink analyze the security implications of this authentication refactor
```

### 2.4 Git Worktrees : développer en parallèle sans interférences

Les Worktrees permettent d'extraire plusieurs branches d'un même dépôt dans des répertoires distincts : chaque session Claude dispose de son propre espace de fichiers isolé, sans risque de conflit entre les modifications.

```bash
# Création automatique avec l'option --worktree / -w (recommandé)
claude --worktree feature-auth    # Crée .claude/worktrees/feature-auth/
claude -w bugfix-123              # -w est l'option courte de --worktree
claude --worktree                 # Sans nom, génère automatiquement un nom aléatoire

# Création manuelle (pour plus de contrôle)
git worktree add ../project-feature-a -b feature-a
git worktree add ../project-bugfix bugfix-123
cd ../project-feature-a && claude
```

**À propos de la branche de base** : un Worktree est créé à partir de la branche distante par défaut pointée par `origin/HEAD`. `origin/HEAD` est une référence stockée localement dans `.git` au moment du clonage ; si la branche par défaut du dépôt distant a changé depuis, la référence locale continue de pointer vers l'ancienne. Pour la synchroniser :

```bash
git remote set-head origin -a    # Synchroniser automatiquement la branche par défaut distante
```

**Mécanisme de nettoyage des Worktrees :**

| Situation | Comportement de Claude |
|---|---|
| Aucune modification | Le worktree et sa branche sont supprimés automatiquement |
| Modifications ou commits présents | Vous invite à choisir entre conserver ou supprimer |
| Worktree de Subagent orphelin (suite à un crash ou une interruption) | Nettoyé automatiquement au démarrage : tout worktree dépassant `cleanupPeriodDays` sans modification sur des fichiers suivis ni commits non poussés est supprimé |

Les worktrees créés avec `--worktree` ne sont pas nettoyés automatiquement. Pour les nettoyer manuellement hors d'une session Claude, utilisez les commandes `git worktree list` et `git worktree remove`.

**Les Subagents peuvent aussi utiliser l'isolation par Worktree** : dites à Claude « use worktrees for your agents », ou ajoutez `isolation: worktree` dans le frontmatter d'un Subagent personnalisé. Chaque Subagent obtient alors un worktree dédié, nettoyé automatiquement à la fin s'il n'y a aucune modification.

Les systèmes de contrôle de version non-Git (SVN, Perforce, Mercurial) sont également pris en charge en fournissant une logique personnalisée via les Hooks `WorktreeCreate` et `WorktreeRemove`. Une fois configurés, ces Hooks remplacent le comportement Git par défaut et `.worktreeinclude` n'est plus traité.

Pour la coordination automatique entre sessions parallèles (tâches partagées et messagerie), consultez la documentation officielle Agent Teams.

#### Copier automatiquement les fichiers ignorés par Git dans un Worktree

Un Worktree est un checkout neuf qui ne contient pas les fichiers non suivis tels que `.env`. Créez un fichier `.worktreeinclude` à la racine du projet en utilisant la syntaxe `.gitignore` pour lister les fichiers à copier :

```text
# .worktreeinclude
.env
.env.local
config/secrets.json
```

Seuls les fichiers **à la fois ignorés par Git et correspondant aux motifs de ce fichier** sont copiés. Ce mécanisme fonctionne pour `--worktree`, les worktrees de Subagents et les sessions parallèles de l'application de bureau.

> **Attention** : si un Hook `WorktreeCreate` est configuré, il remplace le comportement par défaut et `.worktreeinclude` ne s'applique plus ; vous devez alors gérer la copie des fichiers directement dans le script du Hook.

### 2.5 Utiliser Claude comme un outil Unix

Claude Code prend en charge les pipelines Unix (pipes) et s'intègre facilement dans vos scripts et votre CI.

```json
// package.json - utilisé comme linter
{
  "scripts": {
    "lint:claude": "claude -p 'you are a linter. please look at the changes vs. main and report any issues related to typos. report the filename and line number on one line, and a description of the issue on the second line. do not return any other text.'"
  }
}
```

```bash
# Opérations en pipeline
cat build-error.txt | claude -p 'concisely explain the root cause' > output.txt
cat data.txt | claude -p 'summarize' --output-format text > summary.txt
```

### 2.6 Référence rapide des autres workflows

La documentation officielle couvre également les scénarios suivants, résumés dans ce tableau :

### 2.7 Tâches planifiées

La documentation officielle a ajouté une section dédiée aux tâches planifiées (Scheduled Tasks), qui propose quatre façons d'exécuter automatiquement des tâches récurrentes avec Claude :

| Méthode | Environnement d'exécution | Cas d'usage |
|---|---|---|
| Tâches planifiées cloud | Infrastructure hébergée par Anthropic | Tâches devant tourner même machine éteinte, configurées sur claude.ai/code |
| Tâches planifiées desktop | Machine locale, via l'application de bureau | Besoin d'accéder aux fichiers locaux, aux outils locaux ou aux changements non commités |
| GitHub Actions | Pipeline CI | Déclenchement sur événements du dépôt ou planification cron |
| `/loop` | Session CLI active | Polling rapide dans la session en cours, annulé dès la fermeture |

Règle de choix : privilégiez le cloud pour la persistance, l'application de bureau pour l'accès aux fichiers locaux, GitHub Actions pour l'intégration au dépôt, et `/loop` pour un besoin ponctuel.

> 💬 hippo : J'ai consacré un article complet à l'utilisation détaillée des tâches planifiées : consultez [Lecture approfondie de la doc officielle : Tâches planifiées](/fr/2026/03/27/ai-tools/official-docs/scheduled-tasks/).



| Workflow | Usage principal | En une phrase |
|---|---|---|
| Corriger un bug | Transmettre le message d'erreur et les étapes de reproduction à Claude | Plus la description est précise, plus la correction est rapide |
| Refactoriser du code | Préciser le modèle cible et le périmètre | Claude s'aligne sur le style existant du projet |
| Écrire des tests | Définir le comportement à vérifier et lui demander d'ajouter les cas limites | S'adapte automatiquement au framework de test en place |
| Créer une PR | Dire simplement « create a pr » ou utiliser `gh pr create` | La session est automatiquement associée à la PR |
| Gérer la documentation | Indiquer le périmètre de documentation à mettre à jour | Couvre les commentaires de code comme la documentation externe |
| Utiliser des images | Coller directement une capture d'écran pour analyse | Idéal pour le débogage d'interface utilisateur |
| Référencer un fichier | Utiliser `@chemin/du/fichier` pour l'inclure immédiatement | Évite d'attendre que Claude le cherche lui-même |
| Reprendre une conversation | `--continue` / `--resume` / `--from-pr <numéro>` | `/resume` gère la recherche, les raccourcis clavier et le filtrage par branche |
| Notifications bureau | Alerte système à la fin des tâches longues | Mis en place via le Hook `Notification` |
| Interroger Claude sur ses capacités | Demander directement « can Claude Code create PRs? » | Documentation intégrée, réponses immédiates |
| Tâches planifiées | Quatre options : cloud / desktop / GitHub Actions / `/loop` | À choisir selon le besoin : persistance dans le cloud, accès fichiers en local |

---

## 3. Retours d'expérience de hippo

> 💬 hippo : Voici les pièges rencontrés et mes retours pratiques à l'usage de ces workflows.

### 3.1 Plan Mode : éviter de refaire le travail dans la mauvaise direction

Auparavant, face à une demande complexe, je laissais Claude coder tout de suite : après 8 fichiers modifiés, je réalisais que la direction était mauvaise et je devais tout annuler.

**Ma pratique actuelle** : pour toute modification touchant plus de 3 fichiers, je démarre systématiquement en Plan Mode.

```bash
claude --permission-mode plan
> I need to add a dark mode toggle. Analyze the current theming system and create a plan.
> What about the third-party chart library components?
```

Je valide d'abord la direction dans le Plan Mode, puis j'en sors pour passer à l'implémentation.

### 3.2 Worktree : gérer une urgence sans tout interrompre

Un bug critique tombe en plein développement d'une nouvelle fonctionnalité ? Avant, c'était `git stash` → changement de branche → correctif → retour sur la branche → `stash pop`, avec son lot habituel de conflits.

**Aujourd'hui :**

```bash
# Ouvrir un autre terminal, totalement isolé
claude --worktree hotfix-123
> fix the login timeout issue described in ticket #123
```

Les deux instances de Claude tournent indépendamment, sans jamais se gêner.

### 3.3 ultrathink : trancher des décisions d'architecture

Face à une décision impliquant plusieurs compromis — découpage en microservices, choix de base de données, etc. — j'ajoute `ultrathink` dans le prompt :

```bash
> ultrathink Aide-moi à analyser le plan de découpage du système utilisateur d'un monolithe vers un service indépendant, en tenant compte de la cohérence des données, du coût de migration et de la complexité opérationnelle
```

Claude raisonne alors au niveau d'effort maximal et produit une analyse beaucoup plus complète. Par exemple, lors d'un choix de solution de cache, il a comparé Redis Cluster et Memcached selon quatre axes (performances lecture/écriture, efficacité mémoire, haute disponibilité et coût d'exploitation), bien plus vite qu'en épluchant la documentation manuellement.

### 3.4 Commandes slash : standardiser les processus d'équipe

J'ai créé deux commandes partagées au sein du dépôt pour toute l'équipe :

```bash
# .claude/commands/review.md
Review my staged changes:
1. Check for potential bugs
2. Verify error handling
3. Suggest improvements with specific code examples

# .claude/commands/test.md
Write tests for: $ARGUMENTS
Match the existing test patterns in this project.
Focus on edge cases and error conditions.
```

Une fois le dépôt cloné, chaque membre de l'équipe peut lancer directement `/review` et `/test auth.js`, sans réécrire les mêmes prompts à chaque fois.

### 3.5 Intégrer les pipes dans la CI

Ajout d'une étape automatique de revue de code dans GitHub Actions :

```yaml
# .github/workflows/review.yml
- name: Claude Code Review
  run: |
    git diff origin/main...HEAD | claude -p '
      Review this diff for security, logic errors, and missing error handling.
      Output a brief summary with file:line references.
    ' --output-format text >> $GITHUB_STEP_SUMMARY
```

Un résumé de revue est ainsi généré automatiquement à chaque PR.

---

## 4. Questions fréquentes

**Q : Quelle est la différence entre Plan Mode, Normal Mode et Auto-Accept Mode ?**

R : Les trois modes offrent des niveaux de permissions croissants :

| Mode | Lecture de fichiers | Modification de fichiers | Cas d'usage |
|---|---|---|---|
| Plan Mode | Autorisée | Interdite | Analyser le code, concevoir un plan |
| Normal Mode | Autorisée | Sur confirmation | Développement quotidien |
| Auto-Accept Mode | Autorisée | Exécution automatique | Opérations par lots, intégration CI |

Utilisez `Shift+Tab` pour basculer successivement entre les trois modes.

**Q : Faut-il réinstaller les dépendances après la création d'un Worktree ?**

R : Oui. Un Worktree correspond à un répertoire distinct : `node_modules` et les autres dépendances locales ne sont pas partagés, il faut donc relancer `npm install`.

**Q : Quelle est la différence entre `ultrathink` et la réflexion standard ?**

R : `ultrathink` est un mot-clé qui, placé dans un prompt, active le niveau d'effort maximal pour ce tour : Opus 4.6 / Sonnet 4.6 allouent alors davantage de tokens de réflexion. La réflexion standard utilise le niveau par défaut.

**Q : Quelle est la différence entre `--continue`, `--resume` et `--from-pr` ?**

R : Ces trois options de reprise répondent à des usages distincts :

| Commande | Comportement |
|---|---|
| `--continue` | Reprend directement la conversation la plus récente |
| `--resume` | Ouvre un sélecteur interactif avec recherche (`/`), aperçu (`P`), renommage (`R`) et filtrage par branche (`B`) |
| `--from-pr <numéro>` | Reprend la session associée à une PR précise |

Les sessions sont stockées par répertoire de projet. Le sélecteur `/resume` affiche les sessions interactives du même dépôt Git (y compris ses worktrees). Les sessions créées via `claude -p` ou via le SDK n'apparaissent pas dans le sélecteur, mais peuvent être reprises explicitement avec `claude --resume <session-id>`.

**Conseil** : lorsque vous menez plusieurs tâches de front, donnez des noms descriptifs à vos sessions (avec `--name` ou `/rename`) pour les retrouver facilement par la suite.

**Q : Y a-t-il une limite de taille pour l'entrée en mode pipe ?**

R : C'est généralement suffisant. Pour une entrée très volumineuse, il vaut mieux indiquer le chemin du fichier dans le prompt afin que Claude le lise lui-même plutôt que d'envoyer tout le contenu via un pipe.

---

## 5. Résumé

Common Workflows fait partie des pages de documentation Claude Code les plus consultées. Ses 17 workflows couvrent la grande majorité des situations du quotidien ; voici les 5 à maîtriser en priorité :

1. **Plan Mode** : planifier avant toute modification complexe afin d'éviter une erreur de direction et des retours en arrière coûteux
2. **Thinking Mode + ultrathink** : activer une réflexion approfondie face aux décisions d'architecture et aux bugs complexes
3. **Git Worktrees** : développer en parallèle sans conflits, avec création et nettoyage automatiques
4. **Intégration par pipes Unix** : brancher Claude dans des scripts CI pour automatiser la revue de code
5. **Tâches planifiées** : quatre modes au choix selon le besoin, du cloud au polling dans la session active

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Bonnes pratiques Claude Code](/fr/2026/03/24/ai-tools/official-docs/best-practices/)
- Article suivant : [Lecture approfondie de la doc officielle : Comment Claude mémorise votre projet](/fr/2026/03/22/ai-tools/official-docs/memory/)

---

*Article basé sur la lecture approfondie de [Common Workflows - Claude Code Docs](https://code.claude.com/docs/fr/common-workflows)*

*Dernière mise à jour : 2026-04-09*
