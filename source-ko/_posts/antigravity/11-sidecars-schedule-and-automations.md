---
title: "Sidecars와 예약 작업: /schedule, /automation, sidecar.json"
date: 2026-11-28 19:20:00
updated: 2026-11-28 19:20:00
tags:
  - Antigravity
  - Gemini
  - Hooks와 자동화
categories:
  - Antigravity 실전
series: antigravity
series_index: 11
description: "Google Antigravity의 세션 내 예약 스케줄링(/schedule), 영구 백그라운드 예약 자동화(/automation 및 sidecar.json), CRON_TZ 타임존, agent_permissions 최소 권한 부여 메커니즘을 해부하여 무인 실행 시 자동 거부 함정을 피하는 방법을 정리합니다."
cover: /img/antigravity/11-sidecars-automation-cover.webp
---

일상적으로 Antigravity로 엔지니어링 작업을 진행하다 보면, 머지않아 시간과 관련된 두 가지 요구 사항을 마주하게 됩니다.

1. 현재 세션에서 오래 걸리는 CI 빌드를 막 푸시했거나 백그라운드 하위 작업을 띄워 놓은 상황에서, Agent가 5분마다 진행 상태를 확인하거나 3분이 지나도 응답이 없으면 먼저 알림을 주길 원하는 경우입니다.
2. 매주 평일 오전 9시가 되면 Agent가 스스로 깨어나 CI가 실패한 GitHub PR과 블로그 점검 결과를 일일 리포트로 정리해 로컬 디렉터리에 저장하길 원하는 경우입니다. 심지어 그때는 컴퓨터 터미널에 대화 창이 아예 열려 있지 않습니다.

처음 입문할 때 이 두 가지를 가장 쉽게 혼동합니다. Bash에서 `sleep 60` 무한 루프를 억지로 돌려 명령 실행 채널을 통째로 막아 버리거나, 현재 창에서 `/schedule`을 입력해 두고 내일 아침 9시에 자동으로 돌 거라 기대했다가 저녁에 터미널을 닫는 순간 작업까지 함께 사라지는 식입니다.

Antigravity는 사실 예약 기능을 두 가지 메커니즘으로 엄격하게 분리해 두었습니다. 현재 세션에 종속되는 `/schedule`(내부적으로는 `schedule` 도구)과 백그라운드 상주 관리 영역에 영구 저장되는 `/automation`(내부적으로는 `sidecar.json`)입니다. 둘의 경계를 정확히 이해하고, 무인 실행에서 가장 중요한 `agent_permissions` 사전 권한 부여까지 갖춰야 예약 작업이 비로소 안정적으로 돌아갑니다.

<!-- more -->

![Antigravity /schedule 세션 예약과 /automation 영구 Sidecar 아키텍처 비교](/img/antigravity/11-sidecars-schedule-map.webp)

---

## 1. 먼저 두 가지 '예약'을 명확히 구분하기: `/schedule` vs `/automation`

두 메커니즘 모두 이름에 schedule이 들어가지만, 실행 주체와 생명주기, 적합한 시나리오가 완전히 다릅니다. 아래 표를 기준으로 용도에 맞게 선택하는 것이 가장 빠릅니다.

| 비교 항목 | `/schedule` (세션 내 예약 도구) | `/automation` (영구 Sidecar) |
| :--- | :--- | :--- |
| 내부 실행 주체 | 현재 세션의 `schedule` 백그라운드 태스크 | `"builtin": "schedule"` 타입의 Sidecar 프로세스 |
| 영구 설정 파일 | 디스크 설정 파일 없음, 세션 내에서 동적 생성 | `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json` |
| 생명주기 | 현재 세션 및 프로세스에 종속, 세션 종료나 재시작 시 중단 | 백그라운드 상주 관리, 현재 터미널에 대화가 열려 있을 필요 없음 |
| 트리거와 컨텍스트 | 현재 세션에 높은 우선순위의 Prompt를 주입하며 전체 컨텍스트 유지 | `agentapi new-conversation -- <prompt>`를 실행해 매번 완전히 새로운 무상태 세션 기동 |
| 권한 모드 | 현재 세션의 인터랙티브 승인 방식 계승 | 무인 실행 모드, 전역 권한과 프리셋만 상속하며 나머지 미승인 작업은 전부 자동 거부 |
| 대표적인 용도 | CI 대기, 백그라운드 하위 작업 모니터링, 단기 폴링(`shell sleep` 대체) | 매일 이메일 요약, 평일 오전 9시 PR 점검, 주간 할 일 목록 생성 |

