---
title: "Lecture approfondie de la doc officielle : Étendre Claude Code"
date: 2026-03-03 23:00:00
updated: 2026-03-31 15:00:00
tags:
  - Claude Code
  - Skills et Plugins
categories: [Outils IA]
series: claude-code
series_index: 26
description: "Les outils intégrés de Claude Code couvrent la majorité des tâches de développement, mais vous pouvez aussi le personnaliser grâce à sa couche d'extension : CLAUDE.md, Skills, Subagents, MCP, Hooks, Plugins, etc. Cet article clarifie le rôle, les différences, la priorité et le coût en contexte des 7 grandes fonctionnalités d'extension."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/fr/features-overview
---

> 💬 hippo : Voici le premier article de la série de lectures approfondies de la documentation officielle de Claude Code. Comprendre d'abord l'architecture globale des extensions permet de savoir quel outil choisir à chaque moment.

---

## 1. De quoi s'agit-il ?

Au cœur de Claude Code se trouve un modèle d'IA capable de raisonner sur le code, accompagné d'une panoplie d'outils intégrés : lecture et écriture de fichiers, recherche dans le code, exécution de commandes et accès réseau. Ces outils intégrés suffisent déjà à couvrir la grande majorité des tâches de développement.

Cet article porte sur la **couche d'extension** : les capacités personnalisées que vous ajoutez volontairement pour transmettre à Claude davantage de connaissances sur le projet, le connecter à des services externes ou automatiser des workflows. Cette couche rassemble 7 grandes fonctionnalités : CLAUDE.md, Skills, Subagents, Agent teams, MCP, Hooks et Plugins. Bien comprendre le positionnement et les cas d'usage de chacune d'elles est la clé pour exploiter Claude Code efficacement.

<!-- more -->

---

## 2. Lecture approfondie du guide officiel

### 2.1 Vue d'ensemble des fonctionnalités d'extension

Ces 7 fonctionnalités interviennent à différentes étapes de la boucle d'agent (Agent Loop, c'est-à-dire le cycle « réflexion – action – observation » exécuté par Claude à chaque instruction). Le tableau ci-dessous en offre une vue synthétique :

| Fonctionnalité | Rôle | Quand l'utiliser | Exemple |
|------|------|----------|------|
| **CLAUDE.md** | Contexte persistant chargé automatiquement à chaque conversation | Conventions du projet, règles du type « toujours faire X » | « Utiliser pnpm au lieu de npm, lancer les tests avant chaque commit » |
| **Skill** | Instructions, connaissances et workflows invocables par Claude | Contenu réutilisable, documentation de référence, tâches répétitives | `/deploy` pour exécuter une checklist de déploiement ; Skill de doc API |
| **Subagent** | S'exécute dans un contexte isolé et ne renvoie qu'un résumé | Isolation de contexte, tâches en parallèle, travailleurs spécialisés | Lire des dizaines de fichiers mais ne renvoyer que les conclusions clés |
| **Agent teams** | Coordonne plusieurs sessions Claude Code indépendantes | Recherche en parallèle, revue multi-rôles, débogage par hypothèses concurrentes | Lancer simultanément trois relecteurs : sécurité, performance et tests |
| **MCP** | Connecte des services externes (Model Context Protocol, un protocole standard permettant à l'IA d'interagir avec des outils externes) | Besoin de données ou d'actions externes | Interroger une base de données, envoyer un message Slack, piloter un navigateur |
| **Hook** | Script déterministe exécuté sur un événement (sans intervention du LLM) | Automatisation prévisible | Lancer automatiquement ESLint après chaque édition de fichier |
| **Plugin** | Couche d'empaquetage regroupant skills, hooks, subagents et MCP en une unité installable | Réutilisation multi-dépôts, distribution à d'autres développeurs | Espace de noms `/my-plugin:review` |

> 💬 hippo : Les **Plugins** constituent la couche d'empaquetage. Ils regroupent des skills, hooks, subagents et serveurs MCP dans une seule unité installable. Les skills d'un plugin disposent d'un espace de noms dédié (comme `/my-plugin:review`), ce qui permet à plusieurs plugins de coexister sans conflit. Si vous souhaitez partager votre configuration avec votre équipe ou la publier sur un marketplace pour d'autres utilisateurs, le Plugin est le bon choix.

### 2.2 Comparaison des fonctionnalités proches

Parmi ces 7 fonctionnalités, plusieurs paires semblent proches au premier abord et prêtent facilement à confusion. Passons-les en revue une par une.

**Skill vs Subagent :**

