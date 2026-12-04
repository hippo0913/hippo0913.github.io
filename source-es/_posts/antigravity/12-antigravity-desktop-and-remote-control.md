---
title: "Aplicación de escritorio Antigravity 2.0 y Remote Control"
date: 2026-11-28 19:30:00
updated: 2026-11-28 19:30:00
tags:
  - Antigravity
  - Gemini
  - MCP e Integración de Herramientas
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 12
description: "Análisis de la estructura de la interfaz de escritorio de Antigravity 2.0, la configuración global y las sobrescrituras por proyecto, los límites de colaboración con agy CLI y una guía práctica basada en pruebas reales con el daemon systemd en Linux para configurar y depurar el control remoto de sesiones locales mediante Remote Control."
cover: /img/antigravity/12-desktop-remote-cover.webp
---

En las once entregas anteriores prácticamente todo ocurrió tecleando `agy` CLI en la terminal, y es probable que ya te sientas tan cómodo con la línea de comandos que no quieras soltarla. Sin embargo, cuando integras realmente el agente en tu desarrollo diario, pronto surgen dos escenarios que resultan incómodos de manejar solo desde la terminal:

- **Supervisar tareas largas en tres o cuatro repositorios a la vez**: mientras en el proyecto A se corrigen pruebas unitarias, en el proyecto B realizas una investigación de refactorización y en el proyecto C esperas el informe de una inspección programada. Alternar entre múltiples paneles de tmux para revisar diffs y aprobar acciones se vuelve agotador;
- **Alejarte temporalmente del puesto mientras las tareas siguen corriendo en local**: bajas a comprar un café, vas en el metro o ya en casa por la noche recuerdas que el script de migración que dejaste corriendo en el equipo de la oficina quedó detenido en un paso de aprobación. ¿De verdad vas a conectar la VPN y abrir un escritorio remoto solo para pulsar «Permitir ejecución»?

La aplicación de escritorio Antigravity 2.0 y Remote Control existen precisamente para cubrir estos dos frentes. Este artículo alinea el manual oficial de Antigravity 2.0 con pruebas reales ejecutadas en Linux con `agy v1.5.19` para explicar a fondo la estructura de la interfaz de escritorio, las sobrescrituras de permisos globales y por proyecto, y el arranque y la resolución de problemas del daemon remoto con `systemd`.

<!-- more -->

![Distribución de módulos de la aplicación de escritorio Antigravity 2.0, sobrescritura por proyecto y cadena de conexión de Remote Control](/img/antigravity/12-desktop-remote-map.webp)

---

## 1. Si ya tienes `agy` CLI, ¿por qué necesitas la aplicación de escritorio Antigravity 2.0?

Antigravity 2.0 es una aplicación de escritorio independiente del IDE basada en Electron. Su propósito no es «envolver el CLI en una ventana», sino reunir en un mismo banco de trabajo **la orquestación de sesiones multiproyecto, la aprobación visual de permisos, la programación de tareas periódicas, la gestión de extensiones personalizadas, las vistas laterales de MCP Apps y la entrada multimodal**.

No es una elección excluyente frente a `agy` CLI, sino dos interfaces distintas sobre la misma base de configuración:

- **Comparten toda la configuración personalizada**: ambos leen conjuntamente `AGENTS.md`, Rules, Skills, Plugins, MCP Servers y Sidecars dentro de `~/.gemini/config/`. Las reglas y herramientas que ya configuraste en el CLI entran en vigor al instante al abrir la aplicación de escritorio;
- **Mantienen directorios independientes para artefactos y trazas de sesión**: utilizan prefijos distintos en disco (`~/.gemini/antigravity-cli/` para el estado en ejecución de `agy` CLI y `~/.gemini/antigravity/` para la aplicación de escritorio), por lo que nunca se pisan entre sí.

En la práctica, repartir las tareas según la siguiente tabla ofrece el flujo más fluido:

| Escenario de uso | Preferir `agy` CLI | Preferir escritorio Antigravity 2.0 | Motivo clave |
| :--- | :--- | :--- | :--- |
| Programación intensiva en un solo repositorio y cambios rápidos | Recomendado | Compatible | Cero cambios de contexto en la terminal; encadena fácilmente `git`, `pytest` y pipelines |
| Servidores Linux sin interfaz gráfica / desarrollo remoto por SSH | Obligatorio | No aplicable | El servidor carece de entorno gráfico; depende del CLI y del daemon residente |
| Sesiones paralelas multiproyecto y aprobaciones centralizadas | Poco cómodo | Recomendado | Cambio con un clic desde la lista `Projects` lateral y notificaciones para no perder aprobaciones |
| Pegar capturas de pantalla, revisar UI o vistas de MCP Apps | Incómodo | Recomendado | Permite arrastrar o pegar imágenes/archivos directamente y renderizar en tiempo real en el panel auxiliar derecho |
| Gestionar tareas programadas Cron y políticas de permisos | Editar JSON | Recomendado | Gestión totalmente visual de `Scheduled Tasks`, panel de `Skills` y sobrescrituras por proyecto |

Mi hábito actual es bastante fijo: para escribir código en el repositorio activo, aplicar ajustes pequeños o montar pipelines de Shell me quedo siempre en la terminal con `agy`; en cuanto el trabajo implica avanzar en paralelo en varios repositorios, adjuntar varias capturas de errores o diseños, o configurar inspecciones periódicas a largo plazo y Remote Control, abro directamente la aplicación de escritorio.

---

## 2. Anatomía de la interfaz de Antigravity 2.0: barra lateral + lienzo de conversación + panel auxiliar

La interfaz de escritorio es deliberadamente sobria: no te abruma con decenas de barras de herramientas como un IDE tradicional, sino que se divide en tres áreas principales: la barra de navegación izquierda, el lienzo de conversación central y el panel auxiliar derecho.

### 1. Los 5 módulos de la barra lateral izquierda (Left-hand Sidebar)

La barra lateral izquierda concentra los accesos globales y la gestión de activos en 5 bloques fijos:

| Nombre del módulo | Función principal | Capacidad subyacente |
| :--- | :--- | :--- |
| New Conversation | Iniciar una nueva conversación con el agente en un clic | Vincula el espacio de trabajo seleccionado y el modelo por defecto |
| Projects | Gestionar y alternar entre múltiples repositorios y espacios de trabajo locales | Cada proyecto cuenta con sobrescrituras de permisos independientes |
| Scheduled Tasks | Crear, supervisar y disparar manualmente tareas periódicas y temporizadores únicos | Se integra con tareas Cron, disparadores diferidos y automatizaciones Sidecar |
| Skills & Customizations | Explorar y activar/desactivar visualmente Skills, Rules, Plugins y MCP Servers | Corresponde a la vista integrada de configuración `customization://<dir>` |
| Settings | Configurar preferencias globales, modelos, sandbox, políticas de aprobación y control remoto | Admite políticas globales por defecto y sobrescritura granular por proyecto |

Frente al uso exclusivo del CLI, el panel `Skills & Customizations` resulta mucho más directo para comprobar si una regla o plugin realmente se cargó, sin necesidad de rebuscar cada vez entre archivos JSON y Markdown en los directorios.

### 2. Las tres interacciones frecuentes del lienzo de conversación (Chat Canvas)

El lienzo central aloja el diálogo, la confirmación de planes y el seguimiento de la ejecución. En el uso diario destacan tres atajos de entrada:

- `/` **Menú de comandos slash**: al escribir `/` se despliega la lista de flujos integrados y comandos personalizados con una breve descripción junto a cada uno; comandos como `/plan`, `/grill-me`, `/boost` o `/schedule` pueden lanzarse directamente al seleccionarlos sin memorizar la sintaxis exacta, invocando el flujo o subagente correspondiente;
- `@` **Referencias de contexto**: al escribir `@` aparece el menú de referencias que permite adjuntar con precisión cinco tipos de contexto: archivos y directorios locales, historial de conversaciones previas, salida de la sesión de terminal actual, archivos de Rules concretos (especialmente reglas manuales con `trigger: manual`) y servidores o herramientas MCP específicas;
- **Arrastrar, soltar y pegar archivos multimedia** (Media Uploads): puedes arrastrar capturas de errores, maquetas de diseño, logs en texto o documentos PDF directamente al cuadro de entrada, o pegar una captura recién tomada con `Ctrl+V` para incorporarla de inmediato como contexto multimodal del turno actual.

### 3. Panel auxiliar (Side Pane / Aux Pane)

El panel auxiliar derecho es otra de las áreas donde la experiencia de escritorio marca una clara diferencia frente a la terminal pura. Como comentamos al hablar de MCP Apps en la entrega 8 sobre `aux_pane`, los formularios interactivos renderizados por herramientas MCP, las vistas previas de arquitectura, los diagramas, los documentos de artefactos y las vistas previas de archivos de código se acoplan y despliegan en este panel lateral.

De este modo, el flujo pasa a ser «dar instrucciones y seguir los pasos a la izquierda, mientras a la derecha revisas el resultado renderizado o el diff de código», evitando saltar constantemente entre la salida de la terminal y pestañas externas del navegador.

---

## 3. Configuración global vs. sobrescritura a nivel de proyecto (Project-Level Override)

El panel `Settings` de la aplicación de escritorio divide los permisos y parámetros de ejecución en dos capas: **la configuración global actúa como base por defecto y la configuración de proyecto la sobrescribe con precisión por repositorio**. En cuanto un proyecto define sus propias sobrescrituras, todas las sesiones abiertas en ese proyecto obedecen prioritariamente a sus reglas locales.

### 1. Resumen de los 11 controles globales

Según la especificación oficial de Antigravity 2.0, la configuración global incluye 11 controles principales:

| Grupo | Opción | Alternativas clave y descripción |
| :--- | :--- | :--- |
| Modelo y ejecución | Model Selection | Selección del modelo Gemini por defecto (por ejemplo, Gemini Flash, Gemini Pro, Gemini Next) |
| Modelo y ejecución | Tool Execution Policy | Política de aprobación de comandos de terminal en 4 niveles: `always-proceed`, `request-review`, `strict` y `proceed-in-sandbox` |
| Aislamiento y límites | Terminal Sandbox | Define si los comandos de terminal del agente se ejecutan dentro de un sandbox restringido |
| Aislamiento y límites | Non-Workspace File Access | Controla la lectura y escritura de archivos fuera del directorio raíz del espacio de trabajo actual (`allow` / `ask` / `deny`) |
| Aislamiento y límites | Internet Access Policy | Controla si el agente puede realizar peticiones a la red externa (`allow` / `ask` / `deny`) |
| Reglas granulares | Permission Grants | Permite o deniega de forma global rutas de archivos, comandos y URLs concretos |
| Reglas granulares | Command Allowlist / Denylist | Listas blanca y negra de comandos de terminal siempre permitidos o siempre bloqueados |
| Reglas granulares | Browser Allowlist | Restringe los dominios a los que puede acceder la herramienta de automatización de navegador |
| Experiencia y segundo plano | Notifications | Dispara notificaciones del sistema cuando una tarea termina o se detiene esperando aprobación |
| Experiencia y segundo plano | Appearance | Tema claro/oscuro de la interfaz y ancho del lienzo de conversación |
| Experiencia y segundo plano | App Settings | Incluye evitar la suspensión del equipo (`Keep computer awake`), ejecución en segundo plano (`Run in background`) y búsqueda automática de actualizaciones |

