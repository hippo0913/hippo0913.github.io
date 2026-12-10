---
title: "Agent Harness 사용법: 세션 인계·병렬화"
date: 2026-12-10 09:20:00
updated: 2026-12-10 16:25:00
tags:
  - 워크플로우 및 입문
  - 멀티 Agent 오케스트레이션
  - Claude Code
  - Hooks와 자동화
categories:
  - AI 도구 시리즈
series: harness-engineering
series_index: 2
description: "장기 작업·멀티 브랜치 병렬 가이드: 단일 세션 6단계 인계, 3역할 Sprint, Git Worktree 병렬화, 주요 CLI/SDK 설정 빠른 참조와 장애 복구."
cover: /img/harness-engineering/02-workflow-cover.webp
---

[Agent Harness 구축 핸드북](/ko/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/)에 따라 디렉터리와 규칙, 샌드박스를 세팅한 뒤 실제 Coding Agent로 며칠에 걸친 요구사항을 진행하다 보면 네 가지 문제에 가장 자주 부딪힙니다. 새 세션이 어제 맥락을 이어받지 못하는 일, 대화가 가득 찼을 때 압축할지 새로 열지 애매한 순간, 작업 두 개를 동시에 돌리다 파일이 덮어씌워지는 충돌, 그리고 프로세스가 죽거나 코드가 꼬였을 때 현장을 복구하는 절차입니다.

이 글에서는 일상 업무에서 가장 자주 쓰는 운용 패턴을 정리했습니다. 전반부는 단일 세션 인계 루프, 3역할 분리, Git Worktree 병렬화를 다루고, 후반부는 주요 CLI / SDK의 최소 설정 스니펫과 장애 복구 런북을 모아 필요할 때 바로 찾아볼 수 있게 구성했습니다.

<!-- more -->

---

## 1. 단일 세션 6단계 루프: 콜드 스타트부터 인계까지

세션을 넘나들며 개발할 때 새 대화창의 컨텍스트는 완전히 비어 있습니다. 시작하자마자 "어제 하던 기능 이어서 해 줘" 한 마디만 던지면 모델이 테스트를 빼먹거나 한꺼번에 파일 십여 개를 건드려 반쪽짜리 변경만 남기기 쉽습니다.

Anthropic은 2025년 11월 장기 작업 실전 가이드에서 앞 편에 만든 디스크 3종 세트(`init.sh`, `feature_list.json`, `claude-progress.txt`)를 그대로 활용해 매 세션을 6단계로 고정하고, 한 번에 기능 하나씩만 밀어붙이는 방식을 제안했습니다.

| 단계 | 수행 내용 | 대응 명령어 / 파일 | 완료 기준 |
| :--- | :--- | :--- | :--- |
| 1. 현황 파악(Orient) | 현재 경로, 최근 커밋, 인계 로그 확인 | `pwd`, `git log -n 5 --oneline`, `claude-progress.txt` 및 `feature_list.json` 읽기 | 직전 중단 지점과 남은 `passes: false` 항목 파악 |
| 2. 베이스라인 검증(Verify) | 로컬 환경과 메인 브랜치 정상 여부 확인 | `./init.sh` + 최소 헬스 체크 | 베이스라인이 정상일 때만 착수, 깨져 있으면 먼저 복구 |
| 3. 단일 항목 선택(Pick One) | `passes: false` 기능 딱 하나만 선택 | 단일 feature ID와 인수 단계 고정 | 한 번에 하나만 구현해 범위 확산 방지 |
| 4. E2E 검증(E2E) | 타입 체크, 단위 테스트, 브라우저 실측 실행 | `typecheck` / `test` + `@playwright/mcp` | 화면 인터랙션과 단언이 모두 통과한 뒤 `passes`를 `true`로 변경 |
| 5. 원자 커밋(Commit) | 이번 기능 변경분만 깔끔하게 커밋 | `git add <files> && git commit -m "..."` | 작업 트리 정리, 개별 롤백 가능 상태 확보 |
| 6. 인계 기록(Handoff) | 이번 변경 내역과 남은 주의사항 기록 | `claude-progress.txt` 끝에 추가 | 다음 세션이 읽자마자 바로 이어서 작업 가능 |

