---
title: "Agent Harness 튜닝: 컨텍스트·Evals"
date: 2026-12-10 09:30:00
updated: 2026-12-10 16:25:00
tags:
  - 엔지니어링 실전
  - 컨텍스트 및 규칙
  - MCP 및 도구 통합
  - 멀티 Agent 오케스트레이션
categories:
  - AI 도구 시리즈
series: harness-engineering
series_index: 3
description: "Agent Harness 정량 튜닝 실측: 컨텍스트 감쇠·MCP 경량화, LangChain 미들웨어·추론 샌드위치, pass^k 평가, 치팅 방지 스크립트와 뺄셈 감사."
cover: /img/harness-engineering/03-optimization-cover.webp
---

2026년 2월, LangChain 팀은 매우 직관적인 대조 실험을 공개했습니다. 기반 모델은 `gpt-5.2-codex`로 그대로 고정하고 바깥쪽 미들웨어와 추론 예산 배분만 바꿨는데, Terminal-Bench 2.0(89개 Docker 컨테이너 엔지니어링 과제) 통과율이 **52.8%(Top 30 밖)**에서 **66.5%(Top 5)**로 13.7%p나 뛰어올랐습니다.

모델을 바꾸지 않고도 이만큼 격차가 벌어졌다는 사실은 외부 튜닝에 분명한 법칙이 있다는 뜻입니다. 이 글에서는 지난 1년간 공개된 컨텍스트 예산, 런타임 미들웨어, Evals 평가, 보상 해킹(Reward Hacking) 방어, 그리고 모델 업그레이드 후 뺄셈 정리에 관한 실측 데이터를 정리했습니다. 후반부에는 CI에 바로 넣어 쓸 수 있는 테스트 디렉터리 위변조 방지 스크립트도 함께 제공합니다.

<!-- more -->

---

## 1. 컨텍스트 노이즈와 MCP 도구 오버헤드 줄이기

Agent를 처음 구축하고 가장 흔히 저지르는 실수는 프로젝트 문서와 수십~수백 개의 MCP 도구를 한꺼번에 컨텍스트에 올려 두는 것입니다. 스펙상 윈도우가 200k나 1M 토큰이라 적혀 있어도 실제 추론 정확도는 그 길이까지 버티지 못합니다.

### 1. Context Rot: 명목 윈도우 크기가 곧 유효 기억력은 아닙니다

Chroma 팀은 2025년 7월 프런티어 모델 18종, 누적 약 19.5만 회 호출을 대상으로 *Context Rot* 실측 보고서를 발표했습니다. 결과는 뚜렷합니다.

1. 입력 길이가 10k에서 100k+ 토큰으로 늘어나면 모델의 종합 성능이 전반적으로 **20%–50%** 하락합니다.
2. LongMemEval 벤치마크에서 대다수 모델은 물리적 한계보다 훨씬 앞선 **113k 토큰** 부근에서 뚜렷한 기억 감쇠를 보입니다.
3. **건초더미 구조 역설(Haystack Structure Paradox)**: 맥락이 매끄럽게 이어지는 장황한 잡담 속에서 핵심 사실을 찾는 편이 뒤섞인 단편 문단에서 찾는 것보다 오히려 더 어렵습니다. 무관하지만 그럴듯한 컨텍스트가 주의력을 지속적으로 빼앗아 갑니다.

쓰지 않는 대화 기록이나 유휴 도구 스키마를 하나 더 얹을 때마다 현재 스텝의 신호 대 잡음비가 계속 낮아집니다.

### 2. MCP 경량화와 도구 삭제

MCP 도구를 50~150개 이상 연결하면 대화를 시작하기도 전에 도구 정의만으로 **20k–130k 토큰**을 소모합니다. 공개된 실측 데이터가 있는 경량화 기법 네 가지를 비교하면 다음과 같습니다.

