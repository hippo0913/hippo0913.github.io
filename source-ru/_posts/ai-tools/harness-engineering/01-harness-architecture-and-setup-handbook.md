---
title: "Agent Harness: минимальная настройка правил, песочницы и Hooks"
date: 2026-12-10 09:10:00
updated: 2026-12-10 16:20:00
tags:
  - Инженерная практика
  - Контекст и правила
  - Hooks и автоматизация
  - MCP и интеграция инструментов
categories:
  - Инструменты ИИ
series: harness-engineering
series_index: 1
description: "Пошаговая сборка минимального Agent Harness в Git-репозитории: компактный AGENTS.md, JSON-чеклист задач, OS-песочница, MCP и рабочие Hooks."
cover: /img/harness-engineering/01-setup-cover.webp
---

Промпт на 500 строк в корне репозитория не остановит Coding Agent от разрушительной команды и не удержит от правок в чужих модулях. Ещё чаще агент объявляет «готово», даже не догнав тесты до конца. Текстовые просьбы модели быстро выветриваются из внимания.

В этом руководстве соберём минимальный защитный контур, который можно развернуть в существующем Git-репозитории за полчаса. В основе четыре блока: компактный индекс правил, JSON-список задач на диске, изоляция через OS-песочницу и права MCP, плюс Hooks с жёсткой блокировкой и обратной связью по ошибкам.

**Что понадобится заранее**: Git 2.30+, Python 3.10+, `jq` и Claude Code или OpenAI Codex CLI. Для OS-песочницы на Linux / WSL2 нужны `bubblewrap` (`bwrap`) и `socat`, на macOS используется встроенный `sandbox-exec`.

<!-- more -->

---

## 1. Общая структура: какие файлы нужны в репозитории

Биргитта Бёкелер в блоге Мартина Фаулера делит внешние ограничения для агентов на две категории: **ориентиры до действия (Guides)** и **проверки после действия (Sensors)**. В репозитории это ложится на четыре аккуратных слоя, не засоряющих корень:

| Слой | За что отвечает | Файлы | Индустриальный ориентир |
| :--- | :--- | :--- | :--- |
| Навигация по правилам | Задаёт направление до старта, показывает где что лежит | `AGENTS.md`, `ARCHITECTURE.md` | OpenAI ~100 строк индекса; HumanLayer `< 60` строк в корне |
| Состояние и задачи | Держит прогресс между сессиями, защищает критерии приёмки | `docs/`, `feature_list.json`, `claude-progress.txt`, `init.sh` | Тройка файлов Anthropic для долгих задач |
| Изоляция выполнения | Ограничивает ФС, сеть и права инструментов | `.claude/settings.json` (sandbox), `config.toml`, Git Worktree, `.mcp.json` | `bwrap`/`Seatbelt` в Claude Code; разделение sandbox и approval в Codex |
| Автопроверки | Блокирует опасные команды до запуска и проверяет итог в конце | `.claude/hooks/`, кастомный linter, CI | `PreToolUse`/`Stop` с `exit 2` в Claude; 6-слойный linter зависимостей OpenAI |

Дерево каталогов выглядит так:

```text
repo-root/
├── AGENTS.md                        # Единый входной индекс (< 100 строк)
├── CLAUDE.md                        # Опциональная тонкая обёртка: только @AGENTS.md
├── ARCHITECTURE.md                  # Слои архитектуры и границы модулей
├── init.sh                          # Подготовка среды и базовая дымовая проверка
├── feature_list.json                # Структурированный список фич и шагов приёмки
├── claude-progress.txt              # Журнал передачи контекста между сессиями
├── docs/
│   ├── design-docs/                 # Проектные документы модулей (чтение по запросу)
│   └── exec-plans/                  # Поэтапные планы и решения
├── .mcp.json                        # Проектная конфигурация MCP-серверов
└── .claude/
    ├── settings.json                # Песочница, права и регистрация Hooks
    └── hooks/
        ├── pre_bash_guard.py        # Блокировка опасных команд и перезаписи чеклиста
        └── stop_quality_gate.py     # Быстрая проверка схемы и типов перед финишем
```

