---
title: "로컬 AGY 환경 백업, 크로스 플랫폼 전환 및 새 머신 원클릭 초기화 실전"
date: 2026-11-28 19:25:00
updated: 2026-11-28 19:20:00
tags:
  - Antigravity
  - Gemini
  - 엔지니어링 실전
categories:
  - Antigravity 실전
series: antigravity-advanced
series_index: 4
description: "앞선 세 편을 거치며 쌓인 스크립트, Hooks, Skills, 확장 프로그램들을 어떻게 1.4 GB의 ~/.gemini에서 1.1 MB 비공개 백업 저장소로 압축할 수 있을까요? 화이트리스트 sync.py, 멀티 머신 JSON 필드 병합, 기밀 유출 방지 게이트, macOS/Windows 크로스 플랫폼 스크립트 전환, Chrome 확장 고정 ID와 새 머신 원클릭 init.sh까지 하나씩 해부합니다."
cover: /img/antigravity/adv-04-cover.webp
---

앞선 세 편을 거치며 로컬 머신에 손에 딱 맞는 엔지니어링 설정이 한 세트 갖춰졌습니다. `agyr` 런처, 디렉터리별 세션 선택기, 5색 상태 제목, MCP 지연 로딩 프록시, 우회 방지 Hooks, 전역 Skills, 그리고 Chrome 탭 그룹 확장까지 모두 자리 잡았습니다.

환경이 손에 익을수록 불안감도 함께 커졌습니다. **만약 디스크가 갑자기 고장 나거나 내일 당장 macOS나 새 개발 머신으로 옮겨야 한다면, 노트를 들여다보며 이 모든 것을 처음부터 다시 조립해야 할까요?**

GitHub에서 기존 Antigravity 백업 도구(`antigravity-storage-manager`, `antigravity-sync` 등)를 두루 살펴보았지만, 대부분 IDE와 채팅 기록에만 초점이 맞춰져 있어 CLI 측의 `~/.gemini/bin`, `~/.agents/skills`, `~/.agy-powerline`, `systemd`, `~/.zshrc` 곳곳에 흩어진 직접 작성한 스크립트까지는 다루지 못했습니다. 그렇다고 디렉터리 전체를 그대로 Git에 올리거나 GNU Stow 심볼릭 링크로 묶어 버리면, 1.1 GB에 달하는 세션 DB와 244 MB의 `node_modules`, 그리고 프로그램이 수시로 기록하는 캐시 파일로 순식간에 오염됩니다.

이 글에서는 최종적으로 구축한 **서드파티 의존성 제로 백업 및 새 머신 초기화 방안**을 정리합니다. `manifest.json` + `sync.py` + `init.sh` 조합에 크로스 플랫폼 전환과 `systemd --user` 일일 자동 푸시를 결합해, "평소에는 신경 쓰지 않아도 자동 백업되고, 머신을 바꿀 때는 `./init.sh` 한 줄로 복원"되는 구조를 완성했습니다.

<!-- more -->

![AGY 환경 화이트리스트 백업, 크로스 플랫폼 대응 및 새 머신 원클릭 초기화](/img/antigravity/adv-04-backup-bootstrap-architecture.webp)

---

## 1. 먼저 1.4 GB 디렉터리에서 정말 Git에 넣어야 할 파일 선별하기

스크립트를 작성하기 전에 `du -sh ~/.gemini/*`로 로컬 환경의 실제 용량을 측정해 보니 직관과는 전혀 다른 결과가 나왔습니다. **1.4 GB 가운데 진짜 대체 불가능하고 잃어버리면 가장 뼈아픈 자체 스크립트와 설정을 모두 합쳐도 고작 1.1 MB에 불과했습니다.**

| 계층 | 경로 및 실측 용량 | 백업 전략 |
| :--- | :--- | :--- |
| **핵심 설정 및 스크립트(약 1.1 MB)** | `~/.gemini/bin/` (92K)<br/>`~/.gemini/config/` (544K, `node_modules` 제외)<br/>`~/.gemini/antigravity-cli/{settings.json,title.py}`<br/>`~/.gemini/chrome-tab-group-ext/` (20K)<br/>`~/.gemini/memory/knowledge-graph.jsonl` (108K)<br/>`~/.agents/skills/`(클라우드 `synced/` 제외)<br/>`~/.agy-powerline/{statusline.config.json,install.json,statusline.js}`<br/>`~/.config/systemd/user/antigravity-cli-daemon.service` | **엄격한 화이트리스트로 비공개 Git 저장소에 보관** |
| **재구축 가능한 의존성(244 MB)** | `~/.gemini/mcp-servers/*` | **`node_modules`는 백업하지 않고** 4세트의 `package.json` + `package-lock.json`만 보관해 새 머신에서 `npm ci`로 10초 만에 버전 고정 복원 |
| **민감 자격 증명(8 KB)** | `~/.gemini/secrets/jira.env` | **절대 저장소에 커밋하지 않고** `templates/jira.env.example` 템플릿만 보관 |
| **런타임 대용량 데이터(1.1 GB)** | `~/.gemini/antigravity-cli/{conversations,brain,log,cache}` | **Git 제외**; 아카이브가 필요하면 별도의 `sqlite3.backup()` 콜드 백업 사용 |

