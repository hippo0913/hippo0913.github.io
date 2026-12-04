---
title: "공식 문서 정독: Desktop 빠른 시작"
date: 2026-03-15 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - MCP 및 도구 통합
categories: [AI 도구 시리즈]
series: claude-code
series_index: 14
description: "Claude Code Desktop은 CLI 버전의 그래픽 인터페이스 강화판으로, 시각적 diff 리뷰, 내장 앱 미리보기, PR 자동 수정 및 병합, 병렬 세션(Git worktree 격리), 예약 작업을 지원합니다. 이 글에서는 공식 빠른 시작 가이드를 정독하고 실전 시행착오 경험을 덧붙입니다."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/ko/desktop-quickstart
---

> hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다. 이번 편에서는 CLI 버전을 그래픽 인터페이스로 감싼 데스크톱 클라이언트인 Desktop 앱을 다룹니다. 터미널에서 diff를 확인하는 것이 번거로운 분들에게 특히 잘 맞습니다.

---

## 1. 이 기능은 무엇인가

Claude Code Desktop은 Anthropic이 출시한 데스크톱 앱으로, Claude Code 엔진이 내장되어 있어 Node.js를 별도로 설치하지 않아도 바로 사용할 수 있습니다. CLI 버전과 모든 설정(`CLAUDE.md`, MCP servers, hooks, skills, settings)을 공유하며 동시에 실행할 수 있어 서로 대체하는 관계가 아닙니다.

Desktop은 CLI를 기반으로 여러 그래픽 기능을 추가했습니다. 시각적 diff 리뷰(파일별로 변경 내용을 확인하고 인라인 코멘트까지 작성 가능), 내장 앱 미리보기(dev server를 실행해 Claude가 화면을 직접 확인), PR 상태 모니터링(CI 실패 시 자동 수정, 통과 시 자동 병합), 병렬 세션(여러 작업을 각각 독립된 Git worktree에서 실행)이 대표적입니다. 한마디로 요약하면 핵심 엔진은 완전히 동일한 CLI의 그래픽 강화판입니다.

<!-- more -->

---

## 2. 공식 튜토리얼 정독

### 2.1 세 가지 탭과 설치

Desktop 앱에는 역할이 다른 세 가지 탭이 있습니다.

| 탭 | 기능 | 적합한 시나리오 | 파일 접근 권한 |
|---|---|---|---|
| **Chat** | claude.ai와 동일한 순수 대화 경험 | 일상 질의응답, 지식 검색 | 없음 |
| **Cowork** | 원격 VM에서 실행되는 클라우드 자율 Agent | 앱을 닫은 뒤에도 계속 실행해야 하는 장시간 작업 | 독립된 클라우드 환경 |
| **Code** | 로컬 대화형 코딩 어시스턴트 | 코드 수정, 리팩터링, 디버깅 | 로컬 프로젝트 파일 |

이 글에서는 Claude Code의 핵심 활용 영역인 **Code** 탭을 중심으로 설명합니다.

**설치 방법**: Desktop 앱에는 Claude Code가 내장되어 있으므로 다운로드해 설치하기만 하면 됩니다. 터미널에서 CLI도 함께 사용하고 싶다면 아래와 같이 추가로 설치할 수 있습니다.

```bash
# macOS / Linux
npm install -g @anthropic-ai/claude-code

# macOS에서는 Homebrew 사용도 가능
brew install claude-code
```

두 버전을 설치하면 동일한 설정을 자동으로 공유하므로 별도의 추가 설정이 필요하지 않습니다.

### 2.2 핵심 기능 훑어보기

Code 탭을 열고 프로젝트 폴더를 선택하면 바로 대화를 시작할 수 있습니다. 일상 개발에서 가장 자주 사용하는 기능은 다음과 같습니다.

| 기능 | 실행 방법 | 설명 |
|---|---|---|
| 중단 및 방향 수정 | 중지 버튼을 클릭하고 바로 수정 지시 입력 | Claude가 끝날 때까지 기다리지 않고 언제든 개입해 방향 조정 |
| 컨텍스트 추가 | 입력창에 `@filename` 입력 또는 파일 드래그 앤 드롭 | Claude가 더 많은 관련 코드를 참고하도록 제공 |
| Skills 재사용 | `/` 입력 또는 + 클릭 → Slash commands | 프로젝트에 미리 정의된 명령 템플릿 호출 |
| diff 리뷰 | `+12 -1` 변경 표시기 클릭 | 파일별로 변경 내역을 확인하며 인라인 코멘트와 AI 자체 리뷰 지원 |
| 권한 모드 | Ask / Auto accept / Plan 전환 | 각 작업마다 사용자 승인이 필요한 수준 제어 |

