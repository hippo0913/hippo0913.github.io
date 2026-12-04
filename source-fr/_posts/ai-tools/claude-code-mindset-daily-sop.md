---
title: "Ma SOP quotidienne avec Claude Code : procédure opérationnelle standard"
date: 2026-04-07 14:00:00
updated: 2026-04-07 14:00:00
tags:
  - Claude Code
  - Workflow et prise en main
categories:
  - Outils IA
series: claude-code-advanced
series_index: 6
description: "Du démarrage d'une tâche jusqu'au commit final, je suis une procédure opérationnelle fixe. Plus besoin de me demander quoi faire ensuite : il suffit de dérouler les étapes."
cover: /img/covers/claude-workflow.webp
---

La semaine dernière, alors que je rédigeais un nouvel article dans le dépôt de mon blog, Claude Code a pris l'initiative de modifier les tags de trois autres articles — il estimait que « les tags n'étaient pas assez normalisés ». En lançant `git diff`, j'ai découvert des changements éparpillés sur quatre fichiers, alors que le seul fichier que je voulais vraiment retoucher ne comportait qu'une ligne modifiée.

Ce n'est pas que Claude manque d'intelligence ; c'est moi qui ne lui avais pas posé assez de garde-fous. Depuis cet incident, j'ai figé une procédure opérationnelle standard (SOP) qui relie en un seul fil les techniques de prompting, la gestion de la confiance et les retours d'expérience sur les pièges rencontrés dans les articles précédents. En suivant cette procédure, mon taux de dérapage a chuté de plus de moitié.

<!-- more -->

---

## Démarrer une nouvelle tâche : 3 réflexes

Chaque fois que j'ouvre Claude Code pour attaquer une nouvelle tâche, j'exécute trois vérifications. Cela prend moins d'une minute, mais fait économiser des heures de débogage.

### 1. Vérifier le répertoire courant

Quand on mène plusieurs projets en parallèle, c'est le piège le plus fréquent : on croit modifier une API backend, alors qu'on est en train de toucher au thème du blog.

```bash
# Prendre l'habitude : la première commande est toujours celle-ci
pwd
# /home/user/workspace/projects/l4_cloud/backend
```

Si le répertoire n'est pas le bon, faites immédiatement un `cd` vers le projet visé ou ouvrez une nouvelle fenêtre de terminal. Ne commencez jamais à travailler depuis le mauvais dossier : Claude modifiera consciencieusement le mauvais projet.

### 2. Formuler l'objectif en une phrase

Entre un bon prompt et un mauvais prompt, l'écart de résultat est abyssal :

```bash
# Mauvais exemple : vague, multi-objectifs
claude "Améliorer un peu l'expérience utilisateur"

# Bon exemple : clair, unique, bien délimité
claude "Ajouter un champ de recherche à la liste des utilisateurs (filtre flou par nom et e-mail), en s'inspirant du composant de pagination existant"
```

Le principe clé : **quoi faire** + **jusqu'où aller** + **sur quoi s'appuyer**. Dès que ces trois éléments sont réunis, Claude cesse d'improviser.

### 3. Faire lire le code à Claude avant toute modification

Sauter cette étape est le piège dans lequel je suis tombé le plus souvent. Quand Claude modifie du code sans avoir lu l'existant, il finit soit par réinventer la roue, soit par casser un endroit qu'il ne devait pas toucher.

```bash
# Pour modifier du code existant, la première instruction ressemble toujours à ceci
claude "Examine d'abord l'implémentation actuelle de la liste des utilisateurs (src/pages/UserList.tsx), explique-moi ce que tu prévois de modifier, sans toucher au code."
```

Le plan de modification qu'il vous retourne sert de base à votre revue. Si quelque chose cloche, ajustez le tir avant qu'il n'édite le moindre fichier ; si le plan tient la route, un simple « exécute ce plan » suffit. Trente secondes investies pour éviter une demi-heure de reprise.

---

## En cours d'exécution : le mode points de contrôle

Je ne laisse jamais Claude dérouler toutes les étapes d'une seule traite. Je travaille plutôt en boucle de « points de contrôle » : Claude réalise 3 à 5 étapes, je passe en revue, puis je valide la manche suivante.

| Phase du cycle | Votre rôle | Critère de validation |
|---|---|---|
| Exécution par Claude | Observer la sortie pour vérifier qu'il reste dans le cadre | Aucune modification de fichier non autorisée |
| Revue du diff | Lancer `git --no-pager diff` pour inspecter les changements | Périmètre de fichiers exact, aucune suppression superflue |
| Validation ou ajustement | Dire « continue » si tout est bon, sinon corriger le tir | Chaque itération peut être annulée indépendamment |

