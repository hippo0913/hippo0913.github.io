---
title: 권한 엔진, OS 터미널 샌드박스 및 엔터프라이즈 정책 거버넌스
date: 2026-11-28 19:50:00
updated: 2026-11-28 19:50:00
tags:
  - Antigravity
  - Gemini
  - 엔지니어링 실전
categories:
  - Antigravity 실전
series: antigravity
series_index: 14
description: Google Antigravity의 Deny > Ask > Allow 권한 규칙 트리, 4대 실행 프리셋, Linux/macOS/Windows OS 수준 터미널 샌드박스 실측 함정 회피법, 그리고 Gemini Enterprise와 MDM admin_settings.json 기반 엔터프라이즈 거버넌스 방안을 체계적으로 분석합니다.
cover: /img/antigravity/14-permissions-sandbox-cover.webp
---

앞선 [05편](/ko/2026/11/28/antigravity/05-rules-agents-md-and-budget/)에서 `AGENTS.md`와 `.agents/rules/`를, [07편](/ko/2026/11/28/antigravity/07-hooks-lifecycle-interception-and-overwrite/)에서 `PreToolUse` Hook에 스크립트를 연결해 커스텀 차단을 구현하는 방법을 살펴보았습니다. 두 글을 발행한 뒤 지인에게서 아주 현실적인 질문을 하나 받았습니다. Rules에 "파일 삭제 엄금, 시크릿 읽기 엄금"이라고 적어 두고 Hook 스크립트까지 한 겹 더 씌웠다면, 이 정도면 충분히 안전한 것 아니냐는 질문이었습니다.

실전에서 내린 결론은 단호합니다. 전혀 충분하지 않으며, 보안을 절대로 프롬프트에만 걸어서는 안 됩니다.

Rules는 본질적으로 모델에게 전달하는 소프트 제약입니다. 컨텍스트가 길어지거나 다단계 추론이 빗나가거나 외부 웹 페이지의 프롬프트 인젝션에 노출되면 모델은 언제든 Rules를 무시할 수 있습니다. Hooks는 확실한 하드 차단이 맞지만, 정규식과 판별 로직을 직접 빠짐없이 작성해야 하는 데다 정상적인 빌드 명령어가 백그라운드에서 몰래 홈 디렉터리의 자격 증명을 읽거나 외부 네트워크로 패킷을 보내는 행위까지 막아 주지는 못합니다.

마지막 관문에서 실수로 인한 삭제, 기밀 유출, 권한 외 외부 통신을 확실하게 막아 주는 것은 Google Antigravity에 내장된 3중 하드 격리 체계입니다. 바로 권한 엔진, OS 수준 터미널 샌드박스, 그리고 엔터프라이즈 정책 상한선입니다. 이번 글에서는 이 3중 방어선의 규칙 트리, 로컬 Linux 환경에서 직접 겪은 4가지 실제 샌드박스 함정, 그리고 기업 MDM을 통해 `admin_settings.json`을 배포하는 거버넌스 방안까지 한 번에 정리합니다.

<!-- more -->

## 1. 3중 방어선은 어떻게 맞물려 동작하는가

먼저 각 계층이 어떤 역할을 맡는지 분명히 구분해 두어야 합니다. 그래야 Rules가 담당할 일이 아닌 보안 규칙을 `AGENTS.md`에 억지로 우겨 넣거나, 샌드박스에 한 번 막혔다고 보호 장치 전체를 꺼 버리는 실수를 피할 수 있습니다.

| 방어 계층 | 메커니즘 유형 | 해결하는 문제 | 우회 난이도 |
| :--- | :--- | :--- | :--- |
| Rules와 프롬프트 | 소프트 제약 (컨텍스트 지침) | 코드 스타일, 디렉터리 컨벤션, 협업 워크플로우 | 모델 추론 이탈이나 컨텍스트 절단 시 무력화 |
| PreToolUse Hooks | 결정론적 스크립트 차단 | 비즈니스 맞춤 검증, dirty 커밋 차단, 민감 키워드 필터링 | 스크립트 커버리지에 의존하며 자식 프로세스의 외부 통신 제한 불가 |
| 권한 엔진 + OS 샌드박스 + 엔터프라이즈 기준선 | 런타임 + 커널 수준 하드 격리 | 리소스 대상별 인가, 파일시스템/네트워크 격리, 조직 단위 상한선 | 권한 철칙과 OS 격리가 최후 보루로 작동하며 로컬 설정으로 기업 상한 돌파 불가 |

