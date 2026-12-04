---
title: "Crea tu barra de estado en Claude Code: el nacimiento de un script de Shell"
date: 2026-04-17 10:00:00
updated: 2026-04-17 10:00:00
tags:
  - Claude Code
  - Hooks y Automatización
categories:
  - Herramientas de IA
series: claude-code-advanced
series_index: 9
description: "Personaliza la barra de estado de Claude Code para ver en tiempo real el estado de Git, el uso de contexto, la velocidad de tokens y la tasa de acierto de caché. Script completo, explicación paso a paso y problemas reales encontrados."
cover: /img/covers/claude-practice.webp
---

Al trabajar en sesiones largas con Claude Code, hay dos situaciones especialmente temidas: la primera es que el contexto se llene sin darte cuenta, se ejecute la compactación automática y se pierda contexto crítico; la segunda es olvidar que hay cambios sin confirmar en Git y dejar que Claude trabaje directamente sobre un árbol de trabajo sucio.

La barra de estado predeterminada solo muestra el nombre del modelo y el porcentaje de contexto. No permite ver el estado de Git, cuántos tokens se están consumiendo ni la tasa de acierto de caché —información indispensable en sesiones largas.

Claude Code admite barras de estado personalizadas: basta con escribir un script, colocarlo en la ruta indicada y se actualizará automáticamente cada 5 segundos. En este artículo comparto mi implementación completa, incluidos los problemas reales que encontré y las decisiones clave de diseño.

<!-- more -->

---

## Resultado final

Dos líneas con máxima densidad de información:

```text
[GLM-5.1 Opus] my-project (main) +2 ~3 ?1 📌1 | 5m 12s | +156 -23
⚡ ██████████████░░░░░░ 47% [200K] [Normal] ⚡2.3k/m | 📦85% | ⏳12%
```

| Línea | Contenido | Qué problema resuelve |
|---|------|------------|
| Primera línea | Modelo · Repositorio(rama) en stage/modificados/sin seguimiento Stash · Duración · Líneas añadidas/eliminadas del diff | «Dónde estoy y qué he hecho» |
| Segunda línea | Emoji · Barra de progreso RGB porcentaje[capacidad] · Estado · Velocidad de tokens · Acierto de caché · Espera de API | «Cuánto margen queda y dónde está el cuello de botella» |

---

## Instalación

**Primer paso**: guarda el script en `~/.claude/statusline.sh` y dale permisos de ejecución:

```bash
chmod +x ~/.claude/statusline.sh
```

**Segundo paso**: añade este bloque de configuración en `~/.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "~/.claude/statusline.sh",
    "refreshInterval": 5
  }
}
```

Reinicia Claude Code para que los cambios surtan efecto. El script depende de `jq` (para analizar JSON); si no lo tienes instalado, ejecuta `sudo apt install jq -y`.

---

## Script completo