4단계 프런트엔드 검증 시에는 전체 화면 스크린샷을 반복 캡처해 모델에 넘기기보다 `@playwright/mcp`로 페이지의 접근성 트리(Accessibility Tree)를 읽는 편이 토큰을 크게 아끼며 클릭과 폼 단언도 훨씬 안정적입니다.

콜드 스타트 직전에 터미널에서 먼저 현황 파악과 베이스라인 점검을 돌려 볼 수 있습니다.

```bash
pwd && git status -s && git log -n 5 --oneline
tail -n 20 claude-progress.txt
./init.sh
```

이어서 첫 턴 지시문으로 Agent가 6단계를 순서대로 밟도록 못 박습니다.

```text
이번 세션은 아래 6단계를 엄격히 순서대로 진행하세요.
1. pwd, git status, git log -n 5 --oneline을 실행하고 claude-progress.txt와 feature_list.json을 읽습니다.
2. ./init.sh를 실행해 로컬 베이스라인을 확인하고, 기존 회귀 오류가 있으면 먼저 수정합니다.
3. feature_list.json에서 passes: false인 최우선 기능 1개만 골라 구현합니다.
4. 구현 후 타입 체크, 단위 테스트를 돌리고 @playwright/mcp로 steps에 따라 E2E 검증을 마친 뒤 모두 통과하면 passes를 true로 바꿉니다.
5. 변경 사항을 명확한 원자적 Git Commit으로 남깁니다.
6. claude-progress.txt 끝에 이번 변경 내역, 검증 결과, 미해결 리스크를 추가합니다.
```

인계 로그는 길게 서술할 필요 없이 고정된 4줄이면 충분합니다.

```text
[2026-12-10 10:45] feature=AUTH-014 status=done commit=a3f91c2
verified: typecheck passed; vitest 42/42 passed; @playwright/mcp refresh flow passed
next: AUTH-015 (multi-device session kickout)
notes: 멀티 디바이스 강제 로그아웃은 Redis TTL에 의존하므로 착수 전 init.sh로 로컬 Redis 기동 여부 확인 필요
```

### 대화가 거의 찼을 때: 제자리 압축 vs 하드 리셋

| 비교 항목 | 제자리 압축(Compaction) | 하드 리셋 + 디스크 인계(Hard Reset) |
| :--- | :--- | :--- |
| 트리거 방식 | Claude Code `/compact`, OpenCode `compaction.buffer`(예: `"20%"` 또는 `20000`) | `claude-progress.txt` 기록과 Git 커밋을 마친 뒤 깨끗한 새 세션 시작 |
| 장점 | 현재 사고 흐름을 유지해 컨텍스트 재예열이 불필요 | 에러 노이즈와 잘못된 방향의 관성을 완전히 제거 |
| 비용 | 반복 압축 시 초반 세부 정보와 제약 조건이 유실됨 | 새 세션 콜드 스타트 시 디스크 파일을 다시 읽어야 함 |
| 선택 기준 | 같은 기능 안에서 흐름이 정상적으로 이어질 때 | 다음 독립 기능으로 넘어가거나, 여러 번 망가졌거나, 모델이 서둘러 종료하려 할 때 |

일상에서 바로 쓸 수 있는 직관적인 판단선이 있습니다. Agent가 테스트를 건너뛰거나 성급하게 "완료했다"고 선언하기 시작할 때, 혹은 같은 에러를 세 라운드 연속 고치지 못할 때는 더 이상 `/compact`를 쓰지 마십시오. 현재 상태를 커밋하거나 더러운 변경을 되돌린 뒤 `claude-progress.txt`를 적고 새 세션을 여는 편이 기존 대화에서 씨름하는 것보다 훨씬 빠릅니다.

---

## 2. 장기 작업 3역할 분리: Planner / Generator / Evaluator

한두 시간짜리 독립 요구사항은 단일 세션으로도 매끄럽습니다. 하지만 며칠에 걸친 다중 페이지 앱이나 UI 완성도가 중요한 작업에서는 단일 Agent가 두 가지 한계를 드러냅니다. 윈도우가 차오르면 대충 마무리하려는 경향, 그리고 자기가 짠 코드를 자기가 채점할 때 유독 관대해지는 문제입니다.

Anthropic Labs(2026년 3월)는 적대적 검증 아이디어를 빌려 장기 작업을 세 독립 역할로 나눴습니다.

