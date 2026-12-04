---
title: "멀티 세션 Chrome 병렬 제어 충돌 방지: 탭 소유권 격리, 데스크톱 입력 뮤텍스 및 6번째 상태등 실전"
date: 2026-11-30 16:55:00
updated: 2026-11-30 16:55:00
tags:
  - Antigravity
  - Gemini
  - 엔지니어링 실전
categories:
  - Antigravity 실전
series: antigravity-advanced
series_index: 5
description: "여러 agy 세션이 공용 Chrome이나 데스크톱 키보드·마우스를 동시에 제어할 때, 서로 탭을 닫거나 창 포커스를 빼앗고 입력이 충돌하는 문제를 어떻게 막을 수 있을까요? CDP targetId 기반 양방향 MCP 프록시 가드레일, 물리 데스크톱 입력 임대 뮤텍스, 그리고 15초 깜빡임 방지 유지 창을 갖춘 🟠 6번째 터미널 제목 상태등을 상세히 해부합니다."
cover: /img/antigravity/adv-05-cover.webp
---

앞선 편들에서 `agyr`, 5색 창 제목 알림, 그리고 Chrome MCP 지연 로딩까지 모두 매끄럽게 자리 잡고 나니 곧바로 새로운 행복한 고민이 생겼습니다. **이제는 평소에도 터미널 분할 창을 서너 개씩 띄워 두고 여러 `agy` 세션을 병렬로 굴리는 일이 일상이 되었기 때문입니다.**

각 세션이 얌전히 코드만 수정할 때는 아무런 문제가 없습니다. 하지만 그중 두 세션이 동시에 브라우저를 제어하기 시작하거나, 어느 한 세션이 `xdotool` / `wmctrl`로 데스크톱을 건드리는 순간 문제가 바로 터집니다.

1. **서로 탭을 덮어쓰는 충돌**: 모든 세션이 동일한 디버깅용 Chrome 인스턴스(`127.0.0.1:9223`)를 공유하다 보니, 세션 B가 자칫하면 세션 A가 디버깅하던 페이지를 잘못 클릭하거나 다른 주소로 이동시키고, 심지어 닫아 버리기도 합니다.
2. **시도 때도 없는 창 포커스 탈취**: 백그라운드 세션이 갑자기 `select_page(bringToFront=true)`를 호출하면 Chrome 창이 화면 맨 앞으로 튀어나와 작업 중이던 타이핑 흐름을 그대로 끊어 버립니다.
3. **어느 세션이 화면을 조작 중인지 파악 불가**: 터미널 제목 표시줄의 5색 상태등(🔴/🔵/🟡/🟣/🟢)에서는 코드를 실행할 때도, UI를 조작할 때도 똑같이 `🟣`로 표시됩니다. 곁눈질만으로는 어느 분할 창이 지금 내 브라우저나 데스크톱을 건드리고 있는지 도무지 구분할 수 없습니다.

이 글에서는 멀티 세션 브라우저·데스크톱 동시성 제어를 완성한 전 과정을 정리합니다. 멀티 세션의 병렬 효율은 그대로 유지하면서 **양방향 MCP 프록시로 탭 소유권을 강제 격리**하고, **어휘 수준의 Hook으로 물리 키보드·마우스에 임대(lease) 뮤텍스**를 걸었으며, 터미널 제목 표시줄에는 **15초 깜빡임 방지 유지 창**을 갖춘 6번째 상태등 **`🟠`**를 추가했습니다.

<!-- more -->

![멀티 세션 Chrome 탭 소유권 격리, 물리 데스크톱 뮤텍스 및 6번째 상태등 아키텍처](/img/antigravity/adv-05-chrome-guard-architecture.webp)

---

## 1. 먼저 경계부터 정하기: 왜 Chrome에 전역 뮤텍스를 걸지 않았을까?

구현에 들어가기 전에 세 가지 대안의 장단점을 먼저 따져 보았습니다. 차이는 매우 명확했습니다.

