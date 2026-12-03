---
title: "Mejorar la experiencia de arranque de agy: lanzador agyr, aislamiento de sesiones por directorio y notificaciones de terminal en cinco colores"
date: 2026-11-28 17:25:00
updated: 2026-11-28 17:25:00
tags:
  - Antigravity
  - Gemini
  - Ingeniería Práctica
categories:
  - Guía Práctica de Antigravity
series: antigravity-advanced
series_index: 1
description: "Primer paso para convertir agy CLI en herramienta principal de uso intensivo: envoltorio agyr en ~/.zshrc para resolver la reautenticación por SSH, aislamiento de sesiones por directorio y derivación automática de Project, combinado con Hooks, title.sh y agy-powerline para mostrar estados de ventana en cinco colores y alertas al perder el foco."
cover: /img/antigravity/adv-01-cover.webp
---

Cuando utilizas `agy` CLI como herramienta principal a diario, lo que termina desgastando no suele ser la precisión del modelo al escribir código, sino cuatro pequeños roces alrededor del flujo de trabajo:

1. **Reautenticación constante al conectar por SSH**: aunque ya hayas iniciado sesión en el escritorio local de tu máquina de desarrollo, al entrar por SSH y ejecutar `agy` vuelve a aparecer el enlace de autenticación OOB;
2. **Sesiones mezcladas entre múltiples repositorios**: si trabajas con tres o cuatro repositorios a la vez, basta un descuido en la lista nativa para reanudar una sesión vieja del proyecto vecino, contaminando el contexto o incluso editando el directorio equivocado;
3. **Mapeo manual de proyectos**: quieres aislar cada repositorio en su propio Project, pero sin tener que editar `~/.zshrc` cada vez que clonas un repositorio nuevo;
4. **Pérdida de visibilidad en paneles divididos**: con varias sesiones corriendo en paralelo en Terminator, en cuanto cambias al navegador para leer documentación ya no sabes qué ventana terminó, cuál falló o cuál está bloqueada en `ask_question` esperando que elijas una opción.

En este artículo desgloso la configuración exacta que ejecuto a diario en mi máquina: toda la cadena depende únicamente de la biblioteca estándar de Python, `jq`, `xdotool` y `notify-send`. Los scripts y configuraciones que aparecen abajo provienen directamente de mis archivos reales (solo se han anonimizado el nombre de usuario y el hostname).

<!-- more -->

![Arquitectura integrada del lanzador agyr, aislamiento por directorio y sincronización de estado de terminal](/img/antigravity/adv-01-agyr-architecture.webp)

---

## Cómo se siente en el uso diario

Veamos primero las tres vistas con las que trabajas cada día tras aplicar estos cambios: el selector de sesiones filtrado por directorio, la barra de título de Terminator en cinco colores y la barra de estado inferior tipo cápsula de doble línea:

![Vista previa del selector de sesiones agy-pick, títulos de ventana en cinco colores de title.sh y barra de estado agy-powerline](/img/antigravity/adv-01-terminal-preview.webp)

Al entrar en cualquier repositorio solo escribes un comando: `agyr`. Todo lo demás —reutilización de credenciales, filtrado de sesiones, asignación de Project, actualización del título y notificaciones en segundo plano— queda automatizado.

