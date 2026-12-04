---
title: Python SDK 확장 개발과 Claude Code 완벽 마이그레이션 비교
date: 2026-11-28 20:00:00
updated: 2026-11-28 20:00:00
tags:
  - Antigravity
  - Gemini
  - 엔지니어링 실전
categories:
  - Antigravity 실전
series: antigravity
series_index: 15
description: google-antigravity Python SDK의 비동기 컨텍스트 관리, CapabilitiesConfig 권한 스위치, thoughts/tool_calls 스트리밍 구독 방식을 분석하고, Claude Code·Cursor·Codex·Gemini CLI에서 AGY로 매끄럽게 마이그레이션하는 실전 체크리스트를 제공합니다.
cover: /img/antigravity/15-sdk-migration-cover.webp
---

앞선 14편을 통해 Antigravity(AGY)를 CLI 도구이자 팀 플랫폼으로 활용하는 핵심 기능을 대부분 살펴보았습니다. 시리즈의 마지막 편인 이번 글에서는 실무에서 곧바로 마주치는 두 가지 현실적인 과제를 다룹니다. 첫째는 셸 스크립트의 `agy -p`만으로 부족해 Agent를 Python 서비스나 자동화 평가 스위트(evaluation suite)에 직접 임베딩해야 할 때 공식 Python SDK를 어떻게 작성할 것인가입니다. 둘째는 이미 Claude Code, Cursor, Codex, Gemini CLI에 쌓아 둔 MCP, Skills, Subagents, 규칙 파일들을 기존 환경에 어떤 흔적도 남기지 않고 언제든 롤백할 수 있는 방식으로 한 번에 마이그레이션하는 방법입니다.

두 주제 모두 공식 `sdk.md` 레퍼런스 문서와 내장 `migrate-agent-settings` 스킬을 기준으로 항목별로 검증을 마쳤습니다. 아래에서 핵심 실전 패턴과 빠지기 쉬운 경계 조건을 바로 정리합니다.

<!-- more -->

## 1. 언제 `agy -p` 대신 Python SDK를 사용해야 하는가

02편에서 비대화형 모드인 `agy -p --output-format stream-json`을 다루었습니다. 평소 GitHub Actions에 자동 리뷰 단계를 한 줄 추가하거나 셸 파이프라인에서 텍스트를 가공하는 정도라면 CLI만으로 충분하며 굳이 Python 의존성을 끌어들일 필요가 없습니다.

반면 다음과 같은 시나리오에 들어서면 `google-antigravity` Python SDK로 전환하는 편이 훨씬 깔끔하고 다루기 쉽습니다.

| 비교 항목 | `agy -p --output-format stream-json` | `google-antigravity` Python SDK |
| --- | --- | --- |
| 대표적인 활용처 | 셸 파이프라인, CI 단일 단계 명령어, 간단한 스크립트 | Python 서비스 임베딩, 자동화 테스트 및 평가 프레임워크 |
| 이벤트 소비 방식 | stdout의 JSONL 텍스트 스트림을 직접 파싱 | 본문 스트림, `thoughts`, 강타입 `tool_calls`를 직접 이터레이션 |
| 정책 및 권한 제어 | 전역 설정, 저장소 설정, CLI 플래그에 의존 | 코드에서 `LocalAgentConfig`와 `CapabilitiesConfig`로 선언 |
| 인터랙션 재사용 | 단일 턴 헤드리스 호출 또는 `--resume`으로 이어서 실행 | `run_interactive_loop` 두 줄로 커스텀 터미널 어시스턴트 실행 |

한 문장으로 기준을 정리하면 이렇습니다. 외부 오케스트레이션에는 `agy -p`를 쓰고, 기존 Python 비즈니스 코드나 `pytest` 단언(assertion), 비동기 로깅 시스템과 직접 맞물려야 할 때는 Python SDK를 선택합니다.

![google-antigravity Python SDK 실행 아키텍처와 Claude Code 등 4개 생태계 마이그레이션 매핑](/img/antigravity/15-sdk-migration-map.webp)

## 2. `google-antigravity` Python SDK 실전 분석

### 2.1 설치: 반드시 PyPI wheel을 사용하고 소스 코드를 복사하지 말 것

