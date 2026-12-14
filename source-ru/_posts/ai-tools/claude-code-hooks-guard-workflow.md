---
title: Защищаем рабочий процесс Claude Code с помощью Hooks
date: 2026-04-21 10:00:00
updated: 2026-04-21 10:00:00
tags:
  - Claude Code
  - Hooks и автоматизация
categories:
  - ИИ-инструменты
series: claude-code-advanced
series_index: 10
description: "Четыре реальных хука для Claude Code: перехват лишних вызовов Agent, автоформатирование C++, скриншот-проверка блога и проверка сборки Hexo перед коммитом."
cover: /img/covers/claude-extensions.webp
---

Механизм Hooks в Claude Code позволяет встраивать собственную логику до и после вызовов инструментов. В прошлой статье мы настраивали уведомления через `Stop`-хук, а сегодня разберём четыре прикладных сценария: **блокировку неоправданных вызовов Agent, автоформатирование кода, скриншот-проверку статей после правок и проверку сборки перед коммитом**.

Объединяет их одно: каждый из этих хуков появился после реальной проблемы в работе.

<!-- more -->

---

## Как устроены Hooks (кратко)

Хуки прописываются в секции `hooks` файла `~/.claude/settings.json`. Чаще всего используются три события:

| Событие | Момент срабатывания | Типовое применение |
|------|--------|---------|
| `PreToolUse` | До вызова инструмента | Блокировка, валидация, препроцессинг |
| `PostToolUse` | После вызова инструмента | Форматирование, уведомления, проверка результата |
| `Stop` | По завершении ответа | Уведомления, финальная уборка |

Каждый хук — это скрипт, получающий JSON с параметрами вызова через `stdin`. Код возврата `0` разрешает действие, код `2` — блокирует.

---

## Кейс 1: перехват лишних вызовов Agent

**Проблема**: Claude Code иногда запускает субагента `Agent` ради задачи, которая решается одним вызовом `Read` («прочитай этот файл»). Запуск субагента — это отдельный процесс, загрузка контекста и несколько секунд ожидания против 0,1 секунды у прямого `Read`. Ещё хуже с `Explore`-агентом, который запускает тяжёлый поиск по репозиторию для элементарной проверки.

**Скрипт хука** `~/.claude/hooks/pre_tool_use_agent_guard.py`:

```python
#!/usr/bin/env python3
"""
PreToolUse hook: блокирует вызов Agent для простых операций, решаемых локальными инструментами.
"""

import json
import sys

hook_input = json.load(sys.stdin)
tool = hook_input.get("tool_name", "")

if tool != "Agent":
    sys.exit(0)

tool_input = hook_input.get("tool_input", {})
prompt = tool_input.get("prompt", "").lower()
subagent_type = tool_input.get("subagent_type", "")

# Блокируем Explore agent целиком: локальный поиск выполняется напрямую через Glob/Grep/Read
if subagent_type == "Explore":
    print(
        "Вызов Explore agent заблокирован: для локального поиска кода используйте Glob/Grep/Read напрямую, "
        "без посредника в виде субагента (правило CLAUDE.md).",
        file=sys.stderr,
    )
    sys.exit(2)

# Маркеры простых операций (при совпадении блокируем)
SIMPLE_PATTERNS = [
    "read the following", "read file", "return full content",
    "get the content", "fetch the file", "list files",
    "search for", "find files", "grep for",
    "прочитай файл", "выведи содержимое", "список файлов",
    "найди файлы", "поищи в файлах", "верни полное содержимое",
]

# Маркеры сложных задач (белый список — пропускаем)
COMPLEX_PATTERNS = [
    "анализ", "сравни", "разбери", "спроектируй", "реализуй", "оцени",
    "спланируй", "исследуй", "отчёт",
    "analyze", "compare", "design", "implement", "evaluate", "report",
]

complex_matched = [p for p in COMPLEX_PATTERNS if p in prompt]
matched = [p for p in SIMPLE_PATTERNS if p in prompt]

if matched and not complex_matched:
    print(
        f"Вызов Agent заблокирован: совпал паттерн «{matched[0]}». "
        f"Используйте напрямую Read/Glob/Grep.",
        file=sys.stderr,
    )
    sys.exit(2)

sys.exit(0)
```

