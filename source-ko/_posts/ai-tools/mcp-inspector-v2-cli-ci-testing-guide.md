---
title: "MCP Inspector v2 CLI 검증·부하"
date: 2026-12-27 23:25:00
updated: 2026-12-27 23:25:00
tags:
  - MCP 및 도구 통합
  - 엔지니어링 실전
  - Hooks와 자동화
categories:
  - AI 도구 시리즈
description: "MCP Inspector v2.21.0 실측: --cli stdio/HTTP 스모크, --strict 검증, --load 부하 테스트와 mcpdo 재사용, 종료 코드."
cover: /img/ai-tools/mcp-inspector-cli-ci-cover.webp
---

MCP Server를 작성한 뒤 가장 번거로운 작업은 코드 한 줄을 고칠 때마다 Claude Code나 Antigravity를 재시작하고 수동 대화로 도구가 정상 동작하는지 확인하는 과정입니다. `@modelcontextprotocol/inspector`의 구버전 v1 라인은 2027년 1월 1일 지원이 종료됩니다. 2026년 12월 말 출시된 `v2.21.0`은 Web UI, 헤드리스 `--cli`, 터미널 `--tui`, 연결 재사용 도구 `mcpdo`를 단일 패키지로 통합해 로컬 회귀 테스트와 CI 게이트에 바로 연결할 수 있습니다.

이 글은 실제 환경(Ubuntu Linux 6.8, Node `v22.24.0`, `@modelcontextprotocol/inspector@2.21.0`, `@modelcontextprotocol/server@2.6.0`, `@modelcontextprotocol/node@2.1.3`)에서 검증한 결과를 바탕으로 v1 마이그레이션 차이, stdio 및 Streamable HTTP 스모크 테스트, `--strict` 스키마 검사, `--load` 지연 시간 부하 테스트, 그리고 `mcpdo`의 실제 한계를 정리합니다.

<!-- more -->

---

## 1. v1 지원 종료 임박, v2.21.0의 핵심 변경 사항

구버전 v1은 여러 하위 패키지로 나뉘어 있었으며, 마지막 보안 패치는 `v1-latest` 태그로 2027년 1월 1일까지만 유지됩니다. 기존 v1 디버깅 명령이나 CI 스크립트를 `v2.21.0`으로 올리기 전에 다음 변화를 먼저 점검해야 합니다.

| 항목 | 구버전 v1 | 신버전 v2.21.0(실측) |
| :--- | :--- | :--- |
| 패키지와 진입점 | 하위 패키지 분리, Web UI 중심 | 단일 `@modelcontextprotocol/inspector`에 `--web` / `--cli` / `--tui` 및 `mcpdo` 통합 |
| Node 버전 요구 사항 | 비교적 느슨함 | `^22.23.4 \|\| ^24.22.1 \|\| >=26.12.1` 엄격 요구 |
| 도구 오류 종료 코드 | `isError: true`여도 종종 `0` 반환 | 오류 유형별 비제로 종료 코드 반환(도구 오류 `5`, 인증 오류 `3` 등) |
| 설정 파일 역할 | `--config` 읽기·쓰기 혼용 | `--config`는 읽기 전용, 쓰기 가능한 카탈로그는 `--catalog`(기본 `~/.mcp-inspector/mcp.json`) |
| 인증 환경 변수 | `MCP_PROXY_AUTH_TOKEN` | `MCP_INSPECTOR_API_TOKEN`으로 변경(Web/API 인증용, 구 이름은 호환 폴백만 유지) |
| 자동화 신규 기능 | 기본 RPC 호출만 지원 | `--strict` 스키마 이식성 게이트, `--load` 부하 엔진, `--server-card`(SEP-2127) |

기존 파이프라인이 가장 자주 깨지는 지점은 두 가지입니다. 첫째, 종료 코드가 엄격해졌습니다. 예전에는 도구가 `isError: true`를 반환해도 `jq`로 JSON을 파싱하지 않으면 CI가 통과한 것처럼 보였지만, v2는 즉시 종료 코드 `5`로 실패 처리합니다. 둘째, `--config`와 `--catalog`가 분리되었습니다. CI에서 저장소에 포함된 `mcp.json`을 읽을 때는 `--config`를 쓰면 파일이 없을 때 즉시 실패하고 디스크에 상태를 덮어쓰지 않아 안전합니다.