권한 모드는 Claude가 작업을 수행하기 전에 어느 수준까지 사용자 확인을 받을지 결정합니다.

| 모드 | 동작 | 권장 시나리오 |
|---|---|---|
| **Ask permissions** | 모든 파일 편집과 명령 실행마다 사용자 승인 요청 | 신규 사용자, 중요 프로젝트 |
| **Auto accept edits** | 파일 편집은 자동 수락, 명령 실행은 계속 확인 요청 | 빠른 반복 개발 |
| **Plan Mode** | 분석과 계획 수립만 수행하며 코드 수정이나 명령 실행 금지 | 대규모 리팩터링 전 사전 설계 |
| **Auto** | 백그라운드 보안 검사로 자동 검증해 팝업 최소화 | Team 플랜 사용자 |
| **Bypass permissions** | 어떠한 확인 팝업도 표시하지 않음 | 샌드박스 또는 가상 머신 환경 전용 |

> Cowork(원격 세션)는 Auto accept edits와 Plan Mode를 지원하며, Ask permissions는 지원하지 않습니다.

### 2.3 미리보기, PR 모니터링 및 병렬 세션

이 세 가지는 CLI 대비 Desktop만의 차별화된 기능이므로 별도로 자세히 살펴볼 가치가 있습니다.

**Preview(앱 미리보기)**

Preview 드롭다운 메뉴를 클릭하면 Desktop이 내장 브라우저에서 dev server를 실행합니다. Claude가 직접 앱 화면을 확인하고 API를 테스트하며 로그를 점검하고 스크린샷을 비교할 수 있으므로, 개발자가 "화면이 어떻게 생겼는지" 일일이 글로 설명할 필요가 없습니다.

Preview의 서버 설정은 `.claude/launch.json`에 저장합니다.

```json
{
  "version": "0.0.1",
  "configurations": [
    {
      "name": "web",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "dev"],
      "port": 3000,
      "autoPort": true
    }
  ]
}
```

모노레포(monorepo) 프로젝트라면 여러 서버를 등록하고 `cwd` 필드로 하위 디렉터리를 지정할 수 있습니다.

```json
{
  "version": "0.0.1",
  "configurations": [
    {
      "name": "frontend",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "dev"],
      "cwd": "apps/web",
      "port": 3000,
      "autoPort": true
    },
    {
      "name": "api",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "start"],
      "cwd": "server",
      "port": 8080,
      "autoPort": false
    }
  ]
}
```

`launch.json`의 주요 필드는 다음과 같습니다.

| 필드 | 필수 여부 | 설명 |
|---|---|---|
| `name` | 예 | 서버의 고유 식별자 |
| `runtimeExecutable` | 예 | 실행할 명령어 (`npm`, `yarn`, `node` 등) |
| `runtimeArgs` | 예 | 명령어에 전달할 인수 배열 (`["run", "dev"]` 등) |
| `port` | 아니오 | 수신 대기 포트, 기본값 3000 |
| `cwd` | 아니오 | 프로젝트 루트 디렉터리 기준 상대 작업 디렉터리, 모노레포에서 사용 |
| `autoPort` | 아니오 | 포트 충돌 시 사용 가능한 포트를 자동으로 탐색, 기본값 true |

**PR 모니터링**

PR을 열면 세션 안에 CI 상태 표시줄이 나타납니다. Claude는 GitHub CLI로 검사 결과를 폴링합니다.

| 기능 | 발동 조건 | 설명 |
|---|---|---|
| **Auto-fix** | CI 검사 실패 | Claude가 오류 로그를 자동으로 읽고 반복해서 수정 |
| **Auto-merge** | 모든 검사 통과 | Squash Merge 방식으로 PR을 자동 병합 |

활성화 방법: CI 상태 표시줄에서 Auto-fix와 Auto-merge 스위치를 켜면 됩니다. 단, Auto-merge를 사용하려면 먼저 GitHub 저장소 설정에서 "Allow auto-merge" 옵션을 활성화해야 합니다.

**병렬 세션**

사이드바에서 새 Code 세션을 열면 각 세션이 독립된 Git worktree에서 실행되므로 코드가 서로 간섭하지 않습니다. 여러 독립 작업을 동시에 처리할 때(예: 한쪽에서는 버그를 수정하고 다른 한쪽에서는 새 기능을 구현) 매우 유용합니다. 예약 작업(scheduled tasks)과 결합하면 매일 자동으로 코드 리뷰를 실행하거나 매주 의존성 버전을 점검하는 워크플로우도 구성할 수 있습니다.

