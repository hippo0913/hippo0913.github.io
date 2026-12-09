---
title: "Google Antigravity (AGY) : 4 outils, architecture et guide"
date: 2026-11-28 16:10:00
updated: 2026-11-28 16:15:00
tags:
  - Antigravity
  - Gemini
  - Workflow et prise en main
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 1
description: "Google Antigravity (AGY) est l'agent de code IA de Google : choix CLI, Desktop, IDE et SDK, répertoire .agents et comparaison avec Claude Code."
cover: /img/antigravity/01-overview-cover.webp
---

**Google Antigravity (AGY)** est la suite d'agents de programmation IA multi-surfaces de Google. Elle propose quatre points d'entrée — la CLI `agy`, l'application de bureau Antigravity 2.0, Antigravity IDE et le Python SDK — partageant le même socle d'appels d'outils, de permissions en sandbox et d'extensions `.agents/`.

Lorsqu'on débute avec AGY, ce qui déroute le plus au premier abord n'est généralement pas « comment dialoguer avec l'agent », mais plutôt ces quatre questions concrètes :

1. Google propose d'emblée quatre outils (CLI, application de bureau 2.0, IDE et Python SDK) : lequel ouvrir au quotidien ?
2. Pourquoi les fichiers de configuration sont-ils répartis entre `.agents/`, `~/.gemini/config/` et `~/.gemini/antigravity-cli/` ?
3. Entre Rules, Skills, Hooks, MCP et Plugins, quels mécanismes configurer dès le premier jour ?
4. Lors de l'exécution de commandes, il est constamment question de Sandbox et de règles d'approbation : qu'est-ce qui est bloqué et qu'est-ce qui passe automatiquement ?

Cet article met ces quatre points au clair d'un seul coup. Pas de théorie superflue : uniquement la structure utile, les bons arbitrages et des commandes réellement testées.

<!-- more -->

---

## 1. Quatre points d'entrée, un seul socle commun

Ce qui rend Antigravity pratique au quotidien, c'est que ses quatre formats reposent sur le même noyau d'exécution d'agent (appels d'outils, gestion du contexte, exécution en sandbox, chargement des extensions) et partagent les mêmes configurations. Voici l'architecture d'ensemble en quatre couches :

![Vue d'ensemble de l'architecture en quatre couches de Google Antigravity (AGY)](/img/antigravity/01-ecosystem-architecture.webp)

Au quotidien, la répartition des rôles entre ces quatre points d'entrée est très nette :

| Point d'entrée | Rôle | Quand l'utiliser |
| :--- | :--- | :--- |
| **`agy` CLI** | Outil principal en ligne de commande dans le terminal, prenant en charge la TUI interactive et le mode non interactif `-p` | **Développement quotidien, sessions SSH sur serveur et scripts CI**. Démarrage le plus rapide ; c'est l'outil principal de cette série |
| **Antigravity 2.0** | Application de bureau Electron autonome, avec bascule multi-projets, tâches planifiées et panneau latéral auxiliaire | **Suivi simultané de plusieurs dépôts**, ou besoin de visualiser en direct les Subagents en arrière-plan, les Artifacts et la liste des terminaux |
| **Antigravity IDE** | Éditeur AI-First basé sur VS Code | Si vous privilégiez la **complétion par Tab** en écrivant (avec prédiction de diff multi-lignes) et l'**édition ciblée sur sélection via `Cmd+I`** |
| **Python SDK** | `pip install google-antigravity`, pour lancer des agents asynchrones depuis votre code | Revues de code par lots, évaluations automatisées ou interception programmatique de `thoughts` et `tool_calls` |

**Mon conseil** : ne cherchez pas à tout installer et tout apprendre le premier jour. Si vous travaillez déjà dans le terminal avec Vim ou VS Code, installez simplement `agy` CLI pour démarrer ; vous pourrez ouvrir Antigravity 2.0 plus tard lorsque vous aurez besoin de piloter plusieurs dépôts en parallèle — le répertoire `.agents/` du projet et le répertoire global `~/.gemini/config/` sont automatiquement partagés entre les deux, sans aucune double configuration.

