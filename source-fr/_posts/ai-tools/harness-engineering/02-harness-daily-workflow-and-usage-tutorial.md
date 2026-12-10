---
title: "Agent Harness : passation de session et multi-agents"
date: 2026-12-10 09:20:00
updated: 2026-12-10 16:25:00
tags:
  - Workflow et prise en main
  - Orchestration multi-agents
  - Claude Code
  - Hooks et automatisation
categories:
  - Outils IA
series: harness-engineering
series_index: 2
description: "Guide pratique Agent Harness : boucle en 6 étapes, sprint à 3 rôles, Git Worktree en parallèle, aide-mémoire CLI/SDK et runbook de reprise."
cover: /img/harness-engineering/02-workflow-cover.webp
---

Une fois la structure, les règles et la sandbox installées selon [Agent Harness : installer règles, sandbox et Hooks](/fr/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/), quatre problèmes reviennent systématiquement dès qu'un Coding Agent travaille sur des tâches multi-jours : une nouvelle session perd le fil de la veille, une conversation saturée oblige à trancher entre compression et réinitialisation, deux tâches parallèles s'écrasent mutuellement leurs fichiers, et un crash ou une dérive impose de remettre l'état d'équerre.

Cet article rassemble les pratiques les plus utiles au quotidien : la première moitié couvre la passation mono-session, la séparation en trois rôles et le parallélisme via Git Worktree ; la seconde fournit un aide-mémoire des principaux CLI / SDK et un runbook de reprise sur incident.

<!-- more -->

---

## 1. Boucle mono-session en 6 étapes : du démarrage à froid à la passation

En développement multi-sessions, chaque nouvelle fenêtre démarre avec un contexte vierge. Si vous lancez simplement « continue le travail d'hier », le modèle saute souvent les tests ou modifie une dizaine de fichiers d'un coup en laissant un chantier inachevé.

Dans son retour d'expérience de novembre 2025, Anthropic réutilise directement le trio sur disque de l'article précédent (`init.sh`, `feature_list.json`, `claude-progress.txt`) et cadre chaque session en 6 étapes pour n'avancer qu'une seule fonctionnalité à la fois :

| Étape | Action | Commandes / fichiers | Critère de validation |
| :--- | :--- | :--- | :--- |
| 1. S'orienter (Orient) | Vérifier répertoire, commits récents et journal de passation | `pwd`, `git log -n 5 --oneline`, lecture de `claude-progress.txt` et `feature_list.json` | Savoir où s'est arrêtée la session précédente et quelles entrées restent à `passes: false` |
| 2. Vérifier la base (Verify) | S'assurer que l'environnement et la branche sont sains | `./init.sh` + contrôle de santé minimal | Ne démarrer que sur une base saine ; sinon réparer d'abord |
| 3. Prendre un ticket (Pick One) | Choisir une seule entrée `passes: false` | Verrouiller un seul feature ID et ses étapes d'acceptation | Une seule fonctionnalité par tour, sans disperser l'effort |
| 4. Valider de bout en bout (E2E) | Lancer typage, tests unitaires et test navigateur réel | `typecheck` / `test` + `@playwright/mcp` | Ne passer `passes` à `true` qu'une fois l'UI et les assertions toutes vertes |
| 5. Commit atomique (Commit) | Ne committer que les changements de cette fonctionnalité | `git add <files> && git commit -m "..."` | Arbre de travail propre, rollback isolé facile |
| 6. Rédiger la passation (Handoff) | Consigner les changements et risques ouverts | Ajout en fin de `claude-progress.txt` | La session suivante peut reprendre directement après lecture |

À l'étape 4, pour vérifier le front-end, privilégiez la lecture de l'arbre d'accessibilité (*Accessibility Tree*) via `@playwright/mcp` plutôt que d'envoyer des captures plein écran en boucle : cela économise beaucoup de tokens et rend les clics et assertions de formulaires bien plus stables.

Avant d'ouvrir la session, un rapide contrôle dans le terminal pose le décor :

```bash
pwd && git status -s && git log -n 5 --oneline
tail -n 20 claude-progress.txt
./init.sh
```

Envoyez ensuite un prompt de cadrage strict dès le premier tour :

