---
title: Migrate to ss-keel-core v0.13 and the November 2026 addon fixes
description: Grouped modules get their prefix and guards, error bodies keep their detail, CORS becomes configurable — plus the jwt, devpanel, otel, gorm, redis and CLI releases that ship with it.
---

`ss-keel-core` v0.13.0 fixes behaviour that a real project depends on: routes
move, error bodies change shape, and a misconfigured port now stops the app.
Read this before deploying.

```bash
go get github.com/slice-soft/ss-keel-core@v0.13.0
go mod tidy
keel doctor
```

## Go 1.26 minimum (November 2026)

Go 1.25 no longer receives security fixes: Go supports the two latest releases,
1.26 and 1.27. ss-keel-core v0.16.0, ss-keel-jwt v1.10.0, ss-keel-oauth v1.15.0,
ss-keel-redis v1.6.0, ss-keel-mongo v1.10.0, ss-keel-otel v1.5.0,
ss-keel-devpanel v1.14.0, ss-keel-gorm v1.10.0 and keel v1.27.0 declare
`go 1.26.0`, and `keel new` writes it.

- **Upgrading any of them raises your project's `go` directive to 1.26.0.**
  With the default `GOTOOLCHAIN=auto`, Go downloads 1.26 by itself; with
  `GOTOOLCHAIN=local`, install Go 1.26+ first (CI images, Dockerfiles:
  `golang:1.27`).
- No API changes. The Keel repositories are tested on Go 1.26.0 and on the
  latest release (1.27).
