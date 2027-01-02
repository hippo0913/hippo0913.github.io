---
title: "Claude Code 제대로 활용하기: 나의 베스트 프랙티스 총정리"
date: 2026-03-12 19:50:00
updated: 2027-01-02 20:45:00
tags:
  - Claude Code
  - 워크플로우 및 입문
categories: [AI 도구 시리즈]
series: claude-code
series_index: 1
description: "공식 모범 사례와 실제 시행착오 경험을 결합해 정리한 Claude Code 활용법입니다. 멘탈 모델부터 6대 도구(CLAUDE.md/Skills/Hooks/Subagents/MCP/Plugins)의 본질과 의사결정 트리, 전체 프로젝트 구조와 SOP까지 담았습니다."
cover: /img/covers/claude-workflow.webp
---

> 이 글은 개인 블로그를 구축하는 과정에서 Claude와 거듭 논의하며 정리한
> Claude Code 활용 방법론입니다. 공식 모범 사례와 실제 시행착오 경험을 함께 녹여냈습니다.
> 한 번 쓰고 끝내는 참고 매뉴얼이 아니라, 직접 활용하며 얻은 배움을 계속 업데이트하는 성장 기록입니다.

---

## 이 글을 읽는 방법

| 현재 상황 | 집중해서 볼 파트 |
|---------|---------|
| Claude Code를 처음 쓰기 시작했다 | 1장 → 5장만 읽어도 충분합니다 |
| 어느 정도 써봤고 더 깊이 활용하고 싶다 | 4장(Skills), 5장(Hooks) 위주로 읽으시면 됩니다 |
| 복잡한 프로젝트를 설계하고 싶다 | 6장 → 8장을 참고하시면 됩니다 |
| "어떤 도구를 써야 할지" 수시로 찾아보고 싶다 | 2장의 의사결정 트리로 바로 이동하시면 됩니다 |

---

<!-- more -->

## 1. 먼저 올바른 멘탈 모델 세우기

많은 분들이 Claude Code를 처음 접할 때 "조금 더 똑똑한 코드 자동 완성 도구" 정도로 생각합니다.
이해가 여기서 멈추면 Claude Code를 제대로 활용하기 어렵습니다.

**올바른 이해는 이렇습니다. Claude Code는 터미널 안에 상주하는 AI 협업 파트너입니다.**

단순히 코드를 작성해 주는 데 그치지 않고 다음 일까지 해냅니다.
- 프로젝트 전체의 구조와 로직을 읽고 이해합니다.
- 직접 스크립트를 작성하고, 명령어를 실행하며, 결과를 확인합니다.
- 오류가 발생하면 스스로 디버깅하고 수정합니다.
- 여러 작업 간에 컨텍스트를 전달하며 유기적으로 협업합니다.

따라서 개발자와 Claude Code의 관계는 "내가 묻고 AI가 답하는" 방식이 아니라, **"내가 요구사항을 제시하면 AI가 실행하고, 내가 최종 검토(게이트키핑)를 맡는"** 관계입니다.

---

## 2. 여섯 가지 도구의 본질과 의사결정 트리

Claude Code는 여섯 가지 확장 메커니즘을 제공합니다.

**가장 핵심적인 기준은 다음 한 가지입니다.**

> CLAUDE.md와 Hooks는 **결정론적(Deterministic)**입니다. 예외 없이 매번 반드시 실행됩니다.
> Skills와 Agents는 **확률적(Probabilistic)**입니다. Claude가 스스로 상황을 판단해 호출 여부를 결정합니다.
> 이 차이가 모든 아키텍처 선택을 좌우합니다.

| 도구 | 본질 | 트리거 방식 | 결정성 |
|------|------|---------|--------|
| **CLAUDE.md** | 프로젝트 영구 메모리 | 매 세션 시작 시 자동 로드 | ✅ 결정론적 |
| **Skills** | 필요 시 로드되는 전문 매뉴얼 | 자동 매칭 또는 `/명령어` | ⚡ 확률적 |
| **Hooks** | 이벤트 기반 강제 가드레일 | 지정 이벤트 발생 시 자동 실행 | ✅ 결정론적 |
| **Subagents** | 독립된 컨텍스트를 갖는 전담 작업자 | 메인 agent가 파생(spawn) | ⚡ 확률적 |
| **MCP** | 외부 세계와 연결하는 인터페이스 | 도구 호출 시 | ✅ 결정론적 |
| **Plugins** | 위 도구들을 묶어 배포하는 패키징 포맷 | 설치 후 적용 | - |

### 도구 선택 의사결정 트리

새로운 요구사항이 생겼을 때 아래 순서대로 스스로에게 질문해 보시기 바랍니다.

