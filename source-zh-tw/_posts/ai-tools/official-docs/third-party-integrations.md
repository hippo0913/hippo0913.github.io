---
title: 精讀官方文件：企業部署概述
date: 2026-03-06 23:00:00
updated: 2026-03-31 14:30:00
tags:
  - Claude Code
  - MCP 與工具整合
categories: [AI 工具系列]
series: claude-code
series_index: 23
description: Claude Code 支援多種企業級部署方式：Teams/Enterprise 訂閱、AWS Bedrock、Google Vertex AI、Microsoft Foundry 直連，搭配企業代理與 LLM Gateway。本文詳解各方案選型、設定方法與疑難排解經驗。
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/zh-TW/third-party-integrations
---

> hippo：這是 Claude Code 官方文件精讀系列的其中一篇。

---

## 一、這個功能是什麼

如果你的公司對網路安全或合規性有要求，直接讓 Claude Code 連接 Anthropic API 可能行不通。Claude Code 提供了四條部署路線：

1. **Teams/Enterprise 訂閱**：Anthropic 官方的團隊方案，開箱即用，Teams 每席 $150（Premium 方案），Enterprise 在此基礎上增加 SSO（單一登入）、網域擷取、基於角色的權限與託管策略
2. **雲端供應商直連**：透過 AWS Bedrock、Google Vertex AI 或 Microsoft Foundry 呼叫 Claude，沿用既有的雲端帳單與 IAM（身分與存取管理）體系
3. **企業代理**：用 `HTTPS_PROXY` 將所有流量導向公司代理伺服器，滿足安全稽核要求
4. **LLM 閘道**：在 Claude Code 與模型供應商之間加上一層閘道，統一管理認證、速率限制與日誌

這四條路線並非互斥——雲端供應商直連可以同時搭配企業代理或 LLM 閘道使用。關鍵在於釐清自身需求，選對組合。

<!-- more -->

---

## 二、官方教學精讀

### 2.1 五種部署方案比較

官方建議大多數組織直接使用 **Claude for Teams** 或 **Claude for Enterprise**。但如果你的公司原本就是 AWS/GCP/Azure 重度使用者，走 Bedrock/Vertex/Foundry 能省下不少功夫。下表將各方案並排比較：

| 面向 | Claude for Teams | Claude for Enterprise | Anthropic Console | Amazon Bedrock | Google Vertex AI | Microsoft Foundry |
|------|---|---|---|---|---|---|
| 適用情境 | 小團隊快速啟動 | 大企業合規稽核 | 個人開發者 | AWS 原生部署 | GCP 原生部署 | Azure 原生部署 |
| 計費方式 | $150/席(Premium) | 聯絡業務 | 按用量計費 | AWS 按用量計費 | GCP 按用量計費 | Azure 按用量計費 |
| 認證方式 | SSO/Email | SSO/Email | API Key | AWS 憑證 | GCP 憑證 | API Key/Entra ID |
| 成本追蹤 | 使用儀表板 | 使用儀表板 | 使用儀表板 | AWS Cost Explorer | GCP Billing | Azure Cost Management |
| 網頁版 Claude | 包含 | 包含 | 不包含 | 不包含 | 不包含 | 不包含 |
| 企業功能 | 團隊管理、用量監控 | SSO、託管策略、合規 API | 無 | IAM、CloudTrail | IAM、Cloud Audit | RBAC、Azure Monitor |

選型的核心邏輯：**有雲端基礎設施的走雲端供應商，沒有的走 Teams/Enterprise**。如果你需要 SSO、託管權限這類 Enterprise 獨有功能，那 Enterprise 就是唯一選擇——Bedrock 與 Vertex AI 目前不提供這些功能。

### 2.2 企業代理與 LLM 閘道設定

企業代理與 LLM 閘道是兩個不同層面的中間層：

- **企業代理**（`HTTPS_PROXY`）：在網路層路由流量，所有對外請求都經過代理伺服器。用於安全監控、合規稽核、網路策略執行
- **LLM 閘道**（`ANTHROPIC_*_BASE_URL`）：在應用層處理認證與路由，Claude Code 將請求送到閘道，再由閘道轉發給模型供應商。用於集中用量追蹤、自訂速率限制、統一認證管理

兩者可以組合使用——流量先經過企業代理，再經過 LLM 閘道。

**Bedrock 設定範例：**

