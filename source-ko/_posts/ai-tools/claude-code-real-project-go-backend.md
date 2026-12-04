---
title: "Claude Code로 Go 백엔드 프로젝트 처음부터 구축하기"
date: 2026-04-07 12:00:00
updated: 2026-11-30 21:35:00
tags:
  - Claude Code
  - 엔지니어링 실전
categories:
  - AI 도구 시리즈
series: claude-code-advanced
series_index: 7
description: "Claude Code로 Go 1.22 + Gin + GORM 백엔드를 구축하는 전체 워크플로우 시연: CLAUDE.md 작성부터 레이어드 골격, CRUD API, JWT 미들웨어, 로컬 연동 테스트까지 단계별로 AI가 도운 부분과 사람이 개입해야 할 지점을 분석합니다."
cover: /img/covers/claude-practice.webp
---

앞선 글들에서 실전 시행착오와 활용 노하우를 다루었다면, 이번 글에서는 하나의 완성된 Go 백엔드 워크플로우 시연 사례로 그 내용을 하나로 엮어 보겠습니다.

기술 스택은 **Go 1.22 + Gin + PostgreSQL + GORM**을 선택했습니다. 목표는 IoT 디바이스 관리 백엔드의 1차 핵심 골격을 동작하는 수준까지 구축하는 것입니다. 구체적으로는 **레이어드 디렉터리 구조, 데이터 모델, Device CRUD API, JWT 및 로깅 미들웨어, 로컬 연동 테스트**까지 포함합니다(실시간 푸시, 알람 규칙 엔진 같은 복잡한 비즈니스 로직은 1차 스캐폴딩에 섞지 않고 후속 이터레이션으로 미룹니다). 아래에서는 단계별로 프롬프트를 어떻게 작성했는지, 핵심 코드는 어떤지, 어떤 지점에서 시행착오가 발생해 사람이 직접 개입해야 하는지, 그리고 어떤 영역은 Claude가 도와줄 수 없는지 차근차근 풀어 보겠습니다.

<!-- more -->

---

## 0단계: CLAUDE.md 작성하기

코드를 한 줄이라도 쓰기 전에 먼저 Claude에게 CLAUDE.md 초안을 생성하게 한 뒤 직접 다듬었습니다.

**잘못된 CLAUDE.md 예시**(너무 추상적이어서 Claude가 계속 되묻게 됩니다):

```markdown
# 프로젝트
Go 백엔드 프로젝트입니다. 코드를 깔끔하게 작성해 주세요.
```

**올바른 CLAUDE.md 예시**(구체적이고 실행 가능합니다):

```markdown
# 프로젝트 정보
- 언어: Go 1.22
- 프레임워크: Gin
- 데이터베이스: PostgreSQL (GORM)
- 프로젝트 구조: handler / service / repository / model 계층 분리

# 코드 컨벤션
- 에러 처리: internal/errors 패키지의 커스텀 에러 타입 사용
- 로깅: internal/logger 사용, fmt.Println 직접 호출 금지
- 네이밍: Go 표준 네이밍 규칙 준수, handler는 XxxHandler, service는 XxxService

# 주의 사항
- 모든 API는 반드시 auth 미들웨어를 통과할 것
- 데이터베이스 접근은 repository 계층을 통하며 handler에서 GORM 직접 호출 금지
- 설정값은 환경 변수에서 읽고 하드코딩 금지
```

차이는 분명합니다. "코드를 잘 작성해 달라"는 두루뭉술한 말은 아무 쓸모가 없지만, "모든 API는 auth 미들웨어를 거쳐야 한다" 같은 구체적인 규칙은 Claude의 동작을 확실하게 제어합니다. 이 CLAUDE.md를 작성하는 데 10분이 걸렸지만, 이후 모든 단계에서 반복적인 커뮤니케이션 비용을 크게 줄여 주었습니다.

---

## 1단계: 프로젝트 골격 잡기

**사용한 프롬프트**:

> Gin 프레임워크를 사용하는 Go 백엔드 프로젝트를 초기화해 주세요. handler / service / repository / model 계층으로 분리하고, main.go 진입점과 기본 디렉터리 구조를 생성해 주세요.

Claude가 완전한 디렉터리 구조와 설정 파일을 생성해 주었습니다.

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

Makefile도 함께 생성되었습니다.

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

