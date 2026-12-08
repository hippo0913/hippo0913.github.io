---
title: "Claude Code 핵심 트러블슈팅 FAQ: 인증, MCP, Hooks 및 컨텍스트 빠른 참조"
date: 2026-12-08 13:30:00
updated: 2026-12-08 13:30:00
tags:
  - Claude Code
  - 엔지니어링 실전
  - 워크플로우 및 입문
categories:
  - AI 도구 시리즈
description: "Claude Code 6대 핵심 장애 빠른 참조: 401 인증 및 프록시 충돌, 컨텍스트 오버플로 대응, MCP 연결 끊김과 stdout 오염, Hooks 미실행 또는 무한 루프, 권한 팝업 설정, Subagents 병렬 수정 주의사항까지 한눈에 정리합니다."
cover: /img/ai-tools/claude-code-faq-cover.webp
---

일상에서 **Claude Code**로 저장소를 고강도로 수정할 때 실제로 흐름을 끊는 것은 코드 작성 자체가 아니라, 작업 도중 불쑥 튀어나오는 여섯 가지 장애입니다. 로그인 401, 긴 대화 중 규칙 망각, MCP 연결 끊김, Hook 미실행 또는 무한 루프, 권한 팝업 폭주, 그리고 동시 작업 중 파일 충돌이 바로 그것입니다.

이 글은 기초 입문 설명을 생략하고 **증상 → 결론 → 바로 복사해 쓰는 명령어** 중심의 빠른 트러블슈팅 참조표만 남겼습니다. 문제가 생기면 먼저 아래 라우팅 표로 30초 만에 원인 계층을 좁히고, 내부 원리가 필요할 때 각 절 하단의 심화 링크를 확인하세요.

<!-- more -->

---

## 1. 에러를 받았을 때 30초 만에 원인 계층을 어떻게 좁힐까?

바로 재설치하거나 설정 디렉터리부터 지우지 마세요. 이상이 생기면 먼저 `claude doctor`를 실행한 뒤, 눈앞의 증상에 따라 해당 절로 곧장 이동해 점검하면 됩니다.

| 현장 증상 | 먼저 실행할 명령어 | 바로 이동할 절 |
| :--- | :--- | :--- |
| 기동 멈춤, 401/403, 명령어를 찾지 못함 | `claude doctor` + `env \| grep -iE 'ANTHROPIC\|PROXY'` | 2절: 인증 및 네트워크 |
| 답변 품질 저하, 규칙 망각, 토큰 급증 | 세션 안에서 `/context`와 `/cost` 실행 | 3절: 컨텍스트 대응 |
| MCP `Connection closed` 또는 기동 극심한 지연 | `claude mcp list` + 클라이언트 밖에서 서버 단독 실행 | 4절: MCP 점검 |
| Hook이 명령을 못 막거나 Stop 무한 재시도 | `claude --debug` + 파이프로 JSON 재생해 종료 코드 확인 | 5절: Hooks 점검 |
| 매 단계 승인 팝업, 샌드박스 오차단, Bash 멈춤 | `settings.json`의 `allow`/`deny` 규칙 확인 | 6절: 권한 및 샌드박스 |
| 다중 작업 병렬 수정으로 같은 파일 파손 | Subagent 파일 경계 또는 worktree 격리 점검 | 7절: 병렬 작업 및 선택 |

---

## 2. 설치, 로그인 인증 및 프록시 에러는 어떻게 점검할까?

**한 줄 결론**: 401/403 장애의 90%는 계정 문제가 아니라 셸에 남아 있던 `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL` 또는 깨진 프록시 변수가 OAuth 로그인 상태를 덮어쓴 탓입니다.

Pro/Max 구독 로그인을 방금 마쳤는데도 터미널에서 잔액 부족이나 401 에러가 계속 나는 경우가 많습니다. 근본 원인은 `.bashrc`나 `.zshrc`에 예전에 export해 둔 API Key가 남아 있기 때문이며, 환경 변수는 대화형 로그인 자격 증명보다 우선순위가 높습니다.

