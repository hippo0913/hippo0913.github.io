---
title: "Hooks: hooks.json을 활용한 생명주기 가로채기와 파라미터 재작성"
date: 2026-11-28 18:40:00
updated: 2026-11-28 18:40:00
tags:
  - Antigravity
  - Gemini
  - Hooks와 자동화
categories:
  - Antigravity 실전
series: antigravity
series_index: 7
description: "Google Antigravity hooks.json의 6가지 생명주기 이벤트, camelCase stdio 프로토콜, PreToolUse 차단 및 shallow overwrite 파라미터 재작성, Stop 훅의 continuationActive 무한 루프 방지와 실전 스크립트를 상세히 분석합니다."
cover: /img/antigravity/07-hooks-cover.webp
---

`#05 Rules`의 마지막 함정까지 정리하고 나면, 곧바로 마주하게 되는 주제가 `hooks.json`입니다.

Rules를 아무리 엄격하게 작성하더라도 본질적으로는 프롬프트에 주입되는 **소프트 제약(soft constraint)**입니다. 컨텍스트가 길어지고 도구 호출이 많아지면, 모델은 끝부분에 적어 둔 "`git push --force` 절대 금지"를 잊어버리거나 아무 옵션 없는 맨 `pytest`를 실행해 수천 줄짜리 에러 스택 트레이스로 컨텍스트를 가득 채워 버릴 수 있습니다.

Antigravity의 **Lifecycle Hooks**는 바로 이런 "모델의 자발적인 준수에만 맡길 수 없는 일"을 확실하게 막아 주는 안전장치입니다. 모델과 타협하지 않고 Agent 실행 루프의 고정된 지점에 직접 개입합니다. 특정 단계에 도달할 때마다 런타임이 **동기 블로킹(synchronous blocking)** 방식으로 컨텍스트를 `stdin`을 통해 외부 스크립트에 전달하고, 스크립트가 `stdout`으로 반환한 JSON에 따라 허용, 강제 차단, 파라미터 재작성 여부를 결정하거나 작업을 끝내려는 Agent를 다시 루프로 돌려보내 테스트를 수정하게 만듭니다.

<!-- more -->

---

## 1. 설정 파일 위치와 구성 방식

Hooks는 단일 `hooks.json` 파일에 통합 작성하며, 적용 범위에 따라 다음 세 위치 중 하나에 둘 수 있습니다.

| 저장 위치 | 적용 범위 | 주요 용도 |
| :--- | :--- | :--- |
| `.agents/hooks.json` | 현재 프로젝트 (Git 커밋 가능) | 팀 공유 위험 명령어 차단, 자동 Lint, 커밋 전 검증 게이트 |
| `~/.gemini/config/hooks.json` | 로컬 머신의 모든 워크스페이스 | 개인 전역 감사 로그, 프로젝트 공통 보안 가드레일 |
| `plugins/<name>/hooks.json` | 해당 플러그인 활성화 기간 | 플러그인과 함께 패키징·배포되는 자동화 가드 및 검증 스크립트 |

{% note warning %}
**플러그인 디렉터리의 치명적 함정**: 런타임은 플러그인을 탐색할 때 오직 플러그인 루트 디렉터리의 `<plugin_dir>/hooks.json`만 엄격하게 읽습니다. `agy plugin import`(또는 `install`)로 순수 Gemini CLI(`gemini-extension.json`)나 Claude Code(`.claude-plugin/plugin.json`) 확장을 가져올 때는 설치기가 `hooks/hooks.json`을 플러그인 루트로 자동 이동해 주지만, **Antigravity 네이티브 플러그인**(`plugin.json`, `.antigravity-plugin/plugin.json`, `.gemini-plugin/plugin.json`을 포함하거나 `plugins.json`으로 로드하는 디렉터리)은 이 이동 과정을 수행하지 않습니다. 따라서 반드시 `hooks.json`을 플러그인 루트 디렉터리에 직접 배치해야 합니다.
{% endnote %}

### 1. 파일 구조와 병합 규칙

`hooks.json`의 최상위는 JSON 객체이며, **각 최상위 키는 사용자가 직접 정의하는 hook 이름**이고 그 아래에 이벤트명별로 핸들러를 연결합니다.

```json
{
  "safety-gate": {
    "enabled": true,
    "PreToolUse": [
      {
        "matcher": "run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ./scripts/pre-tool-guard.py",
            "timeout": 10
          }
        ]
      }
    ]
  },
  "post-lint": {
    "PostToolUse": [
      {
        "matcher": "edit_file|write_file",
        "hooks": [
          {
            "command": "./scripts/post-tool-lint.sh",
            "timeout": 15
          }
        ]
      }
    ]
  },
  "stop-test-gate": {
    "enabled": false,
    "Stop": [
      {
        "type": "command",
        "command": "./scripts/stop-test-gate.sh",
        "timeout": 25
      }
    ]
  }
}
```

