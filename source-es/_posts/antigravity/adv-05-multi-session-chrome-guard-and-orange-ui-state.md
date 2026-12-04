---
title: "Control paralelo de Chrome desde múltiples sesiones sin colisiones: propiedad de pestañas, exclusión mutua de escritorio y sexto color de estado"
date: 2026-11-30 16:55:00
updated: 2026-11-30 16:55:00
tags:
  - Antigravity
  - Gemini
  - Ingeniería Práctica
categories:
  - Guía Práctica de Antigravity
series: antigravity-advanced
series_index: 5
description: "Cuando varias sesiones de agy operan a la vez sobre una instancia compartida de Chrome o sobre el teclado y ratón del escritorio, ¿cómo evitar que se cierren pestañas entre sí, se roben el foco o colisionen en la entrada? Desglose práctico de un proxy MCP bidireccional basado en targetId de CDP, un bloqueo de exclusión mutua con arrendamiento (lease) para entrada física de escritorio y el sexto color 🟠 en la barra de título del terminal con ventana de retención anti-parpadeo de 15 s."
cover: /img/antigravity/adv-05-cover.webp
---

Una vez que `agyr`, las notificaciones de barra de título en cinco colores y la carga diferida de Chrome MCP de las entregas anteriores funcionaban a la perfección, pronto apareció un nuevo y grato problema: **ahora suelo trabajar con tres o cuatro paneles de terminal abiertos al mismo tiempo, ejecutando varias sesiones de `agy` en paralelo.**

Mientras cada sesión se limita a editar código por su cuenta, todo transcurre sin sobresaltos. Pero en cuanto dos sesiones empiezan a controlar el navegador a la vez, o alguna invoca `xdotool` / `wmctrl` para interactuar con el escritorio, los problemas no tardan en llegar:

1. **Colisión de pestañas**: todas las sesiones comparten la misma instancia de depuración de Chrome (`127.0.0.1:9223`), por lo que la sesión B puede hacer clic por error, navegar o incluso cerrar la página que la sesión A está depurando.
2. **Robo constante del foco de ventana**: una sesión en segundo plano lanza de repente `select_page(bringToFront=true)`, la ventana de Chrome salta al primer plano de la pantalla y te interrumpe justo mientras escribes.
3. **Imposible saber quién está tocando la interfaz**: en el indicador de cinco colores de la barra de título del terminal (🔴/🔵/🟡/🟣/🟢), tanto ejecutar código como controlar la interfaz gráfica aparecen como `🟣`; de reojo resulta imposible distinguir qué panel está moviendo el navegador o el escritorio.

En este artículo documento cómo completé el control de concurrencia multisesión para el navegador y el escritorio sin sacrificar el paralelismo: **aislamiento estricto de propiedad de pestañas mediante un proxy MCP bidireccional**, **exclusión mutua (mutex) con arrendamiento (lease) para teclado y ratón físicos mediante un Hook con análisis léxico**, y un **sexto color de estado `🟠`** en la barra de título del terminal con una **ventana de retención anti-parpadeo de 15 segundos**.

<!-- more -->

![Arquitectura de aislamiento de propiedad de pestañas en Chrome multisesión, mutex de escritorio físico y sexto color de estado](/img/antigravity/adv-05-chrome-guard-architecture.webp)

---

## 1. Definir los límites: ¿por qué no aplicar un mutex global a Chrome?

Antes de escribir código, comparé las ventajas y desventajas de tres enfoques posibles; la diferencia es muy clara:

| Enfoque | Estrategia principal | Ventajas | Punto débil crítico |
| :--- | :--- | :--- | :--- |
| **Mutex global para Chrome** | Añadir un bloqueo por archivo en el Hook para permitir solo una sesión invocando Chrome MCP a la vez | Implementación más sencilla | Si la sesión A depura una página en un flujo largo, la sesión B queda bloqueada y choca fácilmente con el timeout del Hook |
| **Una instancia de Chrome por sesión** | Asignar dinámicamente un puerto de depuración y un Profile independiente por sesión | Aislamiento total | Se pierden todas las sesiones iniciadas (cookies), la memoria se multiplica y la extensión de agrupación de pestañas de la [entrega 2](/es/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) pierde sentido |
| **Protección de concurrencia por capas (adoptada)** | **Instancia compartida de Chrome + guardrails de propiedad de pestañas en el proxy + bloqueo de robo de foco; mutex por arrendamiento entre sesiones para teclado y ratón físicos** | Conserva el estado de inicio de sesión compartido, paralelismo real multisesión, cero interferencias accidentales y cero memoria adicional | Requiere actualizar el script de carga diferida a un proxy JSON-RPC bidireccional |

El principio subyacente es sencillo: **todo lo que pueda aislarse por granularidad de recurso (pestañas del navegador) debe aislarse para trabajar en paralelo; solo los recursos físicos inherentemente únicos a nivel global (ratón, teclado y foco de ventana) deben serializarse con un bloqueo.**

---

## 2. Al revisar el código de `chrome-devtools-mcp`, esquivé la mayor trampa de `pageId`

Al principio estuve a punto de tomar un atajo: dado que en `chrome-devtools-mcp` herramientas como `click`, `navigate_page` y `close_page` reciben explícitamente un `pageId`, y yo ya tenía activado `--backgroundNewPages`, ¿no bastaría con guardar ese `pageId` en un archivo de bloqueo compartido?

Al inspeccionar por si acaso el código de `McpContext.js` en `chrome-devtools-mcp` (v1.14.0), me dio un escalofrío: **`pageId` no es en absoluto un identificador global, sino un contador local que cada subproceso MCP incrementa de forma independiente empezando desde 1 (`let nextPageId = 1`).**

Esto implica que:
- La sesión A y la sesión B arrancan cada una su propio subproceso `chrome-devtools-mcp`;
- El `pageId: 2` que ve la sesión A puede ser un panel de administración, mientras que el `pageId: 2` que ve la sesión B puede ser una página de documentación;
- Si se utiliza el `pageId` local directamente para registrar la propiedad entre procesos, la defensa no solo falla, sino que bloquea con precisión quirúrgica a la sesión equivocada.

El identificador verdaderamente único y estable entre procesos es el **`targetId`** que devuelve `GET http://127.0.0.1:9223/json/list` mediante **CDP** (Chrome DevTools Protocol, el protocolo de depuración subyacente de Chrome). Por tanto, el aislamiento multisesión exige una capa de mapeo: **cada proceso proxy mantiene en memoria `local_page_id ↔ targetId`, mientras que el archivo de bloqueo compartido en disco almacena únicamente el registro global `targetId → owner_pid`.**

---

## 3. Actualizar el script de carga diferida a un proxy MCP bidireccional

En la [entrega 2](/es/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/), `~/.gemini/bin/chrome-devtools-mcp-lazy.py` era únicamente un reenviador unidireccional de `stdin` (interceptaba la primera llamada `tools/call` para lanzar Chrome y heredaba `stdout` directamente sin inspeccionarlo). Para leer la lista de páginas en las respuestas MCP e interceptar accesos no autorizados, lo actualicé a un **proxy stdio JSON-RPC bidireccional** (el hilo principal lee `stdin` y un hilo en segundo plano `pump_stdout` lee el `stdout` del subproceso).

El flujo completo de los guardrails de concurrencia multisesión es el siguiente:

{% mermaid %}
sequenceDiagram
    participant A as Sesión AGY A (Proxy PID 101)
    participant B as Sesión AGY B (Proxy PID 202)
    participant REG as .tab-owners.json (flock)
    participant CDP as Chrome CDP /json/list

    A->>CDP: Captura snapshot before_ids antes de new_page
    A->>CDP: Tras crear la pestaña calcula la diferencia → targetId=T1
    A->>REG: Adquiere flock y reclama T1 → owner_pid=101
    B->>CDP: list_pages obtiene páginas y mapea local_id ↔ targetId
    B->>REG: Consulta propiedad y limpia PIDs muertos / pestañas cerradas
    Note over B: Añade anotación a la respuesta:<br/>T1 [owned by another active session - DO NOT TOUCH]
    B->>B: Si el modelo intenta click/close en T1 → el proxy cortocircuita y devuelve isError: true
    Note over B: El Chrome MCP subyacente recibe 0 llamadas no autorizadas
{% endmermaid %}

