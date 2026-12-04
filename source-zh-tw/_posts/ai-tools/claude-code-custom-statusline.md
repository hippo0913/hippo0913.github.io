---
title: 打造你的 Claude Code 狀態列：一個 Shell 腳本的誕生
date: 2026-04-17 10:00:00
updated: 2026-04-17 10:00:00
tags:
  - Claude Code
  - Hooks 與自動化
categories:
  - AI 工具系列
series: claude-code-advanced
series_index: 9
description: 自訂 Claude Code 狀態列，即時顯示 Git 狀態、上下文用量、Token 速度、快取命中率。完整腳本 + 逐段解讀 + 踩坑紀錄。
cover: /img/covers/claude-practice.webp
---

用 Claude Code 跑長工作階段，最怕兩件事：一是上下文悄悄滿了被自動壓縮，遺失了關鍵上下文；二是 Git 有未提交的改動卻忘了，Claude 直接在髒工作區狀態下繼續動手。

預設狀態列只顯示模型名稱和上下文百分比。看不到 Git 狀態、看不到 Token 燒了多少、看不到快取命中率——這些資訊對長工作階段來說都是剛需。

Claude Code 支援自訂狀態列：寫一個腳本，放到指定位置，它每 5 秒更新一次。這篇文章分享我的完整實作，包括踩過的坑和關鍵設計決策。

<!-- more -->

---

## 最終效果

兩行，資訊密度拉滿：

```text
[GLM-5.1 Opus] my-project (main) +2 ~3 ?1 📌1 | 5m 12s | +156 -23
⚡ ██████████████░░░░░░ 47% [200K] [正常] ⚡2.3k/m | 📦85% | ⏳12%
```

| 行 | 內容 | 解決什麼問題 |
|---|------|------------|
| 第一行 | 模型 · 儲存庫(分支) 暫存/修改/未追蹤 Stash · 時長 · diff 增刪行數 | 「我在哪、做了什麼」 |
| 第二行 | emoji · RGB 進度條 佔比[容量] · 狀態 · Token 速度 · 快取命中 · API 等待 | 「還能撐多久、慢在哪」 |

---

## 安裝

**第一步**：將腳本儲存到 `~/.claude/statusline.sh`，並賦予執行權限：

```bash
chmod +x ~/.claude/statusline.sh
```

**第二步**：在 `~/.claude/settings.json` 加入以下設定：

```json
{
  "statusLine": {
    "type": "command",
    "command": "~/.claude/statusline.sh",
    "refreshInterval": 5
  }
}
```

改完重啟 Claude Code 即可生效。腳本依賴 `jq`（用來解析 JSON），如果還沒安裝可執行 `sudo apt install jq -y`。

---

## 完整腳本

```bash
#!/bin/bash
# Claude Code 狀態列腳本
# 依賴：jq

# --- 讀取 JSON，一次擷取全部欄位 ---
# 用 SOH(\x01) 做分隔符號，不用 tab（bash read 會合併連續空白導致空欄位遺失）
input=$(cat)
IFS=$'\001' read -r model session_id session_name cwd used ctx_size \
    input_tokens output_tokens cache_creation cache_read \
    duration_ms api_duration_ms lines_add lines_del <<< \
    "$(echo "$input" | jq -j '[
        .model.display_name // "未知",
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

# --- 讀取模型槽位設定並判斷 ---
model_id=$(echo "$input" | jq -r '.model.id // ""')
_haiku=$(jq -r '.env.ANTHROPIC_DEFAULT_HAIKU_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
_sonnet=$(jq -r '.env.ANTHROPIC_DEFAULT_SONNET_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
_opus=$(jq -r '.env.ANTHROPIC_DEFAULT_OPUS_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
slot=""
[ "$model_id" = "$_opus" ] && slot="Opus"
[ "$model_id" = "$_sonnet" ] && [ "$model_id" != "$_opus" ] && slot="Sonnet"
[ "$model_id" = "$_haiku" ] && slot="Haiku"

# --- 顏色定義 ---
CYAN='\033[36m'; GREEN='\033[32m'; YELLOW='\033[33m'; RED='\033[31m'
MAGENTA='\033[35m'; BOLD='\033[1m'; DIM='\033[2m'; RESET='\033[0m'

# --- 快取檔案自動清理（1% 機率觸發，避免每次 find） ---
[ $(( RANDOM % 100 )) -eq 0 ] && find /tmp -maxdepth 1 -name 'claude_statusline_*' -mtime +1 -delete 2>/dev/null

# --- 會話時長 ---
if [ "$duration_ms" -gt 0 ]; then
    total_sec=$((duration_ms / 1000))
    hrs=$((total_sec / 3600)); mins=$(( (total_sec % 3600) / 60 )); secs=$((total_sec % 60))
    [ "$hrs" -gt 0 ] && time_str="${hrs}h ${mins}m" || time_str="${mins}m ${secs}s"
else
    time_str="0m 0s"
fi

# --- Token 速度 ---
total_tokens=$((input_tokens + output_tokens))
token_speed=0
[ "$duration_ms" -gt 0 ] && duration_sec=$((duration_ms / 1000))
[ "${duration_sec:-0}" -gt 0 ] && token_speed=$(( total_tokens * 60 / duration_sec ))
if [ "$token_speed" -ge 1000 ]; then
    speed_str="$((token_speed / 1000)).$(( (token_speed % 1000) / 100 ))k/m"
else
    speed_str="${token_speed}/m"
fi

# --- 快取命中率（累加機制，跨整個會話） ---
# 用 total_tokens 變化判斷是否有新請求，變化則累加 current_usage 的快取資料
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

# --- API 等待佔比 ---
[ "$duration_ms" -gt 0 ] && api_pct=$((api_duration_ms * 100 / duration_ms)) || api_pct=0

# --- 上下文容量標籤 ---
if [ "$ctx_size" -ge 1000000 ]; then ctx_label="1M"
elif [ "$ctx_size" -ge 1000 ]; then ctx_label="$((ctx_size / 1000))K"
else ctx_label=""; fi

# --- Git 資訊（5 秒快取） ---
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
        # git diff 累計增刪行數（暫存 + 未暫存），一次 awk 同時統計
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

# --- 第一行：模型 + Git + 時長 + 程式碼變更 ---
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

# --- 第二行：進度條 + 指標 + 警告 ---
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
        warn="${RED}[危險 → 立即 /compact 保留目前任務進度與關鍵決策]${RESET}"
    elif [ "$used_int" -ge 75 ]; then
        warn="${YELLOW}[較高 → /compact 保留目前任務進度與關鍵決策]${RESET}"
    elif [ "$used_int" -ge 60 ]; then
        warn="${YELLOW}[偏高 → /compact 保留目前任務進度與關鍵決策]${RESET}"
    else
        warn="${GREEN}[正常]${RESET}"
    fi

    line2="${emoji} ${bar} ${pct_color}${used_int}%${RESET}${size_part} ${warn}${speed_part}${cache_part}${api_part}"
else
    line2="🟢 \033[38;2;60;60;60m░░░░░░░░░░░░░░░░░░░░${RESET} --% ${GREEN}[正常]${RESET}"
fi

printf '%b\n' "$line1"
printf '%b\n' "$line2"
```

