---
title: "Workflow quotidien avec la CLI agy et commandes les plus fréquentes"
date: 2026-11-28 17:10:00
updated: 2026-11-28 17:10:00
tags:
  - Antigravity
  - Gemini
  - Workflow et prise en main
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 2
description: "Notes pratiques pour faire de la CLI agy votre outil principal au quotidien : authentification et configuration settings.json, raccourcis @ et !, commandes slash et raccourcis clavier fréquents, combinaisons --mode et --effort, ainsi que le mode headless -p en script et les pièges rencontrés."
cover: /img/antigravity/02-cli-workflow-cover.webp
---

Une fois `agy` installé, beaucoup d'utilisateurs restent bloqués pendant les premières semaines sur le même schéma : « entrer dans le répertoire → lancer `agy` → taper une demande et attendre les modifications ». Pourtant, lorsqu'on fait vraiment d'`agy` son outil principal, ce qui freine l'efficacité n'est généralement pas la capacité du modèle, mais plutôt ces quelques détails :

- devoir changer de mode, sélectionner le modèle et fermer les mêmes invites à chaque nouvelle session ;
- fournir un contexte trop diffus, si bien que le modèle lance des `grep` dans tout le dépôt et finit malgré tout par modifier le mauvais fichier ;
- laisser une conversation s'étirer jusqu'à ce qu'elle ralentisse et devienne confuse, sans savoir quand utiliser `/compact`, `/fork` ou `/rewind` ;
- vouloir intégrer `agy` dans un script Shell ou un pipeline CI sans réussir à obtenir une sortie JSON stable, voire en bloquant le job.

Cet article parcourt la configuration, l'utilisation interactive et le mode headless de la CLI `agy` dans l'ordre exact où l'on tape les commandes au quotidien. Toutes les commandes et sorties ci-dessous ont été vérifiées en local sous Linux avec `agy v1.5.19`.

<!-- more -->

![Aide-mémoire du workflow quotidien et des commandes fréquentes de la CLI agy](/img/antigravity/02-cli-workflow-map.webp)

---

## 1. Authentification et `settings.json`

### 1. Quatre méthodes d'authentification

Au premier lancement, `agy` vous guide dans la connexion et stocke par défaut les identifiants dans le Keyring du système. Sur une machine distante en SSH dépourvue de navigateur local, il génère automatiquement un lien d'authentification OOB : il suffit de l'ouvrir dans votre navigateur local pour autoriser l'accès, puis de coller le code de retour dans le terminal.

Quatre types d'authentification sont pris en charge (champ `auth.type`) :

| Méthode d'authentification | Cas d'usage | Remarques |
| :--- | :--- | :--- |
| `oauth-personal` | Compte Google personnel (Free / Pro / Ultra) | Méthode par défaut, la plus simple en mode interactif |
| `oauth-business` | Compte entreprise Gemini Enterprise | Nécessite de configurer `gcp.project` et `gcp.location` |
| `gemini-api-key` | Accès direct via clé API Gemini | Peut être injectée par la variable d'environnement `GEMINI_API_KEY` |
| `agent-platform` | Gemini Enterprise Agent Platform | Prend en charge une clé API ou les identifiants ADC |

Pour changer de compte, tapez simplement `/logout` dans la TUI : le flux de connexion se relancera automatiquement au démarrage suivant.

### 2. Le `settings.json` que j'utilise réellement en local

