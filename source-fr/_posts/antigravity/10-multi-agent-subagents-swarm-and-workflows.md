---
title: "Orchestration multi-agents : Subagents, /swarm et Python Workflows"
date: 2026-11-28 19:10:00
updated: 2026-11-28 19:10:00
tags:
  - Antigravity
  - Gemini
  - Orchestration multi-agents
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 10
description: "Comparatif des trois mécanismes d'orchestration multi-agents de Google Antigravity (Subagents, collaboration sur tableau partagé /swarm et workflows dynamiques Python run_workflow), avec isolation d'espace de travail inherit/share/branch, changement de modèle sur épuisement de quota et agrégation fan-out en pratique."
cover: /img/antigravity/10-multi-agent-cover.webp
---

Un seul agent suffit largement pour la plupart des tâches de développement quotidiennes, mais dès que l'ampleur du travail augmente, les goulots d'étranglement apparaissent très vite :

- **Pollution du contexte** : pour modifier deux morceaux de logique, l'agent fouille tout le dépôt ; une quinzaine de `grep` et de longs extraits de code source saturent la conversation principale, et le modèle finit par oublier les contraintes initiales ;
- **Lenteur d'exécution séquentielle** : lorsqu'il s'agit de rédiger simultanément plusieurs documents indépendants ou de modifier plusieurs modules isolés, un agent unique ne peut traiter les tâches que l'une après l'autre ;
- **Angle mort en auto-revue** : demander à un agent de relire immédiatement le code qu'il vient d'écrire dans le même contexte le pousse presque toujours à suivre son propre raisonnement sans remettre en cause ses erreurs ;
- **Dérive dans les boucles** : confier à un LLM en langage naturel le soin d'enchaîner vingt ou trente appels d'outils pour un traitement par lots consomme beaucoup de tokens et entraîne facilement des oublis en cours de route.

J'en ai fait l'expérience directe en rédigeant cette série sur Antigravity : pour peaufiner un article unique, l'agent principal se montre très fluide, mais dès qu'il faut écrire plusieurs articles en parallèle, générer les illustrations correspondantes puis effectuer une relecture croisée, tout gérer dans une seule session fait chuter l'efficacité de façon spectaculaire.

Google Antigravity propose trois mécanismes progressifs d'orchestration multi-agents adaptés à différentes échelles de tâches : les Subagents, `/swarm` et les workflows dynamiques Python `run_workflow`. Ils ne se remplacent pas les uns les autres : ils répondent respectivement à la délégation légère, à la collaboration multi-rôles et aux pipelines pilotés par du code.

<!-- more -->

![Comparatif des trois modes d'orchestration multi-agents et d'isolation d'espace de travail d'Antigravity](/img/antigravity/10-multi-agent-compare-map.webp)

---

## I. Comparatif des trois mécanismes d'orchestration multi-agents

Commençons par un tableau pour clarifier le positionnement, le mode de communication et les limites d'usage des trois approches avant d'en détailler les rouages :

| Critère | Subagents | `/swarm` | `run_workflow` |
| :--- | :--- | :--- | :--- |
| Outils clés | `define_subagent` / `invoke_subagent` / `send_message` / `manage_subagents` | `swarm` / `post_message` / `read_board` / `swarm_wait` | `run_workflow` (script Python asynchrone) |
| Mode de collaboration | L'agent principal délègue, exécution asynchrone en arrière-plan, réveil par rappel à la fin | Coordinator + Workers nommés + Verifier échangeant sur un tableau de messages partagé | Le script contrôle explicitement `parallel` / `pipeline` et les flux de données structurés |
| Cas d'usage | 1 à 4 sous-tâches indépendantes bien délimitées (exploration, édition parallèle de fichiers distincts, génération d'images) | Gros chantiers découpés en rôles multiples avec codage parallèle, passages de relais et revue contradictoire | L'orchestration elle-même relève du code : découverte de N cibles puis fan-out, pipeline, agrégation JSON |
| Coût et contraintes | Léger et flexible, choix du niveau de modèle à la demande | Preview & Quota Heavy, coût élevé lié à la diffusion sur le tableau partagé | Fortement déterministe, économe en tokens d'orchestration, validation stricte des retours par JSON Schema |