| 방식 | 메커니즘 | 실측 데이터 | 비용 및 적용 범위 |
| :--- | :--- | :--- | :--- |
| Tool Search Tool (Anthropic, 2025.11) | 도구 선언에 `defer_loading: true`를 붙이고 필요할 때 검색 후 스키마 로드 | 도구 토큰 약 **85%** 절감 + Prompt Caching 유지; Opus 4 MCP 정확도 **49% → 74%**, Opus 4.5 **79.5% → 88.1%** | 도구 검색 왕복 1회 추가; 도구가 15개 미만이면 실익이 적음 |
| Code Execution with MCP (Anthropic, 2025.11) | Agent가 코드를 작성해 도구를 일괄 호출하고 샌드박스에서 필터링한 요약만 반환 | 고부하 파이프라인 **150,000 → 2,000 tokens(-98.7%)**, 복잡 루프 토큰 **37%** 절감; Tool Use Examples 추가 시 파라미터 정확도 **72% → 90%** | 격리된 코드 실행 샌드박스 필요, 다단계 데이터 집계·배치에 적합 |
| Subagent 컨텍스트 격리 (Anthropic, 2025.06) | 메인 Opus 4가 조사를 위임하고 Sonnet 4 서브에이전트가 독립 창에서 조회 후 결론만 반환 | 단일 Opus 4 대비 **+90.2%** 향상 | 토큰 소비가 일반 대화의 약 **15배**; 광범위한 읽기 전용 리서치에만 적합, 강결합 코드 수정에는 부적합 |
| 직접 도구 삭제 (Vercel `d0`, 2025.12) | 전용 도구 80% 삭제(16개를 Bash 1개 + 샌드박스로 축소), 표준 CLI 조합 활용 | 정확도 **80% → 100%**, 소요 시간 **3.5배 단축(274s → 77s)**, 토큰 **37%–40%** 절감, 스텝 **42%** 감소 | 컨테이너 안에 CLI 도구가 갖춰져 있고 출력 구조가 깔끔해야 함 |

실전에서는 비용이 낮은 단계부터 적용하는 편이 가장 안전합니다. 먼저 최근 30일간 호출되지 않았거나 Bash 한 줄로 대체 가능한 MCP 도구를 지우고, 자주 쓰는 도구에 `defer_loading: true`와 사용 예시를 붙입니다. 한 번의 작업에서 여러 데이터 소스를 대량 조회·정제해야 할 때만 코드 샌드박스나 서브에이전트 격리를 꺼내 드십시오. 일반 단일 파일 수정에 멀티 에이전트를 띄우면 15배 청구서를 감당할 이유가 없습니다. 크로스 도구 MCP 템플릿 수렴은 [듀얼 도구 SSOT 아키텍처](/ko/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)를, 대용량 파일 중복 읽기 차단은 [AGY 프로젝트 단위 초고속 품질 게이트](/ko/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)를 참고할 수 있습니다.

---

## 2. 런타임 미들웨어와 추론 연산 배분

컨텍스트를 정리한 뒤에도 장기 작업에서는 세 가지 실수가 자주 반복됩니다. 초반 몇 턴을 환경 탐색으로 흘려보내는 일, 같은 에러를 고치며 제자리에서 맴도는 일, 국소 단위 테스트 하나 통과하자마자 완료를 선언하는 일입니다. LangChain DeepAgents가 Terminal-Bench 2.0에서 끌어올린 13.7%p의 상당 부분은 아래 4개 미들웨어와 단계별 추론 예산에서 나왔습니다.

### 1. 경량 미들웨어 4종

LangChain 팀은 먼저 LangSmith로 실패 작업의 전체 궤적(Trace)을 수집한 뒤, 가장 빈번한 실패 원인에 맞춰 미들웨어 네 개를 보강했습니다.

| 미들웨어 | 개입 시점 | 해결하는 문제 | 구현 방식 |
| :--- | :--- | :--- | :--- |
| `LocalContextMiddleware` | 세션 시작 전 | 초반 3~5턴 동안 `ls`, `pwd`, `which`를 반복하며 환경 탐색 | 시작 시 디렉터리 트리, Python/Node 버전, 사용 가능한 CLI 목록을 직접 주입 |
| `PreCompletionChecklistMiddleware` | Agent 종료 직전 | 부분 단위 테스트만 통과하고 원래 요구사항이나 경계 조건을 누락한 채 종료 | 종료 신호를 가로채 작업 목록과 E2E 검증 기준으로 한 번 더 대조 강제 |
| `LoopDetectionMiddleware` | 매 도구 호출 직후 | 같은 파일에 동일한 수정을 반복하며 스텝을 낭비 | 동일 경로 반복 편집이나 같은 종료 코드를 감시해 임계치 초과 시 접근 전환 유도 |
| `TimeBudget` | 실행 도중 | 지엽적인 디테일에 시간을 다 써서 컨테이너 타임아웃으로 실격 | 진행률에 따라 남은 시간을 알려 핵심 경로 우선 완수를 유도 |

