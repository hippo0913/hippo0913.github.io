---
title: Antigravity IDE, 주요 에디터 확장 및 브라우저 자동화
date: 2026-11-28 19:40:00
updated: 2026-11-28 19:40:00
tags:
  - Antigravity
  - Gemini
  - MCP 및 도구 통합
categories:
  - Antigravity 실전
series: antigravity
series_index: 13
description: Antigravity IDE의 Tab/Inline/Agent 3가지 모드 인터랙션, agy acp 프로토콜 기반 VS Code/JetBrains/Zed/Xcode 등 주요 에디터 연동 방식, 그리고 /browser와 Chrome DevTools MCP를 활용한 브라우저 폐쇄 루프 검증 실전을 정리합니다.
cover: /img/antigravity/13-ide-browser-cover.webp
---

실제 코드를 작성할 때는 커맨드라인과 독립 데스크톱 앱만으로는 어딘가 부족할 때가 많습니다. 일상적으로 비즈니스 로직을 수정하다 보면 대부분의 시간은 에디터 화면에 시선이 고정됩니다. 인라인 자동완성을 받아 가며 코드를 치고, 행 내 빨간색·초록색 diff를 확인하며, 컴파일러 오류 밑줄을 바로잡는 흐름이 이어집니다. 프론트엔드 화면이나 블로그 글을 고친 뒤에는 브라우저를 열어 레이아웃, 이미지, 콘솔 오류가 없는지도 직접 눈으로 확인해야 합니다.

Antigravity는 에디터와 브라우저라는 두 구간을 자유롭게 조합할 수 있는 세 가지 역량으로 분리해 제공합니다.

- **Antigravity IDE**: VS Code 기반으로 구축된 독립형 AI-first IDE로, 수동적 자동완성, 부분 지시, 협업 에이전트를 하나의 편집 캔버스에 자연스럽게 녹여 냈습니다.
- **주요 에디터 확장 + `agy acp` 프로토콜**: 수년간 손에 익은 VS Code, JetBrains, Zed를 바꾸고 싶지 않다면 ACP 프로토콜을 통해 동일한 Agent 역량을 기존 에디터에 그대로 연결할 수 있습니다.
- **브라우저 자동화 검증**: 내장 `/browser` 또는 Chrome DevTools MCP를 활용해 "코드 작성 후 빌드 → 실제 브라우저에서 DOM·콘솔·스크린샷 확인 → 문제 발견 시 자동 수정"을 완전한 폐쇄 루프로 연결합니다.

이 글에서는 공식 `ide` 매뉴얼과 로컬 환경의 `agy v1.5.19` 실측 결과를 바탕으로, 이 세 가지 역량을 어떻게 선택하고 연결하며 시행착오를 피할 수 있는지 한 번에 정리합니다.

<!-- more -->

![Antigravity IDE 3가지 모드, agy acp 에디터 생태계 및 브라우저 폐쇄 루프 아키텍처](/img/antigravity/13-ide-extensions-browser-map.webp)

---

## 1. Antigravity IDE: 데스크톱 앱과 공존하는 3가지 모드 편집 경험

Antigravity IDE는 VS Code 기반으로 제작된 독립형 AI-first 통합 개발 환경입니다. 이전 글에서 다룬 Antigravity 2.0 데스크톱 앱을 대체하는 제품이 아니라 서로 보완하며 공존하는 관계입니다.

- **동일한 프로젝트 및 전역 커스터마이징 공유**: `<project-root>/.agents/` 아래의 규칙, 커스텀 Skills, Plugins를 자동으로 탐색해 로드하며 `~/.gemini/config/`의 전역 설정도 그대로 공유합니다. CLI, 데스크톱 앱, IDE 사이에 규칙을 세 벌씩 복사해 둘 필요가 없습니다.
- **런타임 산출물 디렉터리 상호 격리**: Antigravity IDE는 전용 `antigravity-ide/` 디렉터리에 자체 산출물과 상태를 저장하므로 `agy` CLI의 `antigravity-cli/`나 데스크톱 앱의 `antigravity/`와 충돌하지 않습니다.

인터랙션 설계 면에서 Antigravity IDE는 모든 작업을 하나의 채팅창에 몰아넣지 않고, 작업 단위에 따라 성격이 완전히 다른 세 가지 AI 모드로 나누었습니다.

### 1. 모드 A (수동적 예측): Antigravity Tab

