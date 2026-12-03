---
title: "공식 문서 정독: Claude Code GitLab CI/CD"
date: 2026-03-08 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - MCP 및 도구 통합
categories: [AI 도구 시리즈]
series: claude-code
series_index: 21
description: "GitLab CI/CD에 Claude Code를 통합하여 Issue를 자동으로 MR로 전환하고 코드를 자동 수정하는 방법을 정리합니다. Claude API, AWS Bedrock, Google Vertex AI 세 가지 백엔드를 지원하므로 기업은 데이터 레지던시 요구 사항에 맞춰 선택할 수 있습니다."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/zh-CN/gitlab-ci-cd
---

> hippo: 상상해 보십시오. Issue에서 `@claude`를 멘션하기만 하면 AI가 자동으로 요구 사항을 분석하고 코드를 작성한 뒤 MR까지 열어줍니다. 공상 과학 이야기가 아니라 GitLab CI/CD와 Claude Code가 실제로 제공하는 기능입니다.

---

## 1. 이 기능은 무엇인가

Claude Code를 GitLab CI/CD에 통합하면 `@claude` 멘션만으로 AI가 코딩 작업을 수행하도록 지시할 수 있습니다. 전체 흐름은 다음과 같습니다. Issue나 MR에서 `@claude`를 멘션해 요구 사항을 전달하면 → GitLab이 CI 작업(Job)을 트리거하고 → Claude Code가 격리된 컨테이너에서 코드를 분석해 수정 사항을 구현한 뒤 → 자동으로 MR을 생성해 결과를 제출합니다.

핵심 가치를 한눈에 정리하면 다음과 같습니다.

| 기능 | 설명 |
|---|---|
| 즉시 MR 생성 | 요구 사항만 설명하면 Claude가 완성된 MR을 바로 생성 |
| 자동화 구현 | 명령 한 줄로 Issue를 동작하는 코드로 전환 |
| 프로젝트 인식 | 저장소의 `CLAUDE.md`를 읽어 기존 코드 스타일을 준수 |
| 엔터프라이즈 지원 | 세 가지 클라우드 백엔드 선택 가능, 다양한 데이터 레지던시 요구 사항 대응 |
| 기본 보안 보장 | 격리된 컨테이너에서 실행되며 모든 변경 사항은 반드시 MR 리뷰를 거쳐야 함 |

<!-- more -->

---

## 2. 공식 가이드 정독

### 2.1 동작 원리: 세 가지 핵심 메커니즘

Claude Code가 GitLab CI에서 어떻게 동작하는지 이해하려면 세 가지 핵심 메커니즘을 파악해야 합니다.

**이벤트 기반 오케스트레이션** — GitLab이 설정된 트리거(수동 실행, MR 이벤트, webhook)를 감지하고 `@claude` 멘션이 확인되면, 작업(Job)이 스레드에서 댓글과 컨텍스트를 수집하고 저장소에서 코드를 가져와 구조화된 프롬프트를 만들어 Claude에 전달합니다.

**제공업체 추상화** — Claude Code는 세 가지 AI 백엔드를 지원합니다.

| 제공업체 | 인증 방식 | 적합한 시나리오 |
|---|---|---|
| Claude API (SaaS) | API Key | 빠른 입문, 개인 및 소규모 팀 |
| AWS Bedrock | IAM + OIDC(정적 키가 필요 없는 인증 방식) | AWS 사용자, 데이터 레지던시 컴플라이언스 |
| Google Vertex AI | Workload Identity Federation(GCP 네이티브 키리스 인증) | GCP 환경, 엔터프라이즈 컴플라이언스 |

**샌드박스 실행** — 모든 상호작용은 권한이 제한된 컨테이너 내부에서 실행됩니다. Claude Code는 워크스페이스 범위로 쓰기 권한을 강제 제한하며, 모든 변경 사항은 반드시 MR 프로세스를 거쳐야 메인 브랜치에 병합할 수 있습니다.

