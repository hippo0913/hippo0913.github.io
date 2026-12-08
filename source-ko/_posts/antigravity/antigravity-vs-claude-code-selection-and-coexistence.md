---
title: "Google Antigravity (AGY) vs Claude Code 실전 선택 기준과 듀얼 도구 협업 가이드"
date: 2026-12-08 12:15:00
updated: 2026-12-08 12:15:00
tags:
  - Antigravity
  - Claude Code
  - 엔지니어링 실전
  - 워크플로우 및 입문
categories:
  - Antigravity 실전
description: "Google Antigravity (AGY)와 Claude Code를 실무에서 집중적으로 사용한 뒤 정리한 8가지 핵심 엔지니어링 차원 비교: 제품 형태, Rules/Skills 예산, Hooks 가로채기 및 재작성, 멀티 Agent 오케스트레이션, OS 샌드박스까지 해부하고 시나리오별 선택 의사결정 트리와 단일 저장소 무충돌 공존 아키텍처를 제시합니다."
cover: /img/antigravity/agy-vs-claude-code-cover.webp
---

이 블로그에는 현재 비슷한 규모의 실전 연재가 두 시리즈 있습니다. 하나는 43편으로 완결한 **Claude Code** 연재(입문 정독 + 엔지니어링 시행착오)이고, 다른 하나는 21편 규모의 **Google Antigravity (약칭 AGY)** 연재(공식 모듈 해부 + 로컬 엔지니어링)입니다. 두 도구 모두 실제 서비스 저장소에서 장기간 메인 개발 도구로 굴려 온 덕분인지, 요즘 가장 자주 받는 질문도 "어떻게 설치하나요?"에서 훨씬 현실적인 한 마디로 바뀌었습니다.

> **Google Antigravity와 Claude Code 중 대체 무엇을 써야 하나요? 이미 한쪽을 잘 세팅해 두었는데 갈아탈 가치가 있을까요, 아니면 아예 둘 다 같이 쓰는 게 나을까요?**

이 글에서는 공식 홍보 문구를 되풀이하거나 "누가 누구를 압도한다" 식의 소모적인 줄 세우기를 하지 않습니다. **일상적인 코드 작성, 프로젝트 리딩, 장시간 자동화 운영**에서 직접 체감한 경험을 바탕으로 세 가지 핵심을 명확히 정리합니다.

1. **8가지 핵심 엔지니어링 차원의 실전 비교** (화려한 홍보 문구 뒤에 가려지기 쉬운 내부 메커니즘의 차이를 낱낱이 풀어냅니다)
2. **시나리오별 선택 의사결정 트리** (어떤 작업에서 AGY가 더 매끄러운지, 언제 Claude Code가 더 단단한지, 어떤 상황에서 듀얼 운영의 투자 대비 효과가 가장 큰지 정리합니다)
3. **단일 저장소 무충돌 공존 아키텍처** (`AGENTS.md` + `CLAUDE.md`, Skills, MCP, Hooks를 하나의 단일 진실 공급원(Single Source of Truth)으로 수렴시켜, 설정 파일이 두 갈래로 벌어지는 문제를 원천 차단하는 방법을 다룹니다)

<!-- more -->

---

## 1. 8가지 핵심 엔지니어링 차원 실전 비교

두 도구는 겉보기에는 매우 닮아 있습니다. 둘 다 터미널 CLI를 제공하고, MCP를 지원하며, Rules/Skills/Hooks와 멀티 Agent 기능을 갖추고 있습니다. 하지만 멀티 저장소, CI 자동화, 장시간 컨텍스트 작업에 몇 주 이상 실전 투입해 보면 내부 설계 철학의 분기가 뚜렷하게 드러납니다.

