---
title: "나만의 Claude Code 상태 표시줄 만들기: 하나의 Shell 스크립트 탄생기"
date: 2026-04-17 10:00:00
updated: 2026-04-17 10:00:00
tags:
  - Claude Code
  - Hooks와 자동화
categories:
  - AI 도구 시리즈
series: claude-code-advanced
series_index: 9
description: "Claude Code 상태 표시줄을 커스터마이징해 Git 상태, 컨텍스트 사용량, 토큰 속도, 캐시 적중률을 실시간으로 표시하는 방법을 소개합니다. 전체 스크립트, 단계별 해설, 시행착오 기록까지 한 번에 담았습니다."
cover: /img/covers/claude-practice.webp
---

Claude Code로 긴 세션을 진행할 때 가장 신경 쓰이는 부분은 두 가지입니다. 하나는 컨텍스트가 소리 없이 가득 차서 자동 압축되면서 핵심 맥락을 잃어버리는 것이고, 다른 하나는 Git에 커밋하지 않은 변경 사항이 남아 있다는 사실을 잊은 채 Claude가 정리되지 않은 작업 트리 위에서 그대로 작업을 이어 가는 것입니다.

기본 상태 표시줄은 모델명과 컨텍스트 사용률만 보여 줍니다. Git 상태나 토큰을 얼마나 소모했는지, 캐시 적중률이 어느 정도인지는 전혀 확인할 수 없지만, 긴 세션에서는 이 정보들이 모두 필수적입니다.

Claude Code는 커스텀 상태 표시줄을 지원합니다. 스크립트를 하나 작성해 지정된 경로에 두기만 하면 5초마다 자동으로 갱신됩니다. 이 글에서는 제가 직접 구현한 전체 스크립트와 함께, 개발 과정에서 겪은 시행착오와 핵심 설계 결정을 공유합니다.

<!-- more -->

---

## 최종 결과

두 줄에 필요한 정보를 알차게 담았습니다.

```text
[GLM-5.1 Opus] my-project (main) +2 ~3 ?1 📌1 | 5m 12s | +156 -23
⚡ ██████████████░░░░░░ 47% [200K] [정상] ⚡2.3k/m | 📦85% | ⏳12%
```

| 줄 | 표시 내용 | 해결하는 문제 |
|---|------|------------|
| 첫째 줄 | 모델 · 저장소(브랜치) 스테이징/수정/미추적 Stash · 경과 시간 · diff 추가/삭제 줄 수 | "지금 어디에 있고, 무엇을 했는가" |
| 둘째 줄 | 이모지 · RGB 진행률 바 사용률[용량] · 상태 · 토큰 속도 · 캐시 적중률 · API 대기 비율 | "얼마나 더 버틸 수 있고, 어디서 느려지는가" |

---

## 설치 방법

**1단계**: 스크립트를 `~/.claude/statusline.sh` 경로에 저장하고 실행 권한을 부여합니다.

```bash
chmod +x ~/.claude/statusline.sh
```

**2단계**: `~/.claude/settings.json`에 다음 설정을 추가합니다.

```json
{
  "statusLine": {
    "type": "command",
    "command": "~/.claude/statusline.sh",
    "refreshInterval": 5
  }
}
```

설정을 저장한 뒤 Claude Code를 재시작하면 바로 적용됩니다. 스크립트는 JSON 파싱을 위해 `jq`에 의존하므로, 설치되어 있지 않다면 `sudo apt install jq -y`로 먼저 설치해야 합니다.

---

## 전체 스크립트

