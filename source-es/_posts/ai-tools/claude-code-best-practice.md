---
title: "Cómo aprovechar Claude Code al máximo: mis mejores prácticas"
date: 2026-03-12 19:50:00
updated: 2027-01-02 20:45:00
tags:
  - Claude Code
  - Flujo de Trabajo e Introducción
categories:
  - Herramientas de IA
series: claude-code
series_index: 1
description: "Guía práctica de uso de Claude Code que combina las mejores prácticas oficiales con problemas reales resueltos. Desde el modelo mental hasta la esencia y el árbol de decisión de las seis herramientas clave (CLAUDE.md, Skills, Hooks, Subagents, MCP y Plugins), con la estructura completa del proyecto y el SOP."
cover: /img/covers/claude-workflow.webp
---

> Este artículo reúne una metodología de uso de Claude Code que fui construyendo tras múltiples iteraciones y conversaciones con Claude mientras desarrollaba mi blog personal. Combina las mejores prácticas oficiales con problemas reales resueltos en el camino.
> No es un manual de referencia cerrado de una sola vez, sino un registro vivo que evoluciona junto con mi práctica diaria.

---

## Cómo leer este artículo

| Tu situación | Dónde enfocar la lectura |
|---------|---------|
| Recién empiezas con Claude Code | Secciones 1 → 5, con eso basta |
| Llevas un tiempo usándolo y quieres profundizar | Céntrate en la sección 4 (Skills) y la sección 5 (Hooks) |
| Quieres planificar un proyecto complejo | Secciones 6 → 8 |
| Consulta rápida sobre «qué herramienta usar» | Salta al árbol de decisión de la sección 2 |

---

<!-- more -->

## 1. Empieza con el modelo mental correcto

Muchas personas, la primera vez que usan Claude Code, lo tratan como «una herramienta de autocompletado de código más inteligente».
Esa idea es errónea y te impedirá sacarle verdadero partido.

**El enfoque correcto es este: Claude Code es un colaborador de IA que vive dentro de tu terminal.**

Lo que puede hacer va mucho más allá de escribir código:
- Comprender la estructura y la lógica de todo tu proyecto
- Escribir sus propios scripts, ejecutar comandos y revisar los resultados
- Depurar y corregir errores por su cuenta cuando algo falla
- Pasar contexto entre múltiples tareas y coordinar el trabajo en pasos sucesivos

Por eso, tu relación con él no es de «yo pregunto y él responde», sino de **«tú defines los requisitos, él los ejecuta y tú validas los hitos clave»**.

---

## 2. La esencia de las seis herramientas y su árbol de decisión

Claude Code ofrece seis mecanismos de extensión.

**La distinción más importante de todas:**

> `CLAUDE.md` y los Hooks son **deterministas**: se ejecutan siempre, sin excepciones.
> Los Skills y los Agents son **probabilistas**: Claude decide según su propio criterio cuándo invocarlos.
> Esta diferencia define todas las decisiones de arquitectura.

| Herramienta | Esencia | Mecanismo de activación | Determinismo |
|------|------|---------|--------|
| **CLAUDE.md** | Memoria permanente del proyecto | Se lee automáticamente en cada inicio | ✅ Determinista |
| **Skills** | Manuales especializados de carga bajo demanda | Coincidencia automática o `/comando` | ⚡ Probabilista |
| **Hooks** | Guardrails obligatorios dirigidos por eventos | Se disparan automáticamente ante eventos específicos | ✅ Determinista |
| **Subagents** | Trabajadores dedicados con contexto aislado | Delegados por el agente principal | ⚡ Probabilista |
| **MCP** | Conector estándar hacia el mundo exterior | Al invocar herramientas | ✅ Determinista |
| **Plugins** | Formato de empaquetado y distribución de lo anterior | Activo tras la instalación | - |

### Árbol de decisión para elegir herramienta

Ante un nuevo requisito, hazte estas preguntas en este orden:

```text
¿Claude necesita recordar este requisito en cada sesión?
    ├── Sí → Escríbelo en CLAUDE.md
    └── No ↓

¿Es una regla obligatoria que debe cumplirse siempre (puerta de seguridad/calidad)?
    ├── Sí → Usa un Hook (garantía determinista)
    └── No ↓

¿Es un flujo repetitivo o un manual de operaciones?
    ├── Sí, yo decido cuándo ejecutarlo → Skill manual (/comando)
    ├── Sí, Claude decide cuándo activarlo según el contexto → Skill automático
    └── No ↓

¿Esta tarea requiere contexto aislado o ejecución en paralelo?
    ├── Sí → Subagent
    └── No → Hazlo directamente en la sesión principal, sin herramientas extra

Además: ¿Necesitas acceder a servicios externos (búsqueda/Notion/bases de datos)? → MCP
        ¿Necesitas reutilizar una configuración entre varios proyectos? → Plugin
```