### Quand interrompre Claude

Vous n'avez pas à attendre que Claude s'arrête de lui-même à chaque jalon. Dès qu'un des signaux suivants apparaît, coupez-le immédiatement :

- **Plus de 5 fichiers modifiés** — une seule fonctionnalité ne devrait pas impacter autant de fichiers ; il a très probablement dévié
- **Modification de fichiers que vous n'avez pas mentionnés** — Claude fait du « nettoyage au passage », vérifiez si c'est réellement souhaité
- **3 cycles consécutifs recherche → édition** — il tourne en rond et a besoin d'une nouvelle direction
- **Apparitions répétées de « laisse-moi reconsidérer » dans sa sortie** — le contexte est pollué, envisagez un `/clear`

Pour l'interrompre, rien de plus simple : intervenez directement sans attendre la fin de l'opération en cours.

### Comment effectuer la revue

```bash
git --no-pager diff           # Voir l'ensemble des modifications
git --no-pager diff --stat    # Aperçu rapide du nombre de fichiers et lignes modifiés
```

Grille de revue :

| Point de contrôle | Ce qu'il faut vérifier | Signal d'alerte |
|---|---|---|
| Périmètre des fichiers | Seuls les fichiers liés à l'objectif sont touchés | Apparition de fichiers hors sujet |
| Code supprimé | Les lignes retirées ne sont plus utilisées ailleurs | Grosses suppressions sans remplacement |
| Style des ajouts | Nommage et indentation alignés sur l'existant | Introduction d'un nouveau style de code |
| Valeurs codées en dur | Les paramètres sont extraits en constantes | Apparition de nombres magiques |
| Commentaires | La logique critique est expliquée clairement | Bruit de commentaires inutiles |

Si la revue est concluante, répondez « continue » ou « commit ». En cas de problème, indiquez précisément ce qui ne va pas et demandez à Claude de corriger.

---

## Quand ça dérape : le chemin d'escalade

Tout ne se passe pas toujours sans accroc. Dès qu'un problème survient, j'applique une escalade progressive en quatre niveaux :

| Niveau | Situation | Action | Exemple |
|---|---|---|---|
| Niveau 1 | Légère dérive de direction | Ajuster le prompt dans la session courante | « Mauvaise piste, je veux X et non Y ; annule et recommence » |
| Niveau 2 | Hors sujet complet / contexte confus | Réinitialiser la session avec `/clear` | Repartir de zéro avec un prompt plus précis |
| Niveau 3 | Même erreur répétée | L'inscrire dans `CLAUDE.md` | Figer la bonne règle dans la configuration du projet |
| Niveau 4 | Règle écrite mais toujours enfreinte | Ajouter un Hook bloquant | Contrôle automatisé impossible à contourner |

### Niveau 1 : ajuster le prompt

La majorité des soucis se règlent à ce stade. Claude a mal interprété le besoin ; il suffit de le recadrer explicitement :

```text
Tu ne vas pas dans la bonne direction. Je veux ajouter le filtre côté frontend, pas modifier la requête backend.
Annule les modifications précédentes et modifie uniquement le fichier UserList.tsx.
```

### Niveau 2 : vider le contexte et repartir proprement

Lorsque le contexte s'allonge, Claude « garde en mémoire » sa mauvaise piste initiale et y revient sans cesse. Inutile de s'acharner :

```bash
/clear
# Recommencer avec un prompt plus précis
claude "Modifier uniquement UserList.tsx pour ajouter un champ de recherche côté frontend filtrant la liste des utilisateurs. Ne pas toucher au backend."
```

### Niveau 3 : formaliser la règle dans `CLAUDE.md`

Si Claude répète toujours la même faute — par exemple, mon projet impose des codes d'erreur métier à cinq chiffres mais il en génère systématiquement trois — ce n'est pas la faute de Claude : c'est que votre règle n'est pas écrite noir sur blanc.

```markdown
# À ajouter dans CLAUDE.md
## Convention des codes d'erreur
- Format des codes métier : 5 chiffres, les 2 premiers identifient le module
- Exemples : `40001` (module utilisateur), `50012` (module commande)
- Ne pas utiliser les codes HTTP comme codes d'erreur métier
```

`CLAUDE.md` constitue une contrainte souple : Claude s'efforce de la suivre, mais rien ne garantit qu'il s'en souviendra à chaque coup.

### Niveau 4 : verrouiller avec un Hook

