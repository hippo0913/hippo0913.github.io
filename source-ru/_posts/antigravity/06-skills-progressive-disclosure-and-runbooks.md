---
title: "Skills в AGY: прогрессивная загрузка SKILL.md и ранбуки"
date: 2026-11-28 18:30:00
updated: 2026-11-28 18:30:00
tags:
  - Antigravity
  - Gemini
  - Skills и Plugins
categories:
  - Практика Antigravity
series: antigravity
series_index: 6
description: "Прогрессивное раскрытие Skills в Google Antigravity, 5 уровней приоритета поиска, разбор 16 встроенных навыков и создание проектного SKILL.md со скриптами."
cover: /img/antigravity/06-skills-cover.webp
---

В прошлой статье про Rules мы зафиксировали жёсткую границу: все постоянные правила делят бюджет 20 000 токенов, а файл сверх 24 KB молча обрезается. Именно поэтому **нельзя складывать многошаговые регламенты (релизные проверки, миграции БД, разбор инцидентов) в `AGENTS.md`**.

Логика простая: когда вы правите текст кнопки, 200 строк инструкции по откату базы вам не нужны, но в постоянных правилах они будут залетать в каждую сессию, съедая бюджет и размывая реально важные ограничения по коду.

Для сценариев «обычно не нужно, но когда нужно — требуется чёткий алгоритм» в Antigravity есть отдельный механизм — **Skills**. Разберём по официальным документам `skills` и `json_configs` и замерам на локальном `agy v1.5.19`, как Skills экономят токены, как работает их поиск, как собрать рабочий проектный навык и каких ошибок избегать.

<!-- more -->

![Трёхуровневое прогрессивное раскрытие Skills и 5 уровней приоритета поиска](/img/antigravity/06-skills-progressive-map.webp)

---

## 1. Почему одних Rules недостаточно и зачем нужны Skills

На старте многие путаются между Rules, Skills и Plugins — всё это вроде бы Markdown-инструкции для агента. В одной таблице границы видны сразу:

| Сущность | Типовой путь | Как загружается | Когда использовать |
| :--- | :--- | :--- | :--- |
| **Rules** | `AGENTS.md` / `.agents/rules/*.md` | Постоянно или по пути/условию, в рамках бюджета 20k Rules | Всегда актуальные запреты, стиль кода, границы модулей |
| **Skills** | `skills/<name>/SKILL.md` | 3-уровневое прогрессивное раскрытие: в покое 1–2 строки, полный текст по требованию | Пошаговые ранбуки (Runbook): релиз, ревью, миграция, отладка |
| **Plugins** | `plugins/<name>/plugin.json` | Единый пакет с общим включением и дистрибуцией | Упаковка связанных Skills + Rules + Hooks + MCP для команды |

Если свести отличие Rule от Skill к одной фразе:
- **Rule — это правила поведения**: независимо от задачи, зайдя в эту папку или тронув эти файлы, агент обязан их соблюдать (например, «не менять старые миграции», «отвечать на нужном языке»);
- **Skill — это операционное руководство**: лежит в ящике и не занимает рабочий стол, пока не понадобится провести релиз, аудит PR или миграцию БД — тогда агент открывает инструкцию, запускает скрипты и проверяет результат.

---

## 2. Прогрессивное раскрытие: сотни строк документации за 1–2 строчки в контексте

Ключевая идея Skills — **прогрессивное раскрытие (Progressive Disclosure)**. Вместо загрузки всей инструкции в System Prompt навык раскрывается в три этапа:

1. Уровень 1 (постоянный индекс) — при старте сессии в промпт попадают только `name`, `description` и абсолютный путь к `SKILL.md` каждого подключённого навыка, **без чтения тела**. Даже если внутри лежат сотни килобайт справочников, в покое Skill занимает 1–2 строки (несколько десятков токенов).
2. Уровень 2 (раскрытие по требованию) — когда вы явно вызываете `/<skill-name>` или модель сопоставляет задачу с `description`, она вызывает `read_file` и читает полный `SKILL.md`.
3. Уровень 3 (глубокие материалы по требованию) — объёмные спецификации лежат в `references/`, сложные команды — в `scripts/`, шаблоны — в `resources/`, примеры — в `examples/`. Модель обращается к ним только на том шаге `SKILL.md`, который к ним ведёт: ветки, не нужные в текущей задаче, не тратят ни одного байта контекста.

