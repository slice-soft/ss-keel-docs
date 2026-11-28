---
title: Migrating to ss-keel-otel v1.3
description: Attribute keys, span names, span status and new metrics in ss-keel-otel v1.3.0, and how to update dashboards and alerts.
---

`ss-keel-otel` v1.3.0 (2026-11-28) makes the HTTP middleware follow the
[OpenTelemetry HTTP semantic conventions](https://opentelemetry.io/docs/specs/semconv/http/).
Your Go code does not change and still compiles. What changes is the
**telemetry you receive**, so anything that queries it — dashboards, alerts,
saved searches, SLOs — may need an update.

**Who needs to act:** projects upgrading from v1.2.x or earlier that have
dashboards, alerts or saved queries in a tracing or metrics backend (Grafana,
Datadog, New Relic, Honeycomb, Jaeger…), usually production. If you never built
anything on top of these attributes, upgrading needs no further steps.

## Requirements

- Go 1.25 or later (unchanged).
- OpenTelemetry Go SDK v1.46, Fiber v2.52.16 and `ss-keel-core` v0.12.0 come
  in through `go mod tidy`. If your own code imports the OTel SDK at an older
  version, Go picks v1.46 for both.

## Breaking changes in the telemetry

### 1. Renamed and split attributes

| Before (≤ v1.2) | From v1.3 | Example |
|---|---|---|
| `net.peer.ip` | `client.address` | `203.0.113.1` |
| `server.address` = `host:port` | `server.address` = host only | `api.myapp.com` |
| — | `server.port` | `443` |
| — | `url.scheme` | `https` |
| — | `user_agent.original` | `curl/8.5.0` |

`http.request.method`, `url.path`, `http.route` and `http.response.status_code`
keep their names.

### 2. 4xx responses are no longer errors

Before, any error returned by a handler marked the server span as `Error` —
including 404 and 422. Now only **5xx responses and panics** set the status to
`Error`; 4xx leave it unset, as the conventions require for server spans.

Error-rate panels and alerts built on span status will **drop** after the
upgrade. That is the correct number: the old one counted client mistakes as
server failures. If you do want to watch 4xx, query the status code instead.

### 3. Requests that matched no route

Before, a request to an unknown path was named `GET /` with `http.route=/`,
mixing every 404 scan with your real root route. Now it is named just `GET`
and has **no** `http.route` attribute.

### 4. Plain handler errors report 500

`return errors.New("...")` from a handler used to be recorded with
`http.response.status_code=200`, because the response status was read before
Fiber's error handler ran. It is now `500`.

### 5. Instrumentation scope

Spans from the middleware now come from the scope
`github.com/slice-soft/ss-keel-otel` instead of your service name. Filters on
`otel.scope.name` / `otel.library.name` need the new value. Spans you create
with `app.Tracer()` keep using the service name.

### 6. DevPanel event level

In the DevPanel Addons tab, 4xx span events now show as `warn` instead of
`error`.

## New in v1.3

- **Metrics.** Before v1.3 the `MeterProvider` existed but **nothing was
  recorded**. Now the middleware exports:

  | Metric | Type | Attributes |
  |---|---|---|
  | `http.server.request.duration` (seconds) | histogram | method, `http.route`, status code, `url.scheme`, `error.type` on 5xx |
  | `http.server.active_requests` | up-down counter | method, `url.scheme` |

  This is new data your backend will ingest — and may bill for. Cardinality is
  bounded by your number of routes × methods × status codes; the URL path is
  never a metric attribute.
- **Resource attributes** `telemetry.sdk.name`, `telemetry.sdk.language` and
  `telemetry.sdk.version`.
- **Panics** are recorded on the span and re-raised for your recover middleware.

## Update your queries

Replace the old keys in every dashboard, alert and saved search. Examples:

| Backend | Before | After |
|---|---|---|
| Tempo (TraceQL) | `{ span.net.peer.ip = "10.0.0.5" }` | `{ span.client.address = "10.0.0.5" }` |
| Tempo (TraceQL) | `{ status = error && span.http.response.status_code = 404 }` | `{ span.http.response.status_code = 404 }` |
| Tempo (TraceQL) | `{ name = "GET /" }` (unknown paths) | `{ name = "GET" }` |
| Jaeger tags | `net.peer.ip=10.0.0.5` | `client.address=10.0.0.5` |
| Jaeger tags | `server.address=api.myapp.com:443` | `server.address=api.myapp.com` |

Server error rate from the new metric (Prometheus/Mimir, OTLP names converted
to Prometheus style):

```text
sum(rate(http_server_request_duration_seconds_count{http_response_status_code=~"5.."}[5m]))
/
sum(rate(http_server_request_duration_seconds_count[5m]))
```

p95 latency per route:

```text
histogram_quantile(0.95,
  sum by (le, http_route) (rate(http_server_request_duration_seconds_bucket[5m])))
```

## Rollout checklist

1. `go get github.com/slice-soft/ss-keel-otel@v1.3.0 && go mod tidy`.
2. Deploy to a non-production environment and send a few requests, including a
   404 and an unknown path.
3. Check in your backend that spans carry `client.address` and `server.port`,
   that the 404 is not an error, and that `http.server.request.duration` shows up.
4. Update dashboards, alerts and saved searches using the tables above.
5. Deploy to production. Expect the span error rate to fall by the share of 4xx
   traffic.

Database spans under each request need `ss-keel-gorm` v1.8.0 — see
[GORM v1.7.2 / v1.8](/en/migrations/ss-keel-gorm-1-8/).
