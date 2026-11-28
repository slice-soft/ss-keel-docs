---
title: Migrar a ss-keel-gorm v1.7.2 y v1.8
description: El driver SQLite en Go puro de v1.7.2 y los spans de OpenTelemetry por query de v1.8.0.
---

Dos versiones de `ss-keel-gorm` cambian comportamiento del que puedes depender.
Ninguna cambia la API Go del addon.

## v1.7.2 — SQLite sin cgo

SQLite ahora usa `github.com/glebarez/sqlite` (Go puro, basado en modernc) en
vez de `gorm.io/driver/sqlite` (`mattn/go-sqlite3`, cgo).

**Por qué:** con `CGO_ENABLED=0` — el valor por defecto en imágenes distroless y
scratch — el driver anterior compilaba y luego la app se cerraba al arrancar. El
fallo aparecía al desplegar, no al compilar.

**Quién debe actuar:** solo los proyectos que pasan **parámetros propios del
driver** en la DSN de SQLite. Una ruta de archivo simple como `./app.db` (el
valor generado por defecto) funciona igual.

| mattn (≤ v1.7.1) | modernc (v1.7.2+) |
|---|---|
| `app.db?_foreign_keys=1` | `app.db?_pragma=foreign_keys(1)` |
| `app.db?_journal_mode=WAL` | `app.db?_pragma=journal_mode(WAL)` |
| `app.db?_busy_timeout=5000` | `app.db?_pragma=busy_timeout(5000)` |

Revisa también:

- Si tu código importa directamente `gorm.io/driver/sqlite` o
  `mattn/go-sqlite3`, ahora enlazas dos drivers de SQLite. Cambia esos imports a
  `github.com/glebarez/sqlite`, o mantenlos y sigue compilando con cgo.
- `sql.Open` con el nombre de driver `"sqlite3"` pasa a ser `"sqlite"`.
- PostgreSQL, MySQL, MariaDB, SQL Server y Oracle no se ven afectados.

## v1.8.0 — un span por query

Cada operación de GORM emite ahora un span de cliente de OpenTelemetry —
`SELECT items`, `INSERT items`, `UPDATE items`, `DELETE items` — como hijo del
span de la petición, con `db.system`, `db.collection.name`,
`db.operation.name`, `db.query.text` y `db.response.returned_rows`.

**Quién debe actuar:** proyectos con `ss-keel-otel` activado. Sin él, los spans
no hacen nada y no cambia nada.

- **Más spans.** Una petición que ejecuta tres queries envía ahora cuatro spans
  en vez de uno. Si tu backend cobra por span o muestreas por volumen, revisa el
  sampler (`OTEL_TRACES_SAMPLER`, `OTEL_TRACES_SAMPLER_ARG`).
- **No se registran valores.** `db.query.text` conserva los placeholders
  (`SELECT * FROM items WHERE id = ?`); los valores nunca llegan al span. No
  pegues valores en SQL crudo si dependes de esto.
- **Registro no encontrado no es error.** `gorm.ErrRecordNotFound` deja el
  estado del span sin definir; los fallos reales lo ponen en `Error`.
- **Los spans necesitan el contexto de la petición.** Las queries cuelgan de la
  petición solo cuando corren con `db.WithContext(ctx)` y `ctx` viene de
  `c.UserContext()`. Los repositorios generados ya lo hacen; las queries con
  `context.Background()` inician una traza aparte.
- **Desactívalo** con `database.disable-tracing=true` en
  `application.properties`, o `DisableTracing: true` en `database.Config`.

## Checklist de despliegue

1. `go get github.com/slice-soft/ss-keel-gorm@latest && go mod tidy`.
2. Si usas SQLite: busca `?_` en la DSN de tu configuración y convierte los
   parámetros con la tabla de arriba.
3. Compila con `CGO_ENABLED=0` y arranca la app una vez para confirmar que el
   driver carga.
4. Con OTel activado, abre una traza y comprueba que las queries aparecen bajo el
   span de la petición.
