---
title: "Lecture approfondie de la doc officielle : Connecter Claude Code à vos outils via MCP"
date: 2026-03-18 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP et intégration d'outils
categories: [Outils IA]
series: claude-code
series_index: 12
description: "MCP (Model Context Protocol) est un protocole standard ouvert qui connecte Claude Code à des outils externes. Cet article passe en revue la documentation officielle : les trois modes de transport, les portées de configuration, l'authentification dynamique, la recherche d'outils et le contrôle d'entreprise."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/fr/mcp
---

> 💬 hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code. MCP est la fonctionnalité que j'avais le plus hâte d'explorer en détail : c'est elle qui fait passer Claude Code du statut d'« assistant de code » à celui d'« orchestrateur polyvalent ».

---

## 1. De quoi s'agit-il ?

**MCP (Model Context Protocol)** est un protocole standard ouvert conçu pour connecter les applications IA à des outils externes. Concrètement, il permet à Claude Code d'interroger directement vos bases de données, vos API, vos outils de monitoring ou de gestion de projet : plus besoin de copier-coller, Claude dialogue directement avec ces systèmes via le protocole.

Quelques cas d'usage concrets :

- Demander à Claude de lire un ticket Jira, d'écrire le code correspondant, puis d'ouvrir automatiquement une PR sur GitHub ;
- Demander à Claude d'interroger les journaux d'erreurs Sentry pour diagnostiquer un incident en production ;
- Connecter Claude à PostgreSQL pour exécuter des requêtes en langage naturel et générer des rapports ;
- Permettre à Claude de réagir à des messages Telegram, des discussions Discord ou des événements webhook : il n'est plus seulement actif sur vos tâches, il peut aussi répondre de façon réactive à des événements externes.

<!-- more -->

---

## 2. Lecture approfondie de la documentation officielle

### 2.1 Installer et gérer les serveurs MCP

Claude Code prend en charge trois modes de transport pour se connecter aux serveurs MCP :

```bash
# Mode HTTP (recommandé pour les services cloud, le plus largement pris en charge)
claude mcp add --transport http notion https://mcp.notion.com/mcp

# Avec authentification par Bearer Token
claude mcp add --transport http secure-api https://api.example.com/mcp \
  --header "Authorization: Bearer your-token"

# Mode Stdio (processus local, accès direct aux ressources système)
claude mcp add --transport stdio --env AIRTABLE_API_KEY=YOUR_KEY airtable \
  -- npx -y airtable-mcp-server
```

**Comparatif des trois modes de transport :**

| Mode de transport | Cas d'usage | Avantages | Inconvénients |
|---|---|---|---|
| HTTP | Services cloud, API en ligne (Notion, Stripe) | Support le plus large, configuration simple | Nécessite une connexion réseau |
| SSE | Scénarios nécessitant un push initié par le serveur | Le serveur peut pousser des événements en temps réel | Usage relativement limité |
| Stdio | Outils locaux, bases de données | Accès direct aux ressources système, sans réseau | Nécessite d'installer les dépendances en local |

**Commandes de gestion au quotidien :**

```bash
claude mcp list              # Lister tous les serveurs configurés
claude mcp get github        # Voir les détails d'un serveur spécifique
claude mcp remove github     # Supprimer un serveur
claude mcp add-json <nom> '<config-JSON>'        # Importer depuis une configuration JSON
claude mcp add-from-claude-desktop             # Importer en un clic depuis Claude Desktop
```

Au sein d'une session Claude Code, la commande `/mcp` permet de consulter l'état de connexion de tous les serveurs.

Quelques fonctionnalités notables :

- **Mise à jour dynamique des outils** : lorsqu'un serveur ajoute de nouveaux outils, une notification `list_changed` déclenche leur actualisation automatique sans déconnexion ni reconnexion ;
- **Push par canaux (Channels)** : si un serveur déclare la capacité `claude/channel` et que Claude Code est lancé avec l'option `--channels`, Claude peut réagir de manière passive à des événements externes (résultats CI, alertes de monitoring, etc.) ;
- **Synchronisation automatique avec Claude.ai** : une fois connecté à votre compte Claude.ai, les serveurs MCP ajoutés sur Claude.ai deviennent automatiquement disponibles (désactivable via `ENABLE_CLAUDEAI_MCP_SERVERS=false`).

