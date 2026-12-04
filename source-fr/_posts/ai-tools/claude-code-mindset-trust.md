---
title: "Quand faire confiance à Claude Code et quand reprendre la main"
date: 2026-04-07 11:30:00
updated: 2026-04-07 11:30:00
tags:
  - Claude Code
  - Workflow et prise en main
categories:
  - Outils IA
series: claude-code-advanced
series_index: 5
description: "Tout le code ne mérite pas d'être confié à l'IA. Un cadre de confiance en feu tricolore pour doser votre niveau de délégation sur chaque tâche."
cover: /img/covers/claude-workflow.webp
---

Plus on utilise Claude Code, plus une question centrale finit par s'imposer : le code qu'il vient d'écrire en 3 minutes, puis-je le commiter tel quel ? Lui faire une confiance aveugle n'est pas réaliste ; tout relire ligne par ligne est trop lent et annule tout le gain de productivité de l'IA.

Cet article vous propose un cadre de décision concret pour déterminer rapidement, avant de confier une tâche à Claude, jusqu'où lui laisser la main et sur quels points concentrer votre revue.

<!-- more -->

---

## Le cadre de confiance en feu tricolore

Je classe mes tâches de développement quotidiennes en trois catégories, associées chacune à un niveau de confiance de type feu tricolore :

| Niveau | Type de tâche | Critère de décision | Niveau de revue | Exemples |
|---|---|---|---|---|
| Feu vert | Code boilerplate, documentation, formatage | Une erreur se détecte et se corrige en moins de 5 minutes | Vérifier uniquement le résultat | Modèles CRUD, README, corrections de lint |
| Feu orange | Logique métier, changements de configuration, conception d'API | Une erreur demande plus de 30 minutes d'investigation | Revue du diff obligatoire | Règles de points de fidélité, schéma de base de données, variables d'environnement |
| Feu rouge | Code de sécurité, migrations de données, logique financière | Une erreur est irréversible ou coûte très cher | Revue ligne par ligne ou écriture manuelle | Logique d'authentification, scripts de migration en production, calculs de paiement |

### Feu vert : déléguez en toute confiance

Les tâches « feu vert » se caractérisent par des schémas bien établis et un résultat prévisible. Prenons par exemple la génération d'un modèle de données CRUD par Claude :

```bash
# Exemple de prompt pour une tâche feu vert
> Écris un modèle Go User avec les champs ID, Name, Email et CreatedAt,
> et génère le handler CRUD correspondant avec le framework Gin.
```

La définition du modèle et l'enregistrement des routes produits par Claude comportent rarement des erreurs : ce type de code est très standardisé et, même en cas de petit défaut, la compilation ou les tests le révèlent immédiatement. La validation est tout aussi simple :

```bash
# Validation rapide d'une tâche feu vert : compilation + tests verts suffisent
go build ./... && go test ./... 
```

Pour une tâche feu vert, je n'entre pratiquement jamais dans le détail du code : je vérifie simplement que le résultat final passe les contrôles.

### Feu orange : laissez-le faire, mais relisez le diff

Sur une tâche « feu orange », je laisse Claude produire une première version, mais j'examine ensuite soigneusement les changements avec `git diff`. Par exemple, lors d'une modification de schéma de base de données, je vérifie les points suivants :

```bash
# Consulter le diff complet pour vérifier le périmètre modifié
git diff --stat                # Voir d'abord quels fichiers ont changé
git diff                       # Puis inspecter le détail des changements

# Points d'attention : types de champs, valeurs par défaut, index, suppression accidentelle d'autres champs
```

Les points essentiels à vérifier sur une tâche feu orange : le périmètre des modifications dépasse-t-il ce qui était attendu ? Des cas limites ont-ils été oubliés ? Les valeurs de configuration sont-elles exactes ?

### Feu rouge : faites-le vous-même, ou revoyez tout avec une rigueur extrême

L'exemple le plus parlant de tâche « feu rouge » est le code lié à la sécurité. Prenez une logique d'authentification JWT : Claude peut parfaitement générer du code qui fonctionne, tout en contenant des failles de sécurité :

```go
// Claude peut générer un code comme celui-ci — fonctionnel mais risqué
token, err := jwt.Parse(tokenString, func(token *jwt.Token) (interface{}, error) {
    return []byte("my-secret-key"), nil  // Clé codée en dur, sans vérification de l'algorithme de signature
})
```

Ce code s'exécute sans erreur, mais il ne vérifie pas `SigningMethod` (un attaquant peut contourner la vérification avec l'algorithme `none`) et la clé secrète est codée en dur. Pour le code de sécurité, le critère de revue n'est pas « ça tourne », mais « chaque détail doit résister à une attaque ».

---

## Formule de décision et processus pas à pas

Si vous ne voulez pas consulter le tableau à chaque fois, voici une formule simple pour trancher rapidement :

> **Niveau de confiance = Vitesse de récupération × Niveau de maîtrise**

