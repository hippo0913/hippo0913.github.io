---
title: "Mon workflow complet de blogging avec Claude Code : comment je gère plus de 30 articles"
date: 2026-04-07 13:30:00
updated: 2026-04-07 13:30:00
tags:
  - Claude Code
  - Ingénierie
categories:
  - Outils IA
series: claude-code-advanced
series_index: 8
description: "De la rédaction d'un article à la gestion de tout un blog : plus de 30 articles, Skills, Hooks et déploiement automatisé — voici mon workflow complet avec Claude Code."
cover: /img/covers/claude-practice.webp
---

« Rédige-moi un article sur les Hooks » — je tape cette phrase dans le terminal et, 15 minutes plus tard, l'article est automatiquement en ligne. Toute la chaîne (validation du plan, rédaction du contenu, vérification du build, `git push` et déploiement via GitHub Actions) est exécutée par Claude Code.

Ce blog compte plus de 30 articles : je ne crée aucun fichier à la main, je ne lance pas manuellement `hexo generate`, et je ne fais pas non plus de `git push` manuel. Claude Code, associé à un ensemble de Skills et de Hooks, réduit le cycle d'écriture au strict minimum.

Dans cet article, je partage mon workflow sur quatre niveaux : comment j'écris un article individuel, comment je garantis la qualité, comment je réécris 20 articles par lot, et comment cette configuration a évolué étape par étape. Chaque niveau inclut des configurations directement réutilisables.

<!-- more -->

---

## Vue d'ensemble de la stack technique

Commençons par une vue globale avant de détailler chaque couche :

| Couche | Outil | Rôle |
|--------|-------|------|
| Framework de blog | Hexo 7.3.0 + Butterfly 5.5.4 | Génération de site statique à partir de Markdown |
| Déploiement | GitHub Actions | Build et mise en ligne automatiques après `git push` |
| Conventions rédactionnelles | CLAUDE.md | Définition du ton, des règles de tags et du processus de publication |
| Automatisation | 4 Skills | Création d'article, création de série, publication, réécriture d'articles |
| Filet de sécurité | 4 groupes de Hooks | Blocage de commandes dangereuses, contrôle de build, vérification par capture d'écran, notifications de fin |
| Traitement par lot | Orchestration de Subagents | Boucle automatique `planner → executor → scorer` |
| Évaluation qualité | Profils de notation + scripts | Quantitatif 30 % + qualitatif 70 %, réécriture automatique sous 70 points |

---

## Workflow quotidien : rédiger un nouvel article

### Créer un article : un Skill génère le squelette

Je n'utilise plus `hexo new` à la main ; je passe par mon Skill personnalisé `/blog-new-post`. Sa définition se trouve dans `.claude/commands/blog-new-post.md` et sa logique tient en quatre étapes :

1. Générer un plan à partir du titre et **attendre ma validation avant de poursuivre**
2. Exécuter `yarn hexo new "Titre de l'article"` pour créer le fichier
3. Remplir le corps de l'article et le Front Matter en suivant le guide de style de `CLAUDE.md`
4. Vérifier localement via `hexo server`, puis attendre mon feu vert (« publier »)

Le modèle de Front Matter est figé ; chaque article doit obligatoirement inclure :

```yaml
---
title: Titre de l'article
date: 2026-04-07 13:30:00
updated: 2026-04-07 13:30:00
tags:
  - tag1
categories:
  - categorie
description: Résumé de l'article de moins de 100 caractères, affiché sur les cartes d'accueil et la balise SEO
cover: /img/covers/votre-couverture.webp
---
```

Au début, j'utilisais `picsum.photos` pour générer des images de couverture aléatoires. Par la suite, pour éviter l'instabilité des liens externes, harmoniser le style visuel et accélérer le chargement, j'ai tout migré en local vers `/img/covers/*.webp` (comme dans le Front Matter de cet article). Ce modèle étant inscrit en dur dans `CLAUDE.md`, Claude le respecte systématiquement à chaque création d'article.

### Rédiger le corps : toujours valider le plan d'abord

J'ai pris l'habitude de demander d'abord un plan à Claude, puis de le valider avant de lancer la rédaction. Ce n'est pas par manque de confiance : découvrir au bout de 2 000 mots que l'angle a dévié rend la retouche encore plus pénible qu'une réécriture complète. Concrètement, cela se résume à deux phrases :

