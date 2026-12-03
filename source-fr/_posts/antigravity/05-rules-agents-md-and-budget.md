---
title: "Rules : découverte hiérarchique d'AGENTS.md / GEMINI.md et budget de contexte"
date: 2026-11-28 18:20:00
updated: 2026-11-28 18:20:00
tags:
  - Antigravity
  - Gemini
  - Contexte et règles
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 5
description: "Aligné sur la documentation officielle rules d'Antigravity et des mesures en local : découverte ascendante d'AGENTS.md / GEMINI.md / .agents/rules/, modes de déclenchement, plafond de 24 Ko par fichier, mécanisme de dégradation du budget de 20 000 tokens et cohabitation dans un dépôt multi-outils."
cover: /img/antigravity/05-rules-budget-cover.webp
---

Lorsque l'on commence à rédiger des règles d'agent pour un projet, le premier réflexe consiste souvent à déposer un fichier `AGENTS.md` à la racine du dépôt, puis à le laisser grossir au fil du temps : conventions de style, règles Git, standards front-end, scripts de migration back-end et check-lists de mise en production finissent tous empilés dans un fichier de 500 lignes.

À l'usage, deux problèmes très discrets apparaissent rapidement :

- **Plus le fichier s'allonge, moins la fin est respectée** : lorsqu'un fichier de règles dépasse le plafond autorisé, il est tronqué silencieusement, si bien que le modèle ne lit tout simplement jamais les règles critiques placées dans la seconde moitié ;
- **Chaque nouvelle session brûle du contexte inutilement** : pour modifier deux lignes de CSS front-end, le système injecte dans le System Prompt les conventions de sharding de base de données et la check-list de release, ce qui consomme des tokens pour rien tout en diluant l'attention du modèle.

Le système de Rules d'Antigravity a été conçu dès le départ autour de trois piliers : **découverte hiérarchique + déclenchement conditionnel + dégradation sous budget indépendant**. En m'appuyant sur le guide officiel `rules` et sur des mesures locales réalisées avec `agy v1.5.19`, je détaille ici comment les règles sont découvertes, comment les découper, ce qui se passe en cas de dépassement de budget et comment les faire cohabiter proprement lorsqu'un dépôt contient déjà un `CLAUDE.md`.

<!-- more -->

![Découverte hiérarchique, modes de déclenchement et budget de contexte des Rules dans Antigravity](/img/antigravity/05-rules-discovery-budget.webp)

---

## 1. Où placer les règles et dans quel ordre sont-elles chargées

Antigravity ne parcourt pas l'ensemble de votre disque : il découvre les règles selon une convention de répertoires précise, structurée en trois niveaux :

| Niveau | Chemin par défaut | Portée | Usages courants |
| :--- | :--- | :--- | :--- |
| Règles de répertoire | `AGENTS.md` / `GEMINI.md` dans n'importe quel répertoire | Le répertoire courant et tous ses sous-répertoires | Conventions propres à un module (ex. `frontend/`, `migrations/`) |
| Règles de dépôt | `.agents/rules/*.md` et `.agents/rules.json` | L'ensemble du dépôt (versionnable dans Git) | Standards partagés en équipe, règles déclenchées par type de fichier ou contexte |
| Règles globales | `~/.gemini/config/AGENTS.md` (ainsi que `GEMINI.md` et `rules/*.md`) | Tous les espaces de travail de la machine | Préférences personnelles (langue de réponse, concision du code, contraintes générales) |

Quelques subtilités d'arborescence méritent une attention particulière :

