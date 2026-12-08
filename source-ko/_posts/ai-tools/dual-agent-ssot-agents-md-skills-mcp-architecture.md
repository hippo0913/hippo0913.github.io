---
title: "하나의 규칙으로 듀얼 도구 구동: AGENTS.md, Skills, MCP 크로스 도구 재사용 아키텍처"
date: 2026-12-08 14:00:00
updated: 2026-12-08 14:00:00
tags:
  - Claude Code
  - Antigravity
  - MCP 및 도구 통합
  - 컨텍스트 및 규칙
categories:
  - AI 도구 시리즈
description: "팀에서 Claude Code와 Antigravity를 함께 쓸 때 설정 표류를 어떻게 막을까요? AGENTS.md 얇은 참조, 공유 Skills, 이중 프로토콜 Hooks, CI 검증을 묶은 SSOT 아키텍처를 정리합니다."
cover: /img/ai-tools/dual-agent-ssot-cover.webp
---

팀에 **Claude Code**를 쓰는 사람도 있고 **Google Antigravity(AGY)**를 쓰는 사람도 있으며, 본인도 둘 사이를 수시로 오가는 환경이라면 2주도 지나지 않아 저장소 설정이 이중 트랙으로 썩어 들어갑니다. `CLAUDE.md`와 `AGENTS.md`가 서로 충돌하고, Hook은 두 벌로 복제되며, Skills는 한쪽만 고치고 다른 쪽을 잊어버리고, MCP 자격 증명도 여러 JSON 파일에 흩어집니다.

이전 글 [Google Antigravity (AGY) vs Claude Code 실전 선택 기준과 듀얼 도구 협업 가이드](/ko/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)에서 "언제 무엇을 쓸지"를 다뤘습니다. 이 글에서는 **단일 진실 공급원(SSOT) 재사용 아키텍처**를 바로 구현합니다. 하나의 규칙, 한 벌의 Skills, 하나의 Hook 코어, 한 장의 마스킹 MCP 템플릿만 유지하면서 두 도구를 동시에 구동하고, 30줄짜리 CI 표류 방지 스크립트까지 얹는 구성입니다.

<!-- more -->

---

## 1. 듀얼 도구 저장소의 4가지 부패 균열과 핵심 원칙

계층 분리 없이 저장소에 두 도구의 설정을 그대로 밀어 넣으면 문제는 곧장 네 군데에서 터집니다.

| 부패 지점 | 전형적인 동기화 이탈 현상 | SSOT 수렴 전략 |
| :--- | :--- | :--- |
| 규칙 계층 | `CLAUDE.md`에 적은 금지 규칙을 AGY가 못 보고, `.agents/rules/` 변경을 CC가 안 읽음 | 루트 `AGENTS.md`를 유일한 본문으로 두고, `CLAUDE.md`에는 `@AGENTS.md` 얇은 참조만 배치 |
| 스킬 계층 | 양쪽 `SKILL.md` 형식이 거의 같은데 물리 복사본을 두 개 두어 금세 갈라짐 | `ai/skills/`로 통합하고 양쪽에서 symlink 또는 CI 해시 동기화로 소비 |
| 훅 계층 | 이벤트 이름과 차단 응답 형식이 달라 정규식 하나를 추가할 때마다 두 스크립트를 수정 | 비즈니스 규칙은 `guard_core.py`로 모으고 양쪽은 `--protocol claude/agy` 얇은 진입점만 연결 |
| MCP 계층 | 평문 자격 증명이 JSON에 흩어지고 멀티 세션 병렬 실행 시 Docker/Chrome 프로세스 중복 기동 | 저장소에는 마스킹 템플릿만 두고 키는 `~/.env.secrets`(`0600`)에 격리, 무거운 서비스는 지연 로딩 프록시 연결 |

전체 설계의 원칙은 단 하나입니다. **비즈니스 로직은 단일 원천으로, 프로토콜 차이는 얇은 어댑터로**(Core Once, Thin Adapters Everywhere).

---

## 2. SSOT 디렉터리 토폴로지: 핵심 자산과 얇은 어댑터 분리

먼저 물리 디렉터리를 깔끔하게 나눕니다. 사람이 실제로 유지보수해야 할 모든 자산은 공유 계층에 모으고, 두 도구 디렉터리에는 극도로 얇은 프로토콜 진입점만 남깁니다.

