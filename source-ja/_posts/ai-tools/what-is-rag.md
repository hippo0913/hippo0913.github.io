---
title: "1 本でわかる RAG：AI に「外部記憶」を持たせる技術原理"
date: 2026-04-07 14:05:00
updated: 2026-11-30 21:35:00
tags:
  - コンテキストとルール
  - エンジニアリング実践
categories:
  - AI ツールシリーズ
series: claude-code-advanced
series_index: 11
description: "RAG（検索拡張生成）とは、LLM が回答を生成する前にまず「資料を調べる」ための技術です。本記事では Anthropic 公式 Cookbook を参考に、RAG の仕組み、最小実装、Contextual Retrieval による最適化を分解し、さらに Claude Code がなぜ従来のベクトル RAG ではなく grep/glob とコンテキストエンジニアリングを重視するのかを比較解説します。"
cover: /img/covers/claude-workflow.webp
source_url: https://platform.claude.com/cookbook/capabilities-retrieval-augmented-generation-guide
---

> 💬 hippo：RAG は 2024 年以降、AI アプリケーション層で最も注目を集めている技術の 1 つです。解決しようとしている本質的な課題はシンプルで、LLM が質問に答えるときに記憶任せの当てずっぽうではなく「根拠に基づいて回答する」ようにすることです。本記事では、Anthropic 公式 Cookbook の RAG ガイドを参考に、原理から実装までを一通り解説します。

---

## 1. なぜ RAG が必要なのか

LLM は非常に強力ですが、大きく 3 つの弱点があります。

1. **知識のカットオフ**：学習データにはカットオフ（期限）があるため、2024 年に起きたことは知りません
2. **ハルシネーション（Hallucination）**：確信がない内容でも、もっともらしい嘘の回答をでっち上げてしまいます
3. **プライベートデータへのアクセス不可**：自社の社内ドキュメントやデータベースの中身は、一文字たりとも参照できません

RAG（Retrieval-Augmented Generation、検索拡張生成）は、まさにこの 3 つの課題を解決するための技術です。発想はとても直感的で、**モデルの記憶だけに頼って答えさせるのではなく、まず資料を検索させ、その資料に基づいて回答を生成させる**というものです。

たとえるなら、LLM にそのまま質問するのは「持ち込み不可のテスト」、RAG を組み合わせるのは「資料持ち込み可のテスト」のようなものです。持ち込み可だからといって必ず満点が取れるわけではありませんが、少なくとも根拠のないでっち上げは大きく減らせます。

<!-- more -->

---

## 2. RAG はどのように動作するのか

RAG のワークフローは、**検索（Retrieval）→ 拡張（Augmented）→ 生成（Generation）**の 3 ステップに分かれます。

```text
ユーザーの質問
  ↓
[1. 検索 Retrieval]  質問をベクトル化し、ナレッジベースから関連性の高い内容を取得
  ↓
[2. 拡張 Augmented]  見つけた内容をコンテキストとしてプロンプトに組み込む
  ↓
[3. 生成 Generation]  LLM がコンテキストをもとに回答を生成
```

それぞれのステップにはいくつかの中核概念が登場するため、1 つずつ解説します。

### 2.1 ベクトル化（Embedding）

テキストを数値の配列（ベクトル）に変換し、その意味（セマンティクス）を捉える処理です。意味が近い文章同士はベクトル空間上の距離が近くなり、意味が異なる文章同士は距離が遠くなります。

たとえば、「機械学習とは何か」と「ML とは」はほぼ同じ意味なので、高次元空間上で両者のベクトルは非常に近い位置に配置されます。一方、「機械学習とは何か」と「今日の昼ごはんは何を食べようか」では、ベクトルの距離が大きく離れます。

代表的な Embedding モデルとしては、OpenAI の `text-embedding-3-small` や Voyage AI の `voyage-3` などが挙げられます。

### 2.2 ベクトルデータベース

