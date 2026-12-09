---
title: "Antigravity 2.0: 데스크톱·원격 제어"
date: 2026-11-28 19:30:00
updated: 2026-11-28 19:30:00
tags:
  - Antigravity
  - Gemini
  - MCP 및 도구 통합
categories:
  - Antigravity 실전
series: antigravity
series_index: 12
description: "Google Antigravity 2.0 데스크톱·agy remote-control: 프로젝트 권한, VPN 없는 암호화 원격 제어, Linux systemd 오류 해결."
cover: /img/antigravity/12-desktop-remote-cover.webp
---

**Antigravity 2.0 데스크톱 앱**은 `agy` CLI와 `~/.gemini/config/` 설정을 공유하는 멀티 프로젝트 GUI 워크벤치이며, **Remote Control**은 Google의 암호화된 아웃바운드 터널을 통해 VPN이나 포트 포워딩 설정 없이도 스마트폰이나 외부 브라우저에서 로컬에서 실행 중인 에이전트 세션을 직접 이어받아 승인·제어할 수 있는 기능입니다.

이미 터미널에서 `agy` CLI 사용에 익숙해졌더라도, 본격적으로 멀티 저장소 일상 개발에 에이전트를 투입해 보면 순수 터미널만으로는 감당하기 어려운 두 가지 상황에 금세 부딪히게 됩니다.

- **서너 개 저장소의 장기 작업을 동시에 지켜봐야 할 때**: 프로젝트 A에서는 단위 테스트 수정을 돌리고, 프로젝트 B에서는 리팩터링 조사를 진행하면서, 프로젝트 C의 정기 점검 리포트까지 기다려야 합니다. 수많은 tmux 창을 띄워 놓고 오가며 diff를 확인하고 승인 버튼을 누르는 일은 생각보다 훨씬 피로합니다.
- **잠시 자리를 비웠는데 로컬에서 작업이 계속 돌고 있을 때**: 아래층에 커피를 사러 내려가거나, 출퇴근 지하철을 탔거나, 퇴근 후 집에 돌아와서야 낮에 회사 PC에서 돌려 둔 마이그레이션 스크립트가 승인 대기 단계에서 멈춰 있다는 사실이 떠오를 때가 있습니다. 고작 "실행 허용" 한 번 누르기 위해 VPN에 접속하고 원격 데스크톱까지 띄울 수는 없는 노릇입니다.

이 글에서는 공식 Antigravity 2.0 매뉴얼과 로컬 Linux 환경의 `agy v1.5.19` 실측 기록을 바탕으로 데스크톱 앱의 인터페이스 구조, 5가지 프로젝트 단위 권한 오버라이드, `agy remote-control start/status/stop` 사용법과 `systemd` D-Bus 오류 트러블슈팅까지 한 번에 정리합니다(설치, `/fork`, 브라우저 확장 등 기타 주요 오류는 [Antigravity 설치 및 트러블슈팅 FAQ](/ko/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)를 참고하시기 바랍니다).

<!-- more -->

![Antigravity 2.0 데스크톱 앱 모듈 레이아웃, 프로젝트 단위 오버라이드 및 Remote Control 원격 연결 흐름](/img/antigravity/12-desktop-remote-map.webp)

---

## 1. `agy` CLI가 있는데 왜 Antigravity 2.0 데스크톱 앱이 필요한가

Antigravity 2.0은 IDE와 독립적으로 동작하는 데스크톱 Electron 애플리케이션입니다. 단순히 "CLI에 껍데기만 씌운 앱"이 아니라, **멀티 프로젝트 세션 오케스트레이션, 시각적 권한 승인, 예약 작업 스케줄링, 커스텀 확장 관리, MCP Apps 사이드 뷰, 멀티모달 입력**을 하나의 워크벤치로 통합한 도구입니다.

그렇다고 `agy` CLI와 양자택일 관계인 것은 아닙니다. 두 도구는 동일한 설정 기반 위에서 동작하는 두 가지 프론트엔드 형태입니다.

