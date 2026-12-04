---
title: "Lecture approfondie de la doc officielle : Utiliser Claude Code dans VS Code"
date: 2026-03-14 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP et intégration d'outils
categories: [Outils IA]
series: claude-code
series_index: 15
description: "L'extension VS Code est l'interface graphique recommandée pour Claude Code : diffs en ligne, références de fichiers par @-mentions, validation de plan en mode Plan, retour arrière par checkpoints et serveur MCP IDE intégré."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/fr/vs-code
---

> 💬 hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code.

---

## 1. De quoi s'agit-il ?

L'extension VS Code de Claude Code est l'interface graphique officiellement recommandée. Elle intègre l'ensemble des capacités de Claude Code directement dans votre IDE, vous permettant de profiter du développement assisté par IA sans avoir à basculer vers le terminal.

Par rapport à la version en ligne de commande, l'extension offre plusieurs atouts majeurs :

- **Diffs en ligne (Inline Diffs)** : les modifications de code s'affichent directement sous forme de diff dans l'éditeur, ce qui permet d'identifier immédiatement chaque changement.
- **Mode Plan** : Claude rédige d'abord son plan d'action, et n'exécute les modifications qu'après votre validation — vous gardez la main sur l'ampleur des changements.
- **Références précises avec @-Mentions** : utilisez `@` pour référencer des fichiers, des répertoires ou la sortie du terminal afin de fournir un contexte exact à Claude.
- **Sessions parallèles** : ouvrez simultanément plusieurs fenêtres de conversation pour mener plusieurs tâches de front.
- **Retour arrière par Checkpoints** : revenez à tout moment à n'importe quelle étape précédente de la conversation, sans craindre de casser votre code.

L'extension et le CLI partagent le même historique de conversation ainsi que la configuration `~/.claude/settings.json` : les deux se complètent et permettent de basculer librement de l'un à l'autre. Seules quelques fonctionnalités avancées (comme le raccourci bash `!` ou la complétion par Tab) restent exclusives au CLI ; pour un usage quotidien, l'extension suffit largement.

<!-- more -->

---

## 2. Lecture approfondie du guide officiel

### 2.1 Installation et prise en main de la zone de saisie

**Prérequis :**

