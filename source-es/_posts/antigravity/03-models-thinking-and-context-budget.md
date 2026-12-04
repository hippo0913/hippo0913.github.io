---
title: "Selección de modelos, Thinking Levels y gestión de tokens de contexto"
date: 2026-11-28 18:00:00
updated: 2026-11-28 18:00:00
tags:
  - Antigravity
  - Gemini
  - Contexto y Reglas
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 3
description: "Alineado con los manuales oficiales models y context-and-tokens de Antigravity: a partir de la lista real de modelos obtenida localmente con agy v1.5.19, explica la elección entre Gemini/Claude/Orchestrator, los niveles de razonamiento Thinking Levels, la composición de la ventana de contexto, la carga diferida de MCP y hábitos prácticos con /context y /compact."
cover: /img/antigravity/03-models-context-cover.webp
---

Tras usar `agy` durante un par de semanas en proyectos reales, enseguida aparecen cuatro tipos clásicos de fricción:

- Dejar activado el nivel máximo de razonamiento incluso para editar dos líneas de YAML, esperando treinta segundos de deliberación interna para recibir cincuenta palabras;
- Mantener un modelo pesado durante todo el ciclo, desde el diseño de arquitectura hasta la actualización masiva de pruebas, agotando la cuota a gran velocidad mientras las respuestas se vuelven cada vez más lentas;
- Alargar una misma sesión durante treinta o cuarenta turnos acumulando registros enormes y propuestas descartadas en la ventana, hasta que el modelo empieza a perder el hilo;
- Conectar cinco o seis servidores MCP de golpe y sospechar que las definiciones de herramientas ya consumieron todo el contexto antes siquiera de empezar a trabajar.

Este artículo combina la lista real de modelos devuelta localmente por `agy v1.5.19` con los manuales oficiales `models` y `context-and-tokens`, para desglosar con claridad cómo elegir modelo, cómo usar los niveles de razonamiento (Thinking Levels), qué ocupa espacio dentro de la ventana de contexto y qué hábitos diarios permiten mantener bajo control el consumo de tokens.

<!-- more -->

![Selección de modelos, niveles de razonamiento y presupuesto de contexto en Antigravity](/img/antigravity/03-models-context-map.webp)

---

## 1. Prueba real de `agy models` en local: cómo se dividen las cinco familias de modelos

La lista de modelos visibles varía ligeramente según el plan de la cuenta (Free / Pro / Ultra / Gemini Enterprise), así que la forma más fiable de comprobarla es ejecutar directamente `agy models` en la terminal. Esta es la lista completa de modelos disponibles obtenida en mi entorno local con `agy v1.5.19`:

![Salida real de agy models en entorno local](/img/antigravity/03-agy-models-demo.webp)

Aunque a primera vista hay más de veinte entradas, en realidad se agrupan en cinco grandes categorías con un propósito muy bien definido:

| Categoría | IDs de modelo verificados en local | Rol y escenarios recomendados |
| :--- | :--- | :--- |
| Línea principal Gemini 4 | `gemini-4-neon-{low,medium,high,xhigh}`<br>`gemini-4-carbon-{low,medium,high}`<br>`gemini-4-argon-{low,medium,high}` | **Neon**: modelo principal equilibrado entre razonamiento profundo y velocidad de respuesta; admite `xhigh`<br>**Carbon**: orientado a razonamiento complejo de cadena larga, refactorizaciones grandes y coordinación multi-agente<br>**Argon**: versión anterior de razonamiento, sustituida progresivamente por Neon |
| Ejecución ligera Gemini 4 | `gemini-4-hydrogen-{low,medium,high,xhigh}` | Motor de ejecución de alta velocidad; ofrece respuesta casi inmediata para cambios pequeños y pruebas unitarias, y actúa además como ejecutor subyacente de Orchestrator |
| Orquestación Orchestrator | `gemini-pro-orchestrator-neon`<br>`gemini-pro-orchestrator` (Carbon)<br>`gemini-pro-orchestrator-argon` | **Orquestación multimodelo dinámica**: en un mismo turno usa un modelo superior para explorar código y planificar, y delega en Hydrogen la edición rápida de archivos y las verificaciones |
| Flash y modelos open source | `gemini-3.8-flash-{low,medium,high}`<br>`gpt-oss-120b-medium` | **Flash**: alto rendimiento y ventana amplia, ideal para scripts con `-p` y revisiones en CI<br>**GPT-OSS**: opción de código abierto fija en el nivel `medium` |
| Línea asociada Claude 5.5 | `claude-opus-5-5-{low,medium,high}`<br>`claude-sonnet-5-5-{low,medium,high}` | Integración de modelos de terceros, útil para revisión cruzada de código, validación de diseños complejos o preferencia personal de estilo |