공식 SDK 저장소는 GitHub의 `google-antigravity/antigravity-sdk-python`에 있으며 설치 명령어는 매우 간단합니다.

```bash
pip install google-antigravity
```

{% note warning %}
**설치 시 필수 주의사항**: 번거로움을 줄이겠다고 소스 저장소에서 `.py` 파일만 프로젝트로 직접 복사해 실행해서는 안 됩니다. SDK는 사전 컴파일된 런타임 바이너리에 의존하며, 이 바이너리는 PyPI의 플랫폼별 wheel(platform-specific wheel) 패키지에만 포함되어 배포됩니다. 반드시 `pip install google-antigravity`로 설치해야 현재 OS와 아키텍처에 맞는 런타임 바이너리를 정상적으로 받을 수 있습니다.
{% endnote %}

### 2.2 핵심 객체와 '기본 읽기 전용' 보안 설계

SDK 진입점은 매우 절제된 구조를 취하며 핵심 클래스는 `Agent`, `LocalAgentConfig`, `CapabilitiesConfig` 세 가지뿐입니다.

- `Agent(config)`는 비동기 컨텍스트 매니저로, `async with Agent(config) as agent:` 구문으로 시작하고 해제합니다. 내부 런타임 바이너리 탐색, 도구 조립, Hook 등록, 기본 정책 로딩을 모두 자동으로 처리하며 블록을 빠져나갈 때 리소스를 깔끔하게 정리합니다.
- `LocalAgentConfig(system_instructions=..., capabilities=...)`는 시스템 프롬프트와 권한 경계를 선언합니다. 이 설정은 **기본적으로 읽기 전용 모드**(read-only by default)로 시작하므로 `capabilities`를 넘기지 않으면 모델은 읽기만 수행하고 아무것도 수정할 수 없습니다. 명시적으로 `capabilities=CapabilitiesConfig()`를 전달해야만 `edit_file`, `run_command` 같은 파일 쓰기 및 명령 실행 기능이 열립니다.

먼저 초기화와 본문 스트리밍 출력을 검증하는 최소 읽기/쓰기 예제부터 살펴보겠습니다.

```python
import asyncio
import sys
from google.antigravity import Agent, LocalAgentConfig, CapabilitiesConfig


async def main() -> None:
    # 기본값은 읽기 전용. CapabilitiesConfig()를 명시적으로 전달해야 edit_file / run_command 등 쓰기 도구 활성화
    config = LocalAgentConfig(
        system_instructions="You are an expert assistant for codebase navigation.",
        capabilities=CapabilitiesConfig(),
    )

    async with Agent(config) as agent:
        # agent.chat()은 즉시 응답 객체를 반환하며 현재 코루틴을 블로킹하지 않음
        response = await agent.chat("Write a short python script to list files.")

        async for token in response:
            sys.stdout.write(token)
            sys.stdout.flush()
        print()


if __name__ == "__main__":
    asyncio.run(main())
```

### 2.3 3대 스트리밍 채널과 CI 비동기 감사 스크립트

`await agent.chat(...)`가 반환하는 `response` 객체는 세 개의 비동기 스트림을 동시에 노출하므로 실무에서 모니터링과 테스트 단언을 작성하기에 매우 유리합니다.

1. **본문 토큰 스트림**: `async for token in response:` 구문으로 최종 응답 텍스트를 청크 단위로 받아옵니다.
2. **사고 과정 스트림**: `async for thought in response.thoughts:` 구문으로 모델의 추론 델타(delta)를 실시간 구독합니다. 최종 본문 출력을 오염시키지 않고 평가 로그나 프론트엔드 디버그 패널에만 따로 기록할 수 있습니다.
3. **강타입 도구 호출 스트림**: `async for call in response.tool_calls:` 구문으로 강타입 도구 호출 이벤트를 실시간으로 수신해 `call.name`과 `call.args`를 바로 읽을 수 있습니다.

아래는 곧바로 CI 점검이나 평가 스크립트로 응용할 수 있는 전체 예제입니다. 일부러 `capabilities`를 전달하지 않아 Agent를 기본 읽기 전용 모드로 고정한 뒤, `asyncio.gather`로 본문·사고 과정·도구 호출 스트림을 동시에 소비하고 마지막에 쓰기 도구가 한 번도 호출되지 않았는지 단언으로 검증합니다.

