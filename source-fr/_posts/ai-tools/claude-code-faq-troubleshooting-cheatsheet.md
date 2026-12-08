---
title: "FAQ dépannage Claude Code : authentification, MCP, Hooks et gestion du contexte"
date: 2026-12-08 13:30:00
updated: 2026-12-08 13:30:00
tags:
  - Claude Code
  - Ingénierie
  - Workflow et prise en main
categories:
  - Outils IA
description: "Aide-mémoire pour 6 pannes fréquentes de Claude Code : auth 401 et proxy, contexte saturé, MCP déconnecté ou stdout pollué, Hooks muets ou en boucle, permissions et Subagents en parallèle."
cover: /img/ai-tools/claude-code-faq-cover.webp
---

Lorsqu'on utilise **Claude Code** intensivement au quotidien sur de vrais dépôts, ce qui casse le rythme n'est généralement pas l'écriture du code, mais six incidents récurrents : erreur 401 à la connexion, pertes de mémoire en longue session, serveur MCP déconnecté, Hook inactif ou bloqué en boucle, spam de confirmations et fichiers écrasés en parallèle.

Pas de tutoriel d'initiation ici : uniquement une fiche de dépannage **Symptôme → Conclusion → Commandes prêtes à copier**. En cas d'incident, utilisez le tableau de routage ci-dessous pour isoler la cause en 30 secondes, puis suivez les liens en fin de section si vous voulez creuser les mécanismes internes.

<!-- more -->

---

## 1. Comment localiser la cause d'une erreur en 30 secondes ?

Ne réinstallez pas tout et ne supprimez pas votre configuration à l'aveugle. Commencez par exécuter `claude doctor`, puis sautez directement à la section correspondant au symptôme observé :

| Symptôme observé | Première commande à lancer | Section à consulter |
| :--- | :--- | :--- |
| Démarrage bloqué, erreur 401/403, commande introuvable | `claude doctor` + `env \| grep -iE 'ANTHROPIC\|PROXY'` | Section 2 : Authentification et réseau |
| Qualité en baisse, règles oubliées, tokens qui explosent | Lancer `/context` et `/cost` dans la session | Section 3 : Maîtrise du contexte |
| MCP renvoie `Connection closed` ou démarre très lentement | `claude mcp list` + lancer le serveur hors client | Section 4 : Dépannage MCP |
| Hook ne bloque pas la commande, ou `Stop` boucle sans fin | `claude --debug` + rejouer un JSON par pipe pour vérifier le code de sortie | Section 5 : Dépannage des Hooks |
| Confirmation à chaque étape, blocage sandbox ou Bash figé | Inspecter les règles `allow`/`deny` dans `settings.json` | Section 6 : Permissions et sandbox |
| Tâches parallèles écrasant le même fichier | Vérifier les frontières de fichiers des Subagents ou l'isolation worktree | Section 7 : Concurrence et choix d'outils |

---

## 2. Comment dépanner l'installation, l'authentification et les erreurs de proxy ?

**En une phrase** : neuf fois sur dix, une erreur 401/403 ne vient pas d'un compte défectueux, mais d'une ancienne variable Shell (`ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL` ou proxy mort) qui écrase votre session OAuth.

Beaucoup de développeurs viennent de se connecter avec leur abonnement Pro/Max, mais le terminal continue de signaler un solde insuffisant ou un code 401. La cause est simple : une ancienne clé API exportée dans `.bashrc` ou `.zshrc` a toujours priorité sur les identifiants de connexion interactive.

```bash
# 1. Lancer le diagnostic intégré (chemin d'installation, méthode d'auth et canal de mise à jour)
claude doctor

# 2. Vérifier si des variables d'environnement en conflit traînent dans le Shell courant
env | grep -iE 'ANTHROPIC|CLAUDE|HTTP_PROXY|HTTPS_PROXY|NO_PROXY'

# 3. Retirer les variables pour un test minimal (doit renvoyer pong avec un code de sortie 0)
env -u ANTHROPIC_API_KEY -u ANTHROPIC_BASE_URL claude -p "ping"

# 4. Activer les logs de débogage pour vérifier l'endpoint réellement contacté
claude --debug
```

