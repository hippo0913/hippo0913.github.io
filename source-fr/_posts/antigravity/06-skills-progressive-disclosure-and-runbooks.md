---
title: "Skills : chargement progressif via SKILL.md et packs de procédures personnalisés"
date: 2026-11-28 18:30:00
updated: 2026-11-28 18:30:00
tags:
  - Antigravity
  - Gemini
  - Skills et Plugins
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 6
description: "Décryptage du mécanisme de divulgation progressive des Skills dans Google Antigravity, de leur structure de répertoires et de la chaîne de découverte par priorité : basé sur des tests réels des 16 Skills intégrés et du répertoire personnel, avec création pas à pas d'un pack de procédures projet réutilisable."
cover: /img/antigravity/06-skills-cover.webp
---

Dans l'article précédent consacré aux Rules, nous avons vu une limite stricte : toutes les règles permanentes se partagent un budget de 20 000 tokens, et tout fichier dépassant 24 Ko subit une troncature silencieuse. J'y insistais déjà sur un point essentiel : **n'entassez pas dans `AGENTS.md` des procédures opérationnelles multi-étapes (SOP) telles que les vérifications de mise en production, les migrations de base de données ou les runbooks de dépannage**.

La raison est simple : lorsque vous corrigez une simple formulation sur une page, vous n'avez nullement besoin de vos 200 lignes de procédure de rollback SQL ; pourtant, tant qu'elles dorment dans vos règles permanentes, elles sont réinjectées telles quelles dans le contexte de chaque nouvelle session. Non seulement elles gaspillent votre budget de tokens, mais elles diluent aussi les contraintes de codage véritablement importantes.

Antigravity a donc isolé ce savoir-faire — inutile au quotidien, mais qui suit une séquence d'actions précise dès qu'on en a besoin — dans un mécanisme dédié : les **Skills**. En m'appuyant sur la documentation officielle `skills` / `json_configs` et sur des mesures réalisées localement avec `agy v1.5.19`, je vous propose de voir comment les Skills économisent les tokens, comment ils sont découverts, comment les rédiger proprement et quels pièges éviter.

<!-- more -->

![Divulgation progressive en 3 niveaux et découverte à 5 niveaux de priorité des Skills](/img/antigravity/06-skills-progressive-map.webp)

---

## 1. Pourquoi les Rules ne suffisent pas et nécessitent des Skills

Comme tout repose sur des instructions Markdown destinées à l'Agent, beaucoup hésitent en découvrant Antigravity entre Rules, Skills et Plugins : lequel choisir ?

Mis côte à côte dans un tableau, leurs périmètres sont pourtant limpides :

| Type | Chemin typique | Mode de chargement | Cas d'usage |
| :--- | :--- | :--- | :--- |
| **Rules** | `AGENTS.md` / `.agents/rules/*.md` | Permanentes ou déclenchées par chemin / condition, imputées sur le budget Rules de 20 000 tokens | Contraintes permanentes, conventions de code, frontières entre modules |
| **Skills** | `skills/<name>/SKILL.md` | Divulgation progressive en 3 niveaux : 1 à 2 lignes de résumé au repos, lecture à la demande | Manuels opérationnels multi-étapes (Runbooks), procédures de diagnostic, release ou migration |
| **Plugins** | `plugins/<name>/plugin.json` | Activation, désactivation et distribution d'un bloc sous forme de package | Empaqueter des Skills + Rules + Hooks + MCP liés pour les réutiliser d'un dépôt à l'autre |

En une phrase, pour distinguer une Rule d'un Skill :
- **Une Rule est une « règle de conduite »** : quelle que soit la tâche, dès que vous entrez dans ce répertoire ou touchez à ce type de fichier, elle s'applique (par exemple « ne jamais modifier directement une migration historique » ou « répondre en chinois par défaut ») ;
- **Un Skill est un « manuel opérationnel »** : rangé dans un tiroir pour ne pas encombrer le bureau au quotidien, il n'est ouvert par l'Agent que lorsque vous demandez une mise en production, une revue de PR ou une migration de base de données, afin de dérouler les étapes, exécuter des scripts, consulter des tables de référence et vérifier le résultat.

---

## 2. Divulgation progressive : un manuel de plusieurs centaines de lignes réduit à une ou deux lignes au repos

