---
title: "Lecture approfondie de la doc officielle : Claude Code dans Slack"
date: 2026-03-07 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP et intégration d'outils
categories: [Outils IA]
series: claude-code
series_index: 22
description: "Mentionnez directement @Claude dans Slack pour lui demander d'écrire du code, corriger des bugs ou créer une PR. Cet article détaille la détection automatique d'intention, l'architecture collaborative Slack/Web, la collecte de contexte et les pièges rencontrés en pratique."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/fr/slack
---

> 💬 hippo : Cet article fait partie de la série de lectures approfondies de la documentation officielle de Claude Code.

---

## 1. De quoi s'agit-il ?

Imaginez la scène : vous discutez d'un bug avec des collègues dans un canal Slack et, au fil de l'échange, vous réalisez qu'il faut modifier le code. Avec le workflow classique, il faut ouvrir son IDE, retrouver le fichier, éditer le code puis soumettre une PR — comptez facilement une bonne dizaine de minutes.

Désormais, il suffit d'écrire dans Slack `@Claude ajoute un champ email dans user.ts`. Claude analyse automatiquement votre message, identifie qu'il s'agit d'une tâche de développement, crée une Code Session (une session de développement indépendante) sur `claude.ai/code`, effectue les modifications demandées, puis vous mentionne une fois le travail terminé en joignant des boutons d'action.

C'est précisément le positionnement de **Claude Code in Slack** : **Slack sert de point d'entrée pour déléguer les tâches et de panneau de notifications, tandis que le véritable travail de développement s'exécute sur l'interface Web de `claude.ai/code`**. La répartition des rôles est limpide : Slack reçoit vos instructions et renvoie les résultats, tandis que le Web exécute les modifications et affiche le diff complet.

La documentation officielle met en avant 4 cas d'usage typiques :

| Cas d'usage | Scénario |
|---|---|
| Investigation et correction de bugs | Demander directement à Claude de localiser et corriger un problème depuis le fil de discussion du bug |
| Corrections rapides en revue de code | Repérer un point à ajuster lors d'une revue de PR et demander directement à Claude d'appliquer la modification |
| Débogage collaboratif | Faire intervenir Claude dans une discussion d'équipe pour analyser le problème et écrire le correctif |
| Exécution de tâches en parallèle | Mentionner `@Claude` plusieurs fois simultanément pour lancer plusieurs sessions indépendantes en parallèle |

<!-- more -->

---

## 2. Lecture approfondie du guide officiel

### 2.1 Workflow principal et détection automatique

L'ensemble du flux se déroule en 6 étapes :

```text
1. Vous assignez une tâche à @Claude dans Slack
   ↓
2. Claude analyse l'intention du message
   ↓
3. Identifiée comme tâche de code → crée une Session sur claude.ai/code
   ↓
4. Claude travaille dans la Session, Slack reçoit les mises à jour
   ↓
5. Une fois fini, il vous @mentionne avec des boutons d'action
   ↓
6. Vous cliquez pour relire/créer une PR, ou continuer sur le Web
```

Le **mécanisme de détection automatique** est la clé de voûte de ce fonctionnement. Lorsque vous mentionnez `@Claude`, votre message n'est pas simplement transféré tel quel vers l'interface Web ; Claude commence par en analyser le contenu :

- **Classé comme tâche de développement** : par exemple « ajoute des logs dans auth.ts » ou « corrige le bug de pointeur nul dans la fonction login » — des demandes qui contiennent explicitement un nom de fichier, un nom de fonction ou des verbes liés à la modification de code. Claude redirige automatiquement la demande vers le Web pour créer une Code Session.
- **Classé comme question générale** : par exemple « Claude, entre Go et Rust, lequel est le plus adapté pour écrire une CLI ? » — il s'agit d'une question de connaissance générale, auquel cas Claude répond directement dans Slack en tant qu'assistant conversationnel.

**La détection automatique n'est toutefois pas infaillible.** Il arrive que vous souhaitiez confier une tâche de code à Claude, mais qu'il l'interprète comme une simple discussion : c'est précisément le rôle du bouton **Retry as Code**. En cliquant dessus, vous forcez Claude à retraiter le message comme une tâche de développement et à ouvrir une session sur le Web.

```slack
# Détecté automatiquement comme tâche de codage (nom de fichier + verbe d'action)
@Claude Aide-moi à ajouter une validation de user_id dans api/handler.go et renvoyer 400 s'il est vide

# Détecté automatiquement comme discussion (simple question de connaissance)
@Claude Quelles sont les bonnes pratiques d'error handling en Go ?

# Déclenchement manuel en tâche de codage (quand l'intention est ambiguë)
@Claude Aide-moi à traiter le problème dont on vient de discuter
→ Claude a répondu en mode discussion ? Clique sur "Retry as Code" pour forcer une tâche de codage
```

