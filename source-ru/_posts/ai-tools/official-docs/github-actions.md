---
title: "Claude Code в GitHub Actions: @claude в PR, v1 и Bedrock"
date: 2026-03-09 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP и интеграции
categories: [AI-инструменты]
series: claude-code
series_index: 20
description: "Интеграция Claude Code с GitHub Actions: вызов @claude в PR и Issue, переход с Beta на v1, подключение AWS Bedrock и Vertex AI, контроль бюджета."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/en/github-actions
---

> 💬 hippo: Очередной выпуск серии разборов официальной документации Claude Code.

---

## 1. Что это за интеграция

Claude Code GitHub Actions — официальный GitHub Action, позволяющий вызывать ИИ прямо из комментариев в PR или Issue через упоминание `@claude`. Он умеет открывать PR, превращать Issue в готовый код, чинить баги и проводить код-ревью.

В отличие от встроенного GitHub Code Review, этот Action срабатывает по явному вызову `@claude` (или по вашему триггеру в workflow), а не комментирует каждый PR подряд. Claude читает `CLAUDE.md` в корне репозитория и придерживается именно ваших стандартов кода.

Выполнение идёт на раннерах GitHub без сторонних посредников, а корпоративные команды могут подключить AWS Bedrock или Google Vertex AI для контроля хранения данных и биллинга.

<!-- more -->

---

## 2. Разбор официальной документации

### 2.1 Установка и базовая настройка

Самый быстрый путь — выполнить встроенную слэш-команду прямо в терминале Claude Code:

```bash
/install-github-app
```

Мастер проведёт через установку приложения и добавление API-ключа. Если нужно настроить вручную, вот 3 шага:

1. Установите GitHub App на странице `https://github.com/apps/claude`.
2. В настройках репозитория (Settings → Secrets and variables → Actions) добавьте секрет `ANTHROPIC_API_KEY`.
3. Создайте workflow-файл:

```yaml
name: Claude Code

on:
  issue_comment:
    types: [created]
  pull_request_review_comment:
    types: [created]

permissions:
  contents: write
  pull-requests: write
  issues: write

jobs:
  claude:
    if: contains(github.event.comment.body, '@claude')
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
```

Обратите внимание: блок `permissions` должен явно выдавать права на запись, а у GitHub App должны быть права Read & Write для Contents, Issues и Pull requests — иначе Claude не сможет пушить коммиты и создавать PR.

### 2.2 Параметры Action и миграция на v1

В стабильном релизе v1 (GA) конфигурацию сильно упростили: `prompt` объединил старые `direct_prompt` и `override_prompt`, в `claude_args` переехали `max_turns`, `model`, `custom_instructions` и другие флаги CLI, а параметр `mode` убрали в пользу автоопределения.

**Таблица миграции с Beta на v1:**

| Старый параметр | Параметр в v1 | Пояснение |
|---|---|---|
| `mode` | Удалён | Определяется автоматически |
| `direct_prompt` | `prompt` | Переименован |
| `override_prompt` | `prompt` + переменные GitHub | Объединён с `prompt` |
| `custom_instructions` | `claude_args: --append-system-prompt` | Перенесено в `claude_args` |
| `max_turns` | `claude_args: --max-turns` | Перенесено в `claude_args` |
| `model` | `claude_args: --model` | Перенесено в `claude_args` |
| `allowed_tools` | `claude_args: --allowedTools` | Перенесено в `claude_args` |
| `disallowed_tools` | `claude_args: --disallowedTools` | Перенесено в `claude_args` |
| `claude_env` | `settings` | Настройки в формате JSON |

**Полный список параметров Action:**

| Параметр | Описание | Обязателен |
|---|---|---|
| `anthropic_api_key` | API-ключ Anthropic | Да (кроме Bedrock/Vertex) |
| `prompt` | Инструкция для Claude (текст или слэш-команда) | Нет (для комментариев можно опустить) |
| `claude_args` | Строка аргументов, передаваемых в Claude Code CLI | Нет |
| `github_token` | Токен GitHub API (по умолчанию `GITHUB_TOKEN`) | Нет |
| `trigger_phrase` | Фраза-триггер (по умолчанию `@claude`) | Нет |
| `use_bedrock` | Включить AWS Bedrock | Нет |
| `use_vertex` | Включить Google Vertex AI | Нет |
| `settings` | JSON-настройки (замена старому `claude_env`) | Нет |

Самые ходовые флаги внутри `claude_args`:

```yaml
claude_args: |
  --max-turns 10
  --model claude-sonnet-4-6
  --append-system-prompt "Follow our coding standards"
  --allowedTools Read,Write,Edit,Bash,Glob,Grep
  --debug
```

В `prompt` можно передавать и слэш-команды (Skills), например `prompt: "/review"` запускает встроенный навык код-ревью. При этом постоянные стандарты проекта лучше держать в `CLAUDE.md`, а разовые задачи задавать в `prompt` — они работают совместно.

### 2.3 Типовые сценарии

**Автоматическое код-ревью** — срабатывает при открытии или обновлении PR:

```yaml
name: Code Review
on:
  pull_request:
    types: [opened, synchronize]

jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          prompt: "Review this pull request for code quality and security"
          claude_args: "--max-turns 5"
```

