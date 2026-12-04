---
title: "公式ドキュメント精読：Claude Code ベストプラクティス"
date: 2026-03-24 23:00:00
updated: 2026-03-31 10:00:00
tags:
  - Claude Code
  - ワークフローと入門
categories: [AI ツールシリーズ]
series: claude-code
series_index: 6
description: "Claude Code ベストプラクティス公式ドキュメントの精読記事。Context Window 管理を主軸に、検証駆動開発、環境設定（CLAUDE.md、Skills、Hooks、MCP、Plugins）、セッション管理、非対話モードと並列セッション、そしてよくある失敗パターンを回避するための実践ノウハウを網羅します。"
cover: /img/covers/claude-workflow.webp
source_url: https://code.claude.com/docs/ja/best-practices
---

> hippo：本記事は Claude Code 公式ドキュメント精読シリーズの 1 本です。ベストプラクティスは「暗記すべき必読書」ではなく「リファレンス（早見表）」です。まずは一通り目を通し、困ったときに立ち返って参照する使い方がおすすめです。

---

## 1. ベストプラクティスの核心となる制約

Claude Code は**エージェント型コーディング環境**（Agentic Coding Environment）です。一般的なチャットボットとは異なり、ファイルを読み込み、コマンドを実行し、コードを編集しながら、ユーザーが見守っている間も席を外している間も**自律的に課題を解決**できます。つまり、開発者の役割は「自分でコードを書くこと」から「何を実現したいかを的確に伝え、Claude に任せること」へと変わります。

ただし、すべてのベストプラクティスを貫く重要な制約が 1 つあります。

**Context Window（コンテキストウィンドウ）は最も貴重なリソースです。会話、ファイル読み込み、コマンド出力はすべてトークンを消費し、上限に近づくとパフォーマンスが低下します。**

Context Window には対話履歴のすべて——各メッセージ、Claude が読み込んだファイル、すべてのコマンド出力——が保持されます。コードベースを 1 回探索しただけで数万トークンを消費することも珍しくありません。容量がいっぱいに近づくと、Claude は初期の指示を「忘れ」始め、ミスが増えていきます。ベストプラクティスのほとんどは、突き詰めるとたった一言に集約されます。**Context Window を効率よく使うこと。**

<!-- more -->

---

## 2. Claude に自己検証させる ＋ 実装前に探索する

### 2.1 検証駆動開発

Claude が自らの作業を**自己検証**できる状態（テスト実行、スクリーンショット比較、lint チェックなど）を整えると、成果物の品質が大幅に向上します。逆に検証手段がないと、人間が唯一のフィードバックループになり、ミスを 1 つずつ手作業で指摘し続ける羽目になります。

| 戦略 | 改善前 | 改善後 |
|------|--------|--------|
| **検証基準を提示する** | 「メールアドレスを検証する関数を実装して」 | 「`validateEmail` 関数を作成して。テスト条件：`test@example.com` は `true`、`invalid` は `false` を返すこと。実装後にテストを実行して確認して」 |
| **UI を視覚的に検証する** | 「ダッシュボードをもっと見やすくして」 | 「[デザインカンプのスクリーンショットを貼付] このデザインを実装して。完了後にスクリーンショットを比較し、差分を洗い出して修正して」 |
| **根本原因を解決する** | 「ビルドが失敗した」 | 「ビルドが失敗しました。エラー：[エラーログを貼付]。エラーを単に抑制するのではなく根本原因を特定して修正し、ビルド成功まで検証して」 |

**検証手段の選び方**：

| 検証手段 | 適したシーン | 具体例 |
|----------|--------------|--------|
| テストスイート | 機能開発、バグ修正 | `npm test`、`pytest` |
| Linter | コーディング規約チェック | `eslint`、`prettier --check` |
| 型チェック | 静的型付け言語 | `tsc --noEmit` |
| スクリーンショット比較 | UI 開発 | 自動スクリーンショットとデザインカンプの比較 |
| シェルコマンド | 汎用的な検証 | `grep`、`diff`、`curl` |

### 2.2 4 段階ワークフロー

いきなり Claude にコードを書かせると、「見当違いの問題を解決するコード」ができあがりがちです。公式では次の 4 段階のワークフローが推奨されています。

