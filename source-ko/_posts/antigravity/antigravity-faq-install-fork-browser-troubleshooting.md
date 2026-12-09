---
title: "Antigravity FAQ: 설치·/fork·확장"
date: 2026-12-07 19:30:00
updated: 2026-12-07 19:30:00
tags:
  - Antigravity
  - Gemini
  - 워크플로우 및 입문
categories:
  - Antigravity 실전
description: "Google Antigravity(AGY) FAQ: 설치·로그인, /fork·/rewind 차이, 브라우저·에디터 확장, Python SDK·Claude Code 비교."
cover: /img/antigravity/faq-troubleshooting-cover.webp
---

**Google Antigravity(약칭 AGY)**를 "한번 써볼까" 수준에서 "매일 메인 도구로 코딩" 단계까지 끌어올리면, 부딪히는 시행착오는 꽤 특정 영역에 집중됩니다. 저와 주변 엔지니어들이 가장 자주 막히고 검색창에서 반복해 찾던 질문을 정리해 보니 크게 여섯 가지로 좁혀졌습니다.

1. **AGY는 정확히 무엇인가요?** CLI, 2.0 데스크톱 앱, IDE, Python SDK 네 가지 중 무엇부터 설치해야 하나요?
2. **설치와 첫 로그인을 마친 뒤**, CLI 환경이 제대로 잡혔는지 어떻게 확인하고 과거 세션과 권한 설정은 어디에 저장되나요?
3. **`/fork` 분기 세션(Fork Chat)은 어떻게 쓰나요?** `/rewind`, `/compact`, `/swarm`의 `fork`와는 무엇이 다른가요?
4. **IDE 확장과 브라우저 자동화는 어떻게 선택하나요?** Antigravity IDE 내장 기능, `agy acp` 에디터 플러그인, `/browser`, Chrome DevTools MCP는 각각 언제 쓰나요?
5. **언제 `agy -p` 기반 셸 스크립트 대신 Python SDK를 도입해야 하나요?**
6. **이미 Claude Code를 쓰고 있는데**, Antigravity와는 무엇이 다르고 기존 설정을 매끄럽게 옮길 수 있나요?

이 글에서는 장황한 설명을 줄이고, **"질문 → 한 줄 결론 → 바로 복사해 쓰는 명령어 / 주의사항 비교표"** 구성으로 핵심 FAQ를 빠르게 훑어볼 수 있도록 정리했습니다. 각 주제 아래에는 시리즈의 심화 글을 연결해 두었으니, 필요할 때 바로 이어서 확인하실 수 있습니다.

<!-- more -->

---

## 1. Google Antigravity (AGY)란 무엇인가? 4가지 진입점 중 무엇부터 설치할까?

**한 줄 결론**: Google Antigravity는 Google이 선보인 AI-first 엔지니어링 개발 플랫폼이며 `agy`가 그 커맨드라인 진입점입니다. 동일한 코어 Agent와 Rules, Skills, Hooks, MCP 설정을 **CLI, 2.0 데스크톱 앱, IDE, Python SDK** 네 가지 클라이언트에서 그대로 공유해 실행할 수 있습니다.

첫날 무엇부터 시작할지 고민된다면 네 가지를 한꺼번에 열 필요 없이, 본인의 주 작업 환경에 맞는 진입점 하나만 고르시면 됩니다.