일상적인 사용 환경에서 이 계층들은 서로를 대체하는 것이 아니라 직렬로 연결되어 함께 작동합니다. 아래 플로우차트는 도구 호출이 요청된 순간부터 실제 실행에 이르기까지의 전체 판정 체인을 보여 줍니다.

{% mermaid %}
flowchart TD
    A["Agent가 도구 호출 요청"] --> B{"엔터프라이즈 admin_settings.json 기준선 검사"}
    B -->|"기업 상한 초과"| X1["즉시 거부 (로컬 오버라이드 불가)"]
    B -->|"기업 기준선 충족"| C{"PreToolUse Hook 검사"}
    C -->|"Hook이 deny 반환"| X2["스크립트 규칙에 따라 즉시 차단"]
    C -->|"Hook 통과 / force_ask / overwrite 파라미터 재작성"| D{"권한 규칙 엔진 (Deny > Ask > Allow)"}
    D -->|"어느 계층이든 Deny 일치"| X3["즉시 하드 거부 (Ask/Allow보다 우선)"]
    D -->|"수동 승인 필요 또는 Hook이 force_ask 트리거"| F{"사용자 승인 여부?"}
    F -->|"거부"| X4["이번 실행 취소"]
    F -->|"승인 / Always Allow 일치"| G["OS 터미널 샌드박스 내부에서 실행"]
    D -->|"Allow 일치 또는 샌드박스 내 자동 허용"| G
    G -->|"샌드박스 내 성공"| OK["실행 결과 반환"]
    G -->|"네트워크 차단 또는 워크스페이스 외부 경로 제한"| H["먼저 순수 샌드박스 해법 모색; 호스트 리소스가 꼭 필요하면 체인 분리 후 단독 승인"]
{% endmermaid %}

## 2. 통합 권한 엔진: 규칙 트리와 4대 실행 프리셋

Antigravity는 터미널 명령어만 통제하지 않습니다. Agent가 접근할 수 있는 모든 기능을 6가지 제어 대상 리소스로 일관되게 매핑합니다.

- `command(<prefix>)`: 터미널 명령어와 하위 명령어 접두사 (예: `command(git status)`, `command(rm -rf)`)
- `read_file(<path>)`: 파일 읽기 경로
- `write_file(<path>)`: 파일 생성, 수정 또는 쓰기 경로
- `mcp(<server>/<tool>)`: MCP 서버와 개별 도구 (예: `mcp(jira-internal/jira_get_issue)`)
- `read_url(<domain>)`: 지정 도메인의 읽기 전용 콘텐츠 조회
- `execute_url(<domain>)`: 대상 도메인에서의 상호작용 또는 쓰기 작업 (예: 브라우저 자동화 조작)

### 판정 철칙: Deny > Ask > Allow

전체 권한 엔진에서 반드시 머릿속에 새겨 두어야 할 우선순위 철칙은 단 하나입니다. Deny는 항상 Ask보다 우선하고, Ask는 항상 Allow보다 우선합니다.

전역 설정, 프로젝트 설정, 엔터프라이즈 기준선 중 어느 한 계층에라도 특정 Deny 규칙을 걸어 두거나 Command Denylist에 추가해 두었다면, 다른 곳에 Allow가 설정되어 있거나 더 느슨한 자동 실행 모드로 전환하더라도 Deny에 걸리는 순간 시스템은 즉시 하드 거부합니다.

이와 별개로 시스템은 `~/.ssh`, `.env` 같은 민감 경로를 기본 보호 대상으로 취급합니다. Antigravity 2.0 데스크톱 앱의 Settings에서는 워크스페이스 외부 파일 접근(Non-Workspace File Access)과 외부 네트워크 접근(Internet Access Policy)을 각각 `allow`, `ask`, `deny`로 독립 설정할 수 있으며, Command Allowlist / Denylist와 Browser Allowlist도 별도로 관리하고 Project-Level Settings에서 프로젝트별 세밀한 오버라이드를 적용할 수 있습니다.

### 4대 공식 실행 프리셋 비교

