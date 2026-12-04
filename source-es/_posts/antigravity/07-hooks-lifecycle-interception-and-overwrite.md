---
title: "Hooks: interceptación del ciclo de vida y reescritura de parámetros con hooks.json"
date: 2026-11-28 18:40:00
updated: 2026-11-28 18:40:00
tags:
  - Antigravity
  - Gemini
  - Hooks y Automatización
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 7
description: "Análisis detallado de hooks.json en Google Antigravity: los 6 eventos del ciclo de vida, el protocolo stdio en camelCase, el bloqueo y la reescritura shallow overwrite en PreToolUse, la prevención de bucles infinitos con continuationActive en Stop y scripts reales listos para usar."
cover: /img/antigravity/07-hooks-cover.webp
---

Nada más cerrar el último problema real de `#05 Rules`, el siguiente tema ineludible es `hooks.json`.

Por muy estrictas que sean tus Rules, en esencia siguen siendo **restricciones blandas** insertadas en el prompt. En cuanto el contexto se alarga o se encadenan muchas llamadas a herramientas, el modelo puede olvidar igualmente aquella frase final de «prohibido terminantemente `git push --force`», o ejecutar un `pytest` sin argumentos que inunde el contexto con miles de líneas de traza de error.

Los **Lifecycle Hooks** de Antigravity existen precisamente para cubrir todo aquello que «no puede depender de la buena voluntad del modelo». En lugar de negociar con el modelo, se insertan directamente en puntos de control fijos del bucle de ejecución del agente: en cada fase determinada, el runtime pasa el contexto de forma **síncrona y bloqueante** por `stdin` a tu script externo y, a partir del JSON devuelto por `stdout`, decide si permite la operación, la bloquea de raíz, reescribe sus parámetros o devuelve al agente al bucle para que arregle las pruebas antes de terminar.

<!-- more -->

---

## 1. ¿Dónde colocar el archivo de configuración y cómo organizarlo?

Todos los Hooks se centralizan en un único archivo `hooks.json`, que puede ubicarse en tres lugares distintos según el alcance deseado:

| Ubicación | Alcance | Usos habituales |
| :--- | :--- | :--- |
| `.agents/hooks.json` | Proyecto actual (se puede subir a Git) | Bloqueo compartido de comandos peligrosos, lint automático y puertas de verificación antes de entregar cambios |
| `~/.gemini/config/hooks.json` | Todos los espacios de trabajo locales | Registros (logs) de auditoría personal global y guardrails de seguridad transversales |
| `plugins/<name>/hooks.json` | Mientras el plugin correspondiente esté habilitado | Scripts de validación y protección empaquetados y distribuidos junto con un plugin |

{% note warning %}
**Problema crítico en directorios de plugins**: al descubrir plugins en tiempo de ejecución, el sistema lee estrictamente `<plugin_dir>/hooks.json` en la raíz del plugin. Aunque al importar extensiones puras de Gemini CLI (`gemini-extension.json`) o Claude Code (`.claude-plugin/plugin.json`) mediante `agy plugin import` (o `install`) el instalador traslada `hooks/hooks.json` a la raíz del plugin, los **plugins nativos de Antigravity** (los que contienen `plugin.json`, `.antigravity-plugin/plugin.json`, `.gemini-plugin/plugin.json` o se cargan mediante `plugins.json`) no realizan ese traslado: debes colocar `hooks.json` directamente en la raíz del plugin.
{% endnote %}

### 1. Estructura del archivo y reglas de fusión

El nivel superior de `hooks.json` es un objeto JSON donde **cada clave de primer nivel es un nombre de hook definido por ti**, bajo el cual se registran los manejadores agrupados por nombre de evento:

```json
{
  "safety-gate": {
    "enabled": true,
    "PreToolUse": [
      {
        "matcher": "run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ./scripts/pre-tool-guard.py",
            "timeout": 10
          }
        ]
      }
    ]
  },
  "post-lint": {
    "PostToolUse": [
      {
        "matcher": "edit_file|write_file",
        "hooks": [
          {
            "command": "./scripts/post-tool-lint.sh",
            "timeout": 15
          }
        ]
      }
    ]
  },
  "stop-test-gate": {
    "enabled": false,
    "Stop": [
      {
        "type": "command",
        "command": "./scripts/stop-test-gate.sh",
        "timeout": 25
      }
    ]
  }
}
```

