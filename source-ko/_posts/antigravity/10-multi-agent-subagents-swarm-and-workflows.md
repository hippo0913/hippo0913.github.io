---
title: "멀티 Agent 오케스트레이션: Subagents, /swarm, Python Workflows"
date: 2026-11-28 19:10:00
updated: 2026-11-28 19:10:00
tags:
  - Antigravity
  - Gemini
  - 멀티 Agent 오케스트레이션
categories:
  - Antigravity 실전
series: antigravity
series_index: 10
description: "Google Antigravity의 세 가지 멀티 Agent 오케스트레이션 메커니즘(Subagents, /swarm 공유 메시지 보드 협업, run_workflow Python 동적 워크플로우)을 비교하고, inherit/share/branch 워크스페이스 격리, 할당량 전환 및 팬아웃 집계 실전을 상세히 정리합니다."
cover: /img/antigravity/10-multi-agent-cover.webp
---

단일 Agent로 코드를 작성하는 방식은 대부분의 일상적인 개발 작업에서 충분히 잘 동작합니다. 하지만 작업 규모가 조금만 커져도 병목이 금세 드러납니다.

- **컨텍스트 오염**: 로직 두 군데를 수정하기 위해 저장소 전체를 훑다 보면, 수십 번의 `grep` 결과와 방대한 소스 코드가 메인 대화를 가득 채워 모델이 뒤로 갈수록 초기 제약 조건을 놓치기 쉬워집니다.
- **직렬 처리로 인한 시간 소모**: 서로 간섭하지 않는 문서 여러 편을 동시에 작성하거나 독립된 모듈 여러 개를 수정할 때, 단일 Agent는 하나씩 순서대로 처리할 수밖에 없습니다.
- **셀프 리뷰의 사각지대**: 같은 컨텍스트에서 방금 작성한 코드를 곧바로 스스로 리뷰하게 하면, 직전 사고 흐름을 그대로 따라가며 문제를 놓치고 통과시키기 쉽습니다.
- **루프 드리프트(Loop Drift)**: LLM이 자연어에 의존해 도구를 20~30번 반복 호출하며 배치 작업을 수행하면, 토큰 소모가 커질 뿐만 아니라 중간에 항목을 누락할 위험도 높습니다.

이번 Antigravity 시리즈를 집필하면서도 이를 직접 체감했습니다. 글 한 편을 세밀하게 다듬을 때는 메인 Agent만으로도 손에 잘 맞았지만, 여러 편의 글을 병렬로 작성하고 이미지를 함께 생성하며 교차 검수까지 진행하려니 단일 메인 세션 하나에 의존할 때 효율이 눈에 띄게 떨어졌습니다.

Google Antigravity는 작업 규모에 맞춰 점진적으로 확장할 수 있는 세 가지 멀티 Agent 오케스트레이션 메커니즘을 제공합니다. 바로 Subagents, `/swarm`, 그리고 `run_workflow` Python 동적 워크플로우입니다. 이 셋은 서로를 대체하는 관계가 아니라, 각각 가벼운 위임, 다중 역할 협업, 코드 기반 파이프라인이라는 서로 다른 시나리오에 대응합니다.

<!-- more -->

![Antigravity 세 가지 멀티 Agent 오케스트레이션 모드와 워크스페이스 격리 비교](/img/antigravity/10-multi-agent-compare-map.webp)

---

## 1. 세 가지 멀티 Agent 오케스트레이션 메커니즘 비교

먼저 표 하나로 세 메커니즘의 역할, 통신 방식, 적용 경계를 정리한 뒤, 각 방식의 세부 사항을 하나씩 살펴보겠습니다.

| 비교 항목 | Subagents | `/swarm` | `run_workflow` |
| :--- | :--- | :--- | :--- |
| 핵심 도구 | `define_subagent` / `invoke_subagent` / `send_message` / `manage_subagents` | `swarm` / `post_message` / `read_board` / `swarm_wait` | `run_workflow` (Python 비동기 스크립트) |
| 협업 방식 | 메인 Agent가 작업 위임, 백그라운드 비동기 실행, 완료 시 콜백으로 깨움 | Coordinator + 명명된 Worker + Verifier가 공유 메시지 보드로 직접 소통 | 스크립트가 `parallel` / `pipeline` 및 구조화된 데이터 흐름을 명시적으로 제어 |
| 적합한 시나리오 | 역할이 명확한 1~4개의 독립 하위 작업(조사, 서로 다른 파일 병렬 작성, 이미지 생성) | 대형 작업을 여러 역할로 나눠 병렬 코딩, 의존성 인계 및 적대적 코드 리뷰 수행 | 오케스트레이션 로직 자체가 코드인 경우(N개 대상 탐색 후 팬아웃, 파이프라인, JSON 집계) |
| 비용 및 제약 | 가볍고 유연하며 필요에 따라 모델 티어 선택 가능 | Preview & Quota Heavy, 메시지 보드 브로드캐스트 비용이 높음 | 결정성이 높고 오케스트레이션 토큰 절약, JSON Schema 기반 반환 강제 검증 |