{% note info %}
**Atención al ciclo de vida de los modelos**: la documentación oficial ya señala `gemini-3.8-flash`, `gemini-4-argon` y `gpt-oss-120b-medium` como modelos de generación anterior o transición sujetos a retirada gradual, cuyo relevo toman Neon, Carbon y Hydrogen de la serie Gemini 4. Al escribir scripts compartidos de CI para el equipo, conviene extraer `--model` a una variable de entorno en lugar de fijar un identificador de versión concreto en una docena de scripts.
{% endnote %}

En mi día a día, los criterios de selección que mejor resultado me dan son muy directos:
- **Desarrollo cotidiano**: `gemini-4-neon-medium` o `gemini-pro-orchestrator-neon`.
- **Problemas difíciles / refactorización entre módulos**: `gemini-4-carbon-high` o `gemini-4-neon-xhigh`.
- **Ajustes menores / edición masiva de código repetitivo**: `gemini-4-hydrogen-low` o `medium`.
- **Revisión cruzada entre modelos**: una vez terminada la implementación con Gemini, lanzar un turno puntual con `claude-opus-5-5-high` o `claude-sonnet-5-5-high` para revisar el diff suele detectar puntos ciegos gracias al cambio de perspectiva.

---

## 2. Thinking Levels (`--effort`) y el modo Orchestrator

Elegir el modelo correcto es solo el primer paso: incluso con el mismo `gemini-4-neon`, ejecutarlo en `low` o en `xhigh` marca una diferencia enorme en velocidad percibida, calidad de respuesta y consumo de tokens.

### 1. Cómo cambiar entre los cuatro niveles

En `agy` puedes indicar el nivel al iniciar la sesión mediante `--effort` o el sufijo del nombre del modelo, y también ajustarlo sobre la marcha durante la conversación con `/effort <nivel>`:

```bash
# Opción 1: pasar --model y --effort por separado
agy --model gemini-4-neon --effort high

# Opción 2: usar directamente el ID completo con sufijo de nivel listado en agy models
agy --model gemini-4-neon-xhigh --mode plan
```

Los límites prácticos entre los cuatro niveles habituales pueden resumirse así:

| Nivel | Tareas adecuadas | Equilibrio percibido |
| :--- | :--- | :--- |
| `low` | Corrección de textos, añadir pruebas unitarias, consultar opciones de configuración, formateo, búsqueda simple de archivos | Respuesta casi instantánea, mínimo consumo de tokens de razonamiento |
| `medium` | **Nivel predeterminado de trabajo**: desarrollo de funcionalidades habituales, corrección de errores comunes, integración de APIs | Buen equilibrio entre velocidad y precisión; cubre alrededor del 80% del trabajo diario |
| `high` | Diagnóstico de causa raíz, problemas de concurrencia o máquinas de estados, refactorización multiarchivo, diseño de soluciones | Reflexiona antes de tocar código y reduce las idas y vueltas |
| `xhigh` | Fallos muy difíciles de reproducir y decisiones críticas de arquitectura de bajo nivel (disponible solo en ciertos modelos como Neon / Hydrogen) | Incrementa de forma notable el tiempo de razonamiento; conviene reservarlo para casos donde realmente compensa |

Conviene recordar además un matiz que destaca el manual oficial: **el `thinking_level` de Gemini y el `effort` de Claude no escalan exactamente lo mismo**. En Gemini, el nivel de razonamiento amplía sobre todo la profundidad de deliberación interna implícita; en la familia Claude, `effort` también incrementa el presupuesto global de salida y el coste de las llamadas a herramientas. Por eso, al cambiar a Claude 5.5 para una tarea sencilla, evita dejar `high` activado por inercia.

### 2. Cuándo usar Orchestrator directamente

Mucha gente cree que Orchestrator es simplemente un «enrutador estático que clasifica por prompt», pero no funciona así. En realidad alterna dos clases de modelos **dentro de un mismo turno de trabajo**:

1. Primero, un modelo planificador de gama alta (Neon / Carbon / Argon) realiza exploración en modo solo lectura, descompone pasos y define la estrategia de cambio;
2. Con el plan claro, delega la edición concreta de archivos, compilaciones y ejecución de pruebas en el velocísimo `gemini-4-hydrogen`;
3. Si falla una prueba unitaria o surge un error de compilación, el control vuelve al modelo planificador para corregir el enfoque y repetir la verificación hasta que todo pase.

