---
title: "Antigravity IDE, extensions pour éditeurs majeurs et automatisation navigateur"
date: 2026-11-28 19:40:00
updated: 2026-11-28 19:40:00
tags:
  - Antigravity
  - Gemini
  - MCP et intégration d'outils
categories:
  - Guide Pratique Antigravity
series: antigravity
series_index: 13
description: "Décryptage des trois modes d'interaction d'Antigravity IDE (Tab / Inline / Agent), de l'intégration dans VS Code, JetBrains, Zed ou Xcode via le protocole agy acp, et de la validation en boucle fermée dans un vrai navigateur avec /browser et Chrome DevTools MCP."
cover: /img/antigravity/13-ide-browser-cover.webp
---

Pour coder au quotidien, une ligne de commande et une application de bureau autonome ne suffisent pas toujours. Lorsque vous modifiez du code métier, vous passez l'essentiel de votre temps les yeux rivés sur votre éditeur — à accepter une complétion en ligne, à inspecter un diff rouge/vert directement dans le fichier et à corriger au vol une erreur soulignée par le compilateur. Et dès que vous touchez à une page front-end ou à un article de blog, il faut encore ouvrir un vrai navigateur pour vérifier la mise en page, le chargement des images et l'absence d'erreurs dans la console.

Antigravity découpe ces deux maillons — éditeur et navigateur — en trois briques librement combinables :

- **Antigravity IDE** : un IDE autonome AI-first basé sur VS Code, qui réunit sur un même canevas d'édition la complétion passive, les instructions ciblées et l'agent collaboratif ;
- **Extensions d'éditeurs majeurs + protocole `agy acp`** : si vous ne souhaitez pas quitter le VS Code, JetBrains ou Zed que vous utilisez depuis des années, le protocole ACP branche exactement les mêmes capacités d'Agent dans votre éditeur actuel ;
- **Validation automatisée par navigateur** : grâce à la commande intégrée `/browser` ou à Chrome DevTools MCP, vous reliez « coder et builder → ouvrir un vrai navigateur pour contrôler DOM / console / captures d'écran → corriger automatiquement les anomalies » en une véritable boucle fermée.

En croisant le manuel officiel `ide` et des essais réels réalisés en local avec `agy v1.5.19`, cet article explique comment choisir, connecter et fiabiliser ces trois volets sans tomber dans les pièges classiques.

<!-- more -->