- `Planner`: 1~4문장의 거친 요구사항을 구조화된 스펙으로 확장해 제품 범위와 단계별 목표를 정리하되, 구현 세부 사항을 지나치게 일찍 고정하지 않습니다.
- `Generator`: 현재 Sprint에만 집중해 코드 작성, 빌드, 기본 자가 테스트를 수행합니다.
- `Evaluator`: 완전히 별도의 새 컨텍스트에서 실행되며 구현자의 대화 기록을 보지 않고 `@playwright/mcp`로 실제 화면을 조작해 채점합니다.

세 역할의 기대치를 맞추는 장치는 착수 전 문서로 남기는 **Sprint Contract(반복 계약)**입니다. 매 Sprint 시작 전 `Generator`가 검증 가능한 동작 목록을 초안으로 쓰고 `Evaluator`가 경계 검사 항목을 보완해 양측이 완료 기준을 확정한 뒤 코딩에 들어갑니다.

상태 전이는 다음과 같습니다.

{% mermaid %}
stateDiagram-v2
    [*] --> Planner: 1-4문장 요구사항 입력
    Planner --> SprintContract: 구조화 스펙 산출
    SprintContract --> Generator: DoD 인수 계약 확정
    Generator --> Evaluator: 실행 가능 빌드 제출
    Evaluator --> Generator: 기준 미달 / 결함 목록 반환
    Evaluator --> SprintContract: 이번 라운드 통과 / 다음 Sprint 전환
    Evaluator --> [*]: 전체 마일스톤 통과
{% endmermaid %}

프런트엔드나 인터랙션 비중이 큰 앱을 대상으로 Anthropic Labs는 `Evaluator`에 4개 채점 축을 부여했습니다. 디자인 품질(Design Quality)과 독창성(Originality)에 가장 높은 가중치를 두어 천편일률적인 템플릿 느낌을 막았고, 완성도(Craft)와 기능 완전성(Functionality)으로 레이아웃 깨짐·죽은 버튼·콘솔 에러를 잡아냈습니다. 네 항목을 모두 통과해야 완료로 인정하며, 하나라도 미달이면 현장 기록을 첨부해 반려합니다.

다만 이 3역할 구조는 비용도 만만치 않습니다. 역할 간 왕복 검증이 토큰 소비와 소요 시간을 크게 늘립니다. 작은 버그 수정, 스크립트 작성, 요구사항 탐색 단계는 단일 세션으로 밀고 나가고, 요구사항 경계가 명확하며 한 라운드 개발이 반나절 이상 걸리고 실제 화면 회귀 검증이 꼭 필요할 때 3역할로 전환하는 편이 합리적입니다.

---

## 3. Git Worktree 멀티 태스크 병렬화

Agent 두 개를 동시에 띄워 서로 다른 요구사항을 맡기면 가장 먼저 디렉터리 충돌이 터집니다. 커밋하지 않은 변경을 서로 덮어쓰거나 `git index.lock` 에러가 나고, 같은 로컬 개발 포트를 놓고 싸웁니다.

안정적인 해법은 **Git Worktree**로 작업마다 독립된 작업 디렉터리와 브랜치를 떼어 주고, 로컬 서버 포트를 다르게 지정하는 것입니다(예: `PORT=3001`, `PORT=3002`). 대표적인 세 도구의 설정 방법은 다음과 같습니다.

### 1. Claude Code

Claude Code는 `--worktree`(축약 `-w`)를 기본 지원하며, 기본적으로 `.claude/worktrees/<name>/` 경로에 격리된 워크트리를 생성합니다.

```bash
# 로그인 리팩터링과 청구서 내보내기용 독립 worktree 세션 실행
claude --worktree feature-auth
claude -w feature-billing-export
```

스크립트나 야간 배치에 넣을 때는 `-p` 비대화형 모드를 쓰고 최대 턴 수와 예산 상한을 반드시 잠급니다(`--max-turns`와 `--max-budget-usd` 모두 `-p/--print` 모드에서 동작합니다).

```bash
claude -p \
  --permission-mode acceptEdits \
  --max-turns 8 \
  --max-budget-usd 2.00 \
  "현재 worktree에서 auth 모듈 단위 테스트를 보강하고 npm test로 검증하세요"
```

Claude Code는 현재 6가지 권한 모드를 제공합니다(`claude --help` 기준). 작업 리스크에 맞춰 선택합니다.

