---
title: Migrar a ss-keel-mongo v1.8 y ss-keel-redis v1.4
description: Un span por comando de MongoDB y Redis, y cómo controlar el volumen.
---

`ss-keel-mongo` v1.8.0 y `ss-keel-redis` v1.4.0 (2026-11-28) emiten un span de
cliente de OpenTelemetry por comando, como hace `ss-keel-gorm` v1.8.0 con SQL.
La API Go no cambia.

**Quién debe actuar:** proyectos con `ss-keel-otel` activado. Sin él, los spans
no hacen nada y no cambia nada.

## Qué obtienes

| Addon | Nombres de span | Atributos |
|---|---|---|
| mongo | `find posts`, `insert posts`, `aggregate posts`… | `db.system=mongodb`, `db.namespace`, `db.collection.name`, `db.operation.name` |
| redis | `GET`, `SET`…, y un `pipeline` por pipeline | `db.system=redis`, `db.operation.name`, `server.address`, `server.port`, `db.operation.batch.size` (pipelines) |

- Los spans cuelgan de la petición cuando la llamada usa el contexto de la
  petición (`c.UserContext()`); los repositorios Mongo generados ya lo pasan.
- **No se registran datos:** ni filtros/documentos de Mongo ni claves/valores de Redis.
- Un miss de caché en Redis (`redis.Nil`) no es error; los comandos fallidos sí.
- No se traza la gestión de conexión: `hello`, `ping` y autenticación de Mongo,
  `PING` de Redis. Así los health probes no crean una traza cada uno.

## Qué revisar

- **Volumen de spans.** Una petición que lee de caché y luego de Mongo envía
  ahora tres spans en vez de uno. Si tu backend cobra por span, revisa
  `OTEL_TRACES_SAMPLER` / `OTEL_TRACES_SAMPLER_ARG`.
- **Los listados paginados** ejecutan dos comandos Mongo (`find` y un
  `aggregate` de conteo); aparecen ambos.
- **Desactívalo** por addon con `mongo.disable-tracing=true` o
  `redis.disable-tracing=true` en `application.properties`, o
  `DisableTracing: true` en el `Config` del addon.

## Checklist de despliegue

1. `go get github.com/slice-soft/ss-keel-mongo@latest github.com/slice-soft/ss-keel-redis@latest && go mod tidy`.
2. Con OTel activado, abre una traza en un entorno que no sea producción y
   comprueba que los comandos aparecen bajo el span de la petición.
3. Observa la ingesta de spans durante un día antes de subir la tasa de muestreo.