직접 정리하면서 발견한 "가장 빠뜨리기 쉬운 사각지대" 두 곳은 다음과 같습니다.
- `~/.agents/skills/`: 전역 커스텀 스킬(`code-review`, `debug-root-cause`, `git-commit` 등)은 `~/.gemini/`가 아니라 이 디렉터리에 위치합니다. 같은 디렉터리 안의 `synced/`는 클라우드 자동 동기화 영역이므로 반드시 제외해야 합니다.
- `~/.gemini/memory/knowledge-graph.jsonl`: 크로스 세션 지식 그래프 메모리는 순수 텍스트 JSONL 파일이므로 비공개 Git에 넣어 두면 메모리 변경 이력까지 자연스럽게 함께 관리할 수 있습니다.

---

## 2. 먼저 `~/.zshrc` 안의 `agyr` 깔끔하게 분리하기

`~/.zshrc` 전체를 통째로 백업해서는 안 됩니다. CUDA 경로, 프록시 설정, 사내 경로 등 해당 머신에만 종속된 설정이 뒤섞여 있기 때문입니다.

1편에서 `~/.zshrc`에 추가했던 80줄 분량의 D-Bus/Keyring 자동 보완 로직과 `agyr()` 함수를 독립 파일인 `~/.gemini/bin/agyr.zsh`로 분리하고(이 기회에 `/home/user/.local/bin`도 `$HOME/.local/bin`으로 정리했습니다), `~/.zshrc` 끝부분에는 시작·종료 마커가 붙은 세 줄짜리 블록만 남겼습니다.

```zsh
# >>> ai-env agyr >>>
[[ -r "$HOME/.gemini/bin/agyr.zsh" ]] && source "$HOME/.gemini/bin/agyr.zsh"
# <<< ai-env agyr <<<
```

이렇게 분리해 두면 복원 스크립트가 어떤 새 머신에서든 마커 블록만 멱등적으로 추가하거나 갱신할 수 있어, **새 머신에 원래 있던 `.zshrc`를 덮어써 망가뜨릴 일이 전혀 없습니다.**

---

## 3. 화이트리스트 동기화기: 경로 정규화, 멀티 머신 필드 병합 및 기밀 유출 방지 게이트

`chezmoi`는 도입하지 않았습니다(AGY 백업 하나 때문에 별도 도구를 설치하고 `.tmpl` 문법까지 새로 외우고 싶지 않았습니다). 대신 Python 표준 라이브러리만으로 `manifest.json` + `sync.py`를 작성하고, 추후 다른 AI 도구까지 함께 편입할 수 있도록 `files/agy/`, `files/claude/`, `files/codex/` 최상위 디렉터리를 미리 마련해 두었습니다.

전체 데이터 흐름은 다음과 같습니다.

{% mermaid %}
flowchart LR
    LOC["로컬 파일<br/>~/.gemini · ~/.agents · ~/.agy-powerline"] --> EXP["sync.py export"]
    EXP --> NORM["경로 정규화<br/>$HOME → __HOME__<br/>node → __NODE__"]
    NORM --> STRIP["strip_keys로 머신 전용 필드 제거<br/>trustedWorkspaces / remoteControlHostname"]
    STRIP --> CHK{"sync.py check<br/>기밀 유출 / 2MB 상한 / 금지 파일명"}
    CHK -- "이상 탐지" --> BLOCK["커밋 차단 + 데스크톱 알림"]
    CHK -- "통과" --> GIT["비공개 Git 저장소<br/>(ai-env-backup)"]
    GIT --> RES["sync.py restore"]
    RES --> MERGE["__HOME__/__NODE__ 치환<br/>대상 머신의 기존 전용 필드 유지"]
    MERGE --> NEW["새 머신 / 다른 장비"]
{% endmermaid %}