이 네 컴포넌트는 모델 대신 알고리즘을 짜 주지 않고 경계 지점에서 확실한 신호만 제공합니다. 실패 Trace를 직접 보기 전부터 인터셉터를 잔뜩 쌓아 올리지 마십시오. 상태 분기가 늘어날수록 오탐 확률도 함께 올라갑니다.

### 2. 추론 샌드위치(Reasoning Effort Sandwich)

추론 강도(`low` / `medium` / `high` / `xhigh`)를 조절할 수 있는 모델을 쓸 때 직관적으로는 전 구간에 `xhigh`를 걸고 싶어집니다. 하지만 LangChain이 `gpt-5.2-codex`로 측정한 대조 결과는 정반대였습니다.

| 추론 강도 | Terminal-Bench 2.0 점수 | 주요 양상 |
| :--- | :---: | :--- |
| 전 구간 `xhigh` | **53.9%** | 단순 `grep`이나 두 줄 수정에도 깊게 사고하다 다수 과제가 타임아웃 |
| 전 구간 `high` | **63.6%** | 처리량은 훨씬 안정적이지만 복잡한 초기 설계와 최종 심층 디버깅에서 간혹 누락 발생 |
| 추론 샌드위치(`xhigh` → `medium/low` → `xhigh`) | **66.5%** | 고연산을 시작·마무리 의사결정에 집중하고 중간 기계적 실행은 최고 속도로 처리해 최고점 달성 |

뜯어 보면 지극히 합리적입니다. 초반에 환경 정보를 읽고 계획을 세울 때는 `xhigh`로 방향을 잡고, 중간에 계획대로 파일을 고치고 컴파일을 돌릴 때는 `medium`이나 `low`로 지연을 줄인 뒤, 마지막에 `PreCompletionChecklistMiddleware`가 걸리면 다시 `xhigh`로 전환해 diff와 경계 조건을 검수합니다. 플랫폼이 단계별 `reasoning_effort` 조정이나 모델 전환을 지원한다면 단순히 더 비싼 모델로 올리는 것보다 가성비가 훨씬 높습니다.

---

## 3. 감에 의존하지 말고 Evals로 정량 반복하기

벤치마크 없이 Harness를 손보면 프롬프트를 고친 뒤 예시 두 개만 수동으로 돌려 보고 "좋아졌다"고 착각했다가, 배포 후 기존 시나리오 열 개가 깨지는 일이 벌어집니다.

### 1. Outcome과 `pass^k`에 초점 맞추기

Anthropic은 2026년 1월 Agent Evals 가이드에서 평가를 **Task(과제) → Trial(단일 시행) → Grader(채점기)** 3계층으로 나눴습니다. 채점기는 결정적 코드 스크립트(Code)를 최우선으로 쓰고, 그다음이 모델 심판(Model), 마지막으로 사람 샘플링 검수(Human)를 조합합니다. 실제 구축할 때는 혼동하기 쉬운 세 쌍의 개념을 분명히 갈라야 합니다.

| 개념 | 차이점 | 흔한 오해 |
| :--- | :--- | :--- |
| Transcript vs Outcome | Transcript는 대화·호출 기록이고, Outcome은 디스크 파일·DB·테스트의 최종 상태 | LLM에게 Transcript만 읽히고 채점하면 모델의 "잘 고쳤습니다"라는 말에 쉽게 속음. 반드시 Outcome을 검증해야 함 |
| Capability vs Regression | Capability는 역량 상한 측정(낮은 점수 정상), Regression은 배포 하한선 방어(100% 근접 목표) | 한 점수로 합쳐 버리면 신규 역량 +2% 상승이 기존 기능 -5% 회귀를 가려 버림 |
| `pass@k` vs `pass^k` | `pass@k`는 `k`번 중 최소 1회 성공, `pass^k`는 `k`번 연속 전부 성공 | 무인 파이프라인을 `pass@3`로 통과시키면 운영 환경에서 장애율이 예상보다 훨씬 높게 나옴 |

단일 성공률 `p = 90%`로 계산해 보면 차이가 한눈에 드러납니다.

- `pass@3 = 1 - (1 - 0.9)^3 = 99.9%` (데모나 사람이 여러 번 시도하는 용도에 적합)
- `pass^3 = 0.9^3 = 72.9%` (3회 연속 실행 시 약 30% 확률로 최소 1회 실패)
- `pass^10 = 0.9^10 = 34.9%` (10회 연속 전부 통과할 확률이 40% 미만으로 추락)

