---
title: "Dérapages avec Claude Code : ces moments qui rendent fou"
date: 2026-04-07 10:30:00
updated: 2026-04-07 10:30:00
tags:
  - Claude Code
  - Ingénierie
categories:
  - Outils IA
series: claude-code-advanced
series_index: 1
description: "Six incidents réels rencontrés avec Claude Code, chacun accompagné d'une analyse de la cause racine, de configurations de prévention prêtes à copier et de commandes de secours. De quoi éviter la moitié des pièges dès le départ."
cover: /img/covers/claude-practice.webp
---

En quelques mois d'utilisation quotidienne de Claude Code, j'ai rencontré six catégories typiques d'incidents : supprimer le mauvais fichier, modifier le mauvais fichier, laisser fuiter un secret, partir dans une boucle infinie, faire dérailler un traitement par lots et travailler dans le mauvais projet. Aucun de ces cas n'était un accident isolé : ce sont des schémas qui reviennent systématiquement tant qu'on n'a pas posé de garde-fous.

Cet article reprend chaque scénario un par un, en analyse la cause et fournit des **configurations de prévention prêtes à copier-coller**. L'objectif : que vous puissiez intégrer directement ces protections dans vos projets et éviter d'emblée la moitié des pièges.

<!-- more -->

---

## 1. Dérapages sur les fichiers : suppression involontaire et mauvais projet

### Incident 1 : Claude supprime ce qu'il ne fallait surtout pas toucher

Lorsque j'ai demandé à Claude de nettoyer les « fichiers inutilisés » d'un projet, il a exécuté `rm -rf` sur un répertoire de configuration. Comme le nom du dossier contenait `deprecated`, Claude l'a jugé « supprimable » — mais ce répertoire renfermait un fichier de surcharge locale que j'entretenais à la main.

**Commande de secours** : heureusement, le contenu avait été commité auparavant ; une seule commande a suffi pour le récupérer :

```bash
# Restaurer un fichier ou répertoire supprimé par erreur
git restore path/to/deleted-file
# Ou restaurer un répertoire entier
git restore path/to/deprecated-config/
```

**Prévention** : intercepter les commandes dangereuses avec un Hook `PreToolUse`. Ajoutez ceci dans `.claude/settings.json` :

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "cat /dev/stdin | jq -r '.tool_input.command // empty' | grep -qP 'rm\\s+(-[a-zA-Z]*[rRf][a-zA-Z]*\\s+|.*--recursive)|find\\s+.*-delete|git\\s+clean\\s+.*-[a-zA-Z]*[fd]' && echo 'BLOCKED: dangerous delete command detected' >&2 && exit 2; exit 0"
          }
        ]
      }
    ]
  }
}
```

Ainsi, toute tentative d'exécuter `rm -rf`, `rm -r` / `rm -R`, `find -delete` ou `git clean -fdx` est bloquée net par `exit 2` (attention : seul le code de sortie `2` interrompt l'exécution et renvoie le motif écrit sur `stderr` à Claude ; `exit 1` fait uniquement office d'avertissement non bloquant). Vous pouvez aussi combiner ce Hook avec des règles `permissions.deny` dans `.claude/settings.json` (évaluées dans l'ordre `deny → ask → allow`) pour une double protection.

En complément, ajoutez une règle stricte dans `CLAUDE.md` :

```yaml
# À ajouter dans CLAUDE.md :
- Toute opération irréversible exige une confirmation (suppression, écrasement de contenu irrécupérable)
```

### Incident 2 : travailler dans le mauvais répertoire projet

J'avais deux terminaux ouverts en parallèle : l'un sur le dépôt du blog, l'autre sur un projet professionnel. J'ai lancé Claude dans la mauvaise fenêtre, et il a consciencieusement créé les fichiers du blog à l'intérieur du projet pro.

**Prévention** : indiquez clairement le nom du projet tout en haut de `CLAUDE.md`, afin que Claude le lise dès le démarrage et s'y réfère régulièrement :

```yaml
# En tête de CLAUDE.md :
# Nom du projet : Blog Technique d'Hippo (hippo0913.github.io)
# Chemin local : ~/hippo/blog/hippo0913.github.io
```

Prenez également l'habitude de vérifier votre répertoire courant avant de lancer Claude :

```bash
# Vérifier le répertoire courant avant de lancer claude
pwd && ls package.json _config.yml 2>/dev/null && claude
```

---

## 2. Dérapages de gestion de session : saturation du contexte et boucle infinie

### Incident 3 : saturation du contexte et « éditions fantômes »

Au cours d'une longue session, j'ai demandé à Claude de modifier un fichier de configuration A : il a écrit les changements dans le fichier B. Après plusieurs dizaines de tours d'échange, il avait « oublié » sur quel fichier nous étions censés intervenir.

**Comment repérer que le contexte approche de la limite** : la barre d'état de Claude Code affiche le pourcentage d'occupation du contexte. Au-delà de 70 %, il est temps de compresser ou d'ouvrir une nouvelle session.

**Commandes clés** :

```bash
# Contexte à 50-70 % : compacter en conservant les informations clés
/compact

