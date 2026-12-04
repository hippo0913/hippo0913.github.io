---
title: "Lecture approfondie de la doc officielle : Démarrage rapide"
date: 2026-03-28 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - Workflow et prise en main
categories: [Outils IA]
series: claude-code
series_index: 3
description: "Lecture approfondie de la documentation Démarrage rapide de Claude Code : comparaison des trois méthodes d'installation, choix parmi cinq types de comptes, différences entre mode interactif et commandes ponctuelles, et chemin le plus court de l'installation jusqu'à votre première tâche réussie."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/fr/quickstart
---

> 💬 hippo : Voici le deuxième article de la série « Lecture approfondie de la documentation officielle de Claude Code ». La page Démarrage rapide est la première à consulter une fois l'installation terminée — avec un seul objectif : mener à bien une vraie tâche en 5 à 10 minutes pour prendre l'outil en main.

---

## 1. De quoi s'agit-il ?

Le démarrage rapide ne se confond pas avec le guide d'installation. Le guide d'installation répond à la question « comment l'installer », tandis que le démarrage rapide répond à « comment l'utiliser une fois installé ». Il vous accompagne de l'installation à la connexion, puis de votre première question à la modification de code jusqu'au commit Git — un parcours condensé, conçu comme le chemin le plus court vers la prise en main.

Pourquoi accorder autant d'importance à cette page ? Parce qu'après avoir installé l'outil, beaucoup de développeurs tombent dans l'un de deux extrêmes : soit ils plongent directement dans le grand bain (« refactorise tout le projet ») et finissent droit dans le mur ; soit ils lancent `claude`, jettent un rapide coup d'œil puis referment le terminal en se disant « rien d'exceptionnel ». Le parcours officiel en 8 étapes est justement pensé pour vous éviter ces deux écueils.

<!-- more -->

---

## 2. Lecture approfondie du tutoriel officiel

### 2.1 Installation et connexion

**Comparaison des trois méthodes d'installation :**

| Méthode | Plateformes prises en charge | Recommandation | Remarques |
|---------|------------------------------|----------------|-----------|
| Installation native | macOS / Linux / WSL / Windows | Recommandée | Méthode privilégiée par Anthropic, mises à jour les plus rapides, une seule commande |
| Homebrew | macOS | Optionnelle | `brew install --cask claude-code`, quelques jours de décalage par rapport à la version native |
| WinGet | Windows | Optionnelle | `winget install Anthropic.ClaudeCode`, bonne intégration système |

Commandes pour l'installation native :

```bash
# macOS / Linux / WSL
curl -fsSL https://claude.ai/install.sh | bash

# Windows PowerShell
irm https://claude.ai/install.ps1 | iex
```

Vérifiez l'installation :

```bash
claude --version
# Sortie attendue : claude version 1.x.x
```

> Attention pour les utilisateurs Windows : Claude Code dépend de Git ; vous devez d'abord installer [Git for Windows](https://git-scm.com/download/win).

**Les cinq types de comptes :**

| Type de compte | Public cible | Remarques |
|----------------|--------------|-----------|
| Pro / Max / Teams / Enterprise | Développeurs individuels, équipes | Recommandé, ensemble de fonctionnalités le plus complet |
| Console | Utilisateurs en paiement à l'usage | Crédit API prépayé, création automatique d'un espace de travail à la première connexion |
| Amazon Bedrock | Entreprises sur AWS | S'appuie sur votre infrastructure AWS existante |
| Google Vertex AI | Entreprises sur GCP | S'appuie sur votre infrastructure GCP existante |
| Microsoft Foundry | Entreprises sur Azure | S'appuie sur votre infrastructure Azure existante |

Une fois connecté, les identifiants sont enregistrés dans `~/.claude/config.json`, ce qui évite de devoir vous reconnecter à chaque session. Pour changer de compte, utilisez la commande `/login`.

### 2.2 Première conversation et modification de code

Placez-vous dans le répertoire de votre projet et lancez Claude Code :

```bash
cd /path/to/your/project
claude
```

Vous arrivez sur l'écran d'accueil affichant les informations de session et l'historique récent de vos échanges. À partir de là, vous travaillez dans un environnement conversationnel interactif.

**Aide-mémoire des commandes essentielles :**