Les **serveurs MCP de plugins** constituent une nouveauté officielle : un plugin peut embarquer ses propres serveurs MCP, qui démarrent automatiquement à l'activation du plugin sans configuration manuelle. Le fichier `.mcp.json` à la racine du plugin s'appuie sur deux variables d'environnement dédiées : `${CLAUDE_PLUGIN_ROOT}` (répertoire d'installation du plugin) et `${CLAUDE_PLUGIN_DATA}` (répertoire des données persistantes du plugin) :

```json
{
  "mcpServers": {
    "database-tools": {
      "command": "${CLAUDE_PLUGIN_ROOT}/servers/db-server",
      "args": ["--config", "${CLAUDE_PLUGIN_ROOT}/config.json"],
      "env": { "DB_URL": "${DB_URL}" }
    }
  }
}
```

### 2.2 Portées de configuration et variables d'environnement

Les serveurs MCP peuvent être configurés selon trois portées distinctes :

| Portée | Emplacement de stockage | Visibilité | Cas d'usage |
|---|---|---|---|
| Local (par défaut) | `~/.claude.json` (sous le chemin du projet) | Uniquement vous, projet courant uniquement | Expérimentations personnelles, identifiants sensibles |
| Project | `.mcp.json` à la racine du projet | Tous les membres de l'équipe | Outils partagés en équipe |
| User | `~/.claude.json` | Tous les projets de la machine | Outils personnels transverses |

```bash
# Ajouter des serveurs avec différentes portées (scopes)
claude mcp add --transport http stripe https://mcp.stripe.com              # Local par défaut
claude mcp add --transport http github --scope project https://api.githubcopilot.com/mcp/
claude mcp add --transport http hubspot --scope user https://mcp.hubspot.com/anthropic
```

Lors de la première utilisation d'un serveur de portée `project`, une invite de confirmation s'affiche afin d'empêcher un dépôt malveillant d'injecter silencieusement un serveur MCP. Vous pouvez réinitialiser ces confirmations avec `claude mcp reset-project-choices`.

L'**expansion des variables d'environnement** permet de versionner `.mcp.json` dans Git en toute sécurité : la configuration est partagée, mais chaque développeur conserve ses propres identifiants :

```json
{
  "mcpServers": {
    "api-server": {
      "type": "http",
      "url": "${API_BASE_URL:-https://api.example.com}/mcp",
      "headers": {
        "Authorization": "Bearer ${API_KEY}"
      }
    }
  }
}
```

`${VAR}` référence directement une variable d'environnement, tandis que `${VAR:-default}` applique une valeur par défaut lorsque la variable n'est pas définie. Les cinq champs suivants prennent en charge cette syntaxe : `command`, `args`, `env`, `url` et `headers`.

Trois autres mécanismes très pratiques complètent le dispositif :

- **Référencement de ressources MCP** : `@server-name:resource-path` permet de référencer une ressource exposée par un serveur MCP exactement comme un fichier local ;
- **Prompts MCP comme commandes** : les prompts exposés par un serveur sont directement utilisables en tant que commandes slash dans Claude Code ;
- **Elicitation (sollicitation interactive)** : un serveur peut demander une saisie à l'utilisateur en cours d'exécution, en mode formulaire ou en mode URL, ouvrant la voie à de véritables workflows interactifs.

### 2.3 Authentification et fonctionnalités avancées

De nombreux serveurs MCP dans le cloud exigent une authentification. Claude Code intègre nativement OAuth 2.0 et couvre notamment ces scénarios courants :

```bash
# Port de rappel fixe (correspondant à l'URI de redirection pré-enregistrée)
claude mcp add --transport http --callback-port 8080 my-server https://mcp.example.com/mcp

# ID client préconfiguré (si le serveur ne prend pas en charge l'enregistrement dynamique de clients)
claude mcp add --transport http --client-id <YOUR_CLIENT_ID> --callback-port 8080 \
  my-server https://mcp.example.com/mcp
```

Si le point de terminaison standard de métadonnées OAuth renvoie une erreur, vous pouvez surcharger l'URL de découverte dans `.mcp.json` (à partir de la v2.1.64+, URL en `https://` obligatoire) :

```json
{
  "mcpServers": {
    "my-server": {
      "type": "http",
      "url": "https://mcp.example.com/mcp",
      "oauth": {
        "authServerMetadataUrl": "https://auth.example.com/.well-known/openid-configuration"
      }
    }
  }
}
```

L'**authentification dynamique via `headersHelper`** répond aux scénarios hors OAuth (Kerberos, tokens à courte durée de vie, SSO interne, etc.) en exécutant un script à chaque connexion pour générer les en-têtes HTTP :