```bash
# 方案一：Bedrock + 企业代理
export CLAUDE_CODE_USE_BEDROCK=1
export AWS_REGION=us-east-1
export HTTPS_PROXY='https://proxy.example.com:8080'

# 方案二：Bedrock + LLM 网关
export CLAUDE_CODE_USE_BEDROCK=1
export ANTHROPIC_BEDROCK_BASE_URL='https://your-llm-gateway.com/bedrock'
export CLAUDE_CODE_SKIP_BEDROCK_AUTH=1  # 网关处理认证时跳过本地 AWS 认证
```

**Vertex AI 設定範例：**

```bash
# Vertex AI + 企业代理
export CLAUDE_CODE_USE_VERTEX=1
export CLOUD_ML_REGION=us-east5
export ANTHROPIC_VERTEX_PROJECT_ID=your-project-id
export HTTPS_PROXY='https://proxy.example.com:8080'
```

**Foundry 設定範例：**

```bash
# Foundry + 企业代理
export CLAUDE_CODE_USE_FOUNDRY=1
export ANTHROPIC_FOUNDRY_RESOURCE=your-resource
export ANTHROPIC_FOUNDRY_API_KEY=your-api-key  # 或省略改用 Entra ID
export HTTPS_PROXY='https://proxy.example.com:8080'
```

注意 `CLAUDE_CODE_SKIP_*_AUTH` 這組變數只在 LLM 閘道情境下使用——當閘道負責處理雲端供應商的認證時，設定它可以讓 Claude Code 跳過本機認證步驟。

**環境變數速查表：**

| 變數名稱 | 說明 | 適用情境 |
|------|------|------|
| `CLAUDE_CODE_USE_BEDROCK` | 設為 `1` 啟用 Bedrock | AWS Bedrock |
| `CLAUDE_CODE_USE_VERTEX` | 設為 `1` 啟用 Vertex AI | Google Vertex AI |
| `CLAUDE_CODE_USE_FOUNDRY` | 設為 `1` 啟用 Foundry | Azure Foundry |
| `HTTPS_PROXY` | 企業 HTTP/HTTPS 代理位址 | 所有方案通用 |
| `ANTHROPIC_BEDROCK_BASE_URL` | Bedrock LLM 閘道位址 | Bedrock + Gateway |
| `ANTHROPIC_VERTEX_BASE_URL` | Vertex AI LLM 閘道位址 | Vertex + Gateway |
| `ANTHROPIC_FOUNDRY_BASE_URL` | Foundry LLM 閘道位址 | Foundry + Gateway |
| `ANTHROPIC_FOUNDRY_RESOURCE` | Azure Foundry 資源名稱 | Foundry 必填 |
| `ANTHROPIC_FOUNDRY_API_KEY` | Foundry API 金鑰（可省略改用 Entra ID） | Foundry |
| `CLAUDE_CODE_SKIP_*_AUTH` | 跳過雲端供應商認證 | Gateway 情境 |
| `ANTHROPIC_DEFAULT_*_MODEL` | 固定 Opus/Sonnet/Haiku 模型版本 ID | 雲端供應商部署 |
| `AWS_REGION` | AWS 區域 | Bedrock 必填 |
| `CLOUD_ML_REGION` | GCP 區域 | Vertex 必填 |
| `ANTHROPIC_VERTEX_PROJECT_ID` | GCP 專案 ID | Vertex 必填 |

### 2.3 模型版本固定與安全策略

透過 Bedrock/Vertex/Foundry 部署時，**強烈建議固定模型版本**。不固定的話，Claude Code 的模型別名（如 `sonnet`）會解析為最新版本——當 Anthropic 發布新模型但你的雲端帳戶還沒啟用時，就會直接報錯。

```bash
# 固定模型版本（防止新模型发布导致问题）
export ANTHROPIC_DEFAULT_OPUS_MODEL=your-opus-model-id
export ANTHROPIC_DEFAULT_SONNET_MODEL=your-sonnet-model-id
export ANTHROPIC_DEFAULT_HAIKU_MODEL=your-haiku-model-id
```

這些值應該填寫雲端供應商的模型 ID（Bedrock 使用 Inference Profile ARN，Vertex 使用模型端點 ID），而不是 Anthropic API 的模型名稱。

**Enterprise 託管權限（Managed Permissions）** 是 Enterprise 方案的獨有功能。資安團隊可以在管理後台定義 Claude Code 允許與禁止執行的操作——例如禁止執行特定指令、限制檔案存取範圍——這些規則下發後，本機設定無法覆寫。如果你的公司有嚴格的安全稽核要求，這項功能非常關鍵。

