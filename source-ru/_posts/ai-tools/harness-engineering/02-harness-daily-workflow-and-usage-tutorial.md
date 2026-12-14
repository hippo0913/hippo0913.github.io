---
title: "Практика Agent Harness: от одиночной сессии к мультиагентам"
date: 2026-12-10 09:20:00
updated: 2026-12-10 16:25:00
tags:
  - Рабочий процесс и старт
  - Мультиагентная оркестрация
  - Claude Code
  - Hooks и автоматизация
categories:
  - Инструменты ИИ
series: harness-engineering
series_index: 2
description: "Повседневная работа с Agent Harness: 6-шаговый цикл передачи сессий, 3-ролевые спринты, Git Worktree, шпаргалка CLI/SDK и восстановление."
cover: /img/harness-engineering/02-workflow-cover.webp
---

Даже когда структура, правила и песочница настроены по [руководству по сборке Agent Harness](/ru/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/), при реальной многодневной разработке всплывают четыре типовые проблемы: новая сессия не подхватывает вчерашний контекст, при заполнении окна непонятно — сжимать или сбрасывать, два параллельных агента перезаписывают файлы друг друга, а после сбоя непонятно, как аккуратно откатить состояние.

В этой статье собраны рабочие практики на каждый день: сначала разбираем 6-шаговый цикл одиночной сессии, трёхролевую схему и параллелизм через Git Worktree, а во второй половине — минимальные конфиги популярных CLI/SDK и таблицу аварийного восстановления.

<!-- more -->

---

## 1. 6-шаговый цикл одиночной сессии: от холодного старта до передачи

В новом окне контекст пуст. Если просто бросить «продолжай вчерашнюю фичу», модель нередко пропускает тесты или вскрывает десяток файлов, оставляя полуфабрикат.

В ноябре 2025 года Anthropic показала рабочий подход на базе трёх дисковых файлов из прошлой статьи (`init.sh`, `feature_list.json`, `claude-progress.txt`): каждая сессия идёт по жёсткому 6-шаговому циклу и закрывает ровно одну фичу:

| Шаг | Что делаем | Команды / файлы | Критерий готовности |
| :--- | :--- | :--- | :--- |
| 1. Ориентация (Orient) | Смотрим каталог, коммиты и журнал передачи | `pwd`, `git log -n 5 --oneline`, чтение `claude-progress.txt` и `feature_list.json` | Ясно, где остановились и какие пункты `passes: false` |
| 2. Проверка базы (Verify) | Убеждаемся, что среда и ветка живы | `./init.sh` + базовая проверка здоровья | База зелёная; если сломана — сначала чиним базу |
| 3. Выбор одной фичи (Pick One) | Берём ровно 1 пункт с `passes: false` | Фиксируем ID фичи и её шаги приёмки | Одна фича за раз, без распыления |
| 4. Сквозная проверка (E2E) | Гоняем типы, тесты и реальный браузер | `typecheck` / `test` + `@playwright/mcp` | Все сценарии и ассерты зелёные → меняем `passes` на `true` |
| 5. Атомарный коммит (Commit) | Коммитим только текущую фичу | `git add <files> && git commit -m "..."` | Рабочее дерево чистое, коммит легко откатить |
| 6. Запись передачи (Handoff) | Фиксируем итоги и риски | Дописываем блок в `claude-progress.txt` | Следующая сессия подхватит работу без расспросов |

На шаге 4 для проверки интерфейса читайте дерево доступности (Accessibility Tree) через `@playwright/mcp` вместо постоянных скриншотов — это экономит токены и делает клики с проверкой форм намного стабильнее.

Перед стартом агента можно самому прогнать ориентировку в терминале:

```bash
pwd && git status -s && git log -n 5 --oneline
tail -n 20 claude-progress.txt
./init.sh
```

Затем задаём стартовый промпт, фиксирующий 6-шаговый порядок:

