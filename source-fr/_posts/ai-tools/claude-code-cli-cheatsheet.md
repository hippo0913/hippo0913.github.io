---
title: "Aide-mémoire CLI Claude Code"
date: 2026-04-03 15:33:45
updated: 2026-04-03 15:33:45
tags:
  - Claude Code
  - Workflow et prise en main
categories:
  - Outils IA
series: claude-code
series_index: 29
description: "Aide-mémoire des commandes CLI de Claude Code organisé autour de 8 grands scénarios : développement quotidien, automatisation par scripts et intégration CI/CD, prêts à copier-coller. Basé sur la version 2.1.91."
cover: /img/covers/claude-core.webp
---

> 💬 hippo : Cet article est un aide-mémoire de commandes CLI classées par scénario. Face à un besoin concret, rendez-vous directement dans la section correspondante pour copier la commande. Pour comprendre en détail le fonctionnement de chaque paramètre, consultez [Lecture approfondie de la doc officielle : Référence CLI](/fr/2026/03/04/ai-tools/official-docs/cli-reference/). Rédigé à partir de Claude Code **2.1.91**.

---

<!-- more -->

## 1. Développement quotidien : cinq façons de démarrer

Lorsque vous ouvrez votre terminal pour coder, choisissez le mode de lancement adapté à votre besoin :

```bash
# 1. 随便聊聊，探索代码
claude

# 2. 带着问题启动，直奔主题
claude "分析这个项目的认证模块"

# 3. 接着上次聊
claude -c

# 4. 恢复特定会话（需要之前用 -n 命名过）
claude -r "auth-refactor" "继续完成认证模块"

# 5. 快速提问就走
claude -p "这个函数干嘛的"
```

> **Bonne habitude** : donnez un nom à vos sessions importantes (`-n`) pour les reprendre facilement ensuite avec `-r`. Par exemple : `claude -n "auth-refactor"`.

---

## 2. Contrôler la profondeur de réflexion et le choix du modèle

Chaque tâche ne demande pas le même « effort cérébral » : privilégiez un modèle rapide pour les questions simples afin d'économiser des tokens, et un modèle plus puissant pour les décisions complexes afin de garantir la qualité.

```bash
# 简单查询，快速响应
claude -p --effort low "这个变量名合理吗"

# 日常开发（默认级别）
claude --effort medium

# 复杂重构，深度思考
claude --effort high "重构认证模块，确保向后兼容"

# 最强推理，用 Opus 开满
claude --model opus --effort max "分析这个微服务的拆分方案"
```

| Niveau `effort` | Cas d'usage | Remarque |
|-----------------|-------------|----------|
| `low` | Questions rapides, suggestions de nommage | Rapide, économe en tokens |
| `medium` | Développement quotidien | Valeur par défaut |
| `high` | Refactoring, conception d'architecture | Réflexion approfondie |
| `max` | Décisions critiques | Pris en charge uniquement par le modèle Opus |

---

## 3. Contrôle des permissions : réduire les invites de confirmation

Interrompu sans cesse par les demandes de confirmation en développement local ? Choisissez la stratégie adaptée à votre scénario.

```bash
# 预授权只读操作，日常开发基本不弹窗
claude --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" "Glob" "Grep"

# 只读审查模式，禁止编辑文件
claude --disallowedTools "Edit" "Write" "Bash(npm publish *)"

# Plan 模式 —— 只看不动，先出方案
claude --permission-mode plan

# 全自动（仅限 Docker/CI 等受控环境！）
claude --permission-mode bypassPermissions -p "批量重命名文件"
```

> **Avertissement de sécurité** : `bypassPermissions` ignore toutes les confirmations de sécurité ; à utiliser exclusivement dans un environnement sandbox.

---

## 4. Intégration dans les scripts : embarquer Claude dans votre chaîne d'outils

Pour appeler Claude depuis un script shell, un Makefile ou des npm scripts, l'essentiel consiste à utiliser `-p` afin d'obtenir une sortie non interactive.

```bash
# 管道输入 + JSON 输出，方便 jq 解析
cat error.log | claude -p "分析根因" --output-format json | jq '.result'

# 限制轮次和预算，防止跑飞
claude -p --max-turns 3 --max-budget-usd 1.00 "review 这段代码"

# 结构化输出，用 JSON Schema 约束格式
claude -p --json-schema '{
  "type": "object",
  "properties": {
    "score": {"type": "number"},
    "issues": {"type": "array", "items": {"type": "string"}}
  },
  "required": ["score", "issues"]
}' "给代码质量打分"

# bare 模式 —— 跳过 hooks/plugins/MCP，启动更快
claude --bare -p "生成 commit message"
```

| Format de sortie | Usage | Remarque |
|------------------|-------|----------|
| `text` | Affichage dans le terminal | Format par défaut, lisible par un humain |
| `json` | Traitement programmatique | Résultat complet, exploitable avec `jq` |
| `stream-json` | Streaming temps réel | Traitement au fil de la génération, idéal pour les sorties longues |

---

## 5. CI/CD : modèle de commande complet

Exécuter Claude dans GitHub Actions ou GitLab CI repose sur trois exigences clés : zéro interaction, garde-fous intégrés et exécution relançable.

