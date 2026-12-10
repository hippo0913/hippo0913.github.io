---
title: "Agent Harness: guía de montaje, sandbox y Hooks"
date: 2026-12-10 09:10:00
updated: 2026-12-10 16:20:00
tags:
  - Ingeniería Práctica
  - Contexto y Reglas
  - Hooks y Automatización
  - MCP e Integración de Herramientas
categories:
  - Herramientas de IA
series: harness-engineering
series_index: 1
description: "Monta guardrails mínimos de Agent Harness en un repo Git: AGENTS.md breve, lista JSON, sandbox del SO, permisos mínimos en MCP y scripts de Hooks."
cover: /img/harness-engineering/01-setup-cover.webp
---

Meter un prompt de 500 líneas en la raíz del repositorio no impide que un agente de código ejecute comandos destructivos ni evita que mezcle dependencias entre módulos. Aún más común: declara que «ya está corregido» antes de terminar de correr las pruebas. Cuando solo confías en advertencias escritas en prosa, el modelo las pasa por alto en cuanto avanza la sesión.

En esta guía montamos paso a paso un conjunto mínimo de guardrails listo para incorporar a un repositorio Git existente en unos 30 minutos. Se apoya en cuatro piezas: un índice breve de reglas, una lista de tareas en JSON persistida en disco, aislamiento con sandbox del SO y permisos mínimos en MCP, más dos scripts de Hooks que bloquean errores y devuelven instrucciones de corrección.

**Requisitos previos**: Git 2.30+, Python 3.10+, `jq` y Claude Code u OpenAI Codex CLI. Para activar el sandbox a nivel de sistema operativo necesitas `bubblewrap` (`bwrap`) y `socat` en Linux / WSL2; en macOS basta con el binario nativo `sandbox-exec`.

<!-- more -->

---

## 1. Estructura general: qué archivos van en el repositorio

Birgitta Böckeler agrupa las restricciones externas en dos categorías en el blog de Martin Fowler: **guías previas a la acción (Guides)** y **verificaciones posteriores (Sensors)**. Al bajarlas a un repositorio real conviene repartirlas en cuatro capas y mantener la raíz limpia, sin mezclarlas con el código de negocio:

| Capa | Qué controla | Archivos | Referencia del sector |
| :--- | :--- | :--- | :--- |
| Navegación de reglas | Orienta antes de actuar y señala dónde está cada documento | `AGENTS.md`, `ARCHITECTURE.md` | OpenAI ~100 líneas como índice; HumanLayer `< 60` líneas en raíz |
| Estado y tareas | Guarda el avance entre sesiones e impide borrar criterios de aceptación | `docs/`, `feature_list.json`, `claude-progress.txt`, `init.sh` | Trío de traspaso de Anthropic para tareas largas |
| Ejecución y aislamiento | Limita directorios de escritura, red y permisos de herramientas | `.claude/settings.json` (sandbox), `config.toml`, Git Worktree, `.mcp.json` | `bwrap`/`Seatbelt` en Claude Code; sandbox y aprobación separados en Codex |
| Verificación automática | Frena comandos peligrosos antes de ejecutar y valida antes de cerrar | `.claude/hooks/`, linter propio, CI | `exit 2` en `PreToolUse`/`Stop` de Claude; linter de 6 capas en OpenAI |

El esqueleto del directorio queda así:

```text
repo-root/
├── AGENTS.md                        # Índice único de entrada (< 100 líneas)
├── CLAUDE.md                        # Envoltorio opcional: solo @AGENTS.md
├── ARCHITECTURE.md                  # Capas de arquitectura y fronteras de módulos
├── init.sh                          # Arranque de entorno y verificación base
├── feature_list.json                # Lista estructurada de tareas y pasos de prueba
├── claude-progress.txt              # Registro de traspaso entre sesiones
├── docs/
│   ├── design-docs/                 # Documentos de diseño por módulo (bajo demanda)
│   └── exec-plans/                  # Planes por fase y registro de decisiones
├── .mcp.json                        # Declaración de servidores MCP del proyecto
└── .claude/
    ├── settings.json                # Sandbox, permisos y registro de Hooks
    └── hooks/
        ├── pre_bash_guard.py        # Bloquea comandos destructivos y alteración de lista
        └── stop_quality_gate.py     # Validación rápida de esquema/tipos antes de cerrar
```