El escenario ideal para Orchestrator son tareas de **«complejidad media o alta acompañadas de mucha edición mecánica y ciclos repetidos de pruebas»** —por ejemplo, propagar el cambio de un campo a 15 archivos y lograr que pase toda la batería de tests. Hacer esas 15 ediciones con un modelo pesado resulta lento y costoso, mientras que usar solo un modelo ligero suele dejar escapar casos borde; Orchestrator combina lo mejor de ambos mundos.

{% note warning %}
**Una restricción estricta de Orchestrator**: como Orchestrator gestiona internamente su propia configuración de razonamiento multimodelo, los ajustes manuales mediante `--effort` y `/effort` **no tienen efecto sobre Orchestrator**. Cuando necesites forzar explícitamente `high` o `xhigh` para investigar a fondo un bug complejo, cambia directamente a un modelo independiente como `gemini-4-neon-xhigh` o `gemini-4-carbon-high`.
{% endnote %}

### 3. Cambio temporal de modelo en un solo turno: `/model <model> <prompt>`

Muchas veces avanzas con fluidez usando un modelo ligero o equilibrado en la línea principal, hasta que tropiezas con una decisión de diseño delicada o quieres que otro modelo revise el diff que acabas de escribir.

En esos casos no hace falta cambiar el modelo de la sesión y volverlo a cambiar después: basta con invocar un turno puntual con el prompt directamente en la entrada:

```text
/model claude-opus-5-5-high Revisa los cambios sin confirmar actuales, poniendo foco en límites de transacciones y posibles condiciones de carrera
```

Ese turno se ejecutará en exclusiva con `claude-opus-5-5-high` y, al terminar, tu sesión conservará automáticamente el modelo predeterminado que ya estabas usando.

### 4. Un diagrama para decidir modelo y nivel de razonamiento

{% mermaid %}
flowchart TD
    S["Iniciar una tarea"] --> Q1{"¿Requiere razonamiento complejo<br/>o cambios en varios archivos?"}
    Q1 -- "No: ajustes menores / scripts de CI" --> L1["Modelo ligero + low / medium<br/>ej. gemini-4-hydrogen-low<br/>o gemini-3.8-flash-low"]
    Q1 -- "Sí" --> Q2{"¿Implica mucha edición mecánica<br/>y ciclos repetidos de compilación y tests?"}
    Q2 -- "Sí" --> O1["Usar Orchestrator directamente<br/>ej. gemini-pro-orchestrator-neon<br/>(planificación y ejecución separadas)"]
    Q2 -- "No" --> Q3{"¿Necesitas forzar la profundidad máxima<br/>para causa raíz o arquitectura?"}
    Q3 -- "Sí" --> H1["Modelo principal independiente + high / xhigh<br/>ej. gemini-4-neon-xhigh<br/>o gemini-4-carbon-high"]
    Q3 -- "No" --> M1["Modelo principal independiente + medium<br/>ej. gemini-4-neon-medium"]
    O1 --> R1{"¿Conviene cambiar de perspectiva<br/>para revisar un diff crítico?"}
    H1 --> R1
    M1 --> R1
    R1 -- "Sí" --> C1["Cambio temporal de un solo turno<br/>/model claude-opus-5-5-high ..."]
    R1 -- "No" --> E1["Seguir con el modelo actual y conservar la caché de prefijo"]
{% endmermaid %}

---

## 3. Qué contiene realmente la ventana de contexto

El manual oficial `context-and-tokens` utiliza una analogía muy acertada: **trata la ventana de contexto como memoria RAM, no como un disco duro**. Aunque un modelo anuncie una ventana de 512K o incluso 1M de tokens, si la llenas de registros irrelevantes y código obsoleto, su atención se diluye igual, la latencia se dispara y las respuestas pierden precisión.

En una sesión estándar, el contexto que recibe el modelo se compone principalmente de cinco bloques:

| Componente | Mecanismo de carga | Presupuesto y control de crecimiento |
| :--- | :--- | :--- |
| Prompt del sistema y herramientas integradas | Prefijo residente en cada petición | Mantenido por la plataforma al principio del prompt para maximizar el acierto de caché |
| Always-On Rules | Inyectadas automáticamente al iniciar sesión | Las reglas globales y de proyecto comparten un **presupuesto de 20,000 tokens** (límite de 24,000 bytes por archivo) |
| Índice de Skills | Revelación progresiva (bajo demanda) | En memoria solo residen el nombre y una breve descripción de disparo; el cuerpo de `SKILL.md` se lee solo al coincidir la tarea |
| Definiciones de herramientas MCP | Carga diferida (lazy-loading) por defecto | El esquema completo de parámetros permanece en disco y se carga solo al invocar esa herramienta |
| Historial de conversación y salidas de herramientas | Se acumula turno a turno | Es lo que realmente consume la ventana; se comprime en un Checkpoint mediante `/compact` automático o manual |

