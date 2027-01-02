---
title: "MCP Inspector v2 CLI : tests, --strict et --load"
date: 2026-12-27 23:25:00
updated: 2026-12-27 23:25:00
tags:
  - MCP et intégration d'outils
  - Ingénierie
  - Hooks et automatisation
categories:
  - Outils IA
description: "Test réel de @modelcontextprotocol/inspector 2.21.0 : smoke stdio/HTTP, --strict, charge --load, mcpdo et codes de sortie CI."
cover: /img/ai-tools/mcp-inspector-cli-ci-cover.webp
---

Une fois un serveur MCP codé, le plus pénible reste de redémarrer Claude Code ou Antigravity après chaque modification mineure puis de discuter manuellement avec l'agent pour vérifier qu'aucun outil n'a cassé. La branche v1 de `@modelcontextprotocol/inspector` atteint sa fin de vie le 1er janvier 2027. La version `v2.21.0`, publiée fin décembre 2026, regroupe l'interface Web, le mode headless `--cli`, le terminal `--tui` et l'outil de connexion persistante `mcpdo` dans un seul paquet prêt pour la CI.

Basé sur des tests réels sous Ubuntu Linux 6.8 avec Node `v22.24.0`, `@modelcontextprotocol/inspector@2.21.0`, `@modelcontextprotocol/server@2.6.0` et `@modelcontextprotocol/node@2.1.3`, ce guide couvre la migration depuis v1, les smoke tests stdio et Streamable HTTP, le contrôle `--strict`, les tests de charge `--load` et les limites mesurées de `mcpdo`.

<!-- more -->

---

## 1. Fin de vie de la v1 : ce qui change en v2.21.0

L'ancienne branche v1 était découpée en plusieurs sous-paquets, avec ses derniers correctifs de sécurité sous le tag `v1-latest` jusqu'au 1er janvier 2027. Avant de migrer vos scripts vers `v2.21.0`, vérifiez ces évolutions :

| Point | Ancienne v1 | v2.21.0 (vérifié) |
| :--- | :--- | :--- |
| Paquet et entrées | Sous-paquets séparés centrés sur Web UI | Paquet unique `@modelcontextprotocol/inspector` avec `--web` / `--cli` / `--tui` et `mcpdo` |
| Version Node minimale | Plus souple | Exige `^22.23.4 \|\| ^24.22.1 \|\| >=26.12.1` |
| Code de sortie d'erreur | `isError: true` renvoyait souvent `0` | Codes non nuls distincts par type d'échec (`5` erreur outil, `3` auth, etc.) |
| Fichiers de configuration | `--config` mélangeait lecture et écriture | `--config` strictement en lecture seule ; catalogue modifiable via `--catalog` (`~/.mcp-inspector/mcp.json`) |
| Variable d'auth | `MCP_PROXY_AUTH_TOKEN` | Renommée `MCP_INSPECTOR_API_TOKEN` (pour Web/API ; l'ancien nom reste en repli) |
| Automatisation | Appels RPC basiques | Ajoute `--strict` (portabilité de schéma), `--load` (charge) et `--server-card` (SEP-2127) |

Deux changements cassent souvent d'anciens pipelines. D'abord, les codes de sortie stricts : un outil renvoyant `isError: true` passait auparavant inaperçu sans filtrage `jq`, alors que v2 renvoie immédiatement le code `5`. Ensuite, la séparation entre `--config` et `--catalog` : utilisez `--config` en CI pour lire un `mcp.json` suivi par Git, avec erreur immédiate s'il manque et aucune écriture sur disque.

---

## 2. Smoke tests réels en Stdio et Streamable HTTP

Avant de brancher un serveur MCP maison sur un client (que vous suiviez [MCP et MCP Apps dans Google Antigravity](/fr/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) ou [Documentation officielle : connecter Claude Code aux outils via MCP](/fr/2026/03/18/ai-tools/official-docs/mcp/)), valider la poignée de main, le typage des arguments et les erreurs avec `--cli` fait gagner beaucoup de temps.