Реальный замер через `wc -l -c` на встроенном навыке `agy-customizations` в `agy v1.5.19`:

- постоянный индекс при старте (`name` + `description` + путь): **~280 байт**;
- основной файл `SKILL.md` при срабатывании: **109 строк / 5 598 байт**;
- 6 детальных справочников рядом (`hooks.md` 15.5 KB, `json_configs.md` 4.9 KB, `plugins.md` 4.7 KB, `mcp_servers.md` 3.4 KB, `skills.md` 2.6 KB, `rules.md` 1.8 KB): суммарно **32 954 байта**.

Если вы спрашиваете «как написать Skill», модель прочитает 5.6 KB из `SKILL.md` и подгрузит только 2.6 KB из `skills.md`, вообще не касаясь `hooks.md` на 15.5 KB. А пока тема кастомизации не поднимается, все 38 KB стоят всего 280 байт — экономия более 99% контекста.

Полная цепочка срабатывания:

{% mermaid %}
flowchart TD
    U["Задача пользователя или /skill-name"] --> L1["L1: Просмотр индекса Skills<br/>name + description"]
    L1 --> M{"Есть совпадение?"}
    M -- "Нет" --> N["Пропуск тела Skill"]
    M -- "Да" --> L2["L2: read_file для SKILL.md"]
    L2 --> R["L3: Чтение references/ при необходимости"]
    L2 --> SC["L3: Запуск проверок из scripts/"]
    R --> V["Проверка результата по критериям приёмки"]
    SC --> V
{% endmermaid %}

---

## 3. Структура каталога и спецификация frontmatter в `SKILL.md`

Каждый корректный Skill оформляется отдельной папкой внутри `skills/`:

```text
skills/<skill_name>/
├── SKILL.md          # Обязательно: основная инструкция и YAML frontmatter
├── scripts/          # Опционально: исполняемые вспомогательные скрипты (Shell / Python)
├── references/       # Опционально: объёмные справочники, таблицы ошибок, чеклисты
├── examples/         # Опционально: примеры конфигов и эталонных реализаций
└── resources/        # Опционально: шаблоны и статические заготовки
```

В начале `SKILL.md` обязателен лаконичный YAML frontmatter:

```markdown
---
name: release-preflight
description: >-
  Run pre-release checks before cutting a production tag or deploying a service.
  Use when the user asks to prepare a release, verify changelog/version bumps,
  or run pre-deploy verification. Do not use for routine local commits or draft PRs.
metadata:
  icon: verified
---

# Release Preflight Runbook

1. Запустите скрипт проверки окружения и рабочей копии: [verify.sh](./scripts/verify.sh)
2. При изменениях переменных окружения или схемы БД откройте [checklist.md](./references/checklist.md)
```

Три детали, на которых чаще всего ошибаются:

1. `name` (обязательно) — глобальный уникальный идентификатор в `kebab-case`; лучше, чтобы он совпадал с именем директории — проще вызывать слеш-команду и искать конфликты.
2. `description` (обязательно, главное поле) — модель решает, открывать ли навык, **исключительно по этому тексту**. Пишите от третьего лица и раскрывайте три вещи: **что делает + когда вызывать + когда НЕ использовать**. Не «удобный инструмент релиза», а конкретные формулировки и отрицательные границы.
3. `metadata` (опционально) и относительные ссылки — UI-ориентированные навыки могут задавать `metadata` (например, встроенный `mcp-app-development/SKILL.md` использует `metadata.icon: handyman`). В тексте ссылайтесь на скрипты и справочники обычными относительными Markdown-ссылками (`[prepare.sh](./scripts/prepare.sh)`): зная абсолютный путь к `SKILL.md`, агент точно вычислит путь к файлу.

