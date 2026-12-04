---
title: "Lectura a fondo de la documentación oficial: Mejores prácticas de Claude Code"
date: 2026-03-24 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - Flujo de Trabajo e Introducción
categories: [Herramientas de IA]
series: claude-code
series_index: 6
description: "Lectura a fondo de la documentación oficial sobre mejores prácticas de Claude Code, estructurada en torno a la gestión de la Context Window. Cubre el desarrollo guiado por verificación, la configuración del entorno (CLAUDE.md, Skills, Hooks, MCP y Plugins), la gestión de sesiones, el modo no interactivo y las sesiones en paralelo, así como experiencia práctica para evitar los patrones de fallo más comunes."
cover: /img/covers/claude-workflow.webp
source_url: https://code.claude.com/docs/es/best-practices
---

> hippo: Este artículo forma parte de la serie *Lectura a fondo de la documentación oficial de Claude Code*. Las mejores prácticas no son una lectura obligatoria para memorizar de principio a fin, sino un manual de consulta rápida: léelo completo una vez y vuelve a consultarlo cuando surja un problema.

---

## 1. La restricción central de las mejores prácticas

Claude Code es un **entorno de programación agéntico** (*Agentic Coding Environment*). A diferencia de un chatbot convencional, puede leer archivos, ejecutar comandos y modificar código para **resolver problemas de forma autónoma**, tanto mientras lo supervisas como cuando te ausentas. Esto cambia tu rol: pasas de «escribir código» a «describir lo que necesitas y dejar que Claude lo ejecute».

Sin embargo, existe una restricción que atraviesa absolutamente todas las mejores prácticas:

**La Context Window (ventana de contexto) es el recurso más importante. La conversación, las lecturas de archivos y las salidas de comandos consumen tokens; cuando se llena, el rendimiento disminuye.**

La Context Window almacena todo el historial de tu conversación: cada mensaje, cada archivo que Claude ha leído y cada salida de comando. Una sola exploración del repositorio puede consumir decenas de miles de tokens. Cuando está cerca de llenarse, Claude empieza a «olvidar» instrucciones anteriores y a cometer más errores. Prácticamente todas las mejores prácticas se resumen en una sola idea: **aprovechar al máximo la Context Window.**

<!-- more -->

---

## 2. Permite que Claude se autoverifique + explora antes de programar

### 2.1 Desarrollo guiado por verificación

Cuando Claude puede **verificar su propio trabajo** (ejecutar pruebas, comparar capturas de pantalla o pasar un linter), su desempeño mejora de forma notable. De lo contrario, tú te conviertes en el único bucle de retroalimentación y tendrás que señalar manualmente cada error.

| Estrategia | Antes | Después |
|------------|-------|---------|
| **Definir criterios de verificación** | «Implementa una función para validar correos electrónicos» | «Escribe la función `validateEmail`. Pruebas: `test@example.com` devuelve `true`, `invalid` devuelve `false`. Tras implementarla, ejecuta las pruebas» |
| **Verificación visual de UI** | «Haz que el panel se vea mejor» | «[Adjuntar captura del diseño] Implementa este diseño. Al terminar, toma una captura para compararla, lista las diferencias y corrígelas» |
| **Resolver la causa raíz** | «La compilación falló» | «La compilación falló con este error: [pegar traza de error]. Corrígelo y verifica que compile correctamente; resuelve la causa raíz en lugar de simplemente suprimir el error» |

**Selección del método de verificación:**

| Método de verificación | Escenario adecuado | Ejemplos |
|------------------------|--------------------|----------|
| Suite de pruebas | Desarrollo de funcionalidades, corrección de bugs | `npm test`, `pytest` |
| Linter | Estilo y estándares de código | `eslint`, `prettier --check` |
| Verificación de tipos | Lenguajes tipados | `tsc --noEmit` |
| Comparación de capturas | Desarrollo de UI | Comparación automática de capturas con el diseño |
| Comandos de Shell | Verificación general | `grep`, `diff`, `curl` |

### 2.2 Flujo de trabajo en cuatro fases

Pedirle a Claude que empiece a escribir código de inmediato suele producir código que «resuelve el problema equivocado». La documentación oficial recomienda un flujo de cuatro fases:

| Fase | Acción | Descripción |
|------|--------|-------------|
| 1. Explorar | Claude conoce primero la base de código | Lee los archivos relevantes y entiende los patrones existentes |
| 2. Planificar | Diseña el plan de implementación | Usa Plan Mode (`Shift+Tab`) para separar la planificación de la ejecución |
| 3. Ejecutar | Programa siguiendo el plan | Materializa la implementación |
| 4. Verificar | Ejecuta pruebas para validar | Asegura que los cambios sean correctos |

> hippo: El truco que más uso es «explícame el plan primero»: le pido que me diga cómo piensa hacerlo y solo empieza a editar cuando lo confirmo. Eso evita muchísimo retrabajo.

---

## 3. Técnicas de prompting y provisión de contexto

Claude puede inferir tu intención, pero no lee la mente. Referenciar archivos concretos, indicar restricciones y señalar patrones existentes marca una diferencia enorme en los resultados.

### 3.1 Tabla comparativa de mejora de prompts

| Estrategia | Antes | Después |
|------------|-------|---------|
| **Acotar el alcance** | «Agrega pruebas para foo.py» | «Escribe pruebas para `foo.py` que cubran el caso límite de usuario con sesión cerrada, sin usar mocks» |
| **Apuntar a la fuente** | «¿Por qué esta API es tan rara?» | «Revisa el historial de Git de `ExecutionFactory` y resume cómo evolucionó su API» |
| **Seguir patrones existentes** | «Agrega un widget de calendario» | «Revisa cómo está implementado `HotDogWidget.php` en la página principal y sigue ese mismo patrón para crear el widget de calendario» |
| **Describir los síntomas** | «Corrige el error de inicio de sesión» | «El inicio de sesión falla tras expirar la sesión. Revisa la lógica de renovación de tokens en `src/auth/`; escribe primero una prueba que falle y luego corrígelo» |

### 3.2 Formas de proporcionar contexto enriquecido

| Método | Descripción | Ejemplo |
|--------|-------------|---------|
| Referenciar archivos con `@` | Indica a Claude que lea un archivo específico | `@src/auth/login.py` |
| Pegar imágenes | Pega directamente diseños o capturas de pantalla | Copiar o arrastrar y soltar en la terminal |
| Proporcionar URLs | Documentación y referencias de API | Autorizar dominios con `/permissions` |
| Enviar datos por tubería (pipe) | Pasar el contenido de un archivo directamente | `cat error.log \| claude` |
| Dejar que Claude obtenga los datos | Leer mediante Bash o herramientas MCP | «Usa Bash para obtener xxx» |

**El valor de los prompts abiertos:** Cuando quieres ver cómo interpreta Claude un problema, preguntas abiertas como «¿qué mejorarías de este archivo?» pueden ayudarte a descubrir puntos que no habías considerado.

---

## 4. Configura tu entorno

Ciertos ajustes hacen que Claude Code sea más eficiente en **todas tus sesiones**. Es el apartado con mayor retorno de inversión.

### 4.1 CLAUDE.md: contenedor de contexto persistente

`CLAUDE.md` se carga automáticamente en cada conversación y es la herramienta principal para explicarle a Claude cómo funciona tu proyecto. Principio clave: **incluye únicamente información que Claude no pueda inferir por sí mismo.**

```markdown
# Code style
- Use ES modules (import/export) syntax, not CommonJS (require)
- Destructure imports when possible (eg. import { foo } from 'bar')

# Workflow
- Be sure to typecheck when you're done making a series of code changes
- Prefer running single tests, and not the whole test suite, for performance
```

**Qué incluir vs. qué no incluir:**

| Qué incluir | Qué no incluir |
|-------------|----------------|
| Comandos de Bash que Claude no podría adivinar | Cosas evidentes al leer el código |
| Reglas de estilo que difieran de los valores predeterminados | Convenciones estándar del lenguaje |
| Instrucciones de pruebas y el ejecutor de pruebas preferido | Documentación extensa de API (mejor enlazarla) |
| Convenciones del repositorio (nombres de ramas, reglas de PR) | Información que cambia con frecuencia |
| Particularidades del entorno de desarrollo (variables de entorno obligatorias) | Descripciones archivo por archivo de todo el repositorio |

