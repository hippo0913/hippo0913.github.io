---
title: "Skills: carga progresiva con SKILL.md y paquetes de flujo personalizados"
date: 2026-11-28 18:30:00
updated: 2026-11-28 18:30:00
tags:
  - Antigravity
  - Gemini
  - Skills y Plugins
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 6
description: "Desglose del mecanismo de revelación progresiva, la estructura de directorios y la cadena de descubrimiento por prioridades de los Skills de Google Antigravity, combinado con pruebas reales sobre 16 skills integrados y directorios personales para empaquetar flujos reutilizables a nivel de proyecto."
cover: /img/antigravity/06-skills-cover.webp
---

En el artículo anterior sobre Rules mencionamos un límite estricto: todas las reglas residentes comparten un presupuesto de 20,000 tokens y cualquier archivo individual que supere los 24 KB se trunca silenciosamente. Al redactar normas insistí en una idea clave: **no incluyas procedimientos operativos multipaso (SOP) como listas de verificación de despliegue, migraciones de base de datos o diagnóstico de incidentes dentro de `AGENTS.md`**.

La razón es directa: cuando solo quieres ajustar un texto en una página, no necesitas en absoluto esas 200 líneas de procedimiento de rollback de base de datos; sin embargo, mientras vivan en las reglas residentes, cada nueva sesión las inyectará íntegras en el contexto. No solo desperdician presupuesto de tokens, sino que también diluyen las restricciones de código que sí importan.

Antigravity extrae precisamente este tipo de conocimiento —que «no hace falta en el día a día, pero cuando se usa sigue una secuencia fija de pasos»— en un mecanismo independiente: **Skills**. Este artículo combina los manuales oficiales de `skills` y `json_configs` con pruebas reales sobre los directorios de mi entorno local con `agy v1.5.19`, para explicar de una vez cómo ahorran tokens los Skills, cómo se descubren, cómo escribirlos de forma fiable y qué problemas reales conviene evitar.

<!-- more -->

![Revelación progresiva en tres capas y 5 niveles de prioridad de descubrimiento de Skills](/img/antigravity/06-skills-progressive-map.webp)

---

## 1. Por qué las Rules no bastan y hace falta separar los Skills

Aunque todos se basan en escribir instrucciones en Markdown para el agente, muchas personas que empiezan con Antigravity dudan entre Rules, Skills y Plugins: ¿cuál conviene crear en cada caso?

Si los colocamos en una misma tabla, sus fronteras quedan muy claras:

| Tipo | Ruta típica | Modo de carga | Casos de uso adecuados |
| :--- | :--- | :--- | :--- |
| **Rules** | `AGENTS.md` / `.agents/rules/*.md` | Residentes o activadas por ruta / condición; cuentan para el presupuesto de 20k de Rules | Restricciones que pueden infringirse en cualquier momento, estilo de código, límites entre módulos |
| **Skills** | `skills/<name>/SKILL.md` | Revelación progresiva en tres capas: por defecto solo muestran 1–2 líneas de resumen y se leen bajo demanda | Manuales operativos multipaso (Runbooks), flujos de diagnóstico, despliegue o migración |
| **Plugins** | `plugins/<name>/plugin.json` | Se activan, desactivan y distribuyen como un paquete completo | Empaquetar Skills + Rules + Hooks + MCP relacionados para reutilizarlos entre repositorios |

En una sola frase, la diferencia entre Rule y Skill es:
- **Una Rule es una «norma»**: da igual en qué tarea estés trabajando; en cuanto entras en ese directorio o tocas ese tipo de archivo debes cumplirla (por ejemplo, «prohibido modificar migraciones históricas directamente» o «responder en español por defecto»);
- **Un Skill es un «manual operativo»**: permanece guardado en el cajón sin ocupar espacio sobre la mesa; solo cuando el usuario pide lanzar una versión, revisar un PR o ejecutar una migración de base de datos, el agente abre el manual, ejecuta los scripts paso a paso, consulta las tablas de referencia y verifica los criterios de aceptación.

---

## 2. Revelación progresiva: manuales de cientos de líneas que ocupan solo una o dos

