---
title: "Agent Harness 구축: 규칙·샌드박스·훅"
date: 2026-12-10 09:10:00
updated: 2026-12-10 16:20:00
tags:
  - 엔지니어링 실전
  - 컨텍스트 및 규칙
  - Hooks와 자동화
  - MCP 및 도구 통합
categories:
  - AI 도구 시리즈
series: harness-engineering
series_index: 1
description: "Git 저장소에 Agent Harness 최소 가드레일 구축: 간결한 AGENTS.md, JSON 목록, OS 샌드박스, MCP 최소 권한과 Hooks 스크립트."
cover: /img/harness-engineering/01-setup-cover.webp
---

저장소 루트에 500줄짜리 프롬프트를 밀어 넣는다고 해서 Coding Agent가 파괴적인 명령을 실행하거나 모듈 경계를 넘어 코드를 마구 고치는 일을 막을 수는 없습니다. 더 흔한 일은 테스트도 다 돌리지 않은 채 서둘러 "수정이 완료되었습니다"라고 선언해 버리는 상황입니다. 말로 거듭 당부해도 모델은 돌아서면 쉽게 잊습니다.

이 글에서는 기존 Git 저장소에 바로 얹을 수 있는 최소 가드레일 구성을 단계별로 분해합니다. 대략 30분이면 세팅을 마칠 수 있습니다. 핵심은 네 가지입니다. 간결한 규칙 목차, 디스크에 기록하는 JSON 작업 목록, OS 샌드박스와 MCP 권한 경계, 그리고 자동 차단과 수정 가이드를 되먹임하는 Hooks 스크립트입니다.

**사전 환경**: 로컬에 Git 2.30+, Python 3.10+, `jq`, 그리고 Claude Code 또는 OpenAI Codex CLI가 준비되어 있어야 합니다. OS 샌드박스를 활성화할 때는 Linux / WSL2에 `bubblewrap`(`bwrap`)과 `socat`이 필요하며, macOS는 기본 내장 `sandbox-exec`를 그대로 사용합니다.

<!-- more -->

---

## 1. 전체 구조: 저장소에 어떤 파일을 배치할 것인가

Birgitta Böckeler는 Martin Fowler 블로그에서 외부 제약을 두 축으로 구분했습니다. **행동 전에 방향을 제시하는 Guides**와 **행동 뒤에 결과를 검증하는 Sensors**입니다. 이를 코드 저장소에 적용하면 역할에 따라 네 계층으로 나뉘며, 루트 디렉터리는 비즈니스 코드와 뒤섞이지 않도록 최대한 절제합니다.

| 계층 | 관리 대상 | 대응 파일 | 업계 참고 사례 |
| :--- | :--- | :--- | :--- |
| 규칙 내비게이션 | 행동 전 길잡이, Agent에게 문서 위치 안내 | `AGENTS.md`, `ARCHITECTURE.md` | OpenAI ~100줄 색인, HumanLayer 루트 `< 60`줄 |
| 상태 및 작업 | 멀티 세션 진행 기록, 인수 항목 임의 수정 방지 | `docs/`, `feature_list.json`, `claude-progress.txt`, `init.sh` | Anthropic 장기 작업 인계 3종 세트 |
| 실행 및 격리 | 읽기/쓰기 경로, 네트워크, 도구 권한 제한 | `.claude/settings.json`(sandbox), `config.toml`, Git Worktree, `.mcp.json` | Claude Code `bwrap`/`Seatbelt`, Codex 샌드박스·승인 분리 |
| 자동 검증 | 실행 전 고위험 명령 차단, 종료 전 품질 게이트 점검 | `.claude/hooks/`, 커스텀 linter, CI | Claude `PreToolUse`/`Stop` `exit 2`, OpenAI 6계층 의존성 linter |

디렉터리 골격은 다음과 같습니다.