{% note info %}
**Nota de evolución**: este artículo documenta la primera arquitectura implementada en Linux (`agyr()` incrustada en `~/.zshrc` + títulos de cinco colores en `title.sh`). Posteriormente, para facilitar la reutilización multiplataforma (macOS + Linux) y la depuración visual concurrente, se extrajo un archivo `agyr.zsh` independiente y se sustituyó `title.sh` por `title.py` en Python puro en [#4 Respaldo local, adaptación multiplataforma e inicialización](/es/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/), y en [#5 Control paralelo de Chrome y estado naranja de UI](/es/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) se amplió a una barra de estado de seis colores. Si piensas copiar esta configuración tal cual, conviene revisar también esas dos entregas.
{% endnote %}

---

## 1. Tomar el control del punto de entrada con `agyr()` en `~/.zshrc`

Veamos primero la lógica de decisión al arrancar `agyr`: cuándo reenvía argumentos directamente, cuándo abre el selector interactivo y cuándo inyecta `--project` de forma automática:

{% mermaid %}
flowchart TD
    IN["Ejecutar agyr [args...] en terminal"] --> SSH{"¿SSH_* presente y D-Bus local disponible?"}
    SSH -- "Sí" --> UNSET["Subproceso env -u SSH_* para reutilizar Keyring"]
    SSH -- "No" --> RAW["Invocar command agy directamente"]
    UNSET --> TTY{"¿Terminal interactiva sin args o solo -r?"}
    RAW --> TTY
    TTY -- "Sin args" --> PICK1["agy-pick.py --new-first<br/>+ Nueva sesión primero"]
    TTY -- "Solo -r / --resume" --> PICK2["agy-pick.py<br/>Historial reciente primero"]
    TTY -- "Otros args" --> SUB
    PICK1 --> SUB{"¿Subcomando o -h/-v?"}
    PICK2 --> SUB
    SUB -- "Sí (mcp/plugin/models...)" --> PASS["Reenviar tal cual, sin flags de sesión"]
    SUB -- "No" --> HAS{"¿Ya incluye --project / -r / -c?"}
    HAS -- "Sí" --> EXEC["Ejecutar agy"]
    HAS -- "No" --> PROJ["agy-project.py deriva y crea Project JSON<br/>añade --project <slug>"]
    PROJ --> EXEC
{% endmermaid %}

### 1. Reutilizar el Keyring de escritorio ya desbloqueado por SSH

Al principio, cada vez que entraba por SSH a mi equipo Linux de desarrollo y ejecutaba `agy`, me obligaba a repetir la autorización OOB. Al diagnosticarlo, la causa resultó muy clara:

- Las sesiones SSH carecen por defecto de `XDG_RUNTIME_DIR` y `DBUS_SESSION_BUS_ADDRESS`, por lo que no pueden conectar con el Keyring de escritorio ya desbloqueado;
- Aún más sutil: **en cuanto `agy` detecta `SSH_CONNECTION`, `SSH_CLIENT` o `SSH_TTY` en las variables de entorno, omite deliberadamente el Keyring de escritorio** y recurre al flujo remoto OOB.

La solución consta de dos pasos: completar las rutas del bus de sesión en `~/.zshrc`, pero **nunca ejecutar `unset SSH_*` de forma global en la shell exterior** (eso rompería el prompt, la detección del portapapeles y otras herramientas sensibles a SSH). En su lugar, eliminamos esas tres variables únicamente al lanzar el subproceso de `agy`:

```zsh
# Reutilizar el Keyring de escritorio (D-Bus) y el display al entrar por SSH para evitar reautenticaciones en agy
if [[ -z "${XDG_RUNTIME_DIR:-}" && -d "/run/user/$(id -u)" ]]; then
    export XDG_RUNTIME_DIR="/run/user/$(id -u)"
fi
if [[ -z "${DBUS_SESSION_BUS_ADDRESS:-}" && -S "${XDG_RUNTIME_DIR:-}/bus" ]]; then
    export DBUS_SESSION_BUS_ADDRESS="unix:path=${XDG_RUNTIME_DIR}/bus"
fi
if [[ -n "${SSH_CONNECTION:-}" && -z "${DISPLAY:-}" ]]; then
    export DISPLAY=":1"
fi

# Activar la compactación automática al 80% del contexto para no improvisar cerca del límite
export AGY_CLI_AUTO_COMPACT_OVERRIDE="80%"
```

### 2. La función `agyr()` completa

```zsh
agyr() {
    local agyr_arg
    local -a agyr_defaults
    local -a agyr_cmd=(command agy)

    # agy omite el Keyring local al detectar variables SSH_*; limpiarlas solo para el subproceso cuando el bus local existe
    if [[ -S "${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/bus" && ( -n "${SSH_CONNECTION:-}" || -n "${SSH_CLIENT:-}" || -n "${SSH_TTY:-}" ) ]]; then
        agyr_cmd=(env -u SSH_CONNECTION -u SSH_CLIENT -u SSH_TTY agy)
    fi

    # Arranque interactivo sin argumentos o solo con -r/--resume: abrir selector filtrado por directorio/repositorio
    if [[ -t 0 && -t 1 ]]; then
        if (( $# == 0 )); then
            local picked
            picked="$(python3 "$HOME/.gemini/bin/agy-pick.py" --new-first)" || return $?
            if [[ "$picked" != "__NEW__" ]]; then
                set -- -r "$picked"
            fi
        elif (( $# == 1 )) && [[ "$1" == "-r" || "$1" == "--resume" ]]; then
            local picked
            picked="$(python3 "$HOME/.gemini/bin/agy-pick.py")" || return $?
            if [[ "$picked" == "__NEW__" ]]; then
                shift
            else
                set -- -r "$picked"
            fi
        fi
    fi

    # Reenviar directamente subcomandos y flags de ayuda/versión sin añadir parámetros de sesión
    case "${1:-}" in
        acp|agent|agents|changelog|conversations|help|install|mcp|mic-serve|models|plugin|plugins|remote-control|update)
            "${agyr_cmd[@]}" "$@"
            return
            ;;
    esac
    for agyr_arg in "$@"; do
        case "$agyr_arg" in
            -h|--help|-v|--version)
                "${agyr_cmd[@]}" "$@"
                return
                ;;
        esac
    done

    # Aquí puedes añadir presets locales de permisos; déjalo vacío para usar el sandbox por defecto
    agyr_defaults=()

    # No sobrescribir --project si ya se pasó explícitamente un proyecto o un flag de reanudación
    local has_project_or_resume=0
    for agyr_arg in "$@"; do
        case "$agyr_arg" in
            --project|--project=*|--new-project|-r|--resume|--resume=*|--conversation|--conversation=*|-c|--continue)
                has_project_or_resume=1
                ;;
        esac
    done

    # Derivar automáticamente y crear de forma diferida el Project nativo del repositorio/directorio actual
    if (( ! has_project_or_resume )); then
        local auto_project
        auto_project="$(python3 "$HOME/.gemini/bin/agy-project.py" 2>/dev/null)" || auto_project=""
        if [[ -n "$auto_project" ]]; then
            agyr_defaults+=(--project "$auto_project")
        fi
    fi

    "${agyr_cmd[@]}" "${agyr_defaults[@]}" "$@"
}
```

### 3. Problema real: no mezclar `--remote-control` dentro de `agyr`

En mi primera versión añadí `--remote-control` dentro de `agyr_defaults` pensando que así podría retomar cualquier terminal desde el móvil o la web. El resultado fue inmediato: al abrir cinco o seis paneles divididos, la interfaz web se llenó de instancias con nombres aleatorios imposibles de distinguir entre sí.

El enfoque correcto es quitar por completo el control remoto de los argumentos del lanzador y delegar una única instancia residente a un servicio de usuario de `systemd` (`~/.config/systemd/user/antigravity-cli-daemon.service`):

```ini
[Unit]
Description=antigravity remote-control daemon
After=network.target
StartLimitIntervalSec=0

[Service]
Type=simple
ExecStart=/home/user/.local/bin/agy remote-control serve
Restart=on-failure
RestartSec=10s
RestartPreventExitStatus=3
TimeoutStopSec=30s
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=default.target
```

Combinado con `"cliRemoteControlHostname": "my-dev-host"` en `~/.gemini/config/config.json`, el equipo arranca siempre con una única instancia de nombre fijo, cada terminal se limita a su trabajo y desaparecen las instancias fantasma en la web.

---

## 2. Derivación automática de Project sin hardcodear rutas (`agy-project.py`)

Al principio consideré mantener un bloque `case "$PWD"` en `.zshrc` para asignar `--project` a cada repositorio habitual. A las dos líneas lo descarté: tener que editar `.zshrc` cada vez que clonas un repositorio nuevo solo añade carga de mantenimiento innecesaria.

Una solución mucho más limpia es derivar el proyecto automáticamente a partir del directorio actual y crear el archivo JSON de forma diferida solo si todavía no existe:

- Primero ejecuta `git -C <cwd> rev-parse --show-toplevel`, de modo que invocar `agyr` desde cualquier subdirectorio de un repositorio siempre converge al mismo directorio raíz de Git;
- Si no estás dentro de un repositorio Git, recurre a la ruta real `realpath(cwd)`;
- Excluye explícitamente `/`, `$HOME`, `/tmp` y `/tmp/*` para no crear proyectos basura en directorios genéricos;
- Convierte el nombre de la ruta en un slug válido y, si colisiona con nombres reservados (cadena vacía o `default-cli-project`), usa los primeros 8 caracteres del hash SHA-256 de la ruta;
- Escribe `~/.gemini/config/projects/<slug>.json` con creación atómica `os.open(..., O_WRONLY | O_CREAT | O_EXCL)`, evitando sobrescrituras o JSON corruptos si varios terminales arrancan en paralelo.

La implementación completa vive en `~/.gemini/bin/agy-project.py`:

```python
#!/usr/bin/env python3
"""Resolve (and lazily create) a native Antigravity Project ID from the current directory."""
import argparse
import hashlib
import json
import os
import re
import subprocess

DEFAULT_PROJECTS_DIR = os.path.expanduser("~/.gemini/config/projects")
RESERVED_IDS = {"", "default-cli-project"}


def is_excluded(path: str, home: str) -> bool:
    return path in ("/", home, "/tmp") or path.startswith("/tmp/")


def detect_git_root(cwd: str, home: str) -> str | None:
    try:
        res = subprocess.run(
            ["git", "-C", cwd, "rev-parse", "--show-toplevel"],
            capture_output=True, text=True, timeout=2.0, check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    if res.returncode != 0 or not res.stdout.strip():
        return None
    top = os.path.realpath(res.stdout.strip())
    return None if is_excluded(top, home) else top


def resolve_root(cwd: str, home: str) -> str | None:
    real_cwd = os.path.realpath(cwd)
    git_root = detect_git_root(real_cwd, home)
    if git_root:
        return git_root
    return None if is_excluded(real_cwd, home) else real_cwd


def derive_project(root: str) -> tuple[str, str]:
    name = os.path.basename(root)
    slug = re.sub(r"[^a-z0-9-]+", "-", name.lower()).strip("-")[:64].strip("-")
    if slug in RESERVED_IDS:
        digest = hashlib.sha256(root.encode("utf-8")).hexdigest()[:8]
        slug = f"proj-{digest}"
    return slug, name or slug


def ensure_project_file(projects_dir: str, project_id: str, name: str) -> str:
    os.makedirs(projects_dir, exist_ok=True)
    path = os.path.join(projects_dir, f"{project_id}.json")
    if os.path.exists(path):
        return path
    payload = json.dumps(
        {"id": project_id, "name": name, "projectResources": {}},
        ensure_ascii=False, indent=2,
    ) + "\n"
    try:
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
    except FileExistsError:
        return path
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(payload)
    except Exception:
        try:
            os.unlink(path)
        except OSError:
            pass
        raise
    return path


def main() -> int:
    parser = argparse.ArgumentParser(description="Resolve/create native Antigravity Project ID.")
    parser.add_argument("--cwd", default=os.getcwd(), help="Target working directory")
    parser.add_argument("--projects-dir", default=DEFAULT_PROJECTS_DIR, help="Projects JSON directory")
    parser.add_argument("--dry-run", action="store_true", help="Print resolved project ID without writing JSON")
    args = parser.parse_args()

    home = os.path.realpath(os.path.expanduser("~"))
    root = resolve_root(args.cwd, home)
    if not root:
        return 0

    project_id, name = derive_project(root)
    if not args.dry_run:
        ensure_project_file(args.projects_dir, project_id, name)
    print(project_id)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

En cualquier momento puedes ejecutar `python3 ~/.gemini/bin/agy-project.py --dry-run` para verificar qué Project ID se derivaría en el directorio actual antes de persistir ningún archivo.

---

## 3. Selector de sesiones filtrado estrictamente por directorio (`agy-pick.py`)

Aislar el Project no bastaba por sí solo: en el selector nativo de reanudación seguían colándose de vez en cuando conversaciones antiguas de otros workspaces. Opté por escribir un selector TUI en Python sin dependencias externas (`~/.gemini/bin/agy-pick.py`) que consulta directamente el índice SQLite subyacente y filtra **exclusivamente las sesiones del directorio o repositorio actual**.

### Lógica clave de filtrado

```python
DB_PATH = os.path.expanduser("~/.gemini/antigravity-cli/conversation_summaries.db")
CONV_DIR = os.path.expanduser("~/.gemini/antigravity-cli/conversations")

def load_conversations(cwd: str) -> list[dict]:
    if not os.path.exists(DB_PATH):
        return []
    targets = {os.path.normpath(cwd), os.path.realpath(cwd)}
    git_root = detect_git_root(cwd)
    if git_root:
        targets.add(os.path.normpath(git_root))
        targets.add(git_root)

    # Abrir mediante URI en modo solo lectura para nunca interferir con las escrituras SQLite WAL de agy
    conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, timeout=2.0)
    try:
        rows = conn.execute("""
            SELECT conversation_id, title, preview, step_count, workspace_uris, last_modified_time
            FROM conversation_summaries
            WHERE step_count > 0
              AND COALESCE(parent_conversation_id, '') = ''
              AND (source = '' OR source = 'CORTEX_TRAJECTORY_SOURCE_CLI')
            ORDER BY last_modified_time DESC
        """).fetchall()
    finally:
        conn.close()

    items = []
    for cid, title, preview, steps, ws_json, mtime in rows:
        if not os.path.exists(os.path.join(CONV_DIR, f"{cid}.db")):
            continue
        uris = json.loads(ws_json) if ws_json else []
        if not any(uri_to_paths(u) & targets for u in uris if isinstance(u, str)):
            continue
        label = (title or preview or "(untitled)").replace("\n", " ").strip()
        items.append({"id": cid, "title": label, "steps": steps, "age": format_age(mtime)})
    return items
