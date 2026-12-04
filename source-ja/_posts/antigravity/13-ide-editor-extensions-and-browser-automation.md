---
title: "Antigravity IDE、主要エディタ拡張機能とブラウザ自動化"
date: 2026-11-28 19:40:00
updated: 2026-11-28 19:40:00
tags:
  - Antigravity
  - Gemini
  - MCP とツール連携
categories:
  - Antigravity 実践
series: antigravity
series_index: 13
description: "Antigravity IDE の Tab / Inline / Agent による 3 モダリティの操作体験、agy acp プロトコルを使った VS Code / JetBrains / Zed / Xcode など主要エディタへの統合方法、さらに /browser と Chrome DevTools MCP によるブラウザ自動検証の実践ワークフローを解説します。"
cover: /img/antigravity/13-ide-browser-cover.webp
---

日々のコーディングでは、コマンドラインと独立デスクトップアプリだけではまだ少し物足りない場面があります。業務コードを書くときは、大半の時間をエディタ画面と向き合って過ごします——インライン補完を打ち込みながら、赤・緑のインライン diff を確認し、コンパイラの赤波線エラーをその場で直す。さらにフロントエンドの画面や技術ブログの記事を修正したあとは、実際のブラウザで開いてレイアウトや画像、コンソールエラーの有無まで目視で確認する必要があります。

Antigravity は、エディタとブラウザという 2 つの工程を、自由に組み合わせられる 3 つの機能ブロックとして整理しています。

- **Antigravity IDE**：VS Code をベースに構築された独立型の AI-first IDE です。受動的な補完、局所的なインライン指示、協調型 Agent を 1 つの編集キャンバスに統合しています。
- **主要エディタ拡張機能 + `agy acp` プロトコル**：長年使い慣れた VS Code、JetBrains、Zed から乗り換えたくない場合でも、ACP プロトコル経由で同じ Agent 機能を既存のエディタへそのまま組み込めます。
- **ブラウザ自動検証**：内蔵の `/browser` コマンドや Chrome DevTools MCP を使い、「コード修正とビルド → 実ブラウザで DOM / コンソール / スクリーンショットを検証 → 問題があれば自動修正」という本物のクローズドループを構築できます。

本記事では、公式の `ide` ドキュメントとローカル環境の `agy v1.5.19` での実測結果を突き合わせながら、これら 3 つの選び方・つなぎ方・落とし穴の回避策を一気通貫で解説します。

<!-- more -->

![Antigravity IDE の 3 モダリティ、agy acp エディタエコシステム、ブラウザ検証クローズドループの全体像](/img/antigravity/13-ide-extensions-browser-map.webp)

---

## 1. Antigravity IDE：デスクトップ版と共存する 3 モダリティの編集体験

Antigravity IDE は、VS Code をベースに構築された独立型の AI-first 統合開発環境です。前の記事で紹介した Antigravity 2.0 デスクトップ版とは置き換わる関係ではなく、互いに補完しながら共存します。

- **プロジェクト設定とグローバル設定を完全に共有**：`<project-root>/.agents/` 配下の Rules、カスタム Skills、Plugins を自動検出して読み込む点は共通しており、`~/.gemini/config/` のグローバル設定もそのまま共有されます。CLI・デスクトップ版・IDE の間でルールを 3 重管理する必要はありません。
- **ランタイム成果物ディレクトリは完全に分離**：Antigravity IDE 自身の成果物と状態は専用の `antigravity-ide/` ディレクトリに保存されるため、`agy` CLI の `antigravity-cli/` やデスクトップ版の `antigravity/` と競合しません。

UI/UX の設計面でも、Antigravity IDE はすべての作業を 1 つのチャット欄へ押し込むのではなく、タスクの粒度に応じて性質の異なる 3 つの AI モダリティに分けています。

### 1. モダリティ A（受動予測）：Antigravity Tab

コーディング中に最も意識せず、かつ最も高頻度にお世話になるレイヤーです。Antigravity Tab はカーソル周辺のコード、開いているタブ、ターミナルの直近出力、さらに任意でクリップボードの内容まで踏まえ、次の編集意図をリアルタイムに予測して 1 つの `Tab` キーへ集約します。