```text
repo-root/
├── AGENTS.md                        # 단일 진입점 색인 (< 100줄)
├── CLAUDE.md                        # 선택형 얇은 래퍼: @AGENTS.md 한 줄만 작성
├── ARCHITECTURE.md                  # 아키텍처 계층 및 모듈 경계 설명
├── init.sh                          # 환경 기동 및 베이스라인 스모크 스크립트
├── feature_list.json                # 구조화된 기능 목록과 인수 단계
├── claude-progress.txt              # 멀티 세션 인계 로그
├── docs/
│   ├── design-docs/                 # 모듈 설계 문서 (필요 시 읽기)
│   └── exec-plans/                  # 단계별 계획 및 의사결정 기록
├── .mcp.json                        # 프로젝트 단위 MCP 서버 선언
└── .claude/
    ├── settings.json                # 샌드박스, 권한 및 Hooks 등록
    └── hooks/
        ├── pre_bash_guard.py        # 실행 전 고위험 명령 및 목록 훼손 차단
        └── stop_quality_gate.py     # 종료 전 빠른 스키마/타입 검증 실행
```

이제 위에서 아래로 4단계에 걸쳐 이 최소 닫힌 루프를 차례로 구축해 보겠습니다.

---

## 2. Step 1 진입점 색인 작성: `AGENTS.md`는 백과사전이 아니라 목차로 씁니다

저장소 규칙을 작성할 때 가장 흔히 저지르는 실수는 코드 스타일, 비즈니스 배경, 배포 절차까지 모두 루트 파일에 몰아넣는 것입니다. HumanLayer의 실측에 따르면 프런티어 모델이 안정적으로 지킬 수 있는 개별 지시 사항은 대략 **150–200개** 수준이며, 그중 약 **50개**는 이미 Claude Code 자체 시스템 프롬프트가 차지합니다. 루트 파일이 수백 줄로 불어나면 모델의 주의력이 희석되어 정작 중요한 제약이 누락되기 쉽습니다.

OpenAI가 Codex로 5개월간 약 100만 줄의 코드와 1,500건의 PR을 처리할 때도 루트 `AGENTS.md`는 **100줄 이내**로 유지했습니다(HumanLayer는 `< 60`줄까지 권장합니다). 루트 파일은 목차 역할만 맡기고, 세부 규범은 `ARCHITECTURE.md`, `docs/design-docs/`, `docs/exec-plans/`로 분리해 필요할 때만 읽게 합니다.

아래는 약 35줄 분량의 최소 템플릿입니다. 저장소 환경에 맞게 다듬어 바로 적용할 수 있습니다.

```markdown
# AGENTS.md

작업을 시작하기 전에 이 색인을 먼저 읽고, 현재 작업에 필요한 하위 문서만 선택적으로 확인합니다.

## 1. 핵심 명령어
- 베이스라인 스모크: `bash ./init.sh`
- 빠른 검사: `npm run typecheck && npm run lint`
- 단위 테스트 회귀: `npm test -- <path>`

## 2. 문서 색인 (필요 시 읽기)
- 아키텍처 계층과 의존성 방향: `ARCHITECTURE.md`
- 모듈 설계 규범: `docs/design-docs/`
- 현재 단계 실행 계획: `docs/exec-plans/`
- 기능 인수 체크리스트: `feature_list.json`
- 직전 세션 인계 기록: `claude-progress.txt`

## 3. 하드 바운더리 (Hooks 및 Linter와 함께 적용)
- 세션당 `feature_list.json`에서 `passes: false` 항목 1개만 선택해 진행합니다.
- `feature_list.json`의 기존 필드를 수정하거나 테스트 단언을 삭제하지 않으며, 모든 검증을 통과한 뒤에만 `passes`를 `true`로 변경합니다.
- 계층 간 역방향 참조를 금지합니다. linter가 의존성 방향 오류를 보고하면 안내 메시지에 따라 파일 위치를 조정합니다.
- 종료 전에는 반드시 베이스라인 스모크를 통과시키고, 원자적 Git commit을 남긴 뒤 인계 로그를 갱신합니다.

## 4. 작업 순서
1. `git status`를 실행하고 `claude-progress.txt`를 읽습니다.
2. `bash ./init.sh`를 실행해 베이스라인이 정상인지 확인합니다.
3. 단일 기능 구현과 검증을 마친 뒤 상태를 갱신하고 종료합니다.
```

`AGENTS.md`에 넣지 말아야 할 내용은 크게 두 가지입니다. 첫째는 들여쓰기, 따옴표, import 정렬 같은 포맷팅 규칙으로, `ruff`·`eslint`·`prettier`에 맡겨야지 자연어로 적어 봐야 컨텍스트만 낭비되고 강제력도 없습니다. 둘째는 이미 지나간 일회성 장애 대응 메모로, 남아 있으면 이후 세션을 오도합니다. 규칙 경량화와 크로스 도구 재사용은 [CLAUDE.md 작성 시 피해야 할 7가지 안티패턴](/ko/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/)과 [하나의 규칙으로 듀얼 도구 구동](/ko/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)에서 별도로 다뤘습니다.

