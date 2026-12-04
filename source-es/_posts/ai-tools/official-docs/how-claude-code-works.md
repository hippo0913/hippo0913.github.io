---
title: "Lectura a fondo de la documentación oficial: Cómo funciona Claude Code"
date: 2026-03-25 23:00:00
updated: 2026-04-09 02:15:00
tags:
  - Claude Code
  - Flujo de Trabajo e Introducción
categories: [Herramientas de IA]
series: claude-code
series_index: 5
description: "Claude Code es un framework agéntico construido alrededor de los modelos Claude que completa tareas mediante un bucle agéntico (recopilar contexto → actuar → verificar resultados). Comprender cómo funciona te ayuda a gestionar el contexto, escribir prompts eficaces y utilizarlo de forma segura."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/es/how-claude-code-works
---

> hippo: Comprender cómo funciona Claude Code te ayuda a anticipar su comportamiento, escribir prompts más eficaces y saber cuándo confiar en él y cuándo extremar precauciones.

---

## 1. Qué es esta herramienta

Claude Code no es una herramienta de autocompletado de código, sino un **framework agéntico (Agentic Framework)**: envuelve al modelo Claude con un sistema de herramientas, gestión de contexto y entorno de ejecución, convirtiendo al modelo de lenguaje en un agente capaz de programar de forma autónoma.

| Característica | Autocompletado de código | Programación agéntica (Claude Code) |
|---|---|---|
| **Activación** | Escribes y completa | Describes el objetivo y lo ejecuta |
| **Alcance de entrada** | Archivo actual | Toda la base de código + historial de conversación |
| **Salida** | Fragmentos de código | Resultado completo de la ejecución de la tarea |
| **Capacidades** | Escribir código | Leer código, escribir código, ejecutar comandos, depurar y buscar en la web |

> hippo: Esta diferencia es fundamental: dale **objetivos**, no **pasos**. Deja que Claude decida por sí mismo qué herramientas usar y cómo combinarlas.

<!-- more -->

---

## 2. Lectura a fondo de la documentación oficial

### 2.1 El bucle agéntico y el sistema de herramientas

Cuando asignas una tarea a Claude, sigue un ciclo de tres fases: **recopilar contexto → actuar → verificar resultados**. Estas tres fases se repiten en bucle hasta completar la tarea, y puedes interrumpirlo en cualquier momento para redirigir su enfoque.

Tomando como ejemplo «corregir pruebas fallidas», Claude ejecuta automáticamente el siguiente flujo:

1. Ejecuta la suite de pruebas para identificar qué falla (herramientas de ejecución)
2. Lee la salida de error y localiza el problema (herramientas de búsqueda)
3. Busca y lee los archivos fuente relevantes (herramientas de operaciones de archivos)
4. Edita los archivos para corregir el fallo (herramientas de operaciones de archivos)
5. Vuelve a ejecutar las pruebas para verificar la corrección (herramientas de ejecución)

El resultado de cada paso retroalimenta al siguiente; así es como opera en la práctica el bucle agéntico.

**Cinco categorías principales de herramientas:**

| Categoría | Qué puede hacer |
|---|---|
| **Operaciones de archivos** | Leer, editar, crear y renombrar archivos |
| **Búsqueda** | Buscar archivos por patrón, buscar contenido con expresiones regulares y explorar la base de código |
| **Ejecución** | Ejecutar comandos de shell, iniciar servidores, lanzar pruebas y usar git |
| **Web** | Buscar en la web, consultar documentación y buscar mensajes de error |
| **Inteligencia de código** | Comprobar errores de tipos, ir a definiciones y buscar referencias |

Sobre las herramientas base existen cuatro capas de extensión: **Skills** (habilidades personalizadas), **MCP** (protocolo para herramientas externas), **Hooks** (ganchos del ciclo de vida) y **Subagents** (subagentes). No alteran el bucle subyacente, sino que amplían el alcance de las capacidades de Claude.