| Critère | Skill | Subagent |
|------|-------|----------|
| **Nature** | Instructions, connaissances ou workflow réutilisables | Travailleur isolé doté de sa propre fenêtre de contexte |
| **Atout principal** | Partage de contenu entre différents contextes | Isolation de contexte : le travail se fait à part, seul un résumé est renvoyé |
| **Idéal pour** | Documents de référence, workflows invocables (comme `/deploy`) | Tâches lisant de nombreux fichiers, exécution parallèle, rôles spécialisés |

Un Skill peut être **de référence** (apporter des connaissances, comme un guide de style d'API) ou **opérationnel** (déclencher une action, comme `/deploy`).

Lorsque vous avez besoin d'isolation de contexte ou que la fenêtre de contexte de la conversation principale approche de sa limite, utilisez un Subagent. Il peut lire des dizaines de fichiers et lancer de nombreuses recherches, tandis que la conversation principale ne reçoit qu'un résumé synthétique.

**Les deux se combinent** : un Subagent peut précharger des skills précis via le champ `skills:` ; un Skill peut s'exécuter dans un contexte isolé grâce à `context: fork`.

**CLAUDE.md vs Skill :**

| Critère | CLAUDE.md | Skill |
|------|-----------|-------|
| **Mode de chargement** | Chargé automatiquement à chaque session | Chargé à la demande |
| **Import de fichiers** | Oui, via `@path` | Oui, via `@path` |
| **Déclenchement de workflow** | Non | Oui, via `/<name>` |
| **Idéal pour** | Règles à respecter « à chaque fois » | Matériel de référence, workflows déclenchables |

Règle simple : si Claude doit **toujours le savoir**, placez-le dans `CLAUDE.md` ; s'il s'agit d'une référence ou d'un workflow dont vous n'avez besoin que **ponctuellement**, créez un Skill.

**CLAUDE.md vs Rules vs Skills :**

Les trois permettent de stocker des instructions, mais leur mode de chargement diffère :

| Critère | CLAUDE.md | `.claude/rules/` | Skill |
|------|-----------|-------------------|-------|
| **Moment de chargement** | À chaque session | À chaque session, ou à l'ouverture d'un fichier correspondant | À la demande, lorsqu'il est invoqué ou pertinent |
| **Portée** | Tout le projet | Peut être restreinte à des chemins de fichiers | Une tâche spécifique |
| **Idéal pour** | Conventions centrales et commandes de build | Guides propres à un langage ou à un répertoire | Matériel de référence, workflows répétitifs |

L'atout majeur de `.claude/rules/` est le champ `paths` dans le frontmatter, qui permet de n'activer une règle que sur certains répertoires ou fichiers :

```yaml
---
description: Normes de test pour les projets Go
paths:
  - "**/*.go"
---
# Normes de test Go
- Placer les fichiers de test dans le même répertoire, nommés `*_test.go`
- Exécuter `go test ./...` pour vérifier que tout passe
- Privilégier les tests pilotés par table (table-driven tests)
```

Ainsi, Claude ne charge cette règle que lorsqu'il manipule des fichiers `.go`, ce qui évite toute consommation superflue de contexte.

**Subagent vs Agent team :**

| Critère | Subagent | Agent team |
|------|----------|------------|
| **Contexte** | Contexte propre, résultat renvoyé à l'appelant | Contexte propre, totalement indépendant |
| **Communication** | Rend compte uniquement à l'agent principal | Les coéquipiers s'envoient des messages directement |
| **Coordination** | L'agent principal orchestre tout le travail | Liste de tâches partagée, auto-coordination |
| **Idéal pour** | Tâches ciblées où seul le résultat final compte | Travaux complexes exigeant discussion et collaboration |
| **Coût en tokens** | Plus faible : seul un résumé revient dans le contexte principal | Plus élevé : chaque coéquipier est une instance Claude distincte |

**MCP vs Skill :**

| Critère | MCP | Skill |
|------|-----|-------|
| **Nature** | Protocole de connexion aux services externes | Connaissances, workflows et documents de référence |
| **Apporte** | Accès à des outils et à des données | Connaissances, workflows, matériel de référence |
| **Exemples** | Intégration Slack, requêtes SQL, pilotage de navigateur | Checklist de revue de code, workflow de déploiement, guide de style API |

Ces deux mécanismes ne sont pas concurrents, mais complémentaires : **MCP donne à Claude la capacité d'interagir avec des systèmes externes**, tandis que **Skill lui apporte le savoir-faire pour utiliser ces outils efficacement**.

### 2.3 Hiérarchie et priorités des fonctionnalités

Les fonctionnalités peuvent être définies à plusieurs niveaux : utilisateur (commun à tous vos projets), projet (propre au projet courant), Plugin et politique gérée (administration centralisée en entreprise). Lorsqu'une même fonctionnalité est définie à plusieurs niveaux, les règles de fusion varient :

| Fonctionnalité | Comportement hiérarchique | Ordre de priorité (haut → bas) |
|------|----------|----------------------|
| **CLAUDE.md** | Cumulatif : tous les niveaux contribuent simultanément | Les instructions les plus spécifiques priment (sous-répertoire > racine du projet > niveau utilisateur) |
| **Skills** | Écrasement par nom | Politique gérée > Utilisateur > Projet > Plugin |
| **Subagents** | Écrasement par nom | Politique gérée > Flag CLI > Projet > Utilisateur > Plugin |
| **Serveurs MCP** | Écrasement par nom | Local > Projet > Utilisateur |
| **Hooks** | Fusion : tous les hooks enregistrés se déclenchent | Pas d'écrasement, tous s'exécutent |

Le comportement cumulatif de `CLAUDE.md` implique que les fichiers du répertoire de travail et de ses répertoires parents sont chargés au démarrage, tandis que les `CLAUDE.md` des sous-répertoires ne sont chargés que lorsque vous accédez aux fichiers concernés. En cas d'instructions contradictoires, Claude arbitre lui-même, en donnant généralement la priorité à la règle la plus spécifique.

### 2.4 Combiner les fonctionnalités en pratique

En conditions réelles, on ne se limite pas à une seule extension : on les combine en fonction du workflow :

| Schéma | Fonctionnement | Exemple |
|------|----------|------|
| **Skill + MCP** | MCP fournit la connectivité, le Skill apprend à Claude comment bien l'exploiter | MCP connecte la base de données, le Skill documente le schéma des tables et les modèles de requêtes |
| **Skill + Subagent** | Un Skill lance plusieurs Subagents en parallèle | Le Skill `/audit` démarre simultanément trois Subagents : sécurité, performance et style |
| **CLAUDE.md + Skills** | `CLAUDE.md` contient les règles de base, les Skills contiennent les références chargées à la demande | `CLAUDE.md` indique « respecter les conventions API », le Skill renferme le guide de style API complet |
| **Hook + MCP** | Un Hook déclenche une action externe via MCP | Un Hook post-édition envoie une notification Slack dès que Claude modifie un fichier critique |

### 2.5 Analyse détaillée du coût en contexte

Chaque fonctionnalité ajoutée consomme une part de la fenêtre de contexte de Claude. Un excès de contenu ne se contente pas de saturer la fenêtre : il introduit aussi du bruit qui dégrade l'efficacité de Claude — un Skill peut mal se déclencher, ou Claude peut oublier vos conventions.

| Fonctionnalité | Moment du chargement | Contenu chargé | Coût en contexte |
|------|----------|----------|------------|
| **CLAUDE.md** | Début de session | Contenu complet | **Consommé à chaque requête** |
| **Skills** | Début de session + à l'utilisation | Description au démarrage, contenu complet lors de l'utilisation | Faible (seule la description pèse sur chaque requête) |
| **Serveurs MCP** | Début de session | Noms des outils ; le JSON Schema complet est chargé en différé à l'utilisation | Faible (la recherche d'outils est activée par défaut, environ 10 % de consommation) |
| **Subagents** | À la création | Nouveau contexte isolé contenant le prompt système, les Skills désignés, `CLAUDE.md` et l'état git | Totalement isolé de la session principale |
| **Hooks** | Au déclenchement | Aucun par défaut (exécution d'un script externe) | **Nul**, sauf si le Hook renvoie une sortie supplémentaire |

Plusieurs détails méritent une attention particulière :

**Mécanisme de recherche d'outils MCP** : activé par défaut, il ne charge au démarrage que le nom des outils ; le JSON Schema complet (qui décrit la structure des paramètres de l'outil) n'est chargé en différé que lorsque Claude invoque effectivement un outil donné. Les outils MCP inactifs consomment donc très peu de contexte. En revanche, une connexion MCP peut échouer silencieusement en cours de session : si le serveur tombe, les outils disparaissent sans avertissement, et Claude risque d'appeler un outil inexistant puis de renvoyer une erreur. Dans ce cas, utilisez la commande `/mcp` pour vérifier l'état de la connexion.