### Le premier choix léger : fonctionnement et rôles intégrés des Subagents

Si vous avez simplement besoin de déléguer 1 à 4 tâches bien circonscrites en parallèle, les Subagents constituent le point d'entrée le plus direct. L'agent principal lance un sous-agent via `invoke_subagent`, qui travaille en arrière-plan dans sa propre conversation isolée. Une fois sa mission terminée, le système renvoie automatiquement une notification de rappel : l'agent principal **n'a pas besoin d'écrire de boucle de polling pour vérifier son état** — il peut poursuivre un autre travail ou simplement terminer son tour et attendre d'être réveillé.

Antigravity fournit trois types intégrés prêts à l'emploi, tout en permettant de définir dynamiquement des sous-agents sur mesure dans la session courante via `define_subagent` (avec activation indépendante de `EnableWriteTools`, `EnableMCPTools` et `EnableSubagentTools`) :

- `self` : hérite de l'intégralité des outils, du prompt système et de la configuration de modèle de l'agent principal ; idéal pour modifier différents fichiers en parallèle ou exécuter des opérations autonomes ;
- `research` : s'exécute dans une **sandbox en lecture seule et sans accès réseau**, conçue pour explorer de vastes bases de code ou dépouiller de la documentation ; tout le bruit reste confiné dans la sous-session et seules des conclusions propres remontent dans la conversation principale ;
- `image-generator` : génère ou retouche des images à partir d'un brief et renvoie directement les chemins locaux des fichiers enregistrés.

Lors de la délégation, le paramètre `Model` permet d'ajuster le compromis coût/vitesse selon la difficulté de la tâche parmi quatre niveaux : `inherit` (hérite par défaut du modèle principal), `flash_lite`, `flash` et `pro`. Un réflexe souvent négligé mérite également d'être retenu : si une nouvelle tâche s'inscrit dans la continuité du travail d'un sous-agent existant, utilisez `send_message` avec son `conversationId` pour poursuivre l'échange au lieu de **relancer un démarrage à froid** ; pour le nettoyage final ou en cas de blocage, gérez l'ensemble via `manage_subagents` (`list` / `kill` / `kill_all`).

---

## II. Mécanisme d'isolation partagé : `inherit` / `share` / `branch`

Que vous utilisiez les Subagents, `/swarm` ou `run_workflow`, dès que plusieurs agents interviennent sur un même dépôt de code, vous retrouvez un paramètre fondamental identique : `workspace`. Il détermine la vue du système de fichiers dans laquelle opère chaque sous-agent :

| Mode | Comportement sous-jacent | Rôles adaptés | Précautions de suppression et de nettoyage |
| :--- | :--- | :--- | :--- |
| `inherit` (par défaut) | Partage directement l'espace de travail courant de l'agent parent | Exploration en lecture seule, revue `verifier`, écritures garanties sans recouvrement de fichiers | Ne crée aucun nouveau répertoire, aucun nettoyage supplémentaire |
| `share` | Analogue à `git worktree` / `hg share` : copie de travail indépendante partageant le stockage sous-jacent du dépôt | Plusieurs auteurs qui modifient du code, compilent et lancent des tests en parallèle | `kill` supprime directement cette copie de travail : intégrez les modifications avant de nettoyer |
| `branch` | Clone complet et indépendant du dépôt, isolation physique totale | Refactorings à haut risque, expérimentations modifiant la configuration du dépôt ou l'arbre de dépendances | Consomme le plus d'espace disque ; `kill` supprime également tout le répertoire cloné |

En pratique, la règle d'ingénierie est limpide : laissez la lecture seule et la revue sur `inherit`, et **dès que deux agents ou plus modifient du code ou lancent des builds en même temps**, basculez systématiquement sur `share`. En mode `inherit`, même si deux agents éditent des fichiers sources différents, ils finissent très vite par entrer en collision sur `package-lock.json`, les répertoires de build ou `.git/index.lock`.

{% note warning %}
**Intégrez toujours vos modifications avant toute suppression** : lorsque vous exécutez `kill` sur un Subagent ou un Worker Swarm utilisant `share` ou `branch`, le système **supprime définitivement son espace de travail isolé** (pour un Subagent, cela met aussi fin à tous ses descendants, en ne conservant que les journaux et les artifacts). Veillez à faire commiter chaque auteur dans sa propre copie de travail, puis à effectuer un `merge` ou un `cherry-pick` vers l'espace principal (ou à publier pour revue de code), et ne lancez le nettoyage qu'une fois les changements bien intégrés.
{% endnote %}

