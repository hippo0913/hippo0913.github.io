---
title: "Motor de permisos, sandbox de terminal a nivel de SO y gobernanza empresarial"
date: 2026-11-28 19:50:00
updated: 2026-11-28 19:50:00
tags:
  - Antigravity
  - Gemini
  - Ingeniería Práctica
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 14
description: "Desglose del árbol de reglas de permisos Deny > Ask > Allow en Google Antigravity, los cuatro perfiles de ejecución, problemas reales verificados en el sandbox de terminal a nivel de SO en Linux/macOS/Windows y la gobernanza empresarial con Gemini Enterprise y admin_settings.json mediante MDM."
cover: /img/antigravity/14-permissions-sandbox-cover.webp
---

En la [entrega 05](/es/2026/11/28/antigravity/05-rules-agents-md-and-budget/) hablamos de `AGENTS.md` y `.agents/rules/`, y en la [entrega 07](/es/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/) vimos cómo conectar scripts al Hook `PreToolUse` para realizar interceptaciones personalizadas. Tras publicar esos dos artículos, un lector me planteó una pregunta muy práctica: si en Rules ya especificamos «prohibido borrar archivos y prohibido leer claves» y además añadimos una capa de scripts con Hooks, ¿no es ya suficientemente seguro?

Mi conclusión tras usarlo en producción es directa: no basta, y nunca debes confiar la seguridad al prompt.

En esencia, las Rules son restricciones blandas dirigidas al modelo: cuando el contexto se alarga, el razonamiento en varios pasos se desvía o aparece una inyección de prompt en una página web externa, el modelo puede pasarlas por alto igualmente. Los Hooks sí aportan bloqueo determinista, pero dependen de que tú mismo cubras todos los casos en tus expresiones regulares y lógica de validación, y tampoco pueden impedir que un comando de compilación aparentemente legítimo lea en segundo plano credenciales de tu directorio personal o envíe paquetes a internet.

Lo que realmente evita borrados accidentales, filtración de secretos y conexiones salientes no autorizadas en última instancia son las tres capas de aislamiento estricto integradas en Google Antigravity: el motor de permisos, el sandbox de terminal a nivel de SO y el techo de políticas empresariales. En este artículo repasamos a fondo el árbol de reglas de estas tres líneas de defensa, los 4 problemas reales de sandbox que encontré en mi máquina Linux y el esquema de gobernanza empresarial mediante el despliegue de `admin_settings.json` con MDM.

<!-- more -->

## 1. Cómo se coordinan las tres capas de defensa

Antes de entrar en detalles, conviene aclarar qué responsabilidad corresponde a cada capa para no meter en `AGENTS.md` cosas que no debería gestionar Rules, ni desactivar toda la protección en cuanto el sandbox bloquea un comando por primera vez:

| Capa de defensa | Tipo de mecanismo | Qué problema resuelve | Dificultad de evasión |
| :--- | :--- | :--- | :--- |
| Rules y Prompt | Restricción blanda (instrucciones en contexto) | Estilo de código, convenciones de directorios, flujo de colaboración | Se pierde si el modelo se desvía o se trunca el contexto |
| PreToolUse Hooks | Interceptación determinista por script | Validaciones de negocio, comprobación de commits sucios, filtrado de palabras sensibles | Depende de la cobertura del script; no restringe tráfico saliente de subprocesos |
| Motor de permisos + Sandbox del SO + Línea base empresarial | Aislamiento estricto en tiempo de ejecución y a nivel de kernel | Autorización por recurso objetivo, aislamiento de sistema de archivos/red y límites organizativos | Respaldado por reglas estrictas de permisos y aislamiento del SO; la configuración local no puede superar el límite empresarial |

En el uso diario estas capas no se sustituyen entre sí, sino que se encadenan. El siguiente diagrama muestra la cadena completa de decisión desde que el agente emite una llamada a herramienta hasta su ejecución efectiva:

{% mermaid %}
flowchart TD
    A["El agente solicita una llamada a herramienta"] --> B{"Comprobación de línea base empresarial admin_settings.json"}
    B -->|"Supera el límite empresarial"| X1["Rechazo directo (no sobrescribible en local)"]
    B -->|"Cumple la línea base empresarial"| C{"Comprobación de PreToolUse Hook"}
    C -->|"El Hook devuelve deny"| X2["Bloqueo directo según las reglas del script"]
    C -->|"El Hook permite / force_ask / overwrite reescribe parámetros"| D{"Motor de reglas de permisos (Deny > Ask > Allow)"}
    D -->|"Coincide con Deny en cualquier nivel"| X3["Rechazo estricto inmediato (prevalece sobre Ask/Allow)"]
    D -->|"Requiere aprobación manual o force_ask desde Hook"| F{"¿El usuario aprueba la autorización?"}
    F -->|"Rechazado"| X4["Cancelar esta ejecución"]
    F -->|"Aprobado / coincide con Always Allow"| G["Ejecutar dentro del sandbox de terminal del SO"]
    D -->|"Coincide con Allow o pase automático en sandbox"| G
    G -->|"Éxito dentro del sandbox"| OK["Devolver resultado de ejecución"]
    G -->|"Limitado por red bloqueada o ruta fuera del workspace"| H["Buscar alternativa 100 % en sandbox; si requiere recursos del host, dividir la cadena y aprobar por separado"]
{% endmermaid %}

## 2. Motor de permisos unificado: árbol de reglas y 4 perfiles de ejecución

Antigravity no se limita a controlar comandos de terminal: mapea de forma unificada todas las capacidades a las que puede acceder el agente en 6 tipos de recursos controlados:

- `command(<prefix>)`: comandos de terminal y su prefijo de subcomando, por ejemplo `command(git status)` o `command(rm -rf)`
- `read_file(<path>)`: rutas de lectura de archivos
- `write_file(<path>)`: rutas de creación, modificación o escritura de archivos
- `mcp(<server>/<tool>)`: servidores MCP y herramientas concretas, por ejemplo `mcp(jira-internal/jira_get_issue)`
- `read_url(<domain>)`: obtención de solo lectura del contenido de un dominio específico
- `execute_url(<domain>)`: ejecución de interacciones o escritura en un dominio objetivo (como automatización de navegador)

### Regla de oro de evaluación: Deny > Ask > Allow

Todo el motor de permisos gira en torno a una única regla de prioridad inquebrantable: `Deny` siempre prevalece sobre `Ask`, y `Ask` siempre prevalece sobre `Allow`.

En cuanto configures una regla `Deny` (o añadas una entrada en Command Denylist) en cualquiera de los niveles —configuración global, configuración de proyecto o línea base empresarial—, el sistema aplicará un rechazo estricto inmediato al coincidir con esa regla, aunque exista un `Allow` en otro nivel o hayas cambiado a un perfil de ejecución automática más permisivo.

Además, el sistema protege por defecto rutas sensibles como `~/.ssh` o `.env`. En la sección Settings de la aplicación de escritorio Antigravity 2.0 también puedes configurar de forma independiente el acceso a archivos fuera del espacio de trabajo (*Non-Workspace File Access*) y el acceso a internet (*Internet Access Policy*) como `allow`, `ask` o `deny`, gestionar Command Allowlist / Denylist y Browser Allowlist por separado, y aplicar ajustes granulares por repositorio mediante Project-Level Settings.

### Comparativa de los 4 perfiles oficiales de ejecución

Al seleccionar la política de ejecución en ajustes, la interfaz y la configuración subyacente ofrecen 4 niveles. Los he resumido según nivel de riesgo y escenario recomendado:

| Perfil en interfaz | Valor de política / parámetro CLI | Comportamiento predeterminado | Escenario recomendado |
| :--- | :--- | :--- | :--- |
| Default | `proceed-in-sandbox` | Permite automáticamente operaciones seguras dentro del sandbox; en cuanto intenta salir (red, escritura fuera del workspace, comandos de alto riesgo) solicita aprobación | El más recomendable para desarrollo local diario |
| Auto | `auto` | Evalúa y permite automáticamente comandos seguros y reversibles fuera del sandbox, manteniendo bloqueadas las operaciones de alto riesgo | Repositorios locales de alta confianza con depuración frecuente entre varias herramientas |
| Request Review | `request-review` / `strict` | Desactiva la aprobación automática en sandbox o exige confirmación manual paso a paso para máxima auditabilidad | Repositorios de producción sensibles, configuraciones críticas o proyectos sujetos a auditoría de cumplimiento |
| Turbo | `always-proceed` / `--dangerously-skip-permissions` | Omite la aprobación manual y ejecuta directamente | Exclusivamente para contenedores desechables aislados o ejecución por lotes en CI; nunca dejar activo en la máquina anfitriona |