### 1. `/schedule`: 현재 세션의 비동기 알람이자 폴링 도구

`/schedule`은 내장 `schedule` 도구에 대응하며, 세션 내부의 대기와 주기적 확인 문제를 해결해 터미널에서 `sleep` 명령을 쓰는 습관을 완전히 대체합니다. 서로 배타적인 두 가지 모드를 지원합니다.

- 일회성 카운트다운(`DurationSeconds`): 초 단위 시간을 지정하면 백그라운드에서 타이머가 돌고 제어권을 즉시 반환합니다. 가장 실용적인 활용법은 `TimerCondition` 파라미터와 조합하는 것입니다. 기본값은 `never`(지정 시간이 다 될 때까지 대기)이며, `any`(아무 메시지나 도착하면 즉시 타이머를 취소하고 깨어남) 또는 특정 `sender ID`(지정한 Subagent나 백그라운드 태스크가 결과를 보고하는 즉시 타이머를 해제해 남은 시간을 헛되이 기다리지 않음)로 설정할 수 있습니다.
- 5필드 Cron 주기 트리거(`CronExpression`): `*/5 * * * *` 같은 표준 표현식을 지원합니다. 여기에 세 가지 정밀 제어 옵션이 함께 제공됩니다.
  - `MaxIterations`: 최대 트리거 횟수를 제한해 끄는 것을 잊어 메시지가 끝없이 쏟아지는 상황을 방지합니다. 비워 두면 무제한으로 트리거됩니다.
  - `ExactTiming`: 기본값은 `false`이며, 정각에 부하가 몰리는 현상을 피하기 위해 시스템이 약간의 랜덤 지터(jitter)를 자동으로 추가합니다. 시계 정각에 맞춰 정확히 실행해야 하는 경우에만 `true`로 설정합니다.
  - `IsDaemon`: Cron 모드에서만 사용할 수 있으며, 기본값은 현재 메인 작업이 끝나면 자동 종료됩니다. `true`로 지정해야 독립적인 상주 감시 작업으로 계속 트리거됩니다.

실행 중인 모든 `/schedule` 작업은 `manage_task` 도구가 관리합니다. `list`로 목록을 확인하고, `kill`로 언제든 중단할 수 있습니다.

### 2. `/automation`: 터미널에서 독립된 영구 백그라운드 예약 작업

작업이 날짜를 넘기거나 재시작 이후에도 무인으로 계속 실행되어야 한다면 반드시 `/automation`을 사용해야 합니다. 이 명령은 `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json` 경로에 선언적 설정 파일을 저장하고, 스케줄링 권한을 Antigravity의 백그라운드 Sidecar 관리자에게 위임합니다.

Cron 시각이 도래할 때마다 백그라운드는 작성해 둔 인자에 따라 `agentapi new-conversation -- <prompt>`를 호출하여 깨끗한 독립 세션을 새로 띄워 작업을 수행합니다.

### 3. 광의의 Sidecars 체계: 단순 예약 스케줄링 그 이상

Antigravity에서 예약 자동화는 Sidecars 체계의 한 가지 특화 형태일 뿐입니다. 로컬의 `~/.gemini/config/` 디렉터리를 열어 보면 `sidecars/` 폴더가 이미 기본으로 생성되어 있음을 확인할 수 있으며, 이 디렉터리는 실제로 세 종류의 동반 서비스를 수용합니다.

1. **내장 예약 스케줄러**(`"builtin": "schedule"`): `/automation` 안내에 따라 생성되며, 고정적으로 `"restart_policy": "always"`와 함께 구성합니다.
2. **커스텀 백그라운드 명령**(`"command"` Sidecar): 직접 작성한 상주 데몬 스크립트나 일회성 백그라운드 도구를 실행합니다. 상주 데몬에는 마찬가지로 `"restart_policy": "always"`를 지정하고, 일회성 작업에는 `"on-failure"` 또는 `"never"`를 지정합니다.
3. **UI 사이드바 및 플러그인 동반 서비스**: 9편에서 플러그인 검증을 다룰 때 확인했듯이 `agy plugin validate`의 통계 출력에 `sidecars` 개수가 명시적으로 포함됩니다. 플러그인은 자체 로컬 프록시나 동반 서비스를 함께 패키징해 플러그인의 시작·종료에 맞춰 같이 구동할 수 있습니다.

