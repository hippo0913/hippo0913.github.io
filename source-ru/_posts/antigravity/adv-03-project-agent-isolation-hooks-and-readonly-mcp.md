---
title: "Изоляция .agent/, AST-хуки и read-only MCP для PG и Redis"
date: 2026-11-28 17:45:00
updated: 2026-11-28 17:45:00
tags:
  - Antigravity
  - Gemini
  - Инженерная практика
categories:
  - Практика Antigravity
series: antigravity-advanced
series_index: 3
description: "Инженерия для мультиинструментного репозитория: изоляция .agent/, AST-хуки с двумя протоколами и read-only K3s MCP для PG и Redis без утечки секретов."
cover: /img/antigravity/adv-03-cover.webp
---

В первых двух статьях мы настраивали личное пользовательское окружение, не касаясь кодовой базы. Но стоит принести `agy` в реальный командный репозиторий, как задачи резко меняются:

1. **Соседство нескольких ИИ-инструментов грозит конфликтами**: в одном репозитории часть коллег работает в Cursor, кто-то в Codex, кто-то в Claude Code, а я — в AGY. Если ради экономии времени ссылаться из `.agent/` на скрипты внутри `.codex/` или `.claude/`, любая перестройка у коллег внезапно сломает AGY; точно так же не стоит трогать чужие каталоги.
2. **Одних текстовых правил недостаточно — агент всё равно их нарушает**: в `AGENTS.md` чёрным по белому написано: «запрещено гонять `go test` / `pnpm dev` на хосте, всё выполняется внутри локального пода K3s» и «Docker разрешён только для документации». Но по мере роста контекста модель всё равно запускает `go test ./...` напрямую или обходит проверку через `bash -c` и `python -c`.
3. **Доступ к локальным БД должен быть удобным, но без риска удаления данных и утечки паролей**: при отладке очень удобно дать агенту напрямую проверить локальные PostgreSQL и Redis в K3s. Но если передать строку подключения с паролем в конфиге или аргументах CLI, её нельзя коммитить в Git, а пароль легко утечёт через `ps aux` или `stderr`.

Ниже — реальная конфигурация из рабочего микросервисного репозитория на Go + Vue + K3s (название проекта и префиксы переменных обезличены до `app-cloud` / `APP_*`). Разберём три слоя: **изоляцию каталогов, статические хуки с защитой от обхода и двухпротокольным режимом, а также локальный read-only плагин DB/Redis**.

<!-- more -->

![Архитектура проектной изоляции .agent/, антиобходных хуков и read-only плагина DB/Redis](/img/antigravity/adv-03-project-defense-architecture.webp)

---

## 1. Соседство инструментов: чёткая граница между `.agent/` и общими `scripts/`

Когда в корне репозитория живут каталоги сразу нескольких ИИ-ассистентов, работает ровно одно надёжное правило: **специфичные конфиги каждый инструмент держит у себя, а все рабочие инженерные скрипты выносятся в общий корневой каталог `scripts/`**.

```text
app-cloud/
├── AGENTS.md                       # Общие правила репозитория
├── scripts/                        # Детерминированные скрипты, общие для всех инструментов
│   ├── dev-runtime.py              # Сборка/линт/тесты внутри локального пода K3s
│   ├── k8s-local-host.py           # Определение LAN IP физического сетевого интерфейса
│   ├── hook-command-policy.py      # Двухпротокольный (--protocol codex|agy) запрет сборки на хосте
│   └── hook-docs-sidebar.py        # Двухпротокольная инкрементальная синхронизация сайдбара docs
├── .agent/                         # Только для AGY, без зависимостей от .codex / .claude
│   ├── hooks.json                  # Подключает ../scripts/hook-*.py --protocol agy
│   ├── rules/
│   │   ├── agy-workspace.md        # trigger: always_on — границы изоляции и маршрутизация скиллов
│   │   └── auto-lint-after-edit.md # trigger: always_on — последовательный lint после правок
│   ├── skills/                     # Проектные скиллы (proj-review / proj-jira и др.)
│   └── plugins/
│       └── local-k3s-mcp/          # Проектный read-only MCP-плагин для PG и Redis
├── .codex/                         # Поддерживают коллеги, AGY не читает и не меняет
├── .claude/                        # Поддерживают коллеги, AGY не читает и не меняет
└── .cursor/                        # Поддерживают коллеги, AGY не читает и не меняет
```

