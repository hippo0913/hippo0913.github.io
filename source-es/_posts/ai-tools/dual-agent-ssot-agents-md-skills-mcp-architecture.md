---
title: "Una sola norma para dos herramientas: arquitectura SSOT de reutilización para AGENTS.md, Skills y MCP"
date: 2026-12-08 14:00:00
updated: 2026-12-08 14:00:00
tags:
  - Claude Code
  - Antigravity
  - MCP e Integración de Herramientas
  - Contexto y Reglas
categories:
  - Herramientas de IA
description: "¿Cómo evitar la deriva de configuración al usar Claude Code y Antigravity juntos? Arquitectura SSOT práctica: referencia ligera a AGENTS.md, Skills compartidos, Hooks de doble protocolo y verificación en CI."
cover: /img/ai-tools/dual-agent-ssot-cover.webp
---

En tu equipo unos trabajan con **Claude Code**, otros con **Google Antigravity (AGY)** y tú mismo cambias constantemente entre ambos. En menos de dos semanas la configuración del repositorio se degrada por duplicado: `CLAUDE.md` y `AGENTS.md` se contradicen, los Hooks existen por partida doble, un Skill cambia en un lado y se olvida en el otro, y las credenciales MCP quedan repartidas en varios archivos JSON.

En el artículo anterior, [Google Antigravity (AGY) vs Claude Code: guía práctica de selección y coexistencia en un mismo repositorio](/es/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/), resolvimos «cuándo usar cada uno». Aquí pasamos directo a la implementación con una **arquitectura de reutilización basada en fuente única de verdad (SSOT)**: mantienes un único conjunto de reglas, una sola carpeta de Skills, un solo núcleo de Hooks y una única plantilla sanitizada de MCP para impulsar ambas herramientas, respaldado por un script antideriva de 30 líneas en CI.

<!-- more -->

---

## 1. Las 4 grietas de deterioro en repositorios duales y el principio central

Si metes ambas configuraciones en un mismo repositorio sin separar capas, el deterioro aparece rápidamente en cuatro puntos concretos:

| Punto de deterioro | Síntoma típico de desincronización | Estrategia de consolidación SSOT |
| :--- | :--- | :--- |
| Capa de reglas | Una línea roja añadida a `CLAUDE.md` no la ve AGY; un cambio en `.agents/rules/` no lo lee CC | `AGENTS.md` raíz como cuerpo único y `CLAUDE.md` como referencia ligera con `@AGENTS.md` |
| Capa de Skills | El formato `SKILL.md` es casi idéntico, pero dos copias físicas divergen enseguida | Centralizar en `ai/skills/` y consumir desde ambos lados por symlink o sincronización validada por hash en CI |
| Capa de Hooks | Los nombres de evento y el formato JSON de bloqueo difieren; cada nueva regla exige editar dos scripts | Concentrar la lógica en `guard_core.py` y colgar entradas finas con `--protocol claude/agy` |
| Capa de MCP | Claves en texto plano dispersas en JSON y múltiples contenedores Docker o instancias de Chrome en paralelo | Guardar solo una plantilla sanitizada en Git, claves en `~/.env.secrets` (`0600`) y proxy de carga diferida para servicios pesados |

Todo el diseño obedece a un único principio: **lógica de negocio en una sola fuente, adaptadores finos para cada protocolo** (Core Once, Thin Adapters Everywhere).

---

## 2. Topología SSOT de directorios: activos centrales y adaptadores desacoplados

Empieza separando limpiamente la estructura física: todo lo que editan las personas vive en la capa compartida, y las carpetas de cada herramienta conservan solo puntos de entrada mínimos:

{% mermaid %}
flowchart LR
    subgraph SSOT["Núcleo compartido (Git)"]
        R["AGENTS.md"]
        S["ai/skills/"]
        H["guard_core.py"]
        M["servers.template.json"]
    end

    subgraph CC["Adaptador Claude Code"]
        C1["CLAUDE.md (@AGENTS.md)"]
        C2[".claude/settings.json"]
        C3[".claude/skills -> ai/skills"]
        C4[".mcp.json"]
    end

    subgraph AGY["Adaptador Antigravity"]
        A1[".agents/skills -> ai/skills"]
        A2[".agents/hooks.json"]
        A3[".agents/plugins/*/mcp_config.json"]
    end

    R --> C1
    S --> C3
    S --> A1
    H --> C2
    H --> A2
    M --> C4
    M --> A3
{% endmermaid %}

Aplicado a la raíz del repositorio, el árbol de archivos es compacto y no ensucia el código de negocio:

```text
repo-root/
├── AGENTS.md                        # Único cuerpo de reglas compartidas (entre 10 y 16 KB)
├── CLAUDE.md                        # Envoltorio ligero: @AGENTS.md + restricciones propias de CC
├── .mcp.json                        # Declaración MCP de proyecto para Claude Code
├── .claude/
│   ├── settings.json                # Lista de permisos + Hooks (--protocol claude)
│   └── skills -> ../ai/skills       # Apunta al directorio unificado de Skills
├── .agents/
│   ├── hooks.json                   # Hooks (--protocol agy)
│   ├── plugins/
│   │   └── repo-tools/
│   │       └── mcp_config.json      # Declaración MCP de proyecto para AGY (en directorio de plugin)
│   └── skills -> ../ai/skills       # Apunta al directorio unificado de Skills
├── ai/
│   ├── skills/                      # SKILL.md unificados y scripts de verificación
│   └── mcp/
│       └── servers.template.json    # Plantilla MCP sanitizada (prohibido incluir claves reales)
└── scripts/
    └── agent-hooks/
        ├── guard_core.py            # Único núcleo de defensa (bloqueo de comandos y secretos)
        └── check_ssot_drift.py      # Script CI para controlar deriva y presupuesto
```

---

## 3. Capa de reglas: `AGENTS.md` como cuerpo principal y `CLAUDE.md` como referencia ligera

La capa de reglas tiene dos enemigos principales: duplicar contenido y dejar que el archivo engorde sin límite.

Antigravity descubre de forma nativa `AGENTS.md` ascendiendo por el árbol de directorios y aplica un límite estricto por archivo y presupuesto total de bytes (consulta [Rules: descubrimiento jerárquico de AGENTS.md / GEMINI.md y presupuesto de contexto](/es/2026/11/28/antigravity/05-rules-agents-md-and-budget/)). Claude Code carga `CLAUDE.md` de forma nativa y soporta importar archivos Markdown externos mediante `@path/to/file` (consulta [Lectura a fondo de la documentación oficial: Cómo recuerda Claude tu proyecto](/es/2026/03/22/ai-tools/official-docs/memory/)).

Esa intersección permite compartir reglas sin copiar una sola línea. Reúne los comandos de compilación, líneas rojas de código, reglas de commit y mapa de directorios en el `AGENTS.md` raíz manteniéndolo por debajo de **150 líneas / 10 KB**, y deja `CLAUDE.md` como una entrada ligera de 5 a 10 líneas:

```markdown
# Project Rules for Claude Code

@AGENTS.md

## Claude Code Specific
- Los Subagents que editen en paralelo no deben tocar el mismo lockfile ni el mismo archivo de configuración.
- Usa `/compact` con un resumen de los archivos verificados antes de que el uso de contexto supere el 70 %.
```

{% note info %}
Si en el equipo hay equipos Windows sin modo desarrollador habilitado donde los symlinks resultan incómodos: `AGENTS.md` + `@AGENTS.md` es una referencia en texto plano que funciona de forma nativa en todos los sistemas operativos; para `skills/`, sustituye los enlaces simbólicos por un script de sincronización de 15 líneas y verifica en CI que los hashes de `.claude/skills/` y `.agents/skills/` coincidan con `ai/skills/`.
{% endnote %}

