---
title: "단일 머신 설정에서 멀티 머신 엔지니어링으로: 프로젝트 단위 초고속 품질 게이트, 3-플러그인 분리 및 온디맨드 제어 실전"
date: 2026-12-01 10:45:00
updated: 2026-12-01 11:22:00
tags:
  - Antigravity
  - Gemini
  - 엔지니어링 실전
categories:
  - Antigravity 실전
series: antigravity-advanced
series_index: 6
description: "Antigravity CLI를 로컬 개발 머신, 헤드리스 클라우드 호스트, 여러 비즈니스 저장소에서 동시에 운용할 때 <1s 증분 Stop 게이트와 transcriptPath 무한 루프 방지 로직으로 코드 품질을 지키고, 3개의 네이티브 플러그인으로 분리한 뒤 strip_keys 한 줄로 멀티 머신 온디맨드 제어를 구현한 과정과 할당량 모니터링 agy-usage 및 읽기 전용 Sidecar의 실측 평가와 절제된 선택을 정리합니다."
cover: /img/antigravity/adv-06-cover.webp
---

앞선 다섯 편에서 `agyr` 런처, MCP 지연 로딩, Chrome 멀티 세션 탭 가드레일, 그리고 프라이빗 환경 백업 저장소까지 모두 매끄럽게 구축했습니다. 하지만 이 체계를 실제로 "**일상 개발 머신 + 데스크톱 없는 Linux 클라우드 호스트 + 여러 병렬 비즈니스 저장소**" 환경으로 넓혀 적용하고 나니, 팀 및 멀티 머신 거버넌스에 가까운 네 가지 새로운 문제가 곧바로 드러났습니다.

1. **말로만 적어 둔 규칙에는 늘 허점이 생깁니다**: `AGENTS.md`에 "블로그에서 `git add .` 금지, 로컬 경로 및 사설 IP 유출 금지, Go 코드 커밋 전 아키텍처 검증과 `gofmt` 실행"이라고 분명히 적어 두었는데도, 여러 세션을 동시에 돌리며 서두르다 보면 Agent가 종종 턴을 그대로 종료해 버려 결함이 남은 변경 사항을 다음 턴에 사람이 직접 수습해야 했습니다.
2. **비대한 전역 설정이 멀티 머신 동기화에서 충돌하기 시작했습니다**: 개발 머신에는 Chrome DevTools MCP와 사내망 Jira MCP가 필요하지만, 헤드리스 클라우드 호스트에는 브라우저도 없고 사내 VPN도 없습니다. 기존에는 모든 Hook, Skill, MCP가 전역 `~/.gemini/config/hooks.json`과 `mcp_config.json`에 한꺼번에 몰려 있어, 동기화할 때마다 전체 덮어쓰기가 발생했고 클라우드 호스트에서 복원한 뒤 매번 수동으로 주석 처리해야 했습니다.
3. **무거운 작업을 돌릴 때 할당량 소모 체감이 어렵습니다**: `/usage`로 순간 잔여량만 확인해서는 현재 작업이 할당량을 얼마나 빠르게 소모하는지, 얼마나 지나면 바닥나는지 가늠하기 어렵습니다. 그렇다고 출처가 불분명한 클로즈드 소스 모니터링 도구를 설치하거나 토큰을 계속 소모하는 백그라운드 Agent를 띄우고 싶지는 않았습니다.
4. **공식 Sidecar 메커니즘을 검증하고 싶지만 불필요한 상주 프로세스는 피하고 싶습니다**: Sidecar는 백그라운드에서 세션을 감시할 수 있지만, 실제로 CLI 시나리오에 적합한지, 어떻게 토큰 소모 없이 동작시킬 수 있는지는 추측이 아니라 최소 샘플로 직접 검증해 봐야 했습니다.

이 글에서는 전체 AGY 환경을 "**프로젝트 단위 초고속 게이트 + 네이티브 3-플러그인 분리 + 멀티 머신 온디맨드 제어**" 구조로 업그레이드하고, **할당량 관측과 Sidecar 메커니즘을 실측 평가해 취사선택한** 전체 과정과 실제로 겪은 시행착오를 기록합니다.

<!-- more -->

![프로젝트 단위 품질 게이트, 3-플러그인 아키텍처 및 멀티 머신 온디맨드 제어 전체 구조](/img/antigravity/adv-06-plugin-gate-architecture.webp)

