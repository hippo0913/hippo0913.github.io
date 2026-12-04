---
title: "공식 문서 정독: Claude Code 모범 사례"
date: 2026-03-24 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - 워크플로우 및 입문
categories: [AI 도구 시리즈]
series: claude-code
series_index: 6
description: "Claude Code 모범 사례 공식 문서를 정독하고 정리한 글입니다. Context Window 관리라는 핵심 축을 중심으로 검증 주도 개발, 환경 설정(CLAUDE.md, Skills, Hooks, MCP, Plugins), 세션 관리, 비대화형 모드와 병렬 세션, 그리고 흔한 실패 패턴을 피하는 실전 경험을 다룹니다."
cover: /img/covers/claude-workflow.webp
source_url: https://code.claude.com/docs/ko/best-practices
---

> hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다. 모범 사례는 처음부터 끝까지 외워야 하는 '필독서'가 아니라 '빠른 참고서(치트시트)'에 가깝습니다. 먼저 가볍게 훑어본 뒤, 문제가 생겼을 때 다시 찾아보시기 바랍니다.

---

## 1. 모범 사례의 핵심 제약

Claude Code는 **에이전틱 코딩 환경(Agentic Coding Environment)**입니다. 일반 챗봇과 달리 직접 파일을 읽고, 명령어를 실행하며, 코드를 수정하고, 개발자가 지켜보거나 자리를 비운 사이에도 **스스로 문제를 해결**합니다. 이는 개발자의 역할이 '직접 코드를 작성하는 일'에서 '원하는 바를 설명하고 Claude가 수행하도록 이끄는 일'로 바뀐다는 뜻입니다.

하지만 모든 모범 사례를 관통하는 단 하나의 핵심 제약이 있습니다.

**Context Window(컨텍스트 윈도우)는 가장 중요한 자원입니다. 대화 내용, 파일 읽기, 명령어 출력이 모두 토큰을 소모하며, 가득 차면 성능이 저하됩니다.**

Context Window에는 모든 메시지, Claude가 읽은 모든 파일, 실행한 모든 명령어의 출력 등 전체 대화 기록이 담깁니다. 코드베이스를 한 번 탐색하는 것만으로도 수만 토큰이 소모될 수 있습니다. 한계치에 가까워지면 Claude는 초반 지침을 '잊기' 시작하고 더 많은 실수를 저지릅니다. 사실상 거의 모든 모범 사례는 한 문장으로 귀결됩니다. **Context Window를 효율적으로 관리해야 합니다.**

<!-- more -->

---

## 2. Claude가 스스로 검증하게 만들기 + 탐색 후 코딩

### 2.1 검증 주도 개발

Claude가 테스트 실행, 스크린샷 비교, 린트(lint) 검사 등으로 작업 결과를 **스스로 검증**할 수 있을 때 성능이 비약적으로 향상됩니다. 그렇지 않으면 개발자가 유일한 피드백 루프가 되어 모든 오류를 일일이 짚어주어야 합니다.

| 전략 | 개선 전 | 개선 후 |
|------|--------|--------|
| **검증 기준 제시** | "이메일을 검증하는 함수를 구현해 줘" | "`validateEmail` 함수를 작성해 줘. 테스트 케이스: `test@example.com`은 `true`, `invalid`는 `false` 반환. 구현 후 테스트까지 실행해 줘" |
| **UI 시각적 검증** | "대시보드를 더 보기 좋게 만들어 줘" | "[디자인 시안 스크린샷 첨부] 이 디자인대로 구현해 줘. 완료 후 스크린샷을 찍어 시안과 비교하고, 차이점을 정리해 수정해 줘" |
| **근본 원인 해결** | "빌드가 실패했어" | "빌드가 실패했고 오류는 다음과 같아: [에러 로그 첨부]. 오류를 단순히 숨기지 말고 근본 원인을 해결한 뒤 빌드가 성공하는지 검증해 줘" |

**검증 방식 선택**:

| 검증 방식 | 적합한 상황 | 예시 |
|---------|---------|------|
| 테스트 스위트 | 기능 개발, 버그 수정 | `npm test`, `pytest` |
| Linter | 코드 컨벤션 검사 | `eslint`, `prettier --check` |
| 타입 검사 | 정적 타입 언어 | `tsc --noEmit` |
| 스크린샷 비교 | UI 개발 | 자동 스크린샷과 디자인 시안 대조 |
| Shell 명령어 | 범용 검증 | `grep`, `diff`, `curl` |

### 2.2 4단계 워크플로우

Claude에게 곧바로 코드를 작성하라고 지시하면 '엉뚱한 문제를 해결하는' 코드를 만들어내기 쉽습니다. 공식 문서에서는 다음 4단계를 권장합니다.

| 단계 | 동작 | 설명 |
|------|------|------|
| 1. 탐색 | Claude가 코드베이스를 먼저 파악 | 관련 파일을 읽고 기존 패턴을 이해합니다 |
| 2. 계획 | 구현 방안 수립 | Plan Mode(`Shift+Tab`)로 계획 수립과 실행을 분리합니다 |
| 3. 실행 | 계획에 따라 코딩 | 합의된 설계를 실제 코드로 구현합니다 |
| 4. 검증 | 테스트를 실행해 검증 | 변경 사항이 올바르게 동작하는지 확인합니다 |

> hippo: 제가 가장 자주 쓰는 요령은 바로 '계획 먼저 말하기'입니다. 어떻게 구현할지 먼저 설명하게 하고, 확인한 뒤에야 실제 작업을 시작합니다. 이 습관만으로 수많은 재작업을 줄일 수 있습니다.

---

## 3. 프롬프트 기법과 컨텍스트 제공

Claude는 의도를 추론할 수 있지만 독심술을 쓰지는 못합니다. 특정 파일을 명시하고, 제약 조건을 언급하며, 기존 패턴을 가리켜 주면 결과물의 품질이 완전히 달라집니다.

### 3.1 프롬프트 개선 대조표

| 전략 | 개선 전 | 개선 후 |
|------|--------|--------|
| **범위 한정** | "`foo.py`에 테스트 추가해 줘" | "`foo.py`의 테스트를 작성해 줘. 로그아웃된 사용자의 엣지 케이스를 포함하고, mock은 사용하지 마" |
| **출처 지목** | "API가 왜 이렇게 이상하게 생겼지?" | "`ExecutionFactory`의 git 히스토리를 확인해서 현재 API 구조가 어떻게 형성되었는지 요약해 줘" |
| **기존 패턴 참조** | "캘린더 위젯 추가해 줘" | "홈페이지의 `HotDogWidget.php` 구현 방식을 참고해서 같은 패턴으로 캘린더 위젯을 만들어 줘" |
| **증상 구체화** | "로그인 버그 고쳐 줘" | "세션 만료 후 로그인이 실패해. `src/auth/`의 토큰 갱신 로직을 확인하고, 먼저 실패하는 테스트를 작성한 뒤 수정해 줘" |

### 3.2 풍부한 컨텍스트를 제공하는 방법

| 방법 | 설명 | 예시 |
|------|------|------|
| `@`로 파일 참조 | Claude가 지정된 파일을 직접 읽도록 안내 | `@src/auth/login.py` |
| 이미지 붙여넣기 | 디자인 시안이나 스크린샷을 바로 붙여넣기 | 터미널에 복사/드래그 앤 드롭 |
| URL 제공 | 공식 문서 및 API 레퍼런스 전달 | `/permissions`로 도메인 허용 |
| 파이프 데이터 | 파일 내용을 명령어로 바로 전달 | `cat error.log \| claude` |
| Claude가 직접 수집 | Bash, MCP 도구로 직접 조회 | "Bash로 xxx를 가져와 줘" |

