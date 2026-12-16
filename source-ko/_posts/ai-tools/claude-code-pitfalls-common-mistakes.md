---
title: "Claude Code 실전 실패 현장: 진땀 뺐던 순간들"
date: 2026-04-07 10:30:00
updated: 2026-04-07 10:30:00
tags:
  - Claude Code
  - 엔지니어링 실전
categories:
  - AI 도구 시리즈
series: claude-code-advanced
series_index: 1
description: "Claude Code를 사용하며 실제로 겪은 6가지 실패 사례와 원인 분석, 바로 복사해 적용할 수 있는 예방 설정, 그리고 긴급 복구 명령어까지 정리했습니다. 이 글만 읽어도 절반 이상의 시행착오를 줄일 수 있습니다."
cover: /img/covers/claude-practice.webp
---

몇 달간 Claude Code를 사용하면서 크게 6가지 유형의 전형적인 실패를 겪었습니다. 잘못된 파일 삭제, 엉뚱한 파일 수정, 시크릿 키 유출, 무한 루프, 일괄 작업 중단, 그리고 잘못된 프로젝트에서의 작업입니다. 이 중 어느 것도 우연한 단발성 사고가 아니라 반복적으로 나타나는 패턴이었습니다.

이 글에서는 각 상황을 하나씩 재현하고 원인을 분석한 뒤, **바로 복사해서 적용할 수 있는 예방 설정**을 제시합니다. 이 글을 읽고 나면 해당 가드레일을 자신의 프로젝트에 바로 도입해 시행착오를 절반 이상 줄이는 것이 목표입니다.

<!-- more -->

---

## 1. 파일 작업 실패: 잘못된 파일 삭제 + 엉뚱한 프로젝트에서 작업

### 실패 1: Claude가 지우면 안 되는 파일을 삭제한 경우

Claude에게 프로젝트 내 "불필요한 파일"을 정리해 달라고 요청했더니, `rm -rf`를 실행해 설정 디렉터리 하나를 통째로 삭제해 버렸습니다. 디렉터리 이름에 `deprecated`가 포함되어 있어서 Claude는 "지워도 된다"고 판단했지만, 그 안에는 직접 수동으로 관리하던 로컬 오버라이드 파일이 들어 있었습니다.

**긴급 복구**: 다행히 이전에 커밋해 둔 상태여서 명령어 한 줄로 되살릴 수 있었습니다.

```bash
# 실수로 삭제한 파일이나 디렉터리 복구
git restore path/to/deleted-file
# 또는 디렉터리 전체 복구
git restore path/to/deprecated-config/
```

**재발 방지**: `PreToolUse` Hook으로 위험한 명령어를 사전에 차단합니다. `.claude/settings.json`에 다음과 같이 설정합니다.

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "cat /dev/stdin | jq -r '.tool_input.command // empty' | grep -qP 'rm\\s+(-[a-zA-Z]*[rRf][a-zA-Z]*\\s+|.*--recursive)|find\\s+.*-delete|git\\s+clean\\s+.*-[a-zA-Z]*[fd]' && echo 'BLOCKED: dangerous delete command detected' >&2 && exit 2; exit 0"
          }
        ]
      }
    ]
  }
}
```

이렇게 설정해 두면 Claude가 `rm -rf`뿐 아니라 `rm -r` / `rm -R`, `find -delete`, `git clean -fdx`를 실행하려 할 때도 `exit 2`로 즉시 차단됩니다. (주의: 종료 코드 `2`만 실행을 차단하고 `stderr`의 사유를 Claude에게 되돌려 보내며, `exit 1`은 실행을 막지 않는 단순 경고로만 동작합니다.) 여기에 `.claude/settings.json`의 `permissions.deny` 규칙(`deny → ask → allow` 순으로 평가)을 함께 쓰면 이중 안전망으로 서로 보완할 수 있습니다.

동시에 `CLAUDE.md`에도 명확한 필수 규칙을 한 줄 추가합니다.

```yaml
# CLAUDE.md에 추가:
- 되돌릴 수 없는 작업은 반드시 확인 요청 (삭제, 복구 불가능한 덮어쓰기)
```

### 실패 2: 엉뚱한 프로젝트 디렉터리에서 작업한 경우

터미널 창을 두 개 띄워 놓고 하나는 블로그 프로젝트, 다른 하나는 업무 프로젝트를 열어 둔 상태였습니다. 잘못된 창에서 Claude를 실행했더니, Claude는 순순히 업무 프로젝트 디렉터리 안에 블로그 관련 파일들을 생성해 버렸습니다.

**재발 방지**: `CLAUDE.md` 최상단에 프로젝트 이름을 명시해 두면, Claude가 시작할 때 이를 읽고 반복적으로 인지하게 됩니다.

```yaml
# CLAUDE.md 상단:
# 프로젝트 이름: Hippo의 기술 블로그 (hippo0913.github.io)
# 로컬 경로: ~/hippo/blog/hippo0913.github.io
```

또한 Claude를 실행하기 전에 현재 디렉터리를 먼저 확인하는 습관을 들이는 것이 좋습니다.

```bash
# 현재 디렉터리를 확인한 후 claude 실행
pwd && ls package.json _config.yml 2>/dev/null && claude
```

---

## 2. 세션 관리 실패: 컨텍스트 오버플로 + 무한 루프

### 실패 3: 컨텍스트 오버플로로 인한 "유령 편집"

길어진 세션에서 Claude에게 설정 파일 A를 수정해 달라고 요청했는데, 정작 변경 내용을 파일 B에 써 버렸습니다. 대화가 이미 수십 턴을 넘어가면서 현재 어떤 파일을 다뤄야 하는지 "잊어버린" 것입니다.

**컨텍스트가 거의 가득 찼는지 확인하는 방법**: Claude Code 상태 표시줄에는 현재 컨텍스트 사용률이 백분율로 표시됩니다. 70%를 넘어가면 압축하거나 새 세션을 열어야 할 시점입니다.

**핵심 명령어**:

```bash
# 컨텍스트 50-70%: 압축하여 핵심 정보 유지
/compact

