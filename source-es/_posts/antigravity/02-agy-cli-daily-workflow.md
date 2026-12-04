---
title: "Flujo diario con agy CLI y comandos de alta frecuencia"
date: 2026-11-28 17:10:00
updated: 2026-11-28 17:10:00
tags:
  - Antigravity
  - Gemini
  - Flujo de Trabajo e Introducción
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 2
description: "Guía práctica para usar agy CLI como herramienta principal en el día a día: autenticación y configuración de settings.json, accesos rápidos con @ y !, comandos slash y atajos de teclado frecuentes, combinaciones de --mode y --effort, además del modo headless -p para scripts y problemas reales encontrados."
cover: /img/antigravity/02-cli-workflow-cover.webp
---

Después de instalar `agy`, mucha gente pasa las primeras semanas haciendo siempre lo mismo: «entrar al directorio → escribir `agy` → describir un cambio y esperar a que edite». Cuando realmente empiezas a usar `agy` como herramienta principal a diario, lo que suele frenar la productividad no es la capacidad del modelo, sino estos pequeños detalles:

- tener que cambiar de modo, elegir modelo y desactivar avisos molestos cada vez que abres una sesión;
- pasar un contexto demasiado disperso, haciendo que el modelo busque por todo el repositorio con `grep` y aun así edite el archivo equivocado;
- notar que una sesión larga se vuelve lenta y confusa, sin saber cuándo usar `/compact` y cuándo conviene `/fork` o `/rewind`;
- intentar integrar `agy` en un script de Shell o en CI sin conseguir una salida JSON estable, o incluso dejando el pipeline colgado.

Este artículo recorre la configuración, la interacción diaria y el modo headless de `agy` CLI en el orden real en que se utilizan cada día. Todos los comandos y salidas que aparecen a continuación se han verificado localmente en Linux con `agy v1.5.19`.

<!-- more -->

![Mapa rápido del flujo diario y comandos frecuentes de agy CLI](/img/antigravity/02-cli-workflow-map.webp)

---

## 1. Autenticación y `settings.json`

### 1. Cuatro métodos de autenticación

La primera vez que ejecutas `agy` te guiará en el inicio de sesión y guardará las credenciales por defecto en el Keyring del sistema. Si trabajas en una máquina remota por SSH sin navegador local, mostrará automáticamente un enlace de autenticación OOB: basta con abrirlo en tu navegador local, autorizar el acceso y pegar el código de retorno.

En la práctica existen cuatro tipos de autenticación soportados (correspondientes a `auth.type`):

| Método de autenticación | Caso de uso | Notas |
| :--- | :--- | :--- |
| `oauth-personal` | Cuenta personal de Google (Free / Pro / Ultra) | Opción por defecto; el inicio de sesión interactivo más cómodo |
| `oauth-business` | Cuenta corporativa de Gemini Enterprise | Requiere configurar `gcp.project` y `gcp.location` |
| `gemini-api-key` | Acceso directo mediante Gemini API Key | Se puede inyectar con la variable de entorno `GEMINI_API_KEY` |
| `agent-platform` | Gemini Enterprise Agent Platform | Admite API Key o credenciales ADC |

Para cambiar de cuenta, basta con ejecutar `/logout` dentro de la TUI; en el próximo arranque volverá a lanzar el flujo de inicio de sesión.

### 2. El `settings.json` que utilizo realmente en mi máquina

La configuración persistente del CLI se guarda en `~/.gemini/antigravity-cli/settings.json`. Puedes abrir el menú interactivo a pantalla completa desde la TUI con `/config` (alias `/settings`), o editar el archivo JSON directamente (si incluyes `$schema` al principio, el editor ofrece autocompletado y validación).

A continuación se muestra mi configuración real anonimizada:

```json
{
  "$schema": "https://antigravity.google/schemas/v1/settings.json",
  "colorScheme": "tokyo night",
  "agentMode": "auto",
  "enableTerminalSandbox": true,
  "pickerGrouping": "grouped",
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh)",
      "read_file(/home/user/.gemini/secrets)",
      "command(rm -rf*)",
      "command(rm -fr*)",
      "command(git push --force*)",
      "command(git push -f*)",
      "command(sudo*)"
    ]
  },
  "statusLine": {
    "type": "command",
    "command": "'/usr/bin/node' '/home/user/.agy-powerline/statusline.js'",
    "stack_with_default": true,
    "enabled": true
  },
  "title": {
    "type": "command",
    "command": "~/.gemini/antigravity-cli/title.sh",
    "enabled": true
  },
  "trustedWorkspaces": [
    "/home/user/workspace/project-a",
    "/home/user/blog/hippo0913.github.io"
  ]
}
```

