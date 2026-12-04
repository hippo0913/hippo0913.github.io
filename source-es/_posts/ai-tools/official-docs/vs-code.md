---
title: "Lectura a fondo de la documentación oficial: Usar Claude Code en VS Code"
date: 2026-03-14 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP e Integración de Herramientas
categories: [Herramientas de IA]
series: claude-code
series_index: 15
description: "La extensión de VS Code es la interfaz gráfica recomendada para Claude Code: ofrece diffs en línea, referencias de archivos con @-mentions, aprobación de planes en modo Plan, reversión mediante checkpoints y un servidor MCP integrado en el IDE."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/es/vs-code
---

> 💬 hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code.

---

## 1. Qué es esta funcionalidad

La extensión de Claude Code para VS Code es la forma gráfica recomendada oficialmente. Integra todas las capacidades de Claude Code directamente dentro del IDE, permitiéndote programar con asistencia de IA sin cambiar a la terminal.

En comparación con la versión de línea de comandos, la extensión ofrece varias ventajas clave:

- **Diffs en línea (Inline Diffs)**: Los cambios de código se muestran directamente en el editor en formato diff, dejando claro de un vistazo qué se modificó.
- **Modo Plan**: Claude redacta primero el plan y solo lo ejecuta tras tu aprobación, manteniendo bajo tu control qué se modifica.
- **Referencias precisas con @-Mentions**: Usa `@` para referenciar archivos, carpetas y salidas de terminal, proporcionando a Claude un contexto exacto.
- **Múltiples sesiones en paralelo**: Abre varias ventanas de conversación simultáneamente para trabajar en distintas tareas a la vez.
- **Reversión con Checkpoints**: Vuelve atrás a cualquier punto de la conversación en cualquier momento, sin miedo a romper nada.

La extensión y la CLI comparten el historial de conversaciones y la configuración de `~/.claude/settings.json`, por lo que puedes alternar entre ambas y usarlas de forma complementaria. Algunas funciones avanzadas (como el atajo `!` de bash o el autocompletado con Tab) solo están disponibles en la CLI, pero para el uso diario la extensión es más que suficiente.

<!-- more -->

---

## 2. Lectura a fondo del tutorial oficial

### 2.1 Instalación y uso del cuadro de prompt

**Requisitos previos:**

- VS Code 1.98.0 o superior
- Una cuenta de Anthropic (al abrir la extensión por primera vez te pedirá iniciar sesión)
- Compatible con los editores VS Code y Cursor

**Métodos de instalación:**

```bash
# Opción 1: buscar e instalar desde el marketplace de extensiones
# Mac: Cmd+Shift+X → buscar "Claude Code"
# Windows/Linux: Ctrl+Shift+X → buscar "Claude Code"

# Opción 2: hacer clic directamente en el enlace
# VS Code: https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code
# Cursor: https://marketplace.cursorapi.com/items?itemName=anthropic.claude-code
```

Una vez completada la instalación, aparecerá el panel de Claude en el lado derecho de VS Code. En la parte inferior del cuadro de prompt encontrarás una barra de accesos directos:

**Cambio de modo de permisos** (haz clic en el indicador de modo en la parte inferior):

| Modo | Comportamiento | Caso de uso |
|---|---|---|
| **Normal** (predeterminado) | Solicita confirmación antes de cada operación con archivos | Proyectos sensibles, primer uso |
| **Plan** | Claude describe primero el plan y solo modifica el código tras tu aprobación | Tareas complejas, cuando necesitas controlar el alcance de los cambios |
| **Auto-accept** | Claude modifica el código directamente sin preguntar | Usuarios experimentados, iteración rápida |
| **Bypass** | Omite todas las comprobaciones de permisos dentro de un entorno sandbox | Entornos de CI/CD, contenedores seguros |

> Nota: Los modos Auto-accept y Bypass requieren el plan Team. Solo aparecerán en el selector de modos después de activar `allowDangerouslySkipPermissions` en la configuración.

**Otras funciones del cuadro de prompt:**

