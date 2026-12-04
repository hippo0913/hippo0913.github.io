---
title: "公式ドキュメント精読：トラブルシューティング"
date: 2026-03-05 23:00:00
updated: 2026-03-31 12:00:00
tags:
  - Claude Code
  - エンジニアリング実践
categories: [AI ツールシリーズ]
series: claude-code
series_index: 24
description: "インストール失敗、コマンドが見つからない、検索が機能しない、権限確認が何度も表示される……本記事では公式のトラブルシューティングドキュメントを精読し、ネイティブインストール、/doctor 診断、WSL の問題、ripgrep 依存関係、IDE 統合などの主要な切り分け手順を解説します。"
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/ja/troubleshooting
---

> 💬 hippo：Claude Code を使っていれば、インストールできない、ログインできない、検索が動かない、IDE に接続できないといったトラブルは避けて通れません。本記事は私なりの「救急マニュアル」として、公式のトラブルシューティングドキュメントから特に実用的な内容を厳選してまとめました。エラーに遭遇したら、まずここを確認してみてください。

---

## 1. この機能は何か

Troubleshooting ページは Claude Code 公式のトラブルシューティングガイドであり、インストール、認証、パフォーマンス、IDE 統合、Markdown フォーマットなど、日常的に遭遇しうるほぼすべての一般的な問題を網羅しています。

基本方針はとてもシンプルです。**まず診断（`/doctor`）→ よくある問題を確認 → 解決しなければバグ報告**という流れで進めます。`/doctor` は Claude Code に組み込まれたヘルスチェックツールで、インストール種別、バージョン、検索機能、自動アップデートの状態、無効な設定ファイル、MCP サーバーエラー、コンテキスト使用量の警告など、幅広い項目を自動で検査してくれます。多くの場合、`/doctor` を 1 回実行するだけで原因を特定できます。

<!-- more -->

---

## 2. 公式チュートリアル精読

### 2.1 インストール問題：ネイティブインストール vs npm インストール

現在、公式では**ネイティブインストール（Native Installation）が強く推奨**されています。npm や Node.js に依存しないインストール方式で、ワンライナーコマンドを実行するだけで完了し、インストールスクリプトが OS と CPU アーキテクチャを自動判別します。

```bash
# macOS / Linux / WSL ネイティブインストール
curl -fsSL https://claude.ai/install.sh | bash
```

```powershell
# Windows PowerShell ネイティブインストール
irm https://claude.ai/install.ps1 | iex
```

すでに npm でインストールしている場合でも、公式が提供する移行コマンドを使えば、ローカルインストールへ一括で切り替えられます（`sudo` も不要になります）。

```bash
claude /migrate
```

2 つのインストール方式の比較は以下のとおりです。

| 比較項目 | ネイティブインストール | npm インストール |
|--------|---------|---------|
| 依存関係 | なし（自己完結型） | Node.js 18+ が必要 |
| インストールコマンド | `curl ... \| bash` | `npm install -g @anthropic-ai/claude-code` |
| 権限 | ユーザーレベル（sudo 不要） | sudo が必要になる場合あり |
| アップデート方式 | 自動アップデート | 手動で npm update |
| 公式推奨度 | 推奨 | 対応継続だが第一選択ではない |

**WSL の落とし穴**：WSL 環境では、OS 判定ミス、Node が見つからない、nvm のバージョン競合といった特有のインストール問題が発生しがちです。主な原因は、WSL がデフォルトで Windows 側の PATH を引き継ぐため、Linux 版より Windows 版の nvm/npm が優先されてしまうことにあります。対処法として、シェル設定ファイルで nvm が確実に読み込まれるようにします。

```bash
# ~/.bashrc または ~/.zshrc に追加
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
[ -s "$NVM_DIR/bash_completion" ] && . "$NVM_DIR/bash_completion"
```

読み込み後に `which npm` で確認し、`/mnt/c/` で始まる Windows パスではなく、`/usr/` で始まる Linux パスを指していることを確かめてください。

### 2.2 権限と認証

**繰り返される権限確認プロンプト**：コマンドを実行するたびに手動で承認を求められる場合は、`/permissions` コマンドで自動許可するツールを設定します。たとえば、プロジェクトで `hexo` コマンドを頻繁に実行するなら、`/permissions` に許可ルールを追加しておくことで、毎回の確認操作を省けます。