```

Hay cuatro detalles aquí que añadí tras encontrar problemas reales en el día a día:

1. **Modo solo lectura + comprobación de existencia del `.db`**: `conversation_summaries.db` opera en modo WAL, así que debe abrirse con `mode=ro`; además, tras purgar sesiones antiguas pueden quedar filas huérfanas en el índice, por lo que comprobar `conversations/<cid>.db` descarta entradas rotas.
2. **Descartar subagentes y sesiones vacías**: `step_count > 0` oculta sesiones abiertas y cerradas sin interacción, y `COALESCE(parent_conversation_id, '') = ''` filtra los registros internos de subagentes en segundo plano, dejando una lista mucho más limpia.
3. **Renderizado TUI directo contra `/dev/tty`**: como `agyr()` captura el resultado mediante sustitución de comandos `picked="$(python3 agy-pick.py ...)"`, `stdout` está redirigido a una variable; por eso la interfaz interactiva debe leer y escribir directamente en `/dev/tty`, y al confirmar emitir únicamente el `conversation_id` elegido (o `__NEW__`) por `stdout`.
4. **Alineación de caracteres anchos y doble ordenación por defecto**: calcula el ancho visual con `unicodedata.east_asian_width` para truncar títulos sin desplazar las columnas de `steps / age` a una segunda línea; ejecutar `agyr` sin argumentos pasa `--new-first` para poner `+ Nueva sesión` arriba del todo (Enter abre una sesión nueva al instante), mientras que `agyr -r` coloca la conversación más reciente en primer lugar (Enter la reanuda al instante).

---

## 4. Título de ventana en cinco colores + notificaciones al perder el foco (`hooks.json` + `title.sh`)

`agy` permite configurar un script `title` en `settings.json` para actualizar dinámicamente el título del terminal, pero el JSON en tiempo real que envía al script solo incluye `agent_state` y `tool_confirmation_pending`. Eso distingue entre «inactivo / ejecutando / esperando aprobación de herramienta / error», **pero no distingue cuándo el agente ha llamado a `ask_question` y está esperando que elijas una respuesta**.

En mi flujo habitual, `ask_question` es precisamente el caso que más tiempo hace perder: el título sigue indicando «ejecutando», crees que el agente está programando y, cuando vuelves diez minutos después, descubres que llevaba parado todo ese rato esperando que eligieras entre A o B.

### Cadena completa de sincronización de estados

La solución enlaza Hooks y `title.sh` mediante un archivo bandera (flag) local muy ligero:

{% mermaid %}
sequenceDiagram
    participant A as Gemini Agent
    participant H as hooks.json<br/>(ask-question-state.py)
    participant F as /tmp/agy-waiting-choice/
    participant T as title.sh (refresco periódico)
    participant D as Escritorio Linux (xdotool / notify-send)

    A->>H: PreToolUse (matcher: ask_question)
    H->>F: Escribir conv-<sha256[:24]>.flag
    H->>D: xdotool verifica foco fuera de terminal → notify-send 🔵 Esperando elección
    T->>F: Comprobar .flag existente y state != idle
    T-->>T: Iluminar barra de título 🔵 dir | title | branch
    Note over A,D: El usuario vuelve al terminal y responde
    A->>H: PostToolUse (matcher: ask_question)
    H->>F: Borrar .flag, el título vuelve a 🟣 En ejecución
    A->>H: Stop (NO_TOOL_CALL / ERROR)
    H->>F: Limpiar .flag residual + enfriamiento de 15 s
    H->>D: Si no tiene foco, enviar 🟢 Completado o 🔴 Error
{% endmermaid %}

### 1. Configuración de Hooks (`~/.gemini/config/hooks.json`)

```json
{
  "title-waiting-choice": {
    "PreToolUse": [
      {
        "matcher": "ask_question",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ask-question-state.py set",
            "timeout": 5
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "ask_question",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ask-question-state.py clear",
            "timeout": 5
          }
        ]
      }
    ],
    "Stop": [
      {
        "type": "command",
        "command": "python3 ~/.gemini/config/hooks/ask-question-state.py clear",
        "timeout": 5
      }
    ]
  }
}
```

### 2. Script de estado y notificaciones sin ruido (`ask-question-state.py`)

Si cada finalización disparara una notificación indiscriminadamente, te saltarían avisos en la esquina superior derecha incluso mientras miras fijamente el terminal. El script incorpora tres protecciones contra el ruido:

- **Detección de foco**: invoca `xdotool getactivewindow getwindowclassname`; si la ventana activa pertenece a la lista blanca de terminales (Terminator, Kitty, Alacritty, WezTerm, Ghostty, etc.), silencia el aviso;
- **Limitación de frecuencia de 15 segundos**: las notificaciones de `Stop` registran una marca de tiempo `notify-<key>.ts` por clave de sesión para evitar ráfagas en subturnos consecutivos;
- **Interruptor de silencio por entorno**: al grabar pantalla o presentar demos, basta `AGY_NO_NOTIFY=1` para silenciar todo; además, en `PreToolUse` **es obligatorio imprimir `{"decision": "allow"}`** para no bloquear la llamada a la herramienta.

```python
#!/usr/bin/env python3
"""Antigravity hook: track ask_question state for title.sh and send desktop notifications when unfocused."""
import hashlib, json, os, shutil, subprocess, sys, time
from pathlib import Path

