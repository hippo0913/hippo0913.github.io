---
title: "Hooks в AGY: hooks.json, перехват событий и overwrite"
date: 2026-11-28 18:40:00
updated: 2026-11-28 18:40:00
tags:
  - Antigravity
  - Gemini
  - Hooks и автоматизация
categories:
  - Практика Antigravity
series: antigravity
series_index: 7
description: "Разбор hooks.json в Antigravity: 6 событий цикла, протокол stdio, блокировка и overwrite в PreToolUse, защита Stop от циклов и готовые скрипты."
cover: /img/antigravity/07-hooks-cover.webp
---

Последняя ловушка из 5-й статьи про Rules закономерно приводит к `hooks.json`.

Как бы строго вы ни написали Rules, это всё равно **мягкие ограничения** внутри промпта. В длинной сессии с десятками вызовов модель вполне может забыть строчку «категорически запрещён `git push --force`» или запустить голый `pytest`, залив контекст тысячами строк стектрейса.

**Lifecycle Hooks** в Antigravity страхуют всё то, что нельзя оставлять на «сознательность» модели. Они не договариваются с LLM, а встроены прямо в фиксированные точки цикла исполнения агента: в нужный момент рантайм **синхронно и с блокировкой** передаёт JSON-контекст в `stdin` вашего скрипта и по JSON-ответу из `stdout` решает, пропустить вызов, заблокировать, переписать аргументы или вернуть агента дочинить тесты.

<!-- more -->

---

## 1. Где лежит конфиг и как он устроен

Все хуки описываются в одном файле `hooks.json`, который может находиться в трёх местах по области действия:

| Путь | Область действия | Типовое применение |
| :--- | :--- | :--- |
| `.agents/hooks.json` | Текущий проект (коммитится в Git) | Командная блокировка опасных команд, автолинтер, приёмочные ворота |
| `~/.gemini/config/hooks.json` | Все воркспейсы на машине | Глобальный аудит и личные защитные правила |
| `plugins/<name>/hooks.json` | Пока включён соответствующий плагин | Охранные и проверочные скрипты в составе плагина |

{% note warning %}
**Жёсткая особенность плагинов**: загрузчик читает только `<plugin_dir>/hooks.json` прямо в корне плагина. При импорте расширений Gemini CLI (`gemini-extension.json`) или Claude Code (`.claude-plugin/plugin.json`) через `agy plugin import` / `install` установщик сам перенесёт `hooks/hooks.json` в корень; но для **нативных плагинов Antigravity** (с `plugin.json`, `.antigravity-plugin/plugin.json`, `.gemini-plugin/plugin.json` или подключённых через `plugins.json`) такой перенос не выполняется — файл обязан лежать в корне плагина.
{% endnote %}

### 1. Структура файла и правила слияния

Корень `hooks.json` — это JSON-объект, где **каждый верхний ключ задаёт имя вашего хука**, а внутри обработчики сгруппированы по именам событий:

```json
{
  "safety-gate": {
    "enabled": true,
    "PreToolUse": [
      {
        "matcher": "run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ./scripts/pre-tool-guard.py",
            "timeout": 10
          }
        ]
      }
    ]
  },
  "post-lint": {
    "PostToolUse": [
      {
        "matcher": "edit_file|write_file",
        "hooks": [
          {
            "command": "./scripts/post-tool-lint.sh",
            "timeout": 15
          }
        ]
      }
    ]
  },
  "stop-test-gate": {
    "enabled": false,
    "Stop": [
      {
        "type": "command",
        "command": "./scripts/stop-test-gate.sh",
        "timeout": 25
      }
    ]
  }
}
```

Три важные детали конфигурации:
- **Быстрое отключение**: добавьте `"enabled": false` на уровне именованного хука, чтобы временно выключить всю группу без удаления JSON.
- **Слияние из нескольких источников**: хуки из проекта, глобального конфига и плагинов, подписанные на одно событие, объединяются и **выполняются последовательно**.
- **Запуск и таймаут**: сейчас поддерживается только `"type": "command"` (можно опустить, используется по умолчанию). На Unix команда запускается через `sh -c`, на Windows — через `cmd /c`, символ `~` раскрывается в домашний каталог; `timeout` по умолчанию равен **30 секундам**.

