---
title: "Lectura a fondo de la documentación oficial: Agent Skills (extensión de habilidades)"
date: 2026-03-21 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - Skills y Plugins
categories: [Herramientas de IA]
series: claude-code
series_index: 9
description: "Los Skills son el mecanismo modular de extensión de capacidades de Claude Code, definidos mediante archivos SKILL.md que Claude detecta automáticamente o que el usuario invoca manualmente. Esta guía detalla el proceso de creación, la configuración del frontmatter, el paso de argumentos, la inyección dinámica de contexto y la ejecución aislada con Subagents."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/es/skills
---

> 💬 hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code.

---

## 1. ¿Qué son los Skills?

Los Skills (habilidades) son el mecanismo modular de extensión de capacidades de Claude Code. La idea central es muy sencilla: escribes un archivo `SKILL.md` en el que empaquetas conocimiento de un dominio específico o pasos operativos; Claude lo lee y aplica automáticamente cuando detecta un escenario pertinente, y también puedes activarlo manualmente mediante `/skill-name`.

Puntos clave:

- **Impulsado por SKILL.md**: El núcleo de cada Skill es un archivo Markdown que Claude incorpora a su caja de herramientas y carga de forma automática cuando lo necesita.
- **Comandos personalizados integrados**: Los antiguos comandos personalizados (`.claude/commands/`) se integraron dentro de Skills. Los archivos anteriores siguen funcionando, pero Skills ofrece capacidades más completas: organización en múltiples archivos, control de invocación y detección automática.
- **Estándar abierto**: Skills sigue el estándar abierto de Agent Skills, lo que significa que el mismo conjunto de archivos Skill puede reutilizarse en varias herramientas de IA compatibles, no solo en Claude Code.

<!-- more -->

---

## 2. Lectura a fondo de la documentación oficial

### 2.1 Skills integrados y ubicaciones de almacenamiento

Claude Code incluye 5 Skills integrados disponibles en todas las sesiones. Están basados en prompts (prompt-based) y proporcionan a Claude guías operativas detalladas:

| Skill | Propósito | Ejemplo |
|-------|-----------|---------|
| `/batch` | Orquesta cambios a gran escala en paralelo, dividiéndolos en unidades independientes y generando un PR por cada una | `/batch migrate src/ from Solid to React` |
| `/claude-api` | Carga la documentación de referencia de la API de Claude (Python, TS, Java, Go, etc.) | Se activa automáticamente al importar el paquete `anthropic` |
| `/debug` | Activa los registros (logs) de depuración y diagnostica problemas | `/debug connection timeout` |
| `/loop` | Ejecuta un prompt de forma repetitiva a intervalos regulares | `/loop 5m check if the deploy finished` |
| `/simplify` | Revisa los archivos modificados recientemente en busca de problemas de calidad de código | `/simplify focus on memory efficiency` |

**Ubicaciones de almacenamiento y prioridad**

Los Skills se organizan en cuatro niveles según su ubicación de almacenamiento; los niveles de mayor prioridad sobrescriben a los de menor prioridad:

| Nivel | Ruta | Alcance |
|-------|------|---------|
| Empresa | Configuración gestionada (Managed Settings) | Todos los usuarios de la organización |
| Personal | `~/.claude/skills/<skill-name>/SKILL.md` | Todos tus proyectos |
| Proyecto | `.claude/skills/<skill-name>/SKILL.md` | Solo este proyecto |
| Plugin | `<plugin>/skills/<skill-name>/SKILL.md` | Donde el plugin esté habilitado |

Los Skills de plugins utilizan el espacio de nombres `plugin-name:skill-name`, por lo que nunca entran en conflicto con Skills del mismo nombre en otros niveles.

**Detección automática en Monorepos**

En un Monorepo, Claude Code detecta automáticamente los Skills ubicados en directorios `.claude/skills/` anidados:

```text
my-monorepo/
├── .claude/skills/           # Skills en la raíz
├── packages/
│   ├── frontend/
│   │   └── .claude/skills/   # Skills exclusivos de frontend
│   └── backend/
│       └── .claude/skills/   # Skills exclusivos de backend
```

Al editar archivos dentro de `packages/frontend/`, Claude carga simultáneamente los Skills del directorio raíz y los del directorio `frontend`. Los Skills presentes en directorios añadidos mediante `--add-dir` también se cargan automáticamente y admiten detección de cambios en tiempo real: si modificas un archivo de Skill, no necesitas reiniciar Claude Code.

### 2.2 Creación de un Skill y configuración del frontmatter

**Proceso de creación en tres pasos:**

```bash
# Paso 1: crear el directorio del Skill
mkdir -p .claude/skills/my-skill

# Paso 2: redactar SKILL.md (frontmatter + contenido Markdown)
# Paso 3: probar (invocación automática o manual con /my-skill)
```

Un ejemplo completo de Skill para desplegar a producción:

```markdown
---
name: deploy
description: Deploy the application to production
disable-model-invocation: true
---

Deploy $ARGUMENTS to production:

1. Run the test suite
2. Build the application
3. Push to the deployment target
4. Verify the deployment succeeded
```

En este ejemplo, `disable-model-invocation: true` garantiza que Claude no active el despliegue de forma automática: solo se ejecuta cuando escribes `/deploy` manualmente, lo que evita acciones accidentales.

**Referencia completa de campos del frontmatter:**

| Campo | Obligatorio | Descripción |
|-------|-------------|-------------|
| `name` | No | Nombre visible en minúsculas, caracteres alfanuméricos y guiones (máximo 64 caracteres); si se omite, se usa el nombre del directorio |
| `description` | Recomendado | Descripción de la función y cuándo utilizarla; Claude se basa en este campo para decidir cuándo cargarlo automáticamente, por lo que conviene completarlo siempre |
| `argument-hint` | No | Sugerencia de autocompletado, por ejemplo `[issue-number]` o `[filename] [format]` |
| `disable-model-invocation` | No | `true` = impide la invocación automática por parte de Claude; solo se activa manualmente con `/skill-name` |
| `user-invocable` | No | `false` = oculta el Skill del menú `/`, útil para Skills de conocimiento de contexto |
| `allowed-tools` | No | Lista de herramientas autorizadas sin confirmación mientras el Skill está activo; admite comodines como `Bash(gh *)` |
| `model` | No | Modelo que se utilizará mientras el Skill esté activo |
| `effort` | No | Nivel de esfuerzo: `low`/`medium`/`high`/`max`; sobrescribe el valor de la sesión |
| `context` | No | Establecer en `fork` para ejecutarlo en el contexto aislado de un Subagent bifurcado |
| `agent` | No | Tipo de Subagent cuando `context: fork` está activo: `Explore`/`Plan`/`general-purpose` o personalizado |
| `hooks` | No | Configuración de Hooks limitada al ciclo de vida de este Skill |

**Matriz de control de invocación**

La combinación de dos campos clave del frontmatter genera tres modos de invocación:

| Configuración | Invocable por el usuario | Invocable por Claude | Caso de uso típico |
|---------------|--------------------------|----------------------|--------------------|
| (Por defecto) | Sí | Sí | Herramientas generales, útiles tanto de forma automática como manual |
| `disable-model-invocation: true` | Sí | No | Operaciones riesgosas como despliegues o eliminaciones |
| `user-invocable: false` | No | Sí | Conocimiento de contexto, estándares de codificación |

**Elección del tipo de contenido**

El contenido de un Skill se divide en dos categorías: **contenido de referencia** (estándares de código, convenciones de API y otro conocimiento que se ejecuta en línea y Claude integra directamente en la conversación actual) y **contenido de tarea** (operaciones paso a paso como despliegues o generación de código, que suelen combinarse con `context: fork` para ejecutarse en un entorno aislado y evitar contaminar el contexto de la conversación principal).

