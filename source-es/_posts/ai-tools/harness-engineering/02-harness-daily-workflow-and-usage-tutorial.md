---
title: "Agent Harness en uso: traspaso y multiagente"
date: 2026-12-10 09:20:00
updated: 2026-12-10 16:25:00
tags:
  - Flujo de Trabajo e Introducción
  - Orquestación multiagente
  - Claude Code
  - Hooks y Automatización
categories:
  - Herramientas de IA
series: harness-engineering
series_index: 2
description: "Guía práctica para tareas largas y ramas en paralelo: ciclo de 6 pasos, sprints de 3 roles, Git Worktree, referencia de CLI/SDK y recuperación de fallos."
cover: /img/harness-engineering/02-workflow-cover.webp
---

Una vez montados los directorios, reglas y sandbox según [Agent Harness: guía de montaje, sandbox y Hooks](/es/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/), al usar agentes de código en tareas de varios días suelen surgir cuatro problemas: la nueva sesión no retoma lo hecho ayer, dudas entre compactar o reiniciar cuando se llena el contexto, dos tareas paralelas se pisan archivos entre sí y cuesta recuperar el estado cuando un proceso se cae o deja el árbol sucio.

Esta guía recoge los flujos diarios más útiles: en la primera mitad cubrimos el traspaso en sesión única, la división en tres roles y el paralelismo con Git Worktree; en la segunda reunimos configuraciones mínimas de los CLI y SDK más usados junto con una tabla rápida de recuperación ante fallos.

<!-- more -->

---

## 1. Ciclo de 6 pasos en sesión única: del arranque en frío al traspaso

En desarrollo entre sesiones, cada ventana nueva arranca con la memoria vacía. Si solo escribes «sigue con la funcionalidad de ayer», el modelo suele saltarse pruebas o modificar una docena de archivos a medias.

En su práctica de noviembre de 2025 para tareas largas, Anthropic reutilizó los tres archivos en disco del artículo anterior (`init.sh`, `feature_list.json`, `claude-progress.txt`) y estandarizó cada sesión en 6 pasos, avanzando una sola funcionalidad cada vez:

| Paso | Qué hacer | Comandos / archivos | Criterio de cierre |
| :--- | :--- | :--- | :--- |
| 1. Orientación (Orient) | Revisar directorio actual, últimos commits y registro de traspaso | `pwd`, `git log -n 5 --oneline`, leer `claude-progress.txt` y `feature_list.json` | Saber dónde quedó la sesión anterior y qué entradas siguen en `passes: false` |
| 2. Línea base (Verify) | Confirmar que el entorno local y la rama funcionan | `./init.sh` + chequeo mínimo de salud | Solo empezar si la base pasa; si está rota, repararla primero |
| 3. Elegir una (Pick One) | Seleccionar una única funcionalidad con `passes: false` | Fijar el ID de la funcionalidad y sus pasos de aceptación | Avanzar una sola unidad, sin mezclar cambios |
| 4. Verificación E2E | Correr chequeo de tipos, tests unitarios y prueba real en navegador | `typecheck` / `test` + `@playwright/mcp` | Cambiar `passes` a `true` solo cuando pasen todas las aserciones |
| 5. Commit atómico | Subir únicamente los cambios de esta funcionalidad | `git add <files> && git commit -m "..."` | Árbol limpio y fácil de revertir por separado |
| 6. Traspaso (Handoff) | Registrar qué cambió y qué riesgos quedaron abiertos | Añadir nota al final de `claude-progress.txt` | La siguiente sesión retoma el trabajo sin adivinar |

En el paso 4, para validar frontend conviene leer el árbol de accesibilidad (Accessibility Tree) con `@playwright/mcp`: consume muchos menos tokens que enviar capturas completas repetidas y hace los clics y aserciones de formularios mucho más fiables.

Antes de lanzar la sesión puedes correr la orientación y el chequeo base desde la terminal:

```bash
pwd && git status -s && git log -n 5 --oneline
tail -n 20 claude-progress.txt
./init.sh
```

Después entrega el primer prompt al agente fijando la secuencia exacta:

```text
Sigue estrictamente estos 6 pasos en esta sesión:
1. Ejecuta pwd, git status, git log -n 5 --oneline y lee claude-progress.txt y feature_list.json.
2. Corre ./init.sh para verificar la línea base; si existe una regresión previa, repárala primero.
3. Elige únicamente 1 funcionalidad prioritaria con passes: false en feature_list.json e impleméntala.
4. Al terminar, ejecuta typecheck, pruebas unitarias y verificación E2E según steps con @playwright/mcp; solo al pasar todo cambia passes a true.
5. Crea un commit atómico claro en Git.
6. Añade al final de claude-progress.txt los cambios, resultados de pruebas y riesgos pendientes.
```

El registro de traspaso no necesita párrafos largos; cuatro líneas con formato estable bastan:

```text
[2026-12-10 10:45] feature=AUTH-014 status=done commit=a3f91c2
verified: typecheck passed; vitest 42/42 passed; @playwright/mcp refresh flow passed
next: AUTH-015 (multi-device session kickout)
notes: La revocación multidispositivo usa TTL en Redis; confirma que init.sh levante Redis local
```

### Cuando se llena la conversación: ¿compactar o reiniciar en limpio?

| Dimensión | Compactación en sitio (Compaction) | Reinicio duro + traspaso en disco (Hard Reset) |
| :--- | :--- | :--- |
| Cómo se activa | `/compact` en Claude Code, `compaction.buffer` en OpenCode (ej. `"20%"` o `20000`) | Guardar estado en `claude-progress.txt` + commit Git y abrir sesión nueva |
| Ventaja | Conserva el hilo mental actual sin volver a cargar contexto | Elimina por completo ruido de errores viejos e inercia errónea |
| Coste | Tras varias compactaciones se pierden matices y restricciones iniciales | La nueva sesión paga un breve arranque en frío al releer archivos |
| Cuándo elegirla | Sigues en la misma funcionalidad y el agente razona bien | Cambias de funcionalidad, llevas varios arreglos fallidos o el modelo intenta cerrar con prisa |

En el día a día hay una señal muy clara: en cuanto el agente empieza a saltarse pruebas, anuncia «terminado» sin verificar o lleva tres turnos chocando con el mismo error, deja de usar `/compact`. Haz commit del estado útil (o revierte cambios sucios), actualiza `claude-progress.txt` y abre una sesión nueva; ahorrarás mucho tiempo frente a seguir empujando una conversación contaminada.

---

## 2. División en tres roles para tareas largas: Planner / Generator / Evaluator

Una sesión única funciona muy bien para tareas independientes de una o dos horas. En aplicaciones multipágina de varios días o con exigencias visuales, en cambio, un solo agente suele tropezar en dos puntos: cierra con prisa cuando se acerca al límite de contexto y tiende a ser indulgente al evaluar su propio trabajo.

En marzo de 2026, Anthropic Labs aplicó un enfoque adversarial separando el trabajo largo en tres roles independientes:

- `Planner`: expande 1–4 frases de requerimiento en una especificación estructurada con alcance y fases, sin atar todavía los detalles de implementación.
- `Generator`: se concentra únicamente en el Sprint en curso: escribir código, compilar y pasar pruebas básicas.
- `Evaluator`: corre en un contexto nuevo y aislado, sin ver el historial del implementador; interactúa con la app real vía `@playwright/mcp` y califica el resultado.

Para alinear expectativas antes de programar, dejan por escrito un **Sprint Contract (contrato de iteración)**: al abrir cada Sprint, `Generator` propone la lista de comportamientos verificables, `Evaluator` agrega casos límite y ambos cierran los criterios de aceptación antes de tocar el código.

El flujo de estados queda así:

{% mermaid %}
stateDiagram-v2
    [*] --> Planner: Requisito de 1-4 frases
    Planner --> SprintContract: Especificación estructurada
    SprintContract --> Generator: Contrato DoD acordado
    Generator --> Evaluator: Entrega versión ejecutable
    Evaluator --> Generator: Rechazado / lista de fallos
    Evaluator --> SprintContract: Sprint aprobado / siguiente
    Evaluator --> [*]: Todos los hitos aprobados
{% endmermaid %}

En aplicaciones con mucha interfaz, Anthropic Labs evaluó 4 criterios en `Evaluator`: **Design Quality** y **Originality** llevaron el mayor peso para evitar plantillas genéricas; **Craft** y **Functionality** cazaron desalineaciones, botones muertos y errores en consola. Solo se aprueba si pasan las cuatro dimensiones; cualquier fallo regresa al `Generator` con evidencia exacta.

