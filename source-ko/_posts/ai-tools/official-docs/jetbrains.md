---
title: "공식 문서 정독: JetBrains IDEs"
date: 2026-03-12 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP 및 도구 통합
categories: [AI 도구 시리즈]
series: claude-code
series_index: 17
description: "Claude Code는 전용 JetBrains 플러그인을 통해 IDE와 깊이 통합되며, 인터랙티브 Diff 뷰어, 선택 영역 컨텍스트 공유, 진단 정보 동기화를 제공합니다. 이 글에서는 설치 및 설정 방법, 원격 개발 주의사항, 보안 위험을 자세히 다룹니다."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/ko/jetbrains
---

> 💬 hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다. JetBrains 계열 IDE로 코드를 작성하고 계신다면, 이 글을 통해 Claude Code를 별도의 외부 도구가 아닌 IDE의 일부처럼 자연스럽게 통합해 사용할 수 있습니다.

---

## 1. 이 기능은 무엇인가

Claude Code는 터미널 우선(Terminal-first) AI 코딩 어시스턴트이지만, JetBrains IDE와 함께 사용할 때 가장 뛰어난 경험을 제공합니다. 공식에서 제공하는 전용 플러그인을 설치하면 Claude의 코드 변경 사항을 IDE의 Diff 뷰어(왼쪽에 기존 코드, 오른쪽에 수정된 코드를 나란히 보여주는 시각적 비교 도구)에서 바로 미리 볼 수 있으며, 에디터에서 선택한 코드와 IDE의 오류 진단 정보도 Claude에 자동으로 공유됩니다.

핵심 가치는 한 문장으로 요약됩니다. **터미널과 IDE 사이를 번갈아 가며 전환할 필요가 없습니다.**

현재 지원하는 IDE는 JetBrains 제품군의 주요 라인업을 대부분 포괄합니다.

| IDE | 주요 활용 분야 |
|-----|---------|
| IntelliJ IDEA | Java / Kotlin 개발 |
| PyCharm | Python 개발 |
| Android Studio | Android 앱 개발 |
| WebStorm | 프론트엔드 / Node.js 개발 |
| PhpStorm | PHP 개발 |
| GoLand | Go 언어 개발 |

> 모든 IDE에서 플러그인 설정 경로는 동일합니다: `Settings` → `Tools` → `Claude Code [Beta]`

<!-- more -->

---

## 2. 공식 가이드 정독

### 2.1 다섯 가지 핵심 기능

플러그인을 활성화하면 다음과 같은 기능을 사용할 수 있습니다.

| 기능 | 단축키 (Mac) | 단축키 (Win/Linux) | 설명 |
|------|--------------|-------------------|------|
| 빠른 실행 | `Cmd + Esc` | `Ctrl + Esc` | 에디터에서 Claude Code 바로 열기 |
| Diff 보기 | 자동 트리거 | 자동 트리거 | 코드 변경 사항을 IDE 기본 Diff 뷰어에 표시 |
| 선택 컨텍스트 | 자동 트리거 | 자동 트리거 | 현재 선택한 코드 및 열린 탭을 Claude에 자동 공유 |
| 파일 참조 | `Cmd + Option + K` | `Alt + Ctrl + K` | `@File#L1-99` 형식의 파일 참조 삽입 |
| 진단 정보 동기화 | 자동 트리거 | 자동 트리거 | 린트(lint) 오류 및 문법 오류를 Claude에 자동 동기화 |

이 가운데 가장 주목할 만한 기능은 **Diff 보기**입니다. 플러그인이 없을 때는 Claude가 제안하는 코드 수정 내용이 터미널에 일반 텍스트로만 출력되어 가독성이 떨어집니다. 반면 IDE와 연동하면 표준 Diff 뷰로 변경 사항이 표시되므로 수락하거나 거절하기가 훨씬 직관적입니다.

**선택 컨텍스트** 역시 번거로움을 크게 줄여 줍니다. 코드 일부를 선택한 뒤 Claude를 호출하면 플러그인이 파일 경로와 선택 범위를 자동으로 전달하므로, "지금 `UserService.java`의 50~75번째 줄을 보고 있다"고 일일이 설명할 필요가 없습니다.

### 2.2 설치 및 사용 방법

**사전 조건**: 먼저 Claude Code CLI를 설치해야 합니다.

```bash
# Claude Code CLI 설치
npm install -g @anthropic-ai/claude-code
```

**플러그인 설치**: IDE에서 `Settings` → `Plugins` → `Marketplace`로 이동해 "Claude Code [Beta]"를 검색한 뒤 Install을 클릭하고 IDE를 재시작합니다.

실행 방법은 두 가지가 있으며, 첫 번째 방법을 권장합니다.

