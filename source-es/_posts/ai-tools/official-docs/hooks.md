---
title: "Lectura a fondo de la documentación oficial: Referencia de Hooks"
date: 2026-03-27 11:00:00
updated: 2026-04-08 10:00:00
tags:
  - Claude Code
  - Hooks y Automatización
categories: [Herramientas de IA]
series: claude-code
series_index: 10
description: "Los Hooks son los guardianes de Claude Code: disparan automáticamente los comandos de shell que definas en momentos clave —antes y después de ejecutar herramientas o al iniciar y finalizar una sesión— para lograr interceptación de seguridad, verificación automática y envío de notificaciones."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/es/hooks
---

> 💬 hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code. Hooks es la función que más utilizo —y también con la que más problemas reales me he encontrado—, porque te otorga control determinista sobre Claude Code.

---

## 1. Qué es esta funcionalidad

Los Hooks son el **mecanismo de protección automática orientado a eventos** de Claude Code. Puedes imaginarlos como la «versión para IA» de Git Hooks: en puntos clave como la ejecución de herramientas, el envío de un prompt o la finalización de una sesión, disparan automáticamente los comandos de shell, solicitudes HTTP o prompts de LLM que hayas predefinido.

La diferencia esencial entre Hooks y Skills radica en el **determinismo**:
- Las **Skills** (habilidades) son probabilísticas: Claude decide por sí mismo si usarlas o no, y puede olvidarlas.
- Los **Hooks** son deterministas: siempre que se dispare el evento y el `matcher` coincida, **se ejecutan al 100 %**, sin posibilidad de eludirlos.

Lo que pueden hacer los Hooks cubre todo el ciclo de vida de Claude Code:
- **Interceptar o aprobar antes de ejecutar una herramienta**: bloquear comandos peligrosos y aprobar permisos automáticamente.
- **Registrar o verificar después de ejecutar una herramienta**: ejecutar pruebas, validar mediante capturas de pantalla y llevar auditoría de registros (logs).
- **Callbacks del ciclo de vida de la sesión**: inyectar contexto al iniciar, enviar notificaciones al terminar y guardar el estado antes de compactar el contexto.

<!-- more -->

---

## 2. Lectura a fondo de la documentación oficial

### 2.1 Ubicación y estructura de la configuración

Los Hooks se definen en archivos de configuración JSON. La configuración sigue tres niveles anidados: **elegir tipo de evento** -> **añadir filtro `matcher`** -> **definir el manejador (handler)**.

**La ubicación del archivo de configuración determina su alcance:**

| Ubicación | Alcance | Compartible |
|-----------|---------|-------------|
| `~/.claude/settings.json` | Todos tus proyectos | No, solo local |
| `.claude/settings.json` | Un solo proyecto | Sí, se puede subir al repositorio |
| `.claude/settings.local.json` | Un solo proyecto | No, ignorado por gitignore |
| Configuración de políticas administradas | Nivel de organización | Sí, controlada por administradores |
| `hooks/hooks.json` de un plugin | Mientras el plugin esté habilitado | Sí, empaquetado con el plugin |
| Frontmatter de una Skill o agente | Mientras el componente esté activo | Sí, definido en el archivo del componente |