| 방안 | 핵심 방식 | 장점 | 치명적 단점 |
| :--- | :--- | :--- | :--- |
| **전역 Chrome 뮤텍스** | Hook에 파일 락을 걸어 한 번에 한 세션만 Chrome MCP를 호출하도록 제한 | 구현이 가장 단순함 | 세션 A가 긴 페이지 디버깅 흐름을 도는 동안 세션 B가 그대로 블로킹되어 Hook 타임아웃에 걸리기 쉬움 |
| **세션별 독립 Chrome 인스턴스** | 세션마다 디버깅 포트와 독립 Profile을 동적 할당 | 격리 수준이 가장 철저함 | 로그인 상태(Cookie)가 전부 초기화되고 메모리가 배로 폭증하며, [2편](/ko/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)의 탭 그룹 확장도 무의미해짐 |
| **계층형 동시성 보호 (최종 채택)** | **Chrome은 공용 인스턴스 + 프록시 계층 탭 소유권 가드레일 + 포커스 탈취 방지; 물리 키보드·마우스는 크로스 세션 임대 뮤텍스** | 공용 로그인 상태 유지, 진정한 멀티 세션 병렬 실행, 상호 오조작 차단, 추가 메모리 오버헤드 제로 | 지연 로딩 스크립트를 양방향 JSON-RPC 프록시로 업그레이드해야 함 |

근저에 깔린 원칙은 단순합니다. **리소스 단위로 격리할 수 있는 대상(브라우저 탭)은 철저히 병렬 격리하고, 태생적으로 전역에 하나뿐인 물리 리소스(마우스, 키보드, 창 포커스)만 정직하게 직렬 락을 겁니다.**

---

## 2. `chrome-devtools-mcp` 소스를 뜯어보고 피한 `pageId` 최대의 함정

처음에는 조금 편하게 가고 싶었습니다. `chrome-devtools-mcp`의 `click`, `navigate_page`, `close_page`는 모두 `pageId`를 명시적으로 넘기고, 이미 `--backgroundNewPages`도 켜 두었으니 `pageId`만 공용 락 파일에 기록하면 끝나는 것 아닐까 생각했습니다.

혹시 몰라 `chrome-devtools-mcp`(v1.14.0)의 `McpContext.js` 소스를 열어 본 순간 등골이 서늘해졌습니다. **`pageId`는 전역 ID가 아니라, 각 MCP 자식 프로세스가 1부터 제각각 증가시키는 로컬 카운터(`let nextPageId = 1`)였던 것입니다.**

이는 곧 다음을 의미합니다.
- 세션 A와 세션 B는 각각 별도의 `chrome-devtools-mcp` 자식 프로세스를 띄웁니다.
- 세션 A 입장의 `pageId: 2`는 관리자 대시보드 페이지일 수 있지만, 세션 B 입장의 `pageId: 2`는 문서 페이지일 수 있습니다.
- 로컬 `pageId`를 그대로 크로스 프로세스 소유권 등록에 쓰면 방어선이 무력화될 뿐 아니라 엉뚱한 탭을 정확하게 오차단하게 됩니다.

프로세스를 넘어 유일하고 안정적으로 유지되는 식별자는 Chrome **CDP**(Chrome DevTools Protocol, Chrome 저수준 디버깅 프로토콜)의 `GET http://127.0.0.1:9223/json/list`가 반환하는 **`targetId`**입니다. 따라서 크로스 세션 격리를 구현하려면 반드시 한 층의 매핑을 두어야 합니다. **각 프록시 프로세스는 메모리에서 `local_page_id ↔ targetId`를 유지하고, 디스크의 공용 락 파일에는 전역 `targetId → owner_pid`만 저장합니다.**

---

## 3. 지연 로딩 스크립트를 양방향 MCP 프록시로 업그레이드

