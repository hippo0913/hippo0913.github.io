---
title: "Contexte saturé : guide de survie pour les tâches longues avec Claude Code"
date: 2026-04-07 12:30:00
updated: 2026-04-07 12:30:00
tags:
  - Claude Code
  - Contexte et règles
categories:
  - Outils IA
series: claude-code-advanced
series_index: 2
description: "La saturation du contexte est le mode d'échec le plus fréquent sur les tâches complexes. Voici 3 signaux d'alerte et 3 stratégies concrètes pour préserver la qualité des sorties de Claude Code sur les tâches longues."
cover: /img/covers/claude-workflow.webp
---

Un jour, j'ai utilisé Claude Code pour réécrire en lot 20 documents. En les traitant séquentiellement, arrivé au 5e fichier, il a commencé à écrire le contenu du fichier A dans le fichier B et à exécuter sans hésiter des opérations pourtant explicitement interdites dans `CLAUDE.md`. Claude n'était pas devenu moins bon : sa fenêtre de contexte était simplement pleine, et les instructions ainsi que les conventions initiales avaient été évincées par les nouveaux échanges.

La fenêtre de contexte (*Context Window*) fonctionne comme un bureau de taille fixe : chaque message et chaque contenu de fichier y occupe de la place. Plus le bureau s'encombre, plus chaque nouvel élément risque de faire tomber ce qui s'y trouvait déjà. Dès que Claude perd de vue les conventions clés du projet, la qualité de ses sorties chute brutalement.

Cet article répond à une question précise : **comment préserver la qualité des sorties de Claude Code sur les tâches longues**. Voici le plan : repérer les signaux de saturation → appliquer trois niveaux de stratégies de réponse → concevoir ses tâches de manière préventive → analyser un post-mortem en conditions réelles.

<!-- more -->

---

## Trois signaux d'alerte et méthode de diagnostic

La saturation du contexte ne survient jamais par surprise : elle s'annonce toujours par trois signaux clairs. Plus vous les détectez tôt, moins le coût de reprise est élevé.

### Signal 1 : Claude commence à répéter des opérations

Un fichier tout juste consulté est recherché à nouveau ; un bug déjà corrigé est corrigé une seconde fois. Cela indique que sa mémoire de « ce qu'il vient de faire » devient floue et qu'il doit relancer des recherches pour confirmer l'état courant.

### Signal 2 : les règles de `CLAUDE.md` sont ignorées

Votre `CLAUDE.md` spécifie « utiliser un format uniforme pour les retours d'erreur », mais Claude bascule soudainement vers un autre format. Ce n'est pas de la désobéissance volontaire : le contenu de `CLAUDE.md` a été repoussé en périphérie du contexte, où son poids effectif diminue.

### Signal 3 : les contenus de fichiers se mélangent

Les modifications destinées au fichier A se retrouvent écrites dans le fichier B. C'est le symptôme caractéristique d'un contexte saturé : le modèle n'arrive plus à distinguer nettement le contexte propre à chaque fichier.

**Comment vérifier la consommation du contexte** : tapez `/context` dans Claude Code pour afficher le taux d'occupation actuel. Au-delà de 70 %, il est temps de rester vigilant.

| Signal | Manifestation concrète | Gravité | Action recommandée |
|------|---------|---------|---------|
| Opérations répétées | Même recherche ou modification exécutée deux fois | Moyenne | `/clear` + résumé concis suffit pour repartir |
| Règles ignorées | Violation de conventions explicites de `CLAUDE.md` | Élevée | Redémarrage obligatoire, en rappelant les règles clés dans le prompt |
| Fichiers confondus | Contenu du fichier A écrit dans le fichier B | Critique | Arrêter immédiatement et reprendre avec un fichier de progression |

---

## Stratégies de réponse : trois niveaux, du plus léger au plus structuré

### Option 1 : redémarrage léger — `/clear` + résumé concis

Cas d'usage : saturation simple du contexte sur une tâche qui comporte peu d'étapes.

```bash
# Étape 1 : vider le contexte
/clear

# Étape 2 : résumer l'état actuel et l'objectif suivant en une ou deux phrases dans la nouvelle session
# Ne pas répéter tout l'historique : indiquer seulement "où l'on en est" + "ce qu'il reste à faire"
```

Modèle de prompt de reprise :

```text
État actuel : l'API CRUD Device est terminée et tous les tests passent.
Conventions projet : voir CLAUDE.md.
Étape suivante : implémenter un CRUD similaire pour le modèle SensorData en suivant la structure de Device.
```

