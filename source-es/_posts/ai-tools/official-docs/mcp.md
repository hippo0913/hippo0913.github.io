---
title: "Lectura a fondo de la documentación oficial: Conectar Claude Code con herramientas mediante MCP"
date: 2026-03-18 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP e Integración de Herramientas
categories: [Herramientas de IA]
series: claude-code
series_index: 12
description: "MCP (Model Context Protocol) es un protocolo estándar abierto que conecta Claude Code con herramientas externas. Este artículo analiza a fondo la documentación oficial: los tres modos de transporte, ámbitos de configuración, autenticación dinámica, búsqueda de herramientas y control empresarial."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/es/mcp
---

> 💬 hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code. MCP es la funcionalidad que más ganas tenía de explorar a fondo: hace que Claude Code pase de ser un «asistente de código» a un «mayordomo todoterreno».

---

## 1. Qué es esta funcionalidad

**MCP (Model Context Protocol)** es un protocolo estándar abierto para conectar aplicaciones de IA con herramientas externas. En pocas palabras, permite que Claude Code invoque directamente tus bases de datos, API, sistemas de monitoreo o herramientas de gestión de proyectos sin copiar y pegar: Claude se comunica con esos sistemas de forma directa a través del protocolo.

Imagina escenarios como estos:

- Pedirle a Claude que lea incidencias de Jira, escriba el código y cree automáticamente un Pull Request en GitHub.
- Pedirle a Claude que consulte los registros (logs) de errores en Sentry y analice incidentes de producción.
- Conectar Claude a PostgreSQL para consultar datos en lenguaje natural y generar informes.
- Hacer que Claude responda a mensajes de Telegram, chats de Discord o eventos de webhook: no solo ejecuta tareas de forma proactiva, también puede reaccionar de manera pasiva ante eventos externos.

<!-- more -->

---

## 2. Lectura a fondo de la documentación oficial

### 2.1 Instalación y gestión de servidores MCP

Claude Code admite tres modos de transporte para conectarse a servidores MCP:

```bash
# Modo HTTP (recomendado para servicios en la nube, soporte más amplio)
claude mcp add --transport http notion https://mcp.notion.com/mcp

# Con autenticación Bearer Token
claude mcp add --transport http secure-api https://api.example.com/mcp \
  --header "Authorization: Bearer your-token"

# Modo Stdio (proceso local, acceso directo a recursos del sistema)
claude mcp add --transport stdio --env AIRTABLE_API_KEY=YOUR_KEY airtable \
  -- npx -y airtable-mcp-server
```

**Comparativa de los tres modos de transporte:**

| Modo de transporte | Escenarios recomendados | Ventajas | Desventajas |
|---|---|---|---|
| HTTP | Servicios en la nube y API en línea (Notion, Stripe) | El más ampliamente soportado, configuración sencilla | Requiere conexión de red |
| SSE | Escenarios que requieren envío proactivo (push) desde el servidor | El servidor puede enviar datos en tiempo real | Uso menos extendido |
| Stdio | Herramientas locales y bases de datos | Acceso directo a recursos del sistema, sin depender de la red | Requiere instalar dependencias localmente |

**Comandos de gestión diaria:**

```bash
claude mcp list              # Listar todos los servidores configurados
claude mcp get github        # Ver detalles de un servidor específico
claude mcp remove github     # Eliminar un servidor
claude mcp add-json <nombre> '<config-JSON>'        # Importar desde configuración JSON
claude mcp add-from-claude-desktop             # Importar en un paso desde Claude Desktop
```

Dentro de una sesión de Claude Code, puedes usar `/mcp` para comprobar el estado de conexión de todos los servidores.

Algunas características destacables:

- **Actualización dinámica de herramientas**: cuando el servidor añade nuevas herramientas, estas se actualizan automáticamente mediante notificaciones `list_changed` sin necesidad de desconectar y reconectar.
- **Notificaciones por canales (Channel Push)**: si el servidor declara la capacidad `claude/channel` y se inicia Claude con la bandera `--channels`, Claude puede reaccionar de forma pasiva a eventos externos (resultados de CI, alertas de monitoreo, etc.).
- **Sincronización automática con Claude.ai**: tras iniciar sesión con tu cuenta de Claude.ai, los servidores MCP que hayas añadido en Claude.ai estarán disponibles automáticamente; puedes desactivarlo con `ENABLE_CLAUDEAI_MCP_SERVERS=false`.

