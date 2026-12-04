---
title: agy CLI 일상 워크플로우와 핵심 명령어
date: 2026-11-28 17:10:00
updated: 2026-11-28 17:10:00
tags:
  - Antigravity
  - Gemini
  - 워크플로우 및 입문
categories:
  - Antigravity 실전
series: antigravity
series_index: 2
description: "agy CLI를 일상 주력 도구로 활용하기 위한 실전 노트: 로그인 인증과 settings.json 설정, @와 ! 단축 입력, 자주 쓰는 슬래시 명령어와 단축키, --mode와 --effort 조합, 그리고 -p 헤드리스 모드 스크립트 연동과 시행착오 기록을 정리합니다."
cover: /img/antigravity/02-cli-workflow-cover.webp
---

`agy`를 처음 설치하고 몇 주 동안은 대부분 "디렉터리 이동 → `agy` 실행 → 요구사항 한 단락 입력 후 수정 대기" 수준에 머무르기 쉽습니다. 하지만 `agy`를 진짜 일상 주력 도구로 쓰기 시작하면, 생산성을 가로막는 요인은 모델 성능보다 오히려 다음과 같은 사소한 지점들입니다.

- 세션을 열 때마다 모드를 전환하고, 모델을 고르고, 원치 않는 안내 메시지를 꺼야 합니다.
- 컨텍스트를 너무 모호하게 전달해 모델이 저장소 전체를 한참 `grep`하고도 엉뚱한 파일을 수정합니다.
- 대화가 길어지면서 응답이 느려지고 맥락이 흐려지는데, 언제 `/compact`를 쓰고 언제 `/fork`나 `/rewind`를 써야 할지 판단이 어렵습니다.
- `agy`를 셸 스크립트나 CI에 통합하려 해도 안정적인 JSON 출력을 얻지 못하거나, 심하면 파이프라인이 멈춰 버립니다.

이 글에서는 매일 터미널에서 명령을 입력하는 실제 흐름에 따라 `agy` CLI의 설정, 대화형 워크플로우, 헤드리스 모드를 차례대로 정리합니다. 아래에 나오는 모든 명령과 출력은 로컬 Linux 환경의 `agy v1.5.19`에서 직접 검증했습니다.

<!-- more -->

![agy CLI 일상 워크플로우와 핵심 명령어 한눈에 보기](/img/antigravity/02-cli-workflow-map.webp)

---

## 1. 로그인 인증과 `settings.json`

### 1. 네 가지 인증 방식

`agy`를 처음 실행하면 로그인 안내가 표시되며, 인증 정보는 기본적으로 시스템 Keyring에 저장됩니다. 로컬 브라우저가 없는 SSH 원격 서버에서 실행할 경우에는 OOB 인증 링크가 자동으로 출력되므로, 로컬 브라우저에서 해당 링크를 열어 권한을 승인한 뒤 콜백 코드를 붙여 넣기만 하면 됩니다.

실제로 지원하는 인증 유형은 총 네 가지입니다(`auth.type` 설정값에 대응).

| 인증 방식 | 적용 시나리오 | 비고 |
| :--- | :--- | :--- |
| `oauth-personal` | 개인 Google 계정 (Free / Pro / Ultra) | 기본 방식이며 대화형 로그인이 가장 간편함 |
| `oauth-business` | Gemini Enterprise 기업 계정 | `gcp.project`와 `gcp.location` 설정 필요 |
| `gemini-api-key` | Gemini API Key 직접 사용 | `GEMINI_API_KEY` 환경 변수로 주입 가능 |
| `agent-platform` | Gemini Enterprise Agent Platform | API Key 또는 ADC 인증 정보 지원 |

계정을 전환하려면 TUI에서 바로 `/logout`을 입력하면 되며, 다음 실행 시 로그인 절차가 다시 시작됩니다.

### 2. 로컬 환경에서 실제 사용 중인 `settings.json`

CLI의 영구 설정 파일은 `~/.gemini/antigravity-cli/settings.json`에 위치합니다. TUI에서 `/config`(별칭 `/settings`)를 입력해 전체 화면 설정 메뉴에서 수정할 수도 있고, JSON 파일을 직접 편집할 수도 있습니다(상단에 `$schema`를 추가해 두면 에디터에서 자동 완성과 유효성 검사를 바로 지원합니다).