**Mode coût zéro pour les Skills** : par défaut, la description d'un Skill est chargée en début de session pour permettre à Claude de décider quand l'activer. Si vous souhaitez réserver certains Skills à un déclenchement strictement manuel, ajoutez `disable-model-invocation: true` dans leur frontmatter :

```yaml
---
name: db-migration
description: Guide des opérations de migration de base de données
disable-model-invocation: true
---
# Guide de migration de base de données

## Étapes
1. Créer le fichier de migration dans le répertoire `migrations/`
2. Exécuter `yarn db:migrate:up` pour appliquer la migration
3. Vérifier le résultat de la migration puis faire un commit
```

Avec ce réglage, Claude ne voit plus du tout ce Skill : il n'est chargé que lorsque vous l'appelez manuellement via `/db-migration`, réduisant son coût en contexte à zéro.

**Un Subagent n'hérite pas des Skills de la session principale** : au démarrage, un Subagent reçoit un contexte isolé tout neuf, qui ne contient que les Skills explicitement listés dans son champ `skills:`. Les Skills déjà chargés dans la session principale ne lui sont pas transmis automatiquement.

---

## 3. Retour d'expérience de hippo

> 💬 hippo : Voici les pièges rencontrés en conditions réelles et les solutions que j'ai mises en place :

