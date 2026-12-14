---
title: "Разбор документации Claude Code: система настроек"
date: 2026-03-17 23:00:00
updated: 2026-04-09 01:15:00
tags:
  - Claude Code
  - Skills и Plugins
categories: [Инструменты ИИ]
series: claude-code
series_index: 13
description: "Пятиуровневая система настроек Claude Code: области видимости, settings.json, правила прав, песочница Sandbox, Managed-политики и плагины."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/en/settings
---

> 💬 hippo: Эта статья входит в серию разборов официальной документации Claude Code.

---

## 1. Как устроена система настроек

Настройки Claude Code построены на иерархии уровней (областей видимости), которая управляет всем — от темы интерфейса до правил песочницы. Сверху вниз приоритет выглядит так: корпоративные настройки (Managed), аргументы CLI, локальные настройки, настройки проекта, пользовательские настройки. Более узкий уровень всегда перекрывает более широкий — поэтому корпоративные политики безопасности нельзя обойти локально, но команды и отдельные разработчики могут свободно кастомизировать рабочую среду.

В системе задействованы два разных файла: `settings.json` отвечает за поведение среды выполнения (права, песочница, Hooks и т. д.), а `~/.claude.json` хранит глобальные личные предпочтения (режим редактора, автоподключение к IDE и прочее). Понимание этой границы — первый шаг к порядку в конфигах Claude Code.

<!-- more -->

---

## 2. Разбор официального руководства

### 2.1 Области видимости и расположение файлов

Claude Code выделяет четыре области видимости, определяющие зону действия и способ распространения конфига:

| Область | Расположение | На что влияет | Общий для команды? |
|---|---|---|---|
| **Managed** | Серверная политика, MDM/реестр или системный `managed-settings.json` | Все пользователи машины | Да (разворачивается ИТ) |
| **User** | Каталог `~/.claude/` | Только вы, во всех проектах | Нет |
| **Project** | Каталог `.claude/` в репозитории | Все участники репозитория | Да (коммитится в Git) |
| **Local** | `.claude/settings.local.json` | Только вы, только в этом репозитории | Нет (автоматически в `.gitignore`) |

**Приоритет от высшего к низшему:** Managed > флаги CLI > Local > Project > User. Настройки Managed нельзя переопределить ничем.

> 💡 Совет: файл `.claude/settings.local.json` автоматически добавляется в `.gitignore` при создании — идеальное место для личных экспериментов.

**Типичное назначение уровней:**

- **Managed**: корпоративная безопасность, комплаенс, централизованные политики ИТ
- **User**: личные предпочтения (тема, редактор) и инструменты для всех проектов
- **Project**: общие правила команды (права доступа, Hooks, MCP-серверы) и единые стандарты
- **Local**: локальные переопределения под конкретный репозиторий, тестовые настройки и специфика машины

**Где хранятся настройки разных подсистем:**

| Подсистема | User | Project | Local |
|---|---|---|---|
| **Settings** | `~/.claude/settings.json` | `.claude/settings.json` | `.claude/settings.local.json` |
| **Subagents** | `~/.claude/agents/` | `.claude/agents/` | Нет |
| **MCP-серверы** | `~/.claude.json` | `.mcp.json` | `~/.claude.json` (по проектам) |
| **Plugins** | `~/.claude/settings.json` | `.claude/settings.json` | `.claude/settings.local.json` |
| **CLAUDE.md** | `~/.claude/CLAUDE.md` | `CLAUDE.md` или `.claude/CLAUDE.md` | `CLAUDE.local.md` |

Помните, что `settings.json` и `~/.claude.json` — разные файлы. В `~/.claude.json` лежат именно глобальные предпочтения интерфейса и среды:

| Ключ в `~/.claude.json` | Назначение |
|---|---|
| `autoConnectIde` | Автоматически подключаться к обнаруженной IDE |
| `autoInstallIdeExtension` | Автоматически устанавливать расширение IDE |
| `editorMode` | Предпочитаемый режим редактора |
| `showTurnDuration` | Показывать длительность каждого хода диалога |
| `terminalProgressBarEnabled` | Индикатор прогресса в терминале |
| `teammateMode` | Режим отображения участников Agent Team: `auto` (сплит tmux/iTerm2 или in-process), `in-process`, `tmux` |

### 2.2 Ключевые параметры `settings.json`

Пример проектного `settings.json`:

```json
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "permissions": {
    "allow": ["Bash(npm run lint)", "Bash(npm run test *)"],
    "deny": ["Bash(curl *)", "Read(./.env)", "Read(./.env.*)", "Read(./secrets/**)"]
  },
  "env": {
    "CLAUDE_CODE_ENABLE_TELEMETRY": "1"
  },
  "companyAnnouncements": ["Welcome to Acme Corp!"]
}
```

Особого внимания заслуживает поле `$schema`: стоит добавить его, и VS Code, Cursor и другие редакторы начнут подсказывать допустимые ключи, типы и примеры, резко снижая число опечаток.

**Основные поля `settings.json`:**

| Ключ | Описание | Пример |
|---|---|---|
| `permissions` | Контроль прав (`allow` / `ask` / `deny`) | см. раздел 2.3 |
| `env` | Переменные окружения, передаваемые в каждую сессию | `{"FOO": "bar"}` |
| `sandbox` | Настройки песочницы для изоляции Bash-команд | см. раздел 2.3 |
| `attribution` | Подпись автора в Git-коммитах и PR | `{"commit": "", "pr": ""}` |
| `hooks` | Пользовательские команды до/после вызова инструментов | см. документацию Hooks |
| `model` | Переопределение модели по умолчанию | `"claude-sonnet-4-6"` |
| `availableModels` | Ограничение списка моделей, доступных пользователю | `["sonnet", "haiku"]` |
| `modelOverrides` | Сопоставление ID моделей с провайдерскими ID | `{"sonnet": "bedrock-id"}` |
| `effortLevel` | Постоянный уровень усилий модели | `"low"` / `"medium"` / `"high"` |
| `language` | Предпочитаемый язык ответов | `"russian"` |
| `cleanupPeriodDays` | Срок хранения сессий (по умолчанию 30 дн., минимум 1, `0` вызовет ошибку валидации) | `30` |
| `autoUpdatesChannel` | Канал обновлений | `"stable"` или `"latest"` |
| `disableAllHooks` | Отключить все Hooks | `false` |
| `companyAnnouncements` | Корпоративные объявления при запуске | `["Welcome!"]` |
| `enabledPlugins` | Включение/отключение плагинов | см. раздел 2.4 |
| `worktree.symlinkDirectories` | Каталоги, пробрасываемые симлинками в worktree | `["node_modules"]` |
| `worktree.sparsePaths` | Каталоги для `sparse-checkout` | `["src/core"]` |
| `autoMode` | Пользовательские правила классификатора auto-режима | — |
| `fileSuggestion` | Своя команда автодополнения путей по `@` | — |
| `statusLine` | Настройка пользовательской строки состояния | — |
| `agent` | Запуск основного потока от имени указанного субагента | `"code-reviewer"` |
| `apiKeyHelper` | Скрипт аутентификации, вывод которого используется как API Key | `/bin/generate_temp_api_key.sh` |
| `autoMemoryDirectory` | Свой каталог автопамяти (только policy/local/user) | `"~/my-memory-dir"` |
| `alwaysThinkingEnabled` | Включить расширенное мышление по умолчанию | `true` |
| `channelsEnabled` | (Managed) Разрешить channels для Team/Enterprise | `true` |
| `defaultShell` | Оболочка по умолчанию: `"bash"` или `"powershell"` | `"powershell"` |
| `disableAutoMode` | Значение `"disable"` запрещает auto-режим | `"disable"` |
| `disableDeepLinkRegistration` | Запрещает регистрацию обработчика `claude-cli://` | `"disable"` |
| `disableSkillShellExecution` | Запрещает выполнение shell-команд внутри Skills | `true` |
| `enableAllProjectMcpServers` | Автоматически одобрять все проектные MCP-серверы | `true` |
| `fastModePerSessionOptIn` | Не сохранять fast-режим между сессиями | `true` |
| `feedbackSurveyRate` | Вероятность показа опроса качества (0–1) | `0.05` |
| `forceLoginMethod` | Ограничить способ входа (`claudeai` или `console`) | `"claudeai"` |
| `forceRemoteSettingsRefresh` | (Managed) Принудительно обновлять удалённые настройки при старте | `true` |
| `includeGitInstructions` | Включать инструкции по Git в системный промпт | `false` |
| `outputStyle` | Стиль ответов | `"Explanatory"` |
| `plansDirectory` | Каталог сохранения файлов планов | `"./plans"` |
| `showThinkingSummaries` | Показывать сводку размышлений | `true` |
| `voiceEnabled` | Включить голосовой ввод | `true` |