### 1. Фиксируем границы изоляции в контексте через `trigger: always_on`

В `.agent/rules/agy-workspace.md` нет воды — только жёсткие правила:

```markdown
---
trigger: always_on
description: Границы изоляции Antigravity (AGY) и правила локального запуска в проекте
---

# Правила изоляции и локального запуска AGY

1. **Полная независимость от Codex / Claude**:
   - Правила, скиллы, хуки и плагины AGY поддерживаются только в `.agent/`, общие скрипты вызываются из `scripts/`.
   - Запрещено читать, ссылаться или зависеть от любых скриптов, хуков, скиллов и артефактов из `.codex/` и `.claude/`.
   - Не изменять каталоги `.codex/`, `.claude/` и `.cursor/`, которые ведут коллеги.
2. **Локальная среда выполнения (K3s в приоритете, Docker только для документации)**:
   - Сборка, линт и тесты выполняются через `python3 scripts/dev-runtime.py exec <service> ...` внутри пода K3s; Docker/Compose вне задач документации запрещён.
3. **Приоритет проектных скиллов над глобальными**:
   - Для код-ревью используется проектный `proj-review` (вместо глобального `code-review`).
   - Для коммитов и MR используется проектный `proj-jira` (вместо глобального `git-commit`) с соблюдением формата сообщений.
4. **Границы проектного MCP (`local-k3s-mcp`)**:
   - `local-k3s-mcp_db` принудительно работает в режиме read-only с лимитом 100 строк; `local-k3s-mcp_redis` по умолчанию используется только для чтения (`get`, `list`).
5. **Форма команд для песочницы**:
   - Сохранять фиксированный литеральный префикс (`python3 scripts/dev-runtime.py exec ...`), избегать лишних `$()`, подстановок и обёрток, чтобы работало сопоставление префиксов в песочнице без повторных подтверждений.
```

### 2. Последовательный линт сразу после правок (`auto-lint-after-edit.md`)

Ещё одно полезное правило с `trigger: always_on` — `.agent/rules/auto-lint-after-edit.md`. Раньше рабочая станция чаще всего упиралась в CPU и память, когда агент запускал несколько `golangci-lint` параллельно или прогонял фронтенд с `--fix`, переформатируя чужие файлы. Поэтому параметры последовательного запуска закреплены явно:

- **Go-бэкенд**: `python3 scripts/dev-runtime.py exec api-service-dev env GOMAXPROCS=1 GOFLAGS=-p=1 golangci-lint run --concurrency=1 <пути-затронутых-пакетов>`
- **Фронтенд (Vue / TS / CSS)**: `python3 scripts/dev-runtime.py exec web-dev sh -ec 'npx oxlint <файлы...> && npx eslint <файлы...> && npx stylelint <стили-или-vue...>'` (флаг `--fix` прямо запрещён)

---

## 2. Статический анализ в хуках: почему недостаточно `if "docker" in cmd`

Файлы правил — это мягкое ограничение; красные линии, которые нельзя переступать, должны жёстко блокироваться через хуки `PreToolUse` / `PostToolUse`.

Первую версию хука почти всегда пишут как `if "docker" in command: deny`, и через пару дней становится ясно, что это провал по обоим фронтам:
- **Ложные срабатывания на безобидных командах**: `git commit -m "fix docker docs"`, `rg "docker" README.md` или запись документации через heredoc сразу попадают под блокировку;
- **Тривиальные обходы**: `env -S "docker ps"`, `timeout 5 docker build .`, `sh -c "go test ./..."`, `$(go build)` или `python3 -c 'import subprocess; subprocess.run(["docker", "ps"])'` проходят насквозь.