Conviene destacar algunos campos fáciles de pasar por alto pero muy prácticos:

- **`statusLine` y `title`**: ambos aceptan scripts locales. `agy` envía al script por `stdin`, con frecuencia regulada, un JSON con el estado en tiempo real de la sesión (incluyendo `agent_state`, `tool_confirmation_pending`, `workspace`, `vcs.branch`, `conversation_title`, `subagents`, etc.).
  - En `statusLine`, activar `"stack_with_default": true` mantiene la línea oficial por defecto (que muestra el modo actual, el modelo y el nivel de `effort`) y apila debajo tu propia información personalizada.
  - `title` actualiza dinámicamente el título de la ventana de terminal. Yo uso un `title.sh` que muestra un punto de color al principio del título según `agent_state` y `tool_confirmation_pending` (🟢 inactivo / 🟣 ejecutando tarea / 🟡 esperando aprobación / 🔴 error); así, cuando tengo cuatro o cinco terminales abiertas en paralelo, veo de un vistazo cuál está detenida esperando confirmación.
- **`trustedWorkspaces`**: la primera vez que confirmas confianza en un directorio, el CLI añade automáticamente la ruta a esta lista para no volver a mostrar el aviso.
- **Sobrescritura puntual con `--settings`**: si solo quieres cambiar la configuración para una ejecución concreta sin tocar el `settings.json` en disco, pasa `--settings`:

```bash
# Cambiar temporalmente al modo de planificación de solo lectura sin guardar al salir
agy --settings '{"agentMode":"plan"}'

# También se puede pasar la ruta de un archivo de configuración JSON independiente
agy --settings ./ci-agy-settings.json -p "Revisa los cambios de la rama actual"
```

{% note warning %}
**Un problema real comprobado en la práctica**: cuando `enableTerminalSandbox` está en `true`, **no uses el comodín `**`** dentro de `read_file(...)` en `permissions.deny` (por ejemplo, `read_file(/home/user/.ssh/**)`). Al validar las reglas de rutas durante la inicialización del sandbox fallará directamente con `sandbox configuration error: deny ...: globs not supported.`, impidiendo que se ejecute cualquier comando dentro del sandbox. Para bloquear un directorio sensible completo, basta con indicar la ruta exacta del directorio: `read_file(/home/user/.ssh)`.
{% endnote %}

---

## 2. Inicio, reanudación y contexto multirrepositorio

Los parámetros de arranque que realmente usarás cada día en la terminal son estos:

| Comando | Qué hace | Cuándo usarlo |
| :--- | :--- | :--- |
| `agy` | Abre una nueva sesión en el directorio actual | Al empezar una tarea independiente |
| `agy -c` | Reanuda la última sesión del directorio actual (`--continue`) | Al retomar el trabajo tras cerrar la terminal o al día siguiente |
| `agy -r <id>` | Recupera una sesión por su ID (`--resume` / `--conversation`) | Para volver a una conversación anterior o continuar una sesión ejecutada con `-p` |
| `agy -i "tarea"` | Arranca con una instrucción inicial y permanece en la TUI interactiva (`--prompt-interactive`) | Ideal para alias de Shell que abren sesión y lanzan una tarea en un solo paso |
| `agy --add-dir <path>` | Añade un directorio adicional al espacio de trabajo actual (puede repetirse varias veces) | Cuando frontend y backend viven en repositorios distintos, o el proyecto depende de un `shared-proto` vecino |
| `agy conversations list` | Lista las sesiones guardadas localmente y el espacio que ocupan en disco | Para localizar un ID de sesión o limpiar registros antiguos con `clean` |