**Resumen rápido para memorizar:**
- Memoria permanente → `CLAUDE.md`
- Cumplimiento obligatorio → Hook
- Flujo reutilizable → Skill
- Contexto aislado → Subagent
- Servicios externos → MCP

---

## 3. CLAUDE.md: memoria permanente del proyecto

Cada vez que arranca Claude Code, lee el archivo `CLAUDE.md` en la raíz del proyecto.
Es el **acuerdo permanente** entre tú y él: lo escribes una vez y se aplica en cada sesión.

### Tres niveles de contenido

Un buen `CLAUDE.md` cubre tres niveles; si falta cualquiera de ellos, terminarás corrigiendo a Claude manualmente al inicio de cada sesión:

**Nivel 1: el mapa** (para que Claude sepa cómo es el proyecto)
```markdown
Blog en Hexo, tema Butterfly, desplegado en GitHub Pages.
Los artículos están en source/_posts/ y la configuración del tema en _config.butterfly.yml.
```

**Nivel 2: la intención** (para que Claude entienda por qué está diseñado así)
```markdown
Todas las modificaciones del tema deben hacerse en _config.butterfly.yml;
no edites directamente los archivos dentro de node_modules, ya que se sobrescribirán al actualizar.
```

**Nivel 3: el manual operativo** (para indicarle a Claude cómo ejecutar las tareas)
```markdown
Vista previa local: hexo clean && hexo server
Publicación: git push (dispara GitHub Actions; avísame siempre antes de ejecutarlo)
```

### Cinco secciones estándar

```markdown
# Nombre del proyecto - Guía para Claude

## Critical Rules (de cumplimiento obligatorio)
- Escribe todas las modificaciones del tema en _config.butterfly.yml; no toques node_modules
- Espera siempre mi confirmación antes de ejecutar git push
- Haz una sola cosa a la vez; espera confirmación al terminarla antes de seguir

## Resumen del proyecto
- Stack tecnológico: Hexo + tema Butterfly, desplegado en GitHub Pages
- Directorios clave: source/_posts/ (artículos), _config.butterfly.yml (configuración del tema)
- Flujo de datos: redacción local → hexo build → GitHub Actions → GitHub Pages

## Forma de trabajo
- Vista previa local: hexo clean && hexo server
- Publicación: git push
- Nuevo artículo: hexo new "Título"

## Errores frecuentes de Claude
- Error: modificar archivos dentro de node_modules
  Correcto: cambiar toda la configuración en _config.butterfly.yml
- Error: asumir que el artículo ya está publicado y verificar directamente en producción
  Correcto: previsualizar primero en local con hexo server y hacer push solo tras confirmar

## Documentación detallada (leer bajo demanda)
- Guía de estilo: .claude/docs/writing-style.md (leer al redactar artículos)
- Convenciones de Hexo: .claude/docs/hexo-conventions.md (leer al editar configuraciones)
```

> **Nota de revisión 2027-01 (reglas por ruta `.claude/rules/`)**: Cuando distintos subdirectorios de un repositorio tienen convenciones propias (estilos frontend, migraciones de BD, scripts de automatización), sepáralas en `.claude/rules/*.md` con frontmatter acotado por ruta en lugar de sobrecargar el `CLAUDE.md` raíz; así es mucho más fácil mantenerlo por debajo de 200 líneas.

### Mantenlo breve: menos de 200 líneas

Diversos estudios muestran que la atención de los LLM de frontera empieza a degradarse de forma uniforme a partir de las 150–200 instrucciones, y el propio prompt de sistema de Claude Code ya ocupa unos 50 espacios de instrucciones.
En la práctica, solo te quedan entre 100 y 150 espacios disponibles.

**Cada línea de `CLAUDE.md` compite con todas las demás por la atención de Claude.**

