---
title: "Lecture approfondie de la doc officielle : Claude Code GitHub Actions"
date: 2026-03-09 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP et intégration d'outils
categories: [Outils IA]
series: claude-code
series_index: 20
description: "Claude Code GitHub Actions permet de mentionner @claude dans vos PR et Issues pour demander à l'IA d'écrire du code, corriger des bugs et ouvrir des PR automatiquement. Cet article décortique la documentation officielle : configuration v1, migration des paramètres, déploiement en entreprise et retours d'expérience."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/fr/github-actions
---

> 💬 hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code.

---

## 1. De quoi s'agit-il ?

Claude Code GitHub Actions est une Action officielle qui permet de solliciter l'IA directement depuis les commentaires d'une PR ou d'une Issue en mentionnant `@claude`. Elle peut notamment ouvrir automatiquement des PR, transformer une Issue en code, corriger des bugs ou encore évaluer la qualité du code.

Contrairement au Code Review intégré de GitHub, cette Action nécessite un déclenchement manuel via `@claude` et ne laisse donc pas automatiquement de commentaires sur chacune de vos PR. Claude lit le fichier `CLAUDE.md` à la racine du dépôt pour assimiler les conventions de votre projet : le style du code généré suit ainsi vos propres règles plutôt que d'être laissé au hasard.

Le code s'exécute directement sur les serveurs de GitHub sans passer par un tiers, et les entreprises peuvent également s'appuyer sur AWS Bedrock ou Google Vertex AI pour maîtriser la résidence des données et la facturation.

<!-- more -->

---

## 2. Lecture approfondie du guide officiel

### 2.1 Installation et configuration

