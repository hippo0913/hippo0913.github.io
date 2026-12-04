---
title: "공식 문서 정독: Hooks 레퍼런스"
date: 2026-03-27 11:00:00
updated: 2026-04-08 10:00:00
tags:
  - Claude Code
  - Hooks와 자동화
categories: [AI 도구 시리즈]
series: claude-code
series_index: 10
description: "Hooks는 Claude Code의 게이트키퍼 역할을 합니다. 도구 실행 전후나 세션 시작·종료 같은 핵심 시점에 사용자가 정의한 shell 명령을 자동으로 트리거해 보안 가로채기, 자동 검증, 알림 전송을 구현합니다."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/ko/hooks
---

> 💬 hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다. Hooks는 제가 가장 자주 사용하면서도 가장 많은 시행착오를 겪은 기능입니다. Claude Code에 대해 결정론적인 제어력을 확보해 주기 때문입니다.

---

## 1. 이 기능은 무엇인가

Hooks는 Claude Code의 **이벤트 기반 자동 가드 메커니즘**입니다. Git Hooks의 "AI 버전"이라고 이해하면 쉽습니다. Claude Code가 도구를 실행하거나 프롬프트를 제출하고 세션을 종료하는 등 핵심 시점마다 미리 정의해 둔 shell 명령, HTTP 요청, 또는 LLM 프롬프트를 자동으로 트리거합니다.

Hooks와 Skills의 본질적인 차이는 **결정론성(확실성)**에 있습니다.
- **Skills**(스킬)는 확률적입니다. Claude가 사용할지 말지를 스스로 판단하므로 간혹 잊고 건너뛸 수 있습니다.
- **Hooks**는 결정론적입니다. 이벤트가 발생하고 `matcher` 조건이 일치하면 **100% 실행**되며 우회할 수 없습니다.

Hooks가 수행할 수 있는 작업은 Claude Code의 전체 라이프사이클을 아우릅니다.
- **도구 실행 전 차단/허용**: 위험한 명령 차단, 권한 자동 승인
- **도구 실행 후 기록/검증**: 테스트 실행, 스크린샷 검증, 감사 로그 기록
- **세션 라이프사이클 콜백**: 시작 시 컨텍스트 주입, 종료 시 알림 전송, 컨텍스트 압축 전 상태 저장

<!-- more -->

---

## 2. 공식 튜토리얼 정독

### 2.1 설정 위치와 구조

Hooks는 JSON 설정 파일에 정의합니다. 설정은 **이벤트 유형 선택** -> **matcher 필터 추가** -> **핸들러 정의**의 3단계 중첩 구조를 따릅니다.

**설정 파일의 위치에 따라 적용 범위가 달라집니다.**

| 위치 | 적용 범위 | 공유 가능 여부 |
|------|-----------|----------------|
| `~/.claude/settings.json` | 사용자의 모든 프로젝트 | 불가, 로컬 머신 전용 |
| `.claude/settings.json` | 단일 프로젝트 | 가능, 저장소에 커밋 가능 |
| `.claude/settings.local.json` | 단일 프로젝트 | 불가, `.gitignore`에 포함됨 |
| 관리 정책 설정(Managed policy settings) | 조직 전체 | 가능, 관리자가 제어 |
| Plugin `hooks/hooks.json` | 플러그인 활성화 시 | 가능, 플러그인과 함께 번들링 |
| Skill 또는 에이전트 frontmatter | 해당 컴포넌트 활성 시 | 가능, 컴포넌트 파일 내부에 정의 |

