---
title: "Кастомная строка состояния Claude Code: разбор скрипта"
date: 2026-04-17 10:00:00
updated: 2026-04-17 10:00:00
tags:
  - Claude Code
  - Hooks и автоматизация
categories:
  - ИИ-инструменты
series: claude-code-advanced
series_index: 9
description: "Кастомный статусбар для Claude Code в реальном времени: Git-статус, расход контекста, скорость токенов и попадания в кэш. Полный скрипт и разбор граблей."
cover: /img/covers/claude-practice.webp
---

В длинных сессиях Claude Code раздражают две вещи: контекст незаметно упирается в лимит и сжимается с потерей важных деталей, либо в Git висят незакоммиченные правки, а агент спокойно работает поверх грязного рабочего дерева.

Стандартный статусбар показывает только имя модели и процент контекста. Ни статуса Git, ни скорости расхода токенов, ни процента попаданий в кэш — а в долгих задачах эти метрики критически нужны.

К счастью, Claude Code поддерживает кастомную строку состояния: достаточно положить скрипт в нужное место, и он будет обновляться каждые 5 секунд. Ниже — моя готовая реализация, ключевые инженерные решения и грабли, на которые я наткнулся.

<!-- more -->

---

## Как это выглядит

Две строки с максимальной информативностью:

```text
[GLM-5.1 Opus] my-project (main) +2 ~3 ?1 📌1 | 5m 12s | +156 -23
⚡ ██████████████░░░░░░ 47% [200K] [ОК] ⚡2.3k/m | 📦85% | ⏳12%
```

| Строка | Состав | На какой вопрос отвечает |
|---|------|------------|
| Первая | Модель · репозиторий (ветка) staged/modified/untracked/stash · длительность · diff +/- | «Где я и сколько уже поменял?» |
| Вторая | Эмодзи · RGB-шкала % [размер] · статус · скорость токенов · попадания в кэш · ожидание API | «Сколько ещё протянет и где тормозит?» |

---

## Установка

**Шаг 1**: сохраните скрипт в `~/.claude/statusline.sh` и сделайте его исполняемым:

```bash
chmod +x ~/.claude/statusline.sh
```

**Шаг 2**: добавьте секцию в `~/.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "~/.claude/statusline.sh",
    "refreshInterval": 5
  }
}
```

Перезапустите Claude Code, чтобы настройки применились. Для парсинга JSON скрипту нужен `jq` (установка: `sudo apt install jq -y`).

---

## Полный скрипт