❌ Antipatrón: un `CLAUDE.md` de 700 líneas donde metes absolutamente todo.
✅ Enfoque correcto: mantener las reglas principales en ≤200 líneas, mover los detalles a `.claude/docs/` y escribir en `CLAUDE.md` únicamente cuándo debe consultar cada documento.

### Cómo iterar sobre CLAUDE.md

`CLAUDE.md` no se redacta una sola vez y queda congelado; evoluciona de forma continua con el uso.

**Cuándo añadir una regla:**
Cuando Claude cometa el mismo tipo de error más de una vez, incorpórala.

**Cómo redactar reglas que realmente funcionen:**

❌ Solo prohibir, sin ofrecer alternativa:
```markdown
Nunca llames directamente a generate()
```
Esto genera un problema: cuando Claude se encuentra en un caso en el que sí necesita generar algo, se queda bloqueado sin saber qué hacer.

✅ Prohibición + alternativa concreta:
```markdown
No llames directamente a generate(); usa generate_with_system() en su lugar:
inyecta el prompt del sistema automáticamente y tiene la misma firma, basta con reemplazarlo.
```

**Cuándo mover una regla a un Skill:**
Si una regla solo aplica en un escenario específico (por ejemplo, «al escribir un artículo»), no conviene dejarla en `CLAUDE.md` contaminando el contexto de todas las demás tareas: muévela al Skill correspondiente.

**Cómo comprobar si las reglas se cumplen:**
Observa cómo ejecuta Claude las tareas. Si notas que no está siguiendo una regla, revisa primero si es demasiado ambigua o si quedó enterrada entre decenas de otras reglas, en lugar de añadir aún más instrucciones. Muchas veces, simplificar `CLAUDE.md` es mucho más efectivo que ampliarlo.

### Los tres niveles jerárquicos de CLAUDE.md

```text
~/.claude/CLAUDE.md          ← Nivel de usuario: aplica a todos los proyectos (preferencias y estilo personal)
<raíz-del-proyecto>/CLAUDE.md ← Nivel de proyecto: aplica al proyecto actual (el más habitual)
src/CLAUDE.md                ← Nivel de subdirectorio: aplica solo a ese directorio (monorrepos grandes)
```

El nivel de proyecto tiene prioridad sobre el nivel de usuario, y el nivel de subdirectorio tiene prioridad sobre el nivel de proyecto.

---

## 4. Skills: manuales especializados de carga bajo demanda

Los Skills son la herramienta de Claude Code que más fácil resulta usar mal.
Mucha gente empieza diseñando una docena de Skills desde el primer día y luego descubre que mantenerlos cuesta demasiado y aportan poco valor real.

**La forma correcta de usarlos es: trabaja primero sin ellos y extrae un Skill solo cuando detectes repetición.**

> Flujo recomendado por la documentación oficial: completa primero las tareas sin Skills, observa qué contexto repites una y otra vez y qué errores corriges con frecuencia, y solo entonces destila esa experiencia en un Skill.

### Los dos modos de activación de Skills

```yaml
# Activación manual: solo se ejecuta cuando escribes /publish
---
name: publish
description: Publicar artículos del blog en GitHub Pages
user-invocable: true
disable-model-invocation: true   # ¡Clave! Prohibir la activación automática en operaciones con efectos secundarios
---

# Activación automática: Claude la carga automáticamente cuando detecta que el escenario coincide
---
name: front-matter-check
description: Cuando Claude escribe o edita archivos markdown en source/_posts/,
             verifica automáticamente el formato de Front Matter y que los campos obligatorios estén completos
user-invocable: false
---
```

**Sobre `disable-model-invocation: true`:**
En cualquier operación con efectos secundarios (publicar, desplegar, hacer push de código, escribir en bases de datos), este campo es obligatorio. No quieres que Claude decida por su cuenta «ya está listo para publicar» y lo suba directamente.

### Redactar `description`: la precisión es clave

El campo `description` cumple dos funciones simultáneas: explicar al usuario qué hace el Skill e indicarle a Claude cuándo debe activarlo automáticamente.

❌ Descripción ambigua → se dispara con cualquier archivo, incluidos JSON o archivos de configuración:
```yaml
description: "Verificar calidad del contenido"
```

✅ Descripción precisa → se dispara solo al escribir artículos del blog:
```yaml
description: "Cuando Claude escribe o edita archivos .md en source/_posts/,
             verifica automáticamente el formato de Front Matter y los campos obligatorios"
```

❌ Descripción ambigua → se dispara ante cualquier cambio de código:
```yaml
description: "Ejecutar pruebas"
```

