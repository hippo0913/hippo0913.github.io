---
title: "De configuración local a ingeniería entre máquinas: puerta de calidad sub-segundo en Stop, arquitectura de tres plugins y activación bajo demanda"
date: 2026-12-01 10:45:00
updated: 2026-12-01 11:22:00
tags:
  - Antigravity
  - Gemini
  - Ingeniería Práctica
categories:
  - Guía Práctica de Antigravity
series: antigravity-advanced
series_index: 6
description: "Cuando Antigravity CLI funciona a la vez en tu estación local, en servidores Linux sin entorno gráfico y en múltiples repositorios de negocio, ¿cómo blindar la calidad del código con una puerta incremental en Stop de menos de 1 s y protección contra bucles infinitos mediante transcriptPath, dividir todo en tres plugins nativos con activación bajo demanda entre máquinas usando una sola línea de strip_keys, y evaluar con pragmatismo agy-usage y los Sidecars de solo lectura?"
cover: /img/antigravity/adv-06-cover.webp
---

En las cinco entregas anteriores dejamos afinados el lanzador `agyr`, la carga diferida de MCP, los guardrails de pestañas de Chrome para múltiples sesiones y un repositorio privado de respaldo del entorno. Sin embargo, al desplegar todo este sistema de verdad en un escenario de «**máquina de desarrollo diaria + servidor Linux en la nube sin entorno gráfico + varios repositorios de negocio en paralelo**», surgieron enseguida cuatro problemas nuevos, mucho más propios de la gobernanza entre máquinas y proyectos:

1. **Las reglas «de palabra» siempre dejan escapar algo**: aunque `AGENTS.md` indique con total claridad «en el blog queda prohibido `git add .`, prohibido filtrar rutas locales o IPs internas, y en código Go hay que ejecutar la comprobación de arquitectura y `gofmt` antes de entregar», en cuanto trabajas con varias sesiones a contrarreloj, el agente acaba cerrando algún turno antes de tiempo y deja pequeños defectos que te toca detectar manualmente en la siguiente ronda.
2. **Una configuración global monolítica choca al sincronizar entre máquinas**: la estación de escritorio necesita Chrome DevTools MCP y el Jira MCP corporativo interno, pero un servidor cloud sin escritorio no tiene ni navegador ni VPN interna. Antes, todos los Hooks, Skills y servidores MCP estaban amontonados en `~/.gemini/config/hooks.json` y `mcp_config.json`; al sincronizar se sobrescribía todo en bloque y, tras cada restauración en el servidor, había que volver a comentar líneas a mano.
3. **Falta de visibilidad sobre el consumo de cuota en tareas intensivas**: mirar únicamente el saldo instantáneo con `/usage` no basta para saber a qué ritmo está quemando cuota una tarea ni cuánto falta para llegar al límite; al mismo tiempo, no quería instalar monitores cerrados de origen dudoso ni agentes en segundo plano que consuman tokens sin parar.
4. **Curiosidad por el mecanismo oficial de Sidecars, pero temor a procesos ociosos**: un Sidecar puede observar sesiones en segundo plano, pero para saber si encaja en flujos CLI y cómo garantizar un consumo de cero tokens había que validarlo con un prototipo mínimo, no por intuición.

Este artículo documenta el recorrido completo y los problemas reales encontrados al evolucionar todo el entorno de AGY hacia una arquitectura de «**puertas de calidad ultrarrápidas a nivel de proyecto + separación en tres plugins nativos + activación bajo demanda entre máquinas**», junto con la **evaluación práctica y las decisiones de contención respecto al monitoreo de cuota y los Sidecars**.

<!-- more -->

![Vista general de las puertas de calidad a nivel de proyecto, la arquitectura de tres plugins y la activación bajo demanda entre máquinas](/img/antigravity/adv-06-plugin-gate-architecture.webp)

---

## 1. Puerta de calidad ultrarrápida a nivel de proyecto: solo cambios incrementales, sin frenar el turno

Al implantar `.agents/hooks.json` en un repositorio, la primera regla innegociable es **controlar la latencia**: el Hook `Stop` se dispara cada vez que el agente está a punto de cerrar su respuesta. Si metes ahí la suite completa de pruebas unitarias o un `hexo generate`, cada turno se quedará congelado más de diez segundos y en menos de tres días tú mismo acabarás borrándolo.

