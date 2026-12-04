---
title: "Développement avec le SDK Python et guide complet de migration depuis Claude Code"
date: 2026-11-28 20:00:00
updated: 2026-11-28 20:00:00
tags:
  - Antigravity
  - Gemini
  - Ingénierie
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 15
description: "Décryptage du SDK Python google-antigravity (gestionnaire de contexte asynchrone, permissions CapabilitiesConfig et écoute en streaming de thoughts/tool_calls) et guide complet pour migrer en douceur depuis Claude Code, Cursor, Codex et Gemini CLI vers AGY."
cover: /img/antigravity/15-sdk-migration-cover.webp
---

Les 14 articles précédents ont pratiquement fait le tour d'Antigravity (AGY) en tant qu'outil CLI et plateforme d'équipe. Ce dernier volet de la série s'attaque à deux problèmes très concrets de mise en production : d'une part, comment utiliser le SDK Python officiel lorsque `agy -p` dans un script Shell ne suffit plus et qu'il faut embarquer l'Agent directement dans un service Python ou une suite d'évaluation automatisée ; d'autre part, si vous avez déjà accumulé un ensemble complet de MCP, Skills, Subagents et fichiers de règles dans Claude Code, Cursor, Codex ou Gemini CLI, comment tout migrer en une fois tout en gardant la possibilité de revenir en arrière sans laisser la moindre trace.

J'ai vérifié ces deux sujets point par point d'après la documentation de référence officielle `sdk.md` et le Skill intégré `migrate-agent-settings`. Voici directement l'essentiel opérationnel ainsi que les cas limites où l'on se fait le plus facilement piéger.

<!-- more -->

## 1. Quand utiliser le SDK Python plutôt que `agy -p` ?

L'article 02 présentait le mode non interactif `agy -p --output-format stream-json`. Pour ajouter une étape de revue automatique dans GitHub Actions ou transformer du texte dans un pipeline Shell, la CLI suffit largement : inutile d'introduire une dépendance Python.

En revanche, dès que vous entrez dans les scénarios ci-dessous, passer au SDK Python `google-antigravity` devient nettement plus confortable :

| Critère de comparaison | `agy -p --output-format stream-json` | SDK Python `google-antigravity` |
| --- | --- | --- |
| Cas d'usage typiques | Pipelines Shell, étapes CI unitaires, scripts rapides | Intégration dans des services Python, frameworks de test et d'évaluation automatisés |
| Consommation des événements | Parsing manuel du flux texte JSONL sur `stdout` | Itération directe sur le flux de réponse, `thoughts` et `tool_calls` fortement typés |
| Politiques et permissions | Dépend de la configuration globale, du dépôt et des options CLI | Déclaration directe dans le code via `LocalAgentConfig` et `CapabilitiesConfig` |
| Réutilisation interactive | Appel headless en un tour ou reprise avec `--resume` | Lancement d'un assistant terminal sur mesure en deux lignes avec `run_interactive_loop` |

En une phrase : utilisez `agy -p` pour de l'orchestration externe, et passez directement au SDK Python dès que vous devez vous brancher sur du code métier Python existant, des assertions `pytest` ou un système de journaux (logs) asynchrone.

