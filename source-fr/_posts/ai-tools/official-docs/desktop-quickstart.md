---
title: "Lecture approfondie de la doc officielle : Démarrage rapide de l'application Desktop"
date: 2026-03-15 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - MCP et intégration d'outils
categories: [Outils IA]
series: claude-code
series_index: 14
description: "Claude Code Desktop est la version graphique enrichie du CLI : revue visuelle des diffs, prévisualisation d'application intégrée, correction et fusion automatiques de PR, sessions parallèles isolées par Git worktree et tâches planifiées. Cet article analyse le guide de démarrage rapide officiel et partage des retours de terrain."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/fr/desktop-quickstart
---

> hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code. Nous nous intéressons ici à l'application Desktop — un client de bureau qui habille la version CLI d'une interface graphique, idéal pour celles et ceux qui préfèrent ne pas lire leurs diffs dans un terminal.

---

## 1. De quoi s'agit-il ?

Claude Code Desktop est l'application de bureau proposée par Anthropic. Elle embarque directement le moteur Claude Code et fonctionne sans avoir à installer Node.js séparément. Elle partage l'intégralité de sa configuration avec la version CLI (`CLAUDE.md`, serveurs MCP, Hooks, Skills, paramètres) et peut tourner en parallèle de celle-ci : les deux outils se complètent au lieu de se remplacer.

