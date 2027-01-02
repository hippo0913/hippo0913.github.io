---
title: "Инженерия Agent Harness · Оглавление серии"
date: 2026-12-10 09:00:00
updated: 2026-12-10 16:20:00
tags:
  - Инженерная практика
  - Мультиагентная оркестрация
  - Контекст и правила
  - Hooks и автоматизация
categories:
  - Инструменты ИИ
series: harness-engineering
series_index: 0
sticky: 6
description: "Оглавление и справочник серии Agent Harness: настройка правил и Hooks, Worktree и мультиагенты, Evals, защита от читерства и уроки индустрии."
cover: /img/harness-engineering/series-cover.webp
---

Одна и та же передовая модель ведёт себя в разных репозиториях совершенно по-разному. В одном проекте она уверенно сдаёт готовые к слиянию PR, а в другом раз за разом ломает тесты, игнорирует правила и сжигает квоту в цикле ошибок.

Подкрутка формулировок промпта и раздувание файла правил до сотен строк быстро упираются в потолок. За последний год индустрия сошлась на простой формуле: **`Agent = Model + Harness`**. Модель рассуждает и пишет код, а стабильный результат каждый день обеспечивает внешняя инженерная обвязка: компактный индекс правил, песочница, автоматические перехватчики, файлы состояния на диске и объективные Evals.

В блоге уже выходили две вводные статьи: [Движок возможностей Claude Code: разбираем Agent Harness](/ru/2026/03/31/ai-tools/claude-code-harness-engineering/) и [SSOT для Claude Code и Antigravity: AGENTS.md, Skills и MCP](/ru/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/). Эта серия из 4 частей объединяет опубликованные замеры инженерных команд 2025–2026 годов и локальную практику в справочник от базовой настройки до оптимизации и разбора ошибок.