### 2.4 CLI와 Desktop 기능 비교

Desktop과 CLI는 동일한 엔진을 구동하므로 대부분의 작업에 서로 대응하는 방식이 존재합니다.

| 기능 | CLI 방식 | Desktop 방식 |
|---|---|---|
| 세션 시작 | `claude` | 앱 실행 → Code 탭 |
| 디렉터리 지정 | `claude /path/to/project` | 프로젝트 폴더 선택 |
| 편집 자동 수락 | `claude --auto` | 권한 모드에서 Auto accept edits 선택 |
| Plan 모드 | `claude --plan` | 권한 모드에서 Plan 선택 |
| 파일 추가 | 커맨드라인 인수 또는 `@file` | `@filename` 입력 또는 파일 드래그 앤 드롭 |
| Skills 사용 | `/skill-name` | `/` 입력 또는 + 클릭 → Slash commands |
| diff 확인 | 터미널 diff 출력 | 시각적 diff 뷰(파일별 보기 + 인라인 코멘트) |
| 백그라운드 작업 | 없음 | Cowork 탭 |

Desktop에서 아직 지원하지 않는 기능으로는 `--print`(비대화형 출력), `--output-format json`(JSON 형식 출력), `--resume`(이전 세션 재개)이 있습니다. 이들은 CI 및 스크립트 자동화 시나리오에 특화된 CLI 전용 기능입니다.

---

## 3. hippo의 실전 경험

> hippo: 아래는 제가 Desktop 버전을 사용하며 직접 겪은 시행착오 기록입니다.

### 3.1 시행착오 기록과 해결 방법

**Preview 설정 시행착오**

제 블로그 프로젝트는 Hexo 프레임워크를 사용하며, 시작 명령어가 흔한 `npm run dev`가 아니라 `yarn dev`입니다. Desktop이 올바른 시작 명령어를 자동 감지하지 못해 Preview가 계속 동작하지 않았습니다. 나중에 `settings.json`으로 대체 설정을 지정할 수 있다는 사실을 알게 되었습니다.

```json
{
  "preview": {
    "command": "yarn dev",
    "port": 4000,
    "readyPattern": "Hexo is running"
  }
}
```

이 설정의 의미는 `yarn dev`를 실행하고 4000 포트를 수신 대기하며, 터미널 출력에 `Hexo is running`이 포함되면 서비스가 준비된 것으로 판단하라는 뜻입니다. `launch.json` 방식이 제대로 작동하지 않는다면 이 `settings.json` 대체 방안을 시도해 보시기 바랍니다.

**병렬 세션의 학습 비용**

처음에 병렬 세션 두 개를 띄웠을 때 양쪽 코드가 서로 달라서 버그인 줄 알았습니다. 실제로는 Desktop이 Git worktree로 격리하기 때문에 각 세션이 자기만의 worktree 안에서 작업하는 구조였습니다.

```bash
# 현재 worktree 목록 확인
git worktree list

# 출력 예시:
# /home/user/project                  abc123 [master]
# /home/user/project/.claude/worktrees/xyz789  xyz789-feature
# /home/user/project/.claude/worktrees/def456  def456-bugfix
```

각 worktree는 완전한 작업 디렉터리 사본이므로 코드 수정이 서로 영향을 주지 않습니다. 다만 동일한 원격 저장소를 공유하기 때문에 코드를 푸시할 때 브랜치 이름이 충돌하지 않도록 주의해야 합니다. 사용이 끝난 worktree는 디스크 공간을 차지하지 않도록 제때 정리하는 것이 좋습니다.

**CLI에서 Desktop으로 세션 전환**

터미널에서 작업하다가 Desktop으로 옮겨 시각적 diff를 보고 싶을 때는 CLI에서 `/desktop`을 입력하면 현재 세션이 Desktop으로 전환되어 열립니다. 이 기능은 macOS와 Windows에서만 지원됩니다.

### 3.2 실전 팁

- **CLI + Desktop 동시 활용**: 설정이 완전히 공유되므로 터미널에서는 빠른 명령을 실행하고 Desktop에서는 시각적 리뷰를 진행하며 각자의 장점을 살릴 수 있습니다.
- **대규모 변경 전 Plan 모드 전환**: Claude에게 먼저 계획을 세우게 한 뒤 문제가 없다고 확인되면 Ask 또는 Auto accept로 전환해 실행합니다.
- **방향이 어긋나면 즉시 중단**: Claude가 작업을 마칠 때까지 기다리지 말고 중지 버튼을 눌러 바로 수정 지시를 입력하면 토큰과 시간을 모두 아낄 수 있습니다.
- **Preview로 프론트엔드 변경 검증**: "버튼이 왼쪽으로 치우쳤습니다"처럼 글로 설명하는 대신 Claude가 직접 dev server를 띄워 화면 결과를 확인하게 하는 편이 훨씬 효율적입니다.

