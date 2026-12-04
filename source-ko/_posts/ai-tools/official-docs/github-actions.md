---
title: "공식 문서 정독: Claude Code GitHub Actions"
date: 2026-03-09 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP 및 도구 통합
categories: [AI 도구 시리즈]
series: claude-code
series_index: 20
description: "Claude Code GitHub Actions를 활용하면 PR과 Issue에서 @claude 멘션만으로 AI가 자동으로 코드를 작성하고, 버그를 수정하며, PR을 생성하게 할 수 있습니다. 이 글에서는 공식 문서를 정독하며 v1 설정, 파라미터 마이그레이션, 엔터프라이즈 배포 및 실전 시행착오 경험을 정리합니다."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/ko/github-actions
---

> 💬 hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다.

---

## 1. 이 기능은 무엇인가

Claude Code GitHub Actions는 PR이나 Issue 댓글 창에서 `@claude`를 멘션해 AI에게 작업을 맡길 수 있는 공식 Action입니다. PR 자동 생성, Issue를 코드로 구현하기, 버그 수정, 코드 품질 리뷰 같은 작업을 수행할 수 있습니다.

GitHub 기본 제공 Code Review와 달리, 이 Action은 `@claude`로 수동 트리거해야 동작하며 모든 PR에 자동으로 댓글을 달지 않습니다. 또한 Claude는 리포지토리 루트 디렉터리의 `CLAUDE.md`를 읽어 프로젝트 규칙을 파악하므로, 임의의 스타일이 아니라 팀에서 정한 코드 스타일에 맞춰 결과를 출력합니다.

코드는 제3자 서버를 거치지 않고 GitHub 서버에서 실행되며, 기업 환경에서는 AWS Bedrock이나 Google Vertex AI를 연동해 데이터 상주(Data Residency)와 과금을 직접 제어할 수 있습니다.

<!-- more -->

---

## 2. 공식 가이드 정독

### 2.1 설치 및 설정

가장 간단한 방법은 Claude Code 터미널에서 슬래시 명령어(Skills, 내장 단축 명령어)를 실행하는 것입니다.

```bash
/install-github-app
```

이 명령어를 실행하면 앱 설치와 API Key 설정을 단계별로 안내해 줍니다. 자동 설치가 실패할 경우, 아래 세 단계에 따라 수동으로 설정합니다.

1. https://github.com/apps/claude 에 접속해 GitHub App을 설치합니다.
2. 리포지토리의 Settings → Secrets and variables → Actions에서 `ANTHROPIC_API_KEY`를 추가합니다.
3. 워크플로우 파일을 생성합니다.

```yaml
name: Claude Code

on:
  issue_comment:
    types: [created]
  pull_request_review_comment:
    types: [created]

permissions:
  contents: write
  pull-requests: write
  issues: write

jobs:
  claude:
    if: contains(github.event.comment.body, '@claude')
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
```

`permissions`에 쓰기 권한을 반드시 명시적으로 선언해야 합니다. GitHub App 역시 Contents, Issues, Pull requests 세 가지 항목의 읽기/쓰기 권한이 필요하며, 그렇지 않으면 Claude가 코드를 푸시하거나 PR을 생성할 수 없습니다.

### 2.2 Action 파라미터 상세 및 v1 마이그레이션

v1 버전(GA)에서는 설정이 크게 간소화되었습니다. `prompt`가 기존 `direct_prompt`와 `override_prompt`를 통합했고, `claude_args`가 `max_turns`, `model`, `custom_instructions` 등 여러 파라미터를 하나로 합쳤으며, `mode` 파라미터는 완전히 제거되어 자동 감지 방식으로 변경되었습니다.

**Beta → v1 마이그레이션 매핑:**

| 기존 파라미터 | v1 파라미터 | 설명 |
|---|---|---|
| `mode` | 삭제 | 자동 감지, 별도 설정 불필요 |
| `direct_prompt` | `prompt` | 파라미터 이름 변경 |
| `override_prompt` | `prompt` + GitHub 변수 | `prompt`로 통합 |
| `custom_instructions` | `claude_args: --append-system-prompt` | `claude_args`로 이동 |
| `max_turns` | `claude_args: --max-turns` | `claude_args`로 이동 |
| `model` | `claude_args: --model` | `claude_args`로 이동 |
| `allowed_tools` | `claude_args: --allowedTools` | `claude_args`로 이동 |
| `disallowed_tools` | `claude_args: --disallowedTools` | `claude_args`로 이동 |
| `claude_env` | `settings` | JSON 형식 설정 |