Hay un detalle que conviene interiorizar cuanto antes: el historial de sesiones de `agy` aplica **aislamiento de sesiones por directorio de trabajo de arranque**. Si sueles trabajar desde la raíz del repositorio Git, inicia siempre desde la raíz; si unas veces lanzas `agy` en la raíz y otras haces `cd backend/` y ejecutas `agy -c`, estarás continuando dos historiales completamente distintos.

---

## 3. Cómo combinar `--mode` y `--effort` con soltura

Mucha gente instala `agy` y nunca toca ni el modo ni el nivel de razonamiento: el resultado es esperar medio minuto de pensamiento para cambiar una línea de configuración, o abordar una refactorización entre varios módulos sin plan previo y estropear una docena de archivos.

Primero conviene tener claro qué controla cada dimensión:

- **`--mode` (permisos y ritmo)**: define si el agente debe detenerse a pedirte confirmación al editar archivos o ejecutar comandos. Una vez dentro de la TUI, puedes pulsar **`Shift + Tab`** en cualquier momento para rotar de modo sin reiniciar.
- **`--effort` (profundidad de razonamiento)**: controla el presupuesto de pensamiento por turno del modelo, con cinco niveles: `low`, `medium`, `high`, `xhigh` y `max` (los niveles disponibles varían según el modelo; ejecuta `agy models` para ver los modelos y niveles habilitados en tu cuenta). Dentro de una sesión puedes cambiarlo sobre la marcha con `/effort medium` o `/effort high`.

Seguir este árbol de decisión evita casi cualquier paso en falso:

{% mermaid %}
flowchart TD
    T["Recibes una tarea de desarrollo"] --> Q1{"¿Afecta a más de 3 archivos<br/>o faltan requisitos por definir?"}
    Q1 -- "Sí" --> P["--mode plan + --effort high/xhigh<br/>Lee el código y propone un plan; pasa a ejecución tras revisión"]
    Q1 -- "No" --> Q2{"¿Hay que depurar un bug complejo<br/>o rastrear una cadena interna?"}
    Q2 -- "Sí" --> D["--mode auto + --effort high<br/>Ejecuta comandos en el sandbox para reproducir y localizar el fallo"]
    Q2 -- "No" --> Q3{"¿Solo quieres que edite archivos<br/>y aprobar tú los comandos?"}
    Q3 -- "Sí" --> E["--mode accept-edits + --effort low/medium<br/>Edición de archivos automática; aprobación uno a uno en Shell"]
    Q3 -- "No" --> F["--mode auto + --effort low/medium<br/>Tareas pequeñas ejecutadas y probadas en el sandbox"]
{% endmermaid %}

A continuación se comparan los límites exactos de los cuatro modos:

| Modo | Modificar / crear archivos | Ejecución de comandos en terminal | Cuándo conviene usarlo |
| :--- | :--- | :--- | :--- |
| Por defecto (vacío) | Muestra diff para aprobar | Reglas de permisos + sandbox | Al empezar, o al tocar código crítico y sensible |
| `accept-edits` | Aprobación automática | Sigue pidiendo aprobación según reglas | Confías en sus ediciones, pero no quieres que lance scripts sin supervisión |
| `auto` | Aprobación automática | Automático en el sandbox; pide confirmación al salir | **Uso diario principal**; ideal para cerrar el ciclo con pruebas unitarias |
| `plan` | Prohíbe modificar código de negocio directamente | Exploración de solo lectura y documento de plan previo | Cambios grandes, refactorizaciones entre módulos o repositorios desconocidos |

En el uso real, el ritmo más cómodo consiste en dejar `"agentMode": "auto"` por defecto en `settings.json`; cuando aparece un cambio de cierta envergadura, pulsar `Shift + Tab` al entrar para pasar a `plan` (o escribir `/plan`) y, tras validar la propuesta, volver a `auto` para que implemente y ejecute las pruebas unitarias.

---

## 4. Dentro de la TUI: `@`, `!`, comandos slash y atajos de teclado

### 1. `@` y `!`: más eficaces que escribir doscientas palabras extra

- **`@` (adjuntar contexto con precisión)**: al escribir `@` se abre un menú de autocompletado compatible con rutas de archivos, directorios, sesiones anteriores, reglas y recursos MCP conectados.
  - En lugar de pedir «mira por qué se parten las líneas en el estilo de las tablas del blog», escribe directamente `@source/css/table-polish.css ¿por qué se divide la línea en la primera columna de la tabla?`. Apuntar al archivo concreto ahorra varias rondas de búsqueda, acelera la respuesta, reduce el consumo de tokens y evita editar el archivo incorrecto.
