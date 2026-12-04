---
title: 精讀官方文件：Claude Code GitLab CI/CD
date: 2026-03-08 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - MCP 與工具整合
categories: [AI 工具系列]
series: claude-code
series_index: 21
description: 在 GitLab CI/CD 中整合 Claude Code，實現 Issue 自動轉 MR、程式碼自動修復。支援 Claude API、AWS Bedrock、Google Vertex AI 三種後端，企業可依資料駐留需求選擇。
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/zh-TW/gitlab-ci-cd
---

> hippo：想像一下——在 Issue 裡 `@claude`，它會自動分析需求、寫程式碼、建立 MR。這不是科幻，這是 GitLab CI/CD + Claude Code 的真實能力。

---

## 一、這個功能是什麼

Claude Code 可以整合到 GitLab CI/CD 中，讓你透過 `@claude` 提及來驅動 AI 完成程式開發任務。整個流程是：你在 Issue 或 MR 裡 `@claude` 說明需求 → GitLab 觸發 CI 作業 → Claude Code 在隔離容器中分析程式碼、實作修改 → 自動建立 MR 提交結果。

核心價值一覽：

| 能力 | 說明 |
|---|---|
| 即時 MR 建立 | 描述需求，Claude 直接產生完整 MR |
| 自動化實作 | 一行指令將 Issue 轉化為可運作的程式碼 |
| 專案感知 | 讀取儲存庫的 `CLAUDE.md`，遵循現有程式碼風格 |
| 企業就緒 | 三種雲端後端可選，滿足不同資料駐留需求 |
| 預設安全 | 隔離容器執行，所有變更必須通過 MR 審查 |

<!-- more -->

---

## 二、官方教學精讀

### 2.1 工作原理：三大核心機制

理解 Claude Code 在 GitLab CI 中如何運作，關鍵是掌握三個機制。

**事件驅動編排**——GitLab 監聽你設定的觸發器（手動觸發、MR 事件、webhook），當偵測到 `@claude` 提及時，作業會從討論串收集評論與上下文，從儲存庫取得程式碼，建構結構化提示詞傳送給 Claude。

**供應商抽象**——Claude Code 支援三種 AI 後端：

| 供應商 | 驗證方式 | 適用情境 |
|---|---|---|
| Claude API (SaaS) | API Key | 快速入門、個人與小型團隊 |
| AWS Bedrock | IAM + OIDC（一種無需靜態金鑰的身分驗證方式） | AWS 使用者、資料駐留合規 |
| Google Vertex AI | Workload Identity Federation（GCP 原生的無金鑰驗證） | GCP 環境、企業合規 |

**沙箱執行**——每次互動都在受限容器中執行，Claude Code 會強制以工作區範圍的權限限制寫入操作，所有變更必須經過 MR 流程才能合併進主分支。

### 2.2 快速設定：5 分鐘跑起來

**第一步**：在 GitLab 專案中新增 CI/CD 變數。前往 Settings → CI/CD → Variables，新增 `ANTHROPIC_API_KEY`，務必勾選 **Mask variable**（遮罩）與 **Protected**（受保護）。

**第二步**：在 `.gitlab-ci.yml` 中加入以下作業：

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

幾個關鍵參數需要理解：

| 參數 | 說明 |
|---|---|
| `-p` | 內嵌提示詞，`AI_FLOW_INPUT` 透過 webhook/API 傳入使用者指令 |
| `--permission-mode acceptEdits` | 允許 Claude 自動編輯檔案，不詢問確認 |
| `--allowedTools` | 工具白名單，`mcp__gitlab` 讓 Claude 能操作 GitLab API |
| `--debug` | 輸出詳細日誌，排查問題必備 |
| `AI_FLOW_INPUT` | webhook 傳入的使用者指令文字 |
| `AI_FLOW_CONTEXT` | 觸發上下文（Issue/MR 編號等） |
| `AI_FLOW_EVENT` | 事件類型 |

