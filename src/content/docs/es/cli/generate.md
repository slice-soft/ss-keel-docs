---
title: Comando generate
description: Genera módulos y componentes con naming consistente y wiring automático en cmd/main.go.
---

## Uso

```bash
keel generate [type] [name]
```

Alias:

```bash
keel g [type] [name]
```

## Requisitos de proyecto

`generate` solo funciona dentro de un proyecto con:

- `go.mod`
- `cmd/main.go`

`internal/` no es obligatorio: los generadores lo crean cuando hace falta (un
proyecto creado con `keel new --without-starter-module` no lo tiene). Si falta un
archivo, devuelve:

```text
keel generate must be executed inside a Keel project (missing cmd/main.go)
```

`keel generate --help` lista todos los tipos con sus alias.

## Formato de `name`

Se soportan dos formatos:

- standalone: `users`
- módulo/componente: `users/create`

Reglas validadas por el CLI:

- solo letras, números, `-`, `_`
- máximo un `/`
- no vacío

`module` solo acepta formato standalone (`users`), no `users/x`.

## Tipos soportados

| Tipo | Standalone | `modulo/componente` | Ubicación principal |
|---|---|---|---|
| `module` | Sí | No | `internal/modules/<modulo>/` |
| `service` | Sí | Sí | `internal/services/` o `internal/modules/<modulo>/` |
| `controller` | Sí | Sí | `internal/controllers/` o `internal/modules/<modulo>/` |
| `repository` | No | Sí | `internal/modules/<modulo>/` |
| `middleware` | Sí | No | `internal/middleware/` |
| `guard` | Sí | No | `internal/guards/` |
| `scheduler` | Sí | No | `internal/scheduler/` |
| `event` | Sí | No | `internal/events/` |
| `checker` | Sí | No | `internal/checkers/` |
| `hook` | Sí | No | `internal/hooks/` |

## Aliases de tipo

| Alias | Tipo real |
|---|---|
| `m`, `mod` | `module` |
| `s`, `svc` | `service` |
| `c`, `ctrl` | `controller` |
| `r`, `repo` | `repository` |
| `mw` | `middleware` |
| `gd` | `guard` |
| `sch` | `scheduler` |
| `ev` | `event` |
| `chk` | `checker` |
| `hk` | `hook` |

## Flags

| Flag | Aplica a | Efecto |
|---|---|---|
| `--transactional` | `module` | Genera módulo sin controller |
| `--gorm` | `module`, `repository` | Genera repository respaldado por GORM; instala `ss-keel-gorm` si no está presente |
| `--mongo` | `module`, `repository` | Genera repository respaldado por Mongo; instala `ss-keel-mongo` si no está presente |
| `--in-main` | `controller` standalone | Inserta ruta inline en `cmd/main.go` sin archivo de controller |

Combinaciones inválidas retornan error explícito, por ejemplo:

- `--transactional` fuera de `module`
- `--gorm` o `--mongo` fuera de `module` o `repository`
- `--gorm` y `--mongo` usados juntos
- `--in-main` fuera de `controller` standalone

## Wiring automático en `cmd/main.go`

Dependiendo del tipo generado, el CLI puede:

- agregar imports faltantes
- inicializar `appLogger` si no existe
- registrar módulos: `app.Use(...)`
- registrar controllers: `app.RegisterController(...)`
- registrar scheduler/checker/hook
- crear controlador inline con `contracts.ControllerFunc` (`--in-main`)
- ejecutar `go mod tidy` al finalizar la generación de `module` y el wiring del proyecto

## Salida del scaffold de `module`

`keel generate module users` crea el scaffold base del módulo dentro de `internal/modules/users/`:

- `users_module.go`
- `users_module_test.go`
- `users_dto.go`
- `users_entity.go`
- `users_service.go`
- `users_service_test.go`
- `users_controller.go`
- `users_controller_test.go`

También actualiza `cmd/main.go` con `app.Use(users.NewModule(appLogger))`.

Si usas `--gorm` o `--mongo`, el CLI además genera:

- `users_repository.go`
- `users_repository_test.go`

Con `--gorm` escribe además el esquema base de la tabla:

- `db/schema/users.sql`

Y `cmd/main.go` se cablea con la dependencia correspondiente:

- `app.Use(users.NewModule(appLogger, db))` para `--gorm`
- `app.Use(users.NewModule(appLogger, mongoClient))` para `--mongo`

Si usas `--transactional`, se omiten los archivos de controller y el módulo generado queda cableado sin handlers HTTP.

## Esquema base (`--gorm`)

**Keel no ejecuta migraciones.** Un módulo con GORM necesita que su tabla exista
antes de arrancar la aplicación, así que `keel generate module <nombre> --gorm`
escribe el DDL que la crea en `db/schema/<tabla>.sql` y deja en tus manos cuándo
aplicarlo.

