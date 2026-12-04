---
title: "7 anti-patterns à éviter dans votre CLAUDE.md"
date: 2026-04-07 13:00:00
updated: 2026-04-07 13:00:00
tags:
  - Claude Code
  - Contexte et règles
categories:
  - Outils IA
series: claude-code-advanced
series_index: 3
description: "CLAUDE.md est votre fichier de configuration le plus important. Mal rédigé, il fait pourtant plus de mal que de bien : voici 7 anti-patterns courants et les bonnes pratiques correspondantes."
cover: /img/covers/claude-workflow.webp
---

Le contenu de `CLAUDE.md` est chargé dans la fenêtre de contexte à chaque conversation. Un fichier `CLAUDE.md` de 700 lignes consomme environ 8 000 à 10 000 tokens sur les 200K tokens que compte la fenêtre de contexte de Claude Code — cela paraît modeste à première vue, mais une fois ajoutés vos prompts, vos fichiers de code et l'historique de la conversation, cet espace fond très vite. Plus votre `CLAUDE.md` est volumineux, moins il reste de place pour le travail réel.

Cet article regroupe en trois thèmes les 7 pièges que j'ai rencontrés : comment rédiger les règles, où les placer et comment les maintenir. Chaque partie associe exemples erronés et correctifs, suivis d'une antisèche récapitulative en fin d'article.

<!-- more -->

---

## Trois principes pour rédiger vos règles : concision, direction et précision

Trois des sept anti-patterns tiennent directement à la formulation des règles elles-mêmes : un fichier trop long (anti-pattern 1), des interdictions sans alternative (anti-pattern 2) et des consignes trop abstraites (anti-pattern 7). Regroupons-les en trois principes.

### Principe 1 : rester sous les 200 lignes

Tout entasser dans `CLAUDE.md` — conventions du projet, décisions historiques, documentation d'architecture — donne une impression d'exhaustivité, mais oblige Claude à tout relire à chaque session. Un `CLAUDE.md` de moins de 200 lignes pèse environ 2 000 à 3 000 tokens, un coût tout à fait raisonnable. Au-delà de 500 lignes, il est temps d'alléger.

Le contexte du projet et les dossiers de décision d'architecture (ADR) ont leur place dans des documents dédiés : une simple mention dans `CLAUDE.md` du type « Pour les décisions d'architecture, voir `docs/adr/` » suffit. Claude ira les consulter de lui-même dès qu'il en aura besoin.

```markdown
# Structure recommandée pour CLAUDE.md (environ 100 lignes)

## Informations projet (5-10 lignes)
Framework, langage, base de données, répertoires clés

## Conventions de code (15-20 lignes)
Nommage, gestion d'erreurs, journalisation et habitudes quotidiennes essentielles

## Points d'attention (5-10 lignes)
Exigences de sécurité, actions interdites

## Commandes courantes (5 lignes)
build, test, deploy
```

### Principe 2 : préférer les consignes positives aux simples interdictions

Le problème des règles qui se contentent de dire « ne fais pas A », c'est que Claude sait qu'il doit éviter A, mais ne sait pas s'il doit opter pour B ou pour C. Si vous écrivez simplement « Ne pas utiliser `fmt.Println` », Claude risque de passer à `log.Println` alors que vous attendiez le logger personnalisé du projet.

Associez toujours la bonne pratique à chaque interdiction :

```markdown
# Mauvais : uniquement des interdictions
- Ne pas utiliser fmt.Println
- Ne pas coder en dur
- Ne pas ignorer les erreurs

# Correct : interdiction + alternative
- Utiliser internal/logger pour les logs, ne pas utiliser fmt.Println
- Lire les secrets depuis les variables d'environnement, ne pas les coder en dur
- Traiter et retourner explicitement chaque erreur, ne pas l'ignorer avec _
```

### Principe 3 : être suffisamment concret pour être exécutable

