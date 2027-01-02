---
title: "MCP Inspector v2 CLI: pruebas, --strict y --load"
date: 2026-12-27 23:25:00
updated: 2026-12-27 23:25:00
tags:
  - MCP e Integración de Herramientas
  - Ingeniería Práctica
  - Hooks y Automatización
categories:
  - Herramientas de IA
description: "Pruebas reales con @modelcontextprotocol/inspector 2.21.0: smoke stdio/HTTP, --strict, carga --load, mcpdo y tabla de códigos de salida CI."
cover: /img/ai-tools/mcp-inspector-cli-ci-cover.webp
---

Tras escribir un servidor MCP, lo más tedioso suele ser reiniciar Claude Code o Antigravity con cada cambio mínimo y probar manualmente en el chat que las herramientas siguen respondiendo. La línea v1 de `@modelcontextprotocol/inspector` llega al fin de soporte el 1 de enero de 2027. La versión `v2.21.0`, publicada a finales de diciembre de 2026, reúne Web UI, modo `--cli` sin interfaz, `--tui` en terminal y la utilidad de conexión persistente `mcpdo` en un solo paquete listo para regresión local y puertas CI.

A partir de pruebas reales en Ubuntu Linux 6.8 con Node `v22.24.0`, `@modelcontextprotocol/inspector@2.21.0`, `@modelcontextprotocol/server@2.6.0` y `@modelcontextprotocol/node@2.1.3`, esta guía resume las diferencias de migración desde v1, pruebas smoke sobre stdio y Streamable HTTP, validación `--strict`, carga `--load` y los límites prácticos de `mcpdo`.

<!-- more -->

---

## 1. Con v1 cerca del fin de soporte, ¿qué cambió en v2.21.0?

La línea v1 se repartía en varios subpaquetes y sus últimos parches de seguridad salen bajo la etiqueta `v1-latest` hasta el 1 de enero de 2027. Antes de migrar comandos o pipelines de v1 a `v2.21.0`, conviene revisar estos cambios:

| Aspecto | Línea v1 anterior | v2.21.0 (verificado) |
| :--- | :--- | :--- |
| Paquete y entradas | Subpaquetes separados centrados en Web UI | Un único `@modelcontextprotocol/inspector` con `--web` / `--cli` / `--tui` y `mcpdo` |
| Requisito de Node | Más permisivo | Exige `^22.23.4 \|\| ^24.22.1 \|\| >=26.12.1` |
| Código de salida en error | `isError: true` solía salir con `0` | Códigos distintos de cero según el fallo (`5` error de herramienta, `3` auth, etc.) |
| Archivos de configuración | `--config` mezclaba lectura y escritura | `--config` es solo lectura; el catálogo editable pasa a `--catalog` (`~/.mcp-inspector/mcp.json`) |
| Variable de autenticación | `MCP_PROXY_AUTH_TOKEN` | Renombrada a `MCP_INSPECTOR_API_TOKEN` (para Web/API; la antigua solo queda como respaldo) |
| Nuevas funciones CI | Solo llamadas RPC básicas | Incorpora `--strict` para portabilidad de esquemas, `--load` y `--server-card` (SEP-2127) |

Dos cambios suelen romper pipelines heredados. Primero, los códigos de salida estrictos: antes una herramienta con `isError: true` pasaba desapercibida en CI si no analizabas el JSON con `jq`, mientras que v2 termina de inmediato con código `5`. Segundo, la separación entre `--config` y `--catalog`: usa `--config` en CI para leer un `mcp.json` del repositorio; falla si no existe y nunca escribe de vuelta en disco.

---

## 2. Pruebas smoke sobre Stdio y Streamable HTTP

Antes de conectar un servidor MCP propio al cliente (ya sea siguiendo [Google Antigravity MCP y MCP Apps](/es/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) o [Documentación oficial: conectar Claude Code con herramientas mediante MCP](/es/2026/03/18/ai-tools/official-docs/mcp/)), validar el handshake, los tipos de argumentos y los errores con `--cli` acelera mucho el diagnóstico.

