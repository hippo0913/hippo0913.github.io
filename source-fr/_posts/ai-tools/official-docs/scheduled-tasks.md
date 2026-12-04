---
title: "Lecture approfondie de la doc officielle : Scheduled Tasks — Exécuter des prompts de façon planifiée"
date: 2026-03-27 14:40:00
updated: 2026-04-08 10:00:00
tags:
  - Claude Code
  - Hooks et automatisation
categories: [Outils IA]
series: claude-code
series_index: 28
description: "Comprendre en profondeur la fonctionnalité Scheduled Tasks de Claude Code : maîtrisez les boucles /loop, les rappels ponctuels, les outils de planification cron, ainsi que le mécanisme de gigue (jitter) et la politique d'expiration en pratique."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/fr/scheduled-tasks
---

> hippo : Claude Code renferme une « bombe à retardement » — pas une vraie bombe, bien sûr, mais un système léger de tâches planifiées cron. Vous pouvez demander à Claude de vérifier l'état d'un déploiement toutes les quelques minutes, ou de vous rappeler à 15 h de pousser votre code. Cet article propose une lecture approfondie de la [documentation officielle : Run prompts on a schedule](https://code.claude.com/docs/fr/scheduled-tasks).

---

## 1. De quoi s'agit-il ?

Scheduled Tasks est la fonctionnalité native de planification de tâches de Claude Code. Si vous avez déjà utilisé `crontab` sous Linux, le principe est immédiat : il s'agit essentiellement d'exécuter automatiquement un prompt selon un intervalle défini.

Quelques cas d'usage typiques :

- **Suivre l'état d'un déploiement (polling)** : une fois votre code poussé, inutile d'attendre les bras croisés — demandez à Claude de vérifier toutes les 5 minutes si GitHub Actions a terminé.
- **Surveiller une PR** : laissez Claude contrôler périodiquement l'état de review d'une PR donnée.
- **Suivre un build long** : vous lancez une compilation qui prend du temps et confiez la surveillance à Claude.
- **Programmer un rappel ponctuel** : vous avez une réunion à 15 h et souhaitez que Claude vous prévienne à l'avance.

> **Complément de hippo :** Si votre besoin est plutôt du type « préviens-moi dès que le déploiement échoue », la documentation officielle recommande également la fonctionnalité [Channels](https://code.claude.com/docs/fr/channels) : votre CI peut pousser directement les alertes d'échec dans la session, sans recourir au polling. Le polling reste adapté aux environnements dépourvus de notification push.

**Limite essentielle : les tâches sont limitées à la portée de la session**. Autrement dit, elles vivent dans le processus Claude Code courant ; si vous fermez le terminal, elles disparaissent. C'est la grande différence avec `crontab`, qui opère au niveau du système et survit aux redémarrages, ou avec le déclencheur `schedule` de GitHub Actions, lui aussi persistant. Scheduled Tasks est une planification légère et temporaire à l'échelle de la session, pensée pour dire : « pendant que je travaille, garde un œil là-dessus pour moi ».

La documentation officielle propose un tableau comparatif détaillé des trois modes de planification, très lisible :

| Caractéristique | Cloud | Desktop | `/loop` |
| --- | --- | --- | --- |
| Lieu d'exécution | Cloud Anthropic | Votre ordinateur | Votre ordinateur |
| Ordinateur allumé requis | Non | Oui | Oui |
| Session ouverte requise | Non | Non | Oui |
| Persistance après redémarrage | Oui | Oui | Non (portée session) |
| Accès aux fichiers locaux | Non (clone neuf) | Oui | Oui |
| Serveurs MCP | Connecteurs configurés par tâche | Fichiers de configuration et connecteurs | Hérités de la session courante |
| Demandes de permissions | Non (exécution autonome) | Configurables par tâche | Héritées de la session courante |
| Planification personnalisée | Via `/schedule` en CLI | Oui | Oui |
| Intervalle minimal | 1 heure | 1 minute | 1 minute |

La distinction clé : Cloud n'exige pas que votre ordinateur reste allumé (exécution dans le cloud d'Anthropic), Desktop exige l'ordinateur mais pas de session ouverte, et `/loop` nécessite une session active.

<!-- more -->

---

## 2. Lecture approfondie du guide officiel

### 2.1 Planifier des prompts récurrents avec `/loop`

`/loop` est le moyen le plus rapide de créer une tâche récurrente. Saisissez un intervalle optionnel suivi d'un prompt : Claude crée un job cron en arrière-plan pendant que vous continuez d'utiliser votre session normalement.

**Trois syntaxes possibles :**

```bash
# Syntaxe 1 : intervalle en tête — l'intervalle est placé au tout début
/loop 5m check if the deployment finished and tell me what happened

# Syntaxe 2 : clause every en fin — l'intervalle est placé à la toute fin
/loop check the build every 2 hours

# Syntaxe 3 : intervalle omis — exécution toutes les 10 minutes par défaut
/loop check the build status
```

Claude analyse l'intervalle, le convertit en expression cron, puis vous confirme la fréquence d'exécution et l'identifiant de la tâche.

**Tableau récapitulatif de la syntaxe d'intervalle :**

| Forme | Exemple | Résultat interprété |
| --- | --- | --- |
| Jeton en tête | `/loop 30m check the build` | Toutes les 30 minutes |
| Clause finale `every` | `/loop check the build every 2 hours` | Toutes les 2 heures |
| Sans intervalle | `/loop check the build` | Toutes les 10 minutes par défaut |

Unités prises en charge : `s` (secondes), `m` (minutes), `h` (heures), `d` (jours). Les secondes sont arrondies à la minute supérieure, car la granularité minimale de cron est d'une minute. Si l'intervalle ne divise pas exactement son unité (par exemple `7m` ou `90m`), Claude choisit l'intervalle entier le plus proche et vous indique ce qu'il a retenu.

**Exécuter en boucle une autre commande ou un Skill :**

```bash
# Faire automatiquement la revue d'une PR précise toutes les 20 minutes
/loop 20m /review-pr 1234
```

À chaque déclenchement, Claude l'exécute exactement comme si vous aviez saisi `/review-pr 1234` manuellement. C'est particulièrement pratique pour relancer périodiquement des workflows déjà empaquetés.

### 2.2 Créer un rappel ponctuel

Pour un rappel unique, inutile d'utiliser `/loop` : formulez simplement votre demande en langage naturel. Claude crée une tâche à déclenchement unique qui se supprime automatiquement après exécution.

```bash
# Syntaxe 1 : spécifier une heure précise
remind me at 3pm to push the release branch

# Syntaxe 2 : spécifier un délai relatif
in 45 minutes, check whether the integration tests passed
```

Claude traduit l'horaire en une expression cron fixée à l'heure et à la minute exactes, puis vous indique quand le rappel se déclenchera. Pas besoin d'écrire une expression cron soi-même : il suffit de le dire naturellement.

### 2.3 Gérer les tâches planifiées (`CronCreate` / `CronList` / `CronDelete`)

La gestion des tâches reste tout aussi simple en langage naturel :

```bash
# Voir toutes les tâches planifiées en cours
what scheduled tasks do I have?

# Annuler une tâche (en langage naturel)
cancel the deploy check job
```

Sous le capot, Claude s'appuie sur trois outils dédiés, que vous pouvez aussi invoquer directement :

```bash
# Créer directement une tâche avec CronCreate pour contrôler précisément l'expression cron
# Vérifier l'état de la CI chaque matin à 9h07
CronCreate with cron: "7 9 * * *" prompt: "check CI status" recurring: true
```

**Tableau des trois outils cron :**

| Outil | Rôle | Paramètres clés |
| --- | --- | --- |
| `CronCreate` | Créer une nouvelle tâche | Expression cron à 5 champs, prompt, caractère récurrent |
| `CronList` | Lister toutes les tâches | Aucun paramètre ; renvoie l'ID, la planification et le prompt |
| `CronDelete` | Annuler une tâche | Identifiant de tâche sur 8 caractères |

Chaque tâche possède un **identifiant de 8 caractères**, à passer à `CronDelete` pour l'annuler. Une même session peut conserver jusqu'à **50 tâches** planifiées simultanément.

### 2.4 Fonctionnement des tâches : déclenchement, gigue (jitter), fuseau horaire et expiration

Cette section est essentielle pour bien comprendre le comportement de Scheduled Tasks.

**Fuseau horaire :** tous les horaires utilisent votre fuseau horaire local (Local Timezone), et non UTC. Ainsi, `0 9 * * *` correspond à 9 h du matin dans votre fuseau horaire.

**Mécanisme de gigue (Jitter) :** afin d'éviter que toutes les sessions Claude Code ne sollicitent l'API au même instant, le planificateur applique un décalage déterministe. Ce décalage est dérivé de l'ID de la tâche : pour une même tâche, il reste toujours identique.

**Tableau du comportement de la gigue :**

| Type de tâche | Règle de gigue | Exemple d'impact réel |
| --- | --- | --- |
| Tâche récurrente | Retard maximal de 10 % de la période, plafonné à 15 minutes | Une tâche horaire peut se déclencher à n'importe quel moment entre `:00` et `:06` |
| Tâche ponctuelle (heure pile ou demi-heure) | Avance maximale de 90 secondes | Un rappel fixé à 15 h 00 peut se déclencher dès 14 h 58 min 30 s |
| Tâche ponctuelle (hors heure pile et demi-heure) | Aucune gigue appliquée | Un rappel fixé à 15 h 07 se déclenche exactement à 15 h 07 |

Si vous avez besoin d'un horaire précis, choisissez une minute différente de `:00` et `:30`, par exemple `3 9 * * *` plutôt que `0 9 * * *`.

**Expiration au bout de 7 jours :** les tâches récurrentes expirent automatiquement **7 jours** après leur création ; à l'échéance, elles s'exécutent une dernière fois puis se suppriment d'elles-mêmes. Ce garde-fou évite qu'une boucle oubliée ne tourne indéfiniment. Si vous avez besoin d'une durée plus longue, annulez puis recréez la tâche avant expiration, ou passez à Cloud Scheduled Tasks ou Desktop Scheduled Tasks.

### 2.5 Référence des expressions cron

`CronCreate` accepte les expressions cron standard à 5 champs : `minute hour day-of-month month day-of-week`.

Tous les champs prennent en charge le joker (`*`), les valeurs simples (`5`), les pas (`*/15`), les plages (`1-5`) et les listes séparées par des virgules (`1,15,30`).

**Aide-mémoire des expressions cron :**

| Expression | Signification |
| --- | --- |
| `*/5 * * * *` | Toutes les 5 minutes |
| `0 * * * *` | Chaque heure pile |
| `7 * * * *` | À la 7e minute de chaque heure |
| `0 9 * * *` | Tous les jours à 9 h 00 (heure locale) |
| `0 9 * * 1-5` | Du lundi au vendredi à 9 h 00 (heure locale) |
| `30 14 15 3 *` | Le 15 mars à 14 h 30 (heure locale) |

Dans le champ jour de la semaine, `0` et `7` désignent tous deux le dimanche, et `6` le samedi.

**Syntaxes non prises en charge :** les extensions telles que `L` (dernier jour du mois), `W` (jour ouvré le plus proche), `?` (non spécifié) ainsi que les alias nominaux (`MON`, `JAN`) ne sont pas supportées. Seules les expressions numériques standard à 5 champs sont acceptées.

**Un piège classique :** lorsque le jour du mois et le jour de la semaine sont tous deux contraints (par exemple `0 9 15 * 1`, soit « le 15 du mois ou chaque lundi »), il suffit que l'un des deux champs corresponde pour que la tâche se déclenche. C'est la sémantique standard de `vixie-cron`, pas un bug.

### 2.6 Désactivation et limitations

**Comment désactiver le planificateur :**

```bash
# Désactiver complètement le planificateur cron
export CLAUDE_CODE_DISABLE_CRON=1
```

Une fois cette variable définie, les outils cron et `/loop` deviennent indisponibles et les tâches existantes ne se déclenchent plus.

**Trois limites inhérentes :**

1. **Déclenchement uniquement lorsque Claude est en cours d'exécution et disponible (idle)** : fermer le terminal ou quitter la session supprime toutes les tâches.
2. **Pas de rattrapage des exécutions manquées** : si Claude est occupé sur une tâche longue et manque une échéance, il déclenche une seule exécution de rattrapage une fois libre, et non une par intervalle manqué.
3. **Aucune persistance entre redémarrages** : redémarrer Claude Code efface toutes les tâches de portée session.

Si vous avez besoin d'une exécution autonome sans surveillance, orientez-vous plutôt vers Cloud Scheduled Tasks, le déclencheur `schedule` de GitHub Actions ou Desktop Scheduled Tasks.

---

## 3. Retours d'expérience de hippo

> hippo : Voici mon retour d'expérience concret avec Scheduled Tasks, entre usages au quotidien et pièges rencontrés.

### Scénario 1 : surveiller l'état d'un build GitHub Actions

Après avoir poussé du code sur `master`, j'ai pris l'habitude de laisser `/loop` surveiller le build :

```bash
/loop 5m check the latest GitHub Actions run on master and tell me if it succeeded or failed
```

Je peux ainsi continuer à coder pendant que Claude vérifie toutes les 5 minutes. Dès que le build réussit ou échoue, il me prévient, et j'annule manuellement la tâche une fois le suivi terminé.

### Scénario 2 : rappel pour pousser le code avant une réunion

Quand j'ai une réunion l'après-midi et que je dois pousser mon travail avant :

```bash
remind me 15 minutes before 3pm to commit and push my current changes
```

Ce genre de rappel ponctuel est très pratique : une fois programmé, je n'ai plus besoin d'y penser.

### Piège 1 : des déclenchements retardés qui m'ont longtemps intrigué

Une fois, j'avais configuré une vérification toutes les minutes, mais Claude ne répondait parfois qu'au bout de plusieurs minutes. J'ai fini par comprendre : le planificateur met les tâches en file d'attente avec une priorité basse. Si vous occupez Claude sur autre chose (par exemple une analyse de code), la tâche planifiée attend la fin du tour courant pour se déclencher. Ce n'est pas un bug, c'est le comportement voulu. Avec une fréquence élevée (comme 1 minute) et des requêtes complexes en parallèle, l'intervalle effectif sera nettement supérieur à la valeur configurée.

### Piège 2 : une tâche récurrente expirée sans prévenir

J'avais créé une vérification quotidienne que je voulais laisser tourner sur la durée, avant de constater qu'elle avait disparu : les tâches récurrentes expirent automatiquement après **7 jours**. Même si 7 jours représentent déjà une nette amélioration par rapport à avant, toute planification au long cours impose une solution persistante. Depuis, ma règle est simple : le déclencheur `schedule` de GitHub Actions pour les tâches durables, et `/loop` uniquement pour le polling à court terme.

---

## 4. Questions fréquentes

**Q : Les tâches créées avec `/loop` survivent-elles à un redémarrage de Claude Code ?**
R : Non. Toutes les tâches sont limitées à la portée de la session et disparaissent dès que vous quittez ou redémarrez. Pour une planification persistante, utilisez GitHub Actions ou Cloud Scheduled Tasks.

**Q : J'ai besoin d'un déclenchement à la minute près ; comment éviter la gigue ?**
R : Évitez les heures piles (`:00`) et les demi-heures (`:30`). Utilisez `3 9 * * *` à la place de `0 9 * * *` afin de ne pas tomber sous le coup de la règle de gigue des rappels ponctuels. Les tâches récurrentes conservent un retard maximal de 10 % de la période, mais le décalage est déterministe : il reste identique d'une exécution à l'autre pour une même tâche.

**Q : Combien de tâches peut-on planifier en même temps ?**
R : Jusqu'à 50 tâches simultanées par session, ce qui suffit largement pour la plupart des usages courants.

**Q : Les syntaxes cron `L` (dernier jour du mois) et `W` (jour ouvré le plus proche) sont-elles prises en charge ?**
R : Non. Seules les expressions cron numériques standard à 5 champs sont acceptées (joker, valeur simple, pas, plage et liste séparée par des virgules). Les extensions `L`, `W`, `?`, `MON`, `JAN`, etc., ne sont pas supportées.

**Q : Que signifie « pas de rattrapage des exécutions manquées » pour une tâche récurrente ?**
R : Imaginons une vérification programmée toutes les 5 minutes pendant que Claude traite une requête qui dure 20 minutes. Quatre déclenchements auraient dû avoir lieu, mais une fois libre, Claude n'en exécutera qu'un seul au lieu d'enchaîner 4 exécutions d'affilée.

---

## 5. Résumé

Scheduled Tasks offre à Claude Code un système léger de tâches planifiées à l'échelle de la session : `/loop` pour le polling récurrent, le langage naturel pour les rappels ponctuels, et `CronCreate`/`CronList`/`CronDelete` pour un contrôle fin. Retenez trois points clés : les tâches disparaissent à la fermeture de la session, les tâches récurrentes expirent automatiquement après 7 jours, et éviter les heures piles/demi-heures permet d'écarter la gigue des rappels ponctuels. Pour une planification persistante et autonome, privilégiez GitHub Actions ou Cloud Scheduled Tasks.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Mentions légales et conformité](/fr/2026/03/02/ai-tools/official-docs/legal-and-compliance/)
- Article suivant : [Aide-mémoire CLI Claude Code](/fr/2026/04/03/ai-tools/claude-code-cli-cheatsheet/)

---

*Article basé sur la lecture approfondie de [Run prompts on a schedule](https://code.claude.com/docs/fr/scheduled-tasks)*

*Dernière mise à jour : 2026-04-08*
