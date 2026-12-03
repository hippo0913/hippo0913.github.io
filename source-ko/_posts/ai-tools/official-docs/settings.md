---
title: "공식 문서 정독: Claude Code 설정"
date: 2026-03-17 23:00:00
updated: 2026-04-09 01:15:00
tags:
  - Claude Code
  - Skills 및 Plugins
categories: [AI 도구 시리즈]
series: claude-code
series_index: 13
description: "Claude Code의 설정 시스템은 5단계 우선순위를 통해 기업 통제, 팀 협업, 개인 맞춤화 사이의 균형을 맞춥니다. 이 글에서는 설정 스코프, 권한 규칙, 샌드박스 격리, 플러그인 시스템 등 핵심 메커니즘을 정독합니다."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/zh-CN/settings
---

> 💬 hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다.

---

## 1. 이 기능은 무엇인가

Claude Code의 설정 시스템은 인터페이스 테마부터 권한 샌드박스까지 모든 동작을 제어하는 계층형 설정 메커니즘입니다. 핵심은 "스코프(Scope)" 개념입니다. 기업용 설정의 우선순위가 가장 높고, 그 아래로 커맨드라인 인수, 로컬 설정, 프로젝트 설정, 사용자 설정 순으로 적용됩니다. 더 구체적인 스코프가 항상 더 넓은 스코프를 덮어쓰므로, 기업 보안 정책이 개인 설정에 의해 우회되지 않으면서도 팀과 개인이 필요에 맞게 자유롭게 커스터마이징할 수 있습니다.

이 시스템은 서로 다른 두 개의 설정 파일로 구성됩니다. `settings.json`은 권한, 샌드박스, Hooks 등 런타임 동작을 관리하고, `~/.claude.json`은 에디터 모드나 IDE 연동 같은 개인 설정을 저장하는 독립된 전역 환경설정 파일입니다. 이 두 파일의 역할 분담을 명확히 이해하는 것이 Claude Code 설정을 익히는 첫걸음입니다.

<!-- more -->

---

## 2. 공식 튜토리얼 정독

### 2.1 설정 스코프와 파일 위치

Claude Code는 네 가지 스코프를 사용해 설정의 적용 범위와 공유 전략을 결정합니다.

| 스코프 | 위치 | 영향 범위 | 팀 공유 여부 |
|--------|------|----------|--------------|
| **Managed** | 서버 관리, MDM/레지스트리 또는 시스템 수준 `managed-settings.json` | 해당 머신의 모든 사용자 | 예 (IT 부서 배포) |
| **User** | `~/.claude/` 디렉터리 | 본인, 모든 프로젝트 공통 | 아니오 |
| **Project** | 저장소 내 `.claude/` | 해당 저장소의 모든 협업자 | 예 (git에 커밋) |
| **Local** | `.claude/settings.local.json` | 본인, 해당 저장소 한정 | 아니오 (자동 gitignore) |

**우선순위(높음 → 낮음):** Managed > 커맨드라인 인수 > Local > Project > User. Managed 설정은 어떤 설정으로도 덮어쓸 수 없습니다.

> 💡 팁: `.claude/settings.local.json`은 생성 시 자동으로 `.gitignore`에 추가되므로 개인 실험용 설정을 두기에 적합합니다.

**각 스코프의 대표적인 활용 시나리오:**

- **Managed**: 기업 보안 정책, 규정 준수(컴플라이언스) 요구사항, IT 부서의 일괄 배포 설정
- **User**: 개인 취향(테마, 에디터 설정), 여러 프로젝트에서 공통으로 쓰는 도구와 플러그인
- **Project**: 팀 공유 설정(권한 규칙, Hooks, MCP 서버), 팀 표준 도구
- **Local**: 특정 프로젝트에 대한 개인 오버라이드, 테스트 중인 설정, 머신별 환경 설정

**스코프가 적용되는 기능 일람:**