- Go 1.27 itself changes some behaviour of the standard library (e.g.
  `encoding/json` backed by v2, `go test` running the `stdversion` vet check);
  read the [Go 1.27 release notes](https://go.dev/doc/go1.27) before moving
  your build to it.

## Modules mounted on a group get its prefix and middlewares

**This is a security fix.** `Group.Use(module)` used to register the module's
routes on the app, ignoring the group:

```go
api := app.Group("/api", authGuard.Middleware())
api.Use(users.NewModule(appLogger, db))
// before v0.13: GET /users — no /api prefix, NO auth guard
// v0.13:        GET /api/users — guarded
```

`Group.RegisterController` was never affected.

**Who must act:** every project that calls `.Use(...)` on a group.

1. List your routes before and after the upgrade (the startup log prints
   `Route registered: [GET] /api/users` in development, and `/docs/openapi.json`
   lists them). Paths of grouped modules gain the group prefix.
2. Update clients, gateways and health checks that called the unprefixed paths.
3. If you relied on the unprefixed paths, mount those modules with `app.Use`
   instead of the group.
4. Check that guarded routes now answer `401` without a token.

A group created inside a module that is mounted on a group nests under it:
prefixes concatenate and the outer middlewares run first.

## Error bodies keep their detail

`ParseBody` errors used to be overwritten by the error handler. The client got
`{"status_code":422,"message":"Unprocessable Entity"}`, never the fields that
failed. Now:

```json
{
  "status_code": 422,
  "code": "VALIDATION_ERROR",
  "message": "validation error",
  "errors": [{ "field": "address.city", "message": "this field is required" }]
}
```

| Change | Before | v0.13 |
|---|---|---|
| 422 body | `message` only | `code` + `errors[]` |
| 400 (bad JSON) | `"message": "Bad Request"` | `"code": "BAD_REQUEST", "message": "invalid request body"` |
| `errors[].field` | Go name (`Email`) | JSON name with path (`email`, `address.city`) |
| `min`/`max` on numbers | `minimum 2000 characters` | `must be at least 2000` |
| `oneof` | `validation failed: oneof` | `must be one of: A, B` |
| plain `error` → 500 | `message` = the error text | `"Internal Server Error"`; text only in the log |
| malformed request (fasthttp) | raw request, headers included, in body and log | `"Bad Request"`; nothing of the request logged |

**Who must act:** frontends that parse `errors[].field` with Go names, and
handlers that rely on a plain error's text reaching the client — return a
`*KError` (`core.BadRequest`, `core.Conflict`, …) for messages meant for users.

New: `validation.RegisterValidation(tag, fn, message)` for custom rules, and
`ParseBody` no longer panics on a non-struct body (e.g. a JSON array).

## Logging

- 5xx responses are logged at `ERROR` with their cause through the new
  `(*logger.Logger).ErrorNoExit`. `logger.Error` still terminates the process.
- Alerts that matched `WARN HTTP Error [500]` should match `ERROR` now.

## CORS is configurable

Before, CORS was fixed to `*` without credentials, and adding your own CORS
middleware had no effect on preflights. Configure it with `cors.*` — see
[Configuration → CORS](/en/guides/configuration/#cors). The default (no
properties) is unchanged.

## A busy port stops production

Outside production the App still moves to the next free port. With
`app.env=production` it now fails with `port N is already in use`: on platforms
that assign `PORT`, listening on another port left the service unreachable
behind its proxy while the process looked healthy.

## v0.14.0 — server timeouts and trusted proxies

- **Read timeout is now 30s** (was unlimited) and idle keep-alive connections
  close after 120s. A request whose body takes longer to arrive — a large upload
  on a slow link — is cut: raise `server.read-timeout` for it. Write timeout
  stays off.
- **Client IP behind a proxy.** Set `server.proxy-header` and
  `server.trusted-proxies` (e.g. `X-Forwarded-For` and `private` on Railway).
  Until you do, `c.IP()` keeps returning the proxy's address, as before.
- Config fields of type `time.Duration` accept `30s`, `2m`.

See [Configuration → Server timeouts and reverse proxies](/en/guides/configuration/#server-timeouts-and-reverse-proxies).

## v0.15.0 — context values are copies

Fiber's zero-copy mode is now off (`fiber.Config.Immutable`). Before, a value
kept past the handler changed under you: traces showed `client.address` as
`203.0.113.` and the DevPanel request log showed spliced paths. Nothing to do
unless you measured the allocations and want them back: `server.zero-copy=true`.
ss-keel-otel v1.4.1 and ss-keel-devpanel v1.13.1 copy what they keep, so they
are correct in either mode.

## Dependencies

`ss-keel-core` requires `gofiber/fiber/v2` v2.52.12 (from v2.52.0), above the
CORS fix of CVE-2024-25124.

---

## ss-keel-jwt v1.9.0

- **Issuer is checked.** `ValidateToken` and `Middleware()` reject a token whose
  `iss` is not this provider's issuer (`jwt.issuer`, else `app.name` in generated
  projects). Services that share `JWT_SECRET` no longer accept each other's
  tokens. Changing the issuer invalidates the tokens already issued: plan it like
  a secret rotation.
- **401 body.** The middleware answered `{"error": "..."}`; it now answers
  `{"status_code": 401, "code": "UNAUTHORIZED", "message": "..."}` like every
  Keel error. Update clients that read `error`.

## ss-keel-gorm v1.9.0 · ss-keel-mongo v1.9.0

- `FindPage` pages a filtered query with its total (gorm: scopes; mongo: a
  filter). `FindAll` lists the whole table or collection: in a multi-tenant
  app, use `FindPage`.
- gorm `FindAll` paginated without `ORDER BY`, so PostgreSQL could repeat or
  skip rows between pages; it now orders by primary key and normalizes
  `page`/`limit` (1, 20, max 100).
- Empty pages return `"data": []` instead of `null`.

## ss-keel-oauth v1.14

- The token exchange and profile requests appear as client spans under the
  callback (method, host and path only — no codes or tokens; no trace headers
  are sent to the provider).
- v1.14.2: profile requests ignored `HTTPTimeout` (they used a background
  context), so a hanging provider held the callback indefinitely. Upgrade from
  v1.12–v1.14.1. v1.14.0 also required Go 1.26 by mistake; v1.14.1 restored 1.25.

## ss-keel-oauth v1.12.0

**Security fix.** The login generated an OAuth `state` but the callback never
checked it, so any authorization code was accepted: an attacker could sign a
victim into the attacker's account (login CSRF).

- The callback now requires the `keel_oauth_<provider>` cookie set by the login
  route and the same `state`. Browsers keep it on the provider's redirect
  (`SameSite=Lax`). Start every login from the login route — a callback URL
  opened directly answers `400`.
- PKCE (S256) is always used. Google, GitHub and GitLab support it.
- **Redirect mode puts the token in the fragment**: `…/done#token=<jwt>` instead
  of `…/done?token=<jwt>`. Update the frontend to read `location.hash`, or set
  `RedirectTokenInQuery: true` to keep the query string.
- New `UserInfo.EmailVerified` and `email_verified` claim; new `Config.OnLogin`
  to sign your own users; `ProviderConfig.BaseURL` for self-managed GitLab.
- `keel add oauth` now wires Google and GitLab from configuration. In an
  existing `cmd/setup_oauth.go`, add them by hand if you want them.

## ss-keel-redis v1.5.0

- The startup log masked nothing: `redis connected [url=redis://:password@…]`.
  Rotate the Redis password if those logs were shipped somewhere others read.
- Pool settings from `redis.pool.*` properties. Requires ss-keel-core v0.14+.

## ss-keel-devpanel v1.13.0

With `app.env=production` and an empty `panel.secret`, the panel turns itself
off at startup — even if `panel.enabled=true` — and stops capturing requests.
To keep a production panel on purpose, set `KEEL_PANEL_SECRET`.

## ss-keel-otel v1.4.0

`otel.service-name` defaults to `app.name` instead of `my-app`. New projects get
`otel.service-name=${OTEL_SERVICE_NAME:}`. In an existing project, `.env` may
still hold `OTEL_SERVICE_NAME=my-app` from `keel add otel`: set it to your
service name or clear it, and update dashboards filtered on `service.name`.

## ss-keel-gorm v1.8.1

- Subqueries no longer produce a root span and a DevPanel event of their own:
  GORM builds them in DryRun mode and never sends them.
- Spans of `Table("users AS u")` are named `SELECT users`, with
  `db.collection.name=users` (was the alias `u`).
- `Exec`/`Raw` spans are named by their SQL keyword (`UPDATE`, `SELECT`), not `RAW`.
- Requires Go 1.25.0 again (v1.8.0 required 1.25.7 through go-mssqldb).

## ss-keel-redis v1.4.1

Requires Go 1.25.0 again (v1.4.0 declared 1.25.7 without needing it).

## keel CLI v1.26.0

- `keel add`, `keel generate` and `keel addon` work in projects created with
  `keel new --without-starter-module` (they required an `internal/` directory).
- Repeated one-line calls in `cmd/main.go` (`app.Use(...)`,
  `x.RegisterWithPanel(panel)`) are inserted together, without a blank line each.
- `keel generate --help` lists the component types.
- `keel doctor` warns about `replace` directives that point at a local path.

## Deployment checklist

1. Upgrade: `keel upgrade`, then `go get` core and the addons you use; `go mod tidy`.
2. Diff the route list (`/docs/openapi.json`) against the previous release.
3. Search the frontend for `errors[].field` comparisons and for `.error` on 401s.
4. Set `KEEL_PANEL_SECRET` or `KEEL_PANEL_ENABLED=false` explicitly in production.
5. Set `OTEL_SERVICE_NAME` (or clear it) and check your trace dashboards.
6. Move `HTTP Error [5xx]` alerts from `WARN` to `ERROR`.