{% note info %}
공식 내장 `automation` 스킬에는 명확한 경계가 있습니다. `/automation`은 오직 Cron 기반 예약 자동화 생성만 담당합니다. 범용 `"command"` 데몬 프로세스나 UI 사이드바 Sidecar를 만드는 용도로 쓰지 말아야 하며, 세션 내 단기 타이머를 대체하는 용도로도 사용하지 않는 것이 좋습니다.
{% endnote %}

---

## 2. `sidecar.json` 규격과 반드시 지켜야 할 5가지 핵심 규칙

로컬 환경에서 `~/.gemini/config/sidecars/`를 실제로 확인해 보면 디렉터리가 기본적으로 준비되어 있습니다. 각 자동화 작업은 `kebab-case`로 명명된 독립 하위 디렉터리(예: `daily-pr-check`)를 하나씩 차지하고, 그 안에 `sidecar.json` 파일을 둡니다.

```text
~/.gemini/config/sidecars/
└── daily-pr-check/
    └── sidecar.json
```

![sidecar.json 표준 구조, CRON_TZ 타임존 및 최소 권한 access_grants 요약](/img/antigravity/11-sidecar-json-demo.webp)

바로 참고해 쓸 수 있는 표준 설정 템플릿은 다음과 같습니다.

```json
{
  "builtin": "schedule",
  "args": [
    "CRON_TZ=Asia/Shanghai 0 9 * * 1-5",
    "agentapi",
    "new-conversation",
    "--",
    "Check open pull requests in /home/user/work/app using gh CLI. List any PR with failing CI checks or unresolved review comments, and save a Markdown digest to /home/user/digests/pr-daily.md."
  ],
  "restart_policy": "always",
  "display_name": "Daily PR Status Check",
  "description": "Every weekday at 9:00 AM (Asia/Shanghai), checks open pull requests and writes a summary of failing checks or review comments.",
  "agent_permissions": {
    "workspace_uris": [
      "file:///home/user/work/app"
    ],
    "access_grants": [
      "command(gh pr list)",
      "command(gh pr view)",
      "write_file(/home/user/digests)"
    ]
  }
}
```

이 파일을 작성할 때는 다음 5가지 엄격한 규칙 중 하나라도 어기면 조용히 무효화되거나 의도와 다르게 동작합니다.

1. **최상위 및 중첩 필드명은 모두 snake_case 사용**
   `restart_policy`, `display_name`, `agent_permissions`, `access_grants`, `workspace_uris`가 모두 이에 해당합니다. 9편의 `plugin.json`을 작성하던 습관대로 `displayName` 같은 camelCase로 적어 버리면 필드가 아예 매칭되지 않습니다.
2. **첫 번째 인자 `args[0]`는 반드시 `CRON_TZ`가 포함된 완전한 5필드 Cron 문자열**
   `"builtin": "schedule"`일 때 `args[0]` 자리에는 무조건 스케줄 표현식이 와야 하며, 이를 생략하거나 실행 바이너리를 0번 인덱스에 두어서는 안 됩니다. 타임존은 반드시 표준 IANA 명칭(예: `CRON_TZ=Asia/Shanghai`, `CRON_TZ=America/New_York`)을 써야 하며, `PST`·`CST` 같은 약어나 `+08:00` 오프셋 표기는 금지됩니다. 커스텀 Cron 문자열에 이미 `CRON_TZ=`나 `TZ=` 접두사가 붙어 있다면 그대로 유지하고 접두사를 이중으로 겹쳐 쓰지 않아야 합니다.
