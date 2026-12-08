---
title: "Google Antigravity (AGY) vs Claude Code : guide pratique de choix et de cohabitation"
date: 2026-12-08 12:15:00
updated: 2026-12-08 12:15:00
tags:
  - Antigravity
  - Claude Code
  - Ingénierie
  - Workflow et prise en main
categories:
  - Guide Pratique Antigravity
description: "Comparatif terrain approfondi entre Google Antigravity (AGY) et Claude Code après un usage intensif : 8 axes d'ingénierie décortiqués (formats produit, budget Rules/Skills, réécriture par Hooks, orchestration multi-agents, sandbox OS), arbre de décision par scénario et architecture de cohabitation sans conflit dans un même dépôt."
cover: /img/antigravity/agy-vs-claude-code-cover.webp
---

Ce blog compte désormais deux séries pratiques d'envergure comparable : d'un côté, 43 articles consacrés à **Claude Code** (prise en main approfondie + pièges rencontrés en production) ; de l'autre, 21 articles dédiés à **Google Antigravity (AGY)** (décryptage des modules officiels + ingénierie sur poste local). Et précisément parce que j'ai utilisé ces deux outils au long cours comme compagnons principaux sur de vrais dépôts, la question qui revient le plus souvent n'est plus « comment l'installer ? », mais une interrogation bien plus concrète :

> **Entre Google Antigravity et Claude Code, lequel choisir ? Si j'en ai déjà configuré un, vaut-il la peine de basculer — ou faut-il carrément utiliser les deux ensemble ?**

Pas question ici de réciter les brochures marketing ni de jouer au match « qui écrase qui ». En partant de mon ressenti réel — **écrire du code au quotidien, piloter des projets et faire tourner des automatisations de longue durée** —, cet article clarifie trois points :

1. **Un comparatif terrain sans concession sur 8 axes d'ingénierie** (pour mettre à nu les différences de fond souvent masquées par les slogans) ;
2. **Un arbre de décision concret** (dans quels scénarios AGY est le plus fluide, où Claude Code reste plus solide, et quand le duo offre le meilleur rendement) ;
3. **Une architecture de cohabitation sans conflit dans un même dépôt** (comment unifier `AGENTS.md` + `CLAUDE.md`, Skills, MCP et Hooks autour d'une source unique de vérité afin d'éviter de maintenir deux configurations qui finissent par diverger).

<!-- more -->

---

## 1. Comparatif terrain sur 8 axes d'ingénierie

En surface, les deux outils se ressemblent beaucoup : chacun propose une CLI terminal, le support MCP, des Rules/Skills/Hooks et du multi-agent. Mais dès qu'on les fait tourner plusieurs semaines sur des dépôts multiples, de l'automatisation CI et des tâches à long contexte, leurs philosophies de conception divergent nettement :

