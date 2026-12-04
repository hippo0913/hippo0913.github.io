---
title: "Comprendre le RAG en un article : les principes techniques derrière la « mémoire externe » de l'IA"
date: 2026-04-07 14:05:00
updated: 2026-11-30 21:35:00
tags:
  - Contexte et règles
  - Ingénierie
categories:
  - Outils IA
series: claude-code-advanced
series_index: 11
description: "Le RAG (Retrieval-Augmented Generation) permet à un LLM de « consulter sa documentation » avant de répondre. Basé sur le Cookbook officiel d'Anthropic, cet article décrypte les principes du RAG, son implémentation minimale, l'optimisation Contextual Retrieval, et explique pourquoi Claude Code privilégie grep/glob et l'ingénierie du contexte."
cover: /img/covers/claude-workflow.webp
source_url: https://platform.claude.com/cookbook/capabilities-retrieval-augmented-generation-guide
---

> 💬 hippo : Le RAG est l'une des technologies les plus populaires de la couche applicative IA depuis 2024. Le problème fondamental qu'il résout est très simple : permettre aux grands modèles de langage de s'appuyer sur des sources vérifiables au lieu d'inventer de mémoire. En m'appuyant sur le guide RAG du Cookbook officiel d'Anthropic, je vous propose de tout comprendre d'une traite, des principes à l'implémentation.

---

## 1. Pourquoi a-t-on besoin du RAG ?

Les grands modèles de langage sont très puissants, mais souffrent de trois faiblesses majeures :

1. **Date limite des connaissances** : leurs données d'entraînement s'arrêtent à une date donnée ; ils ignorent par exemple ce qui s'est passé en 2024.
2. **Hallucinations** : lorsqu'ils doutent, ils inventent des réponses avec le plus grand sérieux.
3. **Impossibilité d'accéder aux données privées** : ils ne voient pas un seul mot des documents internes ou des bases de données de votre entreprise.

Le **RAG (Retrieval-Augmented Generation, ou génération augmentée de récupération)** vise précisément à résoudre ces trois limites. L'idée est très intuitive : **au lieu de demander au modèle de répondre de mémoire, on lui fait d'abord consulter des documents, puis répondre sur cette base**.

Pour prendre une analogie : un LLM qui répond directement, c'est un examen à livre fermé ; avec le RAG, c'est un examen à livre ouvert. Le livre ouvert ne garantit pas une meilleure note à tous les coups, mais il évite au moins d'inventer n'importe quoi.

<!-- more -->

---

## 2. Comment fonctionne le RAG ?

Le workflow du RAG se déroule en trois étapes : **Récupération (Retrieval) → Augmentation (Augmented) → Génération (Generation)**.

```text
Question de l'utilisateur
  ↓
[1. Recherche — Retrieval]   Convertir la question en vecteur et chercher le contenu le plus pertinent
  ↓
[2. Augmentation — Augmented] Injecter le contenu trouvé dans le prompt comme contexte
  ↓
[3. Génération — Generation]  Le LLM génère la réponse à partir de ce contexte
```

Chaque étape repose sur quelques concepts clés, passons-les en revue un par un :

### 2.1 Vectorisation (Embedding)

Il s'agit de transformer un passage de texte en un tableau de nombres (un vecteur) qui capture son sens sémantique. Deux textes au sens proche auront des vecteurs proches ; deux textes sans rapport auront des vecteurs éloignés.

Par exemple, « Qu'est-ce que le machine learning ? » et « Que signifie ML ? » expriment presque la même idée, leurs vecteurs sont donc très proches dans l'espace multidimensionnel ; en revanche, « Qu'est-ce que le machine learning ? » et « Qu'est-ce qu'on mange à midi ? » auront des vecteurs très éloignés.

Parmi les modèles d'embedding courants figurent `text-embedding-3-small` d'OpenAI ou `voyage-3` de Voyage AI.

### 2.2 Base de données vectorielle

C'est une base de données spécialisée dans le stockage et la recherche de vecteurs. Les plus répandues sont Pinecone, Weaviate, Chroma ou Milvus. Leur atout principal est la **recherche sémantique** : il ne s'agit pas d'une simple correspondance par mots-clés, mais d'une recherche basée sur le sens pour trouver les passages les plus pertinents.

### 2.3 Découpage en blocs (Chunking)

Il consiste à découper un long document en petits fragments (généralement de quelques centaines à un millier de tokens), puis à vectoriser et stocker chaque fragment séparément. Pourquoi ? Parce que si un document entier sert d'unité de recherche, la précision chute fortement : lorsqu'un utilisateur pose une question précise, il faut renvoyer le passage le plus pertinent, pas le document complet.

