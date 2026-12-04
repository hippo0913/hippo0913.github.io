---
title: "공식 문서 정독: 주요 워크플로우"
date: 2026-03-25 10:00:00
updated: 2026-04-09 01:30:00
tags:
  - Claude Code
  - 워크플로우 및 입문
categories: [AI 도구 시리즈]
series: claude-code
series_index: 7
description: "Claude Code 공식 문서 '주요 워크플로우(Common Workflows)' 정독 가이드입니다. 새 코드베이스 파악, Plan Mode, Thinking Mode, Git Worktrees 병렬 개발, 커스텀 슬래시 명령어 등 12가지 일상 개발 시나리오의 실전 활용법을 다룹니다."
cover: /img/covers/claude-workflow.webp
source_url: https://code.claude.com/docs/ko/common-workflows
---

> 💬 hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다. Common Workflows는 제가 가장 자주 펼쳐 보는 문서입니다. "이 작업을 Claude에게 어떻게 시켜야 할지 모르겠다" 싶을 때 해답이 대부분 여기에 들어 있습니다.

---

## 1. 이 기능은 무엇인가

Common Workflows(주요 워크플로우)는 Anthropic이 공식적으로 정리한 Claude Code 일상 활용 가이드로, "낯선 프로젝트를 막 인수인계받은 상황"부터 "Claude를 CI 파이프라인에 통합하는 작업"까지 총 16가지 개발 시나리오를 포괄합니다.

핵심적으로 이 문서는 **실제 개발 현장에서 Claude Code의 효율을 어떻게 극대화할 것인가**라는 문제를 해결합니다. 막연하게 "질문하는 방법"이 아니라, 각 시나리오에 맞는 구체적인 프롬프트와 실행 단계를 제시합니다.

이 글에서는 16가지 시나리오 중 깊이 살펴볼 가치가 가장 큰 5가지를 엄선해 집중적으로 다루고, 나머지 시나리오는 표로 빠르게 짚고 넘어가겠습니다.

<!-- more -->

---

## 2. 공식 튜토리얼 정독

### 2.1 새 코드베이스 파악하기

새로운 프로젝트에 합류했을 때 가장 빠르게 적응하는 방법은 Claude에게 "지도"를 그리게 하는 것입니다. 공식 문서에서 권장하는 질문 전략은 **넓은 범위에서 좁은 범위로 좁혀 들어가기**입니다. 전체 아키텍처를 먼저 파악한 뒤 구체적인 모듈로 파고듭니다.

```bash
# 1단계: 전체 구조 개요 파악
claude
> give me an overview of this codebase
> explain the main architecture patterns used here

# 2단계: 특정 기능의 코드 위치 찾기
> find the files that handle user authentication
> how do these authentication files work together?
> trace the login process from front-end to database
```

공식 문서에서는 Claude에게 프로젝트 용어집(glossary)을 생성하도록 요청하는 것도 권장합니다. 금융이나 의료처럼 비즈니스 도메인이 낯선 프로젝트에서 특히 유용합니다.

### 2.2 Plan Mode: 충분히 생각한 뒤 실행하기

Plan Mode(계획 모드)는 Claude가 파일을 수정하지 않고 읽기 전용으로 코드를 먼저 분석한 뒤 구현 계획을 수립하도록 하는 모드입니다. 공식 문서에서는 다음 세 가지 활용 시나리오를 명확히 제시합니다.

- **다단계 구현**: 여러 파일에 걸쳐 수정이 필요한 기능 개발
- **코드 탐색**: 코드를 수정하기 전에 구조를 철저히 파악하고 싶을 때
- **대화형 개발**: Claude와 구현 방향을 반복적으로 논의해야 할 때

**실행 방법은 세 가지입니다.**

```bash
# 방법 1: 실행 시 직접 지정
claude --permission-mode plan

# 방법 2: headless 모드(스크립트에 적합)
claude --permission-mode plan -p "Analyze the auth system and suggest improvements"

# 방법 3: 세션 중 Shift+Tab 두 번 누르기
# Normal Mode → Auto-Accept Mode → Plan Mode
```

