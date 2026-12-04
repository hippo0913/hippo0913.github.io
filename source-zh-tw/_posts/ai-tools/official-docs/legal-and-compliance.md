---
title: 精讀官方文件：法律與合規
date: 2026-03-02 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - 工程化實戰
categories: [AI 工具系列]
series: claude-code
series_index: 27
description: 精讀 Claude Code 官方文件《法律與合規》，詳解授權條款、商業協議適用規則、醫療產業 BAA 合規條件，以及容易被忽略的身分驗證與憑證使用限制。
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/zh-TW/legal-and-compliance
---

> 💬 hippo：這是 Claude Code 官方文件精讀系列的其中一篇。這篇內容偏「法務向」，看起來比較枯燥，但如果你在企業環境使用 Claude Code，這些資訊可能直接影響你能否在專案中合法合規地使用它。尤其是身分驗證與憑證的使用限制——這部分是開發者最容易踩坑的地方。

---

## 一、這個功能是什麼

簡單來說，這篇官方文件回答了一個核心問題：**在公司裡用 Claude Code，法律上要注意什麼？**

它涵蓋四個領域：

1. **授權條款**：Claude Code 採用什麼授權模式？不同方案的使用者適用不同條款
2. **商業協議**：透過不同管道（直連 API、AWS Bedrock、Google Vertex）使用時，條款有什麼區別？
3. **醫療合規**：醫療產業客戶如何讓 BAA（Business Associate Agreement，業務夥伴協議）涵蓋 Claude Code？
4. **使用政策與安全**：身分驗證有哪些限制？憑證能不能用在自建工具裡？發現安全漏洞該怎麼回報？

<!-- more -->

---

## 二、官方教學精讀

### 2.1 授權條款與商業協議

Claude Code 不是開源軟體。它的使用受兩套條款約束，取決於你的帳戶類型：

