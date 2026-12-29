---
title: "프로젝트 단위 .agent/ 격리, 듀얼 프로토콜 Hooks 및 읽기 전용 DB/Redis 플러그인 실전"
date: 2026-11-28 17:45:00
updated: 2026-11-28 17:45:00
tags:
  - Antigravity
  - Gemini
  - 엔지니어링 실전
categories:
  - Antigravity 실전
series: antigravity-advanced
series_index: 3
description: "여러 AI 코딩 도구가 공존하는 실제 서비스 저장소의 엔지니어링 실전 해법: .agent/ 규칙으로 도구 간 의존성을 완전히 제거하고, 정적 어휘 분석·heredoc·Python AST 기반 우회 방지 듀얼 프로토콜 Hooks를 구현하며, Git·ps aux·stderr 어디에도 자격 증명을 노출하지 않는 로컬 K3s 읽기 전용 PostgreSQL/Redis MCP 플러그인을 구축합니다."
cover: /img/antigravity/adv-03-cover.webp
---

앞선 두 편에서 다룬 내용은 모두 개인 개발 머신의 사용자 수준 설정이라 서비스 저장소를 건드리지 않았습니다. 하지만 `agy`를 여러 명이 함께 작업하는 실제 서비스 저장소에 투입하는 순간, 전혀 다른 부류의 문제가 곧바로 나타납니다.

1. **여러 도구가 공존하면 서로 오염되기 쉽습니다**: 같은 저장소에서 어떤 팀원은 Cursor를 쓰고, 어떤 팀원은 Codex나 Claude Code를 쓰며, 저는 AGY를 씁니다. 편하자고 `.agent/`에서 `.codex/`나 `.claude/`의 스크립트를 끌어다 쓰면, 어느 날 팀원이 디렉터리 구조를 바꾸는 순간 AGY 쪽이 이유도 모른 채 망가집니다. 반대로 저 역시 다른 사람이 관리하는 디렉터리를 함부로 건드려서는 안 됩니다.
2. **문서로만 제약을 적어 두면 Agent가 쉽게 규칙을 어깁니다**: `AGENTS.md`에 "호스트 머신에서 `go test` / `pnpm dev` 실행 금지, 반드시 로컬 K3s Pod 안에서 실행", "문서 용도 외 Docker 사용 금지"라고 명시해 두어도, 컨텍스트가 길어지면 모델은 무심코 `go test ./...`를 실행하거나 `bash -c`, `python -c`로 한 겹 감싸서 우회해 버립니다.
3. **로컬 DB 조회는 편하게 쓰고 싶지만, Agent가 데이터를 지우거나 비밀번호를 로그에 남기는 것은 막아야 합니다**: 연동 디버깅 시 Agent가 로컬 K3s 안의 PostgreSQL과 Redis를 직접 조회할 수 있으면 시간이 크게 절약됩니다. 하지만 비밀번호가 담긴 연결 문자열을 명령 인자나 설정 파일에 그대로 넣으면 Git에 커밋할 수 없을 뿐더러, `ps aux`나 `stderr`로 비밀번호가 고스란히 노출될 위험이 있습니다.

이 글에서는 Go + Vue + K3s 기반 마이크로서비스 저장소에 실제로 적용한 구성(저장소 이름과 환경 변수 접두사는 모두 `app-cloud` / `APP_*`로 마스킹했습니다)을 바탕으로, **디렉터리 격리, 우회 방지 듀얼 프로토콜 Hooks, 로컬 읽기 전용 DB/Redis 플러그인** 세 가지 영역을 차례대로 해부합니다.

<!-- more -->

![프로젝트 단위 .agent/ 격리, 우회 방지 Hooks 및 로컬 읽기 전용 DB/Redis 플러그인](/img/antigravity/adv-03-project-defense-architecture.webp)

---

## 1. 멀티 도구 공존: `.agent/`와 공용 `scripts/`의 경계 긋기

저장소 루트 디렉터리에 여러 AI 도구용 디렉터리가 함께 놓여 있을 때, 가장 안정적인 계층 분리 원칙은 단 하나입니다. **각 도구의 전용 설정은 독립적으로 관리하고, 실제로 작업을 수행하는 엔지니어링 스크립트는 모두 저장소 루트의 `scripts/`로 내리는 것**입니다.

