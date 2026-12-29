---
title: "Aislamiento de .agent/ a nivel de proyecto, Hooks de doble protocolo y plugins de solo lectura para DB/Redis"
date: 2026-11-28 17:45:00
updated: 2026-11-28 17:45:00
tags:
  - Antigravity
  - Gemini
  - Ingeniería Práctica
categories:
  - Guía Práctica de Antigravity
series: antigravity-advanced
series_index: 3
description: "Implementación de ingeniería para repositorios reales con múltiples herramientas de IA: reglas en .agent/ con cero dependencias cruzadas, Hooks anti-escape de doble protocolo con análisis léxico estático, heredoc y AST de Python, y un plugin MCP local de solo lectura para PostgreSQL/Redis en K3s que mantiene las credenciales fuera de Git, ps aux y stderr."
cover: /img/antigravity/adv-03-cover.webp
---

Los dos artículos anteriores se centraron en la experiencia de usuario en el equipo local, sin tocar ningún repositorio de negocio. Sin embargo, en cuanto llevas `agy` a un repositorio compartido por varios desarrolladores, los problemas cambian por completo de naturaleza:

1. **La coexistencia de múltiples herramientas provoca contaminación cruzada**: en un mismo repositorio, unos compañeros usan Cursor, otros Codex, otros Claude Code y yo uso AGY. Si por comodidad dejo que `.agent/` invoque scripts de `.codex/` o `.claude/`, el día que un compañero reestructure sus directorios AGY fallará sin previo aviso; y a la inversa, yo tampoco debería tocar directorios mantenidos por otros.
2. **Las reglas escritas en documentación no bastan para contener al agente**: aunque `AGENTS.md` indique con total claridad «prohibido ejecutar `go test` / `pnpm dev` en el host, todo debe correr dentro de los Pods de K3s locales» y «prohibido usar Docker fuera de tareas de documentación», en cuanto la ventana de contexto crece, el modelo acaba lanzando `go test ./...` o envolviendo el comando en `bash -c` o `python -c` para sortear comprobaciones ingenuas.
3. **Consultar bases de datos locales exige comodidad sin arriesgar borrados ni filtraciones de contraseñas**: permitir que el agente consulte directamente PostgreSQL y Redis en el K3s local ahorra muchísimo tiempo al depurar, pero incrustar cadenas de conexión con contraseñas en parámetros de CLI o archivos de configuración no solo impide subirlo a Git, sino que expone las credenciales en `ps aux` y en los registros (logs) de `stderr`.

A partir de una configuración real en producción sobre un repositorio de microservicios Go + Vue + K3s (con el nombre del repositorio y el prefijo de variables de entorno saneados como `app-cloud` y `APP_*`), en este artículo desgloso tres piezas clave: **aislamiento de directorios**, **Hooks anti-escape de doble protocolo** y **plugin MCP local de solo lectura para DB/Redis**.

<!-- more -->

![Aislamiento de .agent/ a nivel de proyecto, Hooks anti-escape y plugin local de solo lectura para DB/Redis](/img/antigravity/adv-03-project-defense-architecture.webp)

---

## 1. Coexistencia de múltiples herramientas: trazar una frontera clara entre `.agent/` y `scripts/` compartidos

Cuando en la raíz del repositorio conviven varios directorios de herramientas de IA, solo hay una regla de separación que aguanta el paso del tiempo: **cada herramienta gestiona su configuración privada por separado, y todos los scripts deterministas que realizan trabajo real bajan a `scripts/` en la raíz del repositorio**.