```python
import asyncio
import json
import sys
from pathlib import Path
from google.antigravity import Agent, LocalAgentConfig


async def stream_answer(response) -> str:
    chunks: list[str] = []
    async for token in response:
        sys.stdout.write(token)
        sys.stdout.flush()
        chunks.append(token)
    print()
    return "".join(chunks)


async def collect_thoughts(response) -> list[str]:
    thoughts: list[str] = []
    async for thought in response.thoughts:
        thoughts.append(str(thought))
    return thoughts


async def audit_tool_calls(response) -> list[dict]:
    records: list[dict] = []
    async for call in response.tool_calls:
        print(f"[ToolCall] {call.name} args={call.args}", file=sys.stderr)
        records.append({"name": call.name, "args": call.args})
    return records


async def run_ci_audit() -> None:
    # capabilities 미전달: 기본 읽기 전용 모드 강제 유지
    config = LocalAgentConfig(
        system_instructions=(
            "당신은 CI 보안 점검 어시스턴트입니다. 저장소 설정만 읽고 리스크 목록을 출력하며, 파일 수정은 절대 금지합니다."
        ),
    )

    async with Agent(config) as agent:
        response = await agent.chat(
            "현재 저장소의 CI 설정과 스크립트를 점검하여 과도한 권한이나 자격 증명 유출 위험이 있는 위치를 나열하세요."
        )
        answer, thoughts, tool_calls = await asyncio.gather(
            stream_answer(response),
            collect_thoughts(response),
            audit_tool_calls(response),
        )

    # 평가 및 추적을 위해 감사 추적 로그 영구 저장
    Path("audit-trace.json").write_text(
        json.dumps(
            {
                "answer_length": len(answer),
                "thought_chunks": len(thoughts),
                "tool_calls": tool_calls,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    # 테스트 스위트에서 강타입 tool_calls에 대해 직접 어서션 수행
    write_tools = {"edit_file", "write_file", "run_command"}
    violated = [c["name"] for c in tool_calls if c["name"] in write_tools]
    assert not violated, f"읽기 전용 점검 중 예기치 않은 쓰기 도구가 호출됨: {violated}"


if __name__ == "__main__":
    asyncio.run(run_ci_audit())
```

### 2.4 코드 두 줄로 커스텀 대화형 터미널 띄우기

무인 배치 실행이 아니라 고정된 시스템 프롬프트와 권한 집합을 갖춘 사내 팀용 CLI 어시스턴트를 패키징하는 것이 목표라면 `input()` 루프를 직접 구현할 필요가 없습니다. SDK에 내장된 `run_interactive_loop`를 그대로 재사용하면 됩니다.

```python
import asyncio
from google.antigravity import Agent, LocalAgentConfig, CapabilitiesConfig
from google.antigravity.utils.interactive import run_interactive_loop


async def main() -> None:
    config = LocalAgentConfig(
        system_instructions="당신은 이 저장소의 배포 온콜 어시스턴트입니다. 모든 변경 전에 먼저 영향 범위를 요약하세요.",
        capabilities=CapabilitiesConfig(),
    )
    async with Agent(config) as agent:
        await run_interactive_loop(agent)


if __name__ == "__main__":
    asyncio.run(main())
```

이 코드를 실행하면 별도의 상태 관리 로직을 직접 작성하지 않고도 곧바로 쓸 수 있는 멀티턴 대화형 터미널이 완성됩니다.

![Python SDK의 thoughts/tool_calls 스트리밍 소비 및 가역적 마이그레이션 플러그인 실전 요약](/img/antigravity/15-sdk-stream-demo.webp)

## 3. Claude Code / Cursor / Codex / Gemini CLI에서 매끄럽게 마이그레이션하기

기존 파워 유저들이 AGY 도입을 망설이는 가장 큰 이유는 이미 Claude Code나 Cursor에 공들여 구축해 둔 MCP, 명령어, 서브에이전트, 규칙 파일이 한가득 쌓여 있기 때문입니다. 처음부터 다시 설정하자니 손이 많이 가고, 섣불리 옮겼다가 기존 도구 환경까지 망가질까 걱정되기 마련입니다.

