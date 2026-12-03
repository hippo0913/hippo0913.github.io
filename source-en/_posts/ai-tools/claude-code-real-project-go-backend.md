---
title: "Building a Go Backend from Scratch with Claude Code"
date: 2026-04-07 12:00:00
updated: 2026-11-30 21:35:00
tags:
  - Claude Code
  - Engineering
categories:
  - AI Tools
series: claude-code-advanced
series_index: 7
description: "An end-to-end walkthrough of building a Go 1.22 + Gin + GORM backend with Claude Code: from writing CLAUDE.md to layered scaffolding, CRUD APIs, JWT middleware, and local integration testing—breaking down what AI handles well and where humans need to step in."
cover: /img/covers/claude-practice.webp
---

The previous posts covered pitfalls and mindset. This one ties them together with a complete Go backend workflow from scratch.

The stack is **Go 1.22 + Gin + PostgreSQL + GORM**, and the goal is to ship the initial core skeleton of an IoT device management backend: **layered directory structure, data models, a Device CRUD API, JWT and logging middleware, and local integration testing** (leaving complex domain logic like real-time push and alerting rule engines for later iterations instead of cramming them into the initial scaffold). Below is the step-by-step breakdown: the exact prompts I used, the key code, the pitfalls that required manual intervention, and the parts where Claude can't help.

<!-- more -->

---

## Step 0: Write `CLAUDE.md`

Before writing a single line of application code, I asked Claude to draft a `CLAUDE.md`, then edited it by hand.

**A bad `CLAUDE.md`** (too vague—Claude will keep asking clarifying questions):

```markdown
# Project
Go backend project. Write good code.
```

**A good `CLAUDE.md`** (concrete and actionable):

```markdown
# Project Info
- Language: Go 1.22
- Framework: Gin
- Database: PostgreSQL (GORM)
- Project structure: layered into handler / service / repository / model

# Coding Conventions
- Error handling: use custom error types from internal/errors
- Logging: use internal/logger; never call fmt.Println directly
- Naming: standard Go conventions; XxxHandler for handlers, XxxService for services

# Guardrails
- All API routes must go through the auth middleware
- All database access goes through the repository layer; handlers never call GORM directly
- Read configuration from environment variables; never hardcode values
```

The difference is simple: vague slogans like "write good code" do nothing, whereas concrete rules like "all API routes must go through the auth middleware" directly constrain Claude's output. This `CLAUDE.md` took 10 minutes and saved repeated back-and-forth on every step that followed.

---

## Step 1: Project Scaffolding

**My prompt:**

> Initialize a Go backend project using Gin. Organize it into handler / service / repository / model layers. Create the `main.go` entry point and the base directory structure.

Claude generated the full directory layout and config files:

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

It generated the `Makefile` alongside it:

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

**My adjustments:** I kept the standard Go layout `cmd/server/main.go` (matching the `Makefile` above) and filled in the missing database connection string and `JWT_SECRET` placeholders in `.env.example`.

**Time spent:** 5 minutes (at least 30 minutes by hand)

---

## Step 2: Data Models

**My prompt:**

> Define these data models: `Device` (with `name`, `type`, and `status` fields) and `SensorData` (with `device_id`, `temperature`, `humidity`, and `timestamp` fields). Follow idiomatic GORM conventions and the layered structure in `CLAUDE.md`.

The adjusted `Device` model:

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

**Pitfall 1: Untyped `Status` field.** Claude initially typed `Status` as a raw `string`—it compiles, but offers zero type safety. I refactored it into a custom `DeviceStatus` enum type with an `IsValid()` method so the service layer can validate status values and reject arbitrary strings.

**Pitfall 2: Duplicate timestamp on `SensorData`.** `gorm.Model` already embeds `CreatedAt`. Although `SensorData` conceptually tracks a collection timestamp, the extra `Timestamp` field Claude added overlapped semantically with `CreatedAt`, so I dropped `Timestamp` and reused `gorm.Model`'s built-in timestamp instead:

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