> 💬 hippo : Le chunking est l'étape la plus souvent négligée d'un système RAG, et pourtant celle qui a le plus d'impact. Des blocs trop grands nuisent à la précision de la recherche ; des blocs trop petits font perdre le contexte. Il n'existe pas de taille optimale universelle : il faut l'ajuster selon le type de documents et les schémas de requêtes.

---

## 3. À quoi ressemble un système RAG minimal ?

En s'inspirant du *Level 1 Basic RAG* du Cookbook d'Anthropic, voici une implémentation minimale en Python avec le SDK Anthropic et Voyage AI :

```python
import anthropic
import voyageai
import numpy as np

# 1. 准备知识库（一堆文档片段）
documents = [
    "RAG 是 Retrieval-Augmented Generation 的缩写。",
    "向量化（Embedding）把文字变成数字数组，捕捉语义。",
    "分块（Chunking）把长文档切成小段，便于精确检索。",
    # ... 更多文档片段
]

# 2. 向量化并存入知识库（文档侧标注 input_type="document"）
vo = voyageai.Client()
doc_embeddings = np.asarray(
    vo.embed(documents, model="voyage-3", input_type="document").embeddings,
    dtype=np.float32,
)
# 显式做 L2 归一化：只有单位向量的点积才严格等价于余弦相似度
doc_embeddings = doc_embeddings / np.linalg.norm(doc_embeddings, axis=1, keepdims=True)

# 3. 检索：把用户问题也向量化，找最相似的文档
def retrieve(query, top_k=2):
    query_vec = np.asarray(
        vo.embed([query], model="voyage-3", input_type="query").embeddings[0],
        dtype=np.float32,
    )
    query_vec = query_vec / np.linalg.norm(query_vec)
    similarities = np.dot(doc_embeddings, query_vec)  # 单位向量点积 = 余弦相似度
    top_indices = np.argsort(similarities)[-top_k:][::-1]
    return [documents[i] for i in top_indices]

# 4. 增强 + 生成：把检索结果塞进 prompt，让模型回答
client = anthropic.Anthropic()

def answer(query):
    contexts = retrieve(query)
    prompt = f"""基于以下参考资料回答问题。如果资料中没有答案，说"我不确定"。

参考资料：
{chr(10).join(f'- {c}' for c in contexts)}

问题：{query}"""

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=1024,
        messages=[{"role": "user", "content": prompt}]
    )
    return response.content[0].text

# 试试看
print(answer("RAG 是什么？"))
```

Correspondance avec les trois étapes clés :

| Étape | Emplacement dans le code | Ce qui est fait |
|-------|--------------------------|-----------------|
| Récupération | Fonction `retrieve()` | Vectorisation de la question → calcul de similarité avec les vecteurs de la base → retour du top-k |
| Augmentation | Construction du prompt dans `answer()` | Injection des fragments récupérés dans le prompt comme contexte |
| Génération | `client.messages.create()` | Claude génère une réponse à partir du contexte fourni |

> 💬 hippo : Deux petits réflexes d'ingénierie valent la peine d'être adoptés dès le départ : premièrement, `np.dot` n'est équivalent à la similarité cosinus que si les vecteurs sont **normalisés en norme L2 (vecteurs unitaires)** (`voyage-3` renvoie par défaut des vecteurs normalisés, mais si vous changez de modèle sans normaliser, les scores dériveront) ; deuxièmement, en production, utilisez une base de données vectorielle (Pinecone, Chroma, pgvector, etc.). La logique fondamentale reste exactement la même : **récupérer le contenu pertinent, l'injecter dans le prompt et laisser le modèle répondre** — aucune magie là-dedans.

---

## 4. Optimisations avancées du RAG

Un système minimal fonctionne, mais sa qualité reste souvent insuffisante. Le Cookbook d'Anthropic propose une progression d'optimisations très claire :

### 4.1 Du RAG basique à l'indexation par résumés

**Problème** : les blocs bruts d'un document peuvent contenir beaucoup de détails superflus, ce qui rend la recherche moins précise.

**Solution** : générer un court résumé pour chaque bloc et effectuer la recherche sur ces résumés. La correspondance est plus précise et le contenu renvoyé est mieux ciblé.

**Résultat** : dans les benchmarks d'Anthropic, la précision de bout en bout passe de 71 % à 81 %.

### 4.2 Réordonnancement (Reranking)

**Problème** : la recherche par similarité vectorielle n'est qu'un « pré-filtrage » et peut ramener des résultats peu pertinents.

**Solution** : ratisser d'abord plus large (récupérer le top-20, voire davantage), puis utiliser un LLM pour réordonner les candidats et ne conserver que les top-k les plus pertinents.

