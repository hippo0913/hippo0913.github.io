---
title: "Lectura a fondo de la documentación oficial: Claude Code en Slack"
date: 2026-03-07 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP e Integración de Herramientas
categories: [Herramientas de IA]
series: claude-code
series_index: 22
description: "Menciona a @Claude directamente en Slack para que escriba código, corrija errores y cree PR por ti. Este artículo explica en detalle la detección automática de intención, la arquitectura de colaboración en dos extremos, la recopilación de contexto y los problemas reales de uso."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/es/slack
---

> 💬 hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code.

---

## 1. Qué es esta funcionalidad

Imagina esta situación: estás discutiendo un error con un compañero en un canal de Slack y, a mitad de la conversación, descubren que hay que modificar el código. El flujo tradicional implica abrir el IDE, localizar el archivo, editar el código y abrir un PR, lo que lleva al menos una decena de minutos.

Ahora basta con escribir en Slack `@Claude añade un campo email en user.ts`. Claude analiza automáticamente tu mensaje, determina que se trata de una tarea de programación, crea una Code Session (una sesión de programación independiente) en `claude.ai/code`, realiza los cambios por ti y, al terminar, te menciona (`@tú`) con botones de acción.

Ese es el posicionamiento central de **Claude Code in Slack**: **Slack actúa como punto de entrada para asignar tareas y panel de notificaciones, mientras que el trabajo real sobre el código se ejecuta en la versión web de `claude.ai/code`**. La división de responsabilidades es clara: Slack recibe instrucciones y envía resultados; la web ejecuta la programación y muestra el diff completo.

La documentación oficial destaca 4 casos de uso típicos:

| Caso de uso | Escenario |
|------|------|
| Investigación y corrección de errores | Pedir directamente a Claude dentro de un hilo de discusión de un bug que localice y corrija el problema |
| Modificaciones rápidas tras revisión de código | Al detectar un problema revisando un PR, pedirle directamente a Claude que lo corrija |
| Depuración colaborativa | Invitar a Claude a analizar el problema y escribir código durante una conversación entre varias personas |
| Ejecución de tareas en paralelo | Mencionar a `@Claude` varias veces simultáneamente para crear múltiples sesiones independientes en paralelo |

<!-- more -->

---

## 2. Lectura a fondo del tutorial oficial

### 2.1 Flujo de trabajo principal y detección automática

El flujo completo consta de 6 pasos:

```text
1. Mencionas a @Claude en Slack para asignar una tarea
   ↓
2. Claude analiza la intención del mensaje
   ↓
3. Si detecta una tarea de programación → crea una Session en claude.ai/code
   ↓
4. Claude trabaja en esa Session y envía actualizaciones de progreso a Slack
   ↓
5. Al terminar, te menciona (@tú) y muestra botones de acción
   ↓
6. Haces clic para revisar/crear el PR o continuar la conversación en la web
```

El **mecanismo de detección automática** es la pieza clave aquí. Cuando mencionas a `@Claude`, no se limita a reenviar el mensaje a la web, sino que analiza primero su contenido:

- **Clasificado como tarea de programación**: por ejemplo, "añade un registro en `auth.ts`" o "corrige el error de puntero nulo en la función `login`"; son mensajes que contienen nombres de archivos, funciones o palabras clave explícitas de operaciones sobre código. Claude redirige automáticamente la solicitud a la web para crear una Code Session.
- **Clasificado como pregunta general**: por ejemplo, "Claude, ¿qué es mejor para escribir una CLI, Go o Rust?"; se trata de una consulta de conocimiento, por lo que Claude responde directamente en Slack como asistente de chat.

**Sin embargo, la detección automática no siempre acierta.** A veces quieres que Claude escriba código, pero lo interpreta como una conversación normal: para esos casos existe el botón **Retry as Code**. Al hacer clic, Claude fuerza el reprocesamiento del mensaje como tarea de programación y crea una sesión en la web.

```slack
# Detectado automáticamente como tarea de código (incluye nombre de archivo + verbo de acción)
@Claude Añade una validación de user_id en api/handler.go que devuelva 400 cuando esté vacío

# Detectado automáticamente como chat (consulta de conocimiento)
@Claude ¿Cuáles son las mejores prácticas de error handling en Go?

# Activar manualmente como tarea de código (cuando la intención es ambigua)
@Claude Ayúdame a resolver el problema que acabamos de comentar
→ ¿Claude respondió en modo chat? Haz clic en "Retry as Code" para forzarlo como tarea de código
```