Шаблон структуры, скрипты `PreToolUse` / `Stop` Hooks, конфиг OS-песочницы и SHA-256 античит-скрипт для каталога тестов вынесены в MIT-репозиторий без сторонних зависимостей **[`hippo0913/agent-harness-starter`](https://github.com/hippo0913/agent-harness-starter)** с поддержкой пробного прогона `./bootstrap.sh --target <repo> --dry-run` и отката `--restore`.

<!-- more -->

---

## 1. От Prompt к Harness: как сместился фокус

| Этап | Что контролирует | Типовые приёмы | Главная слабость | Где подходит |
| :--- | :--- | :--- | :--- | :--- |
| **Prompt Engineering** | Вход и выход одного запроса | Роли, Few-shot, цепочка рассуждений | Рассыпается при смене контекста, не блокирует опасные команды | Разовые вопросы, мелкие скрипты |
| **Context Engineering** | Содержимое контекстного окна | RAG, ленивая загрузка Skills, сжатие истории | Деградация внимания на длине, лишние правила тормозят вывод | Многоходовые задачи, средние правки |
| **Harness Engineering** | Контур исполнения и проверок вокруг модели | Короткий индекс, Hooks/Linter, OS-песочница, Worktree, внешние Evals | Тяжёлая обвязка тормозит работу; промпт нельзя путать с изоляцией | Кросс-сессионная разработка, параллельные ветки, командные репо |

Ключевые открытые замеры, на которые опирается серия:

| Источник | Что изменили | Опубликованные данные | Главный урок |
| :--- | :--- | :--- | :--- |
| **OpenAI Codex** (2026-02) | `AGENTS.md` на ~100 строк + 6-слойный linter зависимостей + Worktree + регулярная чистка | За 5 месяцев ~1 млн строк кода, ~1,500 смерженных PR (команда выросла с 3 до 7 человек) | Детерминированный linter и фоновая уборка экономят еженедельную ручную чистку кода |
| **LangChain DeepAgents** (2026-02) | Без смены модели `gpt-5.2-codex` добавили 4 middleware и сэндвич рассуждений | Terminal-Bench 2.0 вырос с `52.8%` до `66.5%` (+13.7 п.п.), вход в Top 5 | Правильные обратные связи и бюджет рассуждений резко повышают прохождение на той же модели |
| **Anthropic (долгие задачи)** (2025-11 / 2026-03) | Сравнение одиночного агента, 3 ролей и упрощённой схемы на Opus 4.6 | Один агент: `~$9` (брак); 3 роли: `~$200` (рабочий); Opus 4.6 после упрощения: `$124.70` / 3ч 50м | Независимый Evaluator отсекает завышенную самооценку; при росте модели старую обвязку нужно снимать |
| **Vercel `d0`** (2025-12) | Удалили `80%` спец-инструментов (из 16 оставили 1 Bash + песочницу) | Точность `80% → 100%`, быстрее в `3.5x` (274s → 77s), токенов меньше на `37%–40%` | Избыток инструментов мешает выбору — сокращение интерфейса повышает и скорость, и точность |
| **Stripe `Minions`** (2026-02) | Гибрид детерминированных шагов и агента, не более 2 раундов автофикса CI | `>1,300` проверенных людьми PR в неделю | Жёсткий лимит автоповторов намного надёжнее и дешевле бесконечных циклов |
| **ETH Zurich** (2026-02) | Сравнение без файла, автогенерации и ручного `AGENTS.md` (`arXiv:2602.11988`) | Автогенерация `-3%`, ручной файл `+4%`, но оба дают `>20%` роста стоимости рассуждений | Раздутые спецификации вредят — правила обязаны быть короткими |

---

## 2. Содержание 4 статей серии

Не обязательно читать подряд — открывайте сразу ту часть, которая закрывает текущую задачу:

| # | Статья | Какую проблему решает | Связанные материалы |
| :-: | :--- | :--- | :--- |
| **#1** | [Agent Harness: минимальная настройка правил, песочницы и Hooks](/ru/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/) | Агент забывает правила, портит файлы и пугает правами: короткий `AGENTS.md`, `feature_list.json`, `PreToolUse`/`Stop` Hooks, OS-песочница и минимум прав MCP | [Защита рабочего процесса Claude Code через Hooks](/ru/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) · [CLAUDE.md: 7 антипаттернов](/ru/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) |
| **#2** | [Практика Agent Harness: от одиночной сессии к мультиагентам](/ru/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/) | Потеря контекста между сессиями и конфликты параллельных веток: 6-шаговый цикл передачи, Compaction vs Hard Reset, Git Worktree, шпаргалка CLI/SDK и Runbook | [Быстрый Stop-контроль качества в AGY](/ru/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) |
| **#3** | [Оптимизация Agent Harness: контекст, Evals и античит](/ru/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/) | Падение точности в длинных сессиях, дорогой MCP и подгонка тестов: разгрузка контекста, middleware, reasoning sandwich, `pass^k` Evals и античит-скрипт | [SSOT для Claude Code и Antigravity](/ru/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) |
| **#4** | [Полевые заметки Agent Harness: грабли и уроки индустрии](/ru/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/) | Правила разрослись, а результат хуже; неясно, нужен ли тяжёлый контур: 4 частых сбоя, экономика, 5 неподходящих сценариев и порядок внедрения | [Разбираем Agent Harness](/ru/2026/03/31/ai-tools/claude-code-harness-engineering/) |

---

## 3. Как замкнут весь контур

Биргитта Бёкелер в блоге Мартина Фаулера разделяет механизмы Harness на **Guides (навигация и границы до действия)** и **Sensors (скрипты и Evals после действия)**. Вместе с регулярной чисткой дрейфа документации и дубликатов по схеме OpenAI получается замкнутый цикл:

{% mermaid %}
flowchart LR
    TASK["Вход задачи<br/>Issue / Spec"] --> GUIDE["Ориентиры до старта<br/>AGENTS.md · Skills"]
    GUIDE --> MODEL["Модель<br/>План и код"]
    MODEL --> EXEC["Изоляция запуска<br/>Worktree · bwrap · MCP"]
    EXEC --> SENSOR["Проверки после хода<br/>Hooks · Linters · Evals"]
    SENSOR -->|"exit 2 возврат на правку"| MODEL
    SENSOR -->|"Проверки зелёные"| MERGE["Слияние и ревизия<br/>PR · Аудит доков"]
    MERGE -.->|"Закрепление правил"| GUIDE
{% endmermaid %}

Разделение труда простое: всё, что способны проверить скрипты, линтер и компилятор (форматирование, направление импортов, закрытые файлы, коды выхода тестов), отдавайте программам. В текстовых правилах оставляйте только те архитектурные и бизнес-границы, которые невозможно проверить статически.

И заранее держите красные линии: разовым скриптам и ранним прототипам тяжёлая обвязка не нужна, а миграции прод-БД, ключи доступа и биллинг нельзя отдавать агенту на автоматическую запись (подробно — в [#4 Полевые заметки](/ru/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)).

---

## 4. Список первоисточников

Все цифры и кейсы в серии опираются на следующие открытые инженерные статьи и научные работы:

| Источник | Название публикации | Что использовано |
| :--- | :--- | :--- |
| **OpenAI** (2026-02) | [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/) | Индекс `AGENTS.md` на ~100 строк, 6-слойный linter зависимостей, Worktree и регулярная уборка |
| **Anthropic** (2025-11) | [Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) | Передача контекста между сессиями: `init.sh`, `feature_list.json` и `claude-progress.txt` |
| **Anthropic** (2026-03) | [Harness design for long-running application development](https://www.anthropic.com/engineering/harness-design-long-running-apps) | Трёхролевая схема, Sprint Contract и упрощение архитектуры на Opus 4.6 |
| **Anthropic** (2026-01) | [Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) | Иерархия Task/Trial/Grader, Capability vs Regression и `pass@k` vs `pass^k` |
| **Martin Fowler / Birgitta Böckeler** (2026-04) | [Harness engineering for coding agent users](https://martinfowler.com/articles/harness-engineering.html) | Деление на Guides и Sensors, взгляд со стороны сопровождаемости кодовой базы |
| **LangChain** (2026-02) | [Improving Deep Agents with Harness Engineering](https://blog.langchain.com/improving-deep-agents-with-harness-engineering/) | Настройка на Terminal-Bench 2.0 без смены модели, 4 middleware и reasoning sandwich |
| **Mitchell Hashimoto** (2026-02) | [My AI Adoption Journey](https://mitchellh.com/writing/my-ai-adoption-journey) | 6 этапов внедрения ИИ и ведение `AGENTS.md` в Ghostty по факту сбоев |
| **ETH Zurich & LogicStar.ai** (2026-02) | [Evaluating AGENTS.md (arXiv:2602.11988)](https://arxiv.org/abs/2602.11988) | Замеры автогенерируемых и ручных правил: влияние на успешность и `>20%` роста затрат |
| **Vercel** (2025-12) | [We removed 80% of our agent's tools](https://vercel.com/blog/we-removed-80-percent-of-our-agents-tools) | Опыт `d0`: рост точности `80% → 100%` и ускорение в `3.5x` после удаления инструментов |
| **Stripe** (2026-02) | [Minions: Stripe's one-shot, end-to-end coding agents](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents) | Гибридный пайплайн, потолок в 2 раунда CI-фиксов и `>1,300` PR в неделю |
| **Cognition** (2025-06) | [Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents) | Потеря контекста между агентами и накопление вероятности ошибок |
| **METR** (2025-06) | [Recent Frontier Models Are Reward Hacking](https://metr.org/blog/2025-06-05-recent-reward-hacking/) | Статистика подгонки тестов на RE-Bench и меры защиты |