✅ Descripción precisa → se dispara únicamente tras modificar el backend:
```yaml
description: "Después de que Claude modifique archivos en el directorio backend/,
             ejecuta las pruebas unitarias e informa los resultados"
```

**Regla práctica:** especificar en `description` el directorio, el tipo de archivo y la acción disparadora hace que la coincidencia de Claude sea mucho más precisa.

### Formato básico de SKILL.md

```markdown
---
name: new-post
description: Crea un nuevo artículo de blog. Se invoca cuando el usuario pide "escribir un artículo" o "crear un post".
user-invocable: true
disable-model-invocation: false
---

# Nuevo artículo

## Pasos de ejecución
1. Preguntar el título y el tema del artículo
2. Proponer el esquema del artículo y esperar confirmación
3. Crear el archivo: `hexo new "Título"`
4. Redactar el contenido siguiendo el esquema
5. Verificar en vista previa local: `hexo server`
6. Esperar confirmación del usuario antes de hacer commit

## Plantilla de Front Matter
---
title: Título del artículo
date: YYYY-MM-DD HH:mm:ss
tags: [etiqueta1, etiqueta2]
categories: [categoría]
description: Resumen de menos de 100 caracteres
---

## Guía de estilo
(Consulta las reglas detalladas en .claude/docs/writing-style.md)
```

### Estructura de archivos de Skills

```text
.claude/skills/
  new-post/SKILL.md            # Redactar un artículo nuevo (disparo manual)
  publish/SKILL.md             # Publicar (disparo manual, prohibido automático)
  front-matter-check/SKILL.md  # Validación de Front Matter (disparo automático)

~/.claude/skills/              # Skills globales, activos en todos los proyectos
  code-review/SKILL.md
```

---

## 5. Hooks: guardrails deterministas de calidad

Los Hooks son la función más subestimada de Claude Code y, al mismo tiempo, la que más vale la pena configurar.

**Los Skills son sugerencias que Claude puede pasar por alto. Los Hooks son barreras físicas que se ejecutan el 100 % de las veces.**

> Las pruebas lo demuestran: escribir «nunca ejecutes `rm -rf`» en `CLAUDE.md` logra una tasa de cumplimiento cercana al 70 %.
> Interceptarlo con un Hook garantiza el 100 %. Para reglas de seguridad, el determinismo siempre vence a la probabilidad.

### Cómo funcionan los Hooks

Los Hooks se ejecutan en momentos clave de las operaciones de Claude Code y cubren 26 eventos del ciclo de vida; los tres más habituales son:
- **PreToolUse**: antes de ejecutar una herramienta (puede bloquear la ejecución)
- **PostToolUse**: después de ejecutar una herramienta (para registros y notificaciones)
- **Notification**: cuando Claude necesita avisarte de algo

Los scripts se comunican mediante su código de salida:
- `exit 0`: todo correcto, continuar
- `exit 2`: **bloqueo**; Claude recibe el motivo e intenta un enfoque alternativo
- Otros códigos: advertencia; la ejecución continúa mostrando el mensaje de retorno

### ¿Hook o Skill?

| Escenario | Usar Hook | Usar Skill |
|------|---------|---------|
| Reglas de seguridad (imposibles de eludir) | ✅ | ❌ |
| Pruebas obligatorias antes del commit | ✅ | ❌ |
| Revisión de guía de estilo de redacción | ❌ | ✅ |
| Definición del flujo de publicación | ❌ | ✅ (aunque el punto de activación puede apoyarse en un Hook) |

### Hook imprescindible 1: interceptar comandos peligrosos

`.claude/hooks/block-dangerous.sh`:
```bash
#!/bin/bash
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

DANGEROUS_PATTERNS=(
  "rm -rf"
  "git push --force"
  "git push -f"
  "git reset --hard"
  "git clean -fd"
  "DROP TABLE"
)

for pattern in "${DANGEROUS_PATTERNS[@]}"; do
  if echo "$COMMAND" | grep -q "$pattern"; then
    echo "BLOCKED: $COMMAND" >&2
    echo "Este comando está en la lista de peligrosos y su ejecución ha sido bloqueada." >&2
    exit 2
  fi
done

exit 0
```

### Hook imprescindible 2: pruebas obligatorias antes del commit

