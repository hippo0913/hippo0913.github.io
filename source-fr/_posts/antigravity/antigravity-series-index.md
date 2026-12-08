---
title: "Google Antigravity (AGY) · Guide pratique — Sommaire"
date: 2026-11-28 16:00:00
updated: 2026-11-28 20:05:00
tags:
  - Antigravity
  - Gemini
  - Workflow et prise en main
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 0
sticky: 30
description: "Sommaire de la série pratique Google Antigravity (AGY) en 15 articles à plat : alignée sur les modules de la documentation officielle avec la CLI agy comme fil conducteur, couvrant modèles et budget de contexte, commandes slash essentielles, personnalisation via Rules/Skills/Hooks/MCP/Plugins, multi-agents et Sidecars, Desktop/IDE/navigateur, sandbox de sécurité et SDK Python."
cover: /img/antigravity/series-cover.webp
---

Voici une série dédiée à **Google Antigravity (AGY)**, entièrement distincte de la série Claude Code publiée précédemment sur ce blog.

Au quotidien, j'utilise principalement la CLI `agy`, complétée par l'application de bureau Antigravity 2.0, l'IDE et le SDK Python. La série adopte une **structure à plat en 15 articles**, alignée point par point sur les 5 grands modules de la documentation officielle (`antigravity.google/docs/`). Chaque article s'appuie sur des sorties réellement mesurées en local, des exemples de configuration et des pièges rencontrés sur le terrain, illustrés autant que possible par des schémas d'architecture, des diagrammes de flux ou de véritables captures de terminal, afin de servir de guide de référence facile à consulter au quotidien.

<!-- more -->

---

## Feuille de route de la série

Les 15 articles se répartissent en 5 phases : on commence par la prise en main, la CLI, les modèles, le contexte et les commandes de workflow intégrées ; puis on détaille les 5 piliers d'extension et de personnalisation ; on poursuit avec l'automatisation multi-agents ainsi que l'intégration multi-supports et navigateur ; enfin, on conclut avec le moteur de permissions, la sandbox et le SDK Python :

{% mermaid %}
flowchart TD
    S0["#0 Sommaire de la série (page actuelle)"] --> S1["#1 Prise en main d'AGY : 4 points d'entrée et répertoires"]
    S1 --> S2["#2 CLI agy : workflow quotidien et commandes clés"]
    S2 --> S3["#3 Choix des modèles, Thinking Levels et contexte"]
    S3 --> S4["#4 Commandes de workflow : /plan /learn /goal /grill-me /boost"]

    subgraph CUSTOM["Personnalisation et écosystème d'extensions"]
        S5["#5 Rules : AGENTS.md / GEMINI.md et budget"]
        S6["#6 Skills : chargement progressif avec SKILL.md"]
        S7["#7 Hooks : interception et réécriture via hooks.json"]
        S8["#8 MCP et MCP Apps"]
        S9["#9 Plugins et partage de configuration en équipe"]
    end

    S4 --> S5
    S5 --> S6
    S6 --> S7
    S7 --> S8
    S8 --> S9

    subgraph AUTO["Multi-agents et automatisation en arrière-plan"]
        S10["#10 Subagents / Swarm / Python Workflows"]
        S11["#11 Sidecars et tâches planifiées /schedule"]
    end

    subgraph SURFACE["Multi-supports et navigateur"]
        S12["#12 Antigravity 2.0 et Remote Control"]
        S13["#13 IDE, extensions d'éditeurs et automatisation navigateur"]
    end

    S9 --> S10
    S10 --> S11
    S1 --> S12
    S12 --> S13

    S11 --> S14["#14 Moteur de permissions, sandbox terminal et gouvernance"]
    S13 --> S14
    S14 --> S15["#15 SDK Python et guide de migration depuis Claude Code"]
{% endmermaid %}

---

## Sommaire des articles

### I. Prise en main et mécanismes clés

