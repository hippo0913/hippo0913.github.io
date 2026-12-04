---
title: "Claude Code でゼロから Go バックエンドプロジェクトを構築する"
date: 2026-04-07 12:00:00
updated: 2026-11-30 21:35:00
tags:
  - Claude Code
  - エンジニアリング実践
categories:
  - AI ツールシリーズ
series: claude-code-advanced
series_index: 7
description: "Claude Code で Go 1.22 + Gin + GORM バックエンドを構築する完全ワークフロー実例。CLAUDE.md の作成からレイヤー構成の雛形、CRUD API、JWT ミドルウェア、ローカル結合テストまで、各工程で AI が担う役割と人間が介入すべきポイントを解説します。"
cover: /img/covers/claude-practice.webp
---

これまでの記事では、落とし穴の経験や活用の考え方を解説してきました。本記事では、1 つの完結した Go バックエンド開発ワークフローの実例を通して、それらをすべてつなげてみます。

技術スタックには **Go 1.22 + Gin + PostgreSQL + GORM** を採用し、IoT デバイス管理バックエンドの初回コア雛形を動かすことを目標にします。対象範囲は、**レイヤー構成ディレクトリ、データモデル、Device CRUD API、JWT・ログミドルウェア、そしてローカル結合テスト**です（リアルタイムプッシュやアラートルールエンジンといった複雑な業務機能は後続のイテレーションに回し、初回のスキャフォールディングには混ぜません）。以下ではステップごとに、プロンプトの書き方、主要なコード、つまずきやすく人手の介入が必要な箇所、そして Claude では力不足な工程を詳しく分解して紹介します。

<!-- more -->

---

## ステップ 0：CLAUDE.md を書く

コードを 1 行も書き始める前に、まず Claude に CLAUDE.md のドラフトを生成させ、それを手動で調整しました。

**悪い CLAUDE.md の例**（曖昧すぎるため、Claude から何度も確認が入ります）：

```markdown
# プロジェクト
Go バックエンドプロジェクト。コードをきれいに書いてください。
```

**良い CLAUDE.md の例**（具体的で実行可能）：

```markdown
# プロジェクト情報
- 言語: Go 1.22
- フレームワーク: Gin
- データベース: PostgreSQL (GORM)
- ディレクトリ構成: handler / service / repository / model の 4 層分離

# コーディング規約
- エラーハンドリング: internal/errors パッケージのカスタムエラー型を使用
- ログ: internal/logger を使用し、fmt.Println は直接使わない
- 命名: Go 標準の命名規則に従い、handler は XxxHandler、service は XxxService

# 注意事項
- すべての API は auth ミドルウェアを通すこと
- DB 操作は repository 層経由で行い、handler から GORM を直接呼ばない
- 設定値は環境変数から読み込み、ハードコードしない
```

違いは明確です。「きれいなコードを書く」といった曖昧な指示は役に立ちませんが、「すべての API は auth ミドルウェアを通す」といった具体的なルールであれば Claude の振る舞いを確実に制約できます。この CLAUDE.md の作成に 10 分かかりましたが、その後の各ステップで繰り返しのやり取りにかかる時間を大きく削減できました。

---

## ステップ 1：プロジェクトの雛形を作る

**私のプロンプト**：

> Gin フレームワークを使った Go バックエンドプロジェクトを初期化してください。handler / service / repository / model のレイヤー構成にし、main.go のエントリーポイントと基本的なディレクトリ構造を作成してください。

Claude は一式のディレクトリ構造と設定ファイルを生成しました。

```text
l4_cloud/
├── cmd/server/main.go
├── internal/
│   ├── handler/
│   ├── service/
│   ├── repository/
│   ├── model/
│   ├── middleware/
│   └── errors/
├── config/
│   └── config.go
├── Makefile
├── go.mod
└── .env.example
```

Makefile もあわせて生成されました。

```makefile
.PHONY: build run test clean

build:
	go build -o bin/server ./cmd/server

run:
	go run ./cmd/server

test:
	go test ./... -v

clean:
	rm -rf bin/
```

**私が行った調整**：標準的な Go のレイアウトである `cmd/server/main.go`（上記の `Makefile` と整合）をそのまま維持しつつ、`.env.example` に不足していたデータベース接続文字列と `JWT_SECRET` のプレースホルダーを追記しました。

**所要時間**：5 分（すべて手書きすると最低でも 30 分）

---

## ステップ 2：データモデルを定義する

**私のプロンプト**：

> 以下のデータモデルを定義してください。Device（デバイス。name、type、status フィールドを持つ）、SensorData（センサーデータ。device_id、temperature、humidity、timestamp フィールドを持つ）。GORM の標準的な書き方で、CLAUDE.md のレイヤー構成に従ってください。

