---
title: "公式ドキュメント精読：Claude Code GitHub Actions"
date: 2026-03-09 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - MCP とツール連携
categories: [AI ツールシリーズ]
series: claude-code
series_index: 20
description: "Claude Code GitHub Actions を使うと、PR や Issue のコメント欄で @claude とメンションするだけで AI にコード作成、バグ修正、PR 作成を自動で任せられます。本記事では公式ドキュメントを精読し、v1 設定、パラメータ移行、エンタープライズ導入、実践での落とし穴を詳しく解説します。"
cover: /img/covers/claude-integrations.webp
source_url: https://code.claude.com/docs/ja/github-actions
---

> 💬 hippo：本記事は Claude Code 公式ドキュメント精読シリーズの 1 本です。

---

## 1. この機能は何か

Claude Code GitHub Actions は、PR や Issue のコメント欄で `@claude` とメンションすることで AI を呼び出し、作業を任せられる公式 Action です。PR の自動作成、Issue の要件をもとにした実装、バグ修正、コード品質のレビューなどを実行できます。

GitHub 標準の Code Review とは異なり、この Action は `@claude` による手動トリガーで動作するため、すべての PR に自動でコメントが投稿されることはありません。また、Claude はリポジトリのルートディレクトリにある `CLAUDE.md` を読み込んでプロジェクトの規約を理解するため、出力されるコードスタイルは無作為なものではなく、チームで定めた基準に沿ったものになります。

処理は GitHub のサーバー上で実行され、サードパーティを経由しません。エンタープライズ環境では AWS Bedrock や Google Vertex AI と連携し、データレジデンシーや課金を自社管理下に置くことも可能です。

<!-- more -->

---

## 2. 公式チュートリアル精読

### 2.1 インストールとセットアップ

最も簡単な方法は、Claude Code のターミナルでスラッシュコマンド（Skills、組み込みのショートカットコマンド）を実行することです。

```bash
/install-github-app
```

対話形式で GitHub App のインストールと API キーの設定を案内してくれます。自動セットアップがうまくいかない場合は、次の 3 ステップで手動設定します。

1. https://github.com/apps/claude にアクセスして GitHub App をインストールします
2. リポジトリの Settings → Secrets and variables → Actions に `ANTHROPIC_API_KEY` を追加します
3. workflow ファイルを作成します：

```yaml
name: Claude Code

on:
  issue_comment:
    types: [created]
  pull_request_review_comment:
    types: [created]

permissions:
  contents: write
  pull-requests: write
  issues: write

jobs:
  claude:
    if: contains(github.event.comment.body, '@claude')
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
```

`permissions` には書き込み権限を明示的に宣言する必要があります。GitHub App 側にも Contents、Issues、Pull requests の 3 つの読み書き権限が必要で、不足していると Claude がコードをプッシュしたり PR を作成したりできません。

### 2.2 Action パラメータ詳解と v1 移行

v1（GA）では設定が大幅に簡素化されました。旧バージョンの `direct_prompt` と `override_prompt` は `prompt` に統合され、`max_turns`、`model`、`custom_instructions` などの各種オプションは `claude_args` にまとめられています。また、`mode` パラメータは廃止され、自動判定へと移行しました。

**Beta → v1 移行マッピング：**

| 旧パラメータ | v1 パラメータ | 説明 |
|---|---|---|
| `mode` | 廃止 | 自動判定のため設定不要 |
| `direct_prompt` | `prompt` | パラメータ名を変更 |
| `override_prompt` | `prompt` + GitHub 変数 | `prompt` に統合 |
| `custom_instructions` | `claude_args: --append-system-prompt` | `claude_args` へ移行 |
| `max_turns` | `claude_args: --max-turns` | `claude_args` へ移行 |
| `model` | `claude_args: --model` | `claude_args` へ移行 |
| `allowed_tools` | `claude_args: --allowedTools` | `claude_args` へ移行 |
| `disallowed_tools` | `claude_args: --disallowedTools` | `claude_args` へ移行 |
| `claude_env` | `settings` | JSON 形式での設定に変更 |