3. **Prompt 앞에는 반드시 이중 하이픈(`--`) 구분자를 두고, 로컬 스크립트는 안정적인 절대 경로만 기재**
   `args` 배열의 `"agentapi"`, `"new-conversation"`, `"--"`, `"<prompt>"` 구성에서 `"--"`는 CLI 옵션과 프롬프트를 확실히 분리해 프롬프트가 하이픈으로 시작할 때 플래그로 오인되는 일을 막아 줍니다. 작업에서 로컬 스크립트를 호출한다면 경로는 장기적으로 유지되는 안정적인 디렉터리의 절대 경로로 고정해야 하며, `sidecar.json`이나 스크립트 파일, `~/.gemini/config/` 내부의 심볼릭 링크가 `/tmp` 또는 언제든 삭제될 수 있는 임시 워크스페이스를 가리키도록 두어서는 안 됩니다.
4. **재시작 정책 `restart_policy`에는 소문자 리터럴만 허용**
   `"builtin": "schedule"`과 상주 데몬 프로세스에는 반드시 `"always"`를 기재해야 합니다. `"on-failure"`와 `"never"`는 일회성 `"command"` Sidecar 전용입니다. proto 열거형 이름인 `"SIDECAR_RESTART_POLICY_ALWAYS"`나 Docker 습관에 따른 `"unless-stopped"` 같은 값은 절대 쓰지 말아야 합니다.
5. **Prompt는 100% 자기 완결적(self-contained)으로 작성**
   매 트리거마다 직전 실행의 컨텍스트가 전혀 없는 백지 상태의 새 세션이 열립니다. 따라서 데이터 소스, 호출할 도구, 필터링 조건, 출력 형식, 저장 경로까지 프롬프트 안에 빠짐없이 한 번에 명시해야 합니다.

{% note warning %}
설정을 작성할 때 파일 간 네이밍 습관 충돌을 특히 주의해야 합니다. `plugin.json`에서는 표시 이름 필드가 `displayName`(camelCase)이지만, `sidecar.json`에서는 모든 필드에 snake_case가 강제되어 `display_name`으로 적습니다. 파일을 직접 생성하거나 스니펫을 복사할 때 가장 실수하기 쉬운 지점입니다.
{% endnote %}

---

## 3. 무인 실행의 최대 함정: `agent_permissions` 사전 권한 부여와 "먼저 테스트 실행 후 활성화"

많은 사용자가 처음으로 `sidecar.json`을 설정하고 대시보드에서 스위치를 켠 뒤 다음 날 일일 리포트가 도착하기를 기대하지만, 새 세션 기록을 열어 보면 도구 호출이 전부 에러로 거부되어 있는 상황을 겪습니다.

원인은 Cron이 아니라 무인 실행 환경의 권한 모델에 있습니다. 백그라운드 예약 작업이 실행될 때는 화면 앞에서 "실행 허용" 버튼을 눌러 줄 사람이 없습니다. 해당 실행 프로젝트는 **전역 권한과 프리셋만 상속하며, 미리 허가되지 않은 명령 실행, 파일 읽기/쓰기, 네트워크 요청, MCP 호출은 예외 없이 모두 자동 거부(auto-denied)**됩니다.

이 때문에 공식 `/automation` 표준 생성 흐름은 일부러 5단계로 설계되어 있으며, 핵심은 활성화 전에 "테스트 실행으로 실제 의존성 수집하기" 과정을 끼워 넣는 데 있습니다.

{% mermaid %}
flowchart TD
    T1["Turn 1-2: 주기 / 구체적 시각 및 IANA 타임존 확정"] --> T3["Turn 3: 완전히 자기 완결적인 작업 Prompt 작성"]
    T3 --> T4["Turn 4: sidecars/sidecar-id/sidecar.json 생성"]
    T4 --> SAFE{"보안 레드라인: Agent 자체 활성화 엄금"}
    SAFE -->|"display_name과 sidecar://dashboard 출력"| T5["Turn 5: 현재 세션에서 1회 Test Run 수행"]
    T5 --> CHECK["명령 / 파일 읽기·쓰기 / URL / MCP 준비 상태 실측"]
    CHECK --> GRANT["실제 의존성만 최소화하여 agent_permissions에 기록"]
    GRANT --> ENABLE["사용자가 Automations Dashboard에서 직접 검토 후 활성화"]
    ENABLE --> CRON["지정 시각에 CRON_TZ 기준으로 agentapi new-conversation 트리거"]
    CRON --> RUN["무인 실행: 허용 목록만 통과, 나머지는 자동 거부"]
{% endmermaid %}