```text
app-cloud/
├── AGENTS.md                       # 저장소 공통 안내
├── scripts/                        # 모든 도구가 공용으로 쓰는 결정론적 엔지니어링 스크립트
│   ├── dev-runtime.py              # 로컬 K3s Pod 내부에서 빌드/lint/테스트 일괄 실행
│   ├── k8s-local-host.py           # 호스트 물리 NIC LAN IP 해석
│   ├── hook-command-policy.py      # 듀얼 프로토콜(--protocol codex|agy) 호스트 직접 빌드 차단
│   └── hook-docs-sidebar.py        # 듀얼 프로토콜 경로 지문 기반 문서 사이드바 증분 동기화
├── .agent/                         # AGY 전용, .codex / .claude에 완전히 비의존
│   ├── hooks.json                  # 루트 scripts/hook-*.py --protocol agy 연결
│   ├── rules/
│   │   ├── agy-workspace.md        # trigger: always_on, 격리 경계 및 스킬 라우팅
│   │   └── auto-lint-after-edit.md # trigger: always_on, 코드 수정 후 직렬 lint 게이트
│   ├── skills/                     # 프로젝트 전용 스킬 (proj-review / proj-jira 등)
│   └── plugins/
│       └── local-k3s-mcp/          # 프로젝트 단위 읽기 전용 PG / Redis MCP 플러그인
├── .codex/                         # 동료가 관리, AGY는 읽기·수정 금지
├── .claude/                        # 동료가 관리, AGY는 읽기·수정 금지
└── .cursor/                        # 동료가 관리, AGY는 읽기·수정 금지
```

### 1. `trigger: always_on`으로 격리 규칙을 컨텍스트에 고정하기

`.agent/rules/agy-workspace.md`에는 군더더기 없이 핵심 경계만 간결하게 명시합니다.

```markdown
---
trigger: always_on
description: 프로젝트 내 Antigravity (AGY) 전용 격리 경계 및 로컬 실행 제약
---

# AGY 프로젝트 격리 및 실행 규칙

1. **Codex / Claude에 완전히 비의존**:
   - AGY 전용 규칙, 스킬, Hook, 플러그인은 `.agent/`에서 일괄 관리하고 공용 엔지니어링 스크립트는 `scripts/`를 호출합니다.
   - `.codex/`, `.claude/` 내부의 어떤 스크립트, Hook, 스킬, 산출물도 읽거나 의존하거나 참조하지 않습니다.
   - 동료가 관리하는 `.codex/`, `.claude/`, `.cursor/`를 임의로 수정하지 않습니다.
2. **로컬 실행 환경 (K3s 우선, 문서용 Docker만 예외)**:
   - 비즈니스 빌드, lint, 테스트는 모두 `python3 scripts/dev-runtime.py exec <service> ...`를 통해 K3s Pod 내에서 실행하며 문서 외 용도로 Docker/Compose를 사용하지 않습니다.
3. **전역 범용 스킬보다 프로젝트 스킬 라우팅 우선**:
   - 코드 리뷰는 프로젝트 스킬 `proj-review`를 우선 사용합니다(전역 `code-review`보다 우선).
   - 업무 커밋과 MR은 프로젝트 스킬 `proj-jira`를 우선 사용하며(전역 `git-commit`보다 우선) 커밋 메시지 규칙을 준수합니다.
4. **프로젝트 단위 MCP(`local-k3s-mcp`) 사용 경계**:
   - `local-k3s-mcp_db`는 강제 읽기 전용 및 최대 100행 제한이 적용되어 있으며, `local-k3s-mcp_redis`는 기본적으로 읽기 전용 조회(`get`, `list`)만 수행합니다.
5. **샌드박스 명령어 형태**:
   - 고정 리터럴 접두사(예: `python3 scripts/dev-runtime.py exec ...`)를 유지하고 불필요한 `$()`, 변수 확장, 래퍼를 피해 샌드박스 권한 접두사 재사용과 반복 확인 최소화를 보장합니다.
```

### 2. 코드 수정 직후 직렬 Lint 실행 (`auto-lint-after-edit.md`)

또 하나 매우 실용적인 규칙은 `.agent/rules/auto-lint-after-edit.md`(마찬가지로 `trigger: always_on`)입니다. 기존에 개발 머신의 CPU와 메모리를 가장 쉽게 고갈시키던 상황은 Agent가 여러 개의 `golangci-lint`를 병렬로 띄우거나, 프론트엔드에 `--fix` 옵션을 붙여 무관한 파일까지 전부 포맷팅해 버리는 경우였습니다. 아예 직렬 실행 인자를 고정해 두었습니다.

- **Go 백엔드**: `python3 scripts/dev-runtime.py exec api-service-dev env GOMAXPROCS=1 GOFLAGS=-p=1 golangci-lint run --concurrency=1 <영향받는_패키지_경로>`
- **프론트엔드 (Vue / TS / CSS)**: `python3 scripts/dev-runtime.py exec web-dev sh -ec 'npx oxlint <파일...> && npx eslint <파일...> && npx stylelint <스타일_또는_vue_파일...>'` (`--fix` 사용은 명시적으로 금지)

---

## 2. 우회 방지 정적 분석 Hooks: 단순 문자열 검사 `if "docker" in cmd`를 넘어

