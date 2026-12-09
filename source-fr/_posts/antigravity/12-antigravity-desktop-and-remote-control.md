---
title: "Google Antigravity 2.0 Desktop et agy Remote Control"
date: 2026-11-28 19:30:00
updated: 2026-11-28 19:30:00
tags:
  - Antigravity
  - Gemini
  - MCP et intégration d'outils
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 12
description: "Google Antigravity 2.0 Desktop et agy remote-control : permissions par projet, contrôle distant chiffré sans VPN et dépannage systemd sous Linux."
cover: /img/antigravity/12-desktop-remote-cover.webp
---

L'**application de bureau Antigravity 2.0** est un poste de travail graphique multi-projets qui partage la configuration `~/.gemini/config/` avec la CLI `agy`. **Remote Control** vous permet, quant à lui, de reprendre la main et d'approuver vos sessions Agent locales depuis un téléphone ou un navigateur distant via un tunnel sortant chiffré Google, sans VPN ni redirection de port.

Si vous avez déjà pris l'habitude de lancer `agy` dans le terminal, deux scénarios finissent vite par mettre un terminal pur en difficulté dès que l'Agent s'intègre au développement multi-dépôts quotidien :

- **Suivre trois ou quatre dépôts en parallèle sur des tâches longues** : pendant que le projet A corrige des tests unitaires, le projet B mène une analyse de refactorisation et le projet C attend le rapport de son audit planifié. Jongler entre une pile de volets tmux pour lire les diffs et cliquer sur les approbations devient vite pénible ;
- **Quitter momentanément son poste alors que des tâches tournent encore en local** : vous descendez prendre un café, vous prenez le métro, ou vous rentrez chez vous le soir en réalisant que le script de migration lancé au bureau attend une validation. Allez-vous vraiment monter un VPN puis ouvrir un bureau à distance juste pour cliquer sur « Autoriser l'exécution » ?

En croisant la documentation officielle d'Antigravity 2.0 avec nos tests réels sous Linux sur `agy v1.5.19`, cet article couvre l'agencement de l'interface de bureau, les 5 surcharges de permissions par projet, les commandes `agy remote-control start/status/stop` ainsi que le dépannage de l'erreur D-Bus `systemd` (pour les autres problèmes courants d'installation, de `/fork` ou d'extensions navigateur, consultez la [FAQ installation et dépannage Antigravity](/fr/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)).

<!-- more -->

