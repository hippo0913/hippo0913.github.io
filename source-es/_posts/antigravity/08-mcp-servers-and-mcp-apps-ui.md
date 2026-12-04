---
title: "MCP y MCP Apps: integración de herramientas externas e interfaces embebidas ui://"
date: 2026-11-28 18:50:00
updated: 2026-11-28 18:50:00
tags:
  - Antigravity
  - Gemini
  - MCP e Integración de Herramientas
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 8
description: "Análisis detallado de la integración MCP en Google Antigravity (Stdio / Streamable HTTP), los comandos agy mcp y la carga diferida para ahorrar tokens, junto con una inmersión en MCP Apps basado en SEP-1865 (iframe aislado ui://, puntos de entrada en la barra lateral, CSP y depuración con recarga en caliente)."
cover: /img/antigravity/08-mcp-apps-cover.webp
---

En los artículos anteriores vimos cómo Rules, Skills y Hooks resuelven cómo piensa el agente en local, qué flujo sigue para trabajar y cómo interceptar acciones antes de que se ejecuten. Sin embargo, en cuanto llevas Antigravity al flujo diario de desarrollo, aparece enseguida otra necesidad imprescindible: consultar tickets internos de Jira, leer la documentación más reciente de librerías de terceros, controlar el navegador local para depurar páginas o renderizar los resultados directamente como un tablero interactivo editable.

Todas estas capacidades se integran a través de **MCP (Model Context Protocol)**. Pero al llevar MCP a la práctica, suele haber tres obstáculos habituales:

1. **El servidor remoto no conecta**: copias una URL `/sse` sacada de documentación antigua en la configuración y el handshake falla una y otra vez;
2. **El contexto se encarece de golpe**: apenas conectas tres o cuatro servidores como `chrome-devtools`, `memory` y `context7`, el contexto ya consume entre 10,000 y 20,000 tokens antes siquiera de escribir una línea de código;
3. **La salida en texto plano ofrece mala interactividad**: listas de incidencias, tableros de tareas o vistas previas de esquemas de base de datos se vuelcan en cientos de líneas de Markdown, y para cambiar un simple estado tienes que volver a escribir un mensaje para que el modelo ejecute todo de nuevo.

Con base en pruebas locales sobre `agy v1.5.19` y en las especificaciones oficiales `mcp_servers.md` y `mcp-app-development`, en este artículo desglosamos por completo la configuración de transporte MCP en Antigravity, la gestión desde la línea de comandos, el mecanismo de carga diferida (Lazy Loading) para ahorrar tokens y **MCP Apps (interfaces interactivas embebidas `ui://`)**, una capacidad que todavía pocos aprovechan.

<!-- more -->