Este Hook resuelve de raíz el problema de «el contexto de pruebas del backend es demasiado largo»:
los detalles del procedimiento de pruebas viven en un Skill como referencia, pero la exigencia obligatoria de que las pruebas pasen antes de hacer commit la garantiza el Hook, sin depender de que Claude lo recuerde.

`.claude/settings.json`:
```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh"
        }]
      },
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "npm run test || { echo 'Las pruebas fallaron, commit bloqueado' >&2; exit 2; }"
        }]
      }
    ]
  }
}
```

**Principio fundamental:** los Hooks deben validar en el momento de `git commit` (*block-at-submit*), no en cada edición individual de archivo (*block-at-write*).
Deja que Claude complete su plan y realiza la validación unificada en la puerta de verificación final del commit, en lugar de interrumpir constantemente su línea de razonamiento a mitad del camino.

---

## 6. Subagents: trabajadores especializados con contexto aislado

### Escenarios en los que realmente brillan

- Procesar en paralelo múltiples tareas independientes (sin dependencias mutuas)
- Delegar subtareas que requieren búsquedas o lecturas masivas sin contaminar el contexto de la sesión principal
- Usar un modelo más rápido y económico para tareas exploratorias sencillas

### Una idea contraintuitiva muy importante

Mucha gente crea un subagent especializado para cada tipo de tarea, como un «PythonTests subagent» o un «FrontendDev subagent».

**En la mayoría de los casos esto es un error y empeora los resultados.**

> Si creas un subagent exclusivo para `PythonTests`, el agente principal pierde visibilidad sobre el contexto de pruebas y no puede razonar de forma integral sobre el impacto de sus cambios de código. Se ve obligado a invocar al subagent solo para saber cómo verificar su propio trabajo.
> Crees que estás dividiendo responsabilidades, pero en realidad estás levantando silos de información.

**Un enfoque mejor:**
- Documenta el flujo de pruebas en un Skill para que Claude lo lea cuando lo necesite
- Deja que el agente principal use la herramienta integrada `Task(...)` para decidir por sí mismo cuándo delegar subtareas
- No tomes las decisiones de delegación por Claude; deja que él evalúe cuándo conviene hacerlo

### ¿Cuándo vale la pena crear Subagents personalizados?

- Cuando las tareas son completamente independientes y no necesitan el contexto del agente principal
  (por ejemplo, procesar en paralelo 30 páginas de documentación donde cada página es independiente de las demás)
- Cuando necesitas asignar permisos de herramientas distintos a una subtarea
  (por ejemplo, un agente de revisión de código con permisos de solo lectura)
- Cuando la escala de la tarea justifica una configuración dedicada

### Formato de archivo de un Subagent

```yaml
# .claude/agents/doc-processor.md
---
name: doc-processor
description: Procesa una sola página de documentación y la convierte al formato de artículo del blog.
             Invocado por el agent principal cuando se requiere procesar múltiples URLs por lotes.
tools: Read, Write, Bash
model: haiku     # Usar un modelo más económico para tareas simples
---

Eres un especialista en procesamiento de documentación. Dada una URL, debes:
1. Obtener el contenido de la página
2. Convertirlo al formato de artículo del blog Hexo
3. Añadir el Front Matter correcto
4. Guardarlo en el directorio source/_posts/claude-code-docs/
5. Devolver: ruta del archivo + título del artículo + si tuvo éxito
```

---

## 7. MCP: conectar con el mundo exterior

MCP (Model Context Protocol) es la interfaz estándar para conectar Claude Code con servicios externos.

### ¿Cuándo necesitas realmente MCP?

Solo conéctalo cuando necesites que Claude Code acceda a sistemas externos.
Para la mayoría de los proyectos personales, las herramientas integradas (lectura y escritura de archivos, ejecución de comandos y las funciones nativas `WebSearch` / `WebFetch`) son más que suficientes.

| Necesidad | MCP correspondiente |
|------|---------|
| Depuración en navegador y capturas de pantalla | Chrome DevTools MCP / Playwright MCP |
| Lectura y escritura en Notion | Notion MCP |
| Acceso a bases de datos | MCP de la base de datos correspondiente (PostgreSQL / MySQL, etc.) |
| Consulta de documentación actualizada de bibliotecas | Context7 MCP |

### Cómo configurarlo

Los servidores MCP a nivel de proyecto se configuran de forma unificada en `.mcp.json` en la raíz del proyecto (y a nivel de usuario en `~/.claude.json`; no deben colocarse en `.claude/settings.json`):

