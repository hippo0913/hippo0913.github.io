---
title: "Lecture approfondie de la doc officielle : Dépannage"
date: 2026-03-05 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - Ingénierie
categories: [Outils IA]
series: claude-code
series_index: 24
description: "Échecs d'installation, commande introuvable, recherche inopérante, demandes de permissions à répétition… Cet article décrypte la documentation officielle de dépannage : installation native, diagnostic via /doctor, problèmes sous WSL, dépendance à ripgrep et intégration IDE."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/fr/troubleshooting
---

> 💬 hippo : Quand on utilise Claude Code au quotidien, on finit forcément par tomber sur un souci — installation impossible, connexion bloquée, recherche HS ou IDE non détecté. Cet article est mon « manuel de premiers secours » : j'y ai synthétisé l'essentiel de la documentation officielle de dépannage. En cas d'erreur, commencez par consulter ce guide.

---

## 1. De quoi s'agit-il ?

La page Troubleshooting est le guide officiel de dépannage de Claude Code. Elle couvre quasiment tous les problèmes courants que vous pouvez rencontrer : installation, authentification, performances, intégration IDE, formatage Markdown, etc.

Sa philosophie est très simple : **d'abord diagnostiquer (`/doctor`) → vérifier les problèmes courants → puis signaler un bug si nécessaire**. `/doctor` est l'outil de contrôle de santé intégré à Claude Code. Il vérifie automatiquement le type d'installation, la version, le fonctionnement de la recherche, l'état des mises à jour automatiques, les fichiers de configuration invalides, les erreurs de serveur MCP, les alertes d'utilisation du contexte, et bien d'autres points. Dans la plupart des cas, une simple exécution de `/doctor` suffit à identifier la cause du problème.

<!-- more -->

---

## 2. Lecture approfondie de la documentation officielle

### 2.1 Problèmes d'installation : installation native vs installation npm

L'équipe officielle **recommande désormais vivement l'installation native (Native Installation)**, qui ne dépend ni de npm ni de Node.js. Une seule commande suffit : le script détecte automatiquement votre système d'exploitation et l'architecture de votre processeur.

```bash
# Installation native macOS / Linux / WSL
curl -fsSL https://claude.ai/install.sh | bash
```

```powershell
# Installation native Windows PowerShell
irm https://claude.ai/install.ps1 | iex
```

Si vous aviez déjà installé Claude Code via npm, la documentation officielle fournit une commande de migration permettant de basculer en une étape vers l'installation locale (sans plus avoir besoin de `sudo`) :

```bash
claude /migrate
```

Comparatif des deux méthodes d'installation :

| Critère | Installation native | Installation npm |
|--------|---------|---------|
| Dépendances | Aucune, autonome | Requiert Node.js 18+ |
| Commande d'installation | `curl ... \| bash` | `npm install -g @anthropic-ai/claude-code` |
| Permissions | Niveau utilisateur, sans `sudo` | Peut nécessiter `sudo` |
| Mises à jour | Mises à jour automatiques | `npm update` manuel |
| Recommandation officielle | Recommandée | Toujours supportée mais non privilégiée |

**Pièges sous WSL** : l'environnement WSL présente plusieurs problèmes d'installation spécifiques — détection erronée de l'OS, Node introuvable ou conflits de versions avec nvm. La cause principale est que WSL importe par défaut le `PATH` de Windows, ce qui donne la priorité aux binaires nvm/npm de Windows sur ceux de Linux. La solution consiste à s'assurer que nvm est correctement chargé dans la configuration de votre shell :

```bash
# Ajouter dans ~/.bashrc ou ~/.zshrc
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
[ -s "$NVM_DIR/bash_completion" ] && . "$NVM_DIR/bash_completion"
```

Une fois cette configuration chargée, vérifiez avec `which npm` : le chemin retourné doit pointer vers un répertoire Linux commençant par `/usr/`, et non vers un chemin Windows commençant par `/mnt/c/`.

### 2.2 Permissions et authentification

**Demandes de permissions répétées** : si vous devez approuver manuellement chaque commande exécutée, utilisez la commande `/permissions` pour autoriser automatiquement certains outils. Par exemple, si votre projet exécute fréquemment la commande `hexo`, ajoutez une règle d'autorisation dans `/permissions` afin de ne plus avoir à confirmer à chaque fois.

**Problèmes d'authentification** : en cas d'échec de connexion, suivez cette procédure : déconnectez-vous d'abord avec `/logout`, fermez Claude Code, puis relancez-le et reconnectez-vous. Si le navigateur ne s'ouvre pas automatiquement, appuyez sur la touche `c` pour copier l'URL OAuth dans le presse-papiers et collez-la manuellement dans votre navigateur.