---

## 3. Step 2 상태와 작업 목록 디스크 저장: `init.sh`, JSON, 인계 로그

컨텍스트 윈도우는 결국 가득 차며, 새 세션을 열면 Agent는 이전 라운드에서 무엇을 했는지 전혀 기억하지 못합니다. Anthropic은 2025년 11월 장기 작업 실전 글에서 초기 세팅(Initializer)과 개별 기능 구현(Coding)을 분리하고, 디스크 위의 파일 세 개로 상태를 이어 받는 방식을 제시했습니다.

### 작업 목록을 Markdown 대신 JSON으로 쓰는 이유

`TODO.md`에 `- [ ]` 체크박스를 나열하면 장기 작업 도중 모델이 인수 조건을 임의로 고쳐 쓰거나 까다로운 하위 항목을 슬쩍 지워 조기 종료해 버리는 일이 간혹 벌어집니다. Anthropic의 실측에서 고정 스키마의 `feature_list.json`으로 바꾸자 모델이 JSON 구조를 깨뜨리거나 항목을 몰래 삭제하는 빈도가 눈에 띄게 줄었고, 무엇보다 바깥쪽 Hook 스크립트가 `jq`로 필드 누락 여부를 기계적으로 검증할 수 있게 되었습니다.

루트 디렉터리에 `feature_list.json`을 생성합니다.

```json
[
  {
    "id": "AUTH-001",
    "category": "functional",
    "description": "사용자가 올바른 이메일과 비밀번호로 로그인하면 유효한 세션 쿠키를 반환합니다",
    "steps": [
      "로컬 서버를 기동하고 /login 페이지에 접속합니다",
      "테스트 계정을 입력해 폼을 제출합니다",
      "응답 상태 코드가 200이고 Set-Cookie에 HttpOnly 속성이 포함되어 있는지 검증합니다",
      "/dashboard를 새로고침해 로그인 상태가 유지되는지 확인합니다"
    ],
    "passes": false
  },
  {
    "id": "AUTH-002",
    "category": "security",
    "description": "비밀번호를 5회 연속 틀리면 임시 속도 제한이 발동되어 429를 반환합니다",
    "steps": [
      "잘못된 비밀번호로 POST /api/login 요청을 5회 연속 전송합니다",
      "6번째 요청의 상태 코드가 429이고 응답에 Retry-After 헤더가 포함되어 있는지 검증합니다"
    ],
    "passes": false
  }
]
```

규칙은 단 하나입니다. 초기화 시 모든 항목의 `passes`를 `false`로 두고, 이후 `steps`의 모든 검증 단계를 실제로 통과한 뒤에만 해당 항목의 `passes`를 `true`로 바꿉니다.

### `init.sh`로 베이스라인 점검, 로그로 컨텍스트 인계

새 세션에서 가장 피해야 할 상황은 이미 깨진 브랜치 위에서 그대로 코드를 덧대는 것입니다. 의존성 확인, 타입 검사, 남은 작업 수 집계를 한 명령으로 묶어 멱등하고 빠르게 실패하는 `init.sh`를 작성합니다.

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "[init] 1/3 작업 공간 및 필수 의존성 확인 중..."
command -v jq >/dev/null || { echo "jq가 설치되어 있지 않습니다. 먼저 설치해 주세요"; exit 1; }
jq -e 'type == "array" and length > 0' feature_list.json >/dev/null

echo "[init] 2/3 타입 및 정적 규칙 검증 중..."
if [ -f package.json ]; then
  npm run --silent typecheck
fi