---

## III. Collaboration sur tableau partagé `/swarm` : rôles, états et pièges à éviter

Lorsque le chantier grandit au point de mobiliser cinq ou six rôles interdépendants — avec des passages de relais amont/aval et un relecteur indépendant chargé de veiller à la qualité du code —, faire transiter chaque échange par l'agent principal via `send_message` devient très vite un goulot d'étranglement.

La réponse de `/swarm` (actuellement marqué **Preview & Quota Heavy**) consiste à réunir tous les Workers autour d'un **tableau de messages partagé** : l'utilisateur ne s'adresse qu'au Coordinator, tandis que les Workers se passent le relais, signalent les bugs et annoncent leurs livrables directement sur le tableau, sans obliger l'agent principal à jouer les intermédiaires.

### Règle d'or du Coordinator : découper, lire le tableau et trancher

Une fois `/swarm` activé, votre session courante devient le **Coordinator**. La spécification officielle lui impose une première règle intangible : **ne jamais écrire de code soi-même** — ni même effectuer des recherches approfondies, lancer des tests ou corriger des retours de revue ; tout cela revient aux Workers.

La raison est très concrète : si le Coordinator s'enferme dans une tâche longue, plus personne ne surveille le tableau ni ne répond à l'utilisateur, et l'essaim risque de se figer silencieusement sur un point de passage de relais. Le seul rôle du Coordinator consiste à découper proprement le travail, lire les retours sur le tableau et arbitrer les décisions, en gardant des tours brefs : on délègue, puis on rend la main.

### Quatre outils clés et le détail du « tour de décalage »

Le Coordinator dispose de quatre outils de coordination :

| Outil | Actions principales et rôle |
| :--- | :--- |
| `swarm` | Gère le cycle de vie de l'essaim : `add`, `status`, `models`, `model`, `kill`, `title`, `channel` |
| `post_message` | Publie sur le tableau de messages en utilisant `@name` pour assigner une tâche ou assurer un transfert ciblé |
| `read_board` | Lit l'historique des messages à partir d'un numéro `since` ou d'un `channel` (le tableau est persistant ; `since: 0` relit depuis le début) |
| `swarm_wait` | Met le Coordinator en veille bloquante sur le tableau dans l'attente de nouveaux messages, **à coût zéro en tokens pendant l'attente** (ne faites pas de polling sur `read_board`) |