```text
app-cloud/
├── AGENTS.md                       # Instrucciones generales del repositorio
├── scripts/                        # Scripts de ingeniería deterministas compartidos por todas las herramientas
│   ├── dev-runtime.py              # Ejecución unificada de compilación/lint/pruebas dentro de Pods K3s locales
│   ├── k8s-local-host.py           # Resuelve la IP LAN de la interfaz de red física del host
│   ├── hook-command-policy.py      # Doble protocolo (--protocol codex|agy) para bloquear compilaciones en el host
│   └── hook-docs-sidebar.py        # Doble protocolo para sincronizar el sidebar de docs por huella de rutas
├── .agent/                         # Exclusivo de AGY; cero dependencia de .codex ni .claude
│   ├── hooks.json                  # Conecta scripts/hook-*.py --protocol agy desde la raíz
│   ├── rules/
│   │   ├── agy-workspace.md        # trigger: always_on; límites de aislamiento y enrutamiento de Skills
│   │   └── auto-lint-after-edit.md # trigger: always_on; puerta de lint en serie tras cada edición
│   ├── skills/                     # Skills propias del proyecto (proj-review / proj-jira, etc.)
│   └── plugins/
│       └── local-k3s-mcp/          # Plugin MCP de solo lectura para PG / Redis a nivel de proyecto
├── .codex/                         # Mantenido por compañeros; AGY no puede leerlo ni modificarlo
├── .claude/                        # Mantenido por compañeros; AGY no puede leerlo ni modificarlo
└── .cursor/                        # Mantenido por compañeros; AGY no puede leerlo ni modificarlo
```

### 1. Fijar las reglas de aislamiento en el contexto con `trigger: always_on`

`.agent/rules/agy-workspace.md` va directo al grano y fija cinco límites estrictos:

```markdown
---
trigger: always_on
description: Límites de aislamiento exclusivos de Antigravity (AGY) y restricciones de ejecución local en el proyecto
---

# Reglas de aislamiento y ejecución de AGY en el proyecto

1. **Cero dependencia de Codex / Claude**:
   - Las reglas, Skills, Hooks y plugins propios de AGY se mantienen exclusivamente en `.agent/`, y los scripts comunes se invocan desde `scripts/`.
   - Prohibido leer, depender o referenciar cualquier script, Hook, Skill o artefacto dentro de `.codex/` o `.claude/`.
   - No modificar sin permiso `.codex/`, `.claude/` ni `.cursor/`, mantenidos por otros compañeros.
2. **Entorno local de ejecución (prioridad a K3s; excepción de Docker solo para docs)**:
   - Compilación, lint y pruebas de negocio se ejecutan dentro de Pods K3s mediante `python3 scripts/dev-runtime.py exec <service> ...`; prohibido usar Docker/Compose fuera de tareas de documentación.
3. **Prioridad de las Skills del proyecto sobre las Skills globales genéricas**:
   - Para revisiones de código, priorizar la Skill de proyecto `proj-review` (por encima de la global `code-review`).
   - Para commits y MR de negocio, priorizar la Skill de proyecto `proj-jira` (por encima de la global `git-commit`), respetando el formato de commits del repositorio.
4. **Límites del MCP a nivel de proyecto (`local-k3s-mcp`)**:
   - `local-k3s-mcp_db` impone modo solo lectura y límite de 100 filas; `local-k3s-mcp_redis` ejecuta por defecto únicamente consultas de solo lectura (`get`, `list`).
5. **Forma de comandos compatible con el sandbox**:
   - Mantener un prefijo literal fijo (como `python3 scripts/dev-runtime.py exec ...`) y evitar `$()`, expansiones de variables o envoltorios innecesarios para reutilizar la autorización por prefijo del sandbox y reducir confirmaciones repetitivas.
```

### 2. Ejecutar lint en serie nada más editar código (`auto-lint-after-edit.md`)

Otra regla muy práctica es `.agent/rules/auto-lint-after-edit.md` (también con `trigger: always_on`). Antes, la forma más rápida de saturar CPU y memoria en la máquina de desarrollo era dejar que el agente lanzara varios `golangci-lint` en paralelo o que añadiera `--fix` en frontend y reformateara archivos no relacionados. Fijar directamente los parámetros de ejecución en serie resuelve ambos problemas:

- **Backend en Go**: `python3 scripts/dev-runtime.py exec api-service-dev env GOMAXPROCS=1 GOFLAGS=-p=1 golangci-lint run --concurrency=1 <rutas-de-paquetes-afectados>`
- **Frontend (Vue / TS / CSS)**: `python3 scripts/dev-runtime.py exec web-dev sh -ec 'npx oxlint <archivos...> && npx eslint <archivos...> && npx stylelint <archivos-de-estilo-o-vue...>'` (con `--fix` prohibido explícitamente)

---

## 2. Hooks de análisis estático anti-escape: por qué no basta con `if "docker" in cmd`

Los archivos de reglas son solo «restricciones blandas»; las líneas rojas innegociables deben quedar bajo el control determinista de Hooks `PreToolUse` / `PostToolUse`.

