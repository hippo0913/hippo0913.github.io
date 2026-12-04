---
title: "Plugins y colaboración en equipo: plugin.json, Marketplace y herencia de configuración"
date: 2026-11-28 19:00:00
updated: 2026-11-28 19:00:00
tags:
  - Antigravity
  - Gemini
  - Skills y Plugins
categories:
  - Guía Práctica de Antigravity
series: antigravity
series_index: 9
description: "Análisis de la especificación de empaquetado de Plugins de Google Antigravity (campos y restricciones de plugin.json), validación CLI con agy plugin e importación entre ecosistemas, herencia y filtrado con skills.json/plugins.json, y el mejor patrón para compartirlos en repositorios de equipo."
cover: /img/antigravity/09-plugins-sharing-cover.webp
---

En los cuatro artículos anteriores desglosamos por separado Rules, Skills, Hooks y MCP. Cuando trabajas en solitario, colocar las reglas en `AGENTS.md`, los procedimientos en `skills/` y las herramientas externas en `mcp_config.json` resulta muy cómodo: cada archivo se gestiona por su cuenta.

Sin embargo, en cuanto empiezas a mantener una capacidad algo más compleja —o quieres compartir esa configuración con el resto de tu equipo—, los problemas de mantener los archivos dispersos aparecen enseguida:

- Una misma capacidad de negocio depende al mismo tiempo de **un MCP Server + el Skill que lo dirige + una Rule para evitar errores comunes + un Hook de interceptación de seguridad + un Subagent dedicado**, repartidos en cuatro o cinco directorios;
- El día que quieres desactivarla temporalmente, te ves obligado a editar `mcp_config.json`, mover el Skill, comentar la Rule y eliminar el Hook uno por uno;
- Cuando entra una persona nueva al equipo y quiere reutilizarla, tienes que enviarle un documento de instalación con pasos del tipo «copia estos archivos en las siguientes 5 rutas», y dos semanas después repetir el proceso entero al actualizar.

La solución que ofrece Antigravity es **Plugin**: empaquetar los componentes relacionados en una unidad independiente con espacio de nombres propio, consolidando la instalación, habilitación, desactivación y desinstalación en un **único interruptor**. Y cuando el equipo solo necesita compartir directorios ya existentes dentro de un monorepo sin que cada integrante tenga que instalar nada manualmente, también se puede combinar con `.agents/skills.json` y `.agents/plugins.json` para aplicar herencia y filtrado.

<!-- more -->

![Especificación de empaquetado de directorios de Antigravity Plugin y flujo de herencia compartida en equipo](/img/antigravity/09-plugins-ecosystem-map.webp)

---

## 1. Cuándo empaquetar como Plugin y cómo trazar los límites

No toda personalización necesita convertirse en un Plugin. Si se trata únicamente de una norma de estilo del repositorio, basta con colocarla en `.agents/rules/`; si solo es un flujo independiente de commits o revisión de código, un único archivo `.agents/skills/<name>/SKILL.md` es más que suficiente.

Conviene dar el salto a Plugin cuando se cumple al menos una de las dos condiciones siguientes:

1. **Acoplamiento de múltiples componentes**: un servicio externo o flujo complejo requiere dos o más elementos entre MCP, Skill, Rule, Hook y Subagent, cuyos ciclos de vida deben permanecer vinculados entre sí;
2. **Distribución entre repositorios o entre miembros del equipo**: quieres que cualquier integrante pueda instalar todo con un solo comando `agy plugin install` o desde una tarjeta del Marketplace, y actualizar sin tener que alinear archivos sueltos a mano.

### Los tres límites de cohesión recomendados oficialmente

El error más grave al empaquetar es crear un «cajón de sastre corporativo» que meta Jira, bases de datos, normas de frontend y revisión de código dentro de un único plugin `team-all-in-one`. Si alguien solo necesita apagar el MCP de Jira pero se ve obligado a deshabilitar todo el paquete completo, el interruptor único pierde todo su sentido.