**MCP 整合建議**：官方建議由中央團隊統一設定 MCP（Model Context Protocol，一種讓 AI 連接外部工具的標準協定）伺服器，並將 `.mcp.json` 提交至程式碼庫，這樣團隊成員 clone 儲存庫後就能直接使用，無需各自設定。

---

## 三、hippo 的實戰經驗

> hippo：以下是我實際使用過程中的踩坑經驗：

### 3.1 公司網路下的代理憑證問題

我之前在公司網路環境下使用 Claude Code + Bedrock 時，遇到 Node.js 拋出 SSL 憑證錯誤。原因是公司代理使用自簽 CA 憑證，Node.js 預設不信任。

解決方式是設定企業 CA 憑證包路徑：

```bash
export NODE_EXTRA_CA_CERTS=/path/to/corporate-ca-bundle.pem
```

這個變數要加到 `.bashrc` 或 `.zshrc` 裡持久化，否則每次開啟終端機都要重新 export。

### 3.2 Bedrock 區域模型無法使用

在非美國區域使用 Bedrock 時，某些模型可能尚未開通。除錯步驟如下：

1. 先在 Claude Code 裡執行 `/status`，檢視目前生效的認證、代理、URL 設定
2. 開啟除錯日誌查看完整請求：`export ANTHROPIC_LOG=debug`
3. 檢查目標區域是否有該模型的推論設定檔：`aws bedrock list-inference-profiles --region your-region`
4. 如果沒有，切換到有支援的區域（通常 `us-east-1` 或 `us-west-2` 可用性最佳）

### 3.3 部署選型決策

選型其實就三個問題：

- **有沒有雲端基礎設施？** 有 AWS/GCP/Azure 就走對應的 Bedrock/Vertex/Foundry，沿用既有帳單與 IAM，省去額外的簽核流程
- **需不需要企業代理？** 公司要求所有對外流量過代理的，就加上 `HTTPS_PROXY`；沒有這項要求就別多此一舉
- **要不要集中管理？** 多團隊共用、需要統一速率限制與用量追蹤的，就導入 LLM 閘道；小團隊則沒必要

---

## 四、常見問題

**Q: 如何選擇部署方案？**

A: 依團隊規模與合規需求分層：
- 5 人以下小團隊 → Claude for Teams，開箱即用
- 有 SSO/合規要求的中大型組織 → Claude for Enterprise
- 已有 AWS/GCP/Azure 基礎設施 → 走對應雲端供應商，沿用 IAM 與成本管理
- 需要集中用量追蹤與速率限制 → 在雲端供應商基礎上加上 LLM 閘道

**Q: 遇到 "on-demand throughput isn't supported" 怎麼辦？**

A: Bedrock 的 on-demand 模式並非所有區域與模型都支援。有兩個解決方法：
- 使用 Inference Profile ID 取代直接的模型 ARN
- 切換到支援 on-demand 的區域（如 `us-east-1`）

**Q: 網路白名單需要放行哪些網域？**

如果你的公司在網路出口有白名單策略，Claude Code 需要存取以下網域：

| 網域 | 用途 |
|------|------|
| `api.anthropic.com` | Claude API 端點（直連情境） |
| `statsig.anthropic.com` | 遙測與功能開關回報 |
| `sentry.io` | 錯誤回報 |

如果走 Bedrock/Vertex/Foundry，還需要放行對應雲端供應商的 API 網域。

---

## 五、小結

Claude Code 的企業部署方案本質上是三種能力的組合：**模型來源**（Teams/Enterprise/Bedrock/Vertex/Foundry）、**網路層**（直連/企業代理）、**應用層**（直連/LLM 閘道）。釐清自己在認證、合規、成本管理上的需求後，選型就是排列組合的事。

別忘了固定模型版本——這是雲端供應商部署最容易踩的坑。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：Slack 中的 Claude Code](/zh-tw/2026/03/07/ai-tools/official-docs/slack/)
- 下一篇：[精讀官方文件：疑難排解](/zh-tw/2026/03/05/ai-tools/official-docs/troubleshooting/)

---

*本文精讀自 [企業部署概覽 - Claude Code Docs](https://code.claude.com/docs/zh-TW/third-party-integrations)*

*最後更新：2026-03-31*