1. **Compatibilité des noms de répertoires** : pour la configuration au niveau du dépôt, il est recommandé d'unifier sur `.agents/`, mais le système reste rétrocompatible avec `.agent/`, `_agents/` et `_agent/` (d'anciennes documentations mentionnent encore `~/.gemini/GEMINI.md` ou `~/.gemini/AGENTS.md`, mais les versions récentes recommandent de tout regrouper sous `~/.gemini/config/`).
2. **Remontée jusqu'à la racine du dépôt** : supposons que votre racine Git se trouve dans `repo/` et que vous lanciez `agy` depuis `repo/services/billing/`. Le système remonte depuis le répertoire de travail courant (CWD) jusqu'à la racine contenant `.git`, en collectant au passage les fichiers `AGENTS.md`, `GEMINI.md` et `.agents/rules/` présents à chaque niveau.
3. **Empilement entre niveaux, priorité au plus proche** : les règles d'un sous-répertoire n'effacent pas celles des répertoires parents ni les règles globales ; elles s'additionnent. En cas de conflit direct entre deux règles, l'arbitrage suit cet ordre de priorité décroissant :
   1. **Hiérarchie des répertoires de l'espace de travail** (plus un répertoire est proche du CWD, plus sa priorité est élevée, en remontant jusqu'à la racine du dépôt) ;
   2. **Configuration explicite de l'espace de travail** (fichiers manifestes tels que `.agents/rules.json`, `skills.json`, `plugins.json`) ;
   3. **Découverte automatique globale** (`~/.gemini/config/`) ;
   4. **Personnalisations intégrées** (règles de plugins intégrés livrées avec le client et montées par nom) ;
   5. **Configuration explicite globale** (chemins enregistrés manuellement dans les manifestes JSON globaux).
4. **Déduplication par chemin réel** : si un même fichier de règles est repéré par plusieurs chemins (par exemple via un lien symbolique ou en correspondant simultanément à plusieurs déclencheurs), Antigravity déduplique d'après le chemin réel résolu (`realpath`), garantissant qu'il ne sera **jamais injecté deux fois** dans un même tour de conversation.

L'ensemble de la chaîne de découverte et d'injection se résume dans le diagramme suivant :

{% mermaid %}
flowchart TD
    S["Démarrage de session dans le CWD"] --> W["Remontée du CWD jusqu'à la racine .git<br/>Collecte d'AGENTS.md / GEMINI.md / .agents/rules/"]
    W --> G["Fusion avec ~/.gemini/config/ et les règles des plugins activés"]
    G --> D["Déduplication par chemin réel (realpath)"]
    D --> T{"Vérification du mode de déclenchement"}
    T -- "Fichier autonome / always_on" --> E["Développement des références @[label](path)"]
    T -- "model_decision" --> M["Injection du nom et du champ description uniquement<br/>Le modèle décide à la demande de charger le reste"]
    T -- "glob" --> GL["Chargement uniquement lors d'une lecture/écriture sur un chemin correspondant"]
    T -- "manual" --> MN["Silencieux par défaut, chargé uniquement sur mention @ dans la session"]
    E --> C{"Taille développée > 24 000 octets ?"}
    C -- "Oui" --> TR["Troncature silencieuse en fin de ligne sous 24 Ko"]
    C -- "Non" --> B
    TR --> B{"Imputation sur le budget Rules de 20 000 tokens<br/>(règles des plugins intégrés exemptées)"}
    B -- "Dans le budget" --> IN["Inclusion intégrale dans le System Prompt"]
    B -- "Budget dépassé" --> PT["Dégradation en pointeur de chemin<br/>Le modèle appelle read_file au besoin"]
{% endmermaid %}

---

## 2. Différence entre les deux formats et les 4 modes de déclenchement

Quand on débute, une question revient constamment : puisqu'il s'agit dans les deux cas de Markdown, quand faut-il écrire un `AGENTS.md` à la racine et quand faut-il passer par `.agents/rules/*.md` ? La distinction tient à deux critères essentiels : **la prise en charge du frontmatter** et **le déclenchement conditionnel**.

### 1. `AGENTS.md` / `GEMINI.md` autonome : direct et toujours actif dans son répertoire

Un fichier `AGENTS.md` ou `GEMINI.md` placé dans n'importe quel répertoire est du Markdown pur :

- **Pas de frontmatter YAML** : écrire `trigger: glob` en en-tête ne sera pas interprété ; le bloc sera simplement transmis au modèle comme du texte ordinaire ;
- **Toujours actif** : dès que le répertoire de travail de la session se situe dans ce dossier ou l'un de ses sous-dossiers, le fichier rejoint inconditionnellement la file des règles permanentes.

Ce format convient parfaitement aux contraintes courtes et générales qui s'appliquent à quasiment chaque tour : commandes de base du dépôt, langue de communication ou frontières entre modules.

