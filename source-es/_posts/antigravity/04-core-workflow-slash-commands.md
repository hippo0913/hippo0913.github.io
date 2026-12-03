---
title: "Comandos clave de flujo de trabajo: /plan, /learn, /goal, /grill-me y /boost"
date: 2026-11-28 18:10:00
updated: 2026-11-28 18:10:00
tags:
  - Antigravity
  - Gemini
  - Flujo de Trabajo e Introducción
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 4
description: "Alineado con los manuales oficiales commands y /learn de Antigravity: desglose de los límites de activación, combinaciones prácticas y problemas reales con comandos slash clave de flujo de trabajo como /plan, /grill-me, /boost, /goal, /learn, /compact y /schedule."
cover: /img/antigravity/04-workflow-commands-cover.webp
---

Mucha gente usa los comandos slash como simples sustitutos de atajos de teclado: cuando el contexto se llena ejecuta `/compact`, si la conversación se desvía lanza `/clear` o `/rewind`, y para revisar cambios usa `/diff`. Estas acciones son muy útiles, pero solo se ocupan de la «higiene de la sesión»; no cambian la forma en que trabaja el agente.

Lo que de verdad marca la diferencia en la productividad diaria de ingeniería es otro grupo de **comandos de flujo de trabajo que modifican el protocolo de razonamiento y ejecución del agente**: obligarlo a hacerte preguntas antes de abordar un requisito grande para alinear el diseño (`/grill-me` + `/plan`), activar razonamiento profundo multiperspectiva cuando te enfrentas a un bug difícil (`/boost`), dejar corriendo de forma autónoma una tarea bien definida antes de ir a dormir o entrar en una reunión hasta superar la verificación (`/goal`), y convertir en una regla permanente cualquier lección aprendida tras pasar media hora resolviendo un problema real (`/learn`).

A continuación, siguiendo el orden real en que escribimos código y tomando como referencia `antigravity.google/docs/commands` y el manual de `/learn`, repasamos con claridad los límites de activación, las combinaciones más efectivas y los problemas reales encontrados con este conjunto de comandos.

<!-- more -->

![Comandos slash clave de flujo de trabajo en Antigravity y sus casos de uso](/img/antigravity/04-workflow-commands-map.webp)

---

## 1. Distingue primero dos tipos de comandos slash: gestión de sesión vs. protocolo de ejecución

En la entrega `#2` ya recorrimos los comandos de gestión de sesión como `/clear`, `/compact`, `/diff`, `/rewind`, `/fork` y `/context`, así que aquí no repetiremos la tabla básica. Basta con establecer una distinción sencilla:

- **Comandos de gestión de sesión**: operan sobre el estado de la conversación actual (limpiar pantalla, compactar, retroceder, bifurcar, cambiar de modelo); en el siguiente turno, el agente sigue trabajando con su ritmo normal de respuesta por turno.
- **Comandos de orquestación de flujo de trabajo**: reescriben directamente el protocolo de comportamiento del agente, por ejemplo prohibiéndole escribir código de inmediato, forzándolo a interrogarte primero, impidiéndole detenerse a mitad de camino o coordinando subagentes con distintos roles.

Los comandos de flujo de trabajo que realmente merece la pena memorizar en el día a día son 8. Esta tabla resume sus límites y su coste:

| Comando | Qué cambia | Cuándo usarlo | Coste y disponibilidad |
| :--- | :--- | :--- | :--- |
| `/grill-me` | Invierte el control: el agente actúa como entrevistador y pregunta punto por punto | Ideas aún difusas, límites sin cerrar, riesgo de omitir decisiones implícitas | Bajo, disponible en todos los planes |
| `/plan` | Pasa a exploración de solo lectura y genera un plan estructurado para tus notas | Cambios entre varios archivos, refactorizaciones, código legado desconocido | Medio, disponible en todos los planes |
| `/boost` | Activa razonamiento profundo multiagente y verificación estricta multiperspectiva | Bugs de concurrencia difíciles, condiciones de carrera, algoritmos complejos o investigación profunda | Alto, planes Paid |
| `/goal` | Intercepta paradas prematuras y se autoverifica en bucle con evidencia real hasta terminar | Tareas largas desatendidas con criterios de aceptación claros | Medio a alto, disponible en todos los planes |
| `/learn` | Analiza correcciones recientes, propone primero un Proposal y luego consolida una Rule o Skill | Justo después de corregir un mal hábito del agente o resolver un problema de entorno/depuración | Bajo, disponible en todos los planes |
| `/teamwork` | Crea espacios de trabajo aislados y divide el trabajo en paralelo entre builder y critic | Migraciones de repositorio completo de varias horas o días, investigación abierta de gran escala | Muy alto, planes Paid |
| `/schedule` | Registra un temporizador único o un recordatorio periódico tipo cron | Comprobar periódicamente el estado de una compilación o revisar automáticamente una tarea más tarde | Según frecuencia de disparo |
| `/browser` | Delega la navegación web y la depuración de páginas al subagente de navegador | Verificación de UI frontend, reproducción de bugs de interacción en página, inspección de consola | Medio, según rondas de página |

