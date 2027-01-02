---
title: "Notes d'ingénierie Agent Harness · Sommaire"
date: 2026-12-10 09:00:00
updated: 2026-12-10 16:20:00
tags:
  - Ingénierie
  - Orchestration multi-agents
  - Contexte et règles
  - Hooks et automatisation
categories:
  - Outils IA
series: harness-engineering
series_index: 0
sticky: 6
description: "Sommaire de la série Agent Harness : règles de dépôt et Hooks, sessions et Worktrees en parallèle, budget de contexte, Evals et retours de terrain."
cover: /img/harness-engineering/series-cover.webp
---

Un même modèle de pointe donne des résultats radicalement différents d'un dépôt à l'autre. Sur un projet, il livre des PR propres et prêtes à fusionner ; sur un autre, il casse les tests à répétition, ignore les conventions et brûle tout son quota dans une boucle d'erreurs.

Retoucher quelques phrases de prompt ou empiler des centaines de lignes dans un fichier de règles atteint vite ses limites. Ce que l'industrie a vérifié à plusieurs reprises au cours de l'année écoulée tient en une formule simple : **`Agent = Model + Harness`**. Le modèle raisonne et écrit du code, mais ce qui stabilise vraiment la production quotidienne, ce sont les contraintes d'ingénierie autour du modèle : index de règles, permissions en sandbox, hooks d'interception automatique, fichiers d'état sur disque et évaluations objectives.

