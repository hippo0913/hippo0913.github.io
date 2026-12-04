---
title: "Skills: SKILL.md 점진적 로딩과 커스텀 런북 패키지"
date: 2026-11-28 18:30:00
updated: 2026-11-28 18:30:00
tags:
  - Antigravity
  - Gemini
  - Skills 및 Plugins
categories:
  - Antigravity 실전
series: antigravity
series_index: 6
description: "Google Antigravity Skills의 점진적 공개(Progressive Disclosure) 메커니즘, 디렉터리 구조 및 우선순위 탐색 체인을 분석하고, 로컬 내장 Skill 16개와 개인 Skill 디렉터리 실측을 바탕으로 재사용 가능한 프로젝트 단위 워크플로우 패키지를 직접 구성해 봅니다."
cover: /img/antigravity/06-skills-cover.webp
---

이전 글에서 Rules를 다룰 때 한 가지 명확한 상한선을 짚었습니다. 모든 상주 규칙은 총 20,000 토큰 예산을 공유하며, 단일 파일이 24 KB를 초과하면 조용히 잘려 나간다는 점입니다. 그래서 규칙을 작성할 때 거듭 강조한 원칙이 있습니다. **배포 전 점검, 데이터베이스 마이그레이션, 장애 트러블슈팅 같은 다단계 SOP를 `AGENTS.md`에 몰아넣지 않아야 합니다.**

이유는 단순합니다. 평소 화면 문구를 살짝 고치는 작업에는 200줄짜리 데이터베이스 롤백 절차가 전혀 필요하지 않습니다. 하지만 그 내용이 상주 규칙에 들어 있으면 새 세션을 열 때마다 그대로 컨텍스트에 주입됩니다. 토큰 예산만 낭비할 뿐 아니라 정작 중요한 코딩 제약 사항까지 희석해 버립니다.

Antigravity는 이처럼 "평소에는 쓸 일이 없지만 한 번 쓸 때는 정해진 절차를 그대로 따라야 하는" 노하우를 별도의 메커니즘인 **Skills**로 분리했습니다. 이번 글에서는 공식 `skills` / `json_configs` 매뉴얼과 로컬 `agy v1.5.19` 디렉터리 실측 결과를 바탕으로, Skills가 어떻게 토큰을 절약하고 탐색되는지, 어떻게 작성해야 실무에서 탄탄하게 동작하는지, 그리고 자주 빠지는 함정까지 한 번에 정리합니다.

<!-- more -->

![Skills 3단계 점진적 공개와 5단계 탐색 우선순위](/img/antigravity/06-skills-progressive-map.webp)

---

## 1. 왜 Rules만으로는 부족하고 Skills를 분리했을까

똑같이 Agent에게 Markdown 지침을 작성해 주는 방식이다 보니, Antigravity를 처음 접하면 Rules, Skills, Plugins 사이에서 어떤 것을 만들어야 할지 헷갈리기 쉽습니다.

세 가지를 한 표에 나란히 놓고 보면 경계가 아주 명확해집니다.

| 유형 | 대표 경로 | 로딩 방식 | 적합한 시나리오 |
| :--- | :--- | :--- | :--- |
| **Rules** | `AGENTS.md` / `.agents/rules/*.md` | 상주 로딩 또는 경로·조건부 트리거, 20k Rules 예산에 합산 | 언제든 위반할 수 있는 제약 사항, 코드 스타일, 모듈 경계 |
| **Skills** | `skills/<name>/SKILL.md` | 3단계 점진적 공개, 평소에는 1~2줄 요약만 노출하고 필요 시 읽기 | 다단계 운영 매뉴얼(Runbook), 트러블슈팅·배포·마이그레이션 절차 |
| **Plugins** | `plugins/<name>/plugin.json` | 플러그인 패키지 단위로 일괄 활성화·비활성화 및 배포 | 연관된 Skills + Rules + Hooks + MCP를 하나의 패키지로 묶어 저장소 간 재사용 |

