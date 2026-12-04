---
title: "Lectura a fondo de la documentación oficial: Subagents (subagentes)"
date: 2026-03-19 23:00:00
updated: 2026-04-09 01:45:00
tags:
  - Claude Code
  - Orquestación multiagente
categories: [Herramientas de IA]
series: claude-code
series_index: 11
description: "Los Subagents son asistentes de IA especializados que se ejecutan en su propia ventana de contexto (context window), con permisos independientes y acceso específico a herramientas. Esta guía detalla el formato de configuración, el control de herramientas, los modos de ejecución en primer y segundo plano, las novedades de memory, skills y mcpServers, así como los patrones de uso más frecuentes."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/es/sub-agents
---

> 💬 hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code.

---

## 1. Qué es esta funcionalidad

Los **Subagents (subagentes)** son asistentes de IA especializados que se ejecutan de forma independiente en su propia ventana de contexto (`context window`). Puedes entenderlos como un «equipo de especialistas»: la conversación principal actúa como gestor de proyecto y cada Subagent es un experto en un área concreta que recibe una tarea, trabaja en su espacio aislado y devuelve un resumen de los resultados al finalizar.

Característica clave: cada Subagent tiene su propio prompt de sistema, un conjunto específico de herramientas autorizadas y un control de permisos independiente. Claude evalúa automáticamente el campo `description` que definas para decidir cuándo delegar una tarea y a qué Subagent asignársela.

**¿Por qué usar un Subagent en lugar de hacer todo en la conversación principal?**

- **Preservar el contexto**: tareas como explorar una base de código o ejecutar pruebas generan una enorme cantidad de salida intermedia; aislarlas en un `context window` propio evita contaminar la conversación principal.
- **Aplicar restricciones estrictas**: mediante `tools` y `disallowedTools` puedes limitar exactamente qué herramientas utiliza; por ejemplo, otorgar únicamente permisos de solo lectura a un revisor de código.
- **Reutilizar entre proyectos**: los Subagents a nivel de usuario ubicados en `~/.claude/agents/` están disponibles en todos tus proyectos.
- **Comportamiento especializado**: permite definir prompts de sistema adaptados a dominios concretos, como ciencia de datos o análisis de bases de datos.
- **Controlar costos**: con el campo `model` puedes enrutar tareas hacia modelos más económicos (como Haiku).

**Resumen de Subagents integrados:**

| Agente | Modelo | Restricción de herramientas | Propósito |
|--------|--------|-----------------------------|-----------|
| **Explore** | Haiku | Solo lectura (rechaza Write/Edit) | Exploración rápida de solo lectura de la base de código, con tres niveles de profundidad: `quick`, `medium` y `very thorough` |
| **Plan** | Hereda de la conversación padre | Solo lectura (rechaza Write/Edit) | Se invoca automáticamente en modo Plan para recopilar el contexto necesario para planificar |
| **General-purpose** | Hereda de la conversación padre | Todas | Resolución de tareas complejas de múltiples pasos |
| **statusline-setup** | Sonnet | Al ejecutar `/statusline` | Configuración de la barra de estado |
| **Claude Code Guide** | Haiku | Al consultar funciones de Claude Code | Responde preguntas sobre las funcionalidades de Claude Code |

<!-- more -->

---

## 2. Lectura detallada de la guía oficial

### 2.1 Inicio rápido: el comando `/agents`

La documentación oficial incorpora el comando interactivo `/agents`, con el que puedes:

- Consultar todos los Subagents disponibles (integrados, de usuario, de proyecto y de plugins)
- Crear un nuevo Subagent de forma guiada o pedirle a Claude que lo genere automáticamente
- Editar la configuración y el acceso a herramientas de un Subagent existente
- Eliminar Subagents personalizados
- Revisar la prioridad y las sobrescrituras cuando existen Subagents con el mismo nombre

También puedes usar el comando no interactivo `claude agents` desde la línea de comandos para listar todos los Subagents agrupados por origen e indicando sus reglas de precedencia. Esta es la forma recomendada oficialmente para crear y gestionar Subagents.

### 2.2 Formato de configuración y control de herramientas

#### Formato de archivo