| # | Article | Modules officiels alignés et sujets clés | Statut |
| :-: | :--- | :--- | :-: |
| 01 | [Prendre en main Google Antigravity (AGY) : quatre points d'entrée, structure des répertoires et mécanismes clés](/fr/2026/11/28/antigravity/01-antigravity-overview-and-architecture/) | `overview` / `getting-started` : choix entre les quatre formats du produit, workflow `/plan`, structure des répertoires, règles de la sandbox et comparatif avec Claude Code | ✅ Publié |
| 02 | [Workflow quotidien avec la CLI `agy` et commandes les plus fréquentes](/fr/2026/11/28/antigravity/02-agy-cli-daily-workflow/) | `cli/reference` / `cli/best-practices` : authentification et `settings.json`, `@`/`!`, modes et niveaux, mode headless `-p` et JSON Schema | ✅ Publié |
| 03 | [Choix des modèles, Thinking Levels et gestion des tokens de contexte](/fr/2026/11/28/antigravity/03-models-thinking-and-context-budget/) | `models` / `learn/context-and-tokens` : `agy models`, niveaux de réflexion, multi-modèles avec l'Orchestrator, `/context` et `/compact`, chargement différé MCP | ✅ Publié |
| 04 | [Commandes slash de workflow : `/plan`, `/learn`, `/goal`, `/grill-me` et `/boost`](/fr/2026/11/28/antigravity/04-core-workflow-slash-commands/) | `commands/*` / `commands/learn` : frontières de déclenchement des commandes slash à forte valeur ajoutée, capitalisation automatique de Rules et Skills via `/learn`, tâches longues et revues approfondies | ✅ Publié |

### II. Personnalisation et écosystème d'extensions

| # | Article | Modules officiels alignés et sujets clés | Statut |
| :-: | :--- | :--- | :-: |
| 05 | [Rules : découverte hiérarchique d'`AGENTS.md` / `GEMINI.md` et budget de contexte](/fr/2026/11/28/antigravity/05-rules-agents-md-and-budget/) | `rules` : remontée jusqu'à la racine Git, `.agents/rules/`, plafond de 24 Ko par fichier, budget de 20 000 tokens et mécanismes de dégradation, pièges rédactionnels à éviter | ✅ Publié |
| 06 | [Skills : chargement progressif via `SKILL.md` et packs de procédures personnalisés](/fr/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) | `skills` : principe de divulgation progressive, convention de répertoires `SKILL.md` + `scripts/` + `references/`, création d'un Skill projet de zéro | ✅ Publié |
| 07 | [Hooks : interception du cycle de vie et réécriture de paramètres avec `hooks.json`](/fr/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/) | `hooks` : événements du cycle de vie, blocage et réécriture `overwrite` dans `PreToolUse`, hook `Stop` et `continuationActive` contre les boucles infinies | ✅ Publié |
| 08 | [MCP et MCP Apps : intégration d'outils externes et interfaces embarquées `ui://`](/fr/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) | `mcp` + MCP Apps : Stdio / Streamable HTTP, configuration de `mcp_config.json`, chargement différé des outils et vues interactives embarquées `ui://` | ✅ Publié |
| 09 | [Plugins et partage en équipe : `plugin.json`, Marketplace et héritage de configuration](/fr/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/) | `plugins` + `json_configs` : manifeste `plugin.json`, `agy plugin install`, héritage et filtrage avec `skills.json`/`plugins.json` et import externe | ✅ Publié |

### III. Multi-agents et automatisation en arrière-plan

| # | Article | Modules officiels alignés et sujets clés | Statut |
| :-: | :--- | :--- | :-: |
| 10 | [Orchestration multi-agents : Subagents, `/swarm` et Python Workflows](/fr/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/) | `subagents` / `/swarm` / `run_workflow` : arbitrages entre les trois modes d'orchestration, isolation d'espace de travail `inherit`/`branch`/`share`, scripts fan-out en pratique | ✅ Publié |
| 11 | [Sidecars et tâches planifiées : `/schedule`, `/automation` et `sidecar.json`](/fr/2026/11/28/antigravity/11-sidecars-schedule-and-automations/) | `sidecars` / `/schedule` / `/automation` : tâches Cron et minuteurs ponctuels, configuration de services résidents en arrière-plan et gestion du cycle de vie | ✅ Publié |

### IV. Interfaces multi-supports et intégration navigateur

| # | Article | Modules officiels alignés et sujets clés | Statut |
| :-: | :--- | :--- | :-: |
| 12 | [Application de bureau Antigravity 2.0 et Remote Control](/fr/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) | Antigravity App + Remote Control : barre latérale et panneau auxiliaire, gestion de sessions parallèles, prise de contrôle à distance de sessions locales depuis mobile et navigateur | ✅ Publié |
| 13 | [Antigravity IDE, extensions pour éditeurs majeurs et automatisation navigateur](/fr/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) | `ide/*` / `ide/extensions` / `ide/browser` : trois modes Tab/Inline/Agent, extensions VS Code/JetBrains/Zed/Xcode, navigateur intégré et Chrome DevTools MCP | ✅ Publié |

### V. Sécurité, isolation et développement sur mesure

| # | Article | Modules officiels alignés et sujets clés | Statut |
| :-: | :--- | :--- | :-: |
| 14 | [Moteur de permissions, sandbox terminal OS et gouvernance de politiques d'entreprise](/fr/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/) | `permissions` / `sandbox` + Enterprise : arbre de règles `Deny > Ask > Allow`, sandbox Linux/macOS/Windows, Gemini Enterprise et `admin_settings.json` | ✅ Publié |
| 15 | [Développement avec le SDK Python et guide complet de migration depuis Claude Code](/fr/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) | Antigravity SDK + migration `getting-started` : lecture asynchrone en streaming de `thoughts`/`tool_calls` avec `google-antigravity`, check-list de migration en douceur depuis Claude Code | ✅ Publié |

---

## Par où commencer pour gagner du temps

- **Vous venez d'installer `agy`** : commencez par `#1` → `#2` → `#3` → `#4` pour maîtriser le workflow quotidien, l'économie de tokens et les commandes essentielles.
- **Vous souhaitez l'intégrer dans un dépôt d'équipe** : concentrez-vous sur `#5` (Rules), `#6` (Skills), `#7` (Hooks), `#9` (partage de Plugins) et `#14` (permissions et sandbox).
- **Vous faites de l'automatisation front-end / full-stack** : consultez `#8` (MCP Apps), `#10` (multi-agents) et `#13` (automatisation navigateur).
- **Vous venez de Claude Code** : parcourez d'abord le tableau de correspondance des concepts dans `#1`, puis concentrez-vous sur `#5`, `#7`, `#9` et la check-list de migration du `#15`.

---

## Série sœur · Ingénierie en pratique

Si vous souhaitez passer les fondamentaux pour plonger directement dans les scripts réels et les retours post-mortem autour de la CLI `agy` — isolation multi-dépôts, SSH, proxy MCP à chargement différé pour serveurs lourds, groupes d'onglets Chrome par session et sauvegarde multi-machines —, poursuivez avec la série sœur déjà complète :

- 👉 [Google Antigravity (AGY) · Ingénierie en pratique — Sommaire (6 articles)](/fr/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 👉 [FAQ pratique Google Antigravity (AGY) : installation, /fork, Browser Extension et dépannage](/fr/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 👉 [Google Antigravity (AGY) vs Claude Code : guide pratique de choix et de coexistence](/fr/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)

👉 Premier article : [Prendre en main Google Antigravity (AGY) : quatre points d'entrée, structure des répertoires et mécanismes clés](/fr/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)

---

*Historique des mises à jour : 2026-11-28 lancement de la série avec la publication du sommaire et des volets #1 et #2 ; extension alignée sur la documentation officielle Antigravity en une feuille de route à plat de 15 articles, désormais intégralement terminée (#1 à #15 tous publiés).*