| 비교 차원 | Google Antigravity (AGY) | Claude Code | 실전 체감 차이 |
| :--- | :--- | :--- | :--- |
| **제품 형태 및 진입점** | 4-in-1 통합: `agy` CLI + Antigravity 2.0 데스크톱 앱 + 독립 IDE + Python SDK가 동일한 설정을 공유 | `claude` CLI를 중심으로 VS Code / JetBrains 플러그인, Desktop, Web, Remote Control 제공 | AGY는 데스크톱 멀티 세션 모니터링과 내장 IDE의 일체감이 뛰어나고, Claude Code는 순수 터미널의 경쾌함과 생태계 플러그인의 폭이 성숙함 |
| **규칙 탐색 및 예산 제어** | `AGENTS.md` / `GEMINI.md`와 `.agents/rules/` 지원, 단일 파일 상한 **24 KB**, 명시적인 **20,000 토큰 예산 및 단계적 축소 메커니즘** 제공 | `CLAUDE.md`(전역/프로젝트/하위 디렉터리) + `.claude/rules/` 중심, `@path` 참조 및 자동 메모리 지원 | AGY는 "규칙을 너무 길게 써서 컨텍스트가 넘치는 사고"를 막는 단단한 가드레일이 있고, Claude Code는 작성이 자유로운 대신 규칙이 비대해지면 주의력이 분산되기 쉬움 |
| **Skills 및 명령어 로딩** | `SKILL.md`에 완전한 YAML frontmatter 강제(`name` 누락 시 무시됨), 설계 단계부터 온디맨드 점진적 공개(progressive disclosure) 적용 | `.claude/skills/`와 `.claude/commands/` 지원, frontmatter 없는 형식도 호환되며 커뮤니티 기성 스킬 팩이 매우 풍부 | Claude Code는 초기 진입 시 허용 범위가 넓어 편하고, AGY는 검증이 엄격한 대신 팀이 트리거 설명을 규격화하도록 자연스럽게 유도함 |
| **Hooks 가로채기 및 재작성** | `hooks.json`에서 `PreToolUse` / `PostToolUse` / `Stop` 등 이벤트 지원, 도구 파라미터를 직접 수정하는 **`overwrite`**와 무한 루프 방지용 `continuationActive` 제공 | `settings.json`에 명령 훅을 정의하고 종료 코드와 JSON 출력으로 차단, 컨텍스트 주입, 마무리 검증 수행 | AGY는 안전 플래그 자동 보강 같은 파라미터 제자리 재작성(in-place rewrite)이 매끄럽고, Claude Code는 훅 규약이 간결해 커뮤니티 참고 예제가 가장 많음 |
| **멀티 Agent 오케스트레이션** | 3단계 계층: `Subagents`(경량 위임) + `/swarm`(공유 보드 기반 다역할 협업) + `run_workflow`(Python 오케스트레이션 스크립트), `inherit`/`branch`/`share` 워크스페이스 격리 지원 | 내장 `Agent` / 커스텀 `.claude/agents/` 서브에이전트, `isolation: "worktree"` 격리 및 백그라운드 실행 지원 | 일반적인 병렬 분업은 양쪽 모두 강력하지만, **코드 기반 오케스트레이션**(팬아웃/집계/다단계 파이프라인)에서는 AGY의 `run_workflow`와 `/swarm`이 확연히 유리함 |
| **예약 실행 및 백그라운드 자동화** | 내장 `/schedule`(일회성 타이머 + Cron)과 `sidecar.json` 상주 백그라운드 서비스, 헤드리스 `agy -p` 지원 | 내장 `/loop` 및 Scheduled Tasks, 헤드리스 `claude -p`, 공식 GitHub Actions / GitLab CI 템플릿 제공 | AGY는 세션 안에서 비동기 대기와 Sidecar를 바로 붙여 돌리기 좋고, Claude Code는 공식 CI/CD 연동 템플릿이 즉시 투입 가능한 수준으로 잘 갖춰져 있음 |
| **보안 샌드박스 및 권한 엔진** | `Deny > Ask > Allow` 규칙 트리 + 네이티브 OS 터미널 샌드박스(기본적으로 네트워크와 작업 디렉터리 외부 쓰기를 격리하며, 단일 명령어에만 온디맨드 `BypassSandbox` 적용) | 세밀한 허용/차단 목록 + 다단계 권한 모드(Default / Plan / AcceptEdits / Bypass) + 샌드박스 모드 | AGY의 "기본 샌드박스 자동 실행 + 필요한 단일 명령어만 권한 상승" 모델은 연속 자동화 중 승인 팝업이 훨씬 적고, Claude Code의 권한 세분화는 팀 감사 관점에서 매우 직관적임 |
| **확장 개발 및 프로그래밍 인터페이스** | 공식 `google-antigravity` 비동기 Python SDK 제공, `thoughts`와 강타입 `tool_calls`를 스트리밍으로 직접 소비해 단언(assertion) 가능 | Claude Agent SDK + `claude -p --output-format stream-json` | Agent를 사내 평가 파이프라인이나 서비스 오케스트레이션에 내장할 때, AGY의 강타입 `tool_calls` 스트림은 접착 코드(glue code)를 크게 줄여 줌 |

