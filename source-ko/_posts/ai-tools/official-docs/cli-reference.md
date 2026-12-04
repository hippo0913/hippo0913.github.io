---
title: "공식 문서 정독: CLI 레퍼런스"
date: 2026-03-04 23:00:00
updated: 2026-04-09 01:00:00
tags:
  - Claude Code
  - Skills 및 Plugins
categories: [AI 도구 시리즈]
series: claude-code
series_index: 25
description: "Claude Code 커맨드라인 도구 전체 레퍼런스입니다. 모든 명령어와 40개 이상의 플래그 사용법, 그리고 CI/CD 연동, Print Mode, 도구 권한 제어의 실전 경험을 정리합니다."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/ko/cli-reference
---

> 💬 hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다.

---

## 1. 이 기능은 무엇인가

CLI(Command Line Interface, 커맨드라인 인터페이스)는 Claude Code의 핵심 진입점입니다. 대화를 시작하고, 단발성 쿼리를 실행하며, CI/CD 스크립트에 연동하고, 계정 인증을 관리하는 모든 작업이 CLI를 통해 이루어집니다.

쉽게 말해 CLI 레퍼런스는 Claude Code의 "명령어 사전"입니다. `claude`를 입력해 대화형 세션에 들어가는 것도, 스크립트에서 `claude -p "query"`를 호출하는 것도, `claude auth login`으로 계정에 로그인하는 것도 모두 CLI 명령입니다. 이 글에서는 공식 문서에 수록된 16개 명령어와 40개 이상의 플래그를 체계적으로 정리해, 필요한 명령을 빠르게 찾아 쓸 수 있도록 안내합니다.

<!-- more -->

---

## 2. 공식 튜토리얼 정독

### 2.1 핵심 명령어 한눈에 보기

공식 문서에서는 세션 관리, 인증, 플러그인, 원격 제어 등 다양한 시나리오를 포괄하는 16개 명령어를 제공합니다.

| 명령어 | 설명 | 예시 |
| --- | --- | --- |
| `claude` | 대화형 세션 시작 | `claude` |
| `claude "query"` | 초기 프롬프트를 지정해 대화형 세션 시작 | `claude "explain this project"` |
| `claude -p "query"` | 비대화형 쿼리 실행 후 종료 | `claude -p "explain this function"` |
| `cat file \| claude -p "query"` | 파이프 입력으로 파일 내용 처리 | `cat logs.txt \| claude -p "explain"` |
| `claude -c` | 현재 디렉터리의 가장 최근 대화 이어가기 | `claude -c` |
| `claude -c -p "query"` | SDK 방식으로 이전 대화 이어가기 | `claude -c -p "Check for type errors"` |
| `claude -r "<session>" "query"` | ID 또는 이름으로 특정 세션 복원 | `claude -r "auth-refactor" "Finish this PR"` |
| `claude update` | 최신 버전으로 업데이트 | `claude update` |
| `claude auth login` | 계정 로그인. `--email`로 이메일 사전 입력, `--sso`로 SSO 인증 강제, `--console`로 Anthropic Console API 사용량 기준 과금 | `claude auth login --console` |
| `claude auth logout` | 계정 로그아웃 | `claude auth logout` |
| `claude auth status` | 인증 상태 출력(JSON). 로그인 상태면 종료 코드 0, 미로그인 상태면 종료 코드 1 반환 | `claude auth status` |
| `claude agents` | 설정된 Subagent 목록 조회 | `claude agents` |
| `claude auto-mode defaults` | 내장 auto mode 분류기 규칙 출력(JSON). `claude auto-mode config`로 settings가 적용된 유효 설정 확인 가능 | `claude auto-mode defaults > rules.json` |
| `claude mcp` | MCP 서버 설정 | MCP 문서 참고 |
| `claude plugin` | 플러그인 관리(별칭 `plugins`) | `claude plugin install xxx@marketplace` |
| `claude remote-control` | 원격 제어 서버 시작, claude.ai에서 제어 | `claude remote-control --name "My Project"` |

**가장 자주 사용하는 다섯 가지 실행 방식은 다음과 같습니다.**

```bash
# 1. 바로 대화형 실행
claude

# 2. 질문과 함께 실행하여 바로 본론 진입
claude "프로젝트 아키텍처를 분석해 줘"

# 3. 비대화형 모드(스크립트용)
claude -p "모든 TypeScript 파일을 나열해 줘"

# 4. 이전 대화 이어가기
claude -c

# 5. 이름으로 특정 세션 복원
claude -r "auth-refactor" "인증 모듈 작업을 마저 완료해 줘"
```

