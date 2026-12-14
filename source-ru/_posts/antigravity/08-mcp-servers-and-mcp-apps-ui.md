---
title: "MCP и MCP Apps в AGY: agy mcp, ленивая загрузка и ui://"
date: 2026-11-28 18:50:00
updated: 2026-11-28 18:50:00
tags:
  - Antigravity
  - Gemini
  - MCP и интеграция инструментов
categories:
  - Практика Antigravity
series: antigravity
series_index: 8
description: "Практика MCP в Antigravity: Stdio и Streamable HTTP (без /sse), команды agy mcp, ленивая загрузка схем и отладка встроенных интерфейсов ui://."
cover: /img/antigravity/08-mcp-apps-cover.webp
---

**MCP в Google Antigravity (`mcp_config.json`)** подключает к агенту внешние инструменты — Jira, базы данных, поиск документации, отладку браузера — по протоколам Stdio и Streamable HTTP, а **MCP Apps (`ui://`)** позволяют серверу рендерить интерактивные доски и формы прямо внутри изолированного iframe.

В повседневной работе интеграция MCP обычно спотыкается о три вещи:

1. **Удалённый сервер не подключается**: взяли адрес `/sse` из старой документации — и рукопожатие падает;
2. **Контекст резко дорожает**: подключили 3–4 сервера (`chrome-devtools`, `memory`, `context7`), и ещё до первой строчки кода пропали 15–20 тысяч токенов;
3. **Текстовый вывод неудобен для интерактива**: списки задач, канбан-доски и схемы таблиц вываливаются сотнями строк Markdown, и ради смены одного статуса приходится снова просить модель.

