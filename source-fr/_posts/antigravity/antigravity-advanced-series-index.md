---
title: "Google Antigravity (AGY) · Ingénierie en pratique — Sommaire"
date: 2026-11-28 17:20:00
updated: 2026-12-09 13:30:00
tags:
  - Antigravity
  - Gemini
  - Ingénierie
categories:
  - Guide Pratique Antigravity
series: antigravity-advanced
series_index: 0
sticky: 40
description: "Sommaire de la série d'ingénierie Google Antigravity (AGY) en conditions réelles : lanceur agyr et isolation de session, titres 6 couleurs et notifications hors focus, proxy MCP à chargement différé et groupes d'onglets Chrome, verrou d'exclusion mutuelle du bureau physique, porte de contrôle ultra-rapide par projet, architecture en 3 plugins et activation à la demande multi-machines."
cover: /img/antigravity/adv-series-cover.webp
---

L'autre série, [Guide Pratique Google Antigravity (AGY)](/fr/2026/11/28/antigravity/antigravity-series-index/), couvre les fonctionnalités officielles et les usages fondamentaux. Mais dès qu'on utilise la CLI `agy` au quotidien pendant quelques semaines dans un environnement multi-dépôts, en développement distant via SSH et sur plusieurs panneaux de terminal, la configuration par défaut laisse rapidement apparaître toute une série de frictions concrètes :

- devoir repasser par une authentification OOB à chaque connexion SSH sur la machine de développement ;
- basculer entre plusieurs dépôts et reprendre par erreur la session du répertoire voisin ;
- voir Chrome et des conteneurs Docker se lancer en arrière-plan à chaque nouvelle session dès que Chrome DevTools et Jira MCP sont configurés ;
- travailler avec trois ou quatre panneaux Terminator ouverts en parallèle, basculer sur le navigateur pour consulter une documentation, et ne plus savoir quelle fenêtre est bloquée sur `ask_question` en attente d'une décision ;
- faire cohabiter Cursor, Codex, Claude Code et AGY au sein d'un même dépôt d'équipe tout en isolant leurs configurations et en réutilisant un socle commun de scripts garde-fous.

Cette série `antigravity-advanced` ne réécrit pas le manuel officiel : elle documente les scripts, configurations, arbitrages d'architecture et pièges rencontrés sur ma propre machine et sur des projets réels pour résoudre chacun de ces problèmes.

<!-- more -->

---

## Boîte à outils open source associée

Si vous préférez installer les scripts directement plutôt que de les copier article par article, les composants clés des volets #1, #2 et #5 (lanceur `agyr`, sélecteur de session par dépôt, proxy MCP Chrome à chargement différé avec isolation des onglets, verrou d'exclusion mutuelle du bureau physique et barre d'état terminal 6 couleurs) sont regroupés dans **[`hippo0913/agy-multi-session-kit`](https://github.com/hippo0913/agy-multi-session-kit)** (licence MIT, bibliothèque standard Python 3 + Zsh/Bash, zéro dépendance externe, avec script d'installation par liens symboliques et tests automatisés) :

```bash
git clone https://github.com/hippo0913/agy-multi-session-kit.git
cd agy-multi-session-kit
./install.sh --dry-run   # Prévisualise les liens symboliques sans jamais écraser vos fichiers existants
./install.sh
```

---

## Feuille de route de la série

La série est découpée en 6 dossiers thématiques, chacun accompagné de scripts anonymisés prêts à l'emploi et d'un retour post-mortem :

{% mermaid %}
flowchart LR
    P1["#1 Lanceur et alertes<br/>agyr / agy-pick"] --> P2["#2 Proxy MCP et onglets<br/>stdio proxy / MV3"]
    P2 --> P3["#3 Isolation et plugins RO<br/>Hook AST / K3s MCP"]
    P3 --> P4["#4 Sauvegarde et init<br/>sync.py / init.sh"]
    P4 --> P5["#5 Chrome multi-sessions<br/>targetId / mutex / 🟠"]
    P5 --> P6["#6 Porte Stop et 3 plugins<br/>Stop Hook / strip_keys"]
{% endmermaid %}

---

## Sommaire des articles

