---
title: "Lectura a fondo de la documentación oficial: Flujos de trabajo comunes"
date: 2026-03-25 10:00:00
updated: 2026-04-09 01:30:00
tags:
  - Claude Code
  - Flujo de Trabajo e Introducción
categories: [Herramientas de IA]
series: claude-code
series_index: 7
description: "Lectura a fondo de la documentación oficial «Flujos de trabajo comunes» de Claude Code: guía práctica para 12 escenarios de desarrollo cotidiano, incluyendo comprensión de nuevos repositorios, Plan Mode, Thinking Mode, desarrollo paralelo con Git Worktrees y comandos slash personalizados."
cover: /img/covers/claude-workflow.webp
source_url: https://code.claude.com/docs/es/common-workflows
---

> 💬 hippo: Este artículo forma parte de la serie *Lectura a fondo de la documentación oficial de Claude Code*. *Common Workflows* es la página de la documentación que más consulto: cada vez que me pregunto «¿cómo le pido a Claude que haga esto?», la respuesta casi siempre está aquí.

---

## 1. Qué es esta guía

*Common Workflows* (flujos de trabajo comunes) es la guía oficial de uso diario de Claude Code elaborada por Anthropic, y abarca 16 escenarios de desarrollo que van desde «acabo de incorporarme a un proyecto desconocido» hasta «integrar Claude en un pipeline de CI».

En pocas palabras, este documento resuelve un problema central: **cómo sacarle el máximo rendimiento a Claude Code en el desarrollo real**. No se limita a consejos genéricos del tipo «hazle preguntas», sino que ofrece prompts concretos y pasos prácticos para cada escenario.

De los 16 escenarios, este artículo selecciona los 5 que más merecen un análisis en profundidad y resume el resto en una tabla de referencia rápida.

<!-- more -->

---

## 2. Lectura a fondo de la guía oficial

### 2.1 Comprender una nueva base de código

Al incorporarte a un proyecto nuevo, la forma más rápida de ponerte al día es pedirle a Claude que te «dibuje un mapa». La estrategia de preguntas recomendada por la documentación oficial va **de lo general a lo específico**: primero preguntas por la arquitectura global y después bajas a los módulos concretos.

```bash
# Paso 1: visión general global
claude
> give me an overview of this codebase
> explain the main architecture patterns used here

# Paso 2: localizar el código de una funcionalidad específica
> find the files that handle user authentication
> how do these authentication files work together?
> trace the login process from front-end to database
```

La documentación oficial también recomienda pedirle a Claude que genere un glosario de términos del proyecto, algo especialmente útil en dominios de negocio poco familiares (como finanzas o salud).

### 2.2 Plan Mode: pensar antes de actuar

Plan Mode (modo de planificación) coloca a Claude en modo de solo lectura para que analice primero el código y proponga un plan antes de escribir cambios. La documentación oficial identifica tres escenarios ideales:

- **Implementación en múltiples pasos**: funcionalidades que requieren modificar muchos archivos
- **Exploración de código**: cuando quieres entender a fondo el código antes de tocarlo
- **Desarrollo interactivo**: cuando necesitas iterar sobre el enfoque y discutir alternativas con Claude

**Hay tres formas de activarlo:**

```bash
# Opción 1: especificar directamente al iniciar
claude --permission-mode plan

# Opción 2: modo headless (ideal para scripts)
claude --permission-mode plan -p "Analyze the auth system and suggest improvements"

# Opción 3: pulsar Shift+Tab dos veces durante la sesión
# Normal Mode → Auto-Accept Mode → Plan Mode
```

**Configurarlo como modo predeterminado:**

```json
// .claude/settings.json
{
  "permissions": {
    "defaultMode": "plan"
  }
}
```

En Plan Mode, Claude utiliza `AskUserQuestion` para hacerte preguntas proactivas y confirmar los requisitos antes de redactar la propuesta. Este enfoque resulta mucho más fiable que pedirle directamente «escribe un plan», porque primero se asegura de entender tu intención real.