- **Autocomplete と Supercomplete**：Autocomplete はカーソル位置から続くコードを補完します。Supercomplete はさらに一歩踏み込み、複数行にわたるまとまった diff 候補をポップアップで提示し、追加だけでなく削除や置換もまとめて提案します。
- **Tab to Jump**：構造体のフィールドや関数シグネチャを変更したあと、次に修正すべき箇所を先読みして提示します。`Tab` を 1 回押すだけで、カーソルが次の編集地点へ一気にジャンプします。
- **Tab to Import**：まだインポートしていないモジュールやシンボルをコード中に書いた場合、`Tab` で補完を受け入れると同時にファイル先頭へ必要な `import` 文を自動で追加します。
- **直感的なキー操作**：`Tab` で候補全体を受け入れ、`Esc` でキャンセルできます。予測の後半だけ採用したくない場合は、`Cmd+Right`（macOS）または `Ctrl+Right`（Linux）で単語単位に少しずつ受け入れられるため、行ごと消し直す手間がかかりません。

### 2. モダリティ B（局所指示）：Inline Command

`Cmd+I`（macOS）または `Ctrl+I`（Linux）でインライン指示ボックスを呼び出し、狙った箇所だけをピンポイントに変更するためのモードです。

- **コードブロックを選択して起動**：リファクタリング、例外処理の追加、ロジックの説明、書き換えなどを指示すると、AI は選択範囲内だけに厳密に限定して編集を行い、選択外のコードには一切手を付けません。
- **何も選択せずに起動**：現在のカーソル位置へ新しいコードを直接生成します。
- **特に相性の良い用途**：既存関数への docstring 追加、分かりやすいコメントの追記、単一関数の可読性改善など。サイドバーで長い対話を始める必要がなく、数秒でその場の作業が完結します。

### 3. モダリティ C（協調 Agent）：Sidebar Chat、Agent Mode、Planning Mode

変更が複数ファイルにまたがる場合や、コマンドを実行して動作検証まで行いたい場合は、サイドバー側の協調モダリティへ切り替えます。

- **Sidebar Chat**：質問やコンテキスト確認、設計方針の壁打ちを行うメインパネルです。
- **Agent Mode**：複数ステップにまたがる協調型 Agent です。自律的にコードを読み取り、複数ファイルを編集し、ビルドやテストコマンドを実行し、Web 検索や各種 MCP ツールを呼び出します。
- **Planning Mode**：影響範囲が読みにくい変更では、まず Planning Mode を使います。実際にファイルを書き換える前にステップごとの計画をレビュー・微調整できるため、大量に変更したあとで丸ごとロールバックする事態を防げます。

### 4. エディタ UI への 3 つのネイティブ統合ポイント

上記の 3 モダリティに加えて、Antigravity IDE はエディタ本来の UI の 3 箇所へ Agent 機能を直接埋め込んでいます。

| UI 統合ポイント | 表示位置 | 実務で省ける手間 |
| :--- | :--- | :--- |
| Inline Code Lenses | クラス定義・関数定義の直上 | 手動で範囲選択せずに Refactor / Write Tests / Explain Code をワンクリック起動 |
| Visual Diff Overlays | エディタのコードキャンバス上 | 提案された変更を赤・緑ハイライトでインライン表示し、ハンク単位でその場から Accept / Reject |
| Diagnostic Auto-Fix | コンパイルエラーの波線、lint 警告、Problems パネル | エラー内容をチャット欄へコピペせず、ワンクリックで Agent へ渡して修正案を生成・適用 |

日常開発では、3 モダリティの境界をはっきり使い分けるのが最も効率的です。ちょっとした補完やジャンプは Tab に任せ、単一関数のピンポイント修正は `Cmd+I` / `Ctrl+I`、複数ファイルにまたがるインターフェース変更やテスト実行まで含めた検証は Agent Mode に振り分けましょう。

---

## 2. エディタを変えたくない場合：主要拡張機能と `agy acp` プロトコルによるシームレス統合

現場のチームや熟練エンジニアの多くは、メインエディタを簡単には変えたくありません。Java や Go なら JetBrains の強力なリファクタリング機能とデバッガが手放せず、フロントエンドなら長年育ててきた VS Code の拡張機能チェーンが必須です。あるいは Zed、Xcode、Android Studio を日常の主戦場にしている方も多いでしょう。

Antigravity は自社 IDE への全面移行を強制していません。Agent の実行基盤を統一された **ACP（Agent Client Protocol）stdio サーバー**として切り出しているため、対応拡張機能またはネイティブ ACP サポートを備えたエディタからバックエンドで `agy acp` プロセスを起動するだけで、標準入出力上の JSON-RPC を介して同じモデル、Rules、Skills、MCP、サンドボックス機能をいつものエディタへそのまま統合できます。

