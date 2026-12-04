---
title: "Plugins et partage en équipe : plugin.json, Marketplace et héritage de configuration"
date: 2026-11-28 19:00:00
updated: 2026-11-28 19:00:00
tags:
  - Antigravity
  - Gemini
  - Skills et Plugins
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 9
description: "Décryptage de la spécification d'empaquetage des Plugins Google Antigravity (champs et contraintes de plugin.json), de la validation et de l'import multi-écosystèmes via la CLI agy plugin, du mécanisme d'héritage et de filtrage skills.json/plugins.json, ainsi que des meilleures pratiques de partage en dépôt d'équipe."
cover: /img/antigravity/09-plugins-sharing-cover.webp
---

Dans les quatre articles précédents, nous avons décortiqué séparément les Rules, les Skills, les Hooks et MCP. Lorsque vous travaillez seul, placer vos règles dans `AGENTS.md`, vos procédures dans `skills/` et vos outils externes dans `mcp_config.json` reste très confortable : chaque composant vit sa vie sans friction.

Mais dès que vous commencez à maintenir un ensemble de capacités un peu plus sophistiqué — ou que vous souhaitez diffuser cette configuration au reste de votre équipe —, les limites d'une organisation éparpillée apparaissent très vite :

- Une même capacité métier dépend à la fois d'un **serveur MCP + du Skill qui le pilote + d'une Rule recensant les pièges + d'un Hook d'interception de sécurité + d'un Subagent dédié**, dispersés dans quatre ou cinq répertoires différents ;
- Le jour où vous voulez la désactiver temporairement, vous devez modifier `mcp_config.json`, déplacer le Skill, commenter la Rule et supprimer le Hook séparément ;
- Lorsqu'un nouvel arrivant rejoint l'équipe, vous devez lui envoyer une procédure d'installation du type « copiez successivement ces fichiers vers les 5 chemins suivants », puis tout recommencer deux semaines plus tard à la mise à jour suivante.

La réponse d'Antigravity s'appelle **Plugin** : regrouper les composants interdépendants au sein d'un paquet autonome doté de son propre espace de noms, afin que l'installation, l'activation, la désactivation et la désinstallation passent toutes par un **interrupteur unique**. Et lorsqu'une équipe souhaite simplement partager des répertoires existants au sein d'un monorepo sans imposer d'installation individuelle, elle peut s'appuyer sur `.agents/skills.json` et `.agents/plugins.json` pour gérer l'héritage et le filtrage.

<!-- more -->

