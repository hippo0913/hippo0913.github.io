---
title: "Moteur de permissions, sandbox terminal OS et gouvernance de politiques d'entreprise"
date: 2026-11-28 19:50:00
updated: 2026-11-28 19:50:00
tags:
  - Antigravity
  - Gemini
  - Ingénierie
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 14
description: "Décryptage de l'arbre de règles Deny > Ask > Allow de Google Antigravity, des quatre presets d'exécution, des pièges réels de la sandbox terminal OS sous Linux/macOS/Windows, ainsi que de la gouvernance d'entreprise via Gemini Enterprise et le déploiement MDM d'admin_settings.json."
cover: /img/antigravity/14-permissions-sandbox-cover.webp
---

Plus tôt dans la série, nous avons parlé d'`AGENTS.md` et de `.agents/rules/` dans [l'article #05](/fr/2026/11/28/antigravity/05-rules-agents-md-and-budget/), puis de l'interception personnalisée par scripts via le Hook `PreToolUse` dans [l'article #07](/fr/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/). Après la publication de ces deux articles, un lecteur m'a posé une question très concrète en message privé : si l'on écrit déjà dans les Rules « interdiction formelle de supprimer des fichiers ou de lire des clés secrètes » et qu'on ajoute par-dessus une couche de scripts Hook, n'est-ce pas déjà largement suffisant côté sécurité ?

Ma conclusion issue du terrain est sans détour : non, et il ne faut jamais faire reposer la sécurité sur des prompts.

Les Rules ne sont, par nature, que des contraintes souples destinées au modèle : dès que le contexte s'allonge, qu'un raisonnement multi-étapes dévie ou qu'une page web externe injecte un prompt malveillant, le modèle peut parfaitement les ignorer. Les Hooks constituent certes un blocage déterministe, mais leur efficacité dépend de l'exhaustivité de vos expressions régulières et de vos conditions — et ils ne peuvent pas empêcher une commande de build tout à fait légitime d'aller discrètement lire vos identifiants dans votre répertoire personnel ou d'émettre des paquets vers l'extérieur en arrière-plan.

Ce qui protège réellement en dernier ressort contre les suppressions accidentelles, les fuites de secrets et les connexions réseau non autorisées, ce sont les trois couches d'isolation stricte intégrées à Google Antigravity : le moteur de permissions, la sandbox terminal au niveau de l'OS et le plafond de politique d'entreprise. Cet article décortique l'arbre de règles de ces trois lignes de défense, les 5 vrais pièges de sandbox rencontrés sur ma machine Linux locale, ainsi que la gouvernance d'entreprise via le déploiement MDM d'`admin_settings.json`.

<!-- more -->

## 1. Comment les trois lignes de défense s'articulent

Commençons par clarifier le rôle exact de chaque couche, afin d'éviter de bourrer `AGENTS.md` de règles qui ne relèvent pas des Rules — ou, à l'inverse, de désactiver toute la protection dès que la sandbox bloque une commande :

| Ligne de défense | Type de mécanisme | Problèmes traités | Difficulté de contournement |
| :--- | :--- | :--- | :--- |
| Rules et prompts | Contrainte souple (instructions de contexte) | Style de code, conventions de répertoires, processus de collaboration | Inefficace dès que le modèle dévie ou que le contexte est tronqué |
| Hooks `PreToolUse` | Interception déterministe par script | Validations métier sur mesure, contrôle de commits sales, filtrage de motifs sensibles | Dépend de la couverture du script ; incapable de restreindre le réseau des sous-processus |
| Moteur de permissions + sandbox OS + baseline d'entreprise | Isolation stricte runtime + noyau OS | Autorisation ciblée par ressource, isolation système de fichiers / réseau, plafond organisationnel | Protégé par les règles de priorité et l'isolation OS ; aucune configuration locale ne peut dépasser le plafond d'entreprise |

Au quotidien, ces couches ne se remplacent pas : elles s'exécutent en chaîne. Le diagramme ci-dessous retrace la chaîne complète de décision, depuis l'émission d'un appel d'outil jusqu'à son exécution effective :