**Time spent:** 10 minutes (including adjustments)

---

## Step 3: CRUD API

**My prompt:**

> Implement the full CRUD API for the `Device` model. Requirements:
> 1. Follow the handler / service / repository layering
> 2. Use a Gin route group with auth middleware (a placeholder middleware is fine for now)
> 3. Return errors in a uniform format: `{ "code": 40001, "message": "xxx" }`
> 4. Add unit tests with a mocked repository layer

Claude generated roughly 400 lines of cleanly layered code. Key snippets:

**Handler layer** (list endpoint):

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

**Uniform error format:**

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
    ErrBadRequest = &AppError{HTTPStatus: http.StatusBadRequest, Code: 40001, Message: "invalid request parameters"}
    ErrNotFound   = &AppError{HTTPStatus: http.StatusNotFound, Code: 40401, Message: "resource not found"}
    ErrInternal   = &AppError{HTTPStatus: http.StatusInternalServerError, Code: 50001, Message: "internal server error"}
)
```

**Fix 1: Don't hardcode HTTP 400.** The first draft of `Respond()` hardcoded `http.StatusBadRequest`, which caused `ErrNotFound` and `ErrInternal` to return HTTP 400 as well. Adding an unserialized `HTTPStatus` field (`json:"-"`) to `AppError` maps each application error code to its proper HTTP status code.

**Fix 2: Pagination defaults and bounds checks.** Claude defaulted `page` to `0`, which is counterintuitive for 1-indexed pagination and passes negative values straight through to the database query. I switched the default to `1` and added bounds clamping:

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

**Unit test** (mock repository—note the pagination bounds guard to prevent a slice panic when `start > len(m.devices)`):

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

**Time spent:** 15 minutes (at least 2 hours by hand)

---

## Step 4: Middleware

**My prompt:**

> Write two middleware functions:
> 1. Auth middleware: extract the Bearer token from the `Authorization` header, verify the JWT, and inject user info into the context
> 2. Logger middleware: log each request's method, path, latency, and status code
> Match the existing codebase style.

The auth middleware Claude generated:

```go
// internal/middleware/auth.go
func AuthMiddleware(jwtSecret string) gin.HandlerFunc {
    return func(c *gin.Context) {
        authHeader := c.GetHeader("Authorization")
        if authHeader == "" {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "code":    40101,
                "message": "missing authorization header",
            })
            return
        }

        tokenStr := strings.TrimPrefix(authHeader, "Bearer ")
        claims, err := parseToken(tokenStr, jwtSecret)
        if err != nil {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "code":    40101,
                "message": "invalid or expired token",
            })
            return
        }

        c.Set("userID", claims.UserID)
        c.Next()
    }
}
```

**Pitfall: Hardcoded JWT secret.** Claude initially declared `jwtSecret` as a package-level constant. I changed it to an injected function parameter backed by a config struct loaded from environment variables:

```go
// config/config.go
type Config struct {
    JWTSecret  string `env:"JWT_SECRET" required:"true"`
    DBHost     string `env:"DB_HOST" default:"localhost"`
    DBPort     string `env:"DB_PORT" default:"5432"`
    DBName     string `env:"DB_NAME" default:"l4_cloud"`
}
```

The logger middleware had no issues—Claude picked up the existing `internal/logger` package automatically and produced consistent output:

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

**Time spent:** 10 minutes

---

## Step 5: Integration Testing

Claude's value drops here because you need a live server and a real database.

**Start PostgreSQL:**

```bash
docker run -d --name l4-postgres \
  -e POSTGRES_PASSWORD=secret \
  -e POSTGRES_DB=l4_cloud \
  -p 5432:5432 \
  postgres:16
```

**Run unit tests:**

```bash
make test
# === RUN   TestListDevices
# --- PASS: TestListDevices (0.00s)
# === RUN   TestCreateDevice
# --- PASS: TestCreateDevice (0.00s)
# ok      l4_cloud/internal/handler   0.012s
```

**Smoke-test with `curl`:**

```bash
# Create a device
curl -X POST http://localhost:8080/api/v1/devices \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"sensor-01","type":"temperature"}'