El diseño más valioso de Skills es la **revelación progresiva (Progressive Disclosure)**. Divide la invocación de un skill en tres capas cargadas bajo demanda, en lugar de volcarlo todo de golpe en el System Prompt:

1. **Capa 1 (resumen residente)**: al iniciar la sesión, Antigravity solo concatena en el prompt una lista breve con el `name`, la `description` y la ruta absoluta de `SKILL.md` de cada Skill montado, **sin leer nunca el cuerpo**. Aunque un Skill y su documentación de referencia sumen cientos de KB, en estado normal apenas ocupan 1–2 líneas en el contexto (unas pocas decenas de tokens).
2. **Capa 2 (expansión bajo demanda)**: solo cuando escribes explícitamente `/<skill-name>` en la entrada, o cuando el modelo compara tu solicitud y determina que una `description` coincide con la tarea actual, invoca activamente `read_file` para leer el contenido completo de ese `SKILL.md`.
3. **Capa 3 (carga profunda bajo demanda)**: los documentos de protocolo extensos van a `references/`, los comandos complejos se encapsulan en `scripts/`, las plantillas en `resources/` y el código de referencia en `examples/`. El modelo solo sigue los enlaces para leer un subdocumento o ejecutar un script cuando llega a ese paso concreto dentro de `SKILL.md`; las ramas del manual que no se recorren no consumen ni un solo byte de contexto.

Veamos una medición real usando el propio `agy-customizations` integrado en mi instalación local de `agy v1.5.19` (tamaños exactos medidos con `wc -l -c`):

- Al arrancar normalmente solo se inyectan `name` + `description` + ruta: **unos 280 bytes**;
- Al coincidir, lee el archivo principal `SKILL.md`: **109 líneas / 5,598 bytes**;
- Los 6 documentos específicos que lo acompañan (`hooks.md` 15.5 KB, `json_configs.md` 4.9 KB, `plugins.md` 4.7 KB, `mcp_servers.md` 3.4 KB, `skills.md` 2.6 KB y `rules.md` 1.8 KB) suman en total **32,954 bytes**.

Si solo preguntas «cómo escribir un Skill», tras leer los 5.6 KB de `SKILL.md`, el modelo cargará únicamente los 2.6 KB de `skills.md` y ni siquiera tocará los 15.5 KB de `hooks.md`. Cuando no hablas del sistema de personalización, esos 38 KB solo consumen 280 bytes de metadatos: más de un 99 % de ahorro de contexto.

El flujo completo de activación y expansión bajo demanda es el siguiente:

{% mermaid %}
flowchart TD
    U["El usuario plantea una tarea o escribe /skill-name"] --> L1["Capa 1: escanear resúmenes residentes de Skills<br/>(solo name + description + ruta de SKILL.md)"]
    L1 --> M{"¿Mención explícita o coincidencia de description?"}
    M -- "Sin coincidencia" --> N["Omitir el cuerpo de los Skills y procesar normalmente"]
    M -- "Coincidencia" --> L2["Capa 2: invocar read_file para leer SKILL.md completo"]
    L2 --> S{"¿El paso requiere material externo o scripts?"}
    S -- "Consultar detalles" --> R["Capa 3: leer references/ o examples/ bajo demanda"]
    S -- "Ejecutar comprobaciones" --> SC["Capa 3: ejecutar scripts encapsulados en scripts/"]
    S -- "Solo guía de pasos" --> V
    R --> V["Verificar resultados según los criterios de aceptación de SKILL.md"]
    SC --> V
    V --> O["Entregar conclusiones con evidencia o sugerencias de corrección"]
{% endmermaid %}

---

## 3. Estructura estándar de directorios y especificación del frontmatter de `SKILL.md`

Un Skill conforme a la especificación debe colocarse como un directorio independiente dentro de `skills/`:

```text
skills/<skill_name>/
├── SKILL.md          # Obligatorio: instrucciones principales y frontmatter YAML
├── scripts/          # Opcional: scripts auxiliares ejecutables (Shell / Python, etc.)
├── references/       # Opcional: manuales extensos, tablas de códigos de error y checklists
├── examples/         # Opcional: configuraciones de ejemplo o implementaciones de referencia
└── resources/        # Opcional: plantillas y recursos estáticos
```

