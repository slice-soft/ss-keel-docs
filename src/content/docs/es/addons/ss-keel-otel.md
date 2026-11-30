---
title: ss-keel-otel
description: Instrumentación OpenTelemetry para Keel — trazas, métricas y spans HTTP automáticos de Fiber via OTLP.
---

`ss-keel-otel` es el addon oficial de observabilidad para Keel. Inicializa el [SDK de OpenTelemetry para Go](https://opentelemetry.io/docs/languages/go/), crea un span raíz por cada petición HTTP y exporta trazas y métricas a través de OTLP a cualquier backend compatible — Grafana, Jaeger, Datadog, New Relic, AWS X-Ray, Honeycomb o tu propio OTel Collector.

**Implementa:** [`contracts.Tracer`](/es/reference/interfaces#tracer)
**Release estable actual:** `v1.6.0` (2026-11-30)

:::note[Si actualizas desde v1.2 o anterior]
v1.3.0 renombró atributos de los spans y cambió su estado y nombres. Lee la [guía de migración](/es/migrations/ss-keel-otel-1-3/) antes de desplegar en un entorno con dashboards o alertas.
:::

## Instalación

```bash
keel add otel
```

## Explora este addon

- [Resumen](/es/addons/ss-keel-otel/overview/)
- [Instalación](/es/addons/ss-keel-otel/installation/)
- [Configuración](/es/addons/ss-keel-otel/configuration/)
- [Ejemplos](/es/addons/ss-keel-otel/examples/)