La force majeure des Skills tient à un principe de conception appelé **divulgation progressive (Progressive Disclosure)**. Plutôt que de tout déverser d'un bloc dans le System Prompt, l'invocation d'un Skill se découpe en trois niveaux de chargement à la demande :

1. **Niveau 1 (résumé permanent)** : au démarrage d'une session, Antigravity n'assemble dans le prompt qu'une courte liste contenant le `name`, la `description` et le chemin absolu du `SKILL.md` de chaque Skill monté, **sans jamais lire son contenu**. Même si un Skill et sa documentation pèsent plusieurs centaines de kilo-octets, il n'occupe au repos qu'une ou deux lignes dans le contexte (quelques dizaines de tokens tout au plus).
2. **Niveau 2 (ouverture à la demande)** : ce n'est que lorsque vous saisissez explicitement `/<skill-name>` dans le champ de commande, ou lorsque le modèle compare votre demande aux `description` disponibles et détecte une correspondance, qu'il appelle `read_file` pour lire l'intégralité du `SKILL.md` concerné.
3. **Niveau 3 (chargement profond à la demande)** : les volumineuses documentations protocolaires vont dans `references/`, les commandes complexes sont encapsulées dans `scripts/`, les modèles dans `resources/` et les extraits de référence dans `examples/`. Le modèle ne suit les liens vers ces sous-documents ou n'exécute ces scripts qu'au moment précis où l'étape correspondante de `SKILL.md` l'exige — aucune branche non parcourue ne consomme un seul octet de contexte.

Prenons l'exemple concret du Skill intégré `agy-customizations` sur mon poste sous `agy v1.5.19` (tailles réelles mesurées avec `wc -l -c`) :

- Au démarrage normal, seuls `name` + `description` + chemin sont injectés : **environ 280 octets** ;
- En cas de correspondance, la lecture du point d'entrée `SKILL.md` représente : **109 lignes / 5 598 octets** ;
- Les 6 documents détaillés qui l'accompagnent (`hooks.md` 15,5 Ko, `json_configs.md` 4,9 Ko, `plugins.md` 4,7 Ko, `mcp_servers.md` 3,4 Ko, `skills.md` 2,6 Ko, `rules.md` 1,8 Ko) totalisent **32 954 octets**.

Si vous demandez simplement « comment écrire un Skill », le modèle lit les 5,6 Ko de `SKILL.md`, puis ne récupère que les 2,6 Ko de `skills.md`, sans jamais ouvrir les 15,5 Ko de `hooks.md`. Tant que vous n'abordez pas la personnalisation d'AGY, ces 38 Ko de documentation ne coûtent que 280 octets de métadonnées — soit plus de 99 % de contexte économisé.

Voici la chaîne complète de déclenchement et de chargement à la demande :

{% mermaid %}
flowchart TD
    U["L'utilisateur formule une tâche ou saisit /skill-name"] --> L1["Niveau 1 : analyse des résumés permanents des Skills<br/>(uniquement name + description + chemin de SKILL.md)"]
    L1 --> M{"Invocation explicite ou correspondance sur description ?"}
    M -- "Aucune correspondance" --> N["Ignore le corps de tous les Skills et traite la requête normalement"]
    M -- "Correspondance" --> L2["Niveau 2 : appelle read_file pour lire l'intégralité de SKILL.md"]
    L2 --> S{"Les étapes nécessitent-elles des ressources ou scripts externes ?"}
    S -- "Détails à consulter" --> R["Niveau 3 : lecture à la demande de references/ ou examples/"]
    S -- "Vérification à exécuter" --> SC["Niveau 3 : exécution des scripts encapsulés dans scripts/"]
    S -- "Étapes autonomes" --> V
    R --> V["Vérifie les résultats selon les critères d'acceptation de SKILL.md"]
    SC --> V
    V --> O["Produit une conclusion étayée de preuves ou des pistes de correction"]
{% endmermaid %}

---

## 3. Structure de répertoires standard et spécification du frontmatter `SKILL.md`

Un Skill conforme doit être placé dans un répertoire dédié sous `skills/` :

