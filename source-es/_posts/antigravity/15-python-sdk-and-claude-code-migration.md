---
title: "Desarrollo avanzado con Python SDK y guía completa de migración desde Claude Code"
date: 2026-11-28 20:00:00
updated: 2026-11-28 20:00:00
tags:
  - Antigravity
  - Gemini
  - Ingeniería Práctica
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 15
description: "Desglose del Python SDK google-antigravity —gestor de contexto asíncrono, permisos con CapabilitiesConfig y streaming de thoughts/tool_calls— junto con una guía práctica completa para migrar sin fricciones desde Claude Code, Cursor, Codex y Gemini CLI hacia AGY."
cover: /img/antigravity/15-sdk-migration-cover.webp
---

En las 14 entregas anteriores cubrimos prácticamente todo lo que ofrece Google Antigravity (AGY) como herramienta CLI y plataforma para equipos. En este artículo de cierre resolvemos dos problemas muy concretos de adopción real: primero, cómo usar el Python SDK oficial cuando `agy -p` dentro de un script de shell se queda corto y necesitas incrustar el agente directamente en un servicio Python o en una suite de evaluación automatizada; segundo, si ya acumulaste un ecosistema completo de servidores MCP, Skills, Subagents y archivos de reglas en Claude Code, Cursor, Codex o Gemini CLI, cómo migrarlo todo de una sola vez con capacidad de reversión limpia y sin dejar residuos.

Ambos temas están verificados punto por punto frente a la documentación oficial de referencia `sdk.md` y el Skill integrado `migrate-agent-settings`. A continuación vamos directo a la práctica y a los puntos donde más suelen surgir errores.

<!-- more -->

## 1. ¿Cuándo usar el Python SDK en lugar de `agy -p`?

En la entrega 02 revisamos el modo no interactivo `agy -p --output-format stream-json`. Si solo quieres añadir un paso de revisión automática en GitHub Actions o transformar texto dentro de un pipeline de shell, el CLI es más que suficiente: no hace falta introducir una dependencia de Python.

Sin embargo, en cuanto entras en cualquiera de los siguientes escenarios, pasar al Python SDK `google-antigravity` resulta mucho más cómodo:

| Dimensión | `agy -p --output-format stream-json` | Python SDK `google-antigravity` |
| --- | --- | --- |
| Casos de uso típicos | Pipelines de shell, pasos puntuales de CI, scripts rápidos | Integración en servicios Python, pruebas automatizadas y frameworks de evaluación |
| Consumo de eventos | Análisis manual del flujo JSONL emitido por `stdout` | Iteración directa sobre el flujo de respuesta, `thoughts` y `tool_calls` fuertemente tipados |
| Políticas y permisos | Depende de la configuración global, del repositorio y de flags del CLI | Declaración explícita en código mediante `LocalAgentConfig` y `CapabilitiesConfig` |
| Reutilización interactiva | Invocación headless de un solo turno o continuación con `--resume` | Dos líneas con `run_interactive_loop` para levantar un asistente interactivo de terminal a medida |

En una sola frase: usa `agy -p` para orquestación externa; cuando necesites integrarte directamente con lógica de negocio en Python, aserciones de `pytest` o sistemas de registros asíncronos, utiliza el Python SDK.

![Arquitectura de ejecución del Python SDK google-antigravity y mapa de migración desde cuatro ecosistemas como Claude Code](/img/antigravity/15-sdk-migration-map.webp)

## 2. Desglose práctico del Python SDK `google-antigravity`

### 2.1 Instalación: usa siempre el wheel de PyPI y no copies el código fuente

El repositorio oficial del SDK en GitHub es `google-antigravity/antigravity-sdk-python` y el comando de instalación es directo:

```bash
pip install google-antigravity
```

{% note warning %}
**Advertencia obligatoria de instalación**: no copies archivos `.py` directamente desde el repositorio de código fuente a tu proyecto para intentar ahorrar pasos. El SDK depende de un binario de tiempo de ejecución compilado que se distribuye únicamente dentro del wheel específico de cada plataforma (*platform-specific wheel*) publicado en PyPI. Instala siempre mediante `pip install google-antigravity` para obtener el binario compatible con tu entorno.
{% endnote %}

### 2.2 Clases principales y diseño seguro de «solo lectura por defecto»