```text
Aide-moi à rédiger un article sur XXX, commence par me proposer un plan.
```

Une fois le plan validé :

```text
Rédige le corps de l'article selon ce plan, en respectant le style défini dans CLAUDE.md.
```

Claude s'appuie alors directement sur les règles de `CLAUDE.md` : ton naturel et direct, explication des termes techniques, langage précisé sur chaque bloc de code, balise `<!-- more -->` placée après l'introduction. Plus besoin de répéter ces consignes à chaque session.

### Publier : une seule commande pour mettre en ligne

```bash
/blog-publish
```

Le déroulement de ce Skill est tout aussi limpide :

1. Afficher les changements avec `git status` et `git diff --stat`
2. Vérifier le build localement via `yarn hexo clean && yarn hexo generate`
3. Après confirmation, enchaîner `git add` → `git commit` → `git push`

Environ une minute après le push, GitHub Actions termine le build et l'article est en ligne.

**De l'idée initiale à la mise en ligne, le cycle complet prend 15 à 30 minutes** (selon la longueur de l'article). De mon côté, je n'interviens que deux fois : pour valider le plan et pour confirmer la publication.

---

## Assurance qualité : le filet de sécurité des Hooks

Ce workflow de rédaction paraît simple, mais plusieurs points peuvent mal tourner. Mes Hooks me servent de garde-fous et interceptent l'essentiel des incidents. Voici la configuration complète des Hooks (issue de `.claude/settings.json`) :

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{ "type": "command", "command": ".claude/hooks/block-dangerous.sh" }]
      },
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "hexo clean && hexo generate 2>&1 | tail -5 || { echo 'Échec du build, commit bloqué' >&2; exit 2; }"
        }]
      },
      {
        "matcher": "Edit|Write|MultiEdit",
        "hooks": [{ "type": "command", "command": ".claude/hooks/protect-files.sh" }]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit|MultiEdit",
        "hooks": [{ "type": "command", "command": ".claude/hooks/screenshot-hook.sh" }]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          { "type": "command", "command": ".claude/hooks/notify.sh" },
          { "type": "command", "command": ".claude/hooks/feishu-notify.sh" }
        ]
      }
    ]
  }
}
```

### Hook 1 : blocage des commandes dangereuses

Un jour, Claude a voulu exécuter `rm -rf node_modules` pour nettoyer un cache. La commande en soi n'avait rien de catastrophique, mais je ne veux pas qu'une IA puisse lancer des suppressions récursives librement dans mon dépôt. Le cœur de `block-dangerous.sh` repose sur une liste noire :

```bash
DANGEROUS_LIST="
rm -rf|Suppression récursive forcée
git push --force|Push forcé
git reset --hard|Réinitialisation dure
git clean -fd|Suppression des fichiers non suivis
DROP TABLE|Suppression de table
mkfs|Formatage de système de fichiers
"

while IFS='|' read -r pattern desc; do
  if echo "$COMMAND" | grep -qE "(^|;|&&|\|\|)\s*${pattern}"; then
    echo "Commande dangereuse bloquée : $desc — exécutez-la manuellement si nécessaire"
    exit 2  # exit 2 = bloquer
  fi