```json
{
  "mcpServers": {
    "internal-api": {
      "type": "http",
      "url": "https://mcp.internal.example.com",
      "headersHelper": "/opt/bin/get-mcp-auth-headers.sh"
    }
  }
}
```

Une commande en ligne est également prise en charge : `"headersHelper": "echo '{\"Authorization\": \"Bearer '\"$(get-token)\"'\"}'"`.

**Exigences liées à `headersHelper` :**

| Exigence | Description |
|---|---|
| Format de sortie | Doit produire un objet JSON contenant des paires clé-valeur de type chaîne |
| Environnement d'exécution | Exécuté dans un shell, avec un délai d'expiration de 10 secondes |
| Priorité | Les en-têtes dynamiques écrasent les `headers` statiques de même nom |
| Moment d'exécution | Exécuté à chaque connexion (démarrage de session et reconnexion) |

Attention : aucun mécanisme de cache n'est fourni par défaut, c'est donc au script de gérer la réutilisation des tokens.

La sortie d'un outil MCP est limitée par défaut à 25 000 tokens, avec un avertissement au-delà de 10 000 tokens. Cette limite est ajustable via la variable d'environnement `MAX_MCP_OUTPUT_TOKENS`. Par ailleurs, la commande `claude mcp serve` permet d'exposer Claude Code lui-même comme serveur MCP afin que d'autres applications puissent l'appeler.

### 2.4 Recherche d'outils et contrôle d'entreprise

La **recherche d'outils (Tool Search)** résout le problème de saturation de la fenêtre de contexte lorsque de nombreux serveurs MCP sont configurés. Dès que les descriptions d'outils dépassent 10 % de la fenêtre de contexte, le chargement à la demande s'active automatiquement : seuls les outils réellement nécessaires sont chargés dans le contexte.

**Valeurs de configuration de `ENABLE_TOOL_SEARCH` :**

| Valeur | Comportement |
|---|---|
| (non définie) | Activée par défaut ; désactivée si `ANTHROPIC_BASE_URL` pointe vers un hôte non officiel |
| `true` | Toujours activée |
| `auto` | Activée lorsque les outils dépassent 10 % du contexte |
| `auto:5` | Activée selon un seuil personnalisé (5 %) |
| `false` | Désactivée, tous les outils sont préchargés |

```bash
ENABLE_TOOL_SEARCH=auto:5 claude  # Seuil personnalisé à 5 %
ENABLE_TOOL_SEARCH=false claude   # Désactiver complètement
```

La recherche d'outils requiert un modèle Sonnet 4+ ou Opus 4+ ; Haiku n'est pas pris en charge.

Le **contrôle d'entreprise** s'appuie sur `managed-mcp.json` pour centraliser la gouvernance : une fois déployé dans le répertoire système, le fichier ne peut pas être modifié par les utilisateurs :

| Système | Chemin de déploiement |
|---|---|
| macOS | `/Library/Application Support/ClaudeCode/` |
| Linux/WSL | `/etc/claude-code/` |
| Windows | `C:\Program Files\ClaudeCode\` |

```json
{
  "mcpServers": {
    "github": { "type": "http", "url": "https://api.githubcopilot.com/mcp/" },
    "company-internal": {
      "type": "stdio",
      "command": "/usr/local/bin/company-mcp-server",
      "args": ["--config", "/etc/company/mcp-config.json"],
      "env": { "COMPANY_API_URL": "https://internal.company.com" }
    }
  }
}
```

Il est possible de combiner cela avec une **Allowlist / Denylist** pour un contrôle fin des politiques :

```json
{
  "allowedMcpServers": [
    { "serverName": "github" },
    { "serverCommand": ["npx", "-y", "@modelcontextprotocol/server-filesystem"] },
    { "serverUrl": "https://mcp.company.com/*" }
  ],
  "deniedMcpServers": [
    { "serverName": "dangerous-server" },
    { "serverUrl": "https://*.untrusted.com/*" }
  ]
}
```

**Types de règles de restriction :**

| Type de règle | Mode de correspondance | Serveurs concernés |
|---|---|---|
| `serverName` | Correspondance sur le nom configuré du serveur | Tous les types |
| `serverCommand` | Correspondance exacte sur la commande et ses arguments (ordre identique obligatoire) | Stdio uniquement |
| `serverUrl` | Correspondance par joker (wildcard) sur l'URL | Serveurs distants uniquement (HTTP/SSE) |

Règles essentielles : la correspondance sur la commande est strictement exacte (même nombre et même ordre d'arguments), et la Denylist a toujours la priorité maximale : un serveur figurant dans l'Allowlist sera tout de même bloqué s'il correspond à une règle de la Denylist.

---

## 3. Retours d'expérience de hippo

> 💬 hippo : Voici les enseignements tirés de mon utilisation réelle de MCP :

### Scénario 1 : Projets d'équipe avec la portée `project` + variables d'environnement

Pour un projet en équipe, la meilleure pratique consiste à utiliser des variables d'environnement dans `.mcp.json`, à versionner ce fichier en toute sécurité dans Git, et à laisser chaque membre définir ses propres variables :

```bash
# À définir par chacun dans .zshrc
export NOTION_API_KEY="secret_xxx"
export SENTRY_AUTH_TOKEN="xxx"
```

```json
{
  "mcpServers": {
    "notion": {
      "type": "http",
      "url": "https://mcp.notion.com/mcp",
      "headers": { "Authorization": "Bearer ${NOTION_API_KEY}" }
    }
  }
}
```

Lorsqu'un nouveau membre clone le dépôt, il lui suffit de définir ces variables d'environnement pour être opérationnel immédiatement, sans coût de configuration.

### Scénario 2 : Connecter PostgreSQL pour requêter en langage naturel

```bash
claude mcp add --transport stdio db -- npx -y @bytebase/dbhub \
  --dsn "postgresql://readonly:password@localhost:5432/analytics"