### 1. Stdio local: tipado automático y códigos de salida

Hay una regla de sintaxis estricta: la bandera de modo (`--cli`, `--web`, `--tui`) debe ir justo después de `mcp-inspector`, antes del comando objetivo y sus opciones.

En las pruebas levantamos un servidor stdio mínimo con `@modelcontextprotocol/server@2.6.0` que expone dos herramientas: `lookup_zip` (recibe cadena `zip` y booleano `includeMeta`) y `divide` (devuelve `isError: true` cuando `b` es `0`). Sustituye `./stdio-server.mjs` por tu propio punto de entrada:

```bash
# 1. Listar herramientas (--quiet oculta banners y stderr del servidor para pipelines)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/list --format json --quiet

# 2. Tipado según inputSchema: 00501 sigue siendo texto y true se convierte en booleano
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=00501 --tool-arg includeMeta=true \
  --format json --quiet

# 3. Enviar JSON literal sin coerción key=value con --tool-args-json (excluyente con --tool-arg)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-args-json '{"zip":"00501","includeMeta":false}' \
  --format json --quiet
```

La segunda orden devuelve esta salida real, conservando el cero inicial del código postal como cadena y el booleano como `boolean`:

```json
{"result":{"content":[{"type":"text","text":"{\"zip\":\"00501\",\"zipType\":\"string\",\"includeMeta\":true,\"includeMetaType\":\"boolean\"}"}]}}
```

Al invocar `divide(10, 0)`, stdout imprime la respuesta del servidor, stderr muestra el sobre de error estructurado y el proceso sale con código `5`:

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name divide \
  --tool-arg a=10 --tool-arg b=0 --format json --quiet
echo "EXIT=$?"
```

```text
{"result":{"content":[{"type":"text","text":"Division by zero is not allowed"}],"isError":true}}
{"error":{"code":"tool_is_error","message":"Tool 'divide' returned isError:true."}}
EXIT=5
```

Si prefieres no fijar el comando de arranque en el script, define un `ci-mcp.json` de solo lectura (formato `mcpServers`) y ejecútalo con `--config ./ci-mcp.json --server local-stdio` (`EXIT=0` verificado):

```json
{
  "mcpServers": {
    "local-stdio": {
      "command": "node",
      "args": ["stdio-server.mjs"]
    }
  }
}
```

### 2. Streamable HTTP remoto: detección automática y auth no interactiva

`v2.21.0` deduce el transporte a partir de la ruta: una URL terminada en `/mcp` usa `http` (Streamable HTTP), `/sse` usa `sse` y los comandos usan `stdio`. Solo hace falta `--transport http` en rutas no estándar.

Levantamos un servidor Streamable HTTP sin estado con `NodeStreamableHTTPServerTransport` de `@modelcontextprotocol/node@2.1.3` (`sessionIdGenerator: undefined`) en `http://127.0.0.1:18765/mcp` exigiendo `X-API-Key`, y probamos llamadas sin y con cabecera:

```bash
# 1. Sin credencial + --stored-auth-only (evita que CI quede bloqueado en OAuth interactivo)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --method tools/list --stored-auth-only --format json --quiet
echo "EXIT=$?"

# 2. Autenticar con --header e invocar una herramienta
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=10001 --tool-arg includeMeta=true \
  --format json --quiet
echo "EXIT=$?"
```

Omitir `X-API-Key` devuelve al instante `{"error":{"code":"auth_required","message":"Error POSTing to endpoint: {\"error\":\"Unauthorized\"}"}}` con código `3`; al añadir `--header` termina con `0`. Contra un puerto cerrado `http://127.0.0.1:19999/mcp` con `--connect-timeout 1500` devuelve `{"error":{"code":"unreachable","message":"fetch failed","cause":"connect ECONNREFUSED 127.0.0.1:19999"}}` y código `4`.

