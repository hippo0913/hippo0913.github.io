---
title: "MCP와 MCP Apps: 외부 도구 연동 및 ui:// 임베디드 인터페이스"
date: 2026-11-28 18:50:00
updated: 2026-11-28 18:50:00
tags:
  - Antigravity
  - Gemini
  - MCP 및 도구 통합
categories:
  - Antigravity 실전
series: antigravity
series_index: 8
description: "Google Antigravity의 MCP 연동(Stdio / Streamable HTTP), agy mcp 명령어 및 지연 로딩 토큰 절약 메커니즘을 해부하고, SEP-1865 기반 MCP Apps(ui:// 격리 iframe, 사이드바 진입점, CSP 및 핫 리로드 디버깅)까지 심층적으로 다룹니다."
cover: /img/antigravity/08-mcp-apps-cover.webp
---

앞선 몇 편에서 다룬 Rules, Skills, Hooks는 모두 "에이전트가 로컬에서 어떻게 사고하고, 어떤 절차로 일하며, 실행 전에 어떻게 가로채고 제어할 것인가"를 해결하는 메커니즘입니다. 하지만 막상 Antigravity를 일상 개발 워크플로우에 투입해 보면 곧바로 또 다른 필수 요구사항을 마주하게 됩니다. 사내 Jira 이슈를 조회하거나, 서드파티 라이브러리의 최신 문서를 읽고, 로컬 브라우저를 제어해 화면 장애를 추적하거나, 아예 분석 결과를 클릭해서 바로 수정할 수 있는 칸반 보드로 렌더링하고 싶어지는 것입니다.

이러한 외부 연동 기능은 모두 **MCP(Model Context Protocol)**를 통해 연결됩니다. 다만 MCP를 실무에서 매끄럽게 활용하려다 보면 보통 세 군데에서 발목이 잡힙니다.

1. **원격 서버 연결 실패**: 오래된 문서에 적힌 `/sse` 주소를 설정에 넣었다가 핸드셰이크 단계에서 계속 실패합니다.
2. **컨텍스트 비용 급증**: `chrome-devtools`, `memory`, `context7` 등 서버 서너 개만 연결했을 뿐인데 코드 한 줄 쓰기도 전에 컨텍스트에서 1~2만 토큰이 먼저 빠져나갑니다.
3. **순수 텍스트 출력의 열악한 UX**: 이슈 목록, 태스크 보드, DB 테이블 스키마 미리보기가 전부 수백 줄짜리 Markdown으로 쏟아지다 보니, 상태 하나 바꾸려고 해도 다시 채팅을 입력해 모델을 재실행해야 합니다.

이 글에서는 로컬 `agy v1.5.19` 실측 결과와 공식 `mcp_servers.md` 및 `mcp-app-development` 명세를 바탕으로, Antigravity의 MCP 전송 방식 설정, CLI 관리, Lazy Loading 토큰 절약 메커니즘, 그리고 아직 많은 사용자가 활용하지 못하고 있는 **MCP Apps(`ui://` 임베디드 인터랙티브 인터페이스)**까지 한 번에 정리합니다.

<!-- more -->