**모호한 프롬프트의 의외의 활용법**: Claude가 문제를 어떻게 이해하고 있는지 확인하고 싶을 때는 "이 파일에서 무엇을 개선하겠어?" 같은 열린 질문을 던져 보시기 바랍니다. 미처 생각하지 못했던 개선점을 발견하는 데 도움이 됩니다.

---

## 4. 환경 설정하기

몇 가지 설정만 잘 해두어도 **모든 세션**에서 Claude Code의 효율이 크게 올라갑니다. 투자 대비 효과가 가장 큰 단계입니다.

### 4.1 CLAUDE.md: 영구 컨텍스트 전달 매체

`CLAUDE.md`는 매 대화마다 자동으로 로드되며, Claude에게 '이 프로젝트가 어떻게 돌아가는지' 알려주는 핵심 도구입니다. 핵심 원칙은 **Claude가 코드만 보고 스스로 추론할 수 없는 정보만 담는 것**입니다.

```markdown
# Code style
- Use ES modules (import/export) syntax, not CommonJS (require)
- Destructure imports when possible (eg. import { foo } from 'bar')

# Workflow
- Be sure to typecheck when you're done making a series of code changes
- Prefer running single tests, and not the whole test suite, for performance
```

**포함해야 할 내용 vs 포함하지 말아야 할 내용**:

| 포함해야 할 내용 | 포함하지 말아야 할 내용 |
|---------|---------|
| Claude가 추측하기 어려운 Bash 명령어 | 코드를 읽으면 바로 알 수 있는 내용 |
| 기본값과 다른 코드 스타일 규칙 | 표준 언어 관례 |
| 테스트 지침과 선호하는 테스트 러너 | 상세 API 문서(대신 링크로 대체) |
| 브랜치 네이밍, PR 규칙 등 저장소 에티켓 | 자주 바뀌는 정보 |
| 개발 환경의 특이 사항(필수 환경 변수 등) | 파일별 코드베이스 설명 |

> hippo: `CLAUDE.md`의 모든 줄마다 "이 줄을 지우면 Claude가 실수할까?"라고 자문해 보시기 바랍니다. 아니라면 과감히 지우면 됩니다. 비대해진 `CLAUDE.md`는 오히려 정말 중요한 지침을 묻히게 만듭니다. 저도 예전에 프로젝트 설명을 한 페이지 가득 채워 넣었다가 Claude가 오히려 말을 덜 듣는 일을 겪었습니다.

**배치 위치와 파일 임포트**:

| 위치 | 적용 범위 |
|------|--------|
| `~/.claude/CLAUDE.md` | 사용자 단위, 모든 세션에 적용 |
| `./CLAUDE.md` | 프로젝트 단위, git에 커밋해 팀과 공유 |
| 상위 디렉터리 / 하위 디렉터리 | Monorepo 지원, 하위 디렉터리는 필요 시 로드 |

`@path/to/import` 문법으로 다른 파일을 참조할 수 있습니다.

```markdown
See @README.md for project overview and @package.json for available npm commands.
- Git workflow: @docs/git-instructions.md
- Personal overrides: @~/.claude/my-project-instructions.md
```

### 4.2 Skills: 필요할 때만 로드하는 지식 모듈

Skills는 `CLAUDE.md`와 상호 보완적인 관계입니다. `CLAUDE.md`가 매번 로드되는 반면, Skills는 **필요할 때만 로드**되므로 컨텍스트를 불필요하게 부풀리지 않습니다. 가끔 필요한 도메인 지식이나 재사용 가능한 워크플로우에 적합합니다.

```markdown
# .claude/skills/fix-issue/SKILL.md
---
name: fix-issue
description: Fix a GitHub issue
disable-model-invocation: true
---
Analyze and fix the GitHub issue: $ARGUMENTS.
1. Use `gh issue view` to get the issue details
2. Understand the problem described in the issue
3. Search the codebase for relevant files
4. Implement the necessary changes
5. Write and run tests to verify the fix
6. Create a descriptive commit message
7. Push and create a PR
```

