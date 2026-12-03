---
title: "Respaldo del entorno local de AGY, adaptación multiplataforma e inicialización en un solo comando"
date: 2026-11-28 19:25:00
updated: 2026-11-28 19:20:00
tags:
  - Antigravity
  - Gemini
  - Ingeniería Práctica
categories:
  - Guía Práctica de Antigravity
series: antigravity-advanced
series_index: 4
description: "Tras acumular scripts, Hooks, Skills y extensiones en los tres artículos anteriores, ¿cómo condensar 1.4 GB de ~/.gemini en un repositorio privado de respaldo de 1.1 MB? Desglose de sync.py por lista blanca, fusión de campos JSON entre máquinas, puertas de verificación contra filtraciones, adaptación de scripts a macOS/Windows, ID fijo de extensión en Chrome e inicialización en un comando con init.sh."
cover: /img/antigravity/adv-04-cover.webp
---

Al terminar los tres artículos anteriores, mi equipo local ya reunía todo un conjunto de piezas de ingeniería afinadas al detalle: el lanzador `agyr`, el selector de sesiones por directorio, la barra de título en cinco colores, el proxy MCP de carga diferida (lazy-loading), los Hooks anti-escape, las Skills globales y la extensión de grupos de pestañas para Chrome.

Cuanto más cómodo se volvía el entorno, más crecía una inquietud muy real: **si mañana falla el disco o cambio a un macOS o a una nueva máquina de desarrollo, ¿tendré que reconstruirlo todo pieza por pieza consultando mis notas?**

Revisé en GitHub varias herramientas de respaldo ya existentes para Antigravity (`antigravity-storage-manager`, `antigravity-sync`, etc.) y comprobé que la mayoría solo cubren el IDE y el historial de conversaciones, dejando fuera los scripts propios de la CLI repartidos entre `~/.gemini/bin`, `~/.agents/skills`, `~/.agy-powerline`, `systemd` y `~/.zshrc`. Por otro lado, meter el directorio completo en Git o enlazarlo con GNU Stow contaminaría el repositorio al instante con 1.1 GB de bases de sesiones, 244 MB de `node_modules` y archivos de caché escritos continuamente en tiempo de ejecución.

Este artículo documenta la **solución de respaldo e inicialización sin dependencias de terceros** que terminé implantando: un conjunto ligero de `manifest.json` + `sync.py` + `init.sh`, acompañado de adaptaciones multiplataforma y un temporizador diario con `systemd --user`, para lograr «respaldos automáticos invisibles en el día a día y restauración completa en una máquina nueva con un solo `./init.sh`».

<!-- more -->

![Respaldo por lista blanca del entorno AGY, adaptación multiplataforma e inicialización en un solo comando](/img/antigravity/adv-04-backup-bootstrap-architecture.webp)

---

## 1. Primero: distinguir qué parte de esos 1.4 GB merece entrar en Git

Antes de escribir una sola línea de script, medí el tamaño real en disco con `du -sh ~/.gemini/*`. El resultado resultó muy revelador: **de los 1.4 GB totales, el código propio y la configuración realmente irremplazable suman apenas 1.1 MB**:

| Capa | Rutas y tamaño medido | Estrategia de respaldo |
| :--- | :--- | :--- |
| **Configuración y scripts clave (~1.1 MB)** | `~/.gemini/bin/` (92K)<br/>`~/.gemini/config/` (544K, excluyendo `node_modules`)<br/>`~/.gemini/antigravity-cli/{settings.json,title.py}`<br/>`~/.gemini/chrome-tab-group-ext/` (20K)<br/>`~/.gemini/memory/knowledge-graph.jsonl` (108K)<br/>`~/.agents/skills/` (excluyendo `synced/` en la nube)<br/>`~/.agy-powerline/{statusline.config.json,install.json,statusline.js}`<br/>`~/.config/systemd/user/antigravity-cli-daemon.service` | **Lista blanca estricta en un repositorio Git privado** |
| **Dependencias reconstruibles (244 MB)** | `~/.gemini/mcp-servers/*` | **No respaldar `node_modules`**; guardar solo los 4 pares `package.json` + `package-lock.json` y restaurar en 10 segundos con versiones exactas mediante `npm ci` |
| **Credenciales sensibles (8 KB)** | `~/.gemini/secrets/jira.env` | **Nunca subir al repositorio**; incluir únicamente la plantilla `templates/jira.env.example` |
| **Datos voluminosos en ejecución (1.1 GB)** | `~/.gemini/antigravity-cli/{conversations,brain,log,cache}` | **Fuera de Git**; si hace falta archivado, usar respaldo en frío aparte con `sqlite3.backup()` |