**기본 모드로 설정하기:**

```json
// .claude/settings.json
{
  "permissions": {
    "defaultMode": "plan"
  }
}
```

Plan Mode에서 Claude는 `AskUserQuestion`을 통해 사용자에게 먼저 질문하고 요구 사항을 확인한 뒤 계획을 제시합니다. 단순히 "계획을 짜 줘"라고 시키는 것보다 훨씬 신뢰도가 높습니다. 사용자의 실제 의도를 먼저 정확히 파악하고 움직이기 때문입니다.

**계획 수락 시 세션 자동 명명**: 제시된 계획을 수락하면 Claude가 계획 내용을 바탕으로 세션 이름을 자동으로 지어 줍니다. 이 이름은 프롬프트 표시줄과 세션 선택기에 표시됩니다. 이미 `--name`이나 `/rename`으로 이름을 지정해 두었다면 계획을 수락하더라도 기존 이름을 덮어쓰지 않습니다.

### 2.3 Thinking Mode: Claude에게 깊이 사고하도록 요청하기

확장 사고(Extended Thinking)는 기본값으로 활성화되어 있으며, Claude가 답변을 생성하기 전에 내부 추론을 수행합니다. `Ctrl+O`를 눌러 상세 모드(verbose mode)로 전환하면 회색으로 표시되는 사고 과정을 직접 확인할 수 있습니다.

**주요 설정 요약:**

| 범위 | 설정 방법 | 설명 |
|---|---|---|
| 노력 수준(Effort Level) | `/effort` 명령어, `/model` 메뉴 또는 `CLAUDE_CODE_EFFORT_LEVEL` 환경 변수 | Opus 4.6 / Sonnet 4.6의 사고 깊이를 제어합니다 |
| `ultrathink` 키워드 | 프롬프트의 어느 위치에나 해당 단어 포함 | 해당 턴에 최고 노력 수준을 적용하며, 일회성 심층 작업에 적합합니다 |
| 전환 단축키 | `Option+T`(macOS) / `Alt+T`(Linux) | 현재 세션의 사고 기능을 켜거나 끕니다 |
| 전역 기본값 | `/config` 메뉴 | `~/.claude/settings.json`의 `alwaysThinkingEnabled`에 저장됩니다 |
| 토큰 예산 상한 | `MAX_THINKING_TOKENS` 환경 변수 | 사고 토큰 수를 제한하며, `0`으로 설정하면 완전히 비활성화됩니다 |

Opus 4.6과 Sonnet 4.6은 **적응형 추론(Adaptive Thinking)**을 지원합니다. 모델이 지정된 노력 수준에 따라 사고 토큰을 동적으로 할당하므로 상한을 수동으로 설정할 필요가 없습니다. 이 두 모델에서 `MAX_THINKING_TOKENS`는 `0`(완전 비활성화)으로 설정하거나 `CLAUDE_CODE_DISABLE_ADAPTIVE_THINKING=1`(고정 예산으로 폴백)을 지정한 경우에만 적용됩니다.

**이전 세대 모델**은 출력 할당량에서 차감되는 고정 토큰 예산을 사용하며, 모델마다 상한이 다릅니다. `MAX_THINKING_TOKENS`로 제한하거나 `/config` 및 단축키로 완전히 비활성화할 수 있습니다.

```bash
# ultrathink 사용 예시 — 프롬프트의 아무 위치에나 이 단어를 포함하면 됨
> ultrathink analyze the security implications of this authentication refactor
```

### 2.4 Git Worktrees: 서로 간섭 없는 병렬 개발

Worktrees(워크트리)는 동일한 저장소의 서로 다른 브랜치를 별도 디렉터리로 체크아웃할 수 있게 해 줍니다. 각 Claude 세션이 독립된 파일 공간을 갖게 되므로 수정 사항이 충돌하지 않습니다.