Por eso fijé un límite estricto para mis dos repositorios de uso diario: **inspeccionar únicamente los archivos modificados de forma incremental según `git status` y mantener el tiempo total por debajo de 1 segundo**.

### 1.1 Doble barrera en el repositorio del blog (36 ms medidos)

En el repositorio del blog (Hexo + Butterfly) configuré dos puertas ligeras —`PreToolUse` y `Stop`— despachadas desde el mismo script `.agents/hooks/blog-guard.py`:

- **`PreToolUse` (`run_command`)**: utiliza `shlex` de Python para dividir la línea de comandos por `;` / `&&` / `|` en segmentos independientes e inspeccionar solo el binario y los argumentos realmente ejecutados. Así bloquea con precisión `git add .` / `-A` / `--all` (evitando añadir por accidente borradores o archivos sin seguimiento ajenos al cambio) y `hexo server` / `npm run server`, sin disparar falsos positivos en cadenas literales como `git commit -m "ban git add ."`.
- **`Stop` (control incremental de contenido)**: escanea únicamente los archivos `source/_posts/**/*.md` modificados o sin seguimiento, completando las cuatro comprobaciones en **36 ms medidos**:
  1. Verificar que el frontmatter obligatorio (`title`, `date`, `categories`) esté completo;
  2. Detectar el uso accidental de etiquetas shortcode incompatibles con el tema actual;
  3. Escaneo de líneas rojas contra filtraciones (rutas reales del directorio personal local, IPs de rangos privados, tokens en texto plano o bloques de clave privada);
  4. Comprobar que todas las imágenes locales `/img/...` referenciadas en el cuerpo y en `cover:` existan realmente bajo `source/`.

### 1.2 Enrutamiento incremental en el repositorio de negocio (< 0.9 s con las cuatro comprobaciones)

En un monorepo híbrido de Go + TypeScript + Protobuf, `.agents/hooks/opc-quality-gate.py` consulta primero `git status --porcelain=v1 -uall` y despacha según el tipo de archivo modificado, **ejecutando únicamente la comprobación correspondiente a lo que realmente cambió**:

| Tipo de archivo modificado | Comprobación disparada | Tiempo medido |
| :--- | :--- | :---: |
| `*.go` (excluyendo código generado) | `scripts/check-architecture.py` + `gofmt -l` | ~30 ms |
| `frontend/**/*.{ts,tsx}` (excluyendo código generado) | `pnpm --dir frontend typecheck` | ~390 ms |
| `proto/**`, `buf*.yaml` | Comprobación de consistencia de artefactos generados `check-generated` | ~430 ms |

### 1.3 El gran problema real: ¿por qué el Hook `Stop` entró en un bucle de 10 bloqueos seguidos?

Tras escribir los scripts de la puerta de verificación y pasar las pruebas unitarias, lancé una sesión nueva de `agy -p` provocando deliberadamente una infracción para hacer una prueba de extremo a extremo. El resultado falló de inmediato: **después de que el Hook `Stop` devolviera `{"decision": "continue", "reason": "..."}`, aunque el código comprobaba `payload.get("continuationActive")`, en esta versión de la CLI el agente chocó contra el bloqueo 10 veces consecutivas hasta alcanzar `MAX_FORCED_INVOCATIONS` y abortar por la fuerza.**

Al mismo tiempo afloró un segundo problema muy real: al trabajar en paralelo con varios terminales, es habitual que el repositorio tenga archivos sin confirmar dejados por una sesión vecina. Si la sesión actual solo responde una pregunta de solo lectura (sin haber tocado ningún archivo), que el Hook `Stop` la bloquee al ver cambios a medio terminar de otra sesión arruina por completo la experiencia.

**Solución de raíz: leer el final de `transcriptPath` resuelve a la vez el «bucle infinito» y los «falsos positivos en sesiones de solo lectura».**

El payload que recibe el Hook `Stop` por stdin incluye `transcriptPath`, que apunta al registro (log) JSONL de la conversación actual. Basta leer los últimos 256 KB del archivo y recorrerlo en sentido inverso hasta el último registro `USER_INPUT` (el inicio del turno actual):

1. Si en este turno ya apareció un `SYSTEM_MESSAGE` que contiene `"Stop hook blocked termination:"`, significa que ya se bloqueó y avisó una vez en este turno, por lo que se deja pasar sin más —**garantizando un máximo estricto de 1 bloqueo por turno y erradicando los bucles infinitos**;
2. Si ninguno de los `PLANNER_RESPONSE.tool_calls` del turno invoca herramientas de escritura (`write_file`, `edit_file`, `run_command`, etc.), se trata de una consulta de solo lectura y se deja pasar directamente con cero falsos positivos, incluso si otra sesión dejó archivos sucios en el árbol de trabajo.

