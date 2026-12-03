---
title: "公式ドキュメント精読：Claude Code GitLab CI/CD"
date: 2026-03-08 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - MCP とツール連携
categories: [AI ツールシリーズ]
series: claude-code
series_index: 21
description: "GitLab CI/CD に Claude Code を統合し、Issue からの自動 MR 作成やコードの自動修正を実現します。Claude API・AWS Bedrock・Google Vertex AI の 3 種類のバックエンドに対応しており、企業のデータレジデンシー要件に合わせて選択できます。"
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/zh-CN/gitlab-ci-cd
---

> hippo：想像してみてください――Issue 上で `@claude` とメンションするだけで、要件を自動分析し、コードを書き、MR（マージリクエスト）まで作成してくれます。これは SF の話ではなく、GitLab CI/CD と Claude Code が実現する実際の機能です。

---

## 1. この機能は何か

Claude Code を GitLab CI/CD に統合すると、`@claude` メンションをきっかけに AI にコーディングタスクを実行させることができます。全体の流れはシンプルです。Issue や MR 上で `@claude` に要件を伝える → GitLab が CI ジョブをトリガーする → Claude Code が隔離されたコンテナ内でコードを分析して変更を実装する → 自動で MR を作成して結果を提出する、という一連のサイクルで動作します。

主な価値をまとめると次のとおりです。

| 機能 | 説明 |
|---|---|
| 即座に MR を作成 | 要件を記述するだけで、Claude がそのまま完全な MR を生成 |
| 自動実装 | 1 つの指示で Issue を動作するコードに変換 |
| プロジェクト認識 | リポジトリの `CLAUDE.md` を読み込み、既存のコーディング規約に準拠 |
| エンタープライズ対応 | 3 種類のクラウドバックエンドから選択可能で、多様なデータレジデンシー要件に対応 |
| デフォルトで安全 | 隔離コンテナ内で実行され、すべての変更は MR レビューを経由 |

<!-- more -->

---

## 2. 公式チュートリアル精読

### 2.1 動作の仕組み：3 つの中核メカニズム

GitLab CI 上で Claude Code がどのように動作するかを理解するには、次の 3 つのメカニズムを押さえることが重要です。

**イベント駆動オーケストレーション**――GitLab は設定されたトリガー（手動実行、MR イベント、Webhook）を監視します。`@claude` メンションを検知すると、ジョブがスレッドからコメントとコンテキストを収集し、リポジトリからコードを取得したうえで、構造化されたプロンプトを組み立てて Claude に送信します。

**プロバイダーの抽象化**――Claude Code は 3 種類の AI バックエンドをサポートしています。

| プロバイダー | 認証方式 | 適用シーン |
|---|---|---|
| Claude API (SaaS) | API キー | クイックスタート、個人開発や小規模チーム |
| AWS Bedrock | IAM + OIDC（静的キー不要の認証方式） | AWS ユーザー、データレジデンシーのコンプライアンス対応 |
| Google Vertex AI | Workload Identity Federation（GCP ネイティブのキーレス認証） | GCP 環境、エンタープライズのコンプライアンス対応 |

**サンドボックス実行**――すべてのやり取りは制限されたコンテナ内で実行されます。Claude Code はワークスペース範囲に限定した権限で書き込みを制御しており、すべての変更は MR フローを経由しなければメインブランチへマージできません。

### 2.2 クイックセットアップ：5 分で動かす

**ステップ 1**：GitLab プロジェクトに CI/CD 変数を追加します。Settings → CI/CD → Variables を開き、`ANTHROPIC_API_KEY` を追加して、必ず **Mask variable**（マスク）と **Protected**（保護）にチェックを入れます。

**ステップ 2**：`.gitlab-ci.yml` に以下のジョブを追加します。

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

押さえておくべき主要パラメーターは次のとおりです。

| パラメーター | 説明 |
|---|---|
| `-p` | インラインプロンプト。`AI_FLOW_INPUT` を通じて Webhook/API 経由でユーザー指示を受け取る |
| `--permission-mode acceptEdits` | 確認プロンプトなしで Claude によるファイル自動編集を許可 |
| `--allowedTools` | ツールの許可リスト。`mcp__gitlab` により Claude が GitLab API を操作可能になる |
| `--debug` | 詳細なログを出力。トラブルシューティングに必須 |
| `AI_FLOW_INPUT` | Webhook 経由で渡されるユーザー指示テキスト |
| `AI_FLOW_CONTEXT` | トリガー元のコンテキスト（Issue/MR 番号など） |
| `AI_FLOW_EVENT` | イベント種別 |

`/bin/gitlab-mcp-server` は GitLab が提供する MCP サーバー（AI を外部ツールと接続するための標準プロトコル）であり、Claude に GitLab API を操作する能力を与えます。コメントの投稿や MR の作成はすべてこれを経由して行われます。末尾の `|| true` により、万が一 MCP サーバーの起動に失敗しても後続のスクリプト実行が継続されます。