### 1. ローカル実測：`agy acp --help` の主要オプション

手元の Linux 環境で `agy --version`（実測 `1.5.19`）と `agy acp --help` を確認したところ、エディタ連携で特によく使う主要オプションは次のとおりです。

```bash
agy acp \
  --stdio \
  --sandbox \
  --process-per-session \
  --ide-mcp-port 41234 \
  --add-dir ../shared-proto
```

各オプションの役割と実測時の注意点を整理します。

| オプション | 役割の説明 | 実測時の注意点 |
| :--- | :--- | :--- |
| `--stdio` | stdio 経由の JSON-RPC 通信を使用（デフォルトモード） | 多くのエディタ拡張から ACP プロセスを起動する際の標準経路 |
| `--ide-mcp-port` | ホスト IDE が公開するツール用 MCP サーバーのポートへ接続 | 公式仕様上、ローカルの `$PATH` に `nc` が必須（本環境の実測は `/usr/bin/nc`） |
| `--sandbox` | ターミナルサンドボックス制限を有効化 | コマンドの権限逸脱を防ぐため、拡張機能からの起動時にも付与を強く推奨 |
| `--process-per-session` | セッションごとに独立した worker プロセスを起動 | 複数ウィンドウの並列作業時にコンテキストと実行状態を分離し、混線を防止 |
| `--login` | ターミナル上で対話的に Google アカウントへログインして終了 | 初回接続時やトークン期限切れ時の ACP 認証に使用 |
| `--add-dir` | 追加のワークスペースディレクトリを指定（複数回指定可） | フロントエンドリポジトリから共通 proto ディレクトリを参照する際などに便利 |

### 2. 主要エディタ別の統合一覧

エディタごとに導入手順は少しずつ異なりますが、裏側で動くのはすべて同じ Antigravity エンジンとルール基盤です。

| エディタ | 最低バージョン要件 | 導入方法 | 主な統合機能 |
| :--- | :--- | :--- | :--- |
| VS Code | v1.90+ | Marketplace から公式拡張機能をインストール | `Cmd+L` / `Ctrl+L` サイドバーチャット、開いているファイルの認識、インライン diff、テーマ自動同期 |
| JetBrains 製品群 | 2026.2.1+ | `JetBrains AI > Settings > Agents` から登録 | IntelliJ IDEA、PyCharm、WebStorm、GoLand、CLion、Rider を網羅 |
| Zed | 0.140.0+ | ネイティブ ACP 統合設定 | 軽量・低遅延で `agy acp` の stdio プロセスへ直接接続 |
| その他の主要 IDE | ホスト側の対応に依存 | 拡張機能または汎用 ACP 設定 | Xcode、Android Studio、Visual Studio、Eclipse および任意の汎用 ACP クライアントに対応 |

{% note info %}
すでに `agy` CLI やデスクトップ版で `~/.gemini/config/AGENTS.md`、`.agents/rules/`、MCP Servers を整備済みであれば、VS Code / JetBrains / Zed から ACP 経由で接続した際もそのまま自動で再利用されます。エディタごとに設定を二重管理する必要はありません。
{% endnote %}

---

## 3. ブラウザ自動化：`/browser` と Chrome DevTools MCP によるクローズドループ検証

フロントエンドやフルスタック開発、さらには今まさに書いているような技術ブログ運用でも、最も陥りやすいのが「偽のグリーンシグナル」です。ローカルの `npm run build` はエラーゼロ、単体テストも全件パス、`hexo generate` も問題なく完了して一見完璧に見えるのに、デプロイしてブラウザで開いた瞬間に目視でしか気づけない事故が次々と見つかります。

- 画像の遅延読み込み（Lazy-load）やパス指定ミスにより、記事上にリンク切れのプレースホルダーが出ている。
- Mermaid フローチャートのノード文言にクォートなしの括弧やコロンが紛れ込んでおり、ビルド時には一切エラーにならないのに、ブラウザ描画時に大きな赤い `Syntax error in text` が出る。
- 横幅の広いテーブルがモバイル幅や記事本文コンテナを突き破り、不格好な横スクロールバーが出ている。
- HTML 自体は正常に出力されているものの、DevTools コンソールに JS Runtime Error がひっそり出ていたり、静的アセットが 404 を返していたりする。