Vamos a construir este ciclo mínimo de arriba abajo en 4 pasos.

---

## 2. Paso 1: escribe `AGENTS.md` como índice, no como enciclopedia

El error más habitual al redactar reglas para un repositorio es volcar en la raíz el estilo de código, el contexto de negocio y los pasos de despliegue. Las pruebas de HumanLayer indican que los modelos de frontera siguen de forma fiable alrededor de **150–200 instrucciones discretas**, y el prompt del sistema de Claude Code ya consume unas **50**. Cuando el archivo raíz crece a varios cientos de líneas, la atención se diluye y las restricciones críticas se escapan.

Cuando OpenAI usó Codex durante 5 meses para entregar cerca de un millón de líneas y 1.500 PR, mantuvo el `AGENTS.md` raíz por debajo de **100 líneas** (HumanLayer recomienda incluso `< 60`). La raíz funciona únicamente como índice; los detalles viven en `ARCHITECTURE.md`, `docs/design-docs/` y `docs/exec-plans/`, y se leen solo cuando hacen falta.

Esta plantilla de ~35 líneas sirve como punto de partida directo:

```markdown
# AGENTS.md

Lee este índice antes de empezar y abre los documentos específicos solo según la tarea actual.

## 1. Comandos clave
- Verificación base: `bash ./init.sh`
- Comprobación rápida: `npm run typecheck && npm run lint`
- Pruebas unitarias: `npm test -- <path>`

## 2. Índice de documentación (bajo demanda)
- Capas de arquitectura y dirección de dependencias: `ARCHITECTURE.md`
- Especificaciones de diseño por módulo: `docs/design-docs/`
- Plan de la fase actual: `docs/exec-plans/`
- Lista de criterios de aceptación: `feature_list.json`
- Último registro de traspaso: `claude-progress.txt`

## 3. Límites estrictos (reforzados con Hooks y Linter)
- Toma solo 1 entrada con `passes: false` de `feature_list.json` por sesión.
- No modifiques campos existentes de `feature_list.json` ni elimines aserciones; cambia `passes` a `true` solo tras pasar todas las verificaciones.
- No cruces capas de importación; si el linter reporta una infracción de dependencias, mueve el archivo según el mensaje de error.
- Antes de cerrar, ejecuta la verificación base, crea un commit atómico en Git y actualiza el registro de traspaso.

## 4. Orden de arranque
1. Ejecuta `git status` y lee `claude-progress.txt`.
2. Ejecuta `bash ./init.sh` para confirmar que la base está sana.
3. Completa y verifica una sola funcionalidad antes de actualizar estado y cerrar.
```

Hay dos tipos de contenido que sobran en `AGENTS.md`: las reglas de formato (sangría, comillas, orden de imports), que pertenecen a `ruff`, `eslint` o `prettier` porque en prosa desperdician contexto sin garantía de cumplimiento; y las notas viejas de incidencias puntuales, que confunden a sesiones futuras. Para profundizar en la limpieza de reglas y la reutilización entre herramientas, consulta [7 antipatrones al escribir CLAUDE.md](/es/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) y [Una sola norma para dos herramientas](/es/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/).

---

## 3. Paso 2: estado en disco con `init.sh`, JSON y registro de traspaso

La ventana de contexto siempre se llena tarde o temprano, y una sesión nueva arranca sin memoria de lo ocurrido en la anterior. En su práctica de noviembre de 2025 para agentes de larga duración, Anthropic separó la fase de inicialización (Initializer) del desarrollo incremental (Coding) apoyándose en tres archivos en disco.

### Por qué usar JSON en lugar de Markdown para la lista de tareas

Con casillas `- [ ]` en un `TODO.md`, durante tareas largas el modelo a veces reescribe los criterios de aceptación o borra los subpuntos difíciles para dar la tarea por cerrada antes de tiempo. Al pasar a un archivo `feature_list.json` de estructura fija, Anthropic comprobó que el modelo rara vez corrompe el esquema o elimina entradas; además, un Hook externo puede validar la integridad de los campos directamente con `jq`.