### 2.2 Selección de modelo

Claude Code utiliza los modelos Claude para comprender el código y razonar sobre las tareas. Existen varios modelos disponibles, cada uno con sus ventajas: **Sonnet** ofrece un gran rendimiento en la mayoría de las tareas de programación, mientras que **Opus** proporciona una mayor capacidad de razonamiento para decisiones arquitectónicas complejas.

```bash
claude --model <name>    # Especificar el modelo al iniciar
/model                   # Cambiar de modelo durante la sesión
```

> hippo: Para el trabajo diario basta con Sonnet; cuando enfrentes refactorizaciones complejas o diseño de arquitectura, cambia a Opus: ofrece una mejor relación costo-beneficio.

### 2.3 A qué tiene acceso Claude

Cuando ejecutas `claude` en un directorio, Claude Code obtiene acceso a lo siguiente:

- **Tu proyecto**: los archivos del directorio actual y sus subdirectorios; con tu permiso, también puede acceder a otras ubicaciones
- **Tu terminal**: todos los comandos que puedes ejecutar en la línea de comandos (herramientas de compilación, git, gestores de paquetes, utilidades del sistema y scripts)
- **Tu estado de git**: la rama actual, los cambios sin confirmar y el historial reciente de commits
- **Tu CLAUDE.md**: archivo Markdown que almacena reglas del proyecto, convenciones y contexto
- **Memoria automática**: aprendizajes que Claude guarda automáticamente mientras trabaja (patrones del proyecto y tus preferencias). Al inicio de cada sesión se cargan las primeras 200 líneas o los primeros 25 KB de `MEMORY.md` (lo que se alcance primero)
- **Las extensiones que hayas configurado**: servidores MCP, Skills, Subagents, Claude in Chrome, etc.

> hippo: Precisamente porque Claude puede ver todo el proyecto, es capaz de coordinar ediciones en varios archivos a la vez. Esto es completamente distinto al autocompletado que solo ve el archivo actual.

### 2.4 Entornos de ejecución e interfaces

Claude Code dispone de tres entornos de ejecución que comparten el mismo bucle agéntico subyacente:

| Entorno | Dónde se ejecuta el código | Escenarios típicos |
|---|---|---|
| **Local** | En tu máquina | Modo predeterminado, con acceso completo a archivos y herramientas locales |
| **Nube** | VM administrada por Anthropic | Trabajar con repositorios que no tienes en local o delegar tareas pesadas |
| **Control remoto** | En tu máquina, controlado desde el navegador | Operar desde la interfaz web manteniendo los datos en local |

En cuanto a interfaces, además de la terminal, existen la aplicación de escritorio, extensiones para IDEs, `claude.ai/code`, integración con Slack y pipelines de CI/CD. La interfaz cambia, pero el bucle agéntico permanece igual.

### 2.5 Gestión de sesiones y ventana de contexto

**Las sesiones son independientes**: cada nueva sesión comienza con una ventana de contexto limpia, sin historial de conversaciones previas. La persistencia entre sesiones se apoya en dos mecanismos: **CLAUDE.md** (archivo de reglas del proyecto) y la **memoria automática** (las primeras 200 líneas o 25 KB de `MEMORY.md`, lo que ocurra primero, cargadas automáticamente al iniciar sesión).

```bash
# Reanudación y bifurcación de sesiones
claude --continue              # Reanudar la sesión con el mismo ID
claude --resume                # Igual que arriba
claude --continue --fork-session  # Bifurcar a un nuevo ID manteniendo el historial sin interferencias

# Gestión de contexto
/context                       # Ver el uso actual del contexto
/compact                       # Compactación manual
/compact focus on the API changes  # Compactar con enfoque para conservar contenido específico
/mcp                            # Ver el costo de contexto de los servidores MCP
```

**Trabajo entre ramas:** cada conversación de Claude Code es una sesión vinculada al directorio actual. Al reanudar, solo verás las sesiones de ese directorio. Claude observa los archivos de la rama activa: al cambiar de rama cambian los archivos, pero el historial de conversación se mantiene y Claude sigue recordando lo discutido anteriormente.