| 기능 | User 위치 | Project 위치 | Local 위치 |
|------|----------|-------------|------------|
| **Settings** | `~/.claude/settings.json` | `.claude/settings.json` | `.claude/settings.local.json` |
| **Subagents** | `~/.claude/agents/` | `.claude/agents/` | 없음 |
| **MCP 서버** | `~/.claude.json` | `.mcp.json` | `~/.claude.json` (프로젝트별) |
| **Plugins** | `~/.claude/settings.json` | `.claude/settings.json` | `.claude/settings.local.json` |
| **CLAUDE.md** | `~/.claude/CLAUDE.md` | `CLAUDE.md` 또는 `.claude/CLAUDE.md` | `CLAUDE.local.md` |

특히 주의할 점은 `settings.json`과 `~/.claude.json`이 서로 독립된 파일이라는 것입니다. 전자는 런타임 동작(권한, 샌드박스, Hooks 등)을 관리하고, 후자는 전역 환경설정을 저장합니다.

| `~/.claude.json` 설정 키 | 설명 |
|---|---|
| `autoConnectIde` | 감지된 IDE에 자동 연결 |
| `autoInstallIdeExtension` | IDE 확장 프로그램 자동 설치 |
| `editorMode` | 에디터 모드 환경설정 |
| `showTurnDuration` | 각 대화 턴의 소요 시간 표시 |
| `terminalProgressBarEnabled` | 터미널 진행률 표시줄 활성화 |
| `teammateMode` | Agent 팀원 표시 모드: `auto`(tmux/iTerm2 분할 창 또는 in-process), `in-process`, `tmux` |

### 2.2 settings.json 핵심 설정 항목

완전한 프로젝트 수준 `settings.json` 예시입니다.

```json
{
  "$schema": "https://json.schemastore.org/claude-code-settings.json",
  "permissions": {
    "allow": ["Bash(npm run lint)", "Bash(npm run test *)"],
    "deny": ["Bash(curl *)", "Read(./.env)", "Read(./.env.*)", "Read(./secrets/**)"]
  },
  "env": {
    "CLAUDE_CODE_ENABLE_TELEMETRY": "1"
  },
  "companyAnnouncements": ["Welcome to Acme Corp!"]
}
```

`$schema` 필드는 특히 주목할 만합니다. 이 한 줄을 추가하면 VS Code나 Cursor 같은 에디터가 사용 가능한 필드, 타입, 예시 값을 자동으로 제안해 주어 설정 오타 가능성을 크게 줄여 줍니다.

**settings.json 주요 설정 항목 일람:**