규칙 파일은 어디까지나 '소프트 제약'일 뿐이며, 절대 넘으면 안 되는 레드라인은 `PreToolUse` / `PostToolUse` Hook으로 결정적 차단을 걸어야 합니다.

많은 분들이 첫 번째 Hook을 작성할 때 `if "docker" in command: deny` 형태로 구현하곤 합니다. 하지만 이틀도 채 지나지 않아 양쪽 모두에서 문제가 터집니다.
- **정상 작업까지 대거 오탐 차단**: `git commit -m "fix docker docs"`, `rg "docker" README.md`, 혹은 heredoc 안에서 문서를 작성하는 명령까지 그대로 막혀 버립니다.
- **우회 기법을 전혀 막지 못함**: `env -S "docker ps"`, `timeout 5 docker build .`, `sh -c "go test ./..."`, `$(go build)`, 심지어 `python3 -c 'import subprocess; subprocess.run(["docker", "ps"])'` 같은 명령은 손쉽게 통과해 버립니다.

저는 사용자 단위(`~/.gemini/config/hooks/deny-docker-agy.py`)와 프로젝트 단위(`scripts/hook-command-policy.py`) 모두 **순수 정적 분석기(입력을 절대 실행하지 않음)**로 교체했습니다. 전체 분석 파이프라인은 다음과 같습니다.

{% mermaid %}
flowchart TD
    CMD["CommandLine 원본 문자열"] --> HD["strip_heredocs()<br/>따옴표 heredoc 본문 제거"]
    HD --> SUB["substitutions()<br/>$(...) 및 백틱 재귀 추출"]
    SUB --> LEX["shlex 어휘 분할"]
    LEX --> WRAP{"래퍼 / 인터프리터 감지?"}
    WRAP -- "env / sudo / xargs / sh -c" --> REC["래퍼 벗기고 재귀 inspect"]
    WRAP -- "python -c / stdin" --> AST["ast.parse로 리터럴 명령 추출"]
    WRAP -- "일반 명령" --> RULE{"차단 정책 일치?"}
    AST --> RULE
    RULE -- "예" --> DENY["decision: deny"]
    RULE -- "아니요" --> ALLOW["decision: allow"]
{% endmermaid %}

### 1. 사용자 단위 Docker 방화벽의 핵심 디테일 두 가지 (`deny-docker-agy.py`)

이 스크립트는 359줄 분량으로, "문서 용도 외의 Docker/Compose 실행을 전역으로 차단하고, 고정된 `docs-dev` 문서 컨테이너 화이트리스트 작업만 허용"하는 역할을 맡습니다. 그중 가장 재사용 가치가 높은 부분은 **Python AST 정적 관통 분석**과 **멀티라인 따옴표를 인식하는 heredoc 스캔**입니다.

```python
EXEC_SINKS = {"run", "Popen", "call", "check_call", "check_output", "system", "popen", "execv", "execvp"}


def python_commands(source):
    """Recognize common literal subprocess/os calls without running Python code."""
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return
    values = {}

    def literal(node):
        if isinstance(node, ast.Name):
            return values[node.id]
        if isinstance(node, (ast.List, ast.Tuple)):
            return [literal(item) for item in node.elts]
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Add):
            return literal(node.left) + literal(node.right)
        if isinstance(node, ast.JoinedStr):
            parts = []
            for part in node.values:
                if isinstance(part, ast.Constant) and isinstance(part.value, str):
                    parts.append(part.value)
                elif isinstance(part, ast.FormattedValue) and part.conversion == -1 and part.format_spec is None:
                    val = literal(part.value)
                    if not isinstance(val, str):
                        raise ValueError("Non-string f-string value in command")
                    parts.append(val)
                else:
                    raise ValueError("Unsupported f-string expression in command")
            return "".join(parts)
        return ast.literal_eval(node)

    for node in ast.walk(tree):
        if isinstance(node, ast.Assign):
            try:
                assigned = literal(node.value)
            except (ValueError, TypeError, KeyError):
                for target in node.targets:
                    if isinstance(target, ast.Name):
                        values.pop(target.id, None)
                continue
            for target in node.targets:
                if isinstance(target, ast.Name):
                    values[target.id] = assigned
            continue
        if not isinstance(node, ast.Call):
            continue
        name = node.func.attr if isinstance(node.func, ast.Attribute) else ""
        if name not in EXEC_SINKS:
            continue
        if any(kw.arg is None for kw in node.keywords):
            raise ValueError(f"Unresolvable **kwargs passed to {name}()")
        argument = node.args[0] if node.args else next(
            (kw.value for kw in node.keywords if kw.arg in {"args", "command", "cmd"}),
            None,
        )
        if argument is None:
            continue
        try:
            command = literal(argument)
        except (ValueError, TypeError, KeyError) as exc:
            raise ValueError(f"Unresolvable dynamic command argument in {name}()") from exc
        if isinstance(command, str):
            inspect(command)
        elif isinstance(command, list) and all(isinstance(value, str) for value in command):
            segment(command)
        else:
            raise ValueError(f"Unsupported command argument type in {name}()")
```