### 1. Stdio local : typage automatique et codes de sortie

Règle syntaxique impérative : le drapeau de mode (`--cli`, `--web`, `--tui`) doit figurer juste après `mcp-inspector`, avant la commande cible et ses options.

Nous avons monté un serveur stdio minimal avec `@modelcontextprotocol/server@2.6.0` exposant deux outils : `lookup_zip` (chaîne `zip` et booléen `includeMeta`) et `divide` (`isError: true` quand `b` vaut `0`). Remplacez `./stdio-server.mjs` par votre propre point d'entrée :

```bash
# 1. Lister les outils (--quiet masque bannières et stderr serveur pour le piping)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/list --format json --quiet

# 2. Typé via inputSchema : 00501 reste une chaîne, true devient booléen
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=00501 --tool-arg includeMeta=true \
  --format json --quiet

# 3. Envoyer un JSON brut sans coercition key=value via --tool-args-json (exclusif avec --tool-arg)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-args-json '{"zip":"00501","includeMeta":false}' \
  --format json --quiet
```

La deuxième commande renvoie cette sortie réelle, préservant le zéro initial en chaîne et typant `includeMeta` en `boolean` :

```json
{"result":{"content":[{"type":"text","text":"{\"zip\":\"00501\",\"zipType\":\"string\",\"includeMeta\":true,\"includeMetaType\":\"boolean\"}"}]}}
```

L'appel `divide(10, 0)` affiche la réponse sur stdout, écrit l'enveloppe d'erreur structurée sur stderr et termine avec le code `5` :

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name divide \
  --tool-arg a=10 --tool-arg b=0 --format json --quiet
echo "EXIT=$?"
```

```text
{"result":{"content":[{"type":"text","text":"Division by zero is not allowed"}],"isError":true}}
{"error":{"code":"tool_is_error","message":"Tool 'divide' returned isError:true."}}
EXIT=5
```

Pour éviter de coder la commande en dur dans un script, utilisez un fichier `ci-mcp.json` en lecture seule (format `mcpServers`) avec `--config ./ci-mcp.json --server local-stdio` (`EXIT=0` vérifié) :

```json
{
  "mcpServers": {
    "local-stdio": {
      "command": "node",
      "args": ["stdio-server.mjs"]
    }
  }
}
```

### 2. Streamable HTTP distant : détection auto et auth non interactive

`v2.21.0` déduit le transport selon l'URL : un chemin finissant par `/mcp` passe en `http` (Streamable HTTP), `/sse` en `sse` et une commande en `stdio`. L'option `--transport http` ne sert que pour des chemins non standards.

Nous avons démarré un serveur Streamable HTTP sans état avec `NodeStreamableHTTPServerTransport` de `@modelcontextprotocol/node@2.1.3` (`sessionIdGenerator: undefined`) sur `http://127.0.0.1:18765/mcp` exigeant `X-API-Key`, puis testé sans et avec en-tête :

```bash
# 1. Sans jeton + --stored-auth-only (empêche la CI de bloquer sur OAuth interactif)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --method tools/list --stored-auth-only --format json --quiet
echo "EXIT=$?"

# 2. Authentifier via --header et appeler un outil
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=10001 --tool-arg includeMeta=true \
  --format json --quiet
echo "EXIT=$?"
```

Sans `X-API-Key`, la commande renvoie aussitôt `{"error":{"code":"auth_required","message":"Error POSTing to endpoint: {\"error\":\"Unauthorized\"}"}}` avec le code `3` ; avec `--header`, elle renvoie `0`. Sur un port fermé `http://127.0.0.1:19999/mcp` avec `--connect-timeout 1500`, on obtient `{"error":{"code":"unreachable","message":"fetch failed","cause":"connect ECONNREFUSED 127.0.0.1:19999"}}` et le code `4`.

