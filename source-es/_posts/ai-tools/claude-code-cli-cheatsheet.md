---
title: Guía rápida práctica de la CLI de Claude Code
date: 2026-04-03 15:33:45
updated: 2026-04-03 15:33:45
tags:
  - Claude Code
  - Flujo de Trabajo e Introducción
categories:
  - Herramientas de IA
series: claude-code
series_index: 29
description: Guía rápida de comandos CLI de Claude Code organizada en 8 escenarios para copiar y usar al instante en desarrollo diario, automatización con scripts e integración en CI/CD. Basada en la versión 2.1.91.
cover: /img/covers/claude-core.webp
---

> 💬 hippo: Esta es una guía rápida de comandos CLI organizada por escenarios. Cuando te surja una necesidad concreta, ve directo al escenario correspondiente y copia el comando. Si quieres entender a fondo cómo funciona cada parámetro, consulta [Lectura a fondo de la documentación oficial: Referencia de la CLI](/es/2026/03/04/ai-tools/official-docs/cli-reference/). Basada en Claude Code **2.1.91**.

---

<!-- more -->

## 1. Desarrollo diario: cinco formas de iniciarlo

Abre la terminal para programar y elige el modo de inicio según lo que necesites:

```bash
# 1. Conversación libre para explorar el código
claude

# 2. Iniciar con una pregunta directa al grano
claude "Analiza el módulo de autenticación de este proyecto"

# 3. Continuar la conversación anterior
claude -c

# 4. Reanudar una sesión específica (requiere haberla nombrado antes con -n)
claude -r "auth-refactor" "Continúa completando el módulo de autenticación"

# 5. Consulta rápida y salir
claude -p "¿Qué hace esta función?"
```

> **Buen hábito**: asigna un nombre a las sesiones importantes con `-n` para retomarlas fácilmente después con `-r`. Por ejemplo, `claude -n "auth-refactor"`.

---

## 2. Control de profundidad de razonamiento y selección de modelo

Cada tarea requiere un nivel distinto de esfuerzo analítico: usa un modelo rápido en consultas simples para ahorrar tokens y reserva un modelo potente para decisiones complejas donde prima la calidad.

```bash
# Consulta simple, respuesta rápida
claude -p --effort low "¿Es razonable el nombre de esta variable?"

# Desarrollo diario (nivel predeterminado)
claude --effort medium

# Refactorización compleja, razonamiento profundo
claude --effort high "Refactoriza el módulo de autenticación asegurando retrocompatibilidad"

# Máximo razonamiento, con Opus al límite
claude --model opus --effort max "Analiza el plan de división de este microservicio"
```

| Nivel de `effort` | Escenario recomendado | Descripción |
|------------|---------|------|
| `low` | Preguntas rápidas, sugerencias de nombres | Rápido y ahorra tokens |
| `medium` | Desarrollo diario | Valor predeterminado |
| `high` | Refactorización, diseño de arquitectura | Razonamiento profundo |
| `max` | Decisiones críticas | Solo compatible con el modelo Opus |

---

## 3. Control de permisos: reduce las confirmaciones

¿Te interrumpen constantemente los avisos de confirmación de permisos en desarrollo local? Elige la estrategia que mejor se ajuste a tu escenario.

```bash
# Preautorizar operaciones de solo lectura para evitar confirmaciones en el desarrollo diario
claude --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" "Glob" "Grep"

# Modo de revisión de solo lectura, prohíbe editar archivos
claude --disallowedTools "Edit" "Write" "Bash(npm publish *)"

# Modo Plan: solo observar sin modificar, proponer el plan primero
claude --permission-mode plan

# Totalmente automático (¡solo para entornos controlados como Docker/CI!)
claude --permission-mode bypassPermissions -p "Renombrar archivos por lotes"
```

> **Aviso de seguridad**: `bypassPermissions` omite todas las confirmaciones de seguridad; úsalo únicamente en entornos aislados (sandbox).

---

## 4. Integración en scripts: incorpóralo a tu cadena de herramientas

Para invocar a Claude desde scripts de shell, `Makefile` o `npm scripts`, la clave está en usar `-p` para obtener una salida no interactiva.

```bash
# Entrada por pipe + salida JSON para facilitar el análisis con jq
cat error.log | claude -p "Analiza la causa raíz" --output-format json | jq '.result'

# Limitar turnos y presupuesto para evitar ejecuciones descontroladas
claude -p --max-turns 3 --max-budget-usd 1.00 "Revisa este código"

# Salida estructurada, restringiendo el formato con JSON Schema
claude -p --json-schema '{
  "type": "object",
  "properties": {
    "score": {"type": "number"},
    "issues": {"type": "array", "items": {"type": "string"}}
  },
  "required": ["score", "issues"]
}' "Evalúa la calidad del código"

# Modo bare: omite hooks/plugins/MCP para un inicio más rápido
claude --bare -p "Genera el commit message"
```

| Formato de salida | Uso | Descripción |
|---------|------|------|
| `text` | Visualización en terminal | Predeterminado, legible para humanos |
| `json` | Procesamiento programático | Resultado completo, fácil de extraer con `jq` |
| `stream-json` | Streaming en tiempo real | Se procesa a medida que se genera; ideal para salidas largas |

---

## 5. CI/CD: plantilla completa de comandos

