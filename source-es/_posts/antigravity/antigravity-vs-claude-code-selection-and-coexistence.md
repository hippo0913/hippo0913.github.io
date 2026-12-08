---
title: "Google Antigravity (AGY) vs Claude Code: guía práctica de selección y coexistencia en un mismo repositorio"
date: 2026-12-08 12:15:00
updated: 2026-12-08 12:15:00
tags:
  - Antigravity
  - Claude Code
  - Ingeniería Práctica
  - Flujo de Trabajo e Introducción
categories:
  - Guía Práctica de Antigravity
description: "Comparativa técnica a fondo tras un uso intensivo en producción de Google Antigravity (AGY) y Claude Code: análisis en 8 dimensiones —desde la forma del producto, el presupuesto de Rules/Skills y la interceptación con Hooks hasta la orquestación multi-agente y el sandbox de sistema operativo—, con árbol de decisión por escenario y arquitectura de coexistencia sin conflictos en un único repositorio."
cover: /img/antigravity/agy-vs-claude-code-cover.webp
---

En este sitio ya conviven dos series prácticas de gran recorrido: una de 43 entregas sobre **Claude Code** (lectura a fondo de fundamentos + problemas reales de ingeniería) y otra de 21 entregas sobre **Google Antigravity (abreviado AGY)** (desglose de módulos oficiales + ingeniería práctica local). Precisamente porque he utilizado ambas herramientas a diario durante meses como entorno principal en repositorios reales, la pregunta más repetida que recibo ha pasado de «cómo instalarlo» a otra mucho más concreta:

> **Entre Google Antigravity y Claude Code, ¿cuál conviene elegir? Si ya tengo todo configurado en uno, ¿merece la pena migrar, o es mejor usar los dos a la vez?**

Este artículo no repite folletos oficiales ni busca declarar un ganador absoluto por polémica. Parte de la experiencia real al **programar a diario, mantener proyectos y ejecutar automatizaciones de larga duración**, para aclarar tres cuestiones concretas:

1. **Comparativa técnica verificada en 8 dimensiones clave de ingeniería** (sacando a la luz las diferencias de diseño interno que los mensajes promocionales suelen ocultar);
2. **Árbol de decisión por escenario** (cuándo AGY fluye mejor, cuándo Claude Code resulta más sólido y en qué casos combinar ambos ofrece el mayor retorno);
3. **Arquitectura de coexistencia sin conflictos en un único repositorio** (cómo consolidar `AGENTS.md` + `CLAUDE.md`, Skills, MCP y Hooks en una única fuente de verdad para evitar mantener dos configuraciones que acaban divergiendo).

<!-- more -->

---

## 1. Comparativa técnica a fondo en 8 dimensiones clave de ingeniería

A primera vista ambas herramientas parecen muy similares: cuentan con CLI de terminal, soportan MCP, ofrecen Rules/Skills/Hooks y permiten ejecutar múltiples agentes. Sin embargo, al ponerlas a prueba durante varias semanas en entornos multi-repositorio, automatización de CI y tareas de contexto largo, la divergencia en su filosofía de diseño resulta evidente:

| Dimensión | Google Antigravity (AGY) | Claude Code | Diferencia real en el día a día |
| :--- | :--- | :--- | :--- |
| **Formato de producto y puntos de entrada** | Cuatro superficies integradas: `agy` CLI + aplicación de escritorio Antigravity 2.0 + IDE independiente + Python SDK, compartiendo la misma configuración | Centrado en `claude` CLI, complementado con extensiones para VS Code / JetBrains, Desktop, Web y Remote Control | La aplicación de escritorio de AGY integra mejor la supervisión de múltiples sesiones en paralelo junto con su IDE nativo; Claude Code destaca por la agilidad en terminal pura y la madurez de sus complementos |
| **Descubrimiento de reglas y control de presupuesto** | Soporta `AGENTS.md` / `GEMINI.md` y `.agents/rules/`, límite de **24 KB** por archivo y un **presupuesto explícito de 20,000 tokens con mecanismo de degradación** | Basado en `CLAUDE.md` (global/proyecto/subdirectorio) + `.claude/rules/`, con referencias `@path` y memoria automática | AGY impone guardrails estrictos para que unas reglas demasiado largas no desborden el contexto; Claude Code ofrece mayor libertad al redactar, pero cuando las reglas crecen sin control la atención del modelo se diluye con facilidad |
| **Carga de Skills y comandos** | `SKILL.md` exige un YAML frontmatter completo (si falta `name` se descarta), con divulgación progresiva bajo demanda de serie | Soporta `.claude/skills/` y `.claude/commands/`, tolera archivos sin frontmatter y cuenta con un enorme catálogo comunitario | Claude Code es más indulgente al empezar; la validación estricta de AGY obliga al equipo a redactar descripciones de activación bien estructuradas |
| **Interceptación y reescritura con Hooks** | `hooks.json` soporta eventos como `PreToolUse` / `PostToolUse` / `Stop`, permitiendo **`overwrite` directo de parámetros de herramienta** y `continuationActive` para evitar bucles infinitos | `settings.json` define hooks de comandos que gestionan bloqueos, inyección de contexto y validaciones finales mediante códigos de salida y salida JSON | La reescritura in situ de parámetros en AGY (por ejemplo, añadir banderas de seguridad automáticamente) resulta muy práctica; el contrato de hooks de Claude Code es conciso y reúne la mayor cantidad de plantillas comunitarias |
| **Orquestación multi-agente** | Tres niveles progresivos: `Subagents` (delegación ligera) + `/swarm` (colaboración multi-rol con tablero compartido) + `run_workflow` (scripts de orquestación en Python), con aislamiento de workspace `inherit`/`branch`/`share` | Subagentes integrados con `Agent` o personalizados en `.claude/agents/`, con aislamiento `isolation: "worktree"` y ejecución en segundo plano | Ambas opciones resuelven muy bien el paralelismo habitual; cuando se requiere **orquestación como código** (fan-out/agregación/pipelines en varias fases), `run_workflow` y `/swarm` de AGY marcan una ventaja clara |
| **Automatización programada y en segundo plano** | Incluye `/schedule` (temporizadores de un solo disparo + Cron) y servicios persistentes en segundo plano mediante `sidecar.json`, además de `agy -p` en modo headless | Incluye `/loop` y Scheduled Tasks, modo headless `claude -p` y plantillas oficiales listas para GitHub Actions / GitLab CI | AGY encaja muy bien para dejar esperas asíncronas y Sidecars activos dentro de la propia sesión; las plantillas oficiales de CI/CD de Claude Code funcionan prácticamente listas para usar |
| **Sandbox de seguridad y motor de permisos** | Árbol de reglas `Deny > Ask > Allow` + sandbox nativo de terminal a nivel de SO (aísla red y escritura fuera del workspace por defecto, con `BypassSandbox` por comando según necesidad) | Listas detalladas de permisos permitidos/denegados + modos de permiso multinivel (Default / Plan / AcceptEdits / Bypass) + modo sandbox | El enfoque de AGY («ejecución automática en sandbox por defecto y elevación solo para el comando puntual») reduce las interrupciones de confirmación en automatizaciones largas; la granularidad de permisos de Claude Code es muy clara para auditorías de equipo |
| **Desarrollo avanzado e interfaz programática** | Python SDK asíncrono oficial `google-antigravity`, con consumo en streaming de `thoughts` y `tool_calls` fuertemente tipados para aserciones | Claude Agent SDK + `claude -p --output-format stream-json` | Para incrustar un agente en evaluaciones internas o servicios de orquestación, el flujo fuertemente tipado de `tool_calls` en AGY ahorra bastante código pegamento |

{% note info %}
**No confundas «migración» con «selección»**: si ya decidiste migrar en un solo sentido desde Claude Code o Cursor hacia AGY, la tabla exacta de equivalencia de archivos, los errores frecuentes al mapear nombres de herramientas y el flujo reversible en cuatro pasos con `migrate-agent-settings` ya están documentados por completo en [Desarrollo avanzado con Python SDK y guía completa de migración desde Claude Code](/es/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/). Este artículo se centra exclusivamente en **cómo elegir** y **cómo sacar partido a ambas herramientas juntas**.
{% endnote %}

