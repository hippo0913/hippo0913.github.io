---
title: "Lecture approfondie de la doc officielle : Claude Code GitLab CI/CD"
date: 2026-03-08 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - MCP et intégration d'outils
categories: [Outils IA]
series: claude-code
series_index: 21
description: "Intégrez Claude Code dans GitLab CI/CD pour transformer automatiquement vos Issues en MR et corriger du code. Compatible avec trois backends — Claude API, AWS Bedrock et Google Vertex AI — afin de répondre aux exigences de résidence des données en entreprise."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/fr/gitlab-ci-cd
---

> hippo : Imaginez un instant — vous mentionnez `@claude` dans une Issue, et il analyse automatiquement le besoin, écrit le code et ouvre une MR. Ce n'est pas de la science-fiction : c'est bel et bien ce qu'offre l'association de GitLab CI/CD et de Claude Code.

---

## 1. De quoi s'agit-il ?

Claude Code peut s'intégrer à GitLab CI/CD pour vous permettre de piloter l'IA sur des tâches de développement via une simple mention `@claude`. Le workflow complet est le suivant : vous décrivez votre besoin en mentionnant `@claude` dans une Issue ou une MR → GitLab déclenche un job CI → Claude Code analyse le dépôt et implémente les modifications dans un conteneur isolé → une MR est automatiquement créée avec le résultat.

Aperçu des principaux bénéfices :

| Capacité | Description |
|---|---|
| Création instantanée de MR | Décrivez le besoin, Claude génère directement une MR complète |
| Implémentation automatisée | Transformez une Issue en code fonctionnel en une seule instruction |
| Conscience du projet | Lit le fichier `CLAUDE.md` du dépôt pour respecter le style de code existant |
| Prêt pour l'entreprise | Trois backends cloud au choix pour répondre aux exigences de résidence des données |
| Sécurisé par défaut | Exécution en conteneur isolé, chaque modification passant obligatoirement par une revue de MR |

<!-- more -->

---

## 2. Lecture approfondie du guide officiel

### 2.1 Fonctionnement : trois mécanismes fondamentaux

Pour comprendre comment Claude Code opère dans GitLab CI, il suffit de saisir trois mécanismes clés.

**Orchestration pilotée par les événements** — GitLab surveille les déclencheurs que vous avez configurés (déclenchement manuel, événements de MR, webhook). Lorsqu'une mention `@claude` est détectée, le job collecte les commentaires et le contexte du fil de discussion, récupère le code du dépôt et construit un prompt structuré envoyé à Claude.

**Abstraction du fournisseur** — Claude Code prend en charge trois backends IA :

| Fournisseur | Méthode d'authentification | Cas d'usage |
|---|---|---|
| Claude API (SaaS) | Clé API | Démarrage rapide, développeurs indépendants et petites équipes |
| AWS Bedrock | IAM + OIDC (authentification sans clé statique) | Utilisateurs AWS, conformité et résidence des données |
| Google Vertex AI | Workload Identity Federation (authentification sans clé native sur GCP) | Environnements GCP, conformité en entreprise |

**Exécution en sandbox** — Chaque interaction s'exécute dans un conteneur restreint. Claude Code impose des permissions d'écriture limitées à l'espace de travail, et toute modification doit passer par une MR avant de pouvoir être fusionnée dans la branche principale.

### 2.2 Mise en place rapide : opérationnel en 5 minutes

**Étape 1** : Ajoutez une variable CI/CD dans votre projet GitLab. Allez dans `Settings → CI/CD → Variables`, ajoutez `ANTHROPIC_API_KEY`, et veillez impérativement à cocher **Mask variable** (masquée) ainsi que **Protected** (protégée).

**Étape 2** : Ajoutez le job suivant dans votre fichier `.gitlab-ci.yml` :

```yaml
stages:
  - ai

claude:
  stage: ai
  image: node:24-alpine3.21
  rules:
    - if: '$CI_PIPELINE_SOURCE == "web"'
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
  variables:
    GIT_STRATEGY: fetch
  before_script:
    - apk update
    - apk add --no-cache git curl bash
    - curl -fsSL https://claude.ai/install.sh | bash
  script:
    - /bin/gitlab-mcp-server || true
    - echo "$AI_FLOW_INPUT for $AI_FLOW_CONTEXT on $AI_FLOW_EVENT"
    - >
      claude
      -p "${AI_FLOW_INPUT:-'Review this MR and implement the requested changes'}"
      --permission-mode acceptEdits
      --allowedTools "Bash Read Edit Write mcp__gitlab"
      --debug
```

