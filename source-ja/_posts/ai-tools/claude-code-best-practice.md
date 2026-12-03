---
title: "Claude Code を使いこなす：私のベストプラクティス総まとめ"
date: 2026-03-12 19:50:00
updated: 2026-03-12 19:48:00
tags:
  - Claude Code
  - ワークフローと入門
categories:
  - AI ツールシリーズ
series: claude-code
series_index: 1
description: "公式ベストプラクティスと現場での落とし穴の経験をもとに整理した Claude Code の活用ガイドです。メンタルモデルから 6 大ツール（CLAUDE.md / Skills / Hooks / Subagents / MCP / Plugins）の本質と判断ツリー、実践的なプロジェクト構成と SOP までを網羅しています。"
cover: /img/covers/claude-workflow.webp
---

> 本記事は、個人ブログを構築する過程で Claude と何度も議論を重ねながら整理した Claude Code の実践メソッドをまとめたものです。公式ベストプラクティスと、現場で実際に踏み抜いた落とし穴の知見を組み合わせています。
> 一度書いて終わりのリファレンスマニュアルではなく、私自身の実践とともに継続的にアップデートしていく成長記録です。

---

## この記事の読み方

| あなたの状況 | 重点的に読む章 |
|---------|---------|
| Claude Code を使い始めたばかり | 第 1 章 → 第 5 章で十分です |
| しばらく使っていて、さらに深く活用したい | 第 4 章（Skills）、第 5 章（Hooks）を重点的に |
| 複雑なプロジェクトを設計したい | 第 6 章 → 第 8 章 |
| 「どのツールを使うべきか」をすぐ引きたい | 第 2 章の判断ツリーへジャンプ |

---

<!-- more -->

## 1. まず正しいメンタルモデルを築く

初めて Claude Code を触る人の多くは、「少し賢いコード補完ツール」として捉えがちです。
しかし、この理解では Claude Code の本来の力を引き出せません。

**正しい理解は、「Claude Code はターミナルの中に常駐する AI 協働パートナーである」ということです。**

Claude Code にできるのは、単にコードを書くことだけではありません。

- プロジェクト全体の構造とロジックを読み解く
- 自らスクリプトを書き、コマンドを実行して結果を確認する
- エラーが起きたら自分でデバッグし、修正する
- 複数のタスク間でコンテキストを引き継ぎながら連携する

したがって、あなたと Claude Code の関係は「質問すれば答えてくれるチャット」ではなく、**「あなたが要件を出し、Claude が実行し、あなたが最終チェック（ゲート管理）を行う」**という協業関係になります。

---

## 2. 6 つのツールの本質と判断ツリー

Claude Code には 6 種類の拡張メカニズムが用意されています。

**最も重要な認識は次の 1 点です。**

> CLAUDE.md と Hooks は**決定論的（Deterministic）**です——毎回必ず実行され、例外はありません。
> Skills と Agents は**確率的（Probabilistic）**です——いつ呼び出すかを Claude 自身の判断に委ねます。
> この違いが、すべてのアーキテクチャ選定を左右します。

| ツール | 本質 | トリガー方式 | 決定論性 |
|------|------|---------|--------|
| **CLAUDE.md** | プロジェクトの永続メモリ | 起動ごとに自動読み込み | ✅ 確定的 |
| **Skills** | オンデマンドで読み込む専用マニュアル | 自動マッチ または `/コマンド` | ⚡ 確率的 |
| **Hooks** | イベント駆動の強制ガードレール | 指定イベントで自動発火 | ✅ 確定的 |
| **Subagents** | 独立したコンテキストを持つ専任ワーカー | メイン agent から派生 | ⚡ 確率的 |
| **MCP** | 外部世界と接続するインターフェース | ツール呼び出し時 | ✅ 確定的 |
| **Plugins** | 上記ツール群の配布パッケージ形式 | インストール後に有効化 | - |

### ツール選定の判断ツリー

新しい要件に直面したら、次の順番で自問してみてください。