Cada Subagent se define en un archivo Markdown con frontmatter YAML: el frontmatter declara la configuración y el cuerpo del documento contiene el prompt de sistema:

```yaml
---
name: code-reviewer
description: Expert code review specialist. Proactively reviews code for quality, security, and maintainability. Use immediately after writing or modifying code.
tools: Read, Grep, Glob, Bash
model: inherit
memory: project
---

You are a senior code reviewer ensuring high standards.
As you review code, update your agent memory with patterns,
conventions, and recurring issues you discover.
```

Solo `name` y `description` son obligatorios; el resto son opcionales. La ubicación del archivo determina su alcance y su nivel de prioridad:

| Ubicación | Alcance | Prioridad | Descripción |
|-----------|---------|-----------|-------------|
| Managed settings | Organización | 1 (más alta) | Desplegado por administradores de la organización mediante managed settings |
| Bandera CLI `--agents` | Sesión actual | 2 | En formato JSON, pasada al iniciar la sesión |
| Proyecto `.claude/agents/` | Proyecto actual | 3 | Recomendado incluirlo en control de versiones para compartirlo con el equipo |
| Usuario `~/.claude/agents/` | Todos los proyectos | 4 | Configuración personal, activa en todos los proyectos |
| Directorio `agents/` de un plugin | Proyectos con el plugin habilitado | 5 (más baja) | Se instala junto con el plugin |

#### Tres formas de controlar las herramientas

El acceso a herramientas de un Subagent dispone de tres mecanismos que pueden combinarse:

**1. `tools` (lista de permitidas)**: concede únicamente las herramientas necesarias:

```yaml
---
name: safe-researcher
description: Agente de investigación de solo lectura
tools: Read, Grep, Glob, Bash
---
```

Esta configuración habilita únicamente `Read`, `Grep`, `Glob` y `Bash`, impidiendo editar o escribir archivos.

**2. `disallowedTools` (lista de denegadas)**: hereda todas las herramientas excluyendo unas pocas:

```yaml
---
name: no-writes
description: Hereda todas las herramientas excepto la escritura de archivos
disallowedTools: Write, Edit
---
```

**3. Hooks `PreToolUse` (reglas condicionales)**: el control más granular, que decide dinámicamente según condiciones concretas:

```yaml
---
name: db-reader
description: Execute read-only database queries
tools: Bash
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/validate-readonly-query.sh"
---

You are a database analyst with read-only access.
```

Aquí, aunque se otorga la herramienta `Bash`, el script del Hook valida cada comando y solo permite consultas `SELECT`, logrando un nivel de control mucho más fino que restringir herramientas por nombre.

Cuando se configuran `tools` y `disallowedTools` al mismo tiempo, el orden de resolución aplica primero `disallowedTools` para eliminar herramientas y después evalúa `tools` sobre el conjunto restante.

#### Campos de configuración avanzados

| Campo | Obligatorio | Descripción |
|-------|-------------|-------------|
| `name` | Sí | Identificador único compuesto por letras minúsculas y guiones |
| `description` | Sí | Descripción en lenguaje natural sobre cuándo debe delegar Claude; se recomienda incluir `"Use proactively"` para dejar claro el momento de activación |
| `tools` | No | Lista de herramientas permitidas; admite la sintaxis `Agent(agent_type)` para restringir los tipos de Subagents que se pueden generar |
| `disallowedTools` | No | Lista de herramientas denegadas; si se combina con `tools`, se aplica primero `disallowedTools` y luego se resuelve `tools` |
| `model` | No | Selección de modelo: `sonnet`/`opus`/`haiku`/ID completo del modelo/`inherit` (valor predeterminado: `inherit`) |
| `memory` | No | Alcance de memoria persistente: `user`/`project`/`local`; al habilitarlo, carga automáticamente las primeras 200 líneas de `MEMORY.md` |
| `skills` | No | Inyecta el contenido completo de las Skills al iniciar (un Subagent no hereda las Skills de la conversación padre; deben listarse explícitamente) |
| `mcpServers` | No | Lista de servidores MCP; admite definición en línea (limitada al Subagent) y referencia por cadena (comparte la conexión del padre) |
| `permissionMode` | No | Modo de permisos: `default`/`acceptEdits`/`auto`/`dontAsk`/`bypassPermissions`/`plan` |
| `maxTurns` | No | Número máximo de turnos de agente antes de que el Subagent se detenga |
| `effort` | No | Nivel de esfuerzo: `low`/`medium`/`high`/`max` (`max` solo está disponible en Opus 4.6) |
| `isolation` | No | Si se establece en `worktree`, se ejecuta en un `git worktree` temporal que se limpia automáticamente si no hay cambios |
| `background` | No | Si se establece en `true`, se ejecuta siempre en segundo plano |
| `initialPrompt` | No | Primer turno de usuario enviado automáticamente cuando se ejecuta como agente principal de la sesión (`--agent`) |
| `color` | No | Color de visualización en la lista de tareas y en la transcripción: `red`/`blue`/`green`/`yellow`/`purple`/`orange`/`pink`/`cyan` |
| `hooks` | No | Hooks de ciclo de vida limitados a este Subagent (`PreToolUse`/`PostToolUse`/`Stop`) |

