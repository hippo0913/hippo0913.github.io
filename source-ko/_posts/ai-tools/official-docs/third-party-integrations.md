---
title: "공식 문서 정독: 엔터프라이즈 배포 개요"
date: 2026-03-06 23:00:00
updated: 2026-03-31 14:30:00
tags:
  - Claude Code
  - MCP 및 도구 통합
categories: [AI 도구 시리즈]
series: claude-code
series_index: 23
description: "Claude Code는 Teams/Enterprise 구독, AWS Bedrock, Google Vertex AI, Microsoft Foundry 직접 연동, 기업 프록시 및 LLM 게이트웨이 조합까지 다양한 엔터프라이즈 배포 방식을 지원합니다. 이 글에서는 각 방안의 선택 기준, 설정 방법, 트러블슈팅 경험을 상세히 다룹니다."
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/ko/third-party-integrations
---

> hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다.

---

## 1. 이 기능은 무엇인가

조직에 엄격한 네트워크 보안이나 컴플라이언스 요구 사항이 있는 경우, Claude Code를 Anthropic API에 직접 연결하는 방식은 허용되지 않을 수 있습니다. Claude Code는 이를 위해 네 가지 배포 경로를 제공합니다.

1. **Teams/Enterprise 구독**: Anthropic 공식 팀 플랜으로 별도 인프라 구축 없이 바로 도입할 수 있습니다. Teams는 시트당 $150(Premium 플랜)이며, Enterprise는 여기에 SSO(싱글 사인온), 도메인 캡처, 역할 기반 권한, 관리형 정책 기능을 추가로 제공합니다.
2. **클라우드 제공업체 직접 연동**: AWS Bedrock, Google Vertex AI 또는 Microsoft Foundry를 통해 Claude를 호출하며, 기존 클라우드 과금 체계와 IAM(자격 증명 및 액세스 관리)을 그대로 재사용할 수 있습니다.
3. **기업 프록시**: `HTTPS_PROXY`를 통해 모든 트래픽을 사내 프록시 서버로 경유시켜 보안 감사 요구 사항을 충족합니다.
4. **LLM 게이트웨이**: Claude Code와 모델 제공업체 사이에 게이트웨이 계층을 두어 인증, 속도 제한(Rate Limiting), 로그를 중앙에서 통합 관리합니다.

이 네 가지 경로는 상호 배타적이지 않습니다. 클라우드 제공업체 직접 연동과 기업 프록시 또는 LLM 게이트웨이를 함께 조합해 사용할 수 있습니다. 핵심은 조직의 요구 사항을 명확히 파악해 알맞은 조합을 선택하는 것입니다.

<!-- more -->

---

## 2. 공식 가이드 정독

### 2.1 다섯 가지 배포 방안 비교

공식 문서에서는 대부분의 조직에 **Claude for Teams** 또는 **Claude for Enterprise**를 바로 도입할 것을 권장합니다. 다만 이미 AWS/GCP/Azure 인프라를 깊이 활용하고 있는 조직이라면 Bedrock/Vertex/Foundry를 통해 연동하는 편이 훨씬 수월합니다. 아래 표에서 각 방안을 한눈에 비교해 보겠습니다.

| 항목 | Claude for Teams | Claude for Enterprise | Anthropic Console | Amazon Bedrock | Google Vertex AI | Microsoft Foundry |
|------|---|---|---|---|---|---|
| 적합 시나리오 | 소규모 팀 빠른 도입 | 대기업 컴플라이언스 감사 | 개인 개발자 | AWS 네이티브 배포 | GCP 네이티브 배포 | Azure 네이티브 배포 |
| 과금 방식 | $150/시트(Premium) | 영업팀 문의 | 종량제 | AWS 종량제 | GCP 종량제 | Azure 종량제 |
| 인증 방식 | SSO/이메일 | SSO/이메일 | API Key | AWS 자격 증명 | GCP 자격 증명 | API Key/Entra ID |
| 비용 추적 | 사용량 대시보드 | 사용량 대시보드 | 사용량 대시보드 | AWS Cost Explorer | GCP Billing | Azure Cost Management |
| 웹 버전 Claude | 포함 | 포함 | 미포함 | 미포함 | 미포함 | 미포함 |
| 엔터프라이즈 기능 | 팀 관리, 사용량 모니터링 | SSO, 관리형 정책, 컴플라이언스 API | 없음 | IAM, CloudTrail | IAM, Cloud Audit | RBAC, Azure Monitor |

