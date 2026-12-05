---
title: Migration guides
description: What changes when you upgrade a Keel addon or the CLI, and what to do about it.
---

Keel addons follow semantic versioning, but a minor release can still change
**observable behaviour** — span names, attribute keys, generated code — that
dashboards, alerts or your own code depend on. Each guide below lists those
changes for one release and the exact steps to adopt it.

Upgrading a dependency only affects a project when you run `go get` on it.
New projects created with `keel new` / `keel add` already start on the latest
behaviour and need no migration.

| Release | Impact | Guide |
|---|---|---|
| `ss-keel-core` v0.17.0 · `ss-keel-mail` v1.0.0 | `Mailer.Send` returns `SendResult`; optional template, batch and scheduled mail contracts | [Core v0.17](/en/migrations/ss-keel-core-0-17/) |
| `keel` CLI v1.28.0 · otel v1.6.0 · devpanel v1.14.1 | OTel and DevPanel set up right after `core.New`: OAuth routes traced and logged; DevPanel requests not traced | [CLI v1.28](/en/migrations/keel-cli-1-28/) |
| keel v1.27.0 · core v0.16.0 · all addons | **Go 1.26 minimum** (Go 1.25 is out of support) | [Go 1.26](/en/migrations/ss-keel-core-0-13/#go-126-minimum-november-2026) |
| `ss-keel-oauth` v1.14.2 | Provider calls traced; profile calls honour `HTTPTimeout` | [OAuth v1.14](/en/migrations/ss-keel-core-0-13/#ss-keel-oauth-v114) |
| `ss-keel-gorm` v1.9.0 · `ss-keel-mongo` v1.9.0 | `FindPage` (filtered paging); gorm pages are ordered | [gorm / mongo v1.9](/en/migrations/ss-keel-core-0-13/#ss-keel-gorm-v190--ss-keel-mongo-v190) |
| `ss-keel-oauth` v1.12.0 · `ss-keel-redis` v1.5.0 | **Security**: OAuth state was never checked (login CSRF); token in the redirect fragment; Redis password in logs | [OAuth v1.12 / Redis v1.5](/en/migrations/ss-keel-core-0-13/#ss-keel-oauth-v1120) |
| `ss-keel-core` v0.15.0 · otel v1.4.1 · devpanel v1.13.1 | Context values are copies (zero-copy opt-in); fixes corrupted `client.address` and request log | [Core v0.15](/en/migrations/ss-keel-core-0-13/#v0150--context-values-are-copies) |
| `ss-keel-core` v0.14.0 | Read timeout 30s by default; client IP behind trusted proxies | [Core v0.13 / v0.14](/en/migrations/ss-keel-core-0-13/#v0140--server-timeouts-and-trusted-proxies) |
| `ss-keel-core` v0.13.0 · jwt v1.9.0 · devpanel v1.13.0 · otel v1.4.0 · gorm v1.8.1 · redis v1.4.1 · CLI v1.26.0 | **Security**: grouped modules get their prefix and guards; error bodies; CORS; JWT issuer; DevPanel in production | [Core v0.13 and addons](/en/migrations/ss-keel-core-0-13/) |
| `ss-keel-otel` v1.3.0 | Telemetry: attribute keys, span names and status, new metrics | [OpenTelemetry v1.3](/en/migrations/ss-keel-otel-1-3/) |
| `ss-keel-gorm` v1.7.2 · v1.8.0 | SQLite driver without cgo; a span per query | [GORM v1.7.2 / v1.8](/en/migrations/ss-keel-gorm-1-8/) |
| `ss-keel-mongo` v1.8.0 · `ss-keel-redis` v1.4.0 | A span per command | [Mongo v1.8 / Redis v1.4](/en/migrations/ss-keel-mongo-redis-tracing/) |
| `keel` CLI v1.25.0 | `keel add` registers addons with DevPanel; `otelProvider` variable | [CLI v1.25](/en/migrations/keel-cli-1-25/) |
| `keel` CLI v1.24.0 | Generated code takes `contracts.Logger` | [CLI v1.24](/en/migrations/keel-cli-1-24/) |

## How to upgrade an addon

```bash
go get github.com/slice-soft/ss-keel-otel@latest
go mod tidy
keel doctor
```

Read the guide **before** deploying to an environment that has dashboards or
alerts: the code keeps compiling, so nothing fails at build time when a
query starts returning no data.
