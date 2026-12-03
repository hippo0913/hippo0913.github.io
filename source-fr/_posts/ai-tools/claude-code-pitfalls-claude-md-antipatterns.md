---
title: "7 anti-patterns à éviter dans votre CLAUDE.md"
date: 2026-04-07 13:00:00
updated: 2026-04-07 13:00:00
tags:
  - Claude Code
  - Contexte et règles
categories:
  - Outils IA
series: claude-code-advanced
series_index: 3
description: "CLAUDE.md est votre fichier de configuration le plus important. Mal rédigé, il fait pourtant plus de mal que de bien : voici 7 anti-patterns courants et les bonnes pratiques correspondantes."
cover: /img/covers/claude-workflow.webp
---

Le contenu de `CLAUDE.md` est chargé dans la fenêtre de contexte à chaque conversation. Un fichier `CLAUDE.md` de 700 lignes consomme environ 8 000 à 10 000 tokens sur les 200K tokens que compte la fenêtre de contexte de Claude Code — cela paraît modeste à première vue, mais une fois ajoutés vos prompts, vos fichiers de code et l'historique de la conversation, cet espace fond très vite. Plus votre `CLAUDE.md` est volumineux, moins il reste de place pour le travail réel.

Cet article regroupe en trois thèmes les 7 pièges que j'ai rencontrés : comment rédiger les règles, où les placer et comment les maintenir. Chaque partie associe exemples erronés et correctifs, suivis d'une antisèche récapitulative en fin d'article.

<!-- more -->

---

## Trois principes pour rédiger vos règles : concision, direction et précision

Trois des sept anti-patterns tiennent directement à la formulation des règles elles-mêmes : un fichier trop long (anti-pattern 1), des interdictions sans alternative (anti-pattern 2) et des consignes trop abstraites (anti-pattern 7). Regroupons-les en trois principes.

### Principe 1 : rester sous les 200 lignes

Tout entasser dans `CLAUDE.md` — conventions du projet, décisions historiques, documentation d'architecture — donne une impression d'exhaustivité, mais oblige Claude à tout relire à chaque session. Un `CLAUDE.md` de moins de 200 lignes pèse environ 2 000 à 3 000 tokens, un coût tout à fait raisonnable. Au-delà de 500 lignes, il est temps d'alléger.

Le contexte du projet et les dossiers de décision d'architecture (ADR) ont leur place dans des documents dédiés : une simple mention dans `CLAUDE.md` du type « Pour les décisions d'architecture, voir `docs/adr/` » suffit. Claude ira les consulter de lui-même dès qu'il en aura besoin.

```markdown
# CLAUDE.md 推荐结构（约 100 行）

## 项目信息（5-10 行）
框架、语言、数据库、关键目录

## 代码规范（15-20 行）
命名、错误处理、日志等日常开发中最常用的约定

## 注意事项（5-10 行）
安全要求、不能做的事情

## 常用命令（5 行）
build、test、deploy
```

### Principe 2 : préférer les consignes positives aux simples interdictions

Le problème des règles qui se contentent de dire « ne fais pas A », c'est que Claude sait qu'il doit éviter A, mais ne sait pas s'il doit opter pour B ou pour C. Si vous écrivez simplement « Ne pas utiliser `fmt.Println` », Claude risque de passer à `log.Println` alors que vous attendiez le logger personnalisé du projet.

Associez toujours la bonne pratique à chaque interdiction :

```markdown
# 错误：只有禁止
- 不要用 fmt.Println
- 不要硬编码
- 不要忽略错误

# 正确：禁止 + 方向
- 日志用 internal/logger，不要用 fmt.Println
- 密钥从环境变量读取，不要硬编码
- 所有错误必须显式处理并返回，不要用 _ 忽略
```

### Principe 3 : être suffisamment concret pour être exécutable