코드를 작성할 때 가장 이질감이 적고 사용 빈도가 높은 계층입니다. Antigravity Tab은 커서 주변 코드, 열려 있는 탭, 최신 터미널 출력, 그리고 선택적 클립보드 내용을 종합해 다음 편집 의도를 실시간으로 예측하고, 이를 `Tab` 키 하나로 모아 처리합니다.

- **Autocomplete 및 Supercomplete**: Autocomplete는 커서 위치에서 이어질 코드를 자연스럽게 완성합니다. Supercomplete는 여기서 한 걸음 더 나아가, 여러 줄에 걸친 큰 폭의 diff 제안을 플로팅 팝업으로 제시하며 추가뿐 아니라 삭제와 교체까지 포함합니다.
- **Tab to Jump**: 구조체 필드나 함수 시그니처를 수정하면 다음에 이동해 고쳐야 할 위치를 미리 예측합니다. `Tab`을 한 번 누르기만 하면 커서가 해당 위치로 곧장 이동합니다.
- **Tab to Import**: 아직 가져오지 않은 모듈이나 심볼을 코드에 바로 작성해도 `Tab`으로 자동완성을 수락하는 동시에 파일 상단에 `import` 구문을 자동으로 채워 줍니다.
- **직관적인 키 조작**: `Tab`으로 전체 수락, `Esc`로 취소합니다. 예측된 코드의 뒷부분이 마음에 들지 않는다면 `Cmd+Right`(macOS) 또는 `Ctrl+Right`(Linux)로 단어 단위 수락을 할 수 있어 한 줄을 통째로 지울 필요가 없습니다.

### 2. 모드 B (부분 지시): Inline Command

`Cmd+I`(macOS) 또는 `Ctrl+I`(Linux)로 인라인 명령창을 띄워, 원하는 지점만 정밀하게 수정하는 용도로 활용합니다.

- **코드 블록을 선택한 뒤 호출**: 리팩터링, 예외 처리 추가, 로직 설명, 코드 스타일 변경 등을 지시하면 AI가 수정 범위를 선택한 블록 내부로 엄격하게 제한하고 바깥 코드는 건드리지 않습니다.
- **선택 없이 바로 호출**: 현재 커서 위치에 새 코드를 즉시 생성합니다.
- **가장 손에 익는 활용처**: 기존 함수에 docstring을 보강하거나, 명확한 설명 주석을 달거나, 단일 함수의 가독성을 다듬을 때 사이드바에서 긴 대화를 열지 않고 몇 초 만에 제자리에서 끝낼 수 있습니다.

### 3. 모드 C (협업 에이전트): Sidebar Chat, Agent Mode 및 Planning Mode

작업이 여러 파일에 걸치거나 명령어를 실행해 검증해야 한다면 사이드바의 협업 모드로 전환하는 것이 적합합니다.

- **Sidebar Chat**: 질문하고, 컨텍스트를 확인하며, 모델과 설계 방향을 논의하는 메인 패널입니다.
- **Agent Mode**: 다단계 협업 에이전트로, 스스로 코드를 읽고 여러 파일을 수정하며 빌드·테스트 명령어 실행, 웹 검색, 각종 MCP 도구 호출까지 수행합니다.
- **Planning Mode**: 확신이 서지 않는 변경 작업이라면 먼저 계획 모드를 거쳐 실제 파일을 건드리기 전에 단계별 계획을 검토하고 조율함으로써, 대대적으로 수정한 뒤 전부 롤백하는 상황을 방지합니다.

### 4. 에디터 UI 3대 심층 통합 지점

위 세 가지 모드 외에도 Antigravity IDE는 에디터의 네이티브 위치 세 곳에 Agent 역량을 직접 심어 두었습니다.

| UI 통합 지점 | 표시 위치 | 실제로 덜어 주는 번거로움 |
| :--- | :--- | :--- |
| Inline Code Lenses | 클래스, 함수 정의 바로 위 | 직접 블록을 드래그하지 않고도 Refactor, Write Tests, Explain Code를 원클릭 실행 |
| Visual Diff Overlays | 에디터 코드 캔버스 행 내 | 제안된 변경 사항을 빨간색·초록색 하이라이트로 바로 표시하며 블록별로 제자리에서 Accept 또는 Reject 가능 |
| Diagnostic Auto-Fix | 컴파일 오류 물결선, lint 경고, Problems 패널 | 오류 메시지를 복사해 채팅창에 붙여 넣을 필요 없이 원클릭으로 Agent에게 수정 생성 및 적용 위임 |