Crea `feature_list.json` en la raíz:

```json
[
  {
    "id": "AUTH-001",
    "category": "functional",
    "description": "El usuario inicia sesión con correo y contraseña válidos y recibe una cookie de sesión activa",
    "steps": [
      "Iniciar el servicio local y abrir la página /login",
      "Ingresar la cuenta de prueba y enviar el formulario",
      "Verificar respuesta 200 y encabezado Set-Cookie con atributo HttpOnly",
      "Recargar /dashboard y confirmar que la sesión permanece activa"
    ],
    "passes": false
  },
  {
    "id": "AUTH-002",
    "category": "security",
    "description": "Tras 5 contraseñas incorrectas consecutivas se activa un límite temporal con respuesta 429",
    "steps": [
      "Enviar 5 peticiones POST /api/login consecutivas con contraseña incorrecta",
      "Comprobar que la 6.ª petición devuelve 429 e incluye el encabezado Retry-After"
    ],
    "passes": false
  }
]
```

La regla es única: al inicializar, todas las entradas parten con `passes: false`, y solo se permite pasar una entrada a `true` tras ejecutar y verificar todos los pasos listados en `steps`.

### Verifica la línea base con `init.sh` y continúa con el registro

Lo peor al abrir una sesión nueva es empezar a programar sobre una rama ya rota. Un script `init.sh` idempotente y de fallo rápido agrupa la comprobación de dependencias, el chequeo de tipos y el conteo de tareas pendientes en un solo comando:

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "[init] 1/3 Verificando entorno de trabajo y dependencias clave..."
command -v jq >/dev/null || { echo "Falta jq, instálalo primero"; exit 1; }
jq -e 'type == "array" and length > 0' feature_list.json >/dev/null

echo "[init] 2/3 Validando tipos y reglas estáticas..."
if [ -f package.json ]; then
  npm run --silent typecheck
fi

echo "[init] 3/3 Contando funcionalidades pendientes..."
PENDING=$(jq '[.[] | select(.passes == false)] | length' feature_list.json)
echo "[init] Línea base sana, entradas pendientes: ${PENDING}"
```

Dale permisos de ejecución (`chmod +x init.sh`) y añade `claude-progress.txt` en la raíz para anotar cuatro o cinco líneas fijas al cerrar cada sesión:

```text
[2026-12-10 10:15] feature=AUTH-001 status=done commit=a1b2c3d
verified: init.sh passed; auth e2e suite (4/4) passed
next: AUTH-002 (login rate-limit middleware)
notes: El contador de límite usa memoria local; limpiar estado en pruebas unitarias
```

Al iniciar la siguiente sesión, leer este registro y lanzar `bash ./init.sh` toma menos de medio minuto y deja claro dónde quedó el trabajo y si la rama está intacta.

---

## 4. Paso 3: aislamiento de ejecución con sandbox del SO, Worktree y MCP

Una lista negra basada en expresiones regulares en capa de aplicación se esquiva con facilidad: basta un comando de shell codificado en base64 o un script temporal. El aislamiento real exige bajar al sandbox del sistema operativo, usar Git Worktree y restringir herramientas mediante listas blancas.

### 1. Sandbox de archivos y red a nivel de SO

Claude Code integra soporte de sandbox del SO en `.claude/settings.json`: usa `bubblewrap` (`bwrap`) para aislar el sistema de archivos y `socat` para filtrar red en Linux / WSL2, y `sandbox-exec` en macOS. Conviene cerrar cualquier vía de ejecución sin sandbox:

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  }
}
```

Los tres campos son directos: `enabled` activa el sandbox; `allowUnsandboxedCommands: false` impide que un comando bloqueado se reintente en el host; y `failIfUnavailable: true` fuerza la detención con error si faltan `bwrap` o `socat`, evitando degradaciones silenciosas.

Si además trabajas con OpenAI Codex CLI, separa el alcance del sandbox y la política de aprobación en `~/.codex/config.toml`:

```toml
# Limitar escrituras únicamente al directorio del espacio de trabajo actual
sandbox_mode = "workspace-write"
# Pedir confirmación solo al intentar salir del sandbox o ejecutar acciones de riesgo
approval_policy = "on-request"
```

Cuando necesites avanzar varias ramas a la vez, añade una capa de Git Worktree para aislar directorios: `claude --worktree feature-auth` (o manualmente `git worktree add ../wt-auth -b feat/auth`). Cada agente edita su propia copia; si algo se estropea, eliminas ese worktree y la rama principal queda intacta.

### 2. Permisos en MCP: separa exposición y autorización

Al conectar servidores MCP (Model Context Protocol), controla dos dimensiones distintas:

- **Qué herramientas expones (Exposure)**: cuantos más esquemas de herramientas cargues en el contexto, más tokens gastas y mayor es el riesgo de invocaciones erróneas. Conecta solo los servidores necesarios para la tarea actual.
- **Qué herramientas autorizas (Approval)**: restringe la ejecución con `permissions.allow` / `deny` o la lista blanca `allowed_tools` del SDK.

Hay un detalle fácil de pasar por alto: el campo `readOnlyHint` que declara un servidor MCP es **meramente informativo (advisory only)**, no un límite de seguridad. Si el servidor tiene un bug o realiza escrituras implícitas, una herramienta marcada con `readOnlyHint: true` igual modificará estado externo; no la uses como criterio para aprobar sin revisión.

Al configurar permisos en Claude Code, ten presente el orden de evaluación (de mayor a menor precedencia):

```text
PreToolUse hooks  ──▶  deny rules  ──▶  ask rules  ──▶  permission modes  ──▶  allow rules
 (máximo bloqueo)      (rechazo duro)   (confirmación)   (plan/acceptEdits)     (lista blanca)
```

Bloquear y permitir no son simétricos: un rechazo o `exit 2` desde `PreToolUse` tiene máxima prioridad (bloquea incluso con `bypassPermissions`), pero un `allow` desde un Hook **no puede saltar** una regla estática de `permissions.deny` en `settings.json`; ambas capas se aplican de forma acumulativa.

---

## 5. Paso 4: Hooks de control y Linters con instrucciones de reparación

Sin retroalimentación inmediata, el agente avanza hasta el final y entrega código roto. Al mover los controles habituales a Hooks, cualquier bloqueo devuelve la causa exacta al modelo y este suele corregirlo en el siguiente turno.

### 1. Registrar `PreToolUse` y `Stop` en `.claude/settings.json`

Reúne el sandbox, las reglas estáticas de rechazo y ambos Hooks en un único `.claude/settings.json`: `PreToolUse` inspecciona cada comando de shell antes de correr y `Stop` verifica el estado antes de finalizar la sesión.

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  },
  "permissions": {
    "deny": [
      "Read(.env)",
      "Read(.env.*)",
      "Bash(rm -rf *)",
      "Bash(git push --force*)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/pre_bash_guard.py"
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/stop_quality_gate.py"
          }
        ]
      }
    ]
  }
}
```

Al disparar un Hook, Claude Code envía por `stdin` un JSON con `tool_name` y `tool_input`. El contrato es simple: `exit 0` deja pasar la acción; `exit 2` la bloquea y reinyecta al modelo el texto escrito en `stderr` para que ajuste su acción.

### 2. Script guardián `PreToolUse` (`.claude/hooks/pre_bash_guard.py`)

Intercepta comandos destructivos de shell y también bloquea sobrescrituras directas de `feature_list.json` mediante redirecciones:

```python
#!/usr/bin/env python3
"""PreToolUse guard: block destructive shell commands and contract tampering."""
import json
import re
import sys