```bash
# 1. 내장 진단 실행(설치 경로, 인증 방식 및 업데이트 채널 확인)
claude doctor

# 2. 현재 셸에 충돌하는 환경 변수가 남아 있는지 점검
env | grep -iE 'ANTHROPIC|CLAUDE|HTTP_PROXY|HTTPS_PROXY|NO_PROXY'

# 3. 변수를 제거하고 최소 재현 테스트 실행(정상이면 pong을 바로 반환하고 종료 코드는 0)
env -u ANTHROPIC_API_KEY -u ANTHROPIC_BASE_URL claude -p "ping"

# 4. 디버그 로그를 켜고 요청이 실제로 어느 엔드포인트로 가는지 확인
claude --debug
```

| 자주 겪는 증상 | 가장 유력한 원인 | 가장 빠른 해결 조치 |
| :--- | :--- | :--- |
| `401 Unauthorized` / API Key 무효 | 옛 `ANTHROPIC_API_KEY`가 OAuth를 덮어씀 | `unset ANTHROPIC_API_KEY` 후 `/login` 다시 실행 |
| 계속 로딩되거나 `ETIMEDOUT` / `ECONNRESET` | 터미널이 프록시를 타지 않거나 프록시 포트가 무효함 | `curl -I https://api.anthropic.com`으로 프록시 확인 |
| `command not found: claude` | 설치 경로가 `PATH`에 없거나 다중 버전 충돌 | `which -a claude`로 잔여물 정리 후 단일 경로만 유지 |
| 사내망 TLS 인증서 검증 실패 | 프록시 패킷 검사가 인증서를 교체함 | 전역 TLS 검증은 절대 끄지 말고 `NODE_EXTRA_CA_CERTS` 설정 |

전체 CLI 플래그와 환경 진단은 [공식 문서 정독: 문제 해결](/ko/2026/03/05/ai-tools/official-docs/troubleshooting/)과 [Claude Code CLI 실전 치트시트](/ko/2026/04/03/ai-tools/claude-code-cli-cheatsheet/)에서 이어서 확인할 수 있습니다.

---

## 3. 컨텍스트 오버플로, 반복 망각 및 토큰 급증은 어떻게 멈출까?

**한 줄 결론**: 컨텍스트가 60%~70%를 넘어가면 모델의 추론 품질이 눈에 띄게 떨어집니다. `CLAUDE.md`는 간결하게 유지하고, 작업이 바뀌면 즉시 `/clear`, 같은 작업의 긴 대화는 미리 핵심을 지정해 `/compact`하세요.

200K/1M 윈도우만 믿고 모든 출력을 쏟아 넣으면 안 됩니다. 실전에서 토큰 예산을 빠르게 태우는 주범은 보통 세 가지입니다. 잘라내지 않은 수천 줄짜리 테스트 스택 트레이스, 수백 줄에 달하는 백과사전식 `CLAUDE.md`, 그리고 Schema를 전부 펼쳐 둔 다수의 MCP Server입니다.

```bash
# 대화형 세션 안에서 비중과 비용을 수시로 점검
/context     # 시스템 프롬프트, MCP, Rules, 대화 이력 각각의 비중 확인
/cost        # 현재 세션 누적 토큰 소모량 확인

# 같은 작업에서 단계가 바뀔 때, 유지할 항목을 명시해 컨텍스트 압축
/compact 완료된 파일 목록, 현재 아키텍처 결정 사항, 수정할 단위 테스트 2개만 남기고 이전 로그는 버려 주세요

# 무관한 새 요구사항으로 넘어갈 때는 즉시 비우기(/compact보다 깔끔하고 저렴함)
/clear
```

