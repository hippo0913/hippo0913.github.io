---
title: "공식 문서 정독: Claude Code 웹 버전"
date: 2026-03-11 23:00:00
updated: 2026-03-31 23:00:00
tags:
  - Claude Code
  - MCP 및 도구 통합
categories: [AI 도구 시리즈]
series: claude-code
series_index: 18
description: "Claude Code 웹 버전을 사용하면 브라우저에서 바로 AI 코딩을 실행할 수 있습니다. 클라우드 VM에서 비동기로 작업을 처리하고, 여러 버그 수정을 병렬로 진행하며, diff 뷰로 변경 사항을 검토할 수 있습니다. 터미널과 웹 간 세션 전환도 지원합니다."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/ko/claude-code-on-the-web
---

> hippo: 터미널을 열고 싶지 않으신가요? Claude가 클라우드에서 코드를 실행하길 원하시나요? 여러 작업을 병렬로 처리하고 싶으신가요? Claude Code 웹 버전이 바로 그 해답입니다. 아직 연구 프리뷰 단계이지만 이미 충분히 유용하게 사용할 수 있습니다.

---

## 1. 이 기능은 무엇인가

Claude Code 웹 버전(claude.ai/code)을 사용하면 브라우저나 모바일 기기에서 코딩 작업을 시작할 수 있으며, 작업은 Anthropic이 관리하는 클라우드 가상 머신(VM)에서 비동기로 실행됩니다. 터미널을 열 필요도, 로컬에 무언가를 설치할 필요도 없으며, 심지어 컴퓨터를 꺼도 작업은 계속 실행됩니다.

현재 **연구 프리뷰(Research Preview)** 단계로 Pro, Max, Team, Enterprise 사용자가 이용할 수 있습니다. iOS 및 Android용 Claude 모바일 앱에서도 작업을 시작하고 진행 상황을 모니터링할 수 있습니다.

**활용하기 좋은 5가지 시나리오:**

| 시나리오 | 설명 |
|------|------|
| **질문 답변** | 코드 아키텍처와 기능 구현 방식에 대해 질문 |
| **버그 수정** | 요구사항이 명확하고 빈번한 조정이 필요 없는 작업 |
| **병렬 작업** | 여러 버그 수정을 동시에 처리하며 각 작업은 독립적으로 실행 |
| **원격 저장소** | 로컬에 체크아웃하지 않은 코드베이스 작업 |
| **백엔드 변경** | Claude가 먼저 테스트를 작성한 뒤 테스트를 통과하는 코드를 구현 |

<!-- more -->

---

## 2. 공식 튜토리얼 정독

### 2.1 빠른 시작과 동작 원리

**5단계 빠른 시작**: claude.ai/code 접속 → GitHub 계정 연결 → 저장소에 Claude GitHub App 설치 → 기본 환경 선택 → 코딩 작업 제출. 작업이 완료되면 diff 뷰에서 변경 사항을 검토하고 코멘트로 반복 수정한 뒤, 만족스러우면 PR을 생성합니다.

작업이 시작되면 6단계 파이프라인을 거칩니다. **저장소 클론**(Anthropic 관리 VM으로 클론) → **환경 설정**(설정 스크립트 실행) → **네트워크 설정**(사용자 설정에 따라 접근 제한) → **작업 실행**(Claude가 코드 분석, 수정, 테스트 실행) → **완료 알림** → **결과 푸시**(변경 사항을 브랜치에 푸시).

**Diff 뷰**는 웹 버전의 핵심 강점입니다. Claude가 파일을 수정하면 `+12 -1` 표시기가 나타나며, 클릭 한 번으로 파일별 변경 내역을 검토하고 코멘트로 피드백을 남기며 여러 차례 반복 수정할 수 있습니다. 드래프트 PR을 만들거나 GitHub로 화면을 전환할 필요가 없습니다.

### 2.2 터미널과 웹 세션 전환

웹 버전에서 가장 핵심적인 기능입니다. 세션 전환은 **단방향**으로 동작합니다. 터미널에서 `--remote`로 새 웹 세션을 생성하거나 `/teleport`로 웹 세션을 터미널로 가져올 수는 있지만, 기존 터미널 세션을 웹으로 푸시하는 것은 지원하지 않습니다.

**터미널에서 웹으로(`--remote`):**

```bash
# 클라우드에서 새 세션 시작
claude --remote "Fix the authentication bug in src/auth/login.ts"
```

작업은 클라우드에서 비동기로 실행되므로 그동안 다른 작업을 계속할 수 있습니다. 진행 상황은 `/tasks`로 모니터링합니다.

**여러 작업 병렬 실행** — 각 명령은 독립적인 웹 세션을 생성해 동시에 실행됩니다.