Hay varios detalles de esta configuración que conviene no pasar por alto:
- **Interruptor temporal**: añadir `"enabled": false` en el nivel del hook con nombre desactiva de golpe todo ese grupo de manejadores sin tener que borrar configuración durante la depuración.
- **Fusión desde múltiples orígenes**: si varios hooks con nombre procedentes del proyecto, de la configuración global o de distintos plugins escuchan el mismo evento, se combinan y se **ejecutan secuencialmente en orden**.
- **Modo de ejecución y tiempo de espera**: actualmente los manejadores solo admiten `"type": "command"` (puede omitirse, ya que `"command"` es el valor por defecto). En Unix se ejecuta mediante `sh -c` y en Windows mediante `cmd /c`; `~` se expande automáticamente al directorio personal y el valor predeterminado de `timeout` es de **30 segundos**.

### 2. Directorio de trabajo y variables de entorno de plugins (error frecuente)

Cuando arranca el subproceso de un hook, **su directorio de trabajo es el directorio donde se encuentra `hooks.json`** (por ejemplo, `.agents/` o `plugins/<name>/`), y no el directorio del proyecto en el que está operando el agente. Precisamente por eso en el ejemplo anterior podemos escribir directamente `./scripts/pre-tool-guard.py` apuntando al script vecino; sin embargo, si el script necesita leer archivos del repositorio o ejecutar `git` o `pytest`, debe tomar el campo `cwd` del JSON recibido por `stdin`.

Si el hook se distribuye dentro de un plugin, el runtime inyecta además dos variables de entorno en el subproceso:
- `PLUGIN_ROOT`: ruta del directorio raíz del plugin;
- `PLUGIN_DATA`: directorio de datos persistentes del plugin instalado (la misma ruta que reciben los servidores MCP incluidos en el plugin).

Ten en cuenta que **no se expanden como plantillas dentro de la cadena `command`**, sino que son variables de entorno estándar del subproceso. Para referenciar scripts incluidos en el plugin usa rutas relativas, y para apuntar al directorio de caché persistente deja que el shell resuelva la variable, por ejemplo:

```json
{
  "command": "./hooks/check.sh --cache \"$PLUGIN_DATA\""
}
```

---

## 2. Los 6 eventos del ciclo de vida y la cadena de ejecución

Antigravity expone un total de **6 eventos del ciclo de vida**. A nivel estructural se dividen en dos categorías: los **eventos a nivel de herramienta** (`PreToolUse` / `PostToolUse`) utilizan una estructura agrupada (*Grouped*), que exige envolver los manejadores con `matcher` y un array `hooks`; los otros **4 eventos a nivel de bucle** utilizan una estructura plana (*Flat*), donde se coloca directamente el array de objetos manejadores.

![Mapa de los 6 eventos del ciclo de vida de Antigravity Hooks y la cadena de decisión e interceptación](/img/antigravity/07-hooks-lifecycle-map.webp)

Veamos primero una tabla compacta que sirve como referencia rápida al escribir configuraciones:

| Evento | Momento de disparo | Estructura y Matcher | Entrada clave / Capacidades de control en salida |
| :--- | :--- | :--- | :--- |
| `SessionStart` | Una sola vez al iniciar una nueva sesión | Flat (sin matcher) | Solo metadatos comunes → devuelve `injectSteps` para inyectar avisos de arranque |
| `PreInvocation` | Antes de cada solicitud al modelo | Flat (sin matcher) | Incluye `invocationNum`/`initialNumSteps` → `injectSteps`, `terminationBehavior: "terminate"` |
| `PreToolUse` | Antes de ejecutar una herramienta concreta | Grouped (expresión regular `matcher`) | Incluye `toolCall`/`stepIdx` → `decision` (`allow`/`deny`/`ask`/`force_ask`), `reason`, `permissionOverrides`, `overwrite` |
| `PostToolUse` | Después de finalizar una herramienta concreta | Grouped (expresión regular `matcher`) | Incluye el mismo `toolCall.id` y `error` en caso de fallo → devuelve un objeto vacío `{}` |
| `PostInvocation` | Al concluir la ronda actual de llamadas a herramientas | Flat (sin matcher) | Igual que `PreInvocation` → `injectSteps`, `terminationBehavior` (`"force_continue"` / `"terminate"`) |
| `Stop` | Justo antes de finalizar el bucle de ejecución | Flat (sin matcher) | Incluye `executionNum`/`terminationReason`/`fullyIdle`/`continuationActive` → `decision: "continue"` + `reason` |