- **모든 커스터마이징 설정 공유**: 두 도구 모두 `~/.gemini/config/` 아래의 `AGENTS.md`, Rules, Skills, Plugins, MCP Server, Sidecars를 공통으로 읽습니다. CLI에서 구성해 둔 규칙과 도구는 데스크톱 앱을 열자마자 그대로 적용됩니다.
- **산출물 및 세션 이력 디렉터리 분리**: 런타임 데이터가 저장되는 경로 접두사가 다릅니다. `agy` CLI는 `~/.gemini/antigravity-cli/`를 사용하고, 데스크톱 앱은 `~/.gemini/antigravity/`를 사용하여 서로 상태를 덮어쓰지 않습니다.

실제로 사용해 보면 아래와 같은 기준으로 작업을 나누어 쓰는 것이 가장 쾌적합니다.

| 사용 시나리오 | `agy` CLI 권장 | Antigravity 2.0 데스크톱 앱 권장 | 핵심 이유 |
| :--- | :--- | :--- | :--- |
| 단일 저장소 고빈도 코딩, 빠른 질의응답 및 수정 | 추천 | 사용 가능 | 터미널 전환 없이 `git` / `pytest` / 파이프라인 스크립트와 매끄럽게 연계 |
| 헤드리스 Linux 서버 / SSH 원격 개발 | 필수 | 사용 불가 | 서버에 GUI가 없으므로 CLI와 상주 데몬으로 운영 |
| 멀티 프로젝트 병렬 세션 및 집중 승인 관리 | 다소 번거로움 | 추천 | 좌측 Projects 목록에서 원클릭 전환, 시스템 알림으로 승인 누락 방지 |
| 스크린샷 첨부, UI / MCP Apps 뷰 검수 | 불편함 | 추천 | 이미지·파일 드래그 앤 드롭 및 붙여넣기 지원, 우측 보조 패널 실시간 렌더링 |
| Cron 예약 작업 및 권한 정책 관리 | JSON 직접 편집 | 추천 | Scheduled Tasks, Skills 패널, 프로젝트 단위 오버라이드 전부 시각화 |

저 역시 현재 작업 습관이 꽤 명확하게 자리 잡았습니다. 현재 저장소에서 코드를 작성하거나 작은 수정을 처리하고 셸 파이프라인을 엮을 때는 무조건 터미널에서 `agy`를 씁니다. 반대로 여러 저장소를 병렬로 밀어붙이거나, 오류 스크린샷과 디자인 시안을 여러 장 던져야 하거나, 장기 실행 정기 점검과 Remote Control을 설정할 때는 바로 데스크톱 앱을 엽니다.

---

## 2. Antigravity 2.0 인터페이스 해부: 좌측 사이드바 + 대화 캔버스 + 보조 패널

데스크톱 앱 인터페이스는 전반적으로 매우 절제되어 있습니다. 기존 IDE처럼 수십 개의 툴바 버튼을 빽빽하게 채워 넣지 않고, 좌측 내비게이션 사이드바, 중앙 대화 캔버스, 우측 보조 패널의 세 영역으로 깔끔하게 구성했습니다.

### 1. 좌측 사이드바(Left-hand Sidebar) 5대 모듈

좌측 사이드바는 전역 진입점과 자산 관리를 담당하며 고정된 5개 모듈로 나뉩니다.

| 모듈 이름 | 핵심 역할 | 대응하는 하위 기능 |
| :--- | :--- | :--- |
| New Conversation | 원클릭으로 새 에이전트 대화 시작 | 현재 선택된 워크스페이스 및 기본 모델 바인딩 |
| Projects | 여러 로컬 저장소와 워크스페이스 관리 및 전환 | 프로젝트마다 독립적인 프로젝트 단위 권한 오버라이드 보유 |
| Scheduled Tasks | 주기적 작업과 일회성 타이머 생성, 모니터링 및 수동 트리거 | Cron 예약 작업, 지연 트리거, Sidecar 자동화와 연동 |
| Skills & Customizations | Skills, Rules, Plugins, MCP Server를 시각적으로 조회 및 활성/비활성화 | 내장 `customization://<dir>` 설정 뷰에 대응 |
| Settings | 전역 환경설정, 모델, 샌드박스, 승인 정책 및 원격 제어 설정 | 전역 기본 정책과 프로젝트별 세부 오버라이드 지원 |

