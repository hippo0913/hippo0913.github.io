---
title: "Lecture approfondie de la doc officielle : Présentation du déploiement en entreprise"
date: 2026-03-06 23:00:00
updated: 2026-03-31 14:30:00
tags:
  - Claude Code
  - MCP et intégration d'outils
categories: [Outils IA]
series: claude-code
series_index: 23
description: "Claude Code prend en charge plusieurs modes de déploiement en entreprise : abonnements Teams/Enterprise, connexion directe à AWS Bedrock, Google Vertex AI ou Microsoft Foundry, complétés par un proxy d'entreprise et un LLM Gateway. Cet article détaille le choix de l'architecture, la configuration et le dépannage."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/fr/third-party-integrations
---

> hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code.

---

## 1. De quoi s'agit-il ?

Si votre entreprise impose des exigences strictes en matière de sécurité réseau ou de conformité, connecter directement Claude Code à l'API Anthropic peut ne pas être envisageable. Claude Code propose quatre voies de déploiement :

1. **Abonnements Teams/Enterprise** : les offres officielles d'Anthropic prêtes à l'emploi. Teams est facturé 150 $ par siège (formule Premium), et Enterprise y ajoute le SSO (Single Sign-On), la capture de domaine, le contrôle d'accès basé sur les rôles et les politiques gérées (Managed Policies).
2. **Connexion directe à un fournisseur cloud** : appeler Claude via AWS Bedrock, Google Vertex AI ou Microsoft Foundry, en réutilisant votre facturation cloud et votre système IAM (Identity and Access Management) existants.
3. **Proxy d'entreprise** : acheminer tout le trafic vers le serveur proxy de l'entreprise via `HTTPS_PROXY` afin de répondre aux exigences d'audit de sécurité.
4. **LLM Gateway** : ajouter une passerelle entre Claude Code et le fournisseur de modèles pour centraliser l'authentification, la limitation de débit et la journalisation.

Ces quatre approches ne sont pas mutuellement exclusives : une connexion directe à un fournisseur cloud peut tout à fait être combinée avec un proxy d'entreprise ou un LLM Gateway. L'essentiel est d'identifier clairement vos besoins pour choisir la bonne combinaison.

<!-- more -->

---

## 2. Lecture approfondie du guide officiel

### 2.1 Comparatif des cinq options de déploiement

La documentation officielle recommande à la plupart des organisations d'utiliser directement **Claude for Teams** ou **Claude for Enterprise**. Toutefois, si votre entreprise s'appuie déjà fortement sur AWS, GCP ou Azure, passer par Bedrock, Vertex AI ou Foundry simplifie nettement le déploiement. Le tableau ci-dessous compare ces cinq options de bout en bout :

| Critère | Claude for Teams | Claude for Enterprise | Anthropic Console | Amazon Bedrock | Google Vertex AI | Microsoft Foundry |
|------|---|---|---|---|---|---|
| Cas d'usage | Démarrage rapide pour petites équipes | Conformité et audit en grande entreprise | Développeurs individuels | Déploiement natif AWS | Déploiement natif GCP | Déploiement natif Azure |
| Facturation | 150 $/siège (Premium) | Contacter l'équipe commerciale | Paiement à l'usage | Facturation AWS à l'usage | Facturation GCP à l'usage | Facturation Azure à l'usage |
| Authentification | SSO / e-mail | SSO / e-mail | Clé API | Identifiants AWS | Identifiants GCP | Clé API / Entra ID |
| Suivi des coûts | Tableau de bord d'utilisation | Tableau de bord d'utilisation | Tableau de bord d'utilisation | AWS Cost Explorer | GCP Billing | Azure Cost Management |
| Claude sur le Web | Inclus | Inclus | Non inclus | Non inclus | Non inclus | Non inclus |
| Fonctionnalités entreprise | Gestion d'équipe, suivi de consommation | SSO, politiques gérées, API de conformité | Aucune | IAM, CloudTrail | IAM, Cloud Audit | RBAC, Azure Monitor |

