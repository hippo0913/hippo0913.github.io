---
title: "Lecture approfondie de la doc officielle : Paramètres de Claude Code"
date: 2026-03-17 23:00:00
updated: 2026-04-09 01:15:00
tags:
  - Claude Code
  - Skills et Plugins
categories: [Outils IA]
series: claude-code
series_index: 13
description: "Le système de paramètres de Claude Code s'appuie sur cinq niveaux de priorité pour concilier contrôle d'entreprise, collaboration en équipe et personnalisation individuelle. Cet article passe en revue la documentation officielle : portées de configuration, règles de permissions, isolation en sandbox et système de plugins."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/zh-CN/settings
---

> 💬 hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code.

---

## 1. De quoi s'agit-il ?

Le système de paramètres de Claude Code repose sur un mécanisme de configuration hiérarchique qui pilote l'ensemble des comportements, du thème d'interface jusqu'au sandbox de permissions. Il s'articule autour de la notion de « portée » (scope) : la configuration d'entreprise bénéficie de la priorité la plus élevée, suivie dans l'ordre par les arguments de ligne de commande, la configuration locale, la configuration projet et la configuration utilisateur. Une portée plus spécifique l'emporte toujours sur une portée plus générale : les politiques de sécurité d'entreprise ne peuvent donc pas être contournées par des réglages individuels, tout en laissant aux équipes et aux développeurs la liberté de personnaliser leur environnement selon leurs besoins.

Ce système s'appuie sur deux fichiers de configuration distincts : `settings.json` régit le comportement à l'exécution (permissions, sandbox, Hooks, etc.), tandis que `~/.claude.json` est un fichier de préférences globales indépendant qui stocke vos réglages personnels comme le mode d'éditeur ou la connexion IDE. Bien comprendre la répartition des rôles entre ces deux fichiers constitue la première étape pour maîtriser les paramètres de Claude Code.

<!-- more -->

---

## 2. Lecture approfondie de la documentation officielle

### 2.1 Portées de configuration et emplacements des fichiers

Claude Code utilise quatre portées pour déterminer le périmètre d'application et la stratégie de partage de chaque configuration :