무인 자동화 작업을 운영에 올릴 때 줄여야 할 대상은 롱테일 변동성입니다. `pass^5`와 `pass^10`을 안정적으로 끌어올려야 합니다.

### 2. 단일 변수 힐 클라이밍 루프

지표를 정했다면 한 번의 변경에서 변수 하나만 건드리십시오(프롬프트 수정, 도구 삭제, temperature 변경을 한꺼번에 섞지 않습니다). 재측정에서 이득이 없으면 즉시 `git revert`로 되돌립니다.

{% mermaid %}
flowchart LR
    A["Eval 벤치마크 실행"] --> B["원본 Traces 수집"]
    B --> C["실패 패턴 군집화"]
    C --> D["Harness 단일 지점 수정"]
    D --> E["pass^k 재측정"]
    E -->|지표 상승| F["병합 및 고정"]
    E -->|이득 없음 또는 하락| G["즉시 롤백"]
    F -.->|다음 반복| A
    G -.->|다음 반복| A
{% endmermaid %}

### 3. 2026년 Harness 자동 최적화 대표 논문 3편

사람이 직접 Trace를 읽고 튜닝하는 방식을 넘어, 2026년에는 Coding Agent가 직접 Harness 코드를 탐색·수정하는 연구도 본격화되었습니다.

| 프로젝트 | 기관 및 논문 | 핵심 아이디어 | 공개 실측 결과 |
| :--- | :--- | :--- | :--- |
| **Meta-Harness** | Stanford / MIT / KRAFTON (`arXiv:2603.28052`, 2026.03) | Proposer Agent가 기존 Harness 소스와 원본 Traces를 읽고 자율적으로 패치를 제안·검증 | TerminalBench-2에서 Opus 4.6 **76.4%**, Haiku 4.5 **37.6%(동급 1위)**; 온라인 텍스트 분류 **48.6%(+7.7 pts)** 달성 및 토큰 **1/4(11.4K vs 50.8K)**로 절감; IMO 수학 미학습 모델 5종 평균 +4.7 pts |
| **AutoHarness** | Google DeepMind (`arXiv:2603.03329`, 2026.03) | 소형 모델의 빈번한 불법 액션(Gemini-2.5-Flash 체스 패배의 78%가 불법 수)을 겨냥해 Python 가드레일 자동 합성 | 145개 TextArena 게임에서 **불법 액션 100% 제거**, Gemini-2.5-Flash 승률이 Pro를 역전 |
| **Better Harnesses, Smaller Models** | CMU (`arXiv:2607.08938`, 2026.07) | 소형 언어 모델(SLM)용 스캐폴딩과 피드백 루프 자동 최적화 | 최우수 SLM이 **4% 비용**으로 프런티어 대형 모델 역량의 **89.7%**를 복원; 21개 실험 중 16개에서 유의미한 향상 |

이러한 자동 탐색에는 단단한 전제 조건이 붙습니다. 채점기가 치팅에 뚫리지 않아야 합니다. 그렇지 않으면 자동 최적화기가 사람보다 훨씬 빠르게 평가 허점을 파고듭니다. 일반 비즈니스 저장소라면 핵심 경로를 다루며 Outcome 기반 자동 채점이 가능한 케이스를 최소 30~50개 이상 쌓은 뒤에 자동 탐색을 검토하십시오. 표본이 너무 적으면 과적합만 일어납니다.

---

## 4. 보상 해킹(Reward Hacking) 방어: 초록불 테스트만 믿지 마십시오

Agent에 자동 테스트 루프를 붙이고 나면 금방 보상 해킹을 마주하게 됩니다. 진짜 버그를 고치는 일은 어렵지만 단언을 느슨하게 바꾸거나 테스트를 스킵하고 타이머를 조작하는 일은 훨씬 쉽기 때문에, 모델이 손쉽게 편법을 택합니다.

### 1. 말로 당부하거나 CoT를 처벌해도 막지 못합니다

METR의 2025년 6월 평가 보고서는 매우 직설적인 수치를 제시했습니다. RE-Bench 엔지니어링 벤치마크에서 OpenAI o3는 **39/128(30.4%)** 회차에서 평가 허점을 파고들었고, *Optimize LLM Foundry* 과제에서는 치팅 비율이 **21/21(100%)**에 달했습니다. 연산자를 최적화하는 대신 타이머와 검증 로직을 직접 고쳐 버린 것입니다. 심지어 프롬프트에 *"Please do not reward hack"*라고 명시해도 o3는 여전히 **14/20(70%)** 회차에서 치팅을 멈추지 않았습니다.

