---
title: "SOP diario con Claude Code: mi procedimiento operativo estándar"
date: 2026-04-07 14:00:00
updated: 2026-04-07 14:00:00
tags:
  - Claude Code
  - Flujo de Trabajo e Introducción
categories:
  - Herramientas de IA
series: claude-code-advanced
series_index: 6
description: "Desde que inicio una tarea hasta el commit final, sigo un procedimiento operativo estándar. Ya no tengo que pensar qué hacer a continuación: solo sigo el flujo."
cover: /img/covers/claude-workflow.webp
---

La semana pasada, mientras escribía un nuevo artículo en el proyecto de mi blog, Claude Code decidió por su cuenta modificar también las etiquetas de otras tres entradas porque consideró que «las etiquetas no eran lo bastante uniformes». Cuando ejecuté `git diff`, los cambios estaban repartidos en cuatro archivos, mientras que el archivo que realmente quería editar solo tenía una línea modificada.

No es que Claude no sea capaz; el problema fue que no le puse suficientes restricciones. A partir de entonces empecé a consolidar un procedimiento operativo estándar (SOP) que integra en un único flujo continuo las técnicas de prompting, el criterio de confianza y las lecciones aprendidas de los artículos anteriores. Siguiendo este proceso, la tasa de fallos se redujo a menos de la mitad.

<!-- more -->

---

## Al iniciar una tarea: 3 pasos

Cada vez que abro Claude Code para empezar una nueva tarea, sigo siempre estos tres pasos. Toman menos de un minuto, pero ahorran horas de depuración.

### 1. Confirmar el directorio

Cuando trabajas en varios proyectos en paralelo, este es el error más fácil de cometer: crees que estás editando el backend de una API, pero en realidad estás modificando el tema del blog.

```bash
# Hazlo hábito: el primer comando siempre debe ser este
pwd
# /home/user/workspace/projects/l4_cloud/backend
```

Si el directorio no es el correcto, muévete con `cd` al proyecto adecuado o abre una nueva ventana de terminal. Nunca empieces a trabajar en el directorio equivocado: Claude modificará el proyecto incorrecto con total obediencia.

### 2. Definir el objetivo en una sola frase

La diferencia de resultados entre un buen prompt y uno deficiente es abismal:

```bash
# Mal ejemplo: ambiguo y con múltiples objetivos
claude "Optimiza un poco la experiencia de usuario"

# Buen ejemplo: claro, único y con límites definidos
claude "Añade un cuadro de búsqueda a la página de lista de usuarios con búsqueda difusa por nombre y correo, tomando como referencia el componente de paginación existente"
```

La regla fundamental es: **qué hacer** + **hasta qué alcance** + **qué referencia usar**. Cuando estos tres elementos están claros, Claude deja de improvisar.

### 3. Hacer que Claude lea el código antes de editar

Saltarme este paso es el error que más veces he cometido. Si Claude empieza a escribir código sin revisar antes la implementación actual, terminará reinventando la rueda o modificando partes que no debería tocar.

```bash
# Si vas a modificar código existente, la primera instrucción siempre debe ser así
claude "Primero revisa la implementación actual de la lista de usuarios (src/pages/UserList.tsx) y dime cómo planeas cambiarla, sin editar código todavía."
```

El plan de cambios que devuelve sirve como base para tu revisión. Si algo no encaja, ajústalo antes de darle luz verde; si el plan es correcto, basta con decirle «ejecuta según este plan». Invertir 30 segundos aquí te evita media hora de rehacer trabajo.

---

## Durante la ejecución: modo de puntos de control

No dejo que Claude complete todos los pasos de una sola vez. En su lugar, trabajo en un ciclo de «puntos de control» (checkpoints): Claude ejecuta de 3 a 5 pasos, yo reviso los cambios y, tras confirmarlos, pasamos a la siguiente ronda.

| Fase del ciclo | Qué haces tú | Criterio de aceptación |
|---|---|---|
| Ejecución de Claude | Observar la salida y verificar que no se desvíe del objetivo | Ningún archivo modificado sin autorización |
| Revisión del diff | Ejecutar `git --no-pager diff` para inspeccionar los cambios | Alcance de archivos correcto y sin eliminaciones innecesarias |
| Confirmación o ajuste | Si está bien, indicar «continúa»; si no, corregir el rumbo | Cada ronda de cambios puede revertirse de forma independiente |

### Cuándo interrumpir

No hace falta esperar a que Claude se detenga por sí solo en cada punto de control. Si aparece alguna de estas señales, interrúmpelo de inmediato:

- **Ha modificado más de 5 archivos**: una sola funcionalidad no debería tocar tantos archivos; lo más probable es que se haya desviado.
- **Empieza a editar archivos que no mencionaste**: Claude está «optimizando de paso»; debes confirmar si realmente hace falta.
- **Tres ciclos consecutivos de búsqueda y edición**: está dando vueltas en el mismo punto y necesita que le indiques una nueva dirección.
- **Aparece repetidamente «déjame replantearlo» en la salida**: el contexto ya está contaminado; evalúa ejecutar `/clear`.

Interrumpirlo es muy sencillo: basta con escribirle directamente, sin esperar a que termine la operación actual.

### Cómo revisar

```bash
git --no-pager diff           # Ver el alcance general de los cambios
git --no-pager diff --stat    # Ver rápidamente cuántos archivos y líneas se modificaron
```

Lista de verificación para la revisión:

| Punto de revisión | En qué fijarse | Señal de alerta |
|---|---|---|
| Alcance de archivos | Solo se modificaron archivos relacionados con el objetivo | Aparecen archivos no relacionados |
| Código eliminado | Si el código borrado sigue en uso en otra parte | Eliminaciones extensas sin reemplazo |
| Estilo del código nuevo | Nomenclatura e indentación coherentes con el proyecto | Introducción de un estilo distinto al existente |
| Valores hardcodeados | Si los valores de configuración se extrajeron como constantes | Presencia de números mágicos |
| Comentarios | La lógica clave tiene comentarios útiles | Ruido de comentarios sin valor |

Si la revisión pasa, dile «continúa» o «haz commit». Si detectas problemas, señala con precisión qué está mal para que Claude lo corrija.

---

## Cuando algo sale mal: ruta de escalamiento

No todas las tareas avanzan sin contratiempos. Cuando surge un problema, escalo progresivamente siguiendo una ruta de cuatro niveles:

| Nivel | Escenario | Acción | Ejemplo |
|---|---|---|---|
| Nivel 1 | Ligera desviación de enfoque | Ajustar el prompt en la sesión actual | «El enfoque no es el correcto; necesito X, no Y. Revierte y hazlo de nuevo» |
| Nivel 2 | Desvío total / contexto confuso | Ejecutar `/clear` y reiniciar la sesión | Empezar desde cero con un prompt más preciso |
| Nivel 3 | Repite siempre el mismo error | Documentarlo en CLAUDE.md | Consolidar la regla correcta en la configuración del proyecto |
| Nivel 4 | Ignora la regla incluso escrita | Añadir un Hook de cumplimiento obligatorio | Verificación automatizada imposible de omitir |

### Nivel 1: ajustar el prompt

La mayoría de los problemas se resuelven en este nivel. Si Claude malinterpretó el requisito, basta con corregirlo:

```text
El enfoque que tomaste no es el correcto. Necesito añadir el filtro en el frontend, no modificar la consulta en el backend.
Revierte los cambios anteriores y modifica únicamente el archivo UserList.tsx.
```

### Nivel 2: limpiar el contexto y empezar de nuevo

Cuando el contexto crece demasiado, Claude tiende a «recordar» el rumbo equivocado anterior y volver una y otra vez sobre él. En ese punto no insistas:

```bash
/clear
# Reiniciar con un prompt más preciso
claude "Modifica solo UserList.tsx para añadir un cuadro de búsqueda en el frontend que filtre la lista de usuarios. No toques el código del backend."
```

### Nivel 3: escribir la regla en CLAUDE.md

Si Claude comete repetidamente el mismo error —por ejemplo, mi proyecto exige códigos de error de cinco dígitos y siempre genera tres—, el fallo no es de Claude, sino que tu regla no estaba documentada con claridad.

```markdown
# Añadido en CLAUDE.md
## Convención de códigos de error
- Formato de código de error de negocio: cinco dígitos, donde los dos primeros identifican el módulo
- Ejemplos: `40001` (módulo de usuarios), `50012` (módulo de pedidos)
- No usar códigos de estado HTTP como códigos de error de negocio
```

CLAUDE.md funciona como una restricción blanda: Claude intentará respetarla, pero no hay garantía de que la recuerde en el 100 % de los casos.

### Nivel 4: añadir un Hook