```text
이 요구사항을 Claude가 매 세션마다 계속 기억해야 하는가?
    ├── 예 → CLAUDE.md에 작성
    └── 아니오 ↓

"반드시 실행되어야 하는" 강제 규칙(보안/품질 게이트)인가?
    ├── 예 → Hook 사용(결정론적 보장)
    └── 아니오 ↓

반복적으로 수행하는 절차나 작업 매뉴얼인가?
    ├── 예, 내가 실행 시점을 직접 결정 → 수동 트리거 Skill(/명령어)
    ├── 예, Claude가 상황을 판단해 자동 실행 → 자동 트리거 Skill
    └── 아니오 ↓

독립된 컨텍스트가 필요하거나 병렬 실행이 필요한 작업인가?
    ├── 예 → Subagent
    └── 아니오 → 별도 도구 없이 메인 session에서 직접 수행

참고: 외부 서비스(검색/Notion/데이터베이스) 연동이 필요한가? → MCP
     여러 프로젝트에서 설정 세트를 재사용해야 하는가? → Plugin
```

**핵심 요약:**
- 영구 메모리 → CLAUDE.md
- 강제 실행 → Hook
- 재사용 가능한 워크플로우 → Skill
- 컨텍스트 격리 → Subagent
- 외부 서비스 연동 → MCP

---

## 3. CLAUDE.md: 프로젝트 영구 메모리

Claude Code는 시작할 때마다 프로젝트 루트 디렉터리의 `CLAUDE.md`를 자동으로 읽습니다.
개발자와 Claude 사이에 맺어 두는 **장기 약속**으로, 한 번 적어 두면 매 세션마다 적용됩니다.

### 세 가지 계층의 내용

잘 작성된 CLAUDE.md는 아래 세 계층을 모두 담고 있습니다. 어느 하나라도 빠지면 매 세션이 시작될 때마다 Claude를 수동으로 교정해야 합니다.

**1계층: 지도** (Claude가 프로젝트 구조를 파악하도록 안내)
```markdown
Hexo 블로그, Butterfly 테마, GitHub Pages 배포.
글은 source/_posts/에, 테마 설정은 _config.butterfly.yml에 있음.
```

**2계층: 의도** (왜 이렇게 설계했는지 이해하도록 설명)
```markdown
모든 테마 수정은 반드시 _config.butterfly.yml에 작성할 것.
node_modules 내부 테마 파일을 직접 수정하면 안 됨(테마 업그레이드 시 덮어씌워짐).
```

**3계층: 운영 매뉴얼** (작업을 수행하는 구체적인 방법 안내)
```markdown
로컬 미리보기: hexo clean && hexo server
배포: git push(GitHub Actions 트리거, 실행 전 반드시 나에게 확인받을 것)
```

### 다섯 가지 표준 섹션

```markdown
# 프로젝트명 - Claude 가이드

## Critical Rules (필수 준수)
- 모든 테마 수정은 _config.butterfly.yml에 작성하고 node_modules는 건드리지 않음
- git push 전에는 반드시 내 확인을 기다릴 것
- 한 번에 한 가지 작업만 수행하고 완료 및 확인 후 다음 단계로 진행

## 프로젝트 개요
- 기술 스택: Hexo + Butterfly 테마, GitHub Pages 배포
- 주요 디렉터리: source/_posts/(글), _config.butterfly.yml(테마 설정)
- 데이터 흐름: 로컬 작성 → hexo build → GitHub Actions → GitHub Pages

## 작업 방식
- 로컬 미리보기: hexo clean && hexo server
- 배포: git push
- 새 글 작성: hexo new "제목"

## Claude가 자주 저지르는 실수
- 잘못된 예: node_modules 안의 파일을 수정
  올바른 예: 모든 설정은 _config.butterfly.yml에서 수정
- 잘못된 예: 글이 이미 배포되었다고 가정하고 바로 라이브 사이트를 검증
  올바른 예: 먼저 로컬 hexo server로 미리보기 확인 후 push

## 상세 문서 (필요 시 읽기)
- 글쓰기 규칙: .claude/docs/writing-style.md (글 작성 시 참조)
- Hexo 컨벤션: .claude/docs/hexo-conventions.md (설정 변경 시 참조)
```

> **2027-01 점검 보완(경로별 규칙 `.claude/rules/`)**: 팀 저장소에서 하위 디렉터리마다 규칙이 다를 때(프런트엔드 스타일, DB 마이그레이션, 자동화 스크립트 등) 모든 세칙을 루트 `CLAUDE.md`에 몰아넣지 말고 `.claude/rules/*.md`로 분리해 경로 조건을 지정하면 루트 파일을 200줄 이내로 유지하기 훨씬 쉽습니다.

### 간결하게 유지하기: 200줄 이내

연구 결과에 따르면 최신 LLM은 지시사항이 150~200개를 넘어가면 전반적인 주의력이 균일하게 저하됩니다.
게다가 Claude Code 자체 시스템 프롬프트가 이미 약 50개의 지시 슬롯을 차지하고 있습니다.
실제로 우리가 활용할 수 있는 여유 슬롯은 100~150개 남짓입니다.

**CLAUDE.md의 모든 줄은 서로 Claude의 주의력을 두고 경쟁합니다.**

