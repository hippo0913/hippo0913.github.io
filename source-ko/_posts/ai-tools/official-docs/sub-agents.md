---
title: "공식 문서 정독: Subagents(서브에이전트)"
date: 2026-03-19 23:00:00
updated: 2026-04-09 01:45:00
tags:
  - Claude Code
  - 멀티 Agent 오케스트레이션
categories: [AI 도구 시리즈]
series: claude-code
series_index: 11
description: "Subagents는 독립된 컨텍스트 윈도우에서 실행되는 전문 AI 어시스턴트로, 별도의 권한과 특정 도구 접근 제어를 갖습니다. 이 글에서는 설정 형식, 도구 제어, 포그라운드/백그라운드 실행 모드, memory/skills/mcpServers 신규 기능 및 주요 활용 패턴을 상세히 정리합니다."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/ko/sub-agents
---

> 💬 hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다.

---

## 1. 이 기능은 무엇인가

**Subagents(서브에이전트)** 는 자체 컨텍스트 윈도우(context window)에서 독립적으로 실행되는 전문 AI 어시스턴트입니다. 일종의 "전문가 팀"으로 이해할 수 있습니다. 메인 대화가 프로젝트 매니저라면, Subagent는 각 분야의 전문가로서 작업을 위임받아 자신만의 독립된 공간에서 처리한 뒤 결과 요약만 보고합니다.

핵심 특징은 각 Subagent가 고유한 시스템 프롬프트, 특정 도구 접근 권한, 독립적인 권한 제어를 가진다는 점입니다. Claude는 사용자가 정의한 `description` 필드를 바탕으로 언제 어떤 Subagent에게 작업을 위임할지 자동으로 판단합니다.

**왜 모든 작업을 메인 대화에서 처리하지 않고 Subagent를 사용해야 할까요?**

- **컨텍스트 보존**: 코드베이스 탐색이나 테스트 실행 같은 작업은 방대한 중간 출력을 만들어냅니다. 이를 독립된 컨텍스트 윈도우에서 실행하면 메인 대화가 오염되는 것을 막을 수 있습니다.
- **제약 강제**: `tools`와 `disallowedTools`를 통해 사용할 수 있는 도구를 제한할 수 있습니다. 예를 들어 코드 리뷰어에게는 읽기 전용 권한만 부여할 수 있습니다.
- **프로젝트 간 재사용**: `~/.claude/agents/` 디렉터리에 둔 사용자 레벨 Subagent는 모든 프로젝트에서 공통으로 적용됩니다.
- **특화된 동작**: 데이터 사이언티스트, 데이터베이스 분석가 등 특정 도메인에 맞춰 시스템 프롬프트를 최적화할 수 있습니다.
- **비용 제어**: `model` 필드를 활용해 특정 작업을 더 저렴한 모델(예: Haiku)로 라우팅할 수 있습니다.

**내장 Subagent 목록:**

| 에이전트 | 모델 | 도구 제한 | 용도 |
|------|------|----------|------|
| **Explore** | Haiku | 읽기 전용(Write/Edit 거부) | 코드베이스의 빠른 읽기 전용 탐색. 탐색 깊이는 quick/medium/very thorough 3단계 지원 |
| **Plan** | 상위 대화 상속 | 읽기 전용(Write/Edit 거부) | Plan 모드에서 자동 호출되어 계획 수립에 필요한 컨텍스트 수집 |
| **General-purpose** | 상위 대화 상속 | 전체 | 복잡한 다단계 작업 처리 |
| **statusline-setup** | Sonnet | `/statusline` 실행 시 | 상태 표시줄(Status Line) 설정 |
| **Claude Code Guide** | Haiku | Claude Code 기능 문의 시 | Claude Code 기능 관련 질문 답변 |

<!-- more -->

---

## 2. 공식 튜토리얼 정독

### 2.1 빠른 시작: `/agents` 명령어

공식적으로 추가된 대화형 관리 명령어 `/agents`를 사용하면 다음 작업을 수행할 수 있습니다.