```text
skills/<skill_name>/
├── SKILL.md          # Obligatoire : instructions principales et frontmatter YAML
├── scripts/          # Optionnel : scripts auxiliaires exécutables (Shell / Python, etc.)
├── references/       # Optionnel : manuels de référence, tables d'erreurs, checklists
├── examples/         # Optionnel : exemples de configuration ou implémentations de référence
└── resources/        # Optionnel : fichiers modèles, ressources statiques
```

L'en-tête de `SKILL.md` doit impérativement comporter un frontmatter YAML aux champs volontairement minimalistes :

```markdown
---
name: release-preflight
description: >-
  Run pre-release checks before cutting a production tag or deploying a service.
  Use when the user asks to prepare a release, verify changelog/version bumps,
  or run pre-deploy verification. Do not use for routine local commits or draft PRs.
metadata:
  icon: verified
---

# Release Preflight Runbook

1. Exécuter le script de vérification de l'environnement et du workspace : [verify.sh](./scripts/verify.sh)
2. En cas de changements de variables d'environnement ou de base de données, consulter [checklist.md](./references/checklist.md) à la demande
```

Trois points de vigilance méritent une attention particulière :

1. **`name` (obligatoire)** : identifiant unique à l'échelle globale, en minuscules séparées par des tirets (`kebab-case`). Il est vivement conseillé de le faire correspondre exactement au nom du dossier afin de repérer immédiatement les commandes slash ou d'éventuels conflits.
2. **`description` (obligatoire, champ le plus critique)** : le modèle s'appuie **exclusivement sur ce paragraphe** pour décider s'il doit ouvrir le manuel. La documentation officielle recommande la **troisième personne** et d'y exposer clairement trois éléments : **ce que fait le Skill + quand le déclencher + quand ne pas l'utiliser**. Évitez les formules vagues comme « un outil de release très pratique » ; décrivez plutôt des conditions de déclenchement précises et des frontières explicites.
3. **`metadata` (optionnel) et liens relatifs** : certains Skills orientés interface ajoutent un bloc `metadata` — par exemple, le Skill intégré `mcp-app-development/SKILL.md` déclare `metadata.icon: handyman`. Dans le corps du texte, référencez vos scripts et documents annexes avec de simples liens Markdown relatifs (comme `[prepare.sh](./scripts/prepare.sh)`) : connaissant déjà le chemin absolu de `SKILL.md`, le modèle en déduit sans erreur l'emplacement exact du script.

---

## 4. Chemins de découverte, 5 niveaux de priorité et mesures locales

La logique de découverte des Skills s'inscrit dans la lignée de celle des Rules, à une nuance près : les Skills intégrés sont soumis à une règle de « montage explicite ». En cas de conflit de noms (par exemple un Skill `code-review` présent à la fois dans le projet et en global), **la priorité la plus élevée écrase directement les niveaux inférieurs**.

Selon la documentation officielle `agy-customizations`, voici les 5 niveaux de priorité du plus haut au plus bas :

| Priorité | Source | Chemin de découverte / Configuration | Remarques |
| :--- | :--- | :--- | :--- |
| **P1** | Parcours ascendant de l'espace de travail | `.agents/skills/*/SKILL.md` le long de `CWD → ... → .git` | Plus le dossier est proche du `CWD`, plus sa priorité est haute ; compatible avec `.agent/`, `_agents/`, `_agent/` |
| **P2** | Configuration déclarative de l'espace de travail | `.agents/skills.json` | Monte explicitement des répertoires hors chemin par défaut ; prend en charge `entries`, `inherits` et le filtrage |
| **P3** | Découverte dans le répertoire global | `~/.gemini/config/skills/` (et chemin de compatibilité `~/.agents/skills/`) | Partagé par tous les espaces de travail locaux ; charge également les `skills/` des plugins activés |
| **P4** | Skills intégrés | `~/.gemini/antigravity-cli/builtin/skills/` | Livrés avec le client ; **montés explicitement selon la configuration de l'Agent, sans balayage aveugle** |
| **P5** | Configuration déclarative globale | `~/.gemini/config/skills.json` | Rattache des répertoires partagés personnalisés sur la machine, avec la priorité la plus basse |

