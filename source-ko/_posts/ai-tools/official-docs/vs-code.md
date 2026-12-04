---
title: "공식 문서 정독: VS Code에서 Claude Code 사용하기"
date: 2026-03-14 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP 및 도구 통합
categories: [AI 도구 시리즈]
series: claude-code
series_index: 15
description: "VS Code 확장 프로그램은 Claude Code의 공식 권장 그래픽 인터페이스로, 인라인 diff, @-mentions 파일 참조, Plan 모드 계획 승인, Checkpoints 롤백, 내장 IDE MCP 서버 등의 기능을 지원합니다."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/ko/vs-code
---

> 💬 hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다.

---

## 1. 이 기능은 무엇인가

Claude Code의 VS Code 확장 프로그램은 공식에서 권장하는 그래픽 기반 사용 방식입니다. Claude Code의 모든 기능을 IDE 안에 직접 통합해 두었기 때문에, 터미널로 전환하지 않고도 AI 보조 프로그래밍을 수행할 수 있습니다.

커맨드라인(CLI) 버전과 비교했을 때 확장 프로그램은 다음과 같은 핵심 장점을 갖습니다.

- **인라인 Diff(Inline Diffs)**: 코드 변경 사항이 에디터 안에 diff 형태로 바로 표시되어, 어떤 부분이 바뀌었는지 한눈에 파악할 수 있습니다.
- **Plan 모드**: Claude가 먼저 계획을 작성하고, 사용자가 승인한 뒤 실행하므로 변경 범위를 직접 통제할 수 있습니다.
- **@-Mentions 정밀 참조**: `@` 기호로 파일, 폴더, 터미널 출력을 참조하여 Claude에게 정확한 컨텍스트를 제공합니다.
- **멀티 세션 병렬 처리**: 여러 대화 창을 동시에 열어 서로 다른 작업을 병렬로 처리할 수 있습니다.
- **Checkpoints 롤백**: 대화의 원하는 시점으로 언제든 되돌릴 수 있어, 코드가 잘못 수정될 걱정을 덜 수 있습니다.

확장 프로그램과 CLI는 대화 기록과 `~/.claude/settings.json` 설정을 공유하므로, 두 환경을 오가며 상호 보완적으로 사용할 수 있습니다. 일부 고급 기능(`!` bash 단축 실행, Tab 자동 완성 등)은 CLI에서만 제공되지만, 일상적인 개발 업무에서는 확장 프로그램만으로도 충분합니다.

<!-- more -->

---

## 2. 공식 가이드 정독

### 2.1 설치 및 프롬프트 입력창 조작

**사전 요구 사항:**

- VS Code 1.98.0 이상 버전
- Anthropic 계정(확장 프로그램을 처음 열 때 로그인 필요)
- VS Code와 Cursor 에디터 모두 지원

**설치 방법:**

```bash
# 방법 1: 확장 마켓플레이스에서 검색 후 설치
# Mac: Cmd+Shift+X → "Claude Code" 검색
# Windows/Linux: Ctrl+Shift+X → "Claude Code" 검색

# 방법 2: 링크 직접 클릭
# VS Code: https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code
# Cursor: https://marketplace.cursorapi.com/items?itemName=anthropic.claude-code
```

설치를 마치면 VS Code 오른쪽에 Claude 패널이 나타납니다. 프롬프트 입력창 하단에는 여러 기능 버튼이 배치되어 있습니다.

**권한 모드 전환**(하단 모드 표시기 클릭):

| 모드 | 동작 방식 | 적합한 시나리오 |
|---|---|---|
| **Normal**(기본값) | 모든 파일 작업을 수행하기 전에 확인 요청 | 민감한 프로젝트, 처음 사용하는 경우 |
| **Plan** | Claude가 먼저 계획을 설명하고, 사용자 승인 후 코드 수정 | 복잡한 작업, 변경 범위를 엄격히 통제해야 하는 경우 |
| **Auto-accept** | 확인 절차 없이 Claude가 코드를 바로 수정 | 숙련된 사용자, 빠른 반복 개발 |
| **Bypass** | 샌드박스 환경에서 모든 권한 검사 건너뜀 | CI/CD 환경, 격리된 보안 컨테이너 내부 |

