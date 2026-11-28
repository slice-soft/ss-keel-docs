---
title: Migrating to keel CLI v1.24
description: Generated code takes contracts.Logger, and modules with unused components compile.
---

`keel` v1.24.0 changes the code that `keel generate` writes. **Code you already
generated is not rewritten** and keeps compiling; the changes apply to files
generated after you upgrade the CLI (`keel upgrade`).

## Generated components take `contracts.Logger`

Constructors in generated controllers, services, repositories, guards,
middleware, checkers, hooks, events and schedulers now accept the
`contracts.Logger` interface instead of the concrete `*logger.Logger`:

```go
// before
func NewUsersService(log *logger.Logger) *UsersService

// from v1.24
func NewUsersService(log contracts.Logger) *UsersService
```

`appLogger` in `cmd/main.go` is still a `*logger.Logger` and satisfies the
interface, so wiring does not change. What you gain: you can pass a wrapped
logger — for example DevPanel's `panel.WrapLogger(appLogger)` — without
editing generated code.

**Mixed projects:** old components keep `*logger.Logger`, new ones take
`contracts.Logger`. Both compile side by side. A value of type
`contracts.Logger` cannot be passed to an old constructor; to align them,
replace `*logger.Logger` with `contracts.Logger` in the old files and swap the
import `ss-keel-core/logger` for `ss-keel-core/contracts`.

## Modules with unused components compile

A module generated with `--transactional`, or a service/repository added to a
module where nothing consumes it, used to fail with
`declared and not used`. The module registry now discards those values
explicitly:

```go
billingService := NewBillingService(m.log)
_ = billingService // not passed to a controller yet
```

Replace the `_ =` line with real wiring when you use the component.

## Mongo repositories in an existing module

`keel generate repository <module>/<name> --mongo` produced an entity literal
that did not compile (`unknown field ID`) and did not persist `created_at` /
`updated_at`. Repositories generated with v1.24 are correct. If you generated
one with an earlier CLI and fixed it by hand, nothing to do; otherwise
regenerate it or copy the mapping functions from a module created with
`keel generate module <name> --mongo`.