### 3.1 공식 권장 전략: 가역적 단일 플러그인 4단계 마이그레이션

AGY에는 `migrate-agent-settings` 스킬이 내장되어 있어 대화창에 "로컬의 Claude Code / Cursor / Codex 설정을 Antigravity로 마이그레이션해 달라"고 요청하기만 하면 바로 실행됩니다. 설계 철학은 매우 보수적이고 안정적입니다. 핵심 원칙은 단 하나, **가져온 모든 자산을 하나의 독립된 플러그인 디렉터리**(기본 권장 경로: `~/.gemini/config/plugins/migrated-settings/`)에 모아 두고 기존 도구의 파일은 단 하나도 건드리지 않는 것입니다.

전체 절차는 반드시 다음 4단계로 진행됩니다.

1. **Discover(읽기 전용 전수 조사)**: 로컬의 4개 생태계 설정 경로를 스캔하고 `~/.gemini/config/`에 이미 등록된 AGY MCP, Skills, 플러그인, 현재 로드된 규칙과 대조합니다(예: `~/.gemini/GEMINI.md`가 이미 활성화되어 있다면 중복 주입을 막기 위해 자동으로 건너뜁니다).
2. **Confirm(계획 확인)**: 출처별로 항목 수와 이름을 묶어 요약하고 건너뛸 항목을 안내합니다. 이때 대화창에 토큰이나 API 키 평문은 절대 출력하지 않습니다. **사용자의 명시적 승인 전까지는 디스크에 아무것도 쓰지 않으며**, 현재 워크스페이스의 `.mcp.json`이나 `.cursor/rules/`가 발견되면 "전역 플러그인에 넣으면 모든 워크스페이스에 적용된다"는 점을 미리 고지해 포함 여부를 결정할 수 있게 해 줍니다.
3. **Write(단일 플러그인 기록)**: `plugin.json`(`name`, `displayName`, `version`, `description` 네 가지 유효 필드만 유지), `mcp_config.json`, `skills/`, `agents/`, `rules/`를 생성합니다.
4. **Hand back(검증 및 인계)**: `plugin.json`과 `mcp_config.json`을 다시 읽어 정상적인 JSON으로 파싱되는지 검증한 뒤 플러그인 관리 페이지 링크인 `customization://migrated-settings`를 안내합니다.

이 방식의 가장 큰 장점은 **완벽한 가역성**입니다. 비교 테스트나 롤백이 필요할 때 플러그인 페이지에서 비활성화하거나 `~/.gemini/config/plugins/migrated-settings/` 디렉터리 하나만 삭제하면 순식간에 깨끗한 초기 상태로 돌아가며, 기존 Claude Code나 Cursor 환경은 전혀 손상되지 않습니다.

{% mermaid %}
flowchart TD
    A["Step 1: 기존 도구 자산 읽기 전용 스캔<br/>Claude Code / Codex / Cursor / Gemini CLI"] --> B{"Step 2: 자산 유형별 분류"}
    B -->|"MCP / Skills / Commands<br/>Subagents / Rules"| C["Step 3: 가역적 단일 플러그인 기록<br/>~/.gemini/config/plugins/migrated-settings/"]
    B -->|"Claude plugins/<br/>Gemini extensions/"| D["네이티브 명령어로 직접 가져오기<br/>agy plugin import claude / gemini"]
    B -->|"Hooks / Permissions<br/>Cursor DB 규칙 / 구형 SSE"| E["새 규격에 맞춰 수동 처리<br/>규칙 재작성 또는 mcp-remote 브리지"]
    C --> F["Step 4: JSON 유효성 검증<br/>customization://migrated-settings 인계"]
    F --> G{"MCP variables가 선언되었는가?"}
    G -->|"예: 플러그인 기본 비활성화"| H["플러그인 페이지에서 변수 입력 후 수동 활성화"]
    G -->|"아니오: 자동 로드"| I["다음 대화 턴부터 즉시 적용"]
{% endmermaid %}