```sql
-- db/schema/users.sql
CREATE TABLE IF NOT EXISTS users (
    id         TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    name       TEXT NOT NULL,
    CONSTRAINT pk_users PRIMARY KEY (id)
);
```

Cómo aplicarlo depende de la base de datos: mira [Aplicar el esquema](#aplicar-el-esquema).

El DDL se genera para el motor que tiene configurado el proyecto. El CLI lee
`DATABASE_ENGINE` de `.env` primero, luego el valor por defecto declarado en
`database.engine` de `application.properties`, y si no hay ninguno asume `sqlite`.
Los tipos siguen al motor — `TEXT`/`INTEGER` en sqlite, `VARCHAR(36)`/`BIGINT` en
postgres y mysql, `NVARCHAR(36)` en sqlserver (que además recibe una guarda
`IF OBJECT_ID(...) IS NULL` en lugar de `CREATE TABLE IF NOT EXISTS`). Un motor
del que el CLI no trae tipos genera igualmente el archivo, con tipos ANSI y un
comentario de aviso.

`id`, `created_at` y `updated_at` vienen de `database.EntityBase` y los exige el
contrato del repositorio. Las marcas de tiempo son milisegundos Unix. La columna
`name` es un placeholder: sustitúyela por tus columnas reales igual que
sustituyes el campo placeholder de la entidad.

### Aplicar el esquema

Antes, reemplaza la columna de ejemplo `name` por tus columnas reales.

**Base de datos local o de pruebas.** Ejecuta el archivo directamente:

```bash
sqlite3 ./app.db < db/schema/users.sql      # sqlite
psql "$DATABASE_URL" -f db/schema/users.sql # postgres
```

El archivo solo crea la tabla si no existe. Si después cambias las columnas,
ejecutarlo otra vez no actualiza la tabla. Mientras los datos sean desechables,
borra la tabla, o el archivo `app.db` en SQLite, y aplica el archivo de nuevo.

**Base de datos que ya usas.** Haz el cambio donde administras ese esquema, como
tu herramienta de migraciones o los scripts SQL de tu equipo:

- Si la tabla es nueva, copia ahí el `CREATE TABLE`.
- Si la tabla ya existe, agrega solo lo que falte con `ALTER TABLE`. El
  repositorio necesita `id`, `created_at` y `updated_at`.

Mantén `db/schema/<tabla>.sql` al día con la tabla real: `keel doctor` verifica
que el archivo exista, pero no lo compara con tu base de datos.

### El nombre de la tabla queda fijado

La entidad generada trae un método `TableName()` para que la tabla coincida con
el DDL:

```go
func (UsersEntity) TableName() string {
	return "users"
}
```

Sin él, GORM derivaría `users_entities` a partir del tipo Go. Renombra la tabla en
los dos sitios o en ninguno.

:::caution[Que falte el esquema es un error duro]
`keel doctor` falla cuando un módulo con GORM no tiene su `db/schema/<tabla>.sql`.
La tabla no existiría y todos los endpoints de ese módulo responderían 500 en la
primera petición.
:::

`--mongo` no escribe esquema — MongoDB crea las colecciones bajo demanda.

## Comportamiento con archivos existentes

- Para `module`: si un archivo ya existe, no lo sobrescribe; continúa con el resto.
- Para la mayoría de tipos no-module: si el archivo destino existe, falla con `file already exists: ...`.

## Ejemplos

Módulo completo:

```bash
keel g module users
```

Módulo transaccional (sin controller):

```bash
keel g module payments --transactional
```

Módulo con repositorio GORM:

```bash
keel g module payments --gorm
```

Service dentro de módulo:

```bash
keel g service users/validate-email
```

Controller standalone inline en `main`:

```bash
keel g controller ops-ping --in-main
```

Scheduler/checker/hook:

```bash
keel g scheduler nightly-jobs
keel g checker redis
keel g hook shutdown
```

Con [`ss-keel-cron`](/es/addons/ss-keel-cron/) instalado, `keel g scheduler` registra las tareas en `cronScheduler` (CLI v1.28.0+). Sin él, el `InMemoryScheduler` generado registra las tareas pero nunca las ejecuta.

## Errores frecuentes

- `unsupported generator type: ...`
- `invalid name: ...`
- `module name must not contain '/'`
- `file already exists: ...`
- `module package mismatch: expected 'x', found 'y' in <file>`

## Recomendaciones

1. Usa `module` para dominios de negocio (`users`, `orders`, `payments`).
2. Usa standalone para piezas transversales (`middleware`, `scheduler`, `hooks`).
3. Revisa siempre el diff de `cmd/main.go` después de cada generación.