Los **servidores MCP en plugins** son una capacidad oficial reciente: un plugin puede incluir sus propios servidores MCP, que se inician automáticamente al habilitar el plugin sin configuración manual. El archivo `.mcp.json` en la raíz del plugin utiliza dos variables de entorno especiales: `${CLAUDE_PLUGIN_ROOT}` (ruta de instalación del plugin) y `${CLAUDE_PLUGIN_DATA}` (directorio de datos persistentes del plugin):

```json
{
  "mcpServers": {
    "database-tools": {
      "command": "${CLAUDE_PLUGIN_ROOT}/servers/db-server",
      "args": ["--config", "${CLAUDE_PLUGIN_ROOT}/config.json"],
      "env": { "DB_URL": "${DB_URL}" }
    }
  }
}
```

### 2.2 Ámbitos de configuración y variables de entorno

Los servidores MCP pueden configurarse en tres ámbitos (scopes) distintos:

| Ámbito | Ubicación de almacenamiento | Visibilidad | Escenario de uso |
|---|---|---|---|
| Local (predeterminado) | `~/.claude.json` (bajo la ruta del proyecto) | Solo tú, solo el proyecto actual | Pruebas personales y credenciales sensibles |
| Project | `.mcp.json` en la raíz del proyecto | Todos los miembros del equipo | Herramientas compartidas por el equipo |
| User | `~/.claude.json` | Todos los proyectos en esta máquina | Herramientas personales de uso transversal |

```bash
# Añadir servidores con distintos ámbitos (scopes)
claude mcp add --transport http stripe https://mcp.stripe.com              # Local por defecto
claude mcp add --transport http github --scope project https://api.githubcopilot.com/mcp/
claude mcp add --transport http hubspot --scope user https://mcp.hubspot.com/anthropic
```

La primera vez que se utiliza un servidor con ámbito `Project`, Claude muestra un aviso de confirmación para evitar que repositorios maliciosos inyecten servidores MCP de forma silenciosa. Puedes restablecer las decisiones guardadas con `claude mcp reset-project-choices`.

La **expansión de variables de entorno** permite subir `.mcp.json` a Git de forma segura: la configuración se comparte, mientras que cada persona gestiona sus propias credenciales:

```json
{
  "mcpServers": {
    "api-server": {
      "type": "http",
      "url": "${API_BASE_URL:-https://api.example.com}/mcp",
      "headers": {
        "Authorization": "Bearer ${API_KEY}"
      }
    }
  }
}
```

`${VAR}` referencia directamente una variable de entorno, y `${VAR:-default}` usa un valor predeterminado si la variable no está definida. Esta expansión es compatible con cinco campos: `command`, `args`, `env`, `url` y `headers`.

Además, existen varios mecanismos prácticos de referencia e interacción:

- **Referencias a recursos MCP**: mediante `@server-name:resource-path` puedes referenciar recursos expuestos por un servidor MCP igual que archivos locales.
- **Prompts MCP como comandos**: los prompts que expone un servidor pueden invocarse directamente como comandos slash dentro de Claude Code.
- **Elicitation (solicitud interactiva)**: durante la ejecución, el servidor puede solicitar entrada al usuario a mitad del proceso —en modo formulario o en modo URL—, haciendo posibles flujos de trabajo interactivos.

### 2.3 Autenticación y funciones avanzadas

Muchos servidores MCP en la nube requieren autenticación, y Claude Code incluye soporte integrado para OAuth 2.0. Tres escenarios frecuentes:

```bash
# Puerto de callback fijo (coincide con el URI de redirección prerregistrado)
claude mcp add --transport http --callback-port 8080 my-server https://mcp.example.com/mcp

# Client ID preconfigurado (cuando el servidor no soporta registro dinámico de clientes)
claude mcp add --transport http --client-id <YOUR_CLIENT_ID> --callback-port 8080 \
  my-server https://mcp.example.com/mcp
```

Si el endpoint estándar de metadatos OAuth devuelve errores, puedes sobrescribir el endpoint de descubrimiento en `.mcp.json` (requiere v2.1.64+ y la URL debe usar `https://`):

```json
{
  "mcpServers": {
    "my-server": {
      "type": "http",
      "url": "https://mcp.example.com/mcp",
      "oauth": {
        "authServerMetadataUrl": "https://auth.example.com/.well-known/openid-configuration"
      }
    }
  }
}
```

La **autenticación dinámica con `headersHelper`** resuelve escenarios que no usan OAuth (Kerberos, tokens de corta duración, SSO interno, etc.), ejecutando un script en cada conexión para generar los encabezados HTTP:

```json
{
  "mcpServers": {
    "internal-api": {
      "type": "http",
      "url": "https://mcp.internal.example.com",
      "headersHelper": "/opt/bin/get-mcp-auth-headers.sh"
    }
  }
}
```

También admite comandos en línea: `"headersHelper": "echo '{\"Authorization\": \"Bearer '\"$(get-token)\"'\"}'"`.

**Requisitos de `headersHelper`:**

| Requisito | Descripción |
|---|---|
| Formato de salida | Debe imprimir un objeto JSON de pares clave-valor de tipo cadena |
| Entorno de ejecución | Se ejecuta en el shell con un tiempo límite (timeout) de 10 segundos |
| Prioridad | Los encabezados dinámicos sobrescriben los `headers` estáticos con el mismo nombre |
| Momento de ejecución | Se ejecuta en cada conexión (inicio de sesión y reconexión) |

Ten en cuenta que no cuenta con mecanismo de caché integrado: el propio script debe gestionar la reutilización del token.

La salida de MCP tiene por defecto un límite de 25 000 tokens y emite una advertencia al superar los 10 000. Puedes ajustar este umbral mediante la variable de entorno `MAX_MCP_OUTPUT_TOKENS`. Por otro lado, el comando `claude mcp serve` permite exponer el propio Claude Code como un servidor MCP para que otras aplicaciones lo invoquen.

### 2.4 Búsqueda de herramientas y control empresarial

La **búsqueda de herramientas (Tool Search)** resuelve el desbordamiento de la ventana de contexto cuando hay múltiples servidores MCP conectados. Cuando las descripciones de herramientas superan el 10 % de la ventana de contexto, se activa automáticamente la carga bajo demanda: solo se cargan en el contexto las herramientas que realmente se necesitan.

**Valores de configuración de `ENABLE_TOOL_SEARCH`:**

| Valor | Comportamiento |
|---|---|
| (sin definir) | Activado por defecto; se desactiva cuando `ANTHROPIC_BASE_URL` apunta a un host no oficial |
| `true` | Siempre activado |
| `auto` | Se activa cuando las herramientas superan el 10 % del contexto |
| `auto:5` | Se activa al alcanzar un umbral personalizado (5 %) |
| `false` | Desactivado; todas las herramientas se cargan por adelantado |

```bash
ENABLE_TOOL_SEARCH=auto:5 claude  # Umbral personalizado del 5%
ENABLE_TOOL_SEARCH=false claude   # Deshabilitar por completo
```

La búsqueda de herramientas requiere modelos Sonnet 4+ u Opus 4+; Haiku no la admite.

El **control empresarial** se centraliza mediante `managed-mcp.json`, desplegado en un directorio del sistema que los usuarios no pueden modificar:

| Sistema operativo | Ruta de despliegue |
|---|---|
| macOS | `/Library/Application Support/ClaudeCode/` |
| Linux/WSL | `/etc/claude-code/` |
| Windows | `C:\Program Files\ClaudeCode\` |

```json
{
  "mcpServers": {
    "github": { "type": "http", "url": "https://api.githubcopilot.com/mcp/" },
    "company-internal": {
      "type": "stdio",
      "command": "/usr/local/bin/company-mcp-server",
      "args": ["--config", "/etc/company/mcp-config.json"],
      "env": { "COMPANY_API_URL": "https://internal.company.com" }
    }
  }
}
```

Puede combinarse con **Allowlist/Denylist** para aplicar políticas de control granular:

```json
{
  "allowedMcpServers": [
    { "serverName": "github" },
    { "serverCommand": ["npx", "-y", "@modelcontextprotocol/server-filesystem"] },
    { "serverUrl": "https://mcp.company.com/*" }
  ],
  "deniedMcpServers": [
    { "serverName": "dangerous-server" },
    { "serverUrl": "https://*.untrusted.com/*" }
  ]
}
```

**Tipos de reglas de restricción:**

| Tipo de regla | Método de coincidencia | Servidores aplicables |
|---|---|---|
| `serverName` | Coincidencia por el nombre configurado del servidor | Todos los tipos |
| `serverCommand` | Coincidencia exacta de comando y argumentos (en el mismo orden) | Solo Stdio |
| `serverUrl` | Coincidencia de URL mediante comodines | Solo remotos (HTTP/SSE) |

Reglas clave: la coincidencia de comando es estricta —el orden y la cantidad de argumentos deben coincidir exactamente—; además, Denylist tiene la máxima prioridad, por lo que cualquier servidor presente en la Allowlist que coincida con la Denylist quedará bloqueado.

---

## 3. Experiencia práctica de hippo

> 💬 hippo: Estas son las lecciones que he recopilado al usar MCP en proyectos reales:

### Escenario 1: Proyectos en equipo con ámbito Project + variables de entorno

Para proyectos en equipo, el enfoque más recomendable es usar variables de entorno en `.mcp.json`, subir el archivo a Git de forma segura y dejar que cada integrante defina sus propias variables:

```bash
# Cada miembro lo configura en su .zshrc
export NOTION_API_KEY="secret_xxx"
export SENTRY_AUTH_TOKEN="xxx"
```

```json
{
  "mcpServers": {
    "notion": {
      "type": "http",
      "url": "https://mcp.notion.com/mcp",
      "headers": { "Authorization": "Bearer ${NOTION_API_KEY}" }
    }
  }
}
```

Cuando un nuevo miembro clona el repositorio, solo tiene que configurar sus variables de entorno y todo funciona de inmediato, sin necesidad de configuración adicional.

### Escenario 2: Conectar PostgreSQL para consultas en lenguaje natural

```bash
claude mcp add --transport stdio db -- npx -y @bytebase/dbhub \
  --dsn "postgresql://readonly:password@localhost:5432/analytics"