ベクトルを保存・検索するための専用データベースです。代表例として Pinecone、Weaviate、Chroma、Milvus などがあります。これらの強みは**セマンティック検索（意味検索）**にあり、単なるキーワードの一致ではなく、文章の意味に基づいて最も関連性の高いコンテンツを探し出せます。

### 2.3 チャンキング（Chunking）

長いドキュメントを小さな塊（通常は数百〜1,000 トークン程度）に分割し、チャンクごとにベクトル化して保存する処理です。なぜ分割が必要なのでしょうか。ドキュメント全体を 1 つの検索単位にしてしまうと、検索精度が大きく落ちてしまうからです。ユーザーが特定の質問をしているとき、返すべきなのはドキュメント全体ではなく、最も関連性の高い該当箇所です。

> 💬 hippo：チャンキングは RAG システムの中でも見落とされがちでありながら、精度への影響が最も大きい工程です。チャンクが大きすぎると検索精度が下がり、小さすぎると前後の文脈が失われます。万能な最適値は存在せず、ドキュメントの種類やクエリパターンに合わせて調整する必要があります。

---

## 3. 最小構成の RAG システムはどうなっているか

Anthropic Cookbook の Level 1 Basic RAG を参考に、Python + Anthropic SDK + Voyage AI で最小構成のシステムを実装すると次のようになります。

```python
import anthropic
import voyageai
import numpy as np

# 1. ナレッジベースを準備（ドキュメント断片のリスト）
documents = [
    "RAG は Retrieval-Augmented Generation の略称です。",
    "ベクトル化（Embedding）はテキストを数値配列に変換し、意味を捉えます。",
    "チャンク分割（Chunking）は長いドキュメントを小さな断片に分け、高精度な検索を可能にします。",
    # ... その他のドキュメント断片
]

# 2. ベクトル化してナレッジベースに格納（ドキュメント側は input_type="document" を指定）
vo = voyageai.Client()
doc_embeddings = np.asarray(
    vo.embed(documents, model="voyage-3", input_type="document").embeddings,
    dtype=np.float32,
)
# 明示的に L2 正規化を実施：単位ベクトルの内積のみがコサイン類似度と厳密に等価
doc_embeddings = doc_embeddings / np.linalg.norm(doc_embeddings, axis=1, keepdims=True)

# 3. 検索：ユーザーの質問もベクトル化し、最も類似したドキュメントを取得
def retrieve(query, top_k=2):
    query_vec = np.asarray(
        vo.embed([query], model="voyage-3", input_type="query").embeddings[0],
        dtype=np.float32,
    )
    query_vec = query_vec / np.linalg.norm(query_vec)
    similarities = np.dot(doc_embeddings, query_vec)  # 単位ベクトルの内積 = コサイン類似度
    top_indices = np.argsort(similarities)[-top_k:][::-1]
    return [documents[i] for i in top_indices]

# 4. 拡張 + 生成：検索結果を prompt に組み込み、モデルに回答させる
client = anthropic.Anthropic()

def answer(query):
    contexts = retrieve(query)
    prompt = f"""以下の参考資料に基づいて質問に回答してください。資料に答えがない場合は「わかりません」と答えてください。

参考資料：
{chr(10).join(f'- {c}' for c in contexts)}

質問：{query}"""

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=1024,
        messages=[{"role": "user", "content": prompt}]
    )
    return response.content[0].text

# 試してみる
print(answer("RAG とは何ですか？"))
```

3 つの主要ステップとコードの対応関係は次のとおりです。

| ステップ | コード上の位置 | 処理内容 |
|------|----------|----------|
| 検索 | `retrieve()` 関数 | 質問をベクトル化 → ナレッジベースのベクトルと類似度を計算 → top-k を返却 |
| 拡張 | `answer()` 内のプロンプト組み立て | 検索で取得したドキュメント片をコンテキストとしてプロンプトに埋め込む |
| 生成 | `client.messages.create()` | コンテキストをもとに Claude が回答を生成 |