Rule과 Skill의 차이를 한 문장으로 정리하면 다음과 같습니다.
- **Rule은 "규칙"입니다.** 무슨 작업을 하든 해당 디렉터리에 들어가거나 특정 유형의 파일을 건드리면 항상 지켜야 하는 기준입니다(예: "이전 마이그레이션 파일 직접 수정 금지", "기본적으로 중국어로 응답").
- **Skill은 "운영 매뉴얼"입니다.** 평소에는 서랍 속에 넣어 두어 책상 공간을 차지하지 않다가, 사용자가 배포를 준비하거나 PR을 리뷰하거나 데이터베이스 마이그레이션을 수행할 때만 Agent가 매뉴얼을 펼쳐 단계별로 스크립트를 실행하고 참조표를 확인하며 검증까지 마칩니다.

---

## 2. 점진적 공개: 수백 줄짜리 매뉴얼이 평소에는 한두 줄만 차지하는 원리

Skills에서 가장 가치 있는 설계는 **점진적 공개(Progressive Disclosure)**입니다. 스킬 호출 과정을 한꺼번에 System Prompt에 쏟아붓지 않고, 필요에 따라 3단계로 나누어 로드합니다.

1. **1단계(상주 요약)**: 세션이 시작될 때 Antigravity는 마운트된 각 Skill의 `name`, `description`, `SKILL.md` 절대 경로만 짧은 목록으로 조합해 프롬프트에 넣으며, **본문은 전혀 읽지 않습니다.** 참조 문서까지 합쳐 수백 KB에 달하는 Skill이라도 평소 컨텍스트에서는 1~2줄(수십 토큰 수준)만 차지합니다.
2. **2단계(온디맨드 확장)**: 입력창에 `/<skill-name>`을 명시적으로 입력하거나, 모델이 사용자의 요청을 분석한 뒤 특정 Skill의 `description`이 현재 작업과 일치한다고 판단하면 그때 `read_file`을 호출해 해당 `SKILL.md` 전문을 읽어 들입니다.
3. **3단계(심층 온디맨드)**: 분량이 큰 프로토콜 문서는 `references/`에, 복잡한 명령은 `scripts/`에, 템플릿은 `resources/`에, 참고 코드는 `examples/`에 분리해 둡니다. 모델은 `SKILL.md`의 특정 단계를 실제로 실행할 때만 링크를 따라 하위 문서를 읽거나 스크립트를 실행합니다. 매뉴얼에서 거치지 않는 분기의 내용은 단 1바이트도 컨텍스트에 들어가지 않습니다.

로컬 `agy v1.5.19`에 내장된 `agy-customizations`를 대상으로 `wc -l -c`로 직접 바이트 수를 측정해 보았습니다.

- 평소 세션 시작 시 주입되는 `name` + `description` + 경로: **약 280바이트**
- 트리거 후 읽는 메인 진입 파일 `SKILL.md`: **109줄 / 5,598바이트**
- 함께 포함된 6개의 세부 문서(`hooks.md` 15.5 KB, `json_configs.md` 4.9 KB, `plugins.md` 4.7 KB, `mcp_servers.md` 3.4 KB, `skills.md` 2.6 KB, `rules.md` 1.8 KB) 총합: **32,954바이트**

예를 들어 "Skill을 어떻게 작성하나요?"라고만 물으면 모델은 5.6 KB짜리 `SKILL.md`를 읽은 뒤 2.6 KB짜리 `skills.md`만 추가로 가져오고, 15.5 KB짜리 `hooks.md`는 아예 건드리지 않습니다. 평소 커스터마이징 시스템을 다루지 않을 때는 이 38 KB 분량이 단 280바이트의 메타데이터만 소비하므로 컨텍스트를 99% 이상 절약할 수 있습니다.

전체 트리거 및 온디맨드 확장 흐름은 다음과 같습니다.