```bash
#!/bin/bash
# Claude Code 상태 표시줄 스크립트
# 의존성: jq

# --- JSON 읽기, 모든 필드를 한 번에 추출 ---
# 구분자로 tab 대신 SOH(\x01) 사용 (bash read는 연속 공백을 병합해 빈 필드가 유실됨)
input=$(cat)
IFS=$'\001' read -r model session_id session_name cwd used ctx_size \
    input_tokens output_tokens cache_creation cache_read \
    duration_ms api_duration_ms lines_add lines_del <<< \
    "$(echo "$input" | jq -j '[
        .model.display_name // "알 수 없음",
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

# --- 모델 슬롯 설정 읽기 및 판별 ---
model_id=$(echo "$input" | jq -r '.model.id // ""')
_haiku=$(jq -r '.env.ANTHROPIC_DEFAULT_HAIKU_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
_sonnet=$(jq -r '.env.ANTHROPIC_DEFAULT_SONNET_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
_opus=$(jq -r '.env.ANTHROPIC_DEFAULT_OPUS_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
slot=""
[ "$model_id" = "$_opus" ] && slot="Opus"
[ "$model_id" = "$_sonnet" ] && [ "$model_id" != "$_opus" ] && slot="Sonnet"
[ "$model_id" = "$_haiku" ] && slot="Haiku"

# --- 색상 정의 ---
CYAN='\033[36m'; GREEN='\033[32m'; YELLOW='\033[33m'; RED='\033[31m'
MAGENTA='\033[35m'; BOLD='\033[1m'; DIM='\033[2m'; RESET='\033[0m'

# --- 캐시 파일 자동 정리 (1% 확률로 실행, 매번 find 호출 방지) ---
[ $(( RANDOM % 100 )) -eq 0 ] && find /tmp -maxdepth 1 -name 'claude_statusline_*' -mtime +1 -delete 2>/dev/null

# --- 세션 지속 시간 ---
if [ "$duration_ms" -gt 0 ]; then
    total_sec=$((duration_ms / 1000))
    hrs=$((total_sec / 3600)); mins=$(( (total_sec % 3600) / 60 )); secs=$((total_sec % 60))
    [ "$hrs" -gt 0 ] && time_str="${hrs}h ${mins}m" || time_str="${mins}m ${secs}s"
else
    time_str="0m 0s"
fi

# --- Token 속도 ---
total_tokens=$((input_tokens + output_tokens))
token_speed=0
[ "$duration_ms" -gt 0 ] && duration_sec=$((duration_ms / 1000))
[ "${duration_sec:-0}" -gt 0 ] && token_speed=$(( total_tokens * 60 / duration_sec ))
if [ "$token_speed" -ge 1000 ]; then
    speed_str="$((token_speed / 1000)).$(( (token_speed % 1000) / 100 ))k/m"
else
    speed_str="${token_speed}/m"
fi

# --- 캐시 적중률 (전체 세션에 걸친 누적 방식) ---
# total_tokens 변화로 새 요청 여부를 판단하고, 변화 시 current_usage의 캐시 데이터를 누적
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

# --- API 대기 비율 ---
[ "$duration_ms" -gt 0 ] && api_pct=$((api_duration_ms * 100 / duration_ms)) || api_pct=0

# --- 컨텍스트 용량 라벨 ---
if [ "$ctx_size" -ge 1000000 ]; then ctx_label="1M"
elif [ "$ctx_size" -ge 1000 ]; then ctx_label="$((ctx_size / 1000))K"
else ctx_label=""; fi

# --- Git 정보 (5초 캐시) ---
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
        # git diff 누적 추가/삭제 줄 수 (스테이징 + 미스테이징), awk 한 번으로 동시 집계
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

# --- 1행: 모델 + Git + 지속 시간 + 코드 변경량 ---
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

# --- 2행: 진행률 바 + 지표 + 경고 ---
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
        warn="${RED}[위험 → 즉시 /compact로 현재 작업 진행 상황과 핵심 결정 보존]${RESET}"
    elif [ "$used_int" -ge 75 ]; then
        warn="${YELLOW}[높음 → /compact로 현재 작업 진행 상황과 핵심 결정 보존]${RESET}"
    elif [ "$used_int" -ge 60 ]; then
        warn="${YELLOW}[다소 높음 → /compact로 현재 작업 진행 상황과 핵심 결정 보존]${RESET}"
    else
        warn="${GREEN}[정상]${RESET}"
    fi

    line2="${emoji} ${bar} ${pct_color}${used_int}%${RESET}${size_part} ${warn}${speed_part}${cache_part}${api_part}"
else
    line2="🟢 \033[38;2;60;60;60m░░░░░░░░░░░░░░░░░░░░${RESET} --% ${GREEN}[정상]${RESET}"
fi

printf '%b\n' "$line1"
printf '%b\n' "$line2"
```

---

## 설계 결정과 시행착오

### jq 호출: 15번에서 1번으로

처음에는 `jq -r`을 15번 호출해 필드를 하나씩 추출했습니다. 5초마다 갱신될 때마다 프로세스를 15개씩 띄워야 했기 때문에, 상태 표시줄처럼 자주 실행되는 환경에서는 지연이 눈에 띄게 발생했습니다.

이를 `join("\u0001")` 방식으로 바꿔 모든 필드를 한 번에 추출하고, 구분자로 SOH(`\x01`)를 사용했습니다. 탭(tab)을 쓰지 않은 이유는 `bash`의 `read`가 기본적으로 연속된 공백 문자를 하나로 병합하기 때문입니다. 빈 필드가 하나라도 있으면 그 필드가 사라지면서 뒤따르는 변수 값이 전부 한 칸씩 밀려 버립니다. 반면 `\x01`은 눈에 보이지 않는 제어 문자라 일반 JSON 값에 등장하지 않습니다.

