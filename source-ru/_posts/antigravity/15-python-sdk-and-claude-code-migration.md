---
title: "Python SDK Antigravity и полная миграция с Claude Code"
date: 2026-11-28 20:00:00
updated: 2026-11-28 20:00:00
tags:
  - Antigravity
  - Gemini
  - Инженерная практика
categories:
  - Практика Antigravity
series: antigravity
series_index: 15
description: "Асинхронный Python SDK google-antigravity (thoughts и tool_calls) и обратимая миграция конфигов с Claude Code, Cursor, Codex и Gemini CLI."
cover: /img/antigravity/15-sdk-migration-cover.webp
---

За 14 предыдущих статей мы разобрали Google Antigravity (AGY) как CLI-инструмент и командную платформу. В финальном выпуске закрываем два прикладных вопроса: во-первых, как встроить агента напрямую в Python-сервис или тестовый стенд через официальный Python SDK, когда shell-скриптов с `agy -p` уже не хватает; во-вторых, как без потерь и с мгновенным откатом перенести накопленные MCP, Skills, субагентов и правила из Claude Code, Cursor, Codex и Gemini CLI.

Обе части сверены с официальной документацией `sdk.md` и встроенным навыком `migrate-agent-settings` — ниже рабочие примеры кода и критичные нюансы переноса.

<!-- more -->

## 1. Когда нужен Python SDK, а когда достаточно `agy -p`?

Во 2-й статье мы разбирали неинтерактивный режим `agy -p --output-format stream-json`. Для одного шага авторевью в GitHub Actions или обработки текста в shell-пайплайне CLI закрывает задачу без лишних зависимостей Python.

Но в следующих сценариях переход на `google-antigravity` Python SDK окупается сразу:

| Критерий | `agy -p --output-format stream-json` | `google-antigravity` Python SDK |
| --- | --- | --- |
| Типовые задачи | Shell-пайплайны, одиночные шаги CI, быстрые скрипты | Встраивание в Python-сервисы, автотесты и стенды оценки (evals) |
| Потребление событий | Ручной парсинг JSONL-потока из stdout | Прямая асинхронная итерация по тексту, `thoughts` и типизированным `tool_calls` |
| Политики и права | Глобальные/проектные конфиги и флаги CLI | Явное описание в коде через `LocalAgentConfig` и `CapabilitiesConfig` |
| Интерактивная оболочка | Одноразовый запуск или продолжение через `--resume` | Кастомный терминальный ассистент за две строки через `run_interactive_loop` |

Короткое правило: для внешней оркестрации берите `agy -p`, а если нужно напрямую связать агента с бизнес-логикой Python, ассертами `pytest` и асинхронным логированием — подключайте Python SDK.

![Архитектура google-antigravity Python SDK и карта миграции из 4 экосистем](/img/antigravity/15-sdk-migration-map.webp)

## 2. Практический разбор `google-antigravity` Python SDK

### 2.1 Установка: только через PyPI wheel, не копируйте исходники вручную

Официальный репозиторий находится на GitHub (`google-antigravity/antigravity-sdk-python`), ставится стандартно:

```bash
pip install google-antigravity
```

{% note warning %}
**Важное ограничение установки**: не копируйте `.py`-файлы из репозитория исходников прямо в проект. SDK требует скомпилированный бинарник рантайма, который распространяется исключительно внутри платформенных пакетов (platform-specific wheel) на PyPI. Всегда устанавливайте пакет через `pip install google-antigravity`.
{% endnote %}

### 2.2 Ключевые классы и безопасный режим «только чтение по умолчанию»

Точка входа в SDK лаконична и строится на трёх классах: `Agent`, `LocalAgentConfig` и `CapabilitiesConfig`.

- `Agent(config)` — асинхронный контекстный менеджер (`async with Agent(config) as agent:`). Он сам находит бинарник рантайма, подключает инструменты, регистрирует хуки и загружает политики, а при выходе из блока аккуратно освобождает ресурсы.
- `LocalAgentConfig(system_instructions=..., capabilities=...)` задаёт системный промпт и границы полномочий. **По умолчанию агент запускается в режиме только для чтения (read-only by default)**: пока вы явно не передадите `capabilities=CapabilitiesConfig()`, инструменты записи и выполнения команд (`edit_file`, `run_command` и т. п.) остаются отключёнными.