### 가벼운 위임의 기본 선택: Subagents 메커니즘과 내장 역할

경계가 분명한 1~4개의 작업을 병렬로 넘겨 처리하고 싶다면 Subagents가 가장 간편한 진입점입니다. 메인 Agent가 `invoke_subagent`로 하위 에이전트를 실행하면, Subagent는 백그라운드의 독립된 대화에서 작업을 수행하고 완료 시 시스템이 자동으로 콜백 알림을 전달합니다. 따라서 메인 Agent는 **상태를 확인하는 폴링 루프를 작성할 필요가 없으며**, 다른 작업을 계속 진행하거나 턴을 종료하고 깨어나기만 기다리면 됩니다.

Antigravity는 별도 설정 없이 바로 쓸 수 있는 세 가지 내장 타입을 기본 제공하며, `define_subagent`를 통해 현재 세션에서 커스텀 Subagent를 동적으로 정의할 수도 있습니다(`EnableWriteTools`, `EnableMCPTools`, `EnableSubagentTools`를 개별 제어 가능).

- `self`: 메인 Agent의 전체 도구 세트, 시스템 프롬프트, 모델 설정을 그대로 상속합니다. 서로 다른 파일을 병렬로 작성하거나 독립적인 작업을 수행할 때 적합합니다.
- `research`: **읽기 전용·네트워크 차단 샌드박스**에서 실행됩니다. 대규모 코드베이스 탐색과 자료 정독에 특화되어 있으며, 방대한 탐색 컨텍스트를 하위 세션에 격리하고 정제된 결론만 메인 세션으로 가져옵니다.
- `image-generator`: 브리프(brief)에 따라 이미지를 생성하거나 편집한 뒤, 저장된 로컬 파일 경로를 바로 반환합니다.

작업을 위임할 때는 `Model` 파라미터로 작업 난이도에 맞춰 비용을 줄이고 속도를 높일 수 있습니다. 지원되는 티어는 `inherit`(기본값, 메인 모델 상속), `flash_lite`, `flash`, `pro` 네 가지입니다. 또한 놓치기 쉬운 실무 습관이 하나 있습니다. 후속 요청이 기존 Subagent 작업의 연장선이라면 **매번 새로 콜드 스타트하지 말고** `send_message`에 `conversationId`를 지정해 대화를 이어가야 합니다. 마무리 정리나 비정상 멈춤(hang) 복구에는 `manage_subagents`(`list` / `kill` / `kill_all`)를 사용해 일괄 관리합니다.

---

## 2. 공통 격리 메커니즘: `inherit` / `share` / `branch`

Subagents, `/swarm`, `run_workflow` 중 무엇을 쓰든 여러 Agent가 동일한 코드 저장소를 다루게 되면 공통적으로 마주하는 핵심 파라미터가 있습니다. 바로 하위 에이전트가 어떤 파일시스템 뷰에서 작업할지 결정하는 `workspace`입니다.

| 모드 | 내부 동작 | 적합한 역할 | 종료 및 정리 시 주의사항 |
| :--- | :--- | :--- | :--- |
| `inherit` (기본값) | 부모 Agent의 현재 워크스페이스를 그대로 공유 | 읽기 전용 조사, `verifier` 리뷰, 같은 파일을 건드리지 않음이 명확한 쓰기 작업 | 새 디렉터리를 만들지 않으며 별도 정리 작업 불필요 |
| `share` | `git worktree` / `hg share`와 유사하게 독립된 작업 사본을 생성하되 하위 저장소 스토리지는 공유 | 코드를 병렬 수정하거나 빌드·단위 테스트를 동시에 실행하는 다수의 작성자 | `kill` 시 해당 작업 사본을 즉시 삭제하므로 정리 전에 반드시 변경 사항 병합 필요 |
| `branch` | 저장소 전체를 별도로 완전 복제(clone)하여 물리적으로 철저히 격리 | 고위험 대규모 리팩터링, 독립적인 저장소 설정이나 의존성 트리 변경이 필요한 실험 | 디스크를 가장 많이 차지하며 `kill` 시 복제 디렉터리 전체를 즉시 삭제 |