```text
这个需求需要 Claude 记住，每次 session 都生效？
    ├── 是 → 写进 CLAUDE.md
    └── 否 ↓

这是一条"必须执行"的强制规则（安全/质量门禁）？
    ├── 是 → 用 Hook（确定性保障）
    └── 否 ↓

这是一个重复执行的流程或操作手册？
    ├── 是，我来决定何时触发 → 手动触发的 Skill（/命令）
    ├── 是，Claude 判断场景自动触发 → 自动触发的 Skill
    └── 否 ↓

这个任务需要独立的上下文，或者要并行执行？
    ├── 是 → Subagent
    └── 否 → 直接在主 session 里做，不需要特殊工具

另外：需要访问外部服务（搜索/Notion/数据库）？→ MCP
     需要跨项目复用一套配置？→ Plugin
```

**早見まとめ：**
- 永続メモリ → CLAUDE.md
- 強制実行 → Hook
- 再利用可能なワークフロー → Skill
- コンテキスト分離 → Subagent
- 外部サービス連携 → MCP

---

## 3. CLAUDE.md：プロジェクトの永続メモリ

Claude Code は起動するたびにプロジェクトルート直下の `CLAUDE.md` を読み込みます。
これはあなたと Claude Code の間の**長期的な取り決め**であり、一度書いておけば毎回自動で効きます。

### 3 層の構成要素

優れた CLAUDE.md は次の 3 層を網羅しています。いずれか 1 つでも欠けると、セッションを始めるたびに手動で Claude を軌道修正する羽目になります。

**第 1 層：マップ**（プロジェクトの全体像を伝える）
```markdown
Hexo 博客，Butterfly 主题，部署在 GitHub Pages。
文章在 source/_posts/，主题配置在 _config.butterfly.yml。
```

**第 2 層：意図**（なぜその設計になっているかを理解させる）
```markdown
所有主题修改必须写在 _config.butterfly.yml 里，
不能直接改 node_modules 里的主题文件，升级主题会覆盖。
```

**第 3 層：運用マニュアル**（具体的な作業手順を示す）
```markdown
本地预览：hexo clean && hexo server
发布：git push（触发 GitHub Actions，执行前必须告知我）
```

### 5 つの標準セクション

```markdown
# 项目名 - Claude 指引

## Critical Rules（必须遵守）
- 所有主题修改写在 _config.butterfly.yml，不要动 node_modules
- git push 前必须等待我确认
- 一次只做一件事，完成并确认后再继续

## 项目概览
- 技术栈：Hexo + Butterfly 主题，部署在 GitHub Pages
- 关键目录：source/_posts/（文章），_config.butterfly.yml（主题配置）
- 数据流：本地写作 → hexo build → GitHub Actions → GitHub Pages

## 工作方式
- 本地预览：hexo clean && hexo server
- 发布：git push
- 新建文章：hexo new "标题"

## Claude 常犯的错误
- 错误：修改 node_modules 里的文件
  正确：所有配置改 _config.butterfly.yml
- 错误：假设文章已发布，直接去验证线上效果
  正确：先本地 hexo server 预览，确认后再 push

## 详细文档（按需读取）
- 写作规范：.claude/docs/writing-style.md（写文章时读取）
- Hexo 约定：.claude/docs/hexo-conventions.md（改配置时读取）
```

### 簡潔に保つ：200 行以内を目安に

研究によると、最先端の LLM であっても指示が 150〜200 項目を超えるとアテンションが一様に低下し始めます。
さらに Claude Code 自身のシステムプロンプトがすでに約 50 項目分のスロットを消費しているため、
私たちが実質的に使える枠は 100〜150 項目程度しかありません。

**CLAUDE.md の 1 行 1 行が、他の行と Claude の注意力を奪い合っています。**

❌ アンチパターン：何でもかんでも詰め込んだ 700 行の CLAUDE.md
✅ 推奨アプローチ：コア規約は 200 行以内に収め、詳細は `.claude/docs/` へ逃がす。CLAUDE.md には「いつどのファイルを読むべきか」だけを書く

### CLAUDE.md のイテレーション方法

