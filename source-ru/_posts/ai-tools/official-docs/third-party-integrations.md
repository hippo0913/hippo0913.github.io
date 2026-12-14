---
title: "Разбор документации Claude Code: корпоративное внедрение"
date: 2026-03-06 23:00:00
updated: 2026-03-31 14:30:00
tags:
  - Claude Code
  - MCP и интеграции
categories: [Инструменты ИИ]
series: claude-code
series_index: 23
description: "Варианты корпоративного развёртывания Claude Code: Teams/Enterprise, AWS Bedrock, Vertex AI, Microsoft Foundry, корпоративный прокси и LLM-шлюз."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/en/third-party-integrations
---

> hippo: Эта статья входит в серию разборов официальной документации Claude Code.

---

## 1. Какие варианты развёртывания существуют

Если в компании действуют строгие требования по сетевой безопасности или комплаенсу, подключать Claude Code напрямую к Anthropic API часто нельзя. Официально предусмотрены четыре маршрута развёртывания:

1. **Подписки Teams / Enterprise**: готовые командные планы Anthropic; Teams стоит $150 за место (уровень Premium), а Enterprise добавляет SSO (единый вход), захват домена, ролевые права и управляемые политики
2. **Облачные провайдеры**: вызов Claude через AWS Bedrock, Google Vertex AI или Microsoft Foundry с переиспользованием облачного биллинга и IAM
3. **Корпоративный прокси**: направление всего трафика через `HTTPS_PROXY` на корпоративный прокси-сервер для аудита безопасности
4. **LLM-шлюз (Gateway)**: прослойка между Claude Code и провайдером моделей для единой аутентификации, лимитов и логирования

Эти подходы не исключают друг друга: облачный провайдер свободно сочетается с корпоративным прокси и LLM-шлюзом. Главное — понять свои требования и собрать нужную комбинацию.

<!-- more -->

---

## 2. Разбор официального руководства

### 2.1 Сравнение вариантов развёртывания

Большинству компаний Anthropic советует начинать с **Claude for Teams** или **Claude for Enterprise**. Но если организация уже глубоко сидит в AWS, GCP или Azure, выход через Bedrock, Vertex AI или Foundry экономит массу согласований. Сводное сравнение:

| Критерий | Claude for Teams | Claude for Enterprise | Anthropic Console | Amazon Bedrock | Google Vertex AI | Microsoft Foundry |
|---|---|---|---|---|---|---|
| Кому подходит | Небольшие команды, быстрый старт | Крупные компании с аудитом | Индивидуальные разработчики | Инфраструктура AWS | Инфраструктура GCP | Инфраструктура Azure |
| Биллинг | $150/место (Premium) | Через отдел продаж | По факту расхода | Биллинг AWS | Биллинг GCP | Биллинг Azure |
| Аутентификация | SSO / email | SSO / email | API Key | Учётные данные AWS | Учётные данные GCP | API Key / Entra ID |
| Учёт затрат | Встроенная панель | Встроенная панель | Встроенная панель | AWS Cost Explorer | GCP Billing | Azure Cost Management |
| Веб-версия Claude | Включена | Включена | Нет | Нет | Нет | Нет |
| Корпоративные функции | Управление командой, аналитика | SSO, управляемые политики, Compliance API | Нет | IAM, CloudTrail | IAM, Cloud Audit | RBAC, Azure Monitor |

Базовая логика выбора простая: **есть корпоративное облако — берите своего провайдера, нет — берите Teams или Enterprise**. При этом если критичны SSO и централизованные политики прав, нужен именно Enterprise: в Bedrock и Vertex AI этих функций самого Claude Code нет.

### 2.2 Корпоративный прокси и LLM-шлюз

Прокси и LLM-шлюз работают на разных уровнях:

- **Корпоративный прокси** (`HTTPS_PROXY`): сетевой уровень — весь исходящий трафик проходит через прокси для мониторинга, комплаенса и сетевых политик
- **LLM-шлюз** (`ANTHROPIC_*_BASE_URL`): прикладной уровень — Claude Code шлёт запросы в шлюз, а тот берёт на себя авторизацию, квоты, учёт токенов и маршрутизацию к провайдеру

Оба слоя можно поставить последовательно: сначала корпоративный прокси, затем LLM-шлюз.

**Пример настройки для Bedrock:**