전체 `settings.json` hooks 설정 예시는 다음과 같습니다.

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh",
            "timeout": 30
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/notify.sh"
          }
        ]
      }
    ]
  }
}
```

**설정 파라미터 설명:**

공통 필드(모든 hook 유형에 공통 적용):

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `type` | string | 예 | 핸들러 유형: `command`, `http`, `prompt`, `agent` |
| `if` | string | 아니오 | 권한 규칙 문법 필터(예: `"Bash(git *)"`는 git 명령만 매칭). 도구 이벤트에서만 유효 |
| `matcher` | string | 아니오 | 트리거 시점을 필터링하는 정규 표현식. `"*"` 또는 빈 문자열은 모두 매칭 |
| `timeout` | number | 아니오 | 타임아웃(초). command 기본값 600, prompt 기본값 30, agent 기본값 60 |
| `statusMessage` | string | 아니오 | hook 실행 중 표시할 커스텀 로딩 메시지 |
| `once` | boolean | 아니오 | `true`면 세션당 한 번만 실행(Skills 전용) |

command hook 전용 필드:

| 필드 | 타입 | 필수 | 설명 |
|------|------|------|------|
| `command` | string | 예 | 실행할 shell 명령 |
| `async` | boolean | 아니오 | `true`면 블로킹 없이 백그라운드에서 실행 |
| `shell` | string | 아니오 | 사용할 shell 지정: `"bash"`(기본값) 또는 `"powershell"` |

**matcher 매칭 규칙:** `matcher`는 정규 표현식 문자열입니다. `"Bash"`는 Bash 도구와 정확히 일치하고, `"Edit|Write"`는 편집 또는 쓰기 도구를 매칭하며, `"mcp__.*"`는 모든 MCP 도구를, `"*"` 또는 빈 문자열은 모든 대상을 매칭합니다.

이벤트마다 `matcher`가 비교하는 대상이 다릅니다.

| 이벤트 유형 | matcher 매칭 대상 |
|-------------|-------------------|
| PreToolUse / PostToolUse / PostToolUseFailure | 도구 이름(예: `Bash`, `Edit`, `mcp__memory__create_entities`) |
| PermissionRequest / PermissionDenied | 도구 이름 |
| SubagentStart / SubagentStop | 에이전트 유형 이름(예: `Explore`, 커스텀 에이전트 이름) |
| Notification | 알림 유형(예: `permission_prompt`, `idle_prompt`) |
| PreCompact / PostCompact | 트리거 방식(`manual` 또는 `auto`) |
| SessionStart | 시작 사유(`startup`, `resume`, `clear`, `compact`) |
| SessionEnd | 종료 사유(`clear`, `resume`, `logout` 등) |
| ConfigChange | 설정 소스(`user_settings`, `project_settings` 등) |
| FileChanged | 파일 이름(예: `.envrc`) |
| StopFailure | 오류 유형 |
| Stop / UserPromptSubmit / TaskCreated / TaskCompleted / TeammateIdle / WorktreeCreate / WorktreeRemove | matcher 미지원 |

`$CLAUDE_PROJECT_DIR` 환경 변수로 프로젝트 루트 디렉터리의 스크립트를 참조하면, 작업 디렉터리가 바뀌더라도 경로 오류가 발생하지 않습니다.

### 2.2 Hook 이벤트 상세 설명

Claude Code는 세션 시작부터 종료까지 전체 라이프사이클을 포괄하는 **26가지 Hook 이벤트**를 지원합니다. 라이프사이클 순서대로 정리하면 다음과 같습니다.

| 이벤트 | 트리거 시점 | matcher 필터 대상 | 차단 가능 | 대표 용도 |
|--------|-------------|-------------------|-----------|-----------|
| `SessionStart` | 세션 시작 또는 재개 시 | startup/resume/clear/compact | 아니오 | 컨텍스트 주입, 환경 변수 설정 |
| `InstructionsLoaded` | CLAUDE.md 또는 규칙 파일 로드 시 | session_start/nested_traversal 등 | 아니오 | 감사 로그, 규정 준수 추적 |
| `UserPromptSubmit` | 사용자가 프롬프트를 제출하기 전 | matcher 미지원 | 예 | 컨텍스트 주입, 민감어 필터링 |
| `PreToolUse` | 도구 실행 전 | 도구 이름 | 예 | 위험한 명령 차단, 권한 자동 승인 |
| `PermissionRequest` | 권한 요청 대화상자 표시 시 | 도구 이름 | 예 | 권한 자동 승인/거부 |
| `PermissionDenied` | auto 모드에서 도구가 거부될 때 | 도구 이름 | 아니오(retry 가능) | 거부된 도구 호출 재시도 |
| `PostToolUse` | 도구 실행 성공 후 | 도구 이름 | 아니오(피드백 가능) | 테스트 실행, 로그 기록 |
| `PostToolUseFailure` | 도구 실행 실패 후 | 도구 이름 | 아니오(피드백 가능) | 오류 알림, 교정 피드백 전달 |
| `Notification` | 사용자 확인이 필요할 때 | permission_prompt/idle_prompt 등 | 아니오 | 데스크톱/Feishu(Lark) 알림 전송 |
| `SubagentStart` | 서브에이전트 시작 시 | 에이전트 유형 이름 | 아니오 | 서브에이전트에 컨텍스트 주입 |
| `SubagentStop` | 서브에이전트 완료 시 | 에이전트 유형 이름 | 예 | 하위 작업 완료 검사 |
| `TaskCreated` | TaskCreate로 작업 생성 시 | matcher 미지원 | 예 | 네이밍 규칙 강제 |
| `TaskCompleted` | 작업 완료 표시 시 | matcher 미지원 | 예 | 테스트 통과 전 작업 종료 차단 |
| `Stop` | 메인 에이전트 완료 시 | matcher 미지원 | 예 | 작업 완료 알림, 품질 검사 |
| `StopFailure` | API 오류로 턴이 종료될 때 | 오류 유형 | 아니오(출력 무시) | 실패 기록, 경고 알림 전송 |
| `TeammateIdle` | 에이전트 팀원이 유휴 상태가 되기 직전 | matcher 미지원 | 예 | 품질 게이트 검사 강제 |
| `ConfigChange` | 설정 파일 변경 시 | user_settings/project_settings 등 | 예 | 설정 변경 감사 |
| `CwdChanged` | 작업 디렉터리 변경 시 | matcher 미지원 | 아니오 | direnv 환경 자동 로드 |
| `FileChanged` | 감시 중인 파일이 디스크에서 변경될 때 | 파일 이름(예: .envrc) | 아니오 | 환경 변수 핫 리로드 |
| `WorktreeCreate` | worktree 생성 시 | matcher 미지원 | 예(경로 반환) | 커스텀 VCS 작업 사본 구성 |
| `WorktreeRemove` | worktree 제거 시 | matcher 미지원 | 아니오 | 버전 관리 상태 정리 |
| `PreCompact` | 컨텍스트 압축 전 | manual/auto | 아니오 | 중요 컨텍스트 백업 |
| `PostCompact` | 컨텍스트 압축 완료 후 | manual/auto | 아니오 | 압축 요약 기록 |
| `Elicitation` | MCP 서버가 사용자 입력을 요청할 때 | MCP 서버 이름 | 예 | MCP 폼 자동 응답 |
| `ElicitationResult` | 사용자가 MCP 질의에 응답한 후 | MCP 서버 이름 | 예 | 응답 수정 또는 차단 |
| `SessionEnd` | 세션 종료 시 | clear/resume/logout 등 | 아니오 | 리소스 정리, 통계 저장 |

`matcher`가 필요 없는 이벤트(`Stop`, `SessionEnd` 등)는 **발생할 때마다 매번 트리거**됩니다. 이러한 이벤트에 `matcher`를 지정하더라도 조용히 무시됩니다.

### 2.3 Hook 입력: stdin으로 JSON 읽기

모든 command Hook은 **stdin을 통해 JSON 데이터를 전달받습니다**. 스크립트에서 stdin을 읽은 뒤 `jq` 등으로 필요한 필드를 파싱해 사용하면 됩니다.

공통 필드는 다음과 같습니다.

| 필드 | 설명 |
|------|------|
| `session_id` | 현재 세션 식별자 |
| `transcript_path` | 대화 기록 JSON 파일 경로 |
| `cwd` | 현재 작업 디렉터리 |
| `permission_mode` | 현재 권한 모드: `default`, `plan`, `acceptEdits`, `auto`, `dontAsk`, `bypassPermissions` |
| `hook_event_name` | 트리거된 이벤트 이름 |
| `agent_id` | 서브에이전트 고유 식별자(서브에이전트 내부에서 트리거된 경우에만 포함) |
| `agent_type` | 에이전트 이름(예: `"Explore"` 또는 커스텀 에이전트 이름) |

이벤트별로 고유한 추가 필드도 함께 전달됩니다. `PreToolUse`의 예시를 살펴보겠습니다.

```bash
#!/bin/bash
# .claude/hooks/block-rm.sh
# stdin에서 JSON을 읽어 실행할 명령 추출
COMMAND=$(jq -r '.tool_input.command')