La lógica central ocupa menos de 45 líneas y se puede reutilizar tal cual:

```python
MUTATING_TOOLS = {
    "write_file", "edit_file", "run_command",
    "write_to_file", "replace_file_content",
    "multi_replace_file_content", "multi_edit",
}

def inspect_current_turn(payload: dict) -> tuple[bool, bool, bool]:
    """Devuelve (has_transcript, already_blocked_this_turn, has_mutating_tool)."""
    raw = str(payload.get("transcriptPath") or payload.get("transcript_path") or "").strip()
    tp = Path(raw) if raw else None
    if not tp or not tp.is_file():
        return False, False, True

    size = tp.stat().st_size
    with tp.open("rb") as f:
        if size > 262144:
            f.seek(size - 262144)
            f.readline()  # Alinear con la siguiente línea JSON completa
        chunk = f.read().decode("utf-8", errors="ignore")

    already_blocked = False
    has_mutating = False
    saw_user_input = False
    for line in reversed(chunk.splitlines()):
        try:
            rec = json.loads(line)
        except ValueError:
            continue
        rec_type = rec.get("type")
        if rec_type == "USER_INPUT":
            saw_user_input = True
            break
        if rec_type == "SYSTEM_MESSAGE":
            if "Stop hook blocked termination:" in str(rec.get("content") or ""):
                already_blocked = True
        elif rec_type == "PLANNER_RESPONSE":
            for tc in rec.get("tool_calls") or []:
                if isinstance(tc, dict) and tc.get("name") in MUTATING_TOOLS:
                    has_mutating = True

    return True, already_blocked, (has_mutating if saw_user_input else True)
```

Tras aplicar el cambio, repetí la validación E2E en sesiones limpias:
- Escribir deliberadamente un artículo con errores → bloquea exactamente **1 vez**, sin entrar en bucle;
- Hacer una pregunta de solo lectura con cambios sucios de otra sesión en el repositorio → pasa en 5 segundos con 0 falsos bloqueos.

---

## 2. Primero una sonda de 5 segundos; después, dividir la configuración global en tres plugins nativos

Una vez estabilizadas las puertas a nivel de proyecto, el siguiente punto de fricción era el cajón de sastre en `~/.gemini/config/`: Hooks, Skills y servidores MCP convivían mezclados en los archivos de nivel superior. Para desactivar Chrome y Jira en un servidor cloud sin escritorio había que editar el JSON a mano, y la siguiente sincronización volvía a pisarlo.

AGY soporta de forma nativa plugins basados en directorios (`~/.gemini/config/plugins/<plugin-name>/`), donde cada plugin encapsula sus propios `plugin.json`, `hooks.json`, `mcp_config.json` y `skills/`, y se activa o desactiva con un solo comando `agy plugin enable/disable <name>`.

### 2.1 Antes de dividir, validar dos comportamientos ocultos con una sonda temporal

Antes de refactorizar nada, creé un plugin sonda mínimo y temporal para comprobar dos detalles en una sesión real de `agy -p` (eliminándolo justo después), lo que me ahorró al menos dos horas de depuración posterior:

1. **El directorio de trabajo al arrancar un MCP de plugin es la raíz del propio plugin**: en `mcp_config.json` basta escribir `"args": ["./bin/mcp-lazy-proxy.py", ...]` para que funcione, sin necesidad de fijar rutas locales como `/home/<user>` ni depender de scripts de respaldo con sustitución de plantillas. Aproveché también para añadir `os.path.expanduser` a `mcp-lazy-proxy.py` (expandiendo `~` en el comando, los argumentos y `MEMORY_FILE_PATH`), dejando toda la carpeta de plugins con **0 rutas fijas y 0 sustitución de plantillas**.
2. **El nombre del servidor MCP de un plugin recibe automáticamente el prefijo de espacio de nombres `<plugin>_`, pero los nombres de las herramientas no**: por ejemplo, `chrome-devtools` declarado dentro del plugin `hippo-desktop-chrome` se carga en la sesión como `hippo-desktop-chrome_chrome-devtools` (mientras que herramientas como `click` o `new_page` conservan su nombre original).

