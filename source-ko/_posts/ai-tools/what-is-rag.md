---
title: "한 편으로 이해하는 RAG: AI에 '외부 기억 장치'를 달아 주는 기술 원리"
date: 2026-04-07 14:05:00
updated: 2026-11-30 21:35:00
tags:
  - 컨텍스트 및 규칙
  - 엔지니어링 실전
categories:
  - AI 도구 시리즈
series: claude-code-advanced
series_index: 11
description: "RAG(검색 증강 생성)는 LLM이 답변하기 전에 먼저 '자료를 찾아보게' 하는 기술입니다. 이 글에서는 Anthropic 공식 Cookbook을 참고해 RAG의 원리, 최소 구현, Contextual Retrieval 최적화 기법을 파헤치고, Claude Code가 왜 grep/glob과 컨텍스트 엔지니어링을 더 선호하는지도 비교합니다."
cover: /img/covers/claude-workflow.webp
source_url: https://platform.claude.com/cookbook/capabilities-retrieval-augmented-generation-guide
---

> 💬 hippo: RAG는 2024년 이후 AI 애플리케이션 계층에서 가장 주목받는 기술 중 하나입니다. RAG가 해결하려는 핵심 문제는 단순합니다. 바로 LLM이 기억에 의존해 그럴듯하게 지어내지 않고, '근거를 바탕으로' 답변하게 만드는 것입니다. 이 글에서는 Anthropic 공식 Cookbook의 RAG 가이드를 참고해 원리부터 구현까지 한 번에 정리합니다.

---

## 1. 왜 RAG가 필요한가

대규모 언어 모델(LLM)은 매우 강력하지만, 세 가지 치명적인 약점이 있습니다.

1. **지식 기준 시점(Knowledge Cutoff)**: 학습 데이터에는 마감 시점이 있어, 2024년 이후에 일어난 일은 알지 못합니다.
2. **환각(Hallucination)**: 확실하지 않은 내용도 그럴듯하게 지어내어 답변합니다.
3. **비공개 데이터 접근 불가**: 회사의 내부 문서나 데이터베이스 내용은 단 한 글자도 볼 수 없습니다.

RAG(Retrieval-Augmented Generation, 검색 증강 생성)는 이 세 가지 문제를 해결하기 위해 등장했습니다. 아이디어는 매우 직관적입니다. **모델이 기억만으로 답하게 두지 않고, 먼저 관련 자료를 찾아보게 한 뒤 그 자료를 근거로 답변하게 만드는 것**입니다.

비유하자면 LLM이 직접 답하는 것은 클로즈드북 시험이고, RAG를 적용하는 것은 오픈북 시험과 같습니다. 오픈북이라고 해서 무조건 완벽한 답을 내놓는 것은 아니지만, 적어도 근거 없이 지어내는 일은 크게 줄어듭니다.

<!-- more -->

---

## 2. RAG는 어떻게 동작하는가

RAG의 워크플로우는 **검색 → 증강 → 생성**의 3단계로 이루어집니다.

```text
사용자 질문
  ↓
[1. 검색 Retrieval]  질문을 벡터로 변환해 지식 베이스에서 가장 관련성 높은 내용 검색
  ↓
[2. 증강 Augmented]  검색된 내용을 프롬프트에 컨텍스트로 주입
  ↓
[3. 생성 Generation]  LLM이 주입된 컨텍스트를 바탕으로 답변 생성
```

각 단계에서 등장하는 핵심 개념을 하나씩 살펴봅니다.

### 2.1 임베딩(Embedding)

텍스트 한 덩어리를 숫자 배열(벡터)로 변환하여 그 의미를 포착하는 과정입니다. 의미가 비슷한 문장은 벡터 간 거리가 가깝고, 의미가 다른 문장은 벡터 간 거리가 멀어집니다.

예를 들어 "머신러닝이란 무엇인가"와 "ML이 뭐야"라는 두 문장은 의미가 비슷하므로 고차원 공간에서 벡터 거리가 매우 가깝습니다. 반면 "머신러닝이란 무엇인가"와 "오늘 점심 뭐 먹지"는 벡터 거리가 아주 멀게 배치됩니다.

대표적인 Embedding 모델로는 OpenAI의 `text-embedding-3-small`, Voyage AI의 `voyage-3` 등이 있습니다.

### 2.2 벡터 데이터베이스

