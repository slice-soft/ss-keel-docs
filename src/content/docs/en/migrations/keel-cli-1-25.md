---
title: Migrating to keel CLI v1.25
description: keel add registers addons with DevPanel, and removing an addon no longer leaves broken lines.
---

`keel` v1.25.0 (2026-11-28) changes what `keel add` and `keel addon remove`
write to `cmd/main.go`. Nothing to do for new projects.

## Automatic DevPanel registration

When DevPanel is installed, `keel add` now writes the registration of every
official addon that streams events to it, in either install order:

```go
db := setupGorm(app, appLogger)
panel := setupDevPanel(app)
db.RegisterWithPanel(panel)
```

Installing DevPanel last registers the addons already listed in `keel.toml`.
Removing an addon removes its line; removing DevPanel removes all of them.

**Existing projects:** lines you wrote by hand with the same text are detected
and not duplicated. Lines written with a different variable name stay as they
are.

## `otelProvider` in `cmd/main.go`

`keel add otel` now writes:

```go
otelProvider := setupOtel(app, appLogger)
_ = otelProvider
```

instead of `_ = setupOtel(app, appLogger)`, so there is a variable to register
with DevPanel. Projects that already have the old line keep working: the CLI
does not rewrite it, and prints the line to add when you install DevPanel. To
adopt the new form, replace the old line with the two above.

## Removing an addon keeps `main.go` compiling

`keel addon remove` used to delete only the line that matched the addon's
guard, leaving follow-up lines such as `_ = jwtProvider` behind — the project
then failed with `undefined: jwtProvider`. It now removes every line the addon
wrote. If an earlier removal left such a line, delete it by hand.

## Requires

Official addon manifests declare `"panel": {"register": "<var>"}` since
2026-11-28. Older CLIs ignore the field, so they keep installing addons as
before, without the registration.