❌ 안티패턴: 700줄짜리 CLAUDE.md에 모든 내용을 전부 몰아넣기
✅ 올바른 방법: 핵심 규칙은 200줄 이하로 유지하고 세부 내용은 `.claude/docs/`로 분리하며, CLAUDE.md에는 "언제 어떤 문서를 읽어야 하는지"만 명시합니다.

### CLAUDE.md를 점진적으로 개선하는 법

CLAUDE.md는 한 번에 완성하는 문서가 아니라, 실제 사용 경험에 맞춰 지속적으로 진화시키는 문서입니다.

**규칙을 추가하는 시점:**
Claude가 같은 유형의 실수를 두 번 이상 반복했을 때 비로소 추가합니다.

**효과적인 규칙 작성법:**

❌ 대안 없이 금지 사항만 작성:
```markdown
절대 generate()를 직접 호출하지 말 것
```
이렇게 적어 두면 문제가 생깁니다. 반드시 호출해야 하는 상황에 맞닥뜨렸을 때 Claude가 어떻게 대처해야 할지 몰라 막혀 버립니다.

✅ 금지 사항 + 대안 함께 제시:
```markdown
generate()를 직접 호출하지 말고 generate_with_system()을 사용할 것.
시스템 프롬프트를 자동으로 주입하며 시그니처가 동일하므로 바로 대체 가능함.
```

**규칙을 Skill로 옮겨야 하는 시점:**
특정 상황에서만 적용되는 규칙(예: "블로그 글을 작성할 때")이라면 CLAUDE.md에 두어 모든 작업의 컨텍스트를 오염시키지 말고, 해당 Skill로 옮기는 것이 좋습니다.

**규칙이 제대로 지켜지는지 확인하는 법:**
Claude의 실행 과정을 관찰하다가 규칙을 어기는 모습을 발견하면, 무작정 규칙을 덧붙이기 전에 기존 규칙이 너무 모호하지는 않은지, 다른 수많은 규칙 속에 묻혀 버린 것은 아닌지 먼저 점검하시기 바랍니다. 때로는 내용을 추가하는 것보다 CLAUDE.md를 간결하게 다듬는 편이 훨씬 효과적입니다.

### CLAUDE.md의 세 가지 계층

```text
~/.claude/CLAUDE.md          ← 사용자 레벨: 모든 프로젝트에 공통 적용(개인 선호, 작업 스타일)
프로젝트 루트/CLAUDE.md       ← 프로젝트 레벨: 현재 프로젝트에 적용(가장 많이 사용)
src/CLAUDE.md                ← 하위 디렉터리 레벨: 해당 디렉터리에서만 적용(대형 모노레포용)
```

프로젝트 수준이 사용자 수준보다 우선하고, 하위 디렉터리 수준이 프로젝트 수준보다 우선합니다.

---

## 4. Skills: 필요할 때 로드되는 전문 매뉴얼

Skills는 Claude Code에서 가장 잘못 쓰기 쉬운 도구입니다.
많은 분들이 처음부터 수많은 Skills를 설계해 두지만, 결국 유지보수 비용만 커지고 실제 효용은 떨어지는 경우가 많습니다.

**올바른 접근 방식은 "먼저 직접 써 보고, 반복이 생겼을 때 추출하기"입니다.**

> 공식 문서에서도 권장하는 워크플로우입니다. 처음에는 Skill 없이 작업을 수행하면서
> 내가 어떤 컨텍스트를 반복적으로 제공하고 어떤 실수를 계속 교정하는지 관찰한 뒤,
> 그 경험을 Skill로 정제합니다.

### Skills의 두 가지 트리거 모드

```yaml
# 수동 트리거: /publish를 직접 입력해야 실행됩니다
---
name: publish
description: 블로그 글을 GitHub Pages에 배포
user-invocable: true
disable-model-invocation: true   # 중요! 부작용이 있는 작업은 자동 트리거 금지
---

# 자동 트리거: Claude가 상황에 맞다고 판단하면 자동으로 로드
---
name: front-matter-check
description: Claude가 source/_posts/ 아래의 markdown 파일을 작성하거나 편집할 때,
             Front Matter 형식과 필수 필드 누락 여부를 자동으로 검사
user-invocable: false
---
```

**`disable-model-invocation: true`에 대하여:**
배포, 발행, 코드 푸시, 데이터베이스 쓰기처럼 부수 효과(side effect)가 있는 작업에는 반드시 이 필드를 설정해야 합니다. Claude가 스스로 "지금 배포해도 되겠다"고 판단해 임의로 푸시해 버리는 상황은 반드시 막아야 합니다.

### description 작성법: 정확성이 핵심입니다

`description`은 두 가지 역할을 동시에 수행합니다. 사용자에게 해당 Skill이 무엇을 하는지 설명하는 동시에, Claude에게 언제 자동으로 트리거해야 하는지 알려 줍니다.

❌ 모호한 설명 → JSON이나 설정 파일까지 가리지 않고 모든 파일에서 트리거됩니다.
```yaml
description: "콘텐츠 품질 검사"
```

