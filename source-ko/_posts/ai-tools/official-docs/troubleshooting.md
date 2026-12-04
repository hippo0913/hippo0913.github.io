---
title: "공식 문서 정독: 문제 해결"
date: 2026-03-05 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - 엔지니어링 실전
categories: [AI 도구 시리즈]
series: claude-code
series_index: 24
description: "설치 실패, 명령어 인식 불가, 검색 미작동, 반복적인 권한 승인 팝업까지. 이 글에서는 Claude Code 공식 문제 해결 문서를 정독하며 네이티브 설치, /doctor 진단, WSL 이슈, ripgrep 의존성, IDE 통합 등 핵심 점검 경로를 정리합니다."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/ko/troubleshooting
---

> 💬 hippo: Claude Code를 쓰다 보면 설치 실패, 로그인 오류, 검색 미작동, IDE 연결 끊김 같은 문제를 피할 수 없습니다. 이 글은 공식 문제 해결(Troubleshooting) 문서에서 가장 실용적인 내용만 추려 정리한 '응급 매뉴얼'입니다. 오류가 발생하면 가장 먼저 여기부터 확인해 보시기 바랍니다.

---

## 1. 이 기능은 무엇인가

Troubleshooting 페이지는 Claude Code 공식 문제 해결 가이드로, 설치, 인증, 성능, IDE 통합, Markdown 포맷 등 사용 중 마주할 수 있는 거의 모든 일반적인 문제를 다룹니다.

핵심 접근 방식은 단순합니다. **먼저 진단(`/doctor`) → 자주 발생하는 문제 확인 → 해결되지 않으면 버그 제보** 순서입니다. `/doctor`는 Claude Code에 내장된 상태 점검 도구로, 설치 유형, 버전, 검색 기능, 자동 업데이트 상태, 유효하지 않은 설정 파일, MCP 서버 오류, 컨텍스트 사용량 경고 등 수많은 항목을 자동으로 검사합니다. 대부분의 경우 `/doctor`를 한 번 실행하는 것만으로 원인을 바로 특정할 수 있습니다.

<!-- more -->

---

## 2. 공식 가이드 정독

### 2.1 설치 문제: 네이티브 설치 vs npm 설치

공식 문서에서는 현재 **네이티브 설치(Native Installation)를 강력히 권장합니다.** npm이나 Node.js에 의존하지 않는 방식으로, 한 줄의 명령어만으로 설치할 수 있으며 설치 스크립트가 운영체제와 CPU 아키텍처를 자동으로 인식합니다.

```bash
# macOS / Linux / WSL 네이티브 설치
curl -fsSL https://claude.ai/install.sh | bash
```

```powershell
# Windows PowerShell 네이티브 설치
irm https://claude.ai/install.ps1 | iex
```

이전에 npm으로 설치했다면, 공식 마이그레이션 명령어로 한 번에 로컬 네이티브 설치로 전환할 수 있습니다(더 이상 `sudo`가 필요하지 않습니다).

```bash
claude /migrate
```

두 설치 방식을 비교하면 다음과 같습니다.

| 비교 항목 | 네이티브 설치 | npm 설치 |
|--------|---------|---------|
| 의존성 | 없음(단독 실행형) | Node.js 18+ 필요 |
| 설치 명령어 | `curl ... \| bash` | `npm install -g @anthropic-ai/claude-code` |
| 권한 | 사용자 수준, `sudo` 불필요 | `sudo`가 필요할 수 있음 |
| 업데이트 방식 | 자동 업데이트 | 수동 `npm update` |
| 공식 권장 여부 | 권장 | 지원은 유지되나 비권장 |

**WSL 환경의 함정**: WSL 환경에서는 OS 감지 오류, Node 미인식, nvm 버전 충돌 같은 특유의 설치 문제가 발생합니다. 핵심 원인은 WSL이 기본적으로 Windows의 PATH를 그대로 가져오기 때문에 Windows 쪽 nvm/npm이 Linux 버전보다 우선순위를 차지하기 때문입니다. 해결 방법은 셸 설정 파일에서 nvm이 올바르게 로드되도록 구성하는 것입니다.

