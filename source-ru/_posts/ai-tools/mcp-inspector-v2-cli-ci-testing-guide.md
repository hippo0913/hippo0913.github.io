---
title: "MCP Inspector v2 CLI: проверки, --strict и --load"
date: 2026-12-27 23:25:00
updated: 2026-12-27 23:25:00
tags:
  - MCP и интеграция инструментов
  - Инженерная практика
  - Hooks и автоматизация
categories:
  - Инструменты ИИ
description: "Практика @modelcontextprotocol/inspector 2.21.0: smoke stdio/HTTP, --strict, нагрузка --load, mcpdo и коды выхода для CI."
cover: /img/ai-tools/mcp-inspector-cli-ci-cover.webp
---

После написания MCP-сервера больше всего времени часто уходит на перезапуск Claude Code или Antigravity ради каждой правки и ручную проверку инструментов через чат. Ветка v1 пакета `@modelcontextprotocol/inspector` завершает поддержку 1 января 2027 года. Релиз `v2.21.0`, вышедший в конце декабря 2026 года, объединил Web UI, безголовый `--cli`, терминальный `--tui` и инструмент переиспользования соединений `mcpdo` в одном пакете для локальных проверок и CI.

На базе реальных замеров на Ubuntu Linux 6.8 с Node `v22.24.0`, `@modelcontextprotocol/inspector@2.21.0`, `@modelcontextprotocol/server@2.6.0` и `@modelcontextprotocol/node@2.1.3` разберём отличия от v1, smoke-тесты stdio и Streamable HTTP, проверку `--strict`, нагрузочные тесты `--load` и реальные ограничения `mcpdo`.

<!-- more -->

---

## 1. Поддержка v1 заканчивается: что изменилось в v2.21.0

Старая ветка v1 состояла из нескольких подпакетов, а финальные патчи безопасности выходят под тегом `v1-latest` до 1 января 2027 года. Перед переносом скриптов на `v2.21.0` сверьте ключевые изменения:

| Параметр | Старая ветка v1 | v2.21.0 (проверено) |
| :--- | :--- | :--- |
| Пакет и режимы | Раздельные подпакеты, фокус на Web UI | Единый `@modelcontextprotocol/inspector`: `--web` / `--cli` / `--tui` и `mcpdo` |
| Требования к Node | Мягче | Строго `^22.23.4 \|\| ^24.22.1 \|\| >=26.12.1` |
| Код выхода при ошибке | `isError: true` часто возвращал `0` | Отдельные ненулевые коды по классам ошибок (`5` ошибка инструмента, `3` auth и др.) |
| Конфигурация | `--config` смешивал чтение и запись | `--config` только для чтения; изменяемый каталог перенесён в `--catalog` (`~/.mcp-inspector/mcp.json`) |
| Переменная auth | `MCP_PROXY_AUTH_TOKEN` | Переименована в `MCP_INSPECTOR_API_TOKEN` (для Web/API; старое имя лишь fallback) |
| Новое для CI | Только базовые RPC-вызовы | Добавлены `--strict` для схем, `--load` для нагрузки и `--server-card` (SEP-2127) |

Чаще всего старые пайплайны ломаются в двух местах. Во-первых, строгие коды возврата: раньше инструмент с `isError: true` проходил CI без разбора JSON через `jq`, а в v2 процесс сразу завершается с кодом `5`. Во-вторых, разделение `--config` и `--catalog`: в CI передавайте `--config` для чтения `mcp.json` из репозитория — при отсутствии файла команда упадёт сразу и ничего не запишет на диск.

---

## 2. Smoke-тесты Stdio и Streamable HTTP

Перед подключением своего MCP-сервера к клиенту (по руководствам [MCP и MCP Apps в Google Antigravity](/ru/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) или [Официальная документация: подключение Claude Code к инструментам через MCP](/ru/2026/03/18/ai-tools/official-docs/mcp/)) быстрее сначала прогнать рукопожатие, типы аргументов и ошибки напрямую через `--cli`.

### 1. Локальный Stdio: автотипизация и коды выхода

Жёсткое правило синтаксиса: флаг режима (`--cli`, `--web`, `--tui`) должен стоять сразу после `mcp-inspector`, до целевой команды и опций.

Для проверки мы подняли минимальный stdio-сервер на `@modelcontextprotocol/server@2.6.0` с двумя инструментами: `lookup_zip` (строка `zip` и булево `includeMeta`) и `divide` (`isError: true` при делении на `0`). В проекте замените `./stdio-server.mjs` на свой скрипт запуска:

```bash
# 1. Получить список инструментов (--quiet убирает баннеры и stderr сервера для пайпов)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/list --format json --quiet

# 2. Типизация по inputSchema: 00501 остаётся строкой, true становится boolean
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=00501 --tool-arg includeMeta=true \
  --format json --quiet

# 3. Передать сырой JSON без приведения key=value через --tool-args-json (несовместим с --tool-arg)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-args-json '{"zip":"00501","includeMeta":false}' \
  --format json --quiet
```

Вторая команда возвращает реальный вывод ниже: индекс с ведущими нулями сохранился как строка, а `includeMeta` пришёл как `boolean`:

```json
{"result":{"content":[{"type":"text","text":"{\"zip\":\"00501\",\"zipType\":\"string\",\"includeMeta\":true,\"includeMetaType\":\"boolean\"}"}]}}
```

Вызов `divide(10, 0)` печатает ответ инструмента в stdout, структурированную ошибку в stderr и завершает процесс с кодом `5`:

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

Чтобы не зашивать команду запуска в скрипт, используйте read-only файл `ci-mcp.json` (формат `mcpServers`) и флаги `--config ./ci-mcp.json --server local-stdio` (проверено `EXIT=0`):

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

### 2. Удалённый Streamable HTTP: автоопределение и неинтерактивная авторизация

`v2.21.0` определяет транспорт по адресу: путь с суффиксом `/mcp` идёт по `http` (Streamable HTTP), `/sse` — по `sse`, а команда — по `stdio`. Флаг `--transport http` нужен только для нестандартных URL.

Мы запустили stateless-сервер Streamable HTTP на `NodeStreamableHTTPServerTransport` из `@modelcontextprotocol/node@2.1.3` (`sessionIdGenerator: undefined`) по адресу `http://127.0.0.1:18765/mcp` с проверкой `X-API-Key` и проверили оба сценария:

```bash
# 1. Без ключа + --stored-auth-only (защита от зависания CI на интерактивном OAuth)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --method tools/list --stored-auth-only --format json --quiet
echo "EXIT=$?"

# 2. Авторизация через --header и вызов инструмента
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=10001 --tool-arg includeMeta=true \
  --format json --quiet
echo "EXIT=$?"
```

Без `X-API-Key` сразу возвращается `{"error":{"code":"auth_required","message":"Error POSTing to endpoint: {\"error\":\"Unauthorized\"}"}}` с кодом `3`, а с `--header` — код `0`. Запрос на закрытый порт `http://127.0.0.1:19999/mcp` с `--connect-timeout 1500` выдаёт `{"error":{"code":"unreachable","message":"fetch failed","cause":"connect ECONNREFUSED 127.0.0.1:19999"}}` и код `4`.

---

## 3. Перехват несовместимых схем через `--strict`

Частая проблема MCP-серверов: инструмент без ошибок регистрируется в Claude Code, но отклоняется или теряет ограничения в клиентах с OpenAPI-подмножеством одного `type` (например, в объявлениях функций Gemini).

В `v2.21.0` опция `--strict` для `--method tools/list` проверяет переносимость каждого `inputSchema`. Два специально добавленных проблемных случая дали предупреждение и жёсткую блокировку:

1. **Массив типов (Warning, код `0`)**: `z.union([z.string(), z.number()])` в Zod сериализуется в `"type": ["string", "number"]`. Под `--strict` в stderr выводится предупреждение:

```text
Warning: tool "bad_filter"
  Path: inputSchema.properties.filter
  Issue: `type` is an array (["string","number"]). This is legal JSON Schema, and some model providers recommend it for nullable fields, but it is less portable: a client that maps tool schemas onto a single-`type` dialect (such as the OpenAPI subset used for Gemini function declarations) may reject the tool or drop the constraint.
  Suggestion: Split it into `anyOf` branches, each with a single `type` — `{"anyOf": [{"type": "string"}, {"type": "number"}]}`.

0 errors, 1 warning across 1 tool.
```

2. **Голая булева схема (Error, код `6`)**: в ручном JSON Schema иногда пишут `"payload": true`. После регистрации через `fromJsonSchema` и запуска `--strict`:

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./bad-schema-server.mjs \
  --method tools/list --strict --format json --quiet