### 2.2 빠른 설정: 5분 만에 실행하기

**1단계**: GitLab 프로젝트에 CI/CD 변수를 추가합니다. Settings → CI/CD → Variables로 이동해 `ANTHROPIC_API_KEY`를 추가하고, 반드시 **Mask variable**(마스킹)과 **Protected**(보호됨) 옵션을 체크합니다.

**2단계**: `.gitlab-ci.yml`에 다음 작업(Job)을 추가합니다.

```yaml
stages:
  - ai

claude:
  stage: ai
  image: node:24-alpine3.21
  rules:
    - if: '$CI_PIPELINE_SOURCE == "web"'
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
  variables:
    GIT_STRATEGY: fetch
  before_script:
    - apk update
    - apk add --no-cache git curl bash
    - curl -fsSL https://claude.ai/install.sh | bash
  script:
    - /bin/gitlab-mcp-server || true
    - echo "$AI_FLOW_INPUT for $AI_FLOW_CONTEXT on $AI_FLOW_EVENT"
    - >
      claude
      -p "${AI_FLOW_INPUT:-'Review this MR and implement the requested changes'}"
      --permission-mode acceptEdits
      --allowedTools "Bash Read Edit Write mcp__gitlab"
      --debug
```

핵심 파라미터 몇 가지를 살펴보겠습니다.

| 파라미터 | 설명 |
|---|---|
| `-p` | 인라인 프롬프트. `AI_FLOW_INPUT`은 webhook/API를 통해 전달되는 사용자 지시 내용 |
| `--permission-mode acceptEdits` | Claude가 확인을 묻지 않고 파일을 자동으로 편집하도록 허용 |
| `--allowedTools` | 도구 화이트리스트. `mcp__gitlab`을 통해 Claude가 GitLab API를 호출 가능 |
| `--debug` | 상세 로그 출력, 문제 원인 파악 시 필수 |
| `AI_FLOW_INPUT` | webhook으로 전달된 사용자 지시 텍스트 |
| `AI_FLOW_CONTEXT` | 트리거 컨텍스트(Issue/MR 번호 등) |
| `AI_FLOW_EVENT` | 이벤트 유형 |

`/bin/gitlab-mcp-server`는 GitLab이 제공하는 MCP 서버(AI가 외부 도구와 연결되도록 지원하는 표준 프로토콜)로, Claude가 댓글을 작성하고 MR을 생성하는 등 GitLab API를 조작할 수 있게 해줍니다. `|| true`를 붙이면 MCP 서버 실행이 실패하더라도 이후 스크립트가 계속 실행됩니다.

### 2.3 엔터프라이즈 배포: AWS Bedrock 및 Google Vertex AI

기업 환경에서는 데이터가 Anthropic을 거치지 않도록 자체 클라우드 인프라에서 Claude Code를 완전히 독립적으로 운영할 수 있습니다. 두 방안의 공통점은 **정적 키를 사용하지 않고**, 모두 OIDC 신뢰 체인을 통해 임시 자격 증명을 발급받는다는 것입니다.

**AWS Bedrock**의 핵심 흐름은 다음과 같습니다. GitLab CI 작업에 기본 포함된 JWT 토큰(`CI_JOB_JWT_V2`)을 이용해 → AWS STS에서 임시 자격 증명을 발급받고 → 이 임시 자격 증명으로 Bedrock API를 호출합니다. GitLab에는 `AWS_ROLE_TO_ASSUME`(IAM 역할 ARN)과 `AWS_REGION`(예: `us-west-2`) 두 가지 변수를 설정합니다.