```bash
# --worktree / -w 플래그로 자동 생성(권장)
claude --worktree feature-auth    # .claude/worktrees/feature-auth/ 생성
claude -w bugfix-123              # -w 는 --worktree 의 짧은 플래그
claude --worktree                 # 이름 생략 시 무작위 이름 자동 생성

# 수동 생성(더 세밀한 제어가 필요할 때)
git worktree add ../project-feature-a -b feature-a
git worktree add ../project-bugfix bugfix-123
cd ../project-feature-a && claude
```

**기준 브랜치 안내**: Worktree는 `origin/HEAD`가 가리키는 원격 기본 브랜치를 기준으로 생성됩니다. `origin/HEAD`는 클론 시점에 Git이 로컬 `.git`에 저장해 둔 참조이므로, 이후 원격 기본 브랜치가 변경되면 로컬에서는 여전히 이전 브랜치를 가리킬 수 있습니다. 동기화 방법은 다음과 같습니다.

```bash
git remote set-head origin -a    # 원격 기본 브랜치 자동 동기화
```

**Worktree 정리 메커니즘:**

| 상황 | Claude 동작 |
|---|---|
| 변경 사항 없음 | worktree와 해당 브랜치를 자동으로 삭제합니다 |
| 변경 사항 또는 커밋 있음 | 유지할지 삭제할지 선택하도록 안내합니다 |
| 고립된 Subagent worktree(크래시/중단으로 잔류) | 시작 시 자동으로 정리되며, `cleanupPeriodDays`를 초과하고 추적 중인(tracked) 파일 수정이나 미푸시 커밋이 없는 경우 삭제됩니다 |

`--worktree`로 생성한 worktree는 자동으로 정리되지 않습니다. Claude 세션 외부에서 수동으로 정리해야 할 때는 `git worktree list`와 `git worktree remove` 명령어를 사용합니다.

**Subagent에도 Worktree 격리 적용 가능**: Claude에게 "use worktrees for your agents"라고 지시하거나, 커스텀 Subagent의 frontmatter에 `isolation: worktree`를 추가하면 됩니다. 각 Subagent가 독립된 worktree를 할당받으며, 작업 완료 후 변경 사항이 없으면 자동으로 정리됩니다.

Git 외의 버전 관리 시스템(SVN, Perforce, Mercurial)도 지원합니다. `WorktreeCreate` 및 `WorktreeRemove` Hooks를 설정해 커스텀 로직을 제공하면 됩니다. 이 Hooks를 설정하면 기본 git 동작을 대체하며 `.worktreeinclude`는 더 이상 처리되지 않습니다.

병렬 세션 간의 자동 조율(작업 및 메시지 공유)이 필요하다면 공식 Agent Teams 문서를 참고하시기 바랍니다.

#### gitignore 대상 파일을 Worktree로 자동 복사하기

Worktree는 새로 체크아웃된 공간이므로 `.env` 같은 미추적 파일이 포함되지 않습니다. 프로젝트 루트 디렉터리에 `.worktreeinclude` 파일을 만들고 `.gitignore` 문법으로 복사할 파일을 지정할 수 있습니다.

```text
# .worktreeinclude
.env
.env.local
config/secrets.json
```

**gitignore 대상이면서 동시에 `.worktreeinclude` 패턴과 일치하는 파일**만 복사됩니다. `--worktree`, Subagent worktree, 데스크톱 앱 병렬 세션 모두에 적용됩니다.

> **참고**: `WorktreeCreate` Hook을 설정한 경우 기본 동작이 Hook으로 대체되어 `.worktreeinclude`가 더 이상 적용되지 않으므로, Hook 스크립트 내부에서 파일 복사를 직접 처리해야 합니다.

### 2.5 Claude를 Unix 도구처럼 활용하기

Claude Code는 파이프 연산을 지원하므로 스크립트와 CI 파이프라인에 손쉽게 통합할 수 있습니다.

```json
// package.json - linter 용도로 활용
{
  "scripts": {
    "lint:claude": "claude -p 'you are a linter. please look at the changes vs. main and report any issues related to typos. report the filename and line number on one line, and a description of the issue on the second line. do not return any other text.'"
  }
}
```

