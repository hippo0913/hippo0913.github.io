---
title: "Lecture approfondie de la doc officielle : Installer et configurer Claude Code"
date: 2026-03-27 23:00:00
updated: 2026-04-09 02:00:00
tags:
  - Claude Code
  - Workflow et prise en main
categories: [Outils IA]
series: claude-code
series_index: 4
description: "Prérequis système, méthodes d'installation multiplateformes, configuration des mises à jour automatiques, gestion des versions et désinstallation de Claude Code."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/fr/setup
---

> 💬 hippo : Voici le quatrième article de la série. L'installation paraît simple au premier abord, mais plusieurs choix clés s'imposent : installation native ou npm ? Quelle stratégie de mise à jour configurer ? Cet article vous aide à faire les bons choix.

---

## 1. De quoi s'agit-il ?

Cette page constitue le **manuel d'installation** de Claude Code, couvrant l'ensemble du cycle de vie : prérequis système, installation, vérification, mise à jour et désinstallation. Un seul mot d'ordre : **utilisez l'installation native (Native Install), pas npm**. L'installation native est plus rapide, sans dépendance, et prend en charge les mises à jour automatiques en arrière-plan. La méthode via npm est désormais dépréciée.

<!-- more -->

---

## 2. Lecture approfondie de la documentation officielle

### 2.1 Prérequis système et méthodes d'installation

**Vue d'ensemble des prérequis système :**

| Catégorie | Exigences |
|-----------|-----------|
| Système d'exploitation | macOS 13.0+, Windows 10 1809+ ou Windows Server 2019+, Ubuntu 20.04+, Debian 10+, Alpine 3.19+ |
| Matériel | 4 Go+ de RAM, processeur x64 ou ARM64 |
| Réseau | Connexion Internet requise (pays/régions pris en charge par Anthropic) |
| Shell | Bash, Zsh, PowerShell ou CMD |

**Installation native (recommandée) :**

```bash
# macOS / Linux / WSL
curl -fsSL https://claude.ai/install.sh | bash

# Windows PowerShell
irm https://claude.ai/install.ps1 | iex

# Windows CMD
curl -fsSL https://claude.ai/install.cmd -o install.cmd && install.cmd && del install.cmd
```

L'installation native place le binaire dans `~/.local/bin/claude`, ne dépend pas de Node.js, démarre 2 à 3 fois plus vite que la version npm et prend en charge les mises à jour automatiques en arrière-plan. Le script d'installation détecte automatiquement l'architecture de la plateforme (`x86_64` ou `arm64`) et télécharge le binaire précompilé correspondant.

Sous macOS, vous pouvez également passer par Homebrew (`brew install --cask claude-code`) et sous Windows par WinGet (`winget install Anthropic.ClaudeCode`). Toutefois, ces deux méthodes ne prennent pas en charge les mises à jour automatiques : il faudra lancer manuellement `claude update`.

**À propos de l'installation via npm :** `npm install -g @anthropic-ai/claude-code` a longtemps été l'unique méthode d'installation, mais elle est désormais dépréciée. Elle impose un environnement Node.js 18+ et charge tout le runtime Node à chaque lancement, ce qui la rend nettement plus lente. Si vous utilisez encore la version npm, mieux vaut migrer rapidement (voir les retours d'expérience en section 3).

**Exigences d'authentification :** Claude Code requiert un compte Pro, Max, Teams, Enterprise ou Console. **Les comptes gratuits ne sont pas pris en charge.** Il est également possible d'utiliser des API tierces telles qu'Amazon Bedrock, Google Vertex AI ou Microsoft Foundry — une option idéale pour les entreprises ou les développeurs disposant d'un compte AWS/GCP, avec une facturation à l'usage selon le volume d'appels API.

### 2.2 Configurations spécifiques par plateforme

**Les utilisateurs Windows disposent de trois options :**

- **Windows natif + Git Bash** : installez d'abord [Git for Windows](https://gitforwindows.org/), puis procédez à l'installation normale. Si Claude Code ne détecte pas Git Bash, indiquez son chemin manuellement :

```json
// ~/.claude/settings.json
{
  "env": {
    "CLAUDE_CODE_GIT_BASH_PATH": "C:\\Program Files\\Git\\bin\\bash.exe"
  }
}
```

- **WSL2** : exécutez la version Linux de Claude Code dans WSL2. L'avantage principal est la prise en charge du sandbox (un mécanisme d'isolation qui restreint les ressources système accessibles au programme). **WSL 1 et WSL 2 sont tous deux pris en charge**, mais WSL 1 ne supporte pas le sandbox.

Par ailleurs, Claude Code **prend également en charge PowerShell en natif** sous Windows (en préversion), ce qui permet d'exécuter des commandes directement via PowerShell en dehors de Git Bash. Consultez la documentation de l'outil PowerShell pour plus de détails.

Les **distributions Alpine / musl** demandent un ajustement supplémentaire. Alpine repose sur musl libc (une bibliothèque C standard légère) plutôt que sur glibc ; il faut donc installer manuellement les dépendances manquantes :