벡터를 저장하고 고속으로 검색하는 데 특화된 데이터베이스입니다. Pinecone, Weaviate, Chroma, Milvus 등이 대표적입니다. 핵심 역량은 단순한 키워드 일치가 아니라 의미에 따라 가장 관련성 높은 내용을 찾아내는 **시맨틱 검색(Semantic Search)**입니다.

### 2.3 청킹(Chunking)

긴 문서를 작은 단위(보통 수백에서 천 토큰 정도)로 분할해 각 청크를 개별적으로 임베딩하고 저장하는 작업입니다. 그 이유는 단순합니다. 문서 전체를 하나의 검색 단위로 묶어 버리면 검색 정밀도가 크게 떨어지기 때문입니다. 사용자는 구체적인 질문을 던지므로, 문서 전체가 아니라 가장 관련성 높은 단락만 정확히 찾아 반환해야 합니다.

> 💬 hippo: 청킹은 RAG 시스템에서 가장 쉽게 간과되지만, 전체 품질에 가장 큰 영향을 미치는 단계입니다. 너무 크게 자르면 검색 정밀도가 떨어지고, 너무 작게 자르면 문맥이 끊어집니다. 모든 상황에 통하는 만능 크기는 없으므로 문서 유형과 질의 패턴에 맞춰 튜닝해야 합니다.

---

## 3. 최소 RAG 시스템은 어떻게 구성되는가

Anthropic Cookbook의 Level 1 Basic RAG를 참고해 Python + Anthropic SDK + Voyage AI로 최소 시스템을 구현해 봅니다.

```python
import anthropic
import voyageai
import numpy as np

# 1. 지식 베이스 준비(문서 청크 목록)
documents = [
    "RAG는 Retrieval-Augmented Generation의 약자입니다.",
    "임베딩(Embedding)은 텍스트를 숫자 배열로 변환하여 의미를 포착합니다.",
    "청킹(Chunking)은 긴 문서를 작은 조각으로 나누어 정밀한 검색을 돕습니다.",
    # ... 추가 문서 청크
]

# 2. 벡터화하여 지식 베이스에 저장(문서 측에는 input_type="document" 지정)
vo = voyageai.Client()
doc_embeddings = np.asarray(
    vo.embed(documents, model="voyage-3", input_type="document").embeddings,
    dtype=np.float32,
)
# 명시적으로 L2 정규화 수행: 단위 벡터의 내적만이 코사인 유사도와 엄밀하게 동일함
doc_embeddings = doc_embeddings / np.linalg.norm(doc_embeddings, axis=1, keepdims=True)

# 3. 검색: 사용자 질문도 벡터화하여 가장 유사한 문서 탐색
def retrieve(query, top_k=2):
    query_vec = np.asarray(
        vo.embed([query], model="voyage-3", input_type="query").embeddings[0],
        dtype=np.float32,
    )
    query_vec = query_vec / np.linalg.norm(query_vec)
    similarities = np.dot(doc_embeddings, query_vec)  # 단위 벡터 내적 = 코사인 유사도
    top_indices = np.argsort(similarities)[-top_k:][::-1]
    return [documents[i] for i in top_indices]

# 4. 증강 + 생성: 검색 결과를 prompt에 넣어 모델이 답변하도록 요청
client = anthropic.Anthropic()

def answer(query):
    contexts = retrieve(query)
    prompt = f"""다음 참고 자료를 바탕으로 질문에 답변하세요. 자료에 답이 없으면 "잘 모르겠습니다"라고 답하세요.

참고 자료:
{chr(10).join(f'- {c}' for c in contexts)}

질문: {query}"""

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=1024,
        messages=[{"role": "user", "content": prompt}]
    )
    return response.content[0].text

# 테스트 실행
print(answer("RAG란 무엇인가요?"))
```

세 가지 핵심 단계와 코드의 대응 관계는 다음과 같습니다.

| 단계 | 코드 위치 | 수행 내용 |
|------|----------|----------|
| 검색 | `retrieve()` 함수 | 질문을 벡터로 변환 → 지식 베이스 벡터들과 유사도 계산 → top-k 반환 |
| 증강 | `answer()` 내부 프롬프트 조합 | 검색된 문서 조각을 컨텍스트로 프롬프트에 삽입 |
| 생성 | `client.messages.create()` | Claude가 제공된 컨텍스트를 바탕으로 답변 생성 |