---

## 4. Пути поиска, 5 уровней приоритета и живой замер на машине

Поиск Skills наследует ту же иерархию, что и Rules, но с важным уточнением для встроенных навыков — они подключаются явно. При совпадении имён (например, `code-review` есть и в проекте, и глобально) **более высокий приоритет полностью перекрывает нижний**.

По спецификации `agy-customizations` действуют 5 уровней приоритета (от высшего к низшему):

| Приоритет | Источник | Путь / способ подключения | Примечание |
| :--- | :--- | :--- | :--- |
| **P1** | Подъём по воркспейсу | `.agents/skills/*/SKILL.md` на пути `CWD → ... → .git` | Чем ближе к CWD, тем выше; совместимо с `.agent/`, `_agents/`, `_agent/` |
| **P2** | Декларативный манифест проекта | `.agents/skills.json` | Явное подключение сторонних папок с `entries`, `inherits` и фильтрами |
| **P3** | Глобальный каталог | `~/.gemini/config/skills/` (и совместимый `~/.agents/skills/`) | Общий для всех проектов, сюда же подтягиваются `skills/` из включённых плагинов |
| **P4** | Встроенные Skills | `~/.gemini/antigravity-cli/builtin/skills/` | Идут с клиентом и **подключаются по имени конфигом агента, а не слепым сканированием** |
| **P5** | Глобальный манифест | `~/.gemini/config/skills.json` | Пользовательские общие каталоги с самым низким приоритетом |

{% note info %}
**Подтверждение поведения P4 на практике**: в `agy v1.5.19` команда `ls ~/.gemini/antigravity-cli/builtin/skills/` показывает **16** встроенных навыков (`agy-customizations`, `antigravity_guide`, `automation`, `conversations`, `generative_ui`, `mcp-app-development`, `migrate-agent-settings`, `migrate-workflows`, `native_swarm`, `permissioned-github`, `plugin`, `run-workflow`, `swarm_monitor`, `swarm_narrator`, `swarm_pane`, `ui-plugin-navigation`). Но в обычную терминальную сессию попадает только нужное текущему агенту подмножество (`agy-customizations`, `antigravity-guide`, `conversations`, `run-workflow` и т. д.) — именно то самое «подключение по имени вместо сканирования папки».
{% endnote %}

Реальная раскладка Skills на моей рабочей машине под Linux:

![Реальная структура встроенных и пользовательских Skills и файла SKILL.md](/img/antigravity/06-skills-layout-demo.webp)

Все четыре источника аккуратно разведены и не мешают друг другу:
- встроенные (16 шт.) лежат в `~/.gemini/antigravity-cli/builtin/skills/` — кастомизация, workflows, разработка MCP Apps, Swarm-оркестрация;
- личный глобальный `~/.gemini/config/skills/browser-tab-group/` — всего 34 строки `SKILL.md` (2 642 байта), а логика получения заголовка сессии и сборки URL вынесена в `scripts/session-tab-url.py` (эталон «тонкая инструкция + рабочий скрипт»);
- кросс-инструментальный каталог `~/.agents/skills/` с `code-review` (29 строк), `debug-root-cause` (30 строк) и `git-commit` (25 строк) — каждый укладывается в 1.2–1.7 KB;
- навыки из плагина `abc` (`accept`, `config`, `connect`, `copy`) в `~/.gemini/config/plugins/abc/skills/` подхватились автоматически при включении плагина, без ручного копирования.

---

## 5. Собираем проектный Skill с нуля (+ шаринг в монорепо и `/learn`)

Чтобы закрепить теорию, соберём готовый к переносу в рабочий репозиторий навык **`db-migration-check`** для автоматической проверки SQL-миграций перед мержем и выкладкой.

### 1. Структура каталога

```text
.agents/skills/db-migration-check/
├── SKILL.md
├── scripts/
│   └── verify.sh
└── references/
    └── checklist.md
```

