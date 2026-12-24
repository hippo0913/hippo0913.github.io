---
title: "Claude Code 頻出トラブル FAQ：認証・MCP・Hooks・コンテキスト早見表"
emoji: "📘"
type: "tech"
topics: ["claudecode", "devops", "productivity", "ai", "cli"]
published: true
---

:::message
この記事は筆者の技術ブログ [Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/?utm_source=zenn&utm_medium=syndication) の日本語版クロスポストです。
:::

![](https://hippo0913.com/img/ai-tools/claude-code-faq-cover.webp)

日々の開発で **Claude Code** を高頻度に使っていると、開発リズムを本当に崩すのはコーディングそのものではなく、途中で突発する 6 種類のトラブルです。ログイン時の 401、長時間セッションでのルール忘れ、MCP の切断、Hook の素通りや無限ループ、権限ダイアログの連打、そして並列編集によるファイル破損が代表格です。

本記事では入門解説を省き、**症状 → 結論 → コピーしてすぐ使えるコマンド** だけに絞った切り分け早見表として整理しました。問題が起きたらまず下のルーティング表で 30 秒以内に原因の層を特定し、仕組みを深掘りしたいときに各節末尾のリンクへ進んでください。

---

## 1. エラーが出たら 30 秒でどこから切り分けるべきか？

いきなり再インストールや設定ディレクトリの削除に走らないでください。異常が出たらまず `claude doctor` を実行し、症状から該当セクションへ直接ジャンプします。

| 現場の症状 | 最初に実行するコマンド | 参照するセクション |
| :--- | :--- | :--- |
| 起動で止まる、401/403、コマンドが見つからない | `claude doctor` + `env \| grep -iE 'ANTHROPIC\|PROXY'` | 第 2 節：認証とネットワーク |
| 精度が落ちた、ルールを忘れる、トークンが急増 | セッション内で `/context` と `/cost` を実行 | 第 3 節：コンテキスト対策 |
| MCP が `Connection closed`、または起動が極端に遅い | `claude mcp list` + クライアント外でサーバー単体起動 | 第 4 節：MCP トラブルシュート |
| Hook がコマンドを止めない、または Stop が無限リトライ | `claude --debug` + パイプで JSON を流して終了コード確認 | 第 5 節：Hooks 切り分け |
| 毎回承認が出る、サンドボックス誤遮断、Bash が固まる | `settings.json` の `allow`/`deny` ルールを点検 | 第 6 節：権限とサンドボックス |
| 並列タスクが同じファイルを書き潰す | Subagent のファイル境界または worktree 分離を確認 | 第 7 節：並列処理と選定 |

---

## 2. インストール・ログイン認証・プロキシエラーはどう切り分けるか？

**一言での結論**：401/403 エラーの 9 割はアカウントの不具合ではなく、シェルに残った `ANTHROPIC_API_KEY`、`ANTHROPIC_BASE_URL`、または無効なプロキシ環境変数が OAuth ログイン状態を上書きしていることが原因です。

Pro/Max サブスクリプションでログインした直後なのに、ターミナルでは残高不足や 401 が返るケースが多発します。`.bashrc` や `.zshrc` に過去の API Key を `export` したままにしていると、環境変数が対話ログインの認証情報より優先されるためです。

```bash
# 1. 組み込み診断を実行（インストールパス、認証方式、更新チャネルを確認）
claude doctor

# 2. 現在のシェルに競合する環境変数が残っていないか確認
env | grep -iE 'ANTHROPIC|CLAUDE|HTTP_PROXY|HTTPS_PROXY|NO_PROXY'

# 3. 変数を外して最小再現テストを実行（正常ならそのまま pong が返り終了コード 0）
env -u ANTHROPIC_API_KEY -u ANTHROPIC_BASE_URL claude -p "ping"

# 4. デバッグログを有効化し、実際にどのエンドポイントへ送信されているか確認
claude --debug
```

| よくある症状 | 可能性が高い根本原因 | 最速の修復アクション |
| :--- | :--- | :--- |
| `401 Unauthorized` / API Key 無効 | 古い `ANTHROPIC_API_KEY` が OAuth を上書き | `unset ANTHROPIC_API_KEY` 後に `/login` を再実行 |
| 応答が返らない / `ETIMEDOUT`・`ECONNRESET` | ターミナルがプロキシを通らない、または無効なポート指定 | `curl -I https://api.anthropic.com` で疎通とプロキシを確認 |
| `command not found: claude` | 導入先が `PATH` 未登録、または複数バージョンの競合 | `which -a claude` で重複を整理し単一パスに統一 |
| 社内プロキシ環境で TLS 証明書検証エラー | プロキシの SSL 検査により証明書が差し替えられている | `NODE_EXTRA_CA_CERTS` を設定（TLS 検証の全面無効化は厳禁） |

CLI オプションと環境診断の全体像は、[公式ドキュメント精読：トラブルシューティング](https://hippo0913.com/ja/2026/03/05/ai-tools/official-docs/troubleshooting/) と [Claude Code CLI 実践チートシート](https://hippo0913.com/ja/2026/04/03/ai-tools/claude-code-cli-cheatsheet/) を参照してください。

---

## 3. コンテキスト逼迫・ルール忘れ・トークン急増はどう食い止めるか？

**一言での結論**：コンテキスト使用率が 60%〜70% を超えるとモデルの判断精度は目に見えて低下します。`CLAUDE.md` は簡潔に保ち、別タスクへ移る際は即 `/clear`、同一タスクの長会話では早めに要点を指定して `/compact` を実行してください。

200K/1M ウィンドウを過信して何でも流し込んではいけません。実務で予算を食い潰す原因はたいてい 3 つ――数千行の未加工なテストログ、数百行に膨れ上がった百科事典型の `CLAUDE.md`、そして大量のツール Schema を常時展開する MCP Server 群です。

```bash
# 対話セッション内でいつでも占有割合と消費量を点検
/context     # システム指示、MCP、Rules、メッセージ履歴の内訳を表示
/cost        # このセッションの累計トークン消費量を確認

# 同一タスクでフェーズが切り替わるとき、残すべき観点を明示して圧縮
/compact 完了済みファイル一覧、現在の設計判断、未修正の単体テスト 2 件を残し、過去ログは破棄する

# 無関係な別タスクへ移る際は完全リセット（/compact よりクリーンで低コスト）
/clear
```

:::message
日常の予算管理で押さえるべきラインは 3 つだけです。第一に、`CLAUDE.md` にはビルドコマンド、禁止事項、ディレクトリ案内だけを残し、詳細な手順書はオンデマンド読み込みの `SKILL.md` へ分離します（[CLAUDE.md を書くときに避けたい 7 つのアンチパターン](https://hippo0913.com/ja/2026/04/07/ai-tools/claude-code-pitfalls-claude-md-antipatterns/) を参照）。第二に、テストやログ調査では `| tail -n 80` を添えてノイズを切り詰めます。第三に、十数ファイルにまたがる読み取り調査は Subagent に任せて要約だけを受け取り、ソース全文をメインセッションへ持ち込まないようにします。
:::

長時間タスクでの予兆サインと分割戦略の詳細は、[コンテキストが溢れたらどうする？Claude Code 長時間タスク生存ガイド](https://hippo0913.com/ja/2026/04/07/ai-tools/claude-code-pitfalls-context-management/) で解説しています。

---

## 4. MCP Server に接続できない・起動タイムアウト・コンテキスト汚染はどう対処するか？

**一言での結論**：ローカル `stdio` 型 MCP が落ちる最大の原因は、サーバー側が `stdout` へ非 JSON のログを出力しているか、非ログインシェルで `node`/`npx` のパスが見つかっていないことです。

MCP（Model Context Protocol）の `stdio` チャネルでは、`stdout` は JSON-RPC フレーム専用として厳格に予約されています。起動時に `console.log("ready")` を 1 行出力しただけでも、クライアント側のパーサーは即座に切断します。

```bash
# 1. 設定済み MCP Server 一覧のスコープと稼働状態を確認
claude mcp list

# 2. 個別 Server の実際の起動コマンドと環境変数を確認
claude mcp get <server-name>

# 3. クライアント外でサーバーを直接実行し、stdout が汚染されないか検証（stdin 待ちで無音なら正常）
<your-mcp-command> <args> 2>/tmp/mcp-stderr.log
```

| エラー現象 | 典型的な原因 | 解決策 |
| :--- | :--- | :--- |
| `Connection closed` / `Failed to parse JSON` | サーバーが `stdout` にログ出力、または `.bashrc` が挨拶文を出力 | 診断ログを `stderr` へ移し、対話シェルを避けて絶対パスで起動 |
| `ENOENT` / `npx`・`node` が見つからない | 非ログインシェルで NVM/fnm のパスが読み込まれていない | `.mcp.json` に絶対パスを書くか、薄いラッパーで `PATH` を補完 |
| プロジェクトの `.mcp.json` が反映されない | プロジェクト単位の MCP は初回に明示的な信頼承認が必要 | 起動時の承認を確定するか、`settings.json` の許可設定を点検 |
| セッション開始直後に 20,000 トークン消費・コンテナ起動 | グローバルに重い MCP を多数常駐させている | プロジェクト別に必要時のみ有効化するか、遅延起動 stdio プロキシを挟む |

MCP のスコープ仕様は [公式ドキュメント精読：MCP を通じて Claude Code をツールに接続する](https://hippo0913.com/ja/2026/03/18/ai-tools/official-docs/mcp/) を、遅延起動プロキシの実装例は [MCP 遅延起動プロキシと Chrome セッションタブグループ](https://hippo0913.com/ja/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) を参照してください。

---

## 5. Hooks が発火しない・無言で素通りする・無限ループに陥る場合はどう直すか？

**一言での結論**：Hooks の切り分けで見るべきポイントは 4 つ――`matcher` の大文字・小文字、終了コード（`0` で通過／`2` で強制ブロック）、`stop_hook_active` による再入防止、そして 1 回あたりの実行時間を 1 秒以内に収めているかです。

Hook を検証する最も確実な方法は、Agent と何度も対話して運任せに試すことではなく、模擬 JSON ペイロードをパイプで直接スクリプトへ流し、実際の終了コードと `stderr` をオフライン確認することです。

```bash
# 1. デバッグモードで Hook のマッチ状況と実行結果を観察
claude --debug

# 2. オフラインで stdin JSON を組み立てて Hook スクリプトをリプレイ検証
echo '{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"rm -rf /tmp/demo"}}' \
  | python3 .claude/hooks/guard.py
echo "exit_code=$?"
# 期待結果：ブロック条件に一致すれば stderr に理由が出力され exit_code=2、通過時は exit_code=0
```

本番運用レベルの Hook でつまずきやすい箇所は 4 つに絞られます。まず `matcher` は大文字・小文字を厳密に区別するため、コマンド実行を捕捉するときは `Bash`・`Edit`・`Write` と書く必要があり、小文字の `bash` では素通りします（設定後は `/hooks` で読み込み一覧を確認してください）。次に終了コードの仕様です。`exit 0` で通過、`exit 2` のみが強制ブロックとして `stderr` の理由をモデルへフィードバックします。スクリプト自身の構文エラーなどで `exit 1` になった場合、システムは非ブロッキングエラーとして処理を進めてしまうため、「無言でブロックされなかった」ように見えます。

もう 2 つの頻出地雷が無限ループと動作の重さです。`Stop` Hook では必ず入力 JSON の `stop_hook_active` フィールドを確認し、`true`（直前のブロックを受けたリトライ）のときは通過させるか最大試行回数で打ち切らないと、lint が解消できない場合に永久ロックします。また、同期 Hook は `git diff` の変更ファイルだけを対象にした 1 秒未満の差分チェックにとどめ、`PostToolUse` ごとにリポジトリ全体のフルビルドを走らせないでください。

プロトコル仕様は [公式ドキュメント精読：Hooks リファレンス](https://hippo0913.com/ja/2026/03/27/ai-tools/official-docs/hooks/)、実践事例は [Hooks で Claude Code ワークフローを守る](https://hippo0913.com/ja/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/) を参照してください。

---

## 6. 権限ダイアログ連打・サンドボックス誤遮断・コマンド停止はどう設定するか？

**一言での結論**：手間を省くためにホスト環境で常時 `--dangerously-skip-permissions` を有効にしてはいけません。`settings.json` で読み取り系・単体テストを `allow` に入れ、破壊的操作を `deny` でロックする構成が安全です。

次の最小権限テンプレートを `~/.claude/settings.json` またはプロジェクトの `.claude/settings.json` に配置しておけば、日常の確認ダイアログの約 9 割を減らしつつ、誤削除やシークレット読み取りの防衛線を維持できます。

```json
{
  "permissions": {
    "allow": [
      "Bash(git status)",
      "Bash(git diff *)",
      "Bash(git log *)",
      "Bash(npm test *)",
      "Bash(npm run build)",
      "Bash(pytest *)"
    ],
    "deny": [
      "Bash(rm -rf /*)",
      "Bash(git push --force *)",
      "Bash(git reset --hard *)",
      "Read(.env*)",
      "Read(**/*secret*)"
    ]
  }
}
```

:::message alert
2 つの境界条件に注意してください。第一に、`permissions.allow/deny` ではワイルドカードの前にスペースを入れる（例：`git diff *`）ことで単語境界を守れますが、あくまで前方一致であるため、パイプや `bash -c` 経由のバイパスを防ぐには `PreToolUse` Hook やサンドボックスを重ねる必要があります。第二に、コマンドが「固まった」ように見える原因の多くは権限ではなく、対話ページャやフォアグラウンド常駐サーバーの起動です（`--no-pager` なしの `git log` や `npm run dev` など）。ルール上で非対話オプションの付与を明記しておけばタイムアウトを防げます。
:::

ルール優先度の詳細は [公式ドキュメント精読：Claude Code の設定](https://hippo0913.com/ja/2026/03/17/ai-tools/official-docs/settings/)、委譲と判断の線引きは [いつ Claude Code に任せ、いつ自分で書くべきか](https://hippo0913.com/ja/2026/04/07/ai-tools/claude-code-mindset-trust/) を参照してください。

---

## 7. Subagents の並列編集でファイルが壊れるときはどうするか？いつ Antigravity と併用すべきか？

**一言での結論**：複数の書き込み型 Subagents が同じ作業ディレクトリを共有すると必ず互いの変更を壊します。並列編集時は重複しないファイル境界を切るか独立した git worktree 分離を使い、ネイティブブラウザ制御や長時間のマルチ Agent オーケストレーションが必要な場面では Google Antigravity（AGY）を併用してください。

| ユースケース | 推奨アプローチ | 回避すべき落とし穴 |
| :--- | :--- | :--- |
| 複数モジュールの読み取り調査／コード監査 | Claude Code の読み取り専用 Subagents | サブエージェントの許可ツールを読み取り専用に絞り、構造化サマリーのみ返させる |
| 独立した複数モジュールの並列改修 | ファイル所有権を明示、または独立 worktree を有効化 | 2 つの書き込み型 Subagent に同一のロックファイルや設定を同時編集させない |
| ブラウザ自動化、`/swarm` 共有ボード、定期タスク | Google Antigravity（AGY）を併用 | 共通の `AGENTS.md`、Skills、デュアルプロトコル Hooks を再利用する |

両ツールを併用する場合は、次の 3 本の関連ガイドもあわせて参照してください。
- 対になる FAQ：[Google Antigravity (AGY) 実践 FAQ：インストールとログイン、/fork セッション分岐、Browser Extension とマルチセッションの落とし穴早見表](https://hippo0913.com/ja/2026/12/07/antigravity/antigravity-faq-install-fork-browser-troubleshooting/)
- 選定ガイド：[Google Antigravity (AGY) vs Claude Code 実践選定とデュアルツール併用ガイド](https://hippo0913.com/ja/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/)
- クロスツール設計：[単一規約で両ツールを駆動：AGENTS.md・Skills・MCP 共通化アーキテクチャ](https://hippo0913.com/ja/2026/12/08/ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture/)

---

## まとめ：トラブル応急処置の 5 ステップ自己点検リスト

次に Claude Code の挙動がおかしくなったら、次の 5 つを順に実行してください。現場トラブルの大半は 1 分以内に原因を特定できます。

1. `claude doctor` でインストール、認証、環境の警告を確認する。
2. `env | grep -iE 'ANTHROPIC|CLAUDE|PROXY'` で環境変数による上書きを排除する。
3. `/context` と `/compact` または `/clear` でコンテキスト膨張を食い止める。
4. `claude mcp list` で MCP 接続状態と `stdout` 汚染を点検する。
5. `claude --debug` で Hook のマッチ状況、終了コード、イベント流を確認する。

体系的に実務ノウハウを補完したい場合は、[Claude Code 実践応用 · 目次](https://hippo0913.com/ja/2026/04/07/ai-tools/claude-code-advanced-series-index/) または [Claude Code 入門ガイド · 目次](https://hippo0913.com/ja/2026/03/12/ai-tools/claude-code-series-index/) から必要なトピックを参照してください。

---

元記事：[Hippo's Tech Blog](https://hippo0913.com/ja/2026/12/08/ai-tools/claude-code-faq-troubleshooting-cheatsheet/?utm_source=zenn&utm_medium=syndication)（7 言語アーカイブ：[hippo0913.com/ja/](https://hippo0913.com/ja/?utm_source=zenn&utm_medium=syndication)）
<!-- zenn-retry: 2026-12-24T02:43:25.617Z -->