Si situamos los 6 eventos dentro de un turno del bucle de ejecución del agente, el flujo completo de interceptación y reanudación queda totalmente claro:

{% mermaid %}
flowchart TD
    S["SessionStart (inicio de nueva sesión)"] --> PRE_INV["PreInvocation (antes de invocar al modelo)"]
    PRE_INV -->|"terminationBehavior: terminate"| STOP
    PRE_INV -->|"continuar (puede incluir injectSteps)"| MODEL["El modelo razona y genera respuesta o llamadas a herramientas"]
    MODEL -->|"sin llamadas a herramientas (NO_TOOL_CALL)"| STOP["Stop (verificación previa a la salida)"]
    MODEL -->|"invoca una herramienta"| PRE_TOOL["PreToolUse (coincidencia de matcher)"]
    PRE_TOOL -->|"deny"| FEEDBACK["El resultado de bloqueo se devuelve al modelo"]
    PRE_TOOL -->|"allow / ask / force_ask + overwrite opcional"| TOOL["Ejecución de herramienta (con parámetros reescritos)"]
    TOOL --> POST_TOOL["PostToolUse (mismo toolCall.id + error)"]
    FEEDBACK --> POST_INV["PostInvocation (fin de la ronda de herramientas)"]
    POST_TOOL --> POST_INV
    POST_INV -->|"terminate"| STOP
    POST_INV -->|"continuar / force_continue"| PRE_INV
    STOP -->|"continuationActive == true o distinto de NO_TOOL_CALL"| END["Finaliza el turno y responde al usuario"]
    STOP -->|"decision: continue + reason"| PRE_INV
{% endmermaid %}

Hay un par de campos que rara vez se usan en el día a día, pero resultan sumamente útiles en escenarios concretos:
- **`injectSteps` en `PreInvocation` admite 3 tipos válidos** (`ephemeralMessage` está obsoleto y ya no se recomienda):
  1. `{"systemMessage": {"systemMessage": "...", "metadata": {...}}}`: queda persistido en la traza de la conversación; el valor debe ser un objeto anidado y no una cadena simple. Si solo quieres **mostrar un bloque Markdown en línea directamente al usuario sin enviárselo al modelo**, coloca el contenido en `metadata.user_markdown` y deja `systemMessage` como `""`.
  2. `{"userMessage": "..."}`: inyecta un mensaje de usuario (cadena simple).
  3. `{"errorMessage": {"userMessage": "..."}}`: muestra un error al usuario sin enviarlo al modelo; en modo no interactivo `-p` marca el turno como fallido con un código de salida distinto de cero, pero por sí solo **no** detiene el bucle. Si quieres abortar de inmediato, debes devolver además `"terminationBehavior": "terminate"`.
- **Enumeración `terminationReason` de `Stop`**: proviene de `ExecutorTerminationReason` eliminando el prefijo `EXECUTOR_TERMINATION_REASON_`, e incluye `NO_TOOL_CALL`, `MAX_INVOCATIONS`, `MAX_FORCED_INVOCATIONS`, `MAX_TOKEN_BUDGET_EXCEEDED`, `ERROR`, `USER_CANCELED`, `TERMINAL_STEP_TYPE`, `TERMINAL_CUSTOM_HOOK` e `INJECTED_RESPONSE`. Al escribir scripts de puertas de verificación debes comprobar siempre este campo para no forzar la continuación tras un `Ctrl+C` manual del usuario (`USER_CANCELED`) o un fallo previo (`ERROR`).

---

## 3. Tres detalles clave del protocolo Stdin / Stdout

