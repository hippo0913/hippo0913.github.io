---
title: "공식 문서 정독: MCP로 Claude Code를 외부 도구와 연결하기"
date: 2026-03-18 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP 및 도구 통합
categories: [AI 도구 시리즈]
series: claude-code
series_index: 12
description: "MCP(Model Context Protocol)는 Claude Code와 외부 도구를 연결하는 오픈소스 표준 프로토콜입니다. 이 글에서는 공식 문서를 정독하며 세 가지 전송 방식, 설정 스코프, 동적 인증, 도구 검색, 엔터프라이즈 중앙 통제를 상세히 다룹니다."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/ko/mcp
---

> 💬 hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다. MCP는 제가 가장 깊이 파고들고 싶었던 기능입니다. Claude Code를 단순한 "코드 어시스턴트"에서 "만능 비서"로 끌어올려 주는 핵심이기 때문입니다.

---

## 1. 이 기능은 무엇인가

**MCP(Model Context Protocol, 모델 컨텍스트 프로토콜)** 는 AI 애플리케이션과 외부 도구를 연결하는 오픈소스 표준 프로토콜입니다. 쉽게 말해 Claude Code가 데이터베이스, API, 모니터링 시스템, 프로젝트 관리 도구 등을 직접 호출할 수 있게 해줍니다. 개발자가 내용을 일일이 복사해 붙여 넣을 필요 없이, Claude가 프로토콜을 통해 해당 시스템과 직접 통신합니다.

다음과 같은 활용 시나리오를 떠올려 볼 수 있습니다.

- Claude가 Jira 이슈를 읽고 코드를 작성한 뒤 자동으로 GitHub PR을 생성합니다.
- Claude가 Sentry 오류 로그를 조회해 운영 환경의 장애 원인을 분석합니다.
- Claude를 PostgreSQL에 연결해 자연어로 데이터를 조회하고 리포트를 생성합니다.
- Claude가 Telegram 메시지, Discord 채팅, webhook 이벤트에 응답합니다. 능동적으로 작업을 수행할 뿐만 아니라 외부 이벤트에 수동적으로 반응하는 것도 가능합니다.

<!-- more -->

---

## 2. 공식 가이드 정독

### 2.1 MCP 서버 설치 및 관리

Claude Code는 MCP 서버에 연결하기 위해 세 가지 전송 방식을 지원합니다.

```bash
# HTTP 방식(클라우드 서비스 권장, 가장 폭넓게 지원)
claude mcp add --transport http notion https://mcp.notion.com/mcp

# Bearer Token 인증 포함
claude mcp add --transport http secure-api https://api.example.com/mcp \
  --header "Authorization: Bearer your-token"

# Stdio 방식(로컬 프로세스, 시스템 리소스 직접 접근)
claude mcp add --transport stdio --env AIRTABLE_API_KEY=YOUR_KEY airtable \
  -- npx -y airtable-mcp-server
```

**세 가지 전송 방식 비교:**

| 전송 방식 | 적합한 시나리오 | 장점 | 단점 |
|---|---|---|---|
| HTTP | 클라우드 서비스, 온라인 API(Notion, Stripe) | 가장 폭넓게 지원되며 설정이 간편함 | 네트워크 연결 필요 |
| SSE | 서버 측의 능동적인 푸시가 필요한 시나리오 | 서버가 실시간으로 이벤트 푸시 가능 | 상대적으로 사용 빈도가 낮음 |
| Stdio | 로컬 도구, 데이터베이스 | 시스템 리소스에 직접 접근하며 네트워크 불필요 | 로컬 환경에 의존성 설치 필요 |

**일상 관리 명령어:**

```bash
claude mcp list              # 설정된 모든 서버 목록 조회
claude mcp get github        # 특정 서버 상세 정보 확인
claude mcp remove github     # 서버 삭제
claude mcp add-json <이름> '<JSON설정>'        # JSON 설정에서 가져오기
claude mcp add-from-claude-desktop             # Claude Desktop에서 원클릭 가져오기
```

