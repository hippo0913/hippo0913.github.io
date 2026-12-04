---
title: "Créer votre propre barre d'état Claude Code : naissance d'un script Shell"
date: 2026-04-17 10:00:00
updated: 2026-04-17 10:00:00
tags:
  - Claude Code
  - Hooks et automatisation
categories:
  - Outils IA
series: claude-code-advanced
series_index: 9
description: "Personnalisez la barre d'état de Claude Code pour afficher en temps réel l'état Git, l'utilisation du contexte, le débit de tokens et le taux de succès du cache. Script complet, analyse section par section et pièges rencontrés."
cover: /img/covers/claude-practice.webp
---

Lorsqu'on lance une longue session dans Claude Code, on redoute surtout deux choses : voir la fenêtre de contexte se remplir silencieusement jusqu'à la compression automatique — au risque de perdre des éléments clés — et oublier des modifications Git non commitées, laissant Claude travailler sur un arbre de travail sale.

La barre d'état par défaut n'affiche que le nom du modèle et le pourcentage de contexte utilisé. Impossible de voir l'état Git, la consommation de tokens ou le taux de succès du cache — autant d'indicateurs pourtant indispensables sur les sessions longues.

Claude Code prend en charge une barre d'état personnalisée : il suffit d'écrire un script, de le placer à l'emplacement prévu, et il se rafraîchit toutes les 5 secondes. Cet article partage mon implémentation complète, accompagnée des pièges rencontrés et des principales décisions de conception.

<!-- more -->

---

## Résultat final

Deux lignes à forte densité d'information :

```text
[GLM-5.1 Opus] my-project (main) +2 ~3 ?1 📌1 | 5m 12s | +156 -23
⚡ ██████████████░░░░░░ 47% [200K] [Normal] ⚡2.3k/m | 📦85% | ⏳12%
```

| Ligne | Contenu | Question à laquelle elle répond |
|---|------|------------|
| Première ligne | Modèle · dépôt(branche) indexés/modifiés/non suivis Stash · durée · lignes ajoutées/supprimées dans le diff | « Où suis-je et qu'ai-je modifié ? » |
| Deuxième ligne | Emoji · barre de progression RGB pourcentage[capacité] · état · débit de tokens · taux de succès du cache · attente API | « Combien de marge reste-t-il et où est le goulot d'étranglement ? » |

---

## Installation

**Étape 1** : enregistrez le script dans `~/.claude/statusline.sh` et accordez-lui les permissions d'exécution :

```bash
chmod +x ~/.claude/statusline.sh
```

**Étape 2** : ajoutez le bloc de configuration suivant dans `~/.claude/settings.json` :

```json
{
  "statusLine": {
    "type": "command",
    "command": "~/.claude/statusline.sh",
    "refreshInterval": 5
  }
}
```

Redémarrez Claude Code pour que la configuration prenne effet. Le script dépend de `jq` (pour analyser le JSON) ; s'il n'est pas installé, exécutez `sudo apt install jq -y`.

---

## Script complet