La superficie de entrada del SDK es deliberadamente sobria y gira en torno a tres clases: `Agent`, `LocalAgentConfig` y `CapabilitiesConfig`.

- `Agent(config)` es un gestor de contexto asíncrono que se inicializa y libera con `async with Agent(config) as agent:`. Se encarga automáticamente del descubrimiento del binario subyacente, el ensamblaje de herramientas, el registro de Hooks y la carga de políticas por defecto, limpiando todos los recursos al salir del bloque.
- `LocalAgentConfig(system_instructions=..., capabilities=...)` declara las instrucciones del sistema y los límites de capacidad del agente. Arranca **en modo de solo lectura por defecto** (*read-only by default*): si no pasas `capabilities`, el modelo únicamente puede leer y no puede modificar nada; solo cuando pasas explícitamente `capabilities=CapabilitiesConfig()` se habilitan herramientas de escritura y ejecución como `edit_file` o `run_command`.

Veamos primero un ejemplo mínimo con permisos de lectura y escritura para validar la inicialización y la salida en streaming:

```python
import asyncio
import sys
from google.antigravity import Agent, LocalAgentConfig, CapabilitiesConfig


async def main() -> None:
    # Solo lectura por defecto; pasa CapabilitiesConfig() explícitamente para habilitar herramientas de escritura como edit_file / run_command
    config = LocalAgentConfig(
        system_instructions="You are an expert assistant for codebase navigation.",
        capabilities=CapabilitiesConfig(),
    )

    async with Agent(config) as agent:
        # agent.chat() devuelve de inmediato el objeto de respuesta sin bloquear la corrutina actual
        response = await agent.chat("Write a short python script to list files.")

        async for token in response:
            sys.stdout.write(token)
            sys.stdout.flush()
        print()


if __name__ == "__main__":
    asyncio.run(main())
```

### 2.3 Los tres canales en streaming y un script asíncrono de auditoría en CI

El objeto `response` devuelto por `await agent.chat(...)` expone tres flujos asíncronos simultáneos, ideales para monitorización en producción y aserciones en pruebas:

1. **Flujo de tokens de respuesta**: `async for token in response:`, entrega de forma incremental el texto de la respuesta final;
2. **Flujo de razonamiento**: `async for thought in response.thoughts:`, escucha en tiempo real los deltas de razonamiento del modelo, lo que permite guardarlos aparte en registros de evaluación o mostrarlos en un panel de depuración sin contaminar el cuerpo de la respuesta;
3. **Flujo de invocaciones de herramientas fuertemente tipado**: `async for call in response.tool_calls:`, entrega eventos tipados de cada llamada a herramienta con acceso directo a `call.name` y `call.args`.

A continuación tienes un ejemplo completo listo para adaptarse como script de auditoría en CI o de evaluación automatizada. Aquí omitimos intencionalmente `capabilities` para mantener al agente en el modo de solo lectura por defecto, consumimos en paralelo la respuesta, los pensamientos y las llamadas a herramientas con `asyncio.gather`, y verificamos mediante una aserción que no se invocó ninguna herramienta de escritura:

```python
import asyncio
import json
import sys
from pathlib import Path
from google.antigravity import Agent, LocalAgentConfig


async def stream_answer(response) -> str:
    chunks: list[str] = []
    async for token in response:
        sys.stdout.write(token)
        sys.stdout.flush()
        chunks.append(token)
    print()
    return "".join(chunks)


async def collect_thoughts(response) -> list[str]:
    thoughts: list[str] = []
    async for thought in response.thoughts:
        thoughts.append(str(thought))
    return thoughts


async def audit_tool_calls(response) -> list[dict]:
    records: list[dict] = []
    async for call in response.tool_calls:
        print(f"[ToolCall] {call.name} args={call.args}", file=sys.stderr)
        records.append({"name": call.name, "args": call.args})
    return records


async def run_ci_audit() -> None:
    # Sin pasar capabilities: mantener obligatoriamente el modo de solo lectura por defecto
    config = LocalAgentConfig(
        system_instructions=(
            "Eres un asistente de auditoría de seguridad de CI. Lee únicamente la configuración del repositorio y genera una lista de riesgos; está estrictamente prohibido modificar archivos."
        ),
    )

    async with Agent(config) as agent:
        response = await agent.chat(
            "Inspecciona la configuración y los scripts de CI del repositorio actual y enumera las ubicaciones con riesgos de privilegios elevados o fuga de credenciales."
        )
        answer, thoughts, tool_calls = await asyncio.gather(
            stream_answer(response),
            collect_thoughts(response),
            audit_tool_calls(response),
        )

    # Persistir la traza de auditoría para facilitar la evaluación retrospectiva
    Path("audit-trace.json").write_text(
        json.dumps(
            {
                "answer_length": len(answer),
                "thought_chunks": len(thoughts),
                "tool_calls": tool_calls,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    # Hacer aserciones directamente sobre tool_calls fuertemente tipados en la suite de pruebas
    write_tools = {"edit_file", "write_file", "run_command"}
    violated = [c["name"] for c in tool_calls if c["name"] in write_tools]
    assert not violated, f"La auditoría de solo lectura invocó herramientas de escritura inesperadas: {violated}"


if __name__ == "__main__":
    asyncio.run(run_ci_audit())
```

