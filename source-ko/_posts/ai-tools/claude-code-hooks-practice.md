---
title: "Claude Code Hooks 실전: 작업 완료 자동 알림 구축하기"
date: 2026-03-25 15:30:00
updated: 2027-01-02 20:45:00
tags:
  - Claude Code
  - Hooks와 자동화
categories:
  - AI 도구 시리즈
series: claude-code
series_index: 30
description: "Claude Code Hooks로 작업 완료 후 데스크톱 알림과 Feishu 알림을 자동으로 받는 방법을 소개합니다. 전체 설정 코드와 실제 시행착오 경험까지 담았습니다."
cover: /img/covers/claude-extensions.webp
---

> 💬 hippo: 이 글은 Claude Code Hooks를 직접 설정하면서 겪은 실제 기록입니다. "겨우 돌아가는 수준"에서 "쓸 만한 수준"으로 다듬기까지 꽤 많은 시행착오를 겪었는데, 여러분께 도움이 되길 바랍니다.

---

## 1. 이 기능이 왜 필요한가

이런 상황을 한 번쯤 겪어 보셨을 것입니다.

- Claude Code에 오래 걸리는 작업(예: 블로그 글 28편 전면 개편)을 맡겨 둡니다.
- 그동안 잠깐 다른 일을 하거나 쉬고 옵니다.
- 돌아와 보니 작업은 한참 전에 끝났는데, 끝난 줄도 모르고 있었습니다.

**작업이 완료되었을 때 자동으로 알림을 받을 수 있다면 얼마나 편할까요?**

바로 이럴 때 Hooks가 빛을 발합니다.

<!-- more -->

---

## 2. 최종 결과물

### 데스크톱 알림

![데스크톱 알림 화면](/img/claude-code/hooks-desktop-notify.webp)

작업 내용 요약과 도구 호출 횟수를 함께 표시합니다.

### Feishu 알림

![Feishu 알림 카드 화면](/img/claude-code/hooks-feishu-card.webp)

카드 형식으로 전송되며 다음 정보를 포함합니다.
- 완료 시각
- 도구 호출 횟수
- 작업 내용 요약

---

## 3. 구현 단계

### 3.1 알림 스크립트 작성

**데스크톱 알림 스크립트** `.claude/hooks/notify.sh`:

```bash
#!/bin/bash
# Claude Code 데스크톱 알림 Hook

INPUT=$(cat)
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // ""')

# transcript에서 마지막 사용자 메시지 추출
get_last_user_message() {
  if [ -f "$TRANSCRIPT_PATH" ]; then
    grep '"type":"user"' "$TRANSCRIPT_PATH" 2>/dev/null | \
      jq -c 'select(.message.content[0].tool_use_id == null) | select(.message.content[0].text | test("^<ide|system-reminder") | not)' 2>/dev/null | \
      tail -1 | \
      jq -r '.message.content[0].text' 2>/dev/null | \
      cut -c1-80
  fi
}

# 도구 호출 횟수 집계
get_tool_count() {
  if [ -f "$TRANSCRIPT_PATH" ]; then
    grep -c '"type":"tool_use"' "$TRANSCRIPT_PATH" 2>/dev/null || echo "0"
  else
    echo "0"
  fi
}

LAST_MESSAGE=$(get_last_user_message)
if [ -z "$LAST_MESSAGE" ] || [ "$LAST_MESSAGE" = "null" ]; then
  LAST_MESSAGE="작업 완료"
fi

TOOL_COUNT=$(get_tool_count)

# macOS 알림
if command -v osascript &> /dev/null; then
  osascript -e "display notification \"$LAST_MESSAGE\n도구 호출: $TOOL_COUNT회\" with title \"✅ Claude Code 완료\"" 2>/dev/null
fi

# Linux 알림 (notify-send)
if command -v notify-send &> /dev/null; then
  notify-send "✅ Claude Code 완료" "$LAST_MESSAGE\n도구 호출: $TOOL_COUNT회" 2>/dev/null
fi

exit 0
```

**Feishu 알림 스크립트** `.claude/hooks/feishu-notify.sh`:

```bash
#!/bin/bash
# Claude Code Feishu 알림 Hook

INPUT=$(cat)
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // ""')

# 환경 변수에서 Webhook 읽기 (저장소 하드코딩 방지)
WEBHOOK_URL="${FEISHU_WEBHOOK_URL:-}"
[ -z "$WEBHOOK_URL" ] && exit 0

# 사용자 메시지와 도구 호출 횟수 추출 (notify.sh 함수 재사용)
TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')
LAST_MESSAGE="${LAST_MESSAGE:-작업 완료}"
TOOL_COUNT="${TOOL_COUNT:-0}"

# jq로 JSON 생성 (메시지 내 큰따옴표나 줄바꿈으로 인한 요청 실패 방지)
PAYLOAD=$(jq -n \
  --arg ts "$TIMESTAMP" \
  --arg count "$TOOL_COUNT" \
  --arg msg "$LAST_MESSAGE" \
  '{
    msg_type: "interactive",
    card: {
      config: { wide_screen_mode: true },
      header: {
        title: { tag: "plain_text", content: "✅ Claude Code 작업 완료" },
        template: "green"
      },
      elements: [
        {
          tag: "div",
          fields: [
            { is_short: true, text: { tag: "lark_md", content: ("**시간**\n" + $ts) } },
            { is_short: true, text: { tag: "lark_md", content: ("**도구 호출**\n" + $count + "회") } }
          ]
        },
        {
          tag: "div",
          text: { tag: "lark_md", content: ("**작업 내용**\n" + $msg) }
        }
      ]
    }
  }')

curl -s -X POST "$WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD" > /dev/null 2>&1

exit 0
```

### 3.2 Hook 설정

`.claude/settings.json`에 다음 설정을 추가합니다.

```json
{
  "hooks": {
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/notify.sh"
          },
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/feishu-notify.sh"
          }
        ]
      }
    ]
  }
}
```

### 3.3 Feishu Webhook 주소 발급

1. Feishu 그룹 채팅방 우측 상단의 "설정" → "그룹 봇"을 클릭합니다.
2. "봇 추가"를 클릭한 뒤 "사용자 지정 봇"을 선택합니다.
3. 발급된 Webhook 주소를 복사합니다.

---

## 4. 시행착오 기록

### 함정 1: Stop vs SessionEnd

처음에는 `SessionEnd`를 사용했는데, 다음과 같은 문제가 있었습니다.
- 알림이 세션이 끝날 때(종료, `/clear`)만 트리거됩니다.
- 매 작업이 완료될 때마다 트리거되지 않습니다.

**올바른 방법**: `Stop` 이벤트를 사용해야 합니다. Claude가 응답을 완료할 때마다 트리거됩니다.

| 이벤트 | 트리거 시점 | 용도 |
|------|---------|------|
| `Stop` | Claude 응답 완료 시 | ✅ 작업 완료 알림 |
| `SessionEnd` | 세션 종료 시 | 정리 작업 (타임아웃 1.5초 제한) |

### 함정 2: Stop 이벤트에는 reason 필드가 없음

공식 문서를 보면 `SessionEnd`에는 `reason` 필드가 있지만, `Stop`에는 없습니다.

처음에 `Stop` 이벤트에서 `reason`을 읽으려다가 계속 `unknown`만 나오는 바람에 헤맸습니다.

**올바른 방법**: `Stop` 이벤트의 입력 형식은 다음과 같습니다.

```json
{
  "hook_event_name": "Stop",
  "session_id": "xxx",
  "transcript_path": "/path/to/transcript.jsonl",
  "stop_hook_active": false
}
```

`reason`을 읽는 대신 `transcript_path`에서 작업 내용을 추출해야 합니다.

### 함정 3: transcript의 사용자 메시지에는 실제 입력 외의 항목도 포함됨

transcript 파일에서 `type: "user"`로 기록되는 항목에는 다음 내용이 모두 섞여 있습니다.
- 실제 사용자 입력
- 도구 실행 반환 결과(`tool_result`)
- IDE 자동 메시지(예: `<ide_opened_file>`)

**올바른 방법**: 실제 사용자 입력이 아닌 항목을 필터링합니다.

```bash
grep '"type":"user"' "$TRANSCRIPT_PATH" | \
  jq -c 'select(.message.content[0].tool_use_id == null) | select(.message.content[0].text | test("^<ide|system-reminder") | not)'
```

### 함정 4: Feishu 메시지 형식

