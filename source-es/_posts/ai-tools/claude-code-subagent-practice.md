---
title: "Claude Code Subagent en práctica: reescribiendo 20 artículos de blog en paralelo"
date: 2026-03-25 16:30:00
updated: 2026-03-25 16:30:00
tags:
  - Claude Code
  - Orquestación multiagente
categories:
  - Herramientas de IA
series: claude-code
series_index: 31
description: "Usa la funcionalidad Subagent de Claude Code para reescribir 20 artículos de blog en paralelo, con código de configuración completo, problemas reales con límites de tasa y comparativa de eficiencia."
cover: /img/covers/claude-extensions.webp
---

> 💬 hippo: Este es mi registro real usando Subagents para procesar en paralelo tareas de reescritura del blog. Pasar de «escribir un artículo tras otro en serie» a «escribir 20 artículos en paralelo al mismo tiempo» supuso una mejora evidente de eficiencia, aunque también me topé con el problema real de los límites de tasa.

---

## 1. Contexto: ¿por qué usar Subagent?

Tenía 27 artículos de lectura a fondo de la documentación oficial de Claude Code pendientes de reescribir. La calidad original era muy baja:
- Casi todo era contenido vacío basado en plantillas
- Faltaban los ejemplos de código y formatos de configuración de los tutoriales oficiales
- Solo había frases hechas, sin explicaciones sustanciales de los conceptos

**El problema de escribir en serie**: con cada artículo redactado, el contexto se infla. Al llegar al décimo artículo, Claude empieza a «olvidar» los requisitos de la plantilla y la calidad decae.

**Ventajas de Subagent**:
- Cada Subagent dispone de su propia ventana de contexto independiente
- Pueden ejecutarse en paralelo sin interferir entre sí
- El hilo principal solo tiene que esperar los resultados

<!-- more -->

---

## 2. Configuración de Subagent

### 2.1 Crear la plantilla de artículo

Define el estándar de reescritura en `.claude/templates/doc-rewrite-template.md`:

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

### 2.2 Crear la definición del Subagent

Define un Subagent personalizado en `.claude/agents/doc-writer.md` (ten en cuenta que debe incluir YAML Front Matter; `name` y `description` son campos obligatorios para que Claude Code reconozca al Agent):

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

## 3. Lanzar Subagents para reescritura en paralelo

### 3.1 Lanzar un único Subagent

Usa la herramienta `Agent` para iniciar una tarea en segundo plano:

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

### 3.2 Lanzar múltiples Subagents en paralelo

**Clave**: invoca varios Agents simultáneamente en un **único mensaje** para lograr un verdadero paralelismo:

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

De los 27 artículos de lectura a fondo de la documentación oficial, primero pulí manualmente 4 artículos de referencia (`claude-quickstart`, `claude-setup`, `how-claude-code-works`, `hooks`) y luego lancé de una sola vez **23 Subagents** en paralelo para los **23 artículos** restantes.

---

## 4. Estadísticas de resultados

### 4.1 Resultados de la primera ronda en paralelo (23 artículos)

| Estado | Cantidad | Artículos |
|--------|----------|-----------|
| ✅ Éxito en la primera ronda | **17 artículos** | `sub-agents`, `skills`, `mcp`, `cli-reference`, `settings`, `best-practices`, `desktop-quickstart`, `github-actions`, `claude-overview`, `vs-code`, `jetbrains`, `legal-and-compliance`, `slack`, `claude-code-on-the-web`, `third-party-integrations`, `remote-control`, `browser-control` |
| ❌ Límite de tasa activado (completados después por lotes) | **6 artículos** | `troubleshooting`, `memory`, `common-workflows`, `gitlab-ci-cd`, `features-overview`, `scheduled-tasks` |

### 4.2 Calidad de un artículo individual

Tomando `sub-agents.md` como ejemplo:

| Métrica | Requisito | Real |
|---------|-----------|------|
| Bloques de código | ≥2 | **6 bloques** (YAML, Bash, JSON de CLI) |
| Ejemplos de configuración | ≥1 | **3 ejemplos** (configuración completa de subagent) |
| Tablas | ≥1 | **3 tablas** (ubicación de archivos, campos de configuración, comparativa de Subagents integrados) |
| Extensión | ≥1000 caracteres | **~2000+ caracteres** |