```text
Suis strictement ces 6 étapes pour cette session :
1. Exécute pwd, git status, git log -n 5 --oneline, puis lis claude-progress.txt et feature_list.json.
2. Lance ./init.sh pour vérifier la base locale ; corrige d'abord toute régression existante.
3. Choisis une seule fonctionnalité prioritaire à passes: false dans feature_list.json et implémente-la.
4. Lance le typecheck, les tests unitaires et la vérification E2E via @playwright/mcp selon les steps ; ne passe passes à true qu'une fois tout validé.
5. Crée un commit Git atomique et clair.
6. Ajoute en fin de claude-progress.txt les changements, résultats de vérification et risques ouverts.
```

Le journal de passation n'a pas besoin de longs paragraphes ; quatre lignes fixes suffisent :

```text
[2026-12-10 10:45] feature=AUTH-014 status=done commit=a3f91c2
verified: typecheck passed; vitest 42/42 passed; @playwright/mcp refresh flow passed
next: AUTH-015 (multi-device session kickout)
notes: La révocation multi-appareils dépend du TTL Redis ; vérifier qu'init.sh a bien lancé Redis en local
```

### Quand la fenêtre se remplit : compression sur place ou reset complet ?

| Critère | Compression sur place (Compaction) | Reset complet + passation sur disque (Hard Reset) |
| :--- | :--- | :--- |
| Déclenchement | `/compact` dans Claude Code, `compaction.buffer` dans OpenCode (ex. `"20%"` ou `20000`) | Écrire `claude-progress.txt` + commit Git, puis ouvrir une session vierge |
| Avantage | Conserve le fil de réflexion courant sans recharger le contexte | Élimine totalement le bruit d'erreurs et l'inertie d'une mauvaise piste |
| Coût | Les compressions successives effacent les détails et contraintes anciens | La nouvelle session doit relire les fichiers sur disque |
| Quand choisir | Même fonctionnalité en cours, raisonnement sain sans dérive | Changement de fonctionnalité, plusieurs tours cassés ou modèle pressé de conclure |

Une règle empirique très fiable : dès que l'agent commence à sauter des tests, déclare « terminé » trop vite ou tourne en rond trois fois de suite sur la même erreur, oubliez `/compact`. Committez l'état propre (ou annulez les essais ratés), complétez `claude-progress.txt` et repartez d'une session neuve.

---

## 2. Séparation en trois rôles sur tâches longues : Planner / Generator / Evaluator

Une session unique convient parfaitement pour des tâches d'une ou deux heures. En revanche, pour une application complète multi-pages ou exigeante sur le plan visuel sur plusieurs jours, l'agent unique souffre de deux travers : bâcler la fin quand le contexte approche de la saturation, et se montrer indulgent lorsqu'il note son propre travail.

En mars 2026, Anthropic Labs a repris une logique contradictoire en séparant les responsabilités entre trois rôles :

- `Planner` : transforme un besoin brut de 1 à 4 phrases en spécification structurée qui fixe le périmètre produit et les jalons, sans verrouiller trop tôt l'implémentation.
- `Generator` : se concentre uniquement sur le sprint courant pour coder, compiler et exécuter les vérifications de base.
- `Evaluator` : tourne dans un contexte totalement neuf, sans voir l'historique du `Generator`, pilote l'application via `@playwright/mcp` et attribue une note.

Pour aligner ces trois rôles avant d'écrire une ligne de code, l'équipe matérialise un **Sprint Contract** sur disque. Au début de chaque sprint, `Generator` rédige la liste des comportements vérifiables, `Evaluator` y ajoute des cas limites, et le développement ne démarre qu'une fois ce contrat arrêté.

Voici l'enchaînement d'états :

{% mermaid %}
stateDiagram-v2
    [*] --> Planner: Besoin en 1-4 phrases
    Planner --> SprintContract: Spécification structurée
    SprintContract --> Generator: Contrat DoD validé
    Generator --> Evaluator: Build exécutable livré
    Evaluator --> Generator: Refus / liste des défauts
    Evaluator --> SprintContract: Validé / sprint suivant
    Evaluator --> [*]: Tous les jalons validés
{% endmermaid %}

Pour les applications riches en UI, Anthropic Labs définit 4 critères de notation pour l'`Evaluator` : qualité visuelle (*Design Quality*) et originalité (*Originality*) portent le poids principal afin d'éviter un rendu générique ; finition (*Craft*) et complétude fonctionnelle (*Functionality*) traquent décalages de mise en page, boutons morts et erreurs console. Les quatre critères doivent passer ; tout échec renvoie une liste d'anomalies observées au `Generator`.

