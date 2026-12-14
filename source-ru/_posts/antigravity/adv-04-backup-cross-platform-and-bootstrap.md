---
title: "Бэкап среды AGY, кроссплатформенность и скрипт init.sh"
date: 2026-11-28 19:25:00
updated: 2026-11-28 19:20:00
tags:
  - Antigravity
  - Gemini
  - Инженерная практика
categories:
  - Практика Antigravity
series: antigravity-advanced
series_index: 4
description: "Сжимаем 1,4 ГБ ~/.gemini в приватный репо на 1,1 МБ: белый список sync.py, слияние конфигов, защита от утечек, перенос на macOS/Windows и init.sh."
cover: /img/antigravity/adv-04-cover.webp
---

После первых трёх статей на локальной машине собралась целая инженерная обвязка: лаунчер `agyr`, селектор сессий по каталогу, пятицветный заголовок, ленивые MCP-прокси, антиобходные хуки, глобальные скиллы и расширение для группировки вкладок Chrome.

Но чем удобнее среда, тем сильнее тревога: **если завтра умрёт диск или придётся переезжать на macOS / новую рабочую станцию, неужели собирать всё это заново по заметкам?**

Я просмотрел готовые инструменты бэкапа Antigravity на GitHub (`antigravity-storage-manager`, `antigravity-sync` и др.): почти все они смотрят только на IDE и историю чатов, пропуская самописные CLI-скрипты в `~/.gemini/bin`, `~/.agents/skills`, `~/.agy-powerline`, `systemd` и `~/.zshrc`. А если просто загнать весь каталог в Git или разложить через GNU Stow, репозиторий мгновенно захламится 1,1 ГБ баз диалогов, 244 МБ `node_modules` и временными кэшами.

В этой статье разберу итоговую схему **бэкапа и развёртывания на новой машине без сторонних зависимостей**. Связка `manifest.json` + `sync.py` + `init.sh`, кроссплатформенная адаптация и ежедневный таймер `systemd --user` дают простую модель: «фоновый автобэкап каждый день, восстановление на новой машине одной командой `./init.sh`».

<!-- more -->

![Схема бэкапа среды AGY по белому списку, кроссплатформенной адаптации и скрипта init.sh](/img/antigravity/adv-04-backup-bootstrap-architecture.webp)

---

## 1. Разбираем 1,4 ГБ каталога: что реально должно попасть в Git

Перед написанием скриптов я замерил реальный объём через `du -sh ~/.gemini/*`. Результат оказался неожиданным: **из 1,4 ГБ уникальные скрипты и настройки, потеря которых действительно болезненна, занимают всего 1,1 МБ**:

| Слой | Пути и реальный размер | Политика бэкапа |
| :--- | :--- | :--- |
| **Ключевые конфиги и скрипты (~1,1 МБ)** | `~/.gemini/bin/` (92K)<br/>`~/.gemini/config/` (544K, без `node_modules`)<br/>`~/.gemini/antigravity-cli/{settings.json,title.py}`<br/>`~/.gemini/chrome-tab-group-ext/` (20K)<br/>`~/.gemini/memory/knowledge-graph.jsonl` (108K)<br/>`~/.agents/skills/` (без облачного `synced/`)<br/>`~/.agy-powerline/{statusline.config.json,install.json,statusline.js}`<br/>`~/.config/systemd/user/antigravity-cli-daemon.service` | **Строгий белый список в приватный Git-репозиторий** |
| **Воспроизводимые зависимости (244 МБ)** | `~/.gemini/mcp-servers/*` | **Без `node_modules`**, храним только 4 пары `package.json` + `package-lock.json`; на новой машине `npm ci` восстанавливает точные версии за 10 секунд |
| **Секреты (8 КБ)** | `~/.gemini/secrets/jira.env` | **Никогда не коммитим**, в репозитории лежит только шаблон `templates/jira.env.example` |
| **Тяжёлые рантайм-данные (1,1 ГБ)** | `~/.gemini/antigravity-cli/{conversations,brain,log,cache}` | **Вне Git**; при необходимости архивации делаем холодный бэкап через `sqlite3.backup()` |

Два «неочевидных угла», о которых проще всего забыть:
- `~/.agents/skills/`: пользовательские глобальные скиллы (`code-review`, `debug-root-cause`, `git-commit`) лежат именно там, а не в `~/.gemini/`; при этом подкаталог `synced/` синхронизируется из облака и должен быть исключён.
- `~/.gemini/memory/knowledge-graph.jsonl`: межсессионная память в формате текстового JSONL — добавив её в приватный Git, бесплатно получаем историю изменений графа знаний.

