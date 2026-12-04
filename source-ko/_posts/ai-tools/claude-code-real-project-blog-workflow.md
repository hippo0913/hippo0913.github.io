---
title: "Claude Code로 블로그를 쓰는 전체 워크플로우: 30편 이상의 글을 관리하는 법"
date: 2026-04-07 13:30:00
updated: 2026-04-07 13:30:00
tags:
  - Claude Code
  - 엔지니어링 실전
categories:
  - AI 도구 시리즈
series: claude-code-advanced
series_index: 8
description: "글 한 편 작성부터 블로그 전체 운영까지. 30편 이상의 글, Skills, Hooks, 자동 배포까지 Claude Code로 블로그를 관리하는 전체 워크플로우를 소개합니다."
cover: /img/covers/claude-practice.webp
---

"Hooks에 대한 글을 한 편 써 줘" — 터미널에 이 한 문장을 입력하면 15분 뒤 글이 자동으로 배포됩니다. 개요 확인, 본문 작성, 빌드 검증, `git push`, GitHub Actions 배포까지 전 과정을 Claude Code가 처리합니다.

이 블로그에는 30편이 넘는 글이 올라와 있지만, 저는 파일을 직접 만들지 않고 `hexo generate`도 수동으로 실행하지 않으며 `git push`조차 직접 입력하지 않습니다. Claude Code에 Skills와 Hooks 설정을 더해 글쓰기 흐름을 최대한 짧게 압축했기 때문입니다.

이 글에서는 제가 구축한 워크플로우를 네 가지 층위로 나누어 소개합니다. 글 한 편을 작성하는 방법, 품질을 지키는 방법, 20편이 넘는 글을 한꺼번에 재작성하는 방법, 그리고 이 설정이 어떤 단계를 거쳐 진화했는지까지 다룹니다. 각 단계마다 바로 복사해 쓸 수 있는 설정 예시도 함께 담았습니다.

<!-- more -->

---

## 기술 스택 한눈에 보기

먼저 전체 그림을 살펴본 뒤, 각 층위를 하나씩 자세히 보겠습니다.

| 계층 | 도구 | 역할 |
|------|------|------|
| 블로그 프레임워크 | Hexo 7.3.0 + Butterfly 5.5.4 | Markdown으로 정적 사이트 생성 |
| 배포 | GitHub Actions | git push 후 자동 빌드 및 배포 |
| 글쓰기 규칙 | CLAUDE.md | 문체, 태그 규칙, 배포 절차 정의 |
| 작업 자동화 | Skills 4개 | 새 글 작성, 새 시리즈 생성, 배포, 글 재작성 |
| 안전장치 | Hooks 4세트 | 위험 명령 차단, 빌드 검증, 스크린샷 검사, 완료 알림 |
| 대량 처리 | Subagent 오케스트레이션 | planner → executor → scorer 자동 반복 |
| 품질 평가 | 채점 설정 + 스크립트 | 정량 30% + 정성 70%, 70점 미만 시 자동 재작성 |

---

## 일상 워크플로우: 새 글 작성하기

### 글 생성: Skill 하나로 뼈대 완성하기

저는 `hexo new`를 직접 입력하지 않고 커스텀 Skill인 `/blog-new-post`를 사용합니다. 이 Skill의 정의 파일은 `.claude/commands/blog-new-post.md`에 있으며, 핵심 흐름은 네 단계뿐입니다.

1. 제목을 바탕으로 개요를 생성하고, **제 확인을 받은 뒤에 다음 단계로 진행**합니다.
2. `yarn hexo new "글 제목"`을 실행해 파일을 생성합니다.
3. CLAUDE.md의 글쓰기 스타일에 맞춰 본문과 Front Matter를 채웁니다.
4. 로컬에서 `hexo server`로 확인한 뒤 제가 "배포해 줘"라고 말할 때까지 대기합니다.

여기서 Front Matter 템플릿은 고정되어 있으며, 모든 글에 다음 항목이 반드시 들어가야 합니다.

```yaml
---
title: 글 제목
date: 2026-04-07 13:30:00
updated: 2026-04-07 13:30:00
tags:
  - 태그1
categories:
  - 카테고리명
description: 100자 이내의 글 요약으로, 홈 카드와 SEO 설명에 표시됩니다
cover: /img/covers/커버-이미지.webp
---
```

초기에는 `picsum.photos`로 랜덤 커버 이미지를 생성했지만, 외부 링크 불안정을 피하고 톤을 통일하며 로딩 속도도 높이기 위해 로컬 `/img/covers/*.webp`로 전부 이전했습니다(이 글의 Front Matter 참고). 이 템플릿을 CLAUDE.md에 고정해 두었기 때문에 Claude는 새 글을 만들 때마다 이를 정확히 따릅니다.