이 5단계 흐름대로 한 번 밟아 나가면 가장 안정적이고 수고도 줄어듭니다.

1. **Turn 1 · 주기 확정**: `Hourly`, `Daily`, `Weekly`, `Custom cron schedule` 중 하나를 선택합니다.
2. **Turn 2 · 시각과 타임존 확정**: 정확한 시간과 요일을 정합니다. 사용자가 타임존을 따로 말하지 않으면 Agent가 우선 호스트 OS의 타임존을 탐지해 표준 IANA 명칭으로 매핑합니다.
3. **Turn 3 · 자기 완결적 Prompt 다듬기**: 대상 데이터 소스, 판단 기준, 출력 형식을 한 번에 구체적으로 작성합니다.
4. **Turn 4 · 설정 파일 저장(단, 자동 활성화 금지)**: `~/.gemini/config/sidecars/<sidecar-id>/sidecar.json`을 생성합니다. 여기에는 매우 엄격한 보안 레드라인이 존재합니다. **Agent는 어떤 자동화도 스스로 활성화해서는 안 됩니다.** `user_config.json`을 수정해 `"enabled": true`를 써넣거나, 임의의 명령·RPC를 호출해 몰래 Sidecar를 띄우는 행위가 전면 금지됩니다. Agent는 정확한 `display_name`과 대시보드 진입 링크 `[Open Automations Dashboard](sidecar://dashboard)`만 사용자에게 안내하며, 사용자가 직접 검토한 뒤 스위치를 켜야 합니다.
5. **Turn 5 · 즉시 1회 Test Run 수행**: 현재 인터랙티브 세션에서 프롬프트대로 한 번 실제로 돌려 봅니다. 이 과정을 거치면 세 가지 직접적인 이점이 있습니다. 누락된 CLI 도구나 만료된 로그인 세션이 그 자리에서 즉시 드러나고, 실제 실행에 사용된 모든 명령·디렉터리·도메인·MCP를 있는 그대로 `agent_permissions`에 채워 넣을 수 있으며, 테스트 도중 더 나은 CLI 옵션이나 스킬 경로를 발견하면 `args` 안의 프롬프트에 바로 반영해 안정성을 높일 수 있습니다.

### `agent_permissions` 세밀한 권한 부여 문법 요약

테스트 실행이 끝나면 실제로 필요한 권한만 아래의 최소 단위 문법에 맞춰 `agent_permissions`에 정리합니다.

| 필드 / 권한 부여 문법 | 유효한 최소 예시 | 적용 범위 및 작성 요구 사항 |
| :--- | :--- | :--- |
| `workspace_uris` | `["file:///home/user/work/app"]` | 안정적인 특정 워크스페이스 디렉터리에 읽기/쓰기 접근 권한 부여, `file://` 절대 URI 사용 필수 |
| `command(<prefix>)` | `command(gh pr list)` | 존재가 검증된 구체적 바이너리와 하위 명령 접두사만 허용, 전체 도구 체인 무분별 개방 금지 |
| `read_file(<path>)` / `write_file(<path>)` | `read_file(/home/user/notes)` | 실제 읽거나 쓰는 절대 디렉터리·파일 경로까지 정확히 지정, 쓰기 권한은 출력 디렉터리로 좁혀 제한 |
| `mcp(<server>/<tool>)` | `mcp(github/list_issues)` | 현재 환경에 실제로 구성되어 있는 MCP Server와 구체적인 도구 이름만 지정 |
| `read_url(<domain>)` / `execute_url(<domain>)` | `read_url(github.com)` | 대상 도메인 단위로 읽기 전용 조회 또는 실행 요청 허용 |

{% note danger %}
`agent_permissions`를 설정할 때 절대 넘지 말아야 할 두 가지 레드라인이 있습니다. 첫째, 광범위한 와일드카드 사용을 엄격히 금지합니다. `command(*)`, `read_file(*)`, `read_file(/)`, `write_file(*)`, `write_file(/)`, `mcp(*)`, `read_url(*)`는 물론 존재하지도 않는 `allow(*)` 래퍼 문법도 쓸 수 없습니다. 둘째, 로컬에 설치되거나 설정되지 않은 MCP Server와 명령 접두사를 임의로 지어내서는 안 되며, 반드시 실제 실행으로 검증된 도구만 기재해야 합니다.
{% endnote %}