```bash
# 방법 1: IDE 내장 터미널에서 시작(권장)
# IDE의 내장 터미널을 열고 프로젝트 루트 디렉터리에서 다음 명령 실행:
claude

# 방법 2: 외부 터미널에서 IDE 연결
claude
> /ide
```

첫 번째 방법을 권장하는 이유는 모든 IDE 통합 기능이 자동으로 활성화되기 때문입니다. 두 번째 방법은 `/ide` 명령어를 추가로 실행해 수동으로 연결해야 하며, Claude를 실행하는 디렉터리와 IDE에서 연 프로젝트의 루트 디렉터리가 반드시 일치해야 합니다.

### 2.3 설정 및 특수 환경

**Claude Code 측 설정**

Diff 뷰어가 정상 동작하도록 하려면 diff tool을 `auto`로 설정해 Claude가 IDE 환경을 자동으로 감지하게 해야 합니다.

```bash
claude
> /config
# diff tool을 auto로 설정
```

**플러그인 측 설정**

경로: `Settings` → `Tools` → `Claude Code [Beta]`

| 설정 항목 | 설명 | 플랫폼 제한 |
|--------|------|---------|
| Claude command | Claude 명령어 경로를 직접 지정 (`claude`, `/usr/local/bin/claude`, `npx @anthropic/claude` 등 지원) | 없음 |
| Suppress notification for Claude command not found | 체크 시 "claude 명령어를 찾을 수 없음" 알림을 표시하지 않음 | 없음 |
| Enable using Option+Enter for multi-line prompts | 활성화 시 Option+Enter로 프롬프트 줄바꿈 가능. Option 키가 의도치 않게 캡처되는 경우 비활성화 필요(터미널 재시작 필요) | macOS 전용 |
| Enable automatic updates | 플러그인 업데이트를 자동으로 확인 및 설치하며 IDE 재시작 시 적용 | 없음 |

**ESC 키 충돌 해결**

JetBrains 터미널에는 ESC 키를 누르면 포커스가 터미널에서 에디터로 돌아가는 기본 동작이 있습니다. 이는 Claude Code를 쓸 때 꽤 치명적인 불편을 유발합니다. Claude의 출력을 중단하려고 ESC를 눌렀는데 포커스만 에디터로 넘어가고 Claude는 계속 실행되기 때문입니다.

해결 방법은 다음과 같습니다.

1. `Settings` → `Tools` → `Terminal`로 이동합니다.
2. 아래 두 가지 방법 중 하나를 선택합니다.
   - "Move focus to the editor with Escape" 옵션의 체크를 해제합니다.
   - 또는 "Configure terminal keybindings"를 클릭해 "Switch focus to Editor" 단축키를 삭제합니다.

**원격 개발(Remote Development)**

JetBrains의 원격 개발 기능(예: SSH로 원격 서버에 접속해 코딩하는 환경)을 사용할 때는 **플러그인을 로컬 클라이언트가 아니라 원격 호스트에 설치해야 합니다**. 가장 흔하게 발생하는 설정 실수입니다.

설치 경로: `Settings` → `Plugin (Host)`

**WSL 환경**