---

## 2. Comment éviter les dérapages : d'abord `/plan`, ensuite le code

Le scénario d'échec le plus fréquent avec un agent dans le terminal est bien connu : on lui confie une grosse demande en une phrase, il modifie une douzaine de fichiers sans hésiter, et l'on s'aperçoit à la fin que la piste choisie dès la première étape était mauvaise — résultat, `git reset` et retour à la case départ.

Antigravity découpe les tâches complexes en quatre étapes — **Exploration → Planification → Exécution → Vérification** — en s'appuyant sur le mode intégré `/plan` et les **Artifacts** (documents de suivi tels que le plan d'implémentation `implementation_plan.md` et le compte rendu de validation `walkthrough.md`) :

{% mermaid %}
flowchart TD
    U["1. Formuler le besoin"] --> E["2. Exploration : lire le code et la config avant toute modification"]
    E --> P["3. Planification /plan : produire l'Implementation Plan"]
    P --> R{"4. Revue humaine du plan"}
    R -- "Mauvaise direction / contraintes à préciser" --> P
    R -- "Plan validé" --> X["5. Exécution : modifier le code + lancer les commandes en sandbox"]
    X --> V{"6. Vérification locale : tests unitaires / build / rendu"}
    V -- "Erreurs détectées, poursuivre les correctifs" --> X
    V -- "Vérification réussie" --> W["7. Produire le résumé Walkthrough"]
{% endmermaid %}

À l'usage, deux habitudes se révèlent bien plus efficaces que la rédaction de prompts interminables :

1. **Au-delà de 3 fichiers à modifier, lancez d'abord `/plan`** : demandez à l'agent d'écrire quels fichiers il compte toucher, comment il va les modifier et comment il vérifiera le résultat. Corriger une phrase dans un plan coûte dix fois moins cher que d'annuler un gros lot de modifications.
2. **Indiquez explicitement quelle commande valide le travail** : par exemple « lance `pytest tests/api/` une fois terminé » ou « exécute `yarn build` pour confirmer l'absence d'erreur ». Dès qu'il dispose d'une commande de vérification exécutable en local, l'agent résout lui-même en boucle la plupart des erreurs de syntaxe et de régression courantes.

---

## 3. Comment s'organisent les répertoires de personnalisation ? Que configurer dès le premier jour ?

Lorsqu'on parcourt la documentation d'Antigravity pour la première fois, l'emplacement des fichiers est souvent ce qui prête le plus à confusion. Mémorisez ces trois emplacements dès le départ et tout devient limpide :