> hippo: Por cada línea de `CLAUDE.md`, pregúntate: «si la borro, ¿Claude cometerá un error?». Si la respuesta es no, bórrala. Un `CLAUDE.md` inflado hace que Claude ignore las instrucciones realmente importantes. En una ocasión metí una página entera con la descripción del proyecto y el resultado fue que Claude hacía aún menos caso.

**Ubicaciones e importación de archivos:**

| Ubicación | Alcance |
|-----------|---------|
| `~/.claude/CLAUDE.md` | Nivel de usuario, se aplica a todas las sesiones |
| `./CLAUDE.md` | Nivel de proyecto, se sube a Git para compartirlo con el equipo |
| Directorio padre / subdirectorios | Soporte para monorepos; los subdirectorios se cargan bajo demanda |

Usa la sintaxis `@path/to/import` para referenciar otros archivos:

```markdown
See @README.md for project overview and @package.json for available npm commands.
- Git workflow: @docs/git-instructions.md
- Personal overrides: @~/.claude/my-project-instructions.md
```

### 4.2 Skills: módulos de conocimiento bajo demanda

Los `Skills` complementan a `CLAUDE.md`: mientras `CLAUDE.md` se carga siempre, los `Skills` se cargan **bajo demanda** para no inflar el contexto. Son ideales para conocimiento de dominio que solo se necesita ocasionalmente o para flujos de trabajo reutilizables.

```markdown
# .claude/skills/fix-issue/SKILL.md
---
name: fix-issue
description: Fix a GitHub issue
disable-model-invocation: true
---
Analyze and fix the GitHub issue: $ARGUMENTS.
1. Use `gh issue view` to get the issue details
2. Understand the problem described in the issue
3. Search the codebase for relevant files
4. Implement the necessary changes
5. Write and run tests to verify the fix
6. Create a descriptive commit message
7. Push and create a PR
```

| Campo del Front Matter de Skill | Descripción |
|---------------------------------|-------------|
| `name` | Nombre del Skill |
| `description` | Descripción que Claude utiliza para decidir cuándo invocarlo |
| `disable-model-invocation` | Establecido en `true` para evitar que el modelo lo invoque automáticamente |

### 4.3 Subagents: investigadores con contexto aislado

Los `Subagents` se ejecutan en una **Context Window independiente**, lo que los hace ideales para investigaciones extensas de código sin contaminar la conversación principal. Son una de las herramientas más potentes para gestionar el contexto.

```markdown
# .claude/agents/security-reviewer.md
---
name: security-reviewer
description: Reviews code for security vulnerabilities
tools: Read, Grep, Glob, Bash
model: opus
---
You are a senior security engineer. Review code for:
- Injection vulnerabilities (SQL, XSS, command injection)
- Authentication and authorization flaws
- Secrets or credentials in code
- Insecure data handling
Provide specific line references and suggested fixes.
```

| Campo del Front Matter de Subagent | Descripción |
|------------------------------------|-------------|
| `name` | Nombre del agente |
| `description` | Describe cuándo utilizarlo |
| `tools` | Lista de herramientas disponibles |
| `model` | Modelo específico a usar (por ejemplo, `opus`) |

### 4.4 Hooks, servidores MCP, Plugins y permisos

Los **Hooks** te permiten ejecutar scripts automáticamente ante eventos específicos, como tomar una captura de verificación cada vez que se modifica un archivo. Se configuran editando `.claude/settings.json` y puedes revisar los que tienes activos con `/hooks`.

Los **servidores MCP** (`Model Context Protocol`, el protocolo estándar que conecta la IA con herramientas externas) permiten que Claude invoque APIs de terceros, bases de datos y otros recursos externos.

Los **Plugins** ofrecen extensiones de capacidades preempaquetadas y listas para usar.

**Tres modos de permisos:**

| Modo | Descripción | Escenario adecuado |
|------|-------------|--------------------|
| Auto mode | Un clasificador revisa los comandos y solo bloquea los de riesgo | Cuando confías en la dirección de la tarea y quieres reducir confirmaciones |
| Lista blanca de permisos | Autoriza herramientas o comandos específicos | `npm run lint`, `git commit` |
| Sandbox | Aislamiento a nivel de sistema operativo | Entornos de alto riesgo |