**Задачи по расписанию** — ежедневная или еженедельная сводка по cron:

```yaml
name: Daily Report
on:
  schedule:
    - cron: "0 9 * * *"

jobs:
  report:
    runs-on: ubuntu-latest
    steps:
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          prompt: "Generate a summary of yesterday's commits and open issues"
          claude_args: "--model opus"
```

**Частые команды в комментариях:**

- `@claude implement this feature` — реализовать фичу;
- `@claude fix the failing test` — починить упавший тест;
- `@claude how should I handle error cases?` — получить консультацию.

Связка `prompt` + `claude_args` покрывает практически любой сценарий. Готовые шаблоны собраны в официальном [каталоге examples](https://github.com/anthropics/claude-code-action/tree/main/examples).

### 2.4 Корпоративное развёртывание: Bedrock и Vertex AI

Вместо прямого Anthropic API можно использовать AWS Bedrock или Google Vertex AI с аутентификацией через OIDC (OpenID Connect — протокол федеративной аутентификации без статических ключей).

**AWS Bedrock** — предварительная настройка роли AWS:

```yaml
- name: Configure AWS credentials
  uses: aws-actions/configure-aws-credentials@v4
  with:
    role-to-assume: arn:aws:iam::ACCOUNT_ID:role/ClaudeCodeRole
    aws-region: us-east-1

- name: Run Claude Code
  uses: anthropics/claude-code-action@v1
  with:
    use_bedrock: true
```

**Google Vertex AI** — предварительная аутентификация в GCP:

```yaml
- name: Authenticate to Google Cloud
  uses: google-github-actions/auth@v2
  with:
    workload_identity_provider: 'projects/NUMBER/locations/global/workloadIdentityPools/POOL/providers/PROVIDER'
    service_account: 'claude-code@PROJECT_ID.iam.gserviceaccount.com'

- name: Run Claude Code
  uses: anthropics/claude-code-action@v1
  with:
    use_vertex: true
```

Для обоих вариантов нужно добавить `id-token: write` в `permissions` для OIDC, а `anthropic_api_key` указывать не требуется.

---

## 3. Практический опыт

> 💬 hippo: Реальные нюансы, с которыми я столкнулся при настройке.

**CI не запускается на коммитах Claude:** классическая ловушка GitHub Actions. События, созданные встроенным `GITHUB_TOKEN`, не триггерят другие workflow, поэтому тесты после пуша Claude не запускаются. Решение — передавать токен, выпущенный вашим GitHub App, вместо дефолтного `GITHUB_TOKEN`.

**`CLAUDE.md` решает всё:** обязательно положите `CLAUDE.md` в корень репозитория со стилем кода, требованиями к ревью и правилами проекта. Без него Claude вынужден угадывать ваши соглашения.

**Три главных ограничителя бюджета:**

```yaml
# 1. Ограничить число итераций агента
claude_args: "--max-turns 5"

# 2. Задать жёсткий таймаут на job
jobs:
  claude:
    timeout-minutes: 10

# 3. Ограничить параллелизм: один запуск Claude на PR/Issue
concurrency:
  group: claude-${{ github.event.issue.number || github.event.pull_request.number }}
  cancel-in-progress: true
```

---

## 4. Частые вопросы

**В: Claude не отвечает на `@claude` — что проверить?**

О: По порядку: установлен ли GitHub App в репозиторий → лежит ли workflow в `.github/workflows/` → добавлен ли `ANTHROPIC_API_KEY` в Secrets → написано ли именно `@claude`, а не `/claude`.

**В: Почему коммиты Claude не запускают мой CI?**

О: Используйте токен GitHub App или кастомного приложения вместо дефолтного токена Actions, и проверьте, что ваш CI-workflow слушает событие `pull_request`.

**В: Падает аутентификация API?**

О: При прямом API проверьте валидность ключа и баланс; при Bedrock/Vertex — права IAM-роли и привязку OIDC.

**В: Из чего складывается стоимость?**

О: Из двух частей: минуты GitHub Actions (раннер) + токены модели (зависят от сложности задачи и размера репозитория). Главные рычаги экономии — `--max-turns` и `timeout-minutes`.

---

## 5. Итоги

Базовая схема подключения проста: поставить App → добавить ключ → положить workflow → вызывать `@claude`. Задайте правила в `CLAUDE.md`, ограничьте `--max-turns`, а для корпоративных требований используйте Bedrock или Vertex AI. Дополнительные примеры есть в официальном [каталоге examples](https://github.com/anthropics/claude-code-action/tree/main/examples).

---

## Навигация по серии

- Оглавление: [Полное руководство Claude Code · Оглавление](/ru/2026/03/12/ai-tools/claude-code-series-index/)
- Предыдущая: [Удалённое управление Claude Code (Remote Control)](/ru/2026/03/10/ai-tools/official-docs/remote-control/)
- Следующая: [Claude Code в GitLab CI/CD: Issue в MR и OIDC](/ru/2026/03/08/ai-tools/official-docs/gitlab-ci-cd/)

---

*По материалам официальной документации [Claude Code GitHub Actions](https://code.claude.com/docs/en/github-actions).*

*Последнее обновление: 2026-03-31*
