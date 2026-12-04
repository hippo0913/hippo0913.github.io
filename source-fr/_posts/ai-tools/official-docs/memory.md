---
title: "Lecture approfondie de la doc officielle : Comment Claude mémorise votre projet"
date: 2026-03-22 23:00:00
updated: 2026-03-31 15:30:00
tags:
  - Claude Code
  - Contexte et règles
categories: [Outils IA]
series: claude-code
series_index: 8
description: "Claude Code dispose de deux systèmes de mémoire : CLAUDE.md (les instructions que vous rédigez) et la mémoire automatique (les notes que Claude prend lui-même). Comprendre leurs différences et leurs usages permet à Claude de conserver sa connaissance de votre projet et de vos préférences d'une session à l'autre."
cover: /img/covers/claude-workflow.webp
source_url: https://code.claude.com/docs/fr/memory
---

> 💬 hippo : Chaque session Claude Code démarre avec « zéro mémoire ». Vous voulez que Claude retienne les conventions de votre projet, vos habitudes de codage et vos commandes usuelles ? Cet article explique justement comment lui donner de la mémoire.

---

## Concepts clés : deux systèmes de mémoire

Claude Code propose deux mécanismes de mémoire complémentaires :

| Caractéristique | Fichiers `CLAUDE.md` | Mémoire automatique |
|-----------------|----------------------|---------------------|
| **Rédigé par** | Vous | Claude |
| **Contenu** | Instructions et règles | Apprentissages et motifs récurrents |
| **Portée** | Projet, utilisateur ou organisation | Par worktree |
| **Moment du chargement** | Chargés intégralement à chaque session | Les 200 premières lignes de `MEMORY.md` sont chargées à chaque session ; les fichiers thématiques sont lus à la demande |
| **Usages typiques** | Standards de code, workflows, architecture du projet | Commandes de build, pistes de débogage, préférences découvertes par Claude |
| **Prise en charge des Subagents** | Lisent le `CLAUDE.md` du processus principal | Peuvent maintenir leur propre mémoire automatique |

> 💬 hippo : Pour faire simple : **`CLAUDE.md` correspond à ce que vous demandez à Claude de faire, tandis que la mémoire automatique correspond à ce que Claude apprend par lui-même**. Les deux relèvent du « contexte » et non d'une configuration contraignante : le contenu de `CLAUDE.md` est transmis à Claude sous forme de message utilisateur, et non dans le prompt système.

<!-- more -->

---

## 1. Guide détaillé des fichiers CLAUDE.md

### 1.1 Emplacements des fichiers et mécanisme de chargement

Les fichiers `CLAUDE.md` peuvent être placés à plusieurs endroits, formant une hiérarchie à trois niveaux :

| Portée | Emplacement | Objectif | Cas d'usage | Partagé avec |
|--------|-------------|----------|-------------|--------------|
| **Politique gérée** | macOS : `/Library/Application Support/ClaudeCode/CLAUDE.md`<br>Linux/WSL : `/etc/claude-code/CLAUDE.md`<br>Windows : `C:\Program Files\ClaudeCode\CLAUDE.md` | Instructions IT administrées à l'échelle de l'organisation | Interdire certains outils, appliquer des politiques de sécurité | Tous les utilisateurs de l'organisation |
| **Instructions projet** | `./CLAUDE.md` ou `./.claude/CLAUDE.md` | Architecture du projet, standards de code, workflows courants | Style de code, commandes de build, conventions de test | Partagé avec l'équipe via git |
| **Instructions utilisateur** | `~/.claude/CLAUDE.md` | Préférences personnelles valables pour tous les projets | Habitudes de codage personnelles, workflows privilégiés | Vous uniquement (tous les projets) |

Claude Code **remonte l'arborescence des répertoires** à partir du répertoire de travail courant et charge tous les fichiers `CLAUDE.md` rencontrés en chemin. Les `CLAUDE.md` situés dans des sous-répertoires sont chargés à la demande lorsque Claude lit les fichiers de ces répertoires.

**Comportement particulier des commentaires HTML** : les commentaires HTML au niveau bloc (`<!-- ... -->`) sont supprimés avant l'injection dans le contexte de Claude, mais ceux situés à l'intérieur des blocs de code sont conservés. Vous pouvez donc laisser des notes destinées aux mainteneurs humains dans `CLAUDE.md` sans consommer de tokens dans le contexte de Claude :

```markdown
<!-- Notes destinées aux humains, ne consomment aucun token de contexte de Claude -->
<!-- Utile pour les rappels de maintenance ou TODO, ex. : mis à jour en 2026-03 -->

## Commandes de build
- Développement : `npm run dev`
- Tests : `npm test`
```

#### Charger depuis d'autres répertoires (option `--add-dir`)