---

## 4. 두 가지 실전 시나리오 설정 비교

이론을 매일 마주하는 두 가지 구체적인 작업에 대입해 보면 `/schedule`과 `sidecar.json`이 각각 어떤 상황에서 가장 손에 잘 맞는지 확실히 체감할 수 있습니다.

### 시나리오 A: CI 빌드나 백그라운드 하위 작업을 기다리는 상황 (`/schedule` 사용)

현재 세션에서 막 브랜치를 푸시해 GitHub Actions를 돌렸거나, Subagent에게 전체 회귀 테스트를 맡겨 둔 상황이라고 가정해 보겠습니다. 이때 모델이 터미널에서 `sleep 180`을 입력하게 두어서는 절대 안 됩니다.

**방법 1: 이벤트 기반 깨우기 + 카운트다운 안전망**
`schedule` 도구에 180초짜리 일회성 타이머를 설정하되, `TimerCondition`에 해당 백그라운드 태스크 또는 Subagent의 발신자 ID(또는 `any`)를 지정합니다.

```json
{
  "DurationSeconds": 180,
  "TimerCondition": "<background-task-or-subagent-id>",
  "Prompt": "백엔드 회귀 테스트 작업이 3분 넘게 응답이 없습니다. 최신 로그를 확인하고 병목 지점을 보고해 주세요."
}
```

작업이 45초 만에 끝나면 완료 메시지가 도착하는 순간 180초 타이머가 조기 취소되고 Agent가 즉시 깨어납니다. 실제로 작업이 멈춰 타임아웃이 발생했을 때만 180초 시점의 알림이 울립니다.

**방법 2: 횟수 제한을 둔 외부 빌드 상태 주기적 폴링**
외부 CI를 기다리는 경우처럼 타이머를 취소해 줄 내부 태스크 메시지가 없다면, Cron 폴링으로 전환하고 최대 반복 횟수 상한을 둡니다.

```json
{
  "CronExpression": "*/5 * * * *",
  "MaxIterations": 6,
  "ExactTiming": false,
  "IsDaemon": false,
  "Prompt": "현재 브랜치의 최신 GitHub Actions 상태를 확인하세요. 통과했거나 실패했다면 결론을 보고하고 manage_task로 이 폴링을 취소하세요. 아직 실행 중이면 다음 확인을 기다리세요."
}
```

최대 6회(30분)만 확인하고 자동으로 마무리되며, 기본 지터가 적용되어 정각에 쏠리지 않습니다. 결과가 일찍 나오면 `manage_task`로 즉시 `kill`하여 정리합니다.

### 시나리오 B: 평일 오전 9시마다 PR과 블로그 깨진 링크를 점검해 일일 리포트 생성 (`sidecar.json` 사용)

이처럼 매일 정해진 시각에 터미널을 꺼 둔 상태에서도 돌아야 하는 정기 점검은 `~/.gemini/config/sidecars/weekday-pr-blog-digest/sidecar.json`에 구성합니다.

```json
{
  "builtin": "schedule",
  "args": [
    "CRON_TZ=Asia/Shanghai 0 9 * * 1-5",
    "agentapi",
    "new-conversation",
    "--",
    "Run two morning checks: (1) Use gh CLI in /home/user/work/app to list open pull requests with failing CI checks or pending review comments; (2) Check recent Markdown posts under /home/user/hippo/blog/hippo0913.github.io/source/_posts for broken external links or missing cover paths. Write a concise Chinese Markdown report named YYYY-MM-DD-morning-digest.md to /home/user/digests/."
  ],
  "restart_policy": "always",
  "display_name": "Weekday PR & Blog Morning Digest",
  "description": "Every weekday at 9:00 AM (Asia/Shanghai), inspects failing PRs and recent blog post links, then writes a daily Markdown report.",
  "agent_permissions": {
    "workspace_uris": [
      "file:///home/user/work/app"
    ],
    "access_grants": [
      "command(gh pr list)",
      "command(gh pr view)",
      "read_file(/home/user/hippo/blog/hippo0913.github.io/source/_posts)",
      "write_file(/home/user/digests)",
      "read_url(github.com)"
    ]
  }
}
```

