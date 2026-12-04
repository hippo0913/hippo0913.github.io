---
title: Claude Code CLI 실전 치트시트
date: 2026-04-03 15:33:45
updated: 2026-04-03 15:33:45
tags:
  - Claude Code
  - 워크플로우 및 입문
categories:
  - AI 도구 시리즈
series: claude-code
series_index: 29
description: 8가지 주요 시나리오별로 정리한 Claude Code CLI 명령어 치트시트입니다. 일상 개발, 스크립트 자동화, CI/CD 연동에 바로 복사해 사용할 수 있습니다. 2.1.91 버전 기준입니다.
cover: /img/covers/claude-core.webp
---

> 💬 hippo: 이 글은 시나리오별로 정리한 CLI 명령어 치트시트입니다. 필요한 상황이 생기면 해당 섹션을 바로 찾아 명령어를 복사해 사용할 수 있습니다. 각 플래그의 동작 원리를 체계적으로 이해하려면 [공식 문서 정독: CLI 레퍼런스](/ko/2026/03/04/ai-tools/official-docs/cli-reference/)를 참고하시기 바랍니다. Claude Code **2.1.91** 버전을 기준으로 정리했습니다.

---

<!-- more -->

## 1. 일상 개발: 다섯 가지 실행 방식

터미널을 열고 코딩을 시작할 때 작업 목적에 따라 실행 방식을 선택합니다.

```bash
# 1. 가볍게 대화하며 코드 탐색
claude

# 2. 질문을 들고 시작하여 핵심으로 바로 진입
claude "이 프로젝트의 인증 모듈을 분석해 줘"

# 3. 이전 대화 이어서 진행
claude -c

# 4. 특정 세션 재개 (이전에 -n으로 이름을 지정해 둔 경우)
claude -r "auth-refactor" "인증 모듈 작업을 마저 완료해 줘"

# 5. 간단히 질문하고 바로 종료
claude -p "이 함수는 무슨 역할을 해?"
```

> **활용 팁**: 중요한 세션에는 이름(`-n`)을 붙여두면 나중에 `-r`로 간편하게 복원할 수 있습니다. 예를 들어 `claude -n "auth-refactor"`처럼 실행합니다.

---

## 2. 사고 깊이 제어 및 모델 선택

작업마다 필요한 "추론 강도"가 다릅니다. 간단한 질문에는 빠른 모델로 토큰을 아끼고, 복잡한 의사결정에는 강력한 모델로 품질을 확보합니다.

```bash
# 단순 조회, 빠른 응답
claude -p --effort low "이 변수명이 적절한가?"

# 일상 개발 (기본 레벨)
claude --effort medium

# 복잡한 리팩터링, 깊은 추론
claude --effort high "하위 호환성을 유지하면서 인증 모듈을 리팩터링해 줘"

# 최고 수준의 추론, Opus 최대치로 실행
claude --model opus --effort max "이 마이크로서비스의 분리 방안을 분석해 줘"
```

| effort 레벨 | 적합한 시나리오 | 설명 |
|------------|---------|------|
| `low` | 빠른 질의응답, 네이밍 제안 | 빠르고 토큰 절약 |
| `medium` | 일상 개발 | 기본값 |
| `high` | 리팩터링, 아키텍처 설계 | 깊은 사고 |
| `max` | 핵심 의사결정 | Opus 모델 전용 |

---

## 3. 권한 제어: 확인 팝업 줄이기

로컬 개발 중에 반복되는 권한 확인 팝업으로 흐름이 끊긴다면, 작업 시나리오에 맞는 권한 정책을 선택합니다.

