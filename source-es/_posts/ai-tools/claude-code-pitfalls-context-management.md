---
title: "Qué hacer cuando se llena el contexto: guía de supervivencia para tareas largas en Claude Code"
date: 2026-04-07 12:30:00
updated: 2026-04-07 12:30:00
tags:
  - Claude Code
  - Contexto y Reglas
categories:
  - Herramientas de IA
series: claude-code-advanced
series_index: 2
description: "El desbordamiento de contexto es el modo de fallo más frecuente en tareas complejas. 3 señales de alerta y 3 estrategias prácticas para mantener la calidad de salida de Claude Code en tareas largas."
cover: /img/covers/claude-workflow.webp
---

Una vez usé Claude Code para reescribir por lotes 20 documentos. Al llegar al quinto archivo en orden secuencial, empezó a escribir contenido del archivo A en el archivo B y ejecutaba sin dudar operaciones prohibidas de forma explícita en `CLAUDE.md`. No es que Claude se hubiera vuelto más torpe: la ventana de contexto se había llenado y las instrucciones y convenciones iniciales habían sido desplazadas por el contenido nuevo.

La ventana de contexto (Context Window) funciona como una mesa de tamaño fijo: cada mensaje de la conversación y cada archivo leído ocupa espacio. Cuantas más cosas se acumulan sobre la mesa, más fácil es que lo nuevo empuje fuera lo antiguo. Cuando Claude pierde las convenciones clave del proyecto, la calidad de salida se desploma.

Este artículo resuelve un problema concreto: **cómo mantener la calidad de salida de Claude Code en tareas largas**. El recorrido sigue cuatro pasos: detectar las señales de desbordamiento → aplicar tres niveles de estrategias de respuesta → diseñar medidas preventivas → revisar un análisis post-mortem real.

<!-- more -->

---

## Tres señales de alerta y cómo diagnosticarlas

El desbordamiento de contexto no ocurre de golpe; antes muestra tres señales muy claras. Cuanto antes las detectes, menor será el coste de recuperación.

### Señal 1: Claude empieza a repetir operaciones

Vuelve a buscar un archivo que acaba de buscar o vuelve a corregir un bug que acaba de resolver. Esto indica que su memoria sobre «lo que acaba de hacer» empieza a difuminarse y solo puede comprobar el estado volviendo a explorar.

### Señal 2: Ignora las reglas de CLAUDE.md

En `CLAUDE.md` está especificado que «las respuestas de error deben usar un formato unificado», pero de repente empieza a devolver otro formato distinto. No se trata de desobediencia deliberada: el contenido de `CLAUDE.md` ha quedado desplazado hacia el borde del contexto y ha perdido prioridad.

### Señal 3: Confunde el contenido de los archivos

Los cambios pensados para el archivo A terminan escritos en el archivo B. Es el síntoma clásico de saturación de contexto y demuestra que ya no logra separar con precisión el contexto de cada archivo.

**Cómo comprobar el uso del contexto**: escribe `/context` dentro de Claude Code para ver el porcentaje ocupado actualmente. A partir del 70 % conviene ponerse en alerta.

| Señal | Manifestación concreta | Gravedad | Respuesta recomendada |
|------|---------|---------|---------|
| Operaciones repetidas | Ejecuta la misma búsqueda o edición dos veces | Media | Basta con `/clear` + una descripción concisa para recuperarse |
| Reglas ignoradas | Incumple convenciones explícitas de `CLAUDE.md` | Alta | Reinicio obligatorio, reforzando las reglas clave en el prompt |
| Confusión entre archivos | Escribe contenido del archivo A en el archivo B | Crítica | Detener de inmediato y reiniciar con un archivo de progreso |

---

## Estrategias de respuesta: tres niveles de solución, de ligero a profundo

### Estrategia 1: Reinicio ligero — `/clear` + descripción concisa

Escenario recomendado: desbordamiento simple de contexto en una tarea con pocos pasos.

```bash
# Paso 1: limpiar el contexto
/clear

# Paso 2: en la nueva sesión, describir en una o dos frases el estado actual y el siguiente objetivo
# No repitas toda la conversación anterior; indica solo "dónde estamos" + "qué sigue"
```

Plantilla de prompt para retomar el trabajo:

```text
Estado actual: la API CRUD de Device está terminada y todas las pruebas pasan.
Convenciones del proyecto: consulta CLAUDE.md.
Siguiente paso: implementa un CRUD equivalente para el modelo SensorData siguiendo la estructura de Device.
```

