---
title: Migrar al CLI keel v1.25
description: keel add registra los addons en DevPanel, y quitar un addon ya no deja líneas rotas.
---

`keel` v1.25.0 (2026-11-28) cambia lo que `keel add` y `keel addon remove`
escriben en `cmd/main.go`. Los proyectos nuevos no tienen que hacer nada.

## Registro automático en DevPanel

Con DevPanel instalado, `keel add` escribe ahora el registro de cada addon
oficial que le envía eventos, en cualquier orden de instalación:

```go
db := setupGorm(app, appLogger)
panel := setupDevPanel(app)
db.RegisterWithPanel(panel)
```

Instalar DevPanel al final registra los addons que ya figuran en `keel.toml`.
Quitar un addon quita su línea; quitar DevPanel las quita todas.

**Proyectos existentes:** las líneas que escribiste a mano con el mismo texto se
detectan y no se duplican. Las escritas con otro nombre de variable se quedan
como están.

## `otelProvider` en `cmd/main.go`

`keel add otel` escribe ahora:

```go
otelProvider := setupOtel(app, appLogger)
_ = otelProvider
```

en vez de `_ = setupOtel(app, appLogger)`, para que haya una variable que
registrar en DevPanel. Los proyectos con la línea vieja siguen funcionando: el
CLI no la reescribe e imprime la línea a agregar cuando instalas DevPanel. Para
adoptar la forma nueva, reemplaza la línea vieja por las dos de arriba.

## Quitar un addon deja `main.go` compilando

`keel addon remove` borraba solo la línea que coincidía con el guard del addon
y dejaba líneas como `_ = jwtProvider` — el proyecto fallaba con
`undefined: jwtProvider`. Ahora quita todas las líneas que escribió el addon. Si
una eliminación anterior dejó una línea así, bórrala a mano.

## Requisitos

Los manifests de los addons oficiales declaran `"panel": {"register": "<var>"}`
desde el 2026-11-28. Los CLI anteriores ignoran el campo, así que siguen
instalando addons como antes, sin el registro.