---

## 1. 프로젝트 단위 초고속 품질 게이트: 증분만 검사해 턴을 절대 지연시키지 않기

프로젝트에 `.agents/hooks.json`을 도입할 때 가장 먼저 지켜야 할 철칙은 **실행 시간 절제**입니다. `Stop` Hook은 Agent가 응답을 마치려 할 때마다 매번 트리거되므로, 여기에 전체 단위 테스트나 `hexo generate`를 넣어 버리면 매 대화 끝마다 십여 초씩 멈칫거리게 되고 사흘도 안 되어 스스로 지워 버리게 됩니다.

그래서 자주 작업하는 두 저장소에 명확한 기준선을 세웠습니다. **`git status`에 잡힌 증분 변경 파일만 검사하고, 전체 소요 시간은 1초 이내로 묶는다**는 원칙입니다.

### 1.1 블로그 저장소 이중 방어선 (실측 36ms)

블로그 저장소(Hexo + Butterfly)에는 `PreToolUse`와 `Stop` 두 단계의 경량 게이트를 구성했으며, 동일한 `.agents/hooks/blog-guard.py`가 이를 분기 처리합니다.

- **`PreToolUse`(`run_command`)**: Python `shlex`로 명령줄을 `;` / `&&` / `|` 기준의 개별 명령 세그먼트로 분리한 뒤, 실제 실행되는 명령 헤더와 인자만 검사합니다. 이를 통해 `git add .` / `-A` / `--all`(초안이나 무관한 추적되지 않은 파일이 한꺼번에 스테이징되는 사고 방지)과 `hexo server` / `npm run server`를 정확히 차단하면서도, `git commit -m "ban git add ."` 같은 문자열을 오탐하는 일을 피합니다.
- **`Stop`(증분 콘텐츠 품질 검사)**: 현재 수정되었거나 추적되지 않은 `source/_posts/**/*.md`만 스캔하며, 아래 4개 항목 전체 검사에 실측 **36ms**가 걸립니다.
  1. 필수 frontmatter(`title`, `date`, `categories`)가 모두 포함되어 있는지 여부
  2. 현재 테마와 호환되지 않는 쇼트코드 태그를 잘못 사용하지 않았는지 여부
  3. 민감 정보 유출 금지 스캔(로컬 실제 홈 디렉터리 경로, 사설 대역 IP, 평문 Token / 개인 키 블록)
  4. 본문과 `cover:`에서 참조하는 로컬 `/img/...` 파일이 실제로 `source/` 디렉터리에 존재하는지 여부

### 1.2 비즈니스 코드 저장소 증분 라우팅 (4개 항목 전체 실행 < 0.9s)

Go + TypeScript + Protobuf가 혼합된 저장소에서는 `.agents/hooks/opc-quality-gate.py`가 먼저 `git status --porcelain=v1 -uall`로 파일 유형별 분기를 수행해, **실제로 수정된 파일 유형에 해당하는 검사만 실행**합니다.

| 변경 파일 유형 | 트리거 검사 | 실측 소요 시간 |
| :--- | :--- | :---: |
| `*.go` (생성 파일 제외) | `scripts/check-architecture.py` + `gofmt -l` | ~30ms |
| `frontend/**/*.{ts,tsx}` (생성 파일 제외) | `pnpm --dir frontend typecheck` | ~390ms |
| `proto/**`, `buf*.yaml` | 프로토콜 생성물 일관성 검사 `check-generated` | ~430ms |

### 1.3 핵심 시행착오: `Stop` Hook이 왜 10번 연속 무한 루프에 빠졌을까?

게이트 스크립트를 작성하고 단위 테스트까지 통과한 뒤, 새 `agy -p` 세션을 띄워 일부러 규칙 위반 상황을 만들어 E2E 테스트를 진행했습니다. 그런데 곧바로 문제가 터졌습니다. **`Stop` Hook이 `{"decision": "continue", "reason": "..."}`를 반환한 뒤, 코드에서 `payload.get("continuationActive")`를 확인하고 있었음에도 현재 버전 CLI에서 Agent가 10번 연속 차단에 부딪히다 `MAX_FORCED_INVOCATIONS`에 도달해서야 강제 종료된 것입니다.**