調整後の Device モデルは以下の通りです。

```go
// internal/model/device.go
package model

import "gorm.io/gorm"

type DeviceStatus string

const (
    DeviceStatusOnline  DeviceStatus = "online"
    DeviceStatusOffline DeviceStatus = "offline"
    DeviceStatusAlarm   DeviceStatus = "alarm"
)

func (s DeviceStatus) IsValid() bool {
    switch s {
    case DeviceStatusOnline, DeviceStatusOffline, DeviceStatusAlarm:
        return true
    default:
        return false
    }
}

type Device struct {
    gorm.Model
    Name   string       `json:"name" gorm:"not null"`
    Type   string       `json:"type" gorm:"not null"`
    Status DeviceStatus `json:"status" gorm:"type:varchar(20);default:'offline'"`
}
```

**落とし穴 1：Status フィールドの型**。Claude は最初、`Status` を素の `string` として書いていました。動作自体はするものの型による制約がありません。そこでカスタム列挙型の `DeviceStatus` に変更し、`IsValid()` メソッドを追加して service 層でステータス値を検証するようにしました。これにより、不正な文字列が書き込まれるのを防げます。

**落とし穴 2：SensorData の timestamp 重複**。`gorm.Model` にはもともと `CreatedAt` が含まれていますが、SensorData は業務上、独立した計測タイムスタンプを想定して定義していました。しかし Claude が自動で追加した `Timestamp` フィールドは `CreatedAt` と意味が重複していたため、`Timestamp` を削除して `gorm.Model` 標準の時刻を使う形に統一しました。

```go
// internal/model/sensor_data.go
package model

import "gorm.io/gorm"

type SensorData struct {
    gorm.Model
    DeviceID    uint    `json:"device_id" gorm:"index;not null"`
    Temperature float64 `json:"temperature"`
    Humidity    float64 `json:"humidity"`
}
```

**所要時間**：10 分（調整込み）

---

## ステップ 3：CRUD API を実装する

**私のプロンプト**：

> Device モデルに対して完全な CRUD API を実装してください。要件は以下の通りです。
> 1. handler / service / repository のレイヤー構成に従うこと
> 2. Gin のルートグループを使い、auth ミドルウェアを適用すること（まずはプレースホルダーのミドルウェアで可）
> 3. エラーレスポンスは `{ "code": 40001, "message": "xxx" }` の統一フォーマットにすること
> 4. repository 層をモックしたユニットテストを書くこと

このステップで Claude は約 400 行のコードを生成し、レイヤー分離もきれいにまとまっていました。主要なコードを抜粋します。

**Handler 層**（一覧取得エンドポイント）：

```go
// internal/handler/device.go
func (h *DeviceHandler) List(c *gin.Context) {
    page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
    pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))

    devices, total, err := h.service.List(page, pageSize)
    if err != nil {
        errors.Respond(c, errors.ErrInternal)
        return
    }

    c.JSON(http.StatusOK, gin.H{
        "data":  devices,
        "total": total,
        "page":  page,
    })
}
```

**統一エラーフォーマット**：

```go
// internal/errors/errors.go
package errors

import (
    "net/http"

    "github.com/gin-gonic/gin"
)

type AppError struct {
    HTTPStatus int    `json:"-"`
    Code       int    `json:"code"`
    Message    string `json:"message"`
}

func Respond(c *gin.Context, err *AppError) {
    status := err.HTTPStatus
    if status == 0 {
        status = http.StatusInternalServerError
    }
    c.JSON(status, err)
}

var (
    ErrBadRequest = &AppError{HTTPStatus: http.StatusBadRequest, Code: 40001, Message: "リクエストパラメータが不正です"}
    ErrNotFound   = &AppError{HTTPStatus: http.StatusNotFound, Code: 40401, Message: "リソースが見つかりません"}
    ErrInternal   = &AppError{HTTPStatus: http.StatusInternalServerError, Code: 50001, Message: "サーバー内部エラー"}
)
```

**修正 1：HTTP ステータスコードを 400 に固定しない**。初版の `Respond()` は `http.StatusBadRequest` をハードコーディングしていたため、`ErrNotFound` や `ErrInternal` でも HTTP 400 が返ってしまう状態でした。`AppError` に JSON シリアライズ対象外の `HTTPStatus` フィールドを追加することで、業務エラーコードと HTTP ステータスコードを 1 対 1 で対応づけられるようにしました。

**修正 2：ページネーションのデフォルト値と境界チェック**。Claude が生成した `page` のデフォルト値は `0` でしたが、0 始まりのページ番号は直感的ではなく、負数が渡された場合にそのままデータベースクエリへ流れてしまいます。そこでデフォルト値を `1` に変更し、境界値のガードを追加しました。