```bash
# Вариант 1: Bedrock + корпоративный прокси
export CLAUDE_CODE_USE_BEDROCK=1
export AWS_REGION=us-east-1
export HTTPS_PROXY='https://proxy.example.com:8080'

# Вариант 2: Bedrock + LLM-шлюз
export CLAUDE_CODE_USE_BEDROCK=1
export ANTHROPIC_BEDROCK_BASE_URL='https://your-llm-gateway.com/bedrock'
export CLAUDE_CODE_SKIP_BEDROCK_AUTH=1  # Пропустить локальную AWS-авторизацию, если её делает шлюз
```

**Пример настройки для Vertex AI:**

```bash
# Vertex AI + корпоративный прокси
export CLAUDE_CODE_USE_VERTEX=1
export CLOUD_ML_REGION=us-east5
export ANTHROPIC_VERTEX_PROJECT_ID=your-project-id
export HTTPS_PROXY='https://proxy.example.com:8080'
```

**Пример настройки для Microsoft Foundry:**

```bash
# Foundry + корпоративный прокси
export CLAUDE_CODE_USE_FOUNDRY=1
export ANTHROPIC_FOUNDRY_RESOURCE=your-resource
export ANTHROPIC_FOUNDRY_API_KEY=your-api-key  # Либо опустите, чтобы использовать Entra ID
export HTTPS_PROXY='https://proxy.example.com:8080'
```

Переменные `CLAUDE_CODE_SKIP_*_AUTH` нужны только при работе через LLM-шлюз — когда сам шлюз подписывает запросы к облачному провайдеру и локальная авторизация не требуется.

**Шпаргалка по переменным окружения:**

| Переменная | Назначение | Где применяется |
|---|---|---|
| `CLAUDE_CODE_USE_BEDROCK` | `1` — включить Bedrock | AWS Bedrock |
| `CLAUDE_CODE_USE_VERTEX` | `1` — включить Vertex AI | Google Vertex AI |
| `CLAUDE_CODE_USE_FOUNDRY` | `1` — включить Foundry | Azure Foundry |
| `HTTPS_PROXY` | Адрес корпоративного HTTP/HTTPS-прокси | Все варианты |
| `ANTHROPIC_BEDROCK_BASE_URL` | Адрес LLM-шлюза для Bedrock | Bedrock + Gateway |
| `ANTHROPIC_VERTEX_BASE_URL` | Адрес LLM-шлюза для Vertex AI | Vertex + Gateway |
| `ANTHROPIC_FOUNDRY_BASE_URL` | Адрес LLM-шлюза для Foundry | Foundry + Gateway |
| `ANTHROPIC_FOUNDRY_RESOURCE` | Имя ресурса Azure Foundry | Обязательно для Foundry |
| `ANTHROPIC_FOUNDRY_API_KEY` | API-ключ Foundry (можно опустить ради Entra ID) | Foundry |
| `CLAUDE_CODE_SKIP_*_AUTH` | Пропустить облачную авторизацию на клиенте | Работа через Gateway |
| `ANTHROPIC_DEFAULT_*_MODEL` | Закрепить ID версий Opus / Sonnet / Haiku | Облачные провайдеры |
| `AWS_REGION` | Регион AWS | Обязательно для Bedrock |
| `CLOUD_ML_REGION` | Регион GCP | Обязательно для Vertex |
| `ANTHROPIC_VERTEX_PROJECT_ID` | ID проекта GCP | Обязательно для Vertex |

### 2.3 Фиксация версий моделей и политики безопасности

При работе через Bedrock, Vertex AI или Foundry **обязательно фиксируйте версии моделей**. Без этого алиасы вроде `sonnet` автоматически указывают на новейший релиз: как только Anthropic выпустит свежую модель, а ваш облачный аккаунт ещё не включит к ней доступ, запросы начнут падать.

```bash
# Фиксация версий моделей (защита от поломок при выходе новых релизов)
export ANTHROPIC_DEFAULT_OPUS_MODEL=your-opus-model-id
export ANTHROPIC_DEFAULT_SONNET_MODEL=your-sonnet-model-id
export ANTHROPIC_DEFAULT_HAIKU_MODEL=your-haiku-model-id
```

Указывать нужно именно идентификаторы облачного провайдера (для Bedrock — Inference Profile ARN, для Vertex — ID эндпоинта модели), а не названия моделей из прямого Anthropic API.

**Managed Permissions** — эксклюзивная возможность Enterprise: служба безопасности задаёт разрешённые и запрещённые действия (например, блокировку отдельных команд или доступных каталогов) централизованно, и локальные настройки пользователя не могут их обойти.

**Рекомендация по MCP**: лучше настроить MCP-серверы (Model Context Protocol — стандарт подключения ИИ к внешним системам) централизованно и закоммитить `.mcp.json` в репозиторий, чтобы разработчики получали рабочие интеграции сразу после `git clone`.