```text
Выполни эту сессию строго по 6 шагам:
1. Запусти pwd, git status, git log -n 5 --oneline и прочитай claude-progress.txt и feature_list.json.
2. Запусти ./init.sh для проверки локальной базы; если уже есть регрессии, сначала почини их.
3. Выбери из feature_list.json ровно 1 приоритетный пункт с passes: false и реализуй его.
4. Прогони проверку типов, юнит-тесты и сквозную проверку по steps через @playwright/mcp; только после полного успеха переведи passes в true.
5. Сделай один чистый атомарный Git-коммит.
6. Допиши в конец claude-progress.txt итоги изменений, результаты проверок и открытые риски.
```

Запись передачи не должна превращаться в эссе — хватает четырёх строк:

```text
[2026-12-10 10:45] feature=AUTH-014 status=done commit=a3f91c2
verified: typecheck passed; vitest 42/42 passed; @playwright/mcp refresh flow passed
next: AUTH-015 (multi-device session kickout)
notes: логика сброса сессий зависит от Redis TTL — перед стартом убедись, что init.sh поднял локальный Redis
```

### Контекст почти полон: сжимать или сбрасывать в ноль?

| Параметр | Сжатие на месте (Compaction) | Жёсткий сброс + файлы (Hard Reset) |
| :--- | :--- | :--- |
| Как запускается | `/compact` в Claude Code, `compaction.buffer` в OpenCode (`"20%"` или `20000`) | Запись `claude-progress.txt` + коммит → новая чистая сессия |
| Плюс | Сохраняет текущую нить рассуждений без прогрева | Полностью сметает шум от ошибок и сбившийся курс |
| Цена | После нескольких сжатий теряются ранние детали и запреты | Новой сессии нужно заново прочитать файлы с диска |
| Когда выбирать | Продолжаете ту же фичу, ход работы ровный | Переход к новой фиче, несколько неудачных правок подряд или спешка модели |

Простое эмпирическое правило: если агент начал пропускать тесты, поспешно объявлять «готово» или третий ход подряд бьётся в одну и ту же ошибку — не тратьте время на `/compact`. Зафиксируйте состояние (или откатите грязные правки), обновите `claude-progress.txt` и откройте чистую сессию.

---

## 2. Трёхролевой спринт для долгих задач: Planner / Generator / Evaluator

Для изолированной задачи на час-два одиночной сессии хватает. Но на многодневном проекте с несколькими экранами и требованиями к качеству интерфейса один агент проседает в двух местах: под конец окна начинает халтурить, а при самопроверке сам себе ставит «отлично».

В марте 2026 года Anthropic Labs применила состязательный подход с разделением на три независимые роли:

- `Planner`: разворачивает 1–4 предложения исходной идеи в структурированную спецификацию с границами и вехами, не цементируя детали реализации раньше времени.
- `Generator`: отвечает только за текущий спринт — пишет код, сборку и базовые тесты.
- `Evaluator`: запускается в чистом контексте без переписки исполнителя, проверяет приложение вживую через `@playwright/mcp` и выставляет оценки.

Связующее звено между ролями — письменный **Sprint Contract (контракт спринта)** на диске. Перед кодингом `Generator` формирует список проверяемых сценариев, `Evaluator` дополняет граничные проверки, и работа начинается только после фиксации общих критериев приёмки.

Переходы состояний выглядят так:

{% mermaid %}
stateDiagram-v2
    [*] --> Planner: Вход 1–4 фразы задачи
    Planner --> SprintContract: Структурированная спецификация
    SprintContract --> Generator: Утверждённый контракт DoD
    Generator --> Evaluator: Рабочая сборка на проверку
    Evaluator --> Generator: Не принято / список дефектов
    Evaluator --> SprintContract: Спринт сдан / следующий этап
    Evaluator --> [*]: Все вехи пройдены
{% endmermaid %}

Для фронтенда и интерактивных приложений Anthropic Labs оценивает результат `Evaluator` по четырём осям: максимальный вес у качества дизайна (Design Quality) и оригинальности (Originality), чтобы избежать шаблонного «ИИ-вида»; качество исполнения (Craft) и полнота функций (Functionality) отлавливают съехавшую вёрстку, мёртвые кнопки и ошибки в консоли. Задача считается закрытой, только если пройдены все четыре критерия — иначе она возвращается на доработку с логом дефектов.