- 사용 가능한 모든 Subagent 확인(내장, 사용자, 프로젝트, 플러그인)
- 안내에 따라 새 Subagent를 생성하거나 Claude가 자동으로 생성하도록 요청
- 기존 Subagent의 설정과 도구 접근 권한 편집
- 커스텀 Subagent 삭제
- 동일한 이름을 가진 Subagent 간의 우선순위 덮어쓰기(override) 현황 확인

비대화형 명령어인 `claude agents`를 사용하면 커맨드라인에서 모든 Subagent를 출처별로 그룹화해 나열하고 우선순위 덮어쓰기 상태까지 표시할 수 있습니다. 공식 문서에서 권장하는 Subagent 생성 및 관리 방식입니다.

### 2.2 설정 파일 형식과 도구 제어

#### 파일 형식

각 Subagent는 YAML frontmatter가 포함된 Markdown 파일로 정의합니다. frontmatter에 설정을 작성하고, 본문에 시스템 프롬프트를 적습니다.

```yaml
---
name: code-reviewer
description: Expert code review specialist. Proactively reviews code for quality, security, and maintainability. Use immediately after writing or modifying code.
tools: Read, Grep, Glob, Bash
model: inherit
memory: project
---

You are a senior code reviewer ensuring high standards.
As you review code, update your agent memory with patterns,
conventions, and recurring issues you discover.
```

`name`과 `description`만 필수이며 나머지는 모두 선택 항목입니다. 파일이 위치한 경로에 따라 적용 범위와 우선순위가 결정됩니다.

| 위치 | 적용 범위 | 우선순위 | 설명 |
|------|----------|--------|------|
| Managed settings | 조직 레벨 | 1(최우선) | 조직 관리자가 managed settings를 통해 배포 |
| CLI `--agents` 플래그 | 현재 세션 | 2 | JSON 형식으로 실행 시 전달 |
| 프로젝트 `.claude/agents/` | 현재 프로젝트 | 3 | 버전 관리에 포함해 팀원과 공유하는 것을 권장 |
| 사용자 `~/.claude/agents/` | 모든 프로젝트 | 4 | 개인 설정으로 모든 프로젝트에 적용 |
| Plugin의 `agents/` 디렉터리 | 해당 plugin이 활성화된 프로젝트 | 5(최하위) | plugin과 함께 설치 |

#### 도구 제어 3가지 방식

Subagent의 도구 접근은 세 가지 방식으로 제어할 수 있으며, 필요에 따라 조합해 사용할 수 있습니다.

**1. `tools`(허용 목록)** — 필요한 도구만 선별해 부여합니다.

```yaml
---
name: safe-researcher
description: 읽기 전용 리서치 에이전트
tools: Read, Grep, Glob, Bash
---
```

이 설정에서는 Read, Grep, Glob, Bash만 허용되므로 파일을 편집하거나 새로 작성할 수 없습니다.

**2. `disallowedTools`(거부 목록)** — 모든 도구를 상속하되 일부만 제외합니다.

```yaml
---
name: no-writes
description: 파일 쓰기를 제외한 모든 도구 상속
disallowedTools: Write, Edit
---
```

**3. PreToolUse hooks(조건부 규칙)** — 조건에 따라 동적으로 허용 여부를 판단하는 가장 정밀한 제어 방식입니다.

```yaml
---
name: db-reader
description: Execute read-only database queries
tools: Bash
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/validate-readonly-query.sh"
---

You are a database analyst with read-only access.
```

위 예시에서는 Bash 도구를 열어두었지만, hook 스크립트로 매 명령을 검증해 SELECT 쿼리만 허용합니다. 단순히 도구 단위로 막는 것보다 훨씬 세밀하게 제어할 수 있습니다.

`tools`와 `disallowedTools`를 동시에 설정하면, 먼저 `disallowedTools`를 적용해 제외할 도구를 제거한 뒤 남은 도구 풀에서 `tools`를 해석합니다.

#### 고급 설정 필드