### 2.3 Правила прав доступа и песочница Sandbox

Права доступа — центральная часть `settings.json`. Правила имеют вид `Tool` или `Tool(specifier)` и проверяются в порядке **deny > ask > allow**: побеждает первое совпадение.

```json
{
  "permissions": {
    "allow": ["Bash(git status *)", "Bash(git diff *)", "Bash(git log *)"],
    "ask": ["Bash(git push *)", "Bash(rm *)"],
    "deny": ["WebFetch", "Bash(curl *)", "Read(./.env)", "Read(./secrets/**)"],
    "additionalDirectories": ["../docs/"],
    "defaultMode": "acceptEdits"
  }
}
```

| Правило | Действие |
|---|---|
| `Bash` | Любая команда Bash |
| `Bash(npm run *)` | Любая команда, начинающаяся с `npm run` |
| `Read(./.env)` | Чтение файла `.env` |
| `WebFetch(domain:example.com)` | Запросы к домену `example.com` |

> ⚠️ Правила `Bash(...)` используют префиксное сопоставление, а не регулярные выражения. Для путей (`Read` / `Write`) поддерживаются glob-шаблоны.

**Дополнительные ключи для прав:**

| Ключ | Описание | Пример |
|---|---|---|
| `disableBypassPermissionsMode` | Значение `"disable"` блокирует `--dangerously-skip-permissions` (полезно в Managed) | `"disable"` |
| `skipDangerousModePermissionPrompt` | Пропускать подтверждение при входе в bypass-режим (игнорируется на уровне проекта) | `true` |

Песочница **Sandbox** изолирует выполнение Bash-команд от файловой системы и сети, добавляя второй контур защиты:

```json
{
  "sandbox": {
    "enabled": true,
    "autoAllowBashIfSandboxed": true,
    "excludedCommands": ["docker"],
    "filesystem": {
      "allowWrite": ["/tmp/build", "~/.kube"],
      "denyRead": ["~/.aws/credentials"]
    },
    "network": {
      "allowedDomains": ["github.com", "*.npmjs.org"],
      "allowUnixSockets": ["/var/run/docker.sock"],
      "allowLocalBinding": true
    }
  }
}
```

| Ключ | Описание | По умолчанию |
|---|---|---|
| `enabled` | Включить песочницу Bash | `false` |
| `autoAllowBashIfSandboxed` | Автоматически разрешать Bash-команды внутри песочницы | `true` |
| `excludedCommands` | Команды, запускаемые вне песочницы | `[]` |
| `filesystem.allowWrite` | Дополнительные пути с правом записи | `[]` |
| `filesystem.denyRead` | Пути, запрещённые для чтения | `[]` |
| `filesystem.denyWrite` | Пути, запрещённые для записи (например, `["/etc"]`) | `[]` |
| `filesystem.allowRead` | Исключения для чтения внутри зоны `denyRead` (например, `["."]`) | `[]` |
| `filesystem.allowManagedReadPathsOnly` | (Managed) Разрешать только `allowRead` из Managed | `false` |
| `network.allowedDomains` | Разрешённые исходящие домены (поддерживаются маски) | `[]` |
| `network.allowLocalBinding` | Разрешить биндинг портов на `localhost` (только macOS) | `false` |
| `network.allowAllUnixSockets` | Разрешить все Unix-сокеты | `false` |
| `network.httpProxyPort` | Пользовательский порт HTTP-прокси (например, `8080`) | не задано |
| `network.socksProxyPort` | Пользовательский порт SOCKS5-прокси (например, `8081`) | не задано |
| `network.allowManagedDomainsOnly` | (Managed) Использовать только `allowedDomains` из Managed | `false` |
| `failIfUnavailable` | Завершаться ошибкой, если песочница недоступна (не откатываться к обычному запуску) | `false` |
| `allowUnsandboxedCommands` | Разрешать откат команд вне песочницы (`false` полностью закрывает обход) | `true` |
| `enableWeakerNestedSandbox` | Ослабленная песочница внутри непривилегированного Docker (⚠️ снижает защиту, включать явно) | `false` |
| `enableWeakerNetworkIsolation` | (macOS) Доступ к системным TLS-сервисам (⚠️ снижает защиту, включать явно) | `false` |