Учтите цену: перекидывание между тремя ролями ощутимо увеличивает расход токенов и время. Для фиксов, скриптов и прототипирования держитесь одиночной сессии; три роли окупаются, когда требования понятны, итерация занимает больше половины дня и нужна настоящая проверка UI.

---

## 3. Параллельные задачи через Git Worktree

Стоит запустить двух агентов в одном рабочем дереве, и сразу начинаются конфликты: затирание несохранённых правок, ошибки `git index.lock` и борьба за один и тот же порт локального сервера.

Надёжное решение — **Git Worktree**: каждой задаче выделяются свой каталог и своя ветка, а локальные серверы стартуют на разных портах (`PORT=3001`, `PORT=3002`). Вот как это настраивается в трёх популярных инструментах.

### 1. Claude Code

У Claude Code есть встроенный флаг `--worktree` (`-w`), который создаёт изолированное дерево в `.claude/worktrees/<name>/`:

```bash
# Поднять отдельные worktree-сессии для рефакторинга авторизации и экспорта счетов
claude --worktree feature-auth
claude -w feature-billing-export
```

Для скриптов и ночных прогонов используйте неинтерактивный режим `-p` с жёсткими лимитами ходов и бюджета (`--max-turns` и `--max-budget-usd` работают именно в режиме `-p/--print`):

```bash
claude -p \
  --permission-mode acceptEdits \
  --max-turns 8 \
  --max-budget-usd 2.00 \
  "Допиши юнит-тесты для модуля auth в текущем worktree и проверь через npm test"
```

В Claude Code сейчас 6 режимов прав (актуальный список всегда в `claude --help`):

| Режим прав | Поведение | Когда использовать |
| :--- | :--- | :--- |
| `plan` | Только чтение и составление плана без правок | Изучение нового репозитория, план сложного рефакторинга |
| `manual` (ранее `default`) | Подтверждение каждой записи файла и команды | Критичная логика или незнакомая кодовая база |
| `acceptEdits` | Автоодобрение правок файлов, опасный Shell с подтверждением | Основной повседневный режим |
| `auto` | Классификатор безопасности сам пропускает безопасное и тормозит риск | Полуавтоматические задачи среднего/низкого риска |
| `dontAsk` | Разрешено только то, что есть в белом списке `allow`, остальное блокируется | CI-пайплайны, жёсткие скрипты |
| `bypassPermissions` | Отключает все подтверждения | Только в офлайн-контейнере или одноразовой песочнице, никогда на хосте |

### 2. OpenAI Codex CLI

В Codex CLI границы песочницы и политика подтверждений разделены на два флага — удобно для параллельных worktree:

```bash
# Запись только в текущий worktree, без интерактивных запросов
codex --sandbox workspace-write --ask-for-approval never

# Разовый неинтерактивный запуск (сохраните выданный SESSION_ID)
codex exec --sandbox workspace-write "Исправь кодировку экспорта заказов в CSV и добавь тесты"

# Продолжение после сбоя или правки по CI с записью сводки в файл
codex exec resume <SESSION_ID> -o /tmp/codex-export-summary.md "Закрой граничные кейсы по последним ошибкам CI"
```

Дефолтные ограничения лучше закрепить в `~/.codex/config.toml`, чтобы не забывать флаги:

```toml
# ~/.codex/config.toml
sandbox_mode = "workspace-write"      # Варианты: read-only | workspace-write | danger-full-access
approval_policy = "on-request"        # Строки: on-request | never; детальные правила — в секции [approval_policy.granular]
```

### 3. Cursor

Для параллельных агентов в Cursor важно решить две вещи: автоматически подложить переменные окружения и зависимости в новый worktree, и не дать защитному хуку молча пропустить команду при таймауте.

Файл `.cursor/worktrees.json` копирует `.env.local` из основного каталога через `$ROOT_WORKTREE_PATH` и ставит пакеты:

```json
{
  "setup-worktree": [
    "cp \"$ROOT_WORKTREE_PATH/.env.local\" .env.local || true",
    "npm ci --prefer-offline"
  ]
}
```

