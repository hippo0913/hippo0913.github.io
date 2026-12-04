---
title: "Lecture approfondie de la doc officielle : Contrôle à distance (Remote Control)"
date: 2026-03-10 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP et intégration d'outils
categories: [Outils IA]
series: claude-code
series_index: 19
description: "Remote Control vous permet de poursuivre depuis votre téléphone ou votre navigateur une session Claude Code en cours sur votre ordinateur. La session continue de s'exécuter en local ; l'appareil distant fait simplement office de « télécommande »."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/fr/remote-control
---

> 💬 hippo : Cet article fait partie de la série consacrée à la lecture approfondie de la documentation officielle de Claude Code.

---

## 1. De quoi s'agit-il ?

Imaginez la scène : vous êtes en train de coder avec Claude Code sur votre ordinateur et, au beau milieu d'une tâche, vous avez envie d'aller vous installer dans le canapé. Il vous suffit de sortir votre téléphone et d'ouvrir l'application Claude pour reprendre exactement la même conversation — c'est précisément ce que propose Remote Control (contrôle à distance).

**Principe fondamental** : la session Claude Code continue de s'exécuter intégralement sur votre machine locale ; votre téléphone ou votre navigateur n'est qu'une fenêtre distante. Votre système de fichiers local, vos serveurs MCP (Model Context Protocol, le protocole standard permettant à l'IA de se connecter à des outils externes) ainsi que la configuration de votre projet restent entièrement disponibles, exactement comme si vous étiez assis devant votre poste.

Les trois grands atouts de Remote Control :
- **Environnement complet à disposition** : fichiers locaux, chaîne d'outils et configuration MCP, rien ne manque
- **Synchronisation temps réel multi-appareils** : les messages restent synchronisés entre le terminal, le navigateur et le mobile
- **Reconnexion automatique en cas de coupure** : après une mise en veille de l'ordinateur ou une microcoupure réseau, la session reprend automatiquement dès le retour en ligne

**Différence avec Claude Code sur le Web** : les deux passent par l'interface `claude.ai/code`, mais leur fonctionnement diffère sur le fond. Remote Control s'exécute sur votre ordinateur local en conservant tout votre environnement ; la version web tourne dans le cloud d'Anthropic, impose de cloner le dépôt depuis GitHub et demande de reconfigurer vos serveurs MCP ainsi que les réglages du projet.

<!-- more -->

---

## 2. Lecture approfondie du guide officiel

### 2.1 Prérequis avant utilisation

Avant de commencer, vérifiez que votre environnement remplit les conditions suivantes :

| Prérequis | Détail |
|-----------|--------|
| Type d'abonnement | Disponible pour les offres Pro, Max, Team et Enterprise. **Les clés API ne sont pas prises en charge** |
| Authentification | Connexion obligatoire via un compte `claude.ai` : lancez `claude`, puis exécutez `/login` |
| Approbation de l'espace de travail | Avoir exécuté `claude` au moins une fois dans le répertoire du projet et accepté la boîte de dialogue de confiance |
| Team / Enterprise | Un administrateur doit activer l'option Remote Control dans la console d'administration |

### 2.2 Trois façons de démarrer

**Méthode 1 : mode serveur (recommandé pour les sessions longue durée)**

Exécutez `claude remote-control` dans le répertoire du projet : le processus reste actif en attente d'une connexion distante, affiche l'URL de session dans le terminal et permet d'afficher un QR code en appuyant sur la barre d'espace.

```bash
# Mode serveur : le processus reste actif en attente de connexions distantes
claude remote-control

# Nom de session personnalisé
claude remote-control --name "My Project"

# Utiliser un worktree pour isoler les sessions concurrentes
claude remote-control --spawn worktree
```

Options du mode serveur :

| Option | Description |
|--------|-------------|
| `--name` | Titre personnalisé de la session, affiché dans la liste des sessions sur `claude.ai/code` |
| `--spawn` | Mode de création des sessions concurrentes : `same-dir` (par défaut, répertoire partagé) ou `worktree` (`git worktree` isolé) |
| `--capacity` | Nombre maximal de sessions concurrentes (32 par défaut) |
| `--verbose` | Affiche les journaux (logs) détaillés de connexion et de session |
| `--sandbox` / `--no-sandbox` | Active ou désactive l'isolation en sandbox (désactivée par défaut) |

**Méthode 2 : session interactive + contrôle à distance**