| 使用者類型 | 適用條款 | 取得方式 |
|---|---|---|
| Team、Enterprise、Claude API 使用者 | [商業條款](https://www.anthropic.com/terms) | Anthropic Console 或企業簽約 |
| Free、Pro、Max 使用者 | [消費者服務條款](https://www.anthropic.com/terms) | claude.ai 或 Claude Code 登入 |

關鍵概念是 **1P（First Party）** 與 **3P（Third Party）** 的區別：

| 使用方式 | 術語 | 說明 |
|---|---|---|
| 直接使用 Anthropic API | 1P | 直連 Anthropic，適用 Anthropic 商業協議 |
| 透過 AWS Bedrock | 3P | AWS 作為中間層，適用你的 AWS 協議 |
| 透過 Google Vertex | 3P | Google 作為中間層，適用你的 GCP 協議 |

> 💬 hippo：注意，官方原文只提到了 AWS Bedrock 與 Google Vertex 兩個 3P 管道。如果你透過其他雲端服務商存取，需要單獨確認條款適用情況。

**核心規則**：除非雙方另有約定，你既有的商業協議會自動涵蓋 Claude Code 的使用。這代表你不需要為了使用 Claude Code 再簽一份單獨的協議。

### 2.2 醫療產業合規（BAA + ZDR）

對於醫療產業客戶來說，這是一個關鍵的合規要點。

**BAA（Business Associate Agreement，業務夥伴協議）** 是 HIPAA（美國健康保險可攜性與責任法案）要求的文件，規範醫療資料如何由第三方服務商處理。要讓 BAA 涵蓋 Claude Code，必須同時滿足兩個條件：

```yaml
# BAA 涵蓋 Claude Code 的條件（官方原文翻譯）
conditions:
  - 已簽署 BAA: 與 Anthropic 簽署了業務夥伴協議（Business Associate Agreement）
  - ZDR 已啟用: Zero Data Retention（零資料保留）已啟用
  # 注意：ZDR 按組織層級啟用，每個組織必須單獨開啟

effect:
  - BAA 自動擴展涵蓋 Claude Code
  - 涵蓋透過 Claude Code 流轉的 API 流量
```

**ZDR 是什麼？** Zero Data Retention 是 Anthropic 提供的企業級功能，啟用後 Anthropic 不會保留你的 API 請求資料用於模型訓練。這是醫療、金融等敏感產業常見的合規要求。

**重要細節**：ZDR 是以組織層級（organization-level）啟用的，不是以專案或個別使用者為單位。如果你的組織有多個團隊，只要在組織層級開啟了 ZDR，所有團隊都能受惠。

### 2.3 使用政策：身分驗證與憑證

> 💬 hippo：這是官方文件中**最容易忽略、但違規風險最高**的部分。很多開發者會本能地把 Claude Code 的憑證重複用到其他工具裡，但這在條款層面是明確禁止的。

Claude Code 支援兩種身分驗證方式，適用情境與使用限制完全不同：

| 面向 | OAuth 權杖（Free/Pro/Max） | API 金鑰 |
|---|---|---|
| 取得方式 | 透過 claude.ai 登入自動取得 | 透過 Claude Console 或雲端供應商建立 |
| 適用方案 | Free、Pro、Max 方案 | Team、Enterprise、API 方案 |
| **使用範圍** | **僅限 Claude Code 與 Claude.ai** | 可用於建置產品與服務 |
| 能否用於 Agent SDK | 不能 | 可以 |
| 能否用於自建工具 | 不能 | 可以 |

**關鍵限制**：

1. **OAuth 權杖僅限 Claude Code 與 Claude.ai 使用**。你不能把 OAuth 權杖用在其他產品或工具中，包括 Anthropic 的 Agent SDK。這不是技術限制，而是條款層面的硬性規定。

2. **不允許第三方開發者使用 Free/Pro/Max 憑證路由使用者請求**。簡單來說，你不能做一個中介代理服務，讓終端使用者透過你的 Pro/Max 帳號來使用 Claude。

3. **開發者建置產品應使用 API 金鑰認證**。如果你要建置一個與 Claude 互動的產品，正確的做法是透過 API 金鑰接入，而不是重複使用消費者的 OAuth 憑證。

4. **Anthropic 保留執行限制的權利**，可以在不事先通知的情況下對違規使用採取行動。

---

## 三、hippo 的實戰經驗

> 💬 hippo：以下是我在企業情境中實際使用 Claude Code 的一些觀察與經驗。

### 3.1 企業採購時確認 API 來源

我參與過一個專案，團隊在採購審查時需要確認 Claude Code 的 API 走哪一條路線。這個確認會直接影響適用哪一份商業協議——如果公司已經和 AWS 簽了企業協議，那麼透過 Bedrock 使用 Claude Code 就不需要再和 Anthropic 單獨簽約。

**建議**：在採購流程中，先確認「API 來源是直連還是雲端服務商」，再確認適用的商業協議版本。這項資訊通常需要技術團隊與採購團隊一起核對。

### 3.2 身分驗證違規的真實風險

我見過一個情境：有人把 Pro 帳號的 OAuth 權杖擷取出來，整合到自建的自動化工具裡，讓整個團隊共用這個權杖存取 Claude。這看起來「很聰明」，但實際上違反了消費者服務條款——OAuth 權杖僅限 Claude Code 與 Claude.ai 使用。

**後果**：Anthropic 有權在不事先通知的情況下停權違規帳號。對 Pro/Max 使用者而言，這代表你會失去訂閱權限與所有對話紀錄。

**正確做法**：團隊使用應該走 Team/Enterprise 方案，以 API 金鑰接入。個人帳號就留在個人情境使用。

### 3.3 敏感產業部署前的檢查清單

如果你身處醫療或金融產業，部署 Claude Code 前需要逐項確認：

```markdown
## Claude Code 合規資訊摘要（可寄給公司合規團隊）

**服務提供商**: Anthropic PBC
**授權模式**: 商業服務條款（非開源）
  - Team/Enterprise/API 使用者 → Anthropic 商業條款
  - Free/Pro/Max 使用者 → Anthropic 消費者服務條款
**資料保留**: 支援 Zero Data Retention（需企業帳戶，依組織啟用）
**安全認證**: SOC 2 Type II 等（詳見 trust.anthropic.com）
**漏洞回報**: HackerOne 漏洞賞金計畫
**使用限制**:
  - OAuth 權杖僅限 Claude Code 與 Claude.ai 使用
  - 建置產品需使用 API 金鑰認證
  - 不允許用使用者 Pro/Max 憑證代為路由請求
```

---

## 四、常見問題

**Q: 我是個人開發者，需要關心這些嗎？**

A: 使用條款依然適用，但對你來說最重要的是 OAuth 權杖的使用限制。不要把你的登入憑證用在自建工具或其他專案中，即使技術上可行，也違反消費者服務條款。

**Q: ZDR 要怎麼啟用？**

A: ZDR（Zero Data Retention）是企業級功能，需要聯絡 Anthropic 業務團隊開通。它以組織層級啟用，一般個人帳戶預設不提供。

**Q: 能把 Claude Code 的 OAuth 權杖用在自建工具裡嗎？**

A: 不能。OAuth 權杖僅限 Claude Code 與 Claude.ai 使用，用在其他工具（包括 Agent SDK）中屬於明確的條款違規。建置產品應該使用 API 金鑰。

**Q: 透過 AWS Bedrock 或 Google Vertex 使用，資料還是會送到 Anthropic 嗎？**

A: 會的，Claude Code 的 API 請求最終仍會送到 Anthropic 的服務。但商業條款會以你與雲端服務商簽署的協議為準，而不是直接與 Anthropic 簽署的協議。

**Q: 發現安全漏洞怎麼回報？**

A: 透過 Anthropic 的 [HackerOne](https://hackerone.com/anthropic-vdp) 頁面提交。不要公開揭露漏洞，這樣才能走正規的漏洞懸賞流程，也有機會獲得獎金。

---

## 五、小結

Claude Code 的法律與合規框架可以濃縮成三句話：兩套條款對應兩類使用者，商業協議自動涵蓋無須額外簽約，醫療產業需要 BAA + ZDR 組合。而最容易被忽略的身分驗證限制——OAuth 權杖只能在 Claude Code 與 Claude.ai 裡使用，其他地方一律不行——恰恰是違規風險最高的地方。

---

## 系列導覽

- 目錄：[Claude Code 從入門到上手 · 目錄](/zh-tw/2026/03/12/ai-tools/claude-code-series-index/)
- 上一篇：[精讀官方文件：擴充 Claude Code](/zh-tw/2026/03/03/ai-tools/official-docs/features-overview/)
- 下一篇：[精讀官方文件：Scheduled Tasks - 依排程執行提示詞](/zh-tw/2026/03/27/ai-tools/official-docs/scheduled-tasks/)

---

*本文精讀自 [法律與合規](https://code.claude.com/docs/zh-TW/legal-and-compliance)*

*最後更新：2026-03-31*