- VS Code 1.98.0 ou version ultérieure
- Un compte Anthropic (une connexion vous sera demandée à la première ouverture de l'extension)
- Compatible avec les éditeurs VS Code et Cursor

**Méthodes d'installation :**

```bash
# Méthode 1 : rechercher et installer via le marketplace d'extensions
# Mac : Cmd+Shift+X → rechercher "Claude Code"
# Windows/Linux : Ctrl+Shift+X → rechercher "Claude Code"

# Méthode 2 : cliquer directement sur le lien
# VS Code: https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code
# Cursor: https://marketplace.cursorapi.com/items?itemName=anthropic.claude-code
```

Une fois l'installation terminée, le panneau Claude apparaît sur le côté droit de VS Code. Le bas de la zone de saisie regroupe une barre de contrôles :

**Changement de mode de permissions** (en cliquant sur l'indicateur de mode en bas) :

| Mode | Comportement | Cas d'usage |
|---|---|---|
| **Normal** (par défaut) | Demande une confirmation avant chaque opération sur fichier | Projets sensibles, première prise en main |
| **Plan** | Claude détaille d'abord son plan et ne modifie le code qu'après validation | Tâches complexes, besoin de contrôler le périmètre des changements |
| **Auto-accept** | Claude modifie directement le code sans demander confirmation | Utilisateurs aguerris, itérations rapides |
| **Bypass** | Ignore toutes les vérifications de permissions dans un environnement sandbox | Pipelines CI/CD, conteneurs sécurisés |

> Remarque : les modes Auto-accept et Bypass nécessitent un abonnement Team. Ces deux options n'apparaissent dans le sélecteur de mode qu'après avoir activé `allowDangerouslySkipPermissions` dans les paramètres.

**Autres fonctionnalités de la zone de saisie :**

- **Menu de commandes** : tapez `/` pour l'ouvrir ; il prend notamment en charge `/compact` (compresser le contexte), `/usage` (statistiques d'utilisation), `/model` (changer de modèle), `/mcp` (gérer les serveurs MCP) et `/plugins` (gérer les plugins).
- **Indicateur de contexte** : affiche les fichiers et éléments de contexte actuellement référencés dans la conversation.
- **Réflexion étendue (Extended Thinking)** : une fois activée, Claude expose un raisonnement plus détaillé.
- **Saisie multiligne** : `Shift+Enter` insère un saut de ligne sans envoyer le message, idéal pour rédiger des prompts longs.

### 2.2 Références @-Mentions et sortie du terminal

Le symbole `@` est le moyen principal pour fournir à Claude un contexte précis, avec plusieurs formes de références :

```markdown
<!-- Recherche floue sur le nom de fichier -->
> Explique la logique de @auth
<!-- Correspond à auth.js, AuthService.ts, authentication.py, etc. -->

<!-- Référencer un dossier entier (avec slash final) -->
> Quels composants se trouvent dans @src/components/

<!-- Spécifier une plage de lignes -->
> Que font ces lignes dans @app.ts#5-10

<!-- Référencer un gros PDF avec des pages précises -->
> Résume les 5 premières pages de @report.pdf#1-5

<!-- Référencer la sortie du terminal -->
> Regarde l'erreur de build dans @terminal:build
```

**Raccourcis pratiques :**

- `Option+K` (Mac) / `Alt+K` (Windows) : insère automatiquement la référence du fichier actif et de la plage de lignes sélectionnées.
- `Shift` + glisser-déposer un fichier : faites glisser un fichier depuis l'explorateur vers la zone de saisie pour l'ajouter en pièce jointe.
- Cliquez sur l'**indicateur de sélection** à côté d'une référence pour la rendre visible ou la masquer à Claude.

Lorsque vous sélectionnez du code dans l'éditeur, Claude voit automatiquement la sélection active sans que vous ayez besoin de la référencer manuellement.

### 2.3 Workflows personnalisés et sessions multiples

**Positionnement flexible du panneau :**

Le panneau Claude n'est pas limité à la barre latérale droite ; vous pouvez le déplacer ailleurs par glisser-déposer :

- **Barre latérale secondaire** (seconde colonne à droite) : garde Claude constamment visible pendant que vous codez — disposition recommandée.
- **Barre latérale principale** : partage le côté gauche avec les autres panneaux.
- **Zone d'éditeur** : s'affiche côte à côte avec vos onglets de code.

Le déplacement fonctionne comme pour n'importe quel panneau VS Code : saisissez simplement sa barre de titre et déposez-le dans la zone souhaitée.

**Conversations multiples en parallèle :**

- `Cmd+Shift+Esc` (Mac) / `Ctrl+Shift+Esc` (Windows) : ouvre une nouvelle conversation dans un nouvel onglet.
- `Cmd+N` (Mac) / `Ctrl+N` (Windows) : démarre une nouvelle conversation (le panneau Claude doit avoir le focus et `enableNewConversationShortcut` doit être activé).

**Indicateur d'état sur l'icône Spark :**

L'icône Spark située en haut à droite de l'éditeur affiche un point de statut :

- **Point bleu** : une demande de permission est en attente (Claude attend votre confirmation).
- **Point orange** : une tâche en arrière-plan est terminée (Claude attend que vous consultiez le résultat).

**Reprendre une session distante depuis Claude.ai :**

Si vous avez une conversation en cours sur l'interface web Claude.ai (connexion via un abonnement Claude.ai requise), vous pouvez la reprendre dans l'extension. Ouvrez simplement le menu déroulant en haut du panneau et sélectionnez la session distante.

**Mode terminal :**

En activant `useTerminal` dans les paramètres, Claude s'exécute en mode CLI dans le terminal intégré : vous conservez l'enveloppe graphique de l'extension tout en interagissant via le terminal.

### 2.4 Paramètres de configuration et gestion des Plugins

L'extension VS Code repose sur deux niveaux de configuration :

1. **Paramètres de l'extension** : définis dans le `settings.json` de VS Code avec le préfixe `claudeCode.`.
2. **Paramètres Claude Code** (`~/.claude/settings.json`) : partagés entre l'extension et le CLI pour les commandes autorisées, les variables d'environnement, les Hooks et les serveurs MCP.

**Liste complète des paramètres de l'extension :**

| Paramètre | Valeur par défaut | Description |
|---|---|---|
| `selectedModel` | `default` | Modèle utilisé pour les nouvelles conversations (modifiable temporairement avec `/model`) |
| `useTerminal` | `false` | Utilise le mode terminal à la place du panneau graphique |
| `initialPermissionMode` | `default` | Mode de permissions des nouvelles conversations : `default`/`plan`/`acceptEdits`/`auto`/`bypassPermissions` |
| `preferredLocation` | `panel` | Emplacement d'ouverture de Claude : `sidebar` (barre latérale droite) ou `panel` (nouvel onglet) |
| `autosave` | `true` | Enregistre automatiquement les fichiers avant que Claude ne les lise ou les modifie |
| `useCtrlEnterToSend` | `false` | Utilise Ctrl/Cmd+Enter au lieu de Enter pour envoyer un message |
| `enableNewConversationShortcut` | `false` | Active `Cmd/Ctrl+N` pour démarrer une nouvelle conversation |
| `hideOnboarding` | `false` | Masque le guide de prise en main |
| `respectGitIgnore` | `true` | Exclut les fichiers listés dans `.gitignore` lors de la recherche de fichiers |
| `environmentVariables` | `{}` | Variables d'environnement personnalisées transmises au processus Claude |
| `disableLoginPrompt` | `false` | Ignore l'invite de connexion (utile avec des fournisseurs tiers) |
| `allowDangerouslySkipPermissions` | `false` | Ajoute les options Auto et Bypass au sélecteur de mode (abonnement Team requis) |
| `claudeProcessWrapper` | - | Chemin vers un exécutable utilisé pour lancer le processus Claude (déploiements d'entreprise personnalisés) |

**Exemple de configuration recommandée (`settings.json`) :**

```json
{
  "claudeCode.selectedModel": "claude-sonnet-4-6",
  "claudeCode.initialPermissionMode": "plan",
  "claudeCode.preferredLocation": "sidebar",
  "claudeCode.autosave": true,
  "claudeCode.enableNewConversationShortcut": true
}
```

**Gestion des Plugins :**

Tapez `/plugins` dans la zone de saisie pour ouvrir l'interface graphique de gestion. Lors de l'installation, vous pouvez choisir la portée :

| Portée | Description |
|---|---|
| Portée utilisateur (Installer pour vous) | Disponible dans tous vos projets |
| Portée projet (Installer pour ce projet) | Partagée avec vos collaborateurs |
| Portée locale (Installer localement) | Visible uniquement par vous, uniquement pour ce dépôt |

Basculer sur l'onglet **Marketplaces** permet d'ajouter des sources de plugins personnalisées en renseignant un dépôt GitHub, une URL ou un chemin local.

### 2.5 Intégration Git et fonctionnalités avancées

**Intégration Git :**

Demandez directement à Claude dans la conversation de créer un commit, d'ouvrir une PR ou de travailler sur plusieurs branches. Claude détecte automatiquement l'état Git et la branche courante.

**Tâches parallèles avec Worktree :**

Utilisez `--worktree` (`-w`) pour lancer Claude dans un environnement isolé afin que plusieurs instances travaillent sans interférer entre elles :

```bash
# Développer la fonctionnalité d'authentification dans un worktree dédié
claude --worktree feature-auth
# Ou en version courte
claude -w feature-auth

# Terminal 1 : corriger un bug sur la branche principale
claude

# Terminal 2 : développer la fonctionnalité de paiement dans un nouveau worktree
claude -w feature-payment
```

**Intégration avec le navigateur Chrome :**

Après avoir installé l'extension Claude in Chrome (1.0.36+), utilisez `@browser` dans la conversation pour faire référence au navigateur :

```markdown
> @browser go to localhost:3000 and check the console for errors
```

Claude ouvre un onglet dans le navigateur tout en partageant votre session connectée, ce qui lui permet de tester des sites nécessitant une authentification.

**Gestionnaire d'URI :**

L'extension enregistre le protocole `vscode://anthropic.claude-code/open`, permettant d'ouvrir un onglet Claude Code depuis des outils externes :

```bash
# macOS
open "vscode://anthropic.claude-code/open"

# Linux
xdg-open "vscode://anthropic.claude-code/open"

# Windows
start "vscode://anthropic.claude-code/open"

# Avec paramètre prompt (encodé en URL)
vscode://anthropic.claude-code/open?prompt=review%20my%20changes

# Reprendre une session spécifique
vscode://anthropic.claude-code/open?session=abc123
```

**Serveur MCP IDE intégré :**

L'extension démarre automatiquement un serveur MCP local lorsqu'elle est active, exposant deux outils :

| Nom de l'outil | Fonctionnalité | Écriture de fichiers |
|---|---|---|
| `getDiagnostics` | Lit les erreurs et avertissements du panneau Problems de VS Code | Non |
| `executeCode` | Exécute du code dans un noyau Jupyter Notebook (confirmation demandée à chaque exécution) | Oui |

Conception de sécurité : le serveur est lié à un port élevé aléatoire sur `127.0.0.1`, inaccessible depuis l'extérieur ; un nouveau jeton d'authentification aléatoire est généré à chaque activation ; le fichier de jeton possède les permissions `0600` et n'est lisible que par l'utilisateur courant.

**Comparatif CLI vs extension VS Code :**

| Fonctionnalité | CLI | Extension VS Code |
|---|---|---|
| Commandes et Skills | Complètes | Sous-ensemble (tapez `/` pour voir la liste) |
| Configuration des serveurs MCP | Complète | Partielle (ajout via le CLI, gestion via `/mcp`) |
| Checkpoints | Pris en charge | Pris en charge |
| Raccourci bash `!` | Pris en charge | Non pris en charge |
| Complétion Tab | Pris en charge | Non pris en charge |
| Visualisation graphique des diffs | Non prise en charge | Prise en charge |
| @-mentions visuelles | Non prises en charge | Prises en charge |

**Nettoyage après désinstallation :**

Après avoir désinstallé l'extension, si vous souhaitez supprimer intégralement les données locales :

```bash
rm -rf ~/.vscode/globalStorage/anthropic.claude-code
```

---

## 3. Retours d'expérience de hippo

> 💬 hippo : Voici les pièges que j'ai rencontrés et mes retours d'expérience en conditions réelles :

### 3.1 Les problèmes rencontrés

**Problème 1 : l'icône Spark ne s'affiche pas**

Après l'installation de l'extension, impossible de trouver l'icône Spark de Claude en haut à droite de l'éditeur. J'ai d'abord cru que l'installation avait échoué.

**Cause** : l'icône Spark n'apparaît dans la barre d'outils de l'éditeur que lorsqu'**un fichier est ouvert**. Ouvrir simplement un dossier ne suffit pas ; il faut ouvrir un fichier de code concret.

**Problème 2 : ne pas savoir où valider en mode Plan**

Lors de ma première utilisation du mode Plan, Claude a rédigé son plan, mais je ne savais pas où cliquer pour l'approuver.

**Cause** : VS Code ouvre automatiquement le plan sous la forme d'un document Markdown complet. Vous pouvez ajouter des commentaires en ligne directement dans ce document pour formuler vos retours, puis cliquer pour approuver l'exécution.

### 3.2 Mes solutions

**Procédure complète de diagnostic pour l'icône Spark (5 étapes) :**

1. Ouvrez d'abord un fichier de code (et pas seulement un dossier).
2. Si elle n'apparaît toujours pas, vérifiez que votre version de VS Code est >= 1.98.0.
3. Exécutez la commande `Developer: Reload Window` pour recharger la fenêtre.
4. Vérifiez s'il existe un conflit avec d'autres extensions (désactivez temporairement vos autres extensions IA pour tester).
5. Assurez-vous que l'espace de travail n'est pas marqué comme « non fiable » (Restricted Mode), car le mode restreint limite les fonctionnalités des extensions.

**Disposition de panneau recommandée :**

J'ai l'habitude de glisser Claude dans la barre latérale secondaire (la seconde colonne à droite) afin qu'il reste visible pendant que je code. J'utilise ensuite `Cmd+Shift+Esc` pour ouvrir une deuxième conversation dans un nouvel onglet : l'une écrit le code, l'autre fait la revue, sans qu'elles se gênent mutuellement.

**Stratégie de choix du mode de permissions :**

- **Phase de découverte** : utilisez le mode Plan pour voir précisément ce que Claude compte faire avant de valider.
- **Une fois à l'aise** : passez en mode Auto-accept pour réduire les étapes de confirmation.
- **Projets sensibles** : restez en mode Normal afin de contrôler chaque opération.

**Combiner le CLI et l'extension :**

Certaines fonctionnalités avancées ne sont disponibles que dans le CLI. Mon approche : j'exécute `claude mcp add` dans le terminal intégré pour ajouter un serveur MCP, puis j'utilise `/mcp` dans l'extension pour le consulter et le gérer.

```bash
# Ajouter un serveur MCP depuis le terminal
claude mcp add --transport http github https://api.githubcopilot.com/mcp/

# Puis vérifier avec /mcp dans l'extension
```

### 3.3 Mes conseils

1. **Sécurité et confidentialité** : en mode Auto, Claude peut modifier des fichiers de configuration tels que `settings.json`. Si votre espace de travail est en mode restreint (Restricted Mode), mieux vaut rester en mode Normal ou Plan pour éviter toute modification involontaire de paramètres sensibles.

2. **Exploitez les @-mentions pour cibler le contexte** : guider Claude vers des fichiers ou des extraits précis est bien plus efficace que de le laisser faire une « recherche globale ». Utilisez le raccourci `Option+K` / `Alt+K` pour insérer rapidement des références.

3. **Servez-vous de la recherche dans l'historique** : le menu déroulant en haut du panneau permet de rechercher des conversations passées par mot-clé, ce qui fait gagner beaucoup de temps par rapport à tout réexpliquer depuis zéro.

---

## 4. Questions fréquentes

**Q : Que faire si l'icône Spark ne s'affiche pas ?**

R : Vérifiez dans l'ordre : 1) ouvrez un fichier ; 2) vérifiez que VS Code est en version >= 1.98.0 ; 3) exécutez `Developer: Reload Window` ; 4) désactivez les autres extensions IA potentiellement en conflit ; 5) vérifiez si l'espace de travail est en mode non fiable. Vous pouvez également cliquer directement sur « ✱ Claude Code » dans le coin inférieur droit de la barre d'état.

**Q : Que faire si Claude Code ne répond plus ?**

R : Diagnostiquez en trois étapes : 1) vérifiez votre connexion réseau afin de confirmer l'accès à l'API ; 2) essayez d'ouvrir une nouvelle conversation ; 3) lancez `claude` dans le terminal pour voir s'il fonctionne normalement. Si le CLI fonctionne mais pas l'extension, le problème vient probablement de la version de l'extension : essayez de la mettre à jour ou de la réinstaller.