| 진입점 형태 | 핵심 포지션 | 가장 잘 맞는 사용자 / 시나리오 | 심화 가이드 |
| :--- | :--- | :--- | :--- |
| **`agy` CLI** | 경량 터미널 대화형 TUI + 헤드리스 `-p` 스크립트 모드 | 터미널/tmux에 익숙하고 빠른 응답을 선호하며 CI/셸 스크립트와 연동하려는 엔지니어 | [`agy` CLI 설치와 일상 워크플로우](/ko/2026/11/28/antigravity/02-agy-cli-daily-workflow/) |
| **Antigravity 2.0 데스크톱 앱** | 독립 Electron 앱, 멀티 세션 나란히 보기 + 예약 작업 + 보조 패널 | 여러 Agent를 동시에 모니터링하거나 모바일 Remote Control 원격 승인, 예약 작업을 관리할 때 | [Antigravity 2.0 데스크톱과 Remote Control](/ko/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) |
| **Antigravity IDE** | VS Code 기반 독립 AI-first 에디터 | Tab 멀티라인 자동완성, `Cmd+I`/`Ctrl+I` 인라인 코드 수정 + 사이드바 Agent 연동이 필요할 때 | [Antigravity IDE와 브라우저 자동화](/ko/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) |
| **Python SDK** | `google-antigravity` 비동기 프로그래밍 인터페이스 | 백엔드 서비스, 자동 평가 파이프라인, 자체 오케스트레이터 안에 Agent를 직접 내장할 때 | [Python SDK와 Claude Code 마이그레이션 가이드](/ko/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) |

전체 디렉터리 구조와 샌드박스 메커니즘부터 먼저 체험해 보고 싶다면 [Google Antigravity(AGY)란? 입문 아키텍처, 4가지 진입점과 설치 주의사항](/ko/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)을 먼저 읽어보시는 것을 권장합니다.

---

## 2. `agy` 설치, 첫 로그인 및 환경 점검 빠른 참조

**한 줄 결론**: `agy`를 설치한 직후에는 `agy install`로 환경 변수와 셸 연동을 맞추고, `agy models` / `agy usage`로 인증 및 할당량 상태를 확인한 뒤 `~/.gemini/antigravity-cli/settings.json`이 정상 적용되었는지 점검하면 됩니다.

CLI를 막 설치했을 때 가장 자주 겪는 문제는 "설치 실패"가 아니라, 인증 상태·사용 가능한 모델 목록·이전 세션 관리 명령어를 어디서 확인해야 할지 헷갈리는 경우입니다. 아래 실측 명령어 묶음으로 30초 만에 전체 환경 자가 점검을 마칠 수 있습니다.

```bash
# 1. 환경 변수 및 셸 통합 초기화 또는 복구
agy install

# 2. 현재 버전, 사용 가능한 옵션 및 하위 명령어 확인
agy --help

# 3. 로그인 상태 확인 및 현재 계정의 사용 가능 모델·할당량 조회
agy models
agy usage

# 4. 설치된 MCP Server 및 플러그인 상태 확인
agy mcp list
agy plugin list

# 5. 로컬 이전 세션 목록 조회 또는 정리 (list / compact / clean 지원)
agy conversations list
```

{% note info %}
**설정 파일은 어디에 있나요? 두 디렉터리만 기억하면 충분합니다**:
- **전역 설정**: `~/.gemini/antigravity-cli/settings.json`(CLI 기본 동작, 모델, 승인 모드)과 `~/.gemini/config/`(프로젝트 간 공유하는 `AGENTS.md`, Skills, MCP, Plugins)
- **프로젝트 단위 설정**: `<저장소 루트>/.agents/`(현재 저장소에만 적용되는 Rules, Skills, Hooks. Git에 그대로 커밋해 팀 전체가 공유하기 좋습니다)
{% endnote %}

일상적으로 실행할 때마다 세션 안에서 모드나 추론 깊이를 수동으로 바꾸기 번거롭다면, 시작 명령어에 아예 플래그를 고정해 두는 편이 편합니다.

```bash
# 플랜 모드 + 높은 추론 깊이로 시작하고 터미널 샌드박스 활성화
agy --mode plan --effort high --sandbox

# 현재 디렉터리의 가장 최근 대화 이어가기 (-c는 --continue와 동일)
agy -c

# 세션 ID로 특정 이전 대화 복원 (-r은 --conversation / --resume와 동일)
agy -r <conversation-id>
```

---

## 3. `/fork` 분기 세션(Fork Chat)은 어떻게 쓰나요? `/rewind`·`/compact`와의 경계