### 3.1 L'inflation de CLAUDE.md

Au départ, le `CLAUDE.md` de mon projet de blog ne comptait qu'une cinquantaine de lignes : commandes de build et conventions de code. À mesure que le projet s'est enrichi, j'y ai ajouté toujours plus de règles — processus de vérification par capture d'écran, configuration des Hooks, règles des séries d'articles — jusqu'à dépasser les 300 lignes.

Conséquence : Claude a commencé à **ignorer certaines règles**. Non par refus d'obéir, mais parce qu'un contexte trop long finit par « diluer » les règles entre elles, au point que certaines passent tout simplement inaperçues.

**Ma solution** : extraire les règles propres à certains contextes dans le répertoire `.claude/rules/` en limitant leur portée via le frontmatter `paths`. Par exemple, la vérification par capture d'écran ne s'active que lors de l'édition de fichiers dans `_posts`, et les conventions de tests Go ne se chargent que sur les fichiers `.go`. Le fichier `CLAUDE.md` principal est ainsi revenu sous la barre des 100 lignes, réservé aux conventions essentielles du projet.

### 3.2 Déconnexion silencieuse d'un serveur MCP

J'avais configuré un serveur MCP Puppeteer dans mon projet pour vérifier le rendu par capture d'écran. Au beau milieu d'une session, Claude a signalé que l'outil de capture était introuvable. Après diagnostic, le processus du serveur MCP s'était arrêté, sans aucun avertissement côté Claude — qui avait simplement tenté d'invoquer un outil disparu avant d'échouer.

**Ma solution** : prendre le réflexe de lancer `/mcp` pour inspecter l'état des serveurs dès que Claude échoue à appeler un outil externe. Par la suite, j'ai ajouté un Hook qui vérifie automatiquement la connectivité MCP au début de chaque session.

### 3.3 Description de Skill trop vague provoquant des chargements intempestifs

J'avais créé un Skill servant de checklist d'auto-contrôle avant la publication d'un article de blog, mais avec un champ `description` beaucoup trop générique (« outil de vérification d'articles »). Résultat : Claude chargeait ce Skill par erreur même lors de simples commits de code, parce que le terme « vérification » était trop large.

**Ma solution** : préciser le champ `description` du Skill — « Checklist de contrôle qualité avant publication d'un article de blog, à utiliser uniquement lors de l'édition de fichiers Markdown dans le répertoire `_posts` ». Une description précise permet à Claude de juger bien plus finement quand charger le Skill.

### 3.4 Un Subagent n'hérite pas des Skills de la session principale

J'utilise un Skill `/doc-rewrite` pour mon workflow de réécriture documentaire, qui définit les critères de notation et les règles rédactionnelles. Lorsque j'ai demandé à Claude de traiter plusieurs articles en parallèle via des Subagents, j'ai constaté que ces derniers ignoraient totalement ces consignes — ils n'avaient aucun accès au Skill chargé dans la session principale.

**Ma solution** : lors de la création du Subagent, déclarer explicitement les Skills à transmettre via le champ `skills:` :

```yaml
skills:
  - doc-rewrite
  - scoring-rules
```

### 3.5 Ma stratégie d'adoption progressive

Un conseil pour débuter : ajoutez les extensions selon vos besoins réels, sans tout activer d'un coup :

