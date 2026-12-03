---
title: "Bien utiliser Claude Code : synthèse de mes meilleures pratiques"
date: 2026-03-12 19:50:00
updated: 2026-03-12 19:48:00
tags:
  - Claude Code
  - Workflow et prise en main
categories:
  - Outils IA
series: claude-code
series_index: 1
description: "Méthode d'utilisation de Claude Code combinant bonnes pratiques officielles et pièges rencontrés sur le terrain : du modèle mental à la nature et l'arbre de décision des six grands outils (CLAUDE.md, Skills, Hooks, Subagents, MCP, Plugins), avec structure complète de projet et SOP."
cover: /img/covers/claude-workflow.webp
---

> Cet article rassemble une méthode d'utilisation de Claude Code que j'ai formalisée
> au fil de nombreux échanges avec Claude lors de la création de mon blog personnel. Elle combine recommandations officielles et pièges rencontrés sur le terrain.
> Il ne s'agit pas d'un manuel de référence figé une fois pour toutes, mais d'un journal d'évolution mis à jour au fil de ma pratique quotidienne.

---

## Comment lire cet article

| Votre situation | Sections à privilégier |
|-----------------|------------------------|
| Vous débutez avec Claude Code | Chapitres 1 → 5, cela suffit largement |
| Vous l'utilisez depuis quelque temps et voulez approfondir | Concentrez-vous sur le chapitre 4 (Skills) et le chapitre 5 (Hooks) |
| Vous planifiez un projet complexe | Chapitres 6 → 8 |
| Vous voulez vérifier rapidement « quel outil choisir » | Passez directement à l'arbre de décision du chapitre 2 |

---

<!-- more -->

## 1. Adopter d'abord le bon modèle mental

Beaucoup de développeurs qui découvrent Claude Code l'abordent comme un « outil d'autocomplétion de code plus intelligent ».
Cette vision est erronée et vous empêchera d'en tirer le meilleur parti.

**La bonne approche : Claude Code est un collaborateur IA installé dans votre terminal.**

Son rôle ne se limite pas à écrire du code ; il peut aussi :
- comprendre la structure et la logique de l'ensemble de votre projet ;
- écrire ses propres scripts, exécuter des commandes et analyser leurs résultats ;
- diagnostiquer les erreurs et se corriger tout seul ;
- transmettre du contexte entre plusieurs tâches et collaborer sur plusieurs fronts.

Votre relation avec lui n'est donc pas un échange de « questions-réponses », mais plutôt : **« vous formulez le besoin, il exécute, vous validez les points de contrôle »**.

---

## 2. Nature et arbre de décision des six outils

Claude Code met à disposition six mécanismes d'extension.

**Le principe clé à retenir :**

> `CLAUDE.md` et les Hooks sont **déterministes** — ils s'exécutent à chaque fois, sans exception.
> Les Skills et les Agents sont **probabilistes** — Claude s'appuie sur son propre jugement pour décider quand les invoquer.
> Cette distinction conditionne tous vos choix d'architecture.

| Outil | Nature | Mode de déclenchement | Déterminisme |
|-------|--------|-----------------------|--------------|
| **CLAUDE.md** | Mémoire permanente du projet | Lu automatiquement à chaque démarrage | ✅ Déterministe |
| **Skills** | Manuels spécialisés chargés à la demande | Correspondance automatique ou `/commande` | ⚡ Probabiliste |
| **Hooks** | Garde-fous impératifs pilotés par événements | Déclenchés automatiquement sur un événement donné | ✅ Déterministe |
| **Subagents** | Collaborateurs spécialisés à contexte isolé | Lancés par l'agent principal | ⚡ Probabiliste |
| **MCP** | Connecteurs vers le monde extérieur | Lors des appels d'outils | ✅ Déterministe |
| **Plugins** | Format d'empaquetage et de distribution des outils ci-dessus | Actifs après installation | - |

### Arbre de décision pour choisir le bon outil

Face à un nouveau besoin, posez-vous ces questions dans l'ordre :

