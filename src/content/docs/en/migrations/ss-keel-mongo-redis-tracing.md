---
title: Migrating to ss-keel-mongo v1.8 and ss-keel-redis v1.4
description: A span per MongoDB and Redis command, and how to control the volume.
---

`ss-keel-mongo` v1.8.0 and `ss-keel-redis` v1.4.0 (2026-11-28) emit an
OpenTelemetry client span per command, like `ss-keel-gorm` v1.8.0 does for SQL.
The Go API does not change.

**Who needs to act:** projects with `ss-keel-otel` enabled. Without it the spans
are no-ops and nothing changes.

## What you get

| Addon | Span names | Attributes |
|---|---|---|
| mongo | `find posts`, `insert posts`, `aggregate posts`… | `db.system=mongodb`, `db.namespace`, `db.collection.name`, `db.operation.name` |
| redis | `GET`, `SET`…, and one `pipeline` per pipeline | `db.system=redis`, `db.operation.name`, `server.address`, `server.port`, `db.operation.batch.size` (pipelines) |

- Spans nest under the request when the call uses the request context
  (`c.UserContext()`); generated Mongo repositories already pass it.
- **No data is recorded:** neither Mongo filters/documents nor Redis keys/values.
- A Redis cache miss (`redis.Nil`) is not an error; failed commands are.
- Connection housekeeping is not traced: Mongo `hello`, `ping` and
  authentication, Redis `PING`. Health probes therefore do not create a trace
  each.

## Things to check

- **Span volume.** A request that reads from cache and then from Mongo now
  sends three spans instead of one. If your backend bills per span, review
  `OTEL_TRACES_SAMPLER` / `OTEL_TRACES_SAMPLER_ARG`.
- **Paginated lists** run two Mongo commands (`find` and an `aggregate` count);
  both appear.
- **Opt out** per addon with `mongo.disable-tracing=true` or
  `redis.disable-tracing=true` in `application.properties`, or
  `DisableTracing: true` in the addon's `Config`.

## Rollout checklist

1. `go get github.com/slice-soft/ss-keel-mongo@latest github.com/slice-soft/ss-keel-redis@latest && go mod tidy`.
2. With OTel enabled, open one trace in a non-production environment and check
   that the commands appear under the request span.
3. Watch span ingestion for a day before raising the sampling ratio.