{% note info %}
**Cómo elegir entre los 4 niveles de `Tool Execution Policy`**: para el desarrollo local diario, el punto de equilibrio más sólido es `proceed-in-sandbox`. Las lecturas, escrituras, compilaciones y pruebas unitarias habituales dentro del sandbox se ejecutan automáticamente sin cortar tu ritmo; en cuanto una operación necesita salir del sandbox (como acceder a internet, tocar rutas fuera del espacio de trabajo o ejecutar comandos de alto riesgo), aparece un aviso para solicitar tu confirmación.
{% endnote %}

### 2. Las 5 opciones sobrescribibles a nivel de proyecto

Para evitar el clásico descuido de «relajar los permisos en un repositorio personal de pruebas y dejar expuesto también el repositorio de producción de la empresa», Antigravity 2.0 permite sobrescribir individualmente 5 configuraciones clave de seguridad en cada Project (con mayor prioridad que la configuración global):

1. **File Access Policy**: sobrescribe la política global de acceso a archivos fuera del espacio de trabajo;
2. **Internet Access Policy**: sobrescribe la política global de acceso a internet;
3. **Sandbox Mode**: activa o desactiva el sandbox de terminal de manera independiente por proyecto;
4. **Auto-Execution Policy**: sobrescribe el nivel global de aprobación de `Tool Execution Policy`;
5. **Permission Grants**: lista específica de autorizaciones y denegaciones válida únicamente dentro del espacio de trabajo de ese proyecto.

Veamos un ejemplo muy práctico de estrategia en capas. Si la configuración global por defecto está en `request-review` con el sandbox activado, dos repositorios típicos pueden sobrescribirse así:

| Tipo de proyecto | Sandbox y política de ejecución | Política de archivos y red | `Permission Grants` adicionales |
| :--- | :--- | :--- | :--- |
| Laboratorio personal / repositorio del blog | Sandbox activado, `proceed-in-sandbox` | Fuera del workspace `ask` / red `allow` | Autorizar comandos frecuentes como `npm run build` y `pytest` |
| Repositorio crítico de producción | Sandbox obligatorio, `strict` | Fuera del workspace `deny` / red `deny` | Denegar explícitamente la lectura de `.env*`, `~/.ssh` y scripts de despliegue a producción |

Una vez fijado este perímetro a nivel de proyecto, las aprobaciones remotas con Remote Control se vuelven verdaderamente tranquilizadoras: incluso al pulsar «Aprobar» desde la pantalla pequeña del móvil, sabes con certeza que el agente no podrá tocar archivos sensibles fuera del espacio de trabajo ni lanzar peticiones de red no autorizadas.

---

## 4. Remote Control: controla tu agente local incluso lejos del escritorio

Cuando muchos desarrolladores oyen por primera vez hablar de controlar remotamente un agente de programación, piensan automáticamente en un sandbox en la nube (hacer `git push` del repositorio a un contenedor remoto, reinstalar dependencias, configurar variables de entorno y volver a ejecutar). Sin embargo, **el principio de funcionamiento de Remote Control es completamente distinto al de un sandbox en la nube**.

No traslada tu código a la nube para reconstruir el entorno; en su lugar, establece un **túnel de retransmisión cifrado autenticado con tu cuenta de Google**, de modo que al abrir `antigravity.google.com` en el navegador de tu móvil o de otro equipo remoto te conectas, supervisas, diriges y apruebas **la sesión real de Antigravity que sigue ejecutándose en tu estación de trabajo local o servidor de desarrollo**.

La cadena de conexión completa funciona así:

{% mermaid %}
flowchart LR
    M["Móvil / navegador remoto<br/>antigravity.google.com"] <-->|"Autenticación cuenta Google<br/>Túnel de retransmisión cifrado"| R["Servicio de retransmisión cifrado de Google<br/>Sin VPN ni reenvío de puertos públicos"]
    R <-->|"Conexión saliente persistente"| H["Host en ejecución<br/>Antigravity 2.0 App o<br/>antigravity-cli-daemon.service"]
    H --> F["Sistema de archivos local y ramas Git sin commit"]
    H --> E["Claves .env locales y caché de dependencias privadas"]
    H --> I["Servicios de intranet corporativa / acceso a bases de datos"]
    H --> P["Puertos locales de vista previa 127.0.0.1"]
{% endmermaid %}