echo "STRICT_EXIT=$?"
```

CLI добавляет массив `schemaFindings` в JSON, печатает путь и совет по исправлению в stderr и останавливается с **кодом выхода `6`**:

```text
Error: tool "broken_payload"
  Path: inputSchema.properties.payload
  Issue: Bare `true` used where a schema object is expected.
  Suggestion: Declare what the value actually is — e.g. `{"type": "object", "additionalProperties": true}` for a free-form object. That is a deliberate change of contract, not an equivalent rewrite: `true` accepts any JSON value at all.

1 error, 0 warnings across 1 tool.
{"error":{"code":"schema_unportable","message":"1 tool schema portability error found (--strict)."}}
STRICT_EXIT=6
```

Добавление `--method tools/list --strict` в проверки PR отсекает такие ошибки ещё до слияния.

---

## 4. Нагрузочный тест и регрессионный гейт одной командой `--load`

Многие команды выкатывают MCP-сервер без проверки под нагрузкой и сталкиваются с нехваткой соединений или скачками задержек, когда к нему одновременно обращаются десятки сессий агентов. В `v2.21.0` генератор нагрузки встроен прямо в `--cli`, без самописных сценариев k6.

Запускаем 8 конкурентных воркеров на 200 запросов к локальному stateless Streamable HTTP серверу, сохраняем `./baseline.json` и задаём пороги `p99 <= 200ms` и ноль ошибок:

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

Фактические метрики на тестовом узле (`EXIT=0`, выдержка основных полей):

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

Проверяем два срабатывания гейта. Снижение `--load-max-p99` до `0.01` немедленно завершает запуск с кодом `10`:

```text
{"error":{"code":"load_p99_exceeded","message":"Load threshold exceeded: p99 latency 27.53ms is above --load-max-p99 0.01ms."}}
EXIT=10
```

При передаче `--load-baseline ./baseline.json --load-max-regression 50` (параметры запуска должны совпадать с базой, иначе код `1`) в stderr выводится сравнение по каждой метрике:

```text
Baseline ./baseline.json: p50 16.82ms -> 18.77ms (+11.59% worse), p99 49.79ms -> 47.01ms (-5.58% worse), error rate 0% -> 0% (0 pts worse), ok throughput 407.94/s -> 377.68/s (+7.42% worse)
EXIT=0
```

Для серверов с несколькими эндпоинтами `--load-scenario <file>` задаёт взвешенную смесь `tools/call`, `resources/read` и `prompts/get`, а `--load-churn` нагружает частые переподключения.

---

## 5. Справочник кодов выхода CI и готовый скрипт гейта

Коды сверены напрямую по сборке CLI `v2.21.0` (пометкой «проверено» отмечены воспроизведённые выше случаи):

| Код | Константа | Условие |
| :--- | :--- | :--- |
| `0` | `OK` | Вызов, проверка или нагрузка пройдены (проверено) |
| `1` | `USAGE` | Неверные аргументы, неизвестный флаг, несовпадение baseline или сбой (проверено) |
| `2` | `NO_APP` | `--app-info` не нашёл UI MCP App у инструмента |
| `3` | `AUTH_REQUIRED` | Сервер вернул 401/требует вход при `--stored-auth-only` (проверено) |
| `4` | `UNREACHABLE` | Ошибка DNS, отказ соединения или превышен `--connect-timeout` (проверено) |
| `5` | `TOOL_ERROR` | Инструмент вернул `isError: true` или не найден (проверено) |
| `6` | `SCHEMA_UNPORTABLE` | `--method tools/list --strict` нашёл ошибки переносимости схемы (проверено) |
| `7` / `8` / `9` / `13` | `SKILL_*` | SEP-2640 `--verify`: ошибка, неполная проверка, нет дайджестов (`9` с `--require-digests`) или пусто |
| `10` | `LOAD_THRESHOLD_EXCEEDED` | `--load` превысил пороги p50/p95/p99, ошибок, RPS или регрессии (проверено) |
| `11` | `RATE_LIMITED` | Ограничение частоты запросов сервером |
| `12` | `FETCH_REFUSED` | Встроенная защита SSRF (`fetch_refused`) заблокировала внутренний или особый IPv6-адрес |
| `14` | `SERVER_EXITED` | Неожиданное завершение дочернего stdio-процесса |
| `15` | `SERVER_CARD_CHECK_FAILED` | Ошибка проверки `--server-card` (SEP-2127) |

В духе CI-контроля из статьи [SSOT для Claude Code и Antigravity: AGENTS.md, Skills и MCP](/ru/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) этот скрипт объединяет проверку схем, smoke и p99 в GitHub Actions:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Для Streamable HTTP с авторизацией; для stdio уберите --header и используйте TARGET=("$@")
TARGET="${1:?Usage: $0 <mcp-http-url>}"
: "${MCP_API_KEY:?MCP_API_KEY is required}"

export MCP_INSPECTOR_SECRET_STORE=memory
INSPECTOR=(npx --yes @modelcontextprotocol/inspector@2.21.0 --cli)

# 1. Гейт переносимости схем между клиентами (код 6 при ошибках)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/list --strict --format json --quiet >/dev/null

# 2. Smoke-тест основного инструмента (код 5 при isError:true)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=00501 --format json --quiet >/dev/null

# 3. Лёгкий нагрузочный гейт по p99 и ошибкам (код 10 при превышении)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 --format json --quiet
```