И на пользовательском уровне (`~/.gemini/config/hooks/deny-docker-agy.py`), и на проектном (`scripts/hook-command-policy.py`) я заменил регулярки на **чисто статический анализатор (ни одна строка входа не исполняется)**. Схема разбора:

{% mermaid %}
flowchart TD
    CMD["Исходная CommandLine"] --> HD["strip_heredocs()<br/>удаление тел heredoc в кавычках"]
    HD --> SUB["substitutions()<br/>рекурсивный разбор $(...) и бэктиков"]
    SUB --> LEX["Лексическая разбивка shlex"]
    LEX --> WRAP{"Обёртка или интерпретатор?"}
    WRAP -- "env / sudo / xargs / sh -c" --> REC["Снятие обёртки и рекурсия inspect"]
    WRAP -- "python -c / stdin" --> AST["ast.parse извлечение литеральных команд"]
    WRAP -- "Обычная команда" --> RULE{"Попадает под запрет?"}
    AST --> RULE
    RULE -- "Да" --> DENY["decision: deny"]
    RULE -- "Нет" --> ALLOW["decision: allow"]
{% endmermaid %}

### 1. Две ключевые детали пользовательского Docker-файрвола (`deny-docker-agy.py`)

Скрипт на 359 строк глобально запрещает Docker/Compose вне задач документации, оставляя узкий белый список операций для контейнера `docs-dev`. Самые ценные для переиспользования куски — **статический разбор Python AST** и **многострочный сканер heredoc с учётом кавычек**:

```python
EXEC_SINKS = {"run", "Popen", "call", "check_call", "check_output", "system", "popen", "execv", "execvp"}


def python_commands(source):
    """Recognize common literal subprocess/os calls without running Python code."""
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return
    values = {}

    def literal(node):
        if isinstance(node, ast.Name):
            return values[node.id]
        if isinstance(node, (ast.List, ast.Tuple)):
            return [literal(item) for item in node.elts]
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Add):
            return literal(node.left) + literal(node.right)
        if isinstance(node, ast.JoinedStr):
            parts = []
            for part in node.values:
                if isinstance(part, ast.Constant) and isinstance(part.value, str):
                    parts.append(part.value)
                elif isinstance(part, ast.FormattedValue) and part.conversion == -1 and part.format_spec is None:
                    val = literal(part.value)
                    if not isinstance(val, str):
                        raise ValueError("Non-string f-string value in command")
                    parts.append(val)
                else:
                    raise ValueError("Unsupported f-string expression in command")
            return "".join(parts)
        return ast.literal_eval(node)

    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            try:
                assigned = literal(node.value)
            except (ValueError, TypeError, KeyError):
                for target in node.targets:
                    if isinstance(target, ast.Name):
                        values.pop(target.id, None)
                continue
            for target in node.targets:
                if isinstance(target, ast.Name):
                    values[target.id] = assigned
            continue
        if not isinstance(node, ast.Call):
            continue
        name = node.func.attr if isinstance(node.func, ast.Attribute) else ""
        if name not in EXEC_SINKS:
            continue
        if any(kw.arg is None for kw in node.keywords):
            raise ValueError(f"Unresolvable **kwargs passed to {name}()")
        argument = node.args[0] if node.args else next(
            (kw.value for kw in node.keywords if kw.arg in {"args", "command", "cmd"}),
            None,
        )
        if argument is None:
            continue
        try:
            command = literal(argument)
        except (ValueError, TypeError, KeyError) as exc:
            raise ValueError(f"Unresolvable dynamic command argument in {name}()") from exc
        if isinstance(command, str):
            inspect(command)
        elif isinstance(command, list) and all(isinstance(value, str) for value in command):
            segment(command)
        else:
            raise ValueError(f"Unsupported command argument type in {name}()")
```