```bash
apk add libgcc libstdc++ ripgrep
```

Désactivez ensuite le ripgrep intégré dans `settings.json` :

```json
{
  "env": {
    "USE_BUILTIN_RIPGREP": "0"
  }
}
```

**Vérifier que l'installation a réussi :**

```bash
claude          # Lancer l'interface interactive
claude doctor   # Vérifier en détail l'état de l'installation et de la configuration
```

`claude doctor` vérifie l'intégrité du binaire, l'intégration au shell, la connectivité réseau, l'état de l'authentification, etc. C'est le premier réflexe à adopter en cas de problème.

### 2.3 Mises à jour et gestion des versions

L'installation native active par défaut les mises à jour automatiques en arrière-plan : la nouvelle version est téléchargée silencieusement et prend effet au lancement suivant, sans perturber la session en cours.

**Configuration du canal de mise à jour :**

| Paramètre | Valeur | Description |
|-----------|--------|-------------|
| `autoUpdatesChannel` | `"latest"` (par défaut) | Accès immédiat aux nouvelles fonctionnalités |
| `autoUpdatesChannel` | `"stable"` | Décalé d'environ une semaine, évite les versions présentant des régressions majeures |

Pour basculer sur le canal `stable` :

```json
{
  "autoUpdatesChannel": "stable"
}
```

Vous pouvez aussi taper `/config` dans Claude Code et régler l'option dédiée au canal de mise à jour automatique (« Auto-update channel »).

**Désactiver les mises à jour automatiques** (utile dans les environnements nécessitant de verrouiller une version précise) :

```json
{
  "env": {
    "DISABLE_AUTOUPDATER": "1"
  }
}
```

**Mise à jour manuelle et installation d'une version spécifique :**

```bash
claude update                                          # Mettre à jour manuellement vers la dernière version
curl -fsSL https://claude.ai/install.sh | bash -s stable   # Installer la version du canal stable
curl -fsSL https://claude.ai/install.sh | bash -s 1.0.58   # Installer un numéro de version précis
```

**Vérification de l'intégrité des binaires :** chaque publication est accompagnée d'un fichier `manifest.json` contenant les sommes de contrôle SHA256 des binaires de toutes les plateformes. Ce manifeste est signé avec la clé GPG d'Anthropic : vérifier sa signature permet ainsi de valider indirectement l'intégrité de l'ensemble des binaires. Chaque plateforme propose aussi une vérification native de signature de code :

- **macOS** : signé par « Anthropic PBC » et notarisé par Apple. Vérification via `codesign --verify --verbose ./claude`.
- **Windows** : signé par « Anthropic, PBC ». Vérification via `Get-AuthenticodeSignature .\claude.exe`.
- **Linux** : vérifié via la signature du manifeste ; le binaire lui-même ne fait pas l'objet d'une signature de code.

**Désinstallation :**

```bash
# Désinstallation de la version native (macOS / Linux / WSL)
rm -f ~/.local/bin/claude && rm -rf ~/.local/share/claude

# Windows PowerShell
Remove-Item -Path "$env:USERPROFILE\.local\bin\claude.exe" -Force
Remove-Item -Path "$env:USERPROFILE\.local\share\claude" -Recurse -Force

# Désinstallation via Homebrew
brew uninstall --cask claude-code

# Désinstallation via WinGet
winget uninstall Anthropic.ClaudeCode

# Si vous utilisiez npm auparavant, supprimez-le également
npm uninstall -g @anthropic-ai/claude-code
```

Si vous souhaitez purger complètement tous les fichiers de configuration (historique de conversations, prompts personnalisés, paramètres au niveau du projet), supprimez également :

```bash
rm -rf ~/.claude ~/.claude.json   # Configuration globale et historique des conversations
rm -rf .claude .mcp.json          # Configuration au niveau projet (à exécuter dans le répertoire du projet)
```

**Attention :** le répertoire `~/.claude/` renferme l'ensemble de votre historique de conversations, vos instructions personnalisées et vos règles de permissions. Pensez à le sauvegarder avant de le supprimer si vous souhaitez conserver ces données.

---

## 3. Retours d'expérience de hippo

> 💬 hippo : Voici les pièges que j'ai rencontrés en utilisation réelle :

### 3.1 Les pièges de la migration de npm vers l'installation native

J'avais initialement installé l'outil avec `npm install -g @anthropic-ai/claude-code`. Quand je suis passé à l'installation native en lançant le script `curl`, taper `claude` dans le terminal continuait pourtant d'invoquer l'ancienne version npm. La cause : le répertoire binaire global de npm (`/usr/local/bin` ou le chemin géré par nvm) avait une priorité supérieure à `~/.local/bin` dans le `PATH`.

Procédure de résolution :

```bash
# 1. Installer d'abord la version native
curl -fsSL https://claude.ai/install.sh | bash

# 2. Désinstaller complètement la version npm
npm uninstall -g @anthropic-ai/claude-code

# 3. Vérifier que le chemin pointe correctement
which claude   # Doit afficher ~/.local/bin/claude
claude --version
```