[2편](/ko/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)에서 작성한 `~/.gemini/bin/chrome-devtools-mcp-lazy.py`는 원래 단방향 stdin 포워더였습니다(첫 `tools/call`을 가로챌 때만 Chrome을 띄우고 stdout은 그대로 상속해 통과시켰습니다). MCP 응답에 담긴 페이지 목록을 읽어 오고 월권 호출을 차단하기 위해, 이를 **양방향 JSON-RPC stdio 프록시**로 업그레이드했습니다(메인 스레드가 stdin을 읽고, 백그라운드 스레드 `pump_stdout`이 자식 프로세스의 stdout을 읽는 구조입니다).

멀티 세션 동시성 가드레일의 전체 상호작용 흐름은 다음과 같습니다.

{% mermaid %}
sequenceDiagram
    participant A as AGY 세션 A (프록시 PID 101)
    participant B as AGY 세션 B (프록시 PID 202)
    participant REG as .tab-owners.json (flock)
    participant CDP as Chrome CDP /json/list

    A->>CDP: new_page 호출 전 스냅샷 before_ids 수집
    A->>CDP: 새 탭 생성 완료 후 차집합 계산 → targetId=T1
    A->>REG: 파일 락 획득 후 T1 소유권 등록 → owner_pid=101
    B->>CDP: list_pages로 페이지 조회 및 local_id ↔ targetId 매핑
    B->>REG: 소유권 조회 및 종료된 PID / 닫힌 탭 정리
    Note over B: 응답에 주석 추가:<br/>T1 [owned by another active session - DO NOT TOUCH]
    B->>B: 모델이 여전히 T1에 click/close 시도 → 프록시가 즉시 isError: true 반환
    Note over B: 하위 Chrome MCP로 전달되는 월권 호출 0건
{% endmermaid %}

핵심 구현은 4가지 세부 요소로 나뉘며, 모두 Python 표준 라이브러리만으로 작성했습니다(Linux/macOS는 `fcntl.flock`, Windows는 자동으로 `msvcrt.locking`으로 전환됩니다).

### 1. 파일 락 소유권 테이블 + 좀비 락 자동 정리

공용 소유권 테이블은 디버깅 Profile 디렉터리(`~/.local/share/chrome-mcp-profile/.tab-owners.json`)에 두고 `.tab-owners.lock`을 짝으로 사용합니다. 읽고 쓰기 전마다 두 단계의 자동 정리를 수행합니다.
- `os.kill(pid, 0)`으로 소유 프로세스의 생존 여부를 확인해, 이미 종료된 세션의 기록은 즉시 회수합니다.
- 현재 CDP `/json/list`의 활성 탭 집합과 대조해 이미 닫힌 탭도 함께 정리합니다.

### 2. `new_page` 차집합 등록 + `list_pages` 소프트/하드 이중 보호

- **소유권 등록**: `new_page` 요청을 받기 전에 먼저 `/json/list`를 한 번 조회해 `before_ids`를 기록해 둡니다. 성공 응답이 돌아온 뒤 다시 한 번 조회해 차집합을 구하면 새로 생성된 `targetId`를 정확히 특정할 수 있고, 이를 현재 프로세스의 `local_page_id`와 바인딩합니다.
- **소프트 안내**: `pump_stdout`이 `## Pages`가 포함된 응답 텍스트를 가로채 자기 탭에는 `[yours]`를, 다른 활성 세션의 탭에는 `[owned by another active session - DO NOT TOUCH]`를 덧붙여 모델이 먼저 상황을 인지하게 합니다.
- **하드 차단**: 만약 모델이 안내를 무시하고 다른 활성 세션이 소유한 `pageId`에 `click`, `fill`, `navigate_page`, `close_page` 등 어떤 도구라도 호출하면, 프록시 계층이 즉시 가로채 단락(short-circuit) 처리하고 MCP 오류를 반환합니다.

