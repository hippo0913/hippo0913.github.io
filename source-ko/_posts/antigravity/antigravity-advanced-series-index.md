---
title: "Google Antigravity (AGY) 엔지니어링 실전 · 목차"
date: 2026-11-28 17:20:00
updated: 2026-12-09 13:30:00
tags:
  - Antigravity
  - Gemini
  - 엔지니어링 실전
categories:
  - Antigravity 실전
series: antigravity-advanced
series_index: 0
sticky: 40
description: "Google Antigravity (AGY) 로컬 및 프로젝트 단위 엔지니어링 실전 연재 목차: agyr 런처와 세션 격리, 6색 상태 제목과 비포커스 알림, MCP 지연 로딩과 Chrome 탭 소유권 격리, 물리 데스크톱 뮤텍스, 프로젝트 단위 초고속 품질 게이트, 3-플러그인 아키텍처와 멀티 머신 온디맨드 제어까지 다룹니다."
cover: /img/antigravity/adv-series-cover.webp
---

다른 시리즈인 [Google Antigravity (AGY) 실전 가이드](/ko/2026/11/28/antigravity/antigravity-series-index/)는 공식 기능과 기본 사용법을 다룹니다. 하지만 `agy` CLI를 실제 멀티 저장소, SSH 원격 개발, 멀티 터미널 분할 창 환경에서 몇 주간 매일 굴려 보면 기본 설정의 자잘한 불편함이 금방 드러납니다.

- SSH로 개발 서버에 접속할 때마다 OOB 로그인을 다시 거쳐야 합니다.
- 여러 저장소를 오가다 자칫하면 옆 디렉터리의 이전 세션을 복구해 버립니다.
- Chrome DevTools와 Jira MCP를 설정해 두면 세션을 열 때마다 백그라운드에서 브라우저가 뜨고 Docker 컨테이너가 올라옵니다.
- Terminator 분할 창 서너 개에 작업을 띄워 두고 브라우저로 문서를 찾아보면, 어느 창이 `ask_question`에서 결정을 기다리며 멈춰 있는지 전혀 알 수 없습니다.
- 같은 저장소에서 팀원들이 Cursor, Codex, Claude Code, AGY를 제각각 쓰는데, 설정은 격리하면서도 동일한 핵심 가드레일 스크립트를 재사용해야 합니다.

이 `antigravity-advanced` 시리즈는 매뉴얼 설명서가 아니라, 제가 로컬 환경과 실제 프로젝트에서 이러한 문제를 해결하기 위해 작성한 스크립트, 설정, 트레이드오프, 그리고 시행착오 포스트모텀을 정리한 기록입니다.

<!-- more -->

---

## 함께 제공되는 오픈소스 툴킷

각 글에서 스크립트를 일일이 복사하지 않고 바로 적용하고 싶다면, 이 시리즈 #1·#2·#5의 핵심 도구(`agyr` 런처, 디렉터리 범위 세션 선택기, Chrome MCP 지연 로딩·양방향 가드 프록시, 물리 데스크톱 입력 뮤텍스, 6색 터미널 상태 표시등)를 외부 의존성 없이 패키징한 **[`hippo0913/agy-multi-session-kit`](https://github.com/hippo0913/agy-multi-session-kit)**(MIT 라이선스, 순수 Python 3 표준 라이브러리 + Zsh/Bash, 자동 테스트 포함)을 사용할 수 있습니다.

```bash
git clone https://github.com/hippo0913/agy-multi-session-kit.git
cd agy-multi-session-kit
./install.sh --dry-run   # 심볼릭 링크 경로를 먼저 미리보기 (기존 설정은 덮어쓰지 않음)
./install.sh
```

---

## 연재 로드맵

문제 영역에 따라 6편의 실전 주제로 나누었으며, 각 편마다 민감 정보를 제거한 실행 가능 스크립트와 시행착오 포스트모텀을 함께 수록했습니다.

{% mermaid %}
flowchart LR
    P1["#1 런처와 5색 알림<br/>agyr / agy-pick"] --> P2["#2 MCP 지연 로딩과 탭 그룹<br/>stdio proxy / MV3"]
    P2 --> P3["#3 격리·이중 프로토콜·읽기 전용<br/>AST Hook / K3s MCP"]
    P3 --> P4["#4 백업·크로스 플랫폼·초기화<br/>sync.py / init.sh"]
    P4 --> P5["#5 멀티 세션 Chrome 격리<br/>targetId / 뮤텍스 / 🟠"]
    P5 --> P6["#6 초고속 게이트와 3-플러그인<br/>Stop Hook / strip_keys"]
{% endmermaid %}

---

## 글 목차