> 💬 hippo: 실무에서 습관으로 들여 두면 좋은 엔지니어링 디테일이 두 가지 있습니다. 첫째, `np.dot`은 벡터가 **L2 정규화(단위 길이)**되어 있을 때만 코사인 유사도와 엄밀히 동일합니다(`voyage-3`는 기본적으로 정규화된 벡터를 출력하지만, 다른 모델로 교체했을 때 정규화를 생략하면 결과가 틀어질 수 있습니다). 둘째, 프로덕션 환경에서는 Pinecone, Chroma, pgvector 같은 벡터 데이터베이스를 사용해야 합니다. 물론 핵심 로직 자체는 **관련 내용을 검색해 프롬프트에 넣고 모델이 답하게 한다**는 점에서 다를 바 없으며, 별다른 마법은 없습니다.

---

## 4. RAG 심화 최적화

최소 시스템도 동작은 하지만 실전 품질은 아쉬운 경우가 많습니다. Anthropic Cookbook에서는 단계적인 최적화 로드맵을 제시합니다.

### 4.1 기본 RAG → 요약 인덱스

**문제점**: 원본 문서 청크에는 불필요한 세부 정보가 많이 섞여 있어, 검색되는 조각의 핵심 밀도가 떨어질 수 있습니다.

**해결책**: 각 청크마다 요약문을 생성하고, 검색 시에는 요약문을 기준으로 매칭합니다. 이렇게 하면 매칭 정확도가 높아지고 반환되는 내용도 훨씬 집중됩니다.

**효과**: Anthropic의 벤치마크에서 엔드투엔드 정확도가 71%에서 81%로 향상되었습니다.

### 4.2 리랭킹(Reranking)

**문제점**: 벡터 유사도 검색은 일종의 1차 후보 추출(거친 필터링)이기 때문에 관련성이 떨어지는 결과도 함께 섞여 들어올 수 있습니다.

**해결책**: 먼저 넓게 검색(top-20 이상)한 뒤, LLM을 사용해 후보 결과를 다시 정렬하여 가장 관련성 높은 top-k만 남깁니다.

```python
import re

def rerank(query, candidates, top_k=3):
    """Claude로 후보 결과를 재정렬하고 모델 출력 형식의 변동에 대응"""
    if not candidates:
        return []

    prompt = f"""다음 문서 청크를 질문과의 관련성 순으로 정렬하세요.
질문: {query}
후보 청크:
{chr(10).join(f'{i+1}. {c}' for i, c in enumerate(candidates))}
가장 관련성이 높은 {top_k}개의 청크 번호를 쉼표로 구분해 반환하세요. 숫자만 반환하세요."""

    try:
        response = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=64,
            messages=[{"role": "user", "content": prompt}]
        )
        raw_text = response.content[0].text
    except Exception:
        # API 실패 시 메인 경로 차단을 막기 위해 1차 검색 결과로 폴백
        return candidates[:top_k]

    # LLM이 부가 설명을 출력해 크래시가 나지 않도록 정규식으로 숫자 추출 및 중복/범위 검증
    seen = set()
    selected = []
    for num in re.findall(r"\d+", raw_text):
        idx = int(num) - 1
        if 0 <= idx < len(candidates) and idx not in seen:
            seen.add(idx)
            selected.append(candidates[idx])
            if len(selected) == top_k:
                break

    return selected if selected else candidates[:top_k]
```

### 4.3 Contextual Retrieval(Anthropic 공식 권장)

Anthropic이 2024년에 제안한 기법으로, 핵심 아이디어는 **각 청크에 문맥 정보를 덧붙이는 것**입니다.

일반적인 청킹은 문서를 기계적으로 잘라내기 때문에 특정 조각이 분리되는 순간 앞뒤 맥락이 모두 사라집니다. Contextual Retrieval은 임베딩 전에 LLM을 활용해 각 청크에 짧은 '컨텍스트 설명'을 먼저 생성합니다.

```python
def contextualize(chunk, full_document):
    """청크에 컨텍스트 추가"""
    prompt = f"""<document>
{full_document}
</document>

다음은 문서의 한 청크입니다:
<chunk>
{chunk}
</chunk>

이 청크가 전체 문서에서 차지하는 컨텍스트를 한두 문장으로 설명해 주세요. 컨텍스트 설명만 반환하고 다른 내용은 포함하지 마세요."""

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=100,
        messages=[{"role": "user", "content": prompt}]
    )
    context = response.content[0].text
    return f"{context}\n{chunk}"  # 컨텍스트 + 원본 청크
```