---

## 2. Árbol de decisión práctico: ¿cuándo conviene usar cada uno?

En lugar de darle vueltas a qué herramienta obtiene mayor puntuación global, resulta mucho más útil decidir según el tipo de carga de trabajo que domina tu semana actual:

{% mermaid %}
flowchart TD
    START["Define tu flujo de trabajo principal"] --> Q1{"¿Tu prioridad son múltiples sesiones en paralelo /<br/>orquestación en Python / ejecuciones largas en sandbox nativo?"}
    Q1 -->|"Sí"| AGY["Elige Google Antigravity (AGY) como principal<br/>Apóyate en /swarm · run_workflow · Desktop 2.0"]
    Q1 -->|"No"| Q2{"¿Tu prioridad es refactorización profunda en un repo /<br/>CLI ultrarrápida / plantillas listas de GitHub Actions?"}
    Q2 -->|"Sí"| CC["Elige Claude Code como principal<br/>Apóyate en CLAUDE.md · Worktree Subagents · plantillas CI"]
    Q2 -->|"No"| Q3{"¿El equipo tiene preferencias distintas o buscas<br/>revisión cruzada multi-modelo / respaldo de cuota?"}
    Q3 -->|"Sí"| DUAL["Coexistencia de ambas herramientas en un repo<br/>Normativa compartida + adaptadores ligeros + revisión cruzada"]
    Q3 -->|"No"| TRIAL["Prueba ambas durante 3 días en tareas reales del mismo repo<br/>Decide según tasa de acierto e interrupciones manuales"]
{% endmermaid %}

### 1. Cuatro escenarios donde conviene elegir Google Antigravity (AGY) como herramienta principal

- **Cierres de ciclo largos sin supervisión constante**: por ejemplo, modificar código, compilar en local, hacer push a producción, programar `/schedule` para vigilar GitHub Actions y lanzar Chrome DevTools al finalizar el despliegue para verificar en vivo. El sandbox de terminal predeterminado de AGY permite ejecutar sin confirmaciones alrededor del 90 % de los comandos de solo lectura y compilación local, sin obligarte a vigilar la pantalla.
- **Orquestación intensiva multi-agente y pipelines**: como traducir en paralelo un artículo extenso a 6 idiomas aplicando puertas de verificación uniformes, o usar `run_workflow` para auditar en abanico decenas de módulos y consolidar el informe final.
- **Supervisión simultánea de varios proyectos y superficies**: la aplicación de escritorio Antigravity 2.0, Remote Control y el IDE independiente comparten la misma carpeta `~/.gemini/config/`, haciendo muy fluido pasar de la terminal al escritorio para revisar el estado de sesiones concurrentes.
- **Integración del agente en evaluaciones automatizadas en Python**: utilizar directamente el SDK `google-antigravity` para validar límites sobre `tool_calls` es mucho más robusto que parsear la salida `stdout` de una CLI.

### 2. Cuatro escenarios donde conviene elegir Claude Code como herramienta principal

- **Razonamiento profundo y refactorizaciones grandes en código heredado**: ante lógica de negocio repartida en decenas de archivos, bugs de concurrencia sutiles o reestructuraciones arquitectónicas amplias, los modelos de Claude siguen en el primer nivel en control de casos límite y prudencia al modificar código.
- **Minimalismo en terminal + ecosistema comunitario ya rodado**: si tu equipo ya domina `CLAUDE.md`, Skills de la comunidad y la acción oficial `claude-code-action` (revisión y corrección automática de PRs en GitHub), no tiene sentido desmontar un pipeline que ya funciona solo por cambiar de herramienta.
- **Interacción paso a paso muy fina**: si prefieres avanzar en terminal con iteraciones cortas y debatir el diseño en Plan Mode antes de aprobar la ejecución, el ritmo de Claude Code responde de forma muy natural.
- **Integración nativa con CI/CD**: cuenta con documentación completa para GitHub Actions, GitLab CI y Slack, lo que reduce al mínimo la fricción al desplegarlo en un equipo.

### 3. ¿Cuándo compensa adoptar directamente una configuración dual?

