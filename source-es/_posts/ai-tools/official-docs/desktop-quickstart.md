---
title: "Lectura a fondo de la documentación oficial: Inicio rápido de Desktop"
date: 2026-03-15 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - MCP e Integración de Herramientas
categories: [Herramientas de IA]
series: claude-code
series_index: 14
description: "Claude Code Desktop es la versión con interfaz gráfica mejorada de la línea de comandos. Ofrece revisión visual de diffs, vista previa integrada de aplicaciones, reparación y fusión automática de PR, sesiones paralelas (aislamiento con Git worktree) y tareas programadas. Este artículo analiza a fondo la guía oficial de inicio rápido y aporta experiencias prácticas sobre problemas reales."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/es/desktop-quickstart
---

> hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code. Aquí nos centramos en la aplicación Desktop: un cliente de escritorio que envuelve la versión CLI en una interfaz gráfica, ideal para quienes prefieren no revisar diffs en la terminal.

---

## 1. Qué es esta funcionalidad

Claude Code Desktop es la aplicación de escritorio lanzada por Anthropic. Integra el motor de Claude Code de forma nativa, por lo que funciona sin necesidad de instalar Node.js por separado. Comparte toda la configuración con la versión CLI (`CLAUDE.md`, servidores MCP, Hooks, Skills y `settings`) y ambas pueden ejecutarse simultáneamente; no son excluyentes.

Sobre la base de la CLI, Desktop incorpora varias capacidades gráficas: revisión visual de diffs (ver los cambios archivo por archivo e incluso añadir comentarios en línea), vista previa integrada de aplicaciones (ejecutar un dev server para que Claude vea directamente la interfaz), monitoreo de estado de PR (reparación automática si falla CI y fusión automática cuando pasan todas las verificaciones) y sesiones paralelas (varias tareas ejecutándose cada una en su propio Git worktree aislado). En una frase: es la edición gráfica mejorada de la CLI, con exactamente el mismo motor central.

<!-- more -->

---

## 2. Lectura a fondo del tutorial oficial

### 2.1 Tres pestañas e instalación

La aplicación Desktop cuenta con tres pestañas con roles bien diferenciados:

| Pestaña | Función | Caso de uso | Permisos de acceso a archivos |
|---|---|---|---|
| **Chat** | Conversación pura, con la misma experiencia que claude.ai | Consultas diarias y búsqueda de conocimiento | Ninguno |
| **Cowork** | Agente autónomo en la nube, ejecutado en una VM remota | Tareas de larga duración que siguen corriendo tras cerrar la aplicación | Entorno aislado en la nube |
| **Code** | Asistente interactivo local de programación | Editar código, refactorizar y depurar | Archivos locales del proyecto |

Este artículo se centra en la pestaña **Code**, que corresponde al caso de uso principal de Claude Code.

**Instalación**: La aplicación Desktop ya incluye Claude Code integrado; basta con descargarla e instalarla. Si también deseas usar la CLI desde la terminal, puedes instalarla de forma adicional:

```bash
# macOS / Linux
npm install -g @anthropic-ai/claude-code

# En macOS también puedes usar Homebrew
brew install claude-code
```

Una vez instaladas, ambas versiones comparten automáticamente el mismo conjunto de archivos de configuración, sin ajustes adicionales.

### 2.2 Vistazo rápido a las funciones principales

Abre la pestaña Code, selecciona un directorio de proyecto y ya puedes empezar a conversar. Estas son las funciones más utilizadas en el día a día:

| Función | Cómo activarla | Descripción |
|---|---|---|
| Interrupción y corrección | Pulsa el botón de detener y escribe la corrección directamente | No necesitas esperar a que Claude termine; puedes intervenir y redirigir en cualquier momento |
| Añadir contexto | Escribe `@filename` en el cuadro de entrada o arrastra archivos | Permite que Claude vea más código relevante |
| Reutilización de Skills | Escribe `/` o pulsa + → Slash commands | Invoca plantillas de comandos predefinidas en el proyecto |
| Revisión de diffs | Haz clic en el indicador de cambios `+12 -1` | Inspecciona las modificaciones archivo por archivo, con soporte para comentarios en línea y autorrevisión por IA |
| Modos de permisos | Cambia entre Ask / Auto accept / Plan | Controla la granularidad de aprobación requerida antes de cada operación |

