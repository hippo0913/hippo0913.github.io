---
title: "Lecture approfondie de la doc officielle : Bonnes pratiques Claude Code"
date: 2026-03-24 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - Workflow et prise en main
categories: [Outils IA]
series: claude-code
series_index: 6
description: "Lecture approfondie de la documentation officielle sur les bonnes pratiques de Claude Code : gestion de la Context Window comme fil conducteur, développement piloté par la vérification, configuration de l'environnement (CLAUDE.md, Skills, Hooks, MCP, Plugins), gestion de session, mode non interactif, sessions parallèles et retours d'expérience pour éviter les schémas d'échec courants."
cover: /img/covers/claude-workflow.webp
source_url: https://code.claude.com/docs/fr/best-practices
---

> hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code. Les bonnes pratiques ne sont pas un « manuel à apprendre par cœur », mais un « aide-mémoire » — parcourez-le une première fois, puis revenez-y dès qu'un problème se présente.

---

## 1. La contrainte fondamentale des bonnes pratiques

Claude Code est un **environnement de codage agentique** (Agentic Coding Environment). Contrairement à un chatbot classique, il peut lire des fichiers, exécuter des commandes, modifier du code et **résoudre des problèmes de manière autonome**, que vous le surveilliez ou que vous vous absentiez. Votre rôle passe ainsi de « écrire du code » à « décrire ce que vous voulez et laisser Claude faire ».

Mais une contrainte fondamentale traverse l'ensemble des bonnes pratiques :

**La Context Window (fenêtre de contexte) est votre ressource la plus précieuse. Conversations, lectures de fichiers et sorties de commandes consomment toutes des tokens ; une fois saturée, les performances se dégradent.**

La Context Window conserve l'intégralité de l'historique de votre conversation : chaque message, chaque fichier lu par Claude et chaque sortie de commande. Une seule exploration de base de code peut consommer des dizaines de milliers de tokens. Lorsqu'elle approche de la saturation, Claude commence à « oublier » les instructions initiales et à commettre davantage d'erreurs. Presque toutes les bonnes pratiques se résument à une seule phrase : **exploiter efficacement la Context Window.**

<!-- more -->

---

## 2. Permettre à Claude de se vérifier + explorer avant de coder

### 2.1 Développement piloté par la vérification

Lorsque Claude peut **vérifier lui-même** son travail (lancer des tests, comparer des captures d'écran, exécuter un linter), ses résultats s'améliorent nettement. Sinon, vous devenez l'unique boucle de rétroaction et devez lui signaler chaque erreur manuellement.

| Stratégie | Avant | Après |
|-----------|-------|-------|
| **Fournir des critères de vérification** | « Implémente une fonction pour valider une adresse e-mail » | « Écris la fonction validateEmail. Tests : test@example.com renvoie true, invalid renvoie false. Lance les tests après l'implémentation » |
| **Vérification visuelle de l'UI** | « Rends le tableau de bord plus joli » | « [Coller la maquette] Implémente ce design. Une fois terminé, prends une capture d'écran pour comparer, liste les écarts et corrige-les » |
| **Résoudre la cause racine** | « Le build échoue » | « Le build échoue avec l'erreur : [coller le message d'erreur]. Corrige et vérifie que le build passe ; traite la cause racine au lieu de simplement masquer l'erreur » |

**Choix de la méthode de vérification :**

| Méthode de vérification | Cas d'usage | Exemples |
|-------------------------|-------------|----------|
| Suite de tests | Développement de fonctionnalités, correction de bugs | `npm test`, `pytest` |
| Linter | Conventions de code | `eslint`, `prettier --check` |
| Vérification de types | Langages typés | `tsc --noEmit` |
| Comparaison de captures d'écran | Développement UI | Capture automatique comparée à la maquette |
| Commandes Shell | Vérifications génériques | `grep`, `diff`, `curl` |

### 2.2 Workflow en quatre étapes

Demander directement à Claude d'écrire du code mène souvent à du code qui « résout le mauvais problème ». La documentation officielle recommande un workflow en quatre étapes :

