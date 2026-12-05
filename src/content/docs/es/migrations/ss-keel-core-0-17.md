---
title: Migrar a ss-keel-core v0.17
description: Mailer.Send devuelve SendResult; nuevos contratos de correo opcionales para plantillas, lotes y envíos programados.
---

`ss-keel-core` v0.17.0 amplía los contratos de correo para [`ss-keel-mail`](/es/addons/ss-keel-mail/) v1.0.0. Solo tiene que cambiar el código que **implementa** `contracts.Mailer`; nada más cambia en core, y los proyectos que no envían correo no necesitan nada.

## Qué cambia

`Mailer.Send` devuelve el ID del mensaje en el proveedor:

```diff
 type Mailer interface {
-    Send(ctx context.Context, mail Mail) error
+    Send(ctx context.Context, mail Mail) (SendResult, error)
 }
```

```go
type SendResult struct {
    ID         string // ID del mensaje en el proveedor (lo traen los webhooks de eventos)
    ScheduleID string // lo que recibe Cancel; solo lo llenan Schedule y ScheduleTemplate
}
```

`Mail` suma `ReplyTo`, `Headers`, `Tags` y `Metadata`. Contratos opcionales nuevos, que se detectan con un type assertion sobre un `Mailer`:

| Contrato | Métodos |
|---|---|
| `TemplateMailer` | `SendTemplate(ctx, TemplateMail) (SendResult, error)` |
| `BatchMailer` | `SendBatch(ctx, []Mail) ([]SendResult, error)` |
| `ScheduledMailer` | `Schedule(ctx, Mail, time.Time)`, `ScheduleTemplate(ctx, TemplateMail, time.Time)`, `Cancel(ctx, scheduleID)` |

Ver [Interfaces → Mailer](/es/reference/interfaces#mailer).

## Quién tiene que actuar

- **Tu propia implementación de `Mailer`** (un adaptador escrito a mano o un fake de tests): devuelve un `SendResult` desde `Send`. `contracts.SendResult{}` es un valor válido si no tienes ID.
- **Quien llama a `Send`**: `err := mailer.Send(ctx, m)` ya no compila; usa `_, err := mailer.Send(ctx, m)`, o guarda `res.ID` para correlacionar con el proveedor.
- **Todos los demás**: nada. Los demás addons siguen funcionando con v0.17.0 sin cambios.

## Actualizar

```bash
go get github.com/slice-soft/ss-keel-core@v0.17.0
go mod tidy
go build ./...
```

El compilador señala cada llamada o implementación de `Send` que hay que actualizar.