✅ 구체적인 설명 → 블로그 글을 작성하거나 편집할 때만 정확히 트리거됩니다.
```yaml
description: "Claude가 source/_posts/ 아래의 .md 파일을 작성하거나 편집할 때,
             Front Matter 형식과 필수 필드를 자동으로 검사"
```

❌ 모호한 설명 → 어떤 코드가 바뀌든 무조건 트리거됩니다.
```yaml
description: "테스트 실행"
```

✅ 구체적인 설명 → 백엔드 코드가 변경된 직후에만 트리거됩니다.
```yaml
description: "Claude가 backend/ 디렉터리 아래의 파일을 수정한 후,
             단위 테스트를 실행하고 결과를 보고"
```

**핵심 패턴:** `description`에 대상 디렉터리, 파일 형식, 트리거 동작을 구체적으로 명시하면 Claude의 매칭 정확도가 눈에 띄게 높아집니다.

### SKILL.md 기본 포맷

```markdown
---
name: new-post
description: 새 블로그 글을 작성합니다. 사용자가 "글을 써 줘" 또는 "새 글 작성"이라고 요청할 때 호출됩니다.
user-invocable: true
disable-model-invocation: false
---

# 새 글 작성

## 실행 단계
1. 글 제목과 주제 확인
2. 글 개요 작성 후 확인 대기
3. 파일 생성: `hexo new "제목"`
4. 개요에 따라 본문 작성
5. 로컬 미리보기 검증: `hexo server`
6. 사용자 확인 후 커밋

## Front Matter 템플릿
---
title: 글 제목
date: YYYY-MM-DD HH:mm:ss
tags: [태그1, 태그2]
categories: [카테고리]
description: 100자 이내 요약
---

## 글쓰기 규칙
(상세 규칙은 .claude/docs/writing-style.md 참조)
```

### Skills 디렉터리 구조

```text
.claude/skills/
  new-post/SKILL.md            # 새 글 작성(수동 트리거)
  publish/SKILL.md             # 배포(수동 트리거, 자동 실행 금지)
  front-matter-check/SKILL.md  # Front Matter 검사(자동 트리거)

~/.claude/skills/              # 전역 Skills, 모든 프로젝트에 적용
  code-review/SKILL.md
```

---

## 5. Hooks: 결정론적 품질 가드레일

Hooks는 Claude Code에서 가장 놓치기 쉬우면서도 설정할 가치가 가장 큰 기능입니다.

**Skills는 권고 사항이므로 Claude가 놓칠 수 있습니다. 반면 Hooks는 물리적인 차단벽으로 100% 실행됩니다.**

> 실험 결과 "`rm -rf`를 절대 실행하지 말 것"을 CLAUDE.md에 적어 두었을 때의 준수율은 약 70% 수준이었습니다.
> 하지만 Hook으로 가로채면 100% 차단됩니다. 보안 규칙에서는 결정성이 확률을 압도합니다.

### Hooks의 동작 원리

Hooks는 Claude Code가 동작하는 핵심 시점에 트리거되며, 총 26종의 라이프사이클 이벤트를 지원합니다. 그중 가장 자주 쓰이는 세 가지는 다음과 같습니다.
- **PreToolUse**: 도구 실행 직전 (실행을 차단할 수 있음)
- **PostToolUse**: 도구 실행 직후 (로깅, 알림 전송)
- **Notification**: Claude가 사용자에게 알림을 보내야 할 때

스크립트는 종료 코드(exit code)로 상태를 전달합니다.
- `exit 0`: 정상 통과, 계속 진행
- `exit 2`: **차단(Block)**, Claude가 차단 사유를 전달받고 다른 방법을 시도함
- 그 외 종료 코드: 경고 표시, 실행은 계속하되 피드백을 전달함

### Hook일까, Skill일까?

| 시나리오 | Hook 사용 | Skill 사용 |
|------|---------|---------|
| 보안 규칙 (우회 불가) | ✅ | ❌ |
| 커밋 전 강제 테스트 | ✅ | ❌ |
| 글쓰기 스타일 점검 | ❌ | ✅ |
| 배포 워크플로우 정의 | ❌ | ✅ (단, 트리거 지점은 Hook으로 보조 가능) |

### 꼭 설정해 둘 Hook 1: 위험 명령어 차단

`.claude/hooks/block-dangerous.sh`:
```bash
#!/bin/bash
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

DANGEROUS_PATTERNS=(
  "rm -rf"
  "git push --force"
  "git push -f"
  "git reset --hard"
  "git clean -fd"
  "DROP TABLE"
)

for pattern in "${DANGEROUS_PATTERNS[@]}"; do
  if echo "$COMMAND" | grep -q "$pattern"; then
    echo "BLOCKED: $COMMAND" >&2
    echo "해당 명령은 위험 목록에 포함되어 있어 실행이 차단되었습니다." >&2
    exit 2
  fi
done

exit 0
```