심지어 누군가 아래와 같이 우회 코드를 작성하더라도:

```bash
python3 -c 'cmd = ["doc" + "ker", "ps"]; import subprocess; subprocess.run(cmd)'
```

Python 코드를 한 줄도 실행하지 않고 `literal()`이 변수 할당, 문자열 덧셈, 정적 f-string을 평가해 `inspect()` 또는 `segment()`로 넘깁니다. 환경 변수나 `*args`/`**kwargs`처럼 정적으로 해석할 수 없는 동적 인자가 실행 sink에 들어오면 `ast.Assign`과 `except: continue`를 공유하지 않고 별도로 `ValueError`를 발생시켜(fail-closed) 차단합니다. 일반 `cat <<'EOF' > doc.md` 본문에 등장하는 `docker`는 여전히 `strip_heredocs()`가 걷어내므로 오탐은 생기지 않습니다.

### 2. 프로젝트 단위 단일 스크립트 듀얼 프로토콜 재사용 (`--protocol codex | agy`)

저장소에서 팀원은 Codex를 쓰고 저는 AGY를 쓰는데, 양쪽의 `PreToolUse` / `PostToolUse` 프로토콜 필드 이름과 종료 코드 규약은 다르지만 내부의 차단 로직은 100% 동일합니다. 스크립트를 두 벌로 복제해 서로 어긋나게 만들 필요 없이, `scripts/hook-*.py`에 `--protocol` 스위치 하나만 추가하면 됩니다.

두 프로토콜의 핵심 차이점은 다음과 같습니다.

| 항목 | Codex / Claude 스타일 | Antigravity (`--protocol agy`) |
| :--- | :--- | :--- |
| 이벤트명 필드 | `hook_event_name` | `hookEventName` |
| 도구명 및 인자 | `tool_name` / `tool_input.command` | `toolCall.name` / `toolCall.args.CommandLine` |
| `PreToolUse` 허용 | 종료 코드 `0` | stdout에 `{"decision": "allow"}` 출력 및 종료 코드 `0` |
| `PreToolUse` 차단 | `stderr`에 오류 메시지 출력 및 종료 코드 `2` | stdout에 `{"decision": "deny", "reason": "..."}` 출력 및 종료 코드 `0` |
| `PostToolUse` 정상 반환 | `{"systemMessage": "..."}` 포함 가능 | stdout에 `{}` 출력 |

`.agent/hooks.json`에서는 저장소 루트의 스크립트를 연결할 때 `--protocol agy`만 넘겨 주면 됩니다.

```json
{
  "no-host-compile": {
    "PreToolUse": [
      {
        "matcher": "run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 -B ../scripts/hook-command-policy.py --protocol agy",
            "timeout": 10
          }
        ]
      }
    ]
  },
  "update-docs-sidebar": {
    "PostToolUse": [
      {
        "matcher": "write_file|edit_file|run_command",
        "hooks": [
          {
            "type": "command",
            "command": "python3 -B ../scripts/hook-docs-sidebar.py --protocol agy",
            "timeout": 60
          }
        ]
      }
    ]
  }
}
```

{% note info %}
명령줄의 `-B` 옵션(`__pycache__` 생성 금지)과 상대 경로 `../scripts/...`에 주목하시기 바랍니다. AGY가 `.agent/hooks.json`을 실행할 때는 작업 디렉터리 기준 경로를 유의해야 하며, `-B`를 붙여 두면 저장소의 `scripts/` 디렉터리에 추적되지 않는 `.pyc` 파일이 쌓이는 것을 방지할 수 있습니다.
{% endnote %}

`scripts/hook-command-policy.py`에서 듀얼 프로토콜을 처리하는 진입부는 30줄도 되지 않을 만큼 간결합니다.

```python
def extract_command(payload, protocol):
    if not isinstance(payload, dict):
        raise ValueError("Hook 입력은 JSON 객체여야 합니다.")
    if protocol == "agy":
        args = payload.get("toolCall", {}).get("args", {})
        command = args.get("CommandLine") if isinstance(args, dict) else None
    else:
        tool_input = payload.get("tool_input")
        command = tool_input.get("command") if isinstance(tool_input, dict) else None
    if not isinstance(command, str):
        raise ValueError("명령 Hook 입력을 파싱할 수 없어 실행을 거부합니다.")
    return command


def run_protocol(protocol):
    try:
        payload = json.load(sys.stdin)
        command = extract_command(payload, protocol)
        inspect(command)
        if protocol == "agy":
            print(json.dumps({"decision": "allow"}, ensure_ascii=False))
        return 0
    except (ValueError, TypeError, AttributeError) as exc:
        if protocol == "agy":
            print(json.dumps({"decision": "deny", "reason": str(exc)}, ensure_ascii=False))
            return 0
        print(str(exc), file=sys.stderr)
        return 2
```