선택의 핵심 기준은 단순합니다. **기존 클라우드 인프라가 있다면 클라우드 제공업체를 선택하고, 없다면 Teams/Enterprise를 선택하는 것입니다.** 만약 SSO나 관리형 권한처럼 Enterprise 전용 기능이 반드시 필요하다면 Enterprise가 유일한 선택지입니다. 현재 Bedrock과 Vertex AI에서는 이러한 기능을 제공하지 않습니다.

### 2.2 기업 프록시와 LLM 게이트웨이 설정

기업 프록시와 LLM 게이트웨이는 서로 다른 계층에서 동작하는 중간 계층입니다.

- **기업 프록시**(`HTTPS_PROXY`): 네트워크 계층에서 트래픽을 라우팅하며 모든 아웃바운드 요청이 프록시 서버를 거치도록 합니다. 보안 모니터링, 컴플라이언스 감사, 네트워크 정책 적용에 사용합니다.
- **LLM 게이트웨이**(`ANTHROPIC_*_BASE_URL`): 애플리케이션 계층에서 인증과 라우팅을 담당합니다. Claude Code가 요청을 게이트웨이로 전송하면, 게이트웨이가 이를 모델 제공업체로 전달합니다. 중앙 집중식 사용량 추적, 커스텀 속도 제한, 통합 인증 관리에 사용합니다.

두 방식은 함께 조합해 사용할 수 있습니다. 이 경우 트래픽은 먼저 기업 프록시를 거친 뒤 LLM 게이트웨이로 전달됩니다.

**Bedrock 설정 예시:**

```bash
# 방안 1: Bedrock + 사내 프록시
export CLAUDE_CODE_USE_BEDROCK=1
export AWS_REGION=us-east-1
export HTTPS_PROXY='https://proxy.example.com:8080'

# 방안 2: Bedrock + LLM 게이트웨이
export CLAUDE_CODE_USE_BEDROCK=1
export ANTHROPIC_BEDROCK_BASE_URL='https://your-llm-gateway.com/bedrock'
export CLAUDE_CODE_SKIP_BEDROCK_AUTH=1  # 게이트웨이가 인증을 처리할 때 로컬 AWS 인증 건너뛰기
```

**Vertex AI 설정 예시:**

```bash
# Vertex AI + 사내 프록시
export CLAUDE_CODE_USE_VERTEX=1
export CLOUD_ML_REGION=us-east5
export ANTHROPIC_VERTEX_PROJECT_ID=your-project-id
export HTTPS_PROXY='https://proxy.example.com:8080'
```

**Foundry 설정 예시:**

```bash
# Foundry + 사내 프록시
export CLAUDE_CODE_USE_FOUNDRY=1
export ANTHROPIC_FOUNDRY_RESOURCE=your-resource
export ANTHROPIC_FOUNDRY_API_KEY=your-api-key  # 또는 생략하고 Entra ID 사용
export HTTPS_PROXY='https://proxy.example.com:8080'
```

`CLAUDE_CODE_SKIP_*_AUTH` 계열 변수는 LLM 게이트웨이 환경에서만 사용해야 한다는 점에 주의해야 합니다. 게이트웨이가 클라우드 제공업체 인증을 대신 처리하는 경우, 이 변수를 설정해 Claude Code가 로컬 인증 절차를 건너뛰도록 합니다.

**환경 변수 빠른 참조표:**

| 변수명 | 설명 | 적용 대상 |
|------|------|------|
| `CLAUDE_CODE_USE_BEDROCK` | `1`로 설정해 Bedrock 활성화 | AWS Bedrock |
| `CLAUDE_CODE_USE_VERTEX` | `1`로 설정해 Vertex AI 활성화 | Google Vertex AI |
| `CLAUDE_CODE_USE_FOUNDRY` | `1`로 설정해 Foundry 활성화 | Azure Foundry |
| `HTTPS_PROXY` | 기업 HTTP/HTTPS 프록시 주소 | 모든 방안 공통 |
| `ANTHROPIC_BEDROCK_BASE_URL` | Bedrock LLM 게이트웨이 주소 | Bedrock + Gateway |
| `ANTHROPIC_VERTEX_BASE_URL` | Vertex AI LLM 게이트웨이 주소 | Vertex + Gateway |
| `ANTHROPIC_FOUNDRY_BASE_URL` | Foundry LLM 게이트웨이 주소 | Foundry + Gateway |
| `ANTHROPIC_FOUNDRY_RESOURCE` | Azure Foundry 리소스 이름 | Foundry 필수 |
| `ANTHROPIC_FOUNDRY_API_KEY` | Foundry API 키(생략 시 Entra ID 사용) | Foundry |
| `CLAUDE_CODE_SKIP_*_AUTH` | 클라우드 제공업체 인증 건너뛰기 | Gateway 환경 |
| `ANTHROPIC_DEFAULT_*_MODEL` | Opus/Sonnet/Haiku 모델 버전 ID 고정 | 클라우드 제공업체 배포 |
| `AWS_REGION` | AWS 리전 | Bedrock 필수 |
| `CLOUD_ML_REGION` | GCP 리전 | Vertex 필수 |
| `ANTHROPIC_VERTEX_PROJECT_ID` | GCP 프로젝트 ID | Vertex 필수 |