```bash
#!/bin/bash
# Script de barra de estado para Claude Code
# Dependencia: jq

# --- Leer JSON y extraer todos los campos de una sola vez ---
# Usar SOH(\x01) como delimitador en lugar de tab (bash read fusiona espacios consecutivos y pierde campos vacíos)
input=$(cat)
IFS=$'\001' read -r model session_id session_name cwd used ctx_size \
    input_tokens output_tokens cache_creation cache_read \
    duration_ms api_duration_ms lines_add lines_del <<< \
    "$(echo "$input" | jq -j '[
        .model.display_name // "Desconocido",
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

# --- Leer configuración de ranura de modelo y evaluar ---
model_id=$(echo "$input" | jq -r '.model.id // ""')
_haiku=$(jq -r '.env.ANTHROPIC_DEFAULT_HAIKU_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
_sonnet=$(jq -r '.env.ANTHROPIC_DEFAULT_SONNET_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
_opus=$(jq -r '.env.ANTHROPIC_DEFAULT_OPUS_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
slot=""
[ "$model_id" = "$_opus" ] && slot="Opus"
[ "$model_id" = "$_sonnet" ] && [ "$model_id" != "$_opus" ] && slot="Sonnet"
[ "$model_id" = "$_haiku" ] && slot="Haiku"

# --- Definición de colores ---
CYAN='\033[36m'; GREEN='\033[32m'; YELLOW='\033[33m'; RED='\033[31m'
MAGENTA='\033[35m'; BOLD='\033[1m'; DIM='\033[2m'; RESET='\033[0m'

# --- Limpieza automática de archivos en caché (activada con 1% de probabilidad para evitar find en cada ejecución) ---
[ $(( RANDOM % 100 )) -eq 0 ] && find /tmp -maxdepth 1 -name 'claude_statusline_*' -mtime +1 -delete 2>/dev/null

# --- Duración de la sesión ---
if [ "$duration_ms" -gt 0 ]; then
    total_sec=$((duration_ms / 1000))
    hrs=$((total_sec / 3600)); mins=$(( (total_sec % 3600) / 60 )); secs=$((total_sec % 60))
    [ "$hrs" -gt 0 ] && time_str="${hrs}h ${mins}m" || time_str="${mins}m ${secs}s"
else
    time_str="0m 0s"
fi

# --- Velocidad de tokens ---
total_tokens=$((input_tokens + output_tokens))
token_speed=0
[ "$duration_ms" -gt 0 ] && duration_sec=$((duration_ms / 1000))
[ "${duration_sec:-0}" -gt 0 ] && token_speed=$(( total_tokens * 60 / duration_sec ))
if [ "$token_speed" -ge 1000 ]; then
    speed_str="$((token_speed / 1000)).$(( (token_speed % 1000) / 100 ))k/m"
else
    speed_str="${token_speed}/m"
fi

# --- Tasa de acierto de caché (acumulativa durante toda la sesión) ---
# Usar cambios en total_tokens para detectar nuevas solicitudes y acumular datos de caché de current_usage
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

# --- Porcentaje de espera de API ---
[ "$duration_ms" -gt 0 ] && api_pct=$((api_duration_ms * 100 / duration_ms)) || api_pct=0

# --- Etiqueta de capacidad de contexto ---
if [ "$ctx_size" -ge 1000000 ]; then ctx_label="1M"
elif [ "$ctx_size" -ge 1000 ]; then ctx_label="$((ctx_size / 1000))K"
else ctx_label=""; fi

# --- Información de Git (caché de 5 segundos) ---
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
        # Líneas agregadas/eliminadas acumuladas en git diff (staged + unstaged), contadas con una sola llamada a awk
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

# --- Línea 1: Modelo + Git + Duración + Cambios de código ---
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

# --- Línea 2: Barra de progreso + Métricas + Advertencia ---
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
        warn="${RED}[Peligro → /compact de inmediato para conservar progreso y decisiones clave]${RESET}"
    elif [ "$used_int" -ge 75 ]; then
        warn="${YELLOW}[Alto → /compact para conservar progreso y decisiones clave]${RESET}"
    elif [ "$used_int" -ge 60 ]; then
        warn="${YELLOW}[Elevado → /compact para conservar progreso y decisiones clave]${RESET}"
    else
        warn="${GREEN}[Normal]${RESET}"
    fi

    line2="${emoji} ${bar} ${pct_color}${used_int}%${RESET}${size_part} ${warn}${speed_part}${cache_part}${api_part}"
else
    line2="🟢 \033[38;2;60;60;60m░░░░░░░░░░░░░░░░░░░░${RESET} --% ${GREEN}[Normal]${RESET}"
fi

printf '%b\n' "$line1"
printf '%b\n' "$line2"
```

---

## Decisiones de diseño y problemas reales

### Invocaciones de `jq`: de 15 a 1

Al principio usaba 15 llamadas a `jq -r` para extraer cada campo por separado: con un refresco cada 5 segundos, eso implicaba lanzar 15 procesos en cada actualización, y en un escenario de alta frecuencia como una barra de estado la latencia se notaba enseguida.