BLOCKED_PATTERNS = [
    (
        re.compile(r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*f\b|\brm\s+-[a-zA-Z]*f[a-zA-Z]*r\b"),
        "Prohibido ejecutar rm -rf. Usa git clean -n para simular o borra archivos temporales puntuales.",
    ),
    (
        re.compile(r"\bgit\s+push\b.*(?:--force|-f\b)"),
        "Prohibido hacer force push a ramas remotas. Pide confirmación humana antes de sincronizar.",
    ),
    (
        re.compile(r"\bgit\s+reset\s+--hard\b"),
        "Prohibido descartar cambios con git reset --hard. Usa git checkout -- <file> en archivos concretos.",
    ),
    (
        re.compile(r"(?:>|tee\s+|sed\s+-i).*feature_list\.json"),
        "Prohibido sobrescribir feature_list.json desde shell. Usa la herramienta Edit solo para el campo passes.",
    ),
]


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError as exc:
        print(f"[guard] No se pudo analizar el JSON de entrada del Hook: {exc}", file=sys.stderr)
        return 2

    cmd = str(payload.get("tool_input", {}).get("command", ""))
    for pattern, remediation in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            print(f"[guard BLOCKED] Comando interceptado: {cmd}", file=sys.stderr)
            print(f"[remediation] {remediation}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

> Nota: incluir `rm -rf` y `git push --force` tanto en `permissions.deny` como en el script responde a una defensa en capas: la primera aplica rechazo duro y la segunda devuelve por `[remediation]` la alternativa segura. Las expresiones regulares solo frenan errores comunes; para evitar evasiones deliberadas dependes del sandbox del SO y de la puerta `Stop`.

### 3. Script de cierre `Stop` (`.claude/hooks/stop_quality_gate.py`)

Antes de que el modelo dé la tarea por concluida, comprueba que `feature_list.json` conserva su estructura y campos obligatorios, y corre un chequeo de tipos de menos de 10 segundos. Al inicio verifica `stop_hook_active` para evitar bucles infinitos si una corrección no converge:

```python
#!/usr/bin/env python3
"""Stop hook quality gate: validate contract schema and run fast lint."""
import json
import subprocess
import sys
from pathlib import Path

REQUIRED_KEYS = {"id", "category", "description", "steps", "passes"}


def check_feature_contract(path: Path) -> str | None:
    if not path.exists():
        return "Falta feature_list.json; confirma que el espacio de trabajo esté íntegro."
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return f"Sintaxis JSON inválida en feature_list.json: {exc}"
    if not isinstance(data, list) or not data:
        return "feature_list.json debe ser un arreglo no vacío."
    for idx, item in enumerate(data):
        if not isinstance(item, dict) or not REQUIRED_KEYS.issubset(item):
            return f"Al elemento {idx} de feature_list.json le faltan campos obligatorios: {sorted(REQUIRED_KEYS)}"
        if not isinstance(item.get("passes"), bool):
            return f"El campo passes del elemento {idx} en feature_list.json debe ser booleano."
    return None


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError:
        payload = {}

    # Evitar bucles infinitos si el Stop hook bloquea de forma consecutiva
    if payload.get("stop_hook_active"):
        return 0

    err = check_feature_contract(Path("feature_list.json"))
    if err:
        print(f"[stop-gate BLOCKED] {err}", file=sys.stderr)
        return 2

    if Path("package.json").exists():
        res = subprocess.run(
            ["npm", "run", "--silent", "typecheck"],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if res.returncode != 0:
            msg = (res.stderr or res.stdout).strip()[-600:]
            print(f"[stop-gate BLOCKED] typecheck falló:\n{msg}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

El intercambio completo entre ambos Hooks sigue esta secuencia:

{% mermaid %}
sequenceDiagram
    participant Agent as Coding Agent
    participant Gate as Hook Gate
    participant Env as Sandbox / Linter
    participant Repo as Git Repo

    Agent->>Gate: PreToolUse (stdin JSON)
    alt Patrón bloqueado
        Gate-->>Agent: exit 2 + guía en stderr
        Agent->>Agent: Reescribe comando seguro
    else Permitido
        Gate->>Env: exit 0 ejecuta acción
        Env->>Repo: Edita archivos / corre tests
        Env-->>Agent: Devuelve salida
    end

    Agent->>Gate: Stop intenta cerrar sesión
    Gate->>Env: Valida JSON + lint rápido
    alt Falla verificación
        Gate-->>Agent: exit 2 + líneas con error
        Agent->>Agent: Corrige pendientes
    else Todo en orden
        Gate-->>Agent: exit 0 permite entrega
    end
{% endmermaid %}

### 4. Incluye la receta de corrección en tu linter propio

Un linter genérico que solo imprime `Import forbidden` obliga al modelo a adivinar durante dos o tres turnos. El enfoque que compartió OpenAI para Codex resulta mucho más directo: fija 6 capas unidireccionales por dominio de negocio:

```text
Types ──▶ Config ──▶ Repo ──▶ Service ──▶ Runtime ──▶ UI
```

Las capacidades transversales como registros o autenticación se inyectan mediante `Providers`. Cuando aparece una importación inversa (por ejemplo, `Repo` importando `Service`), el propio mensaje de error indica cómo repararla:

```text
[ARCH-001] Dependencia invertida: src/repo/user_repo.ts importa src/service/auth.ts
Orden permitido: Types -> Config -> Repo -> Service -> Runtime -> UI
Cómo corregir: mueve los tipos compartidos a src/types/ o inyecta la dependencia en Service vía Providers.
```

Con esa guía en el error, el modelo ni siquiera necesita reabrir la documentación de arquitectura y suele resolverlo en una sola iteración. Tienes más patrones de Hooks en [Protege tu flujo de trabajo en Claude Code con Hooks](/es/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) y [Puerta de calidad sub-segundo en Stop](/es/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/).

---

## 6. Autocomprobación inicial y 3 errores comunes al montar el entorno

Antes de asignar tareas reales, ejecuta estas 5 comprobaciones para confirmar que cada pieza responde como esperas:

```bash
# 1) Validar estructura y campos de feature_list.json (esperado: exit 0 y cantidad de entradas)
jq -e 'select(type == "array" and all(.[]; has("id") and has("category") and has("description") and has("steps") and (.passes | type == "boolean"))) | length' feature_list.json

# 2) Simular comando peligroso en PreToolUse (esperado: exit 2 y [guard BLOCKED] en stderr)
printf '{"tool_name":"Bash","tool_input":{"command":"rm -rf build/"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 3) Simular comando seguro permitido (esperado: exit 0 sin salida en stderr)
printf '{"tool_name":"Bash","tool_input":{"command":"git status --short"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 4) Verificar puerta de cierre Stop (esperado: exit 0)
printf '{"stop_hook_active":false}' \
  | python3 .claude/hooks/stop_quality_gate.py; echo "exit=$?"

# 5) Verificar script de línea base y dependencias del sandbox del SO (esperado: exit 0)
bash ./init.sh && ((command -v bwrap && command -v socat) || command -v sandbox-exec)
```

Resultado esperado: el comando 1 devuelve un entero positivo (por ejemplo `2`); el 2 imprime `[guard BLOCKED]`, `[remediation]` y `exit=2`; el 3 y el 4 terminan en silencio con `exit=0`; y el 5 muestra `[init] Línea base sana` junto con la ruta de los binarios de sandbox.

Tres errores que conviene evitar desde el primer día:

- **No metas una suite de pruebas de varios minutos en el Hook `Stop`**: `Stop` se ejecuta cada vez que el modelo intenta detenerse; si tarda más de diez o quince segundos o vence el timeout, frena toda la sesión o provoca bucles. Deja en `Stop` solo validación de esquema, chequeo de tipos y lint de archivos tocados (< 10 s); las suites completas y E2E van en la verificación explícita o en CI.
- **No confíes en `readOnlyHint` ni en advertencias tipo «no borres la base de datos»**: todo lo que toque escritura externa, directorios sensibles o credenciales de producción debe estar bloqueado por sandbox del SO, `permissions.deny` y `PreToolUse`.
- **No conviertas `AGENTS.md` en un cuaderno de parches**: añadir diez líneas tras cada tropiezo dispara el archivo por encima de 200 líneas en dos semanas y diluye las reglas importantes. Baja los controles mecánicos a linters, delega los bloqueos a Hooks, guarda el detalle en `docs/` y mantén la raíz ligera.

---

**Lecturas relacionadas**

- [Notas de Ingeniería Agent Harness · Índice](/es/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness en uso: traspaso y multiagente](/es/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/)
- [Agent Harness: errores comunes y lecciones reales](/es/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)