**Asignación automática de nombre al aceptar el plan**: cuando aceptas un plan, Claude nombra automáticamente la sesión en función de su contenido; el nombre aparece en la barra de entrada y en el selector de sesiones. Si ya asignaste un nombre con `--name` o `/rename`, aceptar el plan no lo sobrescribirá.

### 2.3 Thinking Mode: razonamiento profundo con Claude

El pensamiento extendido está activado de forma predeterminada: Claude realiza razonamiento interno antes de responder. Pulsa `Ctrl+O` para activar el modo detallado y ver el proceso de razonamiento en texto gris.

**Resumen de opciones de configuración clave:**

| Ámbito | Método de configuración | Descripción |
|---|---|---|
| Nivel de esfuerzo | Comando `/effort`, menú `/model` o variable de entorno `CLAUDE_CODE_EFFORT_LEVEL` | Controla la profundidad de razonamiento en Opus 4.6 / Sonnet 4.6 |
| Palabra clave `ultrathink` | Incluir esta palabra en cualquier parte del prompt | Establece el nivel máximo de esfuerzo para ese turno; ideal para tareas profundas puntuales |
| Atajo de activación | `Option+T` (macOS) / `Alt+T` (Linux) | Activa o desactiva el pensamiento en la sesión actual |
| Valor predeterminado global | Menú `/config` | Se guarda en `alwaysThinkingEnabled` dentro de `~/.claude/settings.json` |
| Límite de presupuesto de tokens | Variable de entorno `MAX_THINKING_TOKENS` | Limita los tokens de razonamiento; con `0` se desactiva por completo |

Opus 4.6 y Sonnet 4.6 admiten **razonamiento adaptativo**: el modelo asigna tokens de pensamiento de forma dinámica según tu nivel de esfuerzo, sin necesidad de definir un tope manual. En estos dos modelos, `MAX_THINKING_TOKENS` solo tiene efecto si se establece en `0` (desactivado por completo) o si se define `CLAUDE_CODE_DISABLE_ADAPTIVE_THINKING=1` (vuelve a un presupuesto fijo).

Los **modelos anteriores** utilizan un presupuesto fijo de tokens tomado de la cuota de salida, con límites distintos según el modelo. Puedes restringirlo mediante `MAX_THINKING_TOKENS` o desactivarlo por completo desde `/config` y con el atajo de teclado.

```bash
# Ejemplo de uso de ultrathink: basta con incluir esta palabra en cualquier parte del prompt
> ultrathink analyze the security implications of this authentication refactor
```

### 2.4 Git Worktrees: desarrollo en paralelo sin interferencias

Los Worktrees (árboles de trabajo) permiten extraer distintas ramas de un mismo repositorio en directorios separados; así, cada sesión de Claude trabaja en su propio espacio de archivos sin conflictos entre cambios.

```bash
# Crear automáticamente con el flag --worktree / -w (recomendado)
claude --worktree feature-auth    # Crea .claude/worktrees/feature-auth/
claude -w bugfix-123              # -w es la forma corta de --worktree
claude --worktree                 # Omitir el nombre genera uno aleatorio automáticamente

# Creación manual (cuando se requiere mayor control)
git worktree add ../project-feature-a -b feature-a
git worktree add ../project-bugfix bugfix-123
cd ../project-feature-a && claude
```

**Sobre la rama base**: el worktree se crea a partir de la rama remota predeterminada a la que apunta `origin/HEAD`. `origin/HEAD` es una referencia almacenada en tu `.git` local al clonar el repositorio; si la rama predeterminada remota cambia más adelante, la copia local seguirá apuntando a la anterior. Para sincronizarla:

```bash
git remote set-head origin -a    # Sincronizar automáticamente la rama predeterminada remota
```

**Mecanismo de limpieza de worktrees:**

| Situación | Comportamiento de Claude |
|---|---|
| Sin cambios | El worktree y su rama se eliminan automáticamente |
| Con cambios o commits | Te pregunta si deseas conservarlo o eliminarlo |
| Worktree huérfano de Subagent (tras un fallo o interrupción) | Se limpia automáticamente al iniciar: se eliminan los que superen `cleanupPeriodDays` sin modificaciones en archivos rastreados ni commits sin enviar |

