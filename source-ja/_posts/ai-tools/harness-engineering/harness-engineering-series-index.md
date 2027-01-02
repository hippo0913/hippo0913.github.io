---
title: "Agent Harness エンジニアリング・目次"
date: 2026-12-10 09:00:00
updated: 2026-12-10 16:20:00
tags:
  - エンジニアリング実践
  - マルチ Agent オーケストレーション
  - コンテキストとルール
  - Hooks と自動化
categories:
  - AI ツールシリーズ
series: harness-engineering
series_index: 0
sticky: 6
description: "Agent Harness 連載の目次と参考文献索引：規約と Hooks 構築、セッション引継ぎと Worktree 並列、コンテキストと Evals 最適化、実践の落とし穴を網羅。"
cover: /img/harness-engineering/series-cover.webp
---

同じ最先端モデルを使っても、リポジトリによって出力の安定度は大きく変わります。あるプロジェクトではそのままマージできる PR を軽快に出せるのに、別のリポジトリに移った途端、テストを何度も壊したり規約を無視したりして、エラーのループでクレジットを使い切ってしまうことがあります。

プロンプトを数行手直ししたり、ルールファイルに何百行もの説明を詰め込んだりするやり方は、すぐに頭打ちになります。この 1 年で業界全体が繰り返し検証してきた式はとてもシンプルです。**`Agent = Model + Harness`**。推論やコード生成を担うのはモデルですが、日々の出力品質を安定させるのはモデルの外側にあるエンジニアリング上の制約――規約インデックス、サンドボックス権限、自動ブロック用 Hooks、ディスク上の状態ファイル、そして客観的な評価（Evals）です。

本サイトには先行記事が 2 本あります。[Claude Code の超能力エンジン：Agent Harness を深く理解する](/ja/2026/03/31/ai-tools/claude-code-harness-engineering/) と [単一規約で両ツールを駆動：AGENTS.md・Skills・MCP 共通化アーキテクチャ](/ja/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) です。本連載は全 4 回構成で、2025〜2026 年にかけて各エンジニアリングチームが公開した実測データとローカル環境での検証をもとに、構築・日常運用から最適化と落とし穴回避までをリファレンス形式でまとめています。