동시에 두 번째 현실적인 문제도 드러났습니다. 멀티 터미널 병렬 개발 중에는 저장소에 옆 세션이 아직 커밋하지 않은 작업 파일(dirty files)이 남아 있는 경우가 흔합니다. 현재 세션이 파일을 전혀 건드리지 않은 순수 읽기 전용 질의응답인데도, `Stop` Hook이 `git status`에 걸린 다른 세션의 미완성 파일을 보고 현재 세션을 막아 버리면 사용 경험이 크게 나빠집니다.

**근본 해결책: `transcriptPath` 끝부분을 읽어 "무한 루프"와 "읽기 전용 오탐" 두 문제를 한 번에 해결합니다.**

`Stop` Hook으로 전달되는 stdin payload에는 현재 세션의 JSONL 대화 로그를 가리키는 `transcriptPath`가 들어 있습니다. 파일 끝부분 256 KB만 읽어 가장 최근 `USER_INPUT`(즉, 현재 턴의 시작점)까지 역순으로 스캔합니다.

1. 현재 턴에 `"Stop hook blocked termination:"`을 포함한 `SYSTEM_MESSAGE`가 이미 존재한다면, 이번 턴에서 이미 한 번 차단 알림을 보냈다는 뜻이므로 바로 통과시킵니다. **턴당 최대 1회 차단만 허용해 무한 루프를 원천 차단합니다.**
2. 현재 턴의 모든 `PLANNER_RESPONSE.tool_calls`에 쓰기 계열 도구(`write_file`, `edit_file`, `run_command` 등)가 하나도 없다면 순수 읽기 전용 질의응답이므로, 워크스페이스에 다른 세션이 남긴 변경 파일이 있더라도 오탐 없이 바로 통과시킵니다.

핵심 로직은 45줄 미만으로, 그대로 재사용할 수 있습니다.

```python
MUTATING_TOOLS = {
    "write_file", "edit_file", "run_command",
    "write_to_file", "replace_file_content",
    "multi_replace_file_content", "multi_edit",
}

def inspect_current_turn(payload: dict) -> tuple[bool, bool, bool]:
    """(has_transcript, already_blocked_this_turn, has_mutating_tool) 튜플을 반환합니다."""
    raw = str(payload.get("transcriptPath") or payload.get("transcript_path") or "").strip()
    tp = Path(raw) if raw else None
    if not tp or not tp.is_file():
        return False, False, True

    size = tp.stat().st_size
    with tp.open("rb") as f:
        if size > 262144:
            f.seek(size - 262144)
            f.readline()  # 다음 완전한 JSON 줄에 정렬
        chunk = f.read().decode("utf-8", errors="ignore")

    already_blocked = False
    has_mutating = False
    saw_user_input = False
    for line in reversed(chunk.splitlines()):
        try:
            rec = json.loads(line)
        except ValueError:
            continue
        rec_type = rec.get("type")
        if rec_type == "USER_INPUT":
            saw_user_input = True
            break
        if rec_type == "SYSTEM_MESSAGE":
            if "Stop hook blocked termination:" in str(rec.get("content") or ""):
                already_blocked = True
        elif rec_type == "PLANNER_RESPONSE":
            for tc in rec.get("tool_calls") or []:
                if isinstance(tc, dict) and tc.get("name") in MUTATING_TOOLS:
                    has_mutating = True

    return True, already_blocked, (has_mutating if saw_user_input else True)
```

수정 후 완전히 새로운 세션에서 E2E 재검증을 진행했습니다.
- 일부러 규칙을 위반한 글을 작성한 경우 → 정확히 **1회** 차단되며 루프에 빠지지 않습니다.
- 저장소에 병렬 작업의 미커밋 변경이 남아 있는 상태에서 읽기 전용 질문을 보낸 경우 → 5초 만에 바로 통과하며 오탐이 0건입니다.

---

## 2. 5초 프로브 실험으로 검증한 뒤 전역 설정을 3개의 네이티브 플러그인으로 분리하기

프로젝트 단위 게이트를 정리한 다음 마주한 과제는 전역 `~/.gemini/config/`의 "거대한 뒤섞임"이었습니다. Hook, Skill, MCP가 모두 최상위 설정 파일에 한데 섞여 있어서 헤드리스 클라우드 호스트에서 Chrome과 Jira만 끄려면 JSON을 수동으로 편집해야 했고, 다음 동기화 때 다시 덮어씌워졌습니다.