Claude Code 세션 안에서는 `/mcp` 명령어로 모든 서버의 연결 상태를 확인할 수 있습니다.

주목할 만한 몇 가지 주요 기능은 다음과 같습니다.

- **동적 도구 업데이트**: 서버 측에 새 도구가 추가되면 `list_changed` 알림을 통해 자동으로 갱신되므로 연결을 끊었다가 다시 붙일 필요가 없습니다.
- **채널 푸시**: 서버가 `claude/channel` 기능을 선언하고 시작 시 `--channels` 플래그를 지정하면, Claude가 CI 결과나 모니터링 알림 같은 외부 이벤트에 수동적으로 응답할 수 있습니다.
- **Claude.ai 자동 동기화**: Claude.ai 계정에 로그인하면 Claude.ai에 추가해 둔 MCP 서버가 자동으로 활성화됩니다. 비활성화하려면 `ENABLE_CLAUDEAI_MCP_SERVERS=false`로 설정합니다.

**플러그인 MCP 서버**는 공식적으로 새롭게 추가된 기능입니다. 플러그인이 자체 MCP 서버를 번들로 포함할 수 있으며, 플러그인을 활성화하면 수동 설정 없이 서버가 자동으로 시작됩니다. 플러그인 루트 디렉터리의 `.mcp.json`에서는 두 가지 특수 환경 변수인 `${CLAUDE_PLUGIN_ROOT}`(플러그인 설치 경로)와 `${CLAUDE_PLUGIN_DATA}`(플러그인 영구 데이터 경로)를 사용할 수 있습니다.

```json
{
  "mcpServers": {
    "database-tools": {
      "command": "${CLAUDE_PLUGIN_ROOT}/servers/db-server",
      "args": ["--config", "${CLAUDE_PLUGIN_ROOT}/config.json"],
      "env": { "DB_URL": "${DB_URL}" }
    }
  }
}
```

### 2.2 설정 스코프와 환경 변수

MCP 서버는 세 가지 서로 다른 스코프(scope)에 설정할 수 있습니다.

| 스코프 | 저장 위치 | 적용 범위 | 적합한 시나리오 |
|---|---|---|---|
| Local(기본값) | `~/.claude.json`(프로젝트 경로 하위) | 본인 전용, 현재 프로젝트 한정 | 개인 실험, 민감한 자격 증명 |
| Project | 프로젝트 루트 `.mcp.json` | 모든 팀원 | 팀 공용 도구 |
| User | `~/.claude.json` | 로컬 머신의 모든 프로젝트 | 개인이 여러 프로젝트에서 자주 쓰는 도구 |

```bash
# 서로 다른 스코프의 서버 추가
claude mcp add --transport http stripe https://mcp.stripe.com              # 기본값 Local
claude mcp add --transport http github --scope project https://api.githubcopilot.com/mcp/
claude mcp add --transport http hubspot --scope user https://mcp.hubspot.com/anthropic
```

Project 스코프의 서버는 처음 사용할 때 확인 프롬프트가 표시되어 악성 저장소가 몰래 MCP 서버를 주입하는 위험을 방지합니다. 확인 기록을 초기화하려면 `claude mcp reset-project-choices` 명령어를 사용합니다.

**환경 변수 확장**을 활용하면 `.mcp.json`을 Git에 안전하게 커밋할 수 있습니다. 설정 구조는 팀 전체가 공유하고, 자격 증명은 각자 관리하는 방식입니다.

```json
{
  "mcpServers": {
    "api-server": {
      "type": "http",
      "url": "${API_BASE_URL:-https://api.example.com}/mcp",
      "headers": {
        "Authorization": "Bearer ${API_KEY}"
      }
    }
  }
}
```

`${VAR}`는 환경 변수를 그대로 참조하고, `${VAR:-default}`는 변수가 설정되지 않았을 때 기본값을 사용합니다. 이 문법은 `command`, `args`, `env`, `url`, `headers`의 다섯 개 필드에서 모두 지원됩니다.

이 밖에도 실용적인 참조 및 상호작용 메커니즘이 있습니다.

