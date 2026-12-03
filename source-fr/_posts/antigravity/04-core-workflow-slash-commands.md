---
title: "Commandes slash de workflow : /plan, /learn, /goal, /grill-me et /boost"
date: 2026-11-28 18:10:00
updated: 2026-11-28 18:10:00
tags:
  - Antigravity
  - Gemini
  - Workflow et prise en main
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 4
description: "Aligné sur la documentation officielle commands et /learn d'Antigravity : décryptage des frontières de déclenchement, des combinaisons efficaces et des pièges à éviter pour /plan, /grill-me, /boost, /goal, /learn, /compact et /schedule."
cover: /img/antigravity/04-workflow-commands-cover.webp
---

Beaucoup d'utilisateurs se servent des commandes slash comme de simples raccourcis clavier : `/compact` quand le contexte sature, `/clear` ou `/rewind` quand la discussion dérive, `/diff` pour vérifier les modifications. Ces commandes sont très pratiques, mais elles ne gèrent que l'« hygiène de session » : elles ne changent pas la façon dont l'agent travaille.

Ce qui creuse véritablement l'écart de productivité au quotidien, c'est une autre famille de commandes : **les commandes de workflow qui modifient le protocole de réflexion et d'exécution de l'agent** — l'obliger à vous questionner d'abord pour cadrer une conception avant une grosse évolution (`/grill-me` + `/plan`), déclencher un raisonnement multi-perspectives approfondi sur un bug coriace (`/boost`), laisser une tâche clairement spécifiée tourner et s'auto-valider en autonomie avant une réunion ou pendant la nuit (`/goal`), ou encore transformer un piège qui vous a coûté une demi-heure en règle permanente dès qu'il est résolu (`/learn`).

En suivant l'ordre chronologique réel d'une session de développement et en nous appuyant sur `antigravity.google/docs/commands` ainsi que sur le manuel de `/learn`, passons en revue les frontières d'usage, les combinaisons gagnantes et les pièges rencontrés sur cette panoplie de commandes.

<!-- more -->

![Commandes slash de workflow essentielles d'Antigravity et cas d'usage](/img/antigravity/04-workflow-commands-map.webp)

---

## 1. Distinguer deux familles de commandes slash : gestion de session vs protocole d'exécution

Dans l'article `#2`, nous avons déjà couvert les commandes de gestion de session comme `/clear`, `/compact`, `/diff`, `/rewind`, `/fork` et `/context` ; inutile de répéter ce tableau de base ici. Il suffit de poser une distinction claire :

- **Gestion de session** : agit sur l'état de la conversation en cours (vider, compresser, revenir en arrière, créer un fork, changer de modèle). Au tour suivant, l'agent continue malgré tout à travailler selon son rythme par défaut en réponse directe.
- **Orchestration de workflow** : modifie directement le protocole comportemental de l'agent — par exemple lui interdire d'écrire du code tout de suite, le forcer à vous interroger en premier, l'empêcher de s'arrêter en cours de route ou mobiliser plusieurs Subagents spécialisés.

Au quotidien, huit commandes de workflow méritent vraiment d'être retenues. Voici leurs limites et leur coût en un coup d'œil :

| Commande | Ce qu'elle modifie | Quand l'utiliser | Coût et disponibilité |
| :--- | :--- | :--- | :--- |
| `/grill-me` | Inverse les rôles : l'agent devient évaluateur et pose des questions ciblées une par une | Idée encore floue, périmètre mal défini, risque d'oublier des décisions implicites | Faible, tous forfaits |
| `/plan` | Passe en exploration lecture seule et rédige un plan structuré à annoter | Modifications multi-fichiers, refactoring, base de code ancienne peu familière | Moyen, tous forfaits |
| `/boost` | Active un pipeline multi-agents de raisonnement approfondi et de vérification stricte | Bugs de concurrence tenaces, race conditions, algorithmes complexes ou recherche approfondie | Élevé, forfait Paid |
| `/goal` | Bloque les arrêts prématurés et impose une boucle de vérification fondée sur des preuves concrètes | Tâches longues sans surveillance avec critères d'acceptation précis | Moyen à élevé, tous forfaits |
| `/learn` | Analyse les corrections récentes, génère une Proposal puis capitalise en Rule ou Skill | Juste après avoir corrigé une mauvaise habitude de l'agent ou résolu un piège d'environnement | Faible, tous forfaits |
| `/teamwork` | Crée des espaces de travail isolés et répartit le travail en parallèle entre agents builder et critic | Migrations à l'échelle du dépôt sur plusieurs heures/jours, grandes études ouvertes | Très élevé, forfait Paid |
| `/schedule` | Enregistre un minuteur ponctuel ou une tâche cron récurrente | Surveiller périodiquement un build, revérifier automatiquement une tâche plus tard | Selon la fréquence d'exécution |
| `/browser` | Délègue la navigation et le débogage de pages au Subagent navigateur | Validation UI front-end, reproduction d'un bug interactif, lecture de la console | Moyen, selon le nombre de tours |