아래는 제 로컬 환경에서 민감 정보를 마스킹한 실제 설정 파일입니다.

```json
{
  "$schema": "https://antigravity.google/schemas/v1/settings.json",
  "colorScheme": "tokyo night",
  "agentMode": "auto",
  "enableTerminalSandbox": true,
  "pickerGrouping": "grouped",
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh)",
      "read_file(/home/user/.gemini/secrets)",
      "command(rm -rf*)",
      "command(rm -fr*)",
      "command(git push --force*)",
      "command(git push -f*)",
      "command(sudo*)"
    ]
  },
  "statusLine": {
    "type": "command",
    "command": "'/usr/bin/node' '/home/user/.agy-powerline/statusline.js'",
    "stack_with_default": true,
    "enabled": true
  },
  "title": {
    "type": "command",
    "command": "~/.gemini/antigravity-cli/title.sh",
    "enabled": true
  },
  "trustedWorkspaces": [
    "/home/user/workspace/project-a",
    "/home/user/blog/hippo0913.github.io"
  ]
}
```

놓치기 쉽지만 실무에서 아주 유용한 필드 몇 가지를 짚어 보겠습니다.

- **`statusLine`과 `title`**: 두 필드 모두 로컬 스크립트 연동을 지원합니다. `agy`는 현재 세션의 실시간 상태 JSON(`agent_state`, `tool_confirmation_pending`, `workspace`, `vcs.branch`, `conversation_title`, `subagents` 등 포함)을 스로틀링 주기로 스크립트의 `stdin`에 전달합니다.
  - `statusLine`에 `"stack_with_default": true`를 추가하면 공식 기본 상태 줄(현재 모드, 모델, effort 단계 표시)을 유지하면서 그 아래에 커스텀 정보 줄을 하나 더 겹쳐 표시할 수 있습니다.
  - `title`은 터미널 창 제목을 동적으로 갱신하는 데 사용합니다. 저는 `title.sh`를 작성해 `agent_state`와 `tool_confirmation_pending` 값에 따라 창 제목 맨 앞에 상태별 색상 점(🟢 유휴 / 🟣 작업 중 / 🟡 승인 대기 / 🔴 오류)을 표시하도록 구성했습니다. 터미널 창을 서너 개 동시에 띄워 두고 작업할 때도 어느 창이 승인 대기 중인지 한눈에 파악할 수 있습니다.
- **`trustedWorkspaces`**: 특정 디렉터리에서 처음 신뢰를 승인하면 CLI가 해당 경로를 이 배열에 자동으로 추가하므로, 이후 매번 확인 창을 다시 띄우지 않습니다.
- **`--settings` 일회성 덮어쓰기**: 디스크의 `settings.json`은 그대로 두고 특정 실행에서만 임시로 설정을 바꾸고 싶다면 `--settings` 옵션을 전달하면 됩니다.

```bash
# 읽기 전용 계획 모드로 임시 전환, 종료 후 저장하지 않음
agy --settings '{"agentMode":"plan"}'

# 별도의 JSON 설정 파일 경로를 직접 전달할 수도 있음
agy --settings ./ci-agy-settings.json -p "현재 브랜치 변경 사항 점검"
```

{% note warning %}
**실제로 겪은 시행착오**: `enableTerminalSandbox`가 `true`일 때 `permissions.deny` 내부의 `read_file(...)`에는 **와일드카드 `**`를 쓰면 안 됩니다**(예: `read_file(/home/user/.ssh/**)`). 샌드박스 초기화 과정에서 경로 규칙을 검증하다가 `sandbox configuration error: deny ...: globs not supported.` 오류가 발생하며 샌드박스 내 모든 명령이 실행되지 않습니다. 민감한 디렉터리 전체를 차단하려면 `read_file(/home/user/.ssh)`처럼 정확한 디렉터리 경로만 지정하면 됩니다.
{% endnote %}

---

## 2. 실행, 대화 이어가기 및 멀티 저장소 컨텍스트

매일 터미널을 열고 자주 입력하게 되는 실행 옵션은 사실상 아래 몇 가지가 전부입니다.