Dos rincones especialmente fáciles de olvidar que detecté sobre la marcha:
- `~/.agents/skills/`: aquí viven las Skills globales personalizadas (como `code-review`, `debug-root-cause` y `git-commit`), no dentro de `~/.gemini/`; el subdirectorio `synced/` en la misma ruta se sincroniza automáticamente desde la nube y debe excluirse.
- `~/.gemini/memory/knowledge-graph.jsonl`: la memoria del grafo de conocimiento entre sesiones es JSONL en texto plano; al incluirla en el repositorio Git privado ganas gratis un historial completo de cambios de la memoria.

---

## 2. Desacoplar limpiamente `agyr` de `~/.zshrc`

Nunca conviene respaldar `~/.zshrc` entero: suele mezclar configuración específica de cada máquina como rutas de CUDA, proxies corporativos o variables locales.

Extraje las 80 líneas de configuración de entorno de D-Bus/Keyring y la función `agyr()` del primer artículo a un archivo independiente `~/.gemini/bin/agyr.zsh` (aprovechando para cambiar `/home/user/.local/bin` por `$HOME/.local/bin`) y dejé al final de `~/.zshrc` únicamente un bloque de tres líneas delimitado por marcadores:

```zsh
# >>> ai-env agyr >>>
[[ -r "$HOME/.gemini/bin/agyr.zsh" ]] && source "$HOME/.gemini/bin/agyr.zsh"
# <<< ai-env agyr <<<
```

Así, el script de restauración puede añadir o actualizar ese bloque de forma idempotente en cualquier equipo nuevo **sin sobrescribir ni romper jamás el `.zshrc` preexistente**.

---

## 3. Sincronizador por lista blanca: normalización de rutas, fusión entre máquinas y puertas contra filtraciones

Evité introducir `chezmoi` (no quería instalar otra herramienta ni memorizar reglas `.tmpl` solo para respaldar AGY) y escribí `manifest.json` + `sync.py` usando únicamente la biblioteca estándar de Python, reservando los directorios de nivel superior `files/agy/`, `files/claude/` y `files/codex/` para poder incorporar otras herramientas de IA en el futuro.

El flujo de datos completo es el siguiente:

{% mermaid %}
flowchart LR
    LOC["Archivos locales<br/>~/.gemini · ~/.agents · ~/.agy-powerline"] --> EXP["sync.py export"]
    EXP --> NORM["Normalización de rutas<br/>$HOME → __HOME__<br/>node → __NODE__"]
    NORM --> STRIP["strip_keys elimina campos por máquina<br/>trustedWorkspaces / remoteControlHostname"]
    STRIP --> CHK{"sync.py check<br/>Antifiltración / límite 2 MB / nombres prohibidos"}
    CHK -- "Alerta detectada" --> BLOCK["Bloquear commit + alerta de escritorio"]
    CHK -- "Aprobado" --> GIT["Repositorio Git privado<br/>(ai-env-backup)"]
    GIT --> RES["sync.py restore"]
    RES --> MERGE["Expandir __HOME__/__NODE__<br/>Conservar campos locales existentes"]
    MERGE --> NEW["Nueva máquina / otro equipo"]
{% endmermaid %}

### 1. Por qué es imprescindible fusionar campos JSON (`strip_keys`)

