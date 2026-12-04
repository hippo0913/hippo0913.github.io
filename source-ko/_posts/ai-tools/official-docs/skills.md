---
title: "공식 문서 정독: Agent Skills(스킬 확장)"
date: 2026-03-21 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - Skills 및 Plugins
categories: [AI 도구 시리즈]
series: claude-code
series_index: 9
description: "Skills는 SKILL.md 파일로 정의해 Claude가 자동으로 인식하거나 사용자가 직접 호출하는 Claude Code의 모듈형 역량 확장 메커니즘입니다. 이 글에서는 생성 절차, Frontmatter 설정, 파라미터 전달, 동적 컨텍스트 주입, Subagent 격리 실행을 상세히 다룹니다."
cover: /img/covers/claude-extensions.webp
source_url: https://code.claude.com/docs/ko/skills
---

> 💬 hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다.

---

## 1. Skills란 무엇인가

Skills(스킬)는 Claude Code의 모듈형 역량 확장 메커니즘입니다. 핵심 개념은 매우 단순합니다. `SKILL.md` 파일에 특정 도메인 지식이나 작업 절차를 정리해 두면, Claude가 관련 상황에서 자동으로 이를 읽고 적용합니다. 필요할 때는 `/skill-name`으로 직접 실행할 수도 있습니다.

핵심 특징은 다음과 같습니다.

- **`SKILL.md` 기반**: 각 Skill의 핵심은 하나의 Markdown 파일이며, Claude가 이를 도구 목록에 등록해 두고 필요할 때 자동으로 로드합니다.
- **커스텀 명령어 통합**: 기존 커스텀 명령어(`.claude/commands/`)는 Skills로 통합되었습니다. 기존 파일도 그대로 동작하지만, Skills는 다중 파일 구성, 호출 제어, 자동 탐색 등 훨씬 풍부한 기능을 제공합니다.
- **개방형 표준**: Skills는 Agent Skills 개방형 표준을 따르므로, 동일한 Skill 파일을 Claude Code뿐 아니라 호환되는 여러 AI 도구에서도 재사용할 수 있습니다.

<!-- more -->

---

## 2. 공식 튜토리얼 정독

### 2.1 내장 Skills와 저장 위치

Claude Code에는 모든 세션에서 바로 사용할 수 있는 5가지 내장(bundled) Skills가 기본으로 포함되어 있습니다. 프롬프트 기반(prompt-based)으로 동작하며, Claude에게 체계적인 작업 플레이북을 제공합니다.

| Skill | 용도 | 예시 |
|-------|------|------|
| `/batch` | 대규모 변경 작업을 독립 단위로 분할해 병렬 오케스트레이션하고 각각 PR 생성 | `/batch migrate src/ from Solid to React` |
| `/claude-api` | Claude API 레퍼런스 문서 로드(Python, TS, Java, Go 등) | `anthropic` 패키지를 import할 때 자동 활성화 |
| `/debug` | 디버그 로그 활성화 및 문제 진단 | `/debug connection timeout` |
| `/loop` | 일정 간격으로 프롬프트 반복 실행 | `/loop 5m check if the deploy finished` |
| `/simplify` | 최근 변경된 파일을 리뷰하고 코드 품질 문제 점검 | `/simplify focus on memory efficiency` |

**저장 위치 및 우선순위**

Skills는 저장 위치에 따라 4단계로 나뉘며, 높은 우선순위가 낮은 우선순위를 덮어씁니다.

| 수준 | 경로 | 적용 범위 |
|------|------|---------|
| 엔터프라이즈 | 관리형 설정(Managed settings) 구성 | 조직 내 전체 사용자 |
| 개인 | `~/.claude/skills/<skill-name>/SKILL.md` | 본인의 모든 프로젝트 |
| 프로젝트 | `.claude/skills/<skill-name>/SKILL.md` | 해당 프로젝트 한정 |
| 플러그인 | `<plugin>/skills/<skill-name>/SKILL.md` | 플러그인이 활성화된 위치 |

플러그인 Skills는 `plugin-name:skill-name` 네임스페이스를 사용하므로 다른 수준의 동명 Skill과 충돌하지 않습니다.

**Monorepo 자동 탐색**

Monorepo 환경에서는 Claude Code가 중첩된 `.claude/skills/` 디렉터리에서 Skills를 자동으로 탐색합니다.

```text
my-monorepo/
├── .claude/skills/           # 루트 디렉터리 skills
├── packages/
│   ├── frontend/
│   │   └── .claude/skills/   # frontend 전용 skills
│   └── backend/
│       └── .claude/skills/   # backend 전용 skills
```