```yaml
claude-bedrock:
  stage: ai
  image: node:24-alpine3.21
  rules:
    - if: '$CI_PIPELINE_SOURCE == "web"'
  before_script:
    - apk add --no-cache bash curl jq git python3 py3-pip
    - pip install --no-cache-dir awscli
    - curl -fsSL https://claude.ai/install.sh | bash
    # 用 GitLab OIDC 令牌换 AWS 临时凭证
    - export AWS_WEB_IDENTITY_TOKEN_FILE="${CI_JOB_JWT_FILE:-/tmp/oidc_token}"
    - if [ -n "${CI_JOB_JWT_V2}" ]; then printf "%s" "$CI_JOB_JWT_V2" > "$AWS_WEB_IDENTITY_TOKEN_FILE"; fi
    - >
      aws sts assume-role-with-web-identity
      --role-arn "$AWS_ROLE_TO_ASSUME"
      --role-session-name "gitlab-claude-$(date +%s)"
      --web-identity-token "file://$AWS_WEB_IDENTITY_TOKEN_FILE"
      --duration-seconds 3600 > /tmp/aws_creds.json
    - export AWS_ACCESS_KEY_ID="$(jq -r .Credentials.AccessKeyId /tmp/aws_creds.json)"
    - export AWS_SECRET_ACCESS_KEY="$(jq -r .Credentials.SecretAccessKey /tmp/aws_creds.json)"
    - export AWS_SESSION_TOKEN="$(jq -r .Credentials.SessionToken /tmp/aws_creds.json)"
  script:
    - /bin/gitlab-mcp-server || true
    - >
      claude
      -p "${AI_FLOW_INPUT:-'Implement the requested changes and open an MR'}"
      --permission-mode acceptEdits
      --allowedTools "Bash Read Edit Write mcp__gitlab"
      --debug
  variables:
    AWS_REGION: "us-west-2"
```

**Google Vertex AI**는 Workload Identity Federation(WIF)을 통해 유사한 방식의 키리스 인증을 구현합니다. GCP에서 GitLab OIDC를 신뢰하도록 WIF Provider를 구성한 뒤, 서비스 계정 가장(Impersonation)을 통해 액세스 토큰을 발급받습니다. GitLab에는 `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `CLOUD_ML_REGION` 세 가지 변수를 설정합니다.

세 가지 백엔드의 CI/CD 변수를 비교하면 다음과 같습니다.

| 변수 | Claude API | AWS Bedrock | Vertex AI |
|---|---|---|---|
| 인증 변수 | `ANTHROPIC_API_KEY` | `AWS_ROLE_TO_ASSUME` | `GCP_WORKLOAD_IDENTITY_PROVIDER` |
| 리전 변수 | — | `AWS_REGION` | `CLOUD_ML_REGION` |
| 추가 변수 | — | — | `GCP_SERVICE_ACCOUNT` |
| 마스킹 필요 여부 | 예(API Key) | 아니요(OIDC) | 아니요(WIF) |

---

## 3. 대표적인 활용 사례와 고급 설정

### 3.1 세 가지 대표 활용 사례

**Issue를 MR로 전환** — Issue 댓글에 다음과 같이 작성합니다.

```text
@claude implement this feature based on the issue description
```

Claude가 Issue와 코드베이스를 분석해 새 브랜치에서 변경 사항을 작성하고, 리뷰를 위한 MR을 생성합니다.

**MR 토론 중 도움 요청** — MR 토론 스레드에 다음과 같이 작성합니다.

```text
@claude suggest a concrete approach to cache the results of this API call
```

Claude가 구체적인 방안을 제안하고 코드를 추가한 뒤 MR을 업데이트합니다.

**빠른 버그 수정** — Issue 또는 MR 댓글에 다음과 같이 작성합니다.

```text
@claude fix the TypeError in the user dashboard component
```

Claude가 오류 원인을 찾아 수정 사항을 구현하고, 기존 브랜치를 업데이트하거나 새 MR을 엽니다.

### 3.2 동작 커스터마이징과 성능 최적화

**CLAUDE.md에 가장 먼저 투자해야 합니다.** 저장소 루트 디렉터리에 `CLAUDE.md` 파일을 두고 코딩 표준, 프로젝트 컨벤션, 보안 요구 사항을 명시해 두면 Claude가 실행 시 자동으로 읽어 준수합니다.

커스텀 프롬프트를 전달하는 방법은 두 가지입니다. 간단한 지시는 `-p`로 인라인 전달하고, 보안 리뷰 체크리스트처럼 복잡한 지시는 `--prompt-file`을 사용해 파일로 전달합니다. 비용을 통제해야 하는 팀이라면 `--max-turns`(AI 반복 횟수 제한)와 `--timeout-minutes`(실행 시간 제한)가 핵심 파라미터입니다.

```yaml
claude:
  stage: ai
  timeout: 30m
  script:
    - >
      claude
      -p "${AI_FLOW_INPUT:-'Implement the requested changes'}"
      --permission-mode acceptEdits
      --max-turns 10
      --timeout-minutes 20
      --allowedTools "Bash Read Edit Write mcp__gitlab"
