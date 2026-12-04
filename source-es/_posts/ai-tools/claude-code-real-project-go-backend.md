---
title: "Construir un backend en Go desde cero con Claude Code"
date: 2026-04-07 12:00:00
updated: 2026-11-30 21:35:00
tags:
  - Claude Code
  - Ingeniería Práctica
categories:
  - Herramientas de IA
series: claude-code-advanced
series_index: 7
description: "Demostración completa del flujo de trabajo con Claude Code para construir un backend en Go 1.22 + Gin + GORM: desde redactar CLAUDE.md hasta el esqueleto por capas, la API CRUD, el middleware JWT y las pruebas de integración locales, detallando en qué aporta la IA y dónde debe intervenir la persona."
cover: /img/covers/claude-practice.webp
---

En los artículos anteriores hablamos sobre problemas reales y criterios de uso; en este los conectamos todos mediante una demostración completa de flujo de trabajo para un backend en Go.

El stack elegido es **Go 1.22 + Gin + PostgreSQL + GORM**, con el objetivo de dejar operativo el esqueleto central de la primera iteración de un backend de gestión de dispositivos IoT: **estructura de directorios por capas, modelos de datos, API CRUD para Device, middleware de JWT y registros (logs), además de integración local** (dejando la lógica de negocio compleja, como envío en tiempo real o el motor de reglas de alertas, para iteraciones posteriores en lugar de mezclarla en el andamiaje inicial). A continuación desgloso el proceso paso a paso: cómo dar cada prompt, el código clave generado, los puntos problemáticos que requirieron intervención manual y las partes en las que Claude no puede ayudar.

<!-- more -->

---

## Paso 0: Escribir CLAUDE.md

Antes de escribir una sola línea de código, le pedí a Claude que generara un borrador inicial de `CLAUDE.md` y luego lo ajusté a mano.

**Mal ejemplo de CLAUDE.md** (demasiado vago; Claude te hará preguntas una y otra vez):

```markdown
# Proyecto
Proyecto backend en Go; escribe buen código.
```

**Buen ejemplo de CLAUDE.md** (concreto y ejecutable):

```markdown
# Información del proyecto
- Lenguaje: Go 1.22
- Framework: Gin
- Base de datos: PostgreSQL (GORM)
- Estructura del proyecto: arquitectura en capas handler / service / repository / model

# Convenciones de código
- Manejo de errores: usar tipos de error personalizados del paquete internal/errors
- Logs: usar internal/logger, no llamar directamente a fmt.Println
- Nomenclatura: convenciones estándar de Go; handler como XxxHandler, service como XxxService

# Restricciones clave
- Todas las API deben pasar por el middleware auth
- El acceso a base de datos pasa por la capa repository; los handlers no llaman a GORM directamente
- Toda la configuración se lee desde variables de entorno, sin valores hardcodeados
```

La diferencia es clara: una instrucción genérica como «escribe buen código» no sirve de nada, mientras que una regla concreta como «todas las APIs deben pasar por el middleware de auth» sí acota el comportamiento de Claude. Redactar este `CLAUDE.md` me llevó 10 minutos, pero me ahorró idas y vueltas repetitivas en todos los pasos siguientes.

---

## Paso 1: Esqueleto del proyecto

**Mi prompt**:

> Inicializa un proyecto backend en Go usando el framework Gin. Organízalo en capas handler / service / repository / model. Crea el punto de entrada main.go y la estructura básica de directorios.

Claude generó la estructura completa de directorios y los archivos de configuración:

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

También generó el `Makefile` de una vez:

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

**Ajustes que hice**: mantuve el diseño estándar de Go en `cmd/server/main.go` (coherente con el `Makefile` anterior) y aproveché para completar en `.env.example` la cadena de conexión a la base de datos y el marcador de posición `JWT_SECRET` que faltaban.

**Tiempo invertido**: 5 minutos (escrito a mano habría llevado al menos 30 minutos).

---

## Paso 2: Modelos de datos

**Mi prompt**:

> Define los siguientes modelos de datos: Device (dispositivo, con los campos name, type y status) y SensorData (datos de sensores, con device_id, temperature, humidity y timestamp). Usa el estilo estándar de GORM y sigue la estructura por capas definida en CLAUDE.md.

Modelo `Device` tras los ajustes:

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

**Problema 1: tipo del campo Status**. Al principio, Claude declaró `Status` como un `string` sin restricciones; aunque compilaba y funcionaba, carecía de control de tipos. Lo cambié a un tipo enumerado propio `DeviceStatus` y añadí `IsValid()` para validar el valor del estado en la capa `service` e impedir que se escriba cualquier cadena arbitraria.

**Problema 2: duplicación de timestamp en SensorData**. `gorm.Model` ya incluye `CreatedAt`; aunque desde el punto de vista de negocio `SensorData` suele plantearse con una marca temporal de captura independiente, el campo `Timestamp` que Claude añadió automáticamente se solapaba semánticamente con `CreatedAt`, así que eliminé `Timestamp` y opté por usar directamente las marcas de tiempo integradas de `gorm.Model`:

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

