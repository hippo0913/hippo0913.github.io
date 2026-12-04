---
title: "Sidecars y tareas programadas: /schedule, /automation y sidecar.json"
date: 2026-11-28 19:20:00
updated: 2026-11-28 19:20:00
tags:
  - Antigravity
  - Gemini
  - Hooks y Automatización
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 11
description: "Análisis de la programación de tareas dentro de la sesión en Google Antigravity (/schedule), la automatización persistente en segundo plano (/automation y sidecar.json), las zonas horarias CRON_TZ y la preautorización mínima con agent_permissions para evitar el rechazo automático en modo desatendido."
cover: /img/antigravity/11-sidecars-automation-cover.webp
---

Al ejecutar tareas de ingeniería en el día a día con Antigravity, tarde o temprano aparecen dos necesidades relacionadas con el tiempo:

1. Acabas de lanzar una compilación de CI de larga duración o una subtarea en segundo plano dentro de la sesión actual, y quieres que el agente revise el progreso cada 5 minutos o te avise si tras 3 minutos todavía no hay respuesta;
2. Quieres que el agente se active solo cada día laborable a las 9:00 de la mañana, recopile los Pull Requests de GitHub con CI fallido junto con el estado de revisión del blog y guarde un resumen diario en un directorio local, incluso cuando no tienes ninguna ventana de conversación abierta en la terminal.

Al principio es muy fácil mezclar ambos escenarios: escribir un bucle `sleep 60` en Bash que bloquea el canal de comandos, o ejecutar `/schedule` en la ventana actual dando por hecho que volverá a correr mañana a las 9:00, para luego descubrir que el trabajo desapareció al cerrar la terminal por la noche.

En realidad, Antigravity separa de forma estricta la programación de tareas en dos mecanismos: `/schedule`, ligado a la sesión actual (respaldado por la herramienta `schedule`), y `/automation`, persistente y gestionado en segundo plano (respaldado por `sidecar.json`). Solo cuando tienes claros sus límites y añades la preautorización imprescindible en `agent_permissions` para ejecuciones desatendidas, las tareas programadas funcionan de forma realmente fiable.

<!-- more -->

![Comparativa de arquitectura entre /schedule en sesión y el Sidecar persistente /automation de Antigravity](/img/antigravity/11-sidecars-schedule-map.webp)

---

## 1. Primero, distinguir ambos tipos de programación: `/schedule` vs `/automation`

Aunque ambos mecanismos giran en torno a la planificación temporal, su soporte de ejecución, ciclo de vida y casos de uso son completamente distintos. Esta tabla permite ubicar cada uno de un vistazo:

| Dimensión | `/schedule` (programación dentro de la sesión) | `/automation` (Sidecar persistente) |
| :--- | :--- | :--- |
| Soporte subyacente | Tarea en segundo plano `schedule` de la sesión actual | Proceso Sidecar de tipo `"builtin": "schedule"` |
| Configuración persistente | Sin archivo en disco; se crea dinámicamente con la sesión | `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json` |
| Ciclo de vida | Ligado a la sesión y al proceso actual; se detiene al cerrar o reiniciar | Gestionado de forma residente en segundo plano; no depende de tener la terminal abierta |
| Disparador y contexto | Inyecta un prompt de alta prioridad en la sesión actual conservando todo el contexto | Ejecuta `agentapi new-conversation -- <prompt>` iniciando cada vez una sesión nueva sin memoria previa |
| Modelo de permisos | Hereda la aprobación interactiva de la sesión actual | Modo desatendido: solo hereda permisos globales y preautorizados; cualquier otra operación se rechaza automáticamente |
| Uso típico | Esperar un CI, vigilar subtareas en segundo plano, sondeo corto (sustituto de `shell sleep`) | Resumen diario de correos, revisión de PRs a las 9:00 en días laborables, generación semanal de pendientes |

### 1. `/schedule`: despertador asíncrono y sondeador para la sesión actual

`/schedule` corresponde a la herramienta integrada `schedule`, diseñada específicamente para esperas y comprobaciones periódicas dentro de la sesión, reemplazando por completo el uso de `sleep` en terminal. Admite dos modos mutuamente excluyentes:

- Temporizador único (`DurationSeconds`): inicia la cuenta regresiva en segundo plano y devuelve el control de inmediato. Su mayor utilidad llega al combinarlo con `TimerCondition` —por defecto `never` (espera hasta agotar el tiempo)—, que también puede configurarse como `any` (cancela el temporizador antes de tiempo y despierta al agente al llegar cualquier mensaje) o como un `sender ID` específico (en cuanto un Subagent o tarea en segundo plano concreta informa su resultado, el temporizador se cancela al instante sin desperdiciar el resto de la espera).
- Disparo periódico Cron de 5 campos (`CronExpression`): admite expresiones estándar como `*/5 * * * *`, junto con tres controles finos:
  - `MaxIterations`: limita el número máximo de disparos para evitar bucles interminables si olvidas detenerlo; si se omite, se repite indefinidamente;
  - `ExactTiming`: por defecto es `false`, de modo que el sistema añade una pequeña variación aleatoria (jitter) para evitar picos simultáneos en horas en punto; solo conviene activarlo (`true`) cuando se exige disparo exacto según el reloj;
  - `IsDaemon`: disponible únicamente en modo Cron; por defecto se detiene automáticamente al terminar la tarea principal actual, y solo si se establece en `true` permanece activo como tarea residente independiente.

Todas las tareas `/schedule` en ejecución se administran mediante `manage_task`: `list` muestra las activas y `kill` las cancela en cualquier momento.

### 2. `/automation`: tareas programadas persistentes independientes de la terminal

Siempre que una tarea deba sobrevivir entre días, reinicios o ejecutarse de forma desatendida, debes usar `/automation`. Este comando guarda una configuración declarativa en `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json` y delega la planificación al gestor de Sidecars en segundo plano de Antigravity.

Cada vez que el Cron alcanza la hora programada, el servicio en segundo plano invoca `agentapi new-conversation -- <prompt>` con los parámetros configurados y abre una nueva sesión limpia e independiente para completar el trabajo.

### 3. El sistema de Sidecars en sentido amplio: más allá de las tareas Cron

En Antigravity, la automatización programada es solo una modalidad especializada dentro de la arquitectura de Sidecars. Al inspeccionar el directorio local `~/.gemini/config/`, verás que `sidecars/` ya existe por defecto y puede alojar tres tipos de servicios auxiliares:

1. **Planificación integrada** (`"builtin": "schedule"`): creada de forma guiada con `/automation` y siempre acompañada de `"restart_policy": "always"`;
2. **Comandos personalizados en segundo plano** (Sidecar `"command"`): ejecuta tus propios scripts daemon residentes o utilidades de ejecución única en segundo plano. Los procesos residentes usan igualmente `"restart_policy": "always"`, mientras que las tareas de una sola ejecución emplean `"on-failure"` o `"never"`;
3. **Servicios auxiliares de interfaz lateral y plugins**: al recordar la validación de plugins del artículo 09, la salida estadística de `agy plugin validate` ya incluye explícitamente el contador `sidecars`, lo que permite que un plugin empaquete su propio proxy local o servicio auxiliar para iniciarlo y detenerlo junto con el plugin.

{% note info %}
El Skill oficial integrado `automation` tiene un alcance estricto: `/automation` sirve únicamente para crear automatizaciones programadas con Cron. No lo utilices para generar daemons genéricos `"command"`, Sidecars de panel lateral en UI ni para reemplazar temporizadores cortos dentro de la sesión.
{% endnote %}

---

## 2. Especificación de `sidecar.json` y 5 reglas estrictas que debes cumplir

Al revisar `~/.gemini/config/sidecars/` en un entorno local, el directorio ya está preparado por defecto. Cada automatización ocupa un subdirectorio independiente nombrado en `kebab-case` (por ejemplo, `daily-pr-check`) que contiene su archivo `sidecar.json`:

```text
~/.gemini/config/sidecars/
└── daily-pr-check/
    └── sidecar.json
```