> 참고: Auto-accept와 Bypass 모드는 Team 플랜이 필요합니다. 설정에서 `allowDangerouslySkipPermissions`를 활성화해야 모드 선택기에 이 두 옵션이 표시됩니다.

**프롬프트 입력창의 기타 기능:**

- **명령어 메뉴**: `/`를 입력해 열 수 있으며, `/compact`(컨텍스트 압축), `/usage`(사용량 통계), `/model`(모델 전환), `/mcp`(MCP 서버 관리), `/plugins`(플러그인 관리) 등을 지원합니다.
- **컨텍스트 표시기**: 현재 대화에서 참조 중인 파일과 컨텍스트 목록을 보여줍니다.
- **확장 사고(Extended Thinking)**: 활성화하면 Claude가 더 상세한 추론 과정을 보여줍니다.
- **여러 줄 입력**: `Shift+Enter`로 전송하지 않고 줄바꿈할 수 있어 긴 프롬프트를 작성할 때 유용합니다.

### 2.2 @-Mentions 참조 및 터미널 출력

`@` 기호는 Claude에게 정확한 컨텍스트를 전달하는 핵심 수단으로, 다양한 참조 방식을 지원합니다.

```markdown
<!-- 파일명 퍼지 매칭 -->
> @auth 로직을 설명해 줘
<!-- auth.js, AuthService.ts, authentication.py 등과 매칭 -->

<!-- 폴더 전체 참조 (끝에 슬래시 추가) -->
> @src/components/ 안에 어떤 컴포넌트가 있는지 알려 줘

<!-- 줄 번호 범위 지정 -->
> @app.ts#5-10 이 몇 줄의 코드가 무슨 의미인지 설명해 줘

<!-- 대용량 PDF 참조 및 페이지 범위 지정 -->
> @report.pdf#1-5 앞 5페이지 내용을 요약해 줘

<!-- 터미널 출력 참조 -->
> @terminal:build 빌드에서 어떤 에러가 났는지 확인해 줘
```

**빠른 조작법:**

- `Option+K`(Mac) / `Alt+K`(Windows): 현재 파일 경로와 선택한 줄 번호에 대한 참조를 자동으로 삽입합니다.
- `Shift+파일 드래그`: 탐색기(Explorer)에서 프롬프트 입력창으로 파일을 끌어다 첨부할 수 있습니다.
- 참조 옆의 **선택 표시기**를 클릭하면 해당 항목을 Claude에게 표시할지 숨길지 전환할 수 있습니다.

에디터에서 코드를 드래그해 선택해 두면, 별도로 참조를 넣지 않아도 Claude가 현재 선택된 영역을 자동으로 인식합니다.

### 2.3 커스텀 워크플로우와 멀티 세션

**유연한 패널 위치 조정:**

Claude 패널은 오른쪽 사이드바에만 고정되지 않으며, 원하는 위치로 드래그해 배치할 수 있습니다.

- **보조 사이드바**(오른쪽 두 번째 패널): 코드를 작성하는 동안 Claude를 계속 띄워 둘 수 있어 권장하는 레이아웃입니다.
- **기본 사이드바**: 왼쪽 영역에서 다른 패널과 공간을 공유합니다.
- **에디터 영역**: 코드 탭과 나란히 배치해 표시합니다.

이동 방법은 일반 VS Code 패널과 동일합니다. 패널 제목 표시줄을 잡아 원하는 영역으로 드래그하면 됩니다.

**멀티 대화 병렬 실행:**

- `Cmd+Shift+Esc`(Mac) / `Ctrl+Shift+Esc`(Windows): 새 탭에서 새로운 대화를 엽니다.
- `Cmd+N`(Mac) / `Ctrl+N`(Windows): 새 대화를 시작합니다(Claude 패널에 포커스가 있어야 하며, `enableNewConversationShortcut` 옵션이 활성화되어 있어야 합니다).

**Spark 아이콘 상태 표시기:**

