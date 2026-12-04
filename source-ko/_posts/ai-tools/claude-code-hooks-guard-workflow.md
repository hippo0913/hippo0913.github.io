---
title: "Hooks로 Claude Code 워크플로우 지키기"
date: 2026-04-21 10:00:00
updated: 2026-04-21 10:00:00
tags:
  - Claude Code
  - Hooks와 자동화
categories:
  - AI 도구 시리즈
series: claude-code-advanced
series_index: 10
description: "실제 현장에서 도입한 Claude Code Hooks 사례 4가지를 소개합니다. Agent 남용 가로채기, C++ 자동 포맷팅, 블로그 스크린샷 검증, hexo 빌드 검사까지 각 사례의 도입 배경과 전체 코드를 담았습니다."
cover: /img/covers/claude-extensions.webp
---

Claude Code의 Hooks 메커니즘을 사용하면 도구 호출 전후에 원하는 커스텀 로직을 삽입할 수 있습니다. 이전 글에서는 Stop Hook으로 작업 완료 알림을 보내는 방법을 다루었습니다. 이번 글에서는 실무에서 훨씬 더 유용한 4가지 사례를 소개합니다. 바로 **불필요한 Agent 호출 가로채기, 코드 자동 포맷팅, 글 수정 후 자동 스크린샷 검증, 커밋 전 빌드 검사**입니다.

이 4가지에는 공통점이 하나 있습니다. 모두 직접 시행착오를 겪은 뒤에야 추가했다는 점입니다.

<!-- more -->

---

## Hooks 메커니즘 한눈에 보기

Hooks는 `~/.claude/settings.json`의 `hooks` 필드에 설정하며, 다음 세 가지 트리거 시점을 지원합니다.

| 시점 | 트리거 지점 | 주요 용도 |
|------|--------|---------|
| `PreToolUse` | 도구 호출 전 | 가로채기, 검증, 전처리 |
| `PostToolUse` | 도구 호출 후 | 포맷팅, 알림, 검증 |
| `Stop` | 세션 종료 시 | 알림, 마무리 처리 |

각 hook은 하나의 스크립트로 동작하며, stdin으로 JSON 형식의 도구 호출 정보를 전달받습니다. 종료 코드가 `0`이면 통과, `2`이면 차단합니다.

---

## 사례 1: Agent 남용 가로채기

**문제 상황**: Claude Code는 가끔 Read 도구 한 번이면 끝날 일에도 "저 파일 좀 읽어 줘"라며 Agent 서브 호출을 실행합니다. Agent를 한 번 호출하면 새 프로세스를 띄우고 컨텍스트를 로딩하느라 몇 초씩 걸리지만, Read로 직접 읽으면 0.1초면 충분합니다. 더 심각한 것은 Explore agent입니다. 호출할 때마다 대규모 코드 검색을 수행하기 때문에 단순 조회에 쓰는 것은 소 잡는 칼로 닭을 잡는 격입니다.

**Hook 스크립트** `~/.claude/hooks/pre_tool_use_agent_guard.py`:

```python
#!/usr/bin/env python3
"""
PreToolUse hook: 로컬 도구로 바로 처리할 수 있는 단순 작업에 Agent 도구가 사용되는 것을 차단합니다.
"""

import json
import sys

hook_input = json.load(sys.stdin)
tool = hook_input.get("tool_name", "")

if tool != "Agent":
    sys.exit(0)

tool_input = hook_input.get("tool_input", {})
prompt = tool_input.get("prompt", "").lower()
subagent_type = tool_input.get("subagent_type", "")

# Explore agent 일괄 차단: 로컬 코드 탐색은 Glob/Grep/Read로 직접 수행
if subagent_type == "Explore":
    print(
        "Explore agent가 차단되었습니다: 로컬 코드 탐색은 Glob/Grep/Read 도구를 직접 사용해야 하며, "
        "서브 에이전트를 경유하는 것은 금지됩니다 (CLAUDE.md 규칙).",
        file=sys.stderr,
    )
    sys.exit(2)

# 단순 작업 키워드 (일치 시 차단)
SIMPLE_PATTERNS = [
    "read the following", "read file", "return full content",
    "get the content", "fetch the file", "list files",
    "search for", "find files", "grep for",
    "다음 파일 읽기", "파일 읽기", "파일 목록",
    "검색", "파일 찾기", "전체 내용 반환",
]

# 복합 작업 키워드 (일치 시 차단 건너뜀)
COMPLEX_PATTERNS = [
    "분석", "비교", "이해", "설계", "구현", "평가",
    "기획", "정리", "리포트",
    "analyze", "compare", "design", "implement", "evaluate", "report",
]

complex_matched = [p for p in COMPLEX_PATTERNS if p in prompt]
matched = [p for p in SIMPLE_PATTERNS if p in prompt]

if matched and not complex_matched:
    print(
        f"Agent가 차단되었습니다: 키워드 '{matched[0]}' 일치, "
        f"Read/Glob/Grep으로 직접 처리하세요.",
        file=sys.stderr,
    )
    sys.exit(2)

sys.exit(0)
```