| Commande | Rôle | Cas d'usage typique |
|----------|------|---------------------|
| `claude` | Lance le mode interactif | Développement quotidien nécessitant des allers-retours |
| `claude "task"` | Tâche ponctuelle, quitte automatiquement une fois terminée | `claude "fix the build error"` |
| `claude -p "query"` | Mode print, affiche le résultat puis quitte | Idéal pour les scripts et les pipelines |
| `claude -c` | Reprend la conversation la plus récente du répertoire courant | Poursuivre immédiatement le travail en cours |
| `claude -r` | Permet de choisir une session à reprendre dans l'historique | Retrouver une discussion vieille de quelques jours |
| `claude commit` | Raccourci pour créer un commit Git | Analyse automatiquement le diff et génère le message de commit |

Le déroulement pour faire modifier du code par Claude est simple : vous exprimez votre besoin en langage naturel → il analyse la structure du projet → il présente les modifications proposées → il applique les changements uniquement après votre confirmation. À chaque étape, il sollicite votre accord et ne modifie jamais votre code à votre insu.

### 2.3 Opérations Git et workflows

L'une des fonctionnalités de Claude Code qui m'a le plus agréablement surpris est le Git conversationnel. Plus besoin de mémoriser toute la gymnastique de `git add` et `git commit -m` :

```bash
"Crée un commit"           # Analyse automatiquement le diff et génère le message de commit
"Crée la branche feature/xxx"   # Équivalent à git checkout -b
"Affiche les 5 derniers commits"      # Équivalent à git log --oneline -5
"Annule le dernier commit"           # Équivalent à git reset --soft HEAD~1
```

**Aide-mémoire des workflows courants :**

| Scénario | Ce que vous demandez | Ce qu'il fait |
|----------|----------------------|---------------|
| Comprendre le code | « Que fait cette fonction ? » | Explication du code + analyse de la chaîne d'appels |
| Corriger un bug | « Corrige cette TypeError » | Localisation du problème + génération du correctif |
| Ajouter une fonctionnalité | « Ajoute la pagination » | Proposition de conception + implémentation |
| Refactoriser | « Convertis ces callbacks en async/await » | Remplacement par lots tout en préservant le comportement |
| Écrire des tests | « Écris des tests unitaires pour le répertoire utils » | Génération des fichiers de tests avec objectif de couverture |
| Revue de code | « Passe en revue les dernières modifications » | Vérification du style, des bugs, des performances et de la sécurité |

---

## 3. Retours d'expérience de hippo

> 💬 hippo : Voici les pièges que j'ai rencontrés et l'expérience accumulée au fil de mon utilisation réelle.

### 3.1 Pièges d'installation en environnement réseau restreint (Chine)

Pour les utilisateurs situés en Chine, le problème le plus fréquent à l'installation est l'échec du téléchargement de `install.sh` via `curl`, avec une erreur `Connection refused` ou un timeout. La cause profonde est l'instabilité de l'accès au domaine `claude.ai` depuis la Chine.

**Solutions (classées par ordre de recommandation) :**

1. **Configurer un proxy dans le terminal** : c'est la méthode la plus fiable. Si vous disposez d'un proxy, exportez les variables d'environnement dans votre terminal :

```bash
export https_proxy=http://127.0.0.1:7890
export http_proxy=http://127.0.0.1:7890
curl -fsSL https://claude.ai/install.sh | bash
```

2. **Télécharger manuellement le script d'installation** : ouvrez `https://claude.ai/install.sh` dans votre navigateur, enregistrez le fichier localement, puis exécutez-le :

```bash
bash ~/Downloads/install.sh
```

3. **Problèmes de permissions** : en cas d'erreur `Permission denied` sur macOS/Linux, n'ajoutez pas `sudo` à l'aveugle. Vérifiez d'abord que vous disposez bien des droits d'écriture sur le répertoire cible, ou corrigez les permissions avec `sudo chown -R $(whoami) /usr/local/bin`.

Une fois l'installation terminée, l'étape de connexion peut elle aussi rester bloquée. Vérifiez que votre proxy permet bien d'atteindre `claude.ai` ; le jeton d'authentification est ensuite enregistré dans `~/.claude/config.json`, avec des permissions qui doivent être réglées sur `600`.