### 2. Основной `SKILL.md` (компактный вход + явная приёмка)

```markdown
---
name: db-migration-check
description: >-
  Review and verify SQL database migration files before merging or deploying.
  Use when the user creates, edits, or audits files under migrations/, asks to
  check schema changes, or prepares a release involving DB changes. Do not use
  for read-only SQL queries or ORM model refactors with no migration diff.
---

# Database Migration Check

## Steps

1. Run the static checker against changed migration files:
   [verify.sh](./scripts/verify.sh)
   - If the script exits non-zero, stop and inspect every reported file and line.
2. Check rollback safety and lock impact:
   - For high-risk operations (`ALTER TABLE` on core tables, index builds, column drops),
     read [checklist.md](./references/checklist.md) before approving.
3. Verify locally:
   - Run the project's migration dry-run / up-and-down test against a local test DB,
     confirming zero errors and clean `git status`.

## Done Criteria

- Report exact command output from `verify.sh` and the local dry-run.
- Classify findings as Blocker / Warning with `file:line` references.
- Never claim safe if `verify.sh` or dry-run was skipped.
```

### 3. Вспомогательный скрипт `scripts/verify.sh` (не зависит от CWD)

```bash
#!/usr/bin/env bash
set -euo pipefail

# Определяем корень репозитория, чтобы скрипт работал из любого подкаталога
REPO_ROOT="$(git rev-parse --show-toplevel)"
MIG_DIR="${REPO_ROOT}/migrations"

if [ ! -d "$MIG_DIR" ]; then
  echo "ERROR: migrations/ directory not found at ${MIG_DIR}" >&2
  exit 2
fi

CHANGED="$(git -C "$REPO_ROOT" diff --name-only -- migrations/ || true)"
if [ -z "$CHANGED" ]; then
  echo "OK: no modified migration files in working tree."
  exit 0
fi

FAIL=0
while IFS= read -r relpath; do
  [ -f "${REPO_ROOT}/${relpath}" ] || continue
  if grep -Ein 'DROP[[:space:]]+(TABLE|COLUMN)|TRUNCATE[[:space:]]+TABLE' "${REPO_ROOT}/${relpath}"; then
    echo "BLOCKER: destructive DDL detected in ${relpath}" >&2
    FAIL=1
  fi
done <<< "$CHANGED"

exit "$FAIL"
```

### 4. Тяжёлые справочники — в `references/checklist.md`

Таблицы уровней блокировок, правила двойной записи при добавлении колонок в крупные таблицы и совместимость online DDL для разных версий СУБД убираем в `references/checklist.md`. При добавлении обычной новой таблицы модель прогонит `verify.sh` и закончит без чтения сотен строк справочника, а при опасном DDL откроет его на шаге 2.

Этот пример соблюдает все четыре рекомендации документации:
- прогрессивное раскрытие — основной файл короче 35 строк, тяжёлая справка вынесена в `references/`;
- скрипт вместо импровизации — логика проверки закреплена в `scripts/verify.sh`, модели не нужно на лету сочинять сложные regex-пайпы;
- проверяемые критерии приёмки — опора на код возврата, локальный dry-run и запрет заявлять об успехе при пропуске шага;
- без пересказа базовых знаний — не объясняем модели, что такое SQL и `git diff`, фиксируем только командные ворота качества.

### 5. Командный шаринг в монорепозитории через `.agents/skills.json`

В крупном монорепозитории общие навыки обычно держат в `tools/agents/skills/`, не копируя по каждому сервису. Подключить их можно через `.agents/skills.json`:

```json
{
  "inherits": [
    {
      "path": "../platform-standards/skills.json",
      "include_only": ["db-migration-check", "release-preflight"],
      "exclude": ["legacy-deploy"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/skills",
      "exclude": ["experimental-.*"]
    }
  ]
}
```

