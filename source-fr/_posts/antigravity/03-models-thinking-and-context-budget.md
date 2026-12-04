---
title: "Choix des modèles, Thinking Levels et gestion des tokens de contexte"
date: 2026-11-28 18:00:00
updated: 2026-11-28 18:00:00
tags:
  - Antigravity
  - Gemini
  - Contexte et règles
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 3
description: "Aligné sur la documentation officielle models et context-and-tokens d'Antigravity : à partir de la liste de modèles réellement relevée en local avec agy v1.5.19, cet article clarifie le choix entre Gemini, Claude et Orchestrator, les Thinking Levels, la composition de la fenêtre de contexte, le chargement différé MCP ainsi que les bonnes pratiques autour de /context et /compact."
cover: /img/antigravity/03-models-context-cover.webp
---

Après deux semaines d'utilisation d'`agy` sur des projets réels, on se heurte vite à quatre formes classiques de ralentissement :

- garder le niveau de réflexion maximal pour modifier deux lignes de YAML, et attendre trente secondes de raisonnement interne pour obtenir cinquante mots ;
- conserver un seul modèle lourd de bout en bout, de la conception d'architecture jusqu'aux retouches massives de tests, en voyant le quota fondre et la latence grimper ;
- prolonger la même session sur trente ou quarante échanges en accumulant de gros journaux et des pistes abandonnées dans la fenêtre, jusqu'à ce que le modèle perde le fil ;
- brancher cinq ou six serveurs MCP d'un coup en craignant que leurs définitions d'outils n'aient déjà saturé le contexte avant même de commencer à travailler.

En m'appuyant sur la liste complète des modèles relevée en local avec `agy v1.5.19` et sur les guides officiels `models` et `context-and-tokens`, je détaille ici comment choisir son modèle, doser les Thinking Levels, comprendre ce qui occupe la fenêtre de contexte et adopter les bons réflexes au quotidien pour maîtriser sa consommation de tokens.

<!-- more -->

![Choix des modèles, niveaux de réflexion et budget de contexte dans Antigravity](/img/antigravity/03-models-context-map.webp)

---

## 1. Sortie réelle d'`agy models` en local : comment distinguer les cinq familles de modèles

La liste des modèles visibles varie légèrement selon les droits associés au compte (Free / Pro / Ultra / Gemini Enterprise). Le plus fiable reste donc de lancer directement `agy models` dans votre terminal. Voici l'intégralité des modèles disponibles retournés en local sur `agy v1.5.19` :

