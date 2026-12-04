---
title: "Lecture approfondie de la doc officielle : Agent Skills (extension de compétences)"
date: 2026-03-21 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - Skills et Plugins
categories: [Outils IA]
series: claude-code
series_index: 9
description: "Les Skills constituent le mécanisme d'extension modulaire des capacités de Claude Code : définis via un fichier SKILL.md, ils sont détectés automatiquement par Claude ou invoqués manuellement par l'utilisateur. Cet article détaille le flux de création, la configuration du frontmatter, le passage de paramètres, l'injection dynamique de contexte et l'exécution isolée en Subagent."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/fr/skills
---

> 💬 hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code.

---

## 1. Que sont les Skills ?

Les Skills (compétences) constituent le mécanisme d'extension modulaire des capacités de Claude Code. Le principe est simple : vous rédigez un fichier `SKILL.md` qui regroupe des connaissances métier ou des procédures opérationnelles ; Claude le lit et l'applique automatiquement dans les situations pertinentes, et vous pouvez aussi le déclencher manuellement via `/skill-name`.

Quelques points essentiels :

- **Pilotés par `SKILL.md`** : le cœur de chaque Skill est un simple fichier Markdown que Claude ajoute à sa boîte à outils et charge automatiquement au besoin ;
- **Fusion des commandes personnalisées** : les anciennes commandes personnalisées (`.claude/commands/`) ont été intégrées aux Skills. Les anciens fichiers continuent de fonctionner, mais les Skills offrent des capacités nettement plus riches : organisation multi-fichiers, contrôle d'invocation et découverte automatique ;
- **Standard ouvert** : les Skills respectent le standard ouvert Agent Skills, ce qui signifie qu'un même ensemble de fichiers Skill peut être réutilisé dans plusieurs outils IA compatibles, sans se limiter à Claude Code.

<!-- more -->

---

## 2. Lecture approfondie du guide officiel

### 2.1 Skills intégrés et emplacements de stockage

Claude Code inclut 5 Skills intégrés (bundled Skills), disponibles dans chaque session. Reposant sur des prompts (*prompt-based*), ils fournissent à Claude des modes opératoires détaillés :

| Skill | Rôle | Exemple |
|-------|------|---------|
| `/batch` | Orchestre des modifications d'envergure en parallèle, les découpe en unités indépendantes et ouvre une PR pour chacune | `/batch migrate src/ from Solid to React` |
| `/claude-api` | Charge la documentation de référence de l'API Claude (Python, TS, Java, Go, etc.) | S'active automatiquement lors de l'import du paquet `anthropic` |
| `/debug` | Active les journaux de débogage et diagnostique les incidents | `/debug connection timeout` |
| `/loop` | Exécute un prompt de manière répétée à intervalle régulier | `/loop 5m check if the deploy finished` |
| `/simplify` | Passe en revue les fichiers récemment modifiés pour repérer les problèmes de qualité de code | `/simplify focus on memory efficiency` |

**Emplacements de stockage et ordre de priorité**

Les Skills se répartissent en quatre niveaux selon leur emplacement de stockage ; un niveau de priorité supérieur l'emporte sur un niveau inférieur :

| Niveau | Chemin | Portée |
|--------|--------|--------|
| Entreprise | Configuration via les paramètres gérés | Tous les utilisateurs de l'organisation |
| Personnel | `~/.claude/skills/<skill-name>/SKILL.md` | Tous vos projets |
| Projet | `.claude/skills/<skill-name>/SKILL.md` | Uniquement ce projet |
| Plugin | `<plugin>/skills/<skill-name>/SKILL.md` | Partout où le plugin est activé |

Les Skills issus de plugins utilisent l'espace de noms `plugin-name:skill-name`, ce qui évite tout conflit avec un Skill portant le même nom à un autre niveau.

**Découverte automatique en Monorepo**

Dans un Monorepo, Claude Code découvre automatiquement les Skills présents dans les répertoires `.claude/skills/` imbriqués :