Ключевые правила разрешения путей из `docs/json_configs.md`:
- каталоги из `entries` сканируются **строго на один уровень вглубь** (`<entry>/<skill_name>/SKILL.md`), без рекурсии;
- `path` поддерживает абсолютные пути (`/`), домашний каталог (`~/`) и относительные пути (сначала относительно родителя dot-каталога, затем фолбэк на корень репозитория);
- при запуске в подкаталоге действуют все `.agents/skills.json` на пути от CWD до корня — после `git pull` навыки готовы к работе сразу.

### 6. Не хотите писать с нуля? Извлекайте через `/learn`

Самый быстрый способ получить качественный Skill — **сначала один раз пройти сложную задачу с агентом до конца, а потом вытащить опыт через `/learn`**.

Например, вы за полчаса отладили цепочку «сборка Docker-образа → пуш в тестовый registry → чтение логов Pod в K8s → проверка healthcheck», обойдя пару хитрых переменных окружения. Не закрывайте сессию: вызовите `/learn`, чтобы агент оформил проверенные шаги в `.agents/skills/<name>/SKILL.md` (а команды при необходимости вынес в `scripts/`). Останется лишь слегка подправить `description` и критерии приёмки — и вся команда сможет воспроизводить процесс одной фразой.

---

## 6. Пять частых ошибок при разработке Skills

1. **Слишком размытое или академичное `description`**
   Формулировка «помогает писать качественный код и чинить баги» вызывает ложные срабатывания на каждом ходу; а сухое описание без рабочих слов вроде `PR`, `diff`, `migration`, `release` модель просто не сопоставляет с запросом. **Решение**: пишите от третьего лица с 2–3 живыми сценариями запуска и явной строкой `Do not use for ...`.
2. **Один гигантский `SKILL.md` на всё**
   Когда в основной файл сваливают словарь ошибок, исторические кейсы и схемы API на 600 строк, прогрессивное раскрытие перестаёт работать. **Решение**: держите `SKILL.md` в роли оглавления и скелета шагов (желательно до 100 строк), а всё длиннее пол-экрана переносите в `references/`.
3. **Захардкоженные пути относительно CWD в скриптах**
   Скрипт `./migrations` или `./scripts/helper.py` прекрасно работает из корня, но падает с `No such file or directory`, если кто-то запустил `agy` внутри `services/order/`. **Решение**: ресурсы самого навыка ищите через `SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"`, а корень репозитория — через `git rev-parse --show-toplevel`.
4. **Описано «как делать», но не описано «как проверять» и «что делать при сбое»**
   Без явных сигналов проверки модель после частичной ошибки может решить, что «выглядит нормально», и завершить задачу. **Решение**: после каждого критичного шага фиксируйте машиночитаемую проверку (остановка при ненулевом коде, поиск маркера в логе, dry-run) и условие прерывания.
5. **Распространение связки Skill + MCP + Hooks копированием папок**
   Если рабочий процесс требует одновременно пошагового Skill, своего MCP-сервера и защитного `PreToolUse` Hook, одних `.agents/skills/` для синхронизации команды уже мало. Такие комплекты стоит упаковывать в полноценный **Plugin** — этому посвящена 9-я статья серии.

{% note warning %}
**Напоминание о границах безопасности**: как и Rules, Skills работают на уровне промпта, а не файрвола. Если скрипт удаляет ресурсы, пушит в продакшен-ветку или меняет боевую БД, недостаточно написать в `SKILL.md` «сначала спроси пользователя» — реальную жёсткую блокировку перед вызовом инструмента обеспечивает `hooks.json` из следующей статьи.
{% endnote %}

---

## Навигация по серии

- Содержание: [Практические заметки по Google Antigravity (AGY) · Содержание](/ru/2026/11/28/antigravity/antigravity-series-index/)
- Предыдущая статья: [Rules в AGY: `AGENTS.md`, `GEMINI.md` и бюджет контекста](/ru/2026/11/28/antigravity/05-rules-agents-md-and-budget/)
- Следующая статья: [Hooks в AGY: `hooks.json`, перехват событий и `overwrite`](/ru/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)
