---
title: "¿Qué es Google Antigravity (AGY)? Arquitectura y guía"
date: 2026-11-28 16:10:00
updated: 2026-11-28 16:15:00
tags:
  - Antigravity
  - Gemini
  - Flujo de Trabajo e Introducción
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 1
description: "Google Antigravity (AGY) es el agente de programación con IA de Google: compara CLI, escritorio 2.0, IDE y SDK, directorio .agents y Claude Code."
cover: /img/antigravity/01-overview-cover.webp
---

**Google Antigravity (AGY)** es la suite de agentes de programación con IA de Google. Reúne cuatro puntos de entrada (`agy` CLI, la aplicación de escritorio Antigravity 2.0, Antigravity IDE y Python SDK) sobre una misma base de invocación de herramientas, permisos en sandbox y extensiones `.agents/`.

Al empezar con AGY, lo que suele generar más dudas al principio no es «cómo conversar con el agente», sino estas cuatro cuestiones prácticas:

1. Google ofrece cuatro productos distintos de golpe (CLI, aplicación de escritorio 2.0, IDE y Python SDK): ¿cuál conviene abrir en el día a día?
2. ¿Por qué los archivos de configuración se reparten entre `.agents/`, `~/.gemini/config/` y `~/.gemini/antigravity-cli/`?
3. Entre Rules, Skills, Hooks, MCP y Plugins hay muchos conceptos nuevos: ¿cuáles merece la pena configurar realmente el primer día?
4. Al ejecutar comandos aparecen constantemente referencias al Sandbox y a reglas de aprobación: ¿qué bloquea exactamente y qué deja pasar?

En este artículo ponemos orden en estos cuatro puntos de una vez. Sin teoría de relleno: solo la arquitectura útil, los criterios de decisión y los comandos comprobados en entorno real.

<!-- more -->

---

## 1. Cuatro puntos de entrada sobre un mismo núcleo

Una ventaja práctica de Antigravity es que sus cuatro formatos comparten el mismo núcleo de ejecución de agentes (encargado de invocar herramientas, gestionar el contexto, ejecutar el sandbox y cargar extensiones) y también la configuración. Veamos primero la arquitectura por capas:

![Vista general de la arquitectura de cuatro capas de Google Antigravity (AGY)](/img/antigravity/01-ecosystem-architecture.webp)

A la hora de elegir qué entrada abrir cada día, el reparto de responsabilidades es muy claro:

| Punto de entrada | Qué hace | Cuándo conviene usarlo |
| :--- | :--- | :--- |
| **`agy` CLI** | Herramienta principal de línea de comandos en terminal, con TUI interactiva y modo no interactivo `-p` | **Desarrollo diario, trabajo por SSH en servidores y scripts de CI**. Es la opción más rápida de arrancar y el eje principal de esta serie |
| **Antigravity 2.0** | Aplicación de escritorio independiente basada en Electron, con cambio rápido entre proyectos, tareas programadas y panel lateral auxiliar | **Cuando supervisas varios repositorios a la vez** o necesitas inspeccionar Subagents en segundo plano, Artifacts y listas de terminales |
| **Antigravity IDE** | Editor AI-First derivado de VS Code | Si prefieres escribir código acompañado de **autocompletado con Tab** (incluida predicción de diffs multilínea) y **edición localizada con `Cmd+I`** |
| **Python SDK** | `pip install google-antigravity`, para lanzar agentes asíncronos desde código | Revisiones de código por lotes, evaluaciones automatizadas o casos en los que necesitas interceptar `thoughts` y `tool_calls` de forma programática |

**Mi recomendación**: el primer día no instales ni intentes dominar los cuatro a la vez. Si trabajas habitualmente en terminal junto con Vim o VS Code, instala `agy` CLI y empieza directamente por ahí; cuando necesites gestionar varios proyectos en paralelo, añade Antigravity 2.0: tanto `.agents/` en el repositorio como `~/.gemini/config/` a nivel global se comparten automáticamente sin duplicar configuración.

---