### 2.3 모델 버전 고정 및 보안 정책

Bedrock/Vertex/Foundry를 통해 배포할 때는 **모델 버전을 고정할 것을 강력히 권장합니다.** 고정하지 않으면 Claude Code의 모델 별칭(예: `sonnet`)이 최신 버전으로 해석되기 때문에, Anthropic이 새 모델을 출시했는데 사내 클라우드 계정에 아직 해당 모델이 활성화되지 않은 상태에서 즉시 오류가 발생합니다.

```bash
# 모델 버전 고정(신규 모델 출시로 인한 문제 방지)
export ANTHROPIC_DEFAULT_OPUS_MODEL=your-opus-model-id
export ANTHROPIC_DEFAULT_SONNET_MODEL=your-sonnet-model-id
export ANTHROPIC_DEFAULT_HAIKU_MODEL=your-haiku-model-id
```

이 값에는 Anthropic API의 모델 이름이 아니라 클라우드 제공업체의 모델 ID(Bedrock의 경우 Inference Profile ARN, Vertex의 경우 모델 엔드포인트 ID)를 입력해야 합니다.

**Enterprise 관리형 권한(Managed Permissions)** 은 Enterprise 플랜 전용 기능입니다. 보안 팀이 관리자 콘솔에서 Claude Code가 수행할 수 있는 작업과 금지할 작업(예: 특정 명령어 실행 차단, 파일 접근 범위 제한 등)을 정의해 배포하면, 로컬 설정으로는 이 규칙을 덮어쓸 수 없습니다. 엄격한 보안 감사 요건이 있는 기업이라면 매우 핵심적인 기능입니다.

**MCP 통합 권장 사항**: 공식 문서에서는 중앙 팀이 MCP(Model Context Protocol, AI가 외부 도구와 연결하기 위한 표준 프로토콜) 서버를 일괄 구성하고 `.mcp.json`을 코드 리포지토리에 커밋해 두는 방식을 권장합니다. 이렇게 하면 팀원이 리포지토리를 clone하기만 해도 개별 설정 없이 바로 사용할 수 있습니다.

---

## 3. hippo의 실전 경험

> hippo: 실제 사용 과정에서 겪었던 시행착오 경험입니다.

### 3.1 사내 네트워크 환경의 프록시 인증서 문제

사내 네트워크 환경에서 Claude Code + Bedrock을 사용하던 중 Node.js에서 SSL 인증서 오류가 발생한 적이 있습니다. 원인은 사내 프록시가 자체 서명 CA 인증서를 사용하는데 Node.js가 이를 기본값으로 신뢰하지 않기 때문이었습니다.

해결 방법은 기업 CA 인증서 번들 경로를 환경 변수로 지정하는 것입니다.

```bash
export NODE_EXTRA_CA_CERTS=/path/to/corporate-ca-bundle.pem
```

이 변수는 `.bashrc`나 `.zshrc`에 추가해 영구 적용해야 합니다. 그렇지 않으면 터미널을 새로 열 때마다 다시 `export`해야 합니다.

### 3.2 Bedrock 리전별 모델 미지원 문제

미국 외 리전에서 Bedrock을 사용할 때는 일부 모델이 활성화되어 있지 않을 수 있습니다. 다음 순서대로 점검합니다.

