---
title: "agyr для agy CLI: изоляция сессий и 5-цветные уведомления"
date: 2026-11-28 17:25:00
updated: 2026-11-28 17:25:00
tags:
  - Antigravity
  - Gemini
  - Инженерная практика
categories:
  - Практика Antigravity
series: antigravity-advanced
series_index: 1
description: "Обёртка agyr для agy CLI: повторное использование Keyring по SSH, изоляция сессий по каталогам, авто-Project, хуки, title.sh и agy-powerline."
cover: /img/antigravity/adv-01-cover.webp
---

Когда начинаешь использовать `agy` CLI как основной рабочий инструмент, раздражает обычно не качество генерации кода, а четыре бытовые мелочи вокруг него:

1. **Повторная авторизация при подключении по SSH**: на локальном рабочем столе вход уже выполнен, но стоит зайти по SSH и запустить `agy` — снова вылетает OOB-ссылка для авторизации;
2. **Путаница между сессиями разных репозиториев**: локально открыто три-четыре проекта, в стандартном списке случайно открываешь старую сессию соседнего репозитория — в лучшем случае засоряется контекст, в худшем агент правит не ту директорию;
3. **Не хочется хардкодить привязку проектов**: хочется разделять Project по репозиториям, но править `~/.zshrc` после каждого `git clone` — плохая идея;
4. **Потеря статуса при переключении окон**: в Terminator параллельно работают несколько сессий; переключился в браузер почитать документацию — и потерял общую картину. Какая панель завершила задачу, какая упала с ошибкой, а какая зависла на `ask_question` в ожидании выбора — не узнаешь, пока не вернёшься.

В этой статье разберу схему, которая реально крутится у меня на рабочей машине. Вся цепочка зависит только от стандартной библиотеки Python, `jq`, `xdotool` и `notify-send`; все приведённые скрипты и конфиги взяты из рабочих файлов (обезличены только имя пользователя и хоста).

<!-- more -->

![Архитектура лаунчера agyr, изоляции по каталогам и синхронизации статуса терминала](/img/antigravity/adv-01-agyr-architecture.webp)

---

## Как это выглядит в ежедневной работе

Сначала покажу три элемента интерфейса, с которыми работаешь каждый день: селектор сессий с привязкой к каталогу, пятицветный заголовок окна Terminator и нижнюю двухстрочную статусную панель:

![Предпросмотр селектора сессий agy-pick, пятицветного заголовка title.sh и статусной строки agy-powerline](/img/antigravity/adv-01-terminal-preview.webp)

В любом репозитории достаточно ввести одну команду `agyr` — повторное использование авторизации, фильтрация сессий, привязка Project, обновление статуса в заголовке и фоновые уведомления подхватываются автоматически.