{% note info %}
**먼저 "마이그레이션"과 "선택"을 구분해 두세요**: 이미 Claude Code나 Cursor에서 AGY로 단방향 이전하기로 결정하셨다면, 파일 매핑 표, 도구 이름 변환 시 주의사항, `migrate-agent-settings` 4단계 가역 마이그레이션 절차는 [Python SDK 확장 개발과 Claude Code 완벽 마이그레이션 비교](/ko/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)에 모두 정리해 두었습니다. 이 글에서는 "어떻게 고를지"와 "둘을 어떻게 함께 잘 쓸지"에 집중합니다.
{% endnote %}

---

## 2. 실전 선택 의사결정 트리: 언제 어떤 도구를 써야 할까?

"어느 쪽의 종합 점수가 더 높은가"를 고민하기보다, 이번 주에 본인이 가장 많은 시간을 쓰는 주력 워크플로우 유형으로 바로 나누어 보는 편이 훨씬 정확합니다.

{% mermaid %}
flowchart TD
    START["현재 주력 작업 성격 정의"] --> Q1{"핵심 요구가 멀티 세션 병렬 작업 /<br/>Python 워크플로우 오케스트레이션 / 네이티브 샌드박스 장기 실행인가?"}
    Q1 -->|"예"| AGY["메인으로 Google Antigravity (AGY) 선택<br/>/swarm · run_workflow · 2.0 데스크톱 앱 활용"]
    Q1 -->|"아니요"| Q2{"핵심 요구가 단일 저장소 심층 리팩터링 /<br/>초경량 CLI 상호작용 / 기성 GitHub Actions CI인가?"}
    Q2 -->|"예"| CC["메인으로 Claude Code 선택<br/>CLAUDE.md · Worktree Subagents · CI 템플릿 활용"]
    Q2 -->|"아니요"| Q3{"팀원마다 선호 도구가 다르거나,<br/>듀얼 모델 교차 리뷰 / 할당량 상호 보완이 필요한가?"}
    Q3 -->|"예"| DUAL["단일 저장소 듀얼 도구 공존 아키텍처<br/>핵심 규칙 공유 + 얇은 어댑터 + 교차 Review"]
    Q3 -->|"아니요"| TRIAL["단일 저장소에서 각 도구로 3일씩 실무 테스트<br/>정답률과 수동 개입 횟수로 최종 결정"]
{% endmermaid %}

### 1. Google Antigravity (AGY)를 메인으로 두면 좋은 4가지 시나리오

- **장시간 무인 폐루프(closed-loop) 실행이 필요할 때**: 예를 들어 코드 수정 후 로컬 빌드 → 원격 푸시 → `/schedule`로 GitHub Actions 모니터링 → 배포 완료 후 Chrome DevTools로 실환경 검증까지 이어지는 작업입니다. AGY의 기본 터미널 샌드박스가 읽기 전용 및 로컬 빌드 명령어의 90%를 확인 팝업 없이 통과시켜 주므로, 사람이 화면 앞에 붙어 승인 버튼을 계속 누를 필요가 없습니다.
- **고강도 멀티 Agent / 파이프라인 오케스트레이션**: 긴 기술 문서를 한 번에 6개 언어로 병렬 번역하고 일괄 품질 게이트를 돌리거나, `run_workflow`로 수십 개 모듈을 팬아웃 감사한 뒤 리포트를 집계하는 작업에 매우 강합니다.
- **여러 프로젝트와 멀티 클라이언트를 동시에 다룰 때**: Antigravity 2.0 데스크톱 앱, Remote Control, 독립 IDE가 모두 하나의 `~/.gemini/config/`를 공유하므로 터미널에서 작업하다 데스크톱 앱으로 넘어가 병렬 세션 상태를 살피는 흐름이 매끄럽습니다.
- **Agent를 Python 자동화 평가 체계에 직접 편입할 때**: `google-antigravity` SDK로 `tool_calls` 경계를 직접 단언하는 방식이 CLI stdout을 수동 파싱하는 것보다 훨씬 안정적입니다.