- **Menú de comandos**: Escribe `/` para abrirlo; admite `/compact` (comprimir contexto), `/usage` (estadísticas de uso), `/model` (cambiar de modelo), `/mcp` (gestionar servidores MCP), `/plugins` (gestionar plugins), entre otros.
- **Indicador de contexto**: Muestra qué archivos y contexto están referenciados en la conversación actual.
- **Pensamiento extendido (Extended Thinking)**: Cuando está activado, Claude muestra un proceso de razonamiento más detallado.
- **Entrada multilínea**: `Shift+Enter` inserta un salto de línea sin enviar el mensaje, ideal para redactar prompts largos.

### 2.2 Referencias @-Mentions y salida de terminal

El símbolo `@` es el mecanismo principal para proporcionar contexto preciso a Claude y admite varios formatos de referencia:

```markdown
<!-- Coincidencia difusa por nombre de archivo -->
> Explica la lógica de @auth
<!-- Coincide con auth.js, AuthService.ts, authentication.py, etc. -->

<!-- Referenciar una carpeta completa (añadir barra al final) -->
> Qué componentes hay dentro de @src/components/

<!-- Indicar un rango de líneas -->
> Qué hacen estas líneas de @app.ts#5-10

<!-- Referenciar un PDF grande indicando páginas -->
> Resume las primeras 5 páginas de @report.pdf#1-5

<!-- Referenciar la salida de la terminal -->
> Revisa qué error arrojó la compilación en @terminal:build
```

**Atajos útiles:**

- `Option+K` (Mac) / `Alt+K` (Windows): Inserta automáticamente la referencia a la ruta del archivo actual y al rango de líneas seleccionado.
- `Shift+arrastrar archivo`: Arrastra un archivo desde el explorador al cuadro de prompt para adjuntarlo.
- Haz clic en el **indicador de selección** junto a una referencia para alternar si es visible u oculta para Claude.

Cuando seleccionas código en el editor, Claude puede ver automáticamente el fragmento seleccionado sin necesidad de referenciarlo manualmente.

### 2.3 Flujo de trabajo personalizado y múltiples sesiones

**Posicionamiento flexible del panel:**

El panel de Claude no está limitado a la barra lateral derecha; puedes arrastrarlo a otras zonas:

- **Barra lateral secundaria** (segunda columna a la derecha): Mantiene a Claude visible mientras programas; es la disposición recomendada.
- **Barra lateral principal**: Comparte el lado izquierdo con otros paneles.
- **Área del editor**: Se muestra en paralelo junto a las pestañas de código.

Se arrastra igual que cualquier panel estándar de VS Code: sujeta la barra de título del panel y llévalo al área deseada.

**Múltiples conversaciones en paralelo:**

- `Cmd+Shift+Esc` (Mac) / `Ctrl+Shift+Esc` (Windows): Abre una nueva conversación en una pestaña nueva.
- `Cmd+N` (Mac) / `Ctrl+N` (Windows): Inicia una nueva conversación (requiere que el panel de Claude tenga el foco y tener activado `enableNewConversationShortcut`).

**Indicador de estado del icono Spark:**

El icono Spark en la esquina superior derecha del editor muestra puntos de estado:

- **Punto azul**: Hay una solicitud de permisos pendiente (Claude espera tu confirmación).
- **Punto naranja**: Una tarea en segundo plano ha terminado (Claude espera que revises el resultado).

**Reanudar sesiones remotas desde Claude.ai:**

Si tienes una conversación en curso en la versión web de Claude.ai (requiere iniciar sesión con Claude.ai Subscription), puedes reanudarla en la extensión. Abre el menú desplegable superior del panel y selecciona la sesión remota.

**Modo terminal:**

Si marcas `useTerminal` en la configuración, Claude se ejecutará en modo CLI dentro de la terminal integrada, conservando el contenedor de interfaz de la extensión pero interactuando por terminal.

### 2.4 Configuración y gestión de Plugins

La extensión de VS Code utiliza dos categorías de configuración:

1. **Configuración de la extensión**: En `settings.json` de VS Code, con el prefijo `claudeCode.`.
2. **Configuración de Claude Code** (`~/.claude/settings.json`): Compartida entre la extensión y la CLI para comandos permitidos, variables de entorno, Hooks y servidores MCP.

**Lista completa de opciones de la extensión:**