Voici un petit piège dans lequel tombent presque tous les débutants : les trois outils du tableau (`post_message`, `read_board`, `swarm_wait`) **n'apparaissent qu'au tour suivant le premier ajout de membre** (c'est-à-dire après le premier appel `swarm{action:"add"}`). Lors du tour de création, fixez donc le `title` et ajoutez en une fois tous vos Workers initiaux via `add`, puis terminez votre tour sans chercher les outils du tableau dans ce même tour.

### Les quatre états d'un Worker : ne jamais utiliser `kill` comme une pause

La commande `swarm{action:"status"}` affiche l'état temps réel de chaque Worker. Il n'en existe que quatre :

| État | Signification et comportement | Conduite à tenir |
| :--- | :--- | :--- |
| `waiting` | En veille sur le tableau, **ne consomme aucun token** | Ne se réveille que lorsqu'il est mentionné via `@name`, `@<prefix>` ou `@all` ; il suffit de lui poster un message pour lui confier une tâche |
| `working` | En train de réfléchir, d'appeler un outil ou d'attendre la réponse du modèle | Vous pouvez poster un message à l'avance : il le lira à la fin de son tour, inutile de le relancer |
| `stopped` | Non chargé en mémoire après un redémarrage du service | Une mention `@name` sur le tableau le réactive automatiquement, exactement comme un Worker en `waiting` |
| `killed` | Détruit définitivement, avec suppression de son espace `share` / `branch` | Impossible à réanimer et nom non réutilisable ; pour reprendre le travail restant, il faut ajouter un nouveau Worker via `add` |

Retenez une règle simple : l'état `waiting` **est déjà une mise en pause gratuite**. Un Worker inactif resté sur le tableau ne coûte rien ; ne recourez à `kill` que lorsque vous êtes certain de ne plus en avoir besoin ou qu'il est coincé dans une boucle infinie.

### Six bonnes pratiques avancées pour gagner en efficacité et éviter les dérapages

Pour faire tourner `/swarm` sans accroc, tout repose souvent sur six habitudes détaillées dans la documentation mais faciles à oublier sur le terrain :

1. **Référencez les messages précédents par numéro plutôt que de copier-coller des résumés** : chaque publication sur le tableau reçoit un numéro séquentiel `#seq`. Pour solliciter un relecteur ou un Worker en aval, écrivez directement `@verifier check #4 and #6` ou `@parser match the signature in #8` au lieu de reformuler les rapports précédents ; vous économisez du contexte et évitez les déformations.
2. **Une mention `@` est une sonnette de réveil, pas une mise en copie (CC)** : chaque personne mentionnée en trop réveille un agent supplémentaire et consomme un tour de tokens. Lors des échanges directs (comme `author <-> verifier`), demandez aux Workers de ne mentionner que le prochain intervenant concerné, et de n'appeler `@coordinator` que pour la livraison finale (au format convenu `@coordinator [done] <summary>`) ou en cas de blocage nécessitant un arbitrage ; réservez `@all` aux règles globales ou changements d'interface qui concernent absolument tout le monde.
3. **Activez les Channels au-delà de 8 Workers ou en multi-domaines** : lorsque `swarm` prend en charge l'action `channel`, créez des canaux par domaine avec `swarm{action:"channel", op:"create", channel:"parser", topic:"lexer and parser"}` et rattachez les nouveaux membres via `channels:["parser"]`. Comme tous les membres sont par défaut dans `main`, l'intérêt des canaux repose sur le fait de **garder les discussions techniques dans leur canal dédié** (`#parser`, `#ui`) afin que `main` reste calme et réservé aux décisions transverses et livrables finaux. Pour interroger un autre canal, utilisez `@#parser` plutôt que `@all`, puis archivez le canal une fois le chantier clos avec `op:"archive"`.
4. **Héritez d'un contexte déjà chaud avec `fork`** : tout Worker créé via `add` démarre à froid par défaut, sans voir la conversation principale ni les investigations précédentes. Si une piste d'analyse doit se diviser en branches parallèles ou si vous devez relayer un Worker qui a déjà lu le cœur du code, passez `fork:"<member>"` (ou `"coordinator"`) pour reprendre immédiatement avec un contexte déjà chargé.
5. **En cas d'épuisement de quota, changez de modèle sur place au lieu de tout détruire** : sur un grand essaim, il arrive fréquemment qu'un Worker atteigne sa limite de quota (après l'erreur, son `status` revient à `waiting` et il ne redémarre pas seul). Vérifiez alors `quota_remaining` et `quota_resets` avec `swarm{action:"models"}`, puis, dès que le membre ciblé est en `waiting`, exécutez `swarm{action:"model", name:"parser", model:"<nouveau-modèle>"}` (le Coordinator peut aussi omettre `name` ou passer `"coordinator"` pour basculer lui-même). **Tout son historique de conversation est conservé et le travail reprend immédiatement sur le nouveau modèle**, sans avoir à `kill` puis tout reconstruire.
6. **Prévoyez 1 Verifier contradictoire pour 2 à 4 auteurs, avec interdiction d'éditer les fichiers** : affectez 1 `verifier` pour 2 à 4 développeurs, dédié à la lecture des diffs, à l'exécution des tests et à la chasse aux cas limites, avec retours directs via `@auteur`. La règle d'or est que **le relecteur signale les problèmes sans jamais modifier le code** — s'il commence à éditer les fichiers lui-même, il entrera immédiatement en conflit avec l'auteur d'origine.

Enfin, pour lancer d'un seul coup un groupe de Workers homogènes ou répartis par lots, vous pouvez passer `n` ou une liste `tasks` dans `swarm{action:"add"}`, ce qui génère automatiquement `<name>-1` à `<name>-<k>` (`@<name>` interpelle tout le groupe, `@<name>-1` un membre précis). Un Worker peut également utiliser `add` pour recruter ses propres assistants sur une sous-tâche, à charge pour lui d'intégrer leur travail puis d'exécuter `kill` sur ses helpers.

---

## IV. Workflows dynamiques Python `run_workflow` : coder l'orchestration

Dans les deux approches précédentes, c'est le LLM qui décide au fil de la conversation quel agent appeler ensuite. Mais certains traitements possèdent un flux de contrôle parfaitement déterministe qui se décrit bien mieux en code : lister 15 fichiers modifiés, lancer 15 modèles légers en parallèle selon une grille de revue fixe, collecter les réponses JSON structurées pour filtrer les alertes critiques, puis confier la synthèse à un relecteur principal.

Faire enchaîner 15 appels d'outils au LLM en langage naturel est à la fois lent, coûteux et sujet aux oublis. La troisième approche d'Antigravity s'appelle `run_workflow` : **écrire un court script Python asynchrone qui exprime l'orchestration directement sous forme de code** (nécessite Python 3.8+ dans le `PATH`, avec support du `await` au niveau racine).

Vous pouvez fournir le code directement via `Script`, mais sur le terrain il vaut nettement mieux l'enregistrer dans le répertoire scratch et transmettre son chemin absolu via `ScriptPath` : en cas d'erreur, la trace indique exactement le numéro de ligne, ce qui rend les itérations beaucoup plus confortables. Les paramètres externes sont injectés dans le dictionnaire `args` via `Args` ; le script s'exécute par défaut dans `WORKSPACES[0]`. Les workflows rapides (comme un simple fan-out d'appels d'outils) peuvent utiliser `WaitMsBeforeAsync` (jusqu'à `10000` ms) pour renvoyer leur résultat dans le même tour, tandis que les scripts longs s'exécutent en arrière-plan avec notification de rappel à la fin.

### Les 6 primitives clés et `call_tool`

L'environnement d'exécution expose nativement 6 primitives d'orchestration, complétées par `call_tool` pour invoquer directement des outils :

| Primitive | Comportement et points clés |
| :--- | :--- |
| `phase(name)` | Ouvre une phase nommée ; les journaux suivants et les cartes d'agents sont regroupés par phase dans l'interface |
| `log(*args)` | Écrit dans la section `Logs:` du résultat du workflow et s'affiche en direct dans l'interface (`print()` alimente quant à lui `Output:`) |
| `agent(...)` | Déclare un agent de workflow avec `prompt`, `schema`, `role`, `type_name`, `workspace`, `model` ; définition paresseuse, rien ne s'exécute tant qu'il n'est pas `await` ou invoqué |
| `parallel(items, fn)` | Exécute `fn(item)` en parallèle et renvoie les résultats dans l'ordre initial ; **le moindre échec annule immédiatement toutes les autres tâches du lot** |
| `pipeline(items, fn)` | Exécute `fn(item)` séquentiellement élément par élément et renvoie les résultats dans l'ordre |
| `trajectory(...)` | Lit les étapes de la session antérieures au lancement de `run_workflow`, avec filtres `tools`, `types`, `last`, `min_index`, `max_index` ; les anciennes étapes purgées de la mémoire ont l'état `CLEARED` et `output` à `None`, nécessitant un repli sur `transcript.jsonl` / `transcript_full.jsonl` |
| `call_tool(name, **args)` | Appelle directement un outil autorisé et renvoie un `str` ; un workflow **ne peut pas ouvrir de fenêtre de confirmation utilisateur** : un outil non pré-autorisé ou bloqué par un Hook lève `ToolError` (`.denied == True`) |

### Sortie structurée à contrat fort et deux styles d'invocation

La grande différence entre `run_workflow` et un Subagent classique réside dans le **contrat fort sur la valeur de retour** :

- Chaque appel à `agent(...)` doit obligatoirement fournir un `schema` (dictionnaire ou chaîne JSON Schema ; passez `{"type": "string"}` pour une réponse texte libre). Le sous-agent doit explicitement appeler l'outil intégré `finish` pour soumettre sa réponse, qui est validée par le schéma puis désérialisée vers le script Python ; s'il se termine sans appeler `finish`, le workflow échoue immédiatement.
- `agent(...)` supporte deux modes d'invocation bien distincts (un même objet ne peut utiliser que l'un ou l'autre, jamais les deux) :
  1. **Appel ponctuel (one-shot)** : `res = await agent(prompt, schema=...)` exécute la tâche puis termine l'agent (un second `await` sur le même objet ne relance rien et renvoie le résultat mis en cache).
  2. **Session multi-tours avec conservation de contexte** : déclarez d'abord `reviewer = agent("Instructions permanentes", role="Reviewer")`, puis enchaînez plusieurs `await reviewer(prompt, schema)` qui s'exécutent séquentiellement dans le même contexte conversationnel ; libérez-le explicitement via `del reviewer` une fois terminé (tous les agents sont également nettoyés automatiquement à la fin du workflow).

### Modèle prêt à l'emploi : Discover → revue en fan-out → synthèse avec état

Voici un script Python Workflow directement adaptable. Il commence par récupérer les traces de commandes en échec dans l'historique de la session principale et identifier les fichiers clés modifiés, puis lance une revue parallèle sur chaque fichier avec le niveau `flash`, avant de confier à un `reviewer` avec état la génération d'un rapport JSON structuré suivi d'une seconde passe de priorisation :

```python
import json

# 1. Vérifier d'abord si la conversation principale contient des commandes en erreur avant de lancer ce workflow, pour éviter de les relancer
phase("Discover")
failed_steps = await trajectory(tools=["run_command"], last=15)
recent_errors = [
    s.output[:1500] for s in failed_steps
    if s.status == "ERROR" and s.output
]
log(f"Captured {len(recent_errors)} failed command output(s) from trajectory")

target_dir = args.get("dir", "src/")
files = await agent(
    f"Lister les chemins des fichiers sources principaux dans {target_dir} directement liés aux changements actuels (12 max), en renvoyant uniquement un tableau de chemins.",
    schema={"type": "array", "items": {"type": "string"}},
    role="Discover changed files",
    type_name="research",
    model="flash",
)
log(f"Discovered {len(files)} file(s): {files}")

# 2. Revue parallèle par fichier (fan-out) : utiliser flash pour maîtriser les coûts et imposer une sortie JSON structurée
phase("Review")
review_schema = {
    "type": "object",
    "properties": {
        "file": {"type": "string"},
        "severity": {"type": "string", "enum": ["none", "low", "high"]},
        "issues": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["file", "severity", "issues"],
}

reviews = await parallel(
    files,
    lambda f: agent(
        f"Examiner le fichier {f} pour la sûreté concurrentielle, la gestion des erreurs et les cas limites. S'il n'y a aucun problème, définir severity sur none et issues sur un tableau vide.",
        schema=review_schema,
        role=f"Review {f}",
        type_name="research",
        model="flash",
    ),
)

high_risk = [r for r in reviews if r["severity"] == "high"]
log(f"High-severity files: {len(high_risk)} / {len(reviews)}")

# 3. Relecteur principal avec état : agréger d'abord les points critiques dans un même contexte, puis prioriser les correctifs selon les logs d'erreur
phase("Verify")
reviewer = agent(
    "Vous êtes responsable senior de revue de code : concentrez-vous uniquement sur les défauts réels et reproductibles, sans pinailler sur le style.",
    role="Lead Reviewer",
    type_name="research",
)

summary = await reviewer(
    f"Voici les résultats de revue par fichier : {json.dumps(high_risk, ensure_ascii=False)}\n"
    f"Veuillez dédupliquer et fusionner la liste des défauts réellement bloquants pour la mise en production.",
    schema={
        "type": "object",
        "properties": {
            "blockers": {"type": "array", "items": {"type": "string"}},
            "pass_gate": {"type": "boolean"},
        },
        "required": ["blockers", "pass_gate"],
    },
)

if not summary["pass_gate"] and recent_errors:
    plan = await reviewer(
        f"En tenant compte des récents logs d'erreur de commande de la conversation principale : {recent_errors}\n"
        "Fournir les étapes de correction minimales triées par priorité.",
        schema={"type": "array", "items": {"type": "string"}},
    )
    log("Recommended fix order:", json.dumps(plan, ensure_ascii=False))

del reviewer
print(json.dumps(summary, ensure_ascii=False, indent=2))
```

![Test réel d'un script Python fan-out run_workflow et d'une collaboration sur tableau /swarm](/img/antigravity/10-workflow-swarm-demo.webp)

---

## V. Comment choisir, et les 4 pièges les plus courants en pratique

Si vous hésitez sur le mode le mieux adapté à votre tâche du moment, cet arbre de décision suffit généralement à trancher en quelques secondes :

{% mermaid %}
flowchart TD
    S["Agent unique limité par le contexte, le temps ou la revue"] --> Q1{"Au plus 4 tâches indépendantes ?"}
    Q1 -->|Oui| A1["invoke_subagent : choisir research / self / image-generator selon le besoin"]
    Q1 -->|Non| Q2{"Orchestration exprimable en code déterministe (boucle / fan-out / pipeline / agrégation JSON) ?"}
    Q2 -->|Oui| A2["run_workflow : script Python asynchrone + parallel/pipeline + schema"]
    Q2 -->|Non| A3["/swarm : découpage Coordinator + Workers nommés (workspace: share) + Verifier"]
    A2 --> N2["Pour l'édition de code, penser à configurer workspace: share sur agent"]
    A3 --> N3["Au-delà de 8 membres, ouvrir des Channels ; quota épuisé -> action: model sur place"]
{% endmermaid %}

Pour finir, voici les quatre pièges dans lesquels je suis tombé le plus souvent en multi-agents — et qui coûtent le plus cher en quota :

### Piège 1 : sortir `/swarm` pour modifier un seul fichier

`/swarm` est explicitement estampillé Quota Heavy. En plus de la fenêtre de contexte propre à chaque Worker, les briefs publics du tableau et les annonces du canal `main` sont lus dans le contexte des membres concernés. Pour modifier un seul module, rédiger un article ou mener une investigation ciblée, restez sur l'agent principal ou lancez 1 à 2 `invoke_subagent` : inutile de sortir l'artillerie lourde.

### Piège 2 : rédiger un brief en supposant que l'agent a lu la session principale

Qu'il s'agisse d'`invoke_subagent`, de `swarm add` ou d'`agent()` dans `run_workflow`, un nouvel agent **démarre toujours complètement à froid** : il n'a lu ni la demande initiale de l'utilisateur, ni vos conclusions précédentes, ni les échanges des autres agents du script. Un brief qui se limite à « modifie le parser comme on vient d'en discuter » l'oblige presque à deviner à l'aveugle.

Préciser clairement trois éléments évite 80 % des allers-retours : **quels fichiers lui appartiennent, ce qu'il ne doit absolument pas toucher, et quel critère définit que le travail est terminé**. Et si un long contexte doit réellement être transmis, utilisez directement `fork:"<member>"` dans `/swarm`.

### Piège 3 : prendre `parallel` dans `run_workflow` pour un pool tolérant aux pannes

`parallel(items, fn)` applique une politique strictement fail-fast : dès qu'un seul sous-agent du lot lève une exception ou oublie d'appeler `finish`, **tous les autres agents en cours d'exécution parallèle sont immédiatement annulés**, perdant au passage tous les tokens déjà consommés. Si votre cas d'usage tolère l'échec d'un fichier isolé et que vous souhaitez conserver les résultats valides, enveloppez l'appel dans une fonction `async def` avec un bloc `try / except` renvoyant un dictionnaire d'erreur de substitution, ou basculez sur `pipeline` pour avancer élément par élément.

### Piège 4 : éditer un même dépôt en parallèle sans configurer `workspace: "share"`

Par défaut, `workspace` vaut `inherit`. Dès que deux auteurs modifient des fichiers, lancent `npm run build` ou exécutent des commandes `git` simultanément dans le même dépôt, le dernier écrase au mieux le travail du premier, et au pire tout plante sur un fichier de verrouillage. Faites-en un automatisme : `share` pour les auteurs en parallèle, `inherit` pour la recherche en lecture seule et le `verifier`, et **toujours intégrer les changements dans l'espace de travail principal avant tout nettoyage**.

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article précédent : [Plugins et partage en équipe : `plugin.json`, Marketplace et héritage de configuration](/fr/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/)
- Article suivant : [Sidecars et tâches planifiées : `/schedule`, `/automation` et `sidecar.json`](/fr/2026/11/28/antigravity/11-sidecars-schedule-and-automations/)
