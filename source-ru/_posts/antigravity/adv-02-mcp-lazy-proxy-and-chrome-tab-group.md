---
title: "Ленивый прокси MCP и группировка вкладок Chrome по сессиям"
date: 2026-11-28 17:35:00
updated: 2026-11-28 17:35:00
tags:
  - Antigravity
  - Gemini
  - Инженерная практика
categories:
  - Практика Antigravity
series: antigravity-advanced
series_index: 2
description: "Два ленивых stdio-прокси на Python убирают холодный старт Chrome DevTools и Jira MCP, а MV3-расширение группирует вкладки по заголовку сессии AGY."
cover: /img/antigravity/adv-02-cover.webp
---

Как только настраиваешь глобальный набор MCP-серверов в `agy`, быстро вылезают два ощутимых побочных эффекта:

1. **Тяжёлые фоновые процессы взлетают с каждой сессией**: если напрямую прописать `chrome-devtools-mcp` или `docker run ... mcp-atlassian` в `mcp_config.json`, то даже ради правки пары строчек Go-теста без браузера и Jira каждый запуск `agy` поднимает отладочный Chrome или Docker-контейнер. Открыл четыре-пять панелей терминала — память и список контейнеров мгновенно раздуваются.
2. **Общий отладочный Chrome превращает панель вкладок в хаос**: едва свёл браузер к одному общему экземпляру, как три параллельные сессии начали сыпать `new_page` в одно окно. Десяток вкладок `localhost`, Swagger и страниц с ошибками перемешиваются в кучу — непонятно, какая вкладка к какой сессии относится, и закрыть лишнее страшно.

В этой статье разберу рабочее решение с моей машины. Сначала два stdio-прокси на чистом Python без сторонних зависимостей сводят холодный старт к нулю; затем 70-строчный RPC-скрипт в связке с минимальным Chrome MV3-расширением автоматически раскладывает вкладки каждой сессии AGY в группу с её заголовком.

<!-- more -->

![Схема ленивого stdio-прокси MCP и группировки вкладок Chrome по сессиям](/img/antigravity/adv-02-lazy-mcp-architecture.webp)

---

## 1. Разделяем стратегии ленивой загрузки для двух типов тяжёлых MCP

Сразу разведём два термина, которые часто путают: встроенный Lazy Loading в Antigravity из [статьи №8 базовой серии](/ru/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) — это **ленивая загрузка схем** (экономит токены промпта, но сами процессы всё равно запускаются вместе с сессией). Наши же прокси реализуют **ленивый запуск процессов и контейнеров** (экономят память, экземпляры отладочного Chrome и холодный старт Docker).

В глобальном `~/.gemini/config/mcp_config.json` у меня подключены четыре сервиса: `context7` и `memory` — лёгкие локальные Node-процессы, их можно стартовать напрямую, а основные потребители ресурсов — `chrome-devtools` и `jira-internal`:

```json
{
  "mcpServers": {
    "chrome-devtools": {
      "command": "/home/user/.gemini/bin/chrome-devtools-mcp.sh"
    },
    "context7": {
      "command": "/home/user/.gemini/mcp-servers/context7/node_modules/.bin/context7-mcp"
    },
    "jira-internal": {
      "command": "/home/user/.gemini/bin/jira-mcp.sh"
    },
    "memory": {
      "command": "/home/user/.gemini/mcp-servers/memory/node_modules/.bin/mcp-server-memory",
      "env": {
        "MEMORY_FILE_PATH": "/home/user/.gemini/memory/knowledge-graph.jsonl"
      }
    }
  }
}
```

Хотя цель одна, узкие места у этих двух серверов разные, поэтому используются **две разные модели прокси**:

| Сервис | Где реальный расход ресурсов | Стратегия прокси |
| :--- | :--- | :--- |
| `chrome-devtools` | Сам `chrome-devtools-mcp` лёгкий, тяжёлый — **экземпляр Chrome**, к которому он подключается | **Прозрачный проброс**: сразу стартует `chrome-devtools-mcp --browserUrl=...`, рукопожатие и `tools/list` проходят напрямую; только при перехвате `tools/call` прокси проверяет порт и при необходимости запускает отдельный отладочный Chrome |
| `jira-internal` | Весь сервер живёт внутри **Docker-контейнера**, и даже ради одного `tools/list` пришлось бы вызывать `docker run` | **Локальное рукопожатие**: Python-прокси сам отвечает на `initialize`, `ping`, `tools/list` и `notifications/*`; контейнер стартует лишь при первом `tools/call` с прозрачным повтором рукопожатия |

Сравнение пути запросов в обоих режимах:

{% mermaid %}
flowchart LR
    CLI["agy CLI"] --> P1["chrome-devtools-mcp-lazy.py"]
    P1 -- "initialize / tools/list" --> MCP1["chrome-devtools-mcp<br/>(без подключения к Chrome)"]
    P1 -- "первый tools/call" --> LOCK["flock .launch.lock + проверка 9223"]
    LOCK --> CHR["systemd-run поднимает отдельный Chrome<br/>(общий для всех сессий)"]
    CHR -.-> MCP1

    CLI --> P2["jira-mcp-lazy.py"]
    P2 -- "initialize / ping / tools/list" --> MEM["Прямой ответ Python<br/>(ноль Docker-процессов)"]
    P2 -- "первый tools/call" --> DKR["docker run --rm -i<br/>повтор initialize, затем прямой проброс"]
{% endmermaid %}

---

## 2. Ленивый прокси Chrome DevTools (`chrome-devtools-mcp-lazy.py`)

Сверху ставим тонкую shell-обёртку `~/.gemini/bin/chrome-devtools-mcp.sh` (удобно фиксировать путь и пробрасывать аргументы):

```bash
#!/usr/bin/env bash
set -euo pipefail
exec python3 /home/user/.gemini/bin/chrome-devtools-mcp-lazy.py "$@"
```

Основная логика живёт в `~/.gemini/bin/chrome-devtools-mcp-lazy.py`. В этих 170 строках закрыты четыре типичные ловушки, на которые я наткнулся на практике:

1. **Проверка локального порта должна игнорировать прокси-переменные**: на рабочей машине часто заданы `HTTP_PROXY` / `ALL_PROXY`. Если проверять `http://127.0.0.1:9223/json/version` через `urllib.request`, запрос может улететь в прокси и вернуть 502 — скрипт решит, что Chrome не запущен, и начнёт плодить копии. Использование низкоуровневого `http.client.HTTPConnection("127.0.0.1", 9223)` полностью обходит переменные окружения.
2. **Файловая блокировка от гонки при старте**: если две сессии одновременно вызывают браузер, без блокировки запустятся два Chrome на одном `--user-data-dir`, и один из них упадёт. Блокируем `<PROFILE_DIR>/.launch.lock` через `fcntl.flock` (таймаут 15 секунд), а после захвата повторно проверяем `is_ready()`.
3. **Отвязка жизненного цикла от CLI через `systemd-run --user --collect`**: если запустить Chrome обычным дочерним процессом прокси, закрытие терминала может отправить `SIGHUP` всей группе процессов и оборвать отладку в соседних сессиях. Сначала пробуем передать запуск в пользовательский systemd (`systemd-run --user --unit=agy-debug-chrome --collect`), и только при его отсутствии откатываемся на `start_new_session=True`.
4. **Обязательный отдельный `--user-data-dir`**: нельзя использовать стандартный профиль основного браузера — Chrome увидит уже работающий процесс и проигнорирует `--remote-debugging-port`.

Полный код прокси (пути обезличены):