| 段階 | アクション | 説明 |
|------|------------|------|
| 1. 探索 | Claude にまずコードベースを把握させる | 関連ファイルを読み込み、既存の設計パターンを理解する |
| 2. 計画 | 実装方針を立てる | Plan Mode（`Shift+Tab`）を使い、計画と実行を分離する |
| 3. 実装 | 計画に沿ってコーディングする | 変更を実装に落とし込む |
| 4. 検証 | テストを実行して確認する | 変更内容が正しく動作することを担保する |

> hippo：私が最もよく使うテクニックは「まず計画を話してもらう」ことです。いきなり手を動かさせず、先にどう進めるかを説明してもらい、合意してから実装に入ることで、大きな手戻りを防げます。

---

## 3. プロンプトのコツとコンテキストの渡し方

Claude は意図を推測できますが、読心術が使えるわけではありません。対象ファイルを明示し、制約条件を伝え、既存の実装パターンを指し示すだけで、出力の精度は劇的に変わります。

### 3.1 プロンプト改善ビフォー・アフター

| 戦略 | 改善前 | 改善後 |
|------|--------|--------|
| **スコープを限定する** | 「`foo.py` にテストを追加して」 | 「`foo.py` のテストを書いて。ユーザーがログアウト済みのエッジケースをカバーし、モックは使わないで」 |
| **参照元を指し示す** | 「なぜこの API はこんなに奇妙な設計なの？」 | 「`ExecutionFactory` の git 履歴を調べて、この API がどのような経緯で今の形になったのか要約して」 |
| **既存パターンを参照させる** | 「カレンダーウィジェットを追加して」 | 「トップページにある `HotDogWidget.php` の実装を確認し、同じパターンでカレンダーウィジェットを作って」 |
| **症状を具体的に伝える** | 「ログインエラーを直して」 | 「セッションタイムアウト後にログインが失敗する。`src/auth/` のトークンリフレッシュ処理を確認し、まず失敗するテストを書いてから修正して」 |

### 3.2 豊富なコンテキストを渡す方法

| 方法 | 説明 | 具体例 |
|------|------|--------|
| `@` でファイル参照 | 指定したファイルを Claude に読み込ませる | `@src/auth/login.py` |
| 画像の貼り付け | デザインカンプやスクリーンショットを直接渡す | ターミナルへコピーまたはドラッグ＆ドロップ |
| URL の提供 | ドキュメントや API リファレンスを参照させる | `/permissions` で対象ドメインを許可 |
| パイプ入力 | ファイル内容や出力をそのまま流し込む | `cat error.log \| claude` |
| Claude 自身に取得させる | Bash や MCP ツールで情報を取得させる | 「Bash を使って xxx を取得して」 |

**あえて曖昧に聞く活用法**：Claude が課題をどう捉えているかを確認したいときは、「このファイルのどこを改善しますか？」といったオープンな問いかけをすると、自分では気づかなかった論点が見つかることがあります。

---

## 4. 環境を設定する

適切な環境設定をしておくと、**すべてのセッション**で Claude Code の生産性が底上げされます。投資対効果（ROI）が最も高いステップです。

### 4.1 CLAUDE.md：永続的なコンテキストの受け皿

`CLAUDE.md` は毎回の会話で自動的に読み込まれる、プロジェクトのルールを Claude に伝えるための中心的な仕組みです。重要な原則は、**Claude がコードから自力で推測できない情報だけを書くこと**です。

```markdown
# Code style
- Use ES modules (import/export) syntax, not CommonJS (require)
- Destructure imports when possible (eg. import { foo } from 'bar')

# Workflow
- Be sure to typecheck when you're done making a series of code changes
- Prefer running single tests, and not the whole test suite, for performance
```

**書くべき内容 vs 書くべきでない内容**：

| 書くべき内容 | 書くべきでない内容 |
|--------------|--------------------|
| Claude が推測できない Bash コマンド | コードを読めばすぐ分かること |
| デフォルトとは異なるコーディング規約 | 言語の一般的な標準規約 |
| テスト実行手順と優先的に使うテストランナー | 詳細な API ドキュメント（リンクに留める） |
| ブランチ命名規則や PR ルールなどのリポジトリ作法 | 頻繁に変わる情報 |
| 開発環境特有のクセ（必須の環境変数など） | ファイルごとのコードベース解説 |

