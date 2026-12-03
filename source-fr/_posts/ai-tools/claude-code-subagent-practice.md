---
title: "Claude Code Subagent en pratique : réécrire 20 articles de blog en parallèle"
date: 2026-03-25 16:30:00
updated: 2026-03-25 16:30:00
tags:
  - Claude Code
  - Orchestration multi-agents
categories:
  - Outils IA
series: claude-code
series_index: 31
description: "Utiliser les Subagents de Claude Code pour réécrire 20 articles de blog en parallèle : configuration complète, pièges liés à la limite de débit (rate limit) et analyse comparative de productivité."
cover: /img/covers/claude-extensions.webp
---

> 💬 hippo : Voici un retour d'expérience réel sur l'utilisation des Subagents pour paralléliser la réécriture d'articles de blog. Passer d'une rédaction « séquentielle, article par article » à « 20 articles réécrits simultanément en parallèle » a nettement amélioré mon efficacité, non sans me heurter au passage aux limites de débit de l'API.

---

## 1. Contexte : pourquoi utiliser des Subagents ?

J'avais 27 articles de lecture approfondie de la documentation officielle de Claude Code à réécrire. Leur qualité initiale laissait franchement à désirer :
- Contenu creux et très formaté, presque uniquement basé sur des modèles génériques
- Absence des exemples de code et des formats de configuration issus des tutoriels officiels
- Des formules toutes faites, sans véritable explication conceptuelle de fond

**Le problème de la rédaction séquentielle** : à chaque nouvel article écrit, la fenêtre de contexte s'alourdit. Arrivé au 10e article, Claude commence à « oublier » les exigences du modèle et la qualité chute.

**Les avantages des Subagents** :
- Chaque Subagent dispose de sa propre fenêtre de contexte indépendante
- Ils peuvent s'exécuter en parallèle, sans interférer les uns avec les autres
- Le fil principal se contente d'attendre les résultats

<!-- more -->

---

## 2. Configuration du Subagent

### 2.1 Créer un modèle d'article

Définissez les critères de réécriture dans `.claude/templates/doc-rewrite-template.md` :

```markdown
# Claude Code 官方文档精读模板

## 文章结构

每篇文章必须包含以下部分：

### Front Matter

\`\`\`yaml
---
title: 精读官方文档：{主题名称}
date: {YYYY-MM-DD HH:mm:ss}
tags: [Claude Code, AI 工具, 官方文档精读]
categories: [AI 工具系列]
series: claude-code
series_index: {序号}
description: {50-100字摘要，包含关键概念}
source_url: {官方文档原链接}
---
\`\`\`

## 验收标准

| 元素 | 要求 | 最低数量 |
|------|------|---------|
| 代码块 | 必须注明语言 | ≥2 个 |
| 配置示例 | JSON/YAML/Bash，可复制使用 | ≥1 个 |
| 表格 | 参数说明表，有表头 | ≥1 个 |
| 官方概念解释 | 不是套话，有具体内容 | 每节都有 |
| 个人经验 | 真实的踩坑或建议 | ≥1 条 |
| 字数 | 不含 Front Matter | ≥1000 字 |

## 禁止出现的空洞内容

❌ 以下内容视为不合格：
- "这个功能是 Claude Code 功能体系中的重要组成部分"
- "实践出真知，不如自己动手试一次"
- "场景驱动学习，遇到具体问题时再查文档"
```

### 2.2 Créer la définition du Subagent