### 3.2 Retour sur ma première journée d'utilisation

Pour votre premier jour, je ne recommande pas de commencer par un banal « hello world », mais plutôt de choisir un petit projet que vous connaissez bien et de demander à Claude Code d'effectuer une **revue de code** ou d'**ajouter des tests**. Ces deux tâches ont un double avantage : vous êtes parfaitement en mesure de juger la qualité du résultat, et vous ne risquez pas de casser le code existant.

`claude -p` se révèle particulièrement pratique dans les scripts de CI :

```bash
# Vérifier automatiquement la qualité du code en CI
claude -p "Examine la qualité du code du dernier commit, n'affiche que la liste des problèmes"
```

Le mode `-p` n'ouvre pas d'interface interactive et produit du texte brut, ce qui permet de l'enchaîner directement en pipeline avec d'autres commandes.

`claude commit` a été une autre excellente surprise. L'outil lit `git diff`, analyse les modifications apportées et génère un message de commit conforme à la convention Conventional Commits — par exemple `feat: ajout de la page de profil utilisateur` ou `fix: correction du timeout de connexion`. C'est nettement plus propre et régulier que des messages rédigés à la main.

### 3.3 Conseils pour bien débuter

1. **Commencez par de petites tâches** : demandez à Claude de modifier une fonction, de corriger une erreur de linter ou d'ajouter un bloc de commentaires. Évitez de lui demander d'emblée de « refactoriser tout le module d'authentification ».
2. **Entraînez-vous sur un projet que vous maîtrisez** : c'est seulement en connaissant bien le projet que vous pourrez évaluer la pertinence des suggestions de Claude. S'il modifie un fichier que vous ne connaissez pas, impossible de savoir si le changement est bon ou mauvais.
3. **Tirez parti de `/help`** : en cas de doute sur une fonctionnalité, tapez directement `/help` en mode interactif — c'est plus rapide que de fouiller la documentation.

---

## 4. Questions fréquentes

**Q : Que faire si le script d'installation renvoie `Connection refused` ?**
R : Il s'agit d'un problème réseau. Configurez un proxy dans le terminal puis réessayez, ou téléchargez manuellement le script d'installation depuis votre navigateur avant de l'exécuter en local.

**Q : Un message « non authentifié » apparaît après la connexion ?**
R : Vérifiez que le fichier `~/.claude/config.json` existe et que ses permissions sont bien réglées sur `600`. Si le fichier est présent mais que l'erreur persiste, reconnectez-vous avec `/login`.

**Q : Claude met beaucoup de temps à répondre ?**
R : Cela peut venir d'une latence réseau ou d'une forte charge côté serveur. Testez d'abord le temps de réponse de base avec une requête minimale (par exemple `claude -p "1+1"`) afin d'écarter un problème réseau.

**Q : Quelle est la qualité des réponses en chinois (ou dans une langue autre que l'anglais) ?**
R : La compréhension du chinois est très solide, mais pour la terminologie technique il est recommandé d'utiliser des prompts en anglais. Par exemple, « refactor the auth module » produit généralement un résultat plus précis que son équivalent traduit.

**Q : Peut-on utiliser un compte cloud d'entreprise ?**
R : Oui. Amazon Bedrock, Google Vertex AI et Microsoft Foundry sont pris en charge : il suffit de sélectionner le fournisseur correspondant lors de la connexion.

---

## 5. En résumé

L'essentiel du démarrage rapide tient en trois étapes : installer, se connecter et mener à bien une première petite tâche. Ne cherchez pas à attaquer une grosse fonctionnalité dès le départ ; construisez d'abord votre intuition de l'outil sur des tâches simples — cet investissement vous fera gagner un temps considérable par la suite.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Présentation de Claude Code](/fr/2026/03/29/ai-tools/official-docs/claude-overview/)
- Article suivant : [Lecture approfondie de la doc officielle : Installer et configurer Claude Code](/fr/2026/03/27/ai-tools/official-docs/claude-setup/)

---

*Article basé sur la lecture approfondie de [Documentation officielle Claude Code — Démarrage rapide](https://code.claude.com/docs/fr/quickstart)*

*Dernière mise à jour : 2026-03-31*