> 💬 hippo: **Retry as Code** es un botón muy fácil de pasar por alto. Si estás seguro de que tu solicitud es una tarea de programación y Claude solo devolvió texto, no vuelvas a escribir el mensaje de inmediato: prueba primero este botón.

### 2.2 Requisitos previos y configuración inicial

No todos los usuarios pueden utilizar esta integración de inmediato. Debes cumplir estos 4 requisitos previos:

| Requisito | Detalles |
|---|---|
| Plan de Claude | Pro, Max, Teams o Enterprise (con licencia premium que incluya Claude Code) |
| Claude Code en la web | Debes tener habilitado el acceso a `claude.ai/code` |
| Conexión de cuenta de GitHub | Al menos un repositorio de GitHub autenticado y conectado a Claude Code |
| Autenticación en Slack | Tu cuenta de Slack vinculada a tu cuenta de Claude mediante la Claude App |

Los pasos de configuración son los siguientes:

**Paso 1: Instalar la Claude App**

Pide al administrador del espacio de trabajo de Slack que busque "Claude" en el Slack App Directory y la instale.

**Paso 2: Conectar tu cuenta (App Home)**

```bash
# Pasos en Slack
1. Barra lateral izquierda → Apps → Claude
2. Abre la pestaña Claude App Home
3. Haz clic en el botón "Connect Account"
4. El navegador abrirá claude.ai; inicia sesión y autoriza
5. Vuelve a Slack y confirma que aparece el estado "Connected"
```

> 💬 hippo: **App Home** no es solo el punto de entrada para vincular tu cuenta, sino también el primer lugar donde revisar cuando surja algún problema. Si algo falla, empieza comprobando el estado de la conexión aquí.

**Paso 3: Habilitar la versión web y conectar repositorios**

Visita `claude.ai/code` y confirma que puedes abrirlo con normalidad. Luego ve a **Settings → Repositories** y conecta al menos un repositorio de GitHub.

**Paso 4: Invitar a Claude al canal**

Instalar la aplicación no le otorga acceso a todos los canales; debes invitarla explícitamente:

```slack
/invite @Claude
```

Solo en los canales a los que Claude se haya unido podrás mencionar a `@Claude` para iniciar una Code Session.

### 2.3 Recopilación de contexto y selección de repositorio

¿Cómo comprende Claude lo que necesitas? Mediante dos mecanismos de recopilación de contexto.

**Modo hilo**: cuando mencionas a `@Claude` dentro de un hilo, lee todo el historial de la conversación de ese hilo. Es el modo de uso recomendado: discute el problema en un hilo, acumula contexto y al final menciona a `@Claude` para asignar la tarea.

```slack
👤 Colega A: Esta API devolvió 500; los registros muestran que user_id está vacío
👤 Colega B: Seguramente falta validar los parámetros en /api/user/:id
👤 Tú: @Claude Añade una validación de user_id en api/handler.go,
        devolviendo 400 si está vacío en lugar de seguir consultando la base de datos
```

Claude comprenderá el contexto del "error 500", "`user_id` vacío" y la "validación de parámetros", y escribirá una validación acorde a lo discutido.

**Modo canal**: si mencionas a `@Claude` directamente en el canal (fuera de un hilo), lee los mensajes recientes del canal para buscar contexto relevante. La precisión del contexto es menor que en el modo hilo, por lo que conviene reservarlo para tareas sencillas.

**Selección automática de repositorio**: Claude identifica el repositorio automáticamente a partir de la conversación. Si coinciden varios repositorios, muestra un menú desplegable para que elijas. También puedes indicar el nombre del repositorio de forma explícita para evitar equivocaciones:

```slack
@Claude En el repositorio myorg/web-admin, añade registros a la función login en auth.ts,
guardando nombre de usuario, hora de inicio de sesión y dirección IP con el nivel info de winston; no crees un PR al terminar
```

### 2.4 Permisos, botones y comparativa entre ambos extremos

**Control de permisos a nivel de usuario**: cada sesión se ejecuta bajo tu propia cuenta de Claude, su consumo cuenta contra los límites de tu plan personal, solo tiene acceso a los repositorios que tú hayas conectado y su historial aparece en `claude.ai/code`. Los administradores controlan el alcance de uso decidiendo a qué canales se permite invitar a Claude.

**Detalle de los 4 botones de acción**:

| Botón | Función | Cuándo usarlo |
|---|---|---|
| **View Session** | Abre la sesión completa de Claude Code en el navegador | Revisar todo el trabajo realizado, ver el diff completo, continuar la sesión o pedir cambios adicionales |
| **Create PR** | Crea un pull request directamente a partir de los cambios de la sesión | Cuando ya confirmaste que los cambios son correctos y quieres enviarlos rápidamente |
| **Retry as Code** | Fuerza el reintento como tarea de programación | Cuando Claude respondió inicialmente como asistente de chat pero querías una sesión de código |
| **Change Repo** | Cambia a otro repositorio | Cuando Claude seleccionó el repositorio equivocado y necesitas elegir otro de la lista desplegable de repositorios conectados |

**¿Qué puede hacer Slack y qué puede hacer la web?** Esta comparativa es clave para entender toda la integración:

| Capacidad | Slack | Web (`claude.ai/code`) |
|------|----------|--------------------------|
| Iniciar una tarea de programación | Sí (`@Claude`) | Sí |
| Ver el progreso de ejecución | Actualizaciones breves de estado | Proceso completo en tiempo real |
| Revisar cambios de código | Resumen descriptivo | Diff completo y comparación por archivo |
| Continuar la conversación | Requiere abrir la web | Directamente en la misma sesión |
| Crear PR | Clic en botón | Configuración completa del PR |
| Editar código | No compatible | Edición directa |

> 💬 hippo: En resumen, desde Slack solo puedes "asignar tareas" y "pulsar botones"; para ver exactamente qué código se modificó, tienes que ir a la versión web.

**Limitaciones actuales**:

| Limitación | Descripción |
|------|------|
| Solo GitHub | Actualmente solo admite repositorios de GitHub; aún no es compatible con GitLab ni Bitbucket |
| Un PR por sesión | Cada sesión solo puede crear un único pull request |
| Límites de tasa | Las sesiones consumen el límite de tasa de tu plan personal de Claude |
| Requiere acceso web | Los usuarios sin permisos para Claude Code en la web solo recibirán respuestas de chat estándar |

---

## 3. Experiencia práctica de hippo

> 💬 hippo: Estos son algunos problemas reales con los que me encontré al usarlo en el día a día:

### 3.1 Errores al elegir el repositorio

Tengo varios proyectos frontend con nombres muy parecidos (`web-app`, `web-admin`, `web-mobile`). Cuando en Slack escribía algo como "modifica el proyecto web", Claude se equivocaba de repositorio con frecuencia.

La solución es **escribir el identificador completo `org/repo-name` en la solicitud**:

```slack
# ❌ Fácil elegir el repositorio equivocado
@Claude Modifica la página de inicio de sesión del proyecto web

# ✅ Especificar explícitamente
@Claude En el repositorio myorg/web-admin, modifica la lógica de validación de la página de inicio de sesión
```

### 3.2 Pérdida de contexto en hilos largos

En un hilo de discusión de un bug con más de 50 mensajes, cuando mencioné a `@Claude` pareció leer solo una parte inicial y propuso una solución completamente equivocada.

La solución es **incluir los datos clave directamente en la solicitud**, en lugar de esperar que extraiga todo del historial de mensajes:

```slack
# ❌ Depender del contexto histórico
@Claude Ayúdame a corregir ese bug

# ✅ Incluir la información clave en la solicitud
@Claude Ayúdame a corregir el bug de puntero nulo en user.service.ts; el problema está en que
getUserById no maneja el caso en que id es null y debería devolver 404 en lugar de lanzar una excepción
```

### 3.3 Mis recomendaciones

**1. Tareas cortas: asignar desde Slack + revisar en la web; tareas largas: directo a la web**

Cambiar una línea de configuración o añadir un campo encaja muy bien en Slack. Refactorizar un módulo o desarrollar una funcionalidad nueva conviene hacerlo directamente en la web. La regla práctica es sencilla: si puedes explicar el requerimiento con claridad en un solo mensaje, usa Slack; si hacen falta varias rondas de ida y vuelta para definirlo, ir directo a la web es mucho más eficiente.

**2. Define criterios de finalización claros**

Indica a Claude el entregable exacto que esperas en lugar de darle instrucciones vagas:

```slack
# ❌ Ambiguo
@Claude Añade logs

# ✅ Específico
@Claude Añade registros a la función login de auth.ts guardando nombre de usuario, hora de inicio de sesión
y dirección IP con el nivel info de winston; no crees un PR al terminar
```