![Referencia rápida de la estructura estándar de sidecar.json, zona horaria CRON_TZ y permisos mínimos en access_grants](/img/antigravity/11-sidecar-json-demo.webp)

Esta es una plantilla estándar lista para tomar como referencia:

```json
{
  "builtin": "schedule",
  "args": [
    "CRON_TZ=Asia/Shanghai 0 9 * * 1-5",
    "agentapi",
    "new-conversation",
    "--",
    "Check open pull requests in /home/user/work/app using gh CLI. List any PR with failing CI checks or unresolved review comments, and save a Markdown digest to /home/user/digests/pr-daily.md."
  ],
  "restart_policy": "always",
  "display_name": "Daily PR Status Check",
  "description": "Every weekday at 9:00 AM (Asia/Shanghai), checks open pull requests and writes a summary of failing checks or review comments.",
  "agent_permissions": {
    "workspace_uris": [
      "file:///home/user/work/app"
    ],
    "access_grants": [
      "command(gh pr list)",
      "command(gh pr view)",
      "write_file(/home/user/digests)"
    ]
  }
}
```

Al redactar este archivo, existen 5 reglas estrictas; incumplir cualquiera de ellas provocará fallos silenciosos o comportamientos inesperados:

1. **Todos los campos de nivel superior y anidados deben usar `snake_case`**
   Esto incluye `restart_policy`, `display_name`, `agent_permissions`, `access_grants` y `workspace_uris`. Si acabas de escribir el `plugin.json` del artículo 09 y por inercia usas `camelCase` como `displayName`, los campos simplemente no coincidirán.
2. **El primer elemento `args[0]` debe ser una cadena Cron completa de 5 campos con `CRON_TZ`**
   Cuando `"builtin": "schedule"` está activo, `args[0]` alberga obligatoriamente la expresión de planificación; nunca debe omitirse ni desplazarse poniendo el ejecutable en la posición 0. La zona horaria debe usar un identificador IANA estándar (como `CRON_TZ=Asia/Shanghai` o `CRON_TZ=America/New_York`), nunca abreviaturas como `PST`/`CST` ni desplazamientos como `+08:00`. Si una expresión Cron personalizada ya incluye el prefijo `CRON_TZ=` o `TZ=`, consérvalo tal cual sin duplicarlo.
3. **El prompt debe ir precedido por `--` y los scripts locales deben usar rutas absolutas estables**
   En el array `args` (`"agentapi"`, `"new-conversation"`, `"--"`, `"<prompt>"`), `"--"` separa limpiamente las opciones de CLI del prompt para evitar que un prompt que comience por guion se interprete como flag. Si la tarea invoca scripts locales, usa rutas absolutas dentro de un directorio permanente; nunca apuntes `sidecar.json`, scripts auxiliares ni enlaces simbólicos dentro de `~/.gemini/config/` hacia `/tmp` o hacia un espacio de trabajo temporal susceptible de limpieza.
4. **La política `restart_policy` solo admite literales en minúsculas**
   Para `"builtin": "schedule"` y daemons residentes debes indicar `"always"`; `"on-failure"` y `"never"` se reservan para Sidecars `"command"` de ejecución única. No uses nombres de enumeración proto como `"SIDECAR_RESTART_POLICY_ALWAYS"` ni valores heredados de Docker como `"unless-stopped"`.
5. **El prompt debe ser 100% autocontenido**
   Cada disparo abre una sesión en blanco sin contexto de ejecuciones anteriores. Por ello, debes especificar de una sola vez dentro del prompt las fuentes de datos, las herramientas a utilizar, los criterios de filtrado, el formato de salida y la ruta de destino.

{% note warning %}
Presta especial atención a una divergencia de convención entre archivos: en `plugin.json` el nombre visible se escribe `displayName` (`camelCase`), mientras que en `sidecar.json` todos los campos son obligatoriamente `snake_case`, es decir, `display_name`. Es uno de los despistes más habituales al crear o copiar fragmentos a mano.
{% endnote %}

---

## 3. El mayor obstáculo en modo desatendido: preautorización con `agent_permissions` y probar antes de habilitar