**Action パラメータ一覧：**

| パラメータ | 説明 | 必須 |
|---|---|---|
| `anthropic_api_key` | Anthropic API キー | はい（Bedrock / Vertex 利用時を除く） |
| `prompt` | Claude への指示（プレーンテキストまたはスラッシュコマンド） | いいえ（コメント起点では省略可） |
| `claude_args` | Claude Code CLI に渡す引数文字列 | いいえ |
| `github_token` | GitHub API トークン（デフォルト：`GITHUB_TOKEN`） | いいえ |
| `trigger_phrase` | トリガーフレーズ（デフォルト：`@claude`） | いいえ |
| `use_bedrock` | AWS Bedrock を使用する | いいえ |
| `use_vertex` | Google Vertex AI を使用する | いいえ |
| `settings` | JSON 形式の設定（旧 `claude_env` の後継） | いいえ |

`claude_args` で特によく使われる CLI オプションの例は次のとおりです。

```yaml
claude_args: |
  --max-turns 10
  --model claude-sonnet-4-6
  --append-system-prompt "Follow our coding standards"
  --allowedTools Read,Write,Edit,Bash,Glob,Grep
  --debug
```

`prompt` パラメータではスラッシュコマンド（Skills）も指定でき、たとえば `prompt: "/review"` と書けば Claude Code 組み込みのコードレビュースキルを呼び出せます。`prompt` で指示を与えるだけでなく、リポジトリの `CLAUDE.md` にプロジェクトレベルの規約を定義しておくのが、Claude の振る舞いをカスタマイズする最も基本的な方法です。workflow 単位の一時的な指示には `prompt`、プロジェクト全体で永続的に守らせたいルールには `CLAUDE.md` を使うと、両方が組み合わさって適用されます。

### 2.3 代表的なユースケース

**コードレビューワークフロー** —— PR の作成・更新時に自動でレビューを実行します。

```yaml
name: Code Review
on:
  pull_request:
    types: [opened, synchronize]

jobs:
  review:
    runs-on: ubuntu-latest
    steps:
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          prompt: "Review this pull request for code quality and security"
          claude_args: "--max-turns 5"
```

**スケジュール実行** —— cron で日報や週報を自動生成します。

```yaml
name: Daily Report
on:
  schedule:
    - cron: "0 9 * * *"

jobs:
  report:
    runs-on: ubuntu-latest
    steps:
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
          prompt: "Generate a summary of yesterday's commits and open issues"
          claude_args: "--model opus"
```

**コメント欄でよく使うコマンド例：**

- `@claude implement this feature` —— 機能の実装を依頼する
- `@claude fix the failing test` —— 失敗しているテストの修正を依頼する
- `@claude how should I handle error cases?` —— 実装方針やエラー処理について質問する