```text
这个需求需要 Claude 记住，每次 session 都生效？
    ├── 是 → 写进 CLAUDE.md
    └── 否 ↓

这是一条"必须执行"的强制规则（安全/质量门禁）？
    ├── 是 → 用 Hook（确定性保障）
    └── 否 ↓

这是一个重复执行的流程或操作手册？
    ├── 是，我来决定何时触发 → 手动触发的 Skill（/命令）
    ├── 是，Claude 判断场景自动触发 → 自动触发的 Skill
    └── 否 ↓

这个任务需要独立的上下文，或者要并行执行？
    ├── 是 → Subagent
    └── 否 → 直接在主 session 里做，不需要特殊工具

另外：需要访问外部服务（搜索/Notion/数据库）？→ MCP
     需要跨项目复用一套配置？→ Plugin
```

**Version antisèche :**
- Mémoire permanente → `CLAUDE.md`
- Exécution obligatoire → Hook
- Workflow réutilisable → Skill
- Isolation de contexte → Subagent
- Services externes → MCP

---

## 3. CLAUDE.md : la mémoire permanente du projet

À chaque démarrage, Claude Code lit le fichier `CLAUDE.md` placé à la racine du projet.
C'est votre **contrat durable** avec lui : écrit une fois, appliqué à chaque session.

### Trois couches de contenu

Un bon `CLAUDE.md` couvre trois couches ; s'il en manque une seule, vous devrez corriger Claude manuellement au début de chaque session :

**Première couche : la carte** (permettre à Claude de voir à quoi ressemble le projet)
```markdown
Hexo 博客，Butterfly 主题，部署在 GitHub Pages。
文章在 source/_posts/，主题配置在 _config.butterfly.yml。
```

**Deuxième couche : l'intention** (faire comprendre à Claude *pourquoi* c'est conçu ainsi)
```markdown
所有主题修改必须写在 _config.butterfly.yml 里，
不能直接改 node_modules 里的主题文件，升级主题会覆盖。
```

**Troisième couche : le mode opératoire** (indiquer à Claude comment exécuter les actions)
```markdown
本地预览：hexo clean && hexo server
发布：git push（触发 GitHub Actions，执行前必须告知我）
```

### Cinq sections standard

```markdown
# 项目名 - Claude 指引

## Critical Rules（必须遵守）
- 所有主题修改写在 _config.butterfly.yml，不要动 node_modules
- git push 前必须等待我确认
- 一次只做一件事，完成并确认后再继续

## 项目概览
- 技术栈：Hexo + Butterfly 主题，部署在 GitHub Pages
- 关键目录：source/_posts/（文章），_config.butterfly.yml（主题配置）
- 数据流：本地写作 → hexo build → GitHub Actions → GitHub Pages

## 工作方式
- 本地预览：hexo clean && hexo server
- 发布：git push
- 新建文章：hexo new "标题"

## Claude 常犯的错误
- 错误：修改 node_modules 里的文件
  正确：所有配置改 _config.butterfly.yml
- 错误：假设文章已发布，直接去验证线上效果
  正确：先本地 hexo server 预览，确认后再 push

## 详细文档（按需读取）
- 写作规范：.claude/docs/writing-style.md（写文章时读取）
- Hexo 约定：.claude/docs/hexo-conventions.md（改配置时读取）
```

### Rester concis : moins de 200 lignes

Les études montrent que l'attention des LLM de pointe commence à décroître de façon uniforme au-delà de 150 à 200 instructions,
et le prompt système propre à Claude Code occupe déjà environ 50 emplacements d'instructions.
En pratique, il ne vous reste donc que 100 à 150 emplacements disponibles.

**Chaque ligne de `CLAUDE.md` est en concurrence directe avec toutes les autres pour capter l'attention de Claude.**

❌ Anti-pattern : un `CLAUDE.md` de 700 lignes où l'on entasse absolument tout
✅ Bonne pratique : garder les règles clés sous 200 lignes, déplacer les détails dans `.claude/docs/` et n'indiquer dans `CLAUDE.md` que « quand aller lire tel fichier »

### Comment faire évoluer CLAUDE.md

`CLAUDE.md` ne s'écrit pas d'un seul bloc : il évolue continuellement au fil de votre utilisation.

**Quand ajouter une règle :**
Dès que Claude commet le même type d'erreur plus d'une fois, ajoutez-la.

