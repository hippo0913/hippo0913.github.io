---
title: "De la configuration mono-poste à l'ingénierie multi-hôtes : porte de contrôle ultra-rapide, découpage en 3 plugins et activation à la demande"
date: 2026-12-01 10:45:00
updated: 2026-12-01 11:22:00
tags:
  - Antigravity
  - Gemini
  - Ingénierie
categories:
  - Guide Pratique Antigravity
series: antigravity-advanced
series_index: 6
description: "Lorsque la CLI Antigravity tourne simultanément sur un poste de développement local, un serveur cloud sans interface graphique et plusieurs dépôts métier, comment sécuriser la qualité du code grâce à une porte de contrôle Stop incrémentale en <1s avec prévention de boucle infinie via transcriptPath, découper la configuration en trois plugins natifs avec activation à la demande multi-hôtes par une seule ligne dans strip_keys, et évaluer pragmatiquement agy-usage ainsi qu'un Sidecar en lecture seule."
cover: /img/antigravity/adv-06-cover.webp
---

Les cinq premiers volets ont permis de roder le lanceur `agyr`, le chargement différé des MCP, les garde-fous d'onglets Chrome multi-sessions ainsi qu'un dépôt privé de sauvegarde d'environnement. Mais dès que cet outillage a été déployé sur un ensemble **« poste de développement quotidien + hôte cloud Linux sans bureau + plusieurs dépôts métier en parallèle »**, quatre nouveaux enjeux de gouvernance multi-machines et d'équipe sont rapidement apparus :

1. **Les règles purement déclaratives laissent toujours passer des écarts** : même lorsque `AGENTS.md` interdit explicitement `git add .` sur le blog, proscrit toute fuite de chemins locaux ou d'IP internes et impose les contrôles d'architecture ainsi que `gofmt` avant tout commit Go, il arrive qu'en plein rush multi-sessions l'Agent termine son tour en laissant des défauts à rattraper manuellement au tour suivant.
2. **Une configuration globale monolithique entre vite en conflit entre machines** : le poste de développement a besoin de Chrome DevTools MCP et du Jira MCP interne, alors que le serveur cloud sans bureau ne dispose ni de navigateur ni de VPN d'entreprise. Tant que tous les Hooks, Skills et MCP restaient empilés dans `~/.gemini/config/hooks.json` et `mcp_config.json`, chaque synchronisation écrasait tout et obligeait à recommenter manuellement la configuration sur le serveur cloud.
3. **Aucune perception fine de la consommation de quota lors des tâches intensives** : le solde instantané affiché par `/usage` ne suffit pas pour estimer la vitesse de consommation ni le temps restant avant épuisement ; pour autant, hors de question d'installer un outil propriétaire opaque ou un agent d'arrière-plan qui brûle des tokens en continu.
4. **Explorer le mécanisme officiel de Sidecar sans laisser de processus tourner à vide** : un Sidecar peut écouter les sessions en arrière-plan, mais pour savoir s'il convient vraiment à un usage CLI et comment garantir une consommation de zéro token, mieux vaut mesurer avec un prototype minimal plutôt que de deviner.

Cet article retrace le passage de tout mon environnement AGY à une architecture **« porte de contrôle ultra-rapide par projet + découpage en trois plugins natifs + activation à la demande multi-hôtes »**, ainsi que l'évaluation mesurée et les arbitrages pragmatiques autour du suivi de quota et des Sidecars, pièges réels compris.

<!-- more -->