```bash
#!/bin/bash
# Script de barre d'état Claude Code
# Dépendance : jq

# --- Lire le JSON et extraire tous les champs en une passe ---
# Utiliser SOH(\x01) comme séparateur au lieu de tab (bash read fusionne les espaces consécutifs et perd les champs vides)
input=$(cat)
IFS=$'\001' read -r model session_id session_name cwd used ctx_size \
    input_tokens output_tokens cache_creation cache_read \
    duration_ms api_duration_ms lines_add lines_del <<< \
    "$(echo "$input" | jq -j '[
        .model.display_name // "Inconnu",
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

# --- Lire la configuration des emplacements de modèle et évaluer ---
model_id=$(echo "$input" | jq -r '.model.id // ""')
_haiku=$(jq -r '.env.ANTHROPIC_DEFAULT_HAIKU_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
_sonnet=$(jq -r '.env.ANTHROPIC_DEFAULT_SONNET_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
_opus=$(jq -r '.env.ANTHROPIC_DEFAULT_OPUS_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
slot=""
[ "$model_id" = "$_opus" ] && slot="Opus"
[ "$model_id" = "$_sonnet" ] && [ "$model_id" != "$_opus" ] && slot="Sonnet"
[ "$model_id" = "$_haiku" ] && slot="Haiku"

# --- Définition des couleurs ---
CYAN='\033[36m'; GREEN='\033[32m'; YELLOW='\033[33m'; RED='\033[31m'
MAGENTA='\033[35m'; BOLD='\033[1m'; DIM='\033[2m'; RESET='\033[0m'

# --- Nettoyage auto des fichiers de cache (probabilité 1 %, évite un find à chaque appel) ---
[ $(( RANDOM % 100 )) -eq 0 ] && find /tmp -maxdepth 1 -name 'claude_statusline_*' -mtime +1 -delete 2>/dev/null

# --- Durée de la session ---
if [ "$duration_ms" -gt 0 ]; then
    total_sec=$((duration_ms / 1000))
    hrs=$((total_sec / 3600)); mins=$(( (total_sec % 3600) / 60 )); secs=$((total_sec % 60))
    [ "$hrs" -gt 0 ] && time_str="${hrs}h ${mins}m" || time_str="${mins}m ${secs}s"
else
    time_str="0m 0s"
fi

# --- Vitesse de génération de tokens ---
total_tokens=$((input_tokens + output_tokens))
token_speed=0
[ "$duration_ms" -gt 0 ] && duration_sec=$((duration_ms / 1000))
[ "${duration_sec:-0}" -gt 0 ] && token_speed=$(( total_tokens * 60 / duration_sec ))
if [ "$token_speed" -ge 1000 ]; then
    speed_str="$((token_speed / 1000)).$(( (token_speed % 1000) / 100 ))k/m"
else
    speed_str="${token_speed}/m"
fi

# --- Taux de succès du cache (mécanisme cumulatif sur toute la session) ---
# Détecter une nouvelle requête via la variation de total_tokens, puis cumuler les données de cache de current_usage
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

# --- Part d'attente API ---
[ "$duration_ms" -gt 0 ] && api_pct=$((api_duration_ms * 100 / duration_ms)) || api_pct=0

# --- Étiquette de capacité de contexte ---
if [ "$ctx_size" -ge 1000000 ]; then ctx_label="1M"
elif [ "$ctx_size" -ge 1000 ]; then ctx_label="$((ctx_size / 1000))K"
else ctx_label=""; fi

# --- Infos Git (cache de 5 secondes) ---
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
        # Cumul des lignes ajoutées/supprimées via git diff (indexées + non indexées), comptées en un seul appel awk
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

# --- Ligne 1 : Modèle + Git + Durée + Diff de code ---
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

# --- Ligne 2 : Barre de progression + Métriques + Alertes ---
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
        warn="${RED}[Critique → /compact immédiat en conservant l'avancement et les décisions clés]${RESET}"
    elif [ "$used_int" -ge 75 ]; then
        warn="${YELLOW}[Élevé → /compact en conservant l'avancement et les décisions clés]${RESET}"
    elif [ "$used_int" -ge 60 ]; then
        warn="${YELLOW}[Modéré → /compact en conservant l'avancement et les décisions clés]${RESET}"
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

## Décisions de conception et pièges rencontrés

### Appels jq : de 15 à 1

Au départ, j'utilisais 15 appels `jq -r` pour extraire les champs un par un : à raison d'un rafraîchissement toutes les 5 secondes, cela lançait 15 processus à chaque fois, générant une latence perceptible dans un contexte d'exécution aussi fréquent.

Je suis donc passé à `join("\u0001")` afin d'extraire tous les champs en une seule passe, en prenant le caractère SOH (`\x01`) comme séparateur. Pourquoi ne pas utiliser une tabulation ? Parce que la commande `read` de bash fusionne par défaut les caractères d'espacement consécutifs : un champ vide disparaît et décale toutes les variables suivantes. `\x01` est un caractère de contrôle invisible qui n'apparaît pas dans des valeurs JSON.

### Conflits de verrou Git : `--no-optional-locks`

J'ai ajouté cette option après être tombé dans le piège. Sans elle, la barre d'état exécute `git diff` toutes les 5 secondes ; si l'appel tombe exactement au moment d'un `git add` ou d'un `git commit`, les deux processus se disputent le verrou, ce qui provoque parfois l'erreur « index.lock file exists » lors des opérations Git de Claude Code.

`--no-optional-locks` indique à Git : « Je ne fais que lire, je n'écris rien, ne verrouille pas l'index. » La barre d'état étant par nature en lecture seule, ce conflit n'est plus jamais réapparu depuis l'ajout de cette option.

### Taux de succès du cache : pas ce qu'on pourrait croire

Les champs `cache_read_input_tokens` et `cache_creation_input_tokens` transmis par Claude Code correspondent à **l'appel API en cours**, et non au cumul de la session. Si l'on calcule le taux de succès directement à partir de ces valeurs à chaque rafraîchissement de 5 secondes, le chiffre oscille tellement qu'il en devient inexploitable.

Ma solution : enregistrer la dernière valeur dans un fichier temporaire et, dès qu'une variation est détectée (signe d'un nouvel appel API), cumuler les compteurs. On obtient ainsi le taux de succès cumulé sur l'ensemble de la session.

### Liens cliquables : le protocole OSC 8

Pour pouvoir faire Ctrl+Click sur le nom du dépôt afin d'ouvrir directement GitHub, le script s'appuie sur le protocole d'hyperliens de terminal OSC 8 :

```bash
printf '\e]8;;https://github.com/user/repo\auser/repo\e]8;;\a'
```

Le format est `\e]8;;URL\aTEXT\e]8;;\a`. iTerm2, Windows Terminal et le terminal intégré de VS Code le prennent tous en charge. Si votre terminal ne le supporte pas, seul le texte s'affiche sans lien cliquable, sans aucun impact sur l'utilisation normale.

### Nettoyage des fichiers temporaires

Le cache Git et l'accumulateur du taux de succès du cache écrivent tous deux des fichiers dans `/tmp`, qui finissent par s'accumuler avec le temps. Lancer `find /tmp -delete` à chaque rafraîchissement serait coûteux ; j'ai donc opté pour un déclenchement probabiliste : `RANDOM % 100` n'exécute le nettoyage que dans 1 % des cas. Le surcoût est quasiment nul, tout en empêchant les fichiers temporaires de croître indéfiniment sur la durée.

---

## En résumé

| Indicateur | Rôle | Signal à surveiller |
|------|------|------|
| Git indexés/modifiés/non suivis/Stash | État de l'arbre de travail | Vigilance dès qu'il y a des modifications non commitées ou de nouveaux fichiers |
| Barre de progression du contexte | Marge disponible | >60 % : `/compact` recommandé ; >84 % : `/compact` impératif |
| Débit de tokens | Vitesse de consommation | Un pic soudain signale souvent une boucle d'opérations répétitives |
| Taux de succès du cache | Efficacité du prompt caching | <50 % : le cache est peu sollicité et le coût grimpe |
| Part d'attente API | Goulot d'étranglement | >60 % : la majeure partie du temps est passée à attendre l'API |

Une fois le script en main, vous pouvez l'adapter librement à vos besoins — par exemple en y ajoutant l'état des serveurs MCP ou le nom du Skill actif. Le JSON transmis par Claude Code est très riche : un simple `echo "$input" | jq .` suffit pour découvrir tous les champs disponibles.

---

## Navigation dans la série

- Sommaire : [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Article précédent : [Mon workflow complet de blogging avec Claude Code](/fr/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)
- Article suivant : [Protéger votre workflow Claude Code avec des Hooks](/fr/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/)
