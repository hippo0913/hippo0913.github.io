---
title: "Plugins와 팀 공유: plugin.json, Marketplace 및 설정 상속"
date: 2026-11-28 19:00:00
updated: 2026-11-28 19:00:00
tags:
  - Antigravity
  - Gemini
  - Skills 및 Plugins
categories:
  - Antigravity 실전
series: antigravity
series_index: 9
description: "Google Antigravity Plugin 패키징 규격(plugin.json 필드 및 제약 사항), agy plugin CLI 검증과 타 생태계 가져오기, skills.json/plugins.json 상속·필터링 메커니즘, 그리고 팀 저장소 공유의 실전 적용 패턴을 분석합니다."
cover: /img/antigravity/09-plugins-sharing-cover.webp
---

앞선 네 편에서는 Rules, Skills, Hooks, MCP를 각각 나누어 살펴보았습니다. 혼자 사용할 때는 규칙을 `AGENTS.md`에, 작업 절차를 `skills/`에, 외부 도구를 `mcp_config.json`에 각자 관리해도 충분히 편리합니다.

하지만 조금만 복잡한 기능을 유지보수하거나 이 설정을 팀원들과 공유하려 하면, 파일을 여기저기 흩어 둔 구조의 한계가 곧바로 드러납니다.

- 하나의 업무 기능이 **MCP Server + 이를 구동하는 Skill + 주의사항 Rule + 보안 차단 Hook + 전용 Subagent**에 동시에 의존하는데, 파일들이 네다섯 개 디렉터리에 흩어져 있습니다.
- 어느 날 잠시 끄고 싶어져도 `mcp_config.json`을 수정하고, Skill을 옮기고, Rule을 주석 처리하고, Hook까지 일일이 삭제해야 합니다.
- 신규 입사자가 팀 설정을 그대로 쓰려면 "아래 5개 경로에 순서대로 복사하세요"라는 설치 문서를 전달해야 하고, 2주 뒤 업그레이드할 때도 같은 과정을 반복해야 합니다.

Antigravity가 제시하는 해법은 **Plugin**입니다. 서로 연관된 컴포넌트를 네임스페이스가 부여된 단일 패키지로 묶어 설치·활성화·비활성화·제거를 **하나의 스위치**로 통합 관리합니다. 또한 팀이 모노레포(monorepo) 안에서 기존 디렉터리를 공유하기만 하면 되고 각자 다시 설치할 필요가 없을 때는, `.agents/skills.json`과 `.agents/plugins.json`을 함께 활용해 상속과 필터링을 구성할 수 있습니다.

<!-- more -->

![Antigravity Plugin 디렉터리 패키징 규격과 팀 상속 공유 흐름](/img/antigravity/09-plugins-ecosystem-map.webp)

---

## 1. 언제 Plugin으로 패키징할까, 분리 경계는 어떻게 잡을까

모든 커스터마이징을 Plugin으로 패키징할 필요는 없습니다. 저장소 코딩 컨벤션 하나뿐이라면 `.agents/rules/`에 두면 되고, 독립된 커밋이나 코드 리뷰 워크플로우 하나뿐이라면 `.agents/skills/<name>/SKILL.md` 하나로 충분합니다.

아래 두 가지 조건 중 하나 이상에 해당할 때 Plugin으로 승격할 가치가 있습니다.

1. **다중 컴포넌트 연동**: 하나의 외부 서비스나 복잡한 워크플로우가 MCP, Skill, Rule, Hook, Subagent 중 두 가지 이상을 함께 필요로 하여, 이들의 생명주기를 하나로 묶어 관리해야 할 때입니다.
2. **멀티 저장소 또는 팀원 간 배포**: 팀원이 `agy plugin install` 명령어 한 줄이나 Marketplace 카드 클릭만으로 한 번에 설치하고, 업그레이드 시 흩어진 파일을 수동으로 맞출 필요가 없게 만들고 싶을 때입니다.

### 공식 문서가 권장하는 세 가지 응집 경계