에디터 오른쪽 상단의 Spark 아이콘에는 상태 점이 표시됩니다.

- **파란색 점**: 처리 대기 중인 권한 요청이 있습니다(Claude가 사용자 확인을 기다리는 상태).
- **주황색 점**: 백그라운드 작업이 완료되었습니다(Claude가 결과 확인을 기다리는 상태).

**Claude.ai에서 원격 세션 이어가기:**

Claude.ai 웹 버전에서 진행 중인 대화가 있다면(Claude.ai Subscription 로그인 필요) 확장 프로그램에서 이어서 작업할 수 있습니다. 패널 상단의 드롭다운 메뉴를 열어 원격 세션을 선택하면 됩니다.

**터미널 모드:**

설정에서 `useTerminal`을 체크하면 Claude가 통합 터미널 안에서 CLI 모드로 실행됩니다. 확장 프로그램의 UI 외형은 유지하면서 터미널 방식으로 상호작용할 수 있습니다.

### 2.4 설정 항목 및 Plugins 관리

VS Code 확장 프로그램에는 두 종류의 설정이 있습니다.

1. **확장 프로그램 설정**: VS Code의 `settings.json`에서 `claudeCode.` 접두사로 관리합니다.
2. **Claude Code 설정**(`~/.claude/settings.json`): 확장 프로그램과 CLI가 공유하며, 허용된 명령어, 환경 변수, Hooks, MCP 서버 등을 설정합니다.

**확장 프로그램 설정 전체 목록:**

| 설정 항목 | 기본값 | 설명 |
|---|---|---|
| `selectedModel` | `default` | 새 대화에 사용할 모델이며, 대화 중 `/model`로 임시 전환 가능 |
| `useTerminal` | `false` | 그래픽 패널 대신 터미널 모드 사용 |
| `initialPermissionMode` | `default` | 새 대화의 초기 권한 모드: `default`/`plan`/`acceptEdits`/`auto`/`bypassPermissions` |
| `preferredLocation` | `panel` | Claude가 열리는 위치: `sidebar`(오른쪽 사이드바) 또는 `panel`(새 탭) |
| `autosave` | `true` | Claude가 파일을 읽거나 쓰기 전에 자동 저장 |
| `useCtrlEnterToSend` | `false` | Enter 대신 Ctrl/Cmd+Enter로 메시지 전송 |
| `enableNewConversationShortcut` | `false` | `Cmd/Ctrl+N`으로 새 대화 시작 단축키 활성화 |
| `hideOnboarding` | `false` | 온보딩(초보자 가이드) 숨김 |
| `respectGitIgnore` | `true` | 파일 검색 시 `.gitignore`에 포함된 파일 제외 |
| `environmentVariables` | `{}` | Claude 프로세스에 전달할 커스텀 환경 변수 |
| `disableLoginPrompt` | `false` | 로그인 프롬프트 건너뜀(서드파티 프로바이더 구성 시 사용) |
| `allowDangerouslySkipPermissions` | `false` | 모드 선택기에 Auto 및 Bypass 옵션 추가(Team 플랜 필요) |
| `claudeProcessWrapper` | - | Claude 프로세스를 실행하는 데 사용할 실행 파일 경로(엔터프라이즈 커스텀 배포용) |

**권장 설정 예시(`settings.json`):**

```json
{
  "claudeCode.selectedModel": "claude-sonnet-4-6",
  "claudeCode.initialPermissionMode": "plan",
  "claudeCode.preferredLocation": "sidebar",
  "claudeCode.autosave": true,
  "claudeCode.enableNewConversationShortcut": true
}
```

**Plugins 관리:**

프롬프트 입력창에 `/plugins`를 입력하면 그래픽 관리 인터페이스가 열립니다. 설치 시 적용 범위를 선택할 수 있습니다.

| 범위 | 설명 |
|---|---|
| 사용자 범위(사용자용 설치) | 모든 프로젝트에서 사용 가능 |
| 프로젝트 범위(이 프로젝트용 설치) | 협업자들과 공유 |
| 로컬 범위(로컬 설치) | 본인에게만 표시되며 현재 저장소에만 적용 |

