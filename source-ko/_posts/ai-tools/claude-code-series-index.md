---
title: "Claude Code 입문 가이드 · 목차"
date: 2026-03-12 19:48:00
updated: 2026-04-07 10:00:00
tags:
  - Claude Code
  - 워크플로우 및 입문
categories:
  - AI 도구 시리즈
series: claude-code
series_index: 0
sticky: 10
description: "이 시리즈는 Claude Code를 활용해 개인 블로그를 구축하며 쌓은 실전 노하우를 기록한 글로, 공식 문서 정독 내용과 실제 시행착오 경험을 담았습니다. AI로 개발 생산성을 높이고 싶은 개발자분들께 추천합니다."
cover: /img/covers/claude-core.webp
---

> 📌 이 시리즈는 완결되었으며, 총 32편(핵심 요약 1편 + 실전 특집 4편 + 공식 문서 정독 27편)으로 구성되어 있습니다.

---

## 이 시리즈를 쓰게 된 이유

개인 블로그(Hexo + Butterfly 테마)를 구축하는 과정에서 개발 보조 도구로 Claude Code를 깊이 있게 활용했습니다.

처음에는 그저 "코드 자동 완성보다 조금 더 똑똑한 도구" 정도로만 생각했지만, 점차 다음과 같은 작업까지 맡길 수 있게 되었습니다.
- 전체 프로젝트 구조와 로직 파악
- 직접 스크립트 작성, 명령어 실행 및 결과 확인
- 오류 발생 시 스스로 디버깅하고 수정
- 여러 작업 간에 컨텍스트를 전달하며 협업

이 과정에서 적지 않은 시행착오를 겪었고, 실무에서 바로 통하는 방법론도 정리할 수 있었습니다.

**이 시리즈는 그 실전 경험을 정리한 기록입니다.**

<!-- more -->

---

## 이런 분들께 추천합니다

| 독자 유형 | 추천도 |
|----|----------|
| Claude Code를 사용 중이거나 도입을 고민 중인 분 | ⭐⭐⭐⭐⭐ 강력 추천 |
| 써봤지만 "그냥 그렇다"고 느끼셨던 분 | ⭐⭐⭐⭐ 다시 읽어보길 권장 |
| AI 보조 프로그래밍에 관심이 있는 분 | ⭐⭐⭐⭐ 읽어볼 만함 |
| 완전히 처음이라 아직 시작하지 않은 분 | ⭐⭐⭐⭐⭐ 첫 편부터 추천 |

---

## 글 목차

이 시리즈는 완결되었으며, 전체 글 목차는 다음과 같습니다.

### 핵심 편

| # | 글 제목 | 요약 |
|---|------|------|
| 1 | [Claude Code 제대로 활용하기: 나의 베스트 프랙티스 총정리](/ko/2026/03/12/ai-tools/claude-code-best-practice/) | 공식 모범 사례와 실제 시행착오 경험을 결합해 정리한 Claude Code 활용법입니다. 멘탈 모델, 6대 도구의 본질과 의사결정 트리, 전체 프로젝트 구조 및 SOP를 다룹니다. |

### 실전 시리즈

| # | 글 제목 | 요약 |
|---|------|------|
| 29 | [Claude Code CLI 실전 치트시트](/ko/2026/04/03/ai-tools/claude-code-cli-cheatsheet/) | 8가지 주요 시나리오별로 정리한 CLI 명령어 치트시트입니다. 일상 개발, 스크립트 자동화, CI/CD에 바로 복사해 사용할 수 있습니다. |
| 30 | [Claude Code Hooks 실전: 작업 완료 자동 알림](/ko/2026/03/25/ai-tools/claude-code-hooks-practice/) | Hooks를 활용해 작업 완료 후 데스크톱 알림과 Feishu(Lark) 알림을 전송하는 방법을 소개합니다. |
| 31 | [Claude Code Subagent 실전: 블로그 글 20편 병렬 재작성](/ko/2026/03/25/ai-tools/claude-code-subagent-practice/) | Subagent를 활용해 블로그 글 20편을 병렬로 재작성한 실전 경험입니다. |
| 32 | [Claude Code의 초능력 엔진: Agent Harness 깊이 이해하기](/ko/2026/03/31/ai-tools/claude-code-harness-engineering/) | Agent Harness 아키텍처를 깊이 있게 분석합니다. |

### 공식 문서 정독 시리즈