설정 시 놓치기 쉬운 몇 가지 세부 사항이 있습니다.
- **임시 스위치**: 명명된 hook 레벨에 `"enabled": false`를 넣으면 해당 핸들러 그룹 전체를 한 번에 끌 수 있어, 디버깅할 때 설정을 지울 필요가 없습니다.
- **다중 소스 병합**: 프로젝트, 전역, 또는 여러 플러그인에서 온 명명된 hook들이 동일한 이벤트를 구독하면 모두 병합되어 **순서대로 차례로 실행**됩니다.
- **실행 방식과 타임아웃**: 핸들러는 현재 `"type": "command"`만 지원합니다(생략 가능하며 기본값이 `"command"`입니다). Unix에서는 `sh -c`, Windows에서는 `cmd /c`로 실행되며 `~`는 홈 디렉터리로 자동 확장됩니다. `timeout` 기본값은 **30초**입니다.

### 2. 작업 디렉터리와 플러그인 환경 변수 (자주 겪는 시행착오)

각 hook 서브 프로세스가 시작될 때 **프로세스의 작업 디렉터리는 Agent가 현재 작업 중인 프로젝트 디렉터리가 아니라 `hooks.json`이 위치한 디렉터리**(예: `.agents/` 또는 `plugins/<name>/`)입니다. 바로 이 때문에 위 예시에서 `./scripts/pre-tool-guard.py`처럼 같은 디렉터리 기준으로 스크립트를 지정할 수 있습니다. 반대로 스크립트 내부에서 저장소 파일을 다루거나 `git`, `pytest`를 실행하려면 반드시 `stdin` JSON에 담긴 `cwd` 필드를 읽어 이동해야 합니다.

hook이 플러그인과 함께 배포되는 경우, 런타임은 서브 프로세스에 두 개의 환경 변수도 함께 주입합니다.
- `PLUGIN_ROOT`: 플러그인 루트 디렉터리 경로
- `PLUGIN_DATA`: 설치된 플러그인의 영구 데이터 디렉터리(플러그인 내부 MCP 서버가 전달받는 경로와 동일)

이 변수들은 **`command` 문자열 안에서 템플릿 치환되지 않고** 표준 서브 프로세스 환경 변수로 전달됩니다. 플러그인 내장 스크립트는 상대 경로로 호출하고, 영구 캐시 디렉터리를 참조할 때는 셸이 환경 변수를 읽도록 다음과 같이 작성하면 됩니다.

```json
{
  "command": "./hooks/check.sh --cache \"$PLUGIN_DATA\""
}
```

---

## 2. 6가지 생명주기 이벤트와 실행 체인

Antigravity는 총 **6가지 생명주기 이벤트**를 제공합니다. 구조적으로는 두 부류로 나뉩니다. **도구 레벨 이벤트**(`PreToolUse` / `PostToolUse`)는 Grouped 구조여서 반드시 `matcher`와 `hooks` 배열로 한 번 감싸야 하고, 나머지 **4가지 루프 레벨 이벤트**는 Flat 구조여서 핸들러 객체 배열을 바로 배치합니다.

![Antigravity Hooks 6가지 생명주기 이벤트와 의사결정 가로채기 체인](/img/antigravity/07-hooks-lifecycle-map.webp)

먼저 한눈에 보는 요약표입니다. 설정을 작성할 때 치트시트처럼 참고할 수 있습니다.

| 이벤트명 | 트리거 시점 | 구조 및 Matcher | 주요 입력 / 출력 제어 기능 |
| :--- | :--- | :--- | :--- |
| `SessionStart` | 새 세션 최초 시작 시 1회 트리거 | Flat (matcher 없음) | 공통 메타데이터만 포함 → `injectSteps` 출력으로 시작 안내 주입 |
| `PreInvocation` | 매 모델 요청 직전 | Flat (matcher 없음) | `invocationNum`/`initialNumSteps` 포함 → `injectSteps`, `terminationBehavior: "terminate"` |
| `PreToolUse` | 개별 도구 실행 직전 | Grouped (`matcher` 정규식) | `toolCall`/`stepIdx` 포함 → `decision`(`allow`/`deny`/`ask`/`force_ask`), `reason`, `permissionOverrides`, `overwrite` |
| `PostToolUse` | 개별 도구 실행 완료 후 | Grouped (`matcher` 정규식) | 동일한 `toolCall.id` 및 실패 시 `error` 포함 → 빈 객체 `{}` 출력 |
| `PostInvocation` | 이번 턴의 도구 호출 종료 후 | Flat (matcher 없음) | `PreInvocation`과 동일 → `injectSteps`, `terminationBehavior`(`"force_continue"` / `"terminate"`) |
| `Stop` | 실행 루프 종료 직전 | Flat (matcher 없음) | `executionNum`/`terminationReason`/`fullyIdle`/`continuationActive` 포함 → `decision: "continue"` + `reason` |