Dado que las sesiones están ligadas al directorio, puedes usar **git worktrees** (que crean directorios independientes para distintas ramas) para ejecutar múltiples sesiones de Claude en paralelo.

> hippo: Usar worktrees para trabajar en paralelo resulta muy práctico: en un worktree Claude desarrolla una funcionalidad y en otro corrige un bug, sin interferir entre sí.

**Estrategia de compactación cuando se llena el contexto**: al acercarse al límite de la ventana de contexto, Claude Code la gestiona automáticamente: primero descarta salidas antiguas de herramientas (como registros largos de pruebas) y luego resume las partes iniciales de la conversación, preservando las peticiones del usuario y el código clave. Las reglas persistentes deben guardarse en `CLAUDE.md` en lugar de depender del historial de conversación.

Existen dos formas de controlar qué se conserva al compactar:
1. Añadir una sección `"Compact Instructions"` en `CLAUDE.md` indicando qué debe conservarse durante la compactación
2. Ejecutar `/compact focus on ...` para compactar con foco específico, por ejemplo `/compact focus on the API changes`

Si un único archivo o la salida de una herramienta es demasiado grande y vuelve a llenar el contexto inmediatamente tras cada resumen, Claude Code detiene la compactación automática tras varios intentos y muestra un error (`thrashing error`) para evitar bucles infinitos. Ejecuta `/context` para revisar el uso del contexto y `/mcp` para consultar el consumo de contexto de los servidores MCP.

**Comportamiento de contexto: Skills vs. Subagents:**

| Mecanismo | Comportamiento de contexto | Mejor práctica |
|---|---|---|
| **Skills** | Su descripción se carga al iniciar sesión (unos 100-500 tokens) y su contenido bajo demanda | Configurar `disable-model-invocation: true` para evitar la carga automática |
| **Subagents** | Ventana de contexto independiente, no consume espacio de la conversación principal | Usarlos para aislar tareas grandes (como refactorizar un módulo completo) |

### 2.6 Puntos de control y permisos

Los **puntos de control (checkpoints)** son el botón de «deshacer» de Claude Code: antes de cada edición de archivo se crea automáticamente una instantánea y basta pulsar `Esc` dos veces para volver al punto de control anterior. Sin embargo, ten en cuenta que solo cubren archivos locales: no revierten comandos de shell, operaciones en bases de datos ni llamadas a APIs remotas.

**Cuatro modos de permisos** (pulsa `Shift+Tab` para alternar entre ellos):

| Modo | Edición de archivos | Comandos de shell | Escenario recomendado |
|---|---|---|---|
| **Predeterminado** | Pregunta | Pregunta | Principiantes y proyectos sensibles |
| **Aceptar ediciones automáticamente** | Automático | Ejecuta automáticamente comandos comunes del sistema de archivos como `mkdir` o `mv`; el resto requiere confirmación | Desarrollo diario |
| **Plan Mode** | Prohibido | Prohibido | Planificación de tareas complejas |
| **Modo automático** | Automático | Automático | Vista previa de investigación, alto riesgo |

```json
// .claude/settings.json - permitir comandos específicos sin confirmación
{
  "permissions": {
    "allow": [
      "Bash(npm test)",
      "Bash(git status)",
      "Bash(git diff)"
    ]
  }
}
```

```bash
# Especificar el modo de permisos desde la línea de comandos
claude --permission-mode plan      # Plan Mode
claude --permission-mode accept    # Aceptar ediciones automáticamente
claude --permission-mode default   # Predeterminado
```

La configuración de permisos tiene tres niveles de alcance: nivel de organización (`~/.claude/settings.json`) < nivel de proyecto (`.claude/settings.json`) < línea de comandos (`--permission-mode`), donde el nivel posterior sobrescribe al anterior.

---