**認証トラブル**：ログインに問題が起きた場合は、まず `/logout` でサインアウトし、Claude Code を終了してから再起動・再ログインする手順で切り分けます。ブラウザが自動で開かないときは、`c` キーを押して OAuth URL をクリップボードにコピーし、手動でブラウザへ貼り付けてください。

上記で解決しない場合の最終手段として、認証ファイルを直接削除して最初からやり直す方法があります。

```bash
rm -rf ~/.claude/auth.json
claude
```

削除後に `claude` を再起動すると、初回と同様の完全な認証フローが開始されます。

ログイン後に 403 Forbidden が返る場合は、契約形態ごとの切り分けが必要です。Claude Pro/Max ユーザーは claude.ai/settings でサブスクリプションが有効かを確認し、Console ユーザーはアカウントに "Claude Code" または "Developer" ロールが割り当てられているかを確認してください。

### 2.3 パフォーマンスと安定性

**高 CPU・高メモリ使用率**：長時間使い続けると、Claude Code のメモリ消費が増えて動作が重くなることがあります。対策としては、定期的に `/compact` でコンテキストを圧縮する、大きなタスクの区切りごとに再起動する、`node_modules/` やビルド成果物ディレクトリを `.gitignore` に追加してインデックス対象から外す、の 3 つの習慣が効果的です。

**検索が機能しない**：これは非常に多く見られるトラブルです。Claude Code の検索機能、`@file` 参照、カスタムエージェント、カスタムスラッシュコマンドはいずれも ripgrep に依存しています。検索に異常がある場合は、システムレベルで ripgrep をインストールし、環境変数を設定してください。

```bash
# 各プラットフォームでの ripgrep インストール
brew install ripgrep        # macOS
sudo apt install ripgrep    # Ubuntu/Debian
winget install BurntSushi.ripgrep.MSVC  # Windows
```

```bash
# 組み込み版ではなくシステムの ripgrep を使用するよう Claude Code に指示
export USE_BUILTIN_RIPGREP=0
```

**WSL で検索が遅い**：WSL 上から `/mnt/c/` 配下のファイルを操作すると、ファイルシステムをまたぐことによるパフォーマンス低下が発生します。最も確実な解決策は、プロジェクトを Windows のマウントディレクトリではなく、Linux ファイルシステム側（`/home/` 配下）に配置することです。

**Markdown フォーマットの崩れ**：Claude Code が言語タグのないコードブロック（` ```bash ` ではなく ` ``` `）を出力してしまうことがあります。対策としては、プロンプトで "properly formatted markdown with language-tagged code blocks" と明示的に指定する、`CLAUDE.md` にフォーマット規約を記載しておく、あるいは後処理用の Hooks を設定して自動修正する方法があります。

### 2.4 IDE 統合の問題

**WSL2 上で JetBrains IDE が検出されない**：WSL2 の NAT ネットワークモード環境で、Linux 側と Windows 側の通信が遮断されている際によく発生します。解決策は 2 つあります。

1 つ目は、Windows ファイアウォールを設定し、WSL2 サブネットのトラフィックを許可する方法です（管理者権限の PowerShell で実行します）。

2 つ目は、ミラーネットワークモード（mirrored networking mode）へ切り替える方法です。Windows のユーザーディレクトリに `.wslconfig` を作成または編集し、以下を記述します。

```ini
[wsl2]
networkingMode=mirrored
```

保存後、`wsl --shutdown` を実行して WSL を再起動すると設定が反映されます。ミラーモードでは WSL と Windows がネットワークスタックを共有するため、接続まわりの問題の多くは自然に解消します。

**JetBrains ターミナルで ESC キーが効かない**：ショートカットキーの競合が原因です。Settings → Tools → Terminal を開き、"Move focus to the editor with Escape" のチェックを外すか、キーマップ設定から "Switch focus to Editor" の割り当てを削除してください。

Windows の IDE 統合に関する問題を公式へ報告する際は、以下の情報が必要になります。

| 情報項目 | 説明 |
|--------|------|
| 環境種別 | ネイティブ Windows (Git Bash) または WSL1/WSL2 |
| WSL ネットワークモード | NAT またはミラー（WSL ユーザーのみ） |
| IDE 名とバージョン | 例：IntelliJ IDEA 2024.1 |
| Claude Code 拡張機能のバージョン | IDE のプラグイン設定画面で確認 |
| シェル種別 | Bash、Zsh、PowerShell など |

---

## 3. hippo の実践ノウハウ

> 💬 hippo：ここからは、私自身が実運用で踏んだ落とし穴と対処法を共有します。