![Arquitectura de transporte MCP y mecanismo de comunicación por iframe aislado ui:// en MCP Apps](/img/antigravity/08-mcp-and-apps-map.webp)

---

## 1. Ubicación de configuración MCP, dos transportes y la trampa de `/sse`

En Antigravity, los MCP Server se declaran de forma unificada en `mcp_config.json`, en dos ubicaciones según su ámbito de aplicación:

| Ubicación de configuración | Ámbito | Espacio de nombres y soporte de variables | Escenarios recomendados |
| :--- | :--- | :--- | :--- |
| `~/.gemini/config/mcp_config.json` | Global, activo automáticamente en todas las sesiones | Usa tal cual el nombre configurado para el servidor | Herramientas personales de uso diario (documentación, memoria persistente, depuración de navegador) |
| `plugins/<name>/mcp_config.json` | Se activa o desactiva junto con el plugin al que pertenece | Añade automáticamente el prefijo `<plugin>_<server>`; soporta `${PLUGIN_ROOT}` y `${PLUGIN_DATA}` | Herramientas compartidas en equipo y MCP Apps con interfaz frontend propia |

### 1. Solo dos transportes soportados: Stdio y Streamable HTTP

Un archivo `mcp_config.json` estándar tiene este aspecto:

```json
{
  "mcpServers": {
    "sqlite-helper": {
      "command": "sqlite-mcp-server",
      "args": ["/path/to/database.db"],
      "env": {
        "DB_READONLY": "true"
      }
    },
    "remote-service": {
      "url": "https://mcp.mycompany.com/mcp"
    }
  }
}
```

Los campos de ambos transportes son muy directos:

- **Stdio (proceso local)**: el Language Server lanza directamente un ejecutable o script local y se comunica mediante entrada y salida estándar. `command` es obligatorio; `args` (array de cadenas) y `env` (objeto clave-valor con variables de entorno inyectadas al proceso) son opcionales.
- **Streamable HTTP (servicio remoto)**: sigue la especificación MCP 2025-03-26 y solo requiere `url` (por compatibilidad con configuraciones antiguas, también se reconoce la clave heredada `serverUrl`).

{% note warning %}
**Problema frecuente: no se admite el antiguo HTTP+SSE (especificación MCP 2024-11-05)**
Muchos servidores MCP de código abierto de primera generación exponen por defecto un endpoint `/sse`. Antigravity **no admite** el transporte heredado HTTP+SSE, por lo que apuntar `url` a `/sse` fallará directamente al conectar. Para servicios remotos debes indicar su endpoint Streamable HTTP (normalmente `/mcp`). Si el servicio upstream solo ofrece SSE antiguo y no se puede actualizar a corto plazo, la única alternativa es envolverlo con un puente Stdio como `mcp-remote` y configurarlo como Stdio dentro de `mcp_config.json`:
```json
{
  "mcpServers": {
    "legacy-sse-bridge": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://legacy.example.com/sse"]
    }
  }
}
```
{% endnote %}

### 2. Gestión de servidores con `agy mcp`: respeta el orden estricto de parámetros

Si prefieres no editar el JSON a mano, puedes utilizar los 5 subcomandos de `agy mcp`: `add`, `remove`, `list`, `enable` y `disable`.

Al ejecutar `agy mcp add --help` en local aparece una regla crítica que conviene tener siempre presente: **todos los flags (`-e`/`--env`, `-H`/`--header`, `-t`/`--type`) deben ir antes de `<name>`**. Si por costumbre escribes `-e` o `-H` después del nombre del servidor, el comando rechazará la ejecución de inmediato.

Otras dos reglas prácticas que ahorran tiempo:
- Cuando el argumento de destino comienza por `http://` o `https://`, el CLI deduce automáticamente el tipo `http`, por lo que normalmente no hace falta añadir `-t http`;
- Si el comando de arranque Stdio o alguno de sus argumentos empieza por `-`, inserta `--` entre `<name>` y el comando para evitar que el CLI los interprete como flags propios.

Veamos los tres patrones reales más usados:

```bash
# 1. Stdio local: iniciar el MCP del sistema de archivos con npx
agy mcp add fs npx -y @modelcontextprotocol/server-filesystem /work

# 2. Streamable HTTP remoto: -H debe ir antes de <name>; https se detecta automáticamente como tipo http
agy mcp add -H "Authorization: Bearer YOUR_TOKEN" api https://example.com/mcp

# 3. Stdio en contenedor con variables de entorno: -e primero y separar con -- si los argumentos contienen -i
agy mcp add -e GITHUB_TOKEN=ghp_xxx gh -- docker run -i ghcr.io/github/mcp
```

Tras registrarlos, puedes verificar su estado con `agy mcp list`. Si no necesitas temporalmente un servidor, basta con desactivarlo con `agy mcp disable <name>` sin tener que borrar y volver a pegar bloques de configuración. En la interfaz gráfica, también puedes consultar los servidores conectados y el catálogo de herramientas desde **Additional Options (...) > MCP Servers** en la esquina superior derecha.

---

## 2. Carga diferida (Lazy Loading): evita que los esquemas de herramientas agoten el contexto

Al hablar del presupuesto de contexto en el artículo #3 ya señalamos un problema real: cuantos más servidores MCP conectas, más rápido se dispara el tamaño del System Prompt.

Hagamos una medición real sobre los 4 MCP Server más comunes conectados en esta máquina, inspeccionando el tamaño de los archivos de esquema guardados en `<appDataDir>/mcp/`:

| MCP Server | Archivos en disco | Tamaño total del directorio de esquemas | Herramientas típicas |
| :--- | :--- | :--- | :--- |
| `chrome-devtools` | 38 archivos JSON | 38,281 B | `new_page`, `take_snapshot`, `list_network_requests`, `evaluate_script`, etc. |
| `context7` | 3 archivos (incluye `instructions.md`) | 10,047 B | `resolve-library-id`, `query-docs` |
| `memory` | 9 archivos JSON | 8,237 B | `create_entities`, `search_nodes`, `read_graph`, etc. |
| `jira-internal` | 2 archivos JSON | 8,209 B | `jira_get_issue`, `jira_search` |

Con solo 4 servidores habituales, las definiciones JSON de herramientas ya suman **64,774 bytes** (aproximadamente entre 16,000 y 20,000 tokens). Si cada sesión inyectara de inicio todos esos JSON Schema completos en el System Prompt (modo Eager), incluso para pedirle al agente que edite una línea de un script de shell pagarías casi 20,000 tokens en manuales de herramientas en el primer turno; y con una decena de servidores, las definiciones consumirían una gran porción de la ventana de contexto.

Antigravity resuelve esto por defecto mediante **carga diferida (Lazy Loading)**:

1. **En el primer turno solo expone el catálogo**: el System Prompt lista únicamente el nombre de cada MCP Server conectado y los nombres de sus herramientas —apenas unos cientos de tokens—, sin incluir los esquemas detallados de parámetros;
2. **Esquemas en disco leídos bajo demanda**: la definición JSON completa de cada herramienta (junto con el archivo opcional `instructions.md` de buenas prácticas) se almacena en caché en `<appDataDir>/mcp/<serverName>/<toolName>.json`;
3. **Lectura previa a la llamada y enrutamiento unificado**: solo cuando el modelo determina que necesita usar una herramienta MCP concreta en un paso, lee primero el archivo `<toolName>.json` correspondiente mediante `read_file` para obtener el formato exacto de entrada y luego la ejecuta a través de la herramienta integrada `call_mcp_tool` (o `list_resources` / `read_resource` en el caso de recursos MCP), enrutada hacia el Language Server.

En la práctica, combinar esto con un buen hábito de organización multiplica los resultados: **deja las herramientas base de uso frecuente en la configuración global y empaqueta los MCP ocasionales o específicos de proyecto dentro de plugins**. Los servidores definidos en un plugin reciben automáticamente el espacio de nombres `<plugin>_<server>` para evitar colisiones y, al desactivar el plugin con un clic, ni siquiera sus nombres aparecen en el prompt: mucho más limpio que apilar una docena de servidores en `~/.gemini/config/mcp_config.json`.

{% note info %}
**Distinción clave: carga diferida de esquemas ≠ carga diferida de procesos/contenedores**
El mecanismo integrado de Lazy Loading descrito aquí combate la **inflación de tokens en el contexto** (carga diferida de los JSON Schema de herramientas), pero los procesos locales o contenedores Docker configurados en `mcp_config.json` siguen iniciándose por defecto junto con la sesión. Si utilizas servidores pesados como Chrome DevTools o Jira en Docker y quieres arrancar el navegador o el contenedor únicamente cuando se ejecute una llamada `tools/call` real, consulta el artículo avanzado [Proxy MCP de carga diferida y grupos de pestañas por sesión en Chrome](/es/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/).
{% endnote %}

![Pruebas reales de comandos agy mcp y referencia rápida de recarga en caliente y resolución de problemas en MCP como plugin](/img/antigravity/08-mcp-cli-demo.webp)

---

## 3. MCP Apps (SEP-1865): añadir interfaces interactivas `ui://` a las herramientas MCP

Una herramienta MCP convencional solo puede devolver texto o JSON, que el modelo luego resume y pega en el chat. En escenarios donde necesitas «mirar rápido y hacer un par de clics» —como tableros Kanban, diffs visuales, filtros de registros (logs) o formularios de parámetros—, la interacción puramente conversacional resulta muy poco eficiente.

Antigravity implementa **MCP Apps (SEP-1865, `@modelcontextprotocol/ext-apps`)** junto con varias extensiones de host, permitiendo que un MCP Server no solo entregue datos, sino también su propia interfaz interactiva.

### 1. Mecánica general de ejecución

Una MCP App se compone de dos partes, servidor y frontend:

- **Servidor**: registra en el mismo MCP Server un recurso con el esquema `ui://` cuyo tipo MIME debe ser estrictamente `text/html;profile=mcp-app`;
- **Declaración de la herramienta**: apunta en `_meta.ui.resourceUri` a esa dirección `ui://` (se mantiene compatibilidad con el formato plano heredado `_meta["ui/resourceUri"]`, pero si la URI no empieza por `ui://`, el host descarta por completo los metadatos de UI);
- **Renderizado en el host**: cada vez que se ejecuta la herramienta (o el usuario la abre desde un punto de entrada), Antigravity **obtiene en tiempo real** ese documento HTML `ui://` (límite máximo de **10 MiB**, **nunca se guarda en la traza de la conversación**), lo monta en un `iframe` aislado con origen independiente y establece comunicación bidireccional JSON-RPC sobre `postMessage`.

El ciclo completo de interacción funciona así:

{% mermaid %}
sequenceDiagram
    autonumber
    participant M as Modelo / Entrada de usuario
    participant H as Host Antigravity (LS + UI)
    participant S as MCP Server
    participant F as iframe aislado (ui:// App)

    M->>H: Invoca herramienta con _meta.ui.resourceUri (o abre entrada con {})
    H->>S: tools/call (ejecuta la herramienta)
    H->>S: resources/read (obtiene HTML ui:// en vivo, <= 10 MiB, fuera de traza)
    S-->>H: Devuelve content + structuredContent y documento HTML
    H->>F: Renderiza iframe en origen independiente
    F->>H: app.connect() (ui/initialize + initialized)
    H-->>F: Devuelve hostCapabilities y hostContext (tema / variables CSS)
    H-->>F: Envía ontoolinput (argumentos) y ontoolresult (resultado <= 1 MiB)
    Note over F: El usuario edita el estado o consulta datos grandes en la UI
    F->>H: app.callServerTool() (concurrencia <= 4, llama a herramienta app-only)
    H->>S: Reenvía tools/call al mismo servidor
    S-->>F: Devuelve datos actualizados o confirmación de guardado
    F->>H: app.updateModelContext() / sendMessage()
    H-->>M: Adjunta cápsula de contexto al siguiente mensaje / continúa el flujo
{% endmermaid %}

### 2. Implementación en servidor y los tres puntos de entrada del host

Usando un estilo Python FastMCP como ejemplo, resulta muy claro ver juntas las opciones de vista embebida en el chat, panel lateral, página global completa y herramienta de callback exclusiva para el frontend:

```python
APP_URI = "ui://tasks/app.html"

# 1. Renderizar únicamente incrustado dentro del flujo de conversación
INLINE = {"ui": {"resourceUri": APP_URI}}

# 2. Montar simultáneamente en el menú "+" de la barra lateral y en la navegación global izquierda
PANE = {
    "ui": {"resourceUri": APP_URI},
    "com.google.antigravity/ui": {
        "entrypoints": [
            {"type": "aux_pane", "title": "Tasks"},
            {"type": "global", "title": "Tasks"},
        ]
    },
}

# 3. Permitir solo callbacks de la UI frontend; completamente oculto para el modelo
APP_ONLY = {"ui": {"visibility": ["app"]}}

mcp.tool(title="Create a task board", meta=INLINE)(create_board)
mcp.tool(name="open_tasks", title="Tasks", meta=PANE)(open_tasks)
mcp.tool(meta=APP_ONLY)(app_save_board)

mcp.resource(
    APP_URI,
    name="Tasks app",
    mime_type="text/html;profile=mcp-app",
    meta={"ui": {"prefersBorder": False}},
)(app_html)
```

Las diferencias entre los tres puntos de entrada son determinantes y dictan cómo debes proteger el código del frontend:

| Tipo de entrada | Configuración | Dimensiones y comportamiento | Puntos críticos |
| :--- | :--- | :--- | :--- |
| **Embebido en chat (`inline`)** | Solo `_meta.ui.resourceUri` | Activa auto-resize por defecto; inicia en `150px` y crece con el contenido hasta `800px` | Ideal para tarjetas de resultado puntual, no para paneles de trabajo complejos de varias columnas |
| **Panel auxiliar lateral (`aux_pane`)** | `aux_pane` en `com.google.antigravity/ui.entrypoints` | Se abre desde el menú `+` lateral y ocupa todo el contenedor; si el modelo vuelve a invocar la herramienta en el chat, **actualiza directamente el panel ya abierto** | Excelente para interfaces dirigidas por el agente; el entrypoint debe asociarse a una herramienta con `resourceUri` o se descartará |
| **Página global izquierda (`global`)** | `global` en `com.google.antigravity/ui.entrypoints` | Abre una página independiente a pantalla completa desde la barra lateral izquierda | **No tiene contexto de sesión activa**: el host no ofrece `message` ni `updateModelContext`, así que debes ocultar los botones correspondientes según las capacidades |

{% note info %}
**Regla implícita al abrir desde un entrypoint**: cuando el usuario abre una MCP App directamente desde el menú `+` o desde la barra lateral izquierda, el host invoca la herramienta asociada pasando un **objeto vacío `{}`**. Por lo tanto, en toda herramienta que declare `entrypoints`, **todos los parámetros deben ser opcionales** y la función debe devolver una vista por defecto utilizable al recibir `{}`, en lugar de lanzar un error de validación por campos faltantes.
{% endnote %}

### 3. Permisos de `visibility`, límite de 1 MiB en la traza y división de la respuesta

Al diseñar herramientas para una MCP App conviene definir tres fronteras de datos desde el principio:

1. **Visibilidad de herramientas (`visibility`)**: acepta `["model"]`, `["app"]` o ambos (si se omite o queda vacío, permite ambos por defecto). Marca las operaciones puramente de interfaz —como guardar estado, paginar resultados o cargar detalles completos— con `["app"]` para no contaminar la lista de herramientas del modelo y evitar invocaciones accidentales. A la inversa, si una herramienta no incluye `"app"` en `visibility`, el host bloqueará directamente cualquier intento del frontend de invocarla.
2. **Respuesta dividida en dos partes**: devuelve simultáneamente `content` (un resumen textual conciso para el modelo) y `structuredContent` (los datos estructurados que renderiza el frontend). Ten muy presente el límite de exposición: **el modelo solo lee `content`, mientras que la App recibe el objeto `CallToolResult` completo**; nunca incluyas en el resultado secretos ni campos internos que no quieras que el modelo lea.
3. **Límite de 1 MiB por resultado en la traza**: Antigravity impone un tope de **1 MiB** para cada `CallToolResult` almacenado en la traza de conversación. Si lo superas, el frontend recibirá `ontoolinput` (los argumentos), pero no el cuerpo del resultado. Ante tablas grandes, registros (logs) extensos o metadatos pesados, haz que la herramienta principal devuelva solo un resumen ligero y un identificador de consulta, y deja que el frontend descargue el bloque completo de forma asíncrona tras arrancar invocando una herramienta con `visibility: ["app"]`.

### 4. SDK de frontend, capacidades del host y extensiones exclusivas de AGY

No escribas a mano el protocolo `window.postMessage` en el frontend: el SDK oficial `@modelcontextprotocol/ext-apps` (`App` para Vanilla JS, o `useApp` y `useHostStyles` desde `@modelcontextprotocol/ext-apps/react` para React) ya gestiona el handshake, la negociación de versión, el `ping`, el ajuste automático de altura y la validación de mensajes.

Dado que la política CSP por defecto bloquea todos los scripts y hojas de estilo externos, el frontend debe empaquetarse en un **único archivo HTML autocontenido** (se recomienda Vite + `vite-plugin-singlefile`, o incrustar el bundle en el HTML mediante `esbuild --bundle`). En el código de inicialización hay una regla de oro: **registra todos los callbacks antes de llamar a `connect()`**:

```ts
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'Tasks', version: '1.0.0' }, {});

// Debe registrarse antes de connect(); de lo contrario se perderán los argumentos y resultados enviados justo tras el handshake
app.ontoolinput = ({ arguments: args }) => renderLoading(args);
app.ontoolresult = (result) => render(result.structuredContent);
app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

await app.connect();
const ctx = app.getHostContext();
if (ctx?.theme) applyDocumentTheme(ctx.theme);
if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
```

En cuanto a los colores, el host inyecta variables CSS estándar a través de `hostContext.styles.variables` (`--color-background-*`, `--color-text-*`, `--color-border-*`, `--color-ring-*`, `--font-sans`). Al escribir CSS, **añade siempre valores fallback en `var(...)`** (ya que los tokens ausentes no se envían) y vuelve a ejecutar `applyHostStyleVariables` dentro de `onhostcontextchanged`; de lo contrario, la interfaz se descuadrará en cuanto el usuario alterne entre modo claro y oscuro.

Una vez completado el handshake, consulta `app.getHostCapabilities()` antes de decidir qué botones interactivos mostrar. Estas son las capacidades expuestas por el host:

| Método del SDK / extensión | Capacidad requerida | Comportamiento real y límites en Antigravity |
| :--- | :--- | :--- |
| `app.callServerTool()` | `serverTools` | Solo puede invocar herramientas habilitadas del mismo servidor que incluyan visibilidad `"app"`; **máximo 4 solicitudes concurrentes en vuelo por App**, abortadas automáticamente al cerrar o recargar la vista |
| `app.sendMessage()` | `message` | Solo admite texto; se envía por defecto a la sesión actual; con `_meta: {"com.google.antigravity/message": {"target": "new"}}` abre una nueva sesión en segundo plano dentro del mismo proyecto y devuelve su `conversationId` |
| `app.updateModelContext()` | `updateModelContext` | Sustituye el contexto pendiente usando `text` / `resource_link` (un `content` vacío lo limpia) y lo muestra como **cápsula de contexto** en el siguiente mensaje del usuario; debe dispararse solo tras una acción explícita del usuario |
| `app.openLink()` | `openLinks` | Solo permite URLs `http` / `https` y las abre en el navegador externo |
| `com.google.antigravity/toggle-aux-pane` | No anunciada (extensión AGY) | Se invoca mediante `app.request()` pasando `{"tabType": "fileView", "uri": "file:///..."}` para abrir una pestaña de archivo del workspace en el panel lateral; devuelve `{"isError": true}` si no hay panel lateral o la URI es inválida, y `-32601` en hosts que no sean AGY |

Al invocar `toggle-aux-pane`, como el SDK descarta las claves de capacidad desconocidas, basta con usar el método genérico `app.request()` y manejar la degradación ante `-32601`:

```ts
const result = await app.request(
  {
    method: 'com.google.antigravity/toggle-aux-pane',
    params: { tabType: 'fileView', uri: 'file:///path/to/file.ts' },
  },
  z.object({ isError: z.boolean().optional() }).passthrough(),
);
```

### 5. Aislamiento de seguridad, ausencia de evento Teardown y control de CSP

Quienes vienen de desarrollar extensiones de navegador o WebViews suelen tropezar con tres trampas de seguridad y ciclo de vida en MCP Apps:

1. **No cuentes con el almacenamiento local del navegador**: cada vista se ejecuta dentro de un `iframe` aislado con un origen recién asignado; `localStorage`, `IndexedDB` y las cookies no están disponibles o se borran al cerrar/recargar, y nunca se comparten entre vistas.
2. **AGY no envía `ui/resource-teardown`**: antes de cerrar, cambiar o recargar el `iframe`, **el frontend no recibe ningún aviso previo** y cualquier `tools/call` en vuelo se interrumpe de inmediato. Nunca difieras el guardado «hasta antes de cerrar»: cada cambio de estado del usuario debe persistirse al instante en el servidor mediante `app.callServerTool()` invocando una herramienta `app-only`.
3. **La CSP por defecto es `default-src 'none'`**: solo permite `<script>`/`<style>` en línea e imágenes, fuentes y medios `data:`/`blob:`. Cualquier `fetch` directo, WebSocket, `iframe` anidado o envío de formulario quedará bloqueado. Si realmente necesitas recursos externos, declara **orígenes puros** agrupados por categoría dentro de `_meta.ui.csp` del recurso `ui://` (admite comodines de subdominio `*.` y puertos; si mezclas rutas, comillas o palabras clave, la entrada completa se descarta en silencio):
   - `resourceDomains`: scripts, estilos, imágenes, fuentes y medios externos
   - `connectDomains`: `fetch`, XHR y WebSocket
   - `frameDomains`: iframes anidados
   - `baseUriDomains`: `<base href>`

   Aun así, siempre que puedas resolver una petición invocando a tu propio servidor mediante `app.callServerTool()`, **evita abrir `connectDomains`**: el servidor ya custodia las credenciales de autenticación y todas las operaciones quedan auditables dentro de la cadena de llamadas MCP.

---

## 4. Empaquetado como plugin, recarga en caliente por servidor y guía rápida de resolución de problemas

Empaquetar tu propio MCP Server o MCP App como plugin es la forma más cómoda tanto para depurar en local como para distribuirlo en equipo. Solo tienes que colocar el directorio en `~/.gemini/config/plugins/<name>/` y Antigravity lo descubrirá automáticamente, sin comandos adicionales de instalación ni registro:

```text
~/.gemini/config/plugins/tasks/
├── plugin.json       # Obligatorio: {"name": "tasks", "description": "..."}
├── mcp_config.json   # Configuración del servidor MCP incluido en este plugin
├── bin/tasks-server  # Binario ejecutable o script de arranque del servidor
└── assets/logo.svg   # Icono opcional
```

Dentro de `mcp_config.json`, utiliza los marcadores integrados `${PLUGIN_ROOT}` (que se expande al directorio del plugin) y `${PLUGIN_DATA}` (que se expande al directorio de datos persistentes exclusivo del plugin) para despedirte de las rutas absolutas fijas:

```json
{
  "mcpServers": {
    "tasks": {
      "command": "bash",
      "args": ["${PLUGIN_ROOT}/bin/tasks-server", "--data_dir=${PLUGIN_DATA}"]
    }
  }
}
```

Presta atención a la regla de espacio de nombres: como el plugin de arriba se llama `tasks` y la clave del servidor dentro del JSON también es `tasks`, en tiempo de ejecución su nombre registrado real será `tasks_tasks` (`<plugin>_<server>`). Tendrás que usar ese nombre completo tanto para revisar los registros (logs) como para invocar llamadas RPC.

### 1. Iterar sin reiniciar todo el cliente: recarga en caliente por servidor y ciclo rápido en frontend

Los plugins recién copiados se detectan automáticamente, pero un proceso de servidor que ya estaba en ejecución seguirá cargando el código antiguo. Además de pulsar el reinicio manual en **MCP Servers** dentro de la interfaz, durante el desarrollo resulta mucho más ágil invocar desde la terminal de Antigravity el RPC `RefreshMcpServers` del Language Server local para reiniciar únicamente ese servidor:

```bash
curl -sf -H "Content-Type: application/json" \
  -H "x-codeium-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" \
  -d '{"serverName": "tasks_tasks"}' \
  "http://${ANTIGRAVITY_LS_ADDRESS:-localhost:5387}/exa.language_server_pb.LanguageServerService/RefreshMcpServers"
```

En cuanto a la depuración del frontend, como el HTML `ui://` se solicita en vivo al servidor cada vez que se abre la vista, basta con hacer que el servidor lea de forma prioritaria una ruta de archivo HTML desde una variable de entorno (por ejemplo, `TASKS_APP_HTML`). Así, tras editar la página solo necesitas recompilar el archivo único, cerrar la vista y volver a abrirla para ver los cambios al instante, sin reiniciar el proceso MCP una y otra vez.

### 2. Guía rápida de resolución de problemas en MCP Apps

Esta tabla reúne los síntomas más habituales al desarrollar MCP Apps junto con su diagnóstico y solución directa:

| Síntoma | Causa raíz habitual | Qué verificar | Solución |
| :--- | :--- | :--- | :--- |
| Error inmediato al abrir; no se muestra la interfaz | Tipo MIME incorrecto, tamaño excedido o capacidad no declarada | Confirmar que el recurso devuelve `text/html;profile=mcp-app`, texto no vacío, tamaño menor a `10 MiB` y que el servidor declara la capacidad `resources` | Corregir el MIME y la declaración de capacidades; reducir el peso de los activos embebidos |
| Pantalla completamente en blanco | `app.connect()` no se ejecutó o lanzó excepción, o la CSP bloqueó un script | Revisar en la consola si hay bloqueos de CSP o referencias a JS/CSS externos sin empaquetar | Generar un HTML único con `vite-plugin-singlefile` o añadir el origen puro en `resourceDomains` |
| Se muestran los argumentos, pero no los datos renderizados | La respuesta superó el límite de `1 MiB` o el callback se registró después de `connect()` | Comprobar el tamaño de `CallToolResult` y el orden de registro de `ontoolresult` | Registrar todos los callbacks `on*` antes de `await app.connect()` y mover cargas grandes a una herramienta `["app"]` asíncrona |
| `tools/call` desde el frontend falla o los botones no responden | Falta permiso `"app"`, llamada entre servidores distintos, más de 4 solicitudes concurrentes o vista en página `global` | Revisar `visibility`, confirmar que es el mismo servidor, verificar la concurrencia en vuelo y `app.getHostCapabilities()` | Añadir `"app"` en `visibility`, limitar la concurrencia a ≤ 4 y ocultar botones de `message`/`updateModelContext` en vistas `global` |
| Colores rotos al alternar entre modo claro y oscuro | Las variables de tema solo se aplicaron en el montaje inicial sin escuchar cambios | Verificar la suscripción a `onhostcontextchanged` y los valores fallback en las variables CSS | Volver a ejecutar `applyHostStyleVariables` dentro de `onhostcontextchanged` (`useHostStyles` en React) |

En el próximo artículo veremos cómo empaquetar MCP Server, Rules, Skills y Hooks en un paquete estándar de plugin de equipo con `plugin.json`, junto con Marketplaces multirrepositorio y la herencia de configuración.

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Anterior: [Hooks: interceptación del ciclo de vida y reescritura de parámetros con `hooks.json`](/es/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)
- Siguiente: [Plugins y colaboración en equipo: `plugin.json`, Marketplace y herencia de configuración](/es/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/)