### 2.4 Levantar una terminal interactiva personalizada en dos líneas

Si tu objetivo no es ejecutar procesos desatendidos por lotes, sino empaquetar para tu equipo un asistente interno de línea de comandos con instrucciones del sistema y un conjunto fijo de permisos, no necesitas escribir tu propio bucle con `input()`: reutiliza directamente la utilidad `run_interactive_loop` incluida en el SDK:

```python
import asyncio
from google.antigravity import Agent, LocalAgentConfig, CapabilitiesConfig
from google.antigravity.utils.interactive import run_interactive_loop


async def main() -> None:
    config = LocalAgentConfig(
        system_instructions="Eres el asistente de guardia para lanzamientos de este repositorio; resume el impacto antes de cualquier cambio.",
        capabilities=CapabilitiesConfig(),
    )
    async with Agent(config) as agent:
        await run_interactive_loop(agent)


if __name__ == "__main__":
    asyncio.run(main())
```

Al ejecutarlo obtienes al instante una terminal interactiva multiturno lista para usar, ahorrándote todo el mantenimiento manual de estado en tu código de negocio.

![Consumo en streaming de thoughts/tool_calls con Python SDK y referencia rápida del plugin reversible de migración](/img/antigravity/15-sdk-stream-demo.webp)

## 3. Migración sin fricciones desde Claude Code, Cursor, Codex y Gemini CLI

Muchos usuarios veteranos quieren probar AGY, pero posponen el cambio porque ya tienen pulido un conjunto completo de servidores MCP, comandos, Subagents y archivos de reglas en Claude Code o Cursor: reconfigurarlo todo a mano resulta demasiado laborioso y además existe el temor de desordenar el entorno de la herramienta original.

### 3.1 Estrategia oficial recomendada: migración reversible en 4 pasos en un solo plugin

AGY incluye el Skill integrado `migrate-agent-settings`; basta con pedirle en la conversación «ayúdame a migrar mi configuración local de Claude Code / Cursor / Codex a Antigravity» para activarlo. Su diseño es sumamente conservador y se basa en un único principio: **empaquetar todo lo migrado dentro de un solo directorio de plugin independiente** (por defecto se recomienda `~/.gemini/config/plugins/migrated-settings/`), sin tocar jamás ningún archivo de las herramientas originales.

El procedimiento sigue estrictamente cuatro fases:

1. **Discover** (inventario en solo lectura): escanea las rutas de configuración locales de los cuatro ecosistemas y las compara con los servidores MCP, Skills, plugins y reglas ya activos en `~/.gemini/config/` dentro de AGY (por ejemplo, si `~/.gemini/GEMINI.md` ya está surtiendo efecto, se omite automáticamente para evitar inyecciones duplicadas);
2. **Confirm** (confirmación del plan): agrupa el resumen por herramienta de origen mostrando cantidades y nombres, detalla qué elementos se omitirán y nunca imprime tokens ni API keys en texto plano dentro de la conversación. **Hasta que el usuario confirme explícitamente, no se escribe nada en disco**; si detecta `.mcp.json` o `.cursor/rules/` dentro del espacio de trabajo actual, también avisa de antemano que al moverlos a un plugin global pasarán a aplicarse en todos los espacios de trabajo, para que decidas si incluirlos o no;
3. **Write** (escritura en un único plugin): genera `plugin.json` (conservando únicamente los cuatro campos válidos: `name`, `displayName`, `version`, `description`), `mcp_config.json`, `skills/`, `agents/` y `rules/`;
4. **Hand back** (validación y entrega): vuelve a leer y verificar que `plugin.json` y `mcp_config.json` se puedan analizar correctamente como JSON válido, y devuelve el enlace a la página del plugin `customization://migrated-settings`.