{% mermaid %}
flowchart TD
    U["사용자가 작업 요청 또는 /skill-name 직접 입력"] --> L1["1단계: 상주 Skill 요약 스캔<br/>(name + description + SKILL.md 경로만 포함)"]
    L1 --> M{"명시적 호출 또는 description 일치 여부"}
    M -- "미일치" --> N["모든 Skill 본문을 건너뛰고 일반 요청 처리"]
    M -- "일치" --> L2["2단계: read_file 호출로 SKILL.md 전문 읽기"]
    L2 --> S{"단계 실행에 외부 자료나 스크립트가 필요한가?"}
    S -- "세부 사항 참조 필요" --> R["3단계: 필요 시 references/ 또는 examples/ 읽기"]
    S -- "검사 실행 필요" --> SC["3단계: scripts/ 래핑 스크립트 실행"]
    S -- "순수 단계 안내" --> V
    R --> V["SKILL.md 인수 조건에 따라 결과 검증"]
    SC --> V
    V --> O["근거를 포함한 결론 또는 수정 제안 출력"]
{% endmermaid %}

---

## 3. 표준 디렉터리 구조와 `SKILL.md` Frontmatter 규격

규격에 맞는 Skill은 반드시 `skills/` 하위에 독립된 디렉터리 형태로 배치해야 합니다.

```text
skills/<skill_name>/
├── SKILL.md          # 필수: 메인 지침 및 YAML frontmatter
├── scripts/          # 선택: 실행 가능한 보조 스크립트 (Shell / Python 등)
├── references/       # 선택: 대용량 참고 매뉴얼, 에러 코드표, Checklist
├── examples/         # 선택: 예시 설정 또는 참고 구현
└── resources/        # 선택: 템플릿 파일, 정적 리소스
```

`SKILL.md` 상단에는 반드시 YAML frontmatter가 포함되어야 하며, 핵심 필드는 매우 간결합니다.

```markdown
---
name: release-preflight
description: >-
  Run pre-release checks before cutting a production tag or deploying a service.
  Use when the user asks to prepare a release, verify changelog/version bumps,
  or run pre-deploy verification. Do not use for routine local commits or draft PRs.
metadata:
  icon: verified
---

# Release Preflight Runbook

1. 환경 및 워크스페이스 검증 스크립트 실행: [verify.sh](./scripts/verify.sh)
2. 환경 변수나 데이터베이스 변경 항목이 있으면 필요에 따라 [checklist.md](./references/checklist.md) 참조
```

작성할 때 실수하기 쉬운 세 가지 핵심 포인트를 따로 정리합니다.

1. **`name` (필수)**: 전역적으로 고유한 식별자입니다. 소문자와 하이픈 조합(kebab-case)으로 통일하고, 슬래시 명령어를 입력하거나 충돌을 점검할 때 한눈에 매칭되도록 디렉터리 이름과 일치시키는 것을 권장합니다.
2. **`description` (필수, 가장 중요한 필드)**: 모델이 이 매뉴얼을 펼쳐 볼지 말지를 결정하는 근거는 **오직 이 문단 하나**입니다. 공식 문서에서는 **3인칭**으로 **무엇을 하는지 + 언제 트리거하는지 + 언제 사용하지 말아야 하는지** 세 가지를 분명히 쓰도록 권장합니다. "아주 유용한 배포 도구"처럼 막연하게 쓰지 말고 구체적인 트리거 조건과 제외 경계를 명시해야 합니다.
3. **`metadata` (선택)와 상대 경로 링크**: UI 표시를 염두에 둔 일부 Skill에는 `metadata` 블록이 포함됩니다. 예를 들어 로컬에 내장된 `mcp-app-development/SKILL.md`에는 `metadata.icon: handyman`이 선언되어 있습니다. 본문에서 자체 스크립트나 참조 문서를 가리킬 때는 표준 상대 경로 Markdown 링크(예: `[prepare.sh](./scripts/prepare.sh)`)를 그대로 쓰면 됩니다. 모델이 `SKILL.md`의 절대 경로를 이미 알고 있으므로 스크립트 위치를 정확히 계산해 냅니다.

---

## 4. 탐색 경로, 5단계 우선순위 및 로컬 디렉터리 실측