CLAUDE.md は最初から完成させるものではなく、日々の運用を通じて継続的に育てていくものです。

**ルールを追加するタイミング：**
Claude が同じ種類のミスを 2 回以上繰り返したら追記します。

**効くルールの書き方：**

❌ 禁止だけ書いて代替案を示さない：
```markdown
永远不要直接调用 generate()
```
この書き方には問題があります。Claude がどうしても生成処理を呼び出す必要がある場面で、どうすればよいか分からず立ち往生してしまうからです。

✅ 禁止 ＋ 代替案をセットで書く：
```markdown
不要直接调用 generate()，改用 generate_with_system()，
它会自动注入系统提示，签名相同，直接替换即可。
```

**ルールを Skill へ移すタイミング：**
特定の場面（たとえば「記事を書くとき」など）でしか使わないルールを CLAUDE.md に置くと、無関係なタスクのコンテキストまで汚染してしまいます。そのようなルールは対応する Skill へ切り出しましょう。

**ルールが守られているかを確認する方法：**
Claude の実行プロセスを観察し、ルールに従っていないと気づいたら、闇雲にルールを書き足す前に「表現が曖昧ではないか」「他の大量のルールに埋もれていないか」を確認します。ルールを足すよりも、CLAUDE.md を削ぎ落とすほうが効果が出ることがよくあります。

### CLAUDE.md の 3 つの階層

```text
~/.claude/CLAUDE.md          ← 用户级：跨所有项目生效（个人偏好、工作风格）
项目根目录/CLAUDE.md          ← 项目级：当前项目生效（最常用）
src/CLAUDE.md                ← 子目录级：只在该目录生效（大型单体项目用）
```

優先順位は「サブディレクトリレベル ＞ プロジェクトレベル ＞ ユーザーレベル」です。

---

## 4. Skills：オンデマンドで読み込む専用マニュアル

Skills は Claude Code の中で最も誤用されやすい機能です。
最初から大量の Skills を設計してしまい、メンテナンスコストばかり膨らんで実益が薄いというケースがよくあります。

**正しい使い方は、「まず素の状態で使い、繰り返しが発生してから抽出する」ことです。**

> 公式推奨のワークフロー：最初は Skill なしでタスクを完遂し、
> 自分が何度も同じコンテキストを渡し直したり、同じミスを繰り返し修正したりしている箇所を観察したうえで、
> その知見を Skill として抽出します。

### Skills の 2 つのトリガーモード

```yaml
# 手动触发：你输入 /publish 才执行
---
name: publish
description: 发布博客文章到 GitHub Pages
user-invocable: true
disable-model-invocation: true   # 关键！有副作用的操作禁止自动触发
---

# 自动触发：Claude 判断场景匹配时自动加载
---
name: front-matter-check
description: 当 Claude 写或编辑 source/_posts/ 下的 markdown 文件时，
             自动检查 Front Matter 格式和必填字段是否完整
user-invocable: false
---
```

**`disable-model-invocation: true` について：**
公開・デプロイ・コードの push・データベース書き込みなど、副作用を伴う操作には必ずこのフィールドを設定してください。Claude が独断で「もう公開してよいだろう」と判断して push してしまう事態を防げます。

### description の書き方：具体性が命

`description` には 2 つの役割があります。ユーザーに Skill の機能を説明すること、そして Claude に「いつ自動発火すべきか」を伝えることです。

❌ 曖昧な記述 → JSON や設定ファイルを含むあらゆるファイルで発火してしまう：
```yaml
description: "检查内容质量"
```

✅ 具体的な記述 → ブログ記事の執筆・編集時だけ発火する：
```yaml
description: "当 Claude 写或编辑 source/_posts/ 下的 .md 文件时，
             自动检查 Front Matter 格式和必填字段"
```

❌ 曖昧な記述 → どんなコード変更でも毎回発火してしまう：
```yaml
description: "运行测试"
```

✅ 具体的な記述 → バックエンドの変更時だけ発火する：
```yaml
description: "当 Claude 修改了 backend/ 目录下的文件后，
             运行单元测试并报告结果"
```

