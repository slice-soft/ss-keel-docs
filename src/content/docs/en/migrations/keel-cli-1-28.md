---
title: Migrating to keel CLI v1.28
description: OpenTelemetry and DevPanel are set up right after core.New, so they see the routes other addons register.
---

`keel` v1.28.0, `ss-keel-otel` v1.6.0 and `ss-keel-devpanel` v1.14.1 change
where `keel add` writes the OTel and DevPanel setup in `cmd/main.go`. New
projects need nothing.

## Why

Fiber runs a middleware only for routes registered **after** it. Both addons
install one (`setupOtel` the tracing middleware, `setupDevPanel` the request
log), and `keel add` used to write them below the setups that were already
there. `setupOAuth` registers the login and callback routes itself, so in a
project with OAuth installed first:

- `GET /auth/<provider>` and `/auth/<provider>/callback` had no server span;
- the token exchange and profile calls to the provider were exported as
  **orphan root spans**, unrelated to any request;
- those requests never showed up in DevPanel's request log.

The ecosystem smoke test found it by running a project with mongo, redis,
oauth, devpanel and otel against a fake GitLab.

## What changes

`keel add otel` and `keel add devpanel` now write their setup right after
`app := core.New(...)`:

```go
app := core.New(appConfig)

otelProvider := setupOtel(app, appLogger)
_ = otelProvider

panel := setupDevPanel(app)
defer panel.Shutdown()

jwtProvider := setupJWT(app, appLogger)
oauthManager := setupOAuth(app, jwtProvider, appLogger)
```

Because the tracing middleware now runs before DevPanel mounts, `ss-keel-otel`
v1.6.0 skips requests under `panel.path` (`/keel/panel` by default): the panel
polls itself every few seconds and would bury the application's traces.
`/health` is registered by `core.New` and is not traced either.

## Existing projects

Move the two blocks by hand, right below `app := core.New(...)`, then update
the addon:

```bash
go get github.com/slice-soft/ss-keel-otel@latest
go mod tidy
```

The `RegisterWithPanel(panel)` lines stay where they are, after every setup.
Without the move, upgrading otel alone changes nothing: routes registered
above `setupOtel` stay untraced.

## Requires

The official manifests mark both steps with `"after_app": true`. CLIs older
than v1.28.0 ignore the field and keep the previous placement.