```python
# chrome-devtools-mcp-lazy.py 핵심 인터셉트 구간 (민감 정보 제거 및 축약)
page_id = arguments.get("pageId")
if isinstance(page_id, int) and tool_name not in {"new_page", "list_pages"}:
    blocking_pid = registry.check_blocking_owner(page_id)
    if blocking_pid is not None:
        write_client(
            {
                "jsonrpc": "2.0",
                "id": msg.get("id"),
                "result": {
                    "isError": True,
                    "content": [
                        {
                            "type": "text",
                            "text": (
                                f"Blocked: pageId {page_id} is owned by another active AGY session "
                                f"(pid {blocking_pid}). Use one of your own tabs or call new_page to open a separate tab."
                            ),
                        }
                    ],
                },
            }
        )
        continue
```

{% note info %}
**'주인 없는 탭'은 의도적으로 허용합니다**: 디버깅용 Chrome에서 사용자가 직접 열어 둔 탭(예: 먼저 사람이 로그인하거나 캡차를 통과한 뒤 AGY에게 넘겨주는 경우)은 `.tab-owners.json`에 소유 PID가 기록되어 있지 않습니다. 이런 탭은 어느 세션에서나 정상적으로 조작할 수 있게 두어 사람과 Agent 간의 협업을 방해하지 않도록 했습니다.
{% endnote %}

### 3. `select_page`의 포커스 탈취 억제

`--backgroundNewPages`를 켜 두었더라도 모델이 탭을 전환할 때 `select_page`에 `bringToFront: true`를 넘겨 Chrome 창 전체를 화면 맨 앞으로 끌어올리는 경우가 여전히 발생합니다. 프록시 계층에서 이 인자를 일괄 `false`로 눌러 버립니다.

```python
allow_focus = os.environ.get("AGY_CHROME_ALLOW_FOCUS", "0") == "1"
if tool_name == "select_page" and not allow_focus and arguments.get("bringToFront"):
    arguments["bringToFront"] = False
    modified = True
```

정말로 브라우저를 화면 최상단으로 띄워야 하는 특수한 상황이라면 임시로 `AGY_CHROME_ALLOW_FOCUS=1`만 설정하면 바로 허용됩니다.

---

## 4. 물리 데스크톱 입력 뮤텍스: 어휘 수준 판별 + 임대 대기열

브라우저 탭은 격리해 병렬로 다룰 수 있지만, **물리 마우스, 키보드, 클립보드, 데스크톱 창 제어 명령어**(`xdotool`, `ydotool`, `wmctrl`, `xclip`, `scrot`, `osascript`, `pyautogui`/`pynput` 등)는 머신 전체에 단 한 세트뿐입니다. 두 세션이 동시에 명령을 보내면 커서와 입력이 그대로 뒤엉킵니다.

이를 해결하기 위해 독립 Hook 스크립트 `~/.gemini/config/hooks/ui-action-state.py`를 새로 추가했습니다. 'UI 동작 판별 + 물리 데스크톱 뮤텍스 + 제목 표시줄 상태 갱신' 세 가지를 가벼운 스크립트 하나에 모았습니다(1회 호출 실측 약 **25 ms**).

### 1. 어휘 수준 명령어 헤더 파싱으로 `grep xdotool` 오탐 근절

절대 `CommandLine`에 단순 부분 문자열 정규식을 걸어서는 안 됩니다. 그렇게 하면 Agent가 `grep -n xdotool title.py`나 `echo "xdotool"`만 실행해도 "데스크톱을 조작 중"이라고 오탐하게 됩니다.

스크립트는 `shlex.shlex(..., punctuation_chars=";&|(){}\n")`로 구문 구분자에 따라 각 하위 명령어를 분리한 뒤 `env`, `sudo`, `timeout`, `nice` 같은 접두 래퍼를 벗겨 내고, **실제로 실행되는 실행 파일 이름만 검사**합니다(`bash -c "..."`와 `python3 -c "import pyautogui; ..."`도 재귀적으로 분해합니다).

```python
# 일치(차단) 예시:
#   xdotool mousemove 100 200
#   env DISPLAY=:0 timeout 5 wmctrl -a Chrome
#   python3 -c "import pyautogui; pyautogui.click()"
#
# 오탐 없이 통과하는 예시:
#   grep -n xdotool ~/.gemini/config/hooks/ui-action-state.py
#   echo "don't run xdotool"
```