실무에서 가장 유용한 원칙은 단순합니다. 읽기 전용 조사와 리뷰는 `inherit`에 두고, **두 개 이상의 Agent가 동시에 코드를 수정하거나 빌드를 돌릴 가능성이 있다면** 예외 없이 `share`로 전환하는 것입니다. `inherit` 모드에서 저장소를 병렬 수정하면 각자 다른 소스 파일을 고치더라도 `package-lock.json`, 빌드 산출물 디렉터리, `.git/index.lock` 등에서 충돌이 잦습니다.

{% note warning %}
**종료 전 반드시 변경 사항 반영**: `share` 또는 `branch` 모드로 실행 중인 Subagent나 Swarm Worker에 `kill`을 실행하면, 시스템이 **해당 독립 워크스페이스를 영구 삭제**합니다(Subagent의 경우 모든 하위 자손 에이전트도 함께 종료되며 로그와 아티팩트만 남습니다). 반드시 각 작성자가 자신의 워크스페이스에서 커밋을 완료한 뒤, 메인 제어 주체가 메인 워크스페이스로 merge 또는 cherry-pick(또는 코드 리뷰 업로드)하여 반영을 확인한 다음 정리해야 합니다.
{% endnote %}

---

## 3. `/swarm` 공유 메시지 보드 협업: 역할, 상태 및 실전 주의사항

작업 규모가 커져 5~6개 이상의 역할이 서로 협력해야 하고, 업스트림·다운스트림 의존성이 얽혀 있으며, 독립된 리뷰어가 코드 품질을 지속적으로 감시해야 하는 상황에서는 메인 Agent가 `send_message`로 일일이 말을 전달하는 구조가 금세 병목이 됩니다.

`/swarm`(현재 **Preview & Quota Heavy**로 표시됨)의 해법은 모든 Worker를 하나의 **공유 메시지 보드**로 모으는 것입니다. 사용자는 Coordinator와만 대화하고, Worker끼리는 메시지 보드에서 직접 작업을 인계하고 버그를 제보하며 완료 신호를 주고받습니다. 메인 Agent가 중간에서 내용을 복사·전달할 필요가 없습니다.

### Coordinator의 철칙: 작업 분배, 보드 모니터링, 의사결정만 수행

`/swarm`을 시작하면 현재 세션이 곧 **Coordinator**가 됩니다. 공식 가이드가 Coordinator에게 부여한 첫 번째 철칙은 **직접 코드를 작성하지 말 것**입니다. 코드 작성뿐만 아니라 조사, 빌드·테스트 실행, 리뷰 의견 반영까지 모두 Worker에게 위임해야 합니다.

이유는 현실적입니다. Coordinator가 직접 시간이 오래 걸리는 작업에 매달리는 순간 메시지 보드를 살피고 사용자에게 응답할 주체가 사라지며, 전체 클러스터가 어느 인계 지점에서 조용히 멈춰 버리기 쉽습니다. Coordinator가 해야 할 일은 오직 작업을 명확하게 쪼개고, 메시지 보드의 피드백을 읽으며, 의사결정을 내리는 것입니다. 각 턴을 짧게 유지하고 작업을 배분했으면 곧바로 손을 떼어야 합니다.

### 4가지 핵심 도구와 "한 턴 늦게 등장하는" 세부 동작

Coordinator는 네 가지 협업 도구를 사용합니다.

| 도구 | 핵심 동작 및 용도 |
| :--- | :--- |
| `swarm` | 클러스터 생명주기 관리: `add`, `status`, `models`, `model`, `kill`, `title`, `channel` |
| `post_message` | 메시지 보드에 메시지 게시, `@name`으로 작업 할당 또는 1:1 인계 |
| `read_board` | `since` 순번 또는 `channel` 기준으로 이전 메시지 조회(보드 내용은 영구 보존되며 `since: 0`으로 처음부터 추적 가능) |
| `swarm_wait` | 메시지 보드에서 새 메시지가 올 때까지 블로킹 대기, **대기 중 토큰 소모 0**(`read_board` 폴링 금지) |