### 2.2 Print Mode(출력 모드)

`-p` / `--print`는 SDK를 통해 쿼리를 실행한 뒤 즉시 종료하는 비대화형 모드의 핵심 플래그이며, 스크립트 자동화와 CI/CD 환경에 적합합니다.

```bash
# 일반 텍스트 출력
claude -p "이 함수를 설명해 줘"

# jq 파싱에 편리한 JSON 출력
claude -p "코드 구조를 분석해 줘" --output-format json

# 실시간 처리에 적합한 스트리밍 JSON 출력
claude -p "코드를 생성해 줘" --output-format stream-json

# 무한 루프 방지를 위한 턴 수 제한
claude -p --max-turns 5 "이 모듈을 리팩터링해 줘"

# 예산 상한 설정(USD)
claude -p --max-budget-usd 2.00 "review this code"
```

**출력 형식 비교:**

| 형식 | 용도 | 특징 |
| --- | --- | --- |
| `text` | 터미널 직접 출력 | 사람이 읽기 쉬운 일반 텍스트 |
| `json` | 프로그램 파싱 | 구조화된 출력으로 `jq`를 이용해 손쉽게 추출 가능 |
| `stream-json` | 실시간 스트리밍 처리 | 생성과 동시에 순차 처리 가능해 긴 출력에 적합 |
| `--json-schema` | JSON Schema 기반 출력 제약 | 출력 형식이 스키마에 엄격히 맞도록 보장(Print Mode 전용) |

### 2.3 시스템 프롬프트 플래그

Claude의 시스템 프롬프트를 제어하는 플래그는 총 4가지이며, "교체(replace)"와 "추가(append)" 두 범주로 나뉩니다.

| 플래그 | 동작 |
| --- | --- |
| `--system-prompt` | 기본 시스템 프롬프트 전체를 교체 |
| `--system-prompt-file` | 파일에서 내용을 불러와 기본 프롬프트를 교체 |
| `--append-system-prompt` | 기본 시스템 프롬프트 끝에 내용 추가 |
| `--append-system-prompt-file` | 파일에서 불러온 내용을 기본 프롬프트 끝에 추가 |

**핵심 규칙:** 이 4가지 플래그는 대화형 모드와 비대화형 모드 모두에서 사용할 수 있습니다. `--system-prompt`와 `--system-prompt-file`은 상호 배타적이며, 추가 플래그는 교체 플래그와 함께 조합할 수 있습니다. 대부분의 상황에서는 추가 플래그만으로도 충분합니다. Claude Code의 내장 기능을 그대로 유지할 수 있기 때문입니다. 시스템 프롬프트 전체를 완전히 직접 통제해야 할 때만 교체 플래그를 사용하는 것이 좋습니다.

```bash
# 사용자 정의 규칙 추가(권장)
claude --append-system-prompt "Always use TypeScript strict mode"

# 파일에서 추가 규칙 불러오기
claude --append-system-prompt-file ./coding-style.txt

# 전체 교체(주의: 내장 기능이 모두 사라짐)
claude --system-prompt "You are a Python expert"
```

### 2.4 도구 권한 제어

`--allowedTools`와 `--disallowedTools`를 사용하면 Claude가 호출할 수 있는 도구를 세밀하게 제어할 수 있습니다.

```bash
# git 작업 사전 허용(확인 프롬프트 생략)
claude --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read"

# 파일 편집 금지(읽기 전용 리뷰 시나리오)
claude --disallowedTools "Edit" "Write"
```

도구 이름은 패턴 매칭을 지원합니다. 예를 들어 `"Bash(git log *)"`는 `git log`로 시작하는 모든 명령어와 일치합니다.

**`--tools`와의 차이점:**

| 플래그 | 효과 |
| --- | --- |
| `--allowedTools` | 지정한 도구를 사전 승인해 확인 프롬프트 없이 실행하되, 다른 도구도 계속 사용 가능 |
| `--disallowedTools` | 지정한 도구를 모델 컨텍스트에서 완전히 제거해 사용 불가 상태로 만듦 |
| `--tools` | 사용 가능한 도구 범위 자체를 제한(`""`는 전체 비활성화, `"default"`는 전체 허용) |

### 2.5 새로 추가된 실용 플래그

공식적으로 최근 추가된 실용적인 플래그 중 주목할 만한 항목을 정리했습니다.