done <<< "$DANGEROUS_LIST"
```

Lorsqu'il se déclenche, Claude reçoit le message de blocage et bascule automatiquement sur une alternative sûre. Ce Hook m'a déjà évité au moins 3 `rm -rf` et 1 `git reset --hard`.

### Hook 2 : vérification du build

Avant chaque `git commit`, le Hook lance automatiquement `hexo generate`. Si la génération échoue, le commit est bloqué.

Piège réellement rencontré : dans le Front Matter d'un article, le champ `tags` était mal formaté (il manquait une indentation). Rien ne sautait aux yeux en local, mais après le push la page d'accueil renvoyait une erreur 404. Depuis l'ajout de cette porte de contrôle, ce type d'erreur est intercepté avant le commit, ce qui a évité au moins 5 incidents en production.

### Hook 3 : protection des fichiers sensibles

`protect-files.sh` maintient une liste de fichiers protégés afin d'empêcher Claude de modifier `.env`, `settings.json`, les fichiers de verrouillage (lockfiles) et autres configurations critiques. Une fois, Claude a tenté d'« optimiser » `yarn.lock` — ce Hook l'a arrêté net.

### Hook 4 : vérification par capture d'écran + notifications de fin

Après chaque modification d'article, Puppeteer génère automatiquement une capture d'écran afin que je puisse contrôler le rendu avant le commit. Une fois la tâche terminée, je reçois une notification bureau ainsi qu'une alerte Feishu — je peux ainsi laisser Claude rédiger en arrière-plan sans garder les yeux rivés sur le terminal.

### Récapitulatif des Hooks

| Hook | Moment de déclenchement | Élément bloqué | Interceptions réelles |
|------|-------------------------|----------------|-----------------------|
| `block-dangerous.sh` | `PreToolUse` (`Bash`) | `rm -rf`, `git push --force`, etc. | 3+ fois |
| `hexo generate` | `PreToolUse` (`git commit`) | Commits cassant le build | 5+ fois |
| `protect-files.sh` | `PreToolUse` (`Edit`/`Write`) | `.env`, `settings.json`, etc. | 2+ fois |
| `screenshot-hook.sh` | `PostToolUse` (`Edit`/`Write`) | Aucun (contrôle visuel uniquement) | À chaque modification d'article |
| `notify.sh` | `Stop` (fin de tâche) | Aucun (notification uniquement) | À chaque tâche |

---

## Opérations par lot : réécrire 27 articles avec des Subagents

Au plus fort de la refonte du blog, je devais reprendre et réécrire en profondeur 27 articles d'analyse de documentation officielle. À la main, cela aurait pris au moins deux jours complets ; avec une architecture de Subagents, tout a été bouclé en 2 heures.

### Logique d'orchestration

Une collaboration d'agents en trois couches, orchestrée par le Skill `/doc-rewrite` :

```text
planner (planificateur) → executor (exécuteur) → scorer (évaluateur)
```

1. **Planificateur (`planner`)** : lit l'article existant → récupère le contenu source depuis l'URL de la documentation officielle → établit un plan de réécriture
2. **Exécuteur (`executor`)** : réécrit l'article selon le plan (chaque Subagent ne traite qu'un seul article, sans interférence)
3. **Évaluateur (`scorer`)** : attribue une note quantitative (nombre de blocs de code, longueur, exemples de configuration, etc.) + une note qualitative (évaluation par LLM de la profondeur technique et de l'utilité pratique du code)

Tout article obtenant moins de 70 points passe automatiquement à une itération suivante, jusqu'à 3 tentatives maximum. Un fichier d'avancement enregistre l'état et le score de chaque article.

### Configuration de notation

Les critères d'évaluation sont définis dans `.claude/scoring/profiles/official-doc.yaml` :

```yaml
quantitative:
  weight: 0.3
  checks:
    - id: codeBlocks      # Blocs de code >= 2, 20 pts
      threshold: 2
      score: 20
    - id: configExamples  # Exemples de configuration >= 1, 15 pts
      threshold: 1
      score: 15
    - id: tables          # Tableaux >= 1, 15 pts
      threshold: 1
      score: 15
    - id: wordCount       # Nombre de mots >= 1000, 20 pts
      threshold: 1000
      score: 20
    - id: platitudes      # Formules creuses <= 0, 15 pts
      patterns: ['motif creux A', 'motif creux B']  # Exemple : remplacer par les motifs creux à détecter
      score: 15
qualitative:
  weight: 0.7
  dimensions:
    - id: contentDepth      # Richesse du contenu, 25 pts
    - id: codeUsability     # Utilité pratique du code, 25 pts
    - id: personalExperience # Authenticité du retour d'expérience, 20 pts
pass:
  threshold: 70
  maxIterations: 3