Como el motor de ejecución permanece en tu propio equipo anfitrión, aporta tres ventajas muy difíciles de sustituir con un contenedor en la nube:

- **Cero coste de sincronización de entorno**: el código a medio editar que todavía no tiene `git commit`, tu archivo `.env` local, las cachés ya compiladas, las bases de datos de la intranet corporativa y el acceso a registros privados de artefactos siguen exactamente en su sitio;
- **Sin complicaciones de red ni túneles manuales**: el equipo anfitrión establece de forma proactiva una conexión saliente cifrada, sin necesidad de solicitar acceso VPN corporativo ni configurar reenvío de puertos en el router, Tailscale o Frp;
- **Continuidad total con la depuración local**: si el agente levanta un servicio de prueba en `127.0.0.1` en tu máquina para validar los cambios, cuando vuelves a tu escritorio encuentras exactamente el mismo estado y el mismo hilo de conversación.

Existen dos vías para activar Remote Control: el interruptor gráfico en la aplicación de escritorio y el daemon de `agy` CLI habitual en Linux y servidores.

### Vía A: activación en un clic desde la aplicación de escritorio Antigravity 2.0

Si trabajas normalmente con Antigravity 2.0 en macOS, Windows o Linux con entorno de escritorio:

1. Abre **Settings → Application** (`App Settings`) en la barra izquierda y activa el interruptor **Remote Control**;
2. En esa misma página, marca sin falta **Prevent Sleep** (`Keep computer awake`, evitar suspensión) y **Run in background** (ejecución en segundo plano) para que el equipo no se suspenda al cerrar la tapa o bloquear la pantalla;
3. Activa **Notifications** para recibir avisos al instante cuando el agente finalice una tarea larga o se detenga esperando la aprobación de un comando.

Una vez configurado, inicia sesión con la misma cuenta de Google en `antigravity.google.com` desde tu móvil u otro equipo: verás tu equipo anfitrión en la lista de instancias y podrás entrar para seguir enviando mensajes, ver la salida en streaming en tiempo real o pulsar `Approve` / `Deny`.

### Vía B: pruebas reales del daemon `agy v1.5.19` CLI en Linux

En estaciones Linux sin entorno gráfico o servidores remotos en la nube, puedes registrar directamente un daemon de usuario a nivel de sistema mediante `agy remote-control`.

![Prueba real de comandos del daemon agy remote-control en Linux y diagnóstico con systemd](/img/antigravity/12-remote-daemon-demo.webp)

Primero veamos los tres subcomandos y parámetros verificados en local con `agy v1.5.19`:

```bash
# Ver resumen de subcomandos
agy remote-control --help
# Available subcommands:
#   start    Register and start the remote-control daemon
#   status   Show the daemon's status
#   stop     Stop the daemon and unregister it

# Registrar e iniciar el demonio (se recomienda incluir siempre --name para distinguirlo fácilmente con varias máquinas)
agy remote-control start --name office-linux-box

# Válido solo en la sesión de inicio actual; se detiene al cerrar sesión (útil en equipos prestados o pruebas breves)
agy remote-control start --name temp-dev-box --session

# Consultar el estado del demonio y el nombre de la instancia
agy remote-control status

# Detener y anular el registro del demonio
agy remote-control stop
```

Conviene recordar un par de parámetros muy útiles:

- `--name <instance-name>`: define el nombre de instancia con el que esta máquina aparecerá en la web de Remote Control (por ejemplo, `office-linux-box` o `home-mac`). Si no lo pasas, el daemon genera un nombre aleatorio por defecto al arrancar por primera vez, lo que facilita las confusiones cuando gestionas varios equipos;
- **Arranque persistente por defecto vs. sesión temporal**: sin `--session`, `start` registra el daemon como un servicio residente que arranca con el sistema; al añadir `--session`, el servicio queda ligado únicamente a la sesión de inicio actual y se detiene automáticamente al cerrar sesión.