```bash
# 파이프라인 작업
cat build-error.txt | claude -p 'concisely explain the root cause' > output.txt
cat data.txt | claude -p 'summarize' --output-format text > summary.txt
```

### 2.6 기타 워크플로우 빠른 참고

공식 문서에는 다음과 같은 시나리오도 정리되어 있으며, 표로 빠르게 살펴보겠습니다.

| 워크플로우 | 핵심 사용법 | 한 줄 설명 |
|---|---|---|
| 버그 수정 | 오류 메시지와 재현 단계를 Claude에게 전달 | 설명이 구체적일수록 수정 속도가 빨라집니다 |
| 코드 리팩터링 | 목표 패턴과 범위 지정 | Claude가 프로젝트의 기존 코드 스타일에 맞춰 작업합니다 |
| 테스트 작성 | 검증할 동작을 명시하고 엣지 케이스 보완 요청 | 기존 테스트 프레임워크를 자동으로 따릅니다 |
| PR 생성 | "create a pr"라고 지시하거나 `gh pr create` 실행 | 현재 세션이 해당 PR과 자동으로 연결됩니다 |
| 문서 관리 | 업데이트할 문서 범위 지정 | 코드 주석과 외부 문서 모두 지원합니다 |
| 이미지 활용 | 스크린샷을 직접 붙여 넣어 분석 요청 | UI 디버깅에 매우 유용합니다 |
| 파일 참조 | `@파일경로`로 빠르게 컨텍스트에 포함 | Claude가 파일을 직접 찾을 때까지 기다릴 필요가 없습니다 |
| 대화 이어가기 | `--continue` / `--resume` / `--from-pr <번호>` | `/resume`은 검색 필터, 키보드 단축키, 브랜치 필터를 지원합니다 |
| 데스크톱 알림 | 긴 작업이 끝났을 때 시스템 알림 수신 | `Notification` Hook으로 구현합니다 |
| Claude 기능 질문 | "can Claude Code create PRs?"처럼 직접 질문 | 문서가 내장되어 있어 즉시 답변받을 수 있습니다 |
| 예약 작업 | 클라우드 / 데스크톱 / GitHub Actions / `/loop` 4가지 방식 | 용도에 따라 선택합니다(클라우드는 전원 종료 무관, 로컬은 파일 접근 가능) |

### 2.7 예약 작업(Scheduled Tasks)

공식 문서에 새로 추가된 예약 작업(Scheduled Tasks) 섹션에서는 Claude가 반복 작업을 자동으로 실행하도록 구성하는 네 가지 방식을 제공합니다.

| 방식 | 실행 환경 | 적합한 시나리오 |
|---|---|---|
| 클라우드 예약 작업 | Anthropic 호스팅 인프라 | PC가 꺼져 있어도 실행되어야 하는 작업(`claude.ai/code`에서 설정) |
| 데스크톱 예약 작업 | 로컬 머신(데스크톱 앱을 통해 실행) | 로컬 파일, 도구 또는 커밋되지 않은 변경 사항에 접근해야 하는 작업 |
| GitHub Actions | CI 파이프라인 | 저장소 이벤트 또는 cron 스케줄과 연동하는 작업 |
| `/loop` | 현재 CLI 세션 | 세션 내 빠른 폴링 작업(세션을 종료하면 취소됨) |

선택 기준은 명확합니다. 지속적인 실행이 필요하면 클라우드, 로컬 파일 접근이 필요하면 데스크톱, 저장소 연동이 필요하면 GitHub Actions, 일시적인 반복 확인에는 `/loop`를 선택합니다.

> 💬 hippo: 예약 작업의 상세한 사용법은 별도 글로 정리해 두었습니다. [공식 문서 정독: 예약 작업(Scheduled Tasks)](/ko/2026/03/27/ai-tools/official-docs/scheduled-tasks/)를 참고하시기 바랍니다.

---

## 3. hippo의 실전 경험