6가지 이벤트를 Agent의 단일 턴 실행 루프 위에 올려놓고 보면 전체 가로채기와 재실행 흐름이 아주 명확해집니다.

{% mermaid %}
flowchart TD
    S["SessionStart (새 세션 시작)"] --> PRE_INV["PreInvocation (모델 호출 전)"]
    PRE_INV -->|"terminationBehavior: terminate"| STOP
    PRE_INV -->|"계속 (injectSteps 포함 가능)"| MODEL["모델 추론으로 응답/도구 호출 생성"]
    MODEL -->|"도구 호출 없음 (NO_TOOL_CALL)"| STOP["Stop (종료 전 검증)"]
    MODEL -->|"도구 호출 요청"| PRE_TOOL["PreToolUse (matcher 매칭)"]
    PRE_TOOL -->|"deny"| FEEDBACK["차단 결과를 모델에 반환"]
    PRE_TOOL -->|"allow / ask / force_ask + 선택적 overwrite"| TOOL["도구 실행 (재작성된 파라미터 포함)"]
    TOOL --> POST_TOOL["PostToolUse (동일 toolCall.id + error)"]
    FEEDBACK --> POST_INV["PostInvocation (도구 턴 종료)"]
    POST_TOOL --> POST_INV
    POST_INV -->|"terminate"| STOP
    POST_INV -->|"계속 / force_continue"| PRE_INV
    STOP -->|"continuationActive == true 또는 NO_TOOL_CALL 아님"| END["현재 턴 종료, 사용자에게 반환"]
    STOP -->|"decision: continue + reason"| PRE_INV
{% endmermaid %}

평소에는 자주 쓰지 않지만 결정적인 상황에서 매우 유용한 이벤트 필드 두 가지를 짚고 넘어가겠습니다.
- **`PreInvocation`의 `injectSteps`는 3가지 유효한 타입을 지원합니다**(`ephemeralMessage`는 폐기되어 더 이상 권장하지 않습니다).
  1. `{"systemMessage": {"systemMessage": "...", "metadata": {...}}}`: 대화 기록에 영구 저장됩니다. 값이 단순 문자열이 아니라 중첩 객체여야 한다는 점에 주의해야 합니다. 특정 Markdown을 **모델에는 보내지 않고 사용자에게만 인라인으로 바로 보여 주고 싶다면**, 본문을 `metadata.user_markdown`에 넣고 `systemMessage`는 `""`로 비워 두면 됩니다.
  2. `{"userMessage": "..."}`: 사용자 메시지를 주입합니다(순수 문자열).
  3. `{"errorMessage": {"userMessage": "..."}}`: 모델에는 보내지 않고 사용자에게만 오류를 표시합니다. `-p` 비대화형 모드에서는 0이 아닌 종료 코드로 해당 턴을 실패 처리하지만, 이 필드만으로는 루프가 **중단되지 않습니다**. 즉시 중단하려면 반드시 `"terminationBehavior": "terminate"`를 함께 반환해야 합니다.
- **`Stop`의 `terminationReason` 열거값**: `ExecutorTerminationReason`에서 `EXECUTOR_TERMINATION_REASON_` 접두사를 제거한 값으로, `NO_TOOL_CALL`, `MAX_INVOCATIONS`, `MAX_FORCED_INVOCATIONS`, `MAX_TOKEN_BUDGET_EXCEEDED`, `ERROR`, `USER_CANCELED`, `TERMINAL_STEP_TYPE`, `TERMINAL_CUSTOM_HOOK`, `INJECTED_RESPONSE`가 있습니다. 게이트 스크립트를 작성할 때는 반드시 이 필드를 확인해, 사용자가 직접 `Ctrl+C`로 취소(`USER_CANCELED`)했거나 상위 오류(`ERROR`)로 멈춘 상황을 억지로 다시 이어 돌리지 않도록 해야 합니다.

---

## 3. Stdin / Stdout 프로토콜의 3가지 핵심 세부 사항