AGY는 디렉터리 기반 네이티브 플러그인(`~/.gemini/config/plugins/<plugin-name>/`)을 기본 지원합니다. 각 플러그인은 자체 `plugin.json`, `hooks.json`, `mcp_config.json`, `skills/`를 품을 수 있으며, `agy plugin enable/disable <name>`으로 간편하게 켜고 끌 수 있습니다.

### 2.1 분리하기 전에 임시 프로브로 두 가지 숨겨진 동작 먼저 확인하기

본격적인 리팩터링에 앞서 임시 최소 프로브 플러그인을 만들어 실제 `agy -p` 세션으로 두 가지를 검증했고(확인 직후 삭제), 이 덕분에 이후 최소 두 시간 이상의 디버깅을 아낄 수 있었습니다.

1. **플러그인 MCP가 실행될 때의 작업 디렉터리는 해당 플러그인 루트 디렉터리입니다**: `mcp_config.json`에 `"args": ["./bin/mcp-lazy-proxy.py", ...]`처럼 상대 경로만 적어도 그대로 동작하므로, 더 이상 `/home/<user>`를 하드코딩하거나 백업 스크립트의 플레이스홀더 치환에 의존할 필요가 없습니다. 여기에 `mcp-lazy-proxy.py`에도 `os.path.expanduser`(명령어, 인자, `MEMORY_FILE_PATH` 안의 `~` 확장)를 보강해 전체 플러그인 디렉터리에서 **하드코딩 경로 0개, 템플릿 치환 0개**를 달성했습니다.
2. **플러그인 MCP 서버 이름에는 `<plugin>_` 네임스페이스 접두사가 자동으로 붙지만, 도구 이름에는 접두사가 붙지 않습니다**: 예를 들어 `hippo-desktop-chrome` 플러그인에 선언한 `chrome-devtools`는 세션에 로드될 때 `hippo-desktop-chrome_chrome-devtools`가 되며, `click`, `new_page` 같은 도구 이름은 그대로 유지됩니다.

> 두 번째 발견 덕분에 반드시 밟았을 함정을 미리 잡아냈습니다. [5편](/ko/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)에서 `🟠` 상태등을 켜는 `ui-action-state.py`가 원래 정확 일치(`server == "chrome-devtools"`)를 사용하고 있었는데, 플러그인으로 옮길 때 부분 포함 일치(`"chrome-devtools" in server or "chrome_devtools" in server`)로 바꾸지 않았다면 주황색 상태등이 완전히 먹통이 되었을 것입니다.

### 2.2 "실행 환경 경계" 기준으로 셋으로 나누기

플러그인을 분리할 때 가장 피해야 할 방식은 "파일 유형별" 분리입니다(예: 모든 Hook을 한 패키지에, 모든 MCP를 다른 패키지에 몰아넣는 구조). 그렇게 나누면 멀티 머신 환경에서 여전히 시나리오별로 켜고 끌 수 없습니다. 올바른 접근은 **실행 환경 경계에 따라 분리하고, 각 플러그인이 자신의 Hook + MCP + Skill을 하나의 응집된 단위로 묶는 것**입니다.

| 플러그인 이름 | 적용 환경 | 내재화 기능 | 클라우드 호스트 상태 |
| :--- | :--- | :--- | :---: |
| **`hippo-core`** | 전 플랫폼 공용 | `deny-docker`, `title-waiting-choice`, `session-context-snapshot`, `context7` & `memory` 지연 로딩 MCP, `sub` Skill | ✅ 활성화 |
| **`hippo-desktop-chrome`** | 데스크톱 개발 머신 전용 | `chrome-devtools` 양방향 권한 침범 방지 지연 로딩 프록시, `browser-tab-group` Skill + 보조 스크립트, `title-ui-action`(`🟠` 상태등 Hook) | ⛔ `disable` |
| **`hippo-work-jira`** | 사내망 업무용 머신 전용 | `jira-internal` 지연 로딩 MCP 프록시 | ⛔ `disable` |

마이그레이션을 마친 뒤 기존 전역 `~/.gemini/config/hooks.json`은 `{}`로, `~/.gemini/config/mcp_config.json`은 `{"mcpServers": {}}`로 비우고 공식 엄격 검증으로 하나씩 통과 여부를 확인했습니다.

