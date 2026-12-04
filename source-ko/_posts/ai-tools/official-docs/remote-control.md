---
title: "공식 문서 정독: Remote Control 원격 제어"
date: 2026-03-10 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP 및 도구 통합
categories: [AI 도구 시리즈]
series: claude-code
series_index: 19
description: "Remote Control을 사용하면 스마트폰이나 브라우저로 컴퓨터에서 실행 중인 Claude Code 세션을 이어서 제어할 수 있습니다. 세션은 여전히 로컬에서 실행되며, 원격 기기는 일종의 '리모컨' 역할을 합니다."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/ko/remote-control
---

> 💬 hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다.

---

## 1. 이 기능은 무엇인가

컴퓨터에서 Claude Code로 코드를 작성하다가 중간에 소파에 누워 쉬고 싶어진 상황을 떠올려 보십시오. 이때 스마트폰을 꺼내 Claude 앱을 열기만 하면 방금 하던 대화를 그대로 이어갈 수 있습니다. 이것이 바로 Remote Control(원격 제어)입니다.

**핵심 원리**: Claude Code 세션은 항상 사용자의 로컬 컴퓨터에서 실행되며, 스마트폰이나 브라우저는 단순한 원격 창구 역할만 합니다. 즉, 로컬 파일 시스템, MCP 서버(AI가 외부 도구와 연결되도록 지원하는 표준 프로토콜), 프로젝트 설정을 모두 그대로 사용할 수 있어 컴퓨터 앞에 앉아 작업하는 것과 차이가 없습니다.

Remote Control의 세 가지 핵심 장점은 다음과 같습니다.
- **완전한 로컬 환경 활용**: 로컬 파일, 도구 체인, MCP 설정을 빠짐없이 그대로 사용할 수 있습니다
- **멀티 디바이스 실시간 동기화**: 터미널, 브라우저, 스마트폰 세 환경의 메시지가 실시간으로 동기화됩니다
- **연결 끊김 시 자동 재연결**: 컴퓨터가 절전 모드에 들어가거나 네트워크가 일시적으로 불안정해져도 복구되면 자동으로 세션을 이어갑니다

**Claude Code 웹 버전과의 차이점**: 두 기능 모두 claude.ai/code 인터페이스를 사용하지만 본질적으로 다릅니다. Remote Control은 사용자의 로컬 컴퓨터에서 실행되어 기존 환경을 온전히 유지하는 반면, 웹 버전은 Anthropic 클라우드에서 실행되므로 GitHub에서 코드를 클론해야 하며 MCP와 프로젝트 설정도 다시 구성해야 합니다.

<!-- more -->

---

## 2. 공식 가이드 정독

### 2.1 사전 준비 사항

시작하기 전에 로컬 환경이 아래 조건을 충족하는지 확인합니다.

| 요구 사항 | 설명 |
|------|------|
| 구독 플랜 | Pro, Max, Team, Enterprise에서 사용 가능합니다. **API Key는 지원하지 않습니다** |
| 인증 방식 | 반드시 claude.ai 계정으로 로그인해야 합니다. `claude`를 실행한 뒤 `/login`을 수행합니다 |
| 워크스페이스 신뢰 | 프로젝트 디렉터리에서 최소 한 번 이상 `claude`를 실행하고 신뢰 대화상자를 수락해야 합니다 |
| Team/Enterprise | 관리자가 관리자 설정에서 Remote Control 스위치를 활성화해야 합니다 |

### 2.2 세 가지 실행 방식

**방식 1: 서버 모드(장기 실행에 권장)**

프로젝트 디렉터리에서 `claude remote-control`을 실행하면 프로세스가 계속 실행된 상태로 원격 연결을 대기합니다. 터미널에 세션 URL이 표시되며, 스페이스바를 누르면 QR 코드를 확인할 수 있습니다.

```bash
# 서버 모드: 원격 연결을 대기하며 프로세스 유지
claude remote-control

# 세션 이름 사용자 지정
claude remote-control --name "My Project"

# worktree로 동시 세션 격리
claude remote-control --spawn worktree
```

서버 모드 옵션 설명:

| 옵션 | 설명 |
|------|------|
| `--name` | claude.ai/code 세션 목록에 표시될 사용자 지정 세션 제목을 설정합니다 |
| `--spawn` | 동시 세션 생성 모드를 지정합니다. `same-dir`(기본값, 동일 디렉터리 공유) 또는 `worktree`(독립된 git worktree) 중 선택합니다 |
| `--capacity` | 최대 동시 세션 수이며, 기본값은 32입니다 |
| `--verbose` | 상세한 연결 및 세션 로그를 출력합니다 |
| `--sandbox` / `--no-sandbox` | 샌드박스 격리 활성화/비활성화 옵션이며, 기본값은 비활성화입니다 |

**방식 2: 대화형 세션 + 원격 제어**

일반적인 대화형 세션을 시작하면서 동시에 원격 제어를 활성화합니다. 터미널에서 평소처럼 대화를 나누는 동시에 스마트폰이나 브라우저에서도 접속할 수 있습니다.

