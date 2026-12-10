---
title: "Agent Harness : installer règles, sandbox et Hooks"
date: 2026-12-10 09:10:00
updated: 2026-12-10 16:20:00
tags:
  - Ingénierie
  - Contexte et règles
  - Hooks et automatisation
  - MCP et intégration d'outils
categories:
  - Outils IA
series: harness-engineering
series_index: 1
description: "Mettre en place les garde-fous minimaux d'Agent Harness sur un dépôt Git : AGENTS.md concis, liste JSON, sandbox OS, MCP minimal et scripts Hooks."
cover: /img/harness-engineering/01-setup-cover.webp
---

Déposer un prompt de 500 lignes à la racine d'un dépôt n'empêche pas un Coding Agent d'exécuter une commande destructrice ni de modifier des modules hors périmètre. Plus souvent encore, il annonce que « tout est corrigé » avant même d'avoir terminé les tests. Répéter des rappels en texte libre finit toujours par se faire oublier par le modèle.

Cet article détaille étape par étape un socle minimal de garde-fous prêt à greffer sur un dépôt Git existant en une trentaine de minutes. Il repose sur quatre briques : un index de règles concis, une liste de tâches JSON persistée sur disque, une sandbox OS couplée aux permissions MCP minimales, et des scripts Hooks qui bloquent et renvoient un retour correctif automatique.

**Prérequis d'environnement** : Git 2.30+, Python 3.10+, `jq`, ainsi que Claude Code ou OpenAI Codex CLI en local ; pour activer la sandbox OS, prévoyez `bubblewrap` (`bwrap`) et `socat` sous Linux / WSL2, tandis que macOS s'appuie directement sur `sandbox-exec`.

<!-- more -->

---

## 1. Architecture d'ensemble : quels fichiers placer dans le dépôt

Sur le blog de Martin Fowler, Birgitta Böckeler divise les contraintes périphériques en deux catégories : orienter avant l'action (**Guides**) et vérifier après coup (**Sensors**). Dans un dépôt Git, cela se traduit par quatre couches bien séparées, en gardant la racine sobre pour ne pas polluer le code métier :

| Couche | Rôle | Fichiers concernés | Références industrielles |
| :--- | :--- | :--- | :--- |
| Navigation et règles | Indiquer à l'agent où trouver quoi avant d'agir | `AGENTS.md`, `ARCHITECTURE.md` | Index OpenAI ~100 lignes ; racine HumanLayer `< 60` lignes |
| État et tâches | Suivre l'avancement entre sessions et protéger les critères d'acceptation | `docs/`, `feature_list.json`, `claude-progress.txt`, `init.sh` | Trio de passation longue durée d'Anthropic |
| Exécution et isolation | Restreindre répertoires en lecture/écriture, réseau et droits d'outils | `.claude/settings.json` (sandbox), `config.toml`, Git Worktree, `.mcp.json` | `bwrap`/`Seatbelt` dans Claude Code ; séparation sandbox/approbation dans Codex |
| Vérification automatique | Bloquer les commandes dangereuses avant exécution et contrôler avant clôture | `.claude/hooks/`, linters maison, CI | `PreToolUse`/`Stop` avec `exit 2` sous Claude ; linter 6 couches d'OpenAI |

Voici le squelette de répertoire visé :

```text
repo-root/
├── AGENTS.md                        # Point d'entrée unique (< 100 lignes)
├── CLAUDE.md                        # Wrapper léger optionnel : uniquement @AGENTS.md
├── ARCHITECTURE.md                  # Couches d'architecture et frontières de modules
├── init.sh                          # Démarrage de l'environnement et smoke test de base
├── feature_list.json                # Tâches structurées et étapes d'acceptation
├── claude-progress.txt              # Journal de passation entre sessions
├── docs/
│   ├── design-docs/                 # Documents de conception par module (lus à la demande)
│   └── exec-plans/                  # Plans de phase et décisions d'architecture
├── .mcp.json                        # Déclaration des serveurs MCP du projet
└── .claude/
    ├── settings.json                # Sandbox, permissions et enregistrement des Hooks
    └── hooks/
        ├── pre_bash_guard.py        # Bloque commandes dangereuses et écrasement de la liste
        └── stop_quality_gate.py     # Vérifie schéma JSON et typage rapide avant clôture
```

