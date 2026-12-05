---
title: ss-keel-cron
description: Tareas en segundo plano programadas con expresiones cron — implementa contracts.Scheduler.
---

`ss-keel-cron` ejecuta tareas en segundo plano según un horario cron. Implementa la interfaz [`Scheduler`](/es/reference/interfaces#scheduler) de `ss-keel-core`, así que `app.RegisterScheduler` lo arranca cuando la app empieza a escuchar y lo detiene al apagarse. Las expresiones las interpreta y programa [robfig/cron v3](https://github.com/robfig/cron).

**Implementa:** [`contracts.Scheduler`](/es/reference/interfaces#scheduler)
**Release estable actual:** `v1.0.0` (2026-11-30)

## Instalación

```bash
keel add cron
```

O manualmente:

```bash
go get github.com/slice-soft/ss-keel-cron
```

## Bootstrap

`keel add cron` crea `cmd/setup_cron.go`:

```go
// cmd/setup_cron.go — created by keel add cron
package main

import (
	"github.com/slice-soft/ss-keel-core/config"
	"github.com/slice-soft/ss-keel-core/contracts"
	"github.com/slice-soft/ss-keel-core/core"
	sscron "github.com/slice-soft/ss-keel-cron/cron"
)

// setupCron creates the job scheduler and registers it with the app, which
// starts it in Listen and stops it on shutdown (running jobs get up to the
// shutdown timeout to finish).
//
// Add jobs to the returned scheduler before app.Listen:
//
//	cronScheduler.Add(contracts.Job{Name: "cleanup", Schedule: "0 * * * *", Handler: cleanup})
//
// keel generate scheduler <name> writes a job and registers it here.
func setupCron(app *core.App, log contracts.Logger) *sscron.Scheduler {
	cronConfig := config.MustLoadConfig[sscron.Config]()
	cronConfig.Logger = log

	scheduler, err := sscron.New(cronConfig)
	if err != nil {
		log.Error("failed to initialize cron: %v", err)
	}
	app.RegisterScheduler(scheduler)
	return scheduler
}
```

y agrega a `cmd/main.go`:

```go
cronScheduler := setupCron(app, appLogger)
_ = cronScheduler
```

Con DevPanel instalado, también escribe `cronScheduler.RegisterWithPanel(panel)`.

## Configuración generada

| application.properties | .env | Valor por defecto | Para qué |
|---|---|---|---|
| `cron.enabled` | `CRON_ENABLED` | `true` | Ejecutar las tareas en esta instancia. |
| `cron.timezone` | `CRON_TIMEZONE` | UTC | Zona IANA de las expresiones (`America/Bogota`). |
| `cron.seconds` | `CRON_SECONDS` | `false` | Expresiones de seis campos con los segundos al inicio. |
| `cron.shutdown-timeout` | `CRON_SHUTDOWN_TIMEOUT` | `5s` | Cuánto espera el apagado a las tareas en curso. |

`cron.disable-tracing=true` desactiva el span que se registra en cada ejecución.

## Agregar tareas

```go
if err := cronScheduler.Add(contracts.Job{
    Name:     "cleanup-expired-sessions",
    Schedule: "0 * * * *", // cada hora
    Handler: func(ctx context.Context) error {
        return sessions.DeleteExpired(ctx)
    },
}); err != nil {
    appLogger.Error("failed to schedule cleanup: %v", err)
}
```

`Add` devuelve un error si el nombre está vacío o repetido, si no hay handler o si la expresión no es válida; así un error de tipeo detiene la app al arrancar en vez de dejar una tarea que nunca corre. Las tareas agregadas después del arranque se programan de inmediato.

### Con el generador

```bash
keel generate scheduler nightly-report
```

crea `internal/scheduler/nightly_report_job.go` y la registra en `cronScheduler` dentro de `cmd/main.go` (CLI keel v1.28.0 o posterior). Sin el addon de cron, el generador conecta un `InMemoryScheduler` que registra las tareas pero nunca las ejecuta.

## Expresiones cron

```
┌───── minuto (0-59)
│ ┌───── hora (0-23)
│ │ ┌───── día del mes (1-31)
│ │ │ ┌───── mes (1-12)
│ │ │ │ ┌───── día de la semana (0-6, domingo=0)
│ │ │ │ │
* * * * *
```

| Expresión | Significado |
|---|---|
| `*/15 * * * *` | Cada 15 minutos |
| `0 9 * * 1-5` | De lunes a viernes a las 9:00 |
| `0 0 1 * *` | El primer día de cada mes |
| `@hourly`, `@daily`, `@weekly`, `@monthly` | Descriptores |
| `@every 30s` | Intervalo fijo desde el arranque |
| `*/10 * * * * *` | Cada 10 segundos (requiere `cron.seconds=true`) |

Las expresiones usan `cron.timezone`, UTC por defecto, para que la zona del servidor no cambie la hora en que corre una tarea.

## Qué recibe cada ejecución

- Un contexto que se cancela cuando al apagado se le acaba el tiempo. Pásalo a las llamadas a base de datos y HTTP.
- **Sin solapamiento**: si la ejecución anterior de la misma tarea sigue en curso, la nueva se omite y se registra en el log; nunca se acumulan.
- **Recuperación de panics**: un panic cuenta como ejecución fallida; el proceso sigue.
- **Reporte de fallos**: un fallo se registra con `Warn` y se pasa a `Config.OnError` para alertas.

```go
cronConfig.OnError = func(job string, err error) {
    alerts.Notify("job %s failed: %v", job, err)
}
```

## Ejecutar e inspeccionar tareas

```go
// Ejecuta una tarea ya, en esta goroutine, con las mismas garantías.
err := cronScheduler.Run(ctx, "cleanup-expired-sessions")

// Próxima ejecución, conteo de ejecuciones/fallos/omisiones, última duración y error.
for _, job := range cronScheduler.Jobs() {
    fmt.Println(job.Name, job.Next, job.Runs, job.Failures, job.LastError)
}
```

`Run` devuelve `ErrJobNotFound` para un nombre desconocido y `ErrJobRunning` si la tarea ya está corriendo.

## Apagado

`app.RegisterScheduler` registra `Stop` como hook de apagado. Con SIGINT/SIGTERM no arranca ninguna ejecución nueva; las que están en curso tienen `cron.shutdown-timeout` (5 s) para terminar, luego se cancela su contexto y tienen un segundo más para retornar. El tope deja el resto del plazo de apagado de la app (10 s) a los hooks que corren después, como el envío final de OpenTelemetry.

## Varias réplicas

Cada instancia ejecuta todas las tareas. Con más de una réplica, pon `CRON_ENABLED=false` en todas menos una —un servicio worker dedicado funciona bien— o haz las tareas idempotentes.

## Trazas

Cada ejecución registra un span `cron <nombre>` con `cron.job.name`, `cron.job.schedule` y `cron.job.trigger` (`schedule` o `manual`). Los spans de base de datos y HTTP creados con el `ctx` de la tarea quedan anidados debajo; una ejecución fallida marca el span como `Error`. Los spans van al tracer provider global: aparecen cuando [`ss-keel-otel`](/es/addons/ss-keel-otel/) está activo y no cuestan nada en otro caso.

## DevPanel

Cada ejecución, fallo y ejecución omitida llega a la pestaña Addons de DevPanel bajo **Jobs (cron)**.