> Este segundo hallazgo evitó de inmediato un fallo seguro: el script `ui-action-state.py` de la [entrega 5](/es/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/), encargado de encender el indicador `🟠`, hacía originalmente una comparación exacta `server == "chrome-devtools"`. Si al migrarlo al plugin no se cambiaba a una comprobación por inclusión `"chrome-devtools" in server or "chrome_devtools" in server`, el indicador naranja habría dejado de encenderse por completo.

### 2.2 División en tres plugins según la frontera de entorno de ejecución

El peor error al dividir plugins es hacerlo por «tipo de archivo» (meter todos los Hooks en un paquete y todos los MCP en otro), porque así sigue siendo imposible encender o apagar capacidades por máquina. El enfoque correcto es **dividir por frontera de entorno de ejecución, manteniendo cohesionados dentro de cada plugin sus propios Hooks, MCP y Skills**:

| Nombre del plugin | Entorno objetivo | Capacidades encapsuladas | Estado en servidor cloud |
| :--- | :--- | :--- | :---: |
| **`hippo-core`** | Universal (todas las plataformas) | `deny-docker`, `title-waiting-choice`, `session-context-snapshot`, MCP de carga diferida `context7` y `memory`, Skill `sub` | ✅ Activado |
| **`hippo-desktop-chrome`** | Solo estación de escritorio | Proxy bidireccional de carga diferida anti-colisión para `chrome-devtools`, Skill `browser-tab-group` + scripts auxiliares, `title-ui-action` (Hook del indicador `🟠`) | ⛔ `disable` |
| **`hippo-work-jira`** | Solo equipo en intranet corporativa | Proxy MCP de carga diferida `jira-internal` | ⛔ `disable` |

Al terminar la migración, vacié los antiguos archivos globales `~/.gemini/config/hooks.json` a `{}` y `~/.gemini/config/mcp_config.json` a `{"mcpServers": {}}`, y validé los tres plugins uno por uno con el modo estricto oficial:

```bash
agy plugin validate --strict ~/.gemini/config/plugins/hippo-core
agy plugin validate --strict ~/.gemini/config/plugins/hippo-desktop-chrome
agy plugin validate --strict ~/.gemini/config/plugins/hippo-work-jira
```

(Nota rápida: el modo `--strict` exige que el campo `name` de `plugin.json` use formato kebab-case y que se declare explícitamente el campo `version`; los tres plugins quedaron con 0 errores y 0 advertencias.)

### 2.3 Truco de migración sin cortes: dejar una capa temporal de shims para terminales antiguos

Durante la migración real apareció otro detalle muy práctico: **las sesiones antiguas de `agy` que ya estaban abiertas habían cacheado al arrancar las rutas absolutas del antiguo `hooks.json`**. Si nada más migrar borras `~/.gemini/config/hooks/deny-docker-agy.py`, esos terminales aún abiertos fallarán al segundo siguiente en cuanto ejecuten `run_command` por no encontrar el script del Hook.

La solución es mínima: dejar temporalmente en `~/.gemini/config/hooks/` 3 scripts puente de menos de 10 líneas con `os.execv` (**sin incluirlos en el `manifest.json` de respaldo**) que redirigen silenciosamente las llamadas de las sesiones antiguas al nuevo directorio del plugin; en cuanto todos los terminales antiguos se cierran y reinician de forma natural, se borran los 3 shims locales y listo.

---

## 3. Activación bajo demanda entre máquinas: una línea de `strip_keys` para que el servidor cloud recuerde `disable` para siempre

Con los tres plugins separados, en el repositorio privado de respaldo del entorno (ver la [entrega 4](/es/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)) solo hace falta tocar **una línea de configuración** para habilitar la activación diferenciada entre máquinas.

Cuando ejecutas `agy plugin disable <name>`, AGY guarda el estado de cada plugin en el campo de nivel superior `plugins` dentro de `~/.gemini/config/config.json`. Al añadir `"plugins"` a `strip_keys` para `config.json` en `manifest.json` (junto al `cliRemoteControlHostname` propio de cada máquina):

```json
{
  "id": "gemini-config-json",
  "type": "file",
  "source": ".gemini/config/config.json",
  "repo": "files/agy/gemini/config/config.json",
  "templated": true,
  "mode": "0600",
  "strip_keys": [
    "plugins",
    "userSettings.cliRemoteControlHostname",
    "userSettings.remoteControlHostname"
  ]
}
```