```bash
agy plugin validate --strict ~/.gemini/config/plugins/hippo-core
agy plugin validate --strict ~/.gemini/config/plugins/hippo-desktop-chrome
agy plugin validate --strict ~/.gemini/config/plugins/hippo-work-jira
```

(참고: `--strict` 모드는 `plugin.json`의 `name`이 kebab-case일 것과 `version` 필드가 명시적으로 선언되어 있을 것을 요구합니다. 세 플러그인 모두 0 error / 0 warning을 달성했습니다.)

### 2.3 매끄러운 마이그레이션 팁: 기존 터미널을 위해 전환용 shim 한 겹 남겨두기

실제로 마이그레이션하면서 매우 현실적인 함정도 하나 겪었습니다. **이미 열려 있던 기존 `agy` 터미널은 시작 시점에 구버전 `hooks.json`의 절대 경로를 캐시해 둡니다.** 마이그레이션을 끝내자마자 습관처럼 기존 `~/.gemini/config/hooks/deny-docker-agy.py`를 지워 버리면, 재시작하지 않고 켜 둔 기존 터미널이 다음 순간 `run_command`를 실행할 때 Hook 스크립트를 찾지 못해 에러를 냅니다.

해결책은 아주 가볍습니다. 로컬 `~/.gemini/config/hooks/`에 10줄도 안 되는 `os.execv` 포워딩 스크립트 3개를 잠시 남겨 두고(**백업 `manifest.json`에는 포함하지 않음**), 기존 세션의 호출을 새 플러그인 디렉터리로 조용히 넘겨줍니다. 열려 있던 기존 터미널이 모두 자연스럽게 종료·재시작된 뒤 이 로컬 shim 3개를 삭제하면 깔끔하게 끝납니다.

---

## 3. 멀티 머신 온디맨드 제어: `strip_keys` 한 줄로 클라우드 호스트에 `disable` 영구 유지하기

세 플러그인으로 분리하고 나면 프라이빗 환경 백업 저장소([4편](/ko/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/) 참고)에서 **설정 단 한 줄**만 추가해 멀티 머신별 온디맨드 제어를 완성할 수 있습니다.

AGY에서 `agy plugin disable <name>`을 실행하면 각 플러그인의 활성·비활성 상태가 `~/.gemini/config/config.json`의 최상위 `plugins` 필드에 기록됩니다. 백업 도구의 `manifest.json`에서 `config.json` 항목의 `strip_keys`에 `"plugins"`를 추가합니다(머신 고유값인 `cliRemoteControlHostname`과 나란히 배치).

```json
{
  "id": "gemini-config-json",
  "type": "file",
  "source": ".gemini/config/config.json",
  "repo": "files/agy/gemini/config/config.json",
  "templated": true,
  "mode": "0600",
  "strip_keys": [
    "plugins",
    "userSettings.cliRemoteControlHostname",
    "userSettings.remoteControlHostname"
  ]
}
```

이렇게 하면 백업 및 복원 파이프라인이 자연스럽게 분기됩니다.

{% mermaid %}
flowchart LR
    REPO["프라이빗 백업 저장소 (3개 플러그인 동일 소스 전체 동기화)<br/>manifest.json: strip_keys += plugins"] --> DEV["개발 머신 (Desktop)<br/>plugins 전체 활성화 유지"]
    REPO --> CLOUD["헤드리스 클라우드 호스트 (Linux)<br/>agy plugin disable chrome & jira"]
    CLOUD --> PULL["매일 밤 sync.py pull 자동 복원<br/>로컬 plugins 및 hostname 보존"]
    PULL --> VERIFY["새 세션에서 hippo-core만 로드<br/>불필요한 MCP / 데스크톱 Hook 오류 없음"]
{% endmermaid %}

헤드리스 클라우드 호스트에서 전체 사이클을 직접 검증했습니다.
1. 세 플러그인을 내려받고 `agy plugin validate --strict` 통과를 확인합니다.
2. `agy plugin disable hippo-desktop-chrome`과 `agy plugin disable hippo-work-jira`를 실행합니다.
3. 야간 정기 풀(pull)을 모사해 `sync.py restore`를 다시 실행한 뒤, `config.json` 안의 `plugins` 비활성화 기록과 클라우드 호스트의 `cliRemoteControlHostname`이 그대로 보존되는지 확인합니다.
4. 새 `agy` 세션을 띄워 실측 검증합니다. `hippo-core_context7`, `hippo-core_memory`와 `sub` Skill만 로드되며 `docker ps`가 `deny-docker`에 정상 차단되고 `memory` MCP 조회도 정상 동작하는 한편, Chrome과 Jira는 전혀 로드되지 않습니다.