| # | Article | Problèmes concrets résolus | Statut |
| :-: | :--- | :--- | :-: |
| 01 | [Améliorer l'expérience de lancement d'`agy` : lanceur `agyr`, isolation de session par répertoire et notifications 5 couleurs](/fr/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/) | Réutilisation du Keyring local en SSH, protection contre la reprise accidentelle d'une session d'un autre dépôt, dérivation automatique du Project sans codage en dur, contrôle à distance supervisé par `systemd`, barre de titre 5 couleurs et notifications bureau hors focus, barre d'état double ligne `agy-powerline` | ✅ Publié |
| 02 | [Proxy MCP à chargement différé et groupes d'onglets Chrome par session : lancement à la demande du navigateur, des conteneurs et regroupement automatique](/fr/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) | Élimination du gaspillage de ressources (« un Chrome et un conteneur Jira lancés à chaque session ») ; appel à `GetConversation` + extension MV3 maison pour classer automatiquement les onglets selon le titre de session AGY | ✅ Publié |
| 03 | [Isolation projet `.agent/`, Hooks double protocole et plugins DB/Redis en lecture seule](/fr/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) | Découplage multi-outils par répertoire, interception statique AST/heredoc anti-contournement, `--protocol agy` pour mutualiser les scripts garde-fous du dépôt, masquage des identifiants sur des plugins PostgreSQL/Redis locaux sur K3s en lecture seule | ✅ Publié |
| 04 | [Sauvegarde de l'environnement AGY local, adaptation multiplateforme et initialisation en une commande](/fr/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/) | Réduction d'un répertoire de 1,4 Go à une sauvegarde par liste blanche de 1,1 Mo, fusion multi-machines via `__HOME__`/`__NODE__` et `strip_keys`, porte de contrôle anti-fuite de secrets, portage des scripts vers macOS/Windows, ID fixe d'extension Chrome et bootstrap `init.sh` | ✅ Publié |
| 05 | [Piloter Chrome en parallèle sur plusieurs sessions sans conflits : appartenance des onglets, verrou d'exclusion mutuelle du bureau et 6e couleur d'état](/fr/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) | Contournement du piège des `pageId` locaux grâce au `targetId` CDP + verrou fichier dans un proxy bidirectionnel bloquant tout vol de focus ou d'onglet ; bail d'exclusion mutuelle sur les entrées clavier/souris physiques par analyse lexicale ; ajout de la 6e couleur `🟠` avec fenêtre de maintien anti-scintillement de 15 s | ✅ Publié |
| 06 | [De la configuration mono-poste à l'ingénierie multi-hôtes : porte de contrôle ultra-rapide, découpage en 3 plugins et activation à la demande](/fr/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) | Porte de contrôle incrémentale `Stop` en `<1s` + `transcriptPath` pour éliminer les boucles infinies et les faux positifs en lecture seule ; sondage des espaces de noms MCP puis découpage en 3 plugins natifs ; `disable` persistant sur hôtes cloud via `strip_keys` ; évaluation pragmatique d'`agy-usage` et du Sidecar lecture seule | ✅ Publié |

---

## Lectures recommandées avant de commencer

Si vous découvrez tout juste la CLI `agy`, il est préférable de lire d'abord les deux premiers volets de la série principale :

- [Prendre en main Google Antigravity (AGY) : quatre points d'entrée, structure des répertoires et mécanismes clés](/fr/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)
- [Workflow quotidien avec la CLI `agy` et commandes les plus fréquentes](/fr/2026/11/28/antigravity/02-agy-cli-daily-workflow/)

👉 Volet n° 1 : [Améliorer l'expérience de lancement d'`agy` : lanceur `agyr`, isolation de session par répertoire et notifications 5 couleurs](/fr/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)

---

*Historique des mises à jour : 2026-12-09 ajout du lien vers le dépôt open source associé `hippo0913/agy-multi-session-kit` ; 2026-12-01 ajout du volet #6 (porte de contrôle qualité ultra-rapide par projet, découpage en 3 plugins, activation à la demande multi-hôtes et évaluation mesurée des composants d'arrière-plan) ; 2026-11-30 ajout du volet #5 (isolation des onglets Chrome multi-sessions, exclusion mutuelle des entrées bureau et 6e couleur d'état) ; 2026-11-28 publication du sommaire et des 4 premiers volets (#1 lanceur et notifications, #2 proxy MCP à chargement différé et groupes d'onglets, #3 garde-fous projet et plugins lecture seule, #4 sauvegarde locale et initialisation multiplateforme).*
