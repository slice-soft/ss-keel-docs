---
title: Migrating to ss-keel-core v0.17
description: Mailer.Send returns SendResult; new optional mail contracts for templates, batches and scheduling.
---

`ss-keel-core` v0.17.0 extends the mail contracts for [`ss-keel-mail`](/en/addons/ss-keel-mail/) v1.0.0. Only code that **implements** `contracts.Mailer` has to change; nothing else in core changes, and projects that do not send mail need nothing.

## What changes

`Mailer.Send` returns the provider's message ID:

```diff
 type Mailer interface {
-    Send(ctx context.Context, mail Mail) error
+    Send(ctx context.Context, mail Mail) (SendResult, error)
 }
```

```go
type SendResult struct {
    ID         string // provider message ID (event webhooks carry it)
    ScheduleID string // what Cancel takes; set only by Schedule and ScheduleTemplate
}
```

`Mail` gains `ReplyTo`, `Headers`, `Tags` and `Metadata`. New optional contracts, found with a type assertion on a `Mailer`:

| Contract | Methods |
|---|---|
| `TemplateMailer` | `SendTemplate(ctx, TemplateMail) (SendResult, error)` |
| `BatchMailer` | `SendBatch(ctx, []Mail) ([]SendResult, error)` |
| `ScheduledMailer` | `Schedule(ctx, Mail, time.Time)`, `ScheduleTemplate(ctx, TemplateMail, time.Time)`, `Cancel(ctx, scheduleID)` |

See [Interfaces → Mailer](/en/reference/interfaces#mailer).

## Who has to act

- **Your own `Mailer` implementation** (a hand-written adapter or a test fake): return a `SendResult` from `Send`. `contracts.SendResult{}` is a valid value when you have no ID.
- **Callers of `Send`**: `err := mailer.Send(ctx, m)` no longer compiles; use `_, err := mailer.Send(ctx, m)`, or keep `res.ID` to correlate with the provider.
- **Everyone else**: nothing. The other addons keep working on v0.17.0 without changes.

## Upgrade

```bash
go get github.com/slice-soft/ss-keel-core@v0.17.0
go mod tidy
go build ./...
```

The compiler points at every `Send` call or implementation to update.