일상적인 코딩에서는 세 가지 모드의 경계를 명확히 구분해 쓸 때 효율이 가장 높습니다. 단순 자동완성과 위치 이동은 Tab에 맡기고, 단일 함수의 부분 수정은 `Cmd+I` / `Ctrl+I`를 쓰며, 다중 파일 인터페이스 변경과 테스트 검증은 Agent Mode에 넘기는 방식입니다.

---

## 2. 에디터를 바꾸고 싶지 않다면? 주요 확장과 `agy acp` 프로토콜로 매끄럽게 연동하기

많은 팀이나 숙련된 개발자는 주력 에디터를 쉽게 바꾸려 하지 않습니다. Java나 Go 개발자는 JetBrains의 리팩터링과 디버거에 익숙하고, 프론트엔드 개발자는 수년간 맞춰 둔 VS Code 확장 체인을 떠나기 어렵습니다. Zed, Xcode, Android Studio를 주력으로 쓰는 경우도 마찬가지입니다.

Antigravity는 전용 IDE로 강제 이주시키지 않고, 내부 Agent 역량을 공통 **ACP (Agent Client Protocol) stdio 서버**로 분리했습니다. 에디터에 전용 확장을 설치하거나 네이티브 ACP를 지원하기만 하면, 백엔드에서 `agy acp` 프로세스를 띄워 표준 입출력 기반 JSON-RPC 프로토콜로 동일한 모델, Rules, Skills, MCP, 샌드박스 역량을 익숙한 에디터 안에 그대로 연결할 수 있습니다.

### 1. 로컬 실측 `agy acp --help` 핵심 파라미터

로컬 Linux 머신에서 `agy --version`(실측 `1.5.19`)과 `agy acp --help`를 직접 실행해 확인한 결과, 에디터를 연동할 때 가장 자주 사용하는 핵심 파라미터는 다음과 같습니다.

```bash
agy acp \
  --stdio \
  --sandbox \
  --process-per-session \
  --ide-mcp-port 41234 \
  --add-dir ../shared-proto
```

각 파라미터의 실제 역할을 하나씩 살펴보면 다음과 같습니다.

| 파라미터 | 역할 설명 | 실측 주의 사항 |
| :--- | :--- | :--- |
| `--stdio` | stdio JSON-RPC 전송 사용 (기본 모드) | 대부분의 에디터가 ACP 프로세스를 연결할 때 이 채널을 사용 |
| `--ide-mcp-port` | 호스트 IDE가 노출하는 도구 MCP 서비스 포트에 연결 | 공식 문서상 로컬 `$PATH`에 `nc`가 반드시 필요 (로컬 실측 `/usr/bin/nc`) |
| `--sandbox` | 터미널 샌드박스 제한 활성화 | 명령어 경계 이탈을 막기 위해 확장 연동 시 반드시 추가 권장 |
| `--process-per-session` | 세션마다 독립된 worker 프로세스 기동 | 여러 창을 동시에 띄워 작업할 때 컨텍스트와 런타임 상태를 격리해 간섭 방지 |
| `--login` | 터미널에서 대화형으로 Google 계정에 로그인한 뒤 종료 | 최초 연동 시 또는 토큰 만료 시 ACP 터미널 인증에 사용 |
| `--add-dir` | 추가 워크스페이스 디렉터리 지정 (반복 전달 가능) | 멀티 저장소 연동(예: 프론트엔드 저장소에 공용 proto 디렉터리 마운트)에 매우 유용 |

### 2. 주요 에디터 연동 목록

에디터마다 연결 방식에는 약간의 차이가 있지만, 바닥에서 동작하는 Antigravity 엔진과 규칙 체계는 모두 동일합니다.