Mettons maintenant en place cette boucle minimale en 4 étapes, de haut en bas.

---

## 2. Étape 1 — Rédiger l'index d'entrée : faire d'`AGENTS.md` un sommaire, pas une encyclopédie

L'erreur la plus courante consiste à tout entasser dans le fichier racine : style de code, contexte métier et procédure de déploiement. Les mesures de HumanLayer montrent que les modèles de pointe suivent de manière fiable environ **150 à 200 instructions discrètes**, alors que le prompt système de Claude Code en consomme déjà près de **50**. Dès que le fichier racine gonfle à plusieurs centaines de lignes, l'attention se dilue et les contraintes critiques passent à la trappe.

Quand OpenAI a utilisé Codex pendant 5 mois pour livrer ~1 million de lignes de code et 1 500 PR, l'équipe a maintenu l'`AGENTS.md` racine **sous les 100 lignes** (HumanLayer recommande même `< 60` lignes). Le fichier racine sert uniquement d'index ; les règles détaillées vivent dans `ARCHITECTURE.md`, `docs/design-docs/` et `docs/exec-plans/`, lus à la demande.

Voici un modèle minimal d'environ 35 lignes, prêt à adapter à votre dépôt :

```markdown
# AGENTS.md

Lire cet index avant de démarrer, puis charger les sous-documents utiles selon la tâche.

## 1. Commandes clés
- Smoke test de référence : `bash ./init.sh`
- Vérification rapide : `npm run typecheck && npm run lint`
- Tests unitaires ciblés : `npm test -- <path>`

## 2. Index documentaire (lecture à la demande)
- Couches d'architecture et sens des dépendances : `ARCHITECTURE.md`
- Spécifications par module : `docs/design-docs/`
- Plan de phase en cours : `docs/exec-plans/`
- Liste de critères d'acceptation : `feature_list.json`
- Dernier journal de passation : `claude-progress.txt`

## 3. Limites strictes (appliquées avec Hooks et Linters)
- Ne prendre qu'une seule entrée `passes: false` de `feature_list.json` par session.
- Ne jamais modifier les champs existants de `feature_list.json` ni retirer d'assertions de test ; ne passer `passes` à `true` qu'après validation complète.
- Pas d'imports inter-couches inversés ; si le linter signale une violation de dépendance, déplacer le fichier selon le message d'erreur.
- Exécuter le smoke test de base, créer un commit Git atomique et mettre à jour le journal de passation avant de clore.

## 4. Ordre de démarrage
1. Exécuter `git status` et lire `claude-progress.txt`.
2. Lancer `bash ./init.sh` pour vérifier la santé de la base.
3. Terminer et valider une seule fonctionnalité, puis mettre à jour l'état.
```

Deux catégories d'informations n'ont rien à faire dans `AGENTS.md` : d'une part, les règles de formatage (indentation, guillemets, tri des imports), qu'il vaut mieux confier à `ruff`, `eslint` ou `prettier` plutôt que de gaspiller du contexte ; d'autre part, les notes de débogage ponctuelles périmées qui induisent en erreur les sessions suivantes. Sur l'allègement des règles et leur partage entre outils, voir [7 anti-patterns à éviter dans votre CLAUDE.md](/fr/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) et [Une seule source de vérité pour deux outils](/fr/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/).

---

## 3. Étape 2 — Persister l'état et les tâches sur disque : `init.sh`, JSON et journal de passation

La fenêtre de contexte finit toujours par saturer ; au démarrage d'une nouvelle session, l'agent n'a aucun souvenir du tour précédent. Dans ses travaux de novembre 2025 sur les tâches longues, Anthropic sépare l'initialisation (*Initializer*) de l'implémentation pas à pas (*Coding*) en s'appuyant sur trois fichiers sur disque.

### Pourquoi utiliser JSON plutôt que Markdown pour la liste de tâches

Avec un `TODO.md` rempli de cases `- [ ]`, sur les tâches longues le modèle a tendance à reformuler les critères d'acceptation ou à supprimer des sous-tâches difficiles pour terminer plus vite. Anthropic a constaté qu'avec un `feature_list.json` structuré, le modèle casse rarement le schéma ou ne supprime presque jamais d'entrées ; surtout, un Hook externe peut vérifier en une ligne `jq` qu'aucun champ n'a disparu.