- **MCP 리소스 참조**: `@server-name:resource-path` 형식으로 로컬 파일을 참조하듯 MCP 서버가 노출한 리소스를 참조합니다.
- **MCP 프롬프트를 슬래시 명령어로 활용**: 서버가 공개한 프롬프트(Prompt)를 Claude Code의 슬래시 명령어처럼 바로 호출할 수 있습니다.
- **Elicitation(사용자 입력 요청)**: 서버가 작업 실행 도중 사용자에게 추가 입력을 요청할 수 있으며, 폼(Form) 모드와 URL 모드를 지원해 대화형 워크플로우를 구현할 수 있습니다.

### 2.3 인증 및 고급 기능

많은 클라우드 MCP 서버는 인증을 요구하며, Claude Code는 OAuth 2.0을 기본 지원합니다. 자주 쓰이는 세 가지 시나리오는 다음과 같습니다.

```bash
# 콜백 포트 고정(사전 등록된 리디렉션 URI와 일치시키기 위함)
claude mcp add --transport http --callback-port 8080 my-server https://mcp.example.com/mcp

# 클라이언트 ID 사전 설정(서버가 동적 클라이언트 등록을 지원하지 않는 경우)
claude mcp add --transport http --client-id <YOUR_CLIENT_ID> --callback-port 8080 \
  my-server https://mcp.example.com/mcp
```

표준 OAuth 메타데이터 엔드포인트에서 오류가 발생한다면 `.mcp.json`에서 디스커버리 엔드포인트를 직접 덮어쓸 수 있습니다(v2.1.64 이상 필요, URL은 반드시 `https://` 사용).

```json
{
  "mcpServers": {
    "my-server": {
      "type": "http",
      "url": "https://mcp.example.com/mcp",
      "oauth": {
        "authServerMetadataUrl": "https://auth.example.com/.well-known/openid-configuration"
      }
    }
  }
}
```

**`headersHelper` 동적 인증**은 Kerberos, 단기 토큰, 사내 SSO 등 OAuth가 아닌 인증 방식을 해결하기 위한 기능으로, 연결할 때마다 스크립트를 실행해 요청 헤더를 동적으로 생성합니다.

```json
{
  "mcpServers": {
    "internal-api": {
      "type": "http",
      "url": "https://mcp.internal.example.com",
      "headersHelper": "/opt/bin/get-mcp-auth-headers.sh"
    }
  }
}
```

인라인 명령어도 지원합니다: `"headersHelper": "echo '{\"Authorization\": \"Bearer '\"$(get-token)\"'\"}'"`.

**`headersHelper` 요구 사항:**

| 항목 | 설명 |
|---|---|
| 출력 형식 | 문자열 키-값 쌍으로 이루어진 JSON 객체를 출력해야 함 |
| 실행 환경 | 셸(shell)에서 실행되며 타임아웃은 10초 |
| 우선순위 | 동적 헤더가 같은 이름의 정적 `headers` 값을 덮어씀 |
| 실행 시점 | 매 연결 시 실행(세션 시작 및 재연결 시) |

별도의 캐싱 메커니즘이 제공되지 않으므로 토큰 재사용 로직은 스크립트 내부에서 직접 구현해야 합니다.

MCP 출력의 기본 상한은 25,000토큰이며 10,000토큰을 초과하면 경고가 표시됩니다. 이 제한은 `MAX_MCP_OUTPUT_TOKENS` 환경 변수로 조정할 수 있습니다. 또한 `claude mcp serve` 명령어를 실행하면 Claude Code 자체를 MCP 서버로 구동해 다른 애플리케이션에서 호출할 수 있습니다.

### 2.4 도구 검색과 엔터프라이즈 통제

**도구 검색(Tool Search)** 은 여러 MCP 서버를 동시에 연결했을 때 발생하는 컨텍스트 오버플로우 문제를 해결합니다. 도구 설명이 컨텍스트 윈도우의 10%를 초과하면 온디맨드 로딩이 자동으로 활성화되어 실제로 필요한 도구만 컨텍스트에 적재됩니다.

