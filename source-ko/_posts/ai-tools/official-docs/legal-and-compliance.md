---
title: "공식 문서 정독: 법률 및 규정 준수"
date: 2026-03-02 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - 엔지니어링 실전
categories: [AI 도구 시리즈]
series: claude-code
series_index: 27
description: "Claude Code 공식 문서 '법률 및 규정 준수'를 정독하며 라이선스 약관, 상업적 계약 적용 규칙, 의료 업계의 BAA 컴플라이언스 조건, 그리고 놓치기 쉬운 인증 및 자격 증명 사용 제한을 상세히 정리합니다."
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/ko/legal-and-compliance
---

> 💬 hippo: 이 글은 Claude Code 공식 문서 정독 시리즈 중 한 편입니다. 다소 '법무적'인 내용이라 딱딱하게 느껴질 수 있지만, 기업 환경에서 Claude Code를 사용한다면 프로젝트에서 적법하고 규정에 맞게 활용할 수 있는지 좌우하는 핵심 정보입니다. 특히 인증 및 자격 증명 사용 제한은 개발자가 가장 흔히 시행착오를 겪는 부분이므로 반드시 짚고 넘어가야 합니다.

---

## 1. 이 기능은 무엇인가

쉽게 말해 이 공식 문서는 하나의 핵심 질문에 답합니다. **"회사에서 Claude Code를 사용할 때 법적으로 무엇을 주의해야 하는가?"**

문서는 다음 네 가지 영역을 다룹니다.

1. **라이선스 약관**: Claude Code는 어떤 라이선스 모델을 따르는가? 요금제(플랜)에 따라 사용자별로 적용되는 약관이 다릅니다.
2. **상업적 계약**: 서로 다른 경로(직접 API 연동, AWS Bedrock, Google Vertex)로 사용할 때 약관은 어떻게 달라지는가?
3. **의료 컴플라이언스**: 의료 업계 고객이 BAA(Business Associate Agreement, 비즈니스 제휴 계약) 적용 범위에 Claude Code를 포함시키려면 어떤 조건이 필요한가?
4. **사용 정책 및 보안**: 인증에는 어떤 제한이 있는가? 자격 증명을 자체 구축 도구에 써도 되는가? 보안 취약점을 발견하면 어떻게 제보해야 하는가?

<!-- more -->

---

## 2. 공식 가이드 정독

### 2.1 라이선스 및 상업적 계약

Claude Code는 오픈소스 소프트웨어가 아닙니다. 사용 시 계정 유형에 따라 두 가지 약관 중 하나가 적용됩니다.