### 2. Claude Code를 메인으로 두면 좋은 4가지 시나리오

- **복잡한 레거시 코드베이스의 심층 추론과 대규모 리팩터링**: 수십 개 파일에 걸친 비즈니스 로직 추적, 숨어 있는 동시성 버그 진단, 일괄 아키텍처 개편처럼 경계 조건 파악과 보수적인 코드 판단력이 중요한 영역에서는 Claude 모델이 여전히 최상위권입니다.
- **순수 터미널 미니멀리즘 + 검증된 커뮤니티 생태계**: 이미 팀에 `CLAUDE.md`, 검증된 커뮤니티 Skills, 공식 `claude-code-action`(GitHub PR 자동 Review 및 수정)이 자리 잡았다면 굳이 도구를 바꾸기 위해 기존 파이프라인을 갈아엎을 이유가 없습니다.
- **세밀한 대화형 개발 리듬**: 터미널에서 짧은 호흡으로 Plan Mode를 자주 열어 설계를 맞춘 뒤 단계적으로 실행하는 워크플로우에 Claude Code의 반응성이 매우 잘 맞습니다.
- **CI/CD 네이티브 연동**: GitHub Actions, GitLab CI, Slack 연동 문서와 템플릿이 충실해 팀 단위 도입 장벽이 가장 낮습니다.

### 3. 언제 아예 "듀얼 도구 공존"으로 가는 것이 가장 유리할까?

일상 개발이 이미 AI 코딩에 깊게 의존하는 단계에 접어들면, 단일 도구만 쓸 때 반드시 두 가지 천장에 부딪힙니다. 바로 **할당량/속도 제한(rate limit)**과 **단일 모델 특유의 사고 사각지대**입니다. 한쪽을 메인 구현 담당으로, 다른 쪽을 독립 리뷰어이자 할당량 백업으로 배치하면, 한 도구만 100점짜리로 튜닝하려 애쓰는 것보다 훨씬 높은 한계 효용을 얻을 수 있습니다.

---

## 3. 단일 저장소 무충돌 공존 아키텍처 (Single Source of Truth)

많은 개발자가 듀얼 도구를 2주 만에 포기하는 이유는 단 하나입니다. **저장소 안에 `AGENTS.md`, `CLAUDE.md`, `.agents/skills/`, `.claude/skills/`, 그리고 두 벌의 Hooks가 나란히 놓여 있다 보니 한쪽을 고치고 다른 쪽을 깜빡하면서 규칙이 점점 어긋나기 때문입니다.**

설정 표류(configuration drift)를 막는 핵심 원칙은 한 줄로 요약됩니다. **비즈니스 규칙과 검증 스크립트는 단 한 벌만 작성(Single Source of Truth)하고, 각 도구 전용 디렉터리는 얇은 어댑터 계층으로만 유지합니다.**

{% mermaid %}
flowchart LR
    SSOT["저장소 단일 진실 공급원<br/>docs/ai-conventions.md<br/>scripts/guard-check.py"] --> AGY_ADAPT["AGY 어댑터 계층<br/>AGENTS.md (인덱스 참조)<br/>.agents/hooks.json<br/>.agents/skills/"]
    SSOT --> CC_ADAPT["Claude Code 어댑터 계층<br/>CLAUDE.md (@docs/ai-conventions.md)<br/>.claude/settings.json<br/>.claude/skills/"]
    AGY_ADAPT --> RUNTIME_A["agy CLI / 2.0 / IDE"]
    CC_ADAPT --> RUNTIME_C["claude CLI / VS Code / CI"]
{% endmermaid %}