```bash
# 읽기 전용 작업을 사전 허용해 일상 개발 시 확인 팝업 최소화
claude --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" "Glob" "Grep"

# 읽기 전용 리뷰 모드, 파일 편집 금지
claude --disallowedTools "Edit" "Write" "Bash(npm publish *)"

# Plan 모드 — 수정 없이 읽기만 하며 먼저 계획 수립
claude --permission-mode plan

# 완전 자동 (Docker/CI 등 통제된 환경 전용!)
claude --permission-mode bypassPermissions -p "파일 이름 일괄 변경"
```

> **보안 주의**: `bypassPermissions`는 모든 보안 확인 절차를 건너뛰므로, 반드시 샌드박스 환경에서만 사용해야 합니다.

---

## 4. 스크립트 연동: 툴체인에 통합하기

셸 스크립트, Makefile, npm scripts에서 Claude를 호출할 때의 핵심은 `-p` 플래그로 비대화형 출력을 사용하는 것입니다.

```bash
# 파이프 입력 + JSON 출력으로 jq 파싱에 편리
cat error.log | claude -p "근본 원인 분석" --output-format json | jq '.result'

# 턴 수와 예산을 제한해 폭주 방지
claude -p --max-turns 3 --max-budget-usd 1.00 "이 코드를 리뷰해 줘"

# 구조화된 출력, JSON Schema로 형식 강제
claude -p --json-schema '{
  "type": "object",
  "properties": {
    "score": {"type": "number"},
    "issues": {"type": "array", "items": {"type": "string"}}
  },
  "required": ["score", "issues"]
}' "코드 품질 점수를 매겨 줘"

# bare 모드 — hooks/plugins/MCP를 건너뛰어 더 빠르게 시작
claude --bare -p "commit message 생성"
```

| 출력 형식 | 용도 | 설명 |
|---------|------|------|
| `text` | 터미널 출력 | 기본값, 사람이 읽기 편한 형식 |
| `json` | 프로그램 파싱 | 전체 결과 반환, `jq`로 손쉽게 추출 가능 |
| `stream-json` | 실시간 스트리밍 | 생성과 동시에 순차 처리 가능해 긴 출력에 적합 |

---

## 5. CI/CD: 실전 명령어 템플릿

GitHub Actions나 GitLab CI에서 Claude를 실행할 때의 핵심 요건은 무인 실행(비대화형), 안전장치 확보, 재시도 가능성입니다.

```bash
# CI 전용 명령 템플릿 (바로 복사해 사용)
claude -p \
  --output-format json \
  --max-turns 5 \
  --max-budget-usd 5.00 \
  --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" \
  --fallback-model sonnet \
  "코드 품질을 검사하고 JSON 리포트를 출력해 줘"
```

옵션별 설명:
- `-p`: 비대화형 모드로 실행한 뒤 즉시 종료합니다.
- `--output-format json`: CI 환경에서 파싱하기 쉬운 구조화된 출력을 반환합니다.
- `--max-turns 5`: 도구 호출을 최대 5턴으로 제한해 무한 루프를 방지합니다.
- `--max-budget-usd 5.00`: 비용 상한을 5달러로 설정해 과도한 토큰 소모를 차단합니다.
- `--allowedTools`: 읽기 전용 도구를 사전 승인해 확인 프롬프트 없이 실행합니다.
- `--fallback-model sonnet`: Opus 과부하 시 자동으로 Sonnet으로 폴백합니다.

**사전 점검**:

```bash
# 로그인 상태 확인 (종료 코드 0 = 로그인됨)
claude auth status

# 상태 점검 (Health Check)
claude doctor

# CI 환경에 MCP 설정 주입 (엄격 모드, 지정한 설정만 로드)
claude -p --mcp-config ./ci-mcp.json --strict-mcp-config "query"
```

---

## 6. 병렬 개발: Worktree

기능 개발과 긴급 핫픽스처럼 여러 작업을 동시에 진행할 때는 서로 간섭하지 않는 격리된 작업 환경이 필요합니다.