여기서 처음 사용하는 개발자가 거의 반드시 겪는 작은 함정이 하나 있습니다. `post_message`, `read_board`, `swarm_wait` 세 가지 메시지 보드 도구는 **최초로 Worker를 추가한 다음 턴부터 노출됩니다**(즉, 첫 `swarm{action:"add"}` 호출 이후). 따라서 Swarm을 구성하는 첫 턴에서는 `title`을 지정하고 초기 Worker를 한 번에 모두 `add`한 뒤 바로 턴을 마치면 됩니다. 같은 턴 안에서 메시지 보드 도구를 찾느라 헤맬 필요가 없습니다.

### Worker의 4가지 상태: 절대 `kill`을 일시정지 용도로 사용하지 않기

`swarm{action:"status"}`를 실행하면 각 Worker의 실시간 상태를 확인할 수 있으며, 상태는 딱 네 가지뿐입니다.

| 상태 | 의미 및 실행 동작 | 올바른 대응 방법 |
| :--- | :--- | :--- |
| `waiting` | 메시지 보드에서 휴면 대기 중, **토큰을 전혀 소모하지 않음** | `@name`, `@<prefix>`, `@all`로 호출될 때만 깨어나므로 필요할 때 바로 메시지로 작업 지시 |
| `working` | 추론, 도구 호출 또는 모델 응답 대기 중 | 미리 메시지를 보내 두면 현재 턴 종료 후 읽으므로 재촉할 필요 없음 |
| `stopped` | 서비스 재시작 후 아직 메모리에 로드되지 않은 상태 | 메시지 보드에서 `@name`으로 호출하면 자동 복구되며 `waiting`과 동일하게 작업 할당 가능 |
| `killed` | 영구 종료되며 해당 `share` / `branch` 워크스페이스도 함께 삭제 | 복구 불가 및 동일 이름 재사용 불가, 남은 작업은 새 Worker를 `add`해 인계해야 함 |

꼭 기억해야 할 원칙은 `waiting` 상태 **그 자체가 무료 일시정지**라는 점입니다. 할 일이 없는 Worker를 보드에 남겨 두어도 비용은 들지 않습니다. 더 이상 절대 필요하지 않다고 확신하거나 무한 루프에 빠졌을 때만 `kill`을 사용해야 합니다.

### 실전 효율을 높이고 사고를 막는 6가지 고급 운용 습관

`/swarm`을 매끄럽게 돌리려면 문서에는 세세히 적혀 있지만 실전에서 놓치기 쉬운 아래 여섯 가지 습관이 중요합니다.