Con una sola máquina de desarrollo, copiar archivos enteros parece funcionar sin problemas; pero en cuanto sincronizas entre un Linux del trabajo y un macOS personal, hay dos archivos que entran inevitablemente en conflicto:
- `trustedWorkspaces` en `settings.json` (las rutas de repositorios de ambas máquinas son totalmente distintas);
- `userSettings.cliRemoteControlHostname` y `remoteControlHostname` en `config.json` (cada máquina tiene su propio nombre de instancia de control remoto).

Declarar `strip_keys` en `manifest.json` desacopla ambos casos de raíz:

```json
{
  "version": 2,
  "placeholder": "__HOME__",
  "node_placeholder": "__NODE__",
  "max_file_bytes": 2097152,
  "items": [
    {
      "id": "gemini-config-json",
      "type": "file",
      "source": ".gemini/config/config.json",
      "repo": "files/agy/gemini/config/config.json",
      "templated": true,
      "mode": "0600",
      "strip_keys": [
        "userSettings.cliRemoteControlHostname",
        "userSettings.remoteControlHostname"
      ]
    },
    {
      "id": "gemini-cli-settings",
      "type": "file",
      "source": ".gemini/antigravity-cli/settings.json",
      "repo": "files/agy/gemini/antigravity-cli/settings.json",
      "templated": true,
      "mode": "0600",
      "strip_keys": ["trustedWorkspaces"]
    }
  ]
}
```

Al exportar, `sync.py` elimina automáticamente esas claves y sustituye el resultado local de `shutil.which("node")` (por ejemplo `/usr/bin/node`) por `__NODE__`. Al restaurar, si el JSON ya existe en la máquina de destino, vuelve a inyectar los campos locales originales y expande `__NODE__` a la ruta real de Node en ese equipo (por ejemplo `/opt/homebrew/bin/node` en macOS con Apple Silicon):

```python
def restore_file(src: Path, dest: Path, *, templated: bool, replacements: list[tuple[str, str]],
                 strip_keys: list[str] | None = None, mode: int | None = None) -> None:
    raw = src.read_bytes()
    if templated and is_text_bytes(raw):
        text = apply_replacements(raw.decode("utf-8"), replacements)
        raw = text.encode("utf-8")

    if strip_keys and dest.is_file() and is_text_bytes(raw):
        incoming = json.loads(raw.decode("utf-8"))
        existing = json.loads(dest.read_text(encoding="utf-8"))
        if isinstance(incoming, dict) and isinstance(existing, dict):
            for key_path in strip_keys:
                found, val = get_nested(existing, key_path)
                if found:
                    set_nested(incoming, key_path, val)
            raw = (json.dumps(incoming, ensure_ascii=False, indent=2) + "\n").encode("utf-8")

    write_file_atomic(dest, raw, mode=mode)
```

### 2. Cuádruple puerta de verificación contra filtraciones antes del commit (`sync.py check`)

Que el repositorio sea privado no justifica bajar la guardia. Antes de ejecutar `git commit`, `sync.py push` obliga a pasar cuatro comprobaciones y, si salta cualquiera de ellas, aborta de inmediato y lanza una notificación de escritorio:

- **Directorios y nombres prohibidos**: rechaza cualquier `secrets/`, `node_modules/`, `.git/`, `*.env` (solo permite `*.env.example`), `*.key`, `*.pem` y `*.db`;
- **Límite de 2 MB por archivo**: evita subir por descuido una base SQLite o un binario colado en un directorio de la lista blanca;
- **Expresiones regulares de secretos**: escanea patrones como `ghp_`/`gho_`, `sk-`, `AKIA...`, `PRIVATE KEY` y `JIRA_PERSONAL_TOKEN=<valor no vacío>`;
- **Verificación de rutas sin normalizar**: comprueba que ninguna entrada marcada como `templated` conserve el `$HOME` literal de la máquina de origen.

---

## 4. Las 4 adaptaciones multiplataforma que deciden si todo funciona en macOS y Windows

