---
title: ss-keel-mail
description: Email sending through SendGrid or any SMTP server — implements contracts.Mailer.
---

`ss-keel-mail` sends email from a Keel app through **SendGrid** or any **SMTP** server (Mailpit locally, Gmail, the SMTP relay of a provider). It is an adapter, not a mail service: deliverability, sender reputation, SPF/DKIM/DMARC and bounces stay with your provider. Your code depends on the [`Mailer`](/en/reference/interfaces#mailer) contract of `ss-keel-core`, and the provider is configuration.

**Implements:** [`contracts.Mailer`](/en/reference/interfaces#mailer), [`contracts.TemplateMailer`](/en/reference/interfaces#mailer) and [`contracts.ScheduledMailer`](/en/reference/interfaces#mailer) (SendGrid)
**Current stable release:** `v1.0.0` (2026-12-05)

| | `Send` | `SendTemplate` | `Schedule` / `Cancel` |
|---|---|---|---|
| **SendGrid** | ✅ | ✅ dynamic templates | ✅ up to 72 h ahead |
| **SMTP** | ✅ | — | — |

Requires `ss-keel-core` v0.17.0 or later.

## Installation

```bash
keel add mail
```

Or manually:

```bash
go get github.com/slice-soft/ss-keel-mail
```

## Bootstrap

`keel add mail` creates `cmd/setup_mail.go`:

```go
// cmd/setup_mail.go — created by keel add mail
package main

import (
	"github.com/slice-soft/ss-keel-core/config"
	"github.com/slice-soft/ss-keel-core/contracts"
	"github.com/slice-soft/ss-keel-core/core"
	ssmail "github.com/slice-soft/ss-keel-mail/mail"
)

// setupMail creates the mailer selected by mail.provider (smtp or sendgrid).
// Pass it to your modules as a contracts.Mailer:
//
//	res, err := mailer.Send(ctx, contracts.Mail{To: []string{"ana@example.com"}, Subject: "Hi", TextBody: "Hello"})
//
// SendGrid also implements contracts.TemplateMailer and
// contracts.ScheduledMailer; detect them with a type assertion.
func setupMail(app *core.App, log contracts.Logger) ssmail.Transport {
	mailConfig := config.MustLoadConfig[ssmail.Config]()
	mailConfig.Logger = log

	mailer, err := ssmail.New(mailConfig)
	if err != nil {
		log.Error("failed to initialize mail: %v", err)
	}
	return mailer
}
```

and adds to `cmd/main.go`:

```go
mailer := setupMail(app, appLogger)
_ = mailer
```

With DevPanel installed, it also writes `mailer.RegisterWithPanel(panel)`.

## Local development with Mailpit

The defaults send over SMTP to [Mailpit](https://mailpit.axllent.org) on `localhost:1025`, so a new project sends mail without an account:

```bash
docker run -d -p 1025:1025 -p 8025:8025 axllent/mailpit
```

Every message the app sends shows up in the inbox at `http://localhost:8025`.

## Generated configuration

| application.properties | .env | Default | Purpose |
|---|---|---|---|
| `mail.provider` | `MAIL_PROVIDER` | `smtp` | `smtp` or `sendgrid`. |
| `mail.from` | `MAIL_FROM` | `noreply@example.com` | Default sender, `Acme <noreply@acme.dev>`. |
| `mail.reply-to` | `MAIL_REPLY_TO` | — | Default reply-to address. |
| `mail.timeout` | `MAIL_TIMEOUT` | `10s` | Cap for each provider call, on top of the caller's context. |
| `mail.smtp.host` | `SMTP_HOST` | `localhost` | SMTP server. |
| `mail.smtp.port` | `SMTP_PORT` | `1025` | SMTP port. |
| `mail.smtp.username` | `SMTP_USERNAME` | — | Empty: no authentication. |
| `mail.smtp.password` | `SMTP_PASSWORD` | — | Secret. |
| `mail.smtp.tls` | `SMTP_TLS` | `auto` | `auto`, `starttls`, `tls` (port 465) or `none`. |
| `mail.sendgrid.api-key` | `SENDGRID_API_KEY` | — | Secret; required with `sendgrid`. |
| `mail.sendgrid.region` | `SENDGRID_REGION` | `global` | `eu` for EU subusers (`api.eu.sendgrid.com`). |
| `mail.sendgrid.sandbox` | `SENDGRID_SANDBOX` | `false` | Validate requests without delivering them. |

`mail.disable-tracing=true` turns off the span recorded for each operation.

`mail.smtp.tls=auto` uses STARTTLS when the server offers it, and requires it when credentials go to a host other than localhost, so a password never travels in clear text.

The app fails at startup on an unknown provider, a missing or invalid `mail.from`, `sendgrid` without an API key, or an unknown TLS mode or region.

### Switching to SendGrid

No code changes, only configuration per environment:

```bash
MAIL_PROVIDER=sendgrid
SENDGRID_API_KEY=SG.xxxxx
MAIL_FROM="Acme <noreply@acme.dev>"   # a sender verified in SendGrid
```

## Sending

Pass `mailer` to your modules as a `contracts.Mailer`:

```go
res, err := mailer.Send(ctx, contracts.Mail{
    To:       []string{"Ana <ana@example.com>"},
    Subject:  "Reset your password",
    TextBody: "Your code is 123456",
    HTMLBody: "<p>Your code is <b>123456</b></p>",
    Tags:     []string{"password-reset"},         // SendGrid categories
    Metadata: map[string]string{"user_id": "u1"}, // SendGrid custom_args
})
// res.ID is the provider's message ID
```

`From` and `ReplyTo` default to `mail.from` and `mail.reply-to`. A message without recipients (`ErrNoRecipients`) or with an invalid address fails before the provider is called, and every provider error is returned to the caller.

### Attachments

```go
pdf, _ := os.ReadFile("invoice.pdf")

_, err := mailer.Send(ctx, contracts.Mail{
    To:       []string{"ana@example.com"},
    Subject:  "Your invoice",
    HTMLBody: "<p>Your invoice is attached.</p>",
    Attachments: []contracts.MailAttachment{
        {Filename: "invoice.pdf", ContentType: "application/pdf", Data: pdf},
    },
})
```

An empty `ContentType` is sent as `application/octet-stream`.

### Headers

`Headers` adds custom headers. It cannot override the ones built from the message (`From`, `To`, `Cc`, `Bcc`, `Reply-To`, `Subject`, `Message-ID`, `Date`, `MIME-Version`, `Content-*`), and header and `Metadata` names must be plain field names (printable ASCII, no spaces or `:`), so user data cannot inject headers.

## Templates and scheduling (SendGrid)

`setupMail` returns the provider's own type, so the optional contracts are found with a type assertion. SMTP does not implement them, so a scheduled message never goes out immediately by mistake.

```go
// Dynamic transactional template stored in SendGrid.
if t, ok := mailer.(contracts.TemplateMailer); ok {
    _, err = t.SendTemplate(ctx, contracts.TemplateMail{
        To:         []string{"ana@example.com"},
        TemplateID: "d-1234567890abcdef",
        Data:       map[string]any{"name": "Ana"},
    })
}

// Deliver later, and cancel before then.
if s, ok := mailer.(contracts.ScheduledMailer); ok {
    res, err := s.Schedule(ctx, msg, time.Now().Add(2*time.Hour))
    // ...
    err = s.Cancel(ctx, res.ScheduleID)
}
```

`ScheduleTemplate` schedules a template the same way. SendGrid limits to keep in mind:

- `at` must be in the future and **at most 72 hours ahead**; otherwise `Schedule` fails without calling the API.
- `ScheduleID` is a SendGrid batch ID. SendGrid **refuses to cancel within 10 minutes** of the send time; that error is returned as is.
- A message, attachments included, must be under **30 MB**.

## Tracing, logs and DevPanel

Each operation records an OpenTelemetry span `mail send` (`send_template`, `schedule`, `schedule_template`, `cancel`) of kind client, with `mail.provider`, `mail.operation`, `mail.recipients.count` and `mail.message_id`. The SendGrid HTTP call nests under it. Spans go to the global tracer provider: they appear when [`ss-keel-otel`](/en/addons/ss-keel-otel/) is enabled and cost nothing otherwise.

Spans and logs **never include addresses, subject or body**, because they are kept and shipped in production; addresses in provider error text are redacted. Failures log with `Warn` and successes with `Debug`.

With DevPanel installed, each operation appears in the Addons tab under **Mail (smtp)** or **Mail (sendgrid)** with its recipients, subject and result — never the body.

## Provider documentation

- SendGrid: [Mail Send](https://www.twilio.com/docs/sendgrid/api-reference/mail-send/mail-send) · [dynamic templates](https://www.twilio.com/docs/sendgrid/ui/sending-email/how-to-send-an-email-with-dynamic-templates) · [scheduling](https://www.twilio.com/docs/sendgrid/for-developers/sending-email/scheduling-parameters) · [cancel scheduled sends](https://www.twilio.com/docs/sendgrid/api-reference/cancel-scheduled-sends)
- [Mailpit](https://mailpit.axllent.org)