Tampoco olvides a un viejo conocido: `/compact [puntos clave a conservar]`. Aunque pertenece a la categoría de gestión de sesión, aparece con enorme frecuencia dentro de cadenas largas con `/grill-me`, `/plan` y `/goal`: una vez alineado el diseño y justo antes de pasar a la implementación, compactar el contexto conservando las conclusiones clave hace que la fase de ejecución sea mucho más estable.

---

## 2. Exprime los requisitos antes de escribir código: la combinación `/grill-me` + `/plan`

Es habitual lanzar directamente al agente un requisito vago del tipo: «pasa la importación de usuarios a una cola asíncrona y de paso añade reintentos y mensajes de error». El resultado suele ser una docena de archivos modificados sin preguntar, donde la cola elegida, la clave de idempotencia y el callback de fallo no tienen nada que ver con lo que tenías en mente, y no queda más remedio que ejecutar `git checkout .` y volver a empezar.

Usar bien `/grill-me` y `/plan` consiste en desplazar ese retrabajo a un momento **anterior a modificar la primera línea de código**. La división de responsabilidades entre ambos es muy clara:

- **Los requisitos ya están claros, pero el alcance es amplio** → usa directamente **`/plan`**. El agente inspeccionará el repositorio en modo de solo lectura, elaborará un plan de implementación revisable (qué archivos se tocan, cómo se va a cambiar cada parte y cómo se verificará) y se detendrá a esperar tus comentarios en línea o ajustes de alcance; solo empezará a editar código cuando hagas clic en `Proceed` (o confirmes explícitamente por texto).
- **Ni siquiera tú tienes cerradas todavía las concesiones clave** → ejecuta primero **`/grill-me`**. Invierte el control y, como un revisor técnico exigente, te hace **una pregunta concreta por turno** (normalmente colocando la opción recomendada en primer lugar) para sacar a la luz cada punto ambiguo: por ejemplo, «¿la deduplicación en importaciones repetidas se hace por correo o por ID externo? ¿Los archivos de más de 10 MB se rechazan directamente o se dividen en fragmentos? Tras más de 3 reintentos, ¿pasan a una tabla de dead-letter o se dispara una alerta?».

Cuando `/grill-me` haya fijado todas las decisiones críticas, basta con escribir `/plan` dentro del mismo contexto: el plan generado prácticamente nunca se desviará. Si dudas sobre qué camino tomar ante una tarea nueva, sigue este diagrama de decisión:

{% mermaid %}
flowchart TD
    S["Recibes una tarea de desarrollo o refactorización"] --> Q1{"¿Solo afecta a 1-2 archivos<br/>y el enfoque no tiene ambigüedad?"}
    Q1 -- "Sí" --> D["Ejecutar directamente (modo default / auto)"]
    Q1 -- "No" --> Q2{"¿Aún no has cerrado límites clave,<br/>flujo de datos o concesiones?"}
    Q2 -- "Sí" --> G["Ejecuta primero /grill-me<br/>Extrae decisiones implícitas con preguntas interactivas"]
    G --> P["Pasa a /plan<br/>Explora en solo lectura y genera un plan revisable"]
    Q2 -- "No" --> P
    P --> R{"¿La revisión manual del plan<br/>queda aprobada?"}
    R -- "Con desvíos" --> F["Añade restricciones o notas en línea y ajusta el plan"]
    F --> P
    R -- "Confirmar Proceed" --> E{"¿Se resuelve en un solo hilo<br/>o es una migración de varias horas?"}
    E -- "Bucle acotado" --> GO["Pasa a ejecución o delega la verificación a /goal"]
    E -- "Gran reforma del repo" --> TW["Escala a /teamwork según tu plan"]
{% endmermaid %}

Un detalle práctico muy útil: si necesitaste una docena de turnos con `/grill-me` para cerrar el diseño, el historial habrá acumulado un montón de alternativas descartadas. Antes de pasar a `/plan`, ejecuta una compactación enfocada:

```text
/compact Conserva únicamente las 5 conclusiones de diseño acordadas y los contratos de interfaz; descarta las alternativas descartadas anteriormente
```