{% note info %}
**Заметка об эволюции**: здесь описана первая Linux-версия архитектуры (встроенная в `~/.zshrc` функция `agyr()` и пятицветный `title.sh`). Позже ради кроссплатформенности (macOS + Linux) и наглядного контроля параллельной работы в статье [#4 Бэкап среды AGY, кроссплатформенность и скрипт init.sh](/ru/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/) функция вынесена в отдельный `agyr.zsh`, а `title.sh` заменён на чистый Python `title.py`; в [#5 Многосессионный Chrome в AGY: защита вкладок и 6-й цвет 🟠](/ru/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) статус-бар расширен до шести цветов. Если планируете сразу переносить конфиг к себе, лучше прочитать и те две статьи.
{% endnote %}

---

## 1. Перехватываем точку входа через `agyr()` в `~/.zshrc`

Сначала посмотрим на общую логику запуска `agyr`: в каких случаях аргументы пробрасываются напрямую, а когда открывается селектор или автоматически подставляется `--project`:

{% mermaid %}
flowchart TD
    IN["agyr [args...]"] --> SSH{"SSH_* и доступен локальный D-Bus?"}
    SSH -- "Да" --> UNSET["env -u SSH_* для Keyring"]
    SSH -- "Нет" --> TTY{"Без арг. или только -r?"}
    UNSET --> TTY
    TTY -- "Без арг. / -r" --> PICK["agy-pick.py выбор сессии"]
    TTY -- "Другие арг." --> SUB{"Подкоманда или -h/-v?"}
    PICK --> SUB
    SUB -- "Да" --> PASS["Прямой проброс command agy"]
    SUB -- "Нет" --> PROJ["agy-project.py добавляет --project"]
    PROJ --> EXEC["exec agy"]
{% endmermaid %}

### 1. Повторное использование разблокированного Keyring рабочего стола по SSH

Поначалу при каждом SSH-подключении к Linux-станции `agy` требовал заново проходить OOB-авторизацию. Причина оказалась прозаичной:

- В SSH-сессии по умолчанию не заданы `XDG_RUNTIME_DIR` и `DBUS_SESSION_BUS_ADDRESS`, поэтому процесс не может подключиться к уже разблокированному Keyring рабочего стола;
- Более тонкий момент: **как только `agy` видит в окружении переменные `SSH_CONNECTION`, `SSH_CLIENT` или `SSH_TTY`, он намеренно обходит локальный Keyring** и переключается на удалённый OOB-сценарий.

Решение состоит из двух шагов: в `~/.zshrc` восстанавливаем пути к сессионной шине, но **ни в коем случае не делаем глобальный `unset SSH_*` во внешнем шелле** (иначе сломается приглашение терминала, работа с буфером обмена и определение SSH в других утилитах). Убираем эти три переменные точечно — только для дочернего процесса `agy`:

```zsh
# При входе по SSH подключаем разблокированный Keyring (D-Bus) и DISPLAY, чтобы agy не запрашивал вход заново
if [[ -z "${XDG_RUNTIME_DIR:-}" && -d "/run/user/$(id -u)" ]]; then
    export XDG_RUNTIME_DIR="/run/user/$(id -u)"
fi
if [[ -z "${DBUS_SESSION_BUS_ADDRESS:-}" && -S "${XDG_RUNTIME_DIR:-}/bus" ]]; then
    export DBUS_SESSION_BUS_ADDRESS="unix:path=${XDG_RUNTIME_DIR}/bus"
fi
if [[ -n "${SSH_CONNECTION:-}" && -z "${DISPLAY:-}" ]]; then
    export DISPLAY=":1"
fi

# Автосжатие контекста на 80%, чтобы не спасать сессию в последний момент у потолка окна
export AGY_CLI_AUTO_COMPACT_OVERRIDE="80%"
```

### 2. Полный код функции `agyr()`

```zsh
agyr() {
    local agyr_arg
    local -a agyr_defaults
    local -a agyr_cmd=(command agy)

    # При наличии SSH_* клиент agy обходит локальный Keyring; если шина рабочего стола доступна, скрываем их только для agy
    if [[ -S "${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/bus" && ( -n "${SSH_CONNECTION:-}" || -n "${SSH_CLIENT:-}" || -n "${SSH_TTY:-}" ) ]]; then
        agyr_cmd=(env -u SSH_CONNECTION -u SSH_CLIENT -u SSH_TTY agy)
    fi

    # Интерактивный запуск без аргументов или с голым -r/--resume: открываем селектор сессий текущего каталога/репозитория
    if [[ -t 0 && -t 1 ]]; then
        if (( $# == 0 )); then
            local picked
            picked="$(python3 "$HOME/.gemini/bin/agy-pick.py" --new-first)" || return $?
            if [[ "$picked" != "__NEW__" ]]; then
                set -- -r "$picked"
            fi
        elif (( $# == 1 )) && [[ "$1" == "-r" || "$1" == "--resume" ]]; then
            local picked
            picked="$(python3 "$HOME/.gemini/bin/agy-pick.py")" || return $?
            if [[ "$picked" == "__NEW__" ]]; then
                shift
            else
                set -- -r "$picked"
            fi
        fi
    fi

    # Подкоманды и флаги справки/версии пробрасываем как есть, без параметров сессии
    case "${1:-}" in
        acp|agent|agents|changelog|conversations|help|install|mcp|mic-serve|models|plugin|plugins|remote-control|update)
            "${agyr_cmd[@]}" "$@"
            return
            ;;
    esac
    for agyr_arg in "$@"; do
        case "$agyr_arg" in
            -h|--help|-v|--version)
                "${agyr_cmd[@]}" "$@"
                return
                ;;
        esac
    done

    # При желании сюда можно добавить личные флаги разрешений; для стандартной песочницы оставляем пустым
    agyr_defaults=()

    # Если проект или возобновление сессии указаны явно, не перезаписываем --project
    local has_project_or_resume=0
    for agyr_arg in "$@"; do
        case "$agyr_arg" in
            --project|--project=*|--new-project|-r|--resume|--resume=*|--conversation|--conversation=*|-c|--continue)
                has_project_or_resume=1
                ;;
        esac
    done

    # Автоматически вычисляем и при необходимости создаём нативный Project для текущего репозитория/каталога
    if (( ! has_project_or_resume )); then
        local auto_project
        auto_project="$(python3 "$HOME/.gemini/bin/agy-project.py" 2>/dev/null)" || auto_project=""
        if [[ -n "$auto_project" ]]; then
            agyr_defaults+=(--project "$auto_project")
        fi
    fi

    "${agyr_cmd[@]}" "${agyr_defaults[@]}" "$@"
}
```

### 3. Грабли: не подставляйте `--remote-control` в `agyr`

Поначалу я добавил `--remote-control` в `agyr_defaults`, рассчитывая подхватывать любую сессию с телефона или из браузера. Но после открытия пяти-шести панелей в веб-интерфейсе появилась пачка инстансов со случайными именами, и разобрать, кто есть кто, стало невозможно.

Правильный подход — полностью убрать флаг удалённого управления из параметров запуска терминала и поднять один постоянный пользовательский сервис `systemd` (`~/.config/systemd/user/antigravity-cli-daemon.service`):

```ini
[Unit]
Description=antigravity remote-control daemon
After=network.target
StartLimitIntervalSec=0

[Service]
Type=simple
ExecStart=/home/user/.local/bin/agy remote-control serve
Restart=on-failure
RestartSec=10s
RestartPreventExitStatus=3
TimeoutStopSec=30s
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=default.target
```

В связке с `"cliRemoteControlHostname": "my-dev-host"` в `~/.gemini/config/config.json` после старта системы поднимается один экземпляр с фиксированным именем, а рабочие окна терминала больше не плодят «призраков» в вебе.

---

## 2. Автоматическое вычисление Project без хардкода (`agy-project.py`)

Сначала я думал завести в `.zshrc` таблицу `case "$PWD"` с ручной привязкой `--project` к каждому репозиторию. На второй строчке отказался от этой идеи: править `.zshrc` ради каждого нового `git clone` — лишняя рутина.

Гораздо чище вычислять проект скриптом по текущей директории и лениво создавать файл Project, только если его ещё нет:

- Сначала выполняется `git -C <cwd> rev-parse --show-toplevel`, так что запуск `agyr` из любого подкаталога репозитория сводится к одному корню Git;
- Вне Git-репозитория используется реальный путь `realpath(cwd)`;
- Каталоги `/`, `$HOME`, `/tmp` и `/tmp/*` явно исключены, чтобы не плодить проекты в общих директориях;
- Имя каталога нормализуется в slug; при совпадении с зарезервированными значениями (пустая строка или `default-cli-project`) используется фолбэк с первыми 8 символами SHA-256 от пути;
- Запись `~/.gemini/config/projects/<slug>.json` выполняется атомарно через `os.open(..., O_WRONLY | O_CREAT | O_EXCL)`, поэтому параллельный старт нескольких терминалов не перезапишет и не повредит JSON.

Реализация хранится в `~/.gemini/bin/agy-project.py`:

```python
#!/usr/bin/env python3
"""Resolve (and lazily create) a native Antigravity Project ID from the current directory."""
import argparse
import hashlib
import json
import os
import re
import subprocess

DEFAULT_PROJECTS_DIR = os.path.expanduser("~/.gemini/config/projects")
RESERVED_IDS = {"", "default-cli-project"}


def is_excluded(path: str, home: str) -> bool:
    return path in ("/", home, "/tmp") or path.startswith("/tmp/")


def detect_git_root(cwd: str, home: str) -> str | None:
    try:
        res = subprocess.run(
            ["git", "-C", cwd, "rev-parse", "--show-toplevel"],
            capture_output=True, text=True, timeout=2.0, check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    if res.returncode != 0 or not res.stdout.strip():
        return None
    top = os.path.realpath(res.stdout.strip())
    return None if is_excluded(top, home) else top


def resolve_root(cwd: str, home: str) -> str | None:
    real_cwd = os.path.realpath(cwd)
    git_root = detect_git_root(real_cwd, home)
    if git_root:
        return git_root
    return None if is_excluded(real_cwd, home) else real_cwd


def derive_project(root: str) -> tuple[str, str]:
    name = os.path.basename(root)
    slug = re.sub(r"[^a-z0-9-]+", "-", name.lower()).strip("-")[:64].strip("-")
    if slug in RESERVED_IDS:
        digest = hashlib.sha256(root.encode("utf-8")).hexdigest()[:8]
        slug = f"proj-{digest}"
    return slug, name or slug


def ensure_project_file(projects_dir: str, project_id: str, name: str) -> str:
    os.makedirs(projects_dir, exist_ok=True)
    path = os.path.join(projects_dir, f"{project_id}.json")
    if os.path.exists(path):
        return path
    payload = json.dumps(
        {"id": project_id, "name": name, "projectResources": {}},
        ensure_ascii=False, indent=2,
    ) + "\n"
    try:
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
    except FileExistsError:
        return path
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(payload)
    except Exception:
        try:
            os.unlink(path)
        except OSError:
            pass
        raise
    return path


def main() -> int:
    parser = argparse.ArgumentParser(description="Resolve/create native Antigravity Project ID.")
    parser.add_argument("--cwd", default=os.getcwd(), help="Target working directory")
    parser.add_argument("--projects-dir", default=DEFAULT_PROJECTS_DIR, help="Projects JSON directory")
    parser.add_argument("--dry-run", action="store_true", help="Print resolved project ID without writing JSON")
    args = parser.parse_args()

    home = os.path.realpath(os.path.expanduser("~"))
    root = resolve_root(args.cwd, home)
    if not root:
        return 0

    project_id, name = derive_project(root)
    if not args.dry_run:
        ensure_project_file(args.projects_dir, project_id, name)
    print(project_id)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

В любой момент можно прогнать `python3 ~/.gemini/bin/agy-project.py --dry-run` и заранее увидеть, какой Project ID будет вычислен для текущего каталога, не записывая файл на диск.

---

## 3. Селектор сессий со строгим фильтром по каталогу (`agy-pick.py`)

Одной изоляции Project недостаточно: во встроенный список возобновления диалогов всё равно периодически просачивается история из других рабочих пространств. Я написал TUI-селектор `~/.gemini/bin/agy-pick.py` без внешних зависимостей, который напрямую читает индексную базу SQLite и показывает **только сессии текущего каталога/репозитория**.

### Ключевая логика фильтрации

```python
DB_PATH = os.path.expanduser("~/.gemini/antigravity-cli/conversation_summaries.db")
CONV_DIR = os.path.expanduser("~/.gemini/antigravity-cli/conversations")

def load_conversations(cwd: str) -> list[dict]:
    if not os.path.exists(DB_PATH):
        return []
    targets = {os.path.normpath(cwd), os.path.realpath(cwd)}
    git_root = detect_git_root(cwd)
    if git_root:
        targets.add(os.path.normpath(git_root))
        targets.add(git_root)

    # Открываем в режиме read-only по URI, чтобы не мешать WAL-записи основного процесса agy
    conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, timeout=2.0)
    try:
        rows = conn.execute("""
            SELECT conversation_id, title, preview, step_count, workspace_uris, last_modified_time
            FROM conversation_summaries
            WHERE step_count > 0
              AND COALESCE(parent_conversation_id, '') = ''
              AND (source = '' OR source = 'CORTEX_TRAJECTORY_SOURCE_CLI')
            ORDER BY last_modified_time DESC
        """).fetchall()
    finally:
        conn.close()

    items = []
    for cid, title, preview, steps, ws_json, mtime in rows:
        if not os.path.exists(os.path.join(CONV_DIR, f"{cid}.db")):
            continue
        uris = json.loads(ws_json) if ws_json else []
        if not any(uri_to_paths(u) & targets for u in uris if isinstance(u, str)):
            continue
        label = (title or preview or "(untitled)").replace("\n", " ").strip()
        items.append({"id": cid, "title": label, "steps": steps, "age": format_age(mtime)})
    return items