---

## 4. 자주 묻는 질문

**Q: Desktop과 CLI를 동시에 사용할 수 있습니까?**

A: 가능합니다. 동일한 엔진을 실행하며 모든 설정을 공유합니다. `CLAUDE.md`, MCP servers, hooks, skills가 양쪽 모두에서 그대로 적용됩니다. 심지어 같은 프로젝트에 CLI와 Desktop을 동시에 열어 두어도 문제없습니다.

**Q: Preview가 동작하지 않을 때는 어떻게 점검합니까?**

A: 아래 체크리스트를 순서대로 확인해 보시기 바랍니다.
1. dev server 명령어가 정확한지 확인합니다(`npm run dev`인지 `yarn dev`인지 등).
2. 해당 포트를 다른 프로그램이 이미 점유하고 있는지 확인합니다.
3. `settings.json` 설정을 사용한다면 `readyPattern`이 dev server의 실제 출력과 일치하는지 확인합니다.
4. 올바른 프로젝트 디렉터리에서 세션을 열었는지 확인합니다.
5. `launch.json`이 동작하지 않는다면 앞선 섹션의 `settings.json` 대체 방안을 시도해 봅니다.

**Q: Cowork와 Code의 차이는 무엇입니까?**

A: Cowork는 작업을 클라우드 VM으로 보내 실행하므로 앱을 닫아도 작업이 계속 진행됩니다. 실시간 개입이 필요 없는 장시간 작업에 적합합니다. 반면 Code는 로컬에서 실행되며(Auto accept를 켜지 않은 한) 매 작업마다 사용자의 승인을 거치므로 세밀한 제어가 필요한 코딩 작업에 알맞습니다.

**Q: CLI에서 Desktop으로 넘어가려면 무엇을 해야 합니까?**

A: 별도 마이그레이션이 필요하지 않습니다. 양쪽이 동일한 설정 파일 체계를 그대로 공유합니다.

| 설정 파일 | 위치 | 설명 |
|---|---|---|
| `CLAUDE.md` | 프로젝트 루트 디렉터리 | 프로젝트 수준 컨텍스트 및 규칙 |
| `~/.claude.json` | 사용자 디렉터리 | 전역 MCP 서버 설정 |
| `.mcp.json` | 프로젝트 루트 디렉터리 | 프로젝트 수준 MCP 서버 설정 |
| `~/.claude/settings.json` | 사용자 디렉터리 | 전역 설정(권한 규칙, 허용 도구) |
| `.claude/settings.json` | 프로젝트 디렉터리 | 프로젝트 수준 설정 |
| `.claude/skills/` | 프로젝트 디렉터리 | 프로젝트 수준 Skills |

**Q: 병렬 세션끼리 서로 영향을 줍니까?**

A: 그렇지 않습니다. 각 세션은 독립된 Git worktree에서 동작하므로 코드가 완전히 격리됩니다. 다만 동일한 원격 저장소를 공유하므로 원격으로 푸시할 때는 서로 덮어쓰지 않도록 브랜치 관리에 유의해야 합니다.

---

## 5. 요약

Desktop은 CLI의 그래픽 강화판입니다. 엔진과 설정은 동일하면서도 시각적 diff, 내장 미리보기, PR 모니터링, 병렬 세션 기능을 더해 줍니다. 터미널 작업에 익숙하지 않거나 코드 변경 사항을 직관적으로 리뷰하고 싶거나 여러 작업을 동시에 진행하려는 분이라면 Desktop을 꼭 사용해 볼 가치가 있습니다. 이미 CLI를 쓰고 있는 분들도 둘 중 하나만 고를 필요 없이 함께 열어 두고 각자의 강점을 활용하시면 됩니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Claude Code 설정](/ko/2026/03/17/ai-tools/official-docs/settings/)
- 다음 글: [공식 문서 정독: VS Code에서 Claude Code 사용하기](/ko/2026/03/14/ai-tools/official-docs/vs-code/)

---

*이 글은 [데스크톱 앱 시작하기](https://code.claude.com/docs/ko/desktop-quickstart)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-03-31*