1. **앞선 내용을 복사·요약하지 말고 순번으로 참조하기**: 메시지 보드의 모든 발언에는 순차적으로 증가하는 `#seq` 번호가 붙습니다. 리뷰어나 후속 담당자에게 작업을 넘길 때는 `@verifier check #4 and #6` 또는 `@parser match the signature in #8`처럼 직접 번호를 인용하는 것이 좋습니다. 이전 보고를 다시 요약해 적지 않으면 컨텍스트를 아끼고 전달 과정의 왜곡도 막을 수 있습니다.
2. **멘션(`@`)은 이메일 참조(CC)가 아니라 호출 초인종**: 한 명을 더 `@`할 때마다 Agent 하나가 더 깨어나 한 턴의 토큰을 소비합니다. 1:1 인계(예: `author <-> verifier`)에서는 Worker가 다음 작업자 한 명만 `@`하도록 규칙을 정하고, 최종 납품(약속된 형식 `@coordinator [done] <summary>`)이나 판단이 필요한 블로커 발생 시에만 `@coordinator`를 호출합니다. `@all`은 전원 필독 규칙이나 인터페이스 변경 공지에만 아껴 씁니다.
3. **Worker가 8명을 넘거나 도메인이 나뉘면 Channels 열기**: `swarm`이 `channel` 액션을 지원하는 경우 `swarm{action:"channel", op:"create", channel:"parser", topic:"lexer and parser"}`처럼 도메인별 채널을 만들고, Worker를 추가할 때 `channels:["parser"]`를 지정합니다. 모든 멤버는 기본적으로 `main` 채널에 속하므로, 채널이 효과를 발휘하려면 **도메인 내부 논의는 각 채널 안에 머물도록** `#parser`, `#ui` 세부 대화를 격리하고 `main`에는 영역 간 의사결정과 최종 결과만 남겨야 합니다. 다른 채널에 문의할 때는 `@all` 대신 `@#parser`를 쓰고, 해당 영역 작업이 끝나면 `op:"archive"`로 아카이브합니다.
4. **워밍업된 컨텍스트는 `fork`로 바로 상속하기**: 새로 `add`한 Worker는 기본적으로 콜드 스타트되어 메인 대화나 앞선 조사 과정을 알지 못합니다. 조사 경로를 둘로 분기해 병렬 진행하거나, 이미 핵심 코드를 파악한 Worker를 대체해야 할 때는 `fork:"<member>"`(또는 `"coordinator"`)를 넘겨 워밍업된 컨텍스트를 그대로 이어받아 작업할 수 있습니다.
5. **할당량 소진 시 삭제 후 재생성하지 말고 제자리에서 모델 전환하기**: 대규모 Swarm을 돌리다 보면 특정 Worker의 할당량이 바닥나는 경우가 잦습니다(에러 발생 후에도 `status`는 `waiting`으로 표시되며 스스로 재시작하지 않습니다). 이때 먼저 `swarm{action:"models"}`로 각 모델의 실시간 `quota_remaining`과 `quota_resets`를 확인한 뒤, 대상 멤버가 `waiting` 상태일 때 `swarm{action:"model", name:"parser", model:"<new-model>"}`을 실행합니다(Coordinator 자신도 `name`을 생략하거나 `"coordinator"`를 지정해 전환 가능). **기존 대화 이력을 전부 유지한 채 새 모델에서 그대로 작업을 이어가므로** `kill` 후 처음부터 다시 시작할 필요가 전혀 없습니다.
6. **적대적 Verifier는 1:2~4 비율로 배치하고, 문제 보고만 하며 파일 수정 금지**: 작성자 2~4명당 `verifier` 1명을 배치해 diff 확인, 테스트 실행, 엣지 케이스 결함 탐지를 전담시키고 직접 `@author`에게 피드백하게 합니다. 핵심 철칙은 **리뷰어가 문제를 보고만 하고 직접 코드를 고치지 않는 것**입니다. 리뷰어가 파일을 직접 수정하기 시작하면 원 작성자와 같은 소스에서 곧바로 충돌이 발생합니다.

추가로, 동일한 역할의 Worker 그룹이나 샤딩된 Worker를 한 번에 띄워야 한다면 `swarm{action:"add"}`에 `n`이나 `tasks` 리스트를 전달할 수 있습니다. 그러면 `<name>-1`부터 `<name>-<k>`까지 자동 생성됩니다(`@<name>`으로 그룹 전체 호출, `@<name>-1`로 개별 호출). 또한 개별 Worker도 스스로 helper를 `add`해 하위 작업을 분담시킬 수 있으며, 해당 helper의 결과 통합과 `kill` 정리까지 직접 책임집니다.

---

## 4. `run_workflow` Python 동적 워크플로우: 오케스트레이션을 코드로 작성하기

앞선 두 방식은 모두 LLM이 대화 루프 안에서 다음에 누구를 호출할지 스스로 판단합니다. 하지만 어떤 작업은 제어 흐름 자체가 애초에 명확하고 결정적인 코드 로직인 경우가 많습니다. 예를 들어 변경된 파일 15개를 추출한 뒤, 경량 모델 15개를 병렬로 띄워 고정된 기준에 따라 리뷰하고, 구조화된 JSON 결과를 모아 고위험 항목만 필터링해 수석 리뷰어에게 최종 검수를 맡기는 흐름입니다.

이런 작업에서 LLM이 자연어로 도구를 15번 호출하게 두면 느리고 비용도 많이 들며, 중간에 파일 하나를 빼먹을 위험도 있습니다. Antigravity가 제시하는 세 번째 해법이 바로 `run_workflow`입니다. **짧은 Python 비동기 스크립트를 직접 작성해 오케스트레이션 로직을 코드화**하는 방식입니다(`PATH`에 Python 3.8+ 필요, 최상위 `await` 지원).