설정 화면에서 실행 정책을 선택할 때 UI와 하위 설정은 4가지 단계에 대응합니다. 위험도와 권장 활용 시나리오별로 정리하면 다음과 같습니다.

| UI 프리셋 | 대응 정책값 / CLI 플래그 | 기본 동작 | 적합한 시나리오 |
| :--- | :--- | :--- | :--- |
| Default | `proceed-in-sandbox` | 샌드박스 내부의 안전한 작업은 자동 허용하며, 샌드박스를 벗어나는 순간(외부 통신, 워크스페이스 외부 쓰기, 고위험 명령어) 즉시 승인 팝업 표시 | 일상적인 로컬 개발에 가장 추천 |
| Auto | `auto` | 샌드박스 외부에서도 안전하고 되돌릴 수 있는 명령어를 자동 평가해 허용하며, 고위험 작업은 계속 차단 | 신뢰도가 높고 여러 도구 간 연동이 잦은 로컬 저장소 |
| Request Review | `request-review` / `strict` | 샌드박스 자동 허용을 끄거나 명령어마다 수동 확인을 요구해 모든 단계를 감사 가능하게 유지 | 고위험 프로덕션 저장소, 핵심 설정, 컴플라이언스 감사 대상 프로젝트 |
| Turbo | `always-proceed` / `--dangerously-skip-permissions` | 수동 승인을 생략하고 즉시 실행 | 일회성 격리 컨테이너나 CI 배치 실행 전용, 호스트 머신 상시 활성화 엄금 |

{% note warning %}
Turbo 모드나 `--dangerously-skip-permissions`를 절대 일상적인 생산성 스위치처럼 쓰지 마시기 바랍니다. 일단 켜 두면 모델이 호스트 머신에서 실수로 파일을 삭제하거나 홈 디렉터리를 건드리거나 외부 프롬프트 인젝션으로 유도된 명령어를 실행할 때 아무 제동 없이 그대로 반영됩니다. 일반 개발에서는 Default(`proceed-in-sandbox`)만으로도 충분히 쾌적합니다. 샌드박스 안에서 코드 읽기, 단위 테스트 실행, 빌드까지 방해 없이 진행되며 정말 경계를 넘을 때만 확인 창이 한 번 뜹니다.
{% endnote %}

### Always Allow가 가끔 기억되지 않는 이유

Antigravity를 어느 정도 사용해 본 분이라면 이런 의문을 한 번쯤 품어 보셨을 것입니다. 분명 저번에 "Always Allow"를 눌렀는데, 왜 명령어가 조금만 바뀌어도 또 승인 팝업이 뜨는 걸까요?

원인은 권한 일반화(generalization) 매칭 메커니즘에 있습니다. 명령어를 승인하면서 Always Allow를 선택하면 시스템은 "실행 바이너리 이름 + 하위 명령어 접두사" 기준으로 규칙을 일반화해 기억합니다. 예를 들어 `git status`를 승인해 두면 이후 `git status -sb`나 `git status source/`는 자동으로 통과하고, `blaze build`를 승인해 두면 같은 접두사의 빌드 명령어도 다시 묻지 않습니다.

하지만 명령어 인젝션 우회를 막기 위해 명령줄에 아래 5가지 셸 구문이 하나라도 섞여 있으면 접두사 매칭이 즉시 비활성화되고 전체 문자열 정확 일치 모드로 강제 전환됩니다.

1. 명령어 치환: `$(date +%F)` 또는 백틱 구문
2. 변수 확장: `$HOME`, `${BRANCH}` 등
3. 래퍼 또는 평가(eval) 명령어: `env`, `sudo`, `timeout`, `xargs`, `eval`
4. 백그라운드 연산자 `&` (비동기 실행이 필요하면 `&`를 직접 쓰지 말고 도구 자체의 백그라운드 태스크 기능을 사용해야 함)
5. 중괄호 확장 `{a,b}` 및 불필요한 따옴표나 이스케이프

제가 프로젝트 `AGENTS.md`나 커스텀 Skill을 작성할 때 명령어를 항상 직관적인 리터럴 형태로 유지하라고 강조하는 이유도 바로 여기에 있습니다. 대상 바이너리를 직접 호출하고 경로와 인자를 그대로 명시하며 `xargs` 중첩이나 `$(...)` 치환을 줄이면, 보안성도 높아지고 2분마다 승인 팝업을 클릭하는 번거로움도 사라집니다.