**Clave**: Claude leerá automáticamente los detalles que necesite desde los archivos de código; solo hace falta indicarle el punto de partida y la dirección.

### Estrategia 2: Reinicio con archivo de progreso

Escenario recomendado: tareas multipaso donde los pasos tienen dependencias entre sí.

Primero diseña un archivo de progreso en formato JSON:

```json
{
  "task": "Reescribir la serie de documentación oficial",
  "total": 20,
  "completed": ["overview.md", "quickstart.md", "setup.md"],
  "in_progress": "best-practices.md",
  "failed": {
    "hooks.md": "Archivo truncado, requiere reprocesamiento"
  }
}
```

Tras cada `/clear`, pide a Claude en la nueva sesión que lea el archivo de progreso para reanudar desde el punto exacto:

```text
Lee .claude/scoring/progress/official-doc.json y continúa con el siguiente archivo pendiente.
Actualiza el archivo de progreso al completar cada archivo.
```

**Clave**: el archivo de progreso es legible por máquina, de modo que Claude retoma el punto de control exacto sin omitir ni duplicar trabajo.

### Estrategia 3: División completa y reinicio por fases

Escenario recomendado: tareas inherentemente complejas que simplemente no caben en una sola sesión.

Principio de división: separar por capas y asignar una sesión independiente a cada una:

```text
Sesión 1: analizar la estructura del módulo y escribir el plan de refactorización en REFACTOR-PLAN.md
Sesión 2: leer REFACTOR-PLAN.md y refactorizar la capa de datos
Sesión 3: leer REFACTOR-PLAN.md y refactorizar la capa de negocio
Sesión 4: leer REFACTOR-PLAN.md y actualizar las pruebas
```

Plantilla de prompt para cada subsesión:

```text
Esta es la tarea de refactorización de {proyecto}, paso {N}/{Total}.
Archivo de plan: {PLAN_FILE}
Estado del paso anterior: {resumen breve}
Objetivo de este paso: {objetivo concreto}
Al terminar, actualiza el estado del paso correspondiente en el archivo de plan.
```

---

## Diseño preventivo: evita que el contexto se desborde

Las estrategias de respuesta apagan incendios; el diseño preventivo ataca la causa raíz.

### Métodos prácticos para dividir tareas

Tres niveles de granularidad para elegir según el caso:

- **Dividir por capas**: capa de datos → capa de negocio → capa de interfaz → pruebas; ideal para refactorizaciones de módulos
- **Dividir por archivos**: tocar solo 2 o 3 archivos por sesión; ideal para correcciones de formato a gran escala
- **Dividir por funcionalidad**: implementar una sola funcionalidad por sesión; ideal para desarrollo de requisitos

### Uso detallado del parámetro `max-turns`

Establece un límite de turnos al lanzar la tarea para controlar de forma estricta el consumo de contexto:

```bash
# Cambio pequeño en un solo archivo: 3-5 rondas bastan (--max-turns requiere el modo no interactivo -p)
claude -p --max-turns 5 "Corrige la excepción de puntero nulo en login.js"

# Tarea mediana: 10 rondas
claude -p --max-turns 10 "Añade eliminación lógica (soft delete) al modelo Device"

# Tarea compleja: 15 rondas; si se excede, la tarea debe dividirse
claude -p --max-turns 15 "Refactoriza la capa de datos del módulo user"
```

Si la tarea no se completa dentro del límite de turnos fijado, la señal es que conviene dividirla, no darle más turnos.

### Aislamiento de tareas por lotes con Subagent

Las tareas por lotes (modificar 20 archivos o procesar 10 módulos) son las que más rápido saturan el contexto. Usa Subagent para aislar cada subtarea en su propia ventana de contexto independiente:

> Usa Subagent en paralelo para corregir el formato de cada archivo Markdown en `source/_posts/`. Cada Subagent procesa un único archivo.

Cada Subagent dispone de su propia ventana de contexto independiente y no interfiere con los demás.

**Puntos a tener en cuenta**:
- Los Subagent no comparten estado directamente entre sí; deben intercambiar información mediante archivos
- Cada subtarea debe ser lo suficientemente independiente y carecer de dependencias complejas entre archivos
- Es ideal para operaciones mecánicas como corrección de formato o renombrado masivo