La implementación se apoya en 4 detalles clave, todos construidos solo con la biblioteca estándar de Python (`fcntl.flock` en Linux/macOS y cambio automático a `msvcrt.locking` en Windows):

### 1. Tabla de propiedad con bloqueo por archivo + limpieza automática contra bloqueos zombi

La tabla compartida reside dentro del directorio del Profile de depuración (`~/.local/share/chrome-mcp-profile/.tab-owners.json`), acompañada de `.tab-owners.lock`. Antes de cada lectura o escritura se ejecutan dos pasadas de limpieza automática:
- Comprobar con `os.kill(pid, 0)` si el proceso propietario sigue vivo, liberando de inmediato cualquier sesión ya finalizada;
- Contrastar con el conjunto activo actual de CDP `/json/list` y eliminar al paso las pestañas ya cerradas.

### 2. Reclamación por diferencia en `new_page` + doble barrera blanda y dura en `list_pages`

- **Reclamación**: antes de reenviar una petición `new_page`, el proxy consulta `/json/list` y guarda `before_ids`; al recibir la respuesta exitosa, vuelve a consultar y calcula la diferencia para reclamar con precisión el nuevo `targetId` y vincularlo al `local_page_id` de su proceso.
- **Aviso blando**: `pump_stdout` intercepta el texto de respuesta que contiene `## Pages`, añade `[yours]` a las pestañas propias y `[owned by another active session - DO NOT TOUCH]` a las pestañas de otras sesiones activas para que el modelo vea claramente el límite.
- **Bloqueo duro**: si el modelo ignora el aviso e intenta invocar `click`, `fill`, `navigate_page`, `close_page` o cualquier otra herramienta sobre un `pageId` perteneciente a otra sesión activa, la capa del proxy intercepta y cortocircuita la llamada devolviendo un error MCP:

```python
# Bloque principal de interceptación de chrome-devtools-mcp-lazy.py (simplificado y saneado)
page_id = arguments.get("pageId")
if isinstance(page_id, int) and tool_name not in {"new_page", "list_pages"}:
    blocking_pid = registry.check_blocking_owner(page_id)
    if blocking_pid is not None:
        write_client(
            {
                "jsonrpc": "2.0",
                "id": msg.get("id"),
                "result": {
                    "isError": True,
                    "content": [
                        {
                            "type": "text",
                            "text": (
                                f"Blocked: pageId {page_id} is owned by another active AGY session "
                                f"(pid {blocking_pid}). Use one of your own tabs or call new_page to open a separate tab."
                            ),
                        }
                    ],
                },
            }
        )
        continue
```

{% note info %}
**Paso libre deliberado para «pestañas sin propietario»**: si abres manualmente una pestaña en el Chrome de depuración (por ejemplo, para iniciar sesión o resolver un captcha a mano antes de ceder el control a AGY), esa pestaña no tiene un PID asignado en `.tab-owners.json`, así que cualquier sesión puede operarla con normalidad sin romper la colaboración humano-agente.
{% endnote %}

### 3. Suprimir el robo de foco en `select_page`

Incluso con `--backgroundNewPages` habilitado, el modelo puede enviar `bringToFront: true` al cambiar de pestaña con `select_page`, trayendo toda la ventana de Chrome al frente de la pantalla. La capa proxy fuerza directamente ese parámetro a `false`:

```python
allow_focus = os.environ.get("AGY_CHROME_ALLOW_FOCUS", "0") == "1"
if tool_name == "select_page" and not allow_focus and arguments.get("bringToFront"):
    arguments["bringToFront"] = False
    modified = True
```

Si en algún caso puntual realmente necesitas traer el navegador al primer plano, basta con establecer temporalmente `AGY_CHROME_ALLOW_FOCUS=1`.

---