> hippo：`CLAUDE.md` の 1 行 1 行について「これを消したら Claude はミスをするか？」と自問し、そうでないなら迷わず削りましょう。肥大化した `CLAUDE.md` は、本当に重要な指示を埋もれさせてしまいます。私も以前、プロジェクト解説を丸々 1 ページ詰め込んだ結果、かえって指示を聞かなくなった経験があります。

**配置場所とファイルインポート**：

| 配置場所 | スコープ |
|----------|----------|
| `~/.claude/CLAUDE.md` | ユーザー単位（すべてのセッションで有効） |
| `./CLAUDE.md` | プロジェクト単位（Git にコミットしてチームで共有） |
| 親ディレクトリ / サブディレクトリ | Monorepo 対応（サブディレクトリは必要に応じて読み込み） |

`@path/to/import` 構文を使うと、別ファイルをインポートできます。

```markdown
See @README.md for project overview and @package.json for available npm commands.
- Git workflow: @docs/git-instructions.md
- Personal overrides: @~/.claude/my-project-instructions.md
```

### 4.2 Skills：オンデマンド読み込みの知識モジュール

Skills は `CLAUDE.md` と相補的な関係にあります。`CLAUDE.md` が毎回必ず読み込まれるのに対し、Skills は**必要なときだけ（オンデマンドで）読み込まれる**ため、コンテキストを無駄に膨らませません。「特定の場面でのみ必要なドメイン知識」や「再利用可能なワークフロー」に向いています。

```markdown
# .claude/skills/fix-issue/SKILL.md
---
name: fix-issue
description: Fix a GitHub issue
disable-model-invocation: true
---
Analyze and fix the GitHub issue: $ARGUMENTS.
1. Use `gh issue view` to get the issue details
2. Understand the problem described in the issue
3. Search the codebase for relevant files
4. Implement the necessary changes
5. Write and run tests to verify the fix
6. Create a descriptive commit message
7. Push and create a PR
```

| Skill Front Matter フィールド | 説明 |
|-------------------------------|------|
| `name` | Skill の名前 |
| `description` | 説明文（Claude が呼び出しタイミングを判断する材料） |
| `disable-model-invocation` | `true` に設定すると、モデルによる自動呼び出しを防止 |

### 4.3 Subagents：独立したコンテキストで動く調査担当

Subagents は**独立した Context Window** 上で動作します。大規模なコード調査を任せることでメインの会話コンテキストを汚染せずに済むため、コンテキスト管理において最も強力なツールの 1 つです。

```markdown
# .claude/agents/security-reviewer.md
---
name: security-reviewer
description: Reviews code for security vulnerabilities
tools: Read, Grep, Glob, Bash
model: opus
---
You are a senior security engineer. Review code for:
- Injection vulnerabilities (SQL, XSS, command injection)
- Authentication and authorization flaws
- Secrets or credentials in code
- Insecure data handling
Provide specific line references and suggested fixes.
```

| Subagent Front Matter フィールド | 説明 |
|----------------------------------|------|
| `name` | Agent の名前 |
| `description` | どのようなときに使うかの説明 |
| `tools` | 利用可能なツールの一覧 |
| `model` | 使用するモデルの指定（例：`opus`） |

### 4.4 Hooks、MCP サーバー、Plugins と権限管理

**Hooks** を使うと、特定のイベントが発生したタイミングでスクリプトを自動実行できます（例：ファイル編集のたびにスクリーンショット検証を自動実行する）。`.claude/settings.json` で設定し、`/hooks` コマンドで現在の設定内容を確認できます。

**MCP サーバー**（Model Context Protocol：AI と外部ツールを接続するための標準プロトコル）を利用すると、Claude からサードパーティ API やデータベースなどの外部リソースを呼び出せます。

**Plugins** は、あらかじめパッケージ化された機能拡張をそのまま導入できる仕組みです。

**権限の 3 つのモード**：

