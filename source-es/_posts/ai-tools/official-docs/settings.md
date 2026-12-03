---
title: "Lectura a fondo de la documentación oficial: Configuración de Claude Code"
date: 2026-03-17 23:00:00
updated: 2026-04-09 01:15:00
tags:
  - Claude Code
  - Skills y Plugins
categories: [Herramientas de IA]
series: claude-code
series_index: 13
description: "El sistema de configuración de Claude Code equilibra el control empresarial, la colaboración en equipo y la personalización individual mediante cinco niveles de prioridad. Este artículo analiza a fondo mecanismos clave como los ámbitos de configuración, las reglas de permisos, el aislamiento con sandbox y el sistema de plugins."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/zh-CN/settings
---

> 💬 hippo: Este artículo forma parte de la serie de lectura a fondo de la documentación oficial de Claude Code.

---

## 1. Qué es esta funcionalidad

El sistema de configuración de Claude Code es un mecanismo por capas que controla todo su comportamiento, desde el tema de la interfaz hasta el sandbox de permisos. Su núcleo es el concepto de «ámbito» (scope): la configuración empresarial tiene la prioridad más alta, seguida en orden descendente por los argumentos de línea de comandos, la configuración local, la configuración de proyecto y la configuración de usuario. Un ámbito más específico siempre sobrescribe a uno más general: esto garantiza que las políticas de seguridad empresariales no puedan eludirse con ajustes personales, al tiempo que permite a equipos y desarrolladores personalizar su entorno según sus necesidades.

Este sistema involucra dos archivos de configuración distintos: `settings.json` gestiona el comportamiento en tiempo de ejecución (permisos, sandbox, Hooks, etc.), mientras que `~/.claude.json` es un archivo independiente de preferencias globales que almacena ajustes personales como el modo del editor o la conexión con el IDE. Comprender claramente la división de responsabilidades entre ambos archivos es el primer paso para dominar la configuración de Claude Code.

<!-- more -->

---

## 2. Lectura a fondo del tutorial oficial

### 2.1 Ámbitos de configuración y ubicación de archivos

Claude Code utiliza cuatro ámbitos para determinar el alcance de aplicación y la estrategia de uso compartido de cada ajuste:

| Ámbito | Ubicación | Alcance de impacto | ¿Compartido con el equipo? |
|--------|------|----------|--------------|
| **Managed** | Gestionado por servidor, MDM/registro o `managed-settings.json` a nivel de sistema | Todos los usuarios de la máquina | Sí (desplegado por TI) |
| **User** | Directorio `~/.claude/` | Tú, en todos los proyectos | No |
| **Project** | `.claude/` dentro del repositorio | Todos los colaboradores de este repositorio | Sí (confirmado en git) |
| **Local** | `.claude/settings.local.json` | Tú, solo en este repositorio | No (ignorado automáticamente en `.gitignore`) |

**Prioridad de mayor a menor:** Managed > argumentos de línea de comandos > Local > Project > User. Los ajustes Managed no pueden sobrescribirse por ningún otro nivel.

> 💡 Consejo: Cuando se crea `.claude/settings.local.json`, se añade automáticamente a `.gitignore`, por lo que resulta ideal para configuraciones experimentales personales.

**Escenarios típicos de cada ámbito:**

- **Managed**: Políticas de seguridad empresariales, requisitos de cumplimiento y configuraciones desplegadas de forma centralizada por TI.
- **User**: Preferencias personales (tema, ajustes del editor), herramientas y plugins de uso general entre proyectos.
- **Project**: Configuración compartida por el equipo (reglas de permisos, Hooks, servidores MCP) y herramientas estandarizadas del equipo.
- **Local**: Sobrescrituras personales para un proyecto concreto, configuraciones en pruebas y ajustes específicos de una máquina.

**Resumen de funcionalidades compatibles con cada ámbito:**

| Funcionalidad | Ubicación User | Ubicación Project | Ubicación Local |
|------|----------|-------------|------------|
| **Settings** | `~/.claude/settings.json` | `.claude/settings.json` | `.claude/settings.local.json` |
| **Subagents** | `~/.claude/agents/` | `.claude/agents/` | Ninguna |
| **Servidores MCP** | `~/.claude.json` | `.mcp.json` | `~/.claude.json` (por proyecto) |
| **Plugins** | `~/.claude/settings.json` | `.claude/settings.json` | `.claude/settings.local.json` |
| **CLAUDE.md** | `~/.claude/CLAUDE.md` | `CLAUDE.md` o `.claude/CLAUDE.md` | `CLAUDE.local.md` |