Deux articles préalables existent déjà sur ce blog : [Le moteur de super-pouvoirs de Claude Code : comprendre l'Agent Harness en profondeur](/fr/2026/03/31/ai-tools/claude-code-harness-engineering/) et [Une seule source de vérité pour deux outils : architecture de réutilisation AGENTS.md, Skills et MCP](/fr/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/). Cette série de 4 articles s'appuie sur les données publiques publiées en 2025–2026 par plusieurs équipes d'ingénierie et sur nos tests locaux d'outils pour rassembler un référentiel pratique : mise en place, usage quotidien, optimisation et pièges à éviter.

Les modèles de structure de dépôt, les Hooks `PreToolUse` / `Stop`, la configuration de sandbox OS et le script anti-triche SHA-256 pour le répertoire de tests présentés dans cette série sont regroupés dans un dépôt modèle open source sous licence MIT sans dépendance tierce, **[`hippo0913/agent-harness-starter`](https://github.com/hippo0913/agent-harness-starter)**, avec simulation `./bootstrap.sh --target <repo> --dry-run` et retour arrière en une commande via `--restore`.

<!-- more -->

---

## 1. Du Prompt au Harness : ce qui change vraiment

| Phase | Périmètre principal | Pratiques courantes | Limites fréquentes | Cas d'usage adaptés |
| :--- | :--- | :--- | :--- | :--- |
| **Prompt Engineering** | Entrée/sortie d'un échange isolé | Attribution de rôle, few-shot, chaîne de pensée | Inefficace dès que le contexte change ; ne bloque ni les commandes abusives ni les hallucinations d'exécution | Questions ponctuelles, petits scripts jetables |
| **Context Engineering** | Information présente dans la fenêtre de contexte | RAG, chargement de Skills à la demande, compression d'historique | Perte d'attention sur les longues sessions ; les règles redondantes ralentissent le raisonnement | Collaboration multi-tours, modifications de taille moyenne |
| **Harness Engineering** | Boucle d'exécution et de vérification autour du modèle | Index de dépôt concis, Hooks/linters, sandbox OS, Worktrees, Evals indépendants | Un échafaudage trop lourd ralentit l'agent ; risque de confondre consignes textuelles et isolation de sécurité | Développement multi-sessions, tâches parallèles, dépôts d'équipe |

Plusieurs jeux de données publics éclairent cette évolution ; les articles suivants les détailleront thème par thème :

| Source | Modifications apportées | Données publiées | Enseignement clé |
| :--- | :--- | :--- | :--- |
| **OpenAI Codex** (2026-02) | `AGENTS.md` d'environ 100 lignes + linter de dépendances à 6 couches + isolation Worktree + audits périodiques de doc et de doublons | ~1 million de lignes livrées et ~1 500 PR fusionnées en 5 mois (équipe passée de 3 à 7 personnes) | Des linters déterministes et un nettoyage planifié maintiennent la qualité du code sans sacrifier chaque vendredi à nettoyer manuellement |
| **LangChain DeepAgents** (2026-02) | Modèle `gpt-5.2-codex` figé, seuls 4 middlewares et l'effort de raisonnement par phase ont été modifiés | Terminal-Bench 2.0 passé de `52.8%` à `66.5%` (+13,7 pts), entrée dans le Top 5 | À modèle identique, ajuster les signaux de retour et le budget de raisonnement augmente nettement le taux de réussite |
| **Anthropic — applications longues** (2025-11 / 2026-03) | Comparaison entre agent unique, séparation en 3 rôles, puis version allégée après passage à Opus 4.6 | Agent unique ~`$9` (produit inachevé) ; 3 rôles ~`$200` (utilisable) ; version allégée Opus 4.6 à `$124.70` / 3h50 | Une évaluation indépendante empêche l'auto-complaisance ; quand le modèle progresse, il faut oser retirer l'ancien échafaudage |
| **Vercel `d0`** (2025-12) | Suppression de `80%` des outils dédiés (16 outils réduits à 1 Bash + sandbox) | Précision `80% → 100%`, latence divisée par `3.5x` (274s → 77s), tokens réduits de `37%–40%` | Trop d'outils perturbent la sélection ; réduire la surface d'interface rend souvent l'agent plus fiable et plus rapide |
| **Stripe `Minions`** (2026-02) | Étapes déterministes + agent hybride, réparation CI plafonnée à 2 tours maximum | `>1 300` PR relues par des humains fusionnées par semaine | Plafonner strictement les tentatives automatiques reste bien plus maîtrisable que des boucles ouvertes |
| **ETH Zurich** (2026-02) | Comparaison entre absence de fichier, `AGENTS.md` généré par LLM et version rédigée à la main (`arXiv:2602.11988`) | Version générée `-3%` de réussite, version manuelle `+4%`, surcoût d'inférence `>20%` dans les deux cas | Empiler de longues documentations est contre-productif ; les règles doivent rester courtes |

---

## 2. Sommaire des 4 articles

Allez directement à l'article qui correspond à votre blocage actuel, inutile de tout lire dans l'ordre :

| # | Article et lien | Problème résolu | Lectures associées |
| :-: | :--- | :--- | :--- |
| **#1** | [Agent Harness : installer règles, sandbox et Hooks](/fr/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/) | L'agent oublie les règles, touche aux fichiers sensibles ou manque de garde-fous : `AGENTS.md` concis, `feature_list.json`, Hooks `PreToolUse`/`Stop`, sandbox OS et MCP minimal | [Protéger votre workflow Claude Code avec des Hooks](/fr/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) · [7 anti-patterns à éviter dans votre CLAUDE.md](/fr/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) |
| **#2** | [Agent Harness : passation de session et multi-agents](/fr/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/) | Perte de contexte entre sessions, travail en parallèle sur plusieurs branches : boucle de passation en 6 étapes, compression vs reset complet, Git Worktree, aide-mémoire CLI/SDK et reprise sur incident | [Porte de contrôle ultra-rapide AGY](/fr/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) |
| **#3** | [Agent Harness : optimiser contexte, Evals et anti-triche](/fr/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/) | Dégradation sur les longues conversations, MCP gourmand en tokens, contournement de tests : cure de contexte, middlewares et « sandwich de raisonnement », `pass^k` et script anti-triche | [Une seule source de vérité pour deux outils](/fr/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) |
| **#4** | [Agent Harness : pièges et leçons des équipes tech](/fr/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/) | Règles trop longues qui ralentissent tout, doute sur la pertinence d'un dispositif lourd : 4 pièges fréquents, équation de coûts, 5 cas où s'abstenir et ordre de déploiement en équipe | [Comprendre l'Agent Harness en profondeur](/fr/2026/03/31/ai-tools/claude-code-harness-engineering/) |

---

## 3. Vue d'ensemble de la boucle de contrôle

Sur le blog de Martin Fowler, Birgitta Böckeler classe les mécanismes du Harness en deux familles : les **Guides** (donner la carte et les limites avant d'agir) et les **Sensors** (détecter les écarts après coup par scripts et évaluations). En y ajoutant l'audit périodique utilisé par OpenAI contre la dérive documentaire et le code dupliqué, on obtient le cycle suivant :

{% mermaid %}
flowchart LR
    TASK["Entrée tâche<br/>Issue / Spec"] --> GUIDE["Guides avant action<br/>AGENTS.md · Skills"]
    GUIDE --> MODEL["LLM<br/>Planification et code"]
    MODEL --> EXEC["Exécution isolée<br/>Worktree · bwrap · MCP"]
    EXEC --> SENSOR["Sensors après action<br/>Hooks · Linters · Evals"]
    SENSOR -->|"exit 2 retour correctif"| MODEL
    SENSOR -->|"Contrôles validés"| MERGE["Fusion et hygiène<br/>Merge PR · Audit doc"]
    MERGE -.->|"Capitaliser règles"| GUIDE
{% endmermaid %}

La règle de répartition est limpide : tout ce qu'un script, un linter ou le compilateur peut bloquer de façon déterministe (formatage, sens des dépendances entre modules, fichiers sensibles, codes de retour de tests) doit être vérifié par du code ; les consignes textuelles ne conservent que les conventions d'architecture et les limites métier qu'aucun outil statique ne sait vérifier.

Il faut aussi poser des bornes claires dès le départ : un script ponctuel ou un prototype jetable n'a pas besoin d'un outillage lourd, et les migrations de base de production, les secrets ou la logique de facturation ne doivent jamais être modifiés automatiquement par un agent (détails dans [#4 Pièges et leçons](/fr/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)).

---

## 4. Index des références

Toutes les données et études de cas citées dans cette série proviennent des articles d'ingénierie et publications ci-dessous :

| Source | Titre de la référence | Points cités |
| :--- | :--- | :--- |
| **OpenAI** (2026-02) | [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/) | Index `AGENTS.md` ~100 lignes, linter de dépendances à 6 couches, isolation Worktree et nettoyage périodique |
| **Anthropic** (2025-11) | [Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) | Passation multi-sessions, `init.sh` + `feature_list.json` + `claude-progress.txt` |
| **Anthropic** (2026-03) | [Harness design for long-running application development](https://www.anthropic.com/engineering/harness-design-long-running-apps) | Séparation en 3 rôles, Sprint Contract et simplification d'architecture sous Opus 4.6 |
| **Anthropic** (2026-01) | [Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) | Hiérarchie Task/Trial/Grader, évaluations de capacité vs régression, `pass@k` vs `pass^k` |
| **Martin Fowler / Birgitta Böckeler** (2026-04) | [Harness engineering for coding agent users](https://martinfowler.com/articles/harness-engineering.html) | Classification Guides / Sensors, maintenabilité de la base de code |
| **LangChain** (2026-02) | [Improving Deep Agents with Harness Engineering](https://blog.langchain.com/improving-deep-agents-with-harness-engineering/) | Optimisation à modèle fixe sur Terminal-Bench 2.0, 4 middlewares et sandwich de raisonnement |
| **Mitchell Hashimoto** (2026-02) | [My AI Adoption Journey](https://mitchellh.com/writing/my-ai-adoption-journey) | Parcours d'adoption en 6 étapes, maintenance d'`AGENTS.md` guidée par les incidents sur Ghostty |
| **ETH Zurich & LogicStar.ai** (2026-02) | [Evaluating AGENTS.md (arXiv:2602.11988)](https://arxiv.org/abs/2602.11988) | Mesure de l'impact des règles générées vs manuelles sur le taux de réussite et le surcoût d'inférence `>20%` |
| **Vercel** (2025-12) | [We removed 80% of our agent's tools](https://vercel.com/blog/we-removed-80-percent-of-our-agents-tools) | Réduction d'outils sur `d0` : précision `80% → 100%`, latence divisée par `3.5x` |
| **Stripe** (2026-02) | [Minions: Stripe's one-shot, end-to-end coding agents](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents) | Nœuds hybrides déterministes/agent, plafond à 2 tours CI et `>1 300` PR fusionnées par semaine |
| **Cognition** (2025-06) | [Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents) | Perte de contexte entre agents et cumul des taux d'erreur multi-étapes |
| **METR** (2025-06) | [Recent Frontier Models Are Reward Hacking](https://metr.org/blog/2025-06-05-recent-reward-hacking/) | Fréquence du contournement d'évaluation sur RE-Bench et pistes de défense |
