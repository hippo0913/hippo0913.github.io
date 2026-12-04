---
title: "공식 문서 정독: Claude Code 설치 및 설정"
date: 2026-03-27 23:00:00
updated: 2026-04-09 02:00:00
tags:
  - Claude Code
  - 워크플로우 및 입문
categories: [AI 도구 시리즈]
series: claude-code
series_index: 4
description: "Claude Code의 시스템 요구 사항, 멀티 플랫폼 설치 방법, 자동 업데이트 설정, 버전 관리 및 제거 방법을 정리합니다."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/ko/setup
---

> 💬 hippo: 이 글은 시리즈의 네 번째 편입니다. 설치는 단순해 보이지만 몇 가지 핵심 선택지가 있습니다. 네이티브 설치를 쓸지 npm을 쓸지, 업데이트 정책은 어떻게 설정할지 고민될 수 있습니다. 이 글에서 올바른 결정을 내릴 수 있도록 정리해 드립니다.

---

## 1. 이 문서는 무엇을 다루는가

이 페이지는 Claude Code의 **설치 가이드**로, 시스템 요구 사항부터 설치, 검증, 업데이트, 제거까지 전체 라이프사이클을 다룹니다. 핵심은 단 하나입니다. **네이티브 설치(Native Install)를 사용하고, npm은 사용하지 않는 것입니다.** 네이티브 설치는 더 빠르고 별도 의존성이 없으며 백그라운드 자동 업데이트를 지원합니다. npm 방식은 지원이 중단(deprecated)되었습니다.

<!-- more -->

---

## 2. 공식 튜토리얼 정독

### 2.1 시스템 요구 사항 및 설치 방법

**시스템 요구 사항 한눈에 보기:**

| 항목 | 요구 사항 |
|------|------|
| 운영체제 | macOS 13.0+, Windows 10 1809+ 또는 Windows Server 2019+, Ubuntu 20.04+, Debian 10+, Alpine 3.19+ |
| 하드웨어 | 4 GB+ RAM, x64 또는 ARM64 프로세서 |
| 네트워크 | 인터넷 연결 필요(Anthropic 지원 국가/지역) |
| Shell | Bash, Zsh, PowerShell 또는 CMD |

**네이티브 설치(권장):**

```bash
# macOS / Linux / WSL
curl -fsSL https://claude.ai/install.sh | bash

# Windows PowerShell
irm https://claude.ai/install.ps1 | iex

# Windows CMD
curl -fsSL https://claude.ai/install.cmd -o install.cmd && install.cmd && del install.cmd
```

네이티브 설치는 바이너리 파일을 `~/.local/bin/claude`에 배치합니다. Node.js에 의존하지 않아 npm 방식보다 실행 속도가 2~3배 빠르며, 백그라운드 자동 업데이트도 지원합니다. 설치 스크립트는 플랫폼 아키텍처(`x86_64` 또는 `arm64`)를 자동으로 감지해 해당하는 사전 컴파일 바이너리를 다운로드합니다.

macOS 사용자는 Homebrew(`brew install --cask claude-code`)를, Windows 사용자는 WinGet(`winget install Anthropic.ClaudeCode`)을 사용할 수도 있습니다. 다만 이 두 방식은 자동 업데이트를 지원하지 않으므로 `claude update`로 수동 업데이트해야 합니다.

**npm 설치에 관하여:** `npm install -g @anthropic-ai/claude-code`는 과거 유일한 설치 방식이었지만 현재는 지원이 중단되었습니다. npm 방식은 Node.js 18+ 환경이 필요하고 실행할 때마다 전체 Node 런타임을 로드하므로 체감상 확실히 느립니다. 아직 npm 방식을 사용 중이라면 빠르게 마이그레이션하는 것을 권장합니다(3장의 실전 경험 참고).

**인증 요구 사항:** Claude Code를 사용하려면 Pro, Max, Teams, Enterprise 또는 Console 계정이 필요합니다. **무료 계정은 사용할 수 없습니다.** 또한 Amazon Bedrock, Google Vertex AI, Microsoft Foundry 같은 서드파티 API를 통한 사용도 지원합니다. 기업 사용자나 AWS/GCP 계정을 보유한 개발자에게 적합하며, API 호출량 기준으로 과금됩니다.