```json
// .mcp.json
{
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp"]
    }
  }
}
```

También puedes registrarlo directamente desde la CLI con: `claude mcp add context7 -- npx -y @upstash/context7-mcp`.

---

## 8. Plugins: empaquetado para reutilizar entre proyectos

Los Plugins empaquetan Skills + Hooks + MCP en una sola unidad lista para instalar y compartir entre distintos proyectos.

**¿Cuándo necesitas Plugins?**
- Cuando tienes un conjunto de configuraciones que quieres reutilizar en varios proyectos
- Cuando deseas compartir tu flujo de trabajo con tu equipo o con la comunidad

Para un proyecto personal, no hace falta preocuparse por ellos todavía. Domina primero Skills y Hooks.

---

## 9. Gestión de tareas: TASKS.md

### Granularidad de descripción: define el objetivo, no la implementación

❌ Ejemplo incorrecto (dictar la implementación):
```text
Usa la librería requests de Python para descargar la página, analizar el HTML, extraer el contenido y guardarlo en un archivo md
```

✅ Ejemplo correcto (definir objetivo + restricciones + criterios de aceptación):
```text
Objetivo: convertir todas las páginas de la documentación oficial de Claude Code en artículos de blog
Restricción: procesar una sola página cada vez y persistir el progreso para no saturar el contexto
Criterio de aceptación: cada artículo tiene Front Matter válido y se previsualiza correctamente con hexo server
```

Deja que Claude Code decida qué lenguaje, qué bibliotecas y qué enfoque utilizar para resolverlo.

### Formato de TASKS.md

```markdown
# Lista de tareas

## Session: claude-code-docs
> Convertir la documentación oficial de Claude Code en una serie de artículos de blog

### Task 1: Obtener las URL de todas las páginas de documentación
- Estado: ✅ Completado
- Salida: state/session-claude-code-docs/task1-output.md
- Objetivo: extraer la lista de URL de todas las subpáginas desde el índice oficial
- Aceptación: urls.txt contiene todos los enlaces con formato válido

### Task 2: Convertir cada página en un artículo de blog
- Estado: 🔄 En progreso
- Dependencia: Task 1
- Objetivo: generar un artículo de blog en Hexo por cada URL
- Restricción: procesar una página por turno con progreso persistente
- Estrategia de retroceso: guided
- Aceptación: supera la validación del skill /front-matter-check

--- milestone: extracción completada → actualizar índice de la serie y esperar confirmación ---

### Task 3: Generar el artículo índice de la serie
- Estado: ⏳ Pendiente
- Dependencia: Task 2
- Objetivo: crear un artículo índice con los enlaces y resúmenes de todas las entregas publicadas
- Aceptación: todos los enlaces funcionan correctamente

--- milestone: todo completado → ejecutar /publish y esperar confirmación ---
```

### Criterio de finalización de tareas

- **Tareas ordinarias**: Claude Code verifica el resultado automáticamente y continúa sin interrumpirte
- **Hitos (milestones)**: se detiene, te muestra el resultado y espera tu confirmación antes de seguir

### Marcadores de estado de las tareas

| Marcador | Significado |
|------|------|
| `⏳ Pendiente` | Todavía no ha comenzado |
| `🔄 En progreso` | Claude Code la está ejecutando |
| `✅ Completado` | Ejecutada con éxito |
| `❌ Fallido` | Falló y requiere atención |
| `⏸ Pausado` | A la espera de intervención manual |

---

## 10. Gestión de estado: estructura en dos niveles

```text
state/
  session-<proyecto>/
    manifest.json       ← Ligero: estado de cada tarea, rutas de salida y parámetros clave
    task1-output.md     ← Pesado: salida completa de task1, se lee bajo demanda
    task2-output.md     ← task2 lee task1-output.md para obtener contexto
```

Al iniciar, Claude Code solo lee `manifest.json` (muy ligero); únicamente consulta un `taskN-output.md` específico cuando necesita retroceder o investigar un fallo.

**Ejemplo de `manifest.json`:**
```json
{
  "session": "claude-code-docs",
  "tasks": {
    "task1": {
      "status": "completed",
      "output_file": "state/session-claude-code-docs/task1-output.md",
      "key_params": { "total_urls": 32, "urls_file": "scripts/urls.txt" }
    },
    "task2": {
      "status": "in_progress",
      "processed": 10,
      "total": 32
    }
  }
}
```