Muchos primeros intentos de Hook empiezan con algo como `if "docker" in command: deny`. A los dos días se comprueba que falla por ambos extremos:
- **Falsos positivos sobre operaciones legítimas**: `git commit -m "fix docker docs"`, `rg "docker" README.md` o un bloque heredoc redactando documentación quedan bloqueados sin motivo;
- **Incapacidad de frenar evasiones triviales**: `env -S "docker ps"`, `timeout 5 docker build .`, `sh -c "go test ./..."`, `$(go build)` o incluso `python3 -c 'import subprocess; subprocess.run(["docker", "ps"])'` pasan sin ningún problema.

Tanto a nivel de usuario (`~/.gemini/config/hooks/deny-docker-agy.py`) como a nivel de proyecto (`scripts/hook-command-policy.py`) sustituí las expresiones regulares por un **analizador puramente estático (que nunca ejecuta ninguna entrada)** con el siguiente flujo completo de inspección:

{% mermaid %}
flowchart TD
    CMD["CommandLine original"] --> HD["strip_heredocs()<br/>Retira cuerpo heredoc"]
    HD --> SUB["substitutions()<br/>Extrae $(...) y backticks"]
    SUB --> LEX["Segmentación léxica shlex"]
    LEX --> WRAP{"¿Envoltorio / intérprete?"}
    WRAP -- "env / sudo / xargs / sh -c" --> REC["Inspección recursiva"]
    WRAP -- "python -c / stdin" --> AST["ast.parse extrae literales"]
    WRAP -- "Comando normal" --> RULE{"¿Política prohibida?"}
    AST --> RULE
    RULE -- "Sí" --> DENY["decision: deny"]
    RULE -- "No" --> ALLOW["decision: allow"]
{% endmermaid %}

### 1. Dos detalles clave del cortafuegos de Docker a nivel de usuario (`deny-docker-agy.py`)

Este script de 359 líneas tiene una misión clara: «prohibir globalmente Docker/Compose fuera de tareas de documentación y permitir únicamente la lista blanca mínima del contenedor de documentación `docs-dev`». Los dos mecanismos más reutilizables son la **inspección estática por AST de Python** y el **escaneo de heredoc consciente de comillas multilínea**:

```python
EXEC_SINKS = {"run", "Popen", "call", "check_call", "check_output", "system", "popen", "execv", "execvp"}


def python_commands(source):
    """Recognize common literal subprocess/os calls without running Python code."""
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return
    values = {}

    def literal(node):
        if isinstance(node, ast.Name):
            return values[node.id]
        if isinstance(node, (ast.List, ast.Tuple)):
            return [literal(item) for item in node.elts]
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Add):
            return literal(node.left) + literal(node.right)
        if isinstance(node, ast.JoinedStr):
            parts = []
            for part in node.values:
                if isinstance(part, ast.Constant) and isinstance(part.value, str):
                    parts.append(part.value)
                elif isinstance(part, ast.FormattedValue) and part.conversion == -1 and part.format_spec is None:
                    val = literal(part.value)
                    if not isinstance(val, str):
                        raise ValueError("Non-string f-string value in command")
                    parts.append(val)
                else:
                    raise ValueError("Unsupported f-string expression in command")
            return "".join(parts)
        return ast.literal_eval(node)

    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            try:
                assigned = literal(node.value)
            except (ValueError, TypeError, KeyError):
                for target in node.targets:
                    if isinstance(target, ast.Name):
                        values.pop(target.id, None)
                continue
            for target in node.targets:
                if isinstance(target, ast.Name):
                    values[target.id] = assigned
            continue
        if not isinstance(node, ast.Call):
            continue
        name = node.func.attr if isinstance(node.func, ast.Attribute) else ""
        if name not in EXEC_SINKS:
            continue
        if any(kw.arg is None for kw in node.keywords):
            raise ValueError(f"Unresolvable **kwargs passed to {name}()")
        argument = node.args[0] if node.args else next(
            (kw.value for kw in node.keywords if kw.arg in {"args", "command", "cmd"}),
            None,
        )
        if argument is None:
            continue
        try:
            command = literal(argument)
        except (ValueError, TypeError, KeyError) as exc:
            raise ValueError(f"Unresolvable dynamic command argument in {name}()") from exc
        if isinstance(command, str):
            inspect(command)
        elif isinstance(command, list) and all(isinstance(value, str) for value in command):
            segment(command)
        else:
            raise ValueError(f"Unsupported command argument type in {name}()")
```