1. **Commencez par `CLAUDE.md`** : inscrivez-y les conventions fondamentales du projet (gestionnaire de paquets, commandes de build, structure des répertoires).
2. **Ajoutez un Skill face aux tâches répétitives** : transformez vos revues de code fréquentes ou vos procédures de déploiement en Skills invocables.
3. **Ajoutez MCP dès que vous avez besoin de données externes** : bases de données, Slack, pilotage de navigateur.
4. **Ajoutez des Hooks pour automatiser** : lint automatique après sauvegarde, lancement des tests avant commit.
5. **Utilisez les Subagents pour l'isolation ou le parallélisme** : recherches massives dans les fichiers, tâches parallèles.
6. **Réservez les Agent teams aux collaborations complexes** : revues multi-rôles, validation d'hypothèses concurrentes.

---

## 4. Questions fréquentes

**Q : `CLAUDE.md` et les Skills peuvent tous deux contenir des instructions. Lequel choisir ?**

R : Demandez-vous si l'information est nécessaire « à chaque session ». Les règles à appliquer systématiquement (commandes de build, conventions de code, arborescence) vont dans `CLAUDE.md` ; les documents consultés ponctuellement (documentation d'API, checklist de déploiement, procédure de revue) relèvent d'un Skill. En pratique, gardez `CLAUDE.md` sous les 200 lignes ; au-delà, découpez-le en `.claude/rules/` ou en Skills.

**Q : Quelle différence entre un Subagent et une Agent team ?**

R : Un Subagent est un « intervenant temporaire » lancé au sein de la session courante : il accomplit sa tâche, renvoie un résumé puis disparaît, sous le contrôle de l'agent principal. Une Agent team réunit plusieurs instances Claude Code totalement indépendantes, capables de communiquer directement entre elles, de partager une liste de tâches et de s'auto-coordonner. Choisissez une Agent team pour les travaux complexes nécessitant discussion et collaboration, et un Subagent pour les tâches ciblées où seul le résultat compte.

**Q : Que faire lorsque la fenêtre de contexte est saturée ?**

R : Procédez en trois étapes : vérifiez d'abord si `CLAUDE.md` n'est pas trop long (au-delà de 200 lignes, il faut le scinder) ; vérifiez ensuite le nombre de serveurs MCP actifs (les définitions d'outils de chaque serveur consomment du contexte) ; enfin, vérifiez si certains Skills peu utilisés peuvent être masqués via `disable-model-invocation: true`.

**Q : Les Hooks consomment-ils du contexte ?**

R : Non, pas par défaut. Un Hook s'exécute comme un script externe avec un coût en contexte nul. Ce n'est que lorsqu'il renvoie une sortie que celle-ci est ajoutée en tant que message dans la conversation et occupe alors du contexte.

**Q : Comment limiter un fichier de règles à un répertoire précis ?**

R : Utilisez le champ `paths` dans le frontmatter du fichier Markdown placé sous `.claude/rules/` pour indiquer les motifs correspondants. Par exemple, `paths: ["**/*.go"]` ne charge la règle que lors de la manipulation de fichiers Go, et `paths: ["src/components/**"]` ne s'active que lors de l'édition dans `src/components`. Sans `paths`, la règle est chargée à chaque session.

**Q : Comment savoir si un Skill a bien été chargé ?**

R : Tapez `/` dans la session pour afficher la liste de tous les Skills disponibles. Si un Skill porte `disable-model-invocation: true`, il n'apparaît pas dans la découverte automatique de Claude, mais reste appelable manuellement avec `/skill-name`. En cas d'erreur à l'appel, vérifiez que le nom du fichier correspond bien au champ `name` du frontmatter.

---

## 5. Résumé

| Fonctionnalité | En une phrase | Cas d'usage typiques |
|------|--------|----------|
| CLAUDE.md | Le « manuel du projet » chargé à chaque session | Conventions du projet, commandes de build |
| Skill | Le « pack de connaissances » invocable à la demande | Documentation de référence, workflow de déploiement |
| Subagent | Le « travailleur temporaire » isolé | Recherches à grande échelle, tâches en parallèle |
| Agent team | L'« équipe » collaborative | Revue multi-rôles, validation d'hypothèses concurrentes |
| MCP | Le « connecteur » vers les services externes | Bases de données, Slack, navigateur |
| Hook | Le « script d'automatisation » déclenché sur événement | Lint après sauvegarde, contrôles avant commit |
| Plugin | La « boîte à outils » prête à empaqueter et distribuer | Réutilisation multi-dépôts, publication sur marketplace |

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Référence CLI](/fr/2026/03/04/ai-tools/official-docs/cli-reference/)
- Article suivant : [Lecture approfondie de la doc officielle : Mentions légales et conformité](/fr/2026/03/02/ai-tools/official-docs/legal-and-compliance/)

---

*Article basé sur la lecture approfondie de [Extend Claude Code](https://code.claude.com/docs/fr/features-overview)*

*Dernière mise à jour : 2026-03-31*