---

## 3. Bloquer les schémas non portables avec `--strict`

Piège classique : un outil s'enregistre sans souci dans Claude Code, puis est rejeté ou perd ses contraintes chez un client fondé sur un sous-ensemble OpenAPI à `type` unique (comme les déclarations de fonctions Gemini).

`v2.21.0` ajoute `--strict` à `--method tools/list` pour auditer la portabilité de chaque `inputSchema`. Deux schémas volontairement problématiques ont produit un avertissement et un blocage net :

1. **Tableau de types (Warning, code `0`)** : `z.union([z.string(), z.number()])` en Zod génère `"type": ["string", "number"]`. Avec `--strict`, stderr affiche :

```text
Warning: tool "bad_filter"
  Path: inputSchema.properties.filter
  Issue: `type` is an array (["string","number"]). This is legal JSON Schema, and some model providers recommend it for nullable fields, but it is less portable: a client that maps tool schemas onto a single-`type` dialect (such as the OpenAPI subset used for Gemini function declarations) may reject the tool or drop the constraint.
  Suggestion: Split it into `anyOf` branches, each with a single `type` — `{"anyOf": [{"type": "string"}, {"type": "number"}]}`.

0 errors, 1 warning across 1 tool.
```

2. **Schéma booléen nu (Error, code `6`)** : certains JSON Schema écrits à la main posent `"payload": true`. Enregistré via `fromJsonSchema` puis testé avec `--strict` :

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./bad-schema-server.mjs \
  --method tools/list --strict --format json --quiet
echo "STRICT_EXIT=$?"
```

Le CLI ajoute `schemaFindings` dans le JSON, détaille le chemin et la réécriture sur stderr, puis s'arrête avec le **code de sortie `6`** :

```text
Error: tool "broken_payload"
  Path: inputSchema.properties.payload
  Issue: Bare `true` used where a schema object is expected.
  Suggestion: Declare what the value actually is — e.g. `{"type": "object", "additionalProperties": true}` for a free-form object. That is a deliberate change of contract, not an equivalent rewrite: `true` accepts any JSON value at all.

1 error, 0 warnings across 1 tool.
{"error":{"code":"schema_unportable","message":"1 tool schema portability error found (--strict)."}}
STRICT_EXIT=6
```

Placer `--method tools/list --strict` dans les contrôles de PR stoppe ces incompatibilités avant la fusion.

---

## 4. Test de charge et porte de non-régression en une ligne avec `--load`

Peu d'équipes testent leurs serveurs MCP sous charge avant mise en ligne, et les saturations de pool ou pics de latence n'apparaissent qu'avec plusieurs sessions d'agents en parallèle. Plutôt que d'écrire des scripts k6 JSON-RPC, `--cli` en `v2.21.0` intègre un générateur de charge natif.

Exécution de 8 workers concurrents pour 200 requêtes sur notre serveur Streamable HTTP sans état, en enregistrant `./baseline.json` avec seuil `p99 <= 200ms` et taux d'erreur nul :

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 \
  --format json --quiet > ./baseline.json
```

Résultats mesurés sur cette machine (`EXIT=0`, extrait des métriques clés) :

```json
{
  "result": {
    "tool": "lookup_zip",
    "concurrency": 8,
    "requestLimit": 200,
    "requests": 200,
    "ok": 200,
    "toolErrors": 0,
    "errors": 0,
    "errorRate": 0,
    "elapsedMs": 490.27,
    "throughput": 407.94,
    "okThroughput": 407.94,
    "latencyMs": {
      "min": 12.48,
      "mean": 19.18,
      "p50": 16.82,
      "p90": 29.25,
      "p95": 30.92,
      "p99": 49.79,
      "p999": 51.98,
      "max": 51.98
    }
  }
}
```

Vérifions ensuite deux gardes. Abaisser `--load-max-p99` à `0.01` déclenche immédiatement le code `10` :