![Architecture d'exécution du SDK Python google-antigravity et correspondance de migration des quatre écosystèmes dont Claude Code](/img/antigravity/15-sdk-migration-map.webp)

## 2. Prise en main concrète du SDK Python `google-antigravity`

### 2.1 Installation : passez impérativement par le wheel PyPI, ne copiez pas les sources

Le dépôt officiel du SDK se trouve sur GitHub à l'adresse `google-antigravity/antigravity-sdk-python`, et l'installation est immédiate :

```bash
pip install google-antigravity
```

{% note warning %}
**Avertissement impératif à l'installation** : ne cédez pas à la tentation de copier directement les fichiers `.py` depuis le dépôt source dans votre projet. Le SDK repose sur un binaire d'exécution compilé, distribué exclusivement dans le wheel spécifique à la plateforme (*platform-specific wheel*) publié sur PyPI. Installez toujours via `pip install google-antigravity` afin d'obtenir le binaire runtime compatible.
{% endnote %}

### 2.2 Objets clés et conception sécurisée « lecture seule par défaut »

La surface d'entrée du SDK reste volontairement minimaliste, articulée autour de trois classes principales : `Agent`, `LocalAgentConfig` et `CapabilitiesConfig`.

- `Agent(config)` est un gestionnaire de contexte asynchrone qui s'ouvre et se libère avec `async with Agent(config) as agent:`. Il prend intégralement en charge la découverte du binaire sous-jacent, l'assemblage des outils, l'enregistrement des Hooks et le chargement des politiques par défaut, puis nettoie automatiquement les ressources à la sortie du bloc.
- `LocalAgentConfig(system_instructions=..., capabilities=...)` déclare le prompt système et le périmètre de capacités. Il **démarre en lecture seule par défaut** (*read-only by default*) : si `capabilities` n'est pas fourni, le modèle peut uniquement lire et ne peut rien modifier ; ce n'est qu'en passant explicitement `capabilities=CapabilitiesConfig()` que les outils d'écriture et d'exécution tels que `edit_file` ou `run_command` sont activés.

Commençons par un exemple minimal en lecture/écriture qui valide l'initialisation et l'affichage en streaming du texte de réponse :

```python
import asyncio
import sys
from google.antigravity import Agent, LocalAgentConfig, CapabilitiesConfig


async def main() -> None:
    # Lecture seule par défaut ; passer explicitement CapabilitiesConfig() pour activer les outils d'écriture comme edit_file / run_command
    config = LocalAgentConfig(
        system_instructions="You are an expert assistant for codebase navigation.",
        capabilities=CapabilitiesConfig(),
    )

    async with Agent(config) as agent:
        # agent.chat() renvoie immédiatement l'objet réponse sans bloquer la coroutine courante
        response = await agent.chat("Write a short python script to list files.")

        async for token in response:
            sys.stdout.write(token)
            sys.stdout.flush()
        print()


if __name__ == "__main__":
    asyncio.run(main())
```

### 2.3 Les trois canaux de streaming et un script d'audit asynchrone pour la CI

L'objet `response` renvoyé par `await agent.chat(...)` expose simultanément trois flux asynchrones, particulièrement utiles pour la supervision et les assertions de test en ingénierie :

1. **Flux de tokens du corps de réponse** : `async for token in response:`, pour consommer le texte final au fil de l'eau ;
2. **Flux du processus de réflexion** : `async for thought in response.thoughts:`, pour écouter en temps réel les deltas de raisonnement du modèle et les router séparément vers des journaux d'évaluation ou un panneau de débogage front-end sans polluer la réponse principale ;
3. **Flux fortement typé d'appels d'outils** : `async for call in response.tool_calls:`, pour recevoir en direct les événements d'appel d'outils fortement typés et lire directement `call.name` et `call.args`.

Voici un exemple complet prêt à être adapté en script d'audit CI ou de banc d'évaluation. On y omet volontairement `capabilities` afin de maintenir l'Agent dans son mode lecture seule par défaut, puis on consomme en parallèle les trois flux avec `asyncio.gather` avant de vérifier par assertion qu'aucun outil d'écriture n'a été déclenché :

```python
import asyncio
import json
import sys
from pathlib import Path
from google.antigravity import Agent, LocalAgentConfig


async def stream_answer(response) -> str:
    chunks: list[str] = []
    async for token in response:
        sys.stdout.write(token)
        sys.stdout.flush()
        chunks.append(token)
    print()
    return "".join(chunks)


async def collect_thoughts(response) -> list[str]:
    thoughts: list[str] = []
    async for thought in response.thoughts:
        thoughts.append(str(thought))
    return thoughts


async def audit_tool_calls(response) -> list[dict]:
    records: list[dict] = []
    async for call in response.tool_calls:
        print(f"[ToolCall] {call.name} args={call.args}", file=sys.stderr)
        records.append({"name": call.name, "args": call.args})
    return records


async def run_ci_audit() -> None:
    # Ne pas passer capabilities : impose le mode lecture seule par défaut
    config = LocalAgentConfig(
        system_instructions=(
            "Vous êtes un assistant d'audit de sécurité CI. Lisez uniquement la configuration du dépôt et produisez la liste des risques ; toute modification de fichier est strictement interdite."
        ),
    )

    async with Agent(config) as agent:
        response = await agent.chat(
            "Inspecter la configuration et les scripts CI du dépôt courant, puis lister les endroits présentant des risques de privilèges élevés ou de fuite d'identifiants."
        )
        answer, thoughts, tool_calls = await asyncio.gather(
            stream_answer(response),
            collect_thoughts(response),
            audit_tool_calls(response),
        )

    # Persister la trace d'audit pour faciliter le rejeu et l'évaluation
    Path("audit-trace.json").write_text(
        json.dumps(
            {
                "answer_length": len(answer),
                "thought_chunks": len(thoughts),
                "tool_calls": tool_calls,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    # Effectuer directement des assertions sur les tool_calls fortement typés dans la suite de tests
    write_tools = {"edit_file", "write_file", "run_command"}
    violated = [c["name"] for c in tool_calls if c["name"] in write_tools]
    assert not violated, f"L'audit en lecture seule a déclenché des outils d'écriture inattendus : {violated}"


if __name__ == "__main__":
    asyncio.run(run_ci_audit())
```

### 2.4 Lancer un terminal interactif personnalisé en deux lignes de code

Si votre objectif n'est pas un traitement batch sans surveillance, mais plutôt de fournir à votre équipe un assistant interne en ligne de commande doté d'un prompt système fixe et d'un jeu de permissions défini, inutile de recoder une boucle `input()` : réutilisez directement `run_interactive_loop` fourni par le SDK :

```python
import asyncio
from google.antigravity import Agent, LocalAgentConfig, CapabilitiesConfig
from google.antigravity.utils.interactive import run_interactive_loop


async def main() -> None:
    config = LocalAgentConfig(
        system_instructions="Vous êtes l'assistant d'astreinte de mise en production de ce dépôt ; résumez toujours le périmètre d'impact avant toute modification.",
        capabilities=CapabilitiesConfig(),
    )
    async with Agent(config) as agent:
        await run_interactive_loop(agent)


if __name__ == "__main__":
    asyncio.run(main())
```

Vous obtenez immédiatement un terminal interactif multi-tours prêt à l'emploi, bien plus léger à maintenir qu'une gestion d'état maison dans votre code applicatif.

![Consommation en streaming de thoughts/tool_calls avec le SDK Python et mémo pratique du plugin de migration réversible](/img/antigravity/15-sdk-stream-demo.webp)

## 3. Migrer en douceur depuis Claude Code, Cursor, Codex et Gemini CLI

Beaucoup d'utilisateurs chevronnés souhaitent essayer AGY, mais hésitent à franchir le pas parce qu'ils ont déjà patiemment construit tout un écosystème de MCP, commandes, Subagents et fichiers de règles dans Claude Code ou Cursor : tout reconfigurer à la main paraît fastidieux, et personne n'a envie de corrompre son environnement actuel pendant la migration.

### 3.1 Stratégie officielle recommandée : migration réversible en 4 étapes dans un plugin unique

AGY intègre nativement le Skill `migrate-agent-settings` : il suffit de lui demander en conversation « aide-moi à migrer mes configurations locales Claude Code / Cursor / Codex vers Antigravity » pour le déclencher. Son architecture repose sur un principe très sain : **rassembler tous les éléments migrés dans un seul répertoire de plugin indépendant** (`~/.gemini/config/plugins/migrated-settings/` recommandé par défaut), sans jamais toucher aux fichiers des outils d'origine.

La procédure impose strictement quatre étapes :

1. **Discover** (inventaire en lecture seule) : analyse les chemins de configuration des quatre écosystèmes sur la machine tout en comparant avec les MCP, Skills, plugins et règles déjà chargés par AGY dans `~/.gemini/config/` (par exemple, si `~/.gemini/GEMINI.md` est déjà actif, il est automatiquement ignoré afin d'éviter toute double injection) ;
2. **Confirm** (validation du plan) : regroupe les éléments par source avec leur nombre et leur nom, indique ceux qui seront ignorés et n'affiche jamais aucun token ni clé API en clair dans la conversation. **Aucune écriture disque n'a lieu avant votre confirmation explicite** ; si un fichier `.mcp.json` ou `.cursor/rules/` appartenant à l'espace de travail courant est détecté, le Skill vous prévient également que son placement dans un plugin global l'appliquera à tous les espaces de travail, afin que vous puissiez choisir de l'inclure ou non ;
3. **Write** (écriture dans un plugin unique) : génère `plugin.json` (en ne conservant que les quatre champs valides `name`, `displayName`, `version`, `description`), `mcp_config.json`, `skills/`, `agents/` et `rules/` ;
4. **Hand back** (vérification et livraison) : relit et vérifie que `plugin.json` et `mcp_config.json` sont bien du JSON valide, puis renvoie le lien vers la page du plugin `customization://migrated-settings`.

Le principal avantage de cette approche est sa **réversibilité totale** : pour comparer, tester ou revenir en arrière, il suffit de désactiver le plugin dans sa page dédiée ou de supprimer l'unique répertoire `~/.gemini/config/plugins/migrated-settings/`. Vous retrouvez un état propre en une seconde, tandis que vos installations Claude Code ou Cursor restent parfaitement intactes.

{% mermaid %}
flowchart TD
    A["Étape 1 : Inventaire lecture seule des anciens actifs<br/>Claude Code / Codex / Cursor / Gemini CLI"] --> B{"Étape 2 : Routage par type d'actif"}
    B -->|"MCP / Skills / Commands<br/>Subagents / Rules"| C["Étape 3 : Écriture dans un plugin réversible unique<br/>~/.gemini/config/plugins/migrated-settings/"]
    B -->|"Claude plugins/<br/>Gemini extensions/"| D["Import direct via commande native<br/>agy plugin import claude / gemini"]
    B -->|"Hooks / Permissions<br/>Règles DB Cursor / ancien SSE"| E["Traitement manuel selon le nouveau contrat<br/>Réécriture des règles ou pont mcp-remote"]
    C --> F["Étape 4 : Validation de la syntaxe JSON<br/>Livraison via customization://migrated-settings"]
    F --> G{"Des variables MCP sont-elles déclarées ?"}
    G -->|"Oui : plugin désactivé par défaut"| H["Renseigner les variables dans la page du plugin puis activer manuellement"]
    G -->|"Non : chargement automatique"| I["Actif dès la conversation suivante"]
{% endmermaid %}

### 3.2 Tableau récapitulatif des fichiers de configuration des quatre écosystèmes

Si vous souhaitez auditer ou réorganiser manuellement vos fichiers, le tableau ci-dessous recense l'ensemble des emplacements inspectés par `migrate-agent-settings` :

| Outil source | Emplacement de la configuration MCP | Skills / Commands / Subagents | Rules / Fichiers d'instructions |
| --- | --- | --- | --- |
| Claude Code | `~/.claude.json` (`mcpServers` au premier niveau) ; `<workspace>/.mcp.json` | `~/.claude/skills/*/SKILL.md` ; `~/.claude/commands/*.md` ; `~/.claude/agents/*.md` | `~/.claude/CLAUDE.md` |
| Codex | `[mcp_servers.<name>]` dans `~/.codex/config.toml` | `~/.codex/skills/*/SKILL.md` ; `~/.codex/prompts/*.md` | `~/.codex/AGENTS.md` |
| Cursor | `~/.cursor/mcp.json` ; `<workspace>/.cursor/mcp.json` | — | `<workspace>/.cursor/rules/*.mdc` |
| Gemini CLI | `mcpServers` dans `~/.gemini/settings.json` | `~/.gemini/commands/**/*.toml` | `~/.gemini/GEMINI.md` |

### 3.3 Les 5 règles de conversion les plus propices aux pièges

Que vous passiez par la migration assistée ou par une adaptation manuelle, ce sont les 5 subtilités suivantes qui déterminent réellement si tout fonctionne du premier coup :

#### 1. Remappage des noms d'outils et champs obligatoires des Subagents Claude Code

Lorsque vous migrez `~/.claude/agents/*.md` vers `agents/<name>.md` dans le plugin, le corps du fichier reste le prompt système, mais le frontmatter YAML doit subir quatre adaptations :

- **Déclarer explicitement le rôle** : ajoutez `subagent: true` et `mainAgent: false` afin d'éviter qu'il ne soit pris pour un Agent principal ;
- **Déclarer explicitement la liste d'outils** : dans AGY, omettre `tools` n'accorde qu'un jeu minimal en lecture seule par défaut ; ainsi, si l'agent Claude d'origine ne spécifiait pas `tools` (synonyme d'accès complet), complétez explicitement avec `[read_file, edit_file, write_file, run_command, manage_task, search_web]` ;
- **Traduire les noms d'outils selon la table de correspondance** : `Read`, `Glob` et `Grep` se mappent vers `read_file` ; `Edit` et `MultiEdit` vers `edit_file` ; `Write` vers `write_file` ; `Bash` vers `run_command` et `manage_task` ; `WebSearch` et `WebFetch` vers `search_web` ; supprimez et consignez les permissions sans équivalent ;
- **Nettoyer les champs propriétaires et éviter les collisions de noms** : retirez `model` et `color` ; si le nom entre en collision avec un Agent intégré ou existant (`self`, `browser`, `research`, `deepagent`, `review-agent`), ajoutez un préfixe d'origine, par exemple `claude-reviewer`.

#### 2. Conversion des Slash Commands / Prompts en Skills et piège des fichiers sans frontmatter

- `~/.claude/commands/*.md`, `~/.codex/prompts/*.md` et `~/.gemini/commands/**/*.toml` de Gemini CLI sont tous convertis en `skills/<name>/SKILL.md`. Pour Gemini CLI, les sous-répertoires imbriqués sont joints par `-` pour former le nom du Skill (par exemple, `git/commit.toml` devient `git-commit`), et le corps reprend celui de la commande (le champ `prompt` dans les fichiers TOML) ;
- Les variables de commande comme `$ARGUMENTS`, `$1` ou `{{args}}` doivent être réécrites sous forme d'instructions en langage naturel (par exemple : « appliquer les étapes ci-dessus à la requête courante de l'utilisateur ») ;
- **Piège très fréquent** : Claude Code tolère un `SKILL.md` sans frontmatter ou sans champ `name`, alors qu'AGY ignore purement et simplement ces fichiers. Lors de la migration, chaque `SKILL.md` doit comporter un frontmatter YAML complet avec un `name` strictement identique au nom du dossier et une `description` non vide ; les sous-répertoires `scripts/` et `references/` d'origine peuvent quant à eux être copiés tels quels.

