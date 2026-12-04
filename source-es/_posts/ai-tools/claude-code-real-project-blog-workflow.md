---
title: "Flujo completo para escribir un blog con Claude Code: así gestiono más de 30 artículos"
date: 2026-04-07 13:30:00
updated: 2026-04-07 13:30:00
tags:
  - Claude Code
  - Ingeniería Práctica
categories:
  - Herramientas de IA
series: claude-code-advanced
series_index: 8
description: "Desde redactar un solo artículo hasta gestionar todo el blog: más de 30 entradas, Skills, Hooks y despliegue automático. Así es mi flujo de trabajo completo con Claude Code."
cover: /img/covers/claude-practice.webp
---

«Ayúdame a escribir un artículo sobre Hooks»: escribo esa frase en la terminal y, 15 minutos después, la entrada ya está publicada en línea. Todo el proceso —confirmación del esquema, redacción del contenido, verificación de compilación, `git push` y despliegue mediante GitHub Actions— lo ejecuta Claude Code de principio a fin.

Este blog cuenta con más de 30 artículos. No creo archivos manualmente, no ejecuto `hexo generate` a mano ni hago `git push` por mi cuenta. Claude Code, combinado con un conjunto de Skills y Hooks, ha reducido el proceso de escritura al mínimo indispensable.

En este artículo comparto mi flujo de trabajo en cuatro niveles: cómo redacto un artículo individual, cómo garantizo la calidad, cómo reescribo 20 artículos en lote y cómo fue evolucionando la configuración paso a paso. Cada nivel incluye configuraciones listas para copiar y usar.

<!-- more -->

---

## Resumen del stack técnico

Empecemos con una vista general antes de entrar en detalle capa por capa:

| Nivel | Herramienta | Función |
|------|------|------|
| Framework del blog | Hexo 7.3.0 + Butterfly 5.5.4 | Genera el sitio estático a partir de Markdown |
| Despliegue | GitHub Actions | Compila y publica automáticamente tras cada `git push` |
| Normas de redacción | CLAUDE.md | Define estilo, reglas de etiquetas y flujo de publicación |
| Automatización | 4 Skills | Crear artículo, crear serie, publicar y reescribir artículos |
| Red de seguridad | 4 grupos de Hooks | Bloqueo de comandos peligrosos, verificación de compilación, capturas de pantalla y notificaciones al finalizar |
| Procesamiento en lote | Orquestación de Subagent | Iteración automática `planner → executor → scorer` |
| Evaluación de calidad | Configuración de puntuación + script | 30 % cuantitativo + 70 % cualitativo; reescritura automática si baja de 70 puntos |

---

## Flujo diario: escribir un nuevo artículo

### Crear el artículo: un Skill se encarga de la estructura base

En lugar de ejecutar `hexo new` manualmente, utilizo un Skill personalizado llamado `/blog-new-post`. Su archivo de definición está en `.claude/commands/blog-new-post.md` y su lógica principal consta de solo cuatro pasos:

1. Generar un esquema a partir del título y **esperar mi confirmación antes de continuar**
2. Ejecutar `yarn hexo new "Título del artículo"` para crear el archivo
3. Redactar el cuerpo y el Front Matter siguiendo la guía de estilo de CLAUDE.md
4. Verificar localmente con `hexo server` y esperar a que le diga «publicar»

La plantilla del Front Matter es fija y todos los artículos deben incluirla:

```yaml
---
title: Título del artículo
date: 2026-04-07 13:30:00
updated: 2026-04-07 13:30:00
tags:
  - Etiqueta1
categories:
  - NombreDeCategoría
description: Resumen del artículo de menos de 100 caracteres, mostrado en tarjetas de inicio y descripción SEO
cover: /img/covers/tu-imagen-de-portada.webp
---
```

Al principio utilizaba `picsum.photos` para generar portadas aleatorias, pero después migré todas a archivos locales `/img/covers/*.webp` (como puedes ver en el Front Matter de este artículo) para evitar enlaces externos inestables, unificar la estética y acelerar la carga. Esta plantilla está fijada en CLAUDE.md, así que Claude la respeta estrictamente cada vez que crea una nueva entrada.

### Redactar el contenido: primero el esquema