### 3.2 4개 생태계 설정 파일 매핑 총정리

직접 대조하거나 수동으로 정리하고 싶다면 아래 4열 표가 `migrate-agent-settings`가 스캔하는 전체 경로에 해당합니다.

| 원본 도구 | MCP 설정 위치 | Skills / Commands / Subagents | Rules / 지침 파일 |
| --- | --- | --- | --- |
| Claude Code | `~/.claude.json`(최상위 `mcpServers`), `<workspace>/.mcp.json` | `~/.claude/skills/*/SKILL.md`, `~/.claude/commands/*.md`, `~/.claude/agents/*.md` | `~/.claude/CLAUDE.md` |
| Codex | `~/.codex/config.toml`의 `[mcp_servers.<name>]` | `~/.codex/skills/*/SKILL.md`, `~/.codex/prompts/*.md` | `~/.codex/AGENTS.md` |
| Cursor | `~/.cursor/mcp.json`, `<workspace>/.cursor/mcp.json` | — | `<workspace>/.cursor/rules/*.mdc` |
| Gemini CLI | `~/.gemini/settings.json`의 `mcpServers` | `~/.gemini/commands/**/*.toml` | `~/.gemini/GEMINI.md` |

### 3.3 마이그레이션 시 가장 자주 빠지는 5가지 변환 규칙

자동 마이그레이션을 마쳤거나 수동으로 옮길 때 "바로 정상 동작하는가"를 가르는 핵심은 아래 5가지 세부 차이점입니다.

#### 1. Claude Code Subagent 도구명 재매핑 및 필수 필드

Claude Code의 `~/.claude/agents/*.md`를 플러그인의 `agents/<name>.md`로 옮길 때 본문은 시스템 프롬프트로 그대로 유지하지만, YAML frontmatter는 네 군데를 반드시 고쳐야 합니다.

- **역할 명시**: 메인 Agent로 오인되지 않도록 `subagent: true`와 `mainAgent: false`를 명시합니다.
- **도구 목록 명시**: AGY에서는 `tools`를 생략하면 최소한의 읽기 전용 기본 집합만 부여됩니다. 따라서 기존 Claude agent에 `tools`가 빠져 있었다면(전체 허용 의미) 마이그레이션 시 `[read_file, edit_file, write_file, run_command, manage_task, search_web]`을 명시적으로 채워 넣어야 합니다.
- **규격에 맞춘 도구명 변환**: `Read`, `Glob`, `Grep`은 모두 `read_file`로, `Edit`, `MultiEdit`는 `edit_file`로, `Write`는 `write_file`로, `Bash`는 `run_command`와 `manage_task`로, `WebSearch`, `WebFetch`는 `search_web`으로 매핑합니다. 대응 항목이 없는 권한은 삭제하고 내역을 기록해 둡니다.
- **전용 필드 제거 및 이름 충돌 방지**: `model`과 `color` 필드는 제거합니다. 이름이 내장 또는 기존 Agent(`self`, `browser`, `research`, `deepagent`, `review-agent`)와 겹치면 `claude-reviewer`처럼 출처 접두사를 붙입니다.

#### 2. Slash Commands / Prompts의 Skills 변환과 frontmatter 누락 함정

- `~/.claude/commands/*.md`, `~/.codex/prompts/*.md`, Gemini CLI의 `~/.gemini/commands/**/*.toml`은 모두 `skills/<name>/SKILL.md`로 변환됩니다. Gemini의 중첩 하위 디렉터리 경로는 `-`로 이어 스킬 이름으로 만들고(예: `git/commit.toml` → `git-commit`), 본문은 명령어 본문(TOML은 `prompt` 필드)을 가져옵니다.
- 명령어 안의 `$ARGUMENTS`, `$1`, `{{args}}` 같은 자리표시자는 자연어 지시문(예: "위 절차를 사용자의 현재 요청에 적용할 것")으로 풀어서 작성해야 합니다.
- **빈출 함정**: Claude Code는 `SKILL.md`에 frontmatter가 없거나 `name`이 빠져 있어도 허용하지만, AGY는 이런 파일을 그대로 무시하고 폐기합니다. 마이그레이션 시 모든 `SKILL.md`에는 완전한 YAML frontmatter가 있어야 하며 `name`은 디렉터리 이름과 정확히 일치하고 `description`도 비어 있으면 안 됩니다. 기존 디렉터리 아래의 `scripts/`와 `references/`는 디렉터리째 복사해 오면 됩니다.