| Étape | Action | Description |
|-------|--------|-------------|
| 1. Exploration | Claude découvre d'abord la base de code | Lire les fichiers pertinents et comprendre les modèles existants |
| 2. Planification | Élaborer un plan d'implémentation | Utiliser Plan Mode (`Shift+Tab`) pour séparer la planification de l'exécution |
| 3. Exécution | Coder selon le plan | Mettre en œuvre les modifications |
| 4. Vérification | Lancer les tests de validation | S'assurer que les changements sont corrects |

> hippo : L'astuce que j'utilise le plus souvent consiste à lui demander de « présenter son plan d'abord » : il explique comment il compte s'y prendre, et il ne passe à l'action qu'après ma validation. Cela évite énormément de retours en arrière.

---

## 3. Techniques de prompting et apport de contexte

Claude sait déduire vos intentions, mais il ne lit pas dans les pensées. Référencer des fichiers précis, mentionner les contraintes et pointer vers les conventions existantes fait toute la différence.

### 3.1 Tableau comparatif d'amélioration des prompts

| Stratégie | Avant | Après |
|-----------|-------|-------|
| **Délimiter le périmètre** | « Ajoute des tests pour foo.py » | « Écris des tests pour foo.py couvrant le cas limite d'un utilisateur déconnecté, sans mock » |
| **Pointer vers la source** | « Pourquoi cette API est-elle si bizarre ? » | « Consulte l'historique git de ExecutionFactory et résume comment son API s'est construite » |
| **S'appuyer sur un modèle existant** | « Ajoute un widget calendrier » | « Regarde comment HotDogWidget.php est implémenté sur la page d'accueil et crée un widget calendrier sur le même modèle » |
| **Décrire les symptômes** | « Corrige le bug de connexion » | « La connexion échoue après expiration de session. Vérifie la logique de rafraîchissement du token dans src/auth/, écris d'abord un test qui échoue puis corrige » |

### 3.2 Comment fournir un contexte riche

| Méthode | Description | Exemple |
|---------|-------------|---------|
| Mentionner un fichier avec `@` | Indiquer à Claude le fichier précis à lire | `@src/auth/login.py` |
| Coller une image | Coller directement une maquette ou une capture d'écran | Copier/glisser-déposer dans le terminal |
| Fournir une URL | Documentation et références d'API | Autoriser le domaine via `/permissions` |
| Injecter des données par pipe | Envoyer directement le contenu d'un fichier | `cat error.log \| claude` |
| Laisser Claude récupérer les données lui-même | Utiliser Bash ou des outils MCP pour lire les ressources | « Récupère xxx avec Bash » |

**L'intérêt des prompts ouverts :** lorsque vous souhaitez voir comment Claude appréhende un problème, des questions ouvertes telles que « Qu'améliorerais-tu dans ce fichier ? » permettent souvent de mettre au jour des points auxquels vous n'aviez pas pensé.

---

## 4. Configurer votre environnement

Quelques réglages suffisent pour rendre Claude Code plus efficace dans **toutes vos sessions**. C'est l'étape au meilleur retour sur investissement.

### 4.1 CLAUDE.md : le support de contexte persistant

Chargé automatiquement à chaque conversation, `CLAUDE.md` est l'outil central pour expliquer à Claude « comment fonctionne ce projet ». Principe directeur : **n'y mettez que ce que Claude ne peut pas déduire seul**.

```markdown
# Code style
- Use ES modules (import/export) syntax, not CommonJS (require)
- Destructure imports when possible (eg. import { foo } from 'bar')

# Workflow
- Be sure to typecheck when you're done making a series of code changes
- Prefer running single tests, and not the whole test suite, for performance
```

**À inclure vs à exclure :**

| À inclure | À exclure |
|-----------|-----------|
| Commandes Bash que Claude ne peut pas deviner | Informations directement lisibles dans le code |
| Style de code différent des conventions par défaut | Conventions standard du langage |
| Instructions de test et lanceur de tests privilégié | Documentation API détaillée (mettez plutôt un lien) |
| Conventions du dépôt (nommage de branches, règles de PR) | Informations qui changent fréquemment |
| Particularités de l'environnement de dev (variables d'env requises) | Description fichier par fichier de la base de code |