La parte superior de `SKILL.md` debe incluir un bloque de YAML frontmatter con un conjunto muy acotado de campos principales:

```markdown
---
name: release-preflight
description: >-
  Run pre-release checks before cutting a production tag or deploying a service.
  Use when the user asks to prepare a release, verify changelog/version bumps,
  or run pre-deploy verification. Do not use for routine local commits or draft PRs.
metadata:
  icon: verified
---

# Release Preflight Runbook

1. Ejecuta el script de verificación del entorno y del espacio de trabajo: [verify.sh](./scripts/verify.sh)
2. Si hay cambios en variables de entorno o base de datos, consulta bajo demanda [checklist.md](./references/checklist.md)
```

Conviene destacar tres detalles donde es fácil equivocarse:

1. **`name` (obligatorio)**: identificador único global en minúsculas separadas por guiones (`kebab-case`). Conviene que coincida con el nombre del directorio para identificarlo al instante al usar comandos slash o depurar conflictos.
2. **`description` (obligatorio, el campo más crítico)**: el modelo decide si abrir o no este manual **únicamente a partir de este texto**. La recomendación oficial es redactarlo en **tercera persona** cubriendo con claridad tres aspectos: **qué hace + cuándo debe activarse + cuándo no debe usarse**. Evita frases vagas como «una herramienta muy útil para lanzamientos» y especifica condiciones concretas y límites.
3. **`metadata` (opcional) y enlaces con rutas relativas**: algunos Skills orientados a la interfaz gráfica incluyen un bloque `metadata`; por ejemplo, el `mcp-app-development/SKILL.md` integrado en local declara `metadata.icon: handyman`. Al referenciar scripts propios o documentos de referencia en el cuerpo, usa enlaces Markdown estándar con ruta relativa (como `[prepare.sh](./scripts/prepare.sh)`): como el modelo ya conoce la ruta absoluta de `SKILL.md`, puede deducir con precisión la ubicación del script.

---

## 4. Rutas de descubrimiento, 5 niveles de prioridad y pruebas en directorios locales

La lógica de descubrimiento de Skills en Antigravity sigue la misma línea que la de Rules, pero añade una restricción de «montaje explícito» para los Skills integrados. En caso de conflicto (por ejemplo, si tanto el proyecto como la configuración global tienen un Skill llamado `code-review`), **la prioridad más alta sobrescribe directamente a la más baja**.

Según la documentación oficial de `agy-customizations`, los 5 niveles de prioridad de mayor a menor son:

| Prioridad | Nivel de origen | Ruta de descubrimiento / configuración | Descripción |
| :--- | :--- | :--- | :--- |
| **P1** | Recorrido ascendente del espacio de trabajo | `.agents/skills/*/SKILL.md` a lo largo de `CWD → ... → .git` | Cuanto más cerca de CWD, mayor prioridad; compatible con `.agent/`, `_agents/` y `_agent/` |
| **P2** | Configuración declarativa del espacio de trabajo | `.agents/skills.json` | Monta explícitamente directorios no predeterminados; admite `entries` + `inherits` + filtrado |
| **P3** | Descubrimiento en directorio global | `~/.gemini/config/skills/` (y `~/.agents/skills/` por compatibilidad) | Disponible en todos los espacios de trabajo locales; carga también `skills/` de los plugins habilitados |
| **P4** | Skills integrados | `~/.gemini/antigravity-cli/builtin/skills/` | Distribuidos con el cliente; **se montan explícitamente según la configuración del agente, no mediante escaneo ciego** |
| **P5** | Configuración declarativa global | `~/.gemini/config/skills.json` | Conecta directorios compartidos personalizados en la máquina local; prioridad más baja |