Des règles comme « garder le code propre » ou « suivre les bonnes pratiques » n'apportent strictement rien à Claude. « Propre » et « de haute qualité » recouvrent des réalités très différentes selon les développeurs : Claude peut juger qu'ajouter 10 lignes de commentaires à chaque fonction est un gage de qualité, tandis que vous préférez ne commenter que lorsque c'est réellement nécessaire.

Remplacez les formulations abstraites par des instructions concrètes :

```markdown
# 抽象 → 具体
"保持代码整洁"       → "所有公共函数必须有 godoc 注释，私有函数不需要"
"写高质量代码"       → "所有函数不超过 50 行，超过就拆分"
"遵循最佳实践"       → "错误处理用 internal/errors 包的 Wrap 方法，不直接返回 error"
"注意安全性"         → "所有 SQL 查询使用参数化，禁止字符串拼接 SQL"
```

Critère simple : en lisant la règle, Claude peut-il l'appliquer directement sans avoir à deviner ? Si oui, la règle est bien formulée.

---

## Frontières de responsabilité : global, projet et Hooks

L'anti-pattern 3 (placer des règles propres à un projet dans le `CLAUDE.md` global) et l'anti-pattern 6 (mettre dans `CLAUDE.md` une règle qui devrait être un Hook) relèvent au fond du même problème : la règle n'est pas au bon endroit.

### Répartition entre trois niveaux : global, projet et Hooks

| Niveau de configuration | Emplacement du fichier | Portée | Contenu adapté | Exemples |
|--------|---------|---------|-----------|------|
| `CLAUDE.md` global | `~/.claude/CLAUDE.md` | Tous les projets | Habitudes générales de travail, préférences de langue | « Répondre en français », « Privilégier les commandes non interactives » |
| `CLAUDE.md` projet | `CLAUDE.md` à la racine du projet | Projet courant | Conventions spécifiques, structure des répertoires, règles de nommage | « API avec le framework Gin », « Base de données PostgreSQL » |
| Hook | `.claude/settings.json` | Projet courant | Règles à appliquer de manière strictement obligatoire | « Le build doit réussir avant tout commit », « Interdire `rm -rf` » |

Erreur classique : écrire « Base de données PostgreSQL » dans le `CLAUDE.md` global. Résultat : lorsque vous basculez sur votre projet de blog, Claude continue d'essayer d'appliquer des conventions PostgreSQL.

### Contraintes dures (Hooks) vs contraintes souples (`CLAUDE.md`)

Les règles de `CLAUDE.md` reposent sur la discipline de Claude, mais il ne s'en souviendra pas systématiquement. Une règle impérative comme « exécuter `hexo generate` avant chaque commit pour vérifier le build » doit être imposée par un Hook.

