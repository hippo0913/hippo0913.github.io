---
title: "Lecture approfondie de la doc officielle : Claude Code sur le Web"
date: 2026-03-11 23:00:00
updated: 2026-03-31 23:00:00
tags:
  - Claude Code
  - MCP et intégration d'outils
categories: [Outils IA]
series: claude-code
series_index: 18
description: "Claude Code sur le Web vous permet de piloter le développement assisté par IA directement depuis votre navigateur : exécution asynchrone dans des VM cloud, corrections de bugs en parallèle, revue des modifications via la vue diff et bascule entre terminal et session web."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/fr/claude-code-on-the-web
---

> hippo : Pas envie d'ouvrir un terminal ? Envie de faire tourner Claude dans le cloud ou de mener plusieurs tâches en parallèle ? Claude Code sur le Web est la réponse — encore en aperçu de recherche, mais déjà redoutablement pratique.

---

## 1. De quoi s'agit-il ?

Claude Code sur le Web (`claude.ai/code`) vous permet de lancer des tâches de développement depuis votre navigateur ou votre téléphone, avec une exécution asynchrone dans des machines virtuelles cloud gérées par Anthropic. Inutile d'ouvrir un terminal ou d'installer quoi que ce soit en local : vos tâches continuent même de tourner si vous éteignez votre ordinateur.

La fonctionnalité est actuellement en **aperçu de recherche** et accessible aux abonnés Pro, Max, Team et Enterprise. Les applications mobiles Claude sur iOS et Android permettent également de démarrer des tâches et d'en suivre l'avancement.

**Cinq cas d'usage idéaux :**

| Scénario | Description |
|----------|-------------|
| **Questions sur le code** | Interroger l'architecture du dépôt ou le fonctionnement d'une fonctionnalité |
| **Corrections de bugs** | Tâches bien délimitées ne nécessitant pas d'ajustements incessants |
| **Travail en parallèle** | Traiter plusieurs corrections de bugs simultanément, chaque tâche s'exécutant de façon isolée |
| **Dépôts distants** | Travailler sur du code sans disposer d'un clone local |
| **Modifications backend** | Claude rédige d'abord les tests, puis écrit le code pour les faire passer |

<!-- more -->

---

## 2. Lecture approfondie du guide officiel

### 2.1 Prise en main rapide et fonctionnement

**Prise en main en 5 étapes** : ouvrez `claude.ai/code` → connectez votre compte GitHub → installez l'application Claude GitHub App sur votre dépôt → choisissez l'environnement par défaut → soumettez votre tâche de développement. Une fois l'exécution terminée, passez les changements en revue dans la vue diff, itérez par commentaires, puis créez une PR dès que le résultat vous convient.

Dès son lancement, chaque tâche suit un pipeline en 6 étapes : **clonage du dépôt** (dans une VM gérée par Anthropic) → **initialisation de l'environnement** (exécution du script de configuration) → **configuration réseau** (restriction d'accès selon vos réglages) → **exécution de la tâche** (Claude analyse le code, applique les modifications et lance les tests) → **notification de fin** → **push des résultats** (les changements sont poussés sur une branche).

La **vue diff** est l'un des points forts de la version web : dès que Claude modifie des fichiers, un indicateur de type `+12 -1` apparaît. Un clic suffit pour relire les changements fichier par fichier, laisser des commentaires et enchaîner plusieurs itérations, sans avoir à créer une draft PR ni à basculer sur GitHub.

### 2.2 Bascule entre session terminal et session web

C'est la fonctionnalité maîtresse de la version web. Le transfert de session est **unidirectionnel** : vous pouvez créer une nouvelle session web depuis le terminal avec `--remote` et rapatrier une session web dans votre terminal avec `/teleport`, mais il est impossible de pousser une session terminal existante vers le web.

**Du terminal vers le web (`--remote`) :**

```bash
# Démarrer une nouvelle session dans le cloud
claude --remote "Fix the authentication bug in src/auth/login.ts"
```

La tâche s'exécute de manière asynchrone dans le cloud pendant que vous continuez autre chose. Utilisez `/tasks` pour suivre sa progression.

**Exécuter plusieurs tâches en parallèle** — chaque commande crée une session web indépendante exécutée simultanément :

```bash
claude --remote "Fix the flaky test in auth.spec.ts"
claude --remote "Update the API documentation"
claude --remote "Refactor the logger to use structured output"
```

