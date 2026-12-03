---
title: Guía rápida práctica de la CLI de Claude Code
date: 2026-04-03 15:33:45
updated: 2026-04-03 15:33:45
tags:
  - Claude Code
  - Flujo de Trabajo e Introducción
categories:
  - Herramientas de IA
series: claude-code
series_index: 29
description: Guía rápida de comandos CLI de Claude Code organizada en 8 escenarios para copiar y usar al instante en desarrollo diario, automatización con scripts e integración en CI/CD. Basada en la versión 2.1.91.
cover: /img/covers/claude-core.webp
---

> 💬 hippo: Esta es una guía rápida de comandos CLI organizada por escenarios. Cuando te surja una necesidad concreta, ve directo al escenario correspondiente y copia el comando. Si quieres entender a fondo cómo funciona cada parámetro, consulta [Lectura a fondo de la documentación oficial: Referencia de la CLI](/es/2026/03/04/ai-tools/official-docs/cli-reference/). Basada en Claude Code **2.1.91**.

---

<!-- more -->

## 1. Desarrollo diario: cinco formas de iniciarlo

Abre la terminal para programar y elige el modo de inicio según lo que necesites:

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

> **Buen hábito**: asigna un nombre a las sesiones importantes con `-n` para retomarlas fácilmente después con `-r`. Por ejemplo, `claude -n "auth-refactor"`.

---

## 2. Control de profundidad de razonamiento y selección de modelo

Cada tarea requiere un nivel distinto de esfuerzo analítico: usa un modelo rápido en consultas simples para ahorrar tokens y reserva un modelo potente para decisiones complejas donde prima la calidad.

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

| Nivel de `effort` | Escenario recomendado | Descripción |
|------------|---------|------|
| `low` | Preguntas rápidas, sugerencias de nombres | Rápido y ahorra tokens |
| `medium` | Desarrollo diario | Valor predeterminado |
| `high` | Refactorización, diseño de arquitectura | Razonamiento profundo |
| `max` | Decisiones críticas | Solo compatible con el modelo Opus |

---

## 3. Control de permisos: reduce las confirmaciones

¿Te interrumpen constantemente los avisos de confirmación de permisos en desarrollo local? Elige la estrategia que mejor se ajuste a tu escenario.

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

> **Aviso de seguridad**: `bypassPermissions` omite todas las confirmaciones de seguridad; úsalo únicamente en entornos aislados (sandbox).

---

## 4. Integración en scripts: incorpóralo a tu cadena de herramientas

Para invocar a Claude desde scripts de shell, `Makefile` o `npm scripts`, la clave está en usar `-p` para obtener una salida no interactiva.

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

| Formato de salida | Uso | Descripción |
|---------|------|------|
| `text` | Visualización en terminal | Predeterminado, legible para humanos |
| `json` | Procesamiento programático | Resultado completo, fácil de extraer con `jq` |
| `stream-json` | Streaming en tiempo real | Se procesa a medida que se genera; ideal para salidas largas |

---

## 5. CI/CD: plantilla completa de comandos

Al ejecutar Claude en GitHub Actions o GitLab CI, los requisitos esenciales son: cero interacción, mecanismos de respaldo y capacidad de reintento.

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

Explicación línea por línea:
- `-p`: modo no interactivo; finaliza al terminar la ejecución
- `--output-format json`: salida estructurada, fácil de procesar en CI
- `--max-turns 5`: máximo de 5 rondas de invocación de herramientas para evitar bucles infinitos
- `--max-budget-usd 5.00`: límite de presupuesto de 5 dólares para evitar gastos descontrolados
- `--allowedTools`: preautoriza herramientas de solo lectura para evitar confirmaciones interactivas
- `--fallback-model sonnet`: cambia automáticamente a Sonnet si Opus está sobrecargado

**Comprobaciones previas**:

```bash
# 确认登录状态（退出码 0 = 已登录）
claude auth status

# 健康检查
claude doctor

# CI 环境注入 MCP 配置（严格模式，只加载指定配置）
claude -p --mcp-config ./ci-mcp.json --strict-mcp-config "query"
```

---

## 6. Desarrollo paralelo: Worktree

Cuando trabajas en varias tareas a la vez (desarrollo de una funcionalidad + corrección urgente), necesitas entornos aislados que no interfieran entre sí.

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

> **Nota**: cada worktree es un directorio independiente, por lo que deberás volver a instalar las dependencias del proyecto.

---

## 7. Personalización del comportamiento: prompt del sistema y MCP

Adapta Claude a un estilo de trabajo concreto o conéctalo con herramientas externas.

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

> **Añadir frente a reemplazar**: `--append-system-prompt` conserva las capacidades integradas de Claude Code y es la opción recomendada. `--system-prompt` reemplaza por completo el prompt del sistema; úsalo con precaución.

---

## 8. Depuración y diagnóstico de incidencias

Cuando un comando no funciona, la salida no es la esperada o necesitas inspeccionar los detalles internos.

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

| Comando | Qué permite ver |
|------|--------|
| `--verbose` | El proceso completo de razonamiento y las invocaciones de herramientas de Claude |
| `--debug` | Peticiones y respuestas de la API subyacente y ejecución de Hooks |
| `claude doctor` | Estado del actualizador automático y de los servidores MCP |
| `claude auth status` | Estado de inicio de sesión y método de autenticación |

---

## Resumen

Tabla de referencia rápida para todos los escenarios:

| Escenario | Comandos clave |
|------|---------|
| Desarrollo diario | `claude` / `claude -c` / `claude -p` |
| Control de profundidad | `--effort` / `--model` |
| Control de permisos | `--allowedTools` / `--permission-mode` |
| Integración en scripts | `-p` + `--output-format json` |
| CI/CD | Plantilla de comando + `--fallback-model` |
| Desarrollo paralelo | `--worktree` |
| Personalización del comportamiento | `--append-system-prompt` / `--mcp-config` |
| Depuración y diagnóstico | `--verbose` / `--debug` / `claude doctor` |

Para conocer a fondo cada parámetro y consultar la lista completa, revisa [Lectura a fondo de la documentación oficial: Referencia de la CLI](/es/2026/03/04/ai-tools/official-docs/cli-reference/).

---

*Basado en Claude Code 2.1.91.*

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Scheduled Tasks - Ejecutar prompts de forma programada](/es/2026/03/27/ai-tools/official-docs/scheduled-tasks/)
- Siguiente: [Claude Code Hooks en práctica: notificaciones automáticas al finalizar tareas](/es/2026/03/25/ai-tools/claude-code-hooks-practice/)
