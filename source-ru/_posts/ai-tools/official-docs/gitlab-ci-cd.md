---
title: "Claude Code в GitLab CI/CD: Issue в MR и OIDC"
date: 2026-03-08 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - MCP и интеграции
categories: [AI-инструменты]
series: claude-code
series_index: 21
description: "Интеграция Claude Code с GitLab CI/CD: превращение Issue в MR по упоминанию @claude, выбор бэкенда Claude API, AWS Bedrock и Google Vertex AI."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/en/gitlab-ci-cd
---

> hippo: Представьте: вы упоминаете `@claude` в Issue — и агент сам разбирает задачу, пишет код и открывает Merge Request. Это уже реальный сценарий связки GitLab CI/CD + Claude Code.

---

## 1. Что это за интеграция

Интеграция с GitLab CI/CD позволяет запускать Claude Code по упоминанию `@claude` в Issue или Merge Request. Цепочка простая: вы описываете задачу в комментарии → GitLab запускает CI-джобу → Claude Code в изолированном контейнере анализирует проект и вносит изменения → автоматически открывается MR.

Ключевые преимущества:

| Возможность | Описание |
|---|---|
| Мгновенное создание MR | Описываете задачу — Claude готовит полноценный MR |
| Реализация из Issue | Превращение тикета в рабочий код одной командой |
| Знание проекта | Читает `CLAUDE.md` и соблюдает стиль репозитория |
| Готовность к энтерпрайзу | Три облачных бэкенда под любые требования к данным |
| Безопасность по умолчанию | Выполнение в изолированном контейнере, слияние только через MR-ревью |

<!-- more -->

---

## 2. Разбор официальной документации

### 2.1 Как это работает: три базовых механизма

Работа Claude Code в GitLab CI строится на трёх принципах.

**Событийная оркестрация.** GitLab отслеживает настроенные триггеры (ручной запуск, события MR, webhook). При обнаружении `@claude` джоба собирает контекст из обсуждения, вытягивает код репозитория и формирует промпт для Claude.

**Абстракция провайдеров.** Поддерживаются три AI-бэкенда:

| Провайдер | Аутентификация | Когда подходит |
|---|---|---|
| Claude API (SaaS) | API Key | Быстрый старт, личные и небольшие командные проекты |
| AWS Bedrock | IAM + OIDC (без статических ключей) | Инфраструктура AWS, требования к локализации данных |
| Google Vertex AI | Workload Identity Federation (безключевой вход в GCP) | Инфраструктура GCP, корпоративный комплаенс |

**Выполнение в песочнице.** Каждый запуск идёт в ограниченном контейнере, права записи ограничены рабочим каталогом, а любые изменения попадают в основную ветку только через MR.

### 2.2 Быстрый старт за 5 минут

**Шаг 1.** Добавьте переменную CI/CD в проекте GitLab (Settings → CI/CD → Variables): `ANTHROPIC_API_KEY`, обязательно отметьте **Mask variable** и **Protected**.

**Шаг 2.** Добавьте джобу в `.gitlab-ci.yml`:

```yaml
stages:
  - ai

claude:
  stage: ai
  image: node:24-alpine3.21
  rules:
    - if: '$CI_PIPELINE_SOURCE == "web"'
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
  variables:
    GIT_STRATEGY: fetch
  before_script:
    - apk update
    - apk add --no-cache git curl bash
    - curl -fsSL https://claude.ai/install.sh | bash
  script:
    - /bin/gitlab-mcp-server || true
    - echo "$AI_FLOW_INPUT for $AI_FLOW_CONTEXT on $AI_FLOW_EVENT"
    - >
      claude
      -p "${AI_FLOW_INPUT:-'Review this MR and implement the requested changes'}"
      --permission-mode acceptEdits
      --allowedTools "Bash Read Edit Write mcp__gitlab"
      --debug
```

Разбор ключевых параметров:

| Параметр / переменная | Назначение |
|---|---|
| `-p` | Встроенный промпт; `AI_FLOW_INPUT` передаётся через webhook/API |
| `--permission-mode acceptEdits` | Разрешает автоматически править файлы без интерактивных подтверждений |
| `--allowedTools` | Белый список инструментов; `mcp__gitlab` открывает работу с GitLab API |
| `--debug` | Подробные логи, незаменимо при отладке |
| `AI_FLOW_INPUT` | Текст команды пользователя из webhook |
| `AI_FLOW_CONTEXT` | Контекст вызова (номер Issue/MR и т.д.) |
| `AI_FLOW_EVENT` | Тип события |

`/bin/gitlab-mcp-server` — MCP-сервер от GitLab (Model Context Protocol), через который Claude пишет комментарии и открывает MR. Конструкция `|| true` не даёт скрипту упасть, если сервер недоступен.