Par rapport au CLI, l'application Desktop apporte plusieurs fonctionnalités graphiques : revue visuelle des diffs (affichage fichier par fichier avec commentaires en ligne), prévisualisation d'application intégrée (exécution du dev server pour que Claude puisse voir directement l'interface), suivi des PR (correction automatique en cas d'échec de la CI et fusion automatique une fois les vérifications validées) ainsi que sessions parallèles (chaque tâche s'exécute dans son propre Git worktree isolé). En une phrase : c'est la version graphique enrichie du CLI, propulsée par exactement le même moteur.

<!-- more -->

---

## 2. Lecture approfondie du guide officiel

### 2.1 Les trois onglets et l'installation

L'application Desktop s'organise autour de trois onglets aux rôles distincts :

| Onglet | Fonctionnalité | Cas d'usage | Accès aux fichiers |
|---|---|---|---|
| **Chat** | Conversation pure, expérience identique à claude.ai | Questions du quotidien, recherche de connaissances | Aucun |
| **Cowork** | Agent autonome dans le cloud, exécuté sur une VM distante | Tâches longues qui continuent après la fermeture de l'application | Environnement cloud isolé |
| **Code** | Assistant de codage interactif en local | Édition de code, refactoring, débogage | Fichiers locaux du projet |

Cet article se concentre sur l'onglet **Code**, qui correspond au cœur des usages de Claude Code.

**Installation** : l'application Desktop intègre déjà Claude Code ; il suffit de la télécharger et de l'installer. Si vous souhaitez également utiliser le CLI dans votre terminal, vous pouvez l'installer en complément :

```bash
# macOS / Linux
npm install -g @anthropic-ai/claude-code

# Sur macOS, Homebrew peut également être utilisé
brew install claude-code
```

Une fois installées, les deux versions partagent automatiquement la même configuration, sans réglage supplémentaire.

### 2.2 Aperçu des fonctionnalités clés

Ouvrez l'onglet **Code**, sélectionnez le répertoire de votre projet et lancez la conversation. Voici les fonctionnalités les plus utiles au quotidien :

| Fonctionnalité | Déclenchement | Description |
|---|---|---|
| Interruption et correction | Cliquer sur le bouton d'arrêt puis saisir l'ajustement | Pas besoin d'attendre la fin de l'exécution de Claude pour réorienter son travail |
| Ajout de contexte | Saisir `@filename` dans le champ de texte ou glisser-déposer un fichier | Permet à Claude de consulter davantage de code pertinent |
| Réutilisation de Skills | Saisir `/` ou cliquer sur `+` → Slash commands | Appelle les modèles de commandes prédéfinis dans le projet |
| Revue des diffs | Cliquer sur l'indicateur de changements `+12 -1` | Examine les modifications fichier par fichier, avec commentaires en ligne et auto-revue par l'IA |
| Mode de permissions | Basculer entre Ask / Auto accept / Plan | Contrôle le niveau de validation requis avant chaque action |

Le mode de permissions détermine à quel point Claude doit demander votre accord avant d'agir :

| Mode | Comportement | Scénario recommandé |
|---|---|---|
| **Ask permissions** | Demande votre validation pour chaque édition et chaque commande | Nouveaux utilisateurs, projets critiques |
| **Auto accept edits** | Applique automatiquement les modifications de fichiers ; les commandes restent soumises à validation | Développement en itérations rapides |
| **Plan Mode** | Analyse et propose un plan sans modifier le code ni exécuter de commande | Planification préalable avant un gros refactoring |
| **Auto** | Vérification de sécurité automatique en arrière-plan pour limiter les fenêtres de confirmation | Utilisateurs du forfait Team |
| **Bypass permissions** | Aucune invite de confirmation | Réservé aux environnements sandbox ou aux machines virtuelles |

> Cowork (sessions distantes) prend en charge **Auto accept edits** et **Plan Mode**, mais ne prend pas en charge **Ask permissions**.

### 2.3 Prévisualisation, suivi des PR et sessions parallèles

Ces trois fonctionnalités constituent les principaux atouts de l'application Desktop face au CLI et méritent un examen détaillé.

**Preview (prévisualisation d'application)**

En ouvrant le menu déroulant **Preview**, Desktop démarre votre dev server dans un navigateur intégré. Claude peut ainsi observer directement l'interface de l'application, tester les API, consulter les journaux et comparer des captures d'écran — vous n'avez plus besoin de décrire manuellement « à quoi ressemble la page ».

La configuration des serveurs de prévisualisation est stockée dans `.claude/launch.json` :

```json
{
  "version": "0.0.1",
  "configurations": [
    {
      "name": "web",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "dev"],
      "port": 3000,
      "autoPort": true
    }
  ]
}
```

Dans le cas d'un projet monorepo, vous pouvez déclarer plusieurs serveurs et indiquer le sous-répertoire de chacun via le champ `cwd` :

```json
{
  "version": "0.0.1",
  "configurations": [
    {
      "name": "frontend",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "dev"],
      "cwd": "apps/web",
      "port": 3000,
      "autoPort": true
    },
    {
      "name": "api",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "start"],
      "cwd": "server",
      "port": 8080,
      "autoPort": false
    }
  ]
}
```

Champs essentiels de `launch.json` :

| Champ | Obligatoire | Description |
|---|---|---|
| `name` | Oui | Identifiant unique du serveur |
| `runtimeExecutable` | Oui | Commande à exécuter, par exemple `npm`, `yarn`, `node` |
| `runtimeArgs` | Oui | Tableau d'arguments passés à la commande, par exemple `["run", "dev"]` |
| `port` | Non | Port d'écoute, `3000` par défaut |
| `cwd` | Non | Répertoire de travail relatif à la racine du projet, utile pour les monorepos |
| `autoPort` | Non | Cherche automatiquement un port libre en cas de conflit, `true` par défaut |

**Suivi des PR**

Une fois une PR ouverte, une barre d'état CI apparaît dans la session. Claude s'appuie sur GitHub CLI pour interroger périodiquement l'état des vérifications :

| Fonctionnalité | Condition de déclenchement | Description |
|---|---|---|
| **Auto-fix** | Échec d'une vérification CI | Claude lit automatiquement les journaux d'erreur et itère jusqu'à corriger le problème |
| **Auto-merge** | Toutes les vérifications réussissent | Fusionne automatiquement la PR via un squash merge |

Pour l'activer : basculez les interrupteurs **Auto-fix** et **Auto-merge** directement dans la barre d'état CI. Notez que **Auto-merge** nécessite d'avoir préalablement activé l'option `"Allow auto-merge"` dans les paramètres du dépôt GitHub.

**Sessions parallèles**

Depuis la barre latérale, vous pouvez ouvrir de nouvelles sessions **Code**. Chacune s'exécute dans son propre Git worktree indépendant, de sorte que les modifications ne se marchent jamais dessus. C'est particulièrement pratique pour mener plusieurs tâches distinctes de front (corriger un bug tout en développant une nouvelle fonctionnalité, par exemple). Combiné aux tâches planifiées (*scheduled tasks*), vous pouvez également automatiser une revue de code quotidienne ou une vérification hebdomadaire des versions de dépendances.

### 2.4 Tableau comparatif CLI vs Desktop

Desktop et le CLI partageant le même moteur, la grande majorité des actions disposent d'un équivalent direct :

| Fonctionnalité | Version CLI | Version Desktop |
|---|---|---|
| Démarrer une session | `claude` | Ouvrir l'application → onglet Code |
| Choisir un répertoire | `claude /path/to/project` | Sélectionner le répertoire du projet |
| Accepter automatiquement les éditions | `claude --auto` | Sélectionner Auto accept edits dans le mode de permissions |
| Mode Plan | `claude --plan` | Sélectionner Plan dans le mode de permissions |
| Ajouter un fichier | Argument CLI ou `@file` | Saisir `@filename` ou glisser-déposer le fichier |
| Utiliser des Skills | `/skill-name` | Saisir `/` ou cliquer sur `+` → Slash commands |
| Consulter les différences | Sortie diff dans le terminal | Vue diff visuelle (fichier par fichier + commentaires en ligne) |
| Tâches en arrière-plan | Non disponible | Onglet Cowork |

Fonctionnalités non encore prises en charge sur Desktop : `--print` (sortie non interactive), `--output-format json` (sortie au format JSON) et `--resume` (reprise de la dernière session). Ces options restent propres au CLI pour les scénarios d'automatisation et de CI.

---

## 3. Retours d'expérience de hippo

> hippo : Voici les pièges que j'ai réellement rencontrés en utilisant la version Desktop.

### 3.1 Pièges rencontrés et solutions

**Piège sur la configuration de Preview**

Mon blog repose sur le framework Hexo et sa commande de démarrage est `yarn dev` plutôt que le classique `npm run dev`. Desktop n'arrivait pas à détecter automatiquement la bonne commande, si bien que Preview refusait de fonctionner. J'ai fini par découvrir qu'on pouvait passer par `settings.json` comme configuration alternative :

```json
{
  "preview": {
    "command": "yarn dev",
    "port": 4000,
    "readyPattern": "Hexo is running"
  }
}
```

Ce que fait cette configuration : elle lance `yarn dev`, écoute sur le port `4000` et considère le service prêt dès que la sortie du terminal contient `Hexo is running`. Si l'approche `launch.json` ne fonctionne pas chez vous, essayez cette alternative dans `settings.json`.

**Temps d'adaptation aux sessions parallèles**

La première fois que j'ai ouvert deux sessions parallèles, j'ai vu que le code différait d'un onglet à l'autre et j'ai cru à un bug. En réalité, Desktop assure l'isolation de session grâce à Git worktree — chaque session travaille dans son propre worktree :

```bash
# Afficher la liste des worktrees actuels
git worktree list

# Exemple de sortie :
# /home/user/project                  abc123 [master]
# /home/user/project/.claude/worktrees/xyz789  xyz789-feature
# /home/user/project/.claude/worktrees/def456  def456-bugfix
```

Chaque worktree est une copie complète du répertoire de travail : les éditions restent parfaitement isolées. En revanche, ils partagent le même dépôt distant ; veillez donc à éviter les conflits de noms de branches au moment de pousser votre code. Pensez également à nettoyer les worktrees inutilisés pour ne pas gaspiller d'espace disque.

**Migration d'une session du CLI vers Desktop**

Si vous travaillez dans le terminal et souhaitez basculer vers Desktop pour profiter de la revue visuelle des diffs, saisissez simplement `/desktop` dans le CLI : la session en cours est transférée et s'ouvre dans Desktop. Cette fonctionnalité est disponible uniquement sur macOS et Windows.

### 3.2 Conseils pratiques

- **Gardez le CLI et Desktop ouverts en parallèle** : la configuration étant totalement partagée, utilisez le terminal pour les commandes rapides et Desktop pour la revue visuelle afin de tirer parti du meilleur des deux mondes.
- **Passez en mode Plan avant une grosse modification** : laissez Claude rédiger d'abord son plan d'action, validez-le, puis repassez en mode Ask ou Auto accept pour l'exécution.
- **Interrompez immédiatement si la direction dévie** : n'attendez pas que Claude termine pour corriger le tir — cliquez sur le bouton d'arrêt et donnez votre instruction rectificative afin d'économiser du temps et des tokens.
- **Utilisez Preview pour vérifier les changements front-end** : laisser Claude démarrer lui-même le dev server et observer le rendu est bien plus efficace que d'expliquer par écrit que « le bouton est légèrement décalé à gauche ».

---

## 4. Questions fréquentes

**Q : Peut-on utiliser Desktop et le CLI en même temps ?**

R : Oui. Les deux reposent sur le même moteur et partagent l'ensemble de la configuration. Vos fichiers `CLAUDE.md`, serveurs MCP, Hooks et Skills s'appliquent des deux côtés. Vous pouvez même ouvrir le CLI et Desktop simultanément sur le même projet sans aucun problème.

**Q : Comment diagnostiquer un Preview qui ne fonctionne pas ?**

R : Passez cette liste de contrôle point par point :
1. La commande du dev server est-elle correcte (`npm run dev` ou `yarn dev`) ?
2. Le port est-il déjà occupé par un autre processus ?
3. Si vous passez par `settings.json`, `readyPattern` correspond-il bien à la sortie de votre dev server ?
4. La session a-t-elle bien été ouverte dans le bon répertoire projet ?
5. Si `launch.json` ne prend pas effet, essayez la configuration alternative via `settings.json` présentée à la section précédente.

**Q : Quelle est la différence entre Cowork et Code ?**

R : Cowork envoie la tâche sur une VM dans le cloud, où elle continue de s'exécuter même après la fermeture de l'application ; c'est adapté aux travaux longs qui ne demandent pas d'intervention en temps réel. Code fonctionne en local et soumet chaque opération à votre approbation (sauf si Auto accept est activé), ce qui convient mieux aux tâches de codage exigeant un contrôle fin.

**Q : Que faut-il faire pour migrer du CLI vers Desktop ?**

R : Aucune migration n'est nécessaire. Les deux versions partagent exactement les mêmes fichiers de configuration :

| Fichier de configuration | Emplacement | Description |
|---|---|---|
| `CLAUDE.md` | Racine du projet | Contexte et règles au niveau du projet |
| `~/.claude.json` | Répertoire utilisateur | Configuration globale des serveurs MCP |
| `.mcp.json` | Racine du projet | Configuration des serveurs MCP au niveau du projet |
| `~/.claude/settings.json` | Répertoire utilisateur | Paramètres globaux (règles de permissions, outils autorisés) |
| `.claude/settings.json` | Répertoire du projet | Paramètres au niveau du projet |
| `.claude/skills/` | Répertoire du projet | Skills au niveau du projet |

**Q : Les sessions parallèles risquent-elles d'interférer entre elles ?**

R : Non. Chaque session dispose de son propre Git worktree, garantissant une isolation complète du code. Toutefois, elles partagent le même dépôt distant : gérez soigneusement vos branches avant de pousser pour éviter tout écrasement mutuel.

---

## 5. Résumé

Desktop est la version graphique enrichie du CLI : même moteur, même configuration, avec en plus la revue visuelle des diffs, la prévisualisation intégrée, le suivi des PR et les sessions parallèles. Si vous n'êtes pas à l'aise dans le terminal, si vous souhaitez examiner vos changements de code de façon plus intuitive ou si vous voulez faire avancer plusieurs tâches en parallèle, Desktop mérite vraiment d'être essayé. Et si vous utilisez déjà le CLI, inutile de trancher : gardez les deux ouverts et exploitez les points forts de chacun.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Paramètres de Claude Code](/fr/2026/03/17/ai-tools/official-docs/settings/)
- Article suivant : [Lecture approfondie de la doc officielle : Utiliser Claude Code dans VS Code](/fr/2026/03/14/ai-tools/official-docs/vs-code/)

---

*Article basé sur la lecture approfondie de [Démarrer avec l'application Desktop](https://code.claude.com/docs/fr/desktop-quickstart)*

*Dernière mise à jour : 2026-03-31*