---

## 2. Stdio 및 Streamable HTTP 스모크 테스트 실측

직접 만든 MCP Server를 클라이언트에 연결하기 전에([Google Antigravity MCP와 MCP Apps 실전](/ko/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)이나 [공식 문서 정독: MCP로 Claude Code에 도구 연결](/ko/2026/03/18/ai-tools/official-docs/mcp/)을 적용하기 앞 단계에서) `--cli`로 핸드셰이크, 인자 타입, 에러 경로를 먼저 점검하면 원인 파악이 훨씬 빠릅니다.

### 1. 로컬 Stdio: 자동 타입 추론과 종료 코드 검증

필수 문법 규칙부터 짚고 넘어가야 합니다. 모드 플래그(`--cli`, `--web`, `--tui`)는 반드시 `mcp-inspector` 바로 뒤에 와야 하며, 대상 명령과 옵션은 그 뒤에 배치합니다.

실측에서는 `@modelcontextprotocol/server@2.6.0`으로 최소 stdio Server를 구성해 두 도구를 노출했습니다. 문자열 `zip`과 불리언 `includeMeta`를 받는 `lookup_zip`, 그리고 0으로 나눌 때 `isError: true`를 반환하는 `divide`입니다. 실제 프로젝트에서는 `./stdio-server.mjs`를 본인 서버 진입점으로 바꾸면 됩니다.

```bash
# 1. 도구 목록 조회(--quiet로 배너와 서버 stderr를 숨겨 파이프 파싱 안정화)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/list --format json --quiet

# 2. inputSchema 기준 자동 타입 유지: 00501은 문자열 유지, true는 boolean으로 파싱
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=00501 --tool-arg includeMeta=true \
  --format json --quiet

# 3. key=value 변환 없이 원본 JSON 전달 시 --tool-args-json 사용(--tool-arg와 상호 배타)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name lookup_zip \
  --tool-args-json '{"zip":"00501","includeMeta":false}' \
  --format json --quiet
```

두 번째 명령의 실제 출력은 다음과 같습니다. 선행 0이 붙은 우편번호가 문자열로 그대로 유지되고 불리언 필드도 정확히 `boolean`으로 전달됩니다.

```json
{"result":{"content":[{"type":"text","text":"{\"zip\":\"00501\",\"zipType\":\"string\",\"includeMeta\":true,\"includeMetaType\":\"boolean\"}"}]}}
```

이어서 `divide(10, 0)`을 호출하면 stdout에는 도구 응답이 출력되고 stderr에는 구조화된 오류 메시지가 찍히며 종료 코드 `5`로 종료됩니다.

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./stdio-server.mjs \
  --method tools/call --tool-name divide \
  --tool-arg a=10 --tool-arg b=0 --format json --quiet
echo "EXIT=$?"
```

```text
{"result":{"content":[{"type":"text","text":"Division by zero is not allowed"}],"isError":true}}
{"error":{"code":"tool_is_error","message":"Tool 'divide' returned isError:true."}}
EXIT=5
```

실행 명령을 스크립트에 하드코딩하고 싶지 않다면 읽기 전용 `ci-mcp.json`(표준 `mcpServers` 형식)을 두고 `--config ./ci-mcp.json --server local-stdio`로 지정할 수 있습니다(실측 `EXIT=0`).

```json
{
  "mcpServers": {
    "local-stdio": {
      "command": "node",
      "args": ["stdio-server.mjs"]
    }
  }
}
```

### 2. 원격 Streamable HTTP: 전송 자동 감지와 비대화형 인증

`v2.21.0`은 URL 경로를 보고 전송 방식을 자동 감지합니다. 경로가 `/mcp`로 끝나면 `http`(Streamable HTTP), `/sse`는 `sse`, 일반 명령은 `stdio`로 처리되며 비표준 경로일 때만 `--transport http`를 명시합니다.

`@modelcontextprotocol/node@2.1.3`의 `NodeStreamableHTTPServerTransport`(`sessionIdGenerator: undefined`로 무상태 모드 설정)를 사용해 `http://127.0.0.1:18765/mcp`에서 `X-API-Key` 인증을 요구하는 서버를 띄우고 자격 증명 유무를 테스트했습니다.