Incluso si alguien intenta escribir:

```bash
python3 -c 'cmd = ["doc" + "ker", "ps"]; import subprocess; subprocess.run(cmd)'
```

Sin ejecutar ni una sola línea de Python, `literal()` evalúa estáticamente asignaciones de variables, concatenaciones de cadenas y f-strings estáticos antes de pasar el resultado a `inspect()` o `segment()`. Si un sink de ejecución recibe argumentos dinámicos que no pueden resolverse estáticamente (como variables de entorno o `*args`/`**kwargs`), lanza `ValueError` (fail-closed) en lugar de compartir `except: continue` con `ast.Assign`. Mientras tanto, un `cat <<'EOF' > doc.md` normal que mencione `docker` sigue descartándose con `strip_heredocs()` sin falsos positivos.

### 2. Reutilizar un mismo script a nivel de proyecto con doble protocolo (`--protocol codex | agy`)

En el repositorio mis compañeros usan Codex y yo uso AGY. Los campos de protocolo y los códigos de salida de `PreToolUse` / `PostToolUse` difieren entre ambas herramientas, pero la lógica de bloqueo subyacente es 100% idéntica. En lugar de duplicar scripts condenados a divergir, añadimos un parámetro `--protocol` directamente en `scripts/hook-*.py`.

Comparativa de diferencias clave entre ambos protocolos:

| Dimensión | Estilo Codex / Claude | Antigravity (`--protocol agy`) |
| :--- | :--- | :--- |
| Campo de nombre de evento | `hook_event_name` | `hookEventName` |
| Nombre de herramienta y argumentos | `tool_name` / `tool_input.command` | `toolCall.name` / `toolCall.args.CommandLine` |
| Permitir en `PreToolUse` | Código de salida `0` | stdout emite `{"decision": "allow"}` y código de salida `0` |
| Bloquear en `PreToolUse` | Mensaje de error en `stderr` y código de salida `2` | stdout emite `{"decision": "deny", "reason": "..."}` y código de salida `0` |
| Respuesta normal en `PostToolUse` | Puede incluir `{"systemMessage": "..."}` | stdout emite `{}` |

Para conectar los scripts de la raíz en `.agent/hooks.json`, basta con pasar `--protocol agy`:

```json
{
  "no-host-compile": {
    "PreToolUse": [
      {
        "matcher": "run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 -B ../scripts/hook-command-policy.py --protocol agy",
            "timeout": 10
          }
        ]
      }
    ]
  },
  "update-docs-sidebar": {
    "PostToolUse": [
      {
        "matcher": "write_file|edit_file|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 -B ../scripts/hook-docs-sidebar.py --protocol agy",
            "timeout": 60
          }
        ]
      }
    ]
  }
}
```

{% note info %}
Fíjate en la opción `-B` (impide generar `__pycache__`) y en la ruta relativa `../scripts/...`: al ejecutar `.agent/hooks.json`, conviene tener presente el directorio base de trabajo que utiliza AGY, y añadir `-B` evita dejar archivos `.pyc` sin rastrear dentro del directorio `scripts/` del repositorio.
{% endnote %}

El punto de entrada de doble protocolo en `scripts/hook-command-policy.py` es sumamente limpio (menos de 30 líneas):

```python
def extract_command(payload, protocol):
    if not isinstance(payload, dict):
        raise ValueError("La entrada del Hook debe ser un objeto JSON.")
    if protocol == "agy":
        args = payload.get("toolCall", {}).get("args", {})
        command = args.get("CommandLine") if isinstance(args, dict) else None
    else:
        tool_input = payload.get("tool_input")
        command = tool_input.get("command") if isinstance(tool_input, dict) else None
    if not isinstance(command, str):
        raise ValueError("No se pudo analizar la entrada del Hook de comandos; se deniega por defecto.")
    return command


def run_protocol(protocol):
    try:
        payload = json.load(sys.stdin)
        command = extract_command(payload, protocol)
        inspect(command)
        if protocol == "agy":
            print(json.dumps({"decision": "allow"}, ensure_ascii=False))
        return 0
    except (ValueError, TypeError, AttributeError) as exc:
        if protocol == "agy":
            print(json.dumps({"decision": "deny", "reason": str(exc)}, ensure_ascii=False))
            return 0
        print(str(exc), file=sys.stderr)
        return 2
```

