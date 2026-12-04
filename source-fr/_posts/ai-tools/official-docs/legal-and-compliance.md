---
title: "Lecture approfondie de la doc officielle : Mentions légales et conformité"
date: 2026-03-02 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - Ingénierie
categories: [Outils IA]
series: claude-code
series_index: 27
description: "Lecture approfondie de la documentation officielle de Claude Code sur les mentions légales et la conformité : conditions de licence, règles d'application des accords commerciaux, exigences BAA + ZDR pour le secteur de la santé et restrictions souvent méconnues sur l'authentification et les identifiants."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/fr/legal-and-compliance
---

> 💬 hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code. Le sujet a une tonalité plutôt « juridique » et peut sembler aride au premier abord, mais si vous utilisez Claude Code en entreprise, ces règles déterminent directement si vous pouvez le déployer en toute conformité dans vos projets. Portez une attention particulière aux restrictions liées à l'authentification et aux identifiants : c'est le piège dans lequel les développeurs tombent le plus souvent.

---

## 1. De quoi s'agit-il ?

En résumé, cette page de la documentation officielle répond à une question essentielle : **quelles règles juridiques et de conformité devez-vous respecter lorsque vous utilisez Claude Code en entreprise ?**

Elle couvre quatre domaines :

1. **Conditions de licence** : quel modèle de licence régit Claude Code ? Des conditions différentes s'appliquent selon votre offre.
2. **Accords commerciaux** : quelles différences existent selon le canal d'accès utilisé (API directe, AWS Bedrock, Google Vertex) ?
3. **Conformité dans le secteur de la santé** : comment les organisations médicales peuvent-elles étendre leur BAA (Business Associate Agreement) à Claude Code ?
4. **Politique d'utilisation et sécurité** : quelles restrictions encadrent l'authentification ? Peut-on réutiliser ses identifiants dans des outils maison ? Comment signaler une vulnérabilité de sécurité ?

<!-- more -->

---

## 2. Lecture approfondie du guide officiel

### 2.1 Licence et accords commerciaux

Claude Code n'est pas un logiciel open source. Son utilisation est régie par deux ensembles de conditions distincts, selon le type de compte :