| 명령어 | 역할 | 사용 시점 |
| :--- | :--- | :--- |
| `agy` | 현재 디렉터리에서 새 세션 시작 | 독립적인 새 작업을 시작할 때 |
| `agy -c` | 현재 디렉터리의 가장 최근 세션 이어가기(`--continue`) | 터미널을 닫았거나 다음 날 어제 작업을 이어서 할 때 |
| `agy -r <id>` | 세션 ID로 특정 대화 복구(`--resume` / `--conversation`) | 이전 대화 기록으로 돌아가거나 `-p`로 실행한 세션을 이어갈 때 |
| `agy -i "작업"` | 초기 지시와 함께 시작하고 대화형 TUI 유지(`--prompt-interactive`) | 셸 alias로 등록해 명령어 하나로 세션을 열고 바로 작업을 시작할 때 |
| `agy --add-dir <path>` | 추가 디렉터리를 현재 워크스페이스에 마운트(여러 번 지정 가능) | 프론트엔드·백엔드 분리 저장소이거나 옆의 `shared-proto`에 의존할 때 |
| `agy conversations list` | 로컬에 저장된 세션 이력과 디스크 사용량 조회 | 이전 세션 ID를 찾거나 `clean`과 함께 오래된 기록을 정리할 때 |

습관으로 들여 두면 좋은 세부 사항이 하나 있습니다. `agy`의 세션 이력은 **실행 시점의 작업 디렉터리별로 격리**됩니다. Git 저장소 루트에서 실행하는 편이라면 항상 루트 디렉터리에서 실행하도록 통일하는 것이 좋습니다. 어떨 때는 루트에서 `agy`를 실행하고, 어떨 때는 `cd backend/`로 이동해 `agy -c`를 입력하면 완전히 다른 두 세션 이력이 이어지게 됩니다.

---

## 3. `--mode`와 `--effort` 최적 조합 가이드

`agy`를 설치한 뒤 모드와 추론 단계를 한 번도 바꾸지 않는 경우가 많습니다. 그러면 설정 한 줄을 고치는 데 30초씩 사고 과정을 기다리거나, 여러 모듈에 걸친 리팩터링에서 계획 없이 파일 십여 개를 한꺼번에 망가뜨리는 상황을 겪게 됩니다.

먼저 두 축이 각각 무엇을 제어하는지 명확히 구분해야 합니다.

- **`--mode` (권한과 실행 템포 제어)**: 파일을 수정하거나 명령을 실행할 때 사용자에게 멈춰서 확인을 받을지 결정합니다. TUI에 진입한 뒤에도 재시작 없이 **`Shift + Tab`**으로 언제든 순환 전환할 수 있습니다.
- **`--effort` (사고 깊이 제어)**: 모델이 매 턴 추론에 투입하는 사고 예산을 `low`, `medium`, `high`, `xhigh`, `max`의 5단계로 조절합니다(모델마다 지원하는 단계가 다르며, `agy models`로 계정의 사용 가능한 모델과 단계를 확인할 수 있습니다). 세션 도중에도 `/effort medium`이나 `/effort high`로 즉시 변경할 수 있습니다.

아래 의사결정 흐름을 따라 조합을 고르면 대부분의 상황에서 무리 없이 최적의 속도와 안정성을 얻을 수 있습니다.

{% mermaid %}
flowchart TD
    T["개발 작업 수신"] --> Q1{"수정 파일이 3개 초과이거나<br/>요구사항이 아직 덜 정리되었는가?"}
    Q1 -- "예" --> P["--mode plan + --effort high/xhigh<br/>먼저 코드를 읽고 설계안을 도출, 승인 후 실행 전환"]
    Q1 -- "아니오" --> Q2{"복잡한 버그 추적이나<br/>하위 호출 흐름 파악이 필요한가?"}
    Q2 -- "예" --> D["--mode auto + --effort high<br/>샌드박스 내에서 명령을 자동 실행해 재현 및 원인 파악"]
    Q2 -- "아니오" --> Q3{"파일 수정만 맡기고<br/>명령 실행은 직접 검토할 것인가?"}
    Q3 -- "예" --> E["--mode accept-edits + --effort low/medium<br/>파일 쓰기는 자동 승인, 셸 명령은 건별 승인"]
    Q3 -- "아니오" --> F["--mode auto + --effort low/medium<br/>간단한 작업은 샌드박스 내에서 수정과 자체 테스트까지 완료"]
{% endmermaid %}