```bash
#!/bin/bash
# Скрипт строки состояния для Claude Code
# Зависимость: jq

# --- Чтение JSON и извлечение всех полей за один вызов ---
# Разделитель SOH (\x01), а не tab: bash read схлопывает смежные пробелы и теряет пустые поля
input=$(cat)
IFS=$'\001' read -r model session_id session_name cwd used ctx_size \
    input_tokens output_tokens cache_creation cache_read \
    duration_ms api_duration_ms lines_add lines_del <<< \
    "$(echo "$input" | jq -j '[
        .model.display_name // "Unknown",
        .session_id // "default",
        .session_name // "",
        .workspace.current_dir // .cwd // "",
        .context_window.used_percentage // "",
        .context_window.context_window_size // 0,
        .context_window.total_input_tokens // 0,
        .context_window.total_output_tokens // 0,
        .context_window.current_usage.cache_creation_input_tokens // 0,
        .context_window.current_usage.cache_read_input_tokens // 0,
        .cost.total_duration_ms // 0,
        .cost.total_api_duration_ms // 0,
        .cost.total_lines_added // 0,
        .cost.total_lines_removed // 0
    ] | join("\u0001")')"

# --- Определение слота модели по настройкам ---
model_id=$(echo "$input" | jq -r '.model.id // ""')
_haiku=$(jq -r '.env.ANTHROPIC_DEFAULT_HAIKU_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
_sonnet=$(jq -r '.env.ANTHROPIC_DEFAULT_SONNET_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
_opus=$(jq -r '.env.ANTHROPIC_DEFAULT_OPUS_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
slot=""
[ "$model_id" = "$_opus" ] && slot="Opus"
[ "$model_id" = "$_sonnet" ] && [ "$model_id" != "$_opus" ] && slot="Sonnet"
[ "$model_id" = "$_haiku" ] && slot="Haiku"

# --- Определение ANSI-цветов ---
CYAN='\033[36m'; GREEN='\033[32m'; YELLOW='\033[33m'; RED='\033[31m'
MAGENTA='\033[35m'; BOLD='\033[1m'; DIM='\033[2m'; RESET='\033[0m'

# --- Автоочистка временных файлов (с вероятностью 1%, чтобы не дергать find каждый раз) ---
[ $(( RANDOM % 100 )) -eq 0 ] && find /tmp -maxdepth 1 -name 'claude_statusline_*' -mtime +1 -delete 2>/dev/null

# --- Длительность сессии ---
if [ "$duration_ms" -gt 0 ]; then
    total_sec=$((duration_ms / 1000))
    hrs=$((total_sec / 3600)); mins=$(( (total_sec % 3600) / 60 )); secs=$((total_sec % 60))
    [ "$hrs" -gt 0 ] && time_str="${hrs}h ${mins}m" || time_str="${mins}m ${secs}s"
else
    time_str="0m 0s"
fi

# --- Скорость расхода токенов ---
total_tokens=$((input_tokens + output_tokens))
token_speed=0
[ "$duration_ms" -gt 0 ] && duration_sec=$((duration_ms / 1000))
[ "${duration_sec:-0}" -gt 0 ] && token_speed=$(( total_tokens * 60 / duration_sec ))
if [ "$token_speed" -ge 1000 ]; then
    speed_str="$((token_speed / 1000)).$(( (token_speed % 1000) / 100 ))k/m"
else
    speed_str="${token_speed}/m"
fi

# --- Попадания в кэш (накопительный расчёт за всю сессию) ---
# Отслеживаем смену total_tokens как признак нового запроса и суммируем счётчики кэша
CACHE_ACC_FILE="/tmp/claude_statusline_cache_${session_id}"
if [ -f "$CACHE_ACC_FILE" ]; then
    IFS='|' read -r acc_read acc_creation last_total < "$CACHE_ACC_FILE"
else
    acc_read=0; acc_creation=0; last_total=0
fi
if [ "$total_tokens" != "$last_total" ] && [ "$total_tokens" -gt 0 ]; then
    acc_read=$((acc_read + cache_read))
    acc_creation=$((acc_creation + cache_creation))
    printf '%s|%s|%s' "$acc_read" "$acc_creation" "$total_tokens" > "$CACHE_ACC_FILE"
fi
cache_total=$((acc_read + acc_creation))
[ "$cache_total" -gt 0 ] && cache_hit=$((acc_read * 100 / cache_total)) || cache_hit=-1

# --- Доля времени ожидания API ---
[ "$duration_ms" -gt 0 ] && api_pct=$((api_duration_ms * 100 / duration_ms)) || api_pct=0

# --- Метка размера контекстного окна ---
if [ "$ctx_size" -ge 1000000 ]; then ctx_label="1M"
elif [ "$ctx_size" -ge 1000 ]; then ctx_label="$((ctx_size / 1000))K"
else ctx_label=""; fi

# --- Статус Git (кэш на 5 секунд) ---
CACHE_FILE="/tmp/claude_statusline_git_${session_id}"
CACHE_TTL=5
if [ -f "$CACHE_FILE" ]; then
    cache_age=$(( $(date +%s) - $(stat -c %Y "$CACHE_FILE" 2>/dev/null || echo 0) ))
else
    cache_age=$((CACHE_TTL + 1))
fi
if [ "$cache_age" -gt "$CACHE_TTL" ]; then
    branch="" repo="" remote_url="" staged=0 modified=0 stash=0 diff_add=0 diff_del=0 untracked=0
    if [ -n "$cwd" ]; then
        branch=$(git -C "$cwd" --no-optional-locks symbolic-ref --short HEAD 2>/dev/null)
        repo=$(basename "$(git -C "$cwd" --no-optional-locks rev-parse --show-toplevel 2>/dev/null)" 2>/dev/null)
        staged=$(git -C "$cwd" --no-optional-locks diff --cached --numstat 2>/dev/null | wc -l | tr -d ' ')
        modified=$(git -C "$cwd" --no-optional-locks diff --numstat 2>/dev/null | wc -l | tr -d ' ')
        stash=$(git -C "$cwd" --no-optional-locks stash list 2>/dev/null | wc -l | tr -d ' ')
        untracked=$(git -C "$cwd" --no-optional-locks ls-files --others --exclude-standard 2>/dev/null | wc -l | tr -d ' ')
        remote_url=$(git -C "$cwd" --no-optional-locks remote get-url origin 2>/dev/null \
            | sed -E 's|git@([^:]+):(.+)\.git$|https://\1/\2|; s|\.git$||')
        # Суммарный diff (staged + unstaged) за один проход awk
        diff_stats=$( ( git -C "$cwd" --no-optional-locks diff --cached --numstat 2>/dev/null; \
                        git -C "$cwd" --no-optional-locks diff --numstat 2>/dev/null ) | \
                      awk '{add+=$1; del+=$2} END {print add+0"|"del+0}' )
        diff_add=$(echo "$diff_stats" | cut -d'|' -f1)
        diff_del=$(echo "$diff_stats" | cut -d'|' -f2)
    fi
    printf '%s' "${branch}|${repo}|${remote_url}|${staged}|${modified}|${stash}|${diff_add}|${diff_del}|${untracked}" > "$CACHE_FILE" 2>/dev/null
else
    cache_line=$(cat "$CACHE_FILE" 2>/dev/null)
    branch=$(echo "$cache_line" | cut -d'|' -f1)
    repo=$(echo "$cache_line" | cut -d'|' -f2)
    remote_url=$(echo "$cache_line" | cut -d'|' -f3)
    staged=$(echo "$cache_line" | cut -d'|' -f4)
    modified=$(echo "$cache_line" | cut -d'|' -f5)
    stash=$(echo "$cache_line" | cut -d'|' -f6)
    diff_add=$(echo "$cache_line" | cut -d'|' -f7)
    diff_del=$(echo "$cache_line" | cut -d'|' -f8)
    untracked=$(echo "$cache_line" | cut -d'|' -f9)
fi

# --- Строка 1: модель + Git + длительность + объём правок ---
if [ -n "$slot" ]; then
    line1="${BOLD}[${model} ${DIM}${slot}${RESET}${BOLD}]${RESET}"
else
    line1="${BOLD}[${model}]${RESET}"
fi
if [ -n "$repo" ]; then
    if [ -n "$remote_url" ]; then
        repo_part=$(printf '\e]8;;%s\a%s\e]8;;\a' "$remote_url" "$repo")
        line1="${line1} ${BOLD}${repo_part}${RESET}"
    else
        line1="${line1} ${BOLD}${repo}${RESET}"
    fi
fi
[ -n "$branch" ] && line1="${line1} ${CYAN}(${branch})${RESET}"
git_status=""
[ "${staged:-0}" -gt 0 ] && git_status="${GREEN}+${staged}${RESET}"
[ "${modified:-0}" -gt 0 ] && git_status="${git_status}${git_status:+ }${YELLOW}~${modified}${RESET}"
[ "${untracked:-0}" -gt 0 ] && git_status="${git_status}${git_status:+ }${MAGENTA}?${untracked}${RESET}"
[ -n "$git_status" ] && line1="${line1} ${git_status}"
[ "${stash:-0}" -gt 0 ] && line1="${line1} ${YELLOW}📌${stash}${RESET}"
line1="${line1} ${DIM}|${RESET}"
[ -n "$session_name" ] && line1="${line1} ${MAGENTA}${session_name}${RESET} ${DIM}|${RESET}"
line1="${line1} ${time_str} ${DIM}|${RESET}"
line1="${line1} ${GREEN}+${diff_add}${RESET} ${RED}-${diff_del}${RESET}"

# --- Строка 2: шкала прогресса + метрики + предупреждения ---
BAR_WIDTH=20
if [ -n "$used" ]; then
    used_int=$(printf '%.0f' "$used")
    filled=$(( (used_int * BAR_WIDTH + 50) / 100 ))
    bar=""
    for (( i=0; i<BAR_WIDTH; i++ )); do
        pos=$(( i * 100 / (BAR_WIDTH - 1) ))
        if [ "$pos" -le 50 ]; then
            r=$(( 220 * pos / 50 )); g=200; b=$(( 80 - 80 * pos / 50 ))
        else
            adj=$(( pos - 50 )); r=220; g=$(( 200 - 160 * adj / 50 )); b=$(( 20 * adj / 50 ))
        fi
        if [ "$i" -lt "$filled" ]; then
            bar="${bar}\033[38;2;${r};${g};${b}m█"
        else
            bar="${bar}\033[38;2;60;60;60m░"
        fi
    done
    bar="${bar}${RESET}"

    if [ "$used_int" -ge 84 ]; then emoji="🚨"
    elif [ "$used_int" -ge 60 ]; then emoji="🔥"
    elif [ "$used_int" -ge 20 ]; then emoji="⚡"
    else emoji="🟢"; fi

    if [ "$used_int" -ge 84 ]; then pct_color="$RED"
    elif [ "$used_int" -ge 60 ]; then pct_color="$YELLOW"
    else pct_color="$GREEN"; fi

    [ -n "$ctx_label" ] && size_part=" ${DIM}[${ctx_label}]${RESET}" || size_part=""
    [ "$token_speed" -gt 0 ] && speed_part=" ${DIM}|${RESET} ⚡${speed_str}" || speed_part=""

    if [ "$cache_hit" -ge 0 ]; then
        if [ "$cache_hit" -ge 80 ]; then cache_color="$GREEN"
        elif [ "$cache_hit" -ge 50 ]; then cache_color="$YELLOW"
        else cache_color="$RED"; fi
        cache_part=" ${DIM}|${RESET} 📦${cache_color}${cache_hit}%${RESET}"
    else cache_part=""; fi

    if [ "$api_pct" -ge 60 ]; then api_part=" ${DIM}|${RESET} ⏳${RED}${api_pct}%${RESET}"
    elif [ "$api_pct" -ge 30 ]; then api_part=" ${DIM}|${RESET} ⏳${YELLOW}${api_pct}%${RESET}"
    else api_part=" ${DIM}|${RESET} ⏳${GREEN}${api_pct}%${RESET}"; fi

    if [ "$used_int" -ge 84 ]; then
        warn="${RED}[Критично → срочно /compact: сохрани прогресс и решения]${RESET}"
    elif [ "$used_int" -ge 75 ]; then
        warn="${YELLOW}[Высоко → /compact: сохрани прогресс и ключевые решения]${RESET}"
    elif [ "$used_int" -ge 60 ]; then
        warn="${YELLOW}[Выше нормы → /compact: сохрани прогресс и решения]${RESET}"
    else
        warn="${GREEN}[ОК]${RESET}"
    fi

    line2="${emoji} ${bar} ${pct_color}${used_int}%${RESET}${size_part} ${warn}${speed_part}${cache_part}${api_part}"
else
    line2="🟢 \033[38;2;60;60;60m░░░░░░░░░░░░░░░░░░░░${RESET} --% ${GREEN}[ОК]${RESET}"
fi

printf '%b\n' "$line1"
printf '%b\n' "$line2"
```