**Ключевые решения**:

- **Жёсткий запрет `Explore`-агента** — радикально, но эффективно: локальный поиск не требует субагента
- **Белый список сложных задач** — запрос вроде «прочитай файл и проанализируй архитектуру» совпадёт со словом `анализ` и спокойно пройдёт
- **Двуязычные маркеры (RU + EN)** — перехват работает одинаково надёжно для русских и английских промптов

**Конфигурация**:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Agent",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.claude/hooks/pre_tool_use_agent_guard.py"
          }
        ]
      }
    ]
  }
}
```

Правило `matcher: "Agent"` гарантирует, что хук срабатывает исключительно на инструменте `Agent` и не замедляет остальные вызовы.

---

## Кейс 2: автоформатирование C++ файлов

**Проблема**: сгенерированный Claude C++-код периодически расходится со стилем проекта. Вместо ручного запуска `clang-format` или постоянных напоминаний в промпте проще повесить `PostToolUse`-хук, который форматирует файл сразу после записи.

**Скрипт хука** `~/.claude/hooks/clang-format.sh`:

```bash
#!/bin/bash
# PostToolUse hook: автозапуск clang-format после изменения C++-файлов

INPUT=$(cat)

FILE_PATH=$(echo "$INPUT" | python3 -c "
import json, sys
try:
    data = json.load(sys.stdin)
    print(data.get('tool_input', {}).get('file_path', ''))
except Exception:
    print('')
" 2>/dev/null)

# Выходим, если путь не найден
[ -z "$FILE_PATH" ] && exit 0

# Обрабатываем только исходники и заголовки C/C++
case "$FILE_PATH" in
    *.cpp|*.cc|*.cxx|*.c|*.h|*.hpp|*.hh)
        [ ! -f "$FILE_PATH" ] && exit 0
        clang-format -i "$FILE_PATH" 2>/dev/null
        if [ $? -eq 0 ]; then
            echo "Автоформатирование выполнено: $FILE_PATH"
        fi
        ;;
esac

exit 0
```

**Ключевые решения**:

- **Чтение `.tool_input.file_path` из stdin JSON** — единый способ получить путь редактируемого файла в хуках Claude Code
- **Форматирование на месте через `clang-format -i`** — стиль приводится к стандарту незаметно и без пауз
- **Тихий выход при ошибке** — отсутствие `.clang-format` в репозитории не ломает основной поток работы

---

## Кейс 3: скриншот-проверка статей блога

**Проблема**: правишь статью через Claude Code, пушишь на продакшен — а там разъехалась вёрстка, уплыл блок кода, не загрузилась картинка или таблица вылезла за границы. Автоматический скриншот после правки сразу показывает реальный рендер до пуша.

**Скрипт хука** `<проект>/.claude/hooks/screenshot-hook.sh`:

```bash
#!/bin/bash
# PostToolUse Hook: автоматический скриншот после правки статей или конфигов

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"
INPUT=$(cat)

# Извлекаем file_path с резервным поиском по дереву JSON
FILE_PATH=""
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty' 2>/dev/null)
[ -z "$FILE_PATH" ] && FILE_PATH=$(echo "$INPUT" | jq -r '.. | objects | select(has("file_path")) | .file_path' 2>/dev/null | head -1)

[ -z "$FILE_PATH" ] && exit 0