`packages/frontend/` 내부 파일을 편집하면 Claude는 루트 디렉터리와 `frontend` 디렉터리의 Skills를 함께 로드합니다. `--add-dir`로 추가한 디렉터리의 Skills 역시 자동으로 로드되며 실시간 변경 감지를 지원하므로, Skill 파일을 수정한 뒤 Claude Code를 재시작할 필요가 없습니다.

### 2.2 Skill 생성과 Frontmatter 설정

**3단계 생성 절차:**

```bash
# 1단계: Skill 디렉터리 생성
mkdir -p .claude/skills/my-skill

# 2단계: SKILL.md 작성(frontmatter + markdown 본문)
# 3단계: 테스트(자동 호출 또는 /my-skill 수동 트리거)
```

완전한 Skill 예시로 프로덕션 배포 Skill을 살펴보겠습니다.

```markdown
---
name: deploy
description: Deploy the application to production
disable-model-invocation: true
---

Deploy $ARGUMENTS to production:

1. Run the test suite
2. Build the application
3. Push to the deployment target
4. Verify the deployment succeeded
```

이 예시에서 `disable-model-invocation: true`를 지정하면 Claude가 배포를 자동으로 실행하지 못하도록 차단할 수 있습니다. 사용자가 직접 `/deploy`를 입력했을 때만 실행되므로 의도치 않은 오작동을 방지합니다.

**Frontmatter 전체 필드 설명:**

| 필드 | 필수 여부 | 설명 |
|------|------|------|
| `name` | 아니요 | 표시 이름(소문자, 숫자, 하이픈 허용, 최대 64자). 생략 시 디렉터리 이름 사용 |
| `description` | 권장 | 기능과 사용 시점 설명. Claude가 자동 로드 여부를 판단하는 기준이므로 반드시 작성 권장 |
| `argument-hint` | 아니요 | 자동 완성 힌트(예: `[issue-number]`, `[filename] [format]`) |
| `disable-model-invocation` | 아니요 | `true` 설정 시 Claude의 자동 호출 차단, `/skill-name` 수동 실행만 허용 |
| `user-invocable` | 아니요 | `false` 설정 시 `/` 메뉴에서 숨김. 배경 지식용 Skill에 적합 |
| `allowed-tools` | 아니요 | Skill 활성 상태에서 별도 승인 없이 허용할 도구 목록(`Bash(gh *)` 같은 와일드카드 지원) |
| `model` | 아니요 | Skill 활성 상태에서 사용할 모델 지정 |
| `effort` | 아니요 | 추론 노력 수준(`low`/`medium`/`high`/`max`), 세션 기본값 재정의 |
| `context` | 아니요 | `fork`로 설정하면 분기된 Subagent의 격리된 컨텍스트에서 실행 |
| `agent` | 아니요 | `context: fork` 사용 시 Subagent 유형 지정(`Explore`/`Plan`/`general-purpose`/커스텀) |
| `hooks` | 아니요 | 해당 Skill 생명주기에 한정해 적용할 Hooks 설정 |

**호출 제어 매트릭스**

핵심 Frontmatter 필드 두 가지를 조합해 세 가지 호출 모드를 구성할 수 있습니다.

| 설정 | 사용자 호출 가능 | Claude 호출 가능 | 대표 시나리오 |
|------|----------|-------------|---------|
| (기본값) | 예 | 예 | 자동·수동 모두 사용하는 범용 도구 |
| `disable-model-invocation: true` | 예 | 아니요 | 배포, 삭제 등 위험도가 높은 작업 |
| `user-invocable: false` | 아니요 | 예 | 배경 지식, 코딩 컨벤션 |

**콘텐츠 유형 선택**

Skill 콘텐츠는 크게 두 가지로 나뉩니다. **참조용 콘텐츠(Reference)**는 코딩 컨벤션이나 API 규약 같은 지식으로, 인라인으로 실행되어 Claude가 현재 대화에 자연스럽게 반영합니다. 반면 **작업용 콘텐츠(Task)**는 배포나 코드 생성 같은 단계별 절차로, 보통 `context: fork`와 함께 격리된 환경에서 실행해 메인 대화 컨텍스트가 오염되지 않도록 합니다.

### 2.3 파라미터 전달과 동적 컨텍스트 주입

**문자열 치환 변수**