---

## 2. Аккуратно выносим `agyr` из `~/.zshrc`

Никогда не бэкапьте `~/.zshrc` целиком — там намешаны CUDA, прокси, корпоративные пути и десятки настроек конкретной машины.

Я вынес 80 строк инициализации D-Bus/Keyring и функции `agyr()` из первой статьи в отдельный файл `~/.gemini/bin/agyr.zsh` (заодно заменив `/home/user/.local/bin` на `$HOME/.local/bin`), а в конце `~/.zshrc` оставил трёхстрочный блок с маркерами границ:

```zsh
# >>> ai-env agyr >>>
[[ -r "$HOME/.gemini/bin/agyr.zsh" ]] && source "$HOME/.gemini/bin/agyr.zsh"
# <<< ai-env agyr <<<
```

Благодаря этому скрипт восстановления идемпотентно добавляет или обновляет только этот блок и **никогда не затирает существующий `.zshrc` на новой машине**.

---

## 3. Синхронизатор по белому списку: нормализация путей, слияние полей и защита от утечек

Я не стал тянуть `chezmoi` ради одного AGY, чтобы не учить ещё один синтаксис `.tmpl`, а написал `manifest.json` + `sync.py` на стандартной библиотеке Python. Внутри сразу предусмотрены каталоги `files/agy/`, `files/claude/` и `files/codex/` на случай добавления других ИИ-инструментов.

Общий поток данных:

{% mermaid %}
flowchart LR
    LOC["Локальные конфиги<br/>~/.gemini · ~/.agents"] --> EXP["sync.py export"]
    EXP --> NORM["Нормализация путей<br/>__HOME__ / __NODE__"]
    NORM --> STRIP["strip_keys очистка локальных полей"]
    STRIP --> CHK{"sync.py check<br/>утечки / лимит 2 МБ"}
    CHK -- "Ошибка" --> BLOCK["Блокировка + уведомление"]
    CHK -- "ОК" --> GIT["Приватный Git-репо"]
    GIT --> RES["sync.py restore"]
    RES --> NEW["Распаковка и слияние локальных полей"]
{% endmermaid %}

### 1. Зачем нужно слияние JSON на уровне ключей (`strip_keys`)

На одной машине копирование целых файлов работает без сюрпризов. Но как только синхронизируешь рабочий Linux и домашний macOS, два файла начинают постоянно конфликтовать:
- `trustedWorkspaces` в `settings.json` (пути к репозиториям на машинах разные);
- `userSettings.cliRemoteControlHostname` и `userSettings.remoteControlHostname` в `config.json` (у каждого хоста своё имя удалённого инстанса).

Поле `strip_keys` в `manifest.json` аккуратно разводит их по сторонам:

```json
{
  "version": 2,
  "placeholder": "__HOME__",
  "node_placeholder": "__NODE__",
  "max_file_bytes": 2097152,
  "items": [
    {
      "id": "gemini-config-json",
      "type": "file",
      "source": ".gemini/config/config.json",
      "repo": "files/agy/gemini/config/config.json",
      "templated": true,
      "mode": "0600",
      "strip_keys": [
        "userSettings.cliRemoteControlHostname",
        "userSettings.remoteControlHostname"
      ]
    },
    {
      "id": "gemini-cli-settings",
      "type": "file",
      "source": ".gemini/antigravity-cli/settings.json",
      "repo": "files/agy/gemini/antigravity-cli/settings.json",
      "templated": true,
      "mode": "0600",
      "strip_keys": ["trustedWorkspaces"]
    }
  ]
}
```

При экспорте `sync.py` вырезает перечисленные ключи и заменяет путь `shutil.which("node")` (например, `/usr/bin/node`) на плейсхолдер `__NODE__`. При восстановлении, если JSON на целевой машине уже есть, локальные поля подмешиваются обратно, а `__NODE__` разворачивается в актуальный путь Node (например, `/opt/homebrew/bin/node` на Apple Silicon):

