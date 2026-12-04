---
title: "Lecture approfondie de la doc officielle : Comment fonctionne Claude Code"
date: 2026-03-25 23:00:00
updated: 2026-04-09 02:15:00
tags:
  - Claude Code
  - Workflow et prise en main
categories: [Outils IA]
series: claude-code
series_index: 5
description: "Claude Code est un framework agentique bâti autour des modèles Claude, qui accomplit ses tâches via une boucle agentique : collecter le contexte, agir, puis vérifier. Comprendre son fonctionnement aide à gérer le contexte, rédiger des prompts efficaces et l'utiliser en toute sécurité."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/fr/how-claude-code-works
---

> hippo : Comprendre comment fonctionne Claude Code vous aide à anticiper son comportement, à rédiger des prompts plus efficaces et à savoir quand lui faire confiance — ou quand rester prudent.

---

## 1. De quoi s'agit-il ?

Claude Code n'est pas un simple outil d'autocomplétion de code, mais un **framework agentique (Agentic Framework)** : il enveloppe les modèles Claude d'un système d'outils, d'une gestion du contexte et d'un environnement d'exécution, transformant ainsi le modèle de langage en un agent capable de coder concrètement.

| Caractéristique | Autocomplétion de code | Codage agentique (Claude Code) |
|---|---|---|
| **Déclenchement** | Vous tapez, il complète | Vous fixez un objectif, il l'exécute |
| **Portée en entrée** | Fichier courant | Base de code complète + historique de conversation |
| **Sortie** | Extraits de code | Exécution complète de la tâche |
| **Capacités** | Écrire du code | Lire et écrire du code, lancer des commandes, déboguer, rechercher sur le Web |

> hippo : Cette distinction est essentielle : donnez-lui un **objectif**, pas des **étapes**. Laissez Claude décider quels outils utiliser et comment les combiner.

<!-- more -->

---

## 2. Lecture approfondie de la documentation officielle

### 2.1 Boucle agentique et système d'outils

Lorsque vous confiez une tâche à Claude, il suit trois phases : **collecter le contexte → agir → vérifier les résultats**. Ces trois phases tournent en boucle jusqu'à l'achèvement de la tâche — et vous pouvez l'interrompre à tout moment pour réorienter son travail.

Prenons l'exemple de « corriger un test en échec » ; Claude déroule automatiquement ce processus :