![Antigravity 권한 엔진 규칙 트리, OS 터미널 샌드박스 및 엔터프라이즈 거버넌스 우선순위](/img/antigravity/14-permissions-sandbox-map.webp)

## 3. OS 수준 터미널 샌드박스: 크로스 플랫폼 원리와 로컬 Linux 실측 함정

권한 엔진이 "실행해도 되는가"를 결정한다면, OS 수준 터미널 샌드박스는 "실행된 뒤 프로세스가 무엇에 접근할 수 있는가"를 통제합니다. 설령 빌드 스크립트나 서드파티 npm 패키지가 실행 도중 몰래 딴짓을 시도하더라도 운영체제 커널이 이를 경계 안쪽에 단단히 묶어 둡니다.

### 3대 플랫폼 하위 격리 프리미티브 비교

| 운영체제 | 하위 격리 프리미티브 | 기본 격리 경계 및 특징 |
| :--- | :--- | :--- |
| Linux | 커널 Namespaces (마운트 / 네트워크 / 프로세스 격리) | 현재 워크스페이스, artifact/scratch 디렉터리 및 `/tmp` 읽기·쓰기 허용, 시스템 바이너리 읽기 허용, 아웃바운드 네트워크 기본 차단 |
| macOS | `sandbox-exec` (Seatbelt 정책 프로파일) | Seatbelt Profile로 파일시스템 경로 접근과 네트워크 연결을 엄격히 제약 |
| Windows | 프로세스 보안 격리 환경 및 제한된 토큰 | 제한된 토큰과 격리 환경으로 자식 프로세스의 파일시스템 쓰기와 권한 외 작업 제한 |

어느 운영체제에서든 기본 샌드박스 경계의 설계 철학은 동일합니다. 현재 워크스페이스, artifact/scratch 디렉터리, 표준 시스템 바이너리, `/tmp`는 허용하고, 모든 아웃바운드 네트워크와 워크스페이스 외부의 파일 읽기·쓰기는 기본적으로 차단합니다.

커맨드라인에서는 디버깅에 유용한 두 가지 스위치도 함께 활용할 수 있습니다.

```bash
# CLI 시작 시 터미널 샌드박스 명시적 강제 활성화
agy --sandbox

# 현재 세션에만 설정을 임시 덮어쓰며 로컬 settings.json은 수정하거나 오염시키지 않음
agy --settings ./strict-sandbox-settings.json
```

### 로컬 Linux 실측에서 마주친 4가지 빈출 샌드박스 함정

이 Antigravity 시리즈를 집필하는 내내 Linux 샌드박스 안에서 빌드, 다이어그램 렌더링, 포스트 커밋을 돌리면서 가장 흔한 차단 사례 4가지를 몸소 겪었습니다. 실제 에러 메시지와 올바른 해법을 나란히 놓고 보면 절반 이상은 애초에 샌드박스를 끌 필요가 없다는 사실을 알 수 있습니다.

#### 함정 1: git 커밋 시 읽기 전용 파일시스템 에러, git push 시 도메인 해석 실패

샌드박스 안에서 `git add`나 `git commit`을 실행하면 다음과 같은 에러를 자주 만납니다.

```text
fatal: Unable to create '.git/index.lock': Read-only file system (읽기 전용 파일 시스템)
```

`git push`를 실행하면 네트워크가 차단되어 곧바로 에러가 발생합니다.

```text
ssh: Could not resolve hostname github.com: Temporary failure in name resolution
```

Git이 망가진 것이 아니라 샌드박스가 마운트 정책에 따라 `.git` 쓰기 락을 막고 아웃바운드 네트워크를 차단했기 때문입니다. 올바른 대응은 워크플로우 전체를 샌드박스 밖으로 꺼내는 것이 아니라 코드 편집, 검증, 정적 사이트 생성은 모두 샌드박스 안에서 끝내고 마지막 커밋과 푸시 순간에만 Git 명령어를 단독으로 승인하는 것입니다.

#### 함정 2: yarn build가 ~/.yarnrc를 읽다 EACCES 발생, 사실 샌드박스를 벗어날 필요 없음

블로그 저장소에서 `yarn build`를 실행하자 터미널에서 즉시 다음 에러가 터졌습니다.