{% note warning %}
Nunca uses el modo Turbo ni `--dangerously-skip-permissions` como atajo cotidiano de productividad. Si lo activas en tu equipo anfitrión, cualquier borrado accidental del modelo, modificación involuntaria en tu directorio personal o comando disparado por una inyección de prompt externa se ejecutará de inmediato. Para el día a día, Default (`proceed-in-sandbox`) ya resulta sumamente cómodo: leer código, ejecutar pruebas unitarias y compilar dentro del sandbox ocurre sin interrupciones, y solo pide confirmación cuando algo sale realmente de los límites.
{% endnote %}

### Por qué Always Allow a veces parece «no recordar» tu aprobación

Cualquiera que lleve un tiempo usando Antigravity se habrá encontrado con esta duda: si la vez anterior pulsé «Always Allow», ¿por qué vuelve a pedirme permiso al ejecutar otro comando parecido?

La razón está en el mecanismo de generalización de autorizaciones. Cuando apruebas un comando con Always Allow, el sistema guarda una regla generalizada basada en el prefijo «binario + subcomando». Por ejemplo, si apruebas `git status`, comandos posteriores como `git status -sb` o `git status source/` pasarán automáticamente; si apruebas `blaze build`, las compilaciones siguientes con ese mismo prefijo tampoco volverán a interrumpirte.

Sin embargo, para impedir ataques de inyección encubierta, si la línea de comandos incluye cualquiera de estas 5 construcciones de shell, la coincidencia por prefijo se desactiva de inmediato y se exige coincidencia exacta de toda la cadena:

1. Sustitución de comandos: por ejemplo `$(date +%F)` o comillas invertidas
2. Expansión de variables: por ejemplo `$HOME` o `${BRANCH}`
3. Comandos envoltorio o de evaluación: `env`, `sudo`, `timeout`, `xargs`, `eval`
4. Operador de segundo plano `&` (si necesitas ejecución asíncrona, delega en el mecanismo de tareas en segundo plano de la propia herramienta en lugar de escribir `&` a mano)
5. Expansión de llaves `{a,b}`, así como comillas o escapes innecesarios

Esto explica exactamente por qué, al redactar el `AGENTS.md` de un proyecto o un Skill personalizado, insisto siempre en usar comandos literales y directos: invocar directamente el binario objetivo con rutas y argumentos explícitos, evitando anidar `xargs` o `$(...)`. Es más seguro y te ahorra tener que aceptar ventanas de aprobación cada dos minutos.

![Árbol de reglas del motor de permisos de Antigravity, sandbox de terminal del SO y prioridades de gobernanza empresarial](/img/antigravity/14-permissions-sandbox-map.webp)

## 3. Sandbox de terminal a nivel de SO: aislamiento multiplataforma y problemas reales en Linux

El motor de permisos decide «si algo tiene permiso para ejecutarse», mientras que el sandbox de terminal a nivel de SO decide «qué puede tocar el proceso una vez en marcha». Incluso si un script de compilación o un paquete npm de terceros intenta hacer algo indebido en segundo plano, el kernel del sistema operativo lo mantiene firmemente contenido dentro de su perímetro.

### Comparativa de primitivas de aislamiento por plataforma

| Sistema operativo | Primitiva de aislamiento subyacente | Perímetro predeterminado y características |
| :--- | :--- | :--- |
| Linux | Namespaces del kernel (aislamiento de montaje / red / procesos) | Lectura y escritura en el workspace actual, directorio artifact/scratch y `/tmp`; lectura de binarios del sistema; bloqueo de red saliente por defecto |
| macOS | `sandbox-exec` (perfiles Seatbelt) | Restringe estrictamente el acceso a rutas del sistema de archivos y las conexiones de red mediante un Seatbelt Profile |
| Windows | Entorno de aislamiento de procesos y tokens restringidos | Limita la escritura en el sistema de archivos y operaciones fuera de privilegios de subprocesos mediante tokens restringidos y aislamiento |