| Skill Front Matter 필드 | 설명 |
|------------------------|------|
| `name` | Skill 이름 |
| `description` | 설명. Claude가 언제 이 Skill을 사용할지 판단하는 기준 |
| `disable-model-invocation` | `true`로 설정하면 모델의 자동 호출 방지 |

### 4.3 Subagents: 독립된 컨텍스트의 조사 전담 에이전트

Subagents는 **독립된 Context Window**에서 실행되므로, 메인 대화를 오염시키지 않고 대규모 코드 조사를 수행할 때 유용합니다. 가장 강력한 컨텍스트 관리 도구 중 하나입니다.

```markdown
# .claude/agents/security-reviewer.md
---
name: security-reviewer
description: Reviews code for security vulnerabilities
tools: Read, Grep, Glob, Bash
model: opus
---
You are a senior security engineer. Review code for:
- Injection vulnerabilities (SQL, XSS, command injection)
- Authentication and authorization flaws
- Secrets or credentials in code
- Insecure data handling
Provide specific line references and suggested fixes.
```

| Subagent Front Matter 필드 | 설명 |
|--------------------------|------|
| `name` | Agent 이름 |
| `description` | 언제 사용할지에 대한 설명 |
| `tools` | 사용 가능한 도구 목록 |
| `model` | 사용할 모델 지정(예: `opus`) |

### 4.4 Hooks, MCP 서버, Plugins 및 권한 설정

**Hooks**를 사용하면 특정 이벤트가 발생할 때 스크립트를 자동으로 실행할 수 있습니다. 예를 들어 파일이 수정될 때마다 자동으로 스크린샷을 찍어 검증하도록 구성할 수 있습니다. `.claude/settings.json`에서 설정하며 `/hooks` 명령어로 현재 구성을 확인할 수 있습니다.

**MCP 서버**(Model Context Protocol, AI가 외부 도구와 연결되도록 돕는 표준 프로토콜)를 연동하면 Claude가 서드파티 API, 데이터베이스 등 외부 리소스를 호출할 수 있습니다.

**Plugins**는 바로 사용할 수 있도록 미리 패키징된 확장 기능을 제공합니다.

**권한 관리의 세 가지 모드**:

| 방식 | 설명 | 적합한 상황 |
|------|------|---------|
| Auto mode | 분류기가 명령어를 검토해 위험한 작업만 차단 | 작업 방향을 신뢰하고 확인 절차를 줄이고 싶을 때 |
| 권한 허용 목록 | 특정 도구를 화이트리스트로 등록 | `npm run lint`, `git commit` |
| 샌드박스 | OS 수준의 격리 환경 제공 | 보안 위험이 높은 환경 |

**빠른 초기화**: `/init`을 실행하면 Claude가 프로젝트를 자동으로 분석해 `CLAUDE.md` 초안을 생성해 줍니다. 새 프로젝트를 시작할 때 가장 좋은 출발점입니다.

### 4.5 CLI 도구

CLI 도구는 외부 서비스와 상호 작용할 때 컨텍스트를 가장 효율적으로 사용하는 수단입니다.

```bash
# GitHub 연동
brew install gh  # Claude는 gh로 issue, PR 생성 및 댓글 조회 방법을 알고 있음

# 익숙하지 않은 도구도 Claude가 스스로 학습하도록 할 수 있음
# "Use 'foo-cli-tool --help' to learn about it, then use it to solve A, B, C."
```

---

## 5. 세션 관리와 자동화 확장

### 5.1 컨텍스트를 능동적으로 관리하기

| 작업 | 설명 |
|------|------|
| `/clear` | 작업이 바뀔 때 Context Window를 완전히 초기화 |
| `/compact <지침>` | 압축 방향을 직접 제어(예: `/compact Focus on the API changes`) |
| `Esc` + `Esc` → Summarize from here | 대화 일부만 요약·압축하고 초반 컨텍스트는 유지 |
| `/btw` | 대화 기록에 남지 않는 빠른 질문 — 컨텍스트를 차지하지 않음 |
| 자동 압축 | 한계에 도달하면 Claude가 중요한 내용을 자동으로 요약 |