Базовый пример с разрешением записи и потоковым выводом ответа:

```python
import asyncio
import sys
from google.antigravity import Agent, LocalAgentConfig, CapabilitiesConfig


async def main() -> None:
    # По умолчанию режим read-only; явный CapabilitiesConfig() включает edit_file / run_command
    config = LocalAgentConfig(
        system_instructions="You are an expert assistant for codebase navigation.",
        capabilities=CapabilitiesConfig(),
    )

    async with Agent(config) as agent:
        # agent.chat() сразу возвращает объект ответа, не блокируя корутину
        response = await agent.chat("Write a short python script to list files.")

        async for token in response:
            sys.stdout.write(token)
            sys.stdout.flush()
        print()


if __name__ == "__main__":
    asyncio.run(main())
```

### 2.3 Три потоковых канала и асинхронный скрипт CI-аудита

Объект `response`, который возвращает `await agent.chat(...)`, одновременно предоставляет три асинхронных потока — идеальный фундамент для мониторинга и автотестов:

1. **Поток текста ответа**: `async for token in response:` отдаёт финальный текст по мере генерации;
2. **Поток рассуждений**: `async for thought in response.thoughts:` позволяет в реальном времени собирать дельты размышлений в лог оценки или панель отладки, не смешивая их с основным выводом;
3. **Типизированный поток вызовов инструментов**: `async for call in response.tool_calls:` возвращает строго типизированные события с полями `call.name` и `call.args`.

Ниже готовый пример для CI-аудита или тестовой оценки. Здесь мы намеренно **не передаём `capabilities`**, оставляя агента в безопасном режиме read-only, параллельно собираем все три потока через `asyncio.gather` и проверяем ассертом, что ни один инструмент записи не вызывался:

```python
import asyncio
import json
import sys
from pathlib import Path
from google.antigravity import Agent, LocalAgentConfig


async def stream_answer(response) -> str:
    chunks: list[str] = []
    async for token in response:
        sys.stdout.write(token)
        sys.stdout.flush()
        chunks.append(token)
    print()
    return "".join(chunks)


async def collect_thoughts(response) -> list[str]:
    thoughts: list[str] = []
    async for thought in response.thoughts:
        thoughts.append(str(thought))
    return thoughts


async def audit_tool_calls(response) -> list[dict]:
    records: list[dict] = []
    async for call in response.tool_calls:
        print(f"[ToolCall] {call.name} args={call.args}", file=sys.stderr)
        records.append({"name": call.name, "args": call.args})
    return records


async def run_ci_audit() -> None:
    # Без capabilities агент строго ограничен режимом read-only
    config = LocalAgentConfig(
        system_instructions=(
            "Ты ассистент аудита безопасности CI. Только читай конфиги репозитория и выдай список рисков, файлы не изменяй."
        ),
    )

    async with Agent(config) as agent:
        response = await agent.chat(
            "Проверь CI-конфиги и скрипты текущего репозитория и перечисли места с риском избыточных прав или утечки секретов."
        )
        answer, thoughts, tool_calls = await asyncio.gather(
            stream_answer(response),
            collect_thoughts(response),
            audit_tool_calls(response),
        )

    # Сохраняем трассировку аудита для последующего разбора
    Path("audit-trace.json").write_text(
        json.dumps(
            {
                "answer_length": len(answer),
                "thought_chunks": len(thoughts),
                "tool_calls": tool_calls,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    # Ассерт по типизированному потоку tool_calls прямо в тестовом наборе
    write_tools = {"edit_file", "write_file", "run_command"}
    violated = [c["name"] for c in tool_calls if c["name"] in write_tools]
    assert not violated, f"Read-only аудит вызвал неожиданные инструменты записи: {violated}"


if __name__ == "__main__":
    asyncio.run(run_ci_audit())
```

### 2.4 Кастомный интерактивный CLI за две строки

Если вам нужен не фоновый скрипт, а внутренний терминальный помощник для команды с фиксированным промптом и набором прав, не пишите свой цикл `input()`. Используйте встроенную утилиту `run_interactive_loop`:

```python
import asyncio
from google.antigravity import Agent, LocalAgentConfig, CapabilitiesConfig
from google.antigravity.utils.interactive import run_interactive_loop


async def main() -> None:
    config = LocalAgentConfig(
        system_instructions="Ты дежурный ассистент релизов этого репозитория. Перед любым изменением суммируй зону влияния.",
        capabilities=CapabilitiesConfig(),
    )
    async with Agent(config) as agent:
        await run_interactive_loop(agent)


if __name__ == "__main__":
    asyncio.run(main())
```

На выходе сразу получается полноценный многоходовый интерактивный терминал без ручного управления состоянием.

![Потоковое чтение thoughts/tool_calls в Python SDK и схема обратимой миграции в единый плагин](/img/antigravity/15-sdk-stream-demo.webp)

## 3. Безболезненная миграция с Claude Code, Cursor, Codex и Gemini CLI

Многие опытные разработчики откладывают знакомство с AGY по понятной причине: в Claude Code или Cursor уже собрана рабочая коллекция MCP, команд, субагентов и правил — переписывать всё вручную долго, а сломать привычную среду страшно.

### 3.1 Официальная стратегия: обратимая миграция в один плагин за 4 шага

В AGY встроен навык `migrate-agent-settings` — достаточно попросить агента в диалоге перенести локальные настройки Claude Code / Cursor / Codex в Antigravity. Главная идея максимально безопасна: **все перенесённые активы складываются в один изолированный каталог плагина** (по умолчанию `~/.gemini/config/plugins/migrated-settings/`), при этом исходные файлы других инструментов вообще не изменяются.

Процесс строго разбит на четыре этапа:

1. **Discover (инвентаризация только на чтение)**: сканирует локальные пути всех четырёх экосистем и сравнивает их с уже активными MCP, Skills, плагинами и правилами в `~/.gemini/config/`. Например, если `~/.gemini/GEMINI.md` уже загружен, он автоматически пропускается без дублирования;
2. **Confirm (подтверждение плана)**: выводит сводку по источникам с количеством и именами элементов, отмечает пропуски и никогда не печатает в чат секреты или API-ключи. **До явного согласия пользователя на диск не записывается ни один байт.** Если найдены проектные `.mcp.json` или `.cursor/rules/`, агент заранее предупредит, что перенос в глобальный плагин сделает их активными во всех проектах;
3. **Write (сборка единого плагина)**: формирует `plugin.json` (ровно 4 валидных поля: `name`, `displayName`, `version`, `description`), `mcp_config.json`, `skills/`, `agents/` и `rules/`;
4. **Hand back (валидация и выдача)**: повторно читает `plugin.json` и `mcp_config.json`, проверяя корректность JSON, и выдаёт ссылку `customization://migrated-settings`.

Главный плюс — **100% обратимость**. Чтобы сравнить поведение или откатиться, достаточно отключить плагин на его странице или удалить единственный каталог `~/.gemini/config/plugins/migrated-settings/` — исходные настройки Claude Code и Cursor остаются нетронутыми.

{% mermaid %}
flowchart TD
    A["1. Инвентаризация активов (read-only)"] --> B{"2. Распределение по типам"}
    B -- "MCP / Skills / Rules" --> C["Запись в обратимый плагин<br/>plugins/migrated-settings/"]
    B -- "Плагины Claude/Gemini" --> D["Прямой импорт<br/>agy plugin import"]
    B -- "Hooks / Permissions" --> E["Ручной перенос по новому контракту"]
    C --> F["Валидация JSON и выдача"]
    F --> G{"Есть MCP variables?"}
    G -- "Да" --> H["Заполнить переменные и включить вручную"]
    G -- "Нет" --> I["Активно со следующей сессии"]
{% endmermaid %}

### 3.2 Сводная карта путей для всех 4 экосистем

Если вы предпочитаете сверить или разобрать файлы вручную, вот все пути, которые сканирует `migrate-agent-settings`:

| Исходный инструмент | Конфигурация MCP | Skills / Commands / Subagents | Rules / файлы инструкций |
| --- | --- | --- | --- |
| Claude Code | `~/.claude.json` (верхний `mcpServers`); `<workspace>/.mcp.json` | `~/.claude/skills/*/SKILL.md`; `~/.claude/commands/*.md`; `~/.claude/agents/*.md` | `~/.claude/CLAUDE.md` |
| Codex | `[mcp_servers.<name>]` в `~/.codex/config.toml` | `~/.codex/skills/*/SKILL.md`; `~/.codex/prompts/*.md` | `~/.codex/AGENTS.md` |
| Cursor | `~/.cursor/mcp.json`; `<workspace>/.cursor/mcp.json` | — | `<workspace>/.cursor/rules/*.mdc` |
| Gemini CLI | `mcpServers` в `~/.gemini/settings.json` | `~/.gemini/commands/**/*.toml` | `~/.gemini/GEMINI.md` |