Créez `feature_list.json` à la racine :

```json
[
  {
    "id": "AUTH-001",
    "category": "functional",
    "description": "La connexion avec email et mot de passe valides renvoie un cookie de session valide",
    "steps": [
      "Démarrer le serveur local et ouvrir la page /login",
      "Saisir le compte de test et soumettre le formulaire",
      "Vérifier que l'API renvoie 200 avec Set-Cookie muni du drapeau HttpOnly",
      "Recharger /dashboard et confirmer le maintien de la session"
    ],
    "passes": false
  },
  {
    "id": "AUTH-002",
    "category": "security",
    "description": "5 mots de passe erronés consécutifs déclenchent un rate-limit temporaire 429",
    "steps": [
      "Envoyer 5 requêtes POST /api/login consécutives avec un mot de passe invalide",
      "Vérifier que la 6e requête renvoie 429 avec un en-tête Retry-After"
    ],
    "passes": false
  }
]
```

Une seule règle régit ce fichier : toutes les entrées démarrent à `passes: false`, et seule l'exécution complète des `steps` autorise à passer le champ correspondant à `true`.

### Vérifier la base avec `init.sh` et reprendre via le journal

Le pire scénario au démarrage d'une session est de coder par-dessus une branche déjà cassée. Écrivez un `init.sh` idempotent et *fail-fast* qui regroupe contrôle des dépendances, vérification de types et décompte des tâches restantes :

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "[init] 1/3 Vérification du dépôt et des dépendances clés..."
command -v jq >/dev/null || { echo "jq introuvable, veuillez l'installer"; exit 1; }
jq -e 'type == "array" and length > 0' feature_list.json >/dev/null

echo "[init] 2/3 Vérification des types et règles statiques..."
if [ -f package.json ]; then
  npm run --silent typecheck
fi

echo "[init] 3/3 Décompte des fonctionnalités restantes..."
PENDING=$(jq '[.[] | select(.passes == false)] | length' feature_list.json)
echo "[init] Base saine, entrées restantes : ${PENDING}"
```

Rendez-le exécutable (`chmod +x init.sh`), puis ajoutez `claude-progress.txt` à la racine en y ajoutant quatre ou cinq lignes standardisées en fin de session :

```text
[2026-12-10 10:15] feature=AUTH-001 status=done commit=a1b2c3d
verified: init.sh passed; auth e2e suite (4/4) passed
next: AUTH-002 (login rate-limit middleware)
notes: Le compteur de rate-limit repose sur un stockage mémoire ; nettoyer l'état dans les tests unitaires
```

À la session suivante, relire ce journal et lancer `bash ./init.sh` suffit pour savoir en 30 secondes où l'on s'est arrêté et si la branche est propre.

---

## 4. Étape 3 — Configurer l'isolation d'exécution : sandbox OS, Worktree et permissions MCP

Une simple liste noire par expressions régulières au niveau applicatif ne résiste pas à un contournement : une commande shell encodée en base64 ou un script temporaire passe au travers. Une isolation fiable doit descendre au niveau de la sandbox du système d'exploitation, des Git Worktrees et des listes blanches d'outils.

### 1. Sandbox système de fichiers et réseau au niveau OS

Claude Code prend directement en charge une sandbox OS via `.claude/settings.json`. Sous Linux / WSL2, elle s'appuie sur `bubblewrap` (`bwrap`) pour isoler le système de fichiers et `socat` pour filtrer le réseau ; sur macOS, elle utilise `sandbox-exec`. Verrouillez la configuration pour interdire toute exécution dégradée hors sandbox :

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  }
}
```

Les trois clés sont sans ambiguïté : `enabled` active la sandbox ; `allowUnsandboxedCommands: false` empêche une commande bloquée de retomber sur l'hôte ; `failIfUnavailable: true` force un arrêt immédiat en erreur si `bwrap` ou `socat` manque, évitant toute exécution silencieuse sans protection.

Si vous utilisez aussi OpenAI Codex CLI, séparez le périmètre de la sandbox et la politique d'approbation humaine dans `~/.codex/config.toml` :