Sea cual sea el sistema operativo, la filosofía del perímetro predeterminado es idéntica: permitir el workspace actual, el directorio artifact/scratch, los binarios estándar del sistema y `/tmp`; bloquear por defecto cualquier conexión saliente a red e impedir la lectura o escritura fuera del espacio de trabajo.

Desde la línea de comandos existen además dos opciones muy útiles para depurar o endurecer el entorno:

```bash
# Forzar explícitamente la activación del sandbox de terminal al iniciar la CLI
agy --sandbox

# Sobrescribir la configuración temporalmente solo para la sesión actual sin modificar ni ensuciar settings.json local
agy --settings ./strict-sandbox-settings.json
```

### 4 problemas frecuentes de sandbox probados en Linux local

Mientras escribía esta serie de artículos sobre Antigravity, ejecuté compilaciones, renderizado de diagramas y commits completamente dentro del sandbox de Linux, y me topé de lleno con 4 de los bloqueos más habituales. Al revisar sus errores exactos y la solución correcta, verás que en más de la mitad de los casos ni siquiera hace falta desactivar el sandbox.

#### Problema 1: `git commit` falla por sistema de archivos de solo lectura y `git push` no resuelve el dominio

Al ejecutar `git add` o `git commit` dentro del sandbox suele aparecer:

```text
fatal: Unable to create '.git/index.lock': Sistema de archivos de solo lectura
```

Y al ejecutar `git push` falla directamente al no haber salida a red:

```text
ssh: Could not resolve hostname github.com: Temporary failure in name resolution
```

No es que Git esté roto: el sandbox bloquea la escritura en `.git` según su política de montaje y mantiene cortada la red saliente. La solución correcta no es sacar todo tu flujo de trabajo del sandbox, sino mantener la edición de código, la validación y la generación estática dentro del sandbox y autorizar por separado únicamente los comandos de Git en el momento final de commit y push.

#### Problema 2: `yarn build` falla con `EACCES` al leer `~/.yarnrc`, pero no hace falta salir del sandbox

Al ejecutar `yarn build` en el repositorio del blog, la terminal lanza al instante:

```text
error An unexpected error occurred: "EACCES: permission denied, open '/home/user/.yarnrc'".
```

Ocurre porque al arrancar, `yarn` intenta inspeccionar `~/.yarnrc` en el directorio personal, fuera del workspace. La primera reacción de mucha gente es omitir el sandbox para todo el comando, cuando no es necesario en absoluto: ese script lo único que hace por debajo es invocar Hexo, así que basta con llamar directamente al binario local:

```bash
./node_modules/.bin/hexo generate
```

No toca el directorio personal, no requiere red y termina en milisegundos completamente dentro del sandbox.

#### Problema 3: Puppeteer falla al renderizar PNG 2x por falta de `--database` en crashpad

Al generar diagramas en tema oscuro para los artículos con Puppeteer y Chromium headless en resolución 2x, el proceso fallaba en seco dentro del sandbox:

```text
chrome_crashpad_handler: --database is required
```

La causa es el mismo patrón: crashpad y la configuración de Chromium intentan escribir por defecto en `~/.config` dentro del directorio personal y el sandbox los bloquea. Tampoco hace falta saltar el sandbox: basta con redirigir el directorio de configuración escribible a `/tmp` (que sí está permitido) e indicar la ruta de caché:

```bash
PUPPETEER_CACHE_DIR=/home/user/.cache/puppeteer \
XDG_CONFIG_HOME=/tmp/pptr-home \
node render.js
```

Con esas variables de entorno, todo el renderizado con navegador headless se completa de forma estable dentro del sandbox sin tocar un solo archivo del directorio personal del host.

#### Problema 4: `gh` CLI y subcomandos de `agy` fallan al leer credenciales del host

Existen dos categorías de comandos que realmente necesitan acceder al estado del anfitrión:

- Al ejecutar `gh run list` o `gh pr view`, el sandbox no puede leer `~/.config/gh/hosts.yml` y pide ejecutar `gh auth login`
- Al ejecutar `agy models` o `agy agent`, el CLI intenta actualizar `~/.gemini/antigravity-cli/installation_id` y devuelve `read-only file system`

Cuando te encuentres con comandos que de verdad requieren credenciales del host o acceso a red, aplica siempre el **principio de dividir la cadena y elevar privilegios al mínimo**:

```bash
# Mal ejemplo: encadenar todo con && para omitir el sandbox hace que el script de compilación también quede fuera del aislamiento
yarn build && git add . && git commit -m "post" && git push origin main

# Práctica correcta: mantener compilación y renderizado dentro del sandbox y elevar únicamente el comando imprescindible
./node_modules/.bin/hexo generate        # Ejecutar dentro del sandbox
git push origin main                     # Solicitar aprobación solo para este comando
gh run list --limit 3                    # Solicitar aprobación solo para este comando
```

No lo veas como un paso extra innecesario. Unir «preparación + compilación + push» en una sola línea aprobada fuera del sandbox equivale a dejar sueltos en el host scripts de compilación de terceros y hooks `postinstall`; al dividirlo, el 95 % del trabajo ocurre automáticamente dentro del sandbox y solo confirmas manualmente la última orden literal imprescindible.

#### Problema 5: Usar el comodín `/**` en `read_file(...)` dentro de `permissions.deny` impide iniciar todo el sandbox

Si tienes activado `enableTerminalSandbox: true` y, por costumbre heredada de Claude Code o de patrones glob, bloqueas directorios sensibles en `~/.gemini/antigravity-cli/settings.json` así:

```json
{
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh/**)"
    ]
  }
}
```

Al inicializar el sandbox, la conversión de rutas `deny` a políticas de montaje/acceso del kernel no admite comodines y lanza `sandbox configuration error: deny ...: globs not supported.`, haciendo que **todos los comandos en sandbox fallen al arrancar**. La forma correcta es indicar la ruta exacta del directorio sin el sufijo `/**`:

```json
{
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh)"
    ]
  }
}
```