> hippo : Pour chaque ligne de `CLAUDE.md`, posez-vous la question : « Si je la supprime, Claude risque-t-il de faire une erreur ? » Si non, supprimez-la. Un `CLAUDE.md` trop verbeux conduit Claude à ignorer vos instructions vraiment importantes. J'y avais autrefois entassé une page entière de présentation du projet, et Claude s'est mis à moins bien suivre mes consignes.

**Emplacements et importation de fichiers :**

| Emplacement | Portée |
|-------------|--------|
| `~/.claude/CLAUDE.md` | Niveau utilisateur, actif dans toutes les sessions |
| `./CLAUDE.md` | Niveau projet, versionné dans git et partagé avec l'équipe |
| Répertoire parent / sous-répertoire | Prise en charge des monorepos, chargement à la demande des sous-répertoires |

Utilisez la syntaxe `@path/to/import` pour référencer d'autres fichiers :

```markdown
See @README.md for project overview and @package.json for available npm commands.
- Git workflow: @docs/git-instructions.md
- Personal overrides: @~/.claude/my-project-instructions.md
```

### 4.2 Skills : des modules de connaissances chargés à la demande

Les Skills complètent `CLAUDE.md` : là où `CLAUDE.md` est chargé à chaque session, les Skills sont **chargés à la demande**, sans gonfler le contexte. Ils conviennent parfaitement aux connaissances métier ponctuelles et aux workflows réutilisables.

```markdown
# .claude/skills/fix-issue/SKILL.md
---
name: fix-issue
description: Fix a GitHub issue
disable-model-invocation: true
---
Analyze and fix the GitHub issue: $ARGUMENTS.
1. Use `gh issue view` to get the issue details
2. Understand the problem described in the issue
3. Search the codebase for relevant files
4. Implement the necessary changes
5. Write and run tests to verify the fix
6. Create a descriptive commit message
7. Push and create a PR
```

| Champ Front Matter du Skill | Description |
|-----------------------------|-------------|
| `name` | Nom du Skill |
| `description` | Description utilisée par Claude pour décider quand l'activer |
| `disable-model-invocation` | Défini à `true` pour empêcher l'invocation automatique par le modèle |

### 4.3 Subagents : des enquêteurs avec un contexte isolé

Les Subagents s'exécutent dans une **Context Window indépendante**, ce qui les rend idéaux pour les investigations de grande ampleur sans polluer la conversation principale. C'est l'un des outils de gestion du contexte les plus puissants.

```markdown
# .claude/agents/security-reviewer.md
---
name: security-reviewer
description: Reviews code for security vulnerabilities
tools: Read, Grep, Glob, Bash
model: opus
---
You are a senior security engineer. Review code for:
- Injection vulnerabilities (SQL, XSS, command injection)
- Authentication and authorization flaws
- Secrets or credentials in code
- Insecure data handling
Provide specific line references and suggested fixes.
```

| Champ Front Matter du Subagent | Description |
|--------------------------------|-------------|
| `name` | Nom de l'agent |
| `description` | Indique dans quels cas l'utiliser |
| `tools` | Liste des outils autorisés |
| `model` | Modèle attribué (par exemple `opus`) |

### 4.4 Hooks, serveurs MCP, Plugins et permissions

Les **Hooks** permettent d'exécuter automatiquement des scripts lors d'événements précis, par exemple prendre une capture d'écran de vérification après chaque modification de fichier. Configurez-les dans `.claude/settings.json` et utilisez `/hooks` pour consulter la configuration active.