**Astuce avancée : planifier en local, exécuter à distance.**

```bash
# Étape 1 : entrer en mode Plan en local
claude --permission-mode plan
# Étape 2 : une fois satisfait, déléguer l'exécution au cloud
claude --remote "Execute the migration plan in docs/migration-plan.md"
```

**Du web vers le terminal (`/teleport`) :** une session web continue de tourner même ordinateur éteint ; lorsque vous souhaitez reprendre la main, rapatriez-la dans votre terminal. Quatre méthodes sont disponibles :

```bash
# Méthode 1 : dans Claude Code (sélection interactive)
/teleport    # ou raccourci /tp

# Méthode 2 : sélection interactive en ligne de commande
claude --teleport

# Méthode 3 : reprendre directement une session spécifique en ligne de commande
claude --teleport <session-id>

# Méthode 4 : appuyer sur t dans la liste /tasks pour téléporter
```

**Les quatre prérequis pour la téléportation :**

| Prérequis | Détail |
|-----------|--------|
| **État git propre** | Le répertoire de travail ne doit contenir aucune modification non commitée |
| **Bon dépôt** | La commande doit être lancée depuis le même dépôt (et non un fork) |
| **Branche disponible** | La branche de la session web doit déjà être poussée sur le dépôt distant |
| **Même compte** | Vous devez être authentifié avec le même compte `claude.ai` |

### 2.3 Environnement cloud et configuration réseau

**Outils préinstallés dans l'image par défaut :**

| Catégorie | Contenu |
|-----------|---------|
| **Langages** | Python 3.x, Node.js LTS, Ruby 3.1-3.3, Go, Rust, Java, PHP 8.4, C++ |
| **Gestionnaires de paquets** | pip/poetry, npm/yarn/pnpm/bun, gem/bundler, cargo, Maven/Gradle |
| **Bases de données** | PostgreSQL 16, Redis 7.0 |
| **Outils** | GCC, Clang, linters et frameworks de test courants |

Dans l'environnement cloud, la commande `check-tools` affiche la liste complète des outils préinstallés et des versions de langages disponibles.

**Trois niveaux d'accès réseau :**

| Niveau | Description |
|--------|-------------|
| **Restreint (par défaut)** | Autorise uniquement une liste blanche de domaines couvrant les principaux registres de paquets (npm, PyPI, RubyGems, crates.io, etc.), les plateformes cloud (AWS, GCP, Azure, etc.) et les registres de conteneurs (Docker, GHCR, etc.), soit plus de 200 domaines |
| **Sans Internet** | Désactive totalement l'accès réseau (tout en conservant la connexion à l'API Anthropic) |
| **Complet** | Autorise l'accès complet à Internet |

**Script de configuration vs SessionStart Hooks :**

Il s'agit des deux voies permettant de préparer l'environnement cloud, et leur différence est essentielle :

| | Script de configuration | SessionStart Hooks |
|---|-------------------------|-------------------|
| **Attaché à** | Configuration de l'environnement cloud | Fichier `.claude/settings.json` du dépôt |
| **Lieu de configuration** | Interface de l'environnement cloud | Dans le dépôt de code |
| **Moment d'exécution** | **Avant** le démarrage de Claude Code, uniquement pour une nouvelle session | **Après** le démarrage de Claude Code, à chaque session (y compris les reprises) |
| **Portée** | Environnement cloud uniquement | Se déclenche en local comme dans le cloud |

**Exemple de script de configuration** (exécuté avant le démarrage de Claude Code) :

```bash
#!/bin/bash
# Installer gh CLI — penser à ajouter || true pour les commandes non critiques
apt update && apt install -y gh
```