**Cadena de prioridad de 4 niveles para resolver `model`**: variable de entorno `CLAUDE_CODE_SUBAGENT_MODEL` > parámetro `model` en cada invocación > campo `model` en el frontmatter > modelo de la conversación principal.

**Reglas de precedencia de `permissionMode`**: si la sesión padre tiene configurado `bypassPermissions`, el Subagent no puede sobrescribirlo; si el padre usa el modo `auto`, el Subagent hereda el modo `auto` y su campo `permissionMode` se ignora: el clasificador evaluará las llamadas a herramientas del Subagent con las mismas reglas de bloqueo/aprobación que la sesión padre.

**Los tres alcances de `memory`**:

| Nivel | Ubicación de almacenamiento | Características |
|-------|-----------------------------|-----------------|
| `user` | `~/.claude/agent-memory/<name>/` | Global, compartido entre todos los proyectos |
| `project` | `.claude/agent-memory/<name>/` | Versionable con Git, compartido por el equipo |
| `local` | `.claude/agent-memory-local/<name>/` | Excluido de Git, para uso personal local |

Al activar `memory`, el Subagent recibe automáticamente las herramientas `Read`, `Write` y `Edit`, y carga como contexto las primeras 200 líneas o los primeros 25 KB de `MEMORY.md` (lo que se alcance primero), junto con instrucciones para reorganizar `MEMORY.md` si se supera ese límite. Esto permite que el Subagent acumule conocimiento a lo largo de múltiples sesiones. La documentación oficial recomienda usar el alcance `project` por defecto para compartirlo fácilmente mediante control de versiones.

**Dos formatos para `mcpServers`**:

```yaml
# Definición en línea: limitada a este subagent, se conecta al iniciar y se desconecta al terminar
mcpServers:
  - playwright:
      type: stdio
      command: npx
      args: ["-y", "@playwright/mcp@latest"]

# Referencia por cadena: comparte la conexión MCP existente de la sesión padre
mcpServers:
  - github
```

La definición en línea resulta ideal para servicios MCP que solo necesita un Subagent concreto, evitando consumir contexto de la conversación principal; en cambio, la referencia por cadena reutiliza una conexión MCP ya abierta por la sesión padre.

### 2.3 Formas de invocación, modos de ejecución y patrones habituales

#### Tres formas de invocación

**1. Lenguaje natural (Claude decide si delegar)**: mencionas el Subagent en tu instrucción y Claude evalúa el campo `description` para decidir si corresponde delegar la tarea.

```text
Use the test-runner subagent to fix failing tests
```

**2. Mención con `@` (ejecución garantizada)**: escribes `@` y eliges el Subagent desde el autocompletado para asegurar que se ejecute ese Subagent específico.

```text
@"code-reviewer (agent)" look at the auth changes
```

También puedes escribirlo manualmente: `@agent-<name>` para referenciar un Subagent local o `@agent-<plugin-name>:<agent-name>` para un Subagent de plugin. En el autocompletado, los Subagents de plugins aparecen como `<plugin-name>:<agent-name>`.

**3. Bandera `--agent` (reemplazo a nivel de sesión)**: el prompt de sistema del Subagent sustituye por completo el prompt predeterminado de Claude Code, de modo que toda la sesión se ejecuta bajo el contexto de ese Subagent.