if echo "$COMMAND" | grep -q 'rm -rf'; then
  # stderr로 출력된 내용은 에러 메시지로 Claude에 피드백됨
  echo "Blocked: rm -rf commands are not allowed" >&2
  exit 2  # 종료 코드 2 = 차단
fi

exit 0  # 종료 코드 0 = 허용
```

이 스크립트는 Bash 도구가 실행되기 직전마다 호출됩니다. 이때 stdin으로 전달되는 JSON은 대략 다음과 같은 형태입니다.

```json
{
  "session_id": "abc123",
  "transcript_path": "/home/user/.claude/projects/.../transcript.jsonl",
  "cwd": "/home/user/my-project",
  "hook_event_name": "PreToolUse",
  "tool_name": "Bash",
  "tool_input": {
    "command": "rm -rf /tmp/build"
  }
}
```

`PostToolUse`에는 `tool_response`(도구가 반환한 결과)가 추가로 포함되며, `Stop`에는 `stop_hook_active`(무한 루프 방지용 플래그)와 `last_assistant_message`(Claude의 마지막 응답 텍스트)가 포함됩니다.

### 2.4 두 가지 출력 방식: 종료 코드와 JSON

Hook의 출력 방식에 따라 Claude Code의 동작을 얼마나 정밀하게 제어할 수 있는지가 달라집니다.

**간단한 방식: 종료 코드(Exit Code)**

| 종료 코드 | 의미 | 동작 효과 |
|-----------|------|-----------|
| 0 | 성공 | 정상적으로 계속 진행. stdout이 JSON이면 파싱 |
| 2 | 차단 | stderr 내용이 Claude에게 피드백됨. 이벤트별 차단 효과는 상이 |
| 기타 | 비차단 오류 | 상세(verbose) 모드에 stderr가 표시되며 실행은 계속 진행 |

종료 코드 `2`는 이벤트에 따라 동작 방식이 다르므로 정확히 파악해 두어야 합니다.

| Hook 이벤트 | 차단 가능? | 종료 코드 2 반환 시 동작 |
|-------------|------------|--------------------------|
| `PreToolUse` | 예 | 도구 호출 차단 |
| `PermissionRequest` | 예 | 권한 거부 |
| `UserPromptSubmit` | 예 | 프롬프트 차단 및 컨텍스트에서 제거 |
| `Stop` | 예 | 종료 차단, Claude가 작업을 계속 진행 |
| `SubagentStop` | 예 | 서브에이전트 종료 차단 |
| `TeammateIdle` | 예 | 팀원의 유휴 전환 차단, 작업 계속 진행 |
| `TaskCreated` | 예 | 작업 생성 롤백 |
| `TaskCompleted` | 예 | 작업 완료 표시 차단 |
| `ConfigChange` | 예 | 설정 변경 적용 차단(`policy_settings` 제외) |
| `Elicitation` | 예 | MCP 질의 거부 |
| `ElicitationResult` | 예 | 응답 차단(동작이 `decline`으로 변경) |
| `WorktreeCreate` | 예 | 0이 아닌 모든 종료 코드가 생성 실패로 처리됨 |
| `PostToolUse` | 아니오 | Claude에게 stderr 표시 |
| `PostToolUseFailure` | 아니오 | Claude에게 stderr 표시 |
| `PermissionDenied` | 아니오 | 종료 코드와 stderr 무시(JSON의 `retry: true`로 재시도) |
| `Notification` | 아니오 | 사용자에게만 stderr 표시 |
| `SubagentStart` | 아니오 | 사용자에게만 stderr 표시 |
| `SessionStart` | 아니오 | 사용자에게만 stderr 표시 |
| `SessionEnd` | 아니오 | 사용자에게만 stderr 표시 |
| `CwdChanged` / `FileChanged` | 아니오 | 사용자에게만 stderr 표시 |
| `PreCompact` / `PostCompact` | 아니오 | 사용자에게만 stderr 표시 |
| `StopFailure` | 아니오 | 출력과 종료 코드 모두 무시 |
| `WorktreeRemove` | 아니오 | 실패 시 디버그 모드에서만 기록 |
| `InstructionsLoaded` | 아니오 | 종료 코드 무시 |

**고급 방식: JSON 출력**

종료 코드 `0`으로 종료하면서 stdout으로 JSON을 출력하면 훨씬 세밀하게 동작을 제어할 수 있습니다.

```bash
#!/bin/bash
# JSON 출력으로 PreToolUse 세밀하게 제어
COMMAND=$(jq -r '.tool_input.command')