**핵심 원칙**: 같은 문제로 Claude를 두 번 이상 수정했다면 이미 컨텍스트가 실패한 시도로 가득 찬 상태입니다. `/clear`로 초기화한 뒤, 지금까지 파악한 내용을 반영한 새 프롬프트로 다시 시작하는 편이 훨씬 빠릅니다.

**압축 동작 커스터마이징** — `CLAUDE.md`에 다음 문장을 추가합니다.

```markdown
When compacting, always preserve the full list of modified files and any test commands
```

### 5.2 Subagents로 코드 조사하기

Claude가 코드베이스를 탐색할 때 수많은 파일을 읽으면 그 내용이 모두 메인 컨텍스트를 소모합니다. 이럴 때는 Subagent에게 조사를 맡깁니다.

```text
Use subagents to investigate how our authentication system handles token
refresh, and whether we have any existing OAuth utilities I should reuse.
```

Subagent가 독립된 컨텍스트에서 조사를 마친 뒤 요약 결과만 돌려주므로 메인 대화의 컨텍스트는 깨끗하게 유지됩니다.

### 5.3 비대화형 모드와 병렬 세션

```bash
# 단발성 쿼리
cat error.log | claude -p "Explain these errors"

# 스크립트 연동을 위한 구조화 출력
claude -p "List all API endpoints" --output-format json

# 자동 권한 모드로 일괄 수정
claude --permission-mode auto -p "fix all lint errors"

# 대화 재개
claude --continue    # 가장 최근 대화 재개
claude --resume      # 최근 대화 목록에서 선택
```

**다중 세션 병렬 전략**:

| 방식 | 설명 |
|------|------|
| 데스크톱 앱 | 여러 로컬 세션을 각기 독립된 worktree로 실행 |
| 웹 버전 | 격리된 VM 환경에서 실행 |
| Writer/Reviewer | 한 세션은 코드를 작성하고 다른 세션이 리뷰 — 새로운 컨텍스트로 더 객관적인 검토 가능 |
| Agent teams | 여러 세션이 작업을 공유하고 팀 리더 역할과 함께 자동 협업 |

> hippo: 저도 블로그 글을 쓸 때 Writer/Reviewer 패턴을 활용합니다. 한 세션에서는 집필을 맡고, 다른 세션에서는 리뷰와 채점을 진행합니다. 리뷰 세션에는 '내가 직접 쓴 글'이라는 편향이 없어 피드백이 훨씬 정확합니다.

---

## 6. 실패 패턴 피하기와 hippo의 실전 경험

### 6.1 5가지 대표 실패 패턴

| 실패 패턴 | 증상 | 해결 방법 |
|---------|------|---------|
| **잡동사니 세션(Kitchen sink session)** | 한 세션에 무관한 작업을 몰아넣어 컨텍스트에 노이즈가 가득함 | 서로 다른 작업 사이에는 `/clear` 실행 |
| **반복적인 수정** | 두 번 고쳐줘도 계속 틀리며 컨텍스트가 실패 기록으로 오염됨 | 두 번 실패하면 즉시 `/clear` 후 더 나은 초기 프롬프트 작성 |
| **비대해진 CLAUDE.md** | 규칙이 너무 많아 Claude가 절반 이상을 무시함 | 과감하게 덜어내고, 이미 잘 지키는 항목은 삭제 |
| **신뢰-검증 격차** | 결과물이 그럴듯해 보이지만 엣지 케이스에서 오동작함 | 테스트, 스크립트, 스크린샷 등 검증 수단을 항상 제공 |
| **무한 탐색** | 범위 제한 없이 '조사해 줘'라고 지시해 파일 수백 개를 읽음 | 조사 범위를 좁게 지정하거나 Subagent 활용 |

### 6.2 hippo의 시행착오 기록

> hippo: 아래는 지어낸 이야기가 아니라 제가 직접 겪은 시행착오입니다.