### 2.3 Paso de argumentos e inyección dinámica de contexto

**Variables de sustitución de cadenas**

| Variable | Descripción |
|----------|-------------|
| `$ARGUMENTS` | Todos los argumentos pasados en la invocación |
| `$ARGUMENTS[N]` o `$N` | Acceso por índice a un argumento específico, como `$0` (el primero) o `$1` (el segundo) |
| `${CLAUDE_SESSION_ID}` | ID de la sesión actual, útil para generar identificadores únicos |
| `${CLAUDE_SKILL_DIR}` | Ruta del directorio donde reside el Skill, útil para referenciar scripts y archivos incluidos |

Al ejecutar `/migrate-component SearchBar React Vue`: `$0` → `SearchBar`, `$1` → `React`, `$2` → `Vue`.

**Inyección dinámica de contexto**

La sintaxis `` !`command` `` es la característica estrella de los Skills. Ejecuta un comando de shell **antes** de que Claude reciba el contenido y sustituye el marcador de posición por su salida, lo que permite obtener datos en tiempo real:

```markdown
---
name: pr-summary
description: Summarize changes in a pull request
context: fork
agent: Explore
allowed-tools: Bash(gh *)
---

## Pull request context
- PR diff: !`gh pr diff`
- PR comments: !`gh pr view --comments`
- Changed files: !`gh pr diff --name-only`

## Your task
Summarize this pull request, focusing on:
1. What changed and why
2. Potential risks or issues
3. Suggested improvements
```

Flujo de ejecución: cada `` !`command` `` se ejecuta de inmediato → su salida reemplaza el marcador de posición en el contenido del Skill → Claude recibe el prompt completo con los datos reales del PR. Combinado con `context: fork` y `agent: Explore`, todo el análisis se realiza dentro de un Subagent aislado de solo lectura.

**Comparativa de colaboración entre Skills y Subagents**

| Dimensión | Skills | Subagents |
|-----------|--------|-----------|
| Forma de definición | `SKILL.md` + frontmatter | Archivos `.md` en el directorio `.claude/agents/` |
| Forma de invocación | Carga automática o activación manual con `/name` | Referenciados mediante los campos `context: fork` + `agent` |
| Contexto | En línea por defecto; también admite aislamiento con `fork` | Se ejecutan siempre en un contexto aislado |
| Escenario de uso | Inyección de conocimiento + orquestación de tareas | Ejecución de tareas complejas e independientes |
| Control de permisos | Campo `allowed-tools` | Definido en la configuración del agente |

Ambos pueden colaborar de forma anidada: un Skill puede invocar a un Subagent mediante `context: fork` + `agent`, y a su vez el Subagent puede cargar los Skills correspondientes.

**Control de permisos**

Desde `/permissions` puedes controlar con precisión qué Skills tienen permitido ejecutarse:

```yaml
# Deshabilitar todos los Skills
Skill

# Permitir solo Skills específicos
Skill(commit)
Skill(review-pr *)

# Denegar Skills específicos
Skill(deploy *)
```

`Skill(name)` aplica una coincidencia exacta y `Skill(name *)` aplica una coincidencia por prefijo con argumentos. Si se activan demasiados Skills o la carga de descripciones supera el presupuesto disponible, puedes aumentar el límite de caracteres:

```bash
export SLASH_COMMAND_TOOL_CHAR_BUDGET=20000
```

---

## 3. Experiencia práctica de hippo

> 💬 hippo: Estas son algunas lecciones de mi uso en proyectos reales:

### 3.1 Organización de Skills a nivel de proyecto

En el repositorio de mi blog tengo varios Skills dentro de `.claude/skills/`: `doc-writer` (ejecutor de reescritura de documentación), `evaluator` (evaluador de artículos) y `planner` (planificador de redacción). En la práctica comprobé lo importante que es elegir bien la ubicación de almacenamiento: estos Skills viven a nivel de proyecto (`.claude/skills/`) y no a nivel personal (`~/.claude/skills/`), porque están estrechamente acoplados a la estructura del proyecto. Además, en un equipo, cualquier colaborador puede usarlos directamente.