Mi hábito es pedirle primero a Claude que proponga un esquema y solo después redactar el contenido. No es por desconfianza, sino porque descubrir tras 2000 palabras que el enfoque se desvió hace que corregir sea más costoso que empezar de nuevo. En la práctica, bastan dos mensajes:

```text
Ayúdame a escribir un artículo sobre XXX; muéstrame primero el esquema.
```

Una vez confirmado el esquema:

```text
Redacta el cuerpo siguiendo este esquema y las pautas de estilo de CLAUDE.md.
```

Claude consulta automáticamente las reglas de estilo en CLAUDE.md: tono cercano y claro, explicar los términos técnicos, indicar el lenguaje en todos los bloques de código y colocar `<!-- more -->` justo después de la introducción. No hace falta repetir estas instrucciones en cada sesión.

### Publicación: en línea con un solo comando

```bash
/blog-publish
```

El flujo de ejecución de este Skill también es directo:

1. Listar los cambios con `git status` y `git diff --stat`
2. Verificar la compilación local con `yarn hexo clean && yarn hexo generate`
3. Tras confirmar, ejecutar `git add` → `git commit` → `git push`

Aproximadamente un minuto después del push, GitHub Actions termina la compilación automática y el artículo queda publicado.

**Desde la idea hasta la publicación en línea, todo el proceso toma entre 15 y 30 minutos** (según la extensión del artículo). En todo ese ciclo solo necesito dos interacciones: aprobar el esquema y confirmar la publicación.

---

## Garantía de calidad: la red de seguridad de Hooks

Aunque el flujo de escritura parece sencillo, hay varios puntos donde algo puede salir mal. Mi configuración de Hooks bloquea la mayoría de estos fallos. Esta es la configuración completa (tomada de `.claude/settings.json`):

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{ "type": "command", "command": ".claude/hooks/block-dangerous.sh" }]
      },
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "hexo clean && hexo generate 2>&1 | tail -5 || { echo 'La compilación falló, commit bloqueado' >&2; exit 2; }"
        }]
      },
      {
        "matcher": "Edit|Write|MultiEdit",
        "hooks": [{ "type": "command", "command": ".claude/hooks/protect-files.sh" }]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit|MultiEdit",
        "hooks": [{ "type": "command", "command": ".claude/hooks/screenshot-hook.sh" }]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          { "type": "command", "command": ".claude/hooks/notify.sh" },
          { "type": "command", "command": ".claude/hooks/feishu-notify.sh" }
        ]
      }
    ]
  }
}
```

### Hook 1: bloqueo de comandos peligrosos

En una ocasión, Claude intentó ejecutar `rm -rf node_modules` para limpiar la caché. El comando en sí no tenía nada de extraño, pero no quiero que una IA pueda lanzar eliminaciones recursivas libremente dentro de mi proyecto. La lógica central de `block-dangerous.sh` mantiene una lista negra:

```bash
DANGEROUS_LIST="
rm -rf|Eliminación recursiva forzada
git push --force|Push forzado
git reset --hard|Reinicio duro (hard reset)
git clean -fd|Limpieza de archivos sin seguimiento
DROP TABLE|Eliminación de tabla de base de datos
mkfs|Formateo del sistema de archivos
"

while IFS='|' read -r pattern desc; do
  if echo "$COMMAND" | grep -qE "(^|;|&&|\|\|)\s*${pattern}"; then
    echo "Comando peligroso bloqueado: $desc — ejecútalo manualmente si es necesario"
    exit 2  # exit 2 = bloqueo
  fi