La mayor ventaja de este enfoque es que resulta **completamente reversible**: cuando quieras hacer pruebas comparativas o revertir el cambio, solo tienes que desactivar el plugin desde su página o borrar el directorio `~/.gemini/config/plugins/migrated-settings/` para volver en un segundo a un estado limpio, manteniendo intactas tus configuraciones originales de Claude Code o Cursor.

{% mermaid %}
flowchart TD
    A["Paso 1: Inventario en solo lectura de activos previos<br/>Claude Code / Codex / Cursor / Gemini CLI"] --> B{"Paso 2: Clasificación por tipo de activo"}
    B -->|"MCP / Skills / Commands<br/>Subagents / Rules"| C["Paso 3: Escritura en un único plugin reversible<br/>~/.gemini/config/plugins/migrated-settings/"]
    B -->|"Claude plugins/<br/>Gemini extensions/"| D["Importación directa con comando nativo<br/>agy plugin import claude / gemini"]
    B -->|"Hooks / Permissions<br/>Reglas DB de Cursor / SSE antiguo"| E["Tratamiento manual bajo el nuevo contrato<br/>Reescribir reglas o puente mcp-remote"]
    C --> F["Paso 4: Validación de JSON<br/>Entrega de customization://migrated-settings"]
    F --> G{"¿Declara variables MCP?"}
    G -->|"Sí: el plugin inicia deshabilitado"| H["Completar variables en la página del plugin y habilitarlo manualmente"]
    G -->|"No: carga automática"| I["Activo directamente en la siguiente conversación"]
{% endmermaid %}

### 3.2 Tabla maestra de correspondencia de rutas en los cuatro ecosistemas

Si prefieres auditar o reorganizar los archivos por tu cuenta, la siguiente tabla resume todas las rutas que inspecciona `migrate-agent-settings`:

| Herramienta de origen | Ubicación de configuración MCP | Skills / Commands / Subagents | Rules / Archivos de instrucciones |
| --- | --- | --- | --- |
| Claude Code | `~/.claude.json` (`mcpServers` en nivel raíz); `<workspace>/.mcp.json` | `~/.claude/skills/*/SKILL.md`; `~/.claude/commands/*.md`; `~/.claude/agents/*.md` | `~/.claude/CLAUDE.md` |
| Codex | `[mcp_servers.<name>]` en `~/.codex/config.toml` | `~/.codex/skills/*/SKILL.md`; `~/.codex/prompts/*.md` | `~/.codex/AGENTS.md` |
| Cursor | `~/.cursor/mcp.json`; `<workspace>/.cursor/mcp.json` | — | `<workspace>/.cursor/rules/*.mdc` |
| Gemini CLI | `mcpServers` en `~/.gemini/settings.json` | `~/.gemini/commands/**/*.toml` | `~/.gemini/GEMINI.md` |

### 3.3 Las 5 reglas de conversión donde más suelen aparecer fallos

Tanto al revisar una migración automática como al adaptar archivos a mano, lo que realmente determina si todo funcionará a la primera son estas cinco diferencias de detalle:

#### 1. Remapeo de nombres de herramientas y campos obligatorios en Subagents de Claude Code

Al migrar `~/.claude/agents/*.md` de Claude Code hacia `agents/<name>.md` dentro del plugin, el cuerpo del documento se conserva como *system prompt*, pero el frontmatter YAML requiere cuatro ajustes obligatorios:

- **Declarar el rol de forma explícita**: añade `subagent: true` y `mainAgent: false` para evitar que se registre como agente principal;
- **Declarar explícitamente la lista de herramientas**: en AGY, omitir `tools` otorga solo un conjunto mínimo de solo lectura por defecto; por eso, si el agente original de Claude no especificaba `tools` (lo que allí significa acceso completo), durante la migración debes completarlo explícitamente con `[read_file, edit_file, write_file, run_command, manage_task, search_web]`;
- **Traducir los nombres de herramientas según equivalencia**: `Read`, `Glob` y `Grep` se mapean a `read_file`; `Edit` y `MultiEdit` a `edit_file`; `Write` a `write_file`; `Bash` a `run_command` y `manage_task`; `WebSearch` y `WebFetch` a `search_web`; cualquier permiso sin equivalente se elimina dejando constancia del cambio;
- **Limpiar campos propietarios y evitar colisiones de nombres**: elimina `model` y `color`; si el nombre choca con un agente integrado o existente (`self`, `browser`, `research`, `deepagent`, `review-agent`), añade un prefijo de origen, por ejemplo `claude-reviewer`.