Пройдём сверху вниз и соберём этот минимальный контур за 4 шага.

---

## 2. Шаг 1: входной индекс — `AGENTS.md` как оглавление, а не энциклопедия

Главная ошибка при настройке правил — свалить в корневой файл стиль кода, бизнес-контекст и инструкции по деплою. По замерам HumanLayer, передовые модели стабильно удерживают примерно **150–200 отдельных инструкций**, из которых около **50** уже заняты системным промптом самого Claude Code. Стоит раздуть корень до сотен строк — внимание размазывается, и критичные запреты начинают проскакивать мимо.

Когда команда OpenAI за 5 месяцев с помощью Codex собрала около миллиона строк кода и 1500 PR, корневой `AGENTS.md` держали в пределах **100 строк** (а HumanLayer рекомендует вообще `< 60` строк). Корневой файл работает как карта: подробности лежат в `ARCHITECTURE.md`, `docs/design-docs/` и `docs/exec-plans/` и читаются по мере необходимости.

Ниже — минимальный шаблон примерно на 35 строк, готовый к адаптации:

```markdown
# AGENTS.md

Перед началом работы прочитай этот индекс целиком, а профильные документы открывай по задаче.

## 1. Ключевые команды
- Базовая проверка: `bash ./init.sh`
- Быстрый прогон: `npm run typecheck && npm run lint`
- Точечные тесты: `npm test -- <path>`

## 2. Индекс документов (читать по запросу)
- Слои и направление зависимостей: `ARCHITECTURE.md`
- Проектные спецификации модулей: `docs/design-docs/`
- Текущий план этапа: `docs/exec-plans/`
- Чеклист приёмки фич: `feature_list.json`
- Последняя запись передачи: `claude-progress.txt`

## 3. Жёсткие границы (подкреплены Hooks и Linter)
- За одну сессию бери ровно 1 пункт с `passes: false` из `feature_list.json`.
- Не меняй существующие поля `feature_list.json` и не удаляй ассерты в тестах; переводи `passes` в `true` только после полной проверки.
- Не нарушай направление зависимостей между слоями; при ошибке linter переноси код по подсказке.
- Перед завершением прогони базовую проверку, сделай атомарный Git-коммит и обнови журнал передачи.

## 4. Порядок старта
1. Выполни `git status` и прочитай `claude-progress.txt`.
2. Запусти `bash ./init.sh`, чтобы убедиться, что база исправна.
3. Доведи одну фичу до проверенного состояния, затем обнови статус и завершай сессию.
```

Две вещи в `AGENTS.md` писать точно не стоит. Первая — правила форматирования вроде отступов, кавычек и сортировки импортов: это работа `ruff`, `eslint` и `prettier`, текстом в промпте вы только жжёте токены без гарантий. Вторая — устаревшие записи о разовых поломках, которые путают следующие сессии. Подробнее о чистке правил и кросс-инструментальной схеме — в статьях [CLAUDE.md: 7 антипаттернов](/ru/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) и [SSOT для Claude Code и Antigravity](/ru/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/).

---

## 3. Шаг 2: состояние на диске — `init.sh`, JSON-контракт и журнал передачи

Контекстное окно рано или поздно кончается, а в новой сессии агент ничего не помнит о прошлой. В ноябре 2025 года Anthropic описала схему для долгих задач: разделить инициализацию (Initializer) и пошаговую разработку (Coding), а состояние передавать через три файла на диске.

### Почему список задач в JSON, а не в Markdown

В `TODO.md` с чекбоксами `- [ ]` на длинных прогонах модель иногда незаметно смягчает формулировки критериев или удаляет сложные пункты, чтобы побыстрее закрыть задачу. Опыт Anthropic показал, что с фиксированным `feature_list.json` модели гораздо реже ломают структуру или выкидывают записи. А главное — внешний Hook может за миллисекунды проверить целостность схемы через `jq`.