| Opción | Valor predeterminado | Descripción |
|---|---|---|
| `selectedModel` | `default` | Modelo usado en nuevas conversaciones; puede cambiarse temporalmente con `/model` durante la sesión |
| `useTerminal` | `false` | Usa el modo terminal en lugar del panel gráfico |
| `initialPermissionMode` | `default` | Modo de permisos para nuevas conversaciones: `default`/`plan`/`acceptEdits`/`auto`/`bypassPermissions` |
| `preferredLocation` | `panel` | Ubicación donde se abre Claude: `sidebar` (barra lateral derecha) o `panel` (nueva pestaña) |
| `autosave` | `true` | Guarda automáticamente antes de que Claude lea o escriba archivos |
| `useCtrlEnterToSend` | `false` | Envía mensajes con Ctrl/Cmd+Enter en lugar de Enter |
| `enableNewConversationShortcut` | `false` | Activa `Cmd/Ctrl+N` para iniciar una nueva conversación |
| `hideOnboarding` | `false` | Oculta la guía inicial de bienvenida |
| `respectGitIgnore` | `true` | Excluye los archivos de `.gitignore` al buscar archivos |
| `environmentVariables` | `{}` | Variables de entorno personalizadas que se pasan al proceso de Claude |
| `disableLoginPrompt` | `false` | Omite el aviso de inicio de sesión (útil en configuraciones con proveedores externos) |
| `allowDangerouslySkipPermissions` | `false` | Añade las opciones Auto y Bypass al selector de modos; requiere plan Team |
| `claudeProcessWrapper` | - | Ruta al ejecutable usado para lanzar el proceso de Claude (para despliegues empresariales personalizados) |

**Ejemplo de configuración recomendada (`settings.json`):**

```json
{
  "claudeCode.selectedModel": "claude-sonnet-4-6",
  "claudeCode.initialPermissionMode": "plan",
  "claudeCode.preferredLocation": "sidebar",
  "claudeCode.autosave": true,
  "claudeCode.enableNewConversationShortcut": true
}
```

**Gestión de Plugins:**

Escribe `/plugins` en el cuadro de prompt para abrir la interfaz gráfica de gestión. Al instalar, puedes elegir el ámbito:

| Ámbito | Descripción |
|---|---|
| Ámbito de usuario (instalado para ti) | Disponible en todos los proyectos |
| Ámbito de proyecto (instalado para este proyecto) | Compartido con tus colaboradores |
| Ámbito local (instalación local) | Visible solo para ti y solo en este repositorio |

Cambia a la pestaña **Marketplaces** para añadir fuentes personalizadas de plugins ingresando un repositorio de GitHub, una URL o una ruta local.

### 2.5 Integración con Git y funciones avanzadas

**Integración con Git:**

Pide directamente a Claude en la conversación que haga commit de cambios, cree un PR o trabaje entre ramas. Claude detecta automáticamente el estado actual de git y la rama activa.

**Tareas en paralelo con Worktree:**

Usa `--worktree` (`-w`) para iniciar Claude en un entorno aislado, de modo que varias instancias no interfieran entre sí:

```bash
# Desarrollar la funcionalidad de autenticación en un worktree independiente
claude --worktree feature-auth
# O forma abreviada
claude -w feature-auth

# Terminal 1: corregir un bug en la rama principal
claude

# Terminal 2: desarrollar la funcionalidad de pagos en un nuevo worktree
claude -w feature-payment
```

**Integración con el navegador Chrome:**

Tras instalar la extensión Claude in Chrome (1.0.36+), usa `@browser` en la conversación para referenciar el navegador:

```markdown
> @browser go to localhost:3000 and check the console for errors
```

Claude abrirá una pestaña del navegador compartiendo tu estado de sesión, lo que le permite acceder a sitios autenticados para realizar pruebas.

**Controlador de URI (URI Handler):**

La extensión registra el protocolo `vscode://anthropic.claude-code/open`, permitiendo abrir pestañas de Claude Code desde herramientas externas:

```bash
# macOS
open "vscode://anthropic.claude-code/open"

# Linux
xdg-open "vscode://anthropic.claude-code/open"

# Windows
start "vscode://anthropic.claude-code/open"

# Con parámetro prompt (codificado en URL)
vscode://anthropic.claude-code/open?prompt=review%20my%20changes

# Reanudar una sesión específica
vscode://anthropic.claude-code/open?session=abc123
```