---

## 4. Capa de Skills: un único `SKILL.md` compatible con carga progresiva en ambos entornos

Ambas herramientas aplican **divulgación progresiva (Progressive Disclosure)** en sus Skills: al arrancar solo cargan el `name` y la `description` breves, y únicamente leen el cuerpo completo de `SKILL.md` y sus scripts cuando la tarea encaja con el escenario.

Para que un mismo paquete de habilidades se dispare con fiabilidad en ambos lados, cumple estas tres convenciones:

| Dimensión | Formato compatible entre herramientas | Trampa a evitar |
| :--- | :--- | :--- |
| Front Matter | Depender únicamente de los campos comunes `name` y `description` | No exigir como requisito interruptores avanzados reconocidos solo por una herramienta |
| Instrucciones de pasos | Describir la acción por intención + comando CLI (p. ej. ejecutar `npm run build`) | No fijar nombres internos de herramientas exclusivos de un runtime; deja el mapeo al agente |
| Validación determinista | Encapsular recuentos o chequeos complejos en `scripts/*.py` o `*.mjs` junto al Skill | No depender de lenguaje natural esperando que el modelo cuente a ojo decenas de archivos |

Puedes contrastar el funcionamiento interno de ambos sistemas en [Skills: carga progresiva con SKILL.md y paquetes de flujo personalizados](/es/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) y [Lectura a fondo de la documentación oficial: Agent Skills](/es/2026/03/21/ai-tools/official-docs/skills/).

---

## 5. Capa de Hooks: un solo núcleo y flujo secuencial de doble protocolo con `--protocol`

Los Hooks son la capa que más tiende a duplicarse. Una vez separados el **desempaquetado/codificación de protocolo** y la **evaluación de reglas de negocio**, el flujo en tiempo de ejecución entre ambas herramientas resulta muy claro:

{% mermaid %}
sequenceDiagram
    participant CC as Claude Code
    participant AGY as Antigravity
    participant G as guard_core.py

    CC->>G: stdin JSON (--protocol claude)
    Note over G: Extrae command + validación regex/AST unificada
    G-->>CC: exit 2 + motivo de bloqueo en stderr

    AGY->>G: stdin protojson (--protocol agy)
    Note over G: Reutiliza el mismo motor de reglas
    G-->>AGY: exit 0 + stdout {"decision":"allow|deny"}
{% endmermaid %}

A continuación tienes un esqueleto listo para adaptar (`scripts/agent-hooks/guard_core.py`) que soporta ambos protocolos:

```python
#!/usr/bin/env python3
"""Guardián de comandos de doble protocolo para Claude Code y Antigravity."""
import argparse
import json
import re
import sys

BLOCKED_PATTERNS = [
    (re.compile(r"\bgit\s+push\s+.*--force\b"), "Force push bloqueado por la política del repositorio."),
    (re.compile(r"\brm\s+-rf\s+/(?:\s|$)"), "El borrado recursivo desde la raíz está estrictamente prohibido."),
    (re.compile(r"\b(?:cat|less|head|tail)\s+.*\.env\.secrets\b"), "La lectura directa del almacén de secretos está bloqueada."),
]


def extract_command(payload: dict, protocol: str) -> str:
    """Normaliza el campo de comando entre payloads de Claude Code y AGY."""
    if protocol == "claude":
        tool_input = payload.get("tool_input") or {}
        return str(tool_input.get("command") or "")
    # El protojson PreToolUse de AGY envía el comando en toolCall.args.CommandLine
    tool_call = payload.get("toolCall") or {}
    args_obj = tool_call.get("args") or {}
    return str(args_obj.get("CommandLine") or args_obj.get("command") or "")


def evaluate_command(cmd: str) -> str | None:
    """Devuelve el motivo del bloqueo si el comando infringe la política; None si es válido."""
    for pattern, reason in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            return reason
    return None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--protocol", choices=["claude", "agy"], required=True)
    args = parser.parse_args()

    raw = sys.stdin.read().strip()
    if not raw:
        if args.protocol == "agy":
            print(json.dumps({"decision": "allow"}))
        return 0
    payload = json.loads(raw)
    cmd = extract_command(payload, args.protocol)
    reason = evaluate_command(cmd)
    if not reason:
        if args.protocol == "agy":
            print(json.dumps({"decision": "allow"}))
        return 0

    if args.protocol == "claude":
        # Claude Code: exit 2 bloquea la ejecución y reenvía stderr al modelo
        print(f"[repo-guard] {reason}", file=sys.stderr)
        return 2

    # Antigravity: respuesta JSON estructurada de denegación en stdout
    print(json.dumps({"decision": "deny", "reason": f"[repo-guard] {reason}"}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

Para integrarlo, cada extremo solo necesita una línea de reenvío (prestando mucha atención a la diferencia de directorio de trabajo):
- `.claude/settings.json`: `python3 -B "$CLAUDE_PROJECT_DIR/scripts/agent-hooks/guard_core.py" --protocol claude`
- `.agents/hooks.json`: `python3 -B ../scripts/agent-hooks/guard_core.py --protocol agy` (al ejecutar Hooks de proyecto en AGY, el CWD es el directorio `.agents/`)

A partir de ahí, añadir o retirar cualquier regla implica editar un solo archivo con efecto inmediato en ambas herramientas. Para protecciones más avanzadas contra evasiones AST/heredoc y puertas incrementales `Stop` de menos de 1 segundo, consulta [Aislamiento de `.agent/` a nivel de proyecto, Hooks de doble protocolo y plugins de solo lectura para DB/Redis](/es/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) y [De configuración local a ingeniería entre máquinas: puerta de calidad sub-segundo en Stop y arquitectura de tres plugins](/es/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/).

---

## 6. Aislamiento de MCP y puerta CI antideriva en 30 líneas

En la capa MCP conviene mantener tres fronteras: guardar en el repositorio únicamente la plantilla sanitizada (`ai/mcp/servers.template.json`) con tokens mediante marcadores de variables de entorno; centralizar las claves reales locales en `~/.env.secrets` (`chmod 600`) inyectándolas por proceso desde un script envoltorio; y colocar un proxy de carga diferida por `stdio` delante de servicios pesados como Chrome DevTools o Jira para evitar levantar contenedores o abrir el navegador en cada arranque de sesión.

Ten en cuenta que las rutas de MCP a nivel de proyecto difieren entre herramientas: Claude Code lee `.mcp.json` en la raíz, mientras que Antigravity aloja los MCP de proyecto en `.agents/plugins/<plugin>/mcp_config.json` (y los globales en `~/.gemini/config/mcp_config.json`; consulta [MCP y MCP Apps: integración de herramientas externas e interfaces embebidas ui://](/es/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)).

Una vez montada la estructura, conecta estas 30 líneas de `scripts/agent-hooks/check_ssot_drift.py` en la revisión de PRs o en `pre-commit` para detener de forma automática cualquier deriva de reglas o fuga accidental de claves:

```python
#!/usr/bin/env python3
"""Verifica las invariantes SSOT entre configuraciones de Claude Code y Antigravity."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
errors: list[str] = []

agents_md = ROOT / "AGENTS.md"
claude_md = ROOT / "CLAUDE.md"

# 1. AGENTS.md debe existir y mantenerse dentro del presupuesto seguro entre herramientas (16 KB)
if not agents_md.is_file():
    errors.append("Falta el archivo AGENTS.md en la raíz")
elif agents_md.stat().st_size > 16 * 1024:
    errors.append(f"AGENTS.md supera el presupuesto de 16 KB ({agents_md.stat().st_size} bytes)")

# 2. CLAUDE.md debe seguir siendo un envoltorio ligero que referencia @AGENTS.md
if claude_md.is_file():
    cc_text = claude_md.read_text(encoding="utf-8")
    if "@AGENTS.md" not in cc_text:
        errors.append("CLAUDE.md no incluye la referencia @AGENTS.md")
    if len(cc_text.encode("utf-8")) > 4 * 1024:
        errors.append("CLAUDE.md es demasiado grande; mueve las reglas compartidas a AGENTS.md")

# 3. Asegurar que no se filtren secretos en texto plano en archivos MCP o settings versionados
SECRET_RE = re.compile(r"(?:sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,})")
scan_targets = [
    ROOT / ".mcp.json",
    ROOT / ".claude/settings.json",
    ROOT / ".agents/hooks.json",
    *ROOT.glob(".agents/plugins/*/mcp_config.json"),
]
for p in scan_targets:
    if p.is_file() and SECRET_RE.search(p.read_text(encoding="utf-8")):
        errors.append(f"Posible secreto en texto plano detectado en {p.relative_to(ROOT)}")

if errors:
    print("Verificación de deriva SSOT FALLIDA:\n - " + "\n - ".join(errors), file=sys.stderr)
    sys.exit(1)
print("Verificación de deriva SSOT SUPERADA.")
```

---

## 7. Límites de aplicabilidad: ¿cuándo **no** conviene usar esta arquitectura?

Toda abstracción conlleva un coste de mantenimiento. En estos tres escenarios resulta más práctico usar la configuración nativa de una sola herramienta:

1. Demos personales temporales o repositorios donde solo se usa una herramienta: introducir una capa `ai/` y adaptadores de protocolo es sobreingeniería; basta con un único `AGENTS.md` o `CLAUDE.md`.
2. Proyectos que dependen intensamente de capacidades exclusivas de un lado (como las MCP Apps `ui://` de AGY o protocolos de plugins exclusivos de Claude Code): no recortes capacidades propias al mínimo común denominador en nombre de la «unificación»; deja esa configuración específica en su carpeta correspondiente.
3. Repositorios tempranos sin CI configurada ni revisión de cambios sobre reglas: sin `check_ssot_drift.py` como red de seguridad, multiplicar directorios solo añade fricción a quienes se incorporan al proyecto.

---

## Resumen: orden de migración en 15 minutos

Cuando confirmes que tu equipo convive de verdad con ambas herramientas, sigue estos 5 pasos en orden:

1. Consolida las líneas rojas de ingeniería en el `AGENTS.md` raíz (entre 10 y 16 KB) y convierte `CLAUDE.md` en una referencia ligera con `@AGENTS.md`;
2. Traslada los flujos reutilizables a `ai/skills/` y compártelos mediante symlinks o un script de sincronización verificado;
3. Extrae las reglas contra borrados accidentales y puertas incrementales a `scripts/agent-hooks/guard_core.py`, dejando en ambos lados solo el reenvío con `--protocol`;
4. Mantén en el repositorio solo declaraciones MCP sanitizadas, guarda los secretos locales en `~/.env.secrets` (`0600`) y pon un proxy de carga diferida delante de los servicios pesados;
5. Conecta `check_ssot_drift.py` en las comprobaciones de PR para bloquear antes de fusionar tanto el sobrepeso de reglas como la fuga de credenciales.

Lecturas complementarias:
- Selección y colaboración: [Google Antigravity (AGY) vs Claude Code: guía práctica de selección y coexistencia en un mismo repositorio](/es/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- Resolución rápida en ambos lados: [FAQ de resolución de problemas en Claude Code](/es/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/) | [FAQ práctica de Google Antigravity (AGY)](/es/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- Sincronización entre equipos: [Respaldo del entorno local de AGY, adaptación multiplataforma e inicialización en un solo comando](/es/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