**직접 수정한 부분**: 표준 Go 프로젝트 레이아웃인 `cmd/server/main.go`는 그대로 유지하고(위 `Makefile`과 일관성을 맞추기 위해), `.env.example`에서 누락된 데이터베이스 연결 문자열과 `JWT_SECRET` 플레이스홀더 항목을 덧붙였습니다.

**소요 시간**: 5분(직접 작성했다면 최소 30분)

---

## 2단계: 데이터 모델 정의

**사용한 프롬프트**:

> 다음 데이터 모델을 정의해 주세요. Device(디바이스, name·type·status 필드 포함), SensorData(센서 데이터, device_id·temperature·humidity·timestamp 포함). GORM 표준 방식으로 작성하고 CLAUDE.md의 레이어드 구조를 참고해 주세요.

수정 후의 Device 모델입니다.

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

**시행착오 1: Status 필드 타입**. Claude는 처음에 `Status`를 단순 `string`으로 작성했습니다. 동작은 하지만 타입 제약이 전혀 없습니다. 이를 커스텀 열거형 타입 `DeviceStatus`로 바꾸고 `IsValid()` 메서드를 추가해 service 계층에서 상태 값을 검증하도록 수정했습니다. 이로써 임의의 문자열이 저장되는 문제를 막을 수 있습니다.

**시행착오 2: SensorData의 timestamp 중복**. `gorm.Model`에는 이미 `CreatedAt`이 포함되어 있는데, SensorData 비즈니스 요구사항에 별도의 수집 타임스탬프가 필요했습니다. Claude가 자동으로 추가한 `Timestamp` 필드가 `CreatedAt`과 의미가 겹쳤기 때문에 `Timestamp`를 제거하고 `gorm.Model`이 기본 제공하는 시간 필드를 그대로 사용하도록 정리했습니다.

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

**소요 시간**: 10분(수정 포함)

---

## 3단계: CRUD API 구현

**사용한 프롬프트**:

> Device 모델의 전체 CRUD API를 구현해 주세요. 요구사항은 다음과 같습니다.
> 1. handler / service / repository 계층 구조를 따릅니다.
> 2. Gin의 라우트 그룹을 사용하고 auth 미들웨어(우선 플레이스홀더 미들웨어)를 적용합니다.
> 3. 에러 응답은 `{ "code": 40001, "message": "xxx" }` 통일 포맷을 사용합니다.
> 4. repository 계층을 mock 처리한 단위 테스트를 작성합니다.

이 단계에서 Claude는 약 400줄의 코드를 생성했고 계층 분리도 깔끔했습니다. 핵심 코드는 다음과 같습니다.

**Handler 계층**(목록 조회 API):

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

