---
title: "Google Antigravity (AGY) на практике · Оглавление серии"
date: 2026-11-28 16:00:00
updated: 2026-11-28 20:05:00
tags:
  - Antigravity
  - Gemini
  - Рабочие процессы и старт
categories:
  - Практика Antigravity
series: antigravity
series_index: 0
sticky: 30
description: "Полное оглавление 15 практических статей по Google Antigravity (AGY): agy CLI, бюджет контекста, Rules/Skills/Hooks/MCP, мультиагенты и SDK."
cover: /img/antigravity/series-cover.webp
---

Это самостоятельная серия практических заметок о **Google Antigravity (AGY)**, полностью отдельная от предыдущего цикла про Claude Code.

В повседневной работе я в основном использую `agy` CLI в связке с Antigravity 2.0 Desktop, IDE и Python SDK. Серия построена в **одноуровневой структуре из 15 статей**, выровненных по пяти ключевым разделам официальной документации `antigravity.google/docs/`. Каждая статья подкреплена реальным выводом команд, рабочими конфигами, разбором ошибок, схемами и скриншотами, чтобы ей было удобно пользоваться как справочником.

<!-- more -->

---

## Маршрут серии

Все 15 статей разбиты на 5 этапов: от быстрого старта, CLI, управления контекстом и слеш-команд — к пяти слоям расширений, затем к мультиагентной автоматизации и интеграции с редакторами/браузером, и наконец к песочнице, корпоративной безопасности и Python SDK:

{% mermaid %}
flowchart LR
    subgraph CORE["Базовая основа"]
        G1["#1–#2 Архитектура и agy CLI"]
        G2["#3–#4 Модели и слеш-команды"]
    end

    subgraph EXT["Кастомизация и расширения"]
        G3["#5–#6 Rules и Skills"]
        G4["#7–#8 Hooks и MCP Apps"]
        G5["#9 Plugins для команд"]
    end

    subgraph SCALE["Оркестрация и клиенты"]
        G6["#10–#11 Мультиагенты и Sidecars"]
        G7["#12–#13 Desktop, IDE и браузер"]
    end

    subgraph GOV["Безопасность и SDK"]
        G8["#14 Права, песочница и MDM"]
        G9["#15 Python SDK и миграция"]
    end

    G1 --> G2 --> G3 --> G4 --> G5 --> G6 --> G8 --> G9
    G1 --> G7 --> G8
{% endmermaid %}

---

## Оглавление статей

### 1. Старт и базовые механизмы

| # | Статья | Модули документации и содержание | Статус |
| :-: | :--- | :--- | :-: |
| 01 | [Знакомство с Google Antigravity (AGY): четыре входа, структура и архитектура](/ru/2026/11/28/antigravity/01-antigravity-overview-and-architecture/) | `overview` / `getting-started`: выбор из 4 продуктов, `/plan`, каталоги, песочница и сравнение с Claude Code | ✅ Опубликовано |
| 02 | [`agy` CLI: повседневный рабочий процесс и главные команды](/ru/2026/11/28/antigravity/02-agy-cli-daily-workflow/) | `cli/reference` / `cli/best-practices`: авторизация и `settings.json`, `@`/`!`, режимы, `-p` и JSON Schema | ✅ Опубликовано |
| 03 | [Выбор моделей, Thinking Levels и управление бюджетом токенов](/ru/2026/11/28/antigravity/03-models-thinking-and-context-budget/) | `models` / `learn/context-and-tokens`: `agy models`, глубина размышлений, Orchestrator, `/context`, `/compact` и ленивый MCP | ✅ Опубликовано |
| 04 | [Ключевые слеш-команды: `/plan`, `/learn`, `/goal`, `/grill-me` и `/boost`](/ru/2026/11/28/antigravity/04-core-workflow-slash-commands/) | `commands/*` / `commands/learn`: границы применения команд, автогенерация правил через `/learn`, длинные задачи и глубокое ревью | ✅ Опубликовано |

### 2. Кастомизация и экосистема расширений