Ce découpage a un coût réel en tokens et en durée. Pour un correctif ciblé, un script ou une phase exploratoire, restez en mono-session ; basculez vers trois rôles uniquement lorsque le besoin est stabilisé, que la tâche dépasse la demi-journée et qu'une vraie validation navigateur s'impose.

---

## 3. Paralléliser plusieurs tâches avec Git Worktree

Lancer deux agents en parallèle sur le même répertoire provoque vite des collisions : écrasement de fichiers non committés, erreurs `git index.lock` ou conflit sur le même port de développement local.

La solution propre consiste à isoler chaque tâche dans son propre **Git Worktree** (répertoire et branche dédiés) avec un port distinct (`PORT=3001`, `PORT=3002`). Voici comment configurer les trois outils les plus répandus.

### 1. Claude Code

Claude Code intègre nativement `--worktree` (raccourci `-w`), qui crée un arbre isolé dans `.claude/worktrees/<name>/` :

```bash
# Ouvrir deux sessions isolées pour la refonte auth et l'export facturation
claude --worktree feature-auth
claude -w feature-billing-export
```

En script ou traitement nocturne, utilisez le mode non interactif `-p` en bornant impérativement le nombre de tours et le budget (`--max-turns` et `--max-budget-usd` s'appliquent tous deux en mode `-p/--print`) :

```bash
claude -p \
  --permission-mode acceptEdits \
  --max-turns 8 \
  --max-budget-usd 2.00 \
  "Complète les tests unitaires du module auth dans ce worktree et vérifie avec npm test"
```

Claude Code propose actuellement 6 modes de permission (voir `claude --help`), à choisir selon le niveau de risque :

| Mode de permission | Comportement | Cas d'usage |
| :--- | :--- | :--- |
| `plan` | Exploration en lecture seule et proposition de plan, aucune écriture | Découvrir un dépôt inconnu, préparer une refonte risquée |
| `manual` (anciennement `default`) | Validation manuelle avant chaque écriture ou commande | Logique critique ou première prise en main d'un dépôt |
| `acceptEdits` | Autorise les éditions de fichiers, demande confirmation pour les commandes shell à risque | Développement quotidien principal |
| `auto` | Un classifieur de sécurité évalue et bloque automatiquement les actions dangereuses | Itérations semi-automatiques à risque faible ou modéré |
| `dontAsk` | N'exécute que les outils listés dans `allow`, rejette tout le reste | Pipelines CI, scripts à liste blanche stricte |
| `bypassPermissions` | Contourne toutes les demandes de confirmation | Réservé aux conteneurs hors ligne ou sandbox jetables ; jamais sur l'hôte |

### 2. OpenAI Codex CLI

Codex CLI dissocie la frontière de sandbox de la politique d'approbation, ce qui permet de verrouiller facilement des tâches parallèles sur le seul répertoire de travail :

```bash
# Autoriser l'écriture uniquement dans le worktree courant, sans invite interactive
codex --sandbox workspace-write --ask-for-approval never

# Exécution non interactive unique ; noter le SESSION_ID renvoyé
codex exec --sandbox workspace-write "Corriger l'encodage CSV de l'export commandes et ajouter les tests unitaires"

# Reprendre après interruption ou retour CI via SESSION_ID et écrire le résumé dans un fichier
codex exec resume <SESSION_ID> -o /tmp/codex-export-summary.md "Ajouter les cas limites d'après les dernières erreurs CI"
```

Inscrivez ces valeurs par défaut dans `~/.codex/config.toml` pour éviter d'oublier un drapeau en ligne de commande :

```toml
# ~/.codex/config.toml
sandbox_mode = "workspace-write"      # Options : read-only | workspace-write | danger-full-access
approval_policy = "on-request"        # Valeurs usuelles : on-request | never ; règles fines via la sous-table [approval_policy.granular]
```

### 3. Cursor

Pour exécuter plusieurs agents en parallèle dans Cursor, deux points méritent attention : initialiser les variables d'environnement et dépendances dans chaque worktree, et empêcher un hook de sécurité expiré de laisser passer la commande par défaut.

Ajoutez `.cursor/worktrees.json` pour copier `.env.local` depuis `$ROOT_WORKTREE_PATH` et installer les dépendances :

```json
{
  "setup-worktree": [
    "cp \"$ROOT_WORKTREE_PATH/.env.local\" .env.local || true",
    "npm ci --prefer-offline"
  ]
}
```

Configurez ensuite `.cursor/hooks.json` en activant `failClosed: true` et un `timeout` sur `beforeShellExecution`. Ainsi, si le script de garde plante ou expire, la commande est bloquée par défaut au lieu de passer silencieusement :

```json
{
  "version": 1,
  "hooks": {
    "beforeShellExecution": [
      {
        "command": "python3 scripts/guard_shell.py",
        "timeout": 5,
        "failClosed": true
      }
    ],
    "stop": [
      {
        "command": "python3 scripts/verify_clean_state.py",
        "timeout": 15
      }
    ]
  }
}
```

---

## 4. Aide-mémoire des Harness open source et SDK programmables

Si vous devez intégrer un agent dans un bot CI/CD, suspendre un flux pendant plusieurs jours en attente de validation humaine ou maîtriser intégralement les outils et le prompt système, passez sur un SDK programmable ou un runtime open source. Voici la comparaison de quatre options courantes :

| Solution | Positionnement | Plafond d'étapes / coûts | Approbation et sécurité | Cas d'usage idéal |
| :--- | :--- | :--- | :--- | :--- |
| **Claude Agent SDK** | Runtime programmable officiel | `max_turns` + `max_budget_usd` | `allowed_tools`, `permission_mode`, `PreToolUse` (`allow`/`deny`/`ask`/`defer`) | Pipelines internes automatisés, bots de PR |
| **LangChain DeepAgents** | Harness machine à états sur LangGraph | `recursion_limit` | Pause humaine `interrupt_on` + `Command(resume=...)` + Checkpointer persistant | Validations longues, reprise inter-processus sur point de contrôle |
| **OpenCode** | Harness de code open source en terminal | `agents.build.steps` + `compaction.buffer` | Tableau ordonné `permissions` dans `opencode.json` + protection native `doom_loop` | Auto-hébergement, multi-modèles, configuration déclarative d'équipe |
| **Pi Coding Agent** | Noyau minimaliste extensible (`pi.dev`) | Défini par plugins | Seulement 4 outils natifs + prompt système `< 1 000` tokens + hooks TypeScript | Éviter l'inflation du prompt natif, tailler l'outillage sur mesure |

Voici quatre extraits minimaux de référence :

### 1. Claude Agent SDK (Python)

```python
import asyncio
from claude_agent_sdk import ClaudeAgentOptions, query

async def run_task(session_id: str | None = None) -> None:
    options = ClaudeAgentOptions(
        max_turns=15,
        max_budget_usd=1.00,
        allowed_tools=["Read", "Edit", "Bash"],
        permission_mode="acceptEdits",
        resume=session_id,
    )
    async for message in query(
        prompt="Identifier les branches non couvertes dans src/billing/ et compléter les tests unitaires",
        options=options,
    ):
        print(message)

asyncio.run(run_task())
```

Pour un filtrage fin des commandes, renvoyez `allow`, `deny`, `ask` ou `defer` depuis le hook `PreToolUse` afin d'aiguiller les actions sensibles vers votre système interne de validation.

### 2. LangChain DeepAgents (Python)

Testez le cycle pause/reprise avec `MemorySaver()` en développement, puis remplacez-le par `SqliteSaver` ou `PostgresSaver` en production :

```python
from deepagents import create_deep_agent
from langgraph.checkpoint.memory import MemorySaver
from langgraph.types import Command

agent = create_deep_agent(
    tools=[...],
    interrupt_on={"remove_file": True},
    checkpointer=MemorySaver(),
)

config = {
    "configurable": {"thread_id": "sprint-auth-04"},
    "recursion_limit": 50,
}

# Met en pause automatiquement sur remove_file et enregistre le point de contrôle
result = agent.invoke({"messages": [("user", "Nettoyer les anciens scripts d'authentification obsolètes")]}, config=config)

# Après validation humaine, reprise avec le même thread_id
final_result = agent.invoke(
    Command(resume={"decisions": [{"type": "approve"}]}),
    config=config,
)
```

### 3. OpenCode (`opencode.json`)

Configuration conforme au schéma actuel `https://opencode.ai/config.json` (tableau ordonné `permissions` + `agents` ; l'ancien objet `permission` est déprécié) :

```json
{
  "$schema": "https://opencode.ai/config.json",
  "permissions": [
    { "action": "bash", "resource": "git status *", "effect": "allow" },
    { "action": "bash", "resource": "git diff *", "effect": "allow" },
    { "action": "bash", "resource": "git commit *", "effect": "deny" },
    { "action": "read", "resource": "*.env", "effect": "deny" },
    { "action": "read", "resource": "*.env.*", "effect": "deny" },
    { "action": "doom_loop", "resource": "*", "effect": "ask" }
  ],
  "compaction": {
    "auto": true,
    "buffer": "20%"
  },
  "agents": {
    "build": {
      "steps": 15
    }
  }
}
```

> Note : `compaction.buffer` accepte aussi bien un pourcentage (ex. `"20%"`) qu'un nombre entier de tokens (ex. `20000`) ; sur une ancienne version d'OpenCode, revenez à l'ancien format d'objet `permission`.

### 4. Pi Coding Agent (extension TypeScript)

Écrit par Mario Zechner, Pi Coding Agent (`pi.dev`) n'embarque que 4 outils de base (`read`, `write`, `edit`, `bash`) avec un prompt système sous `1 000` tokens ; tout le reste — outils métier et garde-fous — s'ajoute via des extensions TypeScript :

```typescript
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "run_filtered_test",
    description: "Exécute les tests ciblés d'un module et retourne un résumé concis des échecs",
    parameters: { type: "object", properties: { target: { type: "string" } }, required: ["target"] },
    async execute(_id, params) {
      // Lance le script de test du projet et ne remonte que les assertions en échec pour économiser le contexte
      return { content: [{ type: "text", text: `Tested ${params.target}` }] };
    },
  });

  pi.on("tool_call", async (event) => {
    if (event.toolName === "bash" && /rm\s+-rf\s+\//.test(String(event.input.command))) {
      return { block: true, reason: "Suppression récursive dangereuse interdite" };
    }
  });
}
```

---

## 5. Runbook des pannes courantes et reprise

En cas de dérive, de coupure ou de défaillance d'un hook, évitez d'empiler de nouvelles instructions sur un état déjà dégradé ; appliquez directement la procédure adaptée :

| Symptôme | Cause fréquente | Procédure de reprise | Point de vigilance |
| :--- | :--- | :--- | :--- |
| Fichiers cassés ou contexte pollué | Essais successifs accumulés qui noient les règles initiales | Revenir en arrière si l'impact est local ; sinon nettoyer le dépôt et faire un reset complet | Sous Claude Code, `/rewind` (double `Esc`) **n'annule que les appels natifs `Write`/`Edit`, jamais les effets de bord Bash** ; dès que Bash a modifié des fichiers ou une base, utilisez `git reset` / `git checkout` ou supprimez et recréez le worktree |
| Crash processus ou timeout API | Mise en veille, rate-limit ou coupure réseau | Codex : `codex exec resume <SESSION_ID>` ; DeepAgents : `SqliteSaver`/`PostgresSaver` + même `thread_id` ; Claude Agent SDK : `resume` / `resume_session_at` (`resumeSessionAt` en TS) | Exécutez toujours `git status` avant reprise pour repérer un fichier tronqué au moment du crash |
| Boucle sans fin (Doom Loop) | Même ligne modifiée et même erreur 3 tours de suite | Stopper via `LoopDetectionMiddleware` ou `doom_loop` (`effect: "ask"`) d'OpenCode ; consigner l'état et repartir d'une session vierge | Inutile de répondre « réfléchis mieux » : insister dans le même fil aggrave l'enlisement |
| Dérive d'étapes ou de coût | Tâche autonome sans plafond qui relance des builds complets | Tuer le processus, puis fixer `--max-turns`, `--max-budget-usd`, `recursion_limit` ou `agents.build.steps` | Tout script non interactif `-p` / `exec` doit porter un plafond explicite |
| Hook de sécurité expiré sans blocage | Script figé, dépendance manquante ou mauvais code de sortie | Activer `failClosed: true` et `timeout`, vérifier le contrat de blocage (`exit 2` + message sur `stderr` pour Claude Code) | Sans `failClosed: true`, certains outils laissent passer la commande en cas de timeout du hook |

---

**À lire aussi**

- [Notes d'ingénierie Agent Harness · Sommaire](/fr/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness : optimiser contexte, Evals et anti-triche](/fr/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/)
- [Le moteur de super-pouvoirs de Claude Code : comprendre l'Agent Harness en profondeur](/fr/2026/03/31/ai-tools/claude-code-harness-engineering/)