---

## 6. Экспериментальный CLI `mcpdo` и 4 практических ограничения

Помимо разового `--cli`, в пакете `v2.21.0` поставляется экспериментальный бинарник `mcpdo` с фоновым локальным демоном: достаточно выполнить `connect` один раз и дальше гонять серию команд без перезапуска сервера.

Перед запуском установите пакет глобально или добавьте `./node_modules/.bin` в `PATH` (либо оберните `npx` в shell-функцию). Изолируйте демона через `eval "$(mcpdo private)"` и задайте `--idle-timeout`, чтобы не оставлять висящих процессов:

```bash
# Вариант A: глобальная установка (или локально с export PATH="./node_modules/.bin:$PATH")
npm install -g @modelcontextprotocol/inspector@2.21.0

# Изолированный демон для текущего shell (экспортирует только MCPDO_DAEMON_DIR и MCPDO_DAEMON_TOKEN)
eval "$(mcpdo private)"

# Имя соединения задаётся глобальным --connection (коротко --conn; флагов --name и --as нет)
mcpdo --connection demo-http connect \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --idle-timeout 60s --format json

# Повторные вызовы по открытому соединению (key:=value также типизируется по inputSchema)
mcpdo @demo-http tools/list --format json
mcpdo @demo-http tools/call lookup_zip zip:=00501 includeMeta:=true --format json

# Закрытие соединения и остановка демона
mcpdo disconnect demo-http --plain
mcpdo daemon stop --plain
```

По итогам полного прогона на безголовой Ubuntu проявились четыре важных ограничения:

1. **Не ждите от `mcpdo` миллисекундных RPC-вызовов**: при прямом вызове локального бинарника (без накладных `npx`) к лёгкому Node HTTP-серверу `mcpdo @demo-http tools/call` занял ~`510ms` против ~`771ms` у холодного `--cli` — каждый вызов всё равно поднимает процесс Node CLI. Реальную экономию `mcpdo` даёт на тяжёлых stdio-серверах (Python, Docker или прогрев пулов БД по 2–5 секунд, как в [Ленивый прокси MCP и группы вкладок Chrome](/ru/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)) либо в сессиях с подписками и Elicitation.
2. **`MCP_INSPECTOR_SECRET_STORE=memory` конфликтует с OAuth в `mcpdo` на headless Linux**: без `libsecret` или GNOME Keyring токены OAuth и `env` для stdio сохраняются в открытый `~/.mcp-inspector/secrets.json` (`0600`). Режим `memory` идеален для разового `--cli` в CI, но в `mcpdo` вызывает предупреждение: демон и помощник OAuth работают в разных процессах, поэтому токены в памяти не передаются и обновление падает. Для headless с OAuth используйте `file` вместе с `MCP_INSPECTOR_SECRET_KEY_FILE` (шифрование AES-256-GCM) или настройте `keyring`.
3. **Статические заголовки не переносятся в хранилище секретов**: OAuth-токены и `env` для stdio изолируются, а статические `headers` в `mcp.json` (например, `X-API-Key`) остаются в файле открытым текстом. В CI всегда пробрасывайте ключи через `--header` из секретов окружения.
4. **Нижняя граница Node и имена флагов `mcpdo connect`**: `v2.21.0` требует Node `^22.23.4 || ^24.22.1 || >=26.12.1`, поэтому старый системный Node в Ubuntu упадёт сразу. Для имени соединения работает только `--connection <name>` (`--conn`), а не `--name` или `--as`; при передаче аргументов stdio-серверу после `--` ставьте `--connection` до `--`.

Для разовой проверки ответа инструмента хватит Web UI. Но если MCP-сервер развивается командой, подключение `--cli` с `--strict`, smoke-тестами и `--load` в CI ловит регрессии гораздо быстрее и надёжнее ручных диалогов с агентом.