### 2.3 エンタープライズ導入：AWS Bedrock と Google Vertex AI

エンタープライズ環境では、Anthropic を経由せずに自社クラウド基盤上で Claude Code を完結して運用できます。どちらの方式にも共通する特徴は、**静的キーを使わない**点です。いずれも OIDC 信頼チェーンを通じて一時認証情報を取得します。

**AWS Bedrock** の基本フローは次のとおりです。GitLab CI ジョブに標準付与される JWT トークン（`CI_JOB_JWT_V2`）を使って AWS STS から一時認証情報を取得し、その一時認証情報で Bedrock API を呼び出します。GitLab 側では `AWS_ROLE_TO_ASSUME`（IAM ロールの ARN）と `AWS_REGION`（例：`us-west-2`）の 2 つの変数を設定します。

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

**Google Vertex AI** では、Workload Identity Federation（WIF）を用いて同様のキーレス認証を実現します。GCP 側で GitLab OIDC を信頼する WIF プロバイダーを構成し、サービスアカウントの権限借用（impersonation）を通じてアクセストークンを取得します。GitLab 側では `GCP_WORKLOAD_IDENTITY_PROVIDER`、`GCP_SERVICE_ACCOUNT`、`CLOUD_ML_REGION` の 3 つの変数を設定します。

3 種類のバックエンドにおける CI/CD 変数の比較は次のとおりです。

| 変数 | Claude API | AWS Bedrock | Vertex AI |
|---|---|---|---|
| 認証用変数 | `ANTHROPIC_API_KEY` | `AWS_ROLE_TO_ASSUME` | `GCP_WORKLOAD_IDENTITY_PROVIDER` |
| リージョン変数 | — | `AWS_REGION` | `CLOUD_ML_REGION` |
| 追加変数 | — | — | `GCP_SERVICE_ACCOUNT` |
| マスクの要否 | 必要（API キー） | 不要（OIDC） | 不要（WIF） |

---

## 3. 代表的なユースケースと高度な設定

### 3.1 3 つの代表的なユースケース

**Issue から MR を自動作成**――Issue のコメント欄で次のように指示します。

```text
@claude implement this feature based on the issue description
```

Claude が Issue の内容とコードベースを分析し、新しいブランチ上で変更を実装して、レビュー用の MR を自動で開きます。

**MR ディスカッションでの相談**――MR のディスカッション上で次のように尋ねます。

```text
@claude suggest a concrete approach to cache the results of this API call
```

Claude が具体的な設計案を提案し、必要に応じてコードを追加して MR を更新します。

**迅速なバグ修正**――Issue または MR のコメント欄で次のように依頼します。

```text
@claude fix the TypeError in the user dashboard component
```

Claude がエラー箇所を特定して修正を実装し、既存ブランチを更新するか新しい MR を作成します。

### 3.2 動作のカスタマイズとパフォーマンス最適化

**`CLAUDE.md` が最も重要な投資ポイントです**。リポジトリのルートディレクトリに `CLAUDE.md` を配置し、コーディング規約、プロジェクト固有のルール、セキュリティ要件を明記しておけば、Claude は実行時に自動で読み込み、その内容に従って動作します。

カスタムプロンプトの指定方法は 2 つあります。短い指示をインラインで渡す `-p` と、セキュリティレビュー用チェックリストのような複雑な指示をファイルで渡す `--prompt-file` です。コストを管理したいチームにとっては、`--max-turns`（AI の反復回数の上限）と `--timeout-minutes`（実行時間の上限）が重要なパラメーターになります。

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

よく使うパラメーターと変数の一覧は次のとおりです。

| パラメーター／変数 | 説明 |
|---|---|
| `-p` | インラインのプロンプトテキスト |
| `--prompt-file` | ファイルからプロンプトを読み込む |
| `--max-turns` | Claude 内部の反復回数を制限（コスト制御用） |
| `--timeout-minutes` | 合計実行時間の上限を設定 |
| `GIT_STRATEGY` | Git の取得戦略。`fetch`（差分取得）を推奨 |
| `GITLAB_ACCESS_TOKEN` | 任意設定。`CI_JOB_TOKEN` の代替となるプロジェクトアクセストークン（`api` スコープが必要） |

---

## 4. hippo の実践メモ

> hippo：以下は、実際に運用する中で踏んだ落とし穴と、そこから得たアドバイスです。

### 4.1 踏んだ落とし穴