La méthode la plus simple consiste à exécuter la commande slash (Skills, c'est-à-dire les raccourcis intégrés) dans le terminal Claude Code :

```bash
/install-github-app
```

Elle vous guide étape par étape pour installer l'application et configurer votre clé API. Si l'installation automatique échoue, procédez manuellement en trois étapes :

1. Rendez-vous sur https://github.com/apps/claude pour installer la GitHub App ;
2. Dans les paramètres du dépôt (`Settings → Secrets and variables → Actions`), ajoutez le secret `ANTHROPIC_API_KEY` ;
3. Créez le fichier de workflow :

```yaml
name: Claude Code

on:
  issue_comment:
    types: [created]
  pull_request_review_comment:
    types: [created]

permissions:
  contents: write
  pull-requests: write
  issues: write

jobs:
  claude:
    if: contains(github.event.comment.body, '@claude')
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
```

Veillez à déclarer explicitement les permissions en écriture dans le bloc `permissions`. La GitHub App doit également disposer des droits de lecture/écriture sur `Contents`, `Issues` et `Pull requests`, sans quoi Claude ne pourra ni pousser du code ni créer de PR.

### 2.2 Paramètres de l'Action et migration vers la v1

La version v1 (GA) simplifie considérablement la configuration : `prompt` unifie les anciens paramètres `direct_prompt` et `override_prompt`, `claude_args` regroupe toute une série d'options telles que `max_turns`, `model` et `custom_instructions`, et le paramètre `mode` a été purement supprimé au profit d'une détection automatique.

**Table de correspondance Beta → v1 :**

| Ancien paramètre | Paramètre v1 | Remarque |
|---|---|---|
| `mode` | Supprimé | Détection automatique, aucune configuration requise |
| `direct_prompt` | `prompt` | Paramètre renommé |
| `override_prompt` | `prompt` + variables GitHub | Fusionné dans `prompt` |
| `custom_instructions` | `claude_args: --append-system-prompt` | Déplacé dans `claude_args` |
| `max_turns` | `claude_args: --max-turns` | Déplacé dans `claude_args` |
| `model` | `claude_args: --model` | Déplacé dans `claude_args` |
| `allowed_tools` | `claude_args: --allowedTools` | Déplacé dans `claude_args` |
| `disallowed_tools` | `claude_args: --disallowedTools` | Déplacé dans `claude_args` |
| `claude_env` | `settings` | Configuration au format JSON |

**Tableau complet des paramètres de l'Action :**

| Paramètre | Description | Obligatoire |
|---|---|---|
| `anthropic_api_key` | Clé API Anthropic | Oui (sauf Bedrock/Vertex) |
| `prompt` | Instruction transmise à Claude, en texte brut ou sous forme de commande slash | Non (facultatif dans le contexte d'un commentaire) |
| `claude_args` | Chaîne d'arguments passés à la CLI Claude Code | Non |
| `github_token` | Jeton d'API GitHub (`GITHUB_TOKEN` par défaut) | Non |
| `trigger_phrase` | Expression de déclenchement (`@claude` par défaut) | Non |
| `use_bedrock` | Utiliser AWS Bedrock | Non |
| `use_vertex` | Utiliser Google Vertex AI | Non |
| `settings` | Paramètres au format JSON (remplace l'ancien `claude_env`) | Non |

Voici les arguments CLI les plus utilisés dans `claude_args` :

```yaml
claude_args: |
  --max-turns 10
  --model claude-sonnet-4-6
  --append-system-prompt "Follow our coding standards"
  --allowedTools Read,Write,Edit,Bash,Glob,Grep
  --debug
```

Le paramètre `prompt` prend également en charge les commandes slash (Skills) : par exemple, `prompt: "/review"` déclenche la compétence intégrée de revue de code de Claude Code. En plus des consignes passées via `prompt`, vous pouvez définir des règles propres au projet dans le fichier `CLAUDE.md` du dépôt : c'est même le moyen privilégié pour personnaliser le comportement de Claude. Utilisez `prompt` pour les instructions ponctuelles propres au workflow et `CLAUDE.md` pour les conventions durables du projet ; les deux se cumulent.

### 2.3 Scénarios d'utilisation typiques

**Workflow de revue de code** — revue automatique à l'ouverture ou à la mise à jour d'une PR :

```yaml
name: Code Review
on:
  pull_request:
    types: [opened, synchronize]

jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          prompt: "Review this pull request for code quality and security"
          claude_args: "--max-turns 5"
```

**Tâches planifiées** — rapport quotidien ou hebdomadaire déclenché par cron :

```yaml
name: Daily Report
on:
  schedule:
    - cron: "0 9 * * *"

jobs:
  report:
    runs-on: ubuntu-latest
    steps:
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          prompt: "Generate a summary of yesterday's commits and open issues"
          claude_args: "--model opus"
```

**Commandes courantes dans les commentaires :**

- `@claude implement this feature` — demander à Claude d'implémenter une fonctionnalité
- `@claude fix the failing test` — corriger un test en échec ou un problème
- `@claude how should I handle error cases?` — poser une question technique

En pratique, la combinaison de `prompt` et `claude_args` permet de couvrir presque n'importe quel workflow. La documentation officielle propose d'autres modèles dans le [répertoire examples](https://github.com/anthropics/claude-code-action/tree/main/examples).

### 2.4 Déploiement en entreprise : Bedrock et Vertex AI

Les entreprises peuvent remplacer l'API Anthropic directe par AWS Bedrock ou Google Vertex AI en utilisant l'authentification OIDC (OpenID Connect, un protocole de fédération d'identité), sans avoir à gérer de clé API. Voici les principales différences de configuration entre les deux plateformes :

**AWS Bedrock** — nécessite de configurer au préalable les identifiants AWS :

```yaml
- name: Configure AWS credentials
  uses: aws-actions/configure-aws-credentials@v4
  with:
    role-to-assume: arn:aws:iam::ACCOUNT_ID:role/ClaudeCodeRole
    aws-region: us-east-1

- name: Run Claude Code
  uses: anthropics/claude-code-action@v1
  with:
    use_bedrock: true
```

**Google Vertex AI** — nécessite de s'authentifier au préalable sur GCP :

```yaml
- name: Authenticate to Google Cloud
  uses: google-github-actions/auth@v2
  with:
    workload_identity_provider: 'projects/NUMBER/locations/global/workloadIdentityPools/POOL/providers/PROVIDER'
    service_account: 'claude-code@PROJECT_ID.iam.gserviceaccount.com'

- name: Run Claude Code
  uses: anthropics/claude-code-action@v1
  with:
    use_vertex: true
```

Point commun aux deux approches : il faut ajouter `id-token: write` dans le bloc `permissions` pour activer OIDC, et le paramètre `anthropic_api_key` n'est plus nécessaire.

---

## 3. Retours d'expérience

> 💬 hippo : Voici les principaux pièges rencontrés en utilisation réelle.

**Les commits de Claude ne déclenchent pas la CI** : c'est le piège le plus fréquent. Les événements générés avec le `GITHUB_TOKEN` par défaut ne déclenchent pas de nouveaux workflows, ce qui empêche la CI de tourner sur les pushs effectués par Claude. La solution consiste à utiliser un jeton généré par une GitHub App plutôt que le `GITHUB_TOKEN` par défaut.

**`CLAUDE.md` est indispensable** : je recommande vivement de placer un fichier `CLAUDE.md` à la racine du dépôt afin d'y définir le style de code, les critères de revue et les règles du projet. Claude suit scrupuleusement ces consignes ; sans ce fichier, il en est réduit à deviner. `prompt` convient aux instructions ponctuelles, `CLAUDE.md` aux règles durables, et les deux se combinent.

**Trois leviers essentiels pour maîtriser les coûts** :

```yaml
# 1. Limiter le nombre d'itérations
claude_args: "--max-turns 5"

# 2. Définir un délai d'expiration (timeout) pour le workflow
jobs:
  claude:
    timeout-minutes: 10

# 3. Contrôle de concurrence : une seule tâche Claude par PR
concurrency:
  group: claude-${{ github.event.issue.number || github.event.pull_request.number }}
  cancel-in-progress: true
```

---

## 4. Questions fréquentes

**Q : Claude ne répond pas à la mention `@claude` ?**

R : Vérifiez dans l'ordre : que la GitHub App est bien installée sur le dépôt → que le fichier de workflow se trouve dans `.github/workflows/` → que `ANTHROPIC_API_KEY` est bien configuré dans les Secrets → que vous avez bien écrit `@claude` et non `/claude`.

**Q : Les commits de Claude ne déclenchent pas ma CI ?**

R : Utilisez un jeton généré par la GitHub App ou par une application personnalisée plutôt que l'utilisateur Actions par défaut. Vérifiez également que le déclencheur du workflow inclut bien l'événement `pull_request`.

**Q : L'authentification API échoue ?**

R : En connexion directe à l'API Anthropic, vérifiez la validité de la clé ainsi que le solde du compte ; avec Bedrock ou Vertex AI, contrôlez les identifiants cloud et la configuration du rôle IAM.

**Q : Comment se décompose le coût ?**

R : Il comprend deux postes : les minutes GitHub Actions (coût des runners) et la consommation de tokens API (qui dépend de la complexité de la tâche et de la taille du dépôt). Limiter `--max-turns` et définir un délai d'expiration (`timeout-minutes`) restent les principaux moyens de garder la facture sous contrôle.

---

## 5. Résumé

Le flux essentiel se résume à : installer l'App → configurer la clé → écrire le workflow → déclencher via `@claude`. Côté configuration, retenez trois points clés : `CLAUDE.md` pour cadrer les conventions du projet, `--max-turns` pour maîtriser les coûts, et Bedrock ou Vertex AI en entreprise pour garder le contrôle sur la résidence des données. Retrouvez davantage d'exemples dans le [répertoire examples](https://github.com/anthropics/claude-code-action/tree/main/examples) officiel.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Contrôle à distance (Remote Control)](/fr/2026/03/10/ai-tools/official-docs/remote-control/)
- Article suivant : [Lecture approfondie de la doc officielle : Claude Code GitLab CI/CD](/fr/2026/03/08/ai-tools/official-docs/gitlab-ci-cd/)

---

*Article basé sur la lecture approfondie de [Claude Code GitHub Actions - Claude Code Docs](https://code.claude.com/docs/fr/github-actions)*

*Dernière mise à jour : 2026-03-31*