**コツ：** `description` の中に「対象ディレクトリ」「ファイル種別」「トリガーとなるアクション」を明記すると、Claude のマッチング精度が劇的に向上します。

### SKILL.md の基本フォーマット

```markdown
---
name: new-post
description: 创建新的博客文章。当用户说"写一篇文章"或"新建文章"时调用。
user-invocable: true
disable-model-invocation: false
---

# 新建文章

## 执行步骤
1. 询问文章标题和主题
2. 列出文章大纲，等待确认
3. 创建文件：`hexo new "标题"`
4. 按大纲写内容
5. 本地预览验证：`hexo server`
6. 等待用户确认后再提交

## Front Matter 模板
---
title: 文章标题
date: YYYY-MM-DD HH:mm:ss
tags: [标签1, 标签2]
categories: [分类]
description: 100字以内摘要
---

## 写作规范
（详细规范见 .claude/docs/writing-style.md）
```

### Skills のファイル構成

```text
.claude/skills/
  new-post/SKILL.md            # 写新文章（手动触发）
  publish/SKILL.md             # 发布（手动触发，禁止自动）
  front-matter-check/SKILL.md  # Front Matter 检查（自动触发）

~/.claude/skills/              # 全局 Skills，跨所有项目生效
  code-review/SKILL.md
```

---

## 5. Hooks：決定論的な品質ガードレール

Hooks は Claude Code の中で見落とされがちですが、最も設定する価値が高い機能です。

**Skills はあくまで「提案」であり、Claude が見落とす可能性があります。一方、Hooks は物理的な防壁であり、100% 確実に実行されます。**

> 検証でも、「`rm -rf` を絶対に実行しないこと」と CLAUDE.md に書いただけでは遵守率は約 70% にとどまります。
> Hook でブロックすれば遵守率は 100% です。安全ルールにおいては、決定論性が確率論性に勝ります。

### Hooks の仕組み

Hooks は Claude Code の操作における重要なタイミングで発火します。全 26 種類のライフサイクルイベントをカバーしており、特によく使うのは次の 3 つです。

- **PreToolUse**：ツール実行前（実行をブロック可能）
- **PostToolUse**：ツール実行後（ログ記録、通知など）
- **Notification**：Claude がユーザーへ通知を行うとき

スクリプトは終了コード（exit code）を通じて結果を返します。

- `exit 0`：正常、そのまま続行
- `exit 2`：**ブロック**。Claude はブロック理由を受け取り、別の手段を検討します
- その他：警告を表示して続行（フィードバックは伝達されます）

### Hook と Skill の使い分け

| シナリオ | Hook を使う | Skill を使う |
|------|---------|---------|
| 安全ルール（絶対に回避させてはならない） | ✅ | ❌ |
| コミット前の強制テスト | ✅ | ❌ |
| 執筆ガイドラインのチェック | ❌ | ✅ |
| リリース手順の定義 | ❌ | ✅（ただし発火ポイントの制御に Hook を併用可） |

### 設定すべき Hook 1：危険コマンドのブロック

`.claude/hooks/block-dangerous.sh`：
```bash
#!/bin/bash
INPUT=$(cat)
COMMAND=$(echo "$INPUT" | jq -r '.tool_input.command // empty')

DANGEROUS_PATTERNS=(
  "rm -rf"
  "git push --force"
  "git push -f"
  "git reset --hard"
  "git clean -fd"
  "DROP TABLE"
)

for pattern in "${DANGEROUS_PATTERNS[@]}"; do
  if echo "$COMMAND" | grep -q "$pattern"; then
    echo "BLOCKED: $COMMAND" >&2
    echo "该命令在危险列表中，已阻止执行。" >&2
    exit 2
  fi
done

exit 0
```

### 設定すべき Hook 2：コミット前の強制テスト

この Hook は「バックエンドのテスト関連コンテキストが長すぎる」という課題を解決します。
テスト手順の詳細は参照用として Skill にまとめつつ、
「コミット前にテストを必ず通す」という強制ルールは Claude の記憶力に頼らず Hook で担保します。

