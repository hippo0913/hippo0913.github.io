---
title: "Sidecars et tâches planifiées : /schedule, /automation et sidecar.json"
date: 2026-11-28 19:20:00
updated: 2026-11-28 19:20:00
tags:
  - Antigravity
  - Gemini
  - Hooks et automatisation
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 11
description: "Décryptage de la planification en session dans Google Antigravity (/schedule), de l'automatisation persistante en arrière-plan (/automation et sidecar.json), des fuseaux horaires CRON_TZ et de la pré-autorisation minimale via agent_permissions, pour éviter les refus automatiques en mode autonome."
cover: /img/antigravity/11-sidecars-automation-cover.webp
---

Lorsque vous utilisez Antigravity au quotidien pour des tâches d'ingénierie, vous finissez inévitablement par rencontrer deux types de besoins liés au temps :

1. Vous venez de lancer un long build CI dans la session en cours, ou de déléguer une sous-tâche en arrière-plan, et vous voulez que l'Agent vérifie l'avancement toutes les 5 minutes, ou qu'il vous relance s'il n'a toujours aucun retour au bout de 3 minutes ;
2. Vous voulez que l'Agent se réveille tout seul chaque jour ouvré à 9 h, passe en revue les PR GitHub en échec CI ainsi que l'état de votre blog, et rédige un rapport quotidien dans un répertoire local — alors même qu'aucune fenêtre de conversation n'est ouverte dans votre terminal.

Les débutants confondent très facilement ces deux usages : soit ils écrivent une boucle `sleep 60` dans Bash qui monopolise inutilement le canal de commandes, soit ils tapent `/schedule` dans la session courante en pensant que la tâche s'exécutera automatiquement le lendemain matin à 9 h — alors qu'elle disparaît dès qu'ils ferment le terminal le soir.