| 키 | 설명 | 예시 |
|---|---|---|
| `permissions` | allow/ask/deny를 포함한 권한 제어 | 2.3절 참고 |
| `env` | 각 세션에 주입할 환경 변수 | `{"FOO": "bar"}` |
| `sandbox` | Bash 명령을 격리하는 샌드박스 설정 | 2.3절 참고 |
| `attribution` | git 커밋과 PR의 기여(서명) 정보 | `{"commit": "", "pr": ""}` |
| `hooks` | 도구 실행 전후의 커스텀 명령 | Hooks 문서 참고 |
| `model` | 기본 사용 모델 오버라이드 | `"claude-sonnet-4-6"` |
| `availableModels` | 사용자가 선택할 수 있는 모델 목록 제한 | `["sonnet", "haiku"]` |
| `modelOverrides` | 모델 ID와 제공자별 전용 ID 매핑 | `{"sonnet": "bedrock-id"}` |
| `effortLevel` | 영구 적용할 추론 노력(effort) 수준 | `"low"` / `"medium"` / `"high"` |
| `language` | 기본 응답 언어 | `"japanese"` |
| `cleanupPeriodDays` | 세션 보관 일수 (기본값 30일, 최소 1일, `0`은 유효성 검사 오류 발생) | `30` |
| `autoUpdatesChannel` | 자동 업데이트 채널 | `"stable"` 또는 `"latest"` |
| `disableAllHooks` | 모든 Hooks 비활성화 | `false` |
| `companyAnnouncements` | 시작 시 표시할 기업 공지사항 | `["Welcome!"]` |
| `enabledPlugins` | 플러그인 활성화/비활성화 제어 | 2.4절 참고 |
| `worktree.symlinkDirectories` | worktree에서 심볼릭 링크할 디렉터리 | `["node_modules"]` |
| `worktree.sparsePaths` | sparse-checkout으로 체크아웃할 디렉터리 | `["src/core"]` |
| `autoMode` | 자동 모드 분류기(classifier) 규칙 커스터마이징 | — |
| `fileSuggestion` | `@` 파일 자동 완성 커스텀 명령 | — |
| `statusLine` | 커스텀 상태 표시줄 설정 | — |
| `agent` | 지정된 Subagent 명의로 메인 스레드 실행 | `"code-reviewer"` |
| `apiKeyHelper` | 출력을 API Key로 사용하는 커스텀 인증 스크립트 | `/bin/generate_temp_api_key.sh` |
| `autoMemoryDirectory` | 자동 메모리 저장 디렉터리 커스터마이징 (policy/local/user만 지원) | `"~/my-memory-dir"` |
| `alwaysThinkingEnabled` | 확장 사고(Extended Thinking) 기본 활성화 | `true` |
| `channelsEnabled` | (Managed) Team/Enterprise 사용자의 channels 사용 허용 | `true` |
| `defaultShell` | 기본 shell (`"bash"` 또는 `"powershell"`) | `"powershell"` |
| `disableAutoMode` | `"disable"`로 설정 시 자동 모드 금지 | `"disable"` |
| `disableDeepLinkRegistration` | `claude-cli://` 프로토콜 핸들러 등록 금지 | `"disable"` |
| `disableSkillShellExecution` | Skills 내부의 shell 명령 실행 비활성화 | `true` |
| `enableAllProjectMcpServers` | 프로젝트의 모든 MCP 서버 자동 승인 | `true` |
| `fastModePerSessionOptIn` | 빠른 모드를 세션 간 유지하지 않음 | `true` |
| `feedbackSurveyRate` | 품질 설문조사 노출 확률 (0~1) | `0.05` |
| `forceLoginMethod` | 로그인 방식 제한 (`claudeai` 또는 `console`) | `"claudeai"` |
| `forceRemoteSettingsRefresh` | (Managed) 시작 시 원격 설정 강제 동기화 | `true` |
| `includeGitInstructions` | 시스템 프롬프트에 git 워크플로우 지침 포함 | `false` |
| `outputStyle` | 출력 스타일 설정 | `"Explanatory"` |
| `plansDirectory` | 계획(plan) 파일 저장 디렉터리 커스터마이징 | `"./plans"` |
| `showThinkingSummaries` | 확장 사고 요약 표시 | `true` |
| `voiceEnabled` | 음성 받아쓰기 활성화 | `true` |

### 2.3 권한 규칙과 Sandbox 설정

권한은 `settings.json`에서 가장 핵심적인 부분입니다. 규칙 형식은 `Tool` 또는 `Tool(specifier)`이며, 평가 순서는 **deny > ask > allow**로 가장 먼저 일치하는 규칙이 적용됩니다.

```json
{
  "permissions": {
    "allow": ["Bash(git status *)", "Bash(git diff *)", "Bash(git log *)"],
    "ask": ["Bash(git push *)", "Bash(rm *)"],
    "deny": ["WebFetch", "Bash(curl *)", "Read(./.env)", "Read(./secrets/**)"],
    "additionalDirectories": ["../docs/"],
    "defaultMode": "acceptEdits"
  }
}
```