{% note info %}
**Verificación práctica sobre los Skills integrados (P4)**: al ejecutar `ls ~/.gemini/antigravity-cli/builtin/skills/` en mi instalación local de `agy v1.5.19` aparecen exactamente **16** Skills integrados (`agy-customizations`, `antigravity_guide`, `automation`, `conversations`, `generative_ui`, `mcp-app-development`, `migrate-agent-settings`, `migrate-workflows`, `native_swarm`, `permissioned-github`, `plugin`, `run-workflow`, `swarm_monitor`, `swarm_narrator`, `swarm_pane` y `ui-plugin-navigation`). Sin embargo, en una sesión normal de terminal el System Prompt no inyecta los 16 a la vez, sino únicamente el subconjunto que necesita la configuración actual del agente (por ejemplo, `agy-customizations`, `antigravity-guide`, `conversations`, `run-workflow`, etc.). A eso se refiere la documentación cuando habla de «montaje por nombre en lugar de escaneo ciego de directorios».
{% endnote %}

A continuación se muestra la distribución real de directorios de Skills activa en mi máquina de desarrollo Linux:

![Distribución real de directorios de Skills integrados y personalizados junto con la estructura de SKILL.md](/img/antigravity/06-skills-layout-demo.webp)

Se aprecia cómo los cuatro orígenes reales permanecen separados y sin interferencias entre sí:
- **Integrados en local (16)**: ubicados en `~/.gemini/antigravity-cli/builtin/skills/`, cubren la guía de personalización, orquestación de workflows, desarrollo de MCP Apps, colaboración multi-agente con Swarm, entre otros;
- **Personalizados globales**: ubicados en `~/.gemini/config/skills/browser-tab-group/`, con un `SKILL.md` de solo 34 líneas (2,642 bytes) que encapsula en `scripts/session-tab-url.py` la lógica para consultar el título de la sesión y construir la URL de redirección de la extensión del navegador: un ejemplo clásico de «guía ligera + script pesado»;
- **Directorio compatible entre herramientas**: bajo `~/.agents/skills/` viven `code-review` (29 líneas), `debug-root-cause` (30 líneas) y `git-commit` (25 líneas), todos entre 1.2 y 1.7 KB, prácticamente sin sobrecarga en el uso cotidiano;
- **Skills incluidos en plugins**: tras instalar y habilitar el plugin local `abc`, los cuatro skills bajo `~/.gemini/config/plugins/abc/skills/` (`accept`, `config`, `connect` y `copy`) se incorporan automáticamente a la lista disponible sin necesidad de copiar archivos manualmente.

---

## 5. Paso a paso: cómo empaquetar un Skill de proyecto (con uso compartido en monorepo y consolidación con `/learn`)

Conocer la especificación no basta para llevarlo a producción. Vamos a construir un Skill **`db-migration-check`** listo para copiar directamente en un repositorio de negocio, diseñado para ejecutar comprobaciones automáticas antes de enviar o desplegar cambios de base de datos.

### 1. Organización de directorios

```text
.agents/skills/db-migration-check/
├── SKILL.md
├── scripts/
│   └── verify.sh
└── references/
    └── checklist.md
```

### 2. Archivo principal `SKILL.md` (entrada concisa + criterios de aceptación explícitos)

```markdown
---
name: db-migration-check
description: >-
  Review and verify SQL database migration files before merging or deploying.
  Use when the user creates, edits, or audits files under migrations/, asks to
  check schema changes, or prepares a release involving DB changes. Do not use
  for read-only SQL queries or ORM model refactors with no migration diff.
---

# Database Migration Check

## Steps

1. Run the static checker against changed migration files:
   [verify.sh](./scripts/verify.sh)
   - If the script exits non-zero, stop and inspect every reported file and line.
2. Check rollback safety and lock impact:
   - For high-risk operations (`ALTER TABLE` on core tables, index builds, column drops),
     read [checklist.md](./references/checklist.md) before approving.
3. Verify locally:
   - Run the project's migration dry-run / up-and-down test against a local test DB,
     confirming zero errors and clean `git status`.

## Done Criteria

- Report exact command output from `verify.sh` and the local dry-run.
- Classify findings as Blocker / Warning with `file:line` references.
- Never claim safe if `verify.sh` or dry-run was skipped.
```

### 3. Script encapsulado `scripts/verify.sh` (sin depender del directorio de trabajo actual)