1. Exécuter la suite de tests pour voir lesquels échouent (outil d'exécution)
2. Lire la sortie d'erreur pour localiser le problème (outil de recherche)
3. Rechercher et lire les fichiers sources concernés (outil de manipulation de fichiers)
4. Modifier les fichiers pour corriger le problème (outil de manipulation de fichiers)
5. Relancer les tests pour valider le correctif (outil d'exécution)

Le résultat de chaque étape alimente la suivante : c'est ainsi que fonctionne concrètement la boucle agentique.

**Les cinq catégories d'outils :**

| Catégorie | Ce qu'elle permet de faire |
|---|---|
| **Opérations sur les fichiers** | Lire, modifier, créer, renommer des fichiers |
| **Recherche** | Trouver des fichiers par motif, rechercher par expression régulière, explorer la base de code |
| **Exécution** | Lancer des commandes shell, démarrer des serveurs, exécuter des tests, utiliser git |
| **Web** | Rechercher sur le Web, récupérer de la documentation, chercher des messages d'erreur |
| **Intelligence du code** | Vérifier les erreurs de typage, aller à la définition, trouver les références |

Au-dessus de ces outils fondamentaux s'ajoutent quatre couches d'extension : **Skills** (compétences personnalisées), **MCP** (protocole d'outils externes), **Hooks** (hooks de cycle de vie) et **Subagents** (sous-agents). Elles ne modifient pas la boucle sous-jacente, mais élargissent le champ d'action de Claude.

### 2.2 Choix du modèle

Claude Code s'appuie sur les modèles Claude pour comprendre le code et raisonner sur vos tâches. Plusieurs modèles sont disponibles, chacun avec ses compromis : **Sonnet** gère très bien la majorité des tâches de codage, tandis qu'**Opus** offre une capacité de raisonnement supérieure pour les décisions d'architecture complexes.

```bash
claude --model <name>    # Spécifier le modèle au démarrage
/model                   # Changer de modèle pendant la session
```

> hippo : Au quotidien, Sonnet suffit largement ; basculez sur Opus lors d'un refactoring complexe ou d'une conception d'architecture, le rapport coût/efficacité est nettement meilleur.

### 2.3 Ce à quoi Claude a accès

Lorsque vous exécutez `claude` dans un répertoire, Claude Code dispose des accès suivants :

- **Votre projet** : les fichiers du répertoire courant et de ses sous-répertoires, ainsi que d'autres emplacements avec votre autorisation
- **Votre terminal** : toutes les commandes que vous pouvez exécuter en ligne de commande — outils de build, git, gestionnaires de paquets, outils système, scripts
- **Votre état git** : la branche courante, les modifications non commitées et l'historique récent des commits
- **Votre fichier CLAUDE.md** : le fichier Markdown stockant les règles, conventions et le contexte du projet
- **La mémoire automatique** : les apprentissages enregistrés automatiquement par Claude au fil du travail (patterns du projet, vos préférences). Les 200 premières lignes ou les 25 Ko initiaux de `MEMORY.md` (selon la limite atteinte en premier) sont chargés au début de chaque session
- **Vos extensions configurées** : serveurs MCP, Skills, Subagents, Claude in Chrome, etc.

> hippo : C'est précisément parce que Claude voit l'ensemble du projet qu'il peut coordonner des modifications sur plusieurs fichiers. C'est radicalement différent d'une autocomplétion limitée au fichier courant.

### 2.4 Environnements d'exécution et interfaces

Claude Code propose trois environnements d'exécution partageant la même boucle agentique sous-jacente :

| Environnement | Où s'exécute le code | Cas d'usage typiques |
|---|---|---|
| **Local** | Votre machine | Mode par défaut, accès complet aux fichiers et outils locaux |
| **Cloud** | VM gérée par Anthropic | Travailler sur des dépôts absents en local, décharger des tâches |
| **Contrôle à distance** | Votre machine, pilotée depuis le navigateur | Utiliser l'interface Web tout en gardant les données en local |

Côté interfaces, outre le terminal, on retrouve l'application Desktop, les extensions IDE, `claude.ai/code`, l'intégration Slack, les pipelines CI/CD, etc. L'interface change, mais la boucle agentique reste identique.

### 2.5 Gestion de session et fenêtre de contexte

**Les sessions sont indépendantes** : chaque nouvelle session démarre avec une fenêtre de contexte vierge, sans historique de conversation. La persistance entre sessions repose sur deux mécanismes : **`CLAUDE.md`** (fichier de règles du projet) et la **mémoire automatique** (les 200 premières lignes ou 25 Ko de `MEMORY.md`, selon la limite atteinte en premier, chargés automatiquement au début de la session).

```bash
# Reprise et bifurcation (fork) de session
claude --continue              # Reprendre la session avec le même ID
claude --resume                # Idem
claude --continue --fork-session  # Bifurquer vers un nouvel ID en conservant l'historique sans interférence

# Gestion du contexte
/context                       # Voir l'occupation du contexte
/compact                       # Compresser manuellement
/compact focus on the API changes  # Compression ciblée, en conservant le contenu spécifié
/mcp                            # Voir le coût en contexte des serveurs MCP
```

**Travailler sur plusieurs branches :** chaque conversation Claude Code est une session liée au répertoire courant. Lors d'une reprise, seules les sessions de ce répertoire sont visibles. Claude voit les fichiers de la branche active : si vous changez de branche, les fichiers changent, mais l'historique de conversation reste intact et Claude se souvient toujours des échanges précédents.

Comme chaque session est liée à un répertoire, vous pouvez utiliser **git worktrees** (qui créent des répertoires indépendants pour différentes branches) afin d'exécuter plusieurs sessions Claude en parallèle.

> hippo : Utiliser les worktrees pour développer en parallèle est très pratique : un worktree où Claude développe une fonctionnalité, un autre où il corrige un bug, sans aucune interférence.

**Stratégie de compression lorsque le contexte se remplit** : à l'approche de la limite de contexte, Claude Code gère l'espace automatiquement : il efface d'abord les anciennes sorties d'outils (comme de longs journaux de tests), puis résume le début de la conversation tout en conservant vos demandes et le code essentiel. Les règles durables doivent figurer dans `CLAUDE.md` plutôt que de reposer sur l'historique de conversation.

Deux moyens de contrôler ce qui est conservé lors de la compression :
1. Ajouter une section « Compact Instructions » dans `CLAUDE.md` pour guider ce qui doit être préservé lors de la compression
2. Exécuter `/compact focus on ...` pour une compression ciblée, comme `/compact focus on the API changes`

Si un fichier ou une sortie d'outil est si volumineux que le contexte se remplit à nouveau immédiatement après chaque résumé, Claude Code arrête la compression automatique après quelques tentatives et renvoie une erreur (*thrashing error*) afin d'éviter une boucle infinie. Exécutez `/context` pour consulter l'occupation du contexte, et `/mcp` pour vérifier le coût en contexte des serveurs MCP.

**Skills vs Subagents — comportement du contexte :**

| Mécanisme | Comportement du contexte | Bonne pratique |
|---|---|---|
| **Skills** | Description chargée en début de session (environ 100 à 500 tokens), contenu chargé à la demande | Définir `disable-model-invocation: true` pour éviter le chargement automatique |
| **Subagents** | Fenêtre de contexte indépendante, n'occupe pas l'espace de la conversation principale | À utiliser pour isoler les grosses tâches (ex. refactoriser tout un module) |

### 2.6 Points de contrôle et permissions

Les **points de contrôle (checkpoints)** sont le filet de sécurité de Claude Code : avant chaque modification de fichier, un instantané est créé automatiquement, et un double appui sur `Esc` permet de revenir au point de contrôle précédent. Attention toutefois : les checkpoints ne couvrent que les fichiers locaux, jamais les commandes shell, les opérations sur base de données ni les appels d'API distants.

**Les quatre modes de permission** (faites-les défiler avec `Shift+Tab`) :

| Mode | Modification de fichiers | Commandes shell | Cas d'usage |
|---|---|---|---|
| **Par défaut** | Demande confirmation | Demande confirmation | Débutants, projets sensibles |
| **Acceptation auto des modifications** | Automatique | Exécute automatiquement les commandes courantes du système de fichiers (`mkdir`, `mv`, etc.), demande confirmation pour le reste | Développement quotidien |
| **Plan Mode** | Interdit | Interdit | Planification de tâches complexes |
| **Mode automatique** | Automatique | Automatique | Préversion de recherche, risque élevé |

```json
// .claude/settings.json - autoriser certaines commandes sans confirmation
{
  "permissions": {
    "allow": [
      "Bash(npm test)",
      "Bash(git status)",
      "Bash(git diff)"
    ]
  }
}
```

```bash
# Spécifier le mode de permissions en ligne de commande
claude --permission-mode plan      # Plan Mode
claude --permission-mode accept    # Accepter automatiquement les modifications
claude --permission-mode default   # Par défaut
```

La configuration des permissions suit trois portées : niveau organisation (`~/.claude/settings.json`) < niveau projet (`.claude/settings.json`) < ligne de commande (`--permission-mode`), chaque niveau supérieur prenant le pas sur le précédent.

---

## 3. Conseils officiels d'utilisation

La documentation officielle s'est enrichie d'une série de conseils pratiques. Voici les points que hippo juge les plus utiles :

### 3.1 Adoptez une approche conversationnelle, sans viser le prompt parfait

Claude Code est conversationnel. Vous n'avez pas besoin d'un prompt parfait : formulez d'abord ce que vous voulez, puis affinez par itérations. La première tentative ne convient pas ? Inutile de tout recommencer : indiquez simplement ce qui ne va pas, Claude s'adaptera. Vous pouvez également l'interrompre à tout moment pour corriger sa direction.

### 3.2 Donnez à Claude de quoi vérifier son travail

Claude obtient de meilleurs résultats lorsqu'il peut vérifier son propre travail. Fournissez-lui des cas de test, collez une capture d'écran de l'interface attendue ou définissez la sortie souhaitée. Pour les tâches visuelles, c'est particulièrement efficace : partagez une maquette et demandez à Claude de la comparer à son implémentation.

### 3.3 Explorer d'abord, implémenter ensuite

Pour les problèmes complexes, séparez l'exploration du codage. Utilisez Plan Mode (`Shift+Tab` deux fois) pour analyser d'abord la base de code, validez le plan, puis passez à l'exécution. Cette approche en deux temps donne de bien meilleurs résultats que de coder directement.

### 3.4 Déléguer plutôt que micro-manager

Voyez-le comme une délégation à un collègue compétent : donnez le contexte et l'orientation, puis faites confiance à Claude pour gérer les détails. Vous n'avez pas besoin de spécifier quels fichiers lire ni quelles commandes lancer, Claude saura en décider lui-même.

---

## 4. Retours d'expérience de hippo

> hippo : Voici les pièges rencontrés sur le terrain et les conseils que j'en ai tirés :

### 4.1 Un contexte saturé mène droit dans le mur

Le plus gros piège dans lequel je suis tombé consiste à « le laisser continuer indéfiniment ». Une fois le contexte saturé, Claude commence à oublier les contraintes initiales et la qualité de ses réponses chute sensiblement.

**Ma solution** : après avoir terminé une grosse fonctionnalité, lancez volontairement `/clear` pour repartir à neuf. Avant de réinitialiser, demandez à Claude de rédiger un résumé d'avancement dans un fichier `.md`, puis faites lire ce fichier à la nouvelle session pour poursuivre. C'est bien plus efficace que de s'entêter dans une session saturée.

### 4.2 L'impact de la précision du prompt

| Prompt vague | Prompt précis |
|---|---|
| « Optimise le code » | « Remplace ce tri en O(n²) par un tri en O(n log n) » |
| « Corrige le bug » | « Corrige le TypeError à la ligne 42 de login.ts, il manque une vérification sur undefined » |
| « Ajoute une fonctionnalité » | « Envoie un e-mail de bienvenue à l'inscription d'un utilisateur en réutilisant le service mailer existant » |

Plus votre prompt initial est précis, moins vous aurez de corrections à apporter.

### 4.3 Explorer avant d'implémenter, et utiliser Plan Mode pour les opérations sensibles

Sur les tâches complexes, j'ai l'habitude d'utiliser Plan Mode pour laisser Claude analyser la base de code et produire un plan, que je relis avant exécution. C'est d'autant plus important pour la configuration de production, les suppressions ou les migrations de base de données : les points de contrôle ne couvrent que les fichiers locaux, tandis que les opérations distantes sont irréversibles.

---

## 5. En résumé

**Principe clé** : donnez des objectifs plutôt que des étapes, gérez bien le contexte et vérifiez toujours les opérations sensibles.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Installer et configurer Claude Code](/fr/2026/03/27/ai-tools/official-docs/claude-setup/)
- Article suivant : [Lecture approfondie de la doc officielle : Bonnes pratiques Claude Code](/fr/2026/03/24/ai-tools/official-docs/best-practices/)

---

*Article basé sur la lecture approfondie de [Comment fonctionne Claude Code](https://code.claude.com/docs/fr/how-claude-code-works)*

*Dernière mise à jour : 2026-04-09*
