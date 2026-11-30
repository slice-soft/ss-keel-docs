---
title: Migrar al CLI keel v1.28
description: OpenTelemetry y DevPanel se configuran justo después de core.New, así ven las rutas que registran otros addons.
---

`keel` v1.28.0, `ss-keel-otel` v1.6.0 y `ss-keel-devpanel` v1.14.1 cambian
dónde escribe `keel add` el setup de OTel y DevPanel en `cmd/main.go`. Los
proyectos nuevos no tienen que hacer nada.

## Por qué

Fiber ejecuta un middleware solo para las rutas registradas **después** de él.
Los dos addons instalan uno (`setupOtel` el de trazas, `setupDevPanel` el
registro de peticiones), y `keel add` los escribía debajo de los setups que ya
estaban. `setupOAuth` registra él mismo las rutas de login y callback, así que
en un proyecto con OAuth instalado antes:

- `GET /auth/<proveedor>` y `/auth/<proveedor>/callback` no tenían server span;
- el intercambio del token y la consulta del perfil al proveedor se exportaban
  como **spans raíz huérfanos**, sin relación con ninguna petición;
- esas peticiones no aparecían en el registro de peticiones de DevPanel.

Lo encontró el smoke test del ecosistema, que levanta un proyecto con mongo,
redis, oauth, devpanel y otel contra un GitLab falso.

## Qué cambia

`keel add otel` y `keel add devpanel` escriben ahora su setup justo después de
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

Como el middleware de trazas ahora corre antes de que se monte DevPanel,
`ss-keel-otel` v1.6.0 omite las peticiones bajo `panel.path` (`/keel/panel`
por defecto): el panel se consulta a sí mismo cada pocos segundos y taparía
las trazas de la aplicación. `/health` lo registra `core.New` y tampoco se
traza.

## Proyectos existentes

Mueve los dos bloques a mano justo debajo de `app := core.New(...)` y luego
actualiza el addon:

```bash
go get github.com/slice-soft/ss-keel-otel@latest
go mod tidy
```

Las líneas `RegisterWithPanel(panel)` se quedan donde están, después de todos
los setups. Si no los mueves, actualizar solo otel no cambia nada: las rutas
registradas antes de `setupOtel` siguen sin trazarse.

## Requisitos

Los manifests oficiales marcan los dos pasos con `"after_app": true`. Los CLIs
anteriores a v1.28.0 ignoran el campo y mantienen la ubicación anterior.