```

Четыре детали здесь появились уже по итогам реальных накладок:

1. **Режим read-only и проверка наличия `.db`**: база `conversation_summaries.db` работает в режиме WAL, поэтому открываем её строго с `mode=ro`. После удаления старых диалогов в индексе иногда остаются висячие строки, и проверка `conversations/<cid>.db` отсекает мёртвые записи.
2. **Отсечение сабагентов и пустых диалогов**: `step_count > 0` убирает сессии, закрытые сразу после старта, а `COALESCE(parent_conversation_id, '') = ''` скрывает фоновые записи субагентов — список сразу становится чистым.
3. **Отрисовка TUI напрямую через `/dev/tty`**: поскольку `agyr()` забирает выбор через подстановку `picked="$(python3 agy-pick.py ...)"`, поток `stdout` перенаправлен в переменную. Интерфейс обязан читать и рисовать напрямую в `/dev/tty`, отдавая в `stdout` только выбранный `conversation_id` (или `__NEW__`).
4. **Корректное выравнивание широких символов и два режима сортировки**: ширина заголовка считается через `unicodedata.east_asian_width`, чтобы широкие символы не сталкивали правую колонку `steps / age` на следующую строку. При вызове `agyr` без аргументов передаётся `--new-first` и первой строкой стоит `+ Новая сессия` (Enter мгновенно открывает новый чат); при `agyr -r` сверху оказывается последняя сессия (Enter сразу продолжает работу).

---

## 4. Пятицветный заголовок окна и уведомления при потере фокуса (`hooks.json` + `title.sh`)

В `settings.json` у `agy` можно указать скрипт `title` для динамического обновления заголовка терминала, но в JSON, который передаётся скрипту, есть только `agent_state` и `tool_confirmation_pending`. Этого хватает, чтобы отличить «простой / работу / ожидание подтверждения инструмента / ошибку», **но невозможно понять, что агент вызвал `ask_question` и ждёт выбора варианта от пользователя**.

В реальной работе именно `ask_question` чаще всего заставляет впустую терять время: в заголовке горит «в работе», думаешь, что агент пишет код, а через десять минут открываешь окно и видишь, что он давно ждёт ответа A или B.

### Полная цепочка передачи состояния

Мостом между хуками и `title.sh` служит легковесный локальный файл-флаг:

{% mermaid %}
sequenceDiagram
    participant A as Gemini Agent
    participant H as hooks.json<br/>(ask-question-state.py)
    participant F as /tmp/agy-waiting-choice/
    participant T as title.sh (периодический опрос)
    participant D as Рабочий стол Linux (xdotool / notify-send)

    A->>H: PreToolUse (matcher: ask_question)
    H->>F: Запись conv-<sha256[:24]>.flag
    H->>D: xdotool: фокус вне терминала → notify-send 🔵 Ожидает выбора
    T->>F: Проверка наличия .flag при state != idle
    T-->>T: В заголовке загорается 🔵 dir | title | branch
    Note over A,D: Пользователь возвращается и выбирает вариант
    A->>H: PostToolUse (matcher: ask_question)
    H->>F: Удаление .flag, заголовок возвращается к 🟣 В работе
    A->>H: Stop (NO_TOOL_CALL / ERROR)
    H->>F: Очистка остатков .flag + проверка cooldown 15 с
    H->>D: Вне фокуса: 🟢 Готово или 🔴 Ошибка
{% endmermaid %}

### 1. Конфигурация хуков (`~/.gemini/config/hooks.json`)

```json
{
  "title-waiting-choice": {
    "PreToolUse": [
      {
        "matcher": "ask_question",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ask-question-state.py set",
            "timeout": 5
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "ask_question",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ask-question-state.py clear",
            "timeout": 5
          }
        ]
      }
    ],
    "Stop": [
      {
        "type": "command",
        "command": "python3 ~/.gemini/config/hooks/ask-question-state.py clear",
        "timeout": 5
      }
    ]
  }
}
```

### 2. Скрипт флагов и тихих уведомлений (`ask-question-state.py`)

Если слать системное уведомление на каждое завершение хода, всплывашки в углу экрана быстро начнут мешать, когда вы и так смотрите прямо в терминал. В скрипт встроены три фильтра против шума:

- **Проверка фокуса окна**: вызывается `xdotool getactivewindow getwindowclassname`; если активное окно входит в белый список терминалов (Terminator, Kitty, Alacritty, WezTerm, Ghostty и др.), уведомление не показывается;
- **Ограничение частоты на 15 секунд**: для `Stop` сохраняется метка времени `notify-<key>.ts` по ключу сессии, чтобы серия быстрых подшагов не заспамила экран;
- **Переменная для быстрого отключения**: при записи скринкаста или демонстрации достаточно выставить `AGY_NO_NOTIFY=1`; в ветке `PreToolUse` **обязательно выводим `{"decision": "allow"}`**, чтобы не заблокировать вызов инструмента.

```python
#!/usr/bin/env python3
"""Antigravity hook: track ask_question state for title.sh and send desktop notifications when unfocused."""
import hashlib, json, os, shutil, subprocess, sys, time
from pathlib import Path