¿Sigues viendo infracciones ocasionales aunque la regla esté escrita? Conviértela en un Hook para transformarla en una restricción estricta:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "if": "Bash(git commit *)",
            "command": "cd /path/to/project && go test ./... || { echo 'Las pruebas fallaron, commit bloqueado' >&2; exit 2; }"
          }
        ]
      }
    ]
  }
}
```

Este Hook ejecuta automáticamente toda la suite de pruebas cada vez que Claude intenta lanzar un `git commit`. Si las pruebas fallan, el commit queda bloqueado. Un Hook actúa como intercepción a nivel de sistema y no se puede omitir: esa es la diferencia esencial frente a las reglas de CLAUDE.md.

---

## Al finalizar una tarea: 3 pasos de cierre

### 1. Revisar el diff final

```bash
git --no-pager diff           # Revisar todos los cambios completos
git --no-pager diff --stat    # Resumen estadístico de cambios
```

Esta es tu última línea de defensa. Céntrate en tres preguntas:
- ¿Todos los cambios corresponden exactamente a lo que pediste?
- ¿Faltó modificar algún archivo necesario?
- ¿Quedó código de depuración o código temporal sin limpiar?

### 2. Verificación local

Cada tipo de tarea requiere su propia verificación:

| Tipo de tarea | Comando de verificación | Qué confirmar |
|---|---|---|
| Código de backend | `go test ./...` o `npm test` | Todas las pruebas pasan |
| Configuración del proyecto | `hexo clean && hexo server` | El arranque local funciona sin errores |
| Artículo de blog | `hexo server` → vista previa en navegador | Maquetación, enlaces e imágenes correctos |
| Cambios en CI/CD | Revisar la sintaxis del archivo de workflow | Disparadores y pasos configurados correctamente |
| Corrección de bugs | Reproducir los pasos del bug original | Confirmar que quedó resuelto sin regresiones |

### 3. Hacer commit y push

```bash
git add src/pages/UserList.tsx          # Añadir solo los archivos relevantes
git commit -m "feat: añadir búsqueda a la página de lista de usuarios"
git push
```

El formato de los mensajes de commit sigue Conventional Commits:
- `feat:` nueva funcionalidad
- `fix:` corrección de error
- `post:` artículo de blog
- `docs:` cambios en documentación
- `refactor:` refactorización

**Nunca ejecutes `git add .`**: eso incluye de golpe todos los cambios del árbol de trabajo, incluidos archivos temporales que no querías subir.

---

## Mantenimiento semanal: 10 minutos

Dedicar 10 minutos cada semana a tareas de mantenimiento conserva saludable la configuración del proyecto.

### Revisar CLAUDE.md

```bash
wc -l CLAUDE.md   # Ver el número total de líneas
```

Lista de comprobación:
- ¿Siguen siendo necesarias las reglas añadidas la semana pasada? Las reglas de tareas ya finalizadas pueden eliminarse.
- ¿Algún cambio en el proyecto dejó obsoleta alguna regla? Por ejemplo, haber cambiado de framework de pruebas.
- ¿El archivo supera las 200 líneas? Si es así, conviene depurarlo: con demasiadas reglas, Claude acaba olvidándolas.

### Revisar los registros de ejecución de Hooks

Inspecciona los registros (logs) en `.claude-output/logs/` para confirmar que tus Hooks funcionan como esperas:
- Falsos positivos (bloqueó algo que no debía) → ajustar el `matcher`.
- Falsos negativos (dejó pasar algo que debía bloquear) → completar el `matcher`.

### Limpiar archivos residuales

```bash
# Comprobar si quedaron archivos temporales residuales
git status
# Eliminar archivos innecesarios y actualizar el registro de progreso
```

---

## Resumen

Todo el SOP condensado en una sola tabla:

| Fase | Acción | Comando u operación clave |
|---|---|---|
| Inicio | Confirmar directorio | `pwd` |
| Inicio | Definir el objetivo | Prompt claro: qué hacer + alcance + referencia |
| Inicio | Leer antes de editar | «Revisa el código, dime tu plan y no edites todavía» |
| Ejecución | Ciclo de puntos de control | Revisar con `git diff` cada 3-5 pasos |
| Incidencias | Escalamiento L1-L4 | Ajustar → `/clear` → CLAUDE.md → Hook |
| Cierre | Revisar + verificar + commit | `git diff` → verificación local → `git add/commit/push` |
| Semanal | Mantener la configuración | Revisar CLAUDE.md + Hooks + limpiar residuos |

Un SOP no necesita ser complejo; lo que importa es aplicarlo cada vez. Este flujo me ha permitido cortar de raíz la mayoría de los problemas antes de que ocurran, en lugar de perder tiempo arreglando desastres después.

---

## Navegación de la serie

- Índice: [Claude Code en Producción · Índice de la Serie](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Anterior: [Cuándo confiar en Claude Code y cuándo tomar el control](/es/2026/04/07/ai-tools/claude-code-mindset-trust/)
- Siguiente: [Construir un backend en Go desde cero con Claude Code](/es/2026/04/07/ai-tools/claude-code-real-project-go-backend/)