패키징할 때 가장 피해야 할 안티패턴은 "전사 만능 종합 세트"입니다. Jira, 데이터베이스, 프론트엔드 컨벤션, 코드 리뷰를 전부 `team-all-in-one` 플러그인 하나에 몰아넣으면, 누군가 Jira MCP만 끄고 싶을 때 전체 패키지를 통째로 비활성화해야 하므로 스위치의 의미가 사라집니다.

공식 문서에서는 다음 세 가지 경계 중 하나를 기준으로 플러그인을 나누어 **플러그인 하나가 명확한 목적 하나만 담당**하도록 권장합니다.

| 분리 기준 | 대표 예시 | 주로 함께 패키징하는 컴포넌트 |
| :--- | :--- | :--- |
| 외부 서비스 / 데이터 소스 | GitHub, Jira, Strava, 사내 알람 플랫폼 | 해당 MCP Server + 이를 구동하는 Skill + API 주의사항 Rule |
| 특정 파일 / 산출물 유형 | Protobuf 편집, 스프레드시트 처리, 로그 분석 | 파싱/검증 스크립트 + Skill + 파일 포맷 Rule + 차단 Hook |
| 고빈도 역할 / 정형 워크플로우 | 데이터 분석, 배포 온콜, 문서 리뷰 | 여러 데이터 소스를 엮는 오케스트레이션 Skill + 전용 Subagent + 점검 Rule |

{% note warning %}
기존에 `~/.gemini/config/mcp_config.json`에 작성해 두었던 MCP Server를 특정 플러그인의 `mcp_config.json`으로 옮길 때는 한 가지 주의해야 합니다. **해당 서버의 생명주기와 제어권이 그 플러그인에 완전히 종속됩니다.** 이후 개인 `mcp_config.json`에서는 따로 관리하지 않게 되며, 플러그인을 비활성화하면 이 MCP Server가 제공하는 모든 도구도 함께 내려갑니다.
{% endnote %}

---

## 2. 표준 디렉터리 구조와 `plugin.json` 매니페스트 규격

플러그인은 워크스페이스의 `.agents/plugins/<plugin_name>/`에 두거나, 전역 `~/.gemini/config/plugins/<plugin_name>/`에 설치할 수 있습니다. 실제로 사용하는 하위 디렉터리만 생성하면 되며 빈 폴더를 남겨 둘 필요는 없습니다.

```text
plugins/<plugin_name>/
├── plugin.json               # 필수: 플러그인 매니페스트 (JSONC 포맷, 주석 및 후행 쉼표 지원)
├── README.md                 # 선택: 사람용 설명 문서, Agent는 읽지 않음
├── mcp_config.json           # 선택: 플러그인과 함께 기동/중지되는 MCP Server 설정
├── hooks.json                # 선택: 반드시 플러그인 루트에 위치! 네이티브 플러그인은 hooks/hooks.json을 읽지 않음
├── assets/
│   └── logo.svg              # 선택: 플러그인 아이콘, 상대 경로 참조
├── rules/
│   └── AGENTS.md             # 선택: frontmatter 없는 순수 Markdown, 플러그인 활성화 시 상시 적용
├── skills/
│   └── <skill_name>/
│       └── SKILL.md          # 선택: 플러그인이 노출하는 스킬
└── agents/
    └── <agent_name>.md       # 선택: 플러그인 내장 Subagent 정의
```

디렉터리 규약 중 놓치기 쉬운 핵심 사항은 세 가지입니다.