```go
page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
if page < 1 {
    page = 1
}
if pageSize < 1 || pageSize > 100 {
    pageSize = 20
}
```

**テストコード**（mock repository。`start > len(m.devices)` によるスライスの panic を防ぐため、ページ範囲外のガードを入れています）：

```go
// internal/handler/device_test.go
type mockRepo struct {
    devices []model.Device
}

func (m *mockRepo) List(page, pageSize int) ([]model.Device, int64, error) {
    total := int64(len(m.devices))
    start := (page - 1) * pageSize
    if start < 0 {
        start = 0
    }
    if start >= len(m.devices) {
        return []model.Device{}, total, nil
    }
    end := start + pageSize
    if end > len(m.devices) {
        end = len(m.devices)
    }
    return m.devices[start:end], total, nil
}
```

**所要時間**：15 分（すべて手書きすると最低でも 2 時間）

---

## ステップ 4：ミドルウェアを実装する

**私のプロンプト**：

> 次の 2 つのミドルウェアを作成してください。
> 1. auth ミドルウェア：Header から Bearer token を抽出し、JWT を検証してユーザー情報を context に注入する
> 2. ログミドルウェア：各リクエストのメソッド、パス、処理時間、ステータスコードを記録する
> 既存のコードスタイルに合わせてください。

Claude が生成した auth ミドルウェアは以下の通りです。

```go
// internal/middleware/auth.go
func AuthMiddleware(jwtSecret string) gin.HandlerFunc {
    return func(c *gin.Context) {
        authHeader := c.GetHeader("Authorization")
        if authHeader == "" {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "code":    40101,
                "message": "認証情報が不足しています",
            })
            return
        }

        tokenStr := strings.TrimPrefix(authHeader, "Bearer ")
        claims, err := parseToken(tokenStr, jwtSecret)
        if err != nil {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "code":    40101,
                "message": "token が無効または期限切れです",
            })
            return
        }

        c.Set("userID", claims.UserID)
        c.Next()
    }
}
```

**落とし穴：シークレットキーのハードコーディング**。Claude は最初、`jwtSecret` をファイル内に定数として直書きしていました。そこで設定オブジェクトから関数引数経由で注入する形に修正し、設定自体は環境変数から読み込むようにしました。

```go
// config/config.go
type Config struct {
    JWTSecret  string `env:"JWT_SECRET" required:"true"`
    DBHost     string `env:"DB_HOST" default:"localhost"`
    DBPort     string `env:"DB_PORT" default:"5432"`
    DBName     string `env:"DB_NAME" default:"l4_cloud"`
}
```

ログミドルウェアには特に落とし穴はなく、Claude はプロジェクト既存の `internal/logger` をそのまま使って、統一されたフォーマットで出力してくれました。

```go
// internal/middleware/logger.go
func LoggerMiddleware() gin.HandlerFunc {
    return func(c *gin.Context) {
        start := time.Now()
        c.Next()
        logger.Info("%s %s %d %v",
            c.Request.Method,
            c.Request.URL.Path,
            c.Writer.Status(),
            time.Since(start),
        )
    }
}
```

**所要時間**：10 分

---

## ステップ 5：結合テストとローカル動作確認

この工程では実際にサービスとデータベースを動かす必要があるため、Claude が手伝える範囲は限られます。

**PostgreSQL の起動**：

```bash
docker run -d --name l4-postgres \
  -e POSTGRES_PASSWORD=secret \
  -e POSTGRES_DB=l4_cloud \
  -p 5432:5432 \
  postgres:16
```

**テストの実行**：

```bash
make test
# === RUN   TestListDevices
# --- PASS: TestListDevices (0.00s)
# === RUN   TestCreateDevice
# --- PASS: TestCreateDevice (0.00s)
# ok      l4_cloud/internal/handler   0.012s
```

**curl による動作確認**：

```bash
# デバイスを作成
curl -X POST http://localhost:8080/api/v1/devices \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"sensor-01","type":"temperature"}'

# デバイス一覧を取得
curl http://localhost:8080/api/v1/devices?page=1&page_size=10 \
  -H "Authorization: Bearer <token>"
```

**落とし穴：JSON タグのタイポ**。初回の結合テスト時、API が `device_id` ではなく `{"devie_id": 1}` を返していました。原因は、最初に生成された `SensorData` 構造体の JSON タグが `` `json:"devie_id"` `` になっていたことです（ステップ 2 に掲載したのは修正後のコードです）。こうしたタイポは目視では見落としがちですが、curl を一度叩けばすぐに発覚します。