Antigravity의 Skills 탐색 로직은 Rules와 같은 맥락을 따르지만, 내장 Skill에 대해서는 "명시적 마운트"라는 제약이 하나 더 붙습니다. 이름 충돌이 발생하면(예: 프로젝트와 전역 모두에 `code-review` Skill이 있는 경우) **높은 우선순위가 낮은 우선순위를 그대로 덮어씁니다.**

공식 `agy-customizations` 문서 기준, 높은 순위부터 낮은 순위까지의 5단계 우선순위는 다음과 같습니다.

| 우선순위 | 출처 계층 | 탐색 경로 / 설정 방식 | 설명 |
| :--- | :--- | :--- | :--- |
| **P1** | 워크스페이스 상위 탐색 | `CWD → ... → .git` 경로상의 `.agents/skills/*/SKILL.md` | CWD에 가까울수록 우선, `.agent/`·`_agents/`·`_agent/` 호환 |
| **P2** | 워크스페이스 선언형 설정 | `.agents/skills.json` | 기본 경로 외 디렉터리를 명시적으로 마운트, `entries` + `inherits` + 필터링 지원 |
| **P3** | 전역 디렉터리 탐색 | `~/.gemini/config/skills/` (및 호환 경로 `~/.agents/skills/`) | 로컬의 모든 워크스페이스에서 공통 사용, 활성화된 플러그인 내부의 `skills/`도 함께 로드 |
| **P4** | 내장 Skills | `~/.gemini/antigravity-cli/builtin/skills/` | 클라이언트와 함께 배포되며 **디렉터리 전체 스캔이 아닌 Agent 설정에 따라 명시적 마운트** |
| **P5** | 전역 선언형 설정 | `~/.gemini/config/skills.json` | 로컬의 커스텀 공유 디렉터리를 연결, 우선순위가 가장 낮음 |

{% note info %}
**P4 내장 Skills에 대한 실측 확인**: 로컬 `agy v1.5.19` 환경에서 `ls ~/.gemini/antigravity-cli/builtin/skills/`를 실행하면 총 **16개**의 내장 Skill(`agy-customizations`, `antigravity_guide`, `automation`, `conversations`, `generative_ui`, `mcp-app-development`, `migrate-agent-settings`, `migrate-workflows`, `native_swarm`, `permissioned-github`, `plugin`, `run-workflow`, `swarm_monitor`, `swarm_narrator`, `swarm_pane`, `ui-plugin-navigation`)이 보입니다. 하지만 일반 터미널 세션에서는 시스템 프롬프트에 16개를 전부 넣지 않고 현재 Agent 설정에 필요한 일부(`agy-customizations`, `antigravity-guide`, `conversations`, `run-workflow` 등)만 선택적으로 마운트합니다. 이것이 문서에서 강조하는 "디렉터리 전체 스캔이 아닌 이름 기준 마운트" 방식입니다.
{% endnote %}

아래는 현재 사용 중인 Linux 개발 머신에서 실제로 동작 중인 Skills 디렉터리 배치 실측 화면입니다.

![로컬 내장 및 커스텀 Skills 디렉터리와 SKILL.md 구조 실측](/img/antigravity/06-skills-layout-demo.webp)

네 가지 출처가 각자의 위치에서 깔끔하게 공존하고 있는 모습을 확인할 수 있습니다.
- **로컬 내장 (16개)**: `~/.gemini/antigravity-cli/builtin/skills/`에 위치하며 커스터마이징 가이드, 워크플로우 오케스트레이션, MCP App 개발, 멀티 에이전트 Swarm 협업 등을 다룹니다.
- **개인 전역 커스텀**: `~/.gemini/config/skills/browser-tab-group/`에 위치합니다. `SKILL.md`는 단 34줄(2,642바이트)뿐이며, 세션 제목을 조회해 브라우저 확장 리다이렉트 URL을 조립하는 로직은 `scripts/session-tab-url.py`에 캡슐화한 전형적인 "얇은 설명 + 탄탄한 스크립트" 구조입니다.
- **크로스 툴 호환 디렉터리**: `~/.agents/skills/` 아래의 `code-review`(29줄), `debug-root-cause`(30줄), `git-commit`(25줄)은 모두 1.2~1.7 KB 이내로 유지되어 평소 부담이 거의 없습니다.
- **플러그인 번들 Skills**: 로컬 `abc` 플러그인을 설치하고 활성화하면 `~/.gemini/config/plugins/abc/skills/` 하위의 `accept`, `config`, `connect`, `copy` 4개 스킬이 수동 복사 없이 자동으로 사용 가능 목록에 합류합니다.