> 💬 hippo: 아래는 이러한 워크플로우를 실제로 사용하면서 겪은 시행착오와 실전 노하우입니다.

### 3.1 Plan Mode로 방향 오류로 인한 재작업 방지하기

예전에는 복잡한 요구 사항이 들어왔을 때 곧바로 Claude에게 구현을 맡겼다가, 파일 8개를 수정한 뒤에야 방향이 틀어졌음을 깨닫고 전부 롤백한 적이 있습니다.

**현재 방식**: 파일 3개 이상을 수정해야 하는 작업이라면 무조건 Plan Mode부터 켭니다.

```bash
claude --permission-mode plan
> I need to add a dark mode toggle. Analyze the current theming system and create a plan.
> What about the third-party chart library components?
```

Plan Mode에서 방향을 충분히 합의한 뒤에야 모드를 빠져나와 실제 구현에 들어갑니다.

### 3.2 Worktree로 긴급 작업 처리하기

새 기능을 개발하던 도중 긴급 버그가 갑자기 들어오는 상황은 흔합니다. 예전에는 `git stash` → 브랜치 전환 → 수정 → 복귀 → `stash pop` 과정을 거치다가 충돌이 자주 발생했습니다.

**현재 방식**:

```bash
# 별도 터미널 실행으로 완전 격리
claude --worktree hotfix-123
> fix the login timeout issue described in ticket #123
```

두 개의 Claude 인스턴스가 완전히 독립적으로 동작하므로 서로 간섭이 전혀 없습니다.

### 3.3 ultrathink로 아키텍처 의사결정 해결하기

마이크로서비스 분리나 데이터베이스 선정처럼 여러 요소를 종합적으로 저울질해야 하는 의사결정에서는 프롬프트에 `ultrathink`를 추가합니다.

```bash
> ultrathink 사용자 시스템을 모놀리스에서 독립 서비스로 분리하는 방안을 데이터 정합성, 마이그레이션 비용, 운영 복잡도 관점에서 분석해 줘
```

Claude가 최고 노력 수준으로 추론해 훨씬 포괄적인 분석 결과를 제시합니다. 실제로 캐시 솔루션 선정 작업을 진행할 때 읽기·쓰기 성능, 메모리 효율, 고가용성, 운영 비용이라는 네 가지 관점에서 Redis Cluster와 Memcached를 비교해 주었는데, 자료를 따로 찾아보는 것보다 훨씬 빨랐습니다.

### 3.4 슬래시 명령어로 팀 프로세스 표준화하기

프로젝트 안에 팀원들이 함께 사용하는 커스텀 명령어 두 개를 만들어 두었습니다.

```bash
# .claude/commands/review.md
Review my staged changes:
1. Check for potential bugs
2. Verify error handling
3. Suggest improvements with specific code examples

# .claude/commands/test.md
Write tests for: $ARGUMENTS
Match the existing test patterns in this project.
Focus on edge cases and error conditions.
```

팀원들이 저장소를 클론한 뒤 바로 `/review`와 `/test auth.js`를 실행할 수 있어 매번 같은 프롬프트를 반복 입력할 필요가 없습니다.

### 3.5 파이프 연산으로 CI에 연동하기

GitHub Actions 워크플로우에 자동 코드 리뷰 단계를 추가합니다.

```yaml
# .github/workflows/review.yml
- name: Claude Code Review
  run: |
    git diff origin/main...HEAD | claude -p '
      Review this diff for security, logic errors, and missing error handling.
      Output a brief summary with file:line references.
    ' --output-format text >> $GITHUB_STEP_SUMMARY
```

PR이 올라올 때마다 리뷰 요약이 자동으로 생성됩니다.

---

## 4. 자주 묻는 질문

**Q: Plan Mode, Normal Mode, Auto-Accept Mode는 어떤 차이가 있습니까?**

A: 세 모드는 권한 수준이 단계적으로 높아집니다.