모든 hook의 통신 방식은 매우 단순합니다. 런타임이 `stdin`으로 JSON 하나를 보내면, 스크립트가 `stdout`으로 JSON 하나를 출력합니다. 하지만 실제로 스크립트를 작성해 보면 다음 3가지 프로토콜 세부 사항에서 가장 자주 발목이 잡힙니다.

### 1. 모든 키는 예외 없이 camelCase (protojson 인코딩)

모든 이벤트의 `stdin`에는 아래 공통 필드가 기본으로 포함됩니다.

```json
{
  "conversationId": "ec33ebf9-0cba-4100-8142-c61503f6c587",
  "workspacePaths": ["/home/user/demo-app"],
  "transcriptPath": "/home/user/.gemini/antigravity-cli/brain/ec33ebf9-0cba-4100-8142-c61503f6c587/.system_generated/logs/transcript.jsonl",
  "artifactDirectoryPath": "/home/user/.gemini/antigravity-cli/brain/ec33ebf9-0cba-4100-8142-c61503f6c587",
  "modelName": "auto",
  "lastUserInput": "Fix the failing unit test",
  "hookEventName": "PreToolUse",
  "cwd": "/home/user/demo-app"
}
```

Claude Code Hook을 써 본 경험이 있다면 습관적으로 `.tool_name`, `.hook_event_name`, `.session_id`를 적었다가 그대로 `null`을 받기 쉽습니다. Antigravity의 페이로드는 protojson 인코딩을 사용하므로 **모든 키 이름이 camelCase**입니다(예: `conversationId`, `stepIdx`, `toolCall`, `hookEventName`). 유일한 예외는 일부 도구 내부의 `args`(예: `run_command`의 `CommandLine`)로, 여기서는 각 도구 자체의 스키마 대소문자를 그대로 따릅니다.

### 2. `transcriptPath`와 `artifactDirectoryPath`는 실행 진입점에 따라 달라짐

같은 프로젝트라도 어떤 진입점에서 Agent를 실행하느냐에 따라 이 두 경로에 들어가는 제품 디렉터리명이 달라집니다.

| 사용 진입점 | 경로 내 제품 디렉터리명 |
| :--- | :--- |
| `agy` CLI | `antigravity-cli/` |
| Antigravity 2.0 데스크톱 앱 | `antigravity/` |
| Antigravity IDE | `antigravity-ide/` |

따라서 스크립트에서 현재 세션의 `transcript.jsonl`을 읽거나 아티팩트 디렉터리에 리포트를 기록할 때는 `~/.gemini/antigravity/...`를 하드코딩하지 말고, 반드시 `stdin`으로 넘어오는 `transcriptPath`와 `artifactDirectoryPath`를 그대로 사용해야 합니다.

### 3. `matcher` 매칭 규칙과 도구 이름의 출처

`PreToolUse`와 `PostToolUse`의 `matcher`는 정규 표현식이며, 내부 스텝 타입에서 `CORTEX_STEP_TYPE_` 접두사를 떼고 소문자로 변환한 도구 이름과 매칭됩니다.

- `"*"` 또는 `""`: 모든 도구에 매칭
- `"run_command"`: 터미널 실행 도구와 정확히 매칭
- `"run_command|read_file"`: 둘 중 하나에 매칭
- `"browser_.*"`: 정규식 접두사로 모든 브라우저 도구에 매칭

---

## 4. 자주 쓰이는 실전 스크립트 3종 (로컬 검증 출력 포함)

hook 스크립트를 개발할 때 매우 편리한 디버깅 습관이 하나 있습니다. 매번 실제 대화를 한 턴씩 돌려 가며 운에 맡길 필요 없이, `echo '{...}' | ./script`로 모의 페이로드를 바로 넣어 `stdout`이 올바른 JSON인지, `stderr` 로그가 의도대로 찍히는지 먼저 확인한 뒤 `.agents/hooks.json`에 연결하면 됩니다.

![PreToolUse 차단·재작성과 Stop 무한 루프 방지 stdin/stdout 실측](/img/antigravity/07-hooks-protocol-demo.webp)

### 실전 1: `PreToolUse` 고위험 명령어 차단 + `overwrite` 파라미터 재작성

개인적으로 모든 프로젝트에 필수로 두는 하드 가드레일입니다. 스크립트 하나로 세 가지 일을 동시에 처리합니다.
1. `rm -rf /` 또는 `git push --force`가 감지되면 즉시 `deny`를 반환해 원천 차단합니다.
2. `git push` / `kubectl apply` / `npm publish`가 감지되면 `force_ask`를 반환해, 이전에 눌러 둔 "Always Allow" 캐시를 **무시**하고 매번 강제로 사용자 확인을 띄웁니다.
3. 옵션 없는 맨 `pytest`에 `--tb=` 파라미터가 빠져 있으면 `allow` + `overwrite`를 반환해 `--tb=short -q`를 자동 추가함으로써 긴 traceback이 컨텍스트를 덮어쓰는 상황을 방지합니다.

