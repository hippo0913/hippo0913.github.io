---
title: "Lectura a fondo de la documentación oficial: Cómo recuerda Claude tu proyecto"
date: 2026-03-22 23:00:00
updated: 2026-03-31 15:30:00
tags:
  - Claude Code
  - Contexto y Reglas
categories: [Herramientas de IA]
series: claude-code
series_index: 8
description: "Claude Code cuenta con dos sistemas de memoria: CLAUDE.md (las instrucciones que tú escribes) y la memoria automática (las notas que Claude toma por su cuenta). Entender sus diferencias y cómo usarlos permite que Claude mantenga el conocimiento de tu proyecto y tus preferencias entre sesiones."
cover: /img/covers/claude-workflow.webp
source_url: https://code.claude.com/docs/es/memory
---

> 💬 hippo: Cada sesión de Claude Code comienza con «memoria cero». ¿Quieres que Claude recuerde las convenciones de tu proyecto, tus hábitos de programación y los comandos que usas a diario? Este artículo explica precisamente cómo darle memoria.

---

## Concepto central: dos sistemas de memoria

Claude Code ofrece dos mecanismos de memoria complementarios:

| Característica | Archivos CLAUDE.md | Memoria automática |
|------|---------------|----------|
| **Quién los escribe** | Tú | Claude |
| **Qué contienen** | Instrucciones y reglas | Aprendizajes y patrones |
| **Alcance** | Proyecto, usuario u organización | Cada worktree |
| **Cuándo se cargan** | Se cargan completos en cada sesión | Las primeras 200 líneas de MEMORY.md en cada sesión; los archivos temáticos bajo demanda |
| **Uso típico** | Estándares de código, flujos de trabajo, arquitectura del proyecto | Comandos de compilación, hallazgos de depuración, preferencias detectadas por Claude |
| **Soporte para Subagent** | Lee el CLAUDE.md del proceso principal | Puede mantener su propia memoria automática |

> 💬 hippo: En pocas palabras: **CLAUDE.md es lo que tú le dices a Claude que haga; la memoria automática es lo que Claude aprende por su cuenta**. Ambos funcionan como «contexto» y no como configuración obligatoria: el contenido de CLAUDE.md se entrega a Claude como un mensaje de usuario, no como un prompt del sistema.

<!-- more -->

---

## 1. Archivos CLAUDE.md a fondo

### 1.1 Ubicación de archivos y mecanismo de carga

`CLAUDE.md` puede colocarse en distintas ubicaciones formando una jerarquía de tres niveles:

| Alcance | Ubicación | Propósito | Casos de uso | Con quién se comparte |
|------|------|------|------|----------|
| **Política administrada** | macOS: `/Library/Application Support/ClaudeCode/CLAUDE.md`<br>Linux/WSL: `/etc/claude-code/CLAUDE.md`<br>Windows: `C:\Program Files\ClaudeCode\CLAUDE.md` | Instrucciones gestionadas por TI para toda la organización | Prohibir herramientas específicas, aplicar políticas de seguridad | Todos los usuarios de la organización |
| **Instrucciones del proyecto** | `./CLAUDE.md` o `./.claude/CLAUDE.md` | Arquitectura del proyecto, estándares de código, flujos de trabajo habituales | Estilo de código, comandos de compilación, convenciones de pruebas | Compartido con el equipo mediante git |
| **Instrucciones de usuario** | `~/.claude/CLAUDE.md` | Preferencias personales para todos los proyectos | Hábitos personales de programación, flujos de trabajo preferidos | Solo tú (en todos los proyectos) |

Claude Code **recorre el árbol de directorios hacia arriba** desde el directorio de trabajo actual y carga todos los archivos `CLAUDE.md` que encuentra por el camino. Los `CLAUDE.md` situados en subdirectorios se cargan bajo demanda cuando Claude lee archivos de esos directorios.

**Comportamiento especial de los comentarios HTML**: Los comentarios HTML de bloque (`<!-- ... -->`) se eliminan antes de inyectar el contenido en el contexto de Claude, mientras que los comentarios dentro de bloques de código se conservan. Esto te permite dejar notas para los mantenedores humanos dentro de `CLAUDE.md` sin consumir tokens de la ventana de contexto de Claude:

```markdown
<!-- Nota para lectores humanos; no consume tokens de contexto en Claude -->
<!-- Puedes añadir recordatorios de mantenimiento o TODOs, p. ej.: última actualización 2026-03 -->

## Comandos de compilación
- Desarrollo: `npm run dev`
- Pruebas: `npm test`
```

#### Carga desde otros directorios (bandera `--add-dir`)