### 3. `PostToolUse` 경로 핑거프린트 기반 문서 사이드바 증분 동기화 (`hook-docs-sidebar.py`)

문서 사이트에 VitePress를 사용하다 보니 `docs/**/*.md` 파일이 추가·삭제·이름 변경될 때마다 사이드바 생성기를 다시 돌려야 합니다. 하지만 **단순히 마크다운 문서의 본문 내용만 수정할 때는 사이드바를 다시 생성할 필요가 전혀 없습니다**. 매번 문서를 편집할 때마다 컨테이너 안의 `gen-sidebar.ts`가 돌아간다면 글 하나 수정하는 데도 극심한 지연에 시달리게 됩니다.

`scripts/hook-docs-sidebar.py`는 4단계 필터링으로 이 오버헤드를 체감 불가능한 수준까지 줄였습니다.

1. **도구 빠른 필터링**: AGY 환경에서 `edit_file`은 본문만 수정하고 파일 이름은 바꾸지 않으므로 즉시 `{}`를 반환합니다. `write_file`은 `.md` 경로일 때만 통과시키며, `run_command`는 단순 읽기 전용 명령(`rg`, `cat`, `ls`, `git status/diff/log` 등)을 건너뜁니다(단, `; | & > < $`나 `rg --pre`가 포함된 명령은 보수적으로 통과시켜 파일 시스템을 확인합니다).
2. **Worktree 안전 경계 검증**: `git worktree list --porcelain -z`를 통해 `cwd`가 현재 저장소 또는 등록된 worktree 내부인지 검증하여 범위를 벗어난 동기화를 차단합니다.
3. **상대 경로 집합 SHA-256 핑거프린트**: 본문 내용은 전혀 읽지 않고 `docs/` 하위 `.md` 파일들의 정렬된 상대 경로 목록만으로 SHA-256 해시를 계산해 `tmp/app-docs-sidebar/state.json`과 비교합니다. 파일 개수가 같더라도 이름이 바뀌면 해시가 달라지고, 본문만 고쳤을 때는 해시가 그대로이므로 즉시 종료됩니다.
4. **배타적 파일 락 + 실패 시 상태 미갱신**: `fcntl.flock`으로 동시 쓰기를 직렬화하고, 생성 완료 후에도 핑거프린트를 한 번 더 계산해 동기화 도중 문서 구조가 바뀌지 않았는지 검증합니다. 동기화에 실패하면 이전 핑거프린트를 그대로 유지해 다음 작업 때 자동으로 재시도합니다.

핵심 구현은 다음과 같습니다.

```python
def fingerprint(root):
    """정렬된 상대 파일 경로만 비교하므로 파일 수가 같고 이름만 바뀐 경우도 감지합니다."""
    entries = []
    for directory, dirs, files in os.walk(root / "docs", followlinks=False):
        base = Path(directory)
        dirs[:] = sorted(
            d for d in dirs
            if not d.startswith((".", "_")) and d != "node_modules" and not (base / d).is_symlink()
        )
        for name in files:
            if name.endswith(".md"):
                entries.append(str((base / name).relative_to(root)))
    return hashlib.sha256(json.dumps(sorted(entries), ensure_ascii=False).encode()).hexdigest()


def synchronize(root, runner_root=None):
    runner_root = root if runner_root is None else runner_root
    cache = root / Path("tmp/app-docs-sidebar")
    cache.mkdir(parents=True, exist_ok=True)
    state_path = cache / "state.json"
    with (cache / "sync.lock").open("a") as lock:
        # 5초 비블로킹 폴링으로 배타적 락 획득...
        before = fingerprint(root)
        try:
            state = json.loads(state_path.read_text())
        except (FileNotFoundError, ValueError):
            state = None
        expected = {"paths": before}
        if (root / OUTPUT).is_file() and state == expected:
            return False

        result = subprocess.run(["bash", str(runner_root / "scripts/docs-sync.sh")], cwd=root, capture_output=True, text=True, timeout=40)
        if result.returncode:
            raise RuntimeError(f"문서 생성 명령 종료 코드 {result.returncode}")
        if fingerprint(root) != before:
            raise RuntimeError("동기화 도중 문서가 변경되어 다시 동기화해야 합니다")

        pending = state_path.with_suffix(".tmp")
        pending.write_text(json.dumps(expected) + "\n")
        pending.replace(state_path)
        return True
```

---