**Inicialización rápida:** Ejecutar `/init` hace que Claude analice automáticamente el proyecto y genere un primer borrador de `CLAUDE.md`; es el mejor punto de partida para un proyecto nuevo.

### 4.5 Herramientas CLI

Las herramientas CLI son la forma más eficiente en consumo de contexto para interactuar con servicios externos:

```bash
# Integración con GitHub
brew install gh  # Claude sabe usar gh para crear issues, PRs y leer comentarios

# También puedes pedirle a Claude que aprenda herramientas desconocidas por sí mismo
# "Use 'foo-cli-tool --help' to learn about it, then use it to solve A, B, C."
```

---

## 5. Gestión de sesiones y ampliación con automatización

### 5.1 Gestiona el contexto de forma activa

| Operación | Descripción |
|-----------|-------------|
| `/clear` | Restablece por completo la Context Window entre tareas |
| `/compact <instrucción>` | Controla cómo se compacta el historial, por ejemplo `/compact Focus on the API changes` |
| `Esc` + `Esc` → Summarize from here | Compacta solo una parte de la conversación conservando el contexto inicial |
| `/btw` | Pregunta rápida cuya respuesta no entra en el historial: preguntas, obtienes la respuesta y no ocupa contexto |
| Compactación automática | Al acercarse al límite, Claude resume automáticamente lo importante |

**Principio fundamental:** Si has tenido que corregir a Claude más de dos veces en el mismo problema, el contexto ya está lleno de intentos fallidos. Ejecuta `/clear` y vuelve a empezar con un prompt nuevo que incorpore lo que ya aprendiste.

**Personalizar la compactación:** Añade esta instrucción en tu `CLAUDE.md`:

```markdown
When compacting, always preserve the full list of modified files and any test commands
```

### 5.2 Subagents para investigar la base de código

Cuando Claude explora un repositorio lee una gran cantidad de archivos que consumen tu contexto. Delega esa tarea a un Subagent:

```text
Use subagents to investigate how our authentication system handles token
refresh, and whether we have any existing OAuth utilities I should reuse.
```

El Subagent completa la investigación en un contexto independiente y solo devuelve el resumen, manteniendo limpia la Context Window de la conversación principal.

### 5.3 Modo no interactivo y sesiones en paralelo

```bash
# Consulta puntual
cat error.log | claude -p "Explain these errors"

# Salida estructurada para integración en scripts
claude -p "List all API endpoints" --output-format json

# Corrección por lotes en modo de permisos automáticos
claude --permission-mode auto -p "fix all lint errors"

# Reanudar conversación
claude --continue    # Reanudar la conversación más reciente
claude --resume      # Seleccionar entre conversaciones recientes
```

**Estrategias de paralelismo con múltiples sesiones:**

| Modalidad | Descripción |
|-----------|-------------|
| Aplicación de escritorio | Múltiples sesiones locales, cada una con su propio `worktree` independiente |
| Versión web | Se ejecuta en máquinas virtuales (VM) aisladas |
| Writer/Reviewer | Una sesión escribe el código y otra lo revisa; un contexto limpio ofrece una revisión más objetiva |
| Agent teams | Varias sesiones coordinadas automáticamente con tareas compartidas y un agente líder |

> hippo: Cuando escribo artículos para el blog utilizo el patrón Writer/Reviewer: una sesión redacta y otra revisa y califica. Como la sesión revisora no tiene el sesgo del «código que acabo de escribir yo», su retroalimentación es mucho más honesta.

---

## 6. Cómo evitar patrones de fallo y experiencia práctica de hippo

### 6.1 Cinco patrones de fallo habituales