Así conservas intactos los acuerdos finales sin que las opciones rechazadas contaminen la fase de programación.

---

## 3. Problemas complejos y ejecución desatendida: no confundas `/boost` con `/goal`

Ambos comandos suenan «pesados», por lo que es fácil confundirlos al principio; sin embargo, resuelven problemas por completo distintos: **`/boost` resuelve el «no logra pensar lo bastante hondo», mientras que `/goal` resuelve el «se detiene demasiado pronto»**.

### 1. `/boost`: artillería pesada para problemas que el razonamiento estándar no logra destrabar

Incluso subiendo `--effort` en una sesión normal, el agente sigue avanzando por una única línea de razonamiento. En los siguientes escenarios, el modo estándar suele dar vueltas en círculos:

- deadlocks intermitentes, condiciones de carrera o máquinas de estados asíncronas corruptas;
- localización de causa raíz en módulos fuertemente acoplados (corriges A para que pase su prueba unitaria y B sufre una regresión silenciosa);
- análisis profundo y evaluación de alternativas para cuellos de botella en algoritmos, SQL o renderizado.

`/boost` (disponible en planes Paid) dispara un pipeline multiagente de razonamiento profundo: descompone el problema para explorarlo con más rigor, examina las soluciones candidatas desde múltiples ángulos y aplica una verificación más estricta.

El coste es igual de directo: **mayor latencia y un consumo de tokens notablemente superior al de una sesión normal**. Por eso conviene tratarlo como una «unidad especial» y no como la marcha predeterminada: nunca actives `/boost` para CRUD rutinario, ajustes de estilos o pruebas unitarias triviales; resérvalo de forma puntual cuando el modo estándar no encuentre la causa raíz tras dos intentos, o cuando sepas de antemano que el cambio toca lógica crítica de alto riesgo.

### 2. `/goal`: modo autónomo de larga duración que cambia la regla de parada

En una conversación normal, el agente tiene una tendencia natural a detenerse pronto: edita un bloque de código, ejecuta la mitad de las pruebas o tropieza con un error menor y se frena cortésmente para preguntar «ya modifiqué las dos primeras partes, ¿quieres que continúe corrigiendo este error?». Mientras estás frente a la pantalla no pasa nada, pero si vas a entrar en una reunión de una hora o quieres dejar una migración completa corriendo toda la noche, esa entrega anticipada arruina la automatización.

Lo que modifica `/goal <objetivo>` es justamente esa **regla de parada**:

- cuando el agente intenta cerrar el turno antes de tiempo, el sistema lo intercepta y le exige presentar **evidencia real de ejecución** (códigos de salida de pruebas unitarias, registros de compilación, contenido de archivos o comprobaciones de página) verificando cada requisito uno por uno; si algo sigue sin cumplirse, continúa diagnosticando, editando y volviendo a probar hasta cumplir de verdad todas las condiciones;
- en una misma sesión **solo puede haber un goal activo a la vez**; lanzar un nuevo `/goal` cancela automáticamente el anterior;
- para detenerlo en cualquier momento, pulsa `Esc` para interrumpir o indícale en lenguaje natural que cancele el goal actual (en la interfaz gráfica también puedes pulsar directamente el botón de detener).

{% note warning %}
**`/goal` no omite tus permisos actuales ni la configuración del sandbox de terminal.** La documentación oficial lo subraya de forma explícita: si sigues en el modo predeterminado de aprobación paso a paso, o si un comando necesita salir del sandbox para acceder a la red externa, el agente se detendrá igualmente en el diálogo de confirmación esperando tu clic. Dejar una tarea corriendo toda la noche y descubrir al día siguiente que se quedó atascada en un cuadro de permisos al tercer minuto es la pérdida de tiempo más habitual. Antes de lanzar una tarea larga, asegúrate de que el directorio puede completar el ciclo dentro del sandbox (por ejemplo, modo `auto` + dependencias de pruebas disponibles en local).
{% endnote %}

Además, `/goal` no tiene un límite rígido de iteraciones. Si el objetivo está formulado de forma vaga (por ejemplo, `/goal optimiza todo el código del backend`), el agente acabará dando vueltas consumiendo mucha cuota o reescribiendo módulos que no debía tocar. Para redactar un `/goal` sólido, basta con incluir cuatro elementos:

1. **Punto final claro**: qué archivos, funciones o comportamientos concretos deben entregarse para considerar la tarea terminada;
2. **Ritmo de ejecución**: pedirle que migre un bloque pequeño y valide de inmediato, en lugar de acumular cincuenta cambios que exploten juntos al final;
3. **Líneas rojas**: qué directorios, interfaces públicas, esquemas de base de datos o versiones de dependencias **no se pueden tocar bajo ningún concepto**;
4. **Criterios verificables por máquina**: fijar comandos exactos que deban devolver código de salida `0` (pruebas, comprobación de tipos, lint, compilación), rechazando evaluaciones subjetivas.

Esta es la plantilla que reutilizo habitualmente para tareas largas desatendidas:

```text
/goal Refactoriza todas las actualizaciones síncronas de estado en src/orders/ a un modelo orientado a eventos; se considera completado solo cuando se cumpla todo lo siguiente:
1. Alcance y destino: modifica únicamente src/orders/ y tests/orders/, completando las pruebas unitarias de transiciones de estado;
2. Ritmo de ejecución: tras migrar cada submódulo, ejecuta sus pruebas unitarias y avanza al siguiente solo si pasan;
3. Líneas rojas: prohibido modificar campos de respuesta de la API externa, archivos de migration de base de datos o dependencias de package.json;
4. Criterio de aceptación: `pnpm test tests/orders`, `pnpm typecheck` y `pnpm lint` salen todos con código 0 y `git diff --stat` no muestra archivos ajenos al alcance.
```

Revisar primero manualmente el documento de `/plan` y pasar después estos cuatro elementos a `/goal` eleva la tasa de éxito en un orden de magnitud frente a lanzarlo a ciegas.

### 3. De paso, tres comandos especializados adicionales

- **`/teamwork`** (planes Paid): cuando la tarea es demasiado grande para caber en un único hilo de `/goal` —por ejemplo, una actualización de framework en todo el repositorio o migrar decenas de módulos en paralelo—, úsalo para levantar un equipo multiagente. El agente principal te entrevista primero para fijar límites, crea espacios de trabajo independientes, reparte tareas entre ejecutores y revisores en paralelo y te llama en cada hito para validar.
- **`/schedule`**: útil cuando necesitas «revisar el resultado del pipeline dentro de 10 minutos» o «inspeccionar los registros en segundo plano cada 30 minutos»; se apoya en temporizadores únicos o disparadores cron periódicos, sin tener que bloquear la terminal con bucles `sleep` en Shell.
- **`/browser`**: delega directamente al subagente de navegador los cambios de frontend o la depuración de errores en página para que abra pestañas, ejecute interacciones y lea consola y peticiones de red, ahorrándote tener que pegar capturas de pantalla una y otra vez.

---

## 4. El bucle más subestimado: convierte problemas reales en interés compuesto con `/learn`

Al programar, lo más frustrante no es que el agente se equivoque la primera vez, sino **abrir una sesión nueva dos días después y verlo caer exactamente en la misma trampa**: vuelve a olvidar la variable de entorno específica que necesita este repositorio legado para ejecutar las pruebas unitarias, vuelve a formatear archivos que no debía tocar o recurre de nuevo a una librería que el equipo ya depreció.

Mucha gente intenta resolverlo redactando a mano un `AGENTS.md` enorme que, con el tiempo, da pereza mantener y termina abandonado. Antigravity convierte todo ese proceso en un comando integrado muy ligero: **`/learn`**.

![Flujo de ejecución de /learn desde la resolución de un problema hasta consolidar una Rule o Skill](/img/antigravity/04-learn-flow-demo.webp)

Según el mecanismo descrito en `antigravity.google/docs/commands/learn`, no se limita a pegar tu última queja dentro de un archivo de configuración, sino que sigue estrictamente cuatro pasos:

1. **Admite dos formas de activación**:
   - si acabas de resolver un problema de entorno o de corregir al agente en la conversación, ejecuta **`/learn`** sin argumentos;
   - si quieres enseñarle explícitamente una norma concreta, pásala como argumento: **`/learn en este repositorio vitest debe ejecutarse siempre con --pool=forks, de lo contrario el nodo de CI sufre OOM`**.
2. **Recorre el historial buscando «puntos de inflexión»**: al ejecutarse sin argumentos, escanea los mensajes recientes en busca de señales de corrección (como «no es así», «cambia a esto», «sigue fallando»), compara los intentos fallidos previos con el cambio que finalmente funcionó y extrae la causa raíz y la solución esencial, en lugar de volcar una transcripción literal del proceso.
3. **Clasificación automática + prioridad a actualizar archivos existentes**:
   - si se trata de una línea roja permanente, convención de nombres, restricción de entorno o prohibición para evitar fallos → lo clasifica como **Rule**;
   - si es un procedimiento reutilizable de varios pasos con combinaciones concretas de parámetros → lo clasifica como **Skill** (correspondiente a `SKILL.md`).
   - Además, el mecanismo oficial **prioriza actualizar un archivo de Rule o Skill ya existente** (por ejemplo, añadir un caso borde que faltaba o corregir un comando obsoleto), evitando generar archivos duplicados a cada paso.
