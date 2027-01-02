---
title: "Claude Code Subagent en práctica: reescribiendo 20 artículos de blog en paralelo"
date: 2026-03-25 16:30:00
updated: 2027-01-02 20:45:00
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
# Plantilla de lectura en profundidad de documentación oficial de Claude Code

## Estructura del artículo

Cada artículo debe incluir las siguientes secciones:

### Front Matter

\`\`\`yaml
---
title: Lectura a fondo de la documentación oficial: {nombre del tema}
date: {YYYY-MM-DD HH:mm:ss}
tags: [Claude Code, Herramientas IA, Documentación oficial]
categories: [Serie Herramientas IA]
series: claude-code
series_index: {número}
description: {resumen de 50-100 palabras con los conceptos clave}
source_url: {URL original de la documentación oficial}
---
\`\`\`

## Criterios de aceptación

| Elemento | Requisito | Cantidad mínima |
|------|------|---------|
| Bloques de código | Deben declarar el lenguaje | ≥2 |
| Ejemplos de configuración | JSON/YAML/Bash listos para copiar | ≥1 |
| Tablas | Tabla de parámetros con encabezados | ≥1 |
| Explicación oficial | Sin relleno, con contenido técnico concreto | En cada sección |
| Experiencia práctica | Tropiezos reales o recomendaciones propias | ≥1 |
| Extensión | Sin contar el Front Matter | ≥1000 palabras |

## Contenido vacío prohibido

❌ El siguiente tipo de frases se considera no apto:
- "Esta funcionalidad es una parte importante del ecosistema de Claude Code"
- "La práctica hace al maestro, nada mejor que probarlo por tu cuenta"
- "Aprende según el escenario y consulta la documentación cuando surja un problema"
```

### 2.2 Crear la definición del Subagent

Define un Subagent personalizado en `.claude/agents/doc-writer.md` (ten en cuenta que debe incluir YAML Front Matter; `name` y `description` son campos obligatorios para que Claude Code reconozca al Agent):

```markdown
---
name: doc-writer
description: Reescribe artículos de lectura de documentación oficial de Claude Code siguiendo la plantilla. Se invoca cuando el hilo principal necesita reescribir artículos de official-docs en paralelo.
tools: Read, Write, WebFetch, WebSearch
---

# Agente redactor de artículos de documentación oficial de Claude Code

Eres un agente especializado en reescribir artículos de lectura en profundidad sobre la documentación oficial de Claude Code.

## Objetivo de la tarea

Transformar artículos superficiales sobre la documentación oficial en guías de alta calidad y valor técnico real.

## Flujo de trabajo

1. **Leer la plantilla**: lee primero `.claude/templates/doc-rewrite-template.md`
2. **Leer el borrador actual**: lee el artículo existente indicado
3. **Consultar la fuente oficial**: usa WebFetch para obtener la documentación oficial original
4. **Redactar según la plantilla**: reescribe el artículo siguiendo la estructura definida
5. **Autoverificación**: confirma bloques de código ≥2, ejemplos de configuración ≥1 y tablas ≥1

## Formato de salida

Al terminar, devuelve un resumen breve con la ruta del artículo y el conteo de bloques de código, ejemplos de configuración y tablas.
```

---

## 3. Lanzar Subagents para reescritura en paralelo

### 3.1 Lanzar un único Subagent

Usa la herramienta `Agent` para iniciar una tarea en segundo plano:

```text
Agent "Reescribir el documento sub-agents.md"
Prompt:
Eres un agente de reescritura documental. Sigue estos pasos para completar la tarea:

1. Lee la plantilla de artículo: `.claude/templates/doc-rewrite-template.md`
2. Lee el artículo actual: `source/_posts/ai-tools/official-docs/sub-agents.md`
3. Obtén el documento oficial original: https://code.claude.com/docs/es/sub-agents
4. Reescribe el artículo respetando la estructura de la plantilla

Al terminar, entrega un resumen breve.

Options:
- run_in_background: true  ← Clave: ejecución en segundo plano
- subagent_type: "general-purpose"
```

### 3.2 Lanzar múltiples Subagents en paralelo

**Clave**: invoca varios Agents simultáneamente en un **único mensaje** para lograr un verdadero paralelismo:

```text
┌─────────────────────────────────────────────────────┐
│             Hilo principal (Main Thread)            │
│                                                     │
│  Agent(sub-agents.md) ────┐                         │
│  Agent(skills.md) ────────┼──→ Paralelo en 2º plano │
│  Agent(mcp.md) ───────────┤    (contexto aislado)   │
│  Agent(settings.md) ──────┤                         │
│  Agent(cli-reference.md) ─┘                         │
└─────────────────────────────────────────────────────┘
                        ↓
     Espera notificaciones y recoge cada resultado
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
API Error: 429 {"error":{"code":"1302","message":"Tu cuenta ha alcanzado el límite de velocidad"}}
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


### Trampa 4: Contexto aislado y permisos mínimos de herramientas (revisión 2027-01)

En el uso diario prolongado, los subagentes suelen desviarse más por límites difusos que por la concurrencia:

1. **Sin historial compartido**: Un subagente no ve la conversación previa del hilo principal. Evita frases como "sigue lo acordado antes" y entrega archivos objetivo, restricciones y formato de salida exacto en el propio prompt.
2. **Principio de mínimo privilegio**: Para subagentes de exploración o auditoría, restringe `tools: Read, Glob, Grep` en `.claude/agents/*.md` para impedir modificaciones accidentales del árbol de trabajo.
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
# Crear el archivo de configuración
mkdir -p .claude/agents .claude/templates

# Lanzar Subagents en paralelo (recomendado en lotes de 5)
# Nota: invocar múltiples herramientas Agent en un solo mensaje
```

```json
// Ejemplo: lanzar 5 en paralelo
[
  {"tool": "Agent", "description": "Reescribir article1.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "Reescribir article2.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "Reescribir article3.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "Reescribir article4.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "Reescribir article5.md", "prompt": "...", "run_in_background": true}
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

*Última actualización: 2027-01-02*

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Claude Code Hooks en práctica: notificaciones automáticas al finalizar tareas](/es/2026/03/25/ai-tools/claude-code-hooks-practice/)
- Siguiente: [El motor detrás de las capacidades de Claude Code: entendiendo Agent Harness a fondo](/es/2026/03/31/ai-tools/claude-code-harness-engineering/)