```python
import re

def rerank(query, candidates, top_k=3):
    """用 Claude 对候选结果重新排序，并兼容模型输出格式波动"""
    if not candidates:
        return []

    prompt = f"""对以下文档片段按与问题的相关性排序。
问题：{query}
候选片段：
{chr(10).join(f'{i+1}. {c}' for i, c in enumerate(candidates))}
返回最相关的 {top_k} 个片段编号，用逗号分隔。只返回数字。"""

    try:
        response = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=64,
            messages=[{"role": "user", "content": prompt}]
        )
        raw_text = response.content[0].text
    except Exception:
        # API 失败时回退到粗排结果，避免阻塞主链路
        return candidates[:top_k]

    # 用正则提取数字并做去重和越界校验，防止 LLM 多输出解释文字导致崩溃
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

### 4.3 Contextual Retrieval (recommandation officielle d'Anthropic)

Introduite par Anthropic en 2024, cette approche repose sur une idée simple : **ajouter du contexte à chaque bloc**.

Un chunking classique découpe brutalement le texte : une fois un passage extrait, tout ce qui le précédait et le suivait disparaît. Avec *Contextual Retrieval*, avant la vectorisation, on demande à un LLM de rédiger une brève « note contextuelle » pour chaque bloc :

```python
def contextualize(chunk, full_document):
    """给分块加上下文"""
    prompt = f"""<document>
{full_document}
</document>

这是文档中的一个片段：
<chunk>
{chunk}
</chunk>

请用一两句话说明这个片段在整篇文档中的上下文。只返回上下文说明，不要其他内容。"""

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=100,
        messages=[{"role": "user", "content": prompt}]
    )
    context = response.content[0].text
    return f"{context}\n{chunk}"  # 上下文 + 原始分块
```

En vectorisant ensemble `note contextuelle + bloc d'origine`, la précision de la recherche fait un bond spectaculaire. Selon les mesures d'Anthropic, **le taux d'échec de récupération diminue de 67 %**. Le coût reste également très bas : avec le *prompt caching*, il ne faut que 1,02 $ par million de tokens de documents.

### 4.4 Pistes de recherche avancées

- **GraphRAG** : remplace la recherche purement vectorielle par un graphe de connaissances, particulièrement efficace pour les questions exigeant un raisonnement multi-documents.
- **Agentic RAG** : laisse un agent IA décider de manière autonome « faut-il chercher, que chercher, et ai-je assez d'éléments ? », en itérant sur plusieurs tours jusqu'à obtenir une réponse satisfaisante.

> 💬 hippo : GraphRAG et Agentic RAG évoluent encore très vite, nous n'entrerons donc pas dans les détails ici. Pour la majorité des cas d'usage, la combinaison **Contextual Retrieval + Reranking** est déjà redoutablement efficace.

---

## 5. Cas d'usage et limites du RAG

### Quand utiliser le RAG ?

| Scénario | Description |
|----------|-------------|
| Questions-réponses sur une base documentaire d'entreprise | Les collaborateurs interrogent en langage naturel la documentation interne, les procédures et les FAQ |
| Assistant de support client | Répondre aux utilisateurs en s'appuyant sur la documentation produit plutôt que par de la conversation générique |
| Analyse de documents juridiques ou financiers | Retrouver les clauses pertinentes au sein de vastes corpus spécialisés |
| Questions-réponses sur une base de code | « Comment est implémentée la logique d'authentification dans ce projet ? » |

### Quand ne PAS utiliser le RAG ?

**Recommandation officielle d'Anthropic** : si votre base de connaissances fait moins de 200 000 tokens (environ 150 000 mots), injecter directement l'intégralité du contenu dans le prompt donne de meilleurs résultats que le RAG. La fenêtre de contexte de Claude est déjà très vaste ; inutile de monter une base vectorielle pour un petit jeu de données.

### Les limites du RAG

- **Le chunking brise le contexte** : un découpage net coupe les liens avec ce qui précède et ce qui suit (un problème que *Contextual Retrieval* atténue).
- **Similarité vectorielle ≠ compréhension sémantique** : parfois deux formulations différentes du même concept échappent à la recherche vectorielle ; à l'inverse, des mots identiques dans un autre sens peuvent provoquer un faux positif.
- **Coût de construction et de maintenance** : chaque mise à jour de la base de connaissances impose de recalculer les embeddings, et la stratégie de découpage demande un réglage continu.

---

## 6. Pour aller plus loin : pourquoi Claude Code n'utilise-t-il pas un RAG vectoriel traditionnel ?

Plus haut, nous avons listé les « questions-réponses sur une base de code » parmi les cas d'usage du RAG. Pourtant, si vous avez déjà utilisé Claude Code ou Antigravity (AGY), vous avez sans doute remarqué un fait contre-intuitif : **ils ne construisent pas de base de données vectorielle locale ; ils parcourent directement le code en temps réel avec des outils comme `grep`, `glob` et `read_file`.**

Ce n'est pas de la paresse : un dépôt de code a des propriétés d'ingénierie radicalement différentes d'une base documentaire classique :