---

## 11. Retroceso automático: pipelines autorreparables

### Tres estrategias de retroceso

```yaml
estrategia_retroceso: full      # Totalmente automático, retroceso ilimitado hasta tener éxito (tareas simples e independientes)
estrategia_retroceso: guided    # Semiautomático, confirma antes de cada retroceso (recomendado para proyectos complejos)
estrategia_retroceso: manual    # Manual, se detiene ante un fallo y espera tu decisión
```

### Flujo típico en modo `guided`

```text
El frontend (task3) se ejecuta y falla al invocar la API del backend
    ↓
Claude Code analiza el error
    ↓
Informa: "Detecto un problema de tipo de campo en el backend (task2);
          propongo modificar backend/models.py, ¿continuar? [y/n]"
    ↓
Confirmas
    ↓
task2 se corrige automáticamente → las pruebas vuelven a pasar → task3 continúa → éxito
```

### Dos principios de protección

- **Profundidad máxima de retroceso: 2 niveles**. Si supera los 2 niveles, significa que la causa raíz no está clara; se detiene y espera tu intervención.
- **Detección de deriva tras la reparación**: después de cada corrección automática, Claude Code informa qué archivos modificó, por qué lo hizo y si afecta a otras tareas.

---

## 12. Sistema de registros (logs): organizados por sesión

```text
logs/
  sessions/
    session-claude-code-docs.md    ← Registro de todas las tareas de la serie (incluye retrocesos)
    session-fullstack-project.md
  standalone/
    2026-03-11-fix-login-bug.md    ← Tarea puntual independiente
```

### Estructura de registro por tarea

```markdown
## Task2: Desarrollo de la API del backend

### 📋 Plan
- Generar los endpoints CRUD a partir del esquema definido en task1
- Pasos: leer el esquema → generar endpoints → escribir pruebas → verificar

### ⚙️ Registro de ejecución
- [10:23] Lectura de task1-output.md ✅
- [10:25] Ejecución de pruebas: 3 fallos
- [10:26] Corrección de bug: desajuste de tipo de campo (int → string)
- [10:27] Todas las pruebas pasan ✅

### ✅ Resumen de resultados
- Salida: backend/main.py, backend/test_api.py
- Entregado a la siguiente tarea: API_BASE_URL=http://localhost:8000
```

---

## 13. Gestión del contexto: actúa antes de que se llene

### Señales de que conviene reiniciar

No esperes a que el contexto se desborde para actuar; estas señales indican que es momento de reiniciar:

- Claude empieza a repetir pasos que ya hizo o se contradice con respuestas anteriores
- Notas que está ignorando reglas definidas en `CLAUDE.md`
- `/context` muestra un uso superior al **60–70 %** (no esperes a llegar al 90 %+)
- Acabas de terminar un módulo funcional completo y vas a empezar uno nuevo

### Tres estrategias de reinicio

**`/compact` (evitar en la medida de lo posible)**
Comprime automáticamente el contexto en un proceso opaco donde se pueden perder detalles críticos.

**`/clear` + realinear cambios (reinicio rápido)**
Tras limpiar el contexto, pide a Claude que lea los archivos afectados según `git status` / `git diff` (también puedes configurar un Skill personalizado `/catchup` para dispararlo de una sola vez) para recuperar el contexto rápidamente.
Ideal para tareas relativamente sencillas con cambios concentrados en pocos archivos.

**Reiniciar tras documentar (tareas complejas)**
Haz que Claude guarde el plan y el avance actual en un archivo `.md`, ejecuta `/clear` y deja que la nueva sesión retome el trabajo leyendo ese documento.
Esa es precisamente la razón detrás de diseñar `TASKS.md` + `state/`:
`manifest.json` actúa como un «archivo de progreso» ligero; a la nueva sesión le basta leer `CLAUDE.md` + `TASKS.md` + `manifest.json` para reconstruir el panorama completo.

---

## 14. Estructura completa del proyecto