#### Error real y diagnóstico en entornos Linux sin interfaz gráfica o por SSH

Si ejecutas `agy remote-control status` directamente desde un shell no interactivo, una sesión SSH minimalista, un contenedor o una terminal en sandbox en Linux, es muy frecuente toparse con este error real (salida literal obtenida en pruebas locales):

```text
$ agy remote-control status
Daemon status: Failed to connect to bus: $DBUS_SESSION_BUS_ADDRESS and $XDG_RUNTIME_DIR not defined (consider using --machine=<user>@.host --user to connect to bus of other user)
Check logs with: journalctl --user -u antigravity-cli-daemon.service -n 50
Instance name: not assigned yet; the daemon generates one on its first start.
```

El propio mensaje revela el funcionamiento interno: en Linux, `agy remote-control` gestiona por debajo un **servicio de usuario de `systemd`** llamado `antigravity-cli-daemon.service`, que depende del bus de sesión D-Bus del usuario actual y de `XDG_RUNTIME_DIR`.

Para dejar este daemon funcionando de forma estable en un servidor Linux, sigue estos tres pasos:

```bash
# 1. Completar las variables de entorno de systemd / D-Bus del usuario actual (habitual en sesiones SSH mínimas o tras cambiar con su)
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export DBUS_SESSION_BUS_ADDRESS="unix:path=${XDG_RUNTIME_DIR}/bus"

# 2. Habilitar systemd linger para evitar que los demonios de usuario se detengan automáticamente al cerrar SSH
loginctl enable-linger "$USER"

# 3. Iniciar el demonio y verificar los registros de systemd
agy remote-control start --name office-linux-box
agy remote-control status
journalctl --user -u antigravity-cli-daemon.service -n 50
```

{% note warning %}
En contenedores Docker minimalistas o entornos antiguos/WSL1 donde `systemd` no está en ejecución (PID 1 no es `systemd`), el bus de usuario de `systemd` simplemente no existe y no podrá alojar `antigravity-cli-daemon.service`. En ese caso, habilita `systemd=true` en WSL2 o lanza el servicio directamente en el equipo anfitrión.
{% endnote %}

