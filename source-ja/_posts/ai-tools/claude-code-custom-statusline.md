---
title: "Claude Code のカスタムステータスバーを作る：1 本のシェルスクリプトができるまで"
date: 2026-04-17 10:00:00
updated: 2026-04-17 10:00:00
tags:
  - Claude Code
  - Hooks と自動化
categories:
  - AI ツールシリーズ
series: claude-code-advanced
series_index: 9
description: "Claude Code のステータスバーをカスタマイズし、Git の状態、コンテキスト使用量、トークン消費速度、キャッシュヒット率をリアルタイム表示する方法を解説します。スクリプト全文、設計ポイントの解説、落とし穴の記録付き。"
cover: /img/covers/claude-practice.webp
---

Claude Code で長時間セッションを回していると、一番怖いのは次の 2 つです。1 つ目は、気づかないうちにコンテキストが上限に達して自動圧縮が走り、重要な文脈が失われてしまうこと。2 つ目は、Git に未コミットの変更が残っているのを忘れたまま、Claude がダーティな作業ツリーの上でそのまま作業を進めてしまうことです。

デフォルトのステータスバーに表示されるのは、モデル名とコンテキスト使用率だけです。Git の状態も、トークンをどれくらい消費しているかも、キャッシュヒット率も見えません。しかし、長時間のセッションではこれらはいずれも欠かせない情報です。

Claude Code はステータスバーのカスタマイズに対応しています。スクリプトを 1 本書いて所定の場所に配置するだけで、5 秒ごとに自動更新されます。本記事では、実際に踏み抜いた落とし穴や主要な設計判断も含めて、私の実装全文を紹介します。

<!-- more -->

---

## 完成イメージ

2 行構成で、必要な情報をぎゅっと詰め込んでいます。

```text
[GLM-5.1 Opus] my-project (main) +2 ~3 ?1 📌1 | 5m 12s | +156 -23
⚡ ██████████████░░░░░░ 47% [200K] [正常] ⚡2.3k/m | 📦85% | ⏳12%
```

| 行 | 表示内容 | 把握できること |
|---|------|------------|
| 1 行目 | モデル · リポジトリ(ブランチ) ステージ済み/変更/未追跡 Stash · 経過時間 · diff の追加/削除行数 | 「今どこにいて、何を変更したか」 |
| 2 行目 | 絵文字 · RGB プログレスバー 使用率[上限] · 状態 · トークン速度 · キャッシュヒット率 · API 待機割合 | 「あとどれくらい持つか、どこがボトルネックか」 |

---

## インストール

**ステップ 1**：スクリプトを `~/.claude/statusline.sh` に保存し、実行権限を付与します。

```bash
chmod +x ~/.claude/statusline.sh
```

**ステップ 2**：`~/.claude/settings.json` に以下の設定を追加します。

```json
{
  "statusLine": {
    "type": "command",
    "command": "~/.claude/statusline.sh",
    "refreshInterval": 5
  }
}
```

設定を保存したら、Claude Code を再起動すると反映されます。スクリプトは JSON のパースに `jq` を使用するため、未インストールの場合は `sudo apt install jq -y` で導入してください。

---

## スクリプト全文