`/bin/gitlab-mcp-server` 是 GitLab 提供的 MCP 伺服器（一種讓 AI 連接外部工具的標準協定），它讓 Claude 具備操作 GitLab API 的能力——發表評論、建立 MR 都靠它。`|| true` 確保即使 MCP 伺服器啟動失敗，後續腳本仍會繼續執行。

### 2.3 企業部署：AWS Bedrock 與 Google Vertex AI

企業環境可以完全在自己的雲端基礎設施上執行 Claude Code，資料不經過 Anthropic。兩種方案的共同特點是：**無靜態金鑰**，皆透過 OIDC 信任鏈取得臨時憑證。

**AWS Bedrock** 的核心流程是：GitLab CI 作業內建 JWT 權杖（`CI_JOB_JWT_V2`）→ 用這個權杖向 AWS STS 換取臨時憑證 → 用臨時憑證呼叫 Bedrock API。在 GitLab 中設定兩個變數：`AWS_ROLE_TO_ASSUME`（IAM 角色 ARN）與 `AWS_REGION`（例如 `us-west-2`）。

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
    # 用 GitLab OIDC 權杖換取 AWS 臨時憑證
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

**Google Vertex AI** 使用 Workload Identity Federation（WIF）實現類似的無金鑰驗證。需要在 GCP 中設定 WIF Provider 信任 GitLab OIDC，再透過服務帳戶模擬取得存取權杖。GitLab 中設定三個變數：`GCP_WORKLOAD_IDENTITY_PROVIDER`、`GCP_SERVICE_ACCOUNT` 與 `CLOUD_ML_REGION`。

三種後端的 CI/CD 變數對照：

| 變數 | Claude API | AWS Bedrock | Vertex AI |
|---|---|---|---|
| 驗證變數 | `ANTHROPIC_API_KEY` | `AWS_ROLE_TO_ASSUME` | `GCP_WORKLOAD_IDENTITY_PROVIDER` |
| 區域變數 | — | `AWS_REGION` | `CLOUD_ML_REGION` |
| 額外變數 | — | — | `GCP_SERVICE_ACCOUNT` |
| 是否需要遮罩 | 是（API Key） | 否（OIDC） | 否（WIF） |

---

## 三、典型用例與進階設定

### 3.1 三種典型用例

**Issue 轉 MR**——在 Issue 評論中：

```text
@claude implement this feature based on the issue description
```

Claude 會分析 Issue 與程式碼庫，在分支中撰寫程式碼變更，並建立 MR 供審查。

**MR 討論求助**——在 MR 討論中：

```text
@claude suggest a concrete approach to cache the results of this API call
```

Claude 會提出方案、加入程式碼、更新 MR。

**快速修 Bug**——在 Issue 或 MR 評論中：

```text
@claude fix the TypeError in the user dashboard component
```

Claude 會定位錯誤、實作修復，並更新分支或建立新 MR。

### 3.2 自訂行為與效能最佳化

**`CLAUDE.md` 是核心投入點**。在儲存庫根目錄放一份 `CLAUDE.md`，寫明程式碼標準、專案約定與安全要求，Claude 執行時會自動讀取並遵循。

自訂提示詞有兩種方式：`-p` 內嵌傳遞簡短指令，`--prompt-file` 透過檔案傳遞複雜指令（例如安全審查清單）。對於需要控制成本的團隊，關鍵參數是 `--max-turns`（限制 AI 迭代次數）與 `--timeout_minutes`（限制執行時間）：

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

常用參數與變數彙整：

| 參數/變數 | 說明 |
|---|---|
| `-p` | 內嵌提示詞文字 |
| `--prompt-file` | 從檔案讀取提示詞 |
| `--max-turns` | 限制 Claude 內部迭代次數（控制成本） |
| `--timeout-minutes` | 限制總執行時間 |
| `GIT_STRATEGY` | Git 拉取策略，建議 `fetch`（增量） |
| `GITLAB_ACCESS_TOKEN` | 選用，替代 `CI_JOB_TOKEN` 的專案存取權杖，需具備 `api` 權限範圍 |

---

## 四、hippo 的實戰經驗

> hippo：以下是我實際使用中踩過的坑與總結的建議。