파일을 저장한 뒤에는 먼저 현재 세션에서 Test Run을 한 번 수행합니다. `gh auth status`가 유효한지, `/home/user/digests`에 쓰기가 가능한지, 실행 중에 다른 하위 명령을 추가로 호출하지는 않는지 확인합니다(예를 들어 `gh pr checks`도 필요하다는 사실을 발견하면 즉시 `command(gh pr checks)` 한 줄을 추가합니다). 검증을 마치면 `[Open Automations Dashboard](sidecar://dashboard)`를 열어 `Weekday PR & Blog Morning Digest`를 찾은 뒤 직접 스위치를 켜 활성화합니다.

---

## 5. 실전에서 가장 자주 빠지는 5가지 함정

1. **권한 허용 목록 누락: 낮에는 잘 돌다가 새벽에 전부 거부됨**
   낮에 터미널을 지켜보며 테스트할 때는 권한 요청이 뜰 때마다 습관적으로 허용을 눌러 주고 작업이 다 통과했다고 착각하기 쉽습니다. 하지만 새벽에 무인 모드로 새 세션이 열리면 팝업도 뜨지 않고 확인해 줄 사람도 없으므로, `agent_permissions.access_grants`에 빠진 명령과 디렉터리 쓰기는 모두 자동 거부(auto-deny)됩니다. `/automation`을 새로 만들 때마다 반드시 Turn 5의 Test Run을 마친 뒤 활성화하는 습관을 들여야 합니다.
2. **`CRON_TZ` 타임존 접두사 누락: 오전 9시 리포트가 오후 5시에 발송됨**
   Cron 표현식에 타임존 접두사를 생략하면 UTC 기준으로 동작하기 쉬워 `Asia/Shanghai`(UTC+8) 기준보다 8시간 늦게 실행됩니다. `CRON_TZ=+08:00`이나 `CRON_TZ=CST`처럼 적는 실수도 잦은데, 반드시 `CRON_TZ=Asia/Shanghai` 같은 표준 IANA 명칭으로 통일해야 합니다.
3. **스크립트나 심볼릭 링크가 임시 디렉터리를 가리켜 며칠 뒤 조용히 실패함**
   편의상 검증 스크립트를 `/tmp`나 임시로 클론한 feature 워크스페이스에 두거나, `~/.gemini/config/` 안에 단기 워크스페이스를 가리키는 심볼릭 링크를 걸어 두는 경우입니다. 며칠 뒤 임시 디렉터리가 정리되는 순간 다음 Sidecar 트리거 때 파일을 찾지 못해 그대로 실패합니다.
4. **매 트리거가 백지 새 세션이라는 점을 잊고 프롬프트에 이전 날짜 기억을 전제함**
   프롬프트에 "어제 목록에 이어서 오늘 새로 생긴 이상 항목만 보고해 줘"라고 적으면서, 어제 리포트가 어느 디렉터리에 어떤 파일명 규칙으로 저장되어 있는지는 전혀 명시하지 않는 실수입니다. 새로 기동되는 `agentapi new-conversation`에는 직전 컨텍스트가 일절 없으므로, 과거 기록과 비교해야 한다면 이전 파일의 절대 경로와 읽기 절차를 프롬프트에 명시적으로 적어 주어야 합니다.
5. **Shell에서 `sleep`으로 억지 폴링하다 터미널을 막고 타임아웃까지 소모함**
   세션 내에서 긴 작업을 기다릴 때 Agent가 `run_command`로 `sleep 60`을 실행하게 두어서는 안 됩니다. 명령 실행 채널을 점유해 타임아웃 한도에 걸리기 쉬울 뿐 아니라, 하위 작업이 일찍 끝났을 때 즉시 깨어날 기회도 놓치게 됩니다. 이런 대기는 바로 `/schedule`에 `TimerCondition`이나 `CronExpression`을 조합해 맡기고, 작업이 끝나면 `manage_task`로 깔끔하게 취소하는 편이 정석입니다.

---

## 시리즈 내비게이션

- 목차: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
- 이전 글: [멀티 Agent 오케스트레이션: Subagents, `/swarm`, Python Workflows](/ko/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)
- 다음 글: [Antigravity 2.0 데스크톱 앱과 Remote Control 원격 제어](/ko/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)