La logique de sélection est claire : **si vous disposez déjà d'une infrastructure cloud, passez par votre fournisseur cloud ; sinon, optez pour Teams/Enterprise**. En revanche, si vous avez besoin de fonctionnalités exclusives à Enterprise comme le SSO ou les permissions gérées, Enterprise est le seul choix possible : Bedrock et Vertex AI ne les proposent pas à ce jour.

### 2.2 Configuration du proxy d'entreprise et du LLM Gateway

Le proxy d'entreprise et le LLM Gateway constituent deux couches intermédiaires opérant à des niveaux différents :

- **Proxy d'entreprise** (`HTTPS_PROXY`) : route le trafic au niveau de la couche réseau ; toutes les requêtes sortantes transitent par le serveur proxy. Utile pour la surveillance de sécurité, l'audit de conformité et l'application des politiques réseau.
- **LLM Gateway** (`ANTHROPIC_*_BASE_URL`) : gère l'authentification et le routage au niveau de la couche applicative ; Claude Code envoie ses requêtes à la passerelle, qui les relaie ensuite vers le fournisseur de modèles. Utile pour le suivi centralisé de la consommation, la limitation de débit personnalisée et la gestion unifiée de l'authentification.

Les deux peuvent être combinés : le trafic passe d'abord par le proxy d'entreprise, puis par le LLM Gateway.

**Exemple de configuration Bedrock :**

```bash
# Option 1 : Bedrock + proxy d'entreprise
export CLAUDE_CODE_USE_BEDROCK=1
export AWS_REGION=us-east-1
export HTTPS_PROXY='https://proxy.example.com:8080'

# Option 2 : Bedrock + passerelle LLM
export CLAUDE_CODE_USE_BEDROCK=1
export ANTHROPIC_BEDROCK_BASE_URL='https://your-llm-gateway.com/bedrock'
export CLAUDE_CODE_SKIP_BEDROCK_AUTH=1  # Ignorer l'authentification AWS locale quand la passerelle gère l'auth
```

**Exemple de configuration Vertex AI :**

```bash
# Vertex AI + proxy d'entreprise
export CLAUDE_CODE_USE_VERTEX=1
export CLOUD_ML_REGION=us-east5
export ANTHROPIC_VERTEX_PROJECT_ID=your-project-id
export HTTPS_PROXY='https://proxy.example.com:8080'
```

**Exemple de configuration Foundry :**

```bash
# Foundry + proxy d'entreprise
export CLAUDE_CODE_USE_FOUNDRY=1
export ANTHROPIC_FOUNDRY_RESOURCE=your-resource
export ANTHROPIC_FOUNDRY_API_KEY=your-api-key  # Ou omettre pour utiliser Entra ID
export HTTPS_PROXY='https://proxy.example.com:8080'
```

Notez que les variables `CLAUDE_CODE_SKIP_*_AUTH` s'utilisent uniquement avec un LLM Gateway : lorsque la passerelle prend en charge l'authentification auprès du fournisseur cloud, définissez cette variable afin que Claude Code ignore l'étape d'authentification locale.

**Aide-mémoire des variables d'environnement :**

| Variable | Description | Cas d'usage |
|------|------|------|
| `CLAUDE_CODE_USE_BEDROCK` | Définir à `1` pour activer Bedrock | AWS Bedrock |
| `CLAUDE_CODE_USE_VERTEX` | Définir à `1` pour activer Vertex AI | Google Vertex AI |
| `CLAUDE_CODE_USE_FOUNDRY` | Définir à `1` pour activer Foundry | Azure Foundry |
| `HTTPS_PROXY` | Adresse du proxy HTTP/HTTPS d'entreprise | Toutes les options |
| `ANTHROPIC_BEDROCK_BASE_URL` | Adresse du LLM Gateway pour Bedrock | Bedrock + Gateway |
| `ANTHROPIC_VERTEX_BASE_URL` | Adresse du LLM Gateway pour Vertex AI | Vertex + Gateway |
| `ANTHROPIC_FOUNDRY_BASE_URL` | Adresse du LLM Gateway pour Foundry | Foundry + Gateway |
| `ANTHROPIC_FOUNDRY_RESOURCE` | Nom de la ressource Azure Foundry | Requis pour Foundry |
| `ANTHROPIC_FOUNDRY_API_KEY` | Clé API Foundry (facultative si vous utilisez Entra ID) | Foundry |
| `CLAUDE_CODE_SKIP_*_AUTH` | Ignore l'authentification auprès du fournisseur cloud | Scénarios avec Gateway |
| `ANTHROPIC_DEFAULT_*_MODEL` | Fige l'ID de version des modèles Opus/Sonnet/Haiku | Déploiement via fournisseur cloud |
| `AWS_REGION` | Région AWS | Requis pour Bedrock |
| `CLOUD_ML_REGION` | Région GCP | Requis pour Vertex |
| `ANTHROPIC_VERTEX_PROJECT_ID` | ID du projet GCP | Requis pour Vertex |