### 꼭 설정해 둘 Hook 2: 커밋 전 강제 테스트

이 Hook은 "백엔드 테스트 절차가 길어져 컨텍스트를 과도하게 차지하는 문제"를 깔끔하게 해결합니다.
세부 테스트 절차는 참고용으로 Skill에 정리해 두고, "커밋 전 반드시 테스트를 통과해야 한다"는 강제 조건은 Claude의 기억력에 의존하지 않고 Hook으로 보장하는 방식입니다.

`.claude/settings.json`:
```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh"
        }]
      },
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "npm run test || { echo '테스트 실패, 커밋이 금지되었습니다' >&2; exit 2; }"
        }]
      }
    ]
  }
}
```

**중요한 원칙:** Hook 검사는 파일을 수정할 때마다(block-at-write) 거는 것이 아니라, `git commit` 시점(block-at-submit)에 걸어야 합니다.
Claude가 계획한 작업을 끝까지 마무리할 수 있도록 두고, 커밋이라는 최종 게이트에서 한 번에 검증해야 중간에 작업 흐름과 사고가 끊기지 않습니다.

---

## 6. Subagents: 컨텍스트가 격리된 전담 작업자

### 진짜 적합한 시나리오

- 서로 의존성이 없는 여러 독립 작업을 병렬로 처리해야 할 때
- 특정 하위 작업에 대량의 검색과 파일 읽기가 필요해 메인 세션의 컨텍스트를 오염시키고 싶지 않을 때
- 단순 탐색성 작업을 더 빠르고 저렴한 모델에 맡기고 싶을 때

### 직관에 반하지만 중요한 통찰

많은 분들이 작업 유형마다 전용 subagent를 하나씩 만들려고 합니다.
예를 들어 "PythonTests subagent", "FrontendDev subagent" 같은 식입니다.

**대부분의 경우 이는 잘못된 설계이며, 오히려 상황을 악화시킵니다.**

> PythonTests subagent를 따로 만들어 버리면 메인 agent가 테스트 관련 컨텍스트를 직접 볼 수 없게 되어,
> 코드 변경이 전체에 미치는 영향을 종합적으로 추론하기 어렵습니다. 자신이 작성한 코드를 어떻게 검증할지 알기 위해 매번 subagent를 호출해야 하는 상황이 벌어집니다.
> 역할을 분담한다고 생각했지만 실제로는 정보 장벽을 세운 셈입니다.

**더 나은 접근 방식:**
- 테스트 절차는 Skill로 작성해 두고 Claude가 필요할 때 읽게 합니다.
- 내장된 `Task(...)` 도구를 통해 메인 agent가 하위 작업 파생 시점을 스스로 판단하게 합니다.
- 위임 결정을 사람이 대신 내리지 말고 Claude에게 맡깁니다.

### 커스텀 Subagents를 쓸 가치가 있는 경우

- 작업이 완전히 독립적이라 메인 agent의 컨텍스트가 전혀 필요 없을 때
  (예: 문서 페이지 30개를 병렬로 처리할 때, 각 페이지 처리가 서로 영향을 주지 않음)
- 하위 작업에 서로 다른 도구 권한을 부여해야 할 때
  (예: 읽기 전용 권한만 부여한 코드 리뷰 agent)
- 작업 규모가 충분히 커서 전용 설정을 둘 만한 가치가 있을 때

### Subagent 정의 파일 포맷

```yaml
# .claude/agents/doc-processor.md
---
name: doc-processor
description: 단일 문서 페이지를 처리하여 블로그 글 형식으로 변환합니다.
             여러 URL을 일괄 처리해야 할 때 메인 에이전트가 호출합니다.
tools: Read, Write, Bash
model: haiku     # 단순한 작업에는 비용이 저렴한 모델 사용
---

당신은 문서 처리 담당자입니다. URL이 주어지면 다음 작업을 수행하세요:
1. 페이지 콘텐츠 가져오기
2. Hexo 블로그 글 형식으로 변환하기
3. 올바른 Front Matter 추가하기
4. source/_posts/claude-code-docs/ 디렉터리에 저장하기
5. 반환값: 파일 경로 + 글 제목 + 성공 여부
```

---

## 7. MCP: 외부 세계와 연결하기

MCP(Model Context Protocol)는 Claude Code를 외부 서비스와 연결하기 위한 표준 인터페이스입니다.

### MCP가 정말 필요한 시점은?

Claude Code가 외부 시스템에 직접 접근해야 할 때만 연동하면 됩니다.
대부분의 개인 프로젝트에서는 내장 도구(파일 읽기/쓰기, 명령어 실행, 내장 `WebSearch` / `WebFetch`)만으로도 충분합니다.

| 요구사항 | 대응하는 MCP |
|------|---------|
| 브라우저 디버깅 및 스크린샷 | Chrome DevTools MCP / Playwright MCP |
| Notion 읽기/쓰기 | Notion MCP |
| 데이터베이스 조회 | 해당 데이터베이스 MCP(PostgreSQL / MySQL 등) |
| 최신 라이브러리 문서 조회 | Context7 MCP |