### 본문 작성: 개요부터 먼저 잡기

저는 항상 Claude에게 개요부터 먼저 짜게 하고, 방향을 확인한 뒤에 본문을 쓰게 합니다. Claude를 믿지 못해서가 아니라, 2,000자를 다 쓰고 나서 방향이 어긋난 걸 발견하면 수정하는 편이 새로 쓰는 것보다 훨씬 고통스럽기 때문입니다. 실제 지시는 딱 두 문장입니다.

```text
XXX에 대한 글을 쓰고 싶습니다. 먼저 개요부터 짜서 보여 주세요.
```

개요를 확인한 뒤에는 이렇게 지시합니다.

```text
이 개요대로 본문을 작성해 주세요. CLAUDE.md의 글쓰기 스타일 규칙을 따라 주세요.
```

그러면 Claude가 CLAUDE.md에 정의된 스타일 규칙을 자동으로 참고합니다. 부담 없는 문체, 전문 용어 설명, 코드 블록 언어 지정, 도입부 뒤에 `<!-- more -->` 배치 같은 규칙을 매번 다시 설명할 필요가 없습니다.

### 배포: 명령어 하나로 온라인 반영하기

```bash
/blog-publish
```

이 Skill의 실행 흐름도 깔끔합니다.

1. `git status`와 `git diff --stat`으로 변경 내역 목록을 출력합니다.
2. `yarn hexo clean && yarn hexo generate`로 로컬 빌드를 검증합니다.
3. 확인 후 `git add` → `git commit` → `git push`를 순서대로 실행합니다.

푸시 후 약 1분이 지나면 GitHub Actions가 자동으로 빌드를 마치고 글이 온라인에 반영됩니다.

**아이디어 구상부터 배포까지 전체 과정은 15~30분**(글 길이에 따라 다름)이면 끝납니다. 그사이 제가 직접 개입하는 단계는 개요 확인과 배포 확인, 딱 두 번뿐입니다.

---

## 품질 보장: Hooks 안전망

글쓰기 흐름 자체는 단순해 보이지만, 실제로 운영해 보면 사고가 나기 쉬운 지점이 몇 군데 있습니다. 제가 구성한 Hooks 설정이 대부분의 문제를 미리 막아 주었습니다. 먼저 `.claude/settings.json`에 들어 있는 전체 Hooks 설정부터 보겠습니다.

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{ "type": "command", "command": ".claude/hooks/block-dangerous.sh" }]
      },
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "hexo clean && hexo generate 2>&1 | tail -5 || { echo '빌드 실패, 커밋이 금지되었습니다' >&2; exit 2; }"
        }]
      },
      {
        "matcher": "Edit|Write|MultiEdit",
        "hooks": [{ "type": "command", "command": ".claude/hooks/protect-files.sh" }]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Write|Edit|MultiEdit",
        "hooks": [{ "type": "command", "command": ".claude/hooks/screenshot-hook.sh" }]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          { "type": "command", "command": ".claude/hooks/notify.sh" },
          { "type": "command", "command": ".claude/hooks/feishu-notify.sh" }
        ]
      }
    ]
  }
}
```

### Hook 1: 위험 명령 차단

한 번은 Claude가 캐시를 정리하려고 `rm -rf node_modules`를 실행하려 한 적이 있습니다. 명령 자체에 문제가 있는 것은 아니지만, AI가 프로젝트 안에서 재귀 삭제를 마음대로 실행하도록 두고 싶지는 않았습니다. `block-dangerous.sh`의 핵심 로직은 블랙리스트를 유지하는 것입니다.

```bash
DANGEROUS_LIST="
rm -rf|재귀적 강제 삭제
git push --force|강제 푸시
git reset --hard|하드 리셋
git clean -fd|미추적 파일 정리
DROP TABLE|데이터 테이블 삭제
mkfs|파일 시스템 포맷
"

while IFS='|' read -r pattern desc; do
  if echo "$COMMAND" | grep -qE "(^|;|&&|\|\|)\s*${pattern}"; then
    echo "위험 명령이 차단되었습니다: $desc — 실행이 필요하면 수동으로 진행하세요"
    exit 2  # exit 2 = 차단
  fi