Des règles comme « garder le code propre » ou « suivre les bonnes pratiques » n'apportent strictement rien à Claude. « Propre » et « de haute qualité » recouvrent des réalités très différentes selon les développeurs : Claude peut juger qu'ajouter 10 lignes de commentaires à chaque fonction est un gage de qualité, tandis que vous préférez ne commenter que lorsque c'est réellement nécessaire.

Remplacez les formulations abstraites par des instructions concrètes :

```markdown
# Abstrait → Concret
« Garder le code propre »          → « Toute fonction publique doit avoir un commentaire godoc, pas les privées »
« Écrire du code de qualité »      → « Aucune fonction ne doit dépasser 50 lignes, découper au-delà »
« Suivre les bonnes pratiques »    → « Envelopper les erreurs via Wrap d'internal/errors, ne pas renvoyer error brut »
« Faire attention à la sécurité »  → « Toutes les requêtes SQL doivent être paramétrées, jamais de concaténation »
```

Critère simple : en lisant la règle, Claude peut-il l'appliquer directement sans avoir à deviner ? Si oui, la règle est bien formulée.

---

## Frontières de responsabilité : global, projet et Hooks

L'anti-pattern 3 (placer des règles propres à un projet dans le `CLAUDE.md` global) et l'anti-pattern 6 (mettre dans `CLAUDE.md` une règle qui devrait être un Hook) relèvent au fond du même problème : la règle n'est pas au bon endroit.

### Répartition entre trois niveaux : global, projet et Hooks

| Niveau de configuration | Emplacement du fichier | Portée | Contenu adapté | Exemples |
|--------|---------|---------|-----------|------|
| `CLAUDE.md` global | `~/.claude/CLAUDE.md` | Tous les projets | Habitudes générales de travail, préférences de langue | « Répondre en français », « Privilégier les commandes non interactives » |
| `CLAUDE.md` projet | `CLAUDE.md` à la racine du projet | Projet courant | Conventions spécifiques, structure des répertoires, règles de nommage | « API avec le framework Gin », « Base de données PostgreSQL » |
| Hook | `.claude/settings.json` | Projet courant | Règles à appliquer de manière strictement obligatoire | « Le build doit réussir avant tout commit », « Interdire `rm -rf` » |

Erreur classique : écrire « Base de données PostgreSQL » dans le `CLAUDE.md` global. Résultat : lorsque vous basculez sur votre projet de blog, Claude continue d'essayer d'appliquer des conventions PostgreSQL.

### Contraintes dures (Hooks) vs contraintes souples (`CLAUDE.md`)

Les règles de `CLAUDE.md` reposent sur la discipline de Claude, mais il ne s'en souviendra pas systématiquement. Une règle impérative comme « exécuter `hexo generate` avant chaque commit pour vérifier le build » doit être imposée par un Hook.