`.agents/scripts/pre-tool-guard.py`로 저장합니다.

```python
#!/usr/bin/env python3
import json
import re
import sys

payload = json.load(sys.stdin)
tool = payload.get("toolCall", {})
args = tool.get("args", {})
cmd = args.get("CommandLine", "")
cwd = payload.get("cwd", "")

# 1. 고위험 명령 즉시 차단
DENY_PATTERNS = [
    (r"(^|[;&|]\s*)rm\s+-rf\s+(/|~|\$HOME|\*)(\s|$)", "루트 디렉터리, 홈 디렉터리 또는 와일드카드에 대한 rm -rf 실행 금지"),
    (r"\bgit\s+push\b.*(--force|-f\b)", "직접 git push --force 실행 금지, 먼저 브랜치 보호 정책을 확인하세요"),
]
for pattern, reason in DENY_PATTERNS:
    if re.search(pattern, cmd):
        print(f"[pre-tool-guard] DENY step={payload.get('stepIdx')} cwd={cwd} cmd={cmd}", file=sys.stderr)
        print(json.dumps({"decision": "deny", "reason": reason}, ensure_ascii=False))
        sys.exit(0)

# 2. 고영향 작업은 수동 확인 강제 (Always Allow 캐시 무시)
if re.search(r"\b(git\s+push|kubectl\s+apply|npm\s+publish)\b", cmd):
    print(json.dumps({
        "decision": "force_ask",
        "reason": f"외부 부작용 명령 감지, 매번 수동 확인 필요: {cmd}"
    }, ensure_ascii=False))
    sys.exit(0)

# 3. 안전한 파라미터 재작성 (shallow top-level overwrite)
if re.match(r"^\s*pytest(\s|$)", cmd) and "--tb=" not in cmd:
    rewritten = f"{cmd.strip()} --tb=short -q"
    print(f"[pre-tool-guard] OVERWRITE: {cmd!r} -> {rewritten!r}", file=sys.stderr)
    print(json.dumps({
        "decision": "allow",
        "overwrite": {"CommandLine": rewritten}
    }, ensure_ascii=False))
    sys.exit(0)

print(json.dumps({"decision": "allow"}))
```

로컬에서 `stdin` 테스트 케이스 3개를 직접 흘려 넣어 검증한 결과는 다음과 같습니다.

```bash
# 1) 고위험 강제 푸시 일치 -> deny
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":12,"toolCall":{"id":"toolu_01","name":"run_command","args":{"CommandLine":"git push origin main --force"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
[pre-tool-guard] DENY step=12 cwd=/home/user/demo-app cmd=git push origin main --force
{"decision": "deny", "reason": "직접 git push --force 실행 금지, 먼저 브랜치 보호 정책을 확인하세요"}

# 2) 옵션 없는 pytest 일치 -> allow + overwrite
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":15,"toolCall":{"id":"toolu_02","name":"run_command","args":{"CommandLine":"pytest tests/api"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
[pre-tool-guard] OVERWRITE: 'pytest tests/api' -> 'pytest tests/api --tb=short -q'
{"decision": "allow", "overwrite": {"CommandLine": "pytest tests/api --tb=short -q"}}

# 3) 일반 push -> force_ask
$ echo '{"hookEventName":"PreToolUse","cwd":"/home/user/demo-app","stepIdx":18,"toolCall":{"id":"toolu_03","name":"run_command","args":{"CommandLine":"git push origin feat/hooks"}}}' \
  | python3 .agents/scripts/pre-tool-guard.py
{"decision": "force_ask", "reason": "외부 부작용 명령 감지, 매번 수동 확인 필요: git push origin feat/hooks"}
```

`overwrite`에는 반드시 기억해야 할 두 가지 런타임 동작이 있습니다.
1. **최상위 얕은 병합(shallow top-level merge)입니다**: `overwrite`에 포함된 각 키는 도구 `args`의 동일한 최상위 키를 그대로 덮어씁니다. 만약 특정 최상위 필드가 중첩 객체라면 deep merge가 아니라 **객체 전체가 통째로 교체**됩니다. 따라서 중첩 객체를 수정할 때는 반드시 `stdin`에서 원본 객체를 읽어 완전히 병합한 뒤 `overwrite`에 다시 넣어야 합니다.
2. **모델에게 재작성 알림이 전달됩니다**: 실제로 실행되고 대화 기록에 남는 것은 재작성된 도구 호출이지만, 모델 자신은 처음 요청했던 호출만 기억하고 있습니다. 그래서 Antigravity는 모델에 도구 결과를 돌려주기 전에 **접두사 안내문을 자동으로 덧붙여** 어떤 파라미터 키가 hook에 의해 변경되었는지 명확히 알려 주어, 모델이 출력 형식을 오해해 환각을 일으키지 않게 합니다.

