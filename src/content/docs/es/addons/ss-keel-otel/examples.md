---
title: Ejemplos de OTel
description: Spans manuales, atributos del middleware HTTP, setup local y patrones de testing para ss-keel-otel.
---

## Atributos del span del middleware HTTP

El middleware crea un span de servidor por cada petición Fiber y propaga el contexto de traza entrante desde los headers W3C `traceparent` y `baggage`:

```go
// Aplicado automáticamente por setupOtel
app.Fiber().Use(provider.Middleware())
```

Cada span registra:

| Atributo | Ejemplo |
|---|---|
| `http.request.method` | `GET` |
| `http.route` | `/users/:id` (ausente si ninguna ruta coincidió) |
| `url.path` | `/users/123` |
| `url.scheme` | `https` |
| `server.address` / `server.port` | `api.myapp.com` / `443` |
| `client.address` | `203.0.113.1` |
| `user_agent.original` | `curl/8.5.0` |
| `http.response.status_code` | `200` |

El span se llama `MÉTODO /ruta` (`GET /users/:id`). Si ninguna ruta coincidió se llama solo `GET`, para que cada ruta 404 aleatoria no cree su propio nombre de span. Siguiendo las convenciones semánticas HTTP, solo las respuestas 5xx y los panics marcan el span como `Error`; los 4xx son errores del cliente y dejan el estado sin definir. Los errores del handler en 5xx se registran con `span.RecordError`.

Solo se trazan las rutas registradas después del middleware. En un proyecto generado `/health` y las rutas del DevPanel van antes, así que no se trazan.

### Spans de base de datos

Con `ss-keel-gorm` v1.8.0 o posterior, cada query es un span hijo de la petición — `SELECT items`, `UPDATE items` — con `db.system`, `db.collection.name`, `db.operation.name`, `db.query.text` (solo placeholders, nunca los valores) y `db.response.returned_rows`. Se desactivan con `database.disable-tracing=true`.

## Spans manuales en un servicio

Usa `app.Tracer()` (retorna `contracts.Tracer`) para crear spans hijo en cualquier parte de tu aplicación:

```go
// En un servicio — pasa ctx del llamador para que el span sea hijo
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

En handlers Fiber, usa `c.UserContext()` como contexto padre:

```go
func (h *Handler) GetUser(c *httpx.Ctx) error {
    ctx, span := app.Tracer().Start(c.UserContext(), "GetUser")
    defer span.End()
    span.SetAttribute("user.id", c.Params("id"))
    // ...
}
```

## Desarrollo local con Jaeger

Un `docker-compose.yml` mínimo para trazado local:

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
      - "4318:4318"   # Receptor OTLP HTTP
      - "16686:16686" # Jaeger UI → abre http://localhost:16686
```

## Eventos de spans en DevPanel

Con `devpanel` instalado, el provider puede enviar cada span terminado a la pestaña Addons del panel: nombre del span, IDs de traza y de span, duración y atributos. Los 4xx aparecen con nivel `warn` y los 5xx con `error`. Con keel v1.25+, `keel add` escribe el registro cuando ambos addons están instalados; en proyectos anteriores agrégalo tú:

```go
panel := setupDevPanel(app)
otelProvider := setupOtel(app, appLogger)
otelProvider.RegisterWithPanel(panel)
```

Solo se generan eventos con `OTEL_ENABLED=true`. El buffer guarda 512 eventos; si nadie los lee, los nuevos se descartan en lugar de frenar las peticiones.

## Tests con provider deshabilitado

En tests unitarios, deja `OTEL_ENABLED=false` (por defecto). `app.Tracer()` retorna un tracer no-op cuando el provider está deshabilitado — sin inicialización del SDK, sin goroutines, sin conexiones de red:

```go
// En tests — no se necesita configuración adicional, el tracer ya es noop
ctx, span := app.Tracer().Start(context.Background(), "test-op")
span.SetAttribute("user.id", "123")
span.End() // no-op
```

Para testear código que crea spans, pasa la interfaz `contracts.Tracer` e inyecta un stub:

```go
type noopTracer struct{}

func (noopTracer) Start(ctx context.Context, _ string) (context.Context, contracts.Span) {
    return ctx, noopSpan{}
}
```