**Action 전체 파라미터 목록:**

| 파라미터 | 설명 | 필수 여부 |
|---|---|---|
| `anthropic_api_key` | Anthropic API 키 | 예(Bedrock/Vertex 제외) |
| `prompt` | Claude에게 전달할 지시 사항(일반 텍스트 또는 슬래시 명령어) | 아니요(댓글 트리거 시 생략 가능) |
| `claude_args` | Claude Code CLI에 전달할 인자 문자열 | 아니요 |
| `github_token` | GitHub API 토큰(기본값: `GITHUB_TOKEN`) | 아니요 |
| `trigger_phrase` | 트리거 문구(기본값: `@claude`) | 아니요 |
| `use_bedrock` | AWS Bedrock 사용 여부 | 아니요 |
| `use_vertex` | Google Vertex AI 사용 여부 | 아니요 |
| `settings` | JSON 형식 설정(기존 `claude_env` 대체) | 아니요 |

`claude_args`에서 가장 자주 사용하는 주요 CLI 파라미터는 다음과 같습니다.

```yaml
claude_args: |
  --max-turns 10
  --model claude-sonnet-4-6
  --append-system-prompt "Follow our coding standards"
  --allowedTools Read,Write,Edit,Bash,Glob,Grep
  --debug
```

`prompt` 파라미터는 슬래시 명령어(Skills)도 지원합니다. 예를 들어 `prompt: "/review"`를 지정하면 Claude Code에 내장된 코드 리뷰 스킬을 실행할 수 있습니다. `prompt`로 지시 사항을 전달하는 것 외에도 리포지토리의 `CLAUDE.md`에 프로젝트 차원의 규칙을 정의할 수 있으며, 이것이 Claude의 동작을 커스터마이징하는 가장 기본적인 방법입니다. 워크플로우 단위의 일회성 지시는 `prompt`에, 프로젝트 전체에 지속적으로 적용할 규칙은 `CLAUDE.md`에 작성하면 두 설정이 함께 적용됩니다.

### 2.3 대표적인 활용 시나리오

**코드 리뷰 워크플로우** — PR이 열리거나 업데이트될 때 자동으로 리뷰 수행:

```yaml
name: Code Review
on:
  pull_request:
    types: [opened, synchronize]

jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          prompt: "Review this pull request for code quality and security"
          claude_args: "--max-turns 5"
```

**스케줄 작업** — cron으로 일일 또는 주간 리포트 트리거:

```yaml
name: Daily Report
on:
  schedule:
    - cron: "0 9 * * *"

jobs:
  report:
    runs-on: ubuntu-latest
    steps:
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          prompt: "Generate a summary of yesterday's commits and open issues"
          claude_args: "--model opus"
```

**댓글 창에서 자주 사용하는 명령어:**

- `@claude implement this feature` — 기능 구현 요청
- `@claude fix the failing test` — 실패하는 테스트 수정
- `@claude how should I handle error cases?` — 구현 방향 질문 및 상담

