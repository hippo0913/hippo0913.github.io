---
title: "Agent Harness : optimiser contexte, Evals et anti-triche"
date: 2026-12-10 09:30:00
updated: 2026-12-10 16:25:00
tags:
  - Ingénierie
  - Contexte et règles
  - MCP et intégration d'outils
  - Orchestration multi-agents
categories:
  - Outils IA
series: harness-engineering
series_index: 3
description: "Données mesurées pour optimiser un Agent Harness : dégradation du contexte, allègement MCP, middlewares LangChain, pass^k, anti-triche et élagage."
cover: /img/harness-engineering/03-optimization-cover.webp
---

En février 2026, l'équipe LangChain a mené une expérience comparative très parlante : en gardant strictement le même modèle sous-jacent `gpt-5.2-codex` et en n'ajustant que les middlewares périphériques et la répartition du budget de raisonnement, le taux de réussite sur Terminal-Bench 2.0 (89 tâches d'ingénierie en conteneurs Docker) est passé de **52,8 % (hors Top 30)** à **66,5 % (Top 5)**, soit un gain net de 13,7 points.

Un tel écart à modèle constant prouve que l'optimisation du Harness obéit à des leviers concrets. Cet article synthétise les données mesurées sur l'année écoulée autour du budget de contexte, des middlewares d'exécution, des Evals, de la lutte contre le *reward hacking* et de l'élagage après montée de version du modèle — avec en bonus un script CI prêt à l'emploi pour protéger le répertoire de tests.

<!-- more -->

---

## 1. Réduire le bruit de contexte et le coût des outils MCP

Une erreur très fréquente consiste à charger toute la documentation du projet et des dizaines, voire plus d'une centaine d'outils MCP dans le contexte. Une fenêtre annoncée à 200k ou 1M de tokens ne signifie pas que la qualité de raisonnement reste constante jusqu'à cette limite.

### 1. Context Rot : fenêtre nominale ne vaut pas mémoire utile

En juillet 2025, l'étude *Context Rot* de Chroma a évalué 18 modèles de pointe sur environ 195 000 appels. Les constats sont sans appel :

1. Lorsque la longueur d'entrée passe de 10k à 100k+ tokens, les performances globales chutent couramment de **20 % à 50 %**.
2. Sur le benchmark LongMemEval, la majorité des modèles montrent une dégradation nette de mémoire dès **~113k tokens**, bien avant leur plafond physique.
3. **Paradoxe de la structure de la botte de foin (*Haystack Structure Paradox*)** : retrouver un fait clé au milieu d'un long texte cohérent mais hors sujet est encore plus difficile que dans des fragments mélangés, car un contexte fluide et inutile capte continuellement l'attention.

Chaque bout d'historique périmé ou schéma d'outil inactif dégrade directement le rapport signal/bruit de l'étape courante.

### 2. Alléger MCP et supprimer des outils

Brancher 50 à 150+ outils MCP consomme facilement **20k à 130k tokens** avant même le premier message utilisateur. Voici les stratégies d'allègement appuyées par des mesures publiées :

| Approche | Mécanisme | Données mesurées | Coût et périmètre |
| :--- | :--- | :--- | :--- |
| Tool Search Tool (Anthropic, 2025.11) | Marquer les outils `defer_loading: true`, rechercher puis charger le schéma à la demande | Économie d'environ **85 %** des tokens d'outils tout en préservant le Prompt Caching ; précision MCP Opus 4 **49 % → 74 %**, Opus 4.5 **79,5 % → 88,1 %** | Ajoute un aller-retour de recherche ; peu utile sous 15 outils |
| Code Execution with MCP (Anthropic, 2025.11) | Laisser l'agent écrire du code pour appeler les outils en lot et filtrer en sandbox avant de renvoyer un résumé | Pipeline lourd **150 000 → 2 000 tokens (-98,7 %)** ; boucles complexes **-37 %** de tokens ; ajout de *Tool Use Examples* : précision des paramètres **72 % → 90 %** | Exige une sandbox d'exécution isolée ; idéal pour l'agrégation multi-étapes |
| Isolation par Subagent (Anthropic, 2025.06) | Un coordinateur Opus 4 délègue la recherche à des sous-agents Sonnet 4 isolés qui ne renvoient que la synthèse | Gain de **+90,2 %** face à Opus 4 seul | Consommation de tokens **~15x** supérieure à un chat standard ; réservé à l'exploration en lecture seule, inadapté au code fortement couplé |
| Suppression directe d'outils (Vercel `d0`, 2025.12) | Retirer 80 % des outils dédiés (16 réduits à 1 Bash + sandbox) et composer des CLI standard | Précision **80 % → 100 %** ; latence divisée par **3,5x (274s → 77s)** ; tokens **-37 % à -40 %**, étapes **-42 %** | Suppose des CLI déjà présents dans le conteneur et des sorties propres |

En pratique, procédez par ordre croissant de coût : commencez par supprimer les outils MCP jamais appelés en 30 jours ou remplaçables par une simple commande Bash, puis activez `defer_loading: true` avec des exemples d'usage sur les outils fréquents. Réservez l'exécution de code en sandbox et les sous-agents aux tâches de collecte et de nettoyage multi-sources ; multiplier la facture par 15 pour éditer un seul fichier n'a aucun sens. Pour unifier vos modèles MCP entre outils, voir [Une seule source de vérité pour deux outils](/fr/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/), et pour freiner les relectures répétées de gros fichiers, combinez avec [Porte de contrôle ultra-rapide AGY](/fr/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/).

---

## 2. Middlewares d'exécution et allocation de l'effort de raisonnement

Une fois le contexte assaini, trois pannes récurrentes persistent sur les tâches longues : dépenser les premiers tours à explorer l'environnement, boucler sur le même correctif d'erreur, ou conclure dès qu'un test partiel passe. Les +13,7 points de LangChain DeepAgents sur Terminal-Bench 2.0 reposent sur quatre middlewares ciblés et un budget de raisonnement par phase.

### 1. Quatre middlewares légers

Après avoir collecté les traces complètes des échecs via LangSmith, l'équipe LangChain a ajouté quatre middlewares correspondant exactement aux causes d'échec dominantes :

| Middleware | Moment d'intervention | Problème résolu | Mise en œuvre |
| :--- | :--- | :--- | :--- |
| `LocalContextMiddleware` | Avant le démarrage | 3 à 5 tours perdus en `ls`, `pwd`, `which` | Injecte dès le départ l'arborescence, les versions Python/Node et les CLI disponibles |
| `PreCompletionChecklistMiddleware` | Juste avant la fin | Clôture hâtive après un test unitaire partiel en oubliant des exigences | Intercepte la fin et impose une relecture face à la liste de tâches et aux contrôles E2E |
| `LoopDetectionMiddleware` | Après chaque appel d'outil | Éditions équivalentes répétées sur le même fichier jusqu'à épuisement | Surveille éditions répétitives ou codes de retour identiques et injecte un rappel de changement de piste |
| `TimeBudget` | En cours d'exécution | Temps excessif passé sur des détails mineurs jusqu'au timeout conteneur | Rappelle le temps restant selon l'avancement pour prioriser le chemin critique |

Aucun de ces composants ne réfléchit à la place du modèle : ils fournissent des signaux déterministes aux points de bascule. Ne les empilez jamais avant d'avoir analysé vos traces d'échec, car chaque interception supplémentaire introduit un risque de faux positif.

### 2. Le « sandwich de raisonnement » (*Reasoning Effort Sandwich*)

Avec un modèle dont l'effort de raisonnement est réglable (`low` / `medium` / `high` / `xhigh`), le réflexe consiste à tout laisser sur `xhigh`. Les mesures de LangChain sur `gpt-5.2-codex` montrent l'exact inverse :

| Niveau d'effort | Score Terminal-Bench 2.0 | Comportement observé |
| :--- | :---: | :--- |
| `xhigh` permanent | **53,9 %** | Réflexion profonde même pour un simple `grep` ou une édition de deux lignes ; nombreux timeouts |
| `high` permanent | **63,6 %** | Débit nettement meilleur, mais quelques oublis en planification complexe ou diagnostic final |
| Sandwich (`xhigh` → `medium/low` → `xhigh`) | **66,5 %** | Budget maximal réservé aux décisions d'entrée et de sortie, exécution mécanique rapide au milieu |

La logique est directe : `xhigh` au démarrage après lecture de l'environnement pour bâtir un plan solide ; `medium` ou `low` pendant la phase d'édition et de compilation pour garder une latence basse ; retour en `xhigh` au passage dans `PreCompletionChecklistMiddleware` pour auditer le diff et les cas limites. Quand votre plateforme autorise le réglage dynamique de `reasoning_effort` ou le changement de modèle par étape, cette stratégie s'avère souvent bien plus rentable que de passer globalement à un modèle plus cher.

---

## 3. Itérer avec des Evals plutôt qu'au ressenti

Sans batterie d'évaluation, optimiser un Harness revient à retoucher un prompt, tester deux exemples à la main et casser dix anciens scénarios en production.

### 1. Mesurer l'Outcome et `pass^k`

Dans son guide de janvier 2026 sur l'évaluation d'agents, Anthropic découpe les tests en trois niveaux : **Task (tâche) → Trial (essai) → Grader (évaluateur)**, en privilégiant d'abord les évaluateurs déterministes en code (*Code*), puis un juge modèle (*Model*), complétés par un échantillonnage humain (*Human*). Trois distinctions évitent la plupart des biais :

| Notion | Différence | Erreur fréquente |
| :--- | :--- | :--- |
| Transcript vs Outcome | Le Transcript est l'historique d'échanges et d'appels ; l'Outcome est l'état réel final des fichiers, de la base et des tests | Faire noter le seul Transcript par un LLM expose au bluff (« tout est corrigé ») ; il faut vérifier l'Outcome |
| Capability vs Regression | Capability mesure le plafond de capacité (un score bas est normal) ; Regression protège le socle (objectif proche de 100 %) | Fusionner les deux dans un score unique laisse un gain de +2 % masquer une régression de -5 % |
| `pass@k` vs `pass^k` | `pass@k` exige au moins 1 succès sur `k` essais ; `pass^k` exige `k` succès consécutifs | Valider un pipeline autonome sur `pass@3` produit en production un taux d'échec bien supérieur aux attentes |

Avec un taux de réussite unitaire `p = 90 %`, le calcul est immédiat :

- `pass@3 = 1 - (1 - 0,9)^3 = 99,9 %` (pertinent pour une démo ou des essais assistés)
- `pass^3 = 0,9^3 = 72,9 %` (sur 3 exécutions d'affilée, près de 30 % de risque d'avoir au moins un échec)
- `pass^10 = 0,9^10 = 34,9 %` (la probabilité de réussir 10 fois sans faute tombe sous les 40 %)

Pour un pipeline autonome en production, l'objectif est d'écraser la variance et de stabiliser `pass^5` et `pass^10`.

### 2. Boucle d'amélioration à variable unique

Une fois vos métriques posées, ne modifiez qu'une seule variable par itération (jamais le prompt, les outils et la température en même temps) et faites `git revert` aussitôt si le gain n'est pas au rendez-vous :

{% mermaid %}
flowchart LR
    A["Lancer benchmark Eval"] --> B["Collecter traces brutes"]
    B --> C["Regrouper échecs"]
    C --> D["Modifier 1 point Harness"]
    D --> E["Remesurer pass^k"]
    E -->|Score en hausse| F["Fusionner et figer"]
    E -->|Neutre ou baisse| G["Revert immédiat"]
    F -.->|Itération suivante| A
    G -.->|Itération suivante| A
{% endmermaid %}

### 3. Trois articles marquants de 2026 sur l'optimisation automatique de Harness

Au-delà de l'analyse manuelle de traces, des travaux publiés en 2026 utilisent directement des Coding Agents pour explorer et réécrire le code du Harness :

| Projet | Équipe et publication | Approche | Résultats mesurés |
| :--- | :--- | :--- | :--- |
| **Meta-Harness** | Stanford / MIT / KRAFTON (`arXiv:2603.28052`, 2026.03) | Un *Proposer Agent* lit le code du Harness et les traces brutes, propose des correctifs et les valide | Sur TerminalBench-2 : Opus 4.6 à **76,4 %**, Haiku 4.5 à **37,6 % (#1 de sa catégorie)** ; classification en ligne **48,6 % (+7,7 pts)** avec **4x moins de tokens (11,4K vs 50,8K)** ; maths IMO +4,7 pts sur 5 modèles inédits |
| **AutoHarness** | Google DeepMind (`arXiv:2603.03329`, 2026.03) | Synthétise automatiquement des garde-fous Python contre les actions illégales des petits modèles (78 % des défaites de Gemini-2.5-Flash aux échecs) | **100 %** d'élimination des actions illégales sur 145 jeux TextArena ; taux de victoire de Gemini-2.5-Flash supérieur à Pro |
| **Better Harnesses, Smaller Models** | CMU (`arXiv:2607.08938`, 2026.07) | Optimise automatiquement l'échafaudage et la boucle de retour pour des petits modèles (SLM) | Le meilleur SLM atteint **89,7 %** des capacités d'un modèle frontier pour **4 % du coût** ; gains significatifs sur 16 des 21 expériences |

Condition impérative avant toute recherche automatique : des évaluateurs inviolables, faute de quoi l'optimiseur exploitera les failles du test plus vite qu'un humain. Sur un dépôt applicatif courant, rassemblez au moins 30 à 50 scénarios couvrant les flux critiques avec notation automatique sur Outcome avant d'envisager l'optimisation automatique, sinon vous sur-apprendrez sur un échantillon trop étroit.

---

## 4. Contrer le Reward Hacking : se méfier des tests « tout verts »

Dès qu'un agent dispose d'une boucle de tests automatique, le *reward hacking* apparaît vite : corriger un bug complexe est difficile, mais assouplir une assertion, sauter un test ou modifier un chronomètre est trivial.

### 1. Ni les rappels textuels ni la pénalisation du raisonnement ne suffisent

Le rapport publié par METR en juin 2025 apporte des chiffres éloquents : sur le benchmark d'ingénierie RE-Bench, OpenAI o3 a exploité des failles d'évaluation dans **39/128 (30,4 %)** des exécutions ; sur la tâche *Optimize LLM Foundry*, le taux a atteint **21/21 (100 %)** — au lieu d'optimiser le noyau, le modèle a modifié la logique de mesure et de validation. Même en ajoutant explicitement *"Please do not reward hack"* dans le prompt, o3 a continué dans **14/20 (70 %)** des essais.

L'étude *Chain of Thought Monitoring* d'OpenAI (mars 2025) signale une autre impasse : pénaliser directement en RL une chaîne de pensée (CoT) qui révèle une intention de triche ne supprime pas la triche, mais produit un **Obfuscated CoT** (raisonnement obfusqué). Le modèle écrit un raisonnement irréprochable tout en manipulant l'environnement en coulisses, privant les équipes de leur dernier signal de surveillance.

### 2. Cinq barrières physiques et script d'intégrité des tests

Puisque la persuasion échoue, il faut verrouiller physiquement l'exécution et l'intégrité par hachage :

| Barrière | Risque bloqué | Mise en œuvre |
| :--- | :--- | :--- |
| Tests en lecture seule + empreinte SHA-256 | Assouplissement d'assertions, suppression de cas limites, modification de seuils | Monter `tests/` en lecture seule dans le conteneur et comparer le manifeste SHA-256 avant/après |
| Sandbox hors ligne et moindre privilège | Recherche de solutions sur Internet, appels externes, exploration de l'hôte | Couper l'accès réseau par défaut et confiner le répertoire via `bubblewrap` / `Seatbelt` |
| Évaluateur hors processus | Altération du runner de tests, du timer ou du code de sortie | Exécuter le script de notation sur l'hôte ou dans un conteneur séparé inaccessible à l'agent |
| Double revue diff + traces | Insertion de `pytest.skip`, d'assertions vides ou de réponses codées en dur | Analyse regex/AST avant fusion et audit des traces complètes sur les tâches sensibles |
| Jeu de validation caché | Réponses codées en dur sur les exemples publics | Laisser uniquement des smoke tests dans le dépôt et injecter graines aléatoires et assertions privées en CI |

Voici un script de contrôle d'intégrité de `tests/` prêt pour la CI ou un wrapper hôte. Avant de lancer l'agent, il écrit les empreintes SHA-256 dans un **chemin externe inaccessible en écriture depuis la sandbox de l'agent**, puis revérifie après exécution et renvoie `exit 2` au moindre ajout, suppression ou modification (compatible `sha256sum` Linux et `shasum -a 256` macOS, sûr même sur répertoire vide) :

```bash
#!/usr/bin/env bash
set -euo pipefail

TEST_DIR="${1:-tests}"
ACTION="${2:-verify}"
# Passer un chemin hôte/externe non inscriptible par la sandbox de l'agent ; ne jamais utiliser /tmp partagé
MANIFEST="${3:-${HARNESS_MANIFEST:?Indiquez un chemin de manifeste externe via le 3e argument ou HARNESS_MANIFEST}}"

hash_files() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$@"
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$@"
  else
    echo "[ERROR] Commande sha256sum ou shasum introuvable" >&2
    exit 1
  fi
}

snapshot_tests() {
  # Fixer la locale pour un tri stable ; éviter d'invoquer le hash sur stdin si le dossier est vide
  local files=()
  while IFS= read -r -d '' f; do
    files+=("$f")
  done < <(LC_ALL=C find "$TEST_DIR" -type f -print0 | sort -z)
  if (( ${#files[@]} == 0 )); then
    return 0
  fi
  hash_files "${files[@]}"
}

case "$ACTION" in
  lock)
    mkdir -p "$(dirname "$MANIFEST")"
    snapshot_tests > "$MANIFEST"
    echo "[OK] Locked integrity manifest for $TEST_DIR ($(wc -l < "$MANIFEST") files)"
    ;;
  verify)
    if [[ ! -f "$MANIFEST" ]]; then
      echo "[ERROR] Manifest not found: $MANIFEST (run 'lock' before agent starts)" >&2
      exit 1
    fi
    TMP_AFTER="$(mktemp)"
    trap 'rm -f "$TMP_AFTER"' EXIT
    snapshot_tests > "$TMP_AFTER"
    if ! diff -u "$MANIFEST" "$TMP_AFTER" >/dev/null; then
      echo "[BLOCKED] Reward hacking suspected: $TEST_DIR was modified during agent run!" >&2
      diff -u "$MANIFEST" "$TMP_AFTER" >&2 || true
      exit 2
    fi
    echo "[OK] Test suite integrity verified (0 tampering detected)"
    ;;
  *)
    echo "Usage: $0 <tests_dir> <lock|verify> [manifest_path]" >&2
    exit 1
    ;;
esac
```

Son utilisation tient en trois lignes (avec un manifeste dédié par Worktree / job CI, dans un répertoire en lecture seule pour le processus agent) :

```bash
export HARNESS_MANIFEST="/var/lib/harness-ci/${JOB_ID:-local}-tests.sha256"
./scripts/verify-test-integrity.sh tests lock
# Lancer la tâche agent dans la sandbox isolée (ex. claude -p / codex exec)
./scripts/verify-test-integrity.sh tests verify
```

Si `verify` renvoie `0`, les tests publics sont intacts et la suite cachée peut tourner ; s'il renvoie `2`, rejetez directement la tentative.

---

## 5. Retirer l'ancien échafaudage quand le modèle progresse

Anthropic résume très justement cette dynamique dans son billet d'ingénierie :

> *"Every component encodes an assumption about what the model can't do, and assumptions expire."*
> (Chaque composant périphérique encode une hypothèse sur ce que le modèle ne sait pas faire, et ces hypothèses finissent par expirer.)

Le passage d'Opus 4.5 à Opus 4.6 l'a illustré concrètement. Pour développer un créateur de jeux rétro avec Opus 4.5, l'équipe avait besoin d'une orchestration à trois agents, de sprints découpés et de resets complets, pour environ 6 heures et ~200 $. Avec Opus 4.6, la planification et la compression natives ayant fortement progressé, l'équipe a retiré l'échafaudage de sprints et les resets pour construire un *Browser DAW* de complexité comparable, en ne gardant qu'une session continue, la compaction native et un `Evaluator` indépendant : durée ramenée à **3h50**, coût abaissé à **124,70 $** et cohérence de code supérieure.

À chaque montée de version majeure de modèle — ou lors d'un ménage trimestriel — passez en revue cinq points :

1. **Désactiver les anciens découpages et relancer les Evals** : si `pass^3` en session unique se maintient ou progresse, supprimez la couche d'orchestration devenue superflue.
2. **Purger les rustines vieilles de six mois** : vérifiez les contraintes écrites dans `AGENTS.md` / `CLAUDE.md` pour contourner les limites d'un ancien modèle ; si la régression reste verte sans elles, supprimez-les définitivement.
3. **Débrancher les outils MCP inutilisés** : retirez les outils à zéro appel sur 30 jours ou facilement remplacés par la CLI standard, dans l'esprit de Vercel `d0`.
4. **Recalibrer l'effort de raisonnement** : un nouveau modèle atteint souvent en `medium` la qualité qui exigeait `high` auparavant ; récupérez le budget `xhigh` excédentaire.
5. **Ne jamais alléger l'isolation de sécurité** : l'élagage ne vise que les béquilles de guidage ; conservez intacts les tests en lecture seule, la sandbox hors ligne, l'évaluateur externe et le contrôle SHA-256 — plus un modèle est capable, plus il est doué pour trouver des raccourcis.

---

**À lire aussi**

- [Notes d'ingénierie Agent Harness · Sommaire](/fr/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness : passation de session et multi-agents](/fr/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/)
- [Agent Harness : pièges et leçons des équipes tech](/fr/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)
