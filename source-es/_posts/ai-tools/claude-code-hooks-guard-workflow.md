---
title: "Protege tu flujo de trabajo en Claude Code con Hooks"
date: 2026-04-21 10:00:00
updated: 2026-04-21 10:00:00
tags:
  - Claude Code
  - Hooks y Automatización
categories:
  - Herramientas de IA
series: claude-code-advanced
series_index: 10
description: "Cuatro casos reales de Hooks en Claude Code: interceptación del uso excesivo de Agent, formateo automático en C++, verificación de artículos de blog con capturas de pantalla y comprobación de compilación con hexo. Cada caso incluye el problema que lo motivó y el código completo."
cover: /img/covers/claude-extensions.webp
---

El mecanismo de Hooks de Claude Code te permite insertar lógica personalizada antes y después de cada invocación de herramientas. En un artículo anterior vimos cómo usar un Stop Hook para enviar notificaciones al finalizar una tarea; esta vez abordaremos cuatro escenarios aún más prácticos: **interceptar invocaciones innecesarias de Agent, formatear código automáticamente, verificar cambios en artículos mediante capturas de pantalla y comprobar la compilación antes de hacer commit**.

Todos tienen algo en común: cada uno surgió después de tropezar con un problema real.

<!-- more -->

---

## Vista rápida del mecanismo de Hooks

Los Hooks se configuran en el campo `hooks` de `~/.claude/settings.json` y admiten tres puntos de activación:

| Momento | Punto de activación | Uso habitual |
|---------|---------------------|--------------|
| `PreToolUse` | Antes de invocar la herramienta | Interceptación, validación y preprocesamiento |
| `PostToolUse` | Después de invocar la herramienta | Formateo, notificaciones y verificación |
| `Stop` | Al finalizar la sesión | Notificaciones y cierre |

Cada hook es un script que recibe por `stdin` la información de la invocación de herramienta en formato JSON: un código de salida `0` permite continuar y un código `2` bloquea la operación.

---

## Caso 1: interceptar el uso excesivo de Agent

**Problema real**: A veces Claude Code lanza una subinvocación de `Agent` para algo que una simple llamada a `Read` resolvería al instante: «ayúdame a leer ese archivo». Una invocación de `Agent` arranca un proceso nuevo y carga contexto, tardando varios segundos, mientras que un `Read` directo tarda apenas 0.1 segundos. Peor aún es el agente `Explore`: en cada llamada ejecuta una búsqueda extensa por todo el código, lo que resulta desproporcionado para una consulta simple.

**Script del hook** `~/.claude/hooks/pre_tool_use_agent_guard.py`:

```python
#!/usr/bin/env python3
"""
PreToolUse hook: bloquea el uso de la herramienta Agent para operaciones simples que pueden resolverse directamente con herramientas locales.
"""

import json
import sys

hook_input = json.load(sys.stdin)
tool = hook_input.get("tool_name", "")

if tool != "Agent":
    sys.exit(0)

tool_input = hook_input.get("tool_input", {})
prompt = tool_input.get("prompt", "").lower()
subagent_type = tool_input.get("subagent_type", "")

# Bloquear siempre Explore agent: la exploración local de código se hace directamente con Glob/Grep/Read
if subagent_type == "Explore":
    print(
        "Explore agent bloqueado: la exploración local de código debe usar directamente las herramientas Glob/Grep/Read, "
        "no se permite delegar mediante un subagent (regla de CLAUDE.md).",
        file=sys.stderr,
    )
    sys.exit(2)

# Palabras clave de operaciones simples (se bloquea si coincide)
SIMPLE_PATTERNS = [
    "read the following", "read file", "return full content",
    "get the content", "fetch the file", "list files",
    "search for", "find files", "grep for",
    "leer lo siguiente", "leer archivo", "listar archivos",
    "buscar", "encontrar archivo", "devolver contenido completo",
]

# Palabras clave de operaciones complejas (omite el bloqueo si coincide)
COMPLEX_PATTERNS = [
    "analizar", "comparar", "entender", "diseñar", "implementar", "evaluar",
    "planificar", "organizar", "informe",
    "analyze", "compare", "design", "implement", "evaluate", "report",
]

complex_matched = [p for p in COMPLEX_PATTERNS if p in prompt]
matched = [p for p in SIMPLE_PATTERNS if p in prompt]

if matched and not complex_matched:
    print(
        f"Agent bloqueado: coincide con la palabra clave «{matched[0]}», "
        f"usa Read/Glob/Grep directamente.",
        file=sys.stderr,
    )
    sys.exit(2)

sys.exit(0)
```

