---
title: ss-keel-mail
description: Envío de correo por SendGrid o cualquier servidor SMTP — implementa contracts.Mailer.
---

`ss-keel-mail` envía correo desde una app Keel por **SendGrid** o por cualquier servidor **SMTP** (Mailpit en local, Gmail, el relay SMTP de un proveedor). Es un adaptador, no un servicio de correo: la entregabilidad, la reputación del remitente, SPF/DKIM/DMARC y los rebotes siguen siendo cosa de tu proveedor. Tu código depende del contrato [`Mailer`](/es/reference/interfaces#mailer) de `ss-keel-core`, y el proveedor es configuración.

**Implementa:** [`contracts.Mailer`](/es/reference/interfaces#mailer), [`contracts.TemplateMailer`](/es/reference/interfaces#mailer) y [`contracts.ScheduledMailer`](/es/reference/interfaces#mailer) (SendGrid)
**Release estable actual:** `v1.0.0` (2026-12-05)

| | `Send` | `SendTemplate` | `Schedule` / `Cancel` |
|---|---|---|---|
| **SendGrid** | ✅ | ✅ plantillas dinámicas | ✅ hasta 72 h antes |
| **SMTP** | ✅ | — | — |

Requiere `ss-keel-core` v0.17.0 o posterior.

## Instalación

```bash
keel add mail
```

O manualmente:

```bash
go get github.com/slice-soft/ss-keel-mail
```

## Bootstrap

`keel add mail` crea `cmd/setup_mail.go`:

```go
// cmd/setup_mail.go — creado por keel add mail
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

y agrega a `cmd/main.go`:

```go
mailer := setupMail(app, appLogger)
_ = mailer
```

Con DevPanel instalado, también escribe `mailer.RegisterWithPanel(panel)`.

## Desarrollo local con Mailpit

Por defecto envía por SMTP a [Mailpit](https://mailpit.axllent.org) en `localhost:1025`, así que un proyecto nuevo envía correo sin cuenta:

```bash
docker run -d -p 1025:1025 -p 8025:8025 axllent/mailpit
```

Cada correo que la app envía aparece en la bandeja de `http://localhost:8025`.

## Configuración generada

| application.properties | .env | Por defecto | Para qué |
|---|---|---|---|
| `mail.provider` | `MAIL_PROVIDER` | `smtp` | `smtp` o `sendgrid`. |
| `mail.from` | `MAIL_FROM` | `noreply@example.com` | Remitente por defecto, `Acme <noreply@acme.dev>`. |
| `mail.reply-to` | `MAIL_REPLY_TO` | — | Dirección de respuesta por defecto. |
| `mail.timeout` | `MAIL_TIMEOUT` | `10s` | Límite de cada llamada al proveedor, además del contexto de quien llama. |
| `mail.smtp.host` | `SMTP_HOST` | `localhost` | Servidor SMTP. |
| `mail.smtp.port` | `SMTP_PORT` | `1025` | Puerto SMTP. |
| `mail.smtp.username` | `SMTP_USERNAME` | — | Vacío: sin autenticación. |
| `mail.smtp.password` | `SMTP_PASSWORD` | — | Secreto. |
| `mail.smtp.tls` | `SMTP_TLS` | `auto` | `auto`, `starttls`, `tls` (puerto 465) o `none`. |
| `mail.sendgrid.api-key` | `SENDGRID_API_KEY` | — | Secreto; obligatorio con `sendgrid`. |
| `mail.sendgrid.region` | `SENDGRID_REGION` | `global` | `eu` para subusuarios de la UE (`api.eu.sendgrid.com`). |
| `mail.sendgrid.sandbox` | `SENDGRID_SANDBOX` | `false` | Valida las peticiones sin entregarlas. |

`mail.disable-tracing=true` apaga el span de cada operación.

`mail.smtp.tls=auto` usa STARTTLS cuando el servidor lo ofrece, y lo exige cuando las credenciales van a un host que no es localhost, así una contraseña nunca viaja en claro.

La app falla al arrancar con un proveedor desconocido, un `mail.from` vacío o inválido, `sendgrid` sin API key, o un modo TLS o región desconocidos.

### Cambiar a SendGrid

Sin cambios de código, solo configuración por entorno:

```bash
MAIL_PROVIDER=sendgrid
SENDGRID_API_KEY=SG.xxxxx
MAIL_FROM="Acme <noreply@acme.dev>"   # un remitente verificado en SendGrid
```

## Enviar

Pasa `mailer` a tus módulos como `contracts.Mailer`:

```go
res, err := mailer.Send(ctx, contracts.Mail{
    To:       []string{"Ana <ana@example.com>"},
    Subject:  "Restablece tu contraseña",
    TextBody: "Tu código es 123456",
    HTMLBody: "<p>Tu código es <b>123456</b></p>",
    Tags:     []string{"password-reset"},         // categories en SendGrid
    Metadata: map[string]string{"user_id": "u1"}, // custom_args en SendGrid
})
// res.ID es el ID del mensaje en el proveedor
```

`From` y `ReplyTo` toman por defecto `mail.from` y `mail.reply-to`. Un correo sin destinatarios (`ErrNoRecipients`) o con una dirección inválida falla antes de llamar al proveedor, y todo error del proveedor llega a quien llama.

### Adjuntos

```go
pdf, _ := os.ReadFile("factura.pdf")

_, err := mailer.Send(ctx, contracts.Mail{
    To:       []string{"ana@example.com"},
    Subject:  "Tu factura",
    HTMLBody: "<p>Adjuntamos tu factura.</p>",
    Attachments: []contracts.MailAttachment{
        {Filename: "factura.pdf", ContentType: "application/pdf", Data: pdf},
    },
})
```

Un `ContentType` vacío se envía como `application/octet-stream`.

### Headers

`Headers` agrega headers propios. No puede sobrescribir los que se arman desde el correo (`From`, `To`, `Cc`, `Bcc`, `Reply-To`, `Subject`, `Message-ID`, `Date`, `MIME-Version`, `Content-*`), y los nombres de headers y de `Metadata` deben ser nombres de campo simples (ASCII imprimible, sin espacios ni `:`), para que datos de usuarios no puedan inyectar headers.

## Plantillas y envíos programados (SendGrid)

`setupMail` devuelve el tipo propio del proveedor, así que los contratos opcionales se detectan con un type assertion. SMTP no los implementa, así un correo programado nunca sale de inmediato por error.

```go
// Plantilla transaccional dinámica guardada en SendGrid.
if t, ok := mailer.(contracts.TemplateMailer); ok {
    _, err = t.SendTemplate(ctx, contracts.TemplateMail{
        To:         []string{"ana@example.com"},
        TemplateID: "d-1234567890abcdef",
        Data:       map[string]any{"name": "Ana"},
    })
}

// Entregar más tarde, y cancelar antes de esa hora.
if s, ok := mailer.(contracts.ScheduledMailer); ok {
    res, err := s.Schedule(ctx, msg, time.Now().Add(2*time.Hour))
    // ...
    err = s.Cancel(ctx, res.ScheduleID)
}
```

`ScheduleTemplate` programa una plantilla de la misma forma. Límites de SendGrid a tener en cuenta:

- `at` debe estar en el futuro y **como máximo 72 horas adelante**; si no, `Schedule` falla sin llamar al API.
- `ScheduleID` es un batch ID de SendGrid. SendGrid **no deja cancelar a menos de 10 minutos** del envío; ese error se devuelve tal cual.
- Un correo, adjuntos incluidos, debe pesar menos de **30 MB**.

## Trazas, logs y DevPanel

Cada operación registra un span de OpenTelemetry `mail send` (`send_template`, `schedule`, `schedule_template`, `cancel`) de tipo client, con `mail.provider`, `mail.operation`, `mail.recipients.count` y `mail.message_id`. La llamada HTTP a SendGrid queda anidada debajo. Los spans van al tracer provider global: aparecen cuando [`ss-keel-otel`](/es/addons/ss-keel-otel/) está activo y no cuestan nada si no.

Los spans y los logs **nunca incluyen direcciones, asunto ni cuerpo**, porque en producción se guardan y se envían a otros sistemas; las direcciones dentro del texto de error del proveedor se ocultan. Los fallos se registran con `Warn` y los envíos correctos con `Debug`.

Con DevPanel instalado, cada operación aparece en la pestaña Addons bajo **Mail (smtp)** o **Mail (sendgrid)** con sus destinatarios, asunto y resultado — nunca el cuerpo.

## Documentación de los proveedores

- SendGrid: [Mail Send](https://www.twilio.com/docs/sendgrid/api-reference/mail-send/mail-send) · [plantillas dinámicas](https://www.twilio.com/docs/sendgrid/ui/sending-email/how-to-send-an-email-with-dynamic-templates) · [programación](https://www.twilio.com/docs/sendgrid/for-developers/sending-email/scheduling-parameters) · [cancelar envíos programados](https://www.twilio.com/docs/sendgrid/api-reference/cancel-scheduled-sends)
- [Mailpit](https://mailpit.axllent.org)