### 2. `.agents/rules/*.md` : découpage modulaire + 4 déclencheurs

Dès que vous devez séparer des conventions par domaine, placez vos règles dans `.agents/rules/` (ou dans `~/.gemini/config/rules/` au niveau global) et spécifiez `trigger` dans le frontmatter YAML en tête de chaque fichier :

| Valeur de `trigger` | Champ obligatoire supplémentaire | Moment du déclenchement | Cas d'usage |
| :--- | :--- | :--- | :--- |
| `always_on` | Aucun | Injecté sans condition à chaque tour de conversation | Socle minimal du dépôt, règles de sécurité de base |
| `model_decision` | `description` | Seule la description est fournie au départ ; le modèle lit le contenu complet s'il le juge pertinent | Guides de diagnostic, processus de changement de schéma, check-lists de release |
| `glob` | `globs` | Chargé automatiquement lors de la lecture ou de l'écriture d'un fichier correspondant au motif | Conventions de style front-end, règles de migration SQL, standards de tests |
| `manual` | Aucun | Non injecté par défaut ; chargé uniquement lorsqu'il est mentionné avec `@` dans la saisie | Procédures de hotfix d'urgence, grilles d'audit ponctuelles |

Voici deux exemples très efficaces pour économiser des tokens au quotidien. D'abord une règle `glob` qui ne s'active que lors de modifications sur les composants ou feuilles de style front-end (`.agents/rules/frontend-style.md` ; attention : AGY évalue les motifs sur le chemin absolu, il faut donc préfixer les chemins relatifs par `**/`) :

```markdown
---
trigger: glob
globs: "**/src/components/**/*.tsx, **/src/styles/**/*.css"
description: Conventions d'écriture des composants et styles frontend
---

# Contraintes de style frontend

- Réutiliser les variables de style de `src/styles/tokens.css`, ne jamais coder de couleurs hexadécimales en dur.
- Fixer `white-space: nowrap` sur la première colonne des tableaux pour éviter les retours à la ligne caractère par caractère sur écran étroit.
```

Ensuite une règle `model_decision` que le modèle ne lit à la demande que lorsque la tâche touche au schéma de base de données (`.agents/rules/db-migration.md`) :

```markdown
---
trigger: model_decision
description: À utiliser lors de la modification de schémas de base de données ou de la rédaction/revue de scripts de migration SQL
---

# Contraintes de migration de base de données

- Interdiction de faire un `DROP COLUMN` direct dans une seule livraison : arrêter d'abord d'y écrire pendant une version avant de nettoyer.
- Tout `ALTER TABLE` doit être accompagné d'un script de rollback (`down script`) et d'une estimation du nombre de lignes impactées.
```

{% note warning %}
**Piège à éviter** : la valeur de `trigger` doit impérativement être en `snake_case` (`always_on`, `model_decision`, `glob`, `manual`) et s'accompagner du champ requis (`description` pour `model_decision`, `globs` pour `glob`). En cas de faute de frappe sur le nom d'un champ ou d'oubli d'un champ obligatoire, le client n'affiche aucune alerte bloquante : la règle est tout simplement ignorée silencieusement.
{% endnote %}

### 3. Développement des références `@[label](path)` et `rules.json`

Si plusieurs modules d'une même équipe partagent une spécification de codes d'erreur API ou un guide de style, inutile de copier-coller le texte partout. Antigravity prend en charge la syntaxe `@[label](path)` à l'intérieur des fichiers de règles :

```markdown
# Règles des services backend

Les définitions des codes d'erreur API et les formats de réponse suivent strictement la documentation commune :
@[Spécification des codes d'erreur API](../../docs/api-error-codes.md)
```

Au chargement, le système **développe et inclut directement** le contenu du fichier cible dans la règle courante.