네 가지 모드의 구체적인 경계는 아래 표로 비교할 수 있습니다.

| 모드 | 파일 수정 / 생성 | 터미널 명령 실행 | 적합한 시나리오 |
| :--- | :--- | :--- | :--- |
| 기본값 (미지정) | diff 승인 팝업 표시 | 권한 규칙 + 샌드박스 기준 적용 | 처음 익힐 때, 또는 민감한 핵심 코드를 수정할 때 |
| `accept-edits` | 자동 허용 | 여전히 권한 규칙에 따라 승인 필요 | 코드 수정은 맡기되 스크립트 임의 실행은 막고 싶을 때 |
| `auto` | 자동 허용 | 샌드박스 내부는 자동 실행, 외부는 팝업 승인 | **일상 주력 모드**, 단위 테스트 검증 루프와 궁합이 가장 좋음 |
| `plan` | 비즈니스 코드 직접 수정 금지 | 읽기 전용 탐색, 먼저 설계 문서 작성 | 대규모 변경, 멀티 모듈 리팩터링, 낯선 레거시 저장소 분석 |

실제로 사용해 보면 가장 쾌적한 리듬은 다음과 같습니다. `settings.json`에 `"agentMode": "auto"`를 기본값으로 두고, 변경 범위가 조금 크다 싶을 때만 세션에 들어가자마자 `Shift + Tab`으로 `plan`으로 전환하거나 `/plan`을 입력합니다. 계획이 확정되면 다시 `auto`로 돌아와 코드 수정과 단위 테스트까지 한 번에 끝냅니다.

---

## 4. TUI 내부 활용: `@`, `!`, 슬래시 명령어와 단축키

### 1. `@`와 `!`: 설명 200자보다 훨씬 효과적인 입력

- **`@` (정확한 컨텍스트 지정)**: `@`를 입력하면 자동 완성 목록이 뜨며, 파일 경로, 디렉터리, 이전 세션, Rules, 연결된 MCP 리소스를 바로 첨부할 수 있습니다.
  - "블로그 표 스타일에서 왜 줄바꿈이 생기는지 봐 줘"라고 막연히 적기보다, `@source/css/table-polish.css 표의 첫 번째 열이 왜 줄바꿈되는지 확인해 줘`처럼 파일을 직접 지정하는 편이 훨씬 낫습니다. 여러 턴에 걸친 파일 탐색 호출을 생략할 수 있어 응답이 빨라지고 토큰도 절약되며, 엉뚱한 파일을 건드릴 가능성도 줄어듭니다.
- **`!` (창 전환 없이 로컬 명령 실행)**: 줄 맨 앞에 `!`를 붙이면 로컬 터미널에서 셸 명령을 즉시 실행할 수 있습니다(예: `!git status`, `!git diff --stat`, `!yarn build`). 결과가 현재 대화 흐름에 바로 출력되므로 브랜치 상태를 잠깐 확인하자고 tmux 분할 창(pane)을 오갈 필요가 없습니다.

### 2. 매일 실제로 자주 쓰는 슬래시 명령어

`/`를 입력하면 전체 자동 완성 목록이 표시되며, `/help`(단축키 `?`)로 현재 버전에서 지원하는 모든 명령어를 확인할 수 있습니다. 일상 업무에서 사용 빈도가 가장 높은 명령어는 다음과 같습니다.

| 명령어 | 별칭 | 해결하는 문제 |
| :--- | :--- | :--- |
| `/plan [작업]` | — | 코드를 먼저 탐색해 제약 조건을 정리하고 검토 가능한 계획서를 만든 뒤 수정 착수 |
| `/diff` | — | 대화형 diff 뷰를 열어 턴별 또는 미커밋 변경 사항을 검토 |
| `/compact [설명]` | — | 길어진 이전 대화를 요약 체크포인트로 압축해 컨텍스트 윈도우 확보 |
| `/rewind` | `/undo` | 대화가 빗나갔을 때 이전 특정 턴으로 바로 되돌려 배경 설명 반복 방지 |
| `/fork` | `/branch` | 현재 시점에서 새 세션을 분기해 두 번째 구현 방안을 안전하게 시험 |
| `/resume` | `/switch` | 이전 세션 선택기를 열어 현재 저장소의 과거 대화로 빠르게 전환 |
| `/context` | — | 현재 컨텍스트 윈도우의 토큰 사용 구성을 확인해 압축 시점 판단 |
| `/model` | — | 모델 전환(`/model <모델명> <단일 지시>`로 한 턴만 임시 전환 가능) |
| `/effort [단계]` | — | 현재 추론 깊이 확인 또는 임시 변경 |
| `/config` | `/settings` | 대화형 설정 패널을 열어 `settings.json` 수정 |
| `/clear` | `/new` | 현재 컨텍스트를 비우고 그 자리에서 새 대화 시작 |