| 권한 모드 | 동작 설명 | 적합한 시나리오 |
| :--- | :--- | :--- |
| `plan` | 읽기 전용 탐색 후 계획만 출력, 파일 수정 및 상태 변경 금지 | 낯선 저장소 파악, 고위험 리팩터링 사전 설계 |
| `manual`(구버전 `default`) | 파일 수정과 명령 실행 전 항목별 수동 승인 | 핵심 비즈니스 로직 수정, 새로 맡은 저장소 |
| `acceptEdits` | 파일 편집은 자동 허용, 고위험 셸 명령은 승인 필요 | 일상적인 주력 개발 |
| `auto` | 보안 분류기가 자동 판별해 고위험 작업만 차단 | 중·저위험 반자동 반복 개발 |
| `dontAsk` | `allow` 화이트리스트 도구만 허용하고 나머지는 일괄 거부 | CI 파이프라인, 엄격한 화이트리스트 스크립트 |
| `bypassPermissions` | 모든 권한 확인 생략 | 네트워크 차단 컨테이너나 일회성 샌드박스 전용, 호스트 사용 엄금 |

### 2. OpenAI Codex CLI

Codex CLI는 "샌드박스 경계"와 "승인 정책"을 두 개의 독립 옵션으로 나눴습니다. 일상적인 병렬 개발에서는 작업 공간 쓰기 전용 모드로 고정해 둘 수 있습니다.

```bash
# 현재 worktree 디렉터리 내부 쓰기만 허용하고 대화형 승인 비활성화
codex --sandbox workspace-write --ask-for-approval never

# 비대화형 단발 실행 후 반환된 SESSION_ID 기록
codex exec --sandbox workspace-write "주문 내보내기 CSV 인코딩 오류를 수정하고 단위 테스트를 추가하세요"

# 중단되거나 2차 수정이 필요할 때 SESSION_ID로 이어서 실행하고 결과 요약을 파일로 저장
codex exec resume <SESSION_ID> -o /tmp/codex-export-summary.md "최신 CI 오류를 바탕으로 경계 케이스를 보강하세요"
```

매번 옵션을 빼먹지 않도록 기본 경계는 `~/.codex/config.toml`에 적어 두는 편이 편합니다.

```toml
# ~/.codex/config.toml
sandbox_mode = "workspace-write"      # 선택지: read-only | workspace-write | danger-full-access
approval_policy = "on-request"        # 일반 문자열: on-request | never; 세부 규칙은 [approval_policy.granular] 하위 테이블로 설정
```

### 3. Cursor

Cursor에서 멀티 Agent를 병렬로 돌릴 때는 두 가지를 챙겨야 합니다. 새 worktree 생성 시 환경 변수와 의존성을 채워 주는 일, 그리고 보안 훅이 타임아웃될 때 기본 허용으로 풀리지 않게 막는 일입니다.

저장소에 `.cursor/worktrees.json`을 추가해 `$ROOT_WORKTREE_PATH`에서 `.env.local`을 복사하고 의존성을 설치합니다.

```json
{
  "setup-worktree": [
    "cp \"$ROOT_WORKTREE_PATH/.env.local\" .env.local || true",
    "npm ci --prefer-offline"
  ]
}
```

이어서 `.cursor/hooks.json`을 구성합니다. 핵심은 `beforeShellExecution`에 `failClosed: true`와 `timeout`을 함께 거는 것입니다. 이렇게 해 두면 검증 스크립트가 죽거나 시간 초과가 나도 명령이 조용히 통과하지 않고 차단됩니다.

```json
{
  "version": 1,
  "hooks": {
    "beforeShellExecution": [
      {
        "command": "python3 scripts/guard_shell.py",
        "timeout": 5,
        "failClosed": true
      }
    ],
    "stop": [
      {
        "command": "python3 scripts/verify_clean_state.py",
        "timeout": 15
      }
    ]
  }
}
```

---

## 4. 주요 오픈소스 및 프로그래밍형 Harness 빠른 참조

Agent를 CI/CD 봇에 붙이거나, 며칠씩 일시 정지해 사람 승인을 기다리거나, 도구와 시스템 프롬프트를 전부 직접 통제해야 한다면 프로그래밍형 SDK나 오픈소스 런타임이 필요합니다. 대표적인 네 가지 선택지를 비교합니다.