> 💬 hippo : On passe très facilement à côté du bouton **Retry as Code**. Si vous êtes certain que votre demande relève du développement mais que Claude se contente d'une réponse textuelle, inutile de tout retaper : essayez d'abord ce bouton.

### 2.2 Prérequis et configuration initiale

Tout le monde ne peut pas utiliser cette intégration immédiatement. Vous devez remplir les 4 prérequis suivants :

| Prérequis | Détails |
|---|---|
| Offre Claude | Pro, Max, Teams ou Enterprise (incluant une licence Claude Code éligible) |
| Claude Code sur le Web | L'accès à `claude.ai/code` doit déjà être activé |
| Connexion d'un compte GitHub | Au moins un dépôt GitHub authentifié doit être connecté à Claude Code |
| Authentification Slack | Votre compte Slack doit être relié à votre compte Claude via l'application Claude |

Voici les étapes de configuration :

**Étape 1 : Installer l'application Claude**

Demandez à un administrateur de votre espace de travail Slack de rechercher « Claude » dans le Slack App Directory et de l'installer.

**Étape 2 : Connecter votre compte (App Home)**

```bash
# Actions dans Slack
1. Barre latérale gauche → Apps → Claude
2. Ouvrir l'onglet Claude App Home
3. Cliquer sur le bouton "Connect Account"
4. Le navigateur redirige vers claude.ai, se connecter et autoriser
5. Revenir dans Slack et vérifier que l'état affiche "Connected"
```

> 💬 hippo : L'onglet App Home ne sert pas uniquement à la connexion initiale : c'est aussi le premier endroit à vérifier en cas de dysfonctionnement. Dès qu'un souci survient, commencez par contrôler l'état de connexion ici.

**Étape 3 : Activer la version Web et connecter un dépôt**

Ouvrez `claude.ai/code` et vérifiez que la page se charge correctement. Rendez-vous ensuite dans `Settings → Repositories` pour connecter au moins un dépôt GitHub.

**Étape 4 : Inviter Claude dans vos canaux**

Installer l'application ne lui donne pas automatiquement accès à tous les canaux ; il faut l'inviter explicitement :

```slack
/invite @Claude
```

Mentionner `@Claude` ne déclenche une Code Session que dans les canaux que Claude a rejoints.

### 2.3 Collecte de contexte et sélection du dépôt

Comment Claude comprend-il votre besoin ? Il s'appuie sur deux modes de collecte de contexte.

**Mode fil de discussion (thread)** : lorsque vous mentionnez `@Claude` à l'intérieur d'un fil, il lit l'historique complet des échanges de ce fil. C'est le mode recommandé : discutez du problème dans un thread pour accumuler le contexte, puis mentionnez `@Claude` à la fin pour lancer la tâche.

```slack
👤 Collègue A : Cette API renvoie 500, les logs montrent que user_id est vide
👤 Collègue B : /api/user/:id ne valide probablement pas les paramètres
👤 Vous : @Claude Aide-moi à ajouter une validation de user_id dans api/handler.go,
        et renvoie 400 s'il est vide au lieu de continuer à interroger la base
```

Claude exploite alors le contexte (« erreur 500 », « `user_id` vide », « validation de paramètre ») pour écrire une vérification fidèle à ce qui a été décidé dans la discussion.

**Mode canal** : si vous mentionnez `@Claude` directement dans un canal (hors fil), il parcourt les messages récents du canal pour en extraire le contexte pertinent. Ce mode reste moins précis que le mode fil de discussion et convient surtout aux tâches simples.

**Sélection automatique du dépôt** : Claude choisit automatiquement le dépôt correspondant au contenu de l'échange. Si plusieurs dépôts correspondent, une liste déroulante s'affiche pour vous laisser trancher. Vous pouvez aussi indiquer explicitement le nom du dépôt afin d'éviter toute erreur :

```slack
@Claude Dans le dépôt myorg/web-admin, ajoute des logs à la fonction login dans auth.ts,
enregistre le nom d'utilisateur, l'heure de connexion et l'adresse IP au niveau info de winston, et ne crée pas de PR une fois terminé
```

### 2.4 Permissions, boutons d'action et comparaison Slack vs Web

**Contrôle des permissions par utilisateur** : chaque session s'exécute sous votre propre compte Claude ; sa consommation est décomptée de votre quota personnel, elle n'accède qu'aux dépôts que vous avez connectés et son historique apparaît dans `claude.ai/code`. Les administrateurs contrôlent le périmètre d'utilisation en choisissant dans quels canaux Claude est autorisé à entrer.