![Architecture des modules de l'application de bureau Antigravity 2.0, surcharges par projet et chaîne de connexion Remote Control](/img/antigravity/12-desktop-remote-map.webp)

---

## 1. Avec la CLI `agy`, pourquoi utiliser encore l'application de bureau Antigravity 2.0 ?

Antigravity 2.0 est une application de bureau Electron indépendante de tout IDE. Elle n'a pas été conçue comme un simple habillage graphique de la CLI, mais comme un poste de pilotage réunissant **l'orchestration de sessions multi-projets, l'approbation visuelle des permissions, la planification des tâches, la gestion des extensions personnalisées, le panneau latéral MCP Apps et les entrées multimodales**.

Il ne s'agit pas de choisir entre la CLI `agy` et l'application de bureau : ce sont deux interfaces différentes adossées au même socle de configuration :

- **Configuration personnalisée intégralement partagée** : les deux lisent le même répertoire `~/.gemini/config/` (`AGENTS.md`, Rules, Skills, Plugins, serveurs MCP et Sidecars). Tout ce que vous configurez pour la CLI prend immédiatement effet dans l'application de bureau ;
- **Répertoires d'artefacts et de traces de session séparés** : chacun écrit dans son propre espace d'exécution — `~/.gemini/antigravity-cli/` pour la CLI `agy` et `~/.gemini/antigravity/` pour l'application de bureau — sans jamais se marcher sur les pieds.

À l'usage, voici la répartition des tâches la plus confortable :

| Scénario d'usage | Privilégier `agy` CLI | Privilégier Antigravity 2.0 Desktop | Raison principale |
| :--- | :--- | :--- | :--- |
| Développement rapide et modifications fréquentes sur un seul dépôt | Recommandé | Possible | Zéro changement de fenêtre, intégration directe avec `git`, `pytest` et les pipelines shell |
| Serveur Linux headless / développement distant via SSH | Indispensable | Non applicable | Aucun environnement graphique sur le serveur ; tout repose sur la CLI et le démon résident |
| Sessions parallèles multi-projets et validations centralisées | Peu pratique | Recommandé | Bascule en un clic via la liste Projects à gauche et notifications pour ne manquer aucune approbation |
| Envoi de captures d'écran, revue d'UI ou de vues MCP Apps | Malcommode | Recommandé | Glisser-déposer ou collage direct d'images et fichiers, rendu temps réel dans le panneau auxiliaire |
| Gestion des tâches Cron et des politiques de permissions | Édition JSON | Recommandé | Scheduled Tasks, panneau Skills et surcharges par projet entièrement visuels |

Mon habitude personnelle est désormais bien arrêtée : pour coder dans le dépôt courant, effectuer de petites retouches ou chaîner des commandes shell, je reste dans le terminal avec `agy` ; dès qu'il s'agit de mener plusieurs dépôts de front, de déposer des captures d'erreur ou des maquettes, ou encore de configurer des audits planifiés et Remote Control, j'ouvre directement l'application de bureau.

---

## 2. Anatomie d'Antigravity 2.0 : barre latérale, zone de conversation et panneau auxiliaire

L'interface de bureau reste volontairement sobre : pas de dizaines de barres d'outils façon IDE classique, mais trois zones principales : la barre de navigation à gauche, la zone de conversation au centre et le panneau auxiliaire à droite.

### 1. Les 5 modules de la barre latérale gauche (Left-hand Sidebar)

La barre latérale rassemble les points d'entrée globaux et la gestion des ressources en 5 sections fixes :

| Module | Rôle principal | Capacité sous-jacente |
| :--- | :--- | :--- |
| New Conversation | Démarrer une nouvelle session Agent en un clic | Se lie à l'espace de travail sélectionné et au modèle par défaut |
| Projects | Gérer et basculer entre plusieurs dépôts et espaces de travail locaux | Chaque projet dispose de ses propres surcharges de permissions |
| Scheduled Tasks | Créer, superviser et déclencher manuellement des tâches périodiques ou ponctuelles | Pilotage des tâches Cron, des minuteurs et des automatisations Sidecar |
| Skills & Customizations | Parcourir et activer/désactiver visuellement Skills, Rules, Plugins et serveurs MCP | Correspond à la vue de configuration intégrée `customization://<dir>` |
| Settings | Configurer les préférences globales, modèles, sandbox, politiques d'approbation et Remote Control | Prend en charge les règles globales par défaut et les surcharges fines par projet |

Par rapport à la CLI pure, le panneau **Skills & Customizations** rend le diagnostic (« cette règle ou ce plugin a-t-il bien été chargé ? ») beaucoup plus immédiat, sans devoir fouiller les fichiers JSON et Markdown à la main.

### 2. Les 3 interactions les plus utilisées dans la zone de conversation (Chat Canvas)

La zone centrale affiche la conversation, la validation des plans et le suivi d'exécution, avec trois raccourcis de saisie au quotidien :

- **Menu de commandes slash `/`** : taper `/` ouvre la liste des workflows intégrés et des commandes personnalisées accompagnées d'une courte description. Plus besoin de mémoriser l'orthographe exacte de `/plan`, `/grill-me`, `/boost` ou `/schedule` : il suffit de sélectionner la commande pour lancer le workflow ou le Subagent dédié ;
- **Références de contexte `@`** : taper `@` ouvre le sélecteur de contexte pour attacher précisément cinq types de ressources — fichiers et répertoires locaux, conversations passées, sortie de la session terminal courante, fichier Rule spécifique (notamment les règles manuelles `trigger: manual`), et serveur ou outil MCP ciblé ;
- **Glisser-déposer et collage de médias (Media Uploads)** : faites glisser une capture d'erreur, une maquette, un fichier log ou un PDF dans le champ de saisie, ou collez directement une capture avec `Ctrl+V` pour l'injecter comme contexte multimodal du tour courant.

### 3. Le panneau auxiliaire (Side Pane / Aux Pane)

Le panneau auxiliaire à droite est l'autre grand facteur de confort par rapport au terminal. Comme nous l'avons vu à l'article 8 avec `aux_pane` pour MCP Apps, les formulaires interactifs rendus par les outils MCP, les aperçus d'architecture, les graphiques, les artefacts générés et les aperçus de fichiers de code s'ancrent directement sur la droite.

Votre workflow devient alors parfaitement fluide : « envoyer des instructions et suivre les étapes à gauche, tout en inspectant les rendus ou les diffs de code à droite ». Vous n'avez plus besoin de faire des allers-retours incessants entre le terminal et des onglets de navigateur externes.

---

## 3. Paramètres globaux vs surcharges par projet (Project-Level Override)

Le panneau **Settings** organise les permissions et paramètres d'exécution sur deux niveaux : **des réglages globaux comme filet de sécurité, et des surcharges par projet adaptées à chaque dépôt**. Dès qu'un projet définit ses propres surcharges, toutes les sessions ouvertes dans ce projet appliquent prioritairement ces règles.

### 1. Vue d'ensemble des 11 contrôles globaux

Selon la spécification officielle d'Antigravity 2.0, les paramètres globaux regroupent 11 réglages clés :

| Groupe | Paramètre | Options clés et rôle |
| :--- | :--- | :--- |
| Modèle et exécution | Model Selection | Choisir le modèle Gemini par défaut (par ex. Gemini Flash, Gemini Pro, Gemini Next) |
| Modèle et exécution | Tool Execution Policy | Politique d'approbation des commandes terminal, 4 niveaux : `always-proceed`, `request-review`, `strict`, `proceed-in-sandbox` |
| Isolation et frontières | Terminal Sandbox | Exécuter ou non les commandes terminal de l'Agent dans une sandbox restreinte |
| Isolation et frontières | Non-Workspace File Access | Autoriser ou non la lecture/écriture hors racine de l'espace de travail (`allow` / `ask` / `deny`) |
| Isolation et frontières | Internet Access Policy | Autoriser ou non les requêtes réseau sortantes de l'Agent (`allow` / `ask` / `deny`) |
| Règles granulaires | Permission Grants | Autorisations ou refus globaux sur des chemins de fichiers, commandes et URL spécifiques |
| Règles granulaires | Command Allowlist / Denylist | Listes blanche et noire de commandes terminal toujours autorisées ou toujours bloquées |
| Règles granulaires | Browser Allowlist | Restreindre les domaines autorisés pour les outils d'automatisation navigateur |
| Expérience et arrière-plan | Notifications | Déclencher des notifications système en fin de tâche ou lors d'une attente d'approbation |
| Expérience et arrière-plan | Appearance | Thème clair/sombre et largeur de la zone de conversation |
| Expérience et arrière-plan | App Settings | Inclut le maintien en éveil (`Keep computer awake`), l'exécution en arrière-plan (`Run in background`) et la vérification automatique des mises à jour |

{% note info %}
**Comment choisir parmi les 4 niveaux de Tool Execution Policy** : pour le développement local quotidien, le meilleur compromis reste `proceed-in-sandbox` — les lectures/écritures courantes, compilations et tests unitaires dans la sandbox s'exécutent automatiquement sans casser votre rythme ; dès qu'une action doit sortir de la sandbox (accès réseau, fichier hors espace de travail, commande sensible), une demande de confirmation s'affiche.
{% endnote %}

### 2. Les 5 paramètres surchargeables au niveau projet

Pour éviter qu'un assouplissement accordé à un dépôt personnel d'expérimentation ne s'applique par accident au dépôt de production de l'entreprise, Antigravity 2.0 permet de surcharger indépendamment 5 paramètres de sécurité essentiels par projet (prioritaires sur le global) :

1. **File Access Policy** : surcharge la politique globale d'accès aux fichiers hors espace de travail ;
2. **Internet Access Policy** : surcharge la politique globale d'accès à Internet ;
3. **Sandbox Mode** : active ou désactive la sandbox terminal projet par projet ;
4. **Auto-Execution Policy** : surcharge le niveau global de `Tool Execution Policy` ;
5. **Permission Grants** : liste dédiée d'autorisations et de refus s'appliquant uniquement à l'espace de travail courant.

Voici un exemple concret de stratégie à deux niveaux. En supposant une configuration globale par défaut sur `request-review` + sandbox activée, deux dépôts typiques peuvent être personnalisés ainsi :

| Type de projet | Sandbox et politique d'exécution | Fichiers et réseau | Permission Grants complémentaires |
| :--- | :--- | :--- | :--- |
| Expérimentation personnelle / dépôt de blog | Sandbox active, `proceed-in-sandbox` | Hors espace `ask` / Réseau `allow` | Autoriser les commandes usuelles comme `npm run build`, `pytest` |
| Dépôt critique de production | Sandbox forcée, `strict` | Hors espace `deny` / Réseau `deny` | Refuser explicitement la lecture de `.env*`, `~/.ssh` et des scripts de déploiement |

Une fois ces garde-fous verrouillés au niveau projet, l'approbation à distance via Remote Control devient réellement sereine. Même en validant une étape depuis l'écran d'un smartphone, vous avez la certitude que l'Agent ne pourra ni lire de fichiers sensibles hors du dépôt, ni émettre de requête réseau non autorisée.

---

## 4. Remote Control : prendre le contrôle de votre Agent local loin de votre bureau

Lorsqu'ils entendent parler de piloter un Coding Agent à distance, beaucoup de développeurs pensent d'abord à une sandbox cloud (pousser le dépôt vers un conteneur distant, réinstaller les dépendances, reconfigurer les variables d'environnement). **Le principe de Remote Control est radicalement différent.**

Il ne déplace jamais votre code dans le cloud pour reconstruire un environnement : il établit la connexion via un **tunnel relais chiffré authentifié par votre compte Google**. Il vous suffit d'ouvrir `antigravity.google.com` depuis le navigateur de votre téléphone ou d'un autre ordinateur pour consulter, piloter et approuver directement **la véritable session Antigravity qui tourne sur votre poste de travail ou votre serveur de développement**.

La chaîne de connexion complète se présente ainsi :

{% mermaid %}
flowchart LR
    M["Mobile / Navigateur<br/>antigravity.google.com"] <-->|"OAuth + tunnel chiffré"| R["Relais chiffré Google<br/>Sans VPN ni port"]
    R <-->|"Connexion sortante"| H["Hôte local<br/>App 2.0 / cli-daemon"]
    H --> F["Code local et branches Git"]
    H --> E[".env et cache local"]
    H --> I["Intranet / bases internes"]
    H --> P["Ports 127.0.0.1"]
{% endmermaid %}

Comme l'exécution reste intégralement sur votre machine hôte, cette approche offre trois avantages qu'un conteneur cloud peine à égaler :

- **Aucun coût de synchronisation d'environnement** : vos modifications en cours pas encore commitées, votre fichier `.env` local, vos caches de compilation, vos accès aux bases intranet et dépôts d'artefacts privés sont déjà sur place ;
- **Zéro configuration réseau complexe** : l'hôte ouvre lui-même un tunnel sortant chiffré — inutile de demander un accès VPN d'entreprise ou de configurer une redirection de port routeur, Tailscale ou Frp ;
- **Continuité totale du débogage local** : si l'Agent lance un serveur de test sur `127.0.0.1` pour vérifier son correctif, vous retrouvez exactement le même contexte et la même conversation en revenant devant votre poste.

Il existe deux voies pour activer Remote Control : l'interrupteur graphique de l'application de bureau, ou le démon CLI `agy` très pratique sur Linux et serveurs distants.

### Voie A : activation en un clic dans l'application de bureau Antigravity 2.0

Si vous utilisez Antigravity 2.0 sur macOS, Windows ou Linux avec environnement graphique :

1. Ouvrez **Settings → Application** (App Settings) dans la barre gauche, puis activez **Remote Control** ;
2. Sur la même page, cochez impérativement **Prevent Sleep** (Keep computer awake, empêcher la mise en veille) et **Run in background** (exécution en arrière-plan), afin que la machine ne s'endorme pas une fois l'écran verrouillé ou le capot fermé ;
3. Activez **Notifications** pour être prévenu immédiatement dès qu'une tâche longue se termine ou s'arrête sur une approbation de commande.

Une fois ces options cochées, connectez-vous avec le même compte Google sur `antigravity.google.com` depuis votre téléphone ou un autre PC : votre machine apparaît dans la liste des instances. Cliquez dessus pour continuer à envoyer des messages, suivre le flux en temps réel ou cliquer sur Approve / Deny.

### Voie B : tests réels du démon CLI `agy v1.5.19` sous Linux

Sur une machine de développement Linux sans interface graphique ou un serveur cloud distant, `agy remote-control` permet d'enregistrer directement un démon utilisateur géré par le système.

![Test local des commandes du démon agy remote-control et dépannage systemd sous Linux](/img/antigravity/12-remote-daemon-demo.webp)

Voici les trois sous-commandes et options vérifiées en local sur `agy v1.5.19` :

```bash
# Afficher l'aperçu des sous-commandes
agy remote-control --help
# Available subcommands:
#   start    Register and start the remote-control daemon
#   status   Show the daemon's status
#   stop     Stop the daemon and unregister it

# Enregistrer et démarrer le démon (il est recommandé de toujours passer --name pour distinguer facilement plusieurs machines)
agy remote-control start --name office-linux-box

# Actif uniquement pour la session de connexion courante, s'arrête à la déconnexion (utile pour une machine prêtée ou un test court)
agy remote-control start --name temp-dev-box --session

# Consulter le statut du démon et le nom de l'instance
agy remote-control status

# Arrêter et désenregistrer le démon
agy remote-control stop
```

Deux options importantes à retenir :

- `--name <instance-name>` : définit le nom d'instance affiché sur l'interface web Remote Control (par exemple `office-linux-box`, `home-mac`). Sans cette option, le démon génère un nom par défaut au premier démarrage, ce qui prête vite à confusion dès que vous gérez plusieurs postes ;
- **Persistance au démarrage vs session temporaire** : sans `--session`, `start` enregistre le démon comme service permanent démarrant avec le système ; avec `--session`, le service reste lié à la session de connexion courante et s'arrête dès la déconnexion.

#### Erreur réelle et dépannage en environnement Linux headless / SSH

Si vous lancez `agy remote-control status` depuis un shell non-login, une session SSH minimale, un conteneur ou un terminal en sandbox sous Linux, vous tomberez facilement sur cette erreur (sortie exacte relevée en local) :

```text
$ agy remote-control status
Daemon status: Failed to connect to bus: $DBUS_SESSION_BUS_ADDRESS and $XDG_RUNTIME_DIR not defined (consider using --machine=<user>@.host --user to connect to bus of other user)
Check logs with: journalctl --user -u antigravity-cli-daemon.service -n 50
Instance name: not assigned yet; the daemon generates one on its first start.
```

Le message dévoile d'emblée l'architecture interne : sous Linux, `agy remote-control` s'appuie sur le **service utilisateur systemd** `antigravity-cli-daemon.service`, qui requiert le bus de session D-Bus de l'utilisateur courant ainsi que `XDG_RUNTIME_DIR`.

Pour faire tourner ce démon de manière fiable sur un serveur Linux, suivez ces trois étapes :

```bash
# 1. Compléter les variables d'environnement systemd / D-Bus de l'utilisateur courant (fréquent en SSH minimal ou après su)
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export DBUS_SESSION_BUS_ADDRESS="unix:path=${XDG_RUNTIME_DIR}/bus"

# 2. Activer systemd linger pour éviter que le démon utilisateur ne soit arrêté automatiquement à la fermeture du SSH
loginctl enable-linger "$USER"

# 3. Démarrer le démon et vérifier les journaux systemd
agy remote-control start --name office-linux-box
agy remote-control status
journalctl --user -u antigravity-cli-daemon.service -n 50
```

{% note warning %}
Dans un conteneur Docker minimal ou un ancien environnement WSL1 sans `systemd` (où le PID 1 n'est pas `systemd`), le bus utilisateur systemd n'existe tout simplement pas et ne peut pas héberger `antigravity-cli-daemon.service`. Activez d'abord `systemd=true` sous WSL2 ou lancez le démon directement sur la machine hôte.
{% endnote %}

{% note info %}
**Pour aller plus loin** : si vous travaillez principalement avec plusieurs fenêtres `agy` CLI sous Linux et souhaitez combiner l'hébergement permanent de `antigravity-cli-daemon.service`, la réutilisation du Keyring bureau via SSH et les notifications/voyants d'état multi-sessions, consultez [Ingénierie #1 : lanceur `agyr`, isolation par projet et notifications d'état multi-sessions](/fr/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/).
{% endnote %}

---

## 5. Nettoyage du disque local après des sessions longues et à distance

Une fois l'application de bureau et Remote Control bien pris en main, le nombre de sessions ouvertes augmente rapidement. Entre les audits planifiés quotidiens et les diagnostics rapides lancés à distance, les traces d'historique et les journaux d'outils finissent au bout de quelques semaines par occuper un espace non négligeable sur le disque local.

`agy` embarque la sous-commande `conversations` dédiée à ce ménage ; un petit nettoyage toutes les une à deux semaines suffit :

```bash
# Lister les sessions enregistrées localement par taille décroissante (20 premières par défaut, --limit 0 pour tout voir)
agy conversations list --sort size --limit 10

# Simuler d'abord avec --dry-run : prévisualiser le nettoyage des sessions de plus de 30 jours en conservant les 10 plus récentes
agy conversations clean --older-than 30d --keep-recent 10 --dry-run

# Exécuter le nettoyage après vérification (filtrage par taille également possible, ex. --min-size 50MB)
agy conversations clean --older-than 30d --keep-recent 10 --yes
```

Si vous écrivez des scripts d'automatisation ou des Sidecars, sachez qu'au-delà du nettoyage CLI, l'Antigravity Language Server en cours d'exécution expose également `ConversationService` via Connect HTTP+JSON en local (prenant en charge `CreateConversation`, `ListConversations`, `UpdateConversation` pour l'archivage ou la mise en favori), très pratique pour automatiser l'archivage par lots.

---

## 6. Les 5 pièges les plus fréquents avec le bureau et Remote Control

D'après nos essais et les incidents les plus courants sur le terrain, voici les 5 pièges à vérifier avant de compter sur l'accès à distance — cette check-list évite à elle seule neuf problèmes sur dix :

1. **Oublier d'activer Prevent Sleep et perdre la connexion dès qu'on quitte le poste**
   C'est le piège numéro un sur ordinateur portable. Remote Control dépend d'un tunnel sortant maintenu par l'hôte : dès que le capot se ferme, que l'écran passe en veille ou que la gestion d'énergie suspend le système, l'instance passe immédiatement hors ligne sur le web. Pensez à activer le maintien en éveil et l'exécution en arrière-plan dans **Settings → App Settings**, tout en vérifiant la politique de veille du système d'exploitation à la fermeture du capot.
2. **Démarrer le démon par SSH sur Linux puis fermer le terminal sans activer linger**
   De nombreuses distributions Linux arrêtent automatiquement l'instance `systemd --user` d'un utilisateur dès que sa dernière session de connexion se termine. Si vous exécutez `agy remote-control start` en SSH sans avoir lancé `loginctl enable-linger $USER`, `antigravity-cli-daemon.service` est tué quelques secondes après la fermeture du terminal — et impossible de vous y reconnecter depuis votre téléphone.
3. **Se connecter avec le mauvais compte Google sur mobile ou navigateur externe**
   La découverte des machines dans Remote Control repose entièrement sur l'identité du compte Google. Si votre poste de travail utilise un compte professionnel mais que votre smartphone ouvre par défaut votre Gmail personnel, la liste affichée sur `antigravity.google.com` restera vide. En cas de machine introuvable, vérifiez d'abord que l'adresse e-mail en haut à droite est strictement identique des deux côtés.
4. **Omettre `--name` avec plusieurs machines et confondre les instances sur le web**
   Si vous alternez entre un poste fixe Linux au bureau, un Mac personnel et une machine de test, les noms générés par défaut au premier démarrage ne permettent pas d'identifier la bonne machine au premier coup d'œil. Adoptez une convention uniforme de type `lieu-os-rôle` (comme `office-linux-dev` ou `home-mac-m3`) pour éviter d'envoyer une commande de débogage sur le mauvais hôte.
5. **Approuver des commandes à distance sans avoir verrouillé les politiques par projet**
   Relire un diff de commande sur le petit écran d'un smartphone est bien moins confortable que sur un grand moniteur, et un clic trop rapide sur « Autoriser » est vite arrivé. Avant de vous éloigner de votre bureau, durcissez systématiquement les **Project-Level Settings** de vos dépôts sensibles : sandbox obligatoire, accès aux fichiers hors espace de travail et accès Internet sur `deny`, et chemins critiques ajoutés à la liste de refus. Avec des garde-fous soudés en amont, la validation sur mobile reste parfaitement sûre.

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article précédent : [Sidecars et tâches planifiées : `/schedule`, `/automation` et `sidecar.json`](/fr/2026/11/28/antigravity/11-sidecars-schedule-and-automations/)
- Article suivant : [Antigravity IDE, extensions pour éditeurs majeurs et automatisation navigateur](/fr/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
