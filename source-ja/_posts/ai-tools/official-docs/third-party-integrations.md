---
title: "公式ドキュメント精読：エンタープライズ導入の概要"
date: 2026-03-06 23:00:00
updated: 2026-03-31 14:30:00
tags:
  - Claude Code
  - MCP とツール連携
categories: [AI ツールシリーズ]
series: claude-code
series_index: 23
description: "Claude Code は、Teams / Enterprise サブスクリプション、AWS Bedrock、Google Vertex AI、Microsoft Foundry への直接接続に加え、企業プロキシや LLM ゲートウェイを組み合わせた多様なエンタープライズ導入方式に対応しています。本記事では、各方式の選定基準、設定方法、トラブルシューティングの実践知を詳しく解説します。"
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/ja/third-party-integrations
---

> hippo：本記事は Claude Code 公式ドキュメント精読シリーズの 1 本です。

---

## 1. この機能は何か

企業のネットワークセキュリティやコンプライアンス要件が厳しい環境では、Claude Code から Anthropic API へ直接接続できないケースがあります。そうした要件に応えるため、Claude Code は 4 つの導入ルートを提供しています。

1. **Teams / Enterprise サブスクリプション**：Anthropic 公式のチーム向けプランで、すぐに利用を開始できます。Teams は 1 シートあたり $150（Premium プラン）で、Enterprise ではさらに SSO（シングルサインオン）、ドメインキャプチャ、ロールベースのアクセス制御、マネージドポリシーが追加されます。
2. **クラウドプロバイダー直接接続**：AWS Bedrock、Google Vertex AI、または Microsoft Foundry 経由で Claude を呼び出し、既存のクラウド請求基盤や IAM（ID・アクセス管理）体系をそのまま活用できます。
3. **企業プロキシ**：`HTTPS_PROXY` を設定してすべてのトラフィックを社内プロキシサーバー経由にし、セキュリティ監査の要件を満たします。
4. **LLM ゲートウェイ**：Claude Code とモデルプロバイダーの間にゲートウェイ層を挟み、認証・レート制限・ログ管理を一元化します。

これら 4 つのルートは排他的なものではなく、クラウドプロバイダー直接接続と企業プロキシ、あるいは LLM ゲートウェイを併用できます。重要なのは、自組織の要件を整理したうえで最適な組み合わせを選ぶことです。

<!-- more -->

---

## 2. 公式チュートリアル精読

### 2.1 5 つの導入方式の比較

公式では、大半の組織に対して **Claude for Teams** または **Claude for Enterprise** の利用を推奨しています。ただし、すでに AWS / GCP / Azure を本格運用している企業であれば、Bedrock / Vertex / Foundry 経由のほうが導入の手間を大きく省けます。下表で各方式を横断比較します。

| 観点 | Claude for Teams | Claude for Enterprise | Anthropic Console | Amazon Bedrock | Google Vertex AI | Microsoft Foundry |
|------|---|---|---|---|---|---|
| 適した用途 | 小規模チームの迅速な立ち上げ | 大企業のコンプライアンス監査 | 個人開発者 | AWS ネイティブ導入 | GCP ネイティブ導入 | Azure ネイティブ導入 |
| 課金方式 | $150 / シート（Premium） | 営業窓口へ問い合わせ | 従量課金 | AWS 従量課金 | GCP 従量課金 | Azure 従量課金 |
| 認証方式 | SSO / メール | SSO / メール | API Key | AWS 認証情報 | GCP 認証情報 | API Key / Entra ID |
| コスト追跡 | 利用状況ダッシュボード | 利用状況ダッシュボード | 利用状況ダッシュボード | AWS Cost Explorer | GCP Billing | Azure Cost Management |
| Web 版 Claude | 含む | 含む | 含まない | 含まない | 含まない | 含まない |
| エンタープライズ機能 | チーム管理、利用量監視 | SSO、マネージドポリシー、コンプライアンス API | なし | IAM、CloudTrail | IAM、Cloud Audit | RBAC、Azure Monitor |

