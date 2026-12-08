---
title: "FAQ práctica de Google Antigravity (AGY): instalación y acceso, /fork de sesiones, extensión de navegador y guía rápida contra errores comunes"
date: 2026-12-07 19:30:00
updated: 2026-12-07 19:30:00
tags:
  - Antigravity
  - Gemini
  - Flujo de Trabajo e Introducción
categories:
  - Guía Práctica de Antigravity
description: "Guía rápida de referencia con los 6 problemas prácticos más frecuentes en Google Antigravity (AGY): qué es AGY e instalación inicial, diferencia entre /fork y /rewind, cómo elegir entre la extensión de navegador de Antigravity IDE y /browser, integración con editores, cuándo pasar al Python SDK y equivalencias con Claude Code."
cover: /img/antigravity/faq-troubleshooting-cover.webp
---

Al pasar de «probar por curiosidad» **Google Antigravity (AGY)** a usarlo como herramienta principal para programar a diario, al repasar en qué nos atascamos con más frecuencia tanto yo como los ingenieros de mi entorno —y qué es lo que más acaba buscándose en Internet—, casi todo se concentra en seis puntos:

1. **¿Qué es exactamente AGY?** Entre CLI, aplicación de escritorio 2.0, IDE y Python SDK, ¿cuál conviene instalar primero?
2. **Tras instalar e iniciar sesión por primera vez**, ¿cómo confirmar que el entorno de la CLI está bien configurado y dónde se guardan el historial de sesiones y los permisos?
3. **¿Cómo se usa `/fork` (Fork Chat)?** ¿En qué se diferencia de `/rewind`, `/compact` y el parámetro `fork` dentro de `/swarm`?
4. **¿Cómo elegir entre extensiones de IDE y automatización de navegador?** ¿Para qué sirve cada pieza entre las funciones integradas de Antigravity IDE, el complemento de editor `agy acp`, `/browser` y Chrome DevTools MCP?
5. **¿Cuándo conviene pasar al Python SDK** en lugar de seguir encadenando scripts de shell con `agy -p`?
6. **Si ya utilizas Claude Code en el día a día**, ¿en qué se diferencia realmente de Antigravity y cómo migrar la configuración sin fricción?

Sin teoría de relleno, esta guía rápida sigue una estructura directa de **«pregunta → respuesta en una frase → comandos listos para copiar / tabla de referencia»**. Debajo de cada tema encontrarás el enlace al artículo en profundidad correspondiente de esta serie para consultar al instante y ampliar cuando lo necesites.

<!-- more -->

---

## 1. ¿Qué es Google Antigravity (AGY) y qué punto de entrada instalar primero?

**Respuesta en una frase**: Google Antigravity es la plataforma de ingeniería de desarrollo AI-first de Google, y `agy` es su punto de entrada por línea de comandos; el mismo núcleo de agente y la misma configuración de Rules, Skills, Hooks y MCP funcionan de forma compartida en cuatro superficies: **CLI, aplicación de escritorio 2.0, IDE y Python SDK**.

Si el primer día no sabes por dónde empezar, elige un único punto de entrada según tu entorno habitual de trabajo; no hace falta abrir los cuatro a la vez:

| Punto de entrada | Enfoque principal | Para quién / qué escenario encaja mejor | Lectura en profundidad |
| :--- | :--- | :--- | :--- |
| **`agy` CLI** | TUI interactiva ligera en terminal + modo script headless `-p` | Ingenieros habituados a terminal/tmux que priorizan velocidad de respuesta e integración con CI o scripts de shell | [Instalación de agy CLI y flujo de trabajo diario](/es/2026/11/28/antigravity/02-agy-cli-daily-workflow/) |
| **Antigravity 2.0 Desktop** | Aplicación Electron independiente con sesiones en paralelo, tareas programadas y paneles auxiliares | Supervisar varios agentes a la vez, aprobar acciones desde el móvil con Remote Control y gestionar tareas periódicas | [Antigravity 2.0 de escritorio y control remoto](/es/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) |
| **Antigravity IDE** | Editor AI-first independiente basado en VS Code | Autocompletado multilínea con Tab, edición en línea con `Cmd+I`/`Ctrl+I` y agente integrado en barra lateral | [Antigravity IDE y automatización de navegador](/es/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) |
| **Python SDK** | Interfaz de programación asíncrona `google-antigravity` | Incrustar agentes en servicios backend, pipelines de evaluación automática u orquestadores propios | [Python SDK y guía de migración desde Claude Code](/es/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) |