본질적으로 `prompt`와 `claude_args`의 조합만으로도 원하는 대부분의 워크플로우를 구현할 수 있습니다. 공식 저장소의 [examples 디렉터리](https://github.com/anthropics/claude-code-action/tree/main/examples)에서 더 많은 템플릿을 확인할 수 있습니다.

### 2.4 엔터프라이즈 배포: Bedrock과 Vertex AI

기업 환경에서는 Anthropic API 대신 AWS Bedrock이나 Google Vertex AI를 사용할 수 있으며, OIDC(OpenID Connect, 신원 연합 인증 프로토콜)를 통해 인증하므로 별도의 API Key가 필요하지 않습니다. 두 방식의 핵심 설정 차이는 다음과 같습니다.

**AWS Bedrock** — 먼저 AWS 자격 증명을 설정해야 합니다.

```yaml
- name: Configure AWS credentials
  uses: aws-actions/configure-aws-credentials@v4
  with:
    role-to-assume: arn:aws:iam::ACCOUNT_ID:role/ClaudeCodeRole
    aws-region: us-east-1

- name: Run Claude Code
  uses: anthropics/claude-code-action@v1
  with:
    use_bedrock: true
```

**Google Vertex AI** — 먼저 GCP 인증을 구성해야 합니다.

```yaml
- name: Authenticate to Google Cloud
  uses: google-github-actions/auth@v2
  with:
    workload_identity_provider: 'projects/NUMBER/locations/global/workloadIdentityPools/POOL/providers/PROVIDER'
    service_account: 'claude-code@PROJECT_ID.iam.gserviceaccount.com'

- name: Run Claude Code
  uses: anthropics/claude-code-action@v1
  with:
    use_vertex: true
```

두 방식 모두 OIDC 활성화를 위해 `permissions`에 `id-token: write`를 추가해야 하며, `anthropic_api_key`는 필요하지 않습니다.

---

## 3. 실전 경험

> 💬 hippo: 아래는 실제로 사용하면서 겪은 시행착오와 실전 노하우입니다.

**Claude의 커밋에 CI가 트리거되지 않는 문제**: 가장 흔하게 겪는 함정입니다. 기본 `GITHUB_TOKEN`으로 발생한 이벤트는 다른 워크플로우를 연쇄 트리거하지 않기 때문에, Claude가 푸시해도 기존 CI가 실행되지 않습니다. 이를 해결하려면 기본 `GITHUB_TOKEN` 대신 GitHub App에서 발급한 토큰을 사용해야 합니다.

**CLAUDE.md가 핵심입니다**: 리포지토리 루트 디렉터리에 `CLAUDE.md`를 두고 코드 스타일, 리뷰 기준, 프로젝트 규칙을 명시해 두는 것을 강력히 권장합니다. Claude는 이 파일의 규칙을 충실히 따르며, 파일이 없으면 추측에 의존할 수밖에 없습니다. 임시 지시는 `prompt`에, 영구적인 프로젝트 규칙은 `CLAUDE.md`에 작성하면 두 내용이 함께 적용됩니다.

**비용 절감을 위한 3가지 핵심 설정**:

```yaml
# 1. 반복 턴 수 제한
claude_args: "--max-turns 5"

# 2. workflow 타임아웃 설정
jobs:
  claude:
    timeout-minutes: 10

# 3. 동시성 제어: 동일 PR에서는 하나의 Claude 작업만 실행
concurrency:
  group: claude-${{ github.event.issue.number || github.event.pull_request.number }}
  cancel-in-progress: true
```

---

## 4. 자주 묻는 질문

**Q: Claude가 @claude 명령어에 응답하지 않습니다.**

A: 다음 순서대로 점검해 보시기 바랍니다. 리포지토리에 App이 설치되었는지 확인 → 워크플로우 파일이 `.github/workflows/` 아래에 있는지 확인 → Secrets에 `ANTHROPIC_API_KEY`가 등록되었는지 확인 → `/claude`가 아니라 `@claude`로 입력했는지 확인합니다.

**Q: Claude의 커밋에서 기존 CI가 실행되지 않습니다.**

A: 기본 Actions 사용자 대신 GitHub App이나 커스텀 App으로 발급한 토큰을 사용해야 합니다. 또한 워크플로우 트리거 조건에 `pull_request` 이벤트가 포함되어 있는지도 확인합니다.

**Q: API 인증에 실패합니다.**

A: Anthropic API를 직접 연동한 경우 키 유효성과 잔액을 확인하고, Bedrock/Vertex를 사용하는 경우 클라우드 자격 증명과 IAM 역할 설정을 점검합니다.

**Q: 비용은 어떤 항목으로 구성됩니까?**

A: 크게 두 가지로 구성됩니다. GitHub Actions 실행 시간(러너 자체 비용)과 API 토큰 사용량(작업 복잡도와 코드베이스 규모에 따라 변동)입니다. `--max-turns`를 제한하고 타임아웃을 설정하는 것이 가장 효과적인 비용 절감 방법입니다.

---

## 5. 요약

핵심 흐름은 App 설치 → API Key 설정 → 워크플로우 작성 → `@claude` 트리거 순으로 진행됩니다. 핵심 포인트는 `CLAUDE.md`로 프로젝트 규칙을 정의하고, `--max-turns`로 비용을 제어하며, 기업 환경에서는 Bedrock이나 Vertex AI로 데이터 상주를 관리하는 것입니다. 더 많은 예시는 공식 [examples 디렉터리](https://github.com/anthropics/claude-code-action/tree/main/examples)를 참고하시기 바랍니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Remote Control 원격 제어](/ko/2026/03/10/ai-tools/official-docs/remote-control/)
- 다음 글: [공식 문서 정독: Claude Code GitLab CI/CD](/ko/2026/03/08/ai-tools/official-docs/gitlab-ci-cd/)

---

*이 글은 [Claude Code GitHub Actions - Claude Code Docs](https://code.claude.com/docs/ko/github-actions)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-03-31*