La bandera `--add-dir` permite que Claude acceda a directorios adicionales fuera del directorio de trabajo principal, pero por defecto no carga los archivos `CLAUDE.md` de esos directorios. Para cargarlos también, debes definir la siguiente variable de entorno:

```bash
CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1 claude --add-dir ../shared-config
```

> 💬 hippo: La eliminación automática de comentarios HTML es muy práctica. En mi `CLAUDE.md` uso comentarios para anotar cuándo y por qué añadí cada sección: me facilita el mantenimiento sin desperdiciar la ventana de contexto de Claude.

### 1.2 Cómo redactar instrucciones eficaces y organizar reglas

`CLAUDE.md` es **contexto**, no una configuración de cumplimiento forzoso. Se pasa a Claude como un mensaje de usuario; Claude hará todo lo posible por seguirlo, y cuanto más concretas y concisas sean las instrucciones, mayor será el nivel de cumplimiento.

**Cuatro principios clave**:

| Principio | Descripción | Ejemplo |
|------|------|------|
| **Tamaño** | Mantén cada archivo por debajo de 200 líneas | Si es demasiado largo, consume contexto y reduce el grado de cumplimiento |
| **Estructura** | Agrupa las ideas con encabezados y listas | Las secciones organizadas son más fáciles de seguir que bloques densos de texto |
| **Concreción** | Escribe instrucciones específicas y verificables | «Usa sangría de 2 espacios» en lugar de «Formatea bien el código» |
| **Coherencia** | Elimina instrucciones contradictorias | Dos reglas en conflicto hacen que Claude elija cualquiera de forma arbitraria |

#### Sintaxis de importación `@path`

`CLAUDE.md` admite la sintaxis `@path` para importar archivos externos:

```markdown
# Resumen del proyecto
Consulta @README.md para entender el contexto del proyecto
Consulta @package.json para ver los comandos disponibles

# Guías detalladas
- Flujo de Git: @docs/git-workflow.md
- Diseño de API: @docs/api-design.md

# Preferencias personales (no se suben a git)
- @~/.claude/my-preferences.md
```

Características de la importación: admite rutas relativas y absolutas, tiene una profundidad máxima de recursión de 5 niveles y las rutas relativas se resuelven respecto al archivo que contiene la referencia.

#### Gestión por temas con `.claude/rules/`

En proyectos grandes puedes usar el directorio de reglas para organizar las instrucciones por tema y emplear el campo `paths` en el frontmatter para restringir cada regla a rutas de archivo concretas:

```yaml
# .claude/rules/typescript.md
---
paths:
  - "src/**/*.{ts,tsx}"
  - "lib/**/*.ts"
  - "tests/**/*.test.ts"
---

# Reglas de desarrollo en TypeScript
- Todas las funciones públicas deben tener comentarios JSDoc
- Usar comprobación estricta de nulos (strict null checks)
```

**Ejemplos de coincidencia de patrones glob**:

| Patrón | Archivos que coinciden |
|------|----------|
| `**/*.ts` | Todos los archivos TypeScript en cualquier directorio |
| `src/**/*` | Todos los archivos dentro del directorio `src/` |
| `*.{ts,tsx}` | Archivos `.ts` y `.tsx` en el directorio actual (expansión de llaves) |
| `src/**/*.{ts,tsx}` + `tests/**/*.test.ts` | Combinación de múltiples patrones para cubrir varios directorios |

> 💬 hippo: Limitar el alcance con `paths` es fundamental para reducir el ruido en el contexto. Por ejemplo, en un proyecto que mezcla frontend y backend, restringir las reglas de TypeScript a `src/**` evita desperdiciar contexto cuando estás editando archivos de Python.

#### Reglas a nivel de usuario y enlaces simbólicos

Las reglas dentro de `~/.claude/rules/` se aplican a todos los proyectos en tu máquina y se cargan antes que las reglas del proyecto (las reglas del proyecto tienen mayor prioridad). El directorio `.claude/rules/` también admite enlaces simbólicos, lo que permite mantener un conjunto compartido de reglas y enlazarlo en varios proyectos.

### 1.3 Gestión en equipos grandes

En entornos de equipo y empresa, conviene tener clara la separación de responsabilidades entre «Configuración administrada» (*Managed Settings*) y «CLAUDE.md administrado»:

| Responsabilidad | Configuración administrada (Managed Settings) | CLAUDE.md administrado |
|------|---------------------------|----------------|
| **Naturaleza** | Restricciones técnicas obligatorias | Guías y recomendaciones de comportamiento |
| **Uso típico** | Bloquear herramientas concretas, restringir permisos, forzar proxies | Estilo de código, flujos de trabajo, estándares de arquitectura |
| **¿Se puede excluir?** | Gestionado por TI | No se puede excluir (garantiza que las normas de la organización se apliquen siempre) |
| **Método de configuración** | Distribuido mediante herramientas de gestión empresarial | Colocado como archivo a nivel de sistema |