---

## 3. Практический опыт hippo

> hippo: Проблемы, с которыми я столкнулся в корпоративных сетях:

### 3.1 Корпоративный сертификат прокси и Node.js

В корпоративной сети при связке Claude Code + Bedrock вылезла SSL-ошибка Node.js: прокси использовал собственный корневой сертификат CA, которому Node.js по умолчанию не доверяет.

Лечится указанием пути к корпоративному пакету CA:

```bash
export NODE_EXTRA_CA_CERTS=/path/to/corporate-ca-bundle.pem
```

Обязательно добавьте строку в `.bashrc` или `.zshrc`, чтобы не экспортировать переменную в каждом новом терминале.

### 3.2 Модель недоступна в регионе Bedrock

За пределами американских регионов AWS часть моделей в Bedrock может быть недоступна. Порядок диагностики:

1. Выполните `/status` в Claude Code и проверьте активную аутентификацию, прокси и базовый URL
2. Включите подробное логирование запросов: `export ANTHROPIC_LOG=debug`
3. Проверьте доступные профили инференса в выбранном регионе: `aws bedrock list-inference-profiles --region your-region`
4. Если нужной модели нет, переключитесь на поддерживаемый регион (обычно лучшая доступность у `us-east-1` и `us-west-2`)

### 3.3 Короткий алгоритм выбора архитектуры

Всё сводится к трём вопросам:

- **Есть ли уже облачная платформа?** При наличии AWS / GCP / Azure проще пойти через Bedrock / Vertex / Foundry — без новых договоров и с готовым IAM
- **Обязателен ли корпоративный прокси?** Если служба ИБ требует весь исходящий трафик через прокси — добавляйте `HTTPS_PROXY`; иначе не усложняйте схему
- **Нужен ли централизованный контроль квот?** Для нескольких команд с общими лимитами и биллингом нужен LLM-шлюз; для небольшой команды он избыточен

---

## 4. Частые вопросы

**В: Какой вариант развёртывания выбрать?**

О: Ориентируйтесь на масштаб и требования ИБ:
- Команда до 5 человек → Claude for Teams (работает из коробки)
- Средний и крупный бизнес с SSO и комплаенсом → Claude for Enterprise
- Уже используется AWS / GCP / Azure → соответствующий облачный провайдер с существующим IAM и биллингом
- Нужны единые лимиты и аудит токенов по командам → облачный провайдер + LLM-шлюз

**В: Что делать с ошибкой «on-demand throughput isn't supported» в Bedrock?**

О: Режим on-demand поддерживается не для всех сочетаний региона и модели. Два решения:
- Передавайте Inference Profile ID вместо прямого ARN модели
- Переключитесь в регион с поддержкой on-demand (например, `us-east-1`)

**В: Какие домены нужно добавить в сетевой белый список?**

При строгой фильтрации исходящего трафика разрешите доступ к следующим доменам:

| Домен | Назначение |
|---|---|
| `api.anthropic.com` | Эндпоинт Claude API (при прямом подключении) |
| `statsig.anthropic.com` | Телеметрия и флаги функций |
| `sentry.io` | Отчёты об ошибках |

При работе через Bedrock, Vertex AI или Foundry дополнительно откройте API-домены выбранного облачного провайдера.

---

## 5. Итоги

Корпоративное развёртывание Claude Code складывается из трёх независимых слоёв: **источник моделей** (Teams / Enterprise / Bedrock / Vertex / Foundry), **сетевой слой** (прямой доступ или корпоративный прокси) и **прикладной слой** (прямой запрос или LLM-шлюз). Как только понятны требования по авторизации, комплаенсу и учёту затрат, архитектура собирается без лишних догадок.

И не забудьте зафиксировать версии моделей — это самая частая причина внезапных поломок при работе через облачных провайдеров.

---

## Навигация по серии

- Оглавление: [Claude Code от старта до практики · Оглавление](/ru/2026/03/12/ai-tools/claude-code-series-index/)
- Предыдущая статья: [Разбор документации: интеграция со Slack](/ru/2026/03/07/ai-tools/official-docs/slack/)
- Следующая статья: [Разбор документации: устранение неполадок](/ru/2026/03/05/ai-tools/official-docs/troubleshooting/)

---

*Статья подготовлена на основе [Enterprise deployment overview - Claude Code Docs](https://code.claude.com/docs/en/third-party-integrations)*

*Последнее обновление: 2026-03-31*