---

## 設計決策與踩坑

### jq 呼叫：15 次變 1 次

最初我用 15 個 `jq -r` 逐一擷取欄位——每 5 秒更新一次就要啟動 15 個程序，在狀態列這種高頻呼叫的情境下延遲非常明顯。

改用 `join("\u0001")` 一次擷取所有欄位，並用 SOH（`\x01`）當作分隔符號。為什麼不用 tab？bash 的 `read` 預設會把連續空白字元合併，遇到空欄位就會遺失，導致後面的變數全部錯位。`\x01` 是不可見的控制字元，不會出現在 JSON 值裡。

### Git 鎖衝突：`--no-optional-locks`

這個參數是我踩了坑才加上的。沒有它的時候，狀態列每 5 秒跑一次 `git diff`，剛好在 `git add` 或 `git commit` 的瞬間觸發，兩個程序搶鎖，導致 Claude Code 的 git 操作偶爾報錯 "index.lock file exists"。

`--no-optional-locks` 會告訴 git：「我只是看看，不寫入任何東西，別鎖定索引。」狀態列本來就只需唯讀，加上這個參數後，鎖衝突就再也沒出現過了。

### 快取命中率：不是你看到的那樣

Claude Code 傳入的 `cache_read_input_tokens` 和 `cache_creation_input_tokens` 是**單次 API 呼叫**的資料，不是整個工作階段的累計值。如果直接拿單次資料來算命中率，每 5 秒更新一次，結果會跳動得毫無參考價值。

我的做法：用暫存檔記錄上一次的數值，偵測到變化（代表有新的 API 呼叫）就進行累加，這樣算出來的才是整個工作階段的累計命中率。

### 可點擊連結：OSC 8 協定

儲存庫名稱能按 Ctrl+Click 直接跳轉到 GitHub，靠的是終端機的 OSC 8 超連結協定：

```bash
printf '\e]8;;https://github.com/user/repo\auser/repo\e]8;;\a'
```

格式是 `\e]8;;URL\aTEXT\e]8;;\a`。iTerm2、Windows Terminal、VS Code 內建終端機都支援。如果終端機不支援，就只會顯示文字、沒有連結，不影響正常使用。

### 暫存檔清理

Git 快取和快取命中率累加都會往 `/tmp` 寫入檔案，時間一長就會堆積。每次更新都跑 `find /tmp -delete` 不划算，所以改用機率觸發：`RANDOM % 100` 只有 1% 的機率執行清理，額外開銷幾乎為零，但長時間跑下來暫存檔也不會無限膨脹。

---

## 小結

| 資訊 | 作用 | 訊號 |
|------|------|------|
| Git 暫存/修改/未追蹤/Stash | 工作區狀態 | 有未提交改動或新檔案時要注意 |
| 上下文進度條 | 資源餘量 | >60% 建議 compact，>84% 必須 compact |
| Token 速度 | 消耗速率 | 突然飆升可能代表正在重複操作 |
| 快取命中率 | 提示詞快取效率 | <50% 代表快取沒命中，成本偏高 |
| API 等待佔比 | 效能瓶頸 | >60% 代表大部分時間都在等 API |

拿到腳本後可以依照自己的需求調整——例如加上 MCP 伺服器狀態、目前的 Skill 名稱。Claude Code 傳入的 JSON 資料非常豐富，用 `echo "$input" | jq .` 看一眼就知道有哪些欄位可以用。

---

## 系列導覽

- 目錄：[Claude Code 實戰進階 · 目錄](/zh-tw/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 上一篇：[Claude Code 寫部落格的完整工作流](/zh-tw/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)
- 下一篇：[用 Hooks 守護你的 Claude Code 工作流](/zh-tw/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/)