1. **`README.md`는 컨텍스트에 포함되지 않습니다**: 사람이 읽는 사용 안내서나 저장소 소개 문서 용도이며, Agent가 이를 규칙으로 읽어 들이는 일은 없습니다.
2. **`rules/AGENTS.md`에는 frontmatter를 쓰지 않습니다**: 플러그인에 포함된 규칙은 플러그인이 활성화된 동안 항상 적용됩니다. 공식 문서에서도 자잘한 규칙 파일을 여러 개로 쪼개기보다 순수 Markdown 형태의 `rules/AGENTS.md`(또는 `GEMINI.md`) 하나로 통합하는 방식을 권장합니다.
3. **`hooks.json`은 반드시 플러그인 루트 디렉터리에 두어야 합니다**: 런타임 로더는 `<plugin_dir>/hooks.json`만 인식합니다. `agy plugin import`(또는 `install`)로 순수 Gemini CLI / Claude Code 확장을 가져올 때만 CLI가 `hooks/hooks.json`을 루트로 자동 스테이징(stage)해 주며, **`plugin.json`이 포함된 네이티브 플러그인에서는 이 이동 작업이 절대 수행되지 않습니다.**

### `plugin.json` 허용 최상위 필드 상세 정리

`plugin.json`은 **JSONC**로 파싱되므로 `//`, `/* */` 주석과 후행 쉼표(trailing comma)를 모두 지원합니다. 주요 필드를 고루 채운 표준 예시는 다음과 같습니다.

```jsonc
{
  "name": "release-guard",
  "displayName": "Release Guard",
  "description": "배포 전 변경 사항 점검, 티켓 상태 검증 및 롤백 스크립트 생성을 지원하여 백엔드 및 SRE 팀에 적합합니다.",
  "version": "1.2.0",
  "logo": "assets/logo.svg",
  "suggestedPrompts": [
    "현재 브랜치에서 main 대비 데이터베이스 변경 사항과 호환성을 깨는 API 변경 사항 점검",
    "이번 배포 목록에 연결된 모든 Jira 티켓의 테스트 통과 상태 확인",
    "현재 배포 버전을 위한 원클릭 롤백 절차 및 검증 명령 생성"
  ],
  "author": {
    "name": "Platform Team",
    "url": "https://internal.example.com/platform"
  },
  "homepage": "https://internal.example.com/docs/release-guard",
  "repository": {
    "type": "git",
    "url": "https://github.com/example-org/release-guard"
  },
  "disabled": false
}
```

공식 명세에서 허용하는 최상위 필드 10가지와 제약 조건은 다음과 같습니다.

| 필드 | 타입 | 핵심 제약 사항 및 동작 방식 |
| :--- | :--- | :--- |
| `name` | `string` | 소문자 kebab-case 형식이며, 생략 시 디렉터리 이름으로 폴백합니다. **전역 고유 기본 키**로 동작하므로 두 플러그인의 `name`이 충돌하면 먼저 탐색된 쪽만 유효하고 나중 것은 **조용히 무시**됩니다. 설치 디렉터리 식별자인 `dir`과는 별개라는 점에 유의해야 합니다. |
| `displayName` | `string` | UI 제목, 카드, 슬래시 메뉴에 표시되는 사람 친화적인 이름입니다. |
| `description` | `string` | 용도와 대상을 1~2문장으로 설명합니다. **Marketplace 검색이 이 필드를 직접 매칭**합니다. |
| `version` | `string` | 시맨틱 버전 문자열(예: `"1.0.0"`)입니다. 로컬에서는 생략할 수 있지만, **이 필드가 빠지면 Marketplace 등록이 거부됩니다.** |
| `logo` | `string` | 플러그인 루트 기준 상대 경로이며 `.png`/`.svg`/`.jpg`/`.jpeg`/`.webp`만 허용됩니다. URL이나 절대 경로를 적으면 **조용히 무시**됩니다. 128×128 이상, 투명 배경의 고대비 정사각형 이미지를 권장하며, 카드 프레임에 별도 padding이 없으므로 이미지 내부에 약 10% 여백을 두는 편이 좋습니다(정사각형이 아니면 중앙 기준으로 크롭됩니다). |
| `suggestedPrompts` | `string[]` | 카드와 상세 페이지에 표시되는 시작 프롬프트 목록입니다. **최대 3개까지만 반영**되며(레이아웃에 맞춰 정확히 3개 작성을 권장), 빈 문자열은 자동 건너뛰고 4번째 항목부터는 조용히 무시됩니다. |
| `author` | `string` / `object` | 작성자 또는 팀 이름 문자열, 혹은 `{"name": "...", "url": "https://..."}` 객체입니다. |
| `homepage` | `string` | 외부 문서나 홈페이지 주소이며 `https://` URL이어야 합니다. |
| `repository` | `string` / `object` | 소스 저장소 `https://` URL, 또는 `{"type": "git", "url": "https://..."}` 객체입니다. |
| `disabled` | `boolean` | `true`로 설정하면 "기본 비활성화 상태로 배포"됩니다. 단, 사용자 로컬 `config.json`의 선택이 **항상 이 값보다 우선**하므로 플러그인을 재설치하거나 업그레이드해도 사용자의 토글 상태는 덮어쓰이지 않습니다. |