**시행착오 1: Claude에게 "프로젝트 전체 성능을 최적화해 줘"라고 지시한 경우**

결과적으로 건드리지 말아야 할 곳까지 잔뜩 수정했고, 일부 최적화는 오히려 새로운 버그를 만들어냈습니다.

올바른 접근법 — 한 번에 하나의 함수만 최적화합니다.

```text
src/utils/debounce.ts의 debounce 함수만 최적화해 주세요.
성공 기준: 실행 시간 50% 이상 단축, 기존 테스트 전부 통과.
```

**시행착오 2: 같은 세션에서 계속 수정을 거듭한 경우**

Claude가 실수 -> 내가 수정 지시 -> 또 실수 -> 다시 수정 지시 -> 컨텍스트가 오답 기록으로 가득 참 -> Claude가 점점 더 혼란스러워지는 악순환에 빠졌습니다.

올바른 접근법 — 두 번 수정했는데도 해결되지 않으면 즉시 `/clear`를 실행하고, 방금 얻은 교훈을 반영한 새 프롬프트로 다시 시작합니다.

**시행착오 3: CLAUDE.md에 너무 많은 내용을 넣은 경우**

`CLAUDE.md`에 200줄이 넘는 프로젝트 설명을 적어 넣었더니, 긴 문서 속에서 핵심을 찾지 못해 Claude가 오히려 지침을 잘 따르지 않게 되었습니다.

올바른 접근법 — 50~100줄 이내로 유지하고 Claude가 스스로 추측하기 어려운 정보만 남깁니다. 상세 문서는 그대로 채워 넣지 않고 `@` 임포트 문법으로 참조합니다.

### 6.3 제가 가장 자주 쓰는 팁

| 팁 | 설명 |
|------|------|
| "계획 먼저 말해 줘" | 구현 방식을 먼저 듣고 승인한 뒤 착수해 불필요한 재작업 방지 |
| "리뷰어 역할을 맡아 줘" | 스스로 작성한 코드를 리뷰하게 하면 첫 번째 시도에서 놓친 문제를 자주 발견 |
| "왜 이렇게 작성했어?" | 의사결정 근거를 물으면 코드를 이해하기 쉬워지고 모델 스스로도 판단을 되짚어 봄 |
| Subagent 조사 | 대규모 코드 탐색은 Subagent에게 맡겨 메인 세션 컨텍스트를 깨끗하게 유지 |
| `/btw` 빠른 질문 | 잠깐 궁금한 내용은 `/btw`로 물어 대화 기록 오염 방지 |

---

## 요약

모범 사례의 본질은 **Context Window가 가장 소중한 자원임을 이해하는 것**입니다. 이 제약을 중심으로 다음 다섯 가지를 실천해 보시기 바랍니다.

1. **검증 수단 제공**: 테스트, 린트, 스크린샷 등으로 Claude가 스스로 작업을 검증하게 합니다.
2. **단계별 워크플로우**: 탐색 -> 계획 -> 코딩 -> 검증 순서로 진행합니다.
3. **탄탄한 환경 설정**: 간결하고 핵심만 담은 `CLAUDE.md`, 필요 시 로드되는 Skills, 자동화를 위한 Hooks, 조사 격리를 위한 Subagent를 조합합니다.
4. **능동적인 세션 관리**: 자주 `/clear`하고 `/compact`와 `/btw`로 컨텍스트 소모를 통제합니다.
5. **실패 패턴 차단**: 잡동사니 세션, 반복적인 수정, 비대해진 설정을 발견하면 즉시 교정합니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Claude Code 동작 원리](/ko/2026/03/25/ai-tools/official-docs/how-claude-code-works/)
- 다음 글: [공식 문서 정독: 주요 워크플로우](/ko/2026/03/25/ai-tools/official-docs/common-workflows/)

---

*이 글은 [Best Practices for Claude Code](https://code.claude.com/docs/ko/best-practices)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-03-31*