El modo de permisos determina el nivel de confirmación que Claude te solicita antes de actuar:

| Modo | Comportamiento | Escenario recomendado |
|---|---|---|
| **Ask permissions** | Solicita tu aprobación para cada edición y comando | Usuarios nuevos y proyectos críticos |
| **Auto accept edits** | Acepta automáticamente las ediciones de archivos; los comandos siguen requiriendo confirmación | Desarrollo con iteración rápida |
| **Plan Mode** | Solo analiza y propone un plan, sin modificar código ni ejecutar comandos | Planificación previa a refactorizaciones grandes |
| **Auto** | Validación automática mediante comprobaciones de seguridad en segundo plano, reduciendo ventanas emergentes | Usuarios del plan Team |
| **Bypass permissions** | Sin ningún tipo de confirmación | Exclusivamente en entornos sandbox o máquinas virtuales |

> Cowork (sesiones remotas) admite Auto accept edits y Plan Mode, pero no Ask permissions.

### 2.3 Vista previa, monitoreo de PR y sesiones paralelas

Estas tres son las funciones diferenciadoras de Desktop frente a la CLI y merecen un análisis detallado.

**Preview (vista previa de aplicaciones)**

Al hacer clic en el menú desplegable Preview, Desktop levanta tu dev server dentro del navegador integrado. Claude puede ver directamente la interfaz de la aplicación, probar API, revisar registros (logs) y comparar capturas de pantalla, sin que tengas que describir manualmente «cómo se ve la página».

La configuración del servidor de Preview se guarda en `.claude/launch.json`:

```json
{
  "version": "0.0.1",
  "configurations": [
    {
      "name": "web",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "dev"],
      "port": 3000,
      "autoPort": true
    }
  ]
}
```

Si trabajas en un proyecto monorepo, puedes configurar varios servidores y especificar el subdirectorio mediante el campo `cwd`:

```json
{
  "version": "0.0.1",
  "configurations": [
    {
      "name": "frontend",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "dev"],
      "cwd": "apps/web",
      "port": 3000,
      "autoPort": true
    },
    {
      "name": "api",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "start"],
      "cwd": "server",
      "port": 8080,
      "autoPort": false
    }
  ]
}
```

Campos clave de `launch.json`:

| Campo | Obligatorio | Descripción |
|---|---|---|
| `name` | Sí | Identificador único del servidor |
| `runtimeExecutable` | Sí | Comando a ejecutar, por ejemplo `npm`, `yarn` o `node` |
| `runtimeArgs` | Sí | Array de argumentos pasados al comando, por ejemplo `["run", "dev"]` |
| `port` | No | Puerto de escucha; valor predeterminado: 3000 |
| `cwd` | No | Directorio de trabajo relativo a la raíz del proyecto, útil en monorepos |
| `autoPort` | No | Busca automáticamente un puerto libre si hay conflicto; valor predeterminado: `true` |

**Monitoreo de PR**

Tras abrir un PR, aparece una barra de estado de CI dentro de la sesión. Claude utiliza GitHub CLI para consultar periódicamente los resultados de las verificaciones:

| Función | Condición de activación | Descripción |
|---|---|---|
| **Auto-fix** | Falla alguna verificación de CI | Claude lee automáticamente los registros (logs) de error e itera hasta corregirlo |
| **Auto-merge** | Pasan todas las verificaciones | Fusiona automáticamente el PR mediante squash merge |

Cómo activarlo: enciende los interruptores de Auto-fix y Auto-merge en la barra de estado de CI. Ten en cuenta que para Auto-merge debes habilitar primero "Allow auto-merge" en la configuración del repositorio en GitHub.

**Sesiones paralelas**