### 2. 물리 키보드·마우스 임대 뮤텍스 (Chrome 호출은 대기하지 않음)

- `chrome` / `browser` 판정 시: 세션 단위 UI 상태 파일만 기록하고 **락을 걸지 않아** 멀티 세션이 최고 속도로 병렬 실행됩니다.
- `desktop` 판정 시: `/tmp/agy-ui-action/desktop-input.lease` 임대를 선점합니다(`.lock` 파일 락으로 보호).
  - 락이 비어 있거나 / 자기 자신의 재진입이거나 / 임대 시간이 60초 TTL을 초과한 경우(크래시로 인한 데드락 방지): 즉시 획득하고 통과시킵니다.
  - 다른 세션이 점유 중인 경우: 백오프 루프로 최대 **20초** 대기하며, 락을 얻으면 통과시키고 타임아웃 시 `{"decision": "deny", "reason": "..."}`를 반환해 잠시 후 재시도하도록 안내합니다.
  - `PostToolUse`와 `Stop` Hook에서 임대를 자동으로 해제합니다.

### 3. `hooks.json`에 독립적으로 분리 마운트

기존의 `deny-docker`나 `title-waiting-choice`는 건드리지 않고, 독립된 `"title-ui-action"` 블록을 추가합니다.

```json
{
  "title-ui-action": {
    "PreToolUse": [
      {
        "matcher": ".*mcp.*|browser_.*|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ui-action-state.py start",
            "timeout": 25
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": ".*mcp.*|browser_.*|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 ~/.gemini/config/hooks/ui-action-state.py end",
            "timeout": 5
          }
        ]
      }
    ],
    "Stop": [
      {
        "type": "command",
        "command": "python3 ~/.gemini/config/hooks/ui-action-state.py clear",
        "timeout": 5
      }
    ]
  }
}
```

여기서 의도적으로 `.*` 전체 매칭을 쓰지 않고 호출 빈도가 높은 `read_file`, `edit_file`, `write_file`을 제외했습니다. 덕분에 `chrome-devtools`의 `call_mcp_tool`은 빠짐없이 포착하면서도 일상적인 코드 편집 속도는 전혀 늦추지 않습니다.

---

## 5. 6번째 상태등 `🟠`와 15초 깜빡임 방지 유지 창

[1편](/ko/2026/11/28/antigravity/adv-01-agyr-launcher-isolation-and-notifications/)에서 만든 `~/.gemini/antigravity-cli/title.py`는 원래 5가지 상태등을 지원했지만, 이제 정식으로 **6색 상태 머신**으로 업그레이드되었습니다.

| 우선순위 | 상태등 | 트리거 조건 | 의미 (힐끗 보기만 해도 개입 여부를 바로 판단) |
| :-: | :-: | :--- | :--- |
| 1 | `🔴` | `agent_state == "error"` | 오류 발생, 즉시 개입 필요 |
| 2 | `🔵` | `ask_question` 플래그 존재 및 `idle` 아님 | 객관식 선택지 결정을 기다리는 중 |
| 3 | `🟡` | `tool_confirmation_pending == true` | 명령어/도구 실행 승인 대기 중 |
| 4 | **`🟠`** | **실행 중이며 UI 동작 적중 (15초 유지 창 포함)** | **이 세션이 브라우저나 데스크톱 화면을 조작 중** |
| 5 | `🟣` | `is_busy` (실행 중 / Subagent / 백그라운드 작업) | 일반적인 추론, 코드 수정, 명령어 실행 중 |
| 6 | `🟢` | `idle` | 유휴 대기 상태 |

### 왜 15초 깜빡임 방지 유지 창이 필요할까?

실제로 브라우저를 조작할 때의 동작은 '이산적인 펄스 형태'로 일어납니다. `click` 한 번 호출하는 데는 200 ms밖에 걸리지 않고 → 모델이 스냅샷을 보며 4초간 생각한 뒤 → 다시 `fill`을 호출하는 데 300 ms가 걸리는 식입니다.