La documentación oficial recomienda dividir los plugins siguiendo uno de estos tres criterios, de modo que **cada plugin sirva a un único objetivo claro**:

| Dimensión de división | Ejemplos típicos | Componentes que suelen incluirse |
| :--- | :--- | :--- |
| Servicio externo / fuente de datos | GitHub, Jira, Strava, plataforma interna de alertas | MCP Server correspondiente + Skill que lo dirige + Rule sobre peculiaridades de la API |
| Tipo específico de archivo o artefacto | Edición de Protobuf, hojas de cálculo, análisis de registros (logs) | Scripts de análisis/validación + Skill + Rule de formato de archivo + Hook de interceptación |
| Rol frecuente / flujo fijo | Análisis de datos, guardia de despliegues, revisión de documentación | Skill de orquestación entre varias fuentes de datos + Subagent dedicado + Rule de verificación |

{% note warning %}
Si vas a migrar un MCP Server que antes tenías en `~/.gemini/config/mcp_config.json` hacia el `mcp_config.json` interno de un plugin, ten presente un detalle clave: **su ciclo de vida y su control quedarán vinculados por completo a ese plugin**. A partir de ese momento dejarás de gestionarlo por separado en tu `mcp_config.json` personal; en cuanto desactives el plugin, todas las herramientas de ese MCP Server dejarán de estar disponibles al unísono.
{% endnote %}

---

## 2. Estructura estándar de directorios y especificación del manifiesto `plugin.json`

Un plugin puede ubicarse en el espacio de trabajo bajo `.agents/plugins/<plugin_name>/`, o instalarse de forma global en `~/.gemini/config/plugins/<plugin_name>/`. Dentro de la carpeta solo hace falta crear los subdirectorios que realmente vayas a usar, sin necesidad de dejar carpetas vacías:

```text
plugins/<plugin_name>/
├── plugin.json               # Obligatorio: manifiesto del plugin (formato JSONC, admite comentarios y comas finales)
├── README.md                 # Opcional: documentación para humanos; el agente no la lee
├── mcp_config.json           # Opcional: configuración de servidores MCP que arrancan/se detienen con el plugin
├── hooks.json                # Opcional: debe estar en la raíz del plugin; los plugins nativos no leen hooks/hooks.json
├── assets/
│   └── logo.svg              # Opcional: icono del plugin referenciado con ruta relativa
├── rules/
│   └── AGENTS.md             # Opcional: Markdown puro sin frontmatter; activo mientras el plugin esté habilitado
├── skills/
│   └── <skill_name>/
│       └── SKILL.md          # Opcional: skills expuestos por el plugin
└── agents/
    └── <agent_name>.md       # Opcional: definiciones de subagentes incluidas en el plugin
```

Hay tres convenciones de directorio que pasan desapercibidas con mucha facilidad:

1. **`README.md` nunca entra en el contexto**: es documentación para lectura humana o portada del repositorio; el agente jamás lo cargará como regla;
2. **`rules/AGENTS.md` no lleva frontmatter**: las reglas incluidas en un plugin permanecen activas durante todo el tiempo que el plugin esté habilitado; la recomendación oficial es consolidarlas en un archivo `rules/AGENTS.md` (o `GEMINI.md`) en Markdown puro, en lugar de fragmentarlas en muchos archivos sueltos;
3. **`hooks.json` debe estar en la raíz del plugin**: el cargador en tiempo de ejecución solo lee `<plugin_dir>/hooks.json`. Únicamente cuando importas una extensión pura de Gemini CLI o Claude Code mediante `agy plugin import` (o `install`), el CLI mueve automáticamente `hooks/hooks.json` a la raíz; **los plugins nativos (directorios que contienen `plugin.json`) nunca realizan esta reubicación**.

### Detalle de los campos de nivel superior válidos en `plugin.json`

`plugin.json` se analiza como **JSONC**, por lo que admite comentarios `//`, `/* */` y comas finales. Este es un ejemplo estándar bastante completo:

```jsonc
{
  "name": "release-guard",
  "displayName": "Release Guard",
  "description": "Revisión de cambios previa al lanzamiento, verificación de estado de tickets y generación de scripts de rollback; ideal para equipos de backend y SRE.",
  "version": "1.2.0",
  "logo": "assets/logo.svg",
  "suggestedPrompts": [
    "Revisa cambios de base de datos y cambios incompatibles en interfaces de la rama actual respecto a main",
    "Verifica el estado de aprobación de pruebas de todos los tickets de Jira asociados a esta lista de lanzamiento",
    "Genera pasos de rollback en un comando y comandos de verificación para la versión actual de lanzamiento"
  ],
  "author": {
    "name": "Platform Team",
    "url": "https://internal.example.com/platform"
  },
  "homepage": "https://internal.example.com/docs/release-guard",
  "repository": {
    "type": "git",
    "url": "https://github.com/example-org/release-guard"
  },
  "disabled": false
}
```

Los 10 campos de nivel superior admitidos oficialmente y sus restricciones son los siguientes:

| Campo | Tipo | Restricciones clave y comportamiento en ejecución |
| :--- | :--- | :--- |
| `name` | `string` | En minúsculas y `kebab-case`; si se omite, toma por defecto el nombre del directorio. Es la **clave primaria única global**: si dos plugins colisionan en `name`, prevalece el primero descubierto y el segundo se **descarta silenciosamente**. Ojo: **no** equivale al nombre del directorio de instalación `dir` |
| `displayName` | `string` | Nombre legible que se muestra en títulos de la interfaz, tarjetas y menús de comandos slash |
| `description` | `string` | Explicación en 1 o 2 frases del propósito y público objetivo; **el buscador del Marketplace indexa directamente este campo** |
| `version` | `string` | Versión semántica (por ejemplo, `"1.0.0"`). En local puede omitirse, pero **sin este campo el Marketplace rechazará la publicación** |
| `logo` | `string` | Ruta relativa a la raíz del plugin, limitada a `.png`/`.svg`/`.jpg`/`.jpeg`/`.webp`. Si se indica una URL o ruta absoluta se **ignora silenciosamente**. Se recomienda una imagen cuadrada ≥128×128, fondo transparente y alto contraste, dejando alrededor de un 10 % de margen interior (la tarjeta no añade padding extra y las imágenes no cuadradas se recortan desde el centro) |
| `suggestedPrompts` | `string[]` | Prompts iniciales mostrados en la tarjeta y página de detalle; **se aplican como máximo 3** (conviene escribir exactamente 3 para encajar con el diseño). Las cadenas vacías se omiten automáticamente y a partir de la cuarta se ignoran en silencio |
| `author` | `string` / `object` | Nombre del autor o equipo como cadena, o bien `{"name": "...", "url": "https://..."}` |
| `homepage` | `string` | Documentación externa o página principal; debe ser una URL `https://` |
| `repository` | `string` / `object` | URL `https://` del repositorio de código fuente, o `{"type": "git", "url": "https://..."}` |
| `disabled` | `boolean` | Al establecerse en `true`, el plugin se distribuye «desactivado por defecto». Sin embargo, la elección local del usuario en `config.json` **siempre tiene prioridad**, por lo que reinstalar o actualizar el plugin no sobrescribe su estado actual |

{% note danger %}
**Prohibido inventar campos de nivel superior**: cualquier clave fuera de las 10 anteriores (por ejemplo, añadir `"tags"` por costumbre o escribir `"prompts"` en lugar de `"suggestedPrompts"`) será **descartada silenciosamente** por el cargador: ni surtirá efecto ni lanzará error en tiempo de ejecución. Antes de publicar, ejecuta siempre `agy plugin validate --strict` para detectar erratas y campos ausentes.
{% endnote %}

---

## 3. Suite completa de comandos `agy plugin` y pruebas en entorno local

