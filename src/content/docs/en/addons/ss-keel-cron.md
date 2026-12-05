---
title: ss-keel-cron
description: Scheduled background jobs with cron expressions — implements contracts.Scheduler.
---

`ss-keel-cron` runs background jobs on a cron schedule. It implements the [`Scheduler`](/en/reference/interfaces#scheduler) interface of `ss-keel-core`, so `app.RegisterScheduler` starts it when the app listens and stops it on shutdown. Expressions are parsed and scheduled by [robfig/cron v3](https://github.com/robfig/cron).

**Implements:** [`contracts.Scheduler`](/en/reference/interfaces#scheduler)
**Current stable release:** `v1.0.1` (2026-12-05)

## Installation

```bash
keel add cron
```

Or manually:

```bash
go get github.com/slice-soft/ss-keel-cron
```

## Bootstrap

`keel add cron` creates `cmd/setup_cron.go`:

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

and adds to `cmd/main.go`:

```go
cronScheduler := setupCron(app, appLogger)
_ = cronScheduler
```

With DevPanel installed, it also writes `cronScheduler.RegisterWithPanel(panel)`.

## Generated configuration

| application.properties | .env | Default | Purpose |
|---|---|---|---|
| `cron.enabled` | `CRON_ENABLED` | `true` | Run jobs on this instance. |
| `cron.timezone` | `CRON_TIMEZONE` | UTC | IANA zone the expressions use (`America/Bogota`). |
| `cron.seconds` | `CRON_SECONDS` | `false` | Six-field expressions with a leading seconds field. |
| `cron.shutdown-timeout` | `CRON_SHUTDOWN_TIMEOUT` | `5s` | How long shutdown waits for running jobs. |

`cron.disable-tracing=true` turns off the span recorded for each run.

## Adding jobs

```go
if err := cronScheduler.Add(contracts.Job{
    Name:     "cleanup-expired-sessions",
    Schedule: "0 * * * *", // every hour
    Handler: func(ctx context.Context) error {
        return sessions.DeleteExpired(ctx)
    },
}); err != nil {
    appLogger.Error("failed to schedule cleanup: %v", err)
}
```

`Add` returns an error for an empty or repeated name, a nil handler or an invalid expression, so a typo stops the app at startup instead of a job that never runs. Jobs added after the app started are scheduled right away.

### With the generator

```bash
keel generate scheduler nightly-report
```

creates `internal/scheduler/nightly_report_job.go` and registers it with `cronScheduler` in `cmd/main.go` (keel CLI v1.28.0 or later). Without the cron addon, the generator wires an `InMemoryScheduler` that records jobs but never runs them.

## Cron expressions

```
┌───── minute (0-59)
│ ┌───── hour (0-23)
│ │ ┌───── day of month (1-31)
│ │ │ ┌───── month (1-12)
│ │ │ │ ┌───── day of week (0-6, Sunday=0)
│ │ │ │ │
* * * * *
```

| Expression | Meaning |
|---|---|
| `*/15 * * * *` | Every 15 minutes |
| `0 9 * * 1-5` | Weekdays at 9:00 |
| `0 0 1 * *` | First day of each month |
| `@hourly`, `@daily`, `@weekly`, `@monthly` | Descriptors |
| `@every 30s` | Fixed interval from start |
| `*/10 * * * * *` | Every 10 seconds (requires `cron.seconds=true`) |

Expressions use `cron.timezone`, UTC by default, so the host's zone does not change when a job runs.

## What each run gets

- A context cancelled when shutdown runs out of time. Pass it to database and HTTP calls.
- **No overlap**: if the previous run of the same job is still going, the new one is skipped and logged, never stacked.
- **Panic recovery**: a panic becomes a failed run; the process keeps going.
- **Failure reporting**: a failure is logged with `Warn` and passed to `Config.OnError` for alerts.

```go
cronConfig.OnError = func(job string, err error) {
    alerts.Notify("job %s failed: %v", job, err)
}
```

## Running and inspecting jobs

```go
// Run a job now, in this goroutine, with the same guarantees.
err := cronScheduler.Run(ctx, "cleanup-expired-sessions")

// Next run, run/failure/skip counts, last duration and error per job.
for _, job := range cronScheduler.Jobs() {
    fmt.Println(job.Name, job.Next, job.Runs, job.Failures, job.LastError)
}
```

`Run` returns `ErrJobNotFound` for an unknown name and `ErrJobRunning` when the job is already running.

## Shutdown

`app.RegisterScheduler` registers `Stop` as a shutdown hook. On SIGINT/SIGTERM no new run starts; running jobs get `cron.shutdown-timeout` (5 s) to finish, then their context is cancelled and they get one more second to return. The cap leaves the rest of the app's 10 s shutdown deadline to the hooks that run after it, such as the OpenTelemetry flush.

## Several replicas

Every instance runs every job. With more than one replica, set `CRON_ENABLED=false` on all but one — a dedicated worker service works well — or make the jobs idempotent.

## Tracing

Each run records a span `cron <name>` with `cron.job.name`, `cron.job.schedule` and `cron.job.trigger` (`schedule` or `manual`). Database and HTTP spans created with the job's `ctx` nest under it; a failed run marks the span as `Error`. Spans go to the global tracer provider: they appear when [`ss-keel-otel`](/en/addons/ss-keel-otel/) is enabled and cost nothing otherwise.

## DevPanel

Every run, failure and skipped run is streamed to the DevPanel Addons tab under **Jobs (cron)**.
