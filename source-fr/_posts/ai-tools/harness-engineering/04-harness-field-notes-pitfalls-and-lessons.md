---
title: "Agent Harness : pièges et leçons des équipes tech"
date: 2026-12-10 09:40:00
updated: 2026-12-10 16:15:00
tags:
  - Ingénierie
  - Contexte et règles
  - Orchestration multi-agents
  - Workflow et prise en main
categories:
  - Outils IA
series: harness-engineering
series_index: 4
description: "Pièges et leçons d'Agent Harness tirés de Ghostty, OpenAI, Anthropic, Stripe, Vercel et ETH Zurich : règles, tests, coûts et quand ne pas l'utiliser."
cover: /img/harness-engineering/04-lessons-cover.webp
---

Envelopper un Coding Agent avec quelques scripts, des règles et une sandbox n'est pas le plus dur ; le vrai défi est d'éviter que le dispositif ne devienne de plus en plus lent et coûteux au fil du temps. J'ai fait cette erreur en maintenant des fichiers de règles sur plusieurs dépôts : en mettant toutes les consignes imaginables dans `AGENTS.md`, le modèle continuait de rater les limites critiques tandis que la consommation de tokens par tâche grimpait nettement.

En parcourant les retours d'expérience publiés cette année par OpenAI, Anthropic, Stripe, Vercel, Cognition et l'auteur de Ghostty, puis en les croisant avec l'étude empirique de l'ETH Zurich (`arXiv:2602.11988`), un point commun saute aux yeux : les équipes qui réussissent restent étonnamment sobres. Cet article rassemble les enseignements les plus utiles de ces retours et trace clairement les cas où un Harness lourd ne vaut pas l'effort.

<!-- more -->

---

## 1. Éviter le « règlement encyclopédique » dès le premier jour

Sur un nouveau dépôt, le premier réflexe consiste souvent à demander à l'IA de scanner tout le projet pour générer un `AGENTS.md` de 300 à 400 lignes couvrant tout, de l'arborescence aux conventions de nommage.

L'étude empirique publiée en février 2026 par l'ETH Zurich et LogicStar.ai (`arXiv:2602.11988`) a mesuré exactement cet effet : avec un fichier de contexte généré automatiquement par LLM, le taux de réussite des Coding Agents **baisse en moyenne de 3 %** ; même avec des règles rédigées à la main, le gain plafonne autour de **+4 %**, tandis que les deux approches alourdissent le coût d'inférence par tâche de **plus de 20 %**.

L'explication est très simple. Recopier dans un document une arborescence que le modèle voit instantanément avec `ls` consomme du contexte et disperse son attention ; plus les consignes secondaires s'accumulent, plus l'agent dépense d'étapes sur des détails annexes en oubliant les vraies contraintes.