| 필드 | 필수 | 설명 |
|------|------|------|
| `name` | 예 | 고유 식별자(소문자 알파벳과 하이픈 사용) |
| `description` | 예 | Claude가 언제 작업을 위임해야 하는지 설명하는 자연어 문구. 트리거 시점을 명확히 하려면 `"Use proactively"` 포함을 권장 |
| `tools` | 아니요 | 허용 목록. `Agent(agent_type)` 문법으로 생성 가능한 하위 에이전트 유형 제한 가능 |
| `disallowedTools` | 아니요 | 거부 목록. `tools`와 함께 지정하면 `disallowedTools`를 먼저 적용한 뒤 `tools`를 해석 |
| `model` | 아니요 | 모델 선택: `sonnet`/`opus`/`haiku`/전체 모델 ID/`inherit`(기본값: `inherit`) |
| `memory` | 아니요 | 영구 메모리 스코프: `user`/`project`/`local`. 활성화 시 `MEMORY.md` 상위 200줄 자동 로드 |
| `skills` | 아니요 | 시작 시 전체 Skill 내용을 주입(Subagent는 상위 대화의 Skills를 상속하지 않으므로 명시적 지정 필수) |
| `mcpServers` | 아니요 | MCP 서버 목록. 인라인 정의(해당 Subagent 전용) 및 문자열 참조(상위 세션 연결 공유) 지원 |
| `permissionMode` | 아니요 | 권한 모드: `default`/`acceptEdits`/`auto`/`dontAsk`/`bypassPermissions`/`plan` |
| `maxTurns` | 아니요 | Subagent가 중단되기 전까지 허용되는 최대 에이전트 턴 수 |
| `effort` | 아니요 | 추론 노력 수준(effort): `low`/`medium`/`high`/`max`(`max`는 Opus 4.6에서만 지원) |
| `isolation` | 아니요 | `worktree`로 설정 시 임시 git worktree에서 실행되며, 변경 사항이 없으면 자동 정리 |
| `background` | 아니요 | `true`로 설정 시 항상 백그라운드에서 실행 |
| `initialPrompt` | 아니요 | 메인 세션 에이전트(`--agent`)로 실행 시 자동으로 제출되는 첫 번째 사용자 턴 |
| `color` | 아니요 | 작업 목록과 트랜스크립트 표시 색상: `red`/`blue`/`green`/`yellow`/`purple`/`orange`/`pink`/`cyan` |
| `hooks` | 아니요 | 해당 Subagent에 한정된 라이프사이클 Hooks(`PreToolUse`/`PostToolUse`/`Stop`) |

**`model` 해석의 4단계 우선순위 체인**: `CLAUDE_CODE_SUBAGENT_MODEL` 환경 변수 > 호출 시 전달된 `model` 파라미터 > frontmatter의 `model` 필드 > 메인 대화의 모델.

**`permissionMode` 우선순위 규칙**: 상위 세션에 `bypassPermissions`가 설정되어 있으면 Subagent가 이를 덮어쓸 수 없습니다. 상위 세션이 `auto` 모드를 사용 중이라면 Subagent는 auto 모드를 상속하며 자체 `permissionMode` 필드는 무시됩니다. 이때 분류기(classifier)가 상위 세션과 동일한 block/allow 규칙으로 Subagent의 도구 호출을 평가합니다.

**`memory` 3단계 스코프:**

| 레벨 | 저장 위치 | 특징 |
|------|----------|------|
| `user` | `~/.claude/agent-memory/<name>/` | 전역 범위로 모든 프로젝트에서 공유 |
| `project` | `.claude/agent-memory/<name>/` | 버전 관리 가능, 팀 전체가 공유 |
| `local` | `.claude/agent-memory-local/<name>/` | git에 커밋하지 않고 개인 로컬 환경에서만 사용 |