{% mermaid %}
flowchart LR
    subgraph SSOT["공유 코어 (Git)"]
        R["AGENTS.md"]
        S["ai/skills/"]
        H["guard_core.py"]
        M["servers.template.json"]
    end

    subgraph CC["Claude Code 어댑터"]
        C1["CLAUDE.md (@AGENTS.md)"]
        C2[".claude/settings.json"]
        C3[".claude/skills -> ai/skills"]
        C4[".mcp.json"]
    end

    subgraph AGY["Antigravity 어댑터"]
        A1[".agents/skills -> ai/skills"]
        A2[".agents/hooks.json"]
        A3[".agents/plugins/*/mcp_config.json"]
    end

    R --> C1
    S --> C3
    S --> A1
    H --> C2
    H --> A2
    M --> C4
    M --> A3
{% endmermaid %}

저장소 루트에 적용한 디렉터리 트리는 간결해서 비즈니스 코드 영역을 어지럽히지 않습니다.

```text
repo-root/
├── AGENTS.md                        # 유일한 공유 규칙 본문(10~16KB 이내 유지)
├── CLAUDE.md                        # 얇은 래퍼: @AGENTS.md + CC 전용 제약
├── .mcp.json                        # Claude Code 프로젝트 단위 MCP 선언
├── .claude/
│   ├── settings.json                # 권한 허용 목록 + Hooks (--protocol claude)
│   └── skills -> ../ai/skills       # 통합 스킬 디렉터리를 가리키는 심볼릭 링크
├── .agents/
│   ├── hooks.json                   # Hooks (--protocol agy)
│   ├── plugins/
│   │   └── repo-tools/
│   │       └── mcp_config.json      # AGY 프로젝트 단위 MCP 선언(플러그인 디렉터리에 배치)
│   └── skills -> ../ai/skills       # 통합 스킬 디렉터리를 가리키는 심볼릭 링크
├── ai/
│   ├── skills/                      # 통합 SKILL.md 및 동반 검증 스크립트
│   └── mcp/
│       └── servers.template.json    # 마스킹된 MCP 템플릿(평문 비밀 키 절대 금지)
└── scripts/
    └── agent-hooks/
        ├── guard_core.py            # 유일한 방어 코어(명령 차단/비밀 스캔)
        └── check_ssot_drift.py      # CI 표류 및 예산 검증 스크립트
```

---

## 3. 규칙 계층: `AGENTS.md`를 본문으로, `CLAUDE.md`를 얇은 참조로

규칙 계층에서 가장 피해야 할 두 가지는 중복 작성과 과도한 비대화입니다.

Antigravity는 디렉터리 트리를 거슬러 올라가며 `AGENTS.md`를 기본 탐색하며, 단일 파일과 전체 바이트 예산에 상한을 둡니다([Rules: AGENTS.md / GEMINI.md 계층적 탐색과 컨텍스트 예산](/ko/2026/11/28/antigravity/05-rules-agents-md-and-budget/) 참고). Claude Code는 `CLAUDE.md`를 기본 로드하면서 본문에 `@path/to/file` 문법으로 외부 Markdown을 직접 포함할 수 있습니다([공식 문서 정독: Claude가 프로젝트를 기억하는 방식](/ko/2026/03/22/ai-tools/official-docs/memory/) 참고).

이 교집합을 활용하면 복사 0건으로 규칙을 공유할 수 있습니다. 먼저 빌드 명령어, 코딩 금지선, 커밋 규칙, 디렉터리 안내를 모두 루트 `AGENTS.md`에 모아 **150줄 / 10KB 이내**로 압축한 뒤, `CLAUDE.md`는 5~10줄짜리 얇은 진입점으로만 남깁니다.

```markdown
# Claude Code 프로젝트 규칙

@AGENTS.md

## Claude Code 전용 지침
- 병렬 수정을 수행하는 Subagents는 동일한 락 파일이나 설정 파일을 함께 건드리지 않습니다.
- 컨텍스트 사용량이 70%를 넘기 전에 검증된 파일 요약과 함께 `/compact`를 실행합니다.
```

{% note info %}
개발자 모드가 꺼진 Windows 머신이 팀에 포함되어 symlink 사용이 불편한 경우에도 해결은 간단합니다. `AGENTS.md` + `@AGENTS.md`는 순수 텍스트 참조라 모든 플랫폼에서 그대로 동작하며, `skills/` 디렉터리는 심볼릭 링크 대신 15줄짜리 동기화 스크립트를 두고 CI에서 `.claude/skills/`와 `.agents/skills/`의 파일 해시가 `ai/skills/`와 일치하는지 검증하면 됩니다.
{% endnote %}