| 플래그 | 설명 | 대표적인 활용 시나리오 |
| --- | --- | --- |
| `--from-pr <PR>` | 특정 GitHub PR과 연결된 세션 복원 | PR 리뷰 시 기존 컨텍스트 복원 |
| `--worktree`, `-w` | 격리된 git worktree에서 세션 시작 | 메인 브랜치를 건드리지 않는 병렬 개발 |
| `--fallback-model` | 기본 모델 과부하 시 대체 모델로 자동 전환 | CI 환경에서 단일 장애점 방지 |
| `--init` | 초기화 Hooks를 실행한 뒤 대화형 모드로 진입 | 프로젝트 최초 설정 |
| `--init-only` | 초기화 Hooks만 실행하고 종료 | CI 사전 준비 단계 |
| `--maintenance` | 유지보수 Hooks를 실행한 뒤 종료 | 정기 정리 작업 |
| `--session-id` | 세션 UUID 직접 지정 | 정밀한 세션 추적 제어 |
| `--mcp-config` | JSON 파일에서 MCP 설정 로드 | CI 환경에 MCP 서버 주입 |
| `--strict-mcp-config` | `--mcp-config`로 지정한 MCP만 사용하고 나머지 설정은 무시 | 보안 격리 환경 |
| `--enable-auto-mode` | auto mode 활성화(Team 요금제 필요) | 복잡한 작업의 자동 실행 |
| `--teammate-mode` | agent team 표시 방식 설정 | 멀티 에이전트 협업 |
| `--plugin-dir` | 지정한 디렉터리에서 플러그인 로드 | 로컬에서 개발 중인 플러그인 테스트 |
| `--permission-prompt-tool` | 권한 확인 프롬프트를 처리할 MCP 도구 지정 | 비대화형 모드의 권한 관리 |
| `--no-session-persistence` | 세션 영속화 비활성화 | 민감한 작업 시 흔적을 남기지 않음 |
| `--bare` | 최소 실행 모드: Hooks, Skills, Plugins, MCP, auto memory, `CLAUDE.md`를 건너뛰고 Bash/파일 읽기/파일 쓰기 도구만 유지하며 `CLAUDE_CODE_SIMPLE` 환경 변수 설정 | 빠른 스크립트 호출 |
| `--effort` | 작업량 수준 설정(`low` / `medium` / `high` / `max`) | 추론 깊이 제어 |
| `--model` | 모델 지정, 별칭(`sonnet` / `opus`) 또는 전체 모델명 지원 | 모델 전환 |
| `--agent` | 실행할 에이전트 지정(settings의 agent 설정 덮어쓰기) | 커스텀 에이전트 실행 |
| `--agents` | JSON으로 Subagent를 동적 정의 | 임시 Subagent 생성 |
| `--remote` | claude.ai에 원격 웹 세션 생성 | 원격 협업 |
| `--teleport` | claude.ai의 웹 세션을 로컬 터미널로 복원 | 원격 작업 이어가기 |
| `--fork-session` | 세션 복원 시 새 세션 ID 생성(`--resume` / `--continue`와 함께 사용) | 세션 분기 |
| `--debug` | 디버그 모드 활성화, 카테고리 필터 지원(예: `"api,mcp"`) | 문제 트러블슈팅 |
| `--debug-file <path>` | 디버그 로그를 지정한 파일에 기록 | 로그 수집 |
| `--chrome` / `--no-chrome` | Chrome 브라우저 연동 활성화/비활성화 | 웹 자동화 |
| `--json-schema` | 출력 형식을 제약할 JSON Schema 지정(Print Mode 전용) | 구조화된 출력 보장 |
| `--tmux` | worktree용 tmux 세션 생성(`--worktree`와 함께 사용 필요) | 병렬 개발 |
| `--settings` | 추가 settings JSON 파일 또는 문자열 로드 | 임시 설정 적용 |
| `--setting-sources` | 불러올 settings 출처 지정(`user` / `project` / `local`) | 설정 격리 |
| `--input-format` | 입력 형식 지정(`text` / `stream-json`), Print Mode 전용 | 프로그램 연동 |
| `--include-hook-events` | 스트리밍 출력에 Hook 라이프사이클 이벤트 포함 | Hook 디버깅 |
| `--disable-slash-commands` | 모든 Skills 및 슬래시 명령 비활성화 | 최소 환경 구성 |
| `--permission-mode` | 시작 시 권한 모드 지정(`default` / `acceptEdits` / `plan` / `auto` / `dontAsk` / `bypassPermissions`) | 세밀한 권한 제어 |
| `--allow-dangerously-skip-permissions` | `bypassPermissions`를 Shift+Tab 순환 목록에 추가하되 기본값으로 활성화하지는 않음 | 안전한 권한 완화 |
| `--betas` | API 요청에 포함할 beta 헤더 지정(API 키 사용자 전용) | 실험적 기능 사용 |
| `--channels` | 수신할 MCP 채널 알림 지정(리서치 프리뷰) | 플러그인 알림 |
| `--ide` | 시작 시 IDE에 자동 연결 | IDE 연동 |