El mecanismo de comunicación de todos los hooks es minimalista: el runtime escribe un JSON en `stdin` y el script devuelve otro JSON en `stdout`. Sin embargo, al escribir los primeros scripts es muy fácil tropezar con estos 3 detalles del protocolo.

### 1. Todas las claves van en camelCase (codificación protojson)

El `stdin` de cualquier evento incluye siempre este conjunto de campos comunes:

```json
{
  "conversationId": "ec33ebf9-0cba-4100-8142-c61503f6c587",
  "workspacePaths": ["/home/user/demo-app"],
  "transcriptPath": "/home/user/.gemini/antigravity-cli/brain/ec33ebf9-0cba-4100-8142-c61503f6c587/.system_generated/logs/transcript.jsonl",
  "artifactDirectoryPath": "/home/user/.gemini/antigravity-cli/brain/ec33ebf9-0cba-4100-8142-c61503f6c587",
  "modelName": "auto",
  "lastUserInput": "Fix the failing unit test",
  "hookEventName": "PreToolUse",
  "cwd": "/home/user/demo-app"
}
```

Quien viene de escribir Hooks en Claude Code y consulta por inercia `.tool_name`, `.hook_event_name` o `.session_id` obtendrá directamente `null`: el payload de Antigravity utiliza codificación protojson y **todas sus claves están en camelCase** (por ejemplo, `conversationId`, `stepIdx`, `toolCall`, `hookEventName`). La única excepción son los `args` internos de ciertas herramientas (como `CommandLine` en `run_command`), que conservan las mayúsculas y minúsculas del esquema propio de la herramienta.

### 2. `transcriptPath` y `artifactDirectoryPath` varían según el punto de entrada

Dentro del mismo proyecto, el directorio de producto incluido en ambas rutas cambia según desde qué cliente ejecutes el agente:

| Punto de entrada | Directorio de producto en la ruta |
| :--- | :--- |
| `agy` CLI | `antigravity-cli/` |
| Aplicación de escritorio Antigravity 2.0 | `antigravity/` |
| Antigravity IDE | `antigravity-ide/` |

Por lo tanto, si tu script necesita leer el `transcript.jsonl` de la sesión actual o guardar informes en el directorio de artefactos, usa directamente los valores `transcriptPath` y `artifactDirectoryPath` que llegan por `stdin` en lugar de construir a mano `~/.gemini/antigravity/...`.

### 3. Reglas de coincidencia de `matcher` y origen de los nombres de herramienta

En `PreToolUse` y `PostToolUse`, `matcher` es una expresión regular que se evalúa contra el nombre de la herramienta (obtenido a partir del tipo de paso interno eliminando el prefijo `CORTEX_STEP_TYPE_` y pasando el resto a minúsculas):

- `"*"` o `""`: coincide con todas las herramientas;
- `"run_command"`: coincidencia exacta con la herramienta de ejecución de comandos de terminal;
- `"run_command|read_file"`: coincide con cualquiera de las dos;
- `"browser_.*"`: coincidencia por prefijo mediante expresión regular para todas las herramientas de navegador.

---

## 4. Tres scripts prácticos de alta frecuencia (con salidas verificadas en local)

Un hábito de depuración muy práctico al desarrollar scripts de hooks es evitar lanzar conversaciones completas para probar a ciegas: basta con alimentar un payload simulado mediante `echo '{...}' | ./script`, comprobar que `stdout` produce JSON válido y que los registros (logs) en `stderr` son correctos, y solo entonces registrar el script en `.agents/hooks.json`.

![Prueba real de stdin/stdout para bloqueo/reescritura en PreToolUse y prevención de bucles infinitos en Stop](/img/antigravity/07-hooks-protocol-demo.webp)

### Caso práctico 1: bloqueo de comandos peligrosos y reescritura con `overwrite` en `PreToolUse`