## 3. 프로젝트 단위 읽기 전용 DB & Redis MCP 플러그인: 전 구간 자격 증명 노출 제로

마지막으로 자주 겪는 고충은 Agent에게 로컬 K3s 안의 PostgreSQL과 Redis를 조회하게 만드는 일입니다.

편의를 위해 전역 `mcp_config.json`에 데이터베이스 연결 문자열을 하드코딩하면 곧바로 세 가지 함정에 빠집니다.
1. 다른 프로젝트로 옮기거나 새 브랜치를 체크아웃하면 포트나 비밀번호가 맞지 않습니다.
2. 비밀번호가 평문으로 `mcp_config.json`이나 CLI 인자에 남게 되어, `ps aux`로 언제든 노출됩니다.
3. 일부 업스트림 MCP 서버는 시작할 때 연결 문자열을 `stderr`에 그대로 출력해 로그 전체에 평문 비밀번호를 남깁니다.

이를 해결하기 위해 저장소 내부에 프로젝트 단위 AGY 플러그인 `.agent/plugins/local-k3s-mcp/`를 구축했습니다. 전체 설계는 **'버전 고정, 읽기 전용 및 행 수 제한, 자격 증명 3중 비노출(Git 미저장 · OS 프로세스 인자 미노출 · stderr 미출력)'**이라는 원칙을 중심으로 구성됩니다.

{% mermaid %}
flowchart LR
    MC["mcp_config.json"] --> L["launcher.py db|redis"]
    L --> V["고정 버전 검증<br/>dbhub / redis-mcp"]
    L --> C["LAN IP + secrets.json 동적 로드"]
    C -- "db" --> PG["APP_DB_DSN<br/>dbhub readonly=true"]
    C -- "redis" --> RD["APP_REDIS_URL<br/>읽은 직후 env 삭제"]
    PG --> SIL["stderr→/dev/null<br/>os.execvpe"]
    RD --> SIL
{% endmermaid %}

### 1. 플러그인 매니페스트와 경로 폴백 (`plugin.json` + `mcp_config.json`)

`plugin.json`은 아주 단순합니다.

```json
{
  "name": "local-k3s-mcp",
  "author": "Local Developer"
}
```

`mcp_config.json`은 짧은 POSIX 셸 구문으로 `$PLUGIN_ROOT`에 대해 3단계 폴백을 수행하므로, 저장소 루트에서 실행하든 플러그인 디렉터리에서 실행하든 `launcher.py`를 정확히 찾아냅니다.

```json
{
  "mcpServers": {
    "db": {
      "command": "sh",
      "args": [
        "-c",
        "if [ -n \"${PLUGIN_ROOT:-}\" ] && [ -f \"$PLUGIN_ROOT/launcher.py\" ]; then exec python3 -B \"$PLUGIN_ROOT/launcher.py\" db; elif [ -f \"./launcher.py\" ]; then exec python3 -B ./launcher.py db; else exec python3 -B .agent/plugins/local-k3s-mcp/launcher.py db; fi"
      ]
    },
    "redis": {
      "command": "sh",
      "args": [
        "-c",
        "if [ -n \"${PLUGIN_ROOT:-}\" ] && [ -f \"$PLUGIN_ROOT/launcher.py\" ]; then exec python3 -B \"$PLUGIN_ROOT/launcher.py\" redis; elif [ -f \"./launcher.py\" ]; then exec python3 -B ./launcher.py redis; else exec python3 -B .agent/plugins/local-k3s-mcp/launcher.py redis; fi"
      ]
    }
  }
}
```

### 2. PostgreSQL: TOML로 읽기 전용 및 최대 행 수 강제 (`dbhub.toml`)

`@bytebase/dbhub`는 TOML 파일로 데이터 소스와 도구 권한을 선언할 수 있으며, 환경 변수 `${APP_DB_DSN}`을 직접 참조할 수 있어 명령줄 인자에 DSN이 노출되는 것을 막아 줍니다.

```toml
[[sources]]
id = "default"
dsn = "${APP_DB_DSN}"
connection_timeout = 10
query_timeout = 10

[[tools]]
name = "execute_sql"
source = "default"
readonly = true
max_rows = 100

[[tools]]
name = "search_objects"
source = "default"
```

이렇게 설정해 두면 Agent가 실수로 `LIMIT`를 빼먹더라도 최대 100행만 반환하므로 수십만 행의 테이블 데이터가 컨텍스트를 뒤덮지 않습니다. 또한 혹시라도 `DELETE`나 `UPDATE`를 시도하면 서버 측에서 즉시 거부합니다.

### 3. Redis: 11줄짜리 ESM 래퍼로 `ps aux` 유출 차단 (`mcp-redis.mjs`)