- **Niveau projet (versionné dans Git, partagé par l'équipe)** : `AGENTS.md` / `GEMINI.md` et le répertoire `.agents/` dans le dépôt (les variantes `.agent/`, `_agents/` et `_agent/` sont aussi reconnues). L'agent remonte depuis le répertoire de travail courant jusqu'à la racine Git et fusionne automatiquement les règles rencontrées en chemin en supprimant les doublons.
- **Niveau global local (partagé entre tous vos projets)** : `~/.gemini/config/` (accueille les Rules, Skills, Hooks, MCP et Plugins globaux).
- **Paramètres propres à la CLI** : `~/.gemini/antigravity-cli/settings.json` (modèle, permissions, comportement du terminal, etc.).

En cas de conflit entre deux configurations portant le même nom, l'ordre de priorité est le suivant : **répertoire du projet courant > déclaration explicite dans `skills.json`/`plugins.json` du projet > configuration globale locale `~/.gemini/config/` > valeurs intégrées par défaut**.

### Six mécanismes d'extension : inutile de tout configurer d'emblée

| Mécanisme | Emplacement / fichier | Quand il est chargé | Usage concret |
| :--- | :--- | :--- | :--- |
| **Rules** | `AGENTS.md` / `GEMINI.md` | Découverte automatique ; plafond de `24 KB` par fichier, budget partagé de `20,000 tokens` (au-delà, bascule automatique en pointeurs de chemin lus à la demande) | Décrire l'arborescence du projet, les conventions de code, la langue d'échange et les lignes rouges à ne jamais franchir |
| **Skills** | `.agents/skills/<name>/SKILL.md` | **Chargement à la demande** (seuls le nom et une courte description sont chargés en permanence ; le contenu complet et `scripts/` ne sont lus que lorsque le scénario correspond) | Encapsuler des procédures (SOP) récurrentes : check-list de release, écriture de tests unitaires, ouverture de PR |
| **Hooks** | `.agents/hooks.json` | Exécution déterministe par code sur 6 points du cycle de vie (`SessionStart` / `PreToolUse` / `PostToolUse` / `PreInvocation` / `PostInvocation` / `Stop`) | Bloquer des commandes dangereuses, lancer un linter après modification de code, réécrire les paramètres d'un outil (`overwrite`) |
| **MCP** | `mcp_config.json` | Connexion au démarrage de la session ; prend en charge **Stdio** en local et **Streamable HTTP** à distance | Connecter bases de données, Jira, Chrome DevTools ou API internes |
| **Plugins** | `.agents/plugins/<name>/plugin.json` | Chargé en bloc dès que le plugin est activé | Regrouper les quatre mécanismes ci-dessus dans un paquet distribuable entre projets et équipes |
| **Multi-agents** | Subagents / `/swarm` / `run_workflow` | Déclenchement manuel ou automatique pour les investigations ou les tâches décomposables | Isoler le contexte, modifier plusieurs modules en parallèle, avec les modes d'espace de travail `inherit`/`branch`/`share` |

Si vous hésitez sur l'endroit où placer un besoin précis, suivez simplement cet arbre de décision :

{% mermaid %}
flowchart LR
    Q0["Besoin"] --> Q1{"Blocage strict ?"}
    Q1 -- "Oui" --> A_HOOK["Hooks<br/>hooks.json"]
    Q1 -- "Non" --> Q2{"Actif partout ?"}
    Q2 -- "Oui" --> A_RULE["Rules<br/>AGENTS.md"]
    Q2 -- "Non" --> Q3{"SOP ou outil externe ?"}
    Q3 -- "SOP" --> A_SKILL["Skills<br/>SKILL.md"]
    Q3 -- "Service" --> A_MCP["MCP<br/>mcp_config.json"]
    Q3 -- "Parallèle" --> A_MULTI["Subagents / Swarm"]
    Q3 -- "Ponctuel" --> A_BASE["Chat direct + /plan"]

    A_HOOK -.->|"Pack équipe"| A_PLUGIN["Plugin"]
    A_RULE -.-> A_PLUGIN
    A_SKILL -.-> A_PLUGIN
    A_MCP -.-> A_PLUGIN
{% endmermaid %}

**Arbitrage pour bien démarrer** : la première semaine, contentez-vous des **Rules** (un fichier `AGENTS.md` court et précis). Dès qu'une procédure se répète plus de trois fois, extrayez-la dans un **Skill**. Enfin, si vous constatez que le modèle oublie régulièrement une consigne ou qu'il faut poser un garde-fou strict (suppression de base, push Git), ajoutez un **Hook**. Inutile de vous lancer dans les Plugins et le multi-agents dès le premier jour.

---

## 4. Sandbox et permissions : éviter les dégâts sans confirmer chaque commande

Lorsqu'un agent exécute des commandes Shell à votre place, deux inquiétudes s'opposent :
- tout autoriser, au risque qu'il lance un `rm -rf` malheureux ou modifie des fichiers en dehors du projet ;
- tout soumettre à confirmation, au point de devoir valider chaque `ls` ou `git status` jusqu'à en devenir fou.

Antigravity résout ce dilemme en trois couches : d'abord le Hook `PreToolUse` (s'il est configuré), puis le moteur de règles de permissions (avec une priorité stricte **`Deny > Ask > Allow`**), et enfin la **Terminal Sandbox** native du système d'exploitation (Kernel Namespaces sous Linux, Seatbelt `sandbox-exec` sous macOS). À l'intérieur de la sandbox, la commande ne peut accéder qu'à l'espace de travail courant et au cache temporaire, sans accès réseau par défaut. Les commandes sans risque s'exécutent donc automatiquement sans vous interrompre ; une fenêtre de confirmation n'apparaît que lorsqu'il faut sortir de la sandbox (installer des dépendances sur le réseau, pousser en SSH, toucher un fichier hors du dépôt).