{% note info %}
**Lectura práctica recomendada**: si trabajas principalmente con múltiples ventanas de `agy` CLI en terminal Linux y quieres enlazar el alojamiento persistente de `antigravity-cli-daemon.service`, la reutilización del Keyring de escritorio por SSH y las notificaciones de escritorio junto con indicadores de estado en el título para múltiples sesiones, consulta [Ingeniería en práctica #1: lanzador `agyr`, aislamiento de sesiones y notificaciones de estado](/es/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/).
{% endnote %}

---

## 5. Limpieza de disco local tras sesiones prolongadas en segundo plano y control remoto

Cuando empiezas a utilizar con soltura la aplicación de escritorio y Remote Control, notarás que abres sesiones con mucha mayor frecuencia: las inspecciones programadas generan registros a diario y desde remoto creas hilos de diagnóstico en cualquier momento. Al cabo de unas semanas, el disco local acaba acumulando una gran cantidad de trazas históricas y logs de herramientas.

`agy` incorpora el subcomando `conversations` precisamente para gestionar esto; merece la pena pasar una limpieza cada una o dos semanas:

```bash
# Listar las sesiones guardadas localmente ordenadas de mayor a menor tamaño (por defecto las 20 primeras; --limit 0 muestra todas)
agy conversations list --sort size --limit 10

# Simular primero con --dry-run: previsualizar la limpieza de sesiones con más de 30 días conservando las 10 más recientes
agy conversations clean --older-than 30d --keep-recent 10 --dry-run

# Ejecutar la limpieza tras confirmar (también se puede filtrar por tamaño, p. ej., --min-size 50MB)
agy conversations clean --older-than 30d --keep-recent 10 --yes
```

Si estás escribiendo scripts de automatización o Sidecars, además de la limpieza vía CLI, el Antigravity Language Server en ejecución expone `ConversationService` mediante Connect HTTP+JSON local (con operaciones como `CreateConversation`, `ListConversations` y `UpdateConversation` para archivar o destacar sesiones), lo que facilita automatizar archivados por lotes dentro de tus flujos.

---

## 6. Los 5 errores más comunes con la aplicación de escritorio y Remote Control

Reuniendo las pruebas reales y los fallos más habituales, estos son los 5 problemas en los que es más fácil caer; repasar esta lista antes de ponerlo en marcha te ahorrará casi todos los contratiempos:

1. **Olvidar activar `Prevent Sleep` y perder la conexión al levantarte del equipo**
   Es el fallo más frecuente entre usuarios de equipos portátiles. Remote Control depende de que el equipo anfitrión permanezca activo manteniendo el túnel saliente: en cuanto cierras la tapa, se apaga la pantalla y entra en suspensión o la política de energía del sistema suspende el equipo, la instancia aparece desconectada en la web. En la aplicación de escritorio marca siempre la prevención de suspensión y la ejecución en segundo plano en `Settings → App Settings`, y revisa además la política de cierre de tapa del propio sistema operativo.
2. **Arrancar el daemon por SSH en un servidor Linux y cerrar sesión sin habilitar `linger`**
   Muchas distribuciones Linux destruyen de inmediato la instancia `systemd --user` en cuanto el usuario cierra su última sesión interactiva. Si entras por SSH, ejecutas `agy remote-control start` pero omites `loginctl enable-linger $USER`, unos segundos después de cerrar la terminal el sistema terminará `antigravity-cli-daemon.service` y al revisar desde el móvil no podrás conectarte.
3. **Iniciar sesión con una cuenta de Google distinta en el móvil o navegador externo**
   El descubrimiento de dispositivos en Remote Control está ligado estrictamente a la identidad de la cuenta de Google. Si el equipo de la oficina usa tu cuenta corporativa y el navegador del móvil entra por defecto con tu Gmail personal, la lista en `antigravity.google.com` aparecerá vacía. Al diagnosticar fallos de conexión, comprueba primero que el correo en la esquina superior derecha coincida exactamente en el equipo anfitrión y en la web remota.
4. **No asignar un nombre de instancia al tener varias máquinas de desarrollo**
   Cuando manejas a la vez una estación Linux de oficina, un Mac en casa y una máquina de pruebas, omitir `--name` hace que los nombres generados por defecto resulten difíciles de asociar a simple vista con cada máquina física. Conviene adoptar una convención tipo «ubicación-sistema-uso», como `office-linux-dev` o `home-mac-m3`, para evitar enviar comandos de depuración al equipo equivocado.
5. **Aprobar comandos de forma remota sin haber endurecido antes las políticas por proyecto**
   Revisar un diff de comandos en la pantalla pequeña del teléfono nunca es tan minucioso como en un monitor grande, y resulta fácil aprobar por inercia una acción indeseada. La práctica correcta es endurecer los **Project-Level Settings** de los repositorios críticos antes de alejarte del escritorio: forzar el sandbox, fijar el acceso fuera del espacio de trabajo y el acceso a internet en `deny`, y añadir los directorios sensibles a la lista de denegación. Con esos guardrails fijados desde la base, aprobar tareas desde el móvil es mucho más seguro.

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Anterior: [Sidecars y tareas programadas: `/schedule`, `/automation` y `sidecar.json`](/es/2026/11/28/antigravity/11-sidecars-schedule-and-automations/)
- Siguiente: [Antigravity IDE, extensiones para editores principales y automatización de navegador](/es/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
