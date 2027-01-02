---
title: "Bien utiliser Claude Code : synthèse de mes meilleures pratiques"
date: 2026-03-12 19:50:00
updated: 2027-01-02 20:45:00
tags:
  - Claude Code
  - Workflow et prise en main
categories:
  - Outils IA
series: claude-code
series_index: 1
description: "Méthode d'utilisation de Claude Code combinant bonnes pratiques officielles et pièges rencontrés sur le terrain : du modèle mental à la nature et l'arbre de décision des six grands outils (CLAUDE.md, Skills, Hooks, Subagents, MCP, Plugins), avec structure complète de projet et SOP."
cover: /img/covers/claude-workflow.webp
---

> Cet article rassemble une méthode d'utilisation de Claude Code que j'ai formalisée
> au fil de nombreux échanges avec Claude lors de la création de mon blog personnel. Elle combine recommandations officielles et pièges rencontrés sur le terrain.
> Il ne s'agit pas d'un manuel de référence figé une fois pour toutes, mais d'un journal d'évolution mis à jour au fil de ma pratique quotidienne.

---

## Comment lire cet article

| Votre situation | Sections à privilégier |
|-----------------|------------------------|
| Vous débutez avec Claude Code | Chapitres 1 → 5, cela suffit largement |
| Vous l'utilisez depuis quelque temps et voulez approfondir | Concentrez-vous sur le chapitre 4 (Skills) et le chapitre 5 (Hooks) |
| Vous planifiez un projet complexe | Chapitres 6 → 8 |
| Vous voulez vérifier rapidement « quel outil choisir » | Passez directement à l'arbre de décision du chapitre 2 |

---

<!-- more -->

## 1. Adopter d'abord le bon modèle mental

Beaucoup de développeurs qui découvrent Claude Code l'abordent comme un « outil d'autocomplétion de code plus intelligent ».
Cette vision est erronée et vous empêchera d'en tirer le meilleur parti.

**La bonne approche : Claude Code est un collaborateur IA installé dans votre terminal.**

Son rôle ne se limite pas à écrire du code ; il peut aussi :
- comprendre la structure et la logique de l'ensemble de votre projet ;
- écrire ses propres scripts, exécuter des commandes et analyser leurs résultats ;
- diagnostiquer les erreurs et se corriger tout seul ;
- transmettre du contexte entre plusieurs tâches et collaborer sur plusieurs fronts.

Votre relation avec lui n'est donc pas un échange de « questions-réponses », mais plutôt : **« vous formulez le besoin, il exécute, vous validez les points de contrôle »**.

---

## 2. Nature et arbre de décision des six outils

Claude Code met à disposition six mécanismes d'extension.

**Le principe clé à retenir :**

> `CLAUDE.md` et les Hooks sont **déterministes** — ils s'exécutent à chaque fois, sans exception.
> Les Skills et les Agents sont **probabilistes** — Claude s'appuie sur son propre jugement pour décider quand les invoquer.
> Cette distinction conditionne tous vos choix d'architecture.

| Outil | Nature | Mode de déclenchement | Déterminisme |
|-------|--------|-----------------------|--------------|
| **CLAUDE.md** | Mémoire permanente du projet | Lu automatiquement à chaque démarrage | ✅ Déterministe |
| **Skills** | Manuels spécialisés chargés à la demande | Correspondance automatique ou `/commande` | ⚡ Probabiliste |
| **Hooks** | Garde-fous impératifs pilotés par événements | Déclenchés automatiquement sur un événement donné | ✅ Déterministe |
| **Subagents** | Collaborateurs spécialisés à contexte isolé | Lancés par l'agent principal | ⚡ Probabiliste |
| **MCP** | Connecteurs vers le monde extérieur | Lors des appels d'outils | ✅ Déterministe |
| **Plugins** | Format d'empaquetage et de distribution des outils ci-dessus | Actifs après installation | - |

### Arbre de décision pour choisir le bon outil

Face à un nouveau besoin, posez-vous ces questions dans l'ordre :

