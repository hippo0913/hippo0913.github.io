---
title: "Разбор документации Claude Code: Subagents (субагенты)"
date: 2026-03-19 23:00:00
updated: 2026-04-09 01:45:00
tags:
  - Claude Code
  - Мультиагентная оркестрация
categories: [Инструменты ИИ]
series: claude-code
series_index: 11
description: "Разбор Subagents в Claude Code: изолированный контекст, контроль инструментов, memory, skills, mcpServers, фоновый запуск и паттерны оркестрации."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/en/sub-agents
---

> 💬 hippo: Эта статья входит в серию разборов официальной документации Claude Code.

---

## 1. Что такое субагенты

**Subagents (субагенты)** — специализированные ИИ-ассистенты, которые работают в собственном изолированном контекстном окне (context window). Их удобно представлять как команду профильных специалистов: основной диалог — менеджер проекта, а субагенты — эксперты, которые уходят в отдельное пространство, выполняют свою часть работы и возвращают краткую сводку.

У каждого субагента есть собственный системный промпт, ограниченный набор инструментов и отдельные настройки прав. По полю `description` Claude сам определяет, в какой момент делегировать задачу конкретному субагенту.

**Зачем выносить задачи в субагентов, а не делать всё в основном чате?**

- **Защита контекста**: исследование кодовой базы и прогон тестов генерируют тонны вывода — отдельное окно не даёт ему засорить основной диалог
- **Жёсткие ограничения**: через `tools` и `disallowedTools` можно выдать, например, ревьюеру кода доступ только на чтение
- **Переиспользование между проектами**: пользовательские субагенты из `~/.claude/agents/` работают во всех репозиториях
- **Специализация**: системный промпт затачивается под конкретную роль (аналитик данных, эксперт по БД и т. п.)
- **Контроль расходов**: поле `model` позволяет отправлять рутинные задачи более дешёвой модели вроде Haiku

**Встроенные субагенты:**

| Агент | Модель | Ограничения инструментов | Назначение |
|---|---|---|---|
| **Explore** | Haiku | Только чтение (запрещены Write/Edit) | Быстрое исследование кодовой базы; три уровня глубины: quick / medium / very thorough |
| **Plan** | Наследует родителя | Только чтение (запрещены Write/Edit) | Автоматически вызывается в режиме Plan для сбора контекста перед планированием |
| **General-purpose** | Наследует родителя | Все | Сложные многошаговые задачи |
| **statusline-setup** | Sonnet | При запуске `/statusline` | Настройка строки состояния |
| **Claude Code Guide** | Haiku | При вопросах о Claude Code | Ответы по возможностям самого Claude Code |

<!-- more -->

---

## 2. Разбор официального руководства

### 2.1 Быстрый старт: команда `/agents`

Интерактивная команда `/agents` позволяет:

- Посмотреть всех доступных субагентов (встроенных, пользовательских, проектных, из плагинов)
- Пошагово создать нового субагента или поручить генерацию Claude
- Изменить конфигурацию и права инструментов существующего субагента
- Удалить пользовательского субагента
- Увидеть перекрытие приоритетов при совпадении имён

Для неинтерактивного вывода в терминале есть команда `claude agents`: она группирует всех субагентов по источникам и помечает перекрытия. Это официально рекомендуемый способ управления субагентами.

### 2.2 Формат конфигурации и контроль инструментов

#### Формат файла

Каждый субагент описывается Markdown-файлом с YAML frontmatter: во frontmatter лежат настройки, в теле — системный промпт:

```yaml
---
name: code-reviewer
description: Expert code review specialist. Proactively reviews code for quality, security, and maintainability. Use immediately after writing or modifying code.
tools: Read, Grep, Glob, Bash
model: inherit
memory: project
---

You are a senior code reviewer ensuring high standards.
As you review code, update your agent memory with patterns,
conventions, and recurring issues you discover.
```

Обязательны только `name` и `description`, всё остальное опционально. Расположение файла задаёт область действия и приоритет:

| Расположение | Область | Приоритет | Пояснение |
|---|---|---|---|
| Managed settings | Организация | 1 (высший) | Разворачивается администратором через корпоративные настройки |
| Флаг CLI `--agents` | Текущая сессия | 2 | Передаётся при запуске в формате JSON |
| Проект `.claude/agents/` | Текущий проект | 3 | Рекомендуется коммитить в Git для всей команды |
| Пользователь `~/.claude/agents/` | Все проекты | 4 | Личные настройки, действуют везде |
| Каталог `agents/` в плагине | Проекты с плагином | 5 (низший) | Устанавливается вместе с плагином |

#### Три способа ограничить инструменты

Доступ субагента к инструментам контролируется тремя механизмами (их можно комбинировать):

**1. `tools` (разрешённый список)** — выдать только нужное:

```yaml
---
name: safe-researcher
description: Read-only research agent
tools: Read, Grep, Glob, Bash
---
```

Этот агент получает только `Read`, `Grep`, `Glob` и `Bash` и не может править или создавать файлы.

**2. `disallowedTools` (запрещённый список)** — унаследовать всё, кроме пары инструментов:

```yaml
---
name: no-writes
description: Inherits all tools except file writing
disallowedTools: Write, Edit
---
```

**3. Hooks `PreToolUse` (условная фильтрация)** — самый тонкий контроль с проверкой каждого вызова:

```yaml
---
name: db-reader
description: Execute read-only database queries
tools: Bash
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/validate-readonly-query.sh"
---

You are a database analyst with read-only access.
```

Здесь агенту выдан `Bash`, но скрипт-хук проверяет каждую команду и пропускает только `SELECT`-запросы — точнее, чем простой запрет инструмента целиком.

Если заданы одновременно `tools` и `disallowedTools`, сначала исключается всё из `disallowedTools`, а затем из оставшегося пула выбирается список `tools`.

#### Расширенные поля frontmatter

| Поле | Обязательно | Описание |
|---|---|---|
| `name` | Да | Уникальный идентификатор (строчные буквы и дефисы) |
| `description` | Да | Описание на естественном языке, когда делегировать задачу; формулировка вроде «Use proactively» повышает точность срабатывания |
| `tools` | Нет | Белый список; поддерживает `Agent(agent_type)` для ограничения типов порождаемых субагентов |
| `disallowedTools` | Нет | Чёрный список; при совместном указании с `tools` применяется первым |
| `model` | Нет | Модель: `sonnet` / `opus` / `haiku` / полный ID / `inherit` (по умолчанию `inherit`) |
| `memory` | Нет | Область постоянной памяти: `user` / `project` / `local`; автоматически загружает первые 200 строк `MEMORY.md` |
| `skills` | Нет | Навыки, чьё содержимое подставляется при старте (субагент не наследует навыки родителя, их нужно перечислить явно) |
| `mcpServers` | Нет | Список MCP-серверов: встроенное описание (только для этого субагента) или строковая ссылка (общее подключение с родителем) |
| `permissionMode` | Нет | Режим прав: `default` / `acceptEdits` / `auto` / `dontAsk` / `bypassPermissions` / `plan` |
| `maxTurns` | Нет | Максимум агентских ходов до остановки |
| `effort` | Нет | Уровень усилий: `low` / `medium` / `high` / `max` (`max` только на Opus 4.6) |
| `isolation` | Нет | Значение `worktree` запускает агента во временном git worktree (удаляется автоматически, если правок не было) |
| `background` | Нет | `true` — всегда запускать в фоне |
| `initialPrompt` | Нет | Автоматический первый пользовательский ход при запуске агента как основной сессии (`--agent`) |
| `color` | Нет | Цвет в списке задач и логах: `red` / `blue` / `green` / `yellow` / `purple` / `orange` / `pink` / `cyan` |
| `hooks` | Нет | Hooks жизненного цикла этого субагента (`PreToolUse` / `PostToolUse` / `Stop`) |

**Четырёхуровневая цепочка выбора `model`**: переменная `CLAUDE_CODE_SUBAGENT_MODEL` > параметр `model` при вызове > поле `model` во frontmatter > модель основного диалога.