| Axe de comparaison | Google Antigravity (AGY) | Claude Code | Différence ressentie sur le terrain |
| :--- | :--- | :--- | :--- |
| **Format produit et points d'entrée** | Quatre interfaces unifiées : CLI `agy` + application de bureau Antigravity 2.0 + IDE autonome + SDK Python, partageant une même configuration | Centré sur la CLI `claude`, accompagné d'extensions VS Code / JetBrains, Desktop, Web et Remote Control | AGY offre une intégration plus poussée entre supervision multi-sessions sur bureau et IDE natif ; Claude Code brille par sa légèreté en pur terminal et la maturité de son écosystème de plugins |
| **Découverte des règles et contrôle du budget** | Prend en charge `AGENTS.md` / `GEMINI.md` et `.agents/rules/`, plafond strict de **24 KB** par fichier, **budget explicite de 20 000 tokens avec mécanisme de dégradation** | Articulé autour de `CLAUDE.md` (global/projet/sous-répertoire) + `.claude/rules/`, avec références `@path` et mémoire automatique | AGY impose un vrai garde-fou contre les règles trop verbeuses qui saturent le contexte ; Claude Code laisse plus de liberté, mais des règles trop lourdes diluent vite l'attention |
| **Chargement des Skills et commandes** | `SKILL.md` exige un frontmatter YAML complet (un `name` manquant entraîne le rejet), avec divulgation progressive à la demande par nature | Supporte `.claude/skills/` et `.claude/commands/`, tolère l'absence de frontmatter, immense bibliothèque communautaire prête à l'emploi | Claude Code pardonne davantage à la prise en main ; la rigueur d'AGY oblige en contrepartie les équipes à rédiger des descriptions de déclenchement propres |
| **Interception et réécriture via Hooks** | `hooks.json` gère `PreToolUse` / `PostToolUse` / `Stop`, avec **réécriture directe des paramètres d'outil via `overwrite`** et `continuationActive` anti-boucle infinie | `settings.json` définit des Hooks en ligne de commande s'appuyant sur les codes de sortie et le JSON pour bloquer, injecter du contexte ou valider en fin d'étape | La réécriture sur place d'AGY (ex. ajout automatique d'options de sécurité) est très pratique ; le contrat des Hooks de Claude Code est minimaliste et bénéficie du plus grand nombre de modèles communautaires |
| **Orchestration multi-agents** | Trois niveaux gradués : `Subagents` (délégation légère) + `/swarm` (tableau partagé multi-rôles) + `run_workflow` (scripts Python d'orchestration), avec isolation d'espace de travail `inherit`/`branch`/`share` | `Agent` intégré / sous-agents personnalisés `.claude/agents/`, avec isolation `isolation: "worktree"` et exécution en arrière-plan | Les deux excellent pour le parallélisme classique ; dès qu'il faut de **l'orchestration programmable** (fan-out / agrégation / pipelines multi-étapes), `run_workflow` et `/swarm` donnent un net avantage à AGY |
| **Planification et automatisation en arrière-plan** | `/schedule` intégré (minuteur ponctuel + Cron) et services résidents `sidecar.json`, complétés par le mode headless `agy -p` | `/loop` intégré et Scheduled Tasks, mode headless `claude -p`, plus modèles officiels GitHub Actions / GitLab CI | AGY est idéal pour attacher une attente asynchrone ou un Sidecar directement depuis une session ; Claude Code propose des intégrations CI/CD officielles prêtes à brancher |
| **Sandbox de sécurité et moteur de permissions** | Arbre de règles `Deny > Ask > Allow` + sandbox terminal OS native (isole par défaut le réseau et les écritures hors espace de travail, élévation ponctuelle par commande via `BypassSandbox`) | Listes blanches/noires fines + modes de permissions multi-niveaux (Default / Plan / AcceptEdits / Bypass) + mode sandbox | L'approche d'AGY (« exécution automatique en sandbox par défaut, élévation limitée à une seule commande ») réduit nettement les fenêtres de confirmation en continu ; la granularité de Claude Code reste très lisible en audit d'équipe |
| **Extensibilité et interface programmable** | SDK Python asynchrone officiel `google-antigravity`, permettant de consommer en streaming les `thoughts` et des `tool_calls` fortement typés pour les assertions | Claude Agent SDK + `claude -p --output-format stream-json` | Pour embarquer l'Agent dans une suite d'évaluation interne ou un orchestrateur métier, les flux `tool_calls` typés d'AGY évitent beaucoup de code de collage |

{% note info %}
**Ne confondez pas « migration » et « choix d'outil »** : si vous avez déjà décidé de migrer définitivement de Claude Code / Cursor vers AGY, le tableau de correspondance des fichiers, les pièges de renommage d'outils et la procédure réversible en 4 étapes via `migrate-agent-settings` sont déjà entièrement détaillés dans [Développement avec le SDK Python et guide complet de migration depuis Claude Code](/fr/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/). Cet article répond à deux autres questions : « comment choisir ? » et « comment bien utiliser les deux ensemble ? ».
{% endnote %}

---

## 2. Arbre de décision pratique : quand choisir lequel ?

Plutôt que de chercher « lequel obtient la meilleure note globale », tranchez directement à partir du type de workflow qui domine votre semaine :

{% mermaid %}
flowchart TD
    START["Définir votre scénario principal"] --> Q1{"Besoin clé : sessions multiples en parallèle /<br/>orchestration Python / longues tâches en sandbox native ?"}
    Q1 -->|"Oui"| AGY["Outil principal : Google Antigravity (AGY)<br/>avec /swarm · run_workflow · Desktop 2.0"]
    Q1 -->|"Non"| Q2{"Besoin clé : refactoring profond sur un dépôt /<br/>CLI ultra-rapide / CI GitHub Actions prête à l'emploi ?"}
    Q2 -->|"Oui"| CC["Outil principal : Claude Code<br/>avec CLAUDE.md · Worktree Subagents · modèles CI"]
    Q2 -->|"Non"| Q3{"Habitudes variées dans l'équipe, ou besoin de<br/>revue croisée multi-modèles / complémentarité de quotas ?"}
    Q3 -->|"Oui"| DUAL["Architecture de cohabitation dans un même dépôt<br/>Règles partagées + adaptateurs fins + revue croisée"]
    Q3 -->|"Non"| TRIAL["Tester chacun 3 jours sur des tâches réelles dans un même dépôt<br/>Trancher selon le taux de succès et les interruptions manuelles"]
{% endmermaid %}

### 1. Les 4 scénarios où privilégier Google Antigravity (AGY) comme outil principal

- **Boucles autonomes de longue durée sans surveillance** : modifier le code, lancer le build local, pousser en ligne, surveiller GitHub Actions via `/schedule`, puis ouvrir Chrome DevTools après déploiement pour vérifier le rendu. La sandbox terminal par défaut d'AGY laisse passer 90 % des commandes de lecture et de build local sans aucune fenêtre de confirmation — nul besoin de rester devant l'écran à valider chaque étape.
- **Orchestration lourde multi-agents et pipelines** : traduire en parallèle un article long vers 6 langues tout en exécutant une porte de contrôle uniforme, ou utiliser `run_workflow` pour lancer un audit en éventail sur des dizaines de modules et agréger le rapport.
- **Suivi simultané de plusieurs projets sur plusieurs interfaces** : Antigravity 2.0 Desktop, Remote Control et l'IDE autonome partagent un seul répertoire `~/.gemini/config/`, ce qui rend le passage du terminal au bureau pour suivre des sessions parallèles parfaitement fluide.
- **Intégration de l'Agent dans des évaluations automatisées en Python** : poser des assertions directement sur les bornes des `tool_calls` via le SDK `google-antigravity` est bien plus fiable que de parser soi-même la sortie standard d'une CLI.

### 2. Les 4 scénarios où privilégier Claude Code comme outil principal

- **Raisonnement profond et gros refactorings sur des bases de code complexes** : pour démêler une logique métier répartie sur des dizaines de fichiers, traquer un bug de concurrence subtil ou refondre une architecture en une passe, les modèles Claude restent dans le peloton de tête sur la maîtrise des cas limites et la prudence des modifications.
- **Minimalisme pur terminal + écosystème communautaire déjà en place** : si votre équipe dispose déjà de `CLAUDE.md` bien rodés, de Skills communautaires et de l'action officielle `claude-code-action` (revue et correction automatiques de PR GitHub), rien ne justifie de renverser une chaîne qui tourne déjà très bien.
- **Rythme d'interaction fin et progressif** : si vous aimez avancer par petits pas dans le terminal, en passant régulièrement en Plan Mode pour valider la conception avant de déclencher l'exécution, le tempo de Claude Code est particulièrement agréable.
- **Branchement natif CI/CD** : la documentation d'intégration avec GitHub Actions, GitLab CI et Slack est complète, ce qui minimise la friction lors du déploiement en équipe.

### 3. Quand la cohabitation des deux outils devient-elle le choix le plus rentable ?

Dès que votre développement quotidien repose fortement sur le codage assisté par IA, un outil unique finit presque toujours par buter sur deux plafonds : **les limites de quota/débit** et **les angles morts cognitifs d'un modèle unique**. Utiliser l'un pour construire et l'autre comme relecteur indépendant et solution de secours sur les quotas rapporte souvent bien plus, à la marge, que de chercher à optimiser un seul outil à 100 %.

---

## 3. Architecture de cohabitation sans conflit dans un même dépôt (Single Source of Truth)

Si beaucoup abandonnent le double outil au bout de deux semaines, la raison est presque toujours la même : **le dépôt empile `AGENTS.md`, `CLAUDE.md`, `.agents/skills/`, `.claude/skills/` et deux jeux de Hooks ; on met à jour un côté en oubliant l'autre, et les règles dérivent inexorablement.**

Un seul principe suffit à supprimer toute dérive de configuration : **les règles métier et les scripts ne s'écrivent qu'une seule fois (Single Source of Truth), tandis que les répertoires propres à chaque outil servent uniquement de fines couches d'adaptation.**

{% mermaid %}
flowchart LR
    SSOT["Source unique de vérité du dépôt<br/>docs/ai-conventions.md<br/>scripts/guard-check.py"] --> AGY_ADAPT["Adaptateur AGY<br/>AGENTS.md (référence d'index)<br/>.agents/hooks.json<br/>.agents/skills/"]
    SSOT --> CC_ADAPT["Adaptateur Claude Code<br/>CLAUDE.md (@docs/ai-conventions.md)<br/>.claude/settings.json<br/>.claude/skills/"]
    AGY_ADAPT --> RUNTIME_A["agy CLI / 2.0 / IDE"]
    CC_ADAPT --> RUNTIME_C["claude CLI / VS Code / CI"]
{% endmermaid %}

### 1. Structure de répertoires recommandée

Organisez la racine du dépôt d'équipe selon cette séparation, de sorte que toute la logique partagée vive dans des chemins indépendants des outils :

```text
your-repo/
├── docs/
│   └── ai-conventions.md          # Source unique : limites d'architecture, commandes de test, commits, zones interdites
├── scripts/
│   └── ai-guard.py                # Script garde-fou agnostique (reconnaît le JSON stdin double protocole)
├── AGENTS.md                      # Point d'entrée AGY (2 à 4 KB max, renvoie vers la convention centrale)
├── CLAUDE.md                      # Point d'entrée Claude Code (importe via @docs/ai-conventions.md)
├── .agents/
│   ├── rules/                     # Règles fines AGY déclenchées par motif glob de chemin
│   ├── skills/                    # Répertoire source partagé des Skills avec frontmatter YAML conforme
│   └── hooks.json                 # Hooks de cycle de vie AGY, invoquant scripts/ai-guard.py
└── .claude/
    ├── skills -> ../.agents/skills  # Lien symbolique ou synchro vérifiée en CI pour éviter deux SKILL.md
    └── settings.json              # Hooks et permissions Claude Code, invoquant aussi scripts/ai-guard.py
```

### 2. Rédiger `AGENTS.md` et `CLAUDE.md` comme de fins adaptateurs

**Ne copiez-collez jamais 300 lignes de règles dans deux fichiers.** Placez toutes les contraintes communes dans `docs/ai-conventions.md`, et ne conservez dans chaque point d'entrée que 15 à 30 lignes d'instructions spécifiques :

- **Exemple de `CLAUDE.md`** (en tirant parti de l'inclusion native de fichier `@` de Claude Code) :

```markdown
# Project Instructions (Claude Code)

@docs/ai-conventions.md

## Claude Code Specific
- Passer en Plan Mode avant de modifier un module critique afin d'aligner le périmètre d'impact.
- Privilégier les sous-agents en `isolation: "worktree"` pour les recherches parallèles ou refactorings isolés.
```

- **Exemple d'`AGENTS.md`** (en respectant la limite de 24 KB par fichier et la sobriété budgétaire d'AGY) :

```markdown
# Project Instructions (Antigravity)

Toutes les contraintes d'architecture, commandes de test et interdictions de mise en production sont maintenues dans `docs/ai-conventions.md` ;
avant toute modification ou publication, lire ce fichier et appliquer ses règles en priorité.

## Antigravity Specific
- Exécuter en priorité les builds et tests dans la sandbox terminal par défaut ; ne demander l'élévation que pour une commande réseau/auth isolée.
- Pour un audit en éventail multi-fichiers ou des modifications en lot, privilégier les Subagents ou `run_workflow`.
```

{% note warning %}
**Piège fréquent** : ne codez jamais en dur dans `AGENTS.md` ou `CLAUDE.md` le nom d'outil propre à l'autre plateforme (comme « appeler impérativement l'outil `Bash` » ou « utiliser `run_command` »). Exprimez uniquement **l'intention d'ingénierie et la commande de vérification** (par exemple : « exécuter `pytest tests/unit` avant commit et vérifier le code de sortie 0 »), et laissez chaque moteur choisir son outil natif.
{% endnote %}

### 3. Réutiliser les Skills et éviter l'explosion du contexte avec MCP en chargement différé

- **Maintenir un seul jeu de Skills en suivant le format le plus strict** : AGY impose que `SKILL.md` possède un frontmatter YAML complet (avec `name` strictement identique au nom du répertoire et `description` non vide), un format que Claude Code accepte nativement. En **rédigeant tous vos `SKILL.md` selon le standard AGY** dans `.agents/skills/`, puis en les exposant à `.claude/skills/` par lien symbolique ou script de synchronisation, un seul fichier sert aux deux outils.
- **Activer MCP à la demande, jamais tout en permanence** : les deux outils souffrent autant si l'on injecte dès le premier tour les schémas de centaines d'outils issus d'une dizaine de serveurs MCP. Gardez seulement 1 ou 2 serveurs MCP universels quotidiens au niveau global, et placez les serveurs spécialisés (base de données, supervision, navigateur) dans la configuration du dépôt ou derrière un proxy à chargement différé réveillé uniquement au besoin (voir [Proxy MCP à chargement différé et groupes d'onglets Chrome par session](/fr/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)).

### 4. L'astuce « double protocole » pour qu'un seul script pilote les Hooks des deux côtés

Les Hooks d'AGY et de Claude Code transmettent tous deux un JSON via `stdin`, avec de légères variations dans les noms de champs et d'outils (par exemple `run_command` d'un côté, `Bash` de l'autre). Une couche d'adaptation d'une dizaine de lignes en entrée de `scripts/ai-guard.py` suffit pour appliquer exactement la même porte de contrôle aux deux outils :

```python
import json
import sys

def normalize_hook_event(raw: dict) -> tuple[str, str]:
    """Extrait de façon uniforme (type d'action logique, commande ou chemin cible) pour AGY et Claude Code."""
    tool = raw.get("tool_name") or raw.get("tool") or ""
    tool_input = raw.get("tool_input") or raw.get("input") or {}

    if tool in ("run_command", "Bash"):
        cmd = tool_input.get("CommandLine") or tool_input.get("command") or ""
        return "shell", cmd
    if tool in ("edit_file", "write_file", "Edit", "Write", "MultiEdit"):
        target = tool_input.get("Path") or tool_input.get("file_path") or ""
        return "file_write", target
    return "other", ""

if __name__ == "__main__":
    payload = json.load(sys.stdin)
    kind, value = normalize_hook_event(payload)
    # Logique de blocage unifiée ci-dessous : ex. interdire push --force ou l'édition des secrets .env
    if kind == "shell" and "git push" in value and "--force" in value:
        print("Blocked: force-push is forbidden by project policy.", file=sys.stderr)
        sys.exit(2)
```

Cette approche double protocole simplifie grandement la maintenance en conditions réelles. Pour un déploiement complet (incluant analyse AST et protection base de données en lecture seule), consultez [Isolation projet `.agent/`, Hooks double protocole et plugins DB/Redis en lecture seule](/fr/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/).

---

## 4. 3 workflows quotidiens à fort rendement en mode double outil

Ce qui fait réellement que 1 + 1 > 2, ce n'est pas « utiliser A aujourd'hui et B demain », mais d'attribuer à chaque outil un rôle distinct au sein d'une même chaîne de livraison :

### Méthode 1 : revue de code croisée (éliminer les angles morts d'un modèle unique)

Lorsqu'un même modèle relit le code qu'il vient d'écrire, son inertie de raisonnement le conduit facilement à laisser passer des bugs aux limites. En pratique, la parade la plus simple et la plus efficace consiste à séparer les rôles :
- **L'exécutant** (AGY ou Claude Code) implémente la fonctionnalité et les tests unitaires sur une branche dédiée ;
- **Le relecteur** (l'autre outil, lancé en mode lecture seule ou avec un Skill de revue) lit directement `git diff master...HEAD` pour traquer les failles logiques, conditions de course, risques de rollback et sur-ingénierie ;
- Les remarques de revue sont renvoyées à l'exécutant pour convergence et correction.

Cette passe ne prend généralement que 2 à 3 minutes, mais elle intercepte régulièrement ces défauts vicieux où « tous les tests unitaires sont au vert mais la production casse ».

### Méthode 2 : pipelines longs confiés à AGY, refactorings cœur de métier confiés à Claude Code

- **AGY prend en charge la chaîne de livraison** : build local → réécritures en lot / traduction multilingue automatisée → commit et push → suivi CI via `/schedule` → vérification réelle dans Chrome DevTools. Grâce à la sandbox par défaut et au parallélisme multi-agents, les étapes répétitives mais chronophages passent en pilote automatique.
- **Claude Code prend en charge la conception à forte densité** : arbitrage d'architecture face à un besoin flou, refactoring progressif de gros modules historiques, refonte d'algorithmes ou de structures de données critiques.

### Méthode 3 : lissage des quotas et bascule transparente en cas d'incident

En usage intensif, toute plateforme finit par connaître ponctuellement un pic de limitation de débit, une baisse de capacité d'un modèle ou une dégradation du contexte sur une très longue session. Comme le dépôt repose déjà sur **une source unique de vérité (`docs/ai-conventions.md` + Skills partagés + Hooks double protocole)** mise en place en section 3, il suffit en cas de throttling de vérifier la propreté de l'arbre de travail via `git status`, puis de basculer sur l'autre outil en lui faisant lire le même plan d'action pour reprendre le fil sans jamais réexpliquer les conventions du projet.

---

## 5. Synthèse et lectures complémentaires sur le blog

En résumé :

- **Si vous démarrez avec un seul outil** : privilégiez **Google Antigravity (AGY)** si vous recherchez **l'unification multi-interfaces, les longues exécutions en sandbox par défaut, le multi-agent et l'orchestration Python** ; privilégiez **Claude Code** si vous recherchez **le refactoring profond en pur terminal, un écosystème communautaire mature et des modèles CI officiels**.
- **Pour un usage intensif au long cours** : ne choisissez pas un camp contre l'autre. Investissez 20 minutes pour structurer votre dépôt autour d'une **source unique `docs/ai-conventions.md` + adaptateurs fins + Hooks double protocole**, et transformez les deux outils en binôme complémentaire capable de se relire et de se relayer.

Pour approfondir l'un ou l'autre écosystème, accédez directement aux dossiers complets du blog :

- **Série principale Google Antigravity (15 articles)** : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- **Ingénierie avancée AGY (6 articles)** : [Google Antigravity (AGY) · Ingénierie en pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-advanced-series-index/)
- **FAQ pratique AGY** : [FAQ pratique Google Antigravity (AGY) : installation, /fork, Browser Extension et dépannage multi-sessions](/fr/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- **Migration directe depuis Claude Code** : [Développement avec le SDK Python et guide complet de migration depuis Claude Code](/fr/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)
- **Série principale Claude Code (32 articles)** : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- **Pratique avancée Claude Code (11 articles)** : [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/)
