---
title: Migrating to ss-keel-gorm v1.7.2 and v1.8
description: The pure-Go SQLite driver in v1.7.2 and the per-query OpenTelemetry spans in v1.8.0.
---

Two releases of `ss-keel-gorm` change behaviour you may depend on. Neither
changes the Go API of the addon.

## v1.7.2 — SQLite without cgo

SQLite now uses `github.com/glebarez/sqlite` (pure Go, based on modernc)
instead of `gorm.io/driver/sqlite` (`mattn/go-sqlite3`, cgo).

**Why:** with `CGO_ENABLED=0` — the default in distroless and scratch images —
the old driver compiled and then made the app exit at startup. The failure
appeared on deploy, not on build.

**Who needs to act:** only projects that pass **driver-specific query
parameters** in the SQLite DSN. A plain file path such as `./app.db` (the
generated default) works unchanged.

| mattn (≤ v1.7.1) | modernc (v1.7.2+) |
|---|---|
| `app.db?_foreign_keys=1` | `app.db?_pragma=foreign_keys(1)` |
| `app.db?_journal_mode=WAL` | `app.db?_pragma=journal_mode(WAL)` |
| `app.db?_busy_timeout=5000` | `app.db?_pragma=busy_timeout(5000)` |

Also check:

- If your own code imports `gorm.io/driver/sqlite` or `mattn/go-sqlite3`
  directly, you now link two SQLite drivers. Switch those imports to
  `github.com/glebarez/sqlite`, or keep them and keep building with cgo.
- `sql.Open` with the driver name `"sqlite3"` becomes `"sqlite"`.
- PostgreSQL, MySQL, MariaDB, SQL Server and Oracle are not affected.

## v1.8.0 — a span per query

Every GORM operation now emits an OpenTelemetry client span — `SELECT items`,
`INSERT items`, `UPDATE items`, `DELETE items` — as a child of the request span,
with `db.system`, `db.collection.name`, `db.operation.name`, `db.query.text`
and `db.response.returned_rows`.

**Who needs to act:** projects with `ss-keel-otel` enabled. Without it the
spans are no-ops and nothing changes.

- **More spans.** A request that runs three queries now sends four spans
  instead of one. If your backend bills per span or you sample by volume,
  review the sampler (`OTEL_TRACES_SAMPLER`, `OTEL_TRACES_SAMPLER_ARG`).
- **No values are recorded.** `db.query.text` keeps the placeholders
  (`SELECT * FROM items WHERE id = ?`); bound values never reach the span.
  Do not paste values into raw SQL if you rely on this.
- **Record not found is not an error.** `gorm.ErrRecordNotFound` leaves the
  span status unset; real failures set it to `Error`.
- **Spans need the request context.** Queries nest under the request only when
  they run with `db.WithContext(ctx)`, `ctx` coming from `c.UserContext()`.
  Generated repositories already do this; queries with
  `context.Background()` start a separate trace.
- **Opt out** with `database.disable-tracing=true` in
  `application.properties`, or `DisableTracing: true` in `database.Config`.

## Rollout checklist

1. `go get github.com/slice-soft/ss-keel-gorm@latest && go mod tidy`.
2. SQLite users: search your configuration for `?_` in the DSN and convert the
   parameters with the table above.
3. Build with `CGO_ENABLED=0` and start the app once to confirm the driver loads.
4. With OTel enabled, open one trace and check that the queries appear under the
   request span.