```bash
# CI 专用命令模板（直接抄）
claude -p \
  --output-format json \
  --max-turns 5 \
  --max-budget-usd 5.00 \
  --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" \
  --fallback-model sonnet \
  "检查代码质量，输出 JSON 报告"
```

Explication ligne par ligne :
- `-p` : mode non interactif, quitte dès la fin de l'exécution
- `--output-format json` : sortie structurée, facile à parser en CI
- `--max-turns 5` : 5 tours d'appels d'outils maximum, pour éviter toute boucle infinie
- `--max-budget-usd 5.00` : plafond budgétaire de 5 $, pour éviter toute dérive de coût
- `--allowedTools` : pré-autorise les outils en lecture seule, sans invite de confirmation
- `--fallback-model sonnet` : bascule automatiquement vers Sonnet si Opus est surchargé

**Vérifications préalables** :

```bash
# 确认登录状态（退出码 0 = 已登录）
claude auth status

# 健康检查
claude doctor

# CI 环境注入 MCP 配置（严格模式，只加载指定配置）
claude -p --mcp-config ./ci-mcp.json --strict-mcp-config "query"
```

---

## 6. Développement en parallèle : Worktree

Lorsque vous menez plusieurs tâches de front (développement d'une fonctionnalité + correctif urgent), vous avez besoin d'environnements isolés qui n'interfèrent pas entre eux.

```bash
# 开一个隔离 worktree 做新功能
claude --worktree feature-auth

# 另开一个修 bug
claude --worktree hotfix-123

# 不指定名称，自动生成
claude --worktree

# 加额外目录上下文（比如共享库）
claude --worktree feature-auth --add-dir ../shared-libs
```

> **Attention** : un worktree est un répertoire indépendant ; les dépendances du projet doivent y être réinstallées.

---

## 7. Personnaliser le comportement : prompt système et MCP

Faites travailler Claude selon un style précis ou connectez-le à des outils externes.

```bash
# 追加编码规范（推荐，保留内置能力）
claude --append-system-prompt "Always use TypeScript strict mode"

# 从文件加载团队规范
claude --append-system-prompt-file ./team-conventions.md

# 指定 MCP 配置文件
claude --mcp-config ./mcp-servers.json

# 严格模式：只用指定的 MCP，忽略其他配置
claude --mcp-config ./mcp.json --strict-mcp-config "query"

# 加载本地插件测试
claude --plugin-dir ./my-plugin
```

> **Ajouter vs remplacer** : `--append-system-prompt` conserve les capacités intégrées de Claude Code et est donc recommandé. `--system-prompt` remplace l'intégralité du prompt système : à utiliser avec prudence.

---

## 8. Débogage et dépannage

Une commande ne fonctionne pas, la sortie ne correspond pas à ce qui est attendu ou vous avez besoin d'inspecter ce qui se passe en interne.

```bash
# 看完整思考过程
claude --verbose

# 调试模式，看底层 API 通信（可按类别过滤）
claude --debug -p "test"
claude --debug "api,hooks" -p "test"

# 调试日志写入文件
claude --debug-file ./claude-debug.log -p "test"

# 健康检查（检查自动更新、MCP 服务器等）
claude doctor

# 查看认证状态
claude auth status
```

| Commande | Ce qu'elle affiche |
|----------|--------------------|
| `--verbose` | Le raisonnement complet de Claude et le détail des appels d'outils |
| `--debug` | Les requêtes/réponses API bas niveau et le déclenchement des Hooks |
| `claude doctor` | L'état de santé de la mise à jour automatique et des serveurs MCP |
| `claude auth status` | L'état de connexion et la méthode d'authentification |

---

## Récapitulatif

Un seul tableau pour retrouver rapidement chaque scénario :

| Scénario | Commandes clés |
|----------|----------------|
| Développement quotidien | `claude` / `claude -c` / `claude -p` |
| Profondeur de réflexion | `--effort` / `--model` |
| Contrôle des permissions | `--allowedTools` / `--permission-mode` |
| Intégration dans les scripts | `-p` + `--output-format json` |
| CI/CD | Modèle de commande + `--fallback-model` |
| Développement en parallèle | `--worktree` |
| Personnalisation | `--append-system-prompt` / `--mcp-config` |
| Débogage et dépannage | `--verbose` / `--debug` / `claude doctor` |

Pour comprendre le fonctionnement détaillé des paramètres et consulter la liste complète, reportez-vous à [Lecture approfondie de la doc officielle : Référence CLI](/fr/2026/03/04/ai-tools/official-docs/cli-reference/).

---

*Rédigé à partir de Claude Code 2.1.91.*

## Navigation de la série

- Sommaire : [Guide Complet Claude Code — Sommaire](/fr/2026/03/12/ai-tools/claude-code-series-index/)
- Précédent : [Lecture approfondie de la doc officielle : Scheduled Tasks — Exécuter des prompts de façon planifiée](/fr/2026/03/27/ai-tools/official-docs/scheduled-tasks/)
- Suivant : [Claude Code Hooks en pratique : notifications automatiques de fin de tâche](/fr/2026/03/25/ai-tools/claude-code-hooks-practice/)