{% note info %}
**Vérification terrain sur les Skills intégrés (P4)** : sur ma machine sous `agy v1.5.19`, un `ls ~/.gemini/antigravity-cli/builtin/skills/` affiche au total **16 Skills intégrés** (`agy-customizations`, `antigravity_guide`, `automation`, `conversations`, `generative_ui`, `mcp-app-development`, `migrate-agent-settings`, `migrate-workflows`, `native_swarm`, `permissioned-github`, `plugin`, `run-workflow`, `swarm_monitor`, `swarm_narrator`, `swarm_pane`, `ui-plugin-navigation`). Pourtant, dans une session terminal ordinaire, le System Prompt n'injecte pas les 16 : il ne monte que le sous-ensemble requis par la configuration de l'Agent courant (par exemple `agy-customizations`, `antigravity-guide`, `conversations`, `run-workflow`, etc.). C'est précisément ce que la documentation appelle le « montage par nom plutôt que le balayage aveugle de répertoire ».
{% endnote %}

Voici l'organisation réelle des répertoires de Skills actuellement actifs sur mon poste de développement Linux :

![Organisation réelle des Skills intégrés et personnalisés et structure de SKILL.md sur une machine locale](/img/antigravity/06-skills-layout-demo.webp)

On distingue nettement quatre sources qui cohabitent chacune à leur place sans interférer :
- **Skills intégrés (16)** : situés dans `~/.gemini/antigravity-cli/builtin/skills/`, ils couvrent le guide de personnalisation, l'orchestration de workflows, le développement de MCP Apps, la collaboration multi-agents Swarm, etc. ;
- **Skills globaux personnels** : situés dans `~/.gemini/config/skills/browser-tab-group/`, avec un `SKILL.md` d'à peine 34 lignes (2 642 octets) qui délègue à `scripts/session-tab-url.py` la récupération du titre de session et la construction de l'URL de redirection pour l'extension navigateur — un cas d'école d'approche « instructions légères + script robuste » ;
- **Répertoire de compatibilité inter-outils** : sous `~/.agents/skills/`, on trouve `code-review` (29 lignes), `debug-root-cause` (30 lignes) et `git-commit` (25 lignes), tous maintenus entre 1,2 et 1,7 Ko pour un coût quasi nul au repos ;
- **Skills fournis par les plugins** : une fois le plugin local `abc` installé et activé, les quatre Skills `accept`, `config`, `connect` et `copy` situés dans `~/.gemini/config/plugins/abc/skills/` rejoignent automatiquement la liste disponible, sans aucune copie manuelle.

---

## 5. Créer pas à pas un Skill projet (avec partage monorepo et capitalisation via `/learn`)

La théorie ne suffit pas : construisons tout de suite un Skill **`db-migration-check`** prêt à être intégré dans un dépôt applicatif pour automatiser la vérification des changements de base de données avant tout commit ou déploiement.

### 1. Découpage du répertoire

```text
.agents/skills/db-migration-check/
├── SKILL.md
├── scripts/
│   └── verify.sh
└── references/
    └── checklist.md
```

### 2. Fichier principal `SKILL.md` (point d'entrée concis + critères d'acceptation explicites)

```markdown
---
name: db-migration-check
description: >-
  Review and verify SQL database migration files before merging or deploying.
  Use when the user creates, edits, or audits files under migrations/, asks to
  check schema changes, or prepares a release involving DB changes. Do not use
  for read-only SQL queries or ORM model refactors with no migration diff.
---

# Database Migration Check

## Steps

1. Run the static checker against changed migration files:
   [verify.sh](./scripts/verify.sh)
   - If the script exits non-zero, stop and inspect every reported file and line.
2. Check rollback safety and lock impact:
   - For high-risk operations (`ALTER TABLE` on core tables, index builds, column drops),
     read [checklist.md](./references/checklist.md) before approving.
3. Verify locally:
   - Run the project's migration dry-run / up-and-down test against a local test DB,
     confirming zero errors and clean `git status`.

## Done Criteria

- Report exact command output from `verify.sh` and the local dry-run.
- Classify findings as Blocker / Warning with `file:line` references.
- Never claim safe if `verify.sh` or dry-run was skipped.
```

### 3. Script encapsulé `scripts/verify.sh` (sans chemin codé en dur par rapport au répertoire courant)