**Приоритет `permissionMode`**: если в родительской сессии включён `bypassPermissions`, субагент не может его переопределить; если родитель работает в режиме `auto`, субагент наследует `auto`, а собственное поле `permissionMode` игнорируется — классификатор применяет к вызовам субагента те же правила `block/allow`.

**Три уровня `memory`**:

| Уровень | Путь хранения | Особенность |
|---|---|---|
| `user` | `~/.claude/agent-memory/<name>/` | Глобально для всех проектов |
| `project` | `.claude/agent-memory/<name>/` | Версионируется в Git, общее для команды |
| `local` | `.claude/agent-memory-local/<name>/` | Не коммитится в Git, локально на машине |

После включения `memory` субагент автоматически получает инструменты `Read`/`Write`/`Edit`, подгружает первые 200 строк или 25 КБ `MEMORY.md` (что наступит раньше) и получает инструкцию поддерживать файл компактным. Это позволяет накапливать знания между сессиями. По умолчанию рекомендуется уровень `project`.

**Два формата `mcpServers`**:

```yaml
# Встроенное описание: только для этого субагента, подключается на старте и отключается по завершении
mcpServers:
  - playwright:
      type: stdio
      command: npx
      args: ["-y", "@playwright/mcp@latest"]

# Строковая ссылка: переиспользует уже открытое MCP-подключение родительской сессии
mcpServers:
  - github
```

Встроенный вариант удобен, когда MCP-сервер нужен только узкому специалисту и не должен раздувать контекст основного диалога; строковая ссылка просто разделяет уже готовое подключение родителя.

### 2.3 Способы вызова, режимы выполнения и паттерны

#### Три способа запуска

**1. Естественный язык (решение принимает Claude)**: упомяните роль в промпте — Claude сверится с `description` и решит, делегировать ли задачу.

```text
Use the test-runner subagent to fix failing tests
```

**2. Упоминание через `@` (гарантированный запуск)**: введите `@` и выберите субагента из автодополнения.

```text
@"code-reviewer (agent)" look at the auth changes
```

Можно вводить и вручную: `@agent-<name>` для локального субагента или `@agent-<plugin-name>:<agent-name>` для агента из плагина (в автодополнении плагинные отображаются как `<plugin-name>:<agent-name>`).

**3. Флаг `--agent` (замена системного промпта всей сессии)**: системный промпт субагента полностью заменяет стандартный промпт Claude Code на всю сессию.

```bash
claude --agent code-reviewer
```

Можно зафиксировать его по умолчанию в `.claude/settings.json`:

```json
{
  "agent": "code-reviewer"
}
```

#### Передний план (foreground) против фона (background)

| Параметр | Foreground-субагент | Background-субагент |
|---|---|---|
| Выполнение | Блокирует основной диалог до завершения | Работает параллельно, не блокирует основной чат |
| Права | Запросы разрешений и вопросы передаются пользователю | Наследует заранее одобренные права; неодобренное отклоняется автоматически |
| Уточнения | Может задавать вопросы в диалоге | Инструмент вернёт ошибку, но агент продолжит работу |
| Как запустить | По умолчанию или попросить «run in foreground» | Попросить «run in background» или задать `background: true` |
| Переключение | Во время работы нажать `Ctrl+B`, чтобы увести в фон | — |

Полностью отключить фоновые задачи:

```bash
export CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1
```

#### Типовые паттерны

**1. Изоляция шумных операций**: запускать прогон тестов в отдельном окне, чтобы в основной чат вернулась только короткая выжимка, а не тысячи строк лога.

**2. Параллельное исследование**: одновременно запустить несколько субагентов на разные модули кодовой базы, затем свести результаты воедино.

**3. Цепочка субагентов**: агент-координатор последовательно вызывает специализированных исполнителей:

```yaml
---
name: coordinator
description: Coordinates work across specialized agents
tools: Agent(worker, researcher), Read, Bash
---
```

Запись `Agent(worker, researcher)` разрешает координатору порождать только агентов `worker` и `researcher`. Просто `Agent` без скобок разрешает любых субагентов, а отсутствие `Agent` в `tools` запрещает порождение полностью. Важно: это ограничение действует только для агента, запущенного как главный поток (`claude --agent`); обычные субагенты сами не могут спавнить вложенных субагентов, поэтому `Agent(agent_type)` в их описании не работает.

