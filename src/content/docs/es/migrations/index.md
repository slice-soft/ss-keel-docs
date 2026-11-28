---
title: Guías de migración
description: Qué cambia al actualizar un addon de Keel o el CLI, y qué hacer al respecto.
---

Los addons de Keel siguen versionado semántico, pero una versión menor puede
cambiar **comportamiento observable** — nombres de spans, claves de atributos,
código generado — del que dependen dashboards, alertas o tu propio código. Cada
guía lista esos cambios para una versión y los pasos exactos para adoptarla.

Actualizar una dependencia solo afecta a un proyecto cuando ejecutas `go get`
sobre ella. Los proyectos nuevos creados con `keel new` / `keel add` ya arrancan
con el comportamiento más reciente y no necesitan migración.

| Versión | Impacto | Guía |
|---|---|---|
| `ss-keel-otel` v1.3.0 | Telemetría: claves de atributos, nombres y estado de spans, métricas nuevas | [OpenTelemetry v1.3](/es/migrations/ss-keel-otel-1-3/) |
| `ss-keel-gorm` v1.7.2 · v1.8.0 | Driver SQLite sin cgo; un span por query | [GORM v1.7.2 / v1.8](/es/migrations/ss-keel-gorm-1-8/) |
| CLI `keel` v1.24.0 | El código generado recibe `contracts.Logger` | [CLI v1.24](/es/migrations/keel-cli-1-24/) |

## Cómo actualizar un addon

```bash
go get github.com/slice-soft/ss-keel-otel@latest
go mod tidy
keel doctor
```

Lee la guía **antes** de desplegar en un entorno con dashboards o alertas: el
código sigue compilando, así que nada falla en el build cuando una consulta
empieza a devolver datos vacíos.