```bash
# ~/.bashrc 또는 ~/.zshrc에 추가
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
[ -s "$NVM_DIR/bash_completion" ] && . "$NVM_DIR/bash_completion"
```

설정을 반영한 뒤 `which npm`으로 확인해 보시기 바랍니다. `/mnt/c/`로 시작하는 Windows 경로가 아니라 `/usr/`로 시작하는 Linux 경로를 가리켜야 합니다.

### 2.2 권한 및 인증

**반복적인 권한 승인 프롬프트**: 명령어를 실행할 때마다 매번 수동으로 승인해야 한다면 `/permissions` 명령어로 자동 허용할 도구를 설정할 수 있습니다. 예를 들어 프로젝트에서 `hexo` 명령어를 자주 실행해야 한다면 `/permissions`에 허용 규칙을 추가해 두면 이후 매번 확인을 누를 필요가 없습니다.

**인증 문제**: 로그인에 문제가 생기면 다음 순서대로 점검합니다. 먼저 `/logout`으로 로그아웃한 뒤 Claude Code를 종료하고, 다시 실행해 로그인합니다. 브라우저가 자동으로 열리지 않는다면 `c` 키를 눌러 OAuth URL을 클립보드에 복사한 뒤 브라우저에 직접 붙여넣으시기 바랍니다.

위 방법으로도 해결되지 않는다면, 가장 확실한 방법은 인증 파일을 직접 삭제해 처음부터 다시 인증하는 것입니다.

```bash
rm -rf ~/.claude/auth.json
claude
```

파일을 삭제한 뒤 `claude`를 다시 실행하면 전체 인증 절차가 처음부터 시작됩니다.

로그인 후 `403 Forbidden` 오류가 발생한다면 계정 유형에 따라 확인 항목이 다릅니다. Claude Pro/Max 사용자는 `claude.ai/settings`에서 구독이 유효한지 확인해야 하며, Console 사용자는 계정에 "Claude Code" 또는 "Developer" 역할이 할당되어 있는지 확인해야 합니다.

### 2.3 성능 및 안정성

**높은 CPU / 메모리 사용량**: 장시간 사용하면 Claude Code가 메모리를 많이 점유하며 느려질 수 있습니다. 세 가지 습관으로 완화할 수 있습니다. 주기적으로 `/compact`로 컨텍스트를 압축하고, 규모가 큰 작업 사이에는 세션을 재시작하며, `node_modules/`와 빌드 산출물 디렉터리를 `.gitignore`에 추가해 불필요한 인덱싱을 방지하는 것입니다.

**검색 기능 미작동**: 매우 자주 발생하는 문제입니다. Claude Code의 검색 기능, `@file` 참조, 커스텀 에이전트, 커스텀 슬래시 명령어는 모두 ripgrep에 의존합니다. 검색 기능이 정상적으로 동작하지 않는다면 시스템 레벨에 ripgrep을 설치하고 환경 변수를 설정해야 합니다.

```bash
# 플랫폼별 ripgrep 설치
brew install ripgrep        # macOS
sudo apt install ripgrep    # Ubuntu/Debian
winget install BurntSushi.ripgrep.MSVC  # Windows
```

```bash
# Claude Code가 내장 버전 대신 시스템 ripgrep을 사용하도록 지정
export USE_BUILTIN_RIPGREP=0
```

**WSL 검색 속도 저하**: WSL에서 `/mnt/c/` 하위의 파일을 다루면 파일 시스템 경계를 넘나드는 성능 저하가 발생합니다. 가장 간단한 해결책은 프로젝트를 Windows 마운트 디렉터리가 아닌 Linux 파일 시스템(`/home/` 하위)에 두는 것입니다.