## 4. Mutex para entrada física de escritorio: análisis léxico + cola por arrendamiento (lease)

Las pestañas del navegador pueden aislarse y ejecutarse en paralelo, pero **el ratón físico, el teclado, el portapapeles y los comandos de control de ventanas del escritorio** (`xdotool`, `ydotool`, `wmctrl`, `xclip`, `scrot`, `osascript`, `pyautogui`/`pynput`, etc.) son únicos en toda la máquina; si dos sesiones los lanzan simultáneamente, se pisarán el cursor y las pulsaciones.

Para resolverlo añadí un script de Hook independiente en `~/.gemini/config/hooks/ui-action-state.py`, consolidando «detección de acciones de UI + exclusión mutua del escritorio físico + actualización de la barra de título» en una utilidad ligera (alrededor de **25 ms** medidos por invocación):

### 1. Análisis léxico del encabezado del comando para erradicar falsos positivos como `grep xdotool`

Nunca conviene usar una simple expresión regular de subcadena sobre `CommandLine`; de lo contrario, pedirle al agente que ejecute `grep -n xdotool title.py` o `echo "xdotool"` se detectaría erróneamente como «manipulando el escritorio».

El script emplea `shlex.shlex(..., punctuation_chars=";&|(){}\n")` para segmentar cada subcomando por separadores de sentencia, elimina envoltorios prefijo como `env`, `sudo`, `timeout` o `nice`, y **comprueba únicamente el nombre real del ejecutable invocado** (descomponiendo además de forma recursiva `bash -c "..."` y `python3 -c "import pyautogui; ..."`):

```python
# Ejemplos que coinciden:
#   xdotool mousemove 100 200
#   env DISPLAY=:0 timeout 5 wmctrl -a Chrome
#   python3 -c "import pyautogui; pyautogui.click()"
#
# Ejemplos permitidos sin falsos positivos:
#   grep -n xdotool ~/.gemini/config/hooks/ui-action-state.py
#   echo "don't run xdotool"
```

### 2. Exclusión mutua por arrendamiento para teclado y ratón físicos (sin encolar llamadas a Chrome)

- Al detectar `chrome` / `browser`: solo escribe el archivo de estado de UI de la sesión, **sin adquirir bloqueo**, para que múltiples sesiones corran a máxima velocidad en paralelo.
- Al detectar `desktop`: solicita el arrendamiento `/tmp/agy-ui-action/desktop-input.lease` (protegido por un archivo `.lock`):
  - Si el bloqueo está libre, pertenece ya a la misma sesión (reentrada) o el arrendamiento superó el TTL de 60 segundos (protección contra interbloqueos por caída): se concede y deja pasar de inmediato;
  - Si está ocupado por otra sesión: espera en un bucle con backoff hasta un máximo de **20 segundos**; si lo obtiene continúa, y si vence el plazo devuelve `{"decision": "deny", "reason": "..."}` indicando que reintente más tarde;
  - Los Hooks `PostToolUse` y `Stop` liberan automáticamente el arrendamiento.

### 3. Montaje desacoplado en `hooks.json`

Sin tocar las reglas existentes `deny-docker` ni `title-waiting-choice`, basta con añadir un bloque independiente `"title-ui-action"`:

```json
{
  "title-ui-action": {
    "PreToolUse": [
      {
        "matcher": ".*mcp.*|browser_.*|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ui-action-state.py start",
            "timeout": 25
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": ".*mcp.*|browser_.*|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ui-action-state.py end",
            "timeout": 5
          }
        ]
      }
    ],
    "Stop": [
      {
        "type": "command",
        "command": "python3 ~/.gemini/config/hooks/ui-action-state.py clear",
        "timeout": 5
      }
    ]
  }
}
```

Aquí se evita deliberadamente un patrón global `.*` para excluir llamadas de altísima frecuencia como `read_file`, `edit_file` y `write_file`; así se captura con fiabilidad `call_mcp_tool` de `chrome-devtools` sin ralentizar el ritmo habitual de edición de código.

---

## 5. Sexto color de estado `🟠` y ventana de retención anti-parpadeo de 15 segundos