if echo "$COMMAND" | grep -q 'rm -rf'; then
  # JSON을 출력하여 hookSpecificOutput으로 PreToolUse 동작 제어
  jq -n '{
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: "Destructive command blocked by hook"
    }
  }'
else
  exit 0  # 출력 없음 = 허용
fi
```

JSON 출력의 공통 필드는 다음과 같습니다.

| 필드 | 기본값 | 설명 |
|------|--------|------|
| `continue` | true | `false`면 hook 실행 후 Claude가 처리를 완전히 중단 |
| `stopReason` | 없음 | `continue`가 `false`일 때 사용자에게 표시할 메시지 |
| `suppressOutput` | false | `true`면 상세 모드 출력에서 stdout 숨김 |
| `systemMessage` | 없음 | 사용자에게 표시할 경고 메시지 |

결정(decision) 필드는 이벤트마다 다릅니다. `PreToolUse`는 `hookSpecificOutput.permissionDecision`(`allow`/`deny`/`ask`/`defer`)을 사용하고, `Stop`은 최상위 `decision: "block"`, `PostToolUse`는 최상위 `decision: "block"`과 `reason`을 사용합니다.

**출력 문자 수 상한**: Hook 출력이 컨텍스트에 주입될 때(`additionalContext`, `systemMessage` 또는 일반 stdout) 최대 **10,000자**로 제한됩니다. 이 한도를 초과한 출력은 파일로 저장되며, 컨텍스트에는 미리보기와 파일 경로로 대체되어 들어갑니다.

### 2.5 `if` 필드: 권한 규칙 문법 필터링

`matcher`로 도구 이름을 필터링하는 것 외에도, `if` 필드를 추가해 더 정밀한 2차 필터링을 수행할 수 있습니다. `if`는 **권한 규칙 문법**을 사용해 도구 이름과 인자를 함께 매칭합니다.

- `"Bash(git *)"`: git 명령만 매칭
- `"Edit(*.ts)"`: TypeScript 파일 편집만 매칭
- `"Bash(rm *)"`: `rm`으로 시작하는 명령만 매칭

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "if": "Bash(rm *)",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-rm.sh"
          }
        ]
      }
    ]
  }
}
```