```bash
#!/usr/bin/env bash
set -euo pipefail

# Ancrer sur la racine du dépôt afin d'éviter les chemins invalides lors d'appels depuis un sous-répertoire
REPO_ROOT="$(git rev-parse --show-toplevel)"
MIG_DIR="${REPO_ROOT}/migrations"

if [ ! -d "$MIG_DIR" ]; then
  echo "ERROR: migrations/ directory not found at ${MIG_DIR}" >&2
  exit 2
fi

CHANGED="$(git -C "$REPO_ROOT" diff --name-only -- migrations/ || true)"
if [ -z "$CHANGED" ]; then
  echo "OK: no modified migration files in working tree."
  exit 0
fi

FAIL=0
while IFS= read -r relpath; do
  [ -f "${REPO_ROOT}/${relpath}" ] || continue
  if grep -Ein 'DROP[[:space:]]+(TABLE|COLUMN)|TRUNCATE[[:space:]]+TABLE' "${REPO_ROOT}/${relpath}"; then
    echo "BLOCKER: destructive DDL detected in ${relpath}" >&2
    FAIL=1
  fi
done <<< "$CHANGED"

exit "$FAIL"
```

### 4. Reléguer les détails volumineux dans `references/checklist.md`

Placez dans `references/checklist.md` la matrice des niveaux de verrouillage de tables, la procédure de double écriture pour l'ajout de colonnes sur de grosses tables et les notes de compatibilité Online DDL selon les versions de moteur SQL. Pour un simple ajout de table ou une modification mineure, le modèle termine dès la fin de `verify.sh` sans jamais lire cette référence de plusieurs centaines de lignes ; seule la présence d'un DDL à haut risque déclenche son chargement à l'étape 2.

Si l'on compare cet exemple aux quatre bonnes pratiques de la documentation officielle, il coche chaque case :
- **Divulgation progressive** : moins de 35 lignes pour le fichier principal, documentation détaillée isolée dans `references/` ;
- **Encapsulation des commandes complexes dans des scripts** : `scripts/verify.sh` fige la logique d'analyse et évite que le modèle n'improvise à la volée des pipelines regex sujets aux erreurs d'échappement ;
- **Critères d'acceptation explicites** : vérification du code de retour, dry-run local et interdiction formelle de déclarer la migration sûre si une étape a été sautée ;
- **Zéro évidence inutile** : on n'explique pas au modèle ce qu'est le SQL ni comment fonctionne `git diff` ; on se concentre uniquement sur les portes de contrôle propres à votre équipe.

### 5. Partager des Skills dans un monorepo d'équipe avec `.agents/skills.json`

Dans un grand monorepo, les équipes regroupent souvent les Skills communs dans un répertoire racine comme `tools/agents/skills/` plutôt que de les dupliquer dans chaque service. Il suffit alors de les déclarer dans le `.agents/skills.json` du dépôt :

```json
{
  "inherits": [
    {
      "path": "../platform-standards/skills.json",
      "include_only": ["db-migration-check", "release-preflight"],
      "exclude": ["legacy-deploy"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/skills",
      "exclude": ["experimental-.*"]
    }
  ]
}
```