echo "[init] 3/3 미완료 기능 항목 집계 중..."
PENDING=$(jq '[.[] | select(.passes == false)] | length' feature_list.json)
echo "[init] 베이스라인 정상, 남은 미완료 항목 수: ${PENDING}"
```

실행 권한(`chmod +x init.sh`)을 부여합니다. 이어서 루트에 `claude-progress.txt`를 두고, 매 세션이 끝날 때마다 고정된 4~5줄 형식으로 기록을 덧붙입니다.

```text
[2026-12-10 10:15] feature=AUTH-001 status=done commit=a1b2c3d
verified: init.sh passed; auth e2e suite (4/4) passed
next: AUTH-002 (login rate-limit middleware)
notes: 속도 제한 카운터가 인메모리 저장소에 의존하므로 단위 테스트 시 상태 초기화 필요
```

다음 라운드를 시작할 때 인계 로그를 읽고 `bash ./init.sh`를 한 번 돌리면 30초 안에 직전 중단 지점과 현재 브랜치 상태를 파악할 수 있습니다.

---

## 4. Step 3 실행 격리 구성: OS 샌드박스, Worktree, MCP 권한

애플리케이션 계층의 정규식 블랙리스트만으로는 우회를 막지 못합니다. base64로 인코딩한 셸 명령이나 임시 스크립트 한 줄이면 손쉽게 빠져나갑니다. 신뢰할 수 있는 격리는 OS 샌드박스, Git Worktree, 도구 화이트리스트까지 내려가야 합니다.

### 1. OS 수준 파일시스템 및 네트워크 샌드박스

Claude Code는 `.claude/settings.json`에서 OS 샌드박스를 직접 지원합니다. Linux / WSL2에서는 하부적으로 `bubblewrap`(`bwrap`)이 파일시스템 격리를, `socat`이 네트워크 필터링을 맡으며, macOS는 내장 `sandbox-exec`를 사용합니다. 샌드박스 없이 우회 실행되는 통로는 확실히 닫아 두는 편이 좋습니다.

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  }
}
```

세 필드의 의미는 명확합니다. `enabled`로 샌드박스를 켜고, `allowUnsandboxedCommands: false`로 차단된 명령이 호스트에서 재실행되는 경로를 막으며, `failIfUnavailable: true`로 `bwrap`이나 `socat`이 없을 때 조용히 비격리 실행으로 내려가지 않고 즉시 오류를 내고 중단하도록 강제합니다.

OpenAI Codex CLI를 병행한다면 `~/.codex/config.toml`에서 샌드박스 범위와 사람 승인 정책을 분리해 설정합니다.

```toml
# 쓰기 범위를 현재 작업 공간 디렉터리 내부로만 제한
sandbox_mode = "workspace-write"
# 샌드박스를 벗어나거나 고위험 작업을 시도할 때만 승인 요청
approval_policy = "on-request"
```

여러 브랜치 작업을 동시에 돌려야 할 때는 Git Worktree를 한 겹 더 얹어 디렉터리를 격리합니다. `claude --worktree feature-auth`(또는 수동으로 `git worktree add ../wt-auth -b feat/auth`)를 실행하면 각 Agent가 자기 작업 디렉터리만 수정하므로, 작업이 꼬여도 해당 worktree만 삭제하면 메인 브랜치에 영향을 주지 않습니다.

### 2. MCP 권한: 노출 범위와 실행 승인을 분리해 관리

MCP(Model Context Protocol) 서버를 연결했다면 권한은 두 층으로 나눠 통제해야 합니다.

- **어떤 도구를 노출할 것인가(Exposure)**: 컨텍스트에 올라오는 도구 스키마가 많을수록 토큰을 많이 소비하고 오호출 확률도 높아집니다. 현재 작업에 실제로 필요한 서버만 마운트합니다.
- **어떤 도구 호출을 허용할 것인가(Approval)**: `permissions.allow` / `deny` 또는 SDK의 `allowed_tools` 화이트리스트로 실제 실행 권한을 제어합니다.

여기서 놓치기 쉬운 함정이 하나 있습니다. MCP 도구 선언의 `readOnlyHint`는 서버 측이 스스로 붙이는 메타데이터이므로 **참고용 힌트(advisory only)**일 뿐 보안 경계가 아닙니다. 서버 구현에 버그가 있거나 암묵적 쓰기 동작이 섞여 있으면 `readOnlyHint: true`가 붙은 도구라도 외부 상태를 바꿀 수 있으므로, 자동 승인 근거로 삼아서는 안 됩니다.

권한 규칙을 설계할 때는 Claude Code의 우선순위(높은 순서대로)를 기억해 두어야 합니다.

```text
PreToolUse hooks  ──▶  deny rules  ──▶  ask rules  ──▶  permission modes  ──▶  allow rules
  (최우선 차단권)        (강제 거부)      (사용자 확인)     (plan/acceptEdits 등)   (화이트리스트 허용)
```

