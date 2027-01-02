---
title: "Agent Harness 엔지니어링 노트 · 목차"
date: 2026-12-10 09:00:00
updated: 2026-12-10 16:20:00
tags:
  - 엔지니어링 실전
  - 멀티 Agent 오케스트레이션
  - 컨텍스트 및 규칙
  - Hooks와 자동화
categories:
  - AI 도구 시리즈
series: harness-engineering
series_index: 0
sticky: 6
description: "Agent Harness 시리즈 목차와 참고 색인: 규칙·Hooks 구축, 멀티 세션·Worktree 병렬, 컨텍스트·Evals 튜닝과 빅테크 시행착오를 정리합니다."
cover: /img/harness-engineering/series-cover.webp
---

같은 프런티어 모델이라도 저장소에 따라 성능 차이가 크게 벌어집니다. 어떤 프로젝트에서는 바로 병합 가능한 PR을 매끄럽게 제출하는 반면, 다른 저장소로 옮기면 테스트를 거듭 망가뜨리고 규칙을 무시하다가 에러 루프 속에서 할당량만 태워 버리기도 합니다.

프롬프트 몇 줄을 다듬거나 규칙 파일에 수백 줄짜리 설명을 쌓아 올리는 방식은 금방 한계에 부딪힙니다. 지난 1년간 업계에서 반복 검증된 공식은 의외로 단순합니다. 바로 **`Agent = Model + Harness`**입니다. 모델이 추론과 코드 작성을 맡는다면, 일상적인 산출물을 안정적으로 지탱하는 힘은 모델 바깥의 엔지니어링 제약—규칙 색인, 샌드박스 권한, 자동 차단 훅, 디스크 상태 파일, 객관적 평가(Evals)—에서 나옵니다.

블로그에는 이미 두 편의 선행 글이 있습니다. [Claude Code의 초능력 엔진: Agent Harness 깊이 이해하기](/ko/2026/03/31/ai-tools/claude-code-harness-engineering/)와 [하나의 규칙으로 듀얼 도구 구동: AGENTS.md, Skills, MCP 크로스 도구 재사용 아키텍처](/ko/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)입니다. 총 4편으로 구성된 이번 시리즈는 2025–2026년 여러 엔지니어링 팀의 공개 데이터와 로컬 도구 실측 결과를 바탕으로, 구축부터 일상 활용, 튜닝과 함정 회피까지 언제든 찾아볼 수 있는 참고 노트로 정리했습니다.

