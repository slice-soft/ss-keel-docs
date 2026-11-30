---
title: Migrar a ss-keel-core v0.13 y los fixes de addons de noviembre 2026
description: Los módulos montados en un grupo reciben su prefijo y guards, los errores conservan su detalle, CORS se puede configurar — más las versiones de jwt, devpanel, otel, gorm, redis y el CLI que salen con ella.
---

`ss-keel-core` v0.13.0 corrige comportamiento del que depende un proyecto real:
cambian rutas, cambia el cuerpo de los errores y un puerto ocupado ahora detiene
la app en producción. Léelo antes de desplegar.

```bash
go get github.com/slice-soft/ss-keel-core@v0.13.0
go mod tidy
keel doctor
```

## Go 1.26 como mínimo (noviembre 2026)

Go 1.25 ya no recibe parches de seguridad: Go da soporte a las dos últimas
versiones, 1.26 y 1.27. ss-keel-core v0.16.0, ss-keel-jwt v1.10.0,
ss-keel-oauth v1.15.0, ss-keel-redis v1.6.0, ss-keel-mongo v1.10.0,
ss-keel-otel v1.5.0, ss-keel-devpanel v1.14.0, ss-keel-gorm v1.10.0 y keel
v1.27.0 declaran `go 1.26.0`, y `keel new` lo escribe.

- **Actualizar cualquiera de ellos sube la directiva `go` de tu proyecto a
  1.26.0.** Con el `GOTOOLCHAIN=auto` por defecto, Go descarga 1.26 solo; con
  `GOTOOLCHAIN=local`, instala Go 1.26+ antes (imágenes de CI, Dockerfiles:
  `golang:1.27`).
- Sin cambios de API. Los repositorios de Keel se prueban con Go 1.26.0 y con la
  última versión (1.27).