```text
my-monorepo/
├── .claude/skills/           # skills à la racine
├── packages/
│   ├── frontend/
│   │   └── .claude/skills/   # skills dédiés au frontend
│   └── backend/
│       └── .claude/skills/   # skills dédiés au backend
```

Lorsque vous éditez des fichiers dans `packages/frontend/`, Claude charge à la fois les Skills de la racine et ceux du répertoire `frontend`. Les Skills situés dans les répertoires ajoutés via `--add-dir` sont également chargés automatiquement, avec détection des changements en temps réel : inutile de redémarrer Claude Code après avoir modifié un fichier Skill.

### 2.2 Créer un Skill et configurer le frontmatter

**Création en trois étapes :**

```bash
# Étape 1 : créer le répertoire de la Skill
mkdir -p .claude/skills/my-skill

# Étape 2 : rédiger SKILL.md (frontmatter + contenu markdown)
# Étape 3 : tester (invocation automatique ou déclenchement manuel via /my-skill)
```

Voici un exemple complet de Skill dédié au déploiement en production :

```markdown
---
name: deploy
description: Deploy the application to production
disable-model-invocation: true
---

Deploy $ARGUMENTS to production:

1. Run the test suite
2. Build the application
3. Push to the deployment target
4. Verify the deployment succeeded
```

Dans cet exemple, `disable-model-invocation: true` garantit que Claude ne déclenchera jamais un déploiement de lui-même : il ne s'exécute que lorsque vous saisissez manuellement `/deploy`, ce qui évite toute fausse manipulation.

**Référence complète des champs du frontmatter :**

| Champ | Requis | Description |
|-------|--------|-------------|
| `name` | Non | Nom affiché (lettres minuscules, chiffres et tirets, 64 caractères max) ; utilise le nom du répertoire s'il est omis |
| `description` | Recommandé | Description de la fonction et des cas d'usage ; Claude s'appuie dessus pour décider quand charger automatiquement le Skill — à remplir impérativement |
| `argument-hint` | Non | Indication d'autocomplétion, par exemple `[issue-number]` ou `[filename] [format]` |
| `disable-model-invocation` | Non | `true` = empêche Claude d'invoquer le Skill automatiquement ; déclenchement manuel uniquement via `/skill-name` |
| `user-invocable` | Non | `false` = masque le Skill dans le menu `/`, utile pour les Skills de connaissances de fond |
| `allowed-tools` | Non | Liste des outils utilisables sans demande d'autorisation tant que le Skill est actif ; prend en charge les jokers comme `Bash(gh *)` |
| `model` | Non | Modèle utilisé lorsque le Skill est actif |
| `effort` | Non | Niveau d'effort : `low`/`medium`/`high`/`max`, remplace le réglage de la session |
| `context` | Non | Défini sur `fork` pour exécuter le Skill dans le contexte isolé d'un Subagent dédié |
| `agent` | Non | Type de Subagent utilisé avec `context: fork` : `Explore`/`Plan`/`general-purpose`/personnalisé |
| `hooks` | Non | Configuration de Hooks limitée au cycle de vie de ce Skill |

**Matrice de contrôle d'invocation**

Deux champs clés du frontmatter se combinent pour offrir trois modes d'invocation :

| Configuration | Invocable par l'utilisateur | Invocable par Claude | Scénario typique |
|---------------|-----------------------------|----------------------|------------------|
| (Par défaut) | Oui | Oui | Outils génériques, utilisables automatiquement ou manuellement |
| `disable-model-invocation: true` | Oui | Non | Opérations sensibles comme un déploiement ou une suppression |
| `user-invocable: false` | Non | Oui | Connaissances de contexte, conventions de code |

**Choisir le type de contenu**

Le contenu d'un Skill se divise en deux catégories : le **contenu de référence** — connaissances telles que les conventions de code ou les contrats d'API, exécuté en ligne afin que Claude l'intègre directement dans la conversation en cours ; et le **contenu orienté tâche** — opérations étape par étape comme un déploiement ou de la génération de code, généralement associé à `context: fork` pour s'exécuter dans un environnement isolé et éviter de polluer le contexte principal.

### 2.3 Passage de paramètres et injection dynamique de contexte