- Récupération rapide (un `git revert` suffit, ou simple documentation sans impact sur l'exécution) → tendance à faire confiance
- Récupération lente (base de données modifiée, service en production interrompu) → tendance à la méfiance
- Domaine que vous maîtrisez bien (vous repérez un défaut au premier coup d'œil) → tendance à faire confiance
- Domaine que vous maîtrisez mal (vous n'êtes pas sûr que ce soit juste) → tendance à la méfiance

Les deux dimensions sont élevées → feu vert. L'une des deux est faible → au minimum feu orange.

### Déroulons le processus de décision complet

Prenons une tâche concrète : ajouter au blog une fonctionnalité de génération automatique de résumés d'articles.

1. **Vitesse de récupération** : la modification porte sur la logique de génération ; une simple commande `git revert` permet de revenir en arrière → rapide
2. **Niveau de maîtrise** : je connais très bien le moteur de templates d'Hexo ; une erreur saute immédiatement aux yeux → maîtrisé
3. **Conclusion** : feu vert — je laisse Claude l'écrire, et je lance simplement `hexo server` pour vérifier le rendu

```bash
# Validation d'une tâche feu vert : aperçu local pour vérifier le rendu
hexo clean && hexo server
# Ouvrir http://localhost:4000 dans le navigateur pour vérifier le résumé généré
```

Prenons maintenant une autre tâche : modifier un script de migration de base de données destiné à la production. La récupération est lente (une erreur à l'exécution peut entraîner une perte de données) et mon niveau de maîtrise sur cette partie est moyen → **feu orange tirant vers le rouge** : je laisse Claude rédiger une première ébauche, mais elle doit impérativement être testée et validée à plusieurs reprises en environnement de test avant toute mise en production.

---

## Revue en pratique : que vérifier dès que Claude rend sa copie

Une fois que vous décidez de relire le code, passez cette checklist en revue point par point :

| # | Point de contrôle | Action concrète |
|---|---|---|
| 1 | Chemins de fichiers | Exécuter `git diff --name-only` pour vérifier que seuls les fichiers ciblés ont été modifiés |
| 2 | Contenu supprimé | Parcourir les lignes commençant par `-` dans `git diff` pour s'assurer qu'aucune logique utile n'a été effacée par erreur |
| 3 | Valeurs codées en dur | Rechercher les clés secrètes, URL et nombres magiques, et vérifier leur validité |
| 4 | Gestion des erreurs | Vérifier l'absence d'erreurs avalées en silence (blocs `catch` vides) ou de fallbacks superflus |
| 5 | Cas limites | Contrôler la prise en charge des valeurs nulles, de la concurrence et des entrées volumineuses |
| 6 | Cohérence de style | Vérifier que le nommage, le formatage et l'arborescence respectent les conventions du projet |

Inutile de tout lire ligne par ligne. Commencez par `git diff --stat` pour vérifier le périmètre des changements ; s'il est cohérent, concentrez-vous sur ces 6 points. Pour les contrôles récurrents (comme la cohérence de style ou les valeurs codées en dur), déclarez directement ces règles dans le fichier `CLAUDE.md` du projet : Claude les appliquera dès la génération, ce qui allégera d'autant votre charge de revue.

---

## Ma répartition réelle et son ajustement au fil du temps

Dans mon développement quotidien, la répartition ressemble à peu près à ceci :

- **60 % feu vert** — je laisse Claude faire et je vérifie uniquement le résultat
- **30 % feu orange** — je laisse Claude produire la première version, puis je relis et j'ajuste
- **10 % feu rouge** — je le fais moi-même, ou j'utilise Claude pour la recherche tout en écrivant le code à la main

Ce ratio n'est pas figé. Au début d'un nouveau projet, la part de feu orange est plus élevée (les conventions ne sont pas encore posées) ; une fois les règles bien établies, la proportion de feu vert augmente naturellement. Je déclare ma politique de confiance directement dans le `CLAUDE.md` du projet, afin que Claude sache lui aussi ce qu'il peut exécuter en autonomie :

```yaml
# Exemple de déclaration de politique de confiance dans CLAUDE.md

## Niveaux de confiance

### Feu vert (exécution directe sans confirmation)
- Formatage du code, correction d'erreurs de lint
- Mise à jour de la documentation et des commentaires
- Génération de code répétitif à partir des motifs existants

### Feu orange (revue du diff requise après exécution)
- Modification de la logique métier
- Modification des fichiers de configuration
- Ajout de nouvelles dépendances

### Feu rouge (confirmation obligatoire avant exécution)
- Modification du code d'authentification/autorisation
- Migration de base de données
- Logique liée aux paiements ou à la facturation
```

L'essentiel est d'**ajuster ce curseur dynamiquement selon votre capacité de récupération et votre maîtrise du sujet**, plutôt que d'appliquer une règle rigide. L'objectif de ce cadre de confiance n'est pas de brider Claude, mais de concentrer votre temps de revue là où il a le plus d'impact.

---

## En résumé

1. Classez chaque tâche avec le cadre en feu tricolore : déléguez sur feu vert, relisez le diff sur feu orange, gardez la main sur feu rouge.
2. Appuyez-vous sur la formule « Vitesse de récupération × Niveau de maîtrise » pour décider vite, sans avoir à consulter le tableau à chaque fois.
3. Inscrivez votre politique de confiance dans `CLAUDE.md` afin que Claude connaisse lui aussi ses limites, ce qui évite les allers-retours inutiles de confirmation.

Prochaine étape : ouvrez votre projet le plus utilisé et prenez 5 minutes pour classer vos tâches courantes en vert, orange et rouge dans votre `CLAUDE.md`. Au fil de vos prochaines sessions, vous saurez de plus en plus intuitivement quand déléguer.

---

## Navigation dans la série

- Sommaire : [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Article précédent : [Comment donner des instructions à Claude Code : techniques de prompting en pratique](/fr/2026/04/07/ai-tools/claude-code-mindset-prompting/)
- Article suivant : [Ma SOP quotidienne avec Claude Code : procédure opérationnelle standard](/fr/2026/04/07/ai-tools/claude-code-mindset-daily-sop/)