Un ejemplo completo de configuración de hooks en `settings.json`:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh",
            "timeout": 30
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
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/notify.sh"
          }
        ]
      }
    ]
  }
}
```

**Descripción de los parámetros de configuración:**

Campos comunes (disponibles en todos los tipos de hook):

| Campo | Tipo | Obligatorio | Descripción |
|-------|------|-------------|-------------|
| `type` | string | Sí | Tipo de manejador: `command`, `http`, `prompt`, `agent` |
| `if` | string | No | Filtro con sintaxis de reglas de permisos, como `"Bash(git *)"` para coincidir solo con comandos de git. Solo válido en eventos de herramientas |
| `matcher` | string | No | Expresión regular que filtra cuándo se dispara el hook. `"*"` o cadena vacía coinciden con todo |
| `timeout` | number | No | Tiempo máximo de espera en segundos. Por defecto: 600 para comandos, 30 para prompts y 60 para agentes |
| `statusMessage` | string | No | Mensaje de carga personalizado que se muestra mientras se ejecuta el hook |
| `once` | boolean | No | Si es `true`, se ejecuta una sola vez por sesión (solo en Skills) |

Campos específicos de hooks de comando (`command`):

| Campo | Tipo | Obligatorio | Descripción |
|-------|------|-------------|-------------|
| `command` | string | Sí | Comando de shell a ejecutar |
| `async` | boolean | No | Si es `true`, se ejecuta en segundo plano sin bloquear |
| `shell` | string | No | Especifica el shell: `"bash"` (por defecto) o `"powershell"` |

**Reglas de coincidencia de `matcher`:** `matcher` es una cadena de expresión regular. `"Bash"` coincide exactamente con la herramienta Bash, `"Edit|Write"` coincide con edición o escritura, `"mcp__.*"` coincide con todas las herramientas MCP, y `"*"` o una cadena vacía coinciden con todo.

El objetivo contra el que compara `matcher` varía según el evento:

| Tipo de evento | Qué evalúa `matcher` |
|----------------|----------------------|
| PreToolUse / PostToolUse / PostToolUseFailure | Nombre de la herramienta (p. ej., `Bash`, `Edit`, `mcp__memory__create_entities`) |
| PermissionRequest / PermissionDenied | Nombre de la herramienta |
| SubagentStart / SubagentStop | Nombre del tipo de agente (p. ej., `Explore` o nombre de un agente personalizado) |
| Notification | Tipo de notificación (p. ej., `permission_prompt`, `idle_prompt`) |
| PreCompact / PostCompact | Modo de disparo (`manual` o `auto`) |
| SessionStart | Motivo de inicio (`startup`, `resume`, `clear`, `compact`) |
| SessionEnd | Motivo de finalización (`clear`, `resume`, `logout`, etc.) |
| ConfigChange | Origen de la configuración (`user_settings`, `project_settings`, etc.) |
| FileChanged | Nombre del archivo (p. ej., `.envrc`) |
| StopFailure | Tipo de error |
| Stop / UserPromptSubmit / TaskCreated / TaskCompleted / TeammateIdle / WorktreeCreate / WorktreeRemove | No admite `matcher` |

Utiliza la variable de entorno `$CLAUDE_PROJECT_DIR` para referenciar scripts ubicados en la raíz del proyecto; así la ruta seguirá siendo válida sin importar cómo cambie el directorio de trabajo.

### 2.2 Eventos de Hook en detalle

Claude Code admite **26 eventos de Hook**, cubriendo el ciclo de vida completo desde el inicio hasta el cierre de la sesión. A continuación se listan todos en orden del ciclo de vida:

| Evento | Momento de disparo | Contenido filtrado por `matcher` | Bloqueable | Uso típico |
|--------|--------------------|----------------------------------|------------|------------|
| `SessionStart` | Al iniciar o reanudar la sesión | startup/resume/clear/compact | No | Inyectar contexto, definir variables de entorno |
| `InstructionsLoaded` | Al cargar `CLAUDE.md` o archivos de reglas | session_start/nested_traversal, etc. | No | Registros de auditoría, trazabilidad de cumplimiento |
| `UserPromptSubmit` | Antes de enviar el prompt del usuario | No admite `matcher` | Sí | Inyectar contexto, filtrar términos sensibles |
| `PreToolUse` | Antes de ejecutar una herramienta | Nombre de la herramienta | Sí | Interceptar comandos peligrosos, aprobación automática |
| `PermissionRequest` | Al aparecer el cuadro de diálogo de permisos | Nombre de la herramienta | Sí | Aprobar o rechazar permisos automáticamente |
| `PermissionDenied` | Cuando el modo `auto` rechaza una herramienta | Nombre de la herramienta | No (permite `retry`) | Reintentar llamadas de herramientas rechazadas |
| `PostToolUse` | Tras ejecutarse correctamente una herramienta | Nombre de la herramienta | No (permite retroalimentación) | Ejecutar pruebas, guardar registros (logs) |
| `PostToolUseFailure` | Tras fallar la ejecución de una herramienta | Nombre de la herramienta | No (permite retroalimentación) | Alertas de error, retroalimentación correctiva |
| `Notification` | Cuando se requiere la atención del usuario | permission_prompt/idle_prompt, etc. | No | Enviar notificaciones de escritorio o a Feishu (Lark) |
| `SubagentStart` | Al iniciar un Subagent | Nombre del tipo de agente | No | Inyectar contexto en el Subagent |
| `SubagentStop` | Al finalizar un Subagent | Nombre del tipo de agente | Sí | Verificación de finalización de subtareas |
| `TaskCreated` | Al crear una tarea con `TaskCreate` | No admite `matcher` | Sí | Exigir convenciones de nomenclatura |
| `TaskCompleted` | Al marcar una tarea como completada | No admite `matcher` | Sí | Exigir que pasen las pruebas antes de cerrar |
| `Stop` | Al terminar el agente principal | No admite `matcher` | Sí | Notificación de tarea completada, control de calidad |
| `StopFailure` | Cuando un error de API finaliza el turno | Tipo de error | No (salida ignorada) | Registrar fallos, enviar alertas |
| `TeammateIdle` | Cuando un compañero de un equipo de agentes está por quedar inactivo | No admite `matcher` | Sí | Aplicar puertas de verificación de calidad |
| `ConfigChange` | Al modificarse archivos de configuración | user_settings/project_settings, etc. | Sí | Auditar cambios de configuración |
| `CwdChanged` | Al cambiar el directorio de trabajo | No admite `matcher` | No | Cargar automáticamente el entorno de `direnv` |
| `FileChanged` | Cuando un archivo vigilado cambia en disco | Nombre de archivo (p. ej., `.envrc`) | No | Recarga en caliente de variables de entorno |
| `WorktreeCreate` | Al crear un worktree | No admite `matcher` | Sí (devolución de ruta) | Copias de trabajo personalizadas para VCS |
| `WorktreeRemove` | Al eliminar un worktree | No admite `matcher` | No | Limpiar el estado del control de versiones |
| `PreCompact` | Antes de compactar el contexto | manual/auto | No | Preservar contexto importante |
| `PostCompact` | Después de completar la compactación | manual/auto | No | Registrar el resumen de la compactación |
| `Elicitation` | Cuando un servidor MCP solicita entrada del usuario | Nombre del servidor MCP | Sí | Responder automáticamente formularios MCP |
| `ElicitationResult` | Después de que el usuario responde a una solicitud MCP | Nombre del servidor MCP | Sí | Modificar o bloquear la respuesta |
| `SessionEnd` | Al finalizar la sesión | clear/resume/logout, etc. | No | Limpieza y almacenamiento de estadísticas |

Los eventos que no utilizan `matcher` (como `Stop` o `SessionEnd`) se disparan **cada vez que ocurren**. Si les configuras un `matcher`, se ignorará silenciosamente.

### 2.3 Entrada del Hook: lectura de JSON desde stdin

Todos los Hooks de comando **reciben datos JSON a través de `stdin`**. Tu script debe leer desde `stdin` y extraer los campos necesarios usando `jq`.

Los campos comunes incluyen:

| Campo | Descripción |
|-------|-------------|
| `session_id` | Identificador de la sesión actual |
| `transcript_path` | Ruta al archivo JSON de la conversación |
| `cwd` | Directorio de trabajo actual |
| `permission_mode` | Modo de permisos actual: `default`, `plan`, `acceptEdits`, `auto`, `dontAsk`, `bypassPermissions` |
| `hook_event_name` | Nombre del evento disparado |
| `agent_id` | Identificador único del Subagent (presente solo si se dispara dentro de un Subagent) |
| `agent_type` | Nombre del agente, como `"Explore"` o el nombre de un agente personalizado |

Cada evento añade sus propios campos adicionales. Tomemos `PreToolUse` como ejemplo:

```bash
#!/bin/bash
# .claude/hooks/block-rm.sh
# Leer JSON desde stdin y extraer el comando a ejecutar
COMMAND=$(jq -r '.tool_input.command')