```text
error An unexpected error occurred: "EACCES: permission denied, open '/home/user/.yarnrc'".
```

`yarn`이 기동되면서 워크스페이스 바깥의 홈 디렉터리 설정 파일 `~/.yarnrc`를 열어 보려 했기 때문입니다. 이 에러를 보면 많은 분이 반사적으로 명령어 전체에 샌드박스 우회를 걸어 버리지만 전혀 그럴 필요가 없습니다. 이 명령어는 내부적으로 Hexo 번들링만 호출하므로 로컬 바이너리를 직접 실행하면 됩니다.

```bash
./node_modules/.bin/hexo generate
```

홈 디렉터리도 건드리지 않고 외부 네트워크도 쓰지 않은 채 순수 샌드박스 안에서 밀리초 단위로 깔끔하게 통과합니다.

#### 함정 3: Puppeteer 2x PNG 렌더링 시 crashpad --database 누락 에러

글에 들어갈 다크 테마 다이어그램을 만들려고 Puppeteer로 헤드리스 Chromium을 띄워 2x PNG를 렌더링했더니 샌드박스 안에서 바로 크래시가 났습니다.

```text
chrome_crashpad_handler: --database is required
```

원인은 역시 같은 패턴입니다. Chromium의 crashpad와 설정이 기본적으로 홈 디렉터리 `~/.config` 아래에 데이터를 쓰려다 샌드박스에 막힌 것입니다. 이 경우에도 샌드박스를 우회할 필요 없이 쓰기 가능한 설정 디렉터리를 샌드박스가 허용하는 `/tmp`로 돌려 주고 캐시 경로만 명시하면 됩니다.

```bash
PUPPETEER_CACHE_DIR=/home/user/.cache/puppeteer \
XDG_CONFIG_HOME=/tmp/pptr-home \
node render.js
```

환경 변수만 조정해도 헤드리스 브라우저 렌더링 전체가 샌드박스 안에서 안정적으로 완료되며, 호스트 머신의 홈 디렉터리는 털끝 하나 건드리지 않습니다.

#### 함정 4: gh CLI와 agy 하위 명령어의 호스트 자격 증명 읽기 실패

반면 호스트 머신 상태를 피할 수 없는 명령어 유형도 분명 존재합니다.

- `gh run list`나 `gh pr view`를 실행할 때 샌드박스가 `~/.config/gh/hosts.yml`을 읽지 못해 `gh auth login`을 요구하는 경우
- `agy models`나 `agy agent`를 실행할 때 CLI가 `~/.gemini/antigravity-cli/installation_id` 갱신을 시도하다 `read-only file system` 에러를 내는 경우

이처럼 호스트 자격 증명이나 네트워크 접근이 정말로 필요한 명령어를 만났을 때는 반드시 **명령 체인 분리 및 최소 권한 승격 원칙**을 지켜야 합니다.

```bash
# 잘못된 예시: &&로 전체 체인을 묶어 샌드박스를 우회하면 빌드 스크립트까지 함께 샌드박스 밖에서 실행됨
yarn build && git add . && git commit -m "post" && git push origin main

# 올바른 방법: 빌드와 렌더링은 모두 샌드박스 안에 두고 필요한 단일 명령만 별도로 권한 상승
./node_modules/.bin/hexo generate        # 샌드박스 내부에서 실행
git push origin main                     # 이 단일 명령만 승인 요청 후 실행
gh run list --limit 3                    # 이 단일 명령만 승인 요청 후 실행
```

한 단계 더 나누는 일을 번거로워해서는 안 됩니다. "준비 + 빌드 + 푸시"를 한 줄로 묶어 승격해 버리면 알 수 없는 서드파티 빌드 스크립트와 `postinstall` 로직까지 통째로 울타리 밖으로 풀어 주는 셈입니다. 체인을 쪼개 두면 작업의 95%가 샌드박스 안에서 자동으로 마무리되고, 마지막 단순 리터럴 명령어 한 줄만 확인 버튼을 누르면 됩니다.

#### 함정 5: `permissions.deny`의 `read_file(...)`에 `/**` 와일드카드를 적어 샌드박스 전체가 기동 실패

`enableTerminalSandbox: true`를 켠 상태에서 Claude Code나 일반 glob 습관대로 `~/.gemini/antigravity-cli/settings.json`에 민감 디렉터리 차단을 다음과 같이 작성했다고 가정해 보겠습니다.