순수 CLI와 비교했을 때 `Skills & Customizations` 패널은 "특정 규칙이나 플러그인이 실제로 로드되었는지" 디버깅할 때 훨씬 직관적입니다. 매번 디렉터리를 뒤져 가며 JSON과 Markdown 파일을 확인할 필요가 없습니다.

### 2. 대화 캔버스(Chat Canvas) 3대 핵심 단축 인터랙션

중앙 메인 캔버스는 대화, 계획 확인, 실행 과정 표시를 담당하며, 일상적으로 가장 많이 쓰이는 세 가지 빠른 입력 메커니즘을 제공합니다.

- `/` **슬래시 명령어 메뉴**: `/`를 입력하면 내장 워크플로우와 커스텀 명령어 목록이 열립니다. 각 명령어 옆에 짧은 설명이 함께 표시되므로 `/plan`, `/grill-me`, `/boost`, `/schedule` 같은 명령어의 철자를 일일이 외우지 않아도 선택만으로 해당 워크플로우나 전용 서브에이전트를 즉시 실행할 수 있습니다.
- `@` **컨텍스트 참조**: `@`를 입력해 참조 메뉴를 띄우면 다섯 종류의 컨텍스트를 정확하게 첨부할 수 있습니다. 로컬 파일 및 디렉터리, 이전 대화 기록, 현재 터미널 세션 출력, 특정 Rule 파일(특히 `trigger: manual` 수동 규칙), 그리고 특정 MCP Server나 도구입니다.
- **미디어 드래그 앤 드롭 및 붙여넣기**(Media Uploads): 오류 스크린샷, 디자인 시안, 로그 텍스트, PDF를 입력창에 그대로 끌어다 놓거나 캡처 직후 `Ctrl+V`로 붙여넣으면 업로드된 미디어가 현재 턴의 멀티모달 컨텍스트로 자동 첨부됩니다.

### 3. 보조 패널(Side Pane / Aux Pane)

우측 보조 패널은 데스크톱 앱과 순수 터미널의 체감 격차를 크게 벌려 주는 또 하나의 핵심 영역입니다. 8편에서 MCP Apps를 다룰 때 언급했던 `aux_pane`이 바로 이곳입니다. MCP 도구가 렌더링하는 인터랙티브 폼, 아키텍처 프리뷰, 차트, Artifact 산출물 문서, 코드 파일 미리보기가 모두 우측에 도킹되어 펼쳐집니다.

덕분에 작업 흐름이 "왼쪽에서 지시를 내리고 단계별 진행 상황을 추적하며, 오른쪽에서 렌더링 결과나 코드 diff를 나란히 대조하며 검수하는 방식"으로 바뀝니다. 터미널 출력과 외부 브라우저 탭을 번갈아 오갈 필요가 사라집니다.

---

## 3. 전역 설정 vs 프로젝트 단위 오버라이드(Project-Level Override)

데스크톱 앱의 `Settings` 패널은 권한과 실행 파라미터를 두 계층으로 분리합니다. **전역 설정이 기본 안전망 역할을 맡고, 프로젝트 단위 설정이 저장소별로 정밀하게 덮어씁니다.** 특정 프로젝트에 자체 오버라이드 항목이 설정되어 있으면, 해당 프로젝트에서 시작하는 모든 세션은 예외 없이 프로젝트 규칙을 우선 따릅니다.

### 1. 전역 11개 제어 항목 한눈에 보기

공식 Antigravity 2.0 명세에 따르면 전역 설정에는 총 11개의 핵심 스위치가 포함됩니다.