![Vue d'ensemble de la porte de contrôle qualité par projet, de l'architecture en trois plugins et de l'activation à la demande multi-hôtes](/img/antigravity/adv-06-plugin-gate-architecture.webp)

---

## 1. Porte de contrôle qualité ultra-rapide par projet : ne vérifier que le différentiel, sans jamais ralentir le tour

La première règle d'or pour déployer `.agents/hooks.json` dans un dépôt est la **discipline sur la latence** : le Hook `Stop` se déclenche à chaque fois que l'Agent s'apprête à conclure sa réponse. Si vous y glissez toute la suite de tests unitaires ou un `hexo generate` complet, chaque fin de tour fige pendant plus de dix secondes et vous finirez par le supprimer vous-même au bout de trois jours.

Je me suis donc fixé une limite stricte sur mes deux dépôts les plus actifs : **n'inspecter que les fichiers modifiés remontés par `git status`, avec un temps total inférieur à 1 seconde**.

### 1.1 Double ligne de défense sur le dépôt du blog (36 ms mesurés)

Le dépôt du blog (Hexo + Butterfly) combine deux garde-fous légers, `PreToolUse` et `Stop`, tous deux aiguillés par le même script `.agents/hooks/blog-guard.py` :

- **`PreToolUse` (`run_command`)** : découpe la ligne de commande avec `shlex` de Python selon `;`, `&&` et `|` en segments indépendants, et n'examine que l'exécutable réel et ses arguments — cela bloque précisément `git add .` / `-A` / `--all` (évitant d'indexer d'un coup des brouillons ou des fichiers non suivis sans rapport) ainsi que `hexo server` / `npm run server`, tout en évitant les faux positifs sur une chaîne comme `git commit -m "ban git add ."`.
- **`Stop` (contrôle qualité incrémental du contenu)** : ne parcourt que les fichiers `source/_posts/**/*.md` modifiés ou non suivis, avec quatre vérifications exécutées en **36 ms** mesurés :
  1. présence de tous les champs obligatoires du frontmatter (`title`, `date`, `categories`) ;
  2. détection de balises shortcode incompatibles avec le thème actif ;
  3. contrôle strict d'anonymisation (chemins réels du répertoire personnel local, IP de réseaux privés, tokens ou clés privées en clair) ;
  4. vérification que chaque image locale `/img/...` référencée dans le corps ou dans `cover:` existe bien sous `source/`.

### 1.2 Routage incrémental sur un dépôt applicatif (4 contrôles en < 0,9 s)

Sur un dépôt mixte Go + TypeScript + Protobuf, `.agents/hooks/opc-quality-gate.py` trie d'abord les changements issus de `git status --porcelain=v1 -uall` par type de fichier : **seules les vérifications correspondant aux fichiers réellement touchés sont exécutées** :

| Type de fichier modifié | Vérification déclenchée | Durée mesurée |
| :--- | :--- | :---: |
| `*.go` (hors code généré) | `scripts/check-architecture.py` + `gofmt -l` | ~30 ms |
| `frontend/**/*.{ts,tsx}` (hors code généré) | `pnpm --dir frontend typecheck` | ~390 ms |
| `proto/**`, `buf*.yaml` | Contrôle de cohérence du code généré `check-generated` | ~430 ms |

### 1.3 Le piège majeur rencontré : pourquoi le Hook `Stop` bouclait-il 10 fois de suite ?

Une fois le script écrit et couvert par des tests unitaires, j'ai lancé une session `agy -p` toute neuve en provoquant volontairement une violation pour valider le flux de bout en bout. Résultat immédiat : **dès que le Hook `Stop` renvoyait `{"decision": "continue", "reason": "..."}`, même en vérifiant `payload.get("continuationActive")` dans le script, l'Agent sur cette version de la CLI percutait encore le blocage 10 fois d'affilée avant d'être interrompu de force par `MAX_FORCED_INVOCATIONS` !**

Un second problème très concret est apparu en parallèle : lorsqu'on travaille avec plusieurs terminaux simultanément, le dépôt contient souvent des fichiers non commités issus d'une session voisine. Si la session courante se limite à une question en lecture seule (sans rien modifier), voir le Hook `Stop` bloquer la réponse à cause du travail en cours d'un autre panneau dégrade fortement l'expérience.

**Solution définitive : lire la fin de `transcriptPath` pour régler d'un coup la boucle infinie et les faux positifs en lecture seule.**

Le payload reçu sur `stdin` par le Hook `Stop` inclut `transcriptPath`, qui pointe vers le journal JSONL de la session courante. Il suffit de lire les 256 derniers Ko du fichier et de remonter jusqu'à l'entrée `USER_INPUT` la plus récente (le début du tour actuel) :

1. si ce tour contient déjà un `SYSTEM_MESSAGE` renfermant `"Stop hook blocked termination:"`, cela signifie qu'un blocage d'avertissement a déjà eu lieu dans ce tour ; on laisse donc passer — **garantissant strictement au maximum 1 blocage par tour et éliminant toute boucle infinie** ;
2. si aucun des `PLANNER_RESPONSE.tool_calls` de ce tour n'a appelé d'outil de modification (`write_file`, `edit_file`, `run_command`, etc.), il s'agit d'un échange purement en lecture seule : même si l'espace de travail contient des fichiers modifiés par une autre session, on laisse passer avec zéro faux positif.

La logique complète tient en moins de 45 lignes et se réutilise directement :

```python
MUTATING_TOOLS = {
    "write_file", "edit_file", "run_command",
    "write_to_file", "replace_file_content",
    "multi_replace_file_content", "multi_edit",
}

def inspect_current_turn(payload: dict) -> tuple[bool, bool, bool]:
    """Retourne (has_transcript, already_blocked_this_turn, has_mutating_tool)."""
    raw = str(payload.get("transcriptPath") or payload.get("transcript_path") or "").strip()
    tp = Path(raw) if raw else None
    if not tp or not tp.is_file():
        return False, False, True

    size = tp.stat().st_size
    with tp.open("rb") as f:
        if size > 262144:
            f.seek(size - 262144)
            f.readline()  # S'aligner sur la prochaine ligne JSON complète
        chunk = f.read().decode("utf-8", errors="ignore")

    already_blocked = False
    has_mutating = False
    saw_user_input = False
    for line in reversed(chunk.splitlines()):
        try:
            rec = json.loads(line)
        except ValueError:
            continue
        rec_type = rec.get("type")
        if rec_type == "USER_INPUT":
            saw_user_input = True
            break
        if rec_type == "SYSTEM_MESSAGE":
            if "Stop hook blocked termination:" in str(rec.get("content") or ""):
                already_blocked = True
        elif rec_type == "PLANNER_RESPONSE":
            for tc in rec.get("tool_calls") or []:
                if isinstance(tc, dict) and tc.get("name") in MUTATING_TOOLS:
                    has_mutating = True

    return True, already_blocked, (has_mutating if saw_user_input else True)
```

Nouvelle validation de bout en bout sur une session vierge après correction :
- article volontairement cassé → bloqué **1 seule fois**, sans aucune boucle ;
- question en lecture seule pendant que des modifications non commitées traînent dans le dépôt → passage direct en 5 secondes, 0 faux blocage.

---

## 2. Une sonde de 5 secondes avant de découper la configuration globale en trois plugins natifs

Une fois les portes de contrôle par projet stabilisées, le point de friction suivant venait du « fourre-tout » global `~/.gemini/config/` : Hooks, Skills et MCP cohabitaient tous dans les fichiers de configuration racine. Pour désactiver Chrome et Jira sur un serveur cloud sans bureau, il fallait éditer le JSON à la main, avant de tout voir écrasé à la synchronisation suivante.

AGY prend nativement en charge les plugins structurés par répertoire (`~/.gemini/config/plugins/<plugin-name>/`), chacun embarquant ses propres `plugin.json`, `hooks.json`, `mcp_config.json` et `skills/`, avec activation ou désactivation en une commande via `agy plugin enable/disable <name>`.

### 2.1 Avant de découper, valider deux comportements subtils avec un plugin sonde temporaire

Avant de lancer la refactorisation, j'ai monté un plugin sonde minimal pour vérifier deux comportements sur une vraie session `agy -p` (puis supprimé la sonde aussitôt), ce qui m'a économisé au bas mot deux heures de débogage :

1. **Le répertoire de travail d'un MCP de plugin au lancement est la racine du plugin** : écrire directement `"args": ["./bin/mcp-lazy-proxy.py", ...]` dans `mcp_config.json` fonctionne nativement, sans coder `/home/<user>` en dur ni dépendre de remplacements de variables par le script de sauvegarde. En ajoutant au passage `os.path.expanduser` dans `mcp-lazy-proxy.py` (pour développer `~` dans la commande, les arguments et `MEMORY_FILE_PATH`), les répertoires de plugins atteignent **0 chemin codé en dur et 0 substitution de modèle**.
2. **Le nom d'un serveur MCP de plugin reçoit automatiquement le préfixe d'espace de noms `<plugin>_`, mais pas les noms d'outils** : par exemple, `chrome-devtools` déclaré dans le plugin `hippo-desktop-chrome` devient `hippo-desktop-chrome_chrome-devtools` dans la session, tandis que `click`, `new_page`, etc. restent inchangés.

> Cette seconde découverte a immédiatement mis en lumière un piège imparable : dans le [volet n° 5](/fr/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/), le script `ui-action-state.py` chargé d'allumer la pastille `🟠` utilisait une égalité stricte `server == "chrome-devtools"`. Sans passer à une recherche par sous-chaîne (`"chrome-devtools" in server or "chrome_devtools" in server`) lors de la migration vers le plugin, le voyant orange aurait cessé de fonctionner !

### 2.2 Découper en trois selon la frontière d'environnement d'exécution

L'erreur classique consiste à découper par « type de fichier » (tous les Hooks dans un paquet, tous les MCP dans un autre), ce qui empêche toujours d'activer ou de désactiver par environnement. La bonne approche consiste à **découper selon la frontière d'exécution, chaque plugin regroupant ses propres Hooks, MCP et Skills** :

| Nom du plugin | Environnement cible | Capacités embarquées | État sur hôte cloud |
| :--- | :--- | :--- | :---: |
| **`hippo-core`** | Commun toutes plateformes | `deny-docker`, `title-waiting-choice`, `session-context-snapshot`, MCP `context7` et `memory` à chargement différé, Skill `sub` | ✅ Activé |
| **`hippo-desktop-chrome`** | Poste de développement avec bureau uniquement | Proxy bidirectionnel `chrome-devtools` à chargement différé anti-interférence, Skill `browser-tab-group` + scripts auxiliaires, `title-ui-action` (Hook voyant `🟠`) | ⛔ `disable` |
| **`hippo-work-jira`** | Poste de travail sur réseau interne uniquement | Proxy MCP `jira-internal` à chargement différé | ⛔ `disable` |

Une fois la migration terminée, on remet les anciens fichiers globaux à vide — `{}` dans `~/.gemini/config/hooks.json` et `{"mcpServers": {}}` dans `~/.gemini/config/mcp_config.json` — puis on valide chaque plugin avec la commande stricte officielle :

```bash
agy plugin validate --strict ~/.gemini/config/plugins/hippo-core
agy plugin validate --strict ~/.gemini/config/plugins/hippo-desktop-chrome
agy plugin validate --strict ~/.gemini/config/plugins/hippo-work-jira
```

(Astuce : le mode `--strict` exige un champ `name` en kebab-case et un champ `version` explicite dans `plugin.json` ; les trois plugins passent avec 0 erreur et 0 avertissement.)

### 2.3 Migration en douceur : laisser un shim transitoire pour les terminaux déjà ouverts

Lors de la bascule réelle, je suis tombé sur un piège très terre-à-terre : **les anciens terminaux `agy` encore ouverts avaient mis en cache au démarrage les chemins absolus de l'ancien `hooks.json`**. Si vous supprimez tout de suite `~/.gemini/config/hooks/deny-docker-agy.py` après la migration, la première invocation de `run_command` dans un terminal non redémarré échoue faute de trouver le script du Hook.

La parade est très simple : laisser temporairement en local dans `~/.gemini/config/hooks/` trois petits scripts relais `os.execv` de moins de 10 lignes (**sans les ajouter au `manifest.json` de sauvegarde**), qui redirigent silencieusement les appels des anciennes sessions vers les nouveaux répertoires de plugins ; une fois tous les vieux terminaux fermés et relancés, on supprime ces trois shims locaux d'un coup.

---

## 3. Activation à la demande multi-hôtes : une ligne dans `strip_keys` pour que l'hôte cloud mémorise `disable`

Une fois les trois plugins séparés, il ne reste qu'**une seule ligne** à ajouter dans le dépôt privé de sauvegarde (voir le [volet n° 4](/fr/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)) pour obtenir une activation différenciée et persistante selon la machine.

Lorsque vous lancez `agy plugin disable <name>`, AGY enregistre l'état de chaque plugin dans le champ racine `plugins` de `~/.gemini/config/config.json`. Il suffit donc d'ajouter `"plugins"` dans le `strip_keys` de `config.json` au sein du `manifest.json` de l'outil de sauvegarde (aux côtés des clés propres à la machine comme `cliRemoteControlHostname`) :

```json
{
  "id": "gemini-config-json",
  "type": "file",
  "source": ".gemini/config/config.json",
  "repo": "files/agy/gemini/config/config.json",
  "templated": true,
  "mode": "0600",
  "strip_keys": [
    "plugins",
    "userSettings.cliRemoteControlHostname",
    "userSettings.remoteControlHostname"
  ]
}
```

Le flux de sauvegarde et de restauration diverge alors naturellement par profil de machine :

{% mermaid %}
flowchart LR
    REPO["Dépôt de sauvegarde privé (synchro intégrale des 3 plugins)<br/>manifest.json : strip_keys += plugins"] --> DEV["Poste de développement (Desktop)<br/>Tous les plugins restent activés"]
    REPO --> CLOUD["Hôte cloud sans bureau (Linux)<br/>agy plugin disable chrome & jira"]
    CLOUD --> PULL["Restauration nocturne via sync.py pull<br/>Préserve plugins et hostname locaux"]
    PULL --> VERIFY["Nouvelle session : seul hippo-core est chargé<br/>Aucun MCP superflu / aucune erreur de Hook bureau"]
{% endmermaid %}

Boucle complète vérifiée sur le serveur cloud sans interface graphique :
1. récupération des trois plugins et passage de `agy plugin validate --strict` ;
2. exécution de `agy plugin disable hippo-desktop-chrome` et `agy plugin disable hippo-work-jira` ;
3. nouvelle exécution de `sync.py restore` (simulant la synchronisation nocturne) afin de vérifier que les désactivations sous `plugins` ainsi que le `cliRemoteControlHostname` du serveur restent intacts dans `config.json` ;
4. ouverture d'une session `agy` vierge : seuls `hippo-core_context7`, `hippo-core_memory` et le Skill `sub` sont chargés, `docker ps` reste bien bloqué par `deny-docker`, la recherche sur le MCP `memory` fonctionne normalement, et ni Chrome ni Jira ne sont chargés.

---

## 4. Suivi de quota et Sidecar : mesures réelles et art de la retenue

Une fois les portes de contrôle et les plugins en ordre de marche, j'ai profité de l'élan pour tester deux pistes très populaires côté communauté et documentation officielle : **le suivi de consommation de quota (`agy-usage`)** et **un démon Sidecar en arrière-plan**. Ce sont deux terrains propices aux détours inutiles — et après les avoir fait fonctionner de bout en bout, ma conclusion s'est révélée volontairement sobre : **ne laisser aucun des deux tourner en permanence en arrière-plan**.

### 4.1 `agy-usage` : pourquoi l'avoir désinstallé après avoir audité son code et validé l'échantillonnage périodique ?

L'outil open source en Rust `agy-usage` suit le quota restant par compartiment de modèle, calcule la vitesse de consommation (`Rate/h`) et génère un tableau de bord HTML entièrement local. Avant de l'installer, j'ai audité ligne par ligne son code source et son `Cargo.toml` :
- **zéro dépendance réseau supplémentaire** : aucune requête HTTP sortante, l'outil se borne à appeler `agy -p /usage --output-format json` en local ;
- **stockage strictement local** : les relevés sont écrits en JSONL dans `~/.local/share/agy-usage/samples.jsonl` et le rapport HTML embarque ses scripts de graphiques hors ligne.

Après vérification du SHA-256 de l'archive et installation, j'ai testé de bout en bout `agy-usage install-timer` (un timer `systemd` utilisateur toutes les 5 minutes), l'interface TUI (`agy-usage show --once`) et le rapport hors ligne (`agy-usage html`).

> **Petit piège sur Ubuntu 22.04** : le binaire précompilé officiel affiche sur `stderr` une ligne `weak version 'GLIBC_2.39' not found` sur GLIBC 2.35. Il s'agit d'un avis de symbole faible sans conséquence : toutes les sous-commandes ainsi que `agy-usage.service` renvoient le code de sortie 0 et enregistrent correctement les relevés (`collected 4 buckets` mesuré).

Mais une fois l'outil en route, je me suis posé une question simple à tête reposée :
- `agy-usage` ne reste pas affiché en permanence dans le terminal courant ; le seul intérêt de lancer `agy -p /usage` toutes les 5 minutes en arrière-plan (~1,9 s de CPU par exécution) est de constituer des courbes historiques et des prévisions d'épuisement en `Rate/h` ;
- au quotidien, je veux simplement savoir « combien il me reste en ce moment », et taper nativement `/usage` dans la session est encore plus rapide, sans avoir besoin d'une tâche d'arrière-plan qui accumule des rapports historiques.

Une fois ce constat posé, j'ai exécuté `agy-usage uninstall-timer`, nettoyé le binaire et le répertoire de données, et suis revenu au `/usage` natif — **si vous avez réellement besoin de courbes hebdomadaires/mensuelles ou d'alimenter une barre d'état Waybar/tmux, c'est un outil propre et sûr ; si vous jetez juste un œil ponctuel au solde, inutile de garder un polling en arrière-plan.**

### 4.2 Prototype de Sidecar en lecture seule : désactivé par défaut après validation complète

Pour bien comprendre la spécification officielle des Sidecars AGY, j'ai monté en local un prototype minimal en lecture seule dans `~/.gemini/config/sidecars/<demo>/sidecar.json`, appelant `agy agentapi get-conversation-metadata` via la variable d'environnement `ANTIGRAVITY_AGENTAPI_EXE` afin de lire les métadonnées de conversation du Language Server local — **0 token LLM consommé** de bout en bout, avec `agentapi_ok: true` vérifié sur un appel réel.

Mais le test a aussi confirmé une limite très claire : **le mode CLI non interactif `agy -p` ne démarre pas automatiquement les Sidecars en arrière-plan ; le terrain naturel des Sidecars permanents reste l'application de bureau Antigravity 2.0**. Après validation du fonctionnement, je l'ai donc également retiré de `config.json`, exclu du dépôt privé de sauvegarde et évité de le pousser sur le serveur cloud — tant qu'il n'existe pas de vrai besoin permanent, pas question de laisser un processus tourner à vide.

---

## 5. Liste de validation avant mise en production

Une fois toute la montée de version terminée, chaque point a été coché sur la base de preuves exécutées en ligne de commande :

- [x] **Portes de contrôle par projet** : `PreToolUse` bloque précisément `git add .` sur le dépôt du blog et le contrôle incrémental `Stop` tourne en 36 ms ; les 4 contrôles incrémentaux du dépôt applicatif tournent en < 0,9 s ; le balayage de `transcriptPath` plafonne strictement les blocages à 1 fois par tour avec 0 faux positif en lecture seule ;
- [x] **Refactorisation en trois plugins** : `hippo-core`, `hippo-desktop-chrome` et `hippo-work-jira` passent tous `agy plugin validate --strict` (0 avertissement), les anciens `hooks.json` et `mcp_config.json` globaux sont vidés et toute nouvelle session charge chaque ressource sans doublon ;
- [x] **Activation à la demande multi-hôtes** : avec `"plugins"` ajouté à `strip_keys` dans `manifest.json`, les deux plugins bureau et réseau interne restent désactivés sur l'hôte cloud même après relance de `sync.py pull/restore` ;
- [x] **Évaluation mesurée et zéro processus superflu** : `agy-usage` a été audité, testé de bout en bout puis proprement désinstallé faute de besoin réel ; le prototype de Sidecar en lecture seule reste désactivé par défaut et absent du serveur cloud, sans aucune tâche de polling inutile en arrière-plan.

---

## Conclusion

Du premier script lanceur du volet n° 1 jusqu'à ce sixième volet, cet ensemble d'ingénierie Antigravity a enfin franchi le cap du « confortable sur une seule machine » vers un socle **gouvernable sur plusieurs dépôts et plusieurs hôtes** :

- **confier les règles propres à chaque dépôt à un `.agents/hooks.json` en `<1s`**, sécurisé par `transcriptPath` contre les boucles infinies et les faux positifs en lecture seule ;
- **découper les capacités personnelles transverses en plugins natifs selon l'environnement d'exécution**, pour en finir avec les configurations monolithiques et les chemins personnels codés en dur ;
- **concentrer les différences entre machines dans `strip_keys` et `agy plugin disable`**, afin qu'un seul dépôt de sauvegarde serve aussi bien le poste de développement avec bureau que le serveur cloud sans interface ;
- **garder la tête froide face aux composants résidents en arrière-plan** : auditer le code source, mesurer les frontières réelles, puis désactiver ou désinstaller sans hésiter dès qu'il n'y a pas de besoin fréquent avéré, plutôt que d'encombrer sa machine pour le simple plaisir de « tout activer ».

---

## Navigation de la série

- Article précédent : [Piloter Chrome en parallèle sur plusieurs sessions sans conflits : appartenance des onglets, verrou d'exclusion mutuelle du bureau et 6e couleur d'état](/fr/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)
- Sommaire : [Google Antigravity (AGY) · Ingénierie en pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Série de base : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
