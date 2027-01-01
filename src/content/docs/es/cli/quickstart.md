---
title: Inicio Rápido
description: Crea, ejecuta y expande tu primer proyecto con Keel CLI usando el flujo recomendado.
---

## 1) Instala el CLI

```bash
go install github.com/slice-soft/keel@latest
keel --version
```

## 2) Crea un proyecto nuevo

Modo interactivo (recomendado):

```bash
keel new my-api
```

Modo automático (sin prompts):

```bash
keel new my-api --yes
```

:::caution[Si usas `--yes`]
El módulo usa la ubicación que diste en tu último `keel new` interactivo. Si no hay ninguna, es un placeholder (`github.com/my-github-user/<app>`): reemplázalo en `go.mod` y en los imports antes de publicar el repositorio.
:::

## 3) Entra al proyecto y ejecuta desarrollo

```bash
cd my-api
keel run dev
```

En proyectos nuevos, `keel.toml` suele incluir:

```toml
[scripts]
dev   = "air -c .air.toml"
build = "go build -o bin/my-api ./cmd/main.go"
test  = "go test ./..."
lint  = "golangci-lint run"
```

## 4) Genera tu primer módulo

```bash
keel generate module users
```

Esto crea el scaffold base del módulo, actualiza `cmd/main.go` con `app.Use(users.NewModule(appLogger))` y ejecuta `go mod tidy`.

Para generar también un repositorio, pasa `--gorm` o `--mongo`:

```bash
keel generate module users --gorm
```

Salida esperada (paths principales) para un módulo con persistencia:

- `internal/modules/users/users_module.go`
- `internal/modules/users/users_module_test.go`
- `internal/modules/users/users_dto.go`
- `internal/modules/users/users_entity.go`
- `internal/modules/users/users_service.go`
- `internal/modules/users/users_service_test.go`
- `internal/modules/users/users_controller.go`
- `internal/modules/users/users_controller_test.go`
- `internal/modules/users/users_repository.go`
- `internal/modules/users/users_repository_test.go`
- actualización de `cmd/main.go` con `app.Use(users.NewModule(appLogger, db))`

Si usas `--mongo`, el template del repository se genera con la implementación Mongo y `cmd/main.go` se cablea con `mongoClient` en lugar de `db`.

## 5) Verifica endpoints base

Con la app corriendo en desarrollo:

- `GET /health`
- `GET /docs`
- `GET /docs/openapi.json`
- `GET /hello` (si mantuviste `starter`)

> `ss-keel-core` no monta docs cuando `Env == "production"`.

## 6) Ejecuta más scripts del proyecto

```bash
keel run test
keel run build
```

## Flujo alterno: proyecto existente

Si ya tienes un proyecto Go y quieres adoptar `keel run`:

```bash
cd proyecto-existente
keel init
keel run test
```

`keel init` crea `keel.toml` y, según respuesta, también `.air.toml`.

## Siguientes pasos

- [Comando `new`](/es/cli/new/)
- [Comando `init`](/es/cli/init/)
- [Comando `generate`](/es/cli/generate/)
- [Comando `add`](/es/cli/add/)
- [Comando `run`](/es/cli/run/)