---

## 5. 프로젝트 Skill 직접 패키징하기 (모노레포 공유 및 `/learn` 축적 포함)

규격만 봐서는 실전에 바로 적용하기 어렵습니다. 실제 서비스 저장소에 그대로 복사해 쓸 수 있는 **`db-migration-check`** Skill을 직접 만들어 보겠습니다. 데이터베이스 변경 사항을 커밋하거나 배포하기 전에 자동으로 검증하는 용도입니다.

### 1. 디렉터리 구성

```text
.agents/skills/db-migration-check/
├── SKILL.md
├── scripts/
│   └── verify.sh
└── references/
    └── checklist.md
```

### 2. 메인 파일 `SKILL.md` (간결한 진입점 + 명시적 인수 조건)

```markdown
---
name: db-migration-check
description: >-
  Review and verify SQL database migration files before merging or deploying.
  Use when the user creates, edits, or audits files under migrations/, asks to
  check schema changes, or prepares a release involving DB changes. Do not use
  for read-only SQL queries or ORM model refactors with no migration diff.
---

# Database Migration Check

## Steps

1. Run the static checker against changed migration files:
   [verify.sh](./scripts/verify.sh)
   - If the script exits non-zero, stop and inspect every reported file and line.
2. Check rollback safety and lock impact:
   - For high-risk operations (`ALTER TABLE` on core tables, index builds, column drops),
     read [checklist.md](./references/checklist.md) before approving.
3. Verify locally:
   - Run the project's migration dry-run / up-and-down test against a local test DB,
     confirming zero errors and clean `git status`.

## Done Criteria

- Report exact command output from `verify.sh` and the local dry-run.
- Classify findings as Blocker / Warning with `file:line` references.
- Never claim safe if `verify.sh` or dry-run was skipped.
```

### 3. 래핑 스크립트 `scripts/verify.sh` (현재 작업 디렉터리 하드코딩 금지)

```bash
#!/usr/bin/env bash
set -euo pipefail

# 서로 다른 하위 디렉터리에서 호출할 때 경로가 깨지지 않도록 저장소 루트 디렉터리 기준으로 지정
REPO_ROOT="$(git rev-parse --show-toplevel)"
MIG_DIR="${REPO_ROOT}/migrations"

if [ ! -d "$MIG_DIR" ]; then
  echo "ERROR: migrations/ directory not found at ${MIG_DIR}" >&2
  exit 2
fi

CHANGED="$(git -C "$REPO_ROOT" diff --name-only -- migrations/ || true)"
if [ -z "$CHANGED" ]; then
  echo "OK: no modified migration files in working tree."
  exit 0
fi

FAIL=0
while IFS= read -r relpath; do
  [ -f "${REPO_ROOT}/${relpath}" ] || continue
  if grep -Ein 'DROP[[:space:]]+(TABLE|COLUMN)|TRUNCATE[[:space:]]+TABLE' "${REPO_ROOT}/${relpath}"; then
    echo "BLOCKER: destructive DDL detected in ${relpath}" >&2
    FAIL=1
  fi
done <<< "$CHANGED"

exit "$FAIL"
```

### 4. 방대한 세부 기준은 `references/checklist.md`로 분리

테이블 락 등급표, 대용량 테이블 컬럼 추가 시 듀얼 라이트(dual-write) 절차, 데이터베이스 버전별 온라인 DDL 호환성 안내는 모두 `references/checklist.md`에 넣어 둡니다. 일반적인 신규 테이블 생성이나 소규모 변경이라면 모델이 `verify.sh`만 실행하고 끝내므로 수백 줄짜리 참조표를 전혀 읽지 않습니다. 고위험 DDL을 마주쳤을 때만 2단계 지침에 따라 컨텍스트로 불러옵니다.