`.claude/settings.json`：
```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/block-dangerous.sh"
        }]
      },
      {
        "matcher": "Bash",
        "hooks": [{
          "type": "command",
          "if": "Bash(git commit *)",
          "command": "npm run test || { echo '测试未通过，禁止提交' >&2; exit 2; }"
        }]
      }
    ]
  }
}
```

**重要な原則：** Hook はファイルを 1 回編集するたびに検査する（block-at-write）のではなく、`git commit` のタイミングでまとめて検査する（block-at-submit）べきです。
途中の思考を頻繁に遮らず、Claude に計画どおり作業を完遂させたうえで、コミットという最終ゲートで一括検証しましょう。

---

## 6. Subagents：コンテキストを分離した専任ワーカー

### 本当に向いているユースケース

- 互いに依存しない複数の独立タスクを並列処理したいとき
- 大量の検索やファイル読み込みを伴うサブタスクで、メインセッションのコンテキストを汚したくないとき
- 単純な探索作業をより高速・安価なモデルに任せたいとき

### 押さえておきたい直感に反する落とし穴

多くの人が、タスクの種類ごとに専用の Subagent を作ってしまいがちです。
たとえば「PythonTests subagent」や「FrontendDev subagent」といった構成です。

**しかし、これは多くの場合逆効果であり、かえって状況を悪化させます。**

> PythonTests subagent を作ってしまうと、メイン agent はテストに関するコンテキストが見えなくなり、
> コード変更が全体に与える影響を俯瞰して推論できなくなります。自分が書いたコードをどう検証すればよいかを知るためだけに、毎回 subagent を呼ばなければならなくなるのです。
> 分業しているつもりで、実際には情報の壁を作ってしまっています。

**より良い設計：**
- テスト手順は Skill に書き、Claude が必要なときに自分で参照できるようにする
- 組み込みの `Task(...)` ツールを使い、サブタスクをいつ派生させるかはメイン agent 自身の判断に委ねる
- 人間が代わりに委譲判断を固定化せず、Claude 自身に判断させる

### カスタム Subagents を作る価値があるのはいつ？

- タスクが完全に独立しており、メイン agent のコンテキストを必要としない場合
  （例：30 ページのドキュメントを並列処理し、各ページの処理が互いに干渉しないケース）
- サブタスクに異なるツール権限を割り当てたい場合
  （例：読み取り専用権限のみを与えたコードレビュー用 agent）
- タスク規模が十分に大きく、専用設定を作るコストに見合う場合

### Subagent のファイルフォーマット

```yaml
# .claude/agents/doc-processor.md
---
name: doc-processor
description: 处理单个文档页面，转换为博客文章格式。
             当需要批量处理多个 URL 时由主 agent 调用。
tools: Read, Write, Bash
model: haiku     # 简单任务用便宜的模型
---

你是文档处理专员。给你一个 URL，你需要：
1. 获取页面内容
2. 转换为 Hexo 博客文章格式
3. 添加正确的 Front Matter
4. 保存到 source/_posts/claude-code-docs/ 目录
5. 返回：文件路径 + 文章标题 + 是否成功
```

---

## 7. MCP：外部世界とつながるインターフェース

MCP（Model Context Protocol）は、Claude Code を外部サービスへ接続するための標準インターフェースです。

### MCP が本当に必要なのはいつ？

Claude Code から外部システムへアクセスする必要があるときだけ導入しましょう。
大半の個人プロジェクトでは、組み込みツール（ファイルの読み書き、コマンド実行、組み込みの `WebSearch` / `WebFetch`）だけで十分に事足ります。

| 用途 | 対応する MCP |
|------|---------|
| ブラウザのデバッグ・スクリーンショット | Chrome DevTools MCP / Playwright MCP |
| Notion の読み書き | Notion MCP |
| データベースへのアクセス | 各種データベース MCP（PostgreSQL / MySQL など） |
| 最新ライブラリドキュメントの検索 | Context7 MCP |

### 設定方法