done <<< "$DANGEROUS_LIST"
```

이 Hook이 작동하면 Claude는 위험 명령이 차단되었다는 안내 메시지를 받고, 스스로 안전한 대안으로 방향을 바꿉니다. 이 Hook 덕분에 `rm -rf`를 최소 3번, `git reset --hard`를 1번 막아 냈습니다.

### Hook 2: 빌드 검증

`git commit`을 실행하기 전에 Hook이 자동으로 `hexo generate`를 돌립니다. 빌드가 실패하면 커밋 자체가 차단됩니다.

실제로 겪었던 시행착오가 있습니다. 어떤 글의 Front Matter에서 `tags` 필드의 들여쓰기를 하나 빠뜨렸는데, 로컬에서는 눈치채지 못하고 그대로 푸시했다가 메인 페이지가 통째로 404가 되어 버렸습니다. 빌드 검증을 추가한 뒤로는 이런 문제가 커밋 전에 바로 걸러지면서 최소 5번의 운영 장애를 예방했습니다.

### Hook 3: 파일 보호

`protect-files.sh`는 보호 대상 파일 목록을 관리하며, Claude가 `.env`, `settings.json`, 락 파일 같은 민감한 설정 파일을 건드리지 못하게 막습니다. 한 번은 Claude가 `yarn.lock`을 "최적화"해 주려 했는데 이 Hook이 딱 막아 세웠습니다.

### Hook 4: 스크린샷 검사 + 완료 알림

글을 수정하면 Puppeteer로 자동 스크린샷을 찍어 커밋 전에 실제 렌더링 결과를 바로 확인할 수 있게 했습니다. 작업이 끝나면 데스크톱 알림과 Feishu 알림이 오도록 설정해 두었기 때문에, Claude가 백그라운드에서 글을 쓰는 동안 터미널만 쳐다보고 있을 필요가 없습니다.

### Hooks 요약

| Hook | 트리거 시점 | 차단 대상 | 실제 작동 횟수 |
|------|----------|----------|-------------|
| block-dangerous.sh | PreToolUse Bash | rm -rf, git push --force 등 | 3회 이상 |
| hexo generate | PreToolUse git commit | 빌드가 실패하는 커밋 | 5회 이상 |
| protect-files.sh | PreToolUse Edit/Write | .env, settings.json 등 | 2회 이상 |
| screenshot-hook.sh | PostToolUse Edit/Write | 없음(순수 검증) | 글 수정 시마다 |
| notify.sh | Stop(작업 완료) | 없음(순수 알림) | 작업 완료 시마다 |

---

## 대량 작업: Subagent로 27편 일괄 재작성하기

블로그 작업량이 가장 많았을 때는 공식 문서 정독 글 27편을 한꺼번에 재작성해야 했습니다. 손으로 한 편씩 고치면 최소 이틀은 걸릴 분량이었지만, Subagent 방식으로 2시간 만에 끝냈습니다.

### 오케스트레이션 구조

`/doc-rewrite` Skill이 3계층 Agent 협업을 오케스트레이션합니다.

```text
planner(계획 수립기) → executor(실행기) → scorer(채점기)
```

1. **플래너(planner)**: 기존 글을 읽고 → 공식 문서 URL에서 원문을 가져와 → 재작성 계획을 수립합니다.
2. **실행기(executor)**: 계획에 따라 글을 재작성합니다(각 Subagent가 한 편씩만 담당하므로 서로 간섭하지 않습니다).
3. **채점기(scorer)**: 정량 채점(코드 블록 수, 글자 수, 설정 예시 등)과 정성 채점(LLM이 내용의 깊이와 코드 실용성을 평가)을 함께 수행합니다.

70점 미만인 글은 자동으로 다음 라운드 재작성에 들어가며, 최대 3회까지 반복합니다. 진행 상태 파일에는 각 글의 상태와 점수가 기록됩니다.

### 채점 설정

채점 기준은 `.claude/scoring/profiles/official-doc.yaml`에 정의되어 있습니다.

```yaml
quantitative:
  weight: 0.3
  checks:
    - id: codeBlocks      # 코드 블록 >= 2개, 20점
      threshold: 2
      score: 20
    - id: configExamples  # 설정 예시 >= 1개, 15점
      threshold: 1
      score: 15
    - id: tables          # 표 >= 1개, 15점
      threshold: 1
      score: 15
    - id: wordCount       # 본문 글자 수 >= 1000, 20점
      threshold: 1000
      score: 20
    - id: platitudes      # 상투적 표현 수 <= 0, 15점
      patterns: ['상투적 표현 패턴 A', '상투적 표현 패턴 B']  # 예시: 실제 사용 시 탐지할 상투적 표현 패턴으로 교체
      score: 15
qualitative:
  weight: 0.7
  dimensions:
    - id: contentDepth      # 콘텐츠 충실도, 25점
    - id: codeUsability     # 코드 실용성, 25점
    - id: personalExperience # 개인 경험의 진정성, 20점
pass:
  threshold: 70
  maxIterations: 3