### 1. 권장 저장소 디렉터리 레이아웃

팀 저장소 루트를 아래와 같이 계층화해 모든 공통 로직이 도구 비의존 경로에 위치하도록 설계합니다.

```text
your-repo/
├── docs/
│   └── ai-conventions.md          # 단일 진실 공급원: 아키텍처 경계, 테스트 명령어, 커밋 규칙, 금지 영역
├── scripts/
│   └── ai-guard.py                # 도구 비의존 검증 스크립트(이중 프로토콜 stdin JSON 인식)
├── AGENTS.md                      # AGY 진입점(2~4 KB 이내 유지, 핵심 규칙 참조)
├── CLAUDE.md                      # Claude Code 진입점(@docs/ai-conventions.md로 불러오기)
├── .agents/
│   ├── rules/                     # AGY 경로 glob 기준 세밀한 조건부 규칙
│   ├── skills/                    # YAML frontmatter 표준을 갖춘 공유 Skill 원본 디렉터리
│   └── hooks.json                 # AGY 라이프사이클 훅, scripts/ai-guard.py 호출
└── .claude/
    ├── skills -> ../.agents/skills  # 또는 CI 동기화 검증으로 SKILL.md 이중 관리 방지
    └── settings.json              # Claude Code 훅 및 권한, 동일하게 scripts/ai-guard.py 호출
```

### 2. `AGENTS.md`와 `CLAUDE.md`의 얇은 어댑터 작성법

**300줄짜리 규칙을 두 파일에 복사·붙여넣기하지 마세요.** 공통 제약 사항은 전부 `docs/ai-conventions.md`로 모으고, 양쪽 진입점 파일에는 각 도구 고유의 동작 지침 15~30줄만 남깁니다.

- **`CLAUDE.md` 예시** (Claude Code의 네이티브 `@` 파일 전개 기능 활용):

```markdown
# Project Instructions (Claude Code)

@docs/ai-conventions.md

## Claude Code Specific
- 핵심 모듈을 수정하기 전에 먼저 Plan Mode로 전환해 영향 범위를 정렬합니다.
- 병렬 조사나 독립 리팩터링 하위 작업에는 `isolation: "worktree"` 서브에이전트를 우선 사용합니다.
```

- **`AGENTS.md` 예시** (AGY의 24 KB 단일 파일 상한과 간결한 컨텍스트 예산 원칙 준수):

```markdown
# Project Instructions (Antigravity)

이 프로젝트의 모든 아키텍처 제약, 테스트 명령어 및 배포 금지 규칙은 `docs/ai-conventions.md`에서 통합 관리합니다.
코드 수정이나 배포 작업을 수행하기 전에 반드시 해당 문서를 먼저 읽고 그 규칙을 따르세요.

## Antigravity Specific
- 빌드와 테스트는 기본 터미널 샌드박스에서 우선 실행하고, 네트워크·인증이 필요한 단일 명령어만 권한 상승을 요청합니다.
- 다중 파일 팬아웃 감사나 일괄 리팩터링이 필요할 때는 Subagents 또는 `run_workflow`를 우선 사용합니다.
```

{% note warning %}
**자주 밟는 함정 하나**: `AGENTS.md`나 `CLAUDE.md` 안에 상대방 도구 전용 툴 이름을 하드코딩하지 마세요(예: "반드시 `Bash` 도구를 호출할 것" 또는 "반드시 `run_command`를 사용할 것"). 규칙 문서에는 **엔지니어링 의도와 검증 명령어**만 명시하고(예: "커밋 전에 반드시 `pytest tests/unit`을 실행해 종료 코드 0을 확인할 것"), 실제 어떤 내부 도구를 호출할지는 각 런타임에 맡겨야 합니다.
{% endnote %}

### 3. Skills 재사용과 MCP 지연 로딩으로 컨텍스트 폭주 방지