---

## Инженерные решения и грабли

### Вызовы `jq`: с 15 до 1

В первой версии я вытаскивал каждое поле отдельным вызовом `jq -r` — по 15 новых процессов каждые 5 секунд. В статусбаре такая задержка сразу ощущается.

Переход на `join("\u0001")` позволил забрать все поля за один вызов, используя управляющий символ SOH (`\x01`) как разделитель. Почему не табуляция? Потому что `read` в bash схлопывает последовательные пробельные символы: стоит одному полю оказаться пустым, как все следующие переменные сдвигаются. А `\x01` в обычных JSON-значениях не встречается.

### Конфликт блокировок Git: `--no-optional-locks`

Этот флаг появился только после реального сбоя. Без него статусбар каждые 5 секунд запускал `git diff` и периодически попадал в момент `git add` или `git commit`, из-за чего Git-команды Claude Code падали с ошибкой `index.lock file exists`.

Флаг `--no-optional-locks` сообщает Git: «Я только читаю, индекс не трогаю — блокировку ставить не нужно». После добавления флага конфликты исчезли полностью.

### Попадания в кэш: не то, чем кажутся

Поля `cache_read_input_tokens` и `cache_creation_input_tokens`, которые передаёт Claude Code, отражают только **последний API-вызов**, а не итог за всю сессию. Если считать процент напрямую по ним, цифра будет прыгать каждые 5 секунд и не даст никакой картины.