실행할 때 코드를 `Script` 인자로 바로 넘길 수도 있지만, 실전에서는 scratch 디렉터리에 파일로 저장한 뒤 절대 경로 `ScriptPath`로 실행하는 편을 권장합니다. 에러가 났을 때 정확한 줄 번호가 표시되고, 수정 후 재실행하기도 훨씬 편합니다. 외부 입력은 `Args`를 통해 `args` 딕셔너리로 스크립트에 주입되며, 기본 작업 디렉터리는 `WORKSPACES[0]`입니다. 순수 도구 팬아웃처럼 금방 끝나는 스크립트는 `WaitMsBeforeAsync`(최대 `10000`ms)를 지정해 같은 턴에서 즉시 결과를 받을 수 있고, 오래 걸리는 스크립트는 백그라운드에서 완료된 뒤 콜백으로 알림이 옵니다.

### 6가지 핵심 프리미티브와 `call_tool`

스크립트 런타임에는 6가지 오케스트레이션 프리미티브와 도구를 직접 호출하는 `call_tool`이 기본 내장되어 있습니다.

| 프리미티브 | 동작 및 핵심 세부 사항 |
| :--- | :--- |
| `phase(name)` | 명명된 단계를 시작하며, 이후 로그 출력과 Agent 카드가 UI에서 단계별로 그룹화되어 표시됨 |
| `log(*args)` | 워크플로우 결과의 `Logs:` 영역에 기록하고 UI에 실시간 표시(`print()` 출력은 `Output:`으로 분류) |
| `agent(...)` | 워크플로우 Agent 선언(`prompt`, `schema`, `role`, `type_name`, `workspace`, `model` 지원), 지연(lazy) 정의 방식이라 `await` 또는 호출 전에는 실행되지 않음 |
| `parallel(items, fn)` | `fn(item)`을 병렬 실행하고 원래 입력 순서대로 결과 반환, **하나라도 실패하면 같은 배치의 나머지 작업을 즉시 모두 취소** |
| `pipeline(items, fn)` | `fn(item)`을 항목별로 직렬 실행하고 순서대로 결과 반환 |
| `trajectory(...)` | 이번 `run_workflow` 시작 이전의 메인 세션 이력 단계를 조회(`tools`, `types`, `last`, `min_index`, `max_index` 필터 지원), 메모리에서 정리된 오래된 단계는 상태가 `CLEARED`이고 `output`이 `None`이므로 필요 시 `transcript.jsonl` / `transcript_full.jsonl`로 폴백해 읽어야 함 |
| `call_tool(name, **args)` | 허용된 도구를 직접 호출해 `str` 반환, 워크플로우 내부에서는 **사용자에게 권한 승인 팝업을 띄울 수 없으므로** 사전 승인되지 않았거나 Hook에 차단되면 `ToolError`(`.denied == True`) 발생 |

### 강력한 구조화 출력 계약과 두 가지 호출 방식

`run_workflow`가 일반 Subagent와 가장 크게 다른 점은 **강력한 반환 계약(Contract)**입니다.

- 모든 `agent(...)` 호출에는 `schema`(JSON Schema 딕셔너리 또는 문자열, 순수 텍스트 응답은 `{"type": "string"}`)를 반드시 전달해야 합니다. 워크플로우 하위 Agent는 내장 `finish` 도구를 명시적으로 호출해 결과를 제출해야 하며, Schema 검증을 통과해야만 파싱되어 Python 스크립트로 반환됩니다. Agent가 `finish`를 호출하지 않고 그대로 종료되면 워크플로우는 즉시 실패로 판정합니다.
- `agent(...)`는 성격이 전혀 다른 두 가지 호출 패턴을 지원합니다(동일 객체에서는 둘 중 하나만 선택해야 하며 혼용 불가).
  1. **일회성 호출**: `res = await agent(prompt, schema=...)` 형태로 바로 실행하고 종료합니다(같은 객체를 두 번 `await`해도 한 번만 실행되고 캐시된 결과를 반환).
  2. **멀티 턴 컨텍스트 유지**: 먼저 `reviewer = agent("상시 지침", role="Reviewer")`처럼 선언한 뒤 여러 차례 `await reviewer(prompt, schema)`를 호출합니다. 모든 턴이 동일한 대화 컨텍스트에서 순차 실행되며, 사용이 끝나면 명시적으로 `del reviewer`로 해제합니다(워크플로우 종료 시에도 모든 Agent는 자동 정리).

### 실전 템플릿: Discover → 팬아웃 리뷰 → 상태 유지 집계

아래는 조금만 수정해 바로 실무에 투입할 수 있는 Python Workflow 스크립트 템플릿입니다. 먼저 메인 세션 이력에서 최근 실패한 명령 단서를 수집하고 이번 변경의 핵심 파일을 찾아낸 뒤, `flash` 티어로 각 파일을 병렬 리뷰하고, 마지막에 컨텍스트를 유지하는 `reviewer`가 구조화된 JSON 보고서를 생성하고 2차 검증까지 수행합니다.