**Puntos clave de diseño**:

- **Bloqueo total del agente `Explore`** — Contundente pero eficaz: explorar el código local no requiere un subproceso
- **Mecanismo de lista blanca** — Tareas complejas como «leer el archivo y analizar la arquitectura» coinciden con la palabra clave `analyze` (o su equivalente en chino dentro de `COMPLEX_PATTERNS`), por lo que no se bloquean por error
- **Palabras clave bilingües (chino e inglés)** — Tampoco se escapan casos cuando se dan instrucciones en chino en el día a día

**Configuración**:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Agent",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.claude/hooks/pre_tool_use_agent_guard.py"
          }
        ]
      }
    ]
  }
}
```

`matcher: "Agent"` hace que este hook solo se active cuando se invoca la herramienta `Agent`, sin afectar al resto de herramientas.

---

## Caso 2: formateo automático de archivos C++

**Problema real**: Al pedirle a Claude Code que escriba código C++, el estilo generado no siempre coincide con el del proyecto. Había que ejecutar `clang-format` manualmente cada vez o recordarle que formateara al terminar. Con un hook `PostToolUse`, el formateo ocurre automáticamente tras cada edición y te olvidas por completo.

**Script del hook** `~/.claude/hooks/clang-format.sh`:

```bash
#!/bin/bash
# PostToolUse hook: ejecutar clang-format automáticamente tras modificar archivos C++

INPUT=$(cat)

FILE_PATH=$(echo "$INPUT" | python3 -c "
import json, sys
try:
    data = json.load(sys.stdin)
    print(data.get('tool_input', {}).get('file_path', ''))
except Exception:
    print('')
" 2>/dev/null)

# Salir si no se obtuvo la ruta
[ -z "$FILE_PATH" ] && exit 0

# Procesar solo archivos C++
case "$FILE_PATH" in
    *.cpp|*.cc|*.cxx|*.c|*.h|*.hpp|*.hh)
        [ ! -f "$FILE_PATH" ] && exit 0
        clang-format -i "$FILE_PATH" 2>/dev/null
        if [ $? -eq 0 ]; then
            echo "Formateado automáticamente: $FILE_PATH"
        fi
        ;;
esac

exit 0
```

**Puntos clave de diseño**:

- **Lectura de `.tool_input.file_path` desde JSON por `stdin`** — Claude Code pasa de forma uniforme los parámetros de la herramienta al script del hook mediante la entrada estándar
- **Modificación directa en sitio con `clang-format -i`** — El formateo se aplica de manera silenciosa sin interrumpir el flujo de trabajo
- **Salida silenciosa si falla el formateo** — Evita bloquear operaciones normales cuando falta el archivo de configuración `.clang-format`

---

## Caso 3: verificación con capturas de pantalla para artículos del blog

**Problema real**: Al pedirle a Claude Code que editara artículos del blog, a veces solo al hacer `push` y publicar descubría que el diseño se había roto: bloques de código desbordados, imágenes sin cargar o tablas demasiado anchas. Si tras cada edición se genera automáticamente una captura de pantalla para revisarla, estos problemas se detectan antes de subir cambios.

**Script del hook** `<proyecto>/.claude/hooks/screenshot-hook.sh`:

```bash
#!/bin/bash
# PostToolUse Hook: captura de pantalla automática de verificación tras modificar artículos/configuración

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"
INPUT=$(cat)

# Extraer file_path (con varios métodos de fallback)
FILE_PATH=""
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty' 2>/dev/null)
[ -z "$FILE_PATH" ] && FILE_PATH=$(echo "$INPUT" | jq -r '.. | objects | select(has("file_path")) | .file_path' 2>/dev/null | head -1)

[ -z "$FILE_PATH" ] && exit 0