### 2. Рабочая директория процесса и переменные плагина (частая ловушка)

Дочерний процесс хука стартует **в директории, где лежит сам `hooks.json`** (например, `.agents/` или `plugins/<name>/`), а не в рабочей директории проекта агента. Поэтому в примере выше `./scripts/pre-tool-guard.py` срабатывает напрямую, но для работы с файлами репозитория (`git`, `pytest`) скрипт обязан взять поле `cwd` из `stdin` JSON.

Если хук поставляется в составе плагина, рантайм передаёт ему две переменные окружения:
- `PLUGIN_ROOT` — корневой каталог плагина;
- `PLUGIN_DATA` — постоянный каталог данных установленного плагина (тот же, что получают MCP-серверы плагина).

Эти переменные **не подставляются шаблонизатором в строку `command`**, а передаются как обычные переменные окружения процесса. Скрипты плагина вызывайте относительными путями, а к кешу обращайтесь через shell-переменную:

```json
{
  "command": "./hooks/check.sh --cache \"$PLUGIN_DATA\""
}
```

---

## 2. Шесть событий жизненного цикла и схема исполнения

Antigravity предоставляет **6 событий жизненного цикла**. По структуре они делятся на два типа: **инструментальные события** (`PreToolUse` / `PostToolUse`) имеют сгруппированный формат (Grouped) с обязательными `matcher` и массивом `hooks`, а остальные **4 события цикла** — плоский формат (Flat), сразу массив обработчиков.

![Шесть событий жизненного цикла Hooks в Antigravity и цепочка принятия решений](/img/antigravity/07-hooks-lifecycle-map.webp)

Компактная шпаргалка для быстрой настройки:

| Событие | Когда срабатывает | Формат и Matcher | Ключевые входные данные и возможности управления |
| :--- | :--- | :--- | :--- |
| `SessionStart` | Один раз при старте новой сессии | Flat (без matcher) | Общие метаданные → `injectSteps` для стартовых подсказок |
| `PreInvocation` | Перед каждым запросом к модели | Flat (без matcher) | `invocationNum`/`initialNumSteps` → `injectSteps`, `terminationBehavior: "terminate"` |
| `PreToolUse` | Перед вызовом конкретного инструмента | Grouped (регулярка `matcher`) | `toolCall`/`stepIdx` → `decision` (`allow`/`deny`/`ask`/`force_ask`), `reason`, `permissionOverrides`, `overwrite` |
| `PostToolUse` | После завершения вызова инструмента | Grouped (регулярка `matcher`) | Тот же `toolCall.id` и `error` при сбое → возвращает пустой объект `{}` |
| `PostInvocation` | После окончания раунда вызовов инструментов | Flat (без matcher) | Как у `PreInvocation` → `injectSteps`, `terminationBehavior` (`"force_continue"` / `"terminate"`) |
| `Stop` | Перед выходом из цикла исполнения | Flat (без matcher) | `executionNum`/`terminationReason`/`fullyIdle`/`continuationActive` → `decision: "continue"` + `reason` |

Вот как все 6 событий ложатся на один цикл исполнения агента:

{% mermaid %}
flowchart TD
    S["SessionStart (старт сессии)"] --> PRE_INV["PreInvocation (до запроса модели)"]
    PRE_INV -->|"terminationBehavior: terminate"| STOP
    PRE_INV -->|"Продолжить (с опциональным injectSteps)"| MODEL["Ответ модели / вызовы инструментов"]
    MODEL -->|"Без инструментов (NO_TOOL_CALL)"| STOP["Stop (приёмка перед выходом)"]
    MODEL -->|"Вызов инструмента"| PRE_TOOL["PreToolUse (проверка matcher)"]
    PRE_TOOL -->|"deny"| FEEDBACK["Отказ возвращается модели"]
    PRE_TOOL -->|"allow / ask / force_ask + overwrite"| TOOL["Выполнение инструмента (с новыми аргументами)"]
    TOOL --> POST_TOOL["PostToolUse (тот же toolCall.id + error)"]
    FEEDBACK --> POST_INV["PostInvocation (конец раунда)"]
    POST_TOOL --> POST_INV
    POST_INV -->|"terminate"| STOP
    POST_INV -->|"Продолжить / force_continue"| PRE_INV
    STOP -->|"continuationActive == true или не NO_TOOL_CALL"| END["Завершить ход, вернуть ответ пользователю"]
    STOP -->|"decision: continue + reason"| PRE_INV
{% endmermaid %}

Две малоизвестные, но крайне полезные детали протокола:
- **`injectSteps` в `PreInvocation` поддерживает 3 актуальных типа** (`ephemeralMessage` устарел):
  1. `{"systemMessage": {"systemMessage": "...", "metadata": {...}}}` — сохраняется в истории; значение обязано быть вложенным объектом, не строкой. Чтобы показать Markdown **напрямую пользователю, не отправляя модели**, положите текст в `metadata.user_markdown`, а `systemMessage` оставьте пустым `""`.
  2. `{"userMessage": "..."}` — внедряет пользовательское сообщение (обычная строка).
  3. `{"errorMessage": {"userMessage": "..."}}` — показывает ошибку пользователю без отправки модели; в режиме `-p` выставляет ненулевой код возврата, но сам по себе цикл **не прерывает** — для немедленной остановки добавляйте `"terminationBehavior": "terminate"`.
- **Значения `terminationReason` в `Stop`**: соответствуют `ExecutorTerminationReason` без префикса `EXECUTOR_TERMINATION_REASON_` — `NO_TOOL_CALL`, `MAX_INVOCATIONS`, `MAX_FORCED_INVOCATIONS`, `MAX_TOKEN_BUDGET_EXCEEDED`, `ERROR`, `USER_CANCELED`, `TERMINAL_STEP_TYPE`, `TERMINAL_CUSTOM_HOOK`, `INJECTED_RESPONSE`. Обязательно проверяйте это поле, чтобы не заставлять агента продолжать после ручного `Ctrl+C` (`USER_CANCELED`) или системной ошибки (`ERROR`).

---

## 3. Три критичных нюанса протокола Stdin / Stdout

Интерфейс предельно простой: JSON на `stdin` → JSON на `stdout`. Но на практике скрипты чаще всего ломаются в трёх местах.

### 1. Все ключи строго в camelCase (protojson)

В `stdin` каждого события приходит общий блок метаданных:

```json
{
  "conversationId": "ec33ebf9-0cba-4100-8142-c61503f6c587",
  "workspacePaths": ["/home/user/demo-app"],
  "transcriptPath": "/home/user/.gemini/antigravity-cli/brain/ec33ebf9-0cba-4100-8142-c61503f6c587/.system_generated/logs/transcript.jsonl",
  "artifactDirectoryPath": "/home/user/.gemini/antigravity-cli/brain/ec33ebf9-0cba-4100-8142-c61503f6c587",
  "modelName": "auto",
  "lastUserInput": "Fix the failing unit test",
  "hookEventName": "PreToolUse",
  "cwd": "/home/user/demo-app"
}
```

После Claude Code легко по привычке написать `.tool_name`, `.hook_event_name` или `.session_id` и получить `null`: Antigravity сериализует события через protojson, поэтому **все поля верхнего уровня записаны в camelCase** (`conversationId`, `stepIdx`, `toolCall`, `hookEventName`). Единственное исключение — аргументы внутри `toolCall.args` (например, `CommandLine` у `run_command`), которые сохраняют регистр схемы самого инструмента.

### 2. `transcriptPath` и `artifactDirectoryPath` зависят от точки входа

Для одного и того же репозитория имя продуктового каталога в путях меняется в зависимости от клиента:

| Клиент | Имя продуктового каталога в пути |
| :--- | :--- |
| `agy` CLI | `antigravity-cli/` |
| Antigravity 2.0 Desktop | `antigravity/` |
| Antigravity IDE | `antigravity-ide/` |

Поэтому никогда не собирайте пути к `transcript.jsonl` или артефактам вручную через `~/.gemini/antigravity/...` — всегда берите `transcriptPath` и `artifactDirectoryPath` прямо из `stdin`.

### 3. Регулярные выражения `matcher` и имена инструментов

Поле `matcher` в `PreToolUse` и `PostToolUse` — это регулярное выражение по имени инструмента (образуется из типа шага отбрасыванием префикса `CORTEX_STEP_TYPE_` и переводом в нижний регистр):

- `"*"` или `""` — любой инструмент;
- `"run_command"` — точное совпадение с запуском команд;
- `"run_command|read_file"` — любой из перечисленных;
- `"browser_.*"` — все браузерные инструменты по префиксу.

---

## 4. Три боевых скрипта с проверкой через `stdin`/`stdout`

Удобная привычка при отладке хуков — не запускать ради каждого теста целую сессию с моделью, а кормить скрипт тестовым JSON через `echo '{...}' | ./script`, проверяя чистоту `stdout` и диагностику в `stderr`.

![Проверка протокола stdin/stdout для PreToolUse (блокировка и overwrite) и Stop](/img/antigravity/07-hooks-protocol-demo.webp)

### Скрипт 1: `PreToolUse` — блокировка опасных команд и `overwrite` аргументов

Базовый охранный скрипт, который решает сразу три задачи:
1. При `rm -rf /` или `git push --force` — жёстко возвращает `deny`;
2. При `git push` / `kubectl apply` / `npm publish` — возвращает `force_ask`, **игнорируя** ранее сохранённый «Always Allow», чтобы требовать подтверждение каждый раз;
3. При голом `pytest` без `--tb=` — возвращает `allow` + `overwrite`, дописывая `--tb=short -q`, чтобы длинный traceback не забивал контекст.

Файл `.agents/scripts/pre-tool-guard.py`:

```python
#!/usr/bin/env python3
import json
import re
import sys

payload = json.load(sys.stdin)
tool = payload.get("toolCall", {})
args = tool.get("args", {})
cmd = args.get("CommandLine", "")
cwd = payload.get("cwd", "")

# 1. Жёсткая блокировка деструктивных команд
DENY_PATTERNS = [
    (r"(^|[;&|]\s*)rm\s+-rf\s+(/|~|\$HOME|\*)(\s|$)", "Запрещено выполнять rm -rf для корня, домашней папки или маски *"),
    (r"\bgit\s+push\b.*(--force|-f\b)", "Прямой git push --force запрещён — проверьте правила защиты ветки"),
]
for pattern, reason in DENY_PATTERNS:
    if re.search(pattern, cmd):
        print(f"[pre-tool-guard] DENY step={payload.get('stepIdx')} cwd={cwd} cmd={cmd}", file=sys.stderr)
        print(json.dumps({"decision": "deny", "reason": reason}, ensure_ascii=False))
        sys.exit(0)

# 2. Принудительное подтверждение для команд с внешними побочными эффектами (игнорирует Always Allow)
if re.search(r"\b(git\s+push|kubectl\s+apply|npm\s+publish)\b", cmd):
    print(json.dumps({
        "decision": "force_ask",
        "reason": f"Обнаружена команда с внешним эффектом, требуется ручное подтверждение: {cmd}"
    }, ensure_ascii=False))
    sys.exit(0)

# 3. Безопасная подмена параметров (поверхностное слияние верхнего уровня)
if re.match(r"^\s*pytest(\s|$)", cmd) and "--tb=" not in cmd:
    rewritten = f"{cmd.strip()} --tb=short -q"
    print(f"[pre-tool-guard] OVERWRITE: {cmd!r} -> {rewritten!r}", file=sys.stderr)
    print(json.dumps({
        "decision": "allow",
        "overwrite": {"CommandLine": rewritten}
    }, ensure_ascii=False))
    sys.exit(0)

print(json.dumps({"decision": "allow"}))
```