```bash
# 1. 자격 증명 누락 + --stored-auth-only(CI가 대화형 OAuth 로그인에서 멈추는 현상 방지)
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --method tools/list --stored-auth-only --format json --quiet
echo "EXIT=$?"

# 2. --header로 인증 키를 전달해 도구 호출
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip \
  --tool-arg zip=10001 --tool-arg includeMeta=true \
  --format json --quiet
echo "EXIT=$?"
```

`X-API-Key`를 빼면 즉시 `{"error":{"code":"auth_required","message":"Error POSTing to endpoint: {\"error\":\"Unauthorized\"}"}}`와 함께 종료 코드 `3`을 반환하고, `--header`를 넣으면 `0`으로 통과합니다. 열리지 않은 포트 `http://127.0.0.1:19999/mcp`에 `--connect-timeout 1500`으로 요청하면 `{"error":{"code":"unreachable","message":"fetch failed","cause":"connect ECONNREFUSED 127.0.0.1:19999"}}`를 출력하고 종료 코드 `4`를 반환합니다.

---

## 3. `--strict`로 클라이언트 간 스키마 호환성 함정 차단하기

자체 MCP Server 개발 시 자주 겪는 문제가 있습니다. Claude Code에서는 정상 등록되던 도구가 Gemini처럼 단일 `type` OpenAPI 하위 집합을 쓰는 클라이언트로 넘어가면 등록이 거부되거나 제약 조건이 조용히 무시되는 경우입니다.

`v2.21.0`은 `--method tools/list`에 `--strict` 옵션을 제공해 모든 도구의 `inputSchema` 이식성을 검사합니다. 비호환 스키마 두 가지를 테스트 서버에 넣어 실행하자 하나는 Warning, 하나는 즉시 차단되었습니다.

1. **배열 타입 유니온(Warning, 종료 코드 `0`)**: Zod에서 `z.union([z.string(), z.number()])`을 쓰면 `"type": ["string", "number"]`로 직렬화됩니다. `--strict` 실행 시 stderr에 명확한 경고가 출력됩니다.

```text
Warning: tool "bad_filter"
  Path: inputSchema.properties.filter
  Issue: `type` is an array (["string","number"]). This is legal JSON Schema, and some model providers recommend it for nullable fields, but it is less portable: a client that maps tool schemas onto a single-`type` dialect (such as the OpenAPI subset used for Gemini function declarations) may reject the tool or drop the constraint.
  Suggestion: Split it into `anyOf` branches, each with a single `type` — `{"anyOf": [{"type": "string"}, {"type": "number"}]}`.

0 errors, 1 warning across 1 tool.
```

2. **단독 불리언 스키마(Error, 종료 코드 `6`)**: 수동 작성한 JSON Schema에서 임의 필드를 `"payload": true`로 적는 경우입니다. `fromJsonSchema`로 등록해 실행합니다.

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  node ./bad-schema-server.mjs \
  --method tools/list --strict --format json --quiet
echo "STRICT_EXIT=$?"
```

실측 결과 stdout JSON에 `schemaFindings` 배열이 포함되고 stderr에 경로와 수정 제안이 출력되며 **종료 코드 `6`**으로 즉시 중단됩니다.

```text
Error: tool "broken_payload"
  Path: inputSchema.properties.payload
  Issue: Bare `true` used where a schema object is expected.
  Suggestion: Declare what the value actually is — e.g. `{"type": "object", "additionalProperties": true}` for a free-form object. That is a deliberate change of contract, not an equivalent rewrite: `true` accepts any JSON value at all.