#### 2. Conversión de Slash Commands / Prompts a Skills y el problema de omitir frontmatter

- `~/.claude/commands/*.md`, `~/.codex/prompts/*.md` y `~/.gemini/commands/**/*.toml` de Gemini CLI se convierten en `skills/<name>/SKILL.md`. En Gemini CLI, las rutas con subdirectorios anidados se unen con `-` para formar el nombre del Skill (por ejemplo, `git/commit.toml` pasa a `git-commit`), tomando como contenido el cuerpo del comando (o el campo `prompt` en TOML);
- Los marcadores `$ARGUMENTS`, `$1` y `{{args}}` deben reescribirse como instrucciones en lenguaje natural (por ejemplo, «aplica los pasos anteriores a la solicitud actual del usuario»);
- **Fallo muy frecuente**: Claude Code permite que un `SKILL.md` omita el frontmatter o no declare `name`, pero AGY descarta directamente esos archivos. Al migrar, cada `SKILL.md` debe incluir un frontmatter YAML completo donde `name` coincida exactamente con el nombre del directorio y `description` no esté vacío; los subdirectorios originales `scripts/` y `references/` se copian tal cual junto con el Skill.

#### 3. Disparadores y sintaxis de globs al convertir `.mdc` de Cursor en Rules de AGY

Cuando conviertes `<workspace>/.cursor/rules/*.mdc` de Cursor en archivos independientes `rules/<name>.md`, las condiciones de activación se mapean siguiendo esta prioridad:

1. `alwaysApply: true` → `trigger: always_on`;
2. `globs` no vacío → `trigger: glob`;
3. `description` no vacío → `trigger: model_decision`;
4. Ambos vacíos → `trigger: manual`.

Además conviene atender dos restricciones estrictas desde el principio: en AGY, `globs` debe ser una sola cadena separada por comas que se evalúa contra rutas absolutas y nombres de archivo, por lo que hay que aplanar las listas YAML, expandir las llaves `**/*.{ts,tsx}` en `**/*.ts, **/*.tsx` y anteponer `**/` a las rutas relativas (`src/**/*.ts` pasa a `**/src/**/*.ts`). El límite por archivo de regla es de 24 KB: si el archivo original lo supera, no lo trunques en silencio; divídelo en varias reglas activadas por ruta y aprovecha para eliminar menciones específicas de herramientas anteriores como «usa la herramienta Bash».

#### 4. El comportamiento contraintuitivo de las variables de entorno MCP y `variables`

Este es el punto que más errores genera en MCP justo después de migrar. El archivo `mcp_config.json` dentro de un plugin de AGY **no expande automáticamente las variables de entorno del sistema operativo**.

- Los únicos campos reconocidos son `command`, `args`, `env`, `cwd`, `url`, `headers`, `disabled` y `variables` (`type`, `timeout`, `trust` y `alwaysAllow` se ignoran; `httpUrl` de Gemini CLI y `url` de Codex se unifican en `url`; `http_headers` de Codex pasa a `headers`, mientras que `env_http_headers` y `bearer_token_env_var` se convierten en `${X}` dentro de `headers` acompañados de su declaración en `variables`);
- **Elimina las entradas de reenvío directo de variables de entorno**: si en el bloque `env` de un servidor stdio original tenías `"GITHUB_TOKEN": "${GITHUB_TOKEN}"`, `"GITHUB_TOKEN": "$GITHUB_TOKEN"` o la sintaxis de Cursor `"${env:GITHUB_TOKEN}"`, al pasarlo al plugin debes borrar esa línea; al eliminarla, el subproceso hereda automáticamente la variable homónima del entorno actual, mientras que dejarla sin declarar `variables` pasará la cadena literal `${GITHUB_TOKEN}`;
- **Declara explícitamente los marcadores que sí requieren interpolación**: por ejemplo, en un MCP remoto con `"Authorization": "Bearer ${API_KEY}"`, normaliza `$X`, `${env:X}` o `${X:-default}` a `${X}` (documentando el valor por defecto en la descripción) y declara el array `variables` en ese servidor (con `name`, `title` y `description`). Ten presente un detalle clave: en cuanto cualquier servidor del plugin declare `variables`, el plugin arrancará en **estado deshabilitado por defecto**, por lo que deberás rellenar los valores en la página del plugin y activarlo manualmente;
- **Expande todas las rutas a rutas absolutas de antemano**: `cwd` no admite sustitución de variables y las rutas relativas se resuelven respecto al propio directorio del plugin; por tanto, `${workspaceFolder}`, `$HOME`, `~`, las rutas relativas y `${CLAUDE_PLUGIN_ROOT}` deben expandirse a rutas absolutas reales antes de escribir la configuración. Si el nombre de un servidor entra en conflicto con otro ya existente en AGY, añade un prefijo de origen (por ejemplo, `claude-github`).