プロジェクトレベルの MCP はプロジェクトルート直下の `.mcp.json` に統一して記述します（ユーザーレベルは `~/.claude.json` に記述し、`.claude/settings.json` には書きません）。

```json
// .mcp.json
{
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp"]
    }
  }
}
```

CLI コマンドで直接登録することもできます：`claude mcp add context7 -- npx -y @upstash/context7-mcp`。

---

## 8. Plugins：複数プロジェクトで再利用するパッケージ形式

Plugins は、Skills・Hooks・MCP を 1 つにまとめて、複数プロジェクト間でのインストールや共有をしやすくするパッケージ形式です。

**Plugins が必要になるケース：**
- 同じ設定セットを複数のプロジェクトで再利用したいとき
- 自分のワークフローをチームやコミュニティに共有したいとき

個人プロジェクトであれば、最初から気にする必要はありません。まずは Skills と Hooks を使いこなすことに集中しましょう。

---

## 9. タスク管理：TASKS.md

### 記述の粒度：実装方法ではなく「ゴール」だけを書く

❌ NG 例（実装手段を指定してしまっている）：
```text
用 Python requests 库抓取网页，解析 HTML，提取正文，保存为 md 文件
```

✅ 良い例（ゴール ＋ 制約 ＋ 受け入れ条件を明記する）：
```text
目标：把 Claude Code 官方文档所有页面转成博客文章
约束：每次只处理一个页面，进度要持久化保存，避免上下文过长
验收：每篇文章有正确的 Front Matter，hexo server 能正常预览
```

どの言語やライブラリを使い、どう実装するかは Claude Code 自身の判断に任せます。

### TASKS.md のフォーマット

```markdown
# 任务列表

## Session: claude-code-docs
> 把 Claude Code 官方文档整理成博客系列文章

### Task 1: 获取所有文档页面 URL
- 状态: ✅ 完成
- 产出: state/session-claude-code-docs/task1-output.md
- 目标: 从官方文档索引页提取所有子页面的 URL 列表
- 验收: urls.txt 包含所有页面链接，格式正确

### Task 2: 逐页转换为博客文章
- 状态: 🔄 进行中
- 依赖: Task 1
- 目标: 每个 URL 对应生成一篇 Hexo 博客文章
- 约束: 每次只处理一个页面，进度持久化
- 回溯策略: guided
- 验收: 通过 /front-matter-check skill 验证

--- milestone: 文档抓取完成 → 更新系列大纲，等待确认 ---

### Task 3: 生成系列大纲文章
- 状态: ⏳ 待执行
- 依赖: Task 2
- 目标: 创建一篇索引文章，包含所有已发布文章的链接和简介
- 验收: 所有链接可以正常跳转

--- milestone: 全部完成 → 执行 /publish，等待确认 ---
```

### タスク完了の判定ルール

- **通常タスク**：Claude Code が自動で受け入れ検証を行って次へ進む（人間の作業を中断しない）
- **マイルストーンノード**：一時停止して成果物を提示し、あなたの確認を得てから先へ進む

### タスク状態マーカー

| マーカー | 意味 |
|------|------|
| `⏳ 未着手` | まだ開始していない |
| `🔄 進行中` | Claude Code が実行中 |
| `✅ 完了` | 正常に完了 |
| `❌ 失敗` | 実行に失敗し、対処が必要 |
| `⏸ 一時停止` | 人間の介入待ち |

---

## 10. 状態管理：2 層構造

```text
state/
  session-项目名/
    manifest.json       ← 轻量：各任务状态、产出路径、关键参数
    task1-output.md     ← 重量：task1 完整输出，按需读取
    task2-output.md     ← task2 读取 task1-output.md 获取上下文
```

Claude Code は起動時に軽量な `manifest.json` だけを読み込み、
原因調査やバックトラックが必要になったときだけ該当する `taskN-output.md` を参照します。

**manifest.json の記述例：**
```json
{
  "session": "claude-code-docs",
  "tasks": {
    "task1": {
      "status": "completed",
      "output_file": "state/session-claude-code-docs/task1-output.md",
      "key_params": { "total_urls": 32, "urls_file": "scripts/urls.txt" }
    },
    "task2": {
      "status": "in_progress",
      "processed": 10,
      "total": 32
    }
  }
}
```