### 3. Sincronización incremental del sidebar de documentación en `PostToolUse` mediante huella de rutas (`hook-docs-sidebar.py`)

Nuestro sitio de documentación usa VitePress: cada vez que se añade, elimina o renombra un archivo bajo `docs/**/*.md` es necesario regenerar la barra lateral, pero **cuando solo se edita el contenido de un Markdown existente no hace falta regenerar nada**. Si cada edición de texto disparase el generador `gen-sidebar.ts` dentro del contenedor, escribir documentación se volvería desesperadamente lento.

`scripts/hook-docs-sidebar.py` reduce esa sobrecarga prácticamente a cero mediante cuatro capas de filtrado:

1. **Pre-filtro rápido por herramienta**: en AGY, `edit_file` solo edita contenido y nunca cambia nombres de archivo, por lo que devuelve `{}` al instante; `write_file` solo deja pasar rutas `.md`; `run_command` omite comandos simples de solo lectura (`rg`, `cat`, `ls`, `git status/diff/log`, etc.), pero deja pasar de forma conservadora hacia la comprobación de disco cualquier comando con `; | & > < $` o `rg --pre`.
2. **Validación de límites del worktree**: verifica mediante `git worktree list --porcelain -z` que `cwd` pertenece realmente al repositorio actual o a un worktree registrado, evitando sincronizaciones fuera de ámbito.
3. **Huella SHA-256 sobre el conjunto ordenado de rutas relativas**: calcula el SHA-256 únicamente de la lista ordenada de rutas relativas `.md` bajo `docs/` (sin leer ni un byte del contenido) y la compara con `tmp/app-docs-sidebar/state.json`. Un renombrado altera el hash aunque el número total de archivos no cambie; editar el cuerpo mantiene el hash intacto y termina en milisegundos.
4. **Bloqueo exclusivo por archivo + sin avance de estado en caso de fallo**: `fcntl.flock` serializa ejecuciones concurrentes y vuelve a calcular la huella al terminar para detectar cambios ocurridos durante la sincronización; si el proceso falla, se conserva la huella anterior para reintentar automáticamente en la siguiente operación.

Fragmento principal:

```python
def fingerprint(root):
    """Compara solo rutas relativas ordenadas para detectar renombrados aunque no cambie el total."""
    entries = []
    for directory, dirs, files in os.walk(root / "docs", followlinks=False):
        base = Path(directory)
        dirs[:] = sorted(
            d for d in dirs
            if not d.startswith((".", "_")) and d != "node_modules" and not (base / d).is_symlink()
        )
        for name in files:
            if name.endswith(".md"):
                entries.append(str((base / name).relative_to(root)))
    return hashlib.sha256(json.dumps(sorted(entries), ensure_ascii=False).encode()).hexdigest()


def synchronize(root, runner_root=None):
    runner_root = root if runner_root is None else runner_root
    cache = root / Path("tmp/app-docs-sidebar")
    cache.mkdir(parents=True, exist_ok=True)
    state_path = cache / "state.json"
    with (cache / "sync.lock").open("a") as lock:
        # Sondeo no bloqueante de 5 s para adquirir el bloqueo exclusivo...
        before = fingerprint(root)
        try:
            state = json.loads(state_path.read_text())
        except (FileNotFoundError, ValueError):
            state = None
        expected = {"paths": before}
        if (root / OUTPUT).is_file() and state == expected:
            return False

        result = subprocess.run(["bash", str(runner_root / "scripts/docs-sync.sh")], cwd=root, capture_output=True, text=True, timeout=40)
        if result.returncode:
            raise RuntimeError(f"El comando de generación de docs terminó con código {result.returncode}")
        if fingerprint(root) != before:
            raise RuntimeError("La documentación cambió durante la sincronización; se requiere reintentar")

        pending = state_path.with_suffix(".tmp")
        pending.write_text(json.dumps(expected) + "\n")
        pending.replace(state_path)
        return True
```