Desde la barra lateral puedes abrir nuevas sesiones de Code; cada una se ejecuta en un Git worktree independiente, de modo que el código no interfiere entre sesiones. Resulta ideal para avanzar en varias tareas independientes a la vez (por ejemplo, corregir un bug mientras desarrollas una nueva funcionalidad). Combinado con tareas programadas (scheduled tasks), también puedes configurar revisiones de código diarias o comprobaciones semanales de versiones de dependencias.

### 2.4 Comparativa de funciones entre CLI y Desktop

Desktop y la CLI ejecutan el mismo motor, por lo que la mayoría de las operaciones tienen su equivalente:

| Función | En CLI | En Desktop |
|---|---|---|
| Iniciar sesión | `claude` | Abrir la aplicación → pestaña Code |
| Especificar directorio | `claude /path/to/project` | Seleccionar directorio del proyecto |
| Aceptar ediciones automáticamente | `claude --auto` | Elegir Auto accept edits en el modo de permisos |
| Plan Mode | `claude --plan` | Elegir Plan en el modo de permisos |
| Añadir archivos | Argumentos de línea de comandos o `@file` | Escribir `@filename` o arrastrar archivos |
| Usar Skills | `/skill-name` | Escribir `/` o pulsar + → Slash commands |
| Ver diferencias | Salida diff en terminal | Vista visual de diffs (archivo por archivo + comentarios en línea) |
| Tareas en segundo plano | No disponible | Pestaña Cowork |

Funciones que Desktop todavía no soporta: `--print` (salida no interactiva), `--output-format json` (formato JSON) y `--resume` (reanudar la sesión anterior). Son capacidades exclusivas de la CLI orientadas a escenarios de CI y automatización con scripts.

---

## 3. Experiencia práctica de hippo

> hippo: A continuación comparto los problemas reales con los que me encontré al usar la versión Desktop.

### 3.1 Problemas reales y soluciones

**Problemas al configurar Preview**

Mi blog utiliza el framework Hexo y su comando de inicio es `yarn dev` en lugar del habitual `npm run dev`. Desktop no detectaba automáticamente el comando correcto y Preview no llegaba a arrancar. Más tarde descubrí que se puede usar `settings.json` como configuración alternativa:

```json
{
  "preview": {
    "command": "yarn dev",
    "port": 4000,
    "readyPattern": "Hexo is running"
  }
}
```

Qué hace esta configuración: ejecuta `yarn dev`, escucha en el puerto 4000 y considera que el servicio está listo cuando la salida de la terminal contiene `Hexo is running`. Si la configuración mediante `launch.json` no te funciona, prueba esta alternativa en `settings.json`.

**Curva de aprendizaje de las sesiones paralelas**

Al principio abrí dos sesiones paralelas y, al ver que el código difería entre ambas, pensé que era un bug. En realidad Desktop utiliza Git worktree para el aislamiento de sesiones: cada sesión trabaja en su propio worktree:

```bash
# Ver la lista de worktrees actuales
git worktree list

# Ejemplo de salida:
# /home/user/project                  abc123 [master]
# /home/user/project/.claude/worktrees/xyz789  xyz789-feature
# /home/user/project/.claude/worktrees/def456  def456-bugfix
```

Cada worktree es una copia completa del directorio de trabajo, por lo que los cambios de código no se pisan entre sí. Sin embargo, todos comparten el mismo repositorio remoto, así que al hacer push conviene cuidar los nombres de rama para evitar conflictos. Recuerda limpiar los worktrees que ya no necesites, de lo contrario ocuparán espacio en disco.

**Migración de sesiones de CLI a Desktop**

Si estás trabajando en la terminal y quieres pasar a Desktop para revisar los diffs de forma visual, puedes escribir `/desktop` en la CLI y la sesión actual se abrirá en Desktop. Esta función solo está disponible en macOS y Windows.

### 3.2 Consejos prácticos