**한 줄 결론**: 현재의 전체 컨텍스트를 그대로 보존한 채 "방안 B"를 안전하게 실험해 보고 싶을 때는 **`/fork`**, 방향이 어긋나 몇 턴 전으로 되돌리고 싶을 때는 **`/rewind`**, 방향은 맞지만 컨텍스트가 가득 차갈 때는 **`/compact`**를 사용합니다.

많은 분이 `antigravity fork chat`을 검색하는 이유는 사실 똑같은 불편함 때문입니다. Agent와 20턴 넘게 대화하며 아키텍처 배경, 에러 로그, 제약 조건을 어렵게 다 입력해 두었는데, 눈앞에 서로 배타적인 두 가지 기술 선택지가 나타난 상황입니다. 그대로 진행하자니 잘 쌓아둔 컨텍스트가 오염될 것 같고, 새 빈 세션을 열자니 방금 20턴의 맥락을 처음부터 다시 설명해야 합니다.

바로 이 지점에서 `/fork`(별칭 `/branch`)가 빛을 발합니다. Antigravity에서 `/fork`는 **두 가지 층위**로 활용됩니다.

1. **단일 세션 내 `/fork`(TUI / 데스크톱 앱)**: 현재 시점에서 독립된 분기 대화를 그대로 복제해 이전 컨텍스트와 읽은 파일 기록을 전부 물려받습니다. 새 분기에서 리팩터링 방안 B를 과감하게 시도해 보고, 방안 A보다 못하다 싶으면 `/resume`으로 원래 세션으로 돌아가면 메인 라인은 전혀 오염되지 않은 채 깔끔하게 유지됩니다.
2. **멀티 Agent `/swarm`의 `fork:"<member>"`**: `/swarm` 협업 모드에서 새로 추가하는 Worker는 기본적으로 콜드 스타트 상태로 시작해 코디네이터의 사전 조사 컨텍스트를 알지 못합니다. 이때 `add` 호출에 `fork:"coordinator"` 또는 `fork:"<기존 멤버 이름>"`을 넘기면, 새 Worker가 해당 멤버의 워밍업된 컨텍스트를 그대로 이어받아 병렬로 진행하므로 저장소를 다시 읽는 토큰과 시간을 크게 아낄 수 있습니다.

자주 쓰는 세 가지 세션 제어 명령어의 선택 기준은 아래 흐름도로 한눈에 구분할 수 있습니다.

{% mermaid %}
flowchart TD
    A["긴 세션에서 갈림길 발생"] --> B{"현재 방향이 맞는가?"}
    B -- "방향은 맞고 컨텍스트만 거의 가득 참" --> C["/compact로 핵심 제약 유지<br/>이전 이력을 압축해 토큰 확보"]
    B -- "최근 몇 턴이 잘못되어 되돌리고 싶음" --> D["/rewind (/undo)<br/>지정한 과거 체크포인트로 롤백"]
    B -- "메인 라인은 지키고 방안 B를 실험하고 싶음" --> E["/fork (/branch)<br/>독립 분기를 복제해 병렬 실험"]
    E --> F{"방안 B 검증 결과는?"}
    F -- "더 나음" --> G["분기에서 이어서 진행 후 코드 반영"]
    F -- "아쉬움" --> H["/resume으로 원래 메인 라인 복귀, 오염 없음"]
{% endmermaid %}

| 명령어 | 별칭 | 원래 세션을 수정하는가? | 대표적인 사용 시점 |
| :--- | :--- | :--- | :--- |
| `/fork` | `/branch` | **아니요** (새 분기 생성) | 리팩터링 양자택일, 두 가지 SQL/아키텍처 방안 비교, 조사 컨텍스트를 유지한 채 새 작업 분기 |
| `/rewind` | `/undo` | 예 (현재 타임라인 롤백) | Agent가 의도를 잘못 이해했거나 연속으로 불필요한 diff가 나왔을 때 분기 전으로 즉시 복구 |
| `/compact [유지할 핵심 내용]` | — | 예 (초반 턴 요약·접기) | `/context` 확인 시 컨텍스트가 상한에 근접했을 때 핵심 제약만 남기고 이전 기록 압축 |
| `/resume` | `/switch` | 아니요 (세션 전환) | 원래 메인 세션과 `/fork`로 갈라진 분기 세션 사이를 오갈 때 |