В `.cursor/hooks.json` для `beforeShellExecution` обязательно задайте `failClosed: true` и `timeout` — тогда при падении или зависании скрипта команда будет заблокирована, а не выполнена:

```json
{
  "version": 1,
  "hooks": {
    "beforeShellExecution": [
      {
        "command": "python3 scripts/guard_shell.py",
        "timeout": 5,
        "failClosed": true
      }
    ],
    "stop": [
      {
        "command": "python3 scripts/verify_clean_state.py",
        "timeout": 15
      }
    ]
  }
}
```

---

## 4. Шпаргалка по open-source и программным Harness

Если нужно встроить агента в CI/CD-бота, ставить выполнение на паузу в ожидании человека или полностью контролировать системный промпт и набор инструментов, пригодятся SDK и открытые рантаймы:

| Решение | Роль | Лимиты шагов и бюджета | Безопасность и аппрувы | Где уместно |
| :--- | :--- | :--- | :--- | :--- |
| **Claude Agent SDK** | Официальный программный рантайм | `max_turns` + `max_budget_usd` | `allowed_tools`, `permission_mode`, `PreToolUse` (`allow`/`deny`/`ask`/`defer`) | Внутренние пайплайны, PR-боты |
| **LangChain DeepAgents** | Harness-автомат на базе LangGraph | `recursion_limit` | Пауза `interrupt_on` + `Command(resume=...)` + Checkpointer | Долгие процессы с ручным аппрувом и возобновлением |
| **OpenCode** | Открытый терминальный Coding Harness | `agents.build.steps` + `compaction.buffer` | Упорядоченный массив `permissions` в `opencode.json` + защита `doom_loop` | Self-hosted, смена моделей, командный конфиг |
| **Pi Coding Agent** | Минималистичное ядро (`pi.dev`) | Задаётся плагинами | Только 4 встроенных инструмента, `< 1,000` токенов промпта, хуки на TS | Когда нужен полный контроль без раздутого системного промпта |

Четыре минимальных примера для быстрого старта:

### 1. Claude Agent SDK (Python)

```python
import asyncio
from claude_agent_sdk import ClaudeAgentOptions, query

async def run_task(session_id: str | None = None) -> None:
    options = ClaudeAgentOptions(
        max_turns=15,
        max_budget_usd=1.00,
        allowed_tools=["Read", "Edit", "Bash"],
        permission_mode="acceptEdits",
        resume=session_id,
    )
    async for message in query(
        prompt="Найди непокрытые ветки в src/billing/ и допиши юнит-тесты",
        options=options,
    ):
        print(message)

asyncio.run(run_task())
```

Для тонкого контроля команд в хуке `PreToolUse` можно возвращать `allow`, `deny`, `ask` или `defer`, передавая рискованные вызовы на согласование во внешнюю систему.

### 2. LangChain DeepAgents (Python)

В разработке хватит `MemorySaver()`, для продакшена замените его на `SqliteSaver` или `PostgresSaver`:

```python
from deepagents import create_deep_agent
from langgraph.checkpoint.memory import MemorySaver
from langgraph.types import Command

agent = create_deep_agent(
    tools=[...],
    interrupt_on={"remove_file": True},
    checkpointer=MemorySaver(),
)

config = {
    "configurable": {"thread_id": "sprint-auth-04"},
    "recursion_limit": 50,
}

# При вызове remove_file агент ставится на паузу и сохраняет чекпоинт
result = agent.invoke({"messages": [("user", "Удали устаревшие скрипты авторизации")]}, config=config)

# После подтверждения человеком продолжаем с тем же thread_id
final_result = agent.invoke(
    Command(resume={"decisions": [{"type": "approve"}]}),
    config=config,
)
```

### 3. OpenCode (`opencode.json`)

Конфигурация по актуальной схеме `https://opencode.ai/config.json` (упорядоченный массив `permissions` и секция `agents`; старый объект `permission` помечен как deprecated):