Даже если кто-то попытается схитрить так:

```bash
python3 -c 'cmd = ["doc" + "ker", "ps"]; import subprocess; subprocess.run(cmd)'
```

Без выполнения единой строчки Python функция `literal()` статически вычисляет присваивания переменных, конкатенацию строк и статические f-строки, передавая результат на перехват в `inspect()` или `segment()`. Если в точку выполнения попадают динамические аргументы, которые нельзя разрешить статически (переменные окружения, `*args`/`**kwargs`), ветка проверки вызова сама выбрасывает `ValueError` (fail-closed) и блокирует запуск, а не попадает в общий с `ast.Assign` блок `except: continue`. Слово `docker` внутри обычного `cat <<'EOF' > doc.md` по-прежнему отбрасывается функцией `strip_heredocs()` без ложных срабатываний.

### 2. Один проектный скрипт на два протокола (`--protocol codex | agy`)

Коллеги пользуются Codex, я — AGY. Формат полей и коды возврата для `PreToolUse` / `PostToolUse` у них различаются, но сама логика проверки совпадает на 100%. Чтобы не плодить копии, которые быстро разъедутся, в `scripts/hook-*.py` добавлен флаг `--protocol`.

Основные отличия двух протоколов:

| Параметр | Стиль Codex / Claude | Antigravity (`--protocol agy`) |
| :--- | :--- | :--- |
| Поле имени события | `hook_event_name` | `hookEventName` |
| Имя инструмента и аргумент | `tool_name` / `tool_input.command` | `toolCall.name` / `toolCall.args.CommandLine` |
| Разрешение в `PreToolUse` | Код возврата `0` | В stdout `{"decision": "allow"}` и код возврата `0` |
| Блокировка в `PreToolUse` | Сообщение в `stderr` и код возврата `2` | В stdout `{"decision": "deny", "reason": "..."}` и код возврата `0` |
| Нормальный ответ `PostToolUse` | Опционально `{"systemMessage": "..."}` | В stdout `{}` |

В `.agent/hooks.json` подключаем корневые скрипты с передачей `--protocol agy`:

```json
{
  "no-host-compile": {
    "PreToolUse": [
      {
        "matcher": "run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 -B ../scripts/hook-command-policy.py --protocol agy",
            "timeout": 10
          }
        ]
      }
    ]
  },
  "update-docs-sidebar": {
    "PostToolUse": [
      {
        "matcher": "write_file|edit_file|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 -B ../scripts/hook-docs-sidebar.py --protocol agy",
            "timeout": 60
          }
        ]
      }
    ]
  }
}
```

{% note info %}
Обратите внимание на флаг `-B` (отключает генерацию `__pycache__`) и относительный путь `../scripts/...`: при выполнении `.agent/hooks.json` важно учитывать базовую директорию запуска, а `-B` не даёт засорять `scripts/` неотслеживаемыми файлами `.pyc`.
{% endnote %}

Входная обвязка двух протоколов в `scripts/hook-command-policy.py` укладывается меньше чем в 30 строк:

```python
def extract_command(payload, protocol):
    if not isinstance(payload, dict):
        raise ValueError("Входные данные хука должны быть JSON-объектом.")
    if protocol == "agy":
        args = payload.get("toolCall", {}).get("args", {})
        command = args.get("CommandLine") if isinstance(args, dict) else None
    else:
        tool_input = payload.get("tool_input")
        command = tool_input.get("command") if isinstance(tool_input, dict) else None
    if not isinstance(command, str):
        raise ValueError("Не удалось разобрать входные данные командного хука, запуск отклонён.")
    return command


def run_protocol(protocol):
    try:
        payload = json.load(sys.stdin)
        command = extract_command(payload, protocol)
        inspect(command)
        if protocol == "agy":
            print(json.dumps({"decision": "allow"}, ensure_ascii=False))
        return 0
    except (ValueError, TypeError, AttributeError) as exc:
        if protocol == "agy":
            print(json.dumps({"decision": "deny", "reason": str(exc)}, ensure_ascii=False))
            return 0
        print(str(exc), file=sys.stderr)
        return 2
```

