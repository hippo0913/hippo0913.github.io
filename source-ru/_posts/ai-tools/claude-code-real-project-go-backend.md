---
title: "Go-бэкенд с нуля на Claude Code: пошаговый разбор"
date: 2026-04-07 12:00:00
updated: 2026-11-30 21:35:00
tags:
  - Claude Code
  - Инженерная практика
categories:
  - Инструменты ИИ
series: claude-code-advanced
series_index: 7
description: "Пошаговая сборка Go 1.22 + Gin + GORM бэкенда с Claude Code: от CLAUDE.md и CRUD API до JWT-middleware, тестов и границ участия человека."
cover: /img/covers/claude-practice.webp
---

В прошлых статьях мы разобрали типичные провалы и правила работы с контекстом. Теперь соберём всё воедино на сквозном примере разработки Go-бэкенда.

Стек: **Go 1.22 + Gin + PostgreSQL + GORM**. Задача — поднять рабочий каркас бэкенда для управления IoT-устройствами: **слоистую структуру каталогов, модели данных, CRUD API для Device, middleware для JWT и логов, плюс локальную интеграционную проверку** (сложные штуки вроде real-time пушей и движка алертов сознательно вынесены за пределы первой итерации). Ниже разбираю каждый шаг: какой промпт я давал, какой код получился, где пришлось вмешаться руками и где Claude вообще не помощник.

<!-- more -->

---

## Шаг 0: пишем CLAUDE.md

До первой строчки Go-кода я попросил Claude набросать черновик CLAUDE.md и сразу отредактировал его под реальные требования.

**Плохой CLAUDE.md** (слишком размытый — Claude будет постоянно переспрашивать):

```markdown
# Проект
Бэкенд на Go, пиши код получше.
```

**Хороший CLAUDE.md** (конкретный и исполнимый):

```markdown
# О проекте
- Язык: Go 1.22
- Фреймворк: Gin
- БД: PostgreSQL (GORM)
- Слои: handler / service / repository / model

# Стандарты кода
- Ошибки: кастомные типы из пакета internal/errors
- Логи: internal/logger, без прямых вызовов fmt.Println
- Именование: стандартный стиль Go, XxxHandler и XxxService

# Ограничения
- Все эндпоинты API проходят через auth middleware
- Доступ к БД только через repository; handler не вызывает GORM напрямую
- Конфигурация читается из переменных окружения, хардкод запрещён
```

Разница очевидна: лозунг «пиши код получше» не работает, а правило «все API проходят через auth middleware» реально направляет генерацию. На этот файл ушло 10 минут, и он сэкономил массу уточнений на каждом следующем шаге.

---

## Шаг 1: каркас проекта

**Мой промпт**:

> Инициализируй Go-бэкенд на Gin со слоями handler / service / repository / model. Создай точку входа main.go и базовую структуру каталогов.

Claude сгенерировал аккуратное дерево каталогов и базовые конфиги:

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

Вместе с деревом сгенерировался `Makefile`:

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

**Что я поправил**: оставил стандартную раскладку `cmd/server/main.go` (согласованную с `Makefile`) и дописал в `.env.example` недостающие плейсхолдеры для строки подключения к БД и `JWT_SECRET`.

**Время**: 5 минут (вручную минимум 30 минут).

---

## Шаг 2: модели данных

**Мой промпт**:

> Опиши модели данных: Device (поля name, type, status) и SensorData (поля device_id, temperature, humidity, timestamp). Используй стандартный стиль GORM и слои из CLAUDE.md.

Модель `Device` после моих правок:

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

**Грабли 1: тип поля Status**. Изначально Claude объявил `Status` как обычный `string` — код работал, но без типовой защиты. Я заменил его на перечислимый тип `DeviceStatus` с методом `IsValid()`, чтобы валидировать статусы в слое service и отсекать мусорные строки.

**Грабли 2: дублирование timestamp в SensorData**. В `gorm.Model` уже есть `CreatedAt`, а добавленное поле `Timestamp` дублировало его по смыслу. Я убрал `Timestamp` и оставил встроенную метку времени из `gorm.Model`:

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

**Время**: 10 минут с учётом правок.

---

## Шаг 3: CRUD API