```json
{
  "$schema": "https://opencode.ai/config.json",
  "permissions": [
    { "action": "bash", "resource": "git status *", "effect": "allow" },
    { "action": "bash", "resource": "git diff *", "effect": "allow" },
    { "action": "bash", "resource": "git commit *", "effect": "deny" },
    { "action": "read", "resource": "*.env", "effect": "deny" },
    { "action": "read", "resource": "*.env.*", "effect": "deny" },
    { "action": "doom_loop", "resource": "*", "effect": "ask" }
  ],
  "compaction": {
    "auto": true,
    "buffer": "20%"
  },
  "agents": {
    "build": {
      "steps": 15
    }
  }
}
```

> Примечание: `compaction.buffer` принимает и проценты строкой (`"20%"`), и число токенов (`20000`). Если работаете на старой версии OpenCode, используйте прежний формат объекта `permission`.

### 4. Pi Coding Agent (расширение TypeScript)

Pi Coding Agent (`pi.dev`) Марио Цехнера держит в базе всего 4 инструмента (`read`, `write`, `edit`, `bash`) и системный промпт короче `1,000` токенов — всё остальное и защитные хуки подключаются расширениями на TypeScript:

```typescript
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "run_filtered_test",
    description: "Запускает тесты выбранного модуля и возвращает краткую сводку падений",
    parameters: { type: "object", properties: { target: { type: "string" } }, required: ["target"] },
    async execute(_id, params) {
      // Вызывает тестовый скрипт проекта и возвращает только упавшие ассерты для экономии контекста
      return { content: [{ type: "text", text: `Tested ${params.target}` }] };
    },
  });

  pi.on("tool_call", async (event) => {
    if (event.toolName === "bash" && /rm\s+-rf\s+\//.test(String(event.input.command))) {
      return { block: true, reason: "Опасное рекурсивное удаление заблокировано" };
    }
  });
}
```

---

## 5. Аварийное восстановление: шпаргалка (Runbook)

Если агент ушёл не туда, оборвалась сеть или сломался хук, не досыпайте новые инструкции поверх грязного состояния — действуйте по таблице:

| Симптом | Типичная причина | Что делать | Важная оговорка |
| :--- | :--- | :--- | :--- |
| Испорчены файлы или засорён контекст | Несколько неудачных попыток забили историю шумом | Мелкие правки откатить; при сильном мусоре очистить дерево и начать заново | `/rewind` в Claude Code (двойной `Esc`) **откатывает только правки встроенных `Write`/`Edit`, но не побочные эффекты Bash**; всё, что трогал Bash, откатывайте через `git reset` / `git checkout` или пересозданием worktree |
| Падение процесса или таймаут API | Сон машины, лимит запросов, обрыв сети | В Codex: `codex exec resume <SESSION_ID>`; в DeepAgents: `SqliteSaver`/`PostgresSaver` + прежний `thread_id`; в Claude Agent SDK: `resume` / `resume_session_at` (в TS SDK — `resumeSessionAt`) | Перед продолжением проверьте `git status` — обрыв мог оставить недописанный файл |
| Бесконечный цикл (Doom Loop) | 3 хода подряд правит одну строку с той же ошибкой | Остановить через `LoopDetectionMiddleware` или `doom_loop` (`effect: "ask"`) в OpenCode; записать статус и сделать Hard Reset | Не пишите «подумай ещё раз» — в том же контексте модель только глубже завязнет |
| Улёт по шагам или бюджету | Фоновый запуск без лимитов гоняет полную сборку по кругу | Убить процесс, добавить `--max-turns`, `--max-budget-usd`, `recursion_limit` или `agents.build.steps` | Любой фоновый скрипт `-p` / `exec` обязан иметь потолок бюджета |
| Защитный Hook отвалился по таймауту | Скрипт повис, нет зависимости или неверный код выхода | Включить `failClosed: true` и `timeout`, проверить контракт отказа (для Claude Code — `exit 2` и текст в `stderr`) | Без `failClosed: true` часть инструментов при таймауте хука молча пропускает команду |

---

**Материалы по теме**

- [Заметки по инженерии Agent Harness · Оглавление](/ru/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Оптимизация Agent Harness: бюджет контекста, Evals и античит](/ru/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/)
- [Движок возможностей Claude Code: разбираем Agent Harness](/ru/2026/03/31/ai-tools/claude-code-harness-engineering/)