STATE_DIR = Path("/tmp/agy-waiting-choice")
TERMINAL_CLASSES = (
    "terminator", "gnome-terminal", "kitty", "alacritty",
    "wezterm", "konsole", "xfce4-terminal", "tilix", "xterm", "ghostty",
)
STOP_NOTIFY_COOLDOWN_S = 15.0

def key_for(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()[:24]

def collect_keys(payload: dict) -> list[str]:
    conv_id = str(payload.get("conversationId") or payload.get("conversation_id") or "").strip()
    if conv_id:
        return ["conv-" + key_for(conv_id)]
    keys = []
    for raw in payload.get("workspacePaths") or []:
        if isinstance(raw, str) and raw.strip():
            keys.append("ws-" + key_for(os.path.realpath(raw.strip())))
    return keys

def terminal_is_focused() -> bool:
    if not os.environ.get("DISPLAY") or not shutil.which("xdotool"):
        return False
    res = subprocess.run(
        ["xdotool", "getactivewindow", "getwindowclassname"],
        capture_output=True, text=True, timeout=0.5, check=False,
    )
    return res.returncode == 0 and any(t in res.stdout.strip().lower() for t in TERMINAL_CLASSES)

def should_throttle(key: str) -> bool:
    stamp = STATE_DIR / f"notify-{key}.ts"
    now = time.time()
    try:
        if now - float(stamp.read_text().strip()) < STOP_NOTIFY_COOLDOWN_S:
            return True
    except (OSError, ValueError):
        pass
    stamp.write_text(f"{now}\n")
    return False

def send_desktop_notification(title: str, body: str, urgency: str = "normal") -> None:
    if os.environ.get("AGY_NO_NOTIFY") == "1" or not os.environ.get("DISPLAY"):
        return
    notify_bin = shutil.which("notify-send")
    if not notify_bin or terminal_is_focused():
        return
    subprocess.Popen(
        [notify_bin, "-a", "Antigravity", "-u", urgency, "-t", "6000", title, body],
        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        start_new_session=True, close_fds=True,
    )

def main() -> int:
    action = sys.argv[1] if len(sys.argv) > 1 else ""
    payload = json.load(sys.stdin) if not sys.stdin.isatty() else {}
    STATE_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    keys = collect_keys(payload)
    label = os.path.basename(str(payload.get("cwd") or "").rstrip("/")) or "agy"

    if action == "set":
        for k in keys:
            (STATE_DIR / f"{k}.flag").write_text("1\n")
        send_desktop_notification(f"🔵 Antigravity ожидает выбора ({label})", "Агент задал вопрос — вернитесь в терминал для ответа.")
        print('{"decision": "allow"}')
    elif action == "clear":
        for k in keys:
            (STATE_DIR / f"{k}.flag").unlink(missing_ok=True)
        if payload.get("hookEventName") == "Stop":
            reason = str(payload.get("terminationReason") or "")
            fully_idle = payload.get("fullyIdle", True)
            tk = keys[0] if keys else "global"
            if reason == "ERROR" and not should_throttle(tk):
                send_desktop_notification(f"🔴 Ошибка Antigravity ({label})", "Сессия прервана из-за ошибки, проверьте терминал.", "critical")
            elif reason == "NO_TOOL_CALL" and fully_idle and not should_throttle(tk):
                send_desktop_notification(f"🟢 Antigravity завершил задачу ({label})", "Текущий ответ полностью сформирован.", "low")
        print("{}")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
```

### 3. Пятицветный скрипт заголовка (`~/.gemini/antigravity-cli/title.sh`)

При написании `title.sh` всплыли те же грабли, что и в статусной строке Claude: если разбирать поля через `IFS=$'\t' read`, то при пустом `branch` или `title` bash схлопывает соседние пробельные разделители и сдвигает все последующие переменные влево. Поэтому используем **один вызов `jq` с выводом по одному полю на строку и чтение в массив через `mapfile -t`** — сдвиг исключён полностью:

```bash
#!/usr/bin/env bash
set -euo pipefail

# Один вызов jq разбирает JSON статуса сессии; построчное чтение защищает от схлопывания пустых полей в IFS
mapfile -t FIELDS < <(
  jq -r '[
    (.agent_state // "idle"),
    (if .tool_confirmation_pending == true then "1" else "0" end),
    ((.subagents // []) | if type == "array" then map(select(type == "object" and .status == "running")) | length else 0 end | tostring),
    ((.task_count // 0) | if type == "number" and . > 0 then floor else 0 end | tostring),
    (.workspace.current_dir // .workspace.project_dir // .cwd // ""),
    (.vcs.branch // .workspace.vcs.branch // ""),
    (.conversation_title // .title // ""),
    (.conversation_id // .conversationId // .session_id // "")
  ] | map(tostring | gsub("[\r\n\t]+"; " ")) | .[]' 2>/dev/null || printf 'idle\n0\n0\n0\n\n\n\n\n'
)

STATE="${FIELDS[0]:-idle}"
CONFIRM="${FIELDS[1]:-0}"
RUNNING_SUBAGENTS="${FIELDS[2]:-0}"
RUNNING_TASKS="${FIELDS[3]:-0}"
CWD="${FIELDS[4]:-}"
BRANCH="${FIELDS[5]:-}"
TITLE="${FIELDS[6]:-}"
CONV_ID="${FIELDS[7]:-}"

WAITING_CHOICE="0"
if [ "$STATE" != "idle" ] && [ -d /tmp/agy-waiting-choice ]; then
  if [ -n "$CONV_ID" ]; then
    CONV_KEY=$(printf '%s' "$CONV_ID" | sha256sum)
    [ -f "/tmp/agy-waiting-choice/conv-${CONV_KEY:0:24}.flag" ] && WAITING_CHOICE="1"
  elif [ -n "$CWD" ]; then
    REAL_CWD=$(realpath -m "$CWD" 2>/dev/null || printf '%s' "$CWD")
    WS_KEY=$(printf '%s' "$REAL_CWD" | sha256sum)
    [ -f "/tmp/agy-waiting-choice/ws-${WS_KEY:0:24}.flag" ] && WAITING_CHOICE="1"
  fi
fi

if [ "$STATE" = "error" ]; then
  DOT="🔴"
elif [ "$WAITING_CHOICE" = "1" ]; then
  DOT="🔵"
elif [ "$CONFIRM" = "1" ]; then
  DOT="🟡"
elif [ "$STATE" != "idle" ] || [ "$RUNNING_SUBAGENTS" -gt 0 ] || [ "$RUNNING_TASKS" -gt 0 ]; then
  DOT="🟣"
else
  DOT="🟢"
fi

DIR=""
[ -n "$CWD" ] && DIR=$(basename "$CWD")
[ "${#TITLE}" -gt 32 ] && TITLE="${TITLE:0:31}…"

PARTS=()
[ -n "$DIR" ] && PARTS+=("$DIR")
[ -n "$TITLE" ] && PARTS+=("$TITLE")
[ -n "$BRANCH" ] && PARTS+=("$BRANCH")

if [ "${#PARTS[@]}" -eq 0 ]; then
  printf '%s agy\n' "$DOT"
else
  OUT="${PARTS[0]}"
  for ((i = 1; i < ${#PARTS[@]}; i++)); do OUT+=" | ${PARTS[$i]}"; done
  printf '%s %s\n' "$DOT" "$OUT"
fi
```

---

## 5. Двухстрочный статус-бар (`agy-powerline`) и подключение в `settings.json`

Заголовок окна решает задачу беглого обзора при переключении окон и работе со сплитами. А в нижней части активного терминала я поставил готовый инструмент сообщества `agy-powerline` — проще, чем писать собственный шелл-виджет, к тому же из коробки есть адаптация под ширину и индикаторы квот.

Конфиг `~/.agy-powerline/statusline.config.json` разбит на две строки: «контекст/код» сверху и «ресурсы/квоты» снизу:

| Строка | Включённые виджеты | Что видно сразу |
| :-: | :--- | :--- |
| **Строка 1** | `cwd(depth:2)` · `agentState` · `git(gitLink)` · `gitFiles` · `gitChanges` · `gitStash` · `gitWorktree` · `model` · `contextTokens(warn:65, crit:85)` · `mode` | Какой репозиторий, грязная ли ветка, какая модель, насколько заполнен контекст |
| **Строка 2** | `title(maxWidth:24)` · `tasks(alwaysShow)` · `queue` · `cacheHit` · `fiveHourPct` · `fiveHourReset` · `weeklyPct` · `weeklyReset` · `sessionTime` · `tokensToday` | Сколько фоновых задач и сообщений в очереди, hit rate кэша, остаток 5-часовой и недельной квоты |

Осталось подключить `statusLine` и `title` в `~/.gemini/antigravity-cli/settings.json`:

```json
{
  "enableTerminalSandbox": true,
  "pickerGrouping": "grouped",
  "statusLine": {
    "type": "command",
    "command": "'/usr/bin/node' '/home/user/.agy-powerline/statusline.js'",
    "enabled": true
  },
  "title": {
    "type": "command",
    "command": "~/.gemini/antigravity-cli/title.sh",
    "enabled": true
  }
}
```

{% note info %}
Если у вас включён `enableTerminalSandbox: true`, заодно проверьте `permissions.deny` в `settings.json`: в правилах `read_file(...)` нужно указывать точный путь каталога (например, `read_file(/home/user/.ssh)`), без шаблона `/**`, иначе валидация песочницы выдаст ошибку и заблокирует все команды в песочнице.
{% endnote %}

---

## Полный список файлов

Вся доработка живёт в пользовательских каталогах и никак не затрагивает рабочие репозитории:

| Файл | Назначение |
| :--- | :--- |
| `~/.zshrc` (`agyr`) | Повторное использование Keyring по SSH, запуск селектора при пустом вызове/`-r`, проброс подкоманд, автоподстановка `--project` |
| `~/.gemini/bin/agy-project.py` | Вычисление корня Git и атомарное ленивое создание `~/.gemini/config/projects/<slug>.json` |
| `~/.gemini/bin/agy-pick.py` | Read-only чтение `conversation_summaries.db` и строгая фильтрация сессий по текущему каталогу/репозиторию |
| `~/.config/systemd/user/antigravity-cli-daemon.service` | Постоянный одиночный сервис `agy remote-control serve` (устройство Remote Control и `loginctl enable-linger` — в [статье №12 базовой серии](/ru/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)) |
| `~/.gemini/config/hooks.json` + `hooks/ask-question-state.py` | Отслеживание флага `ask_question` и отправка системных уведомлений при потере фокуса |
| `~/.gemini/antigravity-cli/title.sh` | Единичный разбор JSON через `jq` и пятицветный индикатор в заголовке окна |
| `~/.agy-powerline/statusline.config.json` | Двухстрочный нижний статус-бар |

---

## Навигация по серии

- Оглавление: [Google Antigravity (AGY): инженерная практика · Оглавление](/ru/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Следующая статья: [Ленивый прокси MCP и группировка вкладок Chrome по сессиям](/ru/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)