### 실전 2: `PostToolUse` 파일 수정 후 자동 Lint / Format

`PostToolUse`의 입력 페이로드에는 `PreToolUse`와 완전히 동일한 `toolCall.id`가 들어 있어 실행 시간 측정이나 호출 쌍 감사(audit)에 활용하기 좋으며, 도구 실행이 실패했을 때는 `error` 필드도 함께 전달됩니다.

아래 스크립트는 `edit_file|write_file`에 연결해 사용합니다. 도구 자체가 실패했으면 로그만 남기고 건너뛰며, 성공한 경우 페이로드의 `cwd`로 이동해 `.py` 파일에 자동 검사 및 포매팅을 수행합니다. 이때 **모든 도구 출력은 stderr(`>&2`)로 리다이렉트**하고, 마지막에 `stdout`으로 깔끔하게 `{}`만 반환합니다.

`.agents/scripts/post-tool-lint.sh`로 저장합니다(`chmod +x` 권한 부여가 필요합니다).

```bash
#!/usr/bin/env bash
set -euo pipefail

PAYLOAD="$(cat)"
TOOL_ID="$(jq -r '.toolCall.id // ""' <<<"$PAYLOAD")"
TOOL_NAME="$(jq -r '.toolCall.name // ""' <<<"$PAYLOAD")"
TOOL_ERR="$(jq -r '.error // ""' <<<"$PAYLOAD")"
CWD="$(jq -r '.cwd // ""' <<<"$PAYLOAD")"
TARGET="$(jq -r '.toolCall.args.Path // ""' <<<"$PAYLOAD")"

# 1. 도구 자체가 실패한 경우 로그만 기록하고 lint를 무조건 실행하지 않음
if [[ -n "$TOOL_ERR" ]]; then
  echo "[post-lint] skip failed call id=$TOOL_ID tool=$TOOL_NAME err=$TOOL_ERR" >&2
  printf '{}\n'
  exit 0
fi

# 2. (hooks.json 위치가 아닌) payload의 cwd로 이동하고, 모든 출력을 stderr로 전송
if [[ -n "$CWD" && -d "$CWD" && "$TARGET" == *.py ]]; then
  echo "[post-lint] checking $TARGET in $CWD (id=$TOOL_ID)" >&2
  (cd "$CWD" && ruff check --fix "$TARGET" >&2) || true
fi

# 3. PostToolUse 프로토콜은 stdout에 빈 JSON 객체만 엄격히 반환할 것을 요구
printf '{}\n'
```

로컬에서 테스트 이벤트 2건을 입력해 `stdout`이 오염되지 않는지 검증합니다.

```bash
# 도구 정상 완료
$ echo '{"hookEventName":"PostToolUse","cwd":"/home/user/demo-app","stepIdx":6,"toolCall":{"id":"toolu_04","name":"edit_file","args":{"Path":"src/app.py"}}}' \
  | .agents/scripts/post-tool-lint.sh
[post-lint] checking src/app.py in /home/user/demo-app (id=toolu_04)
{}

# 도구 오류 발생 (error 필드 포함)
$ echo '{"hookEventName":"PostToolUse","cwd":"/home/user/demo-app","stepIdx":7,"error":"exit status 1","toolCall":{"id":"toolu_05","name":"run_command","args":{"CommandLine":"npm test"}}}' \
  | .agents/scripts/post-tool-lint.sh
[post-lint] skip failed call id=toolu_05 tool=run_command err=exit status 1
{}
```

### 실전 3: `Stop` 검증 게이트 + `continuationActive` 무한 루프 방지

`Stop` 훅의 가장 실용적인 활용처는 "완료 전 최종 검증"입니다. 모델이 수정을 마쳤다고 판단하고 작업을 끝내려 할 때, `Stop` 훅에서 빠른 단위 테스트를 한 번 실행합니다. 테스트가 실패하면 `{"decision": "continue", "reason": "..."}`를 반환해 실패 사유를 system message로 대화에 주입하고 Agent를 다시 루프로 불러들여 수정하게 만듭니다.