| Type d'utilisateur | Conditions applicables | Mode d'obtention |
|---|---|---|
| Utilisateurs Team, Enterprise, Claude API | [Conditions commerciales](https://www.anthropic.com/terms) | Anthropic Console ou contrat entreprise |
| Utilisateurs Free, Pro, Max | [Conditions d'utilisation grand public](https://www.anthropic.com/terms) | Connexion via claude.ai ou Claude Code |

Une notion centrale est la distinction entre **1P (First Party)** et **3P (Third Party)** :

| Mode d'accès | Terme | Explication |
|---|---|---|
| Utilisation directe de l'API Anthropic | 1P | Connexion directe à Anthropic ; régi par l'accord commercial Anthropic |
| Via AWS Bedrock | 3P | AWS agit comme intermédiaire ; régi par votre accord AWS |
| Via Google Vertex | 3P | Google agit comme intermédiaire ; régi par votre accord GCP |

> 💬 hippo : Notez que la documentation officielle ne cite explicitement que deux canaux 3P : AWS Bedrock et Google Vertex. Si vous accédez à Claude via un autre fournisseur cloud, vérifiez séparément quelles conditions s'appliquent.

**Règle clé** : sauf accord contraire entre les parties, votre accord commercial existant couvre automatiquement l'utilisation de Claude Code. Vous n'avez donc pas besoin de signer un contrat distinct uniquement pour l'adopter.

### 2.2 Conformité dans le secteur de la santé (BAA + ZDR)

Pour les clients du secteur de la santé, il s'agit d'un point de conformité déterminant.

Le **BAA (Business Associate Agreement)** est un document exigé par la réglementation HIPAA (Health Insurance Portability and Accountability Act aux États-Unis) qui encadre la manière dont un prestataire tiers traite les données de santé. Pour que le BAA couvre Claude Code, deux conditions doivent être réunies simultanément :

```yaml
# Conditions de couverture BAA pour Claude Code (traduction du texte officiel)
conditions:
  - BAA signé : Business Associate Agreement conclu avec Anthropic
  - ZDR activé : Zero Data Retention (conservation zéro des données) activé
  # Remarque : ZDR est activé au niveau de l'organisation, chaque organisation doit l'activer séparément

effect:
  - Le BAA s'étend automatiquement à Claude Code
  - Couvre le trafic API transitant par Claude Code
```

**Qu'est-ce que le ZDR ?** Le *Zero Data Retention* (zéro conservation des données) est une fonctionnalité entreprise proposée par Anthropic. Une fois activée, Anthropic ne conserve pas les données de vos requêtes API pour l'entraînement des modèles. C'est une exigence de conformité courante dans les secteurs sensibles comme la santé et la finance.

**Détail important** : le ZDR est activé au **niveau de l'organisation** (*organization-level*), et non par projet ou par utilisateur. Si votre organisation compte plusieurs équipes, il suffit d'activer le ZDR à l'échelle de l'organisation pour que toutes en bénéficient.

### 2.3 Politique d'utilisation : authentification et identifiants

> 💬 hippo : C'est la section de la documentation officielle **la plus facile à négliger, mais aussi celle qui présente le risque de non-conformité le plus élevé**. Beaucoup de développeurs ont le réflexe de réutiliser les identifiants de Claude Code dans d'autres outils, alors que les conditions d'utilisation l'interdisent explicitement.

Claude Code prend en charge deux méthodes d'authentification dont le périmètre et les restrictions sont totalement différents :

| Critère | Jeton OAuth (Free/Pro/Max) | Clé API |
|---|---|---|
| Mode d'obtention | Délivré automatiquement via la connexion claude.ai | Créée via Claude Console ou un fournisseur cloud |
| Offres éligibles | Offres Free, Pro, Max | Offres Team, Enterprise, API |
| **Périmètre autorisé** | **Uniquement Claude Code et Claude.ai** | Utilisable pour concevoir des produits et services |
| Utilisable avec l'Agent SDK | Non | Oui |
| Utilisable dans des outils maison | Non | Oui |

**Restrictions essentielles** :

1. **Les jetons OAuth sont strictement réservés à Claude Code et Claude.ai.** Vous ne pouvez pas les utiliser dans d'autres produits ou outils, y compris l'Agent SDK d'Anthropic. Il ne s'agit pas d'une simple limitation technique, mais d'une règle contractuelle ferme.

2. **Les développeurs tiers n'ont pas le droit de router les requêtes d'utilisateurs via des identifiants Free/Pro/Max.** Concrètement, vous ne pouvez pas mettre en place un service proxy intermédiaire permettant à des utilisateurs finaux d'accéder à Claude via votre compte Pro ou Max.

3. **Les développeurs qui construisent des produits doivent s'authentifier par clé API.** Si vous développez un produit qui interagit avec Claude, la bonne pratique consiste à vous connecter via des clés API plutôt que de réutiliser des identifiants OAuth grand public.

4. **Anthropic se réserve le droit d'appliquer ces restrictions** et peut prendre des mesures en cas d'infraction sans préavis.

---

## 3. Retours d'expérience de hippo

> 💬 hippo : Voici quelques observations et retours terrain tirés de mon utilisation de Claude Code en contexte d'entreprise.

### 3.1 Vérifier la source de l'API dès le processus d'achat

J'ai participé à un projet où l'équipe devait confirmer, lors de la revue des achats, par quel canal passait le trafic API de Claude Code. Ce point détermine directement l'accord commercial applicable : si l'entreprise dispose déjà d'un accord entreprise avec AWS, utiliser Claude Code via Bedrock évite d'avoir à négocier un accord séparé avec Anthropic.

**Recommandation** : durant le processus d'achat, commencez par vérifier si l'accès API se fait en direct (1P) ou via un fournisseur cloud (3P), puis confirmez la version de l'accord commercial qui s'applique. En pratique, les équipes techniques et achats doivent valider ce point ensemble.

### 3.2 Les risques réels d'une violation d'authentification

J'ai déjà vu un cas concret : une personne avait extrait le jeton OAuth d'un compte Pro pour l'intégrer dans un outil d'automatisation interne, afin que toute l'équipe partage ce même jeton pour appeler Claude. L'astuce peut sembler « maline », mais elle enfreint les Conditions d'utilisation grand public, qui limitent strictement l'usage des jetons OAuth à Claude Code et Claude.ai.

**Conséquence** : Anthropic est en droit de suspendre les comptes contrevenants sans préavis. Pour un utilisateur Pro ou Max, cela signifie perdre à la fois l'accès à son abonnement et l'intégralité de son historique de conversations.

**Bonne pratique** : un usage en équipe doit passer par une offre Team ou Enterprise avec une authentification par clé API. Gardez les comptes personnels strictement pour un usage individuel.

### 3.3 Checklist de conformité avant déploiement en secteur sensible

Si vous travaillez dans la santé ou la finance, passez en revue chaque élément ci-dessous avant de déployer Claude Code :

```markdown
## Résumé conformité Claude Code (à transmettre à l'équipe conformité)

**Fournisseur** : Anthropic PBC
**Modèle de licence** : Conditions commerciales de service (non open source)
  - Utilisateurs Team/Enterprise/API → Conditions commerciales Anthropic
  - Utilisateurs Free/Pro/Max → Conditions grand public Anthropic
**Rétention des données** : Zero Data Retention pris en charge (compte entreprise requis, activé par organisation)
**Certifications sécurité** : SOC 2 Type II et autres (voir trust.anthropic.com)
**Signalement de failles** : Programme de bug bounty HackerOne
**Restrictions d'usage** :
  - Les jetons OAuth sont strictement réservés à Claude Code et Claude.ai
  - Tout produit bâti dessus doit utiliser une authentification par clé API
  - Interdiction de router des requêtes via les identifiants Pro/Max d'un utilisateur
```

---

## 4. Questions fréquentes

**Q : Je suis développeur indépendant, dois-je vraiment m'en soucier ?**

R : Les conditions d'utilisation s'appliquent tout de même, mais le point le plus important pour vous concerne la restriction sur les jetons OAuth. Ne réutilisez pas vos identifiants de connexion dans des outils maison ou d'autres projets : même si cela fonctionne techniquement, c'est contraire aux Conditions d'utilisation grand public.

**Q : Comment activer le ZDR ?**

R : Le ZDR (*Zero Data Retention*) est une fonctionnalité entreprise qui nécessite de contacter l'équipe commerciale d'Anthropic pour être activée. Il s'active au niveau de l'organisation et n'est pas proposé par défaut sur les comptes individuels classiques.

**Q : Puis-je utiliser mon jeton OAuth Claude Code dans un outil maison ?**

R : Non. Les jetons OAuth sont strictement réservés à Claude Code et Claude.ai ; les utiliser dans un autre outil (y compris l'Agent SDK) constitue une violation claire des conditions. Pour construire un produit, utilisez une clé API.

**Q : En passant par AWS Bedrock ou Google Vertex, les données transitent-elles quand même par Anthropic ?**

R : Oui, les requêtes API de Claude Code finissent toujours par atteindre les services d'Anthropic. En revanche, les conditions commerciales applicables sont celles de votre contrat avec le fournisseur cloud, et non un accord signé directement avec Anthropic.

**Q : Comment signaler une vulnérabilité de sécurité ?**

R : Soumettez votre signalement via la page [HackerOne](https://hackerone.com/anthropic-vdp) d'Anthropic. Ne divulguez pas la faille publiquement : passer par le programme officiel de bug bounty garantit une divulgation coordonnée et vous rend éligible à une récompense.

---

## 5. Résumé

Le cadre juridique et de conformité de Claude Code se résume en trois points : deux ensembles de conditions correspondant à deux catégories de comptes, une couverture automatique par votre accord commercial existant sans contrat supplémentaire, et la combinaison BAA + ZDR pour la conformité dans le secteur de la santé. Pourtant, la règle la plus facile à oublier — à savoir que les jetons OAuth sont exclusivement autorisés dans Claude Code et Claude.ai, et nulle part ailleurs — est précisément celle qui expose au risque d'infraction le plus élevé.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Étendre Claude Code](/fr/2026/03/03/ai-tools/official-docs/features-overview/)
- Article suivant : [Lecture approfondie de la doc officielle : Scheduled Tasks — Exécuter des prompts de façon planifiée](/fr/2026/03/27/ai-tools/official-docs/scheduled-tasks/)

---

*Article basé sur la lecture approfondie de [Mentions légales et conformité](https://code.claude.com/docs/fr/legal-and-compliance)*

*Dernière mise à jour : 2026-03-31*
