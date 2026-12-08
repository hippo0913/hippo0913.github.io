---
title: "Google Antigravity (AGY) 실전 가이드 · 목차"
date: 2026-11-28 16:00:00
updated: 2026-11-28 20:05:00
tags:
  - Antigravity
  - Gemini
  - 워크플로우 및 입문
categories:
  - Antigravity 실전
series: antigravity
series_index: 0
sticky: 30
description: "Google Antigravity (AGY) 15편 단일 계층 실전 연재 목차: 공식 매뉴얼 모듈에 완벽히 맞춰 agy CLI를 중심으로 모델 및 컨텍스트 예산, 핵심 슬래시 명령어, Rules/Skills/Hooks/MCP/Plugins 커스터마이징, 멀티 Agent 및 Sidecars, 데스크톱/IDE/브라우저, 보안 샌드박스 및 Python SDK까지 다룹니다."
cover: /img/antigravity/series-cover.webp
---

이 시리즈는 기존 블로그의 Claude Code 시리즈와는 완전히 별도로 연재하는 **Google Antigravity (AGY)** 전용 연재입니다.

평소 주력 도구로 `agy` CLI를 사용하며, Antigravity 2.0 데스크톱 앱, IDE, Python SDK도 함께 활용하고 있습니다. 전체 시리즈는 **단일 계층 15편 구조**로 구성되어 `antigravity.google/docs/` 공식 매뉴얼의 5대 모듈을 하나씩 그대로 따라갑니다. 각 편마다 로컬 실측 출력, 설정 작성법, 직접 겪은 시행착오를 담고, 가능한 한 아키텍처 다이어그램, 플로우차트, 실제 터미널 캡처를 함께 실어 평소 실무 매뉴얼처럼 언제든 찾아볼 수 있도록 정리했습니다.

<!-- more -->

---

## 연재 로드맵

전체 15편은 5단계로 나뉩니다. 먼저 입문, CLI, 모델·컨텍스트 관리, 내장 워크플로우 명령어를 익힌 뒤, 중반부에서 5대 커스터마이징 확장 체계를 집중 분석합니다. 이어서 멀티 Agent 자동화와 멀티 클라이언트·브라우저 연동을 살펴보고, 마지막으로 권한·샌드박스 및 Python SDK로 마무리합니다.

{% mermaid %}
flowchart TD
    S0["#0 시리즈 목차 (현재 페이지)"] --> S1["#1 AGY 입문: 4가지 진입점과 디렉터리 구조"]
    S1 --> S2["#2 agy CLI 일상 워크플로우와 핵심 명령어"]
    S2 --> S3["#3 모델 선택, Thinking Levels 및 컨텍스트 관리"]
    S3 --> S4["#4 핵심 워크플로우 명령어: /plan /learn /goal /grill-me /boost"]

    subgraph CUSTOM["커스터마이징 및 확장 체계"]
        S5["#5 Rules: AGENTS.md / GEMINI.md와 예산"]
        S6["#6 Skills: SKILL.md 점진적 로딩"]
        S7["#7 Hooks: hooks.json 가로채기 및 재작성"]
        S8["#8 MCP와 MCP Apps"]
        S9["#9 Plugins와 팀 설정 공유"]
    end

    S4 --> S5
    S5 --> S6
    S6 --> S7
    S7 --> S8
    S8 --> S9

    subgraph AUTO["멀티 Agent 및 백그라운드 자동화"]
        S10["#10 Subagents / Swarm / Python Workflows"]
        S11["#11 Sidecars와 /schedule 예약 작업"]
    end

    subgraph SURFACE["멀티 클라이언트 및 브라우저"]
        S12["#12 Antigravity 2.0과 Remote Control"]
        S13["#13 IDE, 주요 에디터 확장 및 브라우저 자동화"]
    end

    S9 --> S10
    S10 --> S11
    S1 --> S12
    S12 --> S13

    S11 --> S14["#14 권한 엔진, 터미널 샌드박스 및 엔터프라이즈 정책 거버넌스"]
    S13 --> S14
    S14 --> S15["#15 Python SDK와 Claude Code 완벽 마이그레이션 비교"]
{% endmermaid %}

---

## 글 목차

### 1. 입문 및 핵심 메커니즘