Решение простое: складывать дельту во временный файл каждый раз, когда меняется `total_tokens` (признак нового запроса). Тогда метрика отражает накопительную эффективность кэша за всю сессию.

### Кликабельные ссылки: протокол OSC 8

Чтобы по имени репозитория можно было перейти на GitHub через Ctrl+Click, используется терминальный протокол гиперссылок OSC 8:

```bash
printf '\e]8;;https://github.com/user/repo\auser/repo\e]8;;\a'
```

Синтаксис — `\e]8;;URL\aTEXT\e]8;;\a`. Его поддерживают iTerm2, Windows Terminal и встроенный терминал VS Code. В терминалах без поддержки OSC 8 просто выведется обычный текст, ничего не сломается.

### Очистка временных файлов

Кэш Git и накопитель статистики кэша пишутся в `/tmp` и со временем копятся. Гонять `find /tmp -delete` на каждом обновлении накладно, поэтому очистка запускается вероятностно: `RANDOM % 100` даёт 1% шанс срабатывания — нагрузка почти нулевая, а `/tmp` не разрастается бесконечно.

---

## Итоги

| Индикатор | Что показывает | На что обращать внимание |
|------|------|------|
| Git staged/modified/untracked/stash | Состояние рабочего дерева | Видно, если забыли закоммитить правки или лишние файлы |
| Шкала контекста | Запас окна | Выше 60% стоит сжать, выше 84% `/compact` обязателен |
| Скорость токенов | Темп расхода | Резкий скачок часто говорит о зацикливании |
| Попадания в кэш | Эффективность кэша промптов | Ниже 50% — кэш промахивается, расходы растут |
| Доля ожидания API | Узкое место по времени | Выше 60% — большую часть времени вы просто ждёте ответ API |

Скрипт легко доработать под себя: например, вывести статус MCP-серверов или активный Skill. Claude Code передаёт в stdin богатый JSON — достаточно один раз посмотреть на `echo "$input" | jq .`, чтобы увидеть все доступные поля.

---

## Навигация по серии

- Оглавление: [Claude Code в продакшене · Оглавление](/ru/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Предыдущая статья: [Полный рабочий процесс ведения блога с Claude Code](/ru/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)
- Следующая статья: [Защищаем рабочий процесс Claude Code с помощью Hooks](/ru/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/)
