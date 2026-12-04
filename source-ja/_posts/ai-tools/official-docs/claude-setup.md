---
title: "公式ドキュメント精読：Claude Code のインストールとセットアップ"
date: 2026-03-27 23:00:00
updated: 2026-04-09 02:00:00
tags:
  - Claude Code
  - ワークフローと入門
categories: [AI ツールシリーズ]
series: claude-code
series_index: 4
description: "Claude Code のシステム要件、各プラットフォーム向けのインストール方法、自動アップデートの設定、バージョン管理、およびアンインストール手順を解説します。"
cover: /img/covers/claude-core.webp
source_url: https://code.claude.com/docs/ja/setup
---

> 💬 hippo：本記事は連載の第 4 回です。インストール自体は簡単に見えますが、ネイティブインストールと npm のどちらを選ぶか、アップデート戦略をどう設定するかなど、重要な判断ポイントがいくつかあります。本記事では、最適な選択をするためのポイントを整理して解説します。

---

## 1. この機能の概要

本ページは Claude Code の**インストールガイド**であり、システム要件、インストール、動作確認、アップデート、アンインストールまでのライフサイクル全体を網羅しています。最も重要なポイントはただ 1 つ、**npm ではなくネイティブインストール（Native Install）を使うこと**です。ネイティブインストールは起動が速く、外部ランタイムに依存せず、バックグラウンド自動アップデートにも対応しています。npm によるインストール方法はすでに非推奨（deprecated）となっています。

<!-- more -->

---

## 2. 公式チュートリアルの精読

### 2.1 システム要件とインストール方法

**システム要件一覧：**

| 項目 | 要件 |
|------|------|
| OS | macOS 13.0+、Windows 10 1809+ または Windows Server 2019+、Ubuntu 20.04+、Debian 10+、Alpine 3.19+ |
| ハードウェア | 4 GB 以上の RAM、x64 または ARM64 プロセッサ |
| ネットワーク | インターネット接続が必要（Anthropic の対応国・地域） |
| シェル | Bash、Zsh、PowerShell、または CMD |

**ネイティブインストール（推奨）：**

```bash
# macOS / Linux / WSL
curl -fsSL https://claude.ai/install.sh | bash

# Windows PowerShell
irm https://claude.ai/install.ps1 | iex

# Windows CMD
curl -fsSL https://claude.ai/install.cmd -o install.cmd && install.cmd && del install.cmd
```

ネイティブインストールではバイナリが `~/.local/bin/claude` に配置されます。Node.js への依存がなく、起動速度は npm 版と比べて 2〜3 倍高速で、バックグラウンド自動アップデートにも対応しています。インストールスクリプトがプラットフォームのアーキテクチャ（x86_64 または arm64）を自動検出し、対応するビルド済みバイナリをダウンロードします。

macOS ユーザーは Homebrew（`brew install --cask claude-code`）、Windows ユーザーは WinGet（`winget install Anthropic.ClaudeCode`）を使うこともできます。ただし、これらの方法では自動アップデートに対応していないため、手動で `claude update` を実行する必要があります。

**npm インストールについて：** かつて `npm install -g @anthropic-ai/claude-code` が唯一のインストール手段でしたが、現在は非推奨となっています。npm 版は Node.js 18+ 環境が必要で、起動時に Node ランタイム全体を読み込むため明らかに動作が重くなります。まだ npm 版を使っている場合は、早めの移行をおすすめします（詳細は第 3 章の実践経験を参照してください）。

**認証要件：** Claude Code の利用には Pro、Max、Teams、Enterprise、または Console アカウントが必要です。**無料アカウントでは利用できません。** また、Amazon Bedrock、Google Vertex AI、Microsoft Foundry などのサードパーティ API 経由での利用にも対応しており、エンタープライズユーザーや AWS / GCP アカウントを持つ開発者は API 呼び出し量に応じた従量課金で利用できます。

### 2.2 プラットフォーム固有の設定

**Windows ユーザー向けの 3 つの選択肢：**

