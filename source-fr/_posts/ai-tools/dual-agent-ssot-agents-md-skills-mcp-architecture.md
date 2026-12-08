---
title: "Une seule source de vérité pour deux outils : architecture de réutilisation AGENTS.md, Skills et MCP"
date: 2026-12-08 14:00:00
updated: 2026-12-08 14:00:00
tags:
  - Claude Code
  - Antigravity
  - MCP et intégration d'outils
  - Contexte et règles
categories:
  - Outils IA
description: "Comment éviter la dérive de configuration quand une équipe utilise Claude Code et Antigravity ? Architecture SSOT : référence légère AGENTS.md, Skills partagés, Hooks double protocole et contrôle CI."
cover: /img/ai-tools/dual-agent-ssot-cover.webp
---

Dans votre équipe, certains développent avec **Claude Code**, d'autres avec **Google Antigravity (AGY)**, et vous passez vous-même de l'un à l'autre. En moins de deux semaines, la configuration du dépôt dérive sur deux rails : `CLAUDE.md` et `AGENTS.md` se contredisent, les Hooks sont écrits en double, les Skills évoluent d'un seul côté et les identifiants MCP s'éparpillent dans plusieurs fichiers JSON.

L'article précédent [Google Antigravity (AGY) vs Claude Code : guide pratique de choix et de cohabitation](/fr/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) a clarifié « quand utiliser lequel ». Celui-ci passe directement à la mise en œuvre d'une **architecture de réutilisation à source unique de vérité (SSOT)** : un seul jeu de règles, une seule bibliothèque de Skills, un noyau de Hook unique et un modèle MCP assaini pour piloter les deux outils, verrouillés par 30 lignes de contrôle CI anti-dérive.

<!-- more -->

---

## 1. Les 4 lignes de fracture d'un dépôt double outil et le principe clé

Empiler deux configurations dans un même dépôt sans découpage en couches fait systématiquement apparaître quatre points de rupture :

| Zone de dérive | Désynchronisation typique | Stratégie de convergence SSOT |
| :--- | :--- | :--- |
| Couche Rules | Une ligne rouge ajoutée dans `CLAUDE.md` reste invisible pour AGY ; modifier `.agents/rules/` n'est pas lu par CC | Faire d'`AGENTS.md` à la racine le corps unique ; `CLAUDE.md` se limite à la référence légère `@AGENTS.md` |
| Couche Skills | Le format `SKILL.md` est quasi identique des deux côtés, mais deux copies physiques divergent très vite | Regrouper dans `ai/skills/` et consommer des deux côtés via lien symbolique ou synchro vérifiée par hash en CI |
| Couche Hooks | Noms d'événements et formats de blocage diffèrent : chaque nouvelle regex demande deux modifications | Isoler les règles métier dans `guard_core.py` et n'accrocher aux deux outils qu'un appel fin `--protocol claude/agy` |
| Couche MCP | Secrets en clair dispersés dans des JSON et lancement concurrent de conteneurs Docker/Chrome par session | Ne stocker qu'un modèle assaini dans Git, centraliser les clés dans `~/.env.secrets` (`0600`) et utiliser un proxy à chargement différé |

Toute l'architecture tient en un principe directeur : **logique métier en source unique, adaptateurs fins pour les écarts de protocole** (*Core Once, Thin Adapters Everywhere*).

---

## 2. Topologie SSOT du dépôt : découpler les actifs partagés des adaptateurs fins

Commencez par tracer une frontière physique nette : tout ce que les humains maintiennent vit dans la couche partagée, tandis que les répertoires propres à chaque outil ne gardent que des points d'entrée protocolaires minimes :

{% mermaid %}
flowchart LR
    subgraph SSOT["Noyau partagé (Git)"]
        R["AGENTS.md"]
        S["ai/skills/"]
        H["guard_core.py"]
        M["servers.template.json"]
    end

    subgraph CC["Adaptateur Claude Code"]
        C1["CLAUDE.md (@AGENTS.md)"]
        C2[".claude/settings.json"]
        C3[".claude/skills -> ai/skills"]
        C4[".mcp.json"]
    end

    subgraph AGY["Adaptateur Antigravity"]
        A1[".agents/skills -> ai/skills"]
        A2[".agents/hooks.json"]
        A3[".agents/plugins/*/mcp_config.json"]
    end

    R --> C1
    S --> C3
    S --> A1
    H --> C2
    H --> A2
    M --> C4
    M --> A3
{% endmermaid %}

À la racine du dépôt, l'arborescence reste sobre et n'interfère pas avec le code métier :