#### Настройка Hooks

Для субагентов есть два уровня хуков:

**Внутри frontmatter** (только для этого субагента):

| Событие | Когда срабатывает |
|---|---|
| `PreToolUse` | До вызова инструмента субагентом |
| `PostToolUse` | После вызова инструмента субагентом |
| `Stop` | При завершении субагента (автоматически преобразуется в `SubagentStop`) |

**В `settings.json`** (на уровне проекта/пользователя):

| Событие | Matcher | Когда срабатывает |
|---|---|---|
| `SubagentStart` | Имя типа агента | При запуске любого субагента |
| `SubagentStop` | Имя типа агента | При завершении любого субагента |

```json
{
  "hooks": {
    "SubagentStart": [
      {
        "matcher": "db-agent",
        "hooks": [
          { "type": "command", "command": "./scripts/setup-db-connection.sh" }
        ]
      }
    ]
  }
}
```

Отключить конкретного субагента можно через `permissions.deny` с правилом `Agent(name)` в `settings.json` или флагом CLI:

```json
{
  "permissions": {
    "deny": ["Agent(Explore)", "Agent(my-custom-agent)"]
  }
}
```

```bash
claude --disallowedTools "Agent(Explore)"
```

#### Сравнение с Skills и `/btw`

| Механизм | Где выполняется | Доступ к инструментам | Когда использовать |
|---|---|---|---|
| **Subagent** | Отдельное контекстное окно | Ограничивается | Шумный вывод, строгие права, экономия на модели |
| **Skills** | В основном диалоге | Наследует основной чат | Переиспользуемые инструкции внутри текущего контекста |
| **/btw** | Читает текущий контекст | Нет инструментов | Быстрый уточняющий вопрос по уже обсуждённому |

Субагенты не наследуют Skills родительского диалога — нужные навыки перечисляются во frontmatter явно.

#### Возобновление работы субагента

По умолчанию каждый запуск создаёт новый экземпляр с чистым контекстом. Чтобы продолжить работу уже запускавшегося субагента с сохранением его истории, попросите Claude возобновить его.

После завершения субагента Claude получает его `agent ID`. Через инструмент `SendMessage` (при включённой переменной `CLAUDE_CODE_SUBAGENT_MODEL` и agent teams) с указанием `agent ID` в поле `to` остановленный субагент автоматически пробуждается в фоне без нового вызова `Agent`.

Транскрипты субагентов сохраняются отдельно от основного чата: сжатие основного диалога их не затрагивает, после перезапуска сессии их можно продолжить, а срок автоочистки задаётся `cleanupPeriodDays` (по умолчанию 30 дней). Путь к логу: `~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl`.

Автосжатие включается примерно при 95% заполнения окна (порог можно снизить через `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`, например `50`). События сжатия пишутся в транскрипт с полем `preTokens`.

### 2.4 Разбор официальных примеров

#### Ревьюер кода: только чтение + структурированный отчёт

```yaml
---
name: code-reviewer
description: Expert code review specialist. Proactively reviews code for quality, security, and maintainability. Use immediately after writing or modifying code.
tools: Read, Grep, Glob, Bash
model: inherit
memory: project
---

You are a senior code reviewer ensuring high standards.
As you review code, update your agent memory with patterns,
conventions, and recurring issues you discover.

When invoked:
1. Run git diff to see recent changes
2. Focus on modified files
3. Begin review immediately

Provide feedback organized by priority:
- Critical issues (must fix)
- Warnings (should fix)
- Suggestions (consider improving)
```

Здесь сразу три хороших решения: в `tools` нет `Edit`/`Write`, так что агент физически не испортит код; `memory: project` постепенно накапливает стандарты и типичные ошибки проекта; замечания всегда разбиты по трём уровням критичности.

#### Отладчик: права на правку + полный цикл фикса