![MCP 전송 아키텍처와 MCP Apps ui:// 격리 iframe 통신 메커니즘](/img/antigravity/08-mcp-and-apps-map.webp)

---

## 1. MCP 설정 위치, 두 가지 전송 방식과 `/sse` 함정

Antigravity에서는 모든 MCP Server 설정을 `mcp_config.json`에 일관되게 작성하며, 적용 범위에 따라 두 곳에 위치합니다.

| 설정 위치 | 적용 범위 | 네임스페이스 및 변수 지원 | 적합한 시나리오 |
| :--- | :--- | :--- | :--- |
| `~/.gemini/config/mcp_config.json` | 전역, 모든 세션에 자동 적용 | 설정한 서버 이름을 그대로 사용 | 개인이 자주 쓰는 기본 도구(문서 조회, 메모리 저장소, 브라우저 디버깅) |
| `plugins/<name>/mcp_config.json` | 소속 플러그인 활성화/비활성화에 연동 | `<plugin>_<server>` 접두사 자동 부여; `${PLUGIN_ROOT}` 및 `${PLUGIN_DATA}` 지원 | 팀 공유 도구, 독립 프론트엔드 UI를 포함한 MCP Apps |

### 1. 두 가지 전송 방식만 지원: Stdio와 Streamable HTTP

표준 `mcp_config.json` 파일의 형태는 다음과 같습니다.

```json
{
  "mcpServers": {
    "sqlite-helper": {
      "command": "sqlite-mcp-server",
      "args": ["/path/to/database.db"],
      "env": {
        "DB_READONLY": "true"
      }
    },
    "remote-service": {
      "url": "https://mcp.mycompany.com/mcp"
    }
  }
}
```

두 전송 방식의 설정 필드는 매우 간결합니다.

- **Stdio(로컬 프로세스)**: Language Server가 로컬 실행 파일이나 스크립트를 직접 띄워 표준 입출력(stdin/stdout)으로 통신합니다. `command`는 필수이며, `args`(문자열 배열)와 `env`(프로세스에 주입할 환경 변수 키-값 객체)는 선택 항목입니다.
- **Streamable HTTP(원격 서비스)**: MCP 2025-03-26 명세를 따르며 `url`만 입력하면 됩니다(초기 설정과의 호환을 위해 구 키 이름인 `serverUrl`도 인식합니다).

{% note warning %}
**자주 겪는 치명적 함정: 구버전 HTTP+SSE(MCP spec 2024-11-05) 미지원**
초기에 공개된 오픈소스 MCP 서버 상당수는 기본적으로 `/sse` 엔드포인트를 노출합니다. Antigravity는 구버전 HTTP+SSE 전송 방식을 **지원하지 않으므로**, `url`에 `/sse`를 지정하면 곧바로 연결에 실패합니다. 원격 서비스는 반드시 Streamable HTTP 엔드포인트(보통 `/mcp`)를 입력해야 합니다. 만약 업스트림 서비스가 구버전 SSE만 지원하고 단기간에 업그레이드할 수 없다면, 대안으로 `mcp-remote` 같은 Stdio 브리지로 한 겹 감싼 뒤 `mcp_config.json`에 Stdio 방식으로 설정해야 합니다.
```json
{
  "mcpServers": {
    "legacy-sse-bridge": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://legacy.example.com/sse"]
    }
  }
}
```
{% endnote %}

### 2. `agy mcp`로 서버 관리하기: 인자 순서 규칙 지키기

JSON 파일을 직접 수정하기 번거롭다면 `agy mcp`의 5개 하위 명령어(`add`, `remove`, `list`, `enable`, `disable`)를 사용하면 됩니다.

로컬에서 `agy mcp add --help`를 실행해 보면 반드시 기억해야 할 규칙이 하나 눈에 띕니다. **모든 플래그(`-e`/`--env`, `-H`/`--header`, `-t`/`--type`)는 반드시 `<name>` 앞에 배치해야 합니다.** 습관적으로 `-e`나 `-H`를 서버 이름 뒤에 붙이면 명령어가 즉시 실행을 거부합니다.

그 밖에 함께 알아두면 편한 규칙 두 가지가 있습니다.
- 대상 인자가 `http://` 또는 `https://`로 시작하면 CLI가 자동으로 `http` 타입으로 판별하므로 굳이 `-t http`를 덧붙일 필요가 없습니다.
- Stdio 실행 명령이나 그 인자가 자체적으로 `-`로 시작한다면, CLI가 자체 플래그로 오인하지 않도록 `<name>`과 명령어 사이에 `--` 구분자를 넣어 주어야 합니다.

실무에서 가장 자주 쓰는 세 가지 패턴은 다음과 같습니다.

```bash
# 1. 로컬 Stdio: npx로 파일 시스템 MCP 실행
agy mcp add fs npx -y @modelcontextprotocol/server-filesystem /work

# 2. 원격 Streamable HTTP: -H는 반드시 <name> 앞에 위치해야 하며, https는 자동으로 http 타입으로 인식됨
agy mcp add -H "Authorization: Bearer YOUR_TOKEN" api https://example.com/mcp

# 3. 환경 변수가 포함된 컨테이너화 Stdio: -e를 앞에 두고, 명령 인자에 -i가 포함되면 --로 구분
agy mcp add -e GITHUB_TOKEN=ghp_xxx gh -- docker run -i ghcr.io/github/mcp
```

등록을 마친 뒤에는 `agy mcp list`로 상태를 확인하고, 잠시 쓰지 않을 서버는 설정을 지웠다 붙여 넣을 필요 없이 `agy mcp disable <name>`으로 간편하게 비활성화할 수 있습니다. GUI 환경에서는 우측 상단 **Additional Options (...) > MCP Servers** 메뉴에서 연결된 서버와 도구 목록을 바로 확인할 수 있습니다.

---

## 2. 지연 로딩(Lazy Loading): 도구 Schema가 컨텍스트를 잠식하지 않게 하기

시리즈 3편에서 컨텍스트 예산을 다룰 때 짚었던 현실적인 문제가 있습니다. 연결하는 MCP가 많아질수록 System Prompt가 급격히 비대해진다는 점입니다.

제 로컬 머신에 연결된 대표적인 MCP Server 4개를 대상으로 `<appDataDir>/mcp/` 디렉터리에 캐시된 도구 Schema 파일 크기를 직접 측정해 보았습니다.

| MCP Server | 디스크 저장 파일 수 | Schema 디렉터리 총 바이트 | 대표 도구 |
| :--- | :--- | :--- | :--- |
| `chrome-devtools` | JSON 38개 | 38,281 B | `new_page`, `take_snapshot`, `list_network_requests`, `evaluate_script` 등 |
| `context7` | 3개(`instructions.md` 포함) | 10,047 B | `resolve-library-id`, `query-docs` |
| `memory` | JSON 9개 | 8,237 B | `create_entities`, `search_nodes`, `read_graph` 등 |
| `jira-internal` | JSON 2개 | 8,209 B | `jira_get_issue`, `jira_search` |

자주 쓰는 서버 4개만 합쳐도 도구 정의 JSON 크기가 벌써 **64,774바이트**(토큰으로 환산하면 약 1.6만~2만 토큰)에 달합니다. 매 세션 시작마다 이 방대한 JSON Schema 전체를 System Prompt에 통째로 밀어 넣는다면(Eager 모드), 겨우 셸 스크립트 한 줄 수정하려 해도 첫 턴부터 2만 토큰 가까운 도구 설명서를 공짜로 짊어지고 시작해야 합니다. 서버가 십여 개로 늘어나면 컨텍스트 윈도우의 상당 부분이 도구 정의만으로 차 버립니다.

Antigravity는 기본적으로 **지연 로딩(Lazy Loading)** 방식으로 이 문제를 해결합니다.

1. **첫 턴에는 목록만 노출**: System Prompt에는 연결된 각 MCP Server 이름과 소속 도구 이름 목록만 나열합니다. 수백 토큰이면 충분하며 상세 파라미터 Schema는 넣지 않습니다.
2. **Schema는 디스크에 저장하고 필요할 때만 조회**: 각 도구의 전체 JSON 정의(및 선택 사항인 `instructions.md` 모범 사례 문서)는 `<appDataDir>/mcp/<serverName>/<toolName>.json`에 캐시됩니다.
3. **호출 직전 스키마 확인 및 통합 라우팅 실행**: 모델이 특정 단계에서 해당 MCP 도구가 실제로 필요하다고 판단할 때만 먼저 `read_file`로 `<toolName>.json`을 읽어 정확한 입력 형식을 확인한 뒤, 내장 `call_mcp_tool`(MCP 리소스라면 `list_resources` / `read_resource`)을 통해 Language Server로 실행을 라우팅합니다.

실무에서는 여기에 한 가지 정리 습관을 더하면 효과가 훨씬 커집니다. **자주 쓰는 범용 도구는 전역에 두고, 사용 빈도가 낮거나 특정 프로젝트 전용인 MCP는 플러그인으로 패키징하는 것입니다.** 플러그인 내부 MCP는 `<plugin>_<server>` 네임스페이스가 자동으로 붙어 이름 충돌을 막아 주며, 쓰지 않을 때 플러그인만 끄면 도구 목록조차 프롬프트에 올라가지 않아 전역 `~/.gemini/config/mcp_config.json`에 서버 십여 개를 몰아넣는 것보다 훨씬 깔끔합니다.

{% note info %}
**심화 구분: Schema 지연 로딩 ≠ 프로세스/컨테이너 지연 로딩**
여기서 설명한 내장 Lazy Loading은 **컨텍스트 토큰 팽창**을 막기 위한 기능(도구 JSON Schema 지연 로딩)이며, `mcp_config.json`에 등록한 로컬 프로세스나 Docker 컨테이너 자체는 기본적으로 세션 시작과 함께 실행됩니다. Chrome DevTools나 Docker 기반 Jira처럼 무거운 MCP를 연결했을 때 실제 `tools/call` 시점에만 브라우저나 컨테이너를 온디맨드로 띄우고 싶다면 심화 실전 편 [MCP 지연 로딩 프록시와 Chrome 세션 탭 그룹](/ko/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)을 참고해 보시기 바랍니다.
{% endnote %}

![agy mcp 명령어 실측과 플러그인 기반 MCP 핫 리프레시 트러블슈팅 치트시트](/img/antigravity/08-mcp-cli-demo.webp)

---

## 3. MCP Apps(SEP-1865): MCP 도구에 `ui://` 인터랙티브 인터페이스 붙이기

일반 MCP 도구는 텍스트나 JSON만 반환할 수 있고, 모델이 이를 읽은 뒤 다시 텍스트로 요약해 채팅창에 출력합니다. 칸반 보드, 시각적 Diff, 로그 필터, 파라미터 입력 폼처럼 "한눈에 훑고 몇 번 클릭해서 처리하는" 작업에서는 순수 대화형 인터페이스 효율이 크게 떨어집니다.

Antigravity는 **MCP Apps(SEP-1865, `@modelcontextprotocol/ext-apps`)**를 구현하고 여기에 몇 가지 호스트 확장을 더해, MCP Server가 단순히 데이터만 반환하는 것을 넘어 자체 인터랙티브 UI까지 함께 제공할 수 있게 했습니다.

### 1. 전체 동작 메커니즘

하나의 MCP App은 서버 측과 프론트엔드 측 두 부분으로 구성됩니다.

- **서버 측**: 동일한 MCP Server에 `ui://` 프로토콜 리소스를 등록합니다. 이때 MIME 타입은 반드시 `text/html;profile=mcp-app`으로 정확히 지정해야 합니다.
- **도구 선언**: `_meta.ui.resourceUri` 필드에 이 `ui://` 주소를 지정합니다(구 평면 표기법인 `_meta["ui/resourceUri"]`도 여전히 호환되지만, URI가 `ui://`로 시작하지 않으면 호스트가 UI 메타데이터 전체를 그대로 폐기합니다).
- **호스트 렌더링**: 도구가 실행되거나 사용자가 진입점에서 직접 열 때마다, Antigravity는 해당 `ui://` HTML 문서를 **실시간으로 가져와**(최대 **10 MiB**, **대화 기록에는 절대 저장하지 않음**) 독립된 origin을 가진 격리 `iframe`에 렌더링하고 `postMessage` 기반 JSON-RPC로 양방향 통신합니다.

전체 인터랙션 흐름은 다음과 같습니다.

{% mermaid %}
sequenceDiagram
    autonumber
    participant M as 모델 / 사용자 진입점
    participant H as Antigravity 호스트 (LS + UI)
    participant S as MCP Server
    participant F as 격리 iframe (ui:// App)

    M->>H: _meta.ui.resourceUri가 선언된 도구 호출(또는 진입점 클릭으로 {} 전달)
    H->>S: tools/call(도구 실행)
    H->>S: resources/read(ui:// HTML 실시간 조회, <= 10 MiB, 기록 미저장)
    S-->>H: content + structuredContent 및 HTML 문서 반환
    H->>F: 독립 origin으로 iframe 렌더링
    F->>H: app.connect()(ui/initialize + initialized)
    H-->>F: hostCapabilities 및 hostContext(테마/CSS 변수) 반환
    H-->>F: ontoolinput(입력 인자) 및 ontoolresult(결과 <= 1 MiB) 푸시
    Note over F: 사용자가 UI에서 상태 편집 / 대용량 데이터 조회 클릭
    F->>H: app.callServerTool()(동시 요청 <= 4, app-only 도구 호출)
    H->>S: 동일 서버로 tools/call 전달
    S-->>F: 최신 데이터 또는 저장 완료 응답 반환
    F->>H: app.updateModelContext() / sendMessage()
    H-->>M: 다음 메시지에 컨텍스트 캡슐 부착 / 모델 후속 처리 트리거
{% endmermaid %}

### 2. 서버 측 작성법과 3가지 호스트 표시 진입점

Python FastMCP 스타일 코드로 대화 내 인라인 뷰, 보조 사이드 패널, 전역 전체 페이지, 그리고 프론트엔드 전용 콜백 도구를 한 번에 비교해 보면 구조가 명확해집니다.

```python
APP_URI = "ui://tasks/app.html"

# 1. 대화 스트림 내 인라인 렌더링만 허용
INLINE = {"ui": {"resourceUri": APP_URI}}

# 2. 사이드바 "+" 메뉴와 좌측 전역 내비게이션에 동시 마운트
PANE = {
    "ui": {"resourceUri": APP_URI},
    "com.google.antigravity/ui": {
        "entrypoints": [
            {"type": "aux_pane", "title": "Tasks"},
            {"type": "global", "title": "Tasks"},
        ]
    },
}

# 3. 프론트엔드 UI 콜백만 허용하며 모델에는 완전히 숨김
APP_ONLY = {"ui": {"visibility": ["app"]}}

mcp.tool(title="Create a task board", meta=INLINE)(create_board)
mcp.tool(name="open_tasks", title="Tasks", meta=PANE)(open_tasks)
mcp.tool(meta=APP_ONLY)(app_save_board)

mcp.resource(
    APP_URI,
    name="Tasks app",
    mime_type="text/html;profile=mcp-app",
    meta={"ui": {"prefersBorder": False}},
)(app_html)
```

세 가지 표시 진입점의 차이는 프론트엔드 방어 코드를 어떻게 짜야 하는지 직결되므로 정확히 파악해 두어야 합니다.

| 진입점 유형 | 설정 방법 | 크기 및 동작 방식 | 주의해야 할 함정 |
| :--- | :--- | :--- | :--- |
| **대화 인라인(inline)** | `_meta.ui.resourceUri`만 설정 | 기본적으로 auto-resize 활성화, 초기 `150px`에서 콘텐츠에 맞춰 최대 `800px`까지 확장 | 단발성 결과 카드에는 적합하지만 복잡한 다단 워크벤치에는 부적합 |
| **보조 사이드 패널(`aux_pane`)** | `com.google.antigravity/ui.entrypoints`에 `aux_pane` 추가 | 사이드바 `+` 메뉴에서 열어 컨테이너 전체를 채움; 대화 중 모델이 같은 도구를 다시 호출하면 **이미 열린 패널을 즉시 갱신** | "에이전트 주도 UI" 구현에 최적; 진입점은 반드시 `resourceUri`가 있는 도구에 붙여야 하며 그렇지 않으면 무시됨 |
| **좌측 전역 페이지(`global`)** | `com.google.antigravity/ui.entrypoints`에 `global` 추가 | 좌측 사이드바에서 독립 전체 페이지로 열어 컨테이너 전체를 채움 | **현재 세션 컨텍스트가 없음**; 호스트가 `message`와 `updateModelContext`를 제공하지 않으므로 지원 여부에 따라 관련 버튼을 숨겨야 함 |

{% note info %}
**진입점 실행 시 숨겨진 규칙**: 사용자가 `+` 메뉴나 좌측 사이드바에서 MCP App을 직접 클릭해 열면, 호스트는 해당 도구를 **빈 객체 `{}`**로 호출합니다. 따라서 `entrypoints`를 붙인 도구는 **모든 파라미터를 선택 항목(optional)으로 설계**하고, `{}`를 받았을 때 바로 쓸 수 있는 기본 뷰를 반환하도록 구현해야 첫 진입부터 필수 인자 누락으로 검증 오류가 터지는 일을 막을 수 있습니다.
{% endnote %}

### 3. `visibility` 권한, 1 MiB 대화 기록 상한 및 응답 분리

MCP App 도구를 설계할 때는 다음 세 가지 데이터 경계를 미리 잡아 두어야 합니다.

1. **도구 가시성(`visibility`)**: `["model"]`, `["app"]`, 또는 둘 다 지정할 수 있습니다(생략하거나 비워 두면 기본값으로 둘 다 포함). 상태 저장, 페이지네이션 조회, 전체 상세 목록 가져오기 같은 순수 UI 상호작용 API를 `["app"]`으로 제한하면 모델의 도구 목록을 어지럽히지 않으면서 모델의 오호출도 방지할 수 있습니다. 반대로 어떤 도구의 `visibility`에 `"app"`이 빠져 있으면 프론트엔드에서 해당 도구를 호출할 때 호스트가 즉시 차단합니다.
2. **응답 본문 이원화**: 도구가 결과를 반환할 때는 `content`(모델이 읽을 간결한 텍스트 요약)와 `structuredContent`(프론트엔드가 렌더링할 구조화 데이터)를 함께 채웁니다. 경계를 명확히 기억해야 합니다. **모델은 `content`만 보고, App은 전체 `CallToolResult` 객체를 받습니다.** 다만 모델에 노출하고 싶지 않은 비밀 키나 민감한 내부 원본 필드는 애초에 반환 결과에 넣지 않는 것이 안전합니다.
3. **1 MiB 대화 기록 결과 상한**: Antigravity가 대화 기록에 저장하는 단일 `CallToolResult`의 상한은 **1 MiB**입니다. 이 한도를 넘기면 프론트엔드는 `ontoolinput`(입력 인자)만 받고 결과 본문은 받지 못합니다. 따라서 대용량 테이블, 긴 로그, 큰 이미지 메타데이터를 다룰 때는 메인 도구에서 가벼운 요약과 조회 ID만 돌려주고, 실제 전체 데이터는 프론트엔드가 마운트된 뒤 `visibility: ["app"]` 도구를 호출해 비동기로 가져오도록 설계해야 합니다.

### 4. 프론트엔드 SDK, 호스트 기능(Capabilities) 및 AGY 전용 확장

프론트엔드에서 `window.postMessage` 프로토콜을 직접 구현할 필요는 없습니다. 공식 SDK인 `@modelcontextprotocol/ext-apps`(Vanilla JS는 `App`, React는 `@modelcontextprotocol/ext-apps/react`의 `useApp`과 `useHostStyles`)가 핸드셰이크, 버전 협상, `ping`, 자동 높이 조절, 메시지 검증까지 모두 감싸 줍니다.

기본 CSP가 모든 외부 스크립트와 스타일시트를 차단하므로 프론트엔드는 반드시 **단일 자체 포함(self-contained) HTML 파일**로 번들링해야 합니다(Vite + `vite-plugin-singlefile` 조합이나 `esbuild --bundle`로 HTML 내부에 인라인하는 방식을 권장합니다). 초기화 코드에서는 한 가지 철칙을 지켜야 합니다. **모든 콜백을 먼저 등록한 뒤 `connect()` 핸드셰이크를 호출해야 합니다.**

```ts
import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'Tasks', version: '1.0.0' }, {});

// 반드시 connect() 이전에 등록해야 함. 그렇지 않으면 핸드셰이크 직후 푸시되는 입력 인자와 결과를 놓칠 수 있음
app.ontoolinput = ({ arguments: args }) => renderLoading(args);
app.ontoolresult = (result) => render(result.structuredContent);
app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

await app.connect();
const ctx = app.getHostContext();
if (ctx?.theme) applyDocumentTheme(ctx.theme);
if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
```

색상 테마의 경우 호스트가 `hostContext.styles.variables`를 통해 표준 CSS 변수(`--color-background-*`, `--color-text-*`, `--color-border-*`, `--color-ring-*`, `--font-sans`)를 주입합니다. 스타일을 작성할 때는 누락된 토큰이 내려오지 않을 수 있으므로 **반드시 `var(...)`에 fallback 값을 지정**하고, `onhostcontextchanged` 이벤트에서 `applyHostStyleVariables`를 다시 호출해야 사용자가 라이트/다크 모드를 전환할 때 화면이 깨지지 않습니다.

핸드셰이크가 끝나면 먼저 `app.getHostCapabilities()`를 확인한 뒤 어떤 인터랙션 버튼을 노출할지 결정합니다. 호스트가 제공하는 주요 기능 목록은 다음과 같습니다.

| SDK / 확장 메서드 | 의존 capability | Antigravity 실제 동작 및 제약 사항 |
| :--- | :--- | :--- |
| `app.callServerTool()` | `serverTools` | 소속 서버 자신이 활성화했고 `"app"` 가시성을 가진 도구만 호출 가능; **App당 동시 진행 요청 최대 4개**, 페이지 종료 또는 리로드 시 자동 abort |
| `app.sendMessage()` | `message` | 텍스트만 지원; 기본값은 현재 세션으로 전송; `_meta: {"com.google.antigravity/message": {"target": "new"}}`를 포함하면 동일 프로젝트에서 새 백그라운드 세션을 열고 `conversationId` 반환 |
| `app.updateModelContext()` | `updateModelContext` | `text` / `resource_link`로 대기 중인 추가 컨텍스트를 교체(빈 `content`로 초기화)하며, 사용자의 다음 메시지에 **컨텍스트 캡슐**로 표시; 반드시 사용자의 명시적 클릭 이후에만 호출해야 함 |
| `app.openLink()` | `openLinks` | `http` / `https`만 허용하며 외부 브라우저로 링크 열기 |
| `com.google.antigravity/toggle-aux-pane` | 미선언(AGY 전용 확장) | `app.request()`로 호출하며 `{"tabType": "fileView", "uri": "file:///..."}`를 전달해 사이드바에 워크스페이스 파일 탭을 새로 엶; 사이드바가 없거나 URI가 잘못되면 `{"isError": true}`, 비-AGY 호스트에서는 `-32601` 반환 |

`toggle-aux-pane`을 호출할 때는 SDK가 알 수 없는 capability 키를 버리므로, 범용 `app.request()`를 직접 호출하고 `-32601` 오류에 대한 폴백을 처리하면 됩니다.

```ts
const result = await app.request(
  {
    method: 'com.google.antigravity/toggle-aux-pane',
    params: { tabType: 'fileView', uri: 'file:///path/to/file.ts' },
  },
  z.object({ isError: z.boolean().optional() }).passthrough(),
);
```

### 5. 보안 격리, Teardown 이벤트 부재 및 CSP 제한

브라우저 확장 프로그램이나 WebView를 개발해 본 경험이 있는 개발자일수록 MCP App에서 다음 세 가지 보안·생명주기 함정에 빠지기 쉽습니다.

1. **브라우저 로컬 저장소에 의존해서는 안 됩니다**: 각 뷰는 매번 새로 할당된 독립 origin의 격리 `iframe` 안에서 실행되므로, `localStorage`, `IndexedDB`, Cookie는 아예 사용할 수 없거나 닫기/새로고침 시 초기화되며 다른 뷰와도 전혀 공유되지 않습니다.
2. **AGY는 `ui/resource-teardown`을 보내지 않습니다**: `iframe`이 닫히거나 전환되거나 리로드되기 전에 **프론트엔드에 아무런 사전 알림도 주지 않으며**, 진행 중이던 `tools/call` 요청도 즉시 중단됩니다. "창이 닫힐 때 저장하자"는 식으로 설계하면 안 되고, 사용자가 상태를 바꿀 때마다 즉시 `app.callServerTool()`로 app-only 도구를 호출해 서버 측에 영속화해야 합니다.
3. **기본 CSP는 `default-src 'none'`입니다**: 인라인 `<script>`/`<style>`과 `data:`/`blob:` 형태의 이미지·폰트·미디어만 허용되며, 직접 `fetch`, WebSocket, 중첩 iframe, 폼 제출은 전부 차단됩니다. 정말 외부 리소스가 필요하다면 `ui://` 리소스의 `_meta.ui.csp`에 용도별로 **순수 origin(bare origin)**을 선언해야 합니다(`*.` 서브도메인 와일드카드와 포트는 지원하지만 경로, 따옴표, 키워드가 섞이면 해당 항목 전체가 조용히 무시됩니다).
   - `resourceDomains`: 외부 스크립트, 스타일시트, 이미지, 폰트, 미디어
   - `connectDomains`: `fetch`, XHR, WebSocket
   - `frameDomains`: 중첩 iframe
   - `baseUriDomains`: `<base href>`

   그럼에도 자체 서버를 통해 `app.callServerTool()`로 처리할 수 있는 요청이라면 가급적 `connectDomains`를 열지 **않는 것**이 좋습니다. 서버가 이미 인증 자격 증명을 안전하게 보유하고 있고, 모든 작업 이력이 MCP 호출 체인 안에 남아 감사(audit) 가능해지기 때문입니다.

---

## 4. 플러그인 패키징, 단일 서버 핫 리프레시 및 트러블슈팅 치트시트

직접 만든 MCP Server나 MCP App을 플러그인 형태로 묶어 두는 것이 로컬 디버깅과 팀 배포 모두에서 가장 깔끔한 방법입니다. `~/.gemini/config/plugins/<name>/` 경로에 디렉터리를 놓기만 하면 별도 설치나 등록 명령 없이 Antigravity가 자동으로 인식합니다.

```text
~/.gemini/config/plugins/tasks/
├── plugin.json       # 필수: {"name": "tasks", "description": "..."}
├── mcp_config.json   # 해당 플러그인이 포함하는 MCP Server 설정
├── bin/tasks-server  # 서버 실행 파일 또는 시작 스크립트
└── assets/logo.svg   # 선택 아이콘
```

`mcp_config.json` 안에서 내장 플레이스홀더인 `${PLUGIN_ROOT}`(플러그인 루트 디렉터리로 치환)와 `${PLUGIN_DATA}`(해당 플러그인 전용 영구 데이터 디렉터리로 치환)를 활용하면 절대 경로 하드코딩을 완전히 없앨 수 있습니다.

```json
{
  "mcpServers": {
    "tasks": {
      "command": "bash",
      "args": ["${PLUGIN_ROOT}/bin/tasks-server", "--data_dir=${PLUGIN_DATA}"]
    }
  }
}
```

여기서 네임스페이스 규칙을 꼭 기억해야 합니다. 위 예시처럼 플러그인 이름이 `tasks`이고 내부 서버 키 이름도 `tasks`라면, 런타임에 실제로 등록되는 이름은 `tasks_tasks`(`<plugin>_<server>`)가 됩니다. 로그를 조회하거나 RPC를 호출할 때도 반드시 이 전체 이름을 사용해야 합니다.

### 1. 클라이언트 전체 재시작 없이 개발하기: 단일 서버 핫 리프레시 + 프론트엔드 즉시 반영

새로 추가한 플러그인은 자동으로 인식되지만, 이미 떠 있는 기존 서버 프로세스는 예전 코드를 그대로 실행 중입니다. UI의 **MCP Servers** 설정에서 수동으로 재시작 버튼을 누르는 대신, 개발 중에는 Antigravity 터미널에서 로컬 Language Server의 `RefreshMcpServers` RPC를 호출해 해당 서버 하나만 정밀하게 재시작하는 편이 훨씬 빠릅니다.

```bash
curl -sf -H "Content-Type: application/json" \
  -H "x-codeium-csrf-token: ${ANTIGRAVITY_CSRF_TOKEN}" \
  -d '{"serverName": "tasks_tasks"}' \
  "http://${ANTIGRAVITY_LS_ADDRESS:-localhost:5387}/exa.language_server_pb.LanguageServerService/RefreshMcpServers"
```

프론트엔드 UI 디버깅은 더 간편합니다. `ui://` HTML은 뷰를 열 때마다 서버에서 실시간으로 다시 읽어 오므로, 서버가 특정 환경 변수(예: `TASKS_APP_HTML`)에 지정된 로컬 번들 HTML 파일을 우선 읽도록 만들어 두기만 하면 됩니다. 화면 코드를 수정한 뒤 단일 파일로 다시 빌드하고 뷰를 닫았다가 다시 열면 MCP 프로세스를 재시작하지 않고도 최신 UI가 즉시 반영됩니다.

### 2. MCP Apps 자주 발생하는 장애 트러블슈팅 치트시트

MCP App을 개발할 때 가장 흔히 마주치는 증상과 원인 추적 경로를 한 표로 정리했습니다. 문제가 생기면 해당하는 행을 바로 대조해 보시기 바랍니다.

| 증상 | 흔한 근본 원인 | 핵심 점검 항목 | 해결 방법 |
| :--- | :--- | :--- | :--- |
| 열자마자 에러가 나고 UI가 표시되지 않음 | 리소스 MIME 불일치, 크기 초과 또는 capability 미선언 | 리소스가 `text/html;profile=mcp-app`, 비어 있지 않은 텍스트, `10 MiB` 미만인지와 서버가 `resources` capability를 선언했는지 확인 | MIME 타입과 capability 선언을 수정하고 인라인 리소스 크기를 축소 |
| 화면이 완전히 하얗게(빈 화면) 나옴 | `app.connect()` 미실행/예외 발생 또는 CSP에 의한 스크립트 차단 | 개발자 콘솔에서 CSP 차단 오류나 미번들 외부 JS/CSS 로드 실패 여부 확인 | `vite-plugin-singlefile`로 단일 HTML로 번들링하거나 외부 링크에 순수 origin `resourceDomains` 추가 |
| 입력 인자는 보이는데 결과 데이터가 렌더링되지 않음 | 반환 크기가 `1 MiB` 상한을 초과했거나 콜백을 `connect()` 이후에 등록함 | `CallToolResult` 크기 및 `ontoolresult` 등록 순서 확인 | 모든 `on*` 콜백을 먼저 등록한 뒤 `await app.connect()` 호출; 대용량 데이터는 `["app"]` 도구로 비동기 조회하도록 분리 |
| 프론트엔드 `tools/call` 실패 또는 버튼 무반응 | `"app"` 가시성 누락, 타 서버 호출, 동시 요청 4개 초과 또는 `global` 페이지 컨텍스트 부재 | `visibility`, 동일 서버 여부, 동시 요청 수, `app.getHostCapabilities()` 결과 확인 | `"app"` 가시성 추가, 동시 요청 수 ≤ 4 제한, `global` 페이지에서는 `message`/`updateModelContext` 버튼 숨김 처리 |
| 라이트/다크 테마 전환 시 색상이 깨짐 | 최초 마운트 시에만 테마 변수를 적용하고 변경 이벤트를 구독하지 않음 | `onhostcontextchanged` 바인딩 여부 및 CSS 변수 fallback 지정 여부 확인 | `onhostcontextchanged`에서 `applyHostStyleVariables` 재실행(React는 `useHostStyles` 사용) |

이처럼 MCP Server와 Rules, Skills, Hooks를 하나의 표준 `plugin.json` 팀 플러그인 패키지로 묶는 방법과 멀티 저장소 Marketplace, 설정 상속 메커니즘은 다음 편에서 자세히 이어서 살펴보겠습니다.

---

## 시리즈 내비게이션

- 목차: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
- 이전 글: [Hooks: `hooks.json`을 활용한 생명주기 가로채기와 파라미터 재작성](/ko/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)
- 다음 글: [Plugins와 팀 공유: `plugin.json`, Marketplace 및 설정 상속](/ko/2026/11/28/antigravity/09-plugins-marketplace-and-team-sharing/)