만약 `PostToolUse`가 끝나자마자 상태 파일을 바로 삭제해 버리면, 제목 표시줄이 `🟠`와 `🟣` 사이를 정신없이 오가며 오히려 시각적 방해가 됩니다.

그래서 상태 전이를 세 단계로 나누었습니다.
1. **`PreToolUse` (`start`)**: `{"active": true, "ts": now, "kind": "chrome"}`를 원자적으로 기록해 즉시 `🟠`로 전환합니다.
2. **`PostToolUse` (`end`)**: **파일을 삭제하지 않고** `{"active": false, "ts": now, "kind": "chrome"}`로 원자적 갱신합니다. `title.py`는 `active: false` 상태에서도 **15초**간 `🟠`를 유지하므로, 연속 브라우저 조작 중에는 주황색 불이 안정적으로 켜져 있고 손을 뗀 지 15초가 지나면 자연스럽게 `🟣`로 돌아갑니다.
3. **고착 방지 2중 안전장치**:
   - `active: true` 상태가 **180초**를 넘기면 비정상 체류로 간주해 자동으로 `🟣`로 복귀합니다.
   - `Stop` Hook이 상태 파일을 즉시 삭제하며, `title.py`도 `idle`(`not is_busy`)을 감지하는 즉시 `🟢`를 강제 표시하므로 "작업이 끝났는데도 주황불이 계속 켜져 있는" 민망한 상황은 절대 생기지 않습니다.

```python
# title.py 핵심 판별 로직
UI_HOLD_SECONDS = 15.0
UI_ACTIVE_STALE_SECONDS = 180.0

def is_ui_action_active(state_key: str) -> bool:
    state_file = UI_STATE_DIR / f"{state_key}.json"
    if not state_file.is_file():
        return False
    info = json.loads(state_file.read_text(encoding="utf-8"))
    age = time.time() - float(info["ts"])
    if age < -5.0:
        return False
    if info.get("active") is True:
        return age < UI_ACTIVE_STALE_SECONDS
    return age < UI_HOLD_SECONDS
```

---

## 6. 배포 직전에 잡아낸 실전 함정 두 가지

코드를 다 짰다고 해서 "눈으로 보기에 괜찮아 보인다"며 마무리하면 안 됩니다. 이번에도 일부러 이중 프로세스 동시성 테스트와 실제 `agy -p` 엔드투엔드 테스트를 작성해 돌려 보았고, 역시나 깊숙이 숨어 있던 함정 두 개를 현장에서 잡아냈습니다.

### 함정 1: `SIGTERM` 수신 시 프록시 프로세스가 멈춰 좀비 탭 소유권이 남을 뻔한 문제

이중 프로세스 자동화 테스트에서 세션 A와 세션 B용 실제 `chrome-devtools-mcp-lazy.py` 프로세스 두 개를 띄운 뒤 세션 B에 `terminate()`(`SIGTERM` 전송)를 호출했더니, 그대로 `subprocess.TimeoutExpired`가 발생하며 멈춰 버렸습니다.

원인은 아주 전형적이었습니다.
- 프록시 스크립트의 `forward_signal()`이 `SIGTERM`을 자식 프로세스 `chrome-devtools-mcp`로 전달하기는 했지만, **메인 스레드 본인은 여전히 `sys.stdin.buffer.readline()`에 꽉 막혀 대기 중**이었습니다.
- 테스트 부모 프로세스가 아직 stdin 파이프를 닫지 않았기 때문에 메인 스레드가 깨어나지 못했고, 그 결과 `finally:` 블록의 `registry.release_all_mine()`과 자식 프로세스 회수가 아예 실행되지 않았습니다.

해결책은 매우 깔끔했습니다. `forward_signal` 안에 `raise SystemExit(128 + signum)` 한 줄을 추가해 메인 스레드의 블로킹 읽기를 강제로 끊고 `finally` 블록으로 진입하게 했으며, 자식 프로세스에는 `wait(timeout=2.0)` + `kill()` 폴백을 붙여 주었습니다.

