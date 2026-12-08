---
title: "FAQ pratique Google Antigravity (AGY) : installation, /fork, Browser Extension et dépannage multi-sessions"
date: 2026-12-07 19:30:00
updated: 2026-12-07 19:30:00
tags:
  - Antigravity
  - Gemini
  - Workflow et prise en main
categories:
  - Guide Pratique Antigravity
description: "Guide de référence rapide pour les 6 questions pratiques les plus fréquentes sur Google Antigravity (AGY) : installation et connexion, différence entre /fork et /rewind, choix entre l'extension navigateur Antigravity IDE et /browser, intégration éditeur, limites du Python SDK et comparaison avec Claude Code."
cover: /img/antigravity/faq-troubleshooting-cover.webp
---

En passant de « j'installe **Google Antigravity (AGY)** pour tester » à « je l'utilise tous les jours comme outil principal pour coder », j'ai constaté que les points de blocage et les recherches les plus fréquentes — chez moi comme chez les ingénieurs autour de moi — se concentrent en réalité sur six sujets :

1. **Qu'est-ce qu'AGY exactement ?** Entre le CLI, l'application de bureau 2.0, l'IDE et le Python SDK, lequel installer en premier ?
2. **Après l'installation et la première connexion**, comment vérifier que l'environnement CLI est bien configuré et où sont stockés les sessions historiques et les permissions ?
3. **Comment utiliser `/fork` (Fork Chat) concrètement ?** Quelle différence avec `/rewind`, `/compact` et le paramètre `fork` dans `/swarm` ?
4. **Comment choisir entre les extensions IDE et l'automatisation navigateur ?** À quoi servent respectivement Antigravity IDE, le plugin éditeur `agy acp`, `/browser` et Chrome DevTools MCP ?
5. **À quel moment passer au Python SDK** au lieu de continuer à assembler des scripts Shell avec `agy -p` ?
6. **Si vous utilisez déjà Claude Code**, quelles sont les vraies différences avec Antigravity et comment migrer votre configuration en douceur ?

Pas de longs détours ici : cet article suit une structure directe **« Question → Réponse en une phrase → Commandes prêtes à copier / Tableau des pièges à éviter »**. Chaque section renvoie vers l'article approfondi correspondant de la série pour creuser si besoin.

<!-- more -->

---

## 1. Qu'est-ce que Google Antigravity (AGY) ? Lequel des quatre points d'entrée installer en premier ?

**En une phrase** : Google Antigravity est la plateforme d'ingénierie AI-first de Google, dont `agy` est le point d'entrée en ligne de commande ; le même socle d'Agent, de Rules, de Skills, de Hooks et de configuration MCP fonctionne indifféremment sur **le CLI, l'application de bureau 2.0, l'IDE et le Python SDK**.

Si vous ne savez pas par où commencer le premier jour, choisissez simplement l'entrée qui correspond à votre environnement principal — inutile de tout lancer en même temps :

| Point d'entrée | Positionnement clé | Pour qui / quel usage | Pour aller plus loin |
| :--- | :--- | :--- | :--- |
| **`agy` CLI** | TUI interactif léger dans le terminal + mode script headless `-p` | Ingénieurs habitués au terminal/tmux, cherchant la meilleure réactivité ou une intégration CI/Shell | [Installation d'agy CLI et workflow quotidien](/fr/2026/11/28/antigravity/02-agy-cli-daily-workflow/) |
| **Antigravity 2.0 Desktop** | Application Electron autonome avec sessions côte à côte + tâches planifiées + panneau auxiliaire | Superviser plusieurs Agents en parallèle, approuver à distance via Remote Control sur mobile, gérer des tâches planifiées | [Application de bureau Antigravity 2.0 et contrôle à distance](/fr/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) |
| **Antigravity IDE** | Éditeur autonome AI-first basé sur VS Code | Besoin de complétion multi-lignes par Tab, d'édition inline `Cmd+I`/`Ctrl+I` et d'un Agent en panneau latéral | [Antigravity IDE et automatisation navigateur](/fr/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) |
| **Python SDK** | Interface asynchrone `google-antigravity` | Intégrer l'Agent dans un service backend, un pipeline d'évaluation automatisé ou un orchestrateur maison | [Guide du Python SDK et migration](/fr/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) |

Si vous souhaitez d'abord découvrir la structure complète des répertoires et le fonctionnement de la sandbox, consultez [Prendre en main Google Antigravity (AGY) : quatre points d'entrée, structure des répertoires et mécanismes clés](/fr/2026/11/28/antigravity/01-antigravity-overview-and-architecture/).