**Variables de substitution de chaînes**

| Variable | Description |
|----------|-------------|
| `$ARGUMENTS` | Ensemble des arguments transmis lors de l'invocation |
| `$ARGUMENTS[N]` ou `$N` | Accès à un argument précis par son index, par exemple `$0` (premier), `$1` (deuxième) |
| `${CLAUDE_SESSION_ID}` | Identifiant de la session en cours, utile pour générer des identifiants uniques |
| `${CLAUDE_SKILL_DIR}` | Chemin du répertoire contenant le Skill, pratique pour référencer des scripts et fichiers joints |

Lors de l'exécution de `/migrate-component SearchBar React Vue` : `$0` → `SearchBar`, `$1` → `React`, `$2` → `Vue`.

**Injection dynamique de contexte**

La syntaxe `` !`command` `` est la fonctionnalité phare des Skills. Elle exécute une commande shell **avant** que Claude ne reçoive le contenu, puis remplace le marqueur par sa sortie afin d'injecter des données en temps réel :

```markdown
---
name: pr-summary
description: Summarize changes in a pull request
context: fork
agent: Explore
allowed-tools: Bash(gh *)
---

## Pull request context
- PR diff: !`gh pr diff`
- PR comments: !`gh pr view --comments`
- Changed files: !`gh pr diff --name-only`

## Your task
Summarize this pull request, focusing on:
1. What changed and why
2. Potential risks or issues
3. Suggested improvements
```

Flux d'exécution : chaque `` !`command` `` s'exécute immédiatement → sa sortie remplace le marqueur dans le corps du Skill → Claude reçoit un prompt complet enrichi des données réelles de la PR. Combiné à `context: fork` et `agent: Explore`, l'ensemble de l'analyse se déroule dans un Subagent isolé en lecture seule.

**Comparaison de la collaboration entre Skills et Subagents**

| Critère | Skills | Subagents |
|---------|--------|-----------|
| Définition | `SKILL.md` + frontmatter | Fichiers `.md` dans le répertoire `.claude/agents/` |
| Invocation | Chargement automatique ou déclenchement manuel via `/name` | Référencés via les champs `context: fork` + `agent` |
| Contexte | En ligne par défaut, ou isolé via `fork` | Toujours exécutés dans un contexte isolé |
| Cas d'usage | Injection de connaissances + orchestration de tâches | Exécution de tâches complexes et autonomes |
| Contrôle des permissions | Champ `allowed-tools` | Spécifié dans la définition de l'agent |

Les deux mécanismes s'imbriquent naturellement : un Skill peut invoquer un Subagent via `context: fork` + `agent`, et ce Subagent peut à son tour charger ses propres Skills.

**Contrôle des permissions**

Dans `/permissions`, vous pouvez définir avec précision quels Skills sont autorisés à s'exécuter :

```yaml
# Désactiver toutes les Skills
Skill

# Autoriser uniquement certaines Skills
Skill(commit)
Skill(review-pr *)

# Refuser certaines Skills
Skill(deploy *)
```

`Skill(name)` effectue une correspondance exacte, tandis que `Skill(name *)` applique une correspondance par préfixe avec arguments. Si les Skills se déclenchent trop souvent ou que le chargement de leurs descriptions dépasse le budget alloué, vous pouvez relever la limite de caractères :

```bash
export SLASH_COMMAND_TOOL_CHAR_BUDGET=20000
```

---

## 3. Retours d'expérience de hippo

> 💬 hippo : Voici les enseignements tirés de mon utilisation sur des projets réels :

### 3.1 Organiser les Skills au niveau du projet