Muchas personas configuran por primera vez `sidecar.json`, activan el interruptor en el panel y esperan recibir su informe a la mañana siguiente, pero al abrir el registro de la nueva sesión descubren que todas las llamadas a herramientas fallaron por rechazo de permisos.

El culpable no es Cron, sino el modelo de permisos en ejecución desatendida. Cuando la tarea programada arranca en segundo plano, no hay nadie delante para pulsar «Permitir»; el entorno de ejecución **solo hereda los permisos globales y los preautorizados, y cualquier otro comando, lectura o escritura de archivos, petición de red o llamada MCP sin aprobación previa se rechaza automáticamente** (*auto-denied*).

Por eso el flujo oficial de creación de `/automation` está estructurado en 5 pasos cuyo eje es insertar una ejecución de prueba para detectar dependencias reales antes de habilitar el Sidecar:

{% mermaid %}
flowchart TD
    T1["Turn 1-2: Definir frecuencia, hora exacta y zona horaria IANA"] --> T3["Turn 3: Redactar un prompt completamente autocontenido"]
    T3 --> T4["Turn 4: Generar sidecars/sidecar-id/sidecar.json"]
    T4 --> SAFE{"Línea roja de seguridad: el agente no puede habilitarlo por sí mismo"}
    SAFE -->|"Mostrar display_name y sidecar://dashboard"| T5["Turn 5: Ejecutar un Test Run en la sesión actual"]
    T5 --> CHECK["Verificar comandos, lectura/escritura de archivos, URL y MCP reales"]
    CHECK --> GRANT["Escribir las dependencias reales mínimas en agent_permissions"]
    GRANT --> ENABLE["El usuario revisa y habilita manualmente en Automations Dashboard"]
    ENABLE --> CRON["A la hora programada, CRON_TZ dispara agentapi new-conversation"]
    CRON --> RUN["Ejecución desatendida: solo permite la lista blanca; el resto se rechaza automáticamente"]
{% endmermaid %}

Seguir estos 5 pasos evita la inmensa mayoría de los fallos:

1. **Turn 1 · Confirmar frecuencia**: elegir entre `Hourly`, `Daily`, `Weekly` o `Custom cron schedule`;
2. **Turn 2 · Confirmar hora y zona horaria**: fijar la hora exacta y los días de la semana; si no indicas zona horaria, el agente detecta primero la zona del host y la traduce a un nombre IANA estándar;
3. **Turn 3 · Refinar un prompt autocontenido**: dejar completamente detalladas las fuentes de datos, los criterios de decisión y el formato de salida;
4. **Turn 4 · Guardar la configuración sin habilitarla automáticamente**: genera `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json`. Aquí rige una línea roja estricta de seguridad: **el agente tiene prohibido habilitar cualquier automatización por sí mismo**; no puede modificar `user_config.json` para escribir `"enabled": true` ni invocar comandos o RPCs para encender el Sidecar en segundo plano. Únicamente te muestra el `display_name` exacto y el acceso `[Open Automations Dashboard](sidecar://dashboard)` para que revises y actives el interruptor manualmente;
5. **Turn 5 · Ejecutar de inmediato un Test Run**: correr el prompt una vez dentro de la sesión interactiva actual ofrece tres ventajas directas: expone al instante si falta alguna herramienta CLI o si caducó una sesión de autenticación; permite registrar en `agent_permissions` cada comando, directorio, dominio y herramienta MCP realmente usados; y, si durante la prueba detectas flags de CLI o rutas de Skills más fiables, puedes incorporarlos al prompt dentro de `args` para mejorar la estabilidad.

### Referencia rápida de sintaxis granular en `agent_permissions`

Al finalizar la prueba, consolida en `agent_permissions` únicamente los permisos mínimos verificados con esta sintaxis:

| Campo / sintaxis de permiso | Ejemplo mínimo válido | Alcance y reglas de escritura |
| :--- | :--- | :--- |
| `workspace_uris` | `["file:///home/user/work/app"]` | Concede acceso de lectura y escritura a un directorio de trabajo estable; debe usar URI absoluta `file://` |
| `command(<prefix>)` | `command(gh pr list)` | Autoriza únicamente el binario y prefijo de subcomando verificados, sin abrir toda una cadena de herramientas |
| `read_file(<path>)` / `write_file(<path>)` | `read_file(/home/user/notes)` | Especifica el archivo o directorio absoluto exacto; restringe el permiso de escritura únicamente al directorio de salida |
| `mcp(<server>/<tool>)` | `mcp(github/list_issues)` | Solo se permiten servidores MCP y nombres de herramienta realmente presentes en el entorno |
| `read_url(<domain>)` / `execute_url(<domain>)` | `read_url(github.com)` | Habilita consultas de solo lectura o peticiones de ejecución limitadas al dominio indicado |

{% note danger %}
Al configurar `agent_permissions` existen dos líneas rojas absolutas: primero, nunca utilices comodines amplios —como `command(*)`, `read_file(*)`, `read_file(/)`, `write_file(*)`, `write_file(/)`, `mcp(*)`, `read_url(*)` o una sintaxis inexistente del tipo `allow(*)`—; segundo, nunca inventes servidores MCP ni prefijos de comandos que no estén instalados y configurados en la máquina local. Todo debe basarse en herramientas verificadas durante la prueba.
{% endnote %}

---

## 4. Comparativa de configuración en dos escenarios reales

Veamos dos tareas habituales del día a día para apreciar dónde encaja con naturalidad `/schedule` y dónde conviene `sidecar.json`.

### Escenario A: esperar una compilación de CI o una subtarea en segundo plano (usar `/schedule`)

Supongamos que acabas de subir una rama para disparar GitHub Actions o que delegaste a un Subagent una batería completa de pruebas de regresión. En este caso nunca le pidas al modelo que ejecute `sleep 180` en la terminal.

**Enfoque 1: activación por evento + respaldo con cuenta regresiva**
Configura un temporizador único de 180 segundos con `schedule` apuntando `TimerCondition` al ID del remitente de la tarea en segundo plano o del Subagent (o bien `any`):

```json
{
  "DurationSeconds": 180,
  "TimerCondition": "<background-task-or-subagent-id>",
  "Prompt": "La tarea de regresión del backend lleva más de 3 minutos sin responder; revisa sus registros más recientes e infórmame del cuello de botella."
}
```

Si la tarea termina en 45 segundos, la llegada del mensaje de finalización cancela automáticamente el temporizador de 180 segundos y despierta al agente de inmediato; el aviso de los 180 segundos solo se dispara si el proceso realmente se quedó atascado.

**Enfoque 2: sondeo periódico acotado de un CI externo**
Cuando esperas un CI externo sin mensajes internos que cancelen la espera, utiliza un sondeo Cron con límite de iteraciones:

```json
{
  "CronExpression": "*/5 * * * *",
  "MaxIterations": 6,
  "ExactTiming": false,
  "IsDaemon": false,
  "Prompt": "Comprueba el estado más reciente de GitHub Actions en la rama actual: si ya pasó o falló, informa la conclusión y cancela este sondeo con manage_task; si sigue en ejecución, espera a la próxima comprobación."
}
```

Como máximo realiza 6 comprobaciones (30 minutos) y se cierra automáticamente, con jitter activado por defecto para no chocar con horas en punto; en cuanto llega el resultado, se cancela de inmediato con `kill` vía `manage_task`.

### Escenario B: revisión automática de PRs y enlaces rotos del blog cada día laborable a las 9:00 (usar `sidecar.json`)

Para una inspección fija que debe ejecutarse cada mañana incluso con la terminal cerrada, guarda la configuración en `~/.gemini/config/sidecars/weekday-pr-blog-digest/sidecar.json`:

```json
{
  "builtin": "schedule",
  "args": [
    "CRON_TZ=Asia/Shanghai 0 9 * * 1-5",
    "agentapi",
    "new-conversation",
    "--",
    "Run two morning checks: (1) Use gh CLI in /home/user/work/app to list open pull requests with failing CI checks or pending review comments; (2) Check recent Markdown posts under /home/user/hippo/blog/hippo0913.github.io/source/_posts for broken external links or missing cover paths. Write a concise Chinese Markdown report named YYYY-MM-DD-morning-digest.md to /home/user/digests/."
  ],
  "restart_policy": "always",
  "display_name": "Weekday PR & Blog Morning Digest",
  "description": "Every weekday at 9:00 AM (Asia/Shanghai), inspects failing PRs and recent blog post links, then writes a daily Markdown report.",
  "agent_permissions": {
    "workspace_uris": [
      "file:///home/user/work/app"
    ],
    "access_grants": [
      "command(gh pr list)",
      "command(gh pr view)",
      "read_file(/home/user/hippo/blog/hippo0913.github.io/source/_posts)",
      "write_file(/home/user/digests)",
      "read_url(github.com)"
    ]
  }
}
```

Una vez guardado el archivo, ejecuta primero un Test Run en la sesión actual: comprueba que `gh auth status` esté vigente, que `/home/user/digests` tenga permisos de escritura y si se invocó algún subcomando adicional (por ejemplo, si hizo falta `gh pr checks`, añade de inmediato `command(gh pr checks)`). Con la prueba superada, abre `[Open Automations Dashboard](sidecar://dashboard)`, localiza `Weekday PR & Blog Morning Digest` y activa el interruptor manualmente.

---

## 5. Los 5 problemas más frecuentes en la práctica

1. **Olvidar la lista blanca de permisos: funciona de día, se rechaza entero de madrugada**
   Durante las pruebas interactivas frente a la terminal, haces clic en «Permitir» casi por reflejo y das por hecha la configuración. Pero al lanzarse la nueva sesión en modo desatendido de madrugada no aparece ningún diálogo ni hay nadie para confirmar, y todo comando o escritura de directorio ausente en `agent_permissions.access_grants` sufre *auto-deny*. Conviértelo en hábito: cada vez que crees un `/automation`, ejecuta siempre el Test Run del Turn 5 antes de habilitarlo.
2. **Omitir el prefijo `CRON_TZ`: el informe de las 9:00 llega a las 17:00**
   Sin prefijo de zona horaria, Cron suele interpretarse en UTC, lo que retrasa directamente 8 horas la ejecución en zonas UTC+8 como `Asia/Shanghai`. Otro error habitual es escribir `CRON_TZ=+08:00` o `CRON_TZ=CST`; utiliza siempre un identificador IANA estándar como `CRON_TZ=Asia/Shanghai`.
3. **Apuntar scripts o enlaces simbólicos a directorios temporales y sufrir fallos silenciosos días después**
   Por comodidad es tentador dejar el script de verificación en `/tmp` o dentro de un clon temporal de una rama, o crear un symlink en `~/.gemini/config/` hacia un espacio de trabajo efímero. En cuanto se limpia ese directorio, el siguiente disparo del Sidecar falla al no encontrar el archivo.
4. **Dar por supuesta memoria entre días en el prompt, olvidando que cada ejecución es una sesión nueva**
   Escribir instrucciones como «continúa a partir de la lista de ayer y reporta solo las anomalías nuevas» sin especificar en qué directorio ni con qué patrón de nombre se guardó el informe anterior no funcionará: cada `agentapi new-conversation` parte sin contexto previo. Si necesitas comparar con el historial, incluye explícitamente la ruta absoluta y los pasos de lectura en el prompt.
5. **Hacer sondeos con `sleep` en Shell, bloqueando la terminal y agotando timeouts**
   Cuando esperes una tarea larga dentro de la sesión, nunca dejes que el agente llame a `run_command` con `sleep 60`. Además de acaparar el canal de comandos y arriesgarte a chocar con límites de timeout, pierdes la activación inmediata si la subtarea acaba antes. Delega siempre estas esperas en `/schedule` con `TimerCondition` o `CronExpression`, y cancélalas con `manage_task` al terminar.

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Anterior: [Orquestación multiagente: Subagents, `/swarm` y Python Workflows](/es/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)
- Siguiente: [Aplicación de escritorio Antigravity 2.0 y Remote Control](/es/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)