```text
repo-root/
├── AGENTS.md                        # Corps unique des règles partagées (10 à 16 Ko max)
├── CLAUDE.md                        # Wrapper fin : @AGENTS.md + contraintes propres à CC
├── .mcp.json                        # Déclaration MCP projet Claude Code
├── .claude/
│   ├── settings.json                # Liste blanche permissions + Hooks (--protocol claude)
│   └── skills -> ../ai/skills       # Pointeur vers le répertoire unifié des Skills
├── .agents/
│   ├── hooks.json                   # Hooks (--protocol agy)
│   ├── plugins/
│   │   └── repo-tools/
│   │       └── mcp_config.json      # Déclaration MCP projet AGY (portée par un répertoire plugin)
│   └── skills -> ../ai/skills       # Pointeur vers le répertoire unifié des Skills
├── ai/
│   ├── skills/                      # SKILL.md unifiés et scripts de validation associés
│   └── mcp/
│       └── servers.template.json    # Modèle MCP assaini (aucun secret en clair)
└── scripts/
    └── agent-hooks/
        ├── guard_core.py            # Noyau garde-fou unique (blocage commandes / scan secrets)
        └── check_ssot_drift.py      # Script CI de contrôle de dérive et de budget
```

---

## 3. Couche Rules : `AGENTS.md` comme corps principal, `CLAUDE.md` comme fine référence

La couche de règles craint deux choses : la duplication et l'embonpoint.

Antigravity découvre nativement `AGENTS.md` en remontant l'arborescence, avec un plafond strict par fichier et sur le budget total en octets (voir [Rules : découverte hiérarchique d'AGENTS.md / GEMINI.md et budget de contexte](/fr/2026/11/28/antigravity/05-rules-agents-md-and-budget/)). Claude Code charge nativement `CLAUDE.md` et sait inclure un Markdown externe grâce à la syntaxe `@path/to/file` (voir [Lecture approfondie de la doc officielle : Comment Claude mémorise votre projet](/fr/2026/03/22/ai-tools/official-docs/memory/)).

Ce point commun permet un partage sans aucune copie. Regroupez les commandes de build, lignes rouges, conventions de commit et l'index des répertoires dans `AGENTS.md` à la racine en restant sous **150 lignes / 10 Ko**, puis limitez `CLAUDE.md` à 5 à 10 lignes :

```markdown
# Règles du projet pour Claude Code

@AGENTS.md

## Spécifique à Claude Code
- Les Subagents modifiant des fichiers en parallèle ne doivent jamais toucher le même lockfile ou fichier de configuration.
- Exécuter `/compact` avec un résumé des fichiers vérifiés avant que le contexte ne dépasse 70 %.
```

{% note info %}
Si votre équipe inclut des postes Windows sans mode développeur où les liens symboliques sont contraignants : `AGENTS.md` + `@AGENTS.md` est une simple inclusion texte qui fonctionne nativement partout ; pour `skills/`, remplacez les symlinks par un script de synchronisation de 15 lignes et vérifiez en CI que les empreintes de `.claude/skills/` et `.agents/skills/` restent identiques à `ai/skills/`.
{% endnote %}

---

## 4. Couche Skills : un seul `SKILL.md` compatible chargement progressif des deux côtés

Les deux plateformes appliquent la **divulgation progressive (*Progressive Disclosure*)** : au démarrage de session, seuls les courts champs `name` et `description` sont chargés ; le contenu complet de `SKILL.md` et ses scripts ne sont lus que lorsque le scénario correspond.

Pour qu'un même pack de compétences se déclenche de manière fiable des deux côtés, respectez ces trois conventions :

| Axe | Rédaction compatible inter-outils | Piège à éviter |
| :--- | :--- | :--- |
| Front Matter | S'appuyer uniquement sur les champs universels `name` et `description` | Ne pas exiger d'option avancée propre à un seul outil comme prérequis |
| Instructions d'étape | Décrire les actions par intention + commande CLI (ex. lancer `npm run build`) | Ne pas coder en dur un nom d'outil interne ; laisser chaque Agent faire le mapping |
| Vérification déterministe | Encapsuler comptages et contrôles dans des scripts `scripts/*.py` ou `*.mjs` voisins | Ne pas compter sur le langage naturel pour que le modèle compte à l'œil des dizaines de fichiers |

Les mécanismes détaillés de chaque outil sont présentés dans [Skills : chargement progressif via SKILL.md et packs de procédures personnalisés](/fr/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) et [Lecture approfondie de la doc officielle : Agent Skills (extension de compétences)](/fr/2026/03/21/ai-tools/official-docs/skills/).

---

## 5. Couche Hooks : un noyau unique + flux séquentiel double protocole `--protocol`

Les Hooks constituent la couche la plus fréquemment dupliquée. En séparant **décodage/encodage protocolaire** et **décision métier**, les échanges à l'exécution restent limpides :