긴 세션을 다룰 때는 다음 두 가지 습관이 특히 유용합니다.
1. **핵심 포인트를 지정해 `/compact` 실행하기**: 인자 없이 `/compact`만 입력하기보다 `/compact API 스키마 규칙과 실패한 단위 테스트 2건은 유지해 줘`처럼 보존할 핵심 내용을 덧붙이면 압축 후에도 중요한 제약 조건이 유실되지 않습니다.
2. **대규모 수정 전 `/fork` 먼저 사용하기**: 리팩터링 도중 두 가지 방향 중 고민될 때 먼저 `/fork`로 세션을 분기해 B안을 시험해 보면 됩니다. 결과가 만족스럽지 않으면 원래 세션으로 돌아와 메인 컨텍스트 오염 없이 작업을 이어갈 수 있습니다.

### 3. 단축키와 커스텀 `keybindings.json`

기본 단축키는 아래 여섯 가지만 외워 두어도 충분합니다.

| 단축키 | 역할 |
| :--- | :--- |
| `Shift + Tab` | 실행 모드 순환 전환 (`default` → `accept-edits` → `auto` → `plan`) |
| `Esc` | 스트리밍 중인 응답 중단, 또는 열려 있는 팝업/패널 닫기 |
| `Esc` × 2 | 비스트리밍 상태에서 입력창에 작성한 텍스트 빠르게 비우기 |
| `Ctrl + G` | 외부 `$EDITOR`(Vim / VS Code)를 열어 여러 줄의 긴 프롬프트 편집 |
| `Ctrl + L` | 터미널 화면 지우기 및 표시 새로고침 |
| `Ctrl + D` × 2 | `agy` 종료(입력창이 비어 있을 때 `/exit`와 동일) |

키 바인딩을 바꾸고 싶다면 `~/.gemini/antigravity-cli/keybindings.json` 파일을 새로 만들면 됩니다(기본값으로 되돌리려면 이 파일을 삭제하면 됩니다).

```json
{
  "cli.clear_screen": ["ctrl+l"],
  "prompt.insert_newline": ["shift+enter", "ctrl+j"],
  "edit.open_editor": ["ctrl+g"]
}
```

단, 잘못된 설정으로 TUI 안에 갇히는 일을 막기 위해 세 가지 보호 키인 `cli.exit`(`Ctrl + D`), `cli.escape`(`Esc` / `Ctrl + C`), `cli.enter`(`Enter`)는 비활성화하거나 다른 키로 재할당할 수 없습니다.

---

## 5. 헤드리스 모드(`-p`): `agy`를 스크립트와 CI에 연동하기

대화형 TUI 외에도 `agy`에 `-p`(`--print` / `--prompt`)를 붙이면 일반 Unix 명령어처럼 파이프, Git Hook, CI 파이프라인에 그대로 연결해 실행할 수 있습니다.

특히 실용적인 점은 출력 분리 설계입니다. **최종 결과는 `stdout`으로, 진행 상태·경고·진단 로그는 `stderr`로 출력됩니다.** 덕분에 진행 표시 문자가 섞일까 걱정하지 않고 `stdout`을 바로 `jq`로 넘기거나 파일로 리다이렉트할 수 있습니다.

> 헤드리스 모드는 로컬에 로그인된 인증 정보를 그대로 재사용합니다. 새 머신이나 컨테이너에서 스크립트를 실행하기 전에는 대화형 인증을 한 번 완료하거나 `GEMINI_API_KEY`를 설정해 두어야 합니다.

### 1. 세 가지 `--output-format` 선택 기준