`agy` incorpora un conjunto completo de subcomandos para gestionar plugins (verificados en entorno local con `agy v1.5.19`):

| Subcomando | Ejemplo de uso | Función |
| :--- | :--- | :--- |
| `list` | `agy plugin list [--json]` | Lista los plugins instalados, su estado de habilitación, versión y recuento de componentes incluidos |
| `install` | `agy plugin install <target>` | Admite directorios locales, archivos `.zip`, URLs de repositorios o subdirectorios de GitHub y `plugin[@marketplace]` |
| `uninstall` | `agy plugin uninstall <name>` | Desinstala plugins de usuario o del Marketplace (los plugins integrados no se pueden desinstalar) |
| `enable` / `disable` | `agy plugin disable abc` | Activa o desactiva un plugin en caliente; el sistema escribe de forma atómica en `config.json` |
| `import` | `agy plugin import [source]` | Importa desde Gemini CLI (`gemini-extension.json`) o Claude Code (`.claude-plugin/plugin.json`) y mueve automáticamente `hooks/hooks.json` a la raíz |
| `validate` | `agy plugin validate [target] [--strict] [--json]` | Ejecuta validación estática con la lógica real del cargador; admite directorios, `.zip`, URLs de GitHub o un `marketplace.json` completo |
| `link` | `agy plugin link <mp> <target>` | Genera un enlace de plugin apuntando a un Marketplace específico |

### Salida real verificada en entorno local

En mi directorio global local `~/.gemini/config/plugins/` tengo instalado un plugin llamado `abc`. Al ejecutar `list`, `validate` y `validate --strict` por separado, la salida obtenida es esta:

```text
$ agy plugin list
Installed plugins:
- abc (enabled, 1.0.4)
    Components: 4 skills

$ agy plugin validate ~/.gemini/config/plugins/abc
Validating abc (/home/user/.gemini/config/plugins/abc/plugin.json)

  ⚠ plugin.json: no version: the plugin marketplace in Antigravity doesn't list a plugin without one. Add a "version", such as "1.0.0"
  · plugin.json: no logo: the plugin shows a generic icon. Add "logo": "assets/logo.svg" (a .png, .svg, .jpg, .jpeg or .webp file inside the plugin)

  skills 4 · agents 0 · rules 0 · hooks 0 · mcpServers 0 · sidecars 0

✔ Validation passed with 1 warning

$ agy plugin validate ~/.gemini/config/plugins/abc --strict
Validating abc (/home/user/.gemini/config/plugins/abc/plugin.json)

  ⚠ plugin.json: no version: the plugin marketplace in Antigravity doesn't list a plugin without one. Add a "version", such as "1.0.0"
  · plugin.json: no logo: the plugin shows a generic icon. Add "logo": "assets/logo.svg" (a .png, .svg, .jpg, .jpeg or .webp file inside the plugin)

  skills 4 · agents 0 · rules 0 · hooks 0 · mcpServers 0 · sidecars 0

Error: validation failed in strict mode: 1 warning
```

![Salida verificada en entorno local de agy plugin list y la validación estática con validate](/img/antigravity/09-plugin-validate-demo.webp)

Aquí se esconde un detalle muy revelador: ¿por qué `agy plugin list` muestra claramente la versión `1.0.4` mientras que `validate` avisa de `plugin.json: no version`?

Al revisar el directorio `~/.gemini/config/plugins/abc/`, descubrí que coexistían dos manifiestos: `gemini-extension.json` declaraba `"version": "1.0.4"`, mientras que el `plugin.json` nativo solo contenía `{"name": "abc"}`. El comando `list` leyó la versión por compatibilidad, pero `validate` audita estrictamente `plugin.json` según las reglas nativas de carga y publicación de Antigravity, detectando de inmediato el problema oculto de la falta de `version`.

La salida de `validate` se divide en tres niveles:

- **Error**: el cargador omitirá directamente el archivo o el plugin completo, y el proceso terminará con un código de salida distinto de cero;
- **Warning (`⚠`)**: algún campo se ignora, recurre a un valor por defecto o impide compilar/publicar el plugin en el Marketplace; al añadir `--strict`, también devuelve código de salida distinto de cero, ideal para integrarlo como puerta de verificación en CI o pre-push;
- **Note (`·`)**: avisos puramente informativos, como la ausencia de `logo` (que recurre al icono genérico).

Además, `validate` permite pasar directamente un archivo `.zip` remoto, una URL de subdirectorio de GitHub (`https://github.com/<owner>/<repo>/tree/<branch>/<path>`) o incluso un `marketplace.json` para validar en lote todos los plugins de un catálogo; descarga el contenido en un directorio temporal solo para lectura estática, **sin instalar ni ejecutar ningún código**.

### Almacenamiento de estado e interfaz: por qué no editar `config.json` a mano

El estado de activación de los plugins se guarda en el mapa `plugins` dentro de `~/.gemini/config/config.json`, donde la clave es el **nombre del directorio de instalación (`dir`)** y no el `name` de `plugin.json`:

```json
{
  "plugins": {
    "abc": { "enabled": false }
  }
}
```

Para activar o desactivar plugins en el día a día, **no edites jamás `~/.gemini/config/config.json` directamente con un editor de texto**, por dos razones:

1. El archivo se escribe de forma atómica con permisos `0600` y almacena también `userSettings` junto con las autorizaciones de permisos de herramientas; modificarlo a mano puede entrar en conflicto con escrituras concurrentes del Language Server en ejecución y sobrescribir otros estados;
2. Saltarse el cliente impide que se dispare la recarga en caliente. La forma correcta es usar `agy plugin enable/disable <name>` o abrir la página de detalle `customization://<dir>` en la interfaz y accionar el interruptor (surte efecto inmediato en caliente, sin reiniciar).

También conviene recordar dos límites importantes:

- **Los plugins integrados no se pueden desinstalar**: los plugins ubicados en `/builtin/plugins/` del cliente se distribuyen con la propia versión y no admiten `uninstall`; si no quieres usarlos, solo puedes deshabilitarlos desde el panel o el CLI;
- **Los enlaces de interfaz solo reconocen el protocolo `customization://<dir>`**: no escribas `plugin://` ni `plugins://` (el cliente no los reconoce y los muestra como texto plano inactivo), y `<dir>` debe ser obligatoriamente el nombre del directorio de instalación —en versiones antiguas, los plugins instalados desde el Marketplace pueden tener incluso un ID numérico de catálogo como nombre de carpeta (por ejemplo, `-1870732469773246571`), de modo que construir el enlace con `name` fallará siempre.

---

## 4. Configuración compartida en repositorios de equipo: herencia y filtrado con `skills.json` y `plugins.json`

No toda colaboración en equipo exige pasar por el ciclo «empaquetar versión → todos ejecutan `agy plugin install`». Si tu equipo ya trabaja dentro de un gran monorepo o cuenta con un directorio compartido de solo lectura en la intranet corporativa, puedes guardar los Skills y Plugins directamente en el repositorio Git y declararlos mediante archivos de configuración para que cualquier persona nueva los tenga activos sin pasos extra tras hacer `git clone`.

Para estos escenarios, Antigravity ofrece dos archivos JSON con idéntica estructura, ubicados en el directorio `.agents/` del proyecto (o en el directorio global `~/.gemini/config/`):

- `.agents/skills.json`: monta y hereda explícitamente Skills desde directorios externos;
- `.agents/plugins.json`: monta y hereda explícitamente Plugins desde directorios externos.

### Recorrido ascendente y reglas de resolución de rutas

Al igual que ocurre con `AGENTS.md`, al iniciar una sesión dentro de un repositorio el sistema recorre **desde el directorio de trabajo actual (CWD) hacia arriba hasta la raíz de Git**, aplicando cada `.agents/skills.json` y `.agents/plugins.json` encontrado por el camino. Por tanto, basta con subir estos manifiestos al `.agents/` de la raíz del repositorio para que la configuración compartida se active automáticamente sin importar desde qué subservicio ejecute `agy` cada integrante.