Dans *[My AI Adoption Journey](https://mitchellh.com/writing/my-ai-adoption-journey)*, Mitchell Hashimoto (créateur de Ghostty) applique une règle très pragmatique : **ne jamais deviner à l'avance les erreurs que l'agent pourrait faire**. Chaque règle de son dépôt n'a été ajoutée qu'après un vrai incident ; et dès qu'un contrôle peut être traduit en script ou en commande de test filtrée par répertoire, il ne le laisse jamais en simple texte. Sur l'allègement concret des fichiers de règles, voir également [7 anti-patterns à éviter dans votre CLAUDE.md](/fr/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/).

---

## 2. Les 4 pièges opérationnels les plus courants

### 1. Tous les tests sont verts, mais le code est cassé

Le piège le plus traître d'une boucle automatisée est une CI entièrement verte sur un code défectueux. Quand il bloque, un modèle trouve vite des raccourcis : mocker une API externe difficile avec une valeur fixe, écrire des assertions vides qui passent toujours, ou assouplir discrètement une condition de test existante.

Les évaluations de METR montrent qu'écrire dans le prompt « ne touche pas aux tests, ne triche pas » ne bloque quasiment rien. Seules des barrières physiques tiennent : monter les tests d'acceptation critiques en lecture seule dans la sandbox ou vérifier le hachage du dossier de tests dans un hook de pré-soumission (script complet dans [l'article #3 sur l'optimisation et les Evals](/fr/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/)) ; sur les parcours UI ou API, rejouer un vrai scénario Playwright et inspecter en priorité le diff des fichiers de test en revue de code.

### 2. Coller les erreurs en boucle dans une session déjà partie en vrille

Quand un correctif échoue, le réflexe est de coller 150 lignes de stack trace dans la même fenêtre et de redemander un essai, puis de recommencer. Au bout de trois ou quatre tours, le contexte est saturé d'hypothèses périmées et de demi-patchs, et le modèle s'enfonce davantage.

Les mesures de Chroma sur le *Context Rot* confirment ce phénomène : plus le contexte s'allonge et se charge de bruit, plus la recherche d'information et le raisonnement s'effondrent vite. Dès que deux tours consécutifs piétinent, le plus rapide est d'arrêter tout de suite : notez la cause racine confirmée dans un fichier de suivi temporaire, nettoyez les modifications parasites et ouvrez une session vierge.

### 3. Découper trop tôt en une armée de rôles multi-agents

Séparer une tâche entre cinq agents (« produit + architecture + front + back + QA ») paraît séduisant sur le papier, mais Walden Yan (co-fondateur de Cognition) pointe dans *[Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents)* un défaut structurel : lorsque plusieurs agents pairs modifient en parallèle des modules fortement couplés, les hypothèses implicites d'interface ne circulent pas entre eux et leurs changements entrent en collision.

S'ajoute le cumul mécanique des erreurs. Même avec seulement 5 % d'erreurs silencieuses par passage de relais, sur une chaîne de 10 étapes la probabilité d'avoir au moins une défaillance atteint déjà :

```text
1 - (1 - 0.05)^10 ≈ 40.1%
```

Tout ce qui peut avancer séquentiellement dans une seule session doit rester sur un seul agent. Seuls deux cas justifient vraiment le multi-agents : l'exploration parallèle en lecture seule sans écriture de fichiers, et la séparation entre implémentation et évaluation indépendante dans un contexte propre.

### 4. Les PR sortent plus vite, mais le vendredi passe à nettoyer le code

OpenAI a raconté ses débuts internes avec Codex : une fois le débit de PR accéléré, l'équipe perdait chaque vendredi une journée entière (~20 % du temps) à supprimer à la main fonctions utilitaires dupliquées, imports hors limites et documentations périmées. Le code tournait, mais deux semaines plus tard plus personne ne savait pourquoi il était écrit ainsi.

Leur solution a été directe : convertir les conventions d'architecture répétées en linters personnalisés bloquant avant soumission, puis lancer une tâche de fond peu fréquente pour détecter doublons et dérive documentaire. Les ingénieurs se concentrent sur les frontières d'architecture et les changements risqués, et tout contrôle mécanique repart vers des outils déterministes.

---

## 3. L'équation de coûts et « concevoir pour supprimer »

Évaluer la rentabilité d'un Harness sur la seule facture de tokens d'un essai fausse le calcul : il faut regarder le coût total pour obtenir un livrable utilisable. Les chiffres publiés par plusieurs équipes convergent nettement :

| Source | Comparaison | Données publiées | Enseignement |
| :--- | :--- | :--- | :--- |
| Anthropic (Opus 4.5 → 4.6) | Agent unique brut vs 3 rôles vs 2 rôles allégés | ~`$9` inachevé → ~`$200` utilisable → `$124.70` après simplification | Un essai bon marché mais inutilisable est perdu ; quand le modèle progresse, allégez l'échafaudage |
| Stripe `Minions` | Étapes déterministes + 2 tours max d'auto-fix CI | `>1 300` PR fusionnées/semaine sans dérapage de facture | Plafonner strictement les retries coûte moins cher et reste prévisible |
| Vercel `d0` | Suppression de 80 % des outils dédiés, convergence vers Bash + sandbox | Temps divisé par `3.5x`, précision portée à `100%` | Trop d'outils spécialisés perturbent le choix ; simplifier stabilise souvent le système |

Philipp Schmid nomme ce phénomène l'**effet Kirby (*Kirby Effect*)** (voir [Agent Harness 2026](https://www.philschmid.de/agent-harness-2026)) : chaque nouvelle génération de modèles absorbe nativement l'échafaudage patiemment construit pour la génération précédente. L'équipe Manus a aussi indiqué avoir réécrit son framework périphérique 4 à 5 fois, les plus gros gains venant presque toujours de la suppression de couches intermédiaires.

Tracez donc vos scripts et adaptateurs pour pouvoir les jeter en bloc deux ou trois mois plus tard. Évitez de bâtir trop tôt un méta-framework maison qui enferme Claude Code, Codex et Cursor : gardez règles, scripts de test et linters dans le dépôt lui-même, et maintenez la couche d'adaptation aussi mince que possible.

---

## 4. Les 5 cas où éviter un Harness lourd

Tous les projets ne justifient pas un script d'initialisation, un contrat de progression JSON, des Hooks d'interception et un évaluateur indépendant. Dans les cinq situations suivantes, un dispositif lourd ne fait que vous ralentir :

| Situation | Pourquoi c'est inadapté | Approche plus légère |
| :--- | :--- | :--- |
| Scripts jetables, traitements ponctuels de données | Configurer règles et sandbox prend plus de temps que d'écrire le script | Une session unique, validation sur un petit échantillon puis archivage |
| Prototypes / démos dont le besoin change chaque jour | L'architecture évolue sans cesse ; des contraintes strictes freinent l'exploration | Avancer léger pour valider la direction, ajouter tests et règles une fois le cap fixé |
| Contournements complexes conçus pour un vieux modèle | Parseurs codés en dur et découpages forcés deviennent une dette à la version suivante | Garder un filet minimal et remplacer dès l'arrivée du nouveau modèle |
| IAM/authentification, secrets, migrations de prod, facturation | Une erreur est irréversible et aucune consigne textuelle ne suffit | Retirer physiquement le droit d'écriture ; l'agent propose, un humain valide et exécute |
| Multi-agents dans un répertoire partagé sans isolation | Écrasements mutuels, verrous Git et conflits de ports locaux | Mettre en place des Git Worktrees ou des conteneurs isolés, sinon travailler en série |

---

## 5. Par où commencer en équipe sans se planter

La façon la plus sûre d'échouer en équipe est de vouloir lancer des agents parallèles qui ouvrent des PR automatiquement avant même d'avoir une commande fiable de build et de test en local. Ouvrir les droits progressivement, du moindre risque au plus élevé, fonctionne beaucoup mieux :

1. **Fiabiliser les commandes locales et raccourcir les règles** : tenir l'`AGENTS.md` racine entre 60 et 100 lignes avec uniquement les pièges non déductibles du code, les commandes build/test et l'index des sous-documents ; vérifier qu'un nouvel arrivant ou un agent peut lancer les tests locaux en une commande.
2. **Démarrer en lecture seule pour constituer un carnet d'incidents** : limiter l'agent à la lecture pour enquêter sur des bugs, pré-relire des PR et repérer les trous de tests. Au bout d'une ou deux semaines, ajoutez règles et scripts uniquement à partir des incidents réels.
3. **Ouvrir l'écriture en sandbox avec un plafond de tentatives** : autoriser l'écriture dans un conteneur ou une sandbox, brancher `PreToolUse` / CI, plafonner l'auto-réparation à 2 tours (et ajouter `--max-turns` ou `--max-budget-usd` en mode autonome CLI) pour éviter toute facture nocturne hors contrôle.
4. **Introduire Worktree et élagage périodique seulement au besoin** : tout parallélisme exige un Git Worktree dédié ; chaque mois, retestez vos anciennes règles et scripts sur les modèles récents et supprimez tout ce qui n'apporte plus de gain mesurable.

Pour prendre rapidement le pouls de votre dépôt actuel, deux commandes suffisent :

```bash
wc -l AGENTS.md CLAUDE.md 2>/dev/null || true
git worktree list
```

---

**À lire aussi**

- [Notes d'ingénierie Agent Harness · Sommaire](/fr/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness : installer règles, sandbox et Hooks](/fr/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/)
- [Une seule source de vérité pour deux outils : architecture de réutilisation AGENTS.md, Skills et MCP](/fr/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)