| Symptôme courant | Cause racine probable | Correction la plus rapide |
| :--- | :--- | :--- |
| `401 Unauthorized` / clé API invalide | Ancienne variable `ANTHROPIC_API_KEY` écrasant OAuth | Exécuter `unset ANTHROPIC_API_KEY` puis relancer `/login` |
| Boucle infinie ou `ETIMEDOUT` / `ECONNRESET` | Le terminal contourne le proxy, ou le port proxy ne répond plus | Tester `curl -I https://api.anthropic.com` pour valider le proxy |
| `command not found: claude` | Répertoire d'installation absent de `PATH` ou conflit de versions | Lancer `which -a claude`, nettoyer les doublons et garder un seul binaire |
| Échec de validation du certificat TLS en entreprise | Proxy d'inspection remplaçant le certificat | Définir `NODE_EXTRA_CA_CERTS` sans jamais désactiver globalement la vérification TLS |

Pour les options CLI complètes et le diagnostic environnemental, consultez [Lecture approfondie de la doc officielle : Dépannage](/fr/2026/03/05/ai-tools/official-docs/troubleshooting/) et [Aide-mémoire CLI Claude Code](/fr/2026/04/03/ai-tools/claude-code-cli-cheatsheet/).

---

## 3. Comment stopper la saturation du contexte, les oublis répétés et l'explosion des tokens ?

**En une phrase** : au-delà de 60–70 % d'occupation du contexte, la précision du modèle chute nettement. Gardez `CLAUDE.md` concis, faites `/clear` en changeant de sujet, et lancez un `/compact` ciblé suffisamment tôt sur les tâches longues.

Ne vous fiez pas à une fenêtre de 200K ou 1M de tokens pour tout y déverser. En pratique, trois éléments épuisent le budget : des milliers de lignes de stack traces non tronquées, un `CLAUDE.md` encyclopédique de plusieurs centaines de lignes, et des serveurs MCP empilés dont tous les schémas sont chargés en permanence.

```bash
# Contrôler à tout moment l'occupation du contexte et le coût en session
/context     # Afficher la part du prompt système, MCP, Rules et historique
/cost        # Consulter la consommation cumulée de tokens de la session

# Lors d'un changement d'étape sur la même tâche, compresser en précisant quoi garder
/compact Conserver la liste des fichiers terminés, les décisions d'architecture actuelles et les 2 tests unitaires à corriger ; écarter les logs précédents

# En passant à une tâche sans rapport, vider complètement (plus propre et moins cher que /compact)
/clear
```

{% note info %}
Pour maîtriser le budget au quotidien, retenez trois règles : d'abord, ne gardez dans `CLAUDE.md` que les commandes de build, les lignes rouges et l'index des répertoires, en déplaçant les procédures détaillées vers des `SKILL.md` chargés à la demande (voir [7 anti-patterns à éviter dans votre CLAUDE.md](/fr/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/)) ; ensuite, tronquez le bruit des tests et journaux avec `| tail -n 80` ; enfin, déléguez l'exploration en lecture seule sur plus d'une dizaine de fichiers à un Subagent pour ne ramener qu'un résumé dans la session principale.
{% endnote %}

Retrouvez les autres signaux d'alerte dans [Contexte saturé : guide de survie pour les tâches longues avec Claude Code](/fr/2026/04/07/ai-tools/claude-code-pitfalls-context-management/).

---

## 4. Que faire si un serveur MCP ne se connecte pas, expire ou pollue le contexte ?

**En une phrase** : la panne la plus courante d'un serveur MCP `stdio` local vient de logs non JSON écrits sur `stdout`, ou de l'absence de `node`/`npx` dans le `PATH` d'un Shell non-login.

Le canal `stdio` de MCP (Model Context Protocol) réserve strictement `stdout` aux trames JSON-RPC. Un seul `console.log("ready")` imprimé au démarrage du script suffit à faire échouer le parsing et à couper la connexion côté client.

```bash
# 1. Inspecter la portée et l'état de santé de tous les serveurs MCP configurés
claude mcp list

# 2. Vérifier la commande de lancement exacte et les variables d'un serveur
claude mcp get <server-name>

# 3. Exécuter le serveur hors client pour vérifier que stdout reste propre (attente silencieuse sur stdin)
<your-mcp-command> <args> 2>/tmp/mcp-stderr.log
```