![Architecture des trois modes d'Antigravity IDE, de l'écosystème d'éditeurs agy acp et de la boucle fermée navigateur](/img/antigravity/13-ide-extensions-browser-map.webp)

---

## 1. Antigravity IDE : une expérience d'édition trimodale complémentaire à l'app de bureau

Antigravity IDE est un environnement de développement intégré AI-first autonome construit sur VS Code. Il ne remplace pas l'application de bureau Antigravity 2.0 présentée dans l'article précédent ; les deux cohabitent et se complètent :

- **Même socle de personnalisation projet et globale** : il découvre et charge automatiquement les Rules, Skills personnalisés et Plugins placés sous `<project-root>/.agents/`, tout en partageant la configuration globale dans `~/.gemini/config/`. Inutile de dupliquer vos règles en trois exemplaires entre la CLI, l'app de bureau et l'IDE ;
- **Répertoires d'artefacts d'exécution isolés** : Antigravity IDE stocke ses propres artefacts et états dans un répertoire dédié `antigravity-ide/`, sans aucun conflit avec `antigravity-cli/` utilisé par la CLI `agy` ni avec `antigravity/` réservé à l'application de bureau.

Côté ergonomie, Antigravity IDE évite de tout entasser dans une unique boîte de discussion : il répartit les interactions IA en trois modes distincts selon la granularité de la tâche.

### 1. Mode A (prédiction passive) : Antigravity Tab

C'est la couche la plus discrète et la plus sollicitée pendant la frappe. Antigravity Tab combine le code autour du curseur, les onglets ouverts, les dernières sorties du terminal ainsi que le presse-papiers (en option) pour anticiper en temps réel votre prochaine édition — le tout concentré sur une seule touche `Tab` :

- **Autocomplete et Supercomplete** : Autocomplete poursuit la saisie à la position du curseur ; Supercomplete va plus loin en affichant une fenêtre flottante contenant une proposition de diff multi-lignes complète, capable aussi bien d'ajouter que de supprimer ou remplacer du code ;
- **Tab to Jump** : après avoir modifié un champ de structure ou une signature de fonction, l'IDE prédit l'emplacement suivant à mettre à jour ; une pression sur `Tab` y téléporte instantanément le curseur ;
- **Tab to Import** : si vous utilisez un module ou un symbole qui n'est pas encore importé, accepter la complétion via `Tab` ajoute automatiquement l'instruction `import` correspondante en haut du fichier ;
- **Contrôle clavier fluide** : `Tab` accepte l'intégralité de la suggestion, `Esc` l'annule ; si seule la première partie vous convient, `Cmd+Right` (macOS) ou `Ctrl+Right` (Linux) permet d'accepter mot par mot sans avoir à effacer toute une ligne.

### 2. Mode B (instruction ciblée) : Inline Command

Appuyez sur `Cmd+I` (macOS) ou `Ctrl+I` (Linux) pour ouvrir la barre d'instruction en ligne, taillée pour les modifications chirurgicales :

- **En sélectionnant un bloc avant de l'invoquer** : demandez une refactorisation, un ajout de gestion d'exceptions, une explication ou une réécriture ; l'IA cantonne strictement ses changements à la zone sélectionnée sans toucher au reste du fichier ;
- **Sans sélection préalable** : du nouveau code est généré directement à l'emplacement du curseur ;
- **Cas d'usage idéaux** : compléter la docstring d'une fonction existante, rédiger un commentaire clair ou améliorer la lisibilité d'une fonction isolée — réglé sur place en quelques secondes, sans ouvrir une longue conversation dans la barre latérale.

### 3. Mode C (agent collaboratif) : Sidebar Chat, Agent Mode et Planning Mode

Dès qu'une tâche couvre plusieurs fichiers ou exige de lancer des commandes de vérification, basculez dans le panneau latéral collaboratif :

- **Sidebar Chat** : panneau principal pour poser des questions, explorer le contexte et discuter d'une architecture avec le modèle ;
- **Agent Mode** : agent collaboratif multi-étapes capable de lire le dépôt, d'éditer plusieurs fichiers, d'exécuter des commandes de build et de test, de faire des recherches web et d'invoquer vos outils MCP ;
- **Planning Mode** : face à une modification délicate, passez d'abord par le mode planification afin de relire et d'ajuster le plan étape par étape avant toute écriture de fichier, évitant ainsi de tout annuler après coup.

### 4. Trois intégrations natives dans l'interface de l'éditeur

En plus de ces trois modes, Antigravity IDE incruste directement les capacités de l'Agent à trois endroits natifs de l'interface :

| Point d'intégration UI | Emplacement | Gain concret au quotidien |
| :--- | :--- | :--- |
| Inline Code Lenses | Juste au-dessus des définitions de classes et fonctions | Déclenche en un clic Refactor, Write Tests ou Explain Code sans sélection manuelle |
| Visual Diff Overlays | Directement dans le canevas de code de l'éditeur | Affiche les propositions en diff rouge/vert, avec boutons Accept ou Reject bloc par bloc |
| Diagnostic Auto-Fix | Soulignements d'erreurs de compilation, alertes lint, panneau Problems | Confie en un clic la correction à l'Agent, sans copier-coller l'erreur dans le chat |

Pour tirer le meilleur parti de l'IDE, gardez une frontière nette entre les trois modes : Tab pour la complétion et les sauts au fil de l'eau, `Cmd+I` / `Ctrl+I` pour les retouches locales sur une fonction, et Agent Mode pour les changements d'interfaces multi-fichiers accompagnés de tests.

---

## 2. Pas envie de changer d'éditeur ? Intégration transparente via les extensions et le protocole `agy acp`

Beaucoup d'équipes et de développeurs expérimentés n'ont aucune intention d'abandonner leur éditeur principal : les développeurs Java/Go tiennent au refactoring et au débogueur de JetBrains, les développeurs front-end à leur chaîne d'extensions VS Code patiemment configurée, d'autres encore travaillent exclusivement sous Zed, Xcode ou Android Studio.

Antigravity n'impose aucune migration vers son propre IDE : sous le capot, le moteur d'Agent est exposé sous forme d'un serveur stdio unifié **ACP (Agent Client Protocol)**. Dès que votre éditeur dispose de l'extension correspondante ou d'un support ACP natif, il lance un processus `agy acp` en arrière-plan et dialogue avec lui en JSON-RPC sur l'entrée/sortie standard, apportant les mêmes modèles, Rules, Skills, serveurs MCP et sandbox directement dans votre environnement habituel.

### 1. Paramètres clés de `agy acp --help` testés en local

Sur ma machine Linux, après vérification avec `agy --version` (`1.5.19` mesuré en local) et `agy acp --help`, voici les options les plus utiles lors du raccordement à un éditeur :

```bash
agy acp \
  --stdio \
  --sandbox \
  --process-per-session \
  --ide-mcp-port 41234 \
  --add-dir ../shared-proto
```

Détaillons le rôle concret de chaque option :

| Option | Rôle | Point d'attention constaté en pratique |
| :--- | :--- | :--- |
| `--stdio` | Utilise le transport JSON-RPC sur stdio (mode par défaut) | Canal standard employé par la majorité des éditeurs pour monter le processus ACP |
| `--ide-mcp-port` | Se connecte au port du serveur MCP d'outils exposé par l'IDE hôte | La documentation exige explicitement `nc` dans `$PATH` (vérifié sur `/usr/bin/nc` en local) |
| `--sandbox` | Active les restrictions de la sandbox terminal | Fortement recommandé pour les extensions afin d'empêcher les commandes hors périmètre |
| `--process-per-session` | Lance un processus worker indépendant par session | Isole le contexte et l'état d'exécution entre fenêtres parallèles pour éviter toute interférence |
| `--login` | Lance la connexion interactive au compte Google dans le terminal puis quitte | Sert à initialiser l'authentification terminal ACP lors de la première connexion ou à l'expiration du token |
| `--add-dir` | Ajoute un répertoire d'espace de travail supplémentaire (répétable) | Très pratique pour le travail multi-dépôts (ex. monter un dossier `proto` partagé depuis un dépôt front-end) |

### 2. Panorama des éditeurs majeurs pris en charge

Les modalités d'installation varient selon l'hôte, mais tous exécutent le même moteur Antigravity et les mêmes règles :

| Éditeur | Version minimale | Mode d'intégration | Fonctionnalités typiques |
| :--- | :--- | :--- | :--- |
| VS Code | v1.90+ | Extension officielle via le Marketplace | Chat latéral `Cmd+L` / `Ctrl+L`, prise en compte des fichiers ouverts, diff en ligne, synchronisation automatique du thème |
| Suite JetBrains | 2026.2.1+ | JetBrains AI > Settings > Agents | Couvre IDEA, PyCharm, WebStorm, GoLand, CLion et Rider |
| Zed | 0.140.0+ | Configuration ACP native | Léger et faible latence, connexion directe au processus stdio `agy acp` |
| Autres IDE majeurs | Selon le support de l'hôte | Extension ou configuration ACP générique | Prend en charge Xcode, Android Studio, Visual Studio, Eclipse et tout client ACP générique |

{% note info %}
Si vous avez déjà configuré `~/.gemini/config/AGENTS.md`, `.agents/rules/` et vos serveurs MCP dans la CLI `agy` ou l'application de bureau, le passage par ACP depuis VS Code, JetBrains ou Zed réutilise automatiquement l'ensemble de cette configuration — rien à maintenir en double par éditeur.
{% endnote %}

---

## 3. Automatisation navigateur : validation en boucle fermée avec `/browser` et Chrome DevTools MCP

En développement front-end, full-stack ou même lors de la rédaction d'un blog technique comme celui-ci, le piège le plus courant est celui du « faux feu vert » : `npm run build` passe sans erreur, tous les tests unitaires sont au vert et `hexo generate` termine proprement… mais dès la mise en ligne, un simple coup d'œil dans le navigateur révèle des défauts invisibles au build :

- une image en chargement différé ou au chemin erroné affiche un espace réservé d'image cassée ;
- des parenthèses ou deux-points non encadrés de guillemets dans un nœud Mermaid passent la compilation sans broncher, mais affichent un gros bloc rouge `Syntax error in text` dans le navigateur ;
- un tableau trop large fait déborder le conteneur principal ou la vue mobile, provoquant une barre de défilement horizontale disgracieuse ;
- le HTML se charge normalement, mais une erreur JS Runtime s'affiche silencieusement dans la console ou une ressource statique renvoie une erreur 404.

Dès qu'une modification touche au rendu d'une page, un vrai navigateur doit donc faire partie de la boucle de développement. Antigravity propose deux approches très complémentaires.

### 1. Approche 1 : commande intégrée `/browser` + Browser Allowlist

Si vous voulez simplement que l'Agent ouvre rapidement une prévisualisation locale (par exemple `http://127.0.0.1:4000`), consulte une documentation d'API en ligne ou vérifie rapidement les erreurs dans la console, la commande intégrée `/browser` directement dans la conversation est l'option la plus rapide.

Pour éviter que l'Agent ne s'égare sur des domaines non autorisés lors de ses recherches ou de ses clics, les paramètres de l'application de bureau Antigravity 2.0 incluent l'option **Browser Allowlist** (liste blanche de domaines). En y autorisant uniquement vos domaines de travail (comme `localhost`, `127.0.0.1` et quelques sites de documentation de référence), vous conservez la fluidité de la validation locale tout en verrouillant strictement le périmètre de navigation.

### 2. Approche 2 : validation fine avec Chrome DevTools MCP

Lorsque vous avez besoin d'une vérification reproductible, pilotée par des assertions et appuyée par des captures d'écran, **Chrome DevTools MCP** (`chrome-devtools`) se révèle bien plus puissant. Une fois connecté en local, la validation quotidienne repose généralement sur cet ensemble d'outils :

- **Cycle de vie des pages** : `new_page` pour ouvrir un nouvel onglet, `navigate_page` pour réutiliser l'onglet en naviguant, `close_page` pour fermer proprement en fin de contrôle ;
- **Lecture de structure et d'état** : `take_snapshot` pour inspecter l'arbre d'accessibilité et localiser des éléments, `evaluate_script` pour injecter du JavaScript et exécuter des assertions DOM/CSS par lot ;
- **Audit à l'exécution** : `list_console_messages` pour relever erreurs et avertissements front-end, `list_network_requests` pour repérer les requêtes 4xx/5xx en échec ;
- **Filet de sécurité visuel et performance** : `take_screenshot` pour capturer la page complète ou le premier écran afin d'effectuer un contrôle visuel, et `lighthouse_audit` pour un diagnostic rapide de performances et d'accessibilité.

En reliant « choix du mode d'édition + écriture du code + build + validation navigateur en boucle fermée », le workflow complet ressemble à ceci :

{% mermaid %}
flowchart TD
    A["Démarrer la tâche de code"] --> B{"Évaluer la portée des changements"}
    B -- "Complétion / saut rapide" --> C["Antigravity Tab"]
    B -- "Une fonction / commentaire local" --> D["Inline Command (Cmd+I / Ctrl+I)"]
    B -- "Refactoring multi-fichiers / nouvelle feature" --> E["Agent Mode / extension agy acp"]
    C --> F["Build local et lancement du serveur de prévisualisation"]
    D --> F
    E --> F
    F --> G["Ouvrir la page via /browser ou Chrome DevTools MCP"]
    G --> H["Défilement image par image pour le lazy-load + assertions evaluate_script<br/>Contrôle images / SVG Mermaid / débordement de tableaux"]
    H --> I["list_console_messages + list_network_requests<br/>+ revue visuelle take_screenshot"]
    I --> J{"Toutes les vérifications passent ?"}
    J -- "Anomalie détectée" --> K["Localiser la source et corriger automatiquement"]
    K --> F
    J -- "Tout est validé" --> L["Fermer l'onglet via close_page + arrêter le serveur local"]
{% endmermaid %}

---

## 4. Trois retours d'expérience issus de mes validations navigateur en local

Les trois pratiques ci-dessous ne sortent pas de la documentation : elles ont été forgées à force de pièges rencontrés en validant ce blog et des projets front-end réels avec Chrome DevTools MCP.

![Options agy acp mesurées en local et flux de validation navigateur automatisée avec Chrome DevTools MCP](/img/antigravity/13-ide-browser-workflow-demo.webp)

### 1. Regrouper automatiquement les onglets de session avec `browser-tab-group` sans polluer votre Chrome quotidien

Connecter Chrome DevTools MCP à votre navigateur Chrome habituel fait très vite apparaître une nuisance pénible : au fil d'une passe de validation, l'Agent ouvre cinq ou six onglets de prévisualisation locale qui se mélangent à vos onglets de recherche et de messagerie. À la fin, impossible de distinguer vos onglets personnels de ceux ouverts par l'Agent.

La solution que j'ai déployée en local combine un Skill léger (placé dans `~/.gemini/config/skills/browser-tab-group/`), une petite extension Chrome locale et le script `session-tab-url.py` :

```bash
# 1. Résoudre d'abord le titre de la session Antigravity courante et générer l'URL de redirection d'extension locale avec paramètres de groupe
python3 ~/.gemini/config/skills/browser-tab-group/scripts/session-tab-url.py \
  --url "http://127.0.0.1:4000/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/"
```

La commande renvoie une URL de la forme `chrome-extension://<ext_id>/group.html?group=<titre_session>&url=<url_cible>`. Lorsque vous passez cette URL à `new_page`, l'extension locale vérifie si un Tab Group portant ce nom existe déjà dans la fenêtre Chrome active : s'il n'existe pas, elle crée un groupe nommé d'après le titre de la session courante ; sinon, elle y range l'onglet avant de rediriger automatiquement vers l'URL cible.

Pour enchaîner ensuite le contrôle d'autres pages de la même passe, il suffit de réutiliser l'onglet existant du groupe via `navigate_page` au lieu d'en ouvrir de nouveaux ; une fois les vérifications terminées, un appel à `close_page` laisse votre barre d'onglets quotidienne parfaitement propre.

{% note info %}
**Code source avancé et isolation multi-sessions** : vous trouverez le code complet de l'extension Chrome MV3 `browser-tab-group`, le script `session-tab-url.py` ainsi que le proxy stdio à chargement différé lançant Chrome en mode debug à la demande dans [Ingénierie #2 : Proxy MCP à chargement différé et groupes d'onglets Chrome par session](/fr/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) ; si vous pilotez souvent le navigateur en parallèle depuis plusieurs sessions, poursuivez avec [#5 Piloter Chrome en parallèle sur plusieurs sessions sans conflits](/fr/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/).
{% endnote %}

### 2. Validation des images en lazy-load : ne sautez jamais directement en bas de page, utilisez `scrollIntoView` image par image

Les frameworks front-end modernes et les thèmes Hexo (comme Butterfly) activent par défaut le chargement différé (*lazy-load*) des images d'articles : tant qu'une image n'entre pas dans le viewport, elle n'affiche qu'un pixel de remplacement `1x1`.

Au début, pour aller vite dans mon script de validation, j'ai appelé `window.scrollTo(0, document.body.scrollHeight)` d'un seul coup jusqu'en bas de page. Résultat : le script criait à l'image cassée (`naturalWidth === 1`) sur plusieurs illustrations intermédiaires — alors qu'elles étaient parfaitement valides, mais le saut instantané avait été trop brutal pour laisser au navigateur le temps de déclencher leur `IntersectionObserver` ou leurs callbacks `scroll`.

En passant à cette version dans `evaluate_script`, qui centre chaque image une à une dans le viewport, émet explicitement un événement `scroll` et attend un court délai de chargement, les faux positifs sont immédiatement tombés à zéro :

```javascript
async () => {
  const imgs = Array.from(document.querySelectorAll('article img'));
  for (const img of imgs) {
    img.scrollIntoView({ block: 'center', behavior: 'instant' });
    window.dispatchEvent(new Event('scroll'));
    await new Promise((r) => setTimeout(r, 250));
  }
  const broken = imgs
    .filter((img) => !img.complete || img.naturalWidth <= 1)
    .map((img) => ({ src: img.currentSrc || img.src, w: img.naturalWidth }));
  const overflowTables = Array.from(document.querySelectorAll('table'))
    .filter((t) => t.scrollWidth > t.parentElement.clientWidth + 2)
    .length;
  return { totalImgs: imgs.length, broken, overflowTables };
}
```

Moins de 20 lignes suffisent pour contrôler d'un seul passage le chargement réel de toutes les images en lazy-load et l'absence de débordement horizontal sur les tableaux.

### 3. N'exposez jamais directement un navigateur authentifié en production à un Agent totalement autonome

Votre navigateur quotidien conserve généralement des cookies de session actifs pour le SSO d'entreprise, vos consoles cloud, GitHub, votre messagerie ou des interfaces de facturation. Laisser une tâche automatisée très privilégiée opérer directement dans ce contexte authentifié fait courir un risque majeur : un seul clic malheureux de l'Agent sur un bouton sensible peut avoir des conséquences difficiles à rattraper.

Deux réflexes d'isolation assurent une protection solide :

- **Liste blanche comme garde-fou** : configurez la **Browser Allowlist** dans l'application de bureau pour n'autoriser que les domaines locaux et les environnements de test strictement nécessaires au débogage ;
- **Contexte propre et isolé** : avec `new_page` de Chrome DevTools MCP, transmettez explicitement le paramètre `isolatedContext` (par exemple `isolatedContext: "audit"`) pour toute page nécessitant un état vierge ou impliquant des sessions sensibles. Cela crée un contexte navigateur totalement isolé, sans partage de cookies ni de stockage local avec le profil par défaut. Un détail à retenir : les URL de regroupement `chrome-extension://` ne se combinent pas avec `isolatedContext` — dans un contexte isolé, passez directement l'URL cible à `new_page`.

---

## 5. Les 5 pièges les plus courants avec l'IDE, les extensions et l'automatisation navigateur

Une fois la chaîne fonctionnelle, ce sont presque toujours les cinq détails ci-dessous qui font trébucher en production :

1. **Forcer `Cmd+I` (Inline Command) sur une modification multi-fichiers**
   Par conception, Inline Command reste strictement verrouillé à la sélection courante et ne touche jamais au reste du dépôt. Si vous sélectionnez une fonction pour modifier ses paramètres, il ne mettra pas à jour les six autres fichiers qui l'appellent, laissant la compilation couverte d'erreurs. Retenez la règle : Inline Command pour un bloc local, Agent Mode dès qu'une chaîne d'appels ou plusieurs fichiers sont concernés.
2. **Oublier `--ide-mcp-port` ou la dépendance `nc` en raccordant un éditeur à `agy acp`**
   Sur des images Linux minimalistes ou dans des conteneurs, on voit souvent `agy acp` répondre au chat tout en restant aveugle aux fichiers actuellement ouverts ou aux erreurs du panneau Problems. Neuf fois sur dix, soit `--ide-mcp-port` n'a pas été passé, soit `netcat` (`nc`) est absent de `$PATH`, empêchant le pont MCP côté outils IDE de s'établir.
3. **Omettre `--sandbox` lors du montage de `agy acp` dans un éditeur tiers**
   On pense volontiers à activer la sandbox terminal dans la CLI ou l'app de bureau, mais lorsqu'on rédige soi-même la commande ACP dans un éditeur tiers, on se contente souvent de `agy acp --stdio`. Si en parallèle l'approbation automatique est assouplie dans le client, l'Agent s'exécute sans filet. Inscrivez systématiquement `--sandbox` et `--process-per-session` dans vos arguments par défaut.
4. **Ne vérifier que la présence du DOM sans inspecter la console ni les captures réelles**
   Un script qui se contente d'affirmer que « le nœud de l'article est bien rendu » laisse passer des défauts subtils : des marqueurs `**` bruts visibles à l'écran à cause d'une ponctuation collée en CommonMark, un tableau CSS qui déforme la mise en page, ou une exception JavaScript silencieuse dans la console. Associez toujours `list_console_messages`, `list_network_requests` et `take_screenshot` pour combiner assertions automatisées et revue visuelle.
5. **Oublier de fermer les onglets temporaires et le serveur de prévisualisation après validation**
   Si l'Agent enchaîne directement sur le commit après sa passe de validation, votre navigateur accumule une dizaine d'onglets zombies `127.0.0.1:4000`, tandis qu'un `python3 -m http.server` ou un `hexo server` reste accroché au port en arrière-plan, provoquant un `Address already in use` à la passe suivante. Intégrez systématiquement `close_page` et l'arrêt du processus de prévisualisation temporaire dans la clôture de toute validation.

---

## Navigation dans la série

- Sommaire : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
- Article précédent : [Application de bureau Antigravity 2.0 et Remote Control](/fr/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)
- Article suivant : [Moteur de permissions, sandbox terminal OS et gouvernance de politiques d'entreprise](/fr/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/)