```text
{"error":{"code":"load_p99_exceeded","message":"Load threshold exceeded: p99 latency 27.53ms is above --load-max-p99 0.01ms."}}
EXIT=10
```

Avec `--load-baseline ./baseline.json --load-max-regression 50` (même outil, concurrence et volume requis, sinon code `1`), stderr imprime l'écart métrique par métrique :

```text
Baseline ./baseline.json: p50 16.82ms -> 18.77ms (+11.59% worse), p99 49.79ms -> 47.01ms (-5.58% worse), error rate 0% -> 0% (0 pts worse), ok throughput 407.94/s -> 377.68/s (+7.42% worse)
EXIT=0
```

Pour des serveurs multi-outils, `--load-scenario <file>` mixe par pondération `tools/call`, `resources/read` et `prompts/get`, tandis que `--load-churn` stress-teste les cycles connexion/déconnexion.

---

## 5. Référence des codes de sortie CI et script prêt à l'emploi

Codes vérifiés directement dans les constantes CLI `v2.21.0` (« testé » indique un déclenchement vérifié ci-dessus) :

| Code | Constante | Condition de déclenchement |
| :--- | :--- | :--- |
| `0` | `OK` | Appel, vérification ou charge réussi (testé) |
| `1` | `USAGE` | Arguments invalides, option inconnue, baseline incompatible ou erreur imprévue (testé) |
| `2` | `NO_APP` | `--app-info` ne détecte aucune UI MCP App sur l'outil |
| `3` | `AUTH_REQUIRED` | Serveur en 401/auth requise sous `--stored-auth-only` (testé) |
| `4` | `UNREACHABLE` | Échec DNS, connexion refusée ou `--connect-timeout` dépassé (testé) |
| `5` | `TOOL_ERROR` | L'outil renvoie `isError: true` ou est introuvable (testé) |
| `6` | `SCHEMA_UNPORTABLE` | `--method tools/list --strict` trouve des erreurs de portabilité (testé) |
| `7` / `8` / `9` / `13` | `SKILL_*` | SEP-2640 `--verify` échoué, incomplet, sans empreinte (`9` requiert `--require-digests`) ou vide |
| `10` | `LOAD_THRESHOLD_EXCEEDED` | `--load` dépasse p50/p95/p99, taux d'erreur, débit ou régression (testé) |
| `11` | `RATE_LIMITED` | Limitation de débit côté serveur |
| `12` | `FETCH_REFUSED` | Le garde-fou SSRF intégré (`fetch_refused`) bloque une IP privée ou IPv6 spéciale |
| `14` | `SERVER_EXITED` | Fin inattendue du processus fils stdio |
| `15` | `SERVER_CARD_CHECK_FAILED` | Échec de vérification `--server-card` (SEP-2127) |

Dans la logique anti-dérive CI de [Une seule source de vérité pour deux outils : architecture de réutilisation AGENTS.md, Skills et MCP](/fr/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/), ce script regroupe contrôle de schéma, smoke et p99 dans GitHub Actions :

```bash
#!/usr/bin/env bash
set -euo pipefail

# Pour serveurs Streamable HTTP authentifiés ; en stdio retirez --header et utilisez TARGET=("$@")
TARGET="${1:?Usage: $0 <mcp-http-url>}"
: "${MCP_API_KEY:?MCP_API_KEY is required}"

export MCP_INSPECTOR_SECRET_STORE=memory
INSPECTOR=(npx --yes @modelcontextprotocol/inspector@2.21.0 --cli)

# 1. Porte de portabilité des schémas (sortie 6 si erreur)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/list --strict --format json --quiet >/dev/null

# 2. Smoke test de l'outil principal (sortie 5 si isError:true)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=00501 --format json --quiet >/dev/null

# 3. Porte légère de charge et p99 (sortie 10 si dépassement)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 --format json --quiet
```

---

## 6. CLI expérimentale `mcpdo` et 4 limites constatées