De este modo, el flujo de respaldo y restauración se bifurca de forma limpia y natural:

{% mermaid %}
flowchart LR
    REPO["Repositorio privado de respaldo (3 plugins sincronizados)<br/>manifest.json: strip_keys += plugins"] --> DEV["Estación de desarrollo (Desktop)<br/>Todos los plugins activos"]
    REPO --> CLOUD["Servidor cloud sin escritorio (Linux)<br/>agy plugin disable chrome & jira"]
    CLOUD --> PULL["Restauración nocturna con sync.py pull<br/>Conserva plugins locales y hostname"]
    PULL --> VERIFY["Nuevas sesiones cargan solo hippo-core<br/>Sin MCP sobrantes ni errores de Hooks de escritorio"]
{% endmermaid %}

Verifiqué el ciclo completo directamente en el servidor Linux en la nube sin entorno gráfico:
1. Descargar los tres plugins y pasar `agy plugin validate --strict`;
2. Ejecutar `agy plugin disable hippo-desktop-chrome` y `agy plugin disable hippo-work-jira`;
3. Volver a ejecutar `sync.py restore` (simulando la sincronización nocturna programada) y confirmar que tanto los registros de desactivación bajo `plugins` en `config.json` como el `cliRemoteControlHostname` del servidor permanecían intactos;
4. Abrir una sesión nueva de `agy` y comprobar: solo se cargan `hippo-core_context7`, `hippo-core_memory` y la Skill `sub`; `docker ps` queda bloqueado correctamente por `deny-docker`; las consultas al MCP `memory` funcionan con normalidad; y ni Chrome ni Jira se cargan en absoluto.

---

## 4. Evaluación práctica de monitoreo de cuota y Sidecars: saber cuándo contenerse

Con las puertas de verificación y los plugins en orden, aproveché para probar en real dos direcciones muy populares tanto en la comunidad como en la documentación oficial: **monitoreo de consumo de cuota (`agy-usage`)** y **procesos Sidecar residentes en segundo plano**. Son justo dos terrenos donde resulta muy fácil caer en la sobreingeniería: tras poner ambos en marcha y medirlos, mi conclusión final fue deliberadamente contenida: **no dejar ninguno de los dos corriendo en segundo plano**.

### 4.1 `agy-usage`: tras auditar el código fuente y probar el muestreo periódico, ¿por qué terminé desinstalándolo?

La herramienta open-source en Rust `agy-usage` permite rastrear el saldo de cuota de cada bucket de modelos, calcular la tasa de consumo (`Rate/h`) y generar un panel HTML completamente local. Antes de instalarla revisé línea por línea su código fuente y `Cargo.toml`:
- **Cero bibliotecas de red adicionales**: no realiza peticiones HTTP externas; solo invoca localmente `agy -p /usage --output-format json`;
- **Almacenamiento 100 % local**: guarda las muestras en formato JSONL en `~/.local/share/agy-usage/samples.jsonl` y el panel HTML generado incluye scripts de gráficos sin conexión.

Tras verificar el SHA-256 del paquete publicado e instalarlo, probé de principio a fin `agy-usage install-timer` (un temporizador `systemd` de usuario cada 5 minutos), la vista TUI (`agy-usage show --once`) y el informe offline (`agy-usage html`).

> **Nota práctica en Ubuntu 22.04**: al ejecutar el binario oficial precompilado sobre GLIBC 2.35, imprime por stderr la línea `weak version 'GLIBC_2.39' not found`. Se trata de un aviso inocuo de símbolo débil: todos los subcomandos y `agy-usage.service` terminan con exit 0 y registran muestras sin problema (`collected 4 buckets` en pruebas reales).

Pero una vez en marcha, me hice una pregunta honesta:
- `agy-usage` no vive integrado en la interfaz activa del terminal; el único valor de lanzar `agy -p /usage` cada 5 minutos en segundo plano (~1.9 s de CPU por ejecución) es acumular series temporales y estimaciones de agotamiento (`Rate/h`);
- En mi trabajo diario solo me importa saber «cuánto saldo me queda ahora mismo», y escribir el `/usage` nativo dentro de la sesión es incluso más rápido, sin necesidad de un sondeo periódico en segundo plano generando historiales que no consulto.

Con eso claro, ejecuté sin dudar `agy-usage uninstall-timer` y limpié el binario y su directorio de datos para volver al `/usage` nativo: **si realmente necesitas graficar tendencias semanales o mensuales de cuota o integrarlo en una barra Waybar/tmux, es una herramienta limpia y segura; si solo consultas el saldo de vez en cuando, no tiene sentido dejar un proceso de sondeo en segundo plano.**