| # | 글 제목 | 공식 매뉴얼 모듈 및 주요 내용 | 상태 |
| :-: | :--- | :--- | :-: |
| 01 | [Google Antigravity (AGY) 입문: 4가지 진입점, 디렉터리 구조 및 핵심 메커니즘](/ko/2026/11/28/antigravity/01-antigravity-overview-and-architecture/) | `overview` / `getting-started`: 4가지 제품 형태 선택 기준, `/plan` 워크플로우, 디렉터리 구조, 샌드박스 판별 및 Claude Code 비교 | ✅ 발행됨 |
| 02 | [`agy` CLI 일상 워크플로우와 핵심 명령어](/ko/2026/11/28/antigravity/02-agy-cli-daily-workflow/) | `cli/reference` / `cli/best-practices`: 인증 및 `settings.json`, `@`/`!`, 모드와 추론 단계, `-p` 헤드리스 모드 및 JSON Schema | ✅ 발행됨 |
| 03 | [모델 선택, Thinking Levels 및 컨텍스트 토큰 관리](/ko/2026/11/28/antigravity/03-models-thinking-and-context-budget/) | `models` / `learn/context-and-tokens`: `agy models`, 사고 깊이 단계, Orchestrator 멀티 모델, `/context` 및 `/compact`, MCP 지연 로딩 | ✅ 발행됨 |
| 04 | [핵심 워크플로우 명령어: `/plan`, `/learn`, `/goal`, `/grill-me`, `/boost`](/ko/2026/11/28/antigravity/04-core-workflow-slash-commands/) | `commands/*` / `commands/learn`: 핵심 슬래시 명령어 트리거 경계, `/learn`을 통한 Rules·Skill 자동 축적, 장기 실행 작업 및 심층 리뷰 실전 | ✅ 발행됨 |

### 2. 커스터마이징 및 확장 체계

| # | 글 제목 | 공식 매뉴얼 모듈 및 주요 내용 | 상태 |
| :-: | :--- | :--- | :-: |
| 05 | [Rules: `AGENTS.md` / `GEMINI.md` 계층적 탐색과 컨텍스트 예산](/ko/2026/11/28/antigravity/05-rules-agents-md-and-budget/) | `rules`: Git 루트까지의 상위 탐색, `.agents/rules/`, 단일 파일 24 KB 상한, 20,000 토큰 예산 및 단계적 축소(폴백) 메커니즘, 작성 시 주의사항 | ✅ 발행됨 |
| 06 | [Skills: `SKILL.md` 점진적 로딩과 커스텀 런북 패키지](/ko/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/) | `skills`: 점진적 공개(Progressive Disclosure) 원리, `SKILL.md` + `scripts/` + `references/` 디렉터리 규격, 프로젝트 Skill 처음부터 패키징하기 | ✅ 발행됨 |
| 07 | [Hooks: `hooks.json`을 활용한 생명주기 가로채기와 파라미터 재작성](/ko/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/) | `hooks`: 생명주기 이벤트, `PreToolUse` 차단 및 `overwrite` 재작성, `Stop` 훅과 `continuationActive` 무한 루프 방지 | ✅ 발행됨 |
| 08 | [MCP와 MCP Apps: 외부 도구 연동 및 `ui://` 임베디드 인터페이스](/ko/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) | `mcp` + MCP Apps: Stdio / Streamable HTTP, `mcp_config.json` 설정, 도구 지연 로딩 및 `ui://` 인터랙티브 임베디드 뷰 | ✅ 발행됨 |
| 09 | [Plugins와 팀 공유: `plugin.json`, Marketplace 및 설정 상속](/ko/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/) | `plugins` + `json_configs`: `plugin.json` 매니페스트, `agy plugin install`, `skills.json`/`plugins.json` 상속·필터링 및 외부 가져오기 | ✅ 발행됨 |

### 3. 멀티 Agent 및 백그라운드 자동화

| # | 글 제목 | 공식 매뉴얼 모듈 및 주요 내용 | 상태 |
| :-: | :--- | :--- | :-: |
| 10 | [멀티 Agent 오케스트레이션: Subagents, `/swarm`, Python Workflows](/ko/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/) | `subagents` / `/swarm` / `run_workflow`: 3가지 오케스트레이션 방식 비교 및 선택, `inherit`/`branch`/`share` 워크스페이스 격리, 팬아웃 스크립트 실전 | ✅ 발행됨 |
| 11 | [Sidecars와 예약 작업: `/schedule`, `/automation`, `sidecar.json`](/ko/2026/11/28/antigravity/11-sidecars-schedule-and-automations/) | `sidecars` / `/schedule` / `/automation`: Cron 및 일회성 타이머, 백그라운드 상주 서비스 설정 및 생명주기 관리 | ✅ 발행됨 |