| 그룹 | 설정 항목 | 주요 옵션 및 설명 |
| :--- | :--- | :--- |
| 모델 및 실행 | Model Selection | 기본 Gemini 모델 선택(예: Gemini Flash, Gemini Pro, Gemini Next) |
| 모델 및 실행 | Tool Execution Policy | 터미널 명령 승인 정책 4단계: `always-proceed`, `request-review`, `strict`, `proceed-in-sandbox` |
| 격리 및 경계 | Terminal Sandbox | 제한된 샌드박스 내부에서 에이전트의 터미널 명령을 실행할지 여부 |
| 격리 및 경계 | Non-Workspace File Access | 현재 워크스페이스 루트 디렉터리 외부 파일의 읽기/쓰기 허용 여부(`allow` / `ask` / `deny`) |
| 격리 및 경계 | Internet Access Policy | 에이전트의 외부 네트워크 요청 허용 여부(`allow` / `ask` / `deny`) |
| 세분화 규칙 | Permission Grants | 특정 파일 경로, 명령어, URL에 대한 전역 허용 또는 거부 규칙 |
| 세분화 규칙 | Command Allowlist / Denylist | 항상 허용하거나 항상 차단할 터미널 명령어 화이트리스트/블랙리스트 |
| 세분화 규칙 | Browser Allowlist | 브라우저 자동화 도구가 접근할 수 있는 도메인 범위 제한 |
| UX 및 백그라운드 | Notifications | 작업 완료 또는 승인 대기 시 시스템 푸시 알림 발송 |
| UX 및 백그라운드 | Appearance | 라이트/다크 테마 및 대화 캔버스 너비 설정 |
| UX 및 백그라운드 | App Settings | 컴퓨터 절전 방지(Keep computer awake), 백그라운드 실행(Run in background), 자동 업데이트 확인 |

{% note info %}
**Tool Execution Policy 4단계 선택 가이드**: 일상적인 로컬 개발에서 가장 균형 잡힌 선택지는 `proceed-in-sandbox`입니다. 샌드박스 내부의 일반 파일 읽기/쓰기, 빌드, 단위 테스트 실행은 자동으로 통과시켜 작업 흐름을 끊지 않으면서도, 외부 네트워크 접속이나 워크스페이스 외부 경로 접근, 고위험 명령 등 샌드박스 경계를 넘어야 하는 순간에만 확인 팝업을 띄워 줍니다.
{% endnote %}

### 2. 프로젝트 단위로 오버라이드할 수 있는 5가지 설정

"개인 연습용 저장소의 권한을 풀어 주려다 회사 프로덕션 저장소까지 덩달아 열려 버리는 사고"를 막기 위해, Antigravity 2.0은 각 Project마다 핵심 보안 설정 5가지를 개별적으로 덮어쓸 수 있게 지원합니다(전역 설정보다 우선 적용됩니다).

1. **File Access Policy**: 전역 비워크스페이스 파일 접근 정책을 오버라이드합니다.
2. **Internet Access Policy**: 전역 네트워크 접속 정책을 오버라이드합니다.
3. **Sandbox Mode**: 프로젝트별로 터미널 샌드박스를 개별 활성/비활성화합니다.
4. **Auto-Execution Policy**: 전역 Tool Execution Policy 승인 단계를 오버라이드합니다.
5. **Permission Grants**: 현재 프로젝트 워크스페이스 내부에서만 유효한 전용 허용/거부 목록을 지정합니다.

실무에 바로 적용할 수 있는 계층형 정책 예시를 살펴보겠습니다. 전역 기본값을 `request-review` + 샌드박스 활성화로 잡아 두고, 성격이 다른 두 저장소를 아래와 같이 각각 오버라이드할 수 있습니다.

| 프로젝트 유형 | Sandbox 및 실행 정책 | 파일 및 네트워크 정책 | 추가 Permission Grants |
| :--- | :--- | :--- | :--- |
| 개인 실험 / 블로그 저장소 | 샌드박스 활성화, `proceed-in-sandbox` | 외부 파일 `ask` / 네트워크 `allow` | `npm run build`, `pytest` 등 자주 쓰는 명령어 허용 |
| 회사 핵심 프로덕션 저장소 | 샌드박스 강제 활성화, `strict` | 외부 파일 `deny` / 네트워크 `deny` | `.env*`, `~/.ssh`, 프로덕션 배포 스크립트 읽기 명시적 거부 |