Autre piège : après la désinstallation de la version npm, un répertoire de cache résiduel subsistait dans `node_modules`, occupant plus de 200 Mo. Un nettoyage manuel via `rm -rf ~/.npm/_npx/` a été nécessaire pour tout assainir.

**Méthode de migration rapide** : Anthropic a ajouté la commande `claude install`, qui permet d'installer directement le binaire natif en parallèle d'une installation npm existante, avant de supprimer la version npm. Voici une check-list complète de migration :

```bash
# Étapes complètes de migration
npm uninstall -g @anthropic-ai/claude-code  # 1. Désinstaller la version npm
rm -rf ~/.npm/_npx/                          # 2. Vider le cache npm
curl -fsSL https://claude.ai/install.sh | bash  # 3. Installer la version native
which claude   # 4. Vérifier que le chemin est ~/.local/bin/claude
claude --version  # 5. Vérifier que le numéro de version est correct
```

### 3.2 Différence concrète entre les canaux `stable` et `latest`

Au début, j'utilisais le canal `latest`. Après une mise à jour, `claude doctor` a remonté un avertissement lié au shell hook, et le schéma de `.claude/settings.json` avait évolué (avec plusieurs nouveaux champs). Il m'a fallu une demi-heure de diagnostic pour comprendre qu'il s'agissait d'un breaking change (modification non rétrocompatible).

Depuis mon passage au canal `stable`, je n'ai plus jamais rencontré ce genre de souci. Publié avec environ une semaine de décalage, le canal `stable` filtre déjà pour vous les versions affectées par des régressions graves. Sauf besoin urgent d'une nouveauté tout juste sortie, `stable` est le choix le plus fiable.

Ma recommandation : `stable` en développement individuel, et `stable` également en équipe (afin d'éviter les conflits de configuration dus aux écarts de version). Ne basculez temporairement sur `latest` que pour tester un correctif de bug tout juste déployé.

### 3.3 Ma configuration recommandée et lecture de la sortie de `claude doctor`

Mon fichier `~/.claude/settings.json` :

```json
{
  "autoUpdatesChannel": "stable"
}
```

Rien de plus. Rester simple et laisser les mises à jour automatiques tourner tranquillement sur le canal `stable`.

Décryptage des points clés affichés par `claude doctor` :

| Vérification | Signe de succès | Que faire en cas d'échec |
|--------------|-----------------|--------------------------|
| Binary integrity | Affiche le numéro de version | Relancer le script d'installation |
| Shell integration | Hook enregistré | Exécuter `claude init` |
| Network | API joignable | Vérifier la configuration proxy/VPN |
| Authentication | Session valide | Exécuter `claude` pour se reconnecter |

---

## 4. Questions fréquentes

**Q : Quelle est la vraie différence entre l'installation native et l'installation via npm ?**

R : L'installation native fournit un binaire autonome qui ne nécessite pas Node.js, démarre 2 à 3 fois plus vite et prend en charge les mises à jour automatiques en arrière-plan. L'installation via npm est dépréciée et n'est plus recommandée.

**Q : Peut-on utiliser Claude Code avec un compte gratuit ?**

R : Non. Un abonnement Pro (20 $/mois) ou supérieur est requis. En revanche, si vous disposez d'un compte AWS, vous pouvez passer par Amazon Bedrock avec une facturation à l'appel API.

**Q : Sous Windows, vaut-il mieux choisir WSL2 ou Git Bash natif ?**

R : Si vous développez dans un environnement Linux sous Windows, optez pour WSL2. Windows natif + Git Bash convient plutôt aux environnements de développement purement Windows. WSL2 offre en prime la prise en charge du sandbox.

**Q : Comment revenir à une version antérieure ?**

R : Précisez le numéro de version au script d'installation : `curl -fsSL https://claude.ai/install.sh | bash -s 1.0.58`. Après un rollback, il est conseillé d'ajouter `"DISABLE_AUTOUPDATER": "1"` pour éviter que la mise à jour automatique n'écrase la version installée.

---

## 5. En résumé

Aide-mémoire pour choisir votre installation :

| Scénario | Solution recommandée |
|----------|----------------------|
| macOS / Linux | Installation native + canal `stable` |
| Windows (développement Linux) | WSL2 + installation native |
| Windows (développement purement Windows) | Installation native + Git for Windows |
| Verrouillage de version requis | Installation native + `DISABLE_AUTOUPDATER` |
| Environnement Docker / CI | Installation avec numéro de version explicite |

**La règle d'or** : installation native, canal `stable`, et au moindre souci, lancez `claude doctor`.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Démarrage rapide](/fr/2026/03/28/ai-tools/official-docs/claude-quickstart/)
- Article suivant : [Lecture approfondie de la doc officielle : Comment fonctionne Claude Code](/fr/2026/03/25/ai-tools/official-docs/how-claude-code-works/)

---

*Article basé sur la lecture approfondie de [Installer et configurer](https://code.claude.com/docs/fr/setup)*

*Dernière mise à jour : 2026-04-09*