**Servidor MCP integrado del IDE:**

Cuando la extensión está en ejecución, inicia automáticamente un servidor MCP local que expone dos herramientas:

| Nombre de la herramienta | Función | Escribe archivos |
|---|---|---|
| `getDiagnostics` | Lee los errores y advertencias del panel Problems de VS Code | No |
| `executeCode` | Ejecuta código en un kernel de Jupyter notebook (requiere confirmación cada vez) | Sí |

Detalles de seguridad: el servidor se vincula a un puerto alto aleatorio en `127.0.0.1`, inaccesible desde el exterior; genera un nuevo token de autenticación aleatorio en cada activación; y el archivo del token tiene permisos `0600`, legible únicamente por el usuario actual.

**Comparativa de funciones: CLI vs. extensión:**

| Función | CLI | Extensión de VS Code |
|---|---|---|
| Comandos y Skills | Todos | Subconjunto (escribe `/` para verlos) |
| Configuración de servidores MCP | Completa | Parcial (añadir desde CLI, gestionar con `/mcp`) |
| Checkpoints | Compatible | Compatible |
| Atajo `!` de bash | Compatible | No compatible |
| Autocompletado con Tab | Compatible | No compatible |
| Vista gráfica de Diffs | No compatible | Compatible |
| @-mentions visual | No compatible | Compatible |

**Limpieza tras desinstalar:**

Si deseas eliminar por completo los datos locales después de desinstalar la extensión:

```bash
rm -rf ~/.vscode/globalStorage/anthropic.claude-code
```

---

## 3. Experiencia práctica de hippo

> 💬 hippo: A continuación comparto los problemas reales que encontré al usar la extensión en el día a día:

### 3.1 Problemas que encontré

**Problema 1: El icono Spark no aparece**

Después de instalar la extensión, no encontraba el icono Spark de Claude en la esquina superior derecha del editor. Al principio pensé que la instalación había fallado.

**Causa**: El icono Spark solo aparece en la barra de herramientas del editor cuando **abres un archivo**. Abrir únicamente una carpeta no basta; es necesario tener abierto un archivo de código concreto.

**Problema 2: No saber cómo aprobar el plan en modo Plan**

La primera vez que usé el modo Plan, Claude redactó el plan completo, pero no sabía dónde hacer clic para aprobarlo.

**Causa**: VS Code abre automáticamente el plan como un documento Markdown completo; puedes añadir comentarios en línea dentro del propio documento para dar feedback y luego hacer clic para aprobar la ejecución.

### 3.2 Mis soluciones

**Ruta completa de diagnóstico para el icono Spark (5 pasos):**

1. Abre primero un archivo de código (no solo una carpeta).
2. Si sigue sin aparecer, verifica que tu versión de VS Code sea >= 1.98.0.
3. Ejecuta el comando `Developer: Reload Window` para recargar la ventana.
4. Comprueba si hay conflictos con otras extensiones (prueba desactivando temporalmente otras extensiones de IA).
5. Asegúrate de que el espacio de trabajo no esté marcado como «no confiable» (Restricted Mode), ya que un espacio de trabajo restringido limita las funciones de la extensión.

**Disposición recomendada del panel:**

Suelo arrastrar Claude a la barra lateral secundaria (segunda columna a la derecha) para mantenerlo visible mientras programo. Luego uso `Cmd+Shift+Esc` para abrir una segunda conversación en una pestaña nueva: una escribe código y la otra hace code review, sin estorbarse entre sí.

**Estrategia para elegir el modo de permisos:**

- **Etapa inicial**: Usa el modo Plan para ver claramente qué hará Claude antes de aprobarlo.
- **Con más práctica**: Cambia a Auto-accept para reducir los pasos de confirmación.
- **Proyectos sensibles**: Usa el modo Normal para supervisar cada paso.

**Combinar CLI y extensión:**

Algunas funciones avanzadas solo se pueden ejecutar desde la CLI. Mi flujo consiste en ejecutar `claude mcp add` en la terminal integrada para añadir servidores MCP y luego usar `/mcp` en la extensión para verlos y gestionarlos.