```bash
claude --remote "Fix the flaky test in auth.spec.ts"
claude --remote "Update the API documentation"
claude --remote "Refactor the logger to use structured output"
```

**고급 팁: 로컬에서 먼저 계획을 세우고 원격에서 실행하기**

```bash
# 1단계: 로컬에서 계획 모드 진입
claude --permission-mode plan
# 2단계: 계획이 만족스러우면 클라우드에 실행 위임
claude --remote "Execute the migration plan in docs/migration-plan.md"
```

**웹에서 터미널로(`/teleport`):** 웹 세션은 컴퓨터를 꺼도 계속 실행되며, 직접 이어받아 작업하고 싶을 때 터미널로 불러올 수 있습니다. 다음 4가지 방법을 지원합니다.

```bash
# 방법 1: Claude Code 내부(대화형 선택)
/teleport    # 또는 축약형 /tp

# 방법 2: CLI에서 대화형 선택
claude --teleport

# 방법 3: CLI에서 특정 세션 직접 복원
claude --teleport <session-id>

# 방법 4: /tasks 목록에서 t 키를 눌러 전송
```

**텔레포트(전송)를 위한 4가지 전제 조건:**

| 요구 사항 | 설명 |
|------|------|
| **깨끗한 git 상태** | 작업 디렉터리에 커밋되지 않은 변경 사항이 없어야 함 |
| **동일한 저장소** | 포크(fork)가 아닌 동일한 저장소에서 실행해야 함 |
| **브랜치 사용 가능** | 웹 세션의 브랜치가 원격 저장소에 푸시되어 있어야 함 |
| **동일한 계정** | 동일한 claude.ai 계정으로 인증되어 있어야 함 |

### 2.3 클라우드 환경 및 네트워크 설정

**기본 이미지 사전 설치 구성:**

| 분류 | 항목 |
|------|------|
| **언어** | Python 3.x, Node.js LTS, Ruby 3.1-3.3, Go, Rust, Java, PHP 8.4, C++ |
| **패키지 관리자** | pip/poetry, npm/yarn/pnpm/bun, gem/bundler, cargo, Maven/Gradle |
| **데이터베이스** | PostgreSQL 16, Redis 7.0 |
| **도구** | GCC, Clang, 주요 린터(linter) 및 테스트 프레임워크 |

클라우드 환경에서 `check-tools` 명령을 실행하면 사전 설치된 도구와 언어 버전 전체 목록을 확인할 수 있습니다.

**3가지 네트워크 접근 수준:**

| 수준 | 설명 |
|------|------|
| **제한됨(기본값)** | 허용 목록(화이트리스트)에 등록된 도메인만 접근 허용. npm/PyPI/RubyGems/crates.io 등 주요 패키지 관리자, AWS/GCP/Azure 등 클라우드 플랫폼, Docker/GHCR 등 컨테이너 레지스트리를 포함해 총 200개 이상의 도메인 지원 |
| **인터넷 없음** | 네트워크 접근을 완전히 차단(단, Anthropic API 연결은 유지됨) |
| **전체 허용** | 모든 인터넷 접근 허용 |

**설정 스크립트 vs SessionStart Hooks:**

클라우드 환경을 구성하는 두 가지 경로이며, 둘의 차이를 정확히 이해하는 것이 중요합니다.

| | 설정 스크립트 | SessionStart Hooks |
|---|---------|-------------------|
| **연결 대상** | 클라우드 환경 설정 | 저장소의 `.claude/settings.json` |
| **설정 위치** | 클라우드 환경 UI | 코드 저장소 내부 |
| **실행 시점** | Claude Code 시작 **이전**, 새 세션에서만 실행 | Claude Code 시작 **이후**, 모든 세션(재개된 세션 포함)에서 실행 |
| **적용 범위** | 클라우드 환경 전용 | 로컬과 클라우드 모두에서 트리거됨 |

**설정 스크립트 예시**(Claude Code 시작 전에 실행):

```bash
#!/bin/bash
# gh CLI 설치 — 핵심이 아닌 명령에는 || true 추가
apt update && apt install -y gh
```