| # | Статья | Модули документации и содержание | Статус |
| :-: | :--- | :--- | :-: |
| 05 | [Rules: иерархия `AGENTS.md` / `GEMINI.md` и бюджет контекста](/ru/2026/11/28/antigravity/05-rules-agents-md-and-budget/) | `rules`: поиск вверх до корня Git, `.agents/rules/`, лимит 24 КБ на файл, бюджет 20 000 токенов и деградация | ✅ Опубликовано |
| 06 | [Skills: прогрессивная загрузка `SKILL.md` и собственные пакеты сценариев](/ru/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) | `skills`: принцип progressive disclosure, структура `SKILL.md` + `scripts/` + `references/`, сборка навыка с нуля | ✅ Опубликовано |
| 07 | [Hooks: перехват жизненного цикла и перезапись параметров через `hooks.json`](/ru/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/) | `hooks`: события жизненного цикла, блокировка и `overwrite` в `PreToolUse`, хук `Stop` и защита `continuationActive` | ✅ Опубликовано |
| 08 | [MCP и MCP Apps: внешние инструменты и встроенный интерфейс `ui://`](/ru/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) | `mcp` + MCP Apps: Stdio / Streamable HTTP, `mcp_config.json`, ленивая загрузка инструментов и панели `ui://` | ✅ Опубликовано |
| 09 | [Plugins и командный обмен: `plugin.json`, Marketplace и наследование конфигов](/ru/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/) | `plugins` + `json_configs`: манифест `plugin.json`, `agy plugin install`, наследование `skills.json`/`plugins.json` и импорт | ✅ Опубликовано |

### 3. Мультиагенты и фоновая автоматизация

| # | Статья | Модули документации и содержание | Статус |
| :-: | :--- | :--- | :-: |
| 10 | [Мультиагентная оркестрация: Subagents, `/swarm` и Python Workflows](/ru/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/) | `subagents` / `/swarm` / `run_workflow`: выбор режима оркестрации, изоляция `inherit`/`branch`/`share`, fan-out на Python | ✅ Опубликовано |
| 11 | [Sidecars и задачи по расписанию: `/schedule`, `/automation` и `sidecar.json`](/ru/2026/11/28/antigravity/11-sidecars-schedule-and-automations/) | `sidecars` / `/schedule` / `/automation`: Cron и разовые таймеры, постоянные фоновые сервисы и минимальные права | ✅ Опубликовано |

### 4. Клиенты и интеграция с браузером

| # | Статья | Модули документации и содержание | Статус |
| :-: | :--- | :--- | :-: |
| 12 | [Antigravity 2.0 Desktop и удалённое управление Remote Control](/ru/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) | Antigravity App + Remote Control: панели интерфейса, параллельные сессии, удалённое управление с телефона и браузера | ✅ Опубликовано |
| 13 | [Antigravity IDE, плагины редакторов и автоматизация браузера](/ru/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) | `ide/*` / `ide/extensions` / `ide/browser`: режимы Tab/Inline/Agent, плагины VS Code/JetBrains/Zed/Xcode, `/browser` и DevTools MCP | ✅ Опубликовано |

### 5. Безопасность и программная интеграция

| # | Статья | Модули документации и содержание | Статус |
| :-: | :--- | :--- | :-: |
| 14 | [Движок прав, песочница ОС и корпоративное управление](/ru/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/) | `permissions` / `sandbox` + Enterprise: приоритет `Deny > Ask > Allow`, песочница Linux/macOS/Windows, Gemini Enterprise и `admin_settings.json` | ✅ Опубликовано |
| 15 | [Python SDK Antigravity и полная миграция с Claude Code](/ru/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) | Antigravity SDK + миграция: асинхронное чтение `thoughts`/`tool_calls` в `google-antigravity`, чек-лист переноса с Claude Code | ✅ Опубликовано |

---

## Как читать серию с максимальной пользой

- **Только установили `agy`**: начните с `#1` → `#2` → `#3` → `#4`, чтобы сразу освоить терминал, экономию токенов и базовые команды.
- **Внедряете в командный репозиторий**: сфокусируйтесь на `#5` (Rules), `#6` (Skills), `#7` (Hooks), `#9` (Plugins) и `#14` (права и песочница).
- **Автоматизируете фронтенд и фулстек**: читайте `#8` (MCP Apps), `#10` (мультиагенты) и `#13` (автоматизация браузера).
- **Переходите с Claude Code**: загляните в таблицу соответствий в `#1`, а затем в `#5`, `#7`, `#9` и чек-лист миграции в `#15`.

---

## Смежная рубрика · Инженерная практика

Если базовые концепции уже знакомы и нужны готовые скрипты и разборы продакшн-кейсов — изоляция мультирепозиторных сессий, SSH, ленивая загрузка тяжёлых MCP, группировка вкладок Chrome и перенос настроек между машинами — переходите в смежную серию и справочники:

- 👉 [Google Antigravity (AGY): инженерная практика · Оглавление (6 статей)](/ru/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 👉 [Google Antigravity (AGY) FAQ: установка, /fork, браузерные расширения и многосессионность](/ru/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 👉 [Google Antigravity (AGY) vs Claude Code: выбор инструмента и совместная работа](/ru/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)

👉 Первая статья: [Знакомство с Google Antigravity (AGY): четыре входа, структура и архитектура](/ru/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)

---

*История обновлений: 2026-11-28 открыто оглавление и выпущены #1–#2; серия расширена до 15 статей в соответствии с официальным руководством Antigravity и полностью завершена (#1–#15 опубликованы).*