**Marketplaces** 탭으로 전환하면 GitHub 저장소, URL 또는 로컬 경로를 입력해 커스텀 플러그인 소스를 추가할 수 있습니다.

### 2.5 Git 통합 및 고급 기능

**Git 통합:**

대화창에서 바로 Claude에게 코드 커밋, PR 생성, 브랜치 간 작업을 지시할 수 있습니다. Claude는 현재 Git 상태와 브랜치를 자동으로 감지합니다.

**Worktree 병렬 작업:**

`--worktree`(`-w`) 옵션을 사용하면 격리된 환경에서 Claude를 실행할 수 있어 여러 인스턴스가 서로 간섭하지 않습니다.

```bash
# 독립된 worktree에서 인증 기능 개발
claude --worktree feature-auth
# 또는 축약형
claude -w feature-auth

# 터미널 1: 메인 브랜치에서 bug 수정
claude

# 터미널 2: 새 worktree에서 결제 기능 개발
claude -w feature-payment
```

**Chrome 브라우저 통합:**

Claude in Chrome 확장 프로그램(1.0.36 이상)을 설치한 뒤, 대화에서 `@browser`로 브라우저를 참조할 수 있습니다.

```markdown
> @browser go to localhost:3000 and check the console for errors
```

Claude가 브라우저 탭을 열어 사용자의 로그인 상태를 공유하므로, 로그인이 필요한 웹사이트에도 접근해 테스트할 수 있습니다.

**URI 핸들러:**

확장 프로그램은 `vscode://anthropic.claude-code/open` 프로토콜을 등록해 두었으며, 외부 도구에서 직접 Claude Code 탭을 열 수 있습니다.

```bash
# macOS
open "vscode://anthropic.claude-code/open"

# Linux
xdg-open "vscode://anthropic.claude-code/open"

# Windows
start "vscode://anthropic.claude-code/open"

# prompt 파라미터 포함(URL 인코딩)
vscode://anthropic.claude-code/open?prompt=review%20my%20changes

# 지정한 세션 복원
vscode://anthropic.claude-code/open?session=abc123
```

**내장 IDE MCP 서버:**

확장 프로그램이 실행되면 로컬 MCP 서버가 자동으로 구동되며, 두 가지 도구를 제공합니다.

| 도구 이름 | 기능 | 파일 쓰기 여부 |
|---|---|---|
| `getDiagnostics` | VS Code Problems 패널의 오류 및 경고 읽기 | 아니요 |
| `executeCode` | Jupyter notebook 커널에서 코드 실행(매번 확인 필요) | 예 |

보안 설계 세부 사항은 다음과 같습니다. 서버는 `127.0.0.1`의 임의의 높은 포트에 바인딩되어 외부에서 접근할 수 없으며, 활성화될 때마다 새로운 랜덤 인증 토큰을 생성합니다. 또한 토큰 파일 권한은 `0600`으로 설정되어 현재 사용자만 읽을 수 있습니다.

**CLI vs 확장 프로그램 기능 비교:**

| 기능 | CLI | VS Code 확장 프로그램 |
|---|---|---|
| 명령어 및 Skills | 전체 지원 | 일부 지원(`/`를 입력해 확인) |
| MCP 서버 설정 | 전체 지원 | 부분 지원(CLI로 추가, `/mcp`로 관리) |
| Checkpoints | 지원 | 지원 |
| `!` bash 단축 실행 | 지원 | 미지원 |
| Tab 자동 완성 | 지원 | 미지원 |
| 그래픽 Diff 보기 | 미지원 | 지원 |
| @-mentions 시각화 | 미지원 | 지원 |

**제거 후 데이터 정리:**

확장 프로그램을 삭제한 뒤 로컬 데이터까지 완전히 정리하려면 다음 명령어를 실행합니다.

```bash
rm -rf ~/.vscode/globalStorage/anthropic.claude-code
```

---

## 3. hippo의 실전 경험

> 💬 hippo: 아래는 제가 실제로 사용하면서 겪은 시행착오 경험입니다.