if echo "$COMMAND" | grep -q 'rm -rf'; then
  # La salida en stderr se envía a Claude como mensaje de error
  echo "Blocked: rm -rf commands are not allowed" >&2
  exit 2  # Código de salida 2 = bloquear
fi

exit 0  # Código de salida 0 = permitir
```

Este script se invoca antes de cada ejecución de la herramienta Bash. El JSON recibido por `stdin` tiene una estructura similar a esta:

```json
{
  "session_id": "abc123",
  "transcript_path": "/home/user/.claude/projects/.../transcript.jsonl",
  "cwd": "/home/user/my-project",
  "hook_event_name": "PreToolUse",
  "tool_name": "Bash",
  "tool_input": {
    "command": "rm -rf /tmp/build"
  }
}
```

`PostToolUse` incluye además `tool_response` (el resultado devuelto por la herramienta), mientras que `Stop` incluye `stop_hook_active` (bandera para evitar bucles infinitos) y `last_assistant_message` (el texto de la última respuesta de Claude).

### 2.4 Dos formas de salida: códigos de salida y JSON

La forma en que el Hook entrega su salida determina el nivel de precisión con el que puedes controlar el comportamiento de Claude Code.

**Forma sencilla: códigos de salida**

| Código de salida | Significado | Efecto |
|------------------|-------------|--------|
| 0 | Éxito | Continúa con normalidad. Si `stdout` contiene JSON, se analiza |
| 2 | Bloqueo | `stderr` se devuelve como retroalimentación a Claude. El efecto del bloqueo depende del evento |
| Otro | Error no bloqueante | `stderr` se muestra en modo detallado y la ejecución continúa |

El código de salida `2` se comporta de manera distinta según el evento, algo imprescindible de dominar:

| Evento de Hook | ¿Bloqueable? | Qué ocurre al salir con código 2 |
|----------------|--------------|----------------------------------|
| `PreToolUse` | Sí | Bloquea la invocación de la herramienta |
| `PermissionRequest` | Sí | Deniega el permiso |
| `UserPromptSubmit` | Sí | Bloquea el prompt y lo elimina del contexto |
| `Stop` | Sí | Impide que se detenga; Claude continúa trabajando |
| `SubagentStop` | Sí | Impide que el Subagent se detenga |
| `TeammateIdle` | Sí | Impide que el compañero quede inactivo; sigue trabajando |
| `TaskCreated` | Sí | Revierte la creación de la tarea |
| `TaskCompleted` | Sí | Impide marcar la tarea como completada |
| `ConfigChange` | Sí | Impide que los cambios de configuración surtan efecto (excepto `policy_settings`) |
| `Elicitation` | Sí | Rechaza la solicitud MCP |
| `ElicitationResult` | Sí | Bloquea la respuesta (la acción pasa a ser `decline`) |
| `WorktreeCreate` | Sí | Cualquier código distinto de cero hace fallar la creación |
| `PostToolUse` | No | Muestra `stderr` a Claude |
| `PostToolUseFailure` | No | Muestra `stderr` a Claude |
| `PermissionDenied` | No | Se ignoran el código de salida y `stderr` (usa JSON `retry: true` para reintentar) |
| `Notification` | No | Solo muestra `stderr` al usuario |
| `SubagentStart` | No | Solo muestra `stderr` al usuario |
| `SessionStart` | No | Solo muestra `stderr` al usuario |
| `SessionEnd` | No | Solo muestra `stderr` al usuario |
| `CwdChanged` / `FileChanged` | No | Solo muestra `stderr` al usuario |
| `PreCompact` / `PostCompact` | No | Solo muestra `stderr` al usuario |
| `StopFailure` | No | Se ignoran la salida y el código de salida |
| `WorktreeRemove` | No | Los fallos solo se registran en modo depuración |
| `InstructionsLoaded` | No | Se ignora el código de salida |

**Forma avanzada: salida en JSON**

Salir con código `0` e imprimir un objeto JSON en `stdout` permite un control mucho más fino:

```bash
#!/bin/bash
# Control fino de PreToolUse mediante salida JSON
COMMAND=$(jq -r '.tool_input.command')