**설계 포인트**:

- **Explore agent 일괄 차단** — 단순하지만 확실합니다. 로컬 코드 탐색에는 별도 서브 프로세스가 필요하지 않습니다.
- **화이트리스트 메커니즘** — "파일을 읽고 아키텍처를 분석해 줘" 같은 복잡한 작업은 `COMPLEX_PATTERNS` 키워드(예: `analyze`)에 매칭되므로 잘못 차단되지 않습니다.
- **중·영문 이중 언어 키워드** — 영문뿐 아니라 중국어로 지시하는 일상 프롬프트도 놓치지 않고 감지합니다.

**설정**:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Agent",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.claude/hooks/pre_tool_use_agent_guard.py"
          }
        ]
      }
    ]
  }
}
```

`matcher: "Agent"`를 지정하면 이 hook이 Agent 도구를 호출할 때만 트리거되므로 다른 도구에는 영향을 주지 않습니다.

---

## 사례 2: C++ 파일 자동 포맷팅

**문제 상황**: Claude Code에게 C++ 코드를 작성하게 하면 프로젝트의 코드 스타일과 맞지 않는 경우가 잦습니다. 매번 수동으로 `clang-format`을 실행하거나 "작성 끝나면 포맷팅해 줘"라고 일일이 말해야 했습니다. PostToolUse hook을 추가해 두면 수정 직후 자동으로 포맷팅되므로 더 이상 신경 쓸 필요가 없습니다.

**Hook 스크립트** `~/.claude/hooks/clang-format.sh`:

```bash
#!/bin/bash
# PostToolUse hook: C++ 파일 수정 후 clang-format 자동 실행

INPUT=$(cat)

FILE_PATH=$(echo "$INPUT" | python3 -c "
import json, sys
try:
    data = json.load(sys.stdin)
    print(data.get('tool_input', {}).get('file_path', ''))
except Exception:
    print('')
" 2>/dev/null)

# 경로를 얻지 못하면 종료
[ -z "$FILE_PATH" ] && exit 0

# C++ 파일만 처리
case "$FILE_PATH" in
    *.cpp|*.cc|*.cxx|*.c|*.h|*.hpp|*.hh)
        [ ! -f "$FILE_PATH" ] && exit 0
        clang-format -i "$FILE_PATH" 2>/dev/null
        if [ $? -eq 0 ]; then
            echo "자동 포맷팅 완료: $FILE_PATH"
        fi
        ;;
esac

exit 0
```

**설계 포인트**:

- **stdin JSON에서 `.tool_input.file_path` 읽기** — Claude Code는 도구 파라미터를 표준 입력으로 Hook 스크립트에 일관되게 전달합니다.
- **`clang-format -i`로 제자리(in-place) 수정** — 포맷팅 결과가 조용히 반영되어 워크플로우를 방해하지 않습니다.
- **포맷팅 실패 시 조용히 종료** — `.clang-format` 설정 파일이 없더라도 정상적인 작업을 막지 않습니다.

---

## 사례 3: 블로그 글 스크린샷 검증

**문제 상황**: Claude Code로 블로그 글을 수정한 뒤 push해서 배포하고 나서야 레이아웃이 깨진 것을 발견한 적이 있습니다. 코드 블록이 넘치거나, 이미지가 로딩되지 않거나, 표가 너무 넓어지는 식이었습니다. 글을 수정할 때마다 자동으로 스크린샷을 찍어 한 번 확인할 수 있다면 푸시 전에 문제를 미리 잡아낼 수 있습니다.

**Hook 스크립트** `프로젝트/.claude/hooks/screenshot-hook.sh`:

```bash
#!/bin/bash
# PostToolUse Hook: 글/설정 수정 후 자동 스크린샷 검증

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"
INPUT=$(cat)

# file_path 추출 (다양한 fallback 방식 지원)
FILE_PATH=""
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty' 2>/dev/null)
[ -z "$FILE_PATH" ] && FILE_PATH=$(echo "$INPUT" | jq -r '.. | objects | select(has("file_path")) | .file_path' 2>/dev/null | head -1)

[ -z "$FILE_PATH" ] && exit 0