Поддерживаются три префикса путей: `/` — абсолютный путь, `~/` — домашняя директория, `./` или без префикса — корень проекта. Ограничения файловой системы песочницы и правила `permissions` действуют совместно.

### 2.4 Корпоративные настройки Managed и система плагинов

**Три способа доставки Managed-настроек:**

| Способ | Описание |
|---|---|
| Серверное управление | Через админ-консоль Claude.ai — доставляется напрямую с серверов Anthropic |
| MDM / политики ОС | macOS plist (Jamf/Kandji), реестр Windows (`HKLM\SOFTWARE\Policies\ClaudeCode`, на уровне пользователя `HKCU\SOFTWARE\Policies\ClaudeCode`) |
| Файловый | Системный `managed-settings.json` с поддержкой сборки фрагментов из `managed-settings.d/` |

При сборке фрагментов `managed-settings.json` служит базой, а все `*.json` из `managed-settings.d/` накладываются в алфавитном порядке: скаляры перезаписываются, массивы объединяются с дедупликацией, объекты сливаются рекурсивно. Скрытые файлы (начинающиеся с `.`) игнорируются. Для управления порядком используйте числовые префиксы вроде `10-telemetry.json` и `20-security.json`. Рядом поддерживается `managed-mcp.json` для управляемых MCP-серверов.

**Система плагинов** управляется через `enabledPlugins`, а дополнительные маркетплейсы регистрируются в `extraKnownMarketplaces`:

```json
{
  "enabledPlugins": {
    "formatter@acme-tools": true,
    "deployer@acme-tools": true,
    "analyzer@security-plugins": false
  },
  "extraKnownMarketplaces": {
    "acme-tools": {
      "source": "github",
      "repo": "acme-corp/claude-plugins"
    },
    "security-plugins": {
      "source": "git",
      "url": "https://git.example.com/security/plugins.git"
    }
  }
}
```

> ⚠️ Важно: формат `extraKnownMarketplaces` изменился с массива на объект. Ключ — имя маркетплейса, значение содержит `source`. Поддерживаются типы `github` (`repo`), `git` (`url`), `directory` (локальная разработка), `hostPattern` (регулярное выражение) и `settings` (встроенное объявление).

В Managed-настройках можно дополнительно зафиксировать разрешённые маркетплейсы через `strictKnownMarketplaces` (7 типов `source`: `github`, `git`, `url`, `npm`, `file`, `directory`, `hostPattern`), а границы безопасности Hooks задать с помощью `allowManagedHooksOnly`, `allowedHttpHookUrls` и `httpHookAllowedEnvVars`.

### 2.5 Автодополнение файлов и субагенты

**File Suggestion** позволяет подключить собственный механизм автодополнения файлов по `@`, что полезно в крупных монорепозиториях с предсобранным индексом:

```json
{
  "fileSuggestion": {
    "type": "command",
    "command": "~/.claude/file-suggestion.sh"
  }
}
```

Скрипт получает JSON с полем `query` через `stdin` и возвращает в `stdout` список путей по одному на строку (максимум 15 строк).

**Конфигурации субагентов** хранятся в виде Markdown-файлов в двух каталогах:

- Пользовательский уровень: `~/.claude/agents/` — доступны во всех проектах
- Проектный уровень: `.claude/agents/` — привязаны к проекту и делятся с командой

Внутри файла субагента через YAML frontmatter задаются системный промпт и разрешения инструментов (подробности — в статье про субагентов).

### 2.6 Интерактивные команды и настройка авторства (Attribution)

Для повседневной работы с конфигами официально рекомендуются два способа:

- **Интерактивные команды в сессии**: `/config` для просмотра и правки настроек, `/permissions` для управления правилами доступа и `/status` для проверки активных источников и конфликтов;
- **Прямое редактирование `settings.json`**: вместе с автодополнением через `$schema`, либо разовое переопределение через `claude --settings ./custom.json`.

> 💡 **Изменение в новых версиях**: в ранних релизах существовали подкоманды `claude config list/set/add`, но в актуальном Claude Code CLI от них постепенно отказались. Если вы ещё на старой версии CLI, вот памятка по ним:
>
> ```bash
> # Справка по старому CLI (в новых версиях используйте /config, /status или settings.json)
> claude config list
> claude config set permissions.allow '["Bash(git *)"]'
> claude config set -g theme dark
> claude config add permissions.allow "Bash(npm *)"
> ```