Voici le cheminement complet d'une commande, depuis l'appel du modèle jusqu'à son exécution :

{% mermaid %}
sequenceDiagram
    participant M as Gemini Agent
    participant H as PreToolUse Hook
    participant P as Moteur de permissions<br/>(Deny > Ask > Allow)
    participant S as Terminal Sandbox<br/>(Namespace / Seatbelt)
    participant U as Vous

    M->>H: Demande d'exécution de run_command
    alt Le Hook renvoie deny
        H-->>M: Blocage immédiat avec motif
    else Le Hook autorise ou réécrit les paramètres (overwrite)
        H->>P: Vérification de la commande, des chemins et de la politique réseau
        alt Correspond à Deny
            P-->>M: Exécution refusée
        else Correspond à Allow ou autorisation auto en sandbox
            P->>S: Exécution dans la sandbox isolée
            S-->>M: Retour de la sortie et du code de retour
        else Correspond à Ask ou privilèges hors sandbox requis
            P->>U: Demande d'approbation (Always Allow possible par préfixe)
            U-->>P: Approuver / Refuser
            P-->>M: Exécution ou renvoi du refus
        end
    end
{% endmermaid %}

Quatre profils prédéfinis sont proposés : **Default** (recommandé par défaut : exécution automatique en sandbox, confirmation hors sandbox), **Auto** (autorise aussi automatiquement les commandes courantes réversibles hors sandbox), **Request Review** (sandbox désactivée, validation commande par commande) et **Turbo** (tout autorisé). Le plus confortable reste de définir `Default` au niveau global et d'appliquer des surcharges ciblées sur vos dépôts de confiance.

---

## 5. Prise en main de la CLI `agy` : les commandes réellement utiles au quotidien

Voici la sortie complète de `agy --version` et `agy --help` relevée sur un poste Linux local avec `agy v1.5.18` :

![Sortie réelle du terminal local pour agy v1.5.18](/img/antigravity/01-agy-cli-help.webp)

Les options semblent nombreuses, mais au quotidien, quelques groupes de commandes couvrent l'essentiel des besoins :

### 1. Démarrage quotidien et reprise de session

```bash
# Démarrer à la racine du projet
agy

# Continuer la conversation précédente (raccourci de --continue)
agy -c

# Reprendre une conversation historique par ID de session
agy -r <conversation-id>

# Démarrer directement en mode planification avec un niveau de raisonnement élevé
agy --mode plan --effort high

# Monter aussi les dépôts associés dans le contexte (plusieurs possibles)
agy --add-dir ../shared-proto
```

### 2. Scripting et intégration CI (mode non interactif)

```bash
# Exécuter en une passe et afficher directement le résultat, sans interface interactive
agy -p "Vérifie les modifications de la branche courante par rapport à main et liste les risques de régression potentiels"

# Forcer une sortie conforme à un JSON Schema, pratique pour un parsing ultérieur avec jq ou un script
agy -p "Vérifie les risques liés aux dépendances dans package.json" \
  --output-format json \
  --json-schema ./audit-schema.json
```

### 3. Les raccourcis et commandes slash les plus pratiques dans la TUI

- `@` : auto-complète un chemin de fichier, un répertoire, une session passée, une règle ou un outil MCP. Taper `@src/router.ts` économise bien plus de tokens — et reste bien plus fiable — qu'un copier-coller.
- `!` : préfixez par `!` pour lancer directement une commande locale (par exemple `!git status`) sans changer de fenêtre.
- `/plan` : génère d'abord un document de planification ; l'agent n'édite le code qu'après votre validation.
- `/diff` : affiche directement le diff des modifications dans le terminal.
- `/compact` : compresse activement le contexte lorsque la conversation s'allonge.
- `/rewind` / `/fork` : revient en arrière si la session dévie, ou crée une branche de conversation à partir du point courant pour tester une autre approche.