### 연동 방법

프로젝트 수준 MCP는 프로젝트 루트 디렉터리의 `.mcp.json`에 통합 설정합니다(사용자 수준은 `~/.claude.json`에 작성하며, `.claude/settings.json`에 넣지 않습니다).

```json
// .mcp.json
{
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp"]
    }
  }
}
```

CLI 명령어로 바로 등록할 수도 있습니다: `claude mcp add context7 -- npx -y @upstash/context7-mcp`.

---

## 8. Plugins: 여러 프로젝트에서 재사용하는 패키징 포맷

Plugins는 Skills + Hooks + MCP를 하나로 묶어 여러 프로젝트에 손쉽게 설치하고 공유할 수 있도록 만든 패키징 포맷입니다.

**Plugins가 필요한 시점은?**
- 동일한 설정 세트를 여러 프로젝트에서 재사용하고 싶을 때
- 직접 구축한 워크플로우를 팀이나 커뮤니티에 공유하고 싶을 때

개인 프로젝트 단계에서는 당장 고민하지 않아도 됩니다. 우선 Skills와 Hooks를 제대로 익히는 것이 먼저입니다.

---

## 9. 작업 관리: TASKS.md

### 서술 상세도: 구현 방식이 아니라 목표만 적기

❌ 잘못된 예시 (구현 방식까지 지정):
```text
Python requests 라이브러리로 웹 페이지를 크롤링하고 HTML을 파싱해 본문을 추출한 뒤 md 파일로 저장
```

✅ 올바른 예시 (목표 + 제약 조건 + 완료 기준 명시):
```text
목표: Claude Code 공식 문서의 모든 페이지를 블로그 글로 변환
제약: 한 번에 한 페이지만 처리하고, 진행 상태를 영구 저장해 컨텍스트 과부하 방지
검수: 모든 글에 올바른 Front Matter가 있고 hexo server로 정상 미리보기 가능해야 함
```

어떤 언어, 어떤 라이브러리, 어떤 방식으로 구현할지는 Claude Code가 스스로 결정하도록 맡깁니다.

### TASKS.md 포맷

```markdown
# 작업 목록

## Session: claude-code-docs
> Claude Code 공식 문서를 블로그 시리즈 글로 정리

### Task 1: 모든 문서 페이지 URL 수집
- 상태: ✅ 완료
- 산출물: state/session-claude-code-docs/task1-output.md
- 목표: 공식 문서 인덱스 페이지에서 모든 하위 페이지 URL 목록 추출
- 검수: urls.txt에 모든 페이지 링크가 올바른 형식으로 포함됨

### Task 2: 페이지별로 블로그 글 변환
- 상태: 🔄 진행 중
- 의존성: Task 1
- 목표: 각 URL마다 Hexo 블로그 글 1편 생성
- 제약: 한 번에 한 페이지만 처리, 진행 상태 영구 저장
- 역추적 전략: guided
- 검수: /front-matter-check skill 검증 통과

--- milestone: 문서 수집 완료 → 시리즈 목차 업데이트, 확인 대기 ---

### Task 3: 시리즈 목차 글 생성
- 상태: ⏳ 대기 중
- 의존성: Task 2
- 목표: 발행된 모든 글의 링크와 소개를 담은 목차 글 작성
- 검수: 모든 링크가 정상적으로 이동함

--- milestone: 전체 완료 → /publish 실행, 확인 대기 ---
```

### 작업 완료 판정 기준

- **일반 작업**: Claude Code가 자체 검증을 마친 뒤 사용자를 방해하지 않고 다음 단계로 진행합니다.
- **마일스톤 지점**: 실행을 멈추고 산출물을 보여 주며, 사용자의 확인을 받은 뒤에만 계속 진행합니다.

### 작업 상태 표기

| 표기 | 의미 |
|------|------|
| `⏳ 대기` | 아직 시작하지 않음 |
| `🔄 진행 중` | Claude Code가 실행 중 |
| `✅ 완료` | 실행 성공 |
| `❌ 실패` | 실행 실패, 조치 필요 |
| `⏸ 일시 중지` | 사람의 개입 대기 중 |

---

## 10. 상태 관리: 2계층 구조

```text
state/
  session-프로젝트명/
    manifest.json       ← 경량: 각 작업 상태, 산출물 경로, 핵심 파라미터
    task1-output.md     ← 중량: task1 전체 출력, 필요할 때 읽기
    task2-output.md     ← task2가 task1-output.md를 읽어 컨텍스트 확보
```

Claude Code는 시작할 때 가벼운 `manifest.json`만 읽고,
문제 원인을 역추적해야 할 때만 구체적인 `taskN-output.md`를 열어 확인합니다.