**3. Adopta el hábito de usar View Session**

En Slack solo verás un resumen del tipo "Completé xxx", sin mostrar qué archivos exactos cambiaron. En cuanto recibas la notificación de finalización, haz clic primero en **View Session** para revisar el diff completo y confirmar que todo coincide con lo esperado antes de crear el PR.

---

## 4. Preguntas frecuentes y solución de problemas

### 4.1 La sesión no se inicia

**Síntoma**: al mencionar a `@Claude`, solo recibes una respuesta de chat normal y no se crea ninguna Code Session.

| Problema | Paso de diagnóstico | Solución |
|------|----------|----------|
| Conexión desconectada | Abre Claude App Home y verifica el estado | Si aparece "Connect Account", vuelve a conectar la cuenta |
| Sin permisos en la web | Accede a `claude.ai/code` | Si ves un error 403 o un aviso de suscripción, comprueba que tu plan incluya permisos de Code |
| Repositorio no conectado | `claude.ai/code` → Settings → Repositories | Confirma que exista al menos un repositorio conectado |
| Detección de intención incorrecta | Revisa el tipo de respuesta de Claude | Haz clic en **Retry as Code** para forzar el reintento como tarea de programación |

### 4.2 Errores de autenticación

**Síntoma**: aparece un error de autenticación o no es posible crear la sesión.

```bash
# Pasos de solución de problemas
1. Abre Slack → Apps → Claude → App Home
2. Haz clic en Disconnect para desconectar
3. Actualiza la página
4. Haz clic en Connect Account para volver a conectar
5. Confirma en el navegador que iniciaste sesión con la cuenta correcta de Claude
6. Si sigue fallando, revisa claude.ai → Settings → Plan para confirmar los permisos de tu plan
```

> 💬 hippo: Un problema muy común entre quienes tienen varias cuentas es tener iniciada la sesión personal en el navegador mientras Slack está vinculado a la cuenta de trabajo. Asegúrate de que ambas coincidan.

### 4.3 El repositorio no aparece o se selecciona el incorrecto

| Problema | Solución |
|------|----------|
| El repositorio no está en la lista | Ve a Settings → Repositories en `claude.ai/code` y conecta ese repositorio |
| Está conectado pero no aparece | Intenta desconectar y volver a autorizar tu cuenta de GitHub |
| Claude eligió el repositorio incorrecto | Haz clic en el botón **Change Repo** para seleccionarlo manualmente |
| Se equivoca repetidamente | Especifica el nombre completo del repositorio en la solicitud: `@Claude en org/repo-name...` |

### 4.4 Otras preguntas frecuentes

**P: ¿Se pueden ejecutar varias tareas a la vez?**

R: Sí. Cada solicitud a `@Claude` crea una sesión independiente sin interferir con las demás. Es ideal para procesar en paralelo varios cambios pequeños.

**P: ¿Qué pasa si una sesión expira?**

R: Las sesiones expiradas siguen estando disponibles en el historial de `claude.ai/code`; puedes consultar los cambios de código previos y también continuar la conversación desde la web.

**P: ¿Los miembros de mi equipo pueden ver mis sesiones?**

R: En los planes Teams y Enterprise, las sesiones son visibles automáticamente para la organización. En los planes personales, las sesiones son privadas.

---

## 5. Resumen

El valor principal de Claude Code in Slack consiste en **reducir la fricción para iniciar tareas de programación**: puedes delegar el trabajo justo donde se discute el bug, sin cambiar de herramienta ni abrir el IDE.

Recuerda tres puntos clave:
1. **Especifica explícitamente el repositorio y los archivos** para evitar que Claude elija mal.
2. **Incluye contexto suficiente en tu solicitud** en lugar de depender únicamente del historial de mensajes.
3. **Revisa los cambios en la versión web**; utiliza Slack solo para ver resúmenes y pulsar los botones de acción.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Claude Code GitLab CI/CD](/es/2026/03/08/ai-tools/official-docs/gitlab-ci-cd/)
- Siguiente: [Lectura a fondo de la documentación oficial: Descripción general del despliegue empresarial](/es/2026/03/06/ai-tools/official-docs/third-party-integrations/)

---

*Artículo basado en la lectura a fondo de [Claude Code in Slack - Claude Code Docs](https://code.claude.com/docs/es/slack)*

*Última actualización: 2026-03-31*