{% mermaid %}
flowchart TD
    A["L'Agent initie un appel d'outil"] --> B{"Contrôle de la baseline admin_settings.json d'entreprise"}
    B -->|"Dépasse le plafond d'entreprise"| X1["Refus direct (non surchargeable en local)"]
    B -->|"Conforme à la baseline d'entreprise"| C{"Contrôle PreToolUse Hook"}
    C -->|"Le Hook retourne deny"| X2["Blocage direct selon la règle du script"]
    C -->|"Hook autorise / force_ask / overwrite des paramètres"| D{"Moteur de règles de permissions (Deny > Ask > Allow)"}
    D -->|"Correspond à un Deny à n'importe quel niveau"| X3["Refus strict immédiat (prioritaire sur Ask/Allow)"]
    D -->|"Validation humaine requise ou force_ask du Hook"| F{"L'utilisateur autorise-t-il ?"}
    F -->|"Refus"| X4["Exécution annulée"]
    F -->|"Approbation / correspond à Always Allow"| G["Exécution dans la sandbox terminal OS"]
    D -->|"Correspond à Allow ou passage auto en sandbox"| G
    G -->|"Succès dans la sandbox"| OK["Retour du résultat d'exécution"]
    G -->|"Limité par réseau coupé ou chemin hors espace de travail"| H["Chercher d'abord une approche pure sandbox ; si ressource hôte indispensable, découper et approuver isolément"]
{% endmermaid %}

## 2. Moteur de permissions unifié : arbre de règles et 4 presets d'exécution

Antigravity ne se contente pas de filtrer les commandes terminal : il projette l'ensemble des capacités accessibles à l'Agent sur 6 familles de ressources cibles contrôlées :

- `command(<prefix>)` : commande terminal et préfixe de sous-commande, par exemple `command(git status)` ou `command(rm -rf)`
- `read_file(<path>)` : chemin de lecture de fichier
- `write_file(<path>)` : chemin de création, modification ou écriture de fichier
- `mcp(<server>/<tool>)` : serveur MCP et outil précis, par exemple `mcp(jira-internal/jira_get_issue)`
- `read_url(<domain>)` : récupération en lecture seule du contenu d'un domaine donné
- `execute_url(<domain>)` : exécution d'interactions ou d'opérations d'écriture sur un domaine cible (comme l'automatisation navigateur)

### Règle d'or d'évaluation : `Deny > Ask > Allow`

Tout le moteur de permissions repose sur une règle de priorité absolue à garder en tête : `Deny` l'emporte toujours sur `Ask`, et `Ask` l'emporte toujours sur `Allow`.

Dès qu'une règle `Deny` (ou une entrée dans la Command Denylist) est configurée à n'importe quel niveau — paramètres globaux, paramètres de projet ou baseline d'entreprise —, le système oppose un refus strict immédiat à la correspondance, même si un `Allow` existe ailleurs ou si vous avez basculé sur un niveau d'exécution automatique plus permissif.

Par ailleurs, le système protège par défaut les chemins sensibles comme `~/.ssh` ou `.env`. Dans les Settings de l'application de bureau Antigravity 2.0, l'accès aux fichiers hors espace de travail (Non-Workspace File Access) et la politique d'accès Internet (Internet Access Policy) peuvent être configurés séparément sur `allow`, `ask` ou `deny`. Vous pouvez également gérer indépendamment la Command Allowlist / Denylist et la Browser Allowlist, avec des surcharges fines par dépôt dans les Project-Level Settings.

### Comparatif des quatre presets d'exécution officiels

Lorsqu'on sélectionne une politique d'exécution dans les réglages, l'interface et la configuration sous-jacente correspondent à 4 niveaux. Voici leur synthèse par niveau de risque et cas d'usage :

| Preset UI | Valeur de politique / option CLI | Comportement par défaut | Cas d'usage recommandé |
| :--- | :--- | :--- | :--- |
| Default | `proceed-in-sandbox` | Les opérations sûres dans la sandbox passent automatiquement ; toute sortie de sandbox (réseau, écriture hors espace de travail, commande à risque) déclenche une demande d'approbation | Meilleur choix pour le développement local quotidien |
| Auto | `auto` | Évalue et autorise automatiquement des commandes sûres et réversibles hors sandbox, tout en continuant de bloquer les opérations à haut risque | Dépôts locaux de confiance nécessitant de fréquents enchaînements inter-outils |
| Request Review | `request-review` / `strict` | Désactive l'exécution automatique en sandbox ou exige une confirmation humaine étape par étape, avec audit complet | Dépôts de production sensibles, configurations critiques ou projets soumis à audit de conformité |
| Turbo | `always-proceed` / `--dangerously-skip-permissions` | Exécute directement sans aucune approbation humaine | Réservé aux conteneurs éphémères isolés ou aux pipelines CI ; à proscrire en continu sur un poste hôte |