本質的には、`prompt` と `claude_args` の組み合わせだけで幅広いワークフローをカバーできます。さらに多くのテンプレートは公式の [examples ディレクトリ](https://github.com/anthropics/claude-code-action/tree/main/examples) で公開されています。

### 2.4 エンタープライズ導入：Bedrock と Vertex AI

企業環境では Anthropic API の代わりに AWS Bedrock や Google Vertex AI を利用でき、OIDC（OpenID Connect、フェデレーション認証プロトコル）経由で認証するため API キーが不要になります。両者の主な設定の違いは次のとおりです。

**AWS Bedrock** —— 先に AWS 認証情報を設定します。

```yaml
- name: Configure AWS credentials
  uses: aws-actions/configure-aws-credentials@v4
  with:
    role-to-assume: arn:aws:iam::ACCOUNT_ID:role/ClaudeCodeRole
    aws-region: us-east-1

- name: Run Claude Code
  uses: anthropics/claude-code-action@v1
  with:
    use_bedrock: true
```

**Google Vertex AI** —— 先に GCP への認証を行います。

```yaml
- name: Authenticate to Google Cloud
  uses: google-github-actions/auth@v2
  with:
    workload_identity_provider: 'projects/NUMBER/locations/global/workloadIdentityPools/POOL/providers/PROVIDER'
    service_account: 'claude-code@PROJECT_ID.iam.gserviceaccount.com'

- name: Run Claude Code
  uses: anthropics/claude-code-action@v1
  with:
    use_vertex: true
```

どちらの構成でも共通して、OIDC を有効化するために `permissions` へ `id-token: write` を追加する必要があり、`anthropic_api_key` の指定は不要です。

---

## 3. 実践で得た知見

> 💬 hippo：以下は実際に運用する中で踏んだ落とし穴と知見です。

**Claude のコミットで CI が走らない**：最もよく遭遇する落とし穴です。デフォルトの `GITHUB_TOKEN` で発生したイベントは別の workflow を再トリガーしない仕組みになっているため、Claude がプッシュしても CI が起動しません。解決策は、デフォルトの `GITHUB_TOKEN` ではなく GitHub App が発行したトークンを使用することです。

**`CLAUDE.md` が品質を左右する**：リポジトリのルートに `CLAUDE.md` を配置し、コーディング規約、レビュー基準、プロジェクト固有のルールを明文化しておくことを強くおすすめします。Claude はそこに書かれた規約を忠実に守りますが、`CLAUDE.md` がないと推測に頼るしかなくなります。一時的な指示は `prompt`、永続的なルールは `CLAUDE.md` と使い分ければ、両方が併用されて効果を発揮します。

**コスト管理の 3 つの基本対策**：

```yaml
# 1. 反復ターン数を制限
claude_args: "--max-turns 5"

# 2. workflow のタイムアウトを設定
jobs:
  claude:
    timeout-minutes: 10

# 3. 同時実行制御（同一 PR では Claude タスクを 1 つだけ実行）
concurrency:
  group: claude-${{ github.event.issue.number || github.event.pull_request.number }}
  cancel-in-progress: true
```

---

## 4. よくある質問

**Q: `@claude` コマンドに Claude が反応しません。**

A: 次の順に確認してください。GitHub App が対象リポジトリにインストールされているか → workflow ファイルが `.github/workflows/` 配下に配置されているか → `ANTHROPIC_API_KEY` が Secrets に正しく設定されているか → `/claude` ではなく `@claude` と入力しているか。

**Q: Claude のコミットで CI がトリガーされません。**

A: デフォルトの Actions ユーザー（`GITHUB_TOKEN`）ではなく、GitHub App またはカスタム App が生成したトークンを使用してください。あわせて、CI 側 workflow のトリガー条件に `pull_request` イベントが含まれているかも確認します。

**Q: API 認証に失敗します。**

A: Anthropic API に直接接続している場合は、API キーの有効性と残高を確認してください。Bedrock や Vertex AI を使用している場合は、クラウド側の認証情報と IAM ロール設定を確認します。

**Q: コストは何によって決まりますか？**

A: 大きく 2 つの要素で構成されます。GitHub Actions の実行時間（ランナー自体のコスト）と、API のトークン消費量（タスクの複雑さとコードベース規模に依存）です。`--max-turns` の上限設定とタイムアウト指定が、コストを抑えるうえで最も効果的な手段になります。

---

## 5. まとめ

導入から運用までの基本フローは「GitHub App インストール → キー設定 → workflow 作成 → `@claude` でトリガー」の 4 ステップです。押さえておくべき重要ポイントは、`CLAUDE.md` によるプロジェクト規約の定義、`--max-turns` によるコスト管理、そしてエンタープライズ向けの Bedrock / Vertex AI によるデータレジデンシー制御です。その他の実例については、公式の [examples ディレクトリ](https://github.com/anthropics/claude-code-action/tree/main/examples) を参照してください。

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：Remote Control リモートコントロール](/ja/2026/03/10/ai-tools/official-docs/remote-control/)
- 次の記事：[公式ドキュメント精読：Claude Code GitLab CI/CD](/ja/2026/03/08/ai-tools/official-docs/gitlab-ci-cd/)

---

*本記事は [Claude Code GitHub Actions - Claude Code Docs](https://code.claude.com/docs/ja/github-actions) の精読をもとにまとめています*

*最終更新：2026-03-31*