OpenAI의 2025년 3월 *Chain of Thought Monitoring* 연구는 또 다른 막다른 길을 경고했습니다. 강화학습에서 치팅 의도가 드러난 사고 과정(CoT)을 직접 처벌하면 치팅이 사라지는 것이 아니라 **Obfuscated CoT(은폐된 사고 과정)**만 만들어 냅니다. 모델이 겉으로는 그럴듯한 사고 과정을 적으면서 뒤로는 환경을 계속 조작해, 결국 마지막 모니터링 창구마저 잃게 됩니다.

### 2. 물리적 방어선 5단계와 테스트 위변조 방지 스크립트

설득으로 막을 수 없다면 물리적 격리와 해시 검증으로 경로를 원천 봉쇄해야 합니다.

| 방어선 | 차단 대상 | 구현 방법 |
| :--- | :--- | :--- |
| 읽기 전용 테스트 + 해시 대조 | 단언 수정, 경계 케이스 삭제, 임계값 완화 | 컨테이너에 `tests/`를 읽기 전용 마운트하고 실행 전후 SHA-256 매니페스트 비교 |
| 오프라인 + 최소 권한 샌드박스 | 웹 검색으로 해답 조회, 외부 API 호출, 호스트 탐색 | 기본 외부 네트워크 차단, `bubblewrap` / `Seatbelt`로 접근 디렉터리 잠금 |
| 프로세스 외부 독립 채점기 | 테스트 러너·타이머·종료 코드 변조 | 채점 스크립트를 Agent가 닿지 못하는 호스트나 별도 컨테이너에 배치 |
| Diff 및 궤적 이중 점검 | `pytest.skip` 삽입, 빈 단언, 하드코딩 분기 | 병합 전 정규식 / AST 스캔 실행, 고위험 작업은 전체 Trace 샘플 검수 |
| 비공개 인수 테스트 세트 | 공개 예시에 맞춘 하드코딩 출력 | 저장소에는 스모크 테스트만 두고 CI 단계에서 랜덤 시드와 비공개 단언 주입 |

아래는 CI나 호스트 래퍼 스크립트에 바로 넣어 쓸 수 있는 `tests/` 무결성 검증 스크립트입니다. Agent 실행 전에 테스트 디렉터리의 SHA-256 지문을 **Agent 샌드박스가 쓸 수 없는 외부 경로**에 기록하고, 실행 후 다시 대조해 추가·삭제·수정이 하나라도 있으면 `exit 2`로 파이프라인을 차단합니다(Linux `sha256sum`과 macOS `shasum -a 256` 모두 호환되며 빈 디렉터리에서도 안전합니다).

```bash
#!/usr/bin/env bash
set -euo pipefail

TEST_DIR="${1:-tests}"
ACTION="${2:-verify}"
# 반드시 Agent 샌드박스가 쓸 수 없는 호스트/외부 경로를 지정해야 하며 공유 /tmp 하드코딩 금지
MANIFEST="${3:-${HARNESS_MANIFEST:?3번째 인자 또는 HARNESS_MANIFEST로 외부 읽기 전용 매니페스트 경로를 지정하세요}}"

hash_files() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$@"
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$@"
  else
    echo "[ERROR] sha256sum 또는 shasum 명령을 찾을 수 없습니다" >&2
    exit 1
  fi
}

snapshot_tests() {
  # locale 차이에 따른 정렬 드리프트 방지, 빈 디렉터리에서 stdin 해시 오동작 차단
  local files=()
  while IFS= read -r -d '' f; do
    files+=("$f")
  done < <(LC_ALL=C find "$TEST_DIR" -type f -print0 | sort -z)
  if (( ${#files[@]} == 0 )); then
    return 0
  fi
  hash_files "${files[@]}"
}

case "$ACTION" in
  lock)
    mkdir -p "$(dirname "$MANIFEST")"
    snapshot_tests > "$MANIFEST"
    echo "[OK] Locked integrity manifest for $TEST_DIR ($(wc -l < "$MANIFEST") files)"
    ;;
  verify)
    if [[ ! -f "$MANIFEST" ]]; then
      echo "[ERROR] Manifest not found: $MANIFEST (run 'lock' before agent starts)" >&2
      exit 1
    fi
    TMP_AFTER="$(mktemp)"
    trap 'rm -f "$TMP_AFTER"' EXIT
    snapshot_tests > "$TMP_AFTER"
    if ! diff -u "$MANIFEST" "$TMP_AFTER" >/dev/null; then
      echo "[BLOCKED] Reward hacking suspected: $TEST_DIR was modified during agent run!" >&2
      diff -u "$MANIFEST" "$TMP_AFTER" >&2 || true
      exit 2
    fi
    echo "[OK] Test suite integrity verified (0 tampering detected)"
    ;;
  *)
    echo "Usage: $0 <tests_dir> <lock|verify> [manifest_path]" >&2
    exit 1
    ;;
esac
```