![Sortie réelle d'agy models en local](/img/antigravity/03-agy-models-demo.webp)

La liste compte plus d'une vingtaine d'entrées, mais elle se regroupe en réalité en cinq grandes familles au rôle bien défini :

| Catégorie | IDs de modèles relevés en local | Positionnement et cas d'usage |
| :--- | :--- | :--- |
| Gamme principale Gemini 4 | `gemini-4-neon-{low,medium,high,xhigh}`<br>`gemini-4-carbon-{low,medium,high}`<br>`gemini-4-argon-{low,medium,high}` | **Neon** : modèle principal équilibré entre raisonnement approfondi et réactivité, compatible `xhigh`<br>**Carbon** : orienté raisonnement long et complexe, grandes refactorisations et coordination multi-agents<br>**Argon** : génération antérieure de raisonnement, progressivement remplacée par Neon |
| Exécution légère Gemini 4 | `gemini-4-hydrogen-{low,medium,high,xhigh}` | Modèle d'exécution rapide au quotidien : très réactif pour de petites retouches et l'exécution de tests unitaires ; sert aussi de moteur d'exécution sous-jacent à l'Orchestrator |
| Orchestration (Orchestrator) | `gemini-pro-orchestrator-neon`<br>`gemini-pro-orchestrator` (Carbon)<br>`gemini-pro-orchestrator-argon` | **Orchestration multi-modèles dynamique** : au sein d'un même tour, explore le code et planifie avec un modèle avancé, puis bascule vers Hydrogen pour éditer les fichiers et lancer les vérifications rapidement |
| Flash et modèles open source | `gemini-3.8-flash-{low,medium,high}`<br>`gpt-oss-120b-medium` | **Flash** : haut débit et grande fenêtre, adapté aux scripts `-p` et aux vérifications en CI<br>**GPT-OSS** : option open source figée au niveau `medium` |
| Gamme partenaire Claude 5.5 | `claude-opus-5-5-{low,medium,high}`<br>`claude-sonnet-5-5-{low,medium,high}` | Intégration de modèles tiers, idéale pour les revues de code croisées, la contre-vérification de conceptions complexes ou selon vos préférences de style de code |

{% note info %}
**Attention au cycle de vie des modèles** : la documentation officielle indique déjà que les modèles d'ancienne génération ou de transition — `gemini-3.8-flash`, `gemini-4-argon` et `gpt-oss-120b-medium` — font l'objet d'un retrait progressif, le relais étant assuré par Neon, Carbon et Hydrogen dans Gemini 4. Dans des scripts CI partagés en équipe, mieux vaut extraire `--model` dans une variable d'environnement plutôt que de coder en dur une version précise dans une douzaine de scripts.
{% endnote %}

Au quotidien, ma répartition reste volontairement simple :
- **Développement courant** : `gemini-4-neon-medium` ou `gemini-pro-orchestrator-neon`.
- **Problèmes complexes / refactorisations multi-modules** : `gemini-4-carbon-high` ou `gemini-4-neon-xhigh`.
- **Petites retouches / édition en série de code répétitif** : `gemini-4-hydrogen-low` ou `medium`.
- **Relecture croisée inter-modèles** : une fois l'implémentation terminée avec Gemini, j'enchaîne souvent sur un tour de `claude-opus-5-5-high` ou `claude-sonnet-5-5-high` pour relire le diff ; changer de modèle fait souvent ressortir des angles morts.

---

## 2. Thinking Levels (`--effort`) et mode Orchestrator

Bien choisir le modèle n'est que la première étape : sur un même `gemini-4-neon`, passer de `low` à `xhigh` change radicalement la vitesse perçue, la qualité de sortie et la facture en tokens.

### 1. Comment choisir entre les quatre niveaux

Dans `agy`, le niveau peut être défini dès le lancement via `--effort` ou via le suffixe du nom de modèle, mais aussi ajusté à chaud en cours de session avec `/effort <niveau>` :

```bash
# Méthode 1 : passer --model et --effort séparément
agy --model gemini-4-neon --effort high

# Méthode 2 : utiliser directement l'ID complet avec suffixe de niveau issu de agy models
agy --model gemini-4-neon-xhigh --mode plan
```

Voici comment tracer la frontière entre les quatre niveaux usuels :

| Niveau | Tâches adaptées | Arbitrage en pratique |
| :--- | :--- | :--- |
| `low` | Corriger du texte, compléter un test unitaire, vérifier une option de configuration, formater, rechercher un fichier simple | Réponse quasi instantanée, très peu de tokens de réflexion |
| `medium` | **Niveau principal par défaut** : développement de fonctionnalités courantes, corrections de bugs classiques, intégration d'API | Bon équilibre entre vitesse et précision, couvre 80 % du quotidien |
| `high` | Diagnostic de cause racine, problèmes de concurrence ou de machine à états, refactorisation multi-fichiers, conception technique | Réfléchit avant d'agir, limite les allers-retours et reprises |
| `xhigh` | Anomalies très difficiles à reproduire, arbitrages d'architecture bas niveau (disponible uniquement sur certains modèles comme Neon / Hydrogen) | Temps de réflexion nettement plus long ; à réserver aux cas qui en valent réellement le coût |

Un détail souligné par la documentation officielle mérite d'être retenu : **le `thinking_level` de Gemini et l'`effort` de Claude ne font pas varier exactement les mêmes paramètres**. Chez Gemini, le niveau de réflexion augmente surtout la profondeur du raisonnement interne implicite ; dans la famille Claude, `effort` augmente simultanément le budget global de sortie et le volume d'appels d'outils. Lorsque vous basculez sur Claude 5.5 pour une tâche simple, évitez donc de laisser `high` activé par automatisme.

### 2. Quand passer directement sur Orchestrator

Beaucoup pensent que l'Orchestrator se limite à un routeur statique qui classe le prompt initial. En réalité, il coordonne **deux catégories de modèles au cours d'une même tâche** :

1. un modèle de planification avancé (Neon / Carbon / Argon) explore d'abord le dépôt en lecture seule, découpe les étapes et arrête la stratégie de modification ;
2. une fois le plan clair, l'édition concrète des fichiers, les builds et l'exécution des tests unitaires sont délégués à `gemini-4-hydrogen`, beaucoup plus rapide ;
3. si un test échoue ou si la compilation casse, le contrôle revient au modèle de planification qui ajuste la stratégie, puis relance la vérification jusqu'à obtenir un résultat vert.

Le cas d'usage typique d'Orchestrator correspond aux tâches **« de complexité moyenne à élevée, mais accompagnées de nombreuses modifications mécaniques et de boucles de tests répétées »** — par exemple propager la refonte d'un champ sur 15 fichiers et faire passer toute la suite de tests. Tout faire avec un modèle lourd coûte cher et reste lent ; tout confier à un modèle léger augmente le risque d'oublier des cas limites. Orchestrator réunit précisément les deux avantages.

{% note warning %}
**Une limite stricte d'Orchestrator** : comme Orchestrator pilote lui-même en interne la configuration de raisonnement de ses différents modèles, les options `--effort` et `/effort` définies manuellement **ne s'appliquent pas à Orchestrator**. Si vous voulez forcer explicitement `high` ou `xhigh` pour creuser un bug bas niveau, revenez directement à un modèle autonome comme `gemini-4-neon-xhigh` ou `gemini-4-carbon-high`.
{% endnote %}

### 3. Changer de modèle le temps d'un seul tour : `/model <model> <prompt>`

Souvent, la session principale tourne très bien avec un modèle léger ou équilibré, mais vous bloquez ponctuellement sur un arbitrage d'architecture ou vous souhaitez faire relire un diff par un autre modèle.

Inutile de changer le modèle par défaut de la session puis de revenir en arrière : appelez directement l'autre modèle pour un unique tour en joignant votre prompt :

```text
/model claude-opus-5-5-high Passe en revue les changements non commités, en vérifiant surtout les frontières transactionnelles et les risques de race condition
```

Ce tour s'exécute ponctuellement avec `claude-opus-5-5-high`, puis la session conserve automatiquement votre modèle par défaut initial.

### 4. Un diagramme pour choisir modèle et niveau

{% mermaid %}
flowchart TD
    S["Démarrer une tâche"] --> Q1{"Raisonnement complexe<br/>ou refonte multi-fichiers ?"}
    Q1 -- "Non : retouche rapide / script CI" --> L1["Modèle léger + low / medium<br/>ex. gemini-4-hydrogen-low<br/>ou gemini-3.8-flash-low"]
    Q1 -- "Oui" --> Q2{"Beaucoup d'éditions mécaniques<br/>et de cycles build/tests ?"}
    Q2 -- "Oui" --> O1["Utiliser directement Orchestrator<br/>ex. gemini-pro-orchestrator-neon<br/>(planification et exécution séparées)"]
    Q2 -- "Non" --> Q3{"Besoin de forcer le raisonnement<br/>pour un bug complexe ou une architecture ?"}
    Q3 -- "Oui" --> H1["Modèle principal autonome + high / xhigh<br/>ex. gemini-4-neon-xhigh<br/>ou gemini-4-carbon-high"]
    Q3 -- "Non" --> M1["Modèle principal autonome + medium<br/>ex. gemini-4-neon-medium"]
    O1 --> R1{"Besoin d'un regard croisé<br/>sur un diff critique ?"}
    H1 --> R1
    M1 --> R1
    R1 -- "Oui" --> C1["Changement ponctuel sur un tour<br/>/model claude-opus-5-5-high ..."]
    R1 -- "Non" --> E1["Garder le même modèle pour préserver le cache de préfixe"]
{% endmermaid %}

---

## 3. Que contient réellement la fenêtre de contexte ?

Le guide officiel `context-and-tokens` utilise une analogie très juste : **traitez la fenêtre de contexte comme de la mémoire vive (RAM), pas comme un disque dur**. Même avec une fenêtre annoncée à 512K ou 1M de tokens, y empiler des logs sans rapport et du code obsolète dilue l'attention du modèle, fait grimper la latence et dégrade la précision des réponses.

Lors d'une session standard, le contexte envoyé au modèle se compose principalement de cinq blocs :

| Composant | Mode de chargement | Budget et mécanisme anti-inflation |
| :--- | :--- | :--- |
| Prompt système et outils intégrés | Préfixe permanent à chaque requête | Maintenu par Antigravity en tête de requête, optimal pour le taux de succès du cache |
| Always-On Rules | Injectées automatiquement au démarrage de la session | Les règles globales et projet partagent un **budget de 20 000 tokens** (plafond de 24 000 octets par fichier) |
| Index des Skills | Divulgation progressive (à la demande) | Seuls le nom et une courte description de déclenchement restent chargés ; le contenu de `SKILL.md` n'est lu que si la tâche correspond |
| Définitions d'outils MCP | Chargement différé (lazy-loading) par défaut | Le schéma complet des paramètres reste sur disque et n'est chargé qu'au moment d'appeler l'outil |
| Historique de conversation et sorties d'outils | S'accumule au fil des tours | Principal poste de consommation ; compressé en Checkpoint via `/compact` automatique ou manuel |

Trois mécanismes intégrés dans Antigravity sont précisément conçus pour empêcher l'explosion du contexte ; les comprendre évite bien des inquiétudes inutiles :

### 1. Budget dédié de 20 000 tokens pour les Rules et dégradation automatique

Les fichiers `AGENTS.md`, `GEMINI.md` et `.agents/rules/*.md` (marqués comme permanents) que vous placez au niveau global ou projet ne sont pas injectés sans limite : ils partagent un **budget strict de 20 000 tokens**, avec un plafond de **24 000 octets** par fichier individuel.

Si une équipe dépose par erreur dans le dépôt un guide de style de plusieurs dizaines de milliers de mots qui dépasse ce seuil, Antigravity ne fait pas déborder la fenêtre : il rétrograde automatiquement les fichiers de règles les plus volumineux en **pointeurs à la demande (on-demand pointers)**, dont le contenu complet n'est lu que lorsqu'une condition de déclenchement correspond. Malgré ce garde-fou, mieux vaut réserver les Rules aux invariants à respecter à chaque échange et déplacer les procédures détaillées ou manuels longs dans des Skills.

### 2. Divulgation progressive des Skills

Chaque Skill (`.agents/skills/<name>/SKILL.md`) a une empreinte minimale au repos : le système n'inscrit que son `name` et sa `description` dans un index léger. Ce n'est que lorsque votre demande correspond au domaine du Skill que l'agent appelle `read_file` pour lire le fichier `SKILL.md` complet et `references/`. Installer une dizaine de Skills en local ne ralentit donc pratiquement pas vos sessions quotidiennes.

### 3. Chargement différé (lazy-loading) des outils MCP par défaut

Avec certains clients d'agents, configurer quatre ou cinq serveurs MCP (GitHub, Jira, Chrome DevTools, base de données) posait un vrai problème : rien que les schémas JSON de plusieurs dizaines d'outils consommaient vingt à trente mille tokens dès le premier tour.

Antigravity active par défaut le **chargement différé MCP** :
- au démarrage, seule une liste légère des noms d'outils exposés par chaque serveur MCP est placée dans l'index ;
- les schémas complets de paramètres restent sur disque en local (`<appDataDir>/mcp/<serverName>/<toolName>.json`), sans occuper le contexte actif ;
- le schéma correspondant n'est lu à la demande que lorsque l'agent décide réellement d'invoquer un outil MCP précis.

Vous pouvez donc garder plusieurs serveurs MCP courants connectés en permanence sans devoir les activer ou les désactiver manuellement avant chaque tâche.

---

## 4. Quatre habitudes concrètes pour maîtriser la consommation de tokens

Le système protège efficacement les Rules, les Skills et MCP, mais ce qui finit par saturer une fenêtre reste l'effet boule de neige quotidien des **lectures de fichiers, sorties de commandes et longs historiques de discussion**. En prenant ces quatre habitudes, la stabilité des sessions longues progresse nettement.

### Habitude 1 : surveiller `/context` et lancer `/compact` par jalons avec des priorités

N'attendez pas que le modèle commence à oublier vos consignes ou à répondre à côté pour nettoyer le contexte.

- Tapez **`/context`** régulièrement : la commande affiche la répartition des tokens de la session en cours — capacité totale, ventilation par catégorie (conversation, sorties d'outils, Rules, Skills, MCP) et nombre de Checkpoints déjà créés.
- **Compressez manuellement `/compact` à chaque jalon** : dès que vous terminez une étape cohérente (par exemple « cause racine identifiée, prêt à passer à l'implémentation » ou « module A terminé et tests verts, passage au module B »), lancez une compression volontaire.
- **Précisez toujours ce qu'il faut conserver** : un `/compact` nu risque de résumer trop agressivement une contrainte critique. Prenez l'habitude d'ajouter une ligne directrice :

```text
/compact Conserve les contraintes de migration des nouvelles colonnes de la table users, le format de réponse API validé et les 2 chemins de tests d'intégration encore en échec
```

- **Isolez les questions annexes avec `/btw`** : si, en plein milieu d'une tâche, vous voulez simplement demander « vérifie rapidement la version de Node requise dans `package.json` », ne polluez pas le fil principal ; passez par `/btw` pour garder cette parenthèse hors de l'historique principal.

### Habitude 2 : cibler les fichiers avec `@` plutôt que laisser l'agent faire des `grep` sur tout le dépôt

Pour le même problème, deux formulations peuvent faire varier la consommation d'un facteur dix :

- Formulation vague : « Regarde pourquoi l'endpoint de connexion renvoie parfois une erreur 401 » → l'agent va lancer des `grep` sur tout le dépôt, ouvrir sept ou huit middlewares et fichiers de configuration, parcourir les routes, et brûler trente à quarante mille tokens en entrée avant même de toucher une ligne de code.
- Formulation ciblée : « `@src/auth/jwt.ts` `@src/middleware/session.ts` : erreur 401 intermittente lors du rafraîchissement du token, examine en priorité le contrôle d'expiration et le verrou de rafraîchissement concurrent » → les deux fichiers clés sont directement ciblés et la cause racine ressort en deux étapes.

Même principe pour les journaux d'erreur : **ne collez que la stack trace utile et une trentaine de lignes autour**, ou écrivez le log complet dans un fichier pour laisser l'agent filtrer par mot-clé via une commande, plutôt que de coller deux mille lignes de build directement dans l'invite.

### Habitude 3 : déléguer l'exploration multi-répertoires à un Subagent en lecture seule

Pour explorer un gros dépôt, recenser toutes les références d'une option de configuration à travers des dizaines de services ou remonter une chaîne d'appels inter-modules, l'agent doit lire beaucoup de fichiers et enchaîner une dizaine de recherches. **90 % de ces étapes intermédiaires ne sont que du bruit d'exploration** : si tout s'exécute dans la session principale, la fenêtre est déjà à moitié pleine avant même le début des modifications.

La méthode la plus propre consiste à confier l'investigation au Subagent intégré en lecture seule (comme `research`) :
- le Subagent cherche et lit des dizaines de fichiers dans sa propre fenêtre de contexte isolée ;
- à la fin, il ne renvoie à la session principale qu'une synthèse concise : **liste des fichiers, numéros de lignes et conclusions** ;
- votre session principale reste propre, ne dépense que quelques centaines de tokens pour récupérer l'analyse et peut passer immédiatement à l'édition.

### Habitude 4 : ne pas casser inutilement le cache de préfixe (Prompt Caching)

Beaucoup de développeurs cherchent à économiser sur les tokens de sortie, alors que le gros de la facture provient en réalité du **préfixe d'entrée renvoyé à chaque tour**.

Reprenons les vraies métriques `usage` mesurées dans l'article précédent avec `agy -p ... --output-format json` sur `agy v1.5.19` :

```json
{
  "usage": {
    "input_tokens": 14195,
    "output_tokens": 51,
    "thinking_tokens": 0,
    "cache_read_tokens": 9987,
    "total_tokens": 14246
  }
}
```

Même sur une petite tâche en deux étapes, sur 14 195 tokens en entrée, **9 987 proviennent directement de `cache_read_tokens` (soit un taux de succès du cache d'environ 70 %)**. Le moteur conserve tout le préfixe stable — prompt système, définitions d'outils, Rules et historique antérieur — dans le KV Cache : tant que le préfixe reste identique octet pour octet au tour suivant, il est réutilisé, ce qui accélère la réponse et réduit fortement le quota consommé.

À l'inverse, trois réflexes maladroits **invalident instantanément le cache de préfixe** et obligent à recalculer des dizaines de milliers de tokens dès le tour suivant :

1. **Changer sans cesse de modèle principal au sein d'une longue session** : les caches ne sont pas partagés entre familles de modèles différentes. Pour demander ponctuellement un second avis, utilisez `/model <model> <prompt>` sur un seul tour plutôt que de basculer la session entière.
2. **Modifier les fichiers de Rules permanents en pleine session** : les Rules se trouvent tout au début de la requête ; changer un seul octet au début du préfixe invalide tout l'historique mis en cache derrière. Après une modification de Rules, le plus propre est d'ouvrir une nouvelle session.
3. **Lancer `/compact` par réflexe tous les deux échanges** : la compression réécrit l'historique antérieur, ce qui revient à purger volontairement l'ancien cache. Tant que le niveau de la fenêtre reste sain (quelques tours seulement, sans gros journaux accumulés), inutile de compresser : laisser le cache de préfixe enchaîner les hits reste plus rapide et plus économique.

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article précédent : [Workflow quotidien avec la CLI `agy` et commandes les plus fréquentes](/fr/2026/11/28/antigravity/02-agy-cli-daily-workflow/)
- Article suivant : [Commandes slash de workflow : `/plan`, `/learn`, `/goal`, `/grill-me` et `/boost`](/fr/2026/11/28/antigravity/04-core-workflow-slash-commands/)