Si rien de tout cela ne fonctionne, la méthode la plus radicale consiste à supprimer directement le fichier d'authentification pour repartir de zéro :

```bash
rm -rf ~/.claude/auth.json
claude
```

Relancer `claude` après la suppression déclenchera une procédure d'authentification complète.

Si vous rencontrez une erreur `403 Forbidden` après connexion, il convient de distinguer deux cas : les utilisateurs Claude Pro/Max doivent vérifier dans `claude.ai/settings` que leur abonnement est bien actif ; les utilisateurs Console doivent s'assurer que le rôle « Claude Code » ou « Developer » a bien été attribué à leur compte.

### 2.3 Performances et stabilité

**Utilisation élevée du CPU / de la mémoire** : après une longue session, Claude Code peut consommer beaucoup de mémoire et ralentir. Trois bonnes habitudes permettent d'y remédier : compacter régulièrement le contexte avec `/compact`, redémarrer entre deux grosses tâches, et ajouter `node_modules/` ainsi que les répertoires de build dans `.gitignore` pour éviter leur indexation.

**Recherche inopérante** : c'est un problème très fréquent. La recherche dans Claude Code, les références `@file`, les agents personnalisés et les commandes slash personnalisées dépendent tous de `ripgrep`. Si la recherche ne fonctionne pas correctement, installez `ripgrep` au niveau système et définissez la variable d'environnement correspondante :

```bash
# Installer ripgrep sur chaque plateforme
brew install ripgrep        # macOS
sudo apt install ripgrep    # Ubuntu/Debian
winget install BurntSushi.ripgrep.MSVC  # Windows
```

```bash
# Indiquer à Claude Code d'utiliser le ripgrep système plutôt que la version intégrée
export USE_BUILTIN_RIPGREP=0
```

**Recherche lente sous WSL** : manipuler des fichiers situés sous `/mnt/c/` depuis WSL entraîne une pénalité de performances liée aux accès inter-systèmes de fichiers. La solution la plus simple consiste à placer vos projets directement dans le système de fichiers Linux (sous `/home/`), plutôt que dans un répertoire Windows monté.

**Problèmes de formatage Markdown** : il arrive que Claude Code génère des blocs de code sans identifiant de langage (` ``` ` au lieu de ` ```bash `). Pour y remédier, précisez explicitement dans votre prompt « properly formatted markdown with language-tagged code blocks », inscrivez la convention de formatage dans `CLAUDE.md`, ou configurez des Hooks de post-traitement pour corriger cela automatiquement.

### 2.4 Problèmes d'intégration IDE

**IDE JetBrains non détecté sous WSL2** : ce problème survient fréquemment en mode réseau NAT de WSL2, lorsque Linux et Windows ne parviennent pas à communiquer. Deux solutions s'offrent à vous :