```bash
claude --agent code-reviewer
```

También puedes establecerlo como predeterminado en `.claude/settings.json`:

```json
{
  "agent": "code-reviewer"
}
```

#### Primer plano vs. segundo plano

| Característica | Subagent en primer plano | Subagent en segundo plano |
|----------------|--------------------------|---------------------------|
| Modo de ejecución | Bloquea la conversación principal hasta finalizar | Se ejecuta en paralelo sin bloquear la conversación principal |
| Interacción de permisos | Te reenvía solicitudes de permiso y preguntas de aclaración | Hereda permisos preaprobados y rechaza automáticamente operaciones no preaprobadas |
| Preguntas de aclaración | Puede interactuar contigo | La llamada a la herramienta falla, pero el Subagent continúa |
| Activación | Comportamiento predeterminado, o pidiendo `"run in foreground"` | Pidiendo `"run in background"`, o configurando `background: true` en el frontmatter |
| Cambio en caliente | Presiona `Ctrl+B` durante la ejecución para enviarlo a segundo plano | — |

Para deshabilitar las tareas en segundo plano:

```bash
export CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1
```

#### Patrones habituales

**1. Aislar operaciones de alto volumen**: delega la ejecución de pruebas a un Subagent dedicado dentro de un contexto independiente y recibe solo el resumen en la conversación principal, evitando que extensas salidas de consola contaminen el contexto principal.

**2. Investigación en paralelo**: lanza varios Subagents de forma simultánea para explorar distintos módulos de la base de código en paralelo y consolida los resultados al final.

**3. Encadenar Subagents**: un Subagent coordinador invoca secuencialmente a varios Subagents especializados para completar un flujo de trabajo de varios pasos:

```yaml
---
name: coordinator
description: Coordinates work across specialized agents
tools: Agent(worker, researcher), Read, Bash
---
```

Aquí, la sintaxis `Agent(worker, researcher)` restringe al `coordinator` para que solo pueda generar Subagents de tipo `worker` y `researcher`. Si escribes `Agent` sin paréntesis, podrá generar cualquier tipo de Subagent; si omites `Agent` por completo en `tools`, no podrá generar ninguno. Ten en cuenta que esta restricción solo aplica a agentes que se ejecutan en el hilo principal mediante `claude --agent`; un Subagent no puede generar otros Subagents, por lo que `Agent(agent_type)` no tiene efecto dentro de la definición de un Subagent.

#### Configuración de Hooks

Los Hooks asociados a Subagents funcionan en dos niveles:

**Dentro del frontmatter** (limitados a este Subagent):

| Evento | Momento de disparo |
|--------|--------------------|
| `PreToolUse` | Antes de que el Subagent utilice una herramienta |
| `PostToolUse` | Después de que el Subagent utilice una herramienta |
| `Stop` | Al finalizar el Subagent (se convierte automáticamente en `SubagentStop`) |

**A nivel de proyecto en `settings.json`** (global):

| Evento | Matcher | Momento de disparo |
|--------|---------|--------------------|
| `SubagentStart` | Nombre del tipo de agente | Cuando cualquier Subagent inicia su ejecución |
| `SubagentStop` | Nombre del tipo de agente | Cuando cualquier Subagent finaliza su ejecución |

```json
{
  "hooks": {
    "SubagentStart": [
      {
        "matcher": "db-agent",
        "hooks": [
          { "type": "command", "command": "./scripts/setup-db-connection.sh" }
        ]
      }
    ]
  }
}
```

Para deshabilitar un Subagent concreto, usa `permissions.deny` junto con `Agent(name)` en `settings.json`, o pásalo mediante bandera de CLI:

```json
{
  "permissions": {
    "deny": ["Agent(Explore)", "Agent(my-custom-agent)"]
  }
}
```

```bash
claude --disallowedTools "Agent(Explore)"
```

#### Diferencias frente a Skills y `/btw`