Локальная проверка трёх сценариев:

```bash
# 1) Принудительный пуш -> deny
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":12,"toolCall":{"id":"toolu_01","name":"run_command","args":{"CommandLine":"git push origin main --force"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
[pre-tool-guard] DENY step=12 cwd=/home/user/demo-app cmd=git push origin main --force
{"decision": "deny", "reason": "Прямой git push --force запрещён — проверьте правила защиты ветки"}

# 2) Голый pytest -> allow + overwrite
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":15,"toolCall":{"id":"toolu_02","name":"run_command","args":{"CommandLine":"pytest tests/api"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
[pre-tool-guard] OVERWRITE: 'pytest tests/api' -> 'pytest tests/api --tb=short -q'
{"decision": "allow", "overwrite": {"CommandLine": "pytest tests/api --tb=short -q"}}

# 3) Обычный push -> force_ask
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":18,"toolCall":{"id":"toolu_03","name":"run_command","args":{"CommandLine":"git push origin feat/hooks"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
{"decision": "force_ask", "reason": "Обнаружена команда с внешним эффектом, требуется ручное подтверждение: git push origin feat/hooks"}
```

Два важных свойства `overwrite`:
1. **Поверхностное слияние верхнего уровня (shallow top-level merge)**: каждый ключ в `overwrite` целиком заменяет одноимённый верхний ключ в `args`. Для вложенного объекта глубокого слияния нет — нужно сначала прочитать исходный объект из `stdin`, дополнить его и передать обратно целиком.
2. **Модель получает уведомление о подмене**: выполняется и записывается в историю изменённый вызов, но модель помнит исходный. Чтобы она не путалась из-за неожиданного формата вывода, Antigravity автоматически добавляет к результату инструмента префикс с перечнем переписанных ключей.

### Скрипт 2: `PostToolUse` — автозапуск линтера после правок

В `PostToolUse` приходит тот же `toolCall.id`, что был в `PreToolUse` (удобно для замеров длительности и аудита), а при ошибке — поле `error`.

Скрипт ниже вешается на `edit_file|write_file`: если сам инструмент упал, просто логирует и выходит; при успехе переходит в `cwd` из payload, прогоняет автофикс для `.py`, **уводит весь вывод в `stderr` (`>&2`)** и строго возвращает `{}` в `stdout`.

Файл `.agents/scripts/post-tool-lint.sh` (не забудьте `chmod +x`):

```bash
#!/usr/bin/env bash
set -euo pipefail

PAYLOAD="$(cat)"
TOOL_ID="$(jq -r '.toolCall.id // ""' <<<"$PAYLOAD")"
TOOL_NAME="$(jq -r '.toolCall.name // ""' <<<"$PAYLOAD")"
TOOL_ERR="$(jq -r '.error // ""' <<<"$PAYLOAD")"
CWD="$(jq -r '.cwd // ""' <<<"$PAYLOAD")"
TARGET="$(jq -r '.toolCall.args.Path // ""' <<<"$PAYLOAD")"

# 1. Если сам инструмент завершился с ошибкой — не запускаем линтер
if [[ -n "$TOOL_ERR" ]]; then
  echo "[post-lint] skip failed call id=$TOOL_ID tool=$TOOL_NAME err=$TOOL_ERR" >&2
  printf '{}\n'
  exit 0
fi

# 2. Переходим в cwd из payload (а не папку hooks.json), весь вывод — в stderr
if [[ -n "$CWD" && -d "$CWD" && "$TARGET" == *.py ]]; then
  echo "[post-lint] checking $TARGET in $CWD (id=$TOOL_ID)" >&2
  (cd "$CWD" && ruff check --fix "$TARGET" >&2) || true
fi

# 3. По протоколу PostToolUse в stdout возвращается строго пустой JSON-объект
printf '{}\n'
```

Проверка чистоты `stdout`:

```bash
# Успешный вызов инструмента
$ echo '{"hookEventName":"PostToolUse","cwd":"/home/user/demo-app","stepIdx":6,"toolCall":{"id":"toolu_04","name":"edit_file","args":{"Path":"src/app.py"}}}' \
  | .agents/scripts/post-tool-lint.sh
[post-lint] checking src/app.py in /home/user/demo-app (id=toolu_04)
{}

# Сбойный вызов инструмента (есть поле error)
$ echo '{"hookEventName":"PostToolUse","cwd":"/home/user/demo-app","stepIdx":7,"error":"exit status 1","toolCall":{"id":"toolu_05","name":"run_command","args":{"CommandLine":"npm test"}}}' \
  | .agents/scripts/post-tool-lint.sh
[post-lint] skip failed call id=toolu_05 tool=run_command err=exit status 1
{}
```

### Скрипт 3: `Stop` — приёмочные ворота и защита от зацикливания через `continuationActive`

Самый полезный сценарий для `Stop` — автоматическая приёмка: когда модель решает завершить ход, хук прогоняет быстрые юнит-тесты. Если тесты падают, скрипт возвращает `{"decision": "continue", "reason": "..."}`, и агент возвращается в цикл чинить поломку.

**Критичная опасность**: если окружение тестов сломано или модель не справляется за одну попытку, `Stop`-хук без предохранителя будет бесконечно возвращать агента в цикл до срабатывания `MAX_FORCED_INVOCATIONS`.

Обязательны два предохранителя:
1. Если `terminationReason != "NO_TOOL_CALL"` — немедленно пропускать (не мешать отмене пользователем, ошибкам, лимитам и остановкам от других хуков);
2. Если `continuationActive == true` — немедленно пропускать: это флаг того, что текущий ход уже был продлён `Stop`-хуком, и он сбросится обратно в `false` только с новым сообщением пользователя.

Файл `.agents/scripts/stop-test-gate.sh` (не забудьте `chmod +x`):

```bash
#!/usr/bin/env bash
set -euo pipefail

PAYLOAD="$(cat)"
REASON="$(jq -r '.terminationReason // ""' <<<"$PAYLOAD")"
CONT="$(jq -r '.continuationActive // false' <<<"$PAYLOAD")"
EXEC_NUM="$(jq -r '.executionNum // 0' <<<"$PAYLOAD")"
CWD="$(jq -r '.cwd // ""' <<<"$PAYLOAD")"

# 1. При нештатном завершении (отмена, ошибка, лимит, другой хук) сразу пропускаем
if [[ "$REASON" != "NO_TOOL_CALL" ]]; then
  echo "[stop-gate] skip: terminationReason=$REASON" >&2
  jq -nc '{"decision":"stop"}'
  exit 0
fi

# 2. Защита от зацикливания: ход уже продлевался Stop-хуком
if [[ "$CONT" == "true" ]]; then
  echo "[stop-gate] skip: continuationActive=true (executionNum=$EXEC_NUM)" >&2
  jq -nc '{"decision":"stop"}'
  exit 0
fi

# 3. Переходим в cwd агента и гоняем быстрые тесты (вывод строго в stderr)
if [[ -n "$CWD" && -d "$CWD" ]]; then
  if ! (cd "$CWD" && pytest -q --tb=short >&2); then
    echo "[stop-gate] test check failed in $CWD" >&2
    jq -nc --arg r "Приёмка не пройдена: юнит-тесты упали. Найдите и исправьте падающие тесты перед завершением хода." \
      '{"decision":"continue","reason":$r}'
    exit 0
  fi
fi

jq -nc '{"decision":"stop"}'
```

Проверка всех трёх состояний (первый перехват, срабатывание предохранителя, отмена пользователем):