**Markdown 포맷 문제**: Claude Code가 간혹 언어 태그가 빠진 코드 블록(예: ` ```bash ` 대신 ` ``` `)을 생성할 때가 있습니다. 이 경우 프롬프트에 "properly formatted markdown with language-tagged code blocks"라고 명시하거나, `CLAUDE.md`에 포맷 규칙을 미리 작성해 두거나, 후처리 Hooks를 설정해 자동으로 수정되도록 구성할 수 있습니다.

### 2.4 IDE 통합 문제

**WSL2에서 JetBrains IDE가 감지되지 않는 문제**: WSL2의 NAT 네트워크 모드에서 Linux와 Windows 간 통신이 막혀 발생하는 경우가 많습니다. 해결 방법은 두 가지입니다.

첫 번째 방법은 관리자 권한 PowerShell로 Windows 방화벽을 설정해 WSL2 서브넷 트래픽을 허용하는 것입니다.

두 번째 방법은 미러링(Mirrored) 네트워크 모드로 전환하는 것입니다. Windows 사용자 디렉터리에 `.wslconfig` 파일을 생성하거나 수정합니다.

```ini
[wsl2]
networkingMode=mirrored
```

저장한 뒤 `wsl --shutdown`을 실행해 WSL을 재시작하면 적용됩니다. 미러링 모드에서는 WSL과 Windows가 네트워크 스택을 공유하므로 대부분의 연결 문제가 자연스럽게 사라집니다.

**JetBrains 터미널에서 ESC 키가 동작하지 않는 문제**: 단축키 충돌 때문입니다. Settings → Tools → Terminal로 이동해 "Move focus to the editor with Escape" 체크를 해제하거나, 키맵 설정에서 "Switch focus to Editor" 단축키 바인딩을 제거하시기 바랍니다.

Windows IDE 통합 문제를 공식 채널에 제보할 때는 다음 정보를 함께 제공해야 합니다.

| 항목 | 설명 |
|--------|------|
| 환경 유형 | 네이티브 Windows (Git Bash) 또는 WSL1/WSL2 |
| WSL 네트워크 모드 | NAT 또는 미러링(WSL 사용자 한정) |
| IDE 이름 및 버전 | 예: IntelliJ IDEA 2024.1 |
| Claude Code 확장 버전 | IDE 플러그인 설정에서 확인 |
| Shell 유형 | Bash, Zsh, PowerShell 등 |

---

## 3. hippo의 실전 경험

> 💬 hippo: 아래는 제가 실제로 사용하면서 겪었던 시행착오와 해결 경험입니다.

### 3.1 네트워크 문제: 중국 본토 사용자의 필수 점검

중국 본토에서 Claude Code를 사용할 때는 네트워크 연결이 첫 번째 관문입니다. 설치 단계의 `curl -fsSL https://claude.ai/install.sh | bash`부터 연결되지 않을 수 있고, 평소 API 요청을 보낼 때도 안정적인 프록시가 필요합니다.

저는 셸 설정 파일에 프록시 환경 변수를 지정해 두고 사용합니다.

```bash
# ~/.zshrc 또는 ~/.bashrc에 추가
export HTTP_PROXY=http://127.0.0.1:7890
export HTTPS_PROXY=http://127.0.0.1:7890
```

이렇게 설정해 두면 설치 과정과 일상적인 API 호출 모두 프록시를 경유하게 됩니다. 사용 중인 프록시에 인증이 필요하거나 비표준 포트를 쓴다면 환경에 맞게 수정하시기 바랍니다.

### 3.2 사내 네트워크 환경의 TLS 인증서 트러블슈팅

사내 네트워크에서 TLS 핸드셰이크 실패를 겪은 적이 있으며, 오류 메시지는 `unable to get local issuer certificate`였습니다. 회사가 자체 서명(Self-signed) CA를 사용해 중간자(MITM) 프록시를 운영하고 있는데, Node.js가 해당 CA를 신뢰하지 않아 발생한 문제였습니다.