# Contexte au-delà de 70 % : vider directement et démarrer une nouvelle session
/clear
```

Autre réflexe très efficace : **indiquer le chemin complet des fichiers dans le prompt**. Comparons deux formulations :

```bash
# Source d'erreur : dire simplement "modifie ce fichier de config"
"Change le port dans le fichier de configuration en 8080"

# Fiable : indiquer le chemin complet
"Modifie /home/user/hippo/blog/hippo0913.github.io/_config.yml pour passer port de 4000 à 8080"
```

### Incident 4 : Claude coincé dans une boucle infinie

J'ai demandé à Claude de corriger un test en échec. Il a enchaîné : recherche → édition → test → échec → recherche → édition ailleurs → test → nouvel échec… pendant 8 tours d'affilée, corrigeant à chaque fois un détail périphérique sans jamais s'attaquer à la cause racine.

**Prévention** : plafonner le nombre de tours dès le lancement :

```bash
# Limiter une tâche non interactive à 10 tours d'appels d'outils max (--max-turns s'utilise avec -p)
claude -p --max-turns 10 "Corriger l'échec de test dans src/auth.test.ts"
```

Guidez-le en parallèle dans le prompt pour qu'il diagnostique avant de modifier le code :

```text
Corrige les tests en échec dans src/auth.test.ts. Consignes :
1. Lis d'abord le fichier de test et le code testé pour identifier la cause racine
2. Si les tests échouent encore après 3 tentatives consécutives, arrête-toi et présente ton analyse avant d'aller plus loin
3. Corrige la cause racine, pas les symptômes
```

---

## 3. Dérapage de sécurité : fuite de secrets

### Incident 5 : pousser des clés secrètes sur GitHub

J'ai demandé à Claude d'écrire un script de notification Feishu : il a codé en dur l'URL du webhook directement dans le code source, puis a exécuté `git push`. Comme `.gitignore` ne couvrait que `.env`, le secret écrit dans un fichier `.js` est passé entre les mailles du filet.

**À ne pas faire vs bonne pratique** :

```javascript
// Incorrect : URL du webhook codée en dur
const FEISHU_WEBHOOK = "https://open.feishu.cn/open-apis/bot/v2/hook/xxxxxxxx";

