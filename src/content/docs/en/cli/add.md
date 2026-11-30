---
title: add command
description: Install official or community Keel addons and wire them into the current project.
---

## Usage

```bash
keel add [alias|repo]
```

Non-interactive options:

```bash
keel add [alias|repo] --yes
keel add [alias|repo] --no-input
```

With registry refresh:

```bash
keel add [alias|repo] --refresh
```

`add` requires exactly one argument.

## Project requirements

`add` only works inside a Keel project with:

- `go.mod`
- `cmd/main.go`
- `internal/` folder

If not, it returns:

```text
keel add must be executed inside a Keel project
```

## How target resolution works

| Input | Resolution |
|---|---|
| `gorm` | Looked up as alias in the official registry |
| `github.com/acme/my-addon` | Treated as direct repository path (skips alias lookup) |
| unknown alias (for example `my-addon`) | Treated as non-official target and asks for confirmation |

## Registry and cache behavior

- Registry source: `https://raw.githubusercontent.com/slice-soft/ss-keel-addons/main/registry.json`
- Local cache file: `~/.keel/registry.json`
- Cache TTL: 1 hour
- `--refresh` bypasses fresh cache and forces network fetch
- If network fetch fails, the CLI tries cached data first
- If registry cannot be fetched, install can still continue by direct repository path

## Official vs non-official install flow

- Official alias (found in registry): installs directly.
- Non-official target: prompts for confirmation:

```text
Install anyway? [y/N]
```

Only `y` continues. Any other answer aborts the install.

- `--yes` auto-confirms this prompt and any dependency prompts.
- `--no-input` disables prompts. Default-yes dependency prompts are accepted automatically, while default-no prompts for non-official addons fail fast and instruct you to rerun with `--yes`.

## `keel-addon.json` contract

For a repository target, the CLI downloads:

`https://raw.githubusercontent.com/<owner>/<repo>/main/keel-addon.json`

Current support is GitHub module paths only (`github.com/...`).

The CLI parses this structure:

```json
{
  "name": "my-addon",
  "version": "0.1.0",
  "description": "Description",
  "repo": "github.com/your-org/my-addon",
  "depends_on": ["jwt"],
  "steps": [
    { "type": "go_get", "package": "github.com/your-org/my-addon@v0.1.0" },
    { "type": "env", "key": "MY_ADDON_KEY", "example": "value", "description": "Optional note" },
    { "type": "main_import", "path": "github.com/your-org/my-addon" },
    { "type": "main_code", "anchor": "before_modules", "guard": "myaddon.Setup(", "code": "myaddon.Setup(app, appLogger)" },
    { "type": "create_provider_file", "filename": "cmd/setup_myaddon.go", "guard": "func setupMyAddon(", "content": "package main\n\n// ..." },
    { "type": "note", "message": "Next step: wire a protected /api/me route" }
  ]
}
```

`depends_on` is optional. When present, the CLI checks whether each listed alias is already installed. Missing dependencies trigger a default-yes prompt so the CLI can install them before the requested addon. For scripted runs, use `--yes` to auto-approve all prompts, or `--no-input` to accept the default dependency answer without blocking. For example, `ss-keel-oauth` declares `"depends_on": ["jwt"]` because it requires `ss-keel-jwt` to sign tokens.

## Supported installation step types

| Step type | What it does |
|---|---|
| `go_get` | Runs `go get <package>` (adds `@latest` if version is omitted) |
| `env` | Appends `KEY=example` into `.env` and `.env.example` if the key does not exist |
| `property` | Appends `key=example` to `application.properties` if the key does not exist |
| `main_import` | Adds import path to `cmd/main.go` if missing |
| `main_code` | Inserts code into `cmd/main.go`; `guard` avoids duplicates; `anchor` accepts `"before_listen"` or `"before_modules"`; `"after_app": true` puts the code right after `app := core.New(...)`, ahead of other setups (for addons that install a global Fiber middleware; CLI v1.28.0+, older CLIs use `anchor`) |
| `create_provider_file` | Creates a new Go file (e.g. `cmd/setup_gorm.go`) with a self-contained setup function, keeping `cmd/main.go` clean; `guard` checks for the function signature before creating |
| `note` | Prints a post-install note after wiring and `go mod tidy` finish |

