---
title: "Claude Code 실전 심화 · 목차"
date: 2026-04-07 10:00:00
updated: 2026-12-08 14:00:00
tags:
  - Claude Code
  - 엔지니어링 실전
categories:
  - AI 도구 시리즈
series: claude-code-advanced
series_index: 0
sticky: 20
description: "실제 프로젝트 실전, 시행착오와 함정 피하기, 일상 활용 노하우까지. Claude Code에 이미 익숙해졌고 생산성을 한 단계 더 끌어올리고 싶은 개발자를 위한 심화 시리즈입니다."
cover: /img/covers/claude-practice.webp
---

> 공식 문서를 다 읽고 나면 그다음엔 무엇을 해야 할까요? 이 시리즈에서는 실무에서 직접 겪은 경험과 시행착오, 그리고 핵심 활용 노하우를 다룹니다.

---

## 사전 읽기

이 시리즈는 다음과 같은 분을 대상으로 합니다.

- [Claude Code 입문 가이드](/ko/2026/03/12/ai-tools/claude-code-series-index/) 시리즈의 핵심 편을 이미 읽으신 분
- Claude Code를 실제로 최소 일주일 이상 사용해 보신 분
- CLAUDE.md, Skills, Hooks의 기본 개념을 이해하고 계신 분

<!-- more -->

---

## 글 목차

### 시행착오와 함정 피하기

| # | 글 제목 | 요약 |
|---|------|------|
| 1 | [Claude Code 실전 실패 현장: 진땀 뺐던 순간들](/ko/2026/04/07/ai-tools/claude-code-pitfalls-common-mistakes/) | 실제 실패 사례 6가지의 원인 분석과 재발 방지 대책을 정리합니다. |
| 2 | [컨텍스트가 터졌을 때 대처법: Claude Code 장기 작업 생존 가이드](/ko/2026/04/07/ai-tools/claude-code-pitfalls-context-management/) | 컨텍스트 오버플로의 조기 경고 신호와 3가지 대응 전략을 소개합니다. |
| 3 | [CLAUDE.md 작성 시 피해야 할 7가지 안티패턴](/ko/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) | CLAUDE.md가 오히려 발목을 잡게 만드는 작성 방식과 개선 방법을 살펴봅니다. |

### 일상 활용 노하우

| # | 글 제목 | 요약 |
|---|------|------|
| 4 | [Claude Code에게 제대로 지시하는 법: 프롬프트 실전 기법](/ko/2026/04/07/ai-tools/claude-code-mindset-prompting/) | 4가지 핵심 원칙과 6가지 실무 시나리오의 Before/After 비교를 담았습니다. |
| 5 | [언제 Claude Code를 믿고 맡기고, 언제 직접 해야 할까](/ko/2026/04/07/ai-tools/claude-code-mindset-trust/) | 작업별로 어디까지 맡길지 판단할 수 있는 신호등(빨강·노랑·초록) 신뢰 프레임워크를 소개합니다. |
| 6 | [Claude Code 일상 SOP: 나의 표준 작업 절차](/ko/2026/04/07/ai-tools/claude-code-mindset-daily-sop/) | 작업 시작부터 최종 커밋까지 바로 가져다 쓸 수 있는 고정 작업 절차를 정리합니다. |

### 실제 프로젝트 실전

| # | 글 제목 | 요약 |
|---|------|------|
| 7 | [Claude Code로 Go 백엔드 프로젝트 처음부터 구축하기](/ko/2026/04/07/ai-tools/claude-code-real-project-go-backend/) | CLAUDE.md 작성부터 API 엔드포인트 배포까지 전체 프로젝트 구축 과정을 따라갑니다. |
| 8 | [Claude Code로 블로그를 쓰는 전체 워크플로우](/ko/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/) | 30편 이상의 글, Skills, Hooks, 자동 배포까지 이 블로그를 관리하는 전체 방식을 공개합니다. |
| 9 | [나만의 Claude Code 상태 표시줄 만들기](/ko/2026/04/17/ai-tools/claude-code-custom-statusline/) | Git 상태, 컨텍스트 사용량, 토큰 처리 속도 등을 실시간으로 표시하는 커스텀 상태 표시줄 스크립트와 전체 코드 해설을 제공합니다. |
| 10 | [Hooks로 Claude Code 워크플로우 지키기](/ko/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) | Agent 가로채기, 자동 포맷팅, 스크린샷 검증, 빌드 검사 등 4가지 실전 Hook 사례를 다룹니다. |

### 원리와 아키텍처 심화

| # | 글 제목 | 요약 |
|---|------|------|
| 11 | [한 편으로 이해하는 RAG: AI에 '외부 기억 장치'를 달아 주는 기술 원리](/ko/2026/04/07/ai-tools/what-is-rag/) | RAG 원리와 Contextual Retrieval을 정리하고, Claude Code가 기존 벡터 RAG 대신 `grep`/`glob`과 컨텍스트 엔지니어링을 선호하는 이유를 비교합니다. |

### 핵심 빠른 참조 및 크로스 도구 아키텍처

| 주제 | 글 제목 | 요약 |
|---|------|------|
| FAQ | [Claude Code 핵심 트러블슈팅 FAQ: 인증, MCP, Hooks 및 컨텍스트 빠른 참조](/ko/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/) | "증상 → 한 줄 결론 → 진단 명령어" 구성으로 6대 핵심 에러를 30초 만에 좁혀 해결합니다. |
| 크로스 도구 | [하나의 규칙으로 듀얼 도구 구동: AGENTS.md, Skills, MCP 크로스 도구 재사용 아키텍처](/ko/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) | 단일 진실 공급원(SSOT) 아키텍처로 동일한 규칙, Skills, 이중 프로토콜 Hooks 및 MCP로 Claude Code와 Antigravity를 함께 구동합니다. |
| 선택 기준 | [Google Antigravity (AGY) vs Claude Code 실전 선택 기준과 듀얼 도구 협업 가이드](/ko/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) | 8가지 차원 비교, 의사결정 트리 및 3가지 듀얼 도구 협업 고효율 전략을 정리합니다. |

---

*최종 업데이트: 2026-12-08*