### 3.1 ネットワーク問題：中国本土ユーザーにとっての最初の関門

中国本土から Claude Code を利用する場合、ネットワークが最初のハードルになります。インストール時の `curl -fsSL https://claude.ai/install.sh | bash` の時点で接続できないことも多く、日常利用における API リクエストでも安定したプロキシが欠かせません。

私の環境では、シェル設定ファイルにプロキシ用の環境変数を設定しています。

```bash
# ~/.zshrc または ~/.bashrc に追加
export HTTP_PROXY=http://127.0.0.1:7890
export HTTPS_PROXY=http://127.0.0.1:7890
```

こうしておけば、インストールから日常の API 通信まですべてプロキシ経由になります。認証が必要なプロキシや非標準ポートを使っている場合は、環境に合わせて適宜調整してください。

### 3.2 企業ネットワークでの TLS 証明書トラブルシューティング

社内ネットワーク環境で TLS ハンドシェイクに失敗し、`unable to get local issuer certificate` というエラーに遭遇したことがあります。会社側が自己署名 CA を使った中間者プロキシ（SSL インスペクション）を運用しており、Node.js がその CA を信頼していなかったことが原因でした。

解決策は、`NODE_EXTRA_CA_CERTS` に企業の CA 証明書パスを指定することです。

```bash
export NODE_EXTRA_CA_CERTS=/path/to/corporate-ca.pem
```

CA 証明書の入手方法は、社内の IT 部門に依頼するか、ブラウザからエクスポートすることです。ブラウザの設定 → 証明書管理を開き、企業のルート証明書を見つけて PEM 形式でエクスポートします。

### 3.3 /doctor を使った実践的な診断

以前、突然検索機能が動かなくなり、`@file` 参照でもエラーが出るようになったことがありました。その場で `/doctor` を実行したところ、OS アップグレード時にうっかり上書きしてしまい、組み込みの ripgrep が破損していることが即座に判明しました。システム側の ripgrep をインストールして `USE_BUILTIN_RIPGREP=0` を設定したところ、無事に復旧しました。

**アドバイス**：何らかの異常を感じたら、まず `/doctor` を実行してみてください。インストール種別とバージョン、検索機能の状態、自動アップデートの状態、無効な設定ファイル、MCP サーバーの設定エラー、コンテキスト使用量の警告などを一括で診断してくれるため、手動での切り分けにかかる時間を大幅に節約できます。

---

## 4. よくある質問

**Q: ネイティブインストールと npm インストールは共存できますか？**
A: 推奨されません。以前 npm でインストールしていた場合は、先に `npm uninstall -g @anthropic-ai/claude-code` でアンインストールしてからネイティブインストールを実行してください。あるいは、`claude /migrate` で直接移行することもできます。

**Q: WSL でのインストール中に Killed と表示されて終了してしまいます。どうすればよいですか？**
A: Linux の OOM Killer によってプロセスが強制終了された状態です。メモリ不足が原因（Claude Code には最低 4 GB の RAM が必要）なので、スワップ領域を追加してから再試行してください。

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
```

**Q: 設定ファイルはどこにありますか？リセット方法は？**
A: ユーザー全体のグローバル設定は `~/.claude/settings.json`、プロジェクト固有の設定は `.claude/settings.json`、グローバル状態（OAuth や MCP など）は `~/.claude.json` に保存されています。認証情報だけをリセットしたい場合は `rm -rf ~/.claude/auth.json`、すべての設定を初期化したい場合は `rm -rf ~/.claude/` を実行してください（操作には十分ご注意ください）。

---

## 5. まとめ

**トラブルが起きたら、まず `/doctor` を実行するのが鉄則です。よくある障害の大半は自動で原因を特定できます。インストール問題はネイティブインストールを優先し、検索不具合には ripgrep を導入、権限確認の煩わしさは `/permissions` で解消、認証トラブルは `auth.json` を削除してやり直しましょう。** それでも解決しない場合は、`/bug` コマンドから問題を報告してください。

---

## シリーズナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：エンタープライズ導入の概要](/ja/2026/03/06/ai-tools/official-docs/third-party-integrations/)
- 次の記事：[公式ドキュメント精読：CLI リファレンス](/ja/2026/03/04/ai-tools/official-docs/cli-reference/)

---

*本記事は [Troubleshooting](https://code.claude.com/docs/ja/troubleshooting) の精読をもとにまとめています*

*最終更新：2026-03-31*