---

## 3. Plugin MCP de solo lectura para DB y Redis a nivel de proyecto: exposición cero de credenciales

El último punto de fricción frecuente consiste en permitir que el agente consulte PostgreSQL y Redis dentro del K3s local.

Si por comodidad escribes una cadena de conexión fija en el archivo global `mcp_config.json`, pisas tres minas de inmediato:
1. En cuanto cambias de proyecto o de rama, los puertos y contraseñas dejan de coincidir;
2. Las contraseñas en texto plano en `mcp_config.json` o en argumentos CLI quedan expuestas ante cualquier `ps aux`;
3. Algunos servidores MCP de terceros imprimen la cadena de conexión en `stderr` al arrancar, volcando contraseñas en claro a los registros (logs).

Mi solución consiste en empaquetar un plugin de AGY a nivel de proyecto en `.agent/plugins/local-k3s-mcp/`, diseñado en torno a tres garantías: **versiones fijadas, solo lectura con límite de filas y cero exposición de credenciales (nunca en Git, nunca en argumentos del sistema operativo, nunca en `stderr`)**:

{% mermaid %}
flowchart LR
    MC["mcp_config.json"] --> L["launcher.py db|redis"]
    L --> V["Valida versión fijada<br/>dbhub / redis-mcp"]
    L --> C["Lee IP LAN + secrets.json"]
    C -- "db" --> PG["APP_DB_DSN<br/>dbhub readonly=true"]
    C -- "redis" --> RD["APP_REDIS_URL<br/>Borra env tras leer"]
    PG --> SIL["stderr→/dev/null<br/>os.execvpe"]
    RD --> SIL
{% endmermaid %}

### 1. Manifiesto del plugin y respaldo de rutas (`plugin.json` + `mcp_config.json`)

`plugin.json` es minimalista:

```json
{
  "name": "local-k3s-mcp",
  "author": "Local Developer"
}
```

`mcp_config.json` utiliza un breve bloque POSIX shell con tres niveles de respaldo sobre `$PLUGIN_ROOT`, de modo que localiza `launcher.py` tanto si se ejecuta desde la raíz del repositorio como desde el directorio del plugin:

```json
{
  "mcpServers": {
    "db": {
      "command": "sh",
      "args": [
        "-c",
        "if [ -n \"${PLUGIN_ROOT:-}\" ] && [ -f \"$PLUGIN_ROOT/launcher.py\" ]; then exec python3 -B \"$PLUGIN_ROOT/launcher.py\" db; elif [ -f \"./launcher.py\" ]; then exec python3 -B ./launcher.py db; else exec python3 -B .agent/plugins/local-k3s-mcp/launcher.py db; fi"
      ]
    },
    "redis": {
      "command": "sh",
      "args": [
        "-c",
        "if [ -n \"${PLUGIN_ROOT:-}\" ] && [ -f \"$PLUGIN_ROOT/launcher.py\" ]; then exec python3 -B \"$PLUGIN_ROOT/launcher.py\" redis; elif [ -f \"./launcher.py\" ]; then exec python3 -B ./launcher.py redis; else exec python3 -B .agent/plugins/local-k3s-mcp/launcher.py redis; fi"
      ]
    }
  }
}
```

### 2. PostgreSQL: fijar solo lectura y máximo de filas en TOML (`dbhub.toml`)

`@bytebase/dbhub` permite declarar fuentes de datos y permisos de herramientas en un archivo TOML e interpolar directamente la variable de entorno `${APP_DB_DSN}`, evitando exponer el DSN en los argumentos de la línea de comandos:

```toml
[[sources]]
id = "default"
dsn = "${APP_DB_DSN}"
connection_timeout = 10
query_timeout = 10

[[tools]]
name = "execute_sql"
source = "default"
readonly = true
max_rows = 100

[[tools]]
name = "search_objects"
source = "default"
```

Así, aunque el agente olvide añadir `LIMIT`, recibirá como máximo 100 filas sin inundar la ventana de contexto con cientos de miles de registros; y si intentara ejecutar un `DELETE` o un `UPDATE`, el propio servidor lo rechaza directamente.

### 3. Redis: envoltorio ESM de 11 líneas para cerrar la fuga en `ps aux` (`mcp-redis.mjs`)