{% note info %}
일상적인 예산 관리는 세 가지만 기억하면 됩니다. 첫째, `CLAUDE.md`에는 빌드 명령어, 금지 규칙, 디렉터리 인덱스만 남기고 상세 SOP는 온디맨드 로딩되는 `SKILL.md`로 분리하세요([CLAUDE.md 작성 시 피해야 할 7가지 안티패턴](/ko/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) 참고). 둘째, 테스트나 로그 확인 시 `| tail -n 80`으로 노이즈를 잘라내세요. 셋째, 십여 개 파일에 걸친 읽기 전용 조사는 Subagent에 위임해 요약만 돌려받고 소스 전체를 메인 세션에 쏟아 붓지 마세요.
{% endnote %}

장기 작업의 추가 경고 신호와 대처법은 [컨텍스트가 터졌을 때 대처법: Claude Code 장기 작업 생존 가이드](/ko/2026/04/07/ai-tools/claude-code-pitfalls-context-management/)에서 자세히 다루고 있습니다.

---

## 4. MCP Server 연결 실패, 기동 타임아웃 또는 컨텍스트 오염은 어떻게 해결할까?

**한 줄 결론**: 로컬 `stdio` MCP가 죽는 가장 흔한 원인은 서버가 `stdout`에 JSON이 아닌 일반 로그를 찍었거나, 비로그인 셸에서 `node`/`npx` 경로를 못 찾는 경우입니다.

MCP(Model Context Protocol)의 `stdio` 채널은 `stdout`을 오직 JSON-RPC 프레임 전용으로 사용합니다. 스크립트 시작 시 `console.log("ready")` 한 줄만 찍혀도 클라이언트 파서는 즉시 연결을 끊습니다.

```bash
# 1. 설정된 모든 MCP Server의 범위(scope)와 상태 확인
claude mcp list

# 2. 단일 Server의 실제 기동 명령어와 환경 변수 확인
claude mcp get <server-name>

# 3. 클라이언트 밖에서 서버를 직접 실행해 stdout 오염 여부 검증(조용히 stdin 대기해야 정상)
<your-mcp-command> <args> 2>/tmp/mcp-stderr.log
```

| 에러 현상 | 대표적인 원인 | 해결 방법 |
| :--- | :--- | :--- |
| `Connection closed` / `Failed to parse JSON` | 서버가 `stdout`에 로그 출력, 또는 `.bashrc`가 환영 문구 출력 | 진단 로그는 `stderr`로 돌리고, 절대 경로 실행으로 대화형 셸 우회 |
| `ENOENT` / `npx` 또는 `node` 미발견 | 비로그인 셸에서 NVM/fnm 경로가 로드되지 않음 | `.mcp.json`에 절대 경로 명시 또는 경량 wrapper로 `PATH` 보강 |
| 프로젝트 `.mcp.json`을 넣었는데 미적용 | 프로젝트 단위 MCP는 최초 1회 명시적 신뢰 승인 필요 | 기동 시 승인 프롬프트 수락 또는 `settings.json` 허용 목록 점검 |
| 세션을 열자마자 2만 토큰 소모 또는 컨테이너 기동 | 전역에 무거운 MCP를 너무 많이 걸고 콜드 스타트 상시 실행 | 프로젝트별 온디맨드 연결로 분리하거나 앞단에 지연 로딩 stdio 프록시 배치 |

MCP 범위 규칙은 [공식 문서 정독: MCP로 Claude Code를 외부 도구와 연결하기](/ko/2026/03/18/ai-tools/official-docs/mcp/)에서, 지연 로딩 프록시 구현은 [MCP 지연 로딩 프록시와 Chrome 세션 탭 그룹](/ko/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/)에서 확인할 수 있습니다.

---

## 5. Hooks가 실행되지 않거나 조용히 실패하고 무한 루프에 빠질 때는 어떻게 고칠까?

**한 줄 결론**: Hooks 점검은 네 가지만 보면 됩니다. `matcher` 대소문자, 종료 코드(`0` 통과 / `2` 강제 차단), `stop_hook_active` 재진입 방지, 그리고 단일 실행 시간을 1초 이내로 제어했는지 여부입니다.