- **`!` (ejecutar comandos locales sin cambiar de ventana)**: anteponer `!` al inicio de la línea ejecuta el comando directamente en tu terminal local, como `!git status`, `!git diff --stat` o `!yarn build`. La salida aparece en el mismo flujo de conversación sin necesidad de cambiar de panel en `tmux` solo para comprobar el estado de la rama.

### 2. Comandos slash de alta frecuencia que usarás cada día

Escribir `/` abre la lista completa de autocompletado, y `/help` (atajo `?`) muestra todos los comandos disponibles en tu versión. Los más usados en el trabajo diario son:

| Comando | Alias | Qué problema resuelve |
| :--- | :--- | :--- |
| `/plan [tarea]` | — | Explora el código, alinea restricciones y genera un plan revisable antes de editar |
| `/diff` | — | Abre una vista interactiva de diff para revisar los cambios por turno o los pendientes de commit |
| `/compact [instrucción]` | — | Comprime una conversación larga en un punto de control resumido para liberar ventana de contexto |
| `/rewind` | `/undo` | Retrocede a un turno anterior si la conversación se desvía, sin tener que reexplicar todo el contexto |
| `/fork` | `/branch` | Clona una nueva sesión desde el punto actual para probar una segunda estrategia con seguridad |
| `/resume` | `/switch` | Abre el selector de historial para cambiar rápido entre sesiones anteriores del repositorio actual |
| `/context` | — | Muestra el desglose de tokens consumidos en la ventana de contexto para decidir si conviene compactar |
| `/model` | — | Cambia de modelo (admite `/model <nombre-modelo> <instrucción-única>` para cambiarlo solo un turno) |
| `/effort [nivel]` | — | Consulta o ajusta temporalmente la profundidad de razonamiento |
| `/config` | `/settings` | Abre el panel interactivo de configuración para modificar `settings.json` |
| `/clear` | `/new` | Limpia el contexto actual y abre una conversación nueva en el mismo sitio |

Dos hábitos especialmente útiles en sesiones largas:
1. **Usa `/compact` indicando qué preservar**: no ejecutes `/compact` a secas; añade qué puntos deben mantenerse intactos, por ejemplo `/compact conserva la convención de schema de la API y las dos pruebas unitarias que fallan`, para evitar que la compresión descarte restricciones críticas.
2. **Haz `/fork` antes de un cambio arriesgado**: si a mitad de una refactorización dudas entre dos enfoques, bifurca con `/fork` para probar la alternativa B; si no convence, vuelves a la sesión original sin haber contaminado el contexto principal.

### 3. Atajos de teclado y `keybindings.json` personalizado

Para el día a día basta con recordar estos seis atajos predeterminados:

| Atajo | Acción |
| :--- | :--- |
| `Shift + Tab` | Rota el modo de ejecución (`default` → `accept-edits` → `auto` → `plan`) |
| `Esc` | Interrumpe la respuesta en streaming o cierra el panel/diálogo abierto |
| `Esc` × 2 | Limpia rápidamente el texto escrito en la entrada cuando no hay streaming activo |
| `Ctrl + G` | Abre el `$EDITOR` externo (Vim / VS Code) para redactar prompts largos multilínea |
| `Ctrl + L` | Limpia y refresca la pantalla de la terminal |
| `Ctrl + D` × 2 | Sale de `agy` (cuando la caja de entrada está vacía; equivale a `/exit`) |

Si deseas personalizar atajos, crea `~/.gemini/antigravity-cli/keybindings.json` (para restaurar los valores predeterminados basta con borrar este archivo):

```json
{
  "cli.clear_screen": ["ctrl+l"],
  "prompt.insert_newline": ["shift+enter", "ctrl+j"],
  "edit.open_editor": ["ctrl+g"]
}
```

Ten en cuenta que tres atajos protegidos no se pueden desactivar ni reasignar: `cli.exit` (`Ctrl + D`), `cli.escape` (`Esc` / `Ctrl + C`) y `cli.enter` (`Enter`), para evitar quedar atrapado dentro de la TUI por una mala configuración.