```python
#!/usr/bin/env python3
"""Lazy-launch stdio proxy for chrome-devtools-mcp."""
import errno, fcntl, http.client, json, os, shutil, signal, subprocess, sys, time

HOST = "127.0.0.1"
PORT = int(os.environ.get("AGY_CHROME_DEBUG_PORT", "9223"))
URL = f"http://{HOST}:{PORT}"
PROFILE_DIR = os.environ.get(
    "AGY_CHROME_PROFILE_DIR",
    os.path.join(os.path.expanduser("~"), ".local", "share", "chrome-mcp-profile"),
)
LOCK_FILE = os.path.join(PROFILE_DIR, ".launch.lock")
CHROME_BIN = os.environ.get("AGY_CHROME_BIN", "/usr/bin/google-chrome")
MCP_BIN = os.environ.get(
    "AGY_CHROME_MCP_BIN",
    os.path.expanduser("~/.gemini/mcp-servers/chrome-devtools/node_modules/.bin/chrome-devtools-mcp"),
)


def is_ready() -> bool:
    """Directly probe local CDP endpoint, bypassing any proxy env vars."""
    conn = None
    try:
        conn = http.client.HTTPConnection(HOST, PORT, timeout=1.0)
        conn.request("GET", "/json/version")
        resp = conn.getresponse()
        resp.read()
        return resp.status == 200
    except OSError:
        return False
    finally:
        if conn is not None:
            conn.close()


def acquire_lock(fd: int, timeout_s: float = 15.0) -> bool:
    deadline = time.monotonic() + timeout_s
    while True:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return True
        except OSError as exc:
            if exc.errno not in (errno.EACCES, errno.EAGAIN) or time.monotonic() >= deadline:
                return False
            time.sleep(0.1)


def launch_chrome() -> None:
    chrome_args = [
        CHROME_BIN,
        f"--remote-debugging-address={HOST}",
        f"--remote-debugging-port={PORT}",
        f"--user-data-dir={PROFILE_DIR}",
        "--no-first-run",
        "--no-default-browser-check",
    ]
    launched = False
    if shutil.which("systemd-run") and (
        os.environ.get("DBUS_SESSION_BUS_ADDRESS") or os.environ.get("XDG_RUNTIME_DIR")
    ):
        res = subprocess.run(
            ["systemd-run", "--user", "--unit=agy-debug-chrome", "--collect", *chrome_args],
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            close_fds=True, check=False,
        )
        launched = res.returncode == 0
    if not launched:
        subprocess.Popen(
            chrome_args,
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            start_new_session=True, close_fds=True,
        )


def ensure_chrome() -> None:
    if os.environ.get("AGY_NO_AUTO_CHROME", "0") == "1" or is_ready():
        return
    os.makedirs(PROFILE_DIR, exist_ok=True)
    lock_fd = os.open(LOCK_FILE, os.O_CREAT | os.O_RDWR, 0o600)
    try:
        if not acquire_lock(lock_fd, timeout_s=15.0):
            return
        if not is_ready():
            launch_chrome()
            for _ in range(40):
                if is_ready():
                    break
                time.sleep(0.25)
    finally:
        try:
            fcntl.flock(lock_fd, fcntl.LOCK_UN)
        except OSError:
            pass
        os.close(lock_fd)


def needs_browser(raw_line: bytes) -> bool:
    if b"tools/call" not in raw_line:
        return False
    try:
        msg = json.loads(raw_line)
    except (ValueError, UnicodeDecodeError):
        return False
    if isinstance(msg, dict):
        return msg.get("method") == "tools/call"
    if isinstance(msg, list):
        return any(isinstance(item, dict) and item.get("method") == "tools/call" for item in msg)
    return False


def main() -> int:
    cmd = [
        MCP_BIN,
        f"--browserUrl={URL}",
        "--categoryExtensions",
        "--backgroundNewPages",
        "--no-usage-statistics",
        "--no-performance-crux",
        *sys.argv[1:],
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    def forward_signal(signum: int, _frame: object) -> None:
        if proc.poll() is None:
            try:
                proc.send_signal(signum)
            except ProcessLookupError:
                pass
        raise SystemExit(128 + signum)

    for sig in (signal.SIGTERM, signal.SIGINT, signal.SIGHUP):
        signal.signal(sig, forward_signal)

    assert proc.stdin is not None
    try:
        while True:
            line = sys.stdin.buffer.readline()
            if not line:
                break
            if needs_browser(line):
                ensure_chrome()
            try:
                proc.stdin.write(line)
                proc.stdin.flush()
            except BrokenPipeError:
                break
    finally:
        try:
            proc.stdin.close()
        except OSError:
            pass
    return proc.wait()


if __name__ == "__main__":
    raise SystemExit(main())
```