- **Mantén CLI y Desktop abiertos a la vez**: como comparten por completo la configuración, usa la terminal para comandos rápidos y Desktop para revisiones visuales, aprovechando lo mejor de cada uno.
- **Cambia a Plan Mode antes de cambios grandes**: deja que Claude proponga primero el plan y, tras validarlo, vuelve a Ask o Auto accept para ejecutarlo.
- **Interrumpe en cuanto notes que se desvía**: no esperes a que Claude termine para corregir; pulsa detener e introduce la nueva instrucción directamente para ahorrar tokens y tiempo.
- **Usa Preview para verificar cambios de frontend**: dejar que Claude levante el dev server y vea el resultado por sí mismo es mucho más eficiente que explicarle con texto que «el botón quedó un poco a la izquierda».

---

## 4. Preguntas frecuentes

**P: ¿Se pueden usar Desktop y la CLI al mismo tiempo?**

R: Sí. Ejecutan el mismo motor y comparten toda la configuración. Tu `CLAUDE.md`, tus servidores MCP, Hooks y Skills funcionan en ambos lados. Incluso puedes tener abiertos la CLI y Desktop simultáneamente en el mismo proyecto sin problema.

**P: ¿Cómo depurar cuando Preview no funciona?**

R: Revisa esta lista paso a paso:
1. Comprueba si el comando del dev server es correcto (`npm run dev` o `yarn dev`).
2. Verifica si el puerto está ocupado por otro proceso.
3. Si configuras con `settings.json`, confirma que `readyPattern` coincide con la salida real de tu dev server.
4. Asegúrate de haber abierto la sesión en el directorio correcto del proyecto.
5. Si `launch.json` no surte efecto, prueba la alternativa en `settings.json` de la sección anterior.

**P: ¿Cuál es la diferencia entre Cowork y Code?**

R: Cowork envía la tarea a una VM en la nube y continúa ejecutándose aunque cierres la aplicación; es ideal para trabajos largos que no requieren tu intervención en tiempo real. Code se ejecuta localmente y te pide aprobación en cada operación (salvo que actives Auto accept), por lo que encaja mejor en tareas de programación que requieren control fino.

**P: ¿Qué necesito hacer para migrar de la CLI a Desktop?**

R: No necesitas migrar nada. Ambos comparten el mismo conjunto de archivos de configuración:

| Archivo de configuración | Ubicación | Descripción |
|---|---|---|
| `CLAUDE.md` | Raíz del proyecto | Contexto y reglas a nivel de proyecto |
| `~/.claude.json` | Directorio del usuario | Configuración global de servidores MCP |
| `.mcp.json` | Raíz del proyecto | Configuración de servidores MCP a nivel de proyecto |
| `~/.claude/settings.json` | Directorio del usuario | Configuración global (reglas de permisos y herramientas permitidas) |
| `.claude/settings.json` | Directorio del proyecto | Configuración a nivel de proyecto |
| `.claude/skills/` | Directorio del proyecto | Skills a nivel de proyecto |

**P: ¿Las sesiones paralelas interfieren entre sí?**

R: No. Cada sesión vive en su propio Git worktree independiente, con aislamiento total del código. Eso sí, comparten el mismo repositorio remoto, por lo que conviene gestionar bien las ramas al hacer push para no sobrescribirse mutuamente.

---

## 5. Resumen

Desktop es la edición gráfica mejorada de la CLI: mismo motor y misma configuración, pero con revisión visual de diffs, vista previa integrada, monitoreo de PR y sesiones paralelas. Si no te sientes cómodo en la terminal, necesitas revisar cambios de código de forma intuitiva o quieres avanzar en varias tareas en paralelo, vale la pena probar Desktop. Y si ya usas la CLI, no hace falta elegir uno sobre otro: ten ambos abiertos y aprovecha lo mejor de cada entorno.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Configuración de Claude Code](/es/2026/03/17/ai-tools/official-docs/settings/)
- Siguiente: [Lectura a fondo de la documentación oficial: Usar Claude Code en VS Code](/es/2026/03/14/ai-tools/official-docs/vs-code/)

---

*Artículo basado en la lectura a fondo de [Primeros pasos con la aplicación de escritorio](https://code.claude.com/docs/es/desktop-quickstart)*

*Última actualización: 2026-03-31*