// Correct : lecture depuis une variable d'environnement
const FEISHU_WEBHOOK = process.env.FEISHU_WEBHOOK_URL;
if (!FEISHU_WEBHOOK) {
  console.error("Variable d'environnement FEISHU_WEBHOOK_URL manquante");
  process.exit(1);
}
```

**Règles de sécurité dans `CLAUDE.md`** — les écrire noir sur blanc est bien plus fiable que d'espérer que Claude y pense tout seul :

```yaml
## Règles de sécurité
- Tous les secrets, tokens et URL de webhook doivent provenir de variables d'environnement, jamais codés en dur
- Interdit d'ajouter .env, credentials.json, etc. dans git
- Vérifier git diff avant tout push pour s'assurer de l'absence de données sensibles
```

**Commande de vérification avant push** :

```bash
# Vérifier avant le push si les derniers changements contiennent des données sensibles
git --no-pager diff HEAD~1 | grep -iE '(api_key|secret|token|password|webhook)' && echo "WARNING: Contient peut-être des données sensibles !" || echo "OK"
```

---

## 4. Dérapage d'orchestration : tâches par lots avec des Subagents

### Incident 6 : état incohérent après un traitement par lots

Lorsque j'ai utilisé des Subagents pour réécrire 20 articles en parallèle, plusieurs agents ont échoué à cause de la limitation de débit (rate limiting) de l'API (erreur `429`). L'orchestrateur n'ayant pas géré ces échecs partiels, le dépôt s'est retrouvé à moitié en ancienne version et à moitié en nouvelle version.

**Prévention n° 1 : un fichier de suivi d'avancement**. Enregistrez l'état de chaque sous-tâche au format JSON :

```json
{
  "tasks": [
    {"file": "article-01.md", "status": "completed", "score": 85},
    {"file": "article-02.md", "status": "failed", "error": "429 rate limit", "retry_count": 0},
    {"file": "article-03.md", "status": "pending"}
  ],
  "updated_at": "2026-04-07T10:30:00Z"
}
```

**Prévention n° 2 : expliciter la politique de gestion d'erreur dans le prompt d'orchestration** :

```text
Exécute la réécriture d'articles par lots. Règles :
- Maximum 3 articles par lot, terminer le lot en cours avant de lancer le suivant
- Échec sur un article : marquer comme failed et passer au suivant sans réessayer
- Échec du lot entier (ex. 429) : attendre 30 s puis réessayer une fois ; arrêter si nouvel échec
- Mettre à jour le fichier d'avancement .claude/progress.json après chaque article
```

**Prévention n° 3 : découper l'exécution en petits lots** :

```bash
# Exécuter par lots de 3 pour éviter le rate limiting
for i in {1..7}; do
  claude -p --max-turns 15 "Traiter le lot $i de réécriture d'articles en suivant .claude/progress.json"
  sleep 60
done
```

---

## 5. Synthèse : antisèche de prévention

| Incident | Cause racine | Commande / action de secours | Configuration de prévention |
|------|------|----------|----------|
| 1. Suppression involontaire | Analyse trop superficielle | `git restore <path>` | Hook `PreToolUse` bloquant `rm -rf` |
| 2. Mauvais projet | Confusion de répertoire de travail | Supprimer les fichiers erronés | Nom du projet dans `CLAUDE.md` + vérification `pwd` |
| 3. Éditions fantômes | Saturation du contexte | Corriger manuellement le mauvais fichier | `/compact` + chemins complets dans le prompt |
| 4. Boucle infinie | Correction des symptômes sans traiter la cause | Interrompre avec `Esc` | Prompt imposant une analyse de cause racine |
| 5. Fuite de secrets | Manque de garde-fous de sécurité | Révoquer et renouveler le secret immédiatement | Variables d'environnement + contrôle `git diff` |
| 6. Lot incohérent | Absence de gestion d'erreurs | Revenir en arrière via le fichier d'avancement | Lots de 3 articles + fichier d'avancement JSON |

Le point commun de tous ces incidents : **le problème ne vient pas des capacités de Claude, mais de l'absence de contraintes explicites**. L'article suivant se penche sur la gestion du contexte dans les tâches longues, afin d'éviter les « éditions fantômes » et l'oubli progressif des règles.

---

## Navigation dans la série

- Sommaire : [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Article suivant : [Contexte saturé : guide de survie pour les tâches longues avec Claude Code](/fr/2026/04/07/ai-tools/claude-code-pitfalls-context-management/)