이렇게 만든 `컨텍스트 설명 + 원본 청크`를 함께 임베딩하면 검색 정확도가 크게 높아집니다. Anthropic의 테스트 결과에 따르면 **검색 실패율이 67% 감소**했습니다. 비용도 매우 저렴해, prompt caching을 함께 사용하면 문서 100만 토큰당 단 $1.02 수준으로 처리할 수 있습니다.

### 4.4 최신 발전 방향

- **GraphRAG**: 순수 벡터 검색 대신 지식 그래프(Knowledge Graph)를 활용해, 여러 문서에 걸친 추론이 필요한 질문에 강점을 보입니다.
- **Agentic RAG**: AI Agent가 "검색이 필요한지, 무엇을 검색할지, 결과가 충분한지"를 스스로 판단하며 만족할 때까지 여러 차례 반복 검색합니다.

> 💬 hippo: GraphRAG와 Agentic RAG는 여전히 빠르게 진화 중이므로 여기서는 깊이 다루지 않습니다. 대부분의 실무 환경에서는 **Contextual Retrieval + Reranking**만 조합해도 충분히 강력한 성능을 얻을 수 있습니다.

---

## 5. RAG의 활용 사례와 한계

### 언제 RAG를 사용해야 하는가

| 시나리오 | 설명 |
|----------|------|
| 기업 지식 베이스 Q&A | 임직원이 자연어로 사내 문서, 규정, FAQ를 조회 |
| 고객 지원 챗봇 | 일반적인 잡담이 아닌 제품 문서를 근거로 사용자 질문에 답변 |
| 법률·금융 문서 분석 | 방대한 전문 문서 속에서 관련 조항과 근거를 검색 |
| 코드베이스 Q&A | "이 프로젝트의 인증 로직은 어떻게 구현되어 있나요?" 같은 질의 응답 |

### 언제 RAG를 사용하지 말아야 하는가

**Anthropic 공식 권장 사항**: 지식 베이스 규모가 20만 토큰(약 15만 자) 미만이라면 RAG를 구축하는 것보다 전체 내용을 프롬프트에 그대로 넣는 편이 더 낫습니다. Claude의 컨텍스트 윈도우는 이미 충분히 크므로, 작은 데이터셋에 굳이 벡터 데이터베이스를 도입할 필요가 없습니다.

### RAG의 한계

- **청킹으로 인한 문맥 단절**: 문서를 기계적으로 자르면 앞뒤 맥락이 끊깁니다(Contextual Retrieval로 상당 부분 완화할 수 있습니다).
- **벡터 유사도 ≠ 의미 이해**: 의미는 비슷하지만 표현이 달라 검색되지 않거나, 반대로 단어는 같지만 뜻이 다른 내용이 잘못 매칭되는 경우가 있습니다.
- **구축 및 유지보수 비용**: 지식 베이스가 갱신될 때마다 재임베딩해야 하며, 청킹 전략도 지속적으로 튜닝해야 합니다.

---

## 6. 심화 고찰: 왜 Claude Code는 전통적인 벡터 RAG를 채택하지 않는가?

앞선 표에서 '코드베이스 Q&A'를 RAG의 활용 사례로 꼽았지만, Claude Code나 Antigravity(AGY)를 사용해 본 분이라면 의외의 사실을 발견하게 됩니다. **이 도구들은 로컬에 벡터 데이터베이스를 구축하지 않고, `grep`, `glob`, `read_file` 같은 도구를 사용해 실시간으로 코드를 직접 탐색합니다.**

이는 구현을 단순화하려는 타협이 아니라, 코드 저장소가 일반 문서 지식 베이스와 엔지니어링 특성 자체가 완전히 다르기 때문입니다.

1. **코드 변경 빈도가 매우 높아 벡터 인덱스가 필연적으로 뒤처집니다**: 코드 한 줄만 수정하거나 Git 브랜치만 전환해도 로컬 파일 상태가 즉시 바뀝니다. 실시간으로 동기화되는 벡터 인덱스를 유지하려면 비용이 크고 오래된 데이터(Stale Data)를 읽을 위험이 큽니다. 반면 `ripgrep`이나 `glob`은 디스크를 직접 스캔하므로 밀리초 단위로 응답하면서도 항상 최신 상태를 보장합니다.
2. **고정 크기 청킹은 코드의 의미를 훼손합니다**: 코드는 정확한 심볼 정의, 타입 선언, 호출 체인, 파일 간 `import` 관계에 강하게 의존합니다. 토큰 길이 기준으로 잘라내면 함수 시그니처와 구현부가 분리되거나 핵심 미들웨어·설정 파일을 놓치기 쉽습니다. Agent가 먼저 `grep`으로 심볼을 찾고 호출 체인을 따라 `read_file`로 통째로 읽는 편이 훨씬 완전한 컨텍스트를 확보합니다.
3. **코드 검색은 '모호한 의미'보다 '정확한 문자열 일치'가 훨씬 중요합니다**: `ErrNotFound`가 어디서 처리되는지, 어떤 라우트에 `AuthMiddleware`가 연결되어 있는지 찾을 때는 벡터 코사인 유사도보다 정규 표현식과 정확한 문자열 검색이 압도적으로 정확합니다.
4. **보안 및 프라이버시 비용이 낮습니다**: 비공개 코드베이스 전체를 조각내어 서드파티 Embedding API나 원격 벡터 데이터베이스로 전송할 필요 없이, 로컬 디렉터리에서 필요한 파일만 즉시 읽으면 됩니다.