La règle est écrite, mais Claude continue de l'enfreindre ponctuellement ? Faites-la passer au rang de Hook pour en faire une contrainte dure :

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "if": "Bash(git commit *)",
            "command": "cd /path/to/project && go test ./... || { echo 'Échec des tests, commit bloqué' >&2; exit 2; }"
          }
        ]
      }
    ]
  }
}
```

Ce Hook signifie : avant chaque `git commit` exécuté par Claude, lancer automatiquement la suite de tests. Si les tests échouent, le commit est bloqué. Un Hook agit comme une porte de contrôle au niveau système, impossible à contourner — c'est toute la différence avec une règle dans `CLAUDE.md`.

---

## Clôturer une tâche : 3 étapes finales

### 1. Relire le diff final

```bash
git --no-pager diff           # Relire l'intégralité des modifications
git --no-pager diff --stat    # Statistiques des modifications
```

C'est votre dernière ligne de défense. Posez-vous trois questions essentielles :
- Toutes les modifications correspondent-elles bien à ce que vous avez demandé ?
- Un fichier nécessaire a-t-il été oublié ?
- Reste-t-il du code de débogage ou temporaire ?

### 2. Vérifier en local

Selon la nature de la tâche, la commande de validation change :

| Type de tâche | Commande de vérification | Points à confirmer |
|---|---|---|
| Développement backend | `go test ./...` ou `npm test` | Tous les tests passent |
| Modification de configuration | `hexo clean && hexo server` | Démarrage local sans erreur |
| Rédaction d'article de blog | `hexo server` → aperçu navigateur | Mise en page, liens et images corrects |
| Modification CI/CD | Vérifier la syntaxe du fichier workflow | Déclencheurs et étapes exacts |
| Correction de bug | Reproduire le scénario du bug d'origine | Bug corrigé sans régression |

### 3. Commiter et pousser

```bash
git add src/pages/UserList.tsx          # N'indexer que les fichiers concernés
git commit -m "feat: ajouter la recherche sur la liste des utilisateurs"
git push
```

Les messages de commit suivent le format Conventional Commits :
- `feat:` nouvelle fonctionnalité
- `fix:` correction de bug
- `post:` article de blog
- `docs:` mise à jour de documentation
- `refactor:` refactoring

**Ne faites jamais `git add .`** — vous embarqueriez absolument tout dans le commit, y compris des fichiers temporaires indésirables.

---

## Maintenance hebdomadaire : 10 minutes

Consacrez 10 minutes par semaine à entretenir la configuration du projet pour qu'elle reste saine.

### Passer en revue `CLAUDE.md`

```bash
wc -l CLAUDE.md   # Vérifier le nombre total de lignes
```

Checklist :
- Les règles ajoutées la semaine précédente sont-elles toujours utiles ? Supprimez celles liées à des chantiers terminés.
- Certains changements du projet ont-ils rendu des règles obsolètes (par exemple, un changement de framework de test) ?
- Le fichier dépasse-t-il 200 lignes ? Au-delà, il faut élaguer : trop de règles finissent par noyer l'attention de Claude.

### Vérifier les journaux de déclenchement des Hooks

Consultez les logs dans `.claude-output/logs/` pour vous assurer que vos Hooks tournent comme prévu :
- Faux positifs (blocages abusifs) → affiner le `matcher`
- Faux négatifs (cas non interceptés) → compléter le `matcher`

### Nettoyer les résidus

```bash
# Vérifier s'il reste des fichiers temporaires
git status
# Supprimer les fichiers inutiles et mettre à jour le suivi d'avancement
```

---

## En résumé

Toute la SOP tient dans ce tableau :

| Phase | Action | Commande / pratique clé |
|---|---|---|
| Démarrage | Vérifier le répertoire | `pwd` |
| Démarrage | Clarifier l'objectif | Prompt précis : quoi + jusqu'où + référence |
| Démarrage | Lire avant de modifier | « Lis d'abord le code, propose un plan, ne modifie rien » |
| Exécution | Boucle de points de contrôle | Revue `git diff` toutes les 3 à 5 étapes |
| Incident | Escalade N1 à N4 | Ajuster → `/clear` → `CLAUDE.md` → Hook |
| Clôture | Revue + vérification + push | `git diff` → test local → `git add/commit/push` |
| Hebdomadaire | Entretien de la configuration | Revue de `CLAUDE.md` + Hooks + nettoyage |

Une SOP n'a pas besoin d'être complexe ; sa valeur vient du fait de l'appliquer systématiquement. Cette routine me permet de tuer la plupart des dérapages dans l'œuf, au lieu de passer ensuite du temps à réparer les dégâts.

---

## Navigation dans la série

- Sommaire : [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Article précédent : [Quand faire confiance à Claude Code et quand reprendre la main](/fr/2026/04/07/ai-tools/claude-code-mindset-trust/)
- Article suivant : [Construire un backend Go de zéro avec Claude Code](/fr/2026/04/07/ai-tools/claude-code-real-project-go-backend/)