```bash
#!/bin/bash
# Claude Code ステータスバースクリプト
# 依存：jq

# --- JSON を読み込み、全フィールドを一度に抽出 ---
# 区切り文字に tab ではなく SOH(\x01) を使用（bash read は連続する空白を結合し空フィールドが欠落するため）
input=$(cat)
IFS=$'\001' read -r model session_id session_name cwd used ctx_size \
    input_tokens output_tokens cache_creation cache_read \
    duration_ms api_duration_ms lines_add lines_del <<< \
    "$(echo "$input" | jq -j '[
        .model.display_name // "不明",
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

# --- モデルスロット設定を読み込んで判定 ---
model_id=$(echo "$input" | jq -r '.model.id // ""')
_haiku=$(jq -r '.env.ANTHROPIC_DEFAULT_HAIKU_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
_sonnet=$(jq -r '.env.ANTHROPIC_DEFAULT_SONNET_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
_opus=$(jq -r '.env.ANTHROPIC_DEFAULT_OPUS_MODEL // ""' ~/.claude/settings.json 2>/dev/null)
slot=""
[ "$model_id" = "$_opus" ] && slot="Opus"
[ "$model_id" = "$_sonnet" ] && [ "$model_id" != "$_opus" ] && slot="Sonnet"
[ "$model_id" = "$_haiku" ] && slot="Haiku"

# --- カラー定義 ---
CYAN='\033[36m'; GREEN='\033[32m'; YELLOW='\033[33m'; RED='\033[31m'
MAGENTA='\033[35m'; BOLD='\033[1m'; DIM='\033[2m'; RESET='\033[0m'

# --- キャッシュファイルの自動クリーンアップ（1% の確率で実行し、毎回の find を回避） ---
[ $(( RANDOM % 100 )) -eq 0 ] && find /tmp -maxdepth 1 -name 'claude_statusline_*' -mtime +1 -delete 2>/dev/null

# --- セッション時間 ---
if [ "$duration_ms" -gt 0 ]; then
    total_sec=$((duration_ms / 1000))
    hrs=$((total_sec / 3600)); mins=$(( (total_sec % 3600) / 60 )); secs=$((total_sec % 60))
    [ "$hrs" -gt 0 ] && time_str="${hrs}h ${mins}m" || time_str="${mins}m ${secs}s"
else
    time_str="0m 0s"
fi

# --- トークン速度 ---
total_tokens=$((input_tokens + output_tokens))
token_speed=0
[ "$duration_ms" -gt 0 ] && duration_sec=$((duration_ms / 1000))
[ "${duration_sec:-0}" -gt 0 ] && token_speed=$(( total_tokens * 60 / duration_sec ))
if [ "$token_speed" -ge 1000 ]; then
    speed_str="$((token_speed / 1000)).$(( (token_speed % 1000) / 100 ))k/m"
else
    speed_str="${token_speed}/m"
fi

# --- キャッシュヒット率（セッション全体にわたる累積計算） ---
# total_tokens の変化で新規リクエストを判定し、変化があれば current_usage のキャッシュデータを加算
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

# --- API 待機割合 ---
[ "$duration_ms" -gt 0 ] && api_pct=$((api_duration_ms * 100 / duration_ms)) || api_pct=0

# --- コンテキスト容量ラベル ---
if [ "$ctx_size" -ge 1000000 ]; then ctx_label="1M"
elif [ "$ctx_size" -ge 1000 ]; then ctx_label="$((ctx_size / 1000))K"
else ctx_label=""; fi

# --- Git 情報（5 秒キャッシュ） ---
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
        # git diff の累積追加・削除行数（ステージ済み + 未ステージ）を awk 1 回で同時集計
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

# --- 1 行目：モデル + Git + 経過時間 + コード変更 ---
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

# --- 2 行目：プログレスバー + 指標 + 警告 ---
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
        warn="${RED}[危険 → 直ちに /compact で現在のタスク進捗と重要な決定事項を保持]${RESET}"
    elif [ "$used_int" -ge 75 ]; then
        warn="${YELLOW}[高め → /compact で現在のタスク進捗と重要な決定事項を保持]${RESET}"
    elif [ "$used_int" -ge 60 ]; then
        warn="${YELLOW}[やや高め → /compact で現在のタスク進捗と重要な決定事項を保持]${RESET}"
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

## 設計判断と落とし穴

### jq の呼び出し：15 回から 1 回へ

最初は 15 個の `jq -r` でフィールドを 1 つずつ取り出していました。しかし、5 秒ごとの更新のたびに 15 個ものプロセスを起動することになり、ステータスバーのような高頻度で呼ばれる用途では目に見えて遅延が発生します。

そこで `join("\u0001")` を使ってすべてのフィールドを 1 回で一括抽出し、区切り文字には SOH（`\x01`）を採用しました。タブを使わない理由は、Bash の `read` はデフォルトで連続する空白文字を 1 つにまとめてしまうためです。空フィールドがあると欠落し、後続の変数がすべてずれてしまいます。その点、`\x01` は不可視の制御文字であり、通常の JSON 値に混入する心配がありません。

### Git のロック競合：`--no-optional-locks`

このオプションは実際に落とし穴を踏んでから追加したものです。付けていなかった頃は、ステータスバーが 5 秒ごとに実行する `git diff` がちょうど `git add` や `git commit` のタイミングと重なり、2 つのプロセスがロックを取り合って、Claude Code 側の Git 操作で時折 "index.lock file exists" エラーが発生していました。

`--no-optional-locks` は、Git に対して「参照するだけで何も書き込まないので、インデックスをロックしないでほしい」と伝えるオプションです。ステータスバーはもともと読み取り専用なので、これを付けてからは競合が一度も起きなくなりました。

### キャッシュヒット率：見かけとは違う仕様

Claude Code から渡される `cache_read_input_tokens` と `cache_creation_input_tokens` は、**直近 1 回の API 呼び出し**の値であり、セッション全体の累計値ではありません。この単発の数値からそのままヒット率を計算すると、5 秒の更新ごとに値が大きく跳ねてしまい、まったく参考になりません。

そこで、前回の値を一時ファイルに保存し、総トークン数の変化（新しい API 呼び出しの発生）を検知したタイミングで加算する仕組みにしました。これにより、セッション全体を通した累計キャッシュヒット率を算出できます。

### クリック可能なリンク：OSC 8 プロトコル

リポジトリ名を Ctrl+Click すると GitHub へ直接ジャンプできる仕組みには、ターミナルの OSC 8 ハイパーリンクプロトコルを利用しています。

```bash
printf '\e]8;;https://github.com/user/repo\auser/repo\e]8;;\a'
```

書式は `\e]8;;URL\aTEXT\e]8;;\a` です。iTerm2、Windows Terminal、VS Code の統合ターミナルはいずれも対応しています。非対応のターミナルでもリンクにならないだけでテキスト自体は普通に表示されるため、利用上の支障はありません。

### 一時ファイルのクリーンアップ

Git 情報のキャッシュやキャッシュヒット率の累計データはいずれも `/tmp` に書き出されるため、長く使っているとファイルが溜まっていきます。とはいえ更新のたびに `find /tmp -delete` を走らせるのは非効率です。そこで `RANDOM % 100` を使い、1% の確率でのみクリーンアップを実行するようにしました。普段のオーバーヘッドはほぼゼロのまま、長期間運用しても一時ファイルが際限なく増え続けるのを防げます。

---

## まとめ

| 表示項目 | 役割 | 判断の目安 |
|------|------|------|
| Git ステージ済み/変更/未追跡/Stash | 作業ツリーの状態 | 未コミットの変更や新規ファイルが残っていないか確認 |
| コンテキストプログレスバー | 残容量の把握 | 60% 超で `/compact` を検討、84% 超で即 `/compact` |
| トークン速度 | 消費ペースの監視 | 急上昇している場合は同じ処理を繰り返している可能性あり |
| キャッシュヒット率 | プロンプトキャッシュ効率 | 50% 未満はキャッシュが効いておらずコストが高め |
| API 待機割合 | パフォーマンスのボトルネック | 60% 超は大半の時間を API 応答待ちに費やしている状態 |

このスクリプトをベースに、自分の用途に合わせて自由にカスタマイズしてみてください。たとえば MCP サーバーの状態や現在有効な Skill 名を追加するのも便利です。Claude Code から渡される JSON にはほかにも豊富な情報が含まれているため、`echo "$input" | jq .` で一度中身を覗いてみると、利用可能なフィールドがひと目で分かります。

---

## シリーズナビゲーション

- 目次：[Claude Code 実践応用 · 目次](/ja/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 前の記事：[Claude Code でブログを執筆・運用する完全ワークフロー](/ja/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)
- 次の記事：[Hooks で Claude Code ワークフローを守る](/ja/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/)