---

## 11. 自動バックトラック：Pipeline を自己修復させる

### 3 種類のバックトラック戦略

```yaml
回溯策略: full      # 全自动，无限回溯直到成功（简单独立任务）
回溯策略: guided    # 半自动，每次回溯前确认（推荐，复杂项目）
回溯策略: manual    # 手动，失败就停下来等你决定
```

### guided モードの典型的な流れ

```text
前端（task3）运行，调用后端 API 失败
    ↓
Claude Code 分析错误
    ↓
报告："判断是后端字段类型问题（task2），
       打算修改 backend/models.py，是否继续？[y/n]"
    ↓
你确认
    ↓
task2 自动修复 → 重新测试通过 → task3 继续执行 → 成功
```

### 2 つの安全原則

- **最大バックトラック深度：2 階層**。2 階層を超えて遡る必要がある場合は根本原因が不透明なサインなので、一時停止して人間の介入を待ちます
- **修正後のドリフト検知**：自動修正を行うたびに、どのファイルをなぜ変更したのか、他のタスクへ影響がないかを Claude Code から報告させます

---

## 12. ログシステム：Session 単位で整理する

```text
logs/
  sessions/
    session-claude-code-docs.md    ← 该系列所有任务的日志（含回溯记录）
    session-fullstack-project.md
  standalone/
    2026-03-11-fix-login-bug.md    ← 一次性独立任务
```

### 各タスクのログ構造

```markdown
## Task2: 后端 API 开发

### 📋 计划
- 基于 task1 的 schema，生成 CRUD 接口
- 步骤：读取 schema → 生成接口 → 写测试 → 验证

### ⚙️ 执行记录
- [10:23] 读取 task1-output.md ✅
- [10:25] 运行测试，3 个失败
- [10:26] 修复 bug：字段类型不匹配（int → string）
- [10:27] 测试全部通过 ✅

### ✅ 结果摘要
- 产出：backend/main.py, backend/test_api.py
- 传递给下个任务：API_BASE_URL=http://localhost:8000
```

---

## 13. コンテキスト管理：溢れる前に能動的に管理する

### セッションを再起動すべきサイン

コンテキストが満杯になるまで放置してはいけません。次のような兆候が出たら、再起動のタイミングです。

- Claude がすでに済ませた作業を繰り返したり、前の回答と矛盾し始めたりする
- CLAUDE.md に書いたルールを無視するようになる
- `/context` の使用率が **60〜70%** を超える（90% 以上になるまで待たない）
- 1 つの機能モジュールを完了し、次のモジュールへ移ろうとしている

### 3 つの再起動戦略

**`/compact`（なるべく避ける）**
コンテキストを自動で圧縮しますが、何が削られたかが不透明で、重要な細部が欠落するリスクがあります。

**`/clear` ＋ 変更差分の再同期（シンプルな再起動）**
コンテキストをクリアしたあと、Claude に `git status` / `git diff` に現れるファイルを読ませて素早くコンテキストを復元します（ワンコマンドで実行できるカスタム `/catchup` Skill を作っておくのも便利です）。
タスクが比較的シンプルで、変更対象が少数のファイルに収まっている場合に適しています。

**ドキュメント化してから再起動（複雑なタスク向け）**
現在の計画と進捗を Claude に `.md` ファイルへ書き出させ、`/clear` 後の新しいセッションでそのファイルを読み込んで作業を再開します。
これこそ、前章までで `TASKS.md` ＋ `state/` を設計した理由です。
`manifest.json` が軽量な「進捗ファイル」として機能するため、新しいセッションは `CLAUDE.md` ＋ `TASKS.md` ＋ `manifest.json` を読むだけで全体像を復元できます。

---

## 14. プロジェクト構成の全体像