| 에디터 | 최소 버전 요구 사항 | 연동 방식 | 대표 통합 기능 |
| :--- | :--- | :--- | :--- |
| VS Code | v1.90+ | Marketplace에서 공식 확장 설치 | `Cmd+L` / `Ctrl+L` 사이드바 대화, 열린 파일 인식, 인라인 diff, 테마 자동 동기화 |
| JetBrains 제품군 | 2026.2.1+ | JetBrains AI > Settings > Agents에서 연동 | IDEA, PyCharm, WebStorm, GoLand, CLion, Rider 지원 |
| Zed | 0.140.0+ | 네이티브 ACP 통합 설정 | 가볍고 낮은 지연 시간, `agy acp` stdio 프로세스 직접 연결 |
| 기타 주요 IDE | 호스트 지원 여부에 따름 | 확장 또는 범용 ACP 설정 | Xcode, Android Studio, Visual Studio, Eclipse 및 모든 범용 ACP 클라이언트 지원 |

{% note info %}
이미 `agy` CLI나 데스크톱 앱에서 `~/.gemini/config/AGENTS.md`, `.agents/rules/`, MCP Servers를 구성해 두었다면 VS Code, JetBrains, Zed에서 ACP로 연결하는 순간 모든 설정이 자동으로 재사용됩니다. 에디터마다 별도로 중복 관리할 필요가 없습니다.
{% endnote %}

---

## 3. 브라우저 자동화: `/browser`와 Chrome DevTools MCP 폐쇄 루프 검증

프론트엔드나 풀스택 개발은 물론 기술 블로그를 운영할 때도 가장 빠지기 쉬운 함정이 바로 "가짜 초록불"입니다. 로컬에서 `npm run build`가 오류 없이 통과하고 단위 테스트도 모두 성공했으며 `hexo generate`까지 매끄럽게 끝났는데, 막상 배포 후 브라우저에서 열어 보면 눈으로 확인해야만 드러나는 사고가 수두룩합니다.

- 이미지에 지연 로딩이 걸려 있거나 경로 오타가 있어 화면에 깨진 이미지 플레이스홀더가 떠 있는 경우
- Mermaid 플로우차트 노드에 따옴표 없는 괄호나 콜론이 들어가 빌드 단계에서는 오류가 전혀 없었지만, 브라우저에서는 붉은 글씨로 `Syntax error in text`가 렌더링되는 경우
- 너비가 큰 테이블이 모바일 화면이나 본문 컨테이너를 밀어내며 보기 싫은 가로 스크롤바를 만드는 경우
- HTML은 정상적으로 출력되지만 개발자 도구 콘솔에 JS Runtime Error가 조용히 찍혀 있거나 일부 정적 리소스가 404를 반환하는 경우

따라서 화면 표시와 관련된 변경이라면 실제 브라우저를 반드시 개발 폐쇄 루프 안에 넣어야 합니다. Antigravity에서는 서로를 잘 보완하는 두 가지 방식을 활용할 수 있습니다.

### 1. 방식 1: 내장 `/browser` 명령어 + Browser Allowlist

Agent에게 로컬 프리뷰 주소(예: `http://127.0.0.1:4000`)를 빠르게 열어 보게 하거나 온라인 API 문서를 조회하고 페이지 콘솔 오류를 가볍게 확인하는 용도라면, 대화창에서 내장 `/browser` 명령어를 쓰는 것이 가장 빠릅니다.

Agent가 자동 검색이나 링크 클릭 과정에서 접근하면 안 되는 도메인으로 벗어나는 일을 막기 위해, Antigravity 2.0 데스크톱 앱 설정에는 **Browser Allowlist**(도메인 화이트리스트) 스위치가 별도로 마련되어 있습니다. 접근을 허용할 도메인 범위(예: `localhost`, `127.0.0.1` 및 자주 보는 공식 문서 사이트)를 지정해 두면 로컬 검증을 방해하지 않으면서도 탐색 경계를 확실하게 잠글 수 있습니다.

### 2. 방식 2: Chrome DevTools MCP 정밀 검증

반복 실행이 가능하고, 단언(assertion)을 작성할 수 있으며, 스크린샷 증적까지 남겨야 하는 자동화 검증이 필요하다면 **Chrome DevTools MCP**(`chrome-devtools`)를 연결하는 편이 훨씬 강력합니다. 로컬에 연동해 두면 일상적인 검증에서는 주로 아래 도구들을 조합해 사용합니다.

- **페이지 생명주기**: `new_page`로 새 탭 열기, `navigate_page`로 기존 탭 재사용 이동, `close_page`로 검증 종료 후 탭 정리
- **구조 및 상태 읽기**: `take_snapshot`으로 접근성 트리를 수집해 요소 위치 파악, `evaluate_script`로 JS 스크립트를 주입해 일괄 DOM·스타일 단언 실행
- **런타임 감사**: `list_console_messages`로 프론트엔드 오류 및 경고 확인, `list_network_requests`로 4xx/5xx 실패 요청 점검
- **시각 및 성능 점검**: `take_screenshot`으로 전체 페이지나 첫 화면을 캡처해 육안 검수, `lighthouse_audit`으로 성능 및 접근성 점검까지 한 번에 실행