`@gongrzhe/server-redis-mcp` tiene una limitación incómoda: solo acepta la URL de Redis a través del argumento de línea de comandos `argv[2]`. Si ejecutas directamente `node index.js redis://:secret@...`, cualquier proceso local que ejecute `ps aux` verá la contraseña al instante.

Con un envoltorio Node ESM de 11 líneas (`.agent/plugins/local-k3s-mcp/mcp-redis.mjs`) se esquiva el problema por completo: pasamos la URL por variable de entorno, sobrescribimos `process.argv` en memoria dentro del proceso de Node, ejecutamos inmediatamente `delete process.env.APP_REDIS_URL` y hacemos un `import` dinámico del punto de entrada real:

```javascript
// El servidor Redis MCP solo acepta la URL mediante argv;
// la inyectamos en proceso y borramos la variable de entorno al instante para evitar exponerla en los argumentos del SO.
import { pathToFileURL } from 'node:url'

const entry = process.env.APP_REDIS_ENTRY
const url = process.env.APP_REDIS_URL
if (!entry || !url) {
  throw new Error('Ejecuta el servicio mediante .agent/plugins/local-k3s-mcp/launcher.py redis')
}
process.argv = [process.execPath, entry, url]
delete process.env.APP_REDIS_URL
await import(pathToFileURL(entry).href)
```

Modificar `process.argv` dentro de Node **no altera `/proc/<pid>/cmdline` en el sistema operativo**, y la variable de entorno desaparece de memoria antes de que arranque la lógica real del servidor, por lo que desde fuera del proceso no queda ni rastro de la contraseña.

### 4. Lanzador unificado: `launcher.py` (versiones fijadas + ensamblado dinámico + silencio en `fd 2`)

Por último, veamos `.agent/plugins/local-k3s-mcp/launcher.py`:

- Rechaza descargas al vuelo con `npx` y valida de forma estricta que `~/.gemini/mcp-servers/app/node_modules/<pkg>/package.json` coincida exactamente con la versión fijada;
- Lee dinámicamente la IP LAN real de la interfaz física (muchos puertos locales de K3s escuchan en la interfaz LAN y no en `127.0.0.1`), los valores `hostPort` de `deploy/k8s/local/workloads.json` y los secretos locales de `tmp/k8s-local/secrets.json` (incluido en `.gitignore`);
- Codifica usuario y contraseña con `urllib.parse.quote(..., safe="")` para que los caracteres especiales no rompan la URL;
- Ofrece un modo de autoverificación `--check` para comprobar que la configuración está lista sin imprimir ninguna credencial;
- Justo antes de llamar a `os.execvpe`, redirige `stderr` a `/dev/null` mediante `os.dup2(sink.fileno(), 2)`, sellando la última vía por la que un servidor de terceros podría filtrar la cadena de conexión en los registros de error.