```text
Ce besoin doit-il être retenu par Claude et appliqué à chaque session ?
    ├── Oui → L'écrire dans CLAUDE.md
    └── Non ↓

Est-ce une règle obligatoire (« doit toujours s'exécuter », sécurité/qualité) ?
    ├── Oui → Utiliser un Hook (garantie déterministe)
    └── Non ↓

Est-ce un workflow répétitif ou un mode opératoire ?
    ├── Oui, je décide quand le déclencher → Skill manuel (commande /...)
    ├── Oui, Claude le déclenche selon le contexte → Skill automatique
    └── Non ↓

La tâche nécessite-t-elle un contexte isolé ou une exécution en parallèle ?
    ├── Oui → Subagent
    └── Non → Exécuter directement dans la session principale, sans outil spécial

En plus : besoin d'accéder à des services externes (recherche/Notion/BDD) ? → MCP
          besoin de réutiliser un ensemble de configs entre projets ? → Plugin
```

**Version antisèche :**
- Mémoire permanente → `CLAUDE.md`
- Exécution obligatoire → Hook
- Workflow réutilisable → Skill
- Isolation de contexte → Subagent
- Services externes → MCP

---

## 3. CLAUDE.md : la mémoire permanente du projet

À chaque démarrage, Claude Code lit le fichier `CLAUDE.md` placé à la racine du projet.
C'est votre **contrat durable** avec lui : écrit une fois, appliqué à chaque session.

### Trois couches de contenu

Un bon `CLAUDE.md` couvre trois couches ; s'il en manque une seule, vous devrez corriger Claude manuellement au début de chaque session :

**Première couche : la carte** (permettre à Claude de voir à quoi ressemble le projet)
```markdown
Blog Hexo, thème Butterfly, déployé sur GitHub Pages.
Les articles se trouvent dans source/_posts/, la configuration du thème dans _config.butterfly.yml.
```

**Deuxième couche : l'intention** (faire comprendre à Claude *pourquoi* c'est conçu ainsi)
```markdown
Toutes les modifications du thème doivent être écrites dans _config.butterfly.yml,
ne pas modifier directement les fichiers du thème dans node_modules, une mise à jour les écraserait.
```

**Troisième couche : le mode opératoire** (indiquer à Claude comment exécuter les actions)
```markdown
Aperçu local : hexo clean && hexo server
Publication : git push (déclenche GitHub Actions, me prévenir avant exécution)
```

### Cinq sections standard

```markdown
# Nom du projet - Guide Claude

## Critical Rules (à respecter impérativement)
- Écrire toutes les modifications du thème dans _config.butterfly.yml, ne pas toucher à node_modules
- Attendre ma confirmation avant tout git push
- Ne faire qu'une chose à la fois, attendre validation avant de passer à la suite

## Vue d'ensemble du projet
- Stack technique : Hexo + thème Butterfly, déployé sur GitHub Pages
- Répertoires clés : source/_posts/ (articles), _config.butterfly.yml (config du thème)
- Flux de travail : rédaction locale → hexo build → GitHub Actions → GitHub Pages

## Méthode de travail
- Aperçu local : hexo clean && hexo server
- Publication : git push
- Nouvel article : hexo new "Titre"

## Erreurs fréquentes de Claude
- Erreur : modifier des fichiers dans node_modules
  Correct : appliquer toute la configuration dans _config.butterfly.yml
- Erreur : supposer que l'article est publié et vérifier directement en ligne
  Correct : prévisualiser localement avec hexo server, puis push après confirmation

## Documentation détaillée (lecture à la demande)
- Charte rédactionnelle : .claude/docs/writing-style.md (à lire lors de la rédaction)
- Conventions Hexo : .claude/docs/hexo-conventions.md (à lire lors des modifs de config)
```