### 1. JSON 필드 단위 병합(`strip_keys`)이 필수인 이유

개발 머신이 한 대뿐이라면 파일 통복사로도 문제가 드러나지 않습니다. 하지만 회사 Linux와 집 macOS 양쪽에서 동시에 동기화를 돌리는 순간, 다음 두 파일이 끊임없이 충돌을 일으킵니다.
- `settings.json`의 `trustedWorkspaces`(두 머신의 저장소 경로가 완전히 다릅니다)
- `config.json`의 `userSettings.cliRemoteControlHostname`과 `remoteControlHostname`(머신마다 원격 제어 인스턴스 이름이 다릅니다)

`manifest.json`에 `strip_keys`를 선언해 두면 이 필드를 깔끔하게 분리할 수 있습니다.

```json
{
  "version": 2,
  "placeholder": "__HOME__",
  "node_placeholder": "__NODE__",
  "max_file_bytes": 2097152,
  "items": [
    {
      "id": "gemini-config-json",
      "type": "file",
      "source": ".gemini/config/config.json",
      "repo": "files/agy/gemini/config/config.json",
      "templated": true,
      "mode": "0600",
      "strip_keys": [
        "userSettings.cliRemoteControlHostname",
        "userSettings.remoteControlHostname"
      ]
    },
    {
      "id": "gemini-cli-settings",
      "type": "file",
      "source": ".gemini/antigravity-cli/settings.json",
      "repo": "files/agy/gemini/antigravity-cli/settings.json",
      "templated": true,
      "mode": "0600",
      "strip_keys": ["trustedWorkspaces"]
    }
  ]
}
```

`sync.py`는 내보내기(export) 시 해당 키들을 자동으로 제거하고 로컬의 `shutil.which("node")`(예: `/usr/bin/node`)를 `__NODE__`로 치환합니다. 복원(restore) 시에는 대상 머신에 이미 같은 JSON 파일이 있으면 기존 머신 전용 필드를 다시 병합해 보존하면서, `__NODE__`를 대상 머신의 실제 Node 경로(예: Apple Silicon macOS의 `/opt/homebrew/bin/node`)로 펼쳐 넣습니다.

```python
def restore_file(src: Path, dest: Path, *, templated: bool, replacements: list[tuple[str, str]],
                 strip_keys: list[str] | None = None, mode: int | None = None) -> None:
    raw = src.read_bytes()
    if templated and is_text_bytes(raw):
        text = apply_replacements(raw.decode("utf-8"), replacements)
        raw = text.encode("utf-8")

    if strip_keys and dest.is_file() and is_text_bytes(raw):
        incoming = json.loads(raw.decode("utf-8"))
        existing = json.loads(dest.read_text(encoding="utf-8"))
        if isinstance(incoming, dict) and isinstance(existing, dict):
            for key_path in strip_keys:
                found, val = get_nested(existing, key_path)
                if found:
                    set_nested(incoming, key_path, val)
            raw = (json.dumps(incoming, ensure_ascii=False, indent=2) + "\n").encode("utf-8")

    write_file_atomic(dest, raw, mode=mode)
```

### 2. 커밋 전 4중 기밀 유출 방지 게이트(`sync.py check`)

비공개 저장소라도 무방비 상태로 두어서는 안 됩니다. `sync.py push`는 `git commit` 직전에 네 가지 검사를 강제 실행하며, 하나라도 걸리면 즉시 종료하고 데스크톱 알림을 띄웁니다.

- **금지 디렉터리 및 파일명**: `secrets/`, `node_modules/`, `.git/`, `*.env`(`*.env.example`만 예외 허용), `*.key`, `*.pem`, `*.db` 일체 거부
- **단일 파일 상한 2 MB**: 실수로 SQLite 데이터베이스나 대용량 바이너리를 화이트리스트 디렉터리에 넣는 사고 방지
- **민감 패턴 정규식 스캔**: `ghp_`/`gho_`, `sk-`, `AKIA...`, `PRIVATE KEY`, `JIRA_PERSONAL_TOKEN=<비어 있지 않은 값>` 검출
- **미정규화 경로 검사**: `templated` 항목 안에 로컬 머신의 원본 `$HOME` 경로가 남아 있지 않은지 검증

---

## 4. macOS / Windows 전환 성공을 가르는 4가지 크로스 플랫폼 개조