L'option `--add-dir` permet à Claude d'accéder à des répertoires situés en dehors du répertoire de travail principal, mais ne charge pas leurs fichiers `CLAUDE.md` par défaut. Pour les charger également, définissez la variable d'environnement suivante :

```bash
CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1 claude --add-dir ../shared-config
```

> 💬 hippo : La suppression automatique des commentaires HTML est très pratique. Dans mon `CLAUDE.md`, j'utilise ces commentaires pour noter quand et pourquoi chaque section a été ajoutée : c'est plus facile à maintenir pour moi, sans gaspiller la fenêtre de contexte de Claude.

### 1.2 Rédiger des instructions efficaces et organiser ses règles

`CLAUDE.md` constitue du **contexte**, pas une configuration strictement imposée. Il est transmis à Claude comme un message utilisateur : Claude s'efforce de le suivre, mais plus vos instructions sont précises et concises, plus leur taux de respect est élevé.

**Quatre principes essentiels** :

| Principe | Explication | Exemple |
|----------|-------------|---------|
| **Taille** | Limiter chaque fichier à 200 lignes maximum | Un fichier trop long consomme du contexte et réduit le respect des règles |
| **Structure** | Regrouper avec des titres et des listes | Des sections structurées sont plus faciles à suivre qu'un bloc de texte dense |
| **Précision** | Rédiger des consignes concrètes et vérifiables | « Indenter avec 2 espaces » plutôt que « Formater le code correctement » |
| **Cohérence** | Éliminer les instructions contradictoires | Deux règles opposées amènent Claude à trancher arbitrairement |

#### Syntaxe d'importation `@path`

`CLAUDE.md` prend en charge la syntaxe `@path` pour importer des fichiers externes :

```markdown
# Vue d'ensemble du projet
Voir @README.md pour le contexte du projet
Voir @package.json pour les commandes disponibles

# Règles détaillées
- Workflow Git : @docs/git-workflow.md
- Conception API : @docs/api-design.md

# Préférences personnelles (non versionnées dans git)
- @~/.claude/my-preferences.md
```

Propriétés des imports : les chemins relatifs et absolus sont pris en charge, la profondeur maximale de récursion est de 5 niveaux et les chemins relatifs sont résolus par rapport au fichier qui contient l'import.

#### Organisation thématique avec `.claude/rules/`

Les grands projets peuvent répartir leurs instructions par thème dans un répertoire de règles et restreindre leur portée à des chemins de fichiers précis grâce au frontmatter `paths` :

```yaml
# .claude/rules/typescript.md
---
paths:
  - "src/**/*.{ts,tsx}"
  - "lib/**/*.ts"
  - "tests/**/*.test.ts"
---

# Règles de développement TypeScript
- Toutes les fonctions publiques doivent comporter des commentaires JSDoc
- Utiliser la vérification stricte des valeurs nulles (strict null checks)
```

**Exemples de motifs glob** :