選定の基本方針はシンプルです。**既存のクラウド基盤があるならクラウドプロバイダー経由、なければ Teams / Enterprise を選びます。** ただし、SSO やマネージド権限といった Enterprise 専用機能が必要な場合は、Enterprise が唯一の選択肢となります。Bedrock や Vertex AI では現在これらの機能は提供されていません。

### 2.2 企業プロキシと LLM ゲートウェイの設定

企業プロキシと LLM ゲートウェイは、役割の異なる 2 つのミドルウェア層です。

- **企業プロキシ**（`HTTPS_PROXY`）：ネットワーク層でトラフィックをルーティングし、すべてのアウトバウンド通信をプロキシサーバー経由にします。セキュリティ監視、コンプライアンス監査、ネットワークポリシーの適用に利用されます。
- **LLM ゲートウェイ**（`ANTHROPIC_*_BASE_URL`）：アプリケーション層で認証とルーティングを行います。Claude Code がゲートウェイへリクエストを送信し、ゲートウェイがモデルプロバイダーへ転送します。利用量の一元追跡、カスタムレート制限、認証の統合管理に利用されます。

両者は併用可能であり、トラフィックをまず企業プロキシに通し、その後に LLM ゲートウェイへ流す構成が取れます。

**Bedrock の設定例：**

```bash
# 案 1：Bedrock + 企業プロキシ
export CLAUDE_CODE_USE_BEDROCK=1
export AWS_REGION=us-east-1
export HTTPS_PROXY='https://proxy.example.com:8080'

# 案 2：Bedrock + LLM ゲートウェイ
export CLAUDE_CODE_USE_BEDROCK=1
export ANTHROPIC_BEDROCK_BASE_URL='https://your-llm-gateway.com/bedrock'
export CLAUDE_CODE_SKIP_BEDROCK_AUTH=1  # ゲートウェイ側で認証する場合はローカル AWS 認証をスキップ
```

**Vertex AI の設定例：**

```bash
# Vertex AI + 企業プロキシ
export CLAUDE_CODE_USE_VERTEX=1
export CLOUD_ML_REGION=us-east5
export ANTHROPIC_VERTEX_PROJECT_ID=your-project-id
export HTTPS_PROXY='https://proxy.example.com:8080'
```

**Foundry の設定例：**

```bash
# Foundry + 企業プロキシ
export CLAUDE_CODE_USE_FOUNDRY=1
export ANTHROPIC_FOUNDRY_RESOURCE=your-resource
export ANTHROPIC_FOUNDRY_API_KEY=your-api-key  # または省略して Entra ID を使用
export HTTPS_PROXY='https://proxy.example.com:8080'
```

`CLAUDE_CODE_SKIP_*_AUTH` 系の環境変数は LLM ゲートウェイ利用時のみ使用します。ゲートウェイ側でクラウドプロバイダーの認証を代行する場合にこれを設定し、Claude Code 側のローカル認証ステップをスキップさせます。

**環境変数クイックリファレンス：**