4. **Genera primero un Proposal y solo escribe en disco tras tu aprobación**: es el detalle de diseño que más tranquilidad da: `/learn` **nunca modifica tu configuración en silencio**. Primero presenta un Proposal legible explicando «qué archivo piensa editar, qué líneas exactas va a añadir o cambiar y por qué vale la pena guardarlo» y espera tu confirmación antes de escribirlo; si en esa conversación no hay ninguna lección reutilizable, te avisa con claridad de que no hace falta registrar nada y termina.

{% note info %}
**Un hábito que vale oro**: cada vez que dediques más de 10 minutos a ayudar al agente a sortear una peculiaridad del entorno, un parámetro de compilación o una convención implícita del equipo, **no ejecutes `/clear` enseguida**; lanza primero un `/learn`. Dedicar 20 segundos a revisar el Proposal y aprobarlo hará que todas las sesiones futuras en ese repositorio eviten automáticamente el mismo tropiezo durante los próximos meses.
{% endnote %}

---

## 5. Combinaciones diarias y problemas reales que conviene evitar

Si llevamos todos estos comandos de vuelta a una jornada real de desarrollo, en la práctica todo se reduce a cuatro rutas fijas:

| Escenario | Cadena de comandos recomendada | Objetivo principal |
| :--- | :--- | :--- |
| Cambio pequeño y claro / escribir pruebas unitarias | Ejecutar directamente en modo `auto` | Sin ceremonia innecesaria; cierre más rápido |
| Funcionalidad mediana o grande con requisitos difusos | `/grill-me` → `/compact` → `/plan` → ejecución | Eliminar el retrabajo antes de tocar la primera línea |
| Refactorización masiva con límites claros y larga duración | `/plan` → `/goal` (con los 4 criterios de aceptación) | Validar el plan y delegar la ejecución y verificación desatendida |
| Bug profundo atascado más de dos turnos | `/boost` → tras corregirlo, `/learn` | Encontrar la causa raíz desde varios ángulos y evitar que se repita |

Para cerrar, cuatro problemas reales con los que me he topado o que he visto repetir con frecuencia; evitarlos ahorra bastante tiempo y cuota:

1. **No uses `/boost` como botón de turbo permanente**: no es un interruptor gratuito para «hacer más listo» al agente; activarlo en cambios pequeños solo añade tiempo de espera y consume más cuota sin aportar beneficios reales. Para el desarrollo habitual usa el modo estándar con un `--effort` adecuado, y recurre a `/boost` únicamente cuando te quedes atascado.
2. **Lanzar `/goal` sin líneas rojas ni comandos de verificación exactos facilita que se desvíe**: sin especificar «qué no se puede tocar» y «qué comando debe salir con código `0` para darlo por válido», en un bucle desatendido el agente puede llegar a borrar casos de prueba, bajar versiones de dependencias o refactorizar código ajeno solo para sortear un error.
3. **Los Skills personalizados también se registran como `/<skill-name>`; cuidado con colisiones de nombres**: cada Skill que creas en el directorio del proyecto o a nivel global se expone directamente como comando slash (puedes ver la lista completa cargada con `/skills`). Al nombrarlos, evita nombres de comandos integrados como `plan`, `goal`, `learn`, `compact`, `config` o `resume` para prevenir ambigüedades o sobrescrituras.
4. **Desactiva la expansión de comandos slash en scripts headless con `-p`**: si tus scripts de automatización inyectan entradas de usuario, descripciones de PR, logs de error o un `git diff` dentro de `agy -p`, cualquier línea que empiece por casualidad con `/plan`, `/learn` o algún `/<skill-name>` personalizado podría expandirse de forma accidental. Añade `--disable-slash-commands` en el script (o `"disableSlashCommands": true` en un archivo de configuración dedicado) para asegurar que la entrada se trate estrictamente como texto plano.

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Artículo anterior: [Selección de modelos, Thinking Levels y gestión de tokens de contexto](/es/2026/11/28/antigravity/03-models-thinking-and-context-budget/)
- Siguiente artículo: [Rules: descubrimiento jerárquico de `AGENTS.md` / `GEMINI.md` y presupuesto de contexto](/es/2026/11/28/antigravity/05-rules-agents-md-and-budget/)