```python
#!/usr/bin/env python3
"""Lanza servidores MCP locales de solo lectura para PostgreSQL/Redis en K3s: sin credenciales en Git, argv ni stderr."""
import argparse, importlib.util, json, os, shutil, sys
from pathlib import Path
from urllib.parse import quote

PLUGIN_DIR = Path(__file__).resolve().parent
ROOT = PLUGIN_DIR.parents[2]
PACKAGES = {
    "db": ("@bytebase/dbhub", "1.2.1", "dist/index.js"),
    "redis": ("@gongrzhe/server-redis-mcp", "1.0.0", "build/index.js"),
}


def load_lan_address():
    spec = importlib.util.spec_from_file_location("k8s_local_host", ROOT / "scripts/k8s-local-host.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.lan_address()[1]


def load_host_port(service_name, default_port):
    workloads = json.loads((ROOT / "deploy/k8s/local/workloads.json").read_text(encoding="utf-8"))
    bindings = workloads.get("host_bindings", {}).get(service_name, [])
    return bindings[0]["hostPort"] if bindings and isinstance(bindings[0].get("hostPort"), int) else default_port


def load_secrets():
    secrets_path = ROOT / "tmp/k8s-local/secrets.json"
    if not secrets_path.is_file():
        raise ValueError("Faltan las credenciales privadas de K3s local en tmp/k8s-local/secrets.json")
    return json.loads(secrets_path.read_text(encoding="utf-8"))


def launch_config(name):
    install_dir = Path(os.environ.get("AGY_MCP_APP_DIR") or Path.home() / ".gemini/mcp-servers/app").expanduser()
    package, version, entry = PACKAGES[name]
    package_root = install_dir / "node_modules" / package
    pkg_json = package_root / "package.json"
    if not pkg_json.is_file() or json.loads(pkg_json.read_text(encoding="utf-8")).get("version") != version:
        raise ValueError(f"Instala primero la versión fijada {package}@{version} en {install_dir}")

    node = shutil.which("node")
    if not node:
        raise ValueError("Node.js no está disponible")

    address, secrets = load_lan_address(), load_secrets()
    env = os.environ.copy()

    if name == "db":
        port = load_host_port("postgres", 5432)
        user = quote(str(secrets["POSTGRES_USER"]), safe="")
        password = quote(str(secrets["POSTGRES_PASSWORD"]), safe="")
        database = quote(str(secrets["POSTGRES_DB"]), safe="")
        env["APP_DB_DSN"] = f"postgres://{user}:{password}@{address}:{port}/{database}?sslmode=disable"
        command = [node, str(package_root / entry), "--transport", "stdio", "--config", str(PLUGIN_DIR / "dbhub.toml")]
    else:
        port = load_host_port("redis", 6379)
        password = quote(str(secrets["REDIS_PASSWORD"]), safe="")
        env["APP_REDIS_URL"] = f"redis://:{password}@{address}:{port}"
        env["APP_REDIS_ENTRY"] = str(package_root / entry)
        command = [node, str(PLUGIN_DIR / "mcp-redis.mjs")]

    return command, env


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("server", choices=sorted(PACKAGES))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        command, env = launch_config(args.server)
        if args.check:
            print(f"{args.server}: configuración de arranque MCP K3s lista (credenciales saneadas, no expuestas en argv)")
            return 0
        # Los servidores de terceros pueden imprimir la cadena de conexión en stderr; redirigimos antes de exec.
        with open(os.devnull, "w", encoding="utf-8") as sink:
            os.dup2(sink.fileno(), 2)
        os.execvpe(command[0], command, env)
    except (OSError, ValueError, KeyError) as error:
        print(f"{args.server}: error en la configuración de arranque ({error})", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
```

---

## Lista completa de defensas a nivel de proyecto

Resumen por responsabilidades de todos los componentes implementados en este artículo:

| Archivo | Ámbito | Problema que resuelve |
| :--- | :---: | :--- |
| `~/.gemini/config/hooks/deny-docker-agy.py` | Nivel de usuario | Análisis léxico + heredoc + AST de Python para bloquear Docker fuera de documentación, manteniendo una lista blanca mínima para `docs-dev` |
| `.agent/rules/agy-workspace.md` | Nivel de proyecto | Aislamiento de directorios entre herramientas, prioridad de enrutamiento de Skills y prefijos literales fijos para reutilizar autorizaciones del sandbox |
| `.agent/rules/auto-lint-after-edit.md` | Nivel de proyecto | Ejecución inmediata de lint en serie dentro de Pods K3s tras editar código (evitando picos de concurrencia y `--fix` en frontend) |
| `.agent/hooks.json` + `scripts/hook-command-policy.py` | Reutilización doble protocolo | Un único analizador estático compatible con `--protocol codex|agy` que bloquea compilaciones y servidores en el host |
| `scripts/hook-docs-sidebar.py` | Reutilización doble protocolo | Huella SHA-256 del conjunto de rutas `docs/**/*.md` + `flock` para sincronización incremental del sidebar con sobrecarga cero al editar contenido |
| `.agent/plugins/local-k3s-mcp/*` | Plugin de proyecto | Versiones fijadas + IP LAN física + solo lectura y tope de 100 filas en TOML + borrado de secreto en proceso Node + silencio de `fd 2` |

---

## Navegación de la serie

- Anterior: [Proxy MCP de carga diferida y grupos de pestañas por sesión en Chrome: arranque bajo demanda de navegador, contenedores y agrupación automática](/es/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)
- Índice: [Google Antigravity (AGY) Ingeniería en Práctica · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Siguiente: [Respaldo del entorno local de AGY, adaptación multiplataforma e inicialización en un solo comando](/es/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