**manifest.json 예시:**
```json
{
  "session": "claude-code-docs",
  "tasks": {
    "task1": {
      "status": "completed",
      "output_file": "state/session-claude-code-docs/task1-output.md",
      "key_params": { "total_urls": 32, "urls_file": "scripts/urls.txt" }
    },
    "task2": {
      "status": "in_progress",
      "processed": 10,
      "total": 32
    }
  }
}
```

---

## 11. 자동 역추적(Backtracking): 파이프라인 자가 치유

### 세 가지 역추적 전략

```yaml
백트래킹 전략: full      # 완전 자동, 성공할 때까지 무한 백트래킹 (단순·독립 작업)
백트래킹 전략: guided    # 반자동, 매 백트래킹 전 확인 요청 (권장, 복잡한 프로젝트)
백트래킹 전략: manual    # 수동, 실패 시 즉시 중단하고 사용자 결정 대기
```

### guided 모드의 전형적인 흐름

```text
프론트엔드(task3) 실행 중 백엔드 API 호출 실패
    ↓
Claude Code가 오류 분석
    ↓
보고: "백엔드 필드 타입 문제(task2)로 판단됩니다.
       backend/models.py를 수정하려고 하는데 계속할까요? [y/n]"
    ↓
사용자 확인
    ↓
task2 자동 수정 → 재테스트 통과 → task3 재개 → 성공
```

### 두 가지 안전 원칙

- **최대 역추적 깊이: 2단계**. 2단계를 넘어선다는 것은 근본 원인이 불명확하다는 신호이므로 실행을 멈추고 사람의 개입을 기다립니다.
- **수정 후 드리프트(Drift) 점검**: 자동 수정이 끝날 때마다 Claude Code가 어떤 파일을 수정했는지, 이유가 무엇인지, 다른 작업에 영향을 주는지 보고하도록 합니다.

---

## 12. 로그 시스템: Session 단위로 관리하기

```text
logs/
  sessions/
    session-claude-code-docs.md    ← 해당 시리즈 전체 작업 로그(역추적 기록 포함)
    session-fullstack-project.md
  standalone/
    2026-03-11-fix-login-bug.md    ← 일회성 독립 작업
```

### 각 작업의 로그 구조

```markdown
## Task2: 백엔드 API 개발

### 📋 계획
- task1의 schema를 기반으로 CRUD 엔드포인트 생성
- 단계: schema 읽기 → 엔드포인트 생성 → 테스트 작성 → 검증

### ⚙️ 실행 기록
- [10:23] task1-output.md 읽기 ✅
- [10:25] 테스트 실행, 3건 실패
- [10:26] 버그 수정: 필드 타입 불일치 (int → string)
- [10:27] 전체 테스트 통과 ✅

### ✅ 결과 요약
- 산출물: backend/main.py, backend/test_api.py
- 다음 작업으로 전달: API_BASE_URL=http://localhost:8000
```

---

## 13. 컨텍스트 관리: 가득 차기 전에 선제적으로 관리하기

### 세션을 재시작해야 하는 신호

컨텍스트가 완전히 가득 찰 때까지 기다리지 마시기 바랍니다. 아래 신호가 보이면 재시작할 시점입니다.

- Claude가 이미 끝낸 일을 반복하거나 앞서 한 답변과 모순되는 말을 하기 시작함
- CLAUDE.md에 적어 둔 규칙을 무시하기 시작함
- `/context` 사용량이 **60~70%**를 넘어섬 (90% 이상까지 끌지 않기)
- 하나의 완전한 기능 모듈을 끝내고 새로운 모듈을 시작하려 할 때

### 세 가지 재시작 전략

**`/compact` (가능하면 피하기)**
컨텍스트를 자동으로 압축해 주지만 과정이 불투명해 중요한 세부 정보가 유실될 수 있습니다.

**`/clear` + 변경 사항 재정렬 (간단한 재시작)**
세션을 비운 뒤 Claude에게 `git status` / `git diff`에 걸린 파일들을 읽게 해 컨텍스트를 빠르게 복구합니다(원한다면 커스텀 `/catchup` Skill을 만들어 한 번에 실행할 수도 있습니다).
작업이 비교적 단순하고 변경 범위가 소수 파일에 집중되어 있을 때 적합합니다.

**문서화 후 재시작 (복잡한 작업)**
현재 계획과 진행 상황을 `.md` 파일에 기록하게 한 뒤,
`/clear`로 새 세션을 열어 해당 파일을 읽고 이어서 작업합니다.
이것이 바로 TASKS.md + state/ 구조를 설계한 이유입니다.
`manifest.json` 자체가 경량화된 "진행 상태 파일" 역할을 하므로,
새 세션에서는 CLAUDE.md + TASKS.md + manifest.json만 읽어도 전체 맥락을 바로 복원할 수 있습니다.

---

## 14. 전체 프로젝트 구조