```

자주 사용하는 파라미터와 변수를 정리하면 다음과 같습니다.

| 파라미터/변수 | 설명 |
|---|---|
| `-p` | 인라인 프롬프트 텍스트 |
| `--prompt-file` | 파일에서 프롬프트 읽기 |
| `--max-turns` | Claude 내부 반복 횟수 제한(비용 통제) |
| `--timeout-minutes` | 총 실행 시간 제한 |
| `GIT_STRATEGY` | Git 가져오기 전략, `fetch`(증분 방식) 권장 |
| `GITLAB_ACCESS_TOKEN` | 선택 사항, `CI_JOB_TOKEN`을 대체하는 프로젝트 액세스 토큰(`api` 스코프 필요) |

---

## 4. hippo의 실전 경험

> hippo: 실제 사용 과정에서 겪었던 시행착오와 실무 권장 사항을 정리했습니다.

### 4.1 겪었던 시행착오

**@claude가 응답하지 않는 경우** — 가장 흔한 원인 세 가지는 다음과 같습니다. 파이프라인 자체가 트리거되지 않았거나(`rules`의 `CI_PIPELINE_SOURCE` 조건이 일치하는지 확인), API Key 변수 설정에 문제가 있거나(마스킹과 'Protected' 옵션은 서로 충돌하지 않지만 변수가 실제로 존재하는지 확인 필요), `@claude` 대신 `/claude`로 잘못 입력한 경우입니다(`/`는 슬래시 명령어이고, `@`가 멘션 트리거입니다).

**작업(Job)이 댓글을 달거나 MR을 열지 못하는 경우** — `CI_JOB_TOKEN`의 기본 권한이 부족할 수 있습니다. Claude는 정상 실행되지만 GitLab에 결과를 기록하지 못한다면 두 가지를 확인해야 합니다. `--allowedTools`에 `mcp__gitlab`이 포함되어 있는지, 그리고 기본 job token 대신 `GITLAB_ACCESS_TOKEN`을 설정해야 하는지 점검하십시오.

**OIDC 인증 오류** — AWS Bedrock의 OIDC 신뢰 정책에서 `project_path`에 프로젝트 경로를 잘못 기입하면(예: group 접두사를 누락한 경우) `AssumeRoleWithWebIdentity`가 즉시 실패하지만 오류 메시지는 단순히 "not authorized"라고만 표시됩니다. 먼저 AWS CloudTrail에서 실제 `sub` claim 값을 확인한 뒤 신뢰 정책과 대조해 보시는 것을 권장합니다.

### 4.2 실무 활용 팁

**먼저 Claude API로 전체 흐름을 검증한 뒤 엔터프라이즈 백엔드로 전환하십시오.** API Key 방식은 설정이 가장 간단합니다. 먼저 `@claude` 트리거 → CI 실행 → MR 생성까지 전체 파이프라인이 정상 동작하는지 확인한 다음에 Bedrock이나 Vertex AI의 OIDC 설정에 시간을 투자하십시오. 그렇지 않으면 문제가 생겼을 때 Claude Code 설정 문제인지 OIDC 설정 문제인지 원인을 가려내기 어렵습니다.

**CLAUDE.md는 투자 대비 효과가 가장 높은 설정입니다.** 파라미터 튜닝에 시간을 쏟기보다 프로젝트 코딩 규칙, 테스트 요구 사항, 금지 작업을 명확히 적어 두는 편이 훨씬 효과적입니다. 잘 작성된 `CLAUDE.md` 하나만으로도 Claude의 결과물 품질이 "쓸 만한 수준"에서 "거의 바로 병합 가능한 수준"으로 올라갑니다.

**MR은 반드시 사람이 직접 리뷰하십시오.** Claude가 작성한 코드가 정상 실행된다고 해서 완벽하게 작성되었다는 뜻은 아닙니다. 특히 데이터베이스 작업, 권한 검증, 동시성 처리가 포함된 코드는 반드시 한 줄씩 꼼꼼히 확인해야 합니다. 실력은 꽤 괜찮지만 가끔 기본적인 실수를 저지르는 인턴 개발자라고 생각하고 다루면 적절합니다.

---

## 5. 보안 및 비용

**보안 4대 원칙**: 저장소에 비밀 키를 커밋하지 않기(CI/CD 변수 사용), OIDC 우선 적용(장기 정적 키 저장 금지), 작업 권한 제한(timeout 설정 및 동시 실행 제한), Claude가 만든 MR도 동료 개발자의 MR과 동일한 기준으로 리뷰하기.

비용은 GitLab Runner의 컴퓨팅 시간(분)과 AI API의 Token 사용량 두 가지로 구성됩니다. 효과적인 비용 통제 방법은 다음과 같습니다.

| 수단 | 설명 |
|---|---|
| `--max-turns` | 반복 횟수를 제한해 과도한 실행 방지 |
| `--timeout-minutes` | 실행 시간의 상한선 강제 적용 |
| 구체적인 `@claude` 지시 | 모호한 요구 사항으로 인한 불필요한 반복 최소화 |
| 복잡한 작업을 작은 Issue로 분할 | 단일 작업 크기가 작을수록 Token 소비를 예측·통제하기 쉬움 |

시나리오별 예상 비용 참고 기준은 다음과 같습니다.

| 시나리오 | 예상 Token 소비량 | 설명 |
|---|---|---|
| 간단한 코드 리뷰 | 5,000 - 15,000 | 소수의 파일을 읽고 리뷰 댓글 생성 |
| 버그 수정 | 10,000 - 30,000 | 원인 파악 및 수정 코드 생성 |
| 기능 구현 | 30,000 - 100,000+ | 코드베이스 규모에 따라 달라짐 |

---

## 6. 요약

**GitLab CI/CD + Claude Code = Issue에서 `@claude`만 멘션하면 AI가 자동으로 분석하고 코드를 작성해 MR까지 열어주는 워크플로우입니다.** 세 가지 클라우드 백엔드를 선택할 수 있고, OIDC로 정적 키 없이 안전하게 인증하며, 모든 변경은 MR 리뷰를 거치도록 강제합니다. 먼저 기본 파이프라인을 가동하고 `CLAUDE.md`를 충실히 작성한 뒤 점진적으로 확장해 나가십시오.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Claude Code GitHub Actions](/ko/2026/03/09/ai-tools/official-docs/github-actions/)
- 다음 글: [공식 문서 정독: Slack에서 Claude Code 사용하기](/ko/2026/03/07/ai-tools/official-docs/slack/)

---

*이 글은 [Claude Code GitLab CI/CD 공식 문서](https://code.claude.com/docs/zh-CN/gitlab-ci-cd)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-03-31*