Cuando tu desarrollo diario ya depende de forma intensiva de la programación asistida por IA, usar una única herramienta suele chocar contra dos techos claros: **los límites de cuota o tasa** y **los puntos ciegos de un único modelo**. Utilizar una herramienta como ejecutor principal y la otra como revisor independiente y respaldo de cuota suele ofrecer mucho mayor retorno marginal que intentar afinar una sola al 100 %.

---

## 3. Arquitectura de coexistencia sin conflictos en un mismo repositorio (Single Source of Truth)

La mayoría de quienes intentan combinar ambas herramientas abandona tras dos semanas por un único motivo: **el repositorio acaba acumulando `AGENTS.md`, `CLAUDE.md`, `.agents/skills/`, `.claude/skills/` y dos juegos de Hooks; en cuanto actualizas un lado y olvidas el otro, las reglas divergen cada vez más.**

El principio clave para eliminar la deriva de configuración se resume en una frase: **escribe las normas del negocio y los scripts una sola vez (Single Source of Truth), y deja que los directorios específicos de cada herramienta actúen únicamente como adaptadores delgados.**

{% mermaid %}
flowchart LR
    SSOT["Fuente única de verdad del repositorio<br/>docs/ai-conventions.md<br/>scripts/guard-check.py"] --> AGY_ADAPT["Capa adaptadora AGY<br/>AGENTS.md (índice de referencia)<br/>.agents/hooks.json<br/>.agents/skills/"]
    SSOT --> CC_ADAPT["Capa adaptadora Claude Code<br/>CLAUDE.md (@docs/ai-conventions.md)<br/>.claude/settings.json<br/>.claude/skills/"]
    AGY_ADAPT --> RUNTIME_A["agy CLI / 2.0 / IDE"]
    CC_ADAPT --> RUNTIME_C["claude CLI / VS Code / CI"]
{% endmermaid %}

### 1. Estructura de directorios recomendada en el repositorio

Organiza la raíz del repositorio en capas como la siguiente, de modo que toda la lógica compartida viva en rutas independientes de la herramienta:

```text
your-repo/
├── docs/
│   └── ai-conventions.md          # Fuente única de verdad: límites arquitectónicos, comandos de prueba, convenciones de commit y restricciones
├── scripts/
│   └── ai-guard.py                # Script de validación independiente de la herramienta (reconoce el JSON de stdin de ambos protocolos)
├── AGENTS.md                      # Punto de entrada de AGY (entre 2 y 4 KB, apunta a la normativa central)
├── CLAUDE.md                      # Punto de entrada de Claude Code (importa mediante @docs/ai-conventions.md)
├── .agents/
│   ├── rules/                     # Reglas granulares de AGY activadas por patrones glob de ruta
│   ├── skills/                    # Directorio fuente de Skills compartidos con YAML frontmatter completo
│   └── hooks.json                 # Hooks de ciclo de vida de AGY que invocan scripts/ai-guard.py
└── .claude/
    ├── skills -> ../.agents/skills  # O sincronización verificada en CI para no mantener dos juegos de SKILL.md
    └── settings.json              # Hooks y permisos de Claude Code que también invocan scripts/ai-guard.py
```

### 2. Cómo escribir `AGENTS.md` y `CLAUDE.md` como adaptadores ligeros

**Nunca copies y pegues 300 líneas de reglas en ambos archivos.** Centraliza todas las restricciones comunes en `docs/ai-conventions.md` y deja solo 15–30 líneas de instrucciones específicas en cada punto de entrada:

- **Ejemplo de `CLAUDE.md`** (aprovechando la expansión nativa de archivos mediante `@` en Claude Code):

```markdown
# Project Instructions (Claude Code)

@docs/ai-conventions.md

## Claude Code Specific
- Antes de modificar módulos críticos, cambia a Plan Mode para alinear el alcance del impacto.
- Para investigación en paralelo o refactorizaciones independientes, prioriza subagentes con `isolation: "worktree"`.
```

- **Ejemplo de `AGENTS.md`** (respetando el límite de 24 KB por archivo de AGY y el presupuesto ajustado de contexto):