memory를 활성화하면 Subagent에 Read/Write/Edit 도구가 자동으로 부여되며, `MEMORY.md`의 상위 200줄 또는 25KB 중 먼저 도달하는 분량을 컨텍스트로 자동 로드합니다. 동시에 제한을 초과할 경우 `MEMORY.md`를 정리하라는 지침도 함께 주입됩니다. 덕분에 Subagent가 여러 세션에 걸쳐 지식을 축적할 수 있습니다. 공식 문서에서는 버전 관리를 통해 팀과 쉽게 공유할 수 있도록 `project` 스코프를 기본값으로 권장합니다.

**`mcpServers` 2가지 형식:**

```yaml
# 인라인 정의: 이 subagent에만 한정되며 시작 시 연결, 완료 시 연결 해제
mcpServers:
  - playwright:
      type: stdio
      command: npx
      args: ["-y", "@playwright/mcp@latest"]

# 문자열 참조: 부모 세션의 기존 MCP 연결 공유
mcpServers:
  - github
```

인라인 정의는 특정 Subagent에서만 쓰는 MCP 서버에 적합하며, 메인 대화의 컨텍스트를 소모하지 않습니다. 반면 문자열 참조는 상위 세션에 이미 수립된 MCP 연결을 그대로 공유할 때 사용합니다.

### 2.3 호출 방식, 실행 모드 및 주요 패턴

#### 3가지 호출 방식

**1. 자연어(Claude가 위임 여부를 판단)**: 프롬프트에서 Subagent를 언급하면 Claude가 `description` 필드를 참고해 위임 여부를 판단합니다.

```text
Use the test-runner subagent to fix failing tests
```

**2. @-mention(실행 보장)**: `@`를 입력한 뒤 자동 완성 목록에서 Subagent를 선택하면 해당 Subagent의 실행이 보장됩니다.

```text
@"code-reviewer (agent)" look at the auth changes
```

직접 입력할 수도 있습니다. 로컬 Subagent는 `@agent-<name>`으로, 플러그인 Subagent는 `@agent-<plugin-name>:<agent-name>`으로 참조합니다. 플러그인 Subagent는 자동 완성 목록에 `<plugin-name>:<agent-name>` 형식으로 표시됩니다.

**3. `--agent` 플래그(세션 전체 대체)**: Subagent의 시스템 프롬프트가 기본 Claude Code 시스템 프롬프트를 완전히 대체하며, 세션 전체가 해당 Subagent의 컨텍스트에서 실행됩니다.

```bash
claude --agent code-reviewer
```

`.claude/settings.json`에서 기본 에이전트로 지정할 수도 있습니다.

```json
{
  "agent": "code-reviewer"
}
```

#### 포그라운드 vs 백그라운드

| 항목 | 포그라운드 Subagent | 백그라운드 Subagent |
|------|--------------|---------------|
| 실행 방식 | 완료될 때까지 메인 대화를 블로킹 | 병렬 실행되며 메인 대화를 블로킹하지 않음 |
| 권한 상호작용 | 권한 요청과 확인 질문을 사용자에게 전달 | 사전 승인된 권한을 상속하며, 미승인 작업은 자동 거부 |
| 추가 질의 | 사용자와 대화형 상호작용 가능 | 도구 호출이 실패하더라도 Subagent 실행은 계속 진행 |
| 트리거 방식 | 기본 동작 또는 `"run in foreground"` 요청 | `"run in background"` 요청 또는 frontmatter에 `background: true` 설정 |
| 전환 | 실행 중 Ctrl+B로 백그라운드 전환 가능 | — |

백그라운드 작업 비활성화:

```bash
export CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1
```

#### 주요 패턴

**1. 대용량 출력 작업 격리**: 테스트 러너가 독립된 컨텍스트에서 테스트를 실행하고 요약 결과만 메인 대화로 반환하도록 하여, 방대한 테스트 로그가 메인 컨텍스트를 오염시키는 것을 방지합니다.

**2. 병렬 리서치**: 여러 Subagent를 동시에 실행해 코드베이스의 서로 다른 모듈을 각자 독립적으로 탐색하게 한 뒤, 결과를 하나로 취합합니다.

**3. Subagent 체이닝**: coordinator Subagent가 여러 전문 Subagent를 순차적으로 호출해 다단계 워크플로우를 수행합니다.