```python
def restore_file(src: Path, dest: Path, *, templated: bool, replacements: list[tuple[str, str]],
                 strip_keys: list[str] | None = None, mode: int | None = None) -> None:
    raw = src.read_bytes()
    if templated and is_text_bytes(raw):
        text = apply_replacements(raw.decode("utf-8"), replacements)
        raw = text.encode("utf-8")

    if strip_keys and dest.is_file() and is_text_bytes(raw):
        incoming = json.loads(raw.decode("utf-8"))
        existing = json.loads(dest.read_text(encoding="utf-8"))
        if isinstance(incoming, dict) and isinstance(existing, dict):
            for key_path in strip_keys:
                found, val = get_nested(existing, key_path)
                if found:
                    set_nested(incoming, key_path, val)
            raw = (json.dumps(incoming, ensure_ascii=False, indent=2) + "\n").encode("utf-8")

    write_file_atomic(dest, raw, mode=mode)
```

### 2. Четыре проверки перед коммитом (`sync.py check`)

Даже приватный репозиторий нельзя оставлять без защиты. Перед `git commit` команда `sync.py push` прогоняет четыре обязательные проверки и при любом срабатывании прерывает отправку с системным уведомлением:

- **Запрещённые пути и расширения**: `secrets/`, `node_modules/`, `.git/`, `*.env` (разрешены только `*.env.example`), `*.key`, `*.pem`, `*.db`;
- **Лимит размера файла 2 МБ**: страховка от случайного попадания SQLite-базы или бинарника в белый список;
- **Регулярки на секреты**: поиск `ghp_`/`gho_`, `sk-`, `AKIA...`, `PRIVATE KEY`, непустых `JIRA_PERSONAL_TOKEN=...`;
- **Проверка нормализации путей**: в `templated`-файлах не должно остаться реального локального `$HOME`.

---

## 4. Четыре кроссплатформенные правки для работы на macOS и Windows

Собрав репозиторий бэкапа, я построчно проверил скрипты из первой и второй статей на совместимость с macOS и Windows и нашёл 4 места, которые **гарантированно ломаются** вне Linux:

| Исходная реализация | Что ломается на другой ОС | Кроссплатформенная правка |
| :--- | :--- | :--- |
| `title.sh` (`mapfile` из bash 4 + `jq` + `sha256sum`) | В стандартном bash 3.2 на macOS **нет `mapfile`** и нет `sha256sum` (там `shasum -a 256`) | Переписан в 80-строчный `title.py` без зависимостей; `settings.json` переключён на `python3 ~/.gemini/antigravity-cli/title.py` |
| `ask-question-state.py` вызывает только `xdotool` / `notify-send` | На macOS уведомления молчат, `/tmp` зашит жёстко | Переход на `tempfile.gettempdir()` + ветка `sys.platform == "darwin"` с `osascript` для проверки фокуса и показа уведомлений |
| `chrome-devtools-mcp-lazy.py` хардкодит `/usr/bin/google-chrome` и `import fcntl` | На macOS Chrome лежит в `/Applications/Google Chrome.app/...`; на Windows Python падает с `ImportError: fcntl` | Автоопределение путей Chrome/Docker по `sys.platform`; на POSIX — `fcntl`, на Windows — `msvcrt`; прямой запуск через `python3` в `mcp_config.json` без `.sh`-обёртки |
| `chrome-tab-group-ext` без поля `"key"` | Chrome считает ID распакованного расширения от абсолютного пути — при смене пользователя или ОС ID меняется | В `manifest.json` записан фиксированный публичный RSA-ключ `"key"`, навсегда закрепляющий Extension ID |

### 1. Фиксируем постоянный ID распакованного расширения Chrome

Не все знают, как Chrome вычисляет ID распакованного расширения: если в `manifest.json` нет поля `"key"`, хэшируется абсолютный путь каталога; **если же записать публичный RSA-ключ в DER-формате (Base64) в поле `"key"`, Chrome берёт первые 16 байт SHA-256 от ключа (маппинг на `a-p`)** — и на любой ОС из любой папки ID будет один и тот же:

```python
import base64, hashlib, subprocess

# В manifest.json сохраняем только публичный ключ; приватный на диск не пишем и сразу отбрасываем
priv = subprocess.check_output(["openssl", "genrsa", "2048"], stderr=subprocess.DEVNULL)
pub_der = subprocess.check_output(["openssl", "rsa", "-pubout", "-outform", "DER"], input=priv, stderr=subprocess.DEVNULL)
b64_key = base64.b64encode(pub_der).decode("ascii")
digest = hashlib.sha256(pub_der).hexdigest()[:32]
ext_id = "".join(chr(ord("a") + int(c, 16)) for c in digest)
print("EXT_ID =", ext_id)
print("PUB_KEY =", b64_key)
```