이처럼 프로젝트 수준에서 경계를 단단히 못 박아 두어야 뒤이어 다룰 Remote Control 원격 승인도 마음 놓고 쓸 수 있습니다. 스마트폰 작은 화면에서 승인 버튼을 누르더라도 에이전트가 워크스페이스 바깥의 민감 파일에 손대거나 미승인 외부 요청을 보낼 수 없다는 확신이 서기 때문입니다.

---

## 4. Remote Control 원격 제어: 자리를 비워도 로컬 에이전트를 그대로 이어받기

원격으로 코딩 에이전트를 돌린다고 하면 많은 개발자가 자연스럽게 클라우드 샌드박스(저장소를 원격 컨테이너로 푸시하고 의존성을 다시 설치하며 환경 변수를 재구성해 실행하는 방식)를 떠올립니다. 하지만 **Remote Control의 동작 원리는 클라우드 샌드박스와 완전히 다릅니다.**

코드를 클라우드로 옮겨 환경을 새로 구축하는 대신, **Google 계정 인증 기반의 암호화 릴레이 터널**을 통해 스마트폰이나 외부 PC 브라우저에서 `antigravity.google.com`에 접속하여 **지금 내 자리 PC나 개발 서버에서 실행 중인 실제 로컬 Antigravity 세션**을 그대로 조회·지시·승인합니다.

전체 연결 흐름은 다음과 같습니다.

{% mermaid %}
flowchart LR
    M["모바일 / 브라우저<br/>antigravity.google.com"] <-->|"OAuth + 암호화 터널"| R["Google 암호화 릴레이<br/>VPN·포트 포워딩 불필요"]
    R <-->|"아웃바운드 지속 연결"| H["호스트 런타임<br/>2.0 App / cli-daemon"]
    H --> F["로컬 코드 및 Git 브랜치"]
    H --> E["로컬 .env 및 의존성 캐시"]
    H --> I["사내 서비스 / 데이터베이스"]
    H --> P["127.0.0.1 로컬 포트"]
{% endmermaid %}

실행 주체가 끝까지 내 호스트 머신에 머무르기 때문에, 클라우드 컨테이너로는 대체하기 어려운 세 가지 장점이 생깁니다.

- **환경 동기화 비용 제로**: 방금 반쯤 수정하고 아직 `git commit`조차 하지 않은 코드, 로컬 `.env` 설정, 이미 빌드된 캐시, 사내 인트라넷 DB와 프라이빗 아티팩트 저장소 접근 권한이 모두 현장에 그대로 있습니다.
- **네트워크 터널링 설정 불필요**: 호스트 머신이 능동적으로 암호화된 아웃바운드 터널을 맺으므로 사내 VPN 권한을 따로 신청하거나 공유기 포트 포워딩, Tailscale, Frp를 구성할 필요가 없습니다.
- **로컬 디버깅과 끊김 없는 연계**: 에이전트가 내 PC에서 `127.0.0.1` 테스트 서버를 띄워 검증을 마치고 나면, 자리에 돌아와 모니터를 켰을 때도 똑같은 작업 현장과 동일한 세션 기록이 그대로 이어집니다.

Remote Control을 활성화하는 경로는 두 가지입니다. GUI 데스크톱 앱 스위치와 Linux/서버 환경에서 주로 쓰는 `agy` CLI 데몬입니다.

### 경로 A: Antigravity 2.0 데스크톱 앱에서 원클릭 활성화

평소 macOS, Windows 또는 데스크톱 환경이 설치된 Linux에서 Antigravity 2.0을 사용한다면 설정은 간단합니다.