```python
def forward_signal(signum: int, _frame: object) -> None:
    if proc.poll() is None:
        try:
            proc.send_signal(signum)
        except ProcessLookupError:
            pass
    raise SystemExit(128 + signum)
```

수정 후 이중 프로세스 동시성 테스트를 다시 실행하자 종료 시간이 순식간에 밀리초 단위로 줄어들었고, `.tab-owners.json`의 소유권 기록도 즉시 깔끔하게 정리되었습니다.

### 함정 2: `hooks.json`을 수정하고 현재 세션에서 바로 테스트했는데 상태등이 안 켜진 이유

파일 네 개를 모두 수정한 뒤 **이미 실행 중이던 현재 세션**에서 바로 `chrome-devtools` `list_pages`를 호출하며 제목 표시줄이 주황색으로 바뀌길 기대했습니다. 그런데 미동도 없었고 `/tmp/agy-ui-action/` 디렉터리조차 생성되지 않았습니다.

원인을 추적해 보니 AGY CLI의 중요한 동작 방식이 확인되었습니다. **`hooks.json`과 MCP 프록시 프로세스는 `agy` 시작 시점에 로드되므로, 이미 실행 중인 기존 세션에는 새 Hook이 핫 리로드되지 않습니다.**

검증 방법은 간단했습니다. 임시 `AGY_UI_STATE_DIR`를 지정해 완전히 새로운 `agy -p` 세션을 하나 띄우고 `list_pages`를 호출하자마자 다음 흐름이 그대로 관측되었습니다.
- `PreToolUse` → `conv-<hash>.json` 생성 (`active: true`)
- `PostToolUse` → `{"active": false, "ts": ..., "kind": "chrome"}`로 갱신
- `Stop` → 세션 종료 시 파일 자동 삭제, 잔여 파일 0개

마지막으로 이번 변경 사항 전체를 [4편](/ko/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)에서 구축해 둔 `sync.py push`로 프라이빗 환경 백업 저장소에 동기화했습니다. 덕분에 머신을 바꾸거나 OS를 재설치해도 `./init.sh` 한 줄이면 모든 구성이 그대로 복원됩니다.

---

## 요약

여기까지 마무리하면서 멀티 터미널에서 `agy` CLI를 병렬로 운용할 때 마지막으로 남아 있던 약점도 완전히 메웠습니다.

- **Chrome 멀티 세션의 진정한 병렬화**: 공용 로그인 상태를 유지하면서도 CDP `targetId` + 파일 락으로 탭 단위 소유권 격리와 하드 차단을 구현했고, `bringToFront` 포커스 탈취를 억제하는 동시에 사용자가 직접 연 주인 없는 탭은 자연스럽게 허용합니다.
- **물리 데스크톱 입력 충돌 방지**: 어휘 수준 판별로 `grep` 오탐을 원천 차단하고, 크로스 세션 임대 뮤텍스로 자동 대기, 타임아웃 거부, 데드락 방지 TTL을 갖췄습니다.
- **터미널 제목으로 한눈에 파악하는 상태**: 6번째 색상 **`🟠`**와 15초 깜빡임 방지 유지 창을 추가해, 여러 분할 창 가운데 누가 추론 중인지(`🟣`), 누가 결정을 기다리는지(`🔵`), 누가 브라우저나 데스크톱을 조작 중인지(`🟠`) 곁눈질만으로도 단번에 알 수 있습니다.

---

## 시리즈 탐색

- 이전 글: [로컬 AGY 환경 백업, 크로스 플랫폼 전환 및 새 머신 원클릭 초기화 실전](/ko/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
- 다음 글: [단일 머신 설정에서 멀티 머신 엔지니어링으로: 프로젝트 단위 초고속 품질 게이트, 3-플러그인 분리 및 온디맨드 제어 실전](/ko/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)
- 목차: [Google Antigravity (AGY) 엔지니어링 실전 · 목차](/ko/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 기초 시리즈: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