| 방안 | 포지션 | 스텝 / 비용 상한 | 승인 및 보안 메커니즘 | 적합한 시나리오 |
| :--- | :--- | :--- | :--- | :--- |
| **Claude Agent SDK** | 공식 프로그래밍형 런타임 | `max_turns` + `max_budget_usd` | `allowed_tools`, `permission_mode`, `PreToolUse`(`allow`/`deny`/`ask`/`defer`) | 사내 자동화 파이프라인, PR 봇 |
| **LangChain DeepAgents** | LangGraph 기반 상태 머신 Harness | `recursion_limit` | `interrupt_on` 수동 일시정지 + `Command(resume=...)` + Checkpointer 영속화 | 장기 승인 대기, 프로세스 간 중단 재개 |
| **OpenCode** | 오픈소스 터미널 Coding Harness | `agents.build.steps` + `compaction.buffer` | `opencode.json` 순서형 `permissions` 배열 + 내장 `doom_loop` 방어 | 셀프 호스팅, 멀티 모델 전환, 팀 선언형 설정 |
| **Pi Coding Agent** | 초경량 고확장 커널(`pi.dev`) | 플러그인 커스텀 | 내장 도구 4개 + `< 1,000` token 시스템 프롬프트 + TS 확장 훅 | 내장 프롬프트 비대화 회피, 도구 체인 맞춤 경량화 |

각 방안의 최소 참고 코드 네 편을 덧붙입니다.

### 1. Claude Agent SDK (Python)

```python
import asyncio
from claude_agent_sdk import ClaudeAgentOptions, query

async def run_task(session_id: str | None = None) -> None:
    options = ClaudeAgentOptions(
        max_turns=15,
        max_budget_usd=1.00,
        allowed_tools=["Read", "Edit", "Bash"],
        permission_mode="acceptEdits",
        resume=session_id,
    )
    async for message in query(
        prompt="src/billing/ 하위의 미커버 분기를 점검하고 단위 테스트를 보강하세요",
        options=options,
    ):
        print(message)

asyncio.run(run_task())
```

세밀한 명령 제어가 필요하면 `PreToolUse` 훅에서 내용에 따라 `allow`, `deny`, `ask`, `defer`를 반환해 고위험 작업을 사내 승인 시스템으로 넘길 수 있습니다.

### 2. LangChain DeepAgents (Python)

개발 중에는 `MemorySaver()`로 일시 정지와 재개 흐름을 검증하고, 운영 환경에서는 `SqliteSaver`나 `PostgresSaver`로 교체합니다.

```python
from deepagents import create_deep_agent
from langgraph.checkpoint.memory import MemorySaver
from langgraph.types import Command

agent = create_deep_agent(
    tools=[...],
    interrupt_on={"remove_file": True},
    checkpointer=MemorySaver(),
)

config = {
    "configurable": {"thread_id": "sprint-auth-04"},
    "recursion_limit": 50,
}

# remove_file 호출 시 자동 일시 정지하고 체크포인트 저장
result = agent.invoke({"messages": [("user", "사용하지 않는 구형 인증 스크립트를 정리하세요")]}, config=config)

# 사람 승인 후 동일한 thread_id로 실행 재개
final_result = agent.invoke(
    Command(resume={"decisions": [{"type": "approve"}]}),
    config=config,
)
```

### 3. OpenCode (`opencode.json`)

최신 `https://opencode.ai/config.json` 스키마(순서형 `permissions` 규칙 배열 + `agents`, 구버전 `permission` 객체 형식은 deprecated 표시됨) 기준 설정입니다.

```json
{
  "$schema": "https://opencode.ai/config.json",
  "permissions": [
    { "action": "bash", "resource": "git status *", "effect": "allow" },
    { "action": "bash", "resource": "git diff *", "effect": "allow" },
    { "action": "bash", "resource": "git commit *", "effect": "deny" },
    { "action": "read", "resource": "*.env", "effect": "deny" },
    { "action": "read", "resource": "*.env.*", "effect": "deny" },
    { "action": "doom_loop", "resource": "*", "effect": "ask" }
  ],
  "compaction": {
    "auto": true,
    "buffer": "20%"
  },
  "agents": {
    "build": {
      "steps": 15
    }
  }
}
```

> 참고: `compaction.buffer`는 백분율 문자열(예: `"20%"`)과 정수 토큰 수(예: `20000`)를 모두 지원합니다. 구버전 OpenCode를 쓰고 있다면 기존 `permission` 객체 구조로 되돌려 사용하면 됩니다.