Esta separación no es barata: el ida y vuelta entre roles multiplica tokens y tiempo. Para bugs pequeños, scripts o fases exploratorias, quédate con una sola sesión; reserva los tres roles para requisitos claros que duren más de medio día y exijan validación real sobre la interfaz.

---

## 3. Paralelismo de tareas con Git Worktree

Si lanzas dos agentes a la vez sobre el mismo directorio para avanzar dos tareas, los conflictos aparecen enseguida: se sobrescriben cambios sin confirmar, salta `git index.lock` o compiten por el mismo puerto local.

La solución limpia consiste en dar a cada tarea su propia carpeta y rama mediante **Git Worktree**, asignando puertos distintos al levantar servidores locales (`PORT=3001`, `PORT=3002`). Así se configura en las tres herramientas más habituales.

### 1. Claude Code

Claude Code trae soporte nativo con `--worktree` (`-w`), creando árboles aislados en `.claude/worktrees/<name>/`:

```bash
# Abrir sesiones aisladas en worktrees distintos para auth y facturación
claude --worktree feature-auth
claude -w feature-billing-export
```

En scripts o lotes nocturnos usa el modo no interactivo `-p` fijando topes de turnos y presupuesto (tanto `--max-turns` como `--max-budget-usd` aplican en modo `-p/--print`):

```bash
claude -p \
  --permission-mode acceptEdits \
  --max-turns 8 \
  --max-budget-usd 2.00 \
  "Completa las pruebas unitarias del módulo auth en este worktree y valida con npm test"
```

Claude Code ofrece 6 modos de permiso (ver `claude --help`); elige según el riesgo:

| Modo de permiso | Comportamiento | Escenario recomendado |
| :--- | :--- | :--- |
| `plan` | Exploración de solo lectura y propuesta de plan sin editar archivos | Conocer un repositorio nuevo o planear refactorizaciones delicadas |
| `manual` (antes `default`) | Pide confirmación antes de editar archivos o correr comandos | Lógica crítica o primeros pasos en un repositorio |
| `acceptEdits` | Aprueba ediciones de archivos automáticamente; pide confirmación para comandos peligrosos | Desarrollo diario principal |
| `auto` | Un clasificador de seguridad evalúa y bloquea acciones de riesgo | Iteración semiautomática de riesgo bajo o medio |
| `dontAsk` | Solo permite herramientas en la lista blanca `allow`; rechaza el resto | Pipelines de CI y scripts con lista blanca estricta |
| `bypassPermissions` | Omite todas las confirmaciones de permisos | Solo en contenedores sin red o sandboxes efímeros; jamás en el host |

### 2. OpenAI Codex CLI

Codex CLI separa el «límite de sandbox» y la «política de aprobación» en dos banderas independientes, ideal para trabajar en paralelo encerrado en el worktree:

```bash
# Permitir escritura solo en el worktree actual y desactivar confirmaciones interactivas
codex --sandbox workspace-write --ask-for-approval never

# Ejecución no interactiva puntual; guarda el SESSION_ID devuelto
codex exec --sandbox workspace-write "Corrige la codificación CSV al exportar pedidos y añade tests unitarios"

# Reanudar por SESSION_ID tras interrupción o fallo de CI y volcar resumen a archivo
codex exec resume <SESSION_ID> -o /tmp/codex-export-summary.md "Añade casos límite según el último fallo de CI"
```

Conviene fijar los valores por defecto en `~/.codex/config.toml` para no olvidar banderas:

```toml
# ~/.codex/config.toml
sandbox_mode = "workspace-write"      # Opciones: read-only | workspace-write | danger-full-access
approval_policy = "on-request"        # Cadenas comunes: on-request | never; reglas finas en [approval_policy.granular]
```

### 3. Cursor

Al ejecutar múltiples agentes en paralelo con Cursor hay que cuidar dos cosas: copiar variables de entorno e instalar dependencias en cada worktree nuevo, y evitar que un Hook de seguridad deje pasar comandos si expira su tiempo límite.

Añade `.cursor/worktrees.json` en el repositorio usando `$ROOT_WORKTREE_PATH` para copiar `.env.local` e instalar paquetes:

```json
{
  "setup-worktree": [
    "cp \"$ROOT_WORKTREE_PATH/.env.local\" .env.local || true",
    "npm ci --prefer-offline"
  ]
}
```