done <<< "$DANGEROUS_LIST"
```

Cuando se dispara, Claude recibe el aviso de que el comando peligroso fue interceptado y busca automáticamente una alternativa segura. Este Hook me ha frenado al menos 3 ejecuciones de `rm -rf` y 1 de `git reset --hard`.

### Hook 2: verificación de compilación

Antes de cada `git commit`, el Hook ejecuta automáticamente `hexo generate`. Si la compilación falla, el commit queda bloqueado.

Un problema real que enfrenté: en un artículo, el campo `tags` del Front Matter tenía un error de indentación (le faltaba sangría); en local no me di cuenta y, tras hacer push, la página de inicio devolvió un error 404. Desde que añadí esta verificación de compilación, ese tipo de errores se detienen antes del commit y he evitado al menos 5 incidentes en producción.

### Hook 3: protección de archivos

`protect-files.sh` mantiene una lista de archivos protegidos e impide que Claude modifique configuraciones sensibles como `.env`, `settings.json` o archivos de bloqueo (lockfiles). Una vez Claude intentó «optimizar» mi `yarn.lock` y este Hook lo detuvo a tiempo.

### Hook 4: verificación con capturas de pantalla + notificaciones al finalizar

Cada vez que se edita un artículo, Puppeteer toma automáticamente una captura de pantalla para que pueda comprobar el renderizado antes de hacer commit. Al terminar la tarea, se envían notificaciones de escritorio y en Feishu (Lark), lo que me permite dejar a Claude escribiendo en segundo plano sin tener que vigilar la terminal.

### Resumen de Hooks

| Hook | Momento de disparo | Qué intercepta | Veces que ha actuado |
|------|----------|----------|-------------|
| block-dangerous.sh | PreToolUse Bash | `rm -rf`, `git push --force`, etc. | 3+ veces |
| hexo generate | PreToolUse git commit | Commits con compilación fallida | 5+ veces |
| protect-files.sh | PreToolUse Edit/Write | `.env`, `settings.json`, etc. | 2+ veces |
| screenshot-hook.sh | PostToolUse Edit/Write | Ninguno (solo verificación) | En cada edición de artículo |
| notify.sh | Stop (tarea completada) | Ninguno (solo notificación) | En cada tarea |

---

## Operaciones en lote: reescribir 27 artículos con Subagents

En el momento de mayor carga del blog, necesitaba reescribir en profundidad 27 artículos basados en la documentación oficial. Hacerlo a mano uno por uno me habría llevado al menos 2 días; con un enfoque basado en Subagents lo resolví en 2 horas.

### Lógica de orquestación

Tres capas de agentes colaboran bajo la coordinación del Skill `/doc-rewrite`:

```text
planner (planificador) → executor (ejecutor) → scorer (evaluador)
```

1. **Planificador (`planner`)**: lee el artículo actual → obtiene el texto fuente desde la URL de la documentación oficial → elabora el plan de redacción
2. **Ejecutor (`executor`)**: reescribe el artículo según el plan (cada Subagent procesa únicamente una entrada, sin interferir con las demás)
3. **Evaluador (`scorer`)**: combina puntuación cuantitativa (número de bloques de código, extensión, ejemplos de configuración, etc.) y evaluación cualitativa (un LLM califica la profundidad del contenido y la utilidad práctica del código)

Cualquier artículo por debajo de 70 puntos pasa automáticamente a una nueva iteración, hasta un máximo de 3 rondas. Un archivo de progreso registra el estado y la puntuación de cada entrada.

### Configuración de puntuación

Los criterios de evaluación están definidos en `.claude/scoring/profiles/official-doc.yaml`:

```yaml
quantitative:
  weight: 0.3
  checks:
    - id: codeBlocks      # Bloques de código >= 2, 20 puntos
      threshold: 2
      score: 20
    - id: configExamples  # Ejemplos de configuración >= 1, 15 puntos
      threshold: 1
      score: 15
    - id: tables          # Tablas >= 1, 15 puntos
      threshold: 1
      score: 15
    - id: wordCount       # Conteo de palabras >= 1000, 20 puntos
      threshold: 1000
      score: 20
    - id: platitudes      # Frases de relleno <= 0, 15 puntos
      patterns: ['Patrón de relleno A', 'Patrón de relleno B']  # Ejemplo: reemplaza con los patrones de relleno a detectar
      score: 15
qualitative:
  weight: 0.7
  dimensions:
    - id: contentDepth      # Profundidad del contenido, 25 puntos
    - id: codeUsability     # Utilidad práctica del código, 25 puntos
    - id: personalExperience # Autenticidad de experiencia personal, 20 puntos
pass:
  threshold: 70
  maxIterations: 3