백업 저장소를 구축한 뒤 1편과 2편에서 작성한 스크립트를 macOS와 Windows 기준으로 한 줄씩 점검해 보니, 비-Linux 환경에서 **무조건 실패하는 치명적인 지점 4곳**이 드러났습니다. 이를 모두 크로스 플랫폼 대응으로 고쳤습니다.

| 기존 구현 | OS를 바꾸면 발생하는 문제 | 크로스 플랫폼 개조 |
| :--- | :--- | :--- |
| `title.sh`(bash 4 `mapfile` + `jq` + `sha256sum`) | macOS 기본 bash 3.2에는 **`mapfile`이 없고** `sha256sum`도 없음(`shasum -a 256` 사용) | 의존성 없는 80줄 `title.py`로 재작성하고 `settings.json`을 `python3 ~/.gemini/antigravity-cli/title.py`로 전환 |
| `ask-question-state.py`에서 `xdotool` / `notify-send`만 호출 | macOS에서는 아무 알림도 뜨지 않으며 `/tmp` 경로가 하드코딩됨 | `tempfile.gettempdir()` 적용, `sys.platform == "darwin"` 분기 추가 후 `osascript`로 활성 터미널 확인 및 시스템 알림 발송 |
| `chrome-devtools-mcp-lazy.py`에 `/usr/bin/google-chrome`과 `import fcntl` 하드코딩 | macOS 경로는 `/Applications/Google Chrome.app/...`이며 네이티브 Windows Python에서는 곧바로 `ImportError: fcntl` 발생 | `sys.platform` 기준으로 Chrome / Docker 경로 자동 탐색; POSIX는 `fcntl`, Windows는 `msvcrt` 사용; `mcp_config.json`에서 `.sh` 래퍼를 제거하고 `python3` 직접 실행 |
| `chrome-tab-group-ext`에 `"key"` 미지정 | Chrome이 로컬 절대 경로 해시로 확장 ID를 산출하므로 사용자명이나 OS가 바뀌면 ID가 변경되어 매번 수동 복사 필요 | `manifest.json`에 고정 RSA 공개키 `"key"`를 기입해 모든 머신에서 동일한 Extension ID를 영구 고정 |

### 1. Chrome 압축 해제 확장 프로그램의 영구 ID 고정하기

Chrome의 압축 해제(unpacked) 확장 프로그램 ID가 어떻게 계산되는지 잘 모르는 경우가 많습니다. `manifest.json`에 `"key"`가 없으면 Chrome은 폴더의 절대 경로 해시로 ID를 생성합니다. 하지만 **Base64로 인코딩된 DER 형식의 RSA 공개키 `"key"`를 넣어 두면, Chrome은 오직 해당 공개키의 SHA-256 앞 16바이트(`a-p` 매핑)만 기준으로 삼기 때문에** 어떤 OS, 어떤 디렉터리에서 로드해도 항상 똑같은 32자리 ID가 나옵니다.

```python
import base64, hashlib, subprocess

# 공개키만 추출해 manifest.json에 기록하고 개인키는 디스크에 저장하지 않고 즉시 폐기
priv = subprocess.check_output(["openssl", "genrsa", "2048"], stderr=subprocess.DEVNULL)
pub_der = subprocess.check_output(["openssl", "rsa", "-pubout", "-outform", "DER"], input=priv, stderr=subprocess.DEVNULL)
b64_key = base64.b64encode(pub_der).decode("ascii")
digest = hashlib.sha256(pub_der).hexdigest()[:32]
ext_id = "".join(chr(ord("a") + int(c, 16)) for c in digest)
print("EXT_ID =", ext_id)
print("PUB_KEY =", b64_key)
```

생성된 `PUB_KEY`를 `~/.gemini/chrome-tab-group-ext/manifest.json`의 `"key"` 필드에 붙여 넣고, `EXT_ID`는 같은 디렉터리의 `extension_id` 파일에 기록해 백업 저장소에 포함했습니다. 이제 새 머신으로 옮겨도 디렉터리만 한 번 로드하면 끝이며, 확장 ID를 다시 복사해 붙여 넣을 필요가 없습니다.

### 2. macOS 네이티브 알림 인젝션 방지 패턴(`ask-question-state.py`)

한 가지 작은 팁을 덧붙이자면, Python에서 `osascript`를 호출해 macOS 알림을 띄울 때 **제목이나 본문을 f-string으로 AppleScript 문자열 안에 직접 끼워 넣어서는 안 됩니다.** 프로젝트 이름에 따옴표가 들어가면 곧바로 구문 오류가 나거나 명령 인젝션으로 이어질 수 있기 때문입니다. 아래와 같이 `on run argv`로 커맨드라인 인자를 넘기는 방식이 가장 안전하고 깔끔합니다.