**통일된 에러 포맷**:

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
    ErrBadRequest = &AppError{HTTPStatus: http.StatusBadRequest, Code: 40001, Message: "요청 파라미터 오류"}
    ErrNotFound   = &AppError{HTTPStatus: http.StatusNotFound, Code: 40401, Message: "리소스를 찾을 수 없습니다"}
    ErrInternal   = &AppError{HTTPStatus: http.StatusInternalServerError, Code: 50001, Message: "서버 내부 오류"}
)
```

**수정 1: HTTP 상태 코드를 400으로 고정하면 안 됩니다**. 초안의 `Respond()`는 `http.StatusBadRequest`를 하드코딩해 두어서 `ErrNotFound`나 `ErrInternal`마저 HTTP 400을 반환하고 있었습니다. `AppError`에 JSON 직렬화에서 제외되는 `HTTPStatus` 필드를 추가한 뒤에야 비즈니스 에러 코드와 HTTP 상태 코드를 1:1로 정확히 매핑할 수 있었습니다.

**수정 2: 페이지네이션 기본값과 경계값 검증**. Claude가 생성한 `page`의 기본값은 `0`이었습니다. 하지만 페이지 번호가 0부터 시작하는 것은 직관에 어긋나고, 음수가 들어왔을 때 그대로 데이터베이스 쿼리로 전달되는 문제가 있었습니다. 기본값을 `1`로 바꾸고 경계값 보호 로직을 추가했습니다.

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

**테스트 코드**(mock repository 작성 시 `start > len(m.devices)`로 인해 slice panic이 발생하지 않도록 페이지네이션 경계 보호에 주의해야 합니다):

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

**소요 시간**: 15분(직접 작성했다면 최소 2시간)

---

## 4단계: 미들웨어 작성

**사용한 프롬프트**:

> 미들웨어 두 가지를 작성해 주세요.
> 1. auth 미들웨어: Header에서 Bearer token을 추출해 JWT를 검증하고, 사용자 정보를 context에 주입합니다.
> 2. 로깅 미들웨어: 각 요청의 메서드, 경로, 소요 시간, 상태 코드를 기록합니다.
> 기존 코드 스타일을 참고해 주세요.

Claude가 생성한 auth 미들웨어입니다.

```go
// internal/middleware/auth.go
func AuthMiddleware(jwtSecret string) gin.HandlerFunc {
    return func(c *gin.Context) {
        authHeader := c.GetHeader("Authorization")
        if authHeader == "" {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "code":    40101,
                "message": "인증 정보가 누락되었습니다",
            })
            return
        }

        tokenStr := strings.TrimPrefix(authHeader, "Bearer ")
        claims, err := parseToken(tokenStr, jwtSecret)
        if err != nil {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "code":    40101,
                "message": "유효하지 않거나 만료된 token입니다",
            })
            return
        }

        c.Set("userID", claims.UserID)
        c.Next()
    }
}
```

**시행착오: 시크릿 키 하드코딩**. Claude는 처음에 `jwtSecret`을 파일 내부 상수로 박아 두었습니다. 이를 설정(함수 파라미터)을 통해 주입받도록 수정하고, 설정 값은 다시 환경 변수에서 읽어 오도록 변경했습니다.

```go
// config/config.go
type Config struct {
    JWTSecret  string `env:"JWT_SECRET" required:"true"`
    DBHost     string `env:"DB_HOST" default:"localhost"`
    DBPort     string `env:"DB_PORT" default:"5432"`
    DBName     string `env:"DB_NAME" default:"l4_cloud"`
}
```

로깅 미들웨어는 별다른 시행착오가 없었습니다. Claude가 프로젝트에 이미 있던 `internal/logger`를 그대로 활용해 통일된 출력 포맷을 유지했습니다.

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

**소요 시간**: 10분

---

## 5단계: 통합 연동 테스트

이 단계에서는 실제로 실행 중인 서비스와 데이터베이스가 필요하기 때문에 Claude가 도울 수 있는 범위가 제한적입니다.

**PostgreSQL 실행**:

```bash
docker run -d --name l4-postgres \
  -e POSTGRES_PASSWORD=secret \
  -e POSTGRES_DB=l4_cloud \
  -p 5432:5432 \
  postgres:16
```

**테스트 실행**:

```bash
make test
# === RUN   TestListDevices
# --- PASS: TestListDevices (0.00s)
# === RUN   TestCreateDevice
# --- PASS: TestCreateDevice (0.00s)
# ok      l4_cloud/internal/handler   0.012s
```

**curl 테스트**:

```bash
# 디바이스 생성
curl -X POST http://localhost:8080/api/v1/devices \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"sensor-01","type":"temperature"}'

# 디바이스 목록 조회
curl http://localhost:8080/api/v1/devices?page=1&page_size=10 \
  -H "Authorization: Bearer <token>"