if echo "$COMMAND" | grep -q 'rm -rf'; then
  # Emitir JSON usando hookSpecificOutput para controlar el comportamiento de PreToolUse
  jq -n '{
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: "Destructive command blocked by hook"
    }
  }'
else
  exit 0  # Sin salida = permitir
fi
```

Campos comunes de la salida JSON:

| Campo | Valor por defecto | Descripción |
|-------|-------------------|-------------|
| `continue` | `true` | Si es `false`, Claude detiene completamente el procesamiento tras el hook |
| `stopReason` | Ninguno | Mensaje mostrado al usuario cuando `continue` es `false` |
| `suppressOutput` | `false` | Si es `true`, oculta `stdout` de la salida en modo detallado |
| `systemMessage` | Ninguno | Mensaje de advertencia mostrado al usuario |

Cada evento emplea distintos campos de decisión. `PreToolUse` utiliza `hookSpecificOutput.permissionDecision` (`allow`/`deny`/`ask`/`defer`), `Stop` usa el campo de nivel superior `decision: "block"`, y `PostToolUse` usa el campo de nivel superior `decision: "block"` junto con `reason`.

**Límite de caracteres de salida**: La salida de un Hook inyectada en el contexto (`additionalContext`, `systemMessage` o `stdout` en texto plano) tiene un tope de **10 000 caracteres**. Si supera este límite, el contenido se guarda en un archivo y se sustituye por una vista previa junto con la ruta del archivo.

### 2.5 Campo `if`: filtrado con sintaxis de reglas de permisos

Además de filtrar por nombre de herramienta con `matcher`, puedes aplicar un filtrado secundario más preciso mediante el campo `if`. Este utiliza la **sintaxis de reglas de permisos** para hacer coincidir el nombre de la herramienta y sus argumentos:

- `"Bash(git *)"` coincide solo con comandos de git
- `"Edit(*.ts)"` coincide solo con ediciones de archivos TypeScript
- `"Bash(rm *)"` coincide solo con comandos que comienzan por `rm`

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "if": "Bash(rm *)",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-rm.sh"
          }
        ]
      }
    ]
  }
}
```