# 컨텍스트 70% 초과: 즉시 비우고 새 세션 시작
/clear
```

또 하나의 실용적인 습관은 **프롬프트에 전체 파일 경로를 명시하는 것**입니다. 다음 예시를 비교해 보겠습니다.

```bash
# 오류 발생 쉬움: "그 설정 파일 고쳐 줘"처럼 모호하게 지시
"설정 파일의 포트를 8080으로 바꿔 줘"

# 오류 방지: 전체 경로를 명시
"/home/user/hippo/blog/hippo0913.github.io/_config.yml 파일에서 port를 4000에서 8080으로 수정해 줘"
```

### 실패 4: Claude가 무한 루프에 빠진 경우

Claude에게 실패한 테스트를 고쳐 달라고 했더니, 검색 → 수정 → 테스트 → 실패 → 검색 → 다른 곳 수정 → 테스트 → 다시 실패의 과정을 무려 8턴이나 반복했습니다. 매 턴마다 서로 다른 사소한 부분만 건드렸을 뿐, 근본 원인은 끝내 건드리지 못했습니다.

**재발 방지**: 실행 시 최대 턴 수 상한을 지정합니다.

```bash
# 단일 비대화형 작업의 도구 호출을 최대 10턴으로 제한 (--max-turns는 -p와 함께 사용)
claude -p --max-turns 10 "src/auth.test.ts의 테스트 실패를 수정해 줘"
```

동시에 프롬프트에서도 코드를 고치기 전에 먼저 원인 분석부터 하도록 유도합니다.

```text
src/auth.test.ts의 테스트 실패를 수정해 주세요. 주의 사항:
1. 먼저 테스트 파일과 테스트 대상 코드를 읽고 실패 근본 원인을 분석할 것
2. 연속 3회 수정 후에도 테스트가 실패하면 중단하고 분석 결과를 출력해 내 확인을 기다릴 것
3. 겉으로 드러난 증상만 덮지 말고 근본 원인을 해결할 것
```

---

## 3. 보안 실패: 시크릿 키 유출

### 실패 5: 시크릿 키를 GitHub에 푸시해 버린 경우

Claude에게 Feishu 알림 스크립트 작성을 맡겼더니, webhook URL을 코드에 하드코딩한 채 그대로 `git push`해 버렸습니다. `.gitignore`는 `.env` 파일만 막아 줄 뿐, `.js` 파일 안에 직접 적힌 시크릿 키까지는 막아 주지 못합니다.

**잘못된 예시 vs 올바른 예시**:

```javascript
// 잘못된 예: webhook 주소 하드코딩
const FEISHU_WEBHOOK = "https://open.feishu.cn/open-apis/bot/v2/hook/xxxxxxxx";