{% note warning %}
Ne traitez jamais le mode Turbo ni `--dangerously-skip-permissions` comme un simple raccourci de productivité au quotidien. Une fois activé, toute suppression accidentelle, modification dans votre répertoire personnel ou commande déclenchée par une injection de prompt externe s'exécute directement sur l'hôte. En développement normal, Default (`proceed-in-sandbox`) est déjà très fluide : lecture de code, tests unitaires et builds tournent sans interruption dans la sandbox, et le système ne sollicite votre validation qu'en cas de réel franchissement de frontière.
{% endnote %}

### Pourquoi Always Allow semble parfois « oublier »

Quiconque utilise Antigravity depuis quelque temps finit par se poser cette question : j'ai pourtant cliqué sur « Always Allow » la dernière fois, pourquoi la fenêtre de confirmation réapparaît-elle pour une commande voisine ?

La raison tient au mécanisme de généralisation par préfixe. Lorsque vous approuvez une commande avec Always Allow, le système mémorise le motif « binaire + préfixe de sous-commande ». Si vous approuvez `git status`, les appels suivants comme `git status -sb` ou `git status source/` passent automatiquement ; si vous approuvez `blaze build`, les commandes de build partageant le même préfixe ne redemandent plus de confirmation.

En revanche, pour bloquer les injections détournées, dès qu'une ligne de commande contient l'une des 5 constructions shell suivantes, la correspondance par préfixe est immédiatement désactivée et le système bascule sur une correspondance exacte de la chaîne complète :

1. Substitutions de commande : par exemple `$(date +%F)` ou les backticks
2. Expansions de variables : par exemple `$HOME` ou `${BRANCH}`
3. Wrappers ou commandes d'évaluation : `env`, `sudo`, `timeout`, `xargs`, `eval`
4. Mise en arrière-plan par `&` (pour l'exécution asynchrone, utilisez le mécanisme natif de tâches en arrière-plan de l'outil plutôt que `&`)
5. Expansions d'accolades `{a,b}`, ainsi que les guillemets ou échappements superflus

Cela explique pourquoi j'impose toujours dans mes `AGENTS.md` de projet et mes Skills personnalisés d'écrire des commandes littérales et directes : appeler directement le binaire cible, écrire explicitement chemins et arguments, et éviter les chaînes `xargs` ou les imbrications `$(...)`. C'est à la fois plus sûr et cela vous évite de cliquer sur une fenêtre d'approbation toutes les deux minutes.