**Tiempo invertido**: 10 minutos (incluidos los ajustes).

---

## Paso 3: API CRUD

**Mi prompt**:

> Implementa la API CRUD completa para el modelo Device. Requisitos:
> 1. Seguir la separación por capas handler / service / repository
> 2. Usar un grupo de rutas de Gin con middleware de auth (por ahora un middleware provisional)
> 3. Devolver errores con el formato unificado `{ "code": 40001, "message": "xxx" }`
> 4. Escribir pruebas unitarias haciendo mock de la capa repository

En este paso Claude generó unas 400 líneas de código con una separación de capas muy limpia. Estos son los fragmentos clave:

**Capa Handler** (endpoint de listado):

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

**Formato unificado de errores**:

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
    ErrBadRequest = &AppError{HTTPStatus: http.StatusBadRequest, Code: 40001, Message: "Parámetros de solicitud inválidos"}
    ErrNotFound   = &AppError{HTTPStatus: http.StatusNotFound, Code: 40401, Message: "Recurso no encontrado"}
    ErrInternal   = &AppError{HTTPStatus: http.StatusInternalServerError, Code: 50001, Message: "Error interno del servidor"}
)
```

**Cambio 1: no fijar el código HTTP en 400**. La primera versión de `Respond()` tenía `http.StatusBadRequest` hardcodeado, lo que hacía que incluso `ErrNotFound` y `ErrInternal` devolvieran HTTP 400. Al añadir a `AppError` el campo `HTTPStatus` excluido de la serialización JSON, cada código de error de negocio queda emparejado con su código de estado HTTP correspondiente.

**Cambio 2: valores por defecto y validación de límites en la paginación**. Claude generó `page` con valor por defecto `0`, lo cual resulta poco intuitivo para una numeración de páginas y además dejaba pasar números negativos directamente a la consulta de base de datos. Lo cambié a valor por defecto `1` y agregué protección de límites:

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

**Código de pruebas** (mock de repository, con protección contra desbordamiento de paginación para evitar que `start > len(m.devices)` dispare un slice panic):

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

**Tiempo invertido**: 15 minutos (escrito a mano habría llevado al menos 2 horas).

---

## Paso 4: Middleware

**Mi prompt**:

> Escribe dos middlewares:
> 1. Middleware de auth: extraer el Bearer token del Header, validar el JWT e inyectar la información del usuario en el context
> 2. Middleware de registros (logs): registrar método, ruta, duración y código de estado de cada solicitud
> Mantén el estilo del código existente.

Middleware de auth generado por Claude:

```go
// internal/middleware/auth.go
func AuthMiddleware(jwtSecret string) gin.HandlerFunc {
    return func(c *gin.Context) {
        authHeader := c.GetHeader("Authorization")
        if authHeader == "" {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "code":    40101,
                "message": "Falta información de autenticación",
            })
            return
        }

        tokenStr := strings.TrimPrefix(authHeader, "Bearer ")
        claims, err := parseToken(tokenStr, jwtSecret)
        if err != nil {
            c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
                "code":    40101,
                "message": "Token inválido o expirado",
            })
            return
        }

        c.Set("userID", claims.UserID)
        c.Next()
    }
}
```

**Problema: clave secreta hardcodeada**. Inicialmente Claude dejó `jwtSecret` escrito como constante dentro del archivo. Lo modifiqué para inyectarlo desde la configuración (como parámetro de la función) y hacer que la configuración lo lea de las variables de entorno:

```go
// config/config.go
type Config struct {
    JWTSecret  string `env:"JWT_SECRET" required:"true"`
    DBHost     string `env:"DB_HOST" default:"localhost"`
    DBPort     string `env:"DB_PORT" default:"5432"`
    DBName     string `env:"DB_NAME" default:"l4_cloud"`
}
```

El middleware de registros no dio problemas: Claude reutilizó directamente `internal/logger` del proyecto, manteniendo un formato de salida uniforme:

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

**Tiempo invertido**: 10 minutos.

---

## Paso 5: Integración y pruebas locales

En esta fase la ayuda de Claude es limitada, ya que hace falta levantar el servicio real y la base de datos.

**Arrancar PostgreSQL**:

```bash
docker run -d --name l4-postgres \
  -e POSTGRES_PASSWORD=secret \
  -e POSTGRES_DB=l4_cloud \
  -p 5432:5432 \
  postgres:16
```

**Ejecutar las pruebas**:

```bash
make test
# === RUN   TestListDevices
# --- PASS: TestListDevices (0.00s)
# === RUN   TestCreateDevice
# --- PASS: TestCreateDevice (0.00s)
# ok      l4_cloud/internal/handler   0.012s
```

**Pruebas con curl**:

```bash
# Crear dispositivo
curl -X POST http://localhost:8080/api/v1/devices \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"sensor-01","type":"temperature"}'

# Consultar la lista de dispositivos
curl http://localhost:8080/api/v1/devices?page=1&page_size=10 \
  -H "Authorization: Bearer <token>"