{% mermaid %}
sequenceDiagram
    participant CC as Claude Code
    participant AGY as Antigravity
    participant G as guard_core.py

    CC->>G: stdin JSON (--protocol claude)
    Note over G: Extraction uniforme de command + validation regex/AST
    G-->>CC: exit 2 + motif de blocage sur stderr

    AGY->>G: stdin protojson (--protocol agy)
    Note over G: Réutilisation du même moteur de règles
    G-->>AGY: exit 0 + stdout {"decision":"allow|deny"}
{% endmermaid %}

Voici un squelette double protocole directement adaptable (`scripts/agent-hooks/guard_core.py`) :

```python
#!/usr/bin/env python3
"""Garde-fou de commandes double protocole pour Claude Code et Antigravity."""
import argparse
import json
import re
import sys

BLOCKED_PATTERNS = [
    (re.compile(r"\bgit\s+push\s+.*--force\b"), "Le force push est bloqué par la politique du dépôt."),
    (re.compile(r"\brm\s+-rf\s+/(?:\s|$)"), "La suppression récursive de la racine est strictement interdite."),
    (re.compile(r"\b(?:cat|less|head|tail)\s+.*\.env\.secrets\b"), "La lecture directe du coffre de secrets est bloquée."),
]


def extract_command(payload: dict, protocol: str) -> str:
    """Normalise le champ de commande entre les charges utiles Claude Code et AGY."""
    if protocol == "claude":
        tool_input = payload.get("tool_input") or {}
        return str(tool_input.get("command") or "")
    # Le protojson PreToolUse d'AGY porte la commande sous toolCall.args.CommandLine
    tool_call = payload.get("toolCall") or {}
    args_obj = tool_call.get("args") or {}
    return str(args_obj.get("CommandLine") or args_obj.get("command") or "")


def evaluate_command(cmd: str) -> str | None:
    """Renvoie le motif de blocage si la commande enfreint la politique, sinon None."""
    for pattern, reason in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            return reason
    return None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--protocol", choices=["claude", "agy"], required=True)
    args = parser.parse_args()

    raw = sys.stdin.read().strip()
    if not raw:
        if args.protocol == "agy":
            print(json.dumps({"decision": "allow"}))
        return 0
    payload = json.loads(raw)
    cmd = extract_command(payload, args.protocol)
    reason = evaluate_command(cmd)
    if not reason:
        if args.protocol == "agy":
            print(json.dumps({"decision": "allow"}))
        return 0

    if args.protocol == "claude":
        # Claude Code : exit 2 bloque l'exécution et renvoie stderr au modèle
        print(f"[repo-guard] {reason}", file=sys.stderr)
        return 2

    # Antigravity : réponse structurée JSON deny sur stdout
    print(json.dumps({"decision": "deny", "reason": f"[repo-guard] {reason}"}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

Il suffit alors d'une seule ligne d'invocation par outil (en tenant bien compte de la différence de répertoire de travail) :
- `.claude/settings.json` : `python3 -B "$CLAUDE_PROJECT_DIR/scripts/agent-hooks/guard_core.py" --protocol claude`
- `.agents/hooks.json` : `python3 -B ../scripts/agent-hooks/guard_core.py --protocol agy` (AGY exécute les Hooks projet avec `.agents/` comme répertoire courant)

Toute règle ajoutée ou modifiée dans ce fichier unique s'applique instantanément des deux côtés. Pour des garde-fous avancés (anti-contournement AST/heredoc et porte de contrôle `Stop` en `< 1 s`), consultez [Isolation projet .agent/, Hooks double protocole et plugins DB/Redis en lecture seule](/fr/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) et [De la configuration mono-poste à l'ingénierie multi-hôtes : porte de contrôle ultra-rapide, découpage en 3 plugins et activation à la demande](/fr/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/).

---

## 6. Isolation MCP et 30 lignes de porte de contrôle CI anti-dérive

Côté MCP, trois lignes directrices suffisent : le dépôt ne versionne qu'un modèle assaini (`ai/mcp/servers.template.json`) où tous les tokens sont des variables d'environnement ; les vraies clés locales vivent dans `~/.env.secrets` (`chmod 600`) et sont injectées à la volée dans chaque processus par un wrapper ; les services lourds comme Chrome DevTools ou Jira passent derrière un proxy `stdio` à chargement différé afin d'éviter de lancer des conteneurs ou un navigateur dès l'ouverture d'une session.

Notez que les emplacements MCP projet diffèrent entre les deux outils : Claude Code lit `.mcp.json` à la racine, tandis qu'Antigravity charge les configurations MCP projet depuis `.agents/plugins/<plugin>/mcp_config.json` (et au niveau global dans `~/.gemini/config/mcp_config.json`, voir [MCP et MCP Apps : intégration d'outils externes et interfaces embarquées ui://](/fr/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)).

Une fois la structure en place, branchez ces 30 lignes de `scripts/agent-hooks/check_ssot_drift.py` en vérification de PR ou en pre-commit pour stopper mécaniquement toute dérive de règles ou fuite de secret :

```python
#!/usr/bin/env python3
"""Vérifie les invariants SSOT entre les configurations Claude Code et Antigravity."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
errors: list[str] = []

agents_md = ROOT / "AGENTS.md"
claude_md = ROOT / "CLAUDE.md"

# 1. AGENTS.md doit exister et rester sous un budget de contexte sûr inter-outils (16 Ko)
if not agents_md.is_file():
    errors.append("Fichier AGENTS.md manquant à la racine")
elif agents_md.stat().st_size > 16 * 1024:
    errors.append(f"AGENTS.md dépasse le budget de 16 Ko ({agents_md.stat().st_size} octets)")

# 2. CLAUDE.md doit rester un wrapper léger référençant @AGENTS.md
if claude_md.is_file():
    cc_text = claude_md.read_text(encoding="utf-8")
    if "@AGENTS.md" not in cc_text:
        errors.append("CLAUDE.md ne contient pas la référence @AGENTS.md")
    if len(cc_text.encode("utf-8")) > 4 * 1024:
        errors.append("CLAUDE.md est trop volumineux ; déplacer les règles partagées dans AGENTS.md")

# 3. Vérifier l'absence de tokens secrets codés en dur dans les fichiers MCP/settings versionnés
SECRET_RE = re.compile(r"(?:sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,})")
scan_targets = [
    ROOT / ".mcp.json",
    ROOT / ".claude/settings.json",
    ROOT / ".agents/hooks.json",
    *ROOT.glob(".agents/plugins/*/mcp_config.json"),
]
for p in scan_targets:
    if p.is_file() and SECRET_RE.search(p.read_text(encoding="utf-8")):
        errors.append(f"Secret potentiel codé en dur détecté dans {p.relative_to(ROOT)}")

if errors:
    print("Échec du contrôle de dérive SSOT :\n - " + "\n - ".join(errors), file=sys.stderr)
    sys.exit(1)
print("Contrôle de dérive SSOT réussi.")
```

---

## 7. Limites d'application : quand **ne pas** adopter cette architecture ?

Toute abstraction a un coût de maintenance. Dans les trois situations suivantes, la configuration native d'un seul outil reste préférable :

1. Dépôts personnels éphémères ou n'utilisant qu'un seul outil : ajouter un dossier `ai/` et des adaptateurs protocolaires relève de la sur-ingénierie ; un simple `AGENTS.md` ou `CLAUDE.md` suffit amplement.
2. Projets fortement adossés aux fonctions exclusives d'une seule plateforme (comme les MCP Apps `ui://` d'AGY ou un protocole de plugin spécifique à Claude Code) : n'amputez pas ces capacités pour un plus petit dénominateur commun, laissez-les vivre dans le répertoire propre à l'outil.
3. Dépôts jeunes sans CI branchée ni revue des changements de règles : sans `check_ssot_drift.py` pour garder l'alignement, multiplier les répertoires ne fait qu'alourdir la prise en main des nouveaux arrivants.

---

## Synthèse : ordre de migration en 15 minutes

Une fois la cohabitation des deux outils confirmée dans votre équipe, déroulez ces 5 étapes dans l'ordre :

1. Consolider les lignes rouges partagées dans `AGENTS.md` à la racine (10 à 16 Ko max) et réduire `CLAUDE.md` à une référence `@AGENTS.md` ;
2. Déplacer les workflows réutilisables dans `ai/skills/` et les partager des deux côtés par lien symbolique ou script de synchro vérifié ;
3. Extraire la logique anti-suppression et les portes de contrôle incrémentales dans `scripts/agent-hooks/guard_core.py`, avec un simple relais `--protocol` de chaque côté ;
4. Ne garder dans Git que des déclarations MCP assainies, regrouper les secrets locaux dans `~/.env.secrets` (`0600`) et placer les services lourds derrière un proxy à chargement différé ;
5. Brancher `check_ssot_drift.py` sur les vérifications de PR pour bloquer avant fusion toute surcharge de règles ou fuite d'identifiants.

Lectures complémentaires associées :
- Choix d'outil et synergies : [Google Antigravity (AGY) vs Claude Code : guide pratique de choix et de cohabitation](/fr/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- Dépannage rapide des deux outils : [FAQ dépannage Claude Code](/fr/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/) | [FAQ pratique Google Antigravity (AGY)](/fr/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- Synchronisation multi-machines : [Sauvegarde de l'environnement AGY local, adaptation multiplateforme et initialisation en une commande](/fr/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
