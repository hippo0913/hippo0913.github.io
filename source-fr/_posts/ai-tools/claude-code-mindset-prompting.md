---
title: "Comment donner des instructions à Claude Code : techniques de prompting en pratique"
date: 2026-04-07 11:00:00
updated: 2026-04-07 11:00:00
tags:
  - Claude Code
  - Workflow et prise en main
categories:
  - Outils IA
series: claude-code-advanced
series_index: 4
description: "Un prompt dans Claude Code n'est pas une simple discussion : c'est une mission confiée à un Agent. Quatre principes clés, une antisèche et un modèle prêt à copier pour obtenir à chaque fois le résultat attendu."
cover: /img/covers/claude-workflow.webp
---

Un jour, j'ai demandé à Claude Code d'« optimiser les fichiers de configuration ». Il a entièrement réécrit `_config.yml` et `_config.butterfly.yml` : mise en forme modifiée, commentaires supprimés, palette de couleurs du thème changée. En ouvrant l'aperçu local, toute la mise en page du site était cassée. Après avoir fait un rollback, j'ai longuement réfléchi à l'incident : la cause racine ne venait pas d'un manque de capacité de Claude, mais d'une consigne beaucoup trop floue.

<!-- more -->

Tout repose sur une idée simple : **parler à Claude Code, ce n'est pas discuter, c'est assigner une tâche à un Agent**. Une conversation peut rester vague ; une mission, elle, doit être précise. Une fois ce modèle mental acquis, tout le reste n'est plus qu'une question de technique.

---

## Quatre principes fondamentaux

### Principe 1 : énoncer l'objectif, pas les étapes

Claude est un exécutant capable de jugement, pas une machine qui se contente de suivre des ordres pas à pas. Lui dire « ce que je veux obtenir » donne de bien meilleurs résultats que lui dicter « comment faire ».

**Avant** :

> Commence par lire main.go, puis regarde le répertoire router, trouve la route /api/users, modifie son handler pour qu'il interroge la base de données au lieu de renvoyer des données codées en dur, puis lance les tests et fais un commit s'ils passent.

**Après** :

> La route `/api/users` renvoie actuellement des données codées en dur ; modifie-la pour qu'elle interroge la base de données. Assure-toi que tous les tests existants passent avant de commiter.

La seconde version est plus courte et pourtant bien plus claire. Claude saura lire les fichiers, localiser la route, modifier le code et lancer les tests par lui-même — inutile de le guider par la main à chaque étape.

### Principe 2 : poser des contraintes, pas seulement une description

Se contenter de dire « améliore ça » revient à ne rien dire. Il faut expliciter ce que « bon » signifie.

**Avant** :

> Optimise cette fonction.

**Après** :

> Optimise la fonction `ListUsers` dans `internal/service/user.go`, avec les contraintes suivantes :
> 1. Réduire la complexité temporelle en dessous de O(n)
> 2. Ne pas modifier la signature de la fonction
> 3. Conserver la compatibilité avec les tests existants