| # | 글 제목 | 요약 |
|---|------|------|
| 2 | [Claude Code 개요](/ko/2026/03/29/ai-tools/official-docs/claude-overview/) | Claude Code의 포지셔닝, 핵심 기능, 멀티 플랫폼 활용 방식을 살펴봅니다. |
| 3 | [빠른 시작](/ko/2026/03/28/ai-tools/official-docs/claude-quickstart/) | 설치 및 초기 설정부터 첫 번째 작업 완료까지 단계별로 진행합니다. |
| 4 | [Claude Code 설정하기](/ko/2026/03/27/ai-tools/official-docs/claude-setup/) | 설정 파일, 모델 선택, MCP 서버 등 핵심 설정 항목을 다룹니다. |
| 5 | [Claude Code 동작 원리](/ko/2026/03/25/ai-tools/official-docs/how-claude-code-works/) | Claude Code의 내부 동작 방식을 이해합니다. |
| 6 | [Claude Code 모범 사례](/ko/2026/03/24/ai-tools/official-docs/best-practices/) | 공식 문서에서 권장하는 모범 사례와 활용 팁을 정리합니다. |
| 7 | [주요 워크플로우](/ko/2026/03/25/ai-tools/official-docs/common-workflows/) | 대표적인 활용 시나리오와 워크플로우 예시를 소개합니다. |
| 8 | [Claude가 프로젝트를 기억하는 방식](/ko/2026/03/22/ai-tools/official-docs/memory/) | 프로젝트 메모리, CLAUDE.md 및 컨텍스트 관리 방법을 알아봅니다. |
| 9 | [Skills로 Claude 확장하기](/ko/2026/03/21/ai-tools/official-docs/skills/) | Skills를 직접 작성하고 활용해 Claude의 역량을 확장하는 방법입니다. |
| 10 | [Hooks 레퍼런스](/ko/2026/03/27/ai-tools/official-docs/hooks/) | Hooks 설정 방법과 보안 가로채기(인터셉트) 구성을 다룹니다. |
| 11 | [커스텀 Subagents 만들기](/ko/2026/03/19/ai-tools/official-docs/sub-agents/) | 커스텀 서브에이전트를 생성하고 활용하는 방법을 설명합니다. |
| 12 | [MCP로 Claude Code를 외부 도구와 연결하기](/ko/2026/03/18/ai-tools/official-docs/mcp/) | MCP 서버 설정과 외부 서비스 연동 방법을 다룹니다. |
| 13 | [Claude Code 설정 레퍼런스](/ko/2026/03/17/ai-tools/official-docs/settings/) | 전체 설정 옵션에 대한 상세 레퍼런스입니다. |
| 14 | [Desktop 빠른 시작](/ko/2026/03/15/ai-tools/official-docs/desktop-quickstart/) | Desktop 앱 설치와 빠른 시작 가이드입니다. |
| 15 | [VS Code에서 Claude Code 사용하기](/ko/2026/03/14/ai-tools/official-docs/vs-code/) | VS Code 확장 연동 및 사용 튜토리얼입니다. |
| 16 | [Chrome에서 Claude Code 사용하기(베타)](/ko/2026/03/25/ai-tools/official-docs/browser-control/) | Chrome 확장 프로그램 사용 가이드입니다. |
| 17 | [JetBrains IDEs](/ko/2026/03/12/ai-tools/official-docs/jetbrains/) | JetBrains IDE 제품군 통합 가이드입니다. |
| 18 | [Claude Code 웹 버전](/ko/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/) | 브라우저 기반 Claude Code 사용 가이드입니다. |
| 19 | [원격 제어로 어느 기기에서나 로컬 세션 이어가기](/ko/2026/03/10/ai-tools/official-docs/remote-control/) | 원격 제어(Remote Control) 기능 설정 방법입니다. |
| 20 | [Claude Code GitHub Actions](/ko/2026/03/09/ai-tools/official-docs/github-actions/) | GitHub Actions 연동 가이드입니다. |
| 21 | [Claude Code GitLab CI/CD](/ko/2026/03/08/ai-tools/official-docs/gitlab-ci-cd/) | GitLab CI/CD 연동 가이드입니다. |
| 22 | [Slack에서 Claude Code 사용하기](/ko/2026/03/07/ai-tools/official-docs/slack/) | Slack 연동 및 활용 방법입니다. |
| 23 | [엔터프라이즈 배포 개요](/ko/2026/03/06/ai-tools/official-docs/third-party-integrations/) | 기업 환경용 엔터프라이즈 배포 아키텍처와 방안을 소개합니다. |
| 24 | [문제 해결](/ko/2026/03/05/ai-tools/official-docs/troubleshooting/) | 자주 발생하는 문제와 해결 방법을 정리합니다. |
| 25 | [CLI 레퍼런스](/ko/2026/03/04/ai-tools/official-docs/cli-reference/) | 커맨드라인 인터페이스 전체 레퍼런스입니다. |
| 26 | [Claude Code 확장하기](/ko/2026/03/03/ai-tools/official-docs/features-overview/) | 기능 확장 방식 전반에 대한 개요입니다. |
| 27 | [법률 및 규정 준수](/ko/2026/03/02/ai-tools/official-docs/legal-and-compliance/) | 법적 고지 사항과 컴플라이언스 안내입니다. |
| 28 | [Scheduled Tasks - 예약 일정에 따라 프롬프트 실행하기](/ko/2026/03/27/ai-tools/official-docs/scheduled-tasks/) | `/loop` 반복 실행, 일회성 알림 및 cron 스케줄링을 다룹니다. |

---

## 심화 읽기

이 시리즈를 이미 모두 읽으셨다면 다음 시리즈로 이어서 읽어보시길 추천합니다.

👉 [Claude Code 실전 심화](/ko/2026/04/07/ai-tools/claude-code-advanced-series-index/) — 실제 프로젝트 실전, 시행착오와 함정 피하기, 일상 활용 노하우를 담았습니다. Claude Code에 이미 익숙해졌고 생산성을 한 단계 더 끌어올리고 싶은 개발자분들께 추천합니다.

👉 [Google Antigravity (AGY) vs Claude Code 실전 선택 및 병행 가이드](/ko/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/) — Google Antigravity(AGY)도 함께 검토 중이라면 8가지 엔지니어링 관점 비교와 단일 저장소 무충돌 공존 아키텍처를 확인해 보세요.

---

*최종 업데이트: 2026-04-07*