Luego configura `.cursor/hooks.json` activando `failClosed: true` y `timeout` en `beforeShellExecution`, de modo que cualquier cuelgue o fallo del script bloquee el comando en lugar de dejarlo pasar:

```json
{
  "version": 1,
  "hooks": {
    "beforeShellExecution": [
      {
        "command": "python3 scripts/guard_shell.py",
        "timeout": 5,
        "failClosed": true
      }
    ],
    "stop": [
      {
        "command": "python3 scripts/verify_clean_state.py",
        "timeout": 15
      }
    ]
  }
}
```

---

## 4. Referencia rápida de Harness programables y open source

Cuando necesitas integrar agentes en bots de CI/CD, pausar ejecuciones varios días esperando aprobación humana o controlar al detalle las herramientas y el prompt de sistema, toca pasar a un SDK programable o runtime abierto. Comparativa de cuatro opciones habituales:

| Opción | Rol | Límites de pasos / coste | Aprobación y seguridad | Escenario ideal |
| :--- | :--- | :--- | :--- | :--- |
| **Claude Agent SDK** | Runtime programable oficial | `max_turns` + `max_budget_usd` | `allowed_tools`, `permission_mode`, `PreToolUse` (`allow`/`deny`/`ask`/`defer`) | Pipelines internos y bots de PR |
| **LangChain DeepAgents** | Harness de máquina de estados sobre LangGraph | `recursion_limit` | Pausa humana `interrupt_on` + `Command(resume=...)` + persistencia con Checkpointer | Flujos con pausas largas de aprobación y reanudación entre procesos |
| **OpenCode** | Coding Harness open source para terminal | `agents.build.steps` + `compaction.buffer` | Arreglo ordenado `permissions` en `opencode.json` + protección integrada `doom_loop` | Autoalojamiento, cambio entre modelos y configuración declarativa en equipo |
| **Pi Coding Agent** | Núcleo minimalista y extensible (`pi.dev`) | Controlado por plugins | Solo 4 herramientas base + prompt de sistema `< 1.000` tokens + extensiones en TS | Evitar prompts inflados y recortar herramientas a medida |

A continuación tienes cuatro fragmentos mínimos de referencia:

### 1. Claude Agent SDK (Python)

```python
import asyncio
from claude_agent_sdk import ClaudeAgentOptions, query

async def run_task(session_id: str | None = None) -> None:
    options = ClaudeAgentOptions(
        max_turns=15,
        max_budget_usd=1.00,
        allowed_tools=["Read", "Edit", "Bash"],
        permission_mode="acceptEdits",
        resume=session_id,
    )
    async for message in query(
        prompt="Revisa las ramas sin cobertura en src/billing/ y completa las pruebas unitarias",
        options=options,
    ):
        print(message)

asyncio.run(run_task())
```

Para un control más fino de comandos, devuelve `allow`, `deny`, `ask` o `defer` desde el Hook `PreToolUse` y deriva las acciones sensibles a tu sistema de aprobaciones.

### 2. LangChain DeepAgents (Python)

Usa `MemorySaver()` durante el desarrollo para probar pausas y reanudación, y cámbialo por `SqliteSaver` o `PostgresSaver` en producción:

```python
from deepagents import create_deep_agent
from langgraph.checkpoint.memory import MemorySaver
from langgraph.types import Command

agent = create_deep_agent(
    tools=[...],
    interrupt_on={"remove_file": True},
    checkpointer=MemorySaver(),
)

config = {
    "configurable": {"thread_id": "sprint-auth-04"},
    "recursion_limit": 50,
}

# Se detiene automáticamente y guarda checkpoint al invocar remove_file
result = agent.invoke({"messages": [("user", "Elimina los scripts obsoletos de autenticación")]}, config=config)

# Tras aprobación humana, reanuda con el mismo thread_id
final_result = agent.invoke(
    Command(resume={"decisions": [{"type": "approve"}]}),
    config=config,
)
```

### 3. OpenCode (`opencode.json`)

Siguiendo el esquema actual en `https://opencode.ai/config.json` (arreglo ordenado `permissions` + `agents`; el objeto antiguo `permission` ya figura como obsoleto):

