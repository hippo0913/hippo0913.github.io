---
title: 소개
date: 2026-03-11 13:27:23
updated: 2026-12-03 19:15:00
---

## 소개

Linux 환경과 터미널을 주 무대로 삼는 소프트웨어 엔지니어입니다. 매일 쓰는 개발 도구를 손에 익게 다듬고, 현장에서 겪은 시행착오와 실제로 동작하는 해법을 정리해 기록하고 있습니다.

일상 개발은 주로 **Ubuntu / Zsh / Vim + Go / Python / K3s** 환경에서 진행하며, 주력 AI 코딩 도구 체인은 **Google Antigravity(`agy` CLI)**와 **Claude Code**입니다. 단순히 "프롬프트 한 줄을 어떻게 잘 쓸까"에 머무르기보다, **Rules, Skills, Hooks, MCP, 샌드박스 격리, 외곽 데몬 스크립트를 조합해 여러 AI 에이전트가 실제 업무 저장소와 일상 데스크톱 환경에서 안정적으로 협업하도록 만드는 엔지니어링**에 더 큰 관심을 두고 있습니다.

## 블로그 소개

이곳은 기술 도구를 직접 다루며 쌓은 1차 엔지니어링 경험—겪었던 시행착오, 파고들어 분석한 내부 메커니즘, 직접 작성한 소규모 스크립트와 실제로 검증된 워크플로우—을 기록하는 공간입니다. 모든 글은 **설정이 재현 가능하고, 명령어가 실기 검증을 거쳤으며, 문제 원인이 복기되어 있는 것**을 목표로 합니다.

현재 주로 다루는 세 가지 영역은 다음과 같습니다.

- **Google Antigravity (AGY)**: 아키텍처 전반과 CLI 실전부터 멀티 세션 동시성 격리, 지연 로딩 프록시, 커스터마이징 확장까지
- **Claude Code & AI 코딩 엔지니어링**: 공식 문서 정독, Agent Harness 설계, Hooks 가드레일, 실무 프로젝트 워크플로우
- **Linux 개발 환경 & 터미널 도구**: Vim, GNOME 데스크톱 및 터미널 일상 생산성 설정

## 처음 방문했다면 꼭 읽어볼 대표 글 5편

처음 들르셨다면 이 블로그의 성격이 가장 잘 드러나는 아래 5편부터 살펴보시길 권해 드립니다.

1. **[멀티 세션 Chrome 병렬 제어 충돌 방지: 탭 소유권 격리, 데스크톱 입력 뮤텍스 및 6번째 상태등 실전](/ko/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)**  
   여러 `agy` 세션이 동시에 브라우저와 데스크톱을 제어할 때 서로의 탭을 닫거나 포커스를 빼앗지 않도록 막는 방법을 다룹니다. CDP `targetId` 기반 양방향 MCP 가드레일 프록시, 물리 입력 리스 락, 6색 터미널 상태등을 자세히 해부합니다.
2. **[프로젝트 단위 `.agent/` 격리, 듀얼 프로토콜 Hooks 및 읽기 전용 DB/Redis 플러그인 실전](/ko/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)**  
   여러 개발자와 다양한 AI 도구가 공존하는 실제 업무 저장소를 위한 설계입니다. 디렉터리 오염 없는 격리 구조, `bash -c`/`python -c` 우회를 차단하는 듀얼 프로토콜 Hooks, 그리고 자격 증명이 저장소나 `ps aux`에 남지 않는 K3s 읽기 전용 DB 조회 플러그인을 소개합니다.
3. **[Claude Code의 초능력 엔진: Agent Harness 깊이 이해하기](/ko/2026/03/31/ai-tools/claude-code-harness-engineering/)**  
   단발성 대화 요령을 넘어 LLM 바깥을 감싸는 Harness 스캐폴딩을 아키텍처 관점에서 분석합니다. 왜 Harness가 에이전트의 수 시간짜리 복잡한 작업 완주 여부를 결정하는지 짚어 봅니다.
4. **[Claude Code로 블로그를 쓰는 전체 워크플로우: 30편 이상의 글을 관리하는 법](/ko/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)**  
   이 블로그 자체의 엔지니어링 생산 파이프라인 복기입니다. Skills, Hooks 가드레일, GitHub Actions를 엮어 글쓰기·검증·배포를 하나의 자동화 흐름으로 구축한 과정을 정리했습니다.
5. **[Google Antigravity (AGY) 입문: 4가지 진입점, 디렉터리 구조 및 핵심 메커니즘](/ko/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)**  
   AGY를 처음 접할 때 보는 전체 지도입니다. CLI / 2.0 / IDE / SDK 네 가지 진입점 선택 기준, 설정 디렉터리 계층 구조, 샌드박스 권한 판정 로직을 Claude Code 비교표와 함께 정리했습니다.

## 전체 4대 시리즈 안내

### [Google Antigravity (AGY) 엔지니어링 실전 · 목차](/ko/2026/11/28/antigravity/antigravity-advanced-series-index/)

공식 매뉴얼을 옮기는 대신 `agy` CLI를 실제 멀티 저장소, SSH, 무거운 MCP, 멀티 세션 동시 제어, 다중 머신 백업 환경에 안착시키며 만든 엔지니어링 스크립트, 설정 트레이드오프, 시행착오 복기를 기록했습니다. 총 6편입니다.

### [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)

`agy` CLI를 중심으로 Antigravity 2.0, IDE, Python SDK, 커스터마이징 확장, 멀티 Agent 오케스트레이션 실측 경험을 아키텍처 다이어그램·플로우차트·터미널 데모와 함께 체계적으로 정리했습니다. 완결, 총 15편입니다.

### [Claude Code 실전 심화 · 목차](/ko/2026/04/07/ai-tools/claude-code-advanced-series-index/)

실제 프로젝트 적용 사례, 시행착오 복기, 일상적인 활용 노하우를 담았습니다. Claude Code에 이미 익숙해졌고 개발 워크플로우에 깊숙이 통합해 안정성을 끌어올리고자 하는 개발자에게 적합합니다. 완결, 총 10편입니다.

### [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)

공식 문서 정독과 실전 대조를 병행하며 기본 사용법부터 Hooks, Skills, Subagents, MCP, Agent Harness까지 체계적으로 정리했습니다. 완결, 총 32편입니다.

### Linux 개발 환경

- [Ubuntu vimplus 설치 및 설정 가이드](/ko/2026/04/01/linux-tools/vimplus-setup/)
- [Ubuntu 22.04 GNOME 데스크톱 환경 설정 가이드](/ko/2026/04/02/linux-tools/gnome-setup/)

## 연락처

- GitHub: [@hippo0913](https://github.com/hippo0913)
- 글 속 설정이 오래되었거나 명령어 오류가 발생하거나 더 나은 엔지니어링 해법이 있다면 글 하단 댓글이나 GitHub으로 편하게 의견을 남겨 주시기 바랍니다.