![Spécification d'empaquetage de répertoire des Plugins Antigravity et chaîne de partage par héritage en équipe](/img/antigravity/09-plugins-ecosystem-map.webp)

---

## 1. Quand faut-il empaqueter en Plugin et comment découper les frontières ?

Toute personnalisation n'a pas vocation à devenir un Plugin. Une simple convention de codage propre à un dépôt trouve parfaitement sa place dans `.agents/rules/` ; une procédure autonome de commit ou de revue de code se suffit d'un fichier `.agents/skills/<name>/SKILL.md`.

En revanche, dès que l'une des deux conditions suivantes est remplie, passer au format Plugin devient pertinent :

1. **Couplage multi-composants** : un service externe ou un workflow complexe exige au moins deux éléments parmi MCP, Skill, Rule, Hook et Subagent, dont les cycles de vie doivent rester indissociables ;
2. **Distribution inter-dépôts ou multi-membres** : vous souhaitez que chaque membre de l'équipe puisse tout installer en une commande `agy plugin install` ou via une fiche du Marketplace, et mettre à jour sans recoller manuellement des fichiers épars.

### Les trois frontières de cohésion recommandées par la documentation officielle

L'erreur la plus classique lors de l'empaquetage consiste à fabriquer un « fourre-tout universel d'entreprise » — entasser Jira, la base de données, les conventions front-end et la revue de code dans un unique plugin `team-all-in-one`. Le jour où un développeur veut simplement couper le serveur MCP de Jira, il se voit contraint de désactiver tout le paquet, et l'interrupteur perd tout son intérêt.

La documentation officielle recommande de découper vos plugins selon l'une des trois frontières suivantes, avec un principe simple — **un plugin répond à un objectif clair et unique** :

| Axe de découpage | Exemples typiques | Composants généralement empaquetés |
| :--- | :--- | :--- |
| Service externe / source de données | GitHub, Jira, Strava, plateforme interne d'alerting | Serveur MCP correspondant + Skill de pilotage + Rule recensant les pièges d'API |
| Type de fichier / d'artefact spécifique | Édition Protobuf, traitement de feuilles de calcul, diagnostic de logs | Scripts d'analyse/validation + Skill + Rule de format + Hook d'interception |
| Rôle récurrent / workflow standardisé | Analyse de données, astreinte de release, revue documentaire | Skill d'orchestration multi-sources + Subagent dédié + Rule de contrôle |

{% note warning %}
Si vous migrez un serveur MCP initialement déclaré dans `~/.gemini/config/mcp_config.json` vers le `mcp_config.json` d'un plugin, gardez un point en tête : **son cycle de vie et son contrôle deviennent entièrement liés à ce plugin**. Vous ne le gérez plus séparément dans votre `mcp_config.json` personnel ; dès que le plugin est désactivé, l'ensemble des outils exposés par ce serveur MCP passe immédiatement hors ligne.
{% endnote %}

---

## 2. Structure de répertoire standard et spécification du manifeste `plugin.json`

Un plugin peut résider dans l'espace de travail sous `.agents/plugins/<plugin_name>/`, ou être installé globalement dans `~/.gemini/config/plugins/<plugin_name>/`. Ne créez que les sous-répertoires effectivement utilisés, sans laisser de dossiers vides :

```text
plugins/<plugin_name>/
├── plugin.json               # Obligatoire : manifeste du plugin (JSONC, commentaires et virgules finales acceptés)
├── README.md                 # Optionnel : documentation humaine, non lue par l'Agent
├── mcp_config.json           # Optionnel : configuration MCP Server activée/désactivée avec le plugin
├── hooks.json                # Optionnel : doit être à la racine du plugin ! Les plugins natifs ne lisent pas hooks/hooks.json
├── assets/
│   └── logo.svg              # Optionnel : icône du plugin, référencée en chemin relatif
├── rules/
│   └── AGENTS.md             # Optionnel : Markdown pur sans frontmatter, toujours actif avec le plugin
├── skills/
│   └── <skill_name>/
│       └── SKILL.md          # Optionnel : skill exposé par le plugin
└── agents/
    └── <agent_name>.md       # Optionnel : définition de Subagent embarqué par le plugin
```

Trois conventions de répertoire passent facilement inaperçues :

1. **`README.md` n'entre jamais dans le contexte** : il sert uniquement de documentation humaine ou de page d'accueil de dépôt ; l'Agent ne le charge jamais comme règle ;
2. **`rules/AGENTS.md` ne comporte pas de frontmatter** : les règles embarquées dans un plugin restent actives tant que le plugin est activé ; la recommandation officielle est de les regrouper dans un unique fichier Markdown pur `rules/AGENTS.md` (ou `GEMINI.md`), plutôt que de les fragmenter en une multitude de petits fichiers ;
3. **`hooks.json` doit impérativement se trouver à la racine du plugin** : le chargeur runtime ne reconnaît que `<plugin_dir>/hooks.json`. C'est uniquement lors de l'importation d'extensions Gemini CLI / Claude Code pures via `agy plugin import` (ou `install`) que la CLI déplace automatiquement `hooks/hooks.json` vers la racine ; **pour un plugin natif (un répertoire contenant `plugin.json`), cette recopie n'a jamais lieu**.

### Détail des champs de premier niveau autorisés dans `plugin.json`

`plugin.json` est analysé au format **JSONC** : il accepte les commentaires `//`, `/* */` ainsi que les virgules finales. Voici un exemple complet illustrant la plupart des champs standard :

```jsonc
{
  "name": "release-guard",
  "displayName": "Release Guard",
  "description": "Vérification des changements avant mise en production, contrôle du statut des tickets et génération de scripts de rollback, adapté aux équipes backend et SRE.",
  "version": "1.2.0",
  "logo": "assets/logo.svg",
  "suggestedPrompts": [
    "Vérifier les migrations de base de données et les changements d'API cassants de la branche courante par rapport à main",
    "Vérifier que tous les tickets Jira associés à cette liste de livraison ont passé les tests",
    "Générer les étapes de rollback en une commande et les commandes de vérification pour cette version"
  ],
  "author": {
    "name": "Platform Team",
    "url": "https://internal.example.com/platform"
  },
  "homepage": "https://internal.example.com/docs/release-guard",
  "repository": {
    "type": "git",
    "url": "https://github.com/example-org/release-guard"
  },
  "disabled": false
}
```

Voici les 10 champs de premier niveau officiellement autorisés, ainsi que leurs contraintes et effets :

| Champ | Type | Contraintes clés et comportement effectif |
| :--- | :--- | :--- |
| `name` | `string` | En minuscules `kebab-case`, avec repli sur le nom du répertoire s'il est omis. C'est la **clé primaire unique globale** : en cas de collision de `name` entre deux plugins, le premier découvert l'emporte et le suivant est **ignoré silencieusement**. Attention : ce n'est **pas** l'identifiant du dossier d'installation `dir` |
| `displayName` | `string` | Nom lisible par un humain affiché dans les titres d'interface, les cartes et le menu des commandes slash |
| `description` | `string` | 1 à 2 phrases expliquant l'usage et le public visé ; **la recherche du Marketplace s'appuie directement sur ce champ** |
| `version` | `string` | Version sémantique (par exemple `"1.0.0"`). Facultative en local, mais **son absence entraîne un refus de publication sur le Marketplace** |
| `logo` | `string` | Chemin relatif à la racine du plugin, limité aux formats `.png`/`.svg`/`.jpg`/`.jpeg`/`.webp`. Une URL ou un chemin absolu est **ignoré silencieusement**. Recommandé : image carrée ≥ 128×128, fond transparent, fort contraste, avec environ 10 % de marge interne (le cadre de la carte n'ajoute pas de padding et les images non carrées sont recadrées au centre) |
| `suggestedPrompts` | `string[]` | Prompts de démarrage affichés sur la carte et la fiche détaillée, **limités à 3 entrées actives** (il est recommandé d'en fournir exactement 3 pour la mise en page) ; les chaînes vides sont ignorées et tout élément à partir du 4e est écarté silencieusement |
| `author` | `string` / `object` | Nom de l'auteur ou de l'équipe sous forme de chaîne, ou objet `{"name": "...", "url": "https://..."}` |
| `homepage` | `string` | Page d'accueil ou documentation externe, obligatoirement une URL `https://` |
| `repository` | `string` / `object` | URL `https://` du dépôt source, ou objet `{"type": "git", "url": "https://..."}` |
| `disabled` | `boolean` | Mis à `true`, le plugin est « livré désactivé par défaut ». Toutefois, le choix enregistré dans le `config.json` local de l'utilisateur **prévaut toujours** : réinstaller ou mettre à jour le plugin n'écrase jamais l'état choisi par l'utilisateur |

{% note danger %}
**N'inventez aucun champ de premier niveau** : tout champ autre que les 10 listés ci-dessus (par exemple un `"tags"` ajouté au passage ou `"suggestedPrompts"` orthographié `"prompts"`) est **silencieusement ignoré** par le chargeur — sans effet et sans erreur à l'exécution. Avant toute diffusion, lancez systématiquement `agy plugin validate --strict` pour détecter la moindre faute de frappe ou omission.
{% endnote %}

---

## 3. Suite complète de commandes `agy plugin` et tests réels en local

`agy` intègre une boîte à outils complète de gestion de plugins (mesurée ci-dessous en local sur `agy v1.5.19`) :

| Sous-commande | Exemple d'usage | Rôle |
| :--- | :--- | :--- |
| `list` | `agy plugin list [--json]` | Liste les plugins installés, leur état d'activation, leur version et le décompte de leurs composants |
| `install` | `agy plugin install <target>` | Accepte un répertoire local, une archive `.zip`, une URL de dépôt ou sous-répertoire GitHub, ou `plugin[@marketplace]` |
| `uninstall` | `agy plugin uninstall <name>` | Désinstalle un plugin utilisateur ou issu du Marketplace (les plugins intégrés ne peuvent pas être désinstallés) |
| `enable` / `disable` | `agy plugin disable abc` | Active ou désactive un plugin à chaud via une écriture atomique dans `config.json` |
| `import` | `agy plugin import [source]` | Importe depuis Gemini CLI (`gemini-extension.json`) ou Claude Code (`.claude-plugin/plugin.json`), en déplaçant automatiquement `hooks/hooks.json` à la racine |
| `validate` | `agy plugin validate [target] [--strict] [--json]` | Exécute un contrôle statique fidèle au chargeur réel sur un répertoire, un `.zip`, une URL GitHub ou tout un `marketplace.json` |
| `link` | `agy plugin link <mp> <target>` | Génère un lien de plugin pointant vers un Marketplace donné |

### Sorties réelles mesurées en local

Sur ma machine, un plugin nommé `abc` est installé dans le répertoire global `~/.gemini/config/plugins/`. Voici le résultat concret des commandes `list`, `validate` et `validate --strict` :

```text
$ agy plugin list
Installed plugins:
- abc (enabled, 1.0.4)
    Components: 4 skills

$ agy plugin validate ~/.gemini/config/plugins/abc
Validating abc (/home/user/.gemini/config/plugins/abc/plugin.json)

  ⚠ plugin.json: no version: the plugin marketplace in Antigravity doesn't list a plugin without one. Add a "version", such as "1.0.0"
  · plugin.json: no logo: the plugin shows a generic icon. Add "logo": "assets/logo.svg" (a .png, .svg, .jpg, .jpeg or .webp file inside the plugin)

  skills 4 · agents 0 · rules 0 · hooks 0 · mcpServers 0 · sidecars 0

✔ Validation passed with 1 warning

$ agy plugin validate ~/.gemini/config/plugins/abc --strict
Validating abc (/home/user/.gemini/config/plugins/abc/plugin.json)

  ⚠ plugin.json: no version: the plugin marketplace in Antigravity doesn't list a plugin without one. Add a "version", such as "1.0.0"
  · plugin.json: no logo: the plugin shows a generic icon. Add "logo": "assets/logo.svg" (a .png, .svg, .jpg, .jpeg or .webp file inside the plugin)

  skills 4 · agents 0 · rules 0 · hooks 0 · mcpServers 0 · sidecars 0

Error: validation failed in strict mode: 1 warning
```

![Sortie réelle des commandes agy plugin list et validate en analyse statique locale](/img/antigravity/09-plugin-validate-demo.webp)

Un détail très parlant se cache dans cette sortie : pourquoi `agy plugin list` affiche-t-il clairement `1.0.4`, alors que `validate` signale `plugin.json: no version` ?

En inspectant le répertoire `~/.gemini/config/plugins/abc/`, on constate la présence simultanée de deux manifestes : `gemini-extension.json` déclare `"version": "1.0.4"`, tandis que le `plugin.json` natif ne contient qu'une seule ligne `{"name": "abc"}`. `list` lit la version par compatibilité ascendante, mais `validate` vérifie strictement `plugin.json` selon les règles natives de chargement et de publication Antigravity — et repère immédiatement l'absence de `version`.

La sortie de `validate` se répartit en trois niveaux :

- **Error** : le chargeur ignore directement le fichier ou l'ensemble du plugin, et le processus renvoie un code de sortie non nul ;
- **Warning (`⚠`)** : un champ est ignoré, retombe sur sa valeur par défaut ou empêche la compilation/publication sur le Marketplace ; avec `--strict`, le processus renvoie également un code non nul, ce qui en fait une porte de contrôle idéale en CI ou en hook pre-push ;
- **Note (`·`)** : purement informatif, par exemple l'absence de `logo` qui entraîne l'affichage d'une icône générique.

De plus, `validate` accepte directement une archive `.zip` distante, une URL de sous-répertoire GitHub (`https://github.com/<owner>/<repo>/tree/<branch>/<path>`) ou même un `marketplace.json` complet pour valider en lot tous les plugins d'un catalogue ; le contenu est téléchargé dans un répertoire temporaire pour lecture statique uniquement, **sans rien installer ni exécuter le moindre code**.

### Stockage de l'état et interface : pourquoi ne pas éditer `config.json` à la main

L'état d'activation des plugins est enregistré dans la table `plugins` de `~/.gemini/config/config.json`, en utilisant comme clé le **nom du répertoire d'installation (`dir`)** et non le champ `name` de `plugin.json` :

```json
{
  "plugins": {
    "abc": { "enabled": false }
  }
}
```

Au quotidien, **évitez absolument d'ouvrir `~/.gemini/config/config.json` dans un éditeur pour activer ou désactiver un plugin**, pour deux raisons :

1. Ce fichier est écrit de manière atomique avec les permissions `0600` et contient également `userSettings` ainsi que vos autorisations d'outils ; une modification manuelle risque d'entrer en conflit d'écriture concurrente avec le Language Server en cours d'exécution et d'écraser d'autres réglages ;
2. Contourner le client court-circuite le rechargement à chaud. La bonne pratique consiste à passer par `agy plugin enable/disable <name>`, ou à ouvrir la fiche `customization://<dir>` dans l'interface pour basculer l'interrupteur (prise d'effet immédiate, sans redémarrage).

Deux autres subtilités méritent d'être connues :

- **Les plugins intégrés ne se désinstallent pas** : stockés dans `/builtin/plugins/` avec le client, ils sont livrés avec chaque version et refusent `uninstall` ; si vous n'en voulez pas, contentez-vous de les désactiver via l'interface ou la CLI ;
- **Les liens UI n'acceptent que le schéma `customization://<dir>`** : n'écrivez ni `plugin://` ni `plugins://` (le client ne les reconnaît pas et les affiche comme du texte inerte), et `<dir>` doit impérativement correspondre au nom du répertoire d'installation — pour d'anciens plugins installés depuis le Marketplace, ce dossier peut même être un identifiant numérique de catalogue (par exemple `-1870732469773246571`), rendant tout lien construit avec `name` inopérant.

---

## 4. Partage dans un dépôt d'équipe : héritage et filtrage via `skills.json` et `plugins.json`

Partager des personnalisations en équipe n'impose pas toujours de passer par le cycle « empaquetage → publication → `agy plugin install` sur chaque poste ». Si votre équipe travaille déjà dans un grand monorepo, ou dispose d'un répertoire interne partagé en lecture seule, il suffit de placer vos Skills et Plugins dans Git et de les déclarer par configuration : un simple `git clone` suffit alors aux nouveaux arrivants pour que tout soit opérationnel sans étape manuelle.

Pour ce scénario, Antigravity propose deux fichiers de configuration JSON de schéma identique, à placer dans le répertoire `.agents/` du projet (ou globalement dans `~/.gemini/config/`) :

- `.agents/skills.json` : monte et hérite explicitement de Skills situés dans des répertoires externes ;
- `.agents/plugins.json` : monte et hérite explicitement de Plugins situés dans des répertoires externes.

### Parcours ascendant et règles de résolution des chemins

Tout comme pour `AGENTS.md`, au démarrage d'une session dans un dépôt, le système **remonte du répertoire de travail courant (CWD) jusqu'à la racine Git** et applique chaque `.agents/skills.json` et `.agents/plugins.json` rencontré en chemin. Il suffit donc de versionner vos manifestes dans le `.agents/` à la racine du dépôt : quel que soit le sous-service depuis lequel un développeur lance `agy`, la configuration partagée s'applique automatiquement.

Chaque `path` déclaré dans le manifeste est résolu selon trois règles :

| Forme de `path` | Base de résolution | Exemple |
| :--- | :--- | :--- |
| Commence par `/` | Chemin absolu du système de fichiers local | `"/opt/company-agents/base-plugins.json"` |
| Commence par `~/` | Répertoire personnel de l'utilisateur courant | `"~/team-shared/skills"` |
| Chemin relatif | D'abord relatif au répertoire parent de `.agents/`, puis repli sur la racine du dépôt s'il n'existe pas | `"tools/agents/plugins"` |

### Schéma : héritage via `inherits` + balayage sur un niveau via `entries`

`skills.json` et `plugins.json` partagent exactement le même schéma, composé de deux tableaux de premier niveau :

- `inherits` : hérite d'autres fichiers `skills.json` / `plugins.json`, fusionnés dans leur ordre de déclaration ;
- `entries` : déclare directement les répertoires à inspecter, avec un **balayage strictement limité au premier niveau de sous-répertoires** (sans récursion en profondeur).

Les objets de ces deux tableaux prennent en charge les 3 mêmes champs : `path` (obligatoire), `include_only` (optionnel, tableau de motifs en liste blanche) et `exclude` (optionnel, tableau d'expressions régulières d'exclusion appliquées aux noms de répertoires).

### Un modèle concret de partage VCS pour une équipe

Supposons que votre entreprise maintienne un dépôt commun pour ses Skills et Plugins de base, tandis que votre monorepo métier héberge ses personnalisations locales dans `tools/agents/`, avec des dossiers non stabilisés nommés `experimental-*`. Il suffit de versionner deux fichiers à la racine du dépôt :

`.agents/plugins.json` :

```json
{
  "inherits": [
    {
      "path": "~/company-ai-kit/plugins.json",
      "exclude": ["legacy-deploy"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/plugins",
      "exclude": ["experimental-.*"]
    }
  ]
}
```

`.agents/skills.json` :

```json
{
  "inherits": [
    {
      "path": "~/company-ai-kit/skills.json",
      "include_only": ["code-review", "sql-audit", "incident-triage"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/skills",
      "exclude": ["draft-.*"]
    }
  ]
}
```

Une fois `tools/agents/` et `.agents/*.json` versionnés dans Git, l'arbre de décision suivant permet de choisir le bon mode de diffusion pour l'équipe :

{% mermaid %}
flowchart TD
    S["L'équipe souhaite partager des personnalisations d'Agent"] --> Q1{"Existe-t-il déjà une extension<br/>Claude Code ou Gemini CLI ?"}
    Q1 -- "Oui" --> IMP["Exécuter agy plugin import<br/>Migration auto du manifeste et déplacement de hooks/hooks.json"]
    Q1 -- "Non" --> Q2{"Faut-il coupler MCP, Hooks ou<br/>plusieurs composants sous un seul interrupteur ?"}
    Q2 -- "Non : Rules et Skills uniquement" --> VCS["Placer dans tools/agents/ et .agents/rules/<br/>Hériter et filtrer via .agents/skills.json"]
    VCS --> VCS_END["Versionner dans Git : actif dès le git clone"]
    Q2 -- "Oui : capacité multi-composants" --> PKG["Structurer selon une frontière unique<br/>Rédiger plugin.json (name/version/description requis)"]
    PKG --> VAL["Exécuter agy plugin validate --strict<br/>Zéro Error et zéro Warning"]
    VAL --> Q3{"Portée de diffusion ?"}
    Q3 -- "Un seul dépôt d'équipe" --> MP1["Placer dans le dépôt et monter via .agents/plugins.json"]
    Q3 -- "Multi-dépôts / distribution publique" --> MP2["Publier sur un dépôt Git ou le Marketplace<br/>Installation en une commande via agy plugin install"]
{% endmermaid %}

---

## 5. Les 5 pièges les plus courants lors de l'empaquetage et du partage

1. **Placer le `hooks.json` d'un plugin natif dans `hooks/hooks.json`**
   Les équipes habituées aux plugins Claude Code créent souvent un sous-répertoire `hooks/`. Or seule la commande `agy plugin import` (ou `install`) sur une extension Claude/Gemini pure déplace `hooks/hooks.json` vers la racine ; **dès qu'un répertoire contient un `plugin.json` (ou est monté directement via `plugins.json`), le chargeur runtime ne lit que le `hooks.json` situé à la racine**, et tout Hook placé dans un sous-dossier devient silencieusement inactif.

2. **Confondre le `name` de `plugin.json` avec le répertoire d'installation `dir`, ou provoquer une collision sur `name`**
   `name` appartient à un espace de noms global unique : si deux plugins situés dans des répertoires distincts déclarent le même `name`, le second chargé est **silencieusement évincé**. À l'inverse, les états d'activation dans `config.json` et les liens d'interface `customization://<dir>` s'appuient sur le nom du dossier `dir`. Si votre répertoire créé manuellement s'appelle `team-kit-v2` mais que `plugin.json` indique `"name": "team-kit"`, tout lien ou recherche d'état basé sur `team-kit` échouera. La règle la plus sûre consiste à garder le nom du dossier strictement identique à `name`.

3. **Mélanger le nommage MCP utilisateur et l'espace de noms des plugins, ou choisir des noms trop génériques**
   Même si Antigravity préfixe automatiquement les serveurs MCP internes d'un plugin sous la forme `<plugin>_<server>` (par exemple `local-k3s-mcp_db`) pour éviter les collisions entre plugins, **le fichier utilisateur `~/.gemini/config/mcp_config.json` reste un espace de noms global plat** où des noms génériques comme `db` ou `api` risquent d'écraser un service local existant. Et même à l'intérieur d'un plugin, lorsque plusieurs environnements portent des noms de plugins voisins, des noms sémantiquement explicites (`readonly-db`, `release-jira`) réduisent nettement le risque que le modèle sélectionne le mauvais outil.

4. **Omettre `agy plugin validate --strict` avant d'envoyer à l'équipe ou de soumettre au Marketplace**
   La tolérance aux erreurs du chargeur pour `plugin.json` est particulièrement « silencieuse » : champ de premier niveau inconnu ignoré sans bruit, URL de `logo` invalide non affichée, `suggestedPrompts` tronqués au-delà de 3 entrées, absence de `version` entraînant un rejet sur le Marketplace. Ces anomalies passent très facilement sous le radar à la relecture manuelle du JSON ; intégrer `agy plugin validate . --strict` dans la CI du dépôt reste l'assurance la moins chère.

5. **Mal comprendre la profondeur de balayage et la portée d'`exclude` dans `skills.json` / `plugins.json`**
   Deux pièges reviennent fréquemment. D'abord, croire qu'`entries` parcourt récursivement l'arborescence : en réalité, **seul le premier niveau de sous-répertoires est analysé**. Si vous regroupez vos Skills par domaine sous `tools/agents/skills/backend/sql-audit/SKILL.md`, déclarer uniquement le parent `tools/agents/skills` ne trouvera rien — il faut lister chaque groupe dans `entries`. Ensuite, croire qu'un `exclude` placé au premier niveau du `skills.json` du dépôt permet de désactiver les Skills globaux installés par un collègue dans `~/.gemini/config/` : la documentation officielle précise clairement qu'**un `exclude` de premier niveau ne s'applique qu'aux chemins explicitement déclarés dans le manifeste et ne filtre jamais les personnalisations héritées de l'environnement propre de l'utilisateur**.

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article précédent : [MCP et MCP Apps : intégration d'outils externes et interfaces embarquées `ui://`](/fr/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)
- Article suivant : [Orchestration multi-agents : Subagents, `/swarm` et Python Workflows](/fr/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)
