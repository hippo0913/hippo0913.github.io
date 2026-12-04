---
title: "Lecture approfondie de la doc officielle : JetBrains IDEs"
date: 2026-03-12 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP et intégration d'outils
categories: [Outils IA]
series: claude-code
series_index: 17
description: "Claude Code s'intègre étroitement aux IDE JetBrains via un plugin dédié : visualisation interactive des diffs, partage du contexte de sélection et synchronisation des diagnostics. Cet article détaille l'installation, la configuration, le développement à distance et les risques de sécurité."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/fr/jetbrains
---

> 💬 hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code. Si vous développez avec un IDE de la suite JetBrains, ce guide vous aidera à intégrer Claude Code directement dans votre IDE plutôt que de l'utiliser comme un outil externe isolé.

---

## 1. De quoi s'agit-il ?

Claude Code est un assistant de développement IA conçu en priorité pour le terminal, mais c'est associé à un IDE JetBrains qu'il offre la meilleure expérience. Anthropic propose un plugin officiel dédié qui permet de prévisualiser les modifications de code proposées par Claude directement dans la visionneuse de diff de l'IDE (un outil de comparaison visuelle affichant le code d'origine à gauche et la version modifiée à droite), tout en partageant automatiquement le code sélectionné ainsi que les erreurs détectées par l'IDE.

Sa valeur ajoutée tient en une phrase : **plus besoin d'effectuer des allers-retours constants entre le terminal et l'IDE**.

Les IDE actuellement pris en charge couvrent les produits phares de la famille JetBrains :

| IDE | Cas d'usage |
|-----|---------|
| IntelliJ IDEA | Développement Java / Kotlin |
| PyCharm | Développement Python |
| Android Studio | Développement d'applications Android |
| WebStorm | Développement Front-end / Node.js |
| PhpStorm | Développement PHP |
| GoLand | Développement Go |

> L'entrée de configuration du plugin est identique dans tous les IDE : `Settings` → `Tools` → `Claude Code [Beta]`

<!-- more -->

---

## 2. Lecture approfondie du guide officiel

### 2.1 Les cinq fonctionnalités clés

Une fois le plugin activé, vous bénéficiez des fonctionnalités suivantes :

| Fonctionnalité | Raccourci (Mac) | Raccourci (Win/Linux) | Description |
|------|--------------|-------------------|------|
| Lancement rapide | `Cmd + Esc` | `Ctrl + Esc` | Ouvrir Claude Code directement depuis l'éditeur |
| Visualisation des diffs | Automatique | Automatique | Afficher les modifications de code dans la visionneuse de diff native de l'IDE |
| Contexte de sélection | Automatique | Automatique | Partager automatiquement le code sélectionné ou l'onglet actif avec Claude |
| Référence de fichier | `Cmd + Option + K` | `Alt + Ctrl + K` | Insérer une référence au format `@File#L1-99` |
| Synchronisation des diagnostics | Automatique | Automatique | Transmettre automatiquement à Claude les erreurs de linter et de syntaxe |

Parmi ces fonctionnalités, la **visualisation des diffs** est sans doute la plus précieuse. Sans le plugin, les modifications suggérées par Claude s'affichent uniquement en texte brut dans le terminal, ce qui nuit fortement à la lisibilité. Une fois intégré à l'IDE, chaque changement apparaît dans une vue de diff standard où accepter ou rejeter une modification devient immédiat.

Le **contexte de sélection** fait également gagner un temps précieux : il suffit de sélectionner un bloc de code puis d'appeler Claude pour que le plugin transmette automatiquement le chemin du fichier et la plage de lignes sélectionnées, sans avoir à préciser manuellement « je regarde les lignes 50 à 75 de `UserService.java` ».

### 2.2 Installation et utilisation

**Prérequis** : installez d'abord le CLI Claude Code.

```bash
# Installer Claude Code CLI
npm install -g @anthropic-ai/claude-code
```

**Installation du plugin** : dans votre IDE, allez dans `Settings` → `Plugins` → `Marketplace`, recherchez « Claude Code [Beta] », cliquez sur Install puis redémarrez l'IDE.

Il existe deux façons de démarrer Claude Code ; la première est recommandée :