| 규칙 | 동작 |
|---|---|
| `Bash` | 모든 Bash 명령에 일치 |
| `Bash(npm run *)` | `npm run`으로 시작하는 명령에 일치 |
| `Read(./.env)` | `.env` 파일 읽기에 일치 |
| `WebFetch(domain:example.com)` | `example.com` 대상 요청에 일치 |

> ⚠️ Bash 권한 규칙은 정규표현식이 아니라 접두사(prefix) 매칭을 사용합니다. 파일 경로(Read/Write)는 glob 패턴을 지원합니다.

**권한 관련 추가 설정:**

| 키 | 설명 | 예시 |
|---|---|---|
| `disableBypassPermissionsMode` | `"disable"`로 설정해 `--dangerously-skip-permissions` 비활성화 (Managed 설정에 적합) | `"disable"` |
| `skipDangerousModePermissionPrompt` | bypass 모드 진입 시 확인 프롬프트 생략 (프로젝트 수준 설정에서는 무시됨) | `true` |

Sandbox(샌드박스)는 Bash 명령을 파일 시스템과 네트워크로부터 격리해 추가적인 보안 계층을 제공합니다.

```json
{
  "sandbox": {
    "enabled": true,
    "autoAllowBashIfSandboxed": true,
    "excludedCommands": ["docker"],
    "filesystem": {
      "allowWrite": ["/tmp/build", "~/.kube"],
      "denyRead": ["~/.aws/credentials"]
    },
    "network": {
      "allowedDomains": ["github.com", "*.npmjs.org"],
      "allowUnixSockets": ["/var/run/docker.sock"],
      "allowLocalBinding": true
    }
  }
}
```

| 키 | 설명 | 기본값 |
|---|---|---|
| `enabled` | Bash 샌드박스 활성화 | `false` |
| `autoAllowBashIfSandboxed` | 샌드박스 내부에서 Bash 명령 자동 승인 | `true` |
| `excludedCommands` | 샌드박스 외부에서 실행할 명령 목록 | `[]` |
| `filesystem.allowWrite` | 쓰기를 추가로 허용할 경로 | `[]` |
| `filesystem.denyRead` | 읽기를 금지할 경로 | `[]` |
| `filesystem.denyWrite` | 쓰기를 금지할 경로 (예: `["/etc"]`) | `[]` |
| `filesystem.allowRead` | `denyRead` 영역 내에서 읽기를 다시 허용할 경로 (예: `["."]`) | `[]` |
| `filesystem.allowManagedReadPathsOnly` | (Managed) Managed의 `allowRead`만 사용 | `false` |
| `network.allowedDomains` | 아웃바운드 트래픽을 허용할 도메인 (와일드카드 지원) | `[]` |
| `network.allowLocalBinding` | localhost 포트 바인딩 허용 (macOS 전용) | `false` |
| `network.allowAllUnixSockets` | 모든 Unix socket 연결 허용 | `false` |
| `network.httpProxyPort` | 커스텀 HTTP 프록시 포트 (예: `8080`) | 미설정 |
| `network.socksProxyPort` | 커스텀 SOCKS5 프록시 포트 (예: `8081`) | 미설정 |
| `network.allowManagedDomainsOnly` | (Managed) Managed 설정의 `allowedDomains`만 사용 | `false` |
| `failIfUnavailable` | 샌드박스를 사용할 수 없을 때 비샌드박스 실행으로 폴백하지 않고 즉시 오류 발생 | `false` |
| `allowUnsandboxedCommands` | 명령이 샌드박스 외부 실행으로 폴백하는 것을 허용 (`false` 설정 시 샌드박스 탈출 완전 차단) | `true` |
| `enableWeakerNestedSandbox` | 비특권(unprivileged) Docker 환경에서 약화된 샌드박스 사용 (⚠️ 보안 수준이 낮아지므로 필요시에만 명시적으로 활성화) | `false` |
| `enableWeakerNetworkIsolation` | (macOS) 시스템 TLS 서비스 접근 허용 (⚠️ 보안 수준이 낮아지므로 필요시에만 명시적으로 활성화) | `false` |