### 3.3 Пять тонких правил конвертации, на которых чаще всего спотыкаются

Заработают ли перенесённые настройки сразу, определяется пятью важными деталями:

#### 1. Переименование инструментов и обязательные поля субагентов Claude Code

При переносе `~/.claude/agents/*.md` в `agents/<name>.md` текст остаётся системным промптом, но YAML frontmatter требует четырёх правок:

- **Явная роль**: укажите `subagent: true` и `mainAgent: false`, чтобы файл не стал основным агентом;
- **Явный список инструментов**: в AGY отсутствие поля `tools` даёт минимальный набор только для чтения. Если в Claude Code поле `tools` отсутствовало (полный доступ), пропишите явно `[read_file, edit_file, write_file, run_command, manage_task, search_web]`;
- **Сопоставление имён инструментов**: `Read`, `Glob`, `Grep` → `read_file`; `Edit`, `MultiEdit` → `edit_file`; `Write` → `write_file`; `Bash` → `run_command` и `manage_task`; `WebSearch`, `WebFetch` → `search_web`; несовместимые права удаляются и фиксируются в отчёте;
- **Очистка полей и защита от коллизий**: уберите `model` и `color`; при совпадении имени со встроенными агентами (`self`, `browser`, `research`, `deepagent`, `review-agent`) добавьте префикс источника, например `claude-reviewer`.

#### 2. Конвертация Slash Commands / Prompts в Skills и потеря файлов без frontmatter

- `~/.claude/commands/*.md`, `~/.codex/prompts/*.md` и `~/.gemini/commands/**/*.toml` превращаются в `skills/<name>/SKILL.md`. Вложенные пути Gemini склеиваются через дефис (`git/commit.toml` → `git-commit`), а тело берётся из поля `prompt` в TOML;
- Плейсхолдеры вроде `$ARGUMENTS`, `$1`, `{{args}}` нужно заменить естественной формулировкой (например, «примени эти шаги к текущему запросу пользователя»);
- Частая ловушка: Claude Code допускает `SKILL.md` без frontmatter или без поля `name`, но **AGY молча отбрасывает такие файлы**. В каждом `SKILL.md` обязан быть полный YAML frontmatter, где `name` строго совпадает с именем папки, а `description` не пустой; каталоги `scripts/` и `references/` копируются рядом целиком.

#### 3. Перевод `.mdc` из Cursor в Rules AGY: триггеры и формат glob

При переносе `<workspace>/.cursor/rules/*.mdc` в `rules/<name>.md` тип триггера выбирается по приоритету:

1. `alwaysApply: true` → `trigger: always_on`;
2. Задано непустое `globs` → `trigger: glob`;
3. Задано непустое `description` → `trigger: model_decision`;
4. Оба пусты → `trigger: manual`.

Учтите два жёстких требования. Во-первых, поле `globs` в AGY должно быть **одной строкой через запятую** и сопоставляться с абсолютными путями: разверните YAML-списки, раскройте фигурные скобки (`**/*.{ts,tsx}` → `**/*.ts, **/*.tsx`) и добавьте префикс `**/` к относительным путям (`src/**/*.ts` → `**/src/**/*.ts`). Во-вторых, лимит одного файла правил — **24 КБ**: длинные правила лучше разбить по директориям, попутно убрав упоминания инструментов вроде «используй инструмент Bash».

#### 4. Неочевидная работа переменных окружения и `variables` в MCP

Это главный источник ошибок после миграции: **`mcp_config.json` внутри плагина AGY не раскрывает переменные окружения ОС автоматически!**