```yaml
---
name: debugger
description: Debugging specialist for errors, test failures, and unexpected behavior. Use proactively when encountering any issues.
tools: Read, Edit, Bash, Grep, Glob
---

You are an expert debugger specializing in root cause analysis.

When invoked:
1. Capture error message and stack trace
2. Identify reproduction steps
3. Isolate the failure location
4. Implement minimal fix
5. Verify solution works

Focus on fixing the underlying issue, not the symptoms.
```

В отличие от `code-reviewer`, у `debugger` есть `Edit` — он сам вносит минимальную правку и проверяет, что проблема исчезла.

#### Дата-сайентист: специализация + маршрутизация на Sonnet

```yaml
---
name: data-scientist
description: Data analysis expert for SQL queries, BigQuery operations, and data insights. Use proactively for data analysis tasks and queries.
tools: Bash, Read, Write
model: sonnet
---

You are a data scientist specializing in SQL and BigQuery analysis.

When invoked:
1. Understand the data analysis requirement
2. Write efficient SQL queries
3. Use BigQuery command line tools (bq) when appropriate
4. Analyze and summarize results
5. Present findings clearly
```

Поле `model: sonnet` отправляет аналитику и SQL-запросы на более экономичную модель, оставляя старшие модели для сложной архитектуры.

#### Валидатор SQL-запросов: условный контроль через Hook

```yaml
---
name: db-reader
description: Execute read-only database queries
tools: Bash
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/validate-readonly-query.sh"
---

You are a database analyst with read-only access.
Execute SELECT queries to answer questions about the data.
```

Скрипт проверки `validate-readonly-query.sh`:

```bash
#!/bin/bash
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

if [ -z "$COMMAND" ]; then
  exit 0
fi

if echo "$COMMAND" | grep -iE '\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE)\b' > /dev/null; then
  echo "Blocked: Write operations not allowed. Use SELECT queries only." >&2
  exit 2
fi

exit 0
```

Такой подход сильнее простого ограничения `tools`: `tools`/`disallowedTools` отвечают лишь на вопрос «можно ли запускать Bash», а `PreToolUse` hook проверяет **что именно** запускается внутри Bash.

---

## 3. Практический опыт hippo

> 💬 hippo: Выводы из моей реальной практики с субагентами:

### Единственная ответственность — главное правило

На старте я пытался делать «комбайны», которые одновременно ревьюили код, гоняли тесты и правили документацию. В итоге Claude путался, кого когда звать, а качество ответов плавало.

После разделения на узкие роли — `test-runner` (только тесты), `changelog-writer` (только журнал изменений), `code-reviewer` (только ревью) — всё выровнялось. Важно прямо в `description` прописать триггер вроде «Use proactively after code changes», тогда автоматическое делегирование попадает в цель.

### `memory` для накопления знаний между сессиями

Как только я добавил `memory: project` в `code-reviewer`, он начал складывать в `MEMORY.md` местные соглашения и повторяющиеся антипаттерны. Уже через несколько ревью замечания стали заметно точнее.

При этом память нужна только повторяющимся ролям, которым важен накопительный контекст; одноразовым утилитам вроде `changelog-writer` она ни к чему.

### Что выбрать: основной диалог, Subagent, Skill или `/btw`

| Задача | Что выбрать | Почему |
|---|---|---|
| Быстрый фикс бага | Основной диалог | Частые уточнения, нужен общий контекст |
| Полный прогон тестов | Subagent | Много логов, важен только итог |
| Чек-лист ревью | Skill | Работает прямо в основном контексте |
| Быстро уточнить прошлую мысль | `/btw` | Без вызова инструментов, только чтение чата |

---

## Навигация по серии

- Оглавление: [Claude Code от старта до практики · Оглавление](/ru/2026/03/12/ai-tools/claude-code-series-index/)
- Предыдущая статья: [Разбор документации: справочник Hooks](/ru/2026/03/27/ai-tools/official-docs/hooks/)
- Следующая статья: [Разбор документации: интеграция через MCP](/ru/2026/03/18/ai-tools/official-docs/mcp/)

---

*Статья подготовлена на основе [Subagents - Claude Code Docs](https://code.claude.com/docs/en/sub-agents)*

*Последнее обновление: 2026-04-09*