경로 접두사는 세 가지입니다. `/`는 절대 경로, `~/`는 홈 디렉터리, `./` 또는 접두사 없음은 프로젝트 루트 디렉터리를 의미합니다. 파일 시스템 제한과 권한 규칙 두 메커니즘은 병합되어 함께 적용됩니다.

### 2.4 Managed 기업 설정과 플러그인 시스템

**Managed 설정은 세 가지 배포 방식을 지원합니다.**

| 방식 | 설명 |
|---|---|
| 서버 관리 | Claude.ai 관리자 콘솔을 통해 Anthropic 서버에서 직접 배포 |
| MDM/OS 정책 | macOS plist(Jamf/Kandji), Windows 레지스트리(`HKLM\SOFTWARE\Policies\ClaudeCode`, 사용자 수준 `HKCU\SOFTWARE\Policies\ClaudeCode`) |
| 파일 기반 | 시스템 디렉터리의 `managed-settings.json` 및 `managed-settings.d/` 조각 병합 지원 |

조각 병합 시에는 `managed-settings.json`을 기반으로 `managed-settings.d/` 안의 모든 `*.json` 파일이 알파벳 순서대로 덧씌워집니다. 스칼라 값은 덮어쓰고, 배열은 이어 붙인 뒤 중복을 제거하며, 객체는 깊은 병합(deep merge)을 수행합니다. `.`으로 시작하는 숨김 파일은 무시됩니다. `10-telemetry.json`이 `20-security.json`보다 먼저 적용되도록 숫자 접두사로 순서를 제어할 수 있습니다. `managed-settings.json` 외에도 관리형 MCP 서버 설정을 위한 `managed-mcp.json`을 지원합니다.

**플러그인 시스템**은 `enabledPlugins`로 활성화/비활성화를 제어하고 `extraKnownMarketplaces`로 추가 마켓플레이스를 등록합니다.

```json
{
  "enabledPlugins": {
    "formatter@acme-tools": true,
    "deployer@acme-tools": true,
    "analyzer@security-plugins": false
  },
  "extraKnownMarketplaces": {
    "acme-tools": {
      "source": "github",
      "repo": "acme-corp/claude-plugins"
    },
    "security-plugins": {
      "source": "git",
      "url": "https://git.example.com/security/plugins.git"
    }
  }
}
```

> ⚠️ 주의: `extraKnownMarketplaces` 형식이 배열에서 객체 형식으로 변경되었습니다. 각 키는 마켓플레이스 이름이며, 값에는 `source` 필드가 포함됩니다. 지원하는 source 타입은 `github`(`repo` 사용), `git`(`url` 사용), `directory`(로컬 개발), `hostPattern`(정규표현식 매칭), `settings`(인라인 선언)입니다.

Managed 설정에서는 `strictKnownMarketplaces`를 통해 사용자가 지정된 마켓플레이스만 이용하도록 제한할 수 있으며(`github`, `git`, `url`, `npm`, `file`, `directory`, `hostPattern` 7가지 source 타입 지원), `allowManagedHooksOnly`, `allowedHttpHookUrls`, `httpHookAllowedEnvVars`와 조합해 Hook의 보안 경계까지 세밀하게 제어할 수 있습니다.

### 2.5 파일 제안(File Suggestion)과 Subagent 설정

**파일 제안**(File Suggestion) 기능을 사용하면 `@` 파일 경로 자동 완성 로직을 직접 커스터마이징할 수 있어, 대규모 monorepo에서 사전 구축된 인덱스를 활용하기에 적합합니다.

```json
{
  "fileSuggestion": {
    "type": "command",
    "command": "~/.claude/file-suggestion.sh"
  }
}
```

스크립트는 stdin으로 JSON(`query` 필드 포함)을 입력받고, stdout으로 줄바꿈으로 구분된 파일 경로를 최대 15개까지 출력합니다.

