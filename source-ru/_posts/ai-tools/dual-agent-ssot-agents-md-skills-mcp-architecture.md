---
title: "SSOT для Claude Code и Antigravity: AGENTS.md, Skills и MCP"
date: 2026-12-08 14:00:00
updated: 2026-12-08 14:00:00
tags:
  - Claude Code
  - Antigravity
  - MCP и интеграция инструментов
  - Контекст и правила
categories:
  - Инструменты ИИ
description: "Как избежать рассинхрона конфигов Claude Code и Antigravity в одном репозитории: единый AGENTS.md, общие Skills, двупротокольные Hooks и CI."
cover: /img/ai-tools/dual-agent-ssot-cover.webp
---

В команде часть разработчиков сидит в **Claude Code**, часть — в **Google Antigravity (AGY)**, да и вы сами постоянно переключаетесь между ними. Уже через две недели конфиги репозитория начинают расходиться: `CLAUDE.md` спорит с `AGENTS.md`, Hooks продублированы, правки в Skills забывают перенести во вторую папку, а ключи MCP размазаны по разным JSON-файлам.

В прошлой статье [AGY vs Claude Code: выбор инструмента и совместная работа](/ru/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) мы разобрали, когда брать какой инструмент. Теперь соберём архитектуру **единого источника истины (SSOT)**: один файл правил, один набор Skills, одно ядро Hooks и один обезличенный шаблон MCP управляют обоими инструментами, а 30-строчный скрипт в CI блокирует дрейф конфигов.

<!-- more -->

---

## 1. Четыре точки рассинхрона и главный принцип

Если просто положить рядом конфиги обоих инструментов без разделения на слои, рассинхрон гарантированно вылезет в четырёх местах:

| Слой | Типичный рассинхрон | Стратегия SSOT |
| :--- | :--- | :--- |
| Правила | Новое правило в `CLAUDE.md` не видит AGY; правки в `.agents/rules/` не читает CC | Единственный источник — `AGENTS.md` в корне; `CLAUDE.md` содержит только тонкую ссылку `@AGENTS.md` |
| Навыки (Skills) | Формат `SKILL.md` почти идентичен, но две физические копии быстро расходятся | Хранить всё в `ai/skills/`, подключать в оба инструмента через symlink или CI-синхронизацию по хэшу |
| Хуки (Hooks) | Разные имена событий и формат отказа — каждое новое правило приходится дублировать | Логика проверок вынесена в `guard_core.py`, в конфигах — тонкие обёртки `--protocol claude/agy` |
| MCP | Токены в открытом виде в JSON, параллельные сессии поднимают лишние процессы Docker/Chrome | В Git только обезличенный шаблон, секреты в `~/.env.secrets` (`0600`), тяжёлые серверы за lazy-loading прокси |

Вся архитектура держится на одном правиле: **бизнес-логика пишется один раз, различия протоколов закрываются тонкими адаптерами** (Core Once, Thin Adapters Everywhere).

---

## 2. Топология SSOT: разделяем ядро и адаптеры

Сначала аккуратно разводим каталоги: всё, что реально поддерживают инженеры, лежит в общем слое, а папки инструментов хранят лишь тонкие точки входа:

{% mermaid %}
flowchart LR
    subgraph SSOT["Общее ядро (Git)"]
        R["AGENTS.md"]
        S["ai/skills/"]
        H["guard_core.py"]
        M["servers.template.json"]
    end

    subgraph CC["Адаптер Claude Code"]
        C1["CLAUDE.md (@AGENTS.md)"]
        C2[".claude/settings.json"]
        C3[".claude/skills -> ai/skills"]
        C4[".mcp.json"]
    end

    subgraph AGY["Адаптер Antigravity"]
        A1[".agents/skills -> ai/skills"]
        A2[".agents/hooks.json"]
        A3[".agents/plugins/*/mcp_config.json"]
    end

    R --> C1
    S --> C3
    S --> A1
    H --> C2
    H --> A2
    M --> C4
    M --> A3
{% endmermaid %}

В корне репозитория структура остаётся компактной и не мешает коду приложения:

```text
repo-root/
├── AGENTS.md                        # Единственный текст общих правил (10–16 КБ)
├── CLAUDE.md                        # Тонкая обёртка: @AGENTS.md + специфика CC
├── .mcp.json                        # Проектная декларация MCP для Claude Code
├── .claude/
│   ├── settings.json                # Белый список прав + Hooks (--protocol claude)
│   └── skills -> ../ai/skills       # Симлинк на общий каталог навыков
├── .agents/
│   ├── hooks.json                   # Hooks (--protocol agy)
│   ├── plugins/
│   │   └── repo-tools/
│   │       └── mcp_config.json      # Проектная декларация MCP для AGY (через плагин)
│   └── skills -> ../ai/skills       # Симлинк на общий каталог навыков
├── ai/
│   ├── skills/                      # Единые SKILL.md и скрипты валидации
│   └── mcp/
│       └── servers.template.json    # Обезличенный шаблон MCP (без секретов)
└── scripts/
    └── agent-hooks/
        ├── guard_core.py            # Единое ядро защиты (команды и секреты)
        └── check_ssot_drift.py      # CI-проверка дрейфа и бюджета контекста
```

---

## 3. Слой правил: `AGENTS.md` как основа и тонкий `CLAUDE.md`

У слоя правил две главные болезни: дублирование и разрастание.

Antigravity нативно ищет `AGENTS.md` вверх по дереву каталогов и ограничивает бюджет файла и общего объёма (см. [Rules: иерархия AGENTS.md и бюджет контекста](/ru/2026/11/28/antigravity/05-rules-agents-md-and-budget/)). Claude Code нативно читает `CLAUDE.md` и поддерживает импорт внешних Markdown-файлов через синтаксис `@path/to/file` (см. [Разбор документации: как Claude запоминает ваш проект](/ru/2026/03/22/ai-tools/official-docs/memory/)).

На этом пересечении строится общее ядро без копирования. Команды сборки, красные линии, правила коммитов и карту репозитория складываем в корневой `AGENTS.md` (держим в пределах **150 строк / 10 КБ**), а в `CLAUDE.md` оставляем обёртку на 5–10 строк:

```markdown
# Project Rules for Claude Code

@AGENTS.md

## Claude Code Specific
- Subagents executing parallel edits must not touch the same lockfile or config file.
- Use `/compact` with a summary of verified files before context usage exceeds 70%.
```

{% note info %}
Если в команде есть машины на Windows без режима разработчика, где неудобно работать с симлинками: связка `AGENTS.md` + `@AGENTS.md` — обычный текст, она работает на всех ОС. А вместо симлинков для `skills/` достаточно 15-строчного скрипта синхронизации и проверки в CI, что хэши файлов в `.claude/skills/` и `.agents/skills/` совпадают с `ai/skills/`.
{% endnote %}

---

## 4. Слой Skills: один `SKILL.md` для обоих инструментов

Оба инструмента используют **постепенное раскрытие (Progressive Disclosure)**: на старте подгружаются только короткие поля `name` и `description`, а полный текст `SKILL.md` и скрипты читаются лишь при совпадении задачи.

Чтобы пакет навыков надёжно срабатывал на обеих сторонах, достаточно соблюдать три правила совместимости:

| Аспект | Кросс-инструментальный подход | Чего избегать |
| :--- | :--- | :--- |
| Front Matter | Опираться только на общие поля `name` и `description` | Не делать обязательными флаги, которые понимает лишь один инструмент |
| Шаги инструкций | Формулировать через цель и CLI-команды (например, `npm run build`) | Не хардкодить внутренние имена инструментов — пусть агент сам подберёт вызов |
| Детерминированные проверки | Выносить подсчёты и проверки в соседние скрипты `scripts/*.py` или `*.mjs` | Не надеяться, что модель глазами точно пересчитает десятки файлов |

Подробности по обеим платформам разобраны в статьях [Skills: постепенная загрузка SKILL.md и runbook-пакеты](/ru/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) и [Разбор документации: Agent Skills](/ru/2026/03/21/ai-tools/official-docs/skills/).

---

## 5. Слой Hooks: единое ядро и переключатель `--protocol`

Hooks чаще всего дублируют зря. Если отделить **разбор и упаковку протокола** от **самой проверки**, взаимодействие обоих инструментов в рантайме становится прозрачным:

{% mermaid %}
sequenceDiagram
    participant CC as Claude Code
    participant AGY as Antigravity
    participant G as guard_core.py

    CC->>G: stdin JSON (--protocol claude)
    Note over G: Извлечь command + проверка regex/AST
    G-->>CC: exit 2 + причина блокировки в stderr

    AGY->>G: stdin protojson (--protocol agy)
    Note over G: Та же логика проверок
    G-->>AGY: exit 0 + stdout {"decision":"allow|deny"}
{% endmermaid %}

Ниже — готовый каркас двупротокольного скрипта (`scripts/agent-hooks/guard_core.py`):

```python
#!/usr/bin/env python3
"""Dual-protocol command guard for Claude Code and Antigravity."""
import argparse
import json
import re
import sys

BLOCKED_PATTERNS = [
    (re.compile(r"\bgit\s+push\s+.*--force\b"), "Force push is blocked by repo guard."),
    (re.compile(r"\brm\s+-rf\s+/(?:\s|$)"), "Root recursive deletion is strictly forbidden."),
    (re.compile(r"\b(?:cat|less|head|tail)\s+.*\.env\.secrets\b"), "Reading secret vault directly is blocked."),
]


def extract_command(payload: dict, protocol: str) -> str:
    """Normalize tool command field across Claude Code and AGY payloads."""
    if protocol == "claude":
        tool_input = payload.get("tool_input") or {}
        return str(tool_input.get("command") or "")
    # AGY PreToolUse protojson carries command under toolCall.args.CommandLine
    tool_call = payload.get("toolCall") or {}
    args_obj = tool_call.get("args") or {}
    return str(args_obj.get("CommandLine") or args_obj.get("command") or "")


def evaluate_command(cmd: str) -> str | None:
    """Return block reason if command violates policy, otherwise None."""
    for pattern, reason in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            return reason
    return None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--protocol", choices=["claude", "agy"], required=True)
    args = parser.parse_args()

    raw = sys.stdin.read().strip()
    if not raw:
        if args.protocol == "agy":
            print(json.dumps({"decision": "allow"}))
        return 0
    payload = json.loads(raw)
    cmd = extract_command(payload, args.protocol)
    reason = evaluate_command(cmd)
    if not reason:
        if args.protocol == "agy":
            print(json.dumps({"decision": "allow"}))
        return 0

    if args.protocol == "claude":
        # Claude Code: exit 2 blocks execution and feeds stderr back to the model
        print(f"[repo-guard] {reason}", file=sys.stderr)
        return 2

    # Antigravity: structured JSON deny response on stdout
    print(json.dumps({"decision": "deny", "reason": f"[repo-guard] {reason}"}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

В конфигах инструментов остаётся по одной строчке вызова (обратите внимание на рабочий каталог):
- `.claude/settings.json`: `python3 -B "$CLAUDE_PROJECT_DIR/scripts/agent-hooks/guard_core.py" --protocol claude`
- `.agents/hooks.json`: `python3 -B ../scripts/agent-hooks/guard_core.py --protocol agy` (при запуске проектных Hooks в AGY текущая директория — `.agents/`)

Теперь любое новое ограничение правится в одном файле и сразу работает везде. Более продвинутые сценарии с AST/heredoc-защитой и быстрым `Stop`-контролем (`<1s`) смотрите в статьях [Проектная изоляция `.agent/` и двупротокольные Hooks](/ru/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) и [Быстрый Stop-контроль качества и трёхплагинная архитектура](/ru/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/).

---

## 6. Изоляция MCP и 30-строчный CI-контроль дрейфа

В слое MCP держите три жёстких границы: в репозитории лежит только обезличенный шаблон (`ai/mcp/servers.template.json`) с плейсхолдерами переменных; реальные секреты живут локально в `~/.env.secrets` (`chmod 600`) и подставляются обёрткой в нужный процесс; перед тяжёлыми сервисами вроде Chrome DevTools и Jira стоит lazy-loading stdio-прокси, чтобы старт сессии не поднимал контейнеры и окна браузера впустую.

Учитывайте разницу путей для проектного MCP: Claude Code читает `.mcp.json` в корне, а Antigravity — `.agents/plugins/<plugin>/mcp_config.json` (глобальный конфиг лежит в `~/.gemini/config/mcp_config.json`, см. [Руководство по MCP и MCP Apps](/ru/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)).

Когда структура готова, подключите `scripts/agent-hooks/check_ssot_drift.py` в PR-проверки или pre-commit — скрипт жёстко пресечёт раздувание правил и утечку токенов:

```python
#!/usr/bin/env python3
"""Verify SSOT invariants across Claude Code and Antigravity configs."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
errors: list[str] = []

agents_md = ROOT / "AGENTS.md"
claude_md = ROOT / "CLAUDE.md"

# 1. AGENTS.md must exist and stay within safe cross-tool context budget (16 KB)
if not agents_md.is_file():
    errors.append("Missing root AGENTS.md")
elif agents_md.stat().st_size > 16 * 1024:
    errors.append(f"AGENTS.md exceeds 16KB budget ({agents_md.stat().st_size} bytes)")

# 2. CLAUDE.md must stay a thin wrapper referencing @AGENTS.md
if claude_md.is_file():
    cc_text = claude_md.read_text(encoding="utf-8")
    if "@AGENTS.md" not in cc_text:
        errors.append("CLAUDE.md does not include @AGENTS.md reference")
    if len(cc_text.encode("utf-8")) > 4 * 1024:
        errors.append("CLAUDE.md is too large; move shared rules into AGENTS.md")

# 3. Ensure no hardcoded secret tokens leaked into committed MCP/settings files
SECRET_RE = re.compile(r"(?:sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,})")
scan_targets = [
    ROOT / ".mcp.json",
    ROOT / ".claude/settings.json",
    ROOT / ".agents/hooks.json",
    *ROOT.glob(".agents/plugins/*/mcp_config.json"),
]
for p in scan_targets:
    if p.is_file() and SECRET_RE.search(p.read_text(encoding="utf-8")):
        errors.append(f"Potential hardcoded secret detected in {p.relative_to(ROOT)}")

if errors:
    print("SSOT drift check FAILED:\n - " + "\n - ".join(errors), file=sys.stderr)
    sys.exit(1)
print("SSOT drift check PASSED.")
```

---

## 7. Границы применимости: когда эта архитектура **не нужна**

Любая абстракция требует поддержки. В трёх случаях проще оставить нативный конфиг одного инструмента:

1. Личный пет-проект или репозиторий под один инструмент: прослойка `ai/` и адаптеры протоколов здесь лишние — хватит одного `AGENTS.md` или `CLAUDE.md`.
2. Жёсткая привязка к уникальным фичам одной платформы (например, `ui://` MCP Apps в AGY или специфические плагины Claude Code): не нужно кастрировать возможности ради «единого знаменателя» — держите специфику в родной папке инструмента.
3. Ранний репозиторий без CI и ревью изменений в правилах: без `check_ssot_drift.py` лишние директории только замедлят онбординг.

---

## Итог: план миграции за 15 минут

Если команда действительно работает в обоих инструментах, переезжайте по пяти шагам:

1. Соберите общие инженерные правила в корневой `AGENTS.md` (до 10–16 КБ), а `CLAUDE.md` сократите до ссылки `@AGENTS.md`;
2. Перенесите общие рабочие процессы в `ai/skills/` и подключите их к обоим инструментам через симлинк или скрипт синхронизации;
3. Вынесите защиту от опасных команд и быстрые проверки в `scripts/agent-hooks/guard_core.py`, оставив в конфигах вызовы с `--protocol`;
4. Оставьте в Git только обезличенные MCP-шаблоны, локальные секреты сложите в `~/.env.secrets` (`0600`), а тяжёлые серверы спрячьте за lazy-loading прокси;
5. Поставьте `check_ssot_drift.py` в проверки PR, чтобы блокировать раздутые правила и утечки токенов до слияния.

Материалы по теме:
- Выбор и совместная работа: [Google Antigravity (AGY) vs Claude Code: выбор и совместная работа](/ru/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- Справочники по ошибкам: [FAQ по частым сбоям Claude Code](/ru/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/) | [Практический FAQ по Google Antigravity (AGY)](/ru/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- Синхронизация между машинами: [Бэкап среды AGY, кроссплатформенность и инициализация новой машины](/ru/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