| 方式 | 説明 | 適したシーン |
|------|------|--------------|
| Auto mode | 分類器がコマンドを審査し、リスクの高い操作だけをブロック | タスクの方向性を信頼でき、確認回数を減らしたい場合 |
| 権限の許可リスト | 特定のツールやコマンドをホワイトリスト登録 | `npm run lint`、`git commit` など |
| サンドボックス | OS レベルの隔離環境で実行 | リスクの高い環境 |

**素早く初期化する**：`/init` を実行すると、Claude がプロジェクトを自動解析して `CLAUDE.md` のドラフトを生成してくれます。新規プロジェクトを始める際の最適な出発点になります。

### 4.5 CLI ツール

外部サービスと連携する際、コンテキスト効率が最も高いのは CLI ツールを活用する方法です。

```bash
# GitHub 連携
brew install gh  # Claude は gh で Issue・PR の作成やコメント取得を行える

# 馴染みのないツールも Claude に自分で学ばせられる
# "Use 'foo-cli-tool --help' to learn about it, then use it to solve A, B, C."
```

---

## 5. セッション管理と自動化の拡張

### 5.1 コンテキストを能動的に管理する

| 操作 | 説明 |
|------|------|
| `/clear` | タスクの切り替わりで Context Window を完全にリセット |
| `/compact <指示>` | 圧縮方針を指定して実行（例：`/compact Focus on the API changes`） |
| `Esc` + `Esc` → Summarize from here | 会話の一部だけを圧縮し、前半のコンテキストを保持 |
| `/btw` | ちょっとした質問用。回答は会話履歴に残らないため、コンテキストを圧迫しない |
| 自動圧縮 | 上限に近づくと Claude が重要な内容を自動的に要約 |

**重要な原則**：同じ問題で Claude を 2 回以上修正しても改善しない場合、コンテキストはすでに失敗した試行錯誤で埋め尽くされています。`/clear` でリセットし、それまでに分かった知見を盛り込んだ新しいプロンプトでやり直しましょう。

**圧縮動作をカスタマイズする**——`CLAUDE.md` に次のように追記できます。

```markdown
When compacting, always preserve the full list of modified files and any test commands
```

### 5.2 Subagents によるコード調査

Claude がコードベースを調査すると大量のファイルを読み込むことになり、そのままコンテキストを消費します。そうした調査は Subagent に任せましょう。

```text
Use subagents to investigate how our authentication system handles token
refresh, and whether we have any existing OAuth utilities I should reuse.
```

Subagent は独立したコンテキストで調査を完了し、要約だけを返してくれるため、メイン会話のコンテキストをクリーンに保てます。

### 5.3 非対話モードと並列セッション

```bash
# 単発クエリ
cat error.log | claude -p "Explain these errors"

# スクリプト連携向けの構造化出力
claude -p "List all API endpoints" --output-format json

# 自動権限モードで一括修正
claude --permission-mode auto -p "fix all lint errors"

# 対話を復元
claude --continue    # 直近の対話を再開
claude --resume      # 最近の対話から選択して再開
```

**マルチセッション並列戦略**：

| 方式 | 説明 |
|------|------|
| デスクトップアプリ | 複数のローカルセッションをそれぞれ独立した worktree で実行 |
| Web 版 | 隔離された VM 上で実行 |
| Writer/Reviewer | 片方のセッションでコードを書き、別セッションでレビュー。新鮮なコンテキストのほうが客観的なレビューになる |
| Agent teams | 複数セッションを自動協調させ、共有タスクとチームリードで進行 |

> hippo：私はブログ記事を書くときにも Writer/Reviewer パターンを使っています。1 つのセッションで執筆し、別のセッションでレビューと採点を行います。レビュー側のセッションには「自分で書いた文章」というバイアスがないため、より率直で的確なフィードバックが得られます。

---

## 6. 失敗パターンの回避と hippo の実践ノウハウ

### 6.1 5 大失敗パターン