> 💬 hippo：エンジニアリング上の細かいポイントとして、2 つ習慣づけておくと安心です。1 つ目は、`np.dot` がコサイン類似度と厳密に一致するのは、ベクトルが **L2 正規化（単位ベクトル化）**されている場合に限るという点です（`voyage-3` はデフォルトで正規化済みベクトルを返しますが、他のモデルへ差し替えた際に正規化を省くと結果がぶれます）。2 つ目は、本番環境ではベクトルデータベース（Pinecone、Chroma、pgvector など）を使うべきだという点です。もっとも、本質的なロジックは**「関連する情報を検索し、プロンプトに差し込んでモデルに答えさせる」**だけであり、特別な魔法はありません。

---

## 4. RAG の発展的な最適化

最小構成でも動作はしますが、実運用では精度が不十分なことが多いです。Anthropic Cookbook では、段階的な最適化のステップが整理されています。

### 4.1 基本 RAG → サマリーインデックス

**課題**：元のドキュメントチャンクには無関係な細部が多く含まれることがあり、検索で引っかかる断片が十分に研ぎ澄まされていない場合があります。

**解決策**：各チャンクに対して要約（サマリー）をあらかじめ生成しておき、検索時はその要約を使ってマッチングを行います。これにより一致精度が高まり、返される内容も焦点が絞られます。

**効果**：Anthropic の検証では、エンドツーエンドの正答率が 71% から 81% へと向上しました。

### 4.2 リランキング（Reranking）

**課題**：ベクトル類似度検索はあくまで「粗い絞り込み」であり、関連性の低い結果まで拾ってきてしまうことがあります。

**解決策**：まずは広めに検索して候補を集め（top-20 やそれ以上）、そのうえで LLM を使って候補を並べ替え（リランク）、最も関連性の高い top-k だけを残します。

```python
import re

def rerank(query, candidates, top_k=3):
    """Claude で候補結果を再ランキングし、モデル出力形式の揺らぎにも対応する"""
    if not candidates:
        return []

    prompt = f"""以下のドキュメント断片を、質問との関連性が高い順に並べ替えてください。
質問：{query}
候補の断片：
{chr(10).join(f'{i+1}. {c}' for i, c in enumerate(candidates))}
最も関連性の高い {top_k} 件の断片番号をカンマ区切りで返してください。数字のみを返すこと。"""

    try:
        response = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=64,
            messages=[{"role": "user", "content": prompt}]
        )
        raw_text = response.content[0].text
    except Exception:
        # API 失敗時は初回検索結果にフォールバックし、メイン処理をブロックしない
        return candidates[:top_k]

    # 正規表現で数字を抽出し、重複除去と範囲外チェックを行うことで、LLM の余計な説明文によるクラッシュを防止
    seen = set()
    selected = []
    for num in re.findall(r"\d+", raw_text):
        idx = int(num) - 1
        if 0 <= idx < len(candidates) and idx not in seen:
            seen.add(idx)
            selected.append(candidates[idx])
            if len(selected) == top_k:
                break

    return selected if selected else candidates[:top_k]
```

### 4.3 Contextual Retrieval（Anthropic 公式推奨）

Anthropic が 2024 年に提唱した手法で、核となるアイデアは**「各チャンクに文脈（コンテキスト）を付与する」**ことです。

通常のチャンキングは機械的な分割にすぎないため、切り出されたテキスト片からは前後の文脈がすっかり抜け落ちてしまいます。Contextual Retrieval では、ベクトル化する前に LLM を使って各チャンクの「コンテキスト説明」を生成します。

```python
def contextualize(chunk, full_document):
    """チャンクにコンテキストを付与する"""
    prompt = f"""<document>
{full_document}
</document>

これはドキュメント内のある断片です：
<chunk>
{chunk}
</chunk>

この断片がドキュメント全体の中で持つ文脈を 1〜2 文で説明してください。文脈の説明のみを返し、他の内容は含めないこと。"""

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=100,
        messages=[{"role": "user", "content": prompt}]
    )
    context = response.content[0].text
    return f"{context}\n{chunk}"  # コンテキスト + 元のチャンク
```