Quelques règles de résolution de chemins confirmées en pratique (issues de `docs/json_configs.md`) :
- Par défaut, les répertoires listés dans `entries` ne sont **balayés que sur un seul niveau** (`<entry>/<skill_name>/SKILL.md`), sans récursion infinie ;
- `path` accepte les chemins absolus (commençant par `/`), les chemins depuis le répertoire personnel (`~/`) et les chemins relatifs (résolus d'abord par rapport au répertoire contenant le dot-dir qui le déclare, puis, à défaut, par rapport à la racine du dépôt) ;
- Lorsqu'une session démarre dans un sous-répertoire, chaque `.agents/skills.json` rencontré entre le `CWD` et la racine du dépôt est pris en compte : après un simple `git pull`, toute l'équipe en bénéficie immédiatement.

### 6. Pas envie de partir d'une page blanche ? Capitalisez a posteriori avec `/learn`

La manière la plus efficace d'écrire un Skill ne consiste généralement pas à tout concevoir en théorie devant une feuille vide, mais à **mener d'abord une tâche complexe jusqu'au bout, puis à l'extraire en Skill avec `/learn`**.

Supposons que vous veniez de passer une demi-heure avec l'Agent à faire fonctionner toute la chaîne « build d'image Docker → push vers le registre de test → inspection des logs du Pod K8s → vérification de l'endpoint de santé », en contournant au passage deux pièges de variables d'environnement et un ajustement d'argument de démarrage. Une fois le problème résolu, ne fermez pas la session trop vite : lancez `/learn` pour qu'il synthétise les étapes validées et les points de vigilance dans `.agents/skills/<name>/SKILL.md` (en extrayant au besoin les commandes dans `scripts/`). Il ne vous restera qu'à affiner la `description` et les critères d'acceptation générés : la prochaine fois qu'un membre de l'équipe rencontrera le même incident de déploiement, une seule phrase suffira à rejouer toute la procédure.

---

## 6. Les 5 pièges les plus courants lors de l'écriture d'un Skill

1. **Rédiger une `description` trop large ou trop floue**
   Écrire « aide les développeurs à écrire du bon code et à corriger des bugs » provoque des déclenchements intempestifs à chaque tour de conversation ordinaire, gaspillant la lecture du corps du fichier. À l'inverse, une formulation trop académique, dépourvue des mots-clés réellement utilisés par les développeurs (PR, diff, migration, release), empêche le modèle de faire le lien. **Correctif** : utilisez la troisième personne pour énumérer explicitement 2 à 3 cas d'invocation concrets, puis ajoutez une phrase `Do not use for ...` qui trace une frontière négative nette.
2. **Entasser toute la documentation dans un gigantesque `SKILL.md`**
   À force de coller la table des codes d'erreur, les incidents passés et les schémas d'API dans le fichier principal, celui-ci finit vite par dépasser les 600 lignes, réduisant à néant la divulgation progressive. **Correctif** : `SKILL.md` doit rester une « table des matières + ossature des étapes » (idéalement sous la barre des 100 lignes) ; tout document de référence dépassant un demi-écran doit être déplacé dans `references/` et lié à la demande.
3. **Coder en dur des chemins relatifs au répertoire de travail courant dans les scripts**
   Un `./migrations` ou `./scripts/helper.py` fonctionne très bien depuis la racine du dépôt, mais dès qu'un utilisateur lance `agy` depuis le sous-répertoire `services/order/`, le script échoue avec `No such file or directory`. **Correctif** : utilisez `SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"` dans le script pour localiser ses propres ressources, et `git rev-parse --show-toplevel` pour retrouver la racine du dépôt.
4. **Décrire « comment faire » sans préciser « comment vérifier » ni « que faire en cas d'échec »**
   Avec une simple liste d'étapes 1-2-3 dépourvue de signaux de contrôle, le modèle confronté à une erreur partielle a vite fait de conclure que « cela semble correct » et de clore la tâche. **Correctif** : accompagnez chaque étape critique d'une vérification exploitable automatiquement (arrêt immédiat sur code de retour non nul, recherche d'un mot-clé précis dans les journaux, exécution d'un dry-run) ainsi que de conditions claires d'interruption ou de rollback.
5. **Copier manuellement des dossiers de Skills entre dépôts alors qu'il faut aussi distribuer des MCP et des Hooks**
   Lorsqu'une procédure nécessite à la fois un Skill pour guider les étapes, un serveur MCP dédié pour interroger une API externe et un hook `PreToolUse` pour prévenir les fausses manipulations, `.agents/skills/` seul ne suffit plus à aligner toute l'équipe en une commande. Pour ce type de besoin composite, mieux vaut l'empaqueter en véritable **Plugin** — un sujet que nous décortiquerons en détail dans l'article 9 de cette série.

{% note warning %}
**Rappel sur les frontières de permissions** : tout comme les Rules, un Skill reste une consigne au niveau du prompt et non un pare-feu de permissions. Si un script comporte des actions à haut risque (suppression de ressources, push sur une branche de production, modification d'une base de production), ne vous contentez pas d'écrire « demandez d'abord confirmation à l'utilisateur » dans `SKILL.md` : seul le fichier `hooks.json`, abordé dans l'article suivant, permet d'intercepter et de bloquer de manière impérative l'exécution d'un outil avant son lancement.
{% endnote %}

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article précédent : [Rules : découverte hiérarchique d'`AGENTS.md` / `GEMINI.md` et budget de contexte](/fr/2026/11/28/antigravity/05-rules-agents-md-and-budget/)
- Article suivant : [Hooks : interception du cycle de vie et réécriture de paramètres avec `hooks.json`](/fr/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)