## 2. Cómo evitar desvíos: primero `/plan`, después el código

El fallo más habitual al programar con un agente en terminal es lanzarle un requisito amplio y dejar que modifique una docena de archivos sin preguntar, para descubrir al final que el enfoque era erróneo desde el primer paso y acabar haciendo `git reset` para empezar de cero.

Antigravity divide las tareas complejas en cuatro fases —**Exploración → Planificación → Ejecución → Verificación**— apoyándose en el modo integrado `/plan` y en **Artifacts** (documentos intermedios como el plan `implementation_plan.md` y el registro de verificación `walkthrough.md`):

{% mermaid %}
flowchart TD
    U["1. Planteas el requisito"] --> E["2. Exploración: lee código y configuración sin editar archivos"]
    E --> P["3. Planificación con /plan: genera el documento Implementation Plan"]
    P --> R{"4. Revisión humana del plan"}
    R -- "Dirección incorrecta / añadir restricciones" --> P
    R -- "Plan aprobado" --> X["5. Ejecución: edita código + ejecuta comandos en el sandbox"]
    X --> V{"6. Verificación local: pruebas unitarias / build / revisión de interfaz"}
    V -- "Hay errores, seguir corrigiendo" --> X
    V -- "Verificación aprobada" --> W["7. Genera el resumen Walkthrough"]
{% endmermaid %}

En la práctica, hay dos hábitos mucho más efectivos que redactar prompts interminables:

1. **Si el cambio toca más de 3 archivos, usa primero `/plan`**: haz que el agente detalle qué archivos piensa modificar, cómo lo hará y cómo lo verificará. Corregir una línea en un plan cuesta diez veces menos que revertir un bloque grande de código.
2. **Indica explícitamente «qué comando valida el resultado»**: por ejemplo, «al terminar ejecuta `pytest tests/api/`» o «ejecuta `yarn build` y verifica que no haya errores». En cuanto cuenta con un comando ejecutable en local, el propio agente cierra el ciclo corrigiendo casi todos los fallos de sintaxis y regresiones menores.

---

## 3. ¿Cómo se organizan los directorios de personalización? ¿Qué configurar el primer día?

Al leer la documentación de Antigravity por primera vez, lo que más suele confundir es dónde va cada archivo. Memorizar estas tres rutas evita prácticamente cualquier confusión posterior:

- **Nivel de proyecto (versionado en Git y compartido por el equipo)**: `AGENTS.md` / `GEMINI.md` y el directorio `.agents/` dentro del repositorio (también compatible con `.agent/`, `_agents/` y `_agent/`). El agente recorre los directorios desde la ruta de trabajo actual hacia arriba hasta la raíz de Git, fusionando y deduplicando automáticamente las reglas encontradas por el camino.
- **Nivel global en la máquina (compartido por todos tus proyectos)**: `~/.gemini/config/` (donde viven Rules, Skills, Hooks, MCP y Plugins globales).
- **Ajustes propios del CLI**: `~/.gemini/antigravity-cli/settings.json` (modelo predeterminado, permisos, comportamiento de terminal, etc.).

Si existen configuraciones con el mismo nombre, la prioridad sigue estrictamente este orden: **directorio actual del proyecto > declaración explícita en `skills.json`/`plugins.json` del proyecto > configuración global `~/.gemini/config/` > valores predeterminados integrados**.

### Seis mecanismos de extensión: no los configures todos a la vez

