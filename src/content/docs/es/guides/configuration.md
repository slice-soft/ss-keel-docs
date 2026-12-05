---
title: Configuración
description: Configura tu aplicación ss-keel-core usando variables de entorno y KConfig.
---

ss-keel-core se configura mediante la estructura `KConfig` que se pasa a `core.New()`. Los valores vienen de variables de entorno, pero **no llames `os.Getenv` disperso por tus módulos**: carga todo una sola vez en `config/config.go` y propaga esa estructura.

## Patrón de Config

Crea `config/config.go` como punto único para leer variables de entorno. Cada módulo y servicio recibe un valor `config.Config`; no debe haber `os.Getenv` fuera de ese archivo.

```go
// config/config.go  ← único lugar que lee os.Getenv
package config

import (
    "os"
    "strconv"
)

type Config struct {
    // App
    ServiceName string
    Port        int
    Env         string

    // Base de datos (ss-keel-gorm / ss-keel-mongo)
    DatabaseURL string

    // Cache (ss-keel-redis)
    RedisURL string

    // Auth (ss-keel-jwt / ss-keel-oauth)
    JWTSecret string

    // Email (ss-keel-mail)
    SendGridAPIKey string
}

func Load() Config {
    port, _ := strconv.Atoi(getEnv("PORT", "3000"))

    return Config{
        ServiceName:  getEnv("SERVICE_NAME", "my-api"),
        Port:         port,
        Env:          getEnv("ENV", "development"),
        DatabaseURL:  mustGetEnv("DATABASE_URL"),
        RedisURL:     getEnv("REDIS_URL", "redis://localhost:6379"),
        JWTSecret:    mustGetEnv("JWT_SECRET"),
        SendGridAPIKey: os.Getenv("SENDGRID_API_KEY"),
    }
}

// getEnv retorna la variable o un valor por defecto.
func getEnv(key, fallback string) string {
    if v := os.Getenv(key); v != "" {
        return v
    }
    return fallback
}

// mustGetEnv hace panic al inicio si falta una variable obligatoria.
func mustGetEnv(key string) string {
    v := os.Getenv(key)
    if v == "" {
        panic("required environment variable not set: " + key)
    }
    return v
}
```

## Conectar config.Load() con la App

```go
// main.go
package main

import (
    "myapp/config"
    "myapp/auth"
    "myapp/users"
    "github.com/slice-soft/ss-keel-core/core"
)

func main() {
    cfg := config.Load() // ← se llama una sola vez

    app := core.New(core.KConfig{
        ServiceName: cfg.ServiceName,
        Port:        cfg.Port,
        Env:         cfg.Env,
    })

    // los módulos reciben cfg; no llaman os.Getenv
    app.Use(auth.New(cfg))
    app.Use(users.New(cfg))

    app.Listen()
}
```

## Patrón de módulo con Config

```go
// users/module.go
package users

import (
    "myapp/config"
    "github.com/slice-soft/ss-keel-core/core"
)

type Module struct {
    cfg config.Config
}

func New(cfg config.Config) *Module {
    return &Module{cfg: cfg}
}

func (m *Module) Register(app *core.App) {
    // usa campos de cfg directamente, sin os.Getenv
    repo    := NewRepository(m.cfg.DatabaseURL)
    service := NewService(repo, app.Logger())
    app.RegisterController(NewController(service))
}
```

Consulta la [guía de Logger](/es/guides/logger) para ver cómo inyectar y usar `app.Logger()` en servicios.

## Agregar campos para nuevos addons

Cuando añadas un addon, extiende `Config` con sus campos requeridos:

```go
type Config struct {
    // campos existentes...

    // ss-keel-storage
    S3Bucket    string
    S3Region    string
    AWSKeyID    string
    AWSSecret   string
}

func Load() Config {
    return Config{
        // campos existentes...

        S3Bucket:  mustGetEnv("S3_BUCKET"),
        S3Region:  getEnv("AWS_REGION", "us-east-1"),
        AWSKeyID:  mustGetEnv("AWS_ACCESS_KEY_ID"),
        AWSSecret: mustGetEnv("AWS_SECRET_ACCESS_KEY"),
    }
}
```

## Uso de archivo .env (desarrollo)