Conviene tener muy presente que `settings.json` y `~/.claude.json` son dos archivos independientes. El primero controla el comportamiento en tiempo de ejecución (permisos, sandbox, Hooks, etc.), mientras que el segundo guarda preferencias globales:

| Clave de ~/.claude.json | Descripción |
|---|---|
| `autoConnectIde` | Conecta automáticamente con el IDE detectado |
| `autoInstallIdeExtension` | Instala automáticamente la extensión del IDE |
| `editorMode` | Preferencia de modo del editor |
| `showTurnDuration` | Muestra la duración de cada turno de conversación |
| `terminalProgressBarEnabled` | Barra de progreso en la terminal |
| `teammateMode` | Modo de visualización de miembros del equipo de agentes: `auto` (panel dividido en tmux/iTerm2 o in-process), `in-process`, `tmux` |

### 2.2 Opciones principales de settings.json

Ejemplo completo de un archivo `settings.json` a nivel de proyecto:

```json
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "permissions": {
    "allow": ["Bash(npm run lint)", "Bash(npm run test *)"],
    "deny": ["Bash(curl *)", "Read(./.env)", "Read(./.env.*)", "Read(./secrets/**)"]
  },
  "env": {
    "CLAUDE_CODE_ENABLE_TELEMETRY": "1"
  },
  "companyAnnouncements": ["Welcome to Acme Corp!"]
}
```

El campo `$schema` merece una mención especial: al incluirlo, editores como VS Code o Cursor sugieren automáticamente los campos disponibles, sus tipos y valores de ejemplo, lo que reduce drásticamente la probabilidad de cometer errores al escribir la configuración.

**Resumen de claves disponibles en settings.json:**

| Clave | Descripción | Ejemplo |
|---|---|---|
| `permissions` | Control de permisos, incluyendo allow/ask/deny | Ver sección 2.3 |
| `env` | Variables de entorno inyectadas en cada sesión | `{"FOO": "bar"}` |
| `sandbox` | Configuración del sandbox para aislar comandos Bash | Ver sección 2.3 |
| `attribution` | Información de atribución para commits de git y PR | `{"commit": "", "pr": ""}` |
| `hooks` | Comandos personalizados antes y después de la ejecución de herramientas | Ver documentación de Hooks |
| `model` | Sobrescribe el modelo utilizado por defecto | `"claude-sonnet-4-6"` |
| `availableModels` | Restringe la lista de modelos que el usuario puede seleccionar | `["sonnet", "haiku"]` |
| `modelOverrides` | Mapeo de ID de modelo a ID específicos del proveedor | `{"sonnet": "bedrock-id"}` |
| `effortLevel` | Nivel de esfuerzo persistente | `"low"` / `"medium"` / `"high"` |
| `language` | Idioma de respuesta preferido | `"japanese"` |
| `cleanupPeriodDays` | Días de retención de sesiones; por defecto 30 días, mínimo 1 día (`0` provoca error de validación) | `30` |
| `autoUpdatesChannel` | Canal de actualizaciones | `"stable"` o `"latest"` |
| `disableAllHooks` | Desactiva todos los Hooks | `false` |
| `companyAnnouncements` | Anuncios corporativos mostrados al iniciar | `["Welcome!"]` |
| `enabledPlugins` | Controla la activación/desactivación de plugins | Ver sección 2.4 |
| `worktree.symlinkDirectories` | Directorios enlazados simbólicamente en worktree | `["node_modules"]` |
| `worktree.sparsePaths` | Directorios extraídos mediante sparse-checkout | `["src/core"]` |
| `autoMode` | Reglas personalizadas del clasificador del modo automático | — |
| `fileSuggestion` | Comando personalizado para autocompletado de archivos con `@` | — |
| `statusLine` | Configuración personalizada de la línea de estado | — |
| `agent` | Ejecuta el hilo principal en nombre de un Subagent específico | `"code-reviewer"` |
| `apiKeyHelper` | Script de autenticación personalizado cuya salida se usa como API Key | `/bin/generate_temp_api_key.sh` |
| `autoMemoryDirectory` | Directorio personalizado para memoria automática (solo policy/local/user) | `"~/my-memory-dir"` |
| `alwaysThinkingEnabled` | Activa el pensamiento extendido por defecto | `true` |
| `channelsEnabled` | (Managed) Permite a usuarios Team/Enterprise usar channels | `true` |
| `defaultShell` | Shell por defecto: `"bash"` o `"powershell"` | `"powershell"` |
| `disableAutoMode` | Al establecerlo en `"disable"`, prohíbe el modo automático | `"disable"` |
| `disableDeepLinkRegistration` | Impide registrar el manejador de protocolo `claude-cli://` | `"disable"` |
| `disableSkillShellExecution` | Desactiva la ejecución de comandos de shell dentro de Skills | `true` |
| `enableAllProjectMcpServers` | Aprueba automáticamente todos los servidores MCP del proyecto | `true` |
| `fastModePerSessionOptIn` | Evita que el modo rápido persista entre sesiones | `true` |
| `feedbackSurveyRate` | Probabilidad de aparición de la encuesta de calidad (0-1) | `0.05` |
| `forceLoginMethod` | Restringe el método de inicio de sesión (`claudeai` o `console`) | `"claudeai"` |
| `forceRemoteSettingsRefresh` | (Managed) Fuerza la descarga de ajustes remotos al iniciar | `true` |
| `includeGitInstructions` | Incluye instrucciones de flujo de trabajo git en el prompt del sistema | `false` |
| `outputStyle` | Configura el estilo de salida | `"Explanatory"` |
| `plansDirectory` | Directorio personalizado para almacenar archivos de planes | `"./plans"` |
| `showThinkingSummaries` | Muestra resúmenes del pensamiento extendido | `true` |
| `voiceEnabled` | Activa el dictado por voz | `true` |