> 💬 hippo: El `CLAUDE.md` administrado no puede excluirse mediante `claudeMdExcludes`; es un mecanismo de seguridad intencionado para garantizar que los requisitos de cumplimiento de la organización permanezcan siempre activos para Claude.

#### Excluir archivos CLAUDE.md irrelevantes

En un monorepo puede que necesites excluir los `CLAUDE.md` de otros equipos. `claudeMdExcludes` se combina entre niveles, pero conviene definirlo en `.claude/settings.local.json` para mantener las exclusiones en local sin afectar la configuración del resto del equipo:

```json
{
  "claudeMdExcludes": [
    "**/monorepo/CLAUDE.md",
    "/home/user/monorepo/other-team/.claude/rules/**"
  ]
}
```

---

## 2. Memoria automática a fondo

### 2.1 Funcionamiento y almacenamiento

La memoria automática permite que Claude **decida por sí mismo qué vale la pena recordar**: comandos de compilación, trucos de depuración, decisiones de arquitectura o preferencias sobre las que lo hayas corregido. Claude no guarda recuerdos en todas las sesiones; solo escribe cuando detecta información relevante que conviene conservar.

**Estructura de almacenamiento**:

```text
~/.claude/projects/<project>/memory/
├── MEMORY.md          # Archivo índice: se cargan las primeras 200 líneas en cada sesión
├── debugging.md       # Notas de depuración
├── api-conventions.md # Convenciones de API
└── patterns.md        # Patrones de código detectados
```

Puntos clave:

- **Las primeras 200 líneas de `MEMORY.md`** se cargan al inicio de cada conversación; los archivos temáticos se leen bajo demanda.
- La ruta `<project>` se basa en el repositorio git, por lo que **todos los worktrees de un mismo repositorio comparten la memoria**.
- La memoria automática es **local a tu máquina** y no se sincroniza por git; si cambias de máquina, Claude tendrá que volver a aprender tus preferencias.
- `autoMemoryDirectory` no acepta configuración a nivel de proyecto (`.claude/settings.json`), por motivos de seguridad, para impedir que un proyecto compartido redirija la escritura de memoria hacia ubicaciones sensibles.

Si necesitas personalizar el directorio de memoria, solo puedes configurarlo a nivel de política, local o de usuario:

```json
// ~/.claude/settings.local.json (configuración local)
{
  "autoMemoryEnabled": true,
  "autoMemoryDirectory": "~/my-custom-memory-dir"
}
```

> 💬 hippo: Cuando veas «Writing memory» o «Recalled memory» en la interfaz, significa que Claude está actualizando o consultando sus archivos de memoria.

### 2.2 Parámetros de configuración y el comando `/memory`

| Parámetro | Niveles de configuración | Valor predeterminado | Descripción |
|--------|----------|--------|------|
| `autoMemoryEnabled` | Usuario, local, proyecto | `true` | Activa o desactiva la memoria automática; también puede deshabilitarse con la variable de entorno `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` |
| `autoMemoryDirectory` | Política, local, usuario | `~/.claude/projects/<project>/memory/` | Directorio donde se guardan los archivos de memoria automática; **no admite configuración a nivel de proyecto** |
| `claudeMdExcludes` | Política, usuario, proyecto, local | `[]` | Array de patrones glob para excluir archivos `CLAUDE.md`; se combina entre niveles y nunca excluye la política administrada |

Al ejecutar el comando `/memory` puedes:

- **Listar los archivos `CLAUDE.md` y de reglas cargados**: comprobar qué archivos están activos.
- **Activar o desactivar la memoria automática**: encenderla o apagarla temporalmente.
- **Abrir la carpeta de memoria**: explorar y editar directamente los archivos de memoria.

**«Pedirle a Claude que recuerde algo» vs. «añadirlo a `CLAUDE.md`»**: son dos acciones distintas. Decirle a Claude «recuerda esto» guarda el dato en la memoria automática (las notas propias de Claude), mientras que decirle «añade esto a `CLAUDE.md`» lo escribe en el archivo de instrucciones (tus reglas). La primera la mantiene Claude por su cuenta; la segunda constituye una instrucción explícita.

> 💬 hippo: Si quieres ver qué ha guardado la memoria automática, ejecuta `/memory` y abre la carpeta de memoria para revisarla. De vez en cuando entro a borrar entradas erróneas u obsoletas para mantener alta la calidad de la memoria.

---