```json
{
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh/**)"
    ]
  }
}
```

샌드박스 초기화 과정에서 `deny` 경로를 커널 마운트·접근 정책으로 변환할 때 와일드카드를 지원하지 않기 때문에 `sandbox configuration error: deny ...: globs not supported.` 에러를 뱉으며 **모든 샌드박스 명령어 실행이 전면 실패**합니다. 올바른 작성법은 끝의 `/**`를 제거하고 정확한 디렉터리 경로를 적는 것입니다.

```json
{
  "permissions": {
    "deny": [
      "read_file(/home/user/.ssh)"
    ]
  }
}
```

이 함정은 [2편 일상 워크플로우](/ko/2026/11/28/antigravity/02-agy-cli-daily-workflow/)와 [엔지니어링 실전 #1](/ko/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)에서도 거듭 강조한 바 있습니다. 샌드박스를 새로 설정할 때 가장 먼저 점검해 두시기를 권합니다.

![로컬 Linux 샌드박스 차단 실측 사례와 최소 권한 승격 분리 비교](/img/antigravity/14-sandbox-policy-demo.webp)

## 4. 엔터프라이즈 거버넌스: Gemini Enterprise와 MDM 기반 admin_settings.json 배포

개인 개발자라면 본인의 Default 프리셋과 샌드박스만 잘 관리해도 충분합니다. 하지만 수십 명에서 수천 명 규모의 엔지니어링 조직에서는 "다들 샌드박스 켜고 이상한 플러그인 깔지 마세요" 같은 구두 약속만으로 사고를 막을 수 없습니다.

기업 컴플라이언스 요구사항에 대응하기 위해 관리자는 Gemini Enterprise Admin Console이나 기존 MDM 도구(Jamf, Intune, Fleet 등)를 통해 직원 단말에 root 소유의 시스템 수준 설정 파일인 `admin_settings.json`을 직접 배포할 수 있습니다.

### 3대 플랫폼 시스템 수준 배포 경로

| 운영체제 | `admin_settings.json` 시스템 경로 | 권한 요구사항 |
| :--- | :--- | :--- |
| macOS | `/Library/Application Support/Antigravity/admin_settings.json` | root 소유, 일반 직원 읽기 전용 |
| Linux | `/etc/antigravity/admin_settings.json` | root 소유, 일반 직원 읽기 전용 |
| Windows | `%ProgramData%\Antigravity\admin_settings.json` | 관리자 권한 쓰기, 일반 사용자 읽기 전용 |

### 3단계 정책 우선순위 체인

파일이 시스템에 배치되면 전체 Antigravity 런타임은 아래의 우선순위 체인에 따라 설정을 엄격하게 병합합니다.

1. `admin_settings.json` (root 소유 엔터프라이즈 기준선, 최상위 우선순위)
2. Project-Level Settings (프로젝트 단위 설정 오버라이드)
3. User Global Settings (사용자 전역 설정 — 데스크톱 앱 전역 설정 또는 `~/.gemini/antigravity-cli/settings.json`)

즉, 관리자가 `admin_settings.json`에 레드라인을 못 박아 두면 직원이 로컬 설정을 수정하거나 GUI에서 스위치를 바꾸거나 CLI에 오버라이드 플래그를 넘기더라도 엔터프라이즈 기준선의 상한을 절대 돌파할 수 없습니다.

### 기업이 강제 잠금할 수 있는 5대 핵심 거버넌스 항목

컴플라이언스 감사에서 가장 자주 요구되는 기준에 따라 기업 환경에서는 보통 아래 5가지 관문을 조입니다.

1. 권한 및 실행 모드 상한 잠금: 허용 가능한 최고 자동 실행 단계를 지정하고 Turbo 모드와 `--dangerously-skip-permissions`를 원천 봉쇄해, 편의를 위해 프로덕션 개발 머신의 안전장치를 풀어 두는 사고를 예방합니다.
2. Terminal Sandbox 강제 활성화 및 워크스페이스 외부 읽기·쓰기 정책 고정: 직원이 샌드박스를 끄지 못하게 막고 Non-Workspace File Access를 `deny` 또는 `ask`로 잠가 Agent가 다른 저장소를 스캔하거나 로컬 시크릿에 접근하지 못하도록 차단합니다.
3. Remote Control 원격 제어 터널 비활성화: 금융권, 공공기관, 기밀 개발 인트라넷 환경에서는 원격 제어 진입점을 완전히 꺼서 데이터가 사내망 밖으로 나가지 않도록 하는 컴플라이언스 요건을 충족합니다.
4. 허용 모델 목록 및 사내 프라이빗 API 게이트웨이 제한: 보안 심사를 통과한 특정 Gemini 모델 버전만 호출하도록 제한하고, 모든 트래픽이 감사 및 마스킹이 적용되는 기업 통합 게이트웨이를 거치도록 강제합니다.
5. Marketplace 및 서드파티 플러그인 화이트리스트 통제: 플러그인과 MCP 설치 출처를 제한해 보안 감사를 받지 않은 외부 Plugin이나 서드파티 MCP 서버의 임의 연동을 금지하고, 공급망 오염 진입 경로를 차단합니다.

{% note info %}
소속 팀에 아직 Gemini Enterprise 전체 체계가 도입되지 않았다면, 먼저 "저장소 수준 Rules + 팀 기준선 설정 + CI 검사" 조합으로 과도기 체계를 구축할 수 있습니다. 고위험 명령어를 팀 공용 Denylist에 등록하고 민감 디렉터리 접근을 잠가 둔 뒤, 관리 단말 수가 늘어나면 MDM으로 `admin_settings.json`을 일괄 배포하는 방식으로 매끄럽게 전환하면 됩니다.
{% endnote %}

## 5. 권한과 샌드박스에서 가장 자주 빠지는 5가지 함정

마지막으로 실무 도입 과정에서 팀들이 가장 흔히 저지르는 5가지 실수를 정리했습니다. 팀 내부 자가 점검 체크리스트로 활용하시기 바랍니다.

1. 샌드박스에서 에러가 한 번 나자마자 전역 샌드박스를 끄거나 `--dangerously-skip-permissions`를 켜는 실수. 실제로는 `yarn`의 `~/.yarnrc` 접근 에러나 Puppeteer의 crashpad `--database` 누락 에러처럼 실행 바이너리를 직접 호출하거나 `XDG_CONFIG_HOME`을 `/tmp`로 돌리기만 하면 순수 샌드박스 안에서 해결되는 경우가 많아 굳이 울타리를 허물 필요가 없습니다.
2. 빌드 명령어와 `git push`를 `&&`로 한 줄에 묶어 통째로 권한을 승격하는 실수. 승인을 누르는 순간 앞단의 빌드 스크립트 전체가 호스트 머신 권한을 그대로 물려받아 샌드박스의 의미가 완전히 사라집니다.
3. `Deny > Ask > Allow` 철칙을 잊은 채 Allowlist에 규칙을 추가해 놓고 명령어가 계속 거부된다며 헤매는 실수. 점검 순서는 반드시 반대여야 합니다. 엔터프라이즈 `admin_settings.json`을 먼저 확인하고, 이어서 프로젝트 단위와 전역 Deny / Denylist를 확인해야 합니다.
4. `$(...)`, `$VAR`, `env`, `xargs`가 뒤섞인 화려한 한 줄짜리 명령어를 습관처럼 쓰다가, 인젝션 방지를 위해 접두사 매칭이 꺼져 매번 승인 창이 다시 뜨는 상황을 겪고는 도리어 Always Allow가 작동하지 않는다고 오해하는 실수입니다.
5. 팀 차원의 일관된 정책 기준선이 없어 신규 입사자가 코드를 내려받은 뒤 평문 자격 증명이 담긴 플러그인이나 외부 네트워크 전면 허용 설정을 저장소에 그대로 커밋해 버리는 실수. 핵심 저장소라면 기본 권한 단계, 플러그인 화이트리스트, 외부 통신 정책을 반드시 프로젝트 기준선이나 `admin_settings.json`으로 단단히 조여 두어야 합니다.

---

## 시리즈 내비게이션

- 목차: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
- 이전 글: [Antigravity IDE, 주요 에디터 확장 및 브라우저 자동화](/ko/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/)
- 다음 글: [Python SDK 확장 개발과 Claude Code 완벽 마이그레이션 비교](/ko/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)