---

## 4. Skills 계층: `SKILL.md` 하나로 양쪽 점진적 로딩 호환

양쪽의 Skills는 모두 **점진적 공개(Progressive Disclosure)** 방식을 따릅니다. 세션 기동 시에는 짧은 `name`과 `description`만 로드하고, 실제 시나리오가 일치할 때만 전체 `SKILL.md` 본문과 스크립트를 읽어 들입니다.

하나의 스킬 패키지가 양쪽에서 안정적으로 트리거되도록 만들려면 `SKILL.md` 작성 시 아래 세 가지 호환 규약만 지키면 됩니다.

| 항목 | 크로스 도구 호환 작성법 | 주의사항 |
| :--- | :--- | :--- |
| Front Matter | 공통 필드인 `name`과 `description`에만 의존 | 한쪽 도구에서만 인식하는 고급 옵션을 필수 전제로 넣지 않기 |
| 단계 지침 | 의도 + CLI 명령어로 동작 서술(예: `npm run build` 실행) | 특정 도구 전용 내부 툴 이름을 하드코딩하지 않고 매핑을 Agent에 위임 |
| 결정론적 검증 | 복잡한 집계·검사는 같은 디렉터리의 `scripts/*.py` 또는 `*.mjs`로 캡슐화 | 자연어만으로 모델이 수십 개 파일을 눈으로 다 세어 주길 기대하지 않기 |

양쪽 메커니즘의 세부 차이는 [Skills: SKILL.md 점진적 로딩과 커스텀 런북 패키지](/ko/2026/11/28/antigravity/06-skills-progressive-disclosure-and-runbooks/)와 [공식 문서 정독: Agent Skills(스킬 확장)](/ko/2026/03/21/ai-tools/official-docs/skills/)에서 대조해 볼 수 있습니다.

---

## 5. Hooks 계층: 단일 코어 + `--protocol` 이중 프로토콜 시퀀스 흐름

Hooks는 중복 코드가 가장 쉽게 쌓이는 계층입니다. **프로토콜 언패킹/패킹**과 **비즈니스 판정**을 분리하면 런타임에서 두 도구와의 실제 상호작용은 아래처럼 매우 깔끔해집니다.

{% mermaid %}
sequenceDiagram
    participant CC as Claude Code
    participant AGY as Antigravity
    participant G as guard_core.py

    CC->>G: stdin JSON (--protocol claude)
    Note over G: 통합 command 추출 + 정규식/AST 검증
    G-->>CC: exit 2 + stderr 차단 사유

    AGY->>G: stdin protojson (--protocol agy)
    Note over G: 동일한 규칙 엔진 재사용
    G-->>AGY: exit 0 + stdout {"decision":"allow|deny"}
{% endmermaid %}

아래는 바로 가져다 필요에 맞게 다듬어 쓸 수 있는 이중 프로토콜 방어선 뼈대(`scripts/agent-hooks/guard_core.py`)입니다.