```bash
# 대화형 세션 + 원격 제어
claude --remote-control
# 또는 이름 지정
claude --remote-control "My Project"
# 축약형
claude --rc
```

**방식 3: 기존 세션에서 활성화**

이미 실행 중인 Claude Code 세션에서 임시로 원격 제어를 켜고 싶다면 명령어를 바로 입력하면 됩니다. 현재 대화 기록이 그대로 이어집니다.

```bash
# 기존 세션에서 원격 제어 활성화
/remote-control
# 축약형
/rc
# 이름 지정
/remote-control My Project
```

### 2.3 연결, 보안 및 문제 해결

**세 가지 연결 방식**:

1. **URL 직접 연결**: 터미널에 표시된 세션 URL을 원하는 브라우저에서 엽니다
2. **QR 코드 스캔**: 스마트폰으로 QR 코드를 스캔하면 Claude 앱으로 바로 이동합니다
3. **세션 목록에서 찾기**: claude.ai/code 또는 Claude 앱에서 세션 이름으로 찾습니다. 온라인 상태의 원격 세션에는 컴퓨터 아이콘과 초록색 점이 표시됩니다

아직 Claude 앱을 설치하지 않으셨다면 Claude Code에서 `/mobile`을 실행해 다운로드 QR 코드를 표시할 수 있습니다.

**네트워크 및 보안**: Remote Control은 아웃바운드 연결 모델을 채택하고 있습니다. 로컬 Claude Code는 HTTPS 아웃바운드 요청만 보내며 어떠한 인바운드 포트도 열지 않습니다. 모든 트래픽은 TLS로 암호화되어 전송되며, 용도별로 격리된 여러 단기 자격 증명을 사용해 각 자격 증명이 단일 목적에만 쓰이고 개별적으로 만료됩니다.

**전역 활성화**: 모든 대화형 세션이 시작될 때마다 자동으로 원격 제어에 등록되도록 하려면 `/config`를 실행해 'Enable Remote Control for all sessions' 항목을 `true`로 설정합니다.

**Remote Control vs Claude Code 웹 버전**:

| 비교 항목 | Remote Control | Claude Code 웹 버전 |
|--------|----------------|-------------------|
| 실행 위치 | 사용자의 로컬 컴퓨터 | Anthropic 클라우드 서버 |
| 파일 시스템 | 로컬 환경 전체 그대로 사용 | GitHub에서 클론 필요 |
| MCP 서버 | 로컬 설정 그대로 사용 | 클라우드에서 재설정 필요 |
| 도구 및 프로젝트 설정 | 모두 그대로 상속 | 새로 설정 필요 |
| 적합한 시나리오 | 로컬에서 진행 중인 작업 이어가기 | 로컬 환경이 필요 없는 간단한 작업 |

---

## 3. hippo의 실전 경험

> 💬 hippo: 아래는 제가 실제로 사용하면서 겪은 시행착오 경험입니다.

### 3.1 DISABLE_TELEMETRY 환경 변수 시행착오

처음 Remote Control을 사용했을 때 곧바로 'Remote Control is not yet enabled for your account' 오류가 발생했습니다. 한참을 헤맨 끝에 원인이 이전에 설정해 둔 `DISABLE_TELEMETRY` 환경 변수에 있다는 것을 알아냈습니다. 이 변수가 설정되어 있으면 Claude Code와 Anthropic 서버 간의 통신이 차단되어 원격 제어 기능을 등록할 수 없게 됩니다.

```bash
# 해당 환경 변수가 설정되어 있는지 확인
env | grep -E "CLAUDE_CODE_DISABLE|DISABLE_TELEMETRY|CLAUDE_CODE_USE_BEDROCK"

# 설정 해제 후 다시 시도
unset DISABLE_TELEMETRY
unset CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC

# verbose 모드로 디버깅
claude remote-control --verbose
```

### 3.2 조직 정책에 의한 비활성화 점검

Team 또는 Enterprise 사용자가 'disabled by your organization's policy' 메시지를 보게 된다면 아래 순서대로 점검합니다.

1. `/status`를 실행해 로그인 방식과 구독 플랜을 확인합니다
2. API Key 인증을 사용하고 있지 않은지 확인합니다(Remote Control은 반드시 claude.ai OAuth를 사용해야 합니다)
3. 관리자에게 `claude.ai/admin-settings/claude-code`에서 Remote Control 스위치를 활성화해 달라고 요청합니다

관리자 화면에서 스위치가 비활성화(회색) 상태라면 조직에 설정된 데이터 보존 또는 규정 준수 정책이 Remote Control과 호환되지 않는 경우이므로 Anthropic 지원팀에 문의해야 합니다.

### 3.3 서버 모드 vs 대화형 모드 선택 기준