### 3.1 내가 겪은 문제

**문제 1: Spark 아이콘이 표시되지 않음**

확장 프로그램을 설치한 뒤 에디터 오른쪽 상단에서 Claude의 Spark 아이콘을 찾을 수 없어 처음에는 설치에 실패한 줄 알았습니다.

**원인**: Spark 아이콘은 **파일을 하나 열어야** 에디터 도구 모음에 나타납니다. 폴더만 열어 둔 상태에서는 표시되지 않으며, 구체적인 코드 파일을 열어야 합니다.

**문제 2: Plan 모드에서 승인하는 방법을 모름**

Plan 모드를 처음 사용했을 때 Claude가 계획을 작성해 주었지만, 어디를 눌러 승인해야 하는지 바로 찾지 못했습니다.

**원인**: VS Code가 계획을 완전한 Markdown 문서로 자동으로 열어 주며, 해당 문서에 인라인 코멘트를 남겨 피드백을 전달한 뒤 실행 승인 버튼을 클릭하는 방식입니다.

### 3.2 나의 해결 방법

**Spark 아이콘 점검 절차(5단계):**

1. 먼저 폴더만이 아니라 실제 코드 파일을 하나 엽니다.
2. 그래도 보이지 않는다면 VS Code 버전이 1.98.0 이상인지 확인합니다.
3. `Developer: Reload Window` 명령어를 실행해 창을 다시 로드합니다.
4. 다른 확장 프로그램과 충돌하는지 확인합니다(다른 AI 확장 프로그램을 잠시 비활성화해 테스트).
5. 작업 영역이 "신뢰할 수 없음"(Restricted Mode)으로 표시되어 있지 않은지 확인합니다. 신뢰하지 않는 작업 영역에서는 확장 프로그램 기능이 제한됩니다.

**권장 패널 레이아웃:**

저는 Claude를 보조 사이드바(오른쪽 두 번째 패널)로 끌어다 두고 코딩하는 내내 화면에 보이도록 유지합니다. 그리고 `Cmd+Shift+Esc`로 새 탭에 두 번째 대화를 열어, 한쪽에서는 코드를 작성하고 다른 한쪽에서는 리뷰를 진행해 서로 간섭 없이 작업합니다.

**권한 모드 선택 전략:**

- **입문 단계**: Plan 모드를 사용해 Claude가 무엇을 하려는지 먼저 확인한 뒤 승인합니다.
- **익숙해진 이후**: Auto-accept로 전환해 확인 단계를 줄입니다.
- **민감한 프로젝트**: Normal 모드를 유지해 모든 단계를 직접 통제합니다.

**CLI와 확장 프로그램 병행 활용:**

일부 고급 기능은 CLI에서만 처리할 수 있습니다. 저는 통합 터미널에서 `claude mcp add`로 MCP 서버를 추가한 다음, 확장 프로그램 안에서 `/mcp`로 조회하고 관리하는 방식을 사용합니다.

```bash
# 터미널에서 MCP 서버 추가
claude mcp add --transport http github https://api.githubcopilot.com/mcp/

# 이후 확장 프로그램에서 /mcp로 확인
```

### 3.3 나의 조언

1. **보안과 개인정보 보호**: Auto 모드에서는 Claude가 `settings.json` 같은 설정 파일까지 수정할 수 있습니다. 작업 영역이 제한 모드(Restricted Mode)에 있다면 Claude가 민감한 설정을 변경하지 못하도록 Normal 또는 Plan 모드를 유지하는 것을 권장합니다.

2. **@-mentions를 적극 활용해 컨텍스트 집중하기**: Claude에게 "전체 검색"을 시키는 것보다 특정 파일이나 코드 영역에 집중하도록 지정하는 편이 훨씬 효율적입니다. `Option+K` / `Alt+K` 단축키로 빠르게 참조를 삽입해 보시기 바랍니다.

3. **대화 기록 검색 기능 활용하기**: 패널 상단 드롭다운 메뉴에서 키워드로 과거 대화를 검색할 수 있어, 요구 사항을 처음부터 다시 설명하는 것보다 훨씬 빠릅니다.