```json
{
  "$schema": "https://opencode.ai/config.json",
  "permissions": [
    { "action": "bash", "resource": "git status *", "effect": "allow" },
    { "action": "bash", "resource": "git diff *", "effect": "allow" },
    { "action": "bash", "resource": "git commit *", "effect": "deny" },
    { "action": "read", "resource": "*.env", "effect": "deny" },
    { "action": "read", "resource": "*.env.*", "effect": "deny" },
    { "action": "doom_loop", "resource": "*", "effect": "ask" }
  ],
  "compaction": {
    "auto": true,
    "buffer": "20%"
  },
  "agents": {
    "build": {
      "steps": 15
    }
  }
}
```

> Nota: `compaction.buffer` acepta tanto porcentajes (`"20%"`) como un entero en tokens (`20000`); si todavía ejecutas una versión antigua de OpenCode, mantén la estructura previa con `permission`.

### 4. Pi Coding Agent (extensión TypeScript)

Pi Coding Agent (`pi.dev`), creado por Mario Zechner, incluye únicamente 4 herramientas integradas (`read`, `write`, `edit`, `bash`) y un prompt de sistema por debajo de `1.000` tokens; cualquier capacidad extra o bloqueo se conecta como extensión TypeScript:

```typescript
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "run_filtered_test",
    description: "Ejecuta tests unitarios por módulo y devuelve un resumen breve de fallos",
    parameters: { type: "object", properties: { target: { type: "string" } }, required: ["target"] },
    async execute(_id, params) {
      // Ejecuta el script de pruebas y devuelve solo aserciones fallidas para ahorrar contexto
      return { content: [{ type: "text", text: `Tested ${params.target}` }] };
    },
  });

  pi.on("tool_call", async (event) => {
    if (event.toolName === "bash" && /rm\s+-rf\s+\//.test(String(event.input.command))) {
      return { block: true, reason: "Prohibido ejecutar borrado recursivo peligroso" };
    }
  });
}
```

---

## 5. Runbook rápido de fallos y recuperación

Cuando una sesión se desvía, se corta o falla un Hook, no sigas apilando instrucciones encima de un estado roto. Aplica la salida correspondiente:

| Síntoma | Causa habitual | Cómo recuperarlo | Precaución clave |
| :--- | :--- | :--- | :--- |
| Archivos rotos o contexto contaminado | Varias rondas de prueba y error tapan las restricciones iniciales | Revertir cambios pequeños; si la contaminación es grave, limpiar el árbol y hacer reinicio duro | `/rewind` en Claude Code (doble `Esc`) **solo deshace ediciones de `Write`/`Edit`, no efectos secundarios de Bash**; si Bash tocó archivos o base de datos, usa `git reset`/`git checkout` o borra y recrea el worktree |
| Caída de proceso o timeout de API | Suspensión del equipo, rate limit o cortes de red | En Codex usa `codex exec resume <SESSION_ID>`; en DeepAgents usa `SqliteSaver`/`PostgresSaver` + el mismo `thread_id`; en Claude Agent SDK pasa `resume` / `resume_session_at` (`resumeSessionAt` en TS) | Corre `git status` antes de reanudar para detectar archivos escritos a medias |
| Bucle sin salida (Doom Loop) | 3 turnos seguidos editando la misma línea con el mismo error | Detén el ciclo con `LoopDetectionMiddleware` o `doom_loop` (`effect: "ask"`) en OpenCode; anota el hallazgo y reinicia en limpio | No insistas con «piénsalo mejor»; seguir en el mismo hilo empeora el bloqueo |
| Descontrol de pasos o gasto | Tarea desatendida sin tope repitiendo compilaciones completas | Mata el proceso y añade `--max-turns`, `--max-budget-usd`, `recursion_limit` o `agents.build.steps` | Todo script desatendido con `-p` o `exec` debe llevar límite de presupuesto |
| Hook de seguridad expira y deja pasar | Script bloqueado, dependencia ausente o código de salida equivocado | Configura `failClosed: true` y `timeout`, y revisa la convención de bloqueo (Claude Code exige `exit 2` con motivo en `stderr`) | Sin `failClosed: true`, algunas herramientas permiten la acción por defecto tras un timeout |

---

**Lecturas relacionadas**

- [Notas de Ingeniería Agent Harness · Índice](/es/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Optimizar Agent Harness: contexto, Evals y anti-trampas](/es/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/)
- [El motor detrás de las capacidades de Claude Code: entendiendo Agent Harness a fondo](/es/2026/03/31/ai-tools/claude-code-harness-engineering/)