**Q : L'historique des conversations est-il partagé entre l'extension et le CLI ?**

R : Oui, ils partagent exactement le même historique. Exécuter `claude --resume` dans le terminal permet de reprendre une conversation lancée dans l'extension. Inversement, le menu déroulant en haut du panneau de l'extension affiche aussi les conversations créées depuis le CLI.

**Q : L'extension peut-elle modifier le code automatiquement ?**

R : Oui. Définissez `initialPermissionMode` sur `acceptEdits` ou `auto` pour que Claude modifie directement le code sans demander confirmation. Gardez toutefois à l'esprit qu'en mode `auto`, Claude peut aussi modifier des fichiers de configuration comme `settings.json` : il est conseillé de tester d'abord sur un projet non sensible.

**Q : Comment configurer MCP dans l'extension ?**

R : Ajoutez votre serveur via le CLI avec `claude mcp add --transport http github https://api.githubcopilot.com/mcp/`, puis utilisez `/mcp` dans l'extension pour consulter et gérer les serveurs configurés.

**Q : Les données persistent-elles après la désinstallation de l'extension ?**

R : Le stockage local de l'extension se trouve dans `~/.vscode/globalStorage/anthropic.claude-code` et n'est pas supprimé automatiquement lors de la désinstallation. Pour un nettoyage complet, supprimez simplement ce répertoire manuellement.

---

## 5. Résumé

L'extension VS Code est la façon recommandée d'utiliser Claude Code : les diffs visuels rendent chaque changement limpide, le mode Plan garde le développement assisté par IA sous contrôle, et les @-mentions garantissent un contexte précis. Retenez quelques raccourcis essentiels : `Cmd+Esc` pour basculer le focus, `Option+K` pour insérer une référence de fichier et `Cmd+Shift+Esc` pour ouvrir un nouvel onglet. Le CLI et l'extension se complètent parfaitement : le CLI pour les opérations avancées, l'extension pour coder au quotidien.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Démarrage rapide de l'application Desktop](/fr/2026/03/15/ai-tools/official-docs/desktop-quickstart/)
- Article suivant : [Lecture approfondie de la doc officielle : Utiliser Claude Code dans Chrome (bêta)](/fr/2026/03/25/ai-tools/official-docs/browser-control/)

---

*Article basé sur la lecture approfondie de [Utiliser Claude Code dans VS Code](https://code.claude.com/docs/fr/vs-code)*

*Dernière mise à jour : 2026-03-31*