Dans le dépôt de mon blog, `.claude/skills/` regroupe plusieurs Skills : `doc-writer` (réécriture de documentation), `evaluator` (évaluation d'articles) et `planner` (planification éditoriale). À l'usage, j'ai mesuré l'importance du choix de l'emplacement de stockage : ces Skills sont placés au niveau du projet (`.claude/skills/`) plutôt qu'au niveau personnel (`~/.claude/skills/`), car ils sont étroitement liés à la structure du dépôt. En travail d'équipe, les autres contributeurs peuvent ainsi en profiter directement.

### 3.2 Exécution isolée avec `context: fork`

Dans le système d'évaluation, le Skill `evaluator` combine `context: fork` et un agent personnalisé afin d'exécuter la logique de notation dans un environnement isolé. Toutes les lectures de fichiers et calculs intermédiaires restent en dehors de la conversation principale, qui demeure propre et ne reçoit que la note finale ainsi que les recommandations. Avant d'activer `context: fork`, une seule passe d'évaluation faisait exploser la consommation de tokens de la conversation principale ; l'isolation a définitivement réglé le problème.

### 3.3 Verrouiller les permissions avec `allowed-tools`

Le Skill `doc-writer` définit `allowed-tools: Bash(gh *)` pour restreindre l'accès aux outils, garantissant qu'il ne peut exécuter que des opérations liées à Git sans risquer de modifier par erreur la configuration d'évaluation ou d'autres fichiers du projet. C'est nettement plus fin qu'une règle globale dans `/permissions` : l'autorisation n'est accordée que pendant l'exécution du Skill, puis révoquée automatiquement dès qu'il se termine.

---

## 4. Questions fréquentes

**Q : Que faire si un Skill ne se déclenche pas automatiquement ?**

Vérifiez que le champ `description` contient bien les mots-clés qu'un utilisateur formulerait naturellement. Exécutez `What skills are available?` pour confirmer que le Skill est bien détecté. Vous pouvez aussi reformuler votre demande pour vous rapprocher de la formulation de `description`. Si vous préférez un contrôle strictement manuel, ajoutez `disable-model-invocation: true` et invoquez-le directement avec `/skill-name`.

**Q : Quel est le lien entre les Skills et l'ancien répertoire `.claude/commands/` ?**

Les commandes personnalisées ont été fusionnées dans les Skills. Les anciens fichiers `.claude/commands/` continuent de fonctionner, mais les Skills apportent davantage de fonctionnalités : organisation multi-fichiers, contrôle d'invocation via le frontmatter et découverte automatique. Pour tout nouveau projet, mieux vaut adopter directement les Skills.

**Q : Pourquoi Claude ne voit-il pas tous mes Skills ?**

Le budget de caractères alloué au chargement des descriptions de Skills dans le contexte est dynamique (2 % de la fenêtre de contexte, avec une valeur de repli de 16 000 caractères). Exécutez `/context` pour vérifier si des Skills sont signalés comme exclus. Vous pouvez surcharger cette limite via une variable d'environnement : `export SLASH_COMMAND_TOOL_CHAR_BUDGET=20000`.

---

## 5. Résumé

Les Skills constituent le mécanisme d'extension central de Claude Code ; il suffit de maîtriser trois points clés pour en tirer parti :

1. **`SKILL.md` + frontmatter** : un seul fichier suffit pour définir connaissances et comportements, tandis que le frontmatter contrôle les modes d'invocation et les permissions ;
2. **Injection dynamique `` !`command` ``** : exécute une commande shell avant l'envoi pour injecter des données en temps réel, faisant du Skill bien plus qu'un texte statique ;
3. **Isolation via `context: fork`** : délègue les tâches complexes à un Subagent afin de préserver la propreté du contexte de la conversation principale.

Mieux vaut commencer par un Skill de référence simple (comme les conventions de code de l'équipe), avant de passer à des Skills orientés tâche (comme l'automatisation du déploiement). La qualité d'un Skill repose en grande partie sur la précision de sa `description` : c'est elle qui détermine directement quand Claude choisit de le charger automatiquement.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Comment Claude mémorise votre projet](/fr/2026/03/22/ai-tools/official-docs/memory/)
- Article suivant : [Lecture approfondie de la doc officielle : Référence des Hooks](/fr/2026/03/27/ai-tools/official-docs/hooks/)

---

*Article basé sur la lecture approfondie de [Agent Skills - Claude Code Docs](https://code.claude.com/docs/fr/skills)*

*Dernière mise à jour : 2026-03-31*