| Motif | Fichiers ciblés |
|-------|-----------------|
| `**/*.ts` | Tous les fichiers TypeScript dans n'importe quel répertoire |
| `src/**/*` | Tous les fichiers sous le répertoire `src/` |
| `*.{ts,tsx}` | Les fichiers `.ts` et `.tsx` du répertoire courant (expansion d'accolades) |
| `src/**/*.{ts,tsx}` + `tests/**/*.test.ts` | Combinaison de plusieurs motifs couvrant plusieurs répertoires |

> 💬 hippo : Le filtrage par `paths` est essentiel pour réduire le bruit dans le contexte. Par exemple, sur un projet mêlant frontend et backend, limiter les règles TypeScript à `src/**` évite de gaspiller du contexte lorsque vous modifiez des fichiers Python.

#### Règles au niveau utilisateur et liens symboliques

Les règles placées dans `~/.claude/rules/` s'appliquent à tous les projets sur votre machine et sont chargées avant les règles du projet (les règles projet gardent la priorité). Le répertoire `.claude/rules/` prend également en charge les liens symboliques, ce qui permet de maintenir un jeu de règles partagé et de le lier dans plusieurs projets.

### 1.3 Gestion au sein de grandes équipes

En contexte d'équipe ou d'entreprise, il est important de distinguer les rôles des « paramètres gérés » (*Managed Settings*) et du « `CLAUDE.md` géré » :

| Responsabilité | Paramètres gérés (Managed Settings) | `CLAUDE.md` géré |
|----------------|-------------------------------------|------------------|
| **Nature** | Restrictions techniques imposées | Recommandations comportementales |
| **Usages typiques** | Bloquer certains outils, restreindre les permissions, imposer un proxy | Style de code, workflows, conventions d'architecture |
| **Exclusion possible** | Administré par l'équipe IT | Impossible à exclure (garantit l'application permanente des normes de l'organisation) |
| **Mode de déploiement** | Distribué par les outils de gestion d'entreprise | Déposé comme fichier au niveau système |

> 💬 hippo : Le `CLAUDE.md` géré ne peut pas être exclu via `claudeMdExcludes` : c'est un mécanisme de sécurité voulu pour garantir que les exigences de conformité de l'organisation s'appliquent toujours à Claude.

#### Exclure des fichiers `CLAUDE.md` non pertinents

Dans un monorepo, vous pouvez avoir besoin d'exclure les fichiers `CLAUDE.md` d'autres équipes. Le paramètre `claudeMdExcludes` est fusionné entre les différents niveaux ; il est recommandé de le placer dans `.claude/settings.local.json` afin que l'exclusion reste locale (sans affecter la configuration des autres membres) :

```json
{
  "claudeMdExcludes": [
    "**/monorepo/CLAUDE.md",
    "/home/user/monorepo/other-team/.claude/rules/**"
  ]
}
```

---

## 2. Guide détaillé de la mémoire automatique

### 2.1 Fonctionnement et stockage

La mémoire automatique laisse Claude **décider lui-même ce qui mérite d'être retenu** : commandes de build, astuces de débogage, décisions d'architecture ou préférences que vous lui avez corrigées. Claude n'enregistre pas systématiquement de mémoire à chaque session ; il n'écrit que lorsqu'il juge qu'une information mérite d'être conservée.

**Structure de stockage** :

```text
~/.claude/projects/<project>/memory/
├── MEMORY.md          # Fichier d'index, les 200 premières lignes chargées à chaque session
├── debugging.md       # Notes de débogage
├── api-conventions.md # Conventions API
└── patterns.md        # Motifs de code identifiés
```

Quelques points clés :

- **Les 200 premières lignes de `MEMORY.md`** sont chargées au début de chaque conversation, tandis que les fichiers thématiques sont lus à la demande.
- Le chemin `<project>` repose sur le dépôt git : **tous les worktrees d'un même dépôt partagent donc la même mémoire**.
- La mémoire automatique est **locale à la machine** et n'est pas synchronisée via git : si vous changez d'ordinateur, Claude devra réapprendre ces éléments.
- `autoMemoryDirectory` n'accepte pas de configuration au niveau projet (`.claude/settings.json`) : cette mesure de sécurité empêche un dépôt partagé de rediriger l'écriture de la mémoire vers un emplacement sensible.

Pour personnaliser le répertoire de mémoire, la configuration doit être effectuée uniquement au niveau politique, local ou utilisateur :

```json
// ~/.claude/settings.local.json (paramètres locaux)
{
  "autoMemoryEnabled": true,
  "autoMemoryDirectory": "~/my-custom-memory-dir"
}
```

> 💬 hippo : Lorsque l'interface affiche « Writing memory » ou « Recalled memory », cela signifie que Claude est en train de mettre à jour ou de relire ses fichiers de mémoire.

### 2.2 Paramètres de configuration et commande `/memory`

| Paramètre | Niveau de configuration | Valeur par défaut | Description |
|-----------|-------------------------|-------------------|-------------|
| `autoMemoryEnabled` | Utilisateur, local, projet | `true` | Active ou désactive la mémoire automatique ; peut aussi être désactivée via la variable d'environnement `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` |
| `autoMemoryDirectory` | Politique, local, utilisateur | `~/.claude/projects/<project>/memory/` | Répertoire de stockage des fichiers de mémoire automatique (**n'accepte pas le niveau projet**) |
| `claudeMdExcludes` | Politique, utilisateur, projet, local | `[]` | Tableau de motifs glob des fichiers `CLAUDE.md` à exclure, fusionné entre niveaux ; la politique gérée ne peut pas être exclue |

Exécuter la commande `/memory` permet de :

- **Lister les fichiers `CLAUDE.md` et les fichiers de règles chargés** : vérifiez quels fichiers sont réellement actifs.
- **Activer ou désactiver la mémoire automatique** : activez-la ou coupez-la temporairement.
- **Ouvrir le dossier de mémoire** : parcourez et modifiez directement les fichiers de mémoire.

**« Demander à Claude de retenir » vs « Ajouter à `CLAUDE.md` »** : il s'agit de deux opérations distinctes. Dire à Claude « retiens ça » enregistre l'information dans la mémoire automatique (les propres notes de Claude), tandis que dire « ajoute ça à `CLAUDE.md` » l'écrit dans votre fichier d'instructions (vos règles). La première est entretenue par Claude lui-même ; la seconde constitue une consigne explicite.

> 💬 hippo : Si vous voulez savoir ce que la mémoire automatique a enregistré, lancez simplement `/memory` puis ouvrez le dossier de mémoire pour le parcourir. De temps en temps, je supprime les entrées erronées ou obsolètes que Claude a notées afin de garder une mémoire propre.

---

## 3. Dépannage et comparatif

### 3.1 Résolution rapide des problèmes courants

**Claude ne suit pas mon `CLAUDE.md`**

Étapes de diagnostic :

1. Lancez `/memory` pour vérifier que le fichier est bien chargé.
2. Vérifiez que le fichier se trouve au bon emplacement (racine du projet ou répertoire `.claude/`).
3. Rendez vos instructions plus précises : « Indenter avec 2 espaces » est bien plus efficace que « Bien formater le code ».
4. Recherchez d'éventuelles instructions contradictoires : deux règles opposées amènent Claude à choisir arbitrairement.

**Je ne sais pas ce que la mémoire automatique a enregistré**

Exécutez `/memory`, choisissez d'ouvrir le dossier de mémoire, puis parcourez directement `MEMORY.md` et chaque fichier thématique. Supprimez manuellement tout contenu obsolète.

**`CLAUDE.md` est devenu trop volumineux**

- Déplacez les détails dans des fichiers séparés et importez-les via `@path`.
- Répartissez les règles par thème dans `.claude/rules/`, en utilisant le frontmatter `paths` pour cibler leur portée.
- Objectif : moins de 200 lignes par fichier.

**Des instructions disparaissent après `/compact`**

`CLAUDE.md` est rechargé depuis le disque après `/compact` : **il survit intégralement à la compaction**. Si une instruction disparaît, c'est qu'elle n'a été mentionnée que dans la conversation sans être écrite dans le fichier. Solution : demandez explicitement à Claude de « l'écrire dans `CLAUDE.md` ».

#### `--append-system-prompt` : contrainte au niveau du prompt système

Si vous avez besoin que Claude respecte certaines instructions de manière **stricte** (et pas seulement « au mieux »), utilisez l'option `--append-system-prompt`. Le contenu est ajouté directement au prompt système, ce qui convient particulièrement aux scripts et à l'automatisation :

```bash
# Imposer un style de code spécifique dans un script CI
claude --append-system-prompt "Tout le code généré doit utiliser une indentation de 4 espaces"

# Imposer le format de sortie dans les tâches automatisées
claude --append-system-prompt "La sortie doit être au format JSON, sans markdown"
```

**Comparatif des cas d'usage** :

| Méthode | Mode d'application | Niveau de contrainte | Cas d'usage adaptés |
|---------|--------------------|----------------------|---------------------|
| `CLAUDE.md` | Transmis comme message utilisateur | Suivi au mieux | Conventions de projet, standards de code, workflows quotidiens |
| `--append-system-prompt` | Ajouté au prompt système | Plus contraignant | Scripts CI/CD, tâches automatisées, exigences impératives |

> 💬 hippo : `--append-system-prompt` doit être passé **à chaque invocation**, ce qui le rend plus adapté aux scripts et aux tâches automatisées qu'à une utilisation interactive quotidienne. Au quotidien, `CLAUDE.md` reste bien plus pratique.

---

## 4. Résumé des bonnes pratiques

| Scénario | Pratique recommandée |
|----------|----------------------|
| Nouveau projet | Créer d'abord un `CLAUDE.md` indiquant les commandes de build et la structure des répertoires |
| Collaboration en équipe | Consigner les conventions du projet dans `./CLAUDE.md` et les partager via git |
| Préférences personnelles | Les placer dans `~/.claude/CLAUDE.md` pour qu'elles s'appliquent à tous les projets |
| Grand projet | Organiser les règles par thème dans `.claude/rules/` avec un filtrage via `paths` |
| Monorepo | Utiliser `claudeMdExcludes` pour exclure les fichiers des autres équipes |
| Débogage de règles | Exécuter `/memory` pour vérifier quels fichiers sont effectivement chargés |
| Notes pour humains | Utiliser des commentaires HTML dans `CLAUDE.md` afin de ne pas consommer le contexte de Claude |
| Contrainte stricte requise | Utiliser `--append-system-prompt` dans vos scripts |

---

**`CLAUDE.md` est le « manuel de l'employé » que vous remettez à Claude, et la mémoire automatique correspond à ses « notes de travail »** : utilisés ensemble, ils permettent à Claude de mieux vous comprendre au fil du temps.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Workflows courants](/fr/2026/03/25/ai-tools/official-docs/common-workflows/)
- Article suivant : [Lecture approfondie de la doc officielle : Agent Skills (extension de compétences)](/fr/2026/03/21/ai-tools/official-docs/skills/)

---

*Article basé sur la lecture approfondie de [Comment Claude mémorise votre projet](https://code.claude.com/docs/fr/memory)*

*Dernière mise à jour : 2026-03-31*