해결 방법은 `NODE_EXTRA_CA_CERTS` 환경 변수로 사내 CA 인증서 경로를 지정하는 것입니다.

```bash
export NODE_EXTRA_CA_CERTS=/path/to/corporate-ca.pem
```

CA 인증서는 사내 IT 팀에 요청하거나 브라우저에서 직접 내보낼 수 있습니다. 브라우저 설정 → 인증서 관리에서 회사 루트 인증서를 찾아 PEM 형식으로 내보내면 됩니다.

### 3.3 `/doctor` 실전 진단 사례

한 번은 검색 기능이 갑자기 먹통이 되고 `@file` 참조에서도 오류가 발생한 적이 있습니다. `/doctor`를 실행해 보니 시스템 업그레이드 과정에서 내장 ripgrep이 실수로 덮어씌워져 손상된 것을 즉시 찾아낼 수 있었습니다. 시스템 레벨에 ripgrep을 설치하고 `USE_BUILTIN_RIPGREP=0`을 설정하자 바로 정상으로 돌아왔습니다.

**권장 사항**: 어떤 이상 현상이든 발생하면 먼저 `/doctor`를 실행하시기 바랍니다. 설치 유형과 버전, 검색 기능 상태, 자동 업데이트 상태, 잘못된 설정 파일, MCP 서버 설정 오류, 컨텍스트 사용량 경고 등을 한 번에 진단해 주므로 수동으로 원인을 추적하는 시간을 크게 줄일 수 있습니다.

---

## 4. 자주 묻는 질문

**Q: 네이티브 설치와 npm 설치를 함께 사용할 수 있습니까?**
A: 권장하지 않습니다. 이전에 npm으로 설치했다면 먼저 `npm uninstall -g @anthropic-ai/claude-code`로 제거한 뒤 네이티브 설치를 진행하거나, `claude /migrate`로 바로 마이그레이션하는 것이 좋습니다.

**Q: WSL에서 설치 도중 `Killed` 메시지가 뜨며 종료되면 어떻게 해야 합니까?**
A: Linux OOM Killer가 프로세스를 강제 종료한 것으로, 메모리가 부족하다는 뜻입니다(Claude Code는 최소 4 GB RAM이 필요합니다). 스왑(Swap) 공간을 추가한 뒤 다시 시도해 보시기 바랍니다.

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
```

**Q: 설정 파일은 어디에 있으며, 어떻게 초기화합니까?**
A: 사용자 전역 설정은 `~/.claude/settings.json`, 프로젝트 단위 설정은 `.claude/settings.json`, 전역 상태(OAuth, MCP 등)는 `~/.claude.json`에 저장됩니다. 인증만 초기화하려면 `rm -rf ~/.claude/auth.json`을, 모든 설정을 초기화하려면 `rm -rf ~/.claude/`를 실행하면 됩니다(주의해서 실행하시기 바랍니다).

---

## 5. 요약

**문제가 발생하면 가장 먼저 `/doctor`를 실행하시기 바랍니다. 대부분의 흔한 장애를 자동으로 진단해 줍니다. 설치 문제는 네이티브 설치를 우선 사용하고, 검색 문제는 ripgrep을 설치하며, 권한 문제는 `/permissions`로, 인증 문제는 `auth.json`을 삭제해 처음부터 다시 진행하면 됩니다.** 그래도 해결되지 않는다면 `/bug` 명령어로 제보하시기 바랍니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: 엔터프라이즈 배포 개요](/ko/2026/03/06/ai-tools/official-docs/third-party-integrations/)
- 다음 글: [공식 문서 정독: CLI 레퍼런스](/ko/2026/03/04/ai-tools/official-docs/cli-reference/)

---

*이 글은 [Troubleshooting](https://code.claude.com/docs/ko/troubleshooting) 공식 문서를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-03-31*