| # | 글 제목 | 해결하는 구체적 문제 | 상태 |
| :-: | :--- | :--- | :-: |
| 01 | [`agy` 실행 경험 개선: `agyr` 런처, 디렉터리별 세션 격리 및 터미널 5색 알림](/ko/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/) | SSH에서 로컬 Keyring 재사용, 저장소 간 세션 혼선 방지, 하드코딩 없는 자동 Project 파생, `systemd` 기반 원격 제어 데몬, 5색 창 제목 표시줄과 비포커스 데스크톱 알림, `agy-powerline` 2줄 상태 표시줄 | ✅ 발행됨 |
| 02 | [MCP 지연 로딩 프록시와 Chrome 세션 탭 그룹: 브라우저·컨테이너 온디맨드 실행 및 탭 자동 그룹화 실전](/ko/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) | 세션을 열 때마다 Chrome이 뜨고 Jira 컨테이너가 올라오는 리소스 낭비 해결; `GetConversation` RPC 호출과 자체 제작 MV3 확장으로 AGY 세션 제목별 탭 자동 그룹화 | ✅ 발행됨 |
| 03 | [프로젝트 단위 `.agent/` 격리, 듀얼 프로토콜 Hooks 및 읽기 전용 DB/Redis 플러그인 실전](/ko/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) | 멀티 도구 디렉터리 분리, 정적 AST/heredoc 우회 차단, `--protocol agy`로 저장소 통합 스크립트 재사용, K3s 로컬 읽기 전용 PG/Redis 플러그인 자격 증명 마스킹 | ✅ 발행됨 |
| 04 | [로컬 AGY 환경 백업, 크로스 플랫폼 전환 및 새 머신 원클릭 초기화 실전](/ko/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/) | 1.4 GB 디렉터리에서 1.1 MB 화이트리스트 백업 선별, `__HOME__`/`__NODE__` 및 `strip_keys` 멀티 머신 병합, 기밀 유출 방지 게이트, macOS/Windows 크로스 플랫폼 스크립트 전환, Chrome 확장 고정 ID와 `init.sh` 원클릭 초기화 | ✅ 발행됨 |
| 05 | [멀티 세션 Chrome 병렬 제어 충돌 방지: 탭 소유권 격리, 데스크톱 입력 뮤텍스 및 6번째 상태등 실전](/ko/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) | 로컬 `pageId` 함정을 피하고 CDP `targetId` + 파일 락 기반 양방향 프록시로 탭 소유권 강제 차단 및 포커스 탈취 방지; 어휘 수준 분석 기반 물리 키보드·마우스 임대 뮤텍스; 15초 깜빡임 방지 유지 창을 갖춘 `🟠` 6번째 상태등 추가 | ✅ 발행됨 |
| 06 | [단일 머신 설정에서 멀티 머신 엔지니어링으로: 프로젝트 단위 초고속 품질 게이트, 3-플러그인 분리 및 온디맨드 제어 실전](/ko/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) | `<1s` 증분 `Stop` 게이트 + `transcriptPath`로 무한 루프 및 읽기 전용 오탐 근절; 프로브로 MCP 네임스페이스 파악 후 3개 네이티브 플러그인 분리; `strip_keys`로 클라우드 호스트 영구 `disable` 구현; `agy-usage`와 읽기 전용 Sidecar 실측 평가 및 절제된 취사선택 | ✅ 발행됨 |

---

## 사전 읽기

`agy` CLI를 처음 접하신다면 기초 시리즈의 앞선 두 편을 먼저 읽어 보시는 것을 권장합니다.
- [Google Antigravity (AGY) 입문: 4가지 진입점, 디렉터리 구조 및 핵심 메커니즘](/ko/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)
- [`agy` CLI 일상 워크플로우와 핵심 명령어](/ko/2026/11/28/antigravity/02-agy-cli-daily-workflow/)

👉 실전 1편 바로가기: [`agy` 실행 경험 개선: `agyr` 런처, 디렉터리별 세션 격리 및 터미널 5색 알림](/ko/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)

---

*업데이트 기록: 2026-12-09 오픈소스 동반 저장소 `hippo0913/agy-multi-session-kit` 설치 안내 추가; 2026-12-01 엔지니어링 실전 #6 추가(프로젝트 단위 초고속 품질 게이트, 3-플러그인 아키텍처 분리, 멀티 머신 온디맨드 제어 및 백그라운드 컴포넌트 평가); 2026-11-30 엔지니어링 실전 #5 추가(멀티 세션 Chrome 병렬 제어 탭 소유권 격리, 물리 데스크톱 입력 뮤텍스 및 6번째 상태등); 2026-11-28 목차 및 1~4편 연재 완료(#1 런처와 알림, #2 MCP 지연 로딩과 탭 그룹, #3 프로젝트 가드레일과 읽기 전용 플러그인, #4 로컬 백업과 크로스 플랫폼 초기화).*