```bash
# Méthode 1 : démarrer depuis le terminal intégré de l'IDE (recommandé)
# Ouvrir le terminal intégré de l'IDE, s'assurer d'être à la racine du projet, puis exécuter :
claude

# Méthode 2 : se connecter à l'IDE depuis un terminal externe
claude
> /ide
```

La première méthode est à privilégier, car toutes les fonctionnalités d'intégration s'activent automatiquement. La seconde impose d'exécuter manuellement la commande `/ide` pour établir la connexion, et le répertoire depuis lequel Claude est lancé doit impérativement correspondre à la racine du projet ouvert dans l'IDE.

### 2.3 Configuration et scénarios particuliers

**Configuration côté Claude Code**

Pour que la visionneuse de diff fonctionne, définissez `diff tool` sur `auto` afin que Claude détecte automatiquement l'environnement de l'IDE :

```bash
claude
> /config
# Définir le diff tool sur auto
```

**Configuration côté plugin**

Chemin : `Settings` → `Tools` → `Claude Code [Beta]`

| Option | Description | Restriction de plateforme |
|--------|------|---------|
| Claude command | Personnaliser le chemin de la commande Claude ; accepte `claude`, `/usr/local/bin/claude` ou `npx @anthropic/claude` | Aucune |
| Suppress notification for Claude command not found | Une fois cochée, masque la notification « commande claude introuvable » | Aucune |
| Enable using Option+Enter for multi-line prompts | Permet d'utiliser Option+Enter pour insérer un saut de ligne dans les prompts ; désactivez cette option si la touche Option est capturée par erreur (redémarrage du terminal requis) | macOS uniquement |
| Enable automatic updates | Vérifie et installe automatiquement les mises à jour du plugin, appliquées au redémarrage | Aucune |

**Résoudre le conflit avec la touche ESC**

Le terminal intégré de JetBrains possède un comportement par défaut : appuyer sur ESC ramène le focus du terminal vers l'éditeur. Avec Claude Code, c'est un vrai problème — vous appuyez sur ESC pour interrompre la sortie de Claude, mais le focus repart dans l'éditeur tandis que Claude continue de tourner.

Pour corriger ce comportement :

1. Ouvrez `Settings` → `Tools` → `Terminal`
2. Choisissez l'une des deux options :
   - Décochez « Move focus to the editor with Escape »
   - Ou cliquez sur « Configure terminal keybindings » et supprimez le raccourci « Switch focus to Editor »

**Développement à distance**

Lorsque vous utilisez la fonctionnalité de développement à distance de JetBrains (par exemple pour coder en SSH sur un serveur), **le plugin doit être installé sur l'hôte distant**, et non sur le client local. C'est l'erreur de configuration la plus fréquente.

Chemin d'installation : `Settings` → `Plugin (Host)`

**Environnement WSL**

