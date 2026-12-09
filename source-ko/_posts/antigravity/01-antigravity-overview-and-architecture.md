---
title: "Google Antigravity란? AGY 가이드"
date: 2026-11-28 16:10:00
updated: 2026-11-28 16:15:00
tags:
  - Antigravity
  - Gemini
  - 워크플로우 및 입문
categories:
  - Antigravity 실전
series: antigravity
series_index: 1
description: "Google Antigravity(AGY)는 Google AI 코딩 Agent입니다. CLI·데스크톱·IDE·SDK 선택, .agents 구조·Claude Code 비교."
cover: /img/antigravity/01-overview-cover.webp
---

**Google Antigravity(약칭 AGY)**는 Google이 출시한 멀티 폼팩터 AI 코딩 Agent 제품군으로, `agy` CLI, Antigravity 2.0 데스크톱 앱, Antigravity IDE, Python SDK 네 가지 진입점을 제공하며 모두 동일한 도구 호출, 샌드박스 권한 및 `.agents/` 확장 체계를 공유합니다.

AGY를 처음 쓰기 시작할 때 가장 혼란스러운 부분은 보통 "어떻게 대화할 것인가"가 아니라 다음 네 가지입니다.

1. 공식에서 CLI, 2.0 데스크톱 앱, IDE, Python SDK 네 가지를 한꺼번에 제공하는데, 일상 작업에서는 어떤 것을 써야 할까요?
2. 설정 파일은 왜 `.agents/`, `~/.gemini/config/`, `~/.gemini/antigravity-cli/` 여러 경로에 나뉘어 있을까요?
3. Rules, Skills, Hooks, MCP, Plugins처럼 개념이 많은데, 첫날에는 무엇부터 설정해야 할까요?
4. 명령어를 실행할 때마다 등장하는 Sandbox(샌드박스)와 승인 규칙은 정확히 무엇을 차단하고 무엇을 허용할까요?

이 글에서는 이 네 가지 문제를 한 번에 정리합니다. 불필요한 개념 나열을 줄이고, 실무에서 바로 쓰이는 구조와 선택 기준, 그리고 실제 검증한 명령어 중심으로 설명합니다.

<!-- more -->

---

## 1. 네 가지 진입점, 하나의 실행 코어

Antigravity의 가장 편리한 점은 네 가지 제품 형태가 모두 동일한 Agent 실행 코어(도구 호출, 컨텍스트 관리, 샌드박스 실행, 확장 로딩 담당)를 공유하며 설정 역시 그대로 호환된다는 것입니다. 먼저 전체 계층 구조를 살펴봅니다.

![Google Antigravity (AGY) 4계층 아키텍처 개요](/img/antigravity/01-ecosystem-architecture.webp)

매일 네 가지 진입점 중 무엇을 선택할지는 역할이 명확하게 나뉩니다.

| 진입점 | 역할 | 언제 사용하는가 |
| :--- | :--- | :--- |
| **`agy` CLI** | 터미널 환경의 주력 CLI 도구, 대화형 TUI 및 `-p` 비대화형 모드 지원 | **일상적인 코딩, SSH 원격 서버 접속, CI 스크립트 작성**. 실행 속도가 가장 빠르며 본 시리즈의 중심 도구입니다 |
| **Antigravity 2.0** | 독립형 Electron 데스크톱 앱, 멀티 프로젝트 전환·예약 작업·우측 보조 패널 내장 | **여러 저장소를 동시에 모니터링**하거나 백그라운드 Subagents, Artifacts, 터미널 목록을 함께 확인해야 할 때 |
| **Antigravity IDE** | VS Code 기반으로 만든 AI-First 에디터 | 코드를 작성하면서 **Tab 자동 완성**(멀티라인 diff 예측 포함)과 **`Cmd+I` 선택 영역 인라인 수정**에 익숙할 때 |
| **Python SDK** | `pip install google-antigravity`, 코드 내부에서 비동기 Agent 실행 | 배치 코드 리뷰, 자동화 평가(Evaluation), 또는 프로그램에서 `thoughts` / `tool_calls`를 직접 가로채야 할 때 |

**추천 전략**: 첫날부터 네 가지를 모두 설치하고 익힐 필요는 없습니다. 평소 터미널과 Vim/VS Code에 익숙하다면 `agy` CLI만 설치해 바로 시작하는 것으로 충분합니다. 이후 여러 프로젝트를 병렬로 다뤄야 할 때 Antigravity 2.0을 추가로 열면 됩니다. 프로젝트의 `.agents/`와 전역 `~/.gemini/config/` 설정은 두 환경에서 자동으로 공유되므로 중복 설정할 필요가 없습니다.