El script `~/.gemini/antigravity-cli/title.py` de la [entrega 1](/es/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/) contaba originalmente con 5 indicadores de estado; ahora asciende oficialmente a una **máquina de estados de 6 colores**:

| Prioridad | Indicador | Condición de activación | Significado (sabes de un vistazo si requiere atención) |
| :-: | :-: | :--- | :--- |
| 1 | `🔴` | `agent_state == "error"` | Se produjo un error; requiere intervención |
| 2 | `🔵` | Existe la marca `ask_question` y no está `idle` | Está esperando tu decisión en una pregunta de opción múltiple |
| 3 | `🟡` | `tool_confirmation_pending == true` | Esperando aprobación de comando o herramienta |
| 4 | **`🟠`** | **En ejecución con acción de UI activa (incl. ventana de 15 s)** | **Esta sesión está operando el navegador o la interfaz del escritorio** |
| 5 | `🟣` | `is_busy` (ejecutando / subagentes / tareas en segundo plano) | Razonando, editando código o ejecutando comandos normales |
| 6 | `🟢` | `idle` | Inactivo y listo |

### ¿Por qué añadir una ventana de retención anti-parpadeo de 15 segundos?

Al controlar un navegador en la práctica, las acciones llegan en «pulsos discretos»: una llamada `click` dura apenas 200 ms → el modelo dedica 4 segundos a analizar la instantánea → luego invoca `fill` durante otros 300 ms.

Si `PostToolUse` borrara el archivo de estado nada más terminar, la barra de título parpadearía frenéticamente entre `🟠` y `🟣`, convirtiéndose en ruido visual.

Por ello dividí la transición de estado en tres fases:
1. **`PreToolUse` (`start`)**: escritura atómica de `{"active": true, "ts": now, "kind": "chrome"}` → cambia al instante a `🟠`;
2. **`PostToolUse` (`end`)**: **no elimina el archivo**, sino que lo actualiza atómicamente a `{"active": false, "ts": now, "kind": "chrome"}` → `title.py` mantiene `🟠` durante **15 segundos** cuando `active: false`, de modo que el indicador permanece naranja estable durante secuencias continuas en el navegador y vuelve suavemente a `🟣` pasados 15 segundos de inactividad de UI;
3. **Doble salvaguarda contra estados colgados**:
   - Si `active: true` supera los **180 segundos**, se considera atascado y revierte automáticamente a `🟣`;
   - El Hook `Stop` borra de inmediato el archivo de estado y, además, en cuanto `title.py` detecta `idle` (`not is_busy`), fuerza el cambio a `🟢`, evitando por completo que el indicador se quede en naranja tras finalizar la tarea.

```python
# Lógica principal de decisión de title.py
UI_HOLD_SECONDS = 15.0
UI_ACTIVE_STALE_SECONDS = 180.0

def is_ui_action_active(state_key: str) -> bool:
    state_file = UI_STATE_DIR / f"{state_key}.json"
    if not state_file.is_file():
        return False
    info = json.loads(state_file.read_text(encoding="utf-8"))
    age = time.time() - float(info["ts"])
    if age < -5.0:
        return False
    if info.get("active") is True:
        return age < UI_ACTIVE_STALE_SECONDS
    return age < UI_HOLD_SECONDS
```

---

## 6. Dos problemas reales cazados antes de pasar a producción

Nunca des un cambio por bueno solo porque «tiene buena pinta»: esta vez escribí pruebas automatizadas de concurrencia con dos procesos y una prueba real de extremo a extremo con `agy -p`, y aparecieron al instante dos fallos bien escondidos:

### Problema 1: el proxy se quedaba colgado al recibir `SIGTERM`, dejando registros de propiedad zombi

En la prueba automatizada de dos procesos, tras levantar dos instancias reales de `chrome-devtools-mcp-lazy.py` (sesión A y sesión B) y ejecutar `terminate()` (`SIGTERM`) sobre la sesión B, la prueba se bloqueó hasta lanzar `subprocess.TimeoutExpired`.