Параметр **Attribution** управляет подписью Claude в коммитах и PR. Для коммитов используется формат git trailer (например, `Co-Authored-By`), для PR — обычный текст:

```json
{
  "attribution": {
    "commit": "Generated with AI\n\nCo-Authored-By: AI <noreply@anthropic.com>",
    "pr": ""
  }
}
```

| Ключ | Описание |
|---|---|
| `commit` | Подпись в Git-коммите (поддерживает git trailer); пустая строка скрывает подпись |
| `pr` | Подпись в описании PR (обычный текст); пустая строка скрывает подпись |

> 💡 Параметр `includeCoAuthoredBy` устарел — используйте `attribution`.

---

## 3. Практический опыт hippo

> 💬 hippo: Ошибки, через которые я прошёл при настройке:

### 3.1 Путаница со слоями конфигов

Сначала я сваливал все настройки в `~/.claude/settings.json`. В итоге при смене ноутбука конфиги терялись, а у коллег правила прав отличались от моих. Потом выстроил понятное разделение:

- **Проект** `.claude/settings.json`: командные правила прав и Hooks под Git
- **Пользователь** `~/.claude/settings.json`: личные параметры вроде `cleanupPeriodDays` и `autoUpdatesChannel`
- **Для рискованных команд — `ask` вместо `deny`**: например, на `git push` я ставлю подтверждение, а не глухой запрет — иногда запушить действительно нужно

### 3.2 Практическая польза от `$schema`

Одна строка `"$schema": "https://json.schemastore.org/claude-code-settings.json"` даёт автодополнение всех полей в редакторе. Выглядит мелочью, но в Claude Code больше 50 ключей настроек, и с `$schema` число опечаток в конфигах упало практически до нуля.

### 3.3 Три практических совета

1. **Проектные права держите в репозитории**: вся команда должна работать по единым правилам, чтобы не ловить расхождения между локальной машиной и CI
2. **Комбинируйте `/config` и `$schema`**: правки в `settings.json` легко сразу проверить внутри сессии без устаревших подкоманд `claude config`
3. **При любых странностях запускайте `/status`**: команда сразу показывает все активные файлы настроек и конфликтующие правила

---

## 4. Частые вопросы

**В: Чем `settings.json` отличается от `settings.local.json`?**

О: `settings.json` коммитится в Git и действует для всей команды; `settings.local.json` игнорируется Git и предназначен для личных локальных правок. При слиянии одноимённые ключи из `local` перекрывают проектные.

**В: Работают ли регулярные выражения в правилах прав?**

О: Нет. Для `Bash` действует префиксное совпадение — `Bash(git *)` покрывает все команды, начинающиеся с `git`. Для путей файлов (`Read` / `Write`) используются glob-шаблоны вроде `Read(./secrets/**)`.

**В: Как посмотреть итоговую действующую конфигурацию?**

О: Выполните `/status` внутри Claude Code — вы увидите все активные источники настроек, пути к файлам, а также конфликты или ошибки валидации.

**В: Как убрать подпись Claude из Git-коммитов?**

О: Задайте пустые строки в `attribution`:

```json
{
  "attribution": {
    "commit": "",
    "pr": ""
  }
}
```

---

## 5. Итоги

Система настроек Claude Code через пять уровней приоритета аккуратно соединяет корпоративный контроль, командные стандарты и личные привычки. Три главных ориентира:

1. **Приоритет уровней**: Managed > CLI > Local > Project > User — побеждает более конкретный уровень
2. **Не забывайте `$schema`**: одна строка экономит массу времени на поиске опечаток
3. **Порядок проверки прав**: `deny` → `ask` → `allow`, срабатывает первое совпадение

---

## Навигация по серии

- Оглавление: [Claude Code от старта до практики · Оглавление](/ru/2026/03/12/ai-tools/claude-code-series-index/)
- Предыдущая статья: [Разбор документации: интеграция через MCP](/ru/2026/03/18/ai-tools/official-docs/mcp/)
- Следующая статья: [Разбор документации: быстрый старт Claude Code Desktop](/ru/2026/03/15/ai-tools/official-docs/desktop-quickstart/)

---

*Статья подготовлена на основе [Claude Code settings - Claude Code Docs](https://code.claude.com/docs/en/settings)*

*Последнее обновление: 2026-04-09*