### Git 락 충돌: `--no-optional-locks`

이 옵션은 실제로 장애를 겪고 나서 추가했습니다. 옵션이 없던 시절에는 상태 표시줄이 5초마다 실행하는 `git diff`가 마침 `git add`나 `git commit` 순간과 겹치면서 두 프로세스가 락을 두고 경합했고, 그 결과 Claude Code의 Git 작업에서 간헐적으로 `"index.lock file exists"` 오류가 발생했습니다.

`--no-optional-locks`는 Git에 "읽기만 할 뿐 아무것도 쓰지 않을 테니 인덱스에 락을 걸지 말라"고 알려 주는 옵션입니다. 상태 표시줄은 애초에 읽기 전용이므로 이 옵션을 추가한 뒤로는 락 충돌이 단 한 번도 발생하지 않았습니다.

### 캐시 적중률: 겉보기와는 다릅니다

Claude Code가 전달하는 `cache_read_input_tokens`와 `cache_creation_input_tokens`는 세션 누적값이 아니라 **직전 API 호출 1회**에 대한 데이터입니다. 이 단일 호출 값으로 적중률을 바로 계산하면 5초마다 갱신될 때마다 수치가 들쭉날쭉하게 튀어 참고하기 어렵습니다.

이를 해결하기 위해 임시 파일에 이전 값을 기록해 두고, 토큰 총량의 변화가 감지될 때(즉, 새로운 API 호출이 발생했을 때)마다 캐시 데이터를 누적하는 방식을 택했습니다. 이렇게 하면 세션 전체 기준의 누적 캐시 적중률을 안정적으로 계산할 수 있습니다.

### 클릭 가능한 링크: OSC 8 프로토콜

저장소 이름을 `Ctrl+Click`하여 GitHub로 바로 이동할 수 있는 기능은 터미널의 OSC 8 하이퍼링크 프로토콜을 활용한 것입니다.

```bash
printf '\e]8;;https://github.com/user/repo\auser/repo\e]8;;\a'
```

형식은 `\e]8;;URL\aTEXT\e]8;;\a`입니다. iTerm2, Windows Terminal, VS Code 내장 터미널 등에서 모두 지원합니다. 만약 사용 중인 터미널이 지원하지 않더라도 링크만 빠지고 일반 텍스트로 표시되므로 사용에는 전혀 문제가 없습니다.

### 임시 파일 정리

Git 정보 캐시와 캐시 적중률 누적 기록 모두 `/tmp` 디렉터리에 파일을 저장하기 때문에 시간이 지나면 파일이 계속 쌓입니다. 그렇다고 매 갱신 주기마다 `find /tmp -delete`를 실행하는 것은 비효율적이므로 확률적 트리거 방식을 사용했습니다. `RANDOM % 100`으로 1% 확률일 때만 정리를 수행하도록 하면 오버헤드는 거의 0에 가까우면서도 장기간 사용 시 임시 파일이 무한정 늘어나는 것을 방지할 수 있습니다.

---

## 마무리

| 항목 | 역할 | 판단 신호 |
|------|------|------|
| Git 스테이징/수정/미추적/Stash | 작업 트리 상태 | 커밋되지 않은 변경 사항이나 새 파일이 있을 때 주의 |
| 컨텍스트 진행률 바 | 남은 리소스 여유 | >60%이면 `/compact` 권장, >84%이면 `/compact` 필수 |
| 토큰 속도 | 소비 속도 | 갑자기 급증하면 반복 작업을 수행 중일 가능성 확인 |
| 캐시 적중률 | 프롬프트 캐시 효율 | <50%이면 캐시 적중률이 낮아 비용이 높아진 상태 |
| API 대기 비율 | 성능 병목 지점 | >60%이면 전체 시간의 대부분을 API 응답 대기에 사용 중 |

스크립트를 가져간 뒤에는 MCP 서버 상태나 현재 활성화된 Skill 이름 등을 추가하는 식으로 필요에 맞게 자유롭게 확장할 수 있습니다. Claude Code가 전달하는 JSON 데이터에는 다양한 정보가 들어 있으므로 `echo "$input" | jq .`로 출력해 보면 어떤 필드를 활용할 수 있는지 바로 확인할 수 있습니다.

---

## 시리즈 안내

- 목차: [Claude Code 실전 심화 · 목차](/ko/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 이전 글: [Claude Code로 블로그를 쓰는 전체 워크플로우](/ko/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)
- 다음 글: [Hooks로 Claude Code 워크플로우 지키기](/ko/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/)