Si quieres revisar primero la estructura completa de directorios y el mecanismo de sandbox, empieza por [Primeros pasos con Google Antigravity (AGY): cuatro puntos de entrada, estructura de directorios y mecanismos clave](/es/2026/11/28/antigravity/01-antigravity-overview-and-architecture/).

---

## 2. Guía rápida de instalación, primer acceso y diagnóstico de `agy`

**Respuesta en una frase**: Después de instalar `agy`, ejecuta primero `agy install` para alinear las variables de entorno, comprueba autenticación y cuota con `agy models` / `agy usage`, y verifica por último que `~/.gemini/antigravity-cli/settings.json` esté surtiendo efecto.

Recién instalada la CLI, el tropiezo más habitual no es «que no se instale», sino no encontrar dónde comprobar el estado de autenticación, la lista de modelos o el historial de sesiones. Con esta batería de comandos verificados puedes completar un chequeo integral en 30 segundos:

```bash
# 1. Inicializar o reparar variables de entorno e integración con la shell
agy install

# 2. Comprobar la versión actual, parámetros disponibles y subcomandos
agy --help

# 3. Confirmar que el inicio de sesión es válido y consultar modelos y cuota disponibles
agy models
agy usage

# 4. Revisar el estado de los servidores MCP y plugins instalados
agy mcp list
agy plugin list

# 5. Listar o limpiar el historial local de sesiones (admite list / compact / clean)
agy conversations list
```

{% note info %}
**¿Dónde están los archivos de configuración? Basta con recordar dos directorios**:
- **Configuración global**: `~/.gemini/antigravity-cli/settings.json` (comportamiento predeterminado de la CLI, modelo y modo de aprobación) y `~/.gemini/config/` (`AGENTS.md`, Skills, MCP y Plugins compartidos entre proyectos);
- **Configuración por proyecto**: `<raíz-del-repo>/.agents/` (Rules, Skills y Hooks aplicables solo al repositorio actual, ideales para subir a Git y compartir con todo el equipo).
{% endnote %}

Si en tu flujo diario prefieres no cambiar manualmente el modo o la profundidad de razonamiento cada vez que abres una sesión, fija los parámetros directamente en el comando de arranque:

```bash
# Iniciar en modo plan + alta profundidad de razonamiento con sandbox de terminal activo
agy --mode plan --effort high --sandbox

# Retomar la conversación más reciente en el directorio actual (-c equivale a --continue)
agy -c

# Reanudar una conversación concreta por ID (-r equivale a --conversation / --resume)
agy -r <conversation-id>
```

---

## 3. Cómo usar `/fork` (Fork Chat) y dónde trazar el límite frente a `/rewind` y `/compact`

**Respuesta en una frase**: Usa **`/fork`** cuando quieras conservar íntegro el contexto actual mientras pruebas de forma segura un «plan B»; usa **`/rewind`** si los últimos turnos se desviaron y solo quieres retroceder para repetirlos; y usa **`/compact`** cuando el contexto esté a punto de llenarse pero la dirección siga siendo la correcta.

Quien busca `antigravity fork chat` suele encontrarse ante el mismo problema: tras 20 turnos con el agente en los que ya le has pasado el contexto de arquitectura, los registros de error y todas las restricciones, aparecen dos caminos técnicos mutuamente excluyentes. Probar directamente el segundo arriesga ensuciar un hilo limpio, pero abrir una sesión en blanco obliga a volver a cargar esos 20 turnos de contexto.

Precisamente para eso existe `/fork` (alias `/branch`), que en Antigravity tiene **dos niveles de uso**:

1. **`/fork` dentro de una sola sesión (TUI / escritorio)**: clona desde el turno actual una conversación independiente en una nueva rama, heredando todo el historial y los archivos ya leídos. Puedes experimentar sin miedo una refactorización alternativa (plan B) y, si resulta peor que el plan A, volver con `/resume` a la conversación original totalmente intacta y sin contaminación.
2. **`fork:"<member>"` dentro del modo multiagente `/swarm`**: en colaboración `/swarm`, los workers recién añadidos arrancan en frío por defecto y no ven la investigación previa del coordinador. Si pasas `fork:"coordinator"` o `fork:"<nombre-de-miembro>"` en `add`, el nuevo worker hereda el contexto caliente de ese miembro y sigue avanzando en paralelo, ahorrando tokens y tiempo de lectura repetida del repositorio.

Este diagrama resume de un vistazo la frontera entre los tres comandos de control de sesión más usados:

{% mermaid %}
flowchart TD
    A["Bifurcación en una sesión larga"] --> B{"¿La dirección actual es correcta?"}
    B -- "Sí, solo se está llenando el contexto" --> C["/compact conservando restricciones clave<br/>Comprime el historial y libera presupuesto de tokens"]
    B -- "Los últimos turnos se desviaron y quiero deshacer" --> D["/rewind (/undo)<br/>Retrocede a un punto de control anterior"]
    B -- "Quiero mantener la línea principal y probar un plan B" --> E["/fork (/branch)<br/>Clona una rama independiente para experimentar"]
    E --> F{"¿Qué tal funcionó el plan B?"}
    F -- "Es mejor" --> G["Continuar en la rama e integrar el código"]
    F -- "No convence" --> H["/resume para volver a la línea principal sin contaminación"]
{% endmermaid %}

| Comando | Alias | ¿Modifica la sesión original? | Cuándo conviene usarlo |
| :--- | :--- | :--- | :--- |
| `/fork` | `/branch` | **No** (crea una rama nueva) | Comparar dos opciones de refactorización o SQL/arquitectura, o abrir una nueva línea aprovechando el contexto caliente de investigación |
| `/rewind` | `/undo` | Sí (retrocede la línea temporal actual) | El agente malinterpretó el objetivo y generó dos turnos de cambios inútiles; vuelves al punto anterior a la desviación |
| `/compact [foco a conservar]` | — | Sí (colapsa turnos antiguos) | `/context` indica que la ventana está cerca del límite y quieres resumir lo antiguo manteniendo las restricciones clave |
| `/resume` | `/switch` | No (cambia de sesión) | Alternar entre la línea principal y las ramas creadas con `/fork` |

{% note warning %}
**Un detalle fácil de pasar por alto**: `/fork` clona el **contexto de la conversación (mensajes históricos y estado de comprensión)**, ¡no los archivos del árbol de trabajo de Git! Si ya modificaste archivos en disco dentro de la rama A y quieres volver a la sesión original para probar el plan B, combínalo con `git stash` o `git worktree`, o bien asigna `workspace:"share"` / `workspace:"branch"` a los workers que editan código en paralelo en `/swarm` para aislar sus copias de trabajo.
{% endnote %}

Para profundizar en `/swarm`, Subagents y orquestación multisesión, consulta [Colaboración multiagente: Subagents, /swarm y scripts de Workflow](/es/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/).

---

## 4. Cómo elegir entre extensiones de IDE y automatización de navegador (Browser Extension / `/browser` / Chrome DevTools MCP)

**Respuesta en una frase**: En el ecosistema Antigravity, las «extensiones» se dividen en dos categorías: en el **lado del editor**, usa Antigravity IDE o conecta VS Code / JetBrains / Zed mediante `agy acp`; en el **lado del navegador**, usa el comando integrado `/browser` + Browser Allowlist para consultas rápidas, y **Chrome DevTools MCP** para validación repetible con aserciones, capturas y Lighthouse.

Esta es una de las áreas que más confusión genera en las búsquedas (por ejemplo `antigravity ide browser`, `antigravity browser extension` o `how to use extensions in antigravity`). Separando ambas líneas todo queda claro de inmediato:

### 1. Cómo conectar extensiones de editor (sin dejar VS Code / JetBrains / Zed)