| Medida preventiva | Escenario recomendado | Parámetro o método clave |
|---------|---------|-------------|
| División por capas | Refactorización de módulos | Una capa por sesión, conectadas mediante un archivo de plan |
| División por archivos | Corrección de formato, reemplazos masivos | 2-3 archivos por sesión |
| División por funcionalidad | Desarrollo de requisitos | Una funcionalidad por sesión |
| `max-turns` | Todas las tareas medianas y grandes | 5/10/15, según la complejidad |
| Subagent | Operaciones mecánicas por lotes | Cada subtarea aislada, coordinadas mediante archivos |

---

## Análisis post-mortem: reescritura por lotes de 20 documentos

Este caso proviene de un proyecto real mío: usar Claude Code para reescribir por lotes 20 borradores de traducción de documentación oficial del blog.

### Problema: saturación de contexto al llegar al 5.º documento en secuencia

Al principio procesé todo en una sola sesión de forma secuencial: leer el original → reescribir según los criterios de evaluación → autoverificar → pasar al siguiente. Al llegar al quinto documento, Claude empezó a olvidar los criterios de evaluación, ignoró los requisitos de formato de `CLAUDE.md` y el uso de contexto superó el 90 %.

### Evolución de la solución: tres iteraciones

**Versión 1: sesión única + reinicio manual**

Ejecutaba `/clear` cada 5 documentos e indicaba manualmente a Claude desde cuál continuar. El problema era tener que volver a describir los criterios de evaluación en cada reinicio, con el consiguiente riesgo de omisiones.

**Versión 2: reanudación desde punto de control con archivo de progreso**

Diseñé un archivo de progreso en JSON (con la misma estructura de la Estrategia 2 anterior) y, tras cada reinicio, hacía que Claude leyera el archivo para retomar el punto exacto. Supuso una mejora notable, pero alrededor del documento 15 procesar 5 archivos en una misma sesión seguía provocando saturación.

**Versión 3: orquestador + Subagent en paralelo (solución final)**

La arquitectura definitiva quedó así:

```bash
# Orquestador (Orchestrator): la sesión principal solo coordina, no procesa artículos individuales
# Leer archivo de progreso → lanzar Subagent → verificar resultado → actualizar progreso

# Un Subagent independiente por cada artículo
claude -p --max-turns 20 "Según el estándar .claude/scoring/profiles/official-doc.yaml,
reescribe source/_posts/ai-tools/official-docs/hooks.md.
Al finalizar, actualiza el estado en .claude/scoring/progress/official-doc.json."
```

Idea central: la sesión principal solo orquesta y no toca el contenido de los archivos. Cada Subagent procesa un único artículo con su propia ventana de contexto íntegra y sin interferencias mutuas. Con este enfoque en paralelo para los 20 artículos, la tasa de éxito al primer intento pasó del 60 % a más del 95 %.

---

## Resumen y tabla de referencia rápida para gestionar el contexto

| Complejidad de la tarea | Escenario típico | Estrategia recomendada | Acción clave |
|-----------|---------|---------|---------|
| Simple (1-3 turnos) | Corrección de bug en un solo archivo | Sin manejo especial | Ejecución normal |
| Media (5-10 turnos) | Desarrollo de una funcionalidad, cambios de configuración | Límite `max-turns` | `claude -p --max-turns 10` |
| Compleja (10-20 turnos) | Refactorización de módulos, cambios multiarchivo | División + archivo de progreso | Dividir por capas/funcionalidades y enlazar con archivo de progreso |
| Por lotes (20+ subtareas) | Reescritura masiva, escaneo completo del proyecto | Orquestador + Subagent | Contexto independiente por cada subtarea |

Recuerda tres acciones clave:

1. **Vigila las señales de alerta**: operaciones repetidas, reglas ignoradas o confusión entre archivos; en cuanto aparezca cualquiera, actúa de inmediato
2. **Reinicia de forma proactiva**: cuando `/context` marque un 70 %, reinicia con `/clear` o un archivo de progreso en lugar de esperar al 90 %
3. **Diseña de forma preventiva**: divide tareas grandes en sesiones pequeñas y usa Subagent en tareas por lotes para controlar el consumo de contexto desde el principio

---

## Navegación de la serie

- Índice: [Claude Code en Producción · Índice de la Serie](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Anterior: [Fallos reales con Claude Code: los momentos que me sacaron de quicio](/es/2026/04/07/ai-tools/claude-code-pitfalls-common-mistakes/)
- Siguiente: [7 antipatrones al escribir CLAUDE.md](/es/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/)
