---
title: Migrar a ss-keel-otel v1.3
description: Claves de atributos, nombres y estado de spans y métricas nuevas en ss-keel-otel v1.3.0, y cómo actualizar dashboards y alertas.
---

`ss-keel-otel` v1.3.0 (2026-11-28) hace que el middleware HTTP siga las
[convenciones semánticas HTTP de OpenTelemetry](https://opentelemetry.io/docs/specs/semconv/http/).
Tu código Go no cambia y sigue compilando. Lo que cambia es la **telemetría que
recibes**, así que todo lo que la consulta — dashboards, alertas, búsquedas
guardadas, SLOs — puede necesitar ajustes.

**Quién debe actuar:** proyectos que actualizan desde v1.2.x o anterior y que
tienen dashboards, alertas o consultas guardadas en un backend de trazas o
métricas (Grafana, Datadog, New Relic, Honeycomb, Jaeger…), normalmente
producción. Si nunca construiste nada sobre estos atributos, basta con actualizar.

## Requisitos

- Go 1.25 o posterior (sin cambios).
- El SDK de OpenTelemetry para Go v1.46, Fiber v2.52.16 y `ss-keel-core`
  v0.12.0 llegan con `go mod tidy`. Si tu propio código importa el SDK de OTel
  en una versión anterior, Go elige v1.46 para ambos.

## Cambios incompatibles en la telemetría

### 1. Atributos renombrados y separados

| Antes (≤ v1.2) | Desde v1.3 | Ejemplo |
|---|---|---|
| `net.peer.ip` | `client.address` | `203.0.113.1` |
| `server.address` = `host:puerto` | `server.address` = solo el host | `api.myapp.com` |
| — | `server.port` | `443` |
| — | `url.scheme` | `https` |
| — | `user_agent.original` | `curl/8.5.0` |

`http.request.method`, `url.path`, `http.route` y `http.response.status_code`
conservan su nombre.

### 2. Las respuestas 4xx ya no son errores

Antes, cualquier error devuelto por un handler marcaba el span de servidor como
`Error`, incluidos 404 y 422. Ahora solo **las respuestas 5xx y los panics**
ponen el estado en `Error`; los 4xx lo dejan sin definir, como exigen las
convenciones para spans de servidor.

Los paneles y alertas de tasa de error basados en el estado del span **bajarán**
tras la actualización. Ese es el número correcto: el anterior contaba errores
del cliente como fallos del servidor. Si quieres vigilar los 4xx, consulta el
código de estado.

### 3. Peticiones que no coinciden con ninguna ruta

Antes, una petición a una ruta desconocida se llamaba `GET /` con
`http.route=/`, mezclando todos los escaneos 404 con tu ruta raíz real. Ahora se
llama solo `GET` y **no** lleva el atributo `http.route`.

### 4. Los errores simples del handler reportan 500

`return errors.New("...")` en un handler quedaba registrado con
`http.response.status_code=200`, porque el estado se leía antes de que corriera
el error handler de Fiber. Ahora es `500`.

### 5. Ámbito de instrumentación

Los spans del middleware ahora vienen del ámbito
`github.com/slice-soft/ss-keel-otel` en vez del nombre de tu servicio. Los
filtros por `otel.scope.name` / `otel.library.name` necesitan el valor nuevo. Los
spans que creas con `app.Tracer()` siguen usando el nombre del servicio.

### 6. Nivel de los eventos en DevPanel

En la pestaña Addons del DevPanel, los eventos de spans 4xx aparecen como
`warn` en lugar de `error`.

## Novedades en v1.3

- **Métricas.** Antes de v1.3 el `MeterProvider` existía pero **no se registraba
  nada**. Ahora el middleware exporta:

  | Métrica | Tipo | Atributos |
  |---|---|---|
  | `http.server.request.duration` (segundos) | histograma | método, `http.route`, código de estado, `url.scheme`, `error.type` en 5xx |
  | `http.server.active_requests` | contador up-down | método, `url.scheme` |

  Son datos nuevos que tu backend va a ingerir y quizá cobrar. La cardinalidad
  está acotada por tus rutas × métodos × códigos de estado; la ruta concreta de
  la URL nunca es atributo de una métrica.
- **Atributos de recurso** `telemetry.sdk.name`, `telemetry.sdk.language` y
  `telemetry.sdk.version`.
- **Los panics** se registran en el span y se relanzan para tu middleware de recover.

## Actualiza tus consultas

Reemplaza las claves viejas en cada dashboard, alerta y búsqueda guardada. Ejemplos:

| Backend | Antes | Después |
|---|---|---|
| Tempo (TraceQL) | `{ span.net.peer.ip = "10.0.0.5" }` | `{ span.client.address = "10.0.0.5" }` |
| Tempo (TraceQL) | `{ status = error && span.http.response.status_code = 404 }` | `{ span.http.response.status_code = 404 }` |
| Tempo (TraceQL) | `{ name = "GET /" }` (rutas desconocidas) | `{ name = "GET" }` |
| Tags de Jaeger | `net.peer.ip=10.0.0.5` | `client.address=10.0.0.5` |
| Tags de Jaeger | `server.address=api.myapp.com:443` | `server.address=api.myapp.com` |

Tasa de errores del servidor con la métrica nueva (Prometheus/Mimir, nombres OTLP
convertidos al estilo Prometheus):

```text
sum(rate(http_server_request_duration_seconds_count{http_response_status_code=~"5.."}[5m]))
/
sum(rate(http_server_request_duration_seconds_count[5m]))
```

Latencia p95 por ruta:

```text
histogram_quantile(0.95,
  sum by (le, http_route) (rate(http_server_request_duration_seconds_bucket[5m])))
```

## Checklist de despliegue

1. `go get github.com/slice-soft/ss-keel-otel@v1.3.0 && go mod tidy`.
2. Despliega en un entorno que no sea producción y envía algunas peticiones,
   incluidas un 404 y una ruta desconocida.
3. Comprueba en tu backend que los spans llevan `client.address` y
   `server.port`, que el 404 no es error y que aparece `http.server.request.duration`.
4. Actualiza dashboards, alertas y búsquedas guardadas con las tablas de arriba.
5. Despliega en producción. Espera que la tasa de error de los spans baje en la
   proporción de tráfico 4xx.

Los spans de base de datos bajo cada petición necesitan `ss-keel-gorm` v1.8.0 —
ver [GORM v1.7.2 / v1.8](/es/migrations/ss-keel-gorm-1-8/).