"코드 작성 + 모드 선택 + 빌드 + 브라우저 폐쇄 루프 검증"을 하나의 흐름으로 엮으면 대략 다음과 같은 구조가 됩니다.

{% mermaid %}
flowchart TD
    A["코딩 작업 시작"] --> B{"변경 범위 평가"}
    B -- "자동완성 / 다음 위치 이동" --> C["Antigravity Tab"]
    B -- "단일 함수 / 부분 주석" --> D["Inline Command (Cmd+I / Ctrl+I)"]
    B -- "다중 파일 리팩터링 / 신규 기능" --> E["Agent Mode / agy acp 확장"]
    C --> F["로컬 빌드 및 프리뷰 서버 실행"]
    D --> F
    E --> F
    F --> G["/browser 또는 Chrome DevTools MCP로 프리뷰 페이지 열기"]
    G --> H["이미지별 스크롤로 지연 로딩 트리거 + evaluate_script 단언<br/>이미지 / Mermaid SVG / 테이블 오버플로 검증"]
    H --> I["list_console_messages + list_network_requests<br/>+ take_screenshot 시각적 검수"]
    I --> J{"검증 모두 통과?"}
    J -- "이상 발견" --> K["소스 위치 파악 및 자동 수정"]
    K --> F
    J -- "모두 통과" --> L["close_page로 임시 탭 닫기 + 로컬 서버 중지"]
{% endmermaid %}

---

## 4. 로컬 실측으로 다듬은 브라우저 검증 실전 노하우 3가지

아래 세 가지는 문서를 보고 옮겨 적은 내용이 아니라, 이 블로그와 실제 프론트엔드 프로젝트에서 Chrome DevTools MCP를 굴리며 시행착오를 겪은 끝에 정착시킨 실전 방식입니다.

![agy acp 실측 파라미터 및 Chrome DevTools MCP 브라우저 자동 검증 흐름](/img/antigravity/13-ide-browser-workflow-demo.webp)

### 1. `browser-tab-group`으로 세션별 탭 자동 그룹화하기

Chrome DevTools MCP를 평소 사용 중인 Chrome에 연결해 쓰다 보면 금세 성가신 문제가 생깁니다. Agent가 검증을 한 번 돌릴 때마다 로컬 프리뷰 탭을 대여섯 개씩 띄워 놓는데, 내가 자료를 찾거나 메일을 보려고 열어 둔 탭과 한 줄에 뒤섞여 버려 검증이 끝난 뒤 어느 탭이 Agent가 연 것인지 구분하기 어려워집니다.

저는 이를 해결하기 위해 가벼운 Skill(`~/.gemini/config/skills/browser-tab-group/`)을 만들고, 로컬 소형 확장 프로그램과 `session-tab-url.py` 스크립트를 함께 연동했습니다.

```bash
# 1. 현재 Antigravity 세션 제목을 먼저 파싱하여 그룹 파라미터가 포함된 로컬 확장 리다이렉트 URL 생성
python3 ~/.gemini/config/skills/browser-tab-group/scripts/session-tab-url.py \
  --url "http://127.0.0.1:4000/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/"
```

실행하면 `chrome-extension://<ext_id>/group.html?group=<세션-제목>&url=<대상-URL>` 형태의 주소가 출력됩니다. 이 URL을 `new_page`에 전달하면 로컬 확장이 현재 Chrome 창에 같은 이름의 Tab Group이 있는지 확인한 뒤, 없으면 현재 세션 제목으로 새 탭 그룹을 만들고 있으면 기존 그룹에 합류시킨 다음 자동으로 대상 페이지로 이동합니다.

이후 같은 묶음의 페이지를 연달아 검증할 때는 그룹 안에 이미 열린 탭을 대상으로 `navigate_page`를 호출해 재사용하므로 불필요한 탭이 늘어나지 않습니다. 검증이 모두 끝나면 `close_page`로 닫아 평소 쓰는 브라우저 탭 바를 깔끔하게 유지할 수 있습니다.