Hook을 진단하는 가장 확실한 방법은 Agent와 계속 대화하며 운에 맡기는 것이 아니라, 모의 JSON 페이로드를 파이프로 넘겨 스크립트를 오프라인에서 직접 실행해 실제 종료 코드와 `stderr`를 확인하는 것입니다.

```bash
# 1. 디버그 모드로 Hook 매칭과 실행 결과 관찰
claude --debug

# 2. 오프라인에서 stdin JSON을 구성해 Hook 스크립트 재생 테스트
echo '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"rm -rf /tmp/demo"}}' \
  | python3 .claude/hooks/guard.py
echo "exit_code=$?"
# 예상 결과: 차단 조건에 걸리면 stderr에 사유를 출력하고 exit_code=2, 통과하면 exit_code=0 출력
```

프로덕션급 Hook에서 자주 밟는 함정은 크게 네 곳에 몰려 있습니다. 먼저 `matcher`는 대소문자를 엄격히 구분하므로 명령어를 가로챌 때 `Bash`, `Edit`, `Write`로 정확히 써야 하며, 소문자 `bash`로 적으면 그대로 건너뜁니다. 설정 후에는 `/hooks`로 로드 목록을 꼭 확인하세요. 다음은 종료 코드 의미입니다. `exit 0`은 통과이고 `exit 2`여야만 강제 차단과 함께 `stderr` 사유가 모델로 피드백됩니다. 스크립트 자체 문법 오류로 `exit 1`을 반환하면 보통 비차단 오류로만 기록되고 실행이 계속되어 겉보기에는 "조용히 못 막은 것"처럼 보입니다.

나머지 두 가지 빈발 지뢰는 무한 루프와 지연입니다. `Stop` Hook은 입력 JSON의 `stop_hook_active` 필드를 반드시 확인해 `true`라면(이미 이전 턴 차단 이후의 재시도라면) 통과시키거나 재시도 횟수를 제한해야 합니다. 그렇지 않으면 lint 오류가 안 고쳐질 때 영구 교착 상태에 빠집니다. 아울러 동기 Hook은 `git diff`로 바뀐 파일만 대상으로 `<1s` 증분 검사만 수행하고, 매 `PostToolUse`마다 전체 저장소 빌드를 돌리지 마세요.

프로토콜 필드는 [공식 문서 정독: Hooks 레퍼런스](/ko/2026/03/27/ai-tools/official-docs/hooks/)에서, 실전 방어 사례는 [Hooks로 Claude Code 워크플로우 지키기](/ko/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/)에서 확인할 수 있습니다.

---

## 6. 권한 팝업 폭주, 샌드박스 오차단 또는 명령어 멈춤 현상은 어떻게 설정할까?

**한 줄 결론**: 편하자고 호스트 머신에서 처음부터 `--dangerously-skip-permissions`를 켜지 마세요. `settings.json`으로 읽기 전용·단위 테스트는 `allow`에 넣고, 파괴적 작업은 `deny`로 잠그는 편이 훨씬 안전합니다.

아래 최소 권한 템플릿을 `~/.claude/settings.json`이나 프로젝트 단위 `.claude/settings.json`에 넣어 두면 일상적인 반복 팝업의 90%를 없애면서도 삭제 사고와 비밀 파일 열람 하한선을 지켜 낼 수 있습니다.

```json
{
  "permissions": {
    "allow": [
      "Bash(git status)",
      "Bash(git diff *)",
      "Bash(git log *)",
      "Bash(npm test *)",
      "Bash(npm run build)",
      "Bash(pytest *)"
    ],
    "deny": [
      "Bash(rm -rf /*)",
      "Bash(git push --force *)",
      "Bash(git reset --hard *)",
      "Read(.env*)",
      "Read(**/*secret*)"
    ]
  }
}
```