Unknown step types fail the install.

### `panel` — DevPanel registration

An addon whose setup returns a value implementing
`RegisterWithPanel(contracts.PanelRegistry)` declares the variable it leaves
in `cmd/main.go`:

```json
{
  "name": "gorm",
  "panel": { "register": "db" },
  "steps": [ ... ]
}
```

With keel v1.25+, when DevPanel is in `cmd/main.go` the CLI adds
`db.RegisterWithPanel(panel)` before the modules — whether DevPanel was
installed before or after the addon. Installing DevPanel last registers every
addon already listed in `keel.toml`. Removing the addon removes its line, and
removing DevPanel removes all of them. If the variable is not declared in
`cmd/main.go` (an older project), the CLI prints the line to add instead of
writing code that would not compile.

`panel` is a top-level field rather than a step type, so older CLIs ignore it
and keep installing the addon.


### `create_provider_file` pattern

Instead of bloating `cmd/main.go` with initialization code, addons use this step to generate a dedicated file. For example, `keel add gorm` creates `cmd/setup_gorm.go`:

```go
// cmd/setup_gorm.go — generated by keel add gorm
package main

import (
	"github.com/slice-soft/ss-keel-core/config"
	"github.com/slice-soft/ss-keel-core/contracts"
	"github.com/slice-soft/ss-keel-core/core"
	"github.com/slice-soft/ss-keel-gorm/database"
)

// setupGorm initialises the database connection and registers a health checker.
// SQLite is used by default so a fresh project can run locally without external infrastructure.
func setupGorm(app *core.App, log contracts.Logger) *database.DBinstance {
	dbConfig := config.MustLoadConfig[database.Config]()
	dbConfig.Logger = log

	db, err := database.New(dbConfig)
	if err != nil {
		log.Error("failed to initialize database: %v", err)
	}
	app.RegisterHealthChecker(database.NewHealthChecker(db))
	return db
}
```

And then a `main_code` step adds the call into `cmd/main.go`:

```go
db := setupGorm(app, appLogger)
defer db.Close()
```

This keeps each addon's wiring isolated and `cmd/main.go` readable regardless of how many addons are installed.

## Post-install behavior

- Steps run in order.
- Then CLI runs `go mod tidy`.
- Finally, any `note` steps are printed.
- If `go mod tidy` fails, the CLI prints a warning but does not fail the full install.
- If dependency prompts are accepted, their installs run before the target addon and share the same final tidy pass.
- In non-interactive runs, dependency prompts use their default answer instead of waiting on stdin.

## Examples

Install official addon by alias:

```bash
keel add gorm
```

Install MongoDB addon by alias:

```bash
keel add mongo
```

Install community addon by repo:

```bash
keel add github.com/acme/ss-keel-feature-flags
```

Force refresh alias registry:

```bash
keel add gorm --refresh
```

Install OAuth and auto-accept its JWT dependency in CI:

```bash
keel add oauth --yes
```

## Dependency churn

`keel add` runs `go get <addon>@latest` under the hood. In addition to the addon itself, this can:

- Update the `go` directive in `go.mod` (e.g. `go 1.25.0 → go 1.25.7`)
- Add or upgrade indirect dependencies

This is normal Go module behaviour. Keel prints a short summary when the `go` directive changes or new indirect dependencies are added, so you can spot unexpected churn before committing.

If you want a narrower diff, pin the addon to a specific version by editing `go.mod` manually after install.

## Common errors

- `keel add must be executed inside a Keel project`
- `could not fetch addon registry: ...`
- `only github.com repos are supported (got "...")`
- `<repo> does not have a keel-addon.json — it may not be a Keel addon`
- `invalid keel-addon.json in <repo>: ...`
- `step "<type>" failed: ...`