そのため、画面表示に関わる変更では実ブラウザを必ず開発ループの中へ組み込むべきです。Antigravity では、性質の異なる 2 つのアプローチを補完的に使い分けられます。

### 1. アプローチ 1：内蔵 `/browser` コマンド + Browser Allowlist

ローカルのプレビュー URL（例：`http://127.0.0.1:4000`）をサッと開かせたい、オンラインの API ドキュメントを参照させたい、あるいはページのコンソールエラーを軽く確認したい——といった場面では、会話中から内蔵の `/browser` コマンドを使うのが最も手軽です。

Agent が検索やリンク遷移の過程で意図しないドメインへ移動してしまうのを防ぐため、Antigravity 2.0 デスクトップ版の設定には専用の **Browser Allowlist**（許可ドメイン一覧）が用意されています。アクセスを許可するドメイン（たとえば `localhost`、`127.0.0.1`、よく参照する公式ドキュメントサイトなど）を登録しておけば、ローカル検証の利便性を損なわずにナビゲーション範囲を安全に制限できます。

### 2. アプローチ 2：Chrome DevTools MCP による精密な自動検証

再現性があり、アサーションをスクリプトで記述でき、スクリーンショットのエビデンスまで残したい場合は、**Chrome DevTools MCP**（`chrome-devtools`）を接続する方が圧倒的に強力です。ローカル環境へ接続したあと、日々の検証で特によく連携させるツール群は次のとおりです。

- **ページライフサイクル**：`new_page` で新規タブを開き、`navigate_page` で既存タブを再利用して遷移し、検証完了後は `close_page` でタブを閉じる。
- **構造と状態の取得**：`take_snapshot` でアクセシビリティツリーを取得して要素を特定し、`evaluate_script` で JS スクリプトを注入して DOM やスタイルのアサーションを一括実行する。
- **ランタイム監査**：`list_console_messages` でフロントエンドのエラーや警告を確認し、`list_network_requests` で 4xx / 5xx の失敗リクエストを洗い出す。
- **視覚・パフォーマンスの最終確認**：`take_screenshot` でフルページまたはファーストビューのスクリーンショットを撮って目視チェックし、必要に応じて `lighthouse_audit` でパフォーマンスとアクセシビリティも点検する。

「コーディング + モダリティ選択 + ビルド + ブラウザによるクローズドループ検証」を 1 本の流れにまとめると、次のようになります。

{% mermaid %}
flowchart TD
    A["コーディングタスク開始"] --> B{"変更範囲の評価"}
    B -- "補完 / ちょっとしたジャンプ" --> C["Antigravity Tab"]
    B -- "単一関数 / 局所コメント" --> D["Inline Command (Cmd+I / Ctrl+I)"]
    B -- "複数ファイル改修 / 新機能" --> E["Agent Mode / agy acp 拡張"]
    C --> F["ローカルビルドしてプレビュー起動"]
    D --> F
    E --> F
    F --> G["/browser または Chrome DevTools MCP でプレビュー表示"]
    G --> H["1枚ずつスクロールして遅延画像を読み込み + evaluate_script 検証<br/>画像 / Mermaid SVG / テーブルはみ出しを確認"]
    H --> I["list_console_messages + list_network_requests<br/>+ take_screenshot による視覚確認"]
    I --> J{"すべての検証に合格？"}
    J -- "異常を検出" --> K["該当ソースを特定して自動修正"]
    K --> F
    J -- "全項目パス" --> L["close_page で一時タブを閉じローカルサーバーを停止"]
{% endmermaid %}

---

## 4. ローカル実測で蓄積したブラウザ自動検証の 3 つの実践ノウハウ

ここで紹介する 3 つはドキュメントの受け売りではなく、このブログ基盤や日々のフロントエンド開発で Chrome DevTools MCP を使い込み、実際に何度も落とし穴を踏んだ末に固まった実践手法です。

![agy acp の実測オプションと Chrome DevTools MCP によるブラウザ自動検証フロー](/img/antigravity/13-ide-browser-workflow-demo.webp)

### 1. `browser-tab-group` でセッションごとに自動グループ化し、普段使いの Chrome を散らかさない

普段仕事で使っている Chrome に Chrome DevTools MCP を接続すると、すぐに大きなストレスへ突き当たります。Agent が検証のたびにローカルプレビューのタブを 5〜6 枚開き、自分が資料調べやメール確認のために開いていたタブと一列に混ざってしまうのです。検証が終わるころには、どれが Agent の開いたタブで、どれが自分で残しておきたいタブなのか見分けがつかなくなります。