```bash
# 격리된 worktree를 열어 새 기능 개발
claude --worktree feature-auth

# 버그 수정용 worktree 별도 생성
claude --worktree hotfix-123

# 이름을 지정하지 않으면 자동 생성
claude --worktree

# 추가 디렉터리 컨텍스트 포함 (예: 공용 라이브러리)
claude --worktree feature-auth --add-dir ../shared-libs
```

> **주의**: worktree는 독립된 디렉터리로 생성되므로 프로젝트 의존성을 새로 설치해야 합니다.

---

## 7. 동작 커스터마이징: 시스템 프롬프트와 MCP

Claude가 특정 스타일이나 규칙에 따라 작업하도록 지시하거나, 외부 도구와 연결할 때 사용합니다.

```bash
# 코딩 컨벤션 추가 (권장, 내장 기능 유지)
claude --append-system-prompt "Always use TypeScript strict mode"

# 파일에서 팀 컨벤션 로드
claude --append-system-prompt-file ./team-conventions.md

# MCP 설정 파일 지정
claude --mcp-config ./mcp-servers.json

# 엄격 모드: 지정한 MCP만 사용하고 다른 설정은 무시
claude --mcp-config ./mcp.json --strict-mcp-config "query"

# 로컬 플러그인 로드 테스트
claude --plugin-dir ./my-plugin
```

> **추가 vs 교체**: `--append-system-prompt`는 Claude Code의 내장 역량을 그대로 유지하므로 권장합니다. 반면 `--system-prompt`는 전체 시스템 프롬프트를 교체하므로 신중하게 사용해야 합니다.

---

## 8. 디버깅 및 트러블슈팅

명령어가 의도대로 동작하지 않거나 출력 결과가 이상해 내부 동작을 확인해야 할 때 사용합니다.

```bash
# 전체 사고 과정 확인
claude --verbose

# 디버그 모드, 하위 API 통신 확인 (카테고리별 필터링 가능)
claude --debug -p "test"
claude --debug "api,hooks" -p "test"

# 디버그 로그를 파일로 기록
claude --debug-file ./claude-debug.log -p "test"

# 상태 점검 (자동 업데이트, MCP 서버 등 확인)
claude doctor

# 인증 상태 확인
claude auth status
```

| 명령어 | 확인 항목 |
|------|--------|
| `--verbose` | Claude의 전체 사고 과정과 도구 호출 흐름 |
| `--debug` | 저수준 API 요청/응답 및 Hooks 트리거 내역 |
| `claude doctor` | 자동 업데이터 및 MCP 서버 상태 점검 |
| `claude auth status` | 로그인 상태 및 인증 방식 |

---

## 요약

전체 시나리오를 한눈에 보는 요약표입니다.

| 시나리오 | 핵심 명령어 |
|------|---------|
| 일상 개발 | `claude` / `claude -c` / `claude -p` |
| 사고 깊이 제어 | `--effort` / `--model` |
| 권한 제어 | `--allowedTools` / `--permission-mode` |
| 스크립트 연동 | `-p` + `--output-format json` |
| CI/CD | 템플릿 명령어 + `--fallback-model` |
| 병렬 개발 | `--worktree` |
| 동작 커스터마이징 | `--append-system-prompt` / `--mcp-config` |
| 디버깅 및 트러블슈팅 | `--verbose` / `--debug` / `claude doctor` |

각 플래그의 동작 원리와 전체 목록은 [공식 문서 정독: CLI 레퍼런스](/ko/2026/03/04/ai-tools/official-docs/cli-reference/)에서 확인할 수 있습니다.

---

*Claude Code 2.1.91 버전을 기준으로 정리했습니다.*

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Scheduled Tasks - 예약 일정에 따라 프롬프트 실행하기](/ko/2026/03/27/ai-tools/official-docs/scheduled-tasks/)
- 다음 글: [Claude Code Hooks 실전: 작업 완료 자동 알림 구축하기](/ko/2026/03/25/ai-tools/claude-code-hooks-practice/)