**Subagent 설정**은 Markdown 파일 형태로 agents 디렉터리에 저장되며 사용자 수준과 프로젝트 수준을 지원합니다.

- 사용자 수준: `~/.claude/agents/` — 모든 프로젝트에서 사용 가능
- 프로젝트 수준: `.claude/agents/` — 특정 프로젝트 전용, 팀과 공유 가능

Subagent 파일에는 시스템 프롬프트와 도구 권한을 정의하는 YAML front matter가 포함됩니다. 자세한 사용법은 Subagent 문서를 참고하시기 바랍니다.

### 2.6 대화형 설정 명령과 Attribution 설정

일상적으로 설정을 조회하고 변경할 때는 공식적으로 다음 두 가지 방법을 권장합니다.

- **대화형 명령**: 세션 내에서 `/config`로 대화형 설정 인터페이스를 열고, `/permissions`로 권한 규칙을 관리하며, `/status`로 적용 중인 모든 설정 소스와 충돌 여부를 확인합니다.
- **`settings.json` 직접 편집**: 앞서 소개한 `$schema` 자동 완성과 함께 편집하거나, `claude --settings ./custom.json`으로 단일 세션 설정만 임시로 덮어쓸 수 있습니다.

> 💡 **버전 변경 안내**: 초기 버전에서는 `claude config list/set/add` 하위 명령을 제공했지만, 최신 Claude Code CLI에서는 점진적으로 지원 중단(deprecated)/축소되어 더 이상 기본 권장 방식이 아닙니다. 구버전 CLI를 계속 사용 중이라면 아래 명령을 참고하시기 바랍니다.
>
> ```bash
> # 구버전 CLI 참고 (최신 버전에서는 /config, /status 또는 settings.json 직접 편집 사용)
> claude config list
> claude config set permissions.allow '["Bash(git *)"]'
> claude config set -g theme dark
> claude config add permissions.allow "Bash(npm *)"
> ```

Attribution(기여 서명) 설정은 git 커밋과 PR에 포함되는 Claude 서명 정보를 제어합니다. 커밋은 기본적으로 git trailer 형식(`Co-Authored-By` 등)을 사용하며, PR 설명은 일반 텍스트로 추가됩니다.

```json
{
  "attribution": {
    "commit": "Generated with AI\n\nCo-Authored-By: AI <noreply@anthropic.com>",
    "pr": ""
  }
}
```

| 키 | 설명 |
|---|---|
| `commit` | git 커밋 서명 정보 (git trailer 지원), 빈 문자열 지정 시 숨김 |
| `pr` | PR 설명 서명 정보 (일반 텍스트), 빈 문자열 지정 시 숨김 |

> 💡 `includeCoAuthoredBy`는 지원 중단되었으므로 `attribution`을 사용하시기 바랍니다.

---

## 3. hippo의 실전 경험

> 💬 hippo: 실제 사용하면서 겪은 시행착오와 경험입니다.

### 3.1 설정 계층화에서 겪은 시행착오

처음 사용할 때는 모든 설정을 `~/.claude/settings.json` 한 곳에 몰아 넣었습니다. 그랬더니 PC를 교체할 때 설정이 유실되고, 팀 협업 시 권한 규칙이 서로 달라지는 문제가 생겼습니다. 이후에는 다음과 같이 전략을 재정비했습니다.

- **프로젝트 수준** `.claude/settings.json`: 팀이 함께 쓰는 권한 규칙과 Hooks 설정을 두고 Git에 커밋합니다.
- **사용자 수준** `~/.claude/settings.json`: `cleanupPeriodDays`, `autoUpdatesChannel` 같은 개인 취향 설정만 둡니다.
- **민감한 작업은 `deny` 대신 `ask` 사용**: 예를 들어 `git push`는 완전히 막기보다 매번 확인받도록 설정합니다. 실제로 푸시가 필요한 상황도 있기 때문입니다.