### 3. Инкрементальное обновление сайдбара документации в `PostToolUse` (`hook-docs-sidebar.py`)

Сайт документации собран на VitePress: при добавлении, удалении или переименовании `docs/**/*.md` нужно пересобирать боковое меню, но **при обычной правке текста внутри существующего Markdown-файла перегенерация не нужна**. Гонять `gen-sidebar.ts` в контейнере после каждой правки — гарантированный способ затормозить всю работу.

`scripts/hook-docs-sidebar.py` сводит накладные расходы почти к нулю за счёт четырёх уровней фильтрации:

1. **Быстрый фильтр по инструменту**: в AGY вызов `edit_file` меняет только содержимое, а не имена файлов — сразу возвращаем `{}`; для `write_file` пропускаем дальше только `.md`; для `run_command` отсекаем простые read-only команды (`rg`, `cat`, `ls`, `git status/diff/log` и т. п., но всё со спецсимволами `; | & > < $` или `rg --pre` консервативно отправляем на проверку файловой системы).
2. **Проверка границ worktree**: через `git worktree list --porcelain -z` убеждаемся, что `cwd` относится к текущему репозиторию или зарегистрированному worktree.
3. **SHA-256 по списку относительных путей**: хэшируется только отсортированный список путей `.md` внутри `docs/` (содержимое файлов не читается!) и сравнивается с `tmp/app-docs-sidebar/state.json`. Переименование меняет хэш даже при неизменном числе файлов, а правка текста завершается мгновенно.
4. **Эксклюзивная блокировка и откат состояния при сбое**: `fcntl.flock` сериализует параллельные вызовы; после генерации отпечаток пересчитывается на случай параллельных изменений; при ошибке старое состояние сохраняется, чтобы следующая операция автоматически повторила попытку.

Ключевой фрагмент:

```python
def fingerprint(root):
    """Сравниваем только отсортированные относительные пути — переименование при том же числе файлов тоже ловится."""
    entries = []
    for directory, dirs, files in os.walk(root / "docs", followlinks=False):
        base = Path(directory)
        dirs[:] = sorted(
            d for d in dirs
            if not d.startswith((".", "_")) and d != "node_modules" and not (base / d).is_symlink()
        )
        for name in files:
            if name.endswith(".md"):
                entries.append(str((base / name).relative_to(root)))
    return hashlib.sha256(json.dumps(sorted(entries), ensure_ascii=False).encode()).hexdigest()


def synchronize(root, runner_root=None):
    runner_root = root if runner_root is None else runner_root
    cache = root / Path("tmp/app-docs-sidebar")
    cache.mkdir(parents=True, exist_ok=True)
    state_path = cache / "state.json"
    with (cache / "sync.lock").open("a") as lock:
        # Неблокирующий опрос эксклюзивной блокировки до 5 с...
        before = fingerprint(root)
        try:
            state = json.loads(state_path.read_text())
        except (FileNotFoundError, ValueError):
            state = None
        expected = {"paths": before}
        if (root / OUTPUT).is_file() and state == expected:
            return False

        result = subprocess.run(["bash", str(runner_root / "scripts/docs-sync.sh")], cwd=root, capture_output=True, text=True, timeout=40)
        if result.returncode:
            raise RuntimeError(f"Команда генерации документации завершилась с кодом {result.returncode}")
        if fingerprint(root) != before:
            raise RuntimeError("Во время синхронизации состав документации изменился, требуется повторный запуск")

        pending = state_path.with_suffix(".tmp")
        pending.write_text(json.dumps(expected) + "\n")
        pending.replace(state_path)
        return True
```

