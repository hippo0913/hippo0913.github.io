---
title: "Claude Code Subagent 실전: 블로그 글 20편 병렬 재작성하기"
date: 2026-03-25 16:30:00
updated: 2026-03-25 16:30:00
tags:
  - Claude Code
  - 멀티 Agent 오케스트레이션
categories:
  - AI 도구 시리즈
series: claude-code
series_index: 31
description: Claude Code의 Subagent 기능으로 블로그 글 20편을 병렬 재작성한 실전 기록입니다. 전체 설정 코드, API 속도 제한(Rate Limit) 시행착오, 효율 비교 분석까지 담았습니다.
cover: /img/covers/claude-extensions.webp
---

> 💬 hippo: Subagent를 활용해 블로그 재작성 작업을 병렬로 처리한 실제 기록입니다. "한 편씩 순차 작성"에서 "20편 동시 병렬 작성"으로 전환하면서 효율은 확연히 높아졌지만, 속도 제한(Rate Limit)이라는 함정도 겪었습니다.

---

## 1. 배경: 왜 Subagent를 사용해야 할까요?

재작성이 필요한 Claude Code 공식 문서 정독 글이 27편 있었습니다. 기존 글들은 품질이 너무 떨어졌습니다.
- 거의 대부분이 틀에 박힌 공허한 내용뿐이었습니다.
- 공식 튜토리얼의 코드 예제와 설정 형식이 빠져 있었습니다.
- 상투적인 말만 가득하고 실질적인 개념 설명이 없었습니다.

**순차 작성의 문제**: 글을 한 편씩 쓸수록 컨텍스트가 점점 비대해집니다. 10편쯤 쓰다 보면 Claude가 템플릿 요구 사항을 "잊기" 시작하면서 글 품질이 떨어집니다.

**Subagent의 장점**:
- 각 Subagent가 독립된 컨텍스트 윈도우를 가집니다.
- 서로 간섭 없이 병렬로 실행할 수 있습니다.
- 메인 스레드는 결과만 기다리면 됩니다.

<!-- more -->

---

## 2. Subagent 설정

### 2.1 글 템플릿 작성

`.claude/templates/doc-rewrite-template.md`에 재작성 기준을 정의합니다.

```markdown
# Claude Code 官方文档精读模板

## 文章结构

每篇文章必须包含以下部分：

### Front Matter

\`\`\`yaml
---
title: 精读官方文档：{主题名称}
date: {YYYY-MM-DD HH:mm:ss}
tags: [Claude Code, AI 工具, 官方文档精读]
categories: [AI 工具系列]
series: claude-code
series_index: {序号}
description: {50-100字摘要，包含关键概念}
source_url: {官方文档原链接}
---
\`\`\`

## 验收标准

| 元素 | 要求 | 最低数量 |
|------|------|---------|
| 代码块 | 必须注明语言 | ≥2 个 |
| 配置示例 | JSON/YAML/Bash，可复制使用 | ≥1 个 |
| 表格 | 参数说明表，有表头 | ≥1 个 |
| 官方概念解释 | 不是套话，有具体内容 | 每节都有 |
| 个人经验 | 真实的踩坑或建议 | ≥1 条 |
| 字数 | 不含 Front Matter | ≥1000 字 |

## 禁止出现的空洞内容

❌ 以下内容视为不合格：
- "这个功能是 Claude Code 功能体系中的重要组成部分"
- "实践出真知，不如自己动手试一次"
- "场景驱动学习，遇到具体问题时再查文档"
```

### 2.2 Subagent 정의 작성

`.claude/agents/doc-writer.md`에 커스텀 Subagent를 정의합니다(반드시 YAML Front Matter를 포함해야 하며, `name`과 `description`은 Claude Code가 Agent를 식별하기 위한 필수 필드입니다).