Les **serveurs MCP** (Model Context Protocol, protocole standard reliant l'IA à des outils externes) permettent à Claude d'interagir avec des API tierces, des bases de données et d'autres ressources externes.

Les **Plugins** fournissent des extensions prêtes à l'emploi, empaquetées à l'avance.

**Les trois modes de permissions :**

| Mode | Description | Cas d'usage |
|------|-------------|-------------|
| Auto mode | Un classifieur examine les commandes et ne bloque que celles présentant un risque | Vous faites confiance à la direction de la tâche et voulez réduire les confirmations |
| Liste d'autorisation | Autoriser explicitement certains outils | `npm run lint`, `git commit` |
| Sandbox | Isolation au niveau du système d'exploitation | Environnements à haut risque |

**Initialisation rapide :** exécutez `/init` pour que Claude analyse automatiquement votre projet et génère une première ébauche de `CLAUDE.md` — le meilleur point de départ pour un nouveau projet.

### 4.5 Outils CLI

Les outils CLI constituent le moyen le plus économe en contexte pour interagir avec des services externes :

```bash
# Intégration GitHub
brew install gh  # Claude sait utiliser gh pour créer des issues, des PR et lire les commentaires

# Même pour un outil peu familier, vous pouvez laisser Claude apprendre à l'utiliser
# "Use 'foo-cli-tool --help' to learn about it, then use it to solve A, B, C."
```

---

## 5. Gestion de session et mise à l'échelle par automatisation

### 5.1 Gérer activement le contexte

| Opération | Description |
|-----------|-------------|
| `/clear` | Réinitialise complètement la Context Window entre deux tâches |
| `/compact <instruction>` | Pilote la compression, par exemple `/compact Focus on the API changes` |
| `Esc` + `Esc` → Summarize from here | Compresse une partie de la conversation tout en conservant le contexte initial |
| `/btw` | Question rapide dont la réponse n'entre pas dans l'historique — posée et oubliée, sans consommer de contexte |
| Compression automatique | À l'approche de la limite, Claude résume automatiquement les éléments essentiels |

**Principe clé :** si vous corrigez Claude plus de deux fois sur le même problème, le contexte est déjà saturé de tentatives ratées. Exécutez `/clear` et repartez sur un nouveau prompt intégrant ce que vous avez appris.

**Personnaliser le comportement de compression** — ajoutez dans `CLAUDE.md` :

```markdown
When compacting, always preserve the full list of modified files and any test commands
```

### 5.2 Enquêter sur le code avec des Subagents

Lorsque Claude explore une base de code, il lit un grand nombre de fichiers qui consomment tous votre contexte. Confiez cette tâche à un Subagent :

```text
Use subagents to investigate how our authentication system handles token
refresh, and whether we have any existing OAuth utilities I should reuse.
```

Le Subagent mène son enquête dans un contexte isolé et ne vous renvoie qu'un résumé — la Context Window de la conversation principale reste propre.

### 5.3 Mode non interactif et sessions parallèles

```bash
# Requête ponctuelle
cat error.log | claude -p "Explain these errors"

# Sortie structurée pour l'intégration dans des scripts
claude -p "List all API endpoints" --output-format json

# Corrections par lots en mode de permissions automatiques
claude --permission-mode auto -p "fix all lint errors"

# Reprendre une conversation
claude --continue    # Reprendre la conversation la plus récente
claude --resume      # Choisir parmi les conversations récentes
```

**Stratégies de parallélisation multi-sessions :**

| Méthode | Description |
|---------|-------------|
| Application Desktop | Plusieurs sessions locales, chacune disposant de son propre worktree |
| Version Web | Exécution sur des machines virtuelles isolées |
| Writer/Reviewer | Une session écrit le code, une autre le relit — un contexte neuf garantit une revue plus objective |
| Agent teams | Coordination automatique de plusieurs sessions partageant tâches et chef d'équipe |

> hippo : J'utilise justement le modèle Writer/Reviewer pour rédiger mes articles de blog : une session se charge de la rédaction, une autre relit et note le texte. La session de revue n'a pas le biais de « son propre code », ce qui rend ses retours bien plus sincères.

---

## 6. Éviter les schémas d'échec et retours d'expérience de hippo

### 6.1 Les cinq schémas d'échec courants

| Schéma d'échec | Symptôme | Solution |
|----------------|----------|----------|
| **Session fourre-tout (kitchen sink)** | Une seule session accumule des tâches sans rapport, noyant le contexte sous le bruit | Utiliser `/clear` entre deux tâches indépendantes |
| **Corrections en boucle** | Après deux corrections, l'erreur persiste et le contexte est pollué par les pistes ratées | Exécuter `/clear` dès le deuxième échec et rédiger un meilleur prompt initial |
| **CLAUDE.md obèse** | Trop de règles : Claude en ignore la moitié | Élaguer sans pitié ; ne pas écrire ce que Claude fait déjà correctement |
| **Écart confiance-vérification** | Le résultat semble correct en surface mais échoue sur les cas limites | Toujours fournir une vérification (tests, scripts, captures d'écran) |
| **Exploration sans fin** | Une « enquête » sans périmètre amène Claude à lire des centaines de fichiers | Restreindre étroitement le périmètre d'investigation ou déléguer à un Subagent |

### 6.2 Pièges rencontrés par hippo

> hippo : Voici de vrais pièges rencontrés sur le terrain, rien d'inventé.

**Piège 1 : Demander à Claude d'« optimiser les performances de tout le projet »**

Résultat : il a touché à quantité de fichiers qu'il ne fallait pas modifier, et certaines « optimisations » ont introduit de nouveaux bugs.

La bonne approche — optimiser une seule fonction à la fois :

```text
Optimise uniquement la fonction debounce dans src/utils/debounce.ts.
Critère de succès : réduire le temps d'exécution d'au moins 50 % tout en gardant tous les tests existants au vert.
```

**Piège 2 : Corriger en boucle dans la même session**

Claude fait une erreur -> je corrige -> il refait une erreur -> je recorrige -> le contexte est rempli d'historiques d'erreurs -> Claude devient de plus en plus confus.

La bonne approche — exécuter `/clear` dès la deuxième correction, puis repartir d'un nouveau prompt intégrant les enseignements tirés.

**Piège 3 : Surcharger `CLAUDE.md` de contenu**

J'avais mis plus de deux cents lignes de présentation du projet dans `CLAUDE.md`, et Claude s'est mis à moins bien m'écouter : noyé dans un texte trop long, il ne distinguait plus l'essentiel.

La bonne approche — rester entre 50 et 100 lignes et ne conserver que ce que Claude ne peut pas deviner. Utiliser la syntaxe d'import `@` pour référencer la documentation détaillée au lieu de tout copier-coller dedans.

### 6.3 Mes astuces les plus utilisées

| Astuce | Description |
|--------|-------------|
| « Présente d'abord ton plan » | Lui faire expliquer sa démarche et valider avant qu'il agisse, afin d'éviter de gros retours en arrière |
| « Joue le rôle de reviewer » | Lui demander de relire son propre code ; il repère souvent des détails manqués au premier passage |
| « Pourquoi as-tu écrit ça ainsi ? » | L'interroger sur son raisonnement m'aide à comprendre ses choix et l'incite à prendre du recul |
| Enquête par Subagent | Déléguer les grandes explorations de code à un Subagent pour garder le contexte principal propre |
| Question rapide `/btw` | Poser les petites questions ponctuelles avec `/btw` pour ne pas polluer l'historique de conversation |

---

## En résumé

Le cœur des bonnes pratiques consiste à comprendre que **la Context Window est votre ressource la plus précieuse**. Autour de cette contrainte :

1. **Fournir des moyens de vérification** : permettre à Claude de contrôler son propre travail — tests, linter ou captures d'écran.
2. **Travailler par étapes** : explorer -> planifier -> coder -> vérifier.
3. **Bien configurer son environnement** : `CLAUDE.md` concis et efficace, Skills chargés à la demande, Hooks pour l'automatisation et Subagents pour isoler les enquêtes.
4. **Gérer activement ses sessions** : utiliser fréquemment `/clear`, ainsi que `/compact` et `/btw` pour maîtriser la consommation de contexte.
5. **Éviter les schémas d'échec** : session fourre-tout, corrections en boucle, configuration obèse — sachez les repérer et corrigez le tir immédiatement.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Comment fonctionne Claude Code](/fr/2026/03/25/ai-tools/official-docs/how-claude-code-works/)
- Article suivant : [Lecture approfondie de la doc officielle : Workflows courants](/fr/2026/03/25/ai-tools/official-docs/common-workflows/)

---

*Article basé sur la lecture approfondie de [Best Practices for Claude Code](https://code.claude.com/docs/fr/best-practices)*

*Dernière mise à jour : 2026-03-31*