- Go 1.27 cambia algunos comportamientos de la librería estándar (p. ej.
  `encoding/json` respaldado por v2, `go test` ejecuta el chequeo vet
  `stdversion`); lee las [notas de Go 1.27](https://go.dev/doc/go1.27) antes de
  compilar con ella.

## Los módulos montados en un grupo reciben su prefijo y middlewares

**Es un fix de seguridad.** `Group.Use(módulo)` registraba las rutas del módulo
en la app, ignorando el grupo:

```go
api := app.Group("/api", authGuard.Middleware())
api.Use(users.NewModule(appLogger, db))
// antes de v0.13: GET /users — sin prefijo /api y SIN guard
// v0.13:          GET /api/users — protegida
```

`Group.RegisterController` nunca estuvo afectado.

**Quién debe actuar:** todo proyecto que llame `.Use(...)` sobre un grupo.

1. Lista las rutas antes y después de actualizar (en desarrollo el log de
   arranque imprime `Route registered: [GET] /api/users`, y
   `/docs/openapi.json` las lista). Las rutas de módulos agrupados ganan el prefijo.
2. Actualiza clientes, gateways y health checks que llamaban las rutas sin prefijo.
3. Si dependías de las rutas sin prefijo, monta esos módulos con `app.Use`.
4. Comprueba que las rutas protegidas responden `401` sin token.

Un grupo creado dentro de un módulo montado en un grupo se anida en él: los
prefijos se concatenan y los middlewares externos corren primero.

## Los errores conservan su detalle

El error handler sobrescribía los errores de `ParseBody`. El cliente recibía
`{"status_code":422,"message":"Unprocessable Entity"}`, nunca los campos que
fallaron. Ahora:

```json
{
  "status_code": 422,
  "code": "VALIDATION_ERROR",
  "message": "validation error",
  "errors": [{ "field": "address.city", "message": "this field is required" }]
}
```

| Cambio | Antes | v0.13 |
|---|---|---|
| Cuerpo 422 | solo `message` | `code` + `errors[]` |
| 400 (JSON inválido) | `"message": "Bad Request"` | `"code": "BAD_REQUEST", "message": "invalid request body"` |
| `errors[].field` | nombre Go (`Email`) | nombre JSON con ruta (`email`, `address.city`) |
| `min`/`max` en números | `minimum 2000 characters` | `must be at least 2000` |
| `oneof` | `validation failed: oneof` | `must be one of: A, B` |
| `error` simple → 500 | `message` = texto del error | `"Internal Server Error"`; el texto solo va al log |
| petición malformada (fasthttp) | la petición cruda, con headers, en cuerpo y log | `"Bad Request"`; no se registra nada de la petición |

**Quién debe actuar:** frontends que comparan `errors[].field` con nombres Go, y
handlers que contaban con que el texto de un error simple llegara al cliente —
devuelve un `*KError` (`core.BadRequest`, `core.Conflict`, …) para mensajes de usuario.

Nuevo: `validation.RegisterValidation(tag, fn, mensaje)` para reglas propias, y
`ParseBody` ya no hace panic con un body que no es struct (p. ej. un array JSON).

## Logs

- Los 5xx se registran en `ERROR` con su causa mediante el nuevo
  `(*logger.Logger).ErrorNoExit`. `logger.Error` sigue terminando el proceso.
- Las alertas que buscaban `WARN HTTP Error [500]` deben buscar `ERROR`.

## CORS se puede configurar

Antes CORS estaba fijo en `*` sin credenciales, y un middleware CORS propio no
afectaba los preflights. Configúralo con `cors.*` — ver
[Configuración → CORS](/es/guides/configuration/#cors). Sin propiedades, el
comportamiento no cambia.

## Un puerto ocupado detiene producción

Fuera de producción la App sigue pasando al siguiente puerto libre. Con
`app.env=production` ahora falla con `port N is already in use`: en plataformas
que asignan `PORT`, escuchar en otro puerto dejaba el servicio inalcanzable tras
su proxy mientras el proceso parecía sano.

## v0.14.0 — timeouts del servidor y proxies de confianza

- **El timeout de lectura ahora es 30s** (antes ilimitado) y las conexiones
  keep-alive inactivas se cierran a los 120s. Una petición cuyo body tarda más en
  llegar —una subida grande por un enlace lento— se corta: sube
  `server.read-timeout` para ese caso. El timeout de escritura sigue desactivado.
- **IP del cliente detrás de un proxy.** Define `server.proxy-header` y
  `server.trusted-proxies` (p. ej. `X-Forwarded-For` y `private` en Railway).
  Mientras no lo hagas, `c.IP()` sigue devolviendo la dirección del proxy, como antes.
- Los campos de config de tipo `time.Duration` aceptan `30s`, `2m`.

Ver [Configuración → Timeouts del servidor y proxies inversos](/es/guides/configuration/#timeouts-del-servidor-y-proxies-inversos).

## v0.15.0 — los valores del contexto son copias

El modo zero-copy de Fiber queda desactivado (`fiber.Config.Immutable`). Antes,
un valor conservado después del handler cambiaba solo: las trazas mostraban
`client.address` como `203.0.113.` y el log de peticiones del DevPanel rutas
mezcladas. No hay que hacer nada, salvo que hayas medido las asignaciones y las
quieras de vuelta: `server.zero-copy=true`. ss-keel-otel v1.4.1 y
ss-keel-devpanel v1.13.1 copian lo que guardan, así que funcionan bien en ambos modos.

## Dependencias

`ss-keel-core` exige `gofiber/fiber/v2` v2.52.12 (antes v2.52.0), por encima del
fix de CORS de CVE-2024-25124.

---

## ss-keel-jwt v1.9.0

- **Se verifica el issuer.** `ValidateToken` y `Middleware()` rechazan un token
  cuyo `iss` no es el de este provider (`jwt.issuer`, o `app.name` en proyectos
  generados). Servicios que comparten `JWT_SECRET` ya no aceptan los tokens del
  otro. Cambiar el issuer invalida los tokens emitidos: planéalo como una
  rotación de secreto.
- **Cuerpo del 401.** El middleware respondía `{"error": "..."}`; ahora responde
  `{"status_code": 401, "code": "UNAUTHORIZED", "message": "..."}` como todo
  error Keel. Actualiza los clientes que leían `error`.

## ss-keel-gorm v1.9.0 · ss-keel-mongo v1.9.0

- `FindPage` pagina una consulta filtrada con su total (gorm: scopes; mongo: un
  filtro). `FindAll` lista la tabla o colección completa: en una app
  multi-tenant, usa `FindPage`.
- `FindAll` de gorm paginaba sin `ORDER BY`, así que PostgreSQL podía repetir u
  omitir filas entre páginas; ahora ordena por clave primaria y normaliza
  `page`/`limit` (1, 20, máx 100).
- Las páginas vacías devuelven `"data": []` en vez de `null`.

## ss-keel-oauth v1.14

- El canje del token y la petición del perfil aparecen como spans de cliente
  dentro del callback (solo método, host y ruta — sin códigos ni tokens; no se
  envían headers de traza al proveedor).
- v1.14.2: las peticiones de perfil ignoraban `HTTPTimeout` (usaban un contexto
  de fondo), así que un proveedor colgado retenía el callback sin límite.
  Actualiza desde v1.12–v1.14.1. v1.14.0 además exigía Go 1.26 por error; v1.14.1 volvió a 1.25.

## ss-keel-oauth v1.12.0

**Fix de seguridad.** El login generaba un `state` OAuth pero el callback nunca
lo verificaba, así que aceptaba cualquier código de autorización: un atacante
podía dejar a la víctima logueada con la cuenta del atacante (login CSRF).

- El callback ahora exige la cookie `keel_oauth_<proveedor>` que define la ruta
  de login y el mismo `state`. El navegador la conserva en la redirección del
  proveedor (`SameSite=Lax`). Inicia todo login desde la ruta de login — una URL
  de callback abierta directamente responde `400`.
- Siempre se usa PKCE (S256). Google, GitHub y GitLab lo soportan.
- **El modo redirección pone el token en el fragmento**: `…/done#token=<jwt>` en
  vez de `…/done?token=<jwt>`. Actualiza el frontend para leer `location.hash`, o
  define `RedirectTokenInQuery: true` para mantener el query string.
- Nuevos `UserInfo.EmailVerified` y claim `email_verified`; nuevo
  `Config.OnLogin` para firmar tus propios usuarios; `ProviderConfig.BaseURL`
  para GitLab propio.
- `keel add oauth` ahora cablea Google y GitLab desde la configuración. En un
  `cmd/setup_oauth.go` existente, agrégalos a mano si los quieres.

## ss-keel-redis v1.5.0

- El log de arranque no enmascaraba nada: `redis connected [url=redis://:password@…]`.
  Rota la contraseña de Redis si esos logs llegaron a algún lugar que otros leen.
- Configuración del pool con propiedades `redis.pool.*`. Requiere ss-keel-core v0.14+.

## ss-keel-devpanel v1.13.0

Con `app.env=production` y `panel.secret` vacío, el panel se apaga solo al
arrancar —aunque `panel.enabled=true`— y deja de capturar peticiones. Para
mantener un panel en producción a propósito, define `KEEL_PANEL_SECRET`.

## ss-keel-otel v1.4.0

`otel.service-name` usa `app.name` por defecto en vez de `my-app`. Los proyectos
nuevos reciben `otel.service-name=${OTEL_SERVICE_NAME:}`. En un proyecto
existente, `.env` puede tener aún `OTEL_SERVICE_NAME=my-app` de `keel add otel`:
pon el nombre de tu servicio o déjalo vacío, y revisa los dashboards filtrados
por `service.name`.

## ss-keel-gorm v1.8.1

- Las subqueries ya no generan un span raíz ni un evento de DevPanel propio:
  GORM las arma en modo DryRun y nunca las envía.
- Los spans de `Table("users AS u")` se llaman `SELECT users`, con
  `db.collection.name=users` (antes, el alias `u`).
- Los spans de `Exec`/`Raw` se nombran por su palabra SQL (`UPDATE`, `SELECT`), no `RAW`.
- Vuelve a requerir Go 1.25.0 (v1.8.0 exigía 1.25.7 por go-mssqldb).

## ss-keel-redis v1.4.1

Vuelve a requerir Go 1.25.0 (v1.4.0 declaraba 1.25.7 sin necesitarlo).

## CLI keel v1.26.0

- `keel add`, `keel generate` y `keel addon` funcionan en proyectos creados con
  `keel new --without-starter-module` (exigían un directorio `internal/`).
- Las llamadas de una línea repetidas en `cmd/main.go` (`app.Use(...)`,
  `x.RegisterWithPanel(panel)`) se insertan juntas, sin una línea en blanco cada una.
- `keel generate --help` lista los tipos de componente.
- `keel doctor` avisa de directivas `replace` que apuntan a una ruta local.

## Checklist de despliegue

1. Actualiza: `keel upgrade`, luego `go get` de core y de los addons que uses; `go mod tidy`.
2. Compara la lista de rutas (`/docs/openapi.json`) con la versión anterior.
3. Busca en el frontend comparaciones con `errors[].field` y lecturas de `.error` en 401.
4. Define `KEEL_PANEL_SECRET` o `KEEL_PANEL_ENABLED=false` explícitamente en producción.
5. Define `OTEL_SERVICE_NAME` (o déjalo vacío) y revisa los dashboards de trazas.
6. Pasa las alertas de `HTTP Error [5xx]` de `WARN` a `ERROR`.