```markdown
---
name: doc-writer
description: 负责按模板重写 Claude Code 官方文档精读文章。当主线程需要并行批量重写 official-docs 文章时调用。
tools: Read, Write, WebFetch, WebSearch
---

# Claude Code 官方文档精读文章写作 Agent

你是一个专门负责重写 Claude Code 官方文档精读文章的 Agent。

## 任务目标

将低质量的官方文档精读文章重写为高质量、有实质内容的文章。

## 工作流程

1. **阅读模板**：先阅读 `.claude/templates/doc-rewrite-template.md`
2. **阅读原文**：阅读指定的现有文章
3. **获取官方文档**：使用 WebFetch 获取官方文档原文
4. **按模板写作**：按照模板结构重写文章
5. **自检验收**：检查代码块≥2、配置示例≥1、表格≥1

## 输出格式

完成后输出简短总结：文章路径、代码块数量、配置示例数量、表格数量。
```

---

## 3. Subagent 실행 및 병렬 재작성

### 3.1 단일 Subagent 실행

`Agent` 도구로 백그라운드 작업을 실행합니다.

```text
Agent "重写 sub-agents.md 文档"
Prompt:
你是一个文档重写 Agent。请按照以下步骤完成任务：

1. 阅读文章模板：`.claude/templates/doc-rewrite-template.md`
2. 阅读现有文章：`source/_posts/ai-tools/official-docs/sub-agents.md`
3. 获取官方文档原文：https://code.claude.com/docs/zh-CN/sub-agents
4. 按照模板结构重写文章

完成后输出简短总结。

Options:
- run_in_background: true  ← 关键：后台运行
- subagent_type: "general-purpose"
```

### 3.2 여러 Subagent 병렬 실행

**핵심**: **단일 메시지** 안에서 여러 Agent를 동시에 호출해야 진정한 병렬 실행이 이루어집니다.

```text
┌─────────────────────────────────────────────────────┐
│              主线程（Main Thread）                    │
│                                                     │
│  Agent(sub-agents.md) ────┐                        │
│  Agent(skills.md) ────────┼──→ 后台并行执行         │
│  Agent(mcp.md) ───────────┤    （独立上下文窗口）   │
│  Agent(settings.md) ──────┤                        │
│  Agent(cli-reference.md) ─┘                        │
└─────────────────────────────────────────────────────┘
                        ↓
              等待通知，逐个收到完成结果
```

공식 문서 정독 글 27편 중 먼저 4편(`claude-quickstart`, `claude-setup`, `how-claude-code-works`, `hooks`)을 수동으로 다듬어 샘플로 만든 뒤, 나머지 **23편**에 대해 **23개의 Subagent**를 한 번에 병렬 실행했습니다.

---

## 4. 결과 통계

### 4.1 1차 병렬 실행 결과(23편)

| 상태 | 개수 | 글 목록 |
|------|------|------|
| ✅ 1차 성공 | **17편** | `sub-agents`, `skills`, `mcp`, `cli-reference`, `settings`, `best-practices`, `desktop-quickstart`, `github-actions`, `claude-overview`, `vs-code`, `jetbrains`, `legal-and-compliance`, `slack`, `claude-code-on-the-web`, `third-party-integrations`, `remote-control`, `browser-control` |
| ❌ 속도 제한 발생(이후 분할 재실행) | **6편** | `troubleshooting`, `memory`, `common-workflows`, `gitlab-ci-cd`, `features-overview`, `scheduled-tasks` |

### 4.2 개별 글 품질

`sub-agents.md`를 예로 들면 다음과 같습니다.

| 지표 | 요구 기준 | 실제 결과 |
|------|------|------|
| 코드 블록 | ≥2 | **6개**(YAML, Bash, CLI JSON) |
| 설정 예제 | ≥1 | **3개**(완전한 subagent 설정) |
| 표 | ≥1 | **3개**(파일 위치, 설정 필드, 내장 Subagent 비교) |
| 분량 | ≥1,000자 | **약 2,000자 이상** |

---

## 5. 시행착오 기록

### 함정 1: API 속도 제한(Rate Limit)

**문제**: Subagent 20개 이상을 동시에 실행하자 API 속도 제한(429 오류)이 발생했습니다.

```text
API Error: 429 {"error":{"code":"1302","message":"您的账户已达到速率限制"}}
```

**원인**: 각 Subagent가 독립적인 API 호출을 수행하므로, 동시 실행 수가 너무 많으면 속도 제한에 걸립니다.