```

정량 점수가 30%, 정성 점수가 70% 비중을 차지합니다. 정량 항목은 스크립트가 자동으로 검사하고, 정성 항목은 LLM이 세부 평가 기준에 따라 점수를 매깁니다. 두 점수를 가중 합산했을 때 70점 미만이면 자동으로 재작성합니다.

### 실제 결과 데이터

27편 모두 기준을 통과했고, 평균 점수는 88.6점이었습니다.

| 지표 | 수치 |
|------|------|
| 총 글 수 | 27편 |
| 1차 통과율 | 100%(27/27) |
| 평균 점수 | 88.6점 |
| 최고 점수 | 93점(cli-reference, common-workflows, claude-overview) |
| 최저 점수 | 78.3점(claude-quickstart) |
| 평균 소요 시간 | 약 4분/편 |
| 총 소요 시간 | 약 2시간(수작업 시 최소 2일) |

---

## 설정 진화 과정

이 설정들은 처음부터 한 번에 완성한 것이 아닙니다. 모든 설정은 실제 운영 중에 부딪힌 문제에서 출발했습니다.

| 단계 | 계기 | 추가한 설정 | 해결한 문제 |
|------|----------|----------|------------|
| 1단계: 맨몸 시작 | 블로그 글쓰기 시작 | CLAUDE.md(10줄) | Claude가 글쓰기 스타일과 프로젝트 구조를 모름 |
| 2단계: 자동화 | 글 4편을 쓰고 번거로워짐 | Skill 3개 | 매번 파일 생성, 템플릿 입력, 커밋·푸시가 반복됨 |
| 3단계: 가드레일 추가 | 빌드 실패 코드를 2번 푸시함 | Hooks 3세트 | 빌드 실패로 인한 404 장애, Claude가 rm -rf를 실행하려던 상황 |
| 4단계: 규모 확장 | 문서 20편 이상 재작성 필요 | Subagent 오케스트레이션 + 채점 시스템 | 수작업 속도가 너무 느리고 품질 편차가 큼 |

핵심 원칙은 **처음부터 풀세트를 구축하려 하지 않는 것**입니다. 가장 단순한 CLAUDE.md로 먼저 시작하고, 불편함이나 문제가 생길 때마다 해당하는 자동화를 하나씩 붙이면 됩니다. 1단계의 10줄짜리 설정만으로도 글을 쓰는 데는 충분했고, 그 뒤의 모든 단계는 실제로 "아파 본 뒤에" 추가한 것입니다.

---

## 바로 가져다 쓸 수 있는 패턴

Hexo, Hugo, Jekyll 중 어떤 도구를 쓰든 핵심 패턴은 그대로 적용할 수 있습니다.

### 최소 시작 구성: CLAUDE.md

반드시 있어야 하는 설정 파일은 이것 하나뿐입니다. 최소 템플릿은 다음과 같습니다.

```markdown
# CLAUDE.md

## 프로젝트 정보
- 프레임워크: Hexo/Hugo/Jekyll (사용 중인 도구 선택)
- 배포: git push → 자동 빌드

## 글쓰기 규칙
- 어조: 친근하고 명료하게, 동료에게 설명하듯 작성
- 모든 코드 블록에 언어 태그 필수
- Front Matter에 title/date/tags/description 필수 포함

## 배포 절차
git add source/_posts/해당-파일
git commit -m "post: 글 제목"
git push
```

### Skill 구조

반복 작업을 Skill로 정의해 `.claude/commands/` 디렉터리에 두면 파일 이름이 그대로 명령어 이름이 됩니다. 핵심 구조는 세 부분으로 나뉩니다.

```markdown
# Skill 이름

## 사용법
/blog-xxx

## 실행 흐름
1. 첫 번째 단계에서 수행할 작업
2. 두 번째 단계에서 수행할 작업
...

## 주의 사항
- 예외 및 경계 조건
```

Skill의 본질은 구조화된 프롬프트입니다. 특정 명령을 받았을 때 어떤 순서대로 실행해야 하는지 Claude에게 알려 주는 역할을 합니다.

### Hook 최소 설정

가장 실용적인 Hook은 "빌드 검증"으로, `git commit` 전에 자동으로 빌드를 검사합니다.

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "cd \"$CLAUDE_PROJECT_DIR\" && your-build-command 2>&1 || { echo '빌드 실패, 커밋이 금지되었습니다' >&2; exit 2; }"
        }]
      }
    ]
  }
}
```

`your-build-command` 자리에 본인의 빌드 명령(`hexo generate`, `hugo`, `jekyll build`)만 넣어 주면 가장 기본적인 안전망이 완성됩니다.

---

## 시리즈 탐색

- 목차: [Claude Code 실전 심화 · 목차](/ko/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 이전 글: [Claude Code로 Go 백엔드 프로젝트 처음부터 구축하기](/ko/2026/04/07/ai-tools/claude-code-real-project-go-backend/)
- 다음 글: [나만의 Claude Code 상태 표시줄 만들기: 셸 스크립트 하나의 탄생](/ko/2026/04/17/ai-tools/claude-code-custom-statusline/)
