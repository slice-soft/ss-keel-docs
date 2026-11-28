---
title: OTel Installation
description: Install ss-keel-otel and understand the generated Keel wiring.
---

Install the addon with:

```bash
keel add otel
```

Manual install:

```bash
go get github.com/slice-soft/ss-keel-otel
```

## What `keel add otel` generates

- Adds `github.com/slice-soft/ss-keel-otel` to dependencies.
- Creates `cmd/setup_otel.go`.
- Injects `otelProvider := setupOtel(app, appLogger)` (plus `_ = otelProvider`) into `cmd/main.go`.
- Appends OTel property keys and `.env` examples.

Generated bootstrap:

```go
// cmd/setup_otel.go — created by keel add otel
package main

import (
	"github.com/slice-soft/ss-keel-core/config"
	"github.com/slice-soft/ss-keel-core/contracts"
	"github.com/slice-soft/ss-keel-core/core"
	ssotel "github.com/slice-soft/ss-keel-otel/otel"
)

// setupOtel initialises the OpenTelemetry SDK and registers the Fiber HTTP middleware.
// All telemetry is skipped when OTEL_ENABLED=false.
func setupOtel(app *core.App, log contracts.Logger) *ssotel.Provider {
	otelConfig := config.MustLoadConfig[ssotel.Config]()
	otelConfig.Logger = log

	provider, err := ssotel.New(otelConfig)
	if err != nil {
		log.Error("failed to initialise otel: %v", err)
		return provider
	}

	app.SetTracer(provider)
	app.Fiber().Use(provider.Middleware())
	app.OnShutdown(provider.Shutdown)

	return provider
}
```

The following is injected into `cmd/main.go`:

```go
otelProvider := setupOtel(app, appLogger)
_ = otelProvider
```

## Setup order

OTel middleware must be registered **before modules** so every request gets a span. The generated injection point ensures this when combined with the standard `keel new` scaffold.

This is the order `keel add` generates. Routes registered before `setupOtel` (like `/health` and the DevPanel) get no span:

```go
// cmd/main.go as generated, plus the DevPanel registration
db := setupGorm(app, appLogger)          // query spans join the request span
panel := setupDevPanel(app)              // its routes are registered before otel: not traced
otelProvider := setupOtel(app, appLogger) // spans for every module route registered after it
otelProvider.RegisterWithPanel(panel)    // written by keel add when devpanel is installed
```