Démarrez une session interactive classique tout en activant le contrôle à distance. Vous pouvez échanger normalement dans le terminal et vous connecter en parallèle depuis votre téléphone ou votre navigateur.

```bash
# Session interactive + contrôle à distance
claude --remote-control
# Ou spécifier un nom
claude --remote-control "My Project"
# Raccourci
claude --rc
```

**Méthode 3 : activer depuis une session déjà ouverte**

Si vous êtes déjà dans une session Claude Code et souhaitez activer temporairement le contrôle à distance, saisissez simplement la commande dédiée : l'historique de la conversation en cours est automatiquement conservé.

```bash
# Activer le contrôle à distance depuis une session existante
/remote-control
# Raccourci
/rc
# Spécifier un nom
/remote-control My Project
```

### 2.3 Connexion, sécurité et dépannage

**Trois façons de se connecter** :

1. **Lien direct (URL)** : ouvrez l'URL de session affichée dans le terminal depuis n'importe quel navigateur
2. **Scan du QR code** : scannez le code depuis votre téléphone pour ouvrir directement l'application Claude
3. **Liste des sessions** : recherchez la session par son nom sur `claude.ai/code` ou dans l'application Claude ; une session distante en ligne apparaît avec une icône d'ordinateur et un point vert

Vous n'avez pas encore installé l'application Claude ? Exécutez `/mobile` dans Claude Code pour afficher le QR code de téléchargement.

**Réseau et sécurité** : Remote Control fonctionne exclusivement par connexions sortantes — l'instance locale de Claude Code initie uniquement des requêtes HTTPS sortantes et n'ouvre aucun port entrant. Tout le trafic est chiffré via TLS et repose sur plusieurs identifiants à courte durée de vie isolés les uns des autres, chacun limité à un usage unique et doté d'une expiration indépendante.

**Activation globale** : si vous souhaitez que chaque session interactive s'enregistre automatiquement pour le contrôle à distance, exécutez `/config`, repérez l'option « Enable Remote Control for all sessions » et passez-la à `true`.

**Remote Control vs Claude Code sur le Web** :

| Critère | Remote Control | Claude Code sur le Web |
|---------|----------------|------------------------|
| Lieu d'exécution | Votre ordinateur local | Serveurs cloud d'Anthropic |
| Système de fichiers | Accès complet en local | Nécessite un clonage depuis GitHub |
| Serveurs MCP | Configuration locale disponible | À reconfigurer dans le cloud |
| Outils et configuration du projet | Intégralement hérités | À reconfigurer |
| Cas d'usage idéal | Poursuivre une tâche déjà engagée en local | Tâches rapides ne nécessitant pas d'environnement local |

---

## 3. Retour d'expérience de hippo

> 💬 hippo : Voici les pièges rencontrés lors de mon utilisation réelle :

### 3.1 Le piège de `DISABLE_TELEMETRY`

Lors de mon premier essai de Remote Control, j'ai immédiatement obtenu l'erreur « Remote Control is not yet enabled for your account ». Après avoir cherché un bon moment, j'ai découvert que la cause venait de la variable d'environnement `DISABLE_TELEMETRY` que j'avais définie auparavant. Cette variable bloque la communication entre Claude Code et les serveurs d'Anthropic, empêchant ainsi l'enregistrement du contrôle à distance.

```bash
# Vérifier si ces variables d'environnement sont définies
env | grep -E "CLAUDE_CODE_DISABLE|DISABLE_TELEMETRY|CLAUDE_CODE_USE_BEDROCK"

# Réessayer après les avoir supprimées
unset DISABLE_TELEMETRY
unset CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC

# Déboguer en mode verbose
claude remote-control --verbose
```

### 3.2 Diagnostic en cas de blocage par la politique d'organisation

Si vous utilisez un compte Team ou Enterprise et voyez le message « disabled by your organization's policy », procédez dans l'ordre suivant :