Format de configuration réel d'un Hook (`.claude/settings.json`) :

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
            "command": "hexo generate || { echo 'Échec du build Hexo, commit bloqué' >&2; exit 2; }"
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "notify.sh"
          }
        ]
      }
    ]
  }
}
```

Règle de décision simple : si le non-respect d'une consigne entraîne des conséquences graves (échec du build, perte de données, faille de sécurité), passez par un Hook. S'il s'agit seulement de préférences ou de style, `CLAUDE.md` suffit.

---

## Pièges de maintenance : générer sans relire et laisser vieillir

L'anti-pattern 4 (laisser Claude générer `CLAUDE.md` sans retouche) et l'anti-pattern 5 (ne jamais le mettre à jour) vont de pair : le premier part sur de mauvaises bases, le second néglige l'entretien dans la durée.

### Générer sans relire : un mauvais point de départ

Si vous ouvrez un projet vide et demandez à Claude de « rédiger un `CLAUDE.md` », vous obtiendrez généralement des généralités standardisées — « suivre les bonnes pratiques Go », « bien commenter le code », « utiliser des codes d'erreur standard ». Or, dans mon projet backend Go, je n'utilise pas les codes d'erreur HTTP standard, mais un système personnalisé de codes d'erreur métier. Le `CLAUDE.md` généré par Claude n'en disait pas un mot.

La valeur d'un `CLAUDE.md` ne réside pas dans son formalisme, mais dans sa fidélité à votre connaissance réelle du projet. Vous pouvez tout à fait demander à Claude une première ébauche, à condition de relire chaque ligne et de corriger tout ce qui ne correspond pas à la réalité.

### Ne pas mettre à jour : des règles qui induisent en erreur

Un `CLAUDE.md` écrit au lancement du projet puis figé pendant des mois ne suit plus l'évolution du code. La règle « Toutes les API renvoient du JSON » a peut-être évolué vers « Certaines API renvoient du Protobuf ». Une règle obsolète est pire que l'absence de règle : elle oriente activement Claude dans la mauvaise direction.

**Quand mettre à jour `CLAUDE.md` :**

```markdown
# Quand mettre à jour CLAUDE.md
- La sortie de Claude ne correspond pas aux attentes → ajouter la règle appropriée
- Le projet adopte un nouveau framework ou outil → ajouter les conventions associées
- L'équipe prend une nouvelle décision technique → mettre à jour la règle et supprimer l'ancienne
- Un module est supprimé ou refactoré → nettoyer les règles devenues obsolètes
- Revue régulière (conseillée chaque mois) → retirer les règles qui ne s'appliquent plus
```

Procédure à suivre lorsque Claude a un comportement inattendu : vérifiez d'abord si une règle correspondante figure dans `CLAUDE.md` → s'il n'y en a pas, ajoutez une consigne concrète → si elle existe déjà mais n'est pas respectée, c'est qu'elle est trop abstraite ou qu'elle mérite d'être promue en Hook.

---

## Antisèche récapitulative

| Anti-pattern | Symptôme | Bonne pratique | Emplacement |
|--------|------|---------|---------|
| Fichier fourre-tout | 700 lignes regroupant toutes les normes | Moins de 200 lignes, uniquement l'essentiel du quotidien | `CLAUDE.md` projet |
| Interdictions seules | Liste de « ne pas faire » sans alternative | Associer la bonne pratique à chaque interdiction | `CLAUDE.md` projet |
| Règles projet en global | Nom de framework dans `~/.claude/CLAUDE.md` | Habitudes générales en global, règles projet dans le répertoire du projet | Global vs projet |
| Générer sans relire | Utiliser tel quel le fichier généré par Claude | Relire ligne par ligne et adapter à la réalité du projet | `CLAUDE.md` projet |
| Écrire et oublier | Aucune mise à jour pendant des mois | Revue mensuelle + ajout de règle à chaque incident | `CLAUDE.md` projet |
| Hook mis dans `CLAUDE.md` | Vérification pré-commit écrite dans `CLAUDE.md` | Imposer les règles obligatoires via un Hook | `.claude/settings.json` |
| Règles trop abstraites | « Suivre les bonnes pratiques » | Formuler des consignes concrètes et directement exécutables | `CLAUDE.md` projet |

**Modèle minimal de `CLAUDE.md`** (prêt à copier et adapter) :

```markdown
# Nom du projet

## Informations projet
- Framework/Langage :
- Répertoires clés :

## Conventions de code
- Style de nommage :
- Gestion des erreurs :
- Outil de logging :

## Interdictions
- Ne pas faire xxx, utiliser plutôt yyy (chaque règle donne une direction)

## Commandes courantes
- Build :
- Tests :
- Déploiement :
```

La qualité d'un `CLAUDE.md` ne se mesure pas à l'étendue de ce qu'il couvre, mais à la justesse, à la précision et au caractère directement exécutable de chaque règle. Commencez par sécuriser ces trois points ; le reste viendra naturellement au fil de la maintenance.

---

## Navigation de la série

- Sommaire : [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Article précédent : [Contexte saturé : guide de survie pour les tâches longues avec Claude Code](/fr/2026/04/07/ai-tools/claude-code-pitfalls-context-management/)
- Article suivant : [Comment donner des instructions à Claude Code : techniques de prompting en pratique](/fr/2026/04/07/ai-tools/claude-code-mindset-prompting/)