**Point clé** : Claude relira automatiquement les détails nécessaires dans les fichiers de code ; il vous suffit de lui indiquer le point de départ et la direction.

### Option 2 : redémarrage par fichier de progression

Cas d'usage : tâche en plusieurs étapes présentant des dépendances entre elles.

Commencez par concevoir un fichier de progression au format JSON :

```json
{
  "task": "Réécrire la série de documentation officielle",
  "total": 20,
  "completed": ["overview.md", "quickstart.md", "setup.md"],
  "in_progress": "best-practices.md",
  "failed": {
    "hooks.md": "Fichier tronqué, à retraiter"
  }
}
```

Après chaque `/clear`, demandez à Claude dans la nouvelle session de lire ce fichier pour reprendre au point d'arrêt :

```text
Lis .claude/scoring/progress/official-doc.json et poursuis avec le prochain fichier non terminé.
Mets à jour le fichier de progression après chaque fichier traité.
```

**Point clé** : un fichier de progression est lisible par la machine ; Claude reprend exactement au bon endroit, sans rien oublier ni refaire.

### Option 3 : redémarrage avec découpage complet

Cas d'usage : la tâche est intrinsèquement complexe et ne tient tout simplement pas dans une seule session.

Principe de découpage : découper par couche, avec une session indépendante par couche :

```text
Session 1 : analyser la structure du module et écrire le plan de refactoring dans REFACTOR-PLAN.md
Session 2 : lire REFACTOR-PLAN.md et refactorer la couche données
Session 3 : lire REFACTOR-PLAN.md et refactorer la couche métier
Session 4 : lire REFACTOR-PLAN.md et mettre à jour les tests
```

Modèle de prompt pour chaque sous-session :

```text
Tâche de refactoring de {nom-du-projet}, étape {N}/{Total}.
Fichier de plan : {PLAN_FILE}
État de l'étape précédente : {brève description}
Objectif de cette étape : {objectif précis}
Une fois terminé, mets à jour le statut de l'étape correspondante dans le fichier de plan.
```

---

## Conception préventive : éviter la saturation du contexte

Les stratégies de réponse servent à éteindre l'incendie ; seule la conception préventive règle le problème à la racine.

### Méthodes pratiques pour découper une tâche

Trois granularités de découpage, à choisir selon le besoin :

- **Par couche** : couche données → couche métier → couche API → tests ; adapté à la refactorisation de modules.
- **Par fichier** : ne toucher que 2 à 3 fichiers par session ; adapté aux corrections de formatage à grande échelle.
- **Par fonctionnalité** : traiter une seule fonctionnalité par session ; adapté au développement de nouvelles demandes.

### Zoom sur le paramètre `max-turns`

Fixez un plafond de tours dès le lancement d'une tâche afin de borner strictement la consommation de contexte :

```bash
# Petite modification sur un fichier : 3 à 5 tours suffisent (--max-turns s'utilise en mode non interactif -p)
claude -p --max-turns 5 "Corriger le déréférencement nul dans login.js"

# Tâche moyenne : 10 tours
claude -p --max-turns 10 "Ajouter la suppression logique (soft delete) au modèle Device"

# Tâche complexe : 15 tours ; au-delà, découper la tâche
claude -p --max-turns 15 "Refactoriser la couche de données du module user"
```

Si la tâche n'est pas terminée dans la limite de tours fixée, cela signifie qu'elle doit être découpée, et non qu'il lui faut davantage de tours.

### Isoler les traitements en lot avec des Subagent

Les tâches en lot (modifier 20 fichiers, traiter 10 modules) sont celles qui saturent le plus vite le contexte. Utilisez des Subagent pour isoler chaque sous-tâche dans sa propre fenêtre de contexte :

> Utilise des Subagent pour corriger en parallèle le formatage de chaque fichier Markdown sous `source/_posts/`. Chaque Subagent ne traite qu'un seul fichier.

Chaque Subagent dispose de sa propre fenêtre de contexte indépendante, sans interférer avec les autres.

**Points d'attention** :
- Les Subagent ne peuvent pas partager directement leur état ; ils doivent échanger des informations via des fichiers.
- Chaque sous-tâche doit être suffisamment indépendante, sans dépendances complexes entre fichiers.
- Cette approche convient particulièrement aux opérations mécaniques comme les corrections de formatage ou le renommage en lot.