#### 3. Cursor `.mdc`를 AGY Rules로 옮길 때의 트리거와 glob 규격

Cursor의 `<workspace>/.cursor/rules/*.mdc`를 개별 `rules/<name>.md`로 옮길 때 트리거 조건은 다음 우선순위로 매핑합니다.

1. `alwaysApply: true` → `trigger: always_on`
2. 비어 있지 않은 `globs` 존재 → `trigger: glob`
3. 비어 있지 않은 `description` 존재 → `trigger: model_decision`
4. 둘 다 비어 있음 → `trigger: manual`

추가로 두 가지 엄격한 제약 사항을 미리 손봐야 합니다. AGY의 `globs`는 단일 쉼표 구분 문자열이어야 하고 절대 경로와 파일명을 대상으로 매칭합니다. 따라서 YAML 리스트를 평탄화하고, 중괄호 표현인 `**/*.{ts,tsx}`는 `**/*.ts, **/*.tsx`로 펼치며, 상대 경로 앞에는 `**/` 접두사를 붙여야 합니다(`src/**/*.ts` → `**/src/**/*.ts`). 또한 단일 규칙 파일 상한은 24 KB이므로 원본이 이를 넘기면 임의로 잘라내지 말고 경로별로 트리거되는 여러 규칙 파일로 능동적으로 분할하며, "Bash 도구 사용" 같은 구형 도구 전용 표현도 함께 정리합니다.

#### 4. MCP 환경 변수와 `variables`의 직관과 다른 동작 원리

마이그레이션 직후 MCP 오류가 가장 많이 발생하는 구간입니다. AGY 플러그인의 `mcp_config.json`은 **OS 환경 변수를 자동으로 확장하지 않습니다**.

- 유효한 필드는 `command`, `args`, `env`, `cwd`, `url`, `headers`, `disabled`, `variables`만 인정됩니다(`type`, `timeout`, `trust`, `alwaysAllow`는 무시됩니다. Gemini CLI의 `httpUrl`과 Codex의 `url`은 `url`로 통합 매핑되며, Codex의 `http_headers`는 `headers`로 들어가고 `env_http_headers`와 `bearer_token_env_var`는 `headers` 안의 `${X}` 표현과 `variables` 선언으로 변환합니다).
- **단순 패스스루 환경 변수 항목은 삭제**: 기존 stdio `env`에 `"GITHUB_TOKEN": "${GITHUB_TOKEN}"`, `"GITHUB_TOKEN": "$GITHUB_TOKEN"`, 또는 Cursor 스타일의 `"${env:GITHUB_TOKEN}"`을 적어 두었다면 플러그인으로 옮길 때 오히려 해당 줄을 지워야 합니다. 삭제하면 자식 프로세스가 현재 셸 환경의 동명 변수를 그대로 상속받지만, `variables` 선언 없이 그 줄을 남겨 두면 리터럴 문자열 `${GITHUB_TOKEN}`이 그대로 전달되어 인증에 실패합니다.
- **실제 치환이 필요한 자리표시자는 반드시 변수 선언과 짝지을 것**: 원격 MCP의 `"Authorization": "Bearer ${API_KEY}"`처럼 값이 치환되어야 하는 경우 `$X`, `${env:X}`, `${X:-default}` 형태를 모두 `${X}`로 통일하고(기본값은 설명에 기재) 해당 서버 설정에 `name`, `title`, `description`을 담은 `variables` 배열을 선언합니다. 주의할 점은 플러그인 내 서버 중 단 하나라도 `variables`를 선언하면 플러그인이 기본적으로 **비활성화 상태**로 시작되므로, 플러그인 페이지에서 값을 모두 입력한 뒤 수동으로 활성화해야 한다는 것입니다.
- **모든 경로를 미리 절대 경로로 확장**: `cwd`는 변수 치환을 지원하지 않으며 상대 경로는 플러그인 디렉터리 자체를 기준으로 해석됩니다. 따라서 `${workspaceFolder}`, `$HOME`, `~`, 상대 경로, `${CLAUDE_PLUGIN_ROOT}`는 파일에 쓰기 전에 모두 실제 절대 경로로 풀어 두어야 합니다. 서버 이름이 AGY 기존 설정과 충돌한다면 `claude-github`처럼 출처 접두사를 붙입니다.