**worktree 격리 개발 예시:**

```bash
# 현재 작업 공간에 영향을 주지 않도록 격리된 worktree에서 실행
claude -w feature-auth

# worktree 위치: <repo>/.claude/worktrees/feature-auth
```

---

## 3. hippo의 실전 경험

> 💬 hippo: 실제 현업과 프로젝트에서 사용하며 겪은 시행착오를 정리했습니다.

### 3.1 CI/CD에서 겪은 세 가지 함정

GitHub Actions에 Claude Code를 연동하면서 세 가지 대표적인 함정에 부딪혔습니다.

**함정 1: 대화형 모드 멈춤 현상.** 스크립트에서 `claude "query"`를 그대로 실행하면 대화형 모드로 진입해 버립니다. CI는 응답 종료를 기다리다 결국 타임아웃으로 실패합니다.

**함정 2: 권한 확인 팝업.** 도구를 실행할 때마다 권한 확인을 요구하는데, CI 환경에는 승인 버튼을 눌러 줄 사람이 없으므로 그대로 멈춰 버립니다.

**함정 3: 출력 파싱의 어려움.** 기본 출력은 사람이 읽기 위한 일반 텍스트라서 스크립트에서 `grep`으로 파싱하면 매우 취약하고 쉽게 깨집니다.

### 3.2 CI 친화적 명령어 템플릿

위 문제를 해결하기 위해 정리한 CI 전용 명령어 템플릿입니다.

```bash
# CI/CD 전용 템플릿
claude -p \
  --output-format json \
  --max-turns 3 \
  --max-budget-usd 5.00 \
  --allowedTools "Bash(git log *)" "Bash(git diff *)" "Read" \
  "코드 품질을 검사하고 JSON 리포트를 출력해 줘"
```

각 옵션의 역할은 다음과 같습니다.
- `-p`: 비대화형 모드로 실행해 작업이 끝나면 즉시 종료하므로 프로세스가 멈추지 않습니다.
- `--output-format json`: JSON 형식으로 출력해 `jq`로 안정적으로 파싱할 수 있습니다.
- `--max-turns 3`: 최대 3턴으로 제한해 AI가 불필요하게 반복 실행하며 토큰을 낭비하는 것을 막습니다.
- `--max-budget-usd 5.00`: 비용 상한을 5달러로 설정해 안전장치를 둡니다.
- `--allowedTools`: 읽기 전용 도구만 사전 승인해 확인 프롬프트를 건너뜁니다.

**더 엄격한 격리가 필요할 때는 bare mode를 사용합니다.**

```bash
# bare mode: hooks, skills, plugins, MCP, auto memory, CLAUDE.md를 건너뛰고 Bash/파일 읽기/파일 쓰기만 유지
claude --bare -p --max-turns 1 "commit message를 생성해 줘"
```

### 3.3 스크립트에서 auth status 활용하기

`claude auth status`의 종료 코드는 스크립트 시작 단계의 사전 점검(preflight check)에 매우 유용합니다.

```bash
#!/bin/bash
# CI 스크립트 시작 시 로그인 상태 확인
if ! claude auth status --text; then
  echo "ERROR: Claude Code에 로그인되어 있지 않습니다. API Key를 설정하세요"
  exit 1
fi

# 로그인 정상, 계속 실행
claude -p "review this PR" --output-format json
```

### 3.4 실전 권장 사항

1. **`--dangerously-skip-permissions`는 Docker나 CI 환경에서만 사용합니다.** 로컬 개발 환경에서는 절대 쓰지 않는 것이 좋습니다. 파일을 실수로 삭제하면 되돌릴 수 없기 때문입니다. 단순히 확인 팝업을 줄이고 싶다면 `--allowedTools`로 필요한 도구만 사전 승인하는 편이 훨씬 안전합니다.
2. **`--bare`로 스크립트 호출 속도를 높입니다.** 자동화 스크립트에서는 Hooks, Plugins, MCP가 필요 없는 경우가 많으므로 `--bare`로 불필요한 로딩을 건너뛰면 시작 속도가 크게 빨라집니다.
3. **`--verbose`는 디버깅에 필수적인 옵션입니다.** 개발 단계에서 함께 지정하면 추론 과정과 도구 호출 세부 내역을 전부 확인할 수 있습니다.
4. **`-n`으로 세션에 이름을 붙입니다.** `claude -n "feature-auth-work"`처럼 이름을 붙여 두는 습관을 들이면, 나중에 `claude -r "feature-auth-work"`로 곧바로 해당 세션을 복원할 수 있습니다.