| 変数名 | 説明 | 適用シーン |
|------|------|------|
| `CLAUDE_CODE_USE_BEDROCK` | `1` を設定して Bedrock を有効化 | AWS Bedrock |
| `CLAUDE_CODE_USE_VERTEX` | `1` を設定して Vertex AI を有効化 | Google Vertex AI |
| `CLAUDE_CODE_USE_FOUNDRY` | `1` を設定して Foundry を有効化 | Azure Foundry |
| `HTTPS_PROXY` | 企業の HTTP/HTTPS プロキシアドレス | 全方式共通 |
| `ANTHROPIC_BEDROCK_BASE_URL` | Bedrock 向け LLM ゲートウェイ URL | Bedrock + Gateway |
| `ANTHROPIC_VERTEX_BASE_URL` | Vertex AI 向け LLM ゲートウェイ URL | Vertex + Gateway |
| `ANTHROPIC_FOUNDRY_BASE_URL` | Foundry 向け LLM ゲートウェイ URL | Foundry + Gateway |
| `ANTHROPIC_FOUNDRY_RESOURCE` | Azure Foundry のリソース名 | Foundry 必須 |
| `ANTHROPIC_FOUNDRY_API_KEY` | Foundry の API キー（省略して Entra ID を利用可） | Foundry |
| `CLAUDE_CODE_SKIP_*_AUTH` | クラウドプロバイダー認証をスキップ | Gateway 利用時 |
| `ANTHROPIC_DEFAULT_*_MODEL` | Opus / Sonnet / Haiku のモデルバージョン ID を固定 | クラウドプロバイダー導入 |
| `AWS_REGION` | AWS リージョン | Bedrock 必須 |
| `CLOUD_ML_REGION` | GCP リージョン | Vertex 必須 |
| `ANTHROPIC_VERTEX_PROJECT_ID` | GCP プロジェクト ID | Vertex 必須 |

### 2.3 モデルバージョンの固定とセキュリティポリシー

Bedrock / Vertex / Foundry 経由で導入する場合は、**モデルバージョンを固定することを強く推奨します**。固定しない場合、`sonnet` などのモデルエイリアスが最新バージョンに自動解決されるため、Anthropic が新モデルをリリースした際にクラウドアカウント側でまだ有効化されていないと、そのままエラーになってしまいます。

```bash
# モデルバージョンを固定（新モデル公開時の予期せぬ影響を防止）
export ANTHROPIC_DEFAULT_OPUS_MODEL=your-opus-model-id
export ANTHROPIC_DEFAULT_SONNET_MODEL=your-sonnet-model-id
export ANTHROPIC_DEFAULT_HAIKU_MODEL=your-haiku-model-id
```

これらの環境変数には、Anthropic API のモデル名ではなく、各クラウドプロバイダー側のモデル ID（Bedrock なら Inference Profile ARN、Vertex ならモデルエンドポイント ID）を指定してください。

**Enterprise マネージド権限（Managed Permissions）** は Enterprise プラン専用の機能です。セキュリティチームが管理コンソール上で Claude Code に許可・禁止する操作（特定コマンドの実行禁止やファイルアクセス範囲の制限など）を定義でき、配信されたルールはローカル設定で上書きできません。厳格なセキュリティ監査要件がある企業にとって非常に重要な機能です。

**MCP 連携の推奨運用**：公式では、中央チームが一括で MCP（Model Context Protocol：AI と外部ツールを接続するための標準プロトコル）サーバーを設定し、`.mcp.json` をリポジトリにコミットしておく運用を推奨しています。これにより、チームメンバーはリポジトリを clone するだけで個別設定なしにすぐ利用できます。

---

## 3. hippo の実践経験

> hippo：以下は私が実際に運用する中で踏んだ落とし穴と対処法です。

### 3.1 社内ネットワーク環境でのプロキシ証明書エラー

以前、社内ネットワーク環境で Claude Code + Bedrock を利用した際、Node.js で SSL 証明書エラーが発生しました。原因は、社内プロキシが自己署名 CA 証明書を使用しており、Node.js がデフォルトではそれを信頼しないためです。

解決策として、企業用 CA 証明書バンドルのパスを環境変数で指定します。

```bash
export NODE_EXTRA_CA_CERTS=/path/to/corporate-ca-bundle.pem
```

この環境変数は `.bashrc` や `.zshrc` に追記して永続化しておきましょう。そうしないと、ターミナルを開くたびに毎回 export し直す羽目になります。

### 3.2 Bedrock でリージョンごとのモデルが利用できない

米国以外のリージョンで Bedrock を利用する場合、一部モデルが未提供・未有効化のことがあります。切り分け手順は次のとおりです。