---

## 4. 할당량 관측과 Sidecar 실측 평가: 언제 절제해야 하는지 알기

게이트와 플러그인을 정리한 김에 커뮤니티와 공식 진영에서 주목받는 두 가지 영역도 직접 실측해 보았습니다. 바로 **할당량 소모 모니터링(`agy-usage`)**과 **Sidecar 백그라운드 상주 프로세스**입니다. 이 두 영역은 의외로 시행착오에 빠지기 쉬운데, 실제로 끝까지 돌려 본 뒤 내린 최종 결론은 오히려 매우 절제된 선택이었습니다. **둘 다 백그라운드 상주로 남겨 두지 않는다**는 것입니다.

### 4.1 `agy-usage`: 소스 코드를 검토하고 주기적 샘플링까지 돌려 본 뒤 결국 삭제한 이유

커뮤니티의 오픈소스 Rust 도구 `agy-usage`는 모델 버킷별 할당량 잔여량을 추적하고 소모 속도(`Rate/h`)를 계산해 순수 로컬 HTML 대시보드를 생성해 줍니다. 사용하기 전에 먼저 소스 코드와 `Cargo.toml`을 한 줄씩 검토했습니다.
- **추가 네트워크 라이브러리 제로**: 외부 HTTP 요청을 보내지 않고 로컬의 `agy -p /usage --output-format json`만 호출합니다.
- **순수 로컬 저장**: 샘플링 데이터는 JSONL 형식으로 `~/.local/share/agy-usage/samples.jsonl`에 저장되며, 생성되는 HTML 대시보드에도 오프라인 차트 스크립트가 내장되어 있습니다.

릴리스 패키지의 SHA-256을 검증하고 설치한 뒤 `agy-usage install-timer`(5분마다 실행되는 사용자 단위 `systemd` 타이머), TUI 패널(`agy-usage show --once`), 오프라인 리포트(`agy-usage html`)까지 전 구간을 직접 구동해 보았습니다.

> **Ubuntu 22.04 소소한 시행착오 기록**: 공식 프리빌드 바이너리를 GLIBC 2.35 환경에서 실행하면 stderr에 `weak version 'GLIBC_2.39' not found` 한 줄이 출력됩니다. 이는 무해한 약한 심볼(weak symbol) 안내 메시지이며, 모든 하위 명령어와 `agy-usage.service`는 exit 0을 반환하고 정상적으로 기록을 저장합니다(실측 `collected 4 buckets`).

하지만 실제로 돌려 본 뒤 차분히 스스로에게 질문해 보았습니다.
- `agy-usage`는 현재 터미널 화면에 상주하는 도구가 아니며, 백그라운드에서 5분마다 `agy -p /usage`(1회 약 1.9s CPU)를 띄우는 유일한 가치는 연속 추세 그래프와 `Rate/h` 소진 예측을 쌓는 데 있습니다.
- 반면 평소 제가 신경 쓰는 것은 "지금 얼마나 남았는가"뿐이므로, 세션 안에서 네이티브 `/usage`를 바로 입력하는 편이 훨씬 빠르며 굳이 백그라운드 폴링 작업으로 이력 리포트를 쌓아 둘 필요가 없었습니다.

이 점을 정리하고 나서는 미련 없이 `agy-usage uninstall-timer`를 실행해 바이너리와 데이터 디렉터리까지 말끔히 삭제하고 네이티브 `/usage`로 돌아왔습니다. **주간/월간 할당량 추세 그래프를 그리거나 Waybar/tmux 상태 표시줄에 연동해야 한다면 깔끔하고 안전한 좋은 도구이지만, 가끔 잔여량만 확인하는 용도라면 백그라운드 폴링을 남겨 둘 이유는 없습니다.**

### 4.2 읽기 전용 Sidecar 샘플: 전체 경로 검증 후 기본 비활성화 유지

AGY 공식 Sidecar 명세를 정확히 파악하기 위해 로컬에 최소 읽기 전용 샘플 `~/.gemini/config/sidecars/<demo>/sidecar.json`을 구성하고, `ANTIGRAVITY_AGENTAPI_EXE` 환경 변수를 통해 `agy agentapi get-conversation-metadata`를 호출해 로컬 Language Server의 세션 메타데이터를 읽어 보았습니다. 전 과정에서 **LLM 토큰 소모 0**, 단일 실측 결과 `agentapi_ok: true`를 확인했습니다.