**`ENABLE_TOOL_SEARCH` 설정 값:**

| 값 | 동작 |
|---|---|
| (미설정) | 기본 활성화; `ANTHROPIC_BASE_URL`이 비공식 호스트를 가리킬 경우 비활성화 |
| `true` | 항상 활성화 |
| `auto` | 도구 정의가 컨텍스트의 10%를 초과할 때 활성화 |
| `auto:5` | 사용자 지정 임계값(5%)에서 활성화 |
| `false` | 비활성화하고 모든 도구를 사전에 로드 |

```bash
ENABLE_TOOL_SEARCH=auto:5 claude  # 5% 임계값 사용자 지정
ENABLE_TOOL_SEARCH=false claude   # 완전히 비활성화
```

도구 검색 기능은 Sonnet 4 이상 또는 Opus 4 이상 모델에서만 지원되며, Haiku 모델에서는 사용할 수 없습니다.

**엔터프라이즈 중앙 통제**는 `managed-mcp.json`을 통해 구현합니다. 시스템 디렉터리에 배포해 두면 일반 사용자가 설정을 임의로 수정할 수 없습니다.

| 운영체제 | 배포 경로 |
|---|---|
| macOS | `/Library/Application Support/ClaudeCode/` |
| Linux/WSL | `/etc/claude-code/` |
| Windows | `C:\Program Files\ClaudeCode\` |

```json
{
  "mcpServers": {
    "github": { "type": "http", "url": "https://api.githubcopilot.com/mcp/" },
    "company-internal": {
      "type": "stdio",
      "command": "/usr/local/bin/company-mcp-server",
      "args": ["--config", "/etc/company/mcp-config.json"],
      "env": { "COMPANY_API_URL": "https://internal.company.com" }
    }
  }
}
```

여기에 **Allowlist/Denylist**를 결합하면 세밀한 정책 통제가 가능합니다.

```json
{
  "allowedMcpServers": [
    { "serverName": "github" },
    { "serverCommand": ["npx", "-y", "@modelcontextprotocol/server-filesystem"] },
    { "serverUrl": "https://mcp.company.com/*" }
  ],
  "deniedMcpServers": [
    { "serverName": "dangerous-server" },
    { "serverUrl": "https://*.untrusted.com/*" }
  ]
}
```

**제한 규칙 유형:**

| 규칙 유형 | 매칭 방식 | 적용 대상 서버 |
|---|---|---|
| `serverName` | 설정된 서버 이름으로 매칭 | 모든 유형 |
| `serverCommand` | 명령어와 인자를 정확히 매칭(순서까지 일치해야 함) | Stdio 전용 |
| `serverUrl` | URL 와일드카드 패턴으로 매칭 | 원격(HTTP/SSE) 전용 |

핵심 규칙 두 가지를 기억해 두어야 합니다. 명령어 매칭은 인자의 순서와 개수까지 완벽히 일치해야 하는 정확 매칭(exact match)이며, Denylist가 최우선 순위를 가지므로 Allowlist에 포함된 서버라도 Denylist에 걸리면 즉시 차단됩니다.

---

## 3. hippo의 실전 경험

> 💬 hippo: 실제 업무에서 MCP를 사용하며 쌓은 경험입니다.

### 시나리오 1: 팀 프로젝트에서는 Project 스코프 + 환경 변수 조합 활용

팀 프로젝트에서 가장 권장하는 패턴은 `.mcp.json`에 환경 변수를 사용해 Git에 안전하게 커밋하고, 각 팀원이 로컬에서 본인의 환경 변수만 설정하는 방식입니다.

```bash
# 각자 .zshrc에 설정
export NOTION_API_KEY="secret_xxx"
export SENTRY_AUTH_TOKEN="xxx"
```

```json
{
  "mcpServers": {
    "notion": {
      "type": "http",
      "url": "https://mcp.notion.com/mcp",
      "headers": { "Authorization": "Bearer ${NOTION_API_KEY}" }
    }
  }
}
```

새 팀원이 저장소를 clone한 뒤 환경 변수만 등록하면 별도 설정 없이 즉시 사용할 수 있어 온보딩 비용이 거의 들지 않습니다.

### 시나리오 2: PostgreSQL을 연결해 자연어로 데이터 조회

```bash
claude mcp add --transport stdio db -- npx -y @bytebase/dbhub \
  --dsn "postgresql://readonly:password@localhost:5432/analytics"