- **Skills는 한 벌만 관리하되 더 엄격한 규격으로 작성**: AGY는 `SKILL.md`에 완전한 YAML frontmatter(`name`이 디렉터리 이름과 정확히 일치하고 `description`이 비어 있지 않아야 함)를 요구하지만, Claude Code는 이 형식을 하위 호환합니다. 따라서 **모든 `SKILL.md`를 AGY 규격에 맞춰 `.agents/skills/`에 작성**하고, 심볼릭 링크나 동기화 스크립트로 `.claude/skills/`에 노출하면 한 파일로 양쪽을 모두 커버할 수 있습니다.
- **MCP는 온디맨드로 활성화하고 상시 전체 로딩 금지**: 두 도구 모두 십여 개 MCP Server의 수백 개 도구 Schema를 첫 턴 컨텍스트에 한꺼번에 밀어 넣는 상황을 가장 경계해야 합니다. 매일 필수적인 범용 MCP 1~2개만 전역에 두고, 프로젝트 전용 DB·모니터링·브라우저 MCP는 저장소 단위 설정으로 분리하거나 지연 로딩 프록시로 필요할 때만 깨우세요(구체적인 구현 방법은 [MCP 지연 로딩 프록시와 Chrome 세션 탭 그룹](/ko/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) 참고).

### 4. 스크립트 하나로 양쪽 Hooks를 동시에 처리하는 "이중 프로토콜" 기법

AGY와 Claude Code의 Hook은 둘 다 `stdin`으로 JSON을 전달받지만, 필드명과 도구 이름이 조금씩 다릅니다(예: 셸 실행 도구가 한쪽은 `run_command`, 다른 쪽은 `Bash`). `scripts/ai-guard.py` 진입점에 10줄짜리 정규화 어댑터만 두면 하나의 게이트 로직으로 두 도구를 동시에 통제할 수 있습니다.

```python
import json
import sys

def normalize_hook_event(raw: dict) -> tuple[str, str]:
    """(논리 동작 유형, 명령어 또는 대상 경로)를 통합 추출해 AGY와 Claude Code를 모두 지원합니다."""
    tool = raw.get("tool_name") or raw.get("tool") or ""
    tool_input = raw.get("tool_input") or raw.get("input") or {}

    if tool in ("run_command", "Bash"):
        cmd = tool_input.get("CommandLine") or tool_input.get("command") or ""
        return "shell", cmd
    if tool in ("edit_file", "write_file", "Edit", "Write", "MultiEdit"):
        target = tool_input.get("Path") or tool_input.get("file_path") or ""
        return "file_write", target
    return "other", ""

if __name__ == "__main__":
    payload = json.load(sys.stdin)
    kind, value = normalize_hook_event(payload)
    # 아래에 통합 차단 로직 작성: 예) 직접 push --force 실행 또는 .env 자격 증명 수정 금지
    if kind == "shell" and "git push" in value and "--force" in value:
        print("Blocked: force-push is forbidden by project policy.", file=sys.stderr)
        sys.exit(2)
```

이 이중 프로토콜 패턴은 실무 저장소에서 관리 부담을 크게 줄여 줍니다. Python AST 수준의 정적 코드 검사와 읽기 전용 DB 방어선까지 포함한 실전 사례는 [프로젝트 단위 `.agent/` 격리, 듀얼 프로토콜 Hooks 및 읽기 전용 DB/Redis 플러그인 실전](/ko/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)에서 자세히 확인할 수 있습니다.

---

## 4. 듀얼 도구 일상 협업을 위한 3가지 고효율 전략

진정으로 `1 + 1 > 2`를 만드는 방법은 "오늘은 A 쓰고 내일은 B 쓰는" 식의 무작위 전환이 아니라, 같은 배포 파이프라인 안에서 두 도구에 서로 다른 역할을 부여하는 것입니다.

### 전략 1: 교차 Code Review (단일 모델 사각지대 제거)

같은 모델이 코드를 작성하고 곧바로 스스로 리뷰하면, 방금 전 추론하던 관성 때문에 경계 버그를 그대로 놓치기 쉽습니다. 실무에서 가장 간단하면서도 효과가 확실한 방식은 다음과 같습니다.
- **구현 담당**(AGY 또는 Claude Code 중 하나)이 독립 브랜치에서 기능 구현과 단위 테스트를 완료합니다.
- **리뷰 담당**(반대편 도구를 읽기 전용 모드나 Review Skill로 실행)이 `git diff master...HEAD`를 직접 읽으며 로직 누락, 동시성 경쟁 조건(race condition), 롤백 리스크, 과도한 설계를 집중 점검합니다.
- 리뷰 피드백을 다시 구현 담당에 전달해 수정 및 수렴합니다.