Ниже — разбор на базе `agy v1.5.19` и спецификаций `mcp_servers.md` / `mcp-app-development`: строгий порядок флагов `agy mcp`, экономия токенов через Lazy Loading и отладка `ui://` (о проксировании тяжёлых MCP-серверов читайте в [Инженерная практика #2: ленивый MCP-прокси](/ru/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/), об установке и типовых ошибках — в [FAQ по практике Antigravity](/ru/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)).

<!-- more -->

![Транспортная архитектура MCP и механизм обмена изолированного iframe MCP Apps ui://](/img/antigravity/08-mcp-and-apps-map.webp)

---

## 1. Где хранится конфиг MCP, два транспорта и ловушка `/sse`

В Antigravity все MCP-серверы описываются в `mcp_config.json` на двух уровнях:

| Расположение | Область действия | Пространство имён и переменные | Сценарий |
| :--- | :--- | :--- | :--- |
| `~/.gemini/config/mcp_config.json` | Глобально, активно во всех сессиях | Имя сервера без префикса | Личные базовые инструменты (документация, память, браузер) |
| `plugins/<name>/mcp_config.json` | Включается/выключается вместе с плагином | Автопрефикс `<plugin>_<server>`; работают `${PLUGIN_ROOT}` и `${PLUGIN_DATA}` | Командные инструменты и MCP Apps со своим UI |

### 1. Поддерживаются только два транспорта: Stdio и Streamable HTTP

Пример стандартного `mcp_config.json`:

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

Схема обоих транспортов максимально лаконична:

- Stdio (локальный процесс) — Language Server напрямую запускает исполняемый файл или скрипт и общается через stdin/stdout. Обязательно поле `command`, опциональны `args` (массив строк) и `env` (объект переменных окружения).
- Streamable HTTP (удалённый сервер) — соответствует спецификации MCP 2025-03-26; достаточно указать `url` (для обратной совместимости также распознаётся старый ключ `serverUrl`).

{% note warning %}
**Частая ошибка: устаревший HTTP+SSE (MCP spec 2024-11-05) не поддерживается**
Многие старые open-source MCP-серверы по умолчанию отдают эндпоинт `/sse`. Antigravity **не поддерживает** старый транспорт HTTP+SSE — указание `/sse` в `url` сразу приведёт к ошибке подключения. Нужен Streamable HTTP эндпоинт (обычно `/mcp`). Если внешний сервер умеет только старый SSE и обновить его нельзя, оберните его через Stdio-мост вроде `mcp-remote`:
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

### 2. Управление через `agy mcp`: строгий порядок аргументов

Чтобы не редактировать JSON руками, используйте 5 подкоманд `agy mcp`: `add`, `remove`, `list`, `enable`, `disable`.

В `agy mcp add --help` есть жёсткое правило: **все флаги (`-e`/`--env`, `-H`/`--header`, `-t`/`--type`) обязаны стоять ДО `<name>`**. Если по привычке поставить `-e` или `-H` после имени сервера, команда завершится ошибкой.

Ещё два полезных нюанса:
- если целевой аргумент начинается с `http://` или `https://`, CLI сам определит тип `http`, флаг `-t http` можно не писать;
- если команда Stdio или её аргументы начинаются с `-`, поставьте `--` между `<name>` и командой, чтобы CLI не принял их за собственные флаги.

Три типовые команды:

```bash
# 1. Локальный Stdio: запуск MCP для файловой системы через npx
agy mcp add fs npx -y @modelcontextprotocol/server-filesystem /work

# 2. Удалённый Streamable HTTP: -H строго перед <name>, https определяется как http автоматически
agy mcp add -H "Authorization: Bearer YOUR_TOKEN" api https://example.com/mcp

# 3. Контейнерный Stdio с env: -e впереди, а -- отделяет флаг -i команды docker
agy mcp add -e GITHUB_TOKEN=ghp_xxx gh -- docker run -i ghcr.io/github/mcp
```

После добавления проверяйте статус через `agy mcp list`, а временно ненужные серверы выключайте командой `agy mcp disable <name>`, не удаляя конфиг. В графическом клиенте список серверов и инструментов доступен в **Additional Options (...) > MCP Servers**.

---

## 2. Ленивая загрузка (Lazy Loading): схемы инструментов не съедают контекст

В 3-й статье мы уже упоминали проблему раздувания System Prompt при большом числе MCP-серверов.

Замерим реальный объём JSON Schema на диске в `<appDataDir>/mcp/` для 4 обычных серверов на моей машине:

| MCP Server | Файлов на диске | Суммарный размер схем | Типовые инструменты |
| :--- | :--- | :--- | :--- |
| `chrome-devtools` | 38 JSON | 38 281 B | `new_page`, `take_snapshot`, `list_network_requests`, `evaluate_script` и др. |
| `context7` | 3 (включая `instructions.md`) | 10 047 B | `resolve-library-id`, `query-docs` |
| `memory` | 9 JSON | 8 237 B | `create_entities`, `search_nodes`, `read_graph` и др. |
| `jira-internal` | 2 JSON | 8 209 B | `jira_get_issue`, `jira_search` |

Всего 4 сервера — и уже **64 774 байта** описаний инструментов (~16–20 тысяч токенов). В Eager-режиме даже ради правки одной строки shell-скрипта каждый первый ход тащил бы за собой почти 20 тысяч токенов документации по инструментам, а при десятке серверов окно быстро забилось бы одними схемами.

Antigravity решает это через **Lazy Loading по умолчанию**:

1. На старте только каталог имён — в System Prompt попадают лишь названия серверов и перечень имён их инструментов (несколько сотен токенов), без детальных JSON Schema;
2. Полные схемы кешируются на диске — описания параметров и опциональный `instructions.md` лежат в `<appDataDir>/mcp/<serverName>/<toolName>.json`;
3. Чтение прямо перед вызовом — когда модель решает применить конкретный инструмент, она сперва читает его `<toolName>.json` через `read_file`, а затем вызывает встроенный `call_mcp_tool` (для ресурсов — `list_resources` / `read_resource`).

Хорошая привычка в дополнение к этому: **базовые ежедневные инструменты держите глобально, а редкие и проектные MCP упаковывайте в плагины**. Плагинные серверы получают автопрефикс `<plugin>_<server>` без конфликтов имён, а выключенный плагин полностью исчезает даже из каталога имён в промпте.

{% note info %}
**Важное различие: ленивая загрузка схем ≠ ленивый запуск процессов/контейнеров**
Встроенный Lazy Loading экономит **токены контекста** (откладывает чтение JSON Schema), но сами локальные процессы и Docker-контейнеры из `mcp_config.json` по умолчанию всё равно стартуют вместе с сессией. Если вы используете тяжёлые MCP вроде Chrome DevTools или контейнера Jira и хотите поднимать их только при первом `tools/call`, смотрите [Ленивый MCP-прокси и группировка вкладок Chrome](/ru/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/).
{% endnote %}

![Практика команд agy mcp и шпаргалка по горячему обновлению плагинных MCP](/img/antigravity/08-mcp-cli-demo.webp)

---

## 3. MCP Apps (SEP-1865): добавляем к инструментам интерактивный интерфейс `ui://`

Обычный MCP-инструмент отдаёт только текст или JSON, а модель пересказывает его в чате. Для канбан-досок, визуальных диффов, фильтров логов и форм редактирования чисто текстовый интерфейс слишком медленный.

Antigravity поддерживает **MCP Apps (SEP-1865, `@modelcontextprotocol/ext-apps`)** плюс несколько расширений хоста, позволяя MCP-серверу отдавать полноценный интерактивный UI.

### 1. Как устроен цикл работы

MCP App состоит из серверной и фронтенд-части:

- **Сервер** регистрирует на том же MCP-сервере ресурс со схемой `ui://` и строгим MIME-типом `text/html;profile=mcp-app`;
- **Инструмент** ссылается на него в `_meta.ui.resourceUri` (старый плоский ключ `_meta["ui/resourceUri"]` тоже поддерживается; если URI не начинается с `ui://`, хост отбрасывает UI-метаданные целиком);
- **Хост** при вызове инструмента (или открытии точки входа) **в реальном времени запрашивает** HTML-документ по `ui://` (лимит **10 MiB**, **никогда не записывается в историю диалога**), рендерит его в изолированном `iframe` с собственным origin и связывает по двустороннему JSON-RPC через `postMessage`.

Полный цикл взаимодействия:

{% mermaid %}
sequenceDiagram
    autonumber
    participant M as Модель / точка входа
    participant H as Хост Antigravity (LS + UI)
    participant S as MCP Server
    participant F as Изолированный iframe (ui:// App)

    M->>H: Вызов инструмента с _meta.ui.resourceUri (или клик по входу с {})
    H->>S: tools/call (выполнение инструмента)
    H->>S: resources/read (живая загрузка ui:// HTML <= 10 MiB, вне истории)
    S-->>H: Возврат content + structuredContent и HTML
    H->>F: Рендер iframe с отдельным origin
    F->>H: app.connect() (ui/initialize + initialized)
    H-->>F: Передача hostCapabilities и hostContext (тема / CSS-переменные)
    H-->>F: Отправка ontoolinput (вход) и ontoolresult (результат <= 1 MiB)
    Note over F: Пользователь меняет статус / подгружает большие данные в UI
    F->>H: app.callServerTool() (<= 4 параллельно, вызов app-only инструмента)
    H->>S: Проксирование tools/call на тот же сервер
    S-->>F: Возврат свежих данных или подтверждения сохранения
    F->>H: app.updateModelContext() / sendMessage()
    H-->>M: Капсула контекста к следующему сообщению / запуск модели
{% endmermaid %}

### 2. Код на сервере и три точки отображения в хосте

Пример в стиле Python FastMCP показывает вместе встроенную карточку, боковую панель, глобальную страницу и приватный колбэк для UI:

```python
APP_URI = "ui://tasks/app.html"

# 1. Встраивание только в ленту диалога
INLINE = {"ui": {"resourceUri": APP_URI}}

# 2. Подключение в боковое меню "+" и в левую глобальную навигацию
PANE = {
    "ui": {"resourceUri": APP_URI},
    "com.google.antigravity/ui": {
        "entrypoints": [
            {"type": "aux_pane", "title": "Tasks"},
            {"type": "global", "title": "Tasks"},
        ]
    },
}

# 3. Доступен только фронтенду UI, полностью скрыт от модели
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

Различия трёх точек входа критичны для защитного кода во фронтенде:

| Тип входа | Настройка | Размеры и поведение | Частые ловушки |
| :--- | :--- | :--- | :--- |
| **В ленте чата (`inline`)** | Только `_meta.ui.resourceUri` | Включён auto-resize: старт `150px`, рост до `800px` | Хорош для разовой карточки результата, тесен для многоколоночных панелей |
| **Боковая панель (`aux_pane`)** | `com.google.antigravity/ui.entrypoints` → `aux_pane` | Открывается из меню `+`, занимает всю панель; повторный вызов инструмента моделью **обновляет открытую панель** | Идеален для «UI, управляемого агентом»; инструмент обязан иметь `resourceUri`, иначе entrypoint игнорируется |
| **Глобальная страница (`global`)** | `com.google.antigravity/ui.entrypoints` → `global` | Открывается на всю область из левого сайдбара | **Нет текущей сессии**: хост не выдаёт `message` и `updateModelContext`, соответствующие кнопки нужно скрывать по capabilities |

{% note info %}
**Скрытое правило запуска через entrypoints**: когда пользователь открывает MCP App из меню `+` или левого сайдбара, хост вызывает связанный инструмент с **пустым объектом `{}`**. Все параметры такого инструмента обязаны быть опциональными, а на `{}` он должен отдавать рабочий вид по умолчанию без ошибки валидации.
{% endnote %}

### 3. Видимость (`visibility`), лимит истории 1 MiB и разделение ответа

При проектировании инструментов для MCP App заложите три границы заранее:

1. Видимость (`visibility`): принимает `["model"]`, `["app"]` или оба значения (по умолчанию — оба). Операции сохранения состояния, пагинации и догрузки деталей помечайте `["app"]` — так они не засоряют список инструментов модели и защищены от случайного вызова LLM; и наоборот, инструмент без `"app"` хост не даст вызвать из iframe.
2. Разделение ответа: заполняйте одновременно `content` (короткая текстовая выжимка для модели) и `structuredContent` (структурированные данные для рендера UI). Учтите границу: **модель читает `content`, а приложение получает весь `CallToolResult`** — не кладите в ответ секреты, которые не должны попасть к модели.
3. Лимит результата в истории — 1 MiB: один `CallToolResult` в траектории Antigravity ограничен **1 MiB**. При превышении фронтенд получит `ontoolinput`, но не получит `ontoolresult`. Для больших таблиц и длинных логов основной инструмент должен отдавать краткую сводку и ID выборки, а полные данные UI пусть подгружает асинхронно через `visibility: ["app"]`.

### 4. Фронтенд SDK, возможности хоста и расширения AGY

Не реализуйте `window.postMessage` руками — официальный SDK `@modelcontextprotocol/ext-apps` (`App` для Vanilla JS или `useApp` / `useHostStyles` из `@modelcontextprotocol/ext-apps/react`) уже закрывает рукопожатие, согласование версий, `ping`, автоподстройку высоты и валидацию сообщений.

Поскольку CSP по умолчанию блокирует любые внешние скрипты и стили, собирайте UI в **один самодостаточный HTML-файл** (удобнее всего через Vite + `vite-plugin-singlefile` либо `esbuild --bundle`). Главная заповедь инициализации: **сначала подпишитесь на колбэки, и только потом вызывайте `connect()`**:

```ts
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'Tasks', version: '1.0.0' }, {});

// Регистрировать строго до connect(), иначе стартовые вход и результат потеряются сразу после рукопожатия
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

Для согласования с темой хост передаёт стандартные CSS-переменные через `hostContext.styles.variables` (`--color-background-*`, `--color-text-*`, `--color-border-*`, `--color-ring-*`, `--font-sans`). **Всегда пишите fallback внутри `var(...)`** (отсутствующие токены не передаются) и вызывайте `applyHostStyleVariables` повторно в `onhostcontextchanged`, иначе при переключении светлой/тёмной темы цвета разъедутся.

После `connect()` проверяйте `app.getHostCapabilities()`, чтобы скрывать недоступные действия:

| Метод SDK / расширение | Требуемая capability | Поведение и ограничения в Antigravity |
| :--- | :--- | :--- |
| `app.callServerTool()` | `serverTools` | Вызывает только включённые инструменты своего сервера с `"app"` в `visibility`; **максимум 4 параллельных запроса на App**, при закрытии/перезагрузке запросы прерываются |
| `app.sendMessage()` | `message` | Только текст; по умолчанию в текущую сессию; с `_meta: {"com.google.antigravity/message": {"target": "new"}}` запускает новую фоновую сессию в том же проекте и возвращает `conversationId` |
| `app.updateModelContext()` | `updateModelContext` | Обновляет прикрепляемый контекст (`text` / `resource_link`, пустой `content` очищает), показывается как **капсула контекста** в следующем сообщении; вызывать только по действию пользователя |
| `app.openLink()` | `openLinks` | Только `http` / `https`, открывается во внешнем браузере |
| `com.google.antigravity/toggle-aux-pane` | Не объявляется (расширение AGY) | Вызывается через `app.request()` с `{"tabType": "fileView", "uri": "file:///..."}` для открытия файла проекта в боковой панели; при ошибке возвращает `{"isError": true}`, в других хостах — `-32601` |

Поскольку SDK отфильтровывает неизвестные ключи capabilities, `toggle-aux-pane` вызывайте напрямую через `app.request()` с обработкой кода `-32601`:

```ts
const result = await app.request(
  {
    method: 'com.google.antigravity/toggle-aux-pane',
    params: { tabType: 'fileView', uri: 'file:///path/to/file.ts' },
  },
  z.object({ isError: z.boolean().optional() }).passthrough(),
);
```

### 5. Изоляция, отсутствие Teardown-событий и строгий CSP

Три особенности жизненного цикла, на которых обжигаются разработчики браузерных расширений и WebView:

1. Не полагайтесь на браузерное хранилище. Каждый экземпляр крутится в изолированном iframe со свежим origin: `localStorage`, `IndexedDB` и cookie либо недоступны, либо очищаются при закрытии и не разделяются между вкладками.
2. AGY не отправляет `ui/resource-teardown`. Перед закрытием, переключением или перезагрузкой iframe **фронтенд не получает предупреждения**, а активные `tools/call` обрываются. Не откладывайте сохранение до закрытия — фиксируйте каждое изменение пользователя сразу на сервере через `app.callServerTool()`.
3. Политика CSP по умолчанию — `default-src 'none'`. Разрешены только встроенные `<script>`/`<style>` и `data:`/`blob:` для картинок, шрифтов и медиа; любые внешние `fetch`, WebSocket, вложенные iframe и отправка форм блокируются. Если внешние источники действительно нужны, укажите **чистые origin** в `_meta.ui.csp` ресурса `ui://` (допустимы поддомены `*.` и порты; любые пути, кавычки или ключевые слова приводят к тихому отбрасыванию правила):
   - `resourceDomains` — внешние скрипты, стили, изображения, шрифты, медиа;
   - `connectDomains` — `fetch`, XHR, WebSocket;
   - `frameDomains` — вложенные iframe;
   - `baseUriDomains` — `<base href>`.

   Тем не менее всё, что можно сделать через свой сервер по `app.callServerTool()`, лучше делать именно там, не открывая `connectDomains`: у сервера уже есть креды, а все операции остаются в аудите MCP.

---

## 4. Упаковка в плагин, горячий рестарт одного сервера и таблица отладки

Упаковка собственного MCP-сервера или MCP App в плагин — самый удобный путь и для локальной отладки, и для раздачи команде. Положите папку в `~/.gemini/config/plugins/<name>/` — Antigravity подхватит её автоматически без отдельной регистрации:

```text
~/.gemini/config/plugins/tasks/
├── plugin.json       # Обязательно: {"name": "tasks", "description": "..."}
├── mcp_config.json   # Конфигурация MCP-сервера внутри плагина
├── bin/tasks-server  # Исполняемый файл или стартовый скрипт сервера
└── assets/logo.svg   # Опциональная иконка
```

В `mcp_config.json` используйте встроенные плейсхолдеры `${PLUGIN_ROOT}` (корень плагина) и `${PLUGIN_DATA}` (постоянная директория данных плагина), чтобы избавиться от абсолютных путей:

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

Помните про пространство имён: при имени плагина `tasks` и ключе сервера `tasks` итоговое зарегистрированное имя в рантайме будет `tasks_tasks` (`<plugin>_<server>`) — именно его нужно указывать в логах и RPC.

### 1. Обновление без перезапуска клиента: точечный рестарт и быстрая итерация UI

Новый плагин обнаруживается сам, но уже запущенный процесс сервера продолжает работать на старом коде. Вместо перезапуска всего клиента (или клика в **MCP Servers**) можно точечно перезапустить один сервер через RPC `RefreshMcpServers` локального Language Server:

```bash
curl -sf -H "Content-Type: application/json" \
  -H "x-codeium-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" \
  -d '{"serverName": "tasks_tasks"}' \
  "http://${ANTIGRAVITY_LS_ADDRESS:-localhost:5387}/exa.language_server_pb.LanguageServerService/RefreshMcpServers"
```

Для итерации по фронтенду всё ещё проще: поскольку `ui://` HTML запрашивается заново при каждом открытии, научите сервер читать путь к локальному бандлу из переменной окружения (например, `TASKS_APP_HTML`). Пересобрали однофайловый HTML, закрыли и снова открыли панель — свежий интерфейс загрузится без перезапуска MCP-процесса.

### 2. Быстрая диагностика проблем MCP Apps

| Симптом | Типичная причина | Что проверить | Как исправить |
| :--- | :--- | :--- | :--- |
| Ошибка сразу при открытии, UI не показывается | Неверный MIME, превышен размер или не объявлена capability | MIME строго `text/html;profile=mcp-app`, непустой текст `< 10 MiB`, у сервера объявлено `resources` | Исправить MIME и capability, уменьшить объём бандла |
| Белый экран | `app.connect()` не вызван / упал, либо скрипт заблокирован CSP | Логи консоли на ошибки CSP или внешние JS/CSS | Собрать единый HTML через `vite-plugin-singlefile` или добавить чистый origin в `resourceDomains` |
| Показываются входные параметры, но нет данных | Ответ превысил `1 MiB` или колбэк зарегистрирован после `connect()` | Размер `CallToolResult` и порядок регистрации `ontoolresult` | Сначала навесить все `on*`, затем `await app.connect()`; тяжёлые данные догружать через `["app"]` |
| `tools/call` из UI падает или кнопки не работают | Нет `"app"` в `visibility`, вызов чужого сервера, `> 4` параллельных запросов или страница `global` | `visibility`, совпадение сервера, число запросов и `app.getHostCapabilities()` | Добавить `"app"`, ограничить параллельность ≤ 4, на `global` скрыть кнопки `message`/`updateModelContext` |
| Ломаются цвета при смене темы | Переменные применены только при монтировании без подписки на изменения | Привязку `onhostcontextchanged` и fallback в CSS `var(...)` | Повторно вызывать `applyHostStyleVariables` в `onhostcontextchanged` (`useHostStyles` в React) |

О том, как собрать MCP-сервер, Rules, Skills и Hooks в единый командный плагин с `plugin.json`, валидацией и наследованием в монорепозитории, поговорим в следующей статье.

---

## Навигация по серии

- Содержание: [Практические заметки по Google Antigravity (AGY) · Содержание](/ru/2026/11/28/antigravity/antigravity-series-index/)
- Предыдущая статья: [Hooks в AGY: `hooks.json`, перехват событий и `overwrite`](/ru/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)
- Следующая статья: [Plugins и командный шаринг в AGY: `plugin.json` и наследование](/ru/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/)