공식 매뉴얼이 제시하는 4가지 모범 사례와 대조해 보면, 이 예제는 모든 항목을 정확히 충족합니다.
- **점진적 공개**: 메인 파일은 35줄 미만으로 유지하고, 큰 문서는 `references/`에 숨깁니다.
- **복잡한 명령의 스크립트화**: 검증 로직을 `scripts/verify.sh`로 고정해 두어, 모델이 매번 이스케이프 누락 위험이 큰 정규식 파이프라인을 즉석에서 조합하지 않도록 합니다.
- **명시적 검증 단계**: 종료 코드 판정, 로컬 dry-run 실행, 그리고 "미실행 시 안전하다고 보고하지 않는다"는 보고 기준을 명확히 고정합니다.
- **불필요한 기본 상식 배제**: SQL이 무엇인지나 `git diff` 사용법을 가르치지 않고, 오직 우리 팀의 검증 게이트만 담습니다.

### 5. `.agents/skills.json`을 활용한 팀 모노레포 공유

대규모 모노레포에서는 각 서비스마다 스킬을 복제하는 대신, 최상위 `tools/agents/skills/` 같은 공통 디렉터리에 모아 두는 경우가 많습니다. 이때는 저장소의 `.agents/skills.json`에 다음과 같이 선언하면 됩니다.

```json
{
  "inherits": [
    {
      "path": "../platform-standards/skills.json",
      "include_only": ["db-migration-check", "release-preflight"],
      "exclude": ["legacy-deploy"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/skills",
      "exclude": ["experimental-.*"]
    }
  ]
}
```

`docs/json_configs.md`와 실측을 통해 확인한 주요 경로 규칙은 다음과 같습니다.
- `entries`에 지정한 디렉터리는 기본적으로 **1단계 깊이만 스캔**(`<entry>/<skill_name>/SKILL.md`)하며, 무한 재귀 탐색은 하지 않습니다.
- `path`는 절대 경로(`/` 시작), 홈 디렉터리 경로(`~/` 시작), 상대 경로를 모두 지원합니다. 상대 경로는 해당 설정을 선언한 dot-dir이 위치한 디렉터리를 기준으로 먼저 해석하고, 찾지 못하면 저장소 루트로 폴백합니다.
- 하위 디렉터리에서 세션을 시작해도 CWD에서 저장소 루트까지 경로상에 있는 모든 `.agents/skills.json`이 적용되므로, 팀원은 `git pull`만 받으면 바로 사용할 수 있습니다.

### 6. 처음부터 직접 쓰기 번거롭다면 `/learn`으로 역추출하기

Skill을 가장 효율적으로 만드는 방법은 책상 앞에서 빈 문서를 채우는 것이 아니라, **복잡한 작업을 먼저 한 번 끝까지 성공시킨 뒤 `/learn`으로 Skill을 역추출하는 것**입니다.

예를 들어 오늘 30분 동안 Agent와 함께 "Docker 이미지 빌드 → 테스트 레지스트리 푸시 → K8s Pod 로그 확인 → 헬스체크 API 검증" 전체 파이프라인을 뚫으면서 환경 변수 함정 두 개를 해결하고 실행 인자도 하나 수정했다고 가정해 보겠습니다. 문제가 해결되자마자 세션을 닫지 말고 바로 `/learn`을 입력하면 됩니다. 방금 검증을 통과한 유효 절차와 시행착오 경계를 `.agents/skills/<name>/SKILL.md`로 정리해 주고, 필요하면 명령어를 `scripts/`로 빼는 작업까지 함께 처리해 줍니다. 이후 생성된 `description`과 인수 조건만 살짝 다듬어 두면, 다음에 팀원 중 누구든 같은 배포 트러블슈팅을 마주쳤을 때 한 문장만으로 전체 절차를 재사용할 수 있습니다.

---

## 6. Skill 작성 시 가장 흔히 빠지는 5가지 함정