---

## 2. 시행착오를 줄이는 사용법: 먼저 `/plan`, 그다음 코드 수정

터미널 Agent로 코딩할 때 가장 흔히 겪는 실패 패턴은 큰 요구사항을 한 줄로 던져 주고, Agent가 묻지도 따지지도 않고 파일 십여 개를 수정한 뒤에야 첫 단계부터 방향이 어긋났음을 깨달아 결국 `git reset`으로 되돌리는 상황입니다.

Antigravity는 복잡한 작업을 **탐색 → 계획 → 실행 → 검증** 4단계로 분리하며, 그 핵심 장치가 내장 `/plan` 모드와 **Artifacts(과정 문서, 예: 설계서 `implementation_plan.md`와 검증 기록 `walkthrough.md`)**입니다.

{% mermaid %}
flowchart TD
    U["1. 요구사항 전달"] --> E["2. 탐색: 코드와 설정을 먼저 읽고 파일은 바로 수정하지 않음"]
    E --> P["3. /plan 계획 수립: Implementation Plan 문서 출력"]
    P --> R{"4. 사람이 계획 검토"}
    R -- "방향 수정 / 제약 추가" --> P
    R -- "검토 완료" --> X["5. 실행: 코드 수정 + 샌드박스에서 명령어 실행"]
    X --> V{"6. 로컬 검증: 단위 테스트 / 빌드 / 화면 확인"}
    V -- "오류 발생, 추가 수정" --> X
    V -- "검증 통과" --> W["7. Walkthrough 요약 출력"]
{% endmermaid %}

실제로 사용해 보면 긴 프롬프트를 작성하는 것보다 다음 두 가지 습관이 훨씬 효과적입니다.

1. **수정 대상이 3개 파일을 넘어가면 먼저 `/plan`을 입력합니다**: 어떤 파일을 건드리고 어떻게 변경하며 어떻게 검증할지 먼저 문서로 정리하게 합니다. 계획서에서 한 줄을 고치는 것이 엉킨 코드 뭉치를 롤백하는 것보다 열 배는 수월합니다.
2. **"어떤 명령어를 통과하면 완료인지" 명확히 지정합니다**: 예를 들어 "수정 후 `pytest tests/api/`를 실행해 통과 확인" 또는 "`yarn build`로 빌드 오류 없음 확인"처럼 구체적으로 알려 줍니다. 로컬에서 실행 가능한 검증 명령어만 주어지면 Agent 스스로 대부분의 단순 문법 오류와 회귀 이슈를 루프 안에서 해결합니다.

---

## 3. 커스터마이징 디렉터리 구분과 첫날 설정 우선순위

Antigravity 문서를 처음 펼쳤을 때 가장 헷갈리기 쉬운 부분이 디렉터리 위치입니다. 아래 세 경로만 확실히 정리해 두면 이후로는 헷갈리지 않습니다.

- **프로젝트 단위 (Git에 커밋하여 팀 공유)**: 저장소 내의 `AGENTS.md` / `GEMINI.md`와 `.agents/` 디렉터리(`.agent/`, `_agents/`, `_agent/`도 호환). Agent는 현재 작업 디렉터리에서 Git 루트까지 상위로 탐색하며 경로상의 규칙을 자동으로 병합 및 중복 제거합니다.
- **로컬 전역 (모든 프로젝트 공유)**: `~/.gemini/config/` (전역 Rules, Skills, Hooks, MCP, Plugins 배치).
- **CLI 자체 설정**: `~/.gemini/antigravity-cli/settings.json` (모델, 권한, 터미널 동작 등).

동일한 이름의 설정이 충돌할 때 적용되는 우선순위는 **현재 프로젝트 디렉터리 > 프로젝트 `skills.json`/`plugins.json` 명시적 선언 > 로컬 전역 `~/.gemini/config/` > 내장 기본값** 순입니다.

### 6가지 확장 메커니즘, 처음부터 전부 설정할 필요는 없습니다

