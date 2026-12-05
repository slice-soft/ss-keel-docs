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
| `ss-keel-core` v0.17.0 · `ss-keel-mail` v1.0.0 | `Mailer.Send` devuelve `SendResult`; contratos de correo opcionales para plantillas, lotes y envíos programados | [Core v0.17](/es/migrations/ss-keel-core-0-17/) |
| CLI `keel` v1.28.0 · otel v1.6.0 · devpanel v1.14.1 | OTel y DevPanel se configuran justo después de `core.New`: las rutas de OAuth se trazan y se registran; las peticiones a DevPanel no se trazan | [CLI v1.28](/es/migrations/keel-cli-1-28/) |
| keel v1.27.0 · core v0.16.0 · todos los addons | **Go 1.26 como mínimo** (Go 1.25 sin soporte) | [Go 1.26](/es/migrations/ss-keel-core-0-13/#go-126-como-mínimo-noviembre-2026) |
| `ss-keel-oauth` v1.14.2 | Llamadas al proveedor trazadas; el perfil respeta `HTTPTimeout` | [OAuth v1.14](/es/migrations/ss-keel-core-0-13/#ss-keel-oauth-v114) |
| `ss-keel-gorm` v1.9.0 · `ss-keel-mongo` v1.9.0 | `FindPage` (paginación con filtro); las páginas de gorm van ordenadas | [gorm / mongo v1.9](/es/migrations/ss-keel-core-0-13/#ss-keel-gorm-v190--ss-keel-mongo-v190) |
| `ss-keel-oauth` v1.12.0 · `ss-keel-redis` v1.5.0 | **Seguridad**: el state OAuth nunca se verificaba (login CSRF); token en el fragmento; contraseña de Redis en logs | [OAuth v1.12 / Redis v1.5](/es/migrations/ss-keel-core-0-13/#ss-keel-oauth-v1120) |
| `ss-keel-core` v0.15.0 · otel v1.4.1 · devpanel v1.13.1 | Los valores del contexto son copias (zero-copy opcional); corrige `client.address` y el log de peticiones corruptos | [Core v0.15](/es/migrations/ss-keel-core-0-13/#v0150--los-valores-del-contexto-son-copias) |
| `ss-keel-core` v0.14.0 | Timeout de lectura 30s por defecto; IP del cliente detrás de proxies de confianza | [Core v0.13 / v0.14](/es/migrations/ss-keel-core-0-13/#v0140--timeouts-del-servidor-y-proxies-de-confianza) |
| `ss-keel-core` v0.13.0 · jwt v1.9.0 · devpanel v1.13.0 · otel v1.4.0 · gorm v1.8.1 · redis v1.4.1 · CLI v1.26.0 | **Seguridad**: módulos agrupados reciben prefijo y guards; cuerpo de errores; CORS; issuer JWT; DevPanel en producción | [Core v0.13 y addons](/es/migrations/ss-keel-core-0-13/) |
| `ss-keel-otel` v1.3.0 | Telemetría: claves de atributos, nombres y estado de spans, métricas nuevas | [OpenTelemetry v1.3](/es/migrations/ss-keel-otel-1-3/) |
| `ss-keel-gorm` v1.7.2 · v1.8.0 | Driver SQLite sin cgo; un span por query | [GORM v1.7.2 / v1.8](/es/migrations/ss-keel-gorm-1-8/) |
| `ss-keel-mongo` v1.8.0 · `ss-keel-redis` v1.4.0 | Un span por comando | [Mongo v1.8 / Redis v1.4](/es/migrations/ss-keel-mongo-redis-tracing/) |
| CLI `keel` v1.25.0 | `keel add` registra los addons en DevPanel; variable `otelProvider` | [CLI v1.25](/es/migrations/keel-cli-1-25/) |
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