Première option : configurer le pare-feu Windows pour autoriser le trafic du sous-réseau WSL2 (à exécuter dans PowerShell en tant qu'administrateur).

Seconde option : passer en mode réseau miroir (*mirrored*) en créant ou en modifiant le fichier `.wslconfig` dans votre répertoire utilisateur Windows :

```ini
[wsl2]
networkingMode=mirrored
```

Après enregistrement, exécutez `wsl --shutdown` pour redémarrer WSL et appliquer le changement. En mode miroir, WSL et Windows partagent la même pile réseau, ce qui fait disparaître automatiquement de nombreux problèmes de connexion.

**La touche Échap (`ESC`) ne fonctionne pas dans le terminal JetBrains** : cela vient d'un conflit de raccourcis clavier. Allez dans **Settings → Tools → Terminal** et décochez « Move focus to the editor with Escape », ou supprimez le raccourci « Switch focus to Editor » dans la configuration des raccourcis clavier.

Si vous devez signaler un problème d'intégration IDE sous Windows, l'équipe officielle demande les informations suivantes :

| Information | Détail |
|--------|------|
| Type d'environnement | Windows natif (Git Bash) ou WSL1/WSL2 |
| Mode réseau WSL | NAT ou miroir (utilisateurs WSL uniquement) |
| Nom et version de l'IDE | Par exemple, IntelliJ IDEA 2024.1 |
| Version de l'extension Claude Code | Consultable dans les paramètres de plugins de l'IDE |
| Type de shell | Bash, Zsh, PowerShell, etc. |

---

## 3. Retour d'expérience de hippo

> 💬 hippo : Voici quelques pièges rencontrés lors de mon utilisation réelle :

### 3.1 Problèmes réseau : le passage obligé en Chine continentale

Lorsque l'on utilise Claude Code depuis la Chine continentale, le réseau est le premier obstacle. Dès l'étape d'installation, `curl -fsSL https://claude.ai/install.sh | bash` peut échouer à se connecter, et au quotidien les requêtes API nécessitent également un proxy stable.

Ma méthode consiste à définir les variables d'environnement de proxy dans le fichier de configuration du shell :

```bash
# Ajouter dans ~/.zshrc ou ~/.bashrc
export HTTP_PROXY=http://127.0.0.1:7890
export HTTPS_PROXY=http://127.0.0.1:7890
```

Ainsi, l'installation comme l'utilisation quotidienne passent par le proxy. Si votre proxy exige une authentification ou écoute sur un port non standard, pensez à adapter ces valeurs en conséquence.

### 3.2 Dépannage des certificats TLS en environnement d'entreprise

Sur un réseau d'entreprise, j'ai déjà rencontré des échecs de négociation TLS accompagnés de l'erreur `unable to get local issuer certificate`. L'entreprise utilisait une autorité de certification (CA) auto-signée comme proxy d'inspection SSL, que Node.js ne reconnaissait pas comme fiable.

La solution consiste à utiliser `NODE_EXTRA_CA_CERTS` pour indiquer le chemin du certificat CA de l'entreprise :

```bash
export NODE_EXTRA_CA_CERTS=/path/to/corporate-ca.pem
```

Pour obtenir ce certificat CA : demandez-le à votre équipe IT, ou exportez-le depuis votre navigateur — ouvrez les paramètres du navigateur → gestion des certificats → repérez le certificat racine de l'entreprise → exportez-le au format PEM.

### 3.3 Diagnostic sur le terrain avec `/doctor`

Une fois, ma fonction de recherche s'est arrêtée de fonctionner du jour au lendemain et les références `@file` renvoyaient aussi des erreurs. J'ai lancé `/doctor`, qui a immédiatement identifié le coupable : le binaire `ripgrep` intégré était corrompu, probablement écrasé par erreur lors d'une mise à jour système. Après avoir installé `ripgrep` au niveau système et défini `USE_BUILTIN_RIPGREP=0`, tout est rentré dans l'ordre.

**Conseil** : face à n'importe quelle anomalie, commencez par exécuter `/doctor`. Il contrôle notamment le type d'installation et la version, l'état de la recherche, les mises à jour automatiques, les fichiers de paramètres invalides, les erreurs de configuration des serveurs MCP et les alertes d'utilisation du contexte. Cela vous fera gagner énormément de temps par rapport à un diagnostic manuel.

---

## 4. Questions fréquentes

**Q : L'installation native et l'installation npm peuvent-elles coexister ?**
R : Ce n'est pas recommandé. Si vous aviez précédemment installé Claude Code avec npm, désinstallez-le d'abord via `npm uninstall -g @anthropic-ai/claude-code`, puis lancez l'installation native. Vous pouvez aussi migrer directement avec `claude /migrate`.

**Q : Que faire si l'installation est interrompue avec `Killed` sous WSL ?**
R : C'est l'OOM killer de Linux qui a mis fin au processus par manque de mémoire (Claude Code nécessite au minimum 4 Go de RAM). Ajoutez de l'espace d'échange (swap) et réessayez :

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
```

**Q : Où se trouvent les fichiers de configuration et comment les réinitialiser ?**
R : Les paramètres globaux de l'utilisateur se trouvent dans `~/.claude/settings.json`, les paramètres au niveau projet dans `.claude/settings.json`, et l'état global (OAuth, MCP, etc.) dans `~/.claude.json`. Pour réinitialiser l'authentification, exécutez `rm -rf ~/.claude/auth.json` ; pour réinitialiser toute la configuration, utilisez `rm -rf ~/.claude/` (à manipuler avec précaution).

---

## 5. Résumé

**Face à un problème, lancez d'abord `/doctor` : il diagnostique automatiquement la grande majorité des pannes courantes. Pour l'installation, privilégiez l'installation native ; pour la recherche, installez `ripgrep` ; pour les permissions, configurez `/permissions` ; et pour l'authentification, supprimez `auth.json` afin de repartir proprement.** Si le problème persiste malgré tout, utilisez la commande `/bug` pour le signaler.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Présentation du déploiement en entreprise](/fr/2026/03/06/ai-tools/official-docs/third-party-integrations/)
- Article suivant : [Lecture approfondie de la doc officielle : Référence CLI](/fr/2026/03/04/ai-tools/official-docs/cli-reference/)

---

*Article basé sur la lecture approfondie de [Troubleshooting](https://code.claude.com/docs/fr/troubleshooting)*

*Dernière mise à jour : 2026-03-31*