```python
if sys.platform == "darwin":
    osascript = shutil.which("osascript")
    if osascript:
        script = "on run argv\ndisplay notification (item 2 of argv) with title (item 1 of argv)\nend run"
        subprocess.Popen(
            [osascript, "-e", script, title, body],
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            start_new_session=True, close_fds=True,
        )
```

---

## 5. 새 머신 원클릭 초기화(`init.sh`)와 매일 자동 푸시

`sync.py restore`만으로는 부족합니다. 새 머신에 세팅할 때는 `git clone` 직후 `./init.sh` 한 줄만 실행하면 자동화할 수 있는 모든 작업이 한 번에 끝나야 합니다.

{% mermaid %}
sequenceDiagram
    participant U as 개발자(새 머신)
    participant I as ./init.sh
    participant S as sync.py restore
    participant N as npm ci (mcp-servers)
    participant D as systemd --user

    U->>I: ./init.sh
    I->>I: [1/5] python3/git/node/npm/jq/xdotool 환경 점검
    I->>S: [2/5] 설정 복원, __HOME__/__NODE__ 치환, .zshrc 주입
    I->>I: [3/5] 0700 권한 secrets/ 생성 및 jira.env.example 배치
    I->>N: [4/5] 4개 MCP 디렉터리 순회하며 npm ci 버전 고정 복원
    I->>D: [5/5] remote-control 데몬 및 일일 백업 timer 활성화
    I-->>U: 수동 마무리 체크리스트 출력(agy 로그인 / jira.env 작성 / 확장 로드)
{% endmermaid %}

`init.sh`는 `--target DIR`과 `--skip-npm` 옵션을 지원하므로 `/tmp` 빈 디렉터리에서 얼마든지 반복 리허설을 돌릴 수 있습니다(**복원 훈련을 거치지 않은 백업은 백업이 아닙니다**).

```bash
# 기존 로컬 워크스페이스와 호스트명이 있는 macOS 머신 복원 시뮬레이션
python3 sync.py restore --target /tmp/test-cross-machine --node-bin /opt/homebrew/bin/node

# init.sh를 두 번 실행해 멱등성 확인 (.zshrc 중복 추가 없음, 권한 700/600/755 정확)
./init.sh --target /tmp/test-restore --skip-npm
./init.sh --target /tmp/test-restore --skip-npm
```

마지막으로 "2주만 지나면 수동 푸시를 잊어버리는" 인간의 한계를 `systemd --user` 타이머로 해결했습니다.

```ini
# ~/.config/systemd/user/ai-env-backup.timer
[Unit]
Description=Daily backup of local AI/AGY environment

[Timer]
OnCalendar=*-*-* 20:30:00
RandomizedDelaySec=10m
Persistent=true

[Install]
WantedBy=timers.target
```

`Persistent=true`를 설정해 두면 20:30에 PC가 꺼져 있더라도 다음 부팅 시 누락된 백업을 자동으로 보완 실행합니다. 짝을 이루는 `service` 유닛에서는 `python3 .../sync.py push --quiet`를 호출하도록 구성해, 변경 사항이 없으면 조용히 종료 코드 `0`을 반환하고 지식 그래프나 스크립트에 변경이 생겨 보안 검사까지 통과했을 때만 자동 커밋 및 SSH 푸시를 수행합니다.

{% note info %}
`systemd --user` 타이머 설정을 마쳤다면 `timer` 목록만 보고 안심하지 말고 **반드시 `systemctl --user start <service>`를 수동으로 한 번 실행해 실측 검증**해야 합니다. `systemd` 백그라운드 환경 변수는 매우 제한적이므로, 직접 한 번 돌려 봐야 SSH 키, Git 작성자 정보, 푸시 파이프라인이 백그라운드에서도 정상 동작하는지 확실히 확인할 수 있습니다.
{% endnote %}

---

## 시리즈 탐색

- 이전 글: [프로젝트 단위 `.agent/` 격리, 듀얼 프로토콜 Hooks 및 읽기 전용 DB/Redis 플러그인 실전](/ko/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)
- 다음 글: [멀티 세션 Chrome 병렬 제어 충돌 방지: 탭 소유권 격리, 데스크톱 입력 뮤텍스 및 6번째 상태등 실전](/ko/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/)
- 목차: [Google Antigravity (AGY) 엔지니어링 실전 · 목차](/ko/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 기초 시리즈: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