| Portée | Emplacement | Périmètre d'effet | Partagée avec l'équipe ? |
|--------|-------------|-------------------|--------------------------|
| **Managed** | Gestion serveur, MDM/registre ou fichier système `managed-settings.json` | Tous les utilisateurs de la machine | Oui (déployée par l'IT) |
| **User** | Répertoire `~/.claude/` | Vous, sur tous vos projets | Non |
| **Project** | `.claude/` dans le dépôt | Tous les collaborateurs du dépôt | Oui (commitée dans git) |
| **Local** | `.claude/settings.local.json` | Vous, uniquement dans ce dépôt | Non (ajoutée automatiquement au `.gitignore`) |

**Ordre de priorité (du plus élevé au plus bas) :** Managed > Arguments CLI > Local > Project > User. Les paramètres Managed ne peuvent être surchargés par rien d'autre.

> 💡 Astuce : dès sa création, `.claude/settings.local.json` est automatiquement ajouté à `.gitignore`, ce qui en fait l'endroit idéal pour vos réglages expérimentaux personnels.

**Cas d'usage typiques de chaque portée :**

- **Managed** : politiques de sécurité d'entreprise, exigences de conformité, configuration déployée uniformément par l'IT ;
- **User** : préférences personnelles (thème, réglages d'éditeur), outils et plugins transverses à tous vos projets ;
- **Project** : paramètres partagés en équipe (règles de permissions, Hooks, serveurs MCP), outillage standardisé du projet ;
- **Local** : surcharges personnelles propres à un projet, configurations en cours de test, réglages spécifiques à votre machine.

**Emplacements par fonctionnalité et par portée :**

| Fonctionnalité | Emplacement User | Emplacement Project | Emplacement Local |
|----------------|------------------|---------------------|-------------------|
| **Settings** | `~/.claude/settings.json` | `.claude/settings.json` | `.claude/settings.local.json` |
| **Subagents** | `~/.claude/agents/` | `.claude/agents/` | Aucun |
| **Serveurs MCP** | `~/.claude.json` | `.mcp.json` | `~/.claude.json` (par projet) |
| **Plugins** | `~/.claude/settings.json` | `.claude/settings.json` | `.claude/settings.local.json` |
| **CLAUDE.md** | `~/.claude/CLAUDE.md` | `CLAUDE.md` ou `.claude/CLAUDE.md` | `CLAUDE.local.md` |

Point important à retenir : `settings.json` et `~/.claude.json` sont deux fichiers bien séparés. Le premier contrôle le comportement à l'exécution (permissions, sandbox, Hooks, etc.), tandis que le second enregistre les préférences globales :

| Clé `~/.claude.json` | Description |
|---|---|
| `autoConnectIde` | Connexion automatique à l'IDE détecté |
| `autoInstallIdeExtension` | Installation automatique de l'extension IDE |
| `editorMode` | Préférence de mode d'éditeur |
| `showTurnDuration` | Affichage de la durée de chaque tour de conversation |
| `terminalProgressBarEnabled` | Barre de progression dans le terminal |
| `teammateMode` | Mode d'affichage des membres d'une équipe d'agents : `auto` (écran scindé tmux/iTerm2 ou in-process), `in-process`, `tmux` |

### 2.2 Clés principales de `settings.json`

Voici un exemple complet de `settings.json` au niveau projet :

```json
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "permissions": {
    "allow": ["Bash(npm run lint)", "Bash(npm run test *)"],
    "deny": ["Bash(curl *)", "Read(./.env)", "Read(./.env.*)", "Read(./secrets/**)"]
  },
  "env": {
    "CLAUDE_CODE_ENABLE_TELEMETRY": "1"
  },
  "companyAnnouncements": ["Welcome to Acme Corp!"]
}
```

Le champ `$schema` mérite une mention spéciale : une fois ajouté, des éditeurs comme VS Code ou Cursor proposent automatiquement la complétion des clés disponibles, leur type attendu et des exemples de valeurs, ce qui réduit considérablement les risques d'erreur de configuration.

**Vue d'ensemble des clés disponibles dans `settings.json` :**

| Clé | Description | Exemple |
|---|---|---|
| `permissions` | Contrôle des permissions, incluant allow/ask/deny | Voir section 2.3 |
| `env` | Variables d'environnement injectées dans chaque session | `{"FOO": "bar"}` |
| `sandbox` | Configuration du sandbox pour isoler les commandes Bash | Voir section 2.3 |
| `attribution` | Informations d'attribution pour les commits git et les PR | `{"commit": "", "pr": ""}` |
| `hooks` | Commandes personnalisées exécutées avant/après un outil | Voir documentation Hooks |
| `model` | Surcharge le modèle utilisé par défaut | `"claude-sonnet-4-6"` |
| `availableModels` | Restreint la liste des modèles sélectionnables par l'utilisateur | `["sonnet", "haiku"]` |
| `modelOverrides` | Correspondance entre identifiants de modèles et identifiants spécifiques au fournisseur | `{"sonnet": "bedrock-id"}` |
| `effortLevel` | Niveau d'effort persistant | `"low"` / `"medium"` / `"high"` |
| `language` | Langue de réponse préférée | `"japanese"` |
| `cleanupPeriodDays` | Durée de rétention des sessions en jours (30 par défaut, minimum 1 ; `0` déclenche une erreur de validation) | `30` |
| `autoUpdatesChannel` | Canal de mise à jour automatique | `"stable"` ou `"latest"` |
| `disableAllHooks` | Désactive tous les Hooks | `false` |
| `companyAnnouncements` | Annonces d'entreprise affichées au démarrage | `["Welcome!"]` |
| `enabledPlugins` | Active ou désactive des plugins | Voir section 2.4 |
| `worktree.symlinkDirectories` | Répertoires liés symboliquement dans un worktree | `["node_modules"]` |
| `worktree.sparsePaths` | Répertoires extraits en sparse-checkout | `["src/core"]` |
| `autoMode` | Règles personnalisées du classificateur de mode automatique | — |
| `fileSuggestion` | Commande personnalisée d'autocomplétion de fichiers via `@` | — |
| `statusLine` | Configuration personnalisée de la ligne d'état | — |
| `agent` | Exécute le thread principal sous l'identité d'un Subagent spécifique | `"code-reviewer"` |
| `apiKeyHelper` | Script d'authentification personnalisé dont la sortie sert de clé API | `/bin/generate_temp_api_key.sh` |
| `autoMemoryDirectory` | Répertoire personnalisé pour la mémoire automatique (uniquement policy/local/user) | `"~/my-memory-dir"` |
| `alwaysThinkingEnabled` | Active par défaut la réflexion étendue | `true` |
| `channelsEnabled` | (Managed) Autorise les utilisateurs Team/Enterprise à utiliser les channels | `true` |
| `defaultShell` | Shell par défaut : `"bash"` ou `"powershell"` | `"powershell"` |
| `disableAutoMode` | Définir sur `"disable"` pour interdire le mode automatique | `"disable"` |
| `disableDeepLinkRegistration` | Interdit l'enregistrement du gestionnaire de protocole `claude-cli://` | `"disable"` |
| `disableSkillShellExecution` | Désactive l'exécution de commandes shell au sein des Skills | `true` |
| `enableAllProjectMcpServers` | Approuve automatiquement tous les serveurs MCP du projet | `true` |
| `fastModePerSessionOptIn` | Empêche la persistance du mode rapide d'une session à l'autre | `true` |
| `feedbackSurveyRate` | Probabilité d'affichage de l'enquête qualité (0 à 1) | `0.05` |
| `forceLoginMethod` | Impose la méthode de connexion (`claudeai` ou `console`) | `"claudeai"` |
| `forceRemoteSettingsRefresh` | (Managed) Force la récupération des paramètres distants au démarrage | `true` |
| `includeGitInstructions` | Inclut les instructions de workflow git dans le prompt système | `false` |
| `outputStyle` | Configure le style de sortie | `"Explanatory"` |
| `plansDirectory` | Répertoire personnalisé de stockage des fichiers de plan | `"./plans"` |
| `showThinkingSummaries` | Affiche les résumés de réflexion étendue | `true` |
| `voiceEnabled` | Active la dictée vocale | `true` |

### 2.3 Règles de permissions et configuration du Sandbox

Les permissions constituent le cœur de `settings.json`. Chaque règle suit le format `Tool` ou `Tool(specifier)` et est évaluée selon l'ordre **deny > ask > allow** : la première règle correspondante l'emporte.

```json
{
  "permissions": {
    "allow": ["Bash(git status *)", "Bash(git diff *)", "Bash(git log *)"],
    "ask": ["Bash(git push *)", "Bash(rm *)"],
    "deny": ["WebFetch", "Bash(curl *)", "Read(./.env)", "Read(./secrets/**)"],
    "additionalDirectories": ["../docs/"],
    "defaultMode": "acceptEdits"
  }
}
```

| Règle | Effet |
|---|---|
| `Bash` | Correspond à toutes les commandes Bash |
| `Bash(npm run *)` | Correspond aux commandes commençant par `npm run` |
| `Read(./.env)` | Correspond à la lecture du fichier `.env` |
| `WebFetch(domain:example.com)` | Correspond aux requêtes vers example.com |

> ⚠️ Les règles de permissions Bash reposent sur une correspondance par préfixe, et non sur des expressions régulières. Les chemins de fichiers (`Read`/`Write`) prennent en charge les motifs glob.

**Options complémentaires liées aux permissions :**

| Clé | Description | Exemple |
|---|---|---|
| `disableBypassPermissionsMode` | Définir sur `"disable"` pour bloquer `--dangerously-skip-permissions` (adapté aux paramètres Managed) | `"disable"` |
| `skipDangerousModePermissionPrompt` | Ignore l'invite de confirmation lors du passage en mode bypass (ignoré au niveau projet) | `true` |

Le **Sandbox** isole les commandes Bash du système de fichiers et du réseau afin d'ajouter une couche de sécurité supplémentaire :

```json
{
  "sandbox": {
    "enabled": true,
    "autoAllowBashIfSandboxed": true,
    "excludedCommands": ["docker"],
    "filesystem": {
      "allowWrite": ["/tmp/build", "~/.kube"],
      "denyRead": ["~/.aws/credentials"]
    },
    "network": {
      "allowedDomains": ["github.com", "*.npmjs.org"],
      "allowUnixSockets": ["/var/run/docker.sock"],
      "allowLocalBinding": true
    }
  }
}
```

| Clé | Description | Valeur par défaut |
|---|---|---|
| `enabled` | Active le sandbox Bash | `false` |
| `autoAllowBashIfSandboxed` | Approuve automatiquement les commandes Bash exécutées dans le sandbox | `true` |
| `excludedCommands` | Commandes exécutées en dehors du sandbox | `[]` |
| `filesystem.allowWrite` | Chemins supplémentaires autorisés en écriture | `[]` |
| `filesystem.denyRead` | Chemins interdits en lecture | `[]` |
| `filesystem.denyWrite` | Chemins interdits en écriture (ex. `["/etc"]`) | `[]` |
| `filesystem.allowRead` | Réautorise la lecture à l'intérieur d'une zone `denyRead` (ex. `["."]`) | `[]` |
| `filesystem.allowManagedReadPathsOnly` | (Managed) Utilise exclusivement les `allowRead` définis en Managed | `false` |
| `network.allowedDomains` | Domaines autorisés pour le trafic sortant (jokers pris en charge) | `[]` |
| `network.allowLocalBinding` | Autorise la liaison sur les ports localhost (macOS uniquement) | `false` |
| `network.allowAllUnixSockets` | Autorise toutes les connexions sur sockets Unix | `false` |
| `network.httpProxyPort` | Port de proxy HTTP personnalisé (ex. `8080`) | Non défini |
| `network.socksProxyPort` | Port de proxy SOCKS5 personnalisé (ex. `8081`) | Non défini |
| `network.allowManagedDomainsOnly` | (Managed) Utilise exclusivement les `allowedDomains` définis en Managed | `false` |
| `failIfUnavailable` | Échoue immédiatement si le sandbox est indisponible (au lieu de basculer sans sandbox) | `false` |
| `allowUnsandboxedCommands` | Autorise une commande à se replier hors du sandbox (`false` interdit toute sortie du sandbox) | `true` |
| `enableWeakerNestedSandbox` | Utilise un sandbox allégé dans un conteneur Docker non privilégié (⚠️ réduit la sécurité, à n'activer explicitement qu'en cas de besoin) | `false` |
| `enableWeakerNetworkIsolation` | (macOS) Autorise l'accès aux services TLS du système (⚠️ réduit la sécurité, à n'activer explicitement qu'en cas de besoin) | `false` |

Trois préfixes de chemin sont reconnus : `/` pour un chemin absolu, `~/` pour le répertoire personnel, et `./` (ou absence de préfixe) pour la racine du projet. Les restrictions du système de fichiers et les règles de permissions se cumulent lors de l'exécution.

### 2.4 Paramètres d'entreprise Managed et système de plugins

**Les paramètres Managed proposent trois modes de distribution :**

| Mode | Description |
|---|---|
| Gestion serveur | Via la console d'administration Claude.ai, distribués directement par les serveurs d'Anthropic |
| Stratégie MDM/OS | Plist macOS (Jamf/Kandji), registre Windows (`HKLM\SOFTWARE\Policies\ClaudeCode`, niveau utilisateur `HKCU\SOFTWARE\Policies\ClaudeCode`) |
| Basé sur des fichiers | `managed-settings.json` dans le répertoire système, avec fusion de fragments depuis `managed-settings.d/` |

Lors de la fusion de fragments, `managed-settings.json` sert de base, puis tous les fichiers `*.json` de `managed-settings.d/` sont superposés par ordre alphabétique : les scalaires sont remplacés, les tableaux sont concaténés avec déduplication et les objets sont fusionnés en profondeur. Les fichiers cachés commençant par `.` sont ignorés. Utilisez des préfixes numériques pour maîtriser l'ordre d'application, par exemple `10-telemetry.json` avant `20-security.json`. En plus de `managed-settings.json`, le fichier `managed-mcp.json` permet également de gérer centralement la configuration des serveurs MCP.

Le **système de plugins** contrôle l'activation/désactivation via `enabledPlugins` et déclare des marketplaces supplémentaires via `extraKnownMarketplaces` :

```json
{
  "enabledPlugins": {
    "formatter@acme-tools": true,
    "deployer@acme-tools": true,
    "analyzer@security-plugins": false
  },
  "extraKnownMarketplaces": {
    "acme-tools": {
      "source": "github",
      "repo": "acme-corp/claude-plugins"
    },
    "security-plugins": {
      "source": "git",
      "url": "https://git.example.com/security/plugins.git"
    }
  }
}
```

> ⚠️ Attention : le format de `extraKnownMarketplaces` est passé d'un tableau à un objet. Chaque clé correspond au nom d'une marketplace et sa valeur contient un champ `source`. Types de `source` pris en charge : `github` (avec `repo`), `git` (avec `url`), `directory` (développement local), `hostPattern` (correspondance par regex) et `settings` (déclaration en ligne).

Les paramètres Managed permettent aussi de restreindre les utilisateurs à une liste de marketplaces autorisées via `strictKnownMarketplaces` (prenant en charge les sept types de source : `github`, `git`, `url`, `npm`, `file`, `directory`, `hostPattern`), et d'encadrer le périmètre de sécurité des Hooks à l'aide de `allowManagedHooksOnly`, `allowedHttpHookUrls` et `httpHookAllowedEnvVars`.

### 2.5 Suggestion de fichiers et configuration des Subagents

La **suggestion de fichiers** (File Suggestion) permet de personnaliser la logique d'autocomplétion des chemins via `@`, ce qui s'avère particulièrement utile dans les grands monorepos disposant d'un index préconstruit :

```json
{
  "fileSuggestion": {
    "type": "command",
    "command": "~/.claude/file-suggestion.sh"
  }
}
```

Le script reçoit un objet JSON sur `stdin` (contenant le champ `query`) et renvoie sur `stdout` des chemins de fichiers séparés par des retours à la ligne (15 résultats maximum).

La **configuration des Subagents** est stockée sous forme de fichiers Markdown dans les répertoires `agents`, aussi bien au niveau utilisateur qu'au niveau projet :

- Niveau utilisateur : `~/.claude/agents/` — disponibles dans tous vos projets ;
- Niveau projet : `.claude/agents/` — propres au projet et partageables avec l'équipe.

Chaque fichier de Subagent embarque un front matter YAML permettant de personnaliser son prompt système et ses permissions d'outils ; reportez-vous à la documentation dédiée aux Subagents pour les détails.

### 2.6 Commandes interactives de configuration et attribution

Pour consulter et ajuster la configuration au quotidien, la documentation officielle recommande deux approches :

- **Commandes interactives** : en cours de session, utilisez `/config` pour ouvrir l'interface de configuration interactive, `/permissions` pour gérer les règles de permissions et `/status` pour inspecter toutes les sources de configuration actives ainsi que les conflits éventuels ;
- **Édition directe de `settings.json`** : profitez de l'autocomplétion apportée par `$schema` évoquée plus haut, ou surchargez ponctuellement la configuration d'une seule session avec `claude --settings ./custom.json`.

> 💡 **Note de version** : les versions antérieures proposaient les sous-commandes `claude config list/set/add`, mais celles-ci ont progressivement été dépréciées et retirées des pratiques recommandées dans les versions récentes de la CLI Claude Code. Si vous utilisez encore une ancienne CLI, voici les commandes de référence :
>
> ```bash
> # Référence CLI héritée (dans les versions récentes, utilisez /config, /status ou éditez directement settings.json)
> claude config list
> claude config set permissions.allow '["Bash(git *)"]'
> claude config set -g theme dark
> claude config add permissions.allow "Bash(npm *)"
> ```

Les paramètres d'**attribution** contrôlent la signature de Claude dans les commits git et les pull requests. Les commits utilisent par défaut le format git trailer (comme `Co-Authored-By`), tandis que la description de PR est en texte brut :

```json
{
  "attribution": {
    "commit": "Generated with AI\n\nCo-Authored-By: AI <noreply@anthropic.com>",
    "pr": ""
  }
}
```

| Clé | Description |
|---|---|
| `commit` | Attribution des commits git (prend en charge les git trailers) ; chaîne vide pour masquer |
| `pr` | Attribution dans la description de PR (texte brut) ; chaîne vide pour masquer |

> 💡 `includeCoAuthoredBy` est déprécié : utilisez désormais `attribution`.

---

## 3. Retours d'expérience de hippo

> 💬 hippo : Voici les pièges rencontrés lors de mon utilisation réelle :

### 3.1 Le piège de la séparation des couches de configuration

À mes débuts, je mettais absolument tout dans `~/.claude/settings.json`. Résultat : en changeant de machine, j'ai perdu ma configuration et, en équipe, nos règles de permissions divergeaient d'un poste à l'autre. J'ai fini par adopter une répartition claire :

- **Niveau projet** (`.claude/settings.json`) : les règles de permissions et les Hooks partagés par l'équipe, commités dans Git ;
- **Niveau utilisateur** (`~/.claude/settings.json`) : mes préférences personnelles comme `cleanupPeriodDays` ou `autoUpdatesChannel` ;
- **Privilégier `ask` plutôt que `deny` pour les opérations sensibles** : pour `git push` par exemple, je préfère valider à chaque fois plutôt que de l'interdire complètement, car certains workflows exigent réellement de pousser.

### 3.2 La vraie valeur de `$schema`

Le simple fait d'ajouter la ligne `"$schema": "https://json.schemastore.org/claude-code-settings.json"` active l'autocomplétion de tous les champs disponibles dans l'éditeur. Ça paraît anodin sur le papier, mais à l'usage la fréquence des erreurs de configuration est passée de « fréquente » à « quasi nulle ». Claude Code propose plus de 50 clés de configuration : les taper de mémoire est la garantie de faire des fautes de frappe.

### 3.3 Mes recommandations

1. **Définissez en priorité les permissions au niveau projet** : toute l'équipe doit appliquer les mêmes règles pour éviter le classique « ça marche en local mais la CI échoue » ;
2. **Combinez `/config` et `$schema` pour limiter les erreurs manuelles** : après avoir modifié `settings.json`, vous pouvez vérifier le résultat immédiatement en session sans dépendre des anciennes sous-commandes `claude config` ;
3. **Diagnostiquez vos soucis de configuration avec `/status`** : si une permission ne s'applique pas comme prévu, `/status` liste l'ensemble des sources actives et met en évidence les conflits.

---

## 4. Questions fréquentes

**Q : Quelle est la différence entre `settings.json` et `settings.local.json` ?**

R : `settings.json` est commité dans Git et partagé avec toute l'équipe ; `settings.local.json` est ignoré par Git et réservé à vos réglages expérimentaux personnels. Lors de la fusion, les clés de même nom définies dans `local` l'emportent sur celles de la configuration partagée.

**Q : Les règles de permissions utilisent-elles des expressions régulières ?**

R : Non. Les règles de permissions Bash fonctionnent par correspondance de préfixe : `Bash(git *)` correspond à toutes les commandes commençant par `git`. Les chemins de fichiers (`Read`/`Write`) prennent en charge les motifs glob, par exemple `Read(./secrets/**)`.

**Q : Comment consulter la configuration complète actuellement active ?**

R : Exécutez `/status` dans Claude Code pour afficher toutes les sources de paramètres actives, leur fichier d'origine, ainsi que les éventuels conflits ou erreurs.

**Q : Comment désactiver la signature de Claude dans les commits git ?**

R : Il suffit d'attribuer une chaîne vide à `attribution.commit` :

```json
{
  "attribution": {
    "commit": "",
    "pr": ""
  }
}
```

---

## 5. Résumé

Le système de paramètres de Claude Code concilie « contrôle d'entreprise + collaboration d'équipe + personnalisation individuelle » grâce à ses cinq niveaux de priorité. Trois points essentiels à retenir :

1. **Priorité des portées** : Managed > Ligne de commande > Local > Project > User — la portée la plus spécifique l'emporte toujours ;
2. **Tirez parti de `$schema`** : une seule ligne de configuration vous offre l'autocomplétion dans l'éditeur, pour un rapport bénéfice/effort imbattable ;
3. **Ordre d'évaluation des permissions** : `deny` avant `ask`, puis `allow` — la première règle correspondante gagne.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Connecter Claude Code à vos outils via MCP](/fr/2026/03/18/ai-tools/official-docs/mcp/)
- Article suivant : [Lecture approfondie de la doc officielle : Démarrage rapide de l'application Desktop](/fr/2026/03/15/ai-tools/official-docs/desktop-quickstart/)

---

*Article basé sur la lecture approfondie de [Paramètres de Claude Code — Documentation officielle de Claude Code](https://code.claude.com/docs/zh-CN/settings)*

*Dernière mise à jour : 2026-04-09*