- **Usar Antigravity IDE directamente**: incluye de serie autocompletado con Tab, instrucciones en línea con `Cmd+I` / `Ctrl+I` y agente en barra lateral, leyendo automáticamente la configuración `.agents/` del proyecto.
- **Conservar tu editor actual**: conecta el mismo motor de Antigravity a VS Code, JetBrains, Zed u otros editores compatibles mediante **`agy acp`** (protocolo estándar stdio de Agent Client Protocol). Así reutilizas directamente tu `~/.gemini/config/AGENTS.md`, tus Skills y tus servidores MCP sin reconfigurar cada editor por separado.

### 2. Cómo elegir entre automatización y extensiones de navegador

| Opción | Para qué encaja mejor | Límites de aislamiento y seguridad |
| :--- | :--- | :--- |
| **Comando integrado `/browser`** | Abrir documentación puntualmente, revisar una página local o inspeccionar un error rápido | Combínalo con **Browser Allowlist** en los ajustes de Antigravity 2.0 para restringir los dominios permitidos |
| **Chrome DevTools MCP** | Validación frontend repetible: aserciones DOM (`evaluate_script`), errores de consola, respuestas HTTP 4xx/5xx, Lighthouse y Performance Trace | Si necesitas un entorno limpio sin sesión iniciada, pasa el parámetro `isolatedContext` a `new_page` |
| **Extensión de grupo de pestañas por sesión (`browser-tab-group`)** | Evitar que las pestañas de depuración abiertas por el agente se mezclen con tu navegación diaria en Chrome | Una extensión local ligera agrupa automáticamente las pestañas según el título de la sesión para cerrarlas en bloque al terminar |