```bash
#!/usr/bin/env bash
set -euo pipefail

# Ubicar desde la raíz del repositorio para evitar rutas rotas al invocar desde distintos subdirectorios
REPO_ROOT="$(git rev-parse --show-toplevel)"
MIG_DIR="${REPO_ROOT}/migrations"

if [ ! -d "$MIG_DIR" ]; then
  echo "ERROR: migrations/ directory not found at ${MIG_DIR}" >&2
  exit 2
fi

CHANGED="$(git -C "$REPO_ROOT" diff --name-only -- migrations/ || true)"
if [ -z "$CHANGED" ]; then
  echo "OK: no modified migration files in working tree."
  exit 0
fi

FAIL=0
while IFS= read -r relpath; do
  [ -f "${REPO_ROOT}/${relpath}" ] || continue
  if grep -Ein 'DROP[[:space:]]+(TABLE|COLUMN)|TRUNCATE[[:space:]]+TABLE' "${REPO_ROOT}/${relpath}"; then
    echo "BLOCKER: destructive DDL detected in ${relpath}" >&2
    FAIL=1
  fi
done <<< "$CHANGED"

exit "$FAIL"
```

### 4. Trasladar los detalles extensos a `references/checklist.md`

Coloca en `references/checklist.md` la matriz de niveles de bloqueo de tablas, el procedimiento de doble escritura para añadir columnas en tablas grandes y las notas de compatibilidad de DDL en línea por versión de base de datos. Cuando se trata de añadir una tabla nueva sencilla o un cambio menor, el modelo ejecuta `verify.sh` y termina sin tener que leer cientos de líneas de referencia; solo cuando aparece un DDL de alto riesgo carga ese documento en el contexto conforme al paso 2.

Si revisamos este ejemplo frente a las cuatro buenas prácticas del manual oficial, cumple cada una de ellas:
- **Revelación progresiva**: el archivo principal tiene menos de 35 líneas y la documentación extensa queda en `references/`;
- **Encapsulación de comandos complejos en scripts**: `scripts/verify.sh` fija la lógica de validación para que el modelo no tenga que improvisar tuberías con expresiones regulares propensas a errores de escape;
- **Pasos de verificación explícitos**: define con claridad la comprobación del código de salida, el dry-run local y la regla de reporte («nunca declarar que es seguro si se omitió la ejecución»);
- **Sin obviedades innecesarias**: no le enseña al modelo qué es SQL ni cómo usar `git diff`; documenta únicamente las puertas de verificación propias del equipo.

### 5. Compartir Skills en un monorepo de equipo con `.agents/skills.json`

En un monorepo grande, los distintos equipos suelen centralizar los skills comunes en un directorio superior como `tools/agents/skills/` en lugar de copiarlos en cada subservicio. Para ello basta con declararlo en el `.agents/skills.json` del repositorio:

```json
{
  "inherits": [
    {
      "path": "../platform-standards/skills.json",
      "include_only": ["db-migration-check", "release-preflight"],
      "exclude": ["legacy-deploy"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/skills",
      "exclude": ["experimental-.*"]
    }
  ]
}
```

Algunas reglas de rutas verificadas en pruebas reales (tomadas de `docs/json_configs.md`):
- Los directorios declarados en `entries` **solo se escanean a un nivel de profundidad** por defecto (`<entry>/<skill_name>/SKILL.md`), sin recursión infinita;
- `path` admite rutas absolutas (empezando por `/`), rutas del directorio personal (`~/`) y rutas relativas (se resuelven primero respecto al directorio que contiene el dot-dir donde se declararon y, si no existen allí, recurren a la raíz del repositorio);
- Al iniciar una sesión desde un subdirectorio, entran en vigor todos los `.agents/skills.json` encontrados a lo largo del recorrido desde CWD hasta la raíz del repositorio; cualquier miembro del equipo los obtiene listos para usar tras un `git pull`.

### 6. ¿No quieres escribirlo desde cero? Consolídalo a la inversa con `/learn`

La forma más eficaz de crear un Skill rara vez es diseñarlo en vacío, sino **resolver primero una tarea compleja de principio a fin y luego extraerla a la inversa con `/learn`**.

