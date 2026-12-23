---
title: "Google Antigravity (AGY) vs Claude Code 実践選定とデュアルツール併用ガイド"
emoji: "✨"
type: "tech"
topics: ["antigravity", "claudecode", "devops", "productivity", "ai"]
published: true
---

:::message
この記事は筆者の技術ブログ [Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/?utm_source=zenn&utm_medium=syndication) の日本語版クロスポストです。
:::

![](https://hippo0913.com/img/antigravity/agy-vs-claude-code-cover.webp)

当サイトには現在、ほぼ同規模の実践連載が 2 本あります。1 本は全 43 回を書き終えた **Claude Code**（入門精読＋実務の落とし穴）、もう 1 本は全 21 回の **Google Antigravity（略称 AGY）**（公式モジュール解説＋ローカルエンジニアリング実践）です。どちらのツールも実務リポジトリで長期間メイン環境として使い込んできたからこそ、読者から最も多く寄せられる質問も「どうやってインストールするのか」から、より現実的な次の問いへと変わりました。

> **Google Antigravity と Claude Code は結局どちらを選ぶべきか？すでに片方を構築済みだが、乗り換える価値はあるのか、それとも両方併用すべきか？**

本記事では、公式プロモーションの受け売りや「どちらが圧勝か」といった表面的な論争は行いません。**日々のコーディング、プロジェクト推進、長時間の自動実行**という実体験に基づき、次の 3 点を明確に整理します。

1. **8 つのコアエンジニアリング軸での徹底実測比較**（宣伝文句に隠れがちな基盤設計の違いを可視化）
2. **選定デシジョンツリー**（どんな場面で AGY が快適か、どんな場面で Claude Code が安定するか、いつ併用が最も高いリターンを生むか）
3. **単一リポジトリでの競合ゼロ共存アーキテクチャ**（`AGENTS.md` + `CLAUDE.md`、Skills、MCP、Hooks を単一情報源へ集約し、二重管理による設定ドリフトを防ぐ方法）

---

## 1. 8 つのコアエンジニアリング軸での徹底比較

両ツールは一見すると非常によく似ています。どちらもターミナル CLI を備え、MCP に対応し、Rules / Skills / Hooks やマルチ Agent をサポートしています。しかし、マルチリポジトリ運用、CI 自動化、長コンテキストのタスクへ数週間投入してみると、基盤となる設計思想の分岐がはっきりと表れます。

| 比較軸 | Google Antigravity (AGY) | Claude Code | 実運用での体感差 |
| :--- | :--- | :--- | :--- |
| **製品形態とエントリポイント** | 4 エントリ一体型：`agy` CLI + Antigravity 2.0 デスクトップ版 + 独立 IDE + Python SDK が同一設定を共有 | `claude` CLI を軸に、VS Code / JetBrains 拡張、Desktop、Web、Remote Control を展開 | AGY はデスクトップ版でのマルチセッション並列監視や内蔵 IDE との統合度が高い。Claude Code は純粋なターミナルの軽快さとエコシステム拡張の広さで成熟している |
| **ルール検出と予算制御** | `AGENTS.md` / `GEMINI.md` と `.agents/rules/` に対応。単一ファイル上限 **24 KB**、明示的な **20,000 Token 予算とフォールバック機構** を搭載 | `CLAUDE.md`（グローバル／プロジェクト／サブディレクトリ）+ `.claude/rules/` が中心。`@path` 参照と自動メモリに対応 | AGY は「ルール肥大化によるコンテキスト圧迫」への明確なガードレールを持つ。Claude Code は記述の自由度が高い一方、ルールが太ると注意力が散漫になりやすい |
| **Skills とコマンド読み込み** | `SKILL.md` に完全な YAML frontmatter を強制（`name` 欠落時は破棄）、標準でオンデマンドの段階的開示に対応 | `.claude/skills/` と `.claude/commands/` に対応。frontmatter なしの記述も許容し、コミュニティ製スキルが豊富 | Claude Code は導入時の許容度が高い。AGY は検証が厳格なぶん、チームでトリガー説明をきちんと整備する習慣がつく |
| **Hooks によるインターセプトと書き換え** | `hooks.json` で `PreToolUse` / `PostToolUse` / `Stop` などのイベントに対応。**`overwrite` によるツール引数の直接書き換え** や `continuationActive` による無限ループ防止を搭載 | `settings.json` でコマンドフックを定義し、終了コードと JSON 出力によってブロック、コンテキスト注入、終了時検証を行う | AGY は安全フラグの自動付与など引数のインプレース書き換えが便利。Claude Code はフック契約がシンプルで、コミュニティのテンプレートが最も豊富 |
| **マルチ Agent オーケストレーション** | 3 段階の階層構成：`Subagents`（軽量委譲）+ `/swarm`（共有ボードによる多役割協調）+ `run_workflow`（Python オーケストレーションスクリプト）。`inherit` / `branch` / `share` のワークスペース分離に対応 | 組み込み `Agent` / カスタム `.claude/agents/` サブエージェント。`isolation: "worktree"` 分離とバックグラウンド実行に対応 | 通常の並列分割はどちらも強力。**コードベースのオーケストレーション**（ファンアウト／集約／多段パイプライン）では AGY の `run_workflow` と `/swarm` が明確に優位 |
| **スケジュール実行とバックグラウンド自動化** | 組み込み `/schedule`（ワンショットタイマー + Cron）と `sidecar.json` 常駐サービスに加え、ヘッドレスの `agy -p` を提供 | 組み込み `/loop` と Scheduled Tasks、ヘッドレスの `claude -p`、さらに公式 GitHub Actions / GitLab CI テンプレートを提供 | AGY はセッション内からそのまま非同期待機や Sidecar を組み込みやすい。Claude Code は CI/CD 公式統合テンプレートがすぐ実戦投入できる |
| **セキュリティサンドボックスと権限エンジン** | `Deny > Ask > Allow` ルールツリー + ネイティブ OS ターミナルサンドボックス（デフォルトでネットワークとワークスペース外の読み書きを隔離し、単一コマンドごとに必要に応じて `BypassSandbox`） | 細粒度の許可／拒否リスト + 多段階権限モード（Default / Plan / AcceptEdits / Bypass）+ サンドボックスモード | AGY の「デフォルトはサンドボックスで自動実行し、必要な 1 コマンドだけ昇格する」方式は連続自動化時の承認プロンプトが少ない。Claude Code の権限粒度はチーム監査で直感的に把握しやすい |
| **拡張開発とプログラマブル API** | 公式 `google-antigravity` 非同期 Python SDK。`thoughts` と強い型付けの `tool_calls` をそのままストリーム購読してアサーション可能 | Claude Agent SDK + `claude -p --output-format stream-json` | Agent を社内評価パイプラインやサービス連携へ組み込む場合、AGY の型付き `tool_calls` ストリームはグルーコードを大きく削減できる |

:::message
**「移行」と「選定」は切り分けて考える**：すでに Claude Code / Cursor から AGY への片方向移行を決めている場合、具体的なファイル対応表、ツール名変換の落とし穴、`migrate-agent-settings` の 4 ステップ可逆移行手順は [Python SDK による拡張開発と Claude Code からの完全移行対照](https://hippo0913.com/ja/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/) に網羅しています。本記事では「どう選ぶか」と「どう両方を使いこなすか」に焦点を当てます。
:::

---

## 2. 実践選定デシジョンツリー：いつどちらを使うべきか？

「総合スコアがどちらの方が高いか」で悩むよりも、今週もっとも比重が大きいワークフローの種類で切り分けるのが現実的です。

```mermaid
flowchart LR
    START["コア要件"] --> AGY["並列セッション / Python 制御 / サンドボックス<br/>主力に Antigravity (AGY)"]
    START --> CC["深いリファクタ / 軽快 CLI / 公式 CI<br/>主力に Claude Code"]
    START --> DUAL["相互 Review / クォータ補完<br/>単一リポで併用"]
    START --> TRIAL["迷う場合<br/>同一リポで各 3 日実測"]
```

### 1. Google Antigravity (AGY) を優先して主力にすべき 4 つのシーン

- **長時間の無人エンドツーエンド自動化**：コード修正後のローカルビルド、本番プッシュ、`/schedule` による GitHub Actions の監視、デプロイ後の Chrome DevTools 実機検証までを一気通貫で回したいケースです。AGY のデフォルトターミナルサンドボックスにより、読み取り専用コマンドやローカルビルドの約 90% が確認プロンプトなしで自動実行できるため、画面の前で承認を押し続ける必要がありません。
- **高度なマルチ Agent／パイプラインオーケストレーション**：長文記事を 6 言語へ一括並列翻訳して統一品質ゲートを通したり、`run_workflow` で数十モジュールをファンアウト監査してレポートを集約したりする用途に向いています。
- **複数プロジェクトと複数エントリポイントの同時運用**：Antigravity 2.0 デスクトップ版、Remote Control、独立 IDE がすべて 1 つの `~/.gemini/config/` を共有するため、ターミナルからデスクトップ画面へ切り替えて並列セッションの状態を追う体験が非常にシームレスです。
- **Python による自動評価への組み込み**：`google-antigravity` SDK で `tool_calls` の境界を直接アサーションでき、CLI の標準出力を自前でパースするよりもはるかに堅牢です。

### 2. Claude Code を優先して主力にすべき 4 つのシーン

- **複雑なレガシーコードベースの深い推論と大規模リファクタリング**：数十ファイルにまたがる業務ロジックの読み解き、再現しにくい並行処理バグの特定、大規模なアーキテクチャ刷新において、Claude モデルの境界条件への配慮と変更の慎重さは依然としてトップクラスです。
- **純粋なターミナル主義＋既存のコミュニティ資産**：すでにチームで `CLAUDE.md`、コミュニティ製 Skills、公式の `claude-code-action`（GitHub PR の自動レビュー／修正）が安定稼働しているなら、ツール刷新のために既存パイプラインを壊す理由はありません。
- **きめ細かな対話リズム**：ターミナル上で小さなステップを素早く刻み、Plan Mode で設計を詰めてから実装へ移る開発スタイルには、Claude Code のテンポが抜群に馴染みます。
- **CI/CD へのネイティブ統合**：GitHub Actions、GitLab CI、Slack 連携の公式ドキュメントが充実しており、チーム導入時の摩擦が最小限で済みます。

### 3. 最初から「デュアルツール共存」にした方が得なのはいつか？

日々の開発で AI コーディングへ深く依存するようになると、単一ツールでは必ず 2 つの天井にぶつかります。それが **クォータ／レート制限** と **単一モデル固有の思考の盲点** です。片方を実装の主力に据え、もう片方を独立レビュアー兼クォータのバックアップとして組み合わせる方が、1 つのツールだけを 100 点にチューニングするよりも限界効用は圧倒的に高くなります。

---

## 3. 単一リポジトリでの競合ゼロ共存アーキテクチャ（Single Source of Truth）

デュアルツール運用を始めて 2 週間ほどで挫折するケースの大半は、原因が 1 つに集約されます。**リポジトリ内に `AGENTS.md`、`CLAUDE.md`、`.agents/skills/`、`.claude/skills/`、そして 2 系統の Hooks が並び立ち、片方を更新してもう片方を更新し忘れるうちにルールがどんどん乖離してしまう** のです。

設定ドリフトを防ぐ原則はたった 1 行です。**業務規約と検証スクリプトは 1 つだけ書き（Single Source of Truth）、各ツール専用ディレクトリは薄いアダプター層に徹する。**

```mermaid
flowchart LR
    SSOT["単一情報源<br/>docs/ai-conventions.md"] --> AGY_ADAPT["AGY 適合層<br/>AGENTS.md / .agents/"]
    SSOT --> CC_ADAPT["Claude Code 適合層<br/>CLAUDE.md / .claude/"]
    AGY_ADAPT --> RUNTIME_A["agy CLI / 2.0 / IDE"]
    CC_ADAPT --> RUNTIME_C["claude CLI / VS Code / CI"]
```

### 1. 推奨リポジトリディレクトリ構成

チームリポジトリのルートを以下のように階層化し、共通ロジックをすべてツール非依存のパスに集約します。

```text
your-repo/
├── docs/
│   └── ai-conventions.md          # 単一情報源：アーキテクチャ境界、テストコマンド、コミット規約、禁止事項
├── scripts/
│   └── ai-guard.py                # ツール非依存の検証スクリプト（両プロトコルの stdin JSON に対応）
├── AGENTS.md                      # AGY 向けエントリ（2〜4 KB に収め、コア規約を参照）
├── CLAUDE.md                      # Claude Code 向けエントリ（@docs/ai-conventions.md で読み込み）
├── .agents/
│   ├── rules/                     # AGY のパス glob に応じて発火する細粒度ルール
│   ├── skills/                    # YAML frontmatter を厳密に記述した共有 Skill の正本ディレクトリ
│   └── hooks.json                 # AGY ライフサイクルフック（scripts/ai-guard.py を呼び出し）
└── .claude/
    ├── skills -> ../.agents/skills  # もしくは CI で同期検証し、SKILL.md の二重管理を回避
    └── settings.json              # Claude Code のフックと権限設定（同じく scripts/ai-guard.py を呼び出し）
```

### 2. `AGENTS.md` と `CLAUDE.md` の薄いアダプター記述例

**300 行の規約を両方のファイルへコピー＆ペーストしてはいけません。** 共通の制約はすべて `docs/ai-conventions.md` にまとめ、両ツールのエントリファイルには 15〜30 行程度の差分指示だけを残します。

- **`CLAUDE.md` の例**（Claude Code ネイティブの `@` ファイル展開機能を活用）：

```markdown
# Project Instructions (Claude Code)

@docs/ai-conventions.md

## Claude Code Specific
- コアモジュールを変更する前に Plan Mode へ切り替え、影響範囲をすり合わせる。
- 並列調査や独立したリファクタリングのサブタスクは `isolation: "worktree"` 指定のサブエージェントを優先使用する。
```

- **`AGENTS.md` の例**（AGY の 24 KB 単一ファイル上限とコンテキスト予算の節約原則に準拠）：

```markdown
# Project Instructions (Antigravity)

本プロジェクトのアーキテクチャ制約、テストコマンド、リリース禁止事項は `docs/ai-conventions.md` に一元管理しています。
変更やリリース作業を実行する前に、必ず同ファイルを参照して記載内容に従ってください。

## Antigravity Specific
- ビルドとテストはデフォルトのターミナルサンドボックス内で実行し、ネットワークや認証が必要な単一コマンドのみ権限昇格を申請する。
- 複数ファイルにまたがるファンアウト監査や一括書き換えでは、Subagents または `run_workflow` を優先使用する。
```

:::message alert
**頻出する落とし穴**：`AGENTS.md` や `CLAUDE.md` の中に、特定ツール固有のツール名をハードコードしないでください（例：「必ず `Bash` ツールを呼ぶこと」「必ず `run_command` を使うこと」など）。ルールには **エンジニアリング上の意図と検証コマンド** だけを記述し（例：「コミット前に必ず `pytest tests/unit` を実行して終了コード 0 を確認すること」）、どのツールを呼ぶかは各ランタイムに委ねます。
:::

### 3. Skills の再利用と MCP 遅延読み込みによるコンテキスト圧迫対策

- **Skills は正本を 1 つだけ管理し、より厳格なフォーマットで書く**：AGY では `SKILL.md` に完全な YAML frontmatter（かつ `name` とディレクトリ名の一致、空でない `description`）が必須である一方、Claude Code はこの形式を後方互換でそのまま読み込めます。そのため、**最初から AGY 規約に沿って `SKILL.md` を記述**して `.agents/skills/` に置き、シンボリックリンクまたは同期スクリプトで `.claude/skills/` に公開すれば、1 ソースで両ツールに対応できます。
- **MCP はオンデマンド起動にし、全量常駐を避ける**：どちらのツールでも、十数個の MCP Server が持つ何百ものツール Schema を初回コンテキストに丸ごと流し込むと一気に重くなります。毎日必ず使う汎用 MCP だけをグローバルに 1〜2 個残し、プロジェクト専用の DB／監視／ブラウザ系 MCP はリポジトリ単位の設定または遅延起動プロキシで必要なときだけ立ち上げます（具体的な実装は [MCP 遅延起動プロキシと Chrome セッションタブグループ](https://hippo0913.com/ja/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) を参照してください）。

### 4. 1 本のスクリプトで両ツールの Hooks を受ける「デュアルプロトコル」手法

AGY と Claude Code の Hook はどちらも `stdin` 経由で JSON を受け渡しますが、フィールド名とツール名にわずかな違いがあります（たとえばコマンド実行ツールは片方が `run_command`、もう片方が `Bash` です）。`scripts/ai-guard.py` の入口に 10 行ほどのアダプターを挟むだけで、1 つの品質ゲートロジックから両ツールを統制できます。

```python
import json
import sys

def normalize_hook_event(raw: dict) -> tuple[str, str]:
    """(論理アクション種別, コマンドまたは対象パス) を統一抽出し、AGY と Claude Code の両方に互換対応する。"""
    tool = raw.get("tool_name") or raw.get("tool") or ""
    tool_input = raw.get("tool_input") or raw.get("input") or {}

    if tool in ("run_command", "Bash"):
        cmd = tool_input.get("CommandLine") or tool_input.get("command") or ""
        return "shell", cmd
    if tool in ("edit_file", "write_file", "Edit", "Write", "MultiEdit"):
        target = tool_input.get("Path") or tool_input.get("file_path") or ""
        return "file_write", target
    return "other", ""

if __name__ == "__main__":
    payload = json.load(sys.stdin)
    kind, value = normalize_hook_event(payload)
    # 以降に共通のブロックロジックを記述：例として git push --force や .env 認証情報の直接変更を禁止
    if kind == "shell" and "git push" in value and "--force" in value:
        print("Blocked: force-push is forbidden by project policy.", file=sys.stderr)
        sys.exit(2)
```

このデュアルプロトコル設計は実案件で非常に取り回しが良く、AST レベルのコード検査や読み取り専用データベース防御を含む詳しい実践事例は [プロジェクト単位の .agent/ 分離、デュアルプロトコル Hooks と読み取り専用 DB/Redis プラグイン実践](https://hippo0913.com/ja/2026/11/28/antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp/) で解説しています。

---

## 4. デュアルツール日常併用の高 ROI パターン 3 選

本当の意味で `1 + 1 > 2` を生み出すのは「今日は A、明日は B」と気分で切り替えることではなく、同一のデリバリーパイプライン上で 2 つのツールに異なる役割を割り当てることです。

### パターン 1：クロス Code Review（単一モデルの盲点を潰す）

同じモデルにコードを書かせてそのままセルフレビューさせると、直前の思考の惰性に引きずられて境界条件のバグを見逃しやすくなります。現場で最も手軽かつ効果的な運用は次の通りです。
- **実装担当**（AGY または Claude Code）が独立ブランチ上で実装とユニットテストを完了させる。
- **レビュー担当**（もう一方のツールを読み取り専用モードまたは Review Skill で起動）が `git diff master...HEAD` を直接読み込み、ロジックの抜け漏れ、並行競合、ロールバックリスク、過剰設計を専門的に洗い出す。
- 指摘事項を実装担当へフィードバックして収束・修正する。

このひと手間は 2〜3 分しかかかりませんが、「ユニットテストはすべて通っているのに本番で踏む」タイプの境界不具合を安定して食い止められます。

### パターン 2：長時間パイプラインは AGY、複雑なコア設計とリファクタリングは Claude Code

- **AGY にエンジニアリングのデリバリー工程を任せる**：ローカルビルド → 自動一括書き換え／多言語翻訳 → コミット＆プッシュ → `/schedule` による CI 監視 → Chrome DevTools 実機検証まで。デフォルトサンドボックス＋マルチ Agent 並列実行を活かし、煩雑で時間のかかる工程をフル自動化します。
- **Claude Code に高密度な設計攻略を任せる**：要件が曖昧な段階での設計トレードオフ整理、大規模レガシーモジュールの段階的リファクタリング、コアアルゴリズムやデータ構造の再設計など。

### パターン 3：クォータのピーク分散と障害時のシームレスな引き継ぎ

高頻度で使い込んでいると、単一プラットフォームではどうしてもピーク時のレート制限、モデル容量の揺らぎ、長時間セッションのコンテキスト劣化に遭遇します。第 3 節のとおりリポジトリへ **単一情報源（`docs/ai-conventions.md` + 共有 Skills + デュアルプロトコル Hooks）** を整備しておけば、制限に当たった瞬間に `git status` で作業ツリーの健全性を確認し、もう一方のツールで同じ計画ドキュメントを読み込むだけでプロジェクト規約を説明し直すことなくシームレスに作業を再開できます。

---

## 5. まとめとサイト内おすすめ関連記事

一言で締めくくるなら次の通りです。

- **まず 1 つだけ選んで始めるなら**：**マルチエントリ統合、デフォルトサンドボックスでの長時間稼働、マルチ Agent と Python オーケストレーション**を重視するなら **Google Antigravity (AGY)** から。**純粋なターミナルでの深いリファクタリング、成熟したコミュニティエコシステム、公式 CI テンプレート**を重視するなら **Claude Code** から始めるのが近道です。
- **長期的にヘビーユースするなら**：二者択一にこだわらず、20 分かけてリポジトリを **`docs/ai-conventions.md` 単一情報源＋薄いアダプター＋デュアルプロトコル Hooks** 構成へ整え、両ツールを相互レビュアー兼バックアップのコンビとして運用するのが最もリターンが高くなります。

片方をさらに深く掘り下げたい場合は、目的に合わせて当サイトの体系連載へ直接アクセスしてください。

- **Google Antigravity 本編（全 15 回）**：[Google Antigravity (AGY) 実践ガイド · 目次](https://hippo0913.com/ja/2026/11/28/antigravity/antigravity-series-index/)
- **AGY エンジニアリング実践（全 6 回）**：[Google Antigravity (AGY) エンジニアリング実践 · 目次](https://hippo0913.com/ja/2026/11/28/antigravity/antigravity-advanced-series-index/)
- **AGY 頻出トラブル早見表**：[Google Antigravity (AGY) 実践 FAQ：インストールとログイン、/fork セッション分岐、Browser Extension とマルチセッションの落とし穴早見表](https://hippo0913.com/ja/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- **Claude Code からの片方向移行**：[Python SDK による拡張開発と Claude Code からの完全移行対照](https://hippo0913.com/ja/2026/11/28/antigravity/15-python-sdk-and-claude-code-migration/)
- **デュアルツール SSOT 共通化設計**：[単一規約で両ツールを駆動：AGENTS.md・Skills・MCP 共通化アーキテクチャ](https://hippo0913.com/ja/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)
- **Claude Code 頻出トラブル早見表**：[Claude Code 頻出トラブル FAQ：認証・MCP・Hooks・コンテキスト早見表](https://hippo0913.com/ja/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/)
- **Claude Code 本編（全 32 回）**：[Claude Code 入門ガイド · 目次](https://hippo0913.com/ja/2026/03/12/ai-tools/claude-code-series-index/)
- **Claude Code 実践応用（全 11 回）**：[Claude Code 実践応用 · 目次](https://hippo0913.com/ja/2026/04/07/ai-tools/claude-code-advanced-series-index/)

---

元記事：[Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/?utm_source=zenn&utm_medium=syndication)（7 言語アーカイブ：[hippo0913.com/ja/](https://hippo0913.com/ja/?utm_source=zenn&utm_medium=syndication)）
<!-- zenn-retry: 2026-12-23T02:43:25.056Z -->