**Мой промпт**:

> Реализуй полный CRUD API для модели Device. Требования:
> 1. Соблюдать слои handler / service / repository
> 2. Группа маршрутов Gin с auth middleware (пока заглушка)
> 3. Единый формат ошибок `{ "code": 40001, "message": "xxx" }`
> 4. Юнит-тесты с моком repository

Claude выдал около 400 строк чисто разделённого по слоям кода. Ключевые фрагменты:

**Слой Handler** (список устройств):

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

**Единый формат ошибок**:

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
    ErrBadRequest = &AppError{HTTPStatus: http.StatusBadRequest, Code: 40001, Message: "Некорректные параметры запроса"}
    ErrNotFound   = &AppError{HTTPStatus: http.StatusNotFound, Code: 40401, Message: "Ресурс не найден"}
    ErrInternal   = &AppError{HTTPStatus: http.StatusInternalServerError, Code: 50001, Message: "Внутренняя ошибка сервера"}
)
```

**Правка 1: нельзя хардкодить HTTP 400**. В первой версии `Respond()` всегда отдавал `http.StatusBadRequest`, из-за чего даже `ErrNotFound` и `ErrInternal` уходили с кодом 400. Добавление поля `HTTPStatus` (скрытого от JSON через `json:"-"`) выстроило точное соответствие между бизнес-кодами и HTTP-статусами.

**Правка 2: границы пагинации**. Claude поставил `page` по умолчанию в `0`, что неинтуитивно, а отрицательные значения вообще проваливались в запрос к БД. Поправил на `1` с проверкой границ:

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

**Тест** (мок repository с защитой от выхода за границы среза, чтобы не поймать panic при `start > len(m.devices)`):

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

**Время**: 15 минут (вручную минимум 2 часа).

---

## Шаг 4: middleware

**Мой промпт**:

> Напиши два middleware:
> 1. auth middleware: извлекает Bearer-токен из заголовка, проверяет JWT, кладёт userID в context
> 2. middleware логирования: пишет метод, путь, длительность и статус-код запроса
> Придерживайся стиля остального кода.

Сгенерированный `AuthMiddleware`:

```go
// internal/middleware/auth.go
func AuthMiddleware(jwtSecret string) gin.HandlerFunc {
    return func(c *gin.Context) {
        authHeader := c.GetHeader("Authorization")
        if authHeader == "" {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "code":    40101,
                "message": "Отсутствует заголовок авторизации",
            })
            return
        }

        tokenStr := strings.TrimPrefix(authHeader, "Bearer ")
        claims, err := parseToken(tokenStr, jwtSecret)
        if err != nil {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "code":    40101,
                "message": "Токен недействителен или истёк",
            })
            return
        }

        c.Set("userID", claims.UserID)
        c.Next()
    }
}
```

**Грабли: хардкод секрета**. Сначала Claude прописал `jwtSecret` константой прямо в файле. Я переделал на передачу через параметр из конфига, который грузится из переменных окружения:

```go
// config/config.go
type Config struct {
    JWTSecret  string `env:"JWT_SECRET" required:"true"`
    DBHost     string `env:"DB_HOST" default:"localhost"`
    DBPort     string `env:"DB_PORT" default:"5432"`
    DBName     string `env:"DB_NAME" default:"l4_cloud"`
}
```

С логированием проблем не было — Claude сразу подключил проектный `internal/logger`:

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

**Время**: 10 минут.

---

## Шаг 5: интеграционная проверка

На этом этапе польза от Claude ниже — нужен реально запущенный сервис и живая БД.

**Поднимаем PostgreSQL**:

```bash
docker run -d --name l4-postgres \
  -e POSTGRES_PASSWORD=secret \
  -e POSTGRES_DB=l4_cloud \
  -p 5432:5432 \
  postgres:16
```

**Прогоняем тесты**:

```bash
make test
# === RUN   TestListDevices
# --- PASS: TestListDevices (0.00s)
# === RUN   TestCreateDevice
# --- PASS: TestCreateDevice (0.00s)
# ok      l4_cloud/internal/handler   0.012s
```

**Проверяем через curl**:

```bash
# Создание устройства
curl -X POST http://localhost:8080/api/v1/devices \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"sensor-01","type":"temperature"}'