---

## 3. Проектный read-only MCP-плагин для DB и Redis: нулевая утечка секретов

Последняя частая боль — дать агенту доступ к локальным PostgreSQL и Redis внутри K3s.

Если по-быстрому прописать DSN в глобальном `mcp_config.json`, сразу наступаешь на три мины:
1. В другом проекте или ветке порты и пароли уже не совпадают;
2. Открытый пароль лежит в `mcp_config.json` или аргументах CLI и виден через `ps aux`;
3. Часть сторонних MCP-серверов при старте печатает строку подключения в `stderr`, сливая пароль прямо в логи.

Решение — проектный плагин AGY `.agent/plugins/local-k3s-mcp/`, спроектированный по принципу **«закреплённые версии, read-only с лимитом строк, секреты не попадают в Git, в аргументы процесса и в stderr»**:

{% mermaid %}
flowchart LR
    MC["mcp_config.json"] --> L["launcher.py db|redis"]
    L --> V["Проверка версий<br/>dbhub / redis-mcp"]
    L --> C["Чтение LAN IP + secrets.json"]
    C -- "db" --> PG["APP_DB_DSN<br/>dbhub readonly=true"]
    C -- "redis" --> RD["APP_REDIS_URL<br/>delete env после чтения"]
    PG --> SIL["stderr→/dev/null<br/>os.execvpe"]
    RD --> SIL
{% endmermaid %}

### 1. Манифест плагина и резервный поиск пути (`plugin.json` + `mcp_config.json`)

Минимальный `plugin.json`:

```json
{
  "name": "local-k3s-mcp",
  "author": "Local Developer"
}
```

В `mcp_config.json` короткий фрагмент POSIX shell делает трёхуровневый фолбэк для `$PLUGIN_ROOT`, чтобы `launcher.py` находился при запуске и из корня репозитория, и из каталога плагина:

```json
{
  "mcpServers": {
    "db": {
      "command": "sh",
      "args": [
        "-c",
        "if [ -n \"${PLUGIN_ROOT:-}\" ] && [ -f \"$PLUGIN_ROOT/launcher.py\" ]; then exec python3 -B \"$PLUGIN_ROOT/launcher.py\" db; elif [ -f \"./launcher.py\" ]; then exec python3 -B ./launcher.py db; else exec python3 -B .agent/plugins/local-k3s-mcp/launcher.py db; fi"
      ]
    },
    "redis": {
      "command": "sh",
      "args": [
        "-c",
        "if [ -n \"${PLUGIN_ROOT:-}\" ] && [ -f \"$PLUGIN_ROOT/launcher.py\" ]; then exec python3 -B \"$PLUGIN_ROOT/launcher.py\" redis; elif [ -f \"./launcher.py\" ]; then exec python3 -B ./launcher.py redis; else exec python3 -B .agent/plugins/local-k3s-mcp/launcher.py redis; fi"
      ]
    }
  }
}
```

### 2. PostgreSQL: жёсткий read-only и лимит строк в TOML (`dbhub.toml`)

`@bytebase/dbhub` принимает TOML-конфиг с описанием источников и прав инструментов и умеет подставлять переменную окружения `${APP_DB_DSN}`, не светя строку подключения в командной строке:

```toml
[[sources]]
id = "default"
dsn = "${APP_DB_DSN}"
connection_timeout = 10
query_timeout = 10

[[tools]]
name = "execute_sql"
source = "default"
readonly = true
max_rows = 100

[[tools]]
name = "search_objects"
source = "default"
```

Даже если агент забудет `LIMIT`, вернётся не больше 100 строк и контекст не взорвётся; попытка `DELETE` или `UPDATE` сразу отклоняется на стороне сервера.

### 3. Redis: 11-строчная ESM-обёртка закрывает утечку в `ps aux` (`mcp-redis.mjs`)