Al ejecutar Claude en GitHub Actions o GitLab CI, los requisitos esenciales son: cero interacción, mecanismos de respaldo y capacidad de reintento.

```bash
# Plantilla de comando dedicada para CI (lista para copiar)
claude -p \
  --output-format json \
  --max-turns 5 \
  --max-budget-usd 5.00 \
  --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" \
  --fallback-model sonnet \
  "Revisa la calidad del código y genera un informe en JSON"
```

Explicación línea por línea:
- `-p`: modo no interactivo; finaliza al terminar la ejecución
- `--output-format json`: salida estructurada, fácil de procesar en CI
- `--max-turns 5`: máximo de 5 rondas de invocación de herramientas para evitar bucles infinitos
- `--max-budget-usd 5.00`: límite de presupuesto de 5 dólares para evitar gastos descontrolados
- `--allowedTools`: preautoriza herramientas de solo lectura para evitar confirmaciones interactivas
- `--fallback-model sonnet`: cambia automáticamente a Sonnet si Opus está sobrecargado

**Comprobaciones previas**:

```bash
# Verificar estado de sesión (código de salida 0 = sesión iniciada)
claude auth status

# Comprobación de estado (health check)
claude doctor

# Inyectar configuración MCP en entorno CI (modo estricto, solo carga la configuración especificada)
claude -p --mcp-config ./ci-mcp.json --strict-mcp-config "query"
```

---

## 6. Desarrollo paralelo: Worktree

Cuando trabajas en varias tareas a la vez (desarrollo de una funcionalidad + corrección urgente), necesitas entornos aislados que no interfieran entre sí.

```bash
# Abrir un worktree aislado para desarrollar una nueva funcionalidad
claude --worktree feature-auth

# Abrir otro para corregir un bug
claude --worktree hotfix-123

# Sin especificar nombre, se genera automáticamente
claude --worktree

# Añadir contexto de directorio adicional (por ejemplo, librerías compartidas)
claude --worktree feature-auth --add-dir ../shared-libs
```

> **Nota**: cada worktree es un directorio independiente, por lo que deberás volver a instalar las dependencias del proyecto.

---

## 7. Personalización del comportamiento: prompt del sistema y MCP

Adapta Claude a un estilo de trabajo concreto o conéctalo con herramientas externas.

```bash
# Anexar estándares de codificación (recomendado, conserva las capacidades integradas)
claude --append-system-prompt "Always use TypeScript strict mode"

# Cargar normas del equipo desde un archivo
claude --append-system-prompt-file ./team-conventions.md

# Especificar archivo de configuración MCP
claude --mcp-config ./mcp-servers.json

# Modo estricto: usar solo el MCP especificado e ignorar otras configuraciones
claude --mcp-config ./mcp.json --strict-mcp-config "query"

# Cargar un plugin local para pruebas
claude --plugin-dir ./my-plugin
```

> **Añadir frente a reemplazar**: `--append-system-prompt` conserva las capacidades integradas de Claude Code y es la opción recomendada. `--system-prompt` reemplaza por completo el prompt del sistema; úsalo con precaución.

---

## 8. Depuración y diagnóstico de incidencias

Cuando un comando no funciona, la salida no es la esperada o necesitas inspeccionar los detalles internos.

```bash
# Ver el proceso de razonamiento completo
claude --verbose

# Modo depuración para ver la comunicación API subyacente (filtrable por categoría)
claude --debug -p "test"
claude --debug "api,hooks" -p "test"

# Escribir registros (logs) de depuración en un archivo
claude --debug-file ./claude-debug.log -p "test"

# Comprobación de estado (verifica actualizaciones automáticas, servidores MCP, etc.)
claude doctor

# Consultar estado de autenticación
claude auth status
```

| Comando | Qué permite ver |
|------|--------|
| `--verbose` | El proceso completo de razonamiento y las invocaciones de herramientas de Claude |
| `--debug` | Peticiones y respuestas de la API subyacente y ejecución de Hooks |
| `claude doctor` | Estado del actualizador automático y de los servidores MCP |
| `claude auth status` | Estado de inicio de sesión y método de autenticación |

---

## Resumen

Tabla de referencia rápida para todos los escenarios:

| Escenario | Comandos clave |
|------|---------|
| Desarrollo diario | `claude` / `claude -c` / `claude -p` |
| Control de profundidad | `--effort` / `--model` |
| Control de permisos | `--allowedTools` / `--permission-mode` |
| Integración en scripts | `-p` + `--output-format json` |
| CI/CD | Plantilla de comando + `--fallback-model` |
| Desarrollo paralelo | `--worktree` |
| Personalización del comportamiento | `--append-system-prompt` / `--mcp-config` |
| Depuración y diagnóstico | `--verbose` / `--debug` / `claude doctor` |

Para conocer a fondo cada parámetro y consultar la lista completa, revisa [Lectura a fondo de la documentación oficial: Referencia de la CLI](/es/2026/03/04/ai-tools/official-docs/cli-reference/).

---

*Basado en Claude Code 2.1.91.*

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Scheduled Tasks - Ejecutar prompts de forma programada](/es/2026/03/27/ai-tools/official-docs/scheduled-tasks/)
- Siguiente: [Claude Code Hooks en práctica: notificaciones automáticas al finalizar tareas](/es/2026/03/25/ai-tools/claude-code-hooks-practice/)