차단과 허용의 동작 방식은 비대칭적입니다. `PreToolUse`가 거부나 `exit 2`를 반환하면 최우선으로 차단되며(`bypassPermissions`가 켜져 있어도 막힙니다), 반대로 Hook이 `allow`를 반환하더라도 `settings.json`의 정적 `permissions.deny`는 **우회할 수 없습니다**. 두 계층이 중첩되어 함께 작동합니다.

---

## 5. Step 4 Hooks와 수정 가이드를 담은 Linter 연결

즉각적인 피드백이 없으면 Agent는 끝까지 코드를 밀어붙인 뒤 에러 투성이 결과물을 내놓기 쉽습니다. 자주 막아야 할 항목을 Hooks에 걸고 실패 원인을 바로 모델에 되먹임하면, 다음 턴에 모델 스스로 바로잡을 수 있습니다.

### 1. `.claude/settings.json`에 `PreToolUse`와 `Stop` 등록

앞의 샌드박스, 정적 거부 규칙, 그리고 두 종류의 Hook을 하나의 `.claude/settings.json`에 통합합니다. 셸 명령 실행 전에는 `PreToolUse`를 거치고, 작업 종료 직전에는 `Stop` 게이트를 통과하도록 구성합니다.

```json
{
  "sandbox": {
    "enabled": true,
    "allowUnsandboxedCommands": false,
    "failIfUnavailable": true
  },
  "permissions": {
    "deny": [
      "Read(.env)",
      "Read(.env.*)",
      "Bash(rm -rf *)",
      "Bash(git push --force*)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/pre_bash_guard.py"
          }
        ]
      }
    ],
    "Stop": [
      {
        "matcher": "",
        "hooks": [
          {
            "type": "command",
            "command": "python3 .claude/hooks/stop_quality_gate.py"
          }
        ]
      }
    ]
  }
}
```

Claude Code는 Hook을 호출할 때 `stdin`으로 `tool_name`과 `tool_input`이 담긴 JSON을 넘깁니다. 규약은 단순합니다. `exit 0`이면 통과, `exit 2`이면 강제 차단하며 스크립트가 `stderr`에 출력한 안내 문구를 모델에게 그대로 전달해 수정하도록 유도합니다.

### 2. `PreToolUse` 가드 스크립트(`.claude/hooks/pre_bash_guard.py`)

고위험 셸 명령을 차단하고, 셸 리다이렉션으로 `feature_list.json`을 덮어쓰는 실수도 함께 막습니다.

```python
#!/usr/bin/env python3
"""PreToolUse guard: block destructive shell commands and contract tampering."""
import json
import re
import sys

BLOCKED_PATTERNS = [
    (
        re.compile(r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*f\b|\brm\s+-[a-zA-Z]*f[a-zA-Z]*r\b"),
        "rm -rf 실행은 금지됩니다. git clean -n으로 사전 확인하거나 개별 임시 파일만 정확히 삭제하세요.",
    ),
    (
        re.compile(r"\bgit\s+push\b.*(?:--force|-f\b)"),
        "원격 브랜치 강제 푸시는 금지됩니다. 동기화가 필요하면 먼저 사람의 승인을 받은 뒤 진행하세요.",
    ),
    (
        re.compile(r"\bgit\s+reset\s+--hard\b"),
        "git reset --hard로 변경 사항을 일괄 폐기할 수 없습니다. git checkout -- <file>로 부분 복구하세요.",
    ),
    (
        re.compile(r"(?:>|tee\s+|sed\s+-i).*feature_list\.json"),
        "셸 명령으로 feature_list.json을 덮어쓸 수 없습니다. Edit 도구로 검증 완료된 항목의 passes 필드만 수정하세요.",
    ),
]


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError as exc:
        print(f"[guard] Hook JSON 입력을 파싱할 수 없습니다: {exc}", file=sys.stderr)
        return 2

    cmd = str(payload.get("tool_input", {}).get("command", ""))
    for pattern, remediation in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            print(f"[guard BLOCKED] 명령이 가드 규칙에 걸렸습니다: {cmd}", file=sys.stderr)
            print(f"[remediation] {remediation}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

> 참고: `rm -rf`와 `git push --force`를 `permissions.deny`와 스크립트 양쪽에 모두 둔 것은 의도적인 계층화입니다. 전자는 강제 거부를 담당하고, 후자는 차단 시 `[remediation]`으로 어떤 안전한 대안 명령을 써야 하는지 모델에 알려 줍니다. 정규식 자체는 흔한 오조작 방지용이며, 의도적인 우회 차단은 앞의 OS 샌드박스와 아래의 `Stop` 검증이 맡습니다.

### 3. `Stop` 종료 품질 게이트 스크립트(`.claude/hooks/stop_quality_gate.py`)

모델이 작업을 마치고 손을 떼기 직전에 `feature_list.json`의 JSON 구조와 필수 키가 온전한지 검사하고, 10초 이내에 끝나는 타입 체크를 함께 돌립니다. 처음에 `stop_hook_active`를 확인해 수정 실패 시 무한 루프에 빠지는 사고를 막습니다.

```python
#!/usr/bin/env python3
"""Stop hook quality gate: validate contract schema and run fast lint."""
import json
import subprocess
import sys
from pathlib import Path