이러한 차이는 두 가지 검색 패러다임의 명확한 역할 분담으로 이어집니다.

| 비교 항목 | 전통적인 벡터 RAG(Contextual Retrieval 포함) | Agentic 실시간 검색(`grep`/`glob` + 컨텍스트 엔지니어링) |
|-----------|----------------------------------------------|----------------------------------------------------------|
| 대표 시나리오 | 사내 규정, 고객 지원 문서, PDF/Wiki 등 방대한 비정형 말뭉치 | 실시간으로 변화하는 코드 저장소, 로컬 설정 파일, 로그 트러블슈팅 |
| 검색 강점 | 의미적 재표현 매칭("경비 정산 절차"로 "출장비 신청" 검색) | 정확한 심볼 추적, 호출 관계를 따라가는 다단계 심층 탐색 |
| 데이터 최신성 | 오프라인 또는 준실시간 인덱스 재구축에 의존 | 최신 디스크 상태를 직접 조회하므로 지연 없음 |
| 비용 중심 | 사전 청킹, Embedding, 벡터 데이터베이스 유지보수 | 런타임 컨텍스트 윈도우 관리 및 Tool Call 턴 수 제어 |

> 💬 hippo: Coding Agent에서 "아키텍처 지도를 `CLAUDE.md` / `AGENTS.md`에 정리해 두고, Agent가 `grep`/`glob`으로 최신 코드를 직접 조회하게 하는 방식"은 본질적으로 더 가벼운 형태의 **Agentic 검색 및 컨텍스트 엔지니어링**입니다. Coding Agent의 실행 루프와 스캐폴딩 설계를 더 깊이 살펴보고 싶다면 [Claude Code 동작 원리](/ko/2026/03/25/ai-tools/official-docs/how-claude-code-works/)와 [Agent Harness 깊이 이해하기](/ko/2026/03/31/ai-tools/claude-code-harness-engineering/)를 함께 읽어 보시기 바랍니다.

---

## 7. 요약

| 핵심 항목 | 한 줄 정리 |
|-----------|------------|
| RAG란 무엇인가 | LLM이 답변하기 전에 먼저 '자료를 찾아보게' 하는 기술 |
| 핵심 흐름 | 검색(관련 내용 찾기) → 증강(프롬프트에 삽입) → 생성(컨텍스트 기반 답변) |
| 주요 구성 요소 | 청킹, 임베딩, 벡터 데이터베이스, 시맨틱 검색 |
| 심화 최적화 | 요약 인덱스, 리랭킹, Contextual Retrieval |
| 사용하지 말아야 할 때 | 지식 베이스가 20만 토큰 미만이면 프롬프트에 직접 입력, 수시로 변하는 코드베이스는 Agentic 실시간 검색이 유리 |

**추천 자료**:

- [Anthropic Cookbook: RAG Guide](https://platform.claude.com/cookbook/capabilities-retrieval-augmented-generation-guide) — 이 글의 주요 참고 자료로, 전체 구현 코드와 평가 방법을 함께 제공합니다.
- [Contextual Retrieval](https://www.anthropic.com/news/contextual-retrieval) — 검색 실패율을 67% 낮춘 Anthropic 공식 검색 최적화 기법 소개 글입니다.
---

## 시리즈 안내

- 목차: [Claude Code 실전 심화 · 목차](/ko/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 이전 글: [Hooks로 Claude Code 워크플로우 지키기](/ko/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/)
- 함께 읽으면 좋은 글: [Google Antigravity (AGY) 실전 가이드 · 목차](/ko/2026/11/28/antigravity/antigravity-series-index/)
