---
title: Migrar al CLI keel v1.24
description: El código generado recibe contracts.Logger y los módulos con componentes sin usar compilan.
---

`keel` v1.24.0 cambia el código que escribe `keel generate`. **El código que ya
generaste no se reescribe** y sigue compilando; los cambios aplican a los
archivos que generes después de actualizar el CLI (`keel upgrade`).

## Los componentes generados reciben `contracts.Logger`

Los constructores de controllers, services, repositories, guards, middleware,
checkers, hooks, events y schedulers generados aceptan ahora la interfaz
`contracts.Logger` en vez del tipo concreto `*logger.Logger`:

```go
// antes
func NewUsersService(log *logger.Logger) *UsersService

// desde v1.24
func NewUsersService(log contracts.Logger) *UsersService
```

`appLogger` en `cmd/main.go` sigue siendo un `*logger.Logger` y cumple la
interfaz, así que el cableado no cambia. Lo que ganas: puedes pasar un logger
envuelto — por ejemplo `panel.WrapLogger(appLogger)` del DevPanel — sin editar
el código generado.

**Proyectos mixtos:** los componentes viejos conservan `*logger.Logger` y los
nuevos reciben `contracts.Logger`. Ambos compilan juntos. Un valor de tipo
`contracts.Logger` no se puede pasar a un constructor viejo; para unificarlos,
cambia `*logger.Logger` por `contracts.Logger` en los archivos viejos y el import
`ss-keel-core/logger` por `ss-keel-core/contracts`.

## Los módulos con componentes sin usar compilan

Un módulo generado con `--transactional`, o un service/repository agregado a un
módulo donde nada lo consume, fallaba con `declared and not used`. El registro
del módulo ahora descarta esos valores de forma explícita:

```go
billingService := NewBillingService(m.log)
_ = billingService // not passed to a controller yet
```

Reemplaza la línea `_ =` por el cableado real cuando uses el componente.

## Repositorios Mongo en un módulo existente

`keel generate repository <módulo>/<nombre> --mongo` producía un literal de
entidad que no compilaba (`unknown field ID`) y no guardaba `created_at` /
`updated_at`. Los repositorios generados con v1.24 son correctos. Si generaste
uno con un CLI anterior y lo arreglaste a mano, no hay nada que hacer; si no,
regenéralo o copia las funciones de mapeo de un módulo creado con
`keel generate module <nombre> --mongo`.