1. 좌측 **Settings → Application**(App Settings)으로 이동해 **Remote Control** 스위치를 켭니다.
2. 같은 화면에서 반드시 **Prevent Sleep**(Keep computer awake, 절전 방지)과 **Run in background**(백그라운드 실행)를 함께 체크해 노트북 덮개를 닫거나 화면이 잠긴 뒤 기기가 절전 모드로 빠져 버리는 일을 막습니다.
3. **Notifications** 알림 스위치를 켜 두면 에이전트가 긴 작업을 마치거나 명령 승인 단계에서 멈췄을 때 즉시 푸시 알림을 받을 수 있습니다.

설정을 마친 뒤 스마트폰이나 다른 PC 브라우저에서 같은 Google 계정으로 로그인해 `antigravity.google.com`에 접속하면 인스턴스 목록에 해당 호스트 머신이 표시됩니다. 클릭해서 들어가면 메시지를 이어 보내거나 실시간 스트리밍 출력을 보고 `Approve` / `Deny`를 직접 누를 수 있습니다.

### 경로 B: 로컬 Linux `agy v1.5.19` CLI 데몬 실측 가이드

GUI가 없는 Linux 개발 머신이나 원격 클라우드 서버에서는 `agy remote-control` 명령어로 OS에 등록되는 사용자 단위 데몬을 직접 구성할 수 있습니다.

![로컬 Linux agy remote-control 데몬 명령어 및 systemd 트러블슈팅 실측](/img/antigravity/12-remote-daemon-demo.webp)

먼저 로컬 `agy v1.5.19`에서 실측 확인한 세 가지 하위 명령어와 옵션입니다.

```bash
# 하위 명령 개요 확인
agy remote-control --help
# Available subcommands:
#   start    Register and start the remote-control daemon
#   status   Show the daemon's status
#   stop     Stop the daemon and unregister it

# 데몬 등록 및 시작 (여러 머신을 한눈에 구분할 수 있도록 항상 --name 지정 권장)
agy remote-control start --name office-linux-box

# 현재 로그인 세션에서만 유효하며 로그아웃 시 종료 (임시 대여 머신이나 단기 테스트에 적합)
agy remote-control start --name temp-dev-box --session

# 데몬 상태 및 인스턴스 이름 확인
agy remote-control status

# 데몬 중지 및 등록 해제
agy remote-control stop
```

실무에서 꼭 기억해 두면 좋은 옵션 두 가지가 있습니다.

- `--name <instance-name>`: Remote Control 웹 화면에 표시될 인스턴스 이름을 지정합니다(예: `office-linux-box`, `home-mac`). 생략하면 데몬 최초 기동 시 기본 이름이 자동 생성되는데, 머신이 여러 대일수록 한눈에 구분하기 어려워집니다.
- **부팅 시 자동 실행과 임시 세션**: `--session` 없이 `start`를 실행하면 시스템 부팅과 함께 실행되는 상주 서비스로 등록됩니다. 반대로 `--session`을 붙이면 현재 로그인 세션에만 바인딩되어 로그아웃하는 즉시 데몬이 자동 종료됩니다.

#### 로컬 Linux 헤드리스/SSH 환경 실측 오류 및 트러블슈팅

비로그인 셸, 최소화된 SSH 세션, 컨테이너, 또는 샌드박스 터미널에서 곧바로 `agy remote-control status`를 실행하면 Linux 환경에서는 아래의 실제 오류를 자주 만나게 됩니다(로컬 실측 원문 출력).

```text
$ agy remote-control status
Daemon status: Failed to connect to bus: $DBUS_SESSION_BUS_ADDRESS and $XDG_RUNTIME_DIR not defined (consider using --machine=<user>@.host --user to connect to bus of other user)
Check logs with: journalctl --user -u antigravity-cli-daemon.service -n 50
Instance name: not assigned yet; the daemon generates one on its first start.
```

오류 메시지가 이미 내부 구현 방식을 그대로 보여 줍니다. Linux에서 `agy remote-control`은 내부적으로 **systemd 사용자 서비스**인 `antigravity-cli-daemon.service`를 관리하며, 현재 사용자의 D-Bus session bus와 `XDG_RUNTIME_DIR` 환경 변수에 의존합니다.