# Список устройств
curl http://localhost:8080/api/v1/devices?page=1&page_size=10 \
  -H "Authorization: Bearer <token>"
```

**Грабли: опечатка в JSON-теге**. На первом прогоне API вернул `{"devie_id": 1}` вместо `device_id` — в первой версии `SensorData` закралась опечатка `` `json:"devie_id"` `` (на шаге 2 выше уже исправленный вариант). Глазом такое легко пропустить, а один вызов `curl` ловит мгновенно.

**Грабли: смешивание 404 и ошибок БД**. Если при получении устройства по ID на любое `err != nil` отвечать 404, реальный отвал базы замаскируется под «не найдено». А если какая-то ветка repository вернёт `(nil, nil)`, сериализация сломается. Разделил `gorm.ErrRecordNotFound` и внутреннюю ошибку, плюс добавил проверку `device == nil`:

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

**Время**: 30 минут.

---

## Сравнение времени

| Этап | Вручную (оценка) | С Claude Code | Экономия |
|---|---|---|---|
| Каркас проекта | 30 мин | 5 мин | 83% |
| Модели данных | 20 мин | 10 мин | 50% |
| CRUD API | 2 ч | 15 мин | 87% |
| Middleware | 1 ч | 10 мин | 83% |
| Интеграционная проверка | 1 ч | 30 мин | 50% |
| **Итого** | **~5 ч** | **~1 ч 10 мин** | **~76%** |

Наибольший выигрыш пришёлся на CRUD API: шаблонный слоистый код Claude пишет почти с первого раза. На моделях и интеграции экономия скромнее, потому что там нужны бизнес-решения и проверка в живом окружении.

---

## Где Claude не поможет

Буду честен: часть задач я всё равно делаю сам. Граница простая:

**Где Claude силён** (чёткий шаблон, всё выводится из CLAUDE.md):
- Типовой код: CRUD, middleware, загрузка конфигов
- Скелет проекта и каталоги
- Юнит-тесты и моки
- Починка известных багов (достаточно принести текст ошибки)

**Где Claude бессилен** (нужен бизнес-контекст или живая среда):

| Задача | Почему не справляется | Ваша роль |
|---|---|---|
| Архитектура | Выбор зависит от нагрузки, команды и эксплуатации | Принимаете решение сами, реализацию отдаёте Claude |
| Бизнес-пороги | Он не знает, сколько минут офлайна считать аварией | Задаёте правила, Claude пишет логику |
| Конфиги деплоя | Docker Compose и Nginx требуют проверки в реальной среде | Пишете и отлаживаете сами |
| Архитектурное ревью | Оценка «этот сервис разросся» — зона инженерного суждения | Ревьюите сами, модель это не поймает |

**Простой тест**: если для решения нужно знать, сколько у компании устройств, какой ожидается QPS и кто за что отвечает — это ваша зона. Если достаточно знать фреймворк, слои и стиль именования — достаточно хорошо написанного CLAUDE.md.

---

## Главные выводы

**1. 10 минут на CLAUDE.md окупаются сильнее всего.** Чем конкретнее правила, тем меньше переделок. «Пиши код лучше» — пустой звук, а «handler не вызывает GORM напрямую» реально работает.

**2. Слоистая архитектура идеально ложится на работу с ИИ.** Когда границы слоёв чёткие, промпты получаются короткими: «добавь поле в model», «обработай пагинацию в handler». Со спагетти-кодом Claude справится плохо.

**3. На ревью смотрите бизнес-логику, а не синтаксис.** Синтаксических ошибок Claude почти не делает, зато граничные случаи (пагинация с 0 или 1, nil-указатели, статусы ошибок) нужно контролировать руками. Возьмите за правило: «сгенерировал → сразу прогнал через curl».

---

## Навигация по серии

- Оглавление: [Claude Code в продакшене · Оглавление](/ru/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Предыдущая статья: [Ежедневный SOP в Claude Code: стандартный рабочий цикл](/ru/2026/04/07/ai-tools/claude-code-mindset-daily-sop/)
- Следующая статья: [Блог на Claude Code: как я веду 30+ статей через Skills и Hooks](/ru/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)