{% note danger %}
**임의 최상위 필드 작성 금지**: 위 10개 외의 어떤 최상위 필드라도(예: 무심코 `"tags"`를 추가하거나 `"suggestedPrompts"`를 `"prompts"`로 오타 낸 경우) 로더가 **조용히 버립니다**. 적용되지 않을 뿐 아니라 런타임 에러도 발생하지 않으므로, 배포 전에 반드시 `agy plugin validate --strict`로 오타와 누락 항목을 모두 검출해야 합니다.
{% endnote %}

---

## 3. `agy plugin` 전체 CLI 명령어와 로컬 실측

`agy`에는 플러그인 관리용 서브커맨드 세트가 기본 내장되어 있습니다(아래 내용은 로컬 `agy v1.5.19` 실측 기준입니다).

| 서브커맨드 | 사용 예시 | 기능 설명 |
| :--- | :--- | :--- |
| `list` | `agy plugin list [--json]` | 설치된 플러그인 목록, 활성화 상태, 버전, 포함된 컴포넌트 수량 조회 |
| `install` | `agy plugin install <target>` | 로컬 디렉터리, `.zip`, GitHub 저장소/하위 디렉터리 URL 및 `plugin[@marketplace]` 설치 지원 |
| `uninstall` | `agy plugin uninstall <name>` | 사용자 또는 Marketplace 플러그인 제거(내장 플러그인은 제거 불가) |
| `enable` / `disable` | `agy plugin disable abc` | 플러그인 활성화/비활성화 핫 토글(시스템이 `config.json`에 원자적으로 기록) |
| `import` | `agy plugin import [source]` | Gemini CLI(`gemini-extension.json`) 또는 Claude Code(`.claude-plugin/plugin.json`)에서 가져오기 및 `hooks/hooks.json` 자동 스테이징 |
| `validate` | `agy plugin validate [target] [--strict] [--json]` | 실제 로더 로직 기준 정적 검사 수행(디렉터리, `.zip`, GitHub URL 또는 전체 `marketplace.json` 지원) |
| `link` | `agy plugin link <mp> <target>` | 지정한 Marketplace를 가리키는 플러그인 링크 생성 |

### 로컬 실제 실행 출력

로컬 전역 디렉터리 `~/.gemini/config/plugins/`에 `abc`라는 플러그인이 설치되어 있습니다. `list`, `validate`, `validate --strict`를 차례로 실행한 결과는 다음과 같습니다.

```text
$ agy plugin list
Installed plugins:
- abc (enabled, 1.0.4)
    Components: 4 skills

$ agy plugin validate ~/.gemini/config/plugins/abc
Validating abc (/home/user/.gemini/config/plugins/abc/plugin.json)

  ⚠ plugin.json: no version: the plugin marketplace in Antigravity doesn't list a plugin without one. Add a "version", such as "1.0.0"
  · plugin.json: no logo: the plugin shows a generic icon. Add "logo": "assets/logo.svg" (a .png, .svg, .jpg, .jpeg or .webp file inside the plugin)

  skills 4 · agents 0 · rules 0 · hooks 0 · mcpServers 0 · sidecars 0

✔ Validation passed with 1 warning

$ agy plugin validate ~/.gemini/config/plugins/abc --strict
Validating abc (/home/user/.gemini/config/plugins/abc/plugin.json)

  ⚠ plugin.json: no version: the plugin marketplace in Antigravity doesn't list a plugin without one. Add a "version", such as "1.0.0"
  · plugin.json: no logo: the plugin shows a generic icon. Add "logo": "assets/logo.svg" (a .png, .svg, .jpg, .jpeg or .webp file inside the plugin)

  skills 4 · agents 0 · rules 0 · hooks 0 · mcpServers 0 · sidecars 0

Error: validation failed in strict mode: 1 warning
```