`if`는 도구 관련 이벤트(`PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `PermissionRequest`, `PermissionDenied`)에서만 동작하며, 그 외 이벤트에 `if`를 설정한 hook은 전혀 실행되지 않습니다.

### 2.6 MCP 도구의 Hook 설정

MCP(AI를 외부 도구와 연결하기 위한 표준 프로토콜) 서버의 도구도 Hook에서는 일반 도구와 동일하게 취급되며, `mcp__<server>__<tool>` 네이밍 형식을 따릅니다.

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "mcp__memory__.*",
        "hooks": [
          {
            "type": "command",
            "command": "echo 'Memory operation: '$(jq -r '.tool_name') >> ~/mcp-operations.log"
          }
        ]
      },
      {
        "matcher": "mcp__.*__write.*",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/validate-mcp-write.sh"
          }
        ]
      }
    ]
  }
}
```

- `mcp__memory__.*`: Memory 서버의 모든 도구 매칭
- `mcp__.*__write.*`: 모든 서버에서 `"write"`를 포함하는 도구 매칭
- 설정 방식은 내장 도구와 완전히 동일하며, `matcher` 역시 정규 표현식으로 동작합니다.

### 2.7 Elicitation: MCP 서버의 능동적 사용자 질의

MCP 서버가 도구 실행 도중 사용자 입력(예: 폼 입력, 인증 확인)을 요청하면, Claude Code는 기본적으로 대화형 대화상자를 띄웁니다. `Elicitation`과 `ElicitationResult` 이벤트를 활용하면 hook이 **프로그래밍 방식으로 자동 응답**해 대화상자를 완전히 건너뛸 수 있습니다.

- `Elicitation` 이벤트: MCP 서버가 질의를 시작할 때 트리거되며, hook은 `accept`/`decline`/`cancel`을 반환할 수 있습니다.
- `ElicitationResult` 이벤트: 사용자가 응답한 뒤 결과를 MCP 서버로 보내기 전에 트리거되며, hook이 응답을 수정하거나 차단할 수 있습니다.

`matcher`는 MCP 서버 이름과 매칭됩니다. form 모드에서는 `requested_schema` 필드에 폼 스키마가 담기며, URL 모드에서는 브라우저 인증을 위한 `url` 필드가 제공됩니다.

### 2.8 Skills와 에이전트 내부의 Hooks

`settings.json`뿐 아니라 **Skills와 Subagent의 frontmatter 안에서도 직접 hooks를 정의**할 수 있습니다. 이렇게 정의한 hooks는 해당 컴포넌트의 라이프사이클에만 한정되어 동작하며, 컴포넌트가 활성화될 때 실행되고 작업이 끝나면 자동으로 정리됩니다.

Subagent의 경우 `Stop` hooks가 자동으로 `SubagentStop`으로 변환됩니다. 서브에이전트가 종료될 때 실제로 발생하는 이벤트가 `SubagentStop`이기 때문입니다.

```yaml
---
name: secure-operations
description: Perform operations with security checks
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/security-check.sh"
---
```

---

## 3. hippo의 실전 경험

> 💬 hippo: 아래 내용은 제가 실제 프로젝트에서 운영 중인 Hook 설정과 시행착오 경험입니다.

### 3.1 Hooks를 선호하는 이유

보안 규칙을 `CLAUDE.md`에 적어 두면 Claude가 간혹 놓칠 수 있지만, Hook으로 가로채면 100% 확실하게 실행됩니다.

예를 들어 `rm -rf` 실행을 막고 싶다고 가정해 보겠습니다.
- `CLAUDE.md`에 기재: 준수율 약 70%(Claude가 "깜빡"할 수 있음)
- Hook으로 차단: 100%(물리적 가드레일)

**보안 규칙에서는 확률론보다 결정론이 압도적으로 유리합니다.**

### 3.2 실제로 사용 중인 Hook 설정

제 블로그 프로젝트의 `.claude/settings.json`에 실제로 적용해 둔 설정입니다(간소화 버전).

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh"
          }
        ]
      },
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "if": "Bash(git commit *)",
            "command": "cd $CLAUDE_PROJECT_DIR && hexo clean && hexo generate 2>&1 | tail -5 || { echo 'Hexo 빌드 실패, 커밋이 차단되었습니다' >&2; exit 2; }"
          }
        ]
      }
    ],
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
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit|MultiEdit",
        "hooks": [
          {
            "type": "command",
            "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/screenshot-hook.sh"
          }
        ]
      }
    ]
  }
}
```

각 Hook의 역할은 다음과 같습니다.
- **PreToolUse Bash**: `rm -rf`, `git push --force` 같은 위험한 명령 차단
- **PreToolUse git commit**: 커밋 직전에 자동으로 `hexo generate`를 실행하고, 빌드가 실패하면 커밋을 차단
- **Stop**: 작업이 완료되면 데스크톱 알림과 Feishu(Lark) 알림을 전송(두 Hook이 병렬로 실행됨)
- **PostToolUse Write|Edit**: 파일 작성 후 자동으로 스크린샷을 찍어 블로그 렌더링 결과를 검증

**Hook vs Skill 선택 기준:**

| 시나리오 | Hook 사용 | Skill 사용 |
|----------|-----------|------------|
| 보안 규칙(우회 불가) | 예 | 아니오 |
| 커밋 전 테스트 강제 | 예 | 아니오 |
| 글쓰기 컨벤션 검사 | 아니오 | 예 |
| 배포 워크플로우 정의 | 아니오 | 예(트리거 지점은 Hook 활용 가능) |

### 3.3 핵심 원칙: Block-at-submit, not block-at-write

파일을 한 번 수정할 때마다 Claude를 멈춰 세우기보다, 계획한 작업을 끝까지 마치게 둔 뒤 `git commit`이라는 최종 게이트에서 일괄 검증하는 것이 좋습니다.

이유는 단순합니다. Claude가 하나의 작업을 완료하려면 보통 5~10개의 파일을 수정하게 됩니다. 매번 `Write`나 `Edit` 직후에 전체 빌드를 돌리면 속도가 느릴 뿐 아니라 작업 흐름도 계속 끊깁니다. 차라리 모든 수정을 끝낸 뒤 `git commit` 시점에 한 번에 검증하는 편이 훨씬 효율적입니다.

---

## 4. 자주 묻는 질문

**Q: Hook 스크립트는 어디에 두는 것이 좋습니까?**
A: `.claude/hooks/` 디렉터리에 두고 `"$CLAUDE_PROJECT_DIR"/.claude/hooks/xxx.sh` 형태로 참조하는 것을 권장합니다. 경로에 공백이 포함될 수 있으므로 반드시 큰따옴표로 감싸야 합니다.

**Q: 여러 개의 Hook은 어떤 순서로 실행됩니까?**
A: 매칭된 모든 Hook은 **병렬로 실행**되며, 동일한 명령은 자동으로 중복 제거됩니다(명령 문자열 기준 중복 제거).

**Q: Hook 실행이 타임아웃되면 어떻게 됩니까?**
A: command Hook의 기본 타임아웃은 600초이며, 설정에서 더 짧은 `timeout` 값을 지정할 수 있습니다.

```json
{
  "type": "command",
  "command": "long-running-script.sh",
  "timeout": 120
}
```

타임아웃이 발생하면 해당 Hook은 취소되고 비차단 오류로 간주되며, Claude는 실행을 계속 이어갑니다.

**Q: Hook은 어떻게 디버깅합니까?**
A: `claude --debug`로 실행해 Hook 실행 로그(매칭된 Hook 목록, 종료 코드, 출력 내용)를 확인할 수 있습니다. 또한 `Ctrl+O`로 상세 모드를 전환해 실시간 진행 상황을 볼 수도 있습니다.

**Q: 설정을 수정했는데 반영되지 않습니다.**
A: Claude Code는 시작 시점에 설정 스냅샷을 로드합니다. `settings.json`을 직접 편집하면 일반적으로 파일 감시기가 자동으로 변경을 감지합니다. 만약 반영되지 않았다면 Claude Code에서 `/hooks`를 입력해 Hook 브라우저를 열어 설정 상태를 확인해 보시기 바랍니다.

---

## 5. 보안 주의사항

Hooks는 임의의 shell 명령을 실행하므로 사용에 따른 책임은 사용자 본인에게 있습니다. 공식 문서에서는 다음 5가지 보안 모범 사례를 권장합니다.

1. **입력 검증 및 정제**: stdin으로 전달되는 JSON 데이터를 무조건 신뢰하지 않아야 합니다.
2. **shell 변수 따옴표 처리**: `$VAR` 대신 `"$VAR"`를 사용합니다.
3. **경로 탐색(Path Traversal) 차단**: 파일 경로에 `..`이 포함되어 있는지 검사합니다.
4. **절대 경로 사용**: 프로젝트 스크립트를 참조할 때는 `"$CLAUDE_PROJECT_DIR"`을 사용합니다.
5. **민감한 파일 건너뛰기**: Hook에서 `.env`, `.git/`, 키 파일 등을 처리하지 않도록 주의합니다.

모든 Hook을 일시적으로 비활성화하려면 설정 파일에 `"disableAllHooks": true`를 추가하면 됩니다. 기업 관리자는 `allowManagedHooksOnly`를 설정해 사용자 및 프로젝트 수준 Hook을 차단할 수 있습니다.

---

## 6. 요약

Hooks는 Claude Code의 결정론적 가드 메커니즘입니다. `CLAUDE.md`에 적어 둔 규칙은 Claude가 잊을 수 있지만, Hook은 100% 실행됩니다. 26가지 이벤트 유형, 4가지 hook 유형(`command`/`http`/`prompt`/`agent`), 2가지 출력 방식(종료 코드와 JSON), `if` 필드를 활용한 2차 필터링, 그리고 설정 구조만 익히면 Claude Code를 "똑똑하면서도 안전하게" 제어할 수 있습니다.

**다음 글**: [커스텀 Subagents 만들기](/ko/2026/03/19/ai-tools/official-docs/sub-agents/) -- 독립된 컨텍스트를 가진 서브에이전트를 만드는 방법을 살펴봅니다.

---

## 실전 사례

[Claude Code Hooks 실전: 작업 완료 자동 알림](/ko/2026/03/25/ai-tools/claude-code-hooks-practice/) -- Stop Hook으로 데스크톱 알림과 Feishu(Lark) 알림을 구현한 과정과 전체 시행착오 기록을 담았습니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Agent Skills(스킬 확장)](/ko/2026/03/21/ai-tools/official-docs/skills/)
- 다음 글: [공식 문서 정독: Subagents(서브에이전트)](/ko/2026/03/19/ai-tools/official-docs/sub-agents/)

---

*이 글은 [Hooks 레퍼런스 - Claude Code Docs](https://code.claude.com/docs/ko/hooks)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-04-08*