```toml
# Limiter les écritures au seul répertoire de travail courant
sandbox_mode = "workspace-write"
# Demander confirmation uniquement en cas de sortie de sandbox ou d'action risquée
approval_policy = "on-request"
```

Pour mener plusieurs branches de front, ajoutez une isolation par répertoire avec Git Worktree : `claude --worktree feature-auth` (ou manuellement `git worktree add ../wt-auth -b feat/auth`). Chaque agent travaille dans son propre dossier ; s'il déraille, il suffit de supprimer le worktree sans toucher à la branche principale.

### 2. Permissions MCP : distinguer surface d'exposition et droit d'exécution

Lorsqu'on branche des serveurs MCP (Model Context Protocol), la gouvernance se divise en deux plans :

- **Outils exposés (Exposure)** : plus vous chargez de schémas d'outils dans le contexte, plus vous consommez de tokens et multipliez les appels erronés. Ne montez que les serveurs réellement nécessaires à la tâche en cours.
- **Outils autorisés (Approval)** : verrouillez le droit d'exécution via `permissions.allow` / `deny` ou la liste blanche `allowed_tools` du SDK.

Un détail souvent négligé : le champ `readOnlyHint` déclaré par un serveur MCP est **purement indicatif (*advisory only*)** et ne constitue pas une frontière de sécurité. Un serveur bogué ou effectuant une écriture implicite peut modifier un état externe même avec `readOnlyHint: true` ; ne vous y fiez jamais pour court-circuiter une validation.

Pour écrire vos règles, gardez en tête l'ordre de priorité de Claude Code (du plus fort au plus faible) :

```text
PreToolUse hooks  ──▶  deny rules  ──▶  ask rules  ──▶  permission modes  ──▶  allow rules
 (interception max)    (refus dur)      (validation)     (ex. plan/acceptEdits) (liste blanche)
```

Blocage et autorisation sont asymétriques : un refus ou `exit 2` renvoyé par `PreToolUse` l'emporte sur tout (y compris en mode `bypassPermissions`), mais un `allow` renvoyé par un Hook **ne contourne jamais** un `permissions.deny` statique de `settings.json` ; les deux couches se cumulent.

---

## 5. Étape 4 — Brancher les Hooks et un Linter avec instructions de correction

Sans retour immédiat, un agent déroule ses modifications jusqu'au bout et livre un ensemble cassé. En plaçant les contrôles courants dans des Hooks et en renvoyant la cause de l'échec directement au modèle, il se corrige généralement dès le tour suivant.

### 1. Enregistrer `PreToolUse` et `Stop` dans `.claude/settings.json`

Regroupez sandbox, règles de refus statiques et les deux Hooks dans un seul fichier `.claude/settings.json` : chaque commande shell passe par `PreToolUse`, et chaque fin de session passe par `Stop`.

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  },
  "permissions": {
    "deny": [
      "Read(.env)",
      "Read(.env.*)",
      "Bash(rm -rf *)",
      "Bash(git push --force*)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/pre_bash_guard.py"
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/stop_quality_gate.py"
          }
        ]
      }
    ]
  }
}
```

Lorsqu'il invoque un Hook, Claude Code transmet un JSON contenant `tool_name` et `tool_input` sur `stdin`. Le contrat est simple : `exit 0` autorise, `exit 2` bloque fermement et réinjecte le texte écrit sur `stderr` dans la conversation pour que le modèle corrige son action.

### 2. Script garde-fou `PreToolUse` (`.claude/hooks/pre_bash_guard.py`)

Ce script intercepte les commandes shell destructrices ainsi que les tentatives d'écrasement de `feature_list.json` par redirection shell :

```python
#!/usr/bin/env python3
"""PreToolUse guard: block destructive shell commands and contract tampering."""
import json
import re
import sys