- **장기 작업에는 서버 모드**: `claude remote-control` 프로세스가 독립적으로 실행되어 훨씬 안정적이며, `--spawn worktree`와 함께 사용하면 여러 작업을 병행하거나 협업할 때 파일 충돌을 방지할 수 있습니다
- **로컬과 원격을 오갈 때는 대화형 모드**: `claude --rc`를 사용하면 로컬 입력과 원격 제어를 동시에 할 수 있어 유연하지만, 터미널을 닫으면 안 됩니다

실제 사용 시 주의해야 할 제약 사항이 두 가지 있습니다. 터미널을 닫으면 세션이 종료되며, 네트워크 연결이 약 10분 이상 끊어지면 세션이 타임아웃됩니다.

---

## 4. 자주 묻는 질문

**Q: Remote Control은 API Key 인증을 지원합니까?**

A: 지원하지 않습니다. 반드시 claude.ai 계정 로그인(OAuth)을 사용해야 합니다. `ANTHROPIC_API_KEY` 환경 변수가 설정되어 있다면 먼저 해제해야 합니다.

**Q: 여러 개의 원격 세션을 동시에 열 수 있습니까?**

A: 대화형 모드에서는 Claude Code 인스턴스 하나당 원격 세션 하나만 지원합니다. 여러 동시 세션이 필요하다면 서버 모드에 `--spawn` 옵션을 함께 사용해야 합니다.

**Q: 컴퓨터가 절전 모드에 들어가면 세션이 끊어집니까?**

A: 다시 온라인으로 복구되면 자동으로 재연결됩니다. 다만 네트워크 연결이 약 10분 이상 중단되면 세션이 타임아웃되어 종료되므로 다시 실행해야 합니다.

**Q: Remote Control과 Dispatch는 어떤 차이가 있습니까?**

A: Dispatch는 스마트폰에서 메시지를 보내 새로운 작업을 트리거하는 기능이고, Remote Control은 이미 실행 중인 세션을 직접 제어하는 기능입니다. 간단히 말해 Dispatch는 '작업 위임', Remote Control은 '원격 운전'에 해당합니다.

---

## 5. 상황에 맞는 올바른 방법 선택하기

Claude Code는 터미널 앞을 떠났을 때도 작업을 이어갈 수 있도록 다양한 방식을 제공합니다. 상황에 맞게 선택하면 됩니다.

| 방식 | 트리거 방식 | Claude 실행 위치 | 설정 복잡도 | 적합한 시나리오 |
|------|----------|-----------------|------------|----------|
| **Dispatch** | Claude 모바일 앱에서 작업 메시지 전송 | 사용자의 컴퓨터(Desktop) | 모바일 앱과 Desktop 페어링 필요 | 자리를 비울 때 작업 위임, 설정이 가장 간편함 |
| **Remote Control** | claude.ai/code 또는 Claude 모바일 앱에서 실행 중인 세션 제어 | 사용자의 컴퓨터(CLI 또는 VS Code) | `claude remote-control` 실행 | 다른 기기에서 진행 중인 작업 직접 제어 |
| **Channels** | Telegram, Discord 등 채팅 앱이나 자체 서버에서 이벤트 푸시 | 사용자의 컴퓨터(CLI) | channel 플러그인 설치 또는 직접 개발 | CI 실패, 채팅 메시지 등 외부 이벤트 대응 |
| **Slack** | 팀 채널에서 @Claude 멘션 | Anthropic 클라우드 | Slack 앱 설치 및 Claude Code on the web 활성화 | 팀 채팅에서 PR 및 코드 리뷰 진행 |
| **Scheduled tasks** | 예약 일정 설정 | CLI, Desktop 또는 클라우드 | 실행 주기 선택 | 일일 코드 리뷰 등 일상적인 자동화 작업 |

**빠른 선택 가이드**:
- 스마트폰에서 현재 세션을 이어가고 싶을 때 → Remote Control
- 자리를 비우면서 새 작업을 맡기고 싶을 때 → Dispatch
- CI 실패 같은 외부 이벤트에 자동으로 반응하고 싶을 때 → Channels
- Slack 안에서 바로 사용하고 싶을 때 → Slack 통합
- 정해진 주기로 자동 실행하고 싶을 때 → Scheduled tasks

---

## 6. 요약

Remote Control을 활용하면 스마트폰이나 브라우저로 로컬 Claude Code 세션을 '리모컨'처럼 제어할 수 있습니다. 세션은 항상 로컬에서 실행되므로 파일 시스템, MCP 설정, 프로젝트 구성을 그대로 유지할 수 있습니다. 장기 실행 작업에는 서버 모드를, 로컬과 원격을 병행할 때는 대화형 모드를 사용하는 것을 권장합니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Claude Code 웹 버전](/ko/2026/03/11/ai-tools/official-docs/claude-code-on-the-web/)
- 다음 글: [공식 문서 정독: Claude Code GitHub Actions](/ko/2026/03/09/ai-tools/official-docs/github-actions/)

---

*이 글은 [Remote Control로 어느 기기에서나 로컬 세션 이어가기](https://code.claude.com/docs/ko/remote-control)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-03-31*