Una vez montado el repositorio de respaldo, revisé línea por línea los scripts de los artículos 1 y 2 frente a macOS y Windows. Encontré 4 fallos garantizados fuera de Linux y los corregí todos:

| Implementación original | Qué falla al cambiar de sistema | Adaptación multiplataforma |
| :--- | :--- | :--- |
| `title.sh` (`mapfile` de bash 4 + `jq` + `sha256sum`) | El bash 3.2 por defecto en macOS **no tiene `mapfile`** ni `sha256sum` (allí se llama `shasum -a 256`) | Reescrito en 80 líneas de `title.py` sin dependencias; `settings.json` apunta ahora a `python3 ~/.gemini/antigravity-cli/title.py` |
| `ask-question-state.py` solo llamaba a `xdotool` / `notify-send` | En macOS falla en silencio sin notificaciones y `/tmp` estaba fijo | Migrado a `tempfile.gettempdir()` y añadida rama `sys.platform == "darwin"` usando `osascript` para consultar la terminal en primer plano y mostrar notificaciones del sistema |
| `chrome-devtools-mcp-lazy.py` fijaba `/usr/bin/google-chrome` e `import fcntl` | En macOS la ruta es `/Applications/Google Chrome.app/...`; Python nativo en Windows lanza `ImportError: fcntl` | Detección automática de Chrome/Docker según `sys.platform`; `fcntl` en POSIX y `msvcrt` en Windows; `mcp_config.json` arranca directamente con `python3` eliminando el envoltorio `.sh` |
| `chrome-tab-group-ext` sin campo `"key"` | Chrome calcula el ID de la extensión aplicando hash a la ruta absoluta local; al cambiar de usuario o sistema, el ID cambia y toca copiarlo a mano | Se incrusta una clave pública RSA fija en el campo `"key"` de `manifest.json` para fijar de forma permanente el mismo Extension ID en cualquier equipo |

### 1. Fijar un ID permanente para una extensión de Chrome sin empaquetar

Poca gente sabe cómo calcula Chrome el ID de una extensión sin empaquetar: si `manifest.json` no incluye `"key"`, Chrome hace el hash de la ruta absoluta de la carpeta; **en cuanto añades una clave pública RSA en formato DER codificada en Base64 dentro de `"key"`, Chrome deriva el ID exclusivamente de los primeros 16 bytes del SHA-256 de esa clave pública (mapeados al rango `a-p`)**, produciendo siempre el mismo ID de 32 caracteres en cualquier sistema operativo y directorio:

```python
import base64, hashlib, subprocess

# Extrae solo la clave pública para manifest.json; descarta la clave privada sin escribirla en disco
priv = subprocess.check_output(["openssl", "genrsa", "2048"], stderr=subprocess.DEVNULL)
pub_der = subprocess.check_output(["openssl", "rsa", "-pubout", "-outform", "DER"], input=priv, stderr=subprocess.DEVNULL)
b64_key = base64.b64encode(pub_der).decode("ascii")
digest = hashlib.sha256(pub_der).hexdigest()[:32]
ext_id = "".join(chr(ord("a") + int(c, 16)) for c in digest)
print("EXT_ID =", ext_id)
print("PUB_KEY =", b64_key)
```

Pega el `PUB_KEY` generado en el campo `"key"` de `~/.gemini/chrome-tab-group-ext/manifest.json`, guarda `EXT_ID` en el archivo `extension_id` del mismo directorio e inclúyelo en el repositorio de respaldo. En cada equipo nuevo bastará cargar la carpeta una vez, sin volver a copiar y pegar IDs de extensión.

### 2. Notificaciones nativas en macOS resistentes a inyección (`ask-question-state.py`)

Un detalle importante que conviene cuidar: al invocar `osascript` desde Python para mostrar notificaciones en macOS, **nunca interpoles el título ni el cuerpo dentro de la cadena de AppleScript con un f-string** (un nombre de proyecto con comillas provoca error de sintaxis o inyección de comandos). Pasarlos como argumentos mediante `on run argv` es la forma limpia y segura:

```python
if sys.platform == "darwin":
    osascript = shutil.which("osascript")
    if osascript:
        script = "on run argv\ndisplay notification (item 2 of argv) with title (item 1 of argv)\nend run"
        subprocess.Popen(
            [osascript, "-e", script, title, body],
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            start_new_session=True, close_fds=True,
        )
```

---

## 5. Inicialización en un comando (`init.sh`) y respaldo automático diario

Tener `sync.py restore` no basta: al estrenar máquina quiero hacer `git clone`, ejecutar un único `./init.sh` y que todo lo automatizable quede listo sin intervención manual.

{% mermaid %}
sequenceDiagram
    participant U as Desarrollador (nueva máquina)
    participant I as ./init.sh
    participant S as sync.py restore
    participant N as npm ci (mcp-servers)
    participant D as systemd --user

    U->>I: ./init.sh
    I->>I: [1/5] Comprobar python3/git/node/npm/jq/xdotool
    I->>S: [2/5] Restaurar configuración, expandir __HOME__/__NODE__, inyectar .zshrc
    I->>I: [3/5] Crear secrets/ con permisos 0700 y colocar jira.env.example
    I->>N: [4/5] Recorrer los 4 directorios MCP y ejecutar npm ci con versiones fijadas
    I->>D: [5/5] Habilitar demonio remote-control y temporizador diario
    I-->>U: Mostrar lista manual final (login agy / rellenar jira.env / cargar extensión)
{% endmermaid %}

`init.sh` admite `--target DIR` y `--skip-npm`, pensados expresamente para ensayar restauraciones una y otra vez en directorios vacíos bajo `/tmp` (**un respaldo que nunca se ha probado equivale a no tener respaldo**):

```bash
# Simula la restauración en un equipo macOS con espacios de trabajo y nombre de host previos
python3 sync.py restore --target /tmp/test-cross-machine --node-bin /opt/homebrew/bin/node

# Ejecuta init.sh dos veces para confirmar idempotencia (sin duplicar .zshrc y con permisos 700/600/755 exactos)
./init.sh --target /tmp/test-restore --skip-npm
./init.sh --target /tmp/test-restore --skip-npm
```

Por último, un temporizador de `systemd --user` resuelve el fallo humano inevitable de olvidarse de hacer `push` manual dos semanas después:

```ini
# ~/.config/systemd/user/ai-env-backup.timer
[Unit]
Description=Daily backup of local AI/AGY environment

[Timer]
OnCalendar=*-*-* 20:30:00
RandomizedDelaySec=10m
Persistent=true

[Install]
WantedBy=timers.target
```

`Persistent=true` garantiza que, aunque el equipo esté apagado a las 20:30, la tarea se ejecute automáticamente en el siguiente arranque. El `service` asociado invoca `python3 .../sync.py push --quiet`: si no hay cambios sale en silencio con código 0, y solo cuando detecta modificaciones (por ejemplo en el grafo de conocimiento o en un script) y se supera el escaneo de seguridad realiza el commit y el push por SSH.

{% note info %}
Después de configurar el temporizador en `systemd --user`, **ejecuta siempre una prueba manual con `systemctl --user start <service>`** en lugar de darlo por bueno solo mirando la lista de `timer`: el entorno en segundo plano de `systemd` es muy reducido y únicamente una ejecución real confirma que la clave SSH, los datos de autor de Git y el envío remoto funcionan sin tropiezos.
{% endnote %}

---

## Navegación de la serie

- Anterior: [Aislamiento de `.agent/` a nivel de proyecto, Hooks de doble protocolo y plugins de solo lectura para DB/Redis](/es/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)
- Siguiente: [Control paralelo de Chrome desde múltiples sesiones sin colisiones: propiedad de pestañas, exclusión mutua de escritorio y sexto color de estado](/es/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)
- Índice: [Google Antigravity (AGY) Ingeniería en Práctica · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Serie básica: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