Antigravity incorpora tres mecanismos específicos para evitar que la configuración infle la ventana; entenderlos ahorra preocupaciones innecesarias:

### 1. Presupuesto independiente de 20,000 tokens y degradación automática de Rules

Los archivos `AGENTS.md`, `GEMINI.md` y `.agents/rules/*.md` marcados como reglas siempre activas (tanto globales como de proyecto) no se inyectan sin límite: comparten un **presupuesto estricto de 20,000 tokens**, con un tope de **24,000 bytes por archivo individual**.

Si un equipo añade al repositorio una guía de estilo de decenas de miles de palabras que supera ese umbral, Antigravity no desborda la ventana: degrada automáticamente los archivos de reglas más pesados a **punteros bajo demanda (on-demand pointers)**, de modo que su contenido completo solo se lee cuando se cumple la condición de activación. Aun así, lo más sano es dejar en Rules únicamente las reglas innegociables que aplican siempre, y trasladar procedimientos detallados o manuales largos a Skills.

### 2. Revelación progresiva en Skills

Cada Skill (`.agents/skills/<name>/SKILL.md`) ocupa muy poco espacio en reposo, porque el sistema solo incluye su `name` y `description` en el índice. Únicamente cuando tu solicitud activa una habilidad concreta, el agente ejecuta `read_file` para leer el `SKILL.md` completo y sus `references/`. Por eso puedes tener más de una decena de Skills instalados localmente sin penalizar las conversaciones cotidianas.

### 3. Carga diferida (lazy-loading) por defecto en herramientas MCP

Uno de los dolores de cabeza clásicos en otros clientes de agentes consistía en configurar cuatro o cinco servidores MCP (GitHub, Jira, Chrome DevTools, bases de datos) y ver cómo las definiciones JSON Schema de decenas de herramientas devoraban entre 20,000 y 30,000 tokens ya en el primer turno.

Antigravity habilita por defecto la **carga diferida de MCP**:
- Al arrancar, solo incorpora un índice ligero con los nombres de las herramientas de cada servidor MCP;
- El esquema completo de parámetros se queda en disco local (`<appDataDir>/mcp/<serverName>/<toolName>.json`) sin ocupar contexto activo;
- Solo cuando el agente decide utilizar una herramienta MCP concreta lee su esquema bajo demanda y ejecuta la llamada.

Gracias a esto puedes mantener conectados varios servidores MCP de uso frecuente sin tener que activarlos y desactivarlos a mano antes de cada tarea.

---

## 4. Cuatro hábitos prácticos para controlar el consumo de tokens

La plataforma ya pone techo a Rules, Skills y MCP, pero lo que de verdad puede saturar la ventana es el efecto bola de nieve de **lecturas de archivos, salidas de comandos e historiales largos**. Mantener estos cuatro hábitos mejora de forma notable la estabilidad de las sesiones extensas.

### Hábito 1: vigila el nivel con `/context` y usa `/compact` en cada hito con instrucciones claras

No esperes a que el modelo empiece a olvidar restricciones o responder fuera de foco para limpiar el contexto.

- Ejecuta **`/context`** cuando quieras: muestra el desglose visual de ocupación de tokens de la sesión actual, incluyendo capacidad total, reparto por categoría (conversación, salidas de herramientas, Rules, Skills, MCP) y número de Checkpoints generados.
- **Lanza `/compact` manualmente por etapas**: cada vez que cierres una fase independiente (por ejemplo, «terminé de diagnosticar la causa raíz y voy a editar código», o «el módulo A ya pasa todas las pruebas y paso al módulo B»), compacta de forma proactiva.
- **Indica siempre qué debe conservarse**: ejecutar `/compact` a secas puede resumir en exceso las restricciones que más te importan; acostúmbrate a añadir una frase de retención:

```text
/compact Conserva las restricciones de migración de los nuevos campos en la tabla users, el formato de respuesta de API ya acordado y las 2 rutas de pruebas de integración aún pendientes de corregir
```

- **Usa `/btw` para consultas paralelas rápidas**: si en medio de una tarea quieres preguntar algo puntual como «¿qué versión de Node pide `package.json`?», no mezcles ese desvío en el hilo principal; usa `/btw` para una consulta lateral que no ensucie el historial principal.