동시에 명확한 적용 경계도 확인했습니다. **`agy -p` 커맨드라인 비대화형 모드에서는 백그라운드 Sidecar가 자동으로 기동되지 않으며, 상주 Sidecar의 주 무대는 Antigravity 2.0 데스크톱 앱입니다.** 따라서 동작 검증을 마친 뒤 마찬가지로 `config.json`에서 비활성화하고 프라이빗 백업 저장소에도 포함하지 않으며 클라우드 호스트로도 배포하지 않았습니다. 실제 상주 요구가 생기기 전까지는 백그라운드에 공회전하는 프로세스를 단 하나도 늘리지 않는다는 원칙입니다.

---

## 5. 배포 전 최종 점검 체크리스트

전체 업그레이드를 마친 뒤, 명령 실행 근거를 기준으로 항목마다 하나씩 검증했습니다.

- [x] **프로젝트 단위 게이트**: 블로그 저장소 `PreToolUse`가 `git add .`를 정확히 차단하고 `Stop` 증분 품질 검사가 36ms에 완료됨; 코드 저장소 4개 증분 검사가 `< 0.9s`에 완료됨; `transcriptPath` 스캔으로 차단 상한을 턴당 1회로 고정하고 순수 읽기 전용 질의응답 오탐 0건 달성;
- [x] **3-플러그인 리팩터링**: `hippo-core`, `hippo-desktop-chrome`, `hippo-work-jira` 모두 `agy plugin validate --strict` 통과(경고 0건), 기존 전역 `hooks.json`과 `mcp_config.json` 비우기 완료, 새 세션 중복 로드 0건;
- [x] **멀티 머신 온디맨드 제어**: `manifest.json`의 `strip_keys`에 `"plugins"`를 추가한 뒤 클라우드 호스트에서 데스크톱·사내망 두 플러그인을 `disable` 처리하고 `sync.py pull/restore`를 재실행해도 비활성화 상태가 되돌아가지 않고 영구 유지됨;
- [x] **절제된 평가와 공회전 제로**: `agy-usage`는 소스 코드 검토 및 전 구간 구동 확인 후 필수 수요가 아니므로 완전 삭제·정리, 읽기 전용 Sidecar 샘플은 검증 후 기본 비활성화 유지 및 클라우드 미배포로 불필요한 백그라운드 폴링 프로세스 0개.

---

## 마무리

1편의 단일 런처 스크립트에서 시작해 6편까지 오면서, 이 Antigravity 엔지니어링 체계는 비로소 "단일 머신에서 편하게 쓰는 수준"을 넘어 "멀티 저장소·멀티 머신에서 거버넌스 가능한 체계"로 진화했습니다.

- **저장소 단위 규칙은 `<1s`의 `.agents/hooks.json`에 맡기고**, `transcriptPath` 안전장치로 무한 루프와 읽기 전용 오탐을 차단했습니다.
- **개인 공용 기능은 실행 환경 경계에 따라 독립 네이티브 플러그인으로 분리해**, 비대한 전역 설정과 홈 디렉터리 하드코딩에서 벗어났습니다.
- **멀티 머신 차이는 `strip_keys`와 `agy plugin disable`로 일원화해**, 백업 저장소 하나로 데스크톱 개발 머신과 헤드리스 클라우드 호스트를 동시에 운영할 수 있게 했습니다.
- **모든 백그라운드 상주 컴포넌트에는 절제를 유지했습니다**: 소스 코드를 먼저 검토하고 경계를 실측한 뒤, 실제로 자주 쓰는 필수 요구가 아니라면 과감히 비활성화하거나 삭제해 "구색 맞추기"로 머신에 무의미한 백그라운드 작업을 쌓아 두지 않았습니다.

---

## 시리즈 탐색

- 이전 글: [멀티 세션 Chrome 병렬 제어 충돌 방지: 탭 소유권 격리, 데스크톱 입력 뮤텍스 및 6번째 상태등 실전](/ko/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)
- 목차: [Google Antigravity (AGY) 엔지니어링 실전 · 목차](/ko/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 기초 시리즈: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