**SessionStart Hook 설정**(`.claude/settings.json`에 작성):

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/scripts/install_pkgs.sh"
          }
        ]
      }
    ]
  }
}
```

이에 대응하는 설치 스크립트입니다. `CLAUDE_CODE_REMOTE`로 로컬과 원격 환경을 구분하고, 의존성이 이미 설치되어 있는지 확인합니다.

```bash
#!/bin/bash
# scripts/install_pkgs.sh
if [ "$CLAUDE_CODE_REMOTE" != "true" ]; then exit 0; fi
if [ ! -d "node_modules" ]; then npm install; fi
if [ ! -d ".venv" ]; then pip install -r requirements.txt; fi
exit 0
```

**영구 환경 변수(`CLAUDE_ENV_FILE`):** SessionStart hook에서 `$CLAUDE_ENV_FILE`에 `KEY=value` 형식의 줄을 기록해 두면, 이후 실행되는 모든 Bash 명령에 해당 환경 변수가 자동으로 로드됩니다.

**의존성 관리 시 4가지 제약 사항:** ① Hooks는 로컬과 원격 모두에서 트리거되므로 `CLAUDE_CODE_REMOTE`로 필터링해야 합니다. ② "인터넷 없음" 모드에서는 패키지 설치 명령이 실패합니다. ③ 원격 아웃바운드 트래픽은 보안 프록시를 경유하며, Bun은 알려진 비호환 사례입니다. ④ 세션을 재개할 때를 포함해 매 세션마다 실행되므로, 스크립트에서 의존성이 이미 존재하는지 먼저 확인해야 합니다.

---

## 3. hippo의 실전 경험

> hippo: 실제 사용 과정에서 겪은 시행착오를 정리했습니다.

### 3.1 병렬 작업의 속도 제한

`--remote`를 사용하면 여러 작업을 병렬로 실행할 수 있지만, 모든 작업이 계정의 속도 제한(rate limit)을 공유합니다. 진정한 의미의 "무제한 병렬"은 아닙니다. 직접 5개 작업을 동시에 띄워 본 결과, 뒤에 실행된 작업들은 눈에 띄게 대기열에 머물렀습니다. **권장 사항**: 병렬 작업은 2~3개 정도가 가장 적절한 스위트 스팟(sweet spot)입니다.

### 3.2 설정 스크립트 시행착오

두 가지 핵심 교훈을 얻었습니다.

**첫째**, 설정 스크립트에서 **어느 명령이든 하나라도 실패하면 전체 세션 시작 자체가 차단됩니다**. 필수가 아닌 명령에는 반드시 `|| true`를 붙여야 합니다.

```bash
#!/bin/bash
apt update
apt install -y gh || true        # 설치에 실패하더라도 계속 진행
npm install                       # 핵심 명령이므로 || true 미사용
```

**둘째**, `CLAUDE_CODE_REMOTE` 환경 변수가 매우 중요합니다. 처음에 이 조건문을 넣지 않았더니 로컬에서 Claude Code를 시작할 때마다 의존성 설치가 실행되고 말았습니다. 스크립트 맨 앞에서 반드시 `if [ "$CLAUDE_CODE_REMOTE" != "true" ]; then exit 0; fi`를 확인하시기 바랍니다.

---

## 4. 자주 묻는 질문

**Q: 여러 작업을 병렬로 실행하면 비용이 더 많이 나오나요?**
A: 공유되는 속도 제한을 비율에 따라 나눠 소비하는 방식이며, 선형적으로 추가 과금되지 않습니다. 3개 작업을 병렬로 실행하면 각 작업이 속도 한도의 3분의 1씩을 배분받습니다.

**Q: `--remote`와 `/teleport`의 차이는 무엇인가요?**
A: 방향이 반대입니다. `--remote`는 새 웹 세션을 생성하고(터미널 → 웹), `/teleport`는 기존 웹 세션을 복원합니다(웹 → 터미널). 가져오기(pull)만 가능하며 밀어넣기(push)는 지원하지 않습니다.

**Q: 웹 버전은 GitHub만 지원하나요?**
A: 현재는 그렇습니다. GitLab 등은 아직 지원하지 않습니다.

**Q: 세션을 재개할 때 설정 스크립트가 다시 실행되나요?**
A: 아니요, 설정 스크립트는 새 세션을 생성할 때만 실행됩니다. 반면 SessionStart Hooks는 매 세션마다 실행되며, 이 점이 두 방식의 중요한 차이입니다.

---

## 5. 요약

**Claude Code 웹 버전 = 클라우드 VM 비동기 실행 + 터미널·웹 간 매끄러운 전환 + 병렬 멀티태스킹**입니다. 명확한 버그 수정, 문서 업데이트, 테스트 작성처럼 "Claude에게 맡겨 두고 결과를 확인하는" 작업에 특히 잘 어울립니다.

보안 격리 핵심 사항: 각 세션은 독립된 VM에서 실행되며, 민감한 자격 증명은 샌드박스 내부로 들어가지 않습니다. GitHub 작업은 전용 프록시를 통해 범위가 제한된 자격 증명으로 처리되며, `git push`는 현재 작업 중인 브랜치로만 제한됩니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: JetBrains IDEs](/ko/2026/03/12/ai-tools/official-docs/jetbrains/)
- 다음 글: [공식 문서 정독: 원격 제어(Remote Control)](/ko/2026/03/10/ai-tools/official-docs/remote-control/)

---

*이 글은 [Claude Code on the web](https://code.claude.com/docs/ko/claude-code-on-the-web)을 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-03-31*