Windows Subsystem for Linux 환경에서는 터미널, 네트워크 모드, 방화벽 규칙 등에 대한 추가 설정이 필요할 수 있습니다. 자세한 절차는 공식 [WSL 문제 해결 가이드](https://code.claude.com/docs/ko/setup)를 참고하시기 바랍니다.

**보안 위험: auto-edit 모드**

공식 문서에서는 auto-edit 모드를 활성화하면 Claude가 IDE 설정 파일을 수정할 수 있으며, 이 파일들은 IDE가 시작될 때 자동으로 실행될 수 있다고 명시적으로 경고합니다. 따라서 평소에는 수동 승인 모드(manual approve)를 유지하고, 충분히 신뢰할 수 있는 프롬프트 작업에 한해서만 자동 편집을 사용하는 것을 권장합니다.

---

## 3. hippo의 실전 경험

> 💬 hippo: 실제 사용 과정에서 겪었던 시행착오를 정리했습니다.

### 3.1 플러그인을 설치했는데 Diff 뷰가 동작하지 않음

처음 사용할 때 PyCharm에 플러그인을 설치한 뒤 외부 터미널(iTerm2)에서 `claude`를 실행했습니다. 그랬더니 코드 변경 사항이 터미널에 일반 텍스트로만 출력되고 Diff 뷰어가 전혀 열리지 않았습니다.

원인은 단순했습니다. 외부 터미널에서 실행하면 Claude가 IDE 환경을 감지하지 못하기 때문입니다. 해결책은 IDE 내장 터미널에서 실행하거나, 외부 터미널에서 실행한 뒤 매번 `/ide` 명령어로 수동 연결하는 것입니다. 이후로는 JetBrains를 쓸 때 무조건 내장 터미널에서 Claude를 실행하는 습관을 들였습니다.

### 3.2 IDE가 ESC 키를 가로채는 문제

이 문제 때문에 한동안 꽤 애를 먹었습니다. 터미널에서 Claude의 출력을 멈추려고 ESC를 눌렀는데, 포커스가 에디터로 바로 튀어 버리고 Claude의 출력은 계속 쏟아져 나왔습니다. 확인해 보니 JetBrains Terminal의 기본 단축키 충돌 때문이었고, 2.3절에서 설명한 방법대로 ESC 포커스 전환 설정을 해제한 뒤에야 해결되었습니다.

### 3.3 원격 개발 환경에서 플러그인이 인식되지 않음

IntelliJ의 SSH 원격 개발 기능으로 서버에 접속해 작업할 때, 로컬에만 플러그인을 설치해 두었더니 연동 기능이 전혀 동작하지 않았습니다. 한참 헤맨 끝에 원격 개발 환경에서는 플러그인을 로컬이 아닌 원격 호스트에 설치해야 한다는 사실을 알게 되었습니다. `Settings` → `Plugin (Host)`에서 설치하자 곧바로 정상 동작했습니다. 공식 문서에도 분명히 적혀 있는 내용이지만, 처음 사용할 때는 놓치기 쉬운 함정입니다.

### 3.4 auto-edit 모드 사용 시 보안 팁

예전에 편의성 때문에 auto-edit 모드를 켜 두고 사용한 적이 있는데, 실제로 Claude가 `.idea/` 디렉터리 아래의 설정 파일을 수정하는 경우가 있었습니다. 당장 문제가 생기지는 않았지만, IDE가 시작될 때 설정 파일이 자동 실행된다는 점을 생각하면 보안상 부담이 있습니다. 지금은 평소 수동 승인 모드로만 사용하고, 대규모 리팩터링처럼 반복 수정이 많은 작업에서만 잠시 auto-edit을 켰다가 작업이 끝나면 바로 끄는 방식으로 운용하고 있습니다.

---

## 4. 자주 묻는 질문

### 플러그인이 동작하지 않거나 IDE가 감지되지 않음

다음 순서대로 점검해 보시기 바랍니다.

1. IDE 내장 터미널에서 `claude`를 실행했는지, 현재 작업 디렉터리가 프로젝트 루트 디렉터리인지 확인합니다.
2. IDE 설정에서 플러그인이 활성화되어 있는지 확인합니다(`Settings` → `Plugins` → `Installed`).
3. IDE를 완전히 종료한 뒤 재시작합니다(간혹 두 번 재시작해야 정상 적용되는 경우가 있습니다).
4. 원격 개발 환경이라면 플러그인이 원격 호스트에 설치되어 있는지 확인합니다(`Settings` → `Plugin (Host)`).
5. WSL 사용자는 [WSL 문제 해결 가이드](https://code.claude.com/docs/ko/setup)를 참고합니다.

### 명령어를 찾을 수 없음(command not found)

Claude 아이콘을 클릭했을 때 "command not found" 오류가 표시된다면 CLI가 제대로 설치되지 않았거나 `PATH`에 등록되지 않은 상태입니다.

```bash
# CLI 설치 여부 확인
npm list -g @anthropic-ai/claude-code
```

CLI가 이미 설치되어 있는데도 IDE에서 찾지 못한다면, 플러그인 설정(`Settings` → `Tools` → `Claude Code [Beta]`)에서 `/usr/local/bin/claude`처럼 Claude 명령어의 전체 경로를 직접 지정해 주시기 바랍니다. WSL 사용자는 해당 환경에 맞는 WSL 명령어 형식을 사용해야 합니다.

---

## 5. 요약

JetBrains 플러그인의 핵심 가치는 **Diff 뷰어 통합**과 **자동 컨텍스트 공유**입니다. 이 두 기능 덕분에 Claude Code는 "터미널 안의 독립 도구"에서 "IDE의 일부"로 거듭납니다. 현재 플러그인은 아직 Beta 단계라 간혹 터미널 출력 떨림이나 포커스 이탈 같은 소소한 이슈가 발생하지만, 핵심 기능은 안정적으로 사용할 수 있습니다.

마지막으로 기억해 둘 네 가지 포인트입니다. 내장 터미널에서 실행하는 것이 핵심이며, ESC 키 충돌은 미리 해결해 두고, 원격 개발 시에는 원격 호스트에 플러그인을 설치해야 하며, auto-edit 모드는 신중하게 사용하시기 바랍니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Chrome에서 Claude Code 사용하기(베타)](/ko/2026/03/25/ai-tools/official-docs/browser-control/)
- 다음 글: [공식 문서 정독: Claude Code 웹 버전](/ko/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/)

---

*이 글은 [JetBrains IDEs - Claude Code Docs](https://code.claude.com/docs/ko/jetbrains)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-03-31*