### 2.3 Épinglage des versions de modèles et politiques de sécurité

Lors d'un déploiement via Bedrock, Vertex AI ou Foundry, il est **fortement recommandé de figer les versions de modèles**. Sans épinglage, les alias de modèles de Claude Code (comme `sonnet`) sont résolus vers la dernière version : dès qu'Anthropic publie un nouveau modèle qui n'est pas encore activé sur votre compte cloud, une erreur survient immédiatement.

```bash
# Figer la version du modèle (évite les régressions lors de la sortie de nouveaux modèles)
export ANTHROPIC_DEFAULT_OPUS_MODEL=your-opus-model-id
export ANTHROPIC_DEFAULT_SONNET_MODEL=your-sonnet-model-id
export ANTHROPIC_DEFAULT_HAIKU_MODEL=your-haiku-model-id
```

Ces variables doivent recevoir les identifiants de modèles propres à votre fournisseur cloud (l'ARN d'Inference Profile pour Bedrock, l'ID d'endpoint du modèle pour Vertex AI), et non les noms de modèles de l'API Anthropic.

Les **permissions gérées Enterprise (Managed Permissions)** sont une fonctionnalité exclusive à l'offre Enterprise. L'équipe sécurité peut définir depuis la console d'administration ce que Claude Code est autorisé ou non à faire — par exemple interdire l'exécution de certaines commandes ou restreindre le périmètre d'accès aux fichiers. Une fois diffusées, ces règles ne peuvent pas être remplacées par la configuration locale. Si votre entreprise est soumise à des audits de sécurité stricts, cette fonctionnalité est essentielle.

**Recommandation pour l'intégration MCP** : la documentation officielle préconise de faire configurer les serveurs MCP (Model Context Protocol, un protocole standard permettant à l'IA de se connecter à des outils externes) par une équipe centrale et de versionner le fichier `.mcp.json` dans le dépôt. Ainsi, les membres de l'équipe peuvent les utiliser directement après avoir cloné le dépôt, sans configuration individuelle.

---

## 3. Retour d'expérience de hippo

> hippo : Voici quelques pièges rencontrés en conditions réelles :

### 3.1 Problèmes de certificat SSL derrière un proxy d'entreprise

En utilisant Claude Code avec Bedrock sur un réseau d'entreprise, j'ai rencontré des erreurs de certificat SSL levées par Node.js. La cause : le proxy d'entreprise utilise un certificat d'autorité (CA) auto-signé auquel Node.js ne fait pas confiance par défaut.

La solution consiste à définir le chemin vers le bundle de certificats CA de l'entreprise :

```bash
export NODE_EXTRA_CA_CERTS=/path/to/corporate-ca-bundle.pem
```

Pensez à ajouter cette variable dans votre `.bashrc` ou `.zshrc` pour la rendre persistante, sans quoi vous devrez la réexporter à chaque ouverture de terminal.

### 3.2 Modèle indisponible dans une région Bedrock

Lorsque vous utilisez Bedrock dans une région hors États-Unis, certains modèles peuvent ne pas être activés. Voici la démarche de diagnostic :