1 error, 0 warnings across 1 tool.
{"error":{"code":"schema_unportable","message":"1 tool schema portability error found (--strict)."}}
STRICT_EXIT=6
```

PR 검증에 `--method tools/list --strict`를 넣어 두면 특정 모델 클라이언트에서만 깨지는 스키마를 병합 전에 걸러낼 수 있습니다.

---

## 4. `--load` 한 줄로 동시성 부하 테스트와 기준선 회귀 게이트 구축

많은 팀이 MCP Server 배포 전 동시성 테스트를 생략했다가, 여러 Agent 세션이 동시에 호출할 때 커넥션 풀 고갈이나 지연 스파이크를 뒤늦게 마주합니다. k6 등으로 JSON-RPC 핸드셰이크를 따로 짤 필요 없이 `v2.21.0`의 `--cli`에 부하 테스트 엔진이 내장되어 있습니다.

앞선 로컬 무상태 Streamable HTTP 서버에 동시성 8, 총 200회 요청을 보내 `./baseline.json`을 저장하면서 `p99 <= 200ms`, 오류율 `0` 기준을 검증합니다.

```bash
MCP_INSPECTOR_SECRET_STORE=memory \
  npx --yes @modelcontextprotocol/inspector@2.21.0 --cli \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --method tools/call --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 \
  --format json --quiet > ./baseline.json
```

로컬 실측 지표는 다음과 같습니다(`EXIT=0`, 핵심 지표 발췌).

```json
{
  "result": {
    "tool": "lookup_zip",
    "concurrency": 8,
    "requestLimit": 200,
    "requests": 200,
    "ok": 200,
    "toolErrors": 0,
    "errors": 0,
    "errorRate": 0,
    "elapsedMs": 490.27,
    "throughput": 407.94,
    "okThroughput": 407.94,
    "latencyMs": {
      "min": 12.48,
      "mean": 19.18,
      "p50": 16.82,
      "p90": 29.25,
      "p95": 30.92,
      "p99": 49.79,
      "p999": 51.98,
      "max": 51.98
    }
  }
}
```

이어서 두 가지 게이트 동작을 확인했습니다. `--load-max-p99`를 의도적으로 `0.01`로 낮추면 stderr에 초과 오류를 출력하고 종료 코드 `10`으로 중단됩니다.

```text
{"error":{"code":"load_p99_exceeded","message":"Load threshold exceeded: p99 latency 27.53ms is above --load-max-p99 0.01ms."}}
EXIT=10
```

`--load-baseline ./baseline.json --load-max-regression 50`을 넘기면(도구, 동시성, 요청 수 등 실행 형태가 기준선과 다르면 종료 코드 `1`) stderr에 항목별 변화율이 출력됩니다.

```text
Baseline ./baseline.json: p50 16.82ms -> 18.77ms (+11.59% worse), p99 49.79ms -> 47.01ms (-5.58% worse), error rate 0% -> 0% (0 pts worse), ok throughput 407.94/s -> 377.68/s (+7.42% worse)
EXIT=0
```

도구가 여러 개인 서버는 `--load-scenario <file>`로 `tools/call`, `resources/read`, `prompts/get`을 가중치 혼합 호출할 수 있고, `--load-churn`으로 빈번한 연결·해제 시 핸드셰이크 비용도 측정할 수 있습니다.

---

## 5. CI 종료 코드 요약표와 바로 쓰는 게이트 스크립트

`v2.21.0` CLI 소스 상수와 대조해 정리한 종료 코드 표입니다('실측' 표시는 위에서 직접 재현한 항목입니다).

| 종료 코드 | 상수명 | 발생 조건 |
| :--- | :--- | :--- |
| `0` | `OK` | 호출·검증·부하 테스트 모두 통과(실측) |
| `1` | `USAGE` | 인자 오류, 알 수 없는 옵션, 기준선 불일치 또는 예기치 않은 오류(실측) |
| `2` | `NO_APP` | `--app-info` 조회 결과 해당 도구에 MCP App UI 없음 |
| `3` | `AUTH_REQUIRED` | `--stored-auth-only` 사용 시 서버 401 또는 인증 필요(실측) |
| `4` | `UNREACHABLE` | DNS 실패, 연결 거부 또는 `--connect-timeout` 초과(실측) |
| `5` | `TOOL_ERROR` | 도구가 `isError: true` 반환 또는 도구 이름 없음(실측) |
| `6` | `SCHEMA_UNPORTABLE` | `--method tools/list --strict`에서 Error 등급 스키마 비호환 발견(실측) |
| `7` / `8` / `9` / `13` | `SKILL_*` | SEP-2640 `--verify` 실패, 미완료, 다이제스트 누락(`9`는 `--require-digests` 필요) 또는 빈 카탈로그 |
| `10` | `LOAD_THRESHOLD_EXCEEDED` | `--load`의 p50/p95/p99, 오류율, 처리량 또는 회귀 한도 초과(실측) |
| `11` | `RATE_LIMITED` | 서버 요청 속도 제한 |
| `12` | `FETCH_REFUSED` | 내장 SSRF 가드(`fetch_refused`)가 사설 IP 또는 특수 IPv6 차단 |
| `14` | `SERVER_EXITED` | stdio 자식 프로세스 비정상 종료 |
| `15` | `SERVER_CARD_CHECK_FAILED` | `--server-card`(SEP-2127) 검증 실패 |

[하나의 규칙으로 듀얼 도구 구동: AGENTS.md, Skills, MCP 크로스 도구 재사용 아키텍처](/ko/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)의 CI 표류 방지 방식과 맞춰 아래 스크립트를 GitHub Actions에 연결하면 스키마 검사, 스모크 테스트, 지연 기준을 한 번에 게이트화할 수 있습니다.

```bash
#!/usr/bin/env bash
set -euo pipefail