**Les 4 boutons d'action en détail** :

| Bouton | Fonction | Cas d'utilisation |
|---|---|---|
| **View Session** | Ouvre la session Claude Code complète dans le navigateur | Examiner tout le travail effectué, consulter le diff complet, poursuivre la conversation ou soumettre d'autres demandes |
| **Create PR** | Crée directement une pull request à partir des changements de la session | Soumettre rapidement la PR une fois les modifications validées |
| **Retry as Code** | Relance de force la demande en tant que tâche de développement | Quand Claude a d'abord répondu comme un assistant conversationnel alors que vous vouliez une session de code |
| **Change Repo** | Bascule vers un autre dépôt | Quand Claude a choisi le mauvais dépôt : affiche la liste déroulante des dépôts connectés |

**Que peut-on faire côté Slack vs côté Web ?** C'est le point essentiel pour bien appréhender cette intégration :

| Capacité | Côté Slack | Côté Web (`claude.ai/code`) |
|---|---|---|
| Lancer une tâche de développement | Oui (`@Claude`) | Oui |
| Suivre l'avancement | Mises à jour d'état synthétiques | Exécution complète en temps réel |
| Consulter les modifications de code | Résumé textuel | Diff complet + comparaison fichier par fichier |
| Poursuivre la conversation | Redirection requise | Poursuite directe |
| Créer une PR | Via un bouton | Configuration complète de la PR |
| Modifier le code | Non pris en charge | Édition directe |

> 💬 hippo : En résumé, Slack ne permet que de « déléguer la tâche » et de « cliquer sur des boutons ». Pour voir exactement quel code a été modifié, le passage par l'interface Web est incontournable.

**Limitations actuelles** :

| Limitation | Description |
|---|---|
| GitHub uniquement | Seuls les dépôts GitHub sont pris en charge pour le moment (pas encore de GitLab ni de Bitbucket) |
| Une seule PR par session | Chaque session ne peut créer qu'une seule pull request |
| Limites de débit (rate limits) | Les sessions consomment les limites de débit de votre offre Claude personnelle |
| Accès Web obligatoire | Les utilisateurs ne disposant pas d'un accès à Claude Code sur le Web ne reçoivent que des réponses de chat standard |

---

## 3. Retours d'expérience d'hippo

> 💬 hippo : Voici quelques pièges rencontrés lors de mon utilisation quotidienne :

### 3.1 Piège sur la sélection de dépôt

J'ai plusieurs projets frontend aux noms très proches (`web-app`, `web-admin`, `web-mobile`). Quand je demandais dans Slack de « modifier le projet web », Claude se trompait régulièrement de dépôt.

La solution consiste à **indiquer le nom complet `org/repo-name` dans la demande** :

```slack
# ❌ Risque de mauvaise sélection
@Claude Modifie la page de connexion du projet web

# ✅ Spécifié explicitement
@Claude Dans le dépôt myorg/web-admin, modifie la logique de validation de la page de connexion
```

### 3.2 Perte de contexte dans les longs fils

Dans un fil de discussion sur un bug contenant plus de 50 messages, mentionner `@Claude` m'a montré qu'il semblait ne lire qu'une partie des premiers échanges, aboutissant à un correctif totalement hors sujet.

La solution est d'**inclure les informations clés directement dans votre message**, sans compter sur lui pour reconstituer tout l'historique :

```slack
# ❌ Dépend du contexte historique
@Claude Aide-moi à corriger ce bug

# ✅ Inclure les informations clés dans la demande
@Claude Aide-moi à corriger le bug de pointeur nul dans user.service.ts : le problème vient de
getUserById qui ne gère pas id == null et devrait renvoyer 404 au lieu de lever une exception
```

### 3.3 Mes recommandations

**1. Tâches courtes : délégation dans Slack + revue sur le Web ; tâches longues : directement sur le Web**

Modifier une ligne de configuration ou ajouter un champ se prête très bien à Slack. En revanche, pour refactoriser un module ou développer une nouvelle fonctionnalité, passez directement sur l'interface Web. La règle simple : si votre besoin tient clairement dans un seul message, utilisez Slack ; s'il exige plusieurs allers-retours pour être cadré, le Web sera bien plus efficace.

**2. Définir clairement les critères de réussite**

Précisez à Claude le livrable attendu plutôt que de formuler une consigne vague :

```slack
# ❌ Vague
@Claude Ajoute des logs

# ✅ Précis
@Claude Ajoute des logs à la fonction login dans auth.ts pour enregistrer le nom d'utilisateur, l'heure de connexion
et l'adresse IP au niveau info de winston, et ne crée pas de PR une fois terminé
```