# List devices
curl http://localhost:8080/api/v1/devices?page=1&page_size=10 \
  -H "Authorization: Bearer <token>"
```

**Pitfall: JSON tag typo.** On the first live test, the endpoint returned `{"devie_id": 1}` instead of `device_id` because the generated `SensorData` struct had a typo: `` `json:"devie_id"` `` (Step 2 above shows the fixed version). Typos like this slip right past visual review and show up immediately on a `curl` call.

**Pitfall: Conflating missing records with database errors.** When fetching a single device, blindly mapping every `err != nil` to HTTP 404 hides real database connection failures. Conversely, if a repository branch returns `(nil, nil)`, serializing it directly causes subtle bugs. I updated the handler to distinguish `gorm.ErrRecordNotFound` from internal errors and guard against `device == nil`:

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

**Time spent:** 30 minutes

---

## Time Breakdown

| Stage | Manual Estimate | With Claude Code | Time Saved |
|---|---|---|---|
| Project scaffolding | 30 min | 5 min | 83% |
| Data models | 20 min | 10 min | 50% |
| CRUD API | 2 h | 15 min | 87% |
| Middleware | 1 h | 10 min | 83% |
| Integration testing | 1 h | 30 min | 50% |
| **Total** | **~5 h** | **~1 h 10 min** | **~76%** |

The biggest speedup came from the CRUD API—patterned, cleanly layered code that Claude gets right almost on the first try. Data modeling and integration testing saw the smallest gains because they require domain judgment and live verification.

---

## Where Claude Can't Help

Honestly, I still handle the following stages myself. Here is a simple heuristic for dividing the work:

**Where Claude shines** (clear patterns inferable from `CLAUDE.md`):
- Boilerplate and patterned code (CRUD endpoints, middleware, config loading)
- Project scaffolding and directory layout
- Unit tests and mock implementations
- Fixing known bugs (paste the error output and let it iterate)

**Where Claude falls short** (requires business context or live environment verification):

| Area | Why Claude Can't Help | Your Move |
|---|---|---|
| Architecture design | Tech choices depend on traffic scale, team skills, and ops constraints | Make the call yourself; have Claude implement it |
| Business thresholds | It doesn't know how long an offline device takes to trigger an alert | Define the rules; let Claude write the validation logic |
| Deployment config | Docker Compose and Nginx configs need verification against real infrastructure | Write and debug them yourself |
| Architectural code review | Spotting that "this service owns too many responsibilities" is a judgment call | Review it yourself—Claude won't flag it |

**A simple rule of thumb:** If a decision depends on "how many devices we manage," "expected QPS," or "who owns which service," Claude can't make it. If it only depends on "which framework," "how layers are split," and "naming conventions," a solid `CLAUDE.md` is all it needs.

---

## Key Takeaways

**1. `CLAUDE.md` is the highest-ROI 10 minutes you will spend.** The more concrete your rules, the less friction you hit later. "Write good code" is noise; "handlers never call GORM directly" is an instruction Claude can follow.

**2. Layered architecture pairs naturally with AI assistance.** Clear boundaries make prompts trivial to write—"add a field to the model layer," "handle pagination in the handler." Give Claude spaghetti code and it will struggle just as much as a human.

**3. Focus your review on business logic, not syntax.** Claude rarely makes syntax errors, but edge cases (0-based vs. 1-based pagination, nil-pointer handling) are on you. Make "generate first, then verify with `curl`" a reflex.

---

## Series Navigation

- Index: [Claude Code in Practice · Series Index](/en/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Previous: [My Daily Claude Code SOP: A Repeatable Standard Workflow](/en/2026/04/07/ai-tools/claude-code-mindset-daily-sop/)
- Next: [My Complete Blogging Workflow with Claude Code](/en/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)