```yaml
---
name: coordinator
description: Coordinates work across specialized agents
tools: Agent(worker, researcher), Read, Bash
---
```

여기서 `Agent(worker, researcher)` 문법은 coordinator가 `worker`와 `researcher` 두 가지 하위 에이전트만 생성할 수 있도록 제한합니다. 괄호 없이 `Agent`만 적으면 모든 유형의 하위 에이전트를 생성할 수 있고, `tools`에서 `Agent`를 완전히 생략하면 어떠한 하위 에이전트도 생성할 수 없습니다. 주의할 점은 이 제한이 `claude --agent`를 통해 메인 스레드로 실행되는 에이전트에만 적용된다는 것입니다. Subagent 자체는 또 다른 하위 에이전트를 생성할 수 없으므로, 일반 Subagent 정의 안에 `Agent(agent_type)`을 적어도 동작하지 않습니다.

#### Hooks 설정

Subagent의 Hooks는 두 가지 계층으로 설정합니다.

**Frontmatter 내부**(해당 Subagent에만 적용):

| 이벤트 | 트리거 시점 |
|------|----------|
| `PreToolUse` | Subagent가 도구를 사용하기 직전 |
| `PostToolUse` | Subagent가 도구를 사용한 직후 |
| `Stop` | Subagent가 작업을 완료할 때(`SubagentStop`으로 자동 변환) |

**`settings.json` 프로젝트 레벨**(전역 적용):

| 이벤트 | Matcher | 트리거 시점 |
|------|---------|----------|
| `SubagentStart` | Agent type name | 임의의 Subagent가 실행을 시작할 때 |
| `SubagentStop` | Agent type name | 임의의 Subagent가 실행을 마칠 때 |

```json
{
  "hooks": {
    "SubagentStart": [
      {
        "matcher": "db-agent",
        "hooks": [
          { "type": "command", "command": "./scripts/setup-db-connection.sh" }
        ]
      }
    ]
  }
}
```

특정 Subagent를 비활성화하려면 `settings.json`에서 `permissions.deny`와 `Agent(name)`을 조합하거나 CLI 플래그를 사용합니다.

```json
{
  "permissions": {
    "deny": ["Agent(Explore)", "Agent(my-custom-agent)"]
  }
}
```

```bash
claude --disallowedTools "Agent(Explore)"
```

#### Skills 및 `/btw`와의 차이점

| 메커니즘 | 실행 위치 | 도구 접근 | 적합한 시나리오 |
|------|----------|----------|----------|
| **Subagent** | 독립된 컨텍스트 윈도우 | 제한 가능 | 대용량 출력, 도구 권한 제한, 비용 제어 |
| **Skills** | 메인 대화 컨텍스트 내부 | 메인 대화 상속 | 메인 컨텍스트에서 실행되는 재사용 가능한 프롬프트 |
| **/btw** | 기존 컨텍스트 조회 | 도구 접근 불가 | 새 작업 없이 기존 대화 내용을 빠르게 확인 |

Subagent는 상위 대화의 Skills를 상속하지 않으므로, 필요한 Skill은 반드시 frontmatter에 명시적으로 나열해야 합니다.

#### 재개 가능한(Resumable) Subagent

Subagent는 호출될 때마다 새 인스턴스와 깨끗한 컨텍스트를 생성합니다. 처음부터 다시 시작하지 않고 기존 Subagent 작업을 이어가려면 Claude에게 재개(resume)를 요청할 수 있습니다. 재개된 Subagent는 전체 대화 이력을 유지한 채 직전에 멈춘 지점부터 작업을 이어갑니다.

Subagent가 작업을 마치면 Claude는 해당 agent ID를 전달받습니다. `SendMessage` 도구(`CLAUDE_CODE_SUBAGENT_MODEL` 환경 변수 및 agent teams 활성화 필요)의 `to` 필드에 이 agent ID를 지정해 재개할 수 있습니다. 중지된 Subagent가 `SendMessage`를 수신하면 별도의 `Agent` 호출 없이 백그라운드에서 자동으로 재개됩니다.