En réalité, Antigravity sépare strictement la planification en deux mécanismes distincts : `/schedule`, rattaché à la session courante (basé sur l'outil `schedule`), et `/automation`, persisté et géré en arrière-plan (basé sur `sidecar.json`). Ce n'est qu'en comprenant clairement leurs frontières — puis en ajoutant la pré-autorisation indispensable `agent_permissions` pour le mode autonome — que vos tâches planifiées tourneront de manière vraiment fiable.

<!-- more -->

![Comparatif architectural entre /schedule en session et les Sidecars persistants /automation dans Antigravity](/img/antigravity/11-sidecars-schedule-map.webp)

---

## 1. Distinguer clairement les deux modes de planification : `/schedule` vs `/automation`

Bien que ces deux mécanismes reposent sur la notion de planification (`schedule`), leur support d'exécution, leur cycle de vie et leurs cas d'usage n'ont rien à voir. Le tableau ci-dessous permet de choisir immédiatement le bon outil :

| Critère | `/schedule` (planification en session) | `/automation` (Sidecar persistant) |
| :--- | :--- | :--- |
| Support sous-jacent | Tâche d'arrière-plan `schedule` dans la session courante | Processus Sidecar de type `"builtin": "schedule"` |
| Configuration persistante | Aucun fichier sur disque, créé dynamiquement dans la session | `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json` |
| Cycle de vie | Lié à la session et au processus courants : s'arrête à la fermeture ou au redémarrage | Géré en tâche résidente d'arrière-plan, indépendant de toute fenêtre de terminal ouverte |
| Déclenchement et contexte | Injecte un prompt haute priorité dans la session courante en conservant tout son contexte | Exécute `agentapi new-conversation -- <prompt>`, en ouvrant à chaque fois une session vierge sans mémoire |
| Modèle de permissions | Hérite des validations interactives de la session en cours | Mode autonome (sans surveillance) : n'hérite que des permissions globales et prédéfinies ; toute autre opération non autorisée est automatiquement refusée |
| Usages typiques | Attendre une CI, surveiller un Subagent ou une tâche de fond, polling court (remplace `shell sleep`) | Synthèse d'e-mails quotidienne, audit de PR chaque jour ouvré à 9 h, génération de tâches hebdomadaires |

### 1. `/schedule` : réveil asynchrone et outil de polling de la session courante

`/schedule` correspond à l'outil intégré `schedule`, conçu spécialement pour l'attente et les vérifications périodiques au sein d'une session, afin de remplacer définitivement les commandes `sleep` dans le terminal. Il propose deux modes mutuellement exclusifs :

- **Minuteur ponctuel (`DurationSeconds`)** : démarre un compte à rebours en arrière-plan pour le nombre de secondes défini et rend immédiatement la main. Son véritable atout est le paramètre `TimerCondition` — `never` par défaut (attend systématiquement l'échéance), mais configurable à `any` (annule le minuteur et réveille l'Agent dès réception de n'importe quel message) ou à un `sender ID` précis (dès que le Subagent ou la tâche de fond ciblé rend son résultat, le minuteur est immédiatement annulé sans attendre la fin du délai).
- **Déclenchement périodique par Cron à 5 champs (`CronExpression`)** : accepte les expressions standard comme `*/5 * * * *`, accompagnées de trois contrôles fins :
  - `MaxIterations` : plafonne le nombre maximal de déclenchements pour éviter le spam en cas d'oubli ; sans limite si omis ;
  - `ExactTiming` : vaut `false` par défaut afin que le système introduise une légère gigue aléatoire et évite les pics synchronisés à l'heure pile ; ne passez à `true` que lorsque vous exigez un déclenchement à l'heure exacte ;
  - `IsDaemon` : disponible uniquement en mode Cron ; par défaut la tâche s'arrête automatiquement lorsque la tâche principale se termine, et ne continue à tourner comme tâche de garde indépendante que si la valeur est `true`.

Toutes les tâches `/schedule` actives sont administrées via l'outil `manage_task` : `list` pour inspecter la liste et `kill` pour en interrompre une à tout moment.

### 2. `/automation` : les tâches de fond persistantes hors terminal

Dès qu'une tâche doit survivre d'un jour à l'autre, résister aux redémarrages ou s'exécuter sans surveillance, il faut passer par `/automation`. La commande écrit une configuration déclarative sur disque dans `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json` et délègue l'ordonnancement au gestionnaire de Sidecars d'arrière-plan d'Antigravity.

À chaque échéance Cron, le gestionnaire invoque `agentapi new-conversation -- <prompt>` avec vos paramètres, démarrant une nouvelle session isolée et propre pour accomplir la mission.

### 3. L'écosystème élargi des Sidecars : bien plus que du Cron

Dans Antigravity, l'automatisation planifiée n'est qu'une forme spécialisée de l'architecture Sidecars. En ouvrant votre répertoire local `~/.gemini/config/`, vous constaterez que `sidecars/` existe déjà par défaut et peut héberger trois familles de services compagnons :

1. **Planificateur intégré (`"builtin": "schedule"`)** : créé de façon guidée via `/automation`, systématiquement associé à `"restart_policy": "always"` ;
2. **Commande d'arrière-plan personnalisée (`"command"` Sidecar)** : exécute votre propre script démon résident ou un utilitaire ponctuel en arrière-plan. Un démon résident utilise également `"restart_policy": "always"`, tandis qu'une tâche ponctuelle utilise `"on-failure"` ou `"never"` ;
3. **Panneau latéral UI et services compagnons de Plugins** : comme nous l'avons vu dans l'article `#09` consacré à la validation des Plugins, le résumé de `agy plugin validate` inclut explicitement un compteur `sidecars` ; un Plugin peut ainsi empaqueter son propre proxy local ou service compagnon et le démarrer ou l'arrêter en même temps que le Plugin.

{% note info %}
Le Skill officiel `automation` a un périmètre strict : `/automation` sert uniquement à créer des automatisations planifiées par Cron. Ne l'utilisez ni pour générer des démons génériques `"command"`, ni pour des Sidecars de barre latérale UI, ni pour remplacer un minuteur court au sein d'une session.
{% endnote %}

---

## 2. Spécification de `sidecar.json` et 5 règles strictes à respecter

En inspectant `~/.gemini/config/sidecars/` sur votre machine, vous verrez que le répertoire est déjà en place : chaque automatisation occupe un sous-répertoire dédié nommé en `kebab-case` (par exemple `daily-pr-check`) contenant un fichier `sidecar.json` :

```text
~/.gemini/config/sidecars/
└── daily-pr-check/
    └── sidecar.json
```

![Aide-mémoire sur la structure standard de sidecar.json, le fuseau CRON_TZ et les permissions minimales access_grants](/img/antigravity/11-sidecar-json-demo.webp)

Voici un modèle standard directement exploitable comme référence :

```json
{
  "builtin": "schedule",
  "args": [
    "CRON_TZ=Asia/Shanghai 0 9 * * 1-5",
    "agentapi",
    "new-conversation",
    "--",
    "Check open pull requests in /home/user/work/app using gh CLI. List any PR with failing CI checks or unresolved review comments, and save a Markdown digest to /home/user/digests/pr-daily.md."
  ],
  "restart_policy": "always",
  "display_name": "Daily PR Status Check",
  "description": "Every weekday at 9:00 AM (Asia/Shanghai), checks open pull requests and writes a summary of failing checks or review comments.",
  "agent_permissions": {
    "workspace_uris": [
      "file:///home/user/work/app"
    ],
    "access_grants": [
      "command(gh pr list)",
      "command(gh pr view)",
      "write_file(/home/user/digests)"
    ]
  }
}
```

Lors de la rédaction de ce fichier, 5 règles impératives doivent être respectées — en enfreindre une seule provoque une panne silencieuse ou un comportement inattendu :

1. **Tous les champs de premier niveau et imbriqués doivent être en `snake_case`**
   Cela inclut `restart_policy`, `display_name`, `agent_permissions`, `access_grants` et `workspace_uris`. Si vous venez tout juste d'écrire le `plugin.json` de l'article `#09` et que vous tapez par réflexe `displayName` en `camelCase`, le champ ne sera tout simplement pas reconnu.
2. **Le premier élément `args[0]` doit être une chaîne Cron complète à 5 champs préfixée par `CRON_TZ`**
   Avec `"builtin": "schedule"`, `args[0]` contient obligatoirement l'expression de planification : il ne faut jamais l'omettre ni placer l'exécutable en position 0. Le fuseau horaire doit utiliser un identifiant IANA standard (par exemple `CRON_TZ=Asia/Shanghai`, `CRON_TZ=America/New_York`) ; les abréviations comme `PST` ou `CST` ainsi que les décalages numériques comme `+08:00` sont interdits. Si une expression Cron personnalisée comporte déjà un préfixe `CRON_TZ=` ou `TZ=`, conservez-le tel quel sans le dupliquer.
3. **Le séparateur `--` est obligatoire avant le prompt, et tout script local doit utiliser un chemin absolu pérenne**
   Dans la séquence `"agentapi"`, `"new-conversation"`, `"--"`, `"<prompt>"` du tableau `args`, `"--"` isole proprement les options CLI du texte du prompt et empêche qu'un prompt débutant par un tiret soit interprété comme un flag. Si la tâche invoque un script local, son chemin doit pointer vers un répertoire absolu durable : n'enregistrez jamais de `sidecar.json`, de script ni de lien symbolique sous `~/.gemini/config/` pointant vers `/tmp` ou vers un espace de travail temporaire susceptible d'être purgé.
4. **La politique `restart_policy` n'accepte que des littéraux en minuscules**
   Pour `"builtin": "schedule"` et les démons permanents, indiquez obligatoirement `"always"` ; `"on-failure"` et `"never"` sont réservés aux Sidecars `"command"` ponctuels. N'écrivez surtout pas le nom d'énumération Protobuf `"SIDECAR_RESTART_POLICY_ALWAYS"`, ni `"unless-stopped"` par habitude Docker.
5. **Le prompt doit être 100 % autonome**
   Chaque déclenchement ouvre une nouvelle session vierge, sans aucun historique des exécutions précédentes. Le prompt doit donc préciser d'emblée les sources de données, les outils à appeler, les critères de filtrage, le format de sortie et le chemin d'écriture.

{% note warning %}
Prenez garde à une divergence de convention entre fichiers de configuration : dans `plugin.json`, le nom d'affichage s'écrit `displayName` (`camelCase`), alors que `sidecar.json` impose intégralement le `snake_case` avec `display_name`. C'est l'erreur de copier-coller la plus fréquente lors d'une création manuelle.
{% endnote %}

---

## 3. Le plus gros piège du mode autonome : pré-autorisation `agent_permissions` et « tester avant d'activer »

Beaucoup d'utilisateurs rédigent leur premier `sidecar.json`, activent l'interrupteur dans le tableau de bord et s'attendent à trouver leur rapport le lendemain matin — pour finalement découvrir dans le journal de la nouvelle session que tous les appels d'outils ont été rejetés.

Le problème ne vient pas du Cron, mais du modèle de permissions en exécution autonome. Lorsqu'une tâche planifiée se lance en arrière-plan, aucun humain n'est devant l'écran pour cliquer sur « Autoriser ». La session d'exécution **n'hérite que des permissions globales et des pré-autorisations déclarées ; toutes les autres commandes, lectures/écritures de fichiers, requêtes réseau et appels MCP non approuvés à l'avance sont immédiatement refusés automatiquement** (*auto-denied*).

C'est précisément pour cela que le workflow officiel de `/automation` est structuré en 5 étapes, afin d'intégrer un essai réel de collecte des dépendances avant toute activation :

{% mermaid %}
flowchart TD
    T1["Tours 1-2 : Définir la fréquence, l'horaire précis et le fuseau IANA"] --> T3["Tour 3 : Rédiger un prompt de tâche 100 % autonome"]
    T3 --> T4["Tour 4 : Générer sidecars/sidecar-id/sidecar.json"]
    T4 --> SAFE{"Ligne rouge : l'Agent ne doit jamais activer lui-même"}
    SAFE -->|"Affiche display_name et sidecar://dashboard"| T5["Tour 5 : Exécuter un Test Run dans la session courante"]
    T5 --> CHECK["Vérifier commandes / fichiers / URL / MCP en conditions réelles"]
    CHECK --> GRANT["Inscrire le minimum de dépendances réelles dans agent_permissions"]
    GRANT --> ENABLE["L'utilisateur vérifie et active manuellement dans l'Automations Dashboard"]
    ENABLE --> CRON["À l'heure CRON_TZ, déclenche agentapi new-conversation"]
    CRON --> RUN["Exécution autonome : seule la liste blanche passe, le reste est refusé"]
{% endmermaid %}

Suivre ces 5 étapes de bout en bout est la méthode la plus sûre et la plus sereine :

1. **Tour 1 · Choisir la fréquence** : sélectionner `Hourly`, `Daily`, `Weekly` ou `Custom cron schedule` ;
2. **Tour 2 · Fixer l'horaire et le fuseau horaire** : préciser l'heure et le jour ; si vous ne mentionnez pas de fuseau, l'Agent détecte prioritairement celui de la machine hôte et le convertit en identifiant IANA standard ;
3. **Tour 3 · Peaufiner un prompt autonome** : détailler d'un seul bloc les sources cibles, les règles d'évaluation et le format de sortie attendu ;
4. **Tour 4 · Écrire la configuration sans l'activer** : créer `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json`. Une ligne rouge de sécurité absolue s'applique ici : **l'Agent a strictement l'interdiction d'activer une automatisation par lui-même** — il ne doit jamais modifier `user_config.json` pour y écrire `"enabled": true`, ni invoquer de commande ou de RPC pour démarrer le Sidecar en coulisses. Il se contente de vous présenter le `display_name` exact ainsi que le lien d'accès `[Open Automations Dashboard](sidecar://dashboard)`, afin que vous basculiez l'interrupteur manuellement après relecture ;
5. **Tour 5 · Lancer immédiatement un Test Run** : exécuter le prompt une première fois dans la session interactive courante. Cette répétition générale offre trois bénéfices directs : toute CLI manquante ou session expirée est repérée sur-le-champ ; chaque commande, répertoire, domaine et outil MCP réellement utilisé peut être recopié fidèlement dans `agent_permissions` ; enfin, si le test révèle des options CLI ou un chemin de Skill plus fiable, vous pouvez réinjecter l'amélioration dans le prompt de `args` pour renforcer la stabilité.

### Aide-mémoire de la syntaxe fine d'`agent_permissions`

Une fois le Test Run concluant, consignez uniquement les permissions réellement nécessaires dans `agent_permissions` à l'aide de la syntaxe minimale suivante :

| Champ / Syntaxe d'autorisation | Exemple minimal valide | Portée et exigences de rédaction |
| :--- | :--- | :--- |
| `workspace_uris` | `["file:///home/user/work/app"]` | Accorde l'accès en lecture/écriture à un espace de travail pérenne, impérativement sous forme d'URI absolue `file://` |
| `command(<prefix>)` | `command(gh pr list)` | Autorise uniquement un binaire et un préfixe de sous-commande vérifiés sur la machine, sans ouvrir toute une chaîne d'outils |
| `read_file(<path>)` / `write_file(<path>)` | `read_file(/home/user/notes)` | Cible précisément le fichier ou répertoire absolu concerné, en restreignant l'écriture au seul répertoire de sortie |
| `mcp(<server>/<tool>)` | `mcp(github/list_issues)` | Limité aux serveurs MCP et noms d'outils effectivement présents dans l'environnement courant |
| `read_url(<domain>)` / `execute_url(<domain>)` | `read_url(github.com)` | Autorise par domaine cible les requêtes de consultation en lecture seule ou d'exécution |

{% note danger %}
Deux lignes rouges absolues régissent `agent_permissions`. Premièrement, les jokers larges sont strictement proscrits — notamment `command(*)`, `read_file(*)`, `read_file(/)`, `write_file(*)`, `write_file(/)`, `mcp(*)`, `read_url(*)`, ainsi que toute syntaxe fictive du type `allow(*)`. Deuxièmement, n'inventez jamais de serveur MCP ou de préfixe de commande qui n'est ni installé ni configuré sur la machine : basez-vous uniquement sur les outils validés lors du test.
{% endnote %}

---

## 4. Comparaison sur deux scénarios concrets

Appliquons ces principes à deux situations quotidiennes typiques pour ressentir concrètement la complémentarité entre `/schedule` et `sidecar.json`.

### Scénario A : attendre un build CI ou une sous-tâche d'arrière-plan (avec `/schedule`)

Supposez que vous veniez de pousser une branche qui déclenche GitHub Actions, ou que vous ayez lancé un Subagent pour exécuter une suite complète de tests de régression. Surtout, ne laissez pas le modèle exécuter `sleep 180` dans le terminal.

**Approche 1 : réveil événementiel + garde-fou par compte à rebours**
Configurez un minuteur ponctuel de 180 secondes avec `schedule`, en faisant pointer `TimerCondition` sur l'identifiant d'expéditeur de la tâche d'arrière-plan ou du Subagent (ou sur `any`) :

```json
{
  "DurationSeconds": 180,
  "TimerCondition": "<background-task-or-subagent-id>",
  "Prompt": "La tâche de régression backend n'a pas répondu depuis plus de 3 minutes ; vérifiez ses derniers logs et signalez-moi le point de blocage."
}
```

Si la tâche se termine en 45 secondes, le message de complétion annule automatiquement le minuteur de 180 secondes et réveille l'Agent immédiatement ; le rappel à 180 secondes ne se déclenche que si la tâche reste réellement bloquée au-delà du délai.

**Approche 2 : polling périodique borné sur un build externe**
Si vous attendez une CI externe qui n'émet aucun message interne capable d'annuler le minuteur, passez à un polling Cron plafonné :

```json
{
  "CronExpression": "*/5 * * * *",
  "MaxIterations": 6,
  "ExactTiming": false,
  "IsDaemon": false,
  "Prompt": "Vérifier le dernier statut GitHub Actions de la branche courante : s'il a réussi ou échoué, rapporter la conclusion et annuler ce polling avec manage_task ; s'il est encore en cours, attendre la prochaine vérification."
}
```

La vérification s'arrête automatiquement après 6 itérations (30 minutes), intègre par défaut une gigue aléatoire pour éviter les pics à la minute ronde, et s'interrompt aussitôt via `manage_task` (`kill`) dès que le résultat tombe.

### Scénario B : audit automatique des PR et des liens morts du blog chaque jour ouvré à 9 h (avec `sidecar.json`)

Pour une routine quotidienne récurrente qui doit tourner même terminal fermé, placez la configuration dans `~/.gemini/config/sidecars/weekday-pr-blog-digest/sidecar.json` :

```json
{
  "builtin": "schedule",
  "args": [
    "CRON_TZ=Asia/Shanghai 0 9 * * 1-5",
    "agentapi",
    "new-conversation",
    "--",
    "Run two morning checks: (1) Use gh CLI in /home/user/work/app to list open pull requests with failing CI checks or pending review comments; (2) Check recent Markdown posts under /home/user/hippo/blog/hippo0913.github.io/source/_posts for broken external links or missing cover paths. Write a concise Chinese Markdown report named YYYY-MM-DD-morning-digest.md to /home/user/digests/."
  ],
  "restart_policy": "always",
  "display_name": "Weekday PR & Blog Morning Digest",
  "description": "Every weekday at 9:00 AM (Asia/Shanghai), inspects failing PRs and recent blog post links, then writes a daily Markdown report.",
  "agent_permissions": {
    "workspace_uris": [
      "file:///home/user/work/app"
    ],
    "access_grants": [
      "command(gh pr list)",
      "command(gh pr view)",
      "read_file(/home/user/hippo/blog/hippo0913.github.io/source/_posts)",
      "write_file(/home/user/digests)",
      "read_url(github.com)"
    ]
  }
}
```

Une fois le fichier écrit, effectuez d'abord un Test Run dans la session en cours : vérifiez que `gh auth status` est valide, que `/home/user/digests` est accessible en écriture et observez si d'autres sous-commandes sont sollicitées (par exemple, si `gh pr checks` s'avère nécessaire, ajoutez immédiatement `command(gh pr checks)`). Une fois validé, ouvrez `[Open Automations Dashboard](sidecar://dashboard)`, repérez `Weekday PR & Blog Morning Digest` et activez l'interrupteur manuellement.

---

## 5. Les 5 pièges les plus fréquents en pratique

1. **Oublier la liste blanche de permissions : ça marche en journée, tout est refusé la nuit**
   Lorsque vous testez en direct dans votre terminal, vous cliquez machinalement sur « Autoriser » à chaque demande de permission et vous pensez que le workflow est prêt. Mais en pleine nuit, quand la session autonome démarre sans personne devant l'écran, aucune fenêtre de confirmation n'apparaît : toute commande ou écriture de répertoire absente de `agent_permissions.access_grants` est aussitôt refusée (*auto-deny*). Prenez le réflexe de toujours exécuter le Test Run du Tour 5 avant d'activer un `/automation`.
2. **Omettre le préfixe de fuseau `CRON_TZ` : le rapport de 9 h part à 17 h**
   Sans préfixe de fuseau horaire, Cron retombe facilement en UTC, introduisant un décalage immédiat de plusieurs heures (8 heures pour l'heure de Pékin) ; autre erreur classique, écrire `CRON_TZ=+08:00` ou `CRON_TZ=CST`. Utilisez systématiquement un identifiant IANA complet comme `CRON_TZ=Asia/Shanghai`.
3. **Pointer un script ou un lien symbolique vers un répertoire temporaire, puis voir la tâche échouer en silence**
   Par facilité, on dépose un script de contrôle dans `/tmp` ou dans un clone temporaire de branche feature, ou l'on crée sous `~/.gemini/config/` un lien symbolique vers un espace de travail éphémère. Quelques jours plus tard, dès que le répertoire temporaire est nettoyé, le Sidecar ne retrouve plus son fichier et échoue net.
4. **Supposer une mémoire inter-jours dans le prompt en oubliant que chaque exécution repart de zéro**
   Écrire dans le prompt « en reprenant la liste d'hier, ne signale que les nouvelles anomalies d'aujourd'hui » sans indiquer où se trouve le rapport de la veille ni sa convention de nommage conduit droit à l'impasse. Chaque appel à `agentapi new-conversation` démarre sans contexte antérieur : si une comparaison historique est nécessaire, inscrivez explicitement dans le prompt le chemin absolu des fichiers précédents et les étapes de lecture.
5. **Faire du polling bloquant avec `sleep` dans le shell, au risque de bloquer le terminal et d'exploser le timeout**
   Pour patienter sur une tâche longue en session, ne demandez jamais à l'Agent d'appeler `run_command` avec `sleep 60`. Non seulement cela monopolise le canal d'exécution et risque de heurter le timeout, mais vous perdez aussi le réveil instantané si la sous-tâche se termine plus tôt : confiez plutôt l'attente à `/schedule` avec `TimerCondition` ou `CronExpression`, puis annulez proprement avec `manage_task` dès que c'est terminé.

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article précédent : [Orchestration multi-agents : Subagents, `/swarm` et Python Workflows](/fr/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)
- Article suivant : [Application de bureau Antigravity 2.0 et Remote Control](/fr/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)
