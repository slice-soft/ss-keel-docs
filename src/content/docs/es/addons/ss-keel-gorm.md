---
title: ss-keel-gorm
description: Addon oficial de persistencia relacional para Keel usando GORM y el contrato compartido de repositorio.
---

`ss-keel-gorm` es el addon oficial de persistencia relacional para Keel.

Expone `database.GormRepository[T, ID]`, que implementa el contrato de repositorio compartido usado por el runtime y los módulos de aplicación:

```go
contracts.Repository[T, ID, httpx.PageQuery, httpx.Page[T]]
```

Los motores soportados vienen del código real del addon en `ss-keel-gorm/database`:

- PostgreSQL
- MySQL
- MariaDB
- SQLite
- SQL Server
- Oracle

**Release estable actual:** `v1.10.1` (2026-12-05)

:::note[Si actualizas desde v1.7.1 o anterior]
v1.7.2 cambió SQLite a un driver en Go puro (cambian los parámetros de la DSN) y v1.8.0 agrega un span por query. Ver la [guía de migración](/es/migrations/ss-keel-gorm-1-8/).
:::

## Navega este addon

- [Resumen](/es/addons/ss-keel-gorm/overview/)
- [Instalacion](/es/addons/ss-keel-gorm/installation/)
- [Configuracion](/es/addons/ss-keel-gorm/configuration/)
- [Ejemplos](/es/addons/ss-keel-gorm/examples/)

## Instalación

```bash
keel add gorm
```

O manualmente:

```bash
go get github.com/slice-soft/ss-keel-gorm
```

## Bootstrap

Al ejecutar `keel add gorm`, el CLI crea `cmd/setup_gorm.go` y agrega una línea en `cmd/main.go`:

```go
// cmd/setup_gorm.go — creado por keel add gorm
package main

import (
	"github.com/slice-soft/ss-keel-core/config"
	"github.com/slice-soft/ss-keel-core/contracts"
	"github.com/slice-soft/ss-keel-core/core"
	"github.com/slice-soft/ss-keel-gorm/database"
)

// setupGorm initialises the database connection and registers a health checker.
// SQLite is used by default so a fresh project can run locally without external infrastructure.
func setupGorm(app *core.App, log contracts.Logger) *database.DBinstance {
	dbConfig := config.MustLoadConfig[database.Config]()
	dbConfig.Logger = log

	db, err := database.New(dbConfig)
	if err != nil {
		log.Error("failed to initialize database: %v", err)
	}
	app.RegisterHealthChecker(database.NewHealthChecker(db))
	return db
}
```

Lo siguiente se inyecta en `cmd/main.go`:

```go
db := setupGorm(app, appLogger)
defer db.Close()
```

Esto mantiene la inicialización aislada de `cmd/main.go`. Cada addon obtiene su propio archivo de setup.

Defaults útiles del addon:

- `Engine`: `sqlite`
- `DSN`: `./app.db`
- `MaxOpenConns`: `25`
- `MaxIdleConns`: `5`
- `ConnMaxLifetime`: `30m`
- `ConnMaxIdleTime`: `15m`
- `SSLMode`: `disable`
- `TimeZone`: `UTC`

## Configuración generada

Cuando instalas `ss-keel-gorm` con `keel add gorm`, el CLI agrega estas claves generadas:

| application.properties | .env | Default | Propósito |
|---|---|---|---|
| `database.engine` | `DATABASE_ENGINE` | `sqlite` | Motor de base de datos usado por `database.New(...)`. Soporta valores como `postgres`, `mysql`, `mariadb`, `sqlite`, `sqlserver` y dialectors registrados por addons. |
| `database.url` | `DATABASE_URL` | `./app.db` | Connection string o path SQLite usado por el bootstrap generado `setupGorm`. |

Snippet generado:

```properties
database.engine=${DATABASE_ENGINE:sqlite}
database.url=${DATABASE_URL:./app.db}
```

## Ejemplo oficial

El repositorio oficial de ejemplos incluye `ss-keel-examples/examples/08-gorm-postgres`, que demuestra:

- `database.New(...)`
- `db.AutoMigrate(...)`
- `database.NewHealthChecker(...)`
- rutas CRUD respaldadas por GORM

## EntityBase

`ss-keel-gorm` incluye un struct `EntityBase` listo para usar que puedes embeber en cualquier entidad GORM para obtener `ID`, `CreatedAt` y `UpdatedAt` con las etiquetas GORM correctas ya configuradas:

```go
// database.EntityBase
type EntityBase struct {
    ID        string `json:"id"         gorm:"primaryKey"`
    CreatedAt int64  `json:"created_at" gorm:"autoCreateTime:milli"`
    UpdatedAt int64  `json:"updated_at" gorm:"autoUpdateTime:milli"`
}
```