Définissez un Subagent personnalisé dans `.claude/agents/doc-writer.md` (veillez à bien inclure le YAML Front Matter : `name` et `description` sont des champs obligatoires pour que Claude Code reconnaisse l'Agent) :

```markdown
---
name: doc-writer
description: 负责按模板重写 Claude Code 官方文档精读文章。当主线程需要并行批量重写 official-docs 文章时调用。
tools: Read, Write, WebFetch, WebSearch
---

# Claude Code 官方文档精读文章写作 Agent

你是一个专门负责重写 Claude Code 官方文档精读文章的 Agent。

## 任务目标

将低质量的官方文档精读文章重写为高质量、有实质内容的文章。

## 工作流程

1. **阅读模板**：先阅读 `.claude/templates/doc-rewrite-template.md`
2. **阅读原文**：阅读指定的现有文章
3. **获取官方文档**：使用 WebFetch 获取官方文档原文
4. **按模板写作**：按照模板结构重写文章
5. **自检验收**：检查代码块≥2、配置示例≥1、表格≥1

## 输出格式

完成后输出简短总结：文章路径、代码块数量、配置示例数量、表格数量。
```

---

## 3. Lancer des Subagents pour réécrire en parallèle

### 3.1 Lancer un seul Subagent

Utilisez l'outil `Agent` pour démarrer une tâche en arrière-plan :

```text
Agent "重写 sub-agents.md 文档"
Prompt:
你是一个文档重写 Agent。请按照以下步骤完成任务：

1. 阅读文章模板：`.claude/templates/doc-rewrite-template.md`
2. 阅读现有文章：`source/_posts/ai-tools/official-docs/sub-agents.md`
3. 获取官方文档原文：https://code.claude.com/docs/zh-CN/sub-agents
4. 按照模板结构重写文章

完成后输出简短总结。

Options:
- run_in_background: true  ← 关键：后台运行
- subagent_type: "general-purpose"
```

### 3.2 Lancer plusieurs Subagents en parallèle

**Point clé** : appelez plusieurs outils Agent au sein d'**un seul et même message** pour obtenir un véritable parallélisme :

```text
┌─────────────────────────────────────────────────────┐
│              主线程（Main Thread）                    │
│                                                     │
│  Agent(sub-agents.md) ────┐                        │
│  Agent(skills.md) ────────┼──→ 后台并行执行         │
│  Agent(mcp.md) ───────────┤    （独立上下文窗口）   │
│  Agent(settings.md) ──────┤                        │
│  Agent(cli-reference.md) ─┘                        │
└─────────────────────────────────────────────────────┘
                        ↓
              等待通知，逐个收到完成结果
```

Sur les 27 articles de lecture approfondie de la documentation officielle, j'ai d'abord peaufiné manuellement 4 articles de référence (`claude-quickstart`, `claude-setup`, `how-claude-code-works`, `hooks`), puis j'ai lancé d'un seul coup **23 Subagents** en parallèle pour traiter les **23 articles** restants.

---

## 4. Statistiques des résultats

### 4.1 Résultats de la première passe en parallèle (23 articles)

| Statut | Nombre | Articles |
|--------|--------|----------|
| ✅ Réussis dès la première passe | **17 articles** | `sub-agents`, `skills`, `mcp`, `cli-reference`, `settings`, `best-practices`, `desktop-quickstart`, `github-actions`, `claude-overview`, `vs-code`, `jetbrains`, `legal-and-compliance`, `slack`, `claude-code-on-the-web`, `third-party-integrations`, `remote-control`, `browser-control` |
| ❌ Limite de débit atteinte (relancés par lots) | **6 articles** | `troubleshooting`, `memory`, `common-workflows`, `gitlab-ci-cd`, `features-overview`, `scheduled-tasks` |

### 4.2 Qualité d'un article individuel

Prenons `sub-agents.md` comme exemple :

| Indicateur | Exigence | Résultat obtenu |
|------------|----------|-----------------|
| Blocs de code | ≥ 2 | **6** (YAML, Bash, JSON CLI) |
| Exemples de configuration | ≥ 1 | **3** (configurations complètes de Subagent) |
| Tableaux | ≥ 1 | **3** (emplacements de fichiers, champs de configuration, comparatif des agents intégrés) |
| Longueur | ≥ 1 000 caractères | **Environ 2 000+ caractères** |

---

## 5. Pièges rencontrés

### Piège 1 : limite de débit de l'API (rate limit)

**Problème** : lancer plus de 20 Subagents simultanément a déclenché la limite de débit de l'API (erreur 429).

```text
API Error: 429 {"error":{"code":"1302","message":"您的账户已达到速率限制"}}
```

**Cause** : chaque Subagent effectue ses propres appels API ; un trop grand nombre d'exécutions parallèles déclenche la limitation de débit.

**Solutions** :
1. Réduire le degré de parallélisme (3 à 5 Subagents par lot recommandés)
2. Introduire un délai entre chaque lot
3. Ou accepter quelques échecs partiels et relancer ces tâches par la suite

### Piège 2 : le Stop Hook est déclenché par chaque Subagent

**Problème** : j'avais configuré un Stop Hook pour envoyer des notifications Feishu, et j'ai reçu plus de 20 notifications d'un coup.

**Cause** : **chaque Subagent déclenche le Stop Hook lorsqu'il se termine**, avec un `transcript_path` pointant vers l'enregistrement de la sous-session.

**Impact** : le contenu des notifications affichait la description de tâche de type « réécrire xxx.md » au lieu du message utilisateur de la session principale.

**Solutions** :
- Si vous ne souhaitez pas recevoir une avalanche de notifications, désactivez temporairement le Stop Hook pendant les tâches en parallèle
- Ou acceptez ce comportement comme normal

### Piège 3 : impossible de « rappeler » un Subagent déjà lancé

**Problème** : l'utilisateur souhaite arrêter tous les Subagents en cours, mais il est impossible d'annuler activement des tâches déjà lancées en arrière-plan.

**Cause** : une fois démarré, un Subagent s'exécute de manière autonome en arrière-plan ; il faut attendre qu'il se termine de lui-même.

**Solutions** :
1. Attendre la fin naturelle de leur exécution (ceux en échec se terminent très vite)
2. Fermer la session en cours (les Subagents ne se poursuivent pas dans une nouvelle session)

---

## 6. Comparaison d'efficacité

| Approche | 27 articles | Remarques |
|----------|-------------|-----------|
| Séquentiel (`/clear` entre chaque article) | ~27 sessions | Relecture du modèle à chaque session, faible efficacité |
| Subagents en parallèle (5 par lot) | ~6 sessions | Le fil principal attend simplement, 4 à 5 fois plus rapide |
| Subagents en parallèle (20+ simultanés) | 1 session | Déclenche la limite de débit, taux de réussite en baisse |

**Bonne pratique** : **3 à 5 articles par lot, avec une pause de 2 à 3 minutes entre les lots**, afin d'obtenir un gain de productivité de 3 à 5 fois sans déclencher de limitation de débit.

---

## 7. Code complet

### Script de lancement (fil principal)

```bash
# 创建配置文件
mkdir -p .claude/agents .claude/templates

# 启动并行 Subagent（建议 5 个一批）
# 注意：在单条消息中调用多个 Agent 工具
```

```json
// 示例：并行启动 5 个
[
  {"tool": "Agent", "description": "重写 article1.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article2.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article3.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article4.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article5.md", "prompt": "...", "run_in_background": true}
]
```

---

## 8. En résumé

**Cas d'usage adaptés aux Subagents** :
- ✅ Traitement par lots de tâches similaires (comme la réécriture de plusieurs articles)
- ✅ Besoin de contextes isolés pour éviter les interférences
- ✅ Tâches pouvant s'exécuter de manière totalement indépendante

**Cas d'usage inadaptés aux Subagents** :
- ❌ Tâches présentant des dépendances entre elles
- ❌ Tâches nécessitant de fréquentes confirmations interactives
- ❌ Quota API restreint (risque élevé de déclencher la limite de débit)

**Bénéfice principal** : pour le temps d'attente d'une seule session, vous multipliez le débit de traitement par 3 à 5.

---

## Articles connexes

- [Lecture approfondie de la doc officielle : Subagents (sous-agents)](/fr/2026/03/19/ai-tools/official-docs/sub-agents/) — Analyse complète de la documentation officielle sur les Subagents
- [Claude Code Hooks en pratique : notifications automatiques de fin de tâche](/fr/2026/03/25/ai-tools/claude-code-hooks-practice/) — Configuration des Hooks pour les notifications de fin de tâche

---

*Dernière mise à jour : 2026-03-25*