```markdown
# Project Instructions (Antigravity)

Todas las restricciones de arquitectura, comandos de prueba y zonas restringidas de despliegue de este proyecto se mantienen en `docs/ai-conventions.md`;
antes de ejecutar cualquier cambio o tarea de publicación, lee ese archivo y cíñete a sus convenciones.

## Antigravity Specific
- Ejecuta las compilaciones y pruebas en el sandbox de terminal predeterminado; solicita elevación únicamente para comandos concretos de red o autenticación.
- Cuando necesites auditorías en abanico sobre múltiples archivos o cambios por lotes, prioriza Subagents o `run_workflow`.
```

{% note warning %}
**Un error muy frecuente**: no escribas de forma fija en `AGENTS.md` ni en `CLAUDE.md` el nombre interno de las herramientas del otro entorno (por ejemplo, «debes invocar la herramienta `Bash`» o «debes usar `run_command`»). Describe únicamente la **intención de ingeniería y el comando de verificación** (por ejemplo, «antes de hacer commit debes ejecutar `pytest tests/unit` y confirmar código de salida 0») y deja que cada runtime elija su propia herramienta.
{% endnote %}

### 3. Reutilización de Skills y carga diferida de MCP para proteger el contexto

- **Mantén un único juego de Skills siguiendo el formato más estricto**: AGY exige que `SKILL.md` incluya un YAML frontmatter completo (con `name` idéntico al nombre del directorio y `description` no vacío), mientras que Claude Code es compatible hacia atrás con esa misma estructura. Por tanto, **redacta siempre `SKILL.md` según la especificación de AGY** dentro de `.agents/skills/` y expón esa carpeta en `.claude/skills/` mediante enlace simbólico o script de sincronización para reutilizar un único archivo en ambos entornos.
- **Activa MCP bajo demanda, nunca todo residente en global**: en ambas herramientas, cargar en el primer turno los esquemas de cientos de herramientas procedentes de una decena de servidores MCP degrada rápidamente la ventana de contexto. Conserva en global solo los 1 o 2 MCP genéricos que uses a diario, y mueve los servidores específicos de base de datos, monitorización o navegador a la configuración del repositorio o detrás de un proxy de carga diferida (puedes consultar la implementación paso a paso en [Proxy MCP de carga diferida y grupos de pestañas por sesión en Chrome](/es/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)).

### 4. Técnica de «doble protocolo» para cubrir ambos Hooks con un solo script

Tanto AGY como Claude Code pasan un payload JSON por `stdin` a sus Hooks, aunque los nombres de campos y de herramientas difieren ligeramente (por ejemplo, la herramienta de shell se llama `run_command` en uno y `Bash` en el otro). Con un pequeño adaptador de unas diez líneas al inicio de `scripts/ai-guard.py`, la misma puerta de verificación protege a ambas herramientas:

```python
import json
import sys

def normalize_hook_event(raw: dict) -> tuple[str, str]:
    """Extrae de forma unificada (tipo de acción lógica, comando o ruta destino), compatible con AGY y Claude Code."""
    tool = raw.get("tool_name") or raw.get("tool") or ""
    tool_input = raw.get("tool_input") or raw.get("input") or {}

    if tool in ("run_command", "Bash"):
        cmd = tool_input.get("CommandLine") or tool_input.get("command") or ""
        return "shell", cmd
    if tool in ("edit_file", "write_file", "Edit", "Write", "MultiEdit"):
        target = tool_input.get("Path") or tool_input.get("file_path") or ""
        return "file_write", target
    return "other", ""

if __name__ == "__main__":
    payload = json.load(sys.stdin)
    kind, value = normalize_hook_event(payload)
    # Lógica de bloqueo unificada: p. ej., prohibir git push --force o modificar credenciales en .env
    if kind == "shell" and "git push" in value and "--force" in value:
        print("Blocked: force-push is forbidden by project policy.", file=sys.stderr)
        sys.exit(2)
```

Este enfoque de doble protocolo ahorra mucho mantenimiento en proyectos reales; puedes ver una implementación completa (incluyendo inspección AST de código y guardrails de solo lectura para bases de datos) en [Aislamiento de `.agent/` a nivel de proyecto, Hooks de doble protocolo y plugins de solo lectura para DB/Redis](/es/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/).

---