```text
项目根目录/
├── CLAUDE.md                        # ≤200行，核心规则 + 详细文档的索引
├── TASKS.md                         # 当前任务列表
│
├── .mcp.json                        # 项目级 MCP 配置
├── .claude/
│   ├── settings.json                # Hooks 与权限配置
│   ├── hooks/
│   │   └── block-dangerous.sh       # 危险命令拦截（确定性）
│   ├── skills/
│   │   ├── new-post/SKILL.md        # 写文章（手动触发）
│   │   ├── publish/SKILL.md         # 发布（手动触发，禁止自动）
│   │   └── front-matter-check/      # Front Matter 检查（自动触发）
│   │       SKILL.md
│   └── docs/                        # 渐进式披露的详细文档
│       ├── writing-style.md         # 写作风格（写文章时由 CLAUDE.md 引用）
│       └── hexo-conventions.md      # Hexo 约定（改配置时引用）
│
├── state/                           # 任务状态（两层结构）
│   └── session-xxx/
│       ├── manifest.json
│       └── task1-output.md
│
└── logs/                            # 执行日志（按 session 组织）
    ├── sessions/
    └── standalone/
```

---

## 15. 段階的に構築する：最初から完璧を目指さない

**フェーズ 1：今すぐ構築する（今日から用意すべきもの）**
- CLAUDE.md（200 行以内にスリム化）
- `.claude/settings.json` ＋ `block-dangerous.sh` Hook
- TASKS.md（必要に応じてタスクを起票）

**フェーズ 2：しばらく運用してから（繰り返しが見えたら追加）**
- Skills（自分が何度も Claude を直しているポイントを観察して抽出）
- `.claude/docs/` 配下の詳細ドキュメント
- コミット前テスト用の Hook

**フェーズ 3：プロジェクトが複雑化してから（本当に必要になってから導入）**
- Subagents（並列タスクのニーズが出てきたとき）
- MCP（外部サービスへのアクセスが必要になったとき）
- Plugins（複数プロジェクト間で設定を再利用したくなったとき）

---

## 16. 自分用の SOP

**新しいタスクを始めるとき：**

1. CLAUDE.md を更新する必要があるか確認する
2. TASKS.md にタスクを記述する（ゴール ＋ 制約 ＋ 受け入れ条件 ＋ バックトラック戦略）
3. `claude` を起動し、「TASKS.md を読み込んで、最初の未着手タスクから始めてください」と指示する
4. マイルストーンノードで成果物を確認し、承認してから次へ進める
5. タスク完了後にログを振り返り、Claude が犯したミスを CLAUDE.md に反映する

**Claude がミスをしたとき：**

1. 一度きりのミス → その場で直接修正する
2. 繰り返すミス → CLAUDE.md の「Claude がよく犯すミス」セクションへ追記する（禁止 ＋ 代替案）
3. 同種タスクのワークフロー上の問題 → Skill として抽出する

---

## 17. よくある誤解とアンチパターン

| よくある誤解 | 正しいアプローチ |
|------|---------|
| Claude Code 用にスクリプトまで書いて実行させる | 要件だけを伝え、実装方法は Claude に任せる |
| CLAUDE.md は長ければ長いほど良い | 200 行以内に抑え、詳細は `docs/` で段階的に開示する |
| 最初からすべての Skills を設計しておく | まず使ってみて、繰り返しが発生してから抽出する |
| 安全ルールを CLAUDE.md に書く | Claude の記憶に頼らず、Hook で強制実行する |
| 完全に放置して全自動で最後まで走らせる | マイルストーンを設け、重要な節目は人間が確認する |
| エラーが出たら最初からやり直す | `state/` とログを活用し、中断地点から再開する |
| タスクの種類ごとに専用 Subagent を作る | Skill ＋ 組み込みの Task ツールを使い、委譲判断はメイン agent に任せる |
| コンテキストが溢れてから対処する | サインが出たら能動的に `/clear` し、`manifest.json` で進捗を引き継ぐ |
| ルールに「X をするな」だけ書く | 必ず代替案も併記する（ないと X が必要な場面で Claude が立ち往生する） |

---

*本記事は、実際の運用で得た新しい知見をもとに継続的に更新しています。*
*最終更新：2026-03-12*
