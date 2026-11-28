---
title: Instalacion de OTel
description: Instalar ss-keel-otel y entender el wiring generado para Keel.
---

Instala el addon con:

```bash
keel add otel
```

Instalación manual:

```bash
go get github.com/slice-soft/ss-keel-otel
```

## Que genera `keel add otel`

- Agrega `github.com/slice-soft/ss-keel-otel` a las dependencias.
- Crea `cmd/setup_otel.go`.
- Inyecta `otelProvider := setupOtel(app, appLogger)` (más `_ = otelProvider`) en `cmd/main.go`.
- Añade las claves de propiedades OTel y los ejemplos de `.env`.

Bootstrap generado:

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

Lo que se inyecta en `cmd/main.go`:

```go
otelProvider := setupOtel(app, appLogger)
_ = otelProvider
```

## Orden de setup

El middleware OTel debe registrarse **antes de los módulos** para que cada petición reciba un span. El punto de inyección generado garantiza esto en la estructura de `keel new`.

Este es el orden que genera `keel add`. Las rutas registradas antes de `setupOtel` (como `/health` y el DevPanel) no reciben span:

```go
// cmd/main.go tal como se genera, más el registro en DevPanel
db := setupGorm(app, appLogger)          // los spans de queries cuelgan del span de la petición
panel := setupDevPanel(app)              // sus rutas se registran antes que otel: no se trazan
otelProvider := setupOtel(app, appLogger) // spans para cada ruta de módulo registrada después
otelProvider.RegisterWithPanel(panel)    // lo escribe keel add si devpanel está instalado
```