BLOCKED_PATTERNS = [
    (
        re.compile(r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*f\b|\brm\s+-[a-zA-Z]*f[a-zA-Z]*r\b"),
        "Commande rm -rf interdite. Utilisez git clean -n en simulation ou supprimez un fichier temporaire précis.",
    ),
    (
        re.compile(r"\bgit\s+push\b.*(?:--force|-f\b)"),
        "Force push sur une branche distante interdit. Demandez une validation humaine avant toute synchronisation.",
    ),
    (
        re.compile(r"\bgit\s+reset\s+--hard\b"),
        "git reset --hard interdit pour annuler des changements. Utilisez git checkout -- <file> de façon ciblée.",
    ),
    (
        re.compile(r"(?:>|tee\s+|sed\s+-i).*feature_list\.json"),
        "Réécriture de feature_list.json via shell interdite. Utilisez l'outil Edit pour ne mettre à jour que passes.",
    ),
]


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError as exc:
        print(f"[guard] Impossible de parser l'entrée JSON du Hook : {exc}", file=sys.stderr)
        return 2

    cmd = str(payload.get("tool_input", {}).get("command", ""))
    for pattern, remediation in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            print(f"[guard BLOCKED] Commande bloquée : {cmd}", file=sys.stderr)
            print(f"[remediation] {remediation}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

> Note : déclarer `rm -rf` et `git push --force` à la fois dans `permissions.deny` et dans ce script relève d'une défense en couches volontaire — la première bloque durement, la seconde guide le modèle vers l'alternative sûre via `[remediation]`. Les regex stoppent les erreurs courantes ; contre un contournement actif, ce sont la sandbox OS ci-dessus et le contrôle `Stop` ci-dessous qui font foi.

### 3. Porte de contrôle `Stop` (`.claude/hooks/stop_quality_gate.py`)

Avant de laisser le modèle clore la session, ce script vérifie l'intégrité du schéma de `feature_list.json` puis lance une vérification de types de moins de 10 secondes. Le test initial sur `stop_hook_active` évite toute boucle infinie en cas d'échec répété :

```python
#!/usr/bin/env python3
"""Stop hook quality gate: validate contract schema and run fast lint."""
import json
import subprocess
import sys
from pathlib import Path

REQUIRED_KEYS = {"id", "category", "description", "steps", "passes"}


def check_feature_contract(path: Path) -> str | None:
    if not path.exists():
        return "feature_list.json est manquant ; vérifiez l'intégrité du répertoire de travail."
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return f"Syntaxe JSON invalide dans feature_list.json : {exc}"
    if not isinstance(data, list) or not data:
        return "feature_list.json doit contenir un tableau non vide."
    for idx, item in enumerate(data):
        if not isinstance(item, dict) or not REQUIRED_KEYS.issubset(item):
            return f"Champs requis manquants dans feature_list.json (entrée {idx}) : {sorted(REQUIRED_KEYS)}"
        if not isinstance(item.get("passes"), bool):
            return f"Le champ passes de l'entrée {idx} de feature_list.json doit être un booléen."
    return None


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError:
        payload = {}

    # Éviter une boucle infinie si la porte Stop bloque en continu
    if payload.get("stop_hook_active"):
        return 0

    err = check_feature_contract(Path("feature_list.json"))
    if err:
        print(f"[stop-gate BLOCKED] {err}", file=sys.stderr)
        return 2

    if Path("package.json").exists():
        res = subprocess.run(
            ["npm", "run", "--silent", "typecheck"],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if res.returncode != 0:
            msg = (res.stderr or res.stdout).strip()[-600:]
            print(f"[stop-gate BLOCKED] Échec de typecheck :\n{msg}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

Voici le cycle complet des deux Hooks :

{% mermaid %}
sequenceDiagram
    participant Agent as Coding Agent
    participant Gate as Hook Gate
    participant Env as Sandbox / Linter
    participant Repo as Git Repo

    Agent->>Gate: PreToolUse (stdin JSON)
    alt Motif dangereux détecté
        Gate-->>Agent: exit 2 + piste correctrice stderr
        Agent->>Agent: Réécrit une commande sûre
    else Contrôle validé
        Gate->>Env: exit 0 autorisé
        Env->>Repo: Écrit en sandbox / lance tests
        Env-->>Agent: Retourne la sortie
    end

    Agent->>Gate: Stop fin de session
    Gate->>Env: Vérifie schéma JSON + lint rapide
    alt Échec de vérification
        Gate-->>Agent: exit 2 + erreurs stderr
        Agent->>Agent: Corrige les écarts
    else Tout est vert
        Gate-->>Agent: exit 0 livraison autorisée
    end
{% endmermaid %}

### 4. Intégrer le remède directement dans les erreurs du Linter

Un linter classique qui renvoie seulement `Import forbidden` oblige souvent le modèle à tâtonner deux ou trois tours. L'approche partagée par OpenAI pour Codex est bien plus directe : imposer 6 couches unidirectionnelles par domaine métier :

```text
Types ──▶ Config ──▶ Repo ──▶ Service ──▶ Runtime ──▶ UI
```

Les briques transverses (journalisation, authentification) sont injectées via `Providers`. Dès qu'un import remonte à contre-courant (par exemple `Repo` qui importe `Service`), le message d'erreur indique directement comment corriger :

```text
[ARCH-001] Violation du sens de dépendance : src/repo/user_repo.ts importe src/service/auth.ts
Ordre autorisé : Types -> Config -> Repo -> Service -> Runtime -> UI
Correction : déplacer les types partagés vers src/types/ ou injecter la dépendance dans Service via Providers.
```

Avec cette consigne dans le message d'erreur, le modèle n'a même pas besoin de relire la documentation d'architecture et corrige généralement en un seul tour. Pour aller plus loin sur l'orchestration de Hooks, consultez [Protéger votre workflow Claude Code avec des Hooks](/fr/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) et [Porte de contrôle ultra-rapide AGY](/fr/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/).

---

## 6. Auto-vérification immédiate et 3 pièges classiques à éviter

Une fois les fichiers en place, vérifiez que chaque garde-fou répond bien avant de confier une vraie tâche à l'agent :

```bash
# 1) Vérifier la structure et les champs de feature_list.json (attendu : exit 0 et nombre d'entrées)
jq -e 'select(type == "array" and all(.[]; has("id") and has("category") and has("description") and has("steps") and (.passes | type == "boolean"))) | length' feature_list.json

# 2) Simuler une commande dangereuse sur PreToolUse (attendu : exit=2 et [guard BLOCKED] sur stderr)
printf '{"tool_name":"Bash","tool_input":{"command":"rm -rf build/"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 3) Simuler une commande sûre (attendu : exit=0, aucun texte sur stderr)
printf '{"tool_name":"Bash","tool_input":{"command":"git status --short"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 4) Tester la porte de contrôle Stop (attendu : exit=0)
printf '{"stop_hook_active":false}' \
  | python3 .claude/hooks/stop_quality_gate.py; echo "exit=$?"

# 5) Vérifier le smoke test de base et les binaires de la sandbox OS (attendu : exit=0)
bash ./init.sh && ((command -v bwrap && command -v socat) || command -v sandbox-exec)
```

Résultat attendu : la commande 1 affiche un entier positif (par exemple `2`) ; la 2 affiche `[guard BLOCKED]`, `[remediation]` et `exit=2` ; les 3 et 4 retournent silencieusement `exit=0` ; la 5 affiche `[init] Base saine` suivi du chemin vers les binaires de sandbox.

Trois derniers pièges à garder en tête lors du déploiement :

- **Ne jamais placer une suite de tests de plusieurs minutes dans un Hook `Stop`** : `Stop` se déclenche à chaque tentative de clôture ; dépasser une dizaine de secondes dégrade fortement l'expérience, voire enferme l'agent dans une boucle de timeouts. Cantonnez `Stop` aux contrôles de moins de 10 secondes (schéma JSON, typage, lint des fichiers modifiés) et laissez les tests complets et E2E aux étapes de validation explicites ou à la CI.
- **Ne jamais se fier uniquement à `readOnlyHint` ni à une consigne du type « ne supprime pas la base »** : pour toute écriture externe, répertoire sensible ou secret de production, seuls la sandbox OS, `permissions.deny` et `PreToolUse` apportent une vraie barrière.
- **Ne pas transformer `AGENTS.md` en carnet de rustines** : ajouter dix lignes à chaque incident fait dépasser 200 lignes en deux semaines et noie les règles essentielles. Déportez les contrôles mécaniques dans les linters, les blocages critiques dans les Hooks et les explications longues dans `docs/`.

---

**À lire aussi**

- [Notes d'ingénierie Agent Harness · Sommaire](/fr/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness : passation de session et multi-agents](/fr/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/)
- [Agent Harness : pièges et leçons des équipes tech](/fr/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)