1. まず Claude Code 内で `/status` を実行し、現在有効な認証・プロキシ・URL 設定を確認する
2. デバッグログを有効にしてリクエストの詳細を確認する：`export ANTHROPIC_LOG=debug`
3. 対象リージョンに該当モデルの推論プロファイル（Inference Profile）が存在するか確認する：`aws bedrock list-inference-profiles --region your-region`
4. 見つからない場合は、対応リージョンへ切り替える（通常は `us-east-1` または `us-west-2` が最も可用性が高いです）

### 3.3 導入方式の選定基準

選定時に考えるべきポイントは、突き詰めると次の 3 つだけです。

- **既存のクラウド基盤はあるか？** AWS / GCP / Azure をすでに利用しているなら、対応する Bedrock / Vertex / Foundry を選び、既存の請求体系や IAM を流用することで余計な稟議・承認プロセスを省けます。
- **企業プロキシは必要か？** すべてのアウトバウンド通信をプロキシ経由にする社内規定がある場合にのみ `HTTPS_PROXY` を設定します。要件がなければ不要な構成は入れないのが鉄則です。
- **一元管理は必要か？** 複数チームで共用し、統一的なレート制限や利用量追跡が求められるなら LLM ゲートウェイを導入します。小規模チームであればオーバースペックです。

---

## 4. よくある質問

**Q: 導入方式はどう選べばよいですか？**

A: チーム規模とコンプライアンス要件に応じて以下のように整理できます。
- 5 名以下の小規模チーム → Claude for Teams（すぐに使い始められる）
- SSO やコンプライアンス要件がある中〜大規模組織 → Claude for Enterprise
- すでに AWS / GCP / Azure 基盤がある → 対応するクラウドプロバイダー経由（IAM とコスト管理を流用）
- 利用量の一元追跡やレート制限が必要 → クラウドプロバイダー構成に LLM ゲートウェイを追加

**Q: "on-demand throughput isn't supported" エラーが出た場合はどうすればよいですか？**

A: Bedrock のオンデマンド（on-demand）モードは、すべてのリージョンとモデルでサポートされているわけではありません。対処法は次の 2 つです。
- モデル ARN を直接指定する代わりに、Inference Profile ID を使用する
- オンデマンドに対応しているリージョン（`us-east-1` など）へ切り替える

**Q: ネットワークの許可リスト（ホワイトリスト）にはどのドメインを追加すべきですか？**

アウトバウンド通信に許可リスト制御がある環境では、Claude Code から以下のドメインへのアクセスを許可する必要があります。

| ドメイン | 用途 |
|------|------|
| `api.anthropic.com` | Claude API エンドポイント（直接接続時） |
| `statsig.anthropic.com` | テレメトリおよび機能フラグの送信 |
| `sentry.io` | エラーレポート送信 |

Bedrock / Vertex / Foundry を経由する場合は、対応するクラウドプロバイダーの API ドメインも併せて許可してください。

---

## 5. まとめ

Claude Code のエンタープライズ導入方式は、本質的には 3 つのレイヤーの組み合わせです。**モデルの提供元**（Teams / Enterprise / Bedrock / Vertex / Foundry）、**ネットワーク層**（直接接続 / 企業プロキシ）、**アプリケーション層**（直接接続 / LLM ゲートウェイ）の 3 軸で整理できます。認証・コンプライアンス・コスト管理に関する自組織の要件が明確になれば、あとは最適な組み合わせを選ぶだけです。

クラウドプロバイダー経由で導入する際は、モデルバージョンの固定を忘れないようにしてください。ここが最も踏みやすい落とし穴です。

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：Slack での Claude Code 活用](/ja/2026/03/07/ai-tools/official-docs/slack/)
- 次の記事：[公式ドキュメント精読：トラブルシューティング](/ja/2026/03/05/ai-tools/official-docs/troubleshooting/)

---

*本記事は [エンタープライズ導入の概要 - Claude Code Docs](https://code.claude.com/docs/ja/third-party-integrations) の精読をもとにまとめています*

*最終更新：2026-03-31*