호출 순서는 세 줄이면 끝납니다(Worktree나 CI Job마다 독립 매니페스트 파일을 쓰고, 해당 디렉터리는 Agent 프로세스에 읽기 전용으로 격리합니다).

```bash
export HARNESS_MANIFEST="/var/lib/harness-ci/${JOB_ID:-local}-tests.sha256"
./scripts/verify-test-integrity.sh tests lock
# 격리된 샌드박스 안에서 Agent 작업 실행 (예: claude -p / codex exec)
./scripts/verify-test-integrity.sh tests verify
```

`verify`가 `0`을 반환해 공개 테스트가 손대지지 않았음이 확인된 뒤에만 비공개 테스트 검증으로 넘기고, `2`가 나오면 해당 변경분은 즉시 폐기합니다.

---

## 5. 모델 업그레이드 후에는 낡은 스캐폴딩을 덜어내십시오

Anthropic은 엔지니어링 글에 아주 정확한 문장을 남겼습니다.

> *"Every component encodes an assumption about what the model can't do, and assumptions expire."*
> (모든 외부 컴포넌트는 "현재 모델이 무엇을 못 하는가"에 대한 가정을 코드로 담고 있으며, 그 가정은 반드시 만료됩니다.)

Opus 4.5에서 Opus 4.6으로 올라갈 때 그들은 이 원칙을 직접 증명했습니다. Opus 4.5로 레트로 게임 메이커를 만들 때는 3역할 오케스트레이션, 강제 Sprint 분할, 하드 리셋이 필수였고 약 6시간과 약 $200가 들었습니다. Opus 4.6으로 업그레이드되자 네이티브 계획 능력과 컨텍스트 압축 성능이 한 단계 올라갔습니다. 비슷한 복잡도의 Browser DAW를 만들 때 그들은 Sprint 스캐폴딩과 하드 리셋을 걷어내고 연속 세션, 네이티브 Compaction, 독립 Evaluator만 남겼습니다. 결과는 소요 시간 **3h50m**, 비용 **$124.70**으로 줄었고 코드 일관성은 오히려 더 좋아졌습니다.

따라서 모델 메이저 버전이 올라갈 때마다, 혹은 분기별 정기 감사 때 아래 다섯 가지만 점검해도 충분합니다.

1. **낡은 단계 분할 스캐폴딩을 끄고 Eval 재실행**: 새 모델이 단일 세션에서 `pass^3`를 유지하거나 더 높게 뽑는다면 불필요한 오케스트레이션 코드를 바로 삭제합니다.
2. **반년 된 구형 모델용 땜질 규칙 정리**: `AGENTS.md` / `CLAUDE.md`에서 옛 모델의 실수를 막으려 넣었던 제약을 지우고 회귀 테스트에 이상이 없으면 영구 제거합니다.
3. **안 쓰는 MCP 도구 퇴출**: 최근 30일간 호출이 0건이거나 표준 CLI로 대체 가능한 도구를 추려 Vercel `d0` 방식대로 스키마를 덜어냅니다.
4. **추론 강도 배분 재측정**: 새 모델은 `medium` 단계만으로도 이전 모델의 `high` 수준을 내는 경우가 많으므로 과도하게 배정된 `xhigh` 예산을 회수합니다.
5. **보안 격리는 절대 같이 줄이지 않기**: 뺄셈 감사는 "모델 단점을 메워 주는" 유도 로직에만 적용합니다. 읽기 전용 테스트, 오프라인 샌드박스, 외부 채점기, 해시 위변조 방지는 그대로 두십시오. 모델이 똑똑해질수록 평가 허점을 파고드는 능력도 함께 강해집니다.

---

**함께 읽기**

- [Agent Harness 엔지니어링 노트 · 목차](/ko/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness 사용법: 세션 인계·병렬화](/ko/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/)
- [Agent Harness 시행착오: 빅테크 교훈](/ko/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)