![Arbre de règles du moteur de permissions Antigravity, sandbox terminal OS et priorités de gouvernance d'entreprise](/img/antigravity/14-permissions-sandbox-map.webp)

## 3. Sandbox terminal au niveau de l'OS : principes multiplateformes et pièges réels sous Linux

Le moteur de permissions décide « si l'exécution est autorisée » ; la sandbox terminal au niveau de l'OS décide « ce que le processus peut toucher une fois lancé ». Même si un script de build ou un paquet npm tiers tente d'agir en douce pendant son exécution, le noyau du système d'exploitation le maintient strictement dans son périmètre.

### Comparatif des primitives d'isolation sur les trois plateformes

| Système d'exploitation | Primitive d'isolation bas niveau | Périmètre par défaut et caractéristiques |
| :--- | :--- | :--- |
| Linux | Namespaces noyau (isolation montage / réseau / processus) | Lecture/écriture sur l'espace de travail courant, les répertoires artifact/scratch et `/tmp`, lecture des binaires système, blocage du réseau sortant par défaut |
| macOS | `sandbox-exec` (profils de politique Seatbelt) | Restreint strictement les chemins du système de fichiers et les connexions réseau via un Seatbelt Profile |
| Windows | Environnement d'isolation de processus et jetons restreints | Limite les écritures sur le système de fichiers et les actions hors périmètre des sous-processus via des jetons restreints |

Quel que soit le système, le périmètre par défaut suit la même logique : autoriser l'espace de travail courant, les répertoires artifact/scratch, les binaires système standards et `/tmp` ; bloquer par défaut tout trafic réseau sortant ainsi que les lectures/écritures en dehors de l'espace de travail.

En ligne de commande, deux options se révèlent particulièrement pratiques pour le débogage :

```bash
# Activer explicitement le sandbox de terminal au lancement de la CLI
agy --sandbox

# Surcharger la configuration uniquement pour la session courante, sans modifier ni polluer le settings.json local
agy --settings ./strict-sandbox-settings.json
```

### Les 5 pièges de sandbox les plus fréquents vérifiés sur ma machine Linux

Pendant toute la rédaction de cette série d'articles Antigravity, j'ai exécuté les builds, le rendu des illustrations et les commits directement dans la sandbox Linux, et je me suis heurté à des blocages très concrets. En examinant les messages d'erreur exacts et les bonnes solutions, on constate que dans plus de la moitié des cas il est inutile de désactiver la sandbox.

#### Piège 1 : `git commit` échoue en système de fichiers en lecture seule, `git push` échoue sur la résolution DNS

Lorsqu'on lance `git add` ou `git commit` dans la sandbox, on rencontre fréquemment :

```text
fatal: Unable to create '.git/index.lock': Système de fichiers accessible en lecture seulement
```

Et lors d'un `git push`, le réseau coupé provoque immédiatement :

```text
ssh: Could not resolve hostname github.com: Temporary failure in name resolution
```

Git n'est pas cassé : la sandbox verrouille simplement l'écriture sur `.git` selon sa politique de montage et coupe l'accès réseau sortant. La bonne approche ne consiste pas à sortir tout le workflow de la sandbox, mais à garder l'édition du code, la validation et la génération statique dans la sandbox, puis à autoriser isolément la commande Git uniquement au moment du commit et du push.

#### Piège 2 : `yarn build` lit `~/.yarnrc` et renvoie `EACCES`, sans qu'il soit nécessaire de quitter la sandbox

Dans le dépôt du blog, exécuter `yarn build` déclenche aussitôt :

```text
error An unexpected error occurred: "EACCES: permission denied, open '/home/user/.yarnrc'".
```

Au démarrage, `yarn` tente en effet de lire `~/.yarnrc` dans le répertoire personnel, hors de l'espace de travail. Le réflexe courant consiste à contourner la sandbox pour toute la commande, alors que c'est totalement inutile : sous le capot, ce script appelle simplement Hexo. Il suffit d'invoquer directement le binaire local :

```bash
./node_modules/.bin/hexo generate
```

Aucun accès au répertoire personnel, aucun trafic réseau : le build s'exécute intégralement dans la sandbox en quelques millisecondes.

#### Piège 3 : le rendu PNG 2x avec Puppeteer plante sur crashpad (`--database is required`)

Pour générer les schémas en thème sombre de ces articles, j'utilise Puppeteer avec Chromium headless pour rendre des PNG 2x ; dans la sandbox, le rendu plante aussitôt avec :

```text
chrome_crashpad_handler: --database is required
```

Même cause racine : par défaut, crashpad et la configuration de Chromium tentent d'écrire sous `~/.config`, ce que la sandbox bloque. Là encore, pas besoin de sortir de la sandbox : il suffit de rediriger le répertoire de configuration vers `/tmp` (autorisé en écriture dans la sandbox) et d'indiquer le chemin du cache :

```bash
PUPPETEER_CACHE_DIR=/home/user/.cache/puppeteer \
XDG_CONFIG_HOME=/tmp/pptr-home \
node render.js
```

Avec ces variables d'environnement, toute la chaîne de rendu headless tourne de bout en bout dans la sandbox sans effleurer le répertoire personnel de l'hôte.

#### Piège 4 : la CLI `gh` et certaines sous-commandes `agy` échouent faute d'accès aux identifiants hôtes

Deux catégories de commandes dépendent réellement de l'état de la machine hôte :

- lors de l'exécution de `gh run list` ou `gh pr view`, la sandbox ne peut pas lire `~/.config/gh/hosts.yml` et demande d'exécuter `gh auth login` ;
- lors de l'exécution d'`agy models` ou d'`agy agent`, la CLI tente de mettre à jour `~/.gemini/antigravity-cli/installation_id` et rencontre une erreur `read-only file system`.

Face à des commandes qui exigent réellement des identifiants hôtes ou un accès réseau, appliquez strictement le **principe de découpage et d'élévation minimale** :

```bash
# Mauvaise pratique : chaîner avec && pour contourner le sandbox libère aussi le script de build
yarn build && git add . && git commit -m "post" && git push origin main

# Bonne pratique : garder le build et le rendu dans le sandbox, n'élever individuellement que chaque commande indispensable
./node_modules/.bin/hexo generate        # Exécuté dans le sandbox
git push origin main                     # Demande d'approbation uniquement pour cette commande
gh run list --limit 3                    # Demande d'approbation uniquement pour cette commande
```

Ne voyez pas ce découpage comme une contrainte superflue. Enchaîner « préparation + build + push » en une seule commande hors sandbox revient à libérer tous les scripts de build tiers et leur logique `postinstall` hors de la cage ; en découpant, 95 % des opérations se déroulent automatiquement dans la sandbox, et seule la dernière commande littérale, simple et auditable, demande un clic d'approbation.

#### Piège 5 : utiliser le joker `/**` dans `permissions.deny` pour `read_file(...)` empêche toute la sandbox de démarrer

Si vous activez `enableTerminalSandbox: true` tout en reprenant par habitude une syntaxe glob (à la Claude Code) dans `~/.gemini/antigravity-cli/settings.json` pour protéger un dossier sensible :

```json
{
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh/**)"
    ]
  }
}
```

Lors de l'initialisation, la conversion des chemins `deny` en règles de montage et d'accès noyau ne prend pas en charge les jokers et renvoie immédiatement `sandbox configuration error: deny ...: globs not supported.`, ce qui fait **échouer le démarrage de toutes les commandes en sandbox**. La bonne écriture consiste à indiquer le chemin exact du répertoire, sans le suffixe `/**` :

```json
{
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh)"
    ]
  }
}
```

Ce piège est également mis en avant dans [l'article #02 sur le workflow quotidien](/fr/2026/11/28/antigravity/02-agy-cli-daily-workflow/) et dans [l'article Ingénierie en pratique #1](/fr/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/) : vérifiez-le en priorité lors de toute nouvelle configuration de sandbox.

![Cas réels de blocage dans la sandbox Linux locale et découpage minimal des élévations de privilèges](/img/antigravity/14-sandbox-policy-demo.webp)

## 4. Gouvernance d'entreprise : Gemini Enterprise et déploiement MDM d'`admin_settings.json`

Pour un développeur indépendant, le preset Default et la sandbox locale suffisent. En revanche, dans une organisation de plusieurs dizaines ou milliers d'ingénieurs, compter sur un accord oral du type « pensez à activer la sandbox et évitez d'installer n'importe quel plugin » ne résiste pas aux erreurs humaines.

Pour les exigences de conformité en entreprise, les administrateurs peuvent pousser sur les postes des collaborateurs, via Gemini Enterprise Admin Console ou un outil MDM existant (Jamf, Intune, Fleet, etc.), un fichier de configuration système détenu par `root` : `admin_settings.json`.

### Chemins de déploiement système sur les trois plateformes

| Système d'exploitation | Chemin système d'`admin_settings.json` | Permissions requises |
| :--- | :--- | :--- |
| macOS | `/Library/Application Support/Antigravity/admin_settings.json` | Propriété de `root`, lecture seule pour les utilisateurs standards |
| Linux | `/etc/antigravity/admin_settings.json` | Propriété de `root`, lecture seule pour les utilisateurs standards |
| Windows | `%ProgramData%\Antigravity\admin_settings.json` | Écriture réservée aux administrateurs, lecture seule pour les utilisateurs standards |

### Chaîne de priorité de politiques à trois niveaux

Une fois le fichier déployé sur disque, le runtime Antigravity fusionne strictement la configuration selon l'ordre de priorité suivant :

1. `admin_settings.json` (baseline d'entreprise détenue par `root`, priorité maximale)
2. Project-Level Settings (surcharges de configuration au niveau du projet)
3. User Global Settings (configuration globale utilisateur, comme les paramètres de l'application de bureau ou `~/.gemini/antigravity-cli/settings.json`)

Concrètement, dès que les administrateurs fixent des lignes rouges dans `admin_settings.json`, aucune modification locale, aucun bouton dans l'interface graphique et aucun argument de surcharge en CLI ne permet à un utilisateur de dépasser le plafond imposé par l'entreprise.

### Les 5 contrôles de gouvernance clés verrouillables par l'entreprise

Pour répondre aux exigences les plus courantes des audits de conformité, les équipes sécurité verrouillent généralement 5 points de contrôle :

1. **Plafonner le mode d'exécution et les permissions** : fixer le niveau d'exécution automatique maximal autorisé et interdire définitivement le mode Turbo ainsi que `--dangerously-skip-permissions`, afin d'éviter qu'un poste accédant à la production ne tourne sans garde-fous.
2. **Imposer la Terminal Sandbox et verrouiller les accès hors espace de travail** : empêcher la désactivation de la sandbox et figer Non-Workspace File Access sur `deny` ou `ask`, afin d'éviter qu'un Agent n'explore d'autres dépôts ou n'accède aux clés locales.
3. **Désactiver le tunnel Remote Control** : dans la finance, le secteur public ou les réseaux R&D cloisonnés, couper totalement la prise de contrôle à distance afin de respecter l'exigence stricte de confinement des données sur le réseau interne.
4. **Restreindre la liste des modèles autorisés et imposer une passerelle API d'entreprise** : n'autoriser que les versions de modèles Gemini validées par l'équipe sécurité et forcer le routage du trafic par la passerelle d'entreprise pour l'audit et le masquage des données sensibles.
5. **Contrôler la liste blanche du Marketplace et des plugins tiers** : verrouiller les sources d'installation des plugins et serveurs MCP pour empêcher l'ajout non audité d'extensions externes et fermer les vecteurs d'attaque sur la chaîne d'approvisionnement.

{% note info %}
Si votre équipe ne dispose pas encore d'un déploiement complet de Gemini Enterprise, vous pouvez mettre en place une étape transitoire « règles au niveau du dépôt + configuration de référence d'équipe + contrôles CI » : inscrivez les commandes à risque dans la Denylist partagée, verrouillez les répertoires sensibles, puis basculez sur la diffusion MDM d'`admin_settings.json` dès que le parc de postes grandit.
{% endnote %}

## 5. Les 5 pièges les plus fréquents avec les permissions et la sandbox

Pour finir, voici les 5 erreurs les plus courantes lors de la mise en pratique, à utiliser comme liste d'auto-contrôle en équipe :

1. **Désactiver globalement la sandbox ou activer `--dangerously-skip-permissions` à la première erreur.** En réalité, des blocages comme `yarn` lisant `~/.yarnrc` ou Puppeteer signalant l'absence de `--database` sur crashpad se résolvent intégralement dans la sandbox en appelant directement le binaire local ou en pointant `XDG_CONFIG_HOME` vers `/tmp`, sans jamais abattre la cloison.
2. **Chaîner un build et `git push` avec `&&` pour élever toute la ligne d'un coup.** Dès que vous cliquez sur autoriser, tout le script de build qui précède hérite des privilèges complets de la machine hôte, ce qui vide la sandbox de son sens.
3. **Oublier la règle `Deny > Ask > Allow` et s'étonner qu'une commande ajoutée à l'Allowlist reste bloquée.** Le diagnostic doit se faire en sens inverse : vérifiez d'abord `admin_settings.json` d'entreprise, puis les règles `Deny` / Denylist au niveau du projet et au niveau global.
4. **Écrire des one-liners sophistiqués avec `$(...)`, `$VAR`, `env` ou `xargs`, puis reprocher à Always Allow de ne pas fonctionner.** Pour prévenir les injections, le moteur désactive la correspondance par préfixe sur ces syntaxes et redemande une confirmation à chaque exécution.
5. **Laisser chaque poste sans politique unifiée, jusqu'au jour où un nouvel arrivant intègre dans le dépôt un plugin contenant des identifiants en clair ou une politique réseau grande ouverte.** Pour tout dépôt critique, verrouillez le preset par défaut, la liste blanche des plugins et la politique d'accès sortant dans la baseline projet ou dans `admin_settings.json`.

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article précédent : [Antigravity IDE, extensions pour éditeurs majeurs et automatisation navigateur](/fr/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
- Article suivant : [Développement avec le SDK Python et guide complet de migration depuis Claude Code](/fr/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)