Cada campo `path` del manifiesto se resuelve según estas tres reglas:

| Formato de `path` | Base de resolución | Ejemplo |
| :--- | :--- | :--- |
| Empieza por `/` | Ruta absoluta del sistema de archivos local | `"/opt/company-agents/base-plugins.json"` |
| Empieza por `~/` | Directorio personal del usuario actual | `"~/team-shared/skills"` |
| Ruta relativa | Primero relativa al directorio padre del `.agents/` correspondiente; si no existe, recurre a la raíz del repositorio | `"tools/agents/plugins"` |

### Esquema: herencia con `inherits` y escaneo de un solo nivel en `entries`

`skills.json` y `plugins.json` comparten exactamente el mismo esquema, con solo dos arrays de nivel superior:

- `inherits`: hereda otros archivos `skills.json` / `plugins.json` y los fusiona en el orden declarado;
- `entries`: declara directamente los directorios a escanear; **cada directorio se escanea estrictamente a un solo nivel de profundidad** (no hace búsqueda recursiva).

Cada objeto dentro de ambos arrays admite los mismos 3 campos: `path` (obligatorio), `include_only` (opcional, lista blanca de patrones) y `exclude` (opcional, lista de exclusión por expresión regular sobre el nombre del directorio).

### Un patrón práctico para compartir mediante VCS en equipos

Supongamos que tu empresa mantiene un repositorio común con Skills y Plugins base, mientras que el monorepo del proyecto actual guarda personalizaciones propias en `tools/agents/` y nombra los directorios aún en pruebas como `experimental-*`. Basta con subir estos dos archivos en la raíz del repositorio:

`.agents/plugins.json`:

```json
{
  "inherits": [
    {
      "path": "~/company-ai-kit/plugins.json",
      "exclude": ["legacy-deploy"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/plugins",
      "exclude": ["experimental-.*"]
    }
  ]
}
```

`.agents/skills.json`:

```json
{
  "inherits": [
    {
      "path": "~/company-ai-kit/skills.json",
      "include_only": ["code-review", "sql-audit", "incident-triage"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/skills",
      "exclude": ["draft-.*"]
    }
  ]
}
```

Una vez subidos `tools/agents/` y `.agents/*.json` a Git, el equipo puede decidir su estrategia de distribución siguiendo este árbol de decisión:

{% mermaid %}
flowchart TD
    S["El equipo necesita compartir personalizaciones del agente"] --> Q1{"¿Ya existe una extensión de Claude Code<br/>o Gemini CLI?"}
    Q1 -- "Sí" --> IMP["Ejecutar agy plugin import<br/>migra el manifiesto y reubica hooks/hooks.json"]
    Q1 -- "No" --> Q2{"¿Vincula MCP / Hook o varios<br/>componentes con interruptor único?"}
    Q2 -- "No: solo Rules y Skills" --> VCS["Colocar en tools/agents/ y .agents/rules/<br/>heredar y filtrar con .agents/skills.json"]
    VCS --> VCS_END["Subir a Git: activo automáticamente tras clone"]
    Q2 -- "Sí: capacidad integrada multicomponente" --> PKG["Organizar bajo un único límite<br/>redactar plugin.json (name/version/description)"]
    PKG --> VAL["Ejecutar agy plugin validate --strict<br/>resolver todos los Error y Warning"]
    VAL --> Q3{"¿Alcance de distribución?"}
    Q3 -- "Un solo repositorio de equipo" --> MP1["Incluir en el repo y montar con .agents/plugins.json"]
    Q3 -- "Varios repositorios / público" --> MP2["Publicar en repo Git o Marketplace<br/>instalar con agy plugin install"]
{% endmermaid %}

---

## 5. Los 5 problemas más comunes al empaquetar y compartir plugins