| 메커니즘 | 위치 / 파일명 | 로딩 시점 | 실제 용도 |
| :--- | :--- | :--- | :--- |
| **Rules** | `AGENTS.md` / `GEMINI.md` | 자동 탐색; 단일 파일 상한 `24 KB`, 공유 예산 `20,000 tokens` (초과 시 경로 포인터로 자동 축소되어 필요 시 읽기) | 프로젝트 디렉터리 구조 설명, 코드 스타일, 소통 언어, 절대 금지 규칙 명시 |
| **Skills** | `.agents/skills/<name>/SKILL.md` | **온디맨드 로딩** (평소에는 이름과 한 줄 설명만 주입하고, 해당 시나리오에 부합할 때만 전문과 `scripts/` 로드) | 릴리스 체크리스트, 단위 테스트 작성, PR 생성 등 정형화된 SOP 캡슐화 |
| **Hooks** | `.agents/hooks.json` | 6개 생명주기 시점에서 코드로 강제 실행 (`SessionStart` / `PreToolUse` / `PostToolUse` / `PreInvocation` / `PostInvocation` / `Stop`) | 위험 명령어 차단, 코드 수정 후 자동 lint 실행, 도구 파라미터 재작성(`overwrite`) |
| **MCP** | `mcp_config.json` | 세션 시작 시 서버 연결, 로컬 **Stdio** 및 원격 **Streamable HTTP** 지원 | 데이터베이스, Jira, Chrome DevTools, 사내 API 연동 |
| **Plugins** | `.agents/plugins/<name>/plugin.json` | 플러그인 활성화 시 패키지 전체 로드 | 위 네 가지 구성을 하나의 패키지로 묶어 프로젝트 간·팀 간 배포 |
| **멀티 Agent** | Subagents / `/swarm` / `run_workflow` | 조사 작업이나 대규모 분할 작업 시 수동 또는 자동 트리거 | 컨텍스트 격리, 다중 모듈 병렬 수정, `inherit`/`branch`/`share` 워크스페이스 모드 지원 |

구체적인 요구사항을 어느 메커니즘에 넣어야 할지 애매할 때는 아래 플로우차트를 따라 판단하면 됩니다.

{% mermaid %}
flowchart LR
    Q0["커스텀 요구"] --> Q1{"강제 차단이 필수인가?"}
    Q1 -- "예" --> A_HOOK["Hooks<br/>hooks.json"]
    Q1 -- "아니요" --> Q2{"모든 세션에 상시 적용?"}
    Q2 -- "예" --> A_RULE["Rules<br/>AGENTS.md"]
    Q2 -- "아니요" --> Q3{"특정 절차 / 외부 도구?"}
    Q3 -- "절차 SOP" --> A_SKILL["Skills<br/>SKILL.md"]
    Q3 -- "외부 서비스" --> A_MCP["MCP<br/>mcp_config.json"]
    Q3 -- "병렬 격리" --> A_MULTI["Subagents / Swarm"]
    Q3 -- "일회성 작업" --> A_BASE["직접 대화 + /plan"]

    A_HOOK -.->|"팀 배포 패키징"| A_PLUGIN["Plugin"]
    A_RULE -.-> A_PLUGIN
    A_SKILL -.-> A_PLUGIN
    A_MCP -.-> A_PLUGIN
{% endmermaid %}

**입문 시 선택 기준**: 첫 주에는 사실 **Rules(간결한 `AGENTS.md` 작성)** 하나만 챙겨도 충분합니다. 세 번 이상 반복 입력하게 되는 절차만 **Skill**로 추출하고, 모델이 계속 누락하거나 DB 삭제·코드 푸시처럼 반드시 막아야 하는 하드 제약이 생겼을 때 **Hooks**를 도입합니다. 첫날부터 Plugins와 멀티 Agent까지 구성할 필요는 없습니다.

---

## 4. 샌드박스와 권한: 오작동은 막고 반복 승인은 줄이는 구조

Agent에게 셸 명령어를 직접 실행하게 둘 때 가장 고민되는 지점은 두 가지입니다.
- 전면 허용하면 실수로 `rm -rf`를 실행하거나 프로젝트 외부 설정을 건드릴까 걱정됩니다.
- 모든 명령어를 수동 승인하게 두면 `ls`나 `git status`를 실행할 때마다 엔터를 눌러야 해서 사용하기 번거로워집니다.

Antigravity는 이 문제를 3계층으로 해결합니다. 먼저 `PreToolUse` Hook(설정한 경우)을 통과하고, 다음으로 권한 규칙 엔진(우선순위는 엄격히 **`Deny > Ask > Allow`**)의 판정을 거친 뒤, 마지막으로 OS 네이티브 **Terminal Sandbox**(Linux는 Kernel Namespaces, macOS는 Seatbelt `sandbox-exec`) 안에서 명령어를 실행합니다. 샌드박스 내부에서는 현재 워크스페이스와 임시 캐시만 접근할 수 있고 기본적으로 네트워크가 차단되므로, 안전한 명령어는 방해 없이 자동으로 실행 완료됩니다. 네트워크를 통한 의존성 설치, SSH 푸시, 워크스페이스 외부 파일 수정 등 샌드박스를 벗어나야 하는 경우에만 승인 팝업이 표시됩니다.