Por ejemplo, imagina que pasas media hora junto al agente depurando el flujo completo de «construir imagen Docker → subirla al registro de pruebas → revisar logs del Pod de K8s → verificar el endpoint de salud», encontrando por el camino dos problemas con variables de entorno y ajustando un parámetro de arranque. Una vez resuelto, no cierres la sesión: ejecuta `/learn` para que organice los pasos ya validados y los límites descubiertos en `.agents/skills/<name>/SKILL.md` (y extraiga los comandos a `scripts/` cuando convenga). Solo tendrás que ajustar brevemente la `description` y los criterios de aceptación para que la próxima vez cualquier integrante del equipo pueda reutilizar todo el procedimiento con una sola frase.

---

## 6. Los 5 errores más frecuentes al escribir un Skill

1. **Escribir una `description` demasiado amplia o ambigua**
   Si escribes algo como «ayuda al desarrollador a escribir buen código y corregir bugs», se activará por error en cada conversación normal y leerá el cuerpo innecesariamente; en el extremo opuesto, si es demasiado académica y omite términos frecuentes que los usuarios realmente dicen (como PR, diff, migration o release), el modelo nunca logrará emparejarla. **Solución**: redactarla en tercera persona con 2 o 3 escenarios concretos de activación y añadir una cláusula `Do not use for ...` para delimitar el alcance negativo.
2. **Concentrar toda la documentación en un único `SKILL.md` gigante**
   Al ir pegando tablas de códigos de error, casos históricos y diccionarios de campos de API en el archivo principal, este llega fácilmente a 600 líneas y destruye por completo la revelación progresiva. **Solución**: usar `SKILL.md` solo como «índice + esqueleto de pasos» (recomendable mantenerlo por debajo de 100 líneas) y mover a `references/` cualquier material de consulta que supere media pantalla, enlazándolo bajo demanda.
3. **Fijar rutas relativas al directorio de trabajo actual dentro de los scripts**
   Un `./migrations` o `./scripts/helper.py` que funciona bien desde la raíz del repositorio fallará de inmediato con `No such file or directory` en cuanto alguien inicie `agy` desde un subdirectorio como `services/order/`. **Solución**: localizar los recursos propios del skill con `SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"` y la raíz del repositorio con `git rev-parse --show-toplevel`.
4. **Describir solo «qué hacer», sin indicar «cómo verificarlo» ni «qué hacer si falla»**
   Cuando solo hay pasos 1-2-3 sin señales de verificación, si ocurre un fallo a mitad del proceso el modelo puede asumir fácilmente que «parece estar bien» y dar la tarea por terminada. **Solución**: acompañar cada paso crítico con comprobaciones legibles por máquina (detenerse ante códigos de salida distintos de cero, verificar palabras clave concretas en los logs, ejecutar dry-run) y condiciones claras de interrupción o rollback.
5. **Seguir copiando directorios de Skills sueltos cuando hace falta distribuirlos entre repositorios junto con MCP y Hooks**
   Cuando un flujo requiere a la vez un Skill que guíe los pasos, un MCP Server específico para consultar APIs externas y un hook `PreToolUse` para prevenir errores, depender únicamente de `.agents/skills/` hace muy difícil mantener alineado a todo el equipo. Ante estas necesidades combinadas, conviene elevarlo a un **Plugin** completo para distribuirlo como paquete: analizaremos ese enfoque en detalle en la entrega 9 de esta serie.

{% note warning %}
**Aviso sobre límites de permisos**: al igual que las Rules, un Skill es una guía en la capa de prompt, no un cortafuegos de permisos. Si un script incluye acciones de alto riesgo como eliminar recursos, hacer push a ramas de producción o modificar bases de datos productivas, no basta con escribir en `SKILL.md` «pregunta al usuario antes»; el `hooks.json` que veremos en el siguiente artículo es el mecanismo adecuado para interceptar y bloquear obligatoriamente antes de ejecutar la herramienta.
{% endnote %}

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Anterior: [Rules: descubrimiento jerárquico de `AGENTS.md` / `GEMINI.md` y presupuesto de contexto](/es/2026/11/28/antigravity/05-rules-agents-md-and-budget/)
- Siguiente: [Hooks: interceptación del ciclo de vida y reescritura de parámetros con `hooks.json`](/es/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)