Los worktrees creados con `--worktree` no se limpian de forma automática. Si necesitas eliminarlos manualmente fuera de una sesión de Claude, utiliza `git worktree list` y `git worktree remove`.

**Los Subagent también admiten aislamiento con Worktrees**: indica a Claude «use worktrees for your agents», o añade `isolation: worktree` en el frontmatter de un Subagent personalizado. Cada Subagent recibe un worktree independiente que se limpia automáticamente al terminar si no hubo cambios.

También se admiten sistemas de control de versiones distintos de Git (SVN, Perforce, Mercurial) mediante lógica personalizada en los Hooks `WorktreeCreate` y `WorktreeRemove`. Al configurarlos, estos Hooks reemplazan el comportamiento predeterminado de Git y `.worktreeinclude` deja de procesarse.

Si necesitas coordinación automática entre sesiones en paralelo (tareas y mensajes compartidos), consulta la documentación oficial de Agent Teams.

#### Copiar automáticamente archivos ignorados por Git al Worktree

Un worktree es un checkout limpio que no incluye archivos sin seguimiento como `.env`. Crea un archivo `.worktreeinclude` en el directorio raíz del proyecto usando sintaxis `.gitignore` para indicar qué archivos copiar:

```text
# .worktreeinclude
.env
.env.local
config/secrets.json
```

Solo se copiarán los archivos que **estén ignorados por `.gitignore` y además coincidan con los patrones de `.worktreeinclude`**. Esto aplica a `--worktree`, a worktrees de Subagent y a sesiones paralelas en la aplicación de escritorio.

> **Nota**: Si configuras el Hook `WorktreeCreate`, este reemplaza el comportamiento predeterminado y `.worktreeinclude` deja de aplicarse; deberás gestionar la copia de archivos dentro del propio script del Hook.

### 2.5 Usar Claude como una herramienta Unix

Claude Code admite tuberías (pipes), lo que permite integrarlo directamente en scripts y pipelines de CI.

```json
// package.json - usado como linter
{
  "scripts": {
    "lint:claude": "claude -p 'you are a linter. please look at the changes vs. main and report any issues related to typos. report the filename and line number on one line, and a description of the issue on the second line. do not return any other text.'"
  }
}
```

```bash
# Operación con pipes
cat build-error.txt | claude -p 'concisely explain the root cause' > output.txt
cat data.txt | claude -p 'summarize' --output-format text > summary.txt
```

### 2.6 Referencia rápida de otros flujos de trabajo

La documentación oficial incluye además los siguientes escenarios, resumidos en una tabla rápida:

### 2.7 Tareas programadas

La documentación oficial incorporó una sección de tareas programadas (*Scheduled Tasks*) con cuatro formas de ejecutar tareas repetitivas con Claude de manera automática:

| Método | Entorno de ejecución | Caso de uso ideal |
|---|---|---|
| Tareas programadas en la nube | Infraestructura gestionada por Anthropic | Tareas que deben ejecutarse incluso con el equipo apagado; se configuran en claude.ai/code |
| Tareas programadas de escritorio | Equipo local, mediante la aplicación de escritorio | Tareas que necesitan acceso a archivos locales, herramientas o cambios sin commit |
| GitHub Actions | Pipeline de CI | Vinculadas a eventos del repositorio o programación cron |
| `/loop` | Sesión CLI actual | Sondeo rápido dentro de la sesión; se cancela al salir |

Criterio de selección: elige la nube si necesitas persistencia, escritorio si requieres archivos locales, GitHub Actions para integración con el repositorio y `/loop` para usos temporales.

> 💬 hippo: Escribí un artículo dedicado al uso detallado de las tareas programadas; consúltalo en [Lectura a fondo de la documentación oficial: Tareas programadas](/es/2026/03/27/ai-tools/official-docs/scheduled-tasks/).