Sous Windows Subsystem for Linux (WSL), une configuration supplémentaire du terminal, du mode réseau et des règles de pare-feu peut être nécessaire. Consultez les étapes détaillées dans le [guide de dépannage WSL](https://code.claude.com/docs/fr/setup) officiel.

**Risque de sécurité : le mode auto-edit**

La documentation officielle met explicitement en garde : lorsque le mode auto-edit est activé, Claude peut modifier les fichiers de configuration de l'IDE, qui sont exécutés automatiquement au démarrage de celui-ci. Il est recommandé de conserver par défaut le mode de validation manuelle (manual approve) et de n'activer l'édition automatique que pour des prompts auxquels vous accordez une totale confiance.

---

## 3. Retour d'expérience de hippo

> 💬 hippo : Voici les pièges rencontrés lors de mon utilisation au quotidien :

### 3.1 Le plugin est installé, mais la visualisation des diffs ne s'active pas

La première fois que je l'ai essayé, j'avais installé le plugin dans PyCharm puis lancé `claude` depuis un terminal externe (iTerm2). Résultat : les modifications de code s'affichaient uniquement en texte brut dans le terminal, et la visionneuse de diff ne s'ouvrait jamais.

La raison est simple : lancé depuis un terminal externe, Claude ne détecte pas l'environnement de l'IDE. La solution consiste soit à le démarrer depuis le terminal intégré de l'IDE, soit à exécuter manuellement `/ide` après chaque lancement pour établir la connexion. J'ai fini par prendre le réflexe de toujours lancer Claude dans le terminal intégré dès que je travaille sur JetBrains.

### 3.2 La touche ESC est interceptée par l'IDE

Ce problème m'a agacé pendant un bon moment. J'appuyais sur ESC dans le terminal pour interrompre la réponse de Claude, mais le focus repartait aussitôt dans l'éditeur pendant que Claude continuait à dérouler sa sortie. J'ai ensuite découvert qu'il s'agissait d'un conflit avec le raccourci par défaut du terminal JetBrains ; désactiver le basculement du focus sur ESC comme expliqué en section 2.3 a réglé le problème.

### 3.3 Plugin introuvable en développement à distance

Lors d'une session de développement à distance en SSH avec IntelliJ vers un serveur, j'avais installé le plugin en local, mais aucune intégration ne fonctionnait. Après avoir cherché un moment, j'ai compris que dans un contexte de développement à distance, le plugin doit être installé sur l'hôte distant et non sur la machine locale. Une fois installé via `Settings` → `Plugin (Host)`, tout a fonctionné normalement. Ce point est pourtant bien précisé dans la documentation officielle, mais on passe facilement à côté lors de la première configuration.

### 3.4 Conseils de sécurité pour le mode auto-edit

J'avais d'abord activé le mode auto-edit par confort, avant de constater que Claude modifiait effectivement des fichiers de configuration dans le répertoire `.idea/`. Même si je n'ai rencontré aucun incident concret, savoir que ces fichiers sont exécutés automatiquement au démarrage de l'IDE représente un risque réel. Ma règle désormais : travailler en validation manuelle au quotidien, n'activer auto-edit que ponctuellement pour des refactorisations massives, puis le désactiver immédiatement après.

---

## 4. Questions fréquentes

### Le plugin ne fonctionne pas / l'IDE n'est pas détecté

Vérifiez les points suivants dans l'ordre :

1. Assurez-vous de lancer `claude` depuis le terminal intégré de l'IDE, en étant positionné à la racine du projet
2. Vérifiez que le plugin est bien activé dans les paramètres de l'IDE (`Settings` → `Plugins` → `Installed`)
3. Redémarrez complètement l'IDE (deux redémarrages sont parfois nécessaires pour que le changement prenne effet)
4. En développement à distance : vérifiez que le plugin est installé sur l'hôte distant (`Settings` → `Plugin (Host)`)
5. Utilisateurs WSL : consultez le [guide de dépannage WSL](https://code.claude.com/docs/fr/setup)

### Commande introuvable

Si un clic sur l'icône Claude affiche « command not found », cela signifie que le CLI n'est pas installé ou n'est pas présent dans le `PATH` :

```bash
# Vérifier que le CLI est installé
npm list -g @anthropic-ai/claude-code
```

Si le CLI est déjà installé mais reste introuvable par l'IDE, renseignez manuellement le chemin complet de la commande Claude (par exemple `/usr/local/bin/claude`) dans les paramètres du plugin (`Settings` → `Tools` → `Claude Code [Beta]`). Les utilisateurs WSL doivent utiliser le format de commande WSL correspondant.

---

## 5. Résumé

La véritable valeur du plugin JetBrains réside dans **l'intégration de la visionneuse de diff** et le **partage automatique du contexte** — deux capacités qui transforment Claude Code d'un « outil isolé dans le terminal » en une « partie intégrante de l'IDE ». Le plugin étant encore en bêta, quelques petits désagréments peuvent survenir occasionnellement (scintillement de la sortie du terminal, vol de focus), mais les fonctionnalités clés restent stables et parfaitement utilisables.

Quelques points à garder en tête : lancez toujours Claude depuis le terminal intégré, pensez à corriger le conflit de la touche ESC, installez le plugin au bon endroit en développement à distance et utilisez le mode auto-edit avec prudence.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Utiliser Claude Code dans Chrome (bêta)](/fr/2026/03/25/ai-tools/official-docs/browser-control/)
- Article suivant : [Lecture approfondie de la doc officielle : Claude Code sur le Web](/fr/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/)

---

*Article basé sur la lecture approfondie de [JetBrains IDEs - Claude Code Docs](https://code.claude.com/docs/fr/jetbrains)*

*Dernière mise à jour : 2026-03-31*