Par ailleurs, si vos règles partagées ne vivent pas dans le répertoire par défaut `.agents/rules/` (par exemple dans `tools/agent-rules/` à la racine d'un monorepo), vous pouvez les déclarer explicitement dans `.agents/rules.json` avec la même structure de manifeste que `skills.json`, en combinant `entries`, `inherits`, `include_only` et `exclude` pour gérer l'héritage et le filtrage. Une fois que l'équipe fait `git pull`, la configuration s'applique immédiatement sans script de copie manuel.

---

## 3. Deux plafonds stricts et le mécanisme de dégradation du budget

C'est cette section qui explique vraiment pourquoi « tout entasser dans un seul gros fichier » finit toujours par se retourner contre vous. La documentation officielle `rules` fixe deux limites strictes :

### 1. Plafond par fichier : 24 Ko (24 000 octets)

- **Méthode de calcul** : la limite ne porte pas uniquement sur la taille brute du fichier `.md`, mais sur **le nombre total d'octets après développement de toutes les références `@[label](path)`**.
- **Comportement en cas de dépassement** : au-delà de `24 000` octets, le système tronque silencieusement **à la frontière d'une ligne** ; tout ce qui suit n'entre jamais dans le contexte.
- **Attention à l'encodage UTF-8** : les caractères multi-octets (comme les caractères CJK qui occupent 3 octets chacun en UTF-8, ou les caractères accentués sur 2 octets) consomment vite ce quota. En chinois par exemple, un fichier d'environ 7 500 à 8 000 caractères approche déjà la barre des 24 Ko ; si vous incluez en plus via `@[label](path)` un document de conception de 15 Ko, la fin de votre règle principale a toutes les chances d'être coupée.

Avant une release ou un gros commit de règles, un rapide passage à `wc -c` suffit à écarter tout risque de troncature :

```bash
wc -l -c ~/.gemini/config/AGENTS.md ./AGENTS.md ./.agents/rules/*.md 2>/dev/null
```

### 2. Plafond du budget global : 20 000 tokens (`defaultRulesBudget`)

Toutes les règles permanentes cumulées (règles globales + fichiers `AGENTS.md` / `GEMINI.md` de chaque répertoire + règles `trigger: always_on`) partagent un **budget indépendant de 20 000 tokens** (`defaultRulesBudget`).

Trois choix d'architecture sont ici essentiels :

1. **Isolation complète vis-à-vis des budgets Skills et MCP** : ces 20 000 tokens sont dédiés exclusivement aux Rules et n'entrent pas en concurrence avec les métadonnées des Skills, Workflows, Subagents ou outils MCP.
2. **Dégradation en pointeur plutôt que suppression brutale** : lorsque le volume cumulé des règles permanentes dépasse 20 000 tokens, les règles excédentaires ne sont pas purement abandonnées ; au lieu d'être incluses intégralement en texte dans le prompt, elles sont **dégradées en simples pointeurs de chemin de fichier**. Le modèle sait que le fichier existe et peut appeler `read_file` lui-même s'il en a besoin.
3. **Exemption des règles de plugins intégrés** : les règles livrées avec les plugins natifs du client (par exemple les règles de collaboration fournies par le plugin intégré `swarm`) ne sont pas décomptées de ces 20 000 tokens et restent toujours incluses en entier.

{% note info %}
**Même si le dépassement déclenche une dégradation plutôt qu'une perte sèche, ne comptez pas sur ce filet de sécurité.** Dès qu'une règle très fréquente est reléguée au rang de pointeur, le modèle doit décider à chaque tour s'il convient d'appeler `read_file`, ce qui ajoute un appel d'outil supplémentaire et augmente nettement le risque qu'il passe à côté sous pression. En pratique, mieux vaut maintenir **l'ensemble des règles permanentes sous les 3 000 à 5 000 tokens**, et déplacer tout le reste vers `glob`, `model_decision` ou un Skill dédié.
{% endnote %}

---

## 4. Agencement réel en local et cohabitation multi-outils avec `CLAUDE.md`

La théorie reste vite abstraite sans chiffres concrets : regardons le volume et l'organisation réellement en place sur ma machine (Linux en local, `agy v1.5.19`).

![Mesure en local de l'arborescence et de la taille des Rules](/img/antigravity/05-rules-tree-demo.webp)

### 1. Comment est structuré mon `~/.gemini/config/AGENTS.md` global

La commande `wc -l -c ~/.gemini/config/AGENTS.md` donne **82 lignes pour 3 473 octets**, soit seulement 14,5 % du plafond de 24 Ko par fichier et moins de 1 000 tokens — une empreinte quasi négligeable sur le budget de 20 000 tokens.

Voici le squelette anonymisé de ce fichier (il ne conserve que les principes comportementaux valables sur tous les projets, sans aucune commande propre à un dépôt particulier) :

```markdown
# AGENTS.md

## 0. Language & Communication
- Communiquer par défaut en français avec l'utilisateur (conserver le code, les commandes, les identifiants et les erreurs brutes en anglais).

## 1. Think Before Coding
- Formuler explicitement ses hypothèses avant d'agir ; en cas d'interprétations multiples, demander au lieu de choisir en silence.

## 2. Simplicity First
- Se limiter au strict minimum demandé, sans abstraction prématurée ni code défensif pour des cas impossibles.

## 3. Surgical Changes
- Ne toucher qu'au code directement lié à la tâche sans refactorer le code sain alentour ; nettoyer les imports rendus inutiles par ses changements.

## 4. Goal-Driven Execution
- Définir d'abord des critères de succès vérifiables (reproduction/test avant correctif) et esquisser un bref plan pour les tâches multi-étapes.

## 5. Evidence-First & No Silent Failures
- S'appuyer uniquement sur des fichiers fraîchement lus ou des commandes fraîchement exécutées avant de conclure ; ne jamais masquer stderr ni les codes de sortie non nuls.

## 6. Persistent Memory (memory MCP)
- Consulter les nœuds de mémoire avant d'investiguer l'architecture ou un ancien problème ; ne persister que des conclusions et préférences durables inter-sessions.
```

À l'usage, la différence est immédiate : environ 80 lignes au total, zéro formule creuse du genre « écrivez un code élégant », et chaque point peut être vérifié objectivement face au diff produit.

### 2. Faire cohabiter un `CLAUDE.md` existant avec `AGENTS.md`

Le dépôt de ce blog est un cas d'école : sa racine contenait déjà un fichier `CLAUDE.md` de **163 lignes et 4 972 octets** (décrivant les conventions Hexo + Butterfly, les champs de frontmatter et les commandes `yarn` habituelles), initialement rédigé pour Claude Code. Lorsqu'on utilise au quotidien `agy` et Claude Code en parallèle — ou qu'une équipe mélange Cursor, Codex, Claude Code et Antigravity —, comment organiser les fichiers de règles sans devoir maintenir deux copies synchronisées à la main ?

Voici un comparatif des trois approches les plus répandues :

| Approche | Mise en œuvre | Avantages | Limites et cas d'usage |
| :--- | :--- | :--- | :--- |
| Réutilisation par lien symbolique | `AGENTS.md` comme fichier source unique, puis `ln -s AGENTS.md CLAUDE.md` (ou inversement) | Zéro duplication, synchronisation instantanée entre outils ; Antigravity déduplique par `realpath` sans double chargement | Pièges classiques des symlinks Git sous Windows ; les directives propres à un outil (par ex. commandes spécifiques à Claude) polluent les autres |
| Document partagé + points d'entrée légers | Placer les conventions communes dans `docs/agent-guide.md` ; `AGENTS.md` inclut `@[Guide du dépôt](docs/agent-guide.md)` suivi des règles propres à AGY ; `CLAUDE.md` inclut `@docs/agent-guide.md` | Maintenance centralisée du socle commun, isolation propre des spécificités de chaque outil, aucun souci de symlink multi-plateforme | La taille développée après `@` reste soumise au plafond de 24 Ko par fichier (**option la plus recommandée en équipe multi-outils**) |
| Séparation complète | Garder `CLAUDE.md` pour Claude Code et découper les règles AGY dans `.agents/rules/*.md` | Permet d'exploiter pleinement les déclencheurs `glob` et `model_decision` par type de fichier | Si les informations générales du dépôt sont dupliquées des deux côtés, les commandes finissent par diverger |

Ma pratique varie légèrement entre projets personnels et dépôts d'équipe :
- **Projets personnels 100 % Linux/macOS** : lorsque les règles du dépôt restent simples (moins de 100 lignes), je prends `AGENTS.md` comme unique source de vérité et j'ajoute si besoin un lien symbolique vers `CLAUDE.md` ;
- **Projets collaboratifs ou complexes** : je regroupe les conventions d'architecture ainsi que les commandes de build et de test dans `docs/agent-common.md`, je réduis `AGENTS.md` et `CLAUDE.md` à des points d'entrée de moins de 10 lignes à la racine, et je découpe toutes les règles spécialisées (front-end, back-end, migrations SQL) dans `.agents/rules/*.md` avec des déclencheurs `glob`.

---

## 5. Les 5 pièges les plus courants lors de la rédaction de Rules

Après plusieurs mois à écrire et ajuster des règles avec `agy`, les erreurs qui coûtent le plus de temps se concentrent presque toujours dans ces cinq catégories :

1. **Mettre une procédure multi-étapes dans une Rule au lieu d'en faire un Skill**
   Les procédures de mise en production, protocoles de tests de charge ou guides d'investigation d'incidents qui dépassent la centaine de lignes brûlent des tokens en permanence s'ils restent dans un `AGENTS.md` résident. Une Rule doit se limiter aux **contraintes et préférences susceptibles d'être enfreintes à tout moment** ; les workflows multi-étapes exécutés à la demande ont leur place dans `.agents/skills/<name>/SKILL.md` (objet du prochain article), où ils n'occupent qu'une ou deux lignes de description au repos avant de se charger progressivement.
2. **Dépasser les 24 Ko sans s'en rendre compte et perdre les règles critiques en bas de fichier**
   C'est particulièrement fréquent lorsqu'on utilise `@[label](path)` pour inclure un document externe volumineux : le fichier principal semble ne faire que 30 lignes, mais dépasse facilement 24 000 octets une fois développé. Dès qu'une règle franchit les 300 lignes ou que le modèle semble « oublier systématiquement la dernière règle du fichier », vérifiez avec `wc -c` la taille cumulée du fichier et des documents référencés.
3. **Remplir ses règles de généralités vraies mais inutiles**
   Des phrases comme « écrire un code de haute qualité, maintenable et conforme aux bonnes pratiques » ou « veiller à l'absence de failles de sécurité » n'orientent presque pas le comportement du modèle et gaspillent du budget. Une Rule efficace formule une **contrainte concrète et vérifiable** — par exemple « valider toutes les entrées d'API avec `zod`, ne pas empiler de `if (!req.body.x)` manuels » ou « ne jamais modifier les fichiers historiques de `migrations/` déjà fusionnés dans `main` ».
4. **Coder en dur des commandes spécifiques à un projet dans `~/.gemini/config/AGENTS.md`**
   Si vous inscrivez « lancer `yarn build` avant chaque commit » ou « exécuter tous les tests avec `pytest -n auto` » dans vos règles globales, le modèle se mettra à chercher `yarn` ou `pytest` le jour où vous travaillerez sur un service Go ou un dépôt de documentation. Les règles globales doivent se cantonner aux **habitudes de travail indépendantes du langage, du framework et du dépôt** ; les commandes concrètes appartiennent à la racine de chaque projet.
5. **Confier uniquement à une Rule des interdictions critiques qui doivent bloquer à 100 %**
   Par nature, une Rule reste une **contrainte souple** au niveau du prompt : lorsque le contexte s'allonge ou que la tâche se complique, il subsiste toujours un faible risque d'inattention ou d'erreur de jugement. Pour les garde-fous absolus — interdire `rm -rf`, bloquer la lecture de `~/.ssh` ou `.env`, empêcher un `git push --force` direct —, ne vous contentez pas d'ajouter dix points d'exclamation dans `AGENTS.md` : appliquez-les au niveau de l'exécution via `permissions.deny` dans `settings.json`, la sandbox terminal ou un hook `PreToolUse` dans `.agents/hooks.json`.

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article précédent : [Commandes slash de workflow : `/plan`, `/learn`, `/goal`, `/grill-me` et `/boost`](/fr/2026/11/28/antigravity/04-core-workflow-slash-commands/)
- Article suivant : [Skills : chargement progressif via `SKILL.md` et packs de procédures personnalisés](/fr/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/)
