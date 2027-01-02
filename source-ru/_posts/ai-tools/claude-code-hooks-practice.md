---
title: "Практика Claude Code Hooks: уведомления о завершении задач"
date: 2026-03-25 15:30:00
updated: 2027-01-02 20:45:00
tags:
  - Claude Code
  - Hooks и автоматизация
categories:
  - ИИ-инструменты
series: claude-code
series_index: 30
description: "Настраиваем уведомления на рабочий стол и в Feishu (Lark) через Claude Code Hooks по завершении задачи: готовые скрипты, конфиги и разбор 5 граблей."
cover: /img/covers/claude-extensions.webp
---

> 💬 hippo: это реальная запись настройки уведомлений через Claude Code Hooks. На пути от «вроде работает» до «удобно каждый день» попалось немало граблей — делюсь готовыми скриптами и разбором ошибок.

---

## 1. Зачем вообще нужны уведомления?

Знакомый сценарий:

- запускаете в Claude Code долгую задачу (например, переработку 28 статей блога)
- переключаетесь на другие дела или уходите за кофе
- возвращаетесь и видите, что агент давно всё закончил, а вы об этом не знали

**Гораздо удобнее получать уведомление сразу по завершении.**

Именно для таких задач и созданы Hooks.

<!-- more -->

---

## 2. Итоговый результат

### Уведомление на рабочем столе

![Уведомление на рабочем столе](/img/claude-code/hooks-desktop-notify.webp)

Показывает краткое содержание последней задачи и число вызовов инструментов.

### Карточка в Feishu (Lark)

![Карточка уведомления в Feishu](/img/claude-code/hooks-feishu-card.webp)

Интерактивная карточка содержит:
- время завершения
- количество вызовов инструментов
- краткое описание задачи

---

## 3. Пошаговая реализация

### 3.1 Создаём скрипты уведомлений

**Скрипт десктопных уведомлений** `.claude/hooks/notify.sh`:

```bash
#!/bin/bash
# Хук системных уведомлений для Claude Code

INPUT=$(cat)
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // ""')

# Извлекаем последнее реальное сообщение пользователя из транскрипта
get_last_user_message() {
  if [ -f "$TRANSCRIPT_PATH" ]; then
    grep '"type":"user"' "$TRANSCRIPT_PATH" 2>/dev/null | \
      jq -c 'select(.message.content[0].tool_use_id == null) | select(.message.content[0].text | test("^<ide|system-reminder") | not)' 2>/dev/null | \
      tail -1 | \
      jq -r '.message.content[0].text' 2>/dev/null | \
      cut -c1-80
  fi
}

# Подсчитываем количество вызовов инструментов
get_tool_count() {
  if [ -f "$TRANSCRIPT_PATH" ]; then
    grep -c '"type":"tool_use"' "$TRANSCRIPT_PATH" 2>/dev/null || echo "0"
  else
    echo "0"
  fi
}

LAST_MESSAGE=$(get_last_user_message)
if [ -z "$LAST_MESSAGE" ] || [ "$LAST_MESSAGE" = "null" ]; then
  LAST_MESSAGE="Задача завершена"
fi

TOOL_COUNT=$(get_tool_count)

# Уведомление для macOS
if command -v osascript &> /dev/null; then
  osascript -e "display notification \"$LAST_MESSAGE\nВызовов инструментов: $TOOL_COUNT\" with title \"✅ Claude Code завершил задачу\"" 2>/dev/null
fi

# Уведомление для Linux (notify-send)
if command -v notify-send &> /dev/null; then
  notify-send "✅ Claude Code завершил задачу" "$LAST_MESSAGE\nВызовов инструментов: $TOOL_COUNT" 2>/dev/null
fi

exit 0
```

**Скрипт уведомлений в Feishu (Lark)** `.claude/hooks/feishu-notify.sh`:

```bash
#!/bin/bash
# Хук отправки карточек в Feishu для Claude Code

INPUT=$(cat)
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // ""')

# Читаем Webhook из переменной окружения (не хардкодим в репозитории)
WEBHOOK_URL="${FEISHU_WEBHOOK_URL:-}"
[ -z "$WEBHOOK_URL" ] && exit 0

# Извлекаем текст задачи и число вызовов (переиспользуем функции из notify.sh)
TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')
LAST_MESSAGE="${LAST_MESSAGE:-Задача завершена}"
TOOL_COUNT="${TOOL_COUNT:-0}"

# Собираем JSON через jq, чтобы кавычки и переносы строк не ломали запрос
PAYLOAD=$(jq -n \
  --arg ts "$TIMESTAMP" \
  --arg count "$TOOL_COUNT" \
  --arg msg "$LAST_MESSAGE" \
  '{
    msg_type: "interactive",
    card: {
      config: { wide_screen_mode: true },
      header: {
        title: { tag: "plain_text", content: "✅ Claude Code: задача завершена" },
        template: "green"
      },
      elements: [
        {
          tag: "div",
          fields: [
            { is_short: true, text: { tag: "lark_md", content: ("**Время**\n" + $ts) } },
            { is_short: true, text: { tag: "lark_md", content: ("**Вызовов инструментов**\n" + $count) } }
          ]
        },
        {
          tag: "div",
          text: { tag: "lark_md", content: ("**Описание задачи**\n" + $msg) }
        }
      ]
    }
  }')

curl -s -X POST "$WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD" > /dev/null 2>&1

exit 0
```

### 3.2 Подключаем хуки в конфиге

Добавьте в `.claude/settings.json`:

```json
{
  "hooks": {
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/notify.sh"
          },
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/feishu-notify.sh"
          }
        ]
      }
    ]
  }
}
```

### 3.3 Получаем адрес Feishu Webhook

1. Откройте групповой чат в Feishu и перейдите в «Настройки» → «Боты группы»
2. Нажмите «Добавить бота» → выберите «Пользовательский бот (Custom Bot)»
3. Скопируйте выданный URL вебхука

---

## 4. Пять граблей, на которые я наступил

### Грабли 1: `Stop` vs `SessionEnd`

Сначала я повесил скрипт на `SessionEnd`, и получил не то, что ожидал:
- уведомление приходило только при закрытии сессии (выход или `/clear`)
- после завершения отдельной задачи ничего не происходило

**Как правильно**: используйте событие `Stop` — оно срабатывает каждый раз, когда Claude заканчивает ответ.

| Событие | Когда срабатывает | Назначение |
|------|---------|------|
| `Stop` | Claude завершил ответ | ✅ Уведомление о завершении задачи |
| `SessionEnd` | Закрытие сессии | Быстрая очистка (таймаут всего 1,5 с) |

### Грабли 2: у события `Stop` нет поля `reason`

В документации у `SessionEnd` есть поле `reason`, а у `Stop` его нет.

Я пытался читать `reason` из `Stop` и стабильно получал `unknown`.

**Как правильно**: входной JSON события `Stop` выглядит так:

```json
{
  "hook_event_name": "Stop",
  "session_id": "xxx",
  "transcript_path": "/path/to/transcript.jsonl",
  "stop_hook_active": false
}
```

Текст задачи нужно доставать из файла `transcript_path`, а не из поля `reason`.

### Грабли 3: записи `type: "user"` в транскрипте — это не только ваши сообщения

В JSONL-транскрипте под `type: "user"` лежат сразу три сущности:
- реальные сообщения пользователя
- возвраты инструментов (`tool_result`)
- служебные события IDE (например, `<ide_opened_file>`)

**Как правильно**: отфильтруйте служебные записи перед чтением текста:

```bash
grep '"type":"user"' "$TRANSCRIPT_PATH" | \
  jq -c 'select(.message.content[0].tool_use_id == null) | select(.message.content[0].text | test("^<ide|system-reminder") | not)'
```