1. Exécutez d'abord `/status` dans Claude Code pour vérifier la configuration active (authentification, proxy et URL) ;
2. Activez les journaux (logs) de débogage pour inspecter la requête complète : `export ANTHROPIC_LOG=debug` ;
3. Vérifiez si la région cible dispose d'un profil d'inférence pour ce modèle : `aws bedrock list-inference-profiles --region your-region` ;
4. Si ce n'est pas le cas, basculez vers une région prise en charge (`us-east-1` ou `us-west-2` offrent généralement la meilleure disponibilité).

### 3.3 Choisir son architecture de déploiement

Au fond, le choix se résume à trois questions :

- **Disposez-vous déjà d'une infrastructure cloud ?** Si vous utilisez AWS, GCP ou Azure, passez par Bedrock, Vertex AI ou Foundry afin de réutiliser votre facturation et votre IAM existants et d'éviter des validations supplémentaires.
- **Avez-vous besoin d'un proxy d'entreprise ?** Si votre entreprise exige que tout le trafic sortant transite par un proxy, ajoutez `HTTPS_PROXY` ; sinon, inutile de compliquer la configuration.
- **Souhaitez-vous une gestion centralisée ?** Si plusieurs équipes partagent l'outil et ont besoin d'une limitation de débit et d'un suivi de consommation unifiés, déployez un LLM Gateway ; pour une petite équipe, ce n'est pas nécessaire.

---

## 4. Questions fréquentes

**Q : Comment choisir la bonne option de déploiement ?**

R : Adaptez votre choix à la taille de l'équipe et aux exigences de conformité :
- Petite équipe de moins de 5 personnes → Claude for Teams, prêt à l'emploi
- Moyenne ou grande organisation avec exigences SSO / conformité → Claude for Enterprise
- Infrastructure AWS / GCP / Azure existante → passez par le fournisseur cloud correspondant pour réutiliser IAM et le suivi des coûts
- Besoin de suivi centralisé de la consommation et de limitation de débit → ajoutez un LLM Gateway au-dessus du fournisseur cloud

**Q : Que faire face à l'erreur « on-demand throughput isn't supported » ?**

R : Le mode on-demand de Bedrock n'est pas pris en charge dans toutes les régions ni pour tous les modèles. Deux solutions existent :
- Utiliser un Inference Profile ID à la place de l'ARN direct du modèle
- Basculer vers une région compatible avec le mode on-demand (par exemple `us-east-1`)

**Q : Quels domaines faut-il autoriser dans la liste blanche réseau ?**

Si votre entreprise applique une liste blanche sur le trafic sortant, Claude Code doit pouvoir accéder aux domaines suivants :

| Domaine | Usage |
|------|------|
| `api.anthropic.com` | Endpoint de l'API Claude (connexion directe) |
| `statsig.anthropic.com` | Télémétrie et remontée des feature flags |
| `sentry.io` | Rapports d'erreurs |

Si vous passez par Bedrock, Vertex AI ou Foundry, pensez également à autoriser les domaines API du fournisseur cloud correspondant.

---

## 5. Résumé

Les options de déploiement en entreprise de Claude Code reposent fondamentalement sur la combinaison de trois briques : la **source de modèles** (Teams / Enterprise / Bedrock / Vertex / Foundry), la **couche réseau** (connexion directe / proxy d'entreprise) et la **couche applicative** (connexion directe / LLM Gateway). Une fois vos besoins en authentification, conformité et maîtrise des coûts clarifiés, le choix d'architecture devient un simple assemblage.

Et n'oubliez pas de figer les versions de modèles : c'est le piège le plus courant lors d'un déploiement via un fournisseur cloud.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Claude Code dans Slack](/fr/2026/03/07/ai-tools/official-docs/slack/)
- Article suivant : [Lecture approfondie de la doc officielle : Dépannage](/fr/2026/03/05/ai-tools/official-docs/troubleshooting/)

---

*Article basé sur la lecture approfondie de [Présentation du déploiement en entreprise - Claude Code Docs](https://code.claude.com/docs/fr/third-party-integrations)*

*Dernière mise à jour : 2026-03-31*