# Coincidir solo con artículos del blog y archivos de configuración
case "$FILE_PATH" in
  *source/_posts/*|*_config*.yml)
    echo "📸 Generando captura de vista previa..."
    node "$PROJECT_DIR/.claude/hooks/screenshot-verify.js" "$FILE_PATH" 2>&1
    ;;
esac
```

`screenshot-verify.js` utiliza Puppeteer para tomar la captura y detecta e inicia `hexo server` de forma automática. El script es extenso, pero su flujo principal es el siguiente:

1. Comprobar si `hexo server` está en ejecución (`curl localhost:4000`)
2. Si no está activo, iniciarlo con `hexo clean && hexo server`
3. Abrir con Puppeteer la página correspondiente del artículo y capturar la pantalla completa
4. Guardar la captura en `.claude-output/screenshots/` e imprimir la ruta en la sesión

**Puntos clave de diseño**:

- **Filtrado por coincidencia de rutas** — Solo se dispara para `source/_posts/*` y `_config*.yml`; editar otros archivos no genera capturas
- **Gestión automática de `hexo server`** — Lo inicia si no está en ejecución y evita duplicar instancias
- **Añadir `.claude-output/` a `.gitignore`** — Las capturas son artefactos temporales de verificación y no deben entrar en el control de versiones

---

## Caso 4: comprobación de compilación con hexo antes del commit

**Problema real**: Un solo error de indentación en el YAML del Front Matter de un artículo hacía que fallara la compilación en GitHub Actions solo después del `push`. Añadiendo un hook `PreToolUse`, se ejecuta `hexo generate` antes de `git commit` y, si la compilación falla, el commit queda bloqueado.

**Script del hook** `~/.claude/hooks/pre-tool-use-bash-guard.sh`:

```bash
#!/bin/bash
# PreToolUse hook: verificar la compilación de hexo antes de git commit

INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // ""' 2>/dev/null)

# Interceptar solo git commit
echo "$COMMAND" | grep -q 'git commit' || exit 0

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"

# Ejecutar hexo generate para verificar la compilación
cd "$PROJECT_DIR"
hexo generate > /dev/null 2>&1

if [ $? -ne 0 ]; then
    echo "hexo generate falló, revisa el formato del artículo antes de hacer commit." >&2
    exit 2
fi

exit 0
```

**Puntos clave de diseño**:

- **Intercepta únicamente `git commit`** — Comandos como `git add` o `git status` no se ven afectados
- **Bloqueo directo cuando falla la compilación** — Escribe el motivo en `stderr` y devuelve el código de salida `2` para detener el commit (bajo el protocolo `exit 2`, Claude lee `stderr` como razón del bloqueo e ignora `stdout`)
- **Salida silenciosa de `hexo generate`** — Si todo sale bien no imprime nada, sin interrumpir el flujo habitual

---

## Resumen de configuración de los cuatro Hooks

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Agent",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.claude/hooks/pre_tool_use_agent_guard.py"
          }
        ]
      },
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "bash ~/.claude/hooks/pre-tool-use-bash-guard.sh"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "bash ruta-del-proyecto/.claude/hooks/screenshot-hook.sh"
          }
        ]
      },
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "bash ~/.claude/hooks/clang-format.sh"
          }
        ]
      }
    ]
  }
}
```

| Hook | Momento | matcher | Función |
|------|---------|---------|---------|
| Bloqueo de Agent | PreToolUse | `Agent` | Evita usar `Agent` para tareas que las herramientas locales resuelven directamente |
| Comprobación de compilación hexo | PreToolUse | `Bash` | Verifica la compilación antes de ejecutar `git commit` |
| Verificación con capturas | PostToolUse | `Write\|Edit` | Genera capturas automáticamente al editar artículos |
| clang-format | PostToolUse | `Write\|Edit` | Formatea automáticamente archivos C++ |

---

## Conclusión

El valor central de los Hooks es **convertir cada problema vivido en una línea de defensa automatizada**. Cada hook responde a una fricción concreta: pérdida de tiempo por uso excesivo de `Agent`, inconsistencias de estilo en el código, maquetación rota en artículos o fallos de compilación descubiertos demasiado tarde. En lugar de comprobarlo manualmente cada vez, conviene dejar que un script lo haga por ti.

Al escribir un hook, ten en cuenta tres principios:

- **Interceptación precisa** — Cuanto más específicos sean el `matcher` y el filtrado de rutas, menos falsos positivos habrá
- **Fallo silencioso** — Un error dentro del hook no debería interrumpir el flujo de trabajo normal (salvo que bloquear sea precisamente su objetivo)
- **Retroalimentación clara** — Cuando bloquee una acción, indica explícitamente por qué se detuvo y cómo proceder

---

## Navegación de la serie

- Índice: [Claude Code en Producción · Índice de la Serie](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Artículo anterior: [Personaliza tu barra de estado en Claude Code: nacimiento de un script de Shell](/es/2026/04/17/ai-tools/claude-code-custom-statusline/)
- Siguiente artículo: [Guía completa de RAG: el principio técnico para darle una «memoria externa» a la IA](/es/2026/04/07/ai-tools/what-is-rag/)
- Lectura recomendada: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