**하지만 여기에는 치명적인 함정이 하나 있습니다.** 테스트 환경 자체에 문제가 있거나 모델이 한 번에 고치지 못할 때, 차단(서킷 브레이커) 조건이 없는 `Stop` 훅은 Agent를 끝없이 루프로 돌려보내며 `MAX_FORCED_INVOCATIONS` 한도에 걸릴 때까지 토큰을 태워 버립니다.

올바르게 구현하려면 반드시 두 가지 사전 차단 조건을 넣어야 합니다.
1. `terminationReason != "NO_TOOL_CALL"`이면 즉시 통과시킵니다(사용자 취소, 오류, 한도 초과, 다른 hook에 의한 종료를 가로막지 않음).
2. `continuationActive == true`이면 즉시 통과시킵니다. `continuationActive`는 현재 턴이 이미 `Stop` 훅에 의해 한 번 재실행되었을 때 `true`가 되며, 사용자가 다음 새 메시지를 보낼 때까지 `false`로 초기화되지 않습니다.

`.agents/scripts/stop-test-gate.sh`로 저장합니다(`chmod +x` 필수).

```bash
#!/usr/bin/env bash
set -euo pipefail

PAYLOAD="$(cat)"
REASON="$(jq -r '.terminationReason // ""' <<<"$PAYLOAD")"
CONT="$(jq -r '.continuationActive // false' <<<"$PAYLOAD")"
EXEC_NUM="$(jq -r '.executionNum // 0' <<<"$PAYLOAD")"
CWD="$(jq -r '.cwd // ""' <<<"$PAYLOAD")"

# 1. 비정상 종료(사용자 취소, 오류, 한도 초과, 다른 hook에 의한 중단) 시 즉시 통과
if [[ "$REASON" != "NO_TOOL_CALL" ]]; then
  echo "[stop-gate] skip: terminationReason=$REASON" >&2
  jq -nc '{"decision":"stop"}'
  exit 0
fi

# 2. 무한 루프 방지: 이번 턴이 이미 Stop hook으로 이어 실행된 경우 즉시 통과
if [[ "$CONT" == "true" ]]; then
  echo "[stop-gate] skip: continuationActive=true (executionNum=$EXEC_NUM)" >&2
  jq -nc '{"decision":"stop"}'
  exit 0
fi

# 3. Agent의 cwd로 이동하여 빠른 단위 테스트 실행 (모든 출력을 stderr로 리다이렉션)
if [[ -n "$CWD" && -d "$CWD" ]]; then
  if ! (cd "$CWD" && pytest -q --tb=short >&2); then
    echo "[stop-gate] test check failed in $CWD" >&2
    jq -nc --arg r "검증 게이트 실패: 단위 테스트를 통과하지 못했습니다. 실패한 케이스를 먼저 파악하고 수정한 뒤 이번 턴을 종료하세요." \
      '{"decision":"continue","reason":$r}'
    exit 0
  fi
fi

jq -nc '{"decision":"stop"}'
```

세 가지 상태(최초 실패 시 가로채기, 재실행 후 서킷 브레이커 통과, 사용자 취소 시 통과)를 실측한 결과입니다.

```bash
# 1) 최초 정상 종료 시 테스트 실패 -> 차단하고 reason을 주입해 이어 실행
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":0,"terminationReason":"NO_TOOL_CALL","fullyIdle":true,"continuationActive":false}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] test check failed in /tmp/demo
{"decision":"continue","reason":"검증 게이트 실패: 단위 테스트를 통과하지 못했습니다. 실패한 케이스를 먼저 파악하고 수정한 뒤 이번 턴을 종료하세요."}

# 2) 한 턴 이어 실행한 뒤 다시 Stop 도달 (continuationActive: true) -> 서킷 브레이커로 통과
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":1,"terminationReason":"NO_TOOL_CALL","fullyIdle":true,"continuationActive":true}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] skip: continuationActive=true (executionNum=1)
{"decision":"stop"}

# 3) 사용자가 직접 중단 (USER_CANCELED) -> 절대 강제로 이어 실행하지 않음
$ echo '{"hookEventName":"Stop","cwd":"/tmp/demo","executionNum":0,"terminationReason":"USER_CANCELED","fullyIdle":true,"continuationActive":false}' \
  | .agents/scripts/stop-test-gate.sh
[stop-gate] skip: terminationReason=USER_CANCELED
{"decision":"stop"}
```

---

## 5. 시행착오, 현재 제한 사항 및 Claude Code와의 차이점

위 세 가지 스크립트를 실제로 굴려 보면서 정리한, 미리 피해 가야 할 4가지 핵심 제한 사항과 시행착오입니다.