### 2.3 Reglas de permisos y configuración de Sandbox

Los permisos son la parte más central de `settings.json`. El formato de las reglas es `Tool` o `Tool(specifier)` y el orden de evaluación es **deny > ask > allow**, donde gana la primera regla que coincida.

```json
{
  "permissions": {
    "allow": ["Bash(git status *)", "Bash(git diff *)", "Bash(git log *)"],
    "ask": ["Bash(git push *)", "Bash(rm *)"],
    "deny": ["WebFetch", "Bash(curl *)", "Read(./.env)", "Read(./secrets/**)"],
    "additionalDirectories": ["../docs/"],
    "defaultMode": "acceptEdits"
  }
}
```

| Regla | Efecto |
|---|---|
| `Bash` | Coincide con todos los comandos Bash |
| `Bash(npm run *)` | Coincide con los comandos que empiezan por `npm run` |
| `Read(./.env)` | Coincide con la lectura del archivo `.env` |
| `WebFetch(domain:example.com)` | Coincide con las solicitudes dirigidas a example.com |

> ⚠️ Las reglas de permisos de Bash utilizan coincidencia por prefijo, no expresiones regulares. Las rutas de archivos (Read/Write) admiten patrones glob.

**Opciones adicionales relacionadas con permisos:**

| Clave | Descripción | Ejemplo |
|---|---|---|
| `disableBypassPermissionsMode` | Al establecerlo en `"disable"`, desactiva `--dangerously-skip-permissions`; recomendado para ajustes Managed | `"disable"` |
| `skipDangerousModePermissionPrompt` | Omite la confirmación al entrar en el modo bypass (esta clave se ignora en la configuración a nivel de proyecto) | `true` |

El sandbox aísla los comandos Bash del sistema de archivos y de la red, aportando una capa adicional de seguridad:

```json
{
  "sandbox": {
    "enabled": true,
    "autoAllowBashIfSandboxed": true,
    "excludedCommands": ["docker"],
    "filesystem": {
      "allowWrite": ["/tmp/build", "~/.kube"],
      "denyRead": ["~/.aws/credentials"]
    },
    "network": {
      "allowedDomains": ["github.com", "*.npmjs.org"],
      "allowUnixSockets": ["/var/run/docker.sock"],
      "allowLocalBinding": true
    }
  }
}
```