---

## 4. 자주 묻는 질문

**Q: Spark 아이콘이 표시되지 않을 때는 어떻게 해야 합니까?**

A: 다음 순서대로 점검합니다. 1) 파일을 하나 엽니다. 2) VS Code 버전이 1.98.0 이상인지 확인합니다. 3) `Developer: Reload Window`를 실행합니다. 4) 충돌 가능성이 있는 다른 AI 확장 프로그램을 비활성화합니다. 5) 작업 영역이 신뢰하지 않는 상태인지 확인합니다. 또는 상태 표시줄 오른쪽 하단의 "✱ Claude Code"를 직접 클릭해도 됩니다.

**Q: Claude Code가 응답하지 않을 때는 어떻게 해야 합니까?**

A: 세 단계로 점검합니다. 1) 네트워크 연결을 확인해 API에 접근할 수 있는지 점검합니다. 2) 새 대화를 열어 시도해 봅니다. 3) 터미널에서 `claude`를 실행해 정상 동작하는지 확인합니다. CLI는 정상인데 확장 프로그램만 동작하지 않는다면 확장 프로그램 버전 문제일 수 있으므로 업데이트하거나 재설치해 보시기 바랍니다.

**Q: 확장 프로그램과 CLI의 대화 기록은 서로 연동됩니까?**

A: 네, 동일한 기록을 공유합니다. 터미널에서 `claude --resume`을 실행하면 확장 프로그램에서 진행하던 대화를 이어갈 수 있습니다. 반대로 확장 프로그램 패널 상단의 드롭다운 메뉴에서도 CLI에서 생성한 대화를 확인할 수 있습니다.

**Q: 확장 프로그램이 코드를 자동으로 수정하게 할 수 있습니까?**

A: 가능합니다. `initialPermissionMode`를 `acceptEdits` 또는 `auto`로 설정하면 Claude가 확인을 묻지 않고 바로 코드를 수정합니다. 다만 `auto` 모드에서는 Claude가 `settings.json` 같은 설정 파일도 수정할 수 있으므로, 먼저 민감하지 않은 프로젝트에서 테스트해 보시기 바랍니다.

**Q: 확장 프로그램에서 MCP는 어떻게 설정합니까?**

A: CLI에서 `claude mcp add --transport http github https://api.githubcopilot.com/mcp/` 명령어로 추가한 뒤, 확장 프로그램에서 `/mcp`를 입력해 설정된 서버를 조회하고 관리합니다.

**Q: 확장 프로그램을 삭제해도 데이터가 남아 있습니까?**

A: 확장 프로그램의 로컬 저장소는 `~/.vscode/globalStorage/anthropic.claude-code`에 있으며, 확장 프로그램을 제거해도 자동으로 삭제되지 않습니다. 완전히 정리하려면 해당 디렉터리를 수동으로 삭제하면 됩니다.

---

## 5. 요약

VS Code 확장 프로그램은 Claude Code를 활용하는 권장 방식입니다. 시각화된 diff로 변경 사항을 한눈에 파악할 수 있고, Plan 모드로 AI 보조 프로그래밍을 더 안정적으로 통제할 수 있으며, @-mentions로 컨텍스트를 정확하게 전달할 수 있습니다. 핵심 단축키 몇 가지만 기억해 두면 충분합니다. `Cmd+Esc`로 포커스 전환, `Option+K`로 파일 참조 삽입, `Cmd+Shift+Esc`로 새 탭 열기입니다. CLI와 확장 프로그램은 상호 보완적인 관계이므로, 고급 기능은 CLI로 처리하고 일상적인 코딩은 확장 프로그램으로 진행하면 좋습니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Desktop 빠른 시작](/ko/2026/03/15/ai-tools/official-docs/desktop-quickstart/)
- 다음 글: [공식 문서 정독: Chrome에서 Claude Code 사용하기(베타)](/ko/2026/03/25/ai-tools/official-docs/browser-control/)

---

*이 글은 [VS Code에서 Claude Code 사용하기](https://code.claude.com/docs/ko/vs-code)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-03-31*