Format de configuration réel d'un Hook (`.claude/settings.json`) :

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "if": "Bash(git commit *)",
            "command": "hexo generate || { echo 'Hexo 构建失败，禁止提交' >&2; exit 2; }"
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "notify.sh"
          }
        ]
      }
    ]
  }
}
```

Règle de décision simple : si le non-respect d'une consigne entraîne des conséquences graves (échec du build, perte de données, faille de sécurité), passez par un Hook. S'il s'agit seulement de préférences ou de style, `CLAUDE.md` suffit.

---

## Pièges de maintenance : générer sans relire et laisser vieillir

L'anti-pattern 4 (laisser Claude générer `CLAUDE.md` sans retouche) et l'anti-pattern 5 (ne jamais le mettre à jour) vont de pair : le premier part sur de mauvaises bases, le second néglige l'entretien dans la durée.

### Générer sans relire : un mauvais point de départ

Si vous ouvrez un projet vide et demandez à Claude de « rédiger un `CLAUDE.md` », vous obtiendrez généralement des généralités standardisées — « suivre les bonnes pratiques Go », « bien commenter le code », « utiliser des codes d'erreur standard ». Or, dans mon projet backend Go, je n'utilise pas les codes d'erreur HTTP standard, mais un système personnalisé de codes d'erreur métier. Le `CLAUDE.md` généré par Claude n'en disait pas un mot.

La valeur d'un `CLAUDE.md` ne réside pas dans son formalisme, mais dans sa fidélité à votre connaissance réelle du projet. Vous pouvez tout à fait demander à Claude une première ébauche, à condition de relire chaque ligne et de corriger tout ce qui ne correspond pas à la réalité.

### Ne pas mettre à jour : des règles qui induisent en erreur

Un `CLAUDE.md` écrit au lancement du projet puis figé pendant des mois ne suit plus l'évolution du code. La règle « Toutes les API renvoient du JSON » a peut-être évolué vers « Certaines API renvoient du Protobuf ». Une règle obsolète est pire que l'absence de règle : elle oriente activement Claude dans la mauvaise direction.

**Quand mettre à jour `CLAUDE.md` :**

```markdown
# CLAUDE.md 更新触发时机
- 发现 Claude 的输出不符合预期 → 补充正确规则
- 项目引入新框架或新工具 → 添加相关约定
- 团队做了新的技术决策 → 更新对应规则，删除旧的
- 删除或重构了某个模块 → 清理相关规则
- 定期回顾（建议每月一次）→ 删除不再适用的规则
```

Procédure à suivre lorsque Claude a un comportement inattendu : vérifiez d'abord si une règle correspondante figure dans `CLAUDE.md` → s'il n'y en a pas, ajoutez une consigne concrète → si elle existe déjà mais n'est pas respectée, c'est qu'elle est trop abstraite ou qu'elle mérite d'être promue en Hook.

---

## Antisèche récapitulative

| Anti-pattern | Symptôme | Bonne pratique | Emplacement |
|--------|------|---------|---------|
| Fichier fourre-tout | 700 lignes regroupant toutes les normes | Moins de 200 lignes, uniquement l'essentiel du quotidien | `CLAUDE.md` projet |
| Interdictions seules | Liste de « ne pas faire » sans alternative | Associer la bonne pratique à chaque interdiction | `CLAUDE.md` projet |
| Règles projet en global | Nom de framework dans `~/.claude/CLAUDE.md` | Habitudes générales en global, règles projet dans le répertoire du projet | Global vs projet |
| Générer sans relire | Utiliser tel quel le fichier généré par Claude | Relire ligne par ligne et adapter à la réalité du projet | `CLAUDE.md` projet |
| Écrire et oublier | Aucune mise à jour pendant des mois | Revue mensuelle + ajout de règle à chaque incident | `CLAUDE.md` projet |
| Hook mis dans `CLAUDE.md` | Vérification pré-commit écrite dans `CLAUDE.md` | Imposer les règles obligatoires via un Hook | `.claude/settings.json` |
| Règles trop abstraites | « Suivre les bonnes pratiques » | Formuler des consignes concrètes et directement exécutables | `CLAUDE.md` projet |

**Modèle minimal de `CLAUDE.md`** (prêt à copier et adapter) :

```markdown
# 项目名

## 项目信息
- 框架/语言：
- 关键目录：

## 代码规范
- 命名风格：
- 错误处理：
- 日志工具：

## 禁止事项
- 不要 xxx，改用 yyy（每条都带方向）

## 常用命令
- 构建：
- 测试：
- 部署：
```

La qualité d'un `CLAUDE.md` ne se mesure pas à l'étendue de ce qu'il couvre, mais à la justesse, à la précision et au caractère directement exécutable de chaque règle. Commencez par sécuriser ces trois points ; le reste viendra naturellement au fil de la maintenance.

---

## Navigation de la série

- Sommaire : [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Article précédent : [Contexte saturé : guide de survie pour les tâches longues avec Claude Code](/fr/2026/04/07/ai-tools/claude-code-pitfalls-context-management/)
- Article suivant : [Comment donner des instructions à Claude Code : techniques de prompting en pratique](/fr/2026/04/07/ai-tools/claude-code-mindset-prompting/)