```python
import json

# 1. 이번 워크플로 시작 전 메인 대화에 실패한 명령이 있는지 먼저 확인하여 중복 실행 방지
phase("Discover")
failed_steps = await trajectory(tools=["run_command"], last=15)
recent_errors = [
    s.output[:1500] for s in failed_steps
    if s.status == "ERROR" and s.output
]
log(f"Captured {len(recent_errors)} failed command output(s) from trajectory")

target_dir = args.get("dir", "src/")
files = await agent(
    f"{target_dir} 아래에서 현재 변경 사항과 직접 관련된 핵심 소스 파일 경로를 최대 12개까지 나열하고, 경로 배열만 반환하세요.",
    schema={"type": "array", "items": {"type": "string"}},
    role="Discover changed files",
    type_name="research",
    model="flash",
)
log(f"Discovered {len(files)} file(s): {files}")

# 2. 파일별 병렬 팬아웃 리뷰: flash로 비용을 제어하고 구조화된 JSON 출력 강제
phase("Review")
review_schema = {
    "type": "object",
    "properties": {
        "file": {"type": "string"},
        "severity": {"type": "string", "enum": ["none", "low", "high"]},
        "issues": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["file", "severity", "issues"],
}

reviews = await parallel(
    files,
    lambda f: agent(
        f"파일 {f}의 동시성 안전성, 오류 처리 및 경계 조건을 리뷰하세요. 문제가 없으면 severity는 none, issues는 빈 배열로 반환하세요.",
        schema=review_schema,
        role=f"Review {f}",
        type_name="research",
        model="flash",
    ),
)

high_risk = [r for r in reviews if r["severity"] == "high"]
log(f"High-severity files: {len(high_risk)} / {len(reviews)}")

# 3. 상태 유지형 메인 리뷰어: 동일 컨텍스트에서 고위험 항목을 집계한 뒤 오류 로그와 결합해 수정 우선순위 제시
phase("Verify")
reviewer = agent(
    "당신은 시니어 코드 리뷰 리드입니다. 재현 가능한 실제 결함에만 집중하고 사소한 스타일 지적은 하지 마세요.",
    role="Lead Reviewer",
    type_name="research",
)

summary = await reviewer(
    f"각 파일 리뷰 결과는 다음과 같습니다: {json.dumps(high_risk, ensure_ascii=False)}\n"
    f"중복을 제거하고 병합하여 실제로 배포를 차단해야 하는 결함 목록을 작성하세요.",
    schema={
        "type": "object",
        "properties": {
            "blockers": {"type": "array", "items": {"type": "string"}},
            "pass_gate": {"type": "boolean"},
        },
        "required": ["blockers", "pass_gate"],
    },
)

if not summary["pass_gate"] and recent_errors:
    plan = await reviewer(
        f"메인 대화의 최근 명령 오류 로그를 함께 참고하여: {recent_errors}\n"
        "우선순위 순으로 정렬된 최소 수정 단계를 제시하세요.",
        schema={"type": "array", "items": {"type": "string"}},
    )
    log("Recommended fix order:", json.dumps(plan, ensure_ascii=False))

del reviewer
print(json.dumps(summary, ensure_ascii=False, indent=2))
```

![run_workflow Python 팬아웃 오케스트레이션 스크립트와 /swarm 메시지 보드 협업 실측](/img/antigravity/10-workflow-swarm-demo.webp)

---

## 5. 선택 기준과 실전에서 가장 자주 빠지는 4가지 함정

지금 맡은 작업에 어떤 메커니즘을 써야 할지 고민된다면, 아래 의사결정 트리를 따라 한 번 점검해 보는 것만으로 대부분 답이 나옵니다.