```

**Problema: error tipográfico en una etiqueta JSON**. Durante la primera prueba de integración, el endpoint devolvió `{"devie_id": 1}` en lugar de `device_id`, porque en la versión inicial la estructura `SensorData` tenía escrita la etiqueta `` `json:"devie_id"` `` (en el Paso 2 aparece ya la versión corregida). Este tipo de erratas pasan muy fácilmente desapercibidas al revisar a simple vista, pero saltan de inmediato al ejecutar una petición con `curl`.

**Problema: mezclar registros inexistentes con errores de base de datos**. Al consultar un dispositivo por ID, devolver 404 para cualquier `err != nil` ocultaría fallos reales de conexión con la base de datos; por otro lado, si alguna rama del repository devuelve `(nil, nil)`, serializar directamente el resultado también provocaría problemas. Lo corregí separando explícitamente `gorm.ErrRecordNotFound` de los errores internos y añadiendo una comprobación de respaldo para `device == nil`:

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

**Tiempo invertido**: 30 minutos.

---

## Comparativa de tiempos

| Fase | Estimación manual | Con Claude Code | Ahorro |
|---|---|---|---|
| Esqueleto del proyecto | 30 min | 5 min | 83% |
| Modelos de datos | 20 min | 10 min | 50% |
| API CRUD | 2 h | 15 min | 87% |
| Middleware | 1 h | 10 min | 83% |
| Integración y pruebas locales | 1 h | 30 min | 50% |
| **Total** | **~5 h** | **~1 h 10 min** | **~76%** |

La mayor ganancia de productividad está en la API CRUD: en código con patrones bien definidos y capas claras, Claude casi siempre acierta a la primera. Los modelos de datos y la integración local son donde menos porcentaje se ahorra, porque requieren criterio de negocio y verificación en un entorno real.

---

## En qué fases no puede ayudar Claude

Siendo sincero, las siguientes fases prácticamente las hago yo mismo. Resumí un criterio sencillo para decidir:

**Dónde sí puede ayudar Claude** (patrones claros que pueden inferirse desde `CLAUDE.md`):
- Código con paradigmas repetitivos (CRUD, middleware, carga de configuración)
- Esqueleto del proyecto y estructura de directorios
- Pruebas unitarias y código de mocks
- Corrección de bugs conocidos (basta con pegarle el mensaje de error)

**Dónde no puede ayudar Claude** (requiere contexto de negocio o validación en el entorno real):

| Fase | Por qué no puede ayudar | Qué debes hacer |
|---|---|---|
| Diseño de arquitectura | La elección depende de la escala del negocio, la capacidad del equipo y las condiciones de operación | Toma tú las decisiones y deja que Claude las implemente |
| Umbrales de negocio | No sabe «cuánto tiempo sin conexión se considera una anomalía» | Define tú las reglas y deja que Claude escriba la lógica de evaluación |
| Configuración de despliegue | La configuración de Docker Compose y Nginx necesita validarse en un entorno real | Escríbela y depúrala tú mismo |
| Revisión arquitectónica del código | Determinar que «este service asume demasiadas responsabilidades» es un juicio subjetivo | Revisa tú el código; Claude no lo detectará |

**Regla rápida de decisión**: si tu decisión requiere saber «cuántos dispositivos tiene la empresa», «cuál es el QPS aproximado» o «qué miembro del equipo se encarga de cada parte», Claude no te podrá ayudar. Si solo requiere saber «qué framework usar», «cómo dividir las capas del código» o «qué convenciones de nombres seguir», basta con dejarlo bien escrito en `CLAUDE.md`.

---

## Lecciones clave

**1. `CLAUDE.md` son los 10 minutos con mayor retorno de inversión.** Cuanto más concreto lo escribas, menor será el coste de comunicación en cada fase posterior. «Escribe mejor código» no aporta nada; «el handler no llama directamente a GORM» sí es una instrucción efectiva.

**2. La arquitectura por capas encaja de forma natural con la asistencia de IA.** Cuando cada capa tiene responsabilidades claras, los prompts resultan mucho más fáciles de formular: «añade un campo a la capa model» o «gestiona la paginación en el handler». Si el proyecto es código espagueti, Claude tampoco sabrá por dónde empezar.

**3. Centra la revisión en la lógica de negocio; en la sintaxis normalmente puedes confiar.** El código generado por Claude rara vez tiene errores sintácticos, pero los casos límite de negocio (si la paginación empieza en 0 o en 1, o cómo manejar punteros nulos) requieren tu supervisión. Adopta el hábito de «dejarle escribir primero y verificar después con `curl`».

---

## Navegación de la serie

- Índice: [Claude Code en Producción · Índice de la Serie](/es/2026/04/07/ai-tools/claude-code-advanced-series-index/)
- Anterior: [SOP diario con Claude Code: mi procedimiento operativo estándar](/es/2026/04/07/ai-tools/claude-code-mindset-daily-sop/)
- Siguiente: [Flujo completo para escribir y gestionar un blog con Claude Code](/es/2026/04/07/ai-tools/claude-code-real-project-blog-workflow/)