# 인증이 필요한 Streamable HTTP 서버용; stdio 서버는 --header를 빼고 TARGET=("$@") 사용
TARGET="${1:?Usage: $0 <mcp-http-url>}"
: "${MCP_API_KEY:?MCP_API_KEY is required}"

export MCP_INSPECTOR_SECRET_STORE=memory
INSPECTOR=(npx --yes @modelcontextprotocol/inspector@2.21.0 --cli)

# 1. 크로스 클라이언트 스키마 호환성 게이트(Error 발견 시 종료 코드 6)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/list --strict --format json --quiet >/dev/null

# 2. 핵심 도구 스모크 테스트(isError:true 반환 시 종료 코드 5)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=00501 --format json --quiet >/dev/null

# 3. 경량 동시성·p99 부하 게이트(임계치 초과 시 종료 코드 10)
"${INSPECTOR[@]}" "${TARGET}" \
  --header "X-API-Key: ${MCP_API_KEY}" \
  --stored-auth-only --method tools/call \
  --tool-name lookup_zip --tool-arg zip=10001 \
  --load --load-concurrency 8 --load-requests 200 \
  --load-max-p99 200 --load-max-error-rate 0 --format json --quiet
```

---

## 6. 실험적 연결 재사용 CLI `mcpdo`와 실측으로 확인한 4가지 한계

단발성 `--cli` 외에도 `v2.21.0` 패키지에는 실험적 도구 `mcpdo`가 함께 들어 있습니다. 백그라운드 로컬 데몬이 연결을 유지하므로 한 번 `connect`한 뒤 여러 명령을 연속 실행해도 매번 서버 프로세스를 다시 띄우지 않습니다.

터미널이나 스크립트에서 쓰려면 먼저 전역 설치하거나 로컬 `./node_modules/.bin`을 `PATH`에 추가합니다(전역 설치 없이 쓰려면 `npx`를 감싼 셸 함수를 정의). 이후 `eval "$(mcpdo private)"`로 현재 셸에 격리된 전용 데몬을 띄우고, 종료 누락을 막기 위해 `--idle-timeout`을 붙여 두는 편이 안전합니다.

```bash
# 방법 A: 전역 설치(로컬 설치 시 export PATH="./node_modules/.bin:$PATH")
npm install -g @modelcontextprotocol/inspector@2.21.0

# 현재 셸 격리 데몬 시작(MCPDO_DAEMON_DIR과 MCPDO_DAEMON_TOKEN만 export)
eval "$(mcpdo private)"