```

**시행착오: JSON tag 오타**. 첫 연동 테스트에서 API가 `device_id` 대신 `{"devie_id": 1}`을 반환했습니다. 처음 생성된 `SensorData` 구조체의 JSON tag가 `` `json:"devie_id"` ``로 잘못 들어가 있었기 때문입니다(위 2단계에 실린 코드는 수정 완료된 버전입니다). 이런 오타는 눈으로 읽을 때 쉽게 놓치지만, `curl`을 한 번 돌려 보면 즉시 드러납니다.

**시행착오: 빈 레코드와 데이터베이스 에러의 혼동**. 단건 디바이스를 조회할 때 모든 `err != nil`을 일괄적으로 404로 응답해 버리면 실제 데이터베이스 연결 장애가 가려집니다. 반대로 repository의 일부 분기가 `(nil, nil)`을 반환하면 그대로 직렬화할 때 문제가 생깁니다. 따라서 `gorm.ErrRecordNotFound`와 내부 서버 에러를 명확히 구분하고, 마지막 안전장치로 `device == nil` 체크까지 추가했습니다.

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

**소요 시간**: 30분

---

## 소요 시간 비교

| 단계 | 직접 작성 예상 시간 | Claude Code 활용 | 절감률 |
|---|---|---|---|
| 프로젝트 골격 | 30분 | 5분 | 83% |
| 데이터 모델 | 20분 | 10분 | 50% |
| CRUD API | 2시간 | 15분 | 87% |
| 미들웨어 | 1시간 | 10분 | 83% |
| 통합 연동 테스트 | 1시간 | 30분 | 50% |
| **합계** | **약 5시간** | **약 1시간 10분** | **약 76%** |

가장 큰 생산성 향상은 CRUD API에서 나왔습니다. 패턴이 정해져 있고 계층이 명확한 코드는 Claude가 거의 한 번에 정확히 작성해 줍니다. 반면 데이터 모델과 연동 테스트 단계는 절감 비율이 가장 낮았는데, 비즈니스 판단과 실제 환경 검증이 필요하기 때문입니다.

---

## Claude가 도와줄 수 없는 영역

솔직히 말해 아래 영역은 대부분 직접 처리했습니다. 경험상 간단한 판단 프레임워크를 정리해 보면 다음과 같습니다.

**Claude가 도울 수 있는 영역**(패턴이 명확하고 CLAUDE.md에서 추론 가능한 작업):
- 정형화된 패턴이 있는 코드(CRUD, 미들웨어, 설정 로딩)
- 프로젝트 골격과 디렉터리 구조
- 단위 테스트 및 mock 코드
- 원인이 명확한 버그 수정(에러 메시지를 그대로 붙여 넣어 주면 됩니다)

**Claude가 도울 수 없는 영역**(비즈니스 컨텍스트나 실제 환경 검증이 필요한 작업):

| 영역 | 도와줄 수 없는 이유 | 대응 전략 |
|---|---|---|
| 아키텍처 설계 | 기술 선택은 비즈니스 규모, 팀 역량, 운영 환경에 따라 달라집니다 | 의사결정은 직접 내리고 구현만 Claude에게 맡깁니다 |
| 비즈니스 임계값 | "얼마나 오래 오프라인이어야 이상 상태로 볼 것인가"는 AI가 알 수 없습니다 | 규칙은 직접 정의하고 판단 로직 작성만 Claude에게 맡깁니다 |
| 배포 설정 | Docker Compose, Nginx 설정은 실제 환경에서의 검증이 필수입니다 | 직접 작성하고 디버깅합니다 |
| 코드 아키텍처 리뷰 | "이 service가 너무 많은 책임을 지고 있다" 같은 판단은 주관적 영역입니다 | Claude가 찾아내지 못하므로 직접 리뷰합니다 |

**간단한 판단 기준**: 의사결정에 "회사에 디바이스가 몇 대인지", "QPS가 대략 어느 정도인지", "팀에서 누가 무엇을 담당하는지" 같은 정보가 필요하다면 Claude는 도와줄 수 없습니다. 반대로 "어떤 프레임워크를 쓰는지", "코드를 어떤 계층으로 나누는지", "네이밍 규칙이 무엇인지"만 알면 되는 결정이라면 CLAUDE.md를 잘 써 두는 것만으로 충분합니다.

---

## 핵심 경험 정리

**1. CLAUDE.md는 투자 대비 수익이 가장 높은 10분입니다.** 구체적으로 작성할수록 이후 모든 단계의 커뮤니케이션 비용이 줄어듭니다. "코드를 잘 작성해 달라"는 의미 없는 말이고, "handler에서 GORM을 직접 호출하지 않는다"가 실질적인 지시입니다.

**2. 레이어드 아키텍처는 AI 보조 개발에 본질적으로 잘 맞습니다.** 각 계층의 책임이 분명하면 프롬프트도 깔끔하게 쓸 수 있습니다("model 계층에 필드를 하나 추가해 달라", "handler에서 페이지네이션을 처리해 달라"). 반대로 스파게티 코드 프로젝트에서는 Claude도 어디서부터 손을 대야 할지 헤맵니다.

**3. 리뷰의 초점은 문법이 아니라 비즈니스 로직에 두어야 합니다.** Claude가 생성하는 코드는 문법 오류가 거의 없지만, 페이지네이션이 0부터 시작하는지 1부터 시작하는지, nil 포인터를 어떻게 처리할지 같은 비즈니스 경계 조건은 사람이 직접 검증해야 합니다. "먼저 작성하게 하고, 곧바로 curl로 한 번 실행해 보는" 습관을 들이는 것이 좋습니다.

---

## 시리즈 탐색

- 목차: [Claude Code 실전 심화 · 목차](/ko/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- 이전 글: [Claude Code 일상 SOP: 나의 표준 작업 절차](/ko/2026/04/07/ai-tools/claude-code-mindset-daily-sop/)
- 다음 글: [Claude Code로 블로그를 쓰는 전체 워크플로우](/ko/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)