모델이 명령어 실행을 요청한 뒤 실제 실행되기까지의 전체 흐름은 다음과 같습니다.

{% mermaid %}
sequenceDiagram
    participant M as Gemini Agent
    participant H as PreToolUse Hook
    participant P as 권한 엔진<br/>(Deny > Ask > Allow)
    participant S as Terminal Sandbox<br/>(Namespace / Seatbelt)
    participant U as 사용자

    M->>H: run_command 실행 요청
    alt Hook이 deny 반환
        H-->>M: 사유와 함께 즉시 차단
    else Hook 통과 또는 overwrite로 파라미터 재작성
        H->>P: 명령어, 경로 및 네트워크 정책 검증
        alt Deny 일치
            P-->>M: 실행 거부
        else Allow 일치 또는 샌드박스 내 자동 허용
            P->>S: 격리된 샌드박스에서 명령어 실행
            S-->>M: 출력 결과 및 종료 코드 반환
        else Ask 일치 또는 샌드박스 외부 권한 필요
            P->>U: 승인 팝업 표시 (명령어 접두사 기준 Always Allow 가능)
            U-->>P: 승인 / 거부
            P-->>M: 실행 또는 거부 반환
        end
    end
{% endmermaid %}

권한 프리셋 모드는 네 단계로 제공됩니다. **Default**(기본 권장: 샌드박스 내부 자동 실행, 외부 실행 시 확인), **Auto**(일반적인 가역 명령어는 샌드박스 외부에서도 자동 허용), **Request Review**(샌드박스 비활성화, 건별 수동 승인), **Turbo**(전체 자동 허용)입니다. 전역 설정은 Default로 두고, 신뢰하는 개별 저장소에만 별도로 덮어쓰는 방식이 가장 쾌적합니다.

---

## 5. `agy` CLI 실측: 일상에서 실제로 자주 쓰는 명령어

아래는 로컬 Linux 환경에서 `agy v1.5.18`의 `agy --version`과 `agy --help` 전체 출력을 직접 캡처한 결과입니다.

![로컬 agy v1.5.18 실제 터미널 출력](/img/antigravity/01-agy-cli-help.webp)

옵션이 꽤 많아 보이지만, 일상 업무에서 실제로 자주 사용하는 명령어는 아래 네 그룹으로 압축됩니다.

### 1. 일상 실행 및 세션 이어가기

```bash
# 프로젝트 루트 디렉터리에서 시작
agy

# 이전 대화 이어가기(--continue의 축약형)
agy -c

# 세션 ID로 과거 대화 복원
agy -r <conversation-id>

# 시작 즉시 계획 모드로 진입하고 추론 강도를 높임
agy --mode plan --effort high

# 연관 저장소도 함께 컨텍스트에 마운트(여러 개 지정 가능)
agy --add-dir ../shared-proto
```

### 2. 스크립트 작성 및 CI 연동 (비대화형 모드)

```bash
# 대화형 인터페이스 없이 단발 실행 후 바로 결과 출력
agy -p "현재 브랜치의 main 대비 변경 사항을 점검하고 잠재적 회귀 리스크를 나열해 줘"

# jq나 스크립트로 후속 파싱하기 쉽도록 JSON Schema 형식 응답 강제
agy -p "package.json 의존성 리스크 점검" \
  --output-format json \
  --json-schema ./audit-schema.json
```

### 3. TUI에서 가장 유용한 단축 입력 및 슬래시 명령어

- `@`: 파일 경로, 디렉터리, 이전 세션, 규칙 또는 MCP 도구를 자동 완성합니다. 코드를 복사·붙여넣기하는 대신 `@src/router.ts`로 직접 참조하면 토큰도 절약되고 정확도도 훨씬 높습니다.
- `!`: 맨 앞에 `!`를 붙여 로컬 명령어(예: `!git status`)를 바로 실행합니다. 별도 창으로 전환할 필요가 없습니다.
- `/plan`: 설계 문서를 먼저 출력하고, 사용자가 검토 후 승인해야 코드 수정에 착수합니다.
- `/diff`: 터미널 안에서 변경된 코드 diff를 바로 확인합니다.
- `/compact`: 대화가 길어졌을 때 컨텍스트를 능동적으로 압축합니다.
- `/rewind` / `/fork`: 방향이 어긋났을 때 이전 지점으로 되돌리거나, 현재 시점에서 새 세션으로 분기해 다른 접근법을 시험해 볼 수 있습니다.

### 4. 확장 관리 서브커맨드