> **Note de révision 2027-01 (règles ciblées `.claude/rules/`)** : Lorsque plusieurs sous-répertoires ont des conventions propres (styles frontend, migrations SQL, scripts d'automatisation), répartissez-les dans `.claude/rules/*.md` avec un frontmatter filtré par chemin plutôt que de tout empiler dans le `CLAUDE.md` racine, afin de rester sous le budget des 200 lignes.

### Rester concis : moins de 200 lignes

Les études montrent que l'attention des LLM de pointe commence à décroître de façon uniforme au-delà de 150 à 200 instructions,
et le prompt système propre à Claude Code occupe déjà environ 50 emplacements d'instructions.
En pratique, il ne vous reste donc que 100 à 150 emplacements disponibles.

**Chaque ligne de `CLAUDE.md` est en concurrence directe avec toutes les autres pour capter l'attention de Claude.**

❌ Anti-pattern : un `CLAUDE.md` de 700 lignes où l'on entasse absolument tout
✅ Bonne pratique : garder les règles clés sous 200 lignes, déplacer les détails dans `.claude/docs/` et n'indiquer dans `CLAUDE.md` que « quand aller lire tel fichier »

### Comment faire évoluer CLAUDE.md

`CLAUDE.md` ne s'écrit pas d'un seul bloc : il évolue continuellement au fil de votre utilisation.

**Quand ajouter une règle :**
Dès que Claude commet le même type d'erreur plus d'une fois, ajoutez-la.

**Comment rédiger une règle efficace :**

❌ Interdire sans proposer d'alternative :
```markdown
Ne jamais appeler directement generate()
```
Cette formulation pose problème : si Claude rencontre un cas où un appel est nécessaire, il reste bloqué sans savoir quoi faire.

✅ Interdiction + alternative :
```markdown
Ne pas appeler directement generate(), utiliser plutôt generate_with_system(),
elle injecte automatiquement le prompt système avec la même signature, remplacez directement.
```

**Quand déplacer une règle vers un Skill :**
Si une règle ne s'applique qu'à un scénario précis (par exemple « lors de la rédaction d'un article »),
elle n'a pas sa place dans `CLAUDE.md` où elle polluerait le contexte de toutes les autres tâches : déplacez-la dans le Skill correspondant.

**Comment vérifier qu'une règle est respectée :**
Observez l'exécution de Claude. Si vous constatez qu'il n'a pas suivi une règle,
vérifiez d'abord si elle n'est pas trop vague ou noyée au milieu d'autres consignes,
au lieu d'en empiler immédiatement de nouvelles. Alléger `CLAUDE.md` est parfois bien plus efficace que de l'étoffer.

### Les trois niveaux de CLAUDE.md

```text
~/.claude/CLAUDE.md          ← Niveau utilisateur : actif sur tous les projets (préférences, style)
racine-du-projet/CLAUDE.md   ← Niveau projet : actif pour le projet courant (le plus utilisé)
src/CLAUDE.md                ← Niveau sous-répertoire : actif uniquement ici (gros monorepos)
```

Le niveau projet prime sur le niveau utilisateur, et le niveau sous-répertoire prime sur le niveau projet.

---

## 4. Skills : des manuels spécialisés chargés à la demande

Les Skills sont l'outil le plus souvent mal utilisé dans Claude Code.
Beaucoup conçoivent d'entrée de jeu toute une panoplie de Skills, avant de découvrir qu'ils coûtent cher à maintenir pour un gain réel décevant.

**La bonne approche : utilisez d'abord l'outil normalement, puis extrayez un Skill dès qu'un motif se répète.**

> Workflow recommandé officiellement : accomplissez d'abord la tâche sans aucun Skill,
> observez quel contexte vous fournissez sans cesse et quelles erreurs vous corrigez à répétition,
> puis distillez cette expérience dans un Skill.

### Les deux modes de déclenchement des Skills

```yaml
# Déclenchement manuel : exécuté uniquement lorsque vous saisissez /publish
---
name: publish
description: Publier des articles de blog sur GitHub Pages
user-invocable: true
disable-model-invocation: true   # Essentiel ! Interdire le déclenchement auto pour les opérations à effets de bord
---

# Déclenchement automatique : chargé automatiquement lorsque Claude détecte un contexte correspondant
---
name: front-matter-check
description: Lorsque Claude écrit ou modifie des fichiers markdown sous source/_posts/,
             vérifier automatiquement le format du Front Matter et la présence des champs obligatoires
user-invocable: false
---
```

**À propos de `disable-model-invocation: true` :**
Pour toute opération ayant des effets de bord (publication, déploiement, push de code, écriture en base de données),
ce champ est indispensable. Vous ne voulez pas que Claude décide de lui-même « c'est prêt à être publié » et pousse directement en production.

### Rédiger `description` : la précision avant tout

Le champ `description` remplit un double rôle : expliquer à l'utilisateur ce que fait le Skill, et indiquer à Claude quand le déclencher automatiquement.

❌ Description vague → se déclenche sur n'importe quel fichier, y compris les JSON et fichiers de configuration :
```yaml
description: "Vérifier la qualité du contenu"
```

✅ Description précise → se déclenche uniquement lors de la rédaction d'articles de blog :
```yaml
description: "Lorsque Claude écrit ou modifie des fichiers .md sous source/_posts/,
             vérifier automatiquement le format du Front Matter et les champs obligatoires"
```

❌ Description vague → se déclenche pour toute modification de code :
```yaml
description: "Exécuter les tests"
```

✅ Description précise → se déclenche uniquement après une modification du backend :
```yaml
description: "Une fois que Claude a modifié des fichiers sous backend/,
             exécuter les tests unitaires et rapporter les résultats"
```

**Règle d'or :** en précisant le répertoire, le type de fichier et l'action déclencheuse dans `description`,
vous rendez la correspondance de Claude nettement plus fiable.

### Format de base d'un fichier SKILL.md

```markdown
---
name: new-post
description: Crée un nouvel article de blog. Invoqué quand l'utilisateur dit « écrire un article » ou « nouvel article ».
user-invocable: true
disable-model-invocation: false
---

# Nouvel article

## Étapes d'exécution
1. Demander le titre et le sujet de l'article
2. Proposer un plan détaillé et attendre confirmation
3. Créer le fichier : `hexo new "Titre"`
4. Rédiger le contenu selon le plan validé
5. Vérifier en aperçu local : `hexo server`
6. Attendre la confirmation de l'utilisateur avant de commiter

## Modèle de Front Matter
---
title: Titre de l'article
date: YYYY-MM-DD HH:mm:ss
tags: [tag1, tag2]
categories: [Catégorie]
description: Résumé concis en moins de 100 caractères
---

## Charte rédactionnelle
(Voir les règles détaillées dans .claude/docs/writing-style.md)
```

### Structure des fichiers Skills

```text
.claude/skills/
  new-post/SKILL.md            # Rédiger un nouvel article (déclenchement manuel)
  publish/SKILL.md             # Publier (déclenchement manuel, auto interdit)
  front-matter-check/SKILL.md  # Vérification Front Matter (déclenchement auto)

~/.claude/skills/              # Skills globaux, actifs sur tous les projets
  code-review/SKILL.md
```

---

## 5. Hooks : des garde-fous de qualité déterministes

Les Hooks sont la fonctionnalité la plus souvent négligée dans Claude Code, alors qu'elle est parmi les plus rentables à configurer.

**Les Skills sont des recommandations que Claude peut ignorer. Les Hooks sont des barrières physiques exécutées à 100 %.**

> Les tests le montrent : écrire « Ne jamais exécuter `rm -rf` » dans `CLAUDE.md` obtient environ 70 % de respect.
> L'intercepter avec un Hook atteint 100 %. Pour les règles de sécurité, le déterminisme l'emporte sur l'approche probabiliste.

### Fonctionnement des Hooks

Les Hooks se déclenchent aux moments clés des opérations de Claude Code et couvrent 26 événements de cycle de vie ; les trois plus utilisés sont :
- **PreToolUse** : avant l'exécution d'un outil (peut bloquer l'action) ;
- **PostToolUse** : après l'exécution d'un outil (journalisation, notification) ;
- **Notification** : lorsque Claude doit vous avertir.

Les scripts communiquent via leur code de sortie :
- `exit 0` : tout est normal, poursuite de l'exécution ;
- `exit 2` : **blocage** — Claude reçoit la raison et cherche une autre approche ;
- autre code : avertissement — l'exécution continue tout en affichant le retour.

### Hook ou Skill ?

| Scénario | Utiliser un Hook | Utiliser un Skill |
|----------|------------------|-------------------|
| Règle de sécurité (incontournable) | ✅ | ❌ |
| Tests obligatoires avant commit | ✅ | ❌ |
| Vérification des conventions rédactionnelles | ❌ | ✅ |
| Définition du workflow de publication | ❌ | ✅ (le point de déclenchement peut toutefois être épaulé par un Hook) |

### Hook recommandé n° 1 : bloquer les commandes dangereuses

`.claude/hooks/block-dangerous.sh` :
```bash
#!/bin/bash
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

DANGEROUS_PATTERNS=(
  "rm -rf"
  "git push --force"
  "git push -f"
  "git reset --hard"
  "git clean -fd"
  "DROP TABLE"
)

for pattern in "${DANGEROUS_PATTERNS[@]}"; do
  if echo "$COMMAND" | grep -q "$pattern"; then
    echo "BLOCKED: $COMMAND" >&2
    echo "Cette commande figure dans la liste dangereuse, exécution bloquée." >&2
    exit 2
  fi
done

exit 0
```

### Hook recommandé n° 2 : tests obligatoires avant commit

Ce Hook résout le problème du « contexte de tests backend trop volumineux » :
les détails de la procédure de test sont consignés dans un Skill en tant que référence,
mais l'exigence stricte « les tests doivent passer avant tout commit » est garantie par un Hook, sans dépendre de la mémoire de Claude.

`.claude/settings.json` :
```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh"
        }]
      },
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "npm run test || { echo 'Échec des tests, commit bloqué' >&2; exit 2; }"
        }]
      }
    ]
  }
}
```

**Principe essentiel :** un Hook doit effectuer ses vérifications au moment du `git commit` (*block-at-submit*),
et non à chaque édition de fichier (*block-at-write*).
Laissez Claude mener son plan à terme et effectuez la validation globale au moment du commit,
plutôt que de casser son raisonnement en plein vol.

---

## 6. Subagents : des collaborateurs spécialisés à contexte isolé

### Les cas d'usage réellement adaptés

- Traiter en parallèle plusieurs tâches indépendantes (sans dépendance mutuelle) ;
- Isoler une sous-tâche nécessitant beaucoup de recherches ou de lectures pour ne pas polluer le contexte de la session principale ;
- Utiliser un modèle plus rapide et moins coûteux pour des travaux exploratoires simples.

### Une idée reçue contre-intuitive

Beaucoup créent un subagent dédié pour chaque type de tâche :
par exemple un subagent « PythonTests » ou un subagent « FrontendDev ».

**C'est généralement une erreur, et cela aggrave souvent la situation.**

> Si vous créez un subagent `PythonTests`, l'agent principal ne voit plus le contexte lié aux tests
> et ne peut plus raisonner globalement sur l'impact de ses modifications. Il se retrouve forcé d'appeler un subagent rien que pour savoir comment vérifier son propre code.
> Vous pensez répartir le travail, alors que vous érigez des silos d'information.

**Une meilleure approche :**
- documenter la procédure de test dans un Skill que Claude lit lorsqu'il en a besoin ;
- laisser l'agent principal décider lui-même quand déléguer via l'outil intégré `Task(...)` ;
- éviter de prendre les décisions de délégation à la place de Claude : laissez-le orchestrer.

### Quand les Subagents personnalisés valent-ils vraiment la peine ?

- La tâche est totalement indépendante et n'a pas besoin du contexte de l'agent principal
  (par exemple : traiter 30 pages de documentation en parallèle, chacune indépendamment des autres) ;
- La sous-tâche requiert des permissions d'outils distinctes
  (par exemple : un agent de revue de code en lecture seule) ;
- Le volume de travail est suffisamment important pour justifier une configuration dédiée.

### Format d'un fichier Subagent

```yaml
# .claude/agents/doc-processor.md
---
name: doc-processor
description: Traiter une page de documentation unique et la convertir au format d'article de blog.
             Invoqué par l'agent principal lors du traitement par lots de plusieurs URL.
tools: Read, Write, Bash
model: haiku     # Utiliser un modèle économique pour les tâches simples
---

Vous êtes spécialiste du traitement documentaire. À partir d'une URL fournie, vous devez :
1. Récupérer le contenu de la page
2. Le convertir au format d'article de blog Hexo
3. Ajouter le Front Matter approprié
4. Enregistrer dans le répertoire source/_posts/claude-code-docs/
5. Retourner : chemin du fichier + titre de l'article + statut de réussite
```

---

## 7. MCP : connecter Claude Code au monde extérieur

MCP (Model Context Protocol) est l'interface standard permettant de connecter Claude Code à des services externes.

### Quand avez-vous vraiment besoin de MCP ?

Ne l'ajoutez que lorsque Claude Code doit accéder à un système externe.
Pour la majorité des projets personnels, les outils intégrés (lecture/écriture de fichiers, exécution de commandes, `WebSearch` / `WebFetch` natifs) suffisent largement.

| Besoin | MCP correspondant |
|--------|-------------------|
| Débogage navigateur et captures d'écran | Chrome DevTools MCP / Playwright MCP |
| Lecture et écriture dans Notion | Notion MCP |
| Accès à une base de données | MCP de base de données dédié (PostgreSQL, MySQL, etc.) |
| Consultation de documentation à jour | Context7 MCP |

### Comment l'intégrer

Les serveurs MCP de niveau projet se configurent de manière centralisée dans `.mcp.json` à la racine du projet (et dans `~/.claude.json` au niveau utilisateur — ne les placez pas dans `.claude/settings.json`) :

```json
// .mcp.json
{
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp"]
    }
  }
}
```

Vous pouvez aussi enregistrer un serveur directement via la CLI : `claude mcp add context7 -- npx -y @upstash/context7-mcp`.

---

## 8. Plugins : un format d'empaquetage réutilisable entre projets

Les Plugins regroupent des Skills, des Hooks et des serveurs MCP dans un même paquet, facile à installer et à partager d'un projet à l'autre.

**Quand avez-vous besoin de Plugins ?**
- Vous disposez d'une configuration que vous souhaitez réutiliser sur plusieurs projets ;
- Vous voulez partager votre workflow avec une équipe ou la communauté.

Pour un projet personnel, inutile de vous en préoccuper dans l'immédiat : commencez par bien maîtriser les Skills et les Hooks.

---

## 9. Gestion des tâches : TASKS.md

### Granularité des descriptions : l'objectif, jamais l'implémentation

❌ Mauvais exemple (dicter l'implémentation) :
```text
Utilise Python requests pour récupérer la page, parse le HTML, extrais le corps et enregistre en fichier md
```

✅ Bon exemple (décrire l'objectif + les contraintes + les critères d'acceptation) :
```text
Objectif : convertir toutes les pages de la doc officielle Claude Code en articles de blog
Contraintes : traiter une seule page à la fois, persister l'avancement pour éviter un contexte trop long
Validation : chaque article a un Front Matter valide et s'affiche correctement sous hexo server
```

Laissez Claude Code choisir lui-même le langage, les bibliothèques et la manière d'implémenter la solution.

### Format de TASKS.md

```markdown
# Liste des tâches

## Session: claude-code-docs
> Transformer la documentation officielle de Claude Code en série d'articles de blog

### Task 1: Récupérer toutes les URL de la documentation
- Statut : ✅ Terminé
- Sortie : state/session-claude-code-docs/task1-output.md
- Objectif : extraire la liste des URL de toutes les sous-pages depuis l'index officiel
- Validation : urls.txt contient tous les liens des pages dans un format valide

### Task 2: Convertir chaque page en article de blog
- Statut : 🔄 En cours
- Dépendance : Task 1
- Objectif : générer un article Hexo correspondant à chaque URL
- Contraintes : une page par itération, avancement persisté
- Stratégie de retour arrière : guided
- Validation : validé par le skill /front-matter-check

--- milestone: Extraction terminée → mettre à jour le sommaire, attendre confirmation ---

### Task 3: Générer l'article sommaire de la série
- Statut : ⏳ En attente
- Dépendance : Task 2
- Objectif : créer un article d'index regroupant les liens et résumés de tous les articles publiés
- Validation : tous les liens fonctionnent sans erreur

--- milestone: Tout terminé → exécuter /publish, attendre confirmation ---
```

### Critères de validation d'une tâche

- **Tâche ordinaire** : Claude Code effectue l'auto-vérification et enchaîne sans vous interrompre ;
- **Jalon (milestone)** : il met en pause, présente les livrables et attend votre confirmation avant de poursuivre.

### Marqueurs d'état des tâches

| Marqueur | Signification |
|----------|---------------|
| `⏳ En attente` | Pas encore démarrée |
| `🔄 En cours` | En cours d'exécution par Claude Code |
| `✅ Terminé` | Exécutée avec succès |
| `❌ Échec` | Exécution échouée, intervention nécessaire |
| `⏸ En pause` | En attente d'une intervention humaine |

---

## 10. Gestion de l'état : une structure à deux niveaux

```text
state/
  session-nom-du-projet/
    manifest.json       ← Léger : statut des tâches, chemins de sortie, paramètres clés
    task1-output.md     ← Complet : sortie intégrale de task1, lu à la demande
    task2-output.md     ← task2 lit task1-output.md pour récupérer son contexte
```

Au démarrage, Claude Code ne lit que `manifest.json` (très léger),
et ne va consulter un fichier `taskN-output.md` précis que lorsqu'un retour arrière ou un diagnostic est nécessaire.

**Exemple de `manifest.json` :**
```json
{
  "session": "claude-code-docs",
  "tasks": {
    "task1": {
      "status": "completed",
      "output_file": "state/session-claude-code-docs/task1-output.md",
      "key_params": { "total_urls": 32, "urls_file": "scripts/urls.txt" }
    },
    "task2": {
      "status": "in_progress",
      "processed": 10,
      "total": 32
    }
  }
}
```

---

## 11. Retour arrière automatique : rendre le pipeline auto-réparateur

### Trois stratégies de retour arrière

```yaml
strategie_retour: full      # Entièrement automatique, retour arrière illimité jusqu'à réussite (tâches simples indépendantes)
strategie_retour: guided    # Semi-automatique, confirmation avant chaque retour arrière (recommandé, projets complexes)
strategie_retour: manual    # Manuel, arrêt en cas d'échec en attendant votre décision
```

### Déroulement typique en mode `guided`

```text
Le frontend (task3) s'exécute et échoue lors de l'appel à l'API backend
    ↓
Claude Code analyse l'erreur
    ↓
Rapport : « Le problème semble venir d'un type de champ backend (task2),
           je prévois de modifier backend/models.py, continuer ? [y/n] »
    ↓
Vous confirmez
    ↓
task2 corrigé automatiquement → tests OK → task3 reprend → succès
```

### Deux garde-fous essentiels

- **Profondeur maximale de retour arrière : 2 niveaux.** Au-delà de 2 niveaux, la cause racine reste floue : on met en pause et on attend votre intervention.
- **Détection de dérive après correction :** après chaque correctif automatique, Claude Code récapitule les fichiers modifiés, la raison de chaque changement et son impact éventuel sur les autres tâches.

---

## 12. Système de journaux : organisé par session

```text
logs/
  sessions/
    session-claude-code-docs.md    ← Journaux de toutes les tâches de la série (retours inclus)
    session-fullstack-project.md
  standalone/
    2026-03-11-fix-login-bug.md    ← Tâche ponctuelle indépendante
```

### Structure du journal de chaque tâche

```markdown
## Task2: Développement de l'API backend

### 📋 Plan
- Générer les endpoints CRUD à partir du schéma de task1
- Étapes : lire le schéma → générer les endpoints → écrire les tests → vérifier

### ⚙️ Journal d'exécution
- [10:23] Lecture de task1-output.md ✅
- [10:25] Exécution des tests : 3 échecs
- [10:26] Correction du bug : type de champ incompatible (int → string)
- [10:27] Tous les tests passent ✅

### ✅ Résumé des résultats
- Livrables : backend/main.py, backend/test_api.py
- Transmis à la tâche suivante : API_BASE_URL=http://localhost:8000
```

---

## 13. Gestion du contexte : anticiper au lieu d'attendre la saturation

### Les signaux qui indiquent qu'il faut redémarrer

N'attendez pas que la fenêtre de contexte soit saturée pour agir ; ces signaux indiquent qu'il est temps de repartir sur une session propre :

- Claude commence à répéter des actions déjà réalisées ou contredit ses réponses précédentes ;
- vous remarquez qu'il ignore des règles définies dans `CLAUDE.md` ;
- `/context` affiche une occupation supérieure à **60-70 %** (n'attendez pas 90 %+) ;
- vous venez de terminer un module complet et vous apprêtez à attaquer le suivant.

### Trois stratégies de redémarrage

**`/compact` (à éviter autant que possible)**
Compresse automatiquement le contexte de manière opaque, au risque d'éliminer des détails critiques.

**`/clear` + resynchronisation des modifications (redémarrage léger)**
Après avoir vidé le contexte, demandez à Claude de lire les fichiers concernés par `git status` / `git diff` (vous pouvez aussi configurer un Skill personnalisé `/catchup` pour le déclencher en une commande) afin de restaurer rapidement le contexte.
Idéal pour les tâches relativement simples dont les changements restent concentrés sur quelques fichiers.

**Documenter puis redémarrer (tâches complexes)**
Demandez à Claude d'écrire le plan courant et l'état d'avancement dans un fichier `.md`,
puis exécutez `/clear` et reprenez dans la nouvelle session en lisant ce fichier.
C'est précisément la raison d'être du couple `TASKS.md` + `state/` :
`manifest.json` joue le rôle de « fichier d'avancement » léger,
et une nouvelle session n'a qu'à lire `CLAUDE.md` + `TASKS.md` + `manifest.json` pour retrouver toute la vue d'ensemble.

---

## 14. Structure complète d'un projet

```text
racine-du-projet/
├── CLAUDE.md                        # ≤ 200 lignes, règles clés + index vers la doc détaillée
├── TASKS.md                         # Liste des tâches en cours
│
├── .mcp.json                        # Configuration MCP du projet
├── .claude/
│   ├── settings.json                # Configuration des Hooks et permissions
│   ├── hooks/
│   │   └── block-dangerous.sh       # Blocage des commandes dangereuses (déterministe)
│   ├── skills/
│   │   ├── new-post/SKILL.md        # Rédiger un article (déclenchement manuel)
│   │   ├── publish/SKILL.md         # Publier (déclenchement manuel, auto interdit)
│   │   └── front-matter-check/      # Vérification Front Matter (déclenchement auto)
│   │       SKILL.md
│   └── docs/                        # Documentation détaillée en chargement progressif
│       ├── writing-style.md         # Style rédactionnel (référencé par CLAUDE.md)
│       └── hexo-conventions.md      # Conventions Hexo (référencé pour la config)
│
├── state/                           # État des tâches (structure à deux niveaux)
│   └── session-xxx/
│       ├── manifest.json
│       └── task1-output.md
│
└── logs/                            # Journaux d'exécution (organisés par session)
    ├── sessions/
    └── standalone/
```

---

## 15. Mise en place progressive : inutile de tout monter d'un coup

**Phase 1 : mise en place immédiate (à avoir dès aujourd'hui)**
- `CLAUDE.md` (condensé sous la barre des 200 lignes)
- `.claude/settings.json` + le Hook `block-dangerous.sh`
- `TASKS.md` (créé selon les besoins de vos tâches)

**Phase 2 : après quelque temps d'utilisation (créer uniquement face aux répétitions)**
- Les Skills (observez ce que vous corrigez sans cesse chez Claude, puis formalisez-le)
- La documentation détaillée dans `.claude/docs/`
- Le Hook de tests obligatoires avant commit

**Phase 3 : lorsque le projet gagne en complexité (ajouter uniquement si le besoin est réel)**
- Les Subagents (lorsque vous avez de vrais besoins de parallélisation)
- Les serveurs MCP (lorsqu'il faut accéder à des services externes)
- Les Plugins (lorsque vous devez réutiliser la configuration sur plusieurs projets)

---

## 16. Ma SOP personnelle

**Avant de démarrer chaque nouvelle tâche :**

1. Vérifier si `CLAUDE.md` a besoin d'être mis à jour.
2. Rédiger la tâche dans `TASKS.md` (objectif + contraintes + critères d'acceptation + stratégie de retour arrière).
3. Lancer `claude` et demander : « Lis `TASKS.md` et commence par la première tâche en attente ».
4. Contrôler chaque jalon et valider avant de laisser continuer.
5. Une fois la tâche terminée, consulter les journaux et consigner les erreurs commises par Claude dans `CLAUDE.md`.

**Après chaque erreur de Claude :**

1. Erreur ponctuelle → corriger directement.
2. Erreur répétée → ajouter à la section des erreurs fréquentes de `CLAUDE.md` (interdiction + alternative).
3. Problème de workflow récurrent sur un même type de tâche → extraire en Skill.

---

## 17. Idées reçues courantes

| Idée reçue | Bonne pratique |
|------------|----------------|
| Écrire soi-même les scripts pour que Claude Code les exécute | Décrire uniquement le besoin et le laisser décider de l'implémentation |
| Plus `CLAUDE.md` est long, mieux c'est | Rester ≤ 200 lignes et s'appuyer sur le chargement progressif via `docs/` |
| Concevoir tous les Skills dès le premier jour | Commencer par utiliser l'outil, puis extraire un Skill face aux répétitions |
| Mettre les règles de sécurité dans `CLAUDE.md` | Les imposer via un Hook sans dépendre de la mémoire de Claude |
| Laisser tout tourner en pilote automatique sans surveillance | Définir des jalons et contrôler les étapes clés |
| Tout recommencer de zéro en cas d'erreur | S'appuyer sur `state/` et les journaux pour reprendre au point d'arrêt |
| Créer un Subagent spécialisé pour chaque type de tâche | Combiner un Skill et l'outil intégré `Task`, et laisser l'agent principal déléguer |
| Attendre que le contexte soit plein pour agir | Lancer `/clear` dès les premiers signaux et sauvegarder l'avancement dans `manifest.json` |
| Écrire des règles du type « Ne jamais faire X » | Toujours fournir une alternative, sinon Claude se retrouve bloqué lorsqu'il doit traiter le cas X |

---

*Cet article est régulièrement mis à jour au fil de mes nouvelles découvertes en situation réelle.*
*Dernière mise à jour : 2027-01-02*

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Suivant : [Lecture approfondie de la doc officielle : Présentation de Claude Code](/fr/2026/03/29/ai-tools/official-docs/claude-overview/)