## 4. Tres estrategias de alto retorno para combinar ambas herramientas a diario

Lo que realmente consigue que 1 + 1 > 2 no es alternar al azar entre una herramienta hoy y otra mañana, sino asignar a cada una un rol distinto dentro de la misma cadena de entrega:

### Estrategia 1: Code Review cruzado (eliminar puntos ciegos de un solo modelo)

Cuando el mismo modelo revisa el código que acaba de escribir, suele arrastrar la misma inercia mental y dejar pasar bugs en casos límite. La práctica más sencilla y efectiva consiste en dividir roles:
- **Ejecutor** (por ejemplo, AGY o Claude Code): implementa el cambio y sus pruebas unitarias en una rama aislada;
- **Revisor** (la otra herramienta, en modo de solo lectura o con un Skill de revisión): lee directamente `git diff master...HEAD` con el objetivo explícito de cazar huecos lógicos, condiciones de carrera, riesgos de rollback y sobreingeniería;
- Los hallazgos vuelven al ejecutor para cerrar las correcciones de forma convergente.

Este paso suele llevar apenas 2 o 3 minutos, pero intercepta de forma constante defectos sutiles de esos que pasan todas las pruebas unitarias y explotan en producción.

### Estrategia 2: Pipelines largos para AGY, refactorizaciones complejas de núcleo para Claude Code

- **AGY para la cadena de entrega de ingeniería**: compilación local → modificaciones masivas automatizadas o traducción multilingüe → commit y push → `/schedule` monitorizando el estado de CI → verificación real en navegador con Chrome DevTools. Combinando sandbox por defecto y paralelismo multi-agente, los pasos repetitivos y lentos quedan totalmente automatizados.
- **Claude Code para diseño de alta densidad**: evaluación de compromisos cuando los requisitos aún son ambiguos, refactorización progresiva de módulos legados complejos y rediseño de algoritmos o estructuras de datos críticas.

### Estrategia 3: Balanceo de cuotas y relevo sin cortes ante incidencias

Con un uso intensivo, cualquier plataforma sufre ocasionalmente límites de tasa en horas pico, variaciones de capacidad del modelo o degradación de contexto en sesiones largas. Como el repositorio ya cuenta con la **fuente única de verdad descrita en la sección 3 (`docs/ai-conventions.md` + Skills compartidos + Hooks de doble protocolo)**, basta con comprobar el estado limpio del directorio con `git status` y abrir la otra herramienta apuntando al mismo documento de plan para retomar el trabajo sin volver a explicar las reglas del proyecto.

---

## 5. Conclusión y lecturas recomendadas en el sitio

En resumen:

- **Si solo vas a empezar con una**: si priorizas **integración multiplataforma, ejecuciones largas en sandbox predeterminado, multi-agente y orquestación en Python**, empieza por **Google Antigravity (AGY)**; si priorizas **refactorización profunda en terminal pura, ecosistema comunitario maduro y plantillas oficiales de CI**, empieza por **Claude Code**.
- **Si programas con IA a diario a alto ritmo**: no te limites a elegir una sola. Dedica 20 minutos a estructurar tu repositorio con **`docs/ai-conventions.md` como fuente única de verdad + adaptadores ligeros + Hooks de doble protocolo**, y convierte ambas herramientas en una dupla que se revisa y respalda mutuamente.

Si quieres profundizar a fondo en cualquiera de los dos ecosistemas, puedes ir directamente a las series completas disponibles en este sitio:

- **Serie principal de Google Antigravity (15 entregas)**: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- **Ingeniería avanzada con AGY (6 entregas)**: [Google Antigravity (AGY) Ingeniería en Práctica · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-advanced-series-index/)
- **Referencia rápida de AGY**: [FAQ práctica de Google Antigravity (AGY): instalación y acceso, /fork de sesiones, extensión de navegador y guía rápida contra errores comunes](/es/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- **Migración directa desde Claude Code**: [Desarrollo avanzado con Python SDK y guía completa de migración desde Claude Code](/es/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)
- **Serie principal de Claude Code (32 entregas)**: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- **Claude Code avanzado en producción (11 entregas)**: [Claude Code en Producción · Índice de la Serie](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/)