そこで筆者のローカル環境では、軽量な Skill（`~/.gemini/config/skills/browser-tab-group/` に配置）と小さなローカル Chrome 拡張機能、`session-tab-url.py` スクリプトを組み合わせて解決しています。

```bash
# 1. 現在の Antigravity セッションタイトルを解決し、グループ引数付きのローカル拡張遷移 URL を生成
python3 ~/.gemini/config/skills/browser-tab-group/scripts/session-tab-url.py \
  --url "http://127.0.0.1:4000/2026/11/28/antigravity/13-ide-editor-extensions-and-browser-automation/"
```

このコマンドは、`chrome-extension://<ext_id>/group.html?group=<セッションタイトル>&url=<対象URL>` のような遷移用 URL を出力します。これを `new_page` に渡すと、ローカル拡張機能が現在の Chrome ウィンドウ内に同名の Tab Group があるかを確認し、なければ現在のセッションタイトル名のタブグループを新規作成、すでにあれば既存グループへ自動で合流させたうえで対象ページへリダイレクトします。

続けて同じ一連のページを検証するときは、グループ内の既存タブに対して `navigate_page` を呼んで再利用すれば無駄なタブが増えません。すべての検証が終わったら `close_page` で閉じるだけで、普段使いのタブバーをきれいな状態に保てます。