| Mesure préventive | Cas d'usage | Paramètre / méthode clé |
|---------|---------|-------------|
| Découpage par couche | Refactorisation de module | Une couche par session, liaison via un fichier de plan |
| Découpage par fichier | Corrections de formatage, remplacements en lot | 2 à 3 fichiers par session |
| Découpage par fonctionnalité | Développement de fonctionnalités | Une fonctionnalité par session |
| `max-turns` | Toutes les tâches moyennes à grandes | 5 / 10 / 15 selon la complexité |
| Subagent | Opérations mécaniques en lot | Sous-tâches indépendantes coordonnées par fichiers |

---

## Post-mortem en conditions réelles : réécrire 20 documents en lot

Ce cas est tiré d'un de mes projets réels : réécrire en lot 20 traductions de la documentation officielle sur mon blog avec Claude Code.

### Problème : saturation du contexte dès le 5e document en traitement séquentiel

Au départ, tout tournait dans une seule session en séquence : lire l'original → réécrire selon la grille d'évaluation → auto-vérification → passer au suivant. Dès le 5e document, Claude a commencé à oublier la grille d'évaluation et à ignorer les exigences de formatage de `CLAUDE.md`, avec un taux d'occupation du contexte dépassant 90 %.

### Évolution de la solution : trois itérations

**Version 1 : session unique + redémarrage manuel**

Un `/clear` tous les 5 documents, puis j'indiquais manuellement à Claude où reprendre. Le défaut : il fallait redécrire la grille d'évaluation à chaque redémarrage, avec un risque élevé d'oubli.

**Version 2 : reprise sur point d'arrêt par fichier de progression**

J'ai introduit un fichier de progression JSON (exactement la structure de l'option 2 ci-dessus) et demandé à Claude de le lire après chaque redémarrage pour reprendre au point d'arrêt. Le progrès était net, mais autour du 15e document, traiter 5 fichiers dans une même session finissait tout de même par saturer le contexte.

**Version 3 : orchestrateur + Subagent en parallèle (solution retenue)**

Voici l'architecture finale :

```bash
# Orchestrateur : la session principale se limite à l'ordonnancement, sans traiter les articles elle-même
# Lire le fichier d'avancement → Lancer un Subagent → Vérifier le résultat → Mettre à jour l'avancement

# Un Subagent indépendant par article
claude -p --max-turns 20 "Selon les critères de .claude/scoring/profiles/official-doc.yaml,
réécrire source/_posts/ai-tools/official-docs/hooks.md.
Une fois terminé, mettre à jour le statut dans .claude/scoring/progress/official-doc.json."
```

L'idée directrice : la session principale se limite à l'orchestration et ne touche jamais au contenu des articles. Chaque Subagent traite un seul document de façon isolée, avec son propre contexte complet et sans aucune interférence. En traitant ainsi les 20 documents en parallèle, le taux de réussite du premier coup est passé de 60 % à plus de 95 %.

---

## Synthèse et antisèche de gestion du contexte

| Complexité de la tâche | Scénarios typiques | Stratégie recommandée | Action clé |
|-----------|---------|---------|---------|
| Simple (1–3 tours) | Correction d'un bug sur un seul fichier | Aucune mesure particulière | Exécution normale |
| Moyenne (5–10 tours) | Développement d'une fonctionnalité, modification de configuration | Plafond `max-turns` | `claude -p --max-turns 10` |
| Complexe (10–20 tours) | Refactorisation de module, modifications multi-fichiers | Découpage + fichier de progression | Découper par couche ou par fonctionnalité, relier par fichier de progression |
| En lot (20+ sous-tâches) | Réécriture en lot, analyse de tout le projet | Orchestrateur + Subagent | Contexte indépendant pour chaque sous-tâche |

Retenez ces trois réflexes essentiels :

1. **Surveillez les signaux d'alerte** : opérations répétées, règles ignorées ou fichiers confondus — agissez dès que l'un d'eux apparaît.
2. **Redémarrez de manière proactive** : dès que `/context` atteint 70 %, utilisez `/clear` ou un fichier de progression ; n'attendez pas 90 %.
3. **Pensez prévention dès le départ** : découpez les grandes tâches en petites sessions et confiez les traitements en lot à des Subagent pour maîtriser la consommation de contexte dès le début.

---

## Navigation de la série

- Sommaire : [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Article précédent : [Dérapages avec Claude Code : ces moments qui rendent fou](/fr/2026/04/07/ai-tools/claude-code-pitfalls-common-mistakes/)
- Article suivant : [7 anti-patterns à éviter dans votre CLAUDE.md](/fr/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/)
