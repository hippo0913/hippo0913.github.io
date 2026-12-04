---
title: "MCP et MCP Apps : intégration d'outils externes et interfaces embarquées ui://"
date: 2026-11-28 18:50:00
updated: 2026-11-28 18:50:00
tags:
  - Antigravity
  - Gemini
  - MCP et intégration d'outils
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 8
description: "Décryptage de l'intégration MCP dans Google Antigravity (Stdio / Streamable HTTP), des commandes agy mcp et du chargement différé (Lazy Loading) pour économiser des tokens, puis plongée dans MCP Apps basé sur SEP-1865 (iframe isolé ui://, points d'entrée latéraux, CSP et rechargement à chaud)."
cover: /img/antigravity/08-mcp-apps-cover.webp
---

Les articles précédents consacrés aux Rules, Skills et Hooks répondaient tous à la même famille de questions : « comment l'Agent réfléchit en local, quel workflow il suit et comment intercepter ses actions avant exécution ». Mais dès que vous intégrez Antigravity à votre flux de développement quotidien, un autre besoin incontournable apparaît très vite : consulter un ticket Jira interne, lire la documentation à jour d'une bibliothèque tierce, piloter votre navigateur local pour diagnostiquer une page, ou encore afficher les résultats d'analyse sous forme d'un tableau interactif directement cliquable et modifiable.

Toutes ces capacités arrivent grâce au **MCP (Model Context Protocol)**. En pratique, toutefois, son adoption achoppe généralement sur trois obstacles :

1. **Impossible de se connecter à un service distant** : vous renseignez une ancienne URL `/sse` trouvée dans une documentation datée, et le handshake échoue systématiquement ;
2. **Le coût en contexte explose d'un coup** : à peine avez-vous branché trois ou quatre serveurs comme `chrome-devtools`, `memory` et `context7` que 10 000 à 20 000 tokens sont déjà consommés avant même d'avoir écrit la moindre ligne de code ;
3. **Les sorties en texte brut nuisent à l'ergonomie** : listes de tickets, tableaux de tâches et schémas de bases de données s'impriment en centaines de lignes de Markdown, et changer un simple statut oblige à relancer le modèle par un nouveau prompt.

Dans cet article, à partir de mesures réalisées en local sur `agy v1.5.19`, de la documentation officielle `mcp_servers.md` et de la spécification `mcp-app-development`, nous allons passer au crible la configuration des transports MCP d'Antigravity, la gestion en CLI, le mécanisme de **Lazy Loading** pour économiser des tokens, ainsi que les **MCP Apps (interfaces interactives embarquées `ui://`)**, encore trop peu exploitées.

<!-- more -->