このように `コンテキスト説明 + 元のチャンク` をセットにしてベクトル化することで、検索精度が大幅に向上します。Anthropic の検証データによれば、**検索失敗率を 67% 低減**できました。コストも低く抑えられており、プロンプトキャッシュ（prompt caching）を併用すれば、ドキュメント 100 万トークンあたりわずか $1.02 で処理できます。

### 4.4 先端トレンド

- **GraphRAG**：純粋なベクトル検索の代わりにナレッジグラフを活用し、複数ドキュメントをまたぐ推論が必要な質問に強い手法です
- **Agentic RAG**：AI Agent 自身が「検索すべきか、何を検索するか、得られた情報で十分か」を自律的に判断し、納得いくまで複数ラウンドにわたって反復検索する手法です

> 💬 hippo：GraphRAG や Agentic RAG は今も急速に進化している領域のため、ここでは深掘りしません。ほとんどのユースケースでは、**Contextual Retrieval + Reranking** の組み合わせだけで十分に強力な性能を発揮します。

---

## 5. RAG の適用シーンと限界

### RAG を使うべきケース

| シーン | 説明 |
|------|------|
| 社内ナレッジベース QA | 社員が自然言語で社内ドキュメント、規定、FAQ を検索・質問する |
| カスタマーサポート Bot | 汎用的な雑談ではなく、製品ドキュメントに基づいてユーザーの質問に回答する |
| 法務・金融ドキュメント分析 | 大量の専門文書の中から該当条項や関連記述を検索する |
| コードベース QA | 「このプロジェクトの認証ロジックはどう実装されているか？」といった質問に答える |

### RAG を使うべきでないケース

**Anthropic 公式の推奨**：ナレッジベース全体が 200K トークン（約 15 万文字）未満であれば、RAG を組むよりも全文をそのままプロンプトに入れたほうがよい結果が得られます。Claude のコンテキストウィンドウはすでに十分大きいため、小規模なデータセットのためにわざわざベクトルデータベースを構築する必要はありません。

### RAG の限界

- **チャンキングによる文脈の分断**：機械的に分割すると前後のつながりが断たれてしまいます（Contextual Retrieval である程度緩和可能）
- **ベクトル類似度 ≠ 意味理解**：意味は近いのに言い回しが異なるせいで検索に引っかからないこともあれば、逆に同じ単語を含むだけで意味が異なる箇所が誤ってヒットすることもあります
- **構築・運用コスト**：ナレッジベースが更新されるたびに再ベクトル化が必要になり、チャンキング戦略の継続的なチューニングも求められます

---

## 6. 発展考察：なぜ Claude Code は従来のベクトル RAG を採用しないのか？

先ほど「コードベース QA」を RAG の適用シーンに挙げましたが、Claude Code や Antigravity（AGY）を使ったことがある方なら、直感に反する事実に気づいているはずです。**これらのツールはローカルにベクトルデータベースを構築せず、`grep`、`glob`、`read_file` といったツールを使ってコードをリアルタイムに直接探索しています。**

これは手抜きではなく、コードリポジトリと一般的なドキュメント型ナレッジベースとでは、エンジニアリング上の特性がまったく異なるためです。

1. **コードは極めて高頻度に変更されるため、ベクトルインデックスは必然的に遅れる**：コードを 1 行書き換えたり、Git ブランチを切り替えたりするだけで、ローカルファイルは即座に変わります。リアルタイムに同期し続けるベクトルインデックスを維持するのはコストが高く、古いデータ（ダーティデータ）を読み込むリスクも大きいです。一方、`ripgrep` や `glob` でディスクを直接スキャンすれば、ミリ秒単位で応答し、常に最新状態を参照できます。
2. **固定長チャンキングはコードのセマンティクスを分断してしまう**：コードは正確なシンボル定義、型宣言、呼び出しチェーン、ファイルをまたいだ `import` に強く依存します。トークン長で機械的に分割すると、関数シグネチャと実装が切り離されたり、重要なミドルウェアや設定ファイルが抜け落ちたりしがちです。Agent がまず `grep` でシンボルを見つけ、そこから呼び出しチェーンを辿って `read_file` でまとまりごと読み込むほうが、はるかに完全なコンテキストを得られます。
3. **コード検索では「曖昧な意味一致」より「正確な文字列一致」が重要**：`ErrNotFound` がどこでハンドリングされているか、どのルートに `AuthMiddleware` が適用されているかを調べる場面では、正規表現や完全一致検索のほうがベクトルのコサイン類似度よりも圧倒的に正確です。
4. **セキュリティとプライバシー面のコストが低い**：プライベートなコードベース全体をチャンク化して外部の Embedding API やリモートベクトル DB に送信する必要がなく、ローカルディレクトリから必要な箇所だけをオンデマンドで読み込めます。