Quelques paramètres essentiels à bien comprendre :

| Paramètre | Description |
|---|---|
| `-p` | Prompt en ligne ; `AI_FLOW_INPUT` transmet l'instruction de l'utilisateur via webhook ou API |
| `--permission-mode acceptEdits` | Autorise Claude à modifier les fichiers automatiquement, sans demander de confirmation |
| `--allowedTools` | Liste blanche des outils autorisés ; `mcp__gitlab` permet à Claude d'interagir avec l'API GitLab |
| `--debug` | Affiche des journaux (logs) détaillés, indispensables pour le diagnostic |
| `AI_FLOW_INPUT` | Texte de l'instruction utilisateur transmis par le webhook |
| `AI_FLOW_CONTEXT` | Contexte de déclenchement (numéro d'Issue ou de MR, etc.) |
| `AI_FLOW_EVENT` | Type d'événement déclencheur |

`/bin/gitlab-mcp-server` est le serveur MCP (Model Context Protocol, un protocole standard permettant à l'IA de se connecter à des outils externes) fourni par GitLab. C'est lui qui donne à Claude la capacité d'appeler l'API GitLab pour poster des commentaires ou ouvrir des MR. L'ajout de `|| true` garantit que la suite du script continue de s'exécuter même si le serveur MCP échoue au démarrage.

### 2.3 Déploiement en entreprise : AWS Bedrock et Google Vertex AI

Les entreprises peuvent exécuter Claude Code entièrement sur leur propre infrastructure cloud, sans que les données ne transitent par Anthropic. Les deux approches partagent un même avantage majeur : **aucune clé statique**, les identifiants temporaires étant obtenus via une chaîne de confiance OIDC.

Avec **AWS Bedrock**, le flux repose sur trois étapes : le job GitLab CI embarque un jeton JWT (`CI_JOB_JWT_V2`) → ce jeton est échangé auprès d'AWS STS contre des identifiants temporaires → ces identifiants servent à appeler l'API Bedrock. Configurez deux variables dans GitLab : `AWS_ROLE_TO_ASSUME` (l'ARN du rôle IAM) et `AWS_REGION` (par exemple `us-west-2`).

```yaml
claude-bedrock:
  stage: ai
  image: node:24-alpine3.21
  rules:
    - if: '$CI_PIPELINE_SOURCE == "web"'
  before_script:
    - apk add --no-cache bash curl jq git python3 py3-pip
    - pip install --no-cache-dir awscli
    - curl -fsSL https://claude.ai/install.sh | bash
    # Échanger le jeton OIDC GitLab contre des identifiants temporaires AWS
    - export AWS_WEB_IDENTITY_TOKEN_FILE="${CI_JOB_JWT_FILE:-/tmp/oidc_token}"
    - if [ -n "${CI_JOB_JWT_V2}" ]; then printf "%s" "$CI_JOB_JWT_V2" > "$AWS_WEB_IDENTITY_TOKEN_FILE"; fi
    - >
      aws sts assume-role-with-web-identity
      --role-arn "$AWS_ROLE_TO_ASSUME"
      --role-session-name "gitlab-claude-$(date +%s)"
      --web-identity-token "file://$AWS_WEB_IDENTITY_TOKEN_FILE"
      --duration-seconds 3600 > /tmp/aws_creds.json
    - export AWS_ACCESS_KEY_ID="$(jq -r .Credentials.AccessKeyId /tmp/aws_creds.json)"
    - export AWS_SECRET_ACCESS_KEY="$(jq -r .Credentials.SecretAccessKey /tmp/aws_creds.json)"
    - export AWS_SESSION_TOKEN="$(jq -r .Credentials.SessionToken /tmp/aws_creds.json)"
  script:
    - /bin/gitlab-mcp-server || true
    - >
      claude
      -p "${AI_FLOW_INPUT:-'Implement the requested changes and open an MR'}"
      --permission-mode acceptEdits
      --allowedTools "Bash Read Edit Write mcp__gitlab"
      --debug
  variables:
    AWS_REGION: "us-west-2"
```

**Google Vertex AI** s'appuie sur Workload Identity Federation (WIF) pour offrir une authentification sans clé équivalente. Il faut configurer un WIF Provider côté GCP faisant confiance à l'OIDC de GitLab, puis obtenir un jeton d'accès par emprunt d'identité de compte de service. Configurez trois variables dans GitLab : `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT` et `CLOUD_ML_REGION`.

Comparatif des variables CI/CD selon le backend :

| Variable | Claude API | AWS Bedrock | Vertex AI |
|---|---|---|---|
| Variable d'authentification | `ANTHROPIC_API_KEY` | `AWS_ROLE_TO_ASSUME` | `GCP_WORKLOAD_IDENTITY_PROVIDER` |
| Variable de région | — | `AWS_REGION` | `CLOUD_ML_REGION` |
| Variable supplémentaire | — | — | `GCP_SERVICE_ACCOUNT` |
| Masquage requis | Oui (clé API) | Non (OIDC) | Non (WIF) |

---

## 3. Cas d'usage typiques et configuration avancée

### 3.1 Trois cas d'usage typiques

**Transformer une Issue en MR** — dans un commentaire d'Issue :

```text
@claude implement this feature based on the issue description
```

Claude analyse l'Issue et la base de code, implémente les modifications sur une branche dédiée et ouvre une MR prête pour la revue.

**Demander de l'aide dans une discussion de MR** — dans un commentaire de MR :

```text
@claude suggest a concrete approach to cache the results of this API call
```

Claude propose une approche concrète, ajoute le code correspondant et met à jour la MR.

**Corriger rapidement un bug** — dans un commentaire d'Issue ou de MR :

```text
@claude fix the TypeError in the user dashboard component
```

Claude localise l'erreur, implémente le correctif et met à jour la branche ou ouvre une nouvelle MR.

### 3.2 Personnalisation du comportement et maîtrise des performances

**`CLAUDE.md` est le point d'investissement prioritaire.** Placez un fichier `CLAUDE.md` à la racine du dépôt en y précisant vos standards de code, conventions d'équipe et exigences de sécurité : Claude le lit automatiquement à chaque exécution et s'y conforme.

Deux options permettent de personnaliser le prompt : `-p` pour passer une consigne courte en ligne, ou `--prompt-file` pour charger des instructions complexes depuis un fichier (par exemple une checklist d'audit de sécurité). Pour les équipes souhaitant maîtriser les coûts, les deux paramètres clés sont `--max-turns` (plafond d'itérations de l'IA) et `--timeout-minutes` (durée maximale d'exécution) :

```yaml
claude:
  stage: ai
  timeout: 30m
  script:
    - >
      claude
      -p "${AI_FLOW_INPUT:-'Implement the requested changes'}"
      --permission-mode acceptEdits
      --max-turns 10
      --timeout-minutes 20
      --allowedTools "Bash Read Edit Write mcp__gitlab"
```

Récapitulatif des paramètres et variables courants :

| Paramètre / Variable | Description |
|---|---|
| `-p` | Texte du prompt passé en ligne |
| `--prompt-file` | Lit le prompt depuis un fichier |
| `--max-turns` | Limite le nombre d'itérations internes de Claude (maîtrise des coûts) |
| `--timeout-minutes` | Limite la durée totale d'exécution |
| `GIT_STRATEGY` | Stratégie de récupération Git ; `fetch` (incrémental) est recommandé |
| `GITLAB_ACCESS_TOKEN` | Optionnel ; jeton d'accès projet remplaçant `CI_JOB_TOKEN` (nécessite le scope `api`) |

---

## 4. Retours d'expérience de hippo

> hippo : Voici les pièges que j'ai rencontrés en conditions réelles ainsi que mes recommandations.

### 4.1 Pièges rencontrés

**`@claude` ne répond pas** — Les trois causes les plus fréquentes : le pipeline ne s'est tout simplement pas déclenché (vérifiez que `CI_PIPELINE_SOURCE` dans `rules` correspond bien à votre événement), la variable de clé API est mal configurée (les options « Mask variable » et « Protected » ne sont pas incompatibles, mais vérifiez bien que la variable existe), ou vous avez écrit `/claude` au lieu de `@claude` (`/` correspond à une commande slash, tandis que `@` déclenche la mention).

**Le job n'arrive ni à commenter ni à ouvrir une MR** — Les permissions par défaut de `CI_JOB_TOKEN` peuvent être insuffisantes. Si Claude s'exécute correctement mais ne parvient pas à écrire dans GitLab, vérifiez deux points : que `mcp__gitlab` figure bien dans `--allowedTools`, et qu'un `GITLAB_ACCESS_TOKEN` n'est pas nécessaire pour remplacer le jeton de job par défaut.

**Échec de l'authentification OIDC** — Dans la stratégie de confiance OIDC d'AWS Bedrock, une simple erreur dans `project_path` (par exemple l'oubli du préfixe de groupe) fait échouer `AssumeRoleWithWebIdentity` avec un laconique « not authorized ». Le plus efficace est de consulter la valeur réelle du claim `sub` dans AWS CloudTrail, puis de la comparer ligne par ligne avec votre stratégie de confiance.

### 4.2 Mes conseils pratiques

**Validez d'abord le workflow avec l'API Claude, puis basculez vers un backend d'entreprise.** La configuration par clé API est la plus directe : faites d'abord tourner de bout en bout la chaîne mention `@claude` → exécution CI → création de MR. Une fois le fonctionnement confirmé, passez à la configuration OIDC pour Bedrock ou Vertex AI. Sinon, en cas d'erreur, vous aurez du mal à distinguer un problème lié à Claude Code d'une mauvaise configuration OIDC.

**`CLAUDE.md` offre le meilleur retour sur investissement.** Plutôt que de passer des heures à ajuster des flags, prenez le temps d'y consigner clairement vos conventions de code, exigences de tests et opérations interdites. Un bon `CLAUDE.md` fait passer les résultats générés par Claude de « exploitables » à « quasiment prêts à fusionner ».

**Effectuez toujours une revue humaine des MR.** Ce n'est pas parce que le code généré par Claude s'exécute qu'il est correct. Sur tout ce qui touche aux opérations de base de données, aux contrôles de permissions et à la gestion de la concurrence, relisez chaque ligne attentivement. Considérez-le comme un stagiaire doué, mais susceptible de commettre à l'occasion des erreurs élémentaires.

---

## 5. Sécurité et coûts

**Quatre principes de sécurité** : ne jamais committer de secrets dans le dépôt (utilisez les variables CI/CD), privilégier OIDC (aucune clé longue durée stockée), restreindre les permissions des jobs (définir un timeout et limiter la concurrence), et relire les MR de Claude avec la même rigueur que celles d'un contributeur humain.

Les coûts se composent de deux postes : les minutes de calcul du GitLab Runner et la consommation de tokens de l'API IA. Voici les leviers les plus efficaces pour les maîtriser :

| Levier | Description |
|---|---|
| `--max-turns` | Plafonne le nombre d'itérations pour éviter les exécutions qui dérapent |
| `--timeout-minutes` | Fixe une limite de temps stricte |
| Instructions `@claude` précises | Réduit les tours inutiles causés par des demandes trop vagues |
| Découper les gros sujets en petites Issues | Plus la tâche est ciblée, plus la consommation de tokens reste prévisible |

Ordres de grandeur selon les scénarios :

| Scénario | Consommation estimée en tokens | Description |
|---|---|---|
| Revue de code simple | 5 000 - 15 000 | Lecture de quelques fichiers et génération de commentaires |
| Correction de bug | 10 000 - 30 000 | Localisation du problème + implémentation du correctif |
| Implémentation de fonctionnalité | 30 000 - 100 000+ | Variable selon la taille de la base de code |

---

## 6. Résumé

**GitLab CI/CD + Claude Code = mentionnez `@claude` dans une Issue, et l'IA analyse le besoin, écrit le code et ouvre une MR.** Trois backends cloud au choix, authentification OIDC sans clé statique et revue obligatoire par MR. Commencez par valider le workflow de base, rédigez un solide `CLAUDE.md`, puis montez progressivement en puissance.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Claude Code GitHub Actions](/fr/2026/03/09/ai-tools/official-docs/github-actions/)
- Article suivant : [Lecture approfondie de la doc officielle : Claude Code dans Slack](/fr/2026/03/07/ai-tools/official-docs/slack/)

---

*Article basé sur la lecture approfondie de la [documentation officielle Claude Code GitLab CI/CD](https://code.claude.com/docs/fr/gitlab-ci-cd)*

*Dernière mise à jour : 2026-03-31*