- Поддерживаются только поля `command`, `args`, `env`, `cwd`, `url`, `headers`, `disabled`, `variables` (`type`, `timeout`, `trust`, `alwaysAllow` игнорируются; `httpUrl` из Gemini CLI и `url` из Codex идут в `url`; `http_headers` — в `headers`, а `env_http_headers` и `bearer_token_env_var` переводятся в `${X}` внутри `headers` с объявлением `variables`);
- **Удалите сквозную передачу переменных**: строки вида `"GITHUB_TOKEN": "${GITHUB_TOKEN}"`, `"$GITHUB_TOKEN"` или `"${env:GITHUB_TOKEN}"` в `env` stdio-сервера нужно убрать. Тогда дочерний процесс просто унаследует переменную окружения хоста; если оставить строку без `variables`, сервер получит буквальный текст `${GITHUB_TOKEN}`;
- **Явная декларация подстановок**: для заголовков удалённых MCP вроде `"Authorization": "Bearer ${API_KEY}"` приведите все форматы (`$X`, `${env:X}`, `${X:-default}`) к виду `${X}` и опишите их в массиве `variables` (`name`, `title`, `description`). Важно: если хотя бы один сервер в плагине объявляет `variables`, плагин создаётся в **отключённом состоянии** — нужно заполнить значения на странице плагина и включить его вручную;
- **Только абсолютные пути**: `cwd` не поддерживает переменные, а относительные пути считаются от папки плагина. Заранее разверните `${workspaceFolder}`, `$HOME`, `~` и `${CLAUDE_PLUGIN_ROOT}` в абсолютные пути; при конфликте имён серверов добавьте префикс (например, `claude-github`).

#### 5. Четыре категории активов, которые не переносятся автоматически

Не пытайтесь конвертировать их скриптом — быстрее сразу развести по нужным инструментам:

| Что не мигрируется автоматически | Причина | Правильный способ переноса |
| --- | --- | --- |
| `hooks` и `permissions` из `settings.json` Claude Code | Отличаются имена инструментов (`Bash`/`Edit`) и синтаксис правил/protojson | Переписать вручную по статьям #07 (Hooks) и #14 (движок прав) |
| `~/.claude/plugins/` и `~/.gemini/extensions/` | Это полноценные пакеты плагинов, а не разрозненные конфиги | Импортировать напрямую: `agy plugin import claude` или `agy plugin import gemini` |
| Личные пользовательские правила во внутренней БД Cursor | Хранятся в локальной базе приложения, а не в файлах | Скопировать текст из настроек Cursor в `~/.gemini/config/rules/` |
| Старые SSE MCP (`"type": "sse"` или `/sse`) | Удалённый MCP в AGY ориентирован на Streamable HTTP | Переключиться на эндпоинт `/mcp` либо подключить через stdio-мост `npx -y mcp-remote <url>` |

## 4. Минимальный план внедрения всей серии уже сегодня

На этом основная серия из 15 статей завершена. Не пытайтесь настроить все возможности за один вечер — заходите с той точки, которая прямо сейчас экономит больше всего времени:

- **Переход для личной работы**: запустите `migrate-agent-settings`, чтобы аккуратно собрать прежние MCP и Skills в обратимый плагин `migrated-settings`, добавьте лаконичный `~/.gemini/config/AGENTS.md` и освойте `/plan` — работать можно в тот же день.
- **Стандартизация командного репозитория**: положите в корень компактный `AGENTS.md`, разнесите path-правила по `.agents/rules/*.md` (до 24 КБ каждое), закрепите `hooks.json` и правила `deny` для секретов и опасных команд — вся команда получит их через `git pull`.
- **Автоматизация и стенды оценки**: для простых шагов CI начните с `agy -p --output-format stream-json`; когда потребуется встроить агента в Python-тесты, отслеживать поток рассуждений и строго проверять `tool_calls`, подключайте `google-antigravity` Python SDK, стартуя с безопасного режима read-only и открывая `CapabilitiesConfig` только там, где это нужно.

---

## Навигация по серии

- Оглавление: [Google Antigravity (AGY) на практике · Оглавление серии](/ru/2026/11/28/antigravity/antigravity-series-index/)
- Предыдущая статья: [Движок прав, песочница ОС и корпоративное управление](/ru/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/)
- Продолжение: [Google Antigravity (AGY): инженерная практика · Оглавление (6 статей)](/ru/2026/11/28/antigravity/antigravity-advanced-series-index/) — изоляция мультирепозиторных сессий, ленивый MCP-прокси, двухпротокольные хуки и перенос конфигурации между машинами.