こうした違いから、2 つの検索パラダイムの役割分担が明確に見えてきます。

| 観点 | 従来のベクトル RAG（Contextual Retrieval を含む） | Agentic リアルタイム検索（`grep`/`glob` + コンテキストエンジニアリング） |
|------|------------------------------------------|------------------------------------------------|
| 典型的なシーン | 社内規定、サポートドキュメント、PDF/Wiki などの大量の非構造化コーパス | リアルタイムに変化するコードリポジトリ、ローカル設定ファイル、ログ調査 |
| 検索の強み | 言い換えを含む意味マッチング（「経費精算フロー」で「出張費申請」をヒット） | 正確なシンボル追跡、芋づる式の複数ラウンド深掘り |
| データの鮮度 | オフラインまたは準リアルタイムでのインデックス再構築に依存 | ディスク上の最新状態を直接参照するため遅延ゼロ |
| コストの重心 | 事前のチャンキング、Embedding 生成、ベクトル DB の運用保守 | 実行時のコンテキストウィンドウ管理と Tool Call 回数の制御 |

> 💬 hippo：Coding Agent における「アーキテクチャの全体図を `CLAUDE.md` / `AGENTS.md` に書いておき、Agent 自身に `grep`/`glob` で最新コードを調べさせる」というアプローチは、本質的に軽量な **Agentic 検索とコンテキストエンジニアリング**です。Coding Agent のループ構造や足場（スキャフォールド）設計をさらに深掘りしたい方は、[Claude Code の動作原理](/ja/2026/03/25/ai-tools/official-docs/how-claude-code-works/) と [Agent Harness を深く理解する](/ja/2026/03/31/ai-tools/claude-code-harness-engineering/) もあわせてご覧ください。

---

## 7. まとめ

| ポイント | 一言まとめ |
|------|--------|
| RAG とは何か | LLM が回答を生成する前にまず「資料を調べる」ための技術 |
| コアフロー | 検索（関連情報を探す）→ 拡張（プロンプトに差し込む）→ 生成（コンテキストをもとに回答） |
| 主要コンポーネント | チャンキング、ベクトル化（Embedding）、ベクトルデータベース、セマンティック検索 |
| 発展的な最適化 | サマリーインデックス、リランキング、Contextual Retrieval |
| 使わない判断基準 | ナレッジベースが 200K トークン未満なら直接プロンプトへ投入。高頻度で更新されるコードベースには Agentic リアルタイム検索が適している |

**おすすめリソース**：

- [Anthropic Cookbook: RAG Guide](https://platform.claude.com/cookbook/capabilities-retrieval-augmented-generation-guide) — 本記事の主な参考文献。完全な実装コードと評価手法が掲載されています
- [Contextual Retrieval](https://www.anthropic.com/news/contextual-retrieval) — Anthropic 公式が提唱した検索最適化手法。検索失敗率を 67% 低減します
---

## シリーズナビゲーション

- 目次：[Claude Code 実践応用 · 目次](/ja/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 前の記事：[Hooks で Claude Code ワークフローを守る](/ja/2026/04/21/ai-tools/claude-code-hooks-guard-workflow/)
- 関連記事：[Google Antigravity (AGY) 実践ガイド · 目次](/ja/2026/11/28/antigravity/antigravity-series-index/)