이 단계는 보통 2~3분이면 끝나지만, "단위 테스트는 전부 초록불인데 프로덕션에서 터지는" 경계 결함을 꽤 안정적으로 걸러 냅니다.

### 전략 2: 장시간 파이프라인은 AGY에, 복잡한 핵심 리팩터링은 Claude Code에 배치

- **AGY가 맡는 엔지니어링 배포 체인**: 로컬 빌드 → 자동 일괄 수정/다국어 번역 → 커밋·푸시 → `/schedule`로 CI 상태 추적 → Chrome DevTools 실환경 검증. 기본 샌드박스와 멀티 Agent 병렬 처리로 번거롭고 시간 걸리는 구간을 완전 자동화합니다.
- **Claude Code가 맡는 고밀도 설계 난제**: 요구사항이 모호할 때의 대안 트레이드오프 분석, 거대한 레거시 모듈의 점진적 리팩터링, 핵심 알고리즘 및 데이터 구조 재설계.

### 전략 3: 할당량 분산과 장애 시 무중단 이어 달리기

AI 도구를 집중적으로 쓰다 보면 특정 플랫폼에서 피크 시간대 속도 제한, 모델 응답 지연, 긴 세션의 컨텍스트 노화가 간헐적으로 발생합니다. 3절의 방식대로 **단일 진실 공급원(`docs/ai-conventions.md` + 공유 Skills + 이중 프로토콜 Hooks)**을 미리 구축해 두었다면, 제한에 걸린 순간 `git status`로 작업 트리만 확인한 뒤 반대편 도구를 열어 같은 계획 문서를 읽혀 즉시 이어 달릴 수 있습니다. 프로젝트 규칙을 처음부터 다시 설명할 필요가 전혀 없습니다.

---

## 5. 요약 및 블로그 내 원스톱 심화 가이드

한 줄로 정리하면 다음과 같습니다.

- **하나만 골라 시작한다면**: **멀티 클라이언트 통합, 기본 샌드박스 장기 실행, 멀티 Agent 및 Python 오케스트레이션**이 중요하다면 **Google Antigravity (AGY)**로 시작하세요. **순수 터미널 심층 리팩터링, 성숙한 커뮤니티 생태계, 공식 CI 템플릿**이 우선이라면 **Claude Code**가 잘 맞습니다.
- **장기 집중 개발 환경이라면**: 양자택일에 매달리기보다 20분만 투자해 저장소를 **`docs/ai-conventions.md` 단일 진실 공급원 + 얇은 어댑터 + 이중 프로토콜 Hooks** 구조로 정비해 두세요. 두 도구가 서로를 검증하고 백업해 주는 강력한 조합으로 바뀝니다.

각 도구를 더 깊이 파고들고 싶다면, 이 블로그에 정리된 전체 연재 목차에서 필요한 구간으로 바로 이동해 보세요.

- **Google Antigravity 메인 시리즈 (15편)**: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
- **AGY 엔지니어링 심화 시리즈 (6편)**: [Google Antigravity (AGY) 엔지니어링 실전 · 목차](/ko/2026/11/28/antigravity/antigravity-advanced-series-index/)
- **AGY 실전 FAQ 빠른 참조**: [Google Antigravity (AGY) 핵심 실전 FAQ: 설치·로그인, /fork 분기 세션, Browser Extension 및 멀티 세션 시행착오 빠른 참조](/ko/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- **Claude Code에서 단방향 마이그레이션**: [Python SDK 확장 개발과 Claude Code 완벽 마이그레이션 비교](/ko/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)
- **Claude Code 메인 시리즈 (32편)**: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- **Claude Code 실전 심화 (11편)**: [Claude Code 실전 심화 · 목차](/ko/2026/04/07/ai-tools/claude-code-advanced-series-index/)