{% note info %}
**심화 소스 코드 및 멀티 세션 격리**: `browser-tab-group`의 전체 Chrome MV3 확장 소스 코드, `session-tab-url.py`, 그리고 온디맨드로 디버깅용 Chrome을 띄우는 stdio 지연 로딩 프록시는 [엔지니어링 실전 #2: MCP 지연 로딩 프록시와 Chrome 세션 탭 그룹](/ko/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)에서 자세히 확인할 수 있습니다. 여러 세션을 동시에 열어 브라우저를 병렬 제어하는 환경이라면 [#5 멀티 세션 Chrome 가드레일 및 탭 소유권 격리](/ko/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)도 이어서 참고하시기 바랍니다.
{% endnote %}

### 2. 지연 로딩 이미지 검증: 한 번에 맨 아래로 스크롤하지 말고 이미지마다 `scrollIntoView` 호출하기

최신 프론트엔드 프레임워크나 Hexo 테마(예: Butterfly)는 기본적으로 본문 이미지에 지연 로딩(Lazy-load)을 적용하므로, 이미지가 뷰포트에 들어오기 전까지는 `1x1` 크기의 플레이스홀더 픽셀만 존재합니다.

처음 검증 스크립트를 작성할 때는 간편하게 `window.scrollTo(0, document.body.scrollHeight)`로 페이지 끝까지 한 번에 내려 버렸는데, 중간에 위치한 이미지 여러 장이 `naturalWidth === 1`이라며 깨진 이미지로 오탐이 쏟아졌습니다. 실제로는 이미지가 정상이었지만 단숨에 건너뛴 폭이 너무 커서 브라우저가 중간 이미지들의 `IntersectionObserver`나 `scroll` 콜백을 미처 트리거하지 못했기 때문입니다.

이를 아래처럼 `evaluate_script` 안에서 각 이미지를 하나씩 뷰포트 중앙으로 스크롤하고 `scroll` 이벤트를 명시적으로 발행한 뒤 로딩을 기다리도록 바꾸자 오탐이 즉시 사라졌습니다.

```javascript
async () => {
  const imgs = Array.from(document.querySelectorAll('article img'));
  for (const img of imgs) {
    img.scrollIntoView({ block: 'center', behavior: 'instant' });
    window.dispatchEvent(new Event('scroll'));
    await new Promise((r) => setTimeout(r, 250));
  }
  const broken = imgs
    .filter((img) => !img.complete || img.naturalWidth <= 1)
    .map((img) => ({ src: img.currentSrc || img.src, w: img.naturalWidth }));
  const overflowTables = Array.from(document.querySelectorAll('table'))
    .filter((t) => t.scrollWidth > t.parentElement.clientWidth + 2)
    .length;
  return { totalImgs: imgs.length, broken, overflowTables };
}
```

20줄도 되지 않는 짧은 스크립트 한 번으로 페이지 전체의 지연 로딩 이미지 상태와 테이블 가로 오버플로 여부까지 일괄 검증할 수 있습니다.

### 3. 운영 로그인 상태가 유지된 브라우저를 완전 자동 Agent에 그대로 연결하지 않기

일상적으로 쓰는 브라우저에는 사내 인트라넷 SSO, 클라우드 콘솔, GitHub, 이메일, 결제 관리 페이지 등의 로그인 쿠키가 고스란히 들어 있습니다. 높은 권한을 가진 자동화 작업이 이 로그인된 기본 컨텍스트를 직접 조작하게 두면, Agent가 위험한 버튼을 단 한 번만 잘못 클릭해도 수습하기 어려운 사고로 이어질 수 있습니다.

안전하게 격리하기 위한 실무 습관은 크게 두 가지입니다.

- **화이트리스트로 하한선 고정**: 데스크톱 앱에서 **Browser Allowlist**를 구성해 현재 디버깅에 꼭 필요한 로컬 도메인과 테스트 환경 도메인만 허용합니다.
- **깨끗한 컨텍스트에서 테스트**: Chrome DevTools MCP의 `new_page`를 호출할 때 깨끗한 환경이 필요하거나 민감한 로그인 상태가 얽힌 페이지라면 `isolatedContext` 파라미터(예: `isolatedContext: "audit"`)를 명시적으로 넘겨 기본 쿠키와 로컬 스토리지를 공유하지 않는 완전 독립 브라우저 컨텍스트를 생성합니다. 한 가지 주의할 점은 `chrome-extension://` 그룹 이동 URL은 `isolatedContext`와 함께 쓸 수 없으므로, 격리 컨텍스트를 사용할 때는 대상 URL을 `new_page`에 직접 전달해야 합니다.

---

## 5. IDE, 확장 및 브라우저 자동화에서 가장 자주 겪는 5가지 함정

위 흐름을 일단 연결해 둔 뒤 실제 실무에 적용해 보면, 정작 발목을 자주 잡는 부분은 아래 다섯 가지 디테일입니다.

1. **`Cmd+I` Inline Command로 다중 파일 대규모 수정을 밀어붙이는 경우**
   Inline Command는 애초에 선택한 블록 내부만 건드리고 바깥 영역에는 절대 손대지 않도록 설계되어 있습니다. 함수 하나를 선택해 매개변수를 바꿨다고 해서 다른 6개 파일에 흩어진 호출부까지 알아서 고쳐 주지 않으므로 결국 컴파일 오류가 줄줄이 터집니다. 단일 블록의 부분 수정은 Inline으로, 호출 체인이나 여러 파일에 걸친 작업은 바로 Agent Mode로 전환하는 경계를 분명히 지켜야 합니다.
2. **에디터에 `agy acp`를 연동하면서 `--ide-mcp-port`를 누락하거나 `nc` 의존성이 빠져 있는 경우**
   경량 Linux 이미지나 컨테이너에 `agy acp`를 붙여 두었는데 채팅 응답은 오지만 Agent가 현재 열려 있는 파일이나 Problems 패널의 컴파일 오류를 전혀 인식하지 못하는 사례가 자주 발생합니다. 십중팔구 `--ide-mcp-port`를 넘기지 않았거나 시스템에 `netcat`이 설치되어 있지 않아(`$PATH`에 `nc` 부재) IDE 도구 측 MCP 브리지가 아예 연결되지 않은 상태입니다.
3. **서드파티 에디터에서 `agy acp`를 실행할 때 `--sandbox` 샌드박스를 빼먹는 경우**
   CLI나 데스크톱 앱에서는 터미널 샌드박스를 꼬박꼬박 켜 두면서도, 서드파티 에디터에 ACP 기동 명령을 직접 입력할 때는 무심코 `agy acp --stdio`만 적어 두곤 합니다. 이 상태에서 클라이언트 쪽 자동 실행 승인까지 느슨하게 열어 두면 보호 장치 없이 그대로 노출되는 셈입니다. 기본 기동 파라미터에 `--sandbox`와 `--process-per-session`을 아예 고정해 두어야 안심하고 쓸 수 있습니다.
4. **브라우저 검증에서 DOM 존재 여부만 확인하고 콘솔과 실제 스크린샷을 보지 않는 경우**
   "본문 노드가 렌더링되었다"는 스크립트 단언만 통과시켜서는 눈에 띄는 결함을 놓치기 쉽습니다. CommonMark 구두점과 굵게 강조가 맞물려 화면에 원본 `**` 기호가 노출되거나, CSS 테이블이 레이아웃을 틀어지게 만들거나, 특정 스크립트가 콘솔에서 조용히 예외를 던지는 문제가 대표적입니다. 반드시 `list_console_messages`, `list_network_requests`, `take_screenshot`을 세트로 묶어 스크립트 단언과 시각적 검수를 병행해야 합니다.
5. **검증을 마친 뒤 임시 탭과 로컬 프리뷰 포트를 정리하지 않는 경우**
   Agent가 검증을 끝내자마자 코드 커밋부터 서두르다 보면 브라우저에는 `127.0.0.1:4000` 좀비 탭이 열댓 개씩 쌓이고 백그라운드의 `python3 -m http.server`나 `hexo server`가 포트를 계속 점유해 다음 실행 때 `Address already in use` 오류를 냅니다. `close_page` 호출과 임시 프리뷰 프로세스 종료를 검증 마무리 단계에 포함해 매번 깔끔하게 정리하는 습관을 들이는 것이 좋습니다.

---

## 시리즈 내비게이션

- 목차: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
- 이전 글: [Antigravity 2.0 데스크톱 앱과 Remote Control 원격 제어](/ko/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)
- 다음 글: [권한 엔진, OS 터미널 샌드박스 및 엔터프라이즈 정책 거버넌스](/ko/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/)