Para desarrollo local, carga un `.env` con [godotenv](https://github.com/joho/godotenv):

```bash
go get github.com/joho/godotenv
```

```go
// main.go
import "github.com/joho/godotenv"

func main() {
    // Carga .env solo en desarrollo; no falla si el archivo no existe
    _ = godotenv.Load()

    cfg := config.Load()
    // ...
}
```

Archivo `.env`:

```ini
SERVICE_NAME=my-api
PORT=3000
ENV=development
DATABASE_URL=postgres://user:pass@localhost:5432/mydb
REDIS_URL=redis://localhost:6379
JWT_SECRET=super-secret-dev-key
```

Agrega `.env` al `.gitignore` y versiona un `.env.example`:

```ini
# .env.example
SERVICE_NAME=my-api
PORT=3000
ENV=development
DATABASE_URL=postgres://user:pass@localhost:5432/mydb
REDIS_URL=redis://localhost:6379
JWT_SECRET=
```

## Modos de entorno

El campo `Env` controla comportamientos del framework:

| Valor | Docs OpenAPI | Formato de logs | Logs debug |
|---|---|---|---|
| `development` | Habilitado | Texto | Sí |
| `staging` | Habilitado | JSON | No |
| `production` | Deshabilitado | JSON | No |

```go
// cfg viene de config.Load()
core.KConfig{
    Env: cfg.Env, // "development" | "staging" | "production"
}
```

## Referencia completa de KConfig

```go
type KConfig struct {
    ServiceName   string     // visible en /health y OpenAPI info
    Port          int        // puerto HTTP, default: 3000
    Env           string     // controla visibilidad de docs y formato de log
    DisableHealth bool       // desactiva GET /health

    Docs DocsConfig
    CORS CORSConfig
    Server ServerConfig  // timeouts, proxy-header, trusted-proxies
}

type DocsConfig struct {
    Path        string       // default: "/docs"
    Title       string
    Version     string       // default: "1.0.0"
    Description string
    Contact     *DocsContact
    License     *DocsLicense
    Servers     []string     // "https://api.example.com - Descripción"
    Tags        []DocsTag
}
```

## Timeouts del servidor y proxies inversos

```properties
# Lectura de la petición completa (headers + body). Corta clientes lentos. Por defecto 30s.
server.read-timeout=${SERVER_READ_TIMEOUT:30s}
# Conexiones keep-alive inactivas. Por defecto 120s.
server.idle-timeout=${SERVER_IDLE_TIMEOUT:120s}
# Escritura de la respuesta. Desactivado por defecto: cortaría streams SSE y descargas grandes.
# server.write-timeout=60s

# Detrás de un proxy inverso (Railway, Fly, Nginx, un balanceador):
server.proxy-header=${SERVER_PROXY_HEADER:X-Forwarded-For}
server.trusted-proxies=${SERVER_TRUSTED_PROXIES:private}
```

Los valores del contexto (`Path`, `Params`, `Get`, `Query`, `IP`, `Body`) son
copias que puedes conservar después del handler. `server.zero-copy=true` hace que
Fiber devuelva vistas de sus buffers de petición —menos asignaciones, pero un
valor conservado después del handler (una goroutine, una caché, un exportador de
trazas) lee los bytes de otra petición. Actívalo solo si todo consumidor copia lo
que guarda (`strings.Clone`).

Las duraciones usan la sintaxis de Go (`30s`, `2m`, `1h30m`); un valor negativo desactiva el timeout.

Sin `server.proxy-header`, `c.IP()` —y con él el log de peticiones, la
auditoría, el DevPanel y `client.address` en las trazas— es la dirección del
par, que detrás de un proxy es el propio proxy. Con él, la IP del cliente sale
del header, pero solo si la petición llega desde uno de `server.trusted-proxies`
(IPs, CIDRs o `private` = loopback, RFC 1918, `100.64.0.0/10`, IPv6 ULA); el
header de cualquier otro se ignora. `X-Forwarded-For` se lee desde la derecha,
saltando los proxies de confianza, porque el cliente puede anteponerle
cualquier dirección. Definir el header sin proxies de confianza hace panic al arrancar.

Desde ss-keel-core v0.14.0.

## CORS

Toda App monta un middleware CORS. Sin propiedades `cors.*` permite cualquier
origen sin credenciales. Configúralo en `application.properties`:

```properties
cors.allow-origins=${CORS_ORIGINS:http://localhost:4200}
# Expresión regular contra el header Origin completo.
cors.allow-origins-pattern=https://([a-z0-9-]+\.)?example\.com
cors.allow-credentials=true
# Opcionales:
# cors.allow-headers=Authorization,Content-Type,X-Tenant-Slug
# cors.expose-headers=Content-Disposition
# cors.max-age=600
# cors.disabled=true      # cuando un gateway ya responde CORS
```

Un origen se permite si está en la lista, coincide con el patrón o pasa
`CORSConfig.AllowOriginsFunc` (en código). `cors.allow-credentials=true` necesita
orígenes explícitos: con `*` la App hace panic al arrancar nombrando las propiedades.

Desde ss-keel-core v0.13.0. Antes CORS estaba fijo en `*` y un segundo middleware
CORS nunca corría, porque el primero responde el preflight.

## Docker / entornos de contenedor

Cuando ejecutes en Docker, pasa variables con `docker run` o `docker-compose`:

```yaml
# docker-compose.yml
services:
  api:
    build: .
    ports:
      - "3000:3000"
    environment:
      SERVICE_NAME: my-api
      PORT: 3000
      ENV: production
      DATABASE_URL: postgres://user:pass@db:5432/mydb
      JWT_SECRET: ${JWT_SECRET}
```

```dockerfile
# Dockerfile
FROM golang:1.21-alpine AS builder
WORKDIR /app
COPY . .
RUN go build -o server ./cmd/server

FROM alpine:latest
COPY --from=builder /app/server /server
EXPOSE 3000
CMD ["/server"]
```