| 失敗パターン | 症状 | 対処法 |
|--------------|------|--------|
| **キッチンシンクセッション** | 1 つのセッションに無関係なタスクを詰め込み、コンテキストがノイズだらけになる | 無関係なタスクの間で `/clear` を実行する |
| **繰り返しの修正** | 2 回修正してもなお誤る状態で、失敗の履歴がコンテキストを汚染している | 2 回修正してダメなら即 `/clear` し、より的確な初期プロンプトでやり直す |
| **肥大化した CLAUDE.md** | ルールが多すぎて、Claude が半分ほど無視してしまう | 容赦なく削る。すでに正しくできていることは書かない |
| **信頼と検証のギャップ** | 一見正しそうに見えるが、エッジケースで破綻している | 常に検証手段（テスト、スクリプト、スクリーンショット）を用意する |
| **果てしない探索** | 範囲を限定せず「調査して」と指示し、Claude が数百ファイルを読み込んでしまう | 調査範囲を狭く絞るか、Subagent に任せる |

### 6.2 hippo が踏んだ落とし穴

> hippo：以下はすべて実体験に基づく失敗談です。作り話ではありません。

**落とし穴 1：「プロジェクト全体のパフォーマンスを最適化して」と頼んでしまった**

その結果、触らなくてよい箇所まで大量に変更され、一部の最適化では逆に新しいバグが混入してしまいました。

正しいやり方——1 回につき 1 つの関数だけを最適化します。

```text
src/utils/debounce.ts 内の debounce 関数のみ最適化してください。
成功基準：実行時間を 50% 以上短縮し、既存の全テストがパスすること。
```

**落とし穴 2：同じセッション内で何度も修正を繰り返した**

Claude がミスをする → 私が修正を指示する → また別のミスをする → さらに修正する → コンテキストが失敗履歴だらけになる → Claude がますます混乱する、という悪循環に陥りました。

正しいやり方——2 回修正してダメなら即 `/clear` し、それまでに得た学びを織り込んだ新しいプロンプトでやり直します。

**落とし穴 3：CLAUDE.md に情報を詰め込みすぎた**

`CLAUDE.md` に 200 行以上のプロジェクト説明を書き込んだところ、長い文章の中で要点が埋もれてしまい、Claude がかえって指示を守らなくなりました。

正しいやり方——50〜100 行以内に収め、Claude が推測できない情報だけを残します。詳細なドキュメントは直接書き込まず、`@` インポート構文で参照させます。

### 6.3 私が最もよく使うテクニック

| テクニック | 説明 |
|------------|------|
| 「まず計画を話して」 | 先に進め方を説明させ、合意してから実装に入ることで大量の手戻りを防ぐ |
| 「レビュアーになりきって」 | 自身のコードをレビューさせると、1 周目で見落としていた問題がよく見つかる |
| 「なぜこう書いたの？」 | 思考プロセスを尋ねることで判断根拠を理解でき、Claude 自身の振り返りにもなる |
| Subagent での調査 | 大規模なコード調査は Subagent に任せ、メインセッションのコンテキストをクリーンに保つ |
| `/btw` でサクッと質問 | ちょっとした疑問は `/btw` で聞き、会話履歴を汚さない |

---

## まとめ

ベストプラクティスの核心は、**Context Window が最も重要なリソースである**と理解することです。この制約を軸に、次の 5 点を意識しましょう。

1. **検証手段を用意する**：テスト、lint、スクリーンショットなど、Claude が自己検証できる仕組みを整える
2. **段階的に進める**：探索 → 計画 → 実装 → 検証
3. **環境を整える**：`CLAUDE.md` は簡潔に保ち、Skills はオンデマンド読み込み、Hooks で自動化、Subagent で調査を分離する
4. **セッションを能動的に管理する**：こまめに `/clear` し、`/compact` や `/btw` でコンテキスト消費を抑える
5. **失敗パターンを避ける**：キッチンシンクセッション、繰り返しの修正、肥大化した設定——兆候に気づいたらすぐに立て直す

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：Claude Code の動作原理](/ja/2026/03/25/ai-tools/official-docs/how-claude-code-works/)
- 次の記事：[公式ドキュメント精読：一般的なワークフロー](/ja/2026/03/25/ai-tools/official-docs/common-workflows/)

---

*本記事は [Best Practices for Claude Code](https://code.claude.com/docs/ja/best-practices) の精読をもとにまとめています*

*最終更新：2026-03-31*