본문에서 다룬 디렉터리 템플릿, `PreToolUse` / `Stop` Hooks, OS 샌드박스 설정 및 테스트 디렉터리 SHA-256 치팅 방지 스크립트는 서드파티 의존성 없는 MIT 오픈소스 템플릿 저장소 **[`hippo0913/agent-harness-starter`](https://github.com/hippo0913/agent-harness-starter)**로 정리해 두었습니다. `./bootstrap.sh --target <repo> --dry-run` 사전 점검과 `--restore` 원클릭 롤백을 지원합니다.

<!-- more -->

---

## 1. Prompt에서 Harness까지: 초점은 어떻게 바뀌었는가

| 단계 | 핵심 관리 대상 | 주요 방식 | 흔한 한계 | 적합한 시나리오 |
| :--- | :--- | :--- | :--- | :--- |
| **Prompt Engineering** | 단일 질의응답의 입출력 | 역할 부여, Few-shot, CoT 프롬프트 | 컨텍스트가 바뀌면 효력이 사라지고, 권한 초과 명령이나 환각 실행을 막지 못함 | 단발성 질의응답, 일회성 소규모 스크립트 |
| **Context Engineering** | 컨텍스트 윈도우 내부 정보 | RAG, Skills 온디맨드 로딩, 대화 히스토리 압축 | 대화가 길어지면 주의력이 감쇠하고, 불필요한 규칙이 추론 속도를 떨어뜨림 | 멀티턴 협업, 중규모 코드 수정 |
| **Harness Engineering** | 모델 외부의 실행·검증 닫힌 루프 | 간결한 디렉터리 맵, Hooks/Linter, OS 샌드박스, Worktree, 독립 Evals | 스캐폴딩이 지나치게 무거우면 오히려 발목을 잡거나, 프롬프트를 보안 격리로 착각하기 쉬움 | 멀티 세션 기능 개발, 멀티 태스크 병렬 처리, 팀 공용 저장소 |

이러한 흐름을 뒷받침하는 공개 실측 데이터 몇 가지는 참고 가치가 매우 높으며, 이어지는 각 편에서 주제별로 자세히 인용합니다.

| 출처 | 적용한 변경 사항 | 공개 데이터 | 핵심 시사점 |
| :--- | :--- | :--- | :--- |
| **OpenAI Codex** (2026-02) | ~100줄 `AGENTS.md` 목차 + 6계층 의존성 linter + Worktree 격리 + 문서·중복 코드 정기 점검 | 5개월간 약 100만 줄 코드, 약 1,500건 PR 병합(초기 3명에서 7명으로 확대) | 결정적 linter와 정기 정리로 코드 품질을 지켜 매주 금요일 수동 정리 부담을 제거 |
| **LangChain DeepAgents** (2026-02) | `gpt-5.2-codex` 모델은 고정하고 4개 미들웨어와 단계별 추론 강도만 조정 | Terminal-Bench 2.0 `52.8%` → `66.5%`(+13.7 pt), Top 5 진입 | 같은 모델이라도 외부 피드백과 추론 예산 배분만으로 통과율을 크게 끌어올릴 수 있음 |
| **Anthropic 장기 앱 개발** (2025-11 / 2026-03) | 단일 Agent, 3역할 분리, 그리고 Opus 4.6 업그레이드 후 경량화 버전 비교 | 단일 Agent 약 `$9` 미완성품, 3역할 약 `$200` 동작 가능, Opus 4.6 경량화 `$124.70` / 3h50m | 독립 검증자가 자기 평가의 관대함을 막아 주며, 모델 업그레이드 후에는 낡은 스캐폴딩을 과감히 덜어내야 함 |
| **Vercel `d0`** (2025-12) | 전용 도구 `80%` 삭제(16개를 1개 Bash + 샌드박스로 축소) | 정확도 `80% → 100%`, 소요 시간 `3.5x` 단축(274s → 77s), Token `37%–40%` 절감 | 도구가 너무 많으면 선택을 방해하므로 인터페이스를 줄일수록 오히려 안정적이고 빨라짐 |
| **Stripe `Minions`** (2026-02) | 결정적 워크플로우 노드 + Agent 혼합, CI 자동 수정 최대 2회 상한 | 매주 `>1,300`건의 사람이 리뷰한 PR 병합 | 무한 루프에 맡기기보다 자동 재시도에 단단한 상한을 두는 편이 훨씬 통제 가능함 |
| **ETH Zurich** (2026-02) | 무설정, LLM 자동 생성, 수동 정선 `AGENTS.md` 비교(`arXiv:2602.11988`) | 자동 생성 성공률 `-3%`, 수동 정선 `+4%`, 두 방식 모두 추론 비용 `>20%` 증가 | 무작정 긴 문서를 쌓는 것은 득보다 실이 크므로 규칙은 반드시 짧게 압축해야 함 |

---

## 2. 본문 4편 목차

처음부터 순서대로 읽을 필요 없이, 지금 막혀 있는 지점에 맞춰 필요한 편부터 골라 보셔도 됩니다.

| # | 제목 및 링크 | 해결하는 문제 | 관련 기존 글 |
| :-: | :--- | :--- | :--- |
| **#1** | [Agent Harness 구축: 규칙·샌드박스·훅](/ko/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/) | 모델이 규칙을 자꾸 잊고 민감 파일을 건드리며 권한을 열어 주기 불안할 때: 간결한 `AGENTS.md`, `feature_list.json`, `PreToolUse`/`Stop` Hooks, OS 샌드박스와 MCP 최소 권한으로 저장소 가드레일 구축 | [Hooks로 Claude Code 워크플로우 지키기](/ko/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) ｜ [CLAUDE.md 작성 시 피해야 할 7가지 안티패턴](/ko/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) |
| **#2** | [Agent Harness 사용법: 세션 인계·병렬화](/ko/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/) | 장기 작업에서 세션이 바뀌면 맥락이 끊기고 멀티 브랜치 병렬 실행이 필요할 때: 6단계 인계 루프, 압축 vs 하드 리셋 기준, Git Worktree 병렬화, 주요 CLI/SDK 설정 빠른 참조와 장애 복구 | [AGY 프로젝트 단위 초고속 품질 게이트](/ko/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) |
| **#3** | [Agent Harness 튜닝: 컨텍스트·Evals](/ko/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/) | 대화가 길어질수록 성능이 떨어지고 MCP가 토큰을 다 먹으며 테스트가 꼼수를 부릴 때: 컨텍스트 경량화, 미들웨어와 추론 샌드위치, `pass^k` 평가, 보상 해킹 방지 스크립트 | [하나의 규칙으로 듀얼 도구 구동](/ko/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) |
| **#4** | [Agent Harness 시행착오: 빅테크 교훈](/ko/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/) | 규칙을 늘릴수록 오히려 느려지고 무거운 프로세스를 도입할지 고민될 때: 빈출 함정 4가지, 비용 계산, 부적합한 5가지 시나리오와 팀 도입 순서 정리 | [Agent Harness 깊이 이해하기](/ko/2026/03/31/ai-tools/claude-code-harness-engineering/) |

---

## 3. 전체 닫힌 루프는 어떻게 돌아가는가

Birgitta Böckeler는 Martin Fowler 블로그에서 Harness 메커니즘을 두 축으로 나눴습니다. **Guides(행동 전 지도와 경계 제공)**와 **Sensors(행동 후 스크립트와 평가로 이탈 포착)**입니다. 여기에 OpenAI가 문서 표류와 중복 코드를 청소하는 정기 점검까지 더하면 전체 흐름은 다음과 같습니다.

{% mermaid %}
flowchart LR
    TASK["작업 입력<br/>Issue / Spec"] --> GUIDE["사전 가이드<br/>AGENTS.md · Skills"]
    GUIDE --> MODEL["LLM 모델<br/>설계 및 코드 작성"]
    MODEL --> EXEC["실행 및 격리<br/>Worktree · bwrap · MCP"]
    EXEC --> SENSOR["사후 검증<br/>Hooks · Linters · Evals"]
    SENSOR -->|"exit 2 피드백 수정"| MODEL
    SENSOR -->|"검증 통과"| MERGE["병합 및 정기 정리<br/>PR 병합 · 문서 점검"]
    MERGE -.->|"신규 규칙 반영"| GUIDE
{% endmermaid %}

역할 분담 원칙은 단순합니다. 스크립트, linter, 컴파일 단계에서 막을 수 있는 항목(코드 포맷, 모듈 의존성 방향, 민감 파일 접근, 단위 테스트 종료 코드)은 전부 프로그램 검증에 맡기고, 자연어 규칙에는 도구로 잡아낼 수 없는 아키텍처 약속과 비즈니스 경계만 남깁니다.

적용 경계도 미리 그어 두어야 합니다. 일회성 스크립트나 초기 프로토타입에 무거운 프로세스를 다 얹을 필요는 없으며, 프로덕션 DB 마이그레이션·시크릿·결제 로직은 절대로 Agent에게 자동 수정을 맡겨서는 안 됩니다(구체적인 경계는 [#4 시행착오 노트](/ko/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/) 참고).

---

## 4. 참고 문헌 색인

이 시리즈에 인용된 데이터와 사례는 모두 아래의 공개 엔지니어링 블로그와 논문에서 가져왔습니다. 필요할 때 원문을 바로 확인하실 수 있습니다.

| 출처 | 문헌 제목 | 주요 인용 내용 |
| :--- | :--- | :--- |
| **OpenAI** (2026-02) | [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/) | ~100줄 `AGENTS.md` 색인, 6계층 의존성 linter, Worktree 격리 및 정기 정리 |
| **Anthropic** (2025-11) | [Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) | 멀티 세션 인계, `init.sh` + `feature_list.json` + `claude-progress.txt` |
| **Anthropic** (2026-03) | [Harness design for long-running application development](https://www.anthropic.com/engineering/harness-design-long-running-apps) | 3역할 분리, Sprint Contract 및 Opus 4.6 아키텍처 경량화 |
| **Anthropic** (2026-01) | [Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) | Task/Trial/Grader 계층, 역량 평가 vs 회귀 평가, `pass@k` vs `pass^k` |
| **Martin Fowler / Birgitta Böckeler** (2026-04) | [Harness engineering for coding agent users](https://martinfowler.com/articles/harness-engineering.html) | Guides와 Sensors 분류, 코드베이스 유지보수성 관점 |
| **LangChain** (2026-02) | [Improving Deep Agents with Harness Engineering](https://blog.langchain.com/improving-deep-agents-with-harness-engineering/) | Terminal-Bench 2.0 고정 모델 튜닝, 4개 미들웨어와 추론 샌드위치 |
| **Mitchell Hashimoto** (2026-02) | [My AI Adoption Journey](https://mitchellh.com/writing/my-ai-adoption-journey) | 6단계 개인 활용기, Ghostty 시행착오 기반 `AGENTS.md` 유지보수 |
| **ETH Zurich & LogicStar.ai** (2026-02) | [Evaluating AGENTS.md (arXiv:2602.11988)](https://arxiv.org/abs/2602.11988) | 자동 생성 vs 수동 규칙의 성공률 및 `>20%` 추론 오버헤드 실측 |
| **Vercel** (2025-12) | [We removed 80% of our agent's tools](https://vercel.com/blog/we-removed-80-percent-of-our-agents-tools) | `d0` 도구 삭제 후 정확도 `80% → 100%`, 지연 시간 `3.5x` 단축 |
| **Stripe** (2026-02) | [Minions: Stripe's one-shot, end-to-end coding agents](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents) | 하이브리드 워크플로우 노드, 최대 2회 CI 수정 및 주간 `>1,300` PR 병합 |
| **Cognition** (2025-06) | [Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents) | 멀티 Agent 인계 시 컨텍스트 손실과 다단계 오류율 누적 |
| **METR** (2025-06) | [Recent Frontier Models Are Reward Hacking](https://metr.org/blog/2025-06-05-recent-reward-hacking/) | RE-Bench에서 프런티어 모델의 평가 조작 비율과 방어 전략 |