### 4. 멀티 클라이언트 인터페이스 및 브라우저 연동

| # | 글 제목 | 공식 매뉴얼 모듈 및 주요 내용 | 상태 |
| :-: | :--- | :--- | :-: |
| 12 | [Antigravity 2.0 데스크톱 앱과 Remote Control 원격 제어](/ko/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/) | Antigravity App + Remote Control: 사이드바와 보조 패널, 병렬 세션 관리, 모바일 및 브라우저에서 로컬 세션 원격 제어 | ✅ 발행됨 |
| 13 | [Antigravity IDE, 주요 에디터 확장 및 브라우저 자동화](/ko/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/) | `ide/*` / `ide/extensions` / `ide/browser`: Tab/Inline/Agent 3가지 모드, VS Code/JetBrains/Zed/Xcode 확장, 내장 브라우저 및 Chrome DevTools MCP | ✅ 발행됨 |

### 5. 보안 격리 및 확장 개발

| # | 글 제목 | 공식 매뉴얼 모듈 및 주요 내용 | 상태 |
| :-: | :--- | :--- | :-: |
| 14 | [권한 엔진, OS 터미널 샌드박스 및 엔터프라이즈 정책 거버넌스](/ko/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/) | `permissions` / `sandbox` + Enterprise: `Deny > Ask > Allow` 규칙 트리, Linux/macOS/Windows 샌드박스, Gemini Enterprise 및 `admin_settings.json` | ✅ 발행됨 |
| 15 | [Python SDK 확장 개발과 Claude Code 완벽 마이그레이션 비교](/ko/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) | Antigravity SDK + `getting-started` 마이그레이션: `google-antigravity` 비동기 스트리밍으로 `thoughts`/`tool_calls` 읽기, Claude Code 매끄러운 마이그레이션 체크리스트 | ✅ 발행됨 |

---

## 목적별 추천 읽기 순서

- **`agy`를 막 설치했다면**: `#1` → `#2` → `#3` → `#4` 순으로 먼저 읽으면 일상적인 인터랙션, 토큰 절약, 핵심 명령어를 곧바로 능숙하게 활용할 수 있습니다.
- **팀 저장소에 도입하려 한다면**: `#5`(Rules), `#6`(Skills), `#7`(Hooks), `#9`(Plugins 공유), `#14`(권한 및 샌드박스)를 중점적으로 살펴보시기 바랍니다.
- **프론트엔드 / 풀스택 자동화가 목적이라면**: `#8`(MCP Apps), `#10`(멀티 Agent), `#13`(브라우저 자동화)을 추천합니다.
- **Claude Code에서 넘어왔다면**: 먼저 `#1`의 개념 비교표를 확인한 뒤, `#5`, `#7`, `#9`와 `#15` 마이그레이션 체크리스트를 집중적으로 확인하시기 바랍니다.

---

## 자매 시리즈 · 엔지니어링 실전

기초 개념을 건너뛰고 `agy` CLI의 멀티 저장소 격리, SSH, 리소스 소모가 큰 MCP 지연 로딩, Chrome 세션 탭 그룹, 멀티 머신 백업에 쓰인 실제 스크립트와 시행착오 포스트모텀을 바로 보고 싶다면, 완결된 자매 시리즈를 이어서 참고하시기 바랍니다.

- 👉 [Google Antigravity (AGY) 엔지니어링 실전 · 목차 (총 6편)](/ko/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 👉 [Google Antigravity (AGY) 실전 FAQ: 설치, /fork, Browser Extension 및 트러블슈팅](/ko/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 👉 [Google Antigravity (AGY) vs Claude Code 실전 선택 및 병행 가이드](/ko/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)

👉 1편 바로가기: [Google Antigravity (AGY) 입문: 4가지 진입점, 디렉터리 구조 및 핵심 메커니즘](/ko/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)

---

*업데이트 기록: 2026-11-28 목차 및 #1, #2 발행으로 연재 시작; Antigravity 공식 매뉴얼에 맞춰 단일 계층 15편 로드맵으로 확장했으며, 현재 전편 완결(#1~#15 모두 발행됨)되었습니다.*
