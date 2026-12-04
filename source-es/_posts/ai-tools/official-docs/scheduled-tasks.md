---
title: "Lectura a fondo de la documentación oficial: Scheduled Tasks - Ejecutar prompts de forma programada"
date: 2026-03-27 14:40:00
updated: 2026-04-08 10:00:00
tags:
  - Claude Code
  - Hooks y Automatización
categories: [Herramientas de IA]
series: claude-code
series_index: 28
description: "Comprende en profundidad la función Scheduled Tasks de Claude Code: domina la ejecución periódica con /loop, los recordatorios únicos, las herramientas de programación cron y detalles prácticos como el mecanismo de jitter y la política de expiración."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/es/scheduled-tasks
---

> hippo: Claude Code esconde una «bomba de tiempo» —no una de verdad, sino un sistema ligero de tareas programadas tipo cron. Puedes pedirle a Claude que revise el estado de un despliegue cada pocos minutos, o que te recuerde a las 3:00 p. m. hacer commit de tu código. Este artículo es una lectura a fondo de la [documentación oficial: Run prompts on a schedule](https://code.claude.com/docs/es/scheduled-tasks).

---

## 1. Qué es esta funcionalidad

Scheduled Tasks es la función integrada de tareas programadas de Claude Code. Si alguna vez has usado `crontab` en Linux, lo entenderás al instante: en esencia es lo mismo, ejecutar automáticamente un prompt según el intervalo de tiempo configurado.

Algunos escenarios típicos de uso:

- **Sondear el estado de un despliegue**: acabas de hacer push de tu código y no quieres quedarte esperando sin hacer nada; le pides a Claude que revise cada 5 minutos si GitHub Actions ya terminó.
- **Supervisar un PR**: pedirle a Claude que verifique periódicamente el estado de revisión de un PR concreto.
- **Vigilar compilaciones largas**: lanzar una compilación que tarda mucho y dejar que Claude la supervise por ti.
- **Configurar recordatorios puntuales**: tienes una reunión a las 3:00 p. m. y quieres que Claude te avise con antelación.

> **Nota de hippo:** Si lo que necesitas es un escenario del tipo «notifícame cuando falle el despliegue», la documentación oficial también recomienda la función [Channels](https://code.claude.com/docs/es/channels): tu sistema de CI puede enviar directamente el mensaje de fallo a la sesión, sin necesidad de hacer sondeo periódico. El sondeo es ideal cuando no dispones de notificaciones push activas.

**Limitación clave: las tareas tienen alcance de sesión**. Es decir, las tareas viven dentro del proceso actual de Claude Code; si cierras la terminal, desaparecen. Esto es distinto del `crontab` tradicional —que funciona a nivel de sistema y sobrevive a reinicios— y del disparador `schedule` de GitHub Actions, que también es persistente. Scheduled Tasks es una programación temporal y ligera dentro de la sesión, pensada más bien como «mientras sigo trabajando, deja que Claude vigile esto por mí».

La documentación oficial ofrece una tabla comparativa detallada de los tres mecanismos de programación:

| Característica | Cloud | Desktop | `/loop` |
| --- | --- | --- | --- |
| Dónde se ejecuta | Nube de Anthropic | Tu equipo | Tu equipo |
| Requiere el equipo encendido | No | Sí | Sí |
| Requiere sesión abierta | No | No | Sí |
| Persiste tras reinicios | Sí | Sí | No (alcance de sesión) |
| Acceso a archivos locales | No (clonación limpia) | Sí | Sí |
| Servidores MCP | Conectores configurados por tarea | Archivos de configuración y conectores | Hereda la sesión actual |
| Solicitudes de permisos | No (ejecución autónoma) | Configurable por tarea | Hereda la sesión actual |
| Programación personalizada | Mediante `/schedule` en la CLI | Sí | Sí |
| Intervalo mínimo | 1 hora | 1 minuto | 1 minuto |

Diferencia fundamental: Cloud no necesita que tu equipo esté encendido (se ejecuta en la nube de Anthropic), Desktop necesita el equipo pero no una sesión abierta, y `/loop` requiere que la sesión siga activa.

<!-- more -->

---

## 2. Lectura a fondo de la documentación oficial

### 2.1 Programar prompts repetitivos con /loop

`/loop` es la forma más rápida de crear una tarea recurrente. Basta con indicar un intervalo opcional y un prompt: Claude creará un trabajo cron en segundo plano mientras tú sigues usando la sesión con normalidad.

**Tres formas de escribirlo:**

```bash
# Sintaxis 1: intervalo inicial — el intervalo va al principio
/loop 5m check if the deployment finished and tell me what happened

# Sintaxis 2: cláusula every al final — el intervalo va al final
/loop check the build every 2 hours

# Sintaxis 3: sin intervalo — por defecto se ejecuta cada 10 minutos
/loop check the build status
```

Claude analizará el intervalo, lo convertirá en una expresión cron y confirmará la frecuencia de ejecución junto con el ID de la tarea.

**Tabla de referencia de la sintaxis de intervalos:**

| Forma | Ejemplo | Resultado interpretado |
| --- | --- | --- |
| Token inicial | `/loop 30m check the build` | Cada 30 minutos |
| Cláusula `every` al final | `/loop check the build every 2 hours` | Cada 2 horas |
| Sin intervalo | `/loop check the build` | Cada 10 minutos por defecto |

Unidades admitidas: `s` (segundos), `m` (minutos), `h` (horas) y `d` (días). Los segundos se redondean hacia arriba al minuto más cercano, ya que la granularidad mínima de cron es de un minuto. Si el intervalo no divide de forma exacta la unidad (por ejemplo, `7m` o `90m`), Claude elegirá el intervalo entero más cercano y te informará qué valor seleccionó.

**Ejecutar en bucle otros comandos o Skills:**

```bash
# Revisar automáticamente un PR específico cada 20 minutos
/loop 20m /review-pr 1234
```

Cada vez que se dispare, Claude lo ejecutará exactamente igual que si hubieras escrito `/review-pr 1234` manualmente. Esto resulta especialmente práctico para repetir flujos de trabajo ya empaquetados.

### 2.2 Configurar recordatorios puntuales

Para recordatorios únicos no hace falta usar `/loop`; basta con describirlo en lenguaje natural. Claude creará una tarea de disparo único que se elimina automáticamente tras ejecutarse.

```bash
# Sintaxis 1: especificar una hora concreta
remind me at 3pm to push the release branch

# Sintaxis 2: especificar un tiempo relativo
in 45 minutes, check whether the integration tests passed
```

Claude fijará la hora de ejecución al minuto y la hora exactos mediante una expresión cron y te indicará cuándo se disparará. No necesitas escribir expresiones cron a mano: simplemente dilo de forma natural.

### 2.3 Gestionar tareas programadas (CronCreate / CronList / CronDelete)

Gestionar las tareas también es muy sencillo y puedes hacerlo directamente en lenguaje natural:

```bash
# Ver todas las tareas programadas actuales
what scheduled tasks do I have?

# Cancelar una tarea (basta con describirla en lenguaje natural)
cancel the deploy check job
```

Por debajo, Claude utiliza tres herramientas para administrar las tareas, y también puedes invocarlas directamente:

```bash
# Crear una tarea directamente con CronCreate para controlar con precisión la expresión cron
# Comprobar el estado de CI todos los días a las 9:07
CronCreate with cron: "7 9 * * *" prompt: "check CI status" recurring: true
```

**Tabla comparativa de las tres herramientas cron:**

| Herramienta | Propósito | Parámetros clave |
| --- | --- | --- |
| `CronCreate` | Crear una nueva tarea | Expresión cron de 5 campos, prompt, si es recurrente |
| `CronList` | Listar todas las tareas | Sin parámetros; devuelve ID de tarea, programación y prompt |
| `CronDelete` | Cancelar una tarea | ID de tarea de 8 caracteres |

Cada tarea tiene un **ID de 8 caracteres**, que se pasa a `CronDelete` para cancelarla. Una misma sesión puede mantener hasta **50** tareas programadas de forma simultánea.

### 2.4 Cómo se ejecutan las tareas: momento de disparo, jitter, zona horaria y expiración

Esta sección es fundamental para comprender el comportamiento real de Scheduled Tasks.

**Zona horaria:** todas las horas utilizan tu zona horaria local (Local Timezone), no UTC. `0 9 * * *` significa las 9:00 a. m. en tu propia zona horaria.

**Mecanismo de jitter (desfase determinista):** para evitar que todas las sesiones de Claude Code saturen la API en el mismo instante, el planificador aplica un desplazamiento determinista. Este desfase se deriva del ID de la tarea, por lo que siempre es idéntico para la misma tarea.

**Tabla de comportamiento del jitter:**

| Tipo de tarea | Regla de jitter | Ejemplo de impacto real |
| --- | --- | --- |
| Tareas recurrentes | Retraso de hasta el 10 % del periodo, con un tope de 15 minutos | Una tarea cada hora puede dispararse en cualquier momento entre `:00` y `:06` |
| Tareas puntuales (en punto / y media) | Adelanto de hasta 90 segundos | Un recordatorio para las 3:00 puede dispararse a las 2:58:30 |
| Tareas puntuales (ni en punto ni y media) | No se aplica jitter | Un recordatorio para las 3:07 se dispara exactamente a las 3:07 |

Si necesitas una hora exacta, basta con elegir un minuto que no sea `:00` ni `:30`, por ejemplo `3 9 * * *` en lugar de `0 9 * * *`.

**Expiración a los 7 días:** las tareas recurrentes caducan automáticamente **7 días** después de su creación; al expirar, se ejecutan una última vez y se autoeliminan. Esto evita que un bucle olvidado siga ejecutándose indefinidamente. Si necesitas una tarea de mayor duración, cancélala y vuelve a crearla antes de que expire, o bien utiliza Cloud Scheduled Tasks o Desktop Scheduled Tasks.

### 2.5 Referencia de expresiones cron

`CronCreate` acepta expresiones cron estándar de 5 campos: `minute hour day-of-month month day-of-week`.

Todos los campos admiten comodines (`*`), valores únicos (`5`), pasos (`*/15`), rangos (`1-5`) y listas separadas por comas (`1,15,30`).

**Tabla rápida de expresiones cron:**

| Expresión | Significado |
| --- | --- |
| `*/5 * * * *` | Cada 5 minutos |
| `0 * * * *` | Cada hora en punto |
| `7 * * * *` | En el minuto 7 de cada hora |
| `0 9 * * *` | Todos los días a las 9:00 (hora local) |
| `0 9 * * 1-5` | De lunes a viernes a las 9:00 (hora local) |
| `30 14 15 3 *` | El 15 de marzo a las 14:30 (hora local) |

En el campo del día de la semana, `0` o `7` representan el domingo y `6` representa el sábado.

**Sintaxis no admitida:** no se admite ninguna extensión como `L` (último día del mes), `W` (día laborable más cercano), `?` (sin especificar) ni alias con nombres (`MON`, `JAN`). Solo se aceptan expresiones numéricas estándar de 5 campos.

**Un error frecuente:** cuando tanto el día del mes como el día de la semana están restringidos al mismo tiempo (por ejemplo `0 9 15 * 1`, que significa «el día 15 de cada mes O todos los lunes»), basta con que coincida cualquiera de los dos campos para que se dispare. Es la semántica estándar de `vixie-cron`, no un bug.

### 2.6 Desactivación y limitaciones

**Cómo desactivarlo:**

```bash
# Deshabilitar por completo el programador cron
export CLAUDE_CODE_DISABLE_CRON=1
```

Una vez configurada esta variable, tanto las herramientas cron como `/loop` quedan deshabilitadas y las tareas existentes dejan de dispararse.

**Tres limitaciones inherentes:**

1. **Solo se dispara mientras está en ejecución y libre**: si cierras la terminal o finalizas la sesión, todas las tareas desaparecen.
2. **No recupera disparos perdidos**: si Claude está ocupado con una tarea larga y se pasa una hora de disparo, al quedar libre ejecutará solo una compensación única, no una por cada intervalo perdido.
3. **No persiste entre reinicios**: reiniciar Claude Code elimina todas las tareas con alcance de sesión.

Si necesitas ejecución desatendida, conviene pasar a Cloud Scheduled Tasks, al disparador `schedule` de GitHub Actions o a Desktop Scheduled Tasks.

---

## 3. Experiencia práctica de hippo

> hippo: A continuación comparto mi experiencia real utilizando Scheduled Tasks, incluidos los problemas reales con los que me encontré y las lecciones aprendidas.

### Escenario 1: sondear el estado de compilación en GitHub Actions

Después de hacer push a `master`, suelo usar `/loop` para vigilar la compilación:

```bash
/loop 5m check the latest GitHub Actions run on master and tell me if it succeeded or failed
```

Así puedo seguir programando mientras Claude revisa el estado cada 5 minutos y me avisa en cuanto el flujo termina con éxito o falla. Una vez completada la compilación, simplemente cancelo la tarea manualmente.

### Escenario 2: recordatorio antes de una reunión para subir código

Cuando tengo una reunión por la tarde y necesito subir mis cambios con antelación:

```bash
remind me 15 minutes before 3pm to commit and push my current changes
```

Este tipo de recordatorio puntual es sumamente cómodo: lo configuras una vez y te olvidas de tener que recordarlo.

### Problema real 1: los retrasos al dispararse me desconcertaron durante un buen rato

Una vez configuré una tarea para revisar cada minuto, pero noté que a veces Claude tardaba varios minutos en responder. Más tarde entendí el motivo: el planificador encola las tareas con baja prioridad; si en ese momento Claude está atendiendo otra solicitud tuya (por ejemplo, analizando código), la tarea programada espera hasta que termine el turno actual. No es un bug, funciona así por diseño. Si configuras una frecuencia muy alta (como cada minuto) mientras Claude suele estar procesando peticiones complejas, el intervalo real entre disparos será mucho mayor que el configurado.

### Problema real 2: una tarea recurrente olvidada caducó sin darme cuenta

Configuré una verificación diaria con la idea de que siguiera ejecutándose durante más tiempo. Al final comprobé que la tarea ya había desaparecido: las tareas recurrentes caducan automáticamente a los **7 días**. Aunque 7 días ya es bastante más tiempo que antes, para programaciones de mayor duración sigue haciendo falta una solución persistente. Desde entonces mi criterio es claro: para tareas a largo plazo uso el disparador `schedule` de GitHub Actions, y reservo `/loop` únicamente para sondeos a corto plazo.

---

## 4. Preguntas frecuentes

**P: ¿Las tareas configuradas con `/loop` siguen existiendo tras reiniciar Claude Code?**
R: No. Todas las tareas tienen alcance de sesión y desaparecen al salir o reiniciar. Para programación persistente, utiliza GitHub Actions o Cloud Scheduled Tasks.

**P: Necesito que se dispare a una hora exacta, ¿cómo evito el jitter?**
R: Evita las horas en punto (`:00`) y las medias horas (`:30`). Usa `3 9 * * *` en lugar de `0 9 * * *` para que no se aplique la regla de jitter de tareas puntuales. Las tareas recurrentes seguirán teniendo un retraso de hasta el 10 % de su periodo, pero el desplazamiento es fijo: la misma tarea siempre tendrá exactamente el mismo desfase.

**P: ¿Cuántas tareas se pueden programar a la vez?**
R: Hasta 50 tareas. Es más que suficiente para cualquier escenario de uso habitual.

**P: ¿Se admite la sintaxis cron `L` (último día del mes) y `W` (día laborable más cercano)?**
R: No. Solo se admiten expresiones cron numéricas estándar de 5 campos, incluidos comodines, valores únicos, pasos, rangos y listas separadas por comas. No se admite ninguna sintaxis extendida como `L`, `W`, `?`, `MON` o `JAN`.

**P: ¿Qué significa «no recupera disparos perdidos» en las tareas recurrentes?**
R: Supongamos que configuraste una comprobación cada 5 minutos, pero Claude estuvo ocupado durante 20 minutos procesando otra solicitud. Aunque durante ese lapso habrían correspondido 4 disparos, al quedar libre Claude solo ejecutará una comprobación compensatoria, en lugar de dispararse 4 veces seguidas.

---

## 5. Resumen

Scheduled Tasks es el sistema ligero de tareas programadas dentro de sesión de Claude Code: usa `/loop` para sondeos periódicos, lenguaje natural para recordatorios puntuales y `CronCreate`/`CronList`/`CronDelete` para una gestión precisa. Recuerda tres puntos clave: las tareas tienen alcance de sesión (desaparecen al salir), las tareas recurrentes expiran automáticamente a los 7 días y evitar las horas en punto te permite eludir el jitter. Si necesitas ejecución persistente y desatendida, recurre a GitHub Actions o Cloud Scheduled Tasks.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Aspectos legales y cumplimiento](/es/2026/03/02/ai-tools/official-docs/legal-and-compliance/)
- Siguiente: [Guía rápida práctica de la CLI de Claude Code](/es/2026/04/03/ai-tools/claude-code-cli-cheatsheet/)

---

*Artículo basado en la lectura a fondo de [Run prompts on a schedule](https://code.claude.com/docs/es/scheduled-tasks)*

*Última actualización: 2026-04-08*