```text
프로젝트 루트/
├── CLAUDE.md                        # ≤200줄, 핵심 규칙 + 상세 문서 인덱스
├── TASKS.md                         # 현재 작업 목록
│
├── .mcp.json                        # 프로젝트 레벨 MCP 설정
├── .claude/
│   ├── settings.json                # Hooks 및 권한 설정
│   ├── hooks/
│   │   └── block-dangerous.sh       # 위험 명령 차단(결정론적)
│   ├── skills/
│   │   ├── new-post/SKILL.md        # 글 작성(수동 트리거)
│   │   ├── publish/SKILL.md         # 배포(수동 트리거, 자동 실행 금지)
│   │   └── front-matter-check/      # Front Matter 검사(자동 트리거)
│   │       SKILL.md
│   └── docs/                        # 점진적 공개용 상세 문서
│       ├── writing-style.md         # 글쓰기 스타일(작성 시 CLAUDE.md에서 참조)
│       └── hexo-conventions.md      # Hexo 컨벤션(설정 변경 시 참조)
│
├── state/                           # 작업 상태(2계층 구조)
│   └── session-xxx/
│       ├── manifest.json
│       └── task1-output.md
│
└── logs/                            # 실행 로그(session 단위 구성)
    ├── sessions/
    └── standalone/
```

---

## 15. 단계별 구축: 한 번에 다 만들지 않기

**1단계: 지금 바로 구축하기 (오늘 당장 갖춰야 할 것)**
- CLAUDE.md (200줄 이내로 간결하게 정리)
- `.claude/settings.json` + `block-dangerous.sh` Hook
- TASKS.md (필요할 때마다 작업 생성)

**2단계: 일정 기간 사용해 본 뒤 (반복이 생겼을 때 추가)**
- Skills (Claude를 반복적으로 교정하는 패턴을 관찰한 뒤 추출)
- `.claude/docs/` 하위 세부 문서
- 커밋 전 테스트를 강제하는 Hook

**3단계: 프로젝트가 복잡해진 뒤 (정말 필요할 때 추가)**
- Subagents (병렬 작업 수요가 생겼을 때)
- MCP (외부 서비스 연동이 필요할 때)
- Plugins (여러 프로젝트에 걸쳐 재사용해야 할 때)

---

## 16. 나만의 표준 작업 절차(SOP)

**새 작업을 시작할 때마다:**

1. CLAUDE.md에 업데이트할 내용이 있는지 확인합니다.
2. TASKS.md에 작업을 작성합니다(목표 + 제약 조건 + 완료 기준 + 역추적 전략).
3. `claude`를 실행하고 "TASKS.md를 읽고 첫 번째 대기 중인 작업부터 시작해 줘"라고 지시합니다.
4. 마일스톤 지점에서 산출물을 점검하고 확인한 뒤 다음 단계를 진행합니다.
5. 작업이 끝나면 로그를 확인하고, Claude가 저지른 실수를 CLAUDE.md에 기록합니다.

**Claude가 실수했을 때마다:**

1. 일회성 실수 → 그 자리에서 바로 교정합니다.
2. 반복되는 실수 → CLAUDE.md의 "Claude가 자주 하는 실수" 섹션에 추가합니다(금지 사항 + 대안).
3. 유사 작업의 프로세스 문제 → Skill로 정제합니다.

---

## 17. 흔히 하는 오해와 올바른 방법

| 오해 | 올바른 방법 |
|------|---------|
| Claude Code가 실행할 스크립트를 사람이 미리 다 짜 준다 | 요구사항만 명확히 설명하고 구현 방식은 스스로 결정하게 합니다 |
| CLAUDE.md는 길수록 좋다 | 200줄 이내로 유지하고 세부 내용은 docs/로 점진적 공개(Progressive Disclosure)합니다 |
| 처음부터 모든 Skills를 완벽하게 설계한다 | 먼저 직접 써 보고 반복이 생겼을 때 추출합니다 |
| 보안 규칙을 CLAUDE.md에 적어 둔다 | Claude의 기억력에 맡기지 말고 Hook으로 강제 실행합니다 |
| 완전히 손을 놓고 끝까지 자동 실행시킨다 | 마일스톤을 두고 핵심 지점마다 직접 점검합니다 |
| 오류가 나면 처음부터 다시 시작한다 | state/와 로그를 활용해 중단된 지점부터 이어서 진행합니다 |
| 작업 유형마다 전용 Subagent를 만든다 | Skill + 내장 Task 도구를 사용해 메인 agent가 위임 여부를 스스로 판단하게 합니다 |
| 컨텍스트가 꽉 찬 뒤에야 조치한다 | 신호가 보이면 선제적으로 `/clear` 하고 `manifest.json`으로 진행 상태를 보존합니다 |
| 규칙에 "X를 하지 말 것"만 적는다 | 반드시 대안을 함께 제시합니다. 그렇지 않으면 X가 필요한 상황에서 Claude가 멈춰 섭니다 |

---

*이 글은 실제 사용 과정에서 얻은 새로운 발견을 반영하며 계속 업데이트됩니다.*
*최종 업데이트: 2027-01-02*

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 다음 글: [공식 문서 정독: Claude Code 개요](/ko/2026/03/29/ai-tools/official-docs/claude-overview/)