{% mermaid %}
flowchart TD
    S["단일 Agent에서 컨텍스트/소요 시간/리뷰 병목 발생"] --> Q1{"작업 수가 4개 이하이며 서로 독립적인가?"}
    Q1 -->|예| A1["invoke_subagent: 필요에 따라 research / self / image-generator 선택"]
    Q1 -->|아니오| Q2{"오케스트레이션 로직을 결정적 코드(루프/팬아웃/파이프라인/JSON 집계)로 작성할 수 있는가?"}
    Q2 -->|예| A2["run_workflow: Python 비동기 스크립트 + parallel/pipeline + schema"]
    Q2 -->|아니오| A3["/swarm: Coordinator 분배 + 명명된 Worker(workspace: share) + Verifier"]
    A2 --> N2["코드 수정 작업은 agent에 workspace: share 설정 필수"]
    A3 --> N3["8명 초과 시 Channels 분리, 할당량 소진 시 제자리에서 action: model로 이어서 실행"]
{% endmermaid %}

마지막으로 멀티 Agent 실전에서 가장 자주 밟고, 할당량도 가장 크게 낭비하게 되는 네 가지 함정을 정리합니다.

### 함정 1: 파일 1개 고치는 작업에 `/swarm` 투입하기

`/swarm`은 명확하게 Quota Heavy로 표시되어 있습니다. 각 Worker가 독립적인 컨텍스트 윈도우를 유지할 뿐만 아니라, 메시지 보드의 공용 브리프와 `main` 채널 브로드캐스트까지 관련 멤버들의 컨텍스트로 흘러 들어갑니다. 모듈 하나를 수정하거나 글 한 편을 작성하고, 특정 지점만 점검하는 수준이라면 메인 Agent로 직접 처리하거나 `invoke_subagent` 1~2개만 띄워도 충분합니다. 작은 작업에 과도한 오케스트레이션을 투입할 필요가 없습니다.

### 함정 2: 브리프를 쓸 때 상대가 메인 세션을 봤을 거라 가정하기

`invoke_subagent`, `swarm add`, `run_workflow`의 `agent()` 모두 새로 띄운 에이전트는 기본적으로 **완전한 콜드 스타트** 상태입니다. 사용자의 최초 요청도, 앞에서 조사해 둔 결론도, 스크립트 내 다른 에이전트의 대화 내용도 전혀 보지 못합니다. 브리프에 "방금 얘기한 대로 parser 고쳐 줘" 한 줄만 적어 보내면 새 에이전트는 대부분 추측에 의존할 수밖에 없습니다.

딱 세 가지만 명확히 적어 주면 재작업의 80%를 줄일 수 있습니다. **담당할 파일 범위, 절대 건드리지 말아야 할 영역, 완료로 인정되는 구체적인 기준**입니다. 정말로 긴 컨텍스트를 이어받아야 한다면 `/swarm`에서는 `fork:"<member>"`를 바로 활용하면 됩니다.

### 함정 3: `run_workflow`의 `parallel`을 장애 허용 풀(Pool)로 착각하기

`parallel(items, fn)`은 엄격한 fail-fast 메커니즘입니다. 같은 배치 안에서 하위 Agent 하나라도 예외를 던지거나 `finish` 도구 호출을 누락하면, **병렬 실행 중이던 나머지 Agent까지 즉시 전부 취소**되어 그동안 소모한 토큰이 그대로 날아갑니다. 개별 파일의 실패를 허용하면서 나머지 성공 결과를 모두 수집해야 한다면, `parallel`에 넘기는 `async def` 래퍼 함수 안에서 직접 `try / except`로 예외를 잡아 에러 플레이스홀더(placeholder) 딕셔너리를 반환하거나, `pipeline`으로 전환해 하나씩 순차 진행해야 합니다.

### 함정 4: 같은 저장소를 병렬 수정하면서 `workspace: "share"`를 빼먹기

`workspace`의 기본값은 `inherit`입니다. 두 명 이상의 작성자가 같은 저장소에서 동시에 파일을 수정하거나 `npm run build`, `git` 명령을 실행하면 가볍게는 나중에 쓴 코드가 앞선 변경을 덮어쓰고, 심하면 락 파일 충돌 에러로 곧바로 깨집니다. 몸에 익혀 두어야 할 단순한 원칙은 하나입니다. 병렬 작성자는 `share`, 읽기 전용 조사와 `verifier`는 `inherit`, 그리고 **정리 전에는 반드시 변경 사항을 메인 워크스페이스에 병합**하는 것입니다.

---

## 시리즈 내비게이션

- 목차: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
- 이전 글: [Plugins와 팀 공유: `plugin.json`, Marketplace 및 설정 상속](/ko/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/)
- 다음 글: [Sidecars와 예약 작업: `/schedule`, `/automation`, `sidecar.json`](/ko/2026/11/28/antigravity/11-sidecars-schedule-and-automations/)