### 4. Sous-commandes de gestion des extensions

```bash
agy mcp list        # Voir les services MCP actuellement connectés
agy plugin list     # Voir les plugins installés et leur état d'activation
agy models          # Voir les modèles disponibles
agy agents          # Voir la liste des Agents personnalisés
```

---

## 6. Vous venez de Claude Code ? Voici le tableau de correspondance

Si vous avez déjà utilisé Claude Code, presque tous les concepts trouvent un équivalent direct — inutile de repartir de zéro :

| Élément | Claude Code | Antigravity (AGY) | Différences pratiques à l'usage |
| :--- | :--- | :--- | :--- |
| Règles projet | `CLAUDE.md` | `AGENTS.md` / `GEMINI.md` | AGY fusionne les fichiers en remontant depuis le répertoire courant, avec un budget dédié de 20 000 tokens |
| Répertoire de personnalisation projet | `.claude/` | `.agents/` (compatible `.agent/`) | Centralise Rules, Skills, Hooks et Plugins |
| Configuration globale | `~/.claude/` | `~/.gemini/config/` (extensions)<br/>`~/.gemini/antigravity-cli/` (CLI) | Le répertoire d'extensions est partagé entre CLI, 2.0 et IDE |
| Skills | `.claude/skills/*/SKILL.md` | `.agents/skills/*/SKILL.md` | Syntaxe quasi identique et chargement progressif à la demande |
| Hooks | Configurés dans `.claude/settings.json` | `.agents/hooks.json` | AGY ajoute `PreInvocation` / `PostInvocation` ainsi que la réécriture de paramètres (`overwrite`) |
| Configuration MCP | `.mcp.json` / `settings.json` | `~/.gemini/config/mcp_config.json` ou embarqué dans un plugin | Prend en charge Stdio et Streamable HTTP (l'ancien SSE autonome n'est pas supporté) |
| Compatibilité plugins | `.claude-plugin/plugin.json` | `plugins/<name>/plugin.json` | **`agy plugin import` (migration locale) et `install` (marketplace/dépôt) prennent en charge l'import d'extensions Claude Code** |
| Multi-agents | Subagents / Teams | Subagents + `/swarm` + `run_workflow` | Prise en charge native des espaces de travail `inherit`/`branch`/`share` et des scripts d'orchestration Python |

Deux pièges classiques à garder en tête lors de la transition :
1. Les clés JSON en entrée et en sortie des Hooks AGY sont toutes en **camelCase** (par exemple `conversationId`, `transcriptPath`, `toolCall`) : évitez de lire les champs en `snake_case`.
2. Pour un plugin Antigravity natif, le fichier `hooks.json` doit être placé directement à la racine du plugin (`<plugin>/hooks.json`) ; s'il se trouve dans un sous-répertoire `hooks/`, il ne sera pas détecté à l'exécution.

### Les 3 questions les plus fréquentes pour débuter

- **Qu'est-ce que Google Antigravity (AGY) exactement ?** C'est la suite officielle d'agents de programmation IA de Google : elle réunit la CLI dans le terminal, l'application de bureau 2.0, un IDE AI-First et un Python SDK autour d'un même socle de règles et d'extensions (`.agents/` et `~/.gemini/config/`), avec exécution en sandbox, MCP, Hooks et orchestration multi-agents.
- **Lequel des quatre points d'entrée installer dès le premier jour ?** Pour coder au quotidien, travailler en SSH ou exécuter des scripts, la CLI `agy` suffit largement. Ouvrez l'application de bureau Antigravity 2.0 plus tard si vous devez piloter plusieurs dépôts et tâches en arrière-plan : les configurations sont entièrement partagées entre les deux, sans rien avoir à refaire.
- **Faut-il réécrire toute sa configuration en venant de Claude Code ?** Non. Les concepts de Rules, Skills et Hooks correspondent terme à terme, et `agy plugin import` permet d'importer directement vos plugins et extensions Claude Code existants.

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article suivant : [Workflow quotidien avec la CLI `agy` et commandes les plus fréquentes](/fr/2026/11/28/antigravity/02-agy-cli-daily-workflow/)