| Mecanismo | Ubicación / archivo | Cuándo se carga | Uso práctico |
| :--- | :--- | :--- | :--- |
| **Rules** | `AGENTS.md` / `GEMINI.md` | Descubrimiento automático; límite de `24 KB` por archivo y presupuesto compartido de `20,000 tokens` (si se supera, se degrada a punteros de ruta cargados bajo demanda) | Documentar estructura del repositorio, estilo de código, idioma de trabajo y líneas rojas |
| **Skills** | `.agents/skills/<name>/SKILL.md` | **Carga bajo demanda** (en reposo solo expone el nombre y una descripción breve; lee el documento completo y `scripts/` solo cuando coincide el escenario) | Encapsular procedimientos repetitivos (SOP), como listas de despliegue, pruebas unitarias o creación de PR |
| **Hooks** | `.agents/hooks.json` | Ejecutados por código de forma determinista en 6 puntos del ciclo de vida (`SessionStart` / `PreToolUse` / `PostToolUse` / `PreInvocation` / `PostInvocation` / `Stop`) | Bloquear comandos peligrosos, ejecutar linters tras editar código o reescribir parámetros de herramientas (`overwrite`) |
| **MCP** | `mcp_config.json` | Se conectan al iniciar la sesión; admiten **Stdio** local y **Streamable HTTP** remoto | Conectar bases de datos, Jira, Chrome DevTools o APIs internas |
| **Plugins** | `.agents/plugins/<name>/plugin.json` | Se cargan como un paquete completo al habilitar el plugin | Empaquetar los cuatro mecanismos anteriores para distribuirlos entre proyectos y equipos |
| **Multi-agente** | Subagents / `/swarm` / `run_workflow` | Invocación manual o automática ante tareas de investigación o descomposición compleja | Aislar contextos y editar varios módulos en paralelo, con modos de espacio de trabajo `inherit`/`branch`/`share` |

Cuando dudes dónde encaja un requisito concreto, recorre este diagrama de decisión:

{% mermaid %}
flowchart LR
    Q0["Personalización"] --> Q1{"¿Bloqueo estricto?"}
    Q1 -- "Sí" --> A_HOOK["Hooks<br/>hooks.json"]
    Q1 -- "No" --> Q2{"¿Siempre activa?"}
    Q2 -- "Sí" --> A_RULE["Rules<br/>AGENTS.md"]
    Q2 -- "No" --> Q3{"¿Flujo / herramienta externa?"}
    Q3 -- "Flujo SOP" --> A_SKILL["Skills<br/>SKILL.md"]
    Q3 -- "Servicio externo" --> A_MCP["MCP<br/>mcp_config.json"]
    Q3 -- "Aislamiento paralelo" --> A_MULTI["Subagents / Swarm"]
    Q3 -- "Tarea puntual" --> A_BASE["Chat directo + /plan"]

    A_HOOK -.->|"Paquete equipo"| A_PLUGIN["Plugin"]
    A_RULE -.-> A_PLUGIN
    A_SKILL -.-> A_PLUGIN
    A_MCP -.-> A_PLUGIN
{% endmermaid %}

**Criterio práctico para empezar**: durante la primera semana te basta con **Rules (un `AGENTS.md` breve y claro)**; cuando te veas repitiendo el mismo procedimiento más de tres veces, extráelo a un **Skill**; y reserva los **Hooks** para reglas que el modelo tienda a olvidar o restricciones estrictas como impedir borrados destructivos o envíos no autorizados. No hace falta abordar Plugins ni orquestación multi-agente el primer día.

---

## 4. Sandbox y permisos: cómo evitar daños sin confirmar cada comando

Al dejar que un agente ejecute comandos de Shell surgen dos extremos igual de incómodos:
- Abrir todos los permisos y arriesgarse a un `rm -rf` accidental o a que toque archivos fuera del proyecto;
- Pedir confirmación en cada comando y tener que pulsar Enter por cada `ls` o `git status`, volviendo el flujo insoportable.

Antigravity resuelve esto en tres capas: primero pasa por el Hook `PreToolUse` (si existe), después por el motor de reglas de permisos (con precedencia estricta **`Deny > Ask > Allow`**) y por último ejecuta el comando dentro del **Terminal Sandbox** nativo del sistema operativo (Kernel Namespaces en Linux y Seatbelt `sandbox-exec` en macOS). Dentro del sandbox el comando solo puede acceder al espacio de trabajo actual y a cachés temporales, y además carece de red por defecto. Así, los comandos seguros se ejecutan automáticamente sin interrumpirte, y solo aparece una confirmación cuando algo necesita salir del sandbox (instalar dependencias con red, hacer push por SSH o tocar archivos externos al proyecto).