1. **Le code change en permanence, un index vectoriel a toujours un train de retard** : il suffit d'éditer une ligne ou de changer de branche Git pour que les fichiers locaux basculent immédiatement. Maintenir un index vectoriel synchronisé en temps réel coûte cher et expose à des données périmées ; à l'inverse, `ripgrep` / `glob` scannent directement le disque en quelques millisecondes et reflètent toujours l'état exact.
2. **Un chunking fixe déchire la sémantique du code** : le code dépend fortement de définitions de symboles exactes, de déclarations de types, de chaînes d'appels et d'`import` inter-fichiers. Découper par nombre de tokens risque de séparer la signature d'une fonction de son implémentation ou d'omettre un middleware ou un fichier de configuration clé ; laisser l'agent localiser un symbole via `grep` puis remonter la chaîne d'appels par blocs entiers avec `read_file` offre un contexte bien plus complet.
3. **La recherche de code exige des correspondances exactes plutôt qu'une similarité floue** : pour savoir où `ErrNotFound` est géré ou quelle route utilise `AuthMiddleware`, les expressions régulières et la recherche exacte de chaînes sont nettement plus fiables que la similarité cosinus.
4. **Un coût réduit en sécurité et confidentialité** : inutile de découper tout un dépôt privé pour l'envoyer à une API d'embedding tierce ou à une base vectorielle distante ; tout est lu localement à la demande.

Cela dessine une répartition claire entre deux paradigmes de recherche :

| Critère | RAG vectoriel traditionnel (dont Contextual Retrieval) | Recherche agentique en temps réel (`grep`/`glob` + ingénierie du contexte) |
|---------|--------------------------------------------------------|----------------------------------------------------------------------------|
| Scénarios typiques | Procédures d'entreprise, docs support, grands corpus non structurés (PDF/Wiki) | Dépôts de code en évolution constante, fichiers de configuration locaux et analyse de journaux |
| Point fort | Reformulations sémantiques (« procédure de remboursement » ↔ « demande de frais de déplacement ») | Suivi exact de symboles, exploration itérative de proche en proche |
| Fraîcheur des données | Dépend d'une réindexation hors ligne ou quasi temps réel | Lecture directe du disque, zéro latence de fraîcheur |
| Poste de coût principal | Prétraitement, chunking, embeddings et maintenance de la base vectorielle | Gestion de la fenêtre de contexte à l'exécution et maîtrise du nombre d'appels d'outils |

> 💬 hippo : Dans un Coding Agent, « consigner la carte d'architecture dans `CLAUDE.md` / `AGENTS.md` + laisser l'agent explorer le code à jour via `grep`/`glob` » constitue en essence une forme plus légère de **recherche agentique et d'ingénierie du contexte**. Pour approfondir la boucle d'exécution et l'architecture d'échafaudage des Coding Agents, vous pouvez poursuivre avec [Comment fonctionne Claude Code](/fr/2026/03/25/ai-tools/official-docs/how-claude-code-works/) et [Comprendre l'Agent Harness en profondeur](/fr/2026/03/31/ai-tools/claude-code-harness-engineering/).

---

## 7. En résumé

| Point clé | En une phrase |
|-----------|---------------|
| Qu'est-ce que le RAG ? | Une technique qui fait « consulter sa documentation » au LLM avant de répondre |
| Flux principal | Récupération (trouver le contenu pertinent) → Augmentation (l'injecter dans le prompt) → Génération (répondre d'après le contexte) |
| Composants clés | Découpage en blocs (chunking), vectorisation (embedding), base de données vectorielle, recherche sémantique |
| Optimisations avancées | Indexation par résumés, réordonnancement (reranking), Contextual Retrieval |
| Quand ne pas l'utiliser | Base de connaissances < 200 000 tokens → injecter directement dans le prompt ; dépôts de code très évolutifs → privilégier la recherche agentique en temps réel |

**Ressources recommandées** :

- [Anthropic Cookbook: RAG Guide](https://platform.claude.com/cookbook/capabilities-retrieval-augmented-generation-guide) — Référence principale de cet article, avec le code d'implémentation complet et la méthodologie d'évaluation
- [Contextual Retrieval](https://www.anthropic.com/news/contextual-retrieval) — Méthode d'optimisation officielle d'Anthropic réduisant de 67 % le taux d'échec de récupération
---

## Navigation dans la série

- Sommaire : [Claude Code en Production — Sommaire](/fr/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Article précédent : [Protéger votre workflow Claude Code avec des Hooks](/fr/2026/04/18/ai-tools/claude-code-hooks-guard-workflow/)
- Pour aller plus loin : [Google Antigravity (AGY) · Guide pratique — Sommaire](/fr/2026/11/28/antigravity/antigravity-series-index/)