```

Une fois ajouté, vous pouvez interroger vos données en langage naturel : « Quel est le chiffre d'affaires total de ce mois-ci ? » ou « Trouve les clients qui n'ont effectué aucun achat au cours des 90 derniers jours ». Il est vivement recommandé d'utiliser un compte en lecture seule afin d'éviter toute modification accidentelle des données par Claude.

### Scénario 3 : `headersHelper` combiné à un SSO interne

Les serveurs MCP internes de l'entreprise passent par une authentification SSO avec des tokens qui expirent toutes les heures. Avec `headersHelper`, un script récupère automatiquement un token à courte durée de vie à chaque connexion : le timeout de 10 secondes est largement suffisant. Veillez toutefois à implémenter un cache de token dans le script, sinon relancer tout le flux SSO à chaque connexion deviendra très lent.

### Scénario 4 : Utiliser la recherche d'outils contre la saturation du contexte

Avec 8 serveurs MCP configurés sur un projet, les descriptions d'outils saturaient la fenêtre de contexte. En passant `ENABLE_TOOL_SEARCH=auto:5` pour abaisser le seuil à 5 %, le chargement à la demande a nettement réduit l'empreinte sur le contexte. Gardez toutefois à l'esprit que Haiku ne prend pas en charge cette fonctionnalité : il faut utiliser au minimum Sonnet 4+.

---

## 4. Questions fréquentes

**Q : Comment choisir entre HTTP, SSE et Stdio ?**

R : Choisissez HTTP pour les services cloud (Notion, GitHub, Sentry), SSE si vous avez besoin de push temps réel depuis le serveur, et Stdio pour les outils locaux (bases de données, système de fichiers). En cas de doute, optez pour HTTP : c'est le mode le plus largement pris en charge.

**Q : Comment diagnostiquer un échec de connexion à un serveur MCP ?**

R : Procédez en trois étapes : testez d'abord l'accessibilité du point de terminaison avec `curl -I <URL>`, vérifiez ensuite les détails de configuration avec `claude mcp get <nom>`, puis consultez les journaux dans `~/.claude/logs/`.

**Q : Comment utiliser Claude Code lui-même comme serveur MCP ?**

R : Exécutez `claude mcp serve`, puis ajoutez dans la configuration de l'application appelante un serveur de type `stdio` pointant vers `claude mcp serve`.

---

## 5. Résumé

MCP est le véritable « port d'extension de super-pouvoirs » de Claude Code, qui le connecte aux outils externes grâce à un protocole standardisé. À retenir : parmi les trois modes de transport, HTTP est le choix le plus sûr ; pour les projets en équipe, privilégiez la portée `project` associée aux variables d'environnement ; pour le contrôle en entreprise, appuyez-vous sur `managed-mcp.json` et les règles Allowlist/Denylist.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Subagents](/fr/2026/03/19/ai-tools/official-docs/sub-agents/)
- Article suivant : [Lecture approfondie de la doc officielle : Paramètres de Claude Code](/fr/2026/03/17/ai-tools/official-docs/settings/)

---

*Article basé sur la lecture approfondie de [Connecter Claude Code à vos outils via MCP](https://code.claude.com/docs/fr/mcp)*

*Dernière mise à jour : 2026-03-31*