### Hábito 2: entrega archivos exactos con `@` en lugar de dejar que el agente haga `grep` en todo el repositorio

Dos formas distintas de formular el mismo problema pueden multiplicar por diez el consumo de tokens:

- Pregunta vaga: «Ayúdame a investigar por qué el endpoint de login devuelve 401 de vez en cuando» → el agente suele recorrer el repositorio con `grep`, leer siete u ocho middlewares y configuraciones, revisar tablas de rutas y quemar entre 30,000 y 40,000 tokens de entrada antes siquiera de editar una línea.
- Pregunta precisa: «`@src/auth/jwt.ts` `@src/middleware/session.ts` al refrescar el token aparece un 401 intermitente; revisa sobre todo la comprobación de expiración y el bloqueo de refresco concurrente» → apunta directo a los dos archivos clave y localiza la causa raíz en dos pasos.

Lo mismo aplica a los registros de error: **pega solo la traza clave y unas 30 líneas de contexto alrededor**, o guarda el registro completo en un archivo para que el agente filtre por palabras clave mediante comandos; nunca pegues dos mil líneas de log de compilación directamente en el cuadro de entrada.

### Hábito 3: delega la exploración transversal en un Subagent de solo lectura

Al auditar un repositorio grande, buscar referencias de una configuración en decenas de servicios o seguir una cadena de llamadas entre módulos, es inevitable leer muchos archivos y lanzar una docena de búsquedas. **El 90% de esos pasos intermedios son ruido de exploración**; si se ejecutan en la sesión principal, la ventana queda medio llena antes siquiera de empezar a programar.

Un enfoque mucho más limpio consiste en delegar esa investigación en un Subagent integrado de solo lectura (como `research`):
- El Subagent busca y lee decenas de archivos dentro de su propia ventana de contexto aislada;
- Al finalizar, devuelve a la sesión principal únicamente una **lista depurada de archivos, números de línea y conclusiones**;
- Tu sesión principal permanece limpia, recibe las conclusiones por apenas unos cientos de tokens y pasa de inmediato a la fase de edición.

### Hábito 4: evita romper innecesariamente la caché de prefijo (Prompt Caching)

Muchos desarrolladores intentan recortar los tokens de salida de cada respuesta, pero pasan por alto que el grueso real del consumo está en el **prefijo de entrada que se reenvía en cada turno**.

Fíjate en los datos reales de `usage` capturados en el artículo anterior con `agy -p ... --output-format json` en `agy v1.5.19`:

```json
{
  "usage": {
    "input_tokens": 14195,
    "output_tokens": 51,
    "thinking_tokens": 0,
    "cache_read_tokens": 9987,
    "total_tokens": 14246
  }
}
```

Incluso en una tarea corta de dos pasos, de 14,195 tokens de entrada **9,987 se sirvieron directamente desde `cache_read_tokens` (una tasa de acierto cercana al 70%)**. El motor mantiene en KV Cache el prefijo estable formado por «prompt del sistema + definiciones de herramientas + Rules + historial previo»: mientras ese prefijo coincida carácter por carácter en el siguiente turno, se reutiliza directamente, reduciendo tanto la latencia como el gasto de cuota.

En cambio, hay tres descuidos habituales que **invalidan al instante la caché de prefijo** y obligan a recalcular decenas de miles de tokens desde cero en el siguiente turno:

1. **Cambiar repetidamente el modelo principal dentro de una sesión larga**: las cachés de distintas familias de modelos no son compatibles entre sí; si solo quieres una segunda opinión puntual, usa `/model <model> <prompt>` para ese único turno en lugar de alternar el modelo principal.
2. **Editar archivos de Rules siempre activos a mitad de sesión**: las Rules van al principio de la petición, por lo que cambiar un solo byte invalida toda la caché del historial posterior. Tras ajustar tus Rules, lo recomendable es abrir una sesión nueva.
3. **Ejecutar `/compact` compulsivamente cada dos turnos**: compactar reescribe el historial anterior, lo que equivale a descartar la caché previa. Mientras la ocupación de la ventana siga saludable (por ejemplo, pocos turnos y sin logs masivos), no hace falta compactar; dejar que la caché de prefijo encadene aciertos resulta más rápido y económico.

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Artículo anterior: [Flujo diario con `agy` CLI y comandos de alta frecuencia](/es/2026/11/28/antigravity/02-agy-cli-daily-workflow/)
- Siguiente artículo: [Comandos clave de flujo de trabajo: `/plan`, `/learn`, `/goal`, `/grill-me` y `/boost`](/es/2026/11/28/antigravity/04-core-workflow-slash-commands/)