Este detalle también quedó señalado en la [entrega 2 sobre flujo diario](/es/2026/11/28/antigravity/02-agy-cli-daily-workflow/) y en [Ingeniería práctica #1](/es/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/); conviene revisarlo nada más configurar un sandbox nuevo.

![Casos reales de bloqueo en el sandbox de Linux y comparativa de división de cadena con elevación mínima](/img/antigravity/14-sandbox-policy-demo.webp)

## 4. Gobernanza empresarial: Gemini Enterprise y despliegue de `admin_settings.json` mediante MDM

Para un desarrollador individual basta con cuidar su perfil Default y el sandbox, pero en equipos de ingeniería de decenas o miles de personas confiar en acuerdos verbales del tipo «recuerden mantener el sandbox activo y no instalen plugins desconocidos» nunca evita incidentes.

Para escenarios de cumplimiento corporativo, los administradores pueden distribuir mediante Gemini Enterprise Admin Console o herramientas MDM existentes (como Jamf, Intune o Fleet) un archivo de configuración a nivel de sistema propiedad de root llamado `admin_settings.json` en los equipos de los empleados.

### Rutas de despliegue a nivel de sistema en las tres plataformas

| Sistema operativo | Ruta de sistema de `admin_settings.json` | Requisitos de permisos |
| :--- | :--- | :--- |
| macOS | `/Library/Application Support/Antigravity/admin_settings.json` | Propiedad de root; solo lectura para usuarios estándar |
| Linux | `/etc/antigravity/admin_settings.json` | Propiedad de root; solo lectura para usuarios estándar |
| Windows | `%ProgramData%\Antigravity\admin_settings.json` | Escritura solo para administradores; solo lectura para usuarios estándar |

### Cadena de prioridad en tres niveles

Una vez desplegado el archivo en disco, el tiempo de ejecución de Antigravity combina la configuración siguiendo estrictamente este orden de prioridad:

1. `admin_settings.json` (línea base empresarial propiedad de root; prioridad máxima)
2. Project-Level Settings (ajustes a nivel de proyecto)
3. User Global Settings (configuración global de usuario, como los ajustes de la app de escritorio o `~/.gemini/antigravity-cli/settings.json`)

Esto significa que, una vez fijada una línea roja en `admin_settings.json`, ni editar la configuración local, ni pulsar interruptores en la interfaz gráfica ni pasar parámetros de sobrescritura por CLI permitirá sobrepasar el techo empresarial.

### 5 controles clave que las empresas pueden bloquear de forma obligatoria

Según los requisitos más frecuentes en auditorías de cumplimiento, las organizaciones suelen cerrar estos 5 vectores con este mecanismo:

1. Bloquear el techo de permisos y modo de ejecución: fijar el nivel máximo de ejecución automática permitido y prohibir tajantemente el modo Turbo y `--dangerously-skip-permissions`, evitando estaciones de trabajo expuestas por conveniencia.
2. Forzar Terminal Sandbox y bloquear el acceso fuera del espacio de trabajo: impedir que los usuarios desactiven el sandbox y fijar Non-Workspace File Access en `deny` o `ask` para evitar escaneos entre repositorios o lecturas de claves locales.
3. Desactivar el túnel de Remote Control: en entornos financieros, gubernamentales o redes internas restringidas, deshabilitar por completo el control remoto para cumplir la norma estricta de que los datos no salgan de la intranet.
4. Restringir la lista de modelos permitidos y la pasarela API corporativa privada: autorizar solo versiones evaluadas de modelos Gemini y enrutar obligatoriamente todo el tráfico por el gateway corporativo para auditoría y anonimización.
5. Controlar el Marketplace y la lista blanca de plugins de terceros: limitar las fuentes autorizadas de instalación de Plugins y MCP, bloqueando integraciones externas no auditadas para cerrar riesgos de ataque a la cadena de suministro.

{% note info %}
Si tu equipo todavía no ha desplegado la suite completa de Gemini Enterprise, puedes adoptar una fase intermedia con «reglas de repositorio + configuración base del equipo + comprobaciones en CI»: incluir comandos de alto riesgo en la Denylist compartida, restringir rutas sensibles y pasar al despliegue centralizado de `admin_settings.json` vía MDM cuando crezca el parque de equipos.
{% endnote %}

## 5. Los 5 errores más comunes con permisos y sandbox

Para cerrar, aquí tienes los 5 fallos más frecuentes al poner esto en práctica, útiles como lista de comprobación rápida para el equipo:

1. Desactivar globalmente el sandbox o habilitar `--dangerously-skip-permissions` ante el primer error. En realidad, fallos como `yarn` leyendo `~/.yarnrc` o Puppeteer reclamando `--database` en crashpad se resuelven sin abrir ninguna brecha llamando directamente al binario local o apuntando `XDG_CONFIG_HOME` a `/tmp`.
2. Encadenar la compilación con `git push` mediante `&&` y aprobar toda la línea fuera del sandbox. En cuanto aceptas, todo el script de compilación anterior hereda permisos completos del host y anula por completo la utilidad del sandbox.
3. Olvidar la regla `Deny > Ask > Allow` y añadir entradas a la Allowlist sin entender por qué el comando sigue bloqueado. El diagnóstico debe ir siempre en orden inverso: primero revisar el `admin_settings.json` corporativo y después las reglas Deny / Denylist de proyecto y globales.
4. Abusar de comandos de una sola línea repletos de `$(...)`, `$VAR`, `env` o `xargs`, lo que desactiva la coincidencia por prefijo para prevenir inyecciones, provoca ventanas de aprobación constantes y acaba generando la falsa impresión de que Always Allow no funciona.
5. Carecer de una política compartida de equipo, permitiendo que un nuevo integrante suba al repositorio plugins con credenciales en texto plano o configuraciones de red totalmente abiertas. En repositorios críticos, fija siempre el perfil de permisos predeterminado, la lista blanca de plugins y la política de salida a red en la línea base del proyecto o en `admin_settings.json`.

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Anterior: [Antigravity IDE, extensiones para editores principales y automatización de navegador](/es/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
- Siguiente: [Desarrollo avanzado con Python SDK y guía completa de migración desde Claude Code](/es/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)