#### 3. Déclencheurs et normalisation des globs lors du passage de Cursor `.mdc` aux Rules AGY

Lorsqu'un fichier `<workspace>/.cursor/rules/*.mdc` est converti en `rules/<name>.md` indépendant, la condition de déclenchement suit cet ordre de priorité :

1. `alwaysApply: true` → `trigger: always_on` ;
2. `globs` non vide → `trigger: glob` ;
3. `description` non vide → `trigger: model_decision` ;
4. Aucun des deux → `trigger: manual`.

Deux contraintes strictes doivent également être traitées en amont : dans AGY, `globs` doit être une unique chaîne séparée par des virgules et correspond aux chemins absolus ainsi qu'aux noms de fichiers. Il faut donc aplatir les listes YAML, développer les accolades `**/*.{ts,tsx}` en `**/*.ts, **/*.tsx` et préfixer les chemins relatifs par `**/` (`src/**/*.ts` devient `**/src/**/*.ts`). De plus, chaque fichier de règle est plafonné à 24 Ko : si le fichier source dépasse cette limite, ne le tronquez pas silencieusement ; découpez-le plutôt en plusieurs règles ciblées par chemin, et profitez-en pour supprimer les formulations propres aux anciens outils comme « utiliser l'outil Bash ».

#### 4. Variables d'environnement MCP et mécanisme contre-intuitif de `variables`