```

La note quantitative pèse pour 30 % et la note qualitative pour 70 %. La partie quantitative est vérifiée par script, tandis que la partie qualitative est évaluée dimension par dimension par le LLM. Si la moyenne pondérée tombe sous 70 points, l'article repart automatiquement en réécriture.

### Résultats mesurés

Les 27 articles ont tous validé le seuil dès la première passe, avec une moyenne de 88,6 :

| Indicateur | Valeur |
|------------|--------|
| Nombre total d'articles | 27 |
| Taux de réussite au premier passage | 100 % (27/27) |
| Score moyen | 88,6 |
| Score maximal | 93 (`cli-reference`, `common-workflows`, `claude-overview`) |
| Score minimal | 78,3 (`claude-quickstart`) |
| Temps moyen | ~4 minutes / article |
| Durée totale | ~2 heures (contre au moins 2 jours à la main) |

---

## Évolution progressive de la configuration

Cette configuration n'a pas été conçue d'un seul bloc. Chaque brique répond à une friction réelle rencontrée en chemin :

| Étape | Élément déclencheur | Configuration ajoutée | Problème résolu |
|-------|---------------------|-----------------------|-----------------|
| Étape 1 : au plus simple | Démarrage du blog | `CLAUDE.md` (10 lignes) | Claude ne connaissait ni le style rédactionnel ni la structure du projet |
| Étape 2 : automatisation | Lassitude après 4 articles | 3 Skills | Créer les fichiers, remplir le modèle, committer et pousser devenait trop répétitif |
| Étape 3 : garde-fous | 2 pushs ayant cassé le build | 3 groupes de Hooks | Build cassé provoquant une 404 en ligne, et tentative de `rm -rf` par Claude |
| Étape 4 : passage à l'échelle | Besoin de réécrire 20+ articles | Orchestration de Subagents + système de notation | Réécriture manuelle trop lente et qualité inégale |

Principe essentiel : **ne montez pas toute la machinerie dès le premier jour**. Commencez avec un `CLAUDE.md` minimaliste et n'ajoutez de l'automatisation qu'au moment où un problème concret apparaît. Les 10 lignes de l'étape 1 suffisent largement pour écrire des articles ; chaque ajout ultérieur a répondu à une vraie friction rencontrée en pratique.

---

## Modèles prêts à l'emploi

Que vous utilisiez Hexo, Hugo ou Jekyll, les schémas fondamentaux sont directement transposables.

### Démarrage minimal : `CLAUDE.md`

C'est le seul fichier véritablement indispensable pour commencer. Voici le modèle minimal :

```markdown
# CLAUDE.md

## Informations projet
- Framework : Hexo/Hugo/Jekyll (selon votre choix)
- Déploiement : git push → build automatique

## Charte rédactionnelle
- Ton : direct et accessible, comme une explication entre collègues
- Chaque bloc de code doit indiquer son langage
- Le Front Matter doit contenir title/date/tags/description

## Workflow de publication
git add source/_posts/fichier-cible
git commit -m "post: Titre de l'article"
git push
```

### Structure d'un Skill

Transformez vos opérations répétitives en Skills placés dans `.claude/commands/`, où le nom du fichier correspond au nom de la commande. La structure tient en trois sections :

```markdown
# Nom du Skill

## Utilisation
/blog-xxx

## Étapes d'exécution
1. Ce que fait la première étape
2. Ce que fait la deuxième étape
...

## Points d'attention
- Cas limites
```

Au fond, un Skill n'est rien d'autre qu'un prompt structuré indiquant à Claude la marche à suivre exacte dès que vous invoquez cette commande.

### Configuration minimale d'un Hook

Le Hook le plus rentable dès le départ est la vérification du build — un contrôle automatique lancé avant chaque `git commit` :

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "cd \"$CLAUDE_PROJECT_DIR\" && your-build-command 2>&1 || { echo 'Échec du build, commit bloqué' >&2; exit 2; }"
        }]
      }
    ]
  }
}
```

Remplacez simplement `your-build-command` par votre propre commande de build (`hexo generate`, `hugo`, `jekyll build`), et vous disposez déjà de votre filet de sécurité de base.

---

## Navigation dans la série

- Sommaire : [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Article précédent : [Construire un backend Go de zéro avec Claude Code](/fr/2026/04/07/ai-tools/claude-code-real-project-go-backend/)
- Article suivant : [Créer votre propre barre d'état Claude Code : naissance d'un script Shell](/fr/2026/04/17/ai-tools/claude-code-custom-statusline/)