// 올바른 예: 환경 변수에서 읽기
const FEISHU_WEBHOOK = process.env.FEISHU_WEBHOOK_URL;
if (!FEISHU_WEBHOOK) {
  console.error("환경 변수 FEISHU_WEBHOOK_URL이 누락되었습니다");
  process.exit(1);
}
```

**`CLAUDE.md`에 명시하는 보안 규칙**: Claude가 알아서 주의하기를 기대하기보다 규칙을 명확히 적어 두는 편이 훨씬 안전합니다.

```yaml
## 보안 규칙
- 모든 키, token, webhook URL은 반드시 환경 변수에 보관하고 하드코딩 금지
- .env, credentials.json 등의 파일을 git에 추가 금지
- 푸시 전 반드시 git diff를 확인해 민감한 정보 포함 여부 점검
```

**푸시 전 점검 명령어**:

```bash
# 푸시 전 최근 변경 사항에 민감한 정보가 포함되었는지 검사
git --no-pager diff HEAD~1 | grep -iE '(api_key|secret|token|password|webhook)' && echo "WARNING: 민감한 정보가 포함되어 있을 수 있습니다!" || echo "OK"
```

---

## 4. 오케스트레이션 실패: Subagent 일괄 작업

### 실패 6: 일괄 작업의 상태 불일치

Subagent로 글 20편의 리라이팅을 병렬 처리하던 중, 일부 에이전트가 API 요청 속도 제한(429 오류)으로 실패했습니다. 그런데 오케스트레이터가 이를 제대로 처리하지 못해 절반은 구버전, 절반은 신버전으로 뒤섞여 버렸습니다.

**예방 방안 1: 진행 상태 파일 관리**. JSON 파일로 각 하위 작업의 상태를 기록합니다.

```json
{
  "tasks": [
    {"file": "article-01.md", "status": "completed", "score": 85},
    {"file": "article-02.md", "status": "failed", "error": "429 rate limit", "retry_count": 0},
    {"file": "article-03.md", "status": "pending"}
  ],
  "updated_at": "2026-04-07T10:30:00Z"
}
```

**예방 방안 2: 오케스트레이션 프롬프트에 실패 처리 정책 명시**:

```text
블로그 글 일괄 재작성을 실행해 주세요. 규칙:
- 한 배치당 최대 3편씩 처리하고, 배치가 끝나야 다음 배치를 시작할 것
- 단건 실패 시 failed로 표시하고 재시도하지 말고 다음 글로 넘어갈 것
- 배치 전체 실패(예: 429) 시 30초 대기 후 1회만 재시도하고 여전히 실패하면 중단할 것
- 한 편 완료할 때마다 진행 파일 .claude/progress.json을 업데이트할 것
```

**예방 방안 3: 배치 단위 분할 실행**:

```bash
# 속도 제한을 피하기 위해 3개씩 배치로 분할 실행
for i in {1..7}; do
  claude -p --max-turns 15 "$i번째 배치 글 재작성 처리, .claude/progress.json 참고"
  sleep 60
done
```

---

## 5. 요약: 실전 실패 예방 치트시트

| 실패 유형 | 근본 원인 | 긴급 복구 | 예방 설정 |
|------|------|----------|----------|
| 1. 잘못된 파일 삭제 | 맥락 이해 부족 | `git restore <path>` | `PreToolUse` Hook으로 `rm -rf` 차단 |
| 2. 엉뚱한 프로젝트 작업 | 작업 디렉터리 혼동 | 잘못 생성된 파일 삭제 | `CLAUDE.md`에 프로젝트명 명시 + `pwd` 확인 |
| 3. 유령 편집 | 컨텍스트 오버플로 | 잘못 수정된 파일 수동 복구 | `/compact` + 프롬프트에 전체 경로 명시 |
| 4. 무한 루프 | 근본 원인 대신 증상만 수정 | `Esc`로 즉시 중단 | 프롬프트로 근본 원인 분석 선행 유도 |
| 5. 시크릿 키 유출 | 보안 가드레일 부재 | 즉시 키 로테이션 | 환경 변수 사용 + `git diff` 점검 |
| 6. 일괄 작업 불일치 | 오류 처리 전략 부재 | 진행 상태 파일 기준 롤백 | 3편씩 배치 분할 + JSON 진행 상태 파일 |

이 모든 실패의 공통점은 하나입니다. **Claude의 성능이 부족해서가 아니라, 제약 조건과 가드레일이 제대로 갖춰지지 않았기 때문입니다.** 다음 글에서는 장기 작업에서 가장 사고가 잦은 컨텍스트 관리를 집중적으로 다루며, "유령 편집"과 규칙 망각을 방지하는 방법을 자세히 살펴보겠습니다.

---

## 시리즈 내비게이션

- 목차: [Claude Code 실전 심화 · 목차](/ko/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 다음 글: [컨텍스트가 터졌을 때 대처법: Claude Code 장기 작업 생존 가이드](/ko/2026/04/07/ai-tools/claude-code-pitfalls-context-management/)