{% note warning %}
**자주 밟는 함정 하나**: `/fork`가 복제하는 대상은 **대화 컨텍스트(이전 메시지와 인지 상태)**이지, Git 작업 디렉터리 파일이 아닙니다! 분기 A에서 디스크의 파일을 절반쯤 수정해 둔 상태에서 원래 세션으로 돌아가 방안 B를 시험하려면 반드시 `git stash` / `git worktree`를 함께 사용하거나, `/swarm`에서 코드를 병렬 수정하는 Worker에게 `workspace:"share"` / `workspace:"branch"`를 지정해 작업 복사본을 격리해야 합니다.
{% endnote %}

`/swarm`, Subagents 및 멀티 세션 오케스트레이션 세부 패턴은 [멀티 Agent 협업: Subagents, /swarm과 Python Workflow 스크립트](/ko/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)에서 더 자세히 다루고 있습니다.

---

## 4. IDE 확장과 브라우저 자동화 선택 가이드 (Browser Extension / `/browser` / Chrome DevTools MCP)

**한 줄 결론**: Antigravity 생태계에서 "확장"은 두 갈래로 나뉩니다. **에디터 측**은 Antigravity IDE를 직접 쓰거나 `agy acp`로 VS Code / JetBrains / Zed에 연동하며, **브라우저 측**은 가벼운 문서·페이지 확인이면 내장 `/browser` + Browser Allowlist, 자동화 단언·스크린샷·Lighthouse 검증이면 **Chrome DevTools MCP**를 선택합니다.

영문·중문 검색에서 `antigravity ide browser`, `antigravity browser extension`, `how to use extensions in antigravity` 같은 키워드가 가장 많이 뒤섞이는 영역입니다. 두 축을 명확히 나눠 보면 바로 정리됩니다.

### 1. 에디터 확장은 어떻게 연동하나요? (VS Code / JetBrains / Zed를 계속 쓰고 싶을 때)

- **Antigravity IDE 직접 사용**: 설치 즉시 Tab 자동완성, `Cmd+I` / `Ctrl+I` 인라인 명령, 사이드바 Agent를 바로 쓸 수 있으며 프로젝트의 `.agents/` 설정을 자동으로 읽어 들입니다.
- **기존 에디터 유지**: **`agy acp`**(Agent Client Protocol 표준 stdio 프로토콜)를 통해 동일한 Antigravity 엔진을 VS Code, JetBrains, Zed 같은 주요 에디터에 연결할 수 있습니다. 기존에 구성해 둔 `~/.gemini/config/AGENTS.md`, Skills, MCP를 모두 그대로 재사용하므로 에디터마다 설정을 다시 만들 필요가 없습니다.

### 2. 브라우저 자동화와 확장은 무엇을 골라야 하나요?

| 방식 | 적합한 작업 | 격리 및 보안 경계 |
| :--- | :--- | :--- |
| **내장 `/browser` 명령어** | 문서 페이지 임시 열기, 로컬 개발 페이지나 에러 화면 빠른 확인 | Antigravity 2.0 설정의 **Browser Allowlist**와 함께 사용해 접근 허용 도메인 제한 |
| **Chrome DevTools MCP** | 반복 가능한 프런트엔드 검증: DOM 단언(`evaluate_script`), 콘솔 에러, 네트워크 4xx/5xx, Lighthouse / Performance Trace | 로그인 세션이 없는 깨끗한 환경이 필요할 때 `new_page`에 `isolatedContext` 파라미터 전달 |
| **세션 탭 그룹 확장 (`browser-tab-group`)** | Agent가 연 디버깅 탭이 평소 쓰는 Chrome 탭과 뒤섞이는 문제 방지 | 로컬 경량 확장이 세션 제목 기준으로 독립된 Tab Group에 자동 분류하고 검증 후 일괄 정리 |