---

## 3. Bloquear esquemas incompatibles entre clientes con `--strict`

Un fallo habitual al desarrollar servidores MCP es que una herramienta funcione en Claude Code pero sea rechazada o pierda restricciones en clientes basados en un subconjunto OpenAPI de un solo `type`, como las declaraciones de función de Gemini.

`v2.21.0` añade `--strict` a `--method tools/list` para auditar la portabilidad de cada `inputSchema`. Al inyectar dos casos problemáticos en el servidor de pruebas, uno generó aviso y el otro bloqueó la ejecución:

1. **Unión con array en `type` (Warning, código `0`)**: escribir `z.union([z.string(), z.number()])` en Zod produce `"type": ["string", "number"]`. Al ejecutar `--strict`, stderr advierte:

```text
Warning: tool "bad_filter"
  Path: inputSchema.properties.filter
  Issue: `type` is an array (["string","number"]). This is legal JSON Schema, and some model providers recommend it for nullable fields, but it is less portable: a client that maps tool schemas onto a single-`type` dialect (such as the OpenAPI subset used for Gemini function declarations) may reject the tool or drop the constraint.
  Suggestion: Split it into `anyOf` branches, each with a single `type` — `{"anyOf": [{"type": "string"}, {"type": "number"}]}`.

0 errors, 1 warning across 1 tool.
```

2. **Esquema booleano desnudo (Error, código `6`)**: algunos JSON Schema escritos a mano declaran `"payload": true`. Al registrarlo con `fromJsonSchema` y lanzar `--strict`:

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./bad-schema-server.mjs \
  --method tools/list --strict --format json --quiet
echo "STRICT_EXIT=$?"
```

La salida incluye `schemaFindings` en el JSON, detalla ruta y corrección por stderr y detiene el proceso con **código de salida `6`**:

```text
Error: tool "broken_payload"
  Path: inputSchema.properties.payload
  Issue: Bare `true` used where a schema object is expected.
  Suggestion: Declare what the value actually is — e.g. `{"type": "object", "additionalProperties": true}` for a free-form object. That is a deliberate change of contract, not an equivalent rewrite: `true` accepts any JSON value at all.

1 error, 0 warnings across 1 tool.
{"error":{"code":"schema_unportable","message":"1 tool schema portability error found (--strict)."}}
STRICT_EXIT=6
```

Incluir `--method tools/list --strict` en cada PR detiene estos fallos específicos de cliente antes de fusionar.

---

## 4. Pruebas de carga y regresión en una línea con `--load`

Muchos equipos publican servidores MCP sin probar concurrencia y solo descubren saturación de pools o picos de latencia cuando varias sesiones de agentes llaman a la vez. Sin necesidad de programar handshakes JSON-RPC en k6, `--cli` en `v2.21.0` trae un generador de carga integrado.

Lanzamos 8 trabajadores concurrentes y 200 solicitudes contra el servidor Streamable HTTP local, guardando `./baseline.json` con umbral `p99 <= 200ms` y cero errores:

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 \
  --format json --quiet > ./baseline.json
```

Métricas reales obtenidas en este equipo (`EXIT=0`, extracto de campos clave):

```json
{
  "result": {
    "tool": "lookup_zip",
    "concurrency": 8,
    "requestLimit": 200,
    "requests": 200,
    "ok": 200,
    "toolErrors": 0,
    "errors": 0,
    "errorRate": 0,
    "elapsedMs": 490.27,
    "throughput": 407.94,
    "okThroughput": 407.94,
    "latencyMs": {
      "min": 12.48,
      "mean": 19.18,
      "p50": 16.82,
      "p90": 29.25,
      "p95": 30.92,
      "p99": 49.79,
      "p999": 51.98,
      "max": 51.98
    }
  }
}
```

Luego verificamos dos puertas de control. Al bajar `--load-max-p99` a `0.01`, falla de inmediato con código `10`:

```text
{"error":{"code":"load_p99_exceeded","message":"Load threshold exceeded: p99 latency 27.53ms is above --load-max-p99 0.01ms."}}
EXIT=10
```

Con `--load-baseline ./baseline.json --load-max-regression 50` (si cambian herramienta, concurrencia o total de peticiones sale con código `1`), stderr imprime la comparación por métrica:

```text
Baseline ./baseline.json: p50 16.82ms -> 18.77ms (+11.59% worse), p99 49.79ms -> 47.01ms (-5.58% worse), error rate 0% -> 0% (0 pts worse), ok throughput 407.94/s -> 377.68/s (+7.42% worse)
EXIT=0
```

Para servidores con varias operaciones, `--load-scenario <file>` permite mezclar por peso `tools/call`, `resources/read` y `prompts/get`, y `--load-churn` mide el coste de abrir y cerrar sesiones continuamente.

---

## 5. Tabla de códigos de salida CI y script listo para producción

Códigos contrastados directamente con el binario CLI `v2.21.0` (los marcados como «verificado» fueron provocados en vivo):

| Código | Constante | Condición |
| :--- | :--- | :--- |
| `0` | `OK` | Llamada, validación o prueba de carga correcta (verificado) |
| `1` | `USAGE` | Argumentos erróneos, opción desconocida, baseline incompatible o fallo inesperado (verificado) |
| `2` | `NO_APP` | `--app-info` no encontró interfaz MCP App asociada a la herramienta |
| `3` | `AUTH_REQUIRED` | El servidor devolvió 401/auth requerida bajo `--stored-auth-only` (verificado) |
| `4` | `UNREACHABLE` | Error DNS, conexión rechazada o `--connect-timeout` agotado (verificado) |
| `5` | `TOOL_ERROR` | La herramienta devolvió `isError: true` o no existe (verificado) |
| `6` | `SCHEMA_UNPORTABLE` | `--method tools/list --strict` halló errores de portabilidad de esquema (verificado) |
| `7` / `8` / `9` / `13` | `SKILL_*` | SEP-2640 `--verify` falló, quedó incompleto, sin digests (`9` exige `--require-digests`) o catálogo vacío |
| `10` | `LOAD_THRESHOLD_EXCEEDED` | `--load` superó límites de p50/p95/p99, tasa de error, throughput o regresión (verificado) |
| `11` | `RATE_LIMITED` | Límite de tasa del servidor |
| `12` | `FETCH_REFUSED` | El filtro SSRF integrado (`fetch_refused`) bloqueó una dirección privada o IPv6 especial |
| `14` | `SERVER_EXITED` | El subproceso stdio terminó de forma inesperada |
| `15` | `SERVER_CARD_CHECK_FAILED` | Falló la comprobación `--server-card` (SEP-2127) |

Siguiendo el enfoque de control en CI de [Una sola norma para dos herramientas: arquitectura SSOT de reutilización para AGENTS.md, Skills y MCP](/es/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/), este script encadena esquema, smoke y p99 en GitHub Actions:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Para servidores Streamable HTTP con auth; para stdio quita --header y usa TARGET=("$@")
TARGET="${1:?Usage: $0 <mcp-http-url>}"
: "${MCP_API_KEY:?MCP_API_KEY is required}"

export MCP_INSPECTOR_SECRET_STORE=memory
INSPECTOR=(npx --yes @modelcontextprotocol/inspector@2.21.0 --cli)

# 1. Puerta de portabilidad de esquema entre clientes (sale con 6 si hay Error)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/list --strict --format json --quiet >/dev/null

# 2. Smoke de herramienta principal (sale con 5 si devuelve isError:true)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=00501 --format json --quiet >/dev/null