Вставляем `PUB_KEY` в `"key"` файла `~/.gemini/chrome-tab-group-ext/manifest.json`, сохраняем `EXT_ID` в `extension_id` и коммитим в бэкап. На новой машине достаточно один раз загрузить каталог расширения — копировать ID вручную больше не нужно.

### 2. Безопасная отправка уведомлений на macOS без инъекций (`ask-question-state.py`)

Важная мелочь: вызывая `osascript` из Python, **никогда не подставляйте заголовок и текст через f-string прямо в строку AppleScript** — кавычки в имени проекта сломают синтаксис или приведут к инъекции команд. Передавайте строки аргументами через `on run argv`:

```python
if sys.platform == "darwin":
    osascript = shutil.which("osascript")
    if osascript:
        script = "on run argv\ndisplay notification (item 2 of argv) with title (item 1 of argv)\nend run"
        subprocess.Popen(
            [osascript, "-e", script, title, body],
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            start_new_session=True, close_fds=True,
        )
```

---

## 5. Инициализация новой машины (`init.sh`) и ежедневный автобэкап

Одного `sync.py restore` мало — хочется после `git clone` на новой машине запустить одну команду `./init.sh`, и чтобы всё автоматизируемое настроилось само:

{% mermaid %}
sequenceDiagram
    participant U as Разработчик (новая машина)
    participant I as ./init.sh
    participant S as sync.py restore
    participant N as npm ci (mcp-servers)
    participant D as systemd --user

    U->>I: ./init.sh
    I->>I: [1/5] Проверка python3/git/node/npm/jq/xdotool
    I->>S: [2/5] Восстановление, подстановка __HOME__/__NODE__, патч .zshrc
    I->>I: [3/5] Создание 0700 secrets/ и копия jira.env.example
    I->>N: [4/5] npm ci в 4 каталогах MCP с точными версиями
    I->>D: [5/5] Включение демона remote-control и таймера бэкапа
    I-->>U: Вывод чеклиста ручных шагов (вход agy / jira.env / расширение)
{% endmermaid %}

Скрипт `init.sh` поддерживает флаги `--target DIR` и `--skip-npm`, чтобы можно было прогонять сухие прогоны в пустом каталоге `/tmp` (**непроверенный бэкап — это отсутствие бэкапа**):

```bash
# Имитация восстановления на macOS с уже существующими воркспейсами и hostname
python3 sync.py restore --target /tmp/test-cross-machine --node-bin /opt/homebrew/bin/node

# Двойной запуск init.sh для проверки идемпотентности (.zshrc без дублей, права 700/600/755 на месте)
./init.sh --target /tmp/test-restore --skip-npm
./init.sh --target /tmp/test-restore --skip-npm
```

А чтобы не забыть делать бэкап через две недели, ставим пользовательский таймер `systemd --user`:

```ini
# ~/.config/systemd/user/ai-env-backup.timer
[Unit]
Description=Daily backup of local AI/AGY environment

[Timer]
OnCalendar=*-*-* 20:30:00
RandomizedDelaySec=10m
Persistent=true

[Install]
WantedBy=timers.target
```

Параметр `Persistent=true` гарантирует, что если машина в 20:30 была выключена, задача догонит при следующем включении. Соответствующий `.service` запускает `python3 .../sync.py push --quiet`: при отсутствии изменений он молча завершается с кодом 0, а при наличии правок (обновились скрипты или граф памяти) и успешной проверке безопасности автоматически делает коммит и `git push` по SSH.

{% note info %}
После настройки `systemd --user` **обязательно прогоните сервис вручную через `systemctl --user start <service>`**, а не ограничивайтесь проверкой списка таймеров. В фоне у `systemd` минимальное окружение — живой запуск сразу покажет, подхватились ли SSH-ключ, настройки автора Git и отправка в удалённый репозиторий.
{% endnote %}

---

## Навигация по серии

- Предыдущая статья: [Изоляция .agent/, AST-хуки и read-only MCP для PG и Redis](/ru/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)
- Следующая статья: [Многосессионный Chrome в AGY: защита вкладок и 6-й цвет 🟠](/ru/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)
- Оглавление: [Google Antigravity (AGY): инженерная практика · Оглавление](/ru/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Базовая серия: [Заметки по практике Google Antigravity (AGY) · Оглавление](/ru/2026/11/28/antigravity/antigravity-series-index/)