---

## 5. Modo headless (`-p`): integrar `agy` en scripts y CI

Además de la TUI interactiva, `agy` puede ejecutarse con `-p` (`--print` / `--prompt`) como un comando Unix estándar dentro de tuberías, Git Hooks o pipelines de CI.

Incluye una separación de salidas muy bien diseñada: **la respuesta final va a `stdout`, mientras que el progreso, las advertencias y los registros (logs) de diagnóstico van a `stderr`**. Así puedes canalizar `stdout` directamente a `jq` o redirigirlo a un archivo sin miedo a que se mezclen barras de progreso o mensajes auxiliares.

> El modo headless reutiliza las credenciales locales ya autenticadas; antes de ejecutar scripts en una máquina nueva o en un contenedor, debes completar una autenticación interactiva inicial o configurar `GEMINI_API_KEY`.

### 1. Cómo elegir entre los tres valores de `--output-format`

| Formato | Contenido en `stdout` | Uso habitual |
| :--- | :--- | :--- |
| `text` (por defecto) | Respuesta en texto plano | Resúmenes de commit, comentarios de PR o asignaciones simples a variables de Shell |
| `json` | Un único objeto JSON completo al finalizar | Scripts posteriores que extraen campos con `jq` o registran tokens y duración |
| `stream-json` | Flujo NDJSON evento a evento línea por línea | Monitorización en tiempo real de llamadas a herramientas y progreso, o control programático multiturno junto con `--input-format stream-json` |

### 2. Prueba real: `--output-format json` + `--json-schema`

El mayor dolor de cabeza al escribir scripts automatizados es cuando el modelo «habla de más»: le pides solo JSON y aun así lo envuelve en un bloque Markdown o añade «Claro, aquí tienes el resultado». Con `--json-schema` bloqueas la estructura final de salida; esta es la salida real verificada localmente con `agy v1.5.19`:

![Salida real del modo headless y JSON Schema en agy CLI](/img/antigravity/02-agy-print-json-demo.webp)

Fíjate en dos campos especialmente útiles de la respuesta:
1. **`structured_output`**: en cuanto pasas `--json-schema`, el objeto validado queda directamente bajo `.structured_output`, de modo que el script posterior puede leer `jq -r '.structured_output.xxx'` sin necesidad de limpiar `.response` con expresiones regulares.
2. **`conversation_id`**: incluso en modo headless, la sesión queda guardada en disco. Si un script de revisión en CI reporta una conclusión extraña, basta con copiar el `conversation_id` de los registros y ejecutar `agy -r <conversation_id>` localmente para retomar exactamente ese contexto y profundizar.

### 3. Tres parámetros de seguridad imprescindibles en CI

```bash
# Ejemplo: revisar automáticamente los cambios de la rama actual en CI y generar un informe estructurado de riesgos
git diff origin/main...HEAD | agy -p "Revisa los cambios de código en stdin y enumera posibles errores y riesgos de regresión" \
  --model gemini-3.8-flash-medium \
  --output-format json \
  --json-schema ./scripts/review-schema.json \
  --print-timeout 90s \
  --disable-slash-commands \
  > review-report.json
```

Conviene incluir estos tres parámetros por defecto en cualquier plantilla de script:
- **`--print-timeout 90s`**: el valor por defecto es `0s` (espera indefinida); si en CI no fijas un límite de tiempo, una inestabilidad de red o un bucle del modelo puede agotar todo el tiempo del runner.
- **`--disable-slash-commands`**: evita que líneas que empiecen por `/xxx` dentro de un diff, un log o la descripción de un PR se interpreten por error como comandos slash o expansión de un Skill.
- **Especificar un modelo ligero con `--model`**: para tareas por lotes e inspecciones en CI, elegir un modelo Flash o un nivel de `effort` bajo mantiene controlados tanto la latencia como el coste.

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Artículo anterior: [Primeros pasos con Google Antigravity (AGY): cuatro puntos de entrada, estructura de directorios y mecanismos clave](/es/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)
- Siguiente artículo: [Selección de modelos, Thinking Levels y gestión de tokens de contexto](/es/2026/11/28/antigravity/03-models-thinking-and-context-budget/)