### 4.2 Prototipo de Sidecar de solo lectura: validado de extremo a extremo, desactivado por defecto

Para conocer de primera mano la especificación oficial de Sidecars de AGY, monté un prototipo mínimo de solo lectura en `~/.gemini/config/sidecars/<demo>/sidecar.json` que usa la variable de entorno `ANTIGRAVITY_AGENTAPI_EXE` para invocar `agy agentapi get-conversation-metadata` y leer metadatos de sesión del Language Server local: **0 consumo de tokens de LLM** en todo el flujo y `agentapi_ok: true` verificado en ejecución real.

Sin embargo, la prueba también dejó clarísima su frontera operativa: **el modo no interactivo de línea de comandos `agy -p` no levanta automáticamente Sidecars en segundo plano; el terreno natural de los Sidecars residentes es la aplicación de escritorio Antigravity 2.0**. Así que, una vez validado el recorrido completo, lo desactivé en `config.json`, no lo incluí en el repositorio privado de respaldo y no lo envié al servidor cloud: mientras no exista una necesidad real de ejecución residente, no se queda ni un proceso ocioso corriendo en segundo plano.

---

## 5. Lista de verificación para el despliegue

Al cerrar toda la actualización, comprobé punto por punto con evidencia directa en línea de comandos:

- [x] **Puertas de verificación a nivel de proyecto**: en el blog, `PreToolUse` bloquea con precisión `git add .` y el control incremental de `Stop` tarda 36 ms; en el repositorio de negocio, las 4 comprobaciones incrementales suman < 0.9 s; el escaneo de `transcriptPath` fija el límite en 1 bloqueo por turno y mantiene 0 falsos positivos en consultas de solo lectura;
- [x] **Refactorización en tres plugins**: `hippo-core`, `hippo-desktop-chrome` y `hippo-work-jira` pasan `agy plugin validate --strict` (0 advertencias), los antiguos `hooks.json` y `mcp_config.json` globales quedan vacíos y las sesiones nuevas muestran 0 cargas duplicadas;
- [x] **Activación bajo demanda entre máquinas**: al añadir `"plugins"` a `strip_keys` en `manifest.json`, los plugins de escritorio e intranet quedan en `disable` en el servidor cloud y persisten sin reversión tras repetir `sync.py pull/restore`;
- [x] **Evaluación pragmática y cero procesos ociosos**: tras auditar el código y probar todo el ciclo de `agy-usage`, se desinstaló y limpió por no ser indispensable; el prototipo de Sidecar de solo lectura quedó desactivado por defecto y fuera del servidor cloud, sin tareas de sondeo sobrantes en segundo plano.

---

## Resumen

Desde el primer script de arranque de la entrega 1 hasta esta entrega 6, el sistema de ingeniería sobre Antigravity ha pasado de ser «cómodo en una sola máquina» a ser «gobernable entre múltiples repositorios y múltiples máquinas»:

- **Las reglas específicas de cada repositorio viven en `.agents/hooks.json` en `<1s`**, con `transcriptPath` como salvaguarda contra bucles infinitos y falsos positivos en turnos de solo lectura;
- **Las capacidades personales reutilizables se separan en plugins nativos según el entorno de ejecución**, despidiéndose de la configuración monolítica y de las rutas fijas del directorio personal;
- **Las diferencias entre máquinas se concentran en `strip_keys` y `agy plugin disable`**, permitiendo que un único repositorio de respaldo dé servicio tanto a la estación de escritorio como a servidores cloud sin entorno gráfico;
- **Contención ante cualquier componente residente en segundo plano**: auditar primero el código fuente, medir sus límites reales y desactivar o desinstalar sin contemplaciones lo que no cubra una necesidad frecuente real, en lugar de llenar la máquina de procesos inútiles solo por «tenerlo todo instalado».

---

## Navegación de la serie

- Anterior: [Control paralelo de Chrome desde múltiples sesiones sin colisiones: propiedad de pestañas, exclusión mutua de escritorio y sexto color de estado](/es/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)
- Índice: [Google Antigravity (AGY) Ingeniería en Práctica · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Serie base: [Guía Práctica de Google Antigravity (AGY) · Índice de la Serie](/es/2026/11/28/antigravity/antigravity-series-index/)