---

## 2. Installation d'`agy`, première connexion et diagnostic rapide

**En une phrase** : une fois `agy` installé, lancez d'abord `agy install` pour aligner les variables d'environnement, vérifiez l'authentification et les quotas avec `agy models` / `agy usage`, puis contrôlez la prise en compte de `~/.gemini/antigravity-cli/settings.json`.

Juste après l'installation du CLI, le problème le plus courant n'est pas l'échec d'installation, mais de ne pas savoir où vérifier l'état de connexion, la liste des modèles et les anciennes sessions. Ces quelques commandes éprouvées suffisent pour un diagnostic complet en 30 secondes :

```bash
# 1. Initialiser ou réparer les variables d'environnement et l'intégration Shell
agy install

# 2. Vérifier la version courante, les options et les sous-commandes disponibles
agy --help

# 3. Confirmer l'état de connexion, puis afficher les modèles et quotas disponibles
agy models
agy usage

# 4. Inspecter l'état des serveurs MCP et des plugins installés
agy mcp list
agy plugin list

# 5. Lister ou nettoyer l'historique local des sessions (supporte list / compact / clean)
agy conversations list
```

{% note info %}
**Où se trouvent les fichiers de configuration ? Retenez seulement deux emplacements** :
- **Configuration globale** : `~/.gemini/antigravity-cli/settings.json` (comportement par défaut du CLI, modèle, mode d'approbation) et `~/.gemini/config/` (`AGENTS.md`, Skills, MCP et Plugins partagés entre projets) ;
- **Configuration projet** : `<racine-du-dépôt>/.agents/` (Rules, Skills et Hooks propres au dépôt courant, parfaits pour être versionnés dans Git et partagés avec toute l'équipe).
{% endnote %}

Au quotidien, si vous ne voulez pas rebasculer manuellement le mode ou la profondeur de raisonnement à chaque ouverture de session, passez directement ces options dans votre commande de lancement :

```bash
# Démarrer en mode planification + raisonnement approfondi avec sandbox terminal activée
agy --mode plan --effort high --sandbox

# Reprendre la dernière conversation du répertoire courant (-c équivaut à --continue)
agy -c

# Restaurer une session historique par son identifiant (-r équivaut à --conversation / --resume)
agy -r <conversation-id>
```

---

## 3. Comment utiliser `/fork` (Fork Chat) ? Différences avec `/rewind` et `/compact`

**En une phrase** : utilisez **`/fork`** pour explorer une « option B » sans toucher au contexte actuel ; utilisez **`/rewind`** si la conversation a dévié et que vous voulez revenir quelques tours en arrière ; utilisez **`/compact`** lorsque la direction est bonne mais que la fenêtre de contexte arrive à saturation.

La plupart des recherches autour de `antigravity fork chat` viennent du même dilemme : après 20 tours de dialogue où vous avez soigneusement fourni le contexte architectural, les journaux d'erreur et les contraintes, deux pistes techniques incompatibles apparaissent. Modifier en place risque de polluer une session saine, mais ouvrir une session vierge oblige à tout réexpliquer depuis zéro.

C'est précisément le rôle de `/fork` (alias `/branch`), qui existe à **deux niveaux** dans Antigravity :

1. **`/fork` dans une session unique (TUI / Desktop)** : clone sur place une branche indépendante à partir du tour courant, en héritant de tout l'historique et des fichiers déjà lus. Vous pouvez tester librement la piste B de refactoring ; si elle s'avère moins bonne que la piste A, il suffit de revenir sur la session d'origine avec `/resume`, sans aucune pollution.
2. **`fork:"<member>"` dans le mode multi-agents `/swarm`** : par défaut, un nouveau Worker ajouté dans `/swarm` démarre à froid et ne voit pas l'exploration préalable du coordinateur. En passant `fork:"coordinator"` ou `fork:"<nom-du-membre>"` lors de l'`add`, le nouveau Worker hérite directement du contexte à chaud de ce membre et avance en parallèle, en économisant tokens et temps de relecture du dépôt.

Voici la frontière claire entre les commandes de gestion de session les plus utilisées :

{% mermaid %}
flowchart TD
    A["Bifurcation dans une longue session"] --> B{"La direction actuelle est-elle la bonne ?"}
    B -- "Bonne direction, mais contexte presque plein" --> C["/compact avec contraintes clés<br/>Compresse l'historique pour libérer des tokens"]
    B -- "Dérive sur les derniers tours, annuler" --> D["/rewind (/undo)<br/>Revient à un point de contrôle antérieur"]
    B -- "Garder la branche principale et tester l'option B" --> E["/fork (/branch)<br/>Clone une branche indépendante pour tester en parallèle"]
    E --> F{"Résultat de l'option B ?"}
    F -- "Meilleur" --> G["Poursuivre sur la branche et fusionner le code"]
    F -- "Moins bon" --> H["/resume vers la session initiale, sans pollution"]
{% endmermaid %}

| Commande | Alias | Modifie la session d'origine ? | Cas d'usage typique |
| :--- | :--- | :--- | :--- |
| `/fork` | `/branch` | **Non** (crée une nouvelle branche) | Choisir entre deux refactorings, comparer deux approches SQL/architecture, lancer une piste à partir d'un contexte déjà chaud |
| `/rewind` | `/undo` | Oui (recule la timeline courante) | L'Agent a mal interprété un besoin ou produit deux tours de diffs inutiles ; retour juste avant la divergence |
| `/compact [points à conserver]` | — | Oui (replie les tours anciens) | `/context` indique que le contexte approche de la limite ; compresser l'historique tout en gardant les contraintes clés |
| `/resume` | `/switch` | Non (change de session) | Basculer entre la session principale et la branche créée via `/fork` |

{% note warning %}
**Piège classique à éviter** : `/fork` clone uniquement **le contexte conversationnel (historique des messages et état de connaissance)**, pas les fichiers du répertoire de travail Git ! Si vous avez déjà modifié des fichiers sur disque dans la branche A avant de revenir tester l'option B, pensez à combiner avec `git stash` / `git worktree`, ou attribuez `workspace:"share"` / `workspace:"branch"` aux Workers qui éditent du code en parallèle dans `/swarm`.
{% endnote %}

Pour approfondir `/swarm`, les Subagents et l'orchestration multi-sessions, consultez [Collaboration multi-agents : Subagents, /swarm et scripts Workflow](/fr/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/).

---

## 4. Comment choisir entre extensions IDE et automatisation navigateur ? (Browser Extension / `/browser` / Chrome DevTools MCP)

**En une phrase** : dans l'écosystème Antigravity, les « extensions » couvrent deux axes distincts — **côté éditeur**, utilisez Antigravity IDE ou connectez VS Code / JetBrains / Zed via `agy acp` ; **côté navigateur**, utilisez `/browser` + Browser Allowlist pour les consultations rapides, et **Chrome DevTools MCP** pour les assertions automatisées, captures d'écran et audits Lighthouse.

C'est l'un des sujets qui prête le plus à confusion dans les recherches techniques (comme `antigravity ide browser`, `antigravity browser extension` ou `how to use extensions in antigravity`). En séparant clairement les deux volets, tout devient limpide :

### 1. Intégration éditeur (sans quitter VS Code / JetBrains / Zed)

- **Utiliser directement Antigravity IDE** : fournit nativement la complétion Tab, les commandes inline `Cmd+I` / `Ctrl+I` et l'Agent en panneau latéral, tout en chargeant automatiquement la configuration `.agents/` du projet.
- **Conserver votre éditeur habituel** : branchez exactement le même moteur Antigravity dans VS Code, JetBrains, Zed et d'autres éditeurs via **`agy acp`** (protocole stdio standard Agent Client Protocol). Vos `~/.gemini/config/AGENTS.md`, Skills et MCP déjà configurés sont réutilisés tels quels, sans double configuration.

### 2. Choisir la bonne approche d'automatisation navigateur

| Option | Usages recommandés | Isolation et périmètre de sécurité |
| :--- | :--- | :--- |
| **Commande intégrée `/browser`** | Ouvrir ponctuellement une page de documentation, inspecter rapidement une page locale ou un message d'erreur | Combiner avec la **Browser Allowlist** dans les paramètres d'Antigravity 2.0 pour restreindre les domaines autorisés |
| **Chrome DevTools MCP** | Vérifications frontend reproductibles : assertions DOM (`evaluate_script`), erreurs console, requêtes réseau 4xx/5xx, Lighthouse / Performance Trace | Passer le paramètre `isolatedContext` à `new_page` lorsqu'un contexte propre sans session connectée est nécessaire |
| **Extension de groupes d'onglets (`browser-tab-group`)** | Éviter que les onglets de débogage ouverts par l'Agent ne se mélangent à vos onglets Chrome personnels | Une extension locale légère regroupe automatiquement les onglets par titre de session dans un Tab Group dédié, facile à fermer en bloc |

Si vous pilotez souvent Chrome depuis plusieurs sessions `agy` en parallèle — ou si vous avez déjà subi des faux positifs d'images en chargement différé ou des conflits d'onglets — consultez ces deux guides détaillés :
- [Antigravity IDE, extensions navigateur et plugins pour éditeurs majeurs](/fr/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
- [Piloter Chrome en parallèle depuis plusieurs sessions sans conflit : isolation des onglets et mutex d'entrée bureau](/fr/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)

---

## 5. Script headless `agy -p` ou Python SDK ? Choisir sans refaire le travail

**En une phrase** : pour les pipelines CI, les revues de code ponctuelles et les portes de contrôle Git Hook, privilégiez **`agy -p --output-format json`** (zéro dépendance, opérationnel en 5 minutes) ; ne passez au Python SDK `google-antigravity` que lorsque votre backend Python doit **héberger des sessions longue durée, consommer des événements en streaming étape par étape ou enregistrer dynamiquement des outils en mémoire**.

Voici un modèle `agy -p` robuste pour la CI ou les tâches cron (associant `--output-format json` et `--print-timeout` pour éviter tout blocage indéfini) :

```bash
# Exécution headless unique : sortie JSON forcée + délai d'expiration de 120 s + commandes slash désactivées
agy -p "Vérifier les risques potentiels de pointeur nul dans git diff et renvoyer la liste des risques" \
  --output-format json \
  --print-timeout 120s \
  --disable-slash-commands
```

Quand faut-il réellement basculer sur le Python SDK ? Seulement si vous remplissez au moins l'un de ces critères :
1. Intégrer l'Agent dans un service FastAPI ou un ordonnanceur pour réutiliser durablement le contexte de session plutôt que de redémarrer un processus à froid à chaque appel ;
2. Contrôler finement par code le périmètre de permissions via `CapabilitiesConfig` et traiter en streaming les événements `thoughts` et `tool_calls` ;
3. Exposer directement des objets en mémoire ou un pool de connexions base de données du processus Python comme outils de l'Agent, sans maintenir un serveur MCP séparé.

Retrouvez le code complet du cycle de vie asynchrone et les pièges courants dans [Développement avec le Python SDK et guide de migration depuis Claude Code](/fr/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/).

---

## 6. Vous utilisez déjà Claude Code : comment le comparer à Google Antigravity (AGY) ?

**En une phrase** : les deux outils partagent la même philosophie d'ingénierie (Rules + Skills + Hooks + MCP + Subagents) ; inutile de tout réécrire ni de choisir l'un contre l'autre — ce tableau d'équivalence suffit pour cohabiter ou migrer en 10 minutes.

| Dimension | Claude Code | Google Antigravity (AGY) | Point d'attention pour la migration |
| :--- | :--- | :--- | :--- |
| **Instructions projet** | `CLAUDE.md` | `AGENTS.md` / `GEMINI.md` / `.agents/rules/` | Placez les conventions d'architecture communes dans `AGENTS.md` pour que les deux outils les lisent directement |
| **Packs de compétences à chargement progressif** | `.claude/skills/` | `.agents/skills/` et `~/.gemini/config/skills/` | La structure `SKILL.md` est quasi identique ; vérifiez simplement les différences de noms d'outils |
| **Hooks de cycle de vie** | `.claude/settings.json` (`hooks`) | `hooks.json` (interception et surcharge d'événements) | Voir [Isolation d'Agent projet par Hooks double protocole et MCP en lecture seule](/fr/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) |
| **Traitement headless par lots** | `claude -p --output-format json` | `agy -p --output-format json` | Les deux prennent en charge `stream-json` et les sorties structurées `--json-schema` |
| **Orchestration multi-agents** | Subagents / Agent Teams | Subagents + `/swarm` + `run_workflow` (orchestration Python) | Pour les tâches complexes en éventail par lots, l'orchestration par code avec `run_workflow` est plus fiable |
| **Planification et contrôle à distance** | Scheduled Tasks / Remote Control | 2.0 Scheduled Tasks + `agy remote-control` | Sous Linux, peut tourner en service utilisateur `systemd` permanent |

Si vous évaluez en profondeur le choix entre les deux outils, la répartition des quotas ou une coexistence sans conflit `AGENTS.md` + `CLAUDE.md` dans un même dépôt, consultez nos deux guides dédiés : [Google Antigravity (AGY) vs Claude Code : guide pratique de choix et de cohabitation](/fr/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) et [Une seule source de vérité pour deux outils : architecture de réutilisation AGENTS.md, Skills et MCP](/fr/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/). Pour un dépannage rapide côté Claude Code, consultez l'article miroir [FAQ dépannage Claude Code](/fr/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/), ou parcourez en parallèle notre [Guide Complet Claude Code (32 articles)](/fr/2026/03/12/ai-tools/claude-code-series-index/) et notre [Série pratique Google Antigravity (15 articles)](/fr/2026/11/28/antigravity/antigravity-series-index/).

---

## 7. Checklist de dépannage (les 4 étapes à exécuter dans l'ordre en cas de souci)

Si l'Agent ignore soudainement vos règles, qu'un serveur MCP refuse de se connecter ou qu'une demande de permission se comporte bizarrement, ces 4 vérifications résolvent 90 % des incidents :

1. **Inspecter le contexte et le chargement** : lancez `/context` dans le TUI pour vérifier que vos règles sont bien chargées et que la consommation de tokens n'approche pas du plafond (si c'est saturé, lancez un `/compact` ciblé ou un `/fork`).
2. **Vérifier les permissions et blocages de la sandbox** : contrôlez si la sandbox terminal bloque l'accès réseau ou une écriture hors répertoire ; n'autorisez que la commande précise qui en a besoin, sans activer `--dangerously-skip-permissions` par réflexe.
3. **Contrôler l'état des plugins et serveurs MCP** : exécutez `agy mcp list` et `agy plugin list` dans le terminal pour repérer un service désactivé ou en erreur au démarrage.
4. **Consulter la version et le journal des changements** : face à une nouvelle commande ou un changement de comportement, lancez `agy changelog` pour lire les dernières évolutions, puis `agy update` si nécessaire pour passer à la dernière version stable.

Cette FAQ sera tenue à jour au fil des versions d'`agy`. Si vous débutez sur Antigravity, le plus efficace reste de suivre l'[Index complet Google Antigravity (AGY) : 15 articles de la prise en main à l'ingénierie](/fr/2026/11/28/antigravity/antigravity-series-index/) selon vos besoins.