1. 먼저 Claude Code에서 `/status`를 실행해 현재 적용된 인증, 프록시, URL 설정을 확인합니다.
2. 디버그 로그를 활성화해 전체 요청 내용을 확인합니다: `export ANTHROPIC_LOG=debug`
3. 대상 리전에 해당 모델의 추론 프로파일(Inference Profile)이 있는지 조회합니다: `aws bedrock list-inference-profiles --region your-region`
4. 없다면 지원되는 리전으로 전환합니다(보통 `us-east-1` 또는 `us-west-2`의 가용성이 가장 높습니다).

### 3.3 배포 방안 선택 의사결정

방안 선택은 결국 세 가지 질문으로 정리됩니다.

- **기존 클라우드 인프라가 있는가?** AWS/GCP/Azure를 이미 사용 중이라면 해당하는 Bedrock/Vertex/Foundry를 선택해 기존 과금 체계와 IAM을 재사용하고 불필요한 승인 절차를 줄입니다.
- **기업 프록시가 필요한가?** 사내 정책상 모든 아웃바운드 트래픽이 프록시를 거쳐야 한다면 `HTTPS_PROXY`를 설정합니다. 그런 요구 사항이 없다면 굳이 추가할 필요가 없습니다.
- **중앙 집중식 관리가 필요한가?** 여러 팀이 함께 사용하며 통합 속도 제한과 사용량 추적이 필요하다면 LLM 게이트웨이를 도입합니다. 소규모 팀이라면 도입하지 않아도 됩니다.

---

## 4. 자주 묻는 질문

**Q: 배포 방안은 어떻게 선택해야 합니까?**

A: 팀 규모와 컴플라이언스 요구 사항에 따라 단계별로 선택합니다.
- 5명 이하의 소규모 팀 → Claude for Teams, 별도 구축 없이 바로 도입
- SSO 및 컴플라이언스 요구 사항이 있는 중대형 조직 → Claude for Enterprise
- 이미 AWS/GCP/Azure 인프라를 보유한 조직 → 해당 클라우드 제공업체 연동, IAM 및 비용 관리 체계 재사용
- 중앙 집중식 사용량 추적과 속도 제한이 필요한 경우 → 클라우드 제공업체 연동 위에 LLM 게이트웨이 추가

**Q: "on-demand throughput isn't supported" 오류가 발생하면 어떻게 해결합니까?**

A: Bedrock의 on-demand 모드는 모든 리전과 모델에서 지원되지 않습니다. 다음 두 가지 방법으로 해결할 수 있습니다.
- 모델 ARN을 직접 지정하는 대신 Inference Profile ID를 사용합니다.
- on-demand를 지원하는 리전(예: `us-east-1`)으로 전환합니다.

**Q: 네트워크 허용 목록(Whitelist)에 어떤 도메인을 추가해야 합니까?**

사내 네트워크 아웃바운드에 허용 목록 정책이 적용되어 있다면 Claude Code가 다음 도메인에 접근할 수 있도록 허용해야 합니다.

| 도메인 | 용도 |
|------|------|
| `api.anthropic.com` | Claude API 엔드포인트(직접 연동 시) |
| `statsig.anthropic.com` | 텔레메트리 및 기능 플래그 보고 |
| `sentry.io` | 오류 보고 |

Bedrock/Vertex/Foundry를 통해 연동하는 경우에는 해당 클라우드 제공업체의 API 도메인도 함께 허용해야 합니다.

---

## 5. 요약

Claude Code의 엔터프라이즈 배포 방안은 본질적으로 세 가지 요소의 조합입니다. **모델 제공처**(Teams/Enterprise/Bedrock/Vertex/Foundry), **네트워크 계층**(직접 연결/기업 프록시), **애플리케이션 계층**(직접 연결/LLM 게이트웨이)입니다. 조직의 인증, 컴플라이언스, 비용 관리 요구 사항을 명확히 정리하고 나면, 선택은 결국 이 세 가지 축을 알맞게 조합하는 문제로 귀결됩니다.

모델 버전을 고정하는 것도 잊지 마시기 바랍니다. 클라우드 제공업체 배포 시 가장 흔히 겪는 시행착오입니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Slack에서 Claude Code 사용하기](/ko/2026/03/07/ai-tools/official-docs/slack/)
- 다음 글: [공식 문서 정독: 문제 해결](/ko/2026/03/05/ai-tools/official-docs/troubleshooting/)

---

*이 글은 [엔터프라이즈 배포 개요 - Claude Code Docs](https://code.claude.com/docs/ko/third-party-integrations)를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-03-31*