**해결 방법**:
1. 병렬 실행 수를 줄입니다(한 번에 3~5개 권장).
2. 배치 사이에 대기 간격을 둡니다.
3. 또는 일부 실패를 감수하고 이후에 재시도합니다.

### 함정 2: 모든 Subagent마다 Stop Hook이 트리거됨

**문제**: Feishu(Lark) 알림을 보내도록 Stop Hook을 설정해 두었는데, 알림이 한꺼번에 20건 이상 쏟아졌습니다.

**원인**: **각 Subagent가 완료될 때마다 Stop Hook이 트리거되며**, 이때 전달되는 `transcript_path`는 하위 세션의 기록입니다.

**영향**: 알림 내용에 메인 세션의 사용자 입력 대신 `"xxx.md 재작성"` 같은 작업 설명이 표시됩니다.

**해결 방법**:
- 대량의 알림을 받고 싶지 않다면 병렬 작업 동안 Stop Hook을 임시로 비활성화합니다.
- 또는 이를 정상 동작으로 받아들입니다.

### 함정 3: 이미 시작된 Subagent를 "중단"할 수 없음

**문제**: 모든 Subagent를 중단하고 싶어도, 백그라운드에서 실행 중인 작업을 능동적으로 취소할 수 없었습니다.

**원인**: Subagent는 한 번 실행되면 백그라운드에서 독립적으로 동작하므로 자연스럽게 종료될 때까지 기다릴 수밖에 없습니다.

**해결 방법**:
1. 작업이 자연스럽게 끝나기를 기다립니다(실패한 작업은 금방 종료됩니다).
2. 현재 세션을 종료합니다(새 세션에서는 기존 Subagent가 이어서 실행되지 않습니다).

---

## 6. 효율 비교

| 방식 | 27편 기준 | 설명 |
|------|----------|------|
| 순차 실행(매 편마다 `/clear`) | ~27회 세션 | 매번 템플릿을 다시 읽어야 해 효율이 낮음 |
| Subagent 병렬(배치당 5개) | ~6회 세션 | 메인 스레드는 대기만 하면 되며 효율이 4~5배 향상 |
| Subagent 병렬(20개 이상) | 1회 세션 | 속도 제한이 발생해 성공률이 하락함 |

**모범 사례**: **배치당 3~5편, 배치 간격 2~3분**으로 실행하면 속도 제한에 걸리지 않으면서도 3~5배의 효율 향상을 얻을 수 있습니다.

---

## 7. 전체 코드

### 실행 스크립트(메인 스레드)

```bash
# 创建配置文件
mkdir -p .claude/agents .claude/templates

# 启动并行 Subagent（建议 5 个一批）
# 注意：在单条消息中调用多个 Agent 工具
```

```json
// 示例：并行启动 5 个
[
  {"tool": "Agent", "description": "重写 article1.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article2.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article3.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article4.md", "prompt": "...", "run_in_background": true},
  {"tool": "Agent", "description": "重写 article5.md", "prompt": "...", "run_in_background": true}
]
```

---

## 8. 요약

**Subagent가 적합한 시나리오**:
- ✅ 유사한 작업의 대량 일괄 처리(예: 여러 편의 글 재작성)
- ✅ 간섭을 방지하기 위해 독립된 컨텍스트가 필요한 경우
- ✅ 각 작업을 완전히 독립적으로 실행할 수 있는 경우

**Subagent가 적합하지 않은 시나리오**:
- ❌ 작업 간에 의존 관계가 있는 경우
- ❌ 잦은 대화형 확인이 필요한 작업
- ❌ API 할당량이 부족한 상황(속도 제한 발생)

**핵심 성과**: 세션 1회분의 대기 시간으로 작업 처리량을 3~5배까지 끌어올릴 수 있습니다.

---

## 관련 글

- [공식 문서 정독: Subagents 레퍼런스](/ko/2026/03/19/ai-tools/official-docs/sub-agents/) - Subagent 전체 공식 문서 정독
- [Claude Code Hooks 실전](/ko/2026/03/25/ai-tools/claude-code-hooks-practice/) - 작업 완료 알림용 Hook 설정

---

*최종 업데이트: 2026-03-25*