Esta es una barrera dura que configuro siempre en mis proyectos; un único script resuelve tres necesidades a la vez:
1. Si detecta `rm -rf /` o `git push --force`: devuelve `deny` y bloquea la ejecución de inmediato;
2. Si detecta `git push` / `kubectl apply` / `npm publish`: devuelve `force_ask`, **ignorando** cualquier autorización previa en caché de «Always Allow» para exigir confirmación manual cada vez;
3. Si detecta una ejecución simple de `pytest` sin el parámetro `--tb=`: devuelve `allow` + `overwrite` añadiendo automáticamente `--tb=short -q`, evitando que trazas interminables desborden el contexto.

Guárdalo en `.agents/scripts/pre-tool-guard.py`:

```python
#!/usr/bin/env python3
import json
import re
import sys

payload = json.load(sys.stdin)
tool = payload.get("toolCall", {})
args = tool.get("args", {})
cmd = args.get("CommandLine", "")
cwd = payload.get("cwd", "")

# 1. Bloquear directamente comandos de alto riesgo
DENY_PATTERNS = [
    (r"(^|[;&|]\s*)rm\s+-rf\s+(/|~|\$HOME|\*)(\s|$)", "Prohibido ejecutar rm -rf sobre el directorio raíz, el directorio personal o comodines"),
    (r"\bgit\s+push\b.*(--force|-f\b)", "Prohibido ejecutar git push --force directamente; verifica primero la política de protección de ramas"),
]
for pattern, reason in DENY_PATTERNS:
    if re.search(pattern, cmd):
        print(f"[pre-tool-guard] DENY step={payload.get('stepIdx')} cwd={cwd} cmd={cmd}", file=sys.stderr)
        print(json.dumps({"decision": "deny", "reason": reason}, ensure_ascii=False))
        sys.exit(0)

# 2. Exigir confirmación manual para operaciones de alto impacto (ignorando la caché de Always Allow)
if re.search(r"\b(git\s+push|kubectl\s+apply|npm\s+publish)\b", cmd):
    print(json.dumps({
        "decision": "force_ask",
        "reason": f"Se detectó un comando con efectos secundarios externos; requiere confirmación manual cada vez: {cmd}"
    }, ensure_ascii=False))
    sys.exit(0)

# 3. Reescritura segura de parámetros (shallow top-level overwrite)
if re.match(r"^\s*pytest(\s|$)", cmd) and "--tb=" not in cmd:
    rewritten = f"{cmd.strip()} --tb=short -q"
    print(f"[pre-tool-guard] OVERWRITE: {cmd!r} -> {rewritten!r}", file=sys.stderr)
    print(json.dumps({
        "decision": "allow",
        "overwrite": {"CommandLine": rewritten}
    }, ensure_ascii=False))
    sys.exit(0)

print(json.dumps({"decision": "allow"}))
```

Probando directamente tres entradas por `stdin` en local, el resultado es el siguiente:

```bash
# 1) Coincide con force push de alto riesgo -> deny
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":12,"toolCall":{"id":"toolu_01","name":"run_command","args":{"CommandLine":"git push origin main --force"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
[pre-tool-guard] DENY step=12 cwd=/home/user/demo-app cmd=git push origin main --force
{"decision": "deny", "reason": "Prohibido ejecutar git push --force directamente; verifica primero la política de protección de ramas"}

# 2) Coincide con pytest sin argumentos -> allow + overwrite
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":15,"toolCall":{"id":"toolu_02","name":"run_command","args":{"CommandLine":"pytest tests/api"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
[pre-tool-guard] OVERWRITE: 'pytest tests/api' -> 'pytest tests/api --tb=short -q'
{"decision": "allow", "overwrite": {"CommandLine": "pytest tests/api --tb=short -q"}}

# 3) push normal -> force_ask
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":18,"toolCall":{"id":"toolu_03","name":"run_command","args":{"CommandLine":"git push origin feat/hooks"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
{"decision": "force_ask", "reason": "Se detectó un comando con efectos secundarios externos; requiere confirmación manual cada vez: git push origin feat/hooks"}
```