```bash
# Añadir un servidor MCP desde la terminal
claude mcp add --transport http github https://api.githubcopilot.com/mcp/

# Luego revisar con /mcp dentro de la extensión
```

### 3.3 Mis recomendaciones

1. **Seguridad y privacidad**: En modo Auto, Claude puede modificar archivos de configuración como `settings.json`. Si el espacio de trabajo está en modo restringido (Restricted Mode), conviene mantenerse en modo Normal o Plan para evitar cambios en configuraciones sensibles.

2. **Aprovecha @-mentions para acotar el contexto**: Dirigir a Claude hacia archivos o fragmentos específicos es mucho más eficiente que dejarlo hacer una «búsqueda global». Usa `Option+K` / `Alt+K` para insertar referencias rápidamente.

3. **Usa la búsqueda del historial de conversaciones**: El menú desplegable superior del panel permite buscar conversaciones pasadas por palabra clave, lo cual es mucho más rápido que volver a explicar un requisito desde cero.

---

## 4. Preguntas frecuentes

**P: ¿Qué hago si no aparece el icono Spark?**

R: Sigue este orden de diagnóstico: 1) abre un archivo; 2) comprueba que VS Code sea >= 1.98.0; 3) ejecuta `Developer: Reload Window`; 4) desactiva otras extensiones de IA que puedan generar conflictos; 5) verifica si el espacio de trabajo está en modo no confiable. También puedes hacer clic directamente en "✱ Claude Code" en la esquina inferior derecha de la barra de estado.

**P: ¿Qué hago si Claude Code deja de responder?**

R: Diagnóstico en tres pasos: 1) comprueba tu conexión de red para asegurarte de tener acceso a la API; 2) abre una nueva conversación para probar; 3) ejecuta `claude` en la terminal y verifica si funciona con normalidad. Si la CLI responde bien pero la extensión no, puede deberse a la versión de la extensión: intenta actualizarla o reinstalarla.

**P: ¿Se comparte el historial de conversaciones entre la extensión y la CLI?**

R: Sí, comparten el mismo historial. Ejecutar `claude --resume` en la terminal te permite continuar una conversación iniciada en la extensión. A la inversa, el menú desplegable superior del panel de la extensión también muestra las conversaciones creadas desde la CLI.

**P: ¿Puede la extensión modificar código automáticamente?**

R: Sí. Si configuras `initialPermissionMode` en `acceptEdits` o `auto`, Claude editará el código directamente sin pedir confirmación. Ten en cuenta que en modo `auto` Claude puede modificar archivos de configuración como `settings.json`, por lo que conviene probarlo primero en proyectos no sensibles.

**P: ¿Cómo configuro MCP dentro de la extensión?**

R: Añade el servidor mediante la CLI: `claude mcp add --transport http github https://api.githubcopilot.com/mcp/`, y después usa `/mcp` en la extensión para ver y gestionar los servidores configurados.

**P: ¿Los datos permanecen después de desinstalar la extensión?**

R: El almacenamiento local de la extensión se guarda en `~/.vscode/globalStorage/anthropic.claude-code` y no se borra automáticamente al desinstalarla. Si quieres hacer una limpieza completa, elimina ese directorio manualmente.

---

## 5. Resumen

La extensión de VS Code es la forma recomendada de usar Claude Code: los diffs visuales hacen que cada cambio sea evidente, el modo Plan mantiene la programación asistida por IA bajo control y `@-mentions` transmite el contexto con mayor precisión. Recuerda tres atajos esenciales: `Cmd+Esc` para cambiar el foco, `Option+K` para insertar referencias de archivo y `Cmd+Shift+Esc` para abrir una nueva pestaña. La CLI y la extensión se complementan: usa la CLI para funciones avanzadas y la extensión para programar día a día.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Inicio rápido de Desktop](/es/2026/03/15/ai-tools/official-docs/desktop-quickstart/)
- Siguiente: [Lectura a fondo de la documentación oficial: Usar Claude Code en Chrome (Beta)](/es/2026/03/25/ai-tools/official-docs/browser-control/)

---

*Artículo basado en la lectura a fondo de [Usar Claude Code en VS Code](https://code.claude.com/docs/es/vs-code)*

*Última actualización: 2026-03-31*