| Clave | Descripción | Valor por defecto |
|---|---|---|
| `enabled` | Activa el sandbox de Bash | `false` |
| `autoAllowBashIfSandboxed` | Aprueba automáticamente los comandos Bash ejecutados dentro del sandbox | `true` |
| `excludedCommands` | Comandos que se ejecutan fuera del sandbox | `[]` |
| `filesystem.allowWrite` | Rutas adicionales con permiso de escritura | `[]` |
| `filesystem.denyRead` | Rutas cuya lectura está prohibida | `[]` |
| `filesystem.denyWrite` | Rutas cuya escritura está prohibida (por ejemplo `["/etc"]`) | `[]` |
| `filesystem.allowRead` | Vuelve a permitir la lectura dentro de un área cubierta por denyRead (por ejemplo `["."]`) | `[]` |
| `filesystem.allowManagedReadPathsOnly` | (Managed) Utiliza únicamente el `allowRead` definido en Managed | `false` |
| `network.allowedDomains` | Dominios permitidos para tráfico saliente (admite comodines) | `[]` |
| `network.allowLocalBinding` | Permite enlazar puertos en localhost (solo macOS) | `false` |
| `network.allowAllUnixSockets` | Permite todas las conexiones mediante sockets Unix | `false` |
| `network.httpProxyPort` | Puerto personalizado de proxy HTTP (por ejemplo `8080`) | Sin definir |
| `network.socksProxyPort` | Puerto personalizado de proxy SOCKS5 (por ejemplo `8081`) | Sin definir |
| `network.allowManagedDomainsOnly` | (Managed) Utiliza únicamente los `allowedDomains` definidos en la configuración Managed | `false` |
| `failIfUnavailable` | Lanza un error inmediato si el sandbox no está disponible (en lugar de degradar a ejecución sin sandbox) | `false` |
| `allowUnsandboxedCommands` | Permite que los comandos recurran a ejecutarse fuera del sandbox (ponlo en `false` para desactivar por completo el escape del sandbox) | `true` |
| `enableWeakerNestedSandbox` | Utiliza un sandbox más débil dentro de Docker sin privilegios (⚠️ reduce la seguridad; actívalo explícitamente solo si es necesario) | `false` |
| `enableWeakerNetworkIsolation` | (macOS) Permite el acceso a los servicios TLS del sistema (⚠️ reduce la seguridad; actívalo explícitamente solo si es necesario) | `false` |

Existen tres prefijos de ruta: `/` para ruta absoluta, `~/` para el directorio personal, y `./` o ausencia de prefijo para el directorio raíz del proyecto. Las restricciones del sistema de archivos y las reglas de permisos se combinan y se aplican conjuntamente.

### 2.4 Configuración empresarial Managed y sistema de plugins

**La configuración Managed cuenta con tres mecanismos de entrega:**

| Mecanismo | Descripción |
|---|---|
| Gestión desde servidor | Distribuida directamente desde los servidores de Anthropic mediante la consola de administración de Claude.ai |
| Políticas MDM/SO | Archivo plist en macOS (Jamf/Kandji) o registro de Windows (`HKLM\SOFTWARE\Policies\ClaudeCode`, y a nivel de usuario `HKCU\SOFTWARE\Policies\ClaudeCode`) |
| Basado en archivos | `managed-settings.json` en el directorio del sistema, con soporte para fusión de fragmentos desde `managed-settings.d/` |

Durante la fusión de fragmentos, `managed-settings.json` actúa como base y todos los archivos `*.json` dentro de `managed-settings.d/` se superponen en orden alfabético: los valores escalares se sobrescriben, los arrays se concatenan sin duplicados y los objetos se fusionan en profundidad. Los archivos ocultos que empiezan por `.` se ignoran. Usa prefijos numéricos para controlar el orden, por ejemplo `10-telemetry.json` antes que `20-security.json`. Además de `managed-settings.json`, también se admite `managed-mcp.json` para la configuración gestionada de servidores MCP.

El **sistema de plugins** controla la activación y desactivación mediante `enabledPlugins` y registra mercados adicionales con `extraKnownMarketplaces`:

```json
{
  "enabledPlugins": {
    "formatter@acme-tools": true,
    "deployer@acme-tools": true,
    "analyzer@security-plugins": false
  },
  "extraKnownMarketplaces": {
    "acme-tools": {
      "source": "github",
      "repo": "acme-corp/claude-plugins"
    },
    "security-plugins": {
      "source": "git",
      "url": "https://git.example.com/security/plugins.git"
    }
  }
}
```

> ⚠️ Nota: El formato de `extraKnownMarketplaces` cambió de array a objeto. Cada clave es el nombre del mercado y su valor incluye el campo `source`. Los tipos de `source` admitidos son: `github` (con `repo`), `git` (con `url`), `directory` (desarrollo local), `hostPattern` (coincidencia por expresión regular) y `settings` (declaración en línea).

La configuración Managed también puede restringir a los usuarios a mercados específicos mediante `strictKnownMarketplaces` (admite siete tipos de source: `github`, `git`, `url`, `npm`, `file`, `directory` y `hostPattern`), combinándolo con `allowManagedHooksOnly`, `allowedHttpHookUrls` y `httpHookAllowedEnvVars` para definir los límites de seguridad de los Hooks.

### 2.5 Sugerencia de archivos y configuración de Subagents

**File Suggestion** (sugerencia de archivos) permite personalizar la lógica de autocompletado de rutas con `@`, lo cual es ideal en monorepos grandes que utilizan índices preconstruidos:

```json
{
  "fileSuggestion": {
    "type": "command",
    "command": "~/.claude/file-suggestion.sh"
  }
}
```

El script recibe un JSON por stdin (con el campo `query`) y devuelve por stdout las rutas de archivo separadas por saltos de línea (hasta 15 resultados).

La **configuración de Subagents** se almacena como archivos Markdown dentro del directorio `agents`, con soporte a nivel de usuario y de proyecto:

- Nivel de usuario: `~/.claude/agents/` — disponible en todos los proyectos
- Nivel de proyecto: `.claude/agents/` — específico del proyecto y compartible con el equipo

Los archivos de Subagent incluyen un front matter YAML para personalizar el prompt del sistema y los permisos de herramientas; para los detalles completos, consulta la documentación de Subagents.

### 2.6 Comandos interactivos de configuración y atribución

Para revisar y ajustar la configuración en el día a día, la documentación oficial recomienda actualmente dos enfoques:

- **Comandos interactivos**: dentro de la sesión, usa `/config` para abrir la interfaz interactiva de configuración, `/permissions` para gestionar reglas de permisos y `/status` para consultar todas las fuentes de configuración activas y posibles conflictos;
- **Edición directa de `settings.json`**: aprovechando el autocompletado con `$schema` mencionado antes, o sobrescribiendo temporalmente una sola sesión mediante `claude --settings ./custom.json`.

> 💡 **Nota sobre cambios de versión**: Las versiones anteriores incluían los subcomandos `claude config list/set/add`, pero en las versiones recientes de la CLI de Claude Code se han ido retirando/consolidando y ya no son el método recomendado. Si aún utilizas una versión anterior de la CLI, estos son los comandos equivalentes de referencia:
>
> ```bash
> # Referencia de la CLI anterior (en las versiones nuevas usa /config, /status o edita settings.json directamente)
> claude config list
> claude config set permissions.allow '["Bash(git *)"]'
> claude config set -g theme dark
> claude config add permissions.allow "Bash(npm *)"
> ```

La configuración de atribución (**Attribution**) controla la firma de Claude en commits de git y PR. Los commits utilizan por defecto el formato de git trailer (como `Co-Authored-By`), mientras que las descripciones de PR usan texto plano:

```json
{
  "attribution": {
    "commit": "Generated with AI\n\nCo-Authored-By: AI <noreply@anthropic.com>",
    "pr": ""
  }
}
```

| Clave | Descripción |
|---|---|
| `commit` | Atribución en commits de git (admite git trailers); una cadena vacía la oculta |
| `pr` | Atribución en descripciones de PR (texto plano); una cadena vacía la oculta |

> 💡 `includeCoAuthoredBy` está obsoleto; utiliza `attribution` en su lugar.

---

## 3. Experiencia práctica de hippo

> 💬 hippo: Aquí comparto los problemas reales con los que me topé al usarlo en el día a día:

### 3.1 El tropiezo con las capas de configuración

