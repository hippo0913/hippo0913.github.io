---
title: À propos
date: 2026-03-11 13:27:23
updated: 2026-12-03 13:45:00
---

## À propos de moi

Je suis un ingénieur logiciel axé Linux qui vit dans le terminal, aime affûter ses outils de développement au quotidien et documente chaque écueil réel ainsi que la solution qui fonctionne concrètement.

Mon environnement quotidien repose sur **Ubuntu / Zsh / Vim + Go / Python / K3s**, avec **Google Antigravity (`agy` CLI)** et **Claude Code** comme principaux agents de développement IA. Plutôt que de m'arrêter à « comment écrire un bon prompt », je me concentre sur **la manière d'orchestrer et de fiabiliser plusieurs agents IA dans de vrais dépôts métier et environnements de bureau** grâce aux Rules, Skills, Hooks, MCP, à l'isolation sandbox et à des scripts de supervision légers.

## À propos de ce blog

Ce blog rassemble des retours d'ingénierie de première main sur les outils de développement : pièges rencontrés, mécanismes sous-jacents décortiqués, petits scripts maison et workflows éprouvés sur le terrain. Chaque article s'efforce d'être **reproductible, vérifié sur machine réelle et transparent sur ses compromis**.

Les publications s'articulent autour de trois axes principaux :

- **Google Antigravity (AGY)** : vue d'ensemble de l'architecture, pratique CLI, isolation multi-session, proxy MCP à chargement différé et extensions personnalisées
- **Claude Code & Ingénierie IA** : lecture approfondie de la documentation officielle, conception d'Agent Harness, garde-fous par Hooks et workflows sur projets réels
- **Environnement Linux & outils terminal** : Vim, bureau GNOME et productivité quotidienne dans le terminal

## 5 articles incontournables pour commencer

Si vous découvrez ce blog, voici les 5 articles les plus représentatifs pour démarrer :

1. **[Piloter Chrome en parallèle sur plusieurs sessions sans conflits : appartenance des onglets, verrou d'exclusion mutuelle du bureau et 6e couleur d'état](/fr/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)**  
   Comment éviter que plusieurs sessions `agy` pilotant le navigateur et le bureau ne ferment les onglets des autres ou ne se disputent le focus ? Décryptage du proxy MCP bidirectionnel basé sur le `targetId` CDP, du verrou de bail d'entrée physique et des voyants d'état 6 couleurs dans le terminal.
2. **[Isolation projet .agent/, Hooks double protocole et plugins DB/Redis en lecture seule](/fr/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)**  
   Pour les vrais dépôts d'équipe où cohabitent plusieurs développeurs et outils IA : isolation sans pollution du répertoire, Hooks double protocole contre les contournements `bash -c`/`python -c`, et plugin K3s en lecture seule dont les identifiants n'entrent ni dans Git ni dans `ps aux`.
3. **[Le moteur de super-pouvoirs de Claude Code : comprendre l'Agent Harness en profondeur](/fr/2026/03/31/ai-tools/claude-code-harness-engineering/)**  
   Au-delà des astuces de conversation ponctuelle, une analyse architecturale du Harness qui enveloppe le LLM — et pourquoi il détermine si un agent peut mener à bien plusieurs heures de tâches complexes de façon fiable.
4. **[Mon workflow complet de blogging avec Claude Code : comment je gère plus de 30 articles](/fr/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)**  
   Retour d'expérience sur la chaîne de production de ce propre blog : comment associer Skills, garde-fous Hooks et GitHub Actions pour automatiser rédaction, validation et mise en ligne.
5. **[Prendre en main Google Antigravity (AGY) : quatre points d'entrée, structure des répertoires et mécanismes clés](/fr/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)**  
   La carte panoramique idéale pour débuter avec AGY : comment choisir entre CLI, 2.0, IDE et SDK, comprendre la hiérarchie des configurations et la logique des permissions sandbox, avec un tableau comparatif face à Claude Code.

## Les 4 séries complètes

### [Google Antigravity (AGY) · Ingénierie en pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-advanced-series-index/)

Pas de simple manuel officiel : cette série documente les scripts d'ingénierie, choix de configuration et retours d'expérience pour déployer `agy` CLI au quotidien sur plusieurs dépôts, via SSH, avec des serveurs MCP lourds, du contrôle concurrent multi-session et des sauvegardes inter-machines. 6 articles au total.

### [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)

Centrée sur `agy` CLI, cette série couvre de manière systématique Antigravity 2.0, l'IDE, le SDK Python, les extensions personnalisées et l'orchestration multi-agents, avec schémas d'architecture, diagrammes de flux et démonstrations terminal. Terminée, 15 articles au total.

### [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/)

Projets réels, pièges vécus et méthodes de travail au quotidien. Idéale pour les développeurs déjà familiers avec Claude Code qui souhaitent l'intégrer durablement dans leur flux de développement et gagner en stabilité. Terminée, 10 articles au total.

### [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)

Lecture approfondie de la documentation officielle couplée à la mise en pratique : des commandes de base jusqu'aux Hooks, Skills, Subagents, MCP et à l'Agent Harness. Terminée, 32 articles au total.

## Environnement Linux

- [Guide d'installation et de configuration de vimplus sur Ubuntu](/fr/2026/04/01/linux-tools/vimplus-setup/)
- [Guide de configuration de l'environnement de bureau GNOME sous Ubuntu 22.04](/fr/2026/04/02/linux-tools/gnome-setup/)

## Contact

- GitHub : [@hippo0913](https://github.com/hippo0913)
- Si vous repérez une configuration obsolète, une commande en erreur ou une meilleure approche d'ingénierie, n'hésitez pas à laisser un commentaire sous l'article ou à échanger sur GitHub.