#### 5. 자동 마이그레이션 대상에서 명확히 제외되는 4가지 자산

아래 4가지 자산은 스크립트로 억지 변환을 시도하기보다 처음부터 경계에 따라 별도로 처리하는 편이 훨씬 시간을 아낄 수 있습니다.

| 자동 마이그레이션 불가 자산 | 원인 | 올바른 처리 방식 |
| --- | --- | --- |
| Claude Code `settings.json`의 `hooks`와 `permissions` | 도구명(`Bash`/`Edit`)과 protojson·규칙 문법이 다름 | 본 시리즈 #07(Hooks)과 #14(권한 엔진)을 참고해 수동 재작성 |
| `~/.claude/plugins/` 및 `~/.gemini/extensions/` | 개별 사용자 설정이 아닌 완성형 플러그인/확장 패키지임 | `agy plugin import claude` 또는 `agy plugin import gemini` 직접 실행 |
| Cursor 클라이언트 내장 DB에 저장된 개인 사용자 규칙 | 파일 시스템 설정이 아닌 앱 로컬 DB에 저장되어 있음 | Cursor 설정 화면에서 본문을 복사해 `~/.gemini/config/rules/`에 배치 |
| 구형 SSE 프로토콜 MCP(`"type": "sse"` 또는 `/sse`) | AGY 원격 MCP는 Streamable HTTP 표준을 지향 | `/mcp` 엔드포인트로 우선 전환하고, 미지원 시 `npx -y mcp-remote <url>` stdio 브리지 사용 |

## 4. 전체 15편을 오늘 바로 적용하는 최소 실행 루프

여기까지 총 15편으로 전체 시리즈를 마무리했습니다. 역할에 따라 모든 기능을 한꺼번에 세팅할 필요는 없으며, 지금 당장 가장 아픈 지점 한 곳부터 적용해 나가면 됩니다.

- **개인 주력 도구 전환**: 먼저 `migrate-agent-settings`를 한 번 실행해 기존 도구의 MCP와 Skills를 `migrated-settings` 가역적 플러그인으로 모아 온 뒤, `~/.gemini/config/AGENTS.md`와 손에 익은 단축키, `/plan`만 세팅해도 당일부터 무리 없이 실무에 투입할 수 있습니다.
- **팀 저장소 표준화**: 프로젝트 루트에 간결한 `AGENTS.md`와 경로별로 분리한 `.agents/rules/*.md`(24 KB 이내 유지)를 커밋하고, `hooks.json`과 권한 `deny` 규칙으로 민감 파일과 고위험 명령어를 잠가 두면 팀원 전원이 `git pull`만으로 동일한 가드레일을 적용받게 됩니다.
- **엔지니어링 자동화 및 평가**: 단순한 파이프라인은 `agy -p --output-format stream-json`으로 CI에 먼저 연결하고, Agent를 Python 테스트 스위트에 임베딩해 추론 스트림을 모니터링하거나 `tool_calls`를 엄격히 단언해야 할 때 `google-antigravity` Python SDK를 도입합니다. 이때 기본 읽기 전용 모드로 시작해 필요한 범위만 `CapabilitiesConfig`로 열어 주는 것이 안전합니다.

---

## 시리즈 내비게이션

- 목차: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
- 이전 글: [권한 엔진, OS 터미널 샌드박스 및 엔터프라이즈 정책 거버넌스](/ko/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/)
- 추천 읽을거리: [Google Antigravity (AGY) 엔지니어링 실전 · 목차 (총 6편)](/ko/2026/11/28/antigravity/antigravity-advanced-series-index/) — 멀티 저장소 세션 격리, MCP 지연 로딩 프록시, 이중 프로토콜 Hooks, 크로스 머신 원클릭 백업을 실전에 적용합니다.