---

## 4. 자주 묻는 질문

**Q: `claude -c`와 `claude --continue`는 어떤 차이가 있습니까?**
A: 차이는 없습니다. `-c`는 `--continue`의 축약형이며, 둘 다 현재 디렉터리의 가장 최근 대화를 불러옵니다.

**Q: 스크립트에서 구조화된 출력을 받으려면 어떻게 해야 합니까?**
A: `--output-format json`을 `jq`와 함께 사용합니다.

```bash
claude -p "코드를 분석해 줘" --output-format json | jq '.result'
```

**Q: `--dangerously-skip-permissions`와 `--allowedTools` 중 무엇을 써야 합니까?**
A: 우선 `--allowedTools`를 권장합니다. 지정한 도구만 사전 승인하고 나머지 작업은 여전히 확인을 거치기 때문입니다. `--dangerously-skip-permissions`는 모든 권한 검사를 건너뛰므로 Docker 컨테이너나 CI 러너처럼 완전히 격리된 환경에서만 사용해야 합니다.

**Q: CI 환경에서 MCP 설정은 어떻게 주입합니까?**
A: `--mcp-config`로 JSON 설정 파일을 지정하고, `--strict-mcp-config`를 함께 사용해 다른 MCP 설정을 무시하도록 합니다.

```bash
claude -p --mcp-config ./ci-mcp.json --strict-mcp-config "query"
```

**Q: 모델 과부하로 CI가 실패할 때는 어떻게 대응합니까?**
A: `--fallback-model`로 대체 모델을 지정하면 됩니다.

```bash
claude -p --fallback-model sonnet "review this code"
```

**Q: `--effort` 플래그에 제약 사항이 있습니까?**
A: `max` 수준은 Opus 4.6 모델에서만 사용할 수 있습니다. 또한 이 플래그는 현재 세션에만 적용되며 영구 저장되지 않습니다.

**Q: `--enable-auto-mode`를 사용하기 위한 사전 조건은 무엇입니까?**
A: Team, Enterprise 또는 API 요금제가 필요하며, Claude Sonnet 4.6 또는 Opus 4.6 모델을 사용해야 합니다.

**Q: `--remote`와 `--teleport`는 각각 어떤 기능입니까?**
A: `--remote`는 claude.ai에 원격 웹 세션을 생성해 원격 협업에 활용할 수 있는 기능입니다. 반대로 `--teleport`는 claude.ai의 웹 세션을 로컬 터미널로 가져와 작업을 이어갈 수 있게 해 줍니다.

**Q: 스키마에 맞는 구조화된 JSON 출력은 어떻게 얻습니까?**
A: `--json-schema`로 JSON Schema를 지정하면 출력이 해당 형식에 엄격하게 맞도록 보장할 수 있습니다(Print Mode 전용).

```bash
claude -p --json-schema '{"type":"object","properties":{"summary":{"type":"string"}}}' "이 코드를 요약해 줘"
```

---

## 5. 요약

CLI는 Claude Code의 모든 기능을 다루는 만능 진입점입니다. 핵심 명령어와 플래그를 익혀 두면 다음과 같은 작업을 능숙하게 처리할 수 있습니다.
- 효율적인 세션 관리(`-c` 이어가기, `-r` 복원, `-n` 이름 지정, `--fork-session` 분기)
- 자동화 스크립트 연동(`-p` Print Mode, `--bare` 최소 모드, `--output-format json`, `--json-schema` 구조화된 출력)
- 세밀한 권한 제어(`--allowedTools` 사전 승인, `--disallowedTools` 비활성화, `--permission-mode` 권한 모드)
- 안정적인 CI 실행(`--max-turns` 턴 수 제한, `--max-budget-usd` 예산 상한, `--fallback-model` 대체 모델 전환, `--model` 모델 지정)
- 격리 개발(`-w` worktree, `--tmux` tmux 세션, `--strict-mcp-config`)
- 원격 협업(`--remote` 원격 세션, `--teleport` 로컬 이어가기, `--remote-control` 원격 제어)

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: 문제 해결](/ko/2026/03/05/ai-tools/official-docs/troubleshooting/)
- 다음 글: [공식 문서 정독: Claude Code 확장하기](/ko/2026/03/03/ai-tools/official-docs/features-overview/)

---

*이 글은 [CLI 레퍼런스 - Claude Code Docs](https://code.claude.com/docs/ko/cli-reference)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-04-09*