여러 `agy` 세션을 동시에 띄워 브라우저를 제어하거나, 지연 로딩(lazy-load) 이미지 오탐·탭 충돌 문제를 겪어 보셨다면 아래 두 편의 실전 분석 글을 참고하시기 바랍니다.
- [Antigravity IDE, 브라우저 확장 및 주요 에디터 플러그인 가이드](/ko/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
- [멀티 세션 병렬 Chrome 제어 충돌 방지: 탭 소유권 격리와 데스크톱 입력 상호 배제](/ko/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)

---

## 5. 헤드리스 스크립트 `agy -p` vs Python SDK: 재작업 없이 선택하기

**한 줄 결론**: CI 파이프라인, 단발성 코드 리뷰, Git Hook 게이트에는 **`agy -p --output-format json`**을 우선 사용하는 편이 좋습니다(별도 의존성 없이 5분 만에 적용 가능). Python 백엔드 서비스 안에서 **장기 수명 세션 호스팅, 단계별 스트리밍 이벤트 소비, 메모리 내 커스텀 도구 동적 등록**이 필요할 때만 `google-antigravity` Python SDK로 넘어가는 것이 합리적입니다.

CI나 예약 스크립트에서 가장 안정적으로 동작하는 `agy -p` 템플릿은 다음과 같습니다(`--output-format json`과 `--print-timeout`을 함께 걸어 스크립트가 무한 대기에 빠지는 상황을 막습니다).

```bash
# 헤드리스 단발 실행: JSON 출력 강제 + 120초 타임아웃 안전장치 + 슬래시 명령어 전개 비활성화
agy -p "git diff에서 잠재적인 널 포인터 위험을 점검하고 위험 목록을 반환해 주세요" \
  --output-format json \
  --print-timeout 120s \
  --disable-slash-commands
```

그렇다면 언제 Python SDK로 전환해야 할까요? 아래 조건 중 하나 이상에 해당할 때 도입하는 편이 좋습니다.
1. FastAPI나 스케줄러 서비스 안에 Agent를 내장해 매번 프로세스를 콜드 스타트하지 않고 세션 컨텍스트를 계속 재사용해야 할 때
2. 코드 수준에서 `CapabilitiesConfig` 권한 경계를 정밀하게 제어하고 `thoughts`와 `tool_calls`를 실시간 스트리밍으로 처리해야 할 때
3. Python 프로세스 안의 인메모리 객체나 DB 커넥션 풀을 별도 MCP 프로세스를 띄우지 않고 Agent 도구로 바로 노출하고 싶을 때

전체 비동기 라이프사이클 예제와 실무 주의사항은 [Python SDK 개발 및 Claude Code 마이그레이션 가이드](/ko/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)에 정리해 두었습니다.

---

## 6. 이미 Claude Code에 익숙하다면, Google Antigravity (AGY)와 어떻게 대응될까?

**한 줄 결론**: 두 도구는 핵심 엔지니어링 철학이 매우 비슷합니다(모두 Rules + Skills + Hooks + MCP + Subagents 구조). 하나를 버리고 처음부터 다시 구축할 필요 없이, 아래 개념 대응표만 익혀 두면 10분 만에 병행 사용하거나 자연스럽게 마이그레이션할 수 있습니다.

| 기능 영역 | Claude Code | Google Antigravity (AGY) | 마이그레이션 체크포인트 |
| :--- | :--- | :--- | :--- |
| **프로젝트 지침 파일** | `CLAUDE.md` | `AGENTS.md` / `GEMINI.md` / `.agents/rules/` | 공통 아키텍처 규칙을 `AGENTS.md`로 빼두면 두 도구 모두 바로 참조 가능 |
| **점진적 로딩 기능 팩** | `.claude/skills/` | `.agents/skills/` 및 `~/.gemini/config/skills/` | `SKILL.md` 구조가 거의 동일하므로 도구 이름 차이만 점검 |
| **라이프사이클 훅** | `.claude/settings.json` (`hooks`) | `hooks.json` (이벤트 가로채기 및 재작성 지원) | 자세한 구성은 [이중 프로토콜 Hooks 엔지니어링 격리 실전](/ko/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) 참고 |
| **헤드리스 배치 실행** | `claude -p --output-format json` | `agy -p --output-format json` | 둘 다 `stream-json`과 `--json-schema` 구조화 출력 지원 |
| **멀티 Agent 오케스트레이션** | Subagents / Agent Teams | Subagents + `/swarm` + `run_workflow` (Python 오케스트레이션) | 복잡한 대량 팬아웃 작업은 `run_workflow` 코드 오케스트레이션이 더 안정적 |
| **예약 실행 및 원격 제어** | Scheduled Tasks / Remote Control | 2.0 Scheduled Tasks + `agy remote-control` | Linux 환경에서는 `systemd` 사용자 서비스로 상주 운영 가능 |

두 도구의 심층 선택 기준, 할당량 분배 및 단일 저장소 `AGENTS.md` + `CLAUDE.md` 공존 구성을 검토 중이라면 두 편의 연계 가이드를 참고하시기 바랍니다. [Google Antigravity(AGY) vs Claude Code 실전 선택 기준과 듀얼 도구 협업 가이드](/ko/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)와 [하나의 규칙으로 듀얼 도구 구동: AGENTS.md, Skills, MCP 크로스 도구 재사용 아키텍처](/ko/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)에 전체 방안을 정리해 두었습니다. Claude Code 측 주요 에러를 빠르게 찾고 싶다면 [Claude Code 핵심 트러블슈팅 FAQ](/ko/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/)를 확인하거나, 이 블로그의 [Claude Code 완전 가이드 시리즈 (32편)](/ko/2026/03/12/ai-tools/claude-code-series-index/)와 [Google Antigravity 실전 시리즈 (15편)](/ko/2026/11/28/antigravity/antigravity-series-index/)을 함께 살펴보실 수 있습니다.

---

## 7. 트러블슈팅 자가 점검 체크리스트 (문제 발생 시 순서대로 4단계 확인)

Agent가 갑자기 규칙을 따르지 않거나 MCP 연결이 끊기고 권한 승인 창이 비정상적으로 뜰 때는 아래 4단계를 순서대로 확인하면 90% 이상 원인을 잡을 수 있습니다.

1. **컨텍스트와 로딩 상태 확인**: TUI에서 `/context`를 입력해 규칙 파일이 실제로 로드되었는지, 토큰 사용량이 상한에 가까워지지 않았는지 확인합니다(가득 찼다면 핵심 제약을 지정해 `/compact`하거나 `/fork`로 분기).
2. **권한 및 샌드박스 차단 확인**: 터미널 샌드박스가 외부 네트워크 요청이나 작업 디렉터리 밖 쓰기 작업을 막고 있는지 점검합니다. 정말 허용해야 할 단일 명령어만 선별 승인하고, 처음부터 `--dangerously-skip-permissions`를 켜는 습관은 피하는 것이 좋습니다.
3. **플러그인 및 MCP 상태 점검**: 터미널에서 `agy mcp list`와 `agy plugin list`를 실행해 대상 서버가 비활성화되었거나 기동 에러를 냈는지 확인합니다.
4. **버전 및 변경 이력 먼저 확인**: 새 명령어나 동작 변화가 느껴질 때는 `agy changelog`로 최신 변경 사항을 확인하고, 필요 시 `agy update`로 최신 안정 버전으로 업데이트합니다.

이 FAQ는 `agy` 버전 업데이트에 맞춰 계속 보완할 예정입니다. 아직 CLI, 2.0 데스크톱 앱, IDE, Python SDK 네 가지 진입점 중 무엇을 고를지 정리되지 않았다면 [Google Antigravity(AGY)란? 4가지 진입점 선택과 디렉터리 아키텍처](/ko/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)를 먼저 읽고, 이어서 [Google Antigravity(AGY) 입문부터 엔지니어링까지 15편 전체 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)에서 필요한 주제를 골라 보완해 보시기 바랍니다.