Respecto a `overwrite`, conviene tener muy presentes dos comportamientos del runtime:
1. **Aplica una fusión superficial de primer nivel (*shallow top-level merge*)**: cada clave de `overwrite` reemplaza directamente la clave correspondiente de primer nivel en los `args` de la herramienta. Si un campo de primer nivel es a su vez un objeto anidado, se sustituye **en bloque** sin realizar una fusión profunda (*deep merge*); por tanto, si necesitas modificar un objeto anidado, primero debes leer el objeto original desde `stdin`, fusionarlo por completo y devolverlo íntegro dentro de `overwrite`.
2. **El modelo recibe un aviso de la reescritura**: lo que se ejecuta y queda registrado en la traza es la llamada con los parámetros modificados; como el modelo recuerda su invocación original, Antigravity **antepone automáticamente un prefijo informativo** al resultado de la herramienta devuelto al modelo, indicando con exactitud qué claves de parámetros reescribió el hook para evitar confusiones con el formato de salida.

### Caso práctico 2: lint y formateo automático tras editar archivos con `PostToolUse`

La entrada de `PostToolUse` contiene exactamente el mismo `toolCall.id` que `PreToolUse` (ideal para medir latencias o emparejar auditorías de llamadas) y, si la herramienta falló, incorpora además el campo `error`.

El siguiente script se asocia a `edit_file|write_file`: si la herramienta falló, solo deja constancia en el registro (log) y sale sin hacer nada; si tuvo éxito, cambia al `cwd` recibido en el payload, ejecuta la comprobación y el formateo automático sobre archivos `.py` **redirigiendo toda la salida a stderr (`>&2`)**, y finalmente escribe `{}` limpio en `stdout`.

Guárdalo en `.agents/scripts/post-tool-lint.sh` (recuerda darle permisos con `chmod +x`):

```bash
#!/usr/bin/env bash
set -euo pipefail

PAYLOAD="$(cat)"
TOOL_ID="$(jq -r '.toolCall.id // ""' <<<"$PAYLOAD")"
TOOL_NAME="$(jq -r '.toolCall.name // ""' <<<"$PAYLOAD")"
TOOL_ERR="$(jq -r '.error // ""' <<<"$PAYLOAD")"
CWD="$(jq -r '.cwd // ""' <<<"$PAYLOAD")"
TARGET="$(jq -r '.toolCall.args.Path // ""' <<<"$PAYLOAD")"

# 1. Si la herramienta falla, solo registrar en el log sin ejecutar lint a ciegas
if [[ -n "$TOOL_ERR" ]]; then
  echo "[post-lint] skip failed call id=$TOOL_ID tool=$TOOL_NAME err=$TOOL_ERR" >&2
  printf '{}\n'
  exit 0
fi

# 2. Cambiar al cwd del payload (no al directorio de hooks.json) y redirigir toda la salida a stderr
if [[ -n "$CWD" && -d "$CWD" && "$TARGET" == *.py ]]; then
  echo "[post-lint] checking $TARGET in $CWD (id=$TOOL_ID)" >&2
  (cd "$CWD" && ruff check --fix "$TARGET" >&2) || true
fi

# 3. El protocolo PostToolUse exige devolver estrictamente un objeto JSON vacío por stdout
printf '{}\n'
```

Verificamos en local la pureza de `stdout` con dos eventos de prueba:

```bash
# Herramienta completada correctamente
$ echo '{"hookEventName":"PostToolUse","cwd":"/home/user/demo-app","stepIdx":6,"toolCall":{"id":"toolu_04","name":"edit_file","args":{"Path":"src/app.py"}}}' \
  | .agents/scripts/post-tool-lint.sh
[post-lint] checking src/app.py in /home/user/demo-app (id=toolu_04)
{}

# Error de la herramienta (con campo error)
$ echo '{"hookEventName":"PostToolUse","cwd":"/home/user/demo-app","stepIdx":7,"error":"exit status 1","toolCall":{"id":"toolu_05","name":"run_command","args":{"CommandLine":"npm test"}}}' \
  | .agents/scripts/post-tool-lint.sh
[post-lint] skip failed call id=toolu_05 tool=run_command err=exit status 1
{}
```

### Caso práctico 3: puerta de verificación en `Stop` y prevención de bucles infinitos con `continuationActive`