Linux 서버에서 이 데몬을 안정적으로 띄우려면 아래 세 단계로 점검하면 해결됩니다.

```bash
# 1. 현재 사용자의 systemd / D-Bus 환경 변수 보완 (최소 SSH 또는 su 전환 후 세션에서 자주 발생)
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export DBUS_SESSION_BUS_ADDRESS="unix:path=${XDG_RUNTIME_DIR}/bus"

# 2. systemd linger 활성화로 SSH 연결을 끊어도 사용자 레벨 데몬이 자동 회수되지 않도록 보장
loginctl enable-linger "$USER"

# 3. 데몬 시작 및 systemd 로그 확인
agy remote-control start --name office-linux-box
agy remote-control status
journalctl --user -u antigravity-cli-daemon.service -n 50
```

{% note warning %}
경량 Docker 컨테이너나 `systemd`가 실행되지 않는(PID 1이 systemd가 아닌) WSL1 및 구형 환경에서는 사용자 단위 systemd bus 자체가 존재하지 않습니다. 이런 환경에서는 `antigravity-cli-daemon.service`를 관리할 수 없으므로, WSL2에서 `systemd=true`를 활성화하거나 호스트 머신에서 직접 실행해야 합니다.
{% endnote %}

{% note info %}
**심화 실전 가이드**: 주로 Linux 터미널에서 여러 창을 띄워 `agy` CLI를 운영하면서 `antigravity-cli-daemon.service` 상주 관리, SSH에서의 데스크톱 Keyring 재사용, 멀티 세션 데스크톱 알림 및 창 제목 상태 표시등까지 한 번에 엮고 싶다면 [엔지니어링 실전 #1: `agyr` 런처, 프로젝트 격리 및 멀티 세션 상태 알림](/ko/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)을 참고하시기 바랍니다.
{% endnote %}

---

## 5. 장기 백그라운드 및 원격 세션 운영 후 로컬 디스크 정리

데스크톱 앱과 Remote Control이 손에 익고 나면 세션을 여는 빈도가 눈에 띄게 늘어납니다. 정기 점검이 매일 기록을 쌓고 원격에서 수시로 새 디버깅 스레드를 열다 보면, 몇 주만 지나도 로컬 디스크에 이전 실행 이력과 도구 로그가 적지 않게 누적됩니다.

`agy`에는 이를 전담 관리하는 `conversations` 하위 명령어가 내장되어 있으므로 1~2주에 한 번씩 가볍게 정리해 두는 것을 권장합니다.

```bash
# 로컬에 저장된 세션을 용량 내림차순으로 나열 (기본 상위 20개, --limit 0으로 전체 확인)
agy conversations list --sort size --limit 10

# 먼저 --dry-run으로 시뮬레이션: 30일 이전 세션을 정리하되 최근 10개는 유지한 결과 미리보기
agy conversations clean --older-than 30d --keep-recent 10 --dry-run

# 이상이 없으면 실제 정리 실행 (--min-size 50MB처럼 용량 기준 필터링도 가능)
agy conversations clean --older-than 30d --keep-recent 10 --yes
```

자동화 스크립트나 Sidecar를 직접 작성하는 경우라면 CLI 정리 외에도 실행 중인 Antigravity Language Server가 로컬 Connect HTTP+JSON으로 노출하는 `ConversationService`(`CreateConversation`, `ListConversations`, 아카이브 및 별표 표시를 지원하는 `UpdateConversation` 등)를 활용할 수 있어, 추후 자동화 오케스트레이션과 결합한 일괄 아카이브에도 편리합니다.

---

## 6. 데스크톱 앱과 원격 제어에서 가장 자주 겪는 5가지 함정

실측 경험과 흔한 장애 사례를 모아 가장 빠지기 쉬운 5가지 함정을 정리했습니다. 본격적으로 운영하기 전에 한 번씩만 체크해도 문제의 90%는 미리 피할 수 있습니다.

1. **Prevent Sleep 절전 방지를 켜지 않아 자리를 뜨자마자 연결이 끊기는 경우**
   노트북 사용자가 가장 많이 겪는 함정입니다. Remote Control은 호스트 머신이 온라인 상태에서 아웃바운드 터널을 유지해야 동작하므로, 덮개를 닫거나 화면이 꺼지며 절전 모드로 들어가거나 OS 전원 정책으로 자동 절전되면 웹 인스턴스가 곧바로 오프라인으로 바뀝니다. 데스크톱 앱의 `Settings → App Settings`에서 절전 방지와 백그라운드 실행을 반드시 켜 두고, OS 자체의 덮개 닫힘 시 절전 정책도 함께 점검해야 합니다.
2. **Linux 서버에서 SSH로 데몬을 띄운 뒤 `linger` 없이 그대로 로그아웃하는 경우**
   많은 Linux 배포판은 "해당 사용자의 모든 로그인 세션이 종료되면 그 사용자의 `systemd --user` 인스턴스를 즉시 종료"하는 것이 기본값입니다. SSH로 접속해 `agy remote-control start`만 실행하고 `loginctl enable-linger $USER`를 빼먹으면, 터미널을 닫은 지 몇 초 만에 `antigravity-cli-daemon.service`도 함께 종료되어 밖에서 스마트폰을 열었을 때 전혀 연결되지 않습니다.
3. **스마트폰이나 외부 브라우저에서 다른 Google 계정으로 로그인한 경우**
   Remote Control의 기기 검색은 전적으로 Google 계정 신원에 묶여 있습니다. 회사 PC에는 업무용 계정이 로그인되어 있는데 스마트폰 브라우저는 기본 개인 Gmail로 열려 있다면, `antigravity.google.com`에 접속해도 목록이 비어 있을 수밖에 없습니다. 연결이 안 될 때 가장 먼저 할 일은 호스트 머신과 원격 웹 페이지 우측 상단의 로그인 이메일이 완전히 일치하는지 대조하는 것입니다.
4. **여러 개발 머신에 인스턴스 이름을 지정하지 않아 웹 목록에서 기기를 구분하지 못하는 경우**
   회사 Linux 데스크톱, 집 Mac, 테스트 서버를 함께 운영할 때 `--name`을 넘기지 않으면 최초 실행 시 자동 생성되는 기본 이름만 보고 어떤 물리 머신인지 한눈에 알아보기 어렵습니다. `office-linux-dev`, `home-mac-m3`처럼 "위치-OS-용도" 규칙으로 통일해 두어야 원격에서 엉뚱한 머신에 디버깅 명령을 보내는 실수를 막을 수 있습니다.
5. **자리를 비우고 원격 승인을 쓰기 전에 프로젝트 단위 보안 정책을 조여 두지 않은 경우**
   스마트폰의 작은 화면에서 명령어 diff를 검토할 때는 PC 큰 모니터만큼 꼼꼼하게 살피기 어렵기 때문에, 자칫 허용해서는 안 될 작업을 무심코 승인해 버릴 위험이 있습니다. 올바른 순서는 자리를 비우기 전에 고위험 저장소의 **Project-Level Settings**를 먼저 단단히 잠가 두는 것입니다. 샌드박스를 강제 활성화하고, 워크스페이스 외부 파일 접근과 외부 네트워크 접근을 `deny`로 설정하며, 민감 디렉터리를 거부 목록에 올려 두어야 합니다. 하위 가드레일을 먼저 단단히 고정해 두어야 스마트폰에서도 안심하고 승인 버튼을 누를 수 있습니다.

---

## 시리즈 내비게이션

- 목차: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
- 이전 글: [Sidecars와 예약 작업: `/schedule`, `/automation`, `sidecar.json`](/ko/2026/11/28/antigravity/11-sidecars-schedule-and-automations/)
- 다음 글: [Antigravity IDE, 주요 에디터 확장 및 브라우저 자동화](/ko/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