# Реагируем только на статьи блога и конфиги Hexo
case "$FILE_PATH" in
  *source/_posts/*|*_config*.yml)
    echo "📸 Генерация предпросмотра (скриншот)..."
    node "$PROJECT_DIR/.claude/hooks/screenshot-verify.js" "$FILE_PATH" 2>&1
    ;;
esac
```

Скрипт `screenshot-verify.js` снимает полную страницу через Puppeteer и сам управляет `hexo server`. Его логика укладывается в 4 шага:

1. Проверяет, запущен ли `hexo server` (`curl localhost:4000`)
2. Если сервер не поднят — запускает `hexo clean && hexo server`
3. Открывает нужную статью в Puppeteer и делает полноразмерный скриншот
4. Сохраняет PNG в `.claude-output/screenshots/` и печатает путь в вывод сессии

**Ключевые решения**:

- **Фильтр по пути** — срабатывает только для `source/_posts/*` и `_config*.yml`, не дёргая Puppeteer на каждом файле
- **Автоуправление `hexo server`** — поднимается сам и не плодит дубли процессов
- **`.claude-output/` в `.gitignore`** — временные скриншоты не попадают в репозиторий

---

## Кейс 4: проверка сборки Hexo перед коммитом

**Проблема**: один лишний пробел в YAML-шапке статьи — и после `git push` падает сборка в GitHub Actions. Простой `PreToolUse`-хук прогоняет `hexo generate` перед каждым `git commit` и не даёт закоммитить сломанный проект.

**Скрипт хука** `~/.claude/hooks/pre-tool-use-bash-guard.sh`:

```bash
#!/bin/bash
# PreToolUse hook: проверка сборки hexo перед git commit

INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // ""' 2>/dev/null)

# Перехватываем только git commit
echo "$COMMAND" | grep -q 'git commit' || exit 0

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"

# Проверяем сборку через hexo generate
cd "$PROJECT_DIR"
hexo generate > /dev/null 2>&1

if [ $? -ne 0 ]; then
    echo "Сборка hexo generate упала — проверьте формат статей перед коммитом." >&2
    exit 2
fi

exit 0
```

**Ключевые решения**:

- **Точечный перехват `git commit`** — `git add`, `git status` и прочие команды работают без задержек
- **Жёсткая блокировка при ошибке** — сообщение идёт в `stderr` с кодом `2` (по протоколу `exit 2` Claude читает причину блокировки именно из `stderr`, игнорируя `stdout`)
- **Тишина при успехе** — когда сборка зелёная, хук не засоряет вывод

---

## Сводная конфигурация всех четырёх хуков

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Agent",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.claude/hooks/pre_tool_use_agent_guard.py"
          }
        ]
      },
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "bash ~/.claude/hooks/pre-tool-use-bash-guard.sh"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "bash /path/to/project/.claude/hooks/screenshot-hook.sh"
          }
        ]
      },
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "bash ~/.claude/hooks/clang-format.sh"
          }
        ]
      }
    ]
  }
}
```

| Hook | Событие | matcher | Назначение |
|------|------|---------|------|
| Страж Agent | PreToolUse | `Agent` | Запрещает запускать Agent ради простых локальных операций |
| Проверка сборки Hexo | PreToolUse | `Bash` | Проверяет сборку перед `git commit` |
| Скриншот-проверка | PostToolUse | `Write\|Edit` | Делает скриншот после правки статьи |
| clang-format | PostToolUse | `Write\|Edit` | Автоматически форматирует C++-файлы |

---

## Итоги

Главная ценность Hooks — **превращать прошлые ошибки в автоматическую линию обороны**. Каждый из четырёх скриптов закрывает конкретную боль: лишние запуски агентов, разброс стиля кода, поехавшую вёрстку и сломанные сборки. Вместо того чтобы помнить об этом вручную, вы перекладываете контроль на скрипты.

Три правила при написании собственных хуков:

- **Точная фильтрация** — чем конкретнее `matcher` и проверка путей, тем меньше ложных срабатываний
- **Безопасный отказ** — случайная ошибка внутри хука не должна тормозить работу (если блокировка не является его прямой целью)
- **Понятный фидбэк** — при блокировке чётко сообщайте в `stderr`, что именно не так и как это исправить

---

## Навигация по серии

- Оглавление: [Claude Code в продакшене · Оглавление](/ru/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Предыдущая статья: [Кастомная строка состояния Claude Code: разбор скрипта](/ru/2026/04/17/ai-tools/claude-code-custom-statusline/)
- Следующая статья: [Как устроен RAG: принцип «внешней памяти» для ИИ](/ru/2026/04/07/ai-tools/what-is-rag/)
- Читайте также: [Практическое руководство Antigravity · Оглавление](/ru/2026/11/28/antigravity/antigravity-series-index/)