У `@gongrzhe/server-redis-mcp` есть неприятная особенность: Redis URL он читает только из аргумента командной строки `argv[2]`. Если запускать напрямую `node index.js redis://:secret@...`, любой процесс в системе увидит пароль через `ps aux`.

Обходим это 11-строчной обёрткой `.agent/plugins/local-k3s-mcp/mcp-redis.mjs`: передаём URL через переменную окружения, внутри Node перезаписываем `process.argv` в памяти, сразу удаляем `process.env.APP_REDIS_URL` и динамически импортируем реальную точку входа:

```javascript
// Сторонний Redis MCP принимает URL только через argv;
// подставляем его в памяти процесса Node и сразу удаляем переменную окружения, чтобы секрет не попал в аргументы ОС.
import { pathToFileURL } from 'node:url'

const entry = process.env.APP_REDIS_ENTRY
const url = process.env.APP_REDIS_URL
if (!entry || !url) {
  throw new Error('Запускайте через .agent/plugins/local-k3s-mcp/launcher.py redis')
}
process.argv = [process.execPath, entry, url]
delete process.env.APP_REDIS_URL
await import(pathToFileURL(entry).href)
```

Перезапись `process.argv` в Node **не меняет `/proc/<pid>/cmdline` на уровне ОС**, а переменная окружения стирается ещё до старта основной логики, так что снаружи пароль недоступен.

### 4. Единый лаунчер: `launcher.py` (закреплённые версии + сборка на лету + глушение fd 2)

Наконец, `.agent/plugins/local-k3s-mcp/launcher.py`:

- Отказываемся от `npx` на лету — жёстко сверяем точную версию в `~/.gemini/mcp-servers/app/node_modules/<pkg>/package.json`;
- На лету читаем реальный LAN IP физического интерфейса (локальные порты K3s часто висят именно на нём, а не на `127.0.0.1`), `hostPort` из `deploy/k8s/local/workloads.json` и исключённый из Git файл `tmp/k8s-local/secrets.json`;
- Кодируем логин и пароль через `urllib.parse.quote(..., safe="")`, чтобы спецсимволы не ломали URL;
- Режим `--check` проверяет готовность конфигурации, не выводя ни одного секрета;
- Перед `os.execvpe` перенаправляем `stderr` в `/dev/null` через `os.dup2(sink.fileno(), 2)`, перекрывая последний канал возможной утечки DSN в логи.