| Mecanismo | Dónde se ejecuta | Acceso a herramientas | Escenarios recomendados |
|-----------|------------------|-----------------------|-------------------------|
| **Subagent** | `context window` independiente | Restringible | Salidas muy voluminosas, limitación de herramientas, control de costos |
| **Skills** | Dentro del contexto de la conversación principal | Hereda de la conversación principal | Prompts reutilizables que operan en el contexto principal |
| **/btw** | Consulta el contexto existente | Sin acceso a herramientas | Revisión rápida de lo ya conversado sin ejecutar nuevas acciones |

Un Subagent no hereda las Skills de la conversación padre; debes declararlas explícitamente en su frontmatter.

#### Subagents reanudables

Cada ejecución crea una instancia nueva con un contexto limpio. Si quieres continuar el trabajo previo de un Subagent en lugar de empezar desde cero, puedes pedirle a Claude que lo reanude. Un Subagent reanudado conserva todo su historial de conversación y retoma exactamente donde lo dejó.

Al finalizar un Subagent, Claude recibe su `agent ID`. Mediante la herramienta `SendMessage` (requiere tener habilitados `CLAUDE_CODE_SUBAGENT_MODEL` y agent teams), se indica el `agent ID` en el campo `to` para reanudarlo. Cuando un Subagent detenido recibe un `SendMessage`, se reactiva automáticamente en segundo plano sin necesidad de realizar una nueva llamada a `Agent`.

La transcripción (`transcript`) se guarda de forma independiente a la conversación principal: la compactación de la conversación principal no afecta al Subagent; tras reiniciar la sesión puedes continuar reanudando esa misma sesión; y el periodo de limpieza automática se controla mediante la opción `cleanupPeriodDays` (30 días por defecto). La ruta de los archivos de transcripción es `~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl`.

La autocompactación se dispara por defecto aproximadamente al 95 % de capacidad. Puedes definir un porcentaje menor (por ejemplo, `50`) mediante la variable de entorno `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` para activarla antes. Los eventos de compactación quedan registrados en la transcripción, donde el campo `preTokens` muestra el consumo de tokens previo a la compactación.

### 2.4 Análisis detallado de los ejemplos oficiales

#### Revisor de código: solo lectura y salida estructurada

```yaml
---
name: code-reviewer
description: Expert code review specialist. Proactively reviews code for quality, security, and maintainability. Use immediately after writing or modifying code.
tools: Read, Grep, Glob, Bash
model: inherit
memory: project
---

You are a senior code reviewer ensuring high standards.
As you review code, update your agent memory with patterns,
conventions, and recurring issues you discover.

When invoked:
1. Run git diff to see recent changes
2. Focus on modified files
3. Begin review immediately

Provide feedback organized by priority:
- Critical issues (must fix)
- Warnings (should fix)
- Suggestions (consider improving)
```

Este ejemplo ilustra varias claves de diseño: `tools` concede únicamente herramientas de solo lectura (`Read`, `Grep`, `Glob`, `Bash`) sin incluir `Edit` ni `Write`, de modo que el agente puede inspeccionar el código pero no modificarlo; `memory: project` le permite acumular patrones y convenciones del repositorio en cada revisión; y la salida se organiza claramente en tres niveles de prioridad (`Critical`, `Warnings` y `Suggestions`).

#### Depurador: capacidad de edición y flujo de trabajo completo

```yaml
---
name: debugger
description: Debugging specialist for errors, test failures, and unexpected behavior. Use proactively when encountering any issues.
tools: Read, Edit, Bash, Grep, Glob
---

You are an expert debugger specializing in root cause analysis.

When invoked:
1. Capture error message and stack trace
2. Identify reproduction steps
3. Isolate the failure location
4. Implement minimal fix
5. Verify solution works

Focus on fixing the underlying issue, not the symptoms.
```

En comparación con `code-reviewer`, `debugger` incorpora la herramienta `Edit` porque necesita modificar el código para corregir errores. Además, define un flujo completo de principio a fin: diagnóstico → aislamiento → corrección → verificación.

#### Científico de datos: especialización de dominio y enrutamiento de modelo

```yaml
---
name: data-scientist
description: Data analysis expert for SQL queries, BigQuery operations, and data insights. Use proactively for data analysis tasks and queries.
tools: Bash, Read, Write
model: sonnet
---

You are a data scientist specializing in SQL and BigQuery analysis.

When invoked:
1. Understand the data analysis requirement
2. Write efficient SQL queries
3. Use BigQuery command line tools (bq) when appropriate
4. Analyze and summarize results
5. Present findings clearly
```