### 2.3 Корпоративное развёртывание: AWS Bedrock и Google Vertex AI

Компании могут запускать Claude Code целиком в собственном облаке без отправки данных в Anthropic. Оба варианта работают **без долгоживущих ключей**, обменивая OIDC-токен GitLab на временные учётные данные.

**AWS Bedrock:** CI-джоба получает JWT (`CI_JOB_JWT_V2`) → обменивает его через AWS STS на временные ключи → вызывает Bedrock API. В GitLab задаются две переменные: `AWS_ROLE_TO_ASSUME` (ARN IAM-роли) и `AWS_REGION` (например `us-west-2`).

```yaml
claude-bedrock:
  stage: ai
  image: node:24-alpine3.21
  rules:
    - if: '$CI_PIPELINE_SOURCE == "web"'
  before_script:
    - apk add --no-cache bash curl jq git python3 py3-pip
    - pip install --no-cache-dir awscli
    - curl -fsSL https://claude.ai/install.sh | bash
    # Обмен OIDC-токена GitLab на временные учётные данные AWS
    - export AWS_WEB_IDENTITY_TOKEN_FILE="${CI_JOB_JWT_FILE:-/tmp/oidc_token}"
    - if [ -n "${CI_JOB_JWT_V2}" ]; then printf "%s" "$CI_JOB_JWT_V2" > "$AWS_WEB_IDENTITY_TOKEN_FILE"; fi
    - >
      aws sts assume-role-with-web-identity
      --role-arn "$AWS_ROLE_TO_ASSUME"
      --role-session-name "gitlab-claude-$(date +%s)"
      --web-identity-token "file://$AWS_WEB_IDENTITY_TOKEN_FILE"
      --duration-seconds 3600 > /tmp/aws_creds.json
    - export AWS_ACCESS_KEY_ID="$(jq -r .Credentials.AccessKeyId /tmp/aws_creds.json)"
    - export AWS_SECRET_ACCESS_KEY="$(jq -r .Credentials.SecretAccessKey /tmp/aws_creds.json)"
    - export AWS_SESSION_TOKEN="$(jq -r .Credentials.SessionToken /tmp/aws_creds.json)"
  script:
    - /bin/gitlab-mcp-server || true
    - >
      claude
      -p "${AI_FLOW_INPUT:-'Implement the requested changes and open an MR'}"
      --permission-mode acceptEdits
      --allowedTools "Bash Read Edit Write mcp__gitlab"
      --debug
  variables:
    AWS_REGION: "us-west-2"
```

**Google Vertex AI** использует Workload Identity Federation (WIF): в GCP настраивается доверие к OIDC GitLab, а доступ получается через имперсонацию сервисного аккаунта. В GitLab задаются три переменные: `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT` и `CLOUD_ML_REGION`.

Сравнение переменных CI/CD для всех трёх бэкендов:

| Переменная | Claude API | AWS Bedrock | Vertex AI |
|---|---|---|---|
| Аутентификация | `ANTHROPIC_API_KEY` | `AWS_ROLE_TO_ASSUME` | `GCP_WORKLOAD_IDENTITY_PROVIDER` |
| Регион | — | `AWS_REGION` | `CLOUD_ML_REGION` |
| Дополнительно | — | — | `GCP_SERVICE_ACCOUNT` |
| Нужна ли маскировка | Да (API Key) | Нет (OIDC) | Нет (WIF) |

---

## 3. Типовые сценарии и тонкая настройка

### 3.1 Три ходовых сценария

**Из Issue в MR** — в комментарии к Issue:

```text
@claude implement this feature based on the issue description
```

Claude анализирует Issue и код, реализует фичу в отдельной ветке и открывает MR на ревью.

**Помощь в обсуждении MR** — прямо в треде MR:

```text
@claude suggest a concrete approach to cache the results of this API call
```

Claude предлагает решение, дописывает код и обновляет MR.

**Быстрый багфикс** — в Issue или MR:

```text
@claude fix the TypeError in the user dashboard component
```

Claude находит источник ошибки, исправляет его и обновляет ветку или создаёт новый MR.

### 3.2 Настройка поведения и контроль производительности

**Главное вложение — `CLAUDE.md`.** Опишите в корне репозитория стандарты кода, соглашения и требования безопасности — Claude подхватит их автоматически.

Для коротких указаний подходит `-p`, для длинных инструкций (например, чек-листа безопасности) — `--prompt-file`. Чтобы контролировать бюджет, задавайте `--max-turns` и `--timeout-minutes`:

```yaml
claude:
  stage: ai
  timeout: 30m
  script:
    - >
      claude
      -p "${AI_FLOW_INPUT:-'Implement the requested changes'}"
      --permission-mode acceptEdits
      --max-turns 10
      --timeout-minutes 20
      --allowedTools "Bash Read Edit Write mcp__gitlab"
```

Сводка ключевых параметров и переменных:

| Параметр / переменная | Назначение |
|---|---|
| `-p` | Встроенный текст промпта |
| `--prompt-file` | Загрузка промпта из файла |
| `--max-turns` | Лимит итераций Claude (контроль стоимости) |
| `--timeout-minutes` | Жёсткий лимит времени выполнения |
| `GIT_STRATEGY` | Стратегия получения кода; рекомендуется `fetch` |
| `GITLAB_ACCESS_TOKEN` | Опциональный токен проекта с правами `api` взамен `CI_JOB_TOKEN` |

---

## 4. Практический опыт hippo

> hippo: Реальные грабли, с которыми я столкнулся при настройке, и практические выводы.

### 4.1 Типовые проблемы

**`@claude` не реагирует.** Три главные причины: пайплайн вообще не запустился (проверьте `CI_PIPELINE_SOURCE` в `rules`), не задана переменная API-ключа или вы написали `/claude` вместо `@claude` (`/` — это слэш-команда, а триггер — `@`).

**Джоба не может писать комментарии или создавать MR.** У стандартного `CI_JOB_TOKEN` часто не хватает прав. Проверьте, включён ли `mcp__gitlab` в `--allowedTools`, и при необходимости задайте `GITLAB_ACCESS_TOKEN`.

**Ошибка аутентификации OIDC.** Если в политике доверия AWS Bedrock ошибиться в `project_path` (например, забыть префикс группы), `AssumeRoleWithWebIdentity` вернёт скупое `not authorized`. Смотрите реальное значение `sub` в AWS CloudTrail и сверяйте политику с ним.

### 4.2 Мои рекомендации

**Сначала проверьте цепочку на Claude API, потом переходите на облачный бэкенд.** С API-ключом проще всего убедиться, что связка `@claude` → CI → MR работает, а уже затем настраивать OIDC для Bedrock или Vertex AI — так вы сразу поймёте, на каком этапе ошибка.

**Инвестируйте в `CLAUDE.md`.** Чёткие правила стиля, тестов и запрещённых действий дают куда больший прирост качества, чем перебор флагов CLI.

**Всегда проводите ручное ревью MR.** То, что код запускается, не гарантирует его корректности — особенно в миграциях БД, правах доступа и многопоточности. Относитесь к MR от агента как к коду сильного, но невнимательного стажёра.

---

## 5. Безопасность и стоимость

**Четыре правила безопасности:** не храните секреты в репозитории (только CI/CD Variables), предпочитайте OIDC статическим ключам, ограничивайте права и таймауты джобы, ревьюйте MR от Claude так же строго, как от людей.

Расходы складываются из минут GitLab Runner и стоимости токенов модели. Главные способы экономии:

| Мера | Эффект |
|---|---|
| `--max-turns` | Останавливает зацикленные запуски |
| `--timeout-minutes` | Жёсткий потолок времени джобы |
| Конкретные запросы к `@claude` | Меньше лишних итераций на уточнения |
| Дробление крупных задач на мелкие Issue | Предсказуемый расход токенов |

Ориентировочный расход токенов по сценариям:

| Сценарий | Оценка токенов | Пояснение |
|---|---|---|
| Простое код-ревью | 5 000 – 15 000 | Чтение нескольких файлов и комментарии |
| Исправление бага | 10 000 – 30 000 | Поиск причины и патч |
| Реализация фичи | 30 000 – 100 000+ | Зависит от размера кодовой базы |

---

## 6. Итоги

**GitLab CI/CD + Claude Code = упоминаете `@claude` в Issue, а агент сам анализирует код, пишет правки и открывает MR.** Три облачных бэкенда, безключевой OIDC и обязательный контроль через MR. Сначала запустите базовый пайплайн, напишите качественный `CLAUDE.md` и только потом расширяйте автоматизацию.

---

## Навигация по серии

- Оглавление: [Полное руководство Claude Code · Оглавление](/ru/2026/03/12/ai-tools/claude-code-series-index/)
- Предыдущая: [Claude Code в GitHub Actions: @claude в PR, v1 и Bedrock](/ru/2026/03/09/ai-tools/official-docs/github-actions/)
- Следующая: [Claude Code в Slack — разбор документации](/ru/2026/03/07/ai-tools/official-docs/slack/)

---

*По материалам официальной документации [Claude Code GitLab CI/CD](https://code.claude.com/docs/en/gitlab-ci-cd).*

*Последнее обновление: 2026-03-31*