| 변수 | 설명 |
|------|------|
| `$ARGUMENTS` | 호출 시 전달된 전체 인자 |
| `$ARGUMENTS[N]` 또는 `$N` | 인덱스로 특정 인자 접근(예: `$0`은 첫 번째, `$1`은 두 번째) |
| `${CLAUDE_SESSION_ID}` | 현재 세션 ID(고유 식별자 생성 등에 활용) |
| `${CLAUDE_SKILL_DIR}` | Skill이 위치한 디렉터리 경로(동봉된 스크립트나 파일 참조에 활용) |

`/migrate-component SearchBar React Vue`를 실행하면 `$0` → `SearchBar`, `$1` → `React`, `$2` → `Vue`로 치환됩니다.

**동적 컨텍스트 주입**

!`command` 문법은 Skills의 핵심 강점입니다. Claude가 내용을 전달받기 **전에** shell 명령을 실행하고 그 출력 결과로 플레이스홀더를 치환하여 실시간 데이터를 주입합니다.

```markdown
---
name: pr-summary
description: Summarize changes in a pull request
context: fork
agent: Explore
allowed-tools: Bash(gh *)
---

## Pull request context
- PR diff: !`gh pr diff`
- PR comments: !`gh pr view --comments`
- Changed files: !`gh pr diff --name-only`

## Your task
Summarize this pull request, focusing on:
1. What changed and why
2. Potential risks or issues
3. Suggested improvements
```

실행 흐름은 다음과 같습니다. 각 !`command`가 즉시 실행되고 → 출력 결과가 Skill 본문의 플레이스홀더를 대체하며 → Claude는 실제 PR 데이터가 담긴 완성된 프롬프트를 전달받습니다. 여기에 `context: fork`와 `agent: Explore`를 조합하면 전체 분석이 격리된 읽기 전용 Subagent에서 수행됩니다.

**Skills와 Subagents 협업 비교**

| 항목 | Skills | Subagents |
|------|--------|-----------|
| 정의 방식 | `SKILL.md` + frontmatter | `.claude/agents/` 디렉터리의 `.md` 파일 |
| 호출 방식 | 자동 로드 또는 `/name` 수동 실행 | `context: fork` + `agent` 필드로 참조 |
| 컨텍스트 | 기본은 인라인, 필요 시 `fork`로 격리 가능 | 항상 격리된 컨텍스트에서 실행 |
| 적합 시나리오 | 지식 주입 + 작업 오케스트레이션 | 복잡한 독립 작업 수행 |
| 권한 제어 | `allowed-tools` 필드 | Agent 정의 내부에서 지정 |

두 기능은 중첩하여 협업할 수 있습니다. Skill이 `context: fork`와 `agent` 필드로 Subagent를 호출하고, 해당 Subagent 안에서 다시 필요한 Skills를 로드하는 구성도 가능합니다.

**권한 제어**

`/permissions`에서 실행을 허용하거나 차단할 Skills를 세밀하게 제어할 수 있습니다.

```yaml
# 모든 Skills 비활성화
Skill

# 특정 Skills만 허용
Skill(commit)
Skill(review-pr *)

# 특정 Skills 거부
Skill(deploy *)
```

`Skill(name)`은 정확히 일치하는 Skill을, `Skill(name *)`은 인자를 포함한 접두사 매칭을 의미합니다. Skill이 지나치게 자주 트리거되거나 설명 로딩이 예산을 초과하는 경우, 다음과 같이 문자 수 제한을 늘릴 수 있습니다.

```bash
export SLASH_COMMAND_TOOL_CHAR_BUDGET=20000
```

---

## 3. hippo의 실전 경험

> 💬 hippo: 실제 프로젝트에서 사용해 보며 얻은 실전 경험입니다.

### 3.1 프로젝트 수준 Skills 구성 실전

제 블로그 프로젝트에서는 `.claude/skills/` 아래에 `doc-writer`(문서 재작성 실행기), `evaluator`(글 평가기), `planner`(글쓰기 기획기) 등 여러 Skill을 두고 운영하고 있습니다. 실제로 쓰다 보니 저장 위치 선택이 매우 중요하다는 점을 체감했습니다. 이 Skill들은 프로젝트 구조와 강하게 결합되어 있기 때문에 개인 수준(`~/.claude/skills/`)이 아니라 프로젝트 수준(`.claude/skills/`)에 배치했습니다. 덕분에 팀 협업 시 다른 구성원도 별도 설정 없이 그대로 활용할 수 있습니다.

### 3.2 context: fork 격리 실행