# 블로그 글과 설정 파일만 매칭
case "$FILE_PATH" in
  *source/_posts/*|*_config*.yml)
    echo "📸 미리보기 스크린샷 생성 중..."
    node "$PROJECT_DIR/.claude/hooks/screenshot-verify.js" "$FILE_PATH" 2>&1
    ;;
esac
```

`screenshot-verify.js`는 puppeteer로 스크린샷을 촬영하며, hexo server 상태를 자동으로 확인하고 필요시 실행합니다. 스크립트 전체 길이가 꽤 긴 편이라 핵심 흐름만 정리하면 다음과 같습니다.

1. `hexo server`가 실행 중인지 확인합니다(`curl localhost:4000`).
2. 실행 중이 아니라면 `hexo clean && hexo server`로 서버를 시작합니다.
3. puppeteer로 해당 글 페이지를 열어 전체 페이지 스크린샷을 촬영합니다.
4. 스크린샷을 `.claude-output/screenshots/`에 저장하고 파일 경로를 세션에 출력합니다.

**설계 포인트**:

- **경로 매칭 필터링** — `source/_posts/*`와 `_config*.yml`에만 트리거되므로 다른 파일을 수정할 때는 스크린샷을 찍지 않습니다.
- **hexo server 자동 관리** — 실행 중이지 않을 때만 띄우며 중복 실행하지 않습니다.
- **`.claude-output/`을 `.gitignore`에 추가** — 스크린샷은 검증용 임시 산출물이므로 버전 관리에 포함하지 않습니다.

---

## 사례 4: 커밋 전 hexo 빌드 검사

**문제 상황**: 글의 Front Matter YAML에서 들여쓰기를 한 칸 잘못 써서 push한 뒤에야 GitHub Actions 빌드가 실패한 것을 알게 되었습니다. PreToolUse hook을 걸어 `git commit` 전에 `hexo generate`를 먼저 한 번 실행하도록 하면, 빌드를 통과하지 못할 때 커밋 자체를 막을 수 있습니다.

**Hook 스크립트** `~/.claude/hooks/pre-tool-use-bash-guard.sh`:

```bash
#!/bin/bash
# PreToolUse hook: git commit 전 hexo 빌드 검사

INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // ""' 2>/dev/null)

# git commit만 차단 대상
echo "$COMMAND" | grep -q 'git commit' || exit 0

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"

# hexo generate를 실행해 빌드 검증
cd "$PROJECT_DIR"
hexo generate > /dev/null 2>&1

if [ $? -ne 0 ]; then
    echo "hexo generate 실패, 글 형식을 확인한 후 다시 커밋하세요." >&2
    exit 2
fi

exit 0
```

**설계 포인트**:

- **`git commit`만 가로채기** — `git add`, `git status` 등의 명령에는 영향을 주지 않습니다.
- **빌드 실패 시 즉시 차단** — 오류 메시지를 `stderr`에 출력하고 종료 코드 `2`로 커밋을 막습니다(`exit 2` 프로토콜에서는 Claude가 `stderr`를 차단 사유로 읽고 `stdout`은 무시합니다).
- **`hexo generate` 출력 억제** — 빌드에 성공했을 때는 아무것도 출력하지 않아 정상 흐름을 방해하지 않습니다.

---

## 4가지 Hook 설정 총정리

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Agent",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.claude/hooks/pre_tool_use_agent_guard.py"
          }
        ]
      },
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "bash ~/.claude/hooks/pre-tool-use-bash-guard.sh"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "bash 프로젝트-경로/.claude/hooks/screenshot-hook.sh"
          }
        ]
      },
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "bash ~/.claude/hooks/clang-format.sh"
          }
        ]
      }
    ]
  }
}
```

| Hook | 시점 | matcher | 역할 |
|------|------|---------|------|
| Agent 가로채기 | PreToolUse | `Agent` | 로컬 도구로 해결할 수 있는 작업에 Agent를 쓰는 것을 방지 |
| hexo 빌드 검사 | PreToolUse | `Bash` | `git commit` 전 빌드 검증 |
| 스크린샷 검증 | PostToolUse | `Write\|Edit` | 글 수정 후 자동 스크린샷 촬영 |
| clang-format | PostToolUse | `Write\|Edit` | C++ 파일 자동 포맷팅 |

---

## 마무리

Hooks의 핵심 가치는 **직접 겪은 시행착오를 자동화된 방어선으로 바꾸는 것**입니다. 각 hook은 모두 실제 현장에서 부딪힌 문제에 대응합니다. Agent 남용으로 인한 시간 낭비, 일관성 없는 코드 스타일, 깨진 글 레이아웃, 뒤늦게 발견하는 빌드 실패까지 매번 손으로 검사하기보다 스크립트가 자동으로 처리하도록 맡기는 편이 훨씬 낫습니다.

hook을 작성할 때는 다음 세 가지에 유의해야 합니다.

- **정확한 가로채기** — `matcher`와 경로 매칭 조건이 정교할수록 오탐으로 인한 차단이 줄어듭니다.
- **조용한 실패 처리** — 차단이 목적인 경우가 아니라면 hook 오류가 정상 워크플로우를 가로막아서는 안 됩니다.
- **명확한 피드백** — 작업을 차단할 때는 왜 막혔는지, 어떻게 해결해야 하는지 명확하게 알려 주어야 합니다.

---

## 시리즈 안내

- 목차: [Claude Code 실전 심화 · 목차](/ko/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 이전 글: [나만의 Claude Code 상태 표시줄 만들기: 하나의 Shell 스크립트 탄생기](/ko/2026/04/17/ai-tools/claude-code-custom-statusline/)
- 다음 글: [한 편으로 이해하는 RAG: AI에 '외부 기억 장치'를 달아 주는 기술 원리](/ko/2026/04/07/ai-tools/what-is-rag/)
- 함께 읽으면 좋은 글: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