# 3. Puerta ligera de concurrencia y p99 (sale con 10 si excede umbral)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 --format json --quiet
```

---

## 6. CLI experimental `mcpdo` y 4 límites comprobados en práctica

Además del modo `--cli` de un solo disparo, `v2.21.0` incluye el binario experimental `mcpdo`, respaldado por un demonio local para ejecutar `connect` una vez y lanzar múltiples comandos sin relanzar el servidor.

Antes de usarlo en consola o scripts, instálalo de forma global o añade `./node_modules/.bin` al `PATH` (también puedes envolver `npx` en una función shell). Arranca un demonio aislado con `eval "$(mcpdo private)"` y fija `--idle-timeout` para evitar procesos huérfanos:

```bash
# Opción A: instalación global (o local con export PATH="./node_modules/.bin:$PATH")
npm install -g @modelcontextprotocol/inspector@2.21.0

# Demonio privado para esta shell (solo exporta MCPDO_DAEMON_DIR y MCPDO_DAEMON_TOKEN)
eval "$(mcpdo private)"

# Nombra la conexión con la opción global --connection (abreviatura --conn; no existe --name ni --as)
mcpdo --connection demo-http connect \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --idle-timeout 60s --format json

# Reutilizar la conexión (key:=value también respeta los tipos de inputSchema)
mcpdo @demo-http tools/list --format json
mcpdo @demo-http tools/call lookup_zip zip:=00501 includeMeta:=true --format json

# Cerrar conexión y detener el demonio privado
mcpdo disconnect demo-http --plain
mcpdo daemon stop --plain
```

Tras ejecutar el flujo completo en un servidor Ubuntu sin entorno gráfico, conviene tener claros cuatro límites reales:

1. **No esperes latencias de milisegundos con `mcpdo`**: invocando el binario local directamente (sin sobrecoste de `npx`) contra un servidor Node HTTP ligero, `mcpdo @demo-http tools/call` tardó ~`510ms` frente a ~`771ms` de `--cli` en frío, porque cada llamada inicia igualmente un proceso CLI de Node. `mcpdo` compensa realmente con servidores stdio pesados en Python, Docker o con pools de base de datos que tardan 2–5 segundos en arrancar (como los servicios gestionados en [Proxy de carga diferida MCP y grupos de pestañas en Chrome](/es/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)) o depuración con suscripciones y Elicitation.
2. **`MCP_INSPECTOR_SECRET_STORE=memory` choca con OAuth en `mcpdo` sobre Linux headless**: sin `libsecret` ni GNOME Keyring, Inspector guarda tokens OAuth y `env` de stdio en texto plano en `~/.mcp-inspector/secrets.json` (`0600`). Usar `memory` es ideal en CI con `--cli`, pero en `mcpdo` dispara una advertencia: el demonio y el asistente de inicio de sesión OAuth son procesos distintos y el token en memoria no se comparte, provocando fallos al renovar credenciales. En entornos headless con OAuth usa modo `file` junto a `MCP_INSPECTOR_SECRET_KEY_FILE` (cifrado AES-256-GCM) o configura `keyring`.
3. **Las cabeceras estáticas no pasan al almacén de secretos**: los tokens OAuth y `env` de stdio sí se aíslan, pero las `headers` fijas escritas en `mcp.json` (como `X-API-Key`) permanecen en claro. En CI inyecta siempre claves mediante `--header` desde variables secretas.
4. **Versión mínima de Node y nombres de opción en `mcpdo connect`**: `v2.21.0` exige Node `^22.23.4 || ^24.22.1 || >=26.12.1`, por lo que las versiones antiguas de Ubuntu fallan al arrancar. Además, el alias solo acepta `--connection <name>` (`--conn`), nunca `--name` ni `--as`; si pasas argumentos al servidor stdio tras `--`, coloca `--connection` antes de `--`.

Para una comprobación puntual basta la Web UI. En cuanto un servidor MCP entra en desarrollo continuo en equipo, integrar `--cli` con `--strict`, smoke tests y `--load` en CI detecta regresiones mucho antes que probar a mano en el chat del agente.