La cadena completa desde que el modelo solicita un comando hasta su ejecución es la siguiente:

{% mermaid %}
sequenceDiagram
    participant M as Gemini Agent
    participant H as PreToolUse Hook
    participant P as Motor de permisos<br/>(Deny > Ask > Allow)
    participant S as Terminal Sandbox<br/>(Namespace / Seatbelt)
    participant U as Tú

    M->>H: Solicita ejecutar run_command
    alt El Hook devuelve deny
        H-->>M: Bloquea de inmediato e indica el motivo
    else El Hook permite o reescribe parámetros con overwrite
        H->>P: Evalúa el comando, las rutas y la política de red
        alt Coincide con Deny
            P-->>M: Rechaza la ejecución
        else Coincide con Allow o ejecución automática en el sandbox
            P->>S: Ejecuta el comando dentro del sandbox aislado
            S-->>M: Devuelve la salida y el código de salida
        else Coincide con Ask o requiere permisos fuera del sandbox
            P->>U: Muestra confirmación (permite Always Allow por prefijo)
            U-->>P: Aprobar / Rechazar
            P-->>M: Ejecuta o devuelve rechazo
        end
    end
{% endmermaid %}

Existen cuatro perfiles predefinidos: **Default** (recomendado por defecto: ejecución automática dentro del sandbox y confirmación al salir de él), **Auto** (permite automáticamente comandos reversibles comunes incluso fuera del sandbox), **Request Review** (desactiva el sandbox y pide confirmación comando por comando) y **Turbo** (permite todo). Lo más cómodo es dejar Default a nivel global y sobrescribirlo puntualmente solo en repositorios de confianza.

---

## 5. Prueba real de `agy` CLI: los comandos que usarás a diario

A continuación se muestra la salida completa de `agy --version` y `agy --help` verificada localmente en Linux con `agy v1.5.18`:

![Salida real en terminal local de agy v1.5.18](/img/antigravity/01-agy-cli-help.webp)

Aunque hay bastantes flags disponibles, los comandos que de verdad se repiten a diario se agrupan en estos cuatro bloques:

### 1. Inicio diario y reanudación de sesiones

```bash
# Iniciar en el directorio raíz del proyecto
agy

# Continuar la última conversación (abreviatura de --continue)
agy -c

# Reanudar una conversación anterior por ID de sesión
agy -r <conversation-id>

# Iniciar directamente en modo de planificación con mayor nivel de razonamiento
agy --mode plan --effort high

# Montar también repositorios relacionados en el contexto (se pueden indicar varios)
agy --add-dir ../shared-proto
```

### 2. Scripts y ejecución en CI (modo no interactivo)

```bash
# Ejecutar una sola vez y devolver el resultado directamente sin entrar en la interfaz interactiva
agy -p "Revisa los cambios de la rama actual respecto a main y enumera los posibles riesgos de regresión"

# Forzar salida según JSON Schema para facilitar el parseo posterior con jq o scripts
agy -p "Revisa los riesgos de dependencias en package.json" \
  --output-format json \
  --json-schema ./audit-schema.json
```

### 3. Atajos y comandos slash más útiles dentro de la TUI

- `@`: autocompleta rutas de archivos, directorios, conversaciones anteriores, reglas o herramientas MCP. Escribir `@src/router.ts` ahorra tokens y es mucho más preciso que copiar y pegar.
- `!`: anteponer `!` ejecuta un comando local directamente (por ejemplo, `!git status`) sin cambiar de ventana.
- `/plan`: redacta primero el documento de plan y espera tu aprobación antes de modificar código.
- `/diff`: muestra directamente en la terminal el diff de los cambios actuales.
- `/compact`: comprime manualmente el contexto cuando una conversación se alarga demasiado.
- `/rewind` / `/fork`: retrocede si el hilo se desvía, o bifurca una nueva sesión desde el punto actual para probar otra alternativa.

### 4. Subcomandos para gestionar extensiones