El uso más práctico del hook `Stop` es la «puerta de verificación de entrega»: cuando el modelo da por terminados sus cambios y se dispone a cerrar el turno, `Stop` lanza una batería rápida de pruebas unitarias. Si alguna falla, el script devuelve `{"decision": "continue", "reason": "..."}`, inyectando el motivo como mensaje de sistema en la conversación para devolver al agente al bucle y obligarlo a corregir el fallo.

**Pero aquí se esconde un fallo crítico**: si el entorno de pruebas está roto o el modelo no consigue arreglarlo a la primera, un hook `Stop` sin cortacircuito devolverá al agente al bucle una y otra vez, quemando tokens hasta topar con `MAX_FORCED_INVOCATIONS`.

La implementación correcta debe incluir siempre dos comprobaciones previas de corte:
1. Si `terminationReason != "NO_TOOL_CALL"`, dejar pasar de inmediato (no bloquear cancelaciones del usuario, errores, límites alcanzados ni terminaciones forzadas por otro hook);
2. Si `continuationActive == true`, dejar pasar de inmediato: `continuationActive` vale `true` cuando el turno actual ya fue reanudado por un hook `Stop`, y no vuelve a `false` hasta que el usuario envía el siguiente mensaje.

Guárdalo en `.agents/scripts/stop-test-gate.sh` (recuerda `chmod +x`):

```bash
#!/usr/bin/env bash
set -euo pipefail

PAYLOAD="$(cat)"
REASON="$(jq -r '.terminationReason // ""' <<<"$PAYLOAD")"
CONT="$(jq -r '.continuationActive // false' <<<"$PAYLOAD")"
EXEC_NUM="$(jq -r '.executionNum // 0' <<<"$PAYLOAD")"
CWD="$(jq -r '.cwd // ""' <<<"$PAYLOAD")"

# 1. Permitir el paso directo en finalizaciones anómalas (cancelación del usuario, error, límite excedido o detención por otro hook)
if [[ "$REASON" != "NO_TOOL_CALL" ]]; then
  echo "[stop-gate] skip: terminationReason=$REASON" >&2
  jq -nc '{"decision":"stop"}'
  exit 0
fi

# 2. Prevención de bucles infinitos: permitir de inmediato si este turno ya fue continuado por el hook Stop
if [[ "$CONT" == "true" ]]; then
  echo "[stop-gate] skip: continuationActive=true (executionNum=$EXEC_NUM)" >&2
  jq -nc '{"decision":"stop"}'
  exit 0
fi

# 3. Cambiar al cwd del Agent y ejecutar pruebas unitarias rápidas (redirigiendo toda la salida a stderr)
if [[ -n "$CWD" && -d "$CWD" ]]; then
  if ! (cd "$CWD" && pytest -q --tb=short >&2); then
    echo "[stop-gate] test check failed in $CWD" >&2
    jq -nc --arg r "Puerta de verificación fallida: las pruebas unitarias no pasaron. Localiza y corrige los casos fallidos antes de finalizar este turno." \
      '{"decision":"continue","reason":$r}'
    exit 0
  fi
fi

jq -nc '{"decision":"stop"}'
```

Probamos en local los tres estados clave (bloqueo en el primer fallo, paso por cortacircuito tras la reanudación y paso limpio ante cancelación del usuario):

```bash
# 1) Primera finalización normal con pruebas fallidas -> bloquear e inyectar reason para continuar
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":0,"terminationReason":"NO_TOOL_CALL","fullyIdle":true,"continuationActive":false}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] test check failed in /tmp/demo
{"decision":"continue","reason":"Puerta de verificación fallida: las pruebas unitarias no pasaron. Localiza y corrige los casos fallidos antes de finalizar este turno."}

# 2) Tras continuar un turno y llegar de nuevo a Stop (continuationActive: true) -> cortar circuito y permitir
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":1,"terminationReason":"NO_TOOL_CALL","fullyIdle":true,"continuationActive":true}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] skip: continuationActive=true (executionNum=1)
{"decision":"stop"}

# 3) Interrupción voluntaria del usuario (USER_CANCELED) -> nunca forzar la continuación
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":0,"terminationReason":"USER_CANCELED","fullyIdle":true,"continuationActive":false}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] skip: terminationReason=USER_CANCELED
{"decision":"stop"}
```

---