En este caso, `model: sonnet` dirige la tarea al modelo Sonnet, una opción muy adecuada para mantener los costos bajo control en tareas de análisis de datos que no requieren el máximo nivel de razonamiento. La descripción actualizada de la documentación oficial es más específica: se enfoca en escenarios de SQL y BigQuery, haciendo énfasis en la eficiencia de las consultas y el control de costos.

#### Validador de consultas a bases de datos: control condicional mediante Hook

```yaml
---
name: db-reader
description: Execute read-only database queries
tools: Bash
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/validate-readonly-query.sh"
---

You are a database analyst with read-only access.
Execute SELECT queries to answer questions about the data.
```

Script de validación `validate-readonly-query.sh`:

```bash
#!/bin/bash
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

if [ -z "$COMMAND" ]; then
  exit 0
fi

if echo "$COMMAND" | grep -iE '\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE)\b' > /dev/null; then
  echo "Blocked: Write operations not allowed. Use SELECT queries only." >&2
  exit 2
fi

exit 0
```

Este enfoque es mucho más potente que restringir herramientas de forma estática: aunque el agente tiene acceso a `Bash`, el Hook `PreToolUse` inspecciona cada comando antes de ejecutarlo y solo autoriza consultas `SELECT`. Este control condicional está fuera del alcance de `tools` o `disallowedTools`: esos campos solo deciden «si se puede usar `Bash` o no», mientras que un Hook decide «qué se puede ejecutar dentro de `Bash`».

---

## 3. Experiencia práctica de hippo

> 💬 hippo: Estas son las lecciones y problemas reales con los que me he encontrado en el uso diario:

### La responsabilidad única es la regla número uno

Al principio, cuando empecé a usar Subagents, creé varias configuraciones «todoterreno» que revisaban código, ejecutaban pruebas y redactaban documentación al mismo tiempo. El resultado fue que Claude no sabía con certeza cuál usar en cada momento: las invocaciones eran erráticas y la calidad de las respuestas resultaba inestable.

Después los dividí siguiendo el principio de responsabilidad única: `test-runner` (solo ejecuta pruebas), `changelog-writer` (solo actualiza el registro de cambios) y `code-reviewer` (solo revisa código). La clave está en redactar `description` con frases explícitas sobre el momento de disparo, como `"Use proactively after code changes"`, para que Claude decida con mucha mayor precisión.

### Acumular conocimiento entre sesiones con `memory`

Tras añadir `memory: project` a `code-reviewer`, empezó a guardar en `MEMORY.md` los patrones de la base de código, las convenciones del equipo y los errores recurrentes que detectaba en cada revisión. Después de varias iteraciones, la calidad de las revisiones mejoró notablemente porque el agente ya «recordaba» el estilo propio del proyecto y sus antipatrones habituales.

Esta capacidad brilla especialmente en Subagents recurrentes donde acumular contexto del dominio aporta valor real. En cambio, para tareas puntuales como `changelog-writer`, activar `memory` no es necesario.

### Criterio de elección: conversación principal vs. Subagent vs. Skill

| Escenario | Opción | Motivo |
|-----------|--------|--------|
| Corregir un bug rápido | Conversación principal | Requiere iteraciones frecuentes compartiendo el mismo contexto |
| Ejecutar la suite completa de pruebas | Subagent | Genera una gran cantidad de salida y solo interesa el resumen |
| Lista de verificación reutilizable para revisiones | Skill | Se ejecuta en el contexto principal compartiendo herramientas y estado |
| Consultar rápidamente una discusión anterior | `/btw` | No requiere herramientas; solo revisa contenido ya presente |

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Referencia de Hooks](/es/2026/03/27/ai-tools/official-docs/hooks/)
- Siguiente: [Lectura a fondo de la documentación oficial: Conectar Claude Code con herramientas mediante MCP](/es/2026/03/18/ai-tools/official-docs/mcp/)

---

*Artículo basado en la lectura a fondo de [Subagents - Claude Code Docs](https://code.claude.com/docs/es/sub-agents)*

*Última actualización: 2026-04-09*