![로컬 agy plugin list 및 validate 정적 검사 실측 출력](/img/antigravity/09-plugin-validate-demo.webp)

여기에 꽤 흥미로운 실무 디테일이 숨어 있습니다. `agy plugin list`에서는 분명 `1.0.4`로 표시되는데, 왜 `validate`에서는 `plugin.json: no version` 경고가 떴을까요?

`~/.gemini/config/plugins/abc/` 디렉터리를 열어 보니 매니페스트 파일이 두 개 공존하고 있었습니다. `gemini-extension.json`에는 `"version": "1.0.4"`가 적혀 있었지만, 네이티브 `plugin.json`에는 `{"name": "abc"}` 한 줄만 들어 있었던 것입니다. `list`는 호환성 차원에서 버전 번호를 읽어 왔지만, `validate`는 Antigravity 네이티브 플러그인 로딩 및 등록 규격에 따라 `plugin.json`을 엄격하게 검증하기 때문에 `version` 누락 위험을 단번에 잡아냈습니다.

`validate` 출력은 세 가지 수준으로 나뉩니다.

- **Error**: 로더가 해당 파일이나 플러그인 전체를 건너뛰며, 프로세스가 0이 아닌 종료 코드를 반환합니다.
- **Warning(`⚠`)**: 필드가 무시되거나 기본값으로 폴백되거나 Marketplace 빌드/등록이 불가능한 상태입니다. `--strict` 옵션을 붙이면 마찬가지로 0이 아닌 종료 코드를 반환하므로 CI나 pre-push 게이트에 바로 연동하기 적합합니다.
- **Note(`·`)**: 예를 들어 `logo` 누락 시 기본 아이콘으로 대체되는 등 단순 안내 성격의 메시지입니다.

또한 `validate`에는 원격 `.zip`, GitHub 하위 디렉터리 URL(`https://github.com/<owner>/<repo>/tree/<branch>/<path>`), 심지어 `marketplace.json`까지 직접 넘겨 목록 전체를 한 번에 검증할 수 있습니다. 임시 디렉터리로 내려받아 정적 읽기만 수행하며, **플러그인을 설치하거나 어떤 코드도 실행하지 않습니다.**

### 상태 저장과 UI 조작: `config.json`을 직접 편집하면 안 되는 이유

플러그인의 활성화 상태는 `~/.gemini/config/config.json`의 `plugins` 맵에 저장되며, 키로는 `plugin.json`의 `name`이 아니라 **플러그인 설치 디렉터리 이름(`dir`)**을 사용합니다.

```json
{
  "plugins": {
    "abc": { "enabled": false }
  }
}
```

평소 플러그인을 켜고 끌 때 **에디터로 `~/.gemini/config/config.json`을 직접 수정해서는 안 됩니다.** 이유는 두 가지입니다.

1. 이 파일은 `0600` 권한으로 원자적 쓰기(atomic write)가 이루어지며, 내부에 `userSettings`와 도구 권한 승인 상태가 함께 저장됩니다. 직접 편집하면 실행 중인 Language Server와 동시 쓰기 충돌이 발생해 다른 설정 상태가 덮어쓰일 위험이 있습니다.
2. 클라이언트를 우회해 파일을 직접 고치면 핫 리로드(hot reload)가 동작하지 않습니다. 올바른 방법은 `agy plugin enable/disable <name>`을 사용하거나 UI에서 `customization://<dir>` 상세 페이지를 열어 토글하는 것입니다(재시작 없이 즉시 반영됩니다).