```

서버를 등록하고 나면 `"이번 달 총매출은 얼마인가요?"`, `"최근 90일 동안 구매 이력이 없는 고객을 찾아줘"`처럼 자연어로 데이터를 조회할 수 있습니다. 이때 Claude가 실수로 데이터를 변경하지 못하도록 반드시 읽기 전용(readonly) 계정을 사용하는 것을 권장합니다.

### 시나리오 3: `headersHelper`로 사내 SSO 연동

사내 MCP 서버가 SSO 인증을 사용하고 토큰이 1시간마다 만료되는 환경이라면, `headersHelper` 스크립트를 작성해 단기 토큰을 자동으로 발급받게 할 수 있습니다. 연결할 때마다 스크립트가 실행되므로 10초 타임아웃으로도 충분합니다. 다만 매번 SSO 인증 절차를 처음부터 다시 거치면 응답이 느려지므로, 스크립트 내부에서 토큰 캐싱을 직접 처리해 두는 것이 중요합니다.

### 시나리오 4: 도구 검색으로 컨텍스트 오버플로우 해결

프로젝트에 MCP 서버를 8개 연결했더니 도구 설명만으로도 컨텍스트 윈도우가 크게 압박받는 문제가 생겼습니다. `ENABLE_TOOL_SEARCH=auto:5`를 설정해 임계값을 5%로 낮추자 온디맨드 로딩이 동작하면서 컨텍스트 점유율이 눈에 띄게 줄어들었습니다. 단, Haiku 모델에서는 이 기능이 지원되지 않으므로 Sonnet 4 이상 모델을 사용해야 합니다.

---

## 4. 자주 묻는 질문

**Q: HTTP, SSE, Stdio 세 가지 방식 중 무엇을 선택해야 합니까?**

A: 클라우드 서비스(Notion, GitHub, Sentry)는 HTTP, 실시간 서버 푸시가 필요하면 SSE, 로컬 도구(데이터베이스, 파일시스템)는 Stdio를 선택합니다. 판단이 애매할 때는 지원 범위가 가장 넓은 HTTP를 고르는 것이 무난합니다.

**Q: MCP 서버 연결이 실패할 때는 어떻게 점검합니까?**

A: 세 단계로 점검합니다. 먼저 `curl -I <URL>`로 엔드포인트에 접근 가능한지 확인하고, 다음으로 `claude mcp get <name>`으로 설정 상세 내용을 점검한 뒤, 마지막으로 `~/.claude/logs/` 디렉터리 아래의 로그를 확인합니다.

**Q: Claude Code 자체를 MCP 서버로 띄우려면 어떻게 해야 합니까?**

A: `claude mcp serve`를 실행한 뒤, 호출하는 쪽의 설정에 stdio 타입으로 `claude mcp serve`를 지정해 추가하면 됩니다.

---

## 5. 요약

MCP는 표준 프로토콜을 통해 외부 도구와 연결되는 Claude Code의 "초능력 확장 슬롯"입니다. 핵심을 정리하면 세 가지 전송 방식 중 고민될 때는 HTTP를 선택하고, 팀 프로젝트에서는 Project 스코프와 환경 변수를 조합하며, 엔터프라이즈 환경에서는 `managed-mcp.json`과 Allowlist/Denylist로 중앙 통제를 구성하는 것입니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Subagents(서브에이전트)](/ko/2026/03/19/ai-tools/official-docs/sub-agents/)
- 다음 글: [공식 문서 정독: Claude Code 설정](/ko/2026/03/17/ai-tools/official-docs/settings/)

---

*이 글은 [MCP로 Claude Code를 외부 도구와 연결하기](https://code.claude.com/docs/ko/mcp)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-03-31*