## 3. Solución de problemas y comparativa

### 3.1 Referencia rápida de problemas frecuentes

**Claude no sigue mi `CLAUDE.md`**

Pasos de diagnóstico:

1. Ejecuta `/memory` para confirmar que el archivo se ha cargado.
2. Verifica que el archivo esté en la ubicación correcta (la raíz del proyecto o el directorio `.claude/`).
3. Haz las instrucciones más concretas: «Usa sangría de 2 espacios» funciona mucho mejor que «Formatea muy bien el código».
4. Revisa si hay instrucciones contradictorias: dos reglas opuestas harán que Claude escoja una al azar.

**No sé qué ha guardado la memoria automática**

Ejecuta `/memory`, elige abrir la carpeta de memoria y revisa directamente `MEMORY.md` junto con los archivos temáticos. Si encuentras contenido desactualizado, bórralo manualmente.

**`CLAUDE.md` es demasiado grande**

- Mueve el contenido detallado a archivos independientes e impórtalos con `@path`.
- Usa `.claude/rules/` para separar las reglas por tema y combínalo con `paths` en el frontmatter para acotar su alcance.
- Objetivo: mantener cada archivo por debajo de 200 líneas.

**Las instrucciones desaparecen tras ejecutar `/compact`**

`CLAUDE.md` se vuelve a cargar desde el disco después de `/compact`, por lo que **sobrevive íntegramente a la compactación**. Si una instrucción desapareció, significa que solo se mencionó durante la conversación y nunca se guardó en el archivo. Solución: pídele explícitamente a Claude «escribe esto en `CLAUDE.md`».

#### `--append-system-prompt`: cumplimiento a nivel de prompt del sistema

Si necesitas que Claude cumpla ciertas instrucciones de forma **estricta** (en lugar de «en la medida de lo posible»), puedes usar la bandera `--append-system-prompt`. Esta opción añade el contenido directamente al prompt del sistema y es ideal para scripts y automatización:

```bash
# Forzar un estilo de código específico en scripts de CI
claude --append-system-prompt "Todo el código generado debe usar sangría de 4 espacios"

# Forzar el formato de salida en tareas automatizadas
claude --append-system-prompt "La salida debe estar en formato JSON, sin incluir markdown"
```

**Comparativa de escenarios de uso**:

| Método | Mecanismo de aplicación | Nivel de cumplimiento | Escenarios recomendados |
|------|----------|----------|----------|
| `CLAUDE.md` | Se entrega como mensaje de usuario | Cumplimiento orientado (lo sigue en lo posible) | Normas del proyecto, estándares de código, flujos de trabajo diarios |
| `--append-system-prompt` | Se añade al prompt del sistema | Más estricto | Scripts de CI/CD, tareas automatizadas, restricciones obligatorias |

> 💬 hippo: `--append-system-prompt` debe pasarse en **cada invocación**, por lo que encaja mucho mejor en scripts y flujos automatizados que en el uso interactivo diario. Para el día a día, `CLAUDE.md` resulta mucho más cómodo.

---

## 4. Resumen de mejores prácticas

| Escenario | Práctica recomendada |
|------|----------|
| Proyecto nuevo | Crea primero `CLAUDE.md` con los comandos de compilación y la estructura de directorios |
| Colaboración en equipo | Escribe las convenciones del proyecto en `./CLAUDE.md` y compártelo mediante git |
| Preferencias personales | Guárdalas en `~/.claude/CLAUDE.md` para que se apliquen a todos tus proyectos |
| Proyectos grandes | Organiza por temas en `.claude/rules/` y limita el alcance con `paths` |
| Monorepo | Usa `claudeMdExcludes` para excluir archivos de otros equipos |
| Depuración de problemas | Ejecuta `/memory` para comprobar qué archivos se han cargado |
| Notas para humanos | Usa comentarios HTML dentro de `CLAUDE.md` sin consumir contexto de Claude |
| Cumplimiento estricto | Usa `--append-system-prompt` en scripts y automatizaciones |

---

**`CLAUDE.md` es el «manual del empleado» que le entregas a Claude, mientras que la memoria automática es su propio «cuaderno de notas»**: combinar ambos hace que Claude te entienda cada vez mejor con el uso.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Flujos de trabajo comunes](/es/2026/03/25/ai-tools/official-docs/common-workflows/)
- Siguiente: [Lectura a fondo de la documentación oficial: Agent Skills (extensión de habilidades)](/es/2026/03/21/ai-tools/official-docs/skills/)

---

*Artículo basado en la lectura a fondo de [Cómo recuerda Claude tu proyecto](https://code.claude.com/docs/es/memory)*

*Última actualización: 2026-03-31*