**3. Prendre le réflexe de cliquer sur View Session**

Slack n'affiche qu'un résumé du type « J'ai terminé xxx », sans montrer précisément quels fichiers ont été touchés. Dès que la notification de fin arrive, cliquez sur **View Session** pour inspecter le diff complet et vérifier que les modifications correspondent à vos attentes avant d'ouvrir la PR.

---

## 4. Questions fréquentes et dépannage

### 4.1 La session ne démarre pas

**Symptôme** : après avoir mentionné `@Claude`, vous ne recevez qu'une réponse de chat classique et aucune Code Session n'est créée.

| Cause | Étape de diagnostic | Solution |
|---|---|---|
| Connexion interrompue | Ouvrir l'onglet App Home de Claude pour vérifier le statut | Si « Connect Account » s'affiche, reconnecter le compte |
| Absence d'accès Web | Ouvrir `claude.ai/code` | En cas d'erreur 403 ou d'invitation à passer à une offre payante, vérifier que l'abonnement inclut l'accès Code |
| Aucun dépôt connecté | `claude.ai/code → Settings → Repositories` | Vérifier qu'au moins un dépôt est connecté |
| Erreur de détection d'intention | Examiner le type de réponse renvoyé par Claude | Cliquer sur **Retry as Code** pour forcer l'exécution en tâche de développement |

### 4.2 Erreurs d'authentification

**Symptôme** : un message signale un échec d'authentification et la session ne peut pas être créée.

```bash
# Étapes de dépannage
1. Ouvrir Slack → Apps → Claude → App Home
2. Cliquer sur Disconnect pour se déconnecter
3. Rafraîchir la page
4. Cliquer sur Connect Account pour se reconnecter
5. Vérifier dans le navigateur que le bon compte Claude est connecté
6. Si le problème persiste, vérifier claude.ai → Settings → Plan pour confirmer les droits de l'abonnement
```

> 💬 hippo : Les utilisateurs multi-comptes tombent souvent dans ce piège : le navigateur est connecté au compte personnel alors que Slack est relié au compte professionnel. Assurez-vous d'utiliser le même compte des deux côtés.

### 4.3 Dépôt absent ou mauvais dépôt sélectionné

| Problème | Solution |
|---|---|
| Le dépôt n'apparaît pas dans la liste | Aller dans `Settings → Repositories` sur `claude.ai/code` pour connecter ce dépôt |
| Le dépôt est connecté mais n'apparaît pas | Déconnecter puis réautoriser le compte GitHub |
| Claude a choisi le mauvais dépôt | Cliquer sur le bouton **Change Repo** pour le sélectionner manuellement |
| Erreurs de sélection répétées | Préciser explicitement le nom complet du dépôt dans la demande : `@Claude dans org/repo-name ...` |

### 4.4 Autres questions fréquentes

**Q : Peut-on exécuter plusieurs tâches en parallèle ?**

R : Oui. Chaque requête `@Claude` crée une session indépendante sans interférence avec les autres, ce qui est idéal pour traiter plusieurs petites modifications en parallèle.

**Q : Que faire si une session expire ?**

R : Les sessions expirées restent consultables dans l'historique de `claude.ai/code`. Vous pouvez revoir les modifications effectuées auparavant et même poursuivre la conversation depuis l'interface Web.

**Q : Les membres de mon équipe peuvent-ils voir mes sessions ?**

R : Avec les offres Teams et Enterprise, les sessions sont automatiquement visibles par l'organisation. Avec une offre individuelle, les sessions restent privées.

---

## 5. Résumé

La valeur essentielle de Claude Code in Slack est d'**abaisser la barrière d'entrée pour lancer une tâche de développement** : vous déléguez le travail directement là où vous discutez du bug, sans changer d'outil ni ouvrir votre IDE.

Retenez trois règles clés :
1. **Spécifiez explicitement le dépôt et les fichiers**, pour éviter que Claude ne se trompe de cible ;
2. **Mettez suffisamment de contexte dans votre message**, sans dépendre uniquement de l'historique ;
3. **Relisez les modifications sur le Web**, en réservant Slack aux résumés et aux boutons d'action.

---

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Article précédent : [Lecture approfondie de la doc officielle : Claude Code GitLab CI/CD](/fr/2026/03/08/ai-tools/official-docs/gitlab-ci-cd/)
- Article suivant : [Lecture approfondie de la doc officielle : Présentation du déploiement en entreprise](/fr/2026/03/06/ai-tools/official-docs/third-party-integrations/)

---

*Article basé sur la lecture approfondie de [Claude Code in Slack - Documentation officielle](https://code.claude.com/docs/fr/slack)*

*Dernière mise à jour : 2026-03-31*