**落とし穴：レコード未検出とデータベースエラーの混同**。単一デバイスを取得する処理で、すべての `err != nil` を一律 404 で返してしまうと、本当のデータベース接続障害まで隠蔽してしまいます。また、repository 層の特定の分岐が `(nil, nil)` を返した場合、そのままシリアライズすると問題が起きます。そこで `gorm.ErrRecordNotFound` と内部エラーを明確に区別し、念のため `device == nil` のチェックも入れました。

```go
device, err := h.service.GetByID(id)
if err != nil {
    if stderrors.Is(err, gorm.ErrRecordNotFound) {
        errors.Respond(c, errors.ErrNotFound)
        return
    }
    errors.Respond(c, errors.ErrInternal)
    return
}
if device == nil {
    errors.Respond(c, errors.ErrNotFound)
    return
}
```

**所要時間**：30 分

---

## 所要時間の比較

| 工程 | すべて手書きの見積もり | Claude Code 使用 | 削減率 |
|---|---|---|---|
| プロジェクト雛形 | 30 min | 5 min | 83% |
| データモデル | 20 min | 10 min | 50% |
| CRUD API | 2 h | 15 min | 87% |
| ミドルウェア | 1 h | 10 min | 83% |
| 結合テスト・動作確認 | 1 h | 30 min | 50% |
| **合計** | **~5 h** | **~1 h 10 min** | **~76%** |

最も効率化できたのは CRUD API です。このように定型パターンが決まっており、レイヤー分離が明確なコードであれば、Claude はほぼ一発で正しく書き上げます。一方、データモデルと結合テストは削減率が最も低く、業務上の判断や実環境での検証が不可欠な工程であることがわかります。

---

## Claude が手助けできない工程

率直に言って、以下の工程はほぼ自分で対応しています。自分なりにシンプルな判断フレームワークを整理しました。

**Claude が手伝える領域**（パターンが明確で、CLAUDE.md から推論できるもの）：
- 定型パターンがあるコード（CRUD、ミドルウェア、設定読み込み）
- プロジェクトの雛形とディレクトリ構造
- ユニットテストとモックコード
- 既知のバグ修正（エラーメッセージをそのまま渡せばよいもの）

**Claude が手伝えない領域**（業務コンテキストや実環境での検証が必要なもの）：

| 工程 | なぜ手伝えないのか | 自分の対応策 |
|---|---|---|
| アーキテクチャ設計 | 技術選定は事業規模・チーム体制・運用条件に依存するため | 意思決定は自分で行い、実装を Claude に任せる |
| 業務上の閾値 | 「何分オフラインなら異常とみなすか」は AI にはわからないため | ルールを自分で定義し、判定ロジックの実装を Claude に任せる |
| デプロイ設定 | Docker Compose や Nginx の設定は実環境での検証が必須のため | 自分で記述・デバッグする |
| コードアーキテクチャのレビュー | 「この service は責務を持ちすぎている」といった判断は主観的なため | 自分でレビューする（Claude では気づけない） |

**シンプルな判断基準**：その意思決定に「自社にはデバイスが何台あるのか」「QPS はおおよそどれくらいか」「チームで誰が何を担当しているのか」といった情報が必要なら、Claude には任せられません。逆に「どのフレームワークを使うか」「コードをどうレイヤー分割するか」「命名規則は何か」だけで判断できるなら、CLAUDE.md をきちんと書いておけば十分です。

---

## 重要な学び

**1. CLAUDE.md は最も投資対効果の高い 10 分間です。** 具体的に書くほど、後続のあらゆる工程でコミュニケーションコストが下がります。「きれいなコードを書く」は無意味ですが、「handler から直接 GORM を呼ばない」は有効な指示になります。

**2. レイヤーアーキテクチャは AI 支援と相性が抜群です。** 各層の責務が明確であれば、「model 層にフィールドを追加して」「handler でページネーションを処理して」のようにプロンプトも簡潔に書けます。スパゲッティコードのプロジェクトでは、Claude も手の出しようがありません。

**3. レビューの重点はビジネスロジックに置き、文法面は基本的に信頼して問題ありません。** Claude が生成するコードには文法エラーがほとんどありませんが、業務上の境界条件（ページ番号を 0 始まりにするか 1 始まりにするか、nil ポインタをどう扱うか）は人間がチェックする必要があります。「まず書かせて、すぐ curl で動かして確認する」習慣を身につけるのが効果的です。

---

## シリーズナビゲーション

- 目次：[Claude Code 実践応用 · 目次](/ja/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 前の記事：[Claude Code の日常 SOP：私の標準作業フロー](/ja/2026/04/07/ai-tools/claude-code-mindset-daily-sop/)
- 次の記事：[Claude Code でブログを執筆・運用する完全ワークフロー](/ja/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)