| 모드 | 파일 읽기 | 파일 수정 | 적합한 시나리오 |
|---|---|---|---|
| Plan Mode | 가능 | 불가 | 코드 분석, 구현 계획 수립 |
| Normal Mode | 가능 | 확인 필요 | 일상적인 개발 |
| Auto-Accept Mode | 가능 | 자동 실행 | 일괄 작업, CI 통합 |

`Shift+Tab`으로 세 모드 사이를 순환하며 전환할 수 있습니다.

**Q: Worktree를 생성한 후 의존성을 다시 설치해야 합니까?**

A: 네, 필요합니다. Worktree는 독립된 디렉터리이므로 `node_modules` 등이 공유되지 않아 `npm install`을 다시 실행해야 합니다.

**Q: `ultrathink`와 일반 사고 모드의 차이는 무엇입니까?**

A: `ultrathink`는 프롬프트에 포함하면 해당 턴에 최고 노력 수준을 적용하는 키워드입니다. Opus 4.6 / Sonnet 4.6 모델이 더 많은 사고 토큰을 할당해 깊이 추론합니다. 일반 사고 모드는 기본 수준을 사용합니다.

**Q: `--continue`, `--resume`, `--from-pr`는 어떤 차이가 있습니까?**

A: 세 가지 세션 복원 방식은 용도가 각각 다릅니다.

| 명령어 | 동작 |
|---|---|
| `--continue` | 가장 최근 대화를 즉시 이어서 재개합니다 |
| `--resume` | 대화형 선택기를 열며, 검색(`/`), 미리보기(`P`), 이름 변경(`R`), 브랜치 필터(`B`)를 지원합니다 |
| `--from-pr <번호>` | 지정한 PR과 연결된 세션을 복원합니다 |

세션은 프로젝트 디렉터리 단위로 저장됩니다. `/resume` 선택기에는 동일한 Git 저장소(worktree 포함)의 대화형 세션이 표시됩니다. `claude -p`나 SDK로 생성된 세션은 선택기에 나타나지 않지만, `claude --resume <session-id>`로 지정해 복원할 수 있습니다.

**권장 사항**: 여러 작업을 동시에 진행할 때는 `--name`이나 `/rename`으로 세션에 설명적인 이름을 붙여 두면 나중에 찾기가 훨씬 수월합니다.

**Q: 파이프 모드에서 입력 길이 제한이 있습니까?**

A: 대부분의 경우 충분합니다. 입력이 지나치게 길다면 전체 내용을 파이프로 넘기기보다 파일 경로를 프롬프트에 적어 Claude가 직접 읽도록 하는 편이 좋습니다.

---

## 5. 요약

Common Workflows는 Claude Code에서 활용 빈도가 가장 높은 문서 중 하나입니다. 17가지 워크플로우가 일상 개발의 거의 모든 시나리오를 포괄하며, 그중에서도 가장 먼저 익혀 두어야 할 핵심 다섯 가지는 다음과 같습니다.

1. **Plan Mode**: 복잡한 수정에 앞서 먼저 계획을 세워 방향 오류로 인한 대규모 재작업을 방지합니다.
2. **Thinking Mode + ultrathink**: 아키텍처 의사결정이나 복잡한 버그에 부딪혔을 때 Claude가 깊이 추론하도록 유도합니다.
3. **Git Worktrees**: 충돌 없이 병렬 개발을 진행하며 자동 생성 및 정리 기능을 지원합니다.
4. **Unix 파이프 통합**: Claude를 CI 스크립트에 통합해 자동 코드 리뷰를 구현합니다.
5. **예약 작업(Scheduled Tasks)**: 클라우드부터 세션 내 폴링까지 네 가지 방식을 필요에 따라 선택해 활용합니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Claude Code 모범 사례](/ko/2026/03/24/ai-tools/official-docs/best-practices/)
- 다음 글: [공식 문서 정독: Claude가 프로젝트를 기억하는 방식](/ko/2026/03/22/ai-tools/official-docs/memory/)

---

*이 글은 [주요 워크플로우 - Claude Code Docs](https://code.claude.com/docs/ko/common-workflows)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-04-09*