### 3.2 Ejecución aislada con context:fork

El Skill `evaluator` del sistema de evaluación utiliza `context: fork` junto con un agente personalizado para ejecutar la lógica de calificación en un entorno aislado. De este modo, las numerosas lecturas de archivos y cálculos intermedios durante la evaluación no contaminan el contexto de la conversación principal, que se mantiene limpia y solo recibe la puntuación final y las recomendaciones. Antes de usar `context: fork`, cada ronda de evaluación disparaba el consumo de tokens de la conversación principal; al añadir el aislamiento, el problema desapareció por completo.

### 3.3 Bloqueo de permisos con allowed-tools

El Skill `doc-writer` tiene configurado `allowed-tools: Bash(gh *)` para restringir los permisos de herramientas, garantizando que solo pueda ejecutar operaciones relacionadas con Git y no modifique por accidente la configuración del evaluador ni otros archivos del proyecto. Esto ofrece un control mucho más granular que la configuración global en `/permissions`: el permiso se concede únicamente mientras el Skill está activo y se revoca automáticamente al finalizar.

---

## 4. Preguntas frecuentes

**P: ¿Qué hago si un Skill no se activa automáticamente?**

Comprueba que el campo `description` incluya las palabras clave que los usuarios dirían de forma natural. Ejecuta `What skills are available?` para verificar que Claude reconoce el Skill. También puedes reformular tu petición para que se acerque más a la redacción de `description`. Si realmente prefieres control manual, añade `disable-model-invocation: true` e invócalo directamente con `/skill-name`.

**P: ¿Qué relación hay entre Skills y el antiguo directorio `.claude/commands/`?**

Los comandos personalizados se integraron en Skills. Los archivos existentes en `.claude/commands/` siguen funcionando, pero Skills aporta más funcionalidades: organización en múltiples archivos, control de invocación mediante frontmatter y detección automática. Para proyectos nuevos, lo recomendable es usar Skills directamente.

**P: ¿Por qué Claude no ve todos mis Skills?**

El presupuesto de caracteres para cargar las descripciones de Skills en el contexto es dinámico (el 2 % de la ventana de contexto, con un valor de respaldo de 16 000 caracteres). Ejecuta `/context` para comprobar si hay advertencias sobre Skills excluidos. Puedes sobrescribir este límite mediante una variable de entorno: `export SLASH_COMMAND_TOOL_CHAR_BUDGET=20000`.

---

## 5. Resumen

Skills es el mecanismo de extensión más importante de Claude Code; basta con dominar tres aspectos clave:

1. **SKILL.md + frontmatter**: un único archivo define conocimiento y comportamiento, mientras el frontmatter controla la invocación y los permisos.
2. **Inyección dinámica `` !`command` ``**: ejecuta comandos de shell antes de enviar el contenido para obtener datos en tiempo real, logrando que el Skill deje de ser texto estático.
3. **Aislamiento con `context: fork`**: ejecuta tareas complejas dentro de un Subagent para mantener limpio el contexto de la conversación principal.

Conviene empezar por un Skill sencillo de contenido de referencia (por ejemplo, los estándares de codificación del equipo) y, una vez dominado, avanzar hacia Skills de tareas (como el despliegue automatizado). La calidad de un Skill depende en gran medida de qué tan precisa sea su `description`: de ella depende directamente cuándo decide Claude cargarlo automáticamente.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Cómo recuerda Claude tu proyecto](/es/2026/03/22/ai-tools/official-docs/memory/)
- Siguiente: [Lectura a fondo de la documentación oficial: Referencia de Hooks](/es/2026/03/27/ai-tools/official-docs/hooks/)

---

*Artículo basado en la lectura a fondo de [Agent Skills - Claude Code Docs](https://code.claude.com/docs/es/skills)*

*Última actualización: 2026-03-31*