| Flujo de trabajo | Uso principal | Resumen en una frase |
|---|---|---|
| Corregir bugs | Entrega a Claude el mensaje de error y los pasos para reproducirlo | Cuanto más concreta la descripción, más rápida la corrección |
| Refactorizar código | Especifica el patrón objetivo y el alcance | Claude se adapta al estilo existente del proyecto |
| Escribir pruebas | Define el comportamiento a verificar y pídele cubrir casos límite | Detecta y sigue automáticamente el framework de pruebas del proyecto |
| Crear PRs | Di directamente «create a pr» o usa `gh pr create` | La sesión queda vinculada automáticamente al PR |
| Mantener documentación | Indica el alcance de la documentación a actualizar | Admite comentarios de código y documentación externa |
| Trabajar con imágenes | Pega directamente capturas de pantalla para que Claude las analice | Ideal para depuración de interfaces (UI) |
| Referenciar archivos | Usa `@ruta-del-archivo` para incluirlos al instante | Evita esperar a que Claude los busque por su cuenta |
| Reanudar conversaciones | `--continue` / `--resume` / `--from-pr <número>` | `/resume` incluye búsqueda, atajos de teclado y filtrado por rama |
| Notificaciones de escritorio | Avisos del sistema al finalizar tareas largas | Se implementa mediante el Hook `Notification` |
| Preguntar por capacidades de Claude | Pregunta directamente «can Claude Code create PRs?» | Documentación integrada para consultar al momento |
| Tareas programadas | Cuatro modalidades: nube / escritorio / GitHub Actions / `/loop` | Elige según el caso: la nube funciona sin tu equipo encendido; local accede a tus archivos |

---

## 3. Experiencia práctica de hippo

> 💬 hippo: A continuación comparto los problemas reales y aprendizajes que he acumulado usando estos flujos en el día a día.

### 3.1 Plan Mode evita retrabajo por un enfoque equivocado

Antes, cuando tenía un requisito complejo, dejaba que Claude empezara a editar de inmediato; al cabo de 8 archivos modificados descubría que el enfoque no era el correcto y tenía que revertir todo.

**Mi regla actual**: para cualquier cambio que toque más de 3 archivos, siempre empiezo en Plan Mode.

```bash
claude --permission-mode plan
> I need to add a dark mode toggle. Analyze the current theming system and create a plan.
> What about the third-party chart library components?
```

Discuto y afino el enfoque dentro de Plan Mode y solo salgo a implementar cuando todo está claro.

### 3.2 Worktrees para interrupciones urgentes

¿Te llega un bug crítico mientras desarrollas una funcionalidad nueva? Antes tocaba hacer `git stash` → cambiar de rama → corregir → volver → `stash pop`, con conflictos frecuentes.

**Ahora**:

```bash
# Abrir otra terminal con aislamiento total
claude --worktree hotfix-123
> fix the login timeout issue described in ticket #123
```

Ambas instancias de Claude se ejecutan en paralelo con total aislamiento, sin pisarse entre sí.

### 3.3 `ultrathink` para decisiones de arquitectura

Ante decisiones con múltiples compromisos —como dividir un monolito en microservicios o elegir una base de datos—, añado `ultrathink` al prompt:

```bash
> ultrathink Ayúdame a analizar cómo separar el sistema de usuarios del monolito a un servicio independiente, considerando consistencia de datos, costo de migración y complejidad operativa
```

Claude razona con el nivel máximo de esfuerzo y ofrece un análisis mucho más completo. Por ejemplo, al elegir un sistema de caché, comparó Redis Cluster y Memcached en cuatro dimensiones (rendimiento de lectura/escritura, eficiencia de memoria, alta disponibilidad y costo operativo), mucho más rápido que investigar cada fuente por separado.

### 3.4 Comandos slash para estandarizar flujos del equipo

Creé dos comandos compartidos en el repositorio para todo el equipo:

```bash
# .claude/commands/review.md
Review my staged changes:
1. Check for potential bugs
2. Verify error handling
3. Suggest improvements with specific code examples

# .claude/commands/test.md
Write tests for: $ARGUMENTS
Match the existing test patterns in this project.
Focus on edge cases and error conditions.
```

Al clonar el repositorio, cualquier miembro del equipo puede ejecutar `/review` y `/test auth.js` directamente, sin tener que reescribir los mismos prompts una y otra vez.

### 3.5 Integrar tuberías (pipes) en CI

Añadir un paso automático de revisión de código en GitHub Actions:

```yaml
# .github/workflows/review.yml
- name: Claude Code Review
  run: |
    git diff origin/main...HEAD | claude -p '
      Review this diff for security, logic errors, and missing error handling.
      Output a brief summary with file:line references.
    ' --output-format text >> $GITHUB_STEP_SUMMARY
```

Cada PR genera automáticamente un resumen de revisión.

---

## 4. Preguntas frecuentes

**P: ¿Cuál es la diferencia entre Plan Mode, Normal Mode y Auto-Accept Mode?**

R: Los tres modos aumentan los permisos de forma progresiva:

| Modo | Lectura de archivos | Modificación de archivos | Escenario recomendado |
|---|---|---|---|
| Plan Mode | Permitida | No permitida | Analizar código y diseñar planes |
| Normal Mode | Permitida | Requiere confirmación | Desarrollo diario |
| Auto-Accept Mode | Permitida | Ejecución automática | Operaciones en lote, integración en CI |

Usa `Shift+Tab` para alternar cíclicamente entre los tres modos.

**P: ¿Es necesario reinstalar dependencias después de crear un Worktree?**

R: Sí. Un worktree es un directorio independiente y no comparte carpetas como `node_modules`, por lo que debes ejecutar `npm install` de nuevo.

**P: ¿Qué diferencia hay entre `ultrathink` y el pensamiento normal?**

R: `ultrathink` es una palabra clave: al incluirla en el prompt se establece el nivel máximo de esfuerzo para ese turno, y Opus 4.6 / Sonnet 4.6 asignan más tokens de razonamiento. El pensamiento normal usa el nivel predeterminado.

**P: ¿En qué se diferencian `--continue`, `--resume` y `--from-pr`?**

R: Cada opción de reanudación cumple un propósito distinto:

| Comando | Comportamiento |
|---|---|
| `--continue` | Reanuda directamente la conversación más reciente |
| `--resume` | Abre un selector interactivo con búsqueda (`/`), vista previa (`P`), renombrado (`R`) y filtrado por rama (`B`) |
| `--from-pr <número>` | Reanuda la sesión vinculada a un PR específico |

Las sesiones se almacenan por directorio de proyecto. El selector `/resume` muestra las sesiones interactivas del mismo repositorio Git (incluidos sus worktrees). Las sesiones creadas con `claude -p` o mediante el SDK no aparecen en el selector, pero pueden reanudarse explícitamente con `claude --resume <session-id>`.

**Consejo**: cuando trabajes con varias tareas en paralelo, asigna nombres descriptivos a tus sesiones (con `--name` o `/rename`) para encontrarlas fácilmente después.

**P: ¿Existe un límite de longitud para la entrada en modo pipe?**

R: Por lo general es más que suficiente. Para entradas muy extensas, conviene indicar las rutas de los archivos en el prompt y dejar que Claude los lea por sí mismo, en lugar de pasar todo el contenido por la tubería.

---

## 5. Resumen

*Common Workflows* es una de las páginas más consultadas de la documentación de Claude Code. Sus 17 flujos de trabajo cubren la gran mayoría de los escenarios del desarrollo diario, y estos cinco son los que más conviene dominar primero:

1. **Plan Mode**: planifica antes de abordar cambios complejos para evitar retrabajo masivo por errores de enfoque
2. **Thinking Mode + `ultrathink`**: activa el razonamiento profundo de Claude en decisiones de arquitectura y bugs complejos
3. **Git Worktrees**: desarrollo paralelo sin conflictos, con creación y limpieza automáticas
4. **Integración con pipes de Unix**: incorpora Claude en scripts de CI para automatizar revisiones de código
5. **Tareas programadas**: cuatro opciones según tu necesidad, desde ejecución en la nube hasta sondeo dentro de la sesión

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Mejores prácticas de Claude Code](/es/2026/03/24/ai-tools/official-docs/best-practices/)
- Siguiente: [Lectura a fondo de la documentación oficial: Cómo Claude recuerda tu proyecto](/es/2026/03/22/ai-tools/official-docs/memory/)

---

*Artículo basado en la lectura a fondo de [Common Workflows - Claude Code Docs](https://code.claude.com/docs/es/common-workflows)*

*Última actualización: 2026-04-09*