### 4.1 踩過的坑

**@claude 沒回應**——最常見的三個原因：Pipeline 根本沒觸發（檢查 `rules` 裡的 `CI_PIPELINE_SOURCE` 是否符合）、API Key 變數被遮罩了（遮罩與「受保護」不衝突，但要確認變數確實存在）、寫成了 `/claude` 而不是 `@claude`（`/` 是斜線指令，`@` 才是提及觸發）。

**作業無法寫評論或建立 MR**——`CI_JOB_TOKEN` 的預設權限可能不足。如果你發現 Claude 能跑但無法回寫 GitLab，檢查兩點：`mcp__gitlab` 是否已在 `--allowedTools` 中啟用，以及是否需要設定 `GITLAB_ACCESS_TOKEN` 來替代預設的 job token。

**OIDC 驗證失敗**——AWS Bedrock 的 OIDC 信任政策裡 `project_path` 如果寫錯了專案路徑（例如漏了 group 前綴），`AssumeRoleWithWebIdentity` 會直接失敗，錯誤訊息卻只顯示「not authorized」。建議先用 AWS CloudTrail 查看實際的 `sub` claim 值，再回去核對信任政策。

### 4.2 我的使用建議

**先用 Claude API 驗證流程，再切換企業後端。** API Key 方式設定最簡單，先把整個 `@claude` 觸發 → CI 執行 → MR 建立的流程跑通，確認沒問題後，再花時間設定 Bedrock 或 Vertex AI 的 OIDC。否則一旦出錯，你分不清是 Claude Code 的問題還是 OIDC 設定的問題。

**`CLAUDE.md` 是投資報酬率最高的設定。** 與其花時間調參數，不如把專案程式碼規範、測試要求、禁止操作寫清楚。一份好的 `CLAUDE.md` 能讓 Claude 的輸出品質從「能用」變成「基本可以合併」。

**始終人工審查 MR。** Claude 寫的程式碼能跑不等於寫對了。特別是涉及資料庫操作、權限判斷、並行處理的程式碼，一定要逐行檢視。把它當成一位實力不錯但偶爾會犯低階錯誤的實習生。

---

## 五、安全與成本

**安全四原則**：不提交金鑰到儲存庫（使用 CI/CD 變數）、OIDC 優先（不儲存長期金鑰）、限制作業權限（設定 timeout、限制並行）、像審查人類貢獻者一樣審查 Claude 的 MR。

成本由兩部分構成：GitLab Runner 的運算分鐘數 + AI API 的 Token 消耗。控制成本的有效做法：

| 做法 | 說明 |
|---|---|
| `--max-turns` | 限制迭代次數，防止失控執行 |
| `--timeout-minutes` | 硬性時間上限 |
| 具體的 `@claude` 指令 | 減少模糊需求帶來的多餘輪次 |
| 複雜任務拆成小 Issue | 單次任務越小，Token 消耗越可控 |

不同情境的成本參考：

| 情境 | 預估 Token 消耗 | 說明 |
|---|---|---|
| 簡單程式碼審查 | 5,000 - 15,000 | 讀取少量檔案，產生評論 |
| Bug 修復 | 10,000 - 30,000 | 定位問題 + 產生修復 |
| 功能實作 | 30,000 - 100,000+ | 取決於程式碼庫大小 |

---

## 六、小結

**GitLab CI/CD + Claude Code = 在 Issue 裡 `@claude`，AI 自動分析、寫程式碼、建立 MR。** 三種雲端後端可選，OIDC 無靜態金鑰，MR 強制審查。先把基本流程跑通，寫好 `CLAUDE.md`，再逐步加碼。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：Claude Code GitHub Actions](/zh-tw/2026/03/09/ai-tools/official-docs/github-actions/)
- 下一篇：[精讀官方文件：Slack 中的 Claude Code](/zh-tw/2026/03/07/ai-tools/official-docs/slack/)

---

*本文精讀自 [Claude Code GitLab CI/CD 官方文件](https://code.claude.com/docs/zh-TW/gitlab-ci-cd)*

*最後更新：2026-03-31*