트랜스크립트(transcript)는 메인 대화와 별도로 영구 저장됩니다. 메인 대화의 컨텍스트 압축(compaction)은 Subagent에 영향을 주지 않으며, 세션을 재시작한 뒤에도 동일 세션을 복원해 작업을 이어갈 수 있습니다. 자동 정리 주기는 `cleanupPeriodDays` 설정으로 제어합니다(기본값 30일). 트랜스크립트 파일 경로는 `~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl`입니다.

자동 압축은 기본적으로 컨텍스트 용량의 약 95%에 도달할 때 트리거됩니다. `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` 환경 변수에 더 낮은 비율(예: `50`)을 설정하면 더 이른 시점에 압축을 실행할 수 있습니다. 압축 이벤트는 트랜스크립트 파일에 기록되며, `preTokens` 필드에서 압축 직전의 토큰 사용량을 확인할 수 있습니다.

### 2.4 공식 예제 상세 분석

#### 코드 리뷰어: 읽기 전용 + 구조화된 출력

```yaml
---
name: code-reviewer
description: Expert code review specialist. Proactively reviews code for quality, security, and maintainability. Use immediately after writing or modifying code.
tools: Read, Grep, Glob, Bash
model: inherit
memory: project
---

You are a senior code reviewer ensuring high standards.
As you review code, update your agent memory with patterns,
conventions, and recurring issues you discover.

When invoked:
1. Run git diff to see recent changes
2. Focus on modified files
3. Begin review immediately

Provide feedback organized by priority:
- Critical issues (must fix)
- Warnings (should fix)
- Suggestions (consider improving)
```

이 예제는 몇 가지 핵심 설계 포인트를 보여줍니다. `tools`에 읽기 전용 도구(Read/Grep/Glob/Bash)만 포함하고 Edit/Write는 제외해 코드를 조회만 하고 수정하지 못하도록 제한했습니다. `memory: project` 설정 덕분에 리뷰를 거듭하면서 코드베이스의 패턴과 컨벤션을 점진적으로 축적합니다. 또한 출력 결과를 Critical/Warnings/Suggestions 3단계로 구분해 피드백 구조가 명확합니다.

#### 디버거: 수정 가능 + 전체 워크플로우

```yaml
---
name: debugger
description: Debugging specialist for errors, test failures, and unexpected behavior. Use proactively when encountering any issues.
tools: Read, Edit, Bash, Grep, Glob
---

You are an expert debugger specializing in root cause analysis.

When invoked:
1. Capture error message and stack trace
2. Identify reproduction steps
3. Isolate the failure location
4. Implement minimal fix
5. Verify solution works

Focus on fixing the underlying issue, not the symptoms.
```

`code-reviewer`와 달리 `debugger`에는 버그 수정을 위해 `Edit` 도구가 추가되어 있습니다. 워크플로우 역시 진단 → 원인 위치 특정 → 수정 → 검증까지 완결된 흐름을 갖춥니다.

#### 데이터 사이언티스트: 도메인 특화 + 모델 라우팅

```yaml
---
name: data-scientist
description: Data analysis expert for SQL queries, BigQuery operations, and data insights. Use proactively for data analysis tasks and queries.
tools: Bash, Read, Write
model: sonnet
---

You are a data scientist specializing in SQL and BigQuery analysis.

When invoked:
1. Understand the data analysis requirement
2. Write efficient SQL queries
3. Use BigQuery command line tools (bq) when appropriate
4. Analyze and summarize results
5. Present findings clearly
```

여기서는 `model: sonnet`을 지정해 작업을 Sonnet 모델로 라우팅했습니다. 최상위 추론 성능까지는 필요 없는 데이터 분석 작업에서 비용을 효과적으로 절감할 수 있습니다. 공식 문서에서 업데이트된 설명 역시 SQL과 BigQuery 시나리오에 초점을 맞추고 쿼리 효율성과 비용 제어를 강조하는 방향으로 더 구체화되었습니다.

#### 데이터베이스 쿼리 검증기: Hook 기반 조건부 제어