```python
#!/usr/bin/env python3
"""Claude Code와 Antigravity를 동시에 지원하는 이중 프로토콜 명령어 가드."""
import argparse
import json
import re
import sys

BLOCKED_PATTERNS = [
    (re.compile(r"\bgit\s+push\s+.*--force\b"), "저장소 가드 정책에 따라 force push는 차단됩니다."),
    (re.compile(r"\brm\s+-rf\s+/(?:\s|$)"), "루트 디렉터리 재귀 삭제는 엄격히 금지됩니다."),
    (re.compile(r"\b(?:cat|less|head|tail)\s+.*\.env\.secrets\b"), "비밀 보관소 파일 직접 열람은 차단됩니다."),
]


def extract_command(payload: dict, protocol: str) -> str:
    """Claude Code와 AGY 페이로드의 명령어 필드를 단일 형식으로 정규화합니다."""
    if protocol == "claude":
        tool_input = payload.get("tool_input") or {}
        return str(tool_input.get("command") or "")
    # AGY PreToolUse protojson은 toolCall.args.CommandLine 아래에 명령어를 담아 전달
    tool_call = payload.get("toolCall") or {}
    args_obj = tool_call.get("args") or {}
    return str(args_obj.get("CommandLine") or args_obj.get("command") or "")


def evaluate_command(cmd: str) -> str | None:
    """정책 위반 시 차단 사유를 반환하고, 정상이면 None을 반환합니다."""
    for pattern, reason in BLOCKED_PATTERNS:
        if pattern.search(cmd):
            return reason
    return None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--protocol", choices=["claude", "agy"], required=True)
    args = parser.parse_args()

    raw = sys.stdin.read().strip()
    if not raw:
        if args.protocol == "agy":
            print(json.dumps({"decision": "allow"}))
        return 0
    payload = json.loads(raw)
    cmd = extract_command(payload, args.protocol)
    reason = evaluate_command(cmd)
    if not reason:
        if args.protocol == "agy":
            print(json.dumps({"decision": "allow"}))
        return 0

    if args.protocol == "claude":
        # Claude Code: exit 2로 실행을 차단하고 stderr 메시지를 모델에 피드백
        print(f"[repo-guard] {reason}", file=sys.stderr)
        return 2

    # Antigravity: stdout으로 구조화된 JSON deny 응답 반환
    print(json.dumps({"decision": "deny", "reason": f"[repo-guard] {reason}"}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

연동 시 양쪽에는 얇은 전달 진입점 한 줄만 두면 됩니다(작업 디렉터리 차이에 특히 주의하세요).
- `.claude/settings.json`: `python3 -B "$CLAUDE_PROJECT_DIR/scripts/agent-hooks/guard_core.py" --protocol claude`
- `.agents/hooks.json`: `python3 -B ../scripts/agent-hooks/guard_core.py --protocol agy` (AGY가 프로젝트 단위 Hook을 실행할 때의 CWD는 `.agents/` 디렉터리)

이제부터 방어 규칙을 추가하거나 수정할 때 파일 하나만 고치면 양쪽 도구에 즉시 동시 반영됩니다. 더 정교한 AST/heredoc 우회 차단과 `<1s` 증분 `Stop` 게이트 구현은 [프로젝트 단위 `.agent/` 격리, 듀얼 프로토콜 Hooks 및 읽기 전용 DB/Redis 플러그인 실전](/ko/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/)과 [단일 머신 설정에서 멀티 머신 엔지니어링으로: 프로젝트 단위 초고속 품질 게이트, 3-플러그인 분리 및 온디맨드 제어 실전](/ko/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/)을 참고하세요.

---

## 6. MCP 격리와 30줄 CI 표류 방지 게이트

MCP 측에서는 세 가지 선을 지키는 데 집중하면 됩니다. 저장소에는 마스킹 템플릿(`ai/mcp/servers.template.json`)만 두고 모든 토큰은 환경 변수 플레이스홀더로 처리합니다. 로컬의 실제 키는 `~/.env.secrets`(`chmod 600`)로 통합해 wrapper가 필요한 프로세스에만 선별 주입합니다. Chrome DevTools나 Jira 같은 무거운 서비스는 앞단에 지연 로딩 stdio 프록시를 두어 세션 시작만으로 컨테이너나 브라우저가 뜨지 않도록 막습니다.

양쪽의 프로젝트 단위 MCP 경로 차이도 반드시 짚고 넘어가야 합니다. Claude Code는 루트의 `.mcp.json`을 읽는 반면, Antigravity의 프로젝트 단위 MCP는 `.agents/plugins/<plugin>/mcp_config.json`에 위치합니다(전역은 `~/.gemini/config/mcp_config.json`, 자세한 내용은 [MCP와 MCP Apps: 외부 도구 연동 및 ui:// 임베디드 인터페이스](/ko/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/) 참고).

아키텍처를 세운 뒤 아래 30줄짜리 `scripts/agent-hooks/check_ssot_drift.py`를 PR 검사나 pre-commit에 걸어 두면 규칙 표류와 비밀 키 오커밋을 기계적인 빨간불로 원천 봉쇄할 수 있습니다.

```python
#!/usr/bin/env python3
"""Claude Code와 Antigravity 설정 전반의 SSOT 불변식을 검증합니다."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
errors: list[str] = []

agents_md = ROOT / "AGENTS.md"
claude_md = ROOT / "CLAUDE.md"

# 1. AGENTS.md가 존재하고 크로스 도구 안전 컨텍스트 예산(16 KB) 이내인지 확인
if not agents_md.is_file():
    errors.append("Missing root AGENTS.md")
elif agents_md.stat().st_size > 16 * 1024:
    errors.append(f"AGENTS.md exceeds 16KB budget ({agents_md.stat().st_size} bytes)")

# 2. CLAUDE.md가 @AGENTS.md를 참조하는 얇은 래퍼 상태를 유지하는지 확인
if claude_md.is_file():
    cc_text = claude_md.read_text(encoding="utf-8")
    if "@AGENTS.md" not in cc_text:
        errors.append("CLAUDE.md does not include @AGENTS.md reference")
    if len(cc_text.encode("utf-8")) > 4 * 1024:
        errors.append("CLAUDE.md is too large; move shared rules into AGENTS.md")

# 3. 커밋된 MCP/설정 파일에 하드코딩된 비밀 토큰이 유출되지 않았는지 검사
SECRET_RE = re.compile(r"(?:sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,})")
scan_targets = [
    ROOT / ".mcp.json",
    ROOT / ".claude/settings.json",
    ROOT / ".agents/hooks.json",
    *ROOT.glob(".agents/plugins/*/mcp_config.json"),
]
for p in scan_targets:
    if p.is_file() and SECRET_RE.search(p.read_text(encoding="utf-8")):
        errors.append(f"Potential hardcoded secret detected in {p.relative_to(ROOT)}")

if errors:
    print("SSOT drift check FAILED:\n - " + "\n - ".join(errors), file=sys.stderr)
    sys.exit(1)
print("SSOT drift check PASSED.")
```

---

## 7. 적용 경계: 어떤 상황에서는 이 아키텍처를 **쓰지 말아야** 할까?

모든 추상화에는 유지보수 비용이 따릅니다. 아래 세 가지 경우라면 단일 도구의 네이티브 설정을 그대로 쓰는 편이 훨씬 가볍습니다.

1. 개인 임시 데모이거나 단일 도구만 사용하는 저장소: `ai/` 계층과 프로토콜 어댑터를 한 겹 더 얹는 것은 과잉 설계입니다. `AGENTS.md`나 `CLAUDE.md` 하나면 충분합니다.
2. 한쪽 도구의 전용 기능에 깊게 의존하는 경우(예: AGY의 `ui://` MCP Apps나 Claude Code 전용 플러그인 프로토콜): "통합"을 명분으로 고유 기능을 최소 공통 분모로 깎아내리지 말고, 전용 설정은 각 도구의 디렉터리에 그대로 두세요.
3. CI가 아직 연결되지 않았고 규칙 변경을 리뷰하는 담당자도 없는 초기 저장소: `check_ssot_drift.py`라는 안전망 없이 디렉터리만 늘리면 신규 합류자의 진입 비용만 커집니다.

---

## 요약: 15분 마이그레이션 적용 순서

팀에 실제로 두 도구가 공존하고 있다면 아래 5단계 순서대로 적용하는 것이 가장 안정적입니다.

1. 공통 엔지니어링 금지선을 루트 `AGENTS.md`(10~16KB 이내)로 정리하고, `CLAUDE.md`를 `@AGENTS.md` 얇은 참조로 전환합니다.
2. 재사용 가능한 워크플로우를 `ai/skills/`로 옮기고 양쪽 도구가 symlink 또는 동기화 검증 스크립트로 공용 소비하게 만듭니다.
3. 실수 방지와 증분 게이트 로직을 `scripts/agent-hooks/guard_core.py`로 추출하고, 양쪽 설정은 `--protocol` 얇은 전달만 수행합니다.
4. 저장소에는 마스킹된 MCP 선언만 남기고 로컬 키는 `~/.env.secrets`(`0600`)에 통합하며, 무거운 서비스는 지연 로딩 프록시에 연결합니다.
5. `check_ssot_drift.py`를 PR 게이트에 연결해 병합 전 규칙 비대화와 자격 증명 유출을 자동으로 차단합니다.

연계 읽을거리:
- 선택 기준과 협업 전략: [Google Antigravity (AGY) vs Claude Code 실전 선택 기준과 듀얼 도구 협업 가이드](/ko/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- 양쪽 트러블슈팅 빠른 참조: [Claude Code 핵심 트러블슈팅 FAQ](/ko/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/) ｜ [Google Antigravity (AGY) 핵심 실전 FAQ](/ko/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 머신 간 원클릭 동기화: [로컬 AGY 환경 백업, 크로스 플랫폼 전환 및 새 머신 원클릭 초기화 실전](/ko/2026/11/28/antigravity/adv-04-backup-cross-platform-and-bootstrap/)