### 4. Pi Coding Agent (TypeScript 확장)

Mario Zechner가 만든 Pi Coding Agent(`pi.dev`)는 기본 도구 4개(`read`, `write`, `edit`, `bash`)만 내장하고 시스템 프롬프트를 `1,000` 토큰 이내로 억제하며, 나머지 기능과 보안 차단은 전부 TypeScript 확장으로 연결합니다.

```typescript
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "run_filtered_test",
    description: "모듈명 기준으로 타깃 단위 테스트를 실행하고 핵심 실패 요약만 반환합니다",
    parameters: { type: "object", properties: { target: { type: "string" } }, required: ["target"] },
    async execute(_id, params) {
      // 프로젝트 테스트 스크립트를 호출해 컨텍스트 절약을 위해 실패 단언만 반환
      return { content: [{ type: "text", text: `Tested ${params.target}` }] };
    },
  });

  pi.on("tool_call", async (event) => {
    if (event.toolName === "bash" && /rm\s+-rf\s+\//.test(String(event.input.command))) {
      return { block: true, reason: "고위험 재귀 삭제 명령 실행은 금지됩니다" };
    }
  });
}
```

---

## 5. 자주 겪는 장애와 복구 런북(Runbook)

작업이 궤도를 이탈하거나 연결이 끊기고 훅이 이상 동작할 때는 이미 꼬여 버린 현장에 지시를 덧대지 말고 아래 기준대로 바로 정리합니다.

| 증상 | 주요 원인 | 대응 절차 | 주의사항 |
| :--- | :--- | :--- | :--- |
| 파일 훼손 또는 컨텍스트 오염 | 여러 차례 시행착오로 실패 패치가 쌓여 초반 제약을 덮음 | 소규모 훼손은 즉시 되돌리고, 오염이 심하면 작업 트리 정리 후 하드 리셋 | Claude Code `/rewind`(`Esc` 두 번)는 **내장 `Write`/`Edit` 변경만 되돌리며 Bash 부작용은 복구하지 못함**. Bash로 파일이나 DB를 건드렸다면 반드시 `git reset` / `git checkout`이나 worktree 삭제 후 재생성 필요 |
| 프로세스 크래시 또는 API 타임아웃 | 머신 절전, 속도 제한(Rate Limit), 네트워크 흔들림 | Codex는 `codex exec resume <SESSION_ID>`, DeepAgents는 `SqliteSaver`/`PostgresSaver` + 기존 `thread_id`, Claude Agent SDK는 `resume` / `resume_session_at`(TS SDK는 `resumeSessionAt`) 전달 | 재개 전 `git status`로 크래시 순간 절반만 쓰인 파일이 남지 않았는지 확인 |
| 무한 루프(Doom Loop) | 3라운드 연속 같은 줄을 고치며 같은 오류 반복 | `LoopDetectionMiddleware`나 OpenCode `doom_loop`(`effect: "ask"`)으로 중단시킨 뒤 현황만 기록하고 하드 리셋 | "다시 꼼꼼히 생각해 봐"라고 다그쳐 봐야 제자리에서 더 깊이 빠질 뿐임 |
| 스텝 또는 비용 폭주 | 무인 실행 작업에 상한이 없어 전체 빌드를 반복 수행 | 프로세스를 즉시 종료하고 `--max-turns`, `--max-budget-usd`, `recursion_limit`, `agents.build.steps` 보강 | 모든 `-p` / `exec` 백그라운드 스크립트에는 예산 상한 필수 |
| 보안 Hook 타임아웃 무력화 | 검증 스크립트 멈춤, 의존성 누락, 종료 코드 오기입 | `failClosed: true`와 `timeout`을 설정하고 차단 규약 점검(Claude Code는 `exit 2` + `stderr` 출력 필수) | `failClosed: true`가 없으면 일부 도구는 훅 타임아웃 시 그대로 허용 처리됨 |

---

**함께 읽기**

- [Agent Harness 엔지니어링 노트 · 목차](/ko/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness 튜닝: 컨텍스트·Evals](/ko/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/)
- [Claude Code의 초능력 엔진: Agent Harness 깊이 이해하기](/ko/2026/03/31/ai-tools/claude-code-harness-engineering/)