En complément du mode `--cli` ponctuel, `v2.21.0` embarque le binaire expérimental `mcpdo`, adossé à un démon local pour lancer `connect` une seule fois puis enchaîner les appels sans redémarrer le serveur.

Installez d'abord le paquet en global ou ajoutez `./node_modules/.bin` au `PATH` (ou encapsulez `npx` dans une fonction shell). Démarrez ensuite un démon isolé via `eval "$(mcpdo private)"` avec `--idle-timeout` pour éviter les processus résiduels :

```bash
# Option A : installation globale (ou locale avec export PATH="./node_modules/.bin:$PATH")
npm install -g @modelcontextprotocol/inspector@2.21.0

# Démon privé isolé au shell courant (exporte uniquement MCPDO_DAEMON_DIR et MCPDO_DAEMON_TOKEN)
eval "$(mcpdo private)"

# Nommage via l'option globale --connection (raccourci --conn ; pas de --name ni --as)
mcpdo --connection demo-http connect \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --idle-timeout 60s --format json

# Appels réutilisant la connexion (key:=value respecte aussi inputSchema)
mcpdo @demo-http tools/list --format json
mcpdo @demo-http tools/call lookup_zip zip:=00501 includeMeta:=true --format json

# Déconnexion et arrêt du démon privé
mcpdo disconnect demo-http --plain
mcpdo daemon stop --plain
```

Après exécution complète sur un hôte Ubuntu sans interface graphique, quatre limites concrètes ressortent :

1. **Ne voyez pas `mcpdo` comme un client RPC à la milliseconde** : en appelant le binaire local directement (sans coût `npx`) sur un serveur Node HTTP léger, `mcpdo @demo-http tools/call` prend ~`510ms` contre ~`771ms` pour `--cli` à froid, car chaque commande lance encore un processus Node CLI. `mcpdo` devient vraiment rentable face à des serveurs stdio lourds (Python, Docker ou pools DB mettant 2–5 s à démarrer, comme ceux de [Proxy à chargement différé MCP et groupes d'onglets Chrome](/fr/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)) ou pour des sessions avec abonnements et Elicitation.
2. **`MCP_INSPECTOR_SECRET_STORE=memory` bloque OAuth avec `mcpdo` sous Linux headless** : sans `libsecret` ni GNOME Keyring, Inspector écrit par défaut jetons OAuth et `env` stdio en clair dans `~/.mcp-inspector/secrets.json` (`0600`). Le mode `memory` convient très bien aux jobs CI `--cli`, mais avertit sous `mcpdo` : le démon et l'assistant OAuth tournent dans des processus séparés, rendant le partage mémoire impossible et faisant échouer le rafraîchissement. Utilisez le mode `file` avec `MCP_INSPECTOR_SECRET_KEY_FILE` (chiffrement AES-256-GCM) ou un service `keyring`.
3. **Les en-têtes statiques ne vont pas dans le coffre de secrets** : les jetons OAuth et `env` stdio sont isolés, mais les `headers` statiques dans `mcp.json` (comme `X-API-Key`) restent en clair. En CI, injectez toujours vos clés via `--header` depuis les secrets d'environnement.
4. **Seuil Node et nommage des options `mcpdo connect`** : `v2.21.0` impose Node `^22.23.4 || ^24.22.1 || >=26.12.1`, ce qui fait échouer les anciennes versions fournies par défaut sous Ubuntu. L'alias de connexion passe uniquement par `--connection <name>` (`--conn`), jamais `--name` ou `--as` ; si vous transmettez des arguments stdio après `--`, placez `--connection` avant `--`.

Pour une vérification occasionnelle, l'interface Web suffit. Dès qu'un serveur MCP évolue en équipe, intégrer `--cli` avec `--strict`, des smoke tests et `--load` dans la CI repère les régressions bien plus vite qu'un test manuel dans le chat de l'agent.