```bash
agy mcp list        # 현재 연결된 MCP 서비스 목록 확인
agy plugin list     # 설치된 플러그인 및 활성화 상태 확인
agy models          # 사용 가능한 모델 확인
agy agents          # 커스텀 Agent 목록 확인
```

---

## 6. Claude Code 사용자라면 이 비교표로 바로 매핑할 수 있습니다

기존에 Claude Code를 사용해 보셨다면 핵심 개념이 대부분 1:1로 대응되므로 처음부터 새로 외울 필요가 없습니다.

| 항목 | Claude Code | Antigravity (AGY) | 실제 사용 시 차이점 |
| :--- | :--- | :--- | :--- |
| 프로젝트 규칙 | `CLAUDE.md` | `AGENTS.md` / `GEMINI.md` | AGY는 현재 디렉터리에서 상위 경로로 올라가며 자동 병합하고, 규칙 전용 20k 토큰 예산을 가집니다 |
| 프로젝트 커스터마이징 디렉터리 | `.claude/` | `.agents/` (`.agent/` 호환) | Rules / Skills / Hooks / Plugins를 모두 이 디렉터리에 보관합니다 |
| 전역 설정 | `~/.claude/` | `~/.gemini/config/` (확장)<br/>`~/.gemini/antigravity-cli/` (CLI) | 확장 디렉터리는 CLI / 2.0 / IDE 간에 공유됩니다 |
| Skills | `.claude/skills/*/SKILL.md` | `.agents/skills/*/SKILL.md` | 작성 방식이 거의 동일하며, 둘 다 점진적 온디맨드 로딩을 사용합니다 |
| Hooks | `.claude/settings.json` 내 설정 | `.agents/hooks.json` | AGY에는 `PreInvocation` / `PostInvocation` 이벤트와 파라미터 `overwrite`가 추가되었습니다 |
| MCP 설정 | `.mcp.json` / `settings.json` | `~/.gemini/config/mcp_config.json` 또는 플러그인 내부 | Stdio와 Streamable HTTP를 지원합니다 (구버전 단독 SSE는 미지원) |
| 플러그인 호환성 | `.claude-plugin/plugin.json` | `plugins/<name>/plugin.json` | **`agy plugin import`(로컬 마이그레이션) 및 `install`(마켓플레이스/저장소 설치)로 Claude Code 확장 가져오기를 지원합니다** |
| 멀티 Agent | Subagents / Teams | Subagents + `/swarm` + `run_workflow` | `inherit`/`branch`/`share` 워크스페이스 모드와 Python 오케스트레이션 스크립트를 네이티브로 지원합니다 |

전환 초기에 가장 자주 겪는 두 가지 시행착오를 미리 짚어 둡니다.
1. AGY Hook의 입출력 JSON 키 이름은 모두 **camelCase**(예: `conversationId`, `transcriptPath`, `toolCall`)이므로 snake_case로 필드를 파싱하지 않도록 주의해야 합니다.
2. 네이티브 Antigravity 플러그인의 `hooks.json`은 반드시 플러그인 루트 디렉터리(`<plugin>/hooks.json`)에 직접 배치해야 합니다. `hooks/` 하위 디렉터리에 두면 런타임에서 인식하지 못합니다.

### 입문자가 가장 자주 묻는 질문 3가지

- **Google Antigravity(AGY)는 정확히 무엇인가요?** Google의 공식 AI 코딩 Agent 제품군입니다. 터미널 CLI, 2.0 데스크톱 앱, AI-First IDE, Python SDK를 `.agents/`와 `~/.gemini/config/` 기반의 동일한 규칙·확장 체계로 통합했으며, 샌드박스 실행, MCP, Hooks, 멀티 Agent 오케스트레이션을 지원합니다.
- **네 가지 진입점 중 첫날에는 무엇을 설치해야 하나요?** 일상 코딩, SSH 원격 작업, 스크립트 실행에는 `agy` CLI만 설치하면 충분합니다. 여러 저장소와 백그라운드 작업을 동시에 관리할 필요가 생겼을 때 Antigravity 2.0 데스크톱 앱을 추가하면 되며, 두 환경의 설정은 완전히 호환되므로 중복 구성할 필요가 없습니다.
- **Claude Code에서 넘어올 때 설정을 전부 새로 작성해야 하나요?** 아닙니다. Rules, Skills, Hooks 개념이 1:1로 대응되며, `agy plugin import`로 기존 Claude Code 플러그인과 확장을 바로 가져올 수 있습니다.

---

## 시리즈 내비게이션

- 목차: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
- 다음 편: [agy CLI 일상 워크플로우와 핵심 명령어](/ko/2026/11/28/antigravity/02-agy-cli-daily-workflow/)