여기에 더해 두 가지 경계 조건도 기억해 두어야 합니다.

- **내장 플러그인은 제거할 수 없습니다**: 클라이언트의 `/builtin/plugins/` 디렉터리에 있는 내장 플러그인은 릴리스와 함께 배포되므로 `uninstall`이 불가능합니다. 사용하지 않으려면 패널이나 CLI에서 비활성화만 할 수 있습니다.
- **UI 링크는 `customization://<dir>` 프로토콜만 인식합니다**: `plugin://`이나 `plugins://`로 작성하면 클라이언트가 인식하지 못해 클릭 불가한 일반 텍스트로 렌더링됩니다. 또한 `<dir>`에는 반드시 설치 디렉터리 이름을 넣어야 합니다. 구버전 Marketplace에서 설치한 플러그인은 디렉터리 이름이 숫자 형태의 catalog ID(예: `-1870732469773246571`)인 경우도 있으므로, `name`으로 링크를 조합하면 열리지 않습니다.

---

## 4. 팀 저장소 공유: `skills.json`과 `plugins.json` 상속 및 필터링

팀 내 공유라고 해서 반드시 "패키징·릴리스 → 전원 `agy plugin install`" 절차를 밟아야 하는 것은 아닙니다. 이미 하나의 대형 모노레포에서 협업 중이거나 사내 네트워크에 공용 읽기 전용 디렉터리가 있다면, Skill과 Plugin을 Git 저장소에 그대로 넣고 설정 파일로 선언해 두기만 해도 신규 멤버가 `git clone`만으로 추가 절차 없이 즉시 적용받을 수 있습니다.

Antigravity는 이런 시나리오를 위해 프로젝트의 `.agents/` 디렉터리(또는 전역 `~/.gemini/config/`)에 두는 동형(isomorphic) JSON 설정 파일 두 가지를 제공합니다.

- `.agents/skills.json`: 외부 디렉터리의 Skills를 명시적으로 마운트하고 상속합니다.
- `.agents/plugins.json`: 외부 디렉터리의 Plugins를 명시적으로 마운트하고 상속합니다.

### 상위 탐색 및 경로 해석 규칙

`AGENTS.md`와 마찬가지로 저장소에서 세션을 시작하면 시스템은 **현재 작업 디렉터리(CWD)에서 Git 루트까지 상위로 올라가며 탐색**하고, 거치는 모든 단계의 `.agents/skills.json`과 `.agents/plugins.json`을 적용합니다. 따라서 저장소 루트의 `.agents/`에 매니페스트를 커밋해 두면 팀원이 어느 하위 서비스 디렉터리에서 `agy`를 실행하든 공유 설정이 자동으로 로드됩니다.

매니페스트 안의 각 `path`는 다음 세 가지 규칙으로 해석됩니다.

| `path` 표기 방식 | 해석 기준 | 예시 |
| :--- | :--- | :--- |
| `/`로 시작 | 로컬 파일시스템 절대 경로 | `"/opt/company-agents/base-plugins.json"` |
| `~/`로 시작 | 현재 사용자 홈 디렉터리 | `"~/team-shared/skills"` |
| 상대 경로 | 해당 `.agents/`의 상위 디렉터리 기준 우선 해석, 존재하지 않으면 저장소 루트로 폴백 | `"tools/agents/plugins"` |

### 스키마: `inherits` 상속 + `entries` 1단계 스캔

`skills.json`과 `plugins.json`은 완전히 동일한 스키마를 공유하며 최상위 배열은 두 개뿐입니다.

- `inherits`: 다른 `skills.json` / `plugins.json` 파일을 상속하며, 선언된 순서대로 병합합니다.
- `entries`: 직접 스캔할 디렉터리를 지정합니다. **각 디렉터리는 정확히 1단계 하위 디렉터리만 스캔**하며 재귀적으로 깊게 탐색하지 않습니다.

두 배열 안의 각 객체는 동일한 3개 필드를 지원합니다. `path`(필수), `include_only`(선택, 화이트리스트 패턴 배열), `exclude`(선택, 디렉터리 이름 기준 정규식 제외 배열)입니다.