![Architecture de transport MCP et mécanisme de communication via iframe isolé ui:// des MCP Apps](/img/antigravity/08-mcp-and-apps-map.webp)

---

## 1. Emplacements de configuration MCP, deux transports et piège du `/sse`

Dans Antigravity, les serveurs MCP sont tous déclarés dans `mcp_config.json`, répartis en deux emplacements selon leur portée :

| Emplacement | Portée | Espace de noms et variables | Cas d'usage |
| :--- | :--- | :--- | :--- |
| `~/.gemini/config/mcp_config.json` | Globale, active automatiquement dans toutes les sessions | Reprend tel quel le nom du serveur configuré | Outils personnels du quotidien (documentation, mémoire, débogage navigateur) |
| `plugins/<name>/mcp_config.json` | Activée/désactivée avec le plugin associé | Préfixe automatique `<plugin>_<server>` ; prend en charge `${PLUGIN_ROOT}` et `${PLUGIN_DATA}` | Outils partagés en équipe, MCP Apps dotées d'une interface dédiée |

### 1. Seulement deux transports pris en charge : Stdio et Streamable HTTP

Voici à quoi ressemble un fichier `mcp_config.json` standard :

```json
{
  "mcpServers": {
    "sqlite-helper": {
      "command": "sqlite-mcp-server",
      "args": ["/path/to/database.db"],
      "env": {
        "DB_READONLY": "true"
      }
    },
    "remote-service": {
      "url": "https://mcp.mycompany.com/mcp"
    }
  }
}
```

Les champs de chaque transport sont particulièrement épurés :

- **Stdio (processus local)** : le Language Server lance directement un exécutable ou un script local et communique via l'entrée/sortie standard. Le champ `command` est obligatoire, tandis que `args` (tableau de chaînes) et `env` (objet clé/valeur de variables d'environnement injectées au processus) sont optionnels.
- **Streamable HTTP (service distant)** : conforme à la spécification MCP 2025-03-26, il suffit de renseigner `url` (pour assurer la rétrocompatibilité avec les anciennes configurations, l'ancienne clé `serverUrl` est également reconnue).

{% note warning %}
**Piège classique : l'ancien transport HTTP+SSE (spécification MCP 2024-11-05) n'est pas pris en charge**
De nombreux serveurs MCP open source plus anciens exposent par défaut un endpoint `/sse`. Antigravity **ne prend pas en charge** l'ancien transport HTTP+SSE : pointer `url` vers `/sse` provoquera un échec de connexion immédiat. Pour un service distant, vous devez indiquer son endpoint Streamable HTTP (généralement `/mcp`). Si le service amont ne propose vraiment que l'ancien SSE et ne peut pas être mis à jour à court terme, la seule solution de contournement consiste à l'encapsuler avec un pont Stdio comme `mcp-remote`, configuré en mode Stdio dans `mcp_config.json` :
```json
{
  "mcpServers": {
    "legacy-sse-bridge": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://legacy.example.com/sse"]
    }
  }
}
```
{% endnote %}

### 2. Gérer les serveurs avec `agy mcp` : attention à l'ordre impératif des options

Si vous ne voulez pas éditer le JSON à la main, les 5 sous-commandes d'`agy mcp` suffisent : `add`, `remove`, `list`, `enable` et `disable`.

En exécutant `agy mcp add --help` en local, une règle mérite d'être surlignée en rouge : **tous les flags (`-e`/`--env`, `-H`/`--header`, `-t`/`--type`) doivent impérativement être placés avant `<name>`**. Si vous placez machinalement `-e` ou `-H` après le nom du serveur, la commande refuse purement et simplement de s'exécuter.

Deux autres subtilités bien pratiques à retenir :
- Lorsque l'argument cible commence par `http://` ou `https://`, la CLI détecte automatiquement le type `http`, ce qui dispense généralement d'ajouter `-t http` ;
- Si la commande de lancement Stdio ou ses propres arguments commencent par `-`, insérez un séparateur `--` entre `<name>` et la commande pour éviter que la CLI ne les interprète comme ses propres flags.

Voici trois commandes réelles parmi les plus utiles :

```bash
# 1. Stdio local : lancer le serveur MCP système de fichiers via npx
agy mcp add fs npx -y @modelcontextprotocol/server-filesystem /work

# 2. Streamable HTTP distant : -H doit précéder <name>, et https est automatiquement détecté comme type http
agy mcp add -H "Authorization: Bearer YOUR_TOKEN" api https://example.com/mcp

# 3. Stdio conteneurisé avec variables d'environnement : -e en premier, séparer avec -- si la commande contient -i
agy mcp add -e GITHUB_TOKEN=ghp_xxx gh -- docker run -i ghcr.io/github/mcp
```

Une fois l'ajout effectué, vérifiez l'état avec `agy mcp list`. Si vous n'avez temporairement plus besoin d'un serveur, désactivez-le d'une commande via `agy mcp disable <name>` au lieu de supprimer puis recoller sa configuration. Dans l'interface graphique, vous pouvez aussi consulter les serveurs connectés et la liste de leurs outils depuis le menu en haut à droite **Additional Options (...) > MCP Servers**.

---

## 2. Chargement différé (Lazy Loading) : éviter que les schémas d'outils ne dévorent le contexte

Dans l'article #03 sur le budget de contexte, nous avions déjà relevé un problème très concret : plus vous branchez de serveurs MCP, plus le System Prompt risque d'exploser.

Mesurons cela directement sur ma machine avec 4 serveurs MCP courants, en calculant la taille des fichiers de schémas d'outils écrits sur disque dans `<appDataDir>/mcp/` :

| Serveur MCP | Fichiers sur disque | Taille totale des schémas | Outils typiques |
| :--- | :--- | :--- | :--- |
| `chrome-devtools` | 38 fichiers JSON | 38 281 o | `new_page`, `take_snapshot`, `list_network_requests`, `evaluate_script`, etc. |
| `context7` | 3 fichiers (dont `instructions.md`) | 10 047 o | `resolve-library-id`, `query-docs` |
| `memory` | 9 fichiers JSON | 8 237 o | `create_entities`, `search_nodes`, `read_graph`, etc. |
| `jira-internal` | 2 fichiers JSON | 8 209 o | `jira_get_issue`, `jira_search` |

Avec seulement 4 serveurs courants, les seules définitions JSON d'outils représentent déjà **64 774 octets** (soit environ 16 000 à 20 000 tokens). Si tous ces JSON Schema étaient injectés en intégralité dans le System Prompt dès l'ouverture de chaque session (mode Eager), même une simple demande de correction d'une ligne dans un script Shell vous coûterait près de 20 000 tokens de documentation d'outils dès le premier tour ; avec une douzaine de serveurs branchés, une large part de la fenêtre de contexte disparaîtrait avant même de travailler.

Antigravity résout ce problème par défaut grâce au **Lazy Loading (chargement différé)** :

1. **Une simple liste au premier tour** : le System Prompt n'affiche que le nom de chaque serveur MCP connecté et la liste des noms de ses outils — quelques centaines de tokens suffisent, sans injecter le schéma détaillé des paramètres ;
2. **Mise en cache des schémas sur disque et lecture à la demande** : la définition JSON complète de chaque outil (ainsi que le fichier optionnel `instructions.md` de bonnes pratiques) est mise en cache dans `<appDataDir>/mcp/<serverName>/<toolName>.json` ;
3. **Lecture juste avant appel et routage unifié** : uniquement lorsque le modèle juge qu'un outil MCP précis est nécessaire à une étape donnée, il appelle d'abord `read_file` sur le `<toolName>.json` correspondant pour connaître exactement les arguments attendus, puis passe par l'outil intégré `call_mcp_tool` (ou `list_resources` / `read_resource` pour les ressources MCP) qui route la requête vers le Language Server.

En pratique, combinez ce mécanisme avec une bonne règle d'hygiène : **placez vos outils transverses à haute fréquence en global, et empaquetez les MCP occasionnels ou spécifiques à un projet dans des plugins**. Les serveurs MCP d'un plugin reçoivent automatiquement l'espace de noms `<plugin>_<server>` pour éviter toute collision ; lorsque vous n'en avez pas besoin, désactiver le plugin en un clic retire même son nom de la liste dans le prompt, ce qui est bien plus propre que d'entasser une quinzaine de serveurs dans `~/.gemini/config/mcp_config.json`.

{% note info %}
**Distinction importante : chargement différé des schémas ≠ démarrage différé des processus/conteneurs**
Le Lazy Loading intégré décrit ici règle l'**inflation de tokens dans le contexte** (chargement différé des JSON Schema d'outils), mais les processus locaux ou conteneurs Docker déclarés dans `mcp_config.json` continuent par défaut de démarrer avec la session. Si vous utilisez des serveurs MCP lourds comme Chrome DevTools ou Jira sous Docker et souhaitez ne lancer le navigateur ou le conteneur qu'au moment d'un vrai `tools/call`, consultez l'article d'ingénierie avancée [Proxy MCP à chargement différé et groupes d'onglets Chrome par session](/fr/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/).
{% endnote %}

![Tests en conditions réelles des commandes agy mcp et aide-mémoire de rafraîchissement à chaud et dépannage des plugins MCP](/img/antigravity/08-mcp-cli-demo.webp)

---

## 3. MCP Apps (SEP-1865) : doter les outils MCP d'interfaces interactives `ui://`

Un outil MCP classique ne sait renvoyer que du texte ou du JSON, que le modèle lit puis résume en prose dans le fil de conversation. Dès qu'on aborde des tableaux Kanban, des diffs visuels, des filtres de journaux ou des formulaires de paramètres qui demandent de « jeter un œil et cliquer deux fois », l'interaction purement textuelle devient vite laborieuse.

Antigravity implémente **MCP Apps (SEP-1865, `@modelcontextprotocol/ext-apps`)** avec quelques extensions hôtes supplémentaires, permettant à un serveur MCP non seulement de renvoyer des données, mais aussi d'embarquer sa propre interface interactive.

### 1. Mécanisme de fonctionnement global

Une MCP App se compose de deux volets, côté serveur et côté frontend :

- **Côté serveur**, le même serveur MCP enregistre une ressource au schéma `ui://`, avec un type MIME qui doit être strictement `text/html;profile=mcp-app` ;
- **La déclaration de l'outil** pointe vers cette adresse `ui://` via `_meta.ui.resourceUri` (l'ancienne syntaxe plate `_meta["ui/resourceUri"]` reste acceptée ; en revanche, dès que l'URI ne commence pas par `ui://`, l'hôte ignore purement et simplement toutes les métadonnées UI) ;
- **Rendu par l'hôte** : à chaque exécution de l'outil (ou ouverture manuelle depuis un point d'entrée), Antigravity **récupère en direct** le document HTML `ui://` (limite fixée à **10 MiB**, **jamais enregistré dans la trace de conversation**), le charge dans un `iframe` isolé disposant de sa propre `origin`, et établit une communication bidirectionnelle JSON-RPC sur `postMessage`.

Voici la boucle d'interaction complète :

{% mermaid %}
sequenceDiagram
    autonumber
    participant M as Modèle / Entrée utilisateur
    participant H as Hôte Antigravity (LS + UI)
    participant S as Serveur MCP
    participant F as iframe isolé (App ui://)

    M->>H: Appelle un outil avec _meta.ui.resourceUri (ou clic entrée avec {})
    H->>S: tools/call (exécution de l'outil)
    H->>S: resources/read (charge HTML ui:// en direct, <= 10 MiB, hors trace)
    S-->>H: Retourne content + structuredContent et document HTML
    H->>F: Rend l'iframe dans une origin isolée
    F->>H: app.connect() (ui/initialize + initialized)
    H-->>F: Retourne hostCapabilities et hostContext (thème / variables CSS)
    H-->>F: Pousse ontoolinput (arguments) et ontoolresult (résultat <= 1 MiB)
    Note over F: L'utilisateur modifie l'état / interroge un grand volume de données
    F->>H: app.callServerTool() (concurrence <= 4, outil app-only)
    H->>S: Relaie tools/call vers le même serveur
    S-->>F: Retourne les données à jour ou confirmation de persistance
    F->>H: app.updateModelContext() / sendMessage()
    H-->>M: Attache une capsule de contexte au message suivant / relance le modèle
{% endmermaid %}

### 2. Implémentation côté serveur et trois points d'entrée hôtes

Prenons un exemple en style Python FastMCP regroupant au même endroit l'intégration dans le fil de discussion, le panneau latéral, la page globale dédiée et un outil de callback réservé au frontend :

```python
APP_URI = "ui://tasks/app.html"

# 1. Rendu intégré uniquement dans le fil de conversation
INLINE = {"ui": {"resourceUri": APP_URI}}

# 2. Monter simultanément dans le menu "+" de la barre latérale et la navigation globale à gauche
PANE = {
    "ui": {"resourceUri": APP_URI},
    "com.google.antigravity/ui": {
        "entrypoints": [
            {"type": "aux_pane", "title": "Tasks"},
            {"type": "global", "title": "Tasks"},
        ]
    },
}

# 3. Autoriser uniquement les callbacks UI frontend, totalement masqué au modèle
APP_ONLY = {"ui": {"visibility": ["app"]}}

mcp.tool(title="Create a task board", meta=INLINE)(create_board)
mcp.tool(name="open_tasks", title="Tasks", meta=PANE)(open_tasks)
mcp.tool(meta=APP_ONLY)(app_save_board)

mcp.resource(
    APP_URI,
    name="Tasks app",
    mime_type="text/html;profile=mcp-app",
    meta={"ui": {"prefersBorder": False}},
)(app_html)
```

Les différences entre ces trois points d'entrée sont structurantes et dictent directement les garde-fous à coder côté frontend :

| Type d'entrée | Configuration | Dimensions et comportement | Pièges fréquents |
| :--- | :--- | :--- | :--- |
| **Intégré au fil (`inline`)** | Uniquement `_meta.ui.resourceUri` | Auto-resize activé par défaut, démarre à `150px` et s'adapte au contenu jusqu'à `800px` max | Idéal pour une carte de résultat ponctuelle, inadapté à un espace de travail complexe multi-colonnes |
| **Panneau auxiliaire latéral (`aux_pane`)** | `com.google.antigravity/ui.entrypoints` avec `aux_pane` | Accessible depuis le menu `+` de la barre latérale, remplit tout le conteneur ; si le modèle rappelle le même outil pendant la conversation, le panneau déjà ouvert est **rafraîchi en place** | Parfait pour une « UI pilotée par l'Agent » ; le point d'entrée doit être attaché à un outil doté de `resourceUri`, sinon il est ignoré |
| **Page globale latérale (`global`)** | `com.google.antigravity/ui.entrypoints` avec `global` | Ouvre une page complète dédiée depuis la barre de navigation gauche, remplit le conteneur | **Aucun contexte de session courant** : l'hôte ne fournit ni `message` ni `updateModelContext`, il faut masquer ces boutons selon les capacités détectées |

{% note info %}
**Règle implicite au lancement depuis un point d'entrée** : lorsqu'un utilisateur ouvre directement une MCP App depuis le menu `+` ou la barre latérale gauche, l'hôte appelle l'outil correspondant avec un **objet vide `{}`**. Par conséquent, tout outil portant des `entrypoints` doit rendre **tous ses paramètres optionnels** et renvoyer une vue par défaut exploitable lorsqu'il reçoit `{}`, plutôt que de lever une erreur de validation dès l'ouverture.
{% endnote %}

### 3. Permissions `visibility`, plafond de trace de 1 MiB et séparation de la réponse

Lors de la conception d'outils pour une MCP App, trois frontières de données doivent être pensées dès le départ :

1. **Visibilité des outils (`visibility`)** : accepte `["model"]`, `["app"]` ou les deux (omise ou vide, la valeur par défaut autorise les deux). Marquez les endpoints purement UI — sauvegarde d'état, pagination, récupération de détails complets — en `["app"]` : vous évitez à la fois de polluer le catalogue d'outils du modèle et de l'exposer à des appels accidentels. Inversement, si la `visibility` d'un outil n'inclut pas `"app"`, tout appel venant du frontend est bloqué net par l'hôte.
2. **Réponse en deux parties** : renseignez simultanément `content` (un résumé textuel concis destiné au modèle) et `structuredContent` (les données structurées destinées au rendu frontend). Gardez cette limite en tête : **le modèle ne voit que `content`, tandis que l'App reçoit l'objet `CallToolResult` complet**. N'injectez jamais de secrets ou de champs bruts internes que vous ne souhaitez pas exposer au modèle dans la réponse.
3. **Plafond de 1 MiB dans la trace de conversation** : Antigravity plafonne à **1 MiB** chaque `CallToolResult` persisté dans la trace de conversation. Au-delà, le frontend reçoit bien `ontoolinput` (les arguments), mais jamais le corps du résultat. Pour les grands tableaux, les longs journaux ou les métadonnées volumineuses, faites renvoyer par l'outil principal un résumé léger accompagné d'un identifiant de requête, puis laissez le frontend charger le jeu complet de façon asynchrone via un outil `visibility: ["app"]` une fois monté.

### 4. SDK frontend, capacités de l'hôte et extensions spécifiques à AGY

Ne recodez pas à la main le protocole `window.postMessage` côté frontend : le SDK officiel `@modelcontextprotocol/ext-apps` (`App` en Vanilla JS, ou `useApp` et `useHostStyles` depuis `@modelcontextprotocol/ext-apps/react` pour React) gère déjà le handshake, la négociation de version, le `ping`, le redimensionnement automatique et la validation des messages.

Comme la CSP par défaut bloque tous les scripts et feuilles de style externes, le frontend doit être empaqueté en **un unique fichier HTML autonome** (idéalement avec Vite + `vite-plugin-singlefile`, ou via `esbuild --bundle` inliné dans le HTML). Pour l'initialisation, retenez une règle d'or : **enregistrez d'abord tous les callbacks, puis appelez `connect()` pour lancer le handshake** :

```ts
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'Tasks', version: '1.0.0' }, {});

// Doit être enregistré avant connect(), sinon les arguments et résultats poussés juste après le handshake seront manqués
app.ontoolinput = ({ arguments: args }) => renderLoading(args);
app.ontoolresult = (result) => render(result.structuredContent);
app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

await app.connect();
const ctx = app.getHostContext();
if (ctx?.theme) applyDocumentTheme(ctx.theme);
if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
```

Côté thème, l'hôte injecte via `hostContext.styles.variables` des variables CSS standard (`--color-background-*`, `--color-text-*`, `--color-border-*`, `--color-ring-*`, `--font-sans`). Prévoyez **systématiquement une valeur de repli dans vos `var(...)`** (les tokens absents ne sont pas envoyés) et réappliquez `applyHostStyleVariables` dans `onhostcontextchanged`, faute de quoi l'interface se dégradera lorsque l'utilisateur basculera entre le mode clair et le mode sombre.

Une fois le handshake terminé, inspectez `app.getHostCapabilities()` avant d'afficher les boutons d'action correspondants. Voici la matrice des capacités exposées par l'hôte :

| Méthode SDK / Extension | Capacité requise | Comportement réel et limites dans Antigravity |
| :--- | :--- | :--- |
| `app.callServerTool()` | `serverTools` | Ne peut appeler que les outils activés du même serveur disposant de la visibilité `"app"` ; **maximum 4 requêtes concurrentes en vol par App**, annulées automatiquement à la fermeture ou au rechargement |
| `app.sendMessage()` | `message` | Texte uniquement ; cible la session courante par défaut ; passer `_meta: {"com.google.antigravity/message": {"target": "new"}}` ouvre une nouvelle session en arrière-plan dans le même projet et renvoie `conversationId` |
| `app.updateModelContext()` | `updateModelContext` | Remplace le contexte en attente par du `text` ou un `resource_link` (un `content` vide l'efface), affiché comme **capsule de contexte** sur le prochain message utilisateur ; à déclencher uniquement suite à une action explicite de l'utilisateur |
| `app.openLink()` | `openLinks` | Autorise uniquement `http` / `https` et ouvre le lien à l'extérieur |
| `com.google.antigravity/toggle-aux-pane` | Non annoncée (extension AGY) | Appelée via `app.request()` avec `{"tabType": "fileView", "uri": "file:///..."}` pour ouvrir un fichier de l'espace de travail dans un onglet du panneau latéral ; renvoie `{"isError": true}` sans panneau latéral ou si l'URI est invalide, et `-32601` sur un hôte non AGY |

Comme le SDK écarte les clés de capacités inconnues, appelez `toggle-aux-pane` directement via `app.request()` en gérant proprement le repli sur `-32601` :

```ts
const result = await app.request(
  {
    method: 'com.google.antigravity/toggle-aux-pane',
    params: { tabType: 'fileView', uri: 'file:///path/to/file.ts' },
  },
  z.object({ isError: z.boolean().optional() }).passthrough(),
);
```

### 5. Isolation de sécurité, absence d'événement de teardown et verrouillage CSP

Les développeurs habitués aux extensions de navigateur ou aux WebViews tombent presque toujours dans trois pièges liés à la sécurité et au cycle de vie des MCP Apps :

1. **Ne comptez pas sur le stockage local du navigateur** : chaque vue tourne dans un iframe isolé doté d'une `origin` fraîchement allouée. `localStorage`, `IndexedDB` et les cookies sont soit indisponibles, soit vidés à la fermeture/rechargement, et ne sont jamais partagés entre deux vues.
2. **AGY n'envoie pas `ui/resource-teardown`** : avant qu'un iframe soit fermé, masqué ou rechargé, **aucun préavis n'est envoyé au frontend** et tous les `tools/call` en cours sont immédiatement interrompus. N'attendez jamais « la fermeture pour sauvegarder » : persistez chaque modification côté serveur dès qu'elle survient, via `app.callServerTool()` sur un outil `app-only`.
3. **La CSP par défaut est `default-src 'none'`** : seuls les `<script>`/`<style>` inline ainsi que les images, polices et médias en `data:`/`blob:` sont autorisés ; `fetch`, WebSocket, iframes imbriqués et soumissions de formulaires sont bloqués par défaut. Si vous avez réellement besoin de ressources externes, déclarez des **origins nues** par catégorie dans `_meta.ui.csp` de la ressource `ui://` (les sous-domaines joker `*.` et les ports sont acceptés ; en revanche, la présence d'un chemin, de guillemets ou d'un mot-clé fait rejeter silencieusement toute l'entrée) :
   - `resourceDomains` : scripts, styles, images, polices et médias externes
   - `connectDomains` : `fetch`, XHR, WebSocket
   - `frameDomains` : iframes imbriqués
   - `baseUriDomains` : `<base href>`

   Même dans ce cas, si une requête peut passer par `app.callServerTool()` vers votre propre serveur, **n'ouvrez pas** `connectDomains` : le serveur détient déjà les identifiants d'authentification et toute l'activité reste traçable et auditable dans la chaîne d'appels MCP.

---

## 4. Packaging en plugin, rafraîchissement à chaud par serveur et dépannage rapide

Empaqueter votre serveur MCP ou votre MCP App maison sous forme de plugin est la méthode la plus fluide pour le débogage local comme pour la distribution en équipe. Déposez simplement le répertoire dans `~/.gemini/config/plugins/<name>/` : Antigravity le découvre automatiquement, sans commande d'installation ni d'enregistrement supplémentaire :

```text
~/.gemini/config/plugins/tasks/
├── plugin.json       # Obligatoire : {"name": "tasks", "description": "..."}
├── mcp_config.json   # Configuration du serveur MCP embarqué dans ce plugin
├── bin/tasks-server  # Exécutable serveur ou script de lancement
└── assets/logo.svg   # Icône optionnelle
```

Dans `mcp_config.json`, utilisez les variables intégrées `${PLUGIN_ROOT}` (résolue vers le répertoire du plugin) et `${PLUGIN_DATA}` (résolue vers le répertoire de données persistantes propre au plugin) pour éliminer définitivement les chemins absolus codés en dur :

```json
{
  "mcpServers": {
    "tasks": {
      "command": "bash",
      "args": ["${PLUGIN_ROOT}/bin/tasks-server", "--data_dir=${PLUGIN_DATA}"]
    }
  }
}
```

Attention à la règle d'espace de noms : ici le plugin s'appelle `tasks` et la clé du serveur à l'intérieur s'appelle aussi `tasks`, si bien que son nom effectif à l'exécution est `tasks_tasks` (`<plugin>_<server>`). C'est ce nom complet qu'il faut utiliser dans les journaux et les appels RPC.

### 1. Modifier le code sans redémarrer tout le client : rafraîchissement à chaud ciblé et itération frontend sans redémarrage

Un nouveau plugin déposé est détecté automatiquement, mais un processus serveur déjà en cours d'exécution conserve l'ancien code en mémoire. Plutôt que d'aller cliquer sur redémarrer dans les réglages **MCP Servers** de l'interface, je préfère en développement appeler directement la RPC `RefreshMcpServers` du Language Server local depuis le terminal Antigravity afin de ne relancer que ce serveur précis :

```bash
curl -sf -H "Content-Type: application/json" \
  -H "x-codeium-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" \
  -d '{"serverName": "tasks_tasks"}' \
  "http://${ANTIGRAVITY_LS_ADDRESS:-localhost:5387}/exa.language_server_pb.LanguageServerService/RefreshMcpServers"
```

Quant au débogage de l'interface frontend, puisque le HTML `ui://` est relu en direct sur le serveur à chaque ouverture, il suffit que votre serveur lise en priorité le chemin du bundle HTML local depuis une variable d'environnement (par exemple `TASKS_APP_HTML`). Après chaque modification de l'UI, reconstruisez le fichier unique, fermez puis rouvrez la vue : la nouvelle interface s'affiche immédiatement, sans jamais avoir à redémarrer le processus MCP.

### 2. Aide-mémoire de dépannage des MCP Apps

Voici un tableau récapitulatif des symptômes les plus fréquents lors du développement d'une MCP App, de leurs causes probables et de la manière de les corriger :

| Symptôme | Cause fréquente | Points à vérifier | Correctif |
| :--- | :--- | :--- | :--- |
| Erreur immédiate à l'ouverture, aucune interface affichée | Type MIME incorrect, taille dépassée ou capacité non déclarée | Vérifier que la ressource renvoie `text/html;profile=mcp-app`, un texte non vide inférieur à `10 MiB` et que le serveur déclare la capacité `resources` | Corriger le type MIME et la déclaration de capacités, réduire la taille des ressources inlinées |
| Écran entièrement blanc | `app.connect()` non exécuté ou en exception, ou script bloqué par la CSP | Contrôler la console pour détecter un blocage CSP ou des fichiers JS/CSS externes non bundlés | Bundler en fichier HTML unique avec `vite-plugin-singlefile`, ou déclarer les origins nues dans `resourceDomains` |
| Arguments affichés mais aucune donnée rendue | Réponse dépassant le plafond de `1 MiB`, ou callbacks enregistrés après `connect()` | Vérifier la taille de `CallToolResult` et l'ordre d'enregistrement de `ontoolresult` | Enregistrer tous les callbacks `on*` avant `await app.connect()` ; déporter les gros volumes sur un outil `["app"]` asynchrone |
| Échec de `tools/call` côté frontend ou boutons inactifs | Visibilité `"app"` manquante, appel inter-serveurs, plus de 4 appels concurrents ou contexte `global` | Vérifier `visibility`, l'appartenance au même serveur, la concurrence en vol et `app.getHostCapabilities()` | Ajouter `"app"` à `visibility`, limiter la concurrence à ≤ 4, masquer les boutons `message`/`updateModelContext` sur une page `global` |
| Couleurs incohérentes après changement de thème clair/sombre | Variables de thème appliquées uniquement au montage initial, sans écouter les changements | Vérifier le branchement de `onhostcontextchanged` et les valeurs de repli des variables CSS | Réexécuter `applyHostStyleVariables` dans `onhostcontextchanged` (ou `useHostStyles` sous React) |

Dans le prochain article, nous verrons comment assembler un serveur MCP, des Rules, des Skills et des Hooks dans un véritable pack d'équipe `plugin.json`, ainsi que le fonctionnement des Marketplaces multi-dépôts et de l'héritage de configuration.

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article précédent : [Hooks : interception du cycle de vie et réécriture de paramètres avec `hooks.json`](/fr/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)
- Article suivant : [Plugins et partage en équipe : `plugin.json`, Marketplace et héritage de configuration](/fr/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/)