**Configuration d'un SessionStart Hook** (dans `.claude/settings.json`) :

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/scripts/install_pkgs.sh"
          }
        ]
      }
    ]
  }
}
```

Le script d'installation associé utilise `CLAUDE_CODE_REMOTE` pour distinguer l'exécution locale de l'exécution distante et vérifie si les dépendances sont déjà présentes :

```bash
#!/bin/bash
# scripts/install_pkgs.sh
if [ "$CLAUDE_CODE_REMOTE" != "true" ]; then exit 0; fi
if [ ! -d "node_modules" ]; then npm install; fi
if [ ! -d ".venv" ]; then pip install -r requirements.txt; fi
exit 0
```

**Persister des variables d'environnement (`CLAUDE_ENV_FILE`) :** en écrivant des lignes au format `KEY=value` dans `$CLAUDE_ENV_FILE` depuis un hook `SessionStart`, toutes les commandes Bash suivantes chargeront automatiquement ces variables.

**Quatre contraintes à garder en tête pour la gestion des dépendances :** 1) les Hooks se déclenchent aussi bien en local qu'à distance, filtrez donc avec `CLAUDE_CODE_REMOTE` ; 2) en mode « Sans Internet », les commandes d'installation échouent ; 3) le trafic sortant passe par un proxy de sécurité, et Bun constitue un cas connu d'incompatibilité ; 4) le hook s'exécute à chaque session (y compris lors d'une reprise), votre script doit donc vérifier que les dépendances ne sont pas déjà installées.

---

## 3. Retour d'expérience de hippo

> hippo : Voici les pièges rencontrés lors de mon utilisation réelle :

### 3.1 Limites de débit des tâches parallèles

`--remote` permet d'exécuter plusieurs tâches en parallèle, mais elles partagent toutes votre limite de débit. Ce n'est pas un « parallélisme illimité » : j'ai essayé de lancer 5 tâches simultanément, et les dernières se retrouvaient clairement en file d'attente. **Recommandation** : 2 à 3 tâches en parallèle constituent le bon équilibre.

### 3.2 Pièges rencontrés avec les scripts de configuration

Deux leçons essentielles :

**Premièrement**, **tout échec de commande dans le script de configuration empêche la session entière de démarrer**. Ajoutez impérativement `|| true` sur les commandes non critiques :

```bash
#!/bin/bash
apt update
apt install -y gh || true        # Continuer même si l'installation échoue
npm install                       # Commande critique, sans || true
```

**Deuxièmement**, la variable `CLAUDE_CODE_REMOTE` est cruciale. Au début, je ne vérifiais pas sa valeur et chaque lancement local de Claude Code déclenchait l'installation des dépendances. Pensez toujours à placer `if [ "$CLAUDE_CODE_REMOTE" != "true" ]; then exit 0; fi` en tête du script.

---

## 4. Questions fréquentes

**Q : Lancer plusieurs tâches en parallèle coûte-t-il plus cher ?**
R : La limite de débit partagée est consommée proportionnellement, il ne s'agit pas d'une facturation linéaire. Avec 3 tâches en parallèle, chacune reçoit un tiers du quota de débit.

**Q : Quelle est la différence entre `--remote` et `/teleport` ?**
R : Le sens du transfert est opposé. `--remote` crée une nouvelle session web (terminal → web), tandis que `/teleport` reprend une session existante (web → terminal). On peut uniquement rapatrier vers le terminal, pas pousser une session locale vers le web.

**Q : La version web ne prend-elle en charge que GitHub ?**
R : Pour le moment oui ; GitLab et les autres plateformes ne sont pas encore pris en charge.

**Q : Le script de configuration est-il réexécuté lors de la reprise d'une session ?**
R : Non, le script de configuration ne tourne qu'à la création d'une nouvelle session. En revanche, les SessionStart Hooks s'exécutent à chaque fois — c'est d'ailleurs une différence majeure entre les deux mécanismes.

---

## 5. Résumé

**Claude Code sur le Web = exécution asynchrone sur VM cloud + bascule fluide terminal/web + multitâche en parallèle.** C'est l'outil idéal pour les tâches bien cadrées — corrections de bugs, mises à jour de documentation, écriture de tests — que l'on peut confier à Claude en toute autonomie.

Points clés d'isolation de sécurité : chaque session tourne dans une VM dédiée, les identifiants sensibles n'entrent jamais dans la sandbox, les opérations GitHub passent par un proxy dédié utilisant des identifiants à portée restreinte, et `git push` est limité à la branche de travail courante.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : IDE JetBrains](/fr/2026/03/12/ai-tools/official-docs/jetbrains/)
- Article suivant : [Lecture approfondie de la doc officielle : Contrôle à distance (Remote Control)](/fr/2026/03/10/ai-tools/official-docs/remote-control/)

---

*Article basé sur la lecture approfondie de [Claude Code on the web](https://code.claude.com/docs/fr/claude-code-on-the-web)*

*Dernière mise à jour : 2026-03-31*