### 멀티 팀원 VCS 공유 적용 예시

사내 공용 저장소에서 기본 Skill과 Plugin을 관리하고, 현재 업무 모노레포의 `tools/agents/` 하위에 프로젝트 전용 커스터마이징을 두면서 아직 검증이 끝나지 않은 항목에는 `experimental-*` 접두사를 붙였다고 가정해 보겠습니다. 저장소 루트에 아래 두 파일만 커밋하면 됩니다.

`.agents/plugins.json`:

```json
{
  "inherits": [
    {
      "path": "~/company-ai-kit/plugins.json",
      "exclude": ["legacy-deploy"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/plugins",
      "exclude": ["experimental-.*"]
    }
  ]
}
```

`.agents/skills.json`:

```json
{
  "inherits": [
    {
      "path": "~/company-ai-kit/skills.json",
      "include_only": ["code-review", "sql-audit", "incident-triage"]
    }
  ],
  "entries": [
    {
      "path": "tools/agents/skills",
      "exclude": ["draft-.*"]
    }
  ]
}
```

`tools/agents/`와 `.agents/*.json`을 함께 Git에 커밋한 뒤, 팀 상황에 맞는 도입 경로는 아래 의사결정 트리를 기준으로 선택할 수 있습니다.

{% mermaid %}
flowchart TD
    S["팀에서 Agent 커스터마이징 공유 필요"] --> Q1{"기존 Claude Code 또는<br/>Gemini CLI 확장이 이미 있는가?"}
    Q1 -- "예" --> IMP["agy plugin import 실행<br/>매니페스트 자동 마이그레이션 및 hooks/hooks.json 스테이징"]
    Q1 -- "아니오" --> Q2{"MCP / Hook 등 다중 컴포넌트가 묶여<br/>통합 스위치가 필요한가?"}
    Q2 -- "아니오: 순수 규칙과 스킬" --> VCS["저장소 tools/agents/ 및 .agents/rules/에 배치<br/>.agents/skills.json으로 상속 및 필터링"]
    VCS --> VCS_END["Git에 커밋: 신규 멤버 clone 시 즉시 자동 적용"]
    Q2 -- "예: 다중 컴포넌트 완결형 기능" --> PKG["단일 경계로 디렉터리 구성<br/>plugin.json 작성(name/version/description 필수)"]
    PKG --> VAL["agy plugin validate --strict 실행<br/>모든 Error 및 Warning 제거"]
    VAL --> Q3{"배포 범위는?"}
    Q3 -- "단일 저장소 팀 공용" --> MP1["저장소에 넣고 .agents/plugins.json으로 마운트"]
    Q3 -- "멀티 저장소 / 공개 배포" --> MP2["Git 저장소 또는 Marketplace에 배포<br/>팀원이 agy plugin install로 원클릭 설치"]
{% endmermaid %}

---

## 5. 패키징 및 공유 시 가장 흔히 겪는 5가지 함정

1. **네이티브 플러그인의 `hooks.json`을 `hooks/hooks.json`에 넣어 두는 실수**
   Claude Code 플러그인에서 마이그레이션해 온 경우 습관적으로 `hooks/` 하위 디렉터리를 만들기 쉽습니다. 하지만 `agy plugin import`(또는 `install`)로 순수 Claude/Gemini 확장을 가져올 때만 CLI가 `hooks/hooks.json`을 루트로 옮겨 줍니다. **디렉터리에 `plugin.json`이 존재하거나 `plugins.json`으로 직접 마운트하는 경우, 런타임 로더는 오직 루트의 `hooks.json`만 인식**하므로 하위 디렉터리에 둔 Hook은 아무 경고 없이 전부 무효화됩니다.