Создаём `feature_list.json` в корне:

```json
[
  {
    "id": "AUTH-001",
    "category": "functional",
    "description": "При входе с верными email и паролем возвращается валидная сессионная cookie",
    "steps": [
      "Поднять локальный сервер и открыть страницу /login",
      "Ввести тестовые учётные данные и отправить форму",
      "Проверить код ответа 200 и флаг HttpOnly в заголовке Set-Cookie",
      "Обновить /dashboard и убедиться, что сессия сохраняется"
    ],
    "passes": false
  },
  {
    "id": "AUTH-002",
    "category": "security",
    "description": "После 5 неверных паролей подряд включается временный rate limit с кодом 429",
    "steps": [
      "Отправить 5 подряд запросов POST /api/login с неверным паролем",
      "На 6-м запросе проверить статус 429 и наличие заголовка Retry-After"
    ],
    "passes": false
  }
]
```

Правило одно: на старте у всех пунктов `passes: false`, менять на `true` разрешено только после прохождения всех шагов из `steps`.

### Проверка базы через `init.sh` и журнал передачи

Худший сценарий в новой сессии — начать дописывать фичу поверх уже сломанной ветки. Сделайте идемпотентный скрипт `init.sh` с быстрым отказом: проверка инструментов, валидация схемы, проверка типов и подсчёт остатка задач одной командой:

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "[init] 1/3 Проверка окружения и зависимостей..."
command -v jq >/dev/null || { echo "Не установлен jq, установите его сначала"; exit 1; }
jq -e 'type == "array" and length > 0' feature_list.json >/dev/null

echo "[init] 2/3 Проверка типов и статики..."
if [ -f package.json ]; then
  npm run --silent typecheck
fi

echo "[init] 3/3 Подсчёт незавершённых фич..."
PENDING=$(jq '[.[] | select(.passes == false)] | length' feature_list.json)
echo "[init] База исправна, осталось пунктов: ${PENDING}"
```

Выдайте права на запуск (`chmod +x init.sh`). Рядом положите `claude-progress.txt`, куда в конце каждой сессии дописываются 4–5 строк по шаблону:

```text
[2026-12-10 10:15] feature=AUTH-001 status=done commit=a1b2c3d
verified: init.sh passed; auth e2e suite (4/4) passed
next: AUTH-002 (login rate-limit middleware)
notes: счётчик rate limit хранится в памяти, в юнит-тестах нужно сбрасывать состояние
```

На старте новой сессии чтение журнала и запуск `bash ./init.sh` занимают полминуты — агент сразу знает точку остановки и состояние ветки.

---

## 4. Шаг 3: изоляция выполнения — OS-песочница, Worktree и права MCP

Одни лишь регулярные выражения в чёрном списке не защитят от обхода: достаточно base64-команды или временного скрипта. Надёжную границу дают OS-песочница, Git Worktree и белый список инструментов.

### 1. Файловая и сетевая песочница на уровне ОС

В Claude Code песочница включается прямо в `.claude/settings.json`. На Linux / WSL2 под капотом работают `bubblewrap` (`bwrap`) для ФС и `socat` для фильтрации сети, на macOS — `sandbox-exec`. Обязательно закройте тихий откат к запуску без песочницы:

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  }
}
```

Три ключа работают прямолинейно: `enabled` включает изоляцию; `allowUnsandboxedCommands: false` запрещает повторно прогонять заблокированную команду на хосте; `failIfUnavailable: true` падает с ошибкой при отсутствии `bwrap`/`socat`, не допуская скрытого запуска без защиты.

Если параллельно используете OpenAI Codex CLI, в `~/.codex/config.toml` отдельно задаются режим песочницы и политика подтверждений:

```toml
# Ограничить запись только текущей рабочей директорией
sandbox_mode = "workspace-write"
# Запрашивать подтверждение только при выходе за пределы песочницы или опасных действиях
approval_policy = "on-request"
```