{% note info %}
**Заметка об эволюции**: в обработчике сигналов уже добавлен `raise SystemExit(128 + signum)`, чтобы процесс не зависал на блокирующем `sys.stdin.buffer.readline()` после `SIGTERM`. Если несколько терминалов делят один отладочный Chrome параллельно, обязательно прочитайте [#5 Многосессионный Chrome в AGY: защита вкладок и 6-й цвет 🟠](/ru/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) — там этот прокси доработан до двусторонней защиты по CDP `targetId`.
{% endnote %}

Пара полезных флагов в аргументах запуска:
- `--backgroundNewPages`: новые вкладки открываются в фоне и не перехватывают фокус окна;
- `--categoryExtensions`: включает инструменты управления расширениями — удобно перезагружать локальные расширения прямо в отладочном Chrome.

---

## 3. Прокси с локальным рукопожатием для Jira Docker MCP (`jira-mcp-lazy.py`)

Для Jira MCP используется образ `ghcr.io/sooperset/mcp-atlassian` с закреплённым дайджестом `@sha256` и двумя жёсткими ограничениями — `READ_ONLY_MODE=true` и `ENABLED_TOOLS=jira_get_issue,jira_search`, чтобы агент гарантированно не смог изменить рабочие задачи.

Проблема в том, что стоит прописать его в `mcp_config.json`, как `agy` при самом старте выполняет обнаружение MCP (`initialize` → `notifications/initialized` → `tools/list`), немедленно поднимает контейнер и держит его до закрытия сессии.

Решение — обработать весь этап обнаружения локально внутри Python-прокси:

- Прокси запоминает клиентский `initialize.params` (`protocolVersion`, `capabilities`) и мгновенно возвращает локальный ответ `initialize`;
- На `tools/list` отдаётся заранее сохранённая JSON Schema инструментов `jira_get_issue` и `jira_search`, а на `resources/list` и `prompts/list` — пустые массивы;
- Лишь при первом реальном вызове (`tools/call`) запускается `ensure_backend()`: поднимается Docker-контейнер, **от имени клиента повторяется сохранённый `initialize` со служебным ID `__agy_jira_lazy_init__`**, после ответа контейнера отправляется `notifications/initialized`;
- Затем запускается фоновый поток `_pump_stdout` для пересылки вывода контейнера обратно в `agy`, а главный цикл переходит на побайтовый проброс без лишних `json.loads`;
- При выходе закрывается `stdin` контейнера с аккуратной цепочкой `wait(5)` → `terminate()` → `kill()`, а `docker run --rm` подчищает контейнер без зомби-процессов.

Основная часть реализации (полное стострочное описание `TOOLS` сокращено — при реальной настройке достаточно один раз снять ответ `tools/list` с контейнера):

```python
#!/usr/bin/env python3
"""Lazy-launch stdio MCP proxy for jira-internal (mcp-atlassian Docker container)."""
import json, os, shlex, signal, subprocess, sys, threading

JIRA_ENV_PATH = os.environ.get(
    "AGY_JIRA_ENV_FILE",
    os.path.join(os.path.expanduser("~"), ".gemini", "secrets", "jira.env"),
)
JIRA_IMAGE = os.environ.get(
    "AGY_JIRA_IMAGE",
    "ghcr.io/sooperset/mcp-atlassian@sha256:5b7c9b64d4eb3210cab74be8bf3e6aeea9ed14f3042dc59ba5c5287bd4dbe466",
)
DOCKER_BIN = os.environ.get("AGY_DOCKER_BIN", "/usr/bin/docker")
INIT_INTERNAL_ID = "__agy_jira_lazy_init__"

# Заранее сохранённая схема read-only инструментов (jira_get_issue / jira_search) без старта контейнера
TOOLS = [
    {"name": "jira_get_issue", "description": "Get details of a specific Jira issue.", "inputSchema": {"type": "object", "required": ["issue_key"], "properties": {"issue_key": {"type": "string"}}}},
    {"name": "jira_search", "description": "Search Jira issues using JQL.", "inputSchema": {"type": "object", "required": ["jql"], "properties": {"jql": {"type": "string"}}}},
]

WRITE_LOCK = threading.Lock()


def write_client(raw_line: bytes) -> None:
    with WRITE_LOCK:
        sys.stdout.buffer.write(raw_line)
        sys.stdout.buffer.flush()


def send_json(obj: dict) -> None:
    write_client((json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8"))


def backend_command() -> list[str]:
    if not os.access(JIRA_ENV_PATH, os.R_OK):
        raise RuntimeError(f"Jira credentials file is missing or unreadable: {JIRA_ENV_PATH}")
    return [
        DOCKER_BIN, "run", "--rm", "-i",
        "--env-file", JIRA_ENV_PATH,
        "-e", "READ_ONLY_MODE=true",
        "-e", "ENABLED_TOOLS=jira_get_issue,jira_search",
        JIRA_IMAGE,
    ]


class LazyJiraProxy:
    def __init__(self) -> None:
        self.proc: subprocess.Popen[bytes] | None = None
        self.reader_thread: threading.Thread | None = None
        self.init_params: dict = {
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": {"name": "antigravity-lazy-proxy", "version": "1.0.0"},
        }

    def handle_local(self, msg: dict) -> bool:
        method, req_id = msg.get("method"), msg.get("id")
        if method == "initialize":
            if isinstance(msg.get("params"), dict):
                self.init_params = msg["params"]
            proto = self.init_params.get("protocolVersion") or "2024-11-05"
            if req_id is not None:
                send_json({
                    "jsonrpc": "2.0", "id": req_id,
                    "result": {
                        "protocolVersion": proto,
                        "capabilities": {"tools": {}},
                        "serverInfo": {"name": "jira-internal-lazy", "version": "1.0.0"},
                    },
                })
            return True
        if method == "ping":
            if req_id is not None:
                send_json({"jsonrpc": "2.0", "id": req_id, "result": {}})
            return True
        if method == "tools/list":
            if req_id is not None:
                send_json({"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}})
            return True
        if method in ("resources/list", "resources/templates/list", "prompts/list"):
            key = {"resources/list": "resources", "resources/templates/list": "resourceTemplates", "prompts/list": "prompts"}[method]
            if req_id is not None:
                send_json({"jsonrpc": "2.0", "id": req_id, "result": {key: []}})
            return True
        return isinstance(method, str) and method.startswith("notifications/") and req_id is None

    def ensure_backend(self) -> None:
        if self.proc is not None and self.proc.poll() is None:
            return
        proc = subprocess.Popen(backend_command(), stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        assert proc.stdin is not None and proc.stdout is not None

        # Повторяем initialize под внутренним ID, поглощаем ответ и отправляем notifications/initialized
        init_req = {"jsonrpc": "2.0", "id": INIT_INTERNAL_ID, "method": "initialize", "params": self.init_params}
        proc.stdin.write((json.dumps(init_req, separators=(",", ":")) + "\n").encode("utf-8"))
        proc.stdin.flush()

        while True:
            line = proc.stdout.readline()
            if not line:
                raise RuntimeError(f"jira-internal backend exited during initialize (rc={proc.wait()})")
            try:
                resp = json.loads(line)
            except (ValueError, UnicodeDecodeError):
                continue
            if isinstance(resp, dict) and resp.get("id") == INIT_INTERNAL_ID:
                if "error" in resp:
                    raise RuntimeError(f"jira-internal initialize failed: {resp['error']}")
                break

        inited = {"jsonrpc": "2.0", "method": "notifications/initialized"}
        proc.stdin.write((json.dumps(inited, separators=(",", ":")) + "\n").encode("utf-8"))
        proc.stdin.flush()

        self.proc = proc
        self.reader_thread = threading.Thread(target=self._pump_stdout, args=(proc,), daemon=True)
        self.reader_thread.start()

    @staticmethod
    def _pump_stdout(proc: subprocess.Popen[bytes]) -> None:
        assert proc.stdout is not None
        try:
            for line in iter(proc.stdout.readline, b""):
                write_client(line)
        except OSError:
            pass
```

С этим прокси можно открыть хоть 10 сессий `agy` для работы с кодом — в `docker ps` не будет ни одного контейнера Jira. Когда понадобится тикет, первый `jira_get_issue` займёт около 1,5 секунды на старт контейнера, а все последующие запросы в сессии пойдут мгновенно по уже открытому каналу.

{% note info %}
После обновления образа MCP с изменением аргументов инструментов не забудьте синхронизировать список `TOOLS` в прокси. Но для Jira-сервиса с двумя read-only запросами схема не меняется месяцами, так что обслуживание почти нулевое.
{% endnote %}

---

## 4. Общий Chrome для всех сессий: автоматическая группировка вкладок по заголовку AGY

Когда Chrome сведён к одному экземпляру на порту 9223, на первый план выходит проблема перемешанных вкладок из разных сессий.

Нативный API `chrome.tabGroups` доступен только браузерным расширениям — сам протокол CDP группы вкладок создавать не умеет. Если разбить задачу на три компонента, решение получается очень чистым:

1. **Получение заголовка текущей сессии AGY** (`session-tab-url.py`)
2. **Минимальное MV3-расширение на 50 строк JS в отладочном Chrome** (`~/.gemini/chrome-tab-group-ext/`)
3. **Глобальный Skill, обязывающий агента оборачивать URL перед открытием вкладки** (`~/.gemini/config/skills/browser-tab-group/SKILL.md`)

Полная схема взаимодействия:

{% mermaid %}
sequenceDiagram
    participant A as Сессия Antigravity
    participant S as session-tab-url.py
    participant LS as Локальный LS (GetConversation)
    participant MCP as chrome-devtools MCP
    participant EXT as MV3-расширение (group.html)

    A->>S: --url "https://example.com"
    S->>LS: POST /product.v1.ConversationService/GetConversation
    LS-->>S: annotations.title (фолбэк state.summary)
    S-->>A: chrome-extension://<ext_id>/group.html?group=<title>&url=<target>
    A->>MCP: new_page(url="chrome-extension://...")
    MCP->>EXT: Открытие промежуточной страницы
    EXT->>EXT: chrome.tabGroups.query(title) добавить в группу или создать
    EXT->>EXT: Проверка ^https?:// и chrome.tabs.update на целевой URL
{% endmermaid %}

### 1. Чтение заголовка сессии и сборка URL-редиректа (`session-tab-url.py`)

При запуске команд `agy` пробрасывает три переменные окружения: `ANTIGRAVITY_LS_ADDRESS`, `ANTIGRAVITY_CSRF_TOKEN` и `ANTIGRAVITY_CONVERSATION_ID`. Вызываем локальный Connect-RPC метод `ConversationService/GetConversation`, берём `annotations.title`, а при его отсутствии — `state.summary`:

```python
#!/usr/bin/env python3
"""Print the current Antigravity conversation title (or a tab-grouper redirect URL)."""
import json, os, sys, urllib.parse, urllib.request


def get_session_title():
    addr = os.environ.get("ANTIGRAVITY_LS_ADDRESS", "").strip()
    csrf = os.environ.get("ANTIGRAVITY_CSRF_TOKEN", "").strip()
    conv_id = os.environ.get("ANTIGRAVITY_CONVERSATION_ID", "").strip()
    if not (addr and csrf and conv_id):
        raise RuntimeError(
            "Missing Antigravity conversation env vars "
            "(ANTIGRAVITY_LS_ADDRESS / ANTIGRAVITY_CSRF_TOKEN / ANTIGRAVITY_CONVERSATION_ID)."
        )
    req = urllib.request.Request(
        f"http://{addr}/product.v1.ConversationService/GetConversation",
        data=json.dumps({"conversationId": conv_id}).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Connect-Protocol-Version": "1",
            "x-antigravity-csrf-token": csrf,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=3) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        raise RuntimeError(
            f"Failed to resolve conversation title via GetConversation ({exc}). "
            "If blocked by sandbox (e.g., HTTP 403 / connection refused), "
            "rerun this command outside the sandbox."
        ) from exc
    title = (data.get("annotations") or {}).get("title") or ""
    summary = (data.get("state") or {}).get("summary") or ""
    picked = title.strip() or summary.strip()
    if not picked:
        raise RuntimeError(f"Conversation {conv_id} has neither annotations.title nor state.summary.")
    return picked


def main():
    try:
        title = get_session_title()
    except RuntimeError as exc:
        print(str(exc), file=sys.stderr)
        return 1
    if len(sys.argv) >= 3 and sys.argv[1] == "--url":
        ext_id = os.environ.get("AGY_TAB_GROUP_EXT_ID", "").strip()
        if not ext_id:
            cfg = os.path.expanduser("~/.gemini/chrome-tab-group-ext/extension_id")
            if os.path.isfile(cfg):
                with open(cfg, encoding="utf-8") as f:
                    ext_id = f.read().strip()
        if not ext_id:
            print("Missing extension_id", file=sys.stderr)
            return 1
        query = urllib.parse.urlencode({"group": title, "url": sys.argv[2]})
        print(f"chrome-extension://{ext_id}/group.html?{query}")
        return 0
    print(title)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

### 2. Минимальное MV3-расширение (`manifest.json` + `group.html` + `group.js`)

Файлы лежат в `~/.gemini/chrome-tab-group-ext/`. Достаточно один раз включить режим разработчика на `chrome://extensions` в отладочном Chrome, загрузить распакованное расширение и сохранить его ID в файл `extension_id` в том же каталоге.

{% note info %}
Чтобы распакованное расширение получало один и тот же ID на всех машинах и его не приходилось переписывать вручную, в `manifest.json` можно зафиксировать поле `"key"`. Способ генерации разобран в [#4 Бэкап среды AGY, кроссплатформенность и скрипт init.sh](/ru/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/).
{% endnote %}

В `manifest.json` запрашиваются только два минимальных разрешения:

```json
{
  "manifest_version": 3,
  "name": "Antigravity Session Tab Grouper",
  "version": "1.0.0",
  "description": "Group tabs opened by Antigravity CLI sessions using the current conversation title.",
  "permissions": ["tabs", "tabGroups"]
}
```

`group.html` служит промежуточной страницей: один элемент статуса и подключение `group.js` (в MV3 встроенные скрипты запрещены):

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Grouping Tab...</title>
  </head>
  <body>
    <p id="status">Grouping tab...</p>
    <script src="group.js"></script>
  </body>
</html>
```

`group.js` выполняет четыре действия: детерминированно выбирает цвет по хэшу заголовка → ищет одноимённую группу в текущем окне → добавляет вкладку туда или создаёт новую группу → разрешает редирект строго на `^https?://` (защита от подстановки `javascript:` или `file://`):

```javascript
const COLORS = ["blue", "cyan", "green", "yellow", "orange", "pink", "purple", "red", "grey"];

function pickColor(name, explicit) {
  if (explicit && COLORS.includes(explicit)) return explicit;
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return COLORS[hash % COLORS.length];
}

async function run() {
  const statusEl = document.getElementById("status");
  const params = new URLSearchParams(window.location.search);
  const groupName = (params.get("group") || "Antigravity").trim().slice(0, 80);
  const targetUrl = (params.get("url") || "").trim();
  const color = pickColor(groupName, (params.get("color") || "").trim());

  const tab = await chrome.tabs.getCurrent();
  if (!tab || typeof tab.id !== "number") throw new Error("Cannot resolve current tab.");

  const existing = await chrome.tabGroups.query({ windowId: tab.windowId, title: groupName });
  if (existing.length > 0) {
    await chrome.tabs.group({ groupId: existing[0].id, tabIds: [tab.id] });
  } else {
    const groupId = await chrome.tabs.group({ tabIds: [tab.id] });
    await chrome.tabGroups.update(groupId, { title: groupName, color });
  }

  if (/^https?:\/\//i.test(targetUrl)) {
    statusEl.textContent = `Grouped into "${groupName}", redirecting...`;
    await chrome.tabs.update(tab.id, { url: targetUrl });
  } else {
    statusEl.textContent = `Grouped into "${groupName}".`;
  }
}

run().catch((err) => {
  const statusEl = document.getElementById("status");
  if (statusEl) statusEl.textContent = `Tab group error: ${err?.message || err}`;
});
```

### 3. Закрепляем поведение и крайние случаи глобальным Skill (`SKILL.md`)

Сам по себе агент не будет помнить про скрипт-обёртку, поэтому добавляем глобальный Skill `~/.gemini/config/skills/browser-tab-group/SKILL.md` и явно фиксируем в нём все практические ограничения:

```markdown
---
name: browser-tab-group
description: >-
  Use this skill whenever opening a new browser tab with the chrome-devtools
  MCP (new_page) or starting browser automation/debugging in Chrome. Ensures
  every tab opened by this Antigravity session is placed into a single Chrome
  tab group named after the current Antigravity conversation title.
---

# Browser Session Tab Grouping

1. **Always wrap `new_page` URLs through the local tab-grouper helper**:
   python3 ~/.gemini/config/skills/browser-tab-group/scripts/session-tab-url.py --url "<target-url>"
   - If the terminal sandbox blocks `GetConversation`, rerun **only** that helper command outside the sandbox.
   - Never fall back to the workspace directory name or pass `<target-url>` directly to `new_page`.

2. **One tab group per conversation**:
   - First tab creates and names the group; subsequent tabs join the same group automatically.
   - Reuse an existing tab in this session's group via `navigate_page` when a new tab is unnecessary.

3. **Wait for redirect before interacting**:
   - Verify via `list_pages` or `take_snapshot` that the tab has left `group.html` before clicking or filling.

4. **Edge cases**:
   - Do not combine `chrome-extension://` URLs with `isolatedContext`; isolated browser contexts cannot run the local extension.
```

Три реальных подводных камня, которые пришлось учесть в правилах:
- **Песочница блокирует локальный loopback**: при включённой песочнице терминала доступ к локальным портам запрещён, и запрос `GetConversation` из `session-tab-url.py` получает отказ. В тексте ошибки прямо указано: вывести из песочницы **только эту вспомогательную команду**, и **никогда не откатываться на имя каталога** — иначе три сессии одного репозитория снова свалят вкладки в одну группу.
- **Гонка редиректа**: `new_page` может вернуть управление, пока вкладка ещё на `group.html` и `chrome.tabs.update` не завершился. Немедленный `click` или `take_snapshot` промахнётся, поэтому пункт 3 требует дождаться перехода на целевой URL.
- **Несовместимость `isolatedContext` со страницами расширений**: в изолированном/инкогнито-контексте `chrome-extension://` не работает — когда нужна проверка без кук и сессий, передавайте целевой URL напрямую.

---

## Навигация по серии

- Предыдущая статья: [agyr для agy CLI: изоляция сессий и 5-цветные уведомления](/ru/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)
- Оглавление: [Google Antigravity (AGY): инженерная практика · Оглавление](/ru/2026/11/28/antigravity/antigravity-advanced-series-index/)
- Следующая статья: [Изоляция .agent/, AST-хуки и read-only MCP для PG и Redis](/ru/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)