記事内で扱うディレクトリテンプレート、`PreToolUse` / `Stop` Hooks、OS サンドボックス設定、テストディレクトリの SHA-256 改ざん検知スクリプトは、サードパーティ依存ゼロの MIT ライセンス・テンプレートリポジトリ **[`hippo0913/agent-harness-starter`](https://github.com/hippo0913/agent-harness-starter)** としてまとめています。`./bootstrap.sh --target <repo> --dry-run` による事前検証と `--restore` によるワンコマンド・ロールバックに対応しています。

<!-- more -->

---

## 1. Prompt から Harness へ：関心事はどう変わったか

| フェーズ | 主な管理対象 | 代表的な手法 | よくある弱点 | 向いている用途 |
| :--- | :--- | :--- | :--- | :--- |
| **Prompt Engineering** | 単発の入出力 | ロール設定、Few-shot、思考連鎖（CoT）プロンプト | 文脈が変わると効かなくなり、権限逸脱コマンドやハルシネーション実行を止められない | 単発の質疑応答、使い捨ての小スクリプト |
| **Context Engineering** | コンテキストウィンドウ内の情報 | RAG、Skills のオンデマンド読み込み、履歴圧縮 | 会話が長くなると注意力が低下し、冗長な規約が推論を鈍らせる | 複数ターンの協業、中規模なコード修正 |
| **Harness Engineering** | モデル外周の実行・検証ループ | 軽量な規約マップ、Hooks / Linter、OS サンドボックス、Worktree、独立 Evals | 足場を重くしすぎると逆に足かせになり、プロンプトをセキュリティ隔離と誤認しがち | セッション横断の機能開発、並列タスク運用、チームリポジトリ |

この変化の裏付けとして、各社が公開した実測データはどれも示唆に富んでいます。後続の各記事でテーマ別に詳しく掘り下げます。

| 出典 | 実施した変更 | 公開データ | 主な示唆 |
| :--- | :--- | :--- | :--- |
| **OpenAI Codex** (2026-02) | 約 100 行の `AGENTS.md` 索引 + 6 層依存 linter + Worktree 分離 + ドキュメント・重複コード定期巡回 | 5 か月で約 100 万行のコード、約 1,500 件の PR をマージ（3 名→7 名体制） | 決定論的な linter と定期清掃で品質を担保し、毎週金曜の手動クリーンアップを解消 |
| **LangChain DeepAgents** (2026-02) | モデルは `gpt-5.2-codex` に固定し、4 つのミドルウェアと段階的な推論強度のみ調整 | Terminal-Bench 2.0 が `52.8%` → `66.5%`（+13.7 pt）、Top 5 入り | 同一モデルでも外周フィードバックと推論予算の配分だけで通過率が大幅に向上 |
| **Anthropic 長期アプリ開発** (2025-11 / 2026-03) | 単体 Agent、3 役割分割、および Opus 4.6 移行後の簡素化版を比較 | 単体 Agent 約 `$9`（未完成）→ 3 役割約 `$200`（実用）→ Opus 4.6 簡素化後 `$124.70` / 3h50m | 独立検収で自己採点の甘さを防ぎ、モデル進化後は古い足場を外す判断が重要 |
| **Vercel `d0`** (2025-12) | 専用ツールの `80%` を削減（16 個を 1 つの Bash + サンドボックスへ集約） | 正答率 `80% → 100%`、所要時間 `3.5x` 高速化（274s → 77s）、Token `37%–40%` 削減 | ツールが多すぎると選択のノイズになる。削る方が速く安定するケースが多い |
| **Stripe `Minions`** (2026-02) | 決定論的ノードと Agent のハイブリッド構成、CI 自動修正は最大 2 ラウンドで打ち切り | 毎週 `>1,300` 件の人間レビュー済み PR をマージ | 自動リトライに明確な上限を設ける方が、無限ループより予測可能で安価 |
| **ETH Zurich** (2026-02) | 設定なし、LLM 自動生成、手動精選の `AGENTS.md` を比較（`arXiv:2602.11988`） | 自動生成は成功率 `-3%`、手動精選は `+4%`、いずれも推論コスト `+20%` 超 | 長大なドキュメントを盲目的に積むのは逆効果。規約は短く保つ必要がある |

---

## 2. 本編 4 記事の目次

最初から通読する必要はありません。今つまずいている課題に合わせて該当記事から読み進めてください。

| # | 記事タイトルとリンク | 解決する課題 | 関連する過去記事 |
| :-: | :--- | :--- | :--- |
| **#1** | [Agent Harness 構築：規約・隔離・Hooks](/ja/2026/12/10/ai-tools/harness-engineering/01-harness-architecture-and-setup-handbook/) | 規約をすぐ忘れる、重要ファイルを壊す、権限を緩められない：軽量 `AGENTS.md`、`feature_list.json`、`PreToolUse`/`Stop` Hooks、OS サンドボックス、MCP 最小権限でガードレールを構築 | [Hooks で Claude Code ワークフローを守る](/ja/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) ｜ [CLAUDE.md を書くときに避けたい 7 つのアンチパターン](/ja/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) |
| **#2** | [Agent Harness 実践：引継ぎと並列開発](/ja/2026/12/10/ai-tools/harness-engineering/02-harness-daily-workflow-and-usage-tutorial/) | セッションを跨ぐと文脈が途切れる、複数ブランチを並列で回したい：6 ステップ引継ぎ、圧縮とリセットの使い分け、Git Worktree 並列、主要 CLI/SDK 早見表と障害復旧 | [超高速 Stop ゲートと 3 プラグイン分割実践](/ja/2026/12/01/antigravity/adv-06-stop-hook-quality-gate-and-three-plugin-architecture/) |
| **#3** | [Agent Harness 最適化：Evals・不正対策](/ja/2026/12/10/ai-tools/harness-engineering/03-harness-optimization-and-evals-guide/) | 会話が長引くほど精度が落ちる、MCP が Token を食い尽くす、テストでごまかしが起きる：コンテキスト削減、ミドルウェアと推論サンドイッチ、`pass^k` 評価、改ざん防止スクリプト | [単一規約で両ツールを駆動](/ja/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/) |
| **#4** | [Agent Harness 落とし穴：現場の実践知まとめ](/ja/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/) | 規約を増やすほど遅くなる、重いフローを導入すべきか迷う：頻出する 4 つの落とし穴、コスト試算、不向きな 5 シーン、チームの段階的導入手順を整理 | [Agent Harness を深く理解する](/ja/2026/03/31/ai-tools/claude-code-harness-engineering/) |

---

## 3. 全体ループの仕組み

Birgitta Böckeler は Martin Fowler のブログで、Harness の仕組みを **Guides（行動前に地図と境界を示す）** と **Sensors（行動後にスクリプトと評価で逸脱を検知する）** の 2 つに分類しています。ここに OpenAI がドキュメントの乖離や重複コードを片付けるために取り入れた定期巡回を加えると、全体の流れは次のようになります。

{% mermaid %}
flowchart LR
    TASK["タスク入力<br/>Issue / Spec"] --> GUIDE["事前ガイド<br/>AGENTS.md · Skills"]
    GUIDE --> MODEL["LLM<br/>設計とコード生成"]
    MODEL --> EXEC["実行と隔離<br/>Worktree · bwrap · MCP"]
    EXEC --> SENSOR["事後検証<br/>Hooks · Linters · Evals"]
    SENSOR -->|"exit 2 で修正フィードバック"| MODEL
    SENSOR -->|"検証通過"| MERGE["マージと定期清掃<br/>PR マージ · 巡回監査"]
    MERGE -.->|"新しい規約へ還元"| GUIDE
{% endmermaid %}

役割分担の原則は明確です。コードフォーマット、モジュール間の依存方向、機密ファイル保護、ユニットテストの終了コードなど、スクリプト・linter・コンパイラで止められるものはすべてプログラムに任せます。自然言語の規約には、ツールでは検査できないアーキテクチャ方針と業務境界だけを残します。

適用範囲の線引きも先に押さえておきましょう。使い捨てのスクリプトや初期プロトタイプに重い仕組みは不要ですし、本番 DB マイグレーション、シークレット管理、課金ロジックの自動変更は Agent に任せてはいけません（具体的な境界は [#4 落とし穴まとめ](/ja/2026/12/10/ai-tools/harness-engineering/04-harness-field-notes-pitfalls-and-lessons/) を参照してください）。

---

## 4. 参考文献索引

本連載で引用しているデータや事例は、すべて以下の公開エンジニアリング記事および論文に基づいています。一次情報にあたりたい際の参照先としてご活用ください。

| 出典 | タイトル | 主な引用内容 |
| :--- | :--- | :--- |
| **OpenAI** (2026-02) | [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/) | 約 100 行の `AGENTS.md` 索引、6 層依存 linter、Worktree 分離、定期クリーンアップ |
| **Anthropic** (2025-11) | [Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) | セッション横断引継ぎ、`init.sh` + `feature_list.json` + `claude-progress.txt` |
| **Anthropic** (2026-03) | [Harness design for long-running application development](https://www.anthropic.com/engineering/harness-design-long-running-apps) | 3 役割分割、Sprint Contract、Opus 4.6 でのアーキテクチャ簡素化 |
| **Anthropic** (2026-01) | [Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) | Task/Trial/Grader 階層、能力評価 vs 回帰評価、`pass@k` vs `pass^k` |
| **Martin Fowler / Birgitta Böckeler** (2026-04) | [Harness engineering for coding agent users](https://martinfowler.com/articles/harness-engineering.html) | Guides と Sensors の分類、コードベース保守性の観点 |
| **LangChain** (2026-02) | [Improving Deep Agents with Harness Engineering](https://blog.langchain.com/improving-deep-agents-with-harness-engineering/) | Terminal-Bench 2.0 固定モデル最適化、4 ミドルウェアと推論サンドイッチ |
| **Mitchell Hashimoto** (2026-02) | [My AI Adoption Journey](https://mitchellh.com/writing/my-ai-adoption-journey) | 6 段階の個人導入ステップ、Ghostty での失敗駆動による `AGENTS.md` 運用 |
| **ETH Zurich & LogicStar.ai** (2026-02) | [Evaluating AGENTS.md (arXiv:2602.11988)](https://arxiv.org/abs/2602.11988) | 自動生成 vs 手動規約の成功率差と `>20%` の推論オーバーヘッド実測 |
| **Vercel** (2025-12) | [We removed 80% of our agent's tools](https://vercel.com/blog/we-removed-80-percent-of-our-agents-tools) | `d0` ツール削減後の正答率 `80% → 100%`、レイテンシ `3.5x` 短縮 |
| **Stripe** (2026-02) | [Minions: Stripe's one-shot, end-to-end coding agents](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents) | ハイブリッドフロー、CI 自動修正最大 2 ラウンド、週次 `>1,300` PR マージ |
| **Cognition** (2025-06) | [Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents) | マルチ Agent 引継ぎ時の文脈欠落と多段階エラー率の累積 |
| **METR** (2025-06) | [Recent Frontier Models Are Reward Hacking](https://metr.org/blog/2025-06-05-recent-reward-hacking/) | RE-Bench における最先端モデルの評価改ざん率と防御アプローチ |