Feishu 봇은 두 가지 메시지 형식을 지원합니다.
- `text`: 일반 텍스트로 간단하지만 보기에 다소 투박합니다.
- `interactive`: 카드 형식으로 깔끔하지만 구조가 복잡합니다.

처음에는 카드 형식을 잘못 작성해 메시지가 전송되지 않았습니다. 나중에 확인해 보니 `elements` 내부의 `fields`는 배열 형식으로 작성해야 했습니다.

**올바른 형식**:

```json
{
  "msg_type": "interactive",
  "card": {
    "header": { ... },
    "elements": [
      {
        "tag": "div",
        "fields": [
          { "is_short": true, "text": { "tag": "lark_md", "content": "..." } }
        ]
      }
    ]
  }
}
```

### 함정 5: Hook 설정 변경 후에는 세션을 재시작해야 함

이는 공식적인 보안 메커니즘 때문입니다.
- 세션이 시작될 때 Hook 설정의 스냅샷을 캡처합니다.
- 세션이 유지되는 동안에는 캡처된 스냅샷 버전을 계속 사용합니다.
- 외부에서 설정을 수정하더라도 즉시 반영되지 않습니다.

**올바른 방법**: Hook 설정을 수정한 뒤에는 세션을 재시작하거나 `/hooks` 명령을 실행해 적용 여부를 확인합니다.


### 함정 6: 종료 코드 의미와 `stop_hook_active` 무한 루프 방지 (2027-01 점검 보완)

`Stop`과 `PreToolUse`를 단순 알림에서 강제 게이트로 확장할 때는 두 가지 계약을 꼭 챙겨야 합니다.

1. **종료 코드 역할**: `exit 0`은 허용, `exit 2`는 **실행을 차단하고 `stderr` 내용을 Claude에 되돌려 수정**하게 합니다. 그 외 0이 아닌 코드는 비차단 오류로만 처리됩니다.
2. **`Stop` 무한 루프 방지**: 테스트 실패 시 `exit 2`를 반환하는 `Stop` 훅이라면 입력 JSON의 `stop_hook_active`가 이미 `true`일 때 즉시 `exit 0`으로 종료해 연속 차단 루프를 막아야 합니다.
---

## 5. 디버깅 팁

### 스크립트 수동 테스트

```bash
# Stop 이벤트 입력 시뮬레이션
echo '{"hook_event_name": "Stop", "transcript_path": "/path/to/transcript.jsonl"}' | \
  bash .claude/hooks/notify.sh
```

### Feishu Webhook 동작 확인

```bash
export FEISHU_WEBHOOK_URL="https://open.feishu.cn/open-apis/bot/v2/hook/본인의-webhook-주소"
curl -X POST "$FEISHU_WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -d '{"msg_type":"text","content":{"text":"테스트 메시지"}}'
```

`{"StatusCode":0}`이 반환되면 정상적으로 전송된 것입니다.

---

## 6. 정리

이번 실전을 통해 다음 세 가지를 깊이 체감했습니다.

1. **Hooks는 강제력이 있습니다**: CLAUDE.md에 적어 둔 규칙은 Claude가 간혹 "잊어버릴" 수 있지만, Hook은 100% 실행됩니다.
2. **공식 문서를 정독해야 합니다**: Stop과 SessionEnd의 차이, 입력 데이터 형식 등은 모두 공식 문서에 명확하게 안내되어 있습니다.
3. **디버깅에는 인내가 필요합니다**: transcript 형식이 꽤 복잡하므로 단계별로 출력을 하나씩 검증해 나가야 합니다.

---

## 관련 글

- [공식 문서 정독: Hooks 레퍼런스](/ko/2026/03/27/ai-tools/official-docs/hooks/) - Hooks 공식 문서 전체 정독 가이드
- [Claude Code 베스트 프랙티스](/ko/2026/03/12/ai-tools/claude-code-best-practice/) - 직접 정리한 실전 활용 경험

---

*최종 업데이트: 2027-01-02*

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [Claude Code CLI 실전 치트시트](/ko/2026/04/03/ai-tools/claude-code-cli-cheatsheet/)
- 다음 글: [Claude Code Subagent 실전: 블로그 글 20편 병렬 재작성하기](/ko/2026/03/25/ai-tools/claude-code-subagent-practice/)