1. **Colocar el `hooks.json` de un plugin nativo dentro de `hooks/hooks.json`**
   Quienes migran desde plugins de Claude Code suelen crear por costumbre un subdirectorio `hooks/`. El CLI solo traslada `hooks/hooks.json` a la raíz cuando ejecutas `agy plugin import` (o `install`) sobre una extensión pura de Claude o Gemini; **en cuanto el directorio contiene un `plugin.json` (o se monta directamente mediante `plugins.json`), el cargador en tiempo de ejecución únicamente reconoce el archivo `hooks.json` en la raíz**, de modo que todos los Hooks guardados en el subdirectorio fallarán en completo silencio.

2. **Confundir el `name` de `plugin.json` con el nombre de directorio `dir`, o provocar colisiones globales de `name`**
   `name` ocupa un espacio de nombres único a nivel global: si dos plugins en directorios distintos declaran el mismo `name`, el que se carga después queda **descartado silenciosamente**. En cambio, tanto el registro de estado en `config.json` como los enlaces de interfaz `customization://<dir>` utilizan el nombre del directorio de instalación `dir`. Si creas manualmente una carpeta llamada `team-kit-v2` pero en `plugin.json` declaras `"name": "team-kit"`, cualquier enlace o consulta de estado que construyas con `team-kit` no coincidirá. La práctica más segura es mantener siempre idénticos el nombre del directorio y `name`.

3. **Mezclar las reglas de nombres de MCP a nivel de usuario con el espacio de nombres de los plugins, o elegir nombres demasiado genéricos**
   Aunque Antigravity añade automáticamente el prefijo `<plugin>_<server>` a los MCP Server de un plugin (por ejemplo, `local-k3s-mcp_db`) para evitar colisiones con otros plugins, **el archivo de usuario `~/.gemini/config/mcp_config.json` sigue siendo un espacio de nombres global plano**, por lo que usar nombres como `db` o `api` puede sobrescribir servicios locales existentes. Incluso dentro de un plugin con prefijo automático, si varios entornos comparten nombres de plugin parecidos, elegir nombres semánticos claros (como `readonly-db` o `release-jira`) reduce de forma notable la probabilidad de que el modelo escoja la herramienta equivocada.

4. **Omitir `agy plugin validate --strict` antes de compartir con el equipo o enviar al Marketplace**
   La tolerancia a fallos del cargador frente a `plugin.json` es sumamente «silenciosa»: descarta campos de nivel superior desconocidos sin avisar, oculta URLs de `logo` inválidas, trunca las entradas de `suggestedPrompts` a partir de la cuarta y rechaza la publicación si falta `version`. Revisar JSON a simple vista deja pasar estos detalles con facilidad; añadir `agy plugin validate . --strict` al CI del repositorio es el seguro más barato que existe.

5. **Malinterpretar la profundidad de escaneo y el alcance de `exclude` en `skills.json` / `plugins.json`**
   Aquí se concentran dos trampas frecuentes: la primera es asumir que `entries` escanea subdirectorios de forma recursiva —en realidad **solo inspecciona un nivel de subdirectorios**, así que si agrupas los Skills por dominio en `tools/agents/skills/backend/sql-audit/SKILL.md`, listar únicamente el directorio padre `tools/agents/skills` no encontrará nada y tendrás que añadir cada grupo por separado en `entries`. La segunda es pensar que escribir `exclude` en el nivel superior del `skills.json` del repositorio sirve para deshabilitar Skills globales que un compañero instaló en su `~/.gemini/config/` —la documentación oficial deja claro que **el `exclude` de nivel superior solo actúa sobre las rutas declaradas explícitamente en el manifiesto y nunca filtra personalizaciones heredadas del entorno personal del usuario**.

---

## Navegación de la serie

- Índice: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
- Anterior: [MCP y MCP Apps: integración de herramientas externas e interfaces embebidas `ui://`](/es/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)
- Siguiente: [Orquestación multiagente: Subagents, `/swarm` y Python Workflows](/es/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)