Cuando empecé a usarlo, puse toda la configuración dentro de `~/.claude/settings.json`. El resultado: al cambiar de máquina perdía mis ajustes y, al colaborar en equipo, las reglas de permisos no coincidían. Más tarde cambié de estrategia:

- **Nivel de proyecto** `.claude/settings.json`: reglas de permisos y configuración de Hooks compartidas por el equipo, confirmadas en Git.
- **Nivel de usuario** `~/.claude/settings.json`: preferencias personales como `cleanupPeriodDays` y `autoUpdatesChannel`.
- **Usar `ask` en lugar de `deny` para operaciones sensibles**: por ejemplo, en `git push` prefiero confirmar cada vez en lugar de bloquearlo por completo, porque en ciertos escenarios sí hace falta hacer push.

### 3.2 El valor real de $schema

Después de añadir `"$schema": "https://json.schemastore.org/claude-code-settings.json"`, el editor empezó a autocompletar todos los campos disponibles. Aunque a primera vista parece un detalle menor, en la práctica redujo los errores de escritura de configuración de «muy frecuentes» a «casi nulos». Claude Code tiene más de 50 opciones de configuración y equivocarse al teclear un nombre a mano es facilísimo.

### 3.3 Mis recomendaciones

1. **Configura los permisos primero a nivel de proyecto**: todo el equipo debe operar bajo las mismas reglas para evitar el clásico «en mi máquina funciona, pero en CI falla».
2. **Apóyate en `/config` y `$schema` para reducir errores manuales**: tras editar `settings.json`, puedes verificar los cambios de inmediato dentro de la sesión sin depender de los antiguos subcomandos `claude config`.
3. **Usa `/status` para diagnosticar problemas de configuración**: si un permiso no surte efecto, `/status` muestra todas las fuentes activas y cualquier conflicto existente.

---

## 4. Preguntas frecuentes

**P: ¿Cuál es la diferencia entre settings.json y settings.local.json?**

R: `settings.json` se confirma en Git y se comparte con el equipo; `settings.local.json` queda ignorado por Git y sirve para configuraciones experimentales personales. Al combinarse, las claves con el mismo nombre en la configuración local sobrescriben a las de la configuración compartida.

**P: ¿Las reglas de permisos usan expresiones regulares?**

R: No. Las reglas de permisos de Bash usan coincidencia por prefijo: `Bash(git *)` coincide con todos los comandos que empiezan por `git`. En cambio, las rutas de archivo (Read/Write) admiten patrones glob, como `Read(./secrets/**)`.

**P: ¿Cómo puedo ver la configuración completa vigente en este momento?**

R: Ejecuta `/status` dentro de Claude Code para inspeccionar todas las fuentes de configuración activas, el archivo del que procede cada una y si existen conflictos o errores.

**P: ¿Cómo desactivo la firma de Claude en los commits de git?**

R: Basta con establecer `attribution.commit` como una cadena vacía:

```json
{
  "attribution": {
    "commit": "",
    "pr": ""
  }
}
```

---

## 5. Resumen

El sistema de configuración de Claude Code logra el equilibrio entre control empresarial, colaboración en equipo y personalización individual a través de cinco niveles de prioridad. Quédate con tres puntos clave:

1. **Prioridad de ámbitos**: Managed > línea de comandos > Local > Project > User; lo más específico siempre prevalece.
2. **Aprovecha `$schema`**: una sola línea te da autocompletado en el editor con un retorno enorme.
3. **Orden de evaluación de permisos**: `deny` antes que `ask`, y `ask` antes que `allow`; gana la primera regla que coincida.

---

## Navegación de la serie

- Índice: [Guía Completa de Claude Code · Índice de la Serie](/es/2026/03/12/ai-tools/claude-code-series-index/)
- Anterior: [Lectura a fondo de la documentación oficial: Conectar Claude Code con herramientas mediante MCP](/es/2026/03/18/ai-tools/official-docs/mcp/)
- Siguiente: [Lectura a fondo de la documentación oficial: Inicio rápido de Desktop](/es/2026/03/15/ai-tools/official-docs/desktop-quickstart/)

---

*Artículo basado en la lectura a fondo de [Configuración de Claude Code - Documentación oficial de Claude Code](https://code.claude.com/docs/zh-CN/settings)*

*Última actualización: 2026-04-09*