#### 5. Cuatro tipos de activos que no se migran automáticamente

No intentes forzar mediante scripts la conversión de los cuatro elementos siguientes; clasificarlos de inmediato ahorra mucho tiempo:

| Activo sin migración automática | Motivo | Cómo manejarlo correctamente |
| --- | --- | --- |
| `hooks` y `permissions` en `settings.json` de Claude Code | Los nombres de herramientas (`Bash`/`Edit`) y la sintaxis de protojson/reglas son distintos | Reescríbelos a mano siguiendo las entregas #07 (Hooks) y #14 (motor de permisos) de esta serie |
| `~/.claude/plugins/` y `~/.gemini/extensions/` | Son paquetes completos de plugins o extensiones, no configuraciones sueltas de usuario | Ejecuta directamente `agy plugin import claude` o `agy plugin import gemini` |
| Reglas personales almacenadas en la base de datos interna del cliente de Cursor | Residen en la base de datos local de la aplicación y no en archivos de configuración | Copia el contenido desde el panel de ajustes de Cursor y guárdalo en `~/.gemini/config/rules/` |
| Servidores MCP con protocolo SSE heredado (`"type": "sse"` o `/sse`) | Los MCP remotos en AGY están diseñados para Streamable HTTP | Prioriza conectar al endpoint `/mcp`; si no existe, usa un puente stdio con `npx -y mcp-remote <url>` |

## 4. Ciclo mínimo aplicable hoy mismo con las 15 entregas

Con este artículo completamos las 15 entregas de la serie. No hace falta configurar todas las capacidades de golpe; según tu perfil, empieza por el punto de mayor fricción hoy mismo:

- **Cambio diario a título personal**: ejecuta primero `migrate-agent-settings` para agrupar los MCP y Skills de tu herramienta anterior dentro del plugin reversible `migrated-settings`; luego prepara `~/.gemini/config/AGENTS.md` junto con tus atajos favoritos y `/plan`, y podrás trabajar sin interrupciones desde el primer día.
- **Estandarización de repositorios en equipo**: incorpora en la raíz del proyecto un `AGENTS.md` conciso, divide `.agents/rules/*.md` por ruta (manteniendo cada archivo por debajo de 24 KB) y bloquea archivos sensibles o comandos de alto riesgo mediante `hooks.json` y reglas `deny` de permisos; bastará un `git pull` para que aplique a todo el equipo.
- **Automatización de ingeniería y evaluación**: para pipelines sencillos, conecta primero `agy -p --output-format stream-json` en tu CI; cuando necesites incrustar el agente dentro de una suite de pruebas en Python, observar el flujo de razonamiento y hacer aserciones estrictas sobre `tool_calls`, adopta el Python SDK `google-antigravity` partiendo del modo de solo lectura por defecto y habilitando `CapabilitiesConfig` solo bajo demanda.

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Anterior: [Motor de permisos, sandbox de terminal a nivel de SO y gobernanza empresarial](/es/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/)
- Lectura recomendada: [Google Antigravity (AGY) Ingeniería en Práctica · Índice de la Serie (6 entregas)](/es/2026/11/28/antigravity/antigravity-advanced-series-index/) — Implementa aislamiento de sesiones multirrepositorio, proxy de carga diferida para MCP, Hooks de doble protocolo y respaldo entre máquinas con un solo comando.