| 사용자 유형 | 적용 약관 | 이용 경로 |
|---|---|---|
| Team, Enterprise, Claude API 사용자 | [상업적 약관(Commercial Terms)](https://www.anthropic.com/terms) | Anthropic Console 또는 기업 계약 |
| Free, Pro, Max 사용자 | [소비자 서비스 약관(Consumer Terms)](https://www.anthropic.com/terms) | claude.ai 또는 Claude Code 로그인 |

핵심 개념은 **1P**(First Party)와 **3P**(Third Party)의 차이입니다.

| 사용 방식 | 용어 | 설명 |
|---|---|---|
| Anthropic API 직접 사용 | 1P | Anthropic에 직접 연결하며, Anthropic 상업적 계약이 적용됩니다. |
| AWS Bedrock 경유 | 3P | AWS가 중간 계층 역할을 하며, 기존 AWS 계약이 적용됩니다. |
| Google Vertex 경유 | 3P | Google이 중간 계층 역할을 하며, 기존 GCP 계약이 적용됩니다. |

> 💬 hippo: 공식 원문에서는 AWS Bedrock과 Google Vertex 두 가지 3P 경로만 언급하고 있습니다. 다른 클라우드 제공업체를 통해 접근하는 경우 약관 적용 여부를 별도로 확인해야 합니다.

**핵심 규칙**: 양측이 별도로 합의하지 않는 한, 기존의 상업적 계약이 Claude Code 사용에도 자동으로 적용됩니다. 즉, Claude Code를 도입하기 위해 별도의 계약을 추가로 체결할 필요가 없습니다.

### 2.2 의료 업계 컴플라이언스(BAA + ZDR)

의료 업계 고객에게는 반드시 확인해야 할 핵심 컴플라이언스 항목입니다.

**BAA**(Business Associate Agreement, 비즈니스 제휴 계약)는 HIPAA(미국 건강보험 양도 및 책임에 관한 법률)에서 요구하는 문서로, 제3자 서비스 제공업체가 의료 데이터를 어떻게 처리해야 하는지 규정합니다. BAA가 Claude Code에 적용되려면 다음 두 가지 조건을 모두 충족해야 합니다.

```yaml
# BAA가 Claude Code에 적용되는 조건(공식 원문 번역)
conditions:
  - BAA 체결 완료: Anthropic과 비즈니스 제휴 협약(Business Associate Agreement) 체결
  - ZDR 활성화됨: Zero Data Retention(데이터 무보관) 활성화 상태
  # 주의: ZDR은 조직 단위로 활성화되므로 각 조직별로 별도 설정해야 함

effect:
  - BAA가 Claude Code까지 자동으로 확장 적용됨
  - Claude Code를 경유하는 API 트래픽에 적용됨
```

**ZDR이란 무엇입니까?** Zero Data Retention은 Anthropic이 제공하는 엔터프라이즈 기능으로, 활성화하면 Anthropic이 모델 학습을 위해 API 요청 데이터를 보관하지 않습니다. 의료·금융 등 민감한 데이터를 다루는 업계에서 일반적으로 요구하는 컴플라이언스 기준입니다.

**중요한 세부 사항**: ZDR은 프로젝트나 사용자 단위가 아니라 조직 단위(organization-level)로 활성화됩니다. 조직 내에 여러 팀이 있더라도 조직 차원에서 ZDR을 켜면 모든 팀에 동일하게 적용됩니다.

### 2.3 사용 정책: 인증 및 자격 증명

> 💬 hippo: 이 부분은 공식 문서에서 **가장 간과하기 쉽지만 약관 위반 위험이 가장 높은** 대목입니다. 많은 개발자가 습관적으로 Claude Code의 자격 증명을 다른 도구에 재사용하곤 하는데, 이는 약관상 명확히 금지되어 있습니다.

Claude Code는 두 가지 인증 방식을 지원하며, 적용 시나리오와 사용 제한이 완전히 다릅니다.

| 항목 | OAuth 토큰(Free/Pro/Max) | API 키 |
|---|---|---|
| 발급 방식 | claude.ai 로그인 시 자동 발급 | Claude Console 또는 클라우드 제공업체에서 생성 |
| 적용 플랜 | Free, Pro, Max 플랜 | Team, Enterprise, API 플랜 |
| **사용 범위** | **Claude Code 및 Claude.ai 전용** | 제품 및 서비스 구축에 사용 가능 |
| Agent SDK 사용 가능 여부 | 불가 | 가능 |
| 자체 구축 도구 사용 가능 여부 | 불가 | 가능 |

**핵심 제한 사항**:

1. **OAuth 토큰은 Claude Code와 Claude.ai에서만 사용할 수 있습니다.** Anthropic의 Agent SDK를 포함해 다른 제품이나 도구에 OAuth 토큰을 사용할 수 없습니다. 이는 기술적 제약이 아니라 약관 차원의 강제 규정입니다.

2. **제3자 개발자가 Free/Pro/Max 자격 증명으로 사용자 요청을 라우팅하는 행위는 금지됩니다.** 쉽게 말해, 최종 사용자가 개발자의 Pro/Max 계정을 통해 Claude를 쓰도록 중간 프록시 서비스를 구축해서는 안 됩니다.

3. **개발자가 제품을 구축할 때는 API 키 인증을 사용해야 합니다.** Claude와 상호 작용하는 제품을 만든다면 소비자용 OAuth 자격 증명을 재사용하는 대신 API 키로 연동하는 것이 올바른 방식입니다.

4. **Anthropic은 제한 조치를 집행할 권리를 보유합니다.** 약관 위반이 확인되면 사전 통지 없이 조치를 취할 수 있습니다.

---

## 3. hippo의 실전 경험

> 💬 hippo: 실제 기업 환경에서 Claude Code를 사용하며 얻은 관찰과 실전 경험입니다.

### 3.1 기업 도입 시 API 경로 먼저 확인하기

예전에 참여했던 한 프로젝트에서, 팀이 구매 심사를 진행하며 Claude Code의 API가 어떤 경로로 나가는지 확인해야 했습니다. 이 확인 결과에 따라 어떤 상업적 계약이 적용되는지가 바로 결정됩니다. 예를 들어 회사가 이미 AWS와 기업 계약을 체결했다면, Bedrock을 통해 Claude Code를 사용할 때 Anthropic과 별도로 계약할 필요가 없습니다.

**권장 사항**: 도입 및 구매 절차에서는 먼저 'API가 직접 연결인지, 클라우드 제공업체 경유인지'부터 확인한 뒤 적용되는 상업적 계약 버전을 확정하시기 바랍니다. 이 과정은 보통 기술 팀과 구매 팀이 함께 검토해야 합니다.

### 3.2 인증 정책 위반의 실제 위험

실제로 본 사례 중에는 Pro 계정의 OAuth 토큰을 추출해 사내 자체 자동화 도구에 통합하고, 팀 전체가 이 토큰 하나를 공유해 Claude에 접근하던 경우가 있었습니다. 겉보기에는 '영리한 방법'처럼 보이지만, 실제로는 OAuth 토큰을 Claude Code와 Claude.ai 전용으로 한정한 소비자 서비스 약관을 위반하는 행위입니다.

**결과**: Anthropic은 사전 통지 없이 위반 계정을 정지할 권한이 있습니다. Pro/Max 사용자의 경우 구독 권한은 물론 그동안의 대화 기록까지 모두 잃게 됩니다.

**올바른 방법**: 팀 단위 사용이라면 Team/Enterprise 플랜을 도입해 API 키로 연동해야 합니다. 개인 계정은 개인 용도로만 사용하는 것이 안전합니다.

### 3.3 민감 산업군 배포 전 체크리스트

의료나 금융 업계에서 Claude Code를 배포하기 전에는 아래 항목을 하나씩 확인해 두어야 합니다.

```markdown
## Claude Code 규정 준수 정보 요약 (사내 컴플라이언스 팀 전달용)

**서비스 제공사**: Anthropic PBC
**라이선스 모델**: 상용 서비스 약관 (오픈소스 아님)
  - Team/Enterprise/API 사용자 → Anthropic 상용 약관
  - Free/Pro/Max 사용자 → Anthropic 소비자 서비스 약관
**데이터 보존**: Zero Data Retention 지원 (Enterprise 계정 필요, 조직 단위로 활성화)
**보안 인증**: SOC 2 Type II 등 (자세한 내용은 trust.anthropic.com 참조)
**취약점 제보**: HackerOne 버그 바운티 프로그램
**사용 제한**:
  - OAuth 토큰은 Claude Code 및 Claude.ai 전용
  - 제품 구축 시에는 반드시 API 키 인증 사용
  - 사용자의 Pro/Max 자격 증명으로 요청을 대리 라우팅하는 행위 금지
```

---

## 4. 자주 묻는 질문

**Q: 개인 개발자도 이런 내용을 신경 써야 합니까?**

A: 사용 약관은 개인에게도 동일하게 적용되며, 그중 가장 중요한 부분은 OAuth 토큰 사용 제한입니다. 기술적으로 가능하더라도 로그인 자격 증명을 자체 구축 도구나 다른 프로젝트에 가져다 쓰면 소비자 서비스 약관 위반에 해당합니다.

**Q: ZDR은 어떻게 활성화합니까?**

A: ZDR(Zero Data Retention)은 엔터프라이즈 전용 기능이므로 Anthropic 영업팀에 문의해 활성화해야 합니다. 조직 단위로 적용되며 일반 개인 계정에는 기본값으로 제공되지 않습니다.

**Q: Claude Code의 OAuth 토큰을 자체 구축 도구에 써도 됩니까?**

A: 안 됩니다. OAuth 토큰은 Claude Code와 Claude.ai에서만 사용할 수 있으며, Agent SDK를 포함한 다른 도구에 사용하는 것은 명백한 약관 위반입니다. 제품을 구축할 때는 API 키를 사용해야 합니다.

**Q: AWS Bedrock이나 Google Vertex를 통해 사용해도 데이터는 여전히 Anthropic으로 전달됩니까?**

A: 예, Claude Code의 API 요청은 최종적으로 Anthropic 서비스로 전달됩니다. 다만 상업적 약관은 Anthropic과 직접 체결한 계약이 아니라 해당 클라우드 제공업체와 체결한 계약이 기준이 됩니다.

**Q: 보안 취약점을 발견하면 어떻게 제보합니까?**

A: Anthropic의 [HackerOne](https://hackerone.com/anthropic-vdp) 페이지를 통해 제보하시기 바랍니다. 취약점을 외부에 공개하지 않고 공식 버그 바운티 절차를 따르면 보상금도 받을 수 있습니다.

---

## 5. 요약

Claude Code의 법률 및 규정 준수 체계는 세 문장으로 요약할 수 있습니다. 두 가지 약관이 두 유형의 사용자에게 각각 적용되고, 기존 상업적 계약이 자동 적용되어 추가 계약이 필요 없으며, 의료 업계에는 BAA + ZDR 조합이 필요합니다. 하지만 가장 놓치기 쉬운 인증 제한(OAuth 토큰은 오직 Claude Code와 Claude.ai에서만 사용할 수 있으며 그 외 어디에서도 사용할 수 없다는 원칙)이야말로 약관 위반 위험이 가장 큰 지점입니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 입문 가이드 · 목차](/ko/2026/03/12/ai-tools/claude-code-series-index/)
- 이전 글: [공식 문서 정독: Claude Code 확장하기](/ko/2026/03/03/ai-tools/official-docs/features-overview/)
- 다음 글: [공식 문서 정독: Scheduled Tasks - 예약 일정에 따라 프롬프트 실행하기](/ko/2026/03/27/ai-tools/official-docs/scheduled-tasks/)

---

*이 글은 [법률 및 규정 준수](https://code.claude.com/docs/ko/legal-and-compliance) 공식 문서를 정독하고 정리한 내용입니다.*

*최종 업데이트: 2026-03-31*