N'oubliez pas non plus notre allié `/compact [points à conserver]` : bien qu'il appartienne à la gestion de session, il revient sans cesse dans les chaînes longues combinant `/grill-me`, `/plan` et `/goal`. Une fois la conception verrouillée et juste avant de passer à l'implémentation, compresser le contexte en conservant les décisions clés rend toute la phase d'exécution nettement plus fiable.

---

## 2. Clarifier le besoin avant de coder : le duo `/grill-me` + `/plan`

Beaucoup de développeurs envoient encore une consigne vague directement à l'agent : « Passe l'import utilisateur en file asynchrone, et ajoute les retries ainsi que les messages d'erreur. » L'agent part alors tête baissée modifier une quinzaine de fichiers, et l'on découvre à la fin que le choix de file, la clé d'idempotence et le callback d'échec ne correspondent pas du tout à ce que l'on avait en tête — ne laissant d'autre choix que `git checkout .` pour tout recommencer.

Bien utiliser `/grill-me` et `/plan` consiste précisément à déplacer l'itération **avant la première ligne de code modifiée**. Le partage des rôles entre les deux est limpide :

- **Le besoin est déjà clair, mais l'impact est large** → passez directement à **`/plan`**. L'agent parcourt le dépôt en lecture seule, produit un plan d'implémentation révisable (fichiers concernés, nature des changements, stratégie de vérification), puis s'arrête pour vous laisser annoter en ligne ou ajuster le périmètre. Il ne touche au code qu'une fois que vous cliquez sur `Proceed` (ou validez explicitement).
- **Vos propres arbitrages ne sont pas encore totalement mûrs** → commencez par **`/grill-me`**. La commande renverse le contrôle : à la manière d'un reviewer exigeant, l'agent **pose une question concrète à la fois** (en plaçant généralement l'option recommandée en tête) pour faire remonter chaque zone grise : « La déduplication se fait-elle sur l'e-mail ou sur l'ID externe ? Au-delà de 10 Mo, on rejette le fichier ou on le découpe ? Après 3 échecs de retry, on passe en table dead-letter ou on déclenche une alerte ? »

Une fois que `/grill-me` a permis de trancher toutes les décisions clés, enchaînez avec `/plan` dans le même contexte : le plan généré tombe alors presque toujours juste. Si vous hésitez sur le parcours à suivre face à une nouvelle tâche, suivez cet arbre de décision :

{% mermaid %}
flowchart TD
    S["Nouvelle tâche de développement ou de refactoring"] --> Q1{"Changement limité à 1-2 fichiers<br/>et approche totalement claire ?"}
    Q1 -- "Oui" --> D["Exécution directe (mode par défaut / auto)"]
    Q1 -- "Non" --> Q2{"Périmètre clé, flux de données ou arbitrages<br/>encore flous de votre côté ?"}
    Q2 -- "Oui" --> G["Lancer d'abord /grill-me<br/>Faire émerger les décisions implicites par Q&R"]
    G --> P["Passer en /plan<br/>Explorer en lecture seule et rédiger un plan"]
    Q2 -- "Non" --> P
    P --> R{"Plan validé après<br/>revue humaine ?"}
    R -- "À ajuster" --> F["Ajouter des contraintes ou annotations, réviser le plan"]
    F --> P
    R -- "Validation Proceed" --> E{"Bouclable en mono-fil<br/>ou migration sur plusieurs heures ?"}
    E -- "Périmètre maîtrisé" --> GO["Passer à l'exécution ou confier la validation à /goal"]
    E -- "Refonte à l'échelle du dépôt" --> TW["Basculer vers /teamwork selon le forfait"]
{% endmermaid %}

Un détail pratique très efficace : si l'échange avec `/grill-me` s'est étendu sur une dizaine de tours avant d'aboutir, la conversation contient désormais quantité de pistes écartées. Juste avant de lancer `/plan`, passez cette commande :

```text
/compact Ne conserve que les 5 décisions d'architecture finalisées et les contraintes d'interface, écarte les options alternatives discutées plus tôt
```

Vous conservez ainsi intégralement les décisions validées tout en évitant que les options rejetées ne viennent perturber l'écriture du code par la suite.

---

## 3. Cas épineux et exécution autonome : ne pas confondre `/boost` et `/goal`

Ces deux commandes évoquent toutes deux la puissance brute, et les débutants les confondent facilement. Pourtant, elles répondent à deux problèmes radicalement différents : **`/boost` résout le « je n'arrive pas à voir clair », tandis que `/goal` résout le « l'agent s'arrête trop tôt »**.

### 1. `/boost` : réservé aux problèmes coriaces qui résistent au raisonnement standard

Dans une session ordinaire, même avec un `--effort` élevé, l'agent progresse toujours le long d'une unique chaîne de raisonnement. Sur certains types de problèmes, ce mode standard finit vite par tourner en rond :

- deadlocks intermittents, race conditions, machines à états asynchrones corrompues ;
- recherche de cause racine sur des couplages multi-modules profonds (corriger A fait passer un test unitaire mais introduit une régression silencieuse en B) ;
- analyse fine de goulots d'étranglement algorithmiques, SQL ou de rendu, avec arbitrages architecturaux complexes.

`/boost` (disponible sur les forfaits Paid) lance un pipeline multi-agents de raisonnement approfondi : il décompose le problème pour explorer plus largement, confronte les pistes sous plusieurs angles et applique une vérification beaucoup plus stricte.

Le revers de la médaille est immédiat : **latence plus longue et consommation de tokens nettement supérieure à une session normale**. Ma règle est donc de l'employer comme une « unité d'intervention spéciale » plutôt que comme réglage par défaut : jamais de `/boost` pour un CRUD classique, une retouche CSS ou des tests unitaires ordinaires ; on le déclenche ponctuellement lorsque le mode normal patine après deux tentatives ou face à une modification critique à haut risque.

### 2. `/goal` : mode autonome longue durée qui modifie la condition d'arrêt

En conversation normale, l'agent a un réflexe naturel : après une première vague de modifications, la moitié des tests exécutés ou une petite erreur, il s'arrête poliment pour demander : « J'ai modifié les deux premières parties, voulez-vous que je continue à corriger cette erreur ? » Quand vous êtes devant l'écran, cela passe encore ; mais si vous partez en réunion pour une heure ou lancez une migration complète pour la nuit, cette restitution prématurée casse tout l'intérêt de l'automatisation.

C'est précisément cette **règle d'arrêt** que `/goal <objectif>` réécrit :

- lorsque l'agent tente de clore son tour trop tôt, le système l'intercepte et exige des **preuves d'exécution concrètes** (codes de retour des tests, journaux de compilation, contenu de fichiers ou vérifications de page) pour contrôler chaque critère de l'objectif ; tant que tout n'est pas validé, il continue à diagnostiquer, corriger et retester ;
- une session ne peut héberger **qu'un seul goal actif à la fois** : lancer un nouveau `/goal` annule automatiquement le précédent ;
- pour interrompre le cycle à tout moment, appuyez sur `Esc`, demandez-lui simplement en langage naturel d'annuler le goal en cours, ou cliquez sur le bouton d'arrêt dans l'interface.

{% note warning %}
**`/goal` ne contourne jamais vos réglages actuels de permissions ni la sandbox terminal.** La documentation officielle insiste sur ce point : si vous êtes resté en approbation commande par commande par défaut, ou si une commande doit sortir de la sandbox pour accéder au réseau, l'agent s'arrêtera quand même sur la boîte de dialogue d'approbation. Lancer une tâche pour toute la nuit et la retrouver bloquée au bout de trois minutes sur une demande d'autorisation est l'erreur la plus courante. Avant une exécution longue, vérifiez que le répertoire fonctionne en autonomie complète dans la sandbox (par exemple mode `auto` + dépendances de test exécutables en local).
{% endnote %}

De plus, `/goal` ne fixe pas de plafond strict au nombre d'itérations. Si l'objectif reste flou (comme `/goal Optimise tout le code backend`), l'agent risque soit de tourner en rond en brûlant du quota, soit de remanier selon son interprétation des modules qu'il ne fallait pas toucher. Pour rédiger un `/goal` solide, retenez simplement quatre éléments :

1. **Critère de fin explicite** : quels fichiers, fonctions ou comportements exacts doivent être livrés pour considérer la tâche terminée ;
2. **Cadence d'exécution** : exiger des modifications incrémentales validées par étapes plutôt que cinquante changements empilés d'un coup ;
3. **Lignes rouges strictes** : quels répertoires, interfaces publiques, schémas de base de données ou versions de dépendances sont **strictement intouchables** ;
4. **Critères vérifiables par machine** : imposer des commandes précises devant renvoyer un code de sortie 0 (tests, vérification de types, lint, build), sans aucune évaluation subjective.

Voici le modèle que j'applique tel quel pour mes tâches longues en autonomie :

```text
/goal Refactore toutes les mises à jour d'état synchrones sous src/orders/ vers une architecture orientée événements ; critères d'achèvement :
1. Périmètre et objectif : modifier uniquement src/orders/ et tests/orders/, compléter les tests unitaires des transitions d'état ;
2. Cadence d'exécution : exécuter les tests unitaires correspondants après chaque sous-module migré avant de passer au suivant ;
3. Lignes rouges : interdiction de modifier les champs des réponses API externes, les fichiers de migration BDD et les dépendances package.json ;
4. Validation : `pnpm test tests/orders`, `pnpm typecheck` et `pnpm lint` doivent tous retourner le code 0, et `git diff --stat` ne doit montrer aucun fichier hors périmètre.
```

Relire d'abord le plan produit par `/plan`, puis confier l'exécution à `/goal` avec ces quatre garde-fous, augmente d'un ordre de grandeur le taux de réussite par rapport à un lancement à l'aveugle.

### 3. Trois autres commandes spécialisées à bien situer

- **`/teamwork`** (forfait Paid) : quand un chantier dépasse ce qu'un seul fil `/goal` peut absorber — mise à niveau d'un framework sur tout un dépôt, migration parallèle de dizaines de modules — cette commande déploie une équipe multi-agents. L'agent principal commence par cadrer le périmètre avec vous, crée des espaces de travail isolés, répartit le travail en parallèle entre exécutants et reviewers, puis vous sollicite aux jalons clés.
- **`/schedule`** : utile dès que vous avez besoin d'un « vérifie le pipeline dans 10 minutes » ou d'un « inspecte les journaux en arrière-plan toutes les 30 minutes ». En coulisses, la commande s'appuie sur un minuteur ponctuel ou un déclencheur cron périodique, sans vous obliger à bloquer un terminal avec un `sleep` Shell.
- **`/browser`** : lors d'une évolution front-end ou d'un diagnostic de bug côté page, délègue directement la tâche au Subagent navigateur pour ouvrir la page, manipuler l'interface, lire la console et inspecter les requêtes réseau — fini les allers-retours manuels de captures d'écran.

---

## 4. La boucle la plus sous-estimée : capitaliser chaque piège avec `/learn`

Le plus frustrant avec un agent de code n'est pas qu'il commette une erreur la première fois, mais **qu'il retombe exactement dans le même piège deux jours plus tard dans une nouvelle session** : oublier encore la variable d'environnement requise par les tests unitaires de ce vieux dépôt, reformater à nouveau un fichier hors périmètre ou réutiliser une bibliothèque dépréciée par l'équipe.

Beaucoup tentent de rédiger à la main un immense fichier `AGENTS.md`, qui devient vite pénible à maintenir puis finit obsolète. Antigravity transforme cette pratique en une commande de workflow intégrée très légère : **`/learn`**.

![Workflow d'exécution de /learn : d'un piège rencontré à la capitalisation en Rule ou Skill](/img/antigravity/04-learn-flow-demo.webp)

D'après la documentation `antigravity.google/docs/commands/learn`, la commande ne se contente pas de coller votre dernière remarque dans un fichier de configuration ; elle suit rigoureusement quatre étapes :

1. **Deux modes de déclenchement** :
   - juste après avoir débloqué un souci d'environnement ou corrigé l'agent en cours de discussion, tapez simplement **`/learn`** sans argument ;
   - pour lui enseigner explicitement une consigne précise, passez-la en paramètre : **`/learn Dans ce dépôt, vitest doit toujours être lancé avec --pool=forks, sinon le nœud CI tombe en OOM`**.
2. **Remontée de l'historique jusqu'au « point de bascule »** : lancé sans argument, `/learn` parcourt les messages récents à la recherche de signaux de correction (du type « non », « essaie plutôt ça », « ça échoue encore »), compare les tentatives infructueuses avec la modification qui a finalement fonctionné, et extrait la véritable cause racine ainsi que le correctif clé plutôt que de consigner un journal brut de toute la session.
3. **Classification automatique et mise à jour prioritaire de l'existant** :
   - s'il s'agit d'une ligne rouge durable, d'une convention de nommage, d'une contrainte d'environnement ou d'une interdiction récurrente → classé en **Rule** ;
   - s'il s'agit d'une procédure réutilisable en plusieurs étapes avec des paramètres spécifiques → classé en **Skill** (sous forme de `SKILL.md`).
   - Le mécanisme officiel privilégie en outre **la mise à jour d'un fichier Rule ou Skill existant** (ajouter un cas limite manquant ou corriger une commande obsolète) au lieu de multiplier les fichiers redondants.
4. **Génération préalable d'une Proposal validée avant écriture** : c'est selon moi le choix de conception le plus rassurant — `/learn` **ne réécrit jamais votre configuration silencieusement dans votre dos**. Il présente d'abord une Proposal lisible détaillant « quel fichier modifier, quelles lignes exactes ajouter ou éditer et pourquoi cela vaut la peine d'être conservé », puis attend votre validation avant d'écrire sur disque. Si la conversation ne contient finalement aucun enseignement réutilisable, il vous l'indique franchement et s'arrête sans rien créer.

{% note info %}
**Une habitude à fort rendement** : dès que vous passez plus de 10 minutes à aider l'agent à contourner une bizarrerie d'environnement, un paramètre de build ou une règle implicite de l'équipe, **ne tapez pas `/clear` tout de suite** — lancez d'abord `/learn`. Vingt secondes pour relire la Proposal et confirmer suffisent à épargner le même piège à toutes vos futures sessions sur ce dépôt pendant des mois.
{% endnote %}

---

## 5. Combinaisons au quotidien et pièges à éviter

En remettant ces commandes dans le fil d'une vraie journée de développement, quatre parcours types couvrent presque tous les cas :

| Scénario | Chaîne de commandes recommandée | Objectif principal |
| :--- | :--- | :--- |
| Petite modification claire / ajout de tests | Exécution directe en mode `auto` | Zéro lourdeur cérémonielle, boucle la plus rapide |
| Fonctionnalité moyenne ou grande au besoin encore flou | `/grill-me` → `/compact` → `/plan` → exécution | Éliminer les reprises avant de modifier la première ligne |
| Refonte volumineuse au périmètre net et longue à exécuter | `/plan` → `/goal` (avec les 4 critères d'acceptation) | Valider le plan puis laisser l'agent exécuter et tester seul |
| Bug bas niveau bloquant depuis plus de deux tours | `/boost` → puis `/learn` une fois corrigé | Isoler la cause racine sous plusieurs angles, puis empêcher toute récidive |

Pour finir, voici quatre pièges que j'ai rencontrés personnellement ou vus revenir chez d'autres utilisateurs — les éviter vous fera économiser beaucoup de temps et de quota :

1. **Ne transformez pas `/boost` en turbo permanent** : ce n'est pas un « bouton plus intelligent gratuit ». Sur une petite modification, activer `/boost` ne fait qu'allonger l'attente et consommer davantage de quota sans bénéfice réel. Travaillez en mode standard avec un `--effort` adapté, et réservez `/boost` aux vrais blocages.
2. **Un `/goal` sans lignes rouges ni commandes de vérification dérive très vite** : sans préciser « ce qu'il est interdit de toucher » ni « quelle commande doit sortir avec le code 0 », un agent laissé en boucle autonome peut contourner une erreur en supprimant un test, en rétrogradant une dépendance ou en refactorisant indéfiniment du code hors sujet.
3. **Les Skills personnalisés s'enregistrent aussi comme `/<skill-name>` : attention aux collisions de noms** : chaque Skill créé dans le projet ou au niveau global est exposé directement comme commande slash (tapez `/skills` pour afficher la liste complète chargée). Évitez donc des noms déjà pris par les commandes intégrées comme `plan`, `goal`, `learn`, `compact`, `config` ou `resume` afin d'écarter toute ambiguïté ou collision.
4. **Désactivez l'expansion slash dans les scripts headless `-p`** : si votre script d'automatisation injecte des saisies utilisateur, des descriptions de PR, des journaux d'erreur ou un `git diff` dans `agy -p`, une ligne commençant par hasard par `/plan`, `/learn` ou un `/<skill-name>` personnalisé risque d'être interprétée comme une commande. Ajoutez systématiquement `--disable-slash-commands` dans vos scripts (ou `"disableSlashCommands": true` dans un fichier de configuration dédié) pour verrouiller l'entrée en texte brut.

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article précédent : [Choix des modèles, Thinking Levels et gestion des tokens de contexte](/fr/2026/11/28/antigravity/03-models-thinking-and-context-budget/)
- Article suivant : [Rules : découverte hiérarchique d'`AGENTS.md` / `GEMINI.md` et budget de contexte](/fr/2026/11/28/antigravity/05-rules-agents-md-and-budget/)