1. **`description`이 너무 넓거나 모호한 경우**
   "개발자가 좋은 코드를 작성하고 버그를 수정하도록 돕습니다"처럼 쓰면 일상적인 대화마다 오작동해 불필요하게 본문을 읽어 들입니다. 반대로 너무 학술적으로 쓰거나 사용자가 실제로 자주 쓰는 키워드(PR, diff, migration, 배포 등)를 빼먹으면 모델이 도무지 매칭하지 못합니다. **해결책**: 3인칭으로 구체적인 트리거 상황 2~3가지를 명시하고, `Do not use for ...` 문장을 덧붙여 제외 경계를 분명히 그어야 합니다.
2. **모든 문서를 하나의 거대한 `SKILL.md`에 몰아넣는 경우**
   에러 코드 사전, 과거 장애 사례, API 필드 표까지 메인 파일에 전부 붙여 넣다 보면 금세 600줄을 넘기게 되고 점진적 공개의 장점이 완전히 무너집니다. **해결책**: `SKILL.md`는 "목차 + 실행 단계 뼈대"(100줄 이내 권장) 역할만 맡기고, 화면 절반을 넘어가는 참고 자료는 모두 `references/`로 분리해 필요할 때만 링크로 읽게 해야 합니다.
3. **스크립트에 현재 작업 디렉터리 기준 상대 경로를 하드코딩하는 경우**
   저장소 루트에서는 잘 돌아가던 `./migrations`나 `./scripts/helper.py`가 `services/order/` 하위 디렉터리에서 `agy`를 실행하는 순간 바로 `No such file or directory` 오류를 뱉습니다. **해결책**: 스크립트 내부에서 자체 리소스는 `SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"`로 찾고, 저장소 루트는 `git rev-parse --show-toplevel`로 구해야 합니다.
4. **"어떻게 할지"만 쓰고 "어떻게 검증할지"와 "실패 시 대응"을 빠뜨리는 경우**
   1-2-3 실행 단계만 있고 검증 신호가 없으면, 모델은 중간에 에러가 나도 "별문제 없어 보인다"고 스스로 판단하고 작업을 끝내 버리기 쉽습니다. **해결책**: 핵심 단계마다 기계적으로 판별 가능한 검증 동작(0이 아닌 종료 코드 발생 시 즉시 중단, 특정 로그 키워드 확인, dry-run 실행)과 명확한 롤백·중단 조건을 함께 적어야 합니다.
5. **MCP나 Hooks까지 묶어 여러 저장소에 배포해야 하는데 Skill 디렉터리만 따로 복사하는 경우**
   어떤 워크플로우가 Skill로 절차를 안내하는 동시에 전용 MCP Server로 외부 API를 호출하고, `PreToolUse` Hook으로 위험한 조작까지 막아야 한다면 `.agents/skills/`만으로는 팀 전체 환경을 한 번에 맞추기 어렵습니다. 이런 복합 요구사항이 생기면 완전한 **Plugin**으로 승격해 패키징·배포하는 것이 맞습니다. 이 부분은 본 시리즈 9편에서 집중적으로 다룹니다.

{% note warning %}
**권한 경계 주의사항**: Rules와 마찬가지로 Skill 역시 프롬프트 계층의 지침일 뿐 권한 방화벽이 아닙니다. 스크립트에 리소스 삭제, 프로덕션 브랜치 푸시, 운영 DB 변경 같은 고위험 동작이 포함되어 있다면 `SKILL.md`에 "먼저 사용자에게 확인을 요청할 것"이라고만 적어 두어서는 안 됩니다. 도구 실행 직전에 강제 차단을 걸려면 다음 글에서 다룰 `hooks.json`을 활용해야 합니다.
{% endnote %}

---

## 시리즈 내비게이션

- 목차: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
- 이전 글: [Rules: `AGENTS.md` / `GEMINI.md` 계층적 탐색과 컨텍스트 예산](/ko/2026/11/28/antigravity/05-rules-agents-md-and-budget/)
- 다음 글: [Hooks: `hooks.json`을 활용한 생명주기 가로채기와 파라미터 재작성](/ko/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)