**Comment rédiger une règle efficace :**

❌ Interdire sans proposer d'alternative :
```markdown
永远不要直接调用 generate()
```
Cette formulation pose problème : si Claude rencontre un cas où un appel est nécessaire, il reste bloqué sans savoir quoi faire.

✅ Interdiction + alternative :
```markdown
不要直接调用 generate()，改用 generate_with_system()，
它会自动注入系统提示，签名相同，直接替换即可。
```

**Quand déplacer une règle vers un Skill :**
Si une règle ne s'applique qu'à un scénario précis (par exemple « lors de la rédaction d'un article »),
elle n'a pas sa place dans `CLAUDE.md` où elle polluerait le contexte de toutes les autres tâches : déplacez-la dans le Skill correspondant.

**Comment vérifier qu'une règle est respectée :**
Observez l'exécution de Claude. Si vous constatez qu'il n'a pas suivi une règle,
vérifiez d'abord si elle n'est pas trop vague ou noyée au milieu d'autres consignes,
au lieu d'en empiler immédiatement de nouvelles. Alléger `CLAUDE.md` est parfois bien plus efficace que de l'étoffer.

### Les trois niveaux de CLAUDE.md

```text
~/.claude/CLAUDE.md          ← 用户级：跨所有项目生效（个人偏好、工作风格）
项目根目录/CLAUDE.md          ← 项目级：当前项目生效（最常用）
src/CLAUDE.md                ← 子目录级：只在该目录生效（大型单体项目用）
```

Le niveau projet prime sur le niveau utilisateur, et le niveau sous-répertoire prime sur le niveau projet.

---

## 4. Skills : des manuels spécialisés chargés à la demande

Les Skills sont l'outil le plus souvent mal utilisé dans Claude Code.
Beaucoup conçoivent d'entrée de jeu toute une panoplie de Skills, avant de découvrir qu'ils coûtent cher à maintenir pour un gain réel décevant.

**La bonne approche : utilisez d'abord l'outil normalement, puis extrayez un Skill dès qu'un motif se répète.**

> Workflow recommandé officiellement : accomplissez d'abord la tâche sans aucun Skill,
> observez quel contexte vous fournissez sans cesse et quelles erreurs vous corrigez à répétition,
> puis distillez cette expérience dans un Skill.

### Les deux modes de déclenchement des Skills

```yaml
# 手动触发：你输入 /publish 才执行
---
name: publish
description: 发布博客文章到 GitHub Pages
user-invocable: true
disable-model-invocation: true   # 关键！有副作用的操作禁止自动触发
---

# 自动触发：Claude 判断场景匹配时自动加载
---
name: front-matter-check
description: 当 Claude 写或编辑 source/_posts/ 下的 markdown 文件时，
             自动检查 Front Matter 格式和必填字段是否完整
user-invocable: false
---
```

**À propos de `disable-model-invocation: true` :**
Pour toute opération ayant des effets de bord (publication, déploiement, push de code, écriture en base de données),
ce champ est indispensable. Vous ne voulez pas que Claude décide de lui-même « c'est prêt à être publié » et pousse directement en production.

### Rédiger `description` : la précision avant tout

Le champ `description` remplit un double rôle : expliquer à l'utilisateur ce que fait le Skill, et indiquer à Claude quand le déclencher automatiquement.

❌ Description vague → se déclenche sur n'importe quel fichier, y compris les JSON et fichiers de configuration :
```yaml
description: "检查内容质量"
```

✅ Description précise → se déclenche uniquement lors de la rédaction d'articles de blog :
```yaml
description: "当 Claude 写或编辑 source/_posts/ 下的 .md 文件时，
             自动检查 Front Matter 格式和必填字段"
```

❌ Description vague → se déclenche pour toute modification de code :
```yaml
description: "运行测试"
```

✅ Description précise → se déclenche uniquement après une modification du backend :
```yaml
description: "当 Claude 修改了 backend/ 目录下的文件后，
             运行单元测试并报告结果"
```

**Règle d'or :** en précisant le répertoire, le type de fichier et l'action déclencheuse dans `description`,
vous rendez la correspondance de Claude nettement plus fiable.

### Format de base d'un fichier SKILL.md

```markdown
---
name: new-post
description: 创建新的博客文章。当用户说"写一篇文章"或"新建文章"时调用。
user-invocable: true
disable-model-invocation: false
---

# 新建文章

## 执行步骤
1. 询问文章标题和主题
2. 列出文章大纲，等待确认
3. 创建文件：`hexo new "标题"`
4. 按大纲写内容
5. 本地预览验证：`hexo server`
6. 等待用户确认后再提交

## Front Matter 模板
---
title: 文章标题
date: YYYY-MM-DD HH:mm:ss
tags: [标签1, 标签2]
categories: [分类]
description: 100字以内摘要
---

## 写作规范
（详细规范见 .claude/docs/writing-style.md）
```

### Structure des fichiers Skills

```text
.claude/skills/
  new-post/SKILL.md            # 写新文章（手动触发）
  publish/SKILL.md             # 发布（手动触发，禁止自动）
  front-matter-check/SKILL.md  # Front Matter 检查（自动触发）

~/.claude/skills/              # 全局 Skills，跨所有项目生效
  code-review/SKILL.md
```

---

## 5. Hooks : des garde-fous de qualité déterministes

Les Hooks sont la fonctionnalité la plus souvent négligée dans Claude Code, alors qu'elle est parmi les plus rentables à configurer.

**Les Skills sont des recommandations que Claude peut ignorer. Les Hooks sont des barrières physiques exécutées à 100 %.**

> Les tests le montrent : écrire « Ne jamais exécuter `rm -rf` » dans `CLAUDE.md` obtient environ 70 % de respect.
> L'intercepter avec un Hook atteint 100 %. Pour les règles de sécurité, le déterminisme l'emporte sur l'approche probabiliste.

### Fonctionnement des Hooks

Les Hooks se déclenchent aux moments clés des opérations de Claude Code et couvrent 26 événements de cycle de vie ; les trois plus utilisés sont :
- **PreToolUse** : avant l'exécution d'un outil (peut bloquer l'action) ;
- **PostToolUse** : après l'exécution d'un outil (journalisation, notification) ;
- **Notification** : lorsque Claude doit vous avertir.

Les scripts communiquent via leur code de sortie :
- `exit 0` : tout est normal, poursuite de l'exécution ;
- `exit 2` : **blocage** — Claude reçoit la raison et cherche une autre approche ;
- autre code : avertissement — l'exécution continue tout en affichant le retour.

### Hook ou Skill ?

| Scénario | Utiliser un Hook | Utiliser un Skill |
|----------|------------------|-------------------|
| Règle de sécurité (incontournable) | ✅ | ❌ |
| Tests obligatoires avant commit | ✅ | ❌ |
| Vérification des conventions rédactionnelles | ❌ | ✅ |
| Définition du workflow de publication | ❌ | ✅ (le point de déclenchement peut toutefois être épaulé par un Hook) |

### Hook recommandé n° 1 : bloquer les commandes dangereuses

`.claude/hooks/block-dangerous.sh` :
```bash
#!/bin/bash
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

DANGEROUS_PATTERNS=(
  "rm -rf"
  "git push --force"
  "git push -f"
  "git reset --hard"
  "git clean -fd"
  "DROP TABLE"
)

for pattern in "${DANGEROUS_PATTERNS[@]}"; do
  if echo "$COMMAND" | grep -q "$pattern"; then
    echo "BLOCKED: $COMMAND" >&2
    echo "该命令在危险列表中，已阻止执行。" >&2
    exit 2
  fi
done

exit 0
```

### Hook recommandé n° 2 : tests obligatoires avant commit

Ce Hook résout le problème du « contexte de tests backend trop volumineux » :
les détails de la procédure de test sont consignés dans un Skill en tant que référence,
mais l'exigence stricte « les tests doivent passer avant tout commit » est garantie par un Hook, sans dépendre de la mémoire de Claude.

`.claude/settings.json` :
```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh"
        }]
      },
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "npm run test || { echo '测试未通过，禁止提交' >&2; exit 2; }"
        }]
      }
    ]
  }
}
```

**Principe essentiel :** un Hook doit effectuer ses vérifications au moment du `git commit` (*block-at-submit*),
et non à chaque édition de fichier (*block-at-write*).
Laissez Claude mener son plan à terme et effectuez la validation globale au moment du commit,
plutôt que de casser son raisonnement en plein vol.

---

## 6. Subagents : des collaborateurs spécialisés à contexte isolé

### Les cas d'usage réellement adaptés

- Traiter en parallèle plusieurs tâches indépendantes (sans dépendance mutuelle) ;
- Isoler une sous-tâche nécessitant beaucoup de recherches ou de lectures pour ne pas polluer le contexte de la session principale ;
- Utiliser un modèle plus rapide et moins coûteux pour des travaux exploratoires simples.

### Une idée reçue contre-intuitive

Beaucoup créent un subagent dédié pour chaque type de tâche :
par exemple un subagent « PythonTests » ou un subagent « FrontendDev ».

**C'est généralement une erreur, et cela aggrave souvent la situation.**

> Si vous créez un subagent `PythonTests`, l'agent principal ne voit plus le contexte lié aux tests
> et ne peut plus raisonner globalement sur l'impact de ses modifications. Il se retrouve forcé d'appeler un subagent rien que pour savoir comment vérifier son propre code.
> Vous pensez répartir le travail, alors que vous érigez des silos d'information.

**Une meilleure approche :**
- documenter la procédure de test dans un Skill que Claude lit lorsqu'il en a besoin ;
- laisser l'agent principal décider lui-même quand déléguer via l'outil intégré `Task(...)` ;
- éviter de prendre les décisions de délégation à la place de Claude : laissez-le orchestrer.

### Quand les Subagents personnalisés valent-ils vraiment la peine ?

- La tâche est totalement indépendante et n'a pas besoin du contexte de l'agent principal
  (par exemple : traiter 30 pages de documentation en parallèle, chacune indépendamment des autres) ;
- La sous-tâche requiert des permissions d'outils distinctes
  (par exemple : un agent de revue de code en lecture seule) ;
- Le volume de travail est suffisamment important pour justifier une configuration dédiée.

### Format d'un fichier Subagent

```yaml
# .claude/agents/doc-processor.md
---
name: doc-processor
description: 处理单个文档页面，转换为博客文章格式。
             当需要批量处理多个 URL 时由主 agent 调用。
tools: Read, Write, Bash
model: haiku     # 简单任务用便宜的模型
---

你是文档处理专员。给你一个 URL，你需要：
1. 获取页面内容
2. 转换为 Hexo 博客文章格式
3. 添加正确的 Front Matter
4. 保存到 source/_posts/claude-code-docs/ 目录
5. 返回：文件路径 + 文章标题 + 是否成功
```

---

## 7. MCP : connecter Claude Code au monde extérieur

MCP (Model Context Protocol) est l'interface standard permettant de connecter Claude Code à des services externes.

### Quand avez-vous vraiment besoin de MCP ?

Ne l'ajoutez que lorsque Claude Code doit accéder à un système externe.
Pour la majorité des projets personnels, les outils intégrés (lecture/écriture de fichiers, exécution de commandes, `WebSearch` / `WebFetch` natifs) suffisent largement.

| Besoin | MCP correspondant |
|--------|-------------------|
| Débogage navigateur et captures d'écran | Chrome DevTools MCP / Playwright MCP |
| Lecture et écriture dans Notion | Notion MCP |
| Accès à une base de données | MCP de base de données dédié (PostgreSQL, MySQL, etc.) |
| Consultation de documentation à jour | Context7 MCP |

### Comment l'intégrer

Les serveurs MCP de niveau projet se configurent de manière centralisée dans `.mcp.json` à la racine du projet (et dans `~/.claude.json` au niveau utilisateur — ne les placez pas dans `.claude/settings.json`) :

```json
// .mcp.json
{
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp"]
    }
  }
}
```

Vous pouvez aussi enregistrer un serveur directement via la CLI : `claude mcp add context7 -- npx -y @upstash/context7-mcp`.

---

## 8. Plugins : un format d'empaquetage réutilisable entre projets

Les Plugins regroupent des Skills, des Hooks et des serveurs MCP dans un même paquet, facile à installer et à partager d'un projet à l'autre.

**Quand avez-vous besoin de Plugins ?**
- Vous disposez d'une configuration que vous souhaitez réutiliser sur plusieurs projets ;
- Vous voulez partager votre workflow avec une équipe ou la communauté.

Pour un projet personnel, inutile de vous en préoccuper dans l'immédiat : commencez par bien maîtriser les Skills et les Hooks.

---

## 9. Gestion des tâches : TASKS.md

### Granularité des descriptions : l'objectif, jamais l'implémentation

❌ Mauvais exemple (dicter l'implémentation) :
```text
用 Python requests 库抓取网页，解析 HTML，提取正文，保存为 md 文件
```

✅ Bon exemple (décrire l'objectif + les contraintes + les critères d'acceptation) :
```text
目标：把 Claude Code 官方文档所有页面转成博客文章
约束：每次只处理一个页面，进度要持久化保存，避免上下文过长
验收：每篇文章有正确的 Front Matter，hexo server 能正常预览
```

Laissez Claude Code choisir lui-même le langage, les bibliothèques et la manière d'implémenter la solution.

### Format de TASKS.md

```markdown
# 任务列表

## Session: claude-code-docs
> 把 Claude Code 官方文档整理成博客系列文章

### Task 1: 获取所有文档页面 URL
- 状态: ✅ 完成
- 产出: state/session-claude-code-docs/task1-output.md
- 目标: 从官方文档索引页提取所有子页面的 URL 列表
- 验收: urls.txt 包含所有页面链接，格式正确

### Task 2: 逐页转换为博客文章
- 状态: 🔄 进行中
- 依赖: Task 1
- 目标: 每个 URL 对应生成一篇 Hexo 博客文章
- 约束: 每次只处理一个页面，进度持久化
- 回溯策略: guided
- 验收: 通过 /front-matter-check skill 验证

--- milestone: 文档抓取完成 → 更新系列大纲，等待确认 ---

### Task 3: 生成系列大纲文章
- 状态: ⏳ 待执行
- 依赖: Task 2
- 目标: 创建一篇索引文章，包含所有已发布文章的链接和简介
- 验收: 所有链接可以正常跳转

--- milestone: 全部完成 → 执行 /publish，等待确认 ---
```

### Critères de validation d'une tâche

- **Tâche ordinaire** : Claude Code effectue l'auto-vérification et enchaîne sans vous interrompre ;
- **Jalon (milestone)** : il met en pause, présente les livrables et attend votre confirmation avant de poursuivre.

### Marqueurs d'état des tâches

| Marqueur | Signification |
|----------|---------------|
| `⏳ En attente` | Pas encore démarrée |
| `🔄 En cours` | En cours d'exécution par Claude Code |
| `✅ Terminé` | Exécutée avec succès |
| `❌ Échec` | Exécution échouée, intervention nécessaire |
| `⏸ En pause` | En attente d'une intervention humaine |

---

## 10. Gestion de l'état : une structure à deux niveaux

```text
state/
  session-项目名/
    manifest.json       ← 轻量：各任务状态、产出路径、关键参数
    task1-output.md     ← 重量：task1 完整输出，按需读取
    task2-output.md     ← task2 读取 task1-output.md 获取上下文
```

Au démarrage, Claude Code ne lit que `manifest.json` (très léger),
et ne va consulter un fichier `taskN-output.md` précis que lorsqu'un retour arrière ou un diagnostic est nécessaire.

**Exemple de `manifest.json` :**
```json
{
  "session": "claude-code-docs",
  "tasks": {
    "task1": {
      "status": "completed",
      "output_file": "state/session-claude-code-docs/task1-output.md",
      "key_params": { "total_urls": 32, "urls_file": "scripts/urls.txt" }
    },
    "task2": {
      "status": "in_progress",
      "processed": 10,
      "total": 32
    }
  }
}
```

---

## 11. Retour arrière automatique : rendre le pipeline auto-réparateur

### Trois stratégies de retour arrière

```yaml
回溯策略: full      # 全自动，无限回溯直到成功（简单独立任务）
回溯策略: guided    # 半自动，每次回溯前确认（推荐，复杂项目）
回溯策略: manual    # 手动，失败就停下来等你决定
```

### Déroulement typique en mode `guided`

```text
前端（task3）运行，调用后端 API 失败
    ↓
Claude Code 分析错误
    ↓
报告："判断是后端字段类型问题（task2），
       打算修改 backend/models.py，是否继续？[y/n]"
    ↓
你确认
    ↓
task2 自动修复 → 重新测试通过 → task3 继续执行 → 成功
```

### Deux garde-fous essentiels

- **Profondeur maximale de retour arrière : 2 niveaux.** Au-delà de 2 niveaux, la cause racine reste floue : on met en pause et on attend votre intervention.
- **Détection de dérive après correction :** après chaque correctif automatique, Claude Code récapitule les fichiers modifiés, la raison de chaque changement et son impact éventuel sur les autres tâches.

---

## 12. Système de journaux : organisé par session

```text
logs/
  sessions/
    session-claude-code-docs.md    ← 该系列所有任务的日志（含回溯记录）
    session-fullstack-project.md
  standalone/
    2026-03-11-fix-login-bug.md    ← 一次性独立任务
```

### Structure du journal de chaque tâche

```markdown
## Task2: 后端 API 开发

### 📋 计划
- 基于 task1 的 schema，生成 CRUD 接口
- 步骤：读取 schema → 生成接口 → 写测试 → 验证

### ⚙️ 执行记录
- [10:23] 读取 task1-output.md ✅
- [10:25] 运行测试，3 个失败
- [10:26] 修复 bug：字段类型不匹配（int → string）
- [10:27] 测试全部通过 ✅

### ✅ 结果摘要
- 产出：backend/main.py, backend/test_api.py
- 传递给下个任务：API_BASE_URL=http://localhost:8000
```

---

## 13. Gestion du contexte : anticiper au lieu d'attendre la saturation

### Les signaux qui indiquent qu'il faut redémarrer

N'attendez pas que la fenêtre de contexte soit saturée pour agir ; ces signaux indiquent qu'il est temps de repartir sur une session propre :

- Claude commence à répéter des actions déjà réalisées ou contredit ses réponses précédentes ;
- vous remarquez qu'il ignore des règles définies dans `CLAUDE.md` ;
- `/context` affiche une occupation supérieure à **60-70 %** (n'attendez pas 90 %+) ;
- vous venez de terminer un module complet et vous apprêtez à attaquer le suivant.

### Trois stratégies de redémarrage

**`/compact` (à éviter autant que possible)**
Compresse automatiquement le contexte de manière opaque, au risque d'éliminer des détails critiques.

**`/clear` + resynchronisation des modifications (redémarrage léger)**
Après avoir vidé le contexte, demandez à Claude de lire les fichiers concernés par `git status` / `git diff` (vous pouvez aussi configurer un Skill personnalisé `/catchup` pour le déclencher en une commande) afin de restaurer rapidement le contexte.
Idéal pour les tâches relativement simples dont les changements restent concentrés sur quelques fichiers.

**Documenter puis redémarrer (tâches complexes)**
Demandez à Claude d'écrire le plan courant et l'état d'avancement dans un fichier `.md`,
puis exécutez `/clear` et reprenez dans la nouvelle session en lisant ce fichier.
C'est précisément la raison d'être du couple `TASKS.md` + `state/` :
`manifest.json` joue le rôle de « fichier d'avancement » léger,
et une nouvelle session n'a qu'à lire `CLAUDE.md` + `TASKS.md` + `manifest.json` pour retrouver toute la vue d'ensemble.

---

## 14. Structure complète d'un projet

```text
项目根目录/
├── CLAUDE.md                        # ≤200行，核心规则 + 详细文档的索引
├── TASKS.md                         # 当前任务列表
│
├── .mcp.json                        # 项目级 MCP 配置
├── .claude/
│   ├── settings.json                # Hooks 与权限配置
│   ├── hooks/
│   │   └── block-dangerous.sh       # 危险命令拦截（确定性）
│   ├── skills/
│   │   ├── new-post/SKILL.md        # 写文章（手动触发）
│   │   ├── publish/SKILL.md         # 发布（手动触发，禁止自动）
│   │   └── front-matter-check/      # Front Matter 检查（自动触发）
│   │       SKILL.md
│   └── docs/                        # 渐进式披露的详细文档
│       ├── writing-style.md         # 写作风格（写文章时由 CLAUDE.md 引用）
│       └── hexo-conventions.md      # Hexo 约定（改配置时引用）
│
├── state/                           # 任务状态（两层结构）
│   └── session-xxx/
│       ├── manifest.json
│       └── task1-output.md
│
└── logs/                            # 执行日志（按 session 组织）
    ├── sessions/
    └── standalone/
```

---

## 15. Mise en place progressive : inutile de tout monter d'un coup

**Phase 1 : mise en place immédiate (à avoir dès aujourd'hui)**
- `CLAUDE.md` (condensé sous la barre des 200 lignes)
- `.claude/settings.json` + le Hook `block-dangerous.sh`
- `TASKS.md` (créé selon les besoins de vos tâches)

**Phase 2 : après quelque temps d'utilisation (créer uniquement face aux répétitions)**
- Les Skills (observez ce que vous corrigez sans cesse chez Claude, puis formalisez-le)
- La documentation détaillée dans `.claude/docs/`
- Le Hook de tests obligatoires avant commit

**Phase 3 : lorsque le projet gagne en complexité (ajouter uniquement si le besoin est réel)**
- Les Subagents (lorsque vous avez de vrais besoins de parallélisation)
- Les serveurs MCP (lorsqu'il faut accéder à des services externes)
- Les Plugins (lorsque vous devez réutiliser la configuration sur plusieurs projets)

---

## 16. Ma SOP personnelle

**Avant de démarrer chaque nouvelle tâche :**

1. Vérifier si `CLAUDE.md` a besoin d'être mis à jour.
2. Rédiger la tâche dans `TASKS.md` (objectif + contraintes + critères d'acceptation + stratégie de retour arrière).
3. Lancer `claude` et demander : « Lis `TASKS.md` et commence par la première tâche en attente ».
4. Contrôler chaque jalon et valider avant de laisser continuer.
5. Une fois la tâche terminée, consulter les journaux et consigner les erreurs commises par Claude dans `CLAUDE.md`.

**Après chaque erreur de Claude :**

1. Erreur ponctuelle → corriger directement.
2. Erreur répétée → ajouter à la section des erreurs fréquentes de `CLAUDE.md` (interdiction + alternative).
3. Problème de workflow récurrent sur un même type de tâche → extraire en Skill.

---

## 17. Idées reçues courantes

| Idée reçue | Bonne pratique |
|------------|----------------|
| Écrire soi-même les scripts pour que Claude Code les exécute | Décrire uniquement le besoin et le laisser décider de l'implémentation |
| Plus `CLAUDE.md` est long, mieux c'est | Rester ≤ 200 lignes et s'appuyer sur le chargement progressif via `docs/` |
| Concevoir tous les Skills dès le premier jour | Commencer par utiliser l'outil, puis extraire un Skill face aux répétitions |
| Mettre les règles de sécurité dans `CLAUDE.md` | Les imposer via un Hook sans dépendre de la mémoire de Claude |
| Laisser tout tourner en pilote automatique sans surveillance | Définir des jalons et contrôler les étapes clés |
| Tout recommencer de zéro en cas d'erreur | S'appuyer sur `state/` et les journaux pour reprendre au point d'arrêt |
| Créer un Subagent spécialisé pour chaque type de tâche | Combiner un Skill et l'outil intégré `Task`, et laisser l'agent principal déléguer |
| Attendre que le contexte soit plein pour agir | Lancer `/clear` dès les premiers signaux et sauvegarder l'avancement dans `manifest.json` |
| Écrire des règles du type « Ne jamais faire X » | Toujours fournir une alternative, sinon Claude se retrouve bloqué lorsqu'il doit traiter le cas X |

---

*Cet article est régulièrement mis à jour au fil de mes nouvelles découvertes en situation réelle.*
*Dernière mise à jour : 2026-03-12*