REQUIRED_KEYS = {"id", "category", "description", "steps", "passes"}


def check_feature_contract(path: Path) -> str | None:
    if not path.exists():
        return "feature_list.json이 없습니다. 작업 공간 파일이 온전한지 먼저 확인하세요."
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return f"feature_list.json JSON 문법이 손상되었습니다: {exc}"
    if not isinstance(data, list) or not data:
        return "feature_list.json은 비어 있지 않은 배열이어야 합니다."
    for idx, item in enumerate(data):
        if not isinstance(item, dict) or not REQUIRED_KEYS.issubset(item):
            return f"feature_list.json {idx}번 항목에 필수 필드가 누락되었습니다: {sorted(REQUIRED_KEYS)}"
        if not isinstance(item.get("passes"), bool):
            return f"feature_list.json {idx}번 항목의 passes는 불리언 값이어야 합니다."
    return None


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except json.JSONDecodeError:
        payload = {}

    # Stop 게이트가 연속 차단되어 무한 루프에 빠지는 것을 방지
    if payload.get("stop_hook_active"):
        return 0

    err = check_feature_contract(Path("feature_list.json"))
    if err:
        print(f"[stop-gate BLOCKED] {err}", file=sys.stderr)
        return 2

    if Path("package.json").exists():
        res = subprocess.run(
            ["npm", "run", "--silent", "typecheck"],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if res.returncode != 0:
            msg = (res.stderr or res.stdout).strip()[-600:]
            print(f"[stop-gate BLOCKED] typecheck에 실패했습니다:\n{msg}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
```

두 Hook의 전체 상호작용 흐름은 다음과 같습니다.

{% mermaid %}
sequenceDiagram
    participant Agent as Coding Agent
    participant Gate as Hook Gate
    participant Env as Sandbox / Linter
    participant Repo as Git Repo

    Agent->>Gate: PreToolUse (stdin JSON)
    alt 고위험 패턴 일치
        Gate-->>Agent: exit 2 + stderr 수정 가이드
        Agent->>Agent: 안전한 명령으로 재작성 후 재시도
    else 검증 통과
        Gate->>Env: exit 0 실행 허용
        Env->>Repo: 샌드박스 내 파일 수정 / 테스트 실행
        Env-->>Agent: 실행 결과 반환
    end

    Agent->>Gate: Stop 세션 종료 시도
    Gate->>Env: JSON 목록 검증 + 빠른 Lint 실행
    alt 검증 실패
        Gate-->>Agent: exit 2 + stderr 오류 위치
        Agent->>Agent: 잔여 문제 수정
    else 전체 통과
        Gate-->>Agent: exit 0 완료 허용
    end
{% endmermaid %}

### 4. 커스텀 Linter 에러 메시지에 수정 가이드를 직접 담기

일반 linter가 `Import forbidden` 한 줄만 뱉으면 모델은 두세 번 시행착오를 거쳐야 고칩니다. OpenAI가 공유한 Codex 방식은 실용적입니다. 각 비즈니스 도메인을 6계층 단방향 의존성으로 고정합니다.

```text
Types ──▶ Config ──▶ Repo ──▶ Service ──▶ Runtime ──▶ UI
```

로깅·인증 같은 횡단 관심사는 `Providers`로 일괄 주입합니다. 역방향 참조(예: `Repo`가 `Service`를 임포트)가 감지되면 에러 메시지 자체에 수정 방법까지 함께 출력합니다.

```text
[ARCH-001] 의존성 방향 위반: src/repo/user_repo.ts가 src/service/auth.ts를 임포트했습니다
허용 순서: Types -> Config -> Repo -> Service -> Runtime -> UI
수정 가이드: 공유 타입은 src/types/로 내리거나 Providers 인터페이스를 통해 Service에 의존성을 주입하세요.
```

모델은 이 메시지를 보는 즉시 아키텍처 문서를 다시 뒤지지 않고도 대개 한 번에 수정합니다. Hook 오케스트레이션의 세부 기법은 [Hooks로 Claude Code 워크플로우 지키기](/ko/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/)와 [AGY 프로젝트 단위 초고속 품질 게이트](/ko/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)에서 더 살펴볼 수 있습니다.

---

## 6. 세팅 직후 자가 점검과 자주 밟는 3가지 함정

파일을 다 배치했다고 바로 작업을 맡기지 말고, 아래 5개 명령으로 설정이 실제로 작동하는지 먼저 검증하십시오.

```bash
# 1) feature_list.json 구조와 필수 필드 검증 (기대 종료 코드 0, 항목 수 출력)
jq -e 'select(type == "array" and all(.[]; has("id") and has("category") and has("description") and has("steps") and (.passes | type == "boolean"))) | length' feature_list.json

# 2) 고위험 명령의 PreToolUse 차단 시뮬레이션 (기대 종료 코드 2, stderr에 [guard BLOCKED] 출력)
printf '{"tool_name":"Bash","tool_input":{"command":"rm -rf build/"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 3) 안전한 명령 통과 시뮬레이션 (기대 종료 코드 0, stderr 출력 없음)
printf '{"tool_name":"Bash","tool_input":{"command":"git status --short"}}' \
  | python3 .claude/hooks/pre_bash_guard.py; echo "exit=$?"

# 4) Stop 종료 게이트 자가 점검 (기대 종료 코드 0)
printf '{"stop_hook_active":false}' \
  | python3 .claude/hooks/stop_quality_gate.py; echo "exit=$?"

# 5) 베이스라인 스모크 스크립트 및 OS 샌드박스 의존성 확인 (기대 종료 코드 0)
bash ./init.sh && ((command -v bwrap && command -v socat) || command -v sandbox-exec)
```

정상이라면 1번은 양의 정수(예: `2`)를 출력하고, 2번은 `[guard BLOCKED]`와 `[remediation]`, `exit=2`를 출력하며, 3·4번은 조용히 `exit=0`으로 끝나고, 5번은 `[init] 베이스라인 정상`과 함께 샌드박스 바이너리 경로를 보여 줍니다.

마지막으로 환경을 구축할 때 가장 자주 밟는 함정 세 가지만 짚고 마무리합니다.

- **수 분 걸리는 전체 테스트를 `Stop` Hook에 넣지 마십시오**: 모델이 손을 떼려 할 때마다 `Stop`이 실행되므로, 십수 초를 넘기거나 타임아웃이 나면 인터랙션이 멈추거나 Agent가 무한 루프에 갇힙니다. `Stop`에는 10초 안에 끝나는 계약 스키마 검증, 타입 체크, 변경 파일 Lint만 두고 전체 단위 테스트와 E2E는 명시적 인수 단계나 CI로 넘깁니다.
- **`readOnlyHint`나 프롬프트의 "DB 삭제 금지" 문구만 믿지 마십시오**: 외부 쓰기 작업, 민감 디렉터리, 프로덕션 자격 증명은 반드시 OS 샌드박스, `permissions.deny`, `PreToolUse`로 물리적으로 차단해야 합니다.
- **`AGENTS.md`를 패치 노트처럼 끝없이 덧붙이지 마십시오**: 실수가 나올 때마다 열 줄씩 추가하면 2주 만에 200줄을 넘어 핵심 제약이 희석됩니다. 기계적 검사는 linter로, 고위험 차단은 Hook으로, 긴 설명은 `docs/`로 내려 루트를 깨끗하게 유지합니다.

---

**함께 읽기**

- [Agent Harness 엔지니어링 노트 · 목차](/ko/2026/12/10/ai-tools/harness-engineering/harness-engineering-series-index/)
- [Agent Harness 사용법: 세션 인계·병렬화](/ko/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/)
- [Agent Harness 시행착오: 빅테크 교훈](/ko/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/)