### 2.2 플랫폼별 특수 설정

**Windows 사용자에게는 세 가지 선택지가 있습니다.**

- **네이티브 Windows + Git Bash**: 먼저 [Git for Windows](https://gitforwindows.org/)를 설치한 뒤 일반적인 방법으로 설치합니다. Claude Code가 Git Bash를 찾지 못하는 경우 경로를 직접 지정해야 합니다.

```json
// ~/.claude/settings.json
{
  "env": {
    "CLAUDE_CODE_GIT_BASH_PATH": "C:\\Program Files\\Git\\bin\\bash.exe"
  }
}
```

- **WSL2**: WSL2 환경에서 Linux용 Claude Code를 실행합니다. 샌드박스(프로그램이 접근할 수 있는 시스템 리소스를 제한하는 격리 메커니즘)를 지원한다는 장점이 있습니다. **WSL 1과 WSL 2 모두 지원**하지만, WSL 1에서는 샌드박스를 사용할 수 없습니다.

이 밖에도 Windows용 Claude Code는 **PowerShell 네이티브 실행**(프리뷰 기능)을 지원하여 Git Bash 없이도 PowerShell에서 직접 명령을 실행할 수 있습니다. 자세한 내용은 PowerShell tool 문서를 참고하시기 바랍니다.

**Alpine / musl 배포판**은 추가 설정이 필요합니다. Alpine은 주류인 glibc 대신 경량 C 표준 라이브러리인 musl libc를 사용하므로 필요한 의존성을 수동으로 설치해야 합니다.

```bash
apk add libgcc libstdc++ ripgrep
```

그런 다음 `settings.json`에서 내장 ripgrep을 비활성화합니다.

```json
{
  "env": {
    "USE_BUILTIN_RIPGREP": "0"
  }
}
```

**설치 정상 여부 확인:**

```bash
claude          # 대화형 인터페이스 시작
claude doctor   # 설치 및 설정 상태 정밀 진단
```

`claude doctor`는 바이너리 무결성, Shell 설정, 네트워크 연결 상태, 인증 상태 등을 점검하므로 문제 해결의 첫 단계로 유용합니다.

### 2.3 업데이트 및 버전 관리

네이티브 설치는 기본적으로 백그라운드 자동 업데이트가 활성화되어 있습니다. 새 버전이 백그라운드에서 다운로드되어 다음 실행 시 적용되므로, 현재 진행 중인 세션에는 영향을 주지 않습니다.

**업데이트 채널 설정:**

| 파라미터 | 값 | 설명 |
|------|------|------|
| `autoUpdatesChannel` | `"latest"`(기본값) | 새 기능을 즉시 받아볼 수 있음 |
| `autoUpdatesChannel` | `"stable"` | 약 1주일 지연 배포되며, 심각한 회귀(regression)가 있는 버전을 건너뜀 |

`stable` 채널로 전환하려면 다음과 같이 설정합니다.

```json
{
  "autoUpdatesChannel": "stable"
}
```

Claude Code 안에서 `/config`를 입력한 뒤 "자동 업데이트 채널" 항목에서 설정할 수도 있습니다.

**자동 업데이트 비활성화**(버전을 고정해야 하는 환경에 적합):

```json
{
  "env": {
    "DISABLE_AUTOUPDATER": "1"
  }
}
```

**수동 업데이트 및 특정 버전 설치:**

```bash
claude update                                          # 최신 버전으로 수동 업데이트
curl -fsSL https://claude.ai/install.sh | bash -s stable   # stable 채널 버전 설치
curl -fsSL https://claude.ai/install.sh | bash -s 1.0.58   # 특정 버전 지정 설치
```

**바이너리 무결성 검증:** 모든 릴리스에는 각 플랫폼 바이너리의 SHA256 체크섬이 담긴 `manifest.json`이 함께 제공됩니다. 이 manifest는 Anthropic의 GPG 키로 서명되어 있으므로, 서명을 검증하면 모든 바이너리의 무결성을 간접적으로 확인할 수 있습니다. 각 플랫폼별 네이티브 코드 서명 검증도 지원합니다.

- **macOS**: "Anthropic PBC"로 서명되었으며 Apple 공증(notarization)을 통과했습니다. `codesign --verify --verbose ./claude`로 검증합니다.
- **Windows**: "Anthropic, PBC"로 서명되어 있습니다. `Get-AuthenticodeSignature .\claude.exe`로 검증합니다.
- **Linux**: manifest 서명을 통해 검증하며, 바이너리 자체에는 별도의 코드 서명을 하지 않습니다.

**제거:**

```bash
# 네이티브 설치 제거(macOS / Linux / WSL)
rm -f ~/.local/bin/claude && rm -rf ~/.local/share/claude

# Windows PowerShell
Remove-Item -Path "$env:USERPROFILE\.local\bin\claude.exe" -Force
Remove-Item -Path "$env:USERPROFILE\.local\share\claude" -Recurse -Force

# Homebrew로 제거
brew uninstall --cask claude-code

# WinGet으로 제거
winget uninstall Anthropic.ClaudeCode

# 이전에 npm으로 설치했다면 함께 제거
npm uninstall -g @anthropic-ai/claude-code
```

대화 기록, 커스텀 프롬프트, 프로젝트 단위 설정을 포함한 모든 설정 파일을 완전히 정리하려면 아래 경로까지 추가로 삭제합니다.

```bash
rm -rf ~/.claude ~/.claude.json   # 전역 설정 및 대화 기록
rm -rf .claude .mcp.json          # 프로젝트 수준 설정(프로젝트 디렉터리에서 실행)
```

**주의:** `~/.claude/` 디렉터리에는 모든 대화 기록, 커스텀 지침, 권한 설정이 저장되어 있습니다. 유지해야 할 데이터가 있다면 제거하기 전에 반드시 백업하시기 바랍니다.

---

## 3. hippo의 실전 경험

> 💬 hippo: 실제 사용하면서 겪은 시행착오를 정리했습니다.

### 3.1 npm에서 네이티브 설치로 마이그레이션할 때의 시행착오

처음에는 `npm install -g @anthropic-ai/claude-code`로 설치해 사용했습니다. 이후 네이티브 설치로 전환하려고 `curl` 스크립트를 실행했는데, 터미널에 `claude`를 입력하면 여전히 이전 npm 버전이 실행되었습니다. 원인은 npm의 전역 bin 경로(`/usr/local/bin` 또는 nvm이 관리하는 경로)가 `PATH`에서 `~/.local/bin`보다 우선순위가 높았기 때문입니다.

해결 절차는 다음과 같습니다.

```bash
# 1. 먼저 네이티브 버전 설치
curl -fsSL https://claude.ai/install.sh | bash

# 2. npm 버전 완전 제거
npm uninstall -g @anthropic-ai/claude-code

# 3. 경로가 올바르게 가리키는지 확인
which claude   # ~/.local/bin/claude 가 출력되어야 함
claude --version
```

또 하나의 함정은 npm 버전을 제거한 뒤에도 `node_modules`에 이전 버전의 캐시 디렉터리가 남아 200 MB 이상을 차지하고 있었다는 점입니다. `rm -rf ~/.npm/_npx/`로 수동 정리하고 나서야 깔끔하게 비워졌습니다.

**빠른 마이그레이션 방법**: 공식 도구에 `claude install` 명령이 추가되어, 기존 npm 설치가 있는 상태에서도 네이티브 바이너리를 바로 함께 설치한 뒤 npm 버전을 제거할 수 있습니다. 전체 마이그레이션 체크리스트는 다음과 같습니다.

```bash
# 전체 마이그레이션 절차
npm uninstall -g @anthropic-ai/claude-code  # 1. npm 버전 제거
rm -rf ~/.npm/_npx/                          # 2. npm 캐시 정리
curl -fsSL https://claude.ai/install.sh | bash  # 3. 네이티브 버전 설치
which claude   # 4. 경로가 ~/.local/bin/claude 인지 확인
claude --version  # 5. 버전 번호가 정상인지 확인
```

### 3.2 stable vs latest 채널의 실제 차이

처음에는 `latest` 채널을 사용했는데, 한 번 업데이트한 뒤 `claude doctor`에서 shell hook 관련 warning이 발생했고 `.claude/settings.json` 형식도 바뀌어 새 필드가 추가되어 있었습니다. 30분 넘게 원인을 추적한 끝에 하위 호환성이 깨지는 변경(breaking change) 때문이라는 사실을 알게 되었습니다.

`stable` 채널로 전환한 뒤에는 이런 문제가 다시 발생하지 않았습니다. `stable`은 약 일주일 늦게 배포되면서 심각한 회귀가 있는 버전을 커뮤니티 차원에서 걸러 줍니다. 방금 출시된 최신 기능이 꼭 필요한 경우가 아니라면 `stable`이 훨씬 안정적인 선택입니다.

개인 개발은 물론 팀 협업 환경에서도(버전 불일치로 인한 설정 충돌을 막기 위해) `stable`을 권장합니다. 방금 수정된 특정 버그를 테스트해야 할 때만 일시적으로 `latest`로 전환하는 편이 좋습니다.

### 3.3 추천 설정 및 claude doctor 출력 해석

제 `~/.claude/settings.json` 설정은 다음과 같습니다.

```json
{
  "autoUpdatesChannel": "stable"
}
```

설정 항목은 딱 하나입니다. 구성을 단순하게 유지하고, 자동 업데이트가 `stable` 채널에서 조용히 동작하도록 맡겨 두었습니다.

`claude doctor`의 주요 점검 항목 해석:

| 점검 항목 | 정상 기준 | 실패 시 대처 방법 |
|--------|---------|-----------|
| Binary integrity | 버전 번호 표시 | 설치 스크립트 재실행 |
| Shell integration | hook 등록 완료 | `claude init` 실행 |
| Network | API 연결 정상 | 프록시/VPN 설정 확인 |
| Authentication | 로그인 상태 유효 | `claude` 실행 후 재로그인 |

---

## 4. 자주 묻는 질문

**Q: 네이티브 설치와 npm 설치는 정확히 무엇이 다릅니까?**

A: 네이티브 설치는 독립 실행형 바이너리 파일로, Node.js가 필요 없고 실행 속도가 2~3배 빠르며 백그라운드 자동 업데이트를 지원합니다. npm 설치는 지원이 중단되어 공식적으로 더 이상 권장하지 않습니다.

**Q: 무료 계정으로도 Claude Code를 사용할 수 있습니까?**

A: 사용할 수 없습니다. Pro(월 $20) 이상의 유료 계정이 필요합니다. 다만 AWS 계정이 있다면 Amazon Bedrock을 통해 API 호출량 기준 과금 방식으로 사용할 수 있습니다.

**Q: Windows에서는 WSL2와 네이티브 Git Bash 중 무엇을 선택해야 합니까?**

A: Windows에서 Linux 기반 개발을 한다면 WSL2를 선택하시기 바랍니다. 순수 Windows 개발 환경이라면 네이티브 Windows + Git Bash가 적합합니다. WSL2는 샌드박스를 지원한다는 추가 장점도 있습니다.

**Q: 이전 버전으로 롤백하려면 어떻게 해야 합니까?**

A: 설치 스크립트에 버전 번호를 지정해 설치합니다(`curl -fsSL https://claude.ai/install.sh | bash -s 1.0.58`). 롤백 후 자동 업데이트로 덮어쓰이지 않도록 `"DISABLE_AUTOUPDATER": "1"`을 함께 설정하는 것을 권장합니다.

---

## 5. 요약

상황별 설치 전략 요약:

| 시나리오 | 권장 방안 |
|------|---------|
| macOS / Linux | 네이티브 설치 + `stable` 채널 |
| Windows(Linux 개발) | WSL2 + 네이티브 설치 |
| Windows(순수 Windows 개발) | 네이티브 설치 + Git for Windows |
| 버전 고정이 필요한 환경 | 네이티브 설치 + `DISABLE_AUTOUPDATER` |
| Docker / CI 환경 | 특정 버전 번호 지정 설치 |

**핵심 원칙**: 네이티브 설치, `stable` 채널, 문제가 생기면 먼저 `claude doctor`를 실행하는 것입니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: 빠른 시작](/ko/2026/03/28/ai-tools/official-docs/claude-quickstart/)
- 다음 글: [공식 문서 정독: Claude Code 동작 원리](/ko/2026/03/25/ai-tools/official-docs/how-claude-code-works/)

---

*이 글은 [Claude Code 공식 문서 - 설치 및 설정](https://code.claude.com/docs/ko/setup)을 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-04-09*