`@gongrzhe/server-redis-mcp`에는 꽤 까다로운 설계 제약이 있습니다. Redis URL을 오직 명령줄 인자 `argv[2]`로만 받는다는 점입니다. 만약 `node index.js redis://:secret@...` 형태로 직접 실행하면 같은 머신의 어떤 프로세스라도 `ps aux` 한 번으로 비밀번호를 고스란히 볼 수 있습니다.

이는 11줄짜리 Node ESM 래퍼(`.agent/plugins/local-k3s-mcp/mcp-redis.mjs`)로 깔끔하게 해결할 수 있습니다. 실행 시점에는 환경 변수로 URL을 전달받고, Node 프로세스가 뜬 직후 메모리 안에서 `process.argv`를 덮어쓴 뒤 곧바로 `delete process.env.APP_REDIS_URL`로 환경 변수를 지우고 실제 엔트리 모듈을 동적 `import`합니다.

```javascript
// 업스트림 Redis MCP는 argv를 통한 URL 전달만 지원함.
// Node 프로세스 내부에 주입한 직후 환경 변수를 즉시 제거하여 OS 프로세스 인자에 자격 증명이 노출되는 것을 방지.
import { pathToFileURL } from 'node:url'

const entry = process.env.APP_REDIS_ENTRY
const url = process.env.APP_REDIS_URL
if (!entry || !url) {
  throw new Error('.agent/plugins/local-k3s-mcp/launcher.py redis를 통해 실행해 주세요')
}
process.argv = [process.execPath, entry, url]
delete process.env.APP_REDIS_URL
await import(pathToFileURL(entry).href)
```

Node 내부에서 `process.argv`를 수정해도 **운영체제의 `/proc/<pid>/cmdline`은 바뀌지 않으며**, 환경 변수 역시 실제 비즈니스 로직이 실행되기 전에 메모리에서 제거되므로 외부에서는 비밀번호를 확인할 수 없습니다.

### 4. 통합 런처: `launcher.py` (버전 고정 + 동적 조합 + fd 2 음소거)

마지막으로 `.agent/plugins/local-k3s-mcp/launcher.py`의 동작을 살펴보겠습니다.

- 실행할 때마다 패키지를 내려받는 `npx`를 배제하고, `~/.gemini/mcp-servers/app/node_modules/<pkg>/package.json`의 버전이 정확히 일치하는지 엄격하게 검증합니다.
- 물리 NIC의 실제 LAN IP(많은 로컬 K3s 포트가 `127.0.0.1` 대신 물리 네트워크 인터페이스에 바인딩됩니다), `deploy/k8s/local/workloads.json`의 `hostPort`, 그리고 `.gitignore`에 등록된 `tmp/k8s-local/secrets.json`을 동적으로 읽어 들입니다.
- 사용자 이름과 비밀번호에 `urllib.parse.quote(..., safe="")`를 적용해 특수 문자로 인해 URL 파싱이 깨지는 문제를 방지합니다.
- 자격 증명을 출력하지 않고 설정 준비 상태만 즉시 점검할 수 있는 `--check` 자가 진단 모드를 제공합니다.
- 실제로 `os.execvpe`를 호출하기 직전에 `os.dup2(sink.fileno(), 2)`로 `stderr`를 `/dev/null`로 리다이렉트하여, 업스트림 서버가 오류 로그에 연결 문자열을 흘리는 마지막 경로까지 원천 차단합니다.