### Грабли 4: формат карточек Feishu

Бот Feishu принимает два основных формата:
- `text` — обычный текст: просто, но выглядит бедно
- `interactive` — карточка: наглядно, но требовательна к структуре JSON

Сначала карточка не отправлялась, потому что я ошибся со структурой `elements`: внутри блока `div` поле `fields` обязательно должно быть массивом.

**Правильная структура**:

```json
{
  "msg_type": "interactive",
  "card": {
    "header": { ... },
    "elements": [
      {
        "tag": "div",
        "fields": [
          { "is_short": true, "text": { "tag": "lark_md", "content": "..." } }
        ]
      }
    ]
  }
}
```

### Грабли 5: правки конфига хуков требуют перезапуска сессии

Это встроенная мера безопасности Claude Code:
- при старте сессии снимается снимок конфигурации хуков
- вся дальнейшая работа идёт по этому снимку
- внешние изменения файла не подхватываются на лету

**Как правильно**: после редактирования конфига перезапустите сессию или проверьте список через `/hooks`.


### Грабли 6: Семантика кодов выхода и защита от цикла `stop_hook_active` (проверка 2027-01)

При переводе `Stop` и `PreToolUse` из уведомлений в жёсткие гейты важно учитывать два правила контракта:

1. **Коды выхода**: `exit 0` разрешает выполнение; `exit 2` **блокирует действие и возвращает `stderr` обратно в Claude** для исправления; остальные ненулевые коды считаются неблокирующими ошибками.
2. **Защита от цикла в `Stop`**: Если `Stop`-хук возвращает `exit 2` при падении тестов, в начале скрипта проверяйте `stop_hook_active` из входного JSON — при значении `true` сразу завершайтесь с `exit 0`, чтобы не зациклить повторы.
---

## 5. Приёмы отладки

### Ручной тест скрипта

```bash
# Имитируем входной JSON события Stop
echo '{"hook_event_name": "Stop", "transcript_path": "/path/to/transcript.jsonl"}' | \
  bash .claude/hooks/notify.sh
```

### Проверка вебхука Feishu

```bash
export FEISHU_WEBHOOK_URL="https://open.feishu.cn/open-apis/bot/v2/hook/your-webhook-token"
curl -X POST "$FEISHU_WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d '{"msg_type":"text","content":{"text":"Тестовое сообщение"}}'
```

Ответ `{"StatusCode":0}` означает, что сообщение доставлено.

---

## 6. Итоги

Три вывода из этой практики:

1. **Hooks работают безотказно**: правило в `CLAUDE.md` модель может забыть, а хук сработает в 100% случаев
2. **Документацию стоит читать внимательно**: разница между `Stop` и `SessionEnd` и формат входного JSON описаны прямо в спецификации
3. **Отлаживайте по шагам**: формат транскрипта непростой, поэтому проверяйте каждый этап конвейера `grep`/`jq` отдельно

---

## Связанные статьи

- [Разбор документации: справочник Hooks](/ru/2026/03/27/ai-tools/official-docs/hooks/) — полный разбор официальной спецификации Hooks
- [Как эффективно работать с Claude Code: свод лучших практик](/ru/2026/03/12/ai-tools/claude-code-best-practice/) — моя сводная методика работы

---

*Последнее обновление: 2027-01-02*

## Навигация по серии

- Оглавление: [Полное руководство Claude Code · Оглавление](/ru/2026/03/12/ai-tools/claude-code-series-index/)
- Предыдущая статья: [Шпаргалка по CLI Claude Code: команды для 8 сценариев](/ru/2026/04/03/ai-tools/claude-code-cli-cheatsheet/)
- Следующая статья: [Практика Subagents в Claude Code: параллельная переработка 20 статей](/ru/2026/03/25/ai-tools/claude-code-subagent-practice/)