# 연결 별칭은 전역 옵션 --connection 사용(축약 --conn; --name이나 --as 없음)
mcpdo --connection demo-http connect \
  http://127.0.0.1:18765/mcp \
  --header "X-API-Key: demo-token-2026" \
  --idle-timeout 60s --format json

# 연결 재사용 호출(key:=value도 inputSchema 기준 자동 타입 추론)
mcpdo @demo-http tools/list --format json
mcpdo @demo-http tools/call lookup_zip zip:=00501 includeMeta:=true --format json

# 연결 해제 및 전용 데몬 종료
mcpdo disconnect demo-http --plain
mcpdo daemon stop --plain
```

헤드리스 Ubuntu 환경에서 전체 흐름을 돌려보며 확인한 4가지 실전 한계와 함정은 다음과 같습니다.

1. **`mcpdo`를 밀리초 단위 RPC 클라이언트로 오해하지 마세요**: 로컬 설치 바이너리를 직접 호출해(`npx` 오버헤드 제외) 경량 Node HTTP 서버에 연결했을 때 `mcpdo @demo-http tools/call`은 약 `510ms`, 콜드 스타트 `--cli`는 약 `771ms`였습니다. 호출할 때마다 Node CLI 프로세스를 띄워 데몬과 통신하기 때문에 경량 서버에서는 차이가 크지 않습니다. `mcpdo`가 진짜 빛을 발하는 곳은 Python·Docker·DB 풀 워밍업에 2~5초씩 걸리는 무거운 stdio 서버([MCP 지연 로딩 프록시와 Chrome 세션 탭 그룹 실전](/ko/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)에서 다루는 유형)나 리소스 구독·Elicitation 상태를 유지해야 하는 디버깅 세션입니다.
2. **헤드리스 Linux에서 `memory` 저장소는 `mcpdo`의 OAuth와 충돌합니다**: `libsecret`이나 GNOME Keyring이 없는 SSH 서버·컨테이너에서는 Inspector가 OAuth 토큰과 stdio `env`를 평문 `~/.mcp-inspector/secrets.json`(권한 `0600`)에 저장합니다. 단발 `--cli` CI에서는 `MCP_INSPECTOR_SECRET_STORE=memory`가 가장 깔끔하지만, `mcpdo`에서 `memory`를 쓰면 경고가 뜹니다. 데몬과 OAuth 로그인 헬퍼가 별도 프로세스로 동작해 메모리 토큰을 공유할 수 없고 갱신이 실패하기 때문입니다. 헤드리스 환경에서 OAuth를 유지하려면 `file` 모드에 `MCP_INSPECTOR_SECRET_KEY_FILE`(AES-256-GCM 암호화)을 조합하거나 `keyring` 서비스를 구성해야 합니다.
3. **정적 헤더는 시크릿 저장소로 자동 분리되지 않습니다**: OAuth 토큰과 stdio `env`는 저장소로 분리되지만, `mcp.json`에 직접 적은 정적 `headers`(예: 평문 `X-API-Key`)는 파일에 그대로 남습니다. CI에서는 항상 환경 변수를 `--header`로 주입하고 실제 토큰이 담긴 설정 파일은 Git에 커밋하지 마세요.
4. **Node 엔진 하한과 `mcpdo connect` 옵션 이름 주의**: `v2.21.0`의 `engines.node`는 `^22.23.4 || ^24.22.1 || >=26.12.1`을 요구하므로 Ubuntu 기본 구버전 Node에서는 바로 실패합니다. 또한 연결 별칭 지정은 `--connection <name>`(축약 `--conn`)만 지원하며 `--name`이나 `--as`를 넣으면 `unknown option` 오류가 납니다. `--`로 서버 인자를 넘기는 stdio 대상에 연결할 때는 `--connection`을 `--` 앞에 두어야 합니다.

가끔 응답만 눈으로 확인할 때는 Web UI로도 충분합니다. 하지만 팀 단위로 MCP Server를 지속적으로 수정·배포한다면 `--cli`의 `--strict`, 스모크 테스트, `--load`를 CI에 붙여 두는 편이 수정할 때마다 Agent와 수동 대화로 확인하는 것보다 훨씬 안정적입니다.