**`@claude` が反応しない**――最も多い原因は次の 3 つです。パイプライン自体が起動していない（`rules` の `CI_PIPELINE_SOURCE` 条件が一致しているか確認）、API キー変数が正しく参照できていない（マスク設定と「Protected（保護）」自体は競合しませんが、変数が確実に登録されているか確認）、そして `@claude` ではなく `/claude` と入力してしまっている（`/` はスラッシュコマンドであり、メンションのトリガーは `@` です）。

**ジョブからコメント投稿や MR 作成ができない**――`CI_JOB_TOKEN` のデフォルト権限では不足している場合があります。Claude の実行自体は成功しているのに GitLab 側へ書き戻せない場合は、`--allowedTools` に `mcp__gitlab` が含まれているか、またデフォルトのジョブトークンの代わりに `GITLAB_ACCESS_TOKEN` を設定する必要があるかの 2 点を確認してください。

**OIDC 認証エラー**――AWS Bedrock の OIDC 信頼ポリシーで `project_path` の指定を誤っている（たとえばグループ名のプレフィックスを書き忘れている）と、`AssumeRoleWithWebIdentity` は即座に失敗します。しかもエラーメッセージには「not authorized」としか表示されません。まずは AWS CloudTrail で実際に渡された `sub` クレームの値を確認し、信頼ポリシーと突き合わせるのが確実です。

### 4.2 運用上のアドバイス

**まず Claude API で一連の動作を確認してから、エンタープライズ向けバックエンドへ移行しましょう。** API キー方式は設定が最もシンプルです。まずは `@claude` トリガー → CI 実行 → MR 作成という基本パイプラインが問題なく動くことを確認してから、Bedrock や Vertex AI の OIDC 設定に取り掛かるべきです。最初から一度に組もうとすると、エラーが出た際に Claude Code 側の問題なのか OIDC 設定の問題なのか切り分けにくくなります。

**`CLAUDE.md` は最も費用対効果の高い設定です。** パラメーターの微調整に時間をかけるより、プロジェクトのコーディング規約、テスト要件、禁止事項を明確に書いておく方がはるかに効果的です。質の高い `CLAUDE.md` を用意するだけで、Claude の出力品質は「一応動く」レベルから「ほぼそのままマージできる」レベルへと引き上がります。

**MR は必ず人間がレビューしましょう。** Claude が書いたコードが動作するからといって、仕様や設計面まで正しいとは限りません。特にデータベース操作、権限チェック、並行処理に関わるコードは 1 行ずつ丁寧に確認する必要があります。優秀だけれど時折うっかりミスをするインターン生として向き合うくらいがちょうどよい距離感です。

---

## 5. セキュリティとコスト

**セキュリティの 4 原則**：シークレットをリポジトリにコミットしない（CI/CD 変数を使う）、OIDC を優先する（長期の静的キーを保存しない）、ジョブ権限と実行範囲を制限する（タイムアウト設定や同時実行数の制限）、そして人間のコントリビューターと同様に Claude の MR をレビューすることです。

コストは「GitLab Runner の計算時間（Compute minutes）」と「AI API のトークン消費量」の 2 つで構成されます。コストを抑えるための有効な対策は次のとおりです。

| 対策 | 説明 |
|---|---|
| `--max-turns` | 反復回数を制限し、暴走実行を防止 |
| `--timeout-minutes` | 実行時間に厳格な上限を設定 |
| 具体的な `@claude` 指示 | 曖昧な要件による不要なやり取り（ターン数）を削減 |
| 複雑なタスクを小さな Issue に分割 | 1 回あたりのタスクを小さくするほど、トークン消費量を予測・制御しやすい |

ユースケース別のコスト目安は次のとおりです。

| シーン | 推定トークン消費量 | 説明 |
|---|---|---|
| 簡易コードレビュー | 5,000 - 15,000 | 少数のファイルを読み込み、コメントを生成 |
| バグ修正 | 10,000 - 30,000 | 原因箇所の特定 + 修正コードの生成 |
| 機能実装 | 30,000 - 100,000+ | コードベースの規模に依存 |

---

## 6. まとめ

**GitLab CI/CD + Claude Code は、Issue で `@claude` と呼びかけるだけで AI が自動分析・コード実装・MR 作成まで完結させてくれる仕組みです。** 3 種類のクラウドバックエンドに対応し、OIDC によるキーレス認証と MR 必須レビューのガードレールを備えています。まずは最小構成で基本フローを動かし、`CLAUDE.md` を整備しながら段階的に運用を広げていきましょう。

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：Claude Code GitHub Actions](/ja/2026/03/09/ai-tools/official-docs/github-actions/)
- 次の記事：[公式ドキュメント精読：Slack での Claude Code 活用](/ja/2026/03/07/ai-tools/official-docs/slack/)

---

*本記事は [Claude Code GitLab CI/CD 公式ドキュメント](https://code.claude.com/docs/zh-CN/gitlab-ci-cd) の精読をもとにまとめています*

*最終更新：2026-03-31*