| Symptôme d'erreur | Cause typique | Solution |
| :--- | :--- | :--- |
| `Connection closed` / `Failed to parse JSON` | Le serveur écrit des logs sur `stdout`, ou `.bashrc` affiche une bannière | Rediriger les logs vers `stderr` et lancer le binaire en chemin absolu hors Shell interactif |
| `ENOENT` / `npx` ou `node` introuvable | Chemins NVM/fnm non chargés dans un Shell non-login | Mettre les chemins absolus dans `.mcp.json`, ou passer par un wrapper qui complète `PATH` |
| `.mcp.json` du projet configuré mais inactif | Un serveur MCP projet demande une approbation explicite la première fois | Confirmer l'approbation au démarrage ou vérifier la liste blanche dans `settings.json` |
| 20 000 tokens consommés dès l'ouverture ou conteneurs lancés | Trop de serveurs MCP lourds globaux démarrés à froid | Monter les serveurs par projet, ou placer devant un proxy `stdio` à chargement différé |

Pour les règles de portée MCP, voyez [Lecture approfondie de la doc officielle : Connecter Claude Code à vos outils via MCP](/fr/2026/03/18/ai-tools/official-docs/mcp/) ; pour la mise en place d'un proxy à chargement différé, consultez [Proxy MCP à chargement différé et groupes d'onglets Chrome par session](/fr/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/).

---

## 5. Comment réparer des Hooks qui ne se déclenchent pas, échouent silencieusement ou bouclent à l'infini ?

**En une phrase** : pour déboguer un Hook, vérifiez quatre points — la casse du `matcher`, le code de sortie (`0` autorise / `2` bloque fermement), la protection anti-réentrance `stop_hook_active` et un temps d'exécution inférieur à 1 seconde.

La méthode la plus fiable pour déboguer un Hook n'est pas de multiplier les essais dans le chat, mais d'envoyer une charge JSON simulée dans un pipe hors ligne afin de contrôler directement le code de sortie réel et `stderr` :

```bash
# 1. Observer en mode debug si le Hook correspond et quel résultat il renvoie
claude --debug

# 2. Rejouer une charge JSON sur stdin pour tester le script du Hook hors ligne
echo '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"rm -rf /tmp/demo"}}' \
  | python3 .claude/hooks/guard.py
echo "exit_code=$?"
# Résultat attendu : en cas de blocage, stderr affiche le motif et exit_code=2 ; si autorisé, exit_code=0
```

En production, les erreurs sur les Hooks se concentrent autour de quatre pièges. D'abord, `matcher` est strictement sensible à la casse : pour intercepter un outil, écrivez `Bash`, `Edit` ou `Write` (un `bash` en minuscules est ignoré), puis vérifiez la liste chargée avec `/hooks`. Ensuite, la sémantique des codes de sortie est stricte : `exit 0` autorise, et seul `exit 2` bloque fermement tout en renvoyant `stderr` au modèle ; si votre script plante avec un `exit 1` de syntaxe, l'erreur est souvent traitée comme non bloquante et l'exécution continue, donnant l'illusion d'un Hook « silencieusement inactif ».

Les deux autres zones de risque en production sont les boucles infinies et les latences. Un Hook `Stop` doit impérativement inspecter le champ `stop_hook_active` du JSON d'entrée : lorsqu'il vaut `true`, il s'agit déjà d'une relance après un premier blocage et il faut soit autoriser, soit plafonner les tentatives pour éviter un verrouillage permanent sur un lint insoluble. Enfin, un Hook synchrone ne doit contrôler en `< 1 s` que les fichiers modifiés dans `git diff`, jamais lancer un build complet du dépôt à chaque `PostToolUse`.

Pour les champs du protocole, consultez [Lecture approfondie de la doc officielle : Référence des Hooks](/fr/2026/03/27/ai-tools/official-docs/hooks/), et pour des exemples réels, [Protéger votre workflow Claude Code avec des Hooks](/fr/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/).

---

## 6. Comment configurer les permissions pour éviter le spam de confirmations, les blocages sandbox et les commandes figées ?

**En une phrase** : n'activez pas `--dangerously-skip-permissions` en permanence sur l'hôte par facilité ; autorisez plutôt les commandes en lecture seule et les tests dans `allow` de `settings.json`, et verrouillez les commandes destructrices dans `deny`.