2. **`plugin.json`의 `name`과 설치 디렉터리 이름 `dir`을 혼동하거나 전역 `name`이 충돌하는 문제**
   `name`은 전역 고유 네임스페이스를 차지합니다. 서로 다른 디렉터리의 플러그인 두 개가 같은 `name`을 선언하면 나중에 로드되는 쪽이 **조용히 무시**됩니다. 반면 `config.json`의 토글 기록과 UI 링크 `customization://<dir>`는 모두 설치 디렉터리 이름인 `dir`을 기준으로 삼습니다. 수동으로 만든 디렉터리는 `team-kit-v2`인데 `plugin.json`에는 `"name": "team-kit"`이라고 적어 두면, `team-kit`으로 링크를 조합하거나 상태를 확인할 때 어긋나게 됩니다. 가장 안전한 원칙은 디렉터리 이름과 `name`을 정확히 일치시키는 것입니다.

3. **사용자 레벨 MCP 네이밍 규칙과 플러그인 네임스페이스를 혼동하거나, 식별성이 떨어지는 이름을 붙이는 문제**
   Antigravity는 플러그인 내부의 MCP Server에 `<plugin>_<server>` 접두사(예: `local-k3s-mcp_db`)를 자동으로 붙여 다른 플러그인과의 충돌을 막아 줍니다. 하지만 **사용자 레벨 `~/.gemini/config/mcp_config.json`은 여전히 평면 전역 네임스페이스**이므로, `db`나 `api`처럼 단순한 이름을 쓰면 로컬 기존 서비스를 덮어쓰기 쉽습니다. 또한 플러그인 내부에서 접두사가 자동 부여되더라도 여러 환경에서 비슷한 플러그인 이름을 함께 쓴다면, `readonly-db`나 `release-jira`처럼 의미가 분명한 이름을 지어 두는 편이 모델이 도구를 잘못 선택할 확률을 크게 낮춥니다.

4. **`agy plugin validate --strict`를 건너뛰고 바로 팀에 배포하거나 Marketplace에 제출하는 실수**
   로더의 `plugin.json` 오류 허용 방식은 지나치게 "조용"합니다. 알 수 없는 최상위 필드는 조용히 버려지고, 잘못된 `logo` URL은 조용히 표시되지 않으며, 3개를 넘는 `suggestedPrompts`는 조용히 잘리고, `version`이 빠지면 등록이 거부됩니다. 이런 오류는 눈으로 JSON을 훑어서는 놓치기 쉬우므로 저장소 CI에 `agy plugin validate . --strict`를 넣어 두는 것이 가장 저렴하고 확실한 안전장치입니다.

5. **`skills.json` / `plugins.json`의 스캔 깊이와 `exclude` 적용 범위를 오해하는 문제**
   주의할 지점은 두 가지입니다. 첫째, `entries`가 깊은 하위 디렉터리까지 재귀적으로 스캔한다고 착각하기 쉬운데 실제로는 **1단계 하위 디렉터리만 스캔**합니다. 스킬을 도메인별로 한 단계 더 묶어 `tools/agents/skills/backend/sql-audit/SKILL.md`처럼 배치했다면 상위 경로인 `tools/agents/skills`만 적어서는 탐색되지 않으며 그룹별 디렉터리를 `entries`에 각각 나열해야 합니다. 둘째, 저장소 `skills.json` 최상단에 `exclude`를 쓰면 팀원이 `~/.gemini/config/`에 개인적으로 설치한 전역 스킬까지 비활성화할 수 있다고 생각하기 쉬운데, 공식 문서에 명시되어 있듯 **최상위 `exclude`는 명시적으로 설정한 매니페스트 경로에만 적용되며 사용자 개인 환경에서 상속된 커스터마이징은 절대 필터링하지 않습니다.**

---

## 시리즈 내비게이션

- 목차: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
- 이전 글: [MCP와 MCP Apps: 외부 도구 연동 및 `ui://` 임베디드 인터페이스](/ko/2026/11/28/antigravity/08-mcp-servers-and-mcp-apps-ui/)
- 다음 글: [멀티 Agent 오케스트레이션: Subagents, `/swarm`, Python Workflows](/ko/2026/11/28/antigravity/10-multi-agent-subagents-swarm-and-workflows/)