- **ネイティブ Windows + Git Bash**：まず [Git for Windows](https://gitforwindows.org/) をインストールしてから、通常どおり Claude Code をインストールします。Claude Code が Git Bash を見つけられない場合は、手動でパスを指定する必要があります。

```json
// ~/.claude/settings.json
{
  "env": {
    "CLAUDE_CODE_GIT_BASH_PATH": "C:\\Program Files\\Git\\bin\\bash.exe"
  }
}
```

- **WSL2**：WSL2 上で Linux 版の Claude Code を実行します。サンドボックス（プログラムがアクセスできるシステムリソースを制限する分離機構）に対応している点が大きなメリットです。**WSL 1 と WSL 2 の両方がサポートされています**が、WSL 1 はサンドボックスに対応していません。

さらに、Claude Code は Windows 上での **PowerShell ネイティブ実行**（プレビュー機能）にも対応しており、Git Bash 以外に PowerShell から直接コマンドを実行することも可能です。詳細は PowerShell tool ドキュメントを参照してください。

**Alpine / musl 系ディストリビューション**では追加の対応が必要です。Alpine は主流の glibc ではなく musl libc（軽量な C 標準ライブラリ）を採用しているため、依存パッケージを手動で導入する必要があります。

```bash
apk add libgcc libstdc++ ripgrep
```

その後、`settings.json` で内蔵 ripgrep を無効化します。

```json
{
  "env": {
    "USE_BUILTIN_RIPGREP": "0"
  }
}
```

**インストールの動作確認：**

```bash
claude          # 対話型 UI を起動
claude doctor   # インストールおよび設定状態を詳細チェック
```

`claude doctor` はバイナリの整合性、シェル設定、ネットワーク疎通、認証状態などをチェックしてくれるため、トラブルシューティングの第一歩として非常に有用です。

### 2.3 アップデートとバージョン管理

ネイティブインストールではデフォルトでバックグラウンド自動アップデートが有効になっています。新バージョンはバックグラウンドでダウンロードされ、次回起動時から反映されるため、実行中のセッションには影響しません。

**アップデートチャネルの設定：**

| パラメータ | 値 | 説明 |
|------|------|------|
| `autoUpdatesChannel` | `"latest"`（デフォルト） | 新機能をすぐに取得 |
| `autoUpdatesChannel` | `"stable"` | 約 1 週間遅延し、重大なリグレッションを含むバージョンを回避 |

stable チャネルへ切り替える設定：

```json
{
  "autoUpdatesChannel": "stable"
}
```

Claude Code 内で `/config` を入力し、「自動アップデートチャネル」項目から設定することもできます。

**自動アップデートを無効化する**（バージョンを固定したい環境向け）：

```json
{
  "env": {
    "DISABLE_AUTOUPDATER": "1"
  }
}
```

**手動アップデートと特定バージョンのインストール：**

```bash
claude update                                          # 最新版へ手動アップデート
curl -fsSL https://claude.ai/install.sh | bash -s stable   # stable チャネル版をインストール
curl -fsSL https://claude.ai/install.sh | bash -s 1.0.58   # 指定バージョンをインストール
```

**バイナリ整合性の検証：** 各リリースには、全プラットフォーム向けバイナリの SHA256 チェックサムを記載した `manifest.json` が付属します。このマニフェストは Anthropic の GPG 鍵で署名されているため、署名を検証することで全バイナリの整合性を間接的に確認できます。さらに、各プラットフォームのネイティブコード署名検証にも対応しています。

- **macOS**："Anthropic PBC" によって署名され、Apple の公証（Notarization）を取得済みです。`codesign --verify --verbose ./claude` で検証できます。
- **Windows**："Anthropic, PBC" によって署名されています。`Get-AuthenticodeSignature .\claude.exe` で検証できます。
- **Linux**：マニフェストの署名によって検証します（バイナリ自体へのコード署名は行っていません）。

**アンインストール：**

```bash
# ネイティブ版のアンインストール（macOS / Linux / WSL）
rm -f ~/.local/bin/claude && rm -rf ~/.local/share/claude

# Windows PowerShell
Remove-Item -Path "$env:USERPROFILE\.local\bin\claude.exe" -Force
Remove-Item -Path "$env:USERPROFILE\.local\share\claude" -Recurse -Force

# Homebrew でのアンインストール
brew uninstall --cask claude-code

# WinGet でのアンインストール
winget uninstall Anthropic.ClaudeCode

# 以前 npm を使っていた場合はこちらも削除
npm uninstall -g @anthropic-ai/claude-code
```

すべての設定ファイル（会話履歴、カスタムプロンプト、プロジェクト単位の設定を含む）まで完全に削除したい場合は、さらに以下も削除します。

```bash
rm -rf ~/.claude ~/.claude.json   # グローバル設定と対話履歴
rm -rf .claude .mcp.json          # プロジェクト設定（プロジェクトディレクトリ内で実行）
```

**注意：** `~/.claude/` ディレクトリには、すべての会話履歴、カスタム指示、権限設定が保存されています。残しておきたいデータがある場合は、削除前に必ずバックアップを取ってください。

---

## 3. hippo の実践経験

> 💬 hippo：ここからは、実際に運用して踏んだ落とし穴と対策を紹介します。

### 3.1 npm からネイティブインストールへ移行する際の落とし穴

私は最初 `npm install -g @anthropic-ai/claude-code` で導入していました。その後ネイティブインストールへ切り替えようとして `curl` スクリプトを実行したのですが、ターミナルで `claude` を実行しても古い npm 版が呼ばれ続けてしまいました。原因は、npm のグローバル bin パス（`/usr/local/bin` や nvm 管理下のパス）が `PATH` 内で `~/.local/bin` より優先されていたためです。

解決手順は次のとおりです。

```bash
# 1. 先にネイティブ版をインストール
curl -fsSL https://claude.ai/install.sh | bash

# 2. npm 版を完全にアンインストール
npm uninstall -g @anthropic-ai/claude-code

# 3. 参照先が正しいことを確認
which claude   # ~/.local/bin/claude が出力されるはず
claude --version
```

もう 1 つの落とし穴として、npm 版をアンインストールしたあとも `node_modules` 内に旧バージョンのキャッシュディレクトリが残り、200 MB 以上を占有していました。手動で `rm -rf ~/.npm/_npx/` を実行してようやくきれいに片付きました。

**手早く移行する方法**：公式で `claude install` コマンドが追加されており、既存の npm インストール環境からそのままネイティブバイナリを追加導入（共存）し、あとから npm 版を削除できるようになっています。完全な移行チェックリストを以下にまとめておきます。

```bash
# 完全な移行手順
npm uninstall -g @anthropic-ai/claude-code  # 1. npm 版をアンインストール
rm -rf ~/.npm/_npx/                          # 2. npm キャッシュを削除
curl -fsSL https://claude.ai/install.sh | bash  # 3. ネイティブ版をインストール
which claude   # 4. パスが ~/.local/bin/claude であることを確認
claude --version  # 5. バージョン番号が正しいことを確認
```

### 3.2 stable と latest チャネルの実際の違い

最初は `latest` チャネルを使っていましたが、あるアップデートの直後に `claude doctor` でシェルフック関連の警告が出るようになり、同時に `.claude/settings.json` のフォーマットも変わって（いくつか新しいフィールドが追加されて）いました。30 分かけて調査した結果、後方互換性のない変更（breaking change）が原因だとわかりました。

`stable` チャネルに切り替えてからは、この種のトラブルには一度も遭遇していません。stable は約 1 週間遅れて配信されるため、コミュニティ全体で重大なリグレッションを含むバージョンがすでにふるい落とされています。リリース直後の新機能をどうしても試したい場合を除き、stable のほうがはるかに安心です。

私のおすすめは、個人開発でもチーム開発でも `stable` を使うことです（バージョン差異による設定の競合も防げます）。最新のバグ修正を検証したいときだけ、一時的に `latest` に切り替える運用がベストです。

### 3.3 おすすめ設定と claude doctor 出力の読み方

私の `~/.claude/settings.json` は次のとおりです。

```json
{
  "autoUpdatesChannel": "stable"
}
```

設定項目はこれ 1 つだけです。シンプルに保ち、stable チャネルで静かに自動アップデートされるようにしています。

`claude doctor` の主要なチェック項目の見方は次のとおりです。

| チェック項目 | 正常時の表示 | 失敗時の対処 |
|--------|---------|-----------|
| Binary integrity | バージョン番号を表示 | インストールスクリプトを再実行 |
| Shell integration | hook 登録済み | `claude init` を実行 |
| Network | API 疎通 OK | プロキシ / VPN 設定を確認 |
| Authentication | ログイン状態が有効 | `claude` を実行して再ログイン |

---

## 4. よくある質問

**Q: ネイティブインストールと npm インストールは何が違うのですか？**

A: ネイティブインストールは単体のバイナリファイルとして動作し、Node.js 不要で起動が 2〜3 倍速く、バックグラウンド自動アップデートにも対応しています。npm インストールはすでに非推奨であり、公式も推奨していません。

**Q: 無料アカウントで Claude Code は使えますか？**

A: 使えません。Pro（月額 $20）以上のプランが必要です。ただし AWS アカウントをお持ちであれば、Amazon Bedrock 経由で API 従量課金として利用できます。

**Q: Windows では WSL2 とネイティブ Git Bash のどちらを選ぶべきですか？**

A: Windows 上で Linux 向け開発を行うなら WSL2 がおすすめです。純粋な Windows 開発環境であればネイティブ Windows + Git Bash が適しています。WSL2 にはサンドボックス機能に対応しているという追加メリットもあります。

**Q: 旧バージョンへロールバックするにはどうすればよいですか？**

A: インストールスクリプトにバージョン番号を指定して実行します：`curl -fsSL https://claude.ai/install.sh | bash -s 1.0.58`。ロールバック後は、自動アップデートで上書きされないよう `"DISABLE_AUTOUPDATER": "1"` を設定しておくことをおすすめします。

---

## 5. まとめ

インストール方針の早見表：

| シナリオ | 推奨構成 |
|------|---------|
| macOS / Linux | ネイティブインストール + stable チャネル |
| Windows（Linux 開発） | WSL2 + ネイティブインストール |
| Windows（純粋な Windows 開発） | ネイティブインストール + Git for Windows |
| バージョン固定が必要 | ネイティブインストール + DISABLE_AUTOUPDATER |
| Docker / CI 環境 | バージョン番号を指定してインストール |

**基本方針**：ネイティブインストールを選び、チャネルは stable にし、問題が起きたらまず `claude doctor` を実行しましょう。

---

## 連載ナビゲーション

- 目次：[Claude Code 入門ガイド · 目次](/ja/2026/03/12/ai-tools/claude-code-series-index/)
- 前の記事：[公式ドキュメント精読：クイックスタート](/ja/2026/03/28/ai-tools/official-docs/claude-quickstart/)
- 次の記事：[公式ドキュメント精読：Claude Code の動作原理](/ja/2026/03/25/ai-tools/official-docs/how-claude-code-works/)

---

*本記事は [Claude Code 公式ドキュメント - インストールとセットアップ](https://code.claude.com/docs/ja/setup) を精読してまとめたものです*

*最終更新：2026-04-09*