```

La parte cuantitativa representa el 30 % y la cualitativa el 70 %. Un script verifica automáticamente las métricas cuantitativas, mientras que el LLM evalúa cada dimensión cualitativa. Si la nota ponderada queda por debajo de 70, el artículo se reescribe automáticamente.

### Datos reales

Los 27 artículos aprobaron con una media de 88,6 puntos:

| Métrica | Valor |
|------|------|
| Total de artículos | 27 artículos |
| Tasa de aprobación a la primera | 100 % (27/27) |
| Puntuación media | 88,6 |
| Puntuación máxima | 93 (`cli-reference`, `common-workflows`, `claude-overview`) |
| Puntuación mínima | 78,3 (`claude-quickstart`) |
| Tiempo medio | ~4 minutos por artículo |
| Tiempo total | ~2 horas (a mano habría tomado al menos 2 días) |

---

## Evolución de la configuración

Nada de esto se diseñó de golpe. Cada pieza de la configuración nació como respuesta a un problema concreto:

| Fase | Detonante | Configuración añadida | Problema resuelto |
|------|----------|----------|------------|
| Fase 1: Sin red de seguridad | Empezar a escribir el blog | CLAUDE.md (10 líneas) | Claude desconocía el estilo de redacción y la estructura del proyecto |
| Fase 2: Automatización | Cansancio tras escribir 4 artículos | 3 Skills | Crear archivos, rellenar plantillas, hacer commit y push manualmente era demasiado repetitivo |
| Fase 3: Añadir guardrails | Subir código con fallos de compilación 2 veces | 3 grupos de Hooks | Errores 404 en producción por fallos de compilación y un intento de `rm -rf` por parte de Claude |
| Fase 4: Escala | Necesidad de reescribir más de 20 artículos | Orquestación de Subagent + sistema de puntuación | Reescribir a mano era demasiado lento y la calidad resultaba irregular |

Principio clave: **no montes todo el sistema desde el primer día**. Empieza con el archivo CLAUDE.md más simple posible y añade automatizaciones solo cuando aparezcan fricciones reales. Con las 10 líneas de la Fase 1 ya puedes escribir artículos; cada etapa posterior se incorporó únicamente cuando dolía no tenerla.

---

## Patrones listos para usar

Tanto si utilizas Hexo como Hugo o Jekyll, estos patrones base se pueden aplicar directamente.

### Punto de partida mínimo: CLAUDE.md

Es el único archivo de configuración realmente imprescindible. Aquí tienes una plantilla mínima:

```markdown
# CLAUDE.md

## Información del proyecto
- Framework: Hexo/Hugo/Jekyll (elige el tuyo)
- Despliegue: git push → compilación automática

## Guía de estilo
- Tono: cercano y directo, como explicándole a un colega
- Todos los bloques de código deben especificar el lenguaje
- El Front Matter debe incluir title/date/tags/description

## Flujo de publicación
git add source/_posts/<archivo>
git commit -m "post: título del artículo"
git push
```

### Estructura de un Skill

Convierte las operaciones repetitivas en Skills dentro de `.claude/commands/`, donde el nombre del archivo define el nombre del comando. La estructura esencial tiene solo tres bloques:

```markdown
# Nombre del Skill

## Uso
/blog-xxx

## Flujo de ejecución
1. Qué hacer en el primer paso
2. Qué hacer en el segundo paso
...

## Consideraciones
- Casos límite
```

En esencia, un Skill es un prompt estructurado que le indica a Claude qué pasos exactos debe seguir cuando invocas ese comando.

### Configuración mínima de Hook

El Hook más útil para empezar es la «verificación de compilación», que comprueba el sitio automáticamente antes de cada `git commit`:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "cd \"$CLAUDE_PROJECT_DIR\" && your-build-command 2>&1 || { echo 'La compilación falló, commit bloqueado' >&2; exit 2; }"
        }]
      }
    ]
  }
}
```

Sustituye `your-build-command` por tu comando de compilación (`hexo generate`, `hugo`, `jekyll build`) y ya tendrás tu red de seguridad básica lista.

---

## Navegación de la serie

- Índice: [Claude Code en Producción · Índice de la Serie](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Anterior: [Construir un backend en Go desde cero con Claude Code](/es/2026/04/07/ai-tools/claude-code-real-project-go-backend/)
- Siguiente: [Crea tu barra de estado en Claude Code: el nacimiento de un script de Shell](/es/2026/04/17/ai-tools/claude-code-custom-statusline/)