| 형식 | `stdout` 출력 내용 | 대표적인 활용처 |
| :--- | :--- | :--- |
| `text` (기본값) | 순수 텍스트 응답 | 커밋 요약 생성, PR 코멘트 작성, 간단한 셸 변수 대입 |
| `json` | 실행 종료 후 단일 완성 JSON 객체 출력 | 후속 스크립트에서 `jq`로 필드 추출, 토큰 및 소요 시간 집계 |
| `stream-json` | NDJSON 이벤트 스트림을 한 줄씩 출력 | 도구 호출과 진행 상황 실시간 모니터링, `--input-format stream-json`과 결합한 다중 턴 프로그램 제어 |

### 2. 실측: `--output-format json` + `--json-schema`

자동화 스크립트를 작성할 때 가장 골치 아픈 상황은 모델의 "말이 너무 많아지는" 경우입니다. 분명 JSON만 출력하라고 지시했는데도 앞뒤에 Markdown 코드 블록을 감싸거나 "네, 결과는 다음과 같습니다" 같은 문장을 덧붙이곤 합니다. 이때 `--json-schema`를 사용하면 최종 응답 구조를 엄격하게 고정할 수 있습니다. 아래는 로컬 `agy v1.5.19`에서 직접 실행한 실제 출력입니다.

![agy CLI 헤드리스 모드와 JSON Schema 실측 출력](/img/antigravity/02-agy-print-json-demo.webp)

응답 본문에서 특히 유용한 두 가지 필드를 눈여겨볼 만합니다.
1. **`structured_output`**: `--json-schema`를 전달하면 스키마 검증을 통과한 순수 객체가 `.structured_output` 아래에 바로 담깁니다. 후속 단계에서 `jq -r '.structured_output.xxx'`로 값을 꺼내면 되므로 `.response`를 정규표현식으로 정제할 필요가 전혀 없습니다.
2. **`conversation_id`**: 헤드리스 모드로 실행한 작업도 동일하게 세션 기록이 디스크에 저장됩니다. CI 리뷰 스크립트가 의아한 결론을 냈다면 로그에서 `conversation_id`를 복사해 로컬에서 `agy -r <conversation_id>`를 실행함으로써 당시 컨텍스트를 그대로 이어받아 추가 질문을 던질 수 있습니다.

### 3. CI에 넣을 때 반드시 추가해야 할 세 가지 안전장치 옵션

```bash
# 예시: CI에서 현재 브랜치 변경 사항을 자동 점검하고 구조화된 리스크 보고서 출력
git diff origin/main...HEAD | agy -p "stdin의 코드 변경 사항을 리뷰하고 잠재적 버그 및 회귀 리스크를 나열하세요" \
  --model gemini-3.8-flash-medium \
  --output-format json \
  --json-schema ./scripts/review-schema.json \
  --print-timeout 90s \
  --disable-slash-commands \
  > review-report.json
```

위 세 가지 옵션은 스크립트 템플릿에 기본으로 넣어 두는 것을 권장합니다.
- **`--print-timeout 90s`**: 기본값이 `0s`(무제한 대기)이므로, CI에서 타임아웃을 지정하지 않으면 네트워크 불안정이나 모델 루프가 발생했을 때 러너(runner) 실행 시간을 그대로 소진하게 됩니다.
- **`--disable-slash-commands`**: 입력으로 전달된 diff, 로그, PR 설명에 우연히 `/xxx`로 시작하는 문자열이 포함되어 있더라도 슬래시 명령어나 Skill로 잘못 해석되어 확장되는 일을 방지합니다.
- **`--model`로 경량 모델 명시**: 배치 처리나 CI 정기 점검에서는 Flash 계열이나 낮은 effort 단계를 명시해 두어야 속도와 비용을 안정적으로 통제할 수 있습니다.

---

## 시리즈 내비게이션

- 목차: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
- 이전 편: [Google Antigravity (AGY) 입문: 4가지 진입점, 디렉터리 구조 및 핵심 메커니즘](/ko/2026/11/28/antigravity/01-antigravity-overview-and-architecture/)
- 다음 편: [모델 선택, Thinking Levels 및 컨텍스트 토큰 관리](/ko/2026/11/28/antigravity/03-models-thinking-and-context-budget/)