## 3. Consejos oficiales de uso

La documentación oficial incorpora una serie de consejos prácticos; estos son los puntos clave que hippo considera más valiosos:

### 3.1 Úsalo de forma conversacional, sin buscar el prompt perfecto

Claude Code es conversacional. No necesitas redactar un prompt perfecto a la primera: expresa lo que buscas e itera para afinarlo. ¿El primer intento no salió bien? No empieces de cero; señala directamente qué falla y Claude lo ajustará. También puedes interrumpir su trabajo en cualquier momento para corregir el rumbo.

### 3.2 Proporciona a Claude criterios de verificación

Claude rinde mucho mejor cuando puede comprobar su propio trabajo. Dale casos de prueba, adjunta capturas de pantalla de la interfaz esperada o define la salida deseada. Esto resulta especialmente eficaz en tareas visuales: comparte una imagen de diseño y pide a Claude que compare su implementación contra ella.

### 3.3 Explora primero, implementa después

En problemas complejos, separa la investigación de la escritura de código. Usa Plan Mode (pulsa `Shift+Tab` dos veces) para analizar primero la base de código, revisa el plan y solo entonces ejecútalo. Este enfoque en dos fases ofrece resultados muy superiores a lanzarse a escribir código de inmediato.

### 3.4 Delega en lugar de microgestionar

Piénsalo como delegar en un compañero competente: aporta contexto y dirección, y confía en que Claude resolverá los detalles. No hace falta indicarle qué archivos leer ni qué comandos ejecutar; Claude lo determinará por sí mismo.

---

## 4. Experiencia práctica de hippo

> hippo: Estos son los problemas reales que he encontrado en la práctica y las recomendaciones que he extraído:

### 4.1 Cuando el contexto se llena, la calidad se desploma

El mayor problema con el que me he topado es «dejarlo trabajar sin parar». Una vez que la ventana de contexto se satura, Claude empieza a olvidar las restricciones iniciales y la calidad de sus respuestas cae de forma evidente.

**Mi solución**: al terminar una funcionalidad grande, ejecuto `/clear` de forma proactiva para reiniciar la sesión. Antes de reiniciar, le pido a Claude que escriba un resumen de progreso en un archivo `.md`, y la nueva sesión continúa a partir de ese archivo. Funciona mucho mejor que forzar una sola sesión larga.

### 4.2 La diferencia en la precisión del prompt

| Prompt vago | Prompt preciso |
|---|---|
| «Optimiza el código» | «Cambia este algoritmo de ordenación O(n²) a O(n log n)» |
| «Corrige el bug» | «Corrige el TypeError en la línea 42 de login.ts, falta comprobar undefined» |
| «Añade una funcionalidad» | «Envía un correo de bienvenida al registrarse un usuario, reutilizando el servicio mailer existente» |

Cuanto más preciso sea tu prompt inicial, menos correcciones necesitarás después.

### 4.3 Explora antes de implementar y usa Plan Mode en operaciones sensibles

Para tareas complejas suelo usar primero Plan Mode para que Claude analice la base de código y proponga un plan; solo tras revisarlo paso a la ejecución. Esto es especialmente crítico cuando intervienen configuraciones de producción, eliminaciones o migraciones de base de datos: recuerda que los puntos de control solo protegen archivos locales, mientras que las operaciones remotas son irreversibles.

---

## 5. Resumen

**Principio fundamental**: da objetivos en lugar de pasos, gestiona bien el contexto y verifica siempre las operaciones sensibles.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Instalar y configurar Claude Code](/es/2026/03/27/ai-tools/official-docs/claude-setup/)
- Siguiente: [Lectura a fondo de la documentación oficial: Mejores prácticas de Claude Code](/es/2026/03/24/ai-tools/official-docs/best-practices/)

---

*Artículo basado en la lectura a fondo de [Cómo funciona Claude Code](https://code.claude.com/docs/es/how-claude-code-works)*

*Última actualización: 2026-04-09*