```

Una vez añadido, puedes consultar datos en lenguaje natural: `"¿Cuál es el ingreso total de este mes?"` o `"Encuentra los clientes que no han comprado en los últimos 90 días"`. Es muy recomendable usar una cuenta de solo lectura para evitar que Claude modifique datos accidentalmente.

### Escenario 3: `headersHelper` combinado con SSO interno

Un servidor MCP corporativo usa autenticación SSO cuyos tokens caducan cada hora. Con `headersHelper`, escribí un script que obtiene automáticamente tokens de corta duración en cada conexión; el límite de 10 segundos es más que suficiente. Eso sí, el script debe encargarse de cachear el token; de lo contrario, repetir todo el flujo de SSO en cada ocasión resulta muy lento.

### Escenario 4: Búsqueda de herramientas para evitar el desbordamiento de contexto

En un proyecto con 8 servidores MCP configurados, las descripciones de herramientas saturaban la ventana de contexto. Al establecer `ENABLE_TOOL_SEARCH=auto:5` para bajar el umbral al 5 %, la carga bajo demanda redujo drásticamente el consumo de contexto. Recuerda, eso sí, que el modelo Haiku no admite esta función: necesitas Sonnet 4+.

---

## 4. Preguntas frecuentes

**P: ¿Cómo elegir entre HTTP, SSE y Stdio?**

R: Para servicios en la nube (Notion, GitHub, Sentry), elige HTTP; si necesitas envío de datos en tiempo real desde el servidor, elige SSE; para herramientas locales (bases de datos, sistema de archivos), elige Stdio. Si tienes dudas, elige HTTP: es el modo con soporte más amplio.

**P: ¿Cómo diagnosticar un fallo de conexión con un servidor MCP?**

R: Sigue tres pasos: primero prueba si el endpoint es accesible con `curl -I <URL>`, después revisa los detalles de configuración con `claude mcp get <nombre>` y, por último, inspecciona los registros (logs) en `~/.claude/logs/`.

**P: ¿Cómo usar el propio Claude Code como servidor MCP?**

R: Ejecuta `claude mcp serve` y, en la configuración del cliente que lo invoca, añade un servidor de tipo `stdio` que apunte al comando `claude mcp serve`.

---

## 5. Resumen

MCP es la «ranura de expansión de superpoderes» de Claude Code, que lo conecta con herramientas externas mediante un protocolo estándar. Puntos clave: entre los tres modos de transporte, HTTP suele ser la apuesta más segura; en proyectos de equipo, combina el ámbito `Project` con variables de entorno; y para control empresarial, apóyate en `managed-mcp.json` junto con Allowlist y Denylist.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Subagents](/es/2026/03/19/ai-tools/official-docs/sub-agents/)
- Siguiente: [Lectura a fondo de la documentación oficial: Configuración de Claude Code](/es/2026/03/17/ai-tools/official-docs/settings/)

---

*Artículo basado en la lectura a fondo de [Conectar Claude Code con herramientas mediante MCP](https://code.claude.com/docs/es/mcp)*

*Última actualización: 2026-03-31*
