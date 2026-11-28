---
title: OTel Examples
description: Manual spans, HTTP middleware attributes, local dev setup, and testing patterns for ss-keel-otel.
---

## HTTP middleware span attributes

The middleware creates a server span for every Fiber request and propagates incoming trace context from W3C `traceparent` and `baggage` headers:

```go
// Applied automatically by setupOtel
app.Fiber().Use(provider.Middleware())
```

Each span records:

| Attribute | Example |
|---|---|
| `http.request.method` | `GET` |
| `http.route` | `/users/:id` (absent when no route matched) |
| `url.path` | `/users/123` |
| `url.scheme` | `https` |
| `server.address` / `server.port` | `api.myapp.com` / `443` |
| `client.address` | `203.0.113.1` |
| `user_agent.original` | `curl/8.5.0` |
| `http.response.status_code` | `200` |

The span is named `METHOD /route` (`GET /users/:id`). When no route matched, it is named just `GET`, so random 404 paths do not each create a span name. Following the HTTP semantic conventions, only 5xx responses and panics mark the span as `Error`; 4xx responses are client errors and leave the status unset. Handler errors on 5xx are recorded with `span.RecordError`.

Only routes registered after the middleware are traced. In a generated project `/health` and the DevPanel routes come first, so they are not.

### Database spans

With `ss-keel-gorm` v1.8.0 or later, every query is a child span of the request — `SELECT items`, `UPDATE items` — with `db.system`, `db.collection.name`, `db.operation.name`, `db.query.text` (placeholders only, never bound values) and `db.response.returned_rows`. Turn them off with `database.disable-tracing=true`.

## Manual spans in a service

Use `app.Tracer()` (returns `contracts.Tracer`) to create child spans anywhere in your application:

```go
// In a service — pass ctx from the caller so the span becomes a child
func (s *UserService) GetByID(ctx context.Context, id string) (*User, error) {
    ctx, span := app.Tracer().Start(ctx, "UserService.GetByID")
    defer span.End()

    span.SetAttribute("user.id", id)

    user, err := s.repo.FindByID(ctx, id)
    if err != nil {
        span.RecordError(err)
        return nil, err
    }
    return user, nil
}
```

In Fiber handlers, use `c.UserContext()` as the parent context:

```go
func (h *Handler) GetUser(c *httpx.Ctx) error {
    ctx, span := app.Tracer().Start(c.UserContext(), "GetUser")
    defer span.End()
    span.SetAttribute("user.id", c.Params("id"))
    // ...
}
```

## Local development with Jaeger

A minimal `docker-compose.yml` for local tracing:

```yaml
services:
  app:
    build: .
    environment:
      OTEL_ENABLED: "true"
      OTEL_SERVICE_NAME: "my-api"
      OTEL_ENVIRONMENT: "local"
      OTEL_EXPORTER_OTLP_ENDPOINT: "http://jaeger:4318"
    depends_on:
      - jaeger

  jaeger:
    image: jaegertracing/all-in-one:latest
    ports:
      - "4318:4318"   # OTLP HTTP receiver
      - "16686:16686" # Jaeger UI → open http://localhost:16686
```

## Span events in DevPanel

When `devpanel` is installed, the provider can stream every finished span to the panel's Addons tab: span name, trace and span IDs, duration and attributes. 4xx responses show up at `warn` level, 5xx at `error`. With keel v1.25+, `keel add` writes the registration when both addons are installed; in older projects add it yourself:

```go
panel := setupDevPanel(app)
otelProvider := setupOtel(app, appLogger)
otelProvider.RegisterWithPanel(panel)
```

Events are only produced while `OTEL_ENABLED=true`. The buffer holds 512 events; when nobody reads it, new events are dropped instead of slowing requests down.

## Testing with a disabled provider

In unit tests, keep `OTEL_ENABLED=false` (the default). `app.Tracer()` returns a no-op tracer when the provider is disabled — no SDK init, no goroutines, no network calls:

```go
// In tests — no setup needed, tracer is already a noop
ctx, span := app.Tracer().Start(context.Background(), "test-op")
span.SetAttribute("user.id", "123")
span.End() // no-op
```

To test code that creates spans, pass a `contracts.Tracer` interface and inject a stub:

```go
type noopTracer struct{}

func (noopTracer) Start(ctx context.Context, _ string) (context.Context, contracts.Span) {
    return ctx, noopSpan{}
}
```