| Patrón de fallo | Síntoma | Solución |
|-----------------|---------|----------|
| **Sesión «cajón de sastre» (*kitchen sink*)** | Una sola sesión acumula tareas sin relación y el contexto se llena de ruido | Ejecuta `/clear` entre tareas no relacionadas |
| **Correcciones repetidas** | Tras dos correcciones sigue fallando porque el contexto está contaminado con intentos erróneos | Haz `/clear` de inmediato tras dos intentos fallidos y redacta un mejor prompt inicial |
| **`CLAUDE.md` inflado** | Demasiadas reglas provocan que Claude ignore la mitad | Recorta sin piedad; no escribas lo que Claude ya hace bien por defecto |
| **Brecha entre confianza y verificación** | El resultado parece correcto a simple vista, pero falla en casos límite | Proporciona siempre un mecanismo de verificación (pruebas, scripts, capturas) |
| **Exploración sin límites** | Pedir «investiga» sin acotar hace que Claude lea cientos de archivos | Limita con precisión el alcance de la búsqueda o delega en un Subagent |

### 6.2 Problemas reales que encontré en la práctica

> hippo: Lo que sigue son tropiezos reales, no ejemplos inventados.

**Problema real 1: Pedirle a Claude «optimiza el rendimiento de todo el proyecto»**

Terminó tocando un montón de archivos que no debía, y algunas supuestas optimizaciones introdujeron nuevos bugs.

La forma correcta es optimizar una sola función a la vez:

```text
Optimiza únicamente la función debounce en src/utils/debounce.ts.
Criterio de éxito: reducir el tiempo de ejecución en más de un 50 % manteniendo todas las pruebas existentes en verde.
```

**Problema real 2: Corregir una y otra vez dentro de la misma sesión**

Claude se equivoca → lo corrijo → vuelve a equivocarse → lo corrijo otra vez → el contexto se llena de registros de errores → Claude se confunde cada vez más.

La forma correcta: después de dos correcciones fallidas, ejecutar `/clear` de inmediato y empezar de nuevo con un prompt que incluya lo aprendido.

**Problema real 3: Meter demasiado contenido en `CLAUDE.md`**

Llegué a escribir más de doscientas líneas de documentación del proyecto en `CLAUDE.md` y Claude empezó a obedecer menos, porque entre tanto texto perdía de vista lo prioritario.

La forma correcta: mantenerlo entre 50 y 100 líneas, conservando solo la información que Claude no puede adivinar. Usa la sintaxis de importación `@` para referenciar documentación detallada en lugar de pegarla directamente.

### 6.3 Mis técnicas favoritas del día a día

| Técnica | Descripción |
|---------|-------------|
| «Explícame el plan primero» | Le pido que detalle cómo procederá antes de tocar archivos; evita mucho retrabajo |
| «Actúa como revisor» | Pedirle que revise su propio código suele sacar a la luz detalles pasados por alto en la primera pasada |
| «¿Por qué lo escribiste así?» | Preguntarle por su razonamiento me ayuda a entender sus decisiones y también lo hace reflexionar |
| Investigación con Subagent | Usar un Subagent para exploraciones extensas mantiene limpio el contexto de la sesión principal |
| Consulta rápida con `/btw` | Resolver dudas puntuales con `/btw` evita ensuciar el historial principal |

---

## Resumen

El núcleo de todas las mejores prácticas consiste en entender que **la Context Window es el recurso más valioso**. En torno a esa restricción:

1. **Ofrece verificación:** Permite que Claude valide su propio trabajo mediante pruebas, linters o capturas de pantalla.
2. **Trabaja por fases:** Explorar → Planificar → Programar → Verificar.
3. **Configura bien tu entorno:** Un `CLAUDE.md` conciso y efectivo, `Skills` bajo demanda, automatización con `Hooks` e investigación aislada con `Subagents`.
4. **Gestiona las sesiones activamente:** Usa `/clear` con frecuencia y controla el consumo de contexto con `/compact` y `/btw`.
5. **Evita los patrones de fallo:** Sesiones sobrecargadas, correcciones en bucle y configuraciones infladas; identifícalos y corrígelos de inmediato.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Cómo funciona Claude Code](/es/2026/03/25/ai-tools/official-docs/how-claude-code-works/)
- Siguiente: [Lectura a fondo de la documentación oficial: Flujos de trabajo comunes](/es/2026/03/25/ai-tools/official-docs/common-workflows/)

---

*Artículo basado en la lectura a fondo de [Best Practices for Claude Code](https://code.claude.com/docs/es/best-practices)*

*Última actualización: 2026-03-31*