```bash
# 1) Первая попытка завершиться с упавшими тестами -> continue + reason
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":0,"terminationReason":"NO_TOOL_CALL","fullyIdle":true,"continuationActive":false}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] test check failed in /tmp/demo
{"decision":"continue","reason":"Приёмка не пройдена: юнит-тесты упали. Найдите и исправьте падающие тесты перед завершением хода."}

# 2) Повторный выход после продления (continuationActive: true) -> предохранитель пропускает
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":1,"terminationReason":"NO_TOOL_CALL","fullyIdle":true,"continuationActive":true}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] skip: continuationActive=true (executionNum=1)
{"decision":"stop"}

# 3) Отмена пользователем (USER_CANCELED) -> никогда не продлеваем
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":0,"terminationReason":"USER_CANCELED","fullyIdle":true,"continuationActive":false}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] skip: terminationReason=USER_CANCELED
{"decision":"stop"}
```

---

## 5. Типовые грабли, текущие ограничения и отличия от Claude Code

Четыре практических ограничения, о которых лучше помнить с первого дня:

1. **Все хуки синхронные и блокирующие — асинхронного режима нет**
   Пока работает скрипт, цикл агента стоит (таймаут по умолчанию — 30 секунд). Не вешайте полный `npm run build` или долгие интеграционные тесты на `PostToolUse`: держите точечный форматтер (`ruff` / `prettier`) в пределах 1–3 секунд, а тяжёлые проверки переносите в `Stop` или отдельные задачи.
2. **Рабочая папка процесса ≠ рабочая папка агента**
   Процесс запускается там, где лежит `hooks.json` (обычно `.agents/`). Относительные пути к `package.json` или вызов `git status` без предварительного `cd` в `.cwd` из `stdin` будут падать.
3. **Одна лишняя не-JSON строка в `stdout` ломает парсинг**
   Забытый отладочный `echo` или неперенаправленный вывод `ruff`/`pytest`/`git` в `stdout` полностью срывают разбор ответа. Железное правило: **всё, кроме финального JSON, перенаправляйте в `>&2` (stderr)**.
4. **Пока поддерживается только `type: "command"`**
   HTTP-вебхуки и prompt-based хуки (вторичная проверка малой моделью) нативно пока не поддерживаются. Если нужен HTTP-вызов или внешний сервис, оборачивайте его в shell/Python-скрипт типа `command` и контролируйте `timeout`.

Если вы переносите хуки с Claude Code, обратите внимание на три ключевых расхождения:

| Критерий | Antigravity (AGY) | Claude Code |
| :--- | :--- | :--- |
| **Расположение конфига** | Отдельный `hooks.json` (`.agents/`, `~/.gemini/config/` или корень плагина), именованные группы с переключателем `enabled` | Секция `hooks` внутри `settings.json` / `settings.local.json` |
| **Стиль ключей Payload** | Строго **camelCase** (protojson: `conversationId`, `hookEventName`, `toolCall`, `stepIdx`) | Преимущественно **snake_case** (`session_id`, `hook_event_name`, `tool_name`, `tool_input`) |
| **Уникальные события и подмена** | Гранулярные `PreInvocation` / `PostInvocation` (`injectSteps`, `metadata.user_markdown`, `force_continue`) и поверхностный `overwrite` в `PreToolUse` | События `PreToolUse` / `PostToolUse` / `UserPromptSubmit` / `Stop` с иной схемой подмены и именованием |

В следующей статье разберём подключение внешних инструментов через MCP, ленивую загрузку схем и интерактивные интерфейсы `ui://` в MCP Apps. А если нужен продвинутый разбор хуков для командного репозитория (лексический парсинг, heredoc и Python AST против обхода через `bash -c` / `python -c`), смотрите [Инженерная практика #3: проектная изоляция `.agent/`, двухпротокольные Hooks и read-only плагины DB/Redis](/ru/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/).

---

## Навигация по серии

- Содержание: [Практические заметки по Google Antigravity (AGY) · Содержание](/ru/2026/11/28/antigravity/antigravity-series-index/)
- Предыдущая статья: [Skills в AGY: прогрессивная загрузка `SKILL.md` и ранбуки](/ru/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/)
- Следующая статья: [MCP и MCP Apps в AGY: `agy mcp`, ленивая загрузка и `ui://`](/ru/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)