---

## 5. Registro de problemas reales

### Problema 1: Límite de tasa de la API

**Problema**: Al lanzar más de 20 Subagents de forma simultánea, se activó el límite de tasa de la API (error 429).

```text
API Error: 429 {"error":{"code":"1302","message":"您的账户已达到速率限制"}}
```

**Causa**: Cada Subagent realiza llamadas independientes a la API; demasiadas ejecuciones en paralelo disparan la limitación de tasa.

**Solución**:
1. Reducir el grado de paralelismo (se recomiendan 3-5 por lote)
2. Añadir un intervalo de espera entre lotes
3. O aceptar fallos parciales y reintentarlos después

### Problema 2: El Stop Hook se dispara con cada Subagent

**Problema**: Tenía configurado un Stop Hook para enviar notificaciones a Feishu y terminé recibiendo más de 20 notificaciones de golpe.

**Causa**: **Cada Subagent dispara el Stop Hook al finalizar**, y su `transcript_path` corresponde al registro de la subsesión.

**Impacto**: El contenido de la notificación muestra la descripción de la tarea del tipo «reescribir xxx.md», en lugar de la entrada del usuario de la sesión principal.

**Solución**:
- Si no quieres recibir una avalancha de notificaciones, puedes desactivar temporalmente el Stop Hook durante las tareas en paralelo
- O aceptarlo como el comportamiento normal

### Problema 3: Imposibilidad de «cancelar» Subagents ya iniciados

**Problema**: Quería detener todos los Subagents, pero no es posible cancelar activamente las tareas que ya se están ejecutando en segundo plano.

**Causa**: Una vez iniciado, cada Subagent se ejecuta de forma independiente en segundo plano y solo queda esperar a que termine por sí solo.

**Solución**:
1. Esperar a que finalicen de forma natural (los que fallan terminan rápido)
2. Cerrar la sesión actual (los Subagents no continúan en una nueva sesión)

---

## 6. Comparativa de eficiencia

| Enfoque | 27 artículos | Notas |
|---------|--------------|-------|
| En serie (`/clear` tras cada artículo) | ~27 sesiones | Hay que volver a leer la plantilla cada vez; baja eficiencia |
| Subagent en paralelo (5 por lote) | ~6 sesiones | El hilo principal solo espera; eficiencia 4-5× mayor |
| Subagent en paralelo (20+ a la vez) | 1 sesión | Pero dispara límites de tasa y reduce la tasa de éxito |

**Mejor práctica**: **3-5 artículos por lote, con un intervalo de 2-3 minutos entre lotes**; así se obtiene una mejora de eficiencia de entre 3 y 5 veces sin activar límites de tasa.

---

## 7. Código completo

### Script de inicio (hilo principal)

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

## 8. Resumen

**Escenarios adecuados para Subagent**:
- ✅ Procesamiento por lotes de tareas similares (por ejemplo, reescribir múltiples artículos)
- ✅ Necesidad de contexto independiente para evitar interferencias
- ✅ Tareas que pueden ejecutarse de forma completamente independiente

**Escenarios no adecuados para Subagent**:
- ❌ Tareas con dependencias entre sí
- ❌ Tareas que requieren confirmación interactiva frecuente
- ❌ Cuando la cuota de la API es ajustada (disparará límites de tasa)

**Beneficio principal**: Con el tiempo de espera de 1 sola sesión, se obtiene un rendimiento entre 3 y 5 veces mayor.

---

## Artículos relacionados

- [Lectura a fondo de la documentación oficial: Referencia de Subagents](/es/2026/03/19/ai-tools/official-docs/sub-agents/) - Lectura completa de la documentación oficial sobre Subagents
- [Claude Code Hooks en práctica](/es/2026/03/25/ai-tools/claude-code-hooks-practice/) - Configuración de Hooks para notificaciones al finalizar tareas

---

*Última actualización: 2026-03-25*