STATE_DIR = Path("/tmp/agy-waiting-choice")
TERMINAL_CLASSES = (
    "terminator", "gnome-terminal", "kitty", "alacritty",
    "wezterm", "konsole", "xfce4-terminal", "tilix", "xterm", "ghostty",
)
STOP_NOTIFY_COOLDOWN_S = 15.0

def key_for(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()[:24]

def collect_keys(payload: dict) -> list[str]:
    conv_id = str(payload.get("conversationId") or payload.get("conversation_id") or "").strip()
    if conv_id:
        return ["conv-" + key_for(conv_id)]
    keys = []
    for raw in payload.get("workspacePaths") or []:
        if isinstance(raw, str) and raw.strip():
            keys.append("ws-" + key_for(os.path.realpath(raw.strip())))
    return keys

def terminal_is_focused() -> bool:
    if not os.environ.get("DISPLAY") or not shutil.which("xdotool"):
        return False
    res = subprocess.run(
        ["xdotool", "getactivewindow", "getwindowclassname"],
        capture_output=True, text=True, timeout=0.5, check=False,
    )
    return res.returncode == 0 and any(t in res.stdout.strip().lower() for t in TERMINAL_CLASSES)

def should_throttle(key: str) -> bool:
    stamp = STATE_DIR / f"notify-{key}.ts"
    now = time.time()
    try:
        if now - float(stamp.read_text().strip()) < STOP_NOTIFY_COOLDOWN_S:
            return True
    except (OSError, ValueError):
        pass
    stamp.write_text(f"{now}\n")
    return False

def send_desktop_notification(title: str, body: str, urgency: str = "normal") -> None:
    if os.environ.get("AGY_NO_NOTIFY") == "1" or not os.environ.get("DISPLAY"):
        return
    notify_bin = shutil.which("notify-send")
    if not notify_bin or terminal_is_focused():
        return
    subprocess.Popen(
        [notify_bin, "-a", "Antigravity", "-u", urgency, "-t", "6000", title, body],
        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        start_new_session=True, close_fds=True,
    )

def main() -> int:
    action = sys.argv[1] if len(sys.argv) > 1 else ""
    payload = json.load(sys.stdin) if not sys.stdin.isatty() else {}
    STATE_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    keys = collect_keys(payload)
    label = os.path.basename(str(payload.get("cwd") or "").rstrip("/")) or "agy"

    if action == "set":
        for k in keys:
            (STATE_DIR / f"{k}.flag").write_text("1\n")
        send_desktop_notification(f"🔵 Antigravity esperando elección ({label})", "El agente hizo una pregunta; vuelve al terminal para elegir una opción.")
        print('{"decision": "allow"}')
    elif action == "clear":
        for k in keys:
            (STATE_DIR / f"{k}.flag").unlink(missing_ok=True)
        if payload.get("hookEventName") == "Stop":
            reason = str(payload.get("terminationReason") or "")
            fully_idle = payload.get("fullyIdle", True)
            tk = keys[0] if keys else "global"
            if reason == "ERROR" and not should_throttle(tk):
                send_desktop_notification(f"🔴 Antigravity error ({label})", "La sesión se detuvo por un error; revisa el terminal para ver los detalles.", "critical")
            elif reason == "NO_TOOL_CALL" and fully_idle and not should_throttle(tk):
                send_desktop_notification(f"🟢 Antigravity completado ({label})", "La tarea actual ha finalizado.", "low")
        print("{}")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
```

### 3. Script de título de ventana en cinco colores (`~/.gemini/antigravity-cli/title.sh`)

Al escribir `title.sh` reapareció un error clásico de Bash con el que ya había tropezado creando barras de estado para Claude: si desempaquetas varios campos con `IFS=$'\t' read`, cuando `branch` o `title` llegan vacíos Bash colapsa los espacios consecutivos y desplaza a la izquierda todas las variables restantes. La solución definitiva es **una sola invocación de `jq` imprimiendo un campo por línea + `mapfile -t` en un array**, eliminando cualquier desalineación:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Parsear el JSON de estado en una sola llamada a jq; leer línea a línea evita que IFS colapse campos vacíos
mapfile -t FIELDS < <(
  jq -r '[
    (.agent_state // "idle"),
    (if .tool_confirmation_pending == true then "1" else "0" end),
    ((.subagents // []) | if type == "array" then map(select(type == "object" and .status == "running")) | length else 0 end | tostring),
    ((.task_count // 0) | if type == "number" and . > 0 then floor else 0 end | tostring),
    (.workspace.current_dir // .workspace.project_dir // .cwd // ""),
    (.vcs.branch // .workspace.vcs.branch // ""),
    (.conversation_title // .title // ""),
    (.conversation_id // .conversationId // .session_id // "")
  ] | map(tostring | gsub("[\r\n\t]+"; " ")) | .[]' 2>/dev/null || printf 'idle\n0\n0\n0\n\n\n\n\n'
)

STATE="${FIELDS[0]:-idle}"
CONFIRM="${FIELDS[1]:-0}"
RUNNING_SUBAGENTS="${FIELDS[2]:-0}"
RUNNING_TASKS="${FIELDS[3]:-0}"
CWD="${FIELDS[4]:-}"
BRANCH="${FIELDS[5]:-}"
TITLE="${FIELDS[6]:-}"
CONV_ID="${FIELDS[7]:-}"

WAITING_CHOICE="0"
if [ "$STATE" != "idle" ] && [ -d /tmp/agy-waiting-choice ]; then
  if [ -n "$CONV_ID" ]; then
    CONV_KEY=$(printf '%s' "$CONV_ID" | sha256sum)
    [ -f "/tmp/agy-waiting-choice/conv-${CONV_KEY:0:24}.flag" ] && WAITING_CHOICE="1"
  elif [ -n "$CWD" ]; then
    REAL_CWD=$(realpath -m "$CWD" 2>/dev/null || printf '%s' "$CWD")
    WS_KEY=$(printf '%s' "$REAL_CWD" | sha256sum)
    [ -f "/tmp/agy-waiting-choice/ws-${WS_KEY:0:24}.flag" ] && WAITING_CHOICE="1"
  fi
fi

if [ "$STATE" = "error" ]; then
  DOT="🔴"
elif [ "$WAITING_CHOICE" = "1" ]; then
  DOT="🔵"
elif [ "$CONFIRM" = "1" ]; then
  DOT="🟡"
elif [ "$STATE" != "idle" ] || [ "$RUNNING_SUBAGENTS" -gt 0 ] || [ "$RUNNING_TASKS" -gt 0 ]; then
  DOT="🟣"
else
  DOT="🟢"
fi

DIR=""
[ -n "$CWD" ] && DIR=$(basename "$CWD")
[ "${#TITLE}" -gt 32 ] && TITLE="${TITLE:0:31}…"

PARTS=()
[ -n "$DIR" ] && PARTS+=("$DIR")
[ -n "$TITLE" ] && PARTS+=("$TITLE")
[ -n "$BRANCH" ] && PARTS+=("$BRANCH")

if [ "${#PARTS[@]}" -eq 0 ]; then
  printf '%s agy\n' "$DOT"
else
  OUT="${PARTS[0]}"
  for ((i = 1; i < ${#PARTS[@]}; i++)); do OUT+=" | ${PARTS[$i]}"; done
  printf '%s %s\n' "$DOT" "$OUT"
fi
```

---

## 5. Barra de estado de doble línea (`agy-powerline`) y montaje en `settings.json`

El título de ventana resuelve la visibilidad cuando cambias de aplicación o trabajas con varios paneles; para la parte inferior del terminal activo opté directamente por el proyecto comunitario `agy-powerline` (mucho más práctico que mantener una barra de estado en shell, y además incluye ajuste automático de ancho e indicadores de cuota).

Mi `~/.agy-powerline/statusline.config.json` se divide en dos filas con responsabilidades claras: ubicación/estado del repositorio arriba y recursos/cuotas abajo:

| Fila | Widgets activos | Qué permite ver |
| :-: | :--- | :--- |
| **Primera fila** | `cwd(depth:2)` · `agentState` · `git(gitLink)` · `gitFiles` · `gitChanges` · `gitStash` · `gitWorktree` · `model` · `contextTokens(warn:65, crit:85)` · `mode` | En qué repositorio estoy, si la rama tiene cambios sin confirmar, qué modelo está activo y qué tan cerca está el contexto de llenarse |
| **Segunda fila** | `title(maxWidth:24)` · `tasks(alwaysShow)` · `queue` · `cacheHit` · `fiveHourPct` · `fiveHourReset` · `weeklyPct` · `weeklyReset` · `sessionTime` · `tokensToday` | Cuántas tareas en segundo plano o mensajes en cola hay, tasa de acierto de caché y margen restante de cuota de 5 horas y semanal |

Por último, registramos tanto `statusLine` como `title` en `~/.gemini/antigravity-cli/settings.json`:

```json
{
  "enableTerminalSandbox": true,
  "pickerGrouping": "grouped",
  "statusLine": {
    "type": "command",
    "command": "'/usr/bin/node' '/home/user/.agy-powerline/statusline.js'",
    "enabled": true
  },
  "title": {
    "type": "command",
    "command": "~/.gemini/antigravity-cli/title.sh",
    "enabled": true
  }
}
```

{% note info %}
Si activas `enableTerminalSandbox: true`, revisa de paso las entradas `permissions.deny` en `settings.json`: `read_file(...)` solo admite rutas de directorio exactas (por ejemplo `read_file(/home/user/.ssh)`), sin comodines `/**`; de lo contrario, la validación del sandbox fallará y bloqueará todos los comandos ejecutados dentro del entorno aislado.
{% endnote %}

---

## Inventario completo de scripts

Toda esta personalización reside en directorios de usuario y no modifica ningún repositorio de negocio:

| Archivo | Responsabilidad |
| :--- | :--- |
| `~/.zshrc` (`agyr`) | Reutilizar Keyring sobre SSH, abrir selector sin args / con `-r`, reenviar subcomandos e inyectar `--project` automáticamente |
| `~/.gemini/bin/agy-project.py` | Derivar desde la raíz de Git y crear atómicamente `~/.gemini/config/projects/<slug>.json` bajo demanda |
| `~/.gemini/bin/agy-pick.py` | Consultar `conversation_summaries.db` en solo lectura y filtrar estrictamente sesiones del directorio/repositorio actual |
| `~/.config/systemd/user/antigravity-cli-daemon.service` | Mantener una única instancia residente de `agy remote-control serve` (los detalles de Remote Control y `loginctl enable-linger` se cubren en [la entrega #12 de la serie base](/es/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)) |
| `~/.gemini/config/hooks.json` + `hooks/ask-question-state.py` | Rastrear el indicador de `ask_question` y enviar notificaciones de escritorio cuando el terminal no tiene el foco |
| `~/.gemini/antigravity-cli/title.sh` | Analizar el estado en tiempo real con una sola llamada a `jq` y renderizar el punto de cinco colores en el título |
| `~/.agy-powerline/statusline.config.json` | Barra de estado inferior de doble línea |

---

## Navegación de la serie

- Índice: [Google Antigravity (AGY) Ingeniería en Práctica · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Siguiente: [Proxy MCP de carga diferida y grupos de pestañas por sesión en Chrome: arranque bajo demanda de navegador, contenedores y agrupación automática](/es/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)