```python
#!/usr/bin/env python3
"""로컬 K3s의 읽기 전용 PostgreSQL / Redis MCP 서비스 실행: 자격 증명이 Git, 프로세스 인자, stderr로 유출되지 않도록 보호."""
import argparse, importlib.util, json, os, shutil, sys
from pathlib import Path
from urllib.parse import quote

PLUGIN_DIR = Path(__file__).resolve().parent
ROOT = PLUGIN_DIR.parents[2]
PACKAGES = {
    "db": ("@bytebase/dbhub", "1.2.1", "dist/index.js"),
    "redis": ("@gongrzhe/server-redis-mcp", "1.0.0", "build/index.js"),
}


def load_lan_address():
    spec = importlib.util.spec_from_file_location("k8s_local_host", ROOT / "scripts/k8s-local-host.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.lan_address()[1]


def load_host_port(service_name, default_port):
    workloads = json.loads((ROOT / "deploy/k8s/local/workloads.json").read_text(encoding="utf-8"))
    bindings = workloads.get("host_bindings", {}).get(service_name, [])
    return bindings[0]["hostPort"] if bindings and isinstance(bindings[0].get("hostPort"), int) else default_port


def load_secrets():
    secrets_path = ROOT / "tmp/k8s-local/secrets.json"
    if not secrets_path.is_file():
        raise ValueError("로컬 K3s 비공개 자격 증명 tmp/k8s-local/secrets.json이 없습니다")
    return json.loads(secrets_path.read_text(encoding="utf-8"))


def launch_config(name):
    install_dir = Path(os.environ.get("AGY_MCP_APP_DIR") or Path.home() / ".gemini/mcp-servers/app").expanduser()
    package, version, entry = PACKAGES[name]
    package_root = install_dir / "node_modules" / package
    pkg_json = package_root / "package.json"
    if not pkg_json.is_file() or json.loads(pkg_json.read_text(encoding="utf-8")).get("version") != version:
        raise ValueError(f"먼저 {install_dir}에 고정 버전 {package}@{version}을(를) 설치해 주세요")

    node = shutil.which("node")
    if not node:
        raise ValueError("Node.js를 사용할 수 없습니다")

    address, secrets = load_lan_address(), load_secrets()
    env = os.environ.copy()

    if name == "db":
        port = load_host_port("postgres", 5432)
        user = quote(str(secrets["POSTGRES_USER"]), safe="")
        password = quote(str(secrets["POSTGRES_PASSWORD"]), safe="")
        database = quote(str(secrets["POSTGRES_DB"]), safe="")
        env["APP_DB_DSN"] = f"postgres://{user}:{password}@{address}:{port}/{database}?sslmode=disable"
        command = [node, str(package_root / entry), "--transport", "stdio", "--config", str(PLUGIN_DIR / "dbhub.toml")]
    else:
        port = load_host_port("redis", 6379)
        password = quote(str(secrets["REDIS_PASSWORD"]), safe="")
        env["APP_REDIS_URL"] = f"redis://:{password}@{address}:{port}"
        env["APP_REDIS_ENTRY"] = str(package_root / entry)
        command = [node, str(PLUGIN_DIR / "mcp-redis.mjs")]

    return command, env


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("server", choices=sorted(PACKAGES))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        command, env = launch_config(args.server)
        if args.check:
            print(f"{args.server}: K3s MCP 실행 설정 준비 완료 (자격 증명 마스킹 완료, 인자 미노출)")
            return 0
        # 업스트림 서버가 stderr에 연결 문자열을 출력할 수 있으므로 실행 전 리다이렉션하여 자격 증명 유출 방지.
        with open(os.devnull, "w", encoding="utf-8") as sink:
            os.dup2(sink.fileno(), 2)
        os.execvpe(command[0], command, env)
    except (OSError, ValueError, KeyError) as error:
        print(f"{args.server}: 실행 설정 실패 ({error})", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
```

---

## 프로젝트 단위 가드레일 전체 목록

이 글에서 구축한 구성 요소를 역할별로 정리하면 다음과 같습니다.

| 파일 | 적용 범위 | 해결하는 문제 |
| :--- | :---: | :--- |
| `~/.gemini/config/hooks/deny-docker-agy.py` | 사용자 단위 | 어휘 분석 + heredoc + Python AST로 비문서 용도 Docker를 정적 차단하고 `docs-dev` 최소 화이트리스트만 허용 |
| `.agent/rules/agy-workspace.md` | 프로젝트 단위 | 멀티 도구 디렉터리 격리, 프로젝트 스킬 라우팅 우선순위 지정, 샌드박스 접두사 재사용을 위한 고정 리터럴 명령 형태 유지 |
| `.agent/rules/auto-lint-after-edit.md` | 프로젝트 단위 | 코드 수정 직후 K3s Pod 내에서 직렬 lint 실행(병렬 과부하 및 프론트엔드 `--fix` 방지) |
| `.agent/hooks.json` + `scripts/hook-command-policy.py` | 듀얼 프로토콜 재사용 | 동일한 정적 파서로 `--protocol codex|agy`를 모두 지원하여 호스트 컴파일·서버 기동 차단 |
| `scripts/hook-docs-sidebar.py` | 듀얼 프로토콜 재사용 | `docs/**/*.md` 경로 집합 SHA-256 핑거프린트 + `flock`으로 사이드바 증분 동기화, 본문 수정 시 오버헤드 제로 |
| `.agent/plugins/local-k3s-mcp/*` | 프로젝트 플러그인 | 버전 고정 + 물리 LAN IP + TOML 읽기 전용 및 100행 제한 + Node 프로세스 내 비밀번호 소거 + `fd 2` 음소거 |

---

## 시리즈 탐색

- 이전 글: [MCP 지연 로딩 프록시와 Chrome 세션 탭 그룹: 브라우저·컨테이너 온디맨드 실행 및 탭 자동 그룹화 실전](/ko/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)
- 목차: [Google Antigravity (AGY) 엔지니어링 실전 · 목차](/ko/2026/11/28/antigravity/antigravity-advanced-series-index/)
- 다음 글: [로컬 AGY 환경 백업, 크로스 플랫폼 전환 및 새 머신 원클릭 초기화 실전](/ko/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