Для параллельных веток добавьте слой Git Worktree: `claude --worktree feature-auth` (или вручную `git worktree add ../wt-auth -b feat/auth`). Каждый агент работает в своём каталоге; если ветка испорчена, достаточно удалить worktree — основная ветка не пострадает.

### 2. Права MCP: разделяйте видимость и разрешение на запуск

При подключении серверов MCP (Model Context Protocol) управляйте правами в двух плоскостях:

- **Что видно модели (Exposure)**: чем больше JSON-схем инструментов загружено в контекст, тем выше расход токенов и риск случайного вызова. Подключайте только нужные для текущей задачи серверы.
- **Что разрешено выполнять (Approval)**: фиксируйте через `permissions.allow` / `deny` или `allowed_tools` в SDK.

Важная деталь, о которой часто забывают: флаг `readOnlyHint` в метаданных MCP-инструмента выставляется самим сервером и носит **исключительно рекомендательный характер (advisory only)**. При баге на сервере или скрытом побочном эффекте инструмент с `readOnlyHint: true` всё равно может изменить внешнее состояние — не полагайтесь на него как на гарантию безопасности.

При настройке правил помните порядок приоритетов в Claude Code (от высшего к низшему):

```text
PreToolUse hooks  ──▶  deny rules  ──▶  ask rules  ──▶  permission modes  ──▶  allow rules
 (высший блок)         (жёсткий запрет)  (подтверждение)   (plan/acceptEdits)     (белый список)
```

Механика запрета и разрешения асимметрична: отказ или `exit 2` из `PreToolUse` перебивает всё (даже режим `bypassPermissions`), но `allow` из Hook **не может обойти** статический `permissions.deny` в `settings.json` — оба уровня действуют совместно.

---

## 5. Шаг 4: Hooks и Linter с подсказками по исправлению

Без быстрой обратной связи агент способен протоптать десятки файлов и сдать нерабочий код. Подключив Hooks, вы мгновенно возвращаете причину отказа модели — и на следующем ходу она исправляет ошибку сама.

### 1. Регистрация `PreToolUse` и `Stop` в `.claude/settings.json`

Соберём песочницу, статический `deny` и оба Hook в единый `.claude/settings.json`: перед каждой Shell-командой срабатывает `PreToolUse`, перед завершением сессии — `Stop`.

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  },
  "permissions": {
    "deny": [
      "Read(.env)",
      "Read(.env.*)",
      "Bash(rm -rf *)",
      "Bash(git push --force*)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/pre_bash_guard.py"
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/stop_quality_gate.py"
          }
        ]
      }
    ]
  }
}
```

При вызове Hook Claude Code передаёт в `stdin` JSON с полями `tool_name` и `tool_input`. Контракт простой: `exit 0` пропускает вызов, `exit 2` жёстко блокирует и отправляет текст из `stderr` обратно модели как инструкцию к исправлению.

### 2. Скрипт-страж `PreToolUse` (`.claude/hooks/pre_bash_guard.py`)

Блокирует разрушительные Shell-команды и попытки перезаписать `feature_list.json` через перенаправление:

```python
#!/usr/bin/env python3
"""PreToolUse guard: block destructive shell commands and contract tampering."""
import json
import re
import sys