{% note warning %}
두 가지 경계 조건에 주의하세요. 첫째, `permissions.allow/deny`에서 와일드카드 앞에 공백을 두어야(`git diff *` 등) 단어 경계를 지킬 수 있으며, 이는 접두사 매칭이므로 파이프나 `bash -c` 우회를 막으려면 `PreToolUse` Hook이나 샌드박스를 반드시 함께 겹쳐야 합니다. 둘째, 명령어가 "멈춘 것처럼" 보이는 상황은 대부분 권한 미통과가 아니라 대화형 페이저나 포그라운드 상주 서비스(예: `--no-pager` 없는 `git log`나 포그라운드 `npm run dev`)가 실행된 탓이므로, 규칙에 비대화형 옵션을 강제해 타임아웃을 예방하세요.
{% endnote %}

규칙 우선순위는 [공식 문서 정독: Claude Code 설정](/ko/2026/03/17/ai-tools/official-docs/settings/)에서, 작업 위임 경계는 [언제 Claude Code를 믿고 맡기고, 언제 직접 해야 할까](/ko/2026/04/07/ai-tools/claude-code-mindset-trust/)에서 자세히 볼 수 있습니다.

---

## 7. Subagents 병렬 수정 충돌은 어떻게 막고, 언제 Antigravity와 함께 써야 할까?

**한 줄 결론**: 여러 쓰기형 Subagents가 같은 작업 디렉터리를 공유하면 반드시 서로 변경을 덮어씁니다. 병렬 코드 수정 시 겹치지 않는 파일 경계를 명시하거나 독립 `git worktree` 격리를 켜고, 네이티브 브라우저 제어나 장시간 멀티 Agent 오케스트레이션이 필요할 때는 Google Antigravity(AGY)와 바로 조합하세요.

| 시나리오 요구 사항 | 권장 방안 | 주의사항 |
| :--- | :--- | :--- |
| 다수 모듈 읽기 전용 조사 / 코드 감사 | Claude Code 읽기 전용 Subagents | 서브에이전트 도구 집합을 읽기 전용으로 좁히고 구조화된 결론만 반환 |
| 독립된 여러 모듈 병렬 수정 | 명확한 파일 소유권 지정 또는 독립 worktree 활성화 | 두 쓰기형 Subagent가 같은 락 파일이나 설정을 동시에 수정하지 않도록 차단 |
| 브라우저 자동화, `/swarm` 협업 보드, 예약 작업 | Google Antigravity(AGY) 병행 | 동일한 `AGENTS.md`, Skills 및 이중 프로토콜 Hooks 그대로 재사용 |

두 도구를 함께 쓰고 있다면 아래 세 편의 연계 문서를 바로 대조해 보세요.
- 대칭 FAQ: [Google Antigravity (AGY) 핵심 실전 FAQ: 설치·로그인, /fork 분기 세션, Browser Extension 및 멀티 세션 시행착오 빠른 참조](/ko/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 선택 가이드: [Google Antigravity (AGY) vs Claude Code 실전 선택 기준과 듀얼 도구 협업 가이드](/ko/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- 크로스 도구 아키텍처: [하나의 규칙으로 듀얼 도구 구동: AGENTS.md, Skills, MCP 크로스 도구 재사용 아키텍처](/ko/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)

---

## 요약: 5단계 장애 응급 자가 점검 체크리스트

다음에 Claude Code가 이상하게 동작하면 아래 5가지를 순서대로 실행하세요. 대부분의 현장 문제는 1분 안에 원인이 잡힙니다.

1. `claude doctor`로 설치, 인증 및 환경 경고 점검
2. `env | grep -iE 'ANTHROPIC|CLAUDE|PROXY'`로 환경 변수 덮어쓰기 배제
3. `/context`와 `/compact` 또는 `/clear`로 컨텍스트 비대화 즉각 차단
4. `claude mcp list`로 MCP 연결 상태 및 `stdout` 오염 점검
5. `claude --debug`로 Hook 매칭, 종료 코드 및 이벤트 스트림 추적

실전 방법론을 체계적으로 더 채우고 싶다면 [Claude Code 실전 심화 · 목차](/ko/2026/04/07/ai-tools/claude-code-advanced-series-index/) 또는 [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)에서 필요한 편을 골라 확인해 보세요.