```python
#!/usr/bin/env python3
"""Запуск локальных read-only MCP для PostgreSQL и Redis в K3s: без секретов в Git, argv и stderr."""
import argparse, importlib.util, json, os, shutil, sys
from pathlib import Path
from urllib.parse import quote

PLUGIN_DIR = Path(__file__).resolve().parent
ROOT = PLUGIN_DIR.parents[2]
PACKAGES = {
    "db": ("@bytebase/dbhub", "1.2.1", "dist/index.js"),
    "redis": ("@gongrzhe/server-redis-mcp", "1.0.0", "build/index.js"),
}


def load_lan_address():
    spec = importlib.util.spec_from_file_location("k8s_local_host", ROOT / "scripts/k8s-local-host.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.lan_address()[1]


def load_host_port(service_name, default_port):
    workloads = json.loads((ROOT / "deploy/k8s/local/workloads.json").read_text(encoding="utf-8"))
    bindings = workloads.get("host_bindings", {}).get(service_name, [])
    return bindings[0]["hostPort"] if bindings and isinstance(bindings[0].get("hostPort"), int) else default_port


def load_secrets():
    secrets_path = ROOT / "tmp/k8s-local/secrets.json"
    if not secrets_path.is_file():
        raise ValueError("Отсутствует локальный файл секретов K3s tmp/k8s-local/secrets.json")
    return json.loads(secrets_path.read_text(encoding="utf-8"))


def launch_config(name):
    install_dir = Path(os.environ.get("AGY_MCP_APP_DIR") or Path.home() / ".gemini/mcp-servers/app").expanduser()
    package, version, entry = PACKAGES[name]
    package_root = install_dir / "node_modules" / package
    pkg_json = package_root / "package.json"
    if not pkg_json.is_file() or json.loads(pkg_json.read_text(encoding="utf-8")).get("version") != version:
        raise ValueError(f"Сначала установите в {install_dir} точную версию {package}@{version}")

    node = shutil.which("node")
    if not node:
        raise ValueError("Node.js недоступен")

    address, secrets = load_lan_address(), load_secrets()
    env = os.environ.copy()

    if name == "db":
        port = load_host_port("postgres", 5432)
        user = quote(str(secrets["POSTGRES_USER"]), safe="")
        password = quote(str(secrets["POSTGRES_PASSWORD"]), safe="")
        database = quote(str(secrets["POSTGRES_DB"]), safe="")
        env["APP_DB_DSN"] = f"postgres://{user}:{password}@{address}:{port}/{database}?sslmode=disable"
        command = [node, str(package_root / entry), "--transport", "stdio", "--config", str(PLUGIN_DIR / "dbhub.toml")]
    else:
        port = load_host_port("redis", 6379)
        password = quote(str(secrets["REDIS_PASSWORD"]), safe="")
        env["APP_REDIS_URL"] = f"redis://:{password}@{address}:{port}"
        env["APP_REDIS_ENTRY"] = str(package_root / entry)
        command = [node, str(PLUGIN_DIR / "mcp-redis.mjs")]

    return command, env


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("server", choices=sorted(PACKAGES))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        command, env = launch_config(args.server)
        if args.check:
            print(f"{args.server}: конфигурация запуска K3s MCP готова (секреты скрыты и не передаются в argv)")
            return 0
        # Сторонний сервер может вывести DSN в stderr — глушим поток перед execvpe.
        with open(os.devnull, "w", encoding="utf-8") as sink:
            os.dup2(sink.fileno(), 2)
        os.execvpe(command[0], command, env)
    except (OSError, ValueError, KeyError) as error:
        print(f"{args.server}: ошибка конфигурации запуска ({error})", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
```

---

## Сводка проектного контура защиты

Подведём итог по всем компонентам этой статьи:

| Файл | Область действия | Решаемая задача |
| :--- | :---: | :--- |
| `~/.gemini/config/hooks/deny-docker-agy.py` | Пользовательский | Лексический + heredoc + Python AST запрет Docker вне документации с минимальным белым списком `docs-dev` |
| `.agent/rules/agy-workspace.md` | Проектный | Изоляция каталогов разных инструментов, приоритет проектных скиллов, фиксированные префиксы для песочницы |
| `.agent/rules/auto-lint-after-edit.md` | Проектный | Последовательный lint в поде K3s сразу после правок (без параллельной перегрузки и `--fix` на фронтенде) |
| `.agent/hooks.json` + `scripts/hook-command-policy.py` | Два протокола | Один статический анализатор для `--protocol codex|agy`, блокирующий сборку и запуск сервисов на хосте |
| `scripts/hook-docs-sidebar.py` | Два протокола | Инкрементальное обновление сайдбара по SHA-256 путей `docs/**/*.md` + `flock`, нулевой оверхед при правке текста |
| `.agent/plugins/local-k3s-mcp/*` | Проектный плагин | Закреплённые версии + физический LAN IP + read-only TOML на 100 строк + стирание пароля в Node + глушение `fd 2` |

---

## Навигация по серии

- Предыдущая статья: [Ленивый прокси MCP и группировка вкладок Chrome по сессиям](/ru/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)
- Оглавление: [Google Antigravity (AGY): инженерная практика · Оглавление](/ru/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Следующая статья: [Бэкап среды AGY, кроссплатформенность и скрипт init.sh](/ru/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