Ce modèle de moindre privilège s'intègre directement dans `~/.claude/settings.json` ou `.claude/settings.json` : il supprime 90 % des confirmations répétitives tout en bloquant les suppressions destructrices et la lecture de secrets :

```json
{
  "permissions": {
    "allow": [
      "Bash(git status)",
      "Bash(git diff *)",
      "Bash(git log *)",
      "Bash(npm test *)",
      "Bash(npm run build)",
      "Bash(pytest *)"
    ],
    "deny": [
      "Bash(rm -rf /*)",
      "Bash(git push --force *)",
      "Bash(git reset --hard *)",
      "Read(.env*)",
      "Read(**/*secret*)"
    ]
  }
}
```

{% note warning %}
Attention à deux limites concrètes : d'abord, laissez bien un espace avant le joker dans `permissions.allow/deny` (comme `git diff *`) pour respecter la frontière de mot ; comme il s'agit d'une correspondance par préfixe, combinez-la toujours avec un Hook `PreToolUse` ou la sandbox pour empêcher un contournement via pipe ou `bash -c`. Ensuite, une commande qui semble « figée » n'est souvent pas bloquée par les permissions, mais par un pager interactif ou un serveur persistant (comme `git log` sans `--no-pager` ou `npm run dev` au premier plan) : imposer les options non interactives dans vos règles élimine ces timeouts.
{% endnote %}

Pour l'ordre de priorité des règles, voyez [Lecture approfondie de la doc officielle : Paramètres de Claude Code](/fr/2026/03/17/ai-tools/official-docs/settings/), et pour doser votre niveau de délégation, [Quand faire confiance à Claude Code et quand reprendre la main](/fr/2026/04/07/ai-tools/claude-code-mindset-trust/).

---

## 7. Comment éviter les conflits de Subagents en parallèle et quand associer Antigravity ?

**En une phrase** : plusieurs Subagents en écriture partageant le même répertoire de travail finiront par écraser leurs modifications ; imposez des frontières de fichiers disjointes ou un `git worktree` isolé, et associez Google Antigravity (AGY) dès qu'il faut piloter un navigateur nativement ou orchestrer des tâches multi-agents longues.

| Besoin du scénario | Approche recommandée | Point de vigilance |
| :--- | :--- | :--- |
| Exploration lecture seule / audit de plusieurs modules | Subagents Claude Code en lecture seule | Restreindre les outils du Subagent à la lecture seule et ne renvoyer qu'une synthèse structurée |
| Modifications parallèles sur plusieurs modules indépendants | Définir une propriété de fichiers stricte ou activer un worktree dédié | Ne jamais laisser deux Subagents en écriture modifier le même lockfile ou fichier de configuration |
| Automatisation navigateur, tableau collaboratif `/swarm`, tâches planifiées | Associer Google Antigravity (AGY) | Réutiliser les mêmes `AGENTS.md`, Skills et Hooks double protocole |

Si vous combinez les deux outils au quotidien, appuyez-vous sur ces trois guides associés :
- FAQ miroir : [FAQ pratique Google Antigravity (AGY) : installation, /fork, Browser Extension et dépannage multi-sessions](/fr/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- Guide de choix : [Google Antigravity (AGY) vs Claude Code : guide pratique de choix et de cohabitation](/fr/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- Architecture inter-outils : [Une seule source de vérité pour deux outils : architecture de réutilisation AGENTS.md, Skills et MCP](/fr/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)

---

## Synthèse : checklist de secours en 5 commandes

La prochaine fois que Claude Code déraille, passez ces 5 vérifications dans l'ordre — l'immense majorité des incidents terrain est diagnostiquée en moins d'une minute :

1. `claude doctor` pour contrôler l'installation, l'authentification et les alertes d'environnement ;
2. `env | grep -iE 'ANTHROPIC|CLAUDE|PROXY'` pour écarter une variable qui écrase la configuration ;
3. `/context` combiné à `/compact` ou `/clear` pour contenir la saturation du contexte ;
4. `claude mcp list` pour repérer une déconnexion MCP ou une pollution de `stdout` ;
5. `claude --debug` pour inspecter le matching des Hooks, les codes de sortie et le flux d'événements.

Pour approfondir méthodiquement la pratique en production, revenez au sommaire [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/) ou au [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/).