평가 시스템의 `evaluator` Skill에는 `context: fork`와 커스텀 에이전트를 조합해 평가 로직이 격리된 환경에서 실행되도록 구성했습니다. 이렇게 하면 평가 과정에서 발생하는 대량의 파일 읽기와 중간 계산이 메인 대화 컨텍스트를 오염시키지 않으며, 메인 대화에는 최종 평가 점수와 개선 제안만 깔끔하게 전달됩니다. `context: fork`를 도입하기 전에는 평가를 한 번 돌릴 때마다 메인 대화의 토큰 소모가 급증했지만, 격리를 적용한 뒤 이 문제가 완전히 해소되었습니다.

### 3.3 allowed-tools로 권한 잠그기

`doc-writer` Skill에는 `allowed-tools: Bash(gh *)`를 설정해 도구 권한을 제한했습니다. 이를 통해 Skill이 git 관련 작업만 수행하도록 보장하고, 평가 설정이나 다른 프로젝트 파일을 실수로 수정하는 일을 방지했습니다. `/permissions`에서 전역으로 허용하는 것보다 훨씬 정밀하게 제어할 수 있습니다. 해당 Skill이 활성화된 동안에만 권한이 부여되고, 실행이 끝나면 권한이 자동으로 회수되기 때문입니다.

---

## 4. 자주 묻는 질문

**Q: Skill이 자동으로 트리거되지 않으면 어떻게 합니까?**

`description` 필드에 사용자가 자연스럽게 입력할 만한 키워드가 포함되어 있는지 확인해 보시기 바랍니다. `What skills are available?`를 실행해 해당 Skill이 정상적으로 인식되었는지 점검하고, 요청 문구를 `description` 내용에 가깝게 다시 표현해 보는 것도 방법입니다. 확실하게 수동으로 제어하고 싶다면 `disable-model-invocation: true`를 추가하고 `/skill-name`으로 직접 호출하는 것이 좋습니다.

**Q: Skills와 기존 `.claude/commands/`는 어떤 관계입니까?**

커스텀 명령어는 Skills로 통합되었습니다. 기존 `.claude/commands/` 파일도 계속 동작하지만, Skills는 다중 파일 구성, Frontmatter 기반 호출 제어, 자동 탐색 등 더 많은 기능을 제공합니다. 새 프로젝트에서는 처음부터 Skills를 사용하는 것을 권장합니다.

**Q: Claude가 제가 만든 모든 Skills를 인식하지 못하면 어떻게 해야 합니까?**

컨텍스트에 로드되는 Skill 설명의 문자 예산은 동적으로 할당됩니다(컨텍스트 윈도우의 2%, 기본 폴백 16,000자). `/context`를 실행해 제외된 Skills에 대한 경고가 있는지 확인해 보시기 바랍니다. 필요하다면 환경 변수 `export SLASH_COMMAND_TOOL_CHAR_BUDGET=20000`으로 제한을 늘릴 수 있습니다.

---

## 5. 요약

Skills는 Claude Code의 가장 핵심적인 확장 메커니즘이며, 다음 세 가지 포인트만 익혀도 충분히 활용할 수 있습니다.

1. **`SKILL.md` + Frontmatter**: 파일 하나로 지식과 동작을 정의하고, Frontmatter로 호출 방식과 권한을 제어합니다.
2. **동적 주입 !`command`**: 전송 전에 shell 명령을 실행해 실시간 데이터를 가져오므로 Skill이 정적 텍스트에 머무르지 않습니다.
3. **`context: fork` 격리**: 복잡한 작업은 Subagent에서 분리 실행해 메인 대화 컨텍스트를 깨끗하게 유지합니다.

처음에는 팀 코딩 컨벤션 같은 단순한 참조용 Skill부터 만들어 보고, 익숙해진 뒤 자동 배포 같은 작업용 Skill로 확장해 나가는 것을 추천합니다. Skill의 완성도를 가르는 핵심은 `description`을 얼마나 정확하게 작성하느냐입니다. Claude가 언제 해당 Skill을 자동으로 로드할지 바로 이 설명을 보고 판단하기 때문입니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Claude가 프로젝트를 기억하는 방식](/ko/2026/03/22/ai-tools/official-docs/memory/)
- 다음 글: [공식 문서 정독: Hooks 레퍼런스](/ko/2026/03/27/ai-tools/official-docs/hooks/)

---

*이 글은 [Agent Skills - Claude Code Docs](https://code.claude.com/docs/ko/skills)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-03-31*