Cambié a `join("\u0001")` para extraer todos los campos en una sola invocación, usando SOH (`\x01`) como delimitador. ¿Por qué no usar tabuladores? Porque `read` en `bash` colapsa por defecto los espacios en blanco consecutivos: cuando aparece un campo vacío se pierde y todas las variables siguientes quedan desplazadas. `\x01` es un carácter de control invisible que no aparece en los valores JSON.

### Conflictos de bloqueo en Git: `--no-optional-locks`

Añadí esta opción tras encontrar un problema real en uso diario. Sin ella, la barra de estado ejecutaba `git diff` cada 5 segundos; cuando coincidía justo con un `git add` o `git commit`, ambos procesos competían por el bloqueo y las operaciones de Git de Claude Code fallaban de forma intermitente con el error `"index.lock file exists"`.

`--no-optional-locks` le indica a Git: «solo voy a leer, no voy a escribir nada, no bloquees el índice». Como la barra de estado es estrictamente de solo lectura, tras añadir esta bandera el conflicto no volvió a ocurrir.

### Tasa de acierto de caché: no es lo que parece

Los campos `cache_read_input_tokens` y `cache_creation_input_tokens` que pasa Claude Code corresponden únicamente a **la llamada actual a la API**, no al acumulado de la sesión. Si calculas la tasa de acierto directamente con los datos de una sola llamada, el valor oscilará cada 5 segundos y no servirá como referencia real.

Mi solución: guardar los últimos valores en un archivo temporal y, cada vez que se detecta un cambio (lo que indica una nueva llamada a la API), acumular los contadores. Así se obtiene la tasa de acierto acumulada a lo largo de toda la sesión.

### Enlaces clicables: protocolo OSC 8

El nombre del repositorio permite hacer `Ctrl+Click` para abrir directamente GitHub gracias al protocolo de hipervínculos OSC 8 de la terminal:

```bash
printf '\e]8;;https://github.com/user/repo\auser/repo\e]8;;\a'
```

El formato es `\e]8;;URL\aTEXT\e]8;;\a`. Es compatible con iTerm2, Windows Terminal y la terminal integrada de VS Code. Si tu terminal no lo admite, simplemente muestra el texto sin enlace, sin afectar al uso normal.

### Limpieza de archivos temporales

Tanto la caché de Git como el acumulador de tasa de acierto escriben archivos en `/tmp`, que con el tiempo pueden acumularse. Ejecutar `find /tmp -delete` en cada refresco no compensa, así que opté por una activación probabilística: `RANDOM % 100` ejecuta la limpieza solo con un 1% de probabilidad; la sobrecarga es prácticamente nula y, en sesiones prolongadas, evita que los archivos temporales crezcan indefinidamente.

---

## Resumen

| Dato | Propósito | Señal |
|------|------|------|
| Git en stage/modificados/sin seguimiento/Stash | Estado del espacio de trabajo | Presta atención cuando haya cambios sin confirmar o archivos nuevos |
| Barra de progreso de contexto | Margen de recursos disponible | >60% conviene ejecutar `/compact`; >84% es imprescindible hacerlo |
| Velocidad de tokens | Ritmo de consumo | Un pico repentino puede indicar que se están realizando operaciones repetitivas |
| Tasa de acierto de caché | Eficiencia de la caché de prompts | <50% indica baja reutilización de caché y mayor coste |
| Porcentaje de espera de API | Cuello de botella de rendimiento | >60% indica que la mayor parte del tiempo se pasa esperando a la API |

Una vez que tengas el script, puedes adaptarlo a tus propias necesidades —por ejemplo, añadir el estado de servidores MCP o el nombre del Skill activo. El JSON que entrega Claude Code es muy completo: basta con ejecutar `echo "$input" | jq .` para inspeccionar todos los campos disponibles.

---

## Navegación de la serie

- Índice: [Claude Code en Producción · Índice de la Serie](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Anterior: [Flujo completo para escribir un blog con Claude Code](/es/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)
- Siguiente: [Protege tu flujo de trabajo en Claude Code con Hooks](/es/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/)