C'est la principale source d'erreurs MCP après une migration : dans un plugin AGY, `mcp_config.json` **ne développe pas automatiquement les variables d'environnement du système d'exploitation**.

- Les seuls champs reconnus sont `command`, `args`, `env`, `cwd`, `url`, `headers`, `disabled` et `variables` (`type`, `timeout`, `trust` et `alwaysAllow` sont ignorés ; `httpUrl` de Gemini CLI et `url` de Codex sont tous deux mappés vers `url` ; `http_headers` de Codex passe dans `headers`, tandis que `env_http_headers` et `bearer_token_env_var` se traduisent par `${X}` dans `headers` accompagné d'une déclaration dans `variables`) ;
- **Supprimez les entrées de simple transfert de variables d'environnement** : si votre bloc `env` stdio d'origine contenait `"GITHUB_TOKEN": "${GITHUB_TOKEN}"`, `"GITHUB_TOKEN": "$GITHUB_TOKEN"` ou le format Cursor `"${env:GITHUB_TOKEN}"`, il faut justement retirer cette ligne dans le plugin. Une fois supprimée, le sous-processus hérite directement de la variable homonyme de l'environnement courant ; la laisser sans déclarer `variables` transmettrait au contraire la chaîne littérale `${GITHUB_TOKEN}` ;
- **Déclarez explicitement les emplacements nécessitant une véritable interpolation** : pour un serveur MCP distant utilisant `"Authorization": "Bearer ${API_KEY}"`, normalisez `$X`, `${env:X}` et `${X:-default}` en `${X}` (en reportant l'éventuelle valeur par défaut dans la description) et ajoutez le tableau `variables` sous ce serveur (avec `name`, `title` et `description`). Attention : dès qu'au moins un serveur du plugin déclare `variables`, le plugin démarre **désactivé par défaut** ; vous devez renseigner les valeurs dans la page du plugin puis l'activer manuellement ;
- **Développez tous les chemins en chemins absolus avant écriture** : `cwd` ne prend pas en charge la substitution de variables, et les chemins relatifs sont résolus par rapport au répertoire du plugin lui-même. `${workspaceFolder}`, `$HOME`, `~`, les chemins relatifs et `${CLAUDE_PLUGIN_ROOT}` doivent donc tous être convertis en chemins absolus réels avant l'écriture ; si un nom de serveur entre en collision avec une configuration AGY existante, ajoutez un préfixe d'origine (par exemple `claude-github`).

#### 5. Les 4 catégories d'actifs impossibles à migrer automatiquement

Inutile de chercher à forcer la conversion automatique des quatre catégories suivantes ; les traiter séparément selon leur frontière fait gagner beaucoup de temps :

| Actif non migrable automatiquement | Raison | Marche à suivre recommandée |
| --- | --- | --- |
| `hooks` et `permissions` dans `settings.json` de Claude Code | Noms d'outils (`Bash`/`Edit`) et syntaxe protojson/règles différents | Réécrire manuellement en suivant les articles #07 (Hooks) et #14 (moteur de permissions) de cette série |
| `~/.claude/plugins/` et `~/.gemini/extensions/` | Ce sont des plugins/extensions complets et non des réglages épars | Exécuter directement `agy plugin import claude` ou `agy plugin import gemini` |
| Règles utilisateur personnelles stockées dans la base intégrée du client Cursor | Enregistrées dans la base locale de l'application, hors système de fichiers | Copier le texte depuis les réglages de Cursor vers `~/.gemini/config/rules/` |
| Anciens serveurs MCP sur protocole SSE (`"type": "sse"` ou `/sse`) | Les MCP distants d'AGY ciblent Streamable HTTP | Basculer en priorité sur le point de terminaison `/mcp` ; à défaut, utiliser le pont stdio `npx -y mcp-remote <url>` |

## 4. La boucle minimale activable dès aujourd'hui sur l'ensemble des 15 articles

Avec ce 15e article, la série est complète. Quel que soit votre rôle, inutile de tout déployer d'un bloc : attaquez par le point de friction le plus immédiat pour vous :

- **Bascule individuelle au quotidien** : lancez d'abord `migrate-agent-settings` pour regrouper vos anciens MCP et Skills dans le plugin réversible `migrated-settings`, puis ajustez `~/.gemini/config/AGENTS.md`, vos raccourcis préférés et `/plan` afin d'être opérationnel dès le jour même.
- **Standardisation d'un dépôt d'équipe** : versionnez à la racine du projet un fichier `AGENTS.md` concis et des règles `.agents/rules/*.md` découpées par chemin (en restant sous 24 Ko par fichier), puis verrouillez les fichiers sensibles et commandes risquées via `hooks.json` et des règles de permission `deny` ; un simple `git pull` suffit pour toute l'équipe.
- **Automatisation d'ingénierie et évaluation** : commencez par intégrer `agy -p --output-format stream-json` dans vos pipelines CI simples ; dès que vous devez embarquer l'Agent dans une suite de tests Python, observer le flux de raisonnement et poser des assertions strictes sur `tool_calls`, adoptez le SDK Python `google-antigravity` en partant du mode lecture seule par défaut et en n'ouvrant `CapabilitiesConfig` qu'au besoin.

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article précédent : [Moteur de permissions, sandbox terminal OS et gouvernance de politiques d'entreprise](/fr/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/)
- Pour aller plus loin : [Google Antigravity (AGY) · Ingénierie en pratique — Sommaire (6 articles)](/fr/2026/11/28/antigravity/antigravity-advanced-series-index/) — Isolation de session multi-dépôts, proxy MCP à chargement différé, Hooks double protocole et sauvegarde multi-machines en une commande.