`CreatedAt` y `UpdatedAt` almacenan Unix en **milisegundos**. El hook `BeforeCreate` de GORM se ejecuta automáticamente antes de cada inserción y asigna un nuevo UUID v4 a `ID` si el campo está vacío — no necesitas generar IDs manualmente.

Ejemplo de uso:

```go
import "github.com/slice-soft/ss-keel-gorm/database"

type ProductEntity struct {
    database.EntityBase
    Name  string
    Price float64
}
```

Al llamar `repo.Create(ctx, &product)`, GORM ejecuta `BeforeCreate` que genera un UUID para `product.ID` (si está vacío) y luego asigna `CreatedAt` y `UpdatedAt` al tiempo actual en milisegundos.

## Wrapper de repositorio generado por el CLI

Cuando ejecutas `keel generate repository users/product --gorm`, la forma del template oficial es:

```go
type ProductEntity struct {
    database.EntityBase
    Name string `json:"name"`
}

type ProductRepository struct {
    *database.GormRepository[ProductEntity, string]
    log contracts.Logger
}

func NewProductRepository(log contracts.Logger, db *database.DBinstance) *ProductRepository {
    return &ProductRepository{
        GormRepository: database.NewGormRepository[ProductEntity, string](db),
        log:            log,
    }
}
```

Esto mantiene el comportamiento específico de GORM dentro del paquete del módulo mientras sigue exponiendo los métodos genéricos del repositorio.

## Comportamiento CRUD

`database.GormRepository[T, ID]` implementa:

```go
repo.FindByID(ctx, id)
repo.FindAll(ctx, httpx.PageQuery{Page: 1, Limit: 20})
repo.Create(ctx, &entity)
repo.Update(ctx, id, &entity)
repo.Patch(ctx, id, &entity)
repo.Delete(ctx, id)
```

Comportamiento tomado de la implementación real:

- `FindByID` devuelve `nil, nil` cuando el registro no existe
- `FindAll` cuenta el total de filas y devuelve `httpx.Page[T]`, ordenado por clave primaria
- `FindPage(ctx, q, scopes...)` pagina las filas que seleccionan los scopes, con su total — úsalo en toda tabla compartida:

```go
repo.FindPage(ctx, q, func(db *gorm.DB) *gorm.DB {
    return db.Where("tenant_id = ?", tenantID).Order("created_at DESC")
})
```

Desde v1.9.0 las páginas van ordenadas (por clave primaria si ningún scope
ordena): `OFFSET`/`LIMIT` sobre una consulta sin orden puede repetir u omitir
filas entre páginas.
- `Update` usa `Save` — reemplaza todos los campos (semántica HTTP PUT)
- `Patch` usa `Updates` — solo escribe los campos no-cero (semántica HTTP PATCH)
- `Delete` respeta el comportamiento soft-delete de GORM cuando el modelo lo soporta

## Consultas personalizadas

Usa `DB()` cuando el contrato genérico no sea suficiente:

```go
type UserRepository struct {
    *database.GormRepository[User, string]
}

func (r *UserRepository) FindByEmail(ctx context.Context, email string) (*User, error) {
    var user User
    err := r.DB().WithContext(ctx).Where("email = ?", email).First(&user).Error
    if errors.Is(err, gorm.ErrRecordNotFound) {
        return nil, nil
    }
    return &user, err
}
```

## Aprovisionar tablas

Keel no ejecuta migraciones al arrancar, así que la tabla debe existir antes de
que la aplicación la use. `keel generate module <nombre> --gorm` escribe su DDL en
`db/schema/<tabla>.sql`, generado para el motor configurado en `database.engine`,
y tú lo aplicas al aprovisionar la base de datos:

```bash
sqlite3 ./app.db < db/schema/users.sql      # sqlite
psql "$DATABASE_URL" -f db/schema/users.sql # postgres
```

Si ya tienes una base de datos en uso, mira
[Aplicar el esquema](/es/cli/generate/#aplicar-el-esquema).

La entidad generada fija la tabla con un método `TableName()` para que coincida
con el DDL — sin él, GORM derivaría `users_entities` del tipo Go. `keel doctor`
falla cuando un módulo con GORM no tiene su archivo de esquema.

`AutoMigrate` sigue disponible para comodidad local (el ejemplo
`08-gorm-postgres` lo usa), pero los proyectos generados no lo llaman: el archivo
DDL es la fuente de verdad del esquema.

## Migraciones y extensiones de motores

El addon también expone:

- `db.Migration(...)`
- `db.MigrationWithError(...)`
- `database.RegisterDialector(...)` para motores compatibles con GORM

## Integración con health

`database.NewHealthChecker(db)` implementa `contracts.HealthChecker` y expone la dependencia en `GET /health` como:

```json
{ "database": "UP" }
```

Consulta [Persistencia](/es/guides/persistence) para la visión oficial de persistencia.