La configuration persistante de la CLI se trouve dans `~/.gemini/antigravity-cli/settings.json`. Vous pouvez la modifier via le menu plein écran `/config` (alias `/settings`) dans la TUI, ou éditer directement le JSON (en ajoutant `$schema` en tête pour bénéficier de l'autocomplétion et de la validation dans votre éditeur).

Voici ma configuration locale réelle, anonymisée :

```json
{
  "$schema": "https://antigravity.google/schemas/v1/settings.json",
  "colorScheme": "tokyo night",
  "agentMode": "auto",
  "enableTerminalSandbox": true,
  "pickerGrouping": "grouped",
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh)",
      "read_file(/home/user/.gemini/secrets)",
      "command(rm -rf*)",
      "command(rm -fr*)",
      "command(git push --force*)",
      "command(git push -f*)",
      "command(sudo*)"
    ]
  },
  "statusLine": {
    "type": "command",
    "command": "'/usr/bin/node' '/home/user/.agy-powerline/statusline.js'",
    "stack_with_default": true,
    "enabled": true
  },
  "title": {
    "type": "command",
    "command": "~/.gemini/antigravity-cli/title.sh",
    "enabled": true
  },
  "trustedWorkspaces": [
    "/home/user/workspace/project-a",
    "/home/user/blog/hippo0913.github.io"
  ]
}
```

Quelques champs faciles à manquer mais très pratiques à l'usage :

- **`statusLine` et `title`** : ces deux champs acceptent des scripts locaux. `agy` transmet à fréquence régulée (throttling) l'état en temps réel de la session au format JSON (`agent_state`, `tool_confirmation_pending`, `workspace`, `vcs.branch`, `conversation_title`, `subagents`, etc.) sur le `stdin` du script.
  - En ajoutant `"stack_with_default": true` à `statusLine`, vous conservez la barre officielle par défaut (mode actif, modèle, niveau d'effort) tout en empilant votre propre ligne personnalisée en dessous.
  - `title` permet de mettre à jour dynamiquement le titre de la fenêtre du terminal. J'utilise un script `title.sh` qui préfixe le titre par une pastille de couleur selon `agent_state` et `tool_confirmation_pending` (🟢 inactif / 🟣 tâche en cours / 🟡 en attente d'approbation / 🔴 erreur) : quand quatre ou cinq terminaux sont ouverts en parallèle, on repère immédiatement lequel attend une validation.
- **`trustedWorkspaces`** : dès que vous confirmez faire confiance à un répertoire pour la première fois, la CLI ajoute automatiquement son chemin à ce tableau afin d'éviter la boîte de dialogue à chaque lancement.
- **Surcharge ponctuelle avec `--settings`** : si vous voulez changer un paramètre pour une seule exécution sans toucher au fichier `settings.json` sur disque, passez simplement `--settings` :

```bash
# Passer temporairement en mode planification lecture seule, sans sauvegarder à la sortie
agy --settings '{"agentMode":"plan"}'

# Il est aussi possible de passer le chemin d'un fichier de configuration JSON séparé
agy --settings ./ci-agy-settings.json -p "Vérifier les modifications de la branche courante"
```

{% note warning %}
**Piège rencontré en conditions réelles** : lorsque `enableTerminalSandbox` vaut `true`, **n'utilisez pas de joker `**`** dans les règles `read_file(...)` de `permissions.deny` (par exemple `read_file(/home/user/.ssh/**)`). Lors de la validation des chemins à l'initialisation de la sandbox, `agy` échoue immédiatement avec l'erreur `sandbox configuration error: deny ...: globs not supported.`, ce qui empêche toute commande de démarrer dans la sandbox. Pour bloquer tout un répertoire sensible, indiquez simplement le chemin exact du répertoire : `read_file(/home/user/.ssh)`.
{% endnote %}

---

## 2. Démarrage, reprise de session et contexte multi-dépôts

Au quotidien, les options de lancement les plus utiles dans le terminal se résument à ces quelques commandes :

| Commande | Effet | Quand l'utiliser |
| :--- | :--- | :--- |
| `agy` | Ouvre une nouvelle session dans le répertoire courant | Démarrer une nouvelle tâche indépendante |
| `agy -c` | Reprend la dernière session du répertoire courant (`--continue`) | Reprendre après avoir fermé le terminal ou continuer le travail de la veille |
| `agy -r <id>` | Restaure une session par son ID (`--resume` / `--conversation`) | Revenir sur un fil plus ancien ou prolonger une session lancée avec `-p` |
| `agy -i "tâche"` | Démarre avec une consigne initiale tout en restant dans la TUI interactive (`--prompt-interactive`) | À glisser dans un alias Shell pour ouvrir la session et lancer la tâche en une commande |
| `agy --add-dir <path>` | Monte un répertoire supplémentaire dans l'espace de travail courant (répétable) | Frontend et backend dans des dépôts séparés, ou dépendance vers un dossier voisin `shared-proto` |
| `agy conversations list` | Liste l'historique local des sessions et l'espace disque occupé | Retrouver un ID de session ou faire le ménage avec `clean` |

Un détail important à intégrer dans vos habitudes : l'historique des sessions d'`agy` est **isolé selon le répertoire de travail au lancement**. Si vous avez l'habitude de travailler depuis la racine du dépôt Git, lancez toujours la CLI depuis cette racine ; si vous lancez `agy` tantôt à la racine, tantôt après un `cd backend/` suivi de `agy -c`, vous reprendrez deux fils de conversation totalement distincts.

---

## 3. Bien combiner `--mode` et `--effort`

Beaucoup d'utilisateurs ne touchent jamais au mode ni au niveau de raisonnement après l'installation : ils se retrouvent à attendre trente secondes de réflexion pour modifier une ligne de configuration, ou au contraire à laisser l'agent retoucher une douzaine de fichiers lors d'un refactoring transverse sans avoir validé de plan au préalable.

Commencez par bien distinguer le rôle de chacun de ces deux réglages :

- **`--mode` (permissions et rythme d'exécution)** : contrôle si l'agent doit s'arrêter pour demander votre accord avant d'éditer un fichier ou d'exécuter une commande. Dans la TUI, appuyez à tout moment sur **`Shift + Tab`** pour basculer d'un mode à l'autre sans redémarrer.
- **`--effort` (profondeur de réflexion)** : contrôle le budget de raisonnement alloué au modèle à chaque tour, sur cinq niveaux : `low`, `medium`, `high`, `xhigh` et `max` (les niveaux disponibles varient selon le modèle ; lancez `agy models` pour lister les modèles et niveaux accessibles sur votre compte). En cours de session, tapez `/effort medium` ou `/effort high` pour ajuster à la volée.

En suivant l'arbre de décision ci-dessous, vous tomberez presque toujours sur la bonne combinaison :

{% mermaid %}
flowchart TD
    T["Nouvelle tâche de développement"] --> Q1{"Plus de 3 fichiers touchés<br/>ou besoin encore flou ?"}
    Q1 -- "Oui" --> P["--mode plan + --effort high/xhigh<br/>Lire le code, proposer un plan, valider avant d'exécuter"]
    Q1 -- "Non" --> Q2{"Débogage complexe<br/>ou chaîne technique à élucider ?"}
    Q2 -- "Oui" --> D["--mode auto + --effort high<br/>Reproduire et isoler en sandbox automatiquement"]
    Q2 -- "Non" --> Q3{"Laisser éditer les fichiers<br/>mais valider chaque commande ?"}
    Q3 -- "Oui" --> E["--mode accept-edits + --effort low/medium<br/>Écriture auto, approbation commande par commande"]
    Q3 -- "Non" --> F["--mode auto + --effort low/medium<br/>Petite tâche exécutée et testée en sandbox"]
{% endmermaid %}

Voici le tableau comparatif précis des quatre modes :

| Mode | Modification / création de fichiers | Exécution de commandes terminal | Cas d'usage |
| :--- | :--- | :--- | :--- |
| Par défaut (vide) | Affiche un diff à approuver | Règles de permissions + sandbox | Prise en main, ou intervention sur du code critique |
| `accept-edits` | Autorisée automatiquement | Soumise aux règles de permissions | Confiance sur l'édition de code, mais contrôle strict sur les scripts |
| `auto` | Autorisée automatiquement | Automatique en sandbox, confirmation hors sandbox | **Usage principal au quotidien**, idéal pour boucler sur les tests unitaires |
| `plan` | Modification directe du code métier interdite | Exploration en lecture seule, rédaction d'un plan d'abord | Changements majeurs, refactoring multi-modules, vieux dépôt mal connu |

À l'usage, le rythme le plus fluide consiste à fixer `"agentMode": "auto"` par défaut dans `settings.json`. Dès qu'une modification prend de l'ampleur, un appui sur `Shift + Tab` (ou la commande `/plan`) suffit pour basculer en `plan`, puis on revient en `auto` une fois le plan validé pour laisser l'agent appliquer les changements et lancer les tests unitaires.

---

## 4. Dans la TUI : `@`, `!`, commandes slash et raccourcis clavier

### 1. `@` et `!` : bien plus efficaces que deux cents mots d'explication

- **`@` (cibler précisément le contexte)** : saisir `@` ouvre une liste d'autocomplétion couvrant les fichiers, répertoires, sessions passées, règles et ressources MCP connectées.
  - Plutôt que d'écrire « regarde pourquoi les tableaux du blog passent à la ligne », tapez directement `@source/css/table-polish.css Pourquoi la première colonne du tableau passe-t-elle à la ligne ?`. Pointer le bon fichier économise plusieurs tours de recherche, accélère la réponse, réduit la consommation de tokens et évite que l'agent ne se trompe d'emplacement.
- **`!` (lancer une commande locale sans quitter la fenêtre)** : préfixer une ligne par `!` exécute la commande Shell directement sur votre poste, par exemple `!git status`, `!git diff --stat` ou `!yarn build`. La sortie s'affiche dans le fil courant sans avoir à changer de panneau `tmux` pour vérifier l'état de la branche.

### 2. Les commandes slash réellement utilisées chaque jour

Saisir `/` affiche la liste complète d'autocomplétion ; vous pouvez aussi lancer `/help` (raccourci `?`) pour consulter toutes les commandes disponibles dans votre version. Voici celles qui reviennent le plus souvent au quotidien :

| Commande | Alias | Problème résolu |
| :--- | :--- | :--- |
| `/plan [tâche]` | — | Explorer le code, aligner les contraintes et produire un plan vérifiable avant de toucher au code |
| `/diff` | — | Ouvrir une vue diff interactive pour inspecter les modifications tour par tour ou l'ensemble des changements non commités |
| `/compact [instructions]` | — | Compresser une longue conversation en un point de reprise résumé pour libérer la fenêtre de contexte |
| `/rewind` | `/undo` | Revenir à un tour précédent si l'échange dévie, sans devoir tout réexpliquer |
| `/fork` | `/branch` | Cloner une nouvelle session à partir du point courant pour tester sans risque une seconde piste d'implémentation |
| `/resume` | `/switch` | Ouvrir le sélecteur de sessions historiques pour basculer rapidement entre les conversations du dépôt courant |
| `/context` | — | Visualiser la répartition de consommation de tokens dans le contexte et décider s'il faut compresser |
| `/model` | — | Changer de modèle (prend aussi en charge `/model <nom-du-modèle> <instruction>` pour basculer le temps d'un seul tour) |
| `/effort [niveau]` | — | Consulter ou ajuster temporairement la profondeur de raisonnement |
| `/config` | `/settings` | Ouvrir le panneau de configuration interactif pour modifier `settings.json` |
| `/clear` | `/new` | Vider le contexte actuel et démarrer sur place une nouvelle conversation |

Deux habitudes très utiles sur les sessions longues :
1. **Préciser quoi conserver lors d'un `/compact`** : évitez de lancer un `/compact` nu ; ajoutez une consigne ciblée, par exemple `/compact conserve la convention de schéma d'API et les deux tests unitaires en échec`, afin de ne perdre aucune contrainte critique lors de la synthèse.
2. **Utiliser `/fork` avant un gros virage** : si deux approches s'opposent en plein refactoring, créez une branche avec `/fork` pour prototyper l'option B. Si elle ne convient pas, revenez dans la session d'origine avec un contexte parfaitement propre.

### 3. Raccourcis clavier et fichier `keybindings.json` personnalisé

Les six raccourcis par défaut suivants suffisent largement au quotidien :

| Raccourci | Action |
| :--- | :--- |
| `Shift + Tab` | Faire défiler le mode d'exécution (`default` → `accept-edits` → `auto` → `plan`) |
| `Esc` | Interrompre la sortie en streaming ou fermer le panneau / la fenêtre modale en cours |
| `Esc` × 2 | Effacer rapidement le texte saisi dans le champ d'entrée (hors streaming) |
| `Ctrl + G` | Ouvrir l'éditeur externe `$EDITOR` (Vim / VS Code) pour rédiger un long prompt multiligne |
| `Ctrl + L` | Nettoyer et rafraîchir l'affichage du terminal |
| `Ctrl + D` × 2 | Quitter `agy` (lorsque la zone de saisie est vide, équivalent à `/exit`) |

Pour personnaliser les raccourcis, créez le fichier `~/.gemini/antigravity-cli/keybindings.json` (il suffit de le supprimer pour restaurer les réglages par défaut) :

```json
{
  "cli.clear_screen": ["ctrl+l"],
  "prompt.insert_newline": ["shift+enter", "ctrl+j"],
  "edit.open_editor": ["ctrl+g"]
}
```

Notez que trois touches protégées ne peuvent être ni désactivées ni réaffectées : `cli.exit` (`Ctrl + D`), `cli.escape` (`Esc` / `Ctrl + C`) et `cli.enter` (`Enter`), afin d'éviter qu'une erreur de configuration ne vous enferme dans la TUI.

---

## 5. Mode headless (`-p`) : intégrer `agy` dans vos scripts et votre CI

Au-delà de la TUI interactive, l'option `-p` (`--print` / `--prompt`) permet d'utiliser `agy` comme une commande Unix classique dans un pipe, un Git Hook ou un pipeline CI.

La séparation des flux de sortie est particulièrement soignée : **la réponse finale est écrite sur `stdout`, tandis que la progression, les avertissements et les journaux de diagnostic passent par `stderr`**. Vous pouvez donc envoyer `stdout` directement vers `jq` ou le rediriger dans un fichier sans risquer d'y retrouver des barres de progression.

> Le mode headless réutilise les identifiants enregistrés en local. Avant d'exécuter un script sur une nouvelle machine ou dans un conteneur, effectuez une première authentification interactive ou configurez `GEMINI_API_KEY`.

### 1. Choisir entre les trois valeurs de `--output-format`

| Format | Contenu sur `stdout` | Usage typique |
| :--- | :--- | :--- |
| `text` (par défaut) | Réponse en texte brut | Résumé de commit, commentaire de PR, affectation simple à une variable Shell |
| `json` | Un unique objet JSON complet imprimé en fin d'exécution | Extraction de champs via `jq` dans un script aval, suivi des tokens et de la durée |
| `stream-json` | Flux d'événements NDJSON ligne par ligne | Supervision en temps réel des appels d'outils et de l'avancement, ou pilotage programmatique multi-tours avec `--input-format stream-json` |

### 2. Test en conditions réelles : `--output-format json` + `--json-schema`

Dans un script d'automatisation, le principal risque est que le modèle soit « trop bavard » : même lorsqu'on lui demande uniquement du JSON, il lui arrive souvent d'envelopper la réponse dans un bloc Markdown ou d'ajouter « Voici le résultat : ». L'option `--json-schema` permet de verrouiller strictement la structure de sortie. Voici une sortie réelle obtenue en local avec `agy v1.5.19` :

![Sortie réelle du mode headless de la CLI agy avec JSON Schema](/img/antigravity/02-agy-print-json-demo.webp)

Deux champs de la réponse sont particulièrement précieux :
1. **`structured_output`** : dès que `--json-schema` est fourni, l'objet pur validé est exposé directement sous `.structured_output`. Le script aval extrait les valeurs avec `jq -r '.structured_output.xxx'`, sans aucun nettoyage par expression régulière sur `.response`.
2. **`conversation_id`** : même en mode headless, la session est enregistrée sur disque. Si un script de revue en CI signale un résultat étonnant, copiez le `conversation_id` depuis les logs et lancez `agy -r <conversation_id>` en local pour reprendre exactement ce contexte et creuser l'analyse.

### 3. Trois paramètres de sécurité indispensables en CI

```bash
# Exemple : vérifier automatiquement les modifications de la branche courante en CI et produire un rapport de risques structuré
git diff origin/main...HEAD | agy -p "Examiner les modifications de code reçues sur stdin et lister les bugs potentiels ainsi que les risques de régression" \
  --model gemini-3.8-flash-medium \
  --output-format json \
  --json-schema ./scripts/review-schema.json \
  --print-timeout 90s \
  --disable-slash-commands \
  > review-report.json
```

Je recommande d'intégrer systématiquement ces trois options dans vos modèles de scripts :
- **`--print-timeout 90s`** : la valeur par défaut est `0s` (attente illimitée). Sans timeout en CI, une coupure réseau ou une boucle du modèle peut consommer tout le quota d'exécution du runner.
- **`--disable-slash-commands`** : empêche qu'une ligne commençant par `/xxx` dans un diff, un journal ou une description de PR ne soit interprétée par erreur comme une commande slash ou un Skill.
- **`--model` avec un modèle léger explicite** : pour les traitements par lots et les vérifications CI, privilégier Flash ou un niveau d'effort bas garde la latence et les coûts sous contrôle.

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article précédent : [Prendre en main Google Antigravity (AGY) : quatre points d'entrée, structure des répertoires et mécanismes clés](/fr/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)
- Article suivant : [Choix des modèles, Thinking Levels et gestion des tokens de contexte](/fr/2026/11/28/antigravity/03-models-thinking-and-context-budget/)