```yaml
---
name: db-reader
description: Execute read-only database queries
tools: Bash
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "./scripts/validate-readonly-query.sh"
---

You are a database analyst with read-only access.
Execute SELECT queries to answer questions about the data.
```

검증 스크립트 `validate-readonly-query.sh`:

```bash
#!/bin/bash
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

if [ -z "$COMMAND" ]; then
  exit 0
fi

if echo "$COMMAND" | grep -iE '\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE)\b' > /dev/null; then
  echo "Blocked: Write operations not allowed. Use SELECT queries only." >&2
  exit 2
fi

exit 0
```

이 예제는 단순히 `tools`를 제한하는 것보다 훨씬 강력합니다. Bash 도구를 허용하되 `PreToolUse` hook으로 매 호출 직전에 명령 내용을 검증해 SELECT 쿼리만 통과시킵니다. 이러한 조건부 제어는 `tools`/`disallowedTools`만으로는 구현할 수 없습니다. 도구 목록은 "Bash를 쓸 수 있는가"만 결정하지만, Hook은 "Bash 안에서 무엇을 실행할 수 있는가"까지 제어합니다.

---

## 3. hippo의 실전 경험

> 💬 hippo: 실제 사용하면서 겪은 시행착오 경험입니다.

### 단일 책임이 제1원칙입니다

처음 Subagent를 쓸 때는 코드 리뷰, 테스트 실행, 문서 작성까지 한 번에 다 하는 "만능형" 설정을 몇 개 만들어 두었습니다. 그러자 Claude가 어떤 상황에서 어떤 에이전트를 호출해야 할지 헷갈려 호출 타이밍이 뒤죽박죽이 되었고, 출력 품질도 들쑥날쑥했습니다.

이후 단일 책임 원칙에 따라 `test-runner`(테스트 실행 전담), `changelog-writer`(변경 로그 업데이트 전담), `code-reviewer`(코드 리뷰 전담)로 역할을 분리했습니다. 핵심은 `description`에 `"Use proactively after code changes"`처럼 트리거 시점을 분명히 명시하는 것입니다. 이렇게 해두면 Claude의 위임 판단이 훨씬 정확해집니다.

### `memory`로 세션 간 지식 축적하기

`code-reviewer`에 `memory: project`를 적용하자, 매번 리뷰를 진행하면서 코드베이스 패턴, 팀 컨벤션, 자주 발생하는 문제를 `MEMORY.md`에 기록하기 시작했습니다. 몇 차례 반복하자 리뷰 품질이 눈에 띄게 올라갔습니다. 프로젝트 고유의 스타일과 안티패턴을 이미 "기억"하고 있기 때문입니다.

이 기능은 반복적으로 실행되며 도메인 지식을 쌓을 가치가 있는 Subagent에 특히 잘 맞습니다. 반면 `changelog-writer`처럼 일회성 성격이 강한 작업에는 굳이 `memory`를 켤 필요가 없습니다.

### 선택 전략: 메인 대화 vs Subagent vs Skill

| 시나리오 | 선택 | 이유 |
|------|------|------|
| 빠른 버그 수정 | 메인 대화 | 잦은 주고받기와 컨텍스트 공유가 필요 |
| 전체 테스트 스위트 실행 | Subagent | 출력량이 방대하고 최종 요약만 필요 |
| 재사용 가능한 리뷰 체크리스트 | Skill | 메인 컨텍스트 안에서 실행되며 도구와 컨텍스트를 공유 |
| 이전 논의 내용 빠르게 확인 | `/btw` | 도구 실행 없이 기존 대화 내용만 조회 |

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Hooks 레퍼런스](/ko/2026/03/27/ai-tools/official-docs/hooks/)
- 다음 글: [공식 문서 정독: MCP로 Claude Code를 외부 도구와 연결하기](/ko/2026/03/18/ai-tools/official-docs/mcp/)

---

*이 글은 [Subagents - Claude Code Docs](https://code.claude.com/docs/ko/sub-agents)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-04-09*