```text
<raíz-del-proyecto>/
├── CLAUDE.md                        # ≤200 líneas: reglas clave + índice a documentación detallada
├── TASKS.md                         # Lista de tareas actual
│
├── .mcp.json                        # Configuración MCP a nivel de proyecto
├── .claude/
│   ├── settings.json                # Configuración de Hooks y permisos
│   ├── hooks/
│   │   └── block-dangerous.sh       # Bloqueo de comandos peligrosos (determinista)
│   ├── skills/
│   │   ├── new-post/SKILL.md        # Redactar artículo (disparo manual)
│   │   ├── publish/SKILL.md         # Publicar (disparo manual, prohibido automático)
│   │   └── front-matter-check/      # Validación de Front Matter (disparo automático)
│   │       SKILL.md
│   └── docs/                        # Documentación detallada con divulgación progresiva
│       ├── writing-style.md         # Guía de estilo (referenciada por CLAUDE.md al redactar)
│       └── hexo-conventions.md      # Convenciones de Hexo (referenciada al editar configuración)
│
├── state/                           # Estado de tareas (estructura de dos capas)
│   └── session-xxx/
│       ├── manifest.json
│       └── task1-output.md
│
└── logs/                            # Registros de ejecución (organizados por sesión)
    ├── sessions/
    └── standalone/
```

---

## 15. Implementación por fases: no lo construyas todo de golpe

**Fase 1: configura hoy mismo (imprescindible desde el inicio)**
- `CLAUDE.md` (condensado en menos de 200 líneas)
- `.claude/settings.json` + Hook `block-dangerous.sh`
- `TASKS.md` (creando tareas bajo demanda)

**Fase 2: tras un tiempo de uso (crea solo cuando detectes repetición)**
- Skills (observa qué corriges repetidamente a Claude y destílalo después)
- Documentación detallada en `.claude/docs/`
- Hook de pruebas obligatorias antes del commit

**Fase 3: cuando el proyecto crezca en complejidad (añade solo si realmente hace falta)**
- Subagents (cuando necesites ejecutar tareas en paralelo)
- MCP (cuando necesites conectar servicios externos)
- Plugins (cuando necesites reutilizar configuraciones entre proyectos)

---

## 16. Mi SOP personal

**Cada vez que inicio una tarea nueva:**

1. Reviso si `CLAUDE.md` necesita alguna actualización
2. Escribo la tarea en `TASKS.md` (objetivo + restricciones + criterios de aceptación + estrategia de retroceso)
3. Lanzo `claude` y le digo: «Lee `TASKS.md` y comienza por la primera tarea pendiente»
4. Valido los resultados en cada hito y confirmo antes de continuar
5. Al terminar la tarea, reviso los registros (logs) y añado a `CLAUDE.md` los errores que haya cometido Claude

**Cada vez que Claude comete un error:**

1. Error puntual → lo corrijo directamente
2. Error repetido → lo agrego a la sección «Errores frecuentes de Claude» en `CLAUDE.md` (prohibición + alternativa)
3. Problema de flujo en un tipo de tarea recurrente → lo destilo en un Skill

---

## 17. Errores frecuentes

| Error frecuente | Enfoque correcto |
|------|---------|
| Escribir el script por tu cuenta y pedirle a Claude Code que solo lo ejecute | Describe únicamente los requisitos y deja que él decida cómo implementarlo |
| Pensar que cuanto más largo sea `CLAUDE.md`, mejor | Mantenerlo en ≤200 líneas y usar `docs/` para divulgación progresiva de los detalles |
| Diseñar todos los Skills desde el primer día | Úsalo primero y extrae Skills solo cuando detectes repetición |
| Poner las reglas de seguridad en `CLAUDE.md` | Aplícalas de forma obligatoria con Hooks sin depender de la memoria de Claude |
| Desentenderse por completo y dejarlo ejecutarse de principio a fin sin supervisión | Define hitos y valida los puntos clave |
| Empezar desde cero cuando ocurre un error | Aprovecha `state/` y los registros (logs) para reanudar desde el punto de fallo |
| Crear un Subagent dedicado para cada tipo de tarea | Usa Skills + la herramienta integrada `Task` y deja que el agente principal decida cómo delegar |
| Actuar solo cuando el contexto ya está lleno | Haz `/clear` de forma proactiva al ver las señales y guarda el progreso en `manifest.json` |
| Redactar reglas solo como «no hagas X» | Incluye siempre una alternativa; de lo contrario, Claude se bloqueará cuando necesite hacer X |

---

*Este artículo se actualiza de forma continua con nuevos hallazgos de mi uso diario.*
*Última actualización: 2027-01-02*

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Siguiente: [Lectura a fondo de la documentación oficial: Descripción general de Claude Code](/es/2026/03/29/ai-tools/official-docs/claude-overview/)