```bash
agy mcp list        # Ver los servidores MCP conectados actualmente
agy plugin list     # Ver los plugins instalados y su estado de activación
agy models          # Ver los modelos disponibles
agy agents          # Ver la lista de agentes personalizados
```

---

## 6. Si ya usaste Claude Code, consulta esta tabla comparativa

Si vienes de Claude Code, prácticamente todos los conceptos tienen un equivalente directo, así que no tendrás que empezar de cero:

| Elemento | Claude Code | Antigravity (AGY) | Diferencia práctica en el uso diario |
| :--- | :--- | :--- | :--- |
| Reglas de proyecto | `CLAUDE.md` | `AGENTS.md` / `GEMINI.md` | AGY fusiona hacia arriba desde el directorio actual y reserva un presupuesto propio de 20k tokens para reglas |
| Directorio de personalización | `.claude/` | `.agents/` (compatible con `.agent/`) | Centraliza Rules, Skills, Hooks y Plugins en un mismo lugar |
| Configuración global | `~/.claude/` | `~/.gemini/config/` (extensiones)<br/>`~/.gemini/antigravity-cli/` (CLI) | El directorio de extensiones se comparte entre CLI, 2.0 e IDE |
| Skills | `.claude/skills/*/SKILL.md` | `.agents/skills/*/SKILL.md` | Sintaxis prácticamente idéntica, ambos con carga progresiva bajo demanda |
| Hooks | Configurados en `.claude/settings.json` | `.agents/hooks.json` | AGY añade `PreInvocation` / `PostInvocation` y reescritura de parámetros con `overwrite` |
| Configuración MCP | `.mcp.json` / `settings.json` | `~/.gemini/config/mcp_config.json` o dentro de plugins | Soporta Stdio y Streamable HTTP (no admite el antiguo SSE independiente) |
| Compatibilidad de plugins | `.claude-plugin/plugin.json` | `plugins/<name>/plugin.json` | **`agy plugin import` (migración local) e `install` (marketplace/repositorio) permiten importar extensiones de Claude Code** |
| Multi-agente | Subagents / Teams | Subagents + `/swarm` + `run_workflow` | Soporte nativo para espacios de trabajo `inherit`/`branch`/`share` y scripts de orquestación en Python |

Dos problemas muy frecuentes al migrar que conviene tener presentes desde el principio:
1. Todos los nombres de clave JSON de entrada y salida de los Hooks de AGY usan **camelCase** (por ejemplo, `conversationId`, `transcriptPath`, `toolCall`), así que no intentes leerlos en `snake_case`.
2. En los plugins nativos de Antigravity, `hooks.json` debe ubicarse directamente en la raíz del plugin (`<plugin>/hooks.json`); si lo colocas en un subdirectorio `hooks/`, el runtime no lo detectará.

### Las 3 preguntas más frecuentes al empezar

- **¿Qué es exactamente Google Antigravity (AGY)?** Es la suite oficial de agentes de programación con IA de Google. Unifica el CLI de terminal, la aplicación de escritorio 2.0, un IDE AI-First y el Python SDK bajo un mismo sistema de reglas y extensiones en `.agents/` y `~/.gemini/config/`, con ejecución en sandbox, MCP, Hooks y orquestación multi-agente.
- **¿Cuál de los cuatro puntos de entrada conviene instalar el primer día?** Para programar a diario, conectarte por SSH o ejecutar scripts basta con instalar `agy` CLI; cuando necesites gestionar varios repositorios y tareas en segundo plano a la vez, abre Antigravity 2.0 de escritorio. Ambos comparten toda la configuración sin duplicar trabajo.
- **Si migro desde Claude Code, ¿tengo que reescribir toda la configuración?** No. Los conceptos de Rules, Skills y Hooks tienen equivalencia directa, y `agy plugin import` permite importar directamente plugins y extensiones existentes de Claude Code.

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Siguiente artículo: [Flujo diario con agy CLI y comandos de alta frecuencia](/es/2026/11/28/antigravity/02-agy-cli-daily-workflow/)