1. **모든 Hook은 동기 블로킹으로 실행되며 비동기 모드가 없습니다**
   Hook 스크립트가 걸리는 시간만큼 Agent 루프도 그대로 멈춰 있으며, 기본 타임아웃은 30초입니다. `PostToolUse`에 전체 `npm run build`나 수십 초씩 걸리는 통합 테스트를 절대 연결해서는 안 됩니다. 단일 파일 포매팅(`ruff` / `prettier`)은 1~3초 이내로 제어하고, 무거운 검증은 `Stop` 훅이나 별도 작업으로 넘겨야 합니다.
2. **프로세스 작업 디렉터리 ≠ Agent 작업 디렉터리**
   Hook 프로세스는 `hooks.json`이 있는 디렉터리(보통 `.agents/`)에서 시작됩니다. 스크립트에서 상대 경로로 `package.json`을 읽거나 `git status`를 실행하면 그대로 실패하므로, 반드시 `stdin`에서 `.cwd`를 꺼내 `cd`로 이동한 뒤 실행해야 합니다.
3. **`stdout`에 JSON이 아닌 텍스트가 단 한 줄만 섞여도 파싱이 즉시 실패합니다**
   디버깅용 `echo`를 넣었거나 `ruff`/`pytest`/`git` 호출에 리다이렉트를 빼먹어 일반 출력이 한 줄이라도 `stdout`으로 새어 나가면 Antigravity의 JSON 파싱이 깨집니다. 철칙은 단 하나입니다. **마지막에 JSON을 출력하는 그 한 줄을 제외한 모든 명령과 로그는 반드시 `>&2`(stderr)로 리다이렉트해야 합니다.**
4. **현재는 `type: "command"`만 지원합니다**
   공식 문서에도 명시된 현재 제한 사항으로, HTTP Webhook 타입의 hook이나 소형 모델에 2차 승인을 맡기는 prompt-based hook은 아직 지원하지 않습니다. 외부 HTTP API나 모델을 호출해야 한다면 셸이나 Python 스크립트로 감싸 `command` 타입으로 요청을 보내고 `timeout`을 면밀히 관리해야 합니다.

마지막으로 기존에 Claude Code의 Hooks를 작성해 본 분이라면 Antigravity로 마이그레이션할 때 다음 3가지 차이점을 꼭 유념해야 합니다. 손에 익은 습관대로 옮기면 바로 오류가 납니다.

| 비교 항목 | Antigravity (AGY) | Claude Code |
| :--- | :--- | :--- |
| **설정 파일 위치** | 독립된 `hooks.json`(`.agents/`, `~/.gemini/config/` 또는 플러그인 루트), 최상위를 사용자 정의 이름으로 그룹화하고 `enabled` 스위치 지원 | `settings.json` / `settings.local.json`의 `hooks` 필드 하위에 작성 |
| **페이로드 키 네이밍** | **camelCase**로 통일 (protojson: `conversationId`, `hookEventName`, `toolCall`, `stepIdx`) | **snake_case** 중심 (`session_id`, `hook_event_name`, `tool_name`, `tool_input`) |
| **고유 이벤트 및 재작성 기능** | 세밀한 `PreInvocation` / `PostInvocation`(`injectSteps`, `metadata.user_markdown`, `force_continue` 지원) 및 `PreToolUse`의 얕은 병합 `overwrite` 파라미터 재작성 제공 | `PreToolUse` / `PostToolUse` / `UserPromptSubmit` / `Stop` 등의 이벤트 중심이며 파라미터 재작성 필드 구조와 프로토콜 명명이 다름 |

다음 글에서는 커스터마이징 확장 체계를 계속 따라가며 MCP 외부 도구 연동, 지연 로딩, 그리고 MCP Apps의 `ui://` 임베디드 인터랙티브 인터페이스를 파헤쳐 보겠습니다. 여러 명이 협업하는 실제 서비스 저장소에 Hooks를 적용하는 심화 구현(어휘 분석 + heredoc + Python AST로 `bash -c` / `python -c` 우회를 차단하는 듀얼 프로토콜 인터셉터)을 바로 보고 싶다면 [엔지니어링 실전 #3: 프로젝트 단위 `.agent/` 격리, 듀얼 프로토콜 Hooks 및 읽기 전용 DB/Redis 플러그인](/ko/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)을 이어서 참고하시기 바랍니다.

---

## 시리즈 내비게이션

- 목차: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
- 이전 글: [Skills: `SKILL.md` 점진적 로딩과 커스텀 런북 패키지](/ko/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/)
- 다음 글: [MCP와 MCP Apps: 외부 도구 연동 및 `ui://` 임베디드 인터페이스](/ko/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)