Si sueles manejar varios agentes `agy` controlando el navegador en paralelo o te has topado con falsos positivos por imágenes con carga diferida y colisiones entre pestañas, revisa estos dos análisis prácticos:
- [Antigravity IDE, extensión de navegador y plugins para editores principales](/es/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
- [Controlar Chrome en paralelo desde múltiples sesiones sin conflictos: aislamiento de pestañas y exclusión mutua de entrada de escritorio](/es/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)

---

## 5. ¿Script headless `agy -p` o Python SDK? Cómo elegir sin rehacer trabajo

**Respuesta en una frase**: Para pipelines de CI, revisiones de código en un solo paso o puertas de verificación en Git Hooks, prioriza **`agy -p --output-format json`** (cero dependencias, listo en 5 minutos); recurre al Python SDK `google-antigravity` solo cuando necesites **gestionar sesiones de larga duración dentro de un servicio backend en Python, consumir eventos en streaming paso a paso o exponer herramientas personalizadas en memoria**.

Esta es una plantilla sólida de `agy -p` para CI o tareas programadas (combinando `--output-format json` y `--print-timeout` para evitar procesos colgados indefinidamente):

```bash
# Ejecución headless única: salida JSON obligatoria + límite de 120 s + comandos slash desactivados
agy -p "Revisa git diff en busca de posibles riesgos de puntero nulo y devuelve la lista de riesgos" \
  --output-format json \
  --print-timeout 120s \
  --disable-slash-commands
```

¿Cuándo merece la pena pasar al Python SDK? Da el salto únicamente si cumples al menos uno de estos requisitos:
1. Necesitas incrustar el agente dentro de un servicio FastAPI o un planificador de tareas y reutilizar el contexto de sesión en lugar de arrancar un proceso en frío cada vez;
2. Necesitas controlar desde código los límites de permisos con `CapabilitiesConfig` y procesar en tiempo real los flujos de `thoughts` y `tool_calls`;
3. Necesitas exponer directamente como herramientas del agente objetos en memoria o pools de conexiones a base de datos del propio proceso Python, sin mantener un servidor MCP independiente.

Tienes el código completo del ciclo de vida asíncrono y los detalles de migración en [Desarrollo con el Python SDK y guía de migración desde Claude Code](/es/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/).

---

## 6. Si ya usas Claude Code, ¿cuál es la equivalencia con Google Antigravity (AGY)?

**Respuesta en una frase**: Ambas herramientas comparten la misma filosofía de ingeniería (Rules + Skills + Hooks + MCP + Subagents), por lo que no hace falta descartar una ni empezar desde cero; con esta tabla de equivalencias puedes trabajar con ambas o migrar sin sobresaltos en 10 minutos.

| Dimensión | Claude Code | Google Antigravity (AGY) | Clave para migrar o convivir |
| :--- | :--- | :--- | :--- |
| **Instrucciones por proyecto** | `CLAUDE.md` | `AGENTS.md` / `GEMINI.md` / `.agents/rules/` | Extrae las convenciones comunes de arquitectura a `AGENTS.md` para que ambas herramientas las lean directamente |
| **Paquetes de capacidades con carga progresiva** | `.claude/skills/` | `.agents/skills/` y `~/.gemini/config/skills/` | La estructura de `SKILL.md` es casi idéntica; solo hay que verificar diferencias en los nombres de herramientas |
| **Hooks de ciclo de vida** | `.claude/settings.json` (`hooks`) | `hooks.json` (admite intercepción y sobrescritura de eventos) | Consulta [Aislamiento de proyectos con Hooks de doble protocolo y MCP de solo lectura](/es/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) |
| **Procesamiento por lotes headless** | `claude -p --output-format json` | `agy -p --output-format json` | Ambos admiten `stream-json` y salida estructurada con `--json-schema` |
| **Orquestación multiagente** | Subagents / Agent Teams | Subagents + `/swarm` + `run_workflow` (orquestación en Python) | Para despliegues masivos en abanico (fan-out), orquestar por código con `run_workflow` resulta más estable |
| **Tareas programadas y control remoto** | Scheduled Tasks / Remote Control | 2.0 Scheduled Tasks + `agy remote-control` | En Linux puede mantenerse activo como servicio de usuario `systemd` |

Si quieres profundizar en los criterios de elección, el reparto de cuotas y cómo hacer coexistir `AGENTS.md` y `CLAUDE.md` sin conflictos en un mismo repositorio, consulta estas dos guías dedicadas: [Google Antigravity (AGY) vs Claude Code: guía práctica de selección y coexistencia en un mismo repositorio](/es/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) y [Una sola norma para dos herramientas: arquitectura SSOT de reutilización para AGENTS.md, Skills y MCP](/es/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/). Si buscas una referencia rápida para los errores más frecuentes de Claude Code, revisa la guía equivalente [FAQ de resolución de problemas en Claude Code](/es/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/), o consulta en paralelo el [Índice completo de la serie de Claude Code (32 artículos)](/es/2026/03/12/ai-tools/claude-code-series-index/) y el [Índice de la serie práctica de Google Antigravity (15 artículos)](/es/2026/11/28/antigravity/antigravity-series-index/).

---

## 7. Lista de verificación rápida para resolver problemas (ejecuta estos 4 pasos en orden)

Cuando el agente deje de seguir las reglas, un servidor MCP no conecte o aparezcan avisos de permisos inesperados, recorrer estos 4 pasos en orden resuelve el 90 % de los casos:

1. **Comprueba el contexto y lo cargado**: ejecuta `/context` en la TUI para verificar si las reglas se han cargado de verdad y si los tokens están cerca del límite (si está saturado, aplica `/compact` indicando qué conservar o abre un `/fork`).
2. **Revisa bloqueos de permisos y sandbox**: confirma si el sandbox de terminal está bloqueando el acceso a red o escrituras fuera del directorio; autoriza únicamente el comando concreto que lo necesite y evita activar `--dangerously-skip-permissions` por defecto.
3. **Inspecciona la salud de plugins y MCP**: ejecuta `agy mcp list` y `agy plugin list` en la terminal para comprobar que el servicio objetivo no esté deshabilitado ni fallando al arrancar.
4. **Consulta primero la versión y el registro de cambios**: ante comandos nuevos o cambios de comportamiento, ejecuta `agy changelog` para revisar las novedades recientes y, si procede, actualiza a la última versión estable con `agy update`.

Esta FAQ se mantendrá actualizada conforme evolucione `agy`. Si estás empezando con Antigravity, te recomiendo recorrer el [Índice completo de 15 artículos de Google Antigravity (AGY), de la introducción a la ingeniería en producción](/es/2026/11/28/antigravity/antigravity-series-index/) según los temas que necesites reforzar.