### 3.2 `$schema`의 실질적 가치

`"$schema": "https://json.schemastore.org/claude-code-settings.json"` 한 줄을 추가하면 에디터가 사용 가능한 모든 필드를 자동 완성해 줍니다. 사소해 보이지만 실제로 써 보면 설정을 잘못 적는 빈도가 "자주"에서 "거의 없음"으로 확 줄어듭니다. Claude Code의 설정 항목은 50개가 넘기 때문에 손으로 직접 입력하면 오타가 나기 쉽습니다.

### 3.3 실전 권장 사항

1. **권한 설정은 프로젝트 수준에 우선 배치**: 팀원 모두가 동일한 규칙을 따르게 해야 "내 로컬에서는 되는데 CI에서는 깨지는" 상황을 예방할 수 있습니다.
2. **`/config`와 `$schema`로 수동 입력 실수 최소화**: `settings.json`을 수정한 뒤 세션 안에서 즉시 검증할 수 있으므로 구버전 `claude config` 하위 명령에 의존할 필요가 없습니다.
3. **`/status`로 설정 문제 진단**: 특정 권한이 의도대로 적용되지 않을 때 `/status`를 실행하면 모든 설정 소스와 충돌 내역을 한눈에 확인할 수 있습니다.

---

## 4. 자주 묻는 질문

**Q: `settings.json`과 `settings.local.json`의 차이는 무엇입니까?**

A: `settings.json`은 Git에 커밋해 팀과 공유하는 파일이고, `settings.local.json`은 Git에서 무시되며 개인 실험용 설정에 사용합니다. 두 파일이 병합될 때는 local의 동일 키가 shared 설정을 덮어씁니다.

**Q: 권한 규칙은 정규표현식 매칭입니까?**

A: 아닙니다. Bash 권한 규칙은 접두사 매칭을 사용합니다. 예를 들어 `Bash(git *)`는 `git`으로 시작하는 모든 명령에 일치합니다. 파일 경로(Read/Write)는 `Read(./secrets/**)`처럼 glob 패턴을 지원합니다.

**Q: 현재 적용된 전체 설정은 어떻게 확인합니까?**

A: Claude Code 안에서 `/status`를 실행하면 활성화된 모든 설정 소스, 각 설정이 어느 파일에서 왔는지, 그리고 충돌이나 오류가 있는지 확인할 수 있습니다.

**Q: git 커밋의 Claude 서명을 비활성화하려면 어떻게 합니까?**

A: `attribution.commit`을 빈 문자열로 설정하면 됩니다.

```json
{
  "attribution": {
    "commit": "",
    "pr": ""
  }
}
```

---

## 5. 요약

Claude Code의 설정 시스템은 5단계 우선순위를 통해 "기업 통제 + 팀 협업 + 개인 맞춤화" 사이의 균형을 구현합니다. 세 가지 핵심만 기억하면 됩니다.

1. **스코프 우선순위**: Managed > 커맨드라인 > Local > Project > User 순서이며, 더 구체적인 설정이 항상 우선합니다.
2. **`$schema` 적극 활용**: 설정 한 줄로 에디터 자동 완성을 얻을 수 있어 투자 대비 효과가 매우 높습니다.
3. **권한 평가 순서**: `deny`가 `ask`보다, `ask`가 `allow`보다 먼저 평가되며 가장 먼저 일치하는 규칙이 적용됩니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: MCP로 Claude Code를 외부 도구와 연결하기](/ko/2026/03/18/ai-tools/official-docs/mcp/)
- 다음 글: [공식 문서 정독: Desktop 빠른 시작](/ko/2026/03/15/ai-tools/official-docs/desktop-quickstart/)

---

*이 글은 [Claude Code 설정 - Claude Code 공식 문서](https://code.claude.com/docs/zh-CN/settings)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-04-09*