{% note info %}
**発展編の実装ソースとマルチセッション分離**：`browser-tab-group` の完全な Chrome MV3 拡張ソースコード、`session-tab-url.py`、およびデバッグ用 Chrome をオンデマンド起動する stdio 遅延起動プロキシの実装は、[エンジニアリング実践 #2：MCP 遅延起動プロキシと Chrome セッションタブグループ](/ja/2026/11/28/antigravity/adv-02-mcp-lazy-proxy-and-chrome-tab-group/) で詳述しています。さらに複数セッションから同時にブラウザを操作する運用を行う場合は、[#5 マルチセッション並行 Chrome 操作の衝突防止とタブ所有権の分離](/ja/2026/11/30/antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state/) もあわせて参照してください。
{% endnote %}

### 2. 遅延読み込み画像の検証：一気に最下部へ飛ばず、1 枚ずつ `scrollIntoView` する

近年のフロントエンドや Hexo テーマ（Butterfly など）では、記事内画像に対してデフォルトで遅延読み込み（Lazy-load）が有効になっており、ビューポートに入るまでは `1x1` のプレースホルダー画像しか読み込まれていません。

最初、検証スクリプトを手軽に済ませようとして `window.scrollTo(0, document.body.scrollHeight)` で一気にページ最下部までスクロールしたところ、記事中盤の画像が軒並み `naturalWidth === 1` のリンク切れ扱いになって大量のアラートが上がりました。画像自体は正常なのに、一気に大きくスクロールしすぎたせいで途中画像に対するブラウザの `IntersectionObserver` や `scroll` コールバックが発火しなかったのです。

次のように、`evaluate_script` 内で 1 枚ずつビューポート中央へスクロールし、明示的に `scroll` イベントを発火させて読み込み完了を待つ形へ書き換えたところ、誤検知は完全にゼロになりました。

```javascript
async () => {
  const imgs = Array.from(document.querySelectorAll('article img'));
  for (const img of imgs) {
    img.scrollIntoView({ block: 'center', behavior: 'instant' });
    window.dispatchEvent(new Event('scroll'));
    await new Promise((r) => setTimeout(r, 250));
  }
  const broken = imgs
    .filter((img) => !img.complete || img.naturalWidth <= 1)
    .map((img) => ({ src: img.currentSrc || img.src, w: img.naturalWidth }));
  const overflowTables = Array.from(document.querySelectorAll('table'))
    .filter((t) => t.scrollWidth > t.parentElement.clientWidth + 2)
    .length;
  return { totalImgs: imgs.length, broken, overflowTables };
}
```

わずか 20 行足らずのスクリプトですが、ページ全体の遅延読み込み画像の正常性とテーブルの横はみ出しを 1 回で漏れなく検証できます。

### 3. 本番ログイン済みブラウザを全自動 Agent へそのまま繋がない

日常的に使っているブラウザには、社内 SSO、クラウドコンソール、GitHub、メール、決済管理画面などのログイン済み Cookie がそのまま残っています。高権限の自動化タスクへこのデフォルトコンテキストを丸ごと渡してしまうと、Agent が誤って危険なボタンを 1 回クリックしただけでも取り返しのつかない事故につながりかねません。

安全に分離するための運用習慣は 2 つあります。

- **許可リストで境界を固める**：デスクトップ版で **Browser Allowlist** を設定し、現在のデバッグに必要なローカルドメインと検証環境ドメインだけを許可します。
- **クリーンな隔離コンテキストでテストする**：Chrome DevTools MCP の `new_page` を使う際、クリーンな環境で試したいページや機密性の高いログイン状態を扱うページでは `isolatedContext` パラメータ（例：`isolatedContext: "audit"`）を明示的に渡します。これにより、デフォルトの Cookie やローカルストレージを共有しない完全独立のブラウザコンテキストが作成されます。なお、`chrome-extension://` 経由のタブグループ遷移 URL は `isolatedContext` と併用できないため、隔離コンテキストを使う場合は対象 URL を直接 `new_page` に渡してください。

---

## 5. IDE・拡張機能・ブラウザ自動化で最も踏みやすい 5 つの落とし穴

ここまでの仕組みを一通りつなぎ終えたあと、実際の運用でつまずきやすいのは次の 5 つのポイントです。

1. **`Cmd+I` の Inline Command で複数ファイルにまたがる大改修を無理にやらせる**
   Inline Command は「選択ブロック内だけに厳密に限定し、選択外へは一切手を出さない」ことを前提に設計されています。関数の引数を Inline Command で変更しても、別ファイルにある 6 箇所の呼び出し元までは自動で直してくれないため、コンパイルエラーが一気に噴き出します。単一ブロックの局所修正は Inline、呼び出しチェーンや複数ファイルに波及する変更は迷わず Agent Mode へ切り替えましょう。
2. **エディタから `agy acp` を起動する際に `--ide-mcp-port` の指定漏れや `nc` 未インストールに気づかない**
   軽量な Linux イメージやコンテナ環境で `agy acp` を設定すると、チャット自体は返答するのに「現在開いているファイル」や「Problems パネルのコンパイルエラー」を Agent がまったく認識してくれないケースがよく起きます。原因の大半は `--ide-mcp-port` の渡し忘れ、もしくはシステムに `netcat`（`$PATH` 上の `nc`）が入っておらず IDE 側の MCP ブリッジが疎通できていないことです。
3. **サードパーティ製エディタで `agy acp` を手動設定したときに `--sandbox` を付け忘れる**
   CLI やデスクトップ版では意識してターミナルサンドボックスを有効にしていても、他社エディタ側で ACP 起動コマンドを手書きする際につい `agy acp --stdio` だけで済ませてしまいがちです。その状態でクライアント側の自動承認まで緩めてしまうと、無防備なままコマンドが実行されてしまいます。デフォルトの起動引数として `--sandbox` と `--process-per-session` を必ず組み込んでおきましょう。
4. **ブラウザ検証で DOM の存在だけを見て、コンソールと実際のスクリーンショットを確認しない**
   「記事要素が描画された」というスクリプト検証だけでは、CommonMark の記号と太字指定が隣接して生の `**` が画面に露出する問題、CSS テーブルによるレイアウト崩れ、コンソールにひっそり出ているランタイム例外などを見逃します。`list_console_messages`、`list_network_requests`、`take_screenshot` を必ずセットで回し、スクリプト検証と視覚チェックの二重の安全網を張りましょう。
5. **検証後に一時タブやローカルプレビューサーバーを閉じ忘れる**
   Agent に検証を一通り回させたあとすぐコミットへ移ってしまうと、ブラウザ上に `127.0.0.1:4000` のゾンビタブが十数枚残り、バックグラウンドの `python3 -m http.server` や `hexo server` もポートを握ったままになります。次の検証でサーバーを立ち上げようとして `Address already in use` に引っかかるのは典型的なパターンです。`close_page` と一時プレビュープロセスの停止までを検証の締めくくり手順として習慣化しましょう。

---

## シリーズナビゲーション

- 目次：[Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)
- 前の記事：[Antigravity 2.0 デスクトップ版と Remote Control リモート制御](/ja/2026/11/28/antigravity/12-antigravity-desktop-and-remote-control/)
- 次の記事：[権限エンジン、OS ターミナルサンドボックスと企業ポリシーガバナンス](/ja/2026/11/28/antigravity/14-permissions-sandbox-and-enterprise-governance/)