## 5. Problemas reales, limitaciones actuales y diferencias con Claude Code

Tras poner en marcha los tres scripts anteriores, hay 4 limitaciones estrictas y problemas reales que conviene anticipar desde el principio:

1. **Todos los Hooks son síncronos y bloqueantes; no existe modo asíncrono**
   El bucle del agente queda detenido exactamente el tiempo que tarde tu script, con un `timeout` predeterminado de 30 segundos. Nunca configures un `npm run build` completo ni pruebas de integración de decenas de segundos en `PostToolUse`: mantén el formateo por archivo (`ruff` / `prettier`) entre 1 y 3 segundos, y reserva las validaciones pesadas para `Stop` o tareas independientes.
2. **El directorio de trabajo del proceso ≠ el directorio de trabajo del agente**
   El hook arranca en el directorio donde reside `hooks.json` (normalmente `.agents/`). Si usas rutas relativas para leer `package.json` o lanzar `git status`, no encontrará los archivos esperados: extrae siempre `.cwd` desde `stdin` y haz `cd` antes de operar.
3. **Basta una sola línea que no sea JSON en `stdout` para romper el análisis**
   Si añades un `echo` de depuración o invocas `ruff`/`pytest`/`git` olvidando redirigir su salida, cualquier texto plano que caiga en `stdout` hará que Antigravity falle al analizar el JSON. Regla de oro: **excepto la instrucción final que emite el JSON, redirige absolutamente todos los comandos y registros (logs) del script a `>&2` (`stderr`)**.
4. **Por ahora solo se admite `type: "command"`**
   La documentación oficial señala explícitamente las limitaciones vigentes: todavía no se admiten hooks de tipo HTTP Webhook ni hooks basados en prompts (en los que un modelo ligero realiza una segunda aprobación). Si necesitas consultar un endpoint HTTP externo o invocar un modelo, tendrás que envolver la llamada en un script de shell o Python bajo el tipo `command` vigilando de cerca el `timeout`.

Por último, si ya has escrito Hooks para Claude Code, presta especial atención a estas 3 diferencias al migrar a Antigravity para no arrastrar hábitos por inercia:

| Aspecto | Antigravity (AGY) | Claude Code |
| :--- | :--- | :--- |
| **Ubicación de la configuración** | Archivo independiente `hooks.json` (`.agents/`, `~/.gemini/config/` o raíz del plugin), agrupado en el nivel superior por nombre personalizado y con interruptor `enabled` | Dentro del campo `hooks` en `settings.json` / `settings.local.json` |
| **Estilo de claves del payload** | Uniformemente en **camelCase** (protojson: `conversationId`, `hookEventName`, `toolCall`, `stepIdx`) | Predominantemente en **snake_case** (`session_id`, `hook_event_name`, `tool_name`, `tool_input`) |
| **Eventos exclusivos y reescritura** | Ofrece control fino con `PreInvocation` / `PostInvocation` (con soporte para `injectSteps`, `metadata.user_markdown`, `force_continue`) y reescritura superficial de parámetros `overwrite` en `PreToolUse` | Centrado en eventos como `PreToolUse`, `PostToolUse`, `UserPromptSubmit` y `Stop`, con estructura de campos de reescritura y nomenclatura de protocolo distintas |

En el próximo artículo continuaremos avanzando por el sistema de extensiones para desmenuzar la integración de herramientas externas con MCP, la carga diferida y las interfaces interactivas embebidas `ui://` de MCP Apps. Si quieres ver de inmediato cómo llevar los Hooks a un repositorio colaborativo real con un enfoque avanzado (un interceptor de doble protocolo con análisis léxico, heredoc y AST de Python para bloquear escapes mediante `bash -c` / `python -c`), puedes pasar directamente a [Ingeniería Práctica #3: aislamiento de `.agent/` a nivel de proyecto, Hooks de doble protocolo y plugins de solo lectura para DB/Redis](/es/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/).

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Anterior: [Skills: carga progresiva con `SKILL.md` y paquetes de flujo personalizados](/es/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/)
- Siguiente: [MCP y MCP Apps: integración de herramientas externas e interfaces embebidas `ui://`](/es/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)