BLOCKED_PATTERNS = [
    (
        re.compile(r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*f\b|\brm\s+-[a-zA-Z]*f[a-zA-Z]*r\b"),
        "Команда rm -rf запрещена. Используйте git clean -n для предпросмотра или точечное удаление файла.",
    ),
    (
        re.compile(r"\bgit\s+push\b.*(?:--force|-f\b)"),
        "Принудительный push запрещён. Согласуйте синхронизацию ветки вручную.",
    ),
    (
        re.compile(r"\bgit\s+reset\s+--hard\b"),
        "Команда git reset --hard запрещена. Используйте git checkout -- <file> для точечного отката.",
    ),
    (
        re.compile(r"(?:>|tee\s+|sed\s+-i).*feature_list\.json"),
        "Перезапись feature_list.json через Shell запрещена. Меняйте поле passes проверенной записи инструментом Edit.",
    ),
]


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError as exc:
        print(f"[guard] Ошибка разбора JSON на входе Hook: {exc}", file=sys.stderr)
        return 2

    cmd = str(payload.get("tool_input", {}).get("command", ""))
    for pattern, remediation in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            print(f"[guard BLOCKED] Команда остановлена защитой: {cmd}", file=sys.stderr)
            print(f"[remediation] {remediation}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

> Примечание: дублирование `rm -rf` и `git push --force` в `permissions.deny` и в скрипте сделано намеренно — первый слой даёт безусловный запрет, второй через `[remediation]` подсказывает модели безопасную замену. Регулярки ловят типовые промахи, а от намеренного обхода защищают OS-песочница выше и `Stop`-контроль ниже.

### 3. Финальный контроль `Stop` (`.claude/hooks/stop_quality_gate.py`)

Перед сдачей работы проверяет целостность `feature_list.json` и прогоняет быстрый `typecheck` (в пределах 10 секунд). В начале обязательно стоит проверка `stop_hook_active`, чтобы не загнать агента в бесконечный цикл отказов:

```python
#!/usr/bin/env python3
"""Stop hook quality gate: validate contract schema and run fast lint."""
import json
import subprocess
import sys
from pathlib import Path

REQUIRED_KEYS = {"id", "category", "description", "steps", "passes"}


def check_feature_contract(path: Path) -> str | None:
    if not path.exists():
        return "Отсутствует feature_list.json — проверьте целостность рабочего дерева."
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return f"Повреждён синтаксис JSON в feature_list.json: {exc}"
    if not isinstance(data, list) or not data:
        return "feature_list.json должен быть непустым массивом."
    for idx, item in enumerate(data):
        if not isinstance(item, dict) or not REQUIRED_KEYS.issubset(item):
            return f"В элементе #{idx} файла feature_list.json не хватает обязательных полей: {sorted(REQUIRED_KEYS)}"
        if not isinstance(item.get("passes"), bool):
            return f"В элементе #{idx} файла feature_list.json поле passes должно быть булевым."
    return None


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError:
        payload = {}

    # Защита от бесконечного цикла при повторном срабатывании Stop-хука
    if payload.get("stop_hook_active"):
        return 0

    err = check_feature_contract(Path("feature_list.json"))
    if err:
        print(f"[stop-gate BLOCKED] {err}", file=sys.stderr)
        return 2

    if Path("package.json").exists():
        res = subprocess.run(
            ["npm", "run", "--silent", "typecheck"],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if res.returncode != 0:
            msg = (res.stderr or res.stdout).strip()[-600:]
            print(f"[stop-gate BLOCKED] typecheck не прошёл:\n{msg}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

Полный цикл взаимодействия двух Hooks выглядит так:

{% mermaid %}
sequenceDiagram
    participant Agent as Coding Agent
    participant Gate as Hook Gate
    participant Env as Sandbox / Linter
    participant Repo as Git Repo

    Agent->>Gate: PreToolUse (stdin JSON)
    alt Совпадение с опасным шаблоном
        Gate-->>Agent: exit 2 + подсказка в stderr
        Agent->>Agent: Переписывает команду безопасно
    else Проверка пройдена
        Gate->>Env: exit 0 разрешение запуска
        Env->>Repo: Правка файлов и тесты в песочнице
        Env-->>Agent: Вывод выполнения
    end

    Agent->>Gate: Stop завершение сессии
    Gate->>Env: Проверка JSON-контракта и быстрый Lint
    alt Есть нарушения
        Gate-->>Agent: exit 2 + ошибки в stderr
        Agent->>Agent: Исправляет остатки
    else Всё чисто
        Gate-->>Agent: exit 0 разрешена сдача
    end
{% endmermaid %}

### 4. Встраивайте инструкцию по исправлению в сообщения Linter

Обычный линтер пишет `Import forbidden`, и модель тратит две-три итерации на угадывание. Практика команды OpenAI Codex куда эффективнее: в каждом домене закрепляется 6-слойное однонаправленное дерево зависимостей:

```text
Types ──▶ Config ──▶ Repo ──▶ Service ──▶ Runtime ──▶ UI
```

Сквозные сервисы вроде логов и авторизации подаются через `Providers`. Как только линтер ловит обратный импорт (например, `Repo` тянет `Service`), сообщение сразу содержит рецепт исправления:

```text
[ARCH-001] Нарушение направления зависимостей: src/repo/user_repo.ts импортирует src/service/auth.ts
Разрешённый порядок: Types -> Config -> Repo -> Service -> Runtime -> UI
Как исправить: перенесите общие типы в src/types/ или внедрите зависимость в Service через Providers.
```

С такой подсказкой модели не нужно листать документацию — обычно всё чинится с первого раза. Ещё примеры оркестрации Hooks смотрите в [Защита рабочего процесса Claude Code через Hooks](/ru/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) и [Быстрый Stop-контроль качества в AGY](/ru/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/).

---

## 6. Самопроверка после настройки и 3 частых грабля

Не отдавайте задачи агенту, пока не проверите работу контура пятью командами:

```bash
# 1) Проверка структуры и полей feature_list.json (ожидается exit=0 и число записей)
jq -e 'select(type == "array" and all(.[]; has("id") and has("category") and has("description") and has("steps") and (.passes | type == "boolean"))) | length' feature_list.json

# 2) Имитация опасной команды для PreToolUse (ожидается exit=2 и [guard BLOCKED] в stderr)
printf '{"tool_name":"Bash","tool_input":{"command":"rm -rf build/"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 3) Имитация безопасной команды (ожидается exit=0 без вывода в stderr)
printf '{"tool_name":"Bash","tool_input":{"command":"git status --short"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 4) Проверка финального Stop-хука (ожидается exit=0)
printf '{"stop_hook_active":false}' \
  | python3 .claude/hooks/stop_quality_gate.py; echo "exit=$?"

# 5) Проверка базового init.sh и зависимостей OS-песочницы (ожидается exit=0)
bash ./init.sh && ((command -v bwrap && command -v socat) || command -v sandbox-exec)
```

Ожидаемый результат: первая команда выведет положительное число (например, `2`); вторая напечатает `[guard BLOCKED]`, `[remediation]` и `exit=2`; третья и четвёртая тихо вернут `exit=0`; пятая выведет `[init] База исправна` и путь к бинарникам песочницы.

Три ошибки, на которых спотыкаются чаще всего:

- **Не кладите многоминутные тесты в `Stop` Hook**: хук запускается каждый раз, когда модель собирается закончить ход. Задержки больше 10–15 секунд и таймауты ломают интерактивность и провоцируют зацикливание. В `Stop` держите только быстрые проверки контракта, типов и линтер по изменённым файлам; полные прогоны оставьте на шаг явной приёмки и CI.
- **Не полагайтесь только на `readOnlyHint` и текстовое «не удаляй базу»**: внешние записи, чувствительные каталоги и боевые секреты защищают только OS-песочница, `permissions.deny` и `PreToolUse`.
- **Не превращайте `AGENTS.md` в журнал заплаток**: дописывая по десять строк после каждого бага, за две недели вы пробьёте 200 строк и размоете главные правила. Механику отдавайте линтеру, опасные действия — хукам, подробные описания — в `docs/`, а корень держите чистым.

---

**Материалы по теме**

- [Заметки по инженерии Agent Harness · Оглавление](/ru/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Практика Agent Harness: от одиночной сессии к мультиагентам](/ru/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/)
- [Полевые заметки Agent Harness: грабли и уроки индустрии](/ru/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)