1. Exécutez `/status` pour vérifier votre méthode d'authentification et votre type d'abonnement
2. Assurez-vous de ne pas vous authentifier via une clé API (Remote Control exige l'authentification OAuth `claude.ai`)
3. Demandez à votre administrateur d'activer Remote Control dans `claude.ai/admin-settings/claude-code`

Si le bouton apparaît grisé côté administrateur, cela signifie que votre organisation a activé des règles de rétention de données ou de conformité incompatibles avec Remote Control ; il faudra alors contacter le support Anthropic.

### 3.3 Mode serveur ou mode interactif : comment choisir ?

- **Mode serveur pour les tâches de longue durée** : le processus `claude remote-control` tourne de manière autonome et plus stable ; combiné à `--spawn worktree`, il évite les conflits de fichiers lors d'un travail collaboratif
- **Mode interactif pour piloter en local et à distance** : `claude --rc` permet d'alterner librement entre saisie locale et contrôle à distance, mais le terminal doit rester ouvert

Deux limites pratiques à garder en tête : fermer le terminal met immédiatement fin à la session, et une coupure réseau dépassant environ 10 minutes entraîne l'expiration de la session.

---

## 4. Questions fréquentes

**Q : Remote Control prend-il en charge l'authentification par clé API ?**

R : Non. Il faut impérativement se connecter avec un compte `claude.ai` (OAuth). Si la variable d'environnement `ANTHROPIC_API_KEY` est définie, commencez par la supprimer.

**Q : Peut-on ouvrir plusieurs sessions distantes en même temps ?**

R : En mode interactif, chaque instance de Claude Code ne prend en charge qu'une seule session distante. Pour gérer plusieurs sessions concurrentes, utilisez le mode serveur avec l'option `--spawn`.

**Q : La session se coupe-t-elle si l'ordinateur passe en veille ?**

R : Elle se reconnecte automatiquement au réveil de la machine. Toutefois, si l'interruption réseau dure plus d'environ 10 minutes, la session expire et se ferme ; il faut alors la relancer.

**Q : Quelle est la différence entre Remote Control et Dispatch ?**

R : Dispatch sert à envoyer un message depuis le téléphone pour déclencher une nouvelle tâche, alors que Remote Control permet de piloter directement une session déjà en cours. En résumé : Dispatch revient à « déléguer une tâche », tandis que Remote Control correspond à « prendre les commandes à distance ».

---

## 5. Choisir la bonne approche

Claude Code offre plusieurs moyens de continuer à travailler lorsque vous quittez votre terminal ; choisissez celui qui correspond à votre besoin :

| Approche | Déclenchement | Lieu d'exécution de Claude | Complexité de mise en place | Cas d'usage idéal |
|----------|---------------|----------------------------|-----------------------------|-------------------|
| **Dispatch** | Envoi d'une instruction depuis l'application mobile Claude | Votre ordinateur (Desktop) | Appairage de l'app mobile et de Desktop | Déléguer une tâche en votre absence ; configuration la plus simple |
| **Remote Control** | Pilotage d'une session active depuis `claude.ai/code` ou l'application mobile Claude | Votre ordinateur (CLI ou VS Code) | Lancer `claude remote-control` | Reprendre depuis un autre appareil un travail déjà en cours |
| **Channels** | Envoi d'événements depuis une messagerie (Telegram, Discord, etc.) ou votre propre serveur | Votre ordinateur (CLI) | Installer un plugin channel ou en développer un | Réagir à des événements externes comme un échec CI ou un message de chat |
| **Slack** | Mention `@Claude` dans un canal d'équipe | Cloud d'Anthropic | Installer l'application Slack et activer Claude Code sur le Web | Créer des PR et effectuer des revues de code depuis le chat d'équipe |
| **Scheduled tasks** | Planification horaire | CLI, Desktop ou cloud | Choisir la fréquence | Automatisations récurrentes comme une revue de code quotidienne |

**Guide de choix rapide** :
- Poursuivre depuis le téléphone la session en cours → Remote Control
- Lancer une nouvelle tâche à distance en votre absence → Dispatch
- Réagir à des événements externes (ex. échec CI) → Channels
- Travailler directement depuis Slack → Intégration Slack
- Exécuter des tâches à heure fixe → Scheduled tasks

---

## 6. Résumé

Remote Control vous permet de « télécommander » depuis votre téléphone ou votre navigateur une session Claude Code locale, qui continue de s'exécuter sur votre machine en conservant intact votre système de fichiers, votre configuration MCP et les paramètres de votre projet. Privilégiez le mode serveur pour les tâches longue durée, et le mode interactif lorsque vous alternez entre clavier local et pilotage à distance.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Claude Code sur le Web](/fr/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/)
- Article suivant : [Lecture approfondie de la doc officielle : Claude Code et GitHub Actions](/fr/2026/03/09/ai-tools/official-docs/github-actions/)

---

*Article basé sur la lecture approfondie de [Poursuivre une session locale depuis n'importe quel appareil avec Remote Control](https://code.claude.com/docs/fr/remote-control)*

*Dernière mise à jour : 2026-03-31*