`if` solo es válido en eventos de herramientas (`PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `PermissionRequest`, `PermissionDenied`); cualquier hook con `if` definido en otros eventos nunca se ejecutará.

### 2.6 Configuración de Hooks para herramientas MCP

Las herramientas de servidores MCP (un protocolo estándar que permite a la IA conectarse con herramientas externas) se tratan en Hooks como herramientas normales, con el formato de nombre `mcp__<server>__<tool>`.

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "mcp__memory__.*",
        "hooks": [
          {
            "type": "command",
            "command": "echo 'Memory operation: '$(jq -r '.tool_name') >> ~/mcp-operations.log"
          }
        ]
      },
      {
        "matcher": "mcp__.*__write.*",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/validate-mcp-write.sh"
          }
        ]
      }
    ]
  }
}
```

- `mcp__memory__.*` coincide con todas las herramientas del servidor Memory.
- `mcp__.*__write.*` coincide con cualquier herramienta de cualquier servidor que contenga `"write"` en su nombre.
- La forma de configurarlos es idéntica a la de las herramientas integradas, y `matcher` sigue siendo una expresión regular.

### 2.7 Elicitation: cuando un servidor MCP solicita datos al usuario

Cuando un servidor MCP necesita entrada del usuario en mitad de la ejecución de una herramienta (por ejemplo, completar un formulario o confirmar una autenticación), Claude Code muestra por defecto un cuadro de diálogo interactivo. Mediante los eventos `Elicitation` y `ElicitationResult`, tu hook puede **responder automáticamente de forma programática** y omitir por completo el diálogo.

- Evento `Elicitation`: se dispara cuando el servidor MCP inicia la consulta; el hook puede devolver `accept`, `decline` o `cancel`.
- Evento `ElicitationResult`: se dispara después de la respuesta del usuario y antes de reenviar el resultado al servidor MCP; el hook puede modificar o bloquear la respuesta.

El `matcher` compara contra el nombre del servidor MCP. En modo formulario (`form`), el campo `requested_schema` contiene la estructura del formulario; en modo URL, se proporciona el campo `url` para la autenticación en el navegador.

### 2.8 Hooks dentro de Skills y agentes

Además de declararlos en `settings.json`, también puedes **definir hooks directamente en el frontmatter de Skills y Subagents**. El alcance de estos hooks queda acotado al ciclo de vida del componente: se ejecutan mientras el componente está activo y se limpian automáticamente al finalizar.

En el caso de los Subagents, los hooks `Stop` se convierten automáticamente en `SubagentStop`, ya que ese es el evento que se dispara cuando un Subagent finaliza.

```yaml
---
name: secure-operations
description: Perform operations with security checks
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/security-check.sh"
---
```

---

## 3. Experiencia práctica de hippo

> 💬 hippo: A continuación comparto la configuración de Hooks que utilizo en la práctica y los problemas reales que fui resolviendo.

### 3.1 Por qué me gustan los Hooks

Si escribes una regla de seguridad en `CLAUDE.md`, Claude puede olvidarla; en cambio, si la interceptas con un Hook, se ejecuta el 100 % de las veces.

Por ejemplo, supongamos que quiero bloquear `rm -rf`:
- Escrito en `CLAUDE.md`: tasa de cumplimiento cercana al 70 % (Claude puede «olvidarlo»).
- Interceptado con un Hook: 100 % (una barrera física).

**Para las reglas de seguridad, el determinismo siempre supera a la probabilidad.**

### 3.2 La configuración de Hooks que uso en mi proyecto

Esta es la configuración real del archivo `.claude/settings.json` de mi proyecto de blog (simplificada):

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh"
          }
        ]
      },
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "if": "Bash(git commit *)",
            "command": "cd $CLAUDE_PROJECT_DIR && hexo clean && hexo generate 2>&1 | tail -5 || { echo 'Fallo en la compilación de Hexo, commit bloqueado' >&2; exit 2; }"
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
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/notify.sh"
          },
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/feishu-notify.sh"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit|MultiEdit",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/screenshot-hook.sh"
          }
        ]
      }
    ]
  }
}
```

Qué hace cada Hook:
- **PreToolUse Bash**: intercepta comandos peligrosos como `rm -rf` o `git push --force`.
- **PreToolUse git commit**: ejecuta automáticamente `hexo generate` antes de hacer commit y bloquea el commit si la compilación falla.
- **Stop**: envía una notificación de escritorio y una alerta en Feishu (Lark) al terminar la tarea (ambos Hooks se ejecutan en paralelo).
- **PostToolUse Write|Edit**: genera automáticamente una captura de pantalla tras escribir en un archivo para verificar el renderizado del blog.

**Cuándo elegir Hook frente a Skill:**

| Escenario | Usar Hook | Usar Skill |
|-----------|-----------|------------|
| Reglas de seguridad (ineludibles) | Sí | No |
| Pruebas obligatorias antes de hacer commit | Sí | No |
| Revisión de guías de estilo y redacción | No | Sí |
| Definición de un flujo de publicación | No | Sí (el disparador puede ser un Hook) |

### 3.3 Un principio clave: Block-at-submit, not block-at-write

Deja que Claude complete su plan y realiza la validación final en el punto de control de `git commit`, en lugar de interrumpirlo cada vez que edita un archivo.

La razón es simple: completar una tarea suele requerir modificar entre 5 y 10 archivos. Si lanzas una compilación completa tras cada `Write` o `Edit`, el proceso se vuelve lento y fragmenta su flujo de trabajo. Es mucho mejor dejar que Claude termine todos los cambios y validarlo todo de una sola vez al llegar a `git commit`.

---

## 4. Preguntas frecuentes

**P: ¿Dónde conviene guardar los scripts de Hooks?**
R: Se recomienda ubicarlos en el directorio `.claude/hooks/` y referenciarlos como `"$CLAUDE_PROJECT_DIR"/.claude/hooks/xxx.sh`. Recuerda rodear la ruta con comillas para evitar errores si contiene espacios.

**P: ¿En qué orden se ejecutan varios Hooks?**
R: Todos los Hooks coincidentes se **ejecutan en paralelo**, y los comandos idénticos se deduplican automáticamente (comparando la cadena del comando).

**P: ¿Qué ocurre si un Hook supera el tiempo límite (timeout)?**
R: Los Hooks de comando tienen un tiempo límite predeterminado de 600 segundos, pero puedes especificar un `timeout` menor en la configuración:

```json
{
  "type": "command",
  "command": "long-running-script.sh",
  "timeout": 120
}
```

Al agotarse el tiempo, el Hook se cancela, se trata como un error no bloqueante y Claude continúa ejecutándose.

**P: ¿Cómo depurar un Hook?**
R: Inicia Claude Code con `claude --debug` para inspeccionar los registros (logs) de ejecución de los Hooks (cuáles coincidieron, códigos de salida y contenido de la salida). También puedes presionar `Ctrl+O` para alternar el modo detallado y ver el progreso en tiempo real.

**P: ¿Por qué no surten efecto los cambios en la configuración?**
R: Claude Code toma una instantánea de la configuración al iniciarse. Al editar `settings.json` directamente, el monitor de archivos suele detectar el cambio automáticamente. Si no se aplica, escribe `/hooks` dentro de Claude Code para abrir el explorador de Hooks y comprobar el estado actual de la configuración.

---

## 5. Consideraciones de seguridad

Los Hooks ejecutan comandos de shell arbitrarios bajo tu propia responsabilidad. La documentación oficial recomienda 5 buenas prácticas de seguridad:

1. **Valida y sanea las entradas**: nunca confíes a ciegas en los datos JSON recibidos por `stdin`.
2. **Entrecomilla siempre las variables de shell**: usa `"$VAR"` en lugar de `$VAR`.
3. **Bloquea el recorrido de rutas (path traversal)**: comprueba que las rutas de archivo no contengan `..`.
4. **Usa rutas absolutas**: referencia los scripts del proyecto mediante `"$CLAUDE_PROJECT_DIR"`.
5. **Omite archivos sensibles**: evita procesar `.env`, `.git/`, claves privadas u otros secretos dentro de un Hook.

Para desactivar temporalmente todos los Hooks, añade `"disableAllHooks": true` en el archivo de configuración. Los administradores empresariales pueden usar `allowManagedHooksOnly` para bloquear los Hooks de usuario y de proyecto.

---

## 6. Resumen

Los Hooks constituyen el mecanismo de protección determinista de Claude Code: las reglas escritas en `CLAUDE.md` pueden olvidarse, pero un Hook se ejecuta el 100 % de las veces. Dominar los 26 tipos de eventos, los 4 tipos de hook (`command`/`http`/`prompt`/`agent`), las 2 formas de salida (códigos de salida y JSON), el filtrado secundario con `if` y la estructura de configuración te permitirá hacer que Claude Code sea «inteligente y seguro».

**Siguiente artículo**: [Crear Subagents personalizados](/es/2026/03/19/ai-tools/official-docs/sub-agents/) — Cómo crear Subagents con contexto independiente.

---

## Caso práctico

[Claude Code Hooks en práctica: notificaciones automáticas al finalizar tareas](/es/2026/03/25/ai-tools/claude-code-hooks-practice/) — Cómo implementar notificaciones de escritorio y alertas en Feishu (Lark) con un Stop Hook, incluyendo el registro completo de problemas reales resueltos.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Agent Skills (extensión de habilidades)](/es/2026/03/21/ai-tools/official-docs/skills/)
- Siguiente: [Lectura a fondo de la documentación oficial: Subagents (subagentes)](/es/2026/03/19/ai-tools/official-docs/sub-agents/)

---

*Artículo basado en la lectura a fondo de [Referencia de Hooks - Claude Code Docs](https://code.claude.com/docs/es/hooks)*

*Última actualización: 2026-04-08*