Ces trois contraintes (objectif de performance, stabilité de l'interface, maintien des tests) valent infiniment mieux qu'un vague « optimise ».

### Principe 3 : donner une référence plutôt que partir de zéro

Si vous avez déjà en tête le résultat souhaité, pointer Claude vers un fichier de référence est dix fois plus rapide que de tout décrire par écrit.

**Avant** :

> Écris un middleware de gestion d'erreurs capable d'intercepter les panics, de renvoyer une réponse d'erreur au format JSON et d'enregistrer des logs.

**Après** :

> En t'inspirant du style de `internal/middleware/auth.go`, écris un middleware de gestion d'erreurs qui intercepte les panics, renvoie une réponse d'erreur JSON et enregistre des logs.

La simple mention « en t'inspirant du style de `auth.go` » vous évite des paragraphes entiers sur les conventions de nommage, la structure des packages ou le format des codes d'erreur.

### Principe 4 : découper les tâches complexes

Un gros prompt vaut moins que trois petits prompts. Non pas parce que Claude ne saurait pas traiter un texte long, mais parce que l'exécution par étapes vous permet de vérifier le résultat à chaque jalon et d'ajuster la trajectoire.

Prenons l'exemple d'un « refactoring du module utilisateur », découpé en trois étapes :

```bash
# 第一步：只分析，不改代码
> 看一下 internal/service/user.go，当前 800 行。
> 列出你认为应该拆分的方法和拆分方案，不要改代码。

# 第二步：确认后只改模型层
> 按上一步的方案，把认证方法提取到 auth.go。
> 只改模型层，不动 API，确保编译通过。

# 第三步：模型改完后更新上层
> 基于 new model 更新 API 层和测试。确保所有测试通过。
```

---

## Antisèche des principes

Ce tableau récapitulatif vous permet de comparer rapidement les quatre principes ; un coup d'œil suffit avant de rédiger votre prompt.

| Principe | Formulation instinctive | Formulation recommandée | Bénéfice clé |
|---|---|---|---|
| Énoncer l'objectif, pas les étapes | « Lis d'abord le fichier A, puis regarde B, trouve la fonction C et change-la en D » | « La fonction C a actuellement le comportement X, modifie-la pour obtenir Y » | Claude planifie lui-même le chemin et évite les oublis |
| Poser des contraintes, pas juste une description | « Optimise un peu ça » | « Optimise sans changer la signature, tous les tests doivent passer » | Cadre clairement le périmètre et évite les modifications excessives |
| Donner une référence plutôt que partir de zéro | « Écris un middleware qui intercepte les panics et renvoie du JSON » | « En suivant le style de `auth.go`, écris un middleware de gestion d'erreurs » | Hérite automatiquement du style de code et des conventions du projet |
| Découper les tâches complexes | « Refactorise tout le module utilisateur » | Analyser d'abord → modifier le modèle → mettre à jour l'API | Contrôle possible à chaque étape, trajectoire ajustable |

---

## Techniques avancées : rendre vos prompts plus précis

### Utiliser `CLAUDE.md` pour des contraintes persistantes

Répéter les mêmes contraintes dans chaque prompt devient vite fastidieux. Inscrivez vos règles transverses dans le fichier `CLAUDE.md` du projet : Claude les chargera automatiquement à chaque démarrage. Voici par exemple les contraintes de mon propre dépôt de blog :

```yaml
# CLAUDE.md 片段
## 核心约束
- 不可逆操作必须确认（删除、覆写不可恢复的内容）
- 只做被要求的事，不自行扩展范围
- 不确定时问我，不猜

## 文章规范
- 每篇文章最多 2 个标签
- 代码块必须指定语言
- 修改后自动 commit + push
```

Ainsi, chaque fois que vous demandez « écris un article », Claude respecte automatiquement ces règles sans qu'il soit nécessaire de les rappeler dans le prompt.

### Préférer les références de fichiers aux descriptions textuelles

Inutile de décrire avec des mots à quoi ressemble votre code : demandez directement à Claude d'aller le lire.

**Formulation inefficace** :

> Ma configuration de base de données se trouve dans le répertoire config, dans le fichier qui commence par db ; il y a un paramètre de pool de connexions `max_open_conns`, passe-le de 100 à 200.

**Formulation efficace** :

> Passe `max_open_conns` de 100 à 200 dans `config/db.go`.

### Délimiter le périmètre d'exécution de l'Agent

Pour toute opération sensible, indiquez explicitement à Claude ce qu'il n'a pas le droit de toucher :

```bash
> 给 user API 加分页功能。
> 约束：只改 internal/handler/user.go 和 internal/service/user.go，
> 不动数据库 schema，不改前端。
```

Cette approche par « liste blanche » est infiniment plus efficace qu'un vague « fais attention ».

---

## Modèle de prompt universel (prêt à copier)

Au quotidien, la majorité de vos prompts peuvent suivre cette structure :

```bash
# === Prompt 模板 ===
# 【目标】要做什么（一句话说清楚）
# 【上下文】相关文件路径、当前状态
# 【约束】什么不能变、什么必须满足
# 【参考】参照哪个文件/风格（可选）
# 【验收】怎么算做完（测试通过？手动验证？）

# === 实际使用示例 ===
# 【目标】给用户列表 API 加分页
# 【上下文】internal/handler/user.go 的 ListUsers 方法
# 【约束】不改数据库 schema，保持现有返回格式
# 【参考】参考 internal/handler/order.go 的 ListOrders 分页实现
# 【验收】单元测试通过 + 手动验证返回数据正确
```

Vous n'êtes pas obligé de remplir chaque rubrique à chaque fois, mais **l'objectif doit toujours figurer en première ligne**, **immédiatement suivi des contraintes**. Prenez cette habitude, et vous constaterez une nette hausse de qualité dans les sorties de Claude Code.

---

Écrire un bon prompt se résume à trois choses : **clarifier l'objectif, tracer les limites et fournir suffisamment de contexte**. La prochaine fois que vous donnerez une instruction à Claude Code, prenez dix secondes pour faire ces trois vérifications :

1. Ma formulation contient-elle des mots flous ? (« optimiser », « nettoyer », « améliorer » en font partie)
2. Ai-je précisé clairement ce qu'il ne faut pas modifier ?
3. Existe-t-il déjà du code pouvant servir de référence ?

Répondez à ces trois questions avant d'envoyer votre prompt, et vous doublerez votre efficacité.

---

## Navigation dans la série

- Sommaire : [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Article précédent : [7 anti-patterns à éviter dans votre CLAUDE.md](/fr/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/)
- Article suivant : [Quand faire confiance à Claude Code et quand reprendre la main](/fr/2026/04/07/ai-tools/claude-code-mindset-trust/)