La causa raíz resultó ser un clásico:
- `forward_signal()` en el proxy reenviaba `SIGTERM` al subproceso `chrome-devtools-mcp`, **pero el hilo principal seguía bloqueado indefinidamente en `sys.stdin.buffer.readline()`**;
- Como el proceso padre de la prueba aún no había cerrado el pipe de `stdin`, el hilo principal nunca despertaba, por lo que `registry.release_all_mine()` y la limpieza del subproceso dentro del bloque `finally:` jamás llegaban a ejecutarse.

La corrección fue mínima y limpia: añadir `raise SystemExit(128 + signum)` en `forward_signal` para interrumpir la lectura bloqueante del hilo principal, entrar al bloque `finally`, liberar todas las pestañas reclamadas y rematar el subproceso con `wait(timeout=2.0)` + `kill()` como respaldo:

```python
def forward_signal(signum: int, _frame: object) -> None:
    if proc.poll() is None:
        try:
            proc.send_signal(signum)
        except ProcessLookupError:
            pass
    raise SystemExit(128 + signum)
```

Al volver a ejecutar la prueba de concurrencia de dos procesos, el cierre pasó a tardar milisegundos y las entradas en `.tab-owners.json` se limpiaron al instante.

### Problema 2: tras editar `hooks.json` y probar en la sesión actual, ¿por qué no se encendía el indicador?

Nada más modificar los cuatro archivos, ejecuté `list_pages` de `chrome-devtools` dentro de la **misma sesión que ya estaba en marcha**, esperando ver la barra de título ponerse naranja... pero no ocurrió nada; ni siquiera se creó el directorio `/tmp/agy-ui-action/`.

Al investigar confirmé un detalle clave del ciclo de vida de AGY CLI: **`hooks.json` y los procesos proxy MCP se cargan al arrancar `agy`; una sesión que ya está corriendo no recarga en caliente nuevos Hooks.**

La verificación fue directa: lancé una sesión nueva e independiente con `agy -p` (apuntando a un `AGY_UI_STATE_DIR` temporal) e invoqué `list_pages`, observando inmediatamente todo el ciclo:
- `PreToolUse` → escribe `conv-<hash>.json` (`active: true`)
- `PostToolUse` → actualiza a `{"active": false, "ts": ..., "kind": "chrome"}`
- `Stop` → limpia el archivo al cerrar la sesión, con 0 residuos

Por último, sincronicé todo el conjunto de cambios hacia mi repositorio privado de respaldo usando el `sync.py push` configurado en la [entrega 4](/es/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/), de modo que al cambiar de equipo o reinstalar basta un único `./init.sh` para restaurarlo todo.

---

## Resumen

Con esto queda cubierta la última brecha para ejecutar `agy` CLI en paralelo desde múltiples paneles de terminal:

- **Paralelismo real multisesión en Chrome**: mantiene las sesiones iniciadas compartidas sin desconexiones, aplica aislamiento de propiedad por pestaña y bloqueo duro mediante CDP `targetId` + bloqueo por archivo, suprime el robo de foco de `bringToFront` y deja libres las pestañas sin propietario abiertas manualmente por el usuario;
- **Entrada física de escritorio sin colisiones**: el análisis léxico evita falsos disparos por comandos como `grep`, y el mutex por arrendamiento entre sesiones gestiona automáticamente la cola, el rechazo por timeout y el TTL contra interbloqueos;
- **Estado visible de un vistazo en la barra de título**: el nuevo sexto color **`🟠`** con ventana anti-parpadeo de 15 segundos permite distinguir de reojo qué panel está razonando (`🟣`), cuál espera tu decisión (`🔵`) y cuál está operando el navegador o el escritorio (`🟠`).

---

## Navegación de la serie

- Anterior: [Respaldo del entorno local de AGY, adaptación multiplataforma e inicialización en un solo comando](/es/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
- Siguiente: [De configuración local a ingeniería entre máquinas: puerta de calidad sub-segundo en Stop, arquitectura de tres plugins y activación bajo demanda](/es/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)
- Índice: [Google Antigravity (AGY) Ingeniería en Práctica · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Serie base: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
